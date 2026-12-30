/**
 * TaskBar OS — Expressive Human JARVIS Voice Engine
 *
 * Dual-tier architecture for genuinely lively, expressive, fast human speech:
 * 1. Primary: Live Gemini Neural Expressive TTS (/api/ai/tts) with emotion direction
 *    and pipelined sentence playback (sentence N+1 synthesizes while sentence N plays).
 * 2. Instant Fallback: Tuned upbeat browser SpeechSynthesis prioritizing Natural/Neural/Google
 *    voices with dynamic context-aware rate, pitch, and punctuation prosody.
 */

import { sanitizeTextForSpeech } from './indicParlerProvider.js';
import { EmotionDetectionService } from '../emotionDetectionService.js';

export const RAPID_JARVIS_STYLES = {
  conversational: { id: 'conversational', name: 'Conversational (Flagship)', description: 'Lively, natural, warm human cadence.', pitchMod: 1.01, rateMod: 1.18 },
  excited:        { id: 'excited',        name: 'Excited & High Energy',     description: 'Bright, upbeat, energetic delivery.',   pitchMod: 1.08, rateMod: 1.24 },
  happy:          { id: 'happy',          name: 'Happy & Warm',              description: 'Friendly, smiling, crisp tempo.',       pitchMod: 1.06, rateMod: 1.2 },
  motivational:   { id: 'motivational',   name: 'Motivational Coach',        description: 'Punchy, confident, energizing pace.',   pitchMod: 1.04, rateMod: 1.22 },
  inspirational:  { id: 'inspirational',  name: 'Inspirational',             description: 'Uplifting, rich dynamic rhythm.',       pitchMod: 1.03, rateMod: 1.16 },
  witty:          { id: 'witty',          name: 'Witty & Sarcastic',         description: 'Sharp, quick, playful timing.',         pitchMod: 0.99, rateMod: 1.18 },
  sarcastic:      { id: 'sarcastic',      name: 'Sarcastic Banter',          description: 'Dry wit with brisk expressive flair.',  pitchMod: 0.98, rateMod: 1.17 },
  dry_humour:     { id: 'dry_humour',     name: 'Dry Humour',                description: 'Crisp deadpan timing.',                 pitchMod: 0.96, rateMod: 1.14 },
  funny:          { id: 'funny',          name: 'Playful & Funny',           description: 'Animated, lively, lighthearted.',       pitchMod: 1.06, rateMod: 1.22 },
  playful:        { id: 'playful',        name: 'Playful',                   description: 'Quick, cheerful, engaging tone.',       pitchMod: 1.05, rateMod: 1.2 },
  calm:           { id: 'calm',           name: 'Calm & Clear',              description: 'Smooth, reassuring, never dragging.',   pitchMod: 0.98, rateMod: 1.08 },
  empathetic:     { id: 'empathetic',     name: 'Empathetic',                description: 'Warm, gentle, genuinely caring.',       pitchMod: 0.97, rateMod: 1.06 },
  reassuring:     { id: 'reassuring',     name: 'Reassuring',                description: 'Steady, warm, grounded presence.',      pitchMod: 0.98, rateMod: 1.08 },
  sad:            { id: 'sad',            name: 'Subdued & Caring',          description: 'Soft, respectful, sincere delivery.',   pitchMod: 0.92, rateMod: 0.98 },
  serious:        { id: 'serious',        name: 'Serious & Crisp',           description: 'Direct, focused, sharp authority.',     pitchMod: 0.96, rateMod: 1.14 },
  authoritative:  { id: 'authoritative',  name: 'Authoritative Command',     description: 'Fast, commanding, unmistakable.',       pitchMod: 0.97, rateMod: 1.22 },
  tactical:       { id: 'tactical',       name: 'Tactical Briefing',         description: 'Crisp, fast operational briefing.',     pitchMod: 1.01, rateMod: 1.26 },
  curious:        { id: 'curious',        name: 'Curious & Engaged',         description: 'Bright rising inflection.',             pitchMod: 1.05, rateMod: 1.18 },
  surprised:      { id: 'surprised',      name: 'Surprised & Animated',      description: 'Quick energetic lift.',                 pitchMod: 1.1,  rateMod: 1.24 },
  storytelling:   { id: 'storytelling',   name: 'Storytelling',              description: 'Vivid pacing and lively expression.',   pitchMod: 1.02, rateMod: 1.15 },
  dramatic:       { id: 'dramatic',       name: 'Dramatic',                  description: 'Bold, charismatic, rhythmic.',          pitchMod: 0.98, rateMod: 1.13 },
  cinematic:      { id: 'cinematic',      name: 'Cinematic Classic',         description: 'Composed, charismatic, brisk.',         pitchMod: 0.98, rateMod: 1.15 },
  professional:   { id: 'professional',   name: 'Professional',              description: 'Sharp, articulate, confident.',         pitchMod: 1.0,  rateMod: 1.18 },
  confident:      { id: 'confident',      name: 'Confident',                 description: 'Strong, upbeat, assured.',              pitchMod: 1.01, rateMod: 1.2 },
  thoughtful:     { id: 'thoughtful',     name: 'Thoughtful',                description: 'Warm, reflective, clear pace.',         pitchMod: 0.98, rateMod: 1.1 },
  neutral:        { id: 'neutral',        name: 'Natural',                   description: 'Clean, lively natural cadence.',        pitchMod: 1.0,  rateMod: 1.16 },
};

const VOICE_RANK_PATTERNS = [
  /Natural/i,
  /Neural/i,
  /Online \(Natural\)/i,
  /Google UK English/i,
  /Google US English/i,
  /Microsoft (Ryan|Libby|Sonia|Aria|Guy|Andrew|Brian|Emma|Ava)/i,
  /\b(Daniel|Samantha|Karen|Moira|Oliver|Arthur|Serena|Tessa|Rishi)\b/i,
];

function splitNaturalSentences(text) {
  const clean = sanitizeTextForSpeech(text);
  if (!clean) return [];
  const raw = clean.match(/[^.!?;\n।]+[.!?;\n।]+(?:\s+|$)|[^.!?;\n।]+$/g) || [clean];
  // Merge very short fragments (< 18 chars) with neighbor for smoother natural rhythm
  const merged = [];
  for (const part of raw) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (merged.length > 0 && merged[merged.length - 1].length < 28 && (merged[merged.length - 1].length + trimmed.length) < 160) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${trimmed}`;
    } else {
      merged.push(trimmed);
    }
  }
  return merged;
}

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

    // Neural TTS playback queue (pipelined synthesis + playback)
    this.audioQueue = [];
    this.isDrainingQueue = false;
    this.activeAudio = null;
    this.activeObjectUrl = null;
    this.abortControllers = new Set();
    this.neuralDisabledUntil = 0; // Cool down briefly if endpoint unavailable

    this.activeMetrics = {
      promptSubmittedAt: 0,
      firstTokenAt: 0,
      firstAudioPlayAt: 0,
      timeToFirstTokenMs: 0,
      timeToFirstAudioMs: 0,
    };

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
    this.selectedVoice = this._pickBestVoice(this.voices, 'en');
  }

  _pickBestVoice(voices, langCode = 'en') {
    if (!voices.length) return null;
    const pool = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(langCode));
    const candidates = pool.length ? pool : voices;

    let best = null;
    let bestScore = -1;
    for (const v of candidates) {
      let score = 0;
      VOICE_RANK_PATTERNS.forEach((rx, idx) => {
        if (rx.test(v.name)) score += 100 - idx * 10;
      });
      if (/en-GB|en-IN|en-US/i.test(v.lang)) score += 15;
      if (v.localService === false) score += 20; // Online neural voices are dramatically better
      if (/David|Zira|Mark|Desktop/i.test(v.name)) score -= 25; // Deprioritize stiff legacy SAPI voices
      if (score > bestScore) {
        bestScore = score;
        best = v;
      }
    }
    return best || candidates[0];
  }

  getAvailableVoices() {
    if (this.voices.length === 0) this._loadVoices();
    return this.voices;
  }

  getBestVoice(preferredName = '', language = 'en') {
    if (this.voices.length === 0) this._loadVoices();
    if (preferredName && preferredName !== 'cinematic_jarvis' && preferredName !== 'default') {
      const match = this.voices.find((v) => v.name === preferredName || v.voiceURI === preferredName);
      if (match) return match;
    }
    const langCode = (language || 'en').toLowerCase().slice(0, 2);
    return this._pickBestVoice(this.voices, langCode) || this.selectedVoice || this.voices[0] || null;
  }

  _resolveDynamicStyle(text, sessionStyle, userPrompt) {
    if (sessionStyle && sessionStyle !== 'auto' && sessionStyle !== 'conversational') {
      return sessionStyle;
    }
    try {
      const detected = EmotionDetectionService.detectDeliveryStyle(userPrompt || '', text || '');
      if (detected) return String(detected).toLowerCase();
    } catch {
      // Fallback cleanly
    }
    return 'conversational';
  }

  _canUseNeuralTTS() {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return false;
    return Date.now() >= this.neuralDisabledUntil;
  }

  async _fetchNeuralAudioBlob(text, style, sessionId) {
    const controller = new AbortController();
    this.abortControllers.add(controller);
    const timeoutId = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          style,
          voice: this.sessionConfig?.voice || 'cinematic_jarvis',
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        if (res.status === 404 || res.status === 405 || res.status === 503) {
          this.neuralDisabledUntil = Date.now() + 20_000;
        }
        return null;
      }

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.startsWith('audio/')) {
        this.neuralDisabledUntil = Date.now() + 20_000;
        return null;
      }

      if (sessionId !== this.currentSessionId) return null;
      return await res.blob();
    } catch {
      return null;
    } finally {
      clearTimeout(timeoutId);
      this.abortControllers.delete(controller);
    }
  }

  _enqueueSentence(text, sessionId) {
    const cleaned = sanitizeTextForSpeech(text);
    if (!cleaned || cleaned.length < 2 || sessionId !== this.currentSessionId) return;

    const style = this._resolveDynamicStyle(cleaned, this.sessionConfig?.style, this.sessionConfig?.userPrompt);
    // Start fetching Gemini neural audio IMMEDIATELY in parallel (pipelined!)
    const blobPromise = this._canUseNeuralTTS()
      ? this._fetchNeuralAudioBlob(cleaned, style, sessionId)
      : Promise.resolve(null);

    this.audioQueue.push({ text: cleaned, style, blobPromise, sessionId });
    this._drainQueue(sessionId);
  }

  async _drainQueue(sessionId) {
    if (this.isDrainingQueue) return;
    this.isDrainingQueue = true;

    try {
      while (this.audioQueue.length > 0 && sessionId === this.currentSessionId) {
        const item = this.audioQueue.shift();
        if (!item || item.sessionId !== this.currentSessionId) continue;

        const blob = await item.blobPromise;
        if (sessionId !== this.currentSessionId) break;

        if (blob) {
          await this._playAudioBlob(blob, sessionId);
        } else {
          await this._speakFallbackPromise(item.text, item.style, sessionId);
        }
      }
    } finally {
      this.isDrainingQueue = false;
      if (
        sessionId === this.currentSessionId &&
        this.audioQueue.length === 0 &&
        (this.isStreamFinished || !this.isStreamingSessionActive)
      ) {
        this.isPlaying = false;
        this.isStreamingSessionActive = false;
        if (this.onPlaybackEnd) this.onPlaybackEnd();
      }
    }
  }

  _playAudioBlob(blob, sessionId) {
    return new Promise((resolve) => {
      if (sessionId !== this.currentSessionId) {
        resolve();
        return;
      }

      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      this.activeAudio = audio;
      this.activeObjectUrl = url;

      // Slightly brisk, lively playback pace (keeps pitch natural in modern browsers)
      const userSpeed = Number(this.sessionConfig?.speed);
      const desiredRate = Number.isFinite(userSpeed) && userSpeed > 0.7 ? Math.min(1.45, Math.max(0.85, userSpeed * 1.06)) : 1.12;
      audio.preservesPitch = true;
      audio.playbackRate = desiredRate;
      audio.volume = Math.max(0, Math.min(1, this.sessionConfig?.volume ?? 1.0));

      const cleanup = () => {
        if (this.activeAudio === audio) this.activeAudio = null;
        if (this.activeObjectUrl === url) this.activeObjectUrl = null;
        try { URL.revokeObjectURL(url); } catch {}
      };

      audio.onplay = () => {
        this.isPlaying = true;
        const now = performance.now();
        if (!this.activeMetrics.firstAudioPlayAt) {
          this.activeMetrics.firstAudioPlayAt = now;
          this.activeMetrics.timeToFirstAudioMs = Math.round(now - this.activeMetrics.promptSubmittedAt);
          this._emitMetrics();
        }
        if (this.onPlaybackStart) this.onPlaybackStart();
      };

      audio.onended = () => {
        cleanup();
        resolve();
      };

      audio.onerror = () => {
        cleanup();
        resolve();
      };

      audio.play().catch(() => {
        cleanup();
        resolve();
      });
    });
  }

  _speakFallbackPromise(text, styleKey, sessionId) {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !window.speechSynthesis || sessionId !== this.currentSessionId) {
        resolve();
        return;
      }

      const utterance = new SpeechSynthesisUtterance(text);
      const voice = this.getBestVoice(this.sessionConfig?.voice, this.sessionConfig?.language);
      if (voice) utterance.voice = voice;

      const styleConfig = RAPID_JARVIS_STYLES[styleKey] || RAPID_JARVIS_STYLES.conversational;
      const expressiveness = this.sessionConfig?.expressiveness ?? 1.15;

      // Noticeably faster, more engaging baseline than default 1.02
      const configuredSpeed = this.sessionConfig?.speed;
      let rate = (configuredSpeed && configuredSpeed !== 1.02 ? configuredSpeed : 1.0) * styleConfig.rateMod;
      let pitch = (this.sessionConfig?.pitch ?? 1.0) * styleConfig.pitchMod;
      let volume = this.sessionConfig?.volume ?? 1.0;

      const trimmed = text.trim();
      if (trimmed.endsWith('?')) {
        pitch += 0.1 * expressiveness;
        rate *= 0.99;
      } else if (trimmed.endsWith('!')) {
        pitch += 0.08 * expressiveness;
        rate *= 1.04;
        volume = Math.min(1.0, volume * 1.05);
      } else if (trimmed.endsWith('...')) {
        rate *= 0.94;
        pitch -= 0.04 * expressiveness;
      } else if (trimmed.length < 36) {
        // Punchy short lines feel snappier & more alive
        rate *= 1.04;
      }

      utterance.rate = Math.max(0.85, Math.min(1.55, rate));
      utterance.pitch = Math.max(0.75, Math.min(1.4, pitch));
      utterance.volume = Math.max(0.0, Math.min(1.0, volume));

      utterance.onstart = () => {
        this.isPlaying = true;
        const now = performance.now();
        if (!this.activeMetrics.firstAudioPlayAt) {
          this.activeMetrics.firstAudioPlayAt = now;
          this.activeMetrics.timeToFirstAudioMs = Math.round(now - this.activeMetrics.promptSubmittedAt);
          this._emitMetrics();
        }
        if (this.onPlaybackStart) this.onPlaybackStart();
      };

      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        resolve();
      }
    });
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
      timeToFirstAudioMs: 0,
    };

    this.sessionConfig = {
      userPrompt: options.userPrompt || '',
      language: options.language || 'en',
      voice: options.voice || 'cinematic_jarvis',
      style: options.style || options.emotion || 'auto',
      speed: options.speed ?? 1.08,
      pitch: options.pitch ?? 1.0,
      volume: options.volume ?? 1.0,
      expressiveness: options.expressiveness ?? 1.15,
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

    const sentenceRegex = /^([\s\S]*?[.!?;\n।]+)([\s\S]*)$/;
    let match = this.sentenceBuffer.match(sentenceRegex);

    while (match) {
      const sentenceCandidate = match[1];
      this.sentenceBuffer = match[2].trimStart();
      if (sentenceCandidate.trim().length >= 2) {
        this._enqueueSentence(sentenceCandidate, this.currentSessionId);
      }
      match = this.sentenceBuffer.match(sentenceRegex);
    }

    // Flush long clauses at a natural comma for crisp responsiveness
    if (this.sentenceBuffer.length > 130) {
      const commaMatch = this.sentenceBuffer.match(/^([\s\S]*?,\s+)([\s\S]*)$/);
      if (commaMatch) {
        const clause = commaMatch[1];
        this.sentenceBuffer = commaMatch[2].trimStart();
        if (clause.trim().length >= 2) {
          this._enqueueSentence(clause, this.currentSessionId);
        }
      }
    }
  }

  finishTokenStream() {
    if (!this.isStreamingSessionActive) return;
    this.isStreamFinished = true;

    if (this.sentenceBuffer.trim()) {
      this._enqueueSentence(this.sentenceBuffer, this.currentSessionId);
      this.sentenceBuffer = '';
    } else if (!this.isDrainingQueue && this.audioQueue.length === 0) {
      this.isPlaying = false;
      this.isStreamingSessionActive = false;
      if (this.onPlaybackEnd) this.onPlaybackEnd();
    }
  }

  async speak(text, options = {}) {
    const sentences = splitNaturalSentences(text);
    if (!sentences.length) return;

    this.stop(false);
    const sessionId = ++this.currentSessionId;
    this.isStreamingSessionActive = false;
    this.isStreamFinished = true;

    const now = performance.now();
    this.activeMetrics = {
      sessionId,
      promptSubmittedAt: now,
      firstTokenAt: now,
      firstAudioPlayAt: 0,
      timeToFirstTokenMs: 0,
      timeToFirstAudioMs: 0,
    };

    this.sessionConfig = {
      userPrompt: options.userPrompt || '',
      language: options.language || 'en',
      voice: options.voice || 'cinematic_jarvis',
      style: options.style || options.emotion || 'auto',
      speed: options.speed ?? 1.08,
      pitch: options.pitch ?? 1.0,
      volume: options.volume ?? 1.0,
      expressiveness: options.expressiveness ?? 1.15,
    };

    for (const s of sentences) {
      this._enqueueSentence(s, sessionId);
    }
  }

  stop(dispatchInterrupted = true) {
    this.currentSessionId++;
    this.audioQueue = [];

    for (const ctrl of this.abortControllers) {
      try { ctrl.abort(); } catch {}
    }
    this.abortControllers.clear();

    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {}
      this.activeAudio = null;
    }

    if (this.activeObjectUrl) {
      try { URL.revokeObjectURL(this.activeObjectUrl); } catch {}
      this.activeObjectUrl = null;
    }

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
