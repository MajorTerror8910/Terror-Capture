
/* ==================================================
   TERROR CAPTURE
   Main JavaScript Application — Audio Engine

   Owner: Terror Studio
   Version: 0.3.0

   BUILD IT.
   UNDERSTAND IT.
   OWN IT.
   PROTECT IT.
   FIX WHAT'S BROKEN.
   MONETIZE IT.
   ================================================== */


/* ==================================================
   1. APPLICATION CONFIGURATION
   ================================================== */

/*
   Store the main project information.
   Update the version when we release improvements.
*/

const TerrorCapture = {

    name: "Terror Capture",

    owner: "Terror Studio",

    version: "0.3.0",

    initialized: false

};


/* ==================================================
   2. FIND HTML ELEMENTS
   ================================================== */

/*
   Connect JavaScript to the elements in index.html.
   Their IDs must match the HTML exactly.
*/

const startButton = document.getElementById("startRecording");
const pauseButton = document.getElementById("pauseRecording");
const stopButton = document.getElementById("stopRecording");

const statusDisplay = document.getElementById("recordingStatus");
const timerDisplay = document.getElementById("recordingTimer");
const playbackArea = document.getElementById("recordingPlayback");


/* ==================================================
   3. RECORDING VARIABLES
   ================================================== */

/*
   These variables hold information during recording.

   mediaRecorder = controls the recording.
   audioStream = microphone connection.
   audioChunks = collected audio data.
   audioUrl = temporary playback/download address.
*/

let mediaRecorder = null;

let audioStream = null;

let audioChunks = [];

let recordingSeconds = 0;

let recordingInterval = null;

let audioUrl = null;


/* ==================================================
   4. RECORDING TIMER
   ================================================== */

/*
   Convert elapsed seconds into MM:SS format.
*/

function updateTimer() {

    if (!timerDisplay) return;

    const minutes = Math.floor(recordingSeconds / 60);

    const seconds = recordingSeconds % 60;

    timerDisplay.textContent =
        String(minutes).padStart(2, "0") + ":" +
        String(seconds).padStart(2, "0");

}


/* Start the timer. */

function startTimer() {

    stopTimer();

    recordingInterval = setInterval(() => {

        recordingSeconds++;

        updateTimer();

    }, 1000);

}


/* Stop the timer. */

function stopTimer() {

    if (recordingInterval !== null) {

        clearInterval(recordingInterval);

        recordingInterval = null;

    }

}


/* ==================================================
   5. CHECK AUDIO SUPPORT
   ================================================== */

/*
   Check whether the browser supports:
   - Microphone access.
   - MediaRecorder audio recording.

   This does not request microphone permission.
*/

function checkAudioSupport() {

    const microphoneAvailable =
        !!(navigator.mediaDevices &&
           navigator.mediaDevices.getUserMedia);

    const recorderAvailable =
        typeof window.MediaRecorder !== "undefined";

    const audioSupported =
        microphoneAvailable && recorderAvailable;

    console.info(
        "Audio recording support:",
        audioSupported ? "Available" : "Not available"
    );

    return audioSupported;

}


/* ==================================================
   6. UPDATE RECORDING STATUS
   ================================================== */

/*
   One function controls the recording status display.
   This keeps status messages consistent.
*/

function updateStatus(message, statusClass = "") {

    if (!statusDisplay) return;

    statusDisplay.textContent = message;

    statusDisplay.className = statusClass
        ? "status " + statusClass
        : "status";

}


/* ==================================================
   7. RELEASE MICROPHONE
   ================================================== */

/*
   Stop all microphone tracks when recording ends.
   This releases the microphone for other applications.
*/

function releaseMicrophone() {

    if (audioStream) {

        audioStream.getTracks().forEach(track => {

            track.stop();

        });

        audioStream = null;

    }

}


/* ==================================================
   8. RESET RECORDING BUTTONS
   ================================================== */

/*
   Enable or disable buttons depending on recording state.
*/

function resetRecordingButtons() {

    if (startButton) {
        startButton.disabled = false;
    }

    if (pauseButton) {
        pauseButton.disabled = true;
        pauseButton.textContent = "Pause";
    }

    if (stopButton) {
        stopButton.disabled = true;
    }

}


/* ==================================================
   9. START RECORDING
   ================================================== */

/*
   Request microphone permission.
   Create a MediaRecorder.
   Begin collecting audio data.
*/

async function startRecording() {

    if (!checkAudioSupport()) {

        updateStatus(
            "Audio recording is not supported by this browser.",
            "warning"
        );

        return;

    }

    if (!startButton || !pauseButton || !stopButton ||
        !statusDisplay || !timerDisplay || !playbackArea) {

        console.error("Recorder HTML elements are missing.");

        return;

    }

    try {

        // Request permission to use the microphone.
        audioStream = await navigator.mediaDevices.getUserMedia({
            audio: true
        });

        // Clear data from the previous recording.
        audioChunks = [];

        recordingSeconds = 0;

        updateTimer();

        // Choose a recording format supported by the browser.
        let options = {};

        if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {

            options.mimeType = "audio/webm;codecs=opus";

        } else if (MediaRecorder.isTypeSupported("audio/webm")) {

            options.mimeType = "audio/webm";

        }

        // Create the recording engine.
        mediaRecorder = new MediaRecorder(audioStream, options);

        // Collect audio data as it becomes available.
        mediaRecorder.ondataavailable = (event) => {

            if (event.data && event.data.size > 0) {

                audioChunks.push(event.data);

            }

        };

        // Save the recording after stopping.
        mediaRecorder.onstop = saveRecording;

        // Handle unexpected recording errors.
        mediaRecorder.onerror = (event) => {

            console.error("MediaRecorder error:", event.error);

            stopTimer();

            releaseMicrophone();

            resetRecordingButtons();

            updateStatus(
                "An error interrupted the recording.",
                "warning"
            );

        };

        // Begin recording.
        mediaRecorder.start();

        // Update the interface.
        updateStatus("Recording...", "recording");

        startButton.disabled = true;

        pauseButton.disabled = false;

        stopButton.disabled = false;

        pauseButton.textContent = "Pause";

        // Start counting recording time.
        startTimer();

        console.info("Recording started.");

    } catch (error) {

        // Report microphone or recording errors.
        console.error("Recording error:", error);

        stopTimer();

        releaseMicrophone();

        resetRecordingButtons();

        updateStatus(
            "Microphone access failed. Check your browser permissions.",
            "warning"
        );

    }

}


/* ==================================================
   10. PAUSE AND RESUME RECORDING
   ================================================== */

/*
   The same button switches between Pause and Resume.
*/

function pauseRecording() {

    if (!mediaRecorder) return;

    if (mediaRecorder.state === "recording") {

        // Temporarily pause audio capture.
        mediaRecorder.pause();

        stopTimer();

        pauseButton.textContent = "Resume";

        updateStatus("Recording paused.", "warning");

    } else if (mediaRecorder.state === "paused") {

        // Continue capturing audio.
        mediaRecorder.resume();

        startTimer();

        pauseButton.textContent = "Pause";

        updateStatus("Recording...", "recording");

    }

}


/* ==================================================
   11. STOP RECORDING
   ================================================== */

/*
   Stop audio capture.
   Stop the timer.
   Release microphone access.
*/

function stopRecording() {

    if (!mediaRecorder) return;

    if (mediaRecorder.state !== "inactive") {

        mediaRecorder.stop();

    }

    stopTimer();

    releaseMicrophone();

    // Prevent additional recording actions.
    stopButton.disabled = true;

    pauseButton.disabled = true;

    startButton.disabled = false;

    updateStatus("Preparing your recording...", "");

}


/* ==================================================
   12. SAVE AND DISPLAY RECORDING
   ================================================== */

/*
   Combine the collected audio chunks into one file.
   Create a player and a download link.
*/

function saveRecording() {

    // Make sure audio data was captured.
    if (audioChunks.length === 0) {

        updateStatus("No audio was captured.", "warning");

        resetRecordingButtons();

        return;

    }

    // Identify the recording format.
    const audioType =
        mediaRecorder.mimeType || "audio/webm";

    // Combine the audio chunks.
    const audioBlob = new Blob(audioChunks, {
        type: audioType
    });

    // Release the previous temporary file address.
    if (audioUrl) {

        URL.revokeObjectURL(audioUrl);

    }

    // Create a temporary address for the recording.
    audioUrl = URL.createObjectURL(audioBlob);

    // Clear the previous playback interface.
    playbackArea.innerHTML = "";

    // Create an audio player.
    const audioPlayer = document.createElement("audio");

    audioPlayer.controls = true;

    audioPlayer.src = audioUrl;

    // Create a download link.
    const downloadLink = document.createElement("a");

    downloadLink.href = audioUrl;

    // Use an appropriate file extension.
    const extension = audioType.includes("ogg")
        ? "ogg"
        : audioType.includes("mp4")
        ? "mp4"
        : "webm";

    downloadLink.download =
        "terror-capture-recording." + extension;

    downloadLink.textContent = "Download Recording";

    downloadLink.className = "btn-primary";

    // Add the player and download link to the page.
    playbackArea.appendChild(audioPlayer);

    playbackArea.appendChild(downloadLink);

    // Update the recording status.
    updateStatus(
        "Recording ready to play or download.",
        "success"
    );

    // Reset the timer for the next recording.
    recordingSeconds = 0;

    updateTimer();

    // Clear recording data from memory.
    audioChunks = [];

    // Reset the recording controls.
    resetRecordingButtons();

    console.info("Recording saved successfully.");

}


/* ==================================================
   13. CONNECT RECORDING BUTTONS
   ================================================== */

/*
   Connect the HTML buttons to their JavaScript functions.
*/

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
   14. COPYRIGHT YEAR
   ================================================== */

/*
   Automatically update the copyright year.
*/

function updateCopyrightYear() {

    const copyrightElement =
        document.querySelector("footer p:last-child");

    if (copyrightElement) {

        copyrightElement.textContent =
            "© " + new Date().getFullYear() +
            " Terror Studio. All rights reserved.";

    }

}


/* ==================================================
   15. APPLICATION INITIALIZATION
   ================================================== */

/*
   Start the application and prepare its interface.
*/

function initializeApp() {

    // Update the copyright year.
    updateCopyrightYear();

    // Set the initial timer.
    updateTimer();

    // Check whether audio recording is supported.
    if (!checkAudioSupport()) {

        updateStatus(
            "Audio recording is not supported by this browser.",
            "warning"
        );

    } else {

        updateStatus("Ready to record.");

    }

    // Set the initial button states.
    resetRecordingButtons();

    // Mark the application as initialized.
    TerrorCapture.initialized = true;

    console.info(
        TerrorCapture.name +
        " version " +
        TerrorCapture.version +
        " initialized successfully."
    );

}


/* ==================================================
   16. START THE APPLICATION
   ================================================== */

// Run initialization after the HTML has loaded.
// The JavaScript file is connected at the bottom of index.html.

initializeApp();


/* ==================================================
   END OF TERROR CAPTURE JAVASCRIPT
   ================================================== */
