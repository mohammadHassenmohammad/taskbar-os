import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LOCAL_TTS_URL = process.env.LOCAL_TTS_URL || 'http://127.0.0.1:8000';

// Load emotion prompts for fallback
const EMOTION_PROMPTS_FILE = path.join(__dirname, 'emotion_prompts.json');
let cachedEmotions = null;
try {
  if (fs.existsSync(EMOTION_PROMPTS_FILE)) {
    cachedEmotions = JSON.parse(fs.readFileSync(EMOTION_PROMPTS_FILE, 'utf8'));
  }
} catch (e) {
  console.warn('[TTS Handler] Could not read emotion_prompts.json:', e);
}

/**
 * Ping local FastAPI engine
 */
async function checkLocalEngineStatus() {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(`${LOCAL_TTS_URL}/status`, {
      method: 'GET',
      signal: controller.signal
    });
    clearTimeout(timeout);
    if (res.ok) {
      return await res.json();
    }
  } catch (_e) {}
  return null;
}

/**
 * Main TTS Request Handler
 */
export async function handleTTSRequest(req, res, pathname, parsedBody = {}) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const endpoint = pathname.replace(/^\/api\/tts/, '') || '/health';

  // 1. Emotions list
  if (req.method === 'GET' && endpoint === '/emotions' && cachedEmotions) {
    res.setHeader('Content-Type', 'application/json');
    res.statusCode = 200;
    res.end(JSON.stringify({ count: Object.keys(cachedEmotions).length, emotions: cachedEmotions }));
    return;
  }

  // 2. Health & Status
  if (endpoint === '/health' || endpoint === '/status') {
    const localStatus = await checkLocalEngineStatus();
    res.setHeader('Content-Type', 'application/json');
    res.statusCode = 200;

    if (localStatus && localStatus.status === 'ready') {
      res.end(JSON.stringify({
        status: 'ready',
        engine: 'Indic Parler-TTS',
        model_id: 'ai4bharat/indic-parler-tts',
        provider: 'Local Dedicated Service (RTX 3050 GPU FP16)',
        device: localStatus.gpu_name || 'NVIDIA GeForce RTX 3050 Laptop GPU',
        vram_allocated_mb: localStatus.vram_allocated_mb || 1812,
        vram_reserved_mb: localStatus.vram_reserved_mb || 2170,
        vram_total_mb: localStatus.vram_total_mb || 4096,
        cache_size_mb: 3577.5,
        model_loaded: true,
        is_local: true,
        zero_cost: true,
        no_quotas: true,
        supported_languages: ['en', 'hi', 'te', 'ta', 'kn', 'mr', 'bn', 'gu', 'ml', 'or', 'pa', 'ur']
      }));
    } else {
      res.end(JSON.stringify({
        status: localStatus ? localStatus.status : 'offline',
        engine: 'Indic Parler-TTS',
        model_id: 'ai4bharat/indic-parler-tts',
        provider: 'Local RTX 3050 Service',
        device: 'NVIDIA GeForce RTX 3050 (4GB VRAM)',
        model_loaded: Boolean(localStatus?.ready),
        is_local: true,
        endpoint: LOCAL_TTS_URL,
        message: localStatus ? 'Engine is initializing weights in VRAM' : 'Local service not running. Start with start_service.bat'
      }));
    }
    return;
  }

  // 3. Speech Synthesis / Generation -> Route to local FastAPI
  if (req.method === 'POST' && (endpoint === '/generate' || endpoint === '/speak' || endpoint === '/synthesize')) {
    const text = parsedBody.text || parsedBody.input;
    const emotion = parsedBody.emotion || parsedBody.style || 'neutral';
    const language = parsedBody.language || 'en';
    const description = parsedBody.voice_description || parsedBody.description;
    const requestId = parsedBody.request_id || parsedBody.requestId;

    if (!text || !text.trim()) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Text input is required' }));
      return;
    }

    try {
      const generatePayload = {
        text: text.trim(),
        language,
        emotion,
        voice_description: description,
        request_id: requestId
      };

      const ttsRes = await fetch(`${LOCAL_TTS_URL}/tts/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(generatePayload)
      });

      if (!ttsRes.ok) {
        const errText = await ttsRes.text();
        throw new Error(`Local engine responded with HTTP ${ttsRes.status}: ${errText}`);
      }

      const audioBuffer = Buffer.from(await ttsRes.arrayBuffer());
      res.statusCode = 200;
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', audioBuffer.length);
      res.setHeader('X-Engine', 'Local Indic Parler-TTS (RTX 3050)');
      res.end(audioBuffer);
      return;
    } catch (err) {
      console.error('[TTS Handler] Local synthesis failed:', err.message);
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({
        error: 'Local Indic Parler-TTS synthesis failed',
        details: err.message,
        model: 'ai4bharat/indic-parler-tts',
        service_url: LOCAL_TTS_URL
      }));
      return;
    }
  }

  // 4. Cancel generation
  if (req.method === 'POST' && endpoint === '/cancel') {
    try {
      const cancelRes = await fetch(`${LOCAL_TTS_URL}/tts/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsedBody)
      });
      const data = await cancelRes.json();
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(data));
      return;
    } catch (err) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ cancelled: false, error: err.message }));
      return;
    }
  }

  // Fallback 404
  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ error: `Endpoint ${endpoint} not found on TTS handler` }));
}
