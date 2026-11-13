/**
 * TaskBar OS — Ultra-Fast Expressive Conversational JARVIS Voice Engine
 * Sub-20ms latency, dynamic expressive prosody, and natural conversational cadence.
 */

import { sanitizeTextForSpeech } from './indicParlerProvider.js';

export const RAPID_JARVIS_STYLES = {
  conversational: {
    id: 'conversational',
    name: 'Conversational (Flagship)',
    description: 'Natural, warm, engaging JARVIS delivery with human-like cadence.',
    pitchMod: 0.98,
    rateMod: 1.02
  },
  witty: {
    id: 'witty',
    name: 'Witty & Sarcastic',
    description: 'Sharp, dry British delivery with poised inflection.',
    pitchMod: 0.93,
    rateMod: 0.98
  },
  calm: {
    id: 'calm',
    name: 'Calm & Reassuring',
    description: 'Gentle, steady, measured tone with relaxed presence.',
    pitchMod: 0.95,
    rateMod: 0.95
  },
  tactical: {
    id: 'tactical',
    name: 'Tactical Command',
    description: 'Crisp, authoritative, fast operational briefing style.',
    pitchMod: 1.02,
    rateMod: 1.08
  },
  cinematic: {
    id: 'cinematic',
    name: 'Cinematic Classic',
    description: 'Iconic deep, composed, resonant JARVIS presence.',
    pitchMod: 0.94,
    rateMod: 1.0
  }
};

export class RapidJarvisTTSProvider {
  constructor() {
    this.name = 'rapid_jarvis';
    this.isPlaying = false;
    this.isStreamingSessionActive = false;
    this.isStreamFinished = false;
    this.currentSessionId = 0;
    this.sentenceBuffer = '';
    this.voices = [];
    this.selectedVoice = null;

    // Metrics
    this.activeMetrics = {
      promptSubmittedAt: 0,
      firstTokenAt: 0,
      firstAudioPlayAt: 0,
      timeToFirstTokenMs: 0,
      timeToFirstAudioMs: 0
    };

    // Callbacks
    this.onPlaybackStart = null;
    this.onPlaybackEnd = null;
    this.onPlaybackInterrupted = null;
    this.onMetricUpdate = null;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this._loadVoices();
      if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = () => this._loadVoices();
      }
    }
  }

  _loadVoices() {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    this.voices = window.speechSynthesis.getVoices() || [];
    
    // Prioritize natural British male voices for iconic cinematic JARVIS feel
    const naturalBritish = this.voices.find(v => 
      (v.lang === 'en-GB' || v.lang.startsWith('en-GB')) && 
      (v.name.includes('Natural') || v.name.includes('George') || v.name.includes('Oliver') || v.name.includes('Arthur'))
    );

    const anyBritish = this.voices.find(v => v.lang === 'en-GB' || v.lang.startsWith('en-GB'));
    const anyEnglishMale = this.voices.find(v => v.lang.startsWith('en') && (v.name.includes('Male') || v.name.includes('David') || v.name.includes('Mark')));
    const anyEnglish = this.voices.find(v => v.lang.startsWith('en'));

    this.selectedVoice = naturalBritish || anyBritish || anyEnglishMale || anyEnglish || this.voices[0] || null;
  }

  getAvailableVoices() {
    if (this.voices.length === 0) this._loadVoices();
    return this.voices;
  }

  getBestVoice(preferredName = '', language = 'en') {
    if (this.voices.length === 0) this._loadVoices();
    
    // 1. Match by specific name if user selected a custom voice
    if (preferredName && preferredName !== 'cinematic_jarvis' && preferredName !== 'default') {
      const match = this.voices.find(v => v.name === preferredName || v.voiceURI === preferredName);
      if (match) return match;
    }

    const langCode = (language || 'en').toLowerCase().slice(0, 2);

    if (langCode === 'hi') {
      const hiVoice = this.voices.find(v => v.lang.startsWith('hi'));
      if (hiVoice) return hiVoice;
    } else if (langCode === 'te') {
      const teVoice = this.voices.find(v => v.lang.startsWith('te'));
      if (teVoice) return teVoice;
    }

    const naturalBritish = this.voices.find(v => 
      (v.lang === 'en-GB' || v.lang.startsWith('en-GB')) && 
      (v.name.includes('Natural') || v.name.includes('George') || v.name.includes('Oliver') || v.name.includes('Arthur'))
    );
    if (naturalBritish) return naturalBritish;

    const anyBritish = this.voices.find(v => v.lang === 'en-GB' || v.lang.startsWith('en-GB'));
    if (anyBritish) return anyBritish;

    return this.selectedVoice || this.voices[0] || null;
  }

  startStreamingSession(options = {}) {
    this.stop(false);
    this.currentSessionId++;
    this.isStreamingSessionActive = true;
    this.isStreamFinished = false;
    this.sentenceBuffer = '';

    const now = performance.now();
    this.activeMetrics = {
      sessionId: this.currentSessionId,
      promptSubmittedAt: now,
      firstTokenAt: 0,
      firstAudioPlayAt: 0,
      timeToFirstTokenMs: 0,
      timeToFirstAudioMs: 0
    };

    this.sessionConfig = {
      language: options.language || 'en',
      voice: options.voice || 'cinematic_jarvis',
      style: options.style || options.emotion || 'conversational',
      speed: options.speed ?? 1.02,
      pitch: options.pitch ?? 0.98,
      volume: options.volume ?? 1.0,
      expressiveness: options.expressiveness ?? 1.0
    };

    return this.currentSessionId;
  }

  feedTokenChunk(tokenChunk) {
    if (!this.isStreamingSessionActive || !tokenChunk) return;

    const now = performance.now();
    if (!this.activeMetrics.firstTokenAt) {
      this.activeMetrics.firstTokenAt = now;
      this.activeMetrics.timeToFirstTokenMs = Math.round(now - this.activeMetrics.promptSubmittedAt);
      this._emitMetrics();
    }

    this.sentenceBuffer += tokenChunk;

    // Check for complete sentence ending with . ! ? ; \n ।
    const sentenceRegex = /^([\s\S]*?[.!?;\n।]+)([\s\S]*)$/;
    let match = this.sentenceBuffer.match(sentenceRegex);

    while (match) {
      const sentenceCandidate = match[1];
      this.sentenceBuffer = match[2].trimStart();
      const cleaned = sanitizeTextForSpeech(sentenceCandidate);
      if (cleaned && cleaned.length >= 2) {
        this._speakUtterance(cleaned);
      }
      match = this.sentenceBuffer.match(sentenceRegex);
    }

    // If buffer grows beyond 75 chars without punctuation, split at a natural comma
    if (this.sentenceBuffer.length > 75) {
      const commaMatch = this.sentenceBuffer.match(/^([\s\S]*?,\s+)([\s\S]*)$/);
      if (commaMatch) {
        const clause = commaMatch[1];
        this.sentenceBuffer = commaMatch[2].trimStart();
        const cleaned = sanitizeTextForSpeech(clause);
        if (cleaned && cleaned.length >= 2) {
          this._speakUtterance(cleaned);
        }
      }
    }
  }

  finishTokenStream() {
    if (!this.isStreamingSessionActive) return;
    this.isStreamFinished = true;

    if (this.sentenceBuffer.trim()) {
      const cleaned = sanitizeTextForSpeech(this.sentenceBuffer);
      if (cleaned && cleaned.length >= 2) {
        this._speakUtterance(cleaned, true);
      }
      this.sentenceBuffer = '';
    }
  }

  _speakUtterance(text, isLast = false) {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    const utterance = new SpeechSynthesisUtterance(text);
    const voice = this.getBestVoice(this.sessionConfig?.voice, this.sessionConfig?.language);
    if (voice) utterance.voice = voice;

    // Base pitch and rate from session configuration
    let baseRate = this.sessionConfig?.speed ?? 1.02;
    let basePitch = this.sessionConfig?.pitch ?? 0.98;
    let baseVolume = this.sessionConfig?.volume ?? 1.0;
    const styleKey = this.sessionConfig?.style || this.sessionConfig?.emotion || 'conversational';
    const styleConfig = RAPID_JARVIS_STYLES[styleKey] || RAPID_JARVIS_STYLES.conversational;
    const expressiveness = this.sessionConfig?.expressiveness ?? 1.0;

    // Apply expressive style profile modifiers
    basePitch *= styleConfig.pitchMod;
    baseRate *= styleConfig.rateMod;

    // Dynamic contextual sentence-level prosody
    const trimmed = text.trim();
    if (trimmed.endsWith('?')) {
      // Natural conversational question inflection
      basePitch += 0.08 * expressiveness;
      baseRate *= 0.98;
    } else if (trimmed.endsWith('!')) {
      // Emphatic enthusiastic inflection
      basePitch += 0.05 * expressiveness;
      baseVolume = Math.min(1.0, baseVolume * 1.05);
    } else if (trimmed.endsWith('...')) {
      // Thoughtful, suspended cadence
      baseRate *= 0.92;
      basePitch -= 0.04 * expressiveness;
    }

    utterance.rate = Math.max(0.6, Math.min(1.8, baseRate));
    utterance.pitch = Math.max(0.5, Math.min(1.7, basePitch));
    utterance.volume = Math.max(0.0, Math.min(1.0, baseVolume));

    utterance.onstart = () => {
      this.isPlaying = true;
      const now = performance.now();
      if (!this.activeMetrics.firstAudioPlayAt) {
        this.activeMetrics.firstAudioPlayAt = now;
        this.activeMetrics.timeToFirstAudioMs = Math.round(now - this.activeMetrics.promptSubmittedAt);
        this._emitMetrics();
      }
      if (this.onPlaybackStart) {
        this.onPlaybackStart();
      }
    };

    utterance.onend = () => {
      setTimeout(() => {
        if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
          if (this.isStreamFinished || !this.isStreamingSessionActive) {
            this.isPlaying = false;
            this.isStreamingSessionActive = false;
            if (this.onPlaybackEnd) {
              this.onPlaybackEnd();
            }
          }
        }
      }, 50);
    };

    utterance.onerror = (e) => {
      if (e.error !== 'interrupted' && e.error !== 'canceled') {
        console.warn('[RapidJARVIS] Playback notice:', e.error);
      }
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch (err) {
      console.warn('[RapidJARVIS] Error speaking:', err);
    }
  }

  async speak(text, options = {}) {
    const raw = sanitizeTextForSpeech(text);
    if (!raw || typeof window === 'undefined' || !window.speechSynthesis) return;

    this.stop(false);
    this.sessionConfig = {
      language: options.language || 'en',
      voice: options.voice || 'cinematic_jarvis',
      style: options.style || options.emotion || 'conversational',
      speed: options.speed ?? 1.02,
      pitch: options.pitch ?? 0.98,
      volume: options.volume ?? 1.0,
      expressiveness: options.expressiveness ?? 1.0
    };

    return new Promise((resolve) => {
      const sentences = raw.match(/[^.!?;\n।]+[.!?;\n।]+(?:\s+|$)|[^.!?;\n।]+$/g) || [raw];
      let remaining = sentences.length;

      sentences.forEach((sentence) => {
        const cleaned = sanitizeTextForSpeech(sentence);
        if (!cleaned) {
          remaining--;
          if (remaining === 0) resolve();
          return;
        }

        const utterance = new SpeechSynthesisUtterance(cleaned);
        const voice = this.getBestVoice(options.voice, options.language);
        if (voice) utterance.voice = voice;

        let baseRate = this.sessionConfig.speed;
        let basePitch = this.sessionConfig.pitch;
        let baseVolume = this.sessionConfig.volume;
        const styleKey = this.sessionConfig.style;
        const styleConfig = RAPID_JARVIS_STYLES[styleKey] || RAPID_JARVIS_STYLES.conversational;
        const expressiveness = this.sessionConfig.expressiveness;

        basePitch *= styleConfig.pitchMod;
        baseRate *= styleConfig.rateMod;

        const trimmed = cleaned.trim();
        if (trimmed.endsWith('?')) {
          basePitch += 0.08 * expressiveness;
          baseRate *= 0.98;
        } else if (trimmed.endsWith('!')) {
          basePitch += 0.05 * expressiveness;
          baseVolume = Math.min(1.0, baseVolume * 1.05);
        }

        utterance.rate = Math.max(0.6, Math.min(1.8, baseRate));
        utterance.pitch = Math.max(0.5, Math.min(1.7, basePitch));
        utterance.volume = Math.max(0.0, Math.min(1.0, baseVolume));

        utterance.onstart = () => {
          this.isPlaying = true;
          if (this.onPlaybackStart) this.onPlaybackStart();
        };

        utterance.onend = () => {
          remaining--;
          if (remaining <= 0) {
            this.isPlaying = false;
            if (this.onPlaybackEnd) this.onPlaybackEnd();
            resolve();
          }
        };

        utterance.onerror = () => {
          remaining--;
          if (remaining <= 0) {
            this.isPlaying = false;
            resolve();
          }
        };

        window.speechSynthesis.speak(utterance);
      });
    });
  }

  stop(dispatchInterrupted = true) {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    this.isPlaying = false;
    this.isStreamingSessionActive = false;
    this.isStreamFinished = true;
    this.sentenceBuffer = '';

    if (dispatchInterrupted && this.onPlaybackInterrupted) {
      this.onPlaybackInterrupted();
    }
  }

  _emitMetrics() {
    if (this.onMetricUpdate) {
      this.onMetricUpdate({ ...this.activeMetrics });
    }
  }
}

export const rapidJarvisTTS = new RapidJarvisTTSProvider();
