import { useEffect, useState, useRef } from 'react'
import type { MiljonarState, MiljonarQuestion } from './types'
import { MILJONAR_LADDER, formatPrize } from './types'
import { miljonarAudio } from './miljonarAudio'
import { confettiBurst } from '@/lib/confettiBurst'
import { Users, Phone, Shuffle, Trophy, Check, QrCode, Volume2, VolumeX } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { appUrl } from '@/lib/config'

type Props = {
  state: MiljonarState
  sessionCode?: string
}

const LETTERS = ['A', 'B', 'C', 'D'] as const

export default function MiljonarTv({ state, sessionCode }: Props) {
  const {
    phase,
    contestant,
    questions = [],
    currentTierIndex = 0,
    lifelines,
    selectedChoice,
    isLocked,
    eliminatedChoices = [],
    audienceStats,
    phoneTimer,
    wonAmount,
    confettiAt,
    reactions = [],
    sfxEnabled = true,
  } = state

  const currentQ: MiljonarQuestion | undefined = questions[currentTierIndex]
  const currentLadderStep = MILJONAR_LADDER[currentTierIndex] || MILJONAR_LADDER[0]

  const lastConfetti = useRef<number | undefined>(confettiAt)
  const prevPhaseRef = useRef(phase)
  const prevTierRef = useRef(currentTierIndex)
  const [showJoinQr, setShowJoinQr] = useState(false)
  const [localMuted, setLocalMuted] = useState(false)

  // Keep TV audio synced & clean up drone on unmount
  useEffect(() => {
    miljonarAudio.setMuted(!sfxEnabled || localMuted)
  }, [sfxEnabled, localMuted])

  useEffect(() => {
    return () => miljonarAudio.stopSuspenseDrone()
  }, [])

  // Gate confetti so page reload never replays it
  useEffect(() => {
    if (confettiAt && confettiAt !== lastConfetti.current) {
      lastConfetti.current = confettiAt
      confettiBurst({ particleCount: 150, spread: 80, y: 0.6 })
    }
  }, [confettiAt])

  // Play TV audio only on actual transitions
  useEffect(() => {
    const prevPhase = prevPhaseRef.current
    const prevTier = prevTierRef.current
    prevPhaseRef.current = phase
    prevTierRef.current = currentTierIndex
    if (prevPhase === phase && prevTier === currentTierIndex) return

    if (phase === 'question') {
      miljonarAudio.startSuspenseDrone(currentTierIndex)
    } else if (phase === 'locked') {
      miljonarAudio.playLockAnswer()
    } else if (phase === 'revealed_correct' || phase === 'won_million') {
      miljonarAudio.playCorrectAnswer(currentTierIndex)
      if (phase === 'won_million') {
        confettiBurst({ particleCount: 200, spread: 100, y: 0.5 })
      }
    } else if (phase === 'revealed_wrong') {
      miljonarAudio.playWrongAnswer()
    } else if (phase === 'walk_away') {
      miljonarAudio.playWalkAway()
    } else if (phase === 'lobby') {
      miljonarAudio.stopSuspenseDrone()
    }
  }, [phase, currentTierIndex])

  const secondsLeft = phoneTimer?.secondsLeft ?? 30
  const ringRadius = 58
  const ringCircumference = 2 * Math.PI * ringRadius
  const ringOffset = ringCircumference * (1 - Math.max(0, Math.min(1, secondsLeft / 30)))

  return (
    <div className="relative min-h-screen w-full bg-[#060b16] text-white flex flex-col justify-between overflow-hidden select-none font-sans tabular-nums">
      {/* Dramatic Calm Studio Spotlight */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-18%] left-1/2 -translate-x-1/2 w-[1000px] h-[640px] bg-gradient-to-b from-[#1e335c]/45 via-[#0f1d38]/20 to-transparent rounded-full blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(3,6,14,0.88)_100%)]" />
      </div>

      {/* Floating Spectator Reactions */}
      <div className="absolute inset-0 pointer-events-none z-50 overflow-hidden">
        {reactions.map((r) => (
          <motion.div
            key={r.id}
            initial={{ opacity: 0.95, y: '90vh', scale: 0.8, x: `${r.x}%` }}
            animate={{ opacity: 0, y: '22vh', scale: 1.35 }}
            transition={{ duration: 3, ease: 'easeOut' }}
            className="absolute text-4xl"
          >
            {r.emoji}
          </motion.div>
        ))}
      </div>

      {/* TOP STUDIO BAR */}
      <header className="relative z-20 px-6 pt-4 pb-3 flex items-center justify-between gap-4 border-b border-white/10 bg-[#060b16]/75 backdrop-blur-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-full bg-[#dfba58]/15 border border-[#dfba58]/60 flex items-center justify-center text-lg font-display font-black text-[#dfba58] shrink-0">
            {(contestant?.name || 'M').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-[0.2em] text-[#dfba58]/80 font-semibold">
              Kuumal toolil
            </div>
            <div className="text-xl md:text-2xl font-bold font-display text-white truncate">
              {contestant?.name || 'Mängija'}
            </div>
          </div>
        </div>

        {phase !== 'lobby' && (
          <div className="hidden md:flex flex-col items-center">
            <div className="text-[11px] uppercase tracking-[0.18em] text-white/50 font-semibold">
              Küsimus {currentTierIndex + 1} / 15
            </div>
            <div className="text-2xl lg:text-3xl font-black font-display text-[#dfba58]">
              {currentLadderStep?.label}
            </div>
          </div>
        )}

        <div className="flex items-center gap-2.5">
          {/* Lifelines */}
          <div className="hidden sm:flex items-center gap-2">
            <span
              className={`relative flex items-center justify-center w-12 h-9 rounded-full border text-xs font-display font-black ${
                lifelines?.fifty_fifty
                  ? 'bg-[#0b172c] border-[#dfba58]/60 text-[#dfba58]'
                  : 'bg-black/40 border-white/10 text-white/25 line-through'
              }`}
              title="50:50"
            >
              50:50
            </span>
            <span
              className={`relative flex items-center justify-center w-10 h-9 rounded-full border ${
                lifelines?.ask_audience
                  ? 'bg-[#0b172c] border-[#dfba58]/60 text-[#dfba58]'
                  : 'bg-black/40 border-white/10 text-white/25 opacity-50'
              }`}
              title="Rahva hääl"
            >
              <Users size={16} />
            </span>
            <span
              className={`relative flex items-center justify-center w-10 h-9 rounded-full border ${
                lifelines?.phone_friend
                  ? 'bg-[#0b172c] border-[#dfba58]/60 text-[#dfba58]'
                  : 'bg-black/40 border-white/10 text-white/25 opacity-50'
              }`}
              title="Helista sõbrale"
            >
              <Phone size={16} />
            </span>
            <span
              className={`relative flex items-center justify-center w-10 h-9 rounded-full border ${
                lifelines?.switch_question
                  ? 'bg-[#0b172c] border-[#dfba58]/60 text-[#dfba58]'
                  : 'bg-black/40 border-white/10 text-white/25 opacity-50'
              }`}
              title="Vaheta küsimus"
            >
              <Shuffle size={16} />
            </span>
          </div>

          <button
            type="button"
            aria-label={localMuted ? 'Lülita TV heli sisse' : 'Vaigista TV heli'}
            onClick={() => setLocalMuted((m) => !m)}
            className="p-2 rounded-lg border border-white/15 bg-white/[0.03] text-white/65 hover:text-[#dfba58] transition-colors"
          >
            {localMuted || !sfxEnabled ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>

          {sessionCode && (
            <button
              type="button"
              onClick={() => setShowJoinQr((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d192e] border border-[#dfba58]/40 text-white text-xs font-mono hover:border-[#dfba58] transition"
            >
              <QrCode size={15} className="text-[#dfba58]" />
              <span className="font-bold tracking-wider">{sessionCode}</span>
            </button>
          )}
        </div>
      </header>

      {/* MAIN STAGE */}
      {phase === 'lobby' ? (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-6 text-center max-w-2xl mx-auto">
          <div className="text-xs uppercase tracking-[0.28em] text-[#dfba58] font-bold mb-3">
            Kes tahab saada miljonäriks?
          </div>
          <h1 className="text-4xl md:text-6xl font-display font-black text-white tracking-tight mb-4">
            Kuum tool ootab mängijat
          </h1>
          <p className="text-base md:text-lg text-white/60 mb-8">
            15 küsimust · 2 turvasummat (1 000 € ja 32 000 €) · 4 õlekõrt
          </p>
          {sessionCode && (
            <div className="rounded-2xl border border-white/12 bg-[#0b1526]/90 p-5 inline-flex items-center gap-5">
              <div className="bg-white p-2.5 rounded-xl">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&ecc=M&margin=4&data=${encodeURIComponent(appUrl(`/miljonar/${sessionCode}`))}`}
                  alt="Publiku QR"
                  width={120}
                  height={120}
                  referrerPolicy="no-referrer"
                  className="block rounded"
                />
              </div>
              <div className="text-left space-y-1">
                <div className="text-xs uppercase tracking-wider text-white/50">Liitu publikuna</div>
                <div className="font-mono text-2xl font-black text-[#dfba58] tracking-[0.18em]">{sessionCode}</div>
                <div className="text-xs text-white/60 max-w-[180px]">
                  Skanni, et hääletada „Rahva hääl“ voorus!
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 p-4 md:p-8 max-w-7xl mx-auto w-full items-center">
          {/* Question & Choices */}
          <div className="lg:col-span-8 flex flex-col justify-center space-y-5 md:space-y-6">
            <motion.div
              key={`tv-q-${currentTierIndex}-${currentQ?.id}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="relative bg-gradient-to-b from-[#10203a] to-[#081224] border border-[#dfba58]/50 rounded-2xl md:rounded-3xl px-6 py-7 md:px-10 md:py-9 text-center shadow-[0_18px_50px_rgba(0,0,0,0.45)] min-h-[150px] md:min-h-[180px] flex flex-col items-center justify-center"
            >
              <span className="text-[11px] uppercase tracking-[0.22em] text-[#dfba58]/80 font-bold mb-2">
                Küsimus {currentTierIndex + 1} · {currentLadderStep.label}
              </span>
              <h2 className="text-2xl md:text-3xl lg:text-[2.1rem] font-bold font-display text-white leading-snug max-w-3xl">
                {currentQ?.q || 'Valmistu küsimuseks…'}
              </h2>
            </motion.div>

            {/* Choices A–D */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
              {LETTERS.map((letter, idx) => {
                const text = currentQ?.choices[idx] || ''
                const isEliminated = eliminatedChoices.includes(idx as 0 | 1 | 2 | 3)
                const isSelected = selectedChoice === idx
                const isCorrect = currentQ?.correct === idx
                const isRevealedCorrect = phase === 'revealed_correct'
                const isRevealedWrong = phase === 'revealed_wrong'

                let containerStyle = 'bg-[#0b1629] border-white/18 text-white'
                let letterStyle = 'text-[#dfba58]'

                if (isEliminated) {
                  containerStyle = 'bg-black/25 border-white/5 opacity-20'
                  letterStyle = 'text-white/30'
                } else if ((isRevealedCorrect || isRevealedWrong) && isCorrect) {
                  containerStyle = 'bg-emerald-600 border-emerald-300 text-white shadow-[0_0_32px_rgba(16,185,129,0.5)] font-bold'
                  letterStyle = 'text-white'
                } else if (isRevealedWrong && isSelected) {
                  containerStyle = 'bg-rose-700 border-rose-300 text-white shadow-[0_0_28px_rgba(225,29,72,0.45)] font-bold'
                  letterStyle = 'text-white'
                } else if (isSelected && isLocked) {
                  containerStyle = 'bg-[#dfba58] border-[#fae8af] text-[#1a1302] shadow-[0_0_32px_rgba(223,186,88,0.5)] font-black'
                  letterStyle = 'text-[#1a1302]'
                } else if (isSelected) {
                  containerStyle = 'bg-[#dfba58]/20 border-[#dfba58] text-white font-semibold'
                }

                return (
                  <motion.div
                    key={`tv-choice-${currentTierIndex}-${letter}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.08 + idx * 0.05, duration: 0.25 }}
                    className={`px-5 py-4 md:py-5 rounded-2xl border transition-colors flex items-center gap-3.5 ${containerStyle}`}
                  >
                    <span className={`text-lg md:text-xl font-display font-black shrink-0 ${letterStyle}`}>
                      {letter}:
                    </span>
                    <span className="text-base md:text-xl font-medium leading-snug flex-1">
                      {isEliminated ? '' : text}
                    </span>
                  </motion.div>
                )
              })}
            </div>

            {/* Revealed outcome / fact */}
            <AnimatePresence>
              {phase === 'revealed_wrong' && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="rounded-2xl border border-rose-400/40 bg-[#1c0f17]/90 px-6 py-4 text-center"
                >
                  <div className="text-sm uppercase tracking-wider text-rose-300 font-bold">Mäng lõppes</div>
                  <div className="text-xl md:text-2xl font-display font-black text-white mt-1">
                    {contestant?.name} lahkub turvasummaga{' '}
                    <span className="text-[#dfba58]">{formatPrize(wonAmount ?? state.guaranteedBank ?? 0)}</span>
                  </div>
                </motion.div>
              )}
              {(phase === 'revealed_correct' || phase === 'revealed_wrong') && currentQ?.hostNote && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="px-5 py-3.5 rounded-xl bg-[#0d192e]/90 border border-white/12 text-white/85 text-sm md:text-base text-center leading-relaxed"
                >
                  <span className="text-[#dfba58] font-bold mr-2">Fakt:</span>
                  {currentQ.hostNote}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Money Ladder */}
          <div className="lg:col-span-4 bg-[#091224]/95 border border-white/12 rounded-2xl p-4 md:p-5 flex flex-col justify-between">
            <div className="text-center pb-2.5 mb-2.5 border-b border-white/10">
              <h3 className="text-[11px] uppercase tracking-[0.2em] text-[#dfba58] font-bold">Võiduredel</h3>
            </div>

            <div className="space-y-1">
              {[...MILJONAR_LADDER].reverse().map((step) => {
                const stepIndex = step.tier - 1
                const isActive = stepIndex === currentTierIndex
                const isPast = stepIndex < currentTierIndex
                const isSafe = step.isMilestone

                let rowStyle = isSafe ? 'text-white font-bold' : 'text-white/55'
                if (isActive) {
                  rowStyle = 'bg-[#dfba58] text-[#1a1302] font-black shadow-[0_0_18px_rgba(223,186,88,0.4)]'
                } else if (isPast) {
                  rowStyle = 'text-emerald-300 bg-emerald-500/10'
                }

                return (
                  <div
                    key={step.tier}
                    className={`flex items-center justify-between px-3 py-1 md:py-1.5 rounded-lg text-xs md:text-sm ${rowStyle}`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-5 text-right font-mono opacity-80">{step.tier}</span>
                      {isPast ? (
                        <Check size={13} className="text-emerald-300" />
                      ) : isSafe ? (
                        <span className="text-[9px]">◆</span>
                      ) : (
                        <span className="w-2" />
                      )}
                    </div>
                    <span className="font-mono tracking-wide">{step.label}</span>
                  </div>
                )
              })}
            </div>

            <div className="mt-3 pt-3 border-t border-white/10 text-center">
              <div className="text-[10px] uppercase tracking-[0.18em] text-white/45">Turvasumma</div>
              <div className="text-lg font-display font-black text-[#dfba58]">
                {formatPrize(state.guaranteedBank || 0)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RAHVA HÄÄL MODAL — Fixed explicit bar container height so bars always render! */}
      <AnimatePresence>
        {phase === 'audience_poll' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/82 backdrop-blur-md"
          >
            <div className="bg-[#0b1526] border border-[#dfba58]/45 rounded-3xl p-6 md:p-10 max-w-xl w-full text-center shadow-2xl">
              <div className="flex items-center justify-center gap-2.5 mb-1.5 text-[#dfba58]">
                <Users size={26} />
                <h3 className="text-2xl md:text-3xl font-display font-black text-white">Rahva hääl</h3>
              </div>
              <p className="text-white/55 text-sm mb-8">
                Publik hääletab reaalajas oma telefonides
              </p>

              <div className="grid grid-cols-4 gap-4 px-2 mb-6">
                {LETTERS.map((letter) => {
                  const pct = audienceStats ? audienceStats[letter] : 0
                  return (
                    <div key={letter} className="flex flex-col items-center">
                      <div className="text-sm font-bold text-[#dfba58] mb-2">{pct}%</div>
                      <div className="w-full h-48 bg-black/40 rounded-t-xl overflow-hidden border border-white/12 flex items-end">
                        <motion.div
                          initial={{ height: '0%' }}
                          animate={{ height: `${Math.max(pct > 0 ? 4 : 0, Math.min(100, pct))}%` }}
                          transition={{ duration: 0.6, ease: 'easeOut' }}
                          className="w-full bg-gradient-to-t from-[#b8922f] to-[#f0d47d]"
                        />
                      </div>
                      <div className="mt-2.5 text-lg font-black font-display text-white">{letter}</div>
                    </div>
                  )
                })}
              </div>

              <div className="text-xs text-white/55">
                Hääli kokku: <strong className="text-[#dfba58]">{audienceStats?.total || 0}</strong>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HELISTA SÕBRALE MODAL — Real SVG countdown ring */}
      <AnimatePresence>
        {phase === 'phone_calling' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/82 backdrop-blur-md"
          >
            <div className="bg-[#0b1526] border border-[#dfba58]/45 rounded-3xl p-6 md:p-10 max-w-lg w-full text-center shadow-2xl">
              <div className="flex items-center justify-center gap-2.5 mb-4 text-[#dfba58]">
                <Phone size={24} />
                <h3 className="text-2xl md:text-3xl font-display font-black text-white">Helista sõbrale</h3>
              </div>

              <div className="relative w-36 h-36 mx-auto my-5 flex items-center justify-center">
                <svg className="absolute inset-0 -rotate-90 w-full h-full" viewBox="0 0 132 132">
                  <circle cx="66" cy="66" r={ringRadius} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="7" />
                  <circle
                    cx="66"
                    cy="66"
                    r={ringRadius}
                    fill="none"
                    stroke={secondsLeft <= 7 ? '#fb7185' : '#dfba58'}
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    style={{ transition: 'stroke-dashoffset 0.9s linear' }}
                  />
                </svg>
                <div className={`text-5xl font-black font-display ${secondsLeft <= 7 ? 'text-rose-300' : 'text-[#dfba58]'}`}>
                  {secondsLeft}
                </div>
              </div>

              {phoneTimer?.advice && (
                <div className="p-4 rounded-xl bg-black/35 border border-[#dfba58]/30 text-left mt-4">
                  <div className="text-xs font-semibold text-[#dfba58] uppercase tracking-wide">
                    {phoneTimer.advice.friendName} ({phoneTimer.advice.confidence}% kindel):
                  </div>
                  <div className="text-white text-base mt-1 italic">
                    „{phoneTimer.advice.comment}“
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 1 000 000 € WINNER */}
      <AnimatePresence>
        {phase === 'won_million' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-lg"
          >
            <div className="relative bg-gradient-to-b from-[#1a1509] to-[#080a0f] border-2 border-[#dfba58] rounded-3xl p-8 md:p-14 max-w-2xl w-full text-center shadow-[0_0_80px_rgba(223,186,88,0.35)]">
              <Trophy className="mx-auto text-[#dfba58] mb-4" size={56} />
              <div className="text-[#dfba58] text-sm uppercase tracking-[0.28em] font-bold">Ajalooline hetk</div>
              <h1 className="text-5xl md:text-7xl font-black font-display text-[#dfba58] my-3">
                Miljonär!
              </h1>
              <p className="text-xl md:text-2xl text-white font-medium mb-6">
                Palju õnne, <strong className="text-[#f5e1a4]">{contestant?.name}</strong>!
              </p>
              <div className="py-4 px-8 rounded-2xl bg-[#dfba58]/15 border border-[#dfba58]/60 inline-block">
                <div className="text-xs uppercase tracking-widest text-[#dfba58]/80 font-bold mb-1">Võidusumma</div>
                <div className="text-4xl md:text-5xl font-black font-display text-white">1 000 000 €</div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* WALK AWAY */}
      <AnimatePresence>
        {phase === 'walk_away' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
          >
            <div className="bg-[#0b1526] border border-[#dfba58]/55 rounded-3xl p-8 md:p-12 max-w-xl w-full text-center shadow-2xl">
              <div className="text-[#dfba58] text-xs uppercase tracking-[0.22em] font-bold mb-2">
                Lahkus rahaga
              </div>
              <h2 className="text-3xl md:text-4xl font-bold font-display text-white mb-5">
                {contestant?.name} võidab
              </h2>
              <div className="py-5 px-8 rounded-2xl bg-[#dfba58]/15 border border-[#dfba58]/55 inline-block mb-5">
                <div className="text-4xl md:text-5xl font-black font-display text-[#dfba58]">
                  {formatPrize(wonAmount || state.accumulatedBank || 0)}
                </div>
              </div>
              <p className="text-white/60 text-sm">Tubli mäng — suur aplaus!</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Audience QR Overlay */}
      <AnimatePresence>
        {showJoinQr && sessionCode && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowJoinQr(false)}
            className="fixed inset-0 z-50 bg-black/82 backdrop-blur-md flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#0b1526] border border-[#dfba58]/45 p-7 rounded-3xl text-center max-w-sm w-full shadow-2xl"
            >
              <h3 className="font-display text-xl text-[#dfba58] font-bold mb-2">
                Osale publikuna telefonist
              </h3>
              <p className="text-white/65 text-xs mb-5">
                Skanni ja hääleta „Rahva hääl“ voorus.
              </p>
              <div className="p-3 bg-white rounded-2xl inline-block mb-4">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&ecc=M&margin=4&data=${encodeURIComponent(
                    appUrl(`/miljonar/${sessionCode}`)
                  )}`}
                  alt="Miljonär QR"
                  referrerPolicy="no-referrer"
                  className="w-48 h-48 block rounded"
                />
              </div>
              <div className="font-mono text-2xl font-black text-[#dfba58] tracking-[0.2em] mb-4">
                {sessionCode}
              </div>
              <button
                type="button"
                onClick={() => setShowJoinQr(false)}
                className="btn-outline text-sm px-6"
              >
                Sulge
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className="relative z-20 px-6 py-2.5 border-t border-white/8 flex items-center justify-between text-[11px] text-white/45 bg-[#060b16]/60">
        <div>KES TAHAB SAADA MILJONÄRIKS?</div>
        {sessionCode && (
          <div className="font-mono">
            Kood: <span className="text-[#dfba58] font-bold">{sessionCode}</span>
          </div>
        )}
      </footer>
    </div>
  )
}
