import DealTurnStatus from './DealTurnStatus'
import { useDealTurnClock } from './useDealTurnClock'
import DealArena from './DealArena'
import { useState, useEffect, useRef, useMemo } from 'react'
import type { KinnistuDealState } from './types'
import { completeSets, bankTotal, makeToken, actionLabel } from './types'
import { emptyPlayer, startGame, endTurn, resolvePay, skipDefend, hostMoveProperty } from './logic'
import { CardFace } from './DealCards'
import DealActionTheater from './DealActionTheater'
import { playFx } from '@/lib/audio'
import { shareSessionLinks } from '@/lib/stats'
import SessionCodeBadge from '@/components/SessionCodeBadge'
import GameToolbar from '@/components/GameToolbar'
import { appUrl } from '@/lib/config'
import { Landmark, Copy, Check, UserPlus, Play, SkipForward, Trophy, Tv, ExternalLink, Eye, EyeOff, Wrench, Trash2 } from 'lucide-react'
import { confettiBurst } from '@/lib/confettiBurst'

type Props = {
  state: KinnistuDealState
  update: (p: Partial<KinnistuDealState> | ((s: KinnistuDealState) => KinnistuDealState)) => void
  isHost?: boolean
  sessionId?: string
  receiveState?: (s: KinnistuDealState) => void
  sessionCode?: string
}

export default function KinnistuDealGame({ state, update, isHost = true, sessionCode, sessionId, receiveState }: Props) {
  const clockError = useDealTurnClock(state, sessionId, receiveState, isHost)
  const { players, phase, current, log, winner, deck, playsLeft } = state
  const winSets = state.packData?.winSets ?? 3
  const code = sessionCode || state.code || ''
  const [copied, setCopied] = useState<string | null>(null)
  const [repairFrom, setRepairFrom] = useState(0)
  const [repairTo, setRepairTo] = useState(1)
  const [repairCard, setRepairCard] = useState('')
  const [showRepair, setShowRepair] = useState(false)
  const [showPeek, setShowPeek] = useState(false)
  const lastConfettiRef = useRef<number | undefined>(state.confettiAt)

  useEffect(() => {
    if (phase === 'over' && state.confettiAt && state.confettiAt !== lastConfettiRef.current) {
      lastConfettiRef.current = state.confettiAt
      confettiBurst({ particleCount: 140, spread: 75, y: 0.65 })
    }
  }, [phase, state.confettiAt])

  // Hide host hand peek whenever active player changes so nobody sees spoilers
  useEffect(() => {
    setShowPeek(false)
  }, [current, phase])

  const rankedPlayers = useMemo(() => {
    return players
      .map((p, i) => {
        const sets = completeSets(p)
        const bank = bankTotal(p)
        const propCount = Object.values(p.props || {}).reduce((acc, arr) => acc + (arr?.length ?? 0), 0)
        return { p, i, sets, bank, propCount, isWinner: winner === i }
      })
      .sort((a, b) => {
        if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1
        if (b.sets !== a.sets) return b.sets - a.sets
        if (b.bank !== a.bank) return b.bank - a.bank
        return b.propCount - a.propCount
      })
  }, [players, winner])

  function copyLink(token: string) {
    const url = appUrl(`/deal/${code}/${token}`)
    navigator.clipboard.writeText(url).then(() => {
      setCopied(token)
      setTimeout(() => setCopied(null), 2000)
    }).catch(() => {})
  }

  function addPlayer() {
    if (!isHost || phase !== 'lobby' || players.length >= 5) return
    update({
      players: [...players, emptyPlayer(`Mängija ${players.length + 1}`)],
    })
  }

  function removePlayer(i: number) {
    if (!isHost || phase !== 'lobby' || players.length <= 2) return
    update({ players: players.filter((_, idx) => idx !== i) })
  }

  function rename(i: number, name: string) {
    if (!isHost) return
    update({
      players: players.map((p, idx) => (idx === i ? { ...p, name } : p)),
    })
  }

  function doStart() {
    if (!isHost) return
    update((s) => startGame(s))
  }

  function doEndTurn() {
    if (!isHost || phase !== 'turn') return
    playFx('reveal', { prefer: 'deal_play' })
    update((s) => endTurn(s))
  }

  function hostForcePay() {
    if (!isHost || phase !== 'pay') return
    playFx('correct', { prefer: 'deal_play' })
    update((s) => resolvePay(s))
  }

  function hostSkipDefend() {
    if (!isHost || phase !== 'defend' || state.pending?.target == null) return
    playFx('tick', { prefer: 'deal_rent' })
    update((s) => skipDefend(s, s.pending!.responseIndex ?? s.pending!.target!))
  }

  function hostCancelPending() {
    if (!isHost || phase === 'lobby' || phase === 'turn' || phase === 'discard_hand' || phase === 'over') return
    playFx('wrong', { prefer: 'deal_rent' })
    update({
      phase: 'turn',
      pending: null,
      payFrom: undefined,
      payAmount: undefined,
      paySelected: [],
      log: [`Host tühistas poolelioleva tegevuse`, ...log].slice(0, 16),
    })
  }

  function resetLobby() {
    if (!isHost) return
    update({
      phase: 'lobby',
      deck: [],
      discard: [],
      current: 0,
      playsLeft: 0,
      turnCount: 0,
      turnEndAt: undefined,
      lastEvent: null,
      payFrom: undefined,
      payAmount: undefined,
      paySelected: [],
      pending: null,
      winner: undefined,
      confettiAt: undefined,
      coachDismissed: false,
      players: players.map((p) => ({
        ...p,
        token: p.token || makeToken(),
        hand: [],
        buildings: {},
        bank: [],
        props: {},
      })),
      log: [],
    })
  }

  return (
    <div className="max-w-6xl mx-auto px-2 md:px-4 pb-10">
      <DealActionTheater event={state.lastEvent} />
      {isHost && <SessionCodeBadge code={code} />}

      {/* Header */}
      <div className="text-center mb-5">
        <div className="inline-flex items-center gap-2.5 text-[#d48a4e] font-display text-2xl md:text-3xl font-black tracking-tight">
          <Landmark size={26} /> Kinnistu Deal
        </div>
        <p className="text-white/50 text-sm mt-1 tabular-nums">
          Kogu {winSets} kinnistukomplekti · igaüks mängib oma telefonis
        </p>
      </div>

      {/* Host Toolbar */}
      {isHost && (
        <GameToolbar
          onReset={resetLobby}
          extra={
            phase === 'lobby' ? (
              <div className="flex items-center gap-2">
                <button type="button" className="btn-outline text-xs flex items-center gap-1" onClick={addPlayer} disabled={players.length >= 5}>
                  <UserPlus size={14} /> Lisa mängija
                </button>
                {code && (
                  <a
                    href={appUrl(`/ekraan/${code}`)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-outline text-xs flex items-center gap-1 border-[#d48a4e]/40 text-[#d48a4e]"
                  >
                    <Tv size={13} /> TV ekraan
                  </a>
                )}
              </div>
            ) : phase !== 'over' ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {phase === 'turn' && (
                  <button type="button" className="btn-gold text-xs flex items-center gap-1 font-bold" onClick={doEndTurn}>
                    <SkipForward size={14} /> Lõpeta käik
                  </button>
                )}
                {phase === 'pay' && (
                  <button type="button" className="btn-gold text-xs font-bold" onClick={hostForcePay}>
                    Maksa (host)
                  </button>
                )}
                {phase === 'defend' && (
                  <button type="button" className="btn-outline text-xs" onClick={hostSkipDefend}>
                    Jäta kaitse vahele
                  </button>
                )}
                {phase !== 'turn' && phase !== 'discard_hand' && (
                  <button type="button" className="btn-outline text-xs text-rose-300 border-rose-400/35" onClick={hostCancelPending}>
                    Tühista tegevus
                  </button>
                )}
                {code && (
                  <a
                    href={appUrl(`/ekraan/${code}`)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-outline text-xs flex items-center gap-1 border-white/15 text-white/70 ml-1"
                  >
                    <Tv size={12} /> TV
                  </a>
                )}
              </div>
            ) : null
          }
        />
      )}

      {/* LOBBY PHASE: TV Panel + Player QR Cards */}
      {isHost && phase === 'lobby' && code && (
        <div className="rounded-2xl border border-[#d48a4e]/30 bg-[#181513]/90 p-4 mb-6 max-w-2xl mx-auto">
          <div className="flex flex-wrap items-center gap-4">
            <div className="bg-white p-2 rounded-xl shrink-0">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&ecc=M&margin=4&data=${encodeURIComponent(appUrl(`/ekraan/${code}`))}`}
                alt="TV QR"
                width={88}
                height={88}
                referrerPolicy="no-referrer"
                className="block rounded"
              />
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center gap-2 text-sm text-[#d48a4e] font-bold">
                <Tv size={16} /> Suur TV ekraan / projektor
              </div>
              <p className="text-xs text-white/60 leading-snug">
                Ava telekas avalik laud. Mängijad näevad oma kaarte ainult oma telefonides.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <a href={appUrl(`/ekraan/${code}`)} target="_blank" rel="noreferrer" className="btn-gold text-xs flex items-center gap-1 !py-1.5 !px-3">
                  <ExternalLink size={12} /> Ava TV vaade
                </a>
                <button
                  type="button"
                  className="btn-outline text-xs !py-1.5 !px-3"
                  onClick={() => {
                    const text = shareSessionLinks(
                      code,
                      appUrl('').replace(/\/$/, '') || window.location.origin,
                      players.map((p) => ({
                        name: p.name,
                        url: appUrl(`/deal/${code}/${p.token}`),
                      }))
                    )
                    navigator.clipboard.writeText(text).then(() => {
                      setCopied('share')
                      setTimeout(() => setCopied(null), 2000)
                    }).catch(() => {})
                  }}
                >
                  {copied === 'share' ? '✓ Lingid kopeeritud' : 'Kopeeri kõik lingid'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE GAME: Clean Status Bar */}
      {phase !== 'lobby' && phase !== 'over' && (
        <div className="mb-4 rounded-2xl border border-white/12 bg-[#181513]/90 px-4 py-3.5 text-center tabular-nums">
          {phase === 'turn' && (
            <>
              <div className="text-[11px] uppercase tracking-widest text-[#d48a4e]/80 font-semibold mb-0.5">Aktiivne käik</div>
              <p className="text-lg md:text-2xl font-display font-black text-white">
                <span className="text-[#d48a4e]">{players[current]?.name}</span>
                <span className="text-white/50 text-xs md:text-sm font-sans font-medium ml-3">
                  {playsLeft} käiku jäänud · pakis {deck.length} kaarti
                </span>
              </p>
            </>
          )}
          {phase === 'pick_rent_color' && state.pending && (
            <>
              <div className="text-[11px] uppercase tracking-widest text-amber-300/90 font-semibold mb-0.5">Värvi valik</div>
              <p className="text-lg md:text-xl font-display font-black text-amber-100">
                {players[state.pending.from]?.name} valib üüri värvi või komplekti
              </p>
            </>
          )}
          {phase === 'pick_target' && state.pending && (
            <>
              <div className="text-[11px] uppercase tracking-widest text-cyan-300/90 font-semibold mb-0.5">Sihtmärgi valik</div>
              <p className="text-lg md:text-xl font-display font-black text-white">
                {players[state.pending.from]?.name} · {actionLabel(state.pending.action)}
                <span className="text-white/50 text-sm font-sans font-normal"> · valib vastast</span>
              </p>
            </>
          )}
          {phase === 'defend' && state.pending?.target != null && (
            <>
              <div className="text-[11px] uppercase tracking-widest text-rose-300/90 font-semibold mb-0.5">Kaitse või lepi</div>
              <p className="text-lg md:text-xl font-display font-black text-rose-100">
                {players[state.pending.responseIndex ?? state.pending.target]?.name} vastab tegevusele
              </p>
            </>
          )}
          {phase === 'pay' && state.payFrom != null && (
            <>
              <div className="text-[11px] uppercase tracking-widest text-emerald-300/90 font-semibold mb-0.5">Maksmine</div>
              <p className="text-lg md:text-2xl font-display font-black text-emerald-100">
                {players[state.payFrom]?.name} maksab <span className="text-[#d48a4e]">{state.payAmount}M</span>
                {state.pending?.from != null && (
                  <span className="text-white/55 text-sm font-sans font-normal"> → {players[state.pending.from]?.name}</span>
                )}
              </p>
            </>
          )}
          {phase === 'pick_property' && state.pending && (
            <>
              <div className="text-[11px] uppercase tracking-widest text-violet-300/90 font-semibold mb-0.5">Kinnistu valik</div>
              <p className="text-lg md:text-xl font-display font-black text-violet-100">
                {players[state.pending.from]?.name} valib kinnistut
              </p>
            </>
          )}
        </div>
      )}

      {/* First-turn coach reminder */}
      {isHost && phase === 'turn' && !state.coachDismissed && (state.turnCount || 0) < 2 && (
        <div className="rounded-2xl border border-cyan-400/25 bg-[#0a1a28]/90 p-3.5 mb-4 max-w-xl mx-auto text-sm">
          <p className="text-cyan-200 font-bold text-xs uppercase tracking-wider mb-1.5">Kiire meeldetuletus</p>
          <ol className="text-white/75 text-xs space-y-0.5 list-decimal list-inside">
            <li>Käigu alguses võetakse automaatselt 2 kaarti pakist.</li>
            <li>Mängi kuni 3 kaarti: raha → pank, kinnistu → rida, tegevus → vastasele.</li>
            <li>Käe lõpuks jääb kätte max 7 kaarti.</li>
          </ol>
          <button
            type="button"
            className="btn-outline text-xs mt-2.5 !py-1 !px-3"
            onClick={() => update({ coachDismissed: true })}
          >
            Sain aru
          </button>
        </div>
      )}

      <DealTurnStatus state={state} />
      {clockError && <p role="alert" className="text-amber-200 text-sm mb-3 text-center">{clockError}</p>}

      {/* Game Table OR Lobby QR Grid */}
      {phase !== 'lobby' ? (
        <DealArena state={state} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
          {players.map((p, i) => (
            <div key={p.token || i} className="rounded-2xl border border-white/12 bg-[#181513]/85 p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-[#d48a4e]/15 border border-[#d48a4e]/40 text-[#d48a4e] text-xs font-black flex items-center justify-center shrink-0">
                  {i + 1}
                </span>
                <input
                  className="input-field text-sm flex-1 !py-1.5"
                  value={p.name}
                  onChange={(e) => rename(i, e.target.value)}
                  placeholder="Mängija nimi"
                  disabled={!isHost}
                />
                {isHost && players.length > 2 && (
                  <button
                    type="button"
                    aria-label={`Eemalda ${p.name}`}
                    className="p-1.5 rounded-lg text-white/40 hover:text-rose-300 hover:bg-rose-500/10 transition-colors"
                    onClick={() => removePlayer(i)}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>

              {isHost && (
                <div className="flex items-center gap-3">
                  <div className="shrink-0 bg-white p-1.5 rounded-lg">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&ecc=M&margin=4&data=${encodeURIComponent(appUrl(`/deal/${code}/${p.token}`))}`}
                      alt={`${p.name} QR`}
                      width={82}
                      height={82}
                      referrerPolicy="no-referrer"
                      className="block rounded"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <p className="text-[11px] text-white/55 leading-snug">
                      Privaatne telefonilink — teised tema kaarte ei näe.
                    </p>
                    <button
                      type="button"
                      className="btn-outline text-[11px] !py-1.5 !px-2.5 inline-flex items-center gap-1.5"
                      onClick={() => copyLink(p.token)}
                    >
                      {copied === p.token ? <Check size={12} className="text-emerald-300" /> : <Copy size={12} />}
                      {copied === p.token ? 'Kopeeritud' : 'Kopeeri link'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {isHost && players.length < 5 && (
            <button
              type="button"
              onClick={addPlayer}
              className="rounded-2xl border border-dashed border-white/20 bg-white/[0.02] hover:bg-white/[0.05] hover:border-[#d48a4e]/50 p-4 flex flex-col items-center justify-center gap-2 text-white/55 hover:text-[#d48a4e] transition-colors min-h-[150px]"
            >
              <UserPlus size={24} />
              <span className="text-sm font-semibold">Lisa mängija ({players.length}/5)</span>
            </button>
          )}
        </div>
      )}

      {phase === 'lobby' && isHost && (
        <div className="text-center space-y-3 mb-6">
          <p className="text-white/55 text-sm max-w-lg mx-auto leading-relaxed">
            Lisa 2–5 mängijat. Igaüks avab <strong className="text-[#d48a4e]">oma QR-lingi</strong> telefonis. Kui kõik on sees, alusta mängu.
          </p>
          <button
            type="button"
            className="btn-gold text-base md:text-lg px-9 py-3 inline-flex items-center gap-2"
            onClick={doStart}
            disabled={players.length < 2}
          >
            <Play size={18} /> Alusta mängu
          </button>
        </div>
      )}

      {phase === 'lobby' && !isHost && (
        <p className="text-center text-white/50 text-sm">Host valmistab mängijaid…</p>
      )}

      {/* WINNER PODIUM */}
      {phase === 'over' && winner != null && (
        <div className="rounded-2xl border border-[#d48a4e]/45 bg-[#181513]/95 p-6 md:p-8 text-center mt-5 mb-6 tabular-nums">
          <Trophy className="inline text-[#d48a4e] mb-2" size={38} />
          <h2 className="font-display text-3xl text-[#d48a4e] font-black">{players[winner]?.name} võitis!</h2>
          <p className="text-white/60 text-sm mt-1">Kogus {winSets} täiskomplekti</p>

          <div className="max-w-md mx-auto mt-5 divide-y divide-white/10 rounded-xl border border-white/10 bg-black/25 overflow-hidden">
            {rankedPlayers.map((entry, idx) => (
              <div
                key={entry.p.token}
                className={`flex items-center justify-between px-4 py-2.5 text-sm ${idx === 0 ? 'bg-[#d48a4e]/10 text-[#d48a4e] font-bold' : 'text-white/80'}`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <span className="w-5 text-left text-xs opacity-70">{idx + 1}.</span>
                  <span className="truncate">{entry.p.name}</span>
                </span>
                <span className="flex items-center gap-3 text-xs shrink-0">
                  <span>{entry.sets}/{winSets} kpl</span>
                  <span className="text-emerald-300 font-bold">{entry.bank}M</span>
                </span>
              </div>
            ))}
          </div>

          {isHost && (
            <button type="button" className="btn-gold mt-5 px-7" onClick={doStart}>
              Mängi uuesti
            </button>
          )}
        </div>
      )}

      {/* Spoiler-free collapsible host hand peek */}
      {isHost && phase === 'turn' && players[current] && (
        <div className="max-w-3xl mx-auto mt-5">
          <button
            type="button"
            className="btn-outline text-xs w-full flex items-center justify-center gap-2 border-white/15 text-white/65"
            onClick={() => setShowPeek((v) => !v)}
          >
            {showPeek ? <EyeOff size={14} /> : <Eye size={14} />}
            {showPeek
              ? `Peida ${players[current].name} käsi`
              : `Näita ${players[current].name} kätt (ainult host)`}
          </button>
          {showPeek && (
            <div className="rounded-2xl border border-white/10 bg-[#181513]/90 p-3.5 mt-2">
              <div className="flex flex-wrap gap-2 justify-center">
                {players[current].hand.map((c) => (
                  <CardFace key={c.id} card={c} small />
                ))}
                {!players[current].hand.length && <span className="text-white/35 text-sm">Käsi on tühi</span>}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Host repair drawer */}
      {isHost && phase !== 'lobby' && phase !== 'over' && (
        <div className="max-w-xl mx-auto mt-3">
          <button
            type="button"
            className="btn-outline text-xs w-full flex items-center justify-center gap-1.5 border-white/10 text-white/50"
            onClick={() => setShowRepair((v) => !v)}
          >
            <Wrench size={13} />
            {showRepair ? 'Sulge laua parandus' : 'Paranda laud (host)'}
          </button>
          {showRepair && (
            <div className="rounded-2xl border border-white/12 bg-[#181513] p-3.5 mt-2 space-y-2.5">
              <p className="text-[11px] text-white/50">Liiguta kinnistu ühelt mängijalt teisele, kui midagi läks sassi.</p>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-white/55">
                  Kellelt
                  <select className="input-field text-sm mt-1" value={repairFrom} onChange={(e) => setRepairFrom(Number(e.target.value))}>
                    {players.map((p, i) => (
                      <option key={p.token} value={i}>{p.name}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-white/55">
                  Kellele
                  <select className="input-field text-sm mt-1" value={repairTo} onChange={(e) => setRepairTo(Number(e.target.value))}>
                    {players.map((p, i) => (
                      <option key={p.token} value={i}>{p.name}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="text-xs text-white/55 block">
                Kinnistu
                <select className="input-field text-sm mt-1" value={repairCard} onChange={(e) => setRepairCard(e.target.value)}>
                  <option value="">— vali —</option>
                  {players[repairFrom] &&
                    Object.values(players[repairFrom].props || {})
                      .flat()
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.kind === 'property' ? c.name : c.id}
                        </option>
                      ))}
                </select>
              </label>
              <button
                type="button"
                className="btn-gold text-sm w-full"
                disabled={!repairCard}
                onClick={() => {
                  if (!repairCard) return
                  update((s) => hostMoveProperty(s, repairFrom, repairTo, repairCard))
                  setRepairCard('')
                }}
              >
                Liiguta
              </button>
            </div>
          )}
        </div>
      )}

      {log?.length > 1 && (
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-5 text-xs text-white/40">
          {log.slice(1, 5).map((line, i) => (
            <span key={i}>{line}</span>
          ))}
        </div>
      )}
    </div>
  )
}

export function initialKinnistuDealState(code: string): KinnistuDealState {
  return {
    players: [emptyPlayer('Mängija 1'), emptyPlayer('Mängija 2'), emptyPlayer('Mängija 3')],
    deck: [],
    discard: [],
    current: 0,
    playsLeft: 0,
    phase: 'lobby',
    log: [],
    code,
    packData: { winSets: 3, startHand: 5 },
  }
}