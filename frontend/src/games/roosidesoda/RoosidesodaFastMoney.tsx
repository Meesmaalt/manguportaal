import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Clock, Languages, RotateCcw, Square, Trophy } from 'lucide-react'
import type { RoosidesodaState } from './types'
import { playSound, sounds, playFx } from '@/lib/audio'
import { confettiBurst } from '@/lib/confettiBurst'
import BilingualText from '@/components/BilingualText'

type Props = {
  state: RoosidesodaState
  update: (mod: Partial<RoosidesodaState>) => void
  isHost: boolean
}

const PHASE_LABELS: Record<string, string> = {
  intro: 'Sissejuhatus',
  p1_timer: 'Mängija 1 · Ajakell',
  p1_input: 'Mängija 1 · Vastuste sisestamine',
  p1_reveal: 'Mängija 1 · Vastuste avamine',
  p2_intro: 'Mängija 2 · Valmistumine',
  p2_timer: 'Mängija 2 · Ajakell',
  p2_input: 'Mängija 2 · Vastuste sisestamine',
  p2_reveal: 'Mängija 2 · Vastuste avamine',
  end: 'Lõpptulemus',
}

const GOAL_POINTS = 200
const TIMER_PRESETS = [15, 20, 25, 30]

function emptyAnswers(): { text: string; text_tr?: string; points: number }[] {
  return Array.from({ length: 5 }, () => ({ text: '', points: 0 }))
}

function normalizeAnswer(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s]+/gu, '')
    .replace(/\s+/g, ' ')
}

export default function RoosidesodaFastMoney({ state, update, isHost }: Props) {
  const finalPhase = state.finalPhase || 'intro'
  const p1 = state.p1?.answers?.length === 5
    ? state.p1
    : { answers: emptyAnswers(), revealedCount: state.p1?.revealedCount || 0 }
  const p2 = state.p2?.answers?.length === 5
    ? state.p2
    : { answers: emptyAnswers(), revealedCount: state.p2?.revealedCount || 0 }
  const finalRound = state.packData.finalRound || []
  const hasFinalTranslations = finalRound.some(
    (q) => Boolean(q?.question_tr?.trim()) || (q?.answers || []).some((a) => Boolean(a?.text_tr?.trim()))
  )
  const showTranslations = state.showTranslations ?? hasFinalTranslations
  const TR_SIZES = ['sm', 'md', 'lg', 'xl'] as const
  const TR_LABELS = { sm: 'S', md: 'M', lg: 'L', xl: 'XL' } as const
  const TR_FM_ANSWER_CLS = {
    sm: 'text-xs md:text-sm',
    md: 'text-sm md:text-base',
    lg: 'text-base md:text-xl font-medium',
    xl: 'text-lg md:text-2xl font-semibold',
  } as const
  const translationSize =
    state.translationSize && TR_SIZES.includes(state.translationSize)
      ? state.translationSize
      : 'lg'

  function stepTranslationSize(dir: -1 | 1) {
    if (!isHost) return
    const curIdx = TR_SIZES.indexOf(translationSize)
    const nextIdx = Math.max(0, Math.min(TR_SIZES.length - 1, curIdx + dir))
    if (nextIdx !== curIdx) update({ translationSize: TR_SIZES[nextIdx] })
  }

  const [timeLeft, setTimeLeft] = useState(0)
  const [confirmRestart, setConfirmRestart] = useState(false)
  const lastTickRef = useRef<number | null>(null)
  const dupTimeoutRef = useRef<number | null>(null)
  const endConfettiRef = useRef(finalPhase === 'end')
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])
  const keyActionsRef = useRef<{
    triggerDuplicate: () => void
    revealNext: (player: 'p1' | 'p2') => void
  }>({
    triggerDuplicate: () => {},
    revealNext: () => {},
  })

  // Immediate + deduplicated countdown tick
  useEffect(() => {
    lastTickRef.current = null
    if (!state.finalTimerEndsAt) {
      setTimeLeft(0)
      return
    }
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((state.finalTimerEndsAt! - Date.now()) / 1000))
      setTimeLeft(remaining)
      if (remaining !== lastTickRef.current) {
        lastTickRef.current = remaining
        if (remaining <= 5 && remaining > 0) {
          try { playFx('tick') } catch {}
        } else if (remaining === 0 && isHost && (finalPhase === 'p1_timer' || finalPhase === 'p2_timer')) {
          try { playSound(sounds.roosError) } catch {}
        }
      }
    }
    tick()
    const interval = window.setInterval(tick, 200)
    return () => window.clearInterval(interval)
  }, [state.finalTimerEndsAt, finalPhase, isHost])

  useEffect(() => {
    if (finalPhase === 'end' && !endConfettiRef.current) {
      const total =
        p1.answers.reduce((sum, a) => sum + (a.points || 0), 0) +
        p2.answers.reduce((sum, a) => sum + (a.points || 0), 0)
      if (total >= GOAL_POINTS) {
        endConfettiRef.current = true
        confettiBurst({ particleCount: 160, spread: 80, y: 0.55 })
      }
    } else if (finalPhase !== 'end') {
      endConfettiRef.current = false
    }
  }, [finalPhase, p1.answers, p2.answers])

  useEffect(() => {
    return () => {
      if (dupTimeoutRef.current) window.clearTimeout(dupTimeoutRef.current)
    }
  }, [])

  function startTimer(seconds: number) {
    if (!isHost) return
    lastTickRef.current = null
    update({ finalTimerEndsAt: Date.now() + seconds * 1000 })
  }

  function stopTimer() {
    if (!isHost) return
    lastTickRef.current = null
    update({ finalTimerEndsAt: undefined })
  }

  function clearTimerAndGo(nextPhase: RoosidesodaState['finalPhase']) {
    if (!isHost) return
    setConfirmRestart(false)
    update({ finalPhase: nextPhase, finalTimerEndsAt: undefined, duplicateAlert: false })
  }

  function triggerDuplicate() {
    if (!isHost) return
    if (dupTimeoutRef.current) window.clearTimeout(dupTimeoutRef.current)
    try { playFx('duplicate') } catch {}
    update({
      duplicateAlert: true,
      duplicateAlertText: 'See vastus on juba öeldud — ütle teine vastus!',
      soundEffectTrigger: { type: 'duplicate', at: Date.now() },
    })
    dupTimeoutRef.current = window.setTimeout(() => {
      update({ duplicateAlert: false })
      dupTimeoutRef.current = null
    }, 2600)
  }

  function handleInput(player: 'p1' | 'p2', idx: number, field: 'text' | 'points', value: string | number) {
    if (!isHost) return
    const source = player === 'p1' ? p1 : p2
    const nextValue = field === 'points' ? Math.max(0, Math.min(100, Number(value) || 0)) : String(value)
    const nextAnswers = source.answers.map((a, i) => (i === idx ? { ...a, [field]: nextValue } : a))
    update({ [player]: { ...source, answers: nextAnswers } })
  }

  function setPresetAnswer(player: 'p1' | 'p2', idx: number, text: string, points: number, text_tr?: string) {
    if (!isHost) return
    const source = player === 'p1' ? p1 : p2
    const nextAnswers = source.answers.map((a, i) => (i === idx ? { text, text_tr, points } : a))
    update({ [player]: { ...source, answers: nextAnswers } })
  }

  function revealNext(player: 'p1' | 'p2') {
    if (!isHost) return
    const pState = player === 'p1' ? p1 : p2
    if (pState.revealedCount >= 10) return
    if (pState.revealedCount % 2 === 1) {
      const points = pState.answers[Math.floor(pState.revealedCount / 2)]?.points || 0
      try {
        if (points > 0) {
          playSound(sounds.roosCorrect)
          playFx('correct')
        } else {
          playSound(sounds.roosError)
        }
      } catch {}
    } else {
      try { playFx('reveal') } catch {}
    }
    update({
      [player]: { ...pState, revealedCount: pState.revealedCount + 1 },
    })
  }

  function hideLast(player: 'p1' | 'p2') {
    if (!isHost) return
    const pState = player === 'p1' ? p1 : p2
    if (pState.revealedCount <= 0) return
    update({
      [player]: { ...pState, revealedCount: pState.revealedCount - 1 },
    })
  }

  keyActionsRef.current = { triggerDuplicate, revealNext }

  useEffect(() => {
    if (!isHost) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable
      ) {
        return
      }
      if (e.key.toLowerCase() === 'd' && !e.ctrlKey && !e.metaKey && (finalPhase === 'p2_timer' || finalPhase === 'p2_input' || finalPhase === 'p2_reveal')) {
        e.preventDefault()
        keyActionsRef.current.triggerDuplicate()
      }
      if (e.code === 'Space' && !e.repeat) {
        if (finalPhase === 'p1_reveal') {
          e.preventDefault()
          keyActionsRef.current.revealNext('p1')
        } else if (finalPhase === 'p2_reveal') {
          e.preventDefault()
          keyActionsRef.current.revealNext('p2')
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isHost, finalPhase])

  const p1FullTotal = p1.answers.reduce((sum, a) => sum + (a.points || 0), 0)
  const p2FullTotal = p2.answers.reduce((sum, a) => sum + (a.points || 0), 0)
  const fullGrandTotal = p1FullTotal + p2FullTotal

  function renderGoalBar(current: number, large = false) {
    const pct = Math.min(100, Math.round((current / GOAL_POINTS) * 100))
    const reached = current >= GOAL_POINTS
    return (
      <div className={large ? 'w-full max-w-xl mx-auto space-y-1.5' : 'w-full space-y-1'}>
        <div className={`flex items-center justify-between ${large ? 'text-xs md:text-sm' : 'text-[11px]'} text-white/60 tabular-nums`}>
          <span>{reached ? 'Eesmärk täidetud' : `Eesmärk: ${GOAL_POINTS} p`}</span>
          <span className={reached ? 'text-emerald-300 font-bold' : 'text-gold/90 font-semibold'}>
            {current} / {GOAL_POINTS} ({pct}%)
          </span>
        </div>
        <div className={`${large ? 'h-3' : 'h-2'} w-full rounded-full bg-white/10 overflow-hidden`}>
          <div
            className={`h-full rounded-full transition-all duration-300 ${reached ? 'bg-emerald-400' : 'bg-gold'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    )
  }

  // --- TV VIEW ---
  if (!isHost) {
    const duplicateOverlay = state.duplicateAlert ? (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
        <div className="roos-strike-pop card-panel p-8 max-w-xl mx-4 text-center border border-accent-red/70 bg-[#1a0b10] shadow-2xl">
          <AlertTriangle size={48} className="text-accent-red mx-auto mb-3" />
          <h2 className="text-4xl md:text-6xl font-display font-black text-white tracking-wider">
            Duplikaat
          </h2>
          <p className="text-amber-300 text-lg md:text-2xl font-semibold mt-3">
            {state.duplicateAlertText || 'See vastus on juba öeldud — ütle teine vastus!'}
          </p>
        </div>
      </div>
    ) : null

    if (finalPhase === 'intro') {
      return (
        <div className="flex-1 flex flex-col items-center justify-center min-h-[65vh] px-4">
          {duplicateOverlay}
          <p className="text-xs uppercase tracking-[0.35em] text-gold/70 mb-3">Rooside Sõda</p>
          <h1 className="text-5xl md:text-8xl font-display font-black text-gold text-center uppercase tracking-wide">
            Suur Finaal
          </h1>
          <p className="text-white/55 text-sm md:text-lg mt-4 text-center max-w-lg">
            Kaks mängijat · 5 kiiret küsimust · Eesmärk on koguda vähemalt 200 punkti
          </p>
        </div>
      )
    }

    if (finalPhase === 'p1_timer' || finalPhase === 'p2_timer') {
      const defaultSec = finalPhase === 'p1_timer' ? 20 : 25
      const shownSec = state.finalTimerEndsAt ? timeLeft : defaultSec
      const isUrgent = Boolean(state.finalTimerEndsAt && timeLeft <= 5 && timeLeft > 0)
      return (
        <div className="flex-1 flex flex-col items-center justify-center min-h-[65vh] relative px-4">
          {duplicateOverlay}
          <p className="text-xs uppercase tracking-[0.3em] text-white/55 mb-4">
            {finalPhase === 'p1_timer' ? 'Mängija 1' : 'Mängija 2'}
          </p>
          <div
            className={`text-[150px] md:text-[240px] font-display font-black leading-none tabular-nums tracking-tight transition-colors ${
              isUrgent ? 'text-accent-red roos-strike-pop' : 'text-white'
            }`}
          >
            {shownSec}
          </div>
        </div>
      )
    }

    const totalP1 = p1.revealedCount > 0 ? p1.answers.slice(0, Math.floor(p1.revealedCount / 2)).reduce((sum, a) => sum + (a.points || 0), 0) : 0
    const totalP2 = p2.revealedCount > 0 ? p2.answers.slice(0, Math.floor(p2.revealedCount / 2)).reduce((sum, a) => sum + (a.points || 0), 0) : 0
    const grandTotal = totalP1 + totalP2

    return (
      <div className="flex-1 flex flex-col items-center justify-center max-w-6xl mx-auto w-full p-4 md:p-8 gap-6">
        {duplicateOverlay}

        <div className="w-full bg-[#181513] p-4 md:p-6 rounded-2xl border border-white/10 shadow-2xl space-y-2.5">
          <div className="grid grid-cols-[28px_1fr_76px_1fr_76px] md:grid-cols-[36px_1fr_104px_1fr_104px] gap-2.5 md:gap-3 text-[11px] text-white/45 font-medium px-1">
            <span />
            <span>Mängija 1</span>
            <span className="text-center tabular-nums">{totalP1} p</span>
            <span>Mängija 2</span>
            <span className="text-center tabular-nums">{finalPhase === 'p2_reveal' || finalPhase === 'end' ? `${totalP2} p` : '—'}</span>
          </div>

          {Array.from({ length: 5 }).map((_, i) => {
            const p1TextVisible = p1.revealedCount > i * 2
            const p1PtsVisible = p1.revealedCount > i * 2 + 1
            const p2Allowed = finalPhase === 'p2_reveal' || finalPhase === 'end'
            const p2TextVisible = p2Allowed && p2.revealedCount > i * 2
            const p2PtsVisible = p2Allowed && p2.revealedCount > i * 2 + 1
            const p1Last = finalPhase === 'p1_reveal' && (p1.revealedCount - 1 === i * 2 || p1.revealedCount - 1 === i * 2 + 1)
            const p2Last = finalPhase === 'p2_reveal' && (p2.revealedCount - 1 === i * 2 || p2.revealedCount - 1 === i * 2 + 1)

            return (
              <div
                key={i}
                className="grid grid-cols-[28px_1fr_76px_1fr_76px] md:grid-cols-[36px_1fr_104px_1fr_104px] gap-2.5 md:gap-3 text-base md:text-2xl lg:text-3xl font-display font-bold uppercase tracking-wide"
              >
                <div className="flex items-center justify-center text-sm md:text-base font-mono text-gold/50 tabular-nums">
                  {i + 1}
                </div>
                <div
                  className={`bg-[#23201d] border rounded-lg flex flex-col justify-center px-3 md:px-5 py-2.5 md:py-3.5 overflow-hidden transition-colors ${
                    p1Last ? 'border-gold/70 roos-flip-in' : 'border-white/15'
                  }`}
                >
                  {p1TextVisible ? (
                    <div className="min-w-0">
                      <div className="text-white truncate">{p1.answers[i].text || '—'}</div>
                      {showTranslations && p1.answers[i].text_tr && (
                        <div className={`font-sans font-normal normal-case tracking-normal text-gold/90 italic break-words leading-snug mt-0.5 ${TR_FM_ANSWER_CLS[translationSize]}`}>
                          {p1.answers[i].text_tr}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-white/15">···</span>
                  )}
                </div>
                <div
                  className={`bg-[#23201d] border rounded-lg flex items-center justify-center py-3 md:py-4 tabular-nums ${
                    p1PtsVisible
                      ? (p1.answers[i].points || 0) > 0
                        ? 'text-gold border-gold/40 roos-flip-in'
                        : 'text-white/40 border-white/15 roos-flip-in'
                      : 'text-white/20 border-white/15'
                  }`}
                >
                  {p1PtsVisible ? p1.answers[i].points || 0 : '—'}
                </div>

                <div
                  className={`bg-[#23201d] border rounded-lg flex flex-col justify-center px-3 md:px-5 py-2.5 md:py-3.5 overflow-hidden transition-colors ${
                    p2Last ? 'border-gold/70 roos-flip-in' : 'border-white/15'
                  }`}
                >
                  {p2TextVisible ? (
                    <div className="min-w-0">
                      <div className="text-white truncate">{p2.answers[i].text || '—'}</div>
                      {showTranslations && p2.answers[i].text_tr && (
                        <div className={`font-sans font-normal normal-case tracking-normal text-gold/90 italic break-words leading-snug mt-0.5 ${TR_FM_ANSWER_CLS[translationSize]}`}>
                          {p2.answers[i].text_tr}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-white/15">{p2Allowed ? '···' : ''}</span>
                  )}
                </div>
                <div
                  className={`bg-[#23201d] border rounded-lg flex items-center justify-center py-3 md:py-4 tabular-nums ${
                    p2PtsVisible
                      ? (p2.answers[i].points || 0) > 0
                        ? 'text-gold border-gold/40 roos-flip-in'
                        : 'text-white/40 border-white/15 roos-flip-in'
                      : 'text-white/20 border-white/15'
                  }`}
                >
                  {p2PtsVisible ? p2.answers[i].points || 0 : '—'}
                </div>
              </div>
            )
          })}
        </div>

        <div className="w-full flex flex-col items-center justify-center gap-4">
          <div className="flex flex-col items-center">
            <div className="text-gold/70 text-xs uppercase tracking-[0.28em] font-bold mb-1.5">Kokku</div>
            <div className="bg-[#1a1816] border border-gold/50 rounded-2xl px-12 py-3.5 text-5xl md:text-7xl font-display font-black text-gold tabular-nums">
              {grandTotal}
            </div>
          </div>
          {renderGoalBar(grandTotal, true)}
          {finalPhase === 'end' && (
            <div
              className={`text-xl md:text-3xl font-display font-black uppercase tracking-wider ${
                grandTotal >= GOAL_POINTS ? 'text-emerald-300' : 'text-white/75'
              }`}
            >
              {grandTotal >= GOAL_POINTS
                ? 'Võitjad!'
                : `${Math.max(0, GOAL_POINTS - grandTotal)} punkti jäi puudu`}
            </div>
          )}
        </div>
      </div>
    )
  }

  // --- HOST VIEW ---
  function renderAnswerInputs(player: 'p1' | 'p2') {
    const pState = player === 'p1' ? p1 : p2
    const otherAnswers = player === 'p2' ? p1.answers : null
    return (
      <div className="card-panel p-4 md:p-5 space-y-4 border-white/10 bg-[#1a1816]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h3 className="font-bold text-white text-base">
              {player === 'p1' ? 'Mängija 1 vastused' : 'Mängija 2 vastused'}
            </h3>
            <p className="text-xs text-white/50 tabular-nums mt-0.5">
              Praegune summa: {player === 'p1' ? p1FullTotal : p2FullTotal} p
              {player === 'p2' ? ` · Kokku ${fullGrandTotal} / ${GOAL_POINTS} p` : ''}
            </p>
          </div>
          {player === 'p2' && (
            <button
              type="button"
              onClick={triggerDuplicate}
              className="btn-outline text-xs !py-2 !px-3 border-accent-red/50 text-accent-red hover:bg-accent-red/15 font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Kiirklahv: D"
            >
              <AlertTriangle size={14} />
              <span>Duplikaat [D]</span>
            </button>
          )}
        </div>

        {renderGoalBar(player === 'p1' ? p1FullTotal : fullGrandTotal)}

        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => {
            const p1Norm = otherAnswers?.[i]?.text ? normalizeAnswer(otherAnswers[i].text) : ''
            const curNorm = normalizeAnswer(pState.answers[i].text || '')
            const isDupMatch = Boolean(player === 'p2' && p1Norm && curNorm && p1Norm === curNorm)

            return (
              <div
                key={i}
                className={`p-3 rounded-xl border space-y-2 transition-colors ${
                  isDupMatch
                    ? 'bg-accent-red/10 border-accent-red/50'
                    : 'bg-black/25 border-white/[0.08]'
                }`}
              >
                {finalRound[i]?.question && (
                  <p className="text-xs text-gold/90 font-medium">
                    {i + 1}.{' '}
                    <BilingualText
                      text={finalRound[i].question}
                      translation={showTranslations ? finalRound[i].question_tr : undefined}
                      layout="inline"
                      primaryClassName="text-gold/90"
                      secondaryClassName="text-cream/70"
                    />
                  </p>
                )}
                {otherAnswers?.[i]?.text && (
                  <p className="text-[11px] text-white/45">
                    Mängija 1: <span className="text-white/75 font-semibold">{otherAnswers[i].text}</span>{' '}
                    <span className="tabular-nums">({otherAnswers[i].points} p)</span>
                  </p>
                )}
                {isDupMatch && (
                  <div className="flex items-center justify-between gap-2 text-xs text-amber-300 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle size={13} className="text-accent-red shrink-0" />
                      Sama vastus kui Mängija 1
                    </span>
                    <button
                      type="button"
                      onClick={triggerDuplicate}
                      className="text-[11px] underline hover:text-white whitespace-nowrap shrink-0"
                    >
                      Kuva teleris
                    </button>
                  </div>
                )}
                <div className="flex gap-2 items-center">
                  <div className="text-white/45 text-xs w-5 font-mono tabular-nums shrink-0">{i + 1}.</div>
                  <input
                    ref={(el) => { inputRefs.current[i] = el }}
                    type="text"
                    placeholder="Kirjuta vastus…"
                    className="input-field flex-1 min-w-0"
                    value={pState.answers[i].text}
                    onChange={(e) => handleInput(player, i, 'text', e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        inputRefs.current[i + 1]?.focus()
                      }
                    }}
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    aria-label={`Küsimus ${i + 1} punktid`}
                    className="input-field w-20 text-center text-gold font-bold tabular-nums shrink-0"
                    value={pState.answers[i].points}
                    onChange={(e) => handleInput(player, i, 'points', e.target.value)}
                  />
                </div>
                {finalRound[i]?.answers && finalRound[i].answers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pl-0 sm:pl-7">
                    {finalRound[i].answers.map((a, aIdx) => {
                      const active = pState.answers[i].text === a.text && pState.answers[i].points === a.points
                      return (
                        <button
                          key={`${aIdx}-${a.text}`}
                          type="button"
                          onClick={() => setPresetAnswer(player, i, a.text, a.points, a.text_tr)}
                          className={`text-[11px] px-2.5 py-1 rounded-md border transition whitespace-nowrap ${
                            active
                              ? 'bg-gold/20 border-gold text-gold font-semibold'
                              : 'bg-white/5 hover:bg-gold/15 hover:text-gold border-white/10 text-white/75'
                          }`}
                        >
                          {a.text}
                          {showTranslations && a.text_tr ? ` / ${a.text_tr}` : ''} ({a.points})
                        </button>
                      )
                    })}
                    <button
                      type="button"
                      onClick={() => setPresetAnswer(player, i, pState.answers[i].text || 'Ei vastanud', 0)}
                      className="text-[11px] px-2.5 py-1 rounded-md bg-accent-red/10 text-accent-red border border-accent-red/30 hover:bg-accent-red/20 transition whitespace-nowrap"
                    >
                      0 p
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <button
          type="button"
          onClick={() => clearTimerAndGo(player === 'p1' ? 'p1_reveal' : 'p2_reveal')}
          className="btn-gold w-full py-3 mt-1"
        >
          Edasi: Ava {player === 'p1' ? 'Mängija 1' : 'Mängija 2'} vastused teleris
        </button>
      </div>
    )
  }

  function renderRevealControls(player: 'p1' | 'p2') {
    const pState = player === 'p1' ? p1 : p2
    const nextIdx = Math.floor(pState.revealedCount / 2)
    const nextIsText = pState.revealedCount % 2 === 0
    const nextLabel =
      pState.revealedCount < 10
        ? nextIsText
          ? `Tekst #${nextIdx + 1}: ${pState.answers[nextIdx]?.text || '—'}`
          : `Punktid #${nextIdx + 1}: ${pState.answers[nextIdx]?.points || 0} p`
        : 'Kõik avatud'
    const revealedTotal =
      (p1.revealedCount > 0 ? p1.answers.slice(0, Math.floor(p1.revealedCount / 2)).reduce((s, a) => s + (a.points || 0), 0) : 0) +
      (player === 'p2' && p2.revealedCount > 0
        ? p2.answers.slice(0, Math.floor(p2.revealedCount / 2)).reduce((s, a) => s + (a.points || 0), 0)
        : 0)

    return (
      <div className="card-panel p-6 flex flex-col items-center justify-center gap-4 border-white/10 bg-[#1a1816]">
        <p className="text-white/70 text-sm text-center">
          Ava teleris {player === 'p1' ? 'Mängija 1' : 'Mängija 2'} vastused ja punktid (kliki või vajuta Tühikut).
        </p>
        <div className="w-full max-w-md">{renderGoalBar(revealedTotal)}</div>
        <p className="text-xs text-gold/85 font-mono tabular-nums">
          Avatud: {pState.revealedCount} / 10 · Järgmine: {nextLabel}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => revealNext(player)}
            disabled={pState.revealedCount >= 10}
            className="btn-gold px-7 py-3 rounded-xl font-bold uppercase tracking-wider disabled:opacity-40 whitespace-nowrap"
          >
            {pState.revealedCount < 10 ? (nextIsText ? 'Ava tekst [Tühik]' : 'Ava punktid [Tühik]') : 'Kõik avatud'}
          </button>
          {pState.revealedCount > 0 && (
            <button
              type="button"
              onClick={() => hideLast(player)}
              className="btn-outline px-4 py-3 rounded-xl text-xs flex items-center gap-1.5 whitespace-nowrap"
              title="Peida viimane avamine"
            >
              <RotateCcw size={14} />
              <span>Tagasi</span>
            </button>
          )}
        </div>
        {pState.revealedCount >= 10 && (
          <button
            type="button"
            onClick={() =>
              player === 'p1'
                ? clearTimerAndGo('p2_intro')
                : update({ finalPhase: 'end', confettiAt: Date.now(), finalTimerEndsAt: undefined })
            }
            className="btn-outline px-6 py-2.5 mt-2 border-gold/50 text-gold hover:bg-gold/10 font-semibold whitespace-nowrap"
          >
            {player === 'p1' ? 'Edasi: Mängija 2' : 'Näita lõpptulemust'}
          </button>
        )}
      </div>
    )
  }

  function renderTimerPanel(player: 'p1' | 'p2') {
    const defaultSec = player === 'p1' ? 20 : 25
    const running = Boolean(state.finalTimerEndsAt)
    return (
      <div className="card-panel p-6 flex flex-col items-center justify-center gap-5 border-white/10 bg-[#1a1816]">
        <div
          className={`text-6xl font-display font-black tabular-nums ${
            running && timeLeft <= 5 && timeLeft > 0 ? 'text-accent-red' : 'text-white'
          }`}
        >
          {running ? `${timeLeft}s` : `${defaultSec}s`}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {TIMER_PRESETS.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => startTimer(sec)}
              className={`btn-outline text-xs !py-2 !px-3.5 flex items-center gap-1 whitespace-nowrap ${
                sec === defaultSec ? 'border-gold/50 text-gold' : ''
              }`}
            >
              <Clock size={13} />
              <span>{sec}s</span>
            </button>
          ))}
          {running && (
            <button
              type="button"
              onClick={stopTimer}
              className="btn-outline text-xs !py-2 !px-3.5 flex items-center gap-1 text-white/70 whitespace-nowrap"
            >
              <Square size={12} />
              <span>Peata</span>
            </button>
          )}
        </div>
        <div className="flex flex-wrap justify-center gap-2.5">
          {player === 'p2' && (
            <button
              type="button"
              onClick={triggerDuplicate}
              className="btn-outline px-5 py-2.5 border-accent-red/60 text-accent-red hover:bg-accent-red/15 font-bold flex items-center gap-1.5 whitespace-nowrap"
              title="Kiirklahv: D"
            >
              <AlertTriangle size={15} />
              <span>Duplikaat [D]</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => clearTimerAndGo(player === 'p1' ? 'p1_input' : 'p2_input')}
            className="btn-gold px-6 whitespace-nowrap"
          >
            Sisesta vastused
          </button>
        </div>
        {finalRound.length > 0 && (
          <div className="w-full text-left bg-black/30 p-4 rounded-xl space-y-2 mt-1 text-sm text-white/85">
            <p className="font-semibold text-gold text-xs uppercase tracking-wider">Küsimused abiks</p>
            {finalRound.map((q, i) => (
              <p key={i}>
                <span className="text-white/45 font-mono mr-1.5 tabular-nums">{i + 1}.</span>
                <BilingualText
                  text={q.question}
                  translation={showTranslations ? q.question_tr : undefined}
                  layout="inline"
                  secondaryClassName="text-gold/75"
                />
              </p>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col min-h-[70vh] bg-[#121110] overflow-y-auto max-w-3xl mx-auto rounded-2xl border border-white/[0.08]">
      <div className="p-4 border-b border-white/10 flex items-center justify-between gap-2 sticky top-0 bg-[#121110]/95 backdrop-blur z-10 flex-wrap">
        <div>
          <h2 className="text-gold font-display font-bold uppercase tracking-wide">Suur Finaal</h2>
          <div className="text-xs text-white/50">{PHASE_LABELS[finalPhase] || finalPhase}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {hasFinalTranslations && (
            <>
              <button
                type="button"
                onClick={() => update({ showTranslations: !showTranslations })}
                className={`btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1.5 whitespace-nowrap ${
                  showTranslations ? 'border-gold/60 text-gold bg-gold/10' : 'text-stone border-white/20'
                }`}
                title="Näita või peida küsimuste ja vastuste tõlked"
              >
                <Languages size={13} />
                <span>{showTranslations ? 'Tõlked: sees' : 'Tõlked: väljas'}</span>
              </button>
              {showTranslations && (
                <div className="inline-flex items-center rounded-lg border border-gold/35 bg-bg overflow-hidden">
                  <button
                    type="button"
                    disabled={translationSize === 'sm'}
                    onClick={() => stepTranslationSize(-1)}
                    className="px-2 py-1.5 text-xs font-bold text-cream/80 hover:text-gold hover:bg-gold/10 disabled:opacity-30 transition"
                    title="Väiksem tõlketekst"
                  >
                    A−
                  </button>
                  <span className="px-1.5 text-[11px] font-mono font-bold text-gold">
                    {TR_LABELS[translationSize]}
                  </span>
                  <button
                    type="button"
                    disabled={translationSize === 'xl'}
                    onClick={() => stepTranslationSize(1)}
                    className="px-2 py-1.5 text-xs font-bold text-cream/80 hover:text-gold hover:bg-gold/10 disabled:opacity-30 transition"
                    title="Suurem tõlketekst"
                  >
                    A+
                  </button>
                </div>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => update({ finalPhase: 'none', finalTimerEndsAt: undefined, duplicateAlert: false })}
            className="btn-outline text-xs !py-1.5 !px-3 text-white/65 border-white/20 whitespace-nowrap shrink-0"
          >
            Välju finaalist
          </button>
        </div>
      </div>

      {state.duplicateAlert && (
        <div className="mx-4 mt-4 rounded-xl border border-accent-red/50 bg-accent-red/10 px-4 py-2.5 text-center text-sm font-semibold text-amber-200">
          Duplikaadi märguanne kuvatakse teleris
        </div>
      )}

      <div className="p-4 space-y-4">
        {finalPhase === 'intro' && (
          <div className="card-panel p-6 flex flex-col items-center justify-center gap-4 border-white/10 bg-[#1a1816]">
            <p className="text-white/70 text-center max-w-md">
              Teleris kuvatakse „Suur Finaal“. Mängija 2 ootab väljaspool ruumi või ei vaata ekraani.
            </p>
            <button
              type="button"
              onClick={() => clearTimerAndGo('p1_timer')}
              className="btn-gold px-8 py-3 rounded-xl font-bold uppercase tracking-wider whitespace-nowrap"
            >
              Edasi: Mängija 1 kell (20s)
            </button>
          </div>
        )}

        {finalPhase === 'p1_timer' && renderTimerPanel('p1')}
        {finalPhase === 'p1_input' && renderAnswerInputs('p1')}
        {finalPhase === 'p1_reveal' && renderRevealControls('p1')}

        {finalPhase === 'p2_intro' && (
          <div className="card-panel p-6 flex flex-col items-center justify-center gap-4 border-white/10 bg-[#1a1816]">
            <p className="text-white/70 text-center max-w-md">
              Mängija 2 on valmis. Tal on 25 sekundit ja korduvad vastused tähistatakse duplikaadi heliga (klahv D).
            </p>
            <button
              type="button"
              onClick={() => clearTimerAndGo('p2_timer')}
              className="btn-gold px-8 py-3 rounded-xl font-bold uppercase tracking-wider whitespace-nowrap"
            >
              Edasi: Mängija 2 kell (25s)
            </button>
          </div>
        )}

        {finalPhase === 'p2_timer' && renderTimerPanel('p2')}
        {finalPhase === 'p2_input' && renderAnswerInputs('p2')}
        {finalPhase === 'p2_reveal' && renderRevealControls('p2')}

        {finalPhase === 'end' && (
          <div className="card-panel p-8 text-center space-y-5 border-gold/30 bg-[#1a1816]">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-gold/10 border border-gold/30 flex items-center justify-center text-gold">
              <Trophy size={28} />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-gold/70 mb-1">Finaali tulemus</p>
              <div className="text-5xl font-display font-black text-gold tabular-nums">{fullGrandTotal} p</div>
              <p className={`text-sm font-semibold mt-2 ${fullGrandTotal >= GOAL_POINTS ? 'text-emerald-300' : 'text-white/60'}`}>
                {fullGrandTotal >= GOAL_POINTS
                  ? `Eesmärk (${GOAL_POINTS} p) saavutatud — võitjad!`
                  : `${Math.max(0, GOAL_POINTS - fullGrandTotal)} punkti jäi eesmärgist puudu`}
              </p>
            </div>
            <div className="max-w-md mx-auto">{renderGoalBar(fullGrandTotal)}</div>
            <div className="grid grid-cols-2 gap-3 text-sm max-w-sm mx-auto">
              <div className="rounded-xl bg-black/25 border border-white/10 p-3">
                <div className="text-white/50 text-xs">Mängija 1</div>
                <div className="font-bold text-white tabular-nums text-lg">{p1FullTotal} p</div>
              </div>
              <div className="rounded-xl bg-black/25 border border-white/10 p-3">
                <div className="text-white/50 text-xs">Mängija 2</div>
                <div className="font-bold text-white tabular-nums text-lg">{p2FullTotal} p</div>
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => update({ finalPhase: 'none', finalTimerEndsAt: undefined, duplicateAlert: false })}
                className="btn-gold px-6 py-2.5 whitespace-nowrap"
              >
                Tagasi mängulauale
              </button>
              {!confirmRestart ? (
                <button
                  type="button"
                  onClick={() => setConfirmRestart(true)}
                  className="btn-outline px-6 py-2.5 whitespace-nowrap"
                >
                  Korda finaali
                </button>
              ) : (
                <div className="flex items-center gap-2 bg-white/5 border border-white/15 rounded-xl px-3 py-1.5">
                  <span className="text-xs text-white/75 whitespace-nowrap">Nulli vastused?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmRestart(false)
                      update({
                        finalPhase: 'intro',
                        finalTimerEndsAt: undefined,
                        p1: { answers: emptyAnswers(), revealedCount: 0 },
                        p2: { answers: emptyAnswers(), revealedCount: 0 },
                        duplicateAlert: false,
                      })
                    }}
                    className="btn-gold text-xs !py-1 !px-3 whitespace-nowrap"
                  >
                    Jah
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRestart(false)}
                    className="text-xs text-white/60 hover:text-white px-2 py-1 whitespace-nowrap"
                  >
                    Ei
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
