
/* ==================================================
   TERROR CAPTURE
   MAIN JAVASCRIPT APPLICATION — AUDIO ENGINE

   Owner: Terror Studio
   Version: 0.4.0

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
   This object stores the main application information.

   We can use it later for:
   - Application settings.
   - Version tracking.
   - User preferences.
   - Future application modules.
*/

const TerrorCapture = {

    name: "Terror Capture",

    owner: "Terror Studio",

    version: "0.4.0",

    initialized: false

};


/* ==================================================
   2. FIND HTML ELEMENTS
   ================================================== */

/*
   JavaScript needs to find the HTML elements
   before it can control them.

   IMPORTANT:
   The IDs below must match index.html exactly.
*/

const startButton =
    document.getElementById("startRecording");

const pauseButton =
    document.getElementById("pauseRecording");

const stopButton =
    document.getElementById("stopRecording");

const statusDisplay =
    document.getElementById("recordingStatus");

const timerDisplay =
    document.getElementById("recordingTimer");

const playbackArea =
    document.getElementById("recordingPlayback");


/* ==================================================
   3. RECORDING VARIABLES
   ================================================== */

/*
   These variables store information while recording.

   mediaRecorder:
   Controls the actual recording process.

   audioStream:
   Holds the microphone connection.

   audioChunks:
   Stores pieces of recorded audio.

   audioUrl:
   Temporary address used for playback and download.

   recordingElapsedMs:
   Tracks accumulated recording time.

   recordingStartedAt:
   Records when the current recording interval began.
*/

let mediaRecorder = null;

let audioStream = null;

let audioChunks = [];

let audioUrl = null;

let recordingMimeType = "";

let recordingElapsedMs = 0;

let recordingStartedAt = null;

let recordingInterval = null;

let recordingFailed = false;


/* ==================================================
   4. RECORDING TIMER
   ================================================== */

/*
   We use performance.now() instead of simply
   counting one second per interval.

   This helps the timer remain accurate when
   mobile browsers temporarily slow down timers.
*/


/* Calculate the actual elapsed recording time. */

function getElapsedTime() {

    let elapsed = recordingElapsedMs;

    if (recordingStartedAt !== null) {

        elapsed += performance.now() - recordingStartedAt;

    }

    return elapsed;

}


/* Display elapsed time in MM:SS format. */

function updateTimer() {

    if (!timerDisplay) return;

    const totalSeconds = Math.floor(
        getElapsedTime() / 1000
    );

    const hours = Math.floor(totalSeconds / 3600);

    const minutes = Math.floor(
        (totalSeconds % 3600) / 60
    );

    const seconds = totalSeconds % 60;

    if (hours > 0) {

        timerDisplay.textContent =
            String(hours).padStart(2, "0") + ":" +
            String(minutes).padStart(2, "0") + ":" +
            String(seconds).padStart(2, "0");

    } else {

        timerDisplay.textContent =
            String(minutes).padStart(2, "0") + ":" +
            String(seconds).padStart(2, "0");

    }

}


/* Start or resume the timer. */

function startTimer() {

    stopTimer();

    recordingStartedAt = performance.now();

    recordingInterval = setInterval(() => {

        updateTimer();

    }, 250);

    updateTimer();

}


/* Pause or stop the timer. */

function stopTimer() {

    if (recordingStartedAt !== null) {

        recordingElapsedMs +=
            performance.now() - recordingStartedAt;

        recordingStartedAt = null;

    }

    if (recordingInterval !== null) {

        clearInterval(recordingInterval);

        recordingInterval = null;

    }

    updateTimer();

}


/* Reset the timer for a new recording. */

function resetTimer() {

    stopTimer();

    recordingElapsedMs = 0;

    updateTimer();

}


/* ==================================================
   5. CHECK AUDIO SUPPORT
   ================================================== */

/*
   Before recording, check whether the browser supports:

   1. Microphone access.
   2. MediaRecorder.
   3. A secure browsing environment.

   Microphone access normally requires HTTPS.
   Localhost is also treated as a secure environment.
*/

function checkAudioSupport() {

    const secureConnection =
        window.isSecureContext !== false;

    const microphoneAvailable =
        !!(
            navigator.mediaDevices &&
            navigator.mediaDevices.getUserMedia
        );

    const recorderAvailable =
        typeof window.MediaRecorder !== "undefined";

    const audioSupported =
        secureConnection &&
        microphoneAvailable &&
        recorderAvailable;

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
   One function controls the status message.

   Examples:
   Ready to record.
   Requesting microphone permission.
   Recording.
   Recording paused.
   Recording saved.
   Recording error.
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
   Microphones use media tracks.

   When recording finishes, we stop those tracks.
   This releases microphone access for other applications.
*/

function releaseMicrophone() {

    if (!audioStream) return;

    audioStream.getTracks().forEach(track => {

        track.stop();

    });

    audioStream = null;

}


/* ==================================================
   8. RESET RECORDING BUTTONS
   ================================================== */

/*
   Return the buttons to their starting positions.

   Start = enabled.
   Pause = disabled.
   Stop = disabled.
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
   9. RECORDING FORMAT SELECTION
   ================================================== */

/*
   Different browsers support different audio formats.

   Instead of assuming that every browser supports
   WebM, we check which formats are available.

   The browser selects its default format if none
   of these explicitly listed formats are supported.
*/

function getRecordingOptions() {

    const formats = [

        "audio/webm;codecs=opus",

        "audio/webm",

        "audio/ogg;codecs=opus",

        "audio/mp4"

    ];

    for (const format of formats) {

        if (MediaRecorder.isTypeSupported(format)) {

            console.info("Selected audio format:", format);

            return {
                mimeType: format
            };

        }

    }

    console.info(
        "Using browser's default recording format."
    );

    return {};

}


/* ==================================================
   10. RECORDING ERROR HANDLING
   ================================================== */

/*
   Translate technical browser errors into
   understandable messages.

   This helps users understand what went wrong.
*/

function getRecordingErrorMessage(error) {

    if (!error) {

        return "An unknown recording error occurred.";

    }

    switch (error.name) {

        case "NotAllowedError":

        case "PermissionDeniedError":

            return "Microphone permission was denied. Allow microphone access in your browser.";

        case "NotFoundError":

        case "DevicesNotFoundError":

            return "No microphone was found on this device.";

        case "NotReadableError":

        case "TrackStartError":

            return "The microphone may already be in use by another application.";

        case "OverconstrainedError":

            return "The microphone cannot meet the requested audio settings.";

        case "SecurityError":

            return "Microphone access requires a secure connection.";

        case "AbortError":

            return "The microphone request was interrupted.";

        default:

            return "Recording failed. Please check your microphone and try again.";

    }

}


/* ==================================================
   11. START RECORDING
   ================================================== */

/*
   This function:

   1. Checks browser support.
   2. Requests microphone permission.
   3. Creates the recording engine.
   4. Collects audio data.
   5. Updates the interface.
*/

async function startRecording() {

    if (!checkAudioSupport()) {

        updateStatus(
            "Microphone recording requires browser support and a secure connection.",
            "warning"
        );

        return;

    }


    /* Make sure the required HTML elements exist. */

    if (
        !startButton ||
        !pauseButton ||
        !stopButton ||
        !statusDisplay ||
        !timerDisplay ||
        !playbackArea
    ) {

        console.error(
            "Recorder HTML elements are missing."
        );

        updateStatus(
            "Recorder interface is incomplete.",
            "warning"
        );

        return;

    }


    /* Prevent multiple simultaneous start requests. */

    if (mediaRecorder || audioStream) {

        return;

    }

    startButton.disabled = true;

    pauseButton.disabled = true;

    stopButton.disabled = true;

    updateStatus(
        "Requesting microphone permission...",
        "warning"
    );


    try {

        /* REQUEST MICROPHONE ACCESS */

        audioStream =
            await navigator.mediaDevices.getUserMedia({

                audio: true

            });


        /* CLEAR PREVIOUS RECORDING DATA */

        audioChunks = [];

        recordingFailed = false;

        recordingMimeType = "";

        resetTimer();


        /* SELECT A SUPPORTED RECORDING FORMAT */

        const recordingOptions = getRecordingOptions();


        /* CREATE THE AUDIO RECORDING ENGINE */

        mediaRecorder = new MediaRecorder(
            audioStream,
            recordingOptions
        );

        recordingMimeType = mediaRecorder.mimeType || "";


        /* COLLECT AUDIO DATA */

        mediaRecorder.ondataavailable = (event) => {

            if (event.data && event.data.size > 0) {

                audioChunks.push(event.data);

            }

        };


        /* HANDLE RECORDING COMPLETION */

        mediaRecorder.onstop = () => {

            releaseMicrophone();

            if (!recordingFailed) {

                saveRecording();

            } else {

                audioChunks = [];

            }

            mediaRecorder = null;

        };


        /* HANDLE RECORDING ERRORS */

        mediaRecorder.onerror = (event) => {

            console.error(
                "MediaRecorder error:",
                event.error
            );

            recordingFailed = true;

            stopTimer();

            releaseMicrophone();

            resetRecordingButtons();

            updateStatus(
                getRecordingErrorMessage(event.error),
                "warning"
            );

        };


        /* START RECORDING */

        mediaRecorder.start(1000);


        /* UPDATE THE INTERFACE */

        updateStatus(
            "Recording...",
            "recording"
        );

        pauseButton.disabled = false;

        stopButton.disabled = false;

        pauseButton.textContent = "Pause";


        /* START THE TIMER */

        startTimer();

        console.info(
            "Terror Capture recording started."
        );


    } catch (error) {

        console.error(
            "Recording startup error:",
            error
        );

        recordingFailed = true;

        stopTimer();

        releaseMicrophone();

        mediaRecorder = null;

        audioChunks = [];

        resetRecordingButtons();

        updateStatus(
            getRecordingErrorMessage(error),
            "warning"
        );

    }

}


/* ==================================================
   12. PAUSE AND RESUME RECORDING
   ================================================== */

/*
   The same button handles two actions.

   Recording = Pause.
   Paused = Resume.

   The timer also pauses and resumes with the recorder.
*/

function pauseRecording() {

    if (!mediaRecorder || !pauseButton) return;


    /* PAUSE */

    if (mediaRecorder.state === "recording") {

        mediaRecorder.pause();

        stopTimer();

        pauseButton.textContent = "Resume";

        updateStatus(
            "Recording paused.",
            "warning"
        );

        console.info("Recording paused.");

    }


    /* RESUME */

    else if (mediaRecorder.state === "paused") {

        mediaRecorder.resume();

        startTimer();

        pauseButton.textContent = "Pause";

        updateStatus(
            "Recording...",
            "recording"
        );

        console.info("Recording resumed.");

    }

}


/* ==================================================
   13. STOP RECORDING
   ================================================== */

/*
   Stop audio capture.

   The browser will finish delivering the final
   audio data before triggering the stop event.

   The stop event then calls saveRecording().
*/

function stopRecording() {

    if (!mediaRecorder) return;

    if (mediaRecorder.state === "inactive") return;

    try {

        stopTimer();

        pauseButton.disabled = true;

        stopButton.disabled = true;

        updateStatus(
            "Preparing your recording...",
            ""
        );

        mediaRecorder.stop();

        console.info("Recording stopped.");

    } catch (error) {

        console.error(
            "Could not stop recording:",
            error
        );

        recordingFailed = true;

        stopTimer();

        releaseMicrophone();

        mediaRecorder = null;

        audioChunks = [];

        resetRecordingButtons();

        updateStatus(
            "Could not finish the recording.",
            "warning"
        );

    }

}


/* ==================================================
   14. GENERATE RECORDING FILENAME
   ================================================== */

/*
   Give each recording a unique filename.

   Example:
   terror-capture-2026-12-31T14-30-00-000Z.webm

   This prevents recordings from having
   identical default filenames.
*/

function generateRecordingFilename(extension) {

    const timestamp = new Date()
        .toISOString()
        .replace(/[:.]/g, "-");

    return "terror-capture-" +
        timestamp +
        "." +
        extension;

}


/* ==================================================
   15. DETERMINE FILE EXTENSION
   ================================================== */

/*
   Match the downloaded file extension
   to the actual audio format.
*/

function getFileExtension(audioType) {

    const type = audioType.toLowerCase();

    if (type.includes("ogg")) {

        return "ogg";

    }

    if (type.includes("mp4")) {

        return "m4a";

    }

    if (type.includes("webm")) {

        return "webm";

    }

    return "audio";

}


/* ==================================================
   16. SAVE AND DISPLAY RECORDING
   ================================================== */

/*
   This function:

   1. Combines the audio chunks.
   2. Creates an audio file.
   3. Creates a temporary playback URL.
   4. Creates an audio player.
   5. Creates a download link.
*/

function saveRecording() {


    /* CHECK THAT AUDIO DATA EXISTS */

    if (audioChunks.length === 0) {

        updateStatus(
            "No audio was captured. Try recording again.",
            "warning"
        );

        resetRecordingButtons();

        return;

    }


    /* IDENTIFY THE AUDIO FORMAT */

    const audioType =
        recordingMimeType ||
        audioChunks.find(chunk => chunk.type)?.type ||
        "audio/webm";


    /* COMBINE AUDIO CHUNKS INTO ONE FILE */

    const audioBlob = new Blob(audioChunks, {

        type: audioType

    });


    /* CHECK FILE SIZE */

    if (audioBlob.size === 0) {

        updateStatus(
            "The recording file is empty.",
            "warning"
        );

        audioChunks = [];

        resetRecordingButtons();

        return;

    }


    /* RELEASE THE PREVIOUS TEMPORARY URL */

    if (audioUrl) {

        URL.revokeObjectURL(audioUrl);

        audioUrl = null;

    }


    /* CREATE A NEW TEMPORARY AUDIO URL */

    audioUrl = URL.createObjectURL(audioBlob);


    /* CLEAR THE OLD PLAYBACK INTERFACE */

    playbackArea.replaceChildren();


    /* CREATE AUDIO PLAYER */

    const audioPlayer =
        document.createElement("audio");

    audioPlayer.controls = true;

    audioPlayer.preload = "metadata";

    audioPlayer.src = audioUrl;


    /* CREATE DOWNLOAD LINK */

    const downloadLink =
        document.createElement("a");

    downloadLink.href = audioUrl;

    const extension =
        getFileExtension(audioType);

    downloadLink.download =
        generateRecordingFilename(extension);

    downloadLink.textContent =
        "Download Recording";

    downloadLink.className =
        "download-link";


    /* ADD ELEMENTS TO THE PLAYBACK AREA */

    playbackArea.appendChild(audioPlayer);

    playbackArea.appendChild(downloadLink);


    /* UPDATE RECORDING STATUS */

    updateStatus(
        "Recording ready to play or download.",
        "success"
    );


    /* CLEAR RECORDED DATA FROM MEMORY */

    audioChunks = [];


    /* RESET RECORDING CONTROLS */

    resetRecordingButtons();


    /* RECORDING COMPLETED */

    console.info(
        "Recording saved successfully.",
        {
            fileSize: audioBlob.size,
            format: audioType
        }
    );

}


/* ==================================================
   17. CONNECT HTML BUTTONS
   ================================================== */

/*
   Connect each HTML button to its function.

   HTML button ID       JavaScript function

   startRecording       startRecording()
   pauseRecording       pauseRecording()
   stopRecording        stopRecording()
*/

if (startButton) {

    startButton.addEventListener(
        "click",
        startRecording
    );

}

if (pauseButton) {

    pauseButton.addEventListener(
        "click",
        pauseRecording
    );

}

if (stopButton) {

    stopButton.addEventListener(
        "click",
        stopRecording
    );

}


/* ==================================================
   18. COPYRIGHT YEAR
   ================================================== */

/*
   Update the copyright year automatically.

   A dedicated HTML ID prevents accidentally
   changing another paragraph in the footer.
*/

function updateCopyrightYear() {

    const copyrightElement =
        document.getElementById("copyrightNotice");

    if (copyrightElement) {

        copyrightElement.textContent =
            "© " +
            new Date().getFullYear() +
            " Terror Studio. All rights reserved.";

    }

}


/* ==================================================
   19. APPLICATION INITIALIZATION
   ================================================== */

/*
   This function prepares the application.

   It runs when the browser loads the JavaScript file.
*/

function initializeApp() {

    /* Update copyright year */

    updateCopyrightYear();


    /* Initialize timer */

    resetTimer();


    /* Set initial button states */

    resetRecordingButtons();


    /* Check audio support */

    if (!checkAudioSupport()) {

        updateStatus(
            "Recording unavailable. Check browser support and HTTPS.",
            "warning"
        );

    } else {

        updateStatus(
            "Ready to record.",
            ""
        );

    }


    /* Mark application as initialized */

    TerrorCapture.initialized = true;


    /* Display application information in the console */

    console.info(
        TerrorCapture.name +
        " version " +
        TerrorCapture.version +
        " initialized successfully."
    );

}


/* ==================================================
   20. APPLICATION CLEANUP
   ================================================== */

/*
   Clean up microphone access and temporary files
   when the user leaves or reloads the page.

   This helps prevent unnecessary resource usage.
*/

window.addEventListener("pagehide", () => {

    recordingFailed = true;

    stopTimer();

    if (
        mediaRecorder &&
        mediaRecorder.state !== "inactive"
    ) {

        try {

            mediaRecorder.stop();

        } catch (error) {

            console.warn(
                "Recording cleanup warning:",
                error
            );

        }

    }

    releaseMicrophone();

    if (audioUrl) {

        URL.revokeObjectURL(audioUrl);

        audioUrl = null;

    }

});


/* ==================================================
   21. START THE APPLICATION
   ================================================== */

/*
   Start the application after the HTML has loaded.

   The JavaScript connection is at the bottom
   of index.html, so the HTML elements are available.
*/

initializeApp();


/* ==================================================
   END OF TERROR CAPTURE JAVASCRIPT

   Version: 0.4.0
   Owner: Terror Studio
   ================================================== */
