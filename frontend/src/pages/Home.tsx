import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '@/i18n/I18nContext'
import { useAuth } from '@/hooks/useAuth'
import { Search, ArrowRight, X } from 'lucide-react'
import type { GameType } from '@/lib/types'
import type { TranslationKey } from '@/i18n/translations'
import { assetUrl } from '@/lib/config'
import { getGameVisual, type GameCategory } from '@/lib/gameVisuals'
import { GameCoverArt } from '@/components/GameCoverArt'
import QuickJoinCard from '@/components/QuickJoinCard'

const GAME_ORDER: GameType[] = [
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

type CategoryTab = 'all' | GameCategory

export default function Home() {
  const { t, lang } = useI18n()
  const { isLoggedIn } = useAuth()
  const L = lang === 'en' || lang === 'ru' ? lang : 'et'
  const [activeTab, setActiveTab] = useState<CategoryTab>('all')
  const [searchQuery, setSearchQuery] = useState('')

  const counts = useMemo(
    () => ({
      all: GAME_ORDER.length,
      tv: GAME_ORDER.filter((id) => getGameVisual(id).category === 'tv').length,
      party: GAME_ORDER.filter((id) => getGameVisual(id).category === 'party').length,
      cards: GAME_ORDER.filter((id) => getGameVisual(id).category === 'cards').length,
    }),
    []
  )

  const filteredGames = useMemo(() => {
    return GAME_ORDER.filter((id) => {
      const visual = getGameVisual(id)
      if (activeTab !== 'all' && visual.category !== activeTab) return false
      if (!searchQuery.trim()) return true
      const q = searchQuery.toLowerCase()
      const title = t(`game_${id}` as TranslationKey).toLowerCase()
      const sub = t(`game_${id}_sub` as TranslationKey).toLowerCase()
      const desc = t(`game_${id}_desc` as TranslationKey).toLowerCase()
      return title.includes(q) || sub.includes(q) || desc.includes(q)
    })
  }, [activeTab, searchQuery, t])

  const isBentoMode = activeTab === 'all' && !searchQuery.trim()

  const tabs: { id: CategoryTab; label: string; count: number }[] = [
    { id: 'all', label: 'Kõik', count: counts.all },
    { id: 'tv', label: 'Telesaated', count: counts.tv },
    { id: 'party', label: 'Peomängud', count: counts.party },
    { id: 'cards', label: 'Kaardimängud', count: counts.cards },
  ]

  const tvTopRow = filteredGames.slice(0, 2)
  const midRow = filteredGames.slice(2, 5)
  const bottomRow = filteredGames.slice(5)

  function renderGameCard(id: GameType, idx: number, variant: 'hero' | 'wide' | 'compact') {
    const visual = getGameVisual(id)
    const title = t(`game_${id}` as TranslationKey)
    const sub = t(`game_${id}_sub` as TranslationKey)
    const desc = t(`game_${id}_desc` as TranslationKey)

    const aspectCls =
      variant === 'hero'
        ? 'aspect-[16/9] sm:aspect-[21/10]'
        : variant === 'wide'
          ? 'aspect-[16/10]'
          : 'aspect-[16/10]'

    return (
      <Link
        key={id}
        to={`/play/${id}`}
        className="group relative rounded-2xl bg-surface border border-hairline hover:border-cream/25 overflow-hidden flex flex-col justify-between transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
      >
        <div>
          <div className={`relative w-full ${aspectCls}`}>
            <GameCoverArt
              gameId={id}
              title={title}
              compact={variant === 'compact'}
              className="h-full w-full"
            />
            <span
              className="absolute right-3 top-2.5 font-mono tabular-nums text-[11px] font-medium text-cream/75 bg-[#121110]/65 backdrop-blur-sm px-2 py-0.5 rounded-md border border-cream/10"
              aria-hidden="true"
            >
              {String(idx + 1).padStart(2, '0')}
            </span>
          </div>

          <div className={variant === 'compact' ? 'p-4 pb-3' : 'p-5 pb-3.5'}>
            <p
              className="text-[11px] font-semibold tracking-[0.06em] uppercase mb-1.5"
              style={{ color: visual.accent }}
            >
              {sub}
            </p>
            <h3
              className={`font-display font-semibold text-cream group-hover:text-gold transition-colors leading-snug mb-1.5 ${
                variant === 'hero'
                  ? 'text-2xl sm:text-[1.75rem]'
                  : variant === 'wide'
                    ? 'text-xl sm:text-[1.35rem]'
                    : 'text-lg'
              }`}
            >
              {title}
            </h3>
            <p className={`text-stone leading-relaxed ${variant === 'compact' ? 'text-xs line-clamp-2' : 'text-sm line-clamp-2'}`}>
              {desc}
            </p>
          </div>
        </div>

        <div className={variant === 'compact' ? 'px-4 pb-4 pt-2' : 'px-5 pb-5 pt-2.5'}>
          <div className="text-[11px] sm:text-xs text-stone/90 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 pb-3 border-b border-hairline tabular-nums">
            <span>{visual.players[L]}</span>
            <span aria-hidden="true" className="text-stone/45">·</span>
            <span>{visual.duration[L]}</span>
            {variant !== 'compact' && (
              <>
                <span aria-hidden="true" className="text-stone/45">·</span>
                <span>{visual.setup[L]}</span>
              </>
            )}
          </div>
          <div className="pt-3 flex items-center justify-between text-xs font-semibold">
            <span className="text-cream/90 group-hover:text-gold transition-colors">
              {t('homePlayCta')}
            </span>
            <ArrowRight
              size={14}
              className="text-stone group-hover:text-gold group-hover:translate-x-0.5 transition-all"
            />
          </div>
        </div>
      </Link>
    )
  }

  return (
    <div className="max-w-6xl mx-auto px-5 py-4 sm:py-6">
      {/* Compact Framed Editorial Studio Hero */}
      <section className="relative rounded-2xl overflow-hidden border border-hairline bg-[#161412] mb-7 sm:mb-9">
        <img
          src={assetUrl('images/hero-warm-studio.jpg')}
          alt="Soe seltskonnamängude stuudio"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-75"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(95deg, rgba(18,17,16,0.95) 0%, rgba(18,17,16,0.84) 48%, rgba(18,17,16,0.42) 100%)',
          }}
          aria-hidden="true"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(18,17,16,0.16) 0%, transparent 45%, rgba(18,17,16,0.72) 100%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 px-5 py-6 sm:px-8 sm:py-7 lg:py-8 grid lg:grid-cols-12 gap-5 lg:gap-8 items-center">
          <div className="lg:col-span-7">
            <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-gold mb-2">
              {counts.all} seltskonnamängu · TV ja telefonid
            </p>
            <h1
              className="font-display font-semibold text-cream leading-[1.08] tracking-tight mb-2.5 max-w-xl"
              style={{ fontSize: 'clamp(1.75rem, 3.2vw, 2.5rem)', textWrap: 'balance' }}
            >
              {t('homeTitle')}
            </h1>
            <p className="text-sm text-cream/75 leading-relaxed max-w-lg mb-4 line-clamp-2">
              {t('homeSubtitle')}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <a href="#mangud" className="btn-gold text-sm !py-2 !px-4 min-h-[40px]">
                <span>{t('homePlay')}</span>
                <ArrowRight size={15} />
              </a>
              <Link
                to={isLoggedIn ? '/dashboard' : '/login'}
                className="text-sm font-medium text-gold hover:text-cream transition-colors underline-offset-4 hover:underline"
              >
                {isLoggedIn ? 'Minu küsimustikud' : 'Logi sisse'}
              </Link>
              <Link
                to="/gallery"
                className="text-sm font-medium text-cream/85 hover:text-gold transition-colors underline-offset-4 hover:underline"
              >
                {t('galleryTitle')}
              </Link>
              <Link
                to="/playlist"
                className="text-sm font-medium text-stone hover:text-cream transition-colors underline-offset-4 hover:underline"
              >
                {t('navPlaylist')}
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <QuickJoinCard
              compact
              className="bg-[#161412]/88 backdrop-blur-md border-cream/15 shadow-2xl"
            />
          </div>
        </div>
      </section>

      {/* Bento Game Catalog */}
      <section id="mangud" className="scroll-mt-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-hairline mb-5">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-cream tracking-tight mb-1">
              {t('homeGamesFeatured')}
            </h2>
            <p className="text-sm text-stone">
              {t('homeGuestTruth')}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {/* Segmented filter tabs */}
            <div
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-surface border border-hairline overflow-x-auto no-scrollbar"
              role="tablist"
              aria-label="Mängude kategooriad"
            >
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 min-h-[34px] rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    activeTab === tab.id
                      ? 'bg-gold text-[#121110] font-semibold'
                      : 'text-stone hover:text-cream'
                  }`}
                >
                  {tab.label}{' '}
                  <span className={`font-mono tabular-nums ${activeTab === tab.id ? 'text-[#121110]/70' : 'text-stone/60'}`}>
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Search */}
            <div className="relative w-full sm:w-52 shrink-0">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Otsi mängu..."
                className="input-field !min-h-[40px] !py-1.5 !pl-8 !pr-8 text-xs"
                aria-label="Otsi mängu"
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
        </div>

        {filteredGames.length === 0 ? (
          <div className="py-16 text-center text-sm text-stone border border-dashed border-cream/15 rounded-2xl">
            Otsingule &ldquo;{searchQuery}&rdquo; ei leitud ühtegi mängu.
          </div>
        ) : isBentoMode ? (
          <div className="space-y-5">
            {/* Row 1: Flagship TV shows (7 + 5 asymmetric split) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 flex flex-col">
                {tvTopRow[0] && renderGameCard(tvTopRow[0], 0, 'hero')}
              </div>
              <div className="lg:col-span-5 flex flex-col [&>a]:flex-1">
                {tvTopRow[1] && renderGameCard(tvTopRow[1], 1, 'wide')}
              </div>
            </div>

            {/* Row 2: Secondary flagship photo games (3 equal columns) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {midRow.map((id, i) => renderGameCard(id, i + 2, 'wide'))}
            </div>

            {/* Row 3: Card & Party suite (5 compact editorial cards with bespoke SVG art) */}
            <div className="pt-2">
              <div className="flex items-baseline justify-between mb-3.5">
                <h3 className="font-display text-lg font-medium text-cream/90">
                  Kaardi- ja peomängud
                </h3>
                <span className="text-xs text-stone">
                  Kohe lauale või telefoni
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {bottomRow.map((id, i) => renderGameCard(id, i + 5, 'compact'))}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredGames.map((id, i) => renderGameCard(id, i, 'wide'))}
          </div>
        )}
      </section>
    </div>
  )
}
