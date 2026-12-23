import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import type http from 'node:http'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const require = createRequire(import.meta.url)

const DATA_DIR = process.env.DATA_DIR || process.env.AI_SETTINGS_DIR || path.join(__dirname, 'data')
const STORE_FILE = path.join(DATA_DIR, 'store.json')
const SOUNDS_DIR = path.join(DATA_DIR, 'sounds')
const SECRET_FILE = path.join(DATA_DIR, 'auth.secret')

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 days
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024 // 15 MB

type AuthRecord = {
  id: string
  collectionId: string
  collectionName: 'users' | '_superusers'
  email: string
  name?: string
  avatar?: string
  passwordHash: string
  passwordSalt: string
  created: string
  updated: string
}

type BaseRecord = {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  [key: string]: any
}

type StoreData = {
  version: number
  users: AuthRecord[]
  superusers: AuthRecord[]
  packs: BaseRecord[]
  game_sessions: BaseRecord[]
  game_sounds: BaseRecord[]
  seededOfficial: boolean
}

type SseClient = {
  id: string
  res: http.ServerResponse
  topics: Set<string>
  heartbeat: NodeJS.Timeout
}

type AuthInfo = {
  role: 'superuser' | 'user'
  id: string
  email: string
  record: AuthRecord
}

const COLLECTION_IDS: Record<string, string> = {
  users: '_pb_users_auth_',
  _superusers: '_pb_superusers_auth_',
  packs: 'pbc_packs00001',
  game_sessions: 'pbc_sessions01',
  game_sounds: 'pbc_sounds0001',
}

const sseClients = new Map<string, SseClient>()
let cachedSecret: string | null = null
let store: StoreData | null = null
let unoRulesCache: any = null
let dealRulesCache: any = null

function ensureDataDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  fs.mkdirSync(SOUNDS_DIR, { recursive: true })
}

function getSecret(): string {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET
  if (cachedSecret) return cachedSecret
  ensureDataDirs()
  if (fs.existsSync(SECRET_FILE)) {
    const val = fs.readFileSync(SECRET_FILE, 'utf8').trim()
    if (val.length >= 16) {
      cachedSecret = val
      return val
    }
  }
  const generated = crypto.randomBytes(32).toString('hex')
  fs.writeFileSync(SECRET_FILE, generated, { mode: 0o600 })
  cachedSecret = generated
  return generated
}

function genId(len = 15): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const bytes = crypto.randomBytes(len)
  let out = ''
  for (let i = 0; i < len; i++) out += chars[bytes[i] % chars.length]
  return out
}

function nowIso(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 23) + 'Z'
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const s = salt || crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(password, s, 64).toString('hex')
  return { hash, salt: s }
}

function verifyPassword(password: string, hash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64)
  const stored = Buffer.from(hash, 'hex')
  if (derived.length !== stored.length) return false
  return crypto.timingSafeEqual(derived, stored)
}

function signToken(payload: { id: string; role: 'user' | 'superuser'; email: string }): string {
  const data = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + TOKEN_TTL_MS }),
    'utf8'
  ).toString('base64url')
  const sig = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url')
  return `${data}.${sig}`
}

function verifyToken(tokenRaw: string): AuthInfo | null {
  const token = tokenRaw.replace(/^Bearer\s+/i, '').trim()
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [data, sig] = parts
  const expected = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url')
  const sigBuf = Buffer.from(sig)
  const expBuf = Buffer.from(expected)
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'))
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null
    const s = getStore()
    if (parsed.role === 'superuser') {
      const rec = s.superusers.find((u) => u.id === parsed.id)
      if (!rec) return null
      return { role: 'superuser', id: rec.id, email: rec.email, record: rec }
    }
    const rec = s.users.find((u) => u.id === parsed.id)
    if (!rec) return null
    return { role: 'user', id: rec.id, email: rec.email, record: rec }
  } catch {
    return null
  }
}

export function verifyLocalAuthToken(token: string): 'superuser' | 'user' | null {
  return verifyToken(token)?.role ?? null
}

function stripSecrets(rec: AuthRecord): Record<string, any> {
  const { passwordHash: _h, passwordSalt: _s, ...safe } = rec
  return safe
}

function loadOfficialPacks(): any[] {
  const candidates = [
    path.join(__dirname, 'scripts', 'generated', 'official-packs.cjs'),
    path.join(process.cwd(), 'scripts', 'generated', 'official-packs.cjs'),
  ]
  for (const file of candidates) {
    if (fs.existsSync(file)) {
      try {
        const mod = require(file)
        if (Array.isArray(mod?.OFFICIAL_PACKS)) return mod.OFFICIAL_PACKS
      } catch (e) {
        console.warn('[store] Failed loading official packs bundle:', e)
      }
    }
  }
  return []
}

function loadUnoRules() {
  if (unoRulesCache) return unoRulesCache
  const file = path.join(__dirname, 'pb', 'pb_hooks', 'uno-flex-rules.cjs')
  if (fs.existsSync(file)) unoRulesCache = require(file)
  return unoRulesCache
}

function loadDealRules() {
  if (dealRulesCache) return dealRulesCache
  const file = path.join(__dirname, 'pb', 'pb_hooks', 'kinnistu-deal-rules.cjs')
  if (fs.existsSync(file)) dealRulesCache = require(file)
  return dealRulesCache
}

function persistStore(s: StoreData) {
  ensureDataDirs()
  const tmp = `${STORE_FILE}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2), 'utf8')
  fs.renameSync(tmp, STORE_FILE)
}

function getStore(): StoreData {
  if (store) return store
  ensureDataDirs()
  if (fs.existsSync(STORE_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'))
      store = {
        version: 1,
        users: Array.isArray(parsed.users) ? parsed.users : [],
        superusers: Array.isArray(parsed.superusers) ? parsed.superusers : [],
        packs: Array.isArray(parsed.packs) ? parsed.packs : [],
        game_sessions: Array.isArray(parsed.game_sessions) ? parsed.game_sessions : [],
        game_sounds: Array.isArray(parsed.game_sounds) ? parsed.game_sounds : [],
        seededOfficial: Boolean(parsed.seededOfficial),
      }
    } catch (e) {
      console.warn('[store] Could not parse store.json, starting fresh:', e)
      store = null
    }
  }
  if (!store) {
    store = {
      version: 1,
      users: [],
      superusers: [],
      packs: [],
      game_sessions: [],
      game_sounds: [],
      seededOfficial: false,
    }
  }

  // Optional env-configured initial superuser for automated Docker deployments
  const envEmail = String(process.env.PB_ADMIN_EMAIL || '').trim().toLowerCase()
  const envPassword = String(process.env.PB_ADMIN_PASSWORD || '')
  if (store.superusers.length === 0 && envEmail && envPassword.length >= 10) {
    const { hash, salt } = hashPassword(envPassword)
    const ts = nowIso()
    store.superusers.push({
      id: genId(),
      collectionId: COLLECTION_IDS._superusers,
      collectionName: '_superusers',
      email: envEmail,
      name: 'Admin',
      passwordHash: hash,
      passwordSalt: salt,
      created: ts,
      updated: ts,
    })
  }

  // Auto-seed official packs once on first boot
  if (!store.seededOfficial && store.packs.length === 0) {
    const official = loadOfficialPacks()
    if (official.length > 0) {
      const ts = nowIso()
      for (const p of official) {
        store.packs.push({
          id: genId(),
          collectionId: COLLECTION_IDS.packs,
          collectionName: 'packs',
          name: String(p.name || 'Pack').slice(0, 120),
          description: String(p.description || '').slice(0, 500),
          game_type: String(p.game_type || ''),
          data: p.data ?? {},
          is_official: true,
          is_public: true,
          owner: '',
          created: ts,
          updated: ts,
        })
      }
      store.seededOfficial = true
    }
  }

  persistStore(store)
  return store
}

function sendJson(res: http.ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(payload)
}

function sendError(res: http.ServerResponse, status: number, message: string, data: Record<string, any> = {}) {
  sendJson(res, status, { code: status, message, data })
}

async function readRawBody(req: http.IncomingMessage, maxBytes = MAX_UPLOAD_BYTES): Promise<Buffer> {
  return await new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    req.on('data', (chunk: Buffer) => {
      total += chunk.length
      if (total > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'))
        req.destroy()
        return
      }
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

async function readJsonBody(req: http.IncomingMessage): Promise<any> {
  if ((req as any).body && typeof (req as any).body === 'object' && Object.keys((req as any).body).length >= 0) {
    // Express json middleware may already have parsed the body
    if ((req as any).readableEnded || (req as any)._body) return (req as any).body
  }
  const raw = await readRawBody(req, 10 * 1024 * 1024)
  if (!raw.length) return {}
  return JSON.parse(raw.toString('utf8'))
}

function parseMultipart(body: Buffer, contentType: string): { fields: Record<string, string>; files: Record<string, { filename: string; contentType: string; data: Buffer }> } {
  const fields: Record<string, string> = {}
  const files: Record<string, { filename: string; contentType: string; data: Buffer }> = {}
  const m = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i)
  if (!m) return { fields, files }
  const boundary = `--${m[1] || m[2]}`
  const sep = Buffer.from(boundary)
  let pos = body.indexOf(sep)
  while (pos !== -1) {
    pos += sep.length
    if (body.slice(pos, pos + 2).toString() === '--') break
    if (body.slice(pos, pos + 2).toString() === '\r\n') pos += 2
    const next = body.indexOf(sep, pos)
    if (next === -1) break
    let part = body.slice(pos, next)
    if (part.slice(-2).toString() === '\r\n') part = part.slice(0, -2)
    const headerEnd = part.indexOf('\r\n\r\n')
    if (headerEnd !== -1) {
      const headerStr = part.slice(0, headerEnd).toString('utf8')
      const content = part.slice(headerEnd + 4)
      const nameMatch = headerStr.match(/name="([^"]+)"/i)
      const fileMatch = headerStr.match(/filename="([^"]*)"/i)
      const ctMatch = headerStr.match(/content-type:\s*([^\r\n]+)/i)
      if (nameMatch) {
        if (fileMatch) {
          files[nameMatch[1]] = {
            filename: fileMatch[1],
            contentType: ctMatch?.[1]?.trim() || 'application/octet-stream',
            data: content,
          }
        } else {
          fields[nameMatch[1]] = content.toString('utf8')
        }
      }
    }
    pos = next
  }
  return { fields, files }
}

function broadcastEvent(collection: string, action: 'create' | 'update' | 'delete', record: BaseRecord) {
  const fullTopic = `${collection}/${record.id}`
  const wildcardTopics = [collection, `${collection}/*`]
  const payload = JSON.stringify({ action, record })
  for (const client of sseClients.values()) {
    const matchedTopics: string[] = []
    if (client.topics.has(fullTopic)) matchedTopics.push(fullTopic)
    for (const wt of wildcardTopics) {
      if (client.topics.has(wt)) matchedTopics.push(wt)
    }
    for (const topic of matchedTopics) {
      try {
        const cleanTopic = topic.replace(/\?.*$/, '')
        client.res.write(`event:${cleanTopic}\ndata:${payload}\n\n`)
      } catch {
        // client disconnected
      }
    }
  }
}

function applySimpleFilter(items: BaseRecord[], filterStr: string): BaseRecord[] {
  const f = filterStr.trim()
  if (!f) return items
  // Support basic PocketBase equality filters joined by && or ||
  const orGroups = f.split(/\s*\|\|\s*/)
  return items.filter((item) =>
    orGroups.some((group) => {
      const andParts = group.split(/\s*&&\s*/)
      return andParts.every((expr) => {
        const eqMatch = expr.trim().match(/^([a-zA-Z0-9_]+)\s*(=|!=)\s*(?:"([^"]*)"|'([^']*)'|(true|false|\d+(?:\.\d+)?))$/)
        if (!eqMatch) return true
        const [, field, op, dq, sq, rawLit] = eqMatch
        const target = dq !== undefined ? dq : sq !== undefined ? sq : rawLit === 'true' ? true : rawLit === 'false' ? false : Number(rawLit)
        const val = item[field]
        if (op === '=') {
          return String(val ?? '') === String(target) || val === target
        }
        return String(val ?? '') !== String(target) && val !== target
      })
    })
  )
}

function applySort(items: BaseRecord[], sortStr: string): BaseRecord[] {
  const s = sortStr.trim()
  if (!s) return items
  const fields = s.split(',').map((f) => f.trim()).filter(Boolean)
  return [...items].sort((a, b) => {
    for (const f of fields) {
      const desc = f.startsWith('-')
      const key = desc ? f.slice(1) : f
      const av = String(a[key] ?? '')
      const bv = String(b[key] ?? '')
      if (av !== bv) return desc ? bv.localeCompare(av) : av.localeCompare(bv)
    }
    return 0
  })
}

function canReadPack(pack: BaseRecord, auth: AuthInfo | null): boolean {
  if (pack.is_official || pack.is_public) return true
  if (auth?.role === 'superuser') return true
  if (auth && pack.owner && pack.owner === auth.id) return true
  return false
}

function canMutatePack(pack: BaseRecord, auth: AuthInfo | null): boolean {
  if (!auth) return false
  if (auth.role === 'superuser') return true
  return Boolean(!pack.is_official && pack.owner && pack.owner === auth.id)
}

function safeAudioExt(filename: string): string {
  const ext = path.extname(filename).toLowerCase()
  const allowed = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.webm', '.flac'])
  return allowed.has(ext) ? ext : '.mp3'
}

function audioMime(filename: string): string {
  const ext = path.extname(filename).toLowerCase()
  if (ext === '.mp3') return 'audio/mpeg'
  if (ext === '.wav') return 'audio/wav'
  if (ext === '.ogg') return 'audio/ogg'
  if (ext === '.m4a') return 'audio/mp4'
  if (ext === '.webm') return 'audio/webm'
  if (ext === '.flac') return 'audio/flac'
  return 'application/octet-stream'
}

function pruneOldSessions(s: StoreData) {
  // Keep latest 500 sessions so store.json stays compact over long deployments
  if (s.game_sessions.length > 500) {
    s.game_sessions.sort((a, b) => String(b.updated).localeCompare(String(a.updated)))
    s.game_sessions = s.game_sessions.slice(0, 500)
  }
}

export async function handleLocalPbRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  rawUrl?: string
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase()
  const fullUrl = new URL(rawUrl || req.url || '/', 'http://localhost')
  // Strip optional /pb prefix
  let pathname = fullUrl.pathname
  const pbIdx = pathname.indexOf('/pb/')
  if (pbIdx !== -1) pathname = pathname.slice(pbIdx + 3)
  else if (pathname === '/pb') pathname = '/'

  const auth = verifyToken(String(req.headers.authorization || ''))
  const s = getStore()

  try {
    // Health
    if (pathname === '/api/health') {
      return sendJson(res, 200, { code: 200, message: 'API is healthy.', data: { mode: 'embedded' } })
    }

    // First-run admin setup
    if (pathname === '/api/admin-setup/status' && method === 'GET') {
      return sendJson(res, 200, { needsSetup: s.superusers.length === 0, mode: 'embedded' })
    }
    if (pathname === '/api/admin-setup' && method === 'POST') {
      const body = await readJsonBody(req)
      const email = String(body?.email || '').trim().toLowerCase()
      const password = String(body?.password || '')
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        return sendError(res, 400, 'Sisesta korrektne e-posti aadress')
      }
      if (password.length < 10) {
        return sendError(res, 400, 'Parool peab olema vähemalt 10 märki')
      }
      if (s.superusers.length > 0) {
        return sendError(res, 403, 'Administraator on juba loodud')
      }
      const { hash, salt } = hashPassword(password)
      const ts = nowIso()
      s.superusers.push({
        id: genId(),
        collectionId: COLLECTION_IDS._superusers,
        collectionName: '_superusers',
        email,
        name: 'Admin',
        passwordHash: hash,
        passwordSalt: salt,
        created: ts,
        updated: ts,
      })
      persistStore(s)
      return sendJson(res, 200, { ok: true })
    }

    // Realtime SSE (PocketBase protocol)
    if (pathname === '/api/realtime' && method === 'GET') {
      const clientId = genId(20)
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      })
      res.write(`event:PB_CONNECT\ndata:${JSON.stringify({ clientId })}\n\n`)
      const heartbeat = setInterval(() => {
        try { res.write(': ping\n\n') } catch { /* ignore */ }
      }, 25000)
      sseClients.set(clientId, { id: clientId, res, topics: new Set(), heartbeat })
      req.on('close', () => {
        const c = sseClients.get(clientId)
        if (c) clearInterval(c.heartbeat)
        sseClients.delete(clientId)
      })
      return
    }
    if (pathname === '/api/realtime' && method === 'POST') {
      const body = await readJsonBody(req)
      const clientId = String(body?.clientId || '')
      const subs: string[] = Array.isArray(body?.subscriptions) ? body.subscriptions : []
      const client = sseClients.get(clientId)
      if (!client) return sendError(res, 404, 'Realtime client not found')
      client.topics = new Set(subs.map((t) => String(t).replace(/\?.*$/, '')))
      res.statusCode = 204
      res.end()
      return
    }

    // Server-authoritative Kinnistu Deal endpoints
    const dealMatch = pathname.match(/^\/api\/kinnistu-deal\/([^/]+)\/(tick|action|heartbeat)$/)
    if (dealMatch && method === 'POST') {
      const [, sessionId, action] = dealMatch
      const rec = s.game_sessions.find((r) => r.id === sessionId)
      if (!rec || rec.game_type !== 'kinnistu_deal' || (action !== 'heartbeat' && rec.status === 'finished')) {
        return sendError(res, 400, 'Vale või lõpetatud sessioon')
      }
      if (action === 'heartbeat') {
        rec.state = { ...(rec.state || {}), hostBeat: Date.now() }
        rec.updated = nowIso()
        persistStore(s)
        return sendJson(res, 200, { ok: true })
      }
      const rules = loadDealRules()
      if (!rules) return sendError(res, 500, 'Kinnistu Deal reeglimoodul puudub (käivita npm run build:rules)')
      if (action === 'tick') {
        const current = rec.state || {}
        const next = rules.tickTurnEnd(current, Date.now())
        const changed = next !== current
        if (changed) {
          next.hostBeat = Date.now()
          rec.state = next
          rec.updated = nowIso()
          persistStore(s)
          broadcastEvent('game_sessions', 'update', rec)
        }
        return sendJson(res, 200, { changed, state: changed ? next : null })
      }
      const body = await readJsonBody(req)
      if (!body || typeof body.token !== 'string' || typeof body.requestId !== 'string' || !body.requestId.length || body.requestId.length > 100 || !body.command) {
        return sendError(res, 400, 'Puudulik mängukäik')
      }
      const current = rec.state || {}
      let next: any
      try {
        next = rules.applyDealCommand(current, body.token, body.command, body.requestId)
      } catch (err: any) {
        return sendError(res, 400, String(err?.message || err))
      }
      if (next !== current) {
        rec.state = next
        rec.updated = nowIso()
        persistStore(s)
        broadcastEvent('game_sessions', 'update', rec)
      }
      return sendJson(res, 200, { state: next })
    }

    // Server-authoritative Uno Flex endpoints
    const unoMatch = pathname.match(/^\/api\/uno-flex\/([^/]+)\/(action|heartbeat)$/)
    if (unoMatch && method === 'POST') {
      const [, sessionId, action] = unoMatch
      const rec = s.game_sessions.find((r) => r.id === sessionId)
      if (!rec || rec.game_type !== 'uno_flex') {
        return sendError(res, 400, 'Vale mängutüüp või sessioon')
      }
      const body = await readJsonBody(req)
      if (action === 'heartbeat') {
        if (!body || body.token !== rec.state?.hostToken) {
          return sendError(res, 400, 'Vale mängujuhi link')
        }
        rec.state = { ...(rec.state || {}), hostBeat: Date.now() }
        rec.updated = nowIso()
        persistStore(s)
        return sendJson(res, 200, { ok: true })
      }
      if (rec.status === 'finished') return sendError(res, 400, 'Sessioon on lõpetatud')
      const rules = loadUnoRules()
      if (!rules) return sendError(res, 500, 'UNO Flex reeglimoodul puudub (käivita npm run build:rules)')
      if (!body || typeof body.token !== 'string' || typeof body.requestId !== 'string' || !body.requestId.length || body.requestId.length > 100 || !body.command) {
        return sendError(res, 400, 'Puudulik mängukäik')
      }
      const current = rec.state || {}
      let next: any
      try {
        next = rules.applyFlex(current, body.token, body.command, body.requestId)
      } catch (err: any) {
        return sendError(res, 400, String(err?.message || err))
      }
      if (next.revision !== current.revision) {
        rec.state = next
        rec.updated = nowIso()
        persistStore(s)
        broadcastEvent('game_sessions', 'update', rec)
      }
      return sendJson(res, 200, { ok: true, revision: next.revision })
    }

    // Serve uploaded sound files
    const fileMatch = pathname.match(/^\/api\/files\/game_sounds\/([^/]+)\/([^/]+)$/)
    if (fileMatch && method === 'GET') {
      const [, _recId, rawName] = fileMatch
      const safeName = path.basename(decodeURIComponent(rawName))
      const fullPath = path.join(SOUNDS_DIR, safeName)
      if (!fullPath.startsWith(SOUNDS_DIR) || !fs.existsSync(fullPath)) {
        return sendError(res, 404, 'Faili ei leitud')
      }
      res.statusCode = 200
      res.setHeader('Content-Type', audioMime(safeName))
      res.setHeader('Cache-Control', 'public, max-age=86400')
      fs.createReadStream(fullPath).pipe(res)
      return
    }

    // Auth endpoints (users, _superusers, superusers alias)
    const authMatch = pathname.match(/^\/api\/collections\/(users|_superusers|superusers)\/(auth-with-password|auth-refresh)$/)
    if (authMatch && method === 'POST') {
      const isSuper = authMatch[1] !== 'users'
      const op = authMatch[2]
      const list = isSuper ? s.superusers : s.users

      if (op === 'auth-refresh') {
        if (!auth || (isSuper ? auth.role !== 'superuser' : auth.role !== 'user')) {
          return sendError(res, 401, 'Sessioon ei kehti')
        }
        const token = signToken({ id: auth.id, role: auth.role, email: auth.email })
        return sendJson(res, 200, { token, record: stripSecrets(auth.record) })
      }

      const body = await readJsonBody(req)
      const identity = String(body?.identity || body?.email || '').trim().toLowerCase()
      const password = String(body?.password || '')
      if (isSuper && s.superusers.length === 0) {
        return sendError(res, 400, 'Administraatori kontot pole veel loodud', { needsSetup: true })
      }
      const rec = list.find((u) => u.email.toLowerCase() === identity)
      if (!rec || !verifyPassword(password, rec.passwordHash, rec.passwordSalt)) {
        return sendError(res, 400, 'Vale e-post või parool')
      }
      const token = signToken({ id: rec.id, role: isSuper ? 'superuser' : 'user', email: rec.email })
      return sendJson(res, 200, { token, record: stripSecrets(rec) })
    }

    // User registration
    if (pathname === '/api/collections/users/records' && method === 'POST') {
      const body = await readJsonBody(req)
      const email = String(body?.email || '').trim().toLowerCase()
      const password = String(body?.password || '')
      const passwordConfirm = String(body?.passwordConfirm ?? password)
      const name = String(body?.name || '').trim().slice(0, 80)
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        return sendError(res, 400, 'Vigane e-posti aadress', { email: { message: 'Sisesta korrektne e-post' } })
      }
      if (password.length < 8) {
        return sendError(res, 400, 'Parool liiga lühike', { password: { message: 'Vähemalt 8 tähemärki' } })
      }
      if (password !== passwordConfirm) {
        return sendError(res, 400, 'Paroolid ei kattu')
      }
      if (s.users.some((u) => u.email.toLowerCase() === email)) {
        return sendError(res, 400, 'See e-post on juba registreeritud')
      }
      const { hash, salt } = hashPassword(password)
      const ts = nowIso()
      const rec: AuthRecord = {
        id: genId(),
        collectionId: COLLECTION_IDS.users,
        collectionName: 'users',
        email,
        name: name || email.split('@')[0],
        passwordHash: hash,
        passwordSalt: salt,
        created: ts,
        updated: ts,
      }
      s.users.push(rec)
      persistStore(s)
      return sendJson(res, 200, stripSecrets(rec))
    }

    // Superuser password change
    const superUpdateMatch = pathname.match(/^\/api\/collections\/(?:_superusers|superusers)\/records\/([^/]+)$/)
    if (superUpdateMatch && method === 'PATCH') {
      const targetId = superUpdateMatch[1]
      if (!auth || auth.role !== 'superuser' || auth.id !== targetId) {
        return sendError(res, 403, 'Õigused puuduvad')
      }
      const body = await readJsonBody(req)
      const rec = s.superusers.find((u) => u.id === targetId)
      if (!rec) return sendError(res, 404, 'Kasutajat ei leitud')
      const oldPw = String(body?.oldPassword || '')
      const newPw = String(body?.password || '')
      if (!verifyPassword(oldPw, rec.passwordHash, rec.passwordSalt)) {
        return sendError(res, 400, 'Praegune parool on vale')
      }
      if (newPw.length < 10) {
        return sendError(res, 400, 'Uus parool peab olema vähemalt 10 märki')
      }
      const { hash, salt } = hashPassword(newPw)
      rec.passwordHash = hash
      rec.passwordSalt = salt
      rec.updated = nowIso()
      persistStore(s)
      return sendJson(res, 200, stripSecrets(rec))
    }

    // Collection CRUD: packs, game_sessions, game_sounds
    const colMatch = pathname.match(/^\/api\/collections\/(packs|game_sessions|game_sounds)\/records(?:\/([^/]+))?$/)
    if (colMatch) {
      const [, collection, recordId] = colMatch
      const list = s[collection as 'packs' | 'game_sessions' | 'game_sounds']

      if (method === 'GET' && !recordId) {
        let items = [...list]
        if (collection === 'packs') {
          items = items.filter((p) => canReadPack(p, auth))
        }
        const filter = fullUrl.searchParams.get('filter') || ''
        if (filter) items = applySimpleFilter(items, filter)
        const sort = fullUrl.searchParams.get('sort') || ''
        if (sort) items = applySort(items, sort)
        const page = Math.max(1, Number(fullUrl.searchParams.get('page') || 1))
        const perPage = Math.max(1, Math.min(500, Number(fullUrl.searchParams.get('perPage') || 30)))
        const totalItems = items.length
        const totalPages = Math.max(1, Math.ceil(totalItems / perPage))
        const start = (page - 1) * perPage
        const slice = items.slice(start, start + perPage)
        return sendJson(res, 200, { page, perPage, totalItems, totalPages, items: slice })
      }

      if (method === 'GET' && recordId) {
        const rec = list.find((r) => r.id === recordId)
        if (!rec) return sendError(res, 404, 'Kirjet ei leitud')
        if (collection === 'packs' && !canReadPack(rec, auth)) return sendError(res, 404, 'Kirjet ei leitud')
        return sendJson(res, 200, rec)
      }

      if (method === 'POST' && !recordId) {
        const ts = nowIso()
        if (collection === 'packs') {
          if (!auth) return sendError(res, 401, 'Logi sisse, et pakki luua')
          const body = await readJsonBody(req)
          const isSuper = auth.role === 'superuser'
          const rec: BaseRecord = {
            id: genId(),
            collectionId: COLLECTION_IDS.packs,
            collectionName: 'packs',
            name: String(body?.name || '').slice(0, 120),
            description: String(body?.description || '').slice(0, 500),
            game_type: String(body?.game_type || ''),
            data: body?.data ?? {},
            is_official: isSuper ? Boolean(body?.is_official) : false,
            is_public: isSuper ? Boolean(body?.is_public) : Boolean(body?.is_public),
            owner: isSuper ? String(body?.owner || '') : auth.id,
            created: ts,
            updated: ts,
          }
          if (!rec.name || !rec.game_type) return sendError(res, 400, 'Nimi ja mängutüüp on kohustuslikud')
          list.push(rec)
          persistStore(s)
          return sendJson(res, 200, rec)
        }

        if (collection === 'game_sessions') {
          const body = await readJsonBody(req)
          const rec: BaseRecord = {
            id: genId(),
            collectionId: COLLECTION_IDS.game_sessions,
            collectionName: 'game_sessions',
            code: String(body?.code || '').toUpperCase().slice(0, 16),
            game_type: String(body?.game_type || ''),
            pack: body?.pack ? String(body.pack) : '',
            host: body?.host ? String(body.host) : '',
            state: body?.state && typeof body.state === 'object' ? body.state : {},
            status: body?.status || 'playing',
            created: ts,
            updated: ts,
          }
          list.push(rec)
          pruneOldSessions(s)
          persistStore(s)
          broadcastEvent('game_sessions', 'create', rec)
          return sendJson(res, 200, rec)
        }

        if (collection === 'game_sounds') {
          if (!auth || auth.role !== 'superuser') return sendError(res, 403, 'Ainult administraatorile')
          const ct = String(req.headers['content-type'] || '')
          if (ct.includes('multipart/form-data')) {
            const raw = await readRawBody(req, MAX_UPLOAD_BYTES)
            const { fields, files } = parseMultipart(raw, ct)
            const key = String(fields.key || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
            const file = files.file
            if (!key || !file) return sendError(res, 400, 'Puudub võti või fail')
            const safeName = `${key}_${Date.now()}${safeAudioExt(file.filename)}`
            fs.writeFileSync(path.join(SOUNDS_DIR, safeName), file.data)
            const rec: BaseRecord = {
              id: genId(),
              collectionId: COLLECTION_IDS.game_sounds,
              collectionName: 'game_sounds',
              key,
              file: safeName,
              created: ts,
              updated: ts,
            }
            list.push(rec)
            persistStore(s)
            return sendJson(res, 200, rec)
          }
          return sendError(res, 400, 'Oodati multipart/form-data faili')
        }
      }

      if (method === 'PATCH' && recordId) {
        const idx = list.findIndex((r) => r.id === recordId)
        if (idx === -1) return sendError(res, 404, 'Kirjet ei leitud')
        const rec = list[idx]

        if (collection === 'packs') {
          if (!canMutatePack(rec, auth)) return sendError(res, 403, 'Õigused puuduvad')
          const body = await readJsonBody(req)
          const isSuper = auth!.role === 'superuser'
          if (body.name !== undefined) rec.name = String(body.name).slice(0, 120)
          if (body.description !== undefined) rec.description = String(body.description).slice(0, 500)
          if (body.game_type !== undefined) rec.game_type = String(body.game_type)
          if (body.data !== undefined) rec.data = body.data
          if (body.is_public !== undefined) rec.is_public = Boolean(body.is_public)
          if (isSuper && body.is_official !== undefined) rec.is_official = Boolean(body.is_official)
          rec.updated = nowIso()
          persistStore(s)
          return sendJson(res, 200, rec)
        }

        if (collection === 'game_sessions') {
          const body = await readJsonBody(req)
          if (
            (rec.game_type === 'uno_flex' || body?.game_type === 'uno_flex') &&
            (body?.state != null || (body?.game_type != null && body.game_type !== 'uno_flex')) &&
            auth?.role !== 'superuser'
          ) {
            return sendError(res, 400, 'Uno Flexi käigud tuleb saata mängu käiguteenusele')
          }
          if (body.state !== undefined && typeof body.state === 'object') rec.state = body.state
          if (body.status !== undefined) rec.status = String(body.status)
          rec.updated = nowIso()
          persistStore(s)
          broadcastEvent('game_sessions', 'update', rec)
          return sendJson(res, 200, rec)
        }

        if (collection === 'game_sounds') {
          if (!auth || auth.role !== 'superuser') return sendError(res, 403, 'Ainult administraatorile')
          const ct = String(req.headers['content-type'] || '')
          if (ct.includes('multipart/form-data')) {
            const raw = await readRawBody(req, MAX_UPLOAD_BYTES)
            const { fields, files } = parseMultipart(raw, ct)
            const key = String(fields.key || rec.key || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
            const file = files.file
            if (file) {
              const oldFile = rec.file ? path.join(SOUNDS_DIR, path.basename(rec.file)) : ''
              if (oldFile && oldFile.startsWith(SOUNDS_DIR) && fs.existsSync(oldFile)) {
                try { fs.unlinkSync(oldFile) } catch { /* ignore */ }
              }
              const safeName = `${key}_${Date.now()}${safeAudioExt(file.filename)}`
              fs.writeFileSync(path.join(SOUNDS_DIR, safeName), file.data)
              rec.file = safeName
            }
            rec.key = key
            rec.updated = nowIso()
            persistStore(s)
            return sendJson(res, 200, rec)
          }
          return sendError(res, 400, 'Oodati multipart/form-data faili')
        }
      }

      if (method === 'DELETE' && recordId) {
        const idx = list.findIndex((r) => r.id === recordId)
        if (idx === -1) return sendError(res, 404, 'Kirjet ei leitud')
        const rec = list[idx]

        if (collection === 'packs') {
          if (!canMutatePack(rec, auth)) return sendError(res, 403, 'Õigused puuduvad')
        } else if (collection === 'game_sounds') {
          if (!auth || auth.role !== 'superuser') return sendError(res, 403, 'Ainult administraatorile')
          const oldFile = rec.file ? path.join(SOUNDS_DIR, path.basename(rec.file)) : ''
          if (oldFile && oldFile.startsWith(SOUNDS_DIR) && fs.existsSync(oldFile)) {
            try { fs.unlinkSync(oldFile) } catch { /* ignore */ }
          }
        }
        list.splice(idx, 1)
        persistStore(s)
        if (collection === 'game_sessions') broadcastEvent('game_sessions', 'delete', rec)
        res.statusCode = 204
        res.end()
        return
      }
    }

    return sendError(res, 404, 'API tee ei eksisteeri')
  } catch (err: any) {
    if (err?.message === 'PAYLOAD_TOO_LARGE') {
      return sendError(res, 413, 'Fail on liiga suur (max 15 MB)')
    }
    console.error('[store] Error handling request:', pathname, err)
    return sendError(res, 500, 'Sisemine andmebaasi viga')
  }
}
