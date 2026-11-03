/**
 * TaskBar OS — Kokoro TTS & Streaming Audio Synthesis Engine
 *
 * Capabilities:
 * - High-fidelity Kokoro 82M open neural speech synthesis via kokoro-js
 * - Hardware acceleration via WebGPU with automatic WebAssembly (WASM) fallback
 * - Comprehensive American & British English voice catalogue
 * - Natural conversational text sanitizer (strips code, JSON, Markdown artifacts)
 * - Punctuation-aware sentence chunking for low-latency streaming
 * - Direct Web Audio API playback pipeline with instant interruption / barge-in
 * - In-memory LRU audio cache for instantaneous replay
 * - Graceful zero-latency fallback to browser SpeechSynthesis
 */

export const KOKORO_VOICES = [
  { id: 'bm_george', name: 'George (British Butler / Classic JARVIS)', gender: 'Male', accent: 'en-GB', style: 'Articulate, witty, and composed' },
  { id: 'af_heart', name: 'Heart (Warm & Articulate)', gender: 'Female', accent: 'en-US', style: 'Gentle, balanced, and clear' },
  { id: 'af_bella', name: 'Bella (Clear & Confident)', gender: 'Female', accent: 'en-US', style: 'Professional and authoritative' },
  { id: 'af_nicole', name: 'Nicole (Professional)', gender: 'Female', accent: 'en-US', style: 'Polished executive delivery' },
  { id: 'af_sky', name: 'Sky (Friendly & Vibrant)', gender: 'Female', accent: 'en-US', style: 'Upbeat, youthful, and lively' },
  { id: 'am_adam', name: 'Adam (Deep & Authoritative)', gender: 'Male', accent: 'en-US', style: 'Resonant and command-level' },
  { id: 'am_michael', name: 'Michael (Casual & Balanced)', gender: 'Male', accent: 'en-US', style: 'Friendly, relatable, and steady' },
  { id: 'bf_emma', name: 'Emma (British Sophisticated)', gender: 'Female', accent: 'en-GB', style: 'Elegant, poised, and crisp' },
  { id: 'bf_isabella', name: 'Isabella (British Expressive)', gender: 'Female', accent: 'en-GB', style: 'Dynamic and warm narrative tone' },
  { id: 'bm_lewis', name: 'Lewis (British Crisp)', gender: 'Male', accent: 'en-GB', style: 'Fast, precise, and analytical' }
];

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
  const sentences = text.match(/[^.!?;\n]+[.!?;\n]+/g) || [text];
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

export class KokoroTTSProvider {
  constructor() {
    this.name = 'kokoro_tts';
    this.ttsInstance = null;
    this.ready = false;
    this.loading = false;
    this.loadProgress = 0;
    this.loadStatus = 'Uninitialized';
    this.deviceBackend = 'wasm'; // 'webgpu' or 'wasm'
    this.selectedVoice = 'bm_george';
    this.audioContext = null;
    this.currentSourceNode = null;
    this.isPlaying = false;
    this.isPaused = false;
    this.audioCache = new Map(); // LRU cache: cacheKey -> AudioBuffer
    this.cacheLimit = 50;

    // Callbacks
    this.onPlaybackStart = null;
    this.onPlaybackEnd = null;
    this.onPlaybackInterrupted = null;
    this.onProgress = null;
  }

  /**
   * Evaluates client WebGPU capability
   */
  static async checkWebGPUSupport() {
    if (typeof navigator === 'undefined' || !navigator.gpu) return false;
    try {
      const adapter = await navigator.gpu.requestAdapter();
      return !!adapter;
    } catch {
      return false;
    }
  }

  /**
   * Initializes the Kokoro TTS model weights
   */
  async initialize(onProgress = null) {
    if (this.ready && this.ttsInstance) return true;
    if (this.loading) return false;

    this.loading = true;
    this.loadProgress = 10;
    this.loadStatus = 'Checking hardware acceleration…';
    if (onProgress) onProgress(10, this.loadStatus);

    try {
      const hasWebGPU = await KokoroTTSProvider.checkWebGPUSupport();
      this.deviceBackend = hasWebGPU ? 'webgpu' : 'wasm';

      this.loadProgress = 25;
      this.loadStatus = `Connecting Kokoro neural engine (${this.deviceBackend.toUpperCase()})…`;
      if (onProgress) onProgress(25, this.loadStatus);

      // Dynamically import kokoro-js
      const kokoroPkg = await import('kokoro-js').catch(() => null);

      if (kokoroPkg && kokoroPkg.KokoroTTS) {
        this.ttsInstance = await kokoroPkg.KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-ONNX', {
          device: this.deviceBackend,
          dtype: 'q8', // Quantized 8-bit weights for fast inference & low memory footprint
          progress_callback: (p) => {
            if (p && p.status === 'progress' && p.total) {
              const pct = Math.round(25 + (p.loaded / p.total) * 65);
              this.loadProgress = pct;
              this.loadStatus = `Loading weights: ${Math.round((p.loaded / (1024 * 1024)))}MB / ${Math.round((p.total / (1024 * 1024)))}MB`;
              if (onProgress) onProgress(pct, this.loadStatus);
            }
          }
        });

        this.ready = true;
        this.loading = false;
        this.loadProgress = 100;
        this.loadStatus = `Kokoro 82M Ready (${this.deviceBackend.toUpperCase()})`;
        if (onProgress) onProgress(100, this.loadStatus);
        return true;
      } else {
        throw new Error('kokoro-js module not available; Web Speech fallback active.');
      }
    } catch (err) {
      console.warn('[KokoroTTSProvider] Local Kokoro ONNX init deferred/failed:', err.message);
      this.ready = false;
      this.loading = false;
      this.loadStatus = 'SpeechSynthesis Active (Fallback)';
      return false;
    }
  }

  /**
   * Sanitizes assistant responses to guarantee clean, natural speech without reading syntax
   */
  sanitizeTextForSpeech(text) {
    return sanitizeTextForSpeech(text);
  }

  chunkText(text, maxChars = 140) {
    return splitIntoSpeechChunks(text, maxChars);
  }

  /**
   * Synthesizes and speaks text with Kokoro TTS or high-fidelity Web Speech fallback
   */
  async speak(text, options = {}) {
    this.stop(false); // Clear previous buffer

    const clean = this.sanitizeTextForSpeech(text);
    if (!clean) {
      if (this.onPlaybackEnd) this.onPlaybackEnd();
      return;
    }

    const voice = options.voice || this.selectedVoice;
    const rawSpeed = options.speed;
    const speed = typeof rawSpeed === 'number' && !isNaN(rawSpeed) ? Math.max(0.5, Math.min(2.0, rawSpeed)) : 1.2;

    const rawVolume = options.volume;
    const volume = typeof rawVolume === 'number' && !isNaN(rawVolume) ? Math.max(0, Math.min(1.0, rawVolume)) : 1.0;

    // Check if phrase is in memory cache
    const cacheKey = `${voice}_${speed.toFixed(2)}_${clean.slice(0, 80)}`;
    if (this.audioCache.has(cacheKey) && this.audioContext) {
      try {
        this.isPlaying = true;
        if (this.onPlaybackStart) this.onPlaybackStart();
        await this.playAudioBuffer(this.audioCache.get(cacheKey), volume);
        this.isPlaying = false;
        if (this.onPlaybackEnd) this.onPlaybackEnd();
        return;
      } catch {
        this.audioCache.delete(cacheKey);
      }
    }

    // 1. If Kokoro ONNX model is active, synthesize via neural network
    if (this.ready && this.ttsInstance) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!this.audioContext) this.audioContext = new AudioCtx();
        if (this.audioContext.state === 'suspended') await this.audioContext.resume();

        const chunks = this.chunkText(clean, 120);
        this.isPlaying = true;
        if (this.onPlaybackStart) this.onPlaybackStart();

        for (const chunk of chunks) {
          if (!this.isPlaying) break; // Interrupted by user

          const audio = await this.ttsInstance.generate(chunk, {
            voice,
            speed
          });

          if (!this.isPlaying) break;

          const rawBuffer = audio.toBlob ? await audio.toBlob() : audio;
          const decoded = await this.decodeAudio(rawBuffer);

          if (decoded && this.isPlaying) {
            // Cache single-sentence responses
            if (chunks.length === 1 && this.audioCache.size < this.cacheLimit) {
              this.audioCache.set(cacheKey, decoded);
            }
            await this.playAudioBuffer(decoded, volume);
          }
        }

        this.isPlaying = false;
        if (this.onPlaybackEnd) this.onPlaybackEnd();
        return;
      } catch (err) {
        console.warn('[KokoroTTSProvider] Synthesis exception, falling back to WebSpeech:', err);
      }
    }

    // 2. High-reliability fallback using browser Web Speech API
    return await this.speakViaWebSpeech(clean, { ...options, speed, volume });
  }

  /**
   * Browser SpeechSynthesis fallback implementation
   */
  speakViaWebSpeech(text, options = {}) {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !window.speechSynthesis) {
        resolve();
        return;
      }

      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }

        // Only cancel if speech is actively underway
        if (window.speechSynthesis.speaking) {
          window.speechSynthesis.cancel();
        }

        const utterance = new SpeechSynthesisUtterance(text);
        // CRITICAL CHROMIUM BUGFIX: Pin to window to prevent V8 GC mid-speech
        window._activeJARVISUtterance = utterance;

        const rawSpeed = options.speed;
        const reqSpeed = typeof rawSpeed === 'number' && !isNaN(rawSpeed) ? rawSpeed : 1.2;
        utterance.rate = Math.max(0.7, Math.min(2.0, reqSpeed));

        const rawPitch = options.pitch;
        const reqPitch = typeof rawPitch === 'number' && !isNaN(rawPitch) ? rawPitch : 1.0;
        utterance.pitch = Math.max(0.6, Math.min(1.6, reqPitch));

        const rawVol = options.volume;
        const reqVol = typeof rawVol === 'number' && !isNaN(rawVol) ? rawVol : 1.0;
        utterance.volume = Math.max(0, Math.min(1.0, reqVol));

        const targetVoiceId = options.voice || this.selectedVoice || 'bm_george';
        const isFemale = targetVoiceId.startsWith('af_') || targetVoiceId.startsWith('bf_');
        const isBritish = targetVoiceId.startsWith('bm_') || targetVoiceId.startsWith('bf_');

        const assignVoice = () => {
          try {
            const voices = window.speechSynthesis.getVoices() || [];
            if (!voices.length) return false;

            let match = null;
            if (isBritish) {
              match = voices.find(v => (v.lang === 'en-GB' || v.lang.startsWith('en_GB') || v.lang === 'en-UK') &&
                                       (isFemale ? /female|woman|zira|hazel|susan|libby|sonia/i.test(v.name) : /male|man|george|daniel|oliver|ryan/i.test(v.name)));
            } else {
              match = voices.find(v => (v.lang === 'en-US' || v.lang.startsWith('en_US')) &&
                                       (isFemale ? /female|woman|zira|samantha|victoria|jenny|aria/i.test(v.name) : /male|man|david|guy|mark|christopher/i.test(v.name)));
            }

            if (!match) {
              match = voices.find(v => isBritish ? (v.lang.startsWith('en-GB') || v.lang.startsWith('en_GB')) : (v.lang.startsWith('en-US') || v.lang.startsWith('en_US'))) ||
                      voices.find(v => v.lang.startsWith('en'));
            }

            if (match) {
              utterance.voice = match;
              utterance.lang = match.lang;
              return true;
            }
          } catch {}
          return false;
        };

        assignVoice();
        utterance.lang = utterance.lang || (isBritish ? 'en-GB' : 'en-US');

        if (!utterance.voice && window.speechSynthesis.onvoiceschanged !== undefined) {
          window.speechSynthesis.onvoiceschanged = () => assignVoice();
        }

        let isCompleted = false;
        const finalize = () => {
          if (isCompleted) return;
          isCompleted = true;
          this.isPlaying = false;
          window._activeJARVISUtterance = null;
          if (this.onPlaybackEnd) this.onPlaybackEnd();
          resolve();
        };

        utterance.onstart = () => {
          this.isPlaying = true;
          if (this.onPlaybackStart) this.onPlaybackStart();
        };

        utterance.onend = finalize;
        utterance.onerror = (e) => {
          if (e && e.error !== 'canceled' && e.error !== 'interrupted') {
            console.warn('[KokoroTTSProvider] Speech synthesis error:', e.error);
          }
          finalize();
        };

        this.isPlaying = true;
        if (this.onPlaybackStart) this.onPlaybackStart();

        // Speak directly
        window.speechSynthesis.speak(utterance);
      } catch (e) {
        console.warn('[KokoroTTSProvider] WebSpeech failed:', e);
        this.isPlaying = false;
        if (this.onPlaybackEnd) this.onPlaybackEnd();
        resolve();
      }
    });
  }

  /**
   * Decodes an audio blob/buffer into an AudioBuffer
   */
  async decodeAudio(blobOrBuffer) {
    if (!this.audioContext) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioContext = new AudioCtx();
    }
    if (this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }

    let arrayBuffer;
    if (blobOrBuffer instanceof Blob) {
      arrayBuffer = await blobOrBuffer.arrayBuffer();
    } else if (blobOrBuffer instanceof ArrayBuffer) {
      arrayBuffer = blobOrBuffer;
    } else if (blobOrBuffer.buffer) {
      arrayBuffer = blobOrBuffer.buffer;
    } else {
      return null;
    }

    return await this.audioContext.decodeAudioData(arrayBuffer);
  }

  /**
   * Plays a decoded AudioBuffer through Web Audio destination with volume control
   */
  async playAudioBuffer(audioBuffer, volume = 1.0) {
    if (!this.isPlaying || !this.audioContext || !audioBuffer) return;

    return new Promise((resolve) => {
      try {
        const source = this.audioContext.createBufferSource();
        source.buffer = audioBuffer;

        const gainNode = this.audioContext.createGain();
        gainNode.gain.setValueAtTime(volume, this.audioContext.currentTime);

        source.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        this.currentSourceNode = source;

        source.onended = () => {
          this.currentSourceNode = null;
          resolve();
        };

        source.start(0);
      } catch {
        resolve();
      }
    });
  }

  /**
   * Instant Barge-In / Stop: Halts any ongoing audio synthesis or playback
   */
  stop(isInterruptedByUser = false) {
    const wasPlaying = this.isPlaying;
    this.isPlaying = false;
    this.isPaused = false;

    if (this.currentSourceNode) {
      try { this.currentSourceNode.stop(); } catch {}
      this.currentSourceNode = null;
    }

    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      } catch {}
    }

    // Only notify interruption if we were actively playing AND interrupted by user/barge-in
    if (wasPlaying && isInterruptedByUser && this.onPlaybackInterrupted) {
      this.onPlaybackInterrupted();
    }
  }

  pause() {
    if (this.audioContext && this.audioContext.state === 'running') {
      this.audioContext.suspend();
      this.isPaused = true;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.pause();
    }
  }

  resume() {
    if (this.audioContext && this.audioContext.state === 'suspended') {
      this.audioContext.resume();
      this.isPaused = false;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.resume();
    }
  }

  /**
   * Voice preview utility for settings panel
   */
  async previewVoice(voiceId) {
    const voiceMeta = KOKORO_VOICES.find(v => v.id === voiceId);
    const sampleText = `Greetings. I am JARVIS, synthesized via ${voiceMeta?.name || 'Kokoro'}. All systems nominal.`;
    return await this.speak(sampleText, { voice: voiceId, speed: 1.2 });
  }
}

export const kokoroTTS = new KokoroTTSProvider();
