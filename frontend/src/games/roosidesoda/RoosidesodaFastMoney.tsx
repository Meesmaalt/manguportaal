import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, RotateCcw, Trophy } from 'lucide-react'
import type { RoosidesodaState } from './types'
import { playSound, sounds, playFx } from '@/lib/audio'
import { confettiBurst } from '@/lib/confettiBurst'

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

function emptyAnswers() {
  return Array.from({ length: 5 }, () => ({ text: '', points: 0 }))
}

export default function RoosidesodaFastMoney({ state, update, isHost }: Props) {
  const finalPhase = state.finalPhase || 'intro'
  const p1 = state.p1?.answers?.length === 5 ? state.p1 : { answers: emptyAnswers(), revealedCount: state.p1?.revealedCount || 0 }
  const p2 = state.p2?.answers?.length === 5 ? state.p2 : { answers: emptyAnswers(), revealedCount: state.p2?.revealedCount || 0 }
  const finalRound = state.packData.finalRound || []

  const [timeLeft, setTimeLeft] = useState(0)
  const lastTickRef = useRef<number | null>(null)
  const dupTimeoutRef = useRef<number | null>(null)
  const endConfettiRef = useRef(false)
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
    const interval = window.setInterval(tick, 250)
    return () => window.clearInterval(interval)
  }, [state.finalTimerEndsAt, finalPhase, isHost])

  useEffect(() => {
    if (finalPhase === 'end' && !endConfettiRef.current) {
      const total =
        p1.answers.reduce((sum, a) => sum + (a.points || 0), 0) +
        p2.answers.reduce((sum, a) => sum + (a.points || 0), 0)
      if (total >= 200) {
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

  function clearTimerAndGo(nextPhase: RoosidesodaState['finalPhase']) {
    if (!isHost) return
    update({ finalPhase: nextPhase, finalTimerEndsAt: undefined })
  }

  function triggerDuplicate() {
    if (!isHost) return
    if (dupTimeoutRef.current) window.clearTimeout(dupTimeoutRef.current)
    try {
      playFx('duplicate')
    } catch {}
    update({
      duplicateAlert: true,
      duplicateAlertText: 'See vastus on juba öeldud — ütle teine vastus!',
      soundEffectTrigger: { type: 'duplicate', at: Date.now() },
    })
    dupTimeoutRef.current = window.setTimeout(() => {
      update({ duplicateAlert: false })
      dupTimeoutRef.current = null
    }, 2800)
  }

  function handleInput(player: 'p1' | 'p2', idx: number, field: 'text' | 'points', value: string | number) {
    if (!isHost) return
    const source = player === 'p1' ? p1 : p2
    const nextAnswers = source.answers.map((a, i) => (i === idx ? { ...a, [field]: value } : a))
    update({ [player]: { ...source, answers: nextAnswers } })
  }

  function setPresetAnswer(player: 'p1' | 'p2', idx: number, text: string, points: number) {
    if (!isHost) return
    const source = player === 'p1' ? p1 : p2
    const nextAnswers = source.answers.map((a, i) => (i === idx ? { text, points } : a))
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

  // --- TV VIEW ---
  if (!isHost) {
    const duplicateOverlay = state.duplicateAlert ? (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
        <div className="card-panel p-8 max-w-xl mx-4 text-center border border-accent-red/70 bg-[#1a0b10] shadow-2xl">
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
        <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh]">
          {duplicateOverlay}
          <p className="text-xs uppercase tracking-[0.35em] text-gold/70 mb-3">Rooside Sõda</p>
          <h1 className="text-5xl md:text-8xl font-display font-black text-gold text-center uppercase tracking-wide">
            Suur Finaal
          </h1>
        </div>
      )
    }

    if (finalPhase === 'p1_timer' || finalPhase === 'p2_timer') {
      return (
        <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] relative">
          {duplicateOverlay}
          <p className="text-xs uppercase tracking-[0.3em] text-white/50 mb-4">
            {finalPhase === 'p1_timer' ? 'Mängija 1' : 'Mängija 2'}
          </p>
          <div className={`text-[160px] md:text-[240px] font-display font-black leading-none tabular-nums tracking-tight ${
            state.finalTimerEndsAt && timeLeft <= 5 && timeLeft > 0 ? 'text-accent-red' : 'text-white'
          }`}>
            {state.finalTimerEndsAt ? timeLeft : (finalPhase === 'p1_timer' ? 20 : 25)}
          </div>
        </div>
      )
    }

    const totalP1 = p1.revealedCount > 0 ? p1.answers.slice(0, Math.floor(p1.revealedCount / 2)).reduce((sum, a) => sum + (a.points || 0), 0) : 0
    const totalP2 = p2.revealedCount > 0 ? p2.answers.slice(0, Math.floor(p2.revealedCount / 2)).reduce((sum, a) => sum + (a.points || 0), 0) : 0
    const grandTotal = totalP1 + totalP2

    return (
      <div className="flex-1 flex flex-col items-center justify-center max-w-5xl mx-auto w-full p-4 md:p-8">
        {duplicateOverlay}
        <div className="grid grid-cols-[1fr_76px_1fr_76px] md:grid-cols-[1fr_104px_1fr_104px] gap-2.5 md:gap-3 w-full bg-[#0b1526] p-4 md:p-6 rounded-2xl border border-white/10 shadow-2xl">
          {Array.from({ length: 5 }).map((_, i) => {
            const p1TextVisible = p1.revealedCount > i * 2
            const p1PtsVisible = p1.revealedCount > i * 2 + 1
            const p2Allowed = finalPhase === 'p2_reveal' || finalPhase === 'end'
            const p2TextVisible = p2Allowed && p2.revealedCount > i * 2
            const p2PtsVisible = p2Allowed && p2.revealedCount > i * 2 + 1

            return (
              <div key={i} className="contents text-lg md:text-3xl font-display uppercase tracking-wider font-bold">
                <div className="bg-[#102344] border border-white/15 rounded-lg flex items-center px-4 md:px-5 py-3 md:py-4 overflow-hidden">
                  {p1TextVisible ? (
                    <span className="text-white truncate">{p1.answers[i].text || '—'}</span>
                  ) : (
                    <span className="text-white/15">···</span>
                  )}
                </div>
                <div className="bg-[#102344] border border-white/15 rounded-lg flex items-center justify-center py-3 md:py-4 text-accent-cyan tabular-nums">
                  {p1PtsVisible ? p1.answers[i].points || 0 : '—'}
                </div>

                <div className="bg-[#102344] border border-white/15 rounded-lg flex items-center px-4 md:px-5 py-3 md:py-4 overflow-hidden">
                  {p2TextVisible ? (
                    <span className="text-white truncate">{p2.answers[i].text || '—'}</span>
                  ) : (
                    <span className="text-white/15">{p2Allowed ? '···' : ''}</span>
                  )}
                </div>
                <div className="bg-[#102344] border border-white/15 rounded-lg flex items-center justify-center py-3 md:py-4 text-accent-cyan tabular-nums">
                  {p2PtsVisible ? p2.answers[i].points || 0 : '—'}
                </div>
              </div>
            )
          })}
        </div>

        <div className="mt-8 flex flex-col items-center justify-center">
          <div className="text-gold/70 text-xs md:text-sm uppercase tracking-[0.28em] font-bold mb-1.5">
            Kokku
          </div>
          <div className="bg-[#0d1626] border border-gold/50 rounded-2xl px-12 py-4 text-5xl md:text-7xl font-display font-black text-gold tabular-nums">
            {grandTotal}
          </div>
          {finalPhase === 'end' && (
            <div className={`mt-5 text-xl md:text-3xl font-display font-black uppercase tracking-wider ${
              grandTotal >= 200 ? 'text-emerald-300' : 'text-white/70'
            }`}>
              {grandTotal >= 200 ? 'Võitjad!' : `${Math.max(0, 200 - grandTotal)} punkti jäi puudu`}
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
      <div className="card-panel p-4 md:p-5 space-y-3 border-white/10 bg-[#0d1626]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div>
            <h3 className="font-bold text-accent-cyan">
              {player === 'p1' ? 'Mängija 1 vastused' : 'Mängija 2 vastused'}
            </h3>
            <p className="text-xs text-white/45 tabular-nums">
              Praegune summa: {player === 'p1' ? p1FullTotal : p2FullTotal} p
              {player === 'p2' ? ` (kokku ${fullGrandTotal} p)` : ''}
            </p>
          </div>
          {player === 'p2' && (
            <button
              type="button"
              onClick={triggerDuplicate}
              className="btn-outline text-xs !py-1.5 !px-3 border-accent-red/60 text-accent-red hover:bg-accent-red/15 font-bold flex items-center gap-1.5"
              title="Kiirklahv: D"
            >
              <AlertTriangle size={13} />
              <span>Duplikaat [D]</span>
            </button>
          )}
        </div>

        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="p-3 rounded-xl bg-black/25 border border-white/[0.08] space-y-2">
            {finalRound[i]?.question && (
              <p className="text-xs text-gold/85 font-medium">
                {i + 1}. {finalRound[i].question}
              </p>
            )}
            {otherAnswers?.[i]?.text && (
              <p className="text-[11px] text-white/45">
                Mängija 1 vastas: <span className="text-white/75 font-semibold">{otherAnswers[i].text}</span> ({otherAnswers[i].points}p)
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
              <div className="text-white/50 text-xs w-5 font-bold tabular-nums">{i + 1}.</div>
              <input
                type="text"
                placeholder="Vastus..."
                className="input-field flex-1"
                value={pState.answers[i].text}
                onChange={(e) => handleInput(player, i, 'text', e.target.value)}
              />
              <select
                className="input-field w-full sm:w-36 text-accent-cyan font-bold tabular-nums"
                value={pState.answers[i].points}
                onChange={(e) => handleInput(player, i, 'points', Number(e.target.value))}
              >
                <option value={0}>0 p</option>
                {finalRound[i]?.answers?.map((a, aIdx) => (
                  <option key={`${aIdx}-${a.text}`} value={a.points}>
                    {a.points}p ({a.text})
                  </option>
                ))}
                {Array.from({ length: 100 }).map((_, idx) => {
                  const val = 100 - idx
                  return (
                    <option key={`man-${val}`} value={val}>
                      {val}p
                    </option>
                  )
                })}
              </select>
            </div>
            {finalRound[i]?.answers && finalRound[i].answers.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pl-0 sm:pl-7">
                {finalRound[i].answers.map((a, aIdx) => (
                  <button
                    key={`${aIdx}-${a.text}`}
                    type="button"
                    onClick={() => setPresetAnswer(player, i, a.text, a.points)}
                    className="text-[11px] px-2 py-0.5 rounded-md bg-white/5 hover:bg-gold/15 hover:text-gold border border-white/10 text-white/70 transition"
                  >
                    {a.text} ({a.points}p)
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setPresetAnswer(player, i, pState.answers[i].text || 'Valesti', 0)}
                  className="text-[11px] px-2 py-0.5 rounded-md bg-accent-red/10 text-accent-red border border-accent-red/30 hover:bg-accent-red/20 transition"
                >
                  0 p
                </button>
              </div>
            )}
          </div>
        ))}

        <button
          type="button"
          onClick={() => clearTimerAndGo(player === 'p1' ? 'p1_reveal' : 'p2_reveal')}
          className="btn-gold w-full py-3 mt-2"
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

    return (
      <div className="card-panel p-6 flex flex-col items-center justify-center gap-4 border-white/10 bg-[#0d1626]">
        <p className="text-white/70 text-sm text-center">
          Ava teleris {player === 'p1' ? 'Mängija 1' : 'Mängija 2'} vastused ja punktid (kliki või vajuta Tühikut).
        </p>
        <p className="text-xs text-gold/80 font-mono tabular-nums">
          Avatud: {pState.revealedCount} / 10 · Järgmine: {nextLabel}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => revealNext(player)}
            disabled={pState.revealedCount >= 10}
            className="btn-gold px-7 py-3 rounded-xl font-bold uppercase tracking-wider disabled:opacity-40"
          >
            {pState.revealedCount < 10 ? (nextIsText ? 'Ava tekst [Tühik]' : 'Ava punktid [Tühik]') : 'Kõik avatud'}
          </button>
          {pState.revealedCount > 0 && (
            <button
              type="button"
              onClick={() => hideLast(player)}
              className="btn-outline px-4 py-3 rounded-xl text-xs flex items-center gap-1.5"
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
            className="btn-outline px-6 py-2.5 mt-2 border-gold/50 text-gold hover:bg-gold/10 font-semibold"
          >
            {player === 'p1' ? 'Edasi: Mängija 2' : 'Näita lõpptulemust'}
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col min-h-[70vh] bg-[#070d18] overflow-y-auto max-w-3xl mx-auto rounded-2xl border border-white/[0.08]">
      <div className="p-4 border-b border-white/10 flex items-center justify-between gap-2 sticky top-0 bg-[#070d18]/95 backdrop-blur z-10">
        <div>
          <h2 className="text-gold font-display font-bold uppercase tracking-wide">Suur Finaal</h2>
          <div className="text-xs text-white/50">{PHASE_LABELS[finalPhase] || finalPhase}</div>
        </div>
        <button
          type="button"
          onClick={() => update({ finalPhase: 'none', finalTimerEndsAt: undefined })}
          className="btn-outline text-xs !py-1.5 !px-3 text-white/60 border-white/20"
        >
          Välju finaalist
        </button>
      </div>

      {state.duplicateAlert && (
        <div className="mx-4 mt-4 rounded-xl border border-accent-red/50 bg-accent-red/10 px-4 py-2.5 text-center text-sm font-semibold text-amber-200">
          Duplikaadi märguanne kuvatakse teleris
        </div>
      )}

      <div className="p-4 space-y-4">
        {finalPhase === 'intro' && (
          <div className="card-panel p-6 flex flex-col items-center justify-center gap-4 border-white/10 bg-[#0d1626]">
            <p className="text-white/70 text-center">Teleris kuvatakse „Suur Finaal“. Mängija 1 on valmis.</p>
            <button
              type="button"
              onClick={() => clearTimerAndGo('p1_timer')}
              className="btn-gold px-8 py-3 rounded-xl font-bold uppercase tracking-wider"
            >
              Edasi: Mängija 1 kell (20s)
            </button>
          </div>
        )}

        {finalPhase === 'p1_timer' && (
          <div className="card-panel p-6 flex flex-col items-center justify-center gap-5 border-white/10 bg-[#0d1626]">
            <div className="text-6xl font-display font-black text-white tabular-nums">
              {state.finalTimerEndsAt ? `${timeLeft}s` : '20s'}
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => startTimer(20)} className="btn-outline px-6">
                {state.finalTimerEndsAt ? 'Taaskäivita 20s' : 'Start 20s'}
              </button>
              <button type="button" onClick={() => clearTimerAndGo('p1_input')} className="btn-gold px-6">
                Sisesta vastused
              </button>
            </div>
            {finalRound.length > 0 && (
              <div className="w-full text-left bg-black/30 p-4 rounded-xl space-y-2 mt-2 text-sm text-white/80">
                <p className="font-bold text-gold text-xs uppercase tracking-wider">Küsimused abiks</p>
                {finalRound.map((q, i) => (
                  <p key={i}>
                    {i + 1}. {q.question}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {finalPhase === 'p1_input' && renderAnswerInputs('p1')}
        {finalPhase === 'p1_reveal' && renderRevealControls('p1')}

        {finalPhase === 'p2_intro' && (
          <div className="card-panel p-6 flex flex-col items-center justify-center gap-4 border-white/10 bg-[#0d1626]">
            <p className="text-white/70 text-center">Mängija 2 on valmis (ta ei näinud Mängija 1 vastuseid).</p>
            <button
              type="button"
              onClick={() => clearTimerAndGo('p2_timer')}
              className="btn-gold px-8 py-3 rounded-xl font-bold uppercase tracking-wider"
            >
              Edasi: Mängija 2 kell (25s)
            </button>
          </div>
        )}

        {finalPhase === 'p2_timer' && (
          <div className="card-panel p-6 flex flex-col items-center justify-center gap-5 border-white/10 bg-[#0d1626]">
            <div className="text-6xl font-display font-black text-white tabular-nums">
              {state.finalTimerEndsAt ? `${timeLeft}s` : '25s'}
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => startTimer(25)} className="btn-outline px-6">
                {state.finalTimerEndsAt ? 'Taaskäivita 25s' : 'Start 25s'}
              </button>
              <button
                type="button"
                onClick={triggerDuplicate}
                className="btn-outline px-5 py-2.5 border-accent-red/60 text-accent-red hover:bg-accent-red/15 font-bold flex items-center gap-1.5"
                title="Kiirklahv: D"
              >
                <AlertTriangle size={15} />
                <span>Duplikaat [D]</span>
              </button>
              <button type="button" onClick={() => clearTimerAndGo('p2_input')} className="btn-gold px-6">
                Sisesta vastused
              </button>
            </div>
            {finalRound.length > 0 && (
              <div className="w-full text-left bg-black/30 p-4 rounded-xl space-y-2 mt-2 text-sm text-white/80">
                <p className="font-bold text-gold text-xs uppercase tracking-wider">Küsimused abiks</p>
                {finalRound.map((q, i) => (
                  <p key={i}>
                    {i + 1}. {q.question}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {finalPhase === 'p2_input' && renderAnswerInputs('p2')}
        {finalPhase === 'p2_reveal' && renderRevealControls('p2')}

        {finalPhase === 'end' && (
          <div className="card-panel p-8 text-center space-y-5 border-gold/30 bg-[#0d1626]">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-gold/10 border border-gold/30 flex items-center justify-center text-gold">
              <Trophy size={28} />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-gold/70 mb-1">Finaali tulemus</p>
              <div className="text-5xl font-display font-black text-gold tabular-nums">{fullGrandTotal} p</div>
              <p className={`text-sm font-semibold mt-2 ${fullGrandTotal >= 200 ? 'text-emerald-300' : 'text-white/60'}`}>
                {fullGrandTotal >= 200
                  ? 'Eesmärk (200 p) saavutatud — võitjad!'
                  : `${Math.max(0, 200 - fullGrandTotal)} punkti jäi eesmärgist puudu`}
              </p>
            </div>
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
                onClick={() => update({ finalPhase: 'none', finalTimerEndsAt: undefined })}
                className="btn-gold px-6 py-2.5"
              >
                Tagasi mängulauale
              </button>
              <button
                type="button"
                onClick={() =>
                  update({
                    finalPhase: 'intro',
                    finalTimerEndsAt: undefined,
                    p1: { answers: emptyAnswers(), revealedCount: 0 },
                    p2: { answers: emptyAnswers(), revealedCount: 0 },
                    duplicateAlert: false,
                  })
                }
                className="btn-outline px-6 py-2.5"
              >
                Korda finaali
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
