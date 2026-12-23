import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import type http from 'node:http'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const require = createRequire(import.meta.url)

const DATA_DIR = process.env.DATA_DIR || process.env.AI_SETTINGS_DIR || path.join(__dirname, 'data')
const DB_FILE = path.join(DATA_DIR, 'app.db')
const LEGACY_STORE_FILE = path.join(DATA_DIR, 'store.json')
const SOUNDS_DIR = path.join(DATA_DIR, 'sounds')
const SECRET_FILE = path.join(DATA_DIR, 'auth.secret')

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 days
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024 // 15 MB
const MAX_SESSIONS = 500

type AuthRecord = {
  id: string
  collectionId: string
  collectionName: 'users' | '_superusers'
  email: string
  name: string
  avatar: string
  password_hash: string
  password_salt: string
  created: string
  updated: string
}

type PublicAuthRecord = {
  id: string
  collectionId: string
  collectionName: 'users' | '_superusers'
  email: string
  name: string
  avatar: string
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
  record: PublicAuthRecord
}

const COLLECTION_IDS: Record<string, string> = {
  users: '_pb_users_auth_',
  _superusers: '_pb_superusers_auth_',
  packs: 'pbc_packs00001',
  game_sessions: 'pbc_sessions01',
  game_sounds: 'pbc_sounds0001',
}

const ALLOWED_SORT_FIELDS: Record<string, Set<string>> = {
  packs: new Set(['id', 'name', 'description', 'game_type', 'is_official', 'is_public', 'owner', 'created', 'updated']),
  game_sessions: new Set(['id', 'code', 'game_type', 'pack', 'host', 'status', 'created', 'updated']),
  game_sounds: new Set(['id', 'key', 'file', 'created', 'updated']),
}

const sseClients = new Map<string, SseClient>()
let cachedSecret: string | null = null
let dbInstance: DatabaseSync | null = null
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
  if (!hash || !salt) return false
  try {
    const derived = crypto.scryptSync(password, salt, 64)
    const stored = Buffer.from(hash, 'hex')
    if (derived.length !== stored.length) return false
    return crypto.timingSafeEqual(derived, stored)
  } catch {
    return false
  }
}

function safeJsonParse(raw: unknown, fallback: any = {}): any {
  if (typeof raw !== 'string' || !raw) return fallback
  try {
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

function toPublicAuth(rec: AuthRecord, collectionName: 'users' | '_superusers'): PublicAuthRecord {
  return {
    id: String(rec.id),
    collectionId: COLLECTION_IDS[collectionName],
    collectionName,
    email: String(rec.email),
    name: String(rec.name || ''),
    avatar: String(rec.avatar || ''),
    created: String(rec.created),
    updated: String(rec.updated),
  }
}

function rowToPack(row: any): BaseRecord {
  return {
    id: String(row.id),
    collectionId: COLLECTION_IDS.packs,
    collectionName: 'packs',
    name: String(row.name),
    description: String(row.description || ''),
    game_type: String(row.game_type),
    data: safeJsonParse(row.data, {}),
    is_official: Boolean(row.is_official),
    is_public: Boolean(row.is_public),
    owner: String(row.owner || ''),
    created: String(row.created),
    updated: String(row.updated),
  }
}

function rowToSession(row: any): BaseRecord {
  return {
    id: String(row.id),
    collectionId: COLLECTION_IDS.game_sessions,
    collectionName: 'game_sessions',
    code: String(row.code),
    game_type: String(row.game_type),
    pack: String(row.pack || ''),
    host: String(row.host || ''),
    state: safeJsonParse(row.state, {}),
    status: String(row.status || 'playing'),
    created: String(row.created),
    updated: String(row.updated),
  }
}

function rowToSound(row: any): BaseRecord {
  return {
    id: String(row.id),
    collectionId: COLLECTION_IDS.game_sounds,
    collectionName: 'game_sounds',
    key: String(row.key),
    file: String(row.file),
    created: String(row.created),
    updated: String(row.updated),
  }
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
        console.warn('[sqlite] Failed loading official packs bundle:', e)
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

function getMeta(db: DatabaseSync, key: string): string | null {
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value?: string } | undefined
  return row?.value ?? null
}

function setMeta(db: DatabaseSync, key: string, value: string) {
  db.prepare(
    'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value)
}

function runInTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (err) {
    try {
      db.exec('ROLLBACK')
    } catch {
      /* ignore rollback errors */
    }
    throw err
  }
}

function countTable(db: DatabaseSync, table: 'users' | 'superusers' | 'packs' | 'game_sessions' | 'game_sounds'): number {
  const row = db.prepare(`SELECT COUNT(*) AS cnt FROM ${table}`).get() as { cnt?: number } | undefined
  return Number(row?.cnt || 0)
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL DEFAULT '',
      avatar TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      created TEXT NOT NULL,
      updated TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS superusers (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL DEFAULT 'Admin',
      avatar TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      created TEXT NOT NULL,
      updated TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS packs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      game_type TEXT NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      is_official INTEGER NOT NULL DEFAULT 0,
      is_public INTEGER NOT NULL DEFAULT 0,
      owner TEXT NOT NULL DEFAULT '',
      created TEXT NOT NULL,
      updated TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_packs_game_type ON packs (game_type);
    CREATE INDEX IF NOT EXISTS idx_packs_owner ON packs (owner);
    CREATE INDEX IF NOT EXISTS idx_packs_visibility ON packs (is_official, is_public);

    CREATE TABLE IF NOT EXISTS game_sessions (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      game_type TEXT NOT NULL,
      pack TEXT NOT NULL DEFAULT '',
      host TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'playing',
      created TEXT NOT NULL,
      updated TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_code ON game_sessions (code);
    CREATE INDEX IF NOT EXISTS idx_sessions_game_type ON game_sessions (game_type);
    CREATE INDEX IF NOT EXISTS idx_sessions_updated ON game_sessions (updated DESC);

    CREATE TABLE IF NOT EXISTS game_sounds (
      id TEXT PRIMARY KEY,
      key TEXT NOT NULL,
      file TEXT NOT NULL,
      created TEXT NOT NULL,
      updated TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sounds_key ON game_sounds (key);
  `)
}

function migrateLegacyStoreJson(db: DatabaseSync) {
  if (getMeta(db, 'migrated_store_json') === '1') return
  if (!fs.existsSync(LEGACY_STORE_FILE)) {
    setMeta(db, 'migrated_store_json', '1')
    return
  }

  const hasExistingData =
    countTable(db, 'users') > 0 ||
    countTable(db, 'superusers') > 0 ||
    countTable(db, 'packs') > 0 ||
    countTable(db, 'game_sessions') > 0 ||
    countTable(db, 'game_sounds') > 0

  if (hasExistingData) {
    setMeta(db, 'migrated_store_json', '1')
    return
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(LEGACY_STORE_FILE, 'utf8'))
    const ts = nowIso()

    runInTransaction(db, () => {
      const insertUser = db.prepare(
        `INSERT OR IGNORE INTO users (id, email, name, avatar, password_hash, password_salt, created, updated)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      for (const u of Array.isArray(parsed?.users) ? parsed.users : []) {
        if (!u?.id || !u?.email) continue
        insertUser.run(
          String(u.id),
          String(u.email).trim().toLowerCase(),
          String(u.name || ''),
          String(u.avatar || ''),
          String(u.passwordHash || u.password_hash || ''),
          String(u.passwordSalt || u.password_salt || ''),
          String(u.created || ts),
          String(u.updated || ts)
        )
      }

      const insertSuper = db.prepare(
        `INSERT OR IGNORE INTO superusers (id, email, name, avatar, password_hash, password_salt, created, updated)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      for (const u of Array.isArray(parsed?.superusers) ? parsed.superusers : []) {
        if (!u?.id || !u?.email) continue
        insertSuper.run(
          String(u.id),
          String(u.email).trim().toLowerCase(),
          String(u.name || 'Admin'),
          String(u.avatar || ''),
          String(u.passwordHash || u.password_hash || ''),
          String(u.passwordSalt || u.password_salt || ''),
          String(u.created || ts),
          String(u.updated || ts)
        )
      }

      const insertPack = db.prepare(
        `INSERT OR IGNORE INTO packs (id, name, description, game_type, data, is_official, is_public, owner, created, updated)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      for (const p of Array.isArray(parsed?.packs) ? parsed.packs : []) {
        if (!p?.id || !p?.name || !p?.game_type) continue
        insertPack.run(
          String(p.id),
          String(p.name).slice(0, 120),
          String(p.description || '').slice(0, 500),
          String(p.game_type),
          JSON.stringify(p.data ?? {}),
          p.is_official ? 1 : 0,
          p.is_public ? 1 : 0,
          String(p.owner || ''),
          String(p.created || ts),
          String(p.updated || ts)
        )
      }

      const insertSession = db.prepare(
        `INSERT OR IGNORE INTO game_sessions (id, code, game_type, pack, host, state, status, created, updated)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      for (const s of Array.isArray(parsed?.game_sessions) ? parsed.game_sessions : []) {
        if (!s?.id || !s?.game_type) continue
        insertSession.run(
          String(s.id),
          String(s.code || '').toUpperCase().slice(0, 16),
          String(s.game_type),
          String(s.pack || ''),
          String(s.host || ''),
          JSON.stringify(s.state && typeof s.state === 'object' ? s.state : {}),
          String(s.status || 'playing'),
          String(s.created || ts),
          String(s.updated || ts)
        )
      }

      const insertSound = db.prepare(
        `INSERT OR IGNORE INTO game_sounds (id, key, file, created, updated)
         VALUES (?, ?, ?, ?, ?)`
      )
      for (const snd of Array.isArray(parsed?.game_sounds) ? parsed.game_sounds : []) {
        if (!snd?.id || !snd?.key || !snd?.file) continue
        insertSound.run(
          String(snd.id),
          String(snd.key),
          path.basename(String(snd.file)),
          String(snd.created || ts),
          String(snd.updated || ts)
        )
      }

      if (parsed?.seededOfficial || (Array.isArray(parsed?.packs) && parsed.packs.length > 0)) {
        setMeta(db, 'seeded_official', '1')
      }
      setMeta(db, 'migrated_store_json', '1')
    })

    console.log('[sqlite] Migrated existing data/store.json into data/app.db')
  } catch (err) {
    console.warn('[sqlite] Could not migrate store.json, continuing with fresh DB:', err)
    setMeta(db, 'migrated_store_json', '1')
  }
}

function seedDefaults(db: DatabaseSync) {
  // Optional env-configured initial superuser for automated Docker deployments
  const envEmail = String(process.env.ADMIN_EMAIL || process.env.PB_ADMIN_EMAIL || '').trim().toLowerCase()
  const envPassword = String(process.env.ADMIN_PASSWORD || process.env.PB_ADMIN_PASSWORD || '')
  if (countTable(db, 'superusers') === 0 && envEmail && envPassword.length >= 10) {
    const { hash, salt } = hashPassword(envPassword)
    const ts = nowIso()
    db.prepare(
      `INSERT OR IGNORE INTO superusers (id, email, name, avatar, password_hash, password_salt, created, updated)
       VALUES (?, ?, 'Admin', '', ?, ?, ?, ?)`
    ).run(genId(), envEmail, hash, salt, ts, ts)
  }

  // Auto-seed official packs once on first boot
  if (getMeta(db, 'seeded_official') !== '1' && countTable(db, 'packs') === 0) {
    const official = loadOfficialPacks()
    if (official.length > 0) {
      const ts = nowIso()
      runInTransaction(db, () => {
        const insertPack = db.prepare(
          `INSERT OR IGNORE INTO packs (id, name, description, game_type, data, is_official, is_public, owner, created, updated)
           VALUES (?, ?, ?, ?, ?, 1, 1, '', ?, ?)`
        )
        for (const p of official) {
          insertPack.run(
            genId(),
            String(p.name || 'Pack').slice(0, 120),
            String(p.description || '').slice(0, 500),
            String(p.game_type || ''),
            JSON.stringify(p.data ?? {}),
            ts,
            ts
          )
        }
        setMeta(db, 'seeded_official', '1')
      })
    }
  }
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance
  ensureDataDirs()
  const db = new DatabaseSync(DB_FILE)
  initSchema(db)
  migrateLegacyStoreJson(db)
  seedDefaults(db)
  dbInstance = db
  return db
}

export function getSqliteStatus() {
  const db = getDb()
  const checkRow = db.prepare('PRAGMA quick_check').get() as Record<string, any> | undefined
  const quickCheck = checkRow ? String(Object.values(checkRow)[0] || 'ok') : 'ok'
  let sizeBytes = 0
  try {
    sizeBytes = fs.statSync(DB_FILE).size
  } catch {
    sizeBytes = 0
  }
  return {
    mode: 'sqlite',
    engine: 'node:sqlite',
    file: path.basename(DB_FILE),
    quickCheck,
    sizeBytes,
    counts: {
      users: countTable(db, 'users'),
      superusers: countTable(db, 'superusers'),
      packs: countTable(db, 'packs'),
      game_sessions: countTable(db, 'game_sessions'),
      game_sounds: countTable(db, 'game_sounds'),
    },
  }
}

const JWT_HEADER_B64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' }), 'utf8').toString('base64url')

function signToken(payload: { id: string; role: 'user' | 'superuser'; email: string }): string {
  const collectionId = payload.role === 'superuser' ? COLLECTION_IDS._superusers : COLLECTION_IDS.users
  const nowSec = Math.floor(Date.now() / 1000)
  const expSec = nowSec + Math.floor(TOKEN_TTL_MS / 1000)
  const bodyB64 = Buffer.from(
    JSON.stringify({
      id: payload.id,
      role: payload.role,
      email: payload.email,
      collectionId,
      type: 'auth',
      iat: nowSec,
      exp: expSec,
    }),
    'utf8'
  ).toString('base64url')
  const signingInput = `${JWT_HEADER_B64}.${bodyB64}`
  const sig = crypto.createHmac('sha256', getSecret()).update(signingInput).digest('base64url')
  return `${signingInput}.${sig}`
}

function verifyToken(tokenRaw: string): AuthInfo | null {
  const token = tokenRaw.replace(/^Bearer\s+/i, '').trim()
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [headerB64, bodyB64, sig] = parts
  const signingInput = `${headerB64}.${bodyB64}`
  const expected = crypto.createHmac('sha256', getSecret()).update(signingInput).digest('base64url')
  const sigBuf = Buffer.from(sig)
  const expBuf = Buffer.from(expected)
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null
  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'))
    if (header?.alg !== 'HS256') return null
    const parsed = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf8'))
    const nowSec = Math.floor(Date.now() / 1000)
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= nowSec) return null
    const db = getDb()
    if (parsed.role === 'superuser') {
      const rec = db.prepare('SELECT * FROM superusers WHERE id = ?').get(String(parsed.id)) as AuthRecord | undefined
      if (!rec) return null
      return { role: 'superuser', id: rec.id, email: rec.email, record: toPublicAuth(rec, '_superusers') }
    }
    const rec = db.prepare('SELECT * FROM users WHERE id = ?').get(String(parsed.id)) as AuthRecord | undefined
    if (!rec) return null
    return { role: 'user', id: rec.id, email: rec.email, record: toPublicAuth(rec, 'users') }
  } catch {
    return null
  }
}

export function verifyLocalAuthToken(token: string): 'superuser' | 'user' | null {
  return verifyToken(token)?.role ?? null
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
    if ((req as any).readableEnded || (req as any)._body) return (req as any).body
  }
  const raw = await readRawBody(req, 10 * 1024 * 1024)
  if (!raw.length) return {}
  return JSON.parse(raw.toString('utf8'))
}

function parseMultipart(
  body: Buffer,
  contentType: string
): { fields: Record<string, string>; files: Record<string, { filename: string; contentType: string; data: Buffer }> } {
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
  const orGroups = f.split(/\s*\|\|\s*/)
  return items.filter((item) =>
    orGroups.some((group) => {
      const andParts = group.split(/\s*&&\s*/)
      return andParts.every((expr) => {
        const eqMatch = expr
          .trim()
          .match(/^([a-zA-Z0-9_]+)\s*(=|!=)\s*(?:"([^"]*)"|'([^']*)'|(true|false|\d+(?:\.\d+)?))$/)
        if (!eqMatch) return true
        const [, field, op, dq, sq, rawLit] = eqMatch
        const target =
          dq !== undefined
            ? dq
            : sq !== undefined
            ? sq
            : rawLit === 'true'
            ? true
            : rawLit === 'false'
            ? false
            : Number(rawLit)
        const val = item[field]
        if (op === '=') {
          return String(val ?? '') === String(target) || val === target
        }
        return String(val ?? '') !== String(target) && val !== target
      })
    })
  )
}

function buildOrderBySql(collection: string, sortStr: string): string {
  const allowed = ALLOWED_SORT_FIELDS[collection]
  if (!allowed || !sortStr.trim()) return ''
  const clauses: string[] = []
  for (const raw of sortStr.split(',')) {
    const f = raw.trim()
    if (!f) continue
    const desc = f.startsWith('-')
    const key = desc ? f.slice(1) : f
    if (!allowed.has(key)) continue
    clauses.push(`${key} ${desc ? 'DESC' : 'ASC'}`)
  }
  return clauses.length ? ` ORDER BY ${clauses.join(', ')}` : ''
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

function resolveSoundPath(rawName: string): string | null {
  const baseDir = path.resolve(SOUNDS_DIR)
  let decoded = rawName
  try {
    decoded = decodeURIComponent(rawName)
  } catch {
    return null
  }
  const safeName = path.basename(decoded)
  if (!safeName || safeName === '.' || safeName === '..') return null
  const fullPath = path.resolve(baseDir, safeName)
  if (!fullPath.startsWith(baseDir + path.sep)) return null
  return fullPath
}

function pruneOldSessions(db: DatabaseSync) {
  const cnt = countTable(db, 'game_sessions')
  if (cnt <= MAX_SESSIONS) return
  db.prepare(
    `DELETE FROM game_sessions
     WHERE id NOT IN (SELECT id FROM game_sessions ORDER BY updated DESC LIMIT ?)`
  ).run(MAX_SESSIONS)
}

function fetchCollectionRows(
  db: DatabaseSync,
  collection: 'packs' | 'game_sessions' | 'game_sounds',
  sortStr: string,
  auth: AuthInfo | null
): BaseRecord[] {
  const orderSql = buildOrderBySql(collection, sortStr)
  if (collection === 'packs') {
    if (auth?.role === 'superuser') {
      return db.prepare(`SELECT * FROM packs${orderSql}`).all().map(rowToPack)
    }
    if (auth) {
      return db
        .prepare(`SELECT * FROM packs WHERE is_official = 1 OR is_public = 1 OR owner = ?${orderSql}`)
        .all(auth.id)
        .map(rowToPack)
    }
    return db
      .prepare(`SELECT * FROM packs WHERE is_official = 1 OR is_public = 1${orderSql}`)
      .all()
      .map(rowToPack)
  }
  if (collection === 'game_sessions') {
    return db.prepare(`SELECT * FROM game_sessions${orderSql}`).all().map(rowToSession)
  }
  return db.prepare(`SELECT * FROM game_sounds${orderSql}`).all().map(rowToSound)
}

export async function handleLocalPbRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  rawUrl?: string
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase()
  const fullUrl = new URL(rawUrl || req.url || '/', 'http://localhost')
  let pathname = fullUrl.pathname
  const pbIdx = pathname.indexOf('/pb/')
  if (pbIdx !== -1) pathname = pathname.slice(pbIdx + 3)
  else if (pathname === '/pb') pathname = '/'

  const auth = verifyToken(String(req.headers.authorization || ''))
  const db = getDb()

  try {
    // Health & SQLite status
    if (pathname === '/api/health') {
      return sendJson(res, 200, { code: 200, message: 'API is healthy.', data: { mode: 'sqlite', engine: 'node:sqlite' } })
    }
    if (pathname === '/api/sqlite/status' && method === 'GET') {
      if (!auth || auth.role !== 'superuser') return sendError(res, 403, 'Ainult administraatorile')
      return sendJson(res, 200, getSqliteStatus())
    }

    // First-run admin setup (atomic transaction)
    if (pathname === '/api/admin-setup/status' && method === 'GET') {
      return sendJson(res, 200, { needsSetup: countTable(db, 'superusers') === 0, mode: 'sqlite' })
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
      const { hash, salt } = hashPassword(password)
      const ts = nowIso()
      const created = runInTransaction(db, () => {
        if (countTable(db, 'superusers') > 0) return false
        db.prepare(
          `INSERT INTO superusers (id, email, name, avatar, password_hash, password_salt, created, updated)
           VALUES (?, ?, 'Admin', '', ?, ?, ?, ?)`
        ).run(genId(), email, hash, salt, ts, ts)
        return true
      })
      if (!created) return sendError(res, 403, 'Administraator on juba loodud')
      return sendJson(res, 200, { ok: true })
    }

    // Realtime SSE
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
        try {
          res.write(': ping\n\n')
        } catch {
          /* ignore */
        }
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

    // Server-authoritative Kinnistu Deal endpoints (atomic SQLite transactions)
    const dealMatch = pathname.match(/^\/api\/kinnistu-deal\/([^/]+)\/(tick|action|heartbeat)$/)
    if (dealMatch && method === 'POST') {
      const [, sessionId, action] = dealMatch
      if (action === 'heartbeat') {
        const updated = runInTransaction(db, () => {
          const row = db.prepare('SELECT * FROM game_sessions WHERE id = ?').get(sessionId) as any
          if (!row || row.game_type !== 'kinnistu_deal') return false
          const state = { ...safeJsonParse(row.state, {}), hostBeat: Date.now() }
          db.prepare('UPDATE game_sessions SET state = ?, updated = ? WHERE id = ?').run(
            JSON.stringify(state),
            nowIso(),
            sessionId
          )
          return true
        })
        if (!updated) return sendError(res, 400, 'Vale või lõpetatud sessioon')
        return sendJson(res, 200, { ok: true })
      }
      const rules = loadDealRules()
      if (!rules) return sendError(res, 500, 'Kinnistu Deal reeglimoodul puudub (käivita npm run build:rules)')
      if (action === 'tick') {
        const outcome = runInTransaction(db, () => {
          const row = db.prepare('SELECT * FROM game_sessions WHERE id = ?').get(sessionId) as any
          if (!row || row.game_type !== 'kinnistu_deal' || row.status === 'finished') return { error: true as const }
          const rec = rowToSession(row)
          const current = rec.state || {}
          const next = rules.tickTurnEnd(current, Date.now())
          const changed = next !== current
          if (changed) {
            next.hostBeat = Date.now()
            rec.state = next
            rec.updated = nowIso()
            db.prepare('UPDATE game_sessions SET state = ?, updated = ? WHERE id = ?').run(
              JSON.stringify(next),
              rec.updated,
              sessionId
            )
          }
          return { error: false as const, changed, next: changed ? next : null, rec }
        })
        if (outcome.error) return sendError(res, 400, 'Vale või lõpetatud sessioon')
        if (outcome.changed) broadcastEvent('game_sessions', 'update', outcome.rec)
        return sendJson(res, 200, { changed: outcome.changed, state: outcome.next })
      }
      const body = await readJsonBody(req)
      if (
        !body ||
        typeof body.token !== 'string' ||
        typeof body.requestId !== 'string' ||
        !body.requestId.length ||
        body.requestId.length > 100 ||
        !body.command
      ) {
        return sendError(res, 400, 'Puudulik mängukäik')
      }
      let ruleError: string | null = null
      const outcome = runInTransaction(db, () => {
        const row = db.prepare('SELECT * FROM game_sessions WHERE id = ?').get(sessionId) as any
        if (!row || row.game_type !== 'kinnistu_deal' || row.status === 'finished') return { invalid: true as const }
        const rec = rowToSession(row)
        const current = rec.state || {}
        let next: any
        try {
          next = rules.applyDealCommand(current, body.token, body.command, body.requestId)
        } catch (err: any) {
          ruleError = String(err?.message || err)
          return { invalid: false as const, changed: false, rec, next: null }
        }
        const changed = next !== current
        if (changed) {
          rec.state = next
          rec.updated = nowIso()
          db.prepare('UPDATE game_sessions SET state = ?, updated = ? WHERE id = ?').run(
            JSON.stringify(next),
            rec.updated,
            sessionId
          )
        }
        return { invalid: false as const, changed, rec, next }
      })
      if (outcome.invalid) return sendError(res, 400, 'Vale või lõpetatud sessioon')
      if (ruleError) return sendError(res, 400, ruleError)
      if (outcome.changed) broadcastEvent('game_sessions', 'update', outcome.rec)
      return sendJson(res, 200, { state: outcome.next })
    }

    // Server-authoritative Uno Flex endpoints (atomic SQLite transactions)
    const unoMatch = pathname.match(/^\/api\/uno-flex\/([^/]+)\/(action|heartbeat)$/)
    if (unoMatch && method === 'POST') {
      const [, sessionId, action] = unoMatch
      const body = await readJsonBody(req)
      if (action === 'heartbeat') {
        const resBeat = runInTransaction(db, () => {
          const row = db.prepare('SELECT * FROM game_sessions WHERE id = ?').get(sessionId) as any
          if (!row || row.game_type !== 'uno_flex') return 'invalid' as const
          const state = safeJsonParse(row.state, {})
          if (!body || body.token !== state?.hostToken) return 'bad_token' as const
          state.hostBeat = Date.now()
          db.prepare('UPDATE game_sessions SET state = ?, updated = ? WHERE id = ?').run(
            JSON.stringify(state),
            nowIso(),
            sessionId
          )
          return 'ok' as const
        })
        if (resBeat === 'invalid') return sendError(res, 400, 'Vale mängutüüp või sessioon')
        if (resBeat === 'bad_token') return sendError(res, 400, 'Vale mängujuhi link')
        return sendJson(res, 200, { ok: true })
      }
      const rules = loadUnoRules()
      if (!rules) return sendError(res, 500, 'UNO Flex reeglimoodul puudub (käivita npm run build:rules)')
      if (
        !body ||
        typeof body.token !== 'string' ||
        typeof body.requestId !== 'string' ||
        !body.requestId.length ||
        body.requestId.length > 100 ||
        !body.command
      ) {
        return sendError(res, 400, 'Puudulik mängukäik')
      }
      let ruleError: string | null = null
      const outcome = runInTransaction(db, () => {
        const row = db.prepare('SELECT * FROM game_sessions WHERE id = ?').get(sessionId) as any
        if (!row || row.game_type !== 'uno_flex') return { status: 'invalid' as const }
        if (row.status === 'finished') return { status: 'finished' as const }
        const rec = rowToSession(row)
        const current = rec.state || {}
        let next: any
        try {
          next = rules.applyFlex(current, body.token, body.command, body.requestId)
        } catch (err: any) {
          ruleError = String(err?.message || err)
          return { status: 'err' as const }
        }
        const changed = next.revision !== current.revision
        if (changed) {
          rec.state = next
          rec.updated = nowIso()
          db.prepare('UPDATE game_sessions SET state = ?, updated = ? WHERE id = ?').run(
            JSON.stringify(next),
            rec.updated,
            sessionId
          )
        }
        return { status: 'ok' as const, changed, rec, revision: next.revision }
      })
      if (outcome.status === 'invalid') return sendError(res, 400, 'Vale mängutüüp või sessioon')
      if (outcome.status === 'finished') return sendError(res, 400, 'Sessioon on lõpetatud')
      if (ruleError) return sendError(res, 400, ruleError)
      if (outcome.status === 'ok' && outcome.changed) broadcastEvent('game_sessions', 'update', outcome.rec)
      return sendJson(res, 200, { ok: true, revision: outcome.status === 'ok' ? outcome.revision : undefined })
    }

    // Serve uploaded sound files (strict path confinement)
    const fileMatch = pathname.match(/^\/api\/files\/game_sounds\/([^/]+)\/([^/]+)$/)
    if (fileMatch && method === 'GET') {
      const fullPath = resolveSoundPath(fileMatch[2])
      if (!fullPath || !fs.existsSync(fullPath)) {
        return sendError(res, 404, 'Faili ei leitud')
      }
      res.statusCode = 200
      res.setHeader('Content-Type', audioMime(fullPath))
      res.setHeader('Cache-Control', 'public, max-age=86400')
      fs.createReadStream(fullPath).pipe(res)
      return
    }

    // Auth endpoints (users, _superusers, superusers alias)
    const authMatch = pathname.match(/^\/api\/collections\/(users|_superusers|superusers)\/(auth-with-password|auth-refresh)$/)
    if (authMatch && method === 'POST') {
      const isSuper = authMatch[1] !== 'users'
      const table = isSuper ? 'superusers' : 'users'
      const colName: 'users' | '_superusers' = isSuper ? '_superusers' : 'users'
      const op = authMatch[2]

      if (op === 'auth-refresh') {
        if (!auth || (isSuper ? auth.role !== 'superuser' : auth.role !== 'user')) {
          return sendError(res, 401, 'Sessioon ei kehti')
        }
        const token = signToken({ id: auth.id, role: auth.role, email: auth.email })
        return sendJson(res, 200, { token, record: auth.record })
      }

      const body = await readJsonBody(req)
      const identity = String(body?.identity || body?.email || '').trim().toLowerCase()
      const password = String(body?.password || '')
      if (isSuper && countTable(db, 'superusers') === 0) {
        return sendError(res, 400, 'Administraatori kontot pole veel loodud', { needsSetup: true })
      }
      const rec = db.prepare(`SELECT * FROM ${table} WHERE email = ?`).get(identity) as AuthRecord | undefined
      if (!rec || !verifyPassword(password, rec.password_hash, rec.password_salt)) {
        return sendError(res, 400, 'Vale e-post või parool')
      }
      const token = signToken({ id: rec.id, role: isSuper ? 'superuser' : 'user', email: rec.email })
      return sendJson(res, 200, { token, record: toPublicAuth(rec, colName) })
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
      const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email)
      if (exists) {
        return sendError(res, 400, 'See e-post on juba registreeritud')
      }
      const { hash, salt } = hashPassword(password)
      const ts = nowIso()
      const id = genId()
      const finalName = name || email.split('@')[0]
      db.prepare(
        `INSERT INTO users (id, email, name, avatar, password_hash, password_salt, created, updated)
         VALUES (?, ?, ?, '', ?, ?, ?, ?)`
      ).run(id, email, finalName, hash, salt, ts, ts)
      return sendJson(res, 200, {
        id,
        collectionId: COLLECTION_IDS.users,
        collectionName: 'users',
        email,
        name: finalName,
        avatar: '',
        created: ts,
        updated: ts,
      })
    }

    // Superuser password change
    const superUpdateMatch = pathname.match(/^\/api\/collections\/(?:_superusers|superusers)\/records\/([^/]+)$/)
    if (superUpdateMatch && method === 'PATCH') {
      const targetId = superUpdateMatch[1]
      if (!auth || auth.role !== 'superuser' || auth.id !== targetId) {
        return sendError(res, 403, 'Õigused puuduvad')
      }
      const body = await readJsonBody(req)
      const rec = db.prepare('SELECT * FROM superusers WHERE id = ?').get(targetId) as AuthRecord | undefined
      if (!rec) return sendError(res, 404, 'Kasutajat ei leitud')
      const oldPw = String(body?.oldPassword || '')
      const newPw = String(body?.password || '')
      if (!verifyPassword(oldPw, rec.password_hash, rec.password_salt)) {
        return sendError(res, 400, 'Praegune parool on vale')
      }
      if (newPw.length < 10) {
        return sendError(res, 400, 'Uus parool peab olema vähemalt 10 märki')
      }
      const { hash, salt } = hashPassword(newPw)
      const ts = nowIso()
      db.prepare('UPDATE superusers SET password_hash = ?, password_salt = ?, updated = ? WHERE id = ?').run(
        hash,
        salt,
        ts,
        targetId
      )
      return sendJson(res, 200, toPublicAuth({ ...rec, updated: ts }, '_superusers'))
    }

    // Collection CRUD: packs, game_sessions, game_sounds
    const colMatch = pathname.match(/^\/api\/collections\/(packs|game_sessions|game_sounds)\/records(?:\/([^/]+))?$/)
    if (colMatch) {
      const [, collectionRaw, recordId] = colMatch
      const collection = collectionRaw as 'packs' | 'game_sessions' | 'game_sounds'

      if (method === 'GET' && !recordId) {
        const sort = fullUrl.searchParams.get('sort') || ''
        let items = fetchCollectionRows(db, collection, sort, auth)
        const filter = fullUrl.searchParams.get('filter') || ''
        if (filter) items = applySimpleFilter(items, filter)
        const page = Math.max(1, Number(fullUrl.searchParams.get('page') || 1))
        const perPage = Math.max(1, Math.min(500, Number(fullUrl.searchParams.get('perPage') || 30)))
        const totalItems = items.length
        const totalPages = Math.max(1, Math.ceil(totalItems / perPage))
        const start = (page - 1) * perPage
        return sendJson(res, 200, { page, perPage, totalItems, totalPages, items: items.slice(start, start + perPage) })
      }

      if (method === 'GET' && recordId) {
        const row = db.prepare(`SELECT * FROM ${collection} WHERE id = ?`).get(recordId) as any
        if (!row) return sendError(res, 404, 'Kirjet ei leitud')
        const rec = collection === 'packs' ? rowToPack(row) : collection === 'game_sessions' ? rowToSession(row) : rowToSound(row)
        if (collection === 'packs' && !canReadPack(rec, auth)) return sendError(res, 404, 'Kirjet ei leitud')
        return sendJson(res, 200, rec)
      }

      if (method === 'POST' && !recordId) {
        const ts = nowIso()
        if (collection === 'packs') {
          if (!auth) return sendError(res, 401, 'Logi sisse, et pakki luua')
          const body = await readJsonBody(req)
          const isSuper = auth.role === 'superuser'
          const name = String(body?.name || '').slice(0, 120)
          const description = String(body?.description || '').slice(0, 500)
          const gameType = String(body?.game_type || '')
          if (!name || !gameType) return sendError(res, 400, 'Nimi ja mängutüüp on kohustuslikud')
          const isOfficial = isSuper ? Boolean(body?.is_official) : false
          const isPublic = Boolean(body?.is_public)
          const owner = isSuper ? String(body?.owner || '') : auth.id
          const id = genId()
          const dataObj = body?.data ?? {}
          db.prepare(
            `INSERT INTO packs (id, name, description, game_type, data, is_official, is_public, owner, created, updated)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(id, name, description, gameType, JSON.stringify(dataObj), isOfficial ? 1 : 0, isPublic ? 1 : 0, owner, ts, ts)
          return sendJson(res, 200, {
            id,
            collectionId: COLLECTION_IDS.packs,
            collectionName: 'packs',
            name,
            description,
            game_type: gameType,
            data: dataObj,
            is_official: isOfficial,
            is_public: isPublic,
            owner,
            created: ts,
            updated: ts,
          })
        }

        if (collection === 'game_sessions') {
          const body = await readJsonBody(req)
          const id = genId()
          const code = String(body?.code || '').toUpperCase().slice(0, 16)
          const gameType = String(body?.game_type || '')
          const pack = body?.pack ? String(body.pack) : ''
          const host = body?.host ? String(body.host) : ''
          const stateObj = body?.state && typeof body.state === 'object' ? body.state : {}
          const status = String(body?.status || 'playing')
          runInTransaction(db, () => {
            db.prepare(
              `INSERT INTO game_sessions (id, code, game_type, pack, host, state, status, created, updated)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).run(id, code, gameType, pack, host, JSON.stringify(stateObj), status, ts, ts)
            pruneOldSessions(db)
          })
          const rec: BaseRecord = {
            id,
            collectionId: COLLECTION_IDS.game_sessions,
            collectionName: 'game_sessions',
            code,
            game_type: gameType,
            pack,
            host,
            state: stateObj,
            status,
            created: ts,
            updated: ts,
          }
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
            const dest = resolveSoundPath(safeName)
            if (!dest) return sendError(res, 400, 'Vigane failinimi')
            fs.writeFileSync(dest, file.data)
            const id = genId()
            db.prepare(
              `INSERT INTO game_sounds (id, key, file, created, updated) VALUES (?, ?, ?, ?, ?)`
            ).run(id, key, safeName, ts, ts)
            return sendJson(res, 200, {
              id,
              collectionId: COLLECTION_IDS.game_sounds,
              collectionName: 'game_sounds',
              key,
              file: safeName,
              created: ts,
              updated: ts,
            })
          }
          return sendError(res, 400, 'Oodati multipart/form-data faili')
        }
      }

      if (method === 'PATCH' && recordId) {
        const existingRow = db.prepare(`SELECT * FROM ${collection} WHERE id = ?`).get(recordId) as any
        if (!existingRow) return sendError(res, 404, 'Kirjet ei leitud')

        if (collection === 'packs') {
          const rec = rowToPack(existingRow)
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
          db.prepare(
            `UPDATE packs SET name = ?, description = ?, game_type = ?, data = ?, is_official = ?, is_public = ?, updated = ? WHERE id = ?`
          ).run(
            rec.name,
            rec.description,
            rec.game_type,
            JSON.stringify(rec.data ?? {}),
            rec.is_official ? 1 : 0,
            rec.is_public ? 1 : 0,
            rec.updated,
            recordId
          )
          return sendJson(res, 200, rec)
        }

        if (collection === 'game_sessions') {
          const body = await readJsonBody(req)
          let blockedUno = false
          const rec = runInTransaction(db, () => {
            const row = db.prepare('SELECT * FROM game_sessions WHERE id = ?').get(recordId) as any
            if (!row) return null
            const cur = rowToSession(row)
            if (
              (cur.game_type === 'uno_flex' || body?.game_type === 'uno_flex') &&
              (body?.state != null || (body?.game_type != null && body.game_type !== 'uno_flex')) &&
              auth?.role !== 'superuser'
            ) {
              blockedUno = true
              return null
            }
            if (body.state !== undefined && typeof body.state === 'object') cur.state = body.state
            if (body.status !== undefined) cur.status = String(body.status)
            cur.updated = nowIso()
            db.prepare('UPDATE game_sessions SET state = ?, status = ?, updated = ? WHERE id = ?').run(
              JSON.stringify(cur.state ?? {}),
              cur.status,
              cur.updated,
              recordId
            )
            return cur
          })
          if (blockedUno) return sendError(res, 400, 'Uno Flexi käigud tuleb saata mängu käiguteenusele')
          if (!rec) return sendError(res, 404, 'Kirjet ei leitud')
          broadcastEvent('game_sessions', 'update', rec)
          return sendJson(res, 200, rec)
        }

        if (collection === 'game_sounds') {
          if (!auth || auth.role !== 'superuser') return sendError(res, 403, 'Ainult administraatorile')
          const rec = rowToSound(existingRow)
          const ct = String(req.headers['content-type'] || '')
          if (ct.includes('multipart/form-data')) {
            const raw = await readRawBody(req, MAX_UPLOAD_BYTES)
            const { fields, files } = parseMultipart(raw, ct)
            const key = String(fields.key || rec.key || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
            const file = files.file
            if (file) {
              const oldPath = rec.file ? resolveSoundPath(rec.file) : null
              if (oldPath && fs.existsSync(oldPath)) {
                try { fs.unlinkSync(oldPath) } catch { /* ignore */ }
              }
              const safeName = `${key}_${Date.now()}${safeAudioExt(file.filename)}`
              const dest = resolveSoundPath(safeName)
              if (!dest) return sendError(res, 400, 'Vigane failinimi')
              fs.writeFileSync(dest, file.data)
              rec.file = safeName
            }
            rec.key = key
            rec.updated = nowIso()
            db.prepare('UPDATE game_sounds SET key = ?, file = ?, updated = ? WHERE id = ?').run(
              rec.key,
              rec.file,
              rec.updated,
              recordId
            )
            return sendJson(res, 200, rec)
          }
          return sendError(res, 400, 'Oodati multipart/form-data faili')
        }
      }

      if (method === 'DELETE' && recordId) {
        const existingRow = db.prepare(`SELECT * FROM ${collection} WHERE id = ?`).get(recordId) as any
        if (!existingRow) return sendError(res, 404, 'Kirjet ei leitud')
        const rec = collection === 'packs' ? rowToPack(existingRow) : collection === 'game_sessions' ? rowToSession(existingRow) : rowToSound(existingRow)

        if (collection === 'packs') {
          if (!canMutatePack(rec, auth)) return sendError(res, 403, 'Õigused puuduvad')
        } else if (collection === 'game_sounds') {
          if (!auth || auth.role !== 'superuser') return sendError(res, 403, 'Ainult administraatorile')
          const oldPath = rec.file ? resolveSoundPath(rec.file) : null
          if (oldPath && fs.existsSync(oldPath)) {
            try { fs.unlinkSync(oldPath) } catch { /* ignore */ }
          }
        }
        db.prepare(`DELETE FROM ${collection} WHERE id = ?`).run(recordId)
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
    console.error('[sqlite] Error handling request:', pathname, err)
    return sendError(res, 500, 'Sisemine andmebaasi viga')
  }
}
