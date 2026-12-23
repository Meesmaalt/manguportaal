import DealTurnStatus from './DealTurnStatus'
import DealArena from './DealArena'
import { useEffect, useMemo, useRef } from 'react'
import type { KinnistuDealState } from './types'
import { COLOR_STYLE, completeSets, bankTotal, actionLabel } from './types'
import DealActionTheater from './DealActionTheater'
import { confettiBurst } from '@/lib/confettiBurst'
import { playFx } from '@/lib/audio'
import { Landmark, Trophy, Coins, Swords, Crown } from 'lucide-react'

/**
 * Full-screen TV / living-room spectator view.
 * No private hands, no clutter — crisp scoreboard, dramatic move banner, spacious tabletop.
 */
export default function KinnistuDealTv({
  state,
  sessionCode,
}: {
  state: KinnistuDealState
  sessionCode?: string
}) {
  const { players, phase, current, log, winner, playsLeft, pending, payFrom, payAmount } = state
  const winSets = state.packData?.winSets ?? 3
  const code = sessionCode || state.code || ''
  const lastConfettiRef = useRef<number | undefined>(state.confettiAt)
  const prevPhaseRef = useRef(phase)

  const ranked = useMemo(() => {
    const scored = players.map((p, i) => ({
      p,
      i,
      sets: completeSets(p),
      bank: bankTotal(p),
      score: completeSets(p) * 1000 + bankTotal(p),
    }))
    const maxScore = scored.reduce((m, x) => Math.max(m, x.score), 0)
    return scored
      .sort((a, b) => b.score - a.score)
      .map((item) => ({ ...item, isLeader: maxScore > 0 && item.score === maxScore }))
  }, [players])

  useEffect(() => {
    if (phase === 'over' && state.confettiAt && state.confettiAt !== lastConfettiRef.current) {
      lastConfettiRef.current = state.confettiAt
      confettiBurst({ particleCount: 160, spread: 90, y: 0.55 })
      playFx('victory', { prefer: 'deal_win' })
    }
  }, [phase, state.confettiAt])

  useEffect(() => {
    const prev = prevPhaseRef.current
    prevPhaseRef.current = phase
    if (prev === phase) return
    if (phase === 'pay') playFx('tick')
    if (phase === 'defend') playFx('deal_shield')
  }, [phase])

  const headline = useMemo(() => {
    if (phase === 'lobby') return { title: 'Ootame mängijaid…', sub: 'Skanni oma QR-kood telefonis', tone: 'muted' as const }
    if (phase === 'over' && winner != null)
      return { title: `${players[winner]?.name} võitis!`, sub: `${completeSets(players[winner])} / ${winSets} komplekti · pank ${bankTotal(players[winner])}M`, tone: 'win' as const }
    if (phase === 'pay' && payFrom != null)
      return {
        title: `${players[payFrom]?.name} maksab ${payAmount}M`,
        sub: pending?.from != null ? `saaja: ${players[pending.from]?.name}` : '',
        tone: 'pay' as const,
      }
    if (phase === 'defend' && pending?.target != null)
      return {
        title: `${players[pending.responseIndex ?? pending.target]?.name} vastab`,
        sub: `${players[pending.from]?.name}: ${actionLabel(pending.action)}`,
        tone: 'danger' as const,
      }
    if (phase === 'pick_target' && pending)
      return {
        title: `${players[pending.from]?.name}`,
        sub: `${actionLabel(pending.action)}${pending.color ? ` · ${COLOR_STYLE[pending.color].label}` : ''} — valib vastast`,
        tone: 'action' as const,
      }
    if (phase === 'pick_rent_color' && pending)
      return {
        title: `${players[pending.from]?.name}`,
        sub: pending.action === 'rent' ? 'Valib üüri värvi' : `Valib komplekti (${actionLabel(pending.action)})`,
        tone: 'action' as const,
      }
    if (phase === 'pick_property' && pending)
      return {
        title: `${players[pending.from]?.name}`,
        sub: 'Valib kinnistut',
        tone: 'action' as const,
      }
    if (phase === 'discard_hand')
      return {
        title: `${players[current]?.name}`,
        sub: 'Valib üleliigseid kaarte',
        tone: 'action' as const,
      }
    if (phase === 'turn')
      return {
        title: `Käik: ${players[current]?.name}`,
        sub: `Veel ${playsLeft} käiku · pakis ${state.deck?.length ?? 0} kaarti`,
        tone: 'turn' as const,
      }
    return { title: 'Kinnistu Deal', sub: '', tone: 'muted' as const }
  }, [phase, players, current, playsLeft, pending, payFrom, payAmount, winner, state.deck, winSets])

  const toneClass =
    headline.tone === 'win'
      ? 'border-[#d48a4e]/70 bg-[#1a1812]/90'
      : headline.tone === 'pay'
        ? 'border-emerald-400/45 bg-[#0b1f1c]/90'
        : headline.tone === 'danger'
          ? 'border-rose-400/45 bg-[#201018]/90'
          : headline.tone === 'action'
            ? 'border-amber-400/45 bg-[#1b1710]/90'
            : headline.tone === 'turn'
              ? 'border-[#d48a4e]/35 bg-[#0d1726]/90'
              : 'border-white/12 bg-[#181513]/85'

  return (
    <div className="min-h-screen deal-tv deal-table-surface text-white px-3 md:px-6 py-4 md:py-5 flex flex-col tabular-nums">
      <DealActionTheater event={state.lastEvent} />

      {/* Top bar */}
      <div className="flex items-center justify-between gap-3 mb-3 max-w-[1600px] mx-auto w-full">
        <div className="flex items-center gap-2.5 text-[#d48a4e] font-display font-black text-xl md:text-2xl tracking-tight">
          <Landmark size={24} />
          Kinnistu Deal
        </div>
        <div className="flex items-center gap-4 text-xs md:text-sm text-white/55">
          <span>
            Võiduks <strong className="text-[#d48a4e]">{winSets}</strong> komplekti
          </span>
          {code && (
            <span className="font-mono tracking-[0.2em] text-white/80">
              Kood: <strong className="text-white">{code}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Hero moment — single clear focus without duplicating the board log */}
      <div className={`max-w-[1600px] mx-auto w-full rounded-2xl border ${toneClass} px-5 py-3 md:px-8 md:py-4 mb-3.5 text-center`}>
        <div className="inline-flex items-center justify-center gap-3">
          {headline.tone === 'win' && <Trophy className="text-[#d48a4e]" size={30} />}
          {headline.tone === 'pay' && <Coins className="text-emerald-300" size={26} />}
          {headline.tone === 'danger' && <Swords className="text-rose-300" size={26} />}
          <h1 className="font-display font-black text-2xl sm:text-3xl md:text-4xl leading-tight tracking-tight text-white">
            {headline.title}
          </h1>
        </div>
        {headline.sub && (
          <p className="mt-1 text-sm md:text-lg text-white/65 font-medium">{headline.sub}</p>
        )}
      </div>

      {/* Tie-aware scoreboard */}
      {phase !== 'lobby' && (
        <div className="deal-tv-scoreboard max-w-[1600px] mx-auto w-full" aria-label="Edetabel">
          {ranked.map(({ p, i, sets, bank, isLeader }) => (
            <div
              key={p.token}
              className={`deal-tv-score ${isLeader ? 'deal-tv-score-lead' : ''} ${i === current && phase !== 'over' ? 'deal-tv-score-turn' : ''}`}
            >
              <strong className="flex items-center gap-1.5">
                {isLeader && <Crown size={15} className="text-[#d48a4e]" />}
                <span>{p.name}</span>
              </strong>
              <span className="deal-tv-pips" aria-label={`${sets} / ${winSets} komplekti`}>
                {Array.from({ length: winSets }, (_, n) => (
                  <i key={n} className={n < sets ? 'pip-on' : ''} />
                ))}
              </span>
              <span className="deal-tv-bank">
                <Coins size={14} /> {bank}M
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="max-w-[1600px] mx-auto w-full">
        <DealTurnStatus state={state} />
        <DealArena state={state} />
      </div>

      {/* Event rail */}
      {phase !== 'lobby' && log.length > 1 && (
        <div className="max-w-[1600px] mx-auto w-full mt-4 flex flex-wrap justify-center gap-2 text-xs md:text-sm">
          {log.slice(1, 5).map((line, i) => (
            <span key={i} className="px-3 py-1 rounded-lg bg-white/[0.04] border border-white/8 text-white/60">
              {line}
            </span>
          ))}
        </div>
      )}

      {phase === 'lobby' && (
        <p className="text-center text-white/45 text-sm md:text-base mt-8">
          Mängijad on telefonis · teler näitab avalikku lauda
        </p>
      )}
    </div>
  )
}
