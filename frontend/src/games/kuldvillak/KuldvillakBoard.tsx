import { confettiBurst } from '@/lib/confettiBurst'
import { appConfirm } from '@/components/FeedbackProvider'
import { useEffect, useRef, useState, useMemo } from 'react'
import type { KuldvillakState } from './types'
import {
  X,
  Eye,
  EyeOff,
  Plus,
  Minus,
  Trophy,
  Sparkles,
  BookOpen,
  Brain,
  Play,
  Pause,
  RotateCcw,
  Zap,
  Check,
  Crown,
  Maximize2,
  Minimize2,
} from 'lucide-react'
import { createBgm, sounds, playFx } from '@/lib/audio'
import { getGameSettings, saveGameSettings, getFontCssFamily } from '@/lib/gameSettings'
import GameShowFrame from '@/components/GameShowFrame'
import { trackQuestionResolved } from '@/lib/stats'
import type { ConnectionStatus } from '@/hooks/useGameSession'
import GameToolbar from '@/components/GameToolbar'
import { useI18n } from '@/i18n/I18nContext'
import BuzzQrOverlay from '@/components/BuzzQrOverlay'
import SmartBuzzerPanel from '@/components/SmartBuzzerPanel'
import HostSheet from '@/components/HostSheet'
import GameAiModal from '@/components/GameAiModal'
import { generateKuldvillakAi } from '@/lib/aiGameGenerators'
import BilingualText from '@/components/BilingualText'

type Props = {
  state: KuldvillakState
  update: (partial: Partial<KuldvillakState> | ((p: KuldvillakState) => KuldvillakState)) => void
  isHost?: boolean
  sessionCode?: string
  connection?: ConnectionStatus
  onRetry?: () => void
  lastSync?: number
}

export default function KuldvillakBoard({ state, update, isHost = true, sessionCode, connection = 'offline', lastSync = 0, onRetry }: Props) {
  const {
    teams,
    disabledCards,
    currentQuestion,
    showAnswer,
    packData,
    confettiAt,
    hostPeek,
    buzzEnabled,
    showBuzzQr,
    buzz,
    finalPhase = 'none',
    finalWagers = [],
    finalCorrect = [],
    finalApplied = [],
    timer,
    dailyDoubleTile,
    dailyDoubleTeam,
    dailyDoubleStep,
    floatingScore,
  } = state
  const { t } = useI18n()
  const categories = packData?.categories || []
  const maxRows = Math.max(...categories.map((c) => c.questions.length), 0)

  const [musicOn, setMusicOn] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [aiModalOpen, setAiModalOpen] = useState(false)
  const [pulseTeam, setPulseTeam] = useState<number | null>(null)
  const [openingTile, setOpeningTile] = useState<string | null>(null)
  const [imageZoomed, setImageZoomed] = useState(false)
  const [now, setNow] = useState<number>(Date.now())
  const [wagerInput, setWagerInput] = useState<number>(100)
  const [selectedWagerTeam, setSelectedWagerTeam] = useState<number>(0)

  const bgmRef = useRef<ReturnType<typeof createBgm> | null>(null)
  const lastConfetti = useRef<number>(0)
  const lastTickSec = useRef<number | null>(null)
  const lastFinishedConfetti = useRef<boolean>(false)
  const keyActionsRef = useRef<{
    dismissQuestion: () => void
    toggleMusic: () => void
    resetGame: () => void
    resolveQuestion: (awardTo?: number, customPoints?: number) => void
    pauseTimer: () => void
    resumeTimer: () => void
    startThinkingPhase: () => void
    toggleAnswer: () => void
    clearBuzz: () => void
  }>({
    dismissQuestion: () => {},
    toggleMusic: () => {},
    resetGame: () => {},
    resolveQuestion: () => {},
    pauseTimer: () => {},
    resumeTimer: () => {},
    startThinkingPhase: () => {},
    toggleAnswer: () => {},
    clearBuzz: () => {},
  })

  const currentSettings = useMemo(() => {
    const base = getGameSettings('kuldvillak')
    return {
      ...base,
      ...(state.gameSettings || {}),
      displayFont:
        (state.displayFont as any) ||
        state.gameSettings?.displayFont ||
        base.displayFont ||
        'cinzel',
    }
  }, [state.gameSettings, state.displayFont])

  const readingSec = currentSettings.readingTimeSec ?? 5
  const thinkingSec = currentSettings.thinkingTimeSec ?? 25
  const autoStart = currentSettings.autoTimer ?? true
  const soundEnabled = currentSettings.soundEnabled ?? true
  const activeFontFamily = getFontCssFamily(currentSettings.displayFont)

  useEffect(() => {
    bgmRef.current = createBgm(() => sounds.kuldvillakBgm, 0.3)
    return () => bgmRef.current?.pause()
  }, [])

  // Reset tick tracking cleanly whenever question, phase, or endsAt changes
  useEffect(() => {
    lastTickSec.current = null
    setNow(Date.now())
  }, [currentQuestion?.col, currentQuestion?.row, timer?.phase, timer?.endsAt, timer?.running])

  // Clear lightbox zoom if question closes
  useEffect(() => {
    if (!currentQuestion?.imageUrl) setImageZoomed(false)
  }, [currentQuestion?.imageUrl])

  // Live timer tick sync
  useEffect(() => {
    if (!timer?.running) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(id)
  }, [timer?.running, timer?.endsAt])

  // Display (not host): react to confetti triggers from host
  useEffect(() => {
    if (isHost) return
    if (confettiAt && confettiAt !== lastConfetti.current) {
      lastConfetti.current = confettiAt
      confettiBurst({ particleCount: 120, spread: 70, y: 0.65 })
    }
  }, [confettiAt, isHost])

  // Calculate remaining timer seconds
  const remainingSec = useMemo(() => {
    if (!timer) return 0
    if (timer.phase === 'ended') return 0
    if (timer.running && timer.endsAt) {
      return Math.max(0, Math.ceil((timer.endsAt - now) / 1000))
    }
    return timer.remaining ?? 0
  }, [timer, now])

  // Sound effects and two-stage phase transition (Reading -> Thinking -> Ended)
  useEffect(() => {
    if (!timer?.running || remainingSec === null) return

    if (remainingSec === 0 && lastTickSec.current !== 0) {
      lastTickSec.current = 0

      // Stage 1 (Reading) expires -> Transition to Stage 2 (Thinking)
      if (timer.phase === 'reading') {
        if (soundEnabled) playFx('ding')
        if (isHost) {
          const thinkTotal = timer.thinkingTotal || thinkingSec || 25
          lastTickSec.current = null
          const endsAt = Date.now() + thinkTotal * 1000
          setNow(Date.now())
          update((prev) => ({
            ...prev,
            timer: {
              phase: 'thinking',
              readingTotal: timer.readingTotal ?? readingSec,
              thinkingTotal: thinkTotal,
              endsAt,
              remaining: thinkTotal,
              running: true,
              total: thinkTotal,
            },
          }))
        }
      } else {
        // Stage 2 (Thinking) expires -> Game buzzer and end
        if (soundEnabled) playFx('buzz')
        if (isHost) {
          update((prev) => ({
            ...prev,
            timer: prev.timer
              ? {
                  ...prev.timer,
                  phase: 'ended',
                  running: false,
                  remaining: 0,
                  endsAt: null,
                }
              : null,
          }))
        }
      }
    } else if (
      timer.phase === 'thinking' &&
      remainingSec > 0 &&
      remainingSec <= 5 &&
      remainingSec !== lastTickSec.current
    ) {
      lastTickSec.current = remainingSec
      if (soundEnabled) playFx('tick')
    }
  }, [remainingSec, timer?.running, timer?.phase, timer?.thinkingTotal, timer?.readingTotal, isHost, update, soundEnabled, thinkingSec, readingSec])

  function toggleMusic() {
    if (!bgmRef.current) return
    if (musicOn) {
      bgmRef.current.pause()
      setMusicOn(false)
    } else {
      bgmRef.current.play()
      setMusicOn(true)
    }
  }

  function createInitialTimer() {
    if (readingSec > 0) {
      return {
        phase: 'reading' as const,
        readingTotal: readingSec,
        thinkingTotal: thinkingSec,
        endsAt: autoStart ? Date.now() + readingSec * 1000 : null,
        remaining: readingSec,
        running: autoStart,
        total: readingSec,
      }
    }
    return {
      phase: 'thinking' as const,
      readingTotal: 0,
      thinkingTotal: thinkingSec,
      endsAt: autoStart ? Date.now() + thinkingSec * 1000 : null,
      remaining: thinkingSec,
      running: autoStart,
      total: thinkingSec,
    }
  }

  // Timer controls
  function toggleAutoTimer(checked: boolean) {
    if (!isHost) return
    const nextSettings = {
      ...currentSettings,
      autoTimer: checked,
    }
    saveGameSettings('kuldvillak', nextSettings)
    update({ gameSettings: nextSettings })
  }

  function startThinkingPhase() {
    if (!isHost) return
    if (soundEnabled) playFx('ding')
    const thinkTotal = timer?.thinkingTotal || thinkingSec || 25
    const endsAt = Date.now() + thinkTotal * 1000
    lastTickSec.current = null
    setNow(Date.now())
    update((prev) => ({
      ...prev,
      timer: {
        phase: 'thinking',
        readingTotal: timer?.readingTotal ?? readingSec,
        thinkingTotal: thinkTotal,
        endsAt,
        remaining: thinkTotal,
        running: true,
        total: thinkTotal,
      },
    }))
  }

  function startReadingPhase() {
    if (!isHost) return
    if (soundEnabled) playFx('click')
    const readTotal = timer?.readingTotal || readingSec || 5
    const endsAt = Date.now() + readTotal * 1000
    lastTickSec.current = null
    setNow(Date.now())
    update((prev) => ({
      ...prev,
      timer: {
        phase: 'reading',
        readingTotal: readTotal,
        thinkingTotal: timer?.thinkingTotal || thinkingSec || 25,
        endsAt,
        remaining: readTotal,
        running: true,
        total: readTotal,
      },
    }))
  }

  function pauseTimer() {
    if (!isHost || !timer) return
    playFx('click')
    const rem = timer.endsAt ? Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000)) : timer.remaining
    update({
      timer: {
        ...timer,
        endsAt: null,
        remaining: rem,
        running: false,
      },
    })
  }

  function resumeTimer() {
    if (!isHost) return
    playFx('click')
    const isEnded = !timer || timer.phase === 'ended' || (timer.remaining ?? 0) <= 0
    const nextPhase: 'reading' | 'thinking' = isEnded
      ? 'thinking'
      : timer.phase === 'reading'
      ? 'reading'
      : 'thinking'
    const defaultTotal =
      nextPhase === 'reading'
        ? timer?.readingTotal || readingSec || 5
        : timer?.thinkingTotal || thinkingSec || 25
    const rem = isEnded ? defaultTotal : timer.remaining
    const endsAt = Date.now() + rem * 1000
    lastTickSec.current = null
    setNow(Date.now())
    update({
      timer: {
        phase: nextPhase,
        readingTotal: timer?.readingTotal ?? readingSec,
        thinkingTotal: timer?.thinkingTotal || thinkingSec || 25,
        endsAt,
        remaining: rem,
        running: true,
        total: isEnded ? defaultTotal : Math.max(timer?.total || defaultTotal, rem),
      },
    })
  }

  function resetTimer(phase: 'reading' | 'thinking' = 'thinking') {
    if (!isHost) return
    playFx('click')
    const total = phase === 'reading' ? (readingSec || 5) : (thinkingSec || 25)
    lastTickSec.current = null
    update({
      timer: {
        phase,
        readingTotal: readingSec,
        thinkingTotal: thinkingSec || 25,
        endsAt: null,
        remaining: total,
        running: false,
        total,
      },
    })
  }

  function addTimerTime(deltaSec = 5) {
    if (!isHost || !timer) return
    playFx('click')
    lastTickSec.current = null
    if (timer.running && timer.endsAt) {
      const nextEndsAt = Math.max(Date.now() + 1000, timer.endsAt + deltaSec * 1000)
      const nextRem = Math.ceil((nextEndsAt - Date.now()) / 1000)
      setNow(Date.now())
      update({
        timer: {
          ...timer,
          endsAt: nextEndsAt,
          remaining: nextRem,
          total: Math.max(timer.total || 10, nextRem, (timer.total || 10) + deltaSec),
        },
      })
    } else {
      const baseRem = timer.phase === 'ended' ? 0 : (timer.remaining || 0)
      const nextRem = Math.max(0, baseRem + deltaSec)
      update({
        timer: {
          ...timer,
          phase: timer.phase === 'ended' && nextRem > 0 ? 'thinking' : timer.phase,
          remaining: nextRem,
          total: Math.max(timer.total || 10, nextRem),
        },
      })
    }
  }

  // Keep latest handlers in ref so keyboard listener never hits stale closures
  keyActionsRef.current = {
    dismissQuestion,
    toggleMusic,
    resetGame,
    resolveQuestion,
    pauseTimer,
    resumeTimer,
    startThinkingPhase,
    toggleAnswer: () => {
      playFx(showAnswer ? 'click' : 'reveal')
      update({ showAnswer: !showAnswer })
    },
    clearBuzz: () => update({ buzz: null }),
  }

  // Host Keyboard shortcuts
  useEffect(() => {
    if (!isHost) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable
      ) {
        return
      }
      if (sheetOpen || aiModalOpen) return

      if (imageZoomed) {
        if (e.key === 'Escape') {
          e.preventDefault()
          setImageZoomed(false)
        }
        return
      }

      if (e.key === 'Escape') {
        if (currentQuestion) {
          e.preventDefault()
          keyActionsRef.current.dismissQuestion()
        }
        return
      }

      const lower = e.key.toLowerCase()
      if (lower === 'm' && !e.metaKey && !e.ctrlKey) {
        keyActionsRef.current.toggleMusic()
        return
      }
      if (lower === 'r' && e.shiftKey && !e.metaKey && !e.ctrlKey && !currentQuestion && finalPhase === 'none') {
        e.preventDefault()
        keyActionsRef.current.resetGame()
        return
      }

      if (!currentQuestion || dailyDoubleStep === 'wager') return

      if (e.code === 'Space') {
        e.preventDefault()
        keyActionsRef.current.toggleAnswer()
      } else if (lower === 't' && !e.metaKey && !e.ctrlKey) {
        if (timer?.running) keyActionsRef.current.pauseTimer()
        else keyActionsRef.current.resumeTimer()
      } else if (lower === 's' && !e.metaKey && !e.ctrlKey && timer?.phase === 'reading') {
        e.preventDefault()
        keyActionsRef.current.startThinkingPhase()
      } else if (lower === 'c' && !e.metaKey && !e.ctrlKey && buzz) {
        e.preventDefault()
        keyActionsRef.current.clearBuzz()
      } else if (!dailyDoubleStep && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const num = parseInt(e.key, 10)
        if (num >= 1 && num <= teams.length) {
          e.preventDefault()
          keyActionsRef.current.resolveQuestion(num - 1)
        } else if (e.key === '0') {
          e.preventDefault()
          keyActionsRef.current.resolveQuestion()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isHost, currentQuestion, timer?.running, timer?.phase, teams.length, imageZoomed, dailyDoubleStep, sheetOpen, aiModalOpen, finalPhase, buzz])

  function openCard(col: number, row: number) {
    if (!isHost) return
    const cardId = `${col}-${row}`
    if (disabledCards.includes(cardId)) {
      void appConfirm({
        title: 'Taasta kaart',
        message: 'Kas soovid selle kaardi tagasi lauale panna?',
        confirmLabel: 'Taasta kaart',
        cancelLabel: 'Loobu',
      }).then((ok) => {
        if (!ok) return
        update((prev) => ({
          ...prev,
          disabledCards: prev.disabledCards.filter((id) => id !== cardId),
        }))
      })
      return
    }

    // Immediate tactile feedback
    setOpeningTile(cardId)
    setTimeout(() => setOpeningTile(null), 300)

    const cat = categories[col]
    const q = cat.questions[row]
    const isDaily = dailyDoubleTile === cardId || q.isDailyDouble

    playFx(isDaily ? 'jingle' : 'reveal', { prefer: 'kuldvillak_open' })

    const initialTimer = isDaily ? null : createInitialTimer()
    lastTickSec.current = null
    setNow(Date.now())

    update({
      currentQuestion: {
        col,
        row,
        category: cat.name,
        category_tr: cat.name_tr,
        q: q.q,
        q_tr: q.q_tr,
        a: q.a,
        a_tr: q.a_tr,
        points: q.points,
        hostNote: q.hostNote,
        imageUrl: q.imageUrl,
        isDailyDouble: isDaily,
      },
      showAnswer: false,
      buzz: null,
      timer: initialTimer,
      dailyDoubleStep: isDaily ? 'wager' : null,
      dailyDoubleWager: null,
      dailyDoubleTeam: isDaily ? 0 : null,
    })

    if (isDaily) {
      const maxFirst = Math.max(teams[0]?.score || 0, 500)
      setWagerInput(Math.max(100, Math.min(500, maxFirst)))
      setSelectedWagerTeam(0)
    }
  }

  /** Close modal only — card stays on the board (can reopen). */
  function dismissQuestion() {
    if (!currentQuestion) return
    playFx('click')
    update({
      currentQuestion: null,
      showAnswer: false,
      dailyDoubleStep: null,
      dailyDoubleWager: null,
      dailyDoubleTeam: null,
      timer: null,
      buzz: null,
    })
  }

  /**
   * Finish this card: remove from board.
   * awardTo = team index → points + confetti; undefined → "nobody knows".
   */
  function resolveQuestion(awardTo?: number, customPoints?: number) {
    if (!currentQuestion) return
    trackQuestionResolved()
    const cardId = `${currentQuestion.col}-${currentQuestion.row}`
    const pointsToAward = customPoints !== undefined ? customPoints : currentQuestion.points

    const floatId = Date.now()
    if (awardTo !== undefined) {
      playFx(pointsToAward >= 0 ? 'correct' : 'wrong', {
        prefer: pointsToAward >= 0 ? 'kuldvillak_correct' : 'kuldvillak_wrong',
      })
      setPulseTeam(awardTo)
      window.setTimeout(() => setPulseTeam(null), 700)
    } else {
      playFx('wrong', { prefer: 'kuldvillak_wrong' })
    }

    update((prev) => {
      const next: KuldvillakState = { ...prev }
      if (!prev.disabledCards.includes(cardId)) {
        next.disabledCards = [...prev.disabledCards, cardId]
      }
      if (awardTo !== undefined) {
        next.teams = prev.teams.map((t, i) =>
          i === awardTo ? { ...t, score: Math.max(0, t.score + pointsToAward) } : t
        )
        if (pointsToAward > 0) next.confettiAt = floatId
        next.floatingScore = {
          teamIdx: awardTo,
          delta: pointsToAward,
          id: floatId,
        }
      }
      next.currentQuestion = null
      next.showAnswer = false
      next.dailyDoubleStep = null
      next.dailyDoubleWager = null
      next.dailyDoubleTeam = null
      next.timer = null
      next.buzz = null
      return next
    })

    // Clear this floating score after 2 seconds (never clear a newer one)
    setTimeout(() => {
      update((prev) => (prev.floatingScore?.id === floatId ? { ...prev, floatingScore: null } : prev))
    }, 2000)
  }

  function adjustScore(teamIdx: number, delta: number) {
    if (!isHost) return
    const floatId = Date.now()
    playFx(delta > 0 ? 'correct' : 'wrong')
    update((prev) => ({
      ...prev,
      teams: prev.teams.map((t, i) =>
        i === teamIdx ? { ...t, score: Math.max(0, t.score + delta) } : t
      ),
      floatingScore: {
        teamIdx,
        delta,
        id: floatId,
      },
    }))
    setTimeout(() => {
      update((prev) => (prev.floatingScore?.id === floatId ? { ...prev, floatingScore: null } : prev))
    }, 1800)
  }

  function renameTeam(idx: number, name: string) {
    if (!isHost) return
    update((prev) => ({
      ...prev,
      teams: prev.teams.map((t, i) => (i === idx ? { ...t, name } : t)),
    }))
  }

  function scoreFinalTeam(teamIdx: number, outcome: 'correct' | 'wrong') {
    if (!isHost) return
    const w = Math.max(0, finalWagers[teamIdx] ?? 0)
    const currentChoice = finalCorrect[teamIdx]
    const nextChoice: boolean | null =
      (outcome === 'correct' && currentChoice === true) ||
      (outcome === 'wrong' && currentChoice === false)
        ? null
        : outcome === 'correct'

    if (nextChoice === true) playFx('correct')
    else if (nextChoice === false) playFx('wrong')
    else playFx('click')

    update((prev) => {
      const prevApplied = prev.finalApplied?.[teamIdx] ?? 0
      const baseScore = (prev.teams[teamIdx]?.score ?? 0) - prevApplied
      const desiredDelta = nextChoice === true ? w : nextChoice === false ? -w : 0
      const nextScore = Math.max(0, baseScore + desiredDelta)
      const actualDelta = nextScore - baseScore

      const nextCorrect = prev.teams.map((_, j) => (j === teamIdx ? nextChoice : (prev.finalCorrect?.[j] ?? null)))
      const nextApplied = prev.teams.map((_, j) => (j === teamIdx ? actualDelta : (prev.finalApplied?.[j] ?? 0)))

      return {
        ...prev,
        teams: prev.teams.map((x, j) => (j === teamIdx ? { ...x, score: nextScore } : x)),
        finalCorrect: nextCorrect,
        finalApplied: nextApplied,
        confettiAt: nextChoice === true ? Date.now() : prev.confettiAt,
      }
    })
  }

  async function resetGame() {
    if (!isHost) return
    const ok = await appConfirm({
      title: 'Taasta algseis',
      message: 'Skoorid, finaali tulemused ja avatud kaardid nullitakse.',
      confirmLabel: 'Nulli mäng',
      cancelLabel: 'Loobu',
      danger: true,
    })
    if (!ok) return
    playFx('click')
    lastFinishedConfetti.current = false
    lastTickSec.current = null
    update((prev) => ({
      ...prev,
      disabledCards: [],
      currentQuestion: null,
      showAnswer: false,
      teams: prev.teams.map((t) => ({ ...t, score: 0 })),
      finalPhase: 'none',
      finalWagers: [],
      finalCorrect: [],
      finalApplied: [],
      dailyDoubleStep: null,
      dailyDoubleWager: null,
      dailyDoubleTeam: null,
      timer: null,
      buzz: null,
      floatingScore: null,
      confettiAt: undefined,
    }))
  }

  const teamCols =
    teams.length <= 2
      ? 'grid-cols-2 max-w-xl mx-auto'
      : teams.length === 3
        ? 'grid-cols-3 max-w-3xl mx-auto'
        : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 max-w-5xl mx-auto'

  const showPeek = isHost && hostPeek
  const totalCards = categories.reduce((n, c) => n + c.questions.length, 0)
  const playedCards = disabledCards.length
  const fj = packData?.finalJeopardy
  const boardClear = totalCards > 0 && playedCards >= totalCards && !currentQuestion
  const finished = boardClear && (!fj || finalPhase === 'done')
  const showFinalPrompt = boardClear && fj && finalPhase === 'none' && isHost

  const topScore = teams.length > 0 ? Math.max(...teams.map((tm) => tm.score)) : 0
  const winners = teams.filter((tm) => tm.score === topScore)
  const isTie = winners.length > 1

  useEffect(() => {
    if (finished && !lastFinishedConfetti.current) {
      lastFinishedConfetti.current = true
      confettiBurst({ particleCount: 150, spread: 80, y: 0.6 })
    } else if (!finished) {
      lastFinishedConfetti.current = false
    }
  }, [finished])

  return (
    <GameShowFrame display={!isHost} title={t('game_kuldvillak').toUpperCase()} hasSessionBg={!!(state as any).bgMedia?.dataUrl}>
    <div
      className="w-full max-w-6xl mx-auto px-2 py-2"
      data-display-font={currentSettings.displayFont}
      style={{
        '--font-display': activeFontFamily,
        '--display-font-family': activeFontFamily,
      } as React.CSSProperties}
    >
      {isHost && (
        <GameToolbar
          onReset={resetGame}
          gameActions={
            <>
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className="btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1.5 hover:text-gold"
                title="Ava küsimuste ja vastuste spikker"
              >
                <BookOpen size={14} className="text-gold" />
                <span>{t('hostSheet')}</span>
              </button>

              <button
                type="button"
                onClick={() => update({ hostPeek: !hostPeek })}
                className={`btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1.5 transition ${
                  hostPeek ? 'bg-gold text-bg border-gold font-bold shadow-md' : 'text-white/80 hover:text-white'
                }`}
                title="Kuva õiged vastused otse mängulaual"
              >
                {hostPeek ? <EyeOff size={14} /> : <Eye size={14} />}
                <span>{hostPeek ? t('toolbarHideAnswers') : t('toolbarShowAnswers')}</span>
              </button>

              <button
                type="button"
                onClick={() => setAiModalOpen(true)}
                className="btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1.5 border-gold text-gold bg-gold/10 hover:bg-gold hover:text-black font-semibold transition"
                title="Loo või täienda küsimusi tehisintellektiga"
              >
                <Sparkles size={13} />
                <span>Loo AI-ga</span>
              </button>

              {packData?.finalJeopardy && finalPhase === 'none' && (
                <button
                  type="button"
                  className="btn-outline text-xs !py-1.5 !px-3 border-gold text-gold hover:bg-gold hover:text-bg font-bold"
                  onClick={() =>
                    update({
                      finalPhase: 'wager',
                      finalWagers: teams.map(() => 0),
                      finalCorrect: teams.map(() => null),
                      finalApplied: teams.map(() => 0),
                      currentQuestion: null,
                      showAnswer: false,
                    })
                  }
                >
                  🏆 {t('finalJeopardy')}
                </button>
              )}
            </>
          }
          teamsControl={{
            teams,
            onAddTeam: () =>
              update((prev) => ({
                ...prev,
                teams: [...prev.teams, { name: `Meeskond ${prev.teams.length + 1}`, score: 0 }],
              })),
            onRemoveTeam: () =>
              update((prev) => ({
                ...prev,
                teams: prev.teams.length > 1 ? prev.teams.slice(0, -1) : prev.teams,
              })),
            onAdjustScore: (idx, delta) => adjustScore(idx, delta),
            onRenameTeam: (idx, name) => renameTeam(idx, name),
          }}
          buzzerControl={{
            sessionCode,
            buzzEnabled,
            onToggleBuzz: () => update({ buzzEnabled: !buzzEnabled, buzz: null }),
            showBuzzQr,
            onToggleBuzzQr: () => update({ showBuzzQr: !showBuzzQr }),
            connection,
            lastSync,
            onRetry,
            buzz,
            onClearBuzz: () => update({ buzz: null }),
            customBuzzerContent: <SmartBuzzerPanel state={state} update={update} />,
          }}
          audioControl={{
            musicOn,
            onToggleMusic: toggleMusic,
            musicLabel: t('toolbarMusic'),
          }}
        />
      )}

      {showBuzzQr && sessionCode && buzzEnabled && (
        <BuzzQrOverlay code={sessionCode} compact />
      )}

      <div id="game-scale-root">
        <div className="flex flex-col items-center justify-center mb-5">
          <h1 className="font-display text-center text-3xl md:text-5xl font-black kuldvillak-gold-text tracking-[0.12em]">
            KULDVILLAK
          </h1>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 mt-1.5 text-xs text-white/50">
            <span className="tabular-nums">{playedCards} / {totalCards} küsimust mängitud</span>
            {isHost && (
              <label className="flex items-center gap-1.5 cursor-pointer text-white/65 hover:text-white transition">
                <input
                  type="checkbox"
                  checked={autoStart}
                  onChange={(e) => toggleAutoTimer(e.target.checked)}
                  className="rounded border-white/30 accent-gold focus:ring-gold cursor-pointer"
                />
                <span>
                  Automaattaimer ({readingSec > 0 ? `${readingSec}s + ` : ''}{thinkingSec}s)
                </span>
              </label>
            )}
          </div>
        </div>

        {/* Board Grid */}
        <div
          className="grid gap-2.5 md:gap-3 mb-8"
          style={{ gridTemplateColumns: `repeat(${Math.max(categories.length, 1)}, minmax(0, 1fr))` }}
        >
          {categories.map((cat, col) => (
            <div
              key={col}
              className="relative overflow-hidden bg-[#102344] border border-gold/50 rounded-xl py-3 px-2 text-center font-display text-gold text-xs sm:text-sm md:text-base font-bold min-h-[58px] flex items-center justify-center leading-tight"
            >
              <BilingualText text={cat.name} translation={cat.name_tr} layout="board" primaryClassName="text-gold" />
            </div>
          ))}

          {Array.from({ length: maxRows }).map((_, row) =>
            categories.map((cat, col) => {
              const q = cat.questions[row]
              if (!q) return <div key={`${col}-${row}`} />
              const cardId = `${col}-${row}`
              const disabled = disabledCards.includes(cardId)
              const isOpening = openingTile === cardId
              const isDaily = dailyDoubleTile === cardId || q.isDailyDouble

              return (
                <button
                  key={cardId}
                  type="button"
                  disabled={!isHost}
                  onClick={() => openCard(col, row)}
                  title={
                    !isHost
                      ? undefined
                      : disabled
                      ? 'Klõpsa, et kaart lauale tagasi panna'
                      : `${cat.name} · ${q.points} p`
                  }
                  className={`
                    kuldvillak-tile group min-h-[76px] sm:min-h-[88px] md:min-h-[104px] rounded-xl font-display font-black
                    border relative overflow-hidden flex items-center justify-center transition
                    ${
                      disabled
                        ? `bg-[#121110]/90 border-white/[0.06] ${isHost ? 'cursor-pointer hover:border-white/25' : 'cursor-default'} opacity-45`
                        : `bg-[#0f2445] border-gold/45 text-gold hover:bg-[#142f59] hover:border-gold cursor-pointer ${
                            isOpening ? 'kuldvillak-tile-opening ring-2 ring-gold' : ''
                          }`
                    }
                  `}
                >
                  {/* Subtle Daily Double indicator for host peek */}
                  {showPeek && isDaily && !disabled && (
                    <span className="absolute top-1.5 right-2 text-[9px] font-sans font-bold text-amber-300 tracking-wider">
                      2X
                    </span>
                  )}

                  {disabled && isHost && !showPeek && (
                    <span className="text-[10px] font-sans uppercase tracking-wider text-white/0 group-hover:text-white/60 transition">
                      Tagasi
                    </span>
                  )}

                  <span
                    className={`kuldvillak-gold-text text-2xl sm:text-3xl md:text-4xl font-black tabular-nums ${
                      disabled && !showPeek ? 'hidden' : ''
                    }`}
                  >
                    {disabled && !showPeek ? '' : q.points}
                  </span>

                  {showPeek && (
                    <span className="absolute inset-x-1 bottom-1 text-[0.55rem] md:text-[0.65rem] leading-tight text-accent-green font-sans font-semibold opacity-95 line-clamp-2 px-1">
                      <BilingualText text={q.a} translation={q.a_tr} layout="inline" />
                    </span>
                  )}
                </button>
              )
            })
          )}
        </div>

        {/* Podium Scoreboard */}
        <div className={`grid ${teamCols} gap-3.5 mb-4 justify-items-stretch`}>
          {teams.map((team, i) => {
            const isLeading = topScore > 0 && team.score === topScore
            const isFloating = floatingScore && floatingScore.teamIdx === i

            return (
              <div
                key={i}
                className={`relative card-panel p-4 flex flex-col items-center gap-1 border transition-colors duration-200 bg-[#1a1816] ${
                  isLeading ? 'border-gold/70' : 'border-white/[0.08]'
                }`}
              >
                {/* Floating score notification */}
                {isFloating && (
                  <div
                    key={floatingScore.id}
                    className={`floating-score-badge absolute -top-9 z-30 font-display font-black text-3xl md:text-4xl tabular-nums ${
                      floatingScore.delta >= 0 ? 'text-gold' : 'text-rose-400'
                    }`}
                  >
                    {floatingScore.delta > 0 ? `+${floatingScore.delta}` : floatingScore.delta}
                  </div>
                )}

                {/* Calm leader indicator */}
                {isLeading && (
                  <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.18em] text-gold mb-0.5">
                    <Crown size={11} />
                    <span>{isTie ? 'Viik' : 'Liider'}</span>
                  </div>
                )}

                {isHost ? (
                  <input
                    className="bg-transparent text-center font-display text-gold text-lg font-bold border-b border-transparent focus:outline-none focus:border-gold/60 hover:border-white/20 w-full max-w-[180px] transition"
                    value={team.name}
                    onChange={(e) => renameTeam(i, e.target.value)}
                    aria-label={`Meeskonna ${i + 1} nimi`}
                  />
                ) : (
                  <div className="font-display text-gold text-lg font-bold">{team.name}</div>
                )}

                <div
                  className={`text-4xl md:text-5xl font-display font-black text-white tabular-nums ${
                    pulseTeam === i ? 'score-pulse' : ''
                  }`}
                >
                  {team.score}
                </div>

                {isHost && (
                  <div className="flex gap-2 mt-1">
                    <button
                      type="button"
                      onClick={() => adjustScore(i, -100)}
                      className="p-1.5 rounded-full border border-white/25 hover:border-accent-red hover:text-accent-red transition active:scale-90"
                      title="-100"
                    >
                      <Minus size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustScore(i, 100)}
                      className="p-1.5 rounded-full border border-white/25 hover:border-accent-green hover:text-accent-green transition active:scale-90"
                      title="+100"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {showFinalPrompt && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-black/75 backdrop-blur-md">
          <div className="card-panel max-w-md w-full p-8 text-center border-white/15 bg-[#1a1816]">
            <p className="font-display text-2xl text-gold mb-3">{t('boardClear')}</p>
            <p className="text-white/60 text-sm mb-6">{t('finalPrompt')}</p>
            <div className="flex flex-wrap gap-3 justify-center">
              <button
                type="button"
                className="btn-gold"
                onClick={() =>
                  update({
                    finalPhase: 'wager',
                    finalWagers: teams.map(() => 0),
                    finalCorrect: teams.map(() => null),
                    finalApplied: teams.map(() => 0),
                  })
                }
              >
                {t('finalJeopardy')}
              </button>
              <button type="button" className="btn-outline" onClick={() => update({ finalPhase: 'done' })}>
                {t('skipFinal')}
              </button>
            </div>
          </div>
        </div>
      )}

      {finalPhase === 'wager' && fj && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="card-panel max-w-lg w-full p-6 border-gold/50" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-display text-2xl text-gold text-center mb-2">{t('finalJeopardy')}</h2>
            <p className="text-white/50 text-sm text-center mb-6">{t('finalWagerHint')}</p>
            {isHost ? (
              <div className="space-y-3 mb-6">
                {teams.map((tm, i) => (
                  <div key={i} className="flex items-center gap-3 justify-between">
                    <span className="text-gold font-bold">{tm.name}</span>
                    <span className="text-white/40 text-xs">max {tm.score}</span>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(tm.score, 0)}
                      className="input-field w-28 text-center"
                      value={finalWagers[i] ?? 0}
                      onChange={(e) => {
                        const v = Math.max(0, Math.min(tm.score, Number(e.target.value) || 0))
                        const next = teams.map((_, j) => (j === i ? v : finalWagers[j] ?? 0))
                        update({ finalWagers: next })
                      }}
                    />
                  </div>
                ))}
                <button
                  type="button"
                  className="btn-gold w-full mt-4"
                  onClick={() => update({ finalPhase: 'question', showAnswer: false })}
                >
                  {t('finalShowQ')}
                </button>
              </div>
            ) : (
              <p className="text-center text-white/70 text-lg py-8">{t('finalWagerWait')}</p>
            )}
          </div>
        </div>
      )}

      {(finalPhase === 'question' || finalPhase === 'reveal') && fj && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="card-panel max-w-2xl w-full p-8 border-2 border-gold/60">
            <div className="text-gold text-xs uppercase tracking-[0.3em] font-bold mb-3 text-center">
              {t('finalJeopardy')}
            </div>
            <div className="mb-6 text-center">
              <BilingualText
                text={fj.q}
                translation={fj.q_tr}
                layout="block"
                primaryClassName="text-xl md:text-3xl text-white font-semibold leading-relaxed"
                translationClassName="text-base md:text-xl text-gold/90 font-medium"
              />
            </div>
            {isHost && fj.hostNote && (
              <div className="mb-4 text-sm text-amber-200/90 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3">
                <span className="font-bold text-xs text-amber-400/80 uppercase">Host · </span>
                {fj.hostNote}
              </div>
            )}
            {isHost && finalPhase === 'question' && (
              <button type="button" className="btn-outline mx-auto block mb-4" onClick={() => update({ finalPhase: 'reveal' })}>
                {t('showAnswer')}
              </button>
            )}
            {isHost && finalPhase === 'reveal' && (
              <div className="bg-accent-green/15 border border-accent-green/40 rounded-xl px-4 py-3 mb-6">
                <BilingualText
                  text={fj.a}
                  translation={fj.a_tr}
                  layout="answer"
                  primaryClassName="text-lg text-accent-green font-bold text-center"
                />
              </div>
            )}
            {isHost && finalPhase === 'reveal' && (
              <div className="space-y-2.5">
                {teams.map((tm, i) => {
                  const choice = finalCorrect[i] ?? null
                  return (
                    <div key={i} className="flex flex-wrap items-center justify-between gap-2 border border-white/10 bg-black/20 rounded-xl px-3.5 py-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-gold font-bold truncate">{tm.name}</span>
                        <span className="text-white/50 text-xs tabular-nums">panus {finalWagers[i] ?? 0}</span>
                        <span className="text-white/80 text-xs tabular-nums font-semibold">= {tm.score} p</span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => scoreFinalTeam(i, 'correct')}
                          className={`text-xs !py-1.5 px-3 rounded-lg border font-bold transition ${
                            choice === true
                              ? 'bg-emerald-500 text-black border-emerald-400'
                              : 'btn-outline border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15'
                          }`}
                          title="Õige (+panus) — klõpsa uuesti tühistamiseks"
                        >
                          ✓ +
                        </button>
                        <button
                          type="button"
                          onClick={() => scoreFinalTeam(i, 'wrong')}
                          className={`text-xs !py-1.5 px-3 rounded-lg border font-bold transition ${
                            choice === false
                              ? 'bg-rose-500 text-white border-rose-400'
                              : 'btn-outline border-accent-red/50 text-accent-red hover:bg-rose-500/15'
                          }`}
                          title="Vale (−panus) — klõpsa uuesti tühistamiseks"
                        >
                          ✗ −
                        </button>
                      </div>
                    </div>
                  )
                })}
                <button type="button" className="btn-gold w-full mt-3" onClick={() => update({ finalPhase: 'done' })}>
                  {t('finalFinish')}
                </button>
              </div>
            )}
            {!isHost && finalPhase === 'question' && (
              <p className="text-center text-white/50">{t('finalThink')}</p>
            )}
            {!isHost && finalPhase === 'reveal' && (
              <div className="bg-accent-green/15 border border-accent-green/40 rounded-xl px-4 py-3">
                <BilingualText
                  text={fj.a}
                  translation={fj.a_tr}
                  layout="answer"
                  primaryClassName="text-lg text-accent-green font-bold text-center"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {finished && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/90 backdrop-blur-xl">
          <div className="winner-stage text-center max-w-2xl w-full relative z-10 p-10 md:p-12 rounded-3xl bg-[#1a1816] border border-gold/40 shadow-2xl">
            <div className="text-gold/75 text-xs uppercase tracking-[0.35em] font-bold mb-5">
              {t('gameOver')}
            </div>
            <div className="w-16 h-16 mx-auto mb-6 rounded-2xl bg-gold/10 border border-gold/30 flex items-center justify-center text-gold">
              <Trophy size={34} />
            </div>
            {isTie && (
              <div className="text-sm uppercase tracking-[0.25em] text-white/60 mb-2">
                Viik
              </div>
            )}
            <h2 className="font-display text-4xl sm:text-6xl font-black text-white mb-4 leading-tight">
              {winners.length > 0 ? winners.map((w) => w.name).join(' · ') : t('winner')}
            </h2>
            <p className="text-gold/80 text-lg md:text-xl mb-10 font-bold uppercase tracking-widest">
              {t('winningScore')}{' '}
              <strong className="text-gold text-2xl md:text-3xl tabular-nums">{topScore}</strong>{' '}
              {t('points')}
            </p>
            {isHost && (
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <button type="button" onClick={resetGame} className="btn-gold text-base px-8 py-3 rounded-xl">
                  {t('playAgain')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {currentQuestion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/90 backdrop-blur-lg overflow-y-auto"
          onClick={() => isHost && dismissQuestion()}
          role="presentation"
        >
          {/* Studio atmosphere lighting */}
          <div className="kuldvillak-spotlight" />
          <div className="kuldvillak-beam" />

          {/* DAILY DOUBLE WAGER PHASE */}
          {dailyDoubleStep === 'wager' ? (
            <div
              className="daily-double-banner card-panel max-w-xl w-full p-6 sm:p-10 relative border-2 border-gold shadow-[0_0_50px_rgba(223,179,66,0.4)] bg-gradient-to-b from-[#13274c] via-[#0b172d] to-[#050b16] rounded-3xl text-center"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
            >
              <button
                type="button"
                onClick={() => dismissQuestion()}
                className="absolute top-4 right-4 text-white/50 hover:text-white transition"
              >
                <X size={24} />
              </button>

              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-gold/15 border border-gold/40 text-gold text-xs font-bold uppercase tracking-widest mb-3">
                <Sparkles size={14} className="text-gold" />
                <span>Eriline küsimus</span>
              </div>

              <h2 className="font-display text-3xl sm:text-5xl font-black kuldvillak-gold-text mb-3 tracking-wide drop-shadow-[0_0_25px_rgba(223,179,66,0.6)]">
                KULDVILLAKU DUUBEL!
              </h2>

              <p className="text-white/80 text-sm sm:text-base max-w-md mx-auto mb-6">
                Ainult valitud meeskond saab vastata! Vali tiim ja määra panus enne küsimuse avanemist.
              </p>

              {isHost ? (
                <div className="space-y-5 text-left">
                  <div>
                    <label className="block text-xs uppercase tracking-wider text-gold font-bold mb-2">
                      1. Vali panustav meeskond:
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {teams.map((tm, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setSelectedWagerTeam(idx)
                            const maxW = Math.max(tm.score, 500)
                            setWagerInput((prev) => Math.min(prev, maxW))
                          }}
                          className={`p-2.5 rounded-xl border text-sm font-bold text-center transition ${
                            selectedWagerTeam === idx
                              ? 'bg-gold text-black border-gold shadow-md font-black'
                              : 'bg-white/5 border-white/15 text-white hover:bg-white/10'
                          }`}
                        >
                          <div>{tm.name}</div>
                          <div className="text-xs opacity-75">{tm.score} p</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-xs uppercase tracking-wider text-gold font-bold">
                        2. Määra panus (punktid):
                      </label>
                      <span className="text-xs text-white/50">
                        Max: {Math.max(teams[selectedWagerTeam]?.score || 0, 500)} p
                      </span>
                    </div>

                    <div className="flex gap-2 mb-3">
                      <input
                        type="number"
                        min={100}
                        max={Math.max(teams[selectedWagerTeam]?.score || 0, 500)}
                        step={50}
                        value={wagerInput}
                        onChange={(e) => setWagerInput(Number(e.target.value) || 0)}
                        className="input-field text-xl font-bold font-display text-center text-gold w-full"
                      />
                    </div>

                    {/* Quick wager buttons */}
                    <div className="flex flex-wrap gap-2">
                      {[100, 200, 300, 500].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setWagerInput(preset)}
                          className="btn-outline text-xs !py-1 !px-2.5"
                        >
                          {preset}p
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setWagerInput(Math.max(teams[selectedWagerTeam]?.score || 0, 500))}
                        className="btn-outline text-xs !py-1 !px-2.5 text-gold border-gold font-bold"
                      >
                        Kõik mängu ({Math.max(teams[selectedWagerTeam]?.score || 0, 500)}p)
                      </button>
                    </div>
                  </div>

                  <div className="pt-3">
                    {(() => {
                      const maxW = Math.max(teams[selectedWagerTeam]?.score || 0, 500)
                      const clampedWager = Math.max(100, Math.min(maxW, wagerInput || 100))
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            playFx('reveal')
                            lastTickSec.current = null
                            setNow(Date.now())
                            update((prev) => ({
                              ...prev,
                              dailyDoubleStep: null,
                              dailyDoubleWager: clampedWager,
                              dailyDoubleTeam: selectedWagerTeam,
                              currentQuestion: prev.currentQuestion
                                ? { ...prev.currentQuestion, points: clampedWager }
                                : null,
                              timer: createInitialTimer(),
                            }))
                          }}
                          className="btn-gold w-full text-base sm:text-lg font-black py-3 rounded-xl flex items-center justify-center gap-2"
                        >
                          <Sparkles size={18} />
                          <span>Kinnita panus ja ava küsimus ({clampedWager}p)</span>
                        </button>
                      )
                    })()}
                  </div>
                </div>
              ) : (
                <div className="py-8">
                  <div className="text-gold text-2xl font-bold font-display mb-2">
                    Mängijad teevad panust...
                  </div>
                  <p className="text-white/60 text-sm">
                    Küsimus avaneb peagi suurel ekraanil!
                  </p>
                </div>
              )}
            </div>
          ) : (
            /* STANDARD QUESTION MODAL */
            <div
              className="kuldvillak-card-modal card-panel max-w-3xl w-full p-5 sm:p-8 md:p-10 relative border border-gold/45 bg-[#181513] rounded-2xl shadow-2xl"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
            >
              {/* Close Button */}
              <button
                type="button"
                onClick={() => dismissQuestion()}
                className="absolute top-4 right-4 text-white/40 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition z-20"
                title="Sulge küsimus (Esc)"
                aria-label="Sulge küsimus"
              >
                <X size={22} />
              </button>

              {/* Header Bar: Category & Points */}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5 pb-3 pr-8 border-b border-white/10">
                <div className="text-gold text-xs sm:text-sm font-bold uppercase tracking-[0.18em]">
                  <BilingualText
                    text={currentQuestion.category}
                    translation={currentQuestion.category_tr}
                    layout="inline"
                  />
                </div>

                <div className="font-display text-2xl sm:text-3xl kuldvillak-gold-text font-black tracking-wide flex items-center gap-2 tabular-nums">
                  {currentQuestion.isDailyDouble && (
                    <span className="text-amber-300 text-xs font-sans font-bold uppercase tracking-wider">
                      Duubel ·
                    </span>
                  )}
                  <span>{currentQuestion.points} P</span>
                </div>
              </div>

              {/* Synchronized Two-Stage Question Timer (Reading -> Thinking) */}
              {timer && (
                <div className="mb-5 bg-black/40 border border-white/10 rounded-xl p-3 sm:p-4 space-y-3">
                  {/* Stage 1: Reading Time Bar */}
                  {(timer.readingTotal ?? readingSec) > 0 && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5 text-xs">
                        <div className="flex items-center gap-2">
                          <BookOpen
                            size={14}
                            className={timer.phase === 'reading' ? 'text-amber-400' : 'text-emerald-400'}
                          />
                          <span
                            className={`font-bold uppercase tracking-wider text-[11px] sm:text-xs ${
                              timer.phase === 'reading' ? 'text-amber-300' : 'text-emerald-400'
                            }`}
                          >
                            1. Lugemine
                          </span>
                          <span className="font-mono text-sm sm:text-base font-bold text-amber-300 tabular-nums">
                            {timer.phase === 'reading' ? `${remainingSec}s` : '✓'}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-white/45 hidden sm:inline">
                            {timer.phase === 'reading'
                              ? timer.running
                                ? 'Mängujuht loeb küsimuse ette'
                                : 'Pausil'
                              : 'Läbitud'}
                          </span>
                          {isHost && timer.phase === 'reading' && (
                            <button
                              type="button"
                              onClick={startThinkingPhase}
                              className="px-2.5 py-0.5 rounded-lg bg-gold/15 hover:bg-gold/25 text-gold text-[11px] font-bold border border-gold/35 flex items-center gap-1 transition"
                              title="Lõpeta lugemine ja alusta mõtlemist kohe (Klahv S)"
                            >
                              <Brain size={12} />
                              <span>Alusta mõtlemist [S]</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Bar 1 */}
                      <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-400 rounded-full transition-all duration-200"
                          style={{
                            width:
                              timer.phase === 'reading'
                                ? `${Math.min(100, (remainingSec / (timer.readingTotal || readingSec || 5)) * 100)}%`
                                : '100%',
                            opacity: timer.phase === 'reading' ? 1 : 0.35,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Stage 2: Thinking Time Bar */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5 text-xs">
                      <div className="flex items-center gap-2">
                        <Brain
                          size={14}
                          className={
                            timer.phase === 'thinking' && remainingSec <= 5 && timer.running
                              ? 'text-red-400'
                              : timer.phase === 'thinking'
                              ? 'text-gold'
                              : 'text-white/40'
                          }
                        />
                        <span
                          className={`font-bold uppercase tracking-wider text-[11px] sm:text-xs ${
                            timer.phase === 'thinking' ? 'text-gold' : 'text-white/50'
                          }`}
                        >
                          Mõtlemisaeg
                        </span>
                        <span
                          className={`font-mono text-base sm:text-lg font-black tabular-nums ${
                            timer.phase === 'thinking'
                              ? remainingSec <= 5
                                ? 'text-red-400 kuldvillak-timer-urgent'
                                : remainingSec <= 10
                                ? 'text-amber-300'
                                : 'text-white'
                              : timer.phase === 'ended' || remainingSec === 0
                              ? 'text-red-400 font-bold'
                              : 'text-white/40'
                          }`}
                        >
                          {timer.phase === 'reading'
                            ? `${timer.thinkingTotal || thinkingSec}s (ootel)`
                            : timer.phase === 'ended' || remainingSec === 0
                            ? 'Aeg läbi!'
                            : `${remainingSec}s`}
                        </span>
                      </div>

                      {isHost && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => (timer.running ? pauseTimer() : resumeTimer())}
                            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1 transition"
                            title="Paus / Jätka (Klahv T)"
                          >
                            {timer.running ? <Pause size={12} /> : <Play size={12} />}
                            <span>{timer.running ? 'Paus' : 'Jätka'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => addTimerTime(5)}
                            className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition"
                            title="+5 sekundit"
                          >
                            +5s
                          </button>
                          <button
                            type="button"
                            onClick={() => resetTimer('thinking')}
                            className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 hover:text-white transition"
                            title={`Lähtesta mõtlemisaeg (${thinkingSec}s)`}
                          >
                            <RotateCcw size={12} />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Bar 2 */}
                    <div className="w-full h-3 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          timer.phase === 'thinking'
                            ? remainingSec <= 5
                              ? 'bg-gradient-to-r from-rose-500 to-red-600 kuldvillak-timer-urgent shadow-[0_0_15px_rgba(239,68,68,0.8)]'
                              : remainingSec <= 10
                              ? 'bg-gradient-to-r from-amber-400 to-orange-500 shadow-[0_0_12px_rgba(251,191,36,0.6)]'
                              : 'bg-gradient-to-r from-gold via-amber-400 to-emerald-400 shadow-[0_0_12px_rgba(212,138,78,0.45)]'
                            : timer.phase === 'ended'
                            ? 'bg-red-500/40'
                            : 'bg-white/10'
                        }`}
                        style={{
                          width:
                            timer.phase === 'thinking'
                              ? `${Math.min(100, (remainingSec / (timer.thinkingTotal || timer.total || thinkingSec || 25)) * 100)}%`
                              : timer.phase === 'ended'
                              ? '0%'
                              : '0%',
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Host timer trigger if timer is off or ended */}
              {isHost && (!timer || (!timer.running && (timer.remaining === undefined || timer.remaining === 0 || timer.phase === 'ended'))) && (
                <div className="mb-4 flex items-center gap-2 justify-end flex-wrap">
                  <button
                    type="button"
                    onClick={startThinkingPhase}
                    className="btn-outline text-xs !py-1 !px-2.5 flex items-center gap-1.5 text-gold border-gold/40 hover:bg-gold/10"
                  >
                    <Brain size={13} />
                    <span>Alusta mõtlemisaega ({thinkingSec}s)</span>
                  </button>
                  {readingSec > 0 && (
                    <button
                      type="button"
                      onClick={startReadingPhase}
                      className="btn-outline text-xs !py-1 !px-2.5 flex items-center gap-1.5 text-amber-300 border-amber-400/40 hover:bg-amber-400/10"
                    >
                      <BookOpen size={13} />
                      <span>Alusta lugemisaega ({readingSec}s)</span>
                    </button>
                  )}
                </div>
              )}

              {/* Smart Buzzer TV Alert Banner */}
              {buzz && (
                <div className="rounded-xl p-3 sm:p-4 mb-5 border border-amber-400/50 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-amber-400 text-black flex items-center justify-center shrink-0">
                      <Zap size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-[0.2em] text-amber-300 font-bold">
                        Nupu vajutus
                      </div>
                      <div className="text-xl sm:text-2xl font-display font-black text-white truncate">
                        {buzz.name}
                      </div>
                    </div>
                  </div>

                  {isHost && (
                    <div className="flex items-center gap-2">
                      {timer && (
                        <button
                          type="button"
                          onClick={() => (timer.running ? pauseTimer() : resumeTimer())}
                          className="btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1"
                        >
                          {timer.running ? <Pause size={12} /> : <Play size={12} />}
                          <span>{timer.running ? 'Peata kell' : 'Jätka'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => update({ buzz: null })}
                        className="btn-outline text-xs !py-1.5 !px-3 text-white/80"
                        title="Puhasta nupp (C)"
                      >
                        Puhasta nupp [C]
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Image with zoom lightbox */}
              {currentQuestion.imageUrl && (
                <div className="mb-6 flex flex-col items-center">
                  <div className="relative group cursor-pointer" onClick={() => setImageZoomed(!imageZoomed)}>
                    <img
                      src={currentQuestion.imageUrl}
                      alt="Küsimuse pilt"
                      className="max-h-[32vh] md:max-h-[42vh] max-w-full object-contain rounded-2xl border-2 border-white/20 shadow-2xl shadow-black/60 bg-black/40 transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                    <div className="absolute bottom-3 right-3 bg-black/75 hover:bg-black text-white p-2 rounded-xl border border-white/25 shadow-lg flex items-center gap-1.5 text-xs font-semibold backdrop-blur-sm">
                      {imageZoomed ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                      <span>{imageZoomed ? 'Vähenda' : 'Suurenda'}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Question Text */}
              <div className="mb-6 text-center">
                <BilingualText
                  text={currentQuestion.q}
                  translation={currentQuestion.q_tr}
                  layout="block"
                  primaryClassName="text-2xl sm:text-3xl md:text-4xl text-white leading-relaxed font-bold drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)]"
                  translationClassName="text-lg sm:text-xl md:text-2xl text-gold/95 font-medium mt-2"
                />
              </div>

              {/* Host Notes */}
              {isHost && currentQuestion.hostNote && (
                <div className="mb-5 text-sm text-amber-200/95 bg-amber-500/15 border border-amber-500/35 rounded-2xl px-4 py-3">
                  <span className="font-bold uppercase tracking-wider text-xs text-amber-400">Juhi märge · </span>
                  {currentQuestion.hostNote}
                </div>
              )}

              {/* Host Controls Section */}
              {isHost && (
                <div className="space-y-4 pt-2">
                  {/* Host Answer Display */}
                  <div className="bg-accent-green/15 border-2 border-accent-green/50 rounded-2xl px-5 py-3 text-accent-green">
                    <div className="text-[10px] uppercase tracking-wider text-accent-green/80 font-sans font-bold mb-1">
                      {t('hostAnswerOnly')}
                    </div>
                    <BilingualText
                      text={currentQuestion.a}
                      translation={currentQuestion.a_tr}
                      layout="answer"
                      primaryClassName="text-xl text-accent-green font-black"
                    />
                  </div>

                  {/* Toggle TV Reveal */}
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        playFx(showAnswer ? 'click' : 'reveal')
                        update({ showAnswer: !showAnswer })
                      }}
                      className={`btn-outline text-sm sm:text-base py-2 px-5 flex items-center gap-2 rounded-xl transition ${
                        showAnswer
                          ? 'bg-accent-green/20 border-accent-green text-accent-green font-bold shadow-md'
                          : 'hover:border-gold hover:text-gold'
                      }`}
                    >
                      {showAnswer ? <EyeOff size={18} /> : <Eye size={18} />}
                      <span>{showAnswer ? t('hideAnswerTv') : t('showAnswerTv')}</span>
                      <span className="text-xs opacity-60 ml-1 font-mono">[Tühik]</span>
                    </button>
                  </div>

                  {/* Award points to teams */}
                  <div className="flex flex-wrap gap-2 justify-center pt-2">
                    {teams.map((tm, i) => {
                      const isDdTarget = currentQuestion.isDailyDouble && dailyDoubleTeam === i
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => resolveQuestion(i)}
                          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl active:scale-95 transition ${
                            isDdTarget
                              ? 'btn-gold ring-2 ring-gold/60 font-black'
                              : currentQuestion.isDailyDouble && dailyDoubleTeam !== null
                              ? 'btn-outline text-white/75'
                              : 'btn-gold'
                          }`}
                        >
                          <Trophy size={15} />
                          <span>{tm.name}</span>
                          <span className="font-mono font-bold bg-black/20 px-1.5 py-0.5 rounded text-xs tabular-nums">
                            +{currentQuestion.points}
                          </span>
                          <span className="text-[10px] opacity-60 font-mono">[{i + 1}]</span>
                        </button>
                      )
                    })}

                    {currentQuestion.isDailyDouble &&
                      typeof dailyDoubleTeam === 'number' &&
                      teams[dailyDoubleTeam] && (
                        <button
                          type="button"
                          onClick={() => resolveQuestion(dailyDoubleTeam, -currentQuestion.points)}
                          className="btn-outline border-accent-red/50 text-accent-red hover:bg-rose-500/15 flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold"
                          title="Meeskond eksis duublil"
                        >
                          <span>{teams[dailyDoubleTeam].name}</span>
                          <span className="font-mono text-xs tabular-nums">−{currentQuestion.points}</span>
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => resolveQuestion()}
                      className="btn-outline flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-white/80 hover:text-white"
                      title="Keegi ei teadnud (0)"
                    >
                      <span>{t('nobodyKnows')}</span>
                      <span className="text-[10px] opacity-60 font-mono">[0]</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => dismissQuestion()}
                      className="btn-outline text-white/50 hover:text-white/80 px-3 py-2.5 rounded-xl text-xs"
                      title="Jäta kaart lauale (Esc)"
                    >
                      {t('closeKeepCard')}
                    </button>
                  </div>
                </div>
              )}

              {/* TV Audience Answer Reveal (Non-Host or on TV) */}
              {!isHost && showAnswer && (
                <div className="kuldvillak-answer-reveal bg-gradient-to-r from-accent-green/20 via-emerald-500/25 to-accent-green/20 border-2 border-accent-green rounded-2xl p-5 sm:p-6 shadow-[0_0_35px_rgba(16,185,129,0.35)] mt-4 text-center">
                  <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-accent-green font-sans font-bold mb-2 bg-accent-green/20 px-3 py-1 rounded-full border border-accent-green/40">
                    <Check size={14} />
                    <span>Õige vastus</span>
                  </div>
                  <BilingualText
                    text={currentQuestion.a}
                    translation={currentQuestion.a_tr}
                    layout="answer"
                    primaryClassName="text-2xl sm:text-3xl md:text-4xl text-white font-black text-center drop-shadow"
                    translationClassName="text-lg sm:text-xl text-accent-green/90 font-semibold text-center mt-1"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Image Lightbox Expanded Overlay */}
      {imageZoomed && currentQuestion?.imageUrl && (
        <div
          className="fixed inset-0 z-[60] bg-black/95 backdrop-blur-xl flex flex-col items-center justify-center p-4"
          onClick={() => setImageZoomed(false)}
        >
          <button
            type="button"
            onClick={() => setImageZoomed(false)}
            className="absolute top-5 right-5 text-white/70 hover:text-white p-2 rounded-full bg-white/10 hover:bg-white/20 transition"
          >
            <X size={28} />
          </button>
          <img
            src={currentQuestion.imageUrl}
            alt="Suurendatud küsimuse pilt"
            className="max-h-[85vh] max-w-[92vw] object-contain rounded-2xl border-2 border-gold/60 shadow-[0_0_50px_rgba(223,179,66,0.3)]"
          />
          <div className="text-white/60 text-xs mt-3 flex items-center gap-2">
            <span>Klõpsa pildile või vajuta Esc sulgemiseks</span>
          </div>
        </div>
      )}
    </div>
      {isHost && sheetOpen && packData && (
        <HostSheet packData={packData} onClose={() => setSheetOpen(false)} />
      )}

      {/* AI GENERATION MODAL */}
      <GameAiModal
        isOpen={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        title="Genereeri Kuldvillaku mäng AI-ga"
        subtitle="Sisesta teema ja AI loob täieliku 5x5 küsimuste maatriksi koos finaalküsimusega"
        presetTopics={['Eesti ajalugu & geograafia', 'Filmid ja telesarjad', '90ndate popmuusika', 'Teadus ja loodus', 'Õlle- ja toidukultuur']}
        defaultTopic="Eesti ajalugu, popkultuur ja meelelahutus"
        promptTemplate='Loo telesaate "Kuldvillak" stiilis 5 kategooriat (igas 5 küsimust 100-500p) + finaalküsimus teemal: "{TOPIC}". Vasta puhta JSON objektina.'
        generateFn={generateKuldvillakAi}
        onApply={(data) => {
          lastFinishedConfetti.current = false
          lastTickSec.current = null
          update({
            packData: {
              categories: data.categories,
              finalJeopardy: data.finalJeopardy,
            },
            disabledCards: [],
            currentQuestion: null,
            showAnswer: false,
            finalPhase: 'none',
            finalWagers: teams.map(() => 0),
            finalCorrect: [],
            finalApplied: [],
            dailyDoubleTile: null,
            dailyDoubleWager: null,
            dailyDoubleTeam: null,
            dailyDoubleStep: null,
            timer: null,
            buzz: null,
            confettiAt: undefined,
          })
        }}
        renderPreview={(data) => (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              {data.categories?.map((cat: any, cIdx: number) => (
                <div key={cIdx} className="p-3 rounded-xl bg-[#1a1816]/80 border border-gold/30">
                  <h4 className="font-display font-bold text-xs text-gold truncate mb-2">
                    {cat.name}
                  </h4>
                  <div className="space-y-1">
                    {cat.questions?.map((q: any, qIdx: number) => (
                      <div key={qIdx} className="text-[11px] text-white/80 flex items-start gap-1.5">
                        <span className="font-mono font-bold text-amber-400 shrink-0">{q.points}p:</span>
                        <span className="truncate" title={`${q.q} -> Vastus: ${q.a}`}>
                          {q.q}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {data.finalJeopardy && (
              <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-500/40">
                <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block">
                  Final Jeopardy küsimus:
                </span>
                <p className="text-xs text-white font-medium">{data.finalJeopardy.q}</p>
                <p className="text-xs text-emerald-400 font-bold mt-0.5">Vastus: {data.finalJeopardy.a}</p>
              </div>
            )}
          </div>
        )}
      />
    </GameShowFrame>
  )
}
