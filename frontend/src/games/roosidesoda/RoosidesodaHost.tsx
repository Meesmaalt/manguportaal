import { confettiBurst } from '@/lib/confettiBurst'
import { useEffect, useRef, useState } from 'react'
import type { RoosidesodaState } from './types'
import {
  Plus,
  Minus,
  SkipForward,
  Banknote,
  Sparkles,
  Clock,
  Zap,
  Flame,
  Check,
  X,
  RotateCcw,
  Trophy,
  Bell,
  Volume2,
  Megaphone,
  Drum,
  AlertTriangle,
  Eye,
  EyeOff,
  Skull,
  ChevronLeft,
  ChevronRight,
  ArrowLeftRight,
  Award,
  Languages,
  SlidersHorizontal,
} from 'lucide-react'
import { playSound, sounds, createBgm, playFx } from '@/lib/audio'
import GameToolbar from '@/components/GameToolbar'
import GameShowFrame from '@/components/GameShowFrame'
import RoosidesodaFastMoney from './RoosidesodaFastMoney'
import type { ConnectionStatus } from '@/hooks/useGameSession'
import { useI18n } from '@/i18n/I18nContext'
import GameAiModal from '@/components/GameAiModal'
import { generateRoosidesodaAi } from '@/lib/aiGameGenerators'
import { getGameSettings, getFontCssFamily } from '@/lib/gameSettings'
import BuzzQrOverlay from '@/components/BuzzQrOverlay'
import BilingualText from '@/components/BilingualText'

type HostPanelPrefs = {
  phaseGuide: boolean
  multiplierBar: boolean
  timer: boolean
  extraFlow: boolean
  soundboard: boolean
  teamAdjust: boolean
  shortcuts: boolean
}

const HOST_PANELS_KEY = 'ohtu_roos_host_panels'
const DEFAULT_HOST_PANELS: HostPanelPrefs = {
  phaseGuide: false,
  multiplierBar: false,
  timer: false,
  extraFlow: false,
  soundboard: false,
  teamAdjust: false,
  shortcuts: false,
}

const HOST_PANEL_OPTIONS: { key: keyof HostPanelPrefs; label: string }[] = [
  { key: 'phaseGuide', label: 'Vooru samm-sammult juhend ja duelliriba' },
  { key: 'multiplierBar', label: 'Kordaja muutmine mängu ajal (1× / 2× / 3×)' },
  { key: 'timer', label: 'Vastamisaja taimer (5s / 10s)' },
  { key: 'extraFlow', label: 'Lisavalikud (duell, vargus, „Mis veel oli?“, äkksurm)' },
  { key: 'soundboard', label: 'Helipult (aplaus, põrin, kell, buzzer, fanfaar)' },
  { key: 'teamAdjust', label: 'Tiimide punktinupud (-10 / +10 / +50)' },
  { key: 'shortcuts', label: 'Kiirklahvide spikker' },
]

function loadHostPanels(): HostPanelPrefs {
  try {
    const raw = localStorage.getItem(HOST_PANELS_KEY)
    if (!raw) return DEFAULT_HOST_PANELS
    const parsed = JSON.parse(raw)
    return { ...DEFAULT_HOST_PANELS, ...parsed }
  } catch {
    return DEFAULT_HOST_PANELS
  }
}

const TR_SIZES = ['sm', 'md', 'lg', 'xl'] as const
type TrSize = (typeof TR_SIZES)[number]
const TR_SIZE_LABELS: Record<TrSize, string> = { sm: 'S', md: 'M', lg: 'L', xl: 'XL' }
const TR_QUESTION_CLS: Record<TrSize, string> = {
  sm: 'text-base md:text-lg',
  md: 'text-lg md:text-2xl',
  lg: 'text-xl md:text-3xl lg:text-4xl font-medium',
  xl: 'text-2xl md:text-4xl lg:text-5xl font-medium',
}
const TR_ANSWER_CLS: Record<TrSize, string> = {
  sm: 'text-xs md:text-sm',
  md: 'text-sm md:text-base',
  lg: 'text-base md:text-xl font-medium',
  xl: 'text-lg md:text-2xl font-semibold',
}
const TR_TITLE_CLS: Record<TrSize, string> = {
  sm: 'text-xs md:text-sm',
  md: 'text-sm md:text-base',
  lg: 'text-base md:text-xl',
  xl: 'text-lg md:text-2xl',
}

type Props = {
  state: RoosidesodaState
  update: (partial: Partial<RoosidesodaState> | ((p: RoosidesodaState) => RoosidesodaState)) => void
  isHost?: boolean
  sessionCode?: string
  connection?: ConnectionStatus
  onRetry?: () => void
  lastSync?: number
}

export default function RoosidesodaHost({
  state,
  update,
  isHost = true,
  sessionCode,
  connection = 'offline',
  lastSync = 0,
  onRetry,
}: Props) {
  const {
    currentRoundIdx,
    strikes,
    bank,
    activeTeam,
    packData,
    showStrikeOverlay,
    confettiAt,
  } = state
  const teams = Array.isArray(state.teams) ? state.teams : []
  const revealed = Array.isArray(state.revealed) ? state.revealed : []

  const { t } = useI18n()
  const rounds = packData?.rounds || []
  const round = !state.showResults ? rounds[currentRoundIdx] : undefined
  const activeMult = (state.roundMultipliers && state.roundMultipliers[currentRoundIdx]) || round?.multiplier || 1

  const hasPackTranslations =
    rounds.some(
      (r) =>
        Boolean(r?.title_tr?.trim()) ||
        Boolean(r?.question_tr?.trim()) ||
        (r?.answers || []).some((a) => Boolean(a?.text_tr?.trim()))
    ) ||
    (packData?.finalRound || []).some(
      (q) =>
        Boolean(q?.question_tr?.trim()) ||
        (q?.answers || []).some((a) => Boolean(a?.text_tr?.trim()))
    )
  const showTranslations = state.showTranslations ?? hasPackTranslations
  const translationSize: TrSize =
    state.translationSize && TR_SIZES.includes(state.translationSize)
      ? state.translationSize
      : 'lg'

  function stepTranslationSize(dir: -1 | 1) {
    if (!isHost) return
    const curIdx = TR_SIZES.indexOf(translationSize)
    const nextIdx = Math.max(0, Math.min(TR_SIZES.length - 1, curIdx + dir))
    if (nextIdx !== curIdx) update({ translationSize: TR_SIZES[nextIdx] })
  }

  const roundPhase = state.roundPhase || 'main'
  const fallbackOtherTeam = teams.length > 1 ? (activeTeam + 1) % teams.length : 0
  const stealTeam =
    typeof state.stealTeam === 'number' && state.stealTeam < teams.length
      ? state.stealTeam
      : fallbackOtherTeam
  const turnTimer = state.turnTimer || null

  const [musicOn, setMusicOn] = useState(false)
  const [sfxOn, setSfxOn] = useState(true)
  const [aiModalOpen, setAiModalOpen] = useState(false)
  const [pulseTeam, setPulseTeam] = useState<number | null>(null)
  const [timerRemaining, setTimerRemaining] = useState<number | null>(null)
  const [showBuzzQr, setShowBuzzQr] = useState(false)
  const [hostPanels, setHostPanels] = useState<HostPanelPrefs>(() => loadHostPanels())
  const [panelsMenuOpen, setPanelsMenuOpen] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [animatingBank, setAnimatingBank] = useState<{ amount: number; toTeam: number } | null>(null)

  function toggleHostPanel(key: keyof HostPanelPrefs) {
    setHostPanels((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      try { localStorage.setItem(HOST_PANELS_KEY, JSON.stringify(next)) } catch {}
      return next
    })
  }

  function setAllHostPanels(val: boolean) {
    const next: HostPanelPrefs = {
      phaseGuide: val,
      multiplierBar: val,
      timer: val,
      extraFlow: val,
      soundboard: val,
      teamAdjust: val,
      shortcuts: val,
    }
    setHostPanels(next)
    try { localStorage.setItem(HOST_PANELS_KEY, JSON.stringify(next)) } catch {}
  }

  const lastConfetti = useRef(confettiAt || 0)
  const bgmRef = useRef<ReturnType<typeof createBgm> | null>(null)
  const lastTimerTickRef = useRef<number | null>(null)
  const lastBuzzRef = useRef<number>(state.buzz?.at || 0)
  const lastSoundRef = useRef<number>(state.soundEffectTrigger?.at || 0)
  const dupTimeoutRef = useRef<number | null>(null)
  const bankTimeoutRef = useRef<number | null>(null)
  const awardingRef = useRef(false)
  const keyActionsRef = useRef<{
    toggleMusic: () => void
    awardBank: () => void
    revealRemaining: () => void
    triggerSoundFx: (fx: 'applause' | 'drumroll' | 'ding' | 'buzz' | 'victory' | 'duplicate') => void
    triggerDuplicateAlert: () => void
    handleFaceoffBuzzer: (idx: number) => void
    resolveSteal: (success: boolean) => void
    switchTeam: () => void
    startTurnTimer: (sec: number) => void
    addStrike: () => void
    removeStrike: () => void
    reveal: (idx: number) => void
    nextRound: () => void
    prevRound: () => void
  }>({
    toggleMusic: () => {},
    awardBank: () => {},
    revealRemaining: () => {},
    triggerSoundFx: () => {},
    triggerDuplicateAlert: () => {},
    handleFaceoffBuzzer: () => {},
    resolveSteal: () => {},
    switchTeam: () => {},
    startTurnTimer: () => {},
    addStrike: () => {},
    removeStrike: () => {},
    reveal: () => {},
    nextRound: () => {},
    prevRound: () => {},
  })

  const currentSettings = (state as any).gameSettings || getGameSettings('roosidesoda')
  const activeFont = (state as any).displayFont || currentSettings.displayFont || 'cinzel'
  const activeFontFamily = getFontCssFamily(activeFont)

  function cancelPendingBankAward() {
    if (bankTimeoutRef.current) {
      window.clearTimeout(bankTimeoutRef.current)
      bankTimeoutRef.current = null
    }
    awardingRef.current = false
    setAnimatingBank(null)
  }

  useEffect(() => {
    if (isHost) return
    if (confettiAt && confettiAt !== lastConfetti.current) {
      lastConfetti.current = confettiAt
      confettiBurst({ particleCount: 150, spread: 80, y: 0.55 })
      try {
        if (sfxOn) playFx('victory')
      } catch {}
    }
  }, [confettiAt, isHost, sfxOn])

  useEffect(() => {
    bgmRef.current = createBgm(() => sounds.roosBgm, 0.28)
    return () => {
      bgmRef.current?.pause()
      if (dupTimeoutRef.current) window.clearTimeout(dupTimeoutRef.current)
      if (bankTimeoutRef.current) window.clearTimeout(bankTimeoutRef.current)
    }
  }, [])

  // Close modals / inline confirm on Escape
  useEffect(() => {
    if (!showBuzzQr && !confirmReset) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowBuzzQr(false)
        setConfirmReset(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showBuzzQr, confirmReset])

  // Auto-hide strike overlay on host (reset timer on consecutive strikes)
  useEffect(() => {
    if (!isHost || !showStrikeOverlay) return
    const timer = window.setTimeout(() => update({ showStrikeOverlay: false }), 1300)
    return () => window.clearTimeout(timer)
  }, [isHost, showStrikeOverlay, strikes])

  // Auto-clear floating "+pts" bank indicator on host
  useEffect(() => {
    if (!isHost || !state.lastBankAdded) return
    const at = state.lastBankAdded.at
    const timer = window.setTimeout(() => {
      update((prev) => (prev.lastBankAdded?.at === at ? { ...prev, lastBankAdded: null } : prev))
    }, 1800)
    return () => window.clearTimeout(timer)
  }, [isHost, state.lastBankAdded?.at])

  // Deduplicated turn timer countdown ticker
  useEffect(() => {
    lastTimerTickRef.current = null
    if (!turnTimer?.running || !turnTimer?.endsAt) {
      setTimerRemaining(null)
      return
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((turnTimer.endsAt - Date.now()) / 1000))
      setTimerRemaining(rem)
      if (rem !== lastTimerTickRef.current) {
        lastTimerTickRef.current = rem
        if (rem <= 3 && rem > 0) {
          if (sfxOn) try { playFx('tick') } catch {}
        } else if (rem === 0) {
          if (sfxOn) {
            try { playSound(sounds.roosError, 0.85) } catch {}
          }
          if (isHost) {
            update((prev) => ({
              ...prev,
              turnTimer: null,
            }))
          }
        }
      }
    }
    tick()
    const id = window.setInterval(tick, 200)
    return () => window.clearInterval(id)
  }, [turnTimer?.running, turnTimer?.endsAt, isHost, sfxOn])

  function startTurnTimer(sec: number) {
    if (!isHost) return
    lastTimerTickRef.current = null
    if (sfxOn) try { playFx('ding') } catch {}
    update({
      turnTimer: {
        running: true,
        seconds: sec,
        endsAt: Date.now() + sec * 1000,
      },
    })
  }

  function stopTurnTimer() {
    if (!isHost) return
    update({ turnTimer: null })
  }

  // Real-time phone buzzer detection (host only, ignores stale buzz on mount)
  useEffect(() => {
    const b = state.buzz
    if (!b || !b.at || b.at === lastBuzzRef.current) return
    lastBuzzRef.current = b.at
    if (!isHost || roundPhase !== 'faceoff') return

    const buzzedName: string = b.name || ''
    const lowerBuzz = buzzedName.toLowerCase()
    let detectedTeam = 0
    for (let i = 0; i < teams.length; i++) {
      const tName = teams[i].name.toLowerCase()
      if (
        lowerBuzz.includes(`[${tName}]`) ||
        (tName && lowerBuzz.includes(tName)) ||
        buzzedName.includes(`[Meeskond ${i + 1}]`)
      ) {
        detectedTeam = i
        break
      }
    }

    if (sfxOn) try { playFx('ding') } catch {}
    update({
      faceoffWinner: detectedTeam,
      faceoffBuzzerTeam: detectedTeam,
      faceoffBuzzerName: buzzedName,
      soundEffectTrigger: { type: 'ding', at: Date.now() },
    })
  }, [state.buzz, isHost, roundPhase, teams, sfxOn])

  // Sound sync effect on TV
  useEffect(() => {
    if (isHost || !state.soundEffectTrigger) return
    if (state.soundEffectTrigger.at !== lastSoundRef.current) {
      lastSoundRef.current = state.soundEffectTrigger.at
      const fxType = state.soundEffectTrigger.type
      try {
        if (fxType === 'buzz') playSound(sounds.roosError, 0.85)
        else if (fxType === 'duplicate') playFx('duplicate')
        else playFx(fxType as any)
      } catch {}
    }
  }, [state.soundEffectTrigger, isHost])

  function triggerSoundFx(fx: 'applause' | 'drumroll' | 'ding' | 'buzz' | 'victory' | 'duplicate') {
    if (sfxOn) {
      try {
        if (fx === 'buzz') playSound(sounds.roosError, 0.85)
        else if (fx === 'duplicate') playFx('duplicate')
        else playFx(fx)
      } catch {}
    }
    update({ soundEffectTrigger: { type: fx, at: Date.now() } })
  }

  function triggerDuplicateAlert() {
    if (!isHost) return
    if (dupTimeoutRef.current) window.clearTimeout(dupTimeoutRef.current)
    if (sfxOn) try { playFx('duplicate') } catch {}
    update({
      duplicateAlert: true,
      duplicateAlertText: 'See vastus on juba laual — paku midagi uut!',
      soundEffectTrigger: { type: 'duplicate', at: Date.now() },
    })
    dupTimeoutRef.current = window.setTimeout(() => {
      update({ duplicateAlert: false })
      dupTimeoutRef.current = null
    }, 2600)
  }

  function revealRemaining() {
    if (!isHost || !round) return
    const unrevealed = round.answers
      .map((_, i) => i)
      .filter((i) => !revealed.includes(i))
    if (unrevealed.length === 0) return
    if (sfxOn) try { playFx('reveal') } catch {}
    update((prev) => ({
      ...prev,
      revealedCuriosity: [
        ...(prev.revealedCuriosity || []),
        ...unrevealed.filter((i) => !(prev.revealedCuriosity || []).includes(i)),
      ],
      soundEffectTrigger: { type: 'reveal', at: Date.now() },
    }))
  }

  function handleFaceoffBuzzer(teamIdx: number) {
    if (!isHost || roundPhase !== 'faceoff' || teamIdx >= teams.length) return
    if (sfxOn) try { playFx('ding') } catch {}
    update({
      faceoffWinner: teamIdx,
      faceoffBuzzerTeam: teamIdx,
      faceoffBuzzerName: teams[teamIdx]?.name,
      soundEffectTrigger: { type: 'ding', at: Date.now() },
    })
  }

  function sfx(src: string) {
    if (sfxOn) playSound(src, 0.85)
  }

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

  function reveal(idx: number) {
    if (!isHost || !round || !round.answers[idx]) return
    const pts = round.answers[idx].points * activeMult

    if (revealed.includes(idx)) {
      update((prev) => ({
        ...prev,
        revealed: (Array.isArray(prev.revealed) ? prev.revealed : []).filter((i) => i !== idx),
        bank: Math.max(0, prev.bank - pts),
      }))
    } else {
      sfx(sounds.roosCorrect)
      if (sfxOn && idx === 0) window.setTimeout(() => { try { playFx('ding') } catch {} }, 220)
      update((prev) => ({
        ...prev,
        revealed: [...(Array.isArray(prev.revealed) ? prev.revealed : []), idx],
        revealedCuriosity: (prev.revealedCuriosity || []).filter((i) => i !== idx),
        bank: prev.bank + pts,
        lastBankAdded: { amount: pts, at: Date.now() },
        soundEffectTrigger: { type: 'correct', at: Date.now() },
      }))
    }
  }

  function setRoundMultiplier(mult: number) {
    if (!isHost || !round) return
    const oldMult = activeMult
    if (oldMult === mult) return
    const revealedBaseSum = revealed.reduce((sum, i) => sum + (round.answers[i]?.points || 0), 0)
    update((prev) => ({
      ...prev,
      roundMultipliers: { ...(prev.roundMultipliers || {}), [currentRoundIdx]: mult },
      bank: revealedBaseSum * mult,
    }))
  }

  function addStrike() {
    if (!isHost) return
    sfx(sounds.roosError)

    if (roundPhase === 'steal') {
      update({
        showStrikeOverlay: true,
        turnTimer: null,
        soundEffectTrigger: { type: 'buzz', at: Date.now() },
      })
      return
    }

    const next = Math.min(3, strikes + 1)
    if (next >= 3 && roundPhase === 'main') {
      const otherTeam = teams.length > 1 ? (activeTeam + 1) % teams.length : 0
      update({
        strikes: 3,
        showStrikeOverlay: true,
        roundPhase: 'steal',
        stealTeam: otherTeam,
        turnTimer: null,
        soundEffectTrigger: { type: 'buzz', at: Date.now() },
      })
    } else {
      update({
        strikes: next,
        showStrikeOverlay: true,
        soundEffectTrigger: { type: 'buzz', at: Date.now() },
      })
    }
  }

  function removeStrike() {
    if (!isHost || strikes <= 0) return
    update({ strikes: strikes - 1 })
  }

  function resolveSteal(success: boolean) {
    if (!isHost) return
    cancelPendingBankAward()
    const winningTeamIdx = success ? stealTeam : activeTeam
    setPulseTeam(winningTeamIdx)
    window.setTimeout(() => setPulseTeam(null), 900)

    if (success) {
      if (sfxOn) try { playFx('victory') } catch {}
      confettiBurst({ particleCount: 160, spread: 80, y: 0.55 })
    } else {
      sfx(sounds.roosError)
    }

    update((prev) => {
      const fallback = prev.teams.length > 1 ? (prev.activeTeam + 1) % prev.teams.length : 0
      const targetSteal =
        typeof prev.stealTeam === 'number' && prev.stealTeam < prev.teams.length
          ? prev.stealTeam
          : fallback
      const awardTo = success ? targetSteal : prev.activeTeam
      return {
        ...prev,
        teams: prev.teams.map((tm, i) =>
          i === awardTo ? { ...tm, score: tm.score + prev.bank } : tm
        ),
        bank: 0,
        strikes: 0,
        roundPhase: 'main',
        turnTimer: null,
        buzz: null,
        confettiAt: success ? Date.now() : prev.confettiAt,
        soundEffectTrigger: { type: success ? 'victory' : 'buzz', at: Date.now() },
      }
    })
  }

  function cancelSteal() {
    if (!isHost) return
    update({ roundPhase: 'main', strikes: Math.min(strikes, 2) })
  }

  function startFaceoff() {
    if (!isHost) return
    cancelPendingBankAward()
    update({
      roundPhase: 'faceoff',
      faceoffWinner: null,
      faceoffBuzzerTeam: null,
      faceoffBuzzerName: null,
      buzz: null,
      buzzEnabled: true,
      strikes: 0,
    })
  }

  function setFaceoffWinner(teamIdx: number) {
    if (!isHost || teamIdx >= teams.length) return
    if (sfxOn) try { playFx('ding') } catch {}
    update({ faceoffWinner: teamIdx })
  }

  function chooseFaceoffAction(play: boolean) {
    if (!isHost) return
    const winner = state.faceoffWinner ?? activeTeam
    const chosenActive = play ? winner : (teams.length > 1 ? (winner + 1) % teams.length : winner)
    if (sfxOn) try { playFx('reveal') } catch {}
    update({
      roundPhase: 'main',
      activeTeam: chosenActive,
      strikes: 0,
    })
  }

  function awardBank() {
    if (!isHost || bank === 0 || awardingRef.current) return
    awardingRef.current = true
    const targetTeam = activeTeam
    const capturedRoundIdx = currentRoundIdx
    const capturedAmount = bank
    setPulseTeam(targetTeam)
    setAnimatingBank({ amount: capturedAmount, toTeam: targetTeam })
    if (sfxOn) try { playFx('deal_coins') } catch {}

    bankTimeoutRef.current = window.setTimeout(() => {
      awardingRef.current = false
      bankTimeoutRef.current = null
      if (sfxOn) try { playFx('victory') } catch {}
      confettiBurst({ particleCount: 140, spread: 75, y: 0.58 })
      setPulseTeam(null)
      setAnimatingBank(null)
      update((prev) => {
        if (prev.currentRoundIdx !== capturedRoundIdx || prev.bank === 0) return prev
        const pts = Math.min(capturedAmount, prev.bank)
        return {
          ...prev,
          teams: prev.teams.map((tm, i) =>
            i === targetTeam ? { ...tm, score: tm.score + pts } : tm
          ),
          bank: Math.max(0, prev.bank - pts),
          strikes: 0,
          roundPhase: 'main',
          turnTimer: null,
          buzz: null,
          lastBankAdded: null,
          confettiAt: Date.now(),
        }
      })
    }, 520)
  }

  function resetRoundFields() {
    return {
      revealed: [] as number[],
      revealedCuriosity: [] as number[],
      lastBankAdded: null,
      strikes: 0,
      bank: 0,
      roundPhase: 'main' as const,
      faceoffWinner: null,
      faceoffBuzzerTeam: null,
      faceoffBuzzerName: null,
      stealTeam: null,
      buzz: null,
      turnTimer: null,
      showStrikeOverlay: false,
      duplicateAlert: false,
      showResults: false,
    }
  }

  function jumpToRound(idx: number) {
    if (!isHost || idx < 0 || idx >= rounds.length) return
    cancelPendingBankAward()
    update({
      currentRoundIdx: idx,
      ...resetRoundFields(),
    })
  }

  function nextRound() {
    if (!isHost || currentRoundIdx >= rounds.length - 1) return
    jumpToRound(currentRoundIdx + 1)
  }

  function prevRound() {
    if (!isHost || currentRoundIdx <= 0) return
    jumpToRound(currentRoundIdx - 1)
  }

  function switchTeam() {
    if (!isHost || teams.length <= 1) return
    update({
      activeTeam: (activeTeam + 1) % teams.length,
      strikes: 0,
      roundPhase: 'main',
    })
  }

  function selectActiveTeam(idx: number) {
    if (!isHost || idx < 0 || idx >= teams.length || idx === activeTeam) return
    update({ activeTeam: idx })
  }

  function adjustScore(teamIdx: number, delta: number) {
    if (!isHost) return
    update((prev) => ({
      ...prev,
      teams: prev.teams.map((tm, i) =>
        i === teamIdx ? { ...tm, score: Math.max(0, tm.score + delta) } : tm
      ),
    }))
  }

  function renameTeam(idx: number, name: string) {
    if (!isHost) return
    update((prev) => ({
      ...prev,
      teams: prev.teams.map((tm, i) => (i === idx ? { ...tm, name } : tm)),
    }))
  }

  function executeResetGame() {
    if (!isHost) return
    setConfirmReset(false)
    cancelPendingBankAward()
    update((prev) => ({
      ...prev,
      teams: prev.teams.map((tm) => ({ ...tm, score: 0 })),
      currentRoundIdx: 0,
      activeTeam: 0,
      suddenDeath: false,
      hideQuestionFromTv: false,
      roundMultipliers: {},
      finalPhase: 'none',
      finalTimerEndsAt: undefined,
      p1: undefined,
      p2: undefined,
      soundEffectTrigger: null,
      confettiAt: undefined,
      ...resetRoundFields(),
    }))
  }

  function showPodium() {
    if (!isHost) return
    cancelPendingBankAward()
    confettiBurst({ particleCount: 180, spread: 85, y: 0.5 })
    if (sfxOn) try { playFx('victory') } catch {}
    update({
      showResults: true,
      confettiAt: Date.now(),
      soundEffectTrigger: { type: 'victory', at: Date.now() },
    })
  }

  // Host keyboard shortcuts (via ref to prevent stale closures)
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
      if (aiModalOpen || showBuzzQr || confirmReset) return
      if (state.finalPhase && state.finalPhase !== 'none') return
      if (state.showResults) return

      const k = e.key.toLowerCase()
      const mod = e.ctrlKey || e.metaKey || e.altKey
      if (mod) return

      if (k === 'm') keyActionsRef.current.toggleMusic()
      else if (k === 'b') keyActionsRef.current.awardBank()
      else if (k === 'o') keyActionsRef.current.revealRemaining()
      else if (k === 'a') keyActionsRef.current.triggerSoundFx('applause')
      else if (k === 'j') keyActionsRef.current.triggerDuplicateAlert()
      else if (k === 'd') keyActionsRef.current.triggerSoundFx('drumroll')
      else if (k === 'z' && roundPhase === 'faceoff') keyActionsRef.current.handleFaceoffBuzzer(0)
      else if (k === 'x' && roundPhase === 'faceoff') keyActionsRef.current.handleFaceoffBuzzer(1)
      else if (k === 's') {
        if (roundPhase === 'steal') keyActionsRef.current.resolveSteal(true)
        else keyActionsRef.current.switchTeam()
      } else if (k === 't') {
        keyActionsRef.current.startTurnTimer(e.shiftKey ? 10 : 5)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        keyActionsRef.current.nextRound()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        keyActionsRef.current.prevRound()
      } else if (e.code === 'Space' && !e.repeat) {
        e.preventDefault()
        if (e.shiftKey) keyActionsRef.current.removeStrike()
        else keyActionsRef.current.addStrike()
      } else {
        const num = parseInt(e.key, 10)
        if (!isNaN(num) && num >= 1 && num <= (round?.answers.length || 0)) {
          e.preventDefault()
          keyActionsRef.current.reveal(num - 1)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isHost, roundPhase, round?.answers.length, aiModalOpen, showBuzzQr, confirmReset, state.finalPhase, state.showResults])

  // Keep latest handlers wired for keyboard listener
  keyActionsRef.current = {
    toggleMusic,
    awardBank,
    revealRemaining,
    triggerSoundFx,
    triggerDuplicateAlert,
    handleFaceoffBuzzer,
    resolveSteal,
    switchTeam,
    startTurnTimer,
    addStrike,
    removeStrike,
    reveal,
    nextRound,
    prevRound,
  }

  const rankedTeams = [...teams]
    .map((tm, idx) => ({ ...tm, idx }))
    .sort((a, b) => b.score - a.score)
  const topScore = rankedTeams[0]?.score ?? 0
  const winners = rankedTeams.filter((tm) => tm.score === topScore)
  const isTie = winners.length > 1
  const maxAnswerPoints = round?.answers?.length
    ? Math.max(...round.answers.map((a) => a.points || 0), 1)
    : 1
  const hasFinalQuestions = Boolean(packData?.finalRound && packData.finalRound.length > 0)

  if (state.finalPhase && state.finalPhase !== 'none') {
    return (
      <GameShowFrame display={!isHost} title={t('game_roosidesoda').toUpperCase()} hasSessionBg={!!(state as any).bgMedia?.dataUrl}>
        <div
          data-display-font={activeFont}
          style={{ '--font-display': activeFontFamily } as React.CSSProperties}
          className="w-full h-full"
        >
          <RoosidesodaFastMoney state={state} update={update} isHost={isHost} />
        </div>
      </GameShowFrame>
    )
  }

  return (
    <GameShowFrame display={!isHost} title={t('game_roosidesoda').toUpperCase()} hasSessionBg={!!(state as any).bgMedia?.dataUrl}>
      {isHost && (
        <GameToolbar
          onReset={() => setConfirmReset(true)}
          gameActions={
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setAiModalOpen(true)}
                className="btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1.5 border-gold/60 text-gold bg-gold/10 hover:bg-gold hover:text-black font-semibold transition whitespace-nowrap"
                title="Loo või täienda küsimusi AI-ga"
              >
                <Sparkles size={13} />
                <span>Loo AI-ga</span>
              </button>
              {hasPackTranslations && (
                <div className="inline-flex items-center gap-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => update({ showTranslations: !showTranslations })}
                    className={`btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1.5 whitespace-nowrap font-semibold transition ${
                      showTranslations
                        ? 'border-gold/70 text-gold bg-gold/12 hover:bg-gold/20'
                        : 'text-stone border-white/15 hover:text-cream'
                    }`}
                    title="Näita või peida tõlked nii mängujuhi kui ka TV-ekraanil"
                  >
                    <Languages size={13} />
                    <span>{showTranslations ? 'Tõlked: sees' : 'Tõlked: väljas'}</span>
                  </button>
                  {showTranslations && (
                    <div
                      className="inline-flex items-center rounded-lg border border-gold/35 bg-bg/90 overflow-hidden"
                      role="group"
                      aria-label="Tõlke teksti suurus"
                    >
                      <button
                        type="button"
                        disabled={translationSize === 'sm'}
                        onClick={() => stepTranslationSize(-1)}
                        className="px-2 py-1.5 text-xs font-bold text-cream/80 hover:text-gold hover:bg-gold/10 disabled:opacity-30 transition"
                        title="Väiksem tõlketekst"
                      >
                        A−
                      </button>
                      <span className="px-1.5 text-[11px] font-mono font-bold text-gold tabular-nums">
                        {TR_SIZE_LABELS[translationSize]}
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
                </div>
              )}
              <button
                type="button"
                onClick={() => setPanelsMenuOpen((v) => !v)}
                className={`btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1.5 whitespace-nowrap font-medium ${
                  panelsMenuOpen ? 'border-gold/70 text-gold bg-gold/12' : 'text-cream/80 border-white/15 hover:border-gold/50'
                }`}
                title="Vali, millised nupud on mängujuhi vaates nähtavad"
              >
                <SlidersHorizontal size={13} />
                <span>Vali nupud</span>
              </button>
            </div>
          }
          teamsControl={{
            teams,
            onAddTeam: () =>
              update((prev) => ({
                ...prev,
                teams: [...prev.teams, { name: `Meeskond ${prev.teams.length + 1}`, score: 0 }],
              })),
            onRemoveTeam: () =>
              update((prev) => {
                if (prev.teams.length <= 1) return prev
                const nextTeams = prev.teams.slice(0, -1)
                return {
                  ...prev,
                  teams: nextTeams,
                  activeTeam: Math.min(prev.activeTeam, nextTeams.length - 1),
                }
              }),
            onAdjustScore: (idx, delta) => adjustScore(idx, delta),
            onRenameTeam: (idx, name) => renameTeam(idx, name),
          }}
          buzzerControl={{
            sessionCode,
            buzzEnabled: (state as any).buzzEnabled ?? true,
            onToggleBuzz: () =>
              update((prev: any) => ({ ...prev, buzzEnabled: !(prev.buzzEnabled ?? true) })),
            buzz: (state as any).buzz || null,
            onClearBuzz: () =>
              update((prev: any) => ({
                ...prev,
                buzz: null,
                faceoffBuzzerTeam: null,
                faceoffBuzzerName: null,
              })),
            showBuzzQr,
            onToggleBuzzQr: () => setShowBuzzQr((v) => !v),
            connection,
            lastSync,
            onRetry,
          }}
          audioControl={{
            musicOn,
            onToggleMusic: toggleMusic,
            sfxOn,
            onToggleSfx: () => setSfxOn((v) => !v),
            musicLabel: t('toolbarBgm'),
          }}
        />
      )}

      {/* INLINE RESET CONFIRM */}
      {isHost && confirmReset && (
        <div className="max-w-xl mx-auto mb-4 p-3.5 rounded-xl bg-accent-red/15 border border-accent-red/45 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-white font-medium">
            Kas alustada kogu mäng nullist? Punktid ja avatud vastused lähtestatakse.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={executeResetGame}
              className="text-xs font-bold bg-accent-red text-white px-3.5 py-2 rounded-lg hover:opacity-90 whitespace-nowrap"
            >
              Jah, lähtesta
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="btn-outline text-xs !py-2 !px-3 whitespace-nowrap"
            >
              Tühista
            </button>
          </div>
        </div>
      )}

      <div
        id="game-scale-root"
        data-display-font={activeFont}
        style={{ '--font-display': activeFontFamily } as React.CSSProperties}
        className={`relative max-w-5xl mx-auto px-2 pb-6 ${showStrikeOverlay ? 'roos-shake' : ''}`}
      >
        <h1 className="font-display text-center text-3xl md:text-5xl font-black text-gold mb-3 tracking-[0.08em]">
          {t('game_roosidesoda').toUpperCase()}
        </h1>

        {rounds.length === 0 ? (
          <div className="text-center py-16 space-y-4">
            <p className="text-white/70 text-lg">Selles pakis pole veel ühtegi vooru.</p>
            {isHost && (
              <button type="button" onClick={() => setAiModalOpen(true)} className="btn-gold inline-flex items-center gap-2">
                <Sparkles size={16} />
                <span>Loo voorud AI-ga</span>
              </button>
            )}
          </div>
        ) : !round ? (
          /* PODIUM / FINAL RESULTS */
          <div className="max-w-2xl mx-auto py-8 md:py-14 space-y-6 text-center">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gold/10 border border-gold/35 flex items-center justify-center text-gold">
              <Trophy size={32} />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.28em] text-gold/70 mb-1.5">
                {t('gameComplete')}
              </p>
              {winners.length > 0 && (
                <h2 className="font-display text-3xl md:text-5xl font-black text-white">
                  {isTie ? 'Viik' : t('winner')}:{' '}
                  <span className="text-gold">{winners.map((w) => w.name).join(' · ')}</span>
                </h2>
              )}
              <p className="text-white/55 text-sm mt-2 tabular-nums">Parim tulemus: {topScore} punkti</p>
            </div>

            <div className="space-y-2.5 text-left max-w-md mx-auto">
              {rankedTeams.map((tm, rIdx) => {
                const isWinner = tm.score === topScore
                return (
                  <div
                    key={tm.idx}
                    className={`flex items-center justify-between px-5 py-3.5 rounded-xl border ${
                      isWinner
                        ? 'bg-gold/10 border-gold/55 text-white'
                        : 'bg-[#1a1816] border-white/10 text-white/80'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-sm text-gold/75 w-6 tabular-nums">#{rIdx + 1}</span>
                      <span className="font-display font-bold text-lg truncate">{tm.name}</span>
                    </div>
                    <span className="font-display font-black text-2xl text-gold tabular-nums shrink-0">
                      {tm.score}
                    </span>
                  </div>
                )
              })}
            </div>

            {isHost && (
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => update({ showResults: false, currentRoundIdx: Math.min(currentRoundIdx, rounds.length - 1) })}
                  className="btn-outline px-5 py-2.5 whitespace-nowrap"
                >
                  Tagasi mängulauale
                </button>
                {hasFinalQuestions && (
                  <button
                    type="button"
                    onClick={() => update({ showResults: false, finalPhase: 'intro' })}
                    className="btn-gold px-6 py-2.5 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Sparkles size={15} />
                    <span>Suur Finaal</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="btn-outline px-5 py-2.5 whitespace-nowrap"
                >
                  {t('playAgain')}
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* HOST CHECKBOX MENU: CHOOSE VISIBLE CONTROLS */}
            {isHost && panelsMenuOpen && (
              <div className="max-w-3xl mx-auto mb-4 p-4 rounded-2xl bg-[#1a1816] border border-gold/40 shadow-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                  <div>
                    <h3 className="text-xs font-display font-bold uppercase tracking-wider text-gold">
                      Milliseid nuppe soovid näha?
                    </h3>
                    <p className="text-[11px] text-stone mt-0.5">
                      Vaikimisi on nähtaval ainult põhilised nupud. Valik salvestatakse sinu brauserisse.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAllHostPanels(false)}
                      className="btn-outline text-[11px] !py-1 !px-2.5 whitespace-nowrap"
                    >
                      Ainult põhilised
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllHostPanels(true)}
                      className="btn-outline text-[11px] !py-1 !px-2.5 border-gold/40 text-gold hover:bg-gold/10 whitespace-nowrap"
                    >
                      Näita kõiki
                    </button>
                    <button
                      type="button"
                      onClick={() => setPanelsMenuOpen(false)}
                      className="p-1.5 rounded-lg text-stone hover:text-cream hover:bg-white/10"
                      aria-label="Sulge nuppude valik"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {HOST_PANEL_OPTIONS.map((opt) => (
                    <label
                      key={opt.key}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-bg/60 border border-white/[0.08] hover:border-gold/35 cursor-pointer transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={hostPanels[opt.key]}
                        onChange={() => toggleHostPanel(opt.key)}
                        className="w-4 h-4 rounded accent-[#D48A4E] shrink-0"
                      />
                      <span className="text-xs text-cream/90 leading-snug">{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* HOST ROUND STEPPER, OPTIONAL WORKFLOW GUIDE & MULTIPLIER */}
            {isHost && (() => {
              const allRevealed = round.answers.length > 0 && revealed.length >= round.answers.length
              const guideText =
                roundPhase === 'faceoff'
                  ? 'Algusduell: vali kiirem tiim (Z / X või buzzerist) ja otsusta, kas nad mängivad ise või annavad vastastele.'
                  : roundPhase === 'steal'
                    ? `Varastamine: ${teams[stealTeam]?.name || 'vastastiim'} saab ühe katse pank (${bank} p) endale võtta.`
                    : allRevealed && bank > 0
                      ? `Kõik vastused avatud! Vajuta „Anna pank (${bank} p)“, et punktid tiimile ${teams[activeTeam]?.name} lisada.`
                      : bank > 0
                        ? `Aktiivne tiim: ${teams[activeTeam]?.name}. Ava õiged vastused, lisa vead (X) või anna pank (${bank} p) tiimile.`
                        : revealed.length > 0
                          ? `Punktid jagatud — liigu järgmisse vooru.`
                          : 'Kliki vastusekaarte (klahvid 1–6) ja vale pakkumise korral „Lisa viga“.'

              return (
                <div className="max-w-4xl mx-auto mb-4 space-y-2 px-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {rounds.map((r, rIdx) => {
                        const active = rIdx === currentRoundIdx
                        const mult = (state.roundMultipliers && state.roundMultipliers[rIdx]) || r.multiplier || 1
                        return (
                          <button
                            key={rIdx}
                            type="button"
                            onClick={() => jumpToRound(rIdx)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition whitespace-nowrap border ${
                              active
                                ? 'bg-gold text-black border-gold'
                                : 'bg-white/5 text-white/70 border-white/10 hover:border-gold/40 hover:text-white'
                            }`}
                            title={r.title || `Voor ${rIdx + 1}`}
                          >
                            {rIdx + 1}{mult > 1 ? ` (${mult}×)` : ''}
                          </button>
                        )
                      })}
                    </div>
                    {hostPanels.multiplierBar && (
                      <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg border border-white/10">
                        {[1, 2, 3].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setRoundMultiplier(m)}
                            className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold transition whitespace-nowrap ${
                              activeMult === m
                                ? 'bg-gold text-black'
                                : 'text-white/60 hover:text-white'
                            }`}
                            title={`Sea vooru kordaja ${m}×`}
                          >
                            {m}×
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Step-by-step phase bar (toggleable via checkbox menu) */}
                  {hostPanels.phaseGuide && (
                    <div className="rounded-xl bg-[#1a1816] border border-white/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={startFaceoff}
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-md transition whitespace-nowrap ${
                            roundPhase === 'faceoff'
                              ? 'bg-gold text-black'
                              : 'bg-white/5 text-cream/70 hover:text-gold hover:bg-gold/10'
                          }`}
                        >
                          1. Algusduell
                        </button>
                        <span className="text-white/25 text-xs">→</span>
                        <button
                          type="button"
                          onClick={() => update({ roundPhase: 'main' })}
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-md transition whitespace-nowrap ${
                            roundPhase === 'main'
                              ? 'bg-gold text-black'
                              : 'bg-white/5 text-cream/70 hover:text-gold hover:bg-gold/10'
                          }`}
                        >
                          2. Põhimäng
                        </button>
                        <span className="text-white/25 text-xs">→</span>
                        <button
                          type="button"
                          onClick={() =>
                            update({
                              roundPhase: 'steal',
                              stealTeam: fallbackOtherTeam,
                            })
                          }
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-md transition whitespace-nowrap ${
                            roundPhase === 'steal'
                              ? 'bg-amber-400 text-black'
                              : 'bg-white/5 text-cream/70 hover:text-amber-300 hover:bg-amber-500/10'
                          }`}
                        >
                          3. Varastamine
                        </button>
                      </div>
                      <p className="text-[11px] text-stone leading-snug">{guideText}</p>
                    </div>
                  )}
                </div>
              )
            })()}

            {/* ROUND HEADER & QUESTION */}
            <div className="text-center mb-5 max-w-4xl mx-auto">
              <div className="flex items-center justify-center gap-2 text-xs md:text-sm text-gold/80 font-medium mb-2 flex-wrap">
                <span className="font-display font-bold text-gold/95 text-base md:text-lg">
                  <BilingualText
                    text={round.title}
                    translation={showTranslations ? round.title_tr : undefined}
                    layout="inline"
                    primaryClassName="text-gold/95"
                    secondaryClassName={`text-cream/85 not-italic ${TR_TITLE_CLS[translationSize]}`}
                  />
                </span>
                <span aria-hidden="true" className="text-white/30">·</span>
                <span className="font-mono tabular-nums">Voor {currentRoundIdx + 1} / {rounds.length}</span>
                {activeMult > 1 && (
                  <>
                    <span aria-hidden="true" className="text-white/30">·</span>
                    <span className={`font-bold ${activeMult >= 3 ? 'text-accent-red' : 'text-amber-300'}`}>
                      {activeMult}× punktid
                    </span>
                  </>
                )}
                {state.suddenDeath && (
                  <>
                    <span aria-hidden="true" className="text-white/30">·</span>
                    <span className="font-bold text-rose-400">Äkksurm</span>
                  </>
                )}
              </div>

              {!isHost && state.hideQuestionFromTv ? (
                <div className="py-5 px-6 rounded-xl bg-black/35 border border-white/10 max-w-xl mx-auto mt-2">
                  <p className="text-gold/85 font-display text-lg sm:text-xl font-bold">
                    Saatejuht esitab küsimuse suuliselt…
                  </p>
                </div>
              ) : (
                <div
                  className={`text-white font-semibold leading-snug max-w-4xl mx-auto ${
                    isHost ? 'text-lg md:text-2xl' : 'text-2xl md:text-4xl'
                  }`}
                >
                  <BilingualText
                    text={round.question}
                    translation={showTranslations ? round.question_tr : undefined}
                    layout="block"
                    className="!text-center"
                    primaryClassName="text-white text-center"
                    secondaryClassName="justify-center border-gold/25 text-center"
                    secondaryTextClassName={`${TR_QUESTION_CLS[translationSize]} text-cream/95`}
                  />
                </div>
              )}
            </div>

            {/* FACE-OFF BANNER */}
            {roundPhase === 'faceoff' && (
              <div className="mb-5 p-4 md:p-5 rounded-2xl bg-[#1a1816] border border-gold/40 text-center max-w-3xl mx-auto">
                <div className="inline-flex items-center gap-1.5 text-gold font-display font-bold text-xs uppercase tracking-[0.2em] mb-1">
                  <Flame size={13} className="text-amber-400" />
                  <span>Vooru algusduell</span>
                </div>
                <h3 className="text-xl md:text-2xl font-display font-black text-white mt-1">
                  Mõlema meeskonna esindajad laua juurde
                </h3>
                <p className="text-white/60 text-xs sm:text-sm mt-1 max-w-xl mx-auto">
                  Kiirem vastab esimesena. Kõrgema vastuse pakkuja otsustab: mängime ise või anname vastastele.
                </p>

                {typeof state.faceoffBuzzerTeam === 'number' && (
                  <div className="my-3 py-3 px-6 rounded-xl bg-amber-500/15 border border-gold/60 text-gold font-display font-black text-lg md:text-2xl max-w-xl mx-auto">
                    {teams[state.faceoffBuzzerTeam]?.name} vajutas esimesena
                    {state.faceoffBuzzerName && (
                      <div className="text-xs font-sans font-medium text-white/80 mt-1">
                        {state.faceoffBuzzerName}
                      </div>
                    )}
                  </div>
                )}

                {isHost && (
                  <div className="mt-4 pt-3 border-t border-white/10 space-y-3">
                    <div className="text-xs font-semibold text-gold">
                      {state.faceoffWinner !== null && state.faceoffWinner !== undefined
                        ? `Duelli võitja: ${teams[state.faceoffWinner]?.name}`
                        : 'Vali duelli võitnud meeskond (või klahvid Z / X):'}
                    </div>
                    <div className="flex flex-wrap justify-center gap-2">
                      {teams.map((tm, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setFaceoffWinner(idx)}
                          className={`px-4 py-2 rounded-xl text-xs font-bold transition border whitespace-nowrap ${
                            state.faceoffWinner === idx
                              ? 'bg-gold text-black border-gold'
                              : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                          }`}
                        >
                          {tm.name}{idx < 2 ? ` [${idx === 0 ? 'Z' : 'X'}]` : ''}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          update({
                            faceoffWinner: null,
                            faceoffBuzzerTeam: null,
                            faceoffBuzzerName: null,
                            buzz: null,
                            buzzEnabled: true,
                          })
                        }
                        className="btn-outline text-xs !py-2 !px-3 text-white/65 border-white/20 hover:text-white flex items-center gap-1 whitespace-nowrap"
                      >
                        <RotateCcw size={12} />
                        <span>Lähtesta nupp</span>
                      </button>
                    </div>

                    {state.faceoffWinner !== null && state.faceoffWinner !== undefined && (
                      <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => chooseFaceoffAction(true)}
                          className="btn-gold text-xs !py-2 !px-4 flex items-center gap-1.5 font-bold whitespace-nowrap"
                        >
                          <Check size={14} />
                          <span>Mängime ise ({teams[state.faceoffWinner]?.name})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => chooseFaceoffAction(false)}
                          className="btn-outline text-xs !py-2 !px-4 flex items-center gap-1.5 border-gold/50 text-gold hover:bg-gold/10 font-bold whitespace-nowrap"
                        >
                          <SkipForward size={14} />
                          <span>
                            Anname vastastele ({teams[teams.length > 1 ? (state.faceoffWinner + 1) % teams.length : 0]?.name})
                          </span>
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => update({ roundPhase: 'main' })}
                      className="text-xs text-white/45 hover:text-white underline"
                    >
                      Jäta duell vahele
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* STEAL PHASE BANNER */}
            {roundPhase === 'steal' && (
              <div className="mb-5 p-4 md:p-5 rounded-2xl bg-[#1a1109] border border-amber-500/50 text-center max-w-3xl mx-auto">
                <div className="inline-flex items-center gap-1.5 text-amber-300 font-display font-bold text-xs uppercase tracking-[0.2em] mb-1">
                  <Zap size={13} />
                  <span>Varastamise võimalus</span>
                </div>
                <h3 className="text-2xl md:text-3xl font-display font-black text-white mt-1">
                  <span className="text-amber-300">{teams[stealTeam]?.name}</span> võib panga ({bank} p) varastada
                </h3>
                <p className="text-white/65 text-xs sm:text-sm mt-1 max-w-xl mx-auto">
                  Esialgne tiim sai 3 viga. Vastastel on üks võimalus pakkuda avamata vastus ja võtta kogu pank.
                </p>

                {isHost && (
                  <div className="space-y-3 mt-4 pt-3 border-t border-white/10">
                    {teams.length > 2 && (
                      <div className="flex flex-wrap justify-center gap-1.5">
                        {teams.map((tm, idx) =>
                          idx === activeTeam ? null : (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => update({ stealTeam: idx })}
                              className={`px-3 py-1.5 rounded-lg text-xs border transition whitespace-nowrap ${
                                stealTeam === idx
                                  ? 'bg-amber-400 text-black border-amber-400 font-bold'
                                  : 'bg-white/5 border-white/15 text-white/75 hover:bg-white/10'
                              }`}
                            >
                              {tm.name}
                            </button>
                          )
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => resolveSteal(true)}
                        className="btn-gold !bg-emerald-500 hover:!bg-emerald-400 !text-black font-bold text-xs sm:text-sm !py-2.5 !px-4 flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Check size={15} />
                        <span>Vargus õnnestus (+{bank} p)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveSteal(false)}
                        className="btn-outline border-accent-red/60 text-accent-red hover:bg-accent-red/15 font-bold text-xs sm:text-sm !py-2.5 !px-4 flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <X size={15} />
                        <span>Ebaõnnestus ({teams[activeTeam]?.name})</span>
                      </button>
                      <button
                        type="button"
                        onClick={cancelSteal}
                        className="btn-outline text-xs !py-2.5 !px-3 text-white/60 border-white/15 whitespace-nowrap"
                      >
                        Tühista
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TURN TIMER BAR */}
            {turnTimer?.running && (
              <div className="max-w-md mx-auto mb-5 p-3 rounded-xl bg-black/45 border border-white/15 space-y-2">
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="text-gold font-semibold flex items-center gap-1.5">
                    <Clock size={14} />
                    <span>Vastamisaeg</span>
                  </span>
                  <span
                    className={`font-mono font-black text-lg tabular-nums ${
                      timerRemaining !== null && timerRemaining <= 3 ? 'text-accent-red' : 'text-gold'
                    }`}
                  >
                    {timerRemaining !== null ? `${timerRemaining}s` : `${turnTimer.seconds}s`}
                  </span>
                  {isHost ? (
                    <button
                      type="button"
                      onClick={stopTurnTimer}
                      className="text-white/55 hover:text-white text-xs underline"
                    >
                      Peata
                    </button>
                  ) : (
                    <span className="w-8" />
                  )}
                </div>
                <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      timerRemaining !== null && timerRemaining <= 3 ? 'bg-accent-red' : 'bg-gold'
                    }`}
                    style={{
                      width:
                        timerRemaining !== null
                          ? `${(timerRemaining / turnTimer.seconds) * 100}%`
                          : '100%',
                    }}
                  />
                </div>
              </div>
            )}

            {/* BANK DISPLAY */}
            <div className="flex justify-center mb-5 relative">
              {state.lastBankAdded && (
                <div
                  key={state.lastBankAdded.at}
                  className="floating-score-badge absolute -top-7 left-1/2 -translate-x-1/2 z-20 font-display font-black text-2xl text-emerald-300 tabular-nums"
                >
                  +{state.lastBankAdded.amount}
                </div>
              )}
              <div
                className={`px-12 py-3 text-center rounded-2xl border border-gold/45 bg-[#1a1816] transition-opacity ${
                  animatingBank ? 'opacity-50' : ''
                }`}
              >
                <div className="text-gold/65 text-[11px] uppercase tracking-[0.24em] mb-0.5">{t('bank')}</div>
                <div className="font-display text-5xl md:text-6xl font-black text-gold tabular-nums">
                  {animatingBank ? 0 : bank}
                </div>
              </div>
            </div>

            {/* ANSWER BOARD */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6 max-w-4xl mx-auto">
              {round.answers.map((ans, idx) => {
                const isRevealed = revealed.includes(idx)
                const isCuriosity = !isRevealed && (state.revealedCuriosity || []).includes(idx)
                const displayPts = ans.points * activeMult
                const sharePct = Math.round(((ans.points || 0) / maxAnswerPoints) * 100)

                return (
                  <button
                    key={`${currentRoundIdx}-${idx}`}
                    type="button"
                    disabled={!isHost}
                    onClick={() => reveal(idx)}
                    className={`relative overflow-hidden w-full min-h-[78px] flex items-center justify-between px-5 py-3.5 rounded-xl border text-left transition-colors ${
                      isRevealed
                        ? 'roos-flip-in bg-[#162721] border-emerald-400/70'
                        : isCuriosity
                        ? 'roos-flip-in bg-[#201d1a] border-white/25 opacity-90'
                        : 'bg-[#1a1714] border-gold/35 hover:border-gold hover:bg-[#26221e] disabled:hover:bg-[#1a1714] disabled:hover:border-gold/35'
                    }`}
                  >
                    {(isRevealed || isCuriosity) && (
                      <div
                        className={`absolute inset-y-0 left-0 pointer-events-none transition-opacity ${
                          isRevealed ? 'bg-emerald-500/12' : 'bg-white/[0.04]'
                        }`}
                        style={{ width: `${sharePct}%` }}
                      />
                    )}

                    <div className="relative z-10 flex items-center gap-3 min-w-0 pr-3">
                      {isRevealed ? (
                        <div className="min-w-0">
                          <div className="font-display font-black text-lg md:text-2xl uppercase tracking-wide text-white leading-tight break-words">
                            {ans.text}
                          </div>
                          {showTranslations && ans.text_tr && (
                            <div className={`text-gold/90 italic leading-snug mt-1 break-words ${TR_ANSWER_CLS[translationSize]}`}>
                              {ans.text_tr}
                            </div>
                          )}
                          {idx === 0 && (
                            <div className="text-[10px] font-mono text-emerald-300/85 tracking-wider mt-0.5">
                              Kõige populaarsem vastus
                            </div>
                          )}
                        </div>
                      ) : isCuriosity ? (
                        <div className="min-w-0">
                          <div className="font-display font-bold text-base md:text-xl uppercase text-white/80 leading-tight break-words">
                            {ans.text}
                          </div>
                          {showTranslations && ans.text_tr && (
                            <div className={`text-cream/75 italic leading-snug mt-0.5 break-words ${TR_ANSWER_CLS[translationSize]}`}>
                              {ans.text_tr}
                            </div>
                          )}
                          <div className="text-[10px] text-white/45 mt-0.5">Jäi arvamata</div>
                        </div>
                      ) : (
                        <>
                          <span className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-gold text-[#121110] font-display font-black text-xl shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          {isHost && (
                            <div className="min-w-0">
                              <div className="text-sm text-cream/85 font-medium leading-tight break-words">
                                {ans.text}{' '}
                                <span className="font-mono text-xs text-stone tabular-nums">
                                  ({ans.points} p)
                                </span>
                              </div>
                              {showTranslations && ans.text_tr && (
                                <div className={`text-gold/80 italic leading-snug mt-0.5 break-words ${TR_ANSWER_CLS[translationSize]}`}>
                                  {ans.text_tr}
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    <div className="relative z-10 shrink-0">
                      {isRevealed ? (
                        <span className="font-display font-black text-gold text-2xl md:text-3xl tabular-nums">
                          {displayPts}
                        </span>
                      ) : isCuriosity ? (
                        <span className="font-mono font-bold text-white/55 text-lg tabular-nums">
                          {displayPts}
                        </span>
                      ) : (
                        <span className="text-white/15 font-mono text-lg">—</span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>

            {/* STRIKES */}
            <div className="flex justify-center gap-4 mb-6">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className={`w-14 h-14 md:w-16 md:h-16 rounded-full border-2 flex items-center justify-center text-3xl font-black transition-colors ${
                    i < strikes
                      ? 'roos-strike-pop border-accent-red bg-accent-red/20 text-accent-red'
                      : 'border-white/15 text-white/10'
                  }`}
                >
                  {i < strikes ? '✕' : ''}
                </div>
              ))}
            </div>

            {/* HOST CONTROLS — MINIMAL CORE + CHECKBOX-CUSTOMIZABLE EXTRAS */}
            {isHost && (
              <div className="max-w-4xl mx-auto space-y-3 mb-7 p-4 rounded-2xl bg-[#171513] border border-white/[0.1]">
                {/* Always visible: core essentials only */}
                <div className="flex flex-wrap justify-center items-center gap-2.5">
                  <div className="inline-flex rounded-lg overflow-hidden border border-accent-red/50">
                    <button
                      type="button"
                      onClick={addStrike}
                      className="bg-accent-red/12 text-accent-red hover:bg-accent-red hover:text-white px-4 py-2 text-xs sm:text-sm font-bold uppercase tracking-wider transition-colors whitespace-nowrap"
                      title="Lisa viga (Tühik)"
                    >
                      Lisa viga ✕
                    </button>
                    {strikes > 0 && (
                      <button
                        type="button"
                        onClick={removeStrike}
                        title="Eemalda viga (Shift+Tühik)"
                        className="bg-accent-red/10 border-l border-accent-red/40 text-accent-red hover:bg-accent-red hover:text-white px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap"
                      >
                        -1
                      </button>
                    )}
                  </div>

                  {hostPanels.timer && (
                    <div className="inline-flex items-center gap-1 bg-white/[0.04] p-1 rounded-lg border border-white/10">
                      <button
                        type="button"
                        onClick={() => startTurnTimer(5)}
                        className="text-xs px-2.5 py-1.5 rounded-md text-white/80 hover:text-gold hover:bg-white/10 flex items-center gap-1 transition whitespace-nowrap"
                        title="5s vastamisaeg (T)"
                      >
                        <Clock size={12} />
                        <span>5s</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startTurnTimer(10)}
                        className="text-xs px-2.5 py-1.5 rounded-md text-white/80 hover:text-gold hover:bg-white/10 flex items-center gap-1 transition whitespace-nowrap"
                        title="10s vastamisaeg (Shift+T)"
                      >
                        <Clock size={12} />
                        <span>10s</span>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={bank === 0 || Boolean(animatingBank)}
                    onClick={awardBank}
                    className="btn-gold text-xs sm:text-sm !py-2 !px-4 flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
                    title="Anna pank aktiivsele tiimile (B)"
                  >
                    <Banknote size={15} />
                    <span>Anna pank ({teams[activeTeam]?.name})</span>
                  </button>

                  <button
                    type="button"
                    disabled={currentRoundIdx <= 0}
                    onClick={prevRound}
                    className="btn-outline text-xs !py-2 !px-2.5 flex items-center gap-0.5 disabled:opacity-35 whitespace-nowrap"
                    title="Eelmine voor (←)"
                    aria-label="Eelmine voor"
                  >
                    <ChevronLeft size={15} />
                  </button>

                  <button
                    type="button"
                    disabled={currentRoundIdx >= rounds.length - 1}
                    onClick={nextRound}
                    className={`text-xs sm:text-sm !py-2 !px-3.5 flex items-center gap-1 disabled:opacity-35 whitespace-nowrap ${
                      bank === 0 && revealed.length > 0 && currentRoundIdx < rounds.length - 1
                        ? 'btn-gold font-bold'
                        : 'btn-outline'
                    }`}
                    title="Järgmine voor (→)"
                  >
                    <span>Järgmine voor</span>
                    <ChevronRight size={15} />
                  </button>

                  {/* Show results / finale directly on the last round */}
                  {currentRoundIdx >= rounds.length - 1 && (
                    <>
                      <button
                        type="button"
                        onClick={showPodium}
                        className="btn-outline text-xs !py-2 !px-3 flex items-center gap-1 border-gold/40 text-gold hover:bg-gold/10 whitespace-nowrap"
                      >
                        <Award size={13} />
                        <span>Tulemused</span>
                      </button>
                      {hasFinalQuestions && (
                        <button
                          type="button"
                          onClick={() => update({ finalPhase: 'intro' })}
                          className="btn-gold text-xs !py-2 !px-3.5 flex items-center gap-1 font-bold whitespace-nowrap"
                        >
                          <Sparkles size={13} />
                          <span>Suur Finaal</span>
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* Optional Group: Extra round flow & TV visibility */}
                {hostPanels.extraFlow && (
                  <div className="flex flex-wrap justify-center items-center gap-1.5 pt-2.5 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() =>
                        update({
                          roundPhase: roundPhase === 'steal' ? 'main' : 'steal',
                          stealTeam: fallbackOtherTeam,
                        })
                      }
                      className={`btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1.5 whitespace-nowrap ${
                        roundPhase === 'steal'
                          ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                          : 'border-amber-500/40 text-amber-300 hover:bg-amber-500/10'
                      }`}
                    >
                      <Zap size={13} />
                      <span>{roundPhase === 'steal' ? 'Lõpeta vargus' : 'Varastamine'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={switchTeam}
                      className="btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1.5 whitespace-nowrap"
                      title="Vaheta aktiivne tiim (S)"
                    >
                      <ArrowLeftRight size={13} />
                      <span>{t('switchTeam')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={startFaceoff}
                      className="btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1 text-gold/90 hover:text-gold whitespace-nowrap"
                    >
                      <Flame size={13} />
                      <span>Algusduell</span>
                    </button>

                    <button
                      type="button"
                      onClick={revealRemaining}
                      className="btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1 whitespace-nowrap"
                      title="Ava ülejäänud vastused ilma panka lisamata (O)"
                    >
                      <Eye size={13} />
                      <span>Mis veel oli?</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => update({ hideQuestionFromTv: !state.hideQuestionFromTv })}
                      className={`btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1 whitespace-nowrap ${
                        state.hideQuestionFromTv ? 'border-amber-400/70 text-amber-300 bg-amber-500/10' : 'text-white/65'
                      }`}
                    >
                      {state.hideQuestionFromTv ? <EyeOff size={13} /> : <Eye size={13} />}
                      <span>{state.hideQuestionFromTv ? 'Küsimus peidus' : 'Küsimus TV-s'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => update({ suddenDeath: !state.suddenDeath })}
                      className={`btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1 whitespace-nowrap ${
                        state.suddenDeath ? 'border-accent-red text-accent-red bg-accent-red/15 font-semibold' : 'text-white/65'
                      }`}
                    >
                      <Skull size={13} />
                      <span>Äkksurm</span>
                    </button>

                    {currentRoundIdx < rounds.length - 1 && (
                      <>
                        <button
                          type="button"
                          onClick={showPodium}
                          className="btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1 border-gold/40 text-gold hover:bg-gold/10 whitespace-nowrap"
                        >
                          <Award size={13} />
                          <span>Tulemused</span>
                        </button>
                        {hasFinalQuestions && (
                          <button
                            type="button"
                            onClick={() => update({ finalPhase: 'intro' })}
                            className="btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1 border-gold/50 text-gold hover:bg-gold/15 whitespace-nowrap"
                          >
                            <Sparkles size={13} />
                            <span>Suur Finaal</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* Optional Group: Soundboard */}
                {hostPanels.soundboard && (
                  <div className="flex flex-wrap justify-center items-center gap-1.5 pt-2.5 border-t border-white/[0.06]">
                    <span className="text-[11px] text-white/40 mr-1">Helid:</span>
                    <button
                      type="button"
                      onClick={() => triggerSoundFx('applause')}
                      className="btn-outline text-xs !py-1.5 !px-2.5 flex items-center gap-1 hover:border-gold hover:text-gold whitespace-nowrap"
                      title="Aplaus (A)"
                    >
                      <Megaphone size={12} />
                      <span>Aplaus</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerSoundFx('drumroll')}
                      className="btn-outline text-xs !py-1.5 !px-2.5 flex items-center gap-1 hover:border-gold hover:text-gold whitespace-nowrap"
                      title="Trummipõrin (D)"
                    >
                      <Drum size={12} />
                      <span>Põrin</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerSoundFx('ding')}
                      className="btn-outline text-xs !py-1.5 !px-2.5 flex items-center gap-1 hover:border-gold hover:text-gold whitespace-nowrap"
                    >
                      <Bell size={12} />
                      <span>Kell</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerSoundFx('buzz')}
                      className="btn-outline text-xs !py-1.5 !px-2.5 flex items-center gap-1 border-accent-red/40 text-accent-red hover:bg-accent-red/10 whitespace-nowrap"
                    >
                      <Volume2 size={12} />
                      <span>Buzzer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerSoundFx('victory')}
                      className="btn-outline text-xs !py-1.5 !px-2.5 flex items-center gap-1 border-gold/40 text-gold hover:bg-gold/10 whitespace-nowrap"
                    >
                      <Trophy size={12} />
                      <span>Fanfaar</span>
                    </button>
                    <button
                      type="button"
                      onClick={triggerDuplicateAlert}
                      className="btn-outline text-xs !py-1.5 !px-2.5 flex items-center gap-1 border-amber-500/50 text-amber-300 hover:bg-amber-500/10 font-semibold whitespace-nowrap"
                      title="Juba öeldud vastus (J)"
                    >
                      <AlertTriangle size={12} />
                      <span>Juba laual</span>
                    </button>
                  </div>
                )}

                {hostPanels.shortcuts && (
                  <div className="pt-2.5 border-t border-white/[0.06] text-[11px] text-white/50 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
                    <span><kbd className="font-mono text-white/80 bg-white/10 px-1.5 py-0.5 rounded">1–{round.answers.length}</kbd> ava</span>
                    <span><kbd className="font-mono text-white/80 bg-white/10 px-1.5 py-0.5 rounded">Tühik</kbd> viga</span>
                    <span><kbd className="font-mono text-white/80 bg-white/10 px-1.5 py-0.5 rounded">Shift+Tühik</kbd> -1 viga</span>
                    <span><kbd className="font-mono text-white/80 bg-white/10 px-1.5 py-0.5 rounded">B</kbd> pank</span>
                    <span><kbd className="font-mono text-white/80 bg-white/10 px-1.5 py-0.5 rounded">S</kbd> vaheta tiim</span>
                    <span><kbd className="font-mono text-white/80 bg-white/10 px-1.5 py-0.5 rounded">O</kbd> mis veel oli</span>
                    <span><kbd className="font-mono text-white/80 bg-white/10 px-1.5 py-0.5 rounded">T</kbd> 5s kell</span>
                    <span><kbd className="font-mono text-white/80 bg-white/10 px-1.5 py-0.5 rounded">←/→</kbd> voorud</span>
                    <span><kbd className="font-mono text-white/80 bg-white/10 px-1.5 py-0.5 rounded">J</kbd> juba laual</span>
                    <span><kbd className="font-mono text-white/80 bg-white/10 px-1.5 py-0.5 rounded">A/D</kbd> aplaus / põrin</span>
                    <span><kbd className="font-mono text-white/80 bg-white/10 px-1.5 py-0.5 rounded">M</kbd> muusika</span>
                  </div>
                )}
              </div>
            )}

            {/* TEAM SCOREBOARD */}
            <div
              className={`grid gap-3 max-w-3xl mx-auto ${
                teams.length <= 2 ? 'grid-cols-2 max-w-xl' : teams.length === 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'
              }`}
            >
              {teams.map((team, i) => {
                const isActive = i === activeTeam
                return (
                  <div
                    key={i}
                    onClick={() => isHost && selectActiveTeam(i)}
                    className={`rounded-xl p-4 text-center border transition-colors bg-[#1a1816] ${
                      isHost ? 'cursor-pointer' : ''
                    } ${
                      isActive ? 'border-gold/75' : 'border-white/[0.08] opacity-85 hover:opacity-100'
                    } ${pulseTeam === i ? 'score-pulse' : ''}`}
                  >
                    {isHost ? (
                      <input
                        className="bg-transparent text-center font-display text-gold text-base md:text-lg font-bold border-b border-transparent focus:border-gold/50 focus:outline-none w-full"
                        value={team.name}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => renameTeam(i, e.target.value)}
                      />
                    ) : (
                      <div className="font-display text-gold text-lg md:text-xl font-bold truncate">
                        {team.name}
                      </div>
                    )}
                    <div className="text-4xl md:text-5xl font-display font-black mt-1 tabular-nums text-white">
                      {team.score}
                    </div>
                    {isHost && hostPanels.teamAdjust && (
                      <div
                        className="flex justify-center items-center gap-1.5 mt-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => adjustScore(i, -10)}
                          className="w-9 h-9 rounded-lg border border-white/15 hover:border-accent-red hover:text-accent-red flex items-center justify-center transition-colors"
                          aria-label={`Eemalda 10 punkti tiimilt ${team.name}`}
                        >
                          <Minus size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustScore(i, 10)}
                          className="w-9 h-9 rounded-lg border border-white/15 hover:border-emerald-400 hover:text-emerald-300 flex items-center justify-center transition-colors"
                          aria-label={`Lisa 10 punkti tiimile ${team.name}`}
                        >
                          <Plus size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustScore(i, 50)}
                          className="h-9 px-2.5 rounded-lg border border-white/15 hover:border-gold hover:text-gold text-xs font-mono font-bold transition-colors"
                          aria-label={`Lisa 50 punkti tiimile ${team.name}`}
                        >
                          +50
                        </button>
                      </div>
                    )}
                    <div className="text-[11px] mt-1.5 h-4 text-gold/75 font-medium">
                      {isActive ? t('activeTeam') : ''}
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>

      {/* STRIKE OVERLAY */}
      {showStrikeOverlay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs pointer-events-none">
          <div className="roos-strike-pop flex items-center gap-5 text-accent-red text-8xl md:text-[10rem] font-black">
            {Array.from({ length: Math.min(Math.max(strikes, 1), 3) }).map((_, i) => (
              <span key={i}>✕</span>
            ))}
          </div>
        </div>
      )}

      {/* DUPLICATE ANSWER OVERLAY */}
      {state.duplicateAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm pointer-events-none">
          <div className="roos-strike-pop card-panel p-8 max-w-xl mx-4 text-center border border-accent-red/70 bg-[#1a0b10] shadow-2xl">
            <AlertTriangle size={44} className="text-accent-red mx-auto mb-2" />
            <h2 className="text-4xl md:text-6xl font-display font-black text-white tracking-wider">
              Juba öeldud!
            </h2>
            <p className="text-amber-300 text-lg md:text-2xl font-semibold mt-3">
              {state.duplicateAlertText || 'See vastus on juba laual — ütle teine vastus!'}
            </p>
          </div>
        </div>
      )}

      {/* AI GENERATION MODAL */}
      <GameAiModal
        isOpen={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        title="Genereeri Rooside Sõda AI-ga"
        subtitle="Sisesta teema ja AI loob 4 vooru küsitlustulemusi koos topelt- ja kolmekordsete punktidega"
        presetTopics={['Eesti argielu ja harjumused', 'Suhted ja kohtingud', 'Puhkus ja reisimine', 'Toidud ja jook', 'Töökoha huumor']}
        defaultTopic="Eesti argielu, suhted ja harjumused"
        promptTemplate='Loo telesaate "Rooside Sõda" (Family Feud) stiilis 4-vooruline mäng teemal: "{TOPIC}". Vasta puhta JSON objektina.'
        generateFn={generateRoosidesodaAi}
        onApply={(data) => {
          cancelPendingBankAward()
          update({
            packData: { rounds: data.rounds, finalRound: data.finalRound },
            currentRoundIdx: 0,
            activeTeam: 0,
            roundMultipliers: {},
            finalPhase: 'none',
            finalTimerEndsAt: undefined,
            p1: undefined,
            p2: undefined,
            confettiAt: undefined,
            ...resetRoundFields(),
          })
        }}
        renderPreview={(data) => (
          <div className="space-y-3">
            {data.rounds?.map((r: any, rIdx: number) => (
              <div key={rIdx} className="p-3.5 rounded-xl bg-[#1a1816]/80 border border-gold/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-xs text-gold">
                    {r.title || `VOOR ${rIdx + 1}`} ({r.multiplier}× punktid)
                  </span>
                </div>
                <p className="text-xs text-white font-medium">{r.question}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                  {r.answers?.map((ans: any, aIdx: number) => (
                    <div
                      key={aIdx}
                      className="p-1.5 rounded-lg bg-[#121110]/60 border border-white/5 text-[11px] flex items-center justify-between"
                    >
                      <span className="text-white/90">
                        {aIdx + 1}. {ans.text}
                      </span>
                      <span className="font-mono font-bold text-amber-400 tabular-nums">{ans.points}p</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      />

      {/* BUZZER QR MODAL */}
      {showBuzzQr && sessionCode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setShowBuzzQr(false)}
          role="presentation"
        >
          <div
            className="card-panel p-6 max-w-sm w-full text-center relative border-white/15 bg-[#1a1816] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <button
              type="button"
              onClick={() => setShowBuzzQr(false)}
              className="absolute top-3 right-3 text-white/40 hover:text-white p-1.5 rounded-lg hover:bg-white/10"
              aria-label="Sulge"
            >
              <X size={18} />
            </button>
            <h3 className="font-display text-xl text-gold font-bold mb-2">Liitu nupuga telefonist</h3>
            <BuzzQrOverlay code={sessionCode} />
            <button
              type="button"
              onClick={() => setShowBuzzQr(false)}
              className="btn-gold w-full mt-4 text-xs font-bold"
            >
              Sulge
            </button>
          </div>
        </div>
      )}
    </GameShowFrame>
  )
}
