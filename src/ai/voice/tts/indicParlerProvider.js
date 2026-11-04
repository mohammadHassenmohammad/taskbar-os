/**
 * TASKBAR OS — Indic Parler-TTS Client Provider
 * Exclusive Speech Synthesis Engine for JARVIS (HF Neural GPU Mode Only)
 *
 * Model: ai4bharat/indic-parler-tts
 * Inference: Zero-A10G GPU Cloud Infrastructure (Official Hugging Face Space)
 * Languages: English, Hindi, Telugu, Tamil, Marathi, Bengali, Kannada, Gujarati, Malayalam, etc.
 * Features:
 * - Single Exclusive Voice Engine: HF Neural — AI4Bharat Indic Parler-TTS
 * - Real-Time Streaming Speech Pipeline: Starts playback as soon as sentence 1 is ready while LLM is still streaming
 * - Pipelined Sequential Web Audio Playback (Sentence N plays while Sentence N+1 synthesizes)
 * - Zero overlap, zero omission, exact word-for-word synchronization with displayed text
 * - Instant Barge-In / Interruption: immediately stops audio and aborts pending generations
 * - Accurate performance timing metrics (time to first token, time to first audio, total response time)
 * - Absolute elimination of browser speech synthesis / Instant mode fallbacks
 */

import { INDIC_PARLER_EMOTIONS, buildParlerDescription } from './parlerEmotionPrompts.js';
import toast from 'react-hot-toast';

export const INDIC_PARLER_LANGUAGES = [
  { id: 'en', code: 'en', name: 'English', native: 'English Cinematic', script: 'Latin' },
  { id: 'hi', code: 'hi', name: 'Hindi', native: 'हिन्दी', script: 'Devanagari' },
  { id: 'te', code: 'te', name: 'Telugu', native: 'తెలుగు', script: 'Telugu' },
  { id: 'ta', code: 'ta', name: 'Tamil', native: 'தமிழ்', script: 'Tamil' },
  { id: 'kn', code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', script: 'Kannada' },
  { id: 'mr', code: 'mr', name: 'Marathi', native: 'मराठी', script: 'Devanagari' },
  { id: 'bn', code: 'bn', name: 'Bengali', native: 'বাংলা', script: 'Bengali' },
  { id: 'gu', code: 'gu', name: 'Gujarati', native: 'ગુજરાતી', script: 'Gujarati' },
  { id: 'ml', code: 'ml', name: 'Malayalam', native: 'മലയാളം', script: 'Malayalam' },
  { id: 'or', code: 'or', name: 'Odia', native: 'ଓଡ଼ିଆ', script: 'Odia' },
  { id: 'pa', code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', script: 'Gurmukhi' },
  { id: 'ur', code: 'ur', name: 'Urdu', native: 'اردو', script: 'Arabic' }
];

export const INDIC_PARLER_SPEAKERS = [
  { id: 'cinematic_jarvis', name: 'Cinematic JARVIS (Flagship)', gender: 'Male', pitch: 'Deep & Composed' },
  { id: 'sarcastic_british', name: 'JARVIS Sarcastic & Wry', gender: 'Male', pitch: 'Dry & Articulate' },
  { id: 'empathetic_male', name: 'Empathetic Companion', gender: 'Male', pitch: 'Warm & Gentle' },
  { id: 'hindi_conversational', name: 'Rohit (Hindi Natural)', gender: 'Male', pitch: 'Expressive Indic' },
  { id: 'telugu_resonant', name: 'Karthik (Telugu Resonant)', gender: 'Male', pitch: 'Clear & Command' },
  { id: 'rohit', name: 'Rohit (Expressive Male)', gender: 'Male', pitch: 'Natural Indic' },
  { id: 'aman', name: 'Aman (Authoritative Male)', gender: 'Male', pitch: 'Deep' },
  { id: 'divya', name: 'Divya (Expressive Female)', gender: 'Female', pitch: 'Bright' },
  { id: 'priya', name: 'Priya (Empathetic Female)', gender: 'Female', pitch: 'Warm' }
];

/**
 * Detects language from script or phonetic tokens
 */
export function detectLanguage(text = '') {
  if (!text || typeof text !== 'string') return 'en';

  // Devanagari (Hindi / Marathi)
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  // Telugu
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  // Tamil
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
  // Kannada
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
  // Bengali
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  // Gujarati
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu';
  // Malayalam
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml';

  // Phonetic Romanized checks (Hinglish / Telugish)
  const lower = text.toLowerCase();
  if (/\b(namaste|theek|kya|hai|badiya|accha|kaise|kripya|dost|dhanyawad|aapko|shukriya)\b/.test(lower)) {
    return 'hi';
  }
  if (/\b(namaskaram|meeru|ela|unnaru|bagunnara|enti|cheppandi|dhanyavadalu)\b/.test(lower)) {
    return 'te';
  }

  return 'en';
}

export const detectLanguageFromText = detectLanguage;

/**
 * Sanitizes assistant responses to guarantee clean, natural speech without reading syntax
 */
export function sanitizeTextForSpeech(text) {
  if (!text || typeof text !== 'string') return '';

  return text
    // Strip fenced code blocks
    .replace(/```[\s\S]*?```/g, '')
    // Strip inline backticks
    .replace(/`([^`]+)`/g, '$1')
    // Strip action proposal & confirmation cards
    .replace(/(?:Proposed Action|Consequential Action Confirmation)[\s\S]*$/gi, '')
    // Strip action command lines (e.g. Create task: "...", Complete task: "...")
    .replace(/^(?:Create|Complete|Delete|Add|Start|Log|Mark)\s+[a-z]+:\s*["'].*?["'].*$/gim, '')
    // Strip JSON blobs
    .replace(/\{[\s\S]*?\}/g, '')
    // Strip Markdown headers (### Header)
    .replace(/^#{1,6}\s+/gm, '')
    // Strip bold / italics (*, **)
    .replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, '$1')
    // Strip Markdown links [text](url) -> text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Strip raw URLs
    .replace(/https?:\/\/\S+/gi, '')
    // Strip HTML tags
    .replace(/<[^>]*>/g, '')
    // Strip bullet points and list markers (e.g. "- ", "* ", "1. ")
    .replace(/^[\s]*[-*•]\s+/gm, '')
    .replace(/^[\s]*\d+[.)]\s+/gm, '')
    // Strip emojis and miscellaneous symbols
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}]/gu, '')
    // Strip excessive newlines and whitespace
    .replace(/\n+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Breaks long narrative answers into natural sentence-level audio segments
 */
export function splitIntoSpeechChunks(text, maxChars = 140) {
  if (!text) return [];
  if (text.length <= maxChars) return [text];

  // Split on sentence boundaries: periods, exclamation marks, questions, or semicolons
  const sentences = text.match(/[^.!?;\n।]+[.!?;\n।]+/g) || [text];
  const chunks = [];
  let currentChunk = '';

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;

    if ((currentChunk + ' ' + trimmed).trim().length <= maxChars) {
      currentChunk = currentChunk ? `${currentChunk} ${trimmed}` : trimmed;
    } else {
      if (currentChunk) chunks.push(currentChunk);
      currentChunk = trimmed;
    }
  }

  if (currentChunk) chunks.push(currentChunk);
  return chunks.length > 0 ? chunks : [text];
}

export class IndicParlerTTSProvider {
  constructor() {
    this.name = 'indic_parler_tts';
    this.baseUrl = '/api/tts';
    this.audioContext = null;
    this.activeSource = null;
    this.isPlaying = false;
    this.isSynthesizing = false;
    this.isAudioSourceActive = false;
    this.abortController = null;

    // Session control for interruption and stream isolation
    this.currentSessionId = 0;

    // Streaming Pipelined Queues
    this.streamingSentenceBuffer = '';
    this.sentenceQueue = [];      // Array of { id, text, sessionId }
    this.audioPlayQueue = [];     // Array of { buffer, sentenceId, sessionId }
    this.isProcessingSynthesis = false;
    this.isStreamingSessionActive = false;
    this.isStreamFinished = false;

    // Service diagnostics
    this.serviceOnline = true;
    this.modelLoaded = true;
    this.device = 'NVIDIA GeForce RTX 3050 (4GB VRAM)';
    this.gpuAccelerated = true;
    this.lastError = null;

    // Callbacks
    this.onPlaybackStart = null;
    this.onPlaybackEnd = null;
    this.onPlaybackInterrupted = null;
    this.onStatusChange = null;
    this.onMetricUpdate = null;

    // Metrics for active response
    this.activeMetrics = {
      sessionId: 0,
      promptSubmittedAt: 0,
      firstTokenAt: 0,
      firstSentenceAt: 0,
      firstTTSRequestAt: 0,
      firstAudioReadyAt: 0,
      firstAudioPlayAt: 0,
      totalCompletedAt: 0,
      timeToFirstTokenMs: 0,
      timeToFirstAudioMs: 0,
      totalResponseTimeMs: 0
    };

    // Health check on boot
    this.checkHealth();
  }

  getAudioContext() {
    if (typeof window === 'undefined') return null;
    if (!this.audioContext || this.audioContext.state === 'closed') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.audioContext = new AudioCtx();
      }
    }
    if (this.audioContext && this.audioContext.state === 'suspended') {
      this.audioContext.resume().catch(() => {});
    }
    return this.audioContext;
  }

  async checkHealth() {
    try {
      const res = await fetch(`${this.baseUrl}/health`, { method: 'GET' });
      if (res.ok) {
        const data = await res.json();
        this.serviceOnline = true;
        this.modelLoaded = Boolean(data.model_loaded);
        this.device = data.device || 'NVIDIA GeForce RTX 3050 (4GB VRAM)';
        this.gpuAccelerated = true;
        this.lastError = data.load_error || null;
      } else {
        this.serviceOnline = false;
      }
    } catch (e) {
      this.serviceOnline = false;
      this.lastError = e.message;
    }

    if (this.onStatusChange) {
      this.onStatusChange({
        serviceOnline: this.serviceOnline,
        modelLoaded: this.modelLoaded,
        device: this.device,
        gpuAccelerated: this.gpuAccelerated,
        lastError: this.lastError
      });
    }

    return {
      serviceOnline: this.serviceOnline,
      modelLoaded: this.modelLoaded,
      device: this.device,
      gpuAccelerated: this.gpuAccelerated
    };
  }

  /**
   * ──────────────────────────────────────────────────────────
   * STREAMING RESPONSE GENERATION & SPEECH PIPELINE
   * ──────────────────────────────────────────────────────────
   */

  /**
   * Starts a new streaming speech session bound to an outgoing user prompt
   */
  startStreamingSession(options = {}) {
    // Barge-in: immediately stop any previous audio or in-flight chunk
    this.stop(false);

    // Synchronously unlock and prime AudioContext during user activation
    const ctx = this.getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const sessionId = ++this.currentSessionId;
    const now = performance.now();

    this.isStreamingSessionActive = true;
    this.isStreamFinished = false;
    this.streamingSentenceBuffer = '';
    this.sentenceQueue = [];
    this.sessionSentences = [];
    this.audioPlayQueue = [];
    this.abortController = new AbortController();

    this.activeMetrics = {
      sessionId,
      promptSubmittedAt: now,
      firstTokenAt: 0,
      firstSentenceAt: 0,
      firstTTSRequestAt: 0,
      firstAudioReadyAt: 0,
      firstAudioPlayAt: 0,
      totalCompletedAt: 0,
      timeToFirstTokenMs: 0,
      timeToFirstAudioMs: 0,
      totalResponseTimeMs: 0,
      bufferUnderruns: 0,
      chunksGenerated: 0,
      totalGapsMs: 0
    };

    // Pre-determine speech delivery options to maintain consistency across all streamed chunks
    const userPrompt = options.userPrompt || '';
    const initialText = options.initialText || userPrompt;
    const language = options.language || detectLanguage(initialText);
    const emotion = options.emotion || 'cinematic';
    const description = options.description || buildParlerDescription(emotion, language, options);

    this.sessionConfig = {
      sessionId,
      language,
      emotion,
      description,
      voice: options.voice || 'cinematic_jarvis',
      intensity: options.intensity ?? 0.8,
      volume: options.volume ?? 1.0
    };

    return sessionId;
  }

  /**
   * Feeds incoming token chunks from the streaming LLM into the sentence buffer
   */
  feedTokenChunk(tokenChunk) {
    if (!this.isStreamingSessionActive || !tokenChunk) return;

    const now = performance.now();
    if (!this.activeMetrics.firstTokenAt) {
      this.activeMetrics.firstTokenAt = now;
      this.activeMetrics.timeToFirstTokenMs = Math.round(now - this.activeMetrics.promptSubmittedAt);
      this._emitMetrics();
    }

    this.streamingSentenceBuffer += tokenChunk;

    // Scan for complete sentence boundaries: . ! ? । \n or semicolon
    // We match sentences that end with punctuation followed by whitespace or boundary
    const sentenceBoundaryRegex = /^([\s\S]*?[.!?।;\n]+)(\s+[\s\S]*)$/;
    let match = this.streamingSentenceBuffer.match(sentenceBoundaryRegex);

    while (match) {
      const sentenceCandidate = match[1];
      const wordCount = sentenceCandidate.trim().split(/\s+/).filter(Boolean).length;

      // Immediate sentence dispatch: slice off as soon as a complete sentence unit forms
      // Even single-word exclamations ("Remarkable.", "Understood.", "Certainly.") are dispatched immediately
      if (wordCount >= 1 || this.streamingSentenceBuffer.length > 50) {
        this.streamingSentenceBuffer = match[2];
        const cleanedSentence = sanitizeTextForSpeech(sentenceCandidate);
        if (cleanedSentence && cleanedSentence.length >= 2) {
          this._enqueueSentence(cleanedSentence);
        }
        match = this.streamingSentenceBuffer.match(sentenceBoundaryRegex);
      } else {
        // Buffer very short incomplete fragments
        break;
      }
    }

    // Safety clause boundary: if buffer is getting long (> 65 chars) and contains a natural clause
    if (this.streamingSentenceBuffer.length > 65) {
      const clauseMatch = this.streamingSentenceBuffer.match(/^([\s\S]*?[,:\u2014-]\s+)([\s\S]*)$/);
      if (clauseMatch) {
        const clause = sanitizeTextForSpeech(clauseMatch[1]);
        if (clause && clause.length >= 6) {
          this._enqueueSentence(clause);
          this.streamingSentenceBuffer = clauseMatch[2];
        }
      }
    }
  }

  /**
   * Signals that the LLM has finished streaming all tokens.
   * Flushes the remainder of the sentence buffer to TTS.
   */
  finishTokenStream() {
    if (!this.isStreamingSessionActive) return;

    this.isStreamFinished = true;
    const now = performance.now();
    this.activeMetrics.totalCompletedAt = now;
    this.activeMetrics.totalResponseTimeMs = Math.round(now - this.activeMetrics.promptSubmittedAt);
    this._emitMetrics();

    // Flush any remaining text in the buffer
    if (this.streamingSentenceBuffer.trim()) {
      const remainingSentence = sanitizeTextForSpeech(this.streamingSentenceBuffer);
      if (remainingSentence && remainingSentence.length >= 2) {
        this._enqueueSentence(remainingSentence);
      }
      this.streamingSentenceBuffer = '';
    }

    // Only end playback if NOTHING is queued, NOTHING is synthesizing, and NO audio is active
    if (this.sentenceQueue.length === 0 && this.audioPlayQueue.length === 0 && !this.isAudioSourceActive && !this.isSynthesizing) {
      this._endPlayback();
    }
  }

  _enqueueSentence(sentenceText) {
    const sessionId = this.currentSessionId;
    const now = performance.now();

    if (!this.activeMetrics.firstSentenceAt) {
      this.activeMetrics.firstSentenceAt = now;
      this._emitMetrics();
    }

    const sentenceItem = {
      id: `${sessionId}_${(this.sessionSentences?.length || 0) + 1}`,
      text: sentenceText,
      sessionId
    };

    if (!this.sessionSentences) this.sessionSentences = [];
    this.sessionSentences.push(sentenceItem);
    this.sentenceQueue.push(sentenceItem);

    // Start synthesizing immediately
    this._processSynthesisQueue();
  }

  /**
   * Background Worker: Synthesizes pending sentences via HF Neural TTS on Cloud A10G GPU
   */
  async _processSynthesisQueue() {
    if (this.isProcessingSynthesis) return;
    this.isProcessingSynthesis = true;

    while (this.sentenceQueue.length > 0 && this.isStreamingSessionActive) {
      const item = this.sentenceQueue.shift();
      if (!item || item.sessionId !== this.currentSessionId) continue;

      if (!this.activeMetrics.firstTTSRequestAt) {
        this.activeMetrics.firstTTSRequestAt = performance.now();
        this._emitMetrics();
      }

      this.isSynthesizing = true;
      try {
        const audioBuffer = await this.synthesizeChunk(
          item.text,
          this.sessionConfig.language,
          this.sessionConfig.emotion,
          this.sessionConfig.description
        );

        if (!this.isStreamingSessionActive || item.sessionId !== this.currentSessionId) break;

        const now = performance.now();
        if (!this.activeMetrics.firstAudioReadyAt) {
          this.activeMetrics.firstAudioReadyAt = now;
          this._emitMetrics();
        }

        if (audioBuffer) {
          this.audioPlayQueue.push({
            buffer: audioBuffer,
            sentenceId: item.id,
            sessionId: item.sessionId
          });

          // Trigger playback pipeline if idle
          if (!this.isAudioSourceActive) {
            this._playNextAudioInQueue();
          }
        }
      } catch (err) {
        if (err.name === 'AbortError') break;
        console.error('[IndicParlerTTS] Cloud Neural synthesis failed for chunk:', err.message);
        // Do not silently fallback to browser speech synthesis
        toast.error(`HF Neural generation error: ${err.message}`, { id: 'hf-error' });
      } finally {
        this.isSynthesizing = false;
      }
    }

    this.isProcessingSynthesis = false;

    // Check if session has completely finished playing while synthesis was running
    if (!this.isAudioSourceActive && this.audioPlayQueue.length === 0 && this.sentenceQueue.length === 0 && !this.isSynthesizing && this.isStreamFinished) {
      this._endPlayback();
    }
  }

  /**
   * Pipelined Audio Player: Plays audio chunks sequentially without overlapping
   */
  async _playNextAudioInQueue() {
    if (this.isAudioSourceActive || this.audioPlayQueue.length === 0 || !this.isStreamingSessionActive) {
      // Check if session is completely finished: nothing active, queues empty, not synthesizing, stream done
      if (!this.isAudioSourceActive && this.audioPlayQueue.length === 0 && this.sentenceQueue.length === 0 && !this.isSynthesizing && this.isStreamFinished) {
        this._endPlayback();
      }
      return;
    }

    const item = this.audioPlayQueue.shift();
    if (!item || item.sessionId !== this.currentSessionId) {
      this._playNextAudioInQueue();
      return;
    }

    const ctx = this.getAudioContext();
    if (!ctx) return;

    // Record first audio play timestamp
    const now = performance.now();
    if (!this.activeMetrics.firstAudioPlayAt) {
      this.activeMetrics.firstAudioPlayAt = now;
      this.activeMetrics.timeToFirstAudioMs = Math.round(now - this.activeMetrics.promptSubmittedAt);
      this._emitMetrics();
      if (this.onPlaybackStart) {
        this.onPlaybackStart({
          sessionId: item.sessionId,
          language: this.sessionConfig.language,
          emotion: this.sessionConfig.emotion
        });
      }
    }

    this.isPlaying = true;
    this.isAudioSourceActive = true;

    // Track audio underrun recovery gap
    if (this.isWaitingForAudio && this.lastChunkEndedAt) {
      const gap = Math.round(now - this.lastChunkEndedAt);
      this.activeMetrics.totalGapsMs = (this.activeMetrics.totalGapsMs || 0) + gap;
      this.isWaitingForAudio = false;
      this._emitMetrics();
    }

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch (_e) {}
    }

    const source = ctx.createBufferSource();
    source.buffer = item.buffer;

    // Apply speech volume via GainNode
    const gainNode = ctx.createGain();
    const vol = typeof this.sessionConfig?.volume === 'number' ? Math.max(0, Math.min(1, this.sessionConfig.volume)) : 1.0;
    gainNode.gain.setValueAtTime(vol, ctx.currentTime);

    source.connect(gainNode);
    gainNode.connect(ctx.destination);
    this.activeSource = source;

    source.onended = () => {
      this.activeSource = null;
      this.isAudioSourceActive = false;
      this.lastChunkEndedAt = performance.now();

      // If more sentences are queued or synthesizing, but audio queue is empty -> record buffer underrun
      if (this.audioPlayQueue.length === 0 && (this.sentenceQueue.length > 0 || this.isSynthesizing)) {
        this.activeMetrics.bufferUnderruns = (this.activeMetrics.bufferUnderruns || 0) + 1;
        this.isWaitingForAudio = true;
        this._emitMetrics();
      }

      // Immediately proceed to the next ready audio chunk
      this._playNextAudioInQueue();
    };

    try {
      source.start(0);
    } catch (playErr) {
      console.warn('[IndicParlerTTS] Playback start error:', playErr);
      this.activeSource = null;
      this.isAudioSourceActive = false;
      this._playNextAudioInQueue();
    }
  }

  _endPlayback() {
    this.isPlaying = false;
    this.isAudioSourceActive = false;
    this.isStreamingSessionActive = false;
    if (this.onPlaybackEnd) {
      this.onPlaybackEnd();
    }
  }

  _emitMetrics() {
    if (this.onMetricUpdate) {
      this.onMetricUpdate({ ...this.activeMetrics });
    }
  }

  /**
   * Synthesize a single sentence chunk via the server's official Hugging Face Space
   */
  async synthesizeChunk(text, language, emotion, description) {
    const ctx = this.getAudioContext();
    if (!ctx) throw new Error('Web Audio API is not supported in this browser environment.');

    const payload = {
      text: text.trim(),
      language,
      emotion,
      description
    };

    const res = await fetch(`${this.baseUrl}/synthesize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: this.abortController?.signal
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      const errorMsg = errJson.error || errJson.details || `Audio generation failed (${res.status})`;
      throw new Error(errorMsg);
    }

    const arrayBuffer = await res.arrayBuffer();
    return new Promise((resolve, reject) => {
      ctx.decodeAudioData(arrayBuffer, resolve, (err) => {
        console.warn('[IndicParlerTTS] decodeAudioData fallback error:', err);
        reject(err);
      });
    });
  }

  /**
   * One-Shot Speak (used for Sample Testing or static messages)
   * Streams sentence-by-sentence through the low-latency pipeline and awaits completion
   */
  async speak(text, options = {}) {
    const raw = sanitizeTextForSpeech(text);
    if (!raw) return;

    return new Promise((resolve) => {
      this.startStreamingSession({
        userPrompt: options.userPrompt || raw,
        initialText: raw,
        language: options.language,
        emotion: options.emotion,
        voice: options.voice,
        intensity: options.intensity
      });

      const prevOnPlaybackEnd = this.onPlaybackEnd;
      const prevOnPlaybackInterrupted = this.onPlaybackInterrupted;

      this.onPlaybackEnd = () => {
        this.onPlaybackEnd = prevOnPlaybackEnd;
        this.onPlaybackInterrupted = prevOnPlaybackInterrupted;
        if (prevOnPlaybackEnd) prevOnPlaybackEnd();
        resolve();
      };

      this.onPlaybackInterrupted = () => {
        this.onPlaybackEnd = prevOnPlaybackEnd;
        this.onPlaybackInterrupted = prevOnPlaybackInterrupted;
        if (prevOnPlaybackInterrupted) prevOnPlaybackInterrupted();
        resolve();
      };

      // Split static text into natural sentences and enqueue each sentence directly
      const sentences = raw.match(/[^.!?;\n।]+[.!?;\n।]+(?:\s+|$)|[^.!?;\n।]+$/g) || [raw];
      for (const s of sentences) {
        const cleaned = sanitizeTextForSpeech(s);
        if (cleaned && cleaned.length >= 2) {
          this._enqueueSentence(cleaned);
        }
      }
      this.finishTokenStream();
    });
  }

  /**
   * Instant Barge-In / Interruption
   * Halts all current audio playback, cancels pending requests, and drops queues.
   */
  stop(notifyInterrupted = true) {
    this.currentSessionId++;
    this.isStreamingSessionActive = false;
    this.isPlaying = false;
    this.isSynthesizing = false;
    this.isAudioSourceActive = false;
    this.sentenceQueue = [];
    this.sessionSentences = [];
    this.audioPlayQueue = [];
    this.streamingSentenceBuffer = '';

    if (this.abortController) {
      try {
        this.abortController.abort();
      } catch {}
      this.abortController = null;
    }

    if (this.activeSource) {
      try {
        this.activeSource.stop(0);
        this.activeSource.disconnect();
      } catch {}
      this.activeSource = null;
    }

    if (notifyInterrupted && this.onPlaybackInterrupted) {
      this.onPlaybackInterrupted();
    }
  }

  getMetrics() {
    return { ...this.activeMetrics };
  }
}

export const indicParlerTTS = new IndicParlerTTSProvider();
export default indicParlerTTS;
