/**
 * TaskBar OS — JARVIS Voice Conversation State Machine
 *
 * Implements strict state transitions for hands-free conversation loops,
 * robust acoustic feedback guards, and instant barge-in handling.
 *
 * States:
 * IDLE -> LISTENING -> TRANSCRIBING -> PROCESSING -> GENERATING_AUDIO -> SPEAKING -> RESTARTING_LISTENING -> LISTENING
 */

import { kokoroTTS } from './tts/kokoroProvider.js';
import { speechRecognition } from './stt/speechRecognitionService.js';
import { EmotionDetectionService } from './emotionDetectionService.js';

export const VOICE_STATES = {
  IDLE: 'IDLE',
  LISTENING: 'LISTENING',
  TRANSCRIBING: 'TRANSCRIBING',
  PROCESSING: 'PROCESSING',
  GENERATING_AUDIO: 'GENERATING_AUDIO',
  SPEAKING: 'SPEAKING',
  RESTARTING_LISTENING: 'RESTARTING_LISTENING',
  ERROR: 'ERROR',
  STOPPED: 'STOPPED'
};

export class VoiceStateManager {
  constructor() {
    this.state = VOICE_STATES.IDLE;
    this.talkbackEnabled = false;
    this.voiceOutputEnabled = true;
    this.currentTranscript = '';
    this.interimTranscript = '';
    this.lastProcessedMessage = '';
    this.lastDetectedDelivery = null;
    this.errorMessage = null;
    this.isBargeInActive = false;
    this.restartTimeout = null;

    // Listeners
    this.listeners = new Set();

    // Hook up STT and TTS callbacks
    this.bindServiceEvents();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    const snapshot = this.getSnapshot();
    this.listeners.forEach(fn => fn(snapshot));
  }

  getSnapshot() {
    return {
      state: this.state,
      talkbackEnabled: this.talkbackEnabled,
      voiceOutputEnabled: this.voiceOutputEnabled,
      currentTranscript: this.currentTranscript,
      interimTranscript: this.interimTranscript,
      lastDetectedDelivery: this.lastDetectedDelivery,
      errorMessage: this.errorMessage,
      isListening: this.state === VOICE_STATES.LISTENING,
      isSpeaking: this.state === VOICE_STATES.SPEAKING || this.state === VOICE_STATES.GENERATING_AUDIO,
      isProcessing: this.state === VOICE_STATES.PROCESSING
    };
  }

  /**
   * Validates and transitions to a new state
   */
  transition(newState, payload = {}) {
    const prev = this.state;

    // Self-transition guard (except for updating interim payloads)
    if (prev === newState && !payload.force) {
      if (payload.interimTranscript !== undefined) {
        this.interimTranscript = payload.interimTranscript;
        this.notify();
      }
      return true;
    }

    // Safety checks against dual mic/TTS concurrency
    if (newState === VOICE_STATES.SPEAKING && speechRecognition.isListening) {
      speechRecognition.stopListening();
    }
    if (newState === VOICE_STATES.LISTENING && kokoroTTS.isPlaying) {
      kokoroTTS.stop();
    }

    this.state = newState;
    if (payload.errorMessage !== undefined) this.errorMessage = payload.errorMessage;
    if (payload.currentTranscript !== undefined) this.currentTranscript = payload.currentTranscript;
    if (payload.interimTranscript !== undefined) this.interimTranscript = payload.interimTranscript;
    if (payload.lastDetectedDelivery !== undefined) this.lastDetectedDelivery = payload.lastDetectedDelivery;

    this.notify();
    return true;
  }

  bindServiceEvents() {
    // STT Handlers
    speechRecognition.onStart = () => {
      this.transition(VOICE_STATES.LISTENING, { interimTranscript: '', errorMessage: null });
    };

    speechRecognition.onInterimResult = (partialText) => {
      this.transition(VOICE_STATES.LISTENING, { interimTranscript: partialText });
    };

    speechRecognition.onFinalResult = (finalText) => {
      if (finalText && finalText.trim()) {
        const textToDispatch = finalText.trim();
        this.currentTranscript = textToDispatch;
        this.interimTranscript = '';
        this.transition(VOICE_STATES.TRANSCRIBING, {
          currentTranscript: textToDispatch,
          interimTranscript: ''
        });

        // Trigger message dispatch to JARVIS
        if (this.onMessageReady) {
          this.onMessageReady(textToDispatch);
        }
      } else {
        this.transition(this.talkbackEnabled ? VOICE_STATES.RESTARTING_LISTENING : VOICE_STATES.IDLE);
      }
    };

    speechRecognition.onError = (errText, errCode) => {
      console.warn('[VoiceStateManager] Speech error:', errText, errCode);
      if (errCode === 'not-allowed') {
        this.transition(VOICE_STATES.ERROR, { errorMessage: errText });
      } else {
        // Transient error (no-speech etc): resume listening if talkback active
        if (this.talkbackEnabled) {
          this.scheduleRestartListening(400);
        } else {
          this.transition(VOICE_STATES.IDLE);
        }
      }
    };

    speechRecognition.onEnd = (fullTranscript) => {
      if (this.state === VOICE_STATES.LISTENING) {
        if (fullTranscript && fullTranscript.trim()) {
          this.currentTranscript = fullTranscript.trim();
          if (this.onMessageReady) {
            this.onMessageReady(this.currentTranscript);
          }
        } else {
          if (this.talkbackEnabled) {
            this.scheduleRestartListening(500);
          } else {
            this.transition(VOICE_STATES.IDLE);
          }
        }
      }
    };

    // TTS Handlers
    kokoroTTS.onPlaybackStart = () => {
      this.transition(VOICE_STATES.SPEAKING);
    };

    kokoroTTS.onPlaybackEnd = () => {
      // Speech finished! If Talkback is enabled, cycle automatically back to listening
      if (this.talkbackEnabled) {
        this.scheduleRestartListening(450);
      } else {
        this.transition(VOICE_STATES.IDLE);
      }
    };

    kokoroTTS.onPlaybackInterrupted = () => {
      if (this.isBargeInActive) {
        this.isBargeInActive = false;
        // User interrupted to speak: immediately activate microphone
        this.startListening();
      } else {
        this.transition(VOICE_STATES.IDLE);
      }
    };
  }

  /**
   * Safely schedules microphone restart after a small acoustic buffer
   */
  scheduleRestartListening(delayMs = 450) {
    if (this.restartTimeout) clearTimeout(this.restartTimeout);
    this.transition(VOICE_STATES.RESTARTING_LISTENING);

    this.restartTimeout = setTimeout(() => {
      if (this.talkbackEnabled && this.state === VOICE_STATES.RESTARTING_LISTENING) {
        this.startListening();
      }
    }, delayMs);
  }

  /**
   * Activates microphone listening
   */
  startListening(options = {}) {
    // Acoustic Feedback Guard: Never listen while JARVIS is speaking
    if (kokoroTTS.isPlaying) {
      kokoroTTS.stop();
    }

    this.errorMessage = null;
    this.currentTranscript = '';
    this.interimTranscript = '';
    this.transition(VOICE_STATES.LISTENING);
    speechRecognition.startListening(options);
  }

  /**
   * Stops listening
   */
  stopListening() {
    if (this.restartTimeout) clearTimeout(this.restartTimeout);
    speechRecognition.stopListening();
    this.currentTranscript = '';
    this.interimTranscript = '';
    this.transition(VOICE_STATES.IDLE, { currentTranscript: '', interimTranscript: '' });
  }

  /**
   * Clears any active transcripts in memory
   */
  clearTranscripts() {
    this.currentTranscript = '';
    this.interimTranscript = '';
    this.notify();
  }

  /**
   * User Barge-In: Stops JARVIS speaking and opens microphone for next command
   */
  bargeIn() {
    this.isBargeInActive = true;
    kokoroTTS.stop(true);
    if (this.state === VOICE_STATES.SPEAKING || this.state === VOICE_STATES.GENERATING_AUDIO) {
      this.startListening();
    }
  }

  handleBargeIn() {
    return this.bargeIn();
  }

  /**
   * Manual Stop Speaking
   */
  stopSpeaking() {
    if (this.restartTimeout) clearTimeout(this.restartTimeout);
    kokoroTTS.stop(true);
    this.transition(VOICE_STATES.IDLE);
  }

  /**
   * Toggles the continuous Talkback conversation loop
   */
  toggleTalkback(forcedState = null) {
    const next = forcedState !== null ? forcedState : !this.talkbackEnabled;
    this.talkbackEnabled = next;

    if (this.restartTimeout) clearTimeout(this.restartTimeout);

    if (next) {
      // Talkback turned ON: start the conversation loop
      if (this.state === VOICE_STATES.IDLE || this.state === VOICE_STATES.STOPPED) {
        this.startListening();
      }
    } else {
      // Talkback turned OFF: stop current listening or pending restarts
      if (this.state === VOICE_STATES.LISTENING || this.state === VOICE_STATES.RESTARTING_LISTENING) {
        speechRecognition.stopListening();
        this.transition(VOICE_STATES.IDLE);
      }
    }

    this.notify();
    return this.talkbackEnabled;
  }

  /**
   * Dispatches assistant response to Kokoro TTS with intelligent emotion detection
   */
  async speakAssistantResponse(userPrompt, assistantResponse, voiceConfig = {}) {
    const isOutputActive = (voiceConfig.voiceOutputEnabled ?? voiceConfig.voiceEnabled ?? this.voiceOutputEnabled ?? true);
    if (!isOutputActive || !assistantResponse) {
      if (this.talkbackEnabled) {
        this.scheduleRestartListening(400);
      }
      return;
    }

    // 1. Detect conversation delivery style
    const deliveryStyle = EmotionDetectionService.detectDeliveryStyle(userPrompt, assistantResponse);
    const speechParams = EmotionDetectionService.getSpeechParameters(deliveryStyle, voiceConfig);

    this.lastDetectedDelivery = speechParams;
    this.transition(VOICE_STATES.GENERATING_AUDIO, { lastDetectedDelivery: speechParams });

    // 2. Synthesize & speak
    await kokoroTTS.speak(assistantResponse, {
      voice: voiceConfig.selectedVoice || 'bm_george',
      speed: speechParams.speed,
      pitch: speechParams.pitch,
      volume: speechParams.volume ?? 1.0
    });
  }

  /**
   * Teardown & cleanup on page change or component unmount
   */
  teardown() {
    if (this.restartTimeout) clearTimeout(this.restartTimeout);
    speechRecognition.cancel();
    kokoroTTS.stop();
    this.state = VOICE_STATES.IDLE;
    this.currentTranscript = '';
    this.interimTranscript = '';
    this.notify();
  }
}

export const voiceManager = new VoiceStateManager();
