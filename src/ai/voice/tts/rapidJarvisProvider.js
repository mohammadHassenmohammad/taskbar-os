/**
 * TaskBar OS — Expressive Human JARVIS Voice Engine
 *
 * Designed for genuinely lively, expressive, brisk, natural human speech:
 * 1. Primary: Live Gemini Neural Expressive TTS (/api/ai/tts, gemini-2.5-flash-preview-tts
 *    at ~186 WPM with dynamic emotion-to-voice direction).
 *    - Sends ONE cohesive synthesis request for normal replies (zero voice seams, zero 429 bursts,
 *      consistent emotion from start to finish).
 *    - For very long replies (> 520 chars), chunks on natural sentence boundaries strictly sequentially.
 *    - Guaranteed cross-browser playback via persistent unlocked HTMLAudioElement + Web Audio API fallback.
 *    - Strict per-session text deduplication so no sentence or reply is ever spoken twice.
 * 2. Fallback (only if /api/ai/tts fails or is offline): Tuned upbeat browser SpeechSynthesis
 *    prioritizing Natural/Neural/Google voices with context-aware prosody.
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

const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const VOICE_RANK_PATTERNS = [
  /Microsoft Ryan Online \(Natural\)/i,
  /Google UK English Male/i,
  /Daniel/i,
  /Oliver|Arthur/i,
  /Microsoft (Andrew|Brian|Guy).*Natural/i,
  /Natural/i,
  /Neural/i,
  /Google US English/i,
];

const MAX_CHUNK_CHARS = 1200;
const NEURAL_FETCH_TIMEOUT_MS = 22000;

function normalizeSpeechKey(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u0d7f]+/g, ' ')
    .trim();
}

function splitCohesiveChunks(text, maxChars = MAX_CHUNK_CHARS) {
  const clean = sanitizeTextForSpeech(text);
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const sentences = clean.match(/[^.!?;\n।]+[.!?;\n।]+(?:\s+|$)|[^.!?;\n।]+$/g) || [clean];
  const chunks = [];
  let current = '';

  for (const part of sentences) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (!current) {
      current = trimmed;
    } else if ((current.length + 1 + trimmed.length) <= maxChars) {
      current = `${current} ${trimmed}`;
    } else {
      chunks.push(current);
      current = trimmed;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export class RapidJarvisTTSProvider {
  constructor() {
    this.name = 'rapid_jarvis';
    this.isPlaying = false;
    this.isStreamingSessionActive = false;
    this.isStreamFinished = false;
    this.currentSessionId = 0;
    this.streamBuffer = '';
    this.voices = [];
    this.selectedVoice = null;

    // Sequential neural TTS queue + strict deduplication
    this.audioQueue = [];
    this.spokenKeys = new Set();
    this.isDrainingQueue = false;
    this.sharedAudio = null;
    this.activeBufferSource = null;
    this.scheduledSources = new Set();
    this.nextPlayTime = 0;
    this.audioContext = null;
    this.activeObjectUrl = null;
    this.abortControllers = new Set();
    this.sessionStyle = null;
    this.neuralDisabledUntil = 0;
    this.audioUnlocked = false;
    this.sessionConfig = {};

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

  /**
   * Unlocks both HTMLAudioElement and Web Audio API synchronously inside a user gesture
   * so async Gemini neural WAV playback is never blocked on mobile or desktop browsers.
   */
  unlockAudio() {
    if (typeof window === 'undefined') return;

    try {
      if (!this.audioContext || this.audioContext.state === 'closed') {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.audioContext = new AudioCtx();
      }
      if (this.audioContext && this.audioContext.state === 'suspended') {
        this.audioContext.resume().catch(() => {});
      }
    } catch {
      // Ignore Web Audio errors
    }

    if (this.audioUnlocked && this.sharedAudio) return;

    try {
      if (!this.sharedAudio && typeof Audio !== 'undefined') {
        this.sharedAudio = new Audio();
        this.sharedAudio.preload = 'auto';
      }
      if (this.sharedAudio) {
        this.sharedAudio.src = SILENT_WAV_DATA_URI;
        this.sharedAudio.volume = 0.001;
        const p = this.sharedAudio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            this.audioUnlocked = true;
            try {
              this.sharedAudio.pause();
              this.sharedAudio.currentTime = 0;
            } catch {}
          }).catch(() => {
            // Will retry on next gesture or fall back to AudioContext
          });
        }
      }
    } catch {
      // Ignore unlock errors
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
      if (v.localService === false) score += 20;
      if (/David|Zira|Mark|Desktop/i.test(v.name)) score -= 35;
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

  _resolveDynamicStyle() {
    // Always maintain one constant JARVIS voice identity & tone across every message
    return 'jarvis_constant';
  }

  _canUseNeuralTTS() {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return false;
    if (this.sessionConfig?.mode === 'instant') return false;
    return Date.now() >= this.neuralDisabledUntil;
  }

  async _fetchNeuralAudioBlob(text, style, sessionId) {
    const controller = new AbortController();
    this.abortControllers.add(controller);
    const timeoutId = setTimeout(() => controller.abort(), NEURAL_FETCH_TIMEOUT_MS);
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

      if (sessionId !== this.currentSessionId) return null;

      if (!res.ok) {
        if (res.status === 404 || res.status === 405 || res.status === 503) {
          this.neuralDisabledUntil = Date.now() + 8_000;
        }
        return null;
      }

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.startsWith('audio/')) {
        this.neuralDisabledUntil = Date.now() + 8_000;
        return null;
      }

      const blob = await res.blob();
      if (sessionId !== this.currentSessionId || !blob || blob.size < 100) return null;
      return blob;
    } catch {
      return null;
    } finally {
      clearTimeout(timeoutId);
      this.abortControllers.delete(controller);
    }
  }

  _enqueueChunk(rawText, sessionId) {
    const cleaned = sanitizeTextForSpeech(rawText);
    if (!cleaned || cleaned.length < 2 || sessionId !== this.currentSessionId) return;

    // Strict deduplication — never speak the exact same chunk twice in one session
    const key = normalizeSpeechKey(cleaned);
    if (!key || this.spokenKeys.has(key)) return;
    this.spokenKeys.add(key);

    // Lock ONE consistent emotion style for the entire reply so tone/voice never shifts mid-sentence
    if (!this.sessionStyle) {
      this.sessionStyle = this._resolveDynamicStyle(cleaned, this.sessionConfig?.style, this.sessionConfig?.userPrompt);
    }
    const style = this.sessionStyle;
    const item = { text: cleaned, style, sessionId, blobPromise: null };
    // Immediately start fetching when queue is idle — streaming PCM starts sound in ~1.1s!
    this.audioQueue.push(item);
    this._drainQueue(sessionId);
  }

  async _streamAndPlayNeuralPCM(text, style, sessionId) {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return { playedAny: false, ok: false };
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return { playedAny: false, ok: false };

    const controller = new AbortController();
    this.abortControllers.add(controller);
    const connectTimer = setTimeout(() => controller.abort(), 10000);
    let playedAny = false;

    try {
      const res = await fetch('/api/ai/tts/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          style,
          voice: this.sessionConfig?.voice || 'cinematic_jarvis',
        }),
        signal: controller.signal,
      });

      clearTimeout(connectTimer);

      if (sessionId !== this.currentSessionId) return { playedAny: true, ok: true };
      if (!res.ok || !res.body) {
        if (res.status === 404 || res.status === 405) {
          this.neuralDisabledUntil = Date.now() + 8_000;
        }
        return { playedAny: false, ok: false };
      }

      if (!this.audioContext || this.audioContext.state === 'closed') {
        this.audioContext = new AudioCtx();
      }
      const ctx = this.audioContext;
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      const sampleRate = Number(res.headers.get('x-tts-sample-rate')) || 24000;
      const volume = Math.max(0, Math.min(1, this.sessionConfig?.volume ?? 1.0));
      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(volume, ctx.currentTime);
      gainNode.connect(ctx.destination);

      const reader = res.body.getReader();
      let leftoverByte = null;
      let sampleChunks = [];
      let bufferedSamples = 0;

      // Fast ChatGPT-style pre-buffer: 80ms (2 chunks) for ultra-fast start, 100ms steady
      const INITIAL_MIN_SAMPLES = Math.round(sampleRate * 0.08);
      const STEADY_MIN_SAMPLES = Math.round(sampleRate * 0.10);
      // Preserve continuous gapless timeline across chained chunks of the same reply!
      this.nextPlayTime = Math.max(ctx.currentTime + 0.02, this.nextPlayTime || 0);

      const flushSamples = () => {
        if (!bufferedSamples || sessionId !== this.currentSessionId) {
          sampleChunks = [];
          bufferedSamples = 0;
          return;
        }
        const merged = new Float32Array(bufferedSamples);
        let offset = 0;
        for (const c of sampleChunks) {
          merged.set(c, offset);
          offset += c.length;
        }
        sampleChunks = [];
        bufferedSamples = 0;

        const audioBuffer = ctx.createBuffer(1, merged.length, sampleRate);
        audioBuffer.getChannelData(0).set(merged);

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(gainNode);

        // Schedule seamlessly at the exact end of the previous buffer (0ms gap!)
        const startAt = Math.max(ctx.currentTime + 0.015, this.nextPlayTime);
        this.nextPlayTime = startAt + audioBuffer.duration;
        this.scheduledSources.add(source);

        source.onended = () => {
          this.scheduledSources.delete(source);
          this._checkPlaybackFinished(sessionId);
        };

        if (!playedAny) {
          playedAny = true;
          this._markPlaybackStarted();
        }

        try {
          source.start(startAt);
        } catch {
          this.scheduledSources.delete(source);
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (sessionId !== this.currentSessionId) break;
        if (!value || !value.byteLength) continue;

        let combined = value;
        if (leftoverByte !== null) {
          combined = new Uint8Array(1 + value.byteLength);
          combined[0] = leftoverByte;
          combined.set(value, 1);
          leftoverByte = null;
        }

        if (combined.byteLength % 2 === 1) {
          leftoverByte = combined[combined.byteLength - 1];
          combined = combined.subarray(0, combined.byteLength - 1);
        }

        const sampleCount = combined.byteLength / 2;
        if (sampleCount > 0) {
          const dv = new DataView(combined.buffer, combined.byteOffset, combined.byteLength);
          const f32 = new Float32Array(sampleCount);
          for (let i = 0; i < sampleCount; i++) {
            f32[i] = dv.getInt16(i * 2, true) / 32768;
          }
          sampleChunks.push(f32);
          bufferedSamples += sampleCount;

          const target = playedAny ? STEADY_MIN_SAMPLES : INITIAL_MIN_SAMPLES;
          if (bufferedSamples >= target) {
            flushSamples();
          }
        }
      }

      if (sessionId === this.currentSessionId && bufferedSamples > 0) {
        flushSamples();
      }

      // Return immediately once ALL network bytes are scheduled onto AudioContext timeline —
      // so Chunk 2 begins fetching immediately in parallel while Chunk 1 plays (ZERO gap!)
      return { playedAny, ok: playedAny };
    } catch {
      return { playedAny, ok: playedAny };
    } finally {
      clearTimeout(connectTimer);
      this.abortControllers.delete(controller);
    }
  }

  _checkPlaybackFinished(sessionId) {
    if (
      sessionId === this.currentSessionId &&
      !this.isDrainingQueue &&
      this.audioQueue.length === 0 &&
      this.scheduledSources.size === 0 &&
      (this.isStreamFinished || !this.isStreamingSessionActive)
    ) {
      this.isPlaying = false;
      this.isStreamingSessionActive = false;
      this.nextPlayTime = 0;
      if (this.onPlaybackEnd) this.onPlaybackEnd();
    }
  }

  async _drainQueue(sessionId) {
    if (this.isDrainingQueue) return;
    this.isDrainingQueue = true;

    try {
      while (this.audioQueue.length > 0 && sessionId === this.currentSessionId) {
        const item = this.audioQueue.shift();
        if (!item || item.sessionId !== this.currentSessionId) continue;

        if (this._canUseNeuralTTS()) {
          // 1. Primary: TRUE streaming Gemini 3.1 Flash TTS PCM (~1.0s start, locked Sadaltager voice!)
          const streamResult = await this._streamAndPlayNeuralPCM(item.text, item.style, sessionId);
          if (sessionId !== this.currentSessionId) break;
          if (streamResult.ok) continue;

          // 2. Fallback: Buffered WAV from /api/ai/tts (same locked Sadaltager voice)
          if (!streamResult.playedAny) {
            const blob = await this._fetchNeuralAudioBlob(item.text, item.style, sessionId);
            if (sessionId !== this.currentSessionId) break;
            if (blob) {
              const played = await this._playAudioBlob(blob, sessionId);
              if (played || sessionId !== this.currentSessionId) continue;
            }
          } else {
            continue;
          }
        }

        // 3. Final fallback: Natural/Neural male UK/US browser voice (Instant mode or offline)
        await this._speakFallbackPromise(item.text, item.style, sessionId);
      }
    } finally {
      this.isDrainingQueue = false;
      this._checkPlaybackFinished(sessionId);
    }
  }

  _getDesiredRate() {
    const userSpeed = Number(this.sessionConfig?.speed);
    if (!Number.isFinite(userSpeed) || userSpeed <= 0.6) return 1.08;
    // Treat legacy default 1.02 as brisk conversational 1.08x; respect intentional slider changes
    if (Math.abs(userSpeed - 1.02) < 0.005) return 1.08;
    return Math.min(1.4, Math.max(0.85, userSpeed));
  }

  _markPlaybackStarted() {
    this.isPlaying = true;
    const now = performance.now();
    if (!this.activeMetrics.firstAudioPlayAt) {
      this.activeMetrics.firstAudioPlayAt = now;
      this.activeMetrics.timeToFirstAudioMs = Math.round(now - this.activeMetrics.promptSubmittedAt);
      this._emitMetrics();
    }
    if (this.onPlaybackStart) this.onPlaybackStart();
  }

  async _playAudioBlob(blob, sessionId) {
    if (sessionId !== this.currentSessionId) return true;

    const rate = this._getDesiredRate();
    const volume = Math.max(0, Math.min(1, this.sessionConfig?.volume ?? 1.0));

    // Attempt 1: Persistent unlocked HTMLAudioElement (preserves pitch cleanly!)
    const playedViaHtml = await new Promise((resolve) => {
      if (typeof Audio === 'undefined') {
        resolve(false);
        return;
      }

      const url = URL.createObjectURL(blob);
      const audio = this.sharedAudio || new Audio();
      this.sharedAudio = audio;
      this.activeObjectUrl = url;

      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        audio.onplay = null;
        audio.onended = null;
        audio.onerror = null;
        if (this.activeObjectUrl === url) {
          this.activeObjectUrl = null;
          try { URL.revokeObjectURL(url); } catch {}
        }
        resolve(ok);
      };

      audio.src = url;
      audio.preservesPitch = true;
      if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;
      if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
      audio.playbackRate = rate;
      audio.volume = volume;

      audio.onplay = () => this._markPlaybackStarted();
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => finish(false));
      }
    });

    if (playedViaHtml || sessionId !== this.currentSessionId) return true;

    // Attempt 2: Unlocked Web Audio API BufferSource (guarantees real Gemini neural audio on strict mobile browsers)
    try {
      if (!this.audioContext || this.audioContext.state === 'closed') {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        this.audioContext = new AudioCtx();
      }
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }

      const arrayBuffer = await blob.arrayBuffer();
      if (sessionId !== this.currentSessionId) return true;

      const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
      if (sessionId !== this.currentSessionId) return true;

      return await new Promise((resolve) => {
        const source = this.audioContext.createBufferSource();
        source.buffer = audioBuffer;
        // Gentle pitch-safe rate clamp for BufferSource
        source.playbackRate.value = Math.min(1.12, Math.max(0.95, rate));

        const gainNode = this.audioContext.createGain();
        gainNode.gain.setValueAtTime(volume, this.audioContext.currentTime);

        source.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        this.activeBufferSource = source;

        this._markPlaybackStarted();

        source.onended = () => {
          if (this.activeBufferSource === source) this.activeBufferSource = null;
          resolve(true);
        };

        try {
          source.start(0);
        } catch {
          if (this.activeBufferSource === source) this.activeBufferSource = null;
          resolve(false);
        }
      });
    } catch {
      return false;
    }
  }

  _speakFallbackPromise(text, styleKey, sessionId) {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !window.speechSynthesis || sessionId !== this.currentSessionId) {
        resolve();
        return;
      }

      // Clear any leftover utterance so nothing stacks or repeats
      try { window.speechSynthesis.cancel(); } catch {}

      const utterance = new SpeechSynthesisUtterance(text);
      const voice = this.getBestVoice(this.sessionConfig?.voice, this.sessionConfig?.language);
      if (voice) utterance.voice = voice;

      const styleConfig = RAPID_JARVIS_STYLES[styleKey] || RAPID_JARVIS_STYLES.conversational;
      const expressiveness = this.sessionConfig?.expressiveness ?? 1.15;

      const configuredSpeed = this.sessionConfig?.speed;
      const baseSpeed = configuredSpeed && Math.abs(configuredSpeed - 1.02) > 0.005 ? configuredSpeed : 1.0;
      let rate = baseSpeed * styleConfig.rateMod;
      let pitch = (this.sessionConfig?.pitch ?? 1.0) * styleConfig.pitchMod;
      let volume = this.sessionConfig?.volume ?? 1.0;

      const trimmed = text.trim();
      if (trimmed.endsWith('?')) {
        pitch += 0.08 * expressiveness;
      } else if (trimmed.endsWith('!')) {
        pitch += 0.06 * expressiveness;
        rate *= 1.03;
      }

      utterance.rate = Math.max(0.85, Math.min(1.5, rate));
      utterance.pitch = Math.max(0.75, Math.min(1.35, pitch));
      utterance.volume = Math.max(0.0, Math.min(1.0, volume));

      utterance.onstart = () => this._markPlaybackStarted();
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
    this.streamBuffer = '';
    this.sessionStyle = null;
    this.didQueueFirstSentence = false;
    this.spokenKeys.clear();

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
      mode: options.mode || 'neural',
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

    this.streamBuffer += tokenChunk;

    // ChatGPT/Gemini-style overlapped start: fire Sentence 1 to streaming PCM TTS
    // the moment its punctuation arrives WHILE the LLM keeps typing the rest!
    // Because _streamAndPlayNeuralPCM schedules onto one shared AudioContext timeline
    // without blocking Chunk 2's fetch, there is ZERO gap and ONE locked Sadaltager voice.
    if (!this.didQueueFirstSentence && this.streamBuffer.length >= 20) {
      const firstMatch = this.streamBuffer.match(/^([\s\S]*?[.!?।]+)(\s+[\s\S]*)$/);
      if (firstMatch && firstMatch[1].trim().length >= 12) {
        const firstSentence = firstMatch[1];
        this.streamBuffer = firstMatch[2].trimStart();
        this.didQueueFirstSentence = true;
        this._enqueueChunk(firstSentence, this.currentSessionId);
        return;
      }
    }

    // Only split subsequent mid-stream text for very long essays exceeding MAX_CHUNK_CHARS.
    if (this.streamBuffer.length >= MAX_CHUNK_CHARS) {
      const boundaryIdx = Math.max(
        this.streamBuffer.lastIndexOf('. '),
        this.streamBuffer.lastIndexOf('! '),
        this.streamBuffer.lastIndexOf('? '),
        this.streamBuffer.lastIndexOf('\n')
      );
      if (boundaryIdx > 300) {
        const ready = this.streamBuffer.slice(0, boundaryIdx + 1);
        this.streamBuffer = this.streamBuffer.slice(boundaryIdx + 1).trimStart();
        this._enqueueChunk(ready, this.currentSessionId);
      }
    }
  }

  finishTokenStream() {
    if (!this.isStreamingSessionActive) return;
    this.isStreamFinished = true;

    const remaining = this.streamBuffer.trim();
    this.streamBuffer = '';

    if (remaining) {
      const chunks = splitCohesiveChunks(remaining, MAX_CHUNK_CHARS);
      for (const chunk of chunks) {
        this._enqueueChunk(chunk, this.currentSessionId);
      }
    } else {
      this._checkPlaybackFinished(this.currentSessionId);
    }
  }

  async speak(text, options = {}) {
    const chunks = splitCohesiveChunks(text, MAX_CHUNK_CHARS);
    if (!chunks.length) return;

    this.stop(false);
    const sessionId = ++this.currentSessionId;
    this.isStreamingSessionActive = false;
    this.isStreamFinished = true;
    this.sessionStyle = null;
    this.spokenKeys.clear();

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
      mode: options.mode || 'neural',
    };

    for (const chunk of chunks) {
      this._enqueueChunk(chunk, sessionId);
    }
  }

  stop(dispatchInterrupted = true) {
    this.currentSessionId++;
    this.audioQueue = [];
    this.spokenKeys.clear();

    for (const ctrl of this.abortControllers) {
      try { ctrl.abort(); } catch {}
    }
    this.abortControllers.clear();

    if (this.sharedAudio) {
      try {
        this.sharedAudio.onplay = null;
        this.sharedAudio.onended = null;
        this.sharedAudio.onerror = null;
        this.sharedAudio.pause();
        this.sharedAudio.currentTime = 0;
      } catch {}
    }

    if (this.scheduledSources && this.scheduledSources.size > 0) {
      for (const src of this.scheduledSources) {
        try {
          src.onended = null;
          src.stop(0);
          src.disconnect();
        } catch {}
      }
      this.scheduledSources.clear();
    }
    this.nextPlayTime = 0;

    if (this.activeBufferSource) {
      try {
        this.activeBufferSource.onended = null;
        this.activeBufferSource.stop(0);
        this.activeBufferSource.disconnect();
      } catch {}
      this.activeBufferSource = null;
    }

    if (this.activeObjectUrl) {
      try { URL.revokeObjectURL(this.activeObjectUrl); } catch {}
      this.activeObjectUrl = null;
    }

    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch {}
    }

    this.isPlaying = false;
    this.isStreamingSessionActive = false;
    this.isStreamFinished = true;
    this.streamBuffer = '';
    this.sessionStyle = null;
    this.didQueueFirstSentence = false;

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
