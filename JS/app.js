
/* ==================================================
   TERROR CAPTURE
   MAIN JAVASCRIPT APPLICATION — AUDIO ENGINE

   Owner: Terror Studio
   Version: 0.5.0

   BUILD IT.
   UNDERSTAND IT.
   OWN IT.
   PROTECT IT.
   FIX WHAT'S BROKEN.
   MONETIZE IT.

   NEW IN VERSION 0.5.0:
   1. Multiple saved recordings.
   2. Recording names and timestamps.
   3. Individual audio playback.
   4. Individual recording downloads.
   5. Delete individual recordings.
   6. IndexedDB browser storage.
   ================================================== */


/* ==================================================
   1. APPLICATION CONFIGURATION
   ================================================== */

const TerrorCapture = {
    name: "Terror Capture",
    owner: "Terror Studio",
    version: "0.5.0",
    initialized: false
};


/* ==================================================
   2. HTML ELEMENT CONNECTIONS
   ================================================== */

// These IDs must match the IDs in index.html.

const recordingStatus = document.getElementById("recordingStatus");
const recordingTimer = document.getElementById("recordingTimer");

const startButton = document.getElementById("startRecording");
const pauseButton = document.getElementById("pauseRecording");
const stopButton = document.getElementById("stopRecording");

const playbackContainer = document.getElementById("recordingPlayback");
const copyrightNotice = document.getElementById("copyrightNotice");


/* ==================================================
   3. RECORDING VARIABLES
   ================================================== */

// MediaRecorder controls the microphone recording.

let mediaRecorder = null;
let audioStream = null;

// Stores audio data while recording is in progress.
let audioChunks = [];

// Tracks recording time, including paused sessions.
let recordingElapsedMs = 0;
let recordingStartedAt = 0;
let recordingInterval = null;

// Tracks recording errors and navigation cleanup.
let recordingFailed = false;
let isStoppingForNavigation = false;

// Stores temporary playback URLs.
let playbackUrls = [];


/* ==================================================
   4. DATABASE CONFIGURATION
   ================================================== */

// IndexedDB saves recordings inside the browser.
//
// Important:
// This is local browser storage, not cloud storage.
// Recordings are not automatically shared across devices.

const DATABASE_NAME = "TerrorCaptureDatabase";
const DATABASE_VERSION = 1;
const STORE_NAME = "recordings";

let database = null;


/* ==================================================
   5. RECORDING TIMER
   ================================================== */

// Converts milliseconds into a readable timer.

function formatTime(milliseconds) {

    const totalSeconds = Math.floor(milliseconds / 1000);

    const hours = Math.floor(totalSeconds / 3600);

    const minutes = Math.floor((totalSeconds % 3600) / 60);

    const seconds = totalSeconds % 60;

    const formattedMinutes = String(minutes).padStart(2, "0");

    const formattedSeconds = String(seconds).padStart(2, "0");

    if (hours > 0) {

        return `${String(hours).padStart(2, "0")}:${formattedMinutes}:${formattedSeconds}`;

    }

    return `${formattedMinutes}:${formattedSeconds}`;
}


// Updates the timer displayed on the page.

function updateTimer() {

    if (!recordingTimer) return;

    let elapsed = recordingElapsedMs;

    if (mediaRecorder && mediaRecorder.state === "recording") {

        elapsed += performance.now() - recordingStartedAt;

    }

    recordingTimer.textContent = formatTime(elapsed);
}


// Starts the timer.

function startTimer() {

    stopTimer();

    recordingStartedAt = performance.now();

    recordingInterval = setInterval(updateTimer, 250);
}


// Stops the timer and saves the elapsed time.

function stopTimer() {

    if (recordingInterval !== null) {

        clearInterval(recordingInterval);

        recordingInterval = null;

    }

    if (mediaRecorder && mediaRecorder.state === "recording") {

        recordingElapsedMs += performance.now() - recordingStartedAt;

    }

    updateTimer();
}


// Resets the timer to zero.

function resetTimer() {

    stopTimer();

    recordingElapsedMs = 0;

    recordingStartedAt = 0;

    if (recordingTimer) {

        recordingTimer.textContent = "00:00";

    }
}


/* ==================================================
   6. STATUS AND BUTTON CONTROLS
   ================================================== */

// Updates the recording status message.

function updateStatus(message) {

    if (recordingStatus) {

        recordingStatus.textContent = message;

    }
}


// Updates button availability.

function updateButtons(recording, paused = false) {

    if (startButton) {

        startButton.disabled = recording;

    }

    if (pauseButton) {

        pauseButton.disabled = !recording;

        pauseButton.textContent = paused ? "Resume Recording" : "Pause Recording";

    }

    if (stopButton) {

        stopButton.disabled = !recording;

    }
}


// Restores the controls after recording ends.

function resetRecordingButtons() {

    updateButtons(false, false);

}


/* ==================================================
   7. MICROPHONE CLEANUP
   ================================================== */

// Releases the microphone after recording.

function releaseMicrophone() {

    if (audioStream) {

        audioStream.getTracks().forEach(track => {

            track.stop();

        });

        audioStream = null;

    }

}


/* ==================================================
   8. AUDIO SUPPORT CHECK
   ================================================== */

// Checks whether the browser supports audio recording.

function checkAudioSupport() {

    if (!window.isSecureContext) {

        updateStatus("Microphone access requires HTTPS or localhost.");

        updateButtons(false);

        return false;

    }

    if (!navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia) {

        updateStatus("Microphone recording is not supported by this browser.");

        updateButtons(false);

        return false;

    }

    if (!window.MediaRecorder) {

        updateStatus("This browser does not support audio recording.");

        updateButtons(false);

        return false;

    }

    updateStatus("Ready to record.");

    return true;

}


/* ==================================================
   9. AUDIO FORMAT SELECTION
   ================================================== */

// Finds a recording format supported by the browser.

function getRecordingOptions() {

    if (typeof MediaRecorder.isTypeSupported !== "function") {

        return {};

    }

    const formats = [

        "audio/webm;codecs=opus",

        "audio/webm",

        "audio/ogg;codecs=opus",

        "audio/mp4"

    ];

    for (const format of formats) {

        if (MediaRecorder.isTypeSupported(format)) {

            return { mimeType: format };

        }

    }

    // Allow the browser to select its default format.
    return {};

}


/* ==================================================
   10. ERROR MESSAGES
   ================================================== */

// Converts common microphone errors into readable messages.

function getRecordingErrorMessage(error) {

    if (!error) {

        return "An unknown recording error occurred.";

    }

    switch (error.name) {

        case "NotAllowedError":
            return "Microphone permission was denied.";

        case "NotFoundError":
            return "No microphone was found.";

        case "NotReadableError":
            return "The microphone is already being used.";

        case "SecurityError":
            return "Microphone access was blocked by the browser.";

        case "AbortError":
            return "Microphone access was interrupted.";

        default:
            return error.message || "Recording could not start.";

    }

}


/* ==================================================
   11. INDEXEDDB DATABASE
   ================================================== */

// Opens the database and creates the recording storage area
// when the database is first created.

function openDatabase() {

    return new Promise((resolve, reject) => {

        if (!window.indexedDB) {

            reject(new Error("IndexedDB is not supported by this browser."));

            return;

        }

        const request = indexedDB.open(
            DATABASE_NAME,
            DATABASE_VERSION
        );

        request.onupgradeneeded = function (event) {

            const db = event.target.result;

            if (!db.objectStoreNames.contains(STORE_NAME)) {

                const store = db.createObjectStore(STORE_NAME, {
                    keyPath: "id",
                    autoIncrement: true
                });

                store.createIndex("createdAt", "createdAt", {
                    unique: false
                });

            }

        };

        request.onsuccess = function (event) {

            database = event.target.result;

            database.onversionchange = function () {

                database.close();

                database = null;

            };

            resolve(database);

        };

        request.onerror = function () {

            reject(request.error || new Error("Database could not open."));

        };

    });

}


/* ==================================================
   12. SAVE RECORDING TO DATABASE
   ================================================== */

// Stores the audio file and its information in IndexedDB.

function saveRecordingToDatabase(recording) {

    return new Promise((resolve, reject) => {

        if (!database) {

            reject(new Error("Recording database is unavailable."));

            return;

        }

        const transaction = database.transaction(
            STORE_NAME,
            "readwrite"
        );

        const store = transaction.objectStore(STORE_NAME);

        const request = store.add(recording);

        request.onsuccess = function () {

            resolve(request.result);

        };

        request.onerror = function () {

            reject(request.error || new Error("Recording could not be saved."));

        };

    });

}


/* ==================================================
   13. READ RECORDINGS FROM DATABASE
   ================================================== */

// Retrieves all saved recordings.

function getSavedRecordings() {

    return new Promise((resolve, reject) => {

        if (!database) {

            reject(new Error("Recording database is unavailable."));

            return;

        }

        const transaction = database.transaction(
            STORE_NAME,
            "readonly"
        );

        const store = transaction.objectStore(STORE_NAME);

        const request = store.getAll();

        request.onsuccess = function () {

            const recordings = request.result || [];

            recordings.sort((a, b) => b.createdAt - a.createdAt);

            resolve(recordings);

        };

        request.onerror = function () {

            reject(request.error || new Error("Recordings could not load."));

        };

    });

}


/* ==================================================
   14. DELETE RECORDING FROM DATABASE
   ================================================== */

// Deletes one recording using its database ID.

function deleteRecordingFromDatabase(id) {

    return new Promise((resolve, reject) => {

        if (!database) {

            reject(new Error("Recording database is unavailable."));

            return;

        }

        const transaction = database.transaction(
            STORE_NAME,
            "readwrite"
        );

        const store = transaction.objectStore(STORE_NAME);

        const request = store.delete(id);

        request.onsuccess = function () {

            resolve();

        };

        request.onerror = function () {

            reject(request.error || new Error("Recording could not be deleted."));

        };

    });

}


/* ==================================================
   15. RECORDING FILE INFORMATION
   ================================================== */

// Creates a readable date and time for a recording.

function formatRecordingDate(timestamp) {

    return new Date(timestamp).toLocaleString();

}


// Determines a safe file extension from the audio format.

function getFileExtension(mimeType) {

    const type = (mimeType || "").toLowerCase();

    if (type.includes("ogg")) return "ogg";

    if (type.includes("mp4")) return "m4a";

    if (type.includes("mpeg")) return "mp3";

    if (type.includes("wav")) return "wav";

    if (type.includes("webm")) return "webm";

    return "audio";

}


// Creates a download-friendly filename.

function createRecordingFilename(name, mimeType) {

    const safeName = name
        .trim()
        .replace(/[^a-z0-9_-]/gi, "_")
        .replace(/_+/g, "_")
        .slice(0, 60) || "Terror_Capture_Recording";

    const extension = getFileExtension(mimeType);

    return `${safeName}.${extension}`;

}


/* ==================================================
   16. TEMPORARY PLAYBACK URL MANAGEMENT
   ================================================== */

// Clears old playback URLs when the library is rebuilt.

function clearPlaybackUrls() {

    playbackUrls.forEach(url => {

        URL.revokeObjectURL(url);

    });

    playbackUrls = [];

}


/* ==================================================
   17. RECORDING LIBRARY DISPLAY
   ================================================== */

// Creates the recording library inside the existing
// recordingPlayback HTML container.

async function renderRecordingLibrary() {

    if (!playbackContainer) return;

    clearPlaybackUrls();

    playbackContainer.innerHTML = "";

    const heading = document.createElement("h3");

    heading.textContent = "My Recordings";

    playbackContainer.appendChild(heading);

    try {

        const recordings = await getSavedRecordings();

        if (recordings.length === 0) {

            const emptyMessage = document.createElement("p");

            emptyMessage.textContent = "No recordings saved yet.";

            playbackContainer.appendChild(emptyMessage);

            return;

        }

        recordings.forEach(recording => {

            const card = document.createElement("article");

            card.className = "recording-card";

            const title = document.createElement("h4");

            title.textContent = recording.name;

            const date = document.createElement("p");

            date.textContent = formatRecordingDate(recording.createdAt);

            const duration = document.createElement("p");

            duration.textContent = `Duration: ${formatTime(recording.duration)}`;

            const audio = document.createElement("audio");

            audio.controls = true;

            audio.preload = "metadata";

            const audioUrl = URL.createObjectURL(recording.blob);

            playbackUrls.push(audioUrl);

            audio.src = audioUrl;

            const download = document.createElement("a");

            download.className = "download-link";

            download.textContent = "Download Recording";

            download.href = audioUrl;

            download.download = createRecordingFilename(
                recording.name,
                recording.mimeType
            );

            const deleteButton = document.createElement("button");

            deleteButton.type = "button";

            deleteButton.textContent = "Delete Recording";

            deleteButton.addEventListener("click", async function () {

                const confirmed = window.confirm(
                    `Delete "${recording.name}" permanently from this browser?`
                );

                if (!confirmed) return;

                try {

                    await deleteRecordingFromDatabase(recording.id);

                    updateStatus("Recording deleted.");

                    await renderRecordingLibrary();

                } catch (error) {

                    console.error("Delete error:", error);

                    updateStatus("Could not delete this recording.");

                }

            });

            card.appendChild(title);

            card.appendChild(date);

            card.appendChild(duration);

            card.appendChild(audio);

            card.appendChild(download);

            card.appendChild(deleteButton);

            playbackContainer.appendChild(card);

        });

    } catch (error) {

        console.error("Library error:", error);

        const errorMessage = document.createElement("p");

        errorMessage.textContent = "Could not load your recordings.";

        playbackContainer.appendChild(errorMessage);

    }

}


/* ==================================================
   18. RECORDING NAME INPUT
   ================================================== */

// Creates a name field for the next recording.

function getRecordingName() {

    const input = document.getElementById("recordingName");

    if (input && input.value.trim()) {

        return input.value.trim();

    }

    return `Terror Capture ${new Date().toLocaleString()}`;

}


// Adds a recording name input above the library.

function createRecordingNameInput() {

    if (!playbackContainer) return;

    if (document.getElementById("recordingName")) return;

    const label = document.createElement("label");

    label.htmlFor = "recordingName";

    label.textContent = "Recording name";

    const input = document.createElement("input");

    input.type = "text";

    input.id = "recordingName";

    input.placeholder = "Enter a name for your recording";

    input.maxLength = 80;

    input.autocomplete = "off";

    playbackContainer.appendChild(label);

    playbackContainer.appendChild(input);

}


/* ==================================================
   19. SAVE FINISHED RECORDING
   ================================================== */

// Combines the recorded audio chunks into one audio file,
// then saves the file and information in IndexedDB.

async function saveFinishedRecording() {

    if (recordingFailed || audioChunks.length === 0) {

        audioChunks = [];

        return;

    }

    const mimeType =
        (mediaRecorder && mediaRecorder.mimeType) ||
        (audioChunks[0] && audioChunks[0].type) ||
        "application/octet-stream";

    const audioBlob = new Blob(audioChunks, {
        type: mimeType
    });

    if (audioBlob.size === 0) {

        updateStatus("Recording was empty and could not be saved.");

        audioChunks = [];

        return;

    }

    const recording = {

        name: getRecordingName(),

        blob: audioBlob,

        mimeType: audioBlob.type || mimeType,

        duration: recordingElapsedMs,

        createdAt: Date.now(),

        fileSize: audioBlob.size

    };

    try {

        await saveRecordingToDatabase(recording);

        updateStatus("Recording saved successfully.");

        await renderRecordingLibrary();

    } catch (error) {

        console.error("Save error:", error);

        updateStatus("Recording could not be saved. Check browser storage.");

    }

    audioChunks = [];

}


/* ==================================================
   20. START RECORDING
   ================================================== */

// Requests microphone permission and starts recording.

async function startRecording() {

    if (!checkAudioSupport()) return;

    if (!database) {

        updateStatus("Recording storage is not ready.");

        return;

    }

    try {

        recordingFailed = false;

        audioChunks = [];

        resetTimer();

        updateButtons(true, false);

        updateStatus("Requesting microphone access...");

        audioStream = await navigator.mediaDevices.getUserMedia({

            audio: true

        });

        const options = getRecordingOptions();

        mediaRecorder = new MediaRecorder(audioStream, options);

        mediaRecorder.ondataavailable = function (event) {

            if (event.data && event.data.size > 0) {

                audioChunks.push(event.data);

            }

        };

        mediaRecorder.onerror = function (event) {

            console.error("MediaRecorder error:", event.error);

            recordingFailed = true;

            updateStatus("Recording error. Your recording may not be saved.");

            stopTimer();

            releaseMicrophone();

            resetRecordingButtons();

        };

        mediaRecorder.onstop = async function () {

            stopTimer();

            releaseMicrophone();

            resetRecordingButtons();

            if (isStoppingForNavigation) {

                audioChunks = [];

                return;

            }

            await saveFinishedRecording();

            mediaRecorder = null;

        };

        mediaRecorder.start();

        startTimer();

        updateStatus("Recording in progress...");

    } catch (error) {

        console.error("Recording start error:", error);

        recordingFailed = true;

        stopTimer();

        releaseMicrophone();

        resetRecordingButtons();

        mediaRecorder = null;

        updateStatus(getRecordingErrorMessage(error));

    }

}


/* ==================================================
   21. PAUSE AND RESUME RECORDING
   ================================================== */

// Pauses the current recording or resumes it.

function pauseRecording() {

    if (!mediaRecorder) return;

    if (mediaRecorder.state === "recording") {

        mediaRecorder.pause();

        stopTimer();

        updateButtons(true, true);

        updateStatus("Recording paused.");

        return;

    }

    if (mediaRecorder.state === "paused") {

        mediaRecorder.resume();

        startTimer();

        updateButtons(true, false);

        updateStatus("Recording resumed.");

    }

}


/* ==================================================
   22. STOP RECORDING
   ================================================== */

// Stops the current recording.
// The onstop event handles saving and cleanup.

function stopRecording() {

    if (!mediaRecorder) return;

    if (mediaRecorder.state !== "inactive") {

        stopTimer();

        updateStatus("Finishing recording...");

        mediaRecorder.stop();

    }

}


/* ==================================================
   23. BUTTON EVENT CONNECTIONS
   ================================================== */

// Connects the HTML buttons to their functions.

if (startButton) {

    startButton.addEventListener("click", startRecording);

}

if (pauseButton) {

    pauseButton.addEventListener("click", pauseRecording);

}

if (stopButton) {

    stopButton.addEventListener("click", stopRecording);

}


/* ==================================================
   24. COPYRIGHT INFORMATION
   ================================================== */

// Updates the copyright year automatically.

if (copyrightNotice) {

    copyrightNotice.textContent =
        `© ${new Date().getFullYear()} Terror Studio. All rights reserved.`;

}


/* ==================================================
   25. APPLICATION INITIALIZATION
   ================================================== */

// Prepares the application when the page loads.

async function initializeApp() {

    if (TerrorCapture.initialized) return;

    TerrorCapture.initialized = true;

    resetTimer();

    updateButtons(false);

    createRecordingNameInput();

    if (!checkAudioSupport()) {

        return;

    }

    updateStatus("Opening recording storage...");

    try {

        await openDatabase();

        await renderRecordingLibrary();

        updateStatus("Terror Capture is ready.");

    } catch (error) {

        console.error("Database initialization error:", error);

        updateStatus("Recording storage could not be opened.");

    }

    console.log(
        `${TerrorCapture.name} v${TerrorCapture.version} initialized.`
    );

}


/* ==================================================
   26. PAGE CLEANUP
   ================================================== */

// Releases the microphone when the user leaves the page.
// An unfinished recording is not saved during navigation.

window.addEventListener("pagehide", function () {

    isStoppingForNavigation = true;

    recordingFailed = true;

    stopTimer();

    if (mediaRecorder && mediaRecorder.state !== "inactive") {

        mediaRecorder.stop();

    }

    releaseMicrophone();

    clearPlaybackUrls();

    if (database) {

        database.close();

        database = null;

    }

});


/* ==================================================
   27. START APPLICATION
   ================================================== */

initializeApp();


/* ==================================================
   END OF TERROR CAPTURE AUDIO ENGINE v0.5.0

   BUILD IT.
   UNDERSTAND IT.
   OWN IT.
   PROTECT IT.
   FIX WHAT'S BROKEN.
   MONETIZE IT.
   ================================================== */
