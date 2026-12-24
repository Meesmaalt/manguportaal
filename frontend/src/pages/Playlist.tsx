import { useState, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useI18n } from '@/i18n/I18nContext'
import type { GameType } from '@/lib/types'
import type { TranslationKey } from '@/i18n/translations'
import {
  Play,
  Plus,
  Trash2,
  ArrowLeft,
  Clock3,
  RotateCcw,
  SkipForward,
  ChevronUp,
  ChevronDown,
} from 'lucide-react'
import {
  getPlaylist,
  savePlaylist,
  getPlaylistIndex,
  setPlaylistIndex,
} from '@/lib/playlist'
import { getGameVisual } from '@/lib/gameVisuals'
import { GameCoverArt } from '@/components/GameCoverArt'
import { useFeedback } from '@/components/FeedbackProvider'
import { motion, AnimatePresence } from 'framer-motion'

const ALL: GameType[] = [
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

const GAME_DURATIONS: Record<GameType, number> = {
  kuldvillak: 35,
  miljonar: 20,
  roosidesoda: 25,
  blitz: 15,
  uno_flex: 15,
  kinnistu_deal: 25,
  sonaseletus: 20,
  ma_ei_ole_kunagi: 20,
  viimane_pusti: 15,
  tode_voi_tegu: 25,
}

interface Preset {
  id: string
  title: string
  subtitle: string
  games: GameType[]
}

const PRESETS: Preset[] = [
  {
    id: 'tv_classics',
    title: 'Klassikaline TV õhtu',
    subtitle: '3 saadet · ~80 min',
    games: ['kuldvillak', 'miljonar', 'roosidesoda'],
  },
  {
    id: 'party_frenzy',
    title: 'Peomängude hoog',
    subtitle: '4 mängu · ~80 min',
    games: ['sonaseletus', 'ma_ei_ole_kunagi', 'viimane_pusti', 'tode_voi_tegu'],
  },
  {
    id: 'quiz_speed',
    title: 'Teadmised ja kiirus',
    subtitle: '3 mängu · ~70 min',
    games: ['blitz', 'kuldvillak', 'miljonar'],
  },
  {
    id: 'board_show',
    title: 'Lauamäng ja TV show',
    subtitle: '3 mängu · ~65 min',
    games: ['kinnistu_deal', 'roosidesoda', 'blitz'],
  },
]

export default function Playlist() {
  const { t } = useI18n()
  const { toast, confirm } = useFeedback()
  const navigate = useNavigate()
  const [list, setList] = useState<GameType[]>(() => getPlaylist())
  const [idx, setIdx] = useState(() => getPlaylistIndex())

  const totalMinutes = useMemo(() => {
    return list.reduce((acc, g) => acc + (GAME_DURATIONS[g] || 20), 0)
  }, [list])

  function save(next: GameType[]) {
    setList(next)
    savePlaylist(next)
    if (idx >= next.length) {
      setIdx(0)
      setPlaylistIndex(0)
    }
  }

  function add(g: GameType) {
    save([...list, g])
    toast(`Lisatud kavva: ${t(('game_' + g) as TranslationKey)}`, 'success')
  }

  function remove(i: number) {
    save(list.filter((_, j) => j !== i))
  }

  function move(i: number, dir: -1 | 1) {
    const next = [...list]
    const j = i + dir
    if (j < 0 || j >= next.length) return
    ;[next[i], next[j]] = [next[j], next[i]]
    save(next)
  }

  async function clear() {
    const ok = await confirm({
      title: 'Tühjenda õhtukava?',
      message: 'Kõik valitud mängud eemaldatakse praegusest õhtukavast.',
      confirmLabel: 'Tühjenda',
      danger: true,
    })
    if (!ok) return
    save([])
    setIdx(0)
    setPlaylistIndex(0)
    toast('Õhtukava tühjendatud.', 'info')
  }

  function applyPreset(preset: Preset) {
    save(preset.games)
    setIdx(0)
    setPlaylistIndex(0)
    toast(`Kava "${preset.title}" rakendatud.`, 'success')
  }

  function startFrom(i: number) {
    if (!list.length) return
    setPlaylistIndex(i)
    setIdx(i)
    navigate(`/play/${list[i]}`)
  }

  return (
    <div className="max-w-4xl mx-auto px-5 py-10 sm:py-12">
      <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-stone hover:text-cream mb-6 text-xs transition-colors">
        <ArrowLeft size={14} /> {t('packBack')}
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-hairline mb-7">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-cream tracking-tight mb-1">
            {t('playlistTitle')}
          </h1>
          <p className="text-stone text-sm">{t('playlistSub')}</p>
        </div>

        <div className="flex items-center gap-4 text-xs text-stone shrink-0">
          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
            <Clock3 size={14} className="text-gold" />
            <strong className="text-cream">{totalMinutes} min</strong>
            <span className="text-stone/60">·</span>
            <span>{list.length} {list.length === 1 ? 'mäng' : 'mängu'}</span>
          </span>
          {list.length > 0 && (
            <button
              type="button"
              onClick={clear}
              className="text-stone hover:text-rose-400 inline-flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw size={13} /> {t('playlistClear')}
            </button>
          )}
        </div>
      </div>

      {/* Presets */}
      <section className="mb-8">
        <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-stone mb-3">
          Valmis mänguõhtu kavad
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              className="text-left p-4 rounded-xl bg-surface border border-hairline hover:border-gold/45 transition-colors group"
            >
              <div className="font-display text-base font-semibold text-cream group-hover:text-gold transition-colors mb-1">
                {p.title}
              </div>
              <div className="text-xs text-stone font-mono tabular-nums">{p.subtitle}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Add game buttons */}
      <section className="mb-8">
        <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-stone mb-3">
          Lisa mäng kavva
        </h2>
        <div className="flex flex-wrap gap-2">
          {ALL.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => add(g)}
              className="px-3 py-2 min-h-[36px] rounded-lg text-xs font-medium bg-surface text-cream/90 hover:text-cream border border-hairline hover:border-gold/45 inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus size={12} className="text-gold" />
              <span>{t(('game_' + g) as TranslationKey)}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Current queue */}
      {list.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-dashed border-cream/15 p-10 text-center text-stone text-sm mb-8">
          <p className="text-cream/85 font-medium mb-1">{t('playlistEmpty')}</p>
          <p className="text-xs text-stone">Vali ülalt valmis kava või lisa mängud ükshaaval.</p>
        </div>
      ) : (
        <ol className="space-y-2.5 mb-8">
          <AnimatePresence>
            {list.map((g, i) => {
              const visual = getGameVisual(g)
              const active = i === idx
              return (
                <motion.li
                  key={`${g}-${i}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  className={`rounded-xl p-3 flex items-center justify-between gap-3 border transition-colors ${
                    active
                      ? 'border-gold/55 bg-elevated'
                      : 'border-hairline bg-surface hover:border-cream/20'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono tabular-nums text-xs font-semibold text-gold w-6 text-center shrink-0">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <div className="w-14 h-9 rounded-md overflow-hidden shrink-0 border border-hairline hidden sm:block">
                      <GameCoverArt gameId={g} title={t(('game_' + g) as TranslationKey)} compact className="h-full w-full" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-display font-semibold text-base text-cream truncate">
                          {t(('game_' + g) as TranslationKey)}
                        </span>
                        {active && (
                          <span className="text-[11px] font-medium text-gold shrink-0">
                            · {t('playlistCurrent')}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-stone flex items-center gap-1.5 tabular-nums">
                        <span style={{ color: visual.accent }}>{t(('game_' + g + '_sub') as TranslationKey)}</span>
                        <span aria-hidden="true" className="text-stone/40">·</span>
                        <span className="font-mono">~{GAME_DURATIONS[g]} min</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startFrom(i)}
                      className="min-h-[36px] min-w-[36px] grid place-items-center rounded-lg bg-gold/15 text-gold hover:bg-gold hover:text-[#121110] transition-colors"
                      title={t('playlistPlayFrom')}
                      aria-label={t('playlistPlayFrom')}
                    >
                      <Play size={14} className="fill-current" />
                    </button>
                    <button
                      type="button"
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                      className="min-h-[36px] min-w-[36px] grid place-items-center text-stone hover:text-cream disabled:opacity-25 rounded-lg hover:bg-cream/5 transition-colors"
                      title="Liiguta üles"
                      aria-label="Liiguta üles"
                    >
                      <ChevronUp size={16} />
                    </button>
                    <button
                      type="button"
                      disabled={i === list.length - 1}
                      onClick={() => move(i, 1)}
                      className="min-h-[36px] min-w-[36px] grid place-items-center text-stone hover:text-cream disabled:opacity-25 rounded-lg hover:bg-cream/5 transition-colors"
                      title="Liiguta alla"
                      aria-label="Liiguta alla"
                    >
                      <ChevronDown size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(i)}
                      className="min-h-[36px] min-w-[36px] grid place-items-center text-stone hover:text-rose-400 rounded-lg hover:bg-rose-500/10 transition-colors"
                      title="Eemalda kavast"
                      aria-label="Eemalda kavast"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ol>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={list.length === 0}
          onClick={() => startFrom(0)}
          className="btn-gold text-sm"
        >
          <Play size={15} className="fill-current" /> {t('playlistStart')}
        </button>
        {list.length > 0 && idx > 0 && (
          <button
            type="button"
            onClick={() => startFrom(Math.max(0, Math.min(idx, list.length - 1)))}
            className="btn-outline text-sm"
          >
            <SkipForward size={15} /> {t('playlistContinue')}
          </button>
        )}
      </div>

      <p className="mt-12 text-center text-stone text-xs border-t border-hairline pt-6">
        {t('playlistHint')}{' '}
        <Link to="/dashboard" className="text-gold hover:underline">
          {t('playlistGames')}
        </Link>
      </p>
    </div>
  )
}
