import { handleAIRequest } from '../server/ai/handler.js';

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

    if (url.pathname.startsWith('/api/ai')) {
      syncWorkerEnvToProcess(env);
      return adaptAIRequest(request, url.pathname, ctx);
    }

    // All non-AI routes fall straight through to static assets & SPA routing
    return env.ASSETS.fetch(request);
  },
};
