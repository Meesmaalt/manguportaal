import { useState, useEffect } from 'react'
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
    <div className="min-h-screen bg-[#060b16] text-white flex flex-col justify-between p-4 max-w-md mx-auto font-sans select-none tabular-nums">
      {/* Header */}
      <header className="px-4 py-3 bg-[#0b1526]/90 border border-white/12 rounded-2xl flex items-center justify-between mb-4">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-[0.18em] text-[#dfba58]/80 font-semibold">
            Miljonimäng · {sessionCode}
          </div>
          <div className="text-sm font-display font-bold text-white truncate max-w-[165px]">
            {contestant?.name || 'Mängija'}
          </div>
        </div>
        {phase !== 'lobby' && (
          <div className="text-right shrink-0">
            <div className="text-[10px] uppercase text-white/45 tracking-wider">Aste {currentTierIndex + 1}/15</div>
            <div className="font-display font-black text-[#dfba58] text-sm">{currentLadderStep.label}</div>
          </div>
        )}
      </header>

      {/* Main area */}
      <div className="flex-1 flex flex-col justify-center">
        <AnimatePresence mode="wait">
          {phase === 'lobby' && (
            <motion.div
              key="lobby"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-2xl border border-[#dfba58]/35 bg-[#0b1526]/95 p-7 text-center space-y-2.5"
            >
              <Sparkles className="mx-auto text-[#dfba58]" size={30} />
              <h2 className="font-display text-2xl font-black text-white">Stuudio on valmis</h2>
              <p className="text-sm text-white/60 leading-relaxed">
                Kui algab „Rahva hääl“, saad siin kohe hääletada ja mängijat aidata.
              </p>
            </motion.div>
          )}

          {phase === 'won_million' && (
            <motion.div
              key="won-million"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-2xl border-2 border-[#dfba58] bg-[#161309] p-7 text-center space-y-3"
            >
              <Trophy className="mx-auto text-[#dfba58]" size={44} />
              <h2 className="font-display text-3xl font-black text-[#dfba58]">Miljonär!</h2>
              <p className="text-white text-base">
                <strong>{contestant?.name}</strong> võitis <strong>1 000 000 €</strong>!
              </p>
            </motion.div>
          )}

          {phase === 'walk_away' && (
            <motion.div
              key="walk-away"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-2xl border border-[#dfba58]/50 bg-[#0b1526] p-7 text-center space-y-2.5"
            >
              <div className="text-xs uppercase tracking-[0.2em] text-[#dfba58] font-semibold">Lahkus rahaga</div>
              <h2 className="font-display text-2xl font-bold text-white">{contestant?.name}</h2>
              <div className="font-display text-3xl font-black text-[#dfba58] pt-1">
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
              className="rounded-2xl border border-[#dfba58]/40 bg-[#0b1526] p-7 text-center space-y-3"
            >
              <Phone className="mx-auto text-[#dfba58]" size={30} />
              <h2 className="font-display text-xl font-bold text-white">Helista sõbrale</h2>
              <div className="text-5xl font-display font-black text-[#dfba58]">
                {phoneTimer?.secondsLeft ?? 30}
              </div>
              <p className="text-xs text-white/55">Sõbraga konsulteerimine käib…</p>
            </motion.div>
          )}

          {phase === 'audience_poll' && (
            <motion.div
              key="audience-poll"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-2xl border border-[#dfba58]/50 bg-[#0b1526] p-5 text-center"
            >
              <div className="flex items-center justify-center gap-2 text-[#dfba58] font-display font-black text-xl mb-1">
                <Users size={22} /> Rahva hääl
              </div>
              <p className="text-xs text-white/60 mb-3 leading-relaxed">
                {currentQ?.q}
              </p>

              {hasVoted !== null ? (
                <div className="py-6 px-4 rounded-xl bg-emerald-500/12 border border-emerald-400/40 text-emerald-200">
                  <CheckCircle2 className="mx-auto mb-2 text-emerald-300" size={32} />
                  <div className="font-display font-bold text-lg text-white">Hääl on antud</div>
                  <div className="text-xs mt-1">
                    Valisid: <strong className="text-[#dfba58]">{LETTERS[hasVoted]}</strong>
                  </div>
                  <div className="mt-2.5 text-[11px] text-white/50">
                    Tulemus uueneb otse teleril
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 text-left">
                  {LETTERS.map((letter, idx) => {
                    const text = currentQ?.choices[idx] || ''
                    if (eliminatedChoices.includes(idx as 0 | 1 | 2 | 3)) return null
                    return (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => handleVote(idx as 0 | 1 | 2 | 3)}
                        className="px-4 py-3.5 rounded-xl border border-[#dfba58]/45 bg-[#08101e] hover:bg-[#dfba58]/15 active:scale-[0.98] text-white flex items-center gap-3 transition"
                      >
                        <span className="font-display font-black text-xl text-[#dfba58] w-6 shrink-0">{letter}</span>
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
              className="rounded-2xl border border-white/12 bg-[#0b1526]/95 p-5 space-y-4"
            >
              <div className="flex items-center justify-center gap-2 text-xs">
                <span className="uppercase tracking-[0.16em] text-white/55 font-semibold">
                  Küsimus {currentTierIndex + 1}
                </span>
                {currentLadderStep.isMilestone && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#dfba58] px-2 py-0.5 rounded bg-[#dfba58]/15 border border-[#dfba58]/35">
                    Turvasumma
                  </span>
                )}
              </div>

              <h3 className="text-lg font-bold font-display text-white leading-snug text-center">
                {currentQ?.q || 'Valmistu järgmiseks küsimuseks…'}
              </h3>

              {phase === 'locked' && (
                <div className="flex items-center justify-center gap-2 text-[#fae7ab] bg-[#dfba58]/15 border border-[#dfba58]/45 px-3 py-2 rounded-xl text-xs font-semibold">
                  <Lock size={14} className="text-[#dfba58]" />
                  <span>Vastus on lukustatud — ootame avalikustamist</span>
                </div>
              )}

              {phase === 'revealed_correct' && (
                <div className="flex items-center justify-center gap-2 text-emerald-200 bg-emerald-500/15 border border-emerald-400/45 px-3 py-2 rounded-xl text-sm font-bold">
                  <CheckCircle2 size={16} className="text-emerald-300" />
                  <span>Õige vastus!</span>
                </div>
              )}

              {phase === 'revealed_wrong' && (
                <div className="flex items-center justify-center gap-2 text-rose-200 bg-rose-500/15 border border-rose-400/45 px-3 py-2 rounded-xl text-sm font-bold">
                  <XCircle size={16} className="text-rose-300" />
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

                  let cls = 'bg-[#08101e] border-white/12 text-white/90'
                  let badge = 'text-[#dfba58]'

                  if ((isRevealedCorrect || isRevealedWrong) && isCorrect) {
                    cls = 'bg-emerald-600/30 border-emerald-400 text-white font-bold'
                    badge = 'text-emerald-200'
                  } else if (isRevealedWrong && isSelected) {
                    cls = 'bg-rose-700/30 border-rose-400 text-white font-bold'
                    badge = 'text-rose-200'
                  } else if (isSelected && isLocked) {
                    cls = 'bg-[#dfba58] border-[#fae7ab] text-[#1a1302] font-bold'
                    badge = 'text-[#1a1302]'
                  } else if (isSelected) {
                    cls = 'bg-[#dfba58]/20 border-[#dfba58] text-white font-semibold'
                  }

                  return (
                    <div key={letter} className={`px-3.5 py-3 rounded-xl border text-sm flex items-start gap-2.5 ${cls}`}>
                      <span className={`font-display font-black shrink-0 ${badge}`}>{letter}:</span>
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
      <footer className="mt-4 pt-3 border-t border-white/10">
        <div className="text-[10px] text-center uppercase tracking-[0.16em] text-white/45 mb-2">
          Saada reaktsioon telerile
        </div>
        <div className="flex items-center justify-center gap-2.5">
          {['👏', '🔥', '😱', '💰', '🏆', '🎉'].map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleSendReaction(emoji)}
              className="w-11 h-11 rounded-full bg-[#0b1526] border border-white/12 text-xl flex items-center justify-center hover:border-[#dfba58]/60 active:scale-90 transition"
            >
              {emoji}
            </button>
          ))}
        </div>
      </footer>
    </div>
  )
}
