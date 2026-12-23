import { useRef } from 'react'
import DealTableEffects from './DealTableEffects'
import DealCardFlight from './DealCardFlight'
import { Coins, Crown, Landmark, Layers, Check } from 'lucide-react'
import type { KinnistuDealState, PlayerBoard, PropColor } from './types'
import { SET_SIZE, COLOR_STYLE, bankTotal, completeSets, rentForSet } from './types'
import { CardFace } from './DealCards'

function Seat({
  player,
  index,
  state,
  selectable,
  onSelect,
  own,
}: {
  player: PlayerBoard
  index: number
  state: KinnistuDealState
  selectable?: boolean
  onSelect?: () => void
  own?: boolean
}) {
  const active = index === state.current && state.phase !== 'over'
  const winner = index === state.winner && state.phase === 'over'
  const winSets = state.packData?.winSets ?? 3
  const sets = completeSets(player)
  const bank = bankTotal(player)
  const Tag = selectable ? 'button' : 'div'
  const accentColors = ['#d48a4e', '#38bdf8', '#34d399', '#f472b6', '#a78bfa']
  const seatAccent = accentColors[index % accentColors.length]

  return (
    <Tag
      type={selectable ? 'button' : undefined}
      onClick={onSelect}
      data-deal-seat={index}
      className={`arena-seat tabular-nums ${active ? 'seat-active' : ''} ${winner ? 'seat-winner' : ''} ${selectable ? 'arena-target' : ''} ${own ? 'seat-own' : ''}`}
    >
      <span
        className="arena-portrait"
        style={{ '--seat-accent': seatAccent } as React.CSSProperties}
      >
        <b>{player.name.slice(0, 1).toUpperCase() || '?'}</b>
        {winner && (
          <span className="arena-crown-badge" aria-label="Võitja">
            <Crown size={12} />
          </span>
        )}
      </span>

      <span className="arena-seat-info">
        <strong className="flex items-center gap-1.5">
          <span className="truncate">{player.name}</span>
          {own && <span className="text-[10px] font-sans font-semibold text-white/45 uppercase tracking-wider shrink-0">(Sina)</span>}
          {selectable && (
            <span className="text-[10px] font-sans font-bold text-cyan-200 uppercase tracking-wider shrink-0">
              · Vali
            </span>
          )}
        </strong>
        <span className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
            <Coins size={12} /> {bank}M
          </span>
          <span className="inline-flex items-center gap-1 text-[#d48a4e] font-semibold">
            {Array.from({ length: winSets }, (_, n) => (
              <i key={n} className={`arena-set-pip ${n < sets ? 'pip-filled' : ''}`} />
            ))}
            <span>{sets}/{winSets}</span>
          </span>
        </span>
      </span>

      <div className="ml-auto flex items-center gap-3 shrink-0">
        {active && (
          <span className="arena-turn-gems" aria-label={`${state.playsLeft} kaardikäiku alles`}>
            {[0, 1, 2].map((n) => (
              <i key={n} className={n < state.playsLeft ? 'gem-lit' : ''} />
            ))}
          </span>
        )}
        <span className="arena-hand-count" title={`${player.hand.length} kaarti käes`}>
          <span className="mini-card-back" />
          <span>{player.hand.length}</span>
        </span>
      </div>
    </Tag>
  )
}

export default function DealArena({
  state,
  viewer,
  busy = false,
  targetMode = false,
  onTarget,
  onProperty,
  propertyIds = [],
  onColor,
  colors = [],
  targetIndices,
}: {
  targetIndices?: number[]
  state: KinnistuDealState
  viewer?: number
  busy?: boolean
  targetMode?: boolean
  onTarget?: (index: number) => void
  onProperty?: (id: string) => void
  propertyIds?: string[]
  onColor?: (color: PropColor) => void
  colors?: PropColor[]
}) {
  const arena = useRef<HTMLDivElement>(null)
  const focus = viewer ?? (state.phase === 'over' ? state.winner ?? 0 : state.current)

  function lane(player: PlayerBoard, index: number, own = false) {
    const used = (Object.keys(SET_SIZE) as PropColor[]).filter((c) => (player.props[c] || []).length > 0)
    const threatened = (state.pending?.responseIndex ?? state.pending?.target) === index
    const canTargetSeat = !busy && targetMode && viewer !== index && (targetIndices == null || targetIndices.includes(index))
    const bankCount = player.bank.length

    return (
      <section
        key={player.token}
        data-deal-lane={index}
        className={`arena-player-lane ${own ? 'arena-home-lane' : ''} ${threatened ? 'lane-threatened' : ''}`}
      >
        <Seat
          player={player}
          index={index}
          state={state}
          own={own && viewer != null}
          selectable={canTargetSeat}
          onSelect={() => onTarget?.(index)}
        />

        <div className="arena-property-row">
          {!used.length && (
            <div className="arena-empty-slot">
              <Landmark size={20} className="opacity-50" />
              <span>Kinnistud mängitakse siia</span>
            </div>
          )}

          {used.map((color) => {
            const cards = player.props[color] || []
            const done = cards.length >= SET_SIZE[color]
            const canPickColor = !busy && own && colors.includes(color)
            const building = player.buildings?.[color]

            return (
              <div
                key={color}
                className={`arena-set ${done ? 'arena-set-complete' : ''}`}
                style={{ '--set-color': COLOR_STYLE[color].bg } as React.CSSProperties}
              >
                {done && (
                  <span className="arena-complete-pill">
                    <Check size={10} strokeWidth={3} /> Täis
                  </span>
                )}

                <div className="arena-set-cards">
                  {cards.map((card, i) => {
                    const pickable = !busy && propertyIds.includes(card.id)
                    return (
                      <div
                        key={card.id}
                        data-deal-card={card.id}
                        className={`arena-property-card ${pickable ? 'arena-card-pickable' : ''}`}
                        style={{ '--card-tilt': `${(i - (cards.length - 1) / 2) * 2.5}deg` } as React.CSSProperties}
                      >
                        <CardFace
                          card={card}
                          small
                          targetable={pickable}
                          onClick={pickable ? () => onProperty?.(card.id) : undefined}
                        />
                      </div>
                    )
                  })}
                </div>

                <button
                  type="button"
                  disabled={!canPickColor}
                  onClick={() => onColor?.(color)}
                  className={`arena-set-label tabular-nums ${canPickColor ? 'arena-target' : ''}`}
                >
                  <span className="flex items-center gap-1">
                    <i className="w-2 h-2 rounded-full inline-block shrink-0" style={{ background: COLOR_STYLE[color].bg }} />
                    {COLOR_STYLE[color].label} {cards.length}/{SET_SIZE[color]}
                  </span>
                  <strong>{rentForSet(player, color)}M üür</strong>
                </button>

                {building && (
                  <span className="arena-building-medal">
                    {building === 'hotel' ? 'Hotell' : 'Maja'}
                  </span>
                )}
              </div>
            )
          })}
        </div>

        {/* Subtle opponent bank pill readout on public lanes */}
        {!own && bankCount > 0 && (
          <div className="arena-bank-footer tabular-nums">
            <span className="text-white/40 uppercase tracking-wider text-[10px] font-semibold">
              Pank ({bankCount} {bankCount === 1 ? 'kaart' : 'kaarti'})
            </span>
            <span className="text-emerald-300 font-bold text-xs">{bankTotal(player)}M</span>
          </div>
        )}
      </section>
    )
  }

  return (
    <div ref={arena} className="card-arena deal-arena">
      <DealTableEffects arena={arena} state={state} aiming={targetMode} />
      <DealCardFlight event={state.lastEvent} arena={arena} />

      <div className="arena-opponents">
        {state.players.map((p, i) => (i === focus ? null : lane(p, i)))}
      </div>

      <div className="arena-table-line tabular-nums">
        <span className="arena-deck" aria-label={`${state.deck.length} kaarti pakis`}>
          <Layers size={14} className="mx-auto mb-0.5 opacity-80" />
          <strong>{state.deck.length}</strong>
          <small>pakis</small>
        </span>

        <div className="arena-moment">
          <strong>
            {state.phase === 'over'
              ? `${state.players[state.winner ?? 0]?.name} võitis!`
              : state.log[0] || 'Kogu kinnistukomplekte'}
          </strong>
          <span>
            Käik {(state.turnCount ?? 0) + 1} · maas {state.discard.length}
          </span>
        </div>

        <span className="arena-discard" aria-label={`Viimane mahapandud kaart`}>
          {state.discard.length ? (
            <CardFace card={state.discard[state.discard.length - 1]} small />
          ) : (
            <span className="arena-discard-empty">—</span>
          )}
        </span>
      </div>

      {state.players[focus] && lane(state.players[focus], focus, true)}
    </div>
  )
}
