/**
 * TaskBar OS — Ultra-Fast Rapid JARVIS Voice Engine
 * Millisecond latency, butter-smooth speech playback using British JARVIS styling.
 */

import { sanitizeTextForSpeech } from './indicParlerProvider.js';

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
    const britishMale = this.voices.find(v => 
      (v.lang === 'en-GB' || v.lang.startsWith('en-GB')) && 
      (v.name.includes('George') || v.name.includes('Oliver') || v.name.includes('Arthur') || v.name.includes('Male') || v.name.includes('Natural'))
    );

    const anyBritish = this.voices.find(v => v.lang === 'en-GB' || v.lang.startsWith('en-GB'));
    const anyEnglishMale = this.voices.find(v => v.lang.startsWith('en') && (v.name.includes('Male') || v.name.includes('David') || v.name.includes('Mark')));
    const anyEnglish = this.voices.find(v => v.lang.startsWith('en'));

    this.selectedVoice = britishMale || anyBritish || anyEnglishMale || anyEnglish || this.voices[0] || null;
  }

  getBestVoice(language = 'en') {
    if (this.voices.length === 0) this._loadVoices();
    const langCode = (language || 'en').toLowerCase().slice(0, 2);

    if (langCode === 'hi') {
      const hiVoice = this.voices.find(v => v.lang.startsWith('hi'));
      if (hiVoice) return hiVoice;
    } else if (langCode === 'te') {
      const teVoice = this.voices.find(v => v.lang.startsWith('te'));
      if (teVoice) return teVoice;
    }

    return this.selectedVoice;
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
      speed: options.speed ?? 1.05,
      pitch: options.pitch ?? 0.95,
      volume: options.volume ?? 1.0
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
    const voice = this.getBestVoice(this.sessionConfig?.language);
    if (voice) utterance.voice = voice;

    utterance.rate = this.sessionConfig?.speed || 1.05;
    utterance.pitch = this.sessionConfig?.pitch || 0.95;
    utterance.volume = this.sessionConfig?.volume ?? 1.0;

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
      speed: options.speed ?? 1.05,
      pitch: options.pitch ?? 0.95,
      volume: options.volume ?? 1.0
    };

    return new Promise((resolve) => {
      const sentences = raw.match(/[^.!?;\n।]+[.!?;\n।]+(?:\s+|$)|[^.!?;\n।]+$/g) || [raw];
      let remaining = sentences.length;

      sentences.forEach((sentence, idx) => {
        const cleaned = sanitizeTextForSpeech(sentence);
        if (!cleaned) {
          remaining--;
          if (remaining === 0) resolve();
          return;
        }

        const utterance = new SpeechSynthesisUtterance(cleaned);
        const voice = this.getBestVoice(options.language);
        if (voice) utterance.voice = voice;

        utterance.rate = this.sessionConfig.speed;
        utterance.pitch = this.sessionConfig.pitch;
        utterance.volume = this.sessionConfig.volume;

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

  stop(notifyInterrupted = true) {
    this.currentSessionId++;
    this.isStreamingSessionActive = false;
    this.isPlaying = false;
    this.sentenceBuffer = '';

    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch (_e) {}
    }

    if (notifyInterrupted && this.onPlaybackInterrupted) {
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
