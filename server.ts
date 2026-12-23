import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { generateQuizWithGemini } from './frontend/src/server/aiQuizHandler.ts';
import { translatePackWithGemini } from './frontend/src/server/aiTranslateHandler.ts';
import { listAvailableGeminiModels } from './frontend/src/server/aiModelsHandler.ts';
import { generateContentWithGemini } from './frontend/src/server/aiGenerateHandler.ts';

import { handleLocalPbRequest, verifyLocalAuthToken } from './localStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const rawBasePath = (process.env.BASE_PATH || '').trim();
const envBasePath =
  !rawBasePath || rawBasePath === '/' || rawBasePath === './'
    ? ''
    : ('/' + rawBasePath).replace(/\/+/g, '/').replace(/\/$/, '');
const externalPbUrl = process.env.PB_INTERNAL_URL || '';
const explicitPbPublicUrl = (process.env.PB_PUBLIC_URL || '').trim();
const distDir = path.join(__dirname, 'dist');
const distDirPrefix = distDir + path.sep;

// Top-level SPA routes used to distinguish "/play/blitz" (root) from "/mangud/play/blitz" (subpath "/mangud").
const KNOWN_APP_ROUTES = new Set([
  'login',
  'dashboard',
  'gallery',
  'playlist',
  'print',
  'packs',
  'pack',
  'admin',
  'changelog',
  'play',
  'ekraan',
  'buzzer',
  'flex',
  'deal',
  'blitz',
  'miljonar',
  'buzz',
]);

function sanitizePrefix(raw: string): string {
  const s = (raw || '').trim();
  if (!s || s === '/' || s === './') return '';
  if (!s.startsWith('/') && !/^[a-zA-Z0-9._\-\/]+$/.test(s)) return '';
  const normalized = ('/' + s).replace(/\/+/g, '/').replace(/\/$/, '');
  if (!normalized || normalized === '/') return '';
  const segs = normalized.split('/').filter(Boolean);
  if (segs.some((seg) => seg === '..' || seg === '.' || !/^[a-zA-Z0-9._\-~]+$/.test(seg))) {
    return '';
  }
  return '/' + segs.join('/');
}

function getForwardedPrefix(req: express.Request): string {
  const hdr = req.headers['x-forwarded-prefix'];
  const first = Array.isArray(hdr) ? hdr[0] : hdr;
  if (!first) return '';
  return sanitizePrefix(first.split(',')[0] || '');
}

function detectPagePrefix(req: express.Request): string {
  if (envBasePath) return envBasePath;
  const fwd = getForwardedPrefix(req);
  if (fwd) return fwd;
  const segs = (req.path || '/').split('/').filter(Boolean);
  if (segs.length === 0) return '';
  const firstRouteIdx = segs.findIndex((seg) => KNOWN_APP_ROUTES.has(seg));
  if (firstRouteIdx === 0) return '';
  if (firstRouteIdx > 0) {
    return sanitizePrefix('/' + segs.slice(0, firstRouteIdx).join('/'));
  }
  return sanitizePrefix('/' + segs.join('/'));
}

function resolvePbPublicUrl(prefix: string): string {
  if (explicitPbPublicUrl) return explicitPbPublicUrl;
  return prefix ? `${prefix}/pb` : '/pb';
}

function safeJsonForHtml(value: string): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function resolveDistFile(relPath: string): string | null {
  const clean = relPath.replace(/^\/+/, '');
  if (!clean) return null;
  let decoded = clean;
  try {
    decoded = decodeURIComponent(clean);
  } catch {
    return null;
  }
  const resolved = path.resolve(distDir, decoded);
  if (!resolved.startsWith(distDirPrefix)) return null;
  try {
    if (fs.statSync(resolved).isFile()) return resolved;
  } catch {
    return null;
  }
  return null;
}

const KNOWN_ASSET_ROOTS = ['/assets/', '/images/', '/sounds/'];

// Use built-in self-hosted store by default; proxy to external PocketBase only when PB_INTERNAL_URL is set.
const pbHandler: express.RequestHandler = externalPbUrl
  ? createProxyMiddleware({
      target: externalPbUrl,
      changeOrigin: true,
      ws: true,
      pathRewrite: (p) => {
        if (envBasePath && p.startsWith(`${envBasePath}/pb`)) {
          return p.replace(`${envBasePath}/pb`, '');
        }
        if (p.startsWith('/pb')) {
          return p.replace('/pb', '');
        }
        return p;
      },
      on: {
        error: (_err, _req, res) => {
          if (res && 'writeHead' in res && !res.headersSent) {
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ code: 503, message: 'PocketBase service unavailable', data: {} }));
          }
        },
      },
    })
  : (req, res) => {
      handleLocalPbRequest(req, res, req.url).catch((err) => {
        console.error('[store]', err);
        if (!res.headersSent) {
          res.status(500).json({ code: 500, message: 'Internal store error', data: {} });
        }
      });
    };

// Match "/pb", "/pb/...", or any subpath like "/mangud/pb/..." automatically.
app.use((req, res, next) => {
  const pbMatch = req.path.match(/^(.*?)\/pb(\/.*)?$/);
  if (!pbMatch) return next();
  const suffix = pbMatch[2] || '/';
  const qIdx = req.originalUrl.indexOf('?');
  const qs = qIdx >= 0 ? req.originalUrl.slice(qIdx) : '';
  if (externalPbUrl) {
    req.url = suffix + qs;
  } else {
    req.url = '/pb' + suffix + qs;
  }
  pbHandler(req, res, next);
});

app.use(express.json({ limit: '10mb' }));

import { getAiKeyStatus, getGlobalModel, setGlobalSettings } from './aiSettings.ts';

const apiRouter = express.Router();

// --- /api/ai/* kaitse: nõua sisselogitud kasutajat; võtmehaldus ainult superkasutajale ---
const authCache = new Map<string, { role: 'superuser' | 'user' | null; exp: number }>();
async function resolveAuthRole(token: string): Promise<'superuser' | 'user' | null> {
  if (!token) return null;
  if (!externalPbUrl) {
    return verifyLocalAuthToken(token);
  }
  const hit = authCache.get(token);
  if (hit && hit.exp > Date.now()) return hit.role;
  let role: 'superuser' | 'user' | null = null;
  for (const [collection, r] of [['_superusers', 'superuser'], ['users', 'user']] as const) {
    try {
      const resp = await fetch(`${externalPbUrl}/api/collections/${collection}/auth-refresh`, {
        method: 'POST',
        headers: { Authorization: token },
      });
      if (resp.ok) { role = r; break; }
    } catch { /* PocketBase ei vasta: käsitle kui sisselogimata */ }
  }
  if (authCache.size > 500) authCache.clear();
  authCache.set(token, { role, exp: Date.now() + (role ? 60_000 : 5_000) });
  return role;
}
const bearer = (req: express.Request) => String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
apiRouter.use('/api/ai', async (req, res, next) => {
  const role = await resolveAuthRole(bearer(req));
  if (!role) return res.status(401).json({ ok: false, error: 'Logi sisse, et AI-d kasutada' });
  (req as any).pbRole = role;
  next();
});
const requireSuperuser: express.RequestHandler = (req, res, next) => {
  if ((req as any).pbRole !== 'superuser') return res.status(403).json({ ok: false, error: 'Ainult administraatorile' });
  next();
};

apiRouter.get('/api/ai/key', (req, res) => {
  const status = getAiKeyStatus();
  if ((req as any).pbRole !== 'superuser') {
    return res.json({ ok: true, hasKey: status.hasKey, maskedKey: '', source: status.source, model: status.model });
  }
  res.json({ ok: true, ...status });
});

apiRouter.post('/api/ai/key', requireSuperuser, (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const clearKey = body.clearKey === true;
  const key = typeof body.key === 'string' ? body.key.trim() : undefined;
  const model = typeof body.model === 'string' ? body.model.trim() : undefined;
  setGlobalSettings({ key, model, clearKey });
  res.json({ ok: true, ...getAiKeyStatus() });
});

apiRouter.post('/api/ai/models', async (req, res) => {
  try {
    const customKey =
      (req as any).pbRole === 'superuser' && typeof req.body?.key === 'string' && req.body.key.trim()
        ? req.body.key.trim()
        : undefined;
    const models = await listAvailableGeminiModels(customKey);
    res.json({ ok: true, models });
  } catch (err: any) {
    console.error('Models AI Error:', err);
    res.status(500).json({ ok: false, error: err?.message || 'Mudelite pärimine ebaõnnestus' });
  }
});

apiRouter.post('/api/ai/quiz', async (req, res) => {
  try {
    const payload = { ...(req.body && typeof req.body === 'object' ? req.body : {}) };
    delete payload.apiKey;
    const questions = await generateQuizWithGemini(payload);
    res.json({ ok: true, questions });
  } catch (err: any) {
    console.error('Quiz AI Error:', err);
    res.status(500).json({ ok: false, error: err?.message || 'AI genereerimine ebaõnnestus' });
  }
});

apiRouter.post('/api/ai/generate', async (req, res) => {
  try {
    const payload = { ...(req.body && typeof req.body === 'object' ? req.body : {}) };
    delete payload.apiKey;
    const text = await generateContentWithGemini({
      ...payload,
      model: typeof payload.model === 'string' && payload.model.trim() ? payload.model : getGlobalModel(),
    });
    res.json({ ok: true, text });
  } catch (err: any) {
    console.error('Generate AI Error:', err);
    res.status(500).json({ ok: false, error: err?.message || 'AI genereerimine ebaõnnestus' });
  }
});

apiRouter.post('/api/ai/translate', async (req, res) => {
  try {
    const payload = { ...(req.body && typeof req.body === 'object' ? req.body : {}) };
    delete payload.apiKey;
    const translatedData = await translatePackWithGemini(payload);
    res.json({ ok: true, translatedData });
  } catch (err: any) {
    console.error('Translate AI Error:', err);
    res.status(500).json({ ok: false, error: err?.message || 'AI tõlkimine ebaõnnestus' });
  }
});

// Mount /api/ai/* at root AND strip any subpath prefix like "/mangud/api/ai/*" automatically.
app.use((req, res, next) => {
  const aiMatch = req.path.match(/^(.+)\/(api\/ai(?:\/.*)?)$/);
  if (aiMatch) {
    const qIdx = req.originalUrl.indexOf('?');
    const qs = qIdx >= 0 ? req.originalUrl.slice(qIdx) : '';
    req.url = '/' + aiMatch[2] + qs;
  }
  next();
});
app.use(apiRouter);

// Dynamic env.js endpoint at root or any subpath (e.g. /env.js, /mangud/env.js)
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (req.path !== '/env.js' && !req.path.endsWith('/env.js')) return next();
  const prefixFromPath = req.path === '/env.js' ? '' : sanitizePrefix(req.path.slice(0, -'/env.js'.length));
  const prefix = envBasePath || getForwardedPrefix(req) || prefixFromPath;
  const pbUrl = resolvePbPublicUrl(prefix);
  const envJs = `window.__APP_CONFIG__ = {
  basePath: ${JSON.stringify(prefix)},
  pbUrl: ${JSON.stringify(pbUrl)}
};
window.__BASE_PATH__ = ${JSON.stringify(prefix)};
window.__PB_URL__ = ${JSON.stringify(pbUrl)};
`;
  res.setHeader('Content-Type', 'application/javascript');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.send(envJs);
});

const staticOptions = {
  index: false,
  setHeaders: (res: express.Response, filePath: string) => {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    }
  }
};

// Serve static files from configured basePath (if any) and root
if (envBasePath) {
  app.use(envBasePath, express.static(distDir, staticOptions));
}
app.use(express.static(distDir, staticOptions));

// Auto-serve dist/ assets under any unknown subpath prefix (e.g. /mangud/assets/..., /mangud/favicon.svg)
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  let rel: string | null = null;
  for (const rootSeg of KNOWN_ASSET_ROOTS) {
    const idx = req.path.indexOf(rootSeg);
    if (idx > 0) {
      rel = req.path.slice(idx + 1);
      break;
    }
  }
  if (!rel) {
    const lastSlash = req.path.lastIndexOf('/');
    if (lastSlash > 0) {
      const candidate = req.path.slice(lastSlash + 1);
      if (candidate && candidate.includes('.')) {
        rel = candidate;
      }
    }
  }
  if (!rel) return next();
  const resolved = resolveDistFile(rel);
  if (!resolved) return next();
  res.sendFile(resolved);
});

app.use((req, res) => {
  // Do not return index.html for missing JS/CSS/media assets
  if (req.path.match(/\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot|map|json)$/)) {
    res.setHeader('Content-Type', 'text/plain');
    res.status(404).send('Not found');
    return;
  }

  const indexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    console.error(`[server] Missing ${indexPath}`);
    res.status(500).send('Frontend build missing (dist/index.html not found)');
    return;
  }

  const detectedPrefix = detectPagePrefix(req);
  const pbUrl = resolvePbPublicUrl(detectedPrefix);
  const inlineConfigScript = `<script>window.__APP_CONFIG__={basePath:${safeJsonForHtml(detectedPrefix)},pbUrl:${safeJsonForHtml(pbUrl)}};window.__BASE_PATH__=${safeJsonForHtml(detectedPrefix)};window.__PB_URL__=${safeJsonForHtml(pbUrl)};</script>`;

  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  let html = fs.readFileSync(indexPath, 'utf-8');

  // Dynamically inject the detected base prefix into root-relative asset paths (skip protocol-relative // URLs)
  if (detectedPrefix) {
    const prefix = detectedPrefix + '/';
    html = html.replace(/(href|src)="\/(?!\/)([^"]*)"/g, (_match, attr, p1) => {
      if (('/' + p1).startsWith(prefix)) {
        return `${attr}="/${p1}"`;
      }
      return `${attr}="${prefix}${p1}"`;
    });
  }

  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (m) => `${m}\n    ${inlineConfigScript}`);
  } else {
    html = html.replace('</head>', `    ${inlineConfigScript}\n  </head>`);
  }
  res.send(html);
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  const hasIndex = fs.existsSync(path.join(distDir, 'index.html'));
  console.log(`Server listening on port ${port}, basePath: ${envBasePath || 'auto'}, distReady: ${hasIndex}`);
});
