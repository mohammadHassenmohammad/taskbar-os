/**
 * TaskBar OS — Native Speech Recognition (STT) Client Service
 *
 * Implements:
 * - Real-time incremental speech transcription via browser SpeechRecognition API
 * - Dual-phase transcription: interim partials + final committed text
 * - Dynamic silence detection to auto-commit when the user pauses
 * - Recording duration timer and audio activity metering
 * - Permission interrogation and friendly recovery diagnostics
 * - Clean cancellation and resource teardown
 */

export class SpeechRecognitionService {
  constructor() {
    this.recognition = null;
    this.isListening = false;
    this.isExplicitlyListening = false;
    this.language = 'en-US';
    this.silenceThresholdMs = 2200; // Auto-finish when user pauses
    this.silenceTimer = null;
    this.durationTimer = null;
    this.recordingDurationSec = 0;
    this.partialTranscript = '';
    this.finalTranscript = '';
    this.permissionState = 'prompt'; // 'granted' | 'prompt' | 'denied'

    // Callbacks
    this.onInterimResult = null;
    this.onFinalResult = null;
    this.onError = null;
    this.onStart = null;
    this.onEnd = null;
    this.onDurationUpdate = null;

    this.checkPermissionStatus();
  }

  /**
   * Detects browser SpeechRecognition support
   */
  static isSupported() {
    if (typeof window === 'undefined') return false;
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  /**
   * Interrogates browser microphone permission status
   */
  async checkPermissionStatus() {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return;
    try {
      const status = await navigator.permissions.query({ name: 'microphone' });
      this.permissionState = status.state;
      status.onchange = () => {
        this.permissionState = status.state;
      };
    } catch {
      // Ignore if permission query not supported
    }
  }

  /**
   * Starts listening for voice input
   */
  startListening(options = {}) {
    if (this.isListening) return;

    const SpeechRec = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
    if (!SpeechRec) {
      if (this.onError) {
        this.onError('Speech recognition is not supported in this browser. Please use Chrome, Edge, or Safari.', 'not-supported');
      }
      return;
    }

    try {
      this.language = options.language || this.language || 'en-US';
      this.silenceThresholdMs = options.silenceThresholdMs || this.silenceThresholdMs || 2200;
      this.isExplicitlyListening = true;

      this.recognition = new SpeechRec();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = this.language;

      this.partialTranscript = '';
      this.finalTranscript = '';
      this.recordingDurationSec = 0;

      this.recognition.onstart = () => {
        this.isListening = true;
        this.permissionState = 'granted';
        this.startDurationTimer();
        if (this.onStart) this.onStart();
      };

      this.recognition.onresult = (event) => {
        let currentInterim = '';
        let currentFinal = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i];
          const transcript = item[0]?.transcript || '';
          if (item.isFinal) {
            currentFinal += transcript;
          } else {
            currentInterim += transcript;
          }
        }

        if (currentFinal) {
          this.finalTranscript = (this.finalTranscript ? `${this.finalTranscript} ${currentFinal}` : currentFinal).trim();
          this.partialTranscript = '';
          if (this.onInterimResult) this.onInterimResult(this.finalTranscript);
        } else if (currentInterim) {
          this.partialTranscript = currentInterim;
          const combined = (this.finalTranscript ? `${this.finalTranscript} ${currentInterim}` : currentInterim).trim();
          if (this.onInterimResult) this.onInterimResult(combined);
        }

        // Reset silence timer whenever user speaks
        this.resetSilenceTimer();
      };

      this.recognition.onerror = (event) => {
        const errType = event.error;

        if (errType === 'not-allowed' || errType === 'permission-denied') {
          this.permissionState = 'denied';
          this.isExplicitlyListening = false;
          if (this.onError) this.onError('Microphone access denied. Please click the camera/mic icon in your browser address bar to grant permission.', 'not-allowed');
        } else if (errType === 'no-speech') {
          // Handled quietly; do not abort if user is still in listening mode
        } else if (errType === 'aborted') {
          // Explicit abort, quietly handled
        } else if (errType === 'network') {
          if (this.onError) this.onError('Speech network connection failed. Check your internet connection.', 'network');
        } else {
          console.warn('[SpeechRecognitionService] Error event:', errType);
          if (this.onError) this.onError(`Microphone error: ${errType}`, errType);
        }
      };

      this.recognition.onend = () => {
        this.stopDurationTimer();
        this.clearSilenceTimer();
        const fullTranscript = (this.finalTranscript || this.partialTranscript).trim();
        this.finalTranscript = '';
        this.partialTranscript = '';

        // If the user spoke, commit and finish
        if (fullTranscript) {
          this.isListening = false;
          this.isExplicitlyListening = false;
          if (this.onFinalResult) this.onFinalResult(fullTranscript);
          if (this.onEnd) this.onEnd(fullTranscript);
          return;
        }

        // If no speech yet, but user still wants to listen, keep recognition alive
        if (this.isExplicitlyListening) {
          try {
            this.recognition.start();
            return;
          } catch {
            // Browser blocked auto-restart
          }
        }

        this.isListening = false;
        if (this.onEnd) this.onEnd('');
      };

      this.recognition.start();
    } catch (err) {
      console.error('[SpeechRecognitionService] Start exception:', err);
      this.isListening = false;
      this.isExplicitlyListening = false;
      this.stopDurationTimer();
      if (this.onError) this.onError(err.message, 'initialization-failed');
    }
  }

  /**
   * Resets the silence timeout to auto-commit speech after speech ends
   */
  resetSilenceTimer() {
    this.clearSilenceTimer();
    this.silenceTimer = setTimeout(() => {
      const fullText = (this.finalTranscript || this.partialTranscript).trim();
      if (fullText && this.isListening) {
        this.isExplicitlyListening = false;
        this.finalTranscript = '';
        this.partialTranscript = '';
        this.stopListening();
        if (this.onFinalResult) this.onFinalResult(fullText);
      }
    }, this.silenceThresholdMs);
  }

  clearSilenceTimer() {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
  }

  startDurationTimer() {
    this.stopDurationTimer();
    this.recordingDurationSec = 0;
    this.durationTimer = setInterval(() => {
      this.recordingDurationSec += 1;
      if (this.onDurationUpdate) this.onDurationUpdate(this.recordingDurationSec);
    }, 1000);
  }

  stopDurationTimer() {
    if (this.durationTimer) {
      clearInterval(this.durationTimer);
      this.durationTimer = null;
    }
  }

  /**
   * Gracefully commits current speech and stops listening
   */
  stopListening() {
    this.isExplicitlyListening = false;
    this.clearSilenceTimer();
    this.stopDurationTimer();
    if (this.recognition && this.isListening) {
      try {
        this.recognition.stop();
      } catch {}
    }
    this.isListening = false;
  }

  /**
   * Immediately aborts speech capture without committing text
   */
  cancel() {
    this.isExplicitlyListening = false;
    this.clearSilenceTimer();
    this.stopDurationTimer();
    this.partialTranscript = '';
    this.finalTranscript = '';
    if (this.recognition && this.isListening) {
      try {
        this.recognition.abort();
      } catch {}
    }
    this.isListening = false;
  }
}

export const speechRecognition = new SpeechRecognitionService();

