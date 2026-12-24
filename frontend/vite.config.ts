import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'

function readBody(req: any): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', (chunk: any) => { body += chunk })
    req.on('end', () => resolve(body))
    req.on('error', reject)
  })
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  let base = env.VITE_BASE_PATH || '/'
  if (base !== './' && base !== '/') {
    if (!base.startsWith('/')) base = '/' + base
    if (!base.endsWith('/')) base = base + '/'
  }
  if (base === './') base = '/'

  const devApiPlugin = {
    name: 'ai-quiz-server',
    async configureServer(server: any) {
      const [
        { generateQuizWithGemini },
        { translatePackWithGemini },
        { listAvailableGeminiModels },
        { generateContentWithGemini },
        { getAiKeyStatus, setGlobalSettings },
        { handleLocalPbRequest },
      ] = await Promise.all([
        import('./src/server/aiQuizHandler.ts'),
        import('./src/server/aiTranslateHandler.ts'),
        import('./src/server/aiModelsHandler.ts'),
        import('./src/server/aiGenerateHandler.ts'),
        import('../aiSettings.ts'),
        import('../localStore.ts'),
      ])

      server.middlewares.use('/pb', (req: any, res: any) => {
        const fullUrl = req.originalUrl || req.url || '/'
        handleLocalPbRequest(req, res, fullUrl).catch((err: any) => {
          console.error('[pb-local]', err)
          if (!res.headersSent) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ code: 500, message: 'Internal store error', data: {} }))
          }
        })
      })

      server.middlewares.use('/api/ai/quiz', async (req: any, res: any) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end(JSON.stringify({ error: 'Method not allowed' }))
          return
        }
        try {
          const body = await readBody(req)
          const data = body ? JSON.parse(body) : {}
          const questions = await generateQuizWithGemini(data)
          res.setHeader('Content-Type', 'application/json')
          res.statusCode = 200
          res.end(JSON.stringify({ ok: true, questions }))
        } catch (err: any) {
          res.setHeader('Content-Type', 'application/json')
          res.statusCode = 500
          res.end(JSON.stringify({ ok: false, error: err?.message || 'AI genereerimine ebaõnnestus' }))
        }
      })

      server.middlewares.use('/api/ai/key', async (req: any, res: any) => {
        if (req.method === 'GET') {
          res.setHeader('Content-Type', 'application/json')
          res.statusCode = 200
          res.end(JSON.stringify({ ok: true, ...getAiKeyStatus() }))
          return
        }
        if (req.method === 'POST') {
          const body = await readBody(req)
          const data = body ? JSON.parse(body) : {}
          setGlobalSettings({
            key: typeof data.key === 'string' ? data.key.trim() : undefined,
            model: typeof data.model === 'string' ? data.model.trim() : undefined,
            clearKey: data.clearKey === true,
          })
          res.setHeader('Content-Type', 'application/json')
          res.statusCode = 200
          res.end(JSON.stringify({ ok: true, ...getAiKeyStatus() }))
        }
      })

      server.middlewares.use('/api/ai/models', async (req: any, res: any) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end(JSON.stringify({ error: 'Method not allowed' }))
          return
        }
        try {
          const body = await readBody(req)
          const data = body ? JSON.parse(body) : {}
          const models = await listAvailableGeminiModels(data.key)
          res.setHeader('Content-Type', 'application/json')
          res.statusCode = 200
          res.end(JSON.stringify({ ok: true, models }))
        } catch (err: any) {
          res.setHeader('Content-Type', 'application/json')
          res.statusCode = 500
          res.end(JSON.stringify({ ok: false, error: err?.message || 'Mudelite pärimine ebaõnnestus' }))
        }
      })

      server.middlewares.use('/api/ai/generate', async (req: any, res: any) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end(JSON.stringify({ error: 'Method not allowed' }))
          return
        }
        try {
          const body = await readBody(req)
          const data = body ? JSON.parse(body) : {}
          const text = await generateContentWithGemini(data)
          res.setHeader('Content-Type', 'application/json')
          res.statusCode = 200
          res.end(JSON.stringify({ ok: true, text }))
        } catch (err: any) {
          res.setHeader('Content-Type', 'application/json')
          res.statusCode = 500
          res.end(JSON.stringify({ ok: false, error: err?.message || 'AI genereerimine ebaõnnestus' }))
        }
      })

      server.middlewares.use('/api/ai/translate', async (req: any, res: any) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end(JSON.stringify({ error: 'Method not allowed' }))
          return
        }
        try {
          const body = await readBody(req)
          const data = body ? JSON.parse(body) : {}
          const translatedData = await translatePackWithGemini(data)
          res.setHeader('Content-Type', 'application/json')
          res.statusCode = 200
          res.end(JSON.stringify({ ok: true, translatedData }))
        } catch (err: any) {
          res.setHeader('Content-Type', 'application/json')
          res.statusCode = 500
          res.end(JSON.stringify({ ok: false, error: err?.message || 'AI tõlkimine ebaõnnestus' }))
        }
      })
    },
  }

  return {
    base,
    experimental: {
      renderBuiltUrl(filename: string, { hostType }: { hostType: 'js' | 'css' | 'html' }) {
        if (hostType === 'js' || hostType === 'css') {
          return { relative: true }
        }
        return '/' + filename.replace(/^\/+/, '')
      },
    },
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
        manifest: {
          id: '/',
          name: 'Seltskonnamängud',
          short_name: 'ÕhtuMängud',
          description: 'Seltskonnamängude portaal: Kuldvillak, Miljonär, Rooside Sõda, Blitz, Kinnistu Deal ja teised peomängud.',
          theme_color: '#121110',
          background_color: '#121110',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/api\//, /^\/pb\//],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      ...(command === 'serve' ? [devApiPlugin] : []),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
    },
  }
})
