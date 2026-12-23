import PropertyCity, { StreetBuilding } from './PropertyDistrict'
import type { ActionKind, DealCard, PlayerBoard, PropColor } from './types'
import { COLOR_STYLE, SET_SIZE, rentForSet, RENT_BY_COUNT, HOUSE_RENT_BONUS, HOTEL_RENT_BONUS } from './types'
import {
  Coins,
  Sparkles,
  Home,
  KeyRound,
  Gift,
  Ban,
  ArrowLeftRight,
  Unlink,
  ScrollText,
  Hotel,
  CheckCircle2,
} from 'lucide-react'

export const ACTION_META: Record<
  ActionKind,
  {
    label: string
    hint: string
    detail: string
    Icon: typeof Sparkles
    surface: string
    accent: string
    badge: string
  }
> = {
  pass_go: {
    label: 'Mine edasi',
    hint: 'Võta +2 kaarti pakist',
    detail: 'Annab kohe kaks uut kaarti pakist sinu kätte.',
    Icon: ScrollText,
    surface: 'linear-gradient(155deg, #163a52 0%, #0b1b2b 58%, #071019 100%)',
    accent: '#38bdf8',
    badge: 'bg-sky-400/15 text-sky-200 border-sky-300/35',
  },
  rent: {
    label: 'Nõua üüri',
    hint: 'Ühe oma värvi järgi',
    detail: 'Vali üks oma kinnistuvärv ja nõua üüri ühelt või kõigilt vastastelt.',
    Icon: KeyRound,
    surface: 'linear-gradient(155deg, #4b3214 0%, #1e1710 60%, #0c0d11 100%)',
    accent: '#f5b942',
    badge: 'bg-amber-400/15 text-amber-200 border-amber-300/35',
  },
  debt: {
    label: 'Võlanõue',
    hint: 'Üks vastane maksab 5M',
    detail: 'Vali üks vastane — ta peab sulle maksma 5M pangast või kinnistutega.',
    Icon: Coins,
    surface: 'linear-gradient(155deg, #49380f 0%, #1c1910 60%, #0b0d11 100%)',
    accent: '#eab308',
    badge: 'bg-yellow-400/15 text-yellow-200 border-yellow-300/35',
  },
  birthday: {
    label: 'Sünnipäev!',
    hint: 'Kõik maksavad sulle 2M',
    detail: 'Iga teine mängija peab sulle maksma 2M.',
    Icon: Gift,
    surface: 'linear-gradient(155deg, #4b1d3f 0%, #1f1120 60%, #0c0b12 100%)',
    accent: '#f472b6',
    badge: 'bg-pink-400/15 text-pink-200 border-pink-300/35',
  },
  sly_deal: {
    label: 'Salakaup',
    hint: 'Varasta 1 vaba kinnistu',
    detail: 'Võta vastaselt üks kinnistu, mis ei kuulu täiskomplekti.',
    Icon: Unlink,
    surface: 'linear-gradient(155deg, #133b42 0%, #0b1c22 60%, #070f14 100%)',
    accent: '#22d3ee',
    badge: 'bg-cyan-400/15 text-cyan-200 border-cyan-300/35',
  },
  forced_deal: {
    label: 'Sunnitud tehing',
    hint: 'Vaheta 1 kinnistu',
    detail: 'Vaheta üks oma vaba kinnistu vastase vaba kinnistu vastu.',
    Icon: ArrowLeftRight,
    surface: 'linear-gradient(155deg, #242b57 0%, #11152c 60%, #080b16 100%)',
    accent: '#818cf8',
    badge: 'bg-indigo-400/15 text-indigo-200 border-indigo-300/35',
  },
  deal_breaker: {
    label: 'Tehingumurdja',
    hint: 'Varasta terve komplekt!',
    detail: 'Võta vastaselt terve valmis kinnistukomplekt koos maja ja hotelliga.',
    Icon: Sparkles,
    surface: 'linear-gradient(155deg, #3c1f5c 0%, #190e2b 60%, #0b0814 100%)',
    accent: '#c084fc',
    badge: 'bg-purple-400/20 text-purple-100 border-purple-300/45',
  },
  just_say_no: {
    label: 'Ei, aitäh!',
    hint: 'Tühista vastase käik',
    detail: 'Mängi kaitseks, et tühistada suunatud rünnak või nõue. Saab panna ka panka.',
    Icon: Ban,
    surface: 'linear-gradient(155deg, #511c27 0%, #220e15 60%, #0d080b 100%)',
    accent: '#fb7185',
    badge: 'bg-rose-400/20 text-rose-100 border-rose-300/45',
  },
  house: {
    label: 'Maja',
    hint: `Täiskomplektile · +${HOUSE_RENT_BONUS}M`,
    detail: `Lisa täiskomplektile (mitte raudteele/kommunaalile) maja: üür tõuseb +${HOUSE_RENT_BONUS}M.`,
    Icon: Home,
    surface: 'linear-gradient(155deg, #143f2d 0%, #0b1f18 60%, #07100e 100%)',
    accent: '#34d399',
    badge: 'bg-emerald-400/15 text-emerald-200 border-emerald-300/35',
  },
  hotel: {
    label: 'Hotell',
    hint: `Majaga komplektile · +${HOTEL_RENT_BONUS}M`,
    detail: `Lisa majaga komplektile hotell: üür tõuseb +${HOTEL_RENT_BONUS}M.`,
    Icon: Hotel,
    surface: 'linear-gradient(155deg, #123e42 0%, #0a1f24 60%, #061014 100%)',
    accent: '#2dd4bf',
    badge: 'bg-teal-400/15 text-teal-200 border-teal-300/35',
  },
}

export function CardFace({
  card,
  small,
  large,
  onClick,
  disabled,
  selected,
  targetable,
}: {
  card: DealCard
  small?: boolean
  large?: boolean
  onClick?: () => void
  disabled?: boolean
  selected?: boolean
  targetable?: boolean
}) {
  const size = large
    ? 'w-[7.4rem] h-[10.4rem] text-[0.8rem] sm:w-[8.35rem] sm:h-[11.6rem] sm:text-[0.86rem]'
    : small
      ? 'w-[5.35rem] h-[7.45rem] text-[0.64rem]'
      : 'w-[6.75rem] h-[9.35rem] text-[0.74rem]'

  const base =
    `group relative overflow-hidden rounded-[14px] border select-none transition-all duration-200 shrink-0 tabular-nums ${size} ` +
    (onClick && !disabled
      ? ' cursor-pointer hover:-translate-y-1.5 hover:shadow-[0_14px_28px_rgba(0,0,0,0.55)] active:scale-95 active:translate-y-0'
      : '') +
    (disabled ? ' opacity-40 pointer-events-none grayscale-[35%]' : '') +
    (selected
      ? ' ring-2 ring-[#d48a4e] border-[#d48a4e] -translate-y-1 shadow-[0_0_22px_rgba(223,186,88,0.45)] z-10'
      : targetable
        ? ' ring-2 ring-cyan-300 border-cyan-200 shadow-[0_0_20px_rgba(103,232,249,0.45)] z-10'
        : ' shadow-[0_8px_20px_rgba(0,0,0,0.42)]')

  // 1. MONEY CARD — tailored treasury bill
  if (card.kind === 'money') {
    const tone =
      card.value >= 10
        ? { bg: 'linear-gradient(155deg, #2e2411 0%, #17130a 58%, #0a0b0e 100%)', rim: '#d48a4e', ink: '#f8e5aa', badge: 'border-[#d48a4e]/50 bg-[#d48a4e]/15' }
        : card.value >= 5
          ? { bg: 'linear-gradient(155deg, #1b2847 0%, #0d1629 58%, #0e0d0c 100%)', rim: '#7aa7f7', ink: '#dce8ff', badge: 'border-blue-300/45 bg-blue-400/15' }
          : card.value >= 3
            ? { bg: 'linear-gradient(155deg, #133936 0%, #0a1f20 58%, #061012 100%)', rim: '#4dd4b0', ink: '#cbfaf0', badge: 'border-teal-300/45 bg-teal-400/15' }
            : { bg: 'linear-gradient(155deg, #143827 0%, #0a1e16 58%, #06100d 100%)', rim: '#58c98a', ink: '#d6f9e4', badge: 'border-emerald-300/45 bg-emerald-400/15' }

    return (
      <button
        type="button"
        disabled={disabled || !onClick}
        onClick={onClick}
        className={`${base} text-white`}
        style={{ background: tone.bg, borderColor: selected ? '#d48a4e' : `${tone.rim}88` }}
      >
        {/* Subtle inset hairline frame */}
        <div
          className="absolute inset-[5px] rounded-[10px] border pointer-events-none flex flex-col justify-between p-1.5"
          style={{ borderColor: `${tone.rim}44` }}
        >
          <div className="flex justify-between items-center font-black leading-none" style={{ color: tone.ink, fontSize: small ? '0.56rem' : '0.66rem' }}>
            <span>{card.value}M</span>
            <span className="opacity-45">KD</span>
          </div>
          <div className="flex justify-between items-center font-black leading-none" style={{ color: tone.ink, fontSize: small ? '0.56rem' : '0.66rem' }}>
            <span className="opacity-45">KD</span>
            <span>{card.value}M</span>
          </div>
        </div>

        {/* Center medallion */}
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-2 z-[1]">
          <div className={`flex items-center justify-center rounded-full border ${tone.badge} ${small ? 'w-8 h-8' : 'w-11 h-11'}`}>
            <span className={`font-display font-black leading-none ${small ? 'text-base' : 'text-2xl'}`} style={{ color: tone.ink }}>
              M
            </span>
          </div>
          <span
            className={`font-display font-black leading-none tracking-tight ${large ? 'text-[2.15rem]' : small ? 'text-xl' : 'text-3xl'}`}
            style={{ color: tone.ink }}
          >
            {card.value}
          </span>
          {!small && (
            <span className="text-[0.54rem] uppercase tracking-[0.2em] font-bold opacity-65" style={{ color: tone.ink }}>
              miljonit
            </span>
          )}
        </div>
      </button>
    )
  }

  // 2. PROPERTY CARD — title deed with full mini rent ladder
  if (card.kind === 'property') {
    const st = COLOR_STYLE[card.color]
    const rentSteps = (RENT_BY_COUNT[card.color] || []).slice(1)

    return (
      <button
        type="button"
        disabled={disabled || !onClick}
        onClick={onClick}
        className={`${base} text-white`}
        style={{
          background: 'linear-gradient(170deg, #162235 0%, #0d1522 65%, #070b12 100%)',
          borderColor: selected ? '#d48a4e' : targetable ? '#67e8f9' : 'rgba(255,255,255,0.2)',
        }}
      >
        {/* Top lacquer color header */}
        <div
          className={`absolute top-0 inset-x-0 flex items-center justify-between px-1.5 z-[2] ${small ? 'h-4' : 'h-5'}`}
          style={{ background: st.bg, borderBottom: '1px solid rgba(255,255,255,0.22)' }}
        >
          <span className="text-[0.54rem] font-black uppercase tracking-wider text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] truncate">
            {st.label}
          </span>
          <span className="text-[0.54rem] font-bold text-white/95 bg-black/30 rounded px-1 leading-tight">
            {SET_SIZE[card.color]} tk
          </span>
        </div>

        {/* Body */}
        <div className={`absolute inset-0 flex flex-col items-center justify-between z-[1] ${small ? 'px-1.5 pt-5 pb-1.5' : 'px-2 pt-6 pb-2'}`}>
          {/* Architectural emblem */}
          <div
            className={`rounded-lg flex items-center justify-center border border-white/10 ${small ? 'w-10 h-10' : large ? 'w-14 h-14' : 'w-12 h-12'}`}
            style={{ background: `linear-gradient(150deg, ${st.bg}33 0%, rgba(4,8,15,0.55) 100%)` }}
          >
            <StreetBuilding color={card.color} />
          </div>

          {/* Street name */}
          <span className={`font-bold leading-[1.15] text-center line-clamp-2 text-slate-50 ${small ? 'text-[0.62rem]' : 'text-[0.8em]'}`}>
            {card.name}
          </span>

          {/* Bottom rent ladder + value */}
          <div className="w-full pt-1 border-t border-white/12 flex items-center justify-between gap-1">
            {small ? (
              <span className="text-[0.52rem] font-semibold text-emerald-300/95">
                {rentSteps[0]}–{rentSteps[rentSteps.length - 1]}M
              </span>
            ) : (
              <div className="flex items-center gap-[3px] min-w-0">
                {rentSteps.map((r, idx) => (
                  <span
                    key={idx}
                    className={`px-1 py-[1px] rounded text-[0.52rem] font-bold leading-none ${
                      idx === rentSteps.length - 1
                        ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-300/35'
                        : 'bg-white/8 text-white/75'
                    }`}
                  >
                    {r}
                  </span>
                ))}
              </div>
            )}
            <span className={`font-display font-black text-[#d48a4e] leading-none shrink-0 ${small ? 'text-[0.68rem]' : 'text-[0.82rem]'}`}>
              {card.value}M
            </span>
          </div>
        </div>
      </button>
    )
  }

  // 3. ACTION CARD — clean satin card with crisp accent
  const meta = ACTION_META[card.action]
  const Icon = meta.Icon

  return (
    <button
      type="button"
      disabled={disabled || !onClick}
      onClick={onClick}
      className={`${base} text-white`}
      style={{
        background: meta.surface,
        borderColor: selected ? '#d48a4e' : `${meta.accent}70`,
      }}
    >
      {/* Top accent hairline */}
      <div className="absolute top-0 inset-x-0 h-[3px]" style={{ background: meta.accent }} />

      {/* Header row */}
      <div className="absolute top-1.5 inset-x-2 flex justify-between items-center text-[0.52rem] font-bold uppercase tracking-wider text-white/60 z-[2]">
        <span>{small ? 'Käik' : 'Tegevus'}</span>
        <span className="text-[#d48a4e] font-display font-black text-[0.68rem]">{card.value}M</span>
      </div>

      {/* Main emblem & copy */}
      <div className={`absolute inset-0 flex flex-col items-center justify-center gap-1.5 z-[1] ${small ? 'p-1.5 pt-4' : 'p-2 pt-5'}`}>
        <div className={`rounded-xl border flex items-center justify-center ${meta.badge} ${small ? 'w-8 h-8' : large ? 'w-12 h-12' : 'w-10 h-10'}`}>
          <Icon size={large ? 24 : small ? 15 : 19} strokeWidth={2.2} />
        </div>
        <span className={`font-extrabold leading-[1.12] text-center line-clamp-2 text-white ${small ? 'text-[0.64rem]' : 'text-[0.88em]'}`}>
          {meta.label}
        </span>
        {!small && (
          <span className="text-[0.58rem] text-white/75 text-center leading-tight px-0.5 line-clamp-2">
            {meta.hint}
          </span>
        )}
      </div>
    </button>
  )
}

/** Full property set strip — readable street names + rent preview + complete badge */
export function PropertySetRow({
  color,
  cards,
  building,
  highlight,
  onClick,
  showRent,
  owner,
}: {
  color: PropColor
  cards: DealCard[]
  building?: 'house' | 'hotel'
  highlight?: boolean
  onClick?: () => void
  showRent?: boolean
  owner?: PlayerBoard
}) {
  if (!cards.length) return null
  const st = COLOR_STYLE[color]
  const need = SET_SIZE[color]
  const done = cards.length >= need
  const rent = owner ? rentForSet(owner, color) : 0
  const Tag = onClick ? 'button' : 'div'

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`relative w-full text-left rounded-xl border overflow-hidden transition-all duration-150 tabular-nums ${
        highlight
          ? 'ring-2 ring-[#d48a4e] border-[#d48a4e] shadow-[0_0_18px_rgba(223,186,88,0.35)]'
          : done
            ? 'border-[#d48a4e]/60 bg-[#0e1726]'
            : 'border-white/12 bg-[#0a1220] hover:border-white/25'
      } ${onClick ? 'cursor-pointer active:scale-[0.99]' : ''}`}
    >
      <div className="h-[3px] w-full" style={{ background: st.bg }} />

      <div className="px-3 py-2 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ background: st.bg }} />
            <span className="text-xs font-extrabold uppercase tracking-wider text-white">
              {st.label}
            </span>
            {done && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#d48a4e]/20 text-[#d48a4e] text-[0.62rem] font-bold">
                <CheckCircle2 size={10} /> Täis
              </span>
            )}
            {building === 'house' && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[0.62rem] font-bold">
                Maja +{HOUSE_RENT_BONUS}M
              </span>
            )}
            {building === 'hotel' && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[0.62rem] font-bold">
                Hotell +{HOTEL_RENT_BONUS}M
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className={`text-xs font-black ${done ? 'text-[#d48a4e]' : 'text-white/75'}`}>
              {cards.length}/{need}
            </span>
            {showRent && rent > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[0.68rem] font-bold">
                {rent}M
              </span>
            )}
          </div>
        </div>

        <div className="text-xs font-medium text-white/80 leading-snug truncate">
          {cards
            .map((c) => (c.kind === 'property' ? c.name : ''))
            .filter(Boolean)
            .join(' · ')}
        </div>
      </div>
    </Tag>
  )
}

export function PlayerTableBoard({
  player,
  compact,
}: {
  player: PlayerBoard
  compact?: boolean
}) {
  return <PropertyCity player={player} compact={compact} />
}

export function PropPile({
  color,
  cards,
  building,
}: {
  color: PropColor
  cards: DealCard[]
  building?: 'house' | 'hotel'
}) {
  const need = SET_SIZE[color]
  const n = cards.length
  const done = n >= need
  const st = COLOR_STYLE[color]

  return (
    <div
      className={`relative rounded-lg border px-2 py-1 min-w-[3.4rem] text-center tabular-nums ${
        done ? 'border-[#d48a4e]/70 bg-[#d48a4e]/10' : 'border-white/15 bg-black/35'
      }`}
      title={`${st.label} ${n}/${need}`}
    >
      <div className="h-[2px] w-full rounded-full mb-1" style={{ background: st.bg }} />
      <div className="text-[0.55rem] font-bold uppercase tracking-wider text-white/75 leading-none mb-0.5">
        {st.label.slice(0, 4)}
      </div>
      <div className={`font-display font-black text-sm leading-none ${done ? 'text-[#d48a4e]' : 'text-white'}`}>
        {n}/{need}
      </div>
      {building && (
        <div className="text-[0.58rem] mt-0.5 font-bold text-emerald-300 leading-none">
          {building === 'hotel' ? 'Hotell' : 'Maja'}
        </div>
      )}
    </div>
  )
}

export function ColorProgressGrid({ player }: { player: PlayerBoard }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {(Object.keys(SET_SIZE) as PropColor[]).map((c) => (
        <PropPile
          key={c}
          color={c}
          cards={player.props[c] || []}
          building={player.buildings?.[c]}
        />
      ))}
    </div>
  )
}

export function BankStrip({ bank }: { bank: DealCard[] }) {
  if (!bank.length) {
    return <p className="text-white/35 text-xs">Pank tühi</p>
  }

  const sorted = [...bank].sort((a, b) => a.value - b.value)
  const total = bank.reduce((acc, c) => acc + c.value, 0)

  return (
    <div className="flex flex-wrap gap-1.5 items-center tabular-nums">
      {sorted.map((c, i) => (
        <span
          key={`${c.id}-${i}`}
          className={`inline-flex items-center justify-center min-w-[2.1rem] h-7 px-1.5 rounded-md border text-xs font-black ${
            c.value >= 10
              ? 'border-[#d48a4e]/55 bg-[#d48a4e]/15 text-[#f4df9e]'
              : 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200'
          }`}
        >
          {c.value}M
        </span>
      ))}
      <span className="text-xs font-bold text-emerald-300 ml-1">= {total}M</span>
    </div>
  )
}
