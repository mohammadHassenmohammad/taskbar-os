/**
 * TaskBar OS — JARVIS Voice Conversation State Machine
 * Powered by AI4Bharat Indic Parler-TTS
 *
 * Implements strict state transitions for hands-free conversation loops,
 * robust acoustic feedback guards, and instant barge-in handling.
 *
 * States:
 * IDLE -> LISTENING -> TRANSCRIBING -> PROCESSING -> GENERATING_AUDIO -> SPEAKING -> RESTARTING_LISTENING -> LISTENING
 */

import { indicParlerTTS } from './tts/indicParlerProvider.js';
import { rapidJarvisTTS } from './tts/rapidJarvisProvider.js';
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
    this.lastDispatchedText = '';
    this.lastDispatchedAt = 0;
    this.lastDetectedDelivery = null;
    this.errorMessage = null;
    this.isBargeInActive = false;
    this.restartTimeout = null;

    // Listeners
    this.listeners = new Set();
    this.messageReadyListeners = new Set();
    this._onMessageReady = null;

    // Hook up STT and Indic Parler-TTS callbacks
    this.bindServiceEvents();
  }

  get onMessageReady() {
    return this._onMessageReady;
  }

  set onMessageReady(fn) {
    this._onMessageReady = fn;
  }

  onMessage(listener) {
    this.messageReadyListeners.add(listener);
    return () => this.messageReadyListeners.delete(listener);
  }

  dispatchMessageReady(text) {
    if (!text || !text.trim()) return;
    const clean = text.trim();
    const now = Date.now();
    // Deduplicate identical voice transcripts fired within 2.5s across handlers/events
    if (clean === this.lastDispatchedText && now - this.lastDispatchedAt < 2500) {
      return;
    }
    this.lastDispatchedText = clean;
    this.lastDispatchedAt = now;
    if (this._onMessageReady) {
      this._onMessageReady(clean);
    }
    this.messageReadyListeners.forEach(fn => {
      try { fn(clean); } catch (e) { console.error('[VoiceStateManager] dispatch error:', e); }
    });
  }

  unlockAudio() {
    rapidJarvisTTS.unlockAudio();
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
    if (newState === VOICE_STATES.LISTENING && indicParlerTTS.isPlaying) {
      indicParlerTTS.stop();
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
        this.dispatchMessageReady(textToDispatch);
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
          this.transition(VOICE_STATES.TRANSCRIBING, {
            currentTranscript: this.currentTranscript,
            interimTranscript: ''
          });
          this.dispatchMessageReady(this.currentTranscript);
        } else {
          if (this.talkbackEnabled) {
            this.scheduleRestartListening(500);
          } else {
            this.transition(VOICE_STATES.IDLE);
          }
        }
      }
    };

    // Indic Parler-TTS Handlers
    indicParlerTTS.onPlaybackStart = () => {
      this.transition(VOICE_STATES.SPEAKING);
    };

    indicParlerTTS.onPlaybackEnd = () => {
      // Speech finished! If Talkback is enabled, cycle automatically back to listening
      if (this.talkbackEnabled) {
        this.scheduleRestartListening(450);
      } else {
        this.transition(VOICE_STATES.IDLE);
      }
    };

    indicParlerTTS.onPlaybackInterrupted = () => {
      if (this.isBargeInActive) {
        // User interrupted to speak: immediately activate microphone
        this.startListening();
      } else {
        this.transition(VOICE_STATES.IDLE);
      }
    };

    indicParlerTTS.onMetricUpdate = (metrics) => {
      this.lastMetrics = metrics;
      this.notify();
    };

    // Rapid JARVIS Handlers
    rapidJarvisTTS.onPlaybackStart = () => {
      this.transition(VOICE_STATES.SPEAKING);
    };

    rapidJarvisTTS.onPlaybackEnd = () => {
      if (this.talkbackEnabled) {
        this.scheduleRestartListening(400);
      } else {
        this.transition(VOICE_STATES.IDLE);
      }
    };

    rapidJarvisTTS.onPlaybackInterrupted = () => {
      if (this.isBargeInActive) {
        this.startListening();
      } else {
        this.transition(VOICE_STATES.IDLE);
      }
    };

    rapidJarvisTTS.onMetricUpdate = (metrics) => {
      this.lastMetrics = metrics;
      this.notify();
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
    if (indicParlerTTS.isPlaying) {
      indicParlerTTS.stop();
    }

    this.errorMessage = null;
    this.currentTranscript = '';
    this.interimTranscript = '';
    this.transition(VOICE_STATES.LISTENING);
    speechRecognition.startListening(options);
  }

  /**
   * Stops listening. If commitSpeech is true, any captured text is dispatched to JARVIS.
   */
  stopListening(commitSpeech = true) {
    if (this.restartTimeout) clearTimeout(this.restartTimeout);
    const textToCommit = (this.interimTranscript || this.currentTranscript || speechRecognition.getCurrentTranscript() || '').trim();
    speechRecognition.stopListening(false);

    if (commitSpeech && textToCommit) {
      this.currentTranscript = textToCommit;
      this.interimTranscript = '';
      this.transition(VOICE_STATES.TRANSCRIBING, { currentTranscript: textToCommit, interimTranscript: '' });
      this.dispatchMessageReady(textToCommit);
    } else {
      this.currentTranscript = '';
      this.interimTranscript = '';
      this.transition(VOICE_STATES.IDLE, { currentTranscript: '', interimTranscript: '' });
    }
  }

  /**
   * Commits whatever speech has been captured so far directly to JARVIS
   */
  commitCurrentSpeech() {
    const textToCommit = (this.interimTranscript || this.currentTranscript || speechRecognition.getCurrentTranscript() || '').trim();
    if (textToCommit) {
      this.stopListening(true);
      return textToCommit;
    }
    return null;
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
    rapidJarvisTTS.stop(true);
    indicParlerTTS.stop(true);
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
    rapidJarvisTTS.stop(true);
    indicParlerTTS.stop(true);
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

  getActiveTTSEngine(voiceConfig = {}) {
    return rapidJarvisTTS;
  }

  setVoiceOutput(enabled) {
    this.voiceOutputEnabled = Boolean(enabled);
    if (!this.voiceOutputEnabled) {
      this.stopSpeaking();
    }
    this.notify();
    return this.voiceOutputEnabled;
  }

  /**
   * Initializes real-time streaming speech generation for an incoming LLM token stream
   */
  startStreamingSpeech(userPrompt, voiceConfig = {}) {
    const isOutputActive = (voiceConfig.voiceOutputEnabled ?? voiceConfig.voiceEnabled ?? this.voiceOutputEnabled ?? true);
    if (!isOutputActive && !this.talkbackEnabled) {
      return null;
    }

    const engine = this.getActiveTTSEngine(voiceConfig);
    const language = voiceConfig.language || 'en';

    this.transition(VOICE_STATES.GENERATING_AUDIO);

    return engine.startStreamingSession({
      userPrompt,
      language,
      voice: voiceConfig.selectedVoice || 'cinematic_jarvis',
      style: voiceConfig.emotion || voiceConfig.style || 'auto',
      volume: voiceConfig.volume ?? 1.0,
      speed: voiceConfig.speed ?? 1.08,
      pitch: voiceConfig.pitch ?? 1.0,
      expressiveness: voiceConfig.expressiveness ?? 1.15,
      mode: voiceConfig.voiceMode || 'neural'
    });
  }

  /**
   * Forwards a streamed token chunk from LLM into the sentence buffer
   */
  feedSpeechToken(tokenChunk, voiceConfig = {}) {
    const engine = this.getActiveTTSEngine(voiceConfig);
    if (!engine.isStreamingSessionActive) return;
    engine.feedTokenChunk(tokenChunk);
  }

  /**
   * Completes the stream and flushes remaining speech
   */
  finishStreamingSpeech(voiceConfig = {}) {
    const engine = this.getActiveTTSEngine(voiceConfig);
    if (!engine.isStreamingSessionActive) return;
    engine.finishTokenStream();
  }

  /**
   * Dispatches assistant response with millisecond rapid delivery or neural engine
   */
  async speakAssistantResponse(userPrompt, assistantResponse, voiceConfig = {}) {
    const isOutputActive = (voiceConfig.voiceOutputEnabled ?? voiceConfig.voiceEnabled ?? this.voiceOutputEnabled ?? true);
    if (!isOutputActive || !assistantResponse) {
      if (this.talkbackEnabled) {
        this.scheduleRestartListening(400);
      }
      return;
    }

    const engine = this.getActiveTTSEngine(voiceConfig);
    const language = voiceConfig.language || 'en';

    this.transition(VOICE_STATES.GENERATING_AUDIO);

    await engine.speak(assistantResponse, {
      userPrompt,
      language,
      voice: voiceConfig.selectedVoice || 'cinematic_jarvis',
      style: voiceConfig.emotion || voiceConfig.style || 'auto',
      volume: voiceConfig.volume ?? 1.0,
      speed: voiceConfig.speed ?? 1.08,
      pitch: voiceConfig.pitch ?? 1.0,
      expressiveness: voiceConfig.expressiveness ?? 1.15,
      mode: voiceConfig.voiceMode || 'neural'
    });
  }

  /**
   * Teardown & cleanup on page change or component unmount
   */
  teardown() {
    if (this.restartTimeout) clearTimeout(this.restartTimeout);
    this.isBargeInActive = false;
    speechRecognition.cancel();
    indicParlerTTS.stop();
    this.state = VOICE_STATES.IDLE;
    this.currentTranscript = '';
    this.interimTranscript = '';
    this.notify();
  }
}

export const voiceManager = new VoiceStateManager();
export default voiceManager;
