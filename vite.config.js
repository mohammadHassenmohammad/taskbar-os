import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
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
    plugins: [
      react(),
      aiDevServerPlugin(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.svg',
          'brand/*.svg',
          'icons/icon-192.png',
          'icons/icon-512.png',
          'icons/icon-maskable-512.png',
          'icons/apple-touch-icon.png',
        ],
        manifest: {
          id: '/',
          name: 'TaskBar OS',
          short_name: 'TaskBar OS',
          description: 'Industrial Graphite personal operating system for daily execution, training, nutrition, and focus.',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
          orientation: 'any',
          theme_color: '#11130F',
          background_color: '#11130F',
          categories: ['productivity', 'health', 'lifestyle'],
          icons: [
            {
              src: '/icons/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/icons/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/brand/logo-app-icon.svg',
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'any',
            },
          ],
          shortcuts: [
            {
              name: 'Today Tasks',
              short_name: 'Tasks',
              description: 'Open daily tasks and hydration schedule',
              url: '/?page=today',
              icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
            },
            {
              name: 'Fitness OS',
              short_name: 'Fitness',
              description: 'Open workouts and training log',
              url: '/?page=gym',
              icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
            },
            {
              name: 'Diet OS',
              short_name: 'Diet',
              description: 'Log meals and track macros',
              url: '/?page=diet',
              icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
            },
            {
              name: 'Focus Mode',
              short_name: 'Focus',
              description: 'Start a Pomodoro focus session',
              url: '/?page=focus',
              icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
            },
            {
              name: 'Diary',
              short_name: 'Diary',
              description: 'Write a daily reflection entry',
              url: '/?page=diary',
              icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 16,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
      }),
    ],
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
