import { useState, useEffect, useRef, useMemo } from 'react'
import type { MiljonarState, MiljonarQuestion, AudienceVoteStats } from './types'
import { MILJONAR_LADDER, formatPrize } from './types'
import { miljonarAudio } from './miljonarAudio'
import {
  MILJONAR_KLASSIKA_QUESTIONS,
  MILJONAR_EESTI_QUESTIONS,
  MILJONAR_PEO_QUESTIONS,
} from './miljonarPacks'
import { generateMiljonarQuizWithAi } from './generateMiljonarQuiz'
import MiljonarAiPreviewModal from './MiljonarAiPreviewModal'
import {
  Lock,
  Unlock,
  Eye,
  Users,
  Phone,
  Shuffle,
  DollarSign,
  UserPlus,
  Sparkles,
  Volume2,
  VolumeX,
  Trophy,
  ExternalLink,
  ChevronRight,
  Copy,
  Check,
  Upload,
  Play,
} from 'lucide-react'
import { appUrl } from '@/lib/config'

type Props = {
  state: MiljonarState
  update: (partial: Partial<MiljonarState> | ((p: MiljonarState) => MiljonarState)) => void
  isHost?: boolean
  sessionCode?: string
}

const LETTERS = ['A', 'B', 'C', 'D'] as const

export default function MiljonarHost({ state, update, sessionCode }: Props) {
  const {
    phase = 'lobby',
    contestant = { name: 'Mängija 1' },
    questions = MILJONAR_KLASSIKA_QUESTIONS.filter((q) => !q.backup),
    backupQuestions = MILJONAR_KLASSIKA_QUESTIONS.filter((q) => q.backup),
    currentTierIndex = 0,
    lifelines = { fifty_fifty: true, ask_audience: true, phone_friend: true, switch_question: true },
    selectedChoice = null,
    isLocked = false,
    eliminatedChoices = [],
    accumulatedBank = 0,
    guaranteedBank = 0,
    sfxEnabled = true,
    phoneTimer = null,
    audienceStats = null,
    contestantHistory = [],
  } = state

  const currentQ: MiljonarQuestion | undefined = questions[currentTierIndex]
  const currentLadderStep = MILJONAR_LADDER[currentTierIndex] || MILJONAR_LADDER[0]

  const [aiTopic, setAiTopic] = useState('')
  const [aiGenerating, setAiGenerating] = useState(false)
  const [aiModalOpen, setAiModalOpen] = useState(false)
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [jsonPasteOpen, setJsonPasteOpen] = useState(false)
  const [jsonPasteText, setJsonPasteText] = useState('')
  const [jsonPasteError, setJsonPasteError] = useState('')
  const [newPlayerName, setNewPlayerName] = useState('')
  const [phoneSeconds, setPhoneSeconds] = useState(30)
  const [confirmWalkAway, setConfirmWalkAway] = useState(false)
  const [confirmSwitch, setConfirmSwitch] = useState(false)
  const [previewModalOpen, setPreviewModalOpen] = useState(false)
  const [previewQuestions, setPreviewQuestions] = useState<MiljonarQuestion[]>([])
  const [previewBackups, setPreviewBackups] = useState<MiljonarQuestion[]>([])
  const [previewIsAi, setPreviewIsAi] = useState(true)
  const [previewTopic, setPreviewTopic] = useState('')

  const phoneIntervalRef = useRef<number | null>(null)
  const phoneSecondsRef = useRef(30)
  const phoneAdviceRef = useRef(phoneTimer?.advice)
  const updateRef = useRef(update)
  updateRef.current = update
  phoneAdviceRef.current = phoneTimer?.advice

  // Sync mute state and clean up drone on unmount
  useEffect(() => {
    miljonarAudio.setMuted(!sfxEnabled)
  }, [sfxEnabled])

  useEffect(() => {
    return () => {
      miljonarAudio.stopSuspenseDrone()
      if (phoneIntervalRef.current) clearInterval(phoneIntervalRef.current)
    }
  }, [])

  // Reset inline confirms on phase/question changes
  useEffect(() => {
    setConfirmWalkAway(false)
    setConfirmSwitch(false)
  }, [phase, currentTierIndex])

  // Phone-a-friend countdown (no state updates inside React updater!)
  useEffect(() => {
    if (phase === 'phone_calling' && phoneTimer?.running) {
      phoneSecondsRef.current = phoneTimer.secondsLeft ?? 30
      setPhoneSeconds(phoneSecondsRef.current)
      if (phoneIntervalRef.current) clearInterval(phoneIntervalRef.current)
      phoneIntervalRef.current = window.setInterval(() => {
        const next = phoneSecondsRef.current - 1
        phoneSecondsRef.current = Math.max(0, next)
        setPhoneSeconds(phoneSecondsRef.current)
        if (next <= 0) {
          if (phoneIntervalRef.current) {
            clearInterval(phoneIntervalRef.current)
            phoneIntervalRef.current = null
          }
          miljonarAudio.playAudienceReveal()
          updateRef.current({
            phase: 'question',
            phoneTimer: { running: false, secondsLeft: 0, advice: phoneAdviceRef.current },
          })
          return
        }
        miljonarAudio.playClockTick()
        updateRef.current({
          phoneTimer: { running: true, secondsLeft: next, advice: phoneAdviceRef.current },
        })
      }, 1000)
    } else if (phoneIntervalRef.current) {
      clearInterval(phoneIntervalRef.current)
      phoneIntervalRef.current = null
    }
    return () => {
      if (phoneIntervalRef.current) {
        clearInterval(phoneIntervalRef.current)
        phoneIntervalRef.current = null
      }
    }
  }, [phase, phoneTimer?.running])

  // Keyboard shortcuts for host (ignore when typing in inputs/textareas)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || aiModalOpen || previewModalOpen) return
      if (phase === 'question') {
        if (['1', '2', '3', '4'].includes(e.key)) {
          handleSelectChoice((Number(e.key) - 1) as 0 | 1 | 2 | 3)
        } else if (['a', 'b', 'c', 'd'].includes(e.key.toLowerCase())) {
          const idx = 'abcd'.indexOf(e.key.toLowerCase()) as 0 | 1 | 2 | 3
          handleSelectChoice(idx)
        } else if (e.key.toLowerCase() === 'l' && selectedChoice !== null) {
          e.preventDefault()
          handleLockAnswer()
        }
      } else if (phase === 'locked' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        handleRevealAnswer()
      } else if (phase === 'revealed_correct' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        handleNextQuestion()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const sortedHistory = useMemo(() => {
    return [...contestantHistory].sort((a, b) => b.score - a.score)
  }, [contestantHistory])

  function handleSelectChoice(choiceIdx: 0 | 1 | 2 | 3) {
    if (phase !== 'question') return
    if (eliminatedChoices.includes(choiceIdx)) return
    update({ selectedChoice: choiceIdx, isLocked: false })
  }

  function handleLockAnswer() {
    if (selectedChoice === null || phase !== 'question') return
    miljonarAudio.playLockAnswer()
    update({ isLocked: true, phase: 'locked' })
  }

  function handleUnlockAnswer() {
    if (phase !== 'locked') return
    update({ isLocked: false, phase: 'question' })
  }

  function handleRevealAnswer() {
    if (selectedChoice === null || !currentQ || phase !== 'locked') return
    const isCorrect = selectedChoice === currentQ.correct

    if (isCorrect) {
      const prizeWon = currentLadderStep.prize
      let newGuaranteed = guaranteedBank
      if (currentTierIndex === 4) newGuaranteed = 1000
      if (currentTierIndex === 9) newGuaranteed = 32000

      miljonarAudio.playCorrectAnswer(currentTierIndex)

      if (currentTierIndex === 14) {
        update({
          phase: 'won_million',
          accumulatedBank: 1000000,
          guaranteedBank: 1000000,
          wonAmount: 1000000,
          confettiAt: Date.now(),
          contestantHistory: [
            ...contestantHistory,
            {
              id: `c-${Date.now()}`,
              name: contestant.name,
              score: 1000000,
              status: 'won_million',
              finalTier: 15,
              timestamp: Date.now(),
            },
          ],
        })
      } else {
        update({
          phase: 'revealed_correct',
          accumulatedBank: prizeWon,
          guaranteedBank: newGuaranteed,
          confettiAt: currentTierIndex === 4 || currentTierIndex === 9 ? Date.now() : state.confettiAt,
        })
      }
    } else {
      miljonarAudio.playWrongAnswer()
      const prize = guaranteedBank
      update({
        phase: 'revealed_wrong',
        wonAmount: prize,
        contestantHistory: [
          ...contestantHistory,
          {
            id: `c-${Date.now()}`,
            name: contestant.name,
            score: prize,
            status: 'lost',
            finalTier: currentTierIndex + 1,
            timestamp: Date.now(),
          },
        ],
      })
    }
  }

  function handleNextQuestion() {
    if (currentTierIndex >= 14) return
    const nextIdx = currentTierIndex + 1
    miljonarAudio.startSuspenseDrone(nextIdx)
    update({
      currentTierIndex: nextIdx,
      phase: 'question',
      selectedChoice: null,
      isLocked: false,
      eliminatedChoices: [],
      audienceVotes: {},
      audienceStats: null,
      phoneTimer: null,
    })
  }

  function handleWalkAway() {
    const finalAmount = accumulatedBank
    miljonarAudio.playWalkAway()
    setConfirmWalkAway(false)
    update({
      phase: 'walk_away',
      wonAmount: finalAmount,
      contestantHistory: [
        ...contestantHistory,
        {
          id: `c-${Date.now()}`,
          name: contestant.name,
          score: finalAmount,
          status: 'walked',
          finalTier: currentTierIndex,
          timestamp: Date.now(),
        },
      ],
    })
  }

  // 1. 50:50
  function handleFiftyFifty() {
    if (!lifelines.fifty_fifty || !currentQ || phase !== 'question') return
    miljonarAudio.playFiftyFifty()
    const wrongIndices = ([0, 1, 2, 3] as (0 | 1 | 2 | 3)[]).filter((i) => i !== currentQ.correct)
    const toEliminate = wrongIndices.sort(() => Math.random() - 0.5).slice(0, 2)
    update({
      lifelines: { ...lifelines, fifty_fifty: false },
      eliminatedChoices: toEliminate,
      selectedChoice: selectedChoice !== null && toEliminate.includes(selectedChoice) ? null : selectedChoice,
    })
  }

  // 2. Rahva hääl (live audience voting OR optional simulation respecting 50:50)
  function handleAskAudience(mode: 'live' | 'simulate' = 'live') {
    if (!lifelines.ask_audience || !currentQ || phase !== 'question') return
    miljonarAudio.playAudienceReveal()

    if (mode === 'live') {
      update({
        lifelines: { ...lifelines, ask_audience: false },
        phase: 'audience_poll',
        audienceVotes: {},
        audienceStats: { A: 0, B: 0, C: 0, D: 0, total: 0 },
      })
      return
    }

    simulateAudienceStats()
  }

  function simulateAudienceStats() {
    if (!currentQ) return
    const activeIndices = ([0, 1, 2, 3] as (0 | 1 | 2 | 3)[]).filter(
      (i) => !eliminatedChoices.includes(i)
    )
    const wrongActive = activeIndices.filter((i) => i !== currentQ.correct)
    let correctPct = currentTierIndex >= 13 ? 36 : currentTierIndex >= 10 ? 44 : currentTierIndex >= 5 ? 56 : 70
    if (wrongActive.length <= 1) correctPct = Math.min(82, correctPct + 12)
    const remaining = 100 - correctPct

    const stats: AudienceVoteStats = { A: 0, B: 0, C: 0, D: 0, total: 32 }
    stats[LETTERS[currentQ.correct]] = correctPct
    let rem = remaining
    wrongActive.forEach((idx, i) => {
      if (i === wrongActive.length - 1) {
        stats[LETTERS[idx]] = rem
      } else {
        const share = Math.max(0, Math.round(rem * (0.4 + Math.random() * 0.25)))
        stats[LETTERS[idx]] = share
        rem -= share
      }
    })

    update({
      lifelines: { ...lifelines, ask_audience: false },
      phase: 'audience_poll',
      audienceStats: stats,
    })
  }

  // 3. Helista sõbrale
  function handlePhoneFriend(mode: 'call' | 'advice' = 'call') {
    if (!lifelines.phone_friend || !currentQ || phase !== 'question') return
    miljonarAudio.playPhoneRing()

    let advice = undefined
    if (mode === 'advice') {
      const correctLetter = LETTERS[currentQ.correct]
      const comments = [
        `Tere! Minu meelest on see kindlasti ${correctLetter}.`,
        `Hei! Päris keeruline, aga ma kaldun tugevalt vastuse ${correctLetter} poole.`,
        `Olen umbes ${currentTierIndex < 10 ? 85 : 65}% kindel, et õige on ${correctLetter}.`,
      ]
      advice = {
        friendName: 'Virtuaalne sõber',
        suggestedChoice: currentQ.correct,
        confidence: currentTierIndex < 10 ? 85 : 65,
        comment: comments[Math.floor(Math.random() * comments.length)],
      }
    }

    phoneSecondsRef.current = 30
    setPhoneSeconds(30)
    update({
      lifelines: { ...lifelines, phone_friend: false },
      phase: 'phone_calling',
      phoneTimer: { running: true, secondsLeft: 30, advice },
    })
  }

  // 4. Vaheta küsimus
  function handleSwitchQuestion() {
    if (!lifelines.switch_question || !backupQuestions.length || phase !== 'question') return
    setConfirmSwitch(false)
    const newQ = { ...backupQuestions[0], tier: currentTierIndex + 1, prize: currentLadderStep.prize }
    miljonarAudio.playFiftyFifty()
    update({
      lifelines: { ...lifelines, switch_question: false },
      questions: questions.map((q, idx) => (idx === currentTierIndex ? newQ : q)),
      backupQuestions: backupQuestions.slice(1),
      selectedChoice: null,
      isLocked: false,
      eliminatedChoices: [],
      audienceVotes: {},
      audienceStats: null,
      phase: 'question',
    })
  }

  function resetRunFields() {
    return {
      currentTierIndex: 0,
      phase: 'question' as const,
      selectedChoice: null,
      isLocked: false,
      eliminatedChoices: [] as (0 | 1 | 2 | 3)[],
      audienceVotes: {},
      audienceStats: null,
      phoneTimer: null,
      accumulatedBank: 0,
      guaranteedBank: 0,
      wonAmount: 0,
      confettiAt: undefined,
      lifelines: { fifty_fifty: true, ask_audience: true, phone_friend: true, switch_question: true },
    }
  }

  function handleStartNextContestant() {
    const name = newPlayerName.trim() || `Mängija ${contestantHistory.length + 2}`
    miljonarAudio.startSuspenseDrone(0)
    update({
      contestant: { name },
      ...resetRunFields(),
    })
    setNewPlayerName('')
  }

  function loadPack(packType: 'klassika' | 'eesti' | 'peo') {
    const list =
      packType === 'eesti'
        ? MILJONAR_EESTI_QUESTIONS
        : packType === 'peo'
          ? MILJONAR_PEO_QUESTIONS
          : MILJONAR_KLASSIKA_QUESTIONS
    update({
      questions: list.filter((q) => !q.backup),
      backupQuestions: list.filter((q) => q.backup),
      ...resetRunFields(),
    })
  }

  async function handleAiGenerate() {
    if (!aiTopic.trim()) return
    setAiGenerating(true)
    try {
      const res = await generateMiljonarQuizWithAi(aiTopic)
      setPreviewQuestions(res.questions)
      setPreviewBackups(res.backupQuestions)
      setPreviewIsAi(res.isAi)
      setPreviewTopic(aiTopic.trim())
      setAiModalOpen(false)
      setPreviewModalOpen(true)
    } finally {
      setAiGenerating(false)
    }
  }

  function handleApplyPreviewQuestions(qs: MiljonarQuestion[], backups: MiljonarQuestion[]) {
    update({
      questions: qs,
      backupQuestions: backups,
      ...resetRunFields(),
    })
    setPreviewModalOpen(false)
    setAiTopic('')
  }

  function copyPromptToClipboard() {
    const topic = aiTopic.trim() || 'Üldteadmised, meelelahutus ja Eesti'
    const promptText = `Loo telesaate "Kes tahab saada miljonäriks?" formaadis täpselt 15 küsimust eesti keeles teemal: "${topic}".
Küsimused PEAVAD olema rangelt kasvavas raskusastmes (1-5 lihtsad, 6-10 keskmised, 11-14 rasked, 15 miljoniküsimus).

Vasta AINULT puhta JSON massiivina:
[
  {
    "tier": 1,
    "q": "Küsimus 1 tekst",
    "choices": ["Valik A", "Valik B", "Valik C", "Valik D"],
    "correct": 0,
    "hostNote": "Selgitus saatejuhile"
  }
]`
    navigator.clipboard.writeText(promptText).then(() => {
      setCopiedPrompt(true)
      setTimeout(() => setCopiedPrompt(false), 2500)
    }).catch(() => {})
  }

  function handleImportJsonQuestions() {
    setJsonPasteError('')
    try {
      let raw = jsonPasteText.trim()
      if (raw.startsWith('```json')) raw = raw.replace(/^```json/, '').replace(/```$/, '').trim()
      if (raw.startsWith('```')) raw = raw.replace(/^```/, '').replace(/```$/, '').trim()
      const parsed = JSON.parse(raw)
      const list = Array.isArray(parsed) ? parsed : parsed.questions
      if (!Array.isArray(list) || list.length < 5) {
        throw new Error('JSON peab sisaldama vähemalt 5–15 küsimusega massiivi')
      }
      const formatted: MiljonarQuestion[] = list.slice(0, 15).map((item: Record<string, unknown>, idx: number) => {
        const step = MILJONAR_LADDER[idx] || { prize: 100, isMilestone: false }
        const rawChoices = Array.isArray(item.choices) && item.choices.length === 4 ? item.choices : ['A', 'B', 'C', 'D']
        return {
          id: `m-${Date.now()}-${idx}`,
          tier: idx + 1,
          prize: step.prize,
          q: String(item.q || item.question || `Küsimus ${idx + 1}`),
          choices: [String(rawChoices[0]), String(rawChoices[1]), String(rawChoices[2]), String(rawChoices[3])],
          correct: (typeof item.correct === 'number' && item.correct >= 0 && item.correct <= 3 ? item.correct : 0) as 0 | 1 | 2 | 3,
          hostNote: item.hostNote ? String(item.hostNote) : undefined,
          difficulty: idx < 5 ? 'easy' : idx < 10 ? 'medium' : idx < 14 ? 'hard' : 'expert',
        }
      })
      while (formatted.length < 15) {
        const idx = formatted.length
        formatted.push({ ...MILJONAR_KLASSIKA_QUESTIONS[idx], tier: idx + 1 })
      }
      update({
        questions: formatted,
        backupQuestions: MILJONAR_KLASSIKA_QUESTIONS.filter((q) => q.backup),
        ...resetRunFields(),
      })
      setJsonPasteOpen(false)
      setJsonPasteText('')
      setAiModalOpen(false)
    } catch (e: unknown) {
      setJsonPasteError(e instanceof Error ? e.message : 'Vigane JSON formaat')
    }
  }

  return (
    <div className="max-w-6xl mx-auto space-y-5 text-white select-none tabular-nums">
      {/* Top Studio Bar */}
      <div className="rounded-2xl border border-[#d48a4e]/30 bg-[#181513]/90 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-[#d48a4e]/15 border border-[#d48a4e]/45 flex items-center justify-center text-[#d48a4e] font-display font-black text-lg shrink-0">
            {contestant.name.slice(0, 1).toUpperCase() || 'M'}
          </div>
          <div className="min-w-0">
            <div className="text-[10px] text-white/45 uppercase tracking-[0.18em] font-semibold">Kuumal toolil</div>
            <div className="font-display text-lg text-[#d48a4e] font-bold truncate">{contestant.name}</div>
          </div>
        </div>

        <div className="flex items-center gap-5 text-center">
          <div>
            <div className="text-[10px] text-white/45 uppercase tracking-wider">Pank</div>
            <div className="font-display text-lg text-emerald-300 font-black">{formatPrize(accumulatedBank)}</div>
          </div>
          <div className="h-7 w-px bg-white/10" />
          <div>
            <div className="text-[10px] text-white/45 uppercase tracking-wider">Turvasumma</div>
            <div className="font-display text-lg text-[#d48a4e] font-black">{formatPrize(guaranteedBank)}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            aria-label={sfxEnabled ? 'Vaigista heli' : 'Lülita heli sisse'}
            onClick={() => update({ sfxEnabled: !sfxEnabled })}
            className="btn-outline text-xs !py-1.5 !px-2.5 flex items-center gap-1"
            title={sfxEnabled ? 'Heli sees' : 'Heli vaigistatud'}
          >
            {sfxEnabled ? <Volume2 size={14} className="text-emerald-300" /> : <VolumeX size={14} className="text-white/45" />}
          </button>
          {sessionCode && (
            <a
              href={appUrl(`/ekraan/${sessionCode}`)}
              target="_blank"
              rel="noreferrer"
              className="btn-outline text-xs flex items-center gap-1.5 !py-1.5 !px-3"
            >
              <ExternalLink size={13} /> TV ekraan
            </a>
          )}
          <button
            type="button"
            onClick={() => setAiModalOpen(true)}
            className="btn-gold text-xs flex items-center gap-1.5 !py-1.5 !px-3"
          >
            <Sparkles size={13} /> AI viktoriin
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Main Control Console */}
        <div className="lg:col-span-8 space-y-4">
          {phase === 'lobby' ? (
            <div className="rounded-2xl border border-[#d48a4e]/35 bg-[#181513]/95 p-6 md:p-8 text-center space-y-5">
              <div>
                <div className="text-xs uppercase tracking-[0.2em] text-[#d48a4e]/80 font-semibold mb-1">Uus voor</div>
                <h2 className="text-2xl md:text-3xl font-display font-black text-white">
                  Kes istub järgmisena kuumale toolile?
                </h2>
                <p className="text-sm text-white/55 mt-1.5">
                  Sisesta mängija nimi ja alusta 15-astmelist mängu.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 max-w-md mx-auto">
                <input
                  type="text"
                  placeholder="Mängija nimi..."
                  value={newPlayerName}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleStartNextContestant()}
                  className="input-field text-sm flex-1"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleStartNextContestant}
                  className="btn-gold text-sm px-6 py-2.5 flex items-center justify-center gap-1.5"
                >
                  <Play size={15} /> Alusta mängu
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/12 bg-[#181513]/95 p-5 md:p-6">
              <div className="flex items-center justify-between mb-3 text-xs">
                <span className="font-semibold uppercase tracking-[0.16em] text-white/55">
                  Küsimus {currentTierIndex + 1} / 15
                </span>
                <span className="font-display font-black text-[#d48a4e] text-sm">
                  {currentLadderStep.label}
                  {currentLadderStep.isMilestone && (
                    <span className="ml-2 text-[10px] font-sans font-semibold uppercase tracking-wider text-amber-200/80">
                      turvasumma
                    </span>
                  )}
                </span>
              </div>

              <h2 className="text-xl md:text-2xl font-bold text-white mb-5 leading-snug">
                {currentQ?.q || 'Küsimus laaditakse…'}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
                {LETTERS.map((letter, idx) => {
                  const choiceText = currentQ?.choices[idx] || ''
                  const isCorrect = currentQ?.correct === idx
                  const isSelected = selectedChoice === idx
                  const isEliminated = eliminatedChoices.includes(idx as 0 | 1 | 2 | 3)

                  let btnStyle = 'bg-[#08101e] border-white/14 text-white hover:border-[#d48a4e]/60'
                  if (isEliminated) {
                    btnStyle = 'bg-black/30 border-white/5 text-white/20 line-through pointer-events-none'
                  } else if ((phase === 'revealed_correct' || phase === 'revealed_wrong') && isCorrect) {
                    btnStyle = 'bg-emerald-600/25 border-emerald-400 text-emerald-50 font-bold'
                  } else if (phase === 'revealed_wrong' && isSelected) {
                    btnStyle = 'bg-rose-600/25 border-rose-400 text-rose-50 font-bold'
                  } else if (isSelected && isLocked) {
                    btnStyle = 'bg-[#d48a4e]/25 border-[#d48a4e] text-[#fae9b5] font-bold'
                  } else if (isSelected) {
                    btnStyle = 'bg-[#d48a4e]/15 border-[#d48a4e]/80 text-white font-semibold'
                  }

                  return (
                    <button
                      key={letter}
                      type="button"
                      onClick={() => handleSelectChoice(idx as 0 | 1 | 2 | 3)}
                      disabled={isEliminated || phase !== 'question'}
                      className={`px-4 py-3.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${btnStyle}`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="font-display font-black text-[#d48a4e] text-sm shrink-0 mt-0.5">{letter}:</span>
                        <span className="text-sm leading-snug">{choiceText}</span>
                      </div>
                      {isCorrect && (
                        <span className="px-1.5 py-0.5 text-[10px] rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/35 font-bold shrink-0">
                          Õige
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>

              {currentQ?.hostNote && (
                <div className="p-3 rounded-xl bg-black/25 border border-white/10 text-xs text-white/75 mb-4 leading-relaxed">
                  <strong className="text-[#d48a4e] mr-1.5">Saatejuhile:</strong>
                  {currentQ.hostNote}
                </div>
              )}

              {/* Primary Action Bar */}
              <div className="flex flex-wrap items-center gap-2.5 pt-4 border-t border-white/10">
                {selectedChoice !== null && !isLocked && phase === 'question' && (
                  <button
                    type="button"
                    onClick={handleLockAnswer}
                    className="btn-gold flex items-center gap-2 text-sm px-6 py-2.5 font-bold"
                  >
                    <Lock size={16} /> Lukusta vastus ({LETTERS[selectedChoice]})
                  </button>
                )}

                {isLocked && phase === 'locked' && (
                  <>
                    <button
                      type="button"
                      onClick={handleRevealAnswer}
                      className="btn-gold flex items-center gap-2 text-sm px-6 py-2.5 font-black"
                    >
                      <Eye size={16} /> Avalikusta vastus
                    </button>
                    <button
                      type="button"
                      onClick={handleUnlockAnswer}
                      className="btn-outline flex items-center gap-1.5 text-xs !py-2.5 !px-3.5"
                    >
                      <Unlock size={14} /> Muuda valikut
                    </button>
                  </>
                )}

                {phase === 'revealed_correct' && (
                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    className="btn-gold flex items-center gap-1.5 text-sm px-6 py-2.5 font-bold"
                  >
                    Järgmine küsimus ({currentTierIndex + 2}/15) <ChevronRight size={17} />
                  </button>
                )}

                {accumulatedBank > 0 && (phase === 'question' || phase === 'revealed_correct') && (
                  confirmWalkAway ? (
                    <div className="flex items-center gap-2 bg-amber-500/10 border border-amber-400/40 rounded-xl px-3 py-1.5">
                      <span className="text-xs text-amber-100">Lahkub {formatPrize(accumulatedBank)}?</span>
                      <button type="button" onClick={handleWalkAway} className="btn-gold text-xs !py-1 !px-3">Jah</button>
                      <button type="button" onClick={() => setConfirmWalkAway(false)} className="btn-outline text-xs !py-1 !px-2.5">Ei</button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmWalkAway(true)}
                      className="btn-outline border-[#d48a4e]/40 text-[#d48a4e] hover:bg-[#d48a4e]/10 flex items-center gap-1.5 text-xs !py-2 !px-3.5"
                    >
                      <DollarSign size={14} /> Lahku rahaga ({formatPrize(accumulatedBank)})
                    </button>
                  )
                )}

                {(phase === 'revealed_wrong' || phase === 'walk_away' || phase === 'won_million') && (
                  <button
                    type="button"
                    onClick={() => {
                      miljonarAudio.stopSuspenseDrone()
                      update({ phase: 'lobby' })
                    }}
                    className="btn-gold flex items-center gap-2 text-sm px-5 py-2.5"
                  >
                    <UserPlus size={16} /> Järgmine mängija
                  </button>
                )}

                <span className="ml-auto hidden sm:inline text-[11px] text-white/35">
                  Kiirklahvid: A–D · L lukusta · Enter avalda/edasi
                </span>
              </div>
            </div>
          )}

          {/* Lifelines */}
          <div className="rounded-2xl border border-white/10 bg-[#181513]/80 p-4">
            <h3 className="text-[11px] uppercase tracking-[0.16em] text-white/45 font-semibold mb-3">
              Õlekõrred
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {/* 50:50 */}
              <button
                type="button"
                onClick={handleFiftyFifty}
                disabled={!lifelines.fifty_fifty || phase !== 'question'}
                className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1 text-xs transition ${
                  lifelines.fifty_fifty
                    ? 'border-white/18 bg-[#08101e] text-white hover:border-[#d48a4e]/60'
                    : 'border-white/5 bg-black/25 text-white/25 line-through'
                }`}
              >
                <span className="font-display font-black text-base text-[#d48a4e]">50:50</span>
                <span className="text-[11px]">{lifelines.fifty_fifty ? 'Eemalda kaks' : 'Kasutatud'}</span>
              </button>

              {/* Rahva hääl */}
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => handleAskAudience('live')}
                  disabled={!lifelines.ask_audience || phase !== 'question'}
                  className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1 text-xs transition flex-1 ${
                    lifelines.ask_audience
                      ? 'border-white/18 bg-[#08101e] text-white hover:border-[#d48a4e]/60'
                      : 'border-white/5 bg-black/25 text-white/25 line-through'
                  }`}
                >
                  <Users size={16} className={lifelines.ask_audience ? 'text-[#d48a4e]' : ''} />
                  <span className="text-[11px]">{lifelines.ask_audience ? 'Rahva hääl' : 'Kasutatud'}</span>
                </button>
                {lifelines.ask_audience && phase === 'question' && (
                  <button
                    type="button"
                    onClick={() => handleAskAudience('simulate')}
                    className="text-[10px] text-white/50 hover:text-[#d48a4e] underline text-center"
                  >
                    Simuleeri publik
                  </button>
                )}
              </div>

              {/* Helista sõbrale */}
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => handlePhoneFriend('call')}
                  disabled={!lifelines.phone_friend || phase !== 'question'}
                  className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1 text-xs transition flex-1 ${
                    lifelines.phone_friend
                      ? 'border-white/18 bg-[#08101e] text-white hover:border-[#d48a4e]/60'
                      : 'border-white/5 bg-black/25 text-white/25 line-through'
                  }`}
                >
                  <Phone size={16} className={lifelines.phone_friend ? 'text-[#d48a4e]' : ''} />
                  <span className="text-[11px]">{lifelines.phone_friend ? 'Kõne (30 s)' : 'Kasutatud'}</span>
                </button>
                {lifelines.phone_friend && phase === 'question' && (
                  <button
                    type="button"
                    onClick={() => handlePhoneFriend('advice')}
                    className="text-[10px] text-white/50 hover:text-[#d48a4e] underline text-center"
                  >
                    Virtuaalne sõber
                  </button>
                )}
              </div>

              {/* Vaheta küsimus */}
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => (confirmSwitch ? handleSwitchQuestion() : setConfirmSwitch(true))}
                  disabled={!lifelines.switch_question || !backupQuestions.length || phase !== 'question'}
                  className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1 text-xs transition flex-1 ${
                    confirmSwitch
                      ? 'border-amber-400 bg-amber-500/20 text-amber-100 font-bold'
                      : lifelines.switch_question && backupQuestions.length > 0
                        ? 'border-white/18 bg-[#08101e] text-white hover:border-[#d48a4e]/60'
                        : 'border-white/5 bg-black/25 text-white/25 line-through'
                  }`}
                >
                  <Shuffle size={16} className={lifelines.switch_question ? 'text-[#d48a4e]' : ''} />
                  <span className="text-[11px]">
                    {confirmSwitch ? 'Kinnita vahetus' : lifelines.switch_question ? 'Vaheta küsimus' : 'Kasutatud'}
                  </span>
                </button>
                {confirmSwitch && (
                  <button
                    type="button"
                    onClick={() => setConfirmSwitch(false)}
                    className="text-[10px] text-white/55 hover:text-white underline text-center"
                  >
                    Tühista
                  </button>
                )}
              </div>
            </div>

            {phase === 'audience_poll' && (
              <div className="mt-3 p-3 rounded-xl bg-black/30 border border-[#d48a4e]/35 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-white/85">
                  Rahva hääl aktiivne · <strong className="text-[#d48a4e]">{audienceStats?.total || 0}</strong> häält
                </span>
                <div className="flex items-center gap-2">
                  {(audienceStats?.total || 0) === 0 && (
                    <button type="button" onClick={simulateAudienceStats} className="btn-outline text-xs !py-1 !px-3">
                      Simuleeri vastused
                    </button>
                  )}
                  <button type="button" onClick={() => update({ phase: 'question' })} className="btn-gold text-xs !py-1 !px-3">
                    Sulge hääletus
                  </button>
                </div>
              </div>
            )}

            {phase === 'phone_calling' && (
              <div className="mt-3 p-3 rounded-xl bg-black/30 border border-[#d48a4e]/35 flex items-center justify-between gap-2">
                <span className="text-xs text-white/85">
                  Kõne kestab: <strong className="text-[#d48a4e]">{phoneSeconds} s</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (phoneIntervalRef.current) clearInterval(phoneIntervalRef.current)
                    update({ phase: 'question', phoneTimer: { running: false, secondsLeft: phoneSeconds, advice: phoneTimer?.advice } })
                  }}
                  className="btn-gold text-xs !py-1 !px-3"
                >
                  Lõpeta kõne
                </button>
              </div>
            )}
          </div>

          {/* Packs */}
          <div className="rounded-2xl border border-white/10 bg-[#181513]/70 p-4">
            <h3 className="text-[11px] uppercase tracking-[0.16em] text-white/45 font-semibold mb-2.5">
              Valmiskomplektid
            </h3>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => loadPack('klassika')} className="btn-outline text-xs !py-1.5 !px-3">
                Klassika (15 astet)
              </button>
              <button type="button" onClick={() => loadPack('eesti')} className="btn-outline text-xs !py-1.5 !px-3">
                Eesti eriversioon
              </button>
              <button type="button" onClick={() => loadPack('peo')} className="btn-outline text-xs !py-1.5 !px-3">
                Pidu ja meelelahutus
              </button>
            </div>
          </div>
        </div>

        {/* Right Sidebar: Ladder + Next Contestant + Leaderboard */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-white/12 bg-[#181513]/95 p-4">
            <h3 className="text-[11px] uppercase tracking-[0.18em] text-[#d48a4e] font-bold mb-2.5 text-center">
              Võiduredel
            </h3>
            <div className="space-y-0.5">
              {[...MILJONAR_LADDER].reverse().map((step) => {
                const stepIdx = step.tier - 1
                const isActive = stepIdx === currentTierIndex && phase !== 'lobby'
                const isPast = stepIdx < currentTierIndex && phase !== 'lobby'
                const isSafe = step.isMilestone

                let cls = isSafe ? 'text-white font-semibold' : 'text-white/55'
                if (isActive) {
                  cls = 'bg-[#d48a4e] text-[#1a1302] font-black'
                } else if (isPast) {
                  cls = 'text-emerald-300 bg-emerald-500/10'
                }

                return (
                  <div key={step.tier} className={`flex items-center justify-between px-3 py-1 rounded-lg text-xs ${cls}`}>
                    <div className="flex items-center gap-2">
                      <span className="w-4 text-right font-mono opacity-80">{step.tier}</span>
                      {isSafe && <span className="text-[9px]">◆</span>}
                    </div>
                    <span className="font-mono">{step.label}</span>
                  </div>
                )
              })}
            </div>
          </div>

          {phase !== 'lobby' && (
            <div className="rounded-2xl border border-white/10 bg-[#181513]/80 p-4">
              <h3 className="text-[11px] uppercase tracking-[0.14em] text-white/45 font-semibold mb-2">
                Uus mängija kuumale toolile
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Mängija nimi..."
                  value={newPlayerName}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleStartNextContestant()}
                  className="input-field text-xs flex-1 !py-1.5"
                />
                <button type="button" onClick={handleStartNextContestant} className="btn-gold text-xs px-3.5">
                  Alusta
                </button>
              </div>
            </div>
          )}

          {sortedHistory.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-[#181513]/80 p-4">
              <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#d48a4e] font-bold mb-2.5 flex items-center gap-1.5">
                <Trophy size={13} /> Tänased tulemused
              </h3>
              <div className="divide-y divide-white/8 max-h-52 overflow-y-auto">
                {sortedHistory.map((c, i) => (
                  <div key={c.id || i} className="flex items-center justify-between text-xs py-1.5">
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-white/40 w-4">{i + 1}.</span>
                      <span className="text-white font-medium truncate">{c.name}</span>
                    </span>
                    <span className="font-mono font-bold text-[#d48a4e] shrink-0">{formatPrize(c.score)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* AI MODAL */}
      {aiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="rounded-2xl border border-[#d48a4e]/40 bg-[#0c1524] p-6 max-w-lg w-full shadow-2xl">
            <div className="flex items-center gap-2 mb-2 text-[#d48a4e]">
              <Sparkles size={19} />
              <h3 className="text-lg font-display font-bold">15-astmeline AI viktoriin</h3>
            </div>
            <p className="text-white/60 text-xs mb-4 leading-relaxed">
              Sisesta teema (nt „Eesti popmuusika“, „Filmiklassika“, „Teadus“). AI koostab kasvava raskusastmega 15 küsimust.
            </p>

            <input
              type="text"
              placeholder="Teema..."
              value={aiTopic}
              onChange={(e) => setAiTopic(e.target.value)}
              className="input-field mb-3 text-sm"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAiGenerate()
                }
              }}
            />

            <div className="flex flex-wrap items-center gap-2 mb-4">
              <button
                type="button"
                onClick={copyPromptToClipboard}
                className="btn-outline text-xs flex items-center gap-1.5 !py-1.5 !px-3"
              >
                {copiedPrompt ? (
                  <>
                    <Check size={13} className="text-emerald-400" /> Prompt kopeeritud
                  </>
                ) : (
                  <>
                    <Copy size={13} /> Kopeeri prompt
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setJsonPasteOpen(!jsonPasteOpen)}
                className="btn-outline text-xs flex items-center gap-1.5 !py-1.5 !px-3"
              >
                <Upload size={13} /> Kleebi JSON
              </button>
            </div>

            {jsonPasteOpen && (
              <div className="rounded-xl border border-white/12 bg-black/30 p-3 mb-4 space-y-2">
                <textarea
                  placeholder='[ { "tier": 1, "q": "...", "choices": ["A","B","C","D"], "correct": 0 } ]'
                  className="input-field font-mono text-xs min-h-[110px]"
                  value={jsonPasteText}
                  onChange={(e) => setJsonPasteText(e.target.value)}
                />
                {jsonPasteError && <p className="text-rose-300 text-xs">{jsonPasteError}</p>}
                <div className="flex justify-end">
                  <button type="button" onClick={handleImportJsonQuestions} className="btn-gold text-xs px-3.5">
                    Laadi mängu
                  </button>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setAiModalOpen(false)
                  setJsonPasteOpen(false)
                }}
                disabled={aiGenerating}
                className="btn-outline text-xs px-4"
              >
                Sulge
              </button>
              <button
                type="button"
                onClick={handleAiGenerate}
                disabled={aiGenerating || !aiTopic.trim()}
                className="btn-gold text-xs flex items-center gap-2 px-5"
              >
                {aiGenerating ? 'Genereerin…' : 'Genereeri 15 küsimust'}
              </button>
            </div>
          </div>
        </div>
      )}

      <MiljonarAiPreviewModal
        isOpen={previewModalOpen}
        onClose={() => setPreviewModalOpen(false)}
        onApply={handleApplyPreviewQuestions}
        generatedQuestions={previewQuestions}
        generatedBackups={previewBackups}
        topic={previewTopic}
        isAi={previewIsAi}
        onRegenerate={() => {
          setPreviewModalOpen(false)
          setAiModalOpen(true)
        }}
      />
    </div>
  )
}
