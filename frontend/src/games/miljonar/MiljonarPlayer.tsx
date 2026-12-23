import { useState, useEffect, useRef } from 'react'
import type { MiljonarState, MiljonarQuestion } from './types'
import { MILJONAR_LADDER, formatPrize } from './types'
import { Users, Trophy, CheckCircle2, XCircle, Lock, Phone, Sparkles } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'

type Props = {
  state: MiljonarState
  update: (partial: Partial<MiljonarState> | ((p: MiljonarState) => MiljonarState)) => void
  sessionCode: string
}

const LETTERS = ['A', 'B', 'C', 'D'] as const

export default function MiljonarPlayer({ state, update, sessionCode }: Props) {
  const {
    phase,
    contestant,
    questions = [],
    currentTierIndex = 0,
    eliminatedChoices = [],
    selectedChoice = null,
    isLocked = false,
    phoneTimer = null,
    wonAmount = 0,
    accumulatedBank = 0,
  } = state

  const [playerId] = useState(() => {
    try {
      const saved = localStorage.getItem('om_miljonar_player_id')
      if (saved) return saved
      const gen = `p-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`
      localStorage.setItem('om_miljonar_player_id', gen)
      return gen
    } catch {
      return `p-${Date.now()}`
    }
  })

  const currentQ: MiljonarQuestion | undefined = questions[currentTierIndex]
  const currentLadderStep = MILJONAR_LADDER[currentTierIndex] || MILJONAR_LADDER[0]
  const existingVote = state.audienceVotes?.[playerId]
  const [hasVoted, setHasVoted] = useState<0 | 1 | 2 | 3 | null>(
    typeof existingVote === 'number' ? existingVote : null
  )
  const [reactionSent, setReactionSent] = useState<string | null>(null)
  const reactionTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current)
    }
  }, [])

  useEffect(() => {
    const v = state.audienceVotes?.[playerId]
    setHasVoted(typeof v === 'number' ? v : null)
  }, [currentTierIndex, currentQ?.id, phase, playerId, state.audienceVotes])

  function handleVote(choiceIdx: 0 | 1 | 2 | 3) {
    if (hasVoted !== null || eliminatedChoices.includes(choiceIdx)) return
    try {
      navigator.vibrate?.(40)
    } catch {}
    setHasVoted(choiceIdx)

    update((prev) => {
      const updatedVotes = { ...(prev.audienceVotes || {}), [playerId]: choiceIdx }
      const total = Object.keys(updatedVotes).length
      const counts = [0, 0, 0, 0]
      Object.values(updatedVotes).forEach((val) => {
        if (typeof val === 'number' && val >= 0 && val <= 3) counts[val]++
      })
      return {
        ...prev,
        audienceVotes: updatedVotes,
        audienceStats: {
          A: total > 0 ? Math.round((counts[0] / total) * 100) : 0,
          B: total > 0 ? Math.round((counts[1] / total) * 100) : 0,
          C: total > 0 ? Math.round((counts[2] / total) * 100) : 0,
          D: total > 0 ? Math.round((counts[3] / total) * 100) : 0,
          total,
        },
      }
    })
  }

  function handleSendReaction(emoji: string) {
    try {
      navigator.vibrate?.(25)
    } catch {}
    setReactionSent(emoji)
    if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current)
    reactionTimerRef.current = window.setTimeout(() => setReactionSent(null), 1200)
    update((prev) => {
      const reactions = prev.reactions || []
      return {
        ...prev,
        reactions: [
          ...reactions.slice(-14),
          {
            id: `r-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            emoji,
            x: Math.floor(Math.random() * 76) + 12,
            ts: Date.now(),
          },
        ],
      }
    })
  }

  return (
    <div className="min-h-screen bg-[#121110] text-slate-100 flex flex-col justify-between px-4 py-5 max-w-md mx-auto font-sans select-none tabular-nums">
      {/* Header */}
      <header className="pb-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-slate-400">
            Miljonimäng <span aria-hidden="true">·</span>{' '}
            <span className="font-mono text-gold tracking-wider">{sessionCode}</span>
          </div>
          <div className="text-base font-display font-bold text-white truncate mt-0.5">
            {contestant?.name || 'Mängija'}
          </div>
        </div>
        {phase !== 'lobby' && (
          <div className="text-right shrink-0">
            <div className="text-xs text-slate-400">Aste {currentTierIndex + 1}/15</div>
            <div className="font-display font-bold text-gold text-base">{currentLadderStep.label}</div>
          </div>
        )}
      </header>

      {/* Main area */}
      <div className="flex-1 flex flex-col justify-center py-6">
        <AnimatePresence mode="wait">
          {phase === 'lobby' && (
            <motion.div
              key="lobby"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-white/[0.08] bg-[#1a1816] p-7 text-center space-y-2.5"
            >
              <Sparkles className="mx-auto text-gold" size={28} />
              <h2 className="font-display text-2xl font-bold text-white">Stuudio on valmis</h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                Kui algab „Rahva hääl“, saad siin kohe hääletada ja mängijat aidata.
              </p>
            </motion.div>
          )}

          {phase === 'won_million' && (
            <motion.div
              key="won-million"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-gold/60 bg-[#14120a] p-7 text-center space-y-3"
            >
              <Trophy className="mx-auto text-gold" size={42} strokeWidth={1.75} />
              <h2 className="font-display text-3xl font-bold text-gold">Miljonär!</h2>
              <p className="text-slate-200 text-base">
                <strong>{contestant?.name}</strong> võitis <strong>1 000 000 €</strong>!
              </p>
            </motion.div>
          )}

          {phase === 'walk_away' && (
            <motion.div
              key="walk-away"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-white/[0.08] bg-[#1a1816] p-7 text-center space-y-2"
            >
              <div className="text-xs text-slate-400">Lahkus rahaga</div>
              <h2 className="font-display text-2xl font-bold text-white">{contestant?.name}</h2>
              <div className="font-display text-3xl font-bold text-gold pt-1">
                {formatPrize(wonAmount || accumulatedBank || 0)}
              </div>
            </motion.div>
          )}

          {phase === 'phone_calling' && (
            <motion.div
              key="phone-calling"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-white/[0.08] bg-[#1a1816] p-7 text-center space-y-3"
            >
              <Phone className="mx-auto text-gold" size={28} />
              <h2 className="font-display text-xl font-bold text-white">Helista sõbrale</h2>
              <div className="text-5xl font-display font-bold text-gold tabular-nums">
                {phoneTimer?.secondsLeft ?? 30}
              </div>
              <p className="text-xs text-slate-400">Sõbraga konsulteerimine käib…</p>
            </motion.div>
          )}

          {phase === 'audience_poll' && (
            <motion.div
              key="audience-poll"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-gold/45 bg-[#1a1816] p-5 space-y-4"
            >
              <div className="text-center space-y-1">
                <div className="inline-flex items-center gap-2 text-gold font-display font-bold text-xl">
                  <Users size={20} />
                  <span>Rahva hääl</span>
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">{currentQ?.q}</p>
              </div>

              {hasVoted !== null ? (
                <div className="py-6 px-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-1.5">
                  <CheckCircle2 className="mx-auto text-emerald-400" size={32} />
                  <div className="font-display font-bold text-lg text-white">Hääl on antud</div>
                  <div className="text-sm text-slate-300">
                    Valisid: <strong className="text-gold">{LETTERS[hasVoted]}</strong>
                  </div>
                  <div className="text-xs text-slate-400 pt-1">
                    Tulemus uueneb otse teleril
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5">
                  {LETTERS.map((letter, idx) => {
                    const text = currentQ?.choices[idx] || ''
                    if (eliminatedChoices.includes(idx as 0 | 1 | 2 | 3)) return null
                    return (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => handleVote(idx as 0 | 1 | 2 | 3)}
                        className="min-h-[52px] px-4 py-3 rounded-xl border border-white/15 bg-[#121110] hover:border-gold/70 hover:bg-gold/10 active:scale-[0.98] text-white flex items-center gap-3 transition-colors text-left"
                      >
                        <span className="font-display font-bold text-lg text-gold w-5 shrink-0">{letter}</span>
                        <span className="text-sm font-medium leading-snug">{text}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </motion.div>
          )}

          {(phase === 'question' || phase === 'locked' || phase === 'revealed_correct' || phase === 'revealed_wrong') && (
            <motion.div
              key={`q-${currentTierIndex}-${currentQ?.id}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-white/[0.08] bg-[#1a1816] p-5 space-y-4"
            >
              <div className="text-center text-xs text-slate-400">
                Küsimus {currentTierIndex + 1}
                {currentLadderStep.isMilestone && (
                  <>
                    {' '}<span aria-hidden="true">·</span>{' '}
                    <span className="text-gold font-medium">Turvasumma</span>
                  </>
                )}
              </div>

              <h3 className="text-lg font-bold font-display text-white leading-snug text-center text-balance">
                {currentQ?.q || 'Valmistu järgmiseks küsimuseks…'}
              </h3>

              {phase === 'locked' && (
                <div className="flex items-center justify-center gap-2 text-amber-200 bg-gold/10 border border-gold/35 px-3 py-2.5 rounded-lg text-xs font-medium">
                  <Lock size={14} className="text-gold shrink-0" />
                  <span>Vastus on lukustatud</span>
                </div>
              )}

              {phase === 'revealed_correct' && (
                <div className="flex items-center justify-center gap-2 text-emerald-200 bg-emerald-500/10 border border-emerald-500/35 px-3 py-2.5 rounded-lg text-sm font-semibold">
                  <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                  <span>Õige vastus</span>
                </div>
              )}

              {phase === 'revealed_wrong' && (
                <div className="flex items-center justify-center gap-2 text-rose-200 bg-rose-500/10 border border-rose-500/35 px-3 py-2.5 rounded-lg text-sm font-semibold">
                  <XCircle size={16} className="text-rose-400 shrink-0" />
                  <span>Vale vastus</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2">
                {LETTERS.map((letter, idx) => {
                  const text = currentQ?.choices[idx] || ''
                  if (eliminatedChoices.includes(idx as 0 | 1 | 2 | 3)) return null
                  const isSelected = selectedChoice === idx
                  const isCorrect = currentQ?.correct === idx
                  const isRevealedCorrect = phase === 'revealed_correct'
                  const isRevealedWrong = phase === 'revealed_wrong'

                  let cls = 'bg-[#121110] border-white/[0.08] text-slate-200'
                  let badge = 'text-gold'

                  if ((isRevealedCorrect || isRevealedWrong) && isCorrect) {
                    cls = 'bg-emerald-600/20 border-emerald-400/70 text-white font-semibold'
                    badge = 'text-emerald-300'
                  } else if (isRevealedWrong && isSelected) {
                    cls = 'bg-rose-600/20 border-rose-400/70 text-white font-semibold'
                    badge = 'text-rose-300'
                  } else if (isSelected && isLocked) {
                    cls = 'bg-gold border-gold text-[#121110] font-semibold'
                    badge = 'text-[#121110]'
                  } else if (isSelected) {
                    cls = 'bg-gold/15 border-gold/70 text-white font-medium'
                  }

                  return (
                    <div
                      key={letter}
                      className={`px-4 py-3 rounded-xl border text-sm flex items-start gap-2.5 ${cls}`}
                    >
                      <span className={`font-display font-bold shrink-0 ${badge}`}>{letter}</span>
                      <span className="leading-snug flex-1">{text}</span>
                    </div>
                  )
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Reactions bar */}
      <footer className="pt-4 border-t border-white/[0.08] space-y-2">
        {reactionSent ? (
          <div className="text-xs text-center text-gold">Reaktsioon saadetud: {reactionSent}</div>
        ) : (
          <div className="text-xs text-center text-slate-500">Saada reaktsioon telerile</div>
        )}
        <div className="flex items-center justify-between gap-2">
          {['👏', '🔥', '😱', '💰', '🏆', '🎉'].map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleSendReaction(emoji)}
              className="flex-1 min-h-[44px] rounded-xl bg-[#1a1816] border border-white/[0.08] hover:border-gold/40 text-lg flex items-center justify-center active:scale-95 transition-transform"
              aria-label={`Saada reaktsioon ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </footer>
    </div>
  )
}
