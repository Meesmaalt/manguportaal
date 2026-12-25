import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { useI18n } from '@/i18n/I18nContext'
import { pb, type Pack } from '@/lib/pocketbase'
import { ArrowRight, Plus, Upload, RotateCcw, Play, Tv, Search, Loader2 } from 'lucide-react'
import { getRememberedHostSession, clearRememberedHostSession, rememberHostSession } from '@/hooks/useGameSession'
import { buildInitialState } from '@/lib/gameInit'
import { createGameSession } from '@/lib/sessions'
import { generateCode } from '@/lib/pocketbase'
import { trackSessionStart, getStats } from '@/lib/stats'
import { getGameVisual } from '@/lib/gameVisuals'
import { GameCoverArt } from '@/components/GameCoverArt'
import type { GameType } from '@/lib/types'
import type { TranslationKey } from '@/i18n/translations'

const ORDER: GameType[] = [
  'kuldvillak',
  'miljonar',
  'roosidesoda',
  'blitz',
  'kinnistu_deal',
  'uno_flex',
  'sonaseletus',
  'ma_ei_ole_kunagi',
  'viimane_pusti',
  'tode_voi_tegu',
]

export default function Dashboard() {
  const { user, isLoggedIn } = useAuth()
  const { t, lang } = useI18n()
  const L = lang === 'en' || lang === 'ru' ? lang : 'et'
  const navigate = useNavigate()
  const [myPacks, setMyPacks] = useState<Pack[]>([])
  const [packQuery, setPackQuery] = useState('')
  const [startingPackId, setStartingPackId] = useState<string | null>(null)
  const [startError, setStartError] = useState('')
  const [remembered, setRemembered] = useState(() => getRememberedHostSession())
  const stats = getStats()

  useEffect(() => {
    if (!user?.id) {
      setMyPacks([])
      return
    }
    pb.collection('packs')
      .getList<Pack>(1, 50, { filter: `owner = "${user.id}"`, sort: '-updated', requestKey: null })
      .then((r) => setMyPacks(r.items))
      .catch(() => {
        pb.collection('packs')
          .getList<Pack>(1, 50, { filter: `owner = "${user.id}"`, requestKey: null })
          .then((r) => setMyPacks(r.items))
          .catch(() => setMyPacks([]))
      })
  }, [user?.id])

  async function launchPack(pack: Pack) {
    setStartingPackId(pack.id)
    setStartError('')
    try {
      const code = generateCode()
      const initialState = buildInitialState(pack.game_type, pack.data, code)
      const { sessionId, code: sessCode } = await createGameSession({
        gameType: pack.game_type,
        packId: pack.id.startsWith('local-') ? null : pack.id,
        hostId: user?.id || null,
        state: initialState as Record<string, unknown>,
        allowLocal: true,
      })
      rememberHostSession({ sessionId, code: sessCode, gameType: pack.game_type })
      trackSessionStart(pack.game_type)
      navigate(`/play/${pack.game_type}/${sessionId}`)
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Sessiooni loomine ebaõnnestus'
      setStartError(msg)
    } finally {
      setStartingPackId(null)
    }
  }

  const normalizedQuery = packQuery.trim().toLowerCase()
  const filteredMyPacks = normalizedQuery
    ? myPacks.filter((p) => {
        const gameLabel = t(('game_' + p.game_type) as TranslationKey).toLowerCase()
        return (
          p.name.toLowerCase().includes(normalizedQuery) ||
          (p.description || '').toLowerCase().includes(normalizedQuery) ||
          gameLabel.includes(normalizedQuery)
        )
      })
    : myPacks

  return (
    <div className="max-w-6xl mx-auto px-5 py-10 sm:py-12">
      {remembered && (
        <div className="card-panel p-5 mb-8 border-gold/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-gold flex items-center gap-2">
              <RotateCcw size={15} /> {t('resumeSessionTitle')}
            </p>
            <p className="text-xs text-stone mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-cream font-medium">
                {t(('game_' + remembered.gameType) as TranslationKey)}
              </span>
              <span aria-hidden="true" className="text-stone/40">·</span>
              <span>
                {t('sessionCode')}:{' '}
                <span className="font-mono tabular-nums text-cream font-semibold tracking-wider">
                  {remembered.code}
                </span>
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-gold text-xs !min-h-[38px] !py-2 !px-4"
              onClick={() => navigate(`/play/${remembered.gameType}/${remembered.sessionId}`)}
            >
              {t('resumeSession')}
            </button>
            <Link
              to={`/ekraan/${remembered.code}`}
              className="btn-outline text-xs !min-h-[38px] !py-2 !px-3.5 inline-flex items-center gap-1.5"
            >
              <Tv size={14} /> TV ekraan
            </Link>
            <button
              type="button"
              className="btn-outline text-xs !min-h-[38px] !py-2 !px-3.5"
              onClick={() => {
                clearRememberedHostSession()
                setRemembered(null)
              }}
            >
              {t('resumeDismiss')}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-hairline mb-8">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-cream tracking-tight">
            {isLoggedIn
              ? t('dashHello', { name: user?.name || user?.email || '' })
              : t('dashTitle')}
          </h1>
          <p className="text-stone text-sm mt-1.5">
            {isLoggedIn ? t('dashSubLogged') : t('dashSubGuest')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/gallery" className="btn-outline text-xs !min-h-[38px] !py-2 !px-3.5">
            {t('galleryTitle')}
          </Link>
          {isLoggedIn ? (
            <>
              <Link to="/packs/new" className="btn-gold text-xs !min-h-[38px] !py-2 !px-3.5">
                <Plus size={14} /> {t('dashNewPack')}
              </Link>
              <Link to="/packs/import" className="btn-outline text-xs !min-h-[38px] !py-2 !px-3.5">
                <Upload size={14} /> {t('importPack')}
              </Link>
            </>
          ) : (
            <Link to="/login" className="btn-gold text-xs !min-h-[38px] !py-2 !px-3.5">
              {t('dashLogin')}
            </Link>
          )}
        </div>
      </div>

      {isLoggedIn && (
        <section className="mb-12">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div className="flex items-baseline gap-2.5">
              <h2 className="font-display text-xl font-semibold text-cream">
                {t('myPacks')}
              </h2>
              {myPacks.length > 0 && (
                <span className="font-mono tabular-nums text-xs text-stone">
                  {filteredMyPacks.length === myPacks.length
                    ? myPacks.length
                    : `${filteredMyPacks.length} / ${myPacks.length}`}
                </span>
              )}
            </div>
            {myPacks.length >= 4 && (
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone pointer-events-none" />
                <input
                  type="search"
                  value={packQuery}
                  onChange={(e) => setPackQuery(e.target.value)}
                  placeholder="Otsi oma küsimustikke…"
                  className="input-field !py-1.5 !pl-8 !pr-3 text-xs w-full"
                  aria-label="Otsi oma küsimustikke"
                />
              </div>
            )}
          </div>

          {startError && (
            <div className="mb-3 px-4 py-2.5 rounded-xl text-xs border border-rose-500/35 bg-rose-500/10 text-rose-200">
              {startError}
            </div>
          )}

          {myPacks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-hairline bg-surface/60 px-6 py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-cream">Sul pole veel ühtegi oma küsimustikku</p>
                <p className="text-xs text-stone mt-1">
                  Loo uus mängupakk või impordi JSON-fail — salvestatud mängud ilmuvad kohe siia.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link to="/packs/new" className="btn-gold text-xs !min-h-[36px] !py-1.5 !px-3.5">
                  <Plus size={14} /> {t('dashNewPack')}
                </Link>
                <Link to="/packs/import" className="btn-outline text-xs !min-h-[36px] !py-1.5 !px-3.5">
                  <Upload size={14} /> {t('importPack')}
                </Link>
              </div>
            </div>
          ) : filteredMyPacks.length === 0 ? (
            <div className="rounded-2xl border border-hairline bg-surface px-5 py-6 text-center text-xs text-stone space-y-2">
              <p>Otsingule „{packQuery}” ei leitud ühtegi küsimustikku.</p>
              <button
                type="button"
                onClick={() => setPackQuery('')}
                className="text-gold hover:underline font-medium"
              >
                Tühjenda otsing
              </button>
            </div>
          ) : (
            <div className="divide-y divide-hairline border border-hairline rounded-2xl bg-surface overflow-hidden">
              {filteredMyPacks.map((p) => (
                <div
                  key={p.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-elevated/60 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-cream truncate">{p.name}</div>
                    <div className="text-xs text-stone mt-0.5 truncate">
                      {t(('game_' + p.game_type) as TranslationKey)}
                      {p.description ? ` · ${p.description}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link to={`/packs/${p.id}/edit`} className="btn-outline text-xs !min-h-[36px] !py-1.5 !px-3">
                      Muuda
                    </Link>
                    <button
                      type="button"
                      disabled={startingPackId !== null}
                      onClick={() => launchPack(p)}
                      className="btn-gold text-xs !min-h-[36px] !py-1.5 !px-3.5 inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      {startingPackId === p.id ? (
                        <>
                          <Loader2 size={13} className="animate-spin" />
                          <span>Alustan…</span>
                        </>
                      ) : (
                        <>
                          <Play size={12} className="fill-current" />
                          <span>{t('packPlay')}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Games Grid with Cover Artwork */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mb-10">
        {ORDER.map((key, idx) => {
          const visual = getGameVisual(key)
          const title = t(`game_${key}` as TranslationKey)
          const sub = t(`game_${key}_sub` as TranslationKey)
          const desc = t(`game_${key}_desc` as TranslationKey)
          return (
            <Link
              key={key}
              to={`/play/${key}`}
              className="group rounded-2xl bg-surface border border-hairline hover:border-cream/25 overflow-hidden flex flex-col justify-between transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              <div>
                <div className="relative aspect-[16/9] w-full">
                  <GameCoverArt gameId={key} title={title} className="h-full w-full" />
                  <span
                    className="absolute right-3.5 top-3 font-mono tabular-nums text-[11px] text-cream/75 bg-[#121110]/65 backdrop-blur-sm px-2 py-0.5 rounded-md border border-cream/10"
                    aria-hidden="true"
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                </div>
                <div className="p-5 pb-3">
                  <p
                    className="text-[11px] font-semibold tracking-[0.06em] uppercase mb-1"
                    style={{ color: visual.accent }}
                  >
                    {sub}
                  </p>
                  <h2 className="font-display text-xl font-semibold text-cream group-hover:text-gold transition-colors mb-1.5">
                    {title}
                  </h2>
                  <p className="text-sm text-stone leading-relaxed line-clamp-2">{desc}</p>
                </div>
              </div>
              <div className="px-5 pb-5 pt-2.5">
                <div className="pb-3 border-b border-hairline text-xs text-stone/90 flex items-center gap-1.5 tabular-nums">
                  <span>{visual.players[L]}</span>
                  <span aria-hidden="true" className="text-stone/40">·</span>
                  <span>{visual.duration[L]}</span>
                  <span aria-hidden="true" className="text-stone/40">·</span>
                  <span>{visual.setup[L]}</span>
                </div>
                <div className="pt-3 flex items-center justify-between text-xs font-semibold">
                  <span className="text-cream/90 group-hover:text-gold transition-colors">{t('homePlayCta')}</span>
                  <ArrowRight size={14} className="text-stone group-hover:text-gold group-hover:translate-x-0.5 transition-all" />
                </div>
              </div>
            </Link>
          )
        })}
      </div>

      {/* Quiet stats line */}
      {(stats.sessionsStarted > 0 || stats.questionsResolved > 0) && (
        <div className="pt-6 border-t border-hairline text-xs text-stone flex items-center gap-3 tabular-nums">
          <span>
            {t('statsSessions')}: <strong className="text-cream font-mono">{stats.sessionsStarted}</strong>
          </span>
          <span aria-hidden="true" className="text-stone/40">·</span>
          <span>
            {t('statsQuestions')}: <strong className="text-cream font-mono">{stats.questionsResolved}</strong>
          </span>
        </div>
      )}
    </div>
  )
}
