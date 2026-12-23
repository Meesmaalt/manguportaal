import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { pb, generateCode, formatPbError, type Pack } from '@/lib/pocketbase'
import { buildInitialState } from '@/lib/gameInit'
import { createGameSession, downloadJson, packExportPayload, createOwnedPack } from '@/lib/sessions'
import { rememberHostSession } from '@/hooks/useGameSession'
import { trackSessionStart } from '@/lib/stats'
import { packTitle, packDescription } from '@/lib/packI18n'
import { OFFICIAL_PACKS } from '@/data/official-packs'
import { useAuth } from '@/hooks/useAuth'
import { ArrowLeft, Play, Plus, Trash2, MoreHorizontal, Download, Copy, Printer } from 'lucide-react'
import { useI18n } from '@/i18n/I18nContext'
import type { TranslationKey } from '@/i18n/translations'
import { GameCoverArt } from '@/components/GameCoverArt'
import { getGameVisual } from '@/lib/gameVisuals'

function blitzDiffSummary(data: unknown): string {
  const qs = (data as { questions?: { difficulty?: string }[] })?.questions
  if (!Array.isArray(qs) || !qs.length) return ''
  let e = 0, m = 0, h = 0
  for (const q of qs) {
    if (q.difficulty === 'easy') e++
    else if (q.difficulty === 'hard') h++
    else m++
  }
  return `${qs.length} küsimust · ${e}K / ${m}S / ${h}R`
}

function localOfficial(gameType: string): Pack[] {
  return OFFICIAL_PACKS.filter((p) => p.game_type === gameType).map((p, i) => ({
    id: `local-${gameType}-${i}`,
    ...p,
    created: new Date().toISOString(),
    updated: new Date().toISOString(),
  })) as Pack[]
}

const VALID_GAMES = [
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

export default function PackSelect() {
  const { gameType } = useParams<{ gameType: string }>()
  const navigate = useNavigate()
  const { user, isLoggedIn } = useAuth()
  const { t, lang } = useI18n()
  const [packs, setPacks] = useState<Pack[]>([])
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState<string | null>(null)
  const [startError, setStartError] = useState('')
  const [packFilter, setPackFilter] = useState<'all' | 'official' | 'mine'>('all')
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  useEffect(() => {
    const close = () => setOpenMenuId(null)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [])

  const isValid = VALID_GAMES.includes(gameType || '')
  const gameTitle = isValid ? t(('game_' + gameType) as TranslationKey) : ''

  useEffect(() => {
    if (!isValid) return
    loadPacks()
  }, [gameType, user?.id])

  async function loadPacks() {
    setLoading(true)
    const local = localOfficial(gameType!)
    const uid = user?.id
    try {
      let remote: Pack[] = []
      let pbOk = false
      try {
        const list = await pb.collection('packs').getList<Pack>(1, 200, { requestKey: null })
        remote = list.items
        pbOk = true
      } catch {
        try {
          remote = await pb.collection('packs').getFullList<Pack>({ requestKey: null })
          pbOk = true
        } catch {
          pbOk = false
        }
      }

      if (pbOk) {
        remote = remote.filter((p) => {
          if (p.game_type !== gameType) return false
          if (p.is_official || p.is_public) return true
          if (uid && p.owner === uid) return true
          return false
        })
        setPacks(remote.length > 0 ? remote : local)
      } else {
        setPacks(local)
      }
    } catch {
      setPacks(local)
    } finally {
      setLoading(false)
    }
  }

  async function duplicatePack(pack: Pack) {
    if (!isLoggedIn) {
      setStartError(t('importNeedLogin'))
      return
    }
    setStarting('dup-' + pack.id)
    setStartError('')
    try {
      const created = await createOwnedPack({
        name: `${pack.name} (${t('packCopySuffix')})`,
        description: pack.description || '',
        game_type: pack.game_type,
        data: pack.data,
      })
      setStartError(`✓ ${t('duplicateOk')}: ${created?.name || pack.name}`)
      await loadPacks()
    } catch (e: any) {
      setStartError(e?.message || formatPbError(e))
    } finally {
      setStarting(null)
    }
  }

  async function deletePack(pack: Pack) {
    if (!isLoggedIn || !user || pack.owner !== user.id || pack.id.startsWith('local-')) return
    if (pack.is_official) return
    setConfirmDeleteId(null)
    setStarting('del-' + pack.id)
    setStartError('')
    try {
      await pb.collection('packs').delete(pack.id)
      setStartError(`✓ ${t('deletePackOk')}`)
      await loadPacks()
    } catch (e: any) {
      setStartError(e?.message || formatPbError(e))
    } finally {
      setStarting(null)
    }
  }

  async function startSession(pack: Pack) {
    setStarting(pack.id)
    setStartError('')
    const code = generateCode()
    const initialState = buildInitialState(gameType!, pack.data, code)
    try {
      const { sessionId, code: sessCode } = await createGameSession({
        gameType: gameType!,
        packId: pack.id.startsWith('local-') ? null : pack.id,
        hostId: user?.id || null,
        state: initialState as Record<string, unknown>,
        allowLocal: true,
      })
      rememberHostSession({ sessionId, code: sessCode, gameType: gameType! })
      trackSessionStart(gameType!)
      navigate(`/play/${gameType}/${sessionId}`)
    } catch (e: any) {
      setStartError(e?.message || 'Sessiooni loomine ebaõnnestus')
    } finally {
      setStarting(null)
    }
  }

  const visiblePacks = packs.filter((pack) => {
    if (packFilter === 'official') return !!(pack.is_official || pack.is_public)
    if (packFilter === 'mine') return !!(user?.id && pack.owner === user.id)
    return true
  })

  if (!isValid) {
    return (
      <div className="text-center py-20 px-5">
        <p className="text-slate-400">{t('packUnknown')}</p>
        <Link to="/dashboard" className="text-gold mt-4 inline-block text-sm hover:underline">
          ← {t('packBack')}
        </Link>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto px-5 py-10 sm:py-12">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-1.5 text-slate-400 hover:text-white mb-6 text-xs transition-colors"
      >
        <ArrowLeft size={14} /> {t('packBack')}
      </Link>

      <div className="relative rounded-2xl overflow-hidden border border-hairline bg-surface mb-6">
        <GameCoverArt gameId={gameType || 'kuldvillak'} title={gameTitle} className="absolute inset-0 h-full w-full opacity-55" />
        <div
          className="absolute inset-0"
          style={{
            background: 'linear-gradient(90deg, rgba(18,17,16,0.95) 0%, rgba(18,17,16,0.82) 60%, rgba(18,17,16,0.5) 100%)',
          }}
          aria-hidden="true"
        />
        <div className="relative z-10 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p
              className="text-xs font-semibold uppercase tracking-[0.08em] mb-1.5"
              style={{ color: getGameVisual(gameType || 'kuldvillak').accent }}
            >
              {t(`game_${gameType}_sub` as TranslationKey)}
            </p>
            <h1 className="font-display text-3xl font-semibold text-cream tracking-tight">
              {t('packTitle', { game: gameTitle })}
            </h1>
            <p className="text-stone text-sm mt-1.5">
              {t('packSub')}
              {!isLoggedIn && (
                <>
                  {' · '}
                  <Link to="/login" className="text-gold hover:underline">
                    {t('dashLogin')}
                  </Link>
                </>
              )}
            </p>
          </div>

          {isLoggedIn && (
            <div className="flex items-center gap-2 shrink-0">
              <Link to="/packs/new" className="btn-outline text-xs !min-h-[38px] !py-2 !px-3.5 bg-[#121110]/70">
                <Plus size={14} /> {t('packCreate')}
              </Link>
              <Link to="/packs/import" className="btn-outline text-xs !min-h-[38px] !py-2 !px-3.5 bg-[#121110]/70">
                {t('importPack')}
              </Link>
            </div>
          )}
        </div>
      </div>

      {packs.length > 1 && isLoggedIn && packs.some((p) => p.owner === user?.id) && (
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#1a1816] border border-white/[0.08] mb-5">
          {(
            [
              ['all', t('packFilterAll')],
              ['official', t('packFilterOfficial')],
              ['mine', t('packFilterMine')],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPackFilter(id)}
              className={`text-xs px-3 py-1.5 rounded-md transition-colors ${
                packFilter === id
                  ? 'bg-gold text-[#121110] font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {startError && (
        <div
          className={`mb-5 px-4 py-3 rounded-lg text-sm border ${
            startError.startsWith('✓')
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
          }`}
        >
          {startError}
        </div>
      )}

      {loading ? (
        <div className="text-center text-slate-400 text-sm py-16">{t('packLoading')}</div>
      ) : visiblePacks.length === 0 ? (
        <div className="card-panel p-8 text-center space-y-3">
          <p className="text-slate-300 text-sm">{t('packEmptyDb')}</p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <Link to="/gallery" className="btn-outline text-xs !py-2 !px-3.5">
              {t('galleryTitle')}
            </Link>
            {isLoggedIn ? (
              <Link to="/packs/new" className="btn-gold text-xs !py-2 !px-3.5">
                {t('packCreate')}
              </Link>
            ) : (
              <Link to="/login" className="btn-gold text-xs !py-2 !px-3.5">
                {t('dashLogin')}
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="divide-y divide-white/[0.08] border border-white/[0.08] rounded-xl bg-[#1a1816] overflow-visible">
          {visiblePacks.map((pack) => {
            const diff = gameType === 'blitz' ? blitzDiffSummary(pack.data) : ''
            return (
              <div
                key={pack.id}
                className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#23201d] transition-colors first:rounded-t-xl last:rounded-b-xl"
              >
                <div className="min-w-0">
                  <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 mb-1">
                    {pack.is_official && <span className="text-gold/90 font-medium">{t('packOfficial')}</span>}
                    {pack.is_official && diff && <span aria-hidden="true">·</span>}
                    {diff && <span className="tabular-nums">{diff}</span>}
                  </div>
                  <h3 className="font-display text-lg font-bold text-white leading-snug">
                    {packTitle(pack, lang)}
                  </h3>
                  {packDescription(pack, lang) && (
                    <p className="text-slate-400 text-sm mt-1">{packDescription(pack, lang)}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0 justify-end">
                  {isLoggedIn && user && pack.owner === user.id && !pack.id.startsWith('local-') && !pack.is_official && (
                    <Link to={`/packs/${pack.id}/edit`} className="btn-outline text-xs !py-2 !px-3">
                      {t('editPack')}
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => startSession(pack)}
                    disabled={!!starting}
                    className="btn-gold inline-flex items-center gap-1.5 text-xs !py-2 !px-4"
                  >
                    <Play size={13} className="fill-current" />
                    {starting === pack.id ? t('packStarting') : t('packPlay')}
                  </button>
                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setOpenMenuId(openMenuId === pack.id ? null : pack.id)}
                      className="btn-outline !p-2 text-slate-300"
                      title="Rohkem valikuid"
                      aria-label="Rohkem valikuid"
                    >
                      <MoreHorizontal size={15} />
                    </button>
                    {openMenuId === pack.id && (
                      <div className="absolute right-0 top-full mt-1.5 z-40 bg-[#1a1816] border border-white/15 rounded-xl shadow-xl p-1.5 min-w-[175px] flex flex-col gap-0.5">
                        <button
                          type="button"
                          className="text-left px-3 py-2 rounded-lg hover:bg-white/5 text-slate-200 text-xs flex items-center gap-2 transition-colors"
                          onClick={() => {
                            setOpenMenuId(null)
                            downloadJson(
                              `${pack.game_type}-${pack.name.slice(0, 40).replace(/\s+/g, '-')}.json`,
                              packExportPayload(pack)
                            )
                          }}
                        >
                          <Download size={14} className="text-slate-400" />
                          {t('exportPack')}
                        </button>
                        {isLoggedIn && (
                          <button
                            type="button"
                            className="text-left px-3 py-2 rounded-lg hover:bg-white/5 text-slate-200 text-xs flex items-center gap-2 transition-colors"
                            disabled={!!starting}
                            onClick={() => {
                              setOpenMenuId(null)
                              duplicatePack(pack)
                            }}
                          >
                            <Copy size={14} className="text-slate-400" />
                            {t('duplicatePack')}
                          </button>
                        )}
                        {pack.game_type === 'kuldvillak' && (
                          <Link
                            to={`/print?name=${encodeURIComponent(pack.name)}${!pack.id.startsWith('local-') ? `&id=${pack.id}` : ''}`}
                            className="text-left px-3 py-2 rounded-lg hover:bg-white/5 text-slate-200 text-xs flex items-center gap-2 transition-colors"
                            onClick={() => setOpenMenuId(null)}
                          >
                            <Printer size={14} className="text-slate-400" />
                            {t('printPdf')}
                          </Link>
                        )}
                        {isLoggedIn && user && pack.owner === user.id && !pack.id.startsWith('local-') && !pack.is_official && (
                          confirmDeleteId === pack.id ? (
                            <div className="border-t border-hairline mt-1 pt-1.5 px-2 pb-1 flex flex-col gap-1.5">
                              <span className="text-[11px] text-rose-300">Kustutan paki?</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  className="flex-1 px-2 py-1.5 rounded-md bg-rose-500/20 text-rose-200 hover:bg-rose-500/30 text-[11px] font-semibold"
                                  disabled={!!starting}
                                  onClick={() => {
                                    setOpenMenuId(null)
                                    deletePack(pack)
                                  }}
                                >
                                  Jah
                                </button>
                                <button
                                  type="button"
                                  className="flex-1 px-2 py-1.5 rounded-md bg-cream/10 text-cream/85 hover:bg-cream/15 text-[11px]"
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Ei
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="text-left px-3 py-2 rounded-lg hover:bg-rose-500/10 text-rose-400 text-xs flex items-center gap-2 transition-colors border-t border-hairline mt-0.5"
                              disabled={!!starting}
                              onClick={() => setConfirmDeleteId(pack.id)}
                            >
                              <Trash2 size={14} />
                              {t('deletePack')}
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
