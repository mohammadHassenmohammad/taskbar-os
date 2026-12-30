import { handleAIRequest } from '../server/ai/handler.js';

const TTS_VOICE_MAP = {
  sarcastic_british: 'Fenrir',
  empathetic_male: 'Charon',
  hindi_conversational: 'Orus',
  telugu_resonant: 'Charon',
  rohit: 'Orus',
  aman: 'Charon',
  divya: 'Aoede',
  priya: 'Kore',
  default: 'Puck',
};

const TTS_EMOTION_VOICE_MAP = {
  excited: 'Puck',
  happy: 'Puck',
  motivational: 'Puck',
  inspirational: 'Puck',
  funny: 'Puck',
  playful: 'Puck',
  curious: 'Puck',
  surprised: 'Puck',
  conversational: 'Puck',
  witty: 'Fenrir',
  sarcastic: 'Fenrir',
  dry_humour: 'Fenrir',
  authoritative: 'Orus',
  tactical: 'Orus',
  serious: 'Orus',
  professional: 'Orus',
  confident: 'Puck',
  calm: 'Charon',
  empathetic: 'Charon',
  reassuring: 'Charon',
  sad: 'Charon',
  storytelling: 'Charon',
  dramatic: 'Charon',
  cinematic: 'Charon',
  thoughtful: 'Charon',
};

const TTS_STYLE_DIRECTIONS = {
  excited: 'Read aloud with genuine excitement, crisp upbeat energy, bright smile, and lively natural inflection.',
  happy: 'Read aloud warmly, cheerfully, and energetically like a happy friend sharing great news.',
  motivational: 'Read aloud with punchy, inspiring confidence, brisk tempo, and real human conviction.',
  inspirational: 'Read aloud with uplifting warmth, dynamic emotion, and engaging natural rhythm.',
  sarcastic: 'Read aloud with quick, dry, witty charm, playful timing, and a subtle smirk.',
  dry_humour: 'Read aloud with crisp deadpan timing, brisk articulation, and charming subtle inflection.',
  funny: 'Read aloud playfully and energetically with lively comedic timing.',
  playful: 'Read aloud with lighthearted sparkle, nimble brisk rhythm, and warm humor.',
  empathetic: 'Read aloud gently, warmly, and sincerely with natural comforting pacing.',
  reassuring: 'Read aloud steadily, warmly, and reassuringly like a trusted close friend.',
  sad: 'Read aloud softly and thoughtfully with genuine compassion and gentle cadence.',
  serious: 'Read aloud with focused, direct, crisp clarity and calm authority.',
  authoritative: 'Read aloud decisively, briskly, and clearly like a sharp mission commander.',
  tactical: 'Read aloud briskly, crisply, and sharply like an energizing real-time briefing.',
  curious: 'Read aloud with bright curiosity, natural rising inflection, and engaging energy.',
  surprised: 'Read aloud with genuine delighted surprise, brisk lively tempo, and animated tone.',
  storytelling: 'Read aloud vividly like an engaging storyteller with dynamic pace and rich expression.',
  dramatic: 'Read aloud with bold cinematic flair, crisp articulation, and engaging rhythm.',
  calm: 'Read aloud smoothly, warmly, and naturally at a comfortable steady pace.',
  conversational: 'Read aloud briskly, warmly, and expressively like a sharp, friendly human in a lively chat. Vary pitch naturally on questions and emphasis. Never sound robotic, monotone, or slow.',
  witty: 'Read aloud briskly with sharp witty charm, crisp phrasing, and lively inflection.',
  cinematic: 'Read aloud smoothly and expressively with poised charisma and brisk engaging pace.',
};

function pcm16ToWav(pcmBytes, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const dataSize = pcmBytes.byteLength;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  new Uint8Array(buffer, 44).set(pcmBytes);
  return new Uint8Array(buffer);
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function handleGeminiTTS(request, env) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Use POST' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'GEMINI_API_KEY not configured' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const text = String(body.text || '').trim().slice(0, 2400);
  if (!text) {
    return new Response(JSON.stringify({ error: 'Missing text' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const styleKey = String(body.style || body.emotion || 'conversational').toLowerCase();
  const direction = TTS_STYLE_DIRECTIONS[styleKey] || TTS_STYLE_DIRECTIONS.conversational;
  const requestedVoice = String(body.voice || 'cinematic_jarvis');
  const voiceName =
    TTS_VOICE_MAP[requestedVoice] ||
    TTS_EMOTION_VOICE_MAP[styleKey] ||
    TTS_VOICE_MAP.default;

  const models = [
    env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts',
    'gemini-3.1-flash-tts-preview',
  ];

  const startedAt = Date.now();
  let lastErr = 'TTS synthesis unavailable';
  for (const model of models) {
    try {
      const apiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `${direction}\nDo not read these instructions aloud. Read only the text below:\n\n${text}`,
                  },
                ],
              },
            ],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName,
                  },
                },
              },
            },
          }),
        }
      );

      if (!apiRes.ok) {
        const errBody = await apiRes.text().catch(() => '');
        lastErr = `Gemini TTS ${model} HTTP ${apiRes.status}: ${errBody.slice(0, 180)}`;
        continue;
      }

      const json = await apiRes.json();
      const inlineData = json?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineData?.data) {
        lastErr = `Gemini TTS ${model} returned no audio data`;
        continue;
      }

      const mime = inlineData.mimeType || 'audio/L16;rate=24000';
      const rawBytes = base64ToBytes(inlineData.data);
      const rateMatch = mime.match(/rate=(\d+)/i);
      const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;

      const outputBytes = mime.includes('wav') || mime.includes('mpeg') || mime.includes('ogg')
        ? rawBytes
        : pcm16ToWav(rawBytes, sampleRate, 1, 16);
      const contentType = mime.includes('wav') || mime.includes('mpeg') || mime.includes('ogg')
        ? mime
        : 'audio/wav';

      return new Response(outputBytes, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': '*',
          'X-TTS-Model': model,
          'X-TTS-Voice': voiceName,
          'X-TTS-Style': styleKey,
          'X-TTS-Duration-Ms': String(Date.now() - startedAt),
        },
      });
    } catch (err) {
      lastErr = err.message || lastErr;
    }
  }

  return new Response(JSON.stringify({ error: lastErr }), {
    status: 503,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });
}

const ENV_KEYS = [
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'GEMINI_ANALYSIS_MODEL',
  'GEMINI_FALLBACK_MODEL',
  'AI_PROVIDER',
  'AI_RATE_LIMIT_RPM',
  'AI_DAILY_LIMIT',
  'OPENROUTER_API_KEY',
  'OPENROUTER_MODEL',
];

function syncWorkerEnvToProcess(env = {}) {
  if (typeof globalThis.process !== 'object' || !globalThis.process) {
    globalThis.process = { env: {} };
  }
  if (!globalThis.process.env) {
    globalThis.process.env = {};
  }
  for (const key of ENV_KEYS) {
    if (env[key] !== undefined && env[key] !== null && env[key] !== '') {
      globalThis.process.env[key] = String(env[key]);
    }
  }
}

async function adaptAIRequest(request, urlPath, ctx) {
  let body = {};
  if (request.method === 'POST' || request.method === 'PUT' || request.method === 'PATCH') {
    const raw = await request.text();
    if (raw) {
      try {
        body = JSON.parse(raw);
      } catch {
        return new Response(JSON.stringify({ error: 'Malformed JSON payload' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }
  }

  const reqShim = {
    method: request.method,
    url: urlPath,
    headers: {
      'x-forwarded-for':
        request.headers.get('cf-connecting-ip') ||
        request.headers.get('x-forwarded-for') ||
        'cf-client',
      'content-type': request.headers.get('content-type') || 'application/json',
    },
    socket: { remoteAddress: request.headers.get('cf-connecting-ip') || 'cf-client' },
  };

  // Real-time Server-Sent Events (SSE) streaming path
  if (urlPath.endsWith('/chat/stream') && request.method === 'POST') {
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    const encoder = new TextEncoder();
    let statusCode = 200;
    const responseHeaders = new Headers({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Access-Control-Allow-Origin': '*',
    });

    const resShim = {
      get statusCode() {
        return statusCode;
      },
      set statusCode(val) {
        statusCode = val;
      },
      setHeader(name, value) {
        responseHeaders.set(name, String(value));
      },
      writeHead(code, hdrs = {}) {
        statusCode = code;
        for (const [k, v] of Object.entries(hdrs)) {
          responseHeaders.set(k, String(v));
        }
      },
      write(chunk) {
        const str = typeof chunk === 'string' ? chunk : String(chunk);
        writer.write(encoder.encode(str)).catch(() => {});
      },
      end(chunk) {
        if (chunk !== undefined && chunk !== null) {
          const str = typeof chunk === 'string' ? chunk : String(chunk);
          writer.write(encoder.encode(str)).catch(() => {});
        }
        writer.close().catch(() => {});
      },
    };

    // Fire streaming handler asynchronously and pin isolate lifetime via ctx.waitUntil
    const streamTask = handleAIRequest(reqShim, resShim, urlPath, body).catch((err) => {
      writer
        .write(encoder.encode(`data: ${JSON.stringify({ error: err.message || 'Stream error' })}\n\n`))
        .catch(() => {});
      writer.close().catch(() => {});
    });
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(streamTask);
    }

    return new Response(readable, {
      status: statusCode,
      headers: responseHeaders,
    });
  }

  // Standard buffered JSON / OPTIONS response path
  let statusCode = 200;
  const responseHeaders = new Headers();
  const chunks = [];
  let resolveDone;
  const donePromise = new Promise((resolve) => {
    resolveDone = resolve;
  });

  const resShim = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(val) {
      statusCode = val;
    },
    setHeader(name, value) {
      responseHeaders.set(name, String(value));
    },
    writeHead(code, hdrs = {}) {
      statusCode = code;
      for (const [k, v] of Object.entries(hdrs)) {
        responseHeaders.set(k, String(v));
      }
    },
    write(chunk) {
      if (chunk !== undefined && chunk !== null) {
        chunks.push(typeof chunk === 'string' ? chunk : String(chunk));
      }
    },
    end(chunk) {
      if (chunk !== undefined && chunk !== null) {
        chunks.push(typeof chunk === 'string' ? chunk : String(chunk));
      }
      resolveDone();
    },
  };

  await handleAIRequest(reqShim, resShim, urlPath, body);
  await donePromise;

  const responseBody = statusCode === 204 ? null : chunks.join('');
  return new Response(responseBody, {
    status: statusCode,
    headers: responseHeaders,
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/ai/tts' || url.pathname === '/api/tts/gemini') {
      return handleGeminiTTS(request, env);
    }

    if (url.pathname.startsWith('/api/ai')) {
      syncWorkerEnvToProcess(env);
      return adaptAIRequest(request, url.pathname, ctx);
    }

    // All non-AI routes fall straight through to static assets & SPA routing
    return env.ASSETS.fetch(request);
  },
};
