import DealHandCard from '@/games/kinnistu-deal/DealHandCard'
import { sendDealCommand } from '@/games/kinnistu-deal/session'
import type { DealCommand } from '@/games/kinnistu-deal/logic'
import DealTurnStatus from '@/games/kinnistu-deal/DealTurnStatus'
import { useDealTurnClock } from '@/games/kinnistu-deal/useDealTurnClock'
import DealArena from '@/games/kinnistu-deal/DealArena'
import { useCallback, useEffect, useMemo, useState, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { pb, type GameSession } from '@/lib/pocketbase'
import type { KinnistuDealState, DealCard } from '@/games/kinnistu-deal/types'
import {
  completeSets,
  bankTotal,
  type PropColor,
  SET_SIZE,
  COLOR_STYLE,
  looseProperties,
  fullSetColors,
  actionLabel,
  colorsWithAny,
  buildingAssets,
} from '@/games/kinnistu-deal/types'
import { CardFace, BankStrip } from '@/games/kinnistu-deal/DealCards'
import DealActionTheater from '@/games/kinnistu-deal/DealActionTheater'
import { Landmark, Loader2, HelpCircle, X, AlertTriangle, Check } from 'lucide-react'
import { confettiBurst } from '@/lib/confettiBurst'
import { playFx } from '@/lib/audio'
import { recordGameEnd } from '@/lib/stats'

const COLOR_ORDER = Object.keys(SET_SIZE) as PropColor[]

/** Käsi: kinnistud värvijärjekorras, siis tegevused väärtuse järgi, siis raha väärtuse järgi. */
function handRank(c: DealCard) {
  if (c.kind === 'property') return COLOR_ORDER.indexOf(c.color)
  if (c.kind === 'action') return 100 - c.value
  return 200 - c.value
}

export default function DealPlayer() {
  const { code: codeParam, token } = useParams<{ code: string; token: string }>()
  const code = (codeParam || '').toUpperCase()
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [state, setState] = useState<KinnistuDealState | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const actionLock = useRef(false)
  const [nameEdit, setNameEdit] = useState('')
  const [nameSaved, setNameSaved] = useState(false)
  const [discardSelected, setDiscardSelected] = useState<string[]>([])
  const lastConfettiRef = useRef<number | undefined>(undefined)
  const [showTutorial, setShowTutorial] = useState(() => {
    try {
      return localStorage.getItem('deal-tutorial-v1') !== '1'
    } catch {
      return true
    }
  })

  const playerIdx = useMemo(() => {
    if (!state || !token) return -1
    return state.players.findIndex((p) => p.token === token)
  }, [state, token])

  const clockError = useDealTurnClock(state, sessionId, setState, playerIdx >= 0 && state?.current === playerIdx)
  const needDiscard = state?.phase === 'discard_hand' && state.current === playerIdx
  useEffect(() => {
    setDiscardSelected([])
  }, [state?.phase, state?.turnCount])

  const me = playerIdx >= 0 ? state!.players[playerIdx] : null

  const attention =
    playerIdx < 0 || !state
      ? ''
      : state.phase === 'turn' && state.current === playerIdx
        ? `turn-${state.turnCount ?? 0}`
        : state.phase === 'defend' && (state.pending?.responseIndex ?? state.pending?.target) === playerIdx
          ? `defend-${state.log[0]}`
          : state.phase === 'pay' && state.payFrom === playerIdx
            ? `pay-${state.log[0]}`
            : ''

  useEffect(() => {
    if (!actionError) return
    const id = window.setTimeout(() => setActionError(''), 6000)
    return () => clearTimeout(id)
  }, [actionError])

  const lastAttention = useRef('')
  useEffect(() => {
    if (!attention || attention === lastAttention.current) {
      if (!attention) lastAttention.current = ''
      return
    }
    lastAttention.current = attention
    try {
      navigator.vibrate?.(attention.startsWith('turn') ? [60, 40, 60] : 120)
    } catch {
      /* ignore */
    }
    playFx(attention.startsWith('turn') ? 'reveal' : 'tick')
  }, [attention])

  const isMyTurn = state?.phase === 'turn' && state.current === playerIdx
  const needTarget = state?.phase === 'pick_target' && state.pending?.from === playerIdx
  const needPay = state?.phase === 'pay' && state.payFrom === playerIdx
  const needDefend = state?.phase === 'defend' && (state.pending?.responseIndex ?? state.pending?.target) === playerIdx
  const needPickRent = state?.phase === 'pick_rent_color' && state.pending?.from === playerIdx
  const needPickProp = state?.phase === 'pick_property' && state.pending?.from === playerIdx && state.pending.target != null

  const act = useCallback(
    async (command: DealCommand) => {
      if (!sessionId || !token || actionLock.current) return
      actionLock.current = true
      setBusy(true)
      setActionError('')
      try {
        setState(await sendDealCommand(sessionId, token, command))
      } catch (e: unknown) {
        setActionError(e instanceof Error ? e.message : 'Viga käsu saatmisel')
      } finally {
        actionLock.current = false
        setBusy(false)
      }
    },
    [sessionId, token]
  )

  useEffect(() => {
    if (!code || !token) {
      setError('Puudub kood või token')
      setLoading(false)
      return
    }
    let unsub: (() => void) | null = null
    let cancelled = false
    let remotePoll: number | undefined

    async function find() {
      setLoading(true)
      setError('')
      try {
        const list = await pb.collection('game_sessions').getList<GameSession>(1, 1, {
          filter: `code = "${code}"`,
        })
        if (!list.items.length) throw new Error('Sessiooni ei leitud — kas host on alustanud?')
        const rec = list.items[0]
        if (cancelled) return
        setSessionId(rec.id)
        const st = rec.state as KinnistuDealState
        lastConfettiRef.current = st.confettiAt
        setState(st)
        const idx = st.players.findIndex((p) => p.token === token)
        if (idx < 0) throw new Error('See link ei kuulu selle mängu mängijatele')
        setNameEdit(st.players[idx].name)
        unsub = await pb
          .collection('game_sessions')
          .subscribe<GameSession>(rec.id, (e) => {
            if (!cancelled && e.action === 'update') setState(e.record.state as KinnistuDealState)
          })
          .catch(() => () => {})
        if (cancelled) {
          unsub?.()
          return
        }
        remotePoll = window.setInterval(() => {
          pb.collection('game_sessions')
            .getOne<GameSession>(rec.id, { requestKey: null })
            .then((r) => {
              if (!cancelled) setState(r.state as KinnistuDealState)
            })
            .catch(() => {})
        }, 3000)
      } catch (e: unknown) {
        let found = false
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i)
          if (!key?.startsWith('session_')) continue
          try {
            const data = JSON.parse(localStorage.getItem(key)!) as KinnistuDealState
            if (data.code?.toUpperCase() === code) {
              const idx = data.players?.findIndex((p) => p.token === token) ?? -1
              if (idx < 0) continue
              lastConfettiRef.current = data.confettiAt
              setSessionId(key.replace('session_', ''))
              setState(data)
              setNameEdit(data.players[idx].name)
              found = true
              const poll = window.setInterval(() => {
                const raw = localStorage.getItem(key)
                if (raw) setState(JSON.parse(raw))
              }, 700)
              unsub = () => clearInterval(poll)
              break
            }
          } catch {}
        }
        if (!found) setError(e instanceof Error ? e.message : 'Ei leitud')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    find()
    return () => {
      cancelled = true
      unsub?.()
      if (remotePoll) clearInterval(remotePoll)
    }
  }, [code, token])

  useEffect(() => {
    if (state?.phase === 'over' && state.confettiAt && state.confettiAt !== lastConfettiRef.current) {
      lastConfettiRef.current = state.confettiAt
      confettiBurst({ particleCount: 100, spread: 65, y: 0.7 })
      playFx('victory')
      try {
        const w = state.winner != null ? state.players[state.winner]?.name : undefined
        recordGameEnd('kinnistu_deal', w)
      } catch {}
    }
  }, [state?.phase, state?.confettiAt, state?.winner, state?.players])

  async function saveName() {
    if (!state || playerIdx < 0 || !nameEdit.trim()) return
    await act({ type: 'rename', name: nameEdit.trim() })
    setNameSaved(true)
    setTimeout(() => setNameSaved(false), 1500)
  }

  async function onPlay(cardId: string, asBank = false) {
    if (!state || playerIdx < 0 || !isMyTurn || busy) return
    playFx('click')
    await act({ type: 'play', cardId, bank: asBank })
  }

  async function onTarget(ti: number) {
    if (!state || !needTarget || busy) return
    playFx('tick')
    await act({ type: 'target', target: ti })
  }

  async function onRentAll() {
    if (!state || !needTarget || busy || state.pending?.action !== 'rent') return
    playFx('tick')
    await act({ type: 'rent_all' })
  }

  async function onPay() {
    if (!state || !needPay || busy) return
    playFx('correct')
    await act({ type: 'pay' })
  }

  async function onTogglePay(cardId: string) {
    if (!state || !needPay || busy || playerIdx < 0) return
    await act({ type: 'toggle_pay', cardId })
  }

  async function onEndTurn() {
    if (!state || !isMyTurn || busy) return
    playFx('reveal')
    await act({ type: 'end' })
  }

  async function onDefend() {
    if (!state || !needDefend || busy) return
    await act({ type: 'defend' })
  }

  async function onAcceptHit() {
    if (!state || !needDefend || busy) return
    await act({ type: 'accept' })
  }

  async function onPickProp(id: string) {
    if (!state || !needPickProp || busy) return
    await act({ type: 'property', cardId: id })
  }

  async function onPickRent(color: PropColor) {
    if (!state || !needPickRent || busy) return
    await act({ type: 'rent_color', color })
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#060d18] text-[#d48a4e] text-sm">
        <Loader2 className="animate-spin mr-2" size={18} /> Laadin mängu…
      </div>
    )
  }

  if (error || !state || !me) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#060d18] text-white px-4">
        <p className="text-rose-300 mb-4 text-center">{error || 'Viga'}</p>
        <Link to="/" className="text-[#d48a4e] text-sm underline">
          Avalehele
        </Link>
      </div>
    )
  }

  const winSets = state.packData?.winSets ?? 3
  const targetPlayer = state.pending?.target != null ? state.players[state.pending.target] : null

  let pickOptions: DealCard[] = []
  if (needPickProp && state.pending) {
    if (state.pending.giveStep) {
      pickOptions = looseProperties(me)
    } else if (targetPlayer) {
      if (state.pending.action === 'deal_breaker') {
        for (const col of fullSetColors(targetPlayer)) {
          pickOptions.push(...(targetPlayer.props[col] || []).slice(0, 1))
        }
      } else {
        pickOptions = looseProperties(targetPlayer)
      }
    }
  }

  // Payment totals & smart warnings
  const payDue = state.payAmount ?? 0
  const paySelSet = new Set(state.paySelected || [])
  const myPropCards = COLOR_ORDER.flatMap((col) => me.props[col] || [])
  const myBuildings = buildingAssets(me)
  const myTotalAssets =
    me.bank.reduce((t, c) => t + c.value, 0) +
    myPropCards.reduce((t, c) => t + c.value, 0) +
    myBuildings.reduce((t, b) => t + b.value, 0)
  const paySelectedTotal =
    me.bank.filter((c) => paySelSet.has(c.id)).reduce((t, c) => t + c.value, 0) +
    myPropCards.filter((c) => paySelSet.has(c.id)).reduce((t, c) => t + c.value, 0) +
    myBuildings.filter((b) => paySelSet.has(b.id)).reduce((t, b) => t + b.value, 0)
  const payPct = payDue > 0 ? Math.min(100, Math.round((paySelectedTotal / payDue) * 100)) : 0
  const isOverpaying = payDue > 0 && paySelectedTotal > payDue
  const isShortBoard = payDue > 0 && myTotalAssets < payDue

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0b1628] via-[#060d18] to-[#03070e] text-white pb-20 tabular-nums">
      <DealActionTheater event={state.lastEvent} compact />
      <div className="max-w-6xl mx-auto px-3 pt-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-[#d48a4e] font-display font-bold text-lg">
            <Landmark size={19} /> Kinnistu Deal
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono tracking-[0.15em] text-white/60">
              {code}
            </span>
            <button
              type="button"
              aria-label="Reeglite spikker"
              onClick={() => setShowTutorial(true)}
              className="p-1.5 rounded-lg border border-white/15 text-white/65 hover:text-[#d48a4e] hover:border-[#d48a4e]/40 transition-colors"
            >
              <HelpCircle size={16} />
            </button>
          </div>
        </div>

        {/* Player Profile & Bank Summary */}
        <div className="rounded-2xl border border-white/12 bg-[#181513]/85 p-3 mb-3">
          <div className="flex items-center gap-2">
            <input
              className="input-field text-sm flex-1 !py-1.5"
              value={nameEdit}
              onChange={(e) => setNameEdit(e.target.value)}
              onBlur={saveName}
              aria-label="Sinu nimi"
            />
            <button type="button" className="btn-outline text-xs !py-1.5 !px-3 shrink-0" onClick={saveName}>
              {nameSaved ? <Check size={14} className="text-emerald-300" /> : 'Salvesta'}
            </button>
          </div>
          <div className="flex items-center gap-4 mt-2.5 text-xs sm:text-sm">
            <span className="inline-flex items-center gap-1.5">
              <span className="text-white/50">Komplektid</span>
              <strong className="text-[#d48a4e]">{completeSets(me)}/{winSets}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="text-white/50">Pank</span>
              <strong className="text-emerald-300">{bankTotal(me)}M</strong>
            </span>
            <span className="ml-auto text-white/45 text-xs">{me.hand.length} kaarti käes</span>
          </div>
          <div className="mt-2 pt-2 border-t border-white/8">
            <BankStrip bank={me.bank} />
          </div>
        </div>

        {/* Action / Turn Status Banner */}
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl px-4 py-3 mb-3 text-center text-sm font-semibold border ${isMyTurn || needDefend || needPay ? 'deal-attention ' : ''}${
            isMyTurn
              ? 'bg-cyan-500/12 border-cyan-400/40 text-cyan-100'
              : needDefend
                ? 'bg-rose-500/15 border-rose-400/45 text-rose-100'
                : needPay
                  ? 'bg-emerald-500/12 border-emerald-400/40 text-emerald-100'
                  : needTarget || needPickProp || needPickRent
                    ? 'bg-amber-500/12 border-amber-400/40 text-amber-100'
                    : 'bg-white/[0.04] border-white/10 text-white/60'
          }`}
        >
          {state.phase === 'lobby' && 'Oota, kuni host alustab mängu…'}
          {state.phase === 'over' && state.winner != null && (
            <span className="text-[#d48a4e] text-lg font-display font-black">
              {state.players[state.winner]?.name} võitis!
            </span>
          )}
          {state.phase === 'turn' &&
            (isMyTurn
              ? state.playsLeft > 0
                ? `Sinu käik — saad mängida veel ${state.playsLeft} ${state.playsLeft === 1 ? 'kaardi' : 'kaarti'}`
                : 'Kõik 3 kaarti mängitud — vajadusel viska üleliigsed ära'
              : `Praegu mängib: ${state.players[state.current]?.name}`)}
          {needTarget &&
            (state.pending?.action === 'rent'
              ? 'Puuduta laual vastase nime või nõua üüri kõigilt'
              : 'Puuduta laual sinise raamiga vastase nime')}
          {needPickRent &&
            (state.pending?.action === 'rent'
              ? 'Puuduta laual oma kinnistukomplekti värvi, millelt üüri nõuad'
              : 'Puuduta laual oma täiskomplekti, kuhu lisad ehitise')}
          {needPickProp &&
            (state.pending?.giveStep
              ? 'Puuduta laual oma vaba kinnistut, mille ära annad'
              : 'Puuduta laual esiletõstetud kinnistut / komplekti')}
          {needDefend &&
            (state.pending?.cancelled
              ? 'Sinu käik tühistati — vasta „Ei, aitäh!“ või nõustu'
              : `${state.players[state.pending!.from]?.name}: ${actionLabel(state.pending!.action)} — vasta või lase toimuda`)}
          {needPay && `Maksad ${payDue}M → ${state.players[state.pending!.from]?.name}`}
          {state.phase === 'pick_target' && state.pending?.from !== playerIdx && (
            <span>{state.players[state.pending!.from]?.name} valib sihtmärki…</span>
          )}
        </div>

        {actionError && (
          <p role="alert" className="text-rose-200 bg-rose-950/50 p-3 border border-rose-400/50 rounded-xl mb-3 text-sm text-center">
            {actionError}
          </p>
        )}
        {(!isMyTurn || !state.turnEndAt) && <DealTurnStatus state={state} />}
        {clockError && <p role="alert" className="text-amber-200 text-sm mb-3 text-center">{clockError}</p>}

        {/* Main Tabletop */}
        <DealArena
          state={state}
          viewer={playerIdx}
          busy={busy}
          targetMode={needTarget}
          targetIndices={state.players
            .map((p, i) =>
              i !== playerIdx &&
              (state.pending?.action === 'deal_breaker'
                ? fullSetColors(p).length > 0
                : state.pending?.action === 'sly_deal' || state.pending?.action === 'forced_deal'
                  ? looseProperties(p).length > 0
                  : true)
                ? i
                : -1
            )
            .filter((i) => i >= 0)}
          onTarget={onTarget}
          propertyIds={pickOptions.map((c) => c.id)}
          onProperty={onPickProp}
          onColor={onPickRent}
          colors={
            needPickRent
              ? state.pending?.action === 'rent'
                ? colorsWithAny(me)
                : state.pending?.action === 'hotel'
                  ? fullSetColors(me).filter((c) => c !== 'rail' && c !== 'util' && me.buildings?.[c] === 'house')
                  : fullSetColors(me).filter((c) => c !== 'rail' && c !== 'util' && !me.buildings?.[c])
              : []
          }
        />

        {needTarget && state.pending?.action === 'rent' && (
          <button type="button" className="btn-gold mx-auto block mt-3 px-6" disabled={busy} onClick={onRentAll}>
            Nõua üüri kõigilt vastastelt
          </button>
        )}

        {/* Defend Panel */}
        {needDefend && (
          <div className="rounded-2xl border border-rose-400/35 bg-[#1a0f17] p-4 mt-3 flex flex-wrap gap-2.5 justify-center">
            {me.hand.some((c) => c.kind === 'action' && c.action === 'just_say_no') ? (
              <button type="button" className="btn-gold px-6" disabled={busy} onClick={onDefend}>
                Ei, aitäh! (tühista)
              </button>
            ) : (
              <p className="text-white/50 text-xs w-full text-center">Sul pole „Ei, aitäh!“ kaarti käes</p>
            )}
            <button type="button" className="btn-outline text-sm px-5" disabled={busy} onClick={onAcceptHit}>
              {state.pending?.cancelled ? 'Nõustu tühistusega' : 'Lase toimuda'}
            </button>
          </div>
        )}

        {/* Payment Panel with live progress bar & overpayment alert */}
        {needPay && (
          <div className="rounded-2xl border border-emerald-400/40 bg-[#0b1a1c] p-4 mt-3">
            <p className="text-emerald-100 text-sm text-center font-semibold">
              {isShortBoard
                ? `Sul on kogu vara ainult ${myTotalAssets}M — vali kõik laual olev vara.`
                : `Vali makseks ${payDue}M väärtuses kaarte (vahetusraha ei anta).`}
            </p>

            {/* Progress bar */}
            <div className="max-w-sm mx-auto mt-3 mb-2">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-white/60">Valitud</span>
                <span className={paySelectedTotal >= payDue || isShortBoard ? 'text-emerald-300 font-bold' : 'text-[#d48a4e] font-bold'}>
                  {paySelectedTotal}M / {payDue}M
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${isOverpaying ? 'bg-amber-400' : paySelectedTotal >= payDue ? 'bg-emerald-400' : 'bg-[#d48a4e]'}`}
                  style={{ width: `${payPct}%` }}
                />
              </div>
              {isOverpaying && (
                <p className="mt-1.5 text-[11px] text-amber-200 flex items-center justify-center gap-1">
                  <AlertTriangle size={12} /> Maksad {paySelectedTotal - payDue}M rohkem — vahetusraha ei tagastata!
                </p>
              )}
            </div>

            <p className="text-[11px] uppercase tracking-wider text-white/45 text-center mt-3 mb-1.5">Pank</p>
            <div className="flex flex-wrap gap-2 justify-center mb-3">
              {me.bank.map((c) => (
                <CardFace
                  key={c.id}
                  card={c}
                  small
                  selected={paySelSet.has(c.id)}
                  onClick={() => onTogglePay(c.id)}
                  disabled={busy}
                />
              ))}
              {!me.bank.length && <span className="text-white/35 text-xs">Pank tühi</span>}
            </div>

            {myPropCards.length > 0 && (
              <>
                <p className="text-[11px] uppercase tracking-wider text-white/45 text-center mb-1.5">Kinnistud (valikuline)</p>
                <div className="flex flex-wrap gap-2 justify-center mb-3">
                  {myPropCards.map((c) => (
                    <CardFace
                      key={c.id}
                      card={c}
                      small
                      selected={paySelSet.has(c.id)}
                      onClick={() => onTogglePay(c.id)}
                      disabled={busy}
                    />
                  ))}
                </div>
              </>
            )}

            {myBuildings.length > 0 && (
              <>
                <p className="text-[11px] uppercase tracking-wider text-white/45 text-center mb-1.5">Majad ja hotellid</p>
                <div className="flex flex-wrap gap-2 justify-center mb-3">
                  {myBuildings.map((b) => {
                    const on = paySelSet.has(b.id)
                    return (
                      <button
                        key={b.id}
                        type="button"
                        disabled={busy}
                        onClick={() => onTogglePay(b.id)}
                        className={`px-3 py-2 rounded-xl border text-xs font-bold ${
                          on ? 'border-[#d48a4e] bg-[#d48a4e]/20 text-[#d48a4e]' : 'border-white/20 bg-white/5 text-white/85'
                        }`}
                      >
                        {b.kind === 'hotel' ? 'Hotell' : 'Maja'} ({COLOR_STYLE[b.color].label}) · {b.value}M
                      </button>
                    )
                  })}
                </div>
              </>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2 mt-3">
              <button type="button" className="btn-gold px-7" disabled={busy} onClick={onPay}>
                Kinnita makse ({paySelectedTotal}M)
              </button>
              <button type="button" className="btn-outline text-xs" disabled={busy} onClick={() => act({ type: 'pay_auto' })}>
                Vali automaatselt
              </button>
            </div>
          </div>
        )}

        {/* Hand Dock */}
        <div className="arena-hand-dock" data-deal-hand={playerIdx}>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[#d48a4e] font-display text-sm font-bold">Sinu käsi</h3>
            <span className="text-[11px] text-white/40">privaatne · vajuta kaarti</span>
          </div>
          <div className="arena-card-hand">
            {[...me.hand].sort((a, b) => handRank(a) - handRank(b)).map((c) => (
              <DealHandCard
                key={c.id}
                card={c}
                discarding={needDiscard}
                selected={needDiscard && discardSelected.includes(c.id)}
                disabled={busy || (!needDiscard && (!isMyTurn || state.playsLeft <= 0))}
                onSelect={() =>
                  setDiscardSelected((ids) =>
                    ids.includes(c.id)
                      ? ids.filter((id) => id !== c.id)
                      : ids.length < me.hand.length - 7
                        ? [...ids, c.id]
                        : ids
                  )
                }
                onPlay={(bank) => onPlay(c.id, bank)}
              />
            ))}
            {!me.hand.length && <p className="text-white/35 text-sm self-center">Käsi on tühi</p>}
          </div>

          {needDiscard && (
            <div className="text-center mt-4">
              <p className="text-amber-200 text-sm mb-2.5">
                Valitud <strong>{discardSelected.length}/{Math.max(0, me.hand.length - 7)}</strong> kaarti ära viskamiseks
              </p>
              <button
                type="button"
                className="btn-gold px-6"
                disabled={busy || discardSelected.length !== me.hand.length - 7}
                onClick={() => act({ type: 'discard', ids: discardSelected })}
              >
                Viska valitud kaardid ära
              </button>
            </div>
          )}

          {isMyTurn && state.turnEndAt != null && <DealTurnStatus state={state} />}

          {isMyTurn && (
            <div className="mt-4 text-center">
              <button type="button" className="btn-outline text-sm px-6" disabled={busy} onClick={onEndTurn}>
                {state.turnEndAt ? 'Lõpeta kohe' : 'Lõpeta käik'}
              </button>
              {state.playsLeft > 0 && (
                <p className="text-[11px] text-white/45 mt-2">
                  Saad veel mängida {state.playsLeft} {state.playsLeft === 1 ? 'kaardi' : 'kaarti'}.
                </p>
              )}
            </div>
          )}
        </div>

        {state.log?.length > 1 && (
          <div className="mt-5 flex flex-wrap justify-center gap-1.5 text-[11px]">
            {state.log.slice(1, 5).map((line, i) => (
              <span key={i} className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/8 text-white/50">
                {line}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Rules / Quick Guide Modal */}
      {showTutorial && (
        <div
          className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          onClick={() => setShowTutorial(false)}
        >
          <div
            className="relative bg-[#0c1524] border border-[#d48a4e]/40 rounded-2xl p-5 max-w-sm w-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Sulge"
              onClick={() => setShowTutorial(false)}
              className="absolute top-3 right-3 p-1.5 rounded-full bg-white/10 text-white/70 hover:text-white"
            >
              <X size={16} />
            </button>
            <h2 className="font-display text-[#d48a4e] text-xl font-black mb-3">Kuidas mängida</h2>
            <ol className="text-sm text-white/85 space-y-2 list-decimal list-inside mb-4 leading-relaxed">
              <li>Oma käigul vajuta kaarti ja vali <strong>Mängi</strong> või <strong>Panka</strong> (kuni 3 kaarti).</li>
              <li>Tegevuskaardil vali vastane; tema saab kaitsta kaardiga <strong>Ei, aitäh!</strong>.</li>
              <li>Võidab see, kes kogub esimesena <strong>{winSets} täiskomplekti</strong>.</li>
              <li>Käigu lõpus võib kätte jääda kuni <strong>7 kaarti</strong>.</li>
            </ol>
            <button
              type="button"
              className="btn-gold w-full"
              onClick={() => {
                try {
                  localStorage.setItem('deal-tutorial-v1', '1')
                } catch {}
                setShowTutorial(false)
              }}
            >
              Selge, mängime!
            </button>
          </div>
        </div>
      )}
    </div>
  )
}