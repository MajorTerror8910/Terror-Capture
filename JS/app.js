
/* ==================================================
   TERROR CAPTURE
   MAIN APPLICATION — AUDIO ENGINE

   Owner: Terror Studio
   Version: 0.5.1

   BUILD IT.
   UNDERSTAND IT.
   OWN IT.
   PROTECT IT.
   FIX WHAT'S BROKEN.
   MONETIZE IT.

   FEATURES:
   1. Microphone recording.
   2. Recording timer.
   3. Pause and resume.
   4. Multiple saved recordings.
   5. Recording names and timestamps.
   6. IndexedDB browser storage.
   7. Individual audio playback.
   8. Individual downloads.
   9. Individual recording deletion.

   STORAGE NOTE:
   IndexedDB stores recordings locally in the browser.
   It is not cloud storage or cross-device synchronization.
   ================================================== */


/* ==================================================
   1. APPLICATION CONFIGURATION
   ================================================== */

const TerrorCapture = {
    name: "Terror Capture",
    owner: "Terror Studio",
    version: "0.5.1",
    initialized: false
};


/* ==================================================
   2. HTML ELEMENT CONNECTIONS
   ================================================== */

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

let mediaRecorder = null;
let audioStream = null;

let audioChunks = [];

let recordingElapsedMs = 0;
let recordingStartedAt = 0;
let recordingInterval = null;

let recordingFailed = false;
let isStoppingForNavigation = false;
let isSavingRecording = false;

let playbackUrls = [];


/* ==================================================
   4. DATABASE CONFIGURATION
   ================================================== */

const DATABASE_NAME = "TerrorCaptureDatabase";
const DATABASE_VERSION = 1;
const STORE_NAME = "recordings";

let database = null;


/* ==================================================
   5. TIMER SYSTEM
   ================================================== */

// Converts milliseconds into MM:SS or HH:MM:SS.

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


// Updates the timer display.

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


// Stops the timer and preserves elapsed time.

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


// Resets the timer.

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

function updateStatus(message) {

    if (recordingStatus) {

        recordingStatus.textContent = message;

    }

}


function updateButtons(recording, paused = false) {

    if (startButton) {

        startButton.disabled = recording;

    }

    if (pauseButton) {

        pauseButton.disabled = !recording;

        pauseButton.textContent = paused
            ? "Resume Recording"
            : "Pause Recording";

    }

    if (stopButton) {

        stopButton.disabled = !recording;

    }

}


function resetRecordingButtons() {

    updateButtons(false, false);

}


/* ==================================================
   7. MICROPHONE MANAGEMENT
   ================================================== */

function releaseMicrophone() {

    if (!audioStream) return;

    audioStream.getTracks().forEach(track => {

        track.stop();

    });

    audioStream = null;

}


/* ==================================================
   8. AUDIO SUPPORT CHECK
   ================================================== */

function checkAudioSupport() {

    if (!window.isSecureContext) {

        updateStatus("Microphone access requires HTTPS or localhost.");

        return false;

    }

    if (!navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia) {

        updateStatus("Microphone recording is not supported.");

        return false;

    }

    if (!window.MediaRecorder) {

        updateStatus("This browser does not support audio recording.");

        return false;

    }

    return true;

}


/* ==================================================
   9. AUDIO FORMAT SELECTION
   ================================================== */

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

    return {};

}


/* ==================================================
   10. ERROR MESSAGES
   ================================================== */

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
            return "The microphone is already in use.";

        case "SecurityError":
            return "Microphone access was blocked.";

        case "AbortError":
            return "Microphone access was interrupted.";

        default:
            return error.message || "Recording could not start.";

    }

}


/* ==================================================
   11. OPEN DATABASE
   ================================================== */

// Opens IndexedDB and creates the recordings store
// if it does not already exist.

function openDatabase() {

    return new Promise((resolve, reject) => {

        if (!window.indexedDB) {

            reject(new Error("IndexedDB is not supported."));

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

function saveRecordingToDatabase(recording) {

    return new Promise((resolve, reject) => {

        if (!database) {

            reject(new Error("Database is unavailable."));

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

            reject(request.error || new Error("Recording could not save."));

        };

    });

}


/* ==================================================
   13. READ SAVED RECORDINGS
   ================================================== */

function getSavedRecordings() {

    return new Promise((resolve, reject) => {

        if (!database) {

            reject(new Error("Database is unavailable."));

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
   14. DELETE SAVED RECORDING
   ================================================== */

function deleteRecordingFromDatabase(id) {

    return new Promise((resolve, reject) => {

        if (!database) {

            reject(new Error("Database is unavailable."));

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

            reject(request.error || new Error("Recording could not delete."));

        };

    });

}


/* ==================================================
   15. RECORDING INFORMATION
   ================================================== */

function formatRecordingDate(timestamp) {

    return new Date(timestamp).toLocaleString();

}


// Generates a safe download filename.

function createRecordingFilename(name, mimeType) {

    const safeName = name
        .trim()
        .replace(/[^a-z0-9_-]/gi, "_")
        .replace(/_+/g, "_")
        .slice(0, 60) || "Terror_Capture_Recording";

    const type = (mimeType || "").toLowerCase();

    let extension = "audio";

    if (type.includes("ogg")) extension = "ogg";
    else if (type.includes("mp4")) extension = "m4a";
    else if (type.includes("mpeg")) extension = "mp3";
    else if (type.includes("wav")) extension = "wav";
    else if (type.includes("webm")) extension = "webm";

    return `${safeName}.${extension}`;

}


/* ==================================================
   16. PLAYBACK URL MANAGEMENT
   ================================================== */

// Temporary URLs allow the browser to play saved Blob files.

function clearPlaybackUrls() {

    playbackUrls.forEach(url => {

        URL.revokeObjectURL(url);

    });

    playbackUrls = [];

}


/* ==================================================
   17. RECORDING NAME INPUT
   ================================================== */

// Creates the recording name input once.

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


// Uses the entered name or creates a default name.

function getRecordingName() {

    const input = document.getElementById("recordingName");

    if (input && input.value.trim()) {

        return input.value.trim();

    }

    return `Terror Capture ${new Date().toLocaleString()}`;

}


/* ==================================================
   18. RECORDING LIBRARY DISPLAY
   ================================================== */

async function renderRecordingLibrary() {

    if (!playbackContainer) return;

    // Clear previous playback URLs.
    clearPlaybackUrls();

    // Rebuild the library container.
    playbackContainer.innerHTML = "";

    const heading = document.createElement("h3");

    heading.textContent = "My Recordings";

    playbackContainer.appendChild(heading);

    // Recreate the name input after clearing the container.
    createRecordingNameInput();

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

            duration.textContent =
                `Duration: ${formatTime(recording.duration)}`;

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
   19. SAVE FINISHED RECORDING
   ================================================== */

// Combines audio chunks into one Blob and saves it.

async function saveFinishedRecording() {

    if (recordingFailed || audioChunks.length === 0) {

        audioChunks = [];

        return;

    }

    if (isSavingRecording) return;

    isSavingRecording = true;

    try {

        const mimeType =
            (mediaRecorder && mediaRecorder.mimeType) ||
            (audioChunks[0] && audioChunks[0].type) ||
            "application/octet-stream";

        const audioBlob = new Blob(audioChunks, {
            type: mimeType
        });

        if (audioBlob.size === 0) {

            updateStatus("Recording was empty and could not be saved.");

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

        await saveRecordingToDatabase(recording);

        updateStatus("Recording saved successfully.");

        await renderRecordingLibrary();

    } catch (error) {

        console.error("Recording save error:", error);

        updateStatus("Recording could not be saved. Check browser storage.");

    } finally {

        audioChunks = [];

        isSavingRecording = false;

    }

}


/* ==================================================
   20. START RECORDING
   ================================================== */

async function startRecording() {

    if (!checkAudioSupport()) return;

    if (!database) {

        updateStatus("Recording storage is not ready.");

        return;

    }

    if (mediaRecorder && mediaRecorder.state !== "inactive") {

        updateStatus("A recording is already active.");

        return;

    }

    try {

        recordingFailed = false;

        isStoppingForNavigation = false;

        audioChunks = [];

        resetTimer();

        updateButtons(true, false);

        updateStatus("Requesting microphone access...");

        audioStream = await navigator.mediaDevices.getUserMedia({
            audio: true
        });

        const options = getRecordingOptions();

        mediaRecorder = new MediaRecorder(audioStream, options);

        // Collect audio data.
        mediaRecorder.ondataavailable = function (event) {

            if (event.data && event.data.size > 0) {

                audioChunks.push(event.data);

            }

        };

        // Handle recording errors.
        mediaRecorder.onerror = function (event) {

            console.error("MediaRecorder error:", event.error);

            recordingFailed = true;

            stopTimer();

            releaseMicrophone();

            resetRecordingButtons();

            updateStatus("Recording error. This recording may not be saved.");

        };

        // Handle the end of recording.
        mediaRecorder.onstop = async function () {

            stopTimer();

            releaseMicrophone();

            resetRecordingButtons();

            if (isStoppingForNavigation) {

                audioChunks = [];

                mediaRecorder = null;

                return;

            }

            await saveFinishedRecording();

            mediaRecorder = null;

        };

        // Start capturing audio.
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

if (copyrightNotice) {

    copyrightNotice.textContent =
        `© ${new Date().getFullYear()} Terror Studio. All rights reserved.`;

}


/* ==================================================
   25. APPLICATION INITIALIZATION
   ================================================== */

async function initializeApp() {

    if (TerrorCapture.initialized) return;

    TerrorCapture.initialized = true;

    resetTimer();

    updateButtons(false);

    if (copyrightNotice) {

        copyrightNotice.textContent =
            `© ${new Date().getFullYear()} Terror Studio. All rights reserved.`;

    }

    if (!checkAudioSupport()) {

        return;

    }

    updateStatus("Opening recording storage...");

    try {

        await openDatabase();

        await renderRecordingLibrary();

        updateStatus("Terror Capture is ready.");

    } catch (error) {

        console.error("Initialization error:", error);

        updateStatus("Recording storage could not be opened.");

    }

    console.log(
        `${TerrorCapture.name} v${TerrorCapture.version} initialized.`
    );

}


/* ==================================================
   26. PAGE CLEANUP
   ================================================== */

// Releases the microphone when leaving the page.
// Unfinished recordings are discarded during navigation.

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
   END OF TERROR CAPTURE AUDIO ENGINE

   Version: 0.5.1

   BUILD IT.
   UNDERSTAND IT.
   OWN IT.
   PROTECT IT.
   FIX WHAT'S BROKEN.
   MONETIZE IT.
   ================================================== */
