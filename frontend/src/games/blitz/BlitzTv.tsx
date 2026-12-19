import { useEffect, useMemo, useRef, useState } from 'react'
import type { BlitzState } from './types'
import { sortedPlayers } from './types'
import { teamTotals } from './logic'
import { BlitzStage, AnswerShape, BLITZ_ANSWER_STYLE } from './BlitzStage'
import { confettiBurst } from '@/lib/confettiBurst'
import { playFx } from '@/lib/audio'
import {
  isBlitzAudioMuted,
  setBlitzAudioMuted,
  startBlitzBgm,
  stopBlitzBgm,
  playCountdownTick,
  playRevealStinger,
  playPodiumFanfare,
  playReactionPop,
  playStreakSound,
} from './blitzAudio'
import { appUrl } from '@/lib/config'
import { Trophy, Zap, Volume2, VolumeX, Flame, TrendingUp } from 'lucide-react'
import BilingualText from '@/components/BilingualText'

export default function BlitzTv({ state, sessionCode }: { state: BlitzState; sessionCode?: string }) {
  const code = sessionCode || state.code || ''
  const q = state.questions[state.qIndex]
  const ranked = useMemo(() => sortedPlayers(state.players), [state.players])
  const currentDuration = q?.timeLimit || state.secondsPerQuestion || 20
  const remaining = useCountdown(
    state.phase === 'question' ? state.questionStartedAt : undefined,
    currentDuration
  )
  const answered = Object.keys(state.answers || {}).length
  const isFinal =
    !state.isWarmup &&
    state.questions.length > 0 &&
    state.qIndex === state.questions.length - 1 &&
    (state.phase === 'question' || state.phase === 'countdown' || state.phase === 'reveal')
  const isGolden = !state.isWarmup && (q?.pointsMultiplier === 2 || isFinal)
  const [soundEnabled, setSoundEnabled] = useState(!isBlitzAudioMuted())

  const lastTick = useRef<number | null>(null)
  const prevPlayerCount = useRef(state.players?.length || 0)
  const prevReactionCount = useRef(state.reactions?.length || 0)
  const prevPhaseRef = useRef<BlitzState['phase'] | null>(null)
  const lastStreakAtRef = useRef<number | undefined>(state.streakEvent?.at)
  const lastFinalConfettiRef = useRef<number | null>(null)

  const rankedWithTie = useMemo(() => {
    let lastScore: number | null = null
    let lastRank = 1
    return ranked.map((p, i) => {
      const rank = lastScore === p.score ? lastRank : i + 1
      lastScore = p.score
      lastRank = rank
      return { ...p, rank }
    })
  }, [ranked])

  const hasWinnerTie =
    ranked.length >= 2 && ranked[0].score > 0 && ranked[0].score === ranked[1].score

  function toggleSound() {
    const next = !soundEnabled
    setSoundEnabled(next)
    setBlitzAudioMuted(!next)
    if (next) {
      if (state.phase === 'lobby') startBlitzBgm('lobby')
      else if (state.phase === 'question') startBlitzBgm('question')
    } else {
      stopBlitzBgm()
    }
  }

  // Gate reveal/podium stingers on actual phase transitions (avoid replaying on reload)
  useEffect(() => {
    const prev = prevPhaseRef.current
    prevPhaseRef.current = state.phase
    if (!soundEnabled) {
      stopBlitzBgm()
      return
    }
    if (state.phase === 'lobby') {
      startBlitzBgm('lobby')
    } else if (state.phase === 'question') {
      startBlitzBgm('question')
    } else if (state.phase === 'reveal') {
      stopBlitzBgm()
      if (prev != null && prev !== 'reveal') playRevealStinger()
    } else if (state.phase === 'podium') {
      stopBlitzBgm()
      if (prev != null && prev !== 'podium') playPodiumFanfare()
    } else {
      stopBlitzBgm()
    }
    return () => {
      stopBlitzBgm()
    }
  }, [state.phase, soundEnabled, state.qIndex])

  // Player join sound
  useEffect(() => {
    const n = state.players?.length || 0
    if (state.phase === 'lobby' && n > prevPlayerCount.current) playFx('join')
    prevPlayerCount.current = n
  }, [state.players?.length, state.phase])

  // Reaction pop sound
  useEffect(() => {
    const rCount = state.reactions?.length || 0
    if (rCount > prevReactionCount.current) {
      playReactionPop()
    }
    prevReactionCount.current = rCount
  }, [state.reactions?.length])

  // Streak celebration (only when a new streakEvent timestamp arrives)
  useEffect(() => {
    const at = state.streakEvent?.at
    if (!at || at === lastStreakAtRef.current) return
    lastStreakAtRef.current = at
    if (state.streakEvent && state.phase === 'reveal' && state.streakEvent.streak >= 3) {
      confettiBurst({ particleCount: 55, spread: 55, y: 0.35 })
      playStreakSound(state.streakEvent.streak)
    }
  }, [state.streakEvent?.at, state.phase])

  // Podium celebration (only on transition into podium)
  const prevConfettiPhaseRef = useRef<BlitzState['phase']>(state.phase)
  useEffect(() => {
    const prev = prevConfettiPhaseRef.current
    prevConfettiPhaseRef.current = state.phase
    if (state.phase === 'podium' && prev !== 'podium') {
      confettiBurst({ particleCount: 140, spread: 85, y: 0.5 })
      const t = window.setTimeout(() => confettiBurst({ particleCount: 80, spread: 65, y: 0.65 }), 420)
      return () => clearTimeout(t)
    }
  }, [state.phase])

  // Countdown ticking in final 5 seconds
  useEffect(() => {
    if (state.phase !== 'question' || remaining == null) return
    if (remaining <= 5 && remaining > 0 && lastTick.current !== remaining) {
      lastTick.current = remaining
      playCountdownTick(remaining)
    }
    if (remaining === 0) lastTick.current = null
  }, [remaining, state.phase])

  // Final question entrance confetti (once per final question index)
  useEffect(() => {
    if (isFinal && state.phase === 'countdown' && lastFinalConfettiRef.current !== state.qIndex) {
      lastFinalConfettiRef.current = state.qIndex
      confettiBurst({ particleCount: 65, spread: 55, y: 0.3 })
    }
  }, [isFinal, state.phase, state.qIndex])

  const totalAnswersInReveal = useMemo(() => {
    if (!state.lastAnswerDist) return 0
    return Object.values(state.lastAnswerDist).reduce((sum, count) => sum + count, 0)
  }, [state.lastAnswerDist])

  const resultsUrl = appUrl(`/blitz/${code}/tulemused`)
  const hasBarDist =
    state.phase === 'reveal' &&
    q &&
    (q.type === 'quiz' || q.type === 'true_false' || q.type === 'multi' || !q.type)

  return (
    <BlitzStage final={isFinal}>
      <FloatingReactions reactions={state.reactions || []} />

      <div className="min-h-screen flex flex-col px-5 md:px-10 py-4 relative z-10">
        {/* Top bar */}
        <div className="max-w-7xl mx-auto w-full mb-2">
          <div className="blitz-header-bar w-full !mb-0 flex items-center justify-between">
            <div className="flex items-center gap-2.5 font-display text-2xl md:text-3xl blitz-logo">
              <Zap className="text-[#dfba58]" size={24} />
              BLITZ
            </div>

            <div className="flex items-center gap-3">
              {state.phase === 'question' && (
                <span className="rounded-full px-3.5 py-1 text-xs font-semibold bg-white/[0.06] border border-white/10 text-[#f3dc9a] tabular-nums">
                  {answered}/{state.players.length} vastanud
                </span>
              )}

              {state.isWarmup && state.phase !== 'lobby' && (
                <span className="rounded-full px-3 py-1 text-xs font-semibold bg-sky-500/15 border border-sky-400/35 text-sky-200">
                  Proovivoor
                </span>
              )}

              <button
                type="button"
                onClick={toggleSound}
                className="rounded-full px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 bg-white/[0.06] border border-white/10 hover:bg-white/[0.12] transition cursor-pointer text-white/85"
                title={soundEnabled ? 'Vaigista heli' : 'Lülita heli sisse'}
              >
                {soundEnabled ? (
                  <Volume2 size={15} className="text-emerald-400" />
                ) : (
                  <VolumeX size={15} className="text-white/40" />
                )}
                <span className="hidden sm:inline">{soundEnabled ? 'Heli sees' : 'Heli väljas'}</span>
              </button>

              {(state.phase === 'lobby' || state.phase === 'podium') && code && (
                <span className="blitz-code-pill text-sm md:text-base">{code}</span>
              )}
            </div>
          </div>
        </div>

        {/* Golden Question Banner */}
        {isGolden && state.phase !== 'lobby' && state.phase !== 'podium' && (
          <div className="text-center mb-2">
            <span className="inline-flex items-center gap-2 px-4 py-1 rounded-full font-display font-bold text-[#f3dc9a] text-xs md:text-sm uppercase tracking-[0.16em] bg-[#dfba58]/15 border border-[#dfba58]/50">
              ★ 2× punktid · {isFinal ? 'Viimane küsimus' : 'Kuldne küsimus'}
            </span>
          </div>
        )}

        {/* Reveal Highlight Badges */}
        {state.phase === 'reveal' &&
          ((state.climber && state.climber.delta >= 2) ||
            (state.streakEvent && state.streakEvent.streak >= 3)) && (
            <div className="flex flex-wrap items-center justify-center gap-2 mb-2">
              {state.climber && state.climber.delta >= 2 && (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full font-semibold text-sky-200 text-xs md:text-sm bg-sky-950/60 border border-sky-400/40">
                  <TrendingUp size={15} />
                  Suurim tõusja: <strong className="text-white">{state.climber.name}</strong> (+{state.climber.delta})
                </span>
              )}
              {state.streakEvent && state.streakEvent.streak >= 3 && (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full font-semibold text-amber-200 text-xs md:text-sm bg-amber-950/60 border border-amber-400/40">
                  <Flame className="text-orange-400 fill-orange-400" size={15} />
                  {state.streakEvent.name} · {state.streakEvent.streak} järjest
                </span>
              )}
            </div>
          )}

        {/* LOBBY PHASE */}
        {state.phase === 'lobby' && (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-6">
            <p className="text-white/65 text-base md:text-lg mb-3">Liitu telefoniga — skanni QR-kood</p>
            <div className="bg-white p-3.5 rounded-2xl mb-4 shadow-2xl border border-white/20">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&ecc=M&margin=8&data=${encodeURIComponent(appUrl(`/blitz/${code}`))}`}
                width={200}
                height={200}
                alt="Liitumise QR-kood"
                referrerPolicy="no-referrer"
                className="rounded-lg"
              />
            </div>
            <p className="blitz-code-pill text-3xl md:text-5xl mb-3 inline-block">{code}</p>
            <p className="text-white/45 text-sm mb-5">või ava brauseris ja sisesta mängukood</p>
            <p className="text-white/80 text-xl mb-5 tabular-nums">
              <span className="text-[#f3dc9a] font-bold">{state.players.length}</span> mängijat valmis
            </p>

            <div className="flex flex-wrap gap-2.5 justify-center max-w-4xl">
              {state.players.map((p, i) => (
                <span
                  key={p.id}
                  className={`blitz-chip blitz-lobby-chip text-base md:text-lg ${
                    p.team === 'a'
                      ? '!bg-rose-600/35 !border-rose-400/50 text-rose-50'
                      : p.team === 'b'
                        ? '!bg-sky-600/35 !border-sky-400/50 text-sky-50'
                        : 'text-[#f3dc9a]'
                  }`}
                  style={{ animationDelay: `${i * 0.04}s` }}
                >
                  {p.avatar ? p.avatar + ' ' : ''}
                  {p.name}
                  {state.teamsEnabled && p.team && state.captains?.[p.team] === p.id && (
                    <span className="ml-1 text-[#dfba58]" title="Kapten">★</span>
                  )}
                  {state.requireReady && p.ready ? ' ✓' : ''}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* COUNTDOWN PHASE */}
        {state.phase === 'countdown' && (
          <div className="flex-1 flex flex-col items-center justify-center">
            <p className="text-white/55 text-lg font-semibold mb-4 tabular-nums">
              Küsimus {(state.qIndex || 0) + 1} / {state.questions.length}
            </p>
            <CountdownBig state={state} />
          </div>
        )}

        {/* QUESTION PHASE */}
        {state.phase === 'question' && q && (
          <div className="flex-1 flex flex-col max-w-6xl mx-auto w-full justify-center">
            {state.teamsEnabled && (
              <div className="flex justify-center gap-10 mb-2 font-display font-bold text-xl tabular-nums">
                <span className="text-rose-300">Tiim A · {teamTotals(state).a}</span>
                <span className="text-sky-300">Tiim B · {teamTotals(state).b}</span>
              </div>
            )}

            <div className="flex items-center justify-between mb-3 text-sm text-white/65">
              <span className="font-semibold tracking-wide flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md bg-white/[0.08] font-mono tabular-nums">
                  {state.qIndex + 1} / {state.questions.length}
                </span>
                {q.type && q.type !== 'quiz' && (
                  <span className="px-2.5 py-0.5 rounded-md bg-[#dfba58]/15 border border-[#dfba58]/35 text-[#f3dc9a] font-semibold uppercase text-xs">
                    {q.type === 'true_false'
                      ? 'Tõene / Väär'
                      : q.type === 'multi'
                        ? 'Mitmikvastus'
                        : q.type === 'slider'
                          ? 'Paku arv'
                          : q.type === 'type_answer'
                            ? 'Kirjuta vastus'
                            : q.type === 'poll'
                              ? 'Küsitlus'
                              : q.type}
                  </span>
                )}
              </span>

              {remaining != null && (
                <div className="text-right">
                  <span
                    className={`blitz-timer-ring font-display font-black text-5xl md:text-6xl tabular-nums ${
                      remaining <= 5 ? 'blitz-timer-urgent' : 'text-[#f3dc9a]'
                    }`}
                  >
                    {remaining}
                  </span>
                  <div className="blitz-progress mt-1 w-28 ml-auto">
                    <i
                      style={{
                        width: `${Math.max(0, Math.min(100, (remaining / currentDuration) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {q.imageUrl && (
              <img
                src={q.imageUrl}
                alt=""
                className="max-h-44 md:max-h-56 mx-auto mb-4 rounded-2xl object-contain border border-white/15 shadow-2xl"
              />
            )}

            <div className="blitz-q-card blitz-q-enter mb-5 w-full">
              <div key={q.id + 'q'} className="leading-tight text-center">
                {q.difficulty && (
                  <span
                    className={`inline-block text-[11px] font-bold uppercase tracking-[0.14em] px-2.5 py-0.5 rounded-full border mb-2 ${
                      q.difficulty === 'easy'
                        ? 'border-emerald-400/40 text-emerald-300'
                        : q.difficulty === 'hard'
                          ? 'border-rose-400/40 text-rose-300'
                          : 'border-[#dfba58]/40 text-[#f3dc9a]'
                    }`}
                  >
                    {q.difficulty}
                  </span>
                )}
                <BilingualText
                  text={q.q}
                  translation={q.q_tr}
                  layout="block"
                  primaryClassName="font-display font-black text-2xl md:text-4xl lg:text-[2.75rem] text-white"
                  translationClassName="font-display font-semibold text-lg md:text-2xl text-sky-200/90 mt-1.5"
                />
              </div>
            </div>

            <div
              className={`grid ${
                q.type === 'true_false' ? 'grid-cols-2' : 'grid-cols-1 md:grid-cols-2'
              } gap-3.5 md:gap-4 w-full`}
            >
              {q.choices.map((c, i) => {
                if (q.type === 'true_false' && i >= 2) return null
                if (!c && (q.type === 'slider' || q.type === 'type_answer')) return null
                const st = BLITZ_ANSWER_STYLE[i]
                const tfDefaultLabel = i === 0 ? 'TÕENE' : 'VÄÄR'
                const tfDefaultTr = i === 0 ? 'TRUE' : 'FALSE'
                const labelText =
                  q.type === 'true_false' ? c || tfDefaultLabel : c || `Valik ${st.label}`
                const trText = q.choices_tr?.[i] || (q.type === 'true_false' ? tfDefaultTr : undefined)
                return (
                  <div key={i} className={`blitz-answer ${st.bg} blitz-answer-tile text-xl md:text-2xl`}>
                    <span className="blitz-shape-badge shrink-0">
                      <AnswerShape index={i} className="text-white w-6 h-6" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <BilingualText
                        text={labelText}
                        translation={trText}
                        layout="block"
                        primaryClassName="font-bold text-xl md:text-2xl leading-tight line-clamp-2"
                        translationClassName="text-white/80 text-sm md:text-base font-medium leading-tight line-clamp-1 mt-0.5"
                      />
                    </span>
                  </div>
                )
              })}
            </div>

            {state.players.length > 0 && (
              <div className="mt-4 text-center text-sm text-white/50">
                {(() => {
                  const waiting = state.players.filter((pl) => !state.answers?.[pl.id])
                  if (!waiting.length) {
                    return <span className="text-emerald-300 font-semibold">Kõik on vastanud!</span>
                  }
                  return (
                    <span>
                      Ootame veel:{' '}
                      {waiting.map((pl) => (pl.avatar ? `${pl.avatar} ` : '') + pl.name).join(', ')}
                    </span>
                  )
                })()}
              </div>
            )}
          </div>
        )}

        {/* REVEAL PHASE — fits cleanly in one 1080p TV viewport */}
        {state.phase === 'reveal' && q && (
          <div className="flex-1 flex flex-col max-w-7xl mx-auto w-full justify-center gap-4">
            {/* Compact question header */}
            <div className="blitz-q-card !py-3.5 !px-5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#dfba58]/90 mb-0.5 tabular-nums">
                  Küsimus {state.qIndex + 1} / {state.questions.length} ·{' '}
                  {q.type === 'poll' ? 'Küsitluse tulemused' : 'Õige vastus'}
                </div>
                <BilingualText
                  text={q.q}
                  translation={q.q_tr}
                  layout="block"
                  primaryClassName="font-display font-bold text-xl md:text-2xl text-white leading-snug line-clamp-2"
                  translationClassName="text-sky-200/85 text-sm md:text-base mt-0.5 line-clamp-1"
                />
              </div>
              {state.teamsEnabled && (
                <div className="flex gap-4 font-display font-bold text-lg tabular-nums shrink-0">
                  <span className="text-rose-300">A · {teamTotals(state).a}</span>
                  <span className="text-sky-300">B · {teamTotals(state).b}</span>
                </div>
              )}
            </div>

            {/* 2-Column Reveal Split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left: Answer choices or slider/type target */}
              <div className="lg:col-span-7 space-y-3">
                {q.type === 'slider' && (
                  <div className="blitz-glass rounded-2xl p-6 border border-[#dfba58]/40 text-center">
                    <div className="text-xs uppercase font-bold tracking-[0.16em] text-[#dfba58]/80 mb-1">
                      Õige number
                    </div>
                    <div className="text-4xl md:text-5xl font-display font-black text-[#f3dc9a] tabular-nums">
                      {q.sliderTarget} {q.sliderUnit || ''}
                    </div>
                    <div className="mt-2 text-sm text-white/60 tabular-nums">
                      Vahemik oli: {q.sliderMin ?? 0} – {q.sliderMax ?? 100}
                    </div>
                  </div>
                )}

                {q.type === 'type_answer' && (
                  <div className="blitz-glass rounded-2xl p-6 border border-emerald-400/40 text-center">
                    <div className="text-xs uppercase font-bold tracking-[0.16em] text-emerald-300/80 mb-1">
                      Aktsepteeritud vastused
                    </div>
                    <div className="text-3xl md:text-4xl font-display font-black text-emerald-300">
                      {(q.acceptedAnswers && q.acceptedAnswers.length
                        ? q.acceptedAnswers
                        : [q.choices[q.correct]]
                      ).join(' · ')}
                    </div>
                    {q.acceptedAnswers_tr && q.acceptedAnswers_tr.length > 0 && (
                      <div className="text-base md:text-lg text-emerald-200/80 italic mt-1">
                        ({q.acceptedAnswers_tr.join(' · ')})
                      </div>
                    )}
                  </div>
                )}

                {q.type !== 'slider' && q.type !== 'type_answer' && (
                  <div className={`grid ${q.type === 'true_false' ? 'grid-cols-2' : 'grid-cols-1 md:grid-cols-2'} gap-3`}>
                    {q.choices.map((c, i) => {
                      if (q.type === 'true_false' && i >= 2) return null
                      const isCorrect =
                        q.type === 'multi'
                          ? (q.multiCorrect || [q.correct]).includes(i)
                          : q.correct === i
                      const st = BLITZ_ANSWER_STYLE[i]
                      const tfDefaultLabel = i === 0 ? 'TÕENE' : 'VÄÄR'
                      const tfDefaultTr = i === 0 ? 'TRUE' : 'FALSE'
                      const labelText =
                        q.type === 'true_false' ? c || tfDefaultLabel : c || `Valik ${st.label}`
                      const trText = q.choices_tr?.[i] || (q.type === 'true_false' ? tfDefaultTr : undefined)
                      const count = state.lastAnswerDist?.[i] || 0
                      const pct =
                        totalAnswersInReveal > 0 ? Math.round((count / totalAnswersInReveal) * 100) : 0

                      return (
                        <div
                          key={i}
                          className={`blitz-answer ${st.bg} blitz-answer-tile ${
                            isCorrect ? 'blitz-answer-correct' : 'blitz-answer-wrong'
                          }`}
                        >
                          <span className="blitz-shape-badge shrink-0">
                            <AnswerShape index={i} className="text-white w-5 h-5" />
                          </span>
                          <span className="flex-1 min-w-0">
                            <BilingualText
                              text={labelText}
                              translation={trText}
                              layout="block"
                              primaryClassName="font-bold text-lg md:text-xl leading-tight line-clamp-2"
                              translationClassName="text-white/80 text-xs md:text-sm font-medium leading-tight line-clamp-1 mt-0.5"
                            />
                            <span className="text-[11px] font-semibold text-white/85 tabular-nums mt-0.5 block">
                              {count} häält · {pct}%
                            </span>
                          </span>
                          {isCorrect && (
                            <span className="text-2xl font-black text-emerald-200 shrink-0">✓</span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* Proportional Answer Distribution Bar Chart */}
                {hasBarDist && (
                  <div className="blitz-glass rounded-2xl p-4">
                    <div className="text-[11px] uppercase font-bold tracking-[0.16em] text-white/50 mb-3 text-center">
                      Vastuste jaotus ({totalAnswersInReveal} vastust)
                    </div>
                    <div
                      className={`grid ${
                        q.type === 'true_false' ? 'grid-cols-2 max-w-sm mx-auto' : 'grid-cols-4'
                      } gap-3 h-28 items-end`}
                    >
                      {[0, 1, 2, 3].map((idx) => {
                        if (q.type === 'true_false' && idx >= 2) return null
                        const count = state.lastAnswerDist?.[idx] || 0
                        const pct =
                          totalAnswersInReveal > 0 ? Math.round((count / totalAnswersInReveal) * 100) : 0
                        const isCorrect =
                          q.type === 'multi'
                            ? (q.multiCorrect || [q.correct]).includes(idx)
                            : q.correct === idx
                        const style = BLITZ_ANSWER_STYLE[idx]
                        const barHeight = pct > 0 ? Math.max(8, pct) : 0

                        return (
                          <div key={idx} className="flex flex-col items-center h-full justify-end">
                            <div className="text-xs font-bold text-white mb-1 tabular-nums">
                              {count} <span className="text-white/50 font-normal">({pct}%)</span>
                            </div>
                            <div className="w-full bg-white/[0.06] rounded-t-lg overflow-hidden relative flex items-end h-20 border border-white/10">
                              {barHeight > 0 && (
                                <div
                                  className={`w-full transition-all duration-700 rounded-t-md ${style.bar} ${
                                    isCorrect ? 'ring-2 ring-emerald-300' : 'opacity-65'
                                  }`}
                                  style={{ height: `${barHeight}%` }}
                                />
                              )}
                            </div>
                            <div className="flex items-center gap-1 mt-1 text-xs font-bold text-white/80">
                              <span>{style.label}</span>
                              {isCorrect && <span className="text-emerald-300 font-black">✓</span>}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Right: Photo Finish + Top 5 Leaderboard */}
              <div className="lg:col-span-5 space-y-3">
                {(state.lastPhotoFinish?.length || 0) > 0 && (
                  <div className="blitz-glass rounded-2xl border border-sky-400/30 p-4">
                    <div className="flex items-center gap-2 text-sky-200 text-xs font-bold uppercase tracking-[0.16em] mb-2.5">
                      <Zap className="text-[#dfba58]" size={15} />
                      <span>Kiireimad õiged vastajad</span>
                    </div>
                    <ol className="space-y-1.5">
                      {state.lastPhotoFinish!.slice(0, 5).map((row, i) => (
                        <li
                          key={row.playerId}
                          className={`flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-sm border ${
                            i === 0
                              ? 'bg-[#dfba58]/15 border-[#dfba58]/40 text-white font-semibold'
                              : 'bg-white/[0.03] border-white/[0.06] text-white/85'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-xs text-[#dfba58] w-5 tabular-nums">{i + 1}.</span>
                            <span className="truncate">{row.name}</span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                            <span className="text-xs font-mono text-sky-200/90">
                              {(row.atMs / 1000).toFixed(2)}s
                            </span>
                            <span className="text-emerald-300 font-bold text-xs">+{row.points}</span>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                <div className="blitz-glass rounded-2xl p-4">
                  <div className="text-xs font-bold uppercase tracking-[0.16em] text-white/50 mb-2.5">
                    Edetabel (Top 5)
                  </div>
                  <div className="space-y-1.5">
                    {rankedWithTie.slice(0, 5).map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.07] text-sm"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-xs text-[#dfba58] w-5 tabular-nums">{p.rank}.</span>
                          {p.avatar && <span className="shrink-0">{p.avatar}</span>}
                          <span className="font-semibold text-white truncate">{p.name}</span>
                          {(p.streak || 0) >= 2 && (
                            <span className="text-[11px] text-orange-300 font-semibold shrink-0">
                              🔥{p.streak}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          {(state.lastRoundPoints[p.id] || 0) > 0 && (
                            <span className="text-emerald-300 text-xs font-bold">
                              +{state.lastRoundPoints[p.id]}
                            </span>
                          )}
                          <span className="font-display font-black text-[#f3dc9a]">{p.score}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MIDBOARD PHASE */}
        {state.phase === 'midboard' && (
          <div className="flex-1 flex flex-col items-center justify-center">
            <p className="font-display text-4xl md:text-5xl text-[#f3dc9a] font-black mb-6">Vaheseis</p>
            <div className="w-full max-w-md space-y-2">
              {rankedWithTie.slice(0, 8).map((pl) => (
                <div
                  key={pl.id}
                  className="flex justify-between items-center px-4 py-3 rounded-xl blitz-glass text-lg"
                >
                  <span className="font-semibold flex items-center gap-2 min-w-0">
                    <span className="text-[#dfba58] font-mono w-6 tabular-nums">{pl.rank}.</span>
                    {pl.avatar ? <span>{pl.avatar}</span> : null}
                    <span className="truncate">{pl.name}</span>
                    {(pl.streak || 0) >= 2 && (
                      <span className="text-orange-300 text-sm shrink-0">🔥 {pl.streak}</span>
                    )}
                  </span>
                  <span className="font-display font-black text-[#f3dc9a] tabular-nums shrink-0">
                    {pl.score} p
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PODIUM PHASE */}
        {state.phase === 'podium' && (
          <div className="flex-1 flex flex-col items-center justify-center py-4">
            <Trophy className="text-[#dfba58] mb-2" size={56} />
            <h1 className="font-display text-4xl md:text-5xl text-[#f3dc9a] font-black mb-2">
              Poodium
            </h1>
            {hasWinnerTie && (
              <p className="text-sm text-[#dfba58] font-semibold mb-3">
                Viik esikohal — {ranked[0].name} ja {ranked[1].name} ({ranked[0].score} p)
              </p>
            )}
            {state.teamsEnabled && (
              <p className="text-lg mb-4 font-display font-bold tabular-nums">
                {teamTotals(state).a === teamTotals(state).b ? (
                  <span className="text-[#f3dc9a]">
                    Tiimide viik · {teamTotals(state).a} – {teamTotals(state).b}
                  </span>
                ) : teamTotals(state).a > teamTotals(state).b ? (
                  <span className="text-rose-300">
                    Tiim A võidab · {teamTotals(state).a} – {teamTotals(state).b}
                  </span>
                ) : (
                  <span className="text-sky-300">
                    Tiim B võidab · {teamTotals(state).b} – {teamTotals(state).a}
                  </span>
                )}
              </p>
            )}

            <div className="flex items-end justify-center gap-3 md:gap-6 mb-6">
              {[1, 0, 2].map((place) => {
                const p = rankedWithTie[place]
                if (!p) return <div key={place} className="w-24 md:w-36" />
                const h =
                  place === 0 ? 'h-40 md:h-52' : place === 1 ? 'h-28 md:h-36' : 'h-20 md:h-28'
                const anim =
                  place === 0 ? 'blitz-podium-1' : place === 1 ? 'blitz-podium-2' : 'blitz-podium-3'
                const medal = p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : '🥉'
                return (
                  <div key={p.id} className={`flex flex-col items-center w-24 md:w-36 ${anim}`}>
                    <div className="text-3xl mb-1">{medal}</div>
                    <div className="font-display font-bold text-[#f3dc9a] text-base md:text-xl mb-0.5 truncate max-w-full">
                      {p.avatar ? p.avatar + ' ' : ''}
                      {p.name}
                    </div>
                    <div className="text-white/65 text-xs md:text-sm mb-2 tabular-nums">{p.score} p</div>
                    <div
                      className={`${h} w-full rounded-t-2xl border border-[#dfba58]/45 bg-gradient-to-t from-[#dfba58]/35 to-[#dfba58]/5 flex items-start justify-center pt-3 font-display font-black text-3xl text-[#f3dc9a] blitz-podium-glow tabular-nums`}
                    >
                      {p.rank}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="flex flex-wrap justify-center gap-3 mb-5 max-w-2xl">
              {(() => {
                const bestStreakPlayer = [...ranked].sort(
                  (a, b) => (b.bestStreak || 0) - (a.bestStreak || 0)
                )[0]
                return (
                  <>
                    {bestStreakPlayer && (bestStreakPlayer.bestStreak || 0) >= 3 && (
                      <div className="px-3.5 py-1.5 rounded-full bg-orange-950/40 border border-orange-400/35 flex items-center gap-2 text-xs text-orange-200">
                        <Flame className="text-orange-400 fill-orange-400" size={14} />
                        <span>
                          <strong>{bestStreakPlayer.name}</strong> · Pikim seeria ({bestStreakPlayer.bestStreak})
                        </span>
                      </div>
                    )}
                    {ranked[0] && (
                      <div className="px-3.5 py-1.5 rounded-full bg-[#dfba58]/15 border border-[#dfba58]/40 flex items-center gap-2 text-xs text-[#f3dc9a]">
                        <Trophy className="text-[#dfba58]" size={14} />
                        <span>
                          {hasWinnerTie ? 'Viigivõitjad' : 'Mängu meister'}:{' '}
                          <strong>{hasWinnerTie ? `${ranked[0].name} & ${ranked[1].name}` : ranked[0].name}</strong>
                        </span>
                      </div>
                    )}
                  </>
                )
              })()}
            </div>

            <div className="w-full max-w-md space-y-1.5 mb-5">
              {rankedWithTie.map((p) => (
                <div
                  key={p.id}
                  className="flex justify-between px-4 py-2 rounded-xl blitz-glass text-sm"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[#dfba58]/80 w-5 tabular-nums">{p.rank}.</span>
                    {p.avatar ? <span>{p.avatar}</span> : null}
                    <span className="truncate">{p.name}</span>
                    {(p.bestStreak || 0) >= 3 && (
                      <span className="text-xs text-orange-300 shrink-0">🔥 max {p.bestStreak}</span>
                    )}
                  </span>
                  <span className="font-display font-bold text-[#f3dc9a] tabular-nums shrink-0">
                    {p.score} p
                  </span>
                </div>
              ))}
            </div>

            {code && (
              <p className="text-xs text-white/45 text-center">
                Jagatavad tulemused: <span className="text-[#dfba58]/80 font-mono">{resultsUrl}</span>
              </p>
            )}
          </div>
        )}
      </div>
    </BlitzStage>
  )
}

function FloatingReactions({
  reactions,
}: {
  reactions: { id: string; emoji: string; playerName?: string; at: number }[]
}) {
  const [activeList, setActiveList] = useState<{ id: string; emoji: string; left: number }[]>([])

  useEffect(() => {
    const now = Date.now()
    const fresh = reactions.filter((r) => now - r.at < 5000).slice(-10)
    if (!fresh.length) {
      setActiveList([])
      return
    }
    setActiveList(
      fresh.map((r, i) => ({
        id: r.id,
        emoji: r.emoji,
        left: 10 + ((i * 17 + (parseInt(r.id.slice(-2), 16) || 20)) % 80),
      }))
    )
  }, [reactions])

  if (!activeList.length) return null

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-30">
      {activeList.map((r) => (
        <div
          key={r.id}
          className="absolute bottom-6 text-4xl md:text-5xl animate-[blitzFloatUp_2.8s_ease-out_forwards]"
          style={{ left: `${r.left}%` }}
        >
          {r.emoji}
        </div>
      ))}
    </div>
  )
}

function useCountdown(startedAt: number | undefined, seconds: number): number | null {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!startedAt || seconds <= 0) return
    const id = window.setInterval(() => setNow(Date.now()), 150)
    return () => clearInterval(id)
  }, [startedAt, seconds])
  if (!startedAt || seconds <= 0) return null
  return Math.max(0, Math.ceil(seconds - (now - startedAt) / 1000))
}

function CountdownBig({ state }: { state: BlitzState }) {
  const left = useCountdown(state.countdownStartedAt, state.preCountdownSeconds ?? 3)
  const n = left == null ? 3 : left <= 0 ? 0 : left
  return (
    <div className="font-display font-black text-[7rem] md:text-[11rem] text-[#f3dc9a] tabular-nums leading-none drop-shadow-[0_4px_30px_rgba(223,186,88,0.3)]">
      {n > 0 ? n : 'GO!'}
    </div>
  )
}
