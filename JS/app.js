
/* ==================================================
   TERROR CAPTURE
   Main JavaScript Application

   Owner: Terror Studio
   Version: 0.1.0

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
   Store basic application information.
   These values can be updated as the project grows.
*/

const TerrorCapture = {

    name: "Terror Capture",

    owner: "Terror Studio",

    version: "0.1.0",

    initialized: false

};


/* ==================================================
   2. COPYRIGHT YEAR
   ================================================== */

/*
   Automatically update the copyright year.

   This means we won't have to manually change
   the year every January.
*/

function updateCopyrightYear() {

    // Find the last paragraph inside the footer.
    const copyrightElement =
        document.querySelector("footer p:last-child");

    // Get the current year from the computer.
    const currentYear = new Date().getFullYear();

    // Update the copyright text if the element exists.
    if (copyrightElement) {

        copyrightElement.textContent =
            `© ${currentYear} Terror Studio. All rights reserved.`;

    }

}


/* ==================================================
   3. AUDIO RECORDING SUPPORT CHECK
   ================================================== */

/*
   Check whether the browser supports the technology
   we will need for audio recording.

   IMPORTANT:
   This checks support only.
   It does NOT activate the microphone.
*/

function checkAudioSupport() {

    // Check if the browser can request microphone access.
    const microphoneAvailable =
        !!(navigator.mediaDevices &&
           navigator.mediaDevices.getUserMedia);

    // Check if the browser supports MediaRecorder.
    const recorderAvailable =
        typeof window.MediaRecorder !== "undefined";

    // Both technologies are needed for our recording system.
    const audioSupported =
        microphoneAvailable && recorderAvailable;

    // Report the result in the browser developer console.
    console.info(
        "Audio recording support:",
        audioSupported ? "Available" : "Not available"
    );

    // Return the result so other functions can use it.
    return audioSupported;

}


/* ==================================================
   4. APPLICATION INITIALIZATION
   ================================================== */

/*
   This function starts the basic application setup.

   More features will be connected here later,
   including recording, file management and VoiceLink.
*/

function initializeApp() {

    // Update the copyright year.
    updateCopyrightYear();

    // Check whether audio recording is supported.
    checkAudioSupport();

    // Mark the application as initialized.
    TerrorCapture.initialized = true;

    // Display a message in the developer console.
    console.info(
        TerrorCapture.name + " initialized successfully."
    );

}


/* ==================================================
   5. START THE APPLICATION
   ================================================== */

/*
   Run the initialization function.

   Our JavaScript file is loaded at the bottom
   of index.html, so the page elements are available.
*/

initializeApp();


/* ==================================================
   END OF TERROR CAPTURE JAVASCRIPT
   ================================================== */
