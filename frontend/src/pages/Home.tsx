import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '@/i18n/I18nContext'
import { Search, ArrowRight } from 'lucide-react'
import type { GameType } from '@/lib/types'
import type { TranslationKey } from '@/i18n/translations'
import { assetUrl } from '@/lib/config'
import QuickJoinCard from '@/components/QuickJoinCard'

interface GameMeta {
  type: GameType
  category: 'shows' | 'party' | 'tabletop'
  players: string
  duration: string
  setup: string
}

const GAME_METAS: GameMeta[] = [
  {
    type: 'kuldvillak',
    category: 'shows',
    players: '2–6 tiimi',
    duration: '25–45 min',
    setup: 'TV ja buzzerid',
  },
  {
    type: 'miljonar',
    category: 'shows',
    players: '1 mängija + saal',
    duration: '15–30 min',
    setup: 'TV ja 4 õlekõrt',
  },
  {
    type: 'roosidesoda',
    category: 'shows',
    players: '2 tiimi',
    duration: '20–35 min',
    setup: 'TV ja helid',
  },
  {
    type: 'blitz',
    category: 'shows',
    players: '2–50+ mängijat',
    duration: '10–20 min',
    setup: 'Telefonid ja TV',
  },
  {
    type: 'kinnistu_deal',
    category: 'tabletop',
    players: '2–5 mängijat',
    duration: '15–35 min',
    setup: 'Telefonid ja laud',
  },
  {
    type: 'uno_flex',
    category: 'tabletop',
    players: '2–8 mängijat',
    duration: '10–25 min',
    setup: 'Telefonid ja laud',
  },
  {
    type: 'sonaseletus',
    category: 'party',
    players: '4+ mängijat',
    duration: '15–30 min',
    setup: 'Telefon või ekraan',
  },
  {
    type: 'ma_ei_ole_kunagi',
    category: 'party',
    players: '3–20+ mängijat',
    duration: '15–30 min',
    setup: 'Üks ekraan',
  },
  {
    type: 'viimane_pusti',
    category: 'party',
    players: '5–50+ mängijat',
    duration: '10–20 min',
    setup: 'Suur ekraan',
  },
  {
    type: 'tode_voi_tegu',
    category: 'party',
    players: '3–15 mängijat',
    duration: '15–40 min',
    setup: 'Üks telefon ringis',
  },
]

type CategoryTab = 'all' | 'shows' | 'party' | 'tabletop'

export default function Home() {
  const { t } = useI18n()
  const [activeTab, setActiveTab] = useState<CategoryTab>('all')
  const [searchQuery, setSearchQuery] = useState('')

  const counts = useMemo(
    () => ({
      all: GAME_METAS.length,
      shows: GAME_METAS.filter((g) => g.category === 'shows').length,
      party: GAME_METAS.filter((g) => g.category === 'party').length,
      tabletop: GAME_METAS.filter((g) => g.category === 'tabletop').length,
    }),
    []
  )

  const filteredGames = useMemo(() => {
    return GAME_METAS.filter((g) => {
      if (activeTab !== 'all' && g.category !== activeTab) return false
      if (!searchQuery.trim()) return true
      const q = searchQuery.toLowerCase()
      const title = t(`game_${g.type}` as TranslationKey).toLowerCase()
      const sub = t(`game_${g.type}_sub` as TranslationKey).toLowerCase()
      const desc = t(`game_${g.type}_desc` as TranslationKey).toLowerCase()
      return title.includes(q) || sub.includes(q) || desc.includes(q)
    })
  }, [activeTab, searchQuery, t])

  const tabs: { id: CategoryTab; label: string; count: number }[] = [
    { id: 'all', label: 'Kõik', count: counts.all },
    { id: 'shows', label: 'Telesaated', count: counts.shows },
    { id: 'party', label: 'Peomängud', count: counts.party },
    { id: 'tabletop', label: 'Kaardimängud', count: counts.tabletop },
  ]

  return (
    <div className="max-w-6xl mx-auto px-5 py-8 sm:py-12">
      {/* Framed Editorial Hero */}
      <section className="relative rounded-2xl overflow-hidden border border-white/[0.08] bg-[#0b1322] mb-10 sm:mb-14">
        <img
          src={assetUrl('images/hero-studio.jpg')}
          alt="Õhtumängude laud"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-75"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#070d18]/95 via-[#070d18]/80 to-[#070d18]/35"
          aria-hidden="true"
        />
        <div className="relative z-10 px-6 py-12 sm:px-12 sm:py-16 lg:py-20 grid lg:grid-cols-12 gap-8 lg:gap-10 items-end">
          <div className="lg:col-span-7">
            <p className="text-xs font-medium tracking-[0.14em] uppercase text-gold/90 mb-3">
              {counts.all} seltskonnamängu · TV ja telefonid
            </p>
            <h1
              className="font-display text-3xl sm:text-5xl font-bold text-white leading-[1.1] tracking-tight mb-4 max-w-xl"
              style={{ textWrap: 'balance' }}
            >
              {t('homeTitle')}
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-lg mb-7">
              {t('homeSubtitle')}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <a href="#mangud" className="btn-gold text-sm inline-flex items-center gap-2">
                {t('homePlay')}
                <ArrowRight size={15} />
              </a>
              <Link
                to="/gallery"
                className="text-sm font-medium text-slate-200 hover:text-gold transition-colors underline-offset-4 hover:underline"
              >
                {t('galleryTitle')}
              </Link>
              <Link
                to="/playlist"
                className="text-sm font-medium text-slate-400 hover:text-white transition-colors underline-offset-4 hover:underline"
              >
                {t('navPlaylist')}
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <QuickJoinCard compact className="bg-[#070d18]/85 backdrop-blur-md border-white/15" />
          </div>
        </div>
      </section>

      {/* Games Catalog */}
      <section id="mangud" className="scroll-mt-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-white/[0.08] mb-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-white tracking-tight mb-1">
              {t('homeGamesFeatured')}
            </h2>
            <p className="text-sm text-slate-400">
              {t('homeGuestTruth')}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {/* Segmented filter tabs */}
            <div
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0d1626] border border-white/[0.08] overflow-x-auto no-scrollbar"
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
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    activeTab === tab.id
                      ? 'bg-gold text-[#070d18] font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}{' '}
                  <span className={`tabular-nums ${activeTab === tab.id ? 'text-[#070d18]/70' : 'text-slate-500'}`}>
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Search */}
            <div className="relative w-full sm:w-52 shrink-0">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Otsi mängu..."
                className="input-field !py-1.5 !pl-8 !pr-7 text-xs"
                aria-label="Otsi mängu"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs"
                  aria-label="Tühjenda otsing"
                >
                  ×
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Clean airy grid */}
        {filteredGames.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400 border border-dashed border-white/10 rounded-xl">
            Otsingule &ldquo;{searchQuery}&rdquo; ei leitud ühtegi mängu.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {filteredGames.map((g, idx) => {
              const titleKey = `game_${g.type}` as TranslationKey
              const subKey = `game_${g.type}_sub` as TranslationKey
              const descKey = `game_${g.type}_desc` as TranslationKey
              return (
                <Link
                  key={g.type}
                  to={`/play/${g.type}`}
                  className="group rounded-xl bg-[#0d1626] hover:bg-[#111d31] border border-white/[0.08] hover:border-gold/45 p-6 flex flex-col justify-between transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2 mb-3">
                      <span className="text-xs font-medium text-gold/85">
                        {t(subKey)}
                      </span>
                      <span className="font-mono tabular-nums text-xs text-slate-500">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </div>

                    <h3 className="font-display text-xl font-bold text-white group-hover:text-gold transition-colors mb-2 leading-snug">
                      {t(titleKey)}
                    </h3>

                    <p className="text-sm text-slate-400 leading-relaxed line-clamp-2 mb-5">
                      {t(descKey)}
                    </p>
                  </div>

                  <div>
                    <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1 pb-4 border-b border-white/[0.06]">
                      <span>{g.players}</span>
                      <span aria-hidden="true">·</span>
                      <span>{g.duration}</span>
                      <span aria-hidden="true">·</span>
                      <span>{g.setup}</span>
                    </div>

                    <div className="pt-3.5 flex items-center justify-between text-xs font-medium">
                      <span className="text-gold group-hover:text-gold-hover transition-colors">
                        {t('homePlayCta')}
                      </span>
                      <ArrowRight
                        size={14}
                        className="text-slate-500 group-hover:text-gold group-hover:translate-x-0.5 transition-all"
                      />
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
