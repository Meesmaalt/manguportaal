import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { pb, formatPbError, type Pack, ensurePbUrl } from '@/lib/pocketbase'
import { OFFICIAL_PACKS } from '@/data/official-packs'
import AdminSounds from '@/components/AdminSounds'
import AdminAiSettingsCard from '@/components/AdminAiSettingsCard'
import AdminGameSettings from '@/components/AdminGameSettings'
import { backupUserAuth, restoreUserAuth } from '@/lib/adminAuth'
import {
  ChangePasswordCard,
  FirstSetupForm,
  LEGACY_DEFAULT_PASSWORD,
  checkAdminSetupStatus,
  fetchNeedsSetup,
  type AdminSetupStatus,
} from '@/components/AdminPasswordCards'
import { hideTemplate, isTemplateHidden, clearHiddenTemplates, unhideTemplate } from '@/lib/hiddenTemplates'
import { useI18n } from '@/i18n/I18nContext'
import type { TranslationKey } from '@/i18n/translations'
import { type GameType } from '@/lib/types'
import {
  Shield,
  LogOut,
  Trash2,
  Star,
  Eye,
  EyeOff,
  RefreshCw,
  ExternalLink,
  Upload,
  Search,
  ChevronDown,
  ChevronUp,
  Layers,
  Sparkles,
  Volume2,
  Sliders,
  Database,
  CheckCircle2,
  AlertTriangle,
  FolderPlus,
  Server,
  ArrowLeft,
  X,
} from 'lucide-react'

const GAME_TYPES: GameType[] = [
  'kuldvillak',
  'roosidesoda',
  'sonaseletus',
  'ma_ei_ole_kunagi',
  'viimane_pusti',
  'tode_voi_tegu',
  'kinnistu_deal',
  'uno_flex',
  'blitz',
]

type AdminTab = 'packs' | 'settings' | 'ai' | 'sounds' | 'system'

/**
 * Site admin via PocketBase superuser (same as /_/ dashboard).
 * Superuser bypasses collection API rules — can create/update/delete official packs.
 */
export default function Admin() {
  const { t } = useI18n()
  const [activeTab, setActiveTab] = useState<AdminTab>('packs')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [asAdmin, setAsAdmin] = useState(false)
  const [needsSetup, setNeedsSetup] = useState(false)
  const [setupStatus, setSetupStatus] = useState<AdminSetupStatus | null>(null)
  const [weakPassword, setWeakPassword] = useState(false)
  const [loading, setLoading] = useState(true)
  const [packs, setPacks] = useState<Pack[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [gameFilter, setGameFilter] = useState<GameType | 'all'>('all')
  const [msg, setMsg] = useState('')
  const [showTemplates, setShowTemplates] = useState(false)
  const [searchQ, setSearchQ] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  function isSuperuserAuth() {
    if (!pb.authStore.isValid || !pb.authStore.token) return false
    const rec: any = pb.authStore.record || pb.authStore.model
    if (!rec) return false
    const col = String(rec.collectionName || rec.collectionId || '')
    return (
      col.includes('superuser') ||
      col === '_superusers' ||
      Boolean((rec as any).email && !col.includes('users'))
    )
  }

  useEffect(() => {
    let cancelled = false
    ensurePbUrl()
    const valid = isSuperuserAuth()
    setAsAdmin(valid)
    if (valid) {
      setLoading(false)
      return
    }
    checkAdminSetupStatus()
      .then((st) => {
        if (!cancelled) {
          setSetupStatus(st)
          setNeedsSetup(st.needsSetup)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (asAdmin) loadPacks()
  }, [asAdmin])

  async function login(e?: React.FormEvent, creds?: { email: string; password: string }) {
    e?.preventDefault()
    const em = (creds?.email ?? email).trim()
    const pw = creds?.password ?? password
    setError('')
    setBusy('login')
    ensurePbUrl()
    try {
      backupUserAuth()
      try {
        await pb.collection('_superusers').authWithPassword(em, pw)
      } catch (firstErr: any) {
        if (firstErr?.data?.data?.needsSetup || firstErr?.response?.data?.needsSetup) {
          throw firstErr
        }
        await pb.collection('superusers').authWithPassword(em, pw)
      }
      if (pw === LEGACY_DEFAULT_PASSWORD) {
        setWeakPassword(true)
        setActiveTab('system')
      }
      setNeedsSetup(false)
      setAsAdmin(true)
    } catch (err: any) {
      const flaggedSetup =
        Boolean(err?.data?.data?.needsSetup || err?.response?.data?.needsSetup) ||
        String(err?.message || '').includes('pole veel loodud')
      if (flaggedSetup || (await fetchNeedsSetup())) {
        setNeedsSetup(true)
        setError('')
        setAsAdmin(false)
        return
      }
      const status = err?.status
      if (status === 400 || status === 401) {
        setError('Vale e-post või parool. Kasuta administraatori kontot.')
      } else {
        setError(formatPbError(err, { adminContext: true }))
      }
      setAsAdmin(false)
    } finally {
      setBusy(null)
    }
  }

  function logout() {
    restoreUserAuth()
    setAsAdmin(false)
    setPacks([])
    setMsg('')
    setError('')
  }

  function ensureStillAdmin(): boolean {
    if (isSuperuserAuth()) return true
    setAsAdmin(false)
    setError(t('adminSessionLost'))
    return false
  }

  async function loadPacks() {
    if (!ensureStillAdmin()) return
    setBusy('list')
    setError('')
    try {
      ensurePbUrl()
      const list = await pb.collection('packs').getFullList<Pack>({ requestKey: null })
      setPacks(list)
    } catch (err: any) {
      const status = (err as any)?.status
      if (status === 401 || status === 403) {
        setAsAdmin(false)
        setError(t('adminSessionLost'))
      } else {
        setError(formatPbError(err))
      }
    } finally {
      setBusy(null)
    }
  }

  async function patchPack(id: string, data: Record<string, unknown>) {
    if (!ensureStillAdmin()) return
    setBusy(id)
    setError('')
    setMsg('')
    try {
      await pb.collection('packs').update(id, data)
      setMsg(t('adminSaved'))
      await loadPacks()
    } catch (err: any) {
      const status = (err as any)?.status
      if (status === 401 || status === 403) {
        setAsAdmin(false)
        setError(t('adminSessionLost'))
      } else {
        setError(
          formatPbError(err) +
            ' — Superuserina peaks uuendus töötama. Kui ebaõnnestub, ava PB Admin → packs → API rules või proovi enne eemaldada „ametlik“ märge.'
        )
      }
    } finally {
      setBusy(null)
    }
  }

  async function executeRemovePack(id: string, name: string, wasOfficial: boolean) {
    if (!ensureStillAdmin()) return
    setConfirmDeleteId(null)
    setBusy(id)
    setError('')
    setMsg('')
    try {
      if (wasOfficial) {
        try {
          await pb.collection('packs').update(id, { is_official: false })
        } catch {}
      }
      await pb.collection('packs').delete(id)
      const pack = packs.find((x) => x.id === id)
      if (pack) hideTemplate(pack.game_type, pack.name)
      setMsg(`${t('deletePack')}: ${name}`)
      setPacks((prev) => prev.filter((p) => p.id !== id))
      await loadPacks()
    } catch (err: any) {
      const status = (err as any)?.status
      if (status === 401 || status === 403) {
        setAsAdmin(false)
        setError(t('adminSessionLost'))
      } else {
        setError(
          formatPbError(err) +
            ' — Ametliku seti kustutamiseks: eemalda enne „Ametlik“ või muuda PB-s deleteRule.'
        )
      }
    } finally {
      setBusy(null)
    }
  }

  async function upsertTemplate(tpl: (typeof OFFICIAL_PACKS)[number]) {
    const payload = {
      name: tpl.name,
      description: tpl.description || '',
      game_type: tpl.game_type,
      data: tpl.data,
      is_official: true,
      is_public: true,
    }
    const existing = packs.find(
      (p) => p.name === tpl.name && p.game_type === tpl.game_type
    )
    if (existing) {
      await pb.collection('packs').update(existing.id, payload)
      return 'updated' as const
    }
    await pb.collection('packs').create(payload)
    return 'created' as const
  }

  async function seedTemplate(tpl: (typeof OFFICIAL_PACKS)[number]) {
    if (!ensureStillAdmin()) return
    setBusy('seed-' + tpl.name)
    setError('')
    setMsg('')
    try {
      unhideTemplate(tpl.game_type, tpl.name)
      const action = await upsertTemplate(tpl)
      setMsg(action === 'updated' ? `${tpl.name} uuendatud.` : `${tpl.name} lisatud andmebaasi.`)
      await loadPacks()
    } catch (err: any) {
      const status = (err as any)?.status
      if (status === 401 || status === 403) {
        setAsAdmin(false)
        setError(t('adminSessionLost'))
      } else {
        setError(
          formatPbError(err, { adminContext: true }) +
            ` — ${t('adminSeedFailHint')}`
        )
      }
    } finally {
      setBusy(null)
    }
  }

  async function seedAllMissing() {
    if (!ensureStillAdmin()) return
    setBusy('seed-all')
    setError('')
    setMsg('')
    let created = 0
    try {
      for (const tpl of OFFICIAL_PACKS) {
        if (gameFilter !== 'all' && tpl.game_type !== gameFilter) continue
        const exists = packs.some(
          (p) => p.name === tpl.name && p.game_type === tpl.game_type
        )
        if (exists) continue
        await upsertTemplate(tpl)
        created++
      }
      setMsg(`${created} komplekti lisatud andmebaasi.`)
      await loadPacks()
    } catch (err: any) {
      const status = (err as any)?.status
      if (status === 401 || status === 403) {
        setAsAdmin(false)
        setError(t('adminSessionLost'))
      } else {
        setError(formatPbError(err, { adminContext: true }) + ` — ${t('adminSeedFailHint')}`)
      }
    } finally {
      setBusy(null)
    }
  }

  async function syncDatabaseSchema() {
    if (!ensureStillAdmin()) return
    setBusy('sync-schema')
    setError('')
    setMsg('')
    try {
      const requiredGameTypes = [
        'kuldvillak',
        'roosidesoda',
        'sonaseletus',
        'ma_ei_ole_kunagi',
        'viimane_pusti',
        'tode_voi_tegu',
        'kinnistu_deal',
        'uno_flex',
        'blitz',
        'miljonar',
      ]

      const updatedCols: string[] = []

      for (const colName of ['packs', 'game_sessions']) {
        try {
          const col: any = await pb.collections.getOne(colName)
          let modified = false

          if (Array.isArray(col.fields)) {
            const field = col.fields.find((f: any) => f.name === 'game_type')
            if (field) {
              const current: string[] = Array.isArray(field.values) ? field.values : []
              const missing = requiredGameTypes.filter((g) => !current.includes(g))
              if (missing.length > 0) {
                field.values = Array.from(new Set([...current, ...requiredGameTypes]))
                modified = true
              }
            }
          }

          if (Array.isArray(col.schema)) {
            const field = col.schema.find((f: any) => f.name === 'game_type')
            if (field) {
              const current: string[] = (field.options && field.options.values) || field.values || []
              const missing = requiredGameTypes.filter((g) => !current.includes(g))
              if (missing.length > 0) {
                const next = Array.from(new Set([...current, ...requiredGameTypes]))
                if (field.options) field.options.values = next
                field.values = next
                modified = true
              }
            }
          }

          if (modified) {
            await pb.collections.update(col.id, col)
            updatedCols.push(colName)
          }
        } catch (err: any) {
          console.warn(`[syncSchema] ${colName}:`, err)
        }
      }

      const schemaMsg =
        updatedCols.length > 0
          ? `Andmebaasi skeem uuendatud (${updatedCols.join(', ')}).`
          : 'Andmebaasi skeem on ajakohane.'
      const hookRoutes: Array<[string, string]> = [
        ['Kinnistu Deal', 'kinnistu-deal'],
        ['UNO Flex', 'uno-flex'],
      ]
      const missing: string[] = []
      for (const [label, route] of hookRoutes) {
        try {
          const res = await fetch(`${String(pb.baseUrl).replace(/\/$/, '')}/api/${route}/probe/action`, { method: 'GET' })
          if (res.status === 404) missing.push(label)
        } catch {
          /* võrguviga ei tähenda puuduvat marsruuti */
        }
      }
      if (missing.length) {
        setError(
          `${schemaMsg}\nServeriosa puudub: ${missing.join(', ')}. PocketBase'i konteiner ei näe pb_hooks kausta. ` +
            'Käivita serveris: docker compose up -d --force-recreate pocketbase (kaust ./pb/pb_hooks peab olema konteineris /pb_hooks ja käivitus --hooksDir=/pb_hooks).'
        )
        setMsg('')
      } else {
        setMsg(`${schemaMsg} Mängude serveriosa töötab.`)
      }
    } catch (err: any) {
      setError('Skeemi uuendamine ebaõnnestus: ' + (err.message || String(err)))
    } finally {
      setBusy(null)
    }
  }

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const g of GAME_TYPES) c[g] = 0
    for (const p of packs) {
      c[p.game_type] = (c[p.game_type] || 0) + 1
    }
    return c
  }, [packs])

  const stats = useMemo(() => {
    const total = packs.length
    const official = packs.filter((p) => p.is_official).length
    const pub = packs.filter((p) => p.is_public).length
    return { total, official, pub }
  }, [packs])

  const filtered = useMemo(() => {
    let list = packs
    if (gameFilter !== 'all') list = list.filter((p) => p.game_type === gameFilter)
    const q = searchQ.trim().toLowerCase()
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          p.game_type.toLowerCase().includes(q)
      )
    }
    return list
  }, [packs, gameFilter, searchQ])

  const missingTemplates = useMemo(() => {
    return OFFICIAL_PACKS.filter((tpl) => {
      if (gameFilter !== 'all' && tpl.game_type !== gameFilter) return false
      if (isTemplateHidden(tpl.game_type, tpl.name)) return false
      return !packs.some((p) => p.name === tpl.name && p.game_type === tpl.game_type)
    })
  }, [packs, gameFilter])

  const navItems: Array<{ id: AdminTab; label: string; Icon: typeof Layers; meta?: string }> = [
    { id: 'packs', label: 'Mängupakid', Icon: Layers, meta: String(packs.length) },
    { id: 'settings', label: 'Mängu seaded', Icon: Sliders },
    { id: 'ai', label: 'Gemini AI', Icon: Sparkles },
    { id: 'sounds', label: 'Helid', Icon: Volume2 },
    { id: 'system', label: 'Süsteem', Icon: Server },
  ]

  const currentTabTitle: Record<AdminTab, { title: string; desc: string }> = {
    packs: { title: 'Mängupakid', desc: 'Halda andmebaasis olevaid küsimuste ja kaartide komplekte.' },
    settings: { title: 'Mängu seaded', desc: 'Avaliku ekraani tüpograafia, taimerid ja heliefektid.' },
    ai: { title: 'Gemini AI', desc: 'API võti ja vaikimisi mudel küsimuste loomiseks.' },
    sounds: { title: 'Helid', desc: 'Kohanda mängudes kasutatavaid helifaile.' },
    system: { title: 'Süsteem', desc: 'Turvalisus, andmebaasi skeem ja null-ENV ülevaade.' },
  }

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center text-slate-400 text-sm">
        Laadin…
      </div>
    )
  }

  if (!asAdmin) {
    return (
      <div className="max-w-md mx-auto px-5 py-16 space-y-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <Shield className="text-gold shrink-0" size={24} />
            <h1 className="font-display text-2xl font-bold text-white tracking-tight">{t('adminTitle')}</h1>
          </div>
          <p className="text-slate-400 text-sm">
            {setupStatus?.mode === 'embedded'
              ? 'Sisseehitatud andmebaas (PocketBase-ühilduv) · ametlikud setid'
              : t('adminSub')}
          </p>
        </div>

        {needsSetup ? (
          <div className="space-y-3">
            <FirstSetupForm onDone={(em, pw) => login(undefined, { email: em, password: pw })} />
            <button
              type="button"
              onClick={() => {
                setNeedsSetup(false)
                setError('')
              }}
              className="text-xs text-slate-400 hover:text-gold transition-colors"
            >
              Mul on juba admini konto — logi sisse
            </button>
          </div>
        ) : (
          <form onSubmit={login} className="rounded-xl bg-[#0d1626] border border-white/[0.08] p-6 sm:p-7 space-y-4">
            {setupStatus?.error && (
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs leading-relaxed">
                Andmebaasi oleku kontroll ebaõnnestus ({setupStatus.error}). Kontrollitav aadress:{' '}
                <code className="text-amber-100 break-all">{setupStatus.url}</code>
              </div>
            )}
            <div>
              <label htmlFor="admin-email" className="text-slate-300 text-xs font-medium block mb-1.5">
                E-post
              </label>
              <input
                id="admin-email"
                className="input-field min-h-[44px] text-sm"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
                required
              />
            </div>
            <div>
              <label htmlFor="admin-password" className="text-slate-300 text-xs font-medium block mb-1.5">
                Parool
              </label>
              <input
                id="admin-password"
                className="input-field min-h-[44px] text-sm"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            {error && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs leading-relaxed">
                {error}
              </div>
            )}
            <button type="submit" className="btn-gold w-full min-h-[44px] text-sm" disabled={!!busy}>
              {busy === 'login' ? 'Logib sisse…' : t('adminLogin')}
            </button>
            <div className="flex flex-col gap-2 pt-1">
              {setupStatus?.mode === 'embedded' ? (
                <p className="text-slate-500 text-xs leading-relaxed">
                  Andmed salvestuvad serveri sisseehitatud andmebaasi (<code className="text-slate-400">data/store.json</code>). Eraldi PocketBase’i kontot pole vaja.
                </p>
              ) : (
                <p className="text-slate-500 text-xs leading-relaxed">{t('adminHint')}</p>
              )}
              <button
                type="button"
                onClick={() => {
                  setError('')
                  setNeedsSetup(true)
                }}
                className="text-left text-xs text-gold/90 hover:text-gold transition-colors w-fit"
              >
                Pole veel admini kontot? Ava esmakordne seadistus →
              </button>
            </div>
          </form>
        )}

        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-gold transition-colors"
          >
            <ArrowLeft size={14} />
            <span>{t('packBack')}</span>
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex flex-col w-60 shrink-0 sticky top-24 space-y-6">
          <div className="space-y-1 px-2">
            <div className="flex items-center gap-2 text-white font-display font-bold text-lg">
              <Shield className="text-gold shrink-0" size={19} />
              <span>{t('adminTitle')}</span>
            </div>
            <p className="text-xs text-slate-400 truncate">
              {(pb.authStore.record as any)?.email || t('adminLoggedIn')}
            </p>
          </div>

          <nav className="space-y-1" aria-label="Admin navigation">
            {navItems.map(({ id, label, Icon, meta }) => {
              const active = activeTab === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 min-h-[40px] rounded-lg text-sm transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#0d1626] text-gold font-semibold border border-white/[0.08]'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.03] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon size={16} className={active ? 'text-gold' : 'text-slate-500'} />
                    <span>{label}</span>
                  </span>
                  {meta != null && (
                    <span className="text-xs tabular-nums text-slate-500 font-mono">{meta}</span>
                  )}
                </button>
              )
            })}
          </nav>

          <div className="pt-4 border-t border-white/[0.06] space-y-1 px-1">
            <button
              type="button"
              onClick={loadPacks}
              disabled={busy === 'list'}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 min-h-[38px] rounded-lg text-xs text-slate-400 hover:text-white hover:bg-white/[0.03] transition-colors whitespace-nowrap"
            >
              <RefreshCw size={14} className={busy === 'list' ? 'animate-spin text-gold' : ''} />
              <span>{t('adminRefresh')}</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 min-h-[38px] rounded-lg text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors whitespace-nowrap"
            >
              <LogOut size={14} />
              <span>{t('navLogout')}</span>
            </button>
          </div>
        </aside>

        {/* Mobile Header & Tab Strip */}
        <div className="w-full lg:hidden space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Shield className="text-gold shrink-0" size={19} />
                <h1 className="font-display text-xl font-bold text-white truncate">{t('adminTitle')}</h1>
              </div>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                {(pb.authStore.record as any)?.email || t('adminLoggedIn')}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                className="btn-outline text-xs !py-2 !px-3 min-h-[38px]"
                onClick={loadPacks}
                disabled={busy === 'list'}
                aria-label={t('adminRefresh')}
              >
                <RefreshCw size={14} className={busy === 'list' ? 'animate-spin text-gold' : ''} />
              </button>
              <button
                type="button"
                className="btn-outline text-xs !py-2 !px-3 min-h-[38px] border-rose-500/35 text-rose-400 hover:bg-rose-500/10"
                onClick={logout}
                aria-label={t('navLogout')}
              >
                <LogOut size={14} />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar p-1 bg-[#0d1626] border border-white/[0.08] rounded-lg">
            {navItems.map(({ id, label, Icon }) => {
              const active = activeTab === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'bg-[#121e33] text-gold font-semibold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon size={14} />
                  <span>{label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Main Content Viewport */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          {/* Top contextual bar */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-white/[0.06]">
            <div className="space-y-1">
              <div className="text-xs text-slate-500">
                Admin <span aria-hidden="true">/</span> <span className="text-slate-300">{currentTabTitle[activeTab].title}</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-white tracking-tight">
                {currentTabTitle[activeTab].title}
              </h2>
              <p className="text-sm text-slate-400">{currentTabTitle[activeTab].desc}</p>
            </div>

            {activeTab === 'packs' && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={syncDatabaseSchema}
                  disabled={!!busy}
                  className="btn-outline text-xs !py-2 !px-3.5 min-h-[38px] inline-flex items-center gap-1.5"
                  title="Lisa puuduvad mängutüübid andmebaasi ning kontrolli PocketBase'i serveriosa"
                >
                  <Database size={14} />
                  <span>{busy === 'sync-schema' ? 'Kontrollin…' : 'Kontrolli skeemi'}</span>
                </button>
                <Link
                  to="/packs/create"
                  className="btn-gold text-xs !py-2 !px-4 min-h-[38px] inline-flex items-center gap-1.5"
                >
                  <FolderPlus size={14} />
                  <span>Uus pakk</span>
                </Link>
              </div>
            )}
          </div>

          {/* Alerts */}
          {error && (
            <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 text-sm flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle size={17} className="shrink-0 mt-0.5" />
                <div className="whitespace-pre-wrap leading-relaxed">{error}</div>
              </div>
              <button
                type="button"
                onClick={() => setError('')}
                className="text-rose-300/70 hover:text-rose-200 p-1 shrink-0"
                aria-label="Sulge veateade"
              >
                <X size={15} />
              </button>
            </div>
          )}
          {msg && (
            <div className="px-4 py-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-300 text-sm flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <CheckCircle2 size={16} className="shrink-0" />
                <span>{msg}</span>
              </span>
              <button
                type="button"
                onClick={() => setMsg('')}
                className="text-emerald-300/70 hover:text-emerald-200 p-1 shrink-0"
                aria-label="Sulge teade"
              >
                <X size={15} />
              </button>
            </div>
          )}

          {/* TAB 1: PACKS */}
          {activeTab === 'packs' && (
            <div className="space-y-6">
              {/* Quiet inline KPI row */}
              <div className="grid grid-cols-3 divide-x divide-white/[0.08] rounded-xl bg-[#0d1626] border border-white/[0.08]">
                <div className="px-4 py-3.5 sm:px-5 sm:py-4">
                  <div className="text-xs text-slate-400">Kokku pakke</div>
                  <div className="text-2xl font-display font-bold text-white tabular-nums mt-0.5">{stats.total}</div>
                </div>
                <div className="px-4 py-3.5 sm:px-5 sm:py-4">
                  <div className="text-xs text-slate-400">Ametlikud</div>
                  <div className="text-2xl font-display font-bold text-gold tabular-nums mt-0.5">{stats.official}</div>
                </div>
                <div className="px-4 py-3.5 sm:px-5 sm:py-4">
                  <div className="text-xs text-slate-400">Avalikud</div>
                  <div className="text-2xl font-display font-bold text-slate-100 tabular-nums mt-0.5">{stats.pub}</div>
                </div>
              </div>

              {/* Search & Filter Toolbar */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="relative flex-1">
                    <Search
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                    />
                    <input
                      className="input-field text-sm !pl-10 min-h-[42px]"
                      placeholder={t('adminSearch')}
                      value={searchQ}
                      onChange={(e) => setSearchQ(e.target.value)}
                    />
                  </div>
                  <div className="text-xs text-slate-400 tabular-nums whitespace-nowrap shrink-0 flex items-center gap-2">
                    <span>
                      {filtered.length} / {packs.length} pakki
                    </span>
                    {searchQ && (
                      <button
                        type="button"
                        onClick={() => setSearchQ('')}
                        className="text-gold hover:underline"
                      >
                        Tühjenda
                      </button>
                    )}
                  </div>
                </div>

                {/* Game filter buttons */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setGameFilter('all')}
                    className={`text-xs px-3 py-1.5 min-h-[34px] rounded-md border transition-colors whitespace-nowrap tabular-nums ${
                      gameFilter === 'all'
                        ? 'bg-gold text-[#070d18] border-gold font-semibold'
                        : 'border-white/[0.08] bg-[#0d1626] text-slate-300 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {t('adminAllGames')} ({packs.length})
                  </button>
                  {GAME_TYPES.map((g) => {
                    const isSelected = gameFilter === g
                    const count = counts[g] || 0
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGameFilter(g)}
                        className={`text-xs px-3 py-1.5 min-h-[34px] rounded-md border transition-colors whitespace-nowrap tabular-nums ${
                          isSelected
                            ? 'bg-gold text-[#070d18] border-gold font-semibold'
                            : 'border-white/[0.08] bg-[#0d1626] text-slate-300 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        {t(('game_' + g) as TranslationKey)} ({count})
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Clean Hairline Pack Table / Rows */}
              <div className="rounded-xl bg-[#0d1626] border border-white/[0.08] overflow-hidden">
                {busy === 'list' && packs.length === 0 ? (
                  <div className="p-5 space-y-3">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-12 rounded-lg bg-white/[0.03] animate-pulse" />
                    ))}
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="px-6 py-14 text-center space-y-3">
                    <Database size={28} className="mx-auto text-slate-600" />
                    <div className="space-y-1">
                      <p className="text-slate-200 text-sm font-medium">{t('adminNoPacks')}</p>
                      <p className="text-slate-500 text-xs">
                        Muuda otsingut või impordi ametlikud algpakid allpool.
                      </p>
                    </div>
                    <Link to="/packs/create" className="btn-gold inline-flex items-center gap-1.5 text-xs !py-2 !px-4">
                      <FolderPlus size={14} />
                      <span>Loo esimene pakk</span>
                    </Link>
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {filtered.map((pack) => {
                      const isConfirming = confirmDeleteId === pack.id
                      return (
                        <div
                          key={pack.id}
                          className="px-5 py-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="text-white font-semibold text-sm truncate">
                              {pack.name}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                              <span>{t(('game_' + pack.game_type) as TranslationKey)}</span>
                              <span aria-hidden="true">·</span>
                              <span className={pack.is_official ? 'text-gold' : 'text-slate-400'}>
                                {pack.is_official ? t('packOfficial') : 'Kasutaja pakk'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className={pack.is_public ? 'text-emerald-400' : 'text-slate-500'}>
                                {pack.is_public ? t('adminPublic') : 'Privaatne'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums text-slate-500">
                                {new Date(pack.updated).toLocaleDateString()}
                              </span>
                            </div>
                            {pack.description && (
                              <p className="text-slate-500 text-xs truncate max-w-2xl">{pack.description}</p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={!!busy}
                              className={`text-xs px-2.5 py-1.5 min-h-[34px] rounded-md border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                                pack.is_official
                                  ? 'bg-gold/10 border-gold/40 text-gold'
                                  : 'border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                              }`}
                              onClick={() => patchPack(pack.id, { is_official: !pack.is_official })}
                              title={pack.is_official ? t('adminUnsetOfficial') : t('adminSetOfficial')}
                            >
                              <Star size={12} className={pack.is_official ? 'fill-gold text-gold' : ''} />
                              <span>{pack.is_official ? 'Ametlik' : 'Tee ametlikuks'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={!!busy}
                              className="text-xs px-2.5 py-1.5 min-h-[34px] rounded-md border border-white/10 text-slate-300 hover:border-white/25 hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                              onClick={() => patchPack(pack.id, { is_public: !pack.is_public })}
                            >
                              {pack.is_public ? <EyeOff size={12} /> : <Eye size={12} />}
                              <span>{pack.is_public ? 'Peida' : 'Avalikusta'}</span>
                            </button>

                            <Link
                              to={`/packs/${pack.id}/edit`}
                              className="text-xs px-2.5 py-1.5 min-h-[34px] rounded-md border border-white/10 text-slate-200 hover:border-gold/50 hover:text-gold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <ExternalLink size={12} />
                              <span>{t('editPack')}</span>
                            </Link>

                            {!isConfirming ? (
                              <button
                                type="button"
                                disabled={!!busy}
                                className="text-xs px-2.5 py-1.5 min-h-[34px] rounded-md border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 transition-colors"
                                onClick={() => setConfirmDeleteId(pack.id)}
                                title={t('deletePack')}
                                aria-label={`Kustuta ${pack.name}`}
                              >
                                <Trash2 size={13} />
                              </button>
                            ) : (
                              <div className="inline-flex items-center gap-1.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() => executeRemovePack(pack.id, pack.name, !!pack.is_official)}
                                  className="px-2.5 py-1.5 min-h-[34px] rounded-md bg-rose-600 hover:bg-rose-500 text-white font-medium whitespace-nowrap"
                                >
                                  Jah, kustuta
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2.5 py-1.5 min-h-[34px] rounded-md border border-white/15 text-slate-300 hover:text-white whitespace-nowrap"
                                >
                                  Tühista
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Missing built-in templates */}
              <div className="rounded-xl bg-[#0d1626] border border-white/[0.08] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowTemplates((v) => !v)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Upload size={17} className="text-gold shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white">
                        {t('adminMissing')}
                        {missingTemplates.length > 0 && (
                          <span className="ml-2 text-xs font-normal text-gold tabular-nums">
                            ({missingTemplates.length})
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 truncate mt-0.5">{t('adminMissingHint')}</p>
                    </div>
                  </div>
                  {showTemplates ? (
                    <ChevronUp size={17} className="text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown size={17} className="text-slate-400 shrink-0" />
                  )}
                </button>

                {showTemplates && (
                  <div className="border-t border-white/[0.06]">
                    {missingTemplates.length === 0 ? (
                      <div className="px-5 py-6 text-center text-emerald-400 text-xs flex items-center justify-center gap-2">
                        <CheckCircle2 size={15} />
                        <span>{t('adminNoMissing')}</span>
                      </div>
                    ) : (
                      <>
                        <div className="px-5 py-3 bg-[#070d18]/40 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-slate-400 tabular-nums">
                            {missingTemplates.length} lisamata algkomplekti
                          </span>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="btn-gold text-xs !py-1.5 !px-3.5 min-h-[34px] inline-flex items-center gap-1.5"
                              disabled={!!busy}
                              onClick={seedAllMissing}
                            >
                              <Upload size={13} />
                              <span>{t('adminSeedAll')} ({missingTemplates.length})</span>
                            </button>
                            <button
                              type="button"
                              className="btn-outline text-xs !py-1.5 !px-3 min-h-[34px]"
                              disabled={!!busy}
                              onClick={() => {
                                clearHiddenTemplates()
                                setMsg(t('adminRestoreHidden'))
                                setShowTemplates(true)
                              }}
                            >
                              {t('adminRestoreHidden')}
                            </button>
                          </div>
                        </div>

                        <div className="divide-y divide-white/[0.06] max-h-72 overflow-y-auto">
                          {missingTemplates.map((tpl) => (
                            <div
                              key={tpl.game_type + tpl.name}
                              className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-white truncate">{tpl.name}</div>
                                <div className="text-xs text-slate-400">
                                  {t(('game_' + tpl.game_type) as TranslationKey)}
                                </div>
                              </div>
                              <button
                                type="button"
                                className="btn-outline text-xs !py-1.5 !px-3 min-h-[34px] inline-flex items-center gap-1.5 shrink-0"
                                disabled={!!busy}
                                onClick={() => seedTemplate(tpl)}
                              >
                                <Upload size={12} />
                                <span>Lisa</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: GAME SETTINGS */}
          {activeTab === 'settings' && <AdminGameSettings />}

          {/* TAB 3: AI SETTINGS */}
          {activeTab === 'ai' && <AdminAiSettingsCard />}

          {/* TAB 4: SOUNDS */}
          {activeTab === 'sounds' && <AdminSounds />}

          {/* TAB 5: SYSTEM */}
          {activeTab === 'system' && (
            <div className="space-y-6">
              <ChangePasswordCard warn={weakPassword} />

              <div className="rounded-xl bg-[#0d1626] border border-white/[0.08] overflow-hidden">
                <div className="px-5 py-4 sm:px-6 border-b border-white/[0.06]">
                  <h3 className="font-display text-base font-semibold text-white">Süsteemi ülevaade</h3>
                </div>

                <div className="divide-y divide-white/[0.06]">
                  <div className="px-5 py-3.5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm">
                    <span className="text-slate-400">Andmebaasi aadress</span>
                    <code className="text-slate-200 font-mono text-xs break-all">{pb.baseUrl}</code>
                  </div>
                  <div className="px-5 py-3.5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm">
                    <span className="text-slate-400">Administraator</span>
                    <span className="text-emerald-400 font-mono text-xs">
                      {(pb.authStore.record as any)?.email || 'Aktiivne sessioon'}
                    </span>
                  </div>
                  <div className="px-5 py-3.5 sm:px-6 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-sm">
                    <span className="text-slate-400 shrink-0">Null-ENV režiim</span>
                    <span className="text-slate-300 text-xs leading-relaxed sm:text-right max-w-md">
                      Andmed salvestuvad kausta <code className="text-slate-200">/app/data</code>, alamkaust tuvastatakse automaatselt ning turva- ja AI-seaded hallatakse siin paneelis.
                    </span>
                  </div>
                  <div className="px-5 py-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="text-sm font-medium text-white">Andmebaasi skeemi kontroll</div>
                      <p className="text-xs text-slate-400 max-w-lg leading-relaxed">
                        Lisab puuduvad mängutüübid (<code className="text-slate-300">blitz</code>, <code className="text-slate-300">miljonar</code>, <code className="text-slate-300">kinnistu_deal</code>) ja kontrollib PocketBase’i serveriosa.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={syncDatabaseSchema}
                      disabled={!!busy}
                      className="btn-gold text-xs !py-2.5 !px-4 min-h-[40px] inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Database size={14} />
                      <span>{busy === 'sync-schema' ? 'Kontrollin…' : 'Paranda skeem'}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#0d1626] border border-white/[0.08] overflow-hidden">
                <div className="px-5 py-4 sm:px-6 border-b border-white/[0.06]">
                  <h3 className="font-display text-sm font-semibold text-white">Pakkide jaotus mängude kaupa</h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 divide-y sm:divide-y-0 border-b border-white/[0.06]">
                  {GAME_TYPES.map((g) => (
                    <div
                      key={g}
                      className="px-5 py-3 flex items-center justify-between gap-2 text-sm border-b border-white/[0.06] sm:odd:border-r-0"
                    >
                      <span className="text-slate-300 truncate">{t(('game_' + g) as TranslationKey)}</span>
                      <span className="font-mono font-semibold text-gold tabular-nums shrink-0">
                        {counts[g] || 0}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="px-5 py-3.5 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
                  <span>Peidetud algkomplektide mälu tühjendamine</span>
                  <button
                    type="button"
                    onClick={() => {
                      clearHiddenTemplates()
                      setMsg('Peidetud algkomplektide mälu on tühjendatud.')
                    }}
                    className="btn-outline text-xs !py-1.5 !px-3 min-h-[34px]"
                  >
                    Tühjenda mälu
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
