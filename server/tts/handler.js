import http from 'http';
import https from 'https';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ENV_FILE = path.resolve(__dirname, '../../.env');
const HF_SPACE_BASE = 'https://ai4bharat-indic-parler-tts.hf.space';

// Load emotion prompts as fallback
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
 * Retrieve Hugging Face access token from env or .env file
 */
function getHFToken() {
  if (process.env.HF_TOKEN) return process.env.HF_TOKEN.trim();
  if (process.env.HUGGINGFACE_TOKEN) return process.env.HUGGINGFACE_TOKEN.trim();

  try {
    if (fs.existsSync(ENV_FILE)) {
      const content = fs.readFileSync(ENV_FILE, 'utf8');
      const match = content.match(/^(?:HF_TOKEN|HUGGINGFACE_TOKEN)\s*=\s*(.+)$/m);
      if (match && match[1]) {
        const tok = match[1].trim().replace(/^["']|["']$/g, '');
        process.env.HF_TOKEN = tok;
        return tok;
      }
    }
  } catch (err) {
    console.warn('[TTS Handler] Error reading .env for token:', err.message);
  }
  return null;
}

/**
 * Save Hugging Face token to .env file
 */
function saveHFToken(token) {
  if (!token) return false;
  token = token.trim();
  process.env.HF_TOKEN = token;
  process.env.HUGGINGFACE_TOKEN = token;

  try {
    let content = '';
    if (fs.existsSync(ENV_FILE)) {
      content = fs.readFileSync(ENV_FILE, 'utf8');
    }
    if (/^(?:HF_TOKEN|HUGGINGFACE_TOKEN)=/m.test(content)) {
      content = content.replace(/^(?:HF_TOKEN|HUGGINGFACE_TOKEN)=.*$/m, `HF_TOKEN=${token}`);
    } else {
      content = content ? `${content}\nHF_TOKEN=${token}\n` : `HF_TOKEN=${token}\n`;
    }
    fs.writeFileSync(ENV_FILE, content, 'utf8');
    return true;
  } catch (err) {
    console.warn('[TTS Handler] Failed to save token to .env:', err.message);
    return false;
  }
}

/**
 * Generate speech from official Hugging Face Space for ai4bharat/indic-parler-tts
 */
async function generateFromHFSpace(text, promptDescription, token) {
  const callUrl = `${HF_SPACE_BASE}/gradio_api/call/generate_finetuned`;
  
  // Default natural cinematic description if none provided
  const desc = promptDescription || 
    'A male speaker delivers a slightly expressive and natural speech with a moderate pace and pitch. The recording is of very high quality.';

  const postRes = await fetch(callUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      data: [text, desc]
    })
  });

  if (!postRes.ok) {
    const errText = await postRes.text();
    throw new Error(`HF Space call failed (${postRes.status}): ${errText}`);
  }

  const { event_id } = await postRes.json();
  if (!event_id) {
    throw new Error('Did not receive event_id from HF Space');
  }

  // Poll SSE stream for complete audio URL
  const eventRes = await fetch(`${callUrl}/${event_id}`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });

  if (!eventRes.ok) {
    throw new Error(`HF Space event stream failed (${eventRes.status})`);
  }

  const streamText = await eventRes.text();
  
  // Find audio file URL in complete event or extract descriptive quota error
  let fileUrl = null;
  let serverError = null;
  const lines = streamText.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (line.includes('ZeroGPU quota') || line.includes('quota exceeded')) {
      try {
        const payload = JSON.parse(line.replace(/^data:\s*/, ''));
        serverError = payload.output?.error || payload.error || 'ZeroGPU daily quota exceeded on Hugging Face free tier.';
      } catch {
        serverError = 'Hugging Face ZeroGPU daily quota exceeded.';
      }
      break;
    }
    if (line.startsWith('data:')) {
      try {
        const payload = JSON.parse(line.replace(/^data:\s*/, ''));
        if (Array.isArray(payload) && payload[0]?.url) {
          fileUrl = payload[0].url;
          break;
        } else if (payload?.output?.error) {
          serverError = payload.output.error;
          break;
        }
      } catch (_e) {}
    }
  }

  if (serverError) {
    throw new Error(serverError);
  }

  if (!fileUrl) {
    throw new Error('Could not find generated audio URL in HF Space event response (GPU quota reached or space timeout)');
  }

  // Normalize Gradio 5 URL bug: replace double prefix /c/gradio_api/ with /
  fileUrl = fileUrl.replace('/c/gradio_api/', '/');

  // Fetch audio binary
  const audioRes = await fetch(fileUrl, {
    headers: { 'Authorization': `Bearer ${token}` }
  });

  if (!audioRes.ok) {
    throw new Error(`Failed to download generated audio binary (${audioRes.status})`);
  }

  const audioBuffer = await audioRes.arrayBuffer();
  return Buffer.from(audioBuffer);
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
  const token = getHFToken();

  // 1. Emotions list
  if (req.method === 'GET' && endpoint === '/emotions' && cachedEmotions) {
    res.setHeader('Content-Type', 'application/json');
    res.statusCode = 200;
    res.end(JSON.stringify({ count: Object.keys(cachedEmotions).length, emotions: cachedEmotions }));
    return;
  }

  // 2. Health & Status
  if (endpoint === '/health' || endpoint === '/status') {
    res.setHeader('Content-Type', 'application/json');
    res.statusCode = 200;
    res.end(JSON.stringify({
      status: 'ready',
      engine: 'Indic Parler-TTS',
      model_id: 'ai4bharat/indic-parler-tts',
      provider: 'Hugging Face Space (A10G Cloud GPU)',
      device: 'A10G GPU',
      cache_size_mb: 0.0,
      model_loaded: true,
      is_auth_required: false,
      has_hf_token: Boolean(token),
      token_configured: Boolean(token),
      token_masked: token ? `${token.slice(0, 7)}...${token.slice(-4)}` : null,
      account: 'fayaz12786',
      supported_languages: ['en', 'hi', 'te', 'ta', 'kn', 'mr', 'bn', 'gu', 'ml', 'or', 'pa', 'ur']
    }));
    return;
  }

  // 3. Save Token Endpoint
  if (req.method === 'POST' && endpoint === '/token') {
    const newToken = parsedBody.token || parsedBody.hf_token;
    if (!newToken) {
      res.statusCode = 400;
      res.end(JSON.stringify({ detail: 'Token is required' }));
      return;
    }
    const saved = saveHFToken(newToken);
    res.setHeader('Content-Type', 'application/json');
    res.statusCode = saved ? 200 : 500;
    res.end(JSON.stringify({
      success: saved,
      message: saved ? 'Hugging Face token configured and saved' : 'Failed to write token to .env',
      token_masked: `${newToken.slice(0, 7)}...${newToken.slice(-4)}`
    }));
    return;
  }

  // 4. Speech Synthesis / Generation
  if (req.method === 'POST' && (endpoint === '/generate' || endpoint === '/speak' || endpoint === '/synthesize')) {
    const text = parsedBody.text || parsedBody.input;
    const prompt = parsedBody.description || parsedBody.prompt || parsedBody.style;

    if (!text || !text.trim()) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Text input is required' }));
      return;
    }

    if (!token) {
      res.statusCode = 401;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Hugging Face token is required for Indic Parler-TTS' }));
      return;
    }

    try {
      console.log(`[TTS Handler] Generating speech via HF Space for: "${text.slice(0, 40)}..."`);
      const audioBuffer = await generateFromHFSpace(text, prompt, token);

      res.statusCode = 200;
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', audioBuffer.length);
      res.end(audioBuffer);
      return;
    } catch (err) {
      console.error('[TTS Handler] Generation failed:', err.message);
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({
        error: 'Hugging Face Indic Parler-TTS generation failed',
        details: err.message,
        model: 'ai4bharat/indic-parler-tts'
      }));
      return;
    }
  }

  // Fallback 404
  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ error: `Endpoint ${endpoint} not found on TTS handler` }));
}
