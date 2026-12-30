import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { handleAIRequest } from './server/ai/handler.js';
import { handleCalendarRequest } from './server/calendar/handler.js';
import { handleTTSRequest } from './server/tts/handler.js';
import { validatePayloadSize } from './server/ai/security.js';

function aiDevServerPlugin() {
  return {
    name: 'taskbar-ai-server',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ? req.url.split('?')[0] : '';
        if (url.startsWith('/api/ai') || url.startsWith('/api/calendar') || url.startsWith('/api/tts')) {
          if (req.method === 'GET' || req.method === 'OPTIONS' || req.method === 'HEAD' || req.method === 'DELETE' || req.readableEnded) {
            if (url.startsWith('/api/ai')) {
              handleAIRequest(req, res, url, {});
            } else if (url.startsWith('/api/calendar')) {
              handleCalendarRequest(req, res, url, {});
            } else if (url.startsWith('/api/tts')) {
              handleTTSRequest(req, res, url, {});
            }
            return;
          }

          let bodyData = '';
          req.on('data', chunk => {
            bodyData += chunk;
            try {
              validatePayloadSize(bodyData);
            } catch (err) {
              res.statusCode = 413;
              res.end(JSON.stringify({ error: err.message }));
              req.destroy();
            }
          });
          req.on('end', () => {
            let parsedBody = {};
            if (bodyData) {
              try {
                parsedBody = JSON.parse(bodyData);
              } catch {
                res.statusCode = 400;
                res.end(JSON.stringify({ error: 'Malformed JSON payload' }));
                return;
              }
            }
            if (url.startsWith('/api/ai')) {
              handleAIRequest(req, res, url, parsedBody);
            } else if (url.startsWith('/api/calendar')) {
              handleCalendarRequest(req, res, url, parsedBody);
            } else if (url.startsWith('/api/tts')) {
              handleTTSRequest(req, res, url, parsedBody);
            }
          });
          return;
        }
        next();
      });
    }
  };
}

export default defineConfig(({ mode, command }) => {
  // Load server-side environment variables into process.env
  const env = loadEnv(mode, process.cwd(), '');
  Object.assign(process.env, env);

  return {
    plugins: [react(), aiDevServerPlugin()],
    server: {
      port: 5173,
      watch: {
        ignored: [
          '**/server/tts/venv/**',
          '**/local_tts/**',
          '**/node_modules/**',
          '**/.git/**',
          '**/.system_generated/**',
          '**/.gemini/**'
        ]
      }
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react-router-dom',
        'lucide-react',
        'framer-motion',
        'date-fns',
        'zustand',
        'immer',
        'react-hot-toast'
      ]
    },
    base: '/',
    build: {
      emptyOutDir: true,
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-firebase': ['firebase/app', 'firebase/auth', 'firebase/firestore'],
            'vendor-charts': ['recharts'],
            'vendor-motion': ['framer-motion'],
            'vendor-dnd': ['@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities'],
            'vendor-icons': ['@iconify/react'],
            'engine-nutrition': ['./src/lib/nutritionEngine.js', './src/lib/dietNLPService.js'],
          }
        }
      }
    }
  };
});
