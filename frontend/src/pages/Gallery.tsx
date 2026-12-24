import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { pb, generateCode, type Pack } from '@/lib/pocketbase'
import { OFFICIAL_PACKS } from '@/data/official-packs'
import { buildInitialState } from '@/lib/gameInit'
import { createGameSession } from '@/lib/sessions'
import { rememberHostSession } from '@/hooks/useGameSession'
import { trackSessionStart } from '@/lib/stats'
import { useAuth } from '@/hooks/useAuth'
import { useI18n } from '@/i18n/I18nContext'
import type { TranslationKey } from '@/i18n/translations'
import { GAME_META, type GameType } from '@/lib/types'
import { getGameVisual } from '@/lib/gameVisuals'
import { GameCoverArt } from '@/components/GameCoverArt'
import { useFeedback } from '@/components/FeedbackProvider'
import { ArrowLeft, Play, Search, Eye, X, Loader2 } from 'lucide-react'

function getPackStats(pack: Pack): string {
  const d = pack.data as any
  if (!d) return ''
  switch (pack.game_type) {
    case 'kuldvillak': {
      const cats = d.categories?.length || 0
      const totalQ = d.categories?.reduce((acc: number, c: any) => acc + (c.questions?.length || 0), 0) || 0
      return `${cats} kategooriat · ${totalQ} küsimust`
    }
    case 'roosidesoda':
      return `${d.rounds?.length || 0} küsimusvooru`
    case 'sonaseletus':
      return `${d.words?.length || 0} sõna`
    case 'ma_ei_ole_kunagi':
    case 'viimane_pusti':
      return `${d.statements?.length || 0} väidet`
    case 'tode_voi_tegu':
      return `${d.truths?.length || 0} tõde · ${d.dares?.length || 0} tegu`
    case 'blitz':
      return `${d.questions?.length || 0} kiirküsimust`
    case 'miljonar':
      return `${d.questions?.length || 0} tasemeküsimust`
    case 'uno_flex':
      return '104 kaarti · 2–8 mängijat'
    case 'kinnistu_deal':
      return '106 kaarti · 2–5 mängijat'
    default:
      return ''
  }
}

export default function Gallery() {
  const { t } = useI18n()
  const { user } = useAuth()
  const { toast } = useFeedback()
  const navigate = useNavigate()
  const [packs, setPacks] = useState<Pack[]>([])
  const [loading, setLoading] = useState(true)
  const [gameFilter, setGameFilter] = useState<GameType | 'all'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [previewPack, setPreviewPack] = useState<Pack | null>(null)
  const [launchingId, setLaunchingId] = useState<string | null>(null)

  useEffect(() => {
    if (!previewPack) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewPack(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [previewPack])

  useEffect(() => {
    let cancelled = false
    const localFormatted: Pack[] = OFFICIAL_PACKS.map((p, idx) => ({
      id: `official-${p.game_type}-${p.slug || idx}`,
      name: p.name,
      description: p.description,
      game_type: p.game_type,
      data: p.data,
      is_official: true,
      is_public: true,
      created: new Date().toISOString(),
      updated: new Date().toISOString(),
    })) as Pack[]

    ;(async () => {
      try {
        const list = await pb.collection('packs').getList<Pack>(1, 200, { requestKey: null })
        if (!cancelled) {
          const remotePacks = list.items.filter((p) => p.is_official || p.is_public)
          const map = new Map<string, Pack>()
          for (const p of [...remotePacks, ...localFormatted]) {
            const key = `${p.game_type}::${p.name}`
            if (!map.has(key)) map.set(key, p)
          }
          setPacks(Array.from(map.values()))
        }
      } catch {
        if (!cancelled) setPacks(localFormatted)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [])

  async function directPlay(pack: Pack) {
    setLaunchingId(pack.id)
    const code = generateCode()
    const initialState = buildInitialState(pack.game_type, pack.data, code)
    try {
      const { sessionId, code: sessCode, isLocal } = await createGameSession({
        gameType: pack.game_type,
        packId: pack.id.startsWith('official-') ? null : pack.id,
        hostId: user?.id || null,
        state: initialState as Record<string, unknown>,
        allowLocal: true,
      })
      if (isLocal) {
        toast(t('sessionLocalWarn'), 'warning')
      }
      rememberHostSession({ sessionId, code: sessCode, gameType: pack.game_type })
      trackSessionStart(pack.game_type)
      navigate(`/play/${pack.game_type}/${sessionId}`)
    } catch {
      toast('Mängu käivitamine ebaõnnestus. Ava mängu pakivalik.', 'error')
      navigate(`/play/${pack.game_type}`)
    } finally {
      setLaunchingId(null)
    }
  }

  const filtered = useMemo(() => {
    return packs.filter((p) => {
      if (gameFilter !== 'all' && p.game_type !== gameFilter) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        return (
          p.name.toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [packs, gameFilter, searchQuery])

  const games = useMemo(() => {
    const s = new Set(packs.map((p) => p.game_type))
    return (Object.keys(GAME_META) as GameType[]).filter((g) => s.has(g))
  }, [packs])

  return (
    <div className="max-w-6xl mx-auto px-5 py-10 sm:py-12">
      <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-stone hover:text-cream text-xs mb-6 transition-colors">
        <ArrowLeft size={14} /> {t('packBack')}
      </Link>

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-hairline mb-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-cream tracking-tight mb-1">
            {t('galleryTitle')}
          </h1>
          <p className="text-stone text-sm">{t('gallerySub')}</p>
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone pointer-events-none" size={14} />
          <input
            type="text"
            placeholder="Otsi pakki..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input-field !min-h-[40px] !py-1.5 !pl-9 !pr-8 text-xs"
            aria-label="Otsi pakki"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone hover:text-cream"
              aria-label="Tühjenda otsing"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-7 no-scrollbar">
        <button
          type="button"
          onClick={() => setGameFilter('all')}
          className={`text-xs px-3 py-1.5 min-h-[34px] rounded-lg whitespace-nowrap shrink-0 transition-colors ${
            gameFilter === 'all'
              ? 'bg-gold text-[#121110] font-semibold'
              : 'bg-surface border border-hairline text-stone hover:text-cream'
          }`}
        >
          {t('packFilterAll')} <span className="font-mono tabular-nums opacity-75">{packs.length}</span>
        </button>
        {games.map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => setGameFilter(g)}
            className={`text-xs px-3 py-1.5 min-h-[34px] rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              gameFilter === g
                ? 'bg-gold text-[#121110] font-semibold'
                : 'bg-surface border border-hairline text-stone hover:text-cream'
            }`}
          >
            {t(('game_' + g) as TranslationKey)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true" aria-label={t('packLoading')}>
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="rounded-2xl bg-surface border border-hairline overflow-hidden">
              <div className="h-28 bg-elevated/60" />
              <div className="p-5 space-y-3">
                <div className="h-3 w-24 rounded bg-elevated" />
                <div className="h-5 w-3/4 rounded bg-elevated" />
                <div className="h-3 w-full rounded bg-elevated/70" />
                <div className="h-9 w-full rounded-lg bg-elevated mt-4" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 px-6 text-center text-stone text-sm border border-dashed border-cream/15 rounded-2xl space-y-3">
          <p>{searchQuery ? `Otsingule "${searchQuery}" ei leitud ühtegi pakki.` : t('galleryEmpty')}</p>
          {(searchQuery || gameFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('')
                setGameFilter('all')
              }}
              className="btn-outline text-xs !min-h-[36px] !py-1.5 !px-3.5"
            >
              Näita kõiki pakke
            </button>
          )}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((pack) => {
            const stats = getPackStats(pack)
            const visual = getGameVisual(pack.game_type)
            const isLaunching = launchingId === pack.id

            return (
              <div
                key={pack.id}
                className="group rounded-2xl bg-surface border border-hairline hover:border-cream/25 overflow-hidden flex flex-col justify-between transition-colors duration-150"
              >
                <div>
                  <div className="relative h-28 w-full">
                    <GameCoverArt
                      gameId={pack.game_type}
                      title={t(('game_' + pack.game_type) as TranslationKey)}
                      compact
                      className="h-full w-full"
                    />
                    <div className="absolute bottom-2.5 left-4 right-4 flex items-center gap-1.5 text-[11px] font-medium">
                      <span
                        className="uppercase tracking-[0.06em] font-semibold"
                        style={{ color: visual.accent }}
                      >
                        {t(('game_' + pack.game_type) as TranslationKey)}
                      </span>
                      {pack.is_official && (
                        <>
                          <span aria-hidden="true" className="text-cream/40">·</span>
                          <span className="text-cream/80">Ametlik</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="p-5 pb-3">
                    <h3 className="font-display text-lg font-semibold text-cream leading-snug mb-1.5">
                      {pack.name}
                    </h3>

                    {pack.description && (
                      <p className="text-stone text-xs leading-relaxed mb-3 line-clamp-2">{pack.description}</p>
                    )}

                    {stats && (
                      <div className="text-xs text-stone/80 font-mono tabular-nums">{stats}</div>
                    )}
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-hairline mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isLaunching}
                    onClick={() => directPlay(pack)}
                    className="btn-gold flex-1 text-xs !min-h-[38px] !py-2"
                  >
                    {isLaunching ? (
                      <>
                        <Loader2 className="animate-spin" size={13} /> Alustan…
                      </>
                    ) : (
                      <>
                        <Play size={12} className="fill-current" /> {t('packPlay')}
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setPreviewPack(pack)}
                    className="btn-outline !min-h-[38px] !min-w-[38px] !p-2 text-stone hover:text-cream"
                    title="Eelvaade"
                    aria-label="Eelvaade"
                  >
                    <Eye size={15} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Pack Preview Modal */}
      {previewPack && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0b0a09]/80 backdrop-blur-sm"
          onClick={() => setPreviewPack(null)}
        >
          <div
            className="relative w-full max-w-2xl max-h-[85vh] bg-surface border border-cream/15 rounded-2xl p-6 flex flex-col overflow-hidden text-cream shadow-2xl"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4 mb-4">
              <div>
                <p
                  className="text-xs font-semibold uppercase tracking-[0.06em] mb-1"
                  style={{ color: getGameVisual(previewPack.game_type).accent }}
                >
                  {t(('game_' + previewPack.game_type) as TranslationKey)}
                </p>
                <h2 className="font-display text-2xl font-semibold text-cream">{previewPack.name}</h2>
                {previewPack.description && <p className="text-stone text-xs mt-1">{previewPack.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => setPreviewPack(null)}
                className="text-stone hover:text-cream p-1.5 rounded-lg hover:bg-cream/5 transition-colors"
                aria-label="Sulge eelvaade"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1 text-xs">
              {previewPack.game_type === 'kuldvillak' && (
                <div className="space-y-4">
                  {(previewPack.data as any)?.categories?.map((cat: any, cIdx: number) => (
                    <div key={cIdx} className="pb-3 border-b border-hairline last:border-b-0">
                      <h4 className="font-semibold text-gold text-sm mb-2">{cat.name}</h4>
                      <div className="space-y-1.5 text-cream/85">
                        {cat.questions?.map((q: any, qIdx: number) => (
                          <div key={qIdx} className="flex gap-2">
                            <span className="text-stone font-mono tabular-nums shrink-0 w-10">{q.points}</span>
                            <span>{q.q}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {previewPack.game_type === 'roosidesoda' && (
                <div className="divide-y divide-hairline">
                  {(previewPack.data as any)?.rounds?.map((rnd: any, rIdx: number) => (
                    <div key={rIdx} className="py-3 first:pt-0">
                      <div className="font-semibold text-cream text-sm mb-0.5 tabular-nums">
                        {rIdx + 1}. {rnd.question}
                      </div>
                      <div className="text-stone tabular-nums">
                        Kordaja ×{rnd.multiplier || 1} · {rnd.answers?.length || 0} vastust
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {previewPack.game_type === 'miljonar' && (
                <div className="divide-y divide-hairline">
                  {(previewPack.data as any)?.questions?.map((q: any, qIdx: number) => (
                    <div key={qIdx} className="py-3 first:pt-0">
                      <div className="text-cream font-medium mb-1.5 tabular-nums">
                        {qIdx + 1}. {q.q}
                      </div>
                      <div className="grid grid-cols-2 gap-1 text-stone">
                        {q.choices?.map((c: string, cIdx: number) => (
                          <div key={cIdx} className={cIdx === q.correct ? 'text-emerald-300 font-medium' : ''}>
                            {['A', 'B', 'C', 'D'][cIdx]}: {c}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {previewPack.game_type === 'sonaseletus' && (
                <p className="text-cream/85 leading-relaxed">
                  {((previewPack.data as any)?.words || []).join(' · ')}
                </p>
              )}

              {(previewPack.game_type === 'ma_ei_ole_kunagi' || previewPack.game_type === 'viimane_pusti') && (
                <ol className="list-decimal pl-4 space-y-1.5 text-cream/85">
                  {(previewPack.data as any)?.statements?.map((s: string, sIdx: number) => (
                    <li key={sIdx}>{s}</li>
                  ))}
                </ol>
              )}

              {previewPack.game_type === 'tode_voi_tegu' && (
                <div className="grid sm:grid-cols-2 gap-6">
                  <div>
                    <h4 className="font-semibold text-gold text-sm mb-2">Tõed</h4>
                    <ul className="list-disc pl-4 space-y-1.5 text-cream/85">
                      {(previewPack.data as any)?.truths?.map((item: string, idx: number) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gold text-sm mb-2">Teod</h4>
                    <ul className="list-disc pl-4 space-y-1.5 text-cream/85">
                      {(previewPack.data as any)?.dares?.map((item: string, idx: number) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {previewPack.game_type === 'blitz' && (
                <div className="divide-y divide-hairline">
                  {(previewPack.data as any)?.questions?.map((q: any, qIdx: number) => (
                    <div key={qIdx} className="py-2.5 first:pt-0">
                      <div className="text-cream font-medium tabular-nums">{qIdx + 1}. {q.q || q.text}</div>
                      <div className="text-stone mt-0.5">
                        {q.type || 'quiz'} · {(q.choices || q.options || []).filter(Boolean).length} valikut
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {(previewPack.game_type === 'kinnistu_deal' || previewPack.game_type === 'uno_flex') && (
                <p className="text-cream/85 text-sm leading-relaxed">
                  {previewPack.description || 'Standardne kaardipakk on valmis kohe mängimiseks.'}
                </p>
              )}
            </div>

            <div className="mt-5 pt-4 border-t border-hairline flex items-center justify-end gap-2.5">
              <button type="button" onClick={() => setPreviewPack(null)} className="btn-outline text-xs !min-h-[38px] !py-2 !px-4">
                Sulge
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = previewPack
                  setPreviewPack(null)
                  directPlay(p)
                }}
                className="btn-gold text-xs !min-h-[38px] !py-2 !px-5"
              >
                <Play size={12} className="fill-current" /> Alusta mängu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
