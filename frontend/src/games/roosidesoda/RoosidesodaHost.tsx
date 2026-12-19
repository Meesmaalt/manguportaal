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
    teams,
    currentRoundIdx,
    revealed,
    strikes,
    bank,
    activeTeam,
    packData,
    showStrikeOverlay,
    confettiAt,
  } = state

  const { t } = useI18n()
  const rounds = packData?.rounds || []
  const round = rounds[currentRoundIdx]
  const finished = currentRoundIdx >= rounds.length && rounds.length > 0

  const roundPhase = state.roundPhase || 'main'
  const stealTeam = state.stealTeam ?? (activeTeam === 0 ? 1 : 0)
  const turnTimer = state.turnTimer || null

  const [musicOn, setMusicOn] = useState(false)
  const [sfxOn, setSfxOn] = useState(true)
  const [aiModalOpen, setAiModalOpen] = useState(false)
  const [pulseTeam, setPulseTeam] = useState<number | null>(null)
  const [timerRemaining, setTimerRemaining] = useState<number | null>(null)
  const [showBuzzQr, setShowBuzzQr] = useState(false)
  const [animatingBank, setAnimatingBank] = useState<{ amount: number; toTeam: number } | null>(null)

  const lastConfetti = useRef(0)
  const bgmRef = useRef<ReturnType<typeof createBgm> | null>(null)
  const lastTimerTickRef = useRef<number | null>(null)
  const lastBuzzRef = useRef<number>(state.buzz?.at || 0)
  const lastSoundRef = useRef<number>(state.soundEffectTrigger?.at || 0)
  const dupTimeoutRef = useRef<number | null>(null)
  const bankTimeoutRef = useRef<number | null>(null)
  const awardingRef = useRef(false)
  const keyActionsRef = useRef<{
    toggleMusic: () => void
    resetGame: () => void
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
  }>({
    toggleMusic: () => {},
    resetGame: () => {},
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
  })

  const currentSettings = (state as any).gameSettings || getGameSettings('roosidesoda')
  const activeFont = (state as any).displayFont || currentSettings.displayFont || 'cinzel'
  const activeFontFamily = getFontCssFamily(activeFont)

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
    bgmRef.current = createBgm(sounds.roosBgm, 0.28)
    return () => {
      bgmRef.current?.pause()
      if (dupTimeoutRef.current) window.clearTimeout(dupTimeoutRef.current)
      if (bankTimeoutRef.current) window.clearTimeout(bankTimeoutRef.current)
    }
  }, [])

  // Close QR modal on Escape
  useEffect(() => {
    if (!showBuzzQr) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowBuzzQr(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showBuzzQr])

  // Auto-hide strike overlay (reset timer on consecutive strikes)
  useEffect(() => {
    if (!showStrikeOverlay) return
    const timer = window.setTimeout(() => update({ showStrikeOverlay: false }), 1400)
    return () => window.clearTimeout(timer)
  }, [showStrikeOverlay, strikes])

  // Auto-clear floating "+pts" bank indicator
  useEffect(() => {
    if (!state.lastBankAdded) return
    const at = state.lastBankAdded.at
    const timer = window.setTimeout(() => {
      update((prev) => (prev.lastBankAdded?.at === at ? { ...prev, lastBankAdded: null } : prev))
    }, 2000)
    return () => window.clearTimeout(timer)
  }, [state.lastBankAdded?.at])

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
    if (
      teams[1] &&
      (lowerBuzz.includes(`[${teams[1].name.toLowerCase()}]`) ||
        lowerBuzz.includes(teams[1].name.toLowerCase()) ||
        buzzedName.includes('[Meeskond 2]'))
    ) {
      detectedTeam = 1
    } else if (
      teams[0] &&
      (lowerBuzz.includes(`[${teams[0].name.toLowerCase()}]`) ||
        lowerBuzz.includes(teams[0].name.toLowerCase()) ||
        buzzedName.includes('[Meeskond 1]'))
    ) {
      detectedTeam = 0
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
    if (!isHost || roundPhase !== 'faceoff') return
    if (sfxOn) try { playFx('ding') } catch {}
    update({
      faceoffWinner: teamIdx,
      faceoffBuzzerTeam: teamIdx,
      faceoffBuzzerName: teams[teamIdx]?.name,
      soundEffectTrigger: { type: 'ding', at: Date.now() },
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
      if (aiModalOpen || showBuzzQr) return
      if (state.finalPhase && state.finalPhase !== 'none') return

      const k = e.key.toLowerCase()
      const mod = e.ctrlKey || e.metaKey || e.altKey
      if (k === 'm' && !mod) keyActionsRef.current.toggleMusic()
      else if (k === 'r' && e.shiftKey && !mod) {
        e.preventDefault()
        keyActionsRef.current.resetGame()
      } else if (k === 'b' && !mod) keyActionsRef.current.awardBank()
      else if (k === 'o' && !mod) keyActionsRef.current.revealRemaining()
      else if (k === 'a' && !mod) keyActionsRef.current.triggerSoundFx('applause')
      else if (k === 'j' && !mod) keyActionsRef.current.triggerDuplicateAlert()
      else if (k === 'd' && !mod) keyActionsRef.current.triggerSoundFx('drumroll')
      else if (k === 'z' && !mod && roundPhase === 'faceoff') keyActionsRef.current.handleFaceoffBuzzer(0)
      else if (k === 'x' && !mod && roundPhase === 'faceoff') keyActionsRef.current.handleFaceoffBuzzer(1)
      else if (k === 's' && !mod) {
        if (roundPhase === 'steal') keyActionsRef.current.resolveSteal(true)
        else keyActionsRef.current.switchTeam()
      } else if (k === 't' && !mod) {
        if (e.shiftKey) keyActionsRef.current.startTurnTimer(10)
        else keyActionsRef.current.startTurnTimer(5)
      } else if (e.code === 'Space' && !e.repeat && !mod) {
        e.preventDefault()
        if (e.shiftKey) keyActionsRef.current.removeStrike()
        else if (roundPhase === 'main') keyActionsRef.current.addStrike()
      } else if (!mod) {
        const num = parseInt(e.key, 10)
        if (!isNaN(num) && num >= 1 && num <= (round?.answers.length || 0)) {
          e.preventDefault()
          keyActionsRef.current.reveal(num - 1)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isHost, roundPhase, round?.answers.length, aiModalOpen, showBuzzQr, state.finalPhase])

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
    if (!isHost || !round) return
    const mult = round.multiplier || 1
    const pts = round.answers[idx].points * mult

    if (revealed.includes(idx)) {
      update((prev) => ({
        ...prev,
        revealed: prev.revealed.filter((i) => i !== idx),
        bank: Math.max(0, prev.bank - pts),
      }))
    } else {
      sfx(sounds.roosCorrect)
      if (sfxOn && idx === 0) window.setTimeout(() => { try { playFx('ding') } catch {} }, 220)
      update((prev) => ({
        ...prev,
        revealed: [...prev.revealed, idx],
        revealedCuriosity: (prev.revealedCuriosity || []).filter((i) => i !== idx),
        bank: prev.bank + pts,
        lastBankAdded: { amount: pts, at: Date.now() },
        soundEffectTrigger: { type: 'correct', at: Date.now() },
      }))
    }
  }

  function addStrike() {
    if (!isHost) return
    const next = Math.min(3, strikes + 1)
    sfx(sounds.roosError)

    if (next >= 3 && roundPhase === 'main') {
      const otherTeam = activeTeam === 0 ? 1 : 0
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
      const awardTo = success
        ? (prev.stealTeam ?? (prev.activeTeam === 0 ? 1 : 0))
        : prev.activeTeam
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
    update({ roundPhase: 'main', strikes: 2 })
  }

  function startFaceoff() {
    if (!isHost) return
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
    if (!isHost) return
    try { playFx('ding') } catch {}
    update({ faceoffWinner: teamIdx })
  }

  function chooseFaceoffAction(play: boolean) {
    if (!isHost) return
    const winner = state.faceoffWinner ?? activeTeam
    const chosenActive = play ? winner : (winner === 0 ? 1 : 0)
    try { playFx('reveal') } catch {}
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
    setPulseTeam(targetTeam)
    setAnimatingBank({ amount: bank, toTeam: targetTeam })
    if (sfxOn) try { playFx('deal_coins') } catch {}

    bankTimeoutRef.current = window.setTimeout(() => {
      awardingRef.current = false
      bankTimeoutRef.current = null
      if (sfxOn) try { playFx('victory') } catch {}
      confettiBurst({ particleCount: 140, spread: 75, y: 0.58 })
      setPulseTeam(null)
      setAnimatingBank(null)
      update((prev) => ({
        ...prev,
        teams: prev.teams.map((tm, i) =>
          i === targetTeam ? { ...tm, score: tm.score + prev.bank } : tm
        ),
        bank: 0,
        strikes: 0,
        roundPhase: 'main',
        turnTimer: null,
        buzz: null,
        lastBankAdded: null,
        confettiAt: Date.now(),
      }))
    }, 600)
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
    }
  }

  function nextRound() {
    if (!isHost || currentRoundIdx >= rounds.length - 1) return
    update({
      currentRoundIdx: currentRoundIdx + 1,
      ...resetRoundFields(),
    })
  }

  function prevRound() {
    if (!isHost || currentRoundIdx <= 0) return
    update({
      currentRoundIdx: currentRoundIdx - 1,
      ...resetRoundFields(),
    })
  }

  function switchTeam() {
    if (!isHost) return
    update({ activeTeam: activeTeam === 0 ? 1 : 0, strikes: 0, roundPhase: 'main' })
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

  function resetGame() {
    if (!isHost) return
    if (!confirm(t('toolbarReset') + '?')) return
    if (bankTimeoutRef.current) {
      window.clearTimeout(bankTimeoutRef.current)
      bankTimeoutRef.current = null
      awardingRef.current = false
    }
    setAnimatingBank(null)
    update((prev) => ({
      ...prev,
      teams: prev.teams.map((tm) => ({ ...tm, score: 0 })),
      currentRoundIdx: 0,
      activeTeam: 0,
      suddenDeath: false,
      hideQuestionFromTv: false,
      finalPhase: 'none',
      finalTimerEndsAt: undefined,
      p1: undefined,
      p2: undefined,
      soundEffectTrigger: null,
      confettiAt: undefined,
      ...resetRoundFields(),
    }))
  }

  // Keep latest handlers wired for keyboard listener
  keyActionsRef.current = {
    toggleMusic,
    resetGame,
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
  }

  const topScore = teams.length > 0 ? Math.max(...teams.map((tm) => tm.score)) : 0
  const winners = teams.filter((tm) => tm.score === topScore)
  const isTie = winners.length > 1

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
          onReset={resetGame}
          gameActions={
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setAiModalOpen(true)}
                className="btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1.5 border-gold text-gold bg-gold/10 hover:bg-gold hover:text-black font-semibold transition"
                title="Loo või täienda küsimusi tehisintellektiga"
              >
                <Sparkles size={13} />
                <span>Loo AI-ga</span>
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
              update((prev) => ({
                ...prev,
                teams: prev.teams.length > 1 ? prev.teams.slice(0, -1) : prev.teams,
              })),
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

      <div
        id="game-scale-root"
        data-display-font={activeFont}
        style={{ '--font-display': activeFontFamily } as React.CSSProperties}
        className={`relative transition-all duration-200 ${
          showStrikeOverlay ? 'animate-[shake_0.4s_ease-in-out]' : ''
        }`}
      >
        <h1 className="font-display text-center text-3xl md:text-5xl font-black text-gold mb-3 tracking-[0.1em]">
          {t('game_roosidesoda').toUpperCase()}
        </h1>

        {!round ? (
          <div className="text-center py-16 space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-gold/10 border border-gold/30 flex items-center justify-center text-gold">
              <Trophy size={28} />
            </div>
            <p className="font-display text-3xl text-gold">{t('gameComplete')}</p>
            {winners.length > 0 && (
              <p className="text-xl text-white">
                {isTie ? 'Viik' : t('winner')}:{' '}
                <span className="text-gold font-black">{winners.map((w) => w.name).join(' · ')}</span>{' '}
                <span className="tabular-nums text-white/70">({topScore} p)</span>
              </p>
            )}
            {isHost && (
              <button type="button" onClick={resetGame} className="btn-gold">
                {t('playAgain')}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Round Title & Multiplier */}
            <div className="text-center mb-5">
              <div className="font-display text-xl md:text-2xl text-gold/90 font-bold flex items-center justify-center gap-3 flex-wrap">
                <span>{round.title}</span>
                <span className="text-xs font-mono font-bold uppercase tracking-[0.18em] text-gold/80">
                  {round.multiplier || 1}× punktid
                </span>
                {(round.multiplier || 1) >= 3 && (
                  <span className="text-[11px] uppercase font-bold tracking-[0.18em] text-accent-red">
                    Kolmekordne
                  </span>
                )}
                {state.suddenDeath && (
                  <span className="text-[11px] uppercase font-bold tracking-[0.18em] text-rose-400">
                    Äkksurm
                  </span>
                )}
              </div>

              {/* Question Text or Host Oral Prompt */}
              {!isHost && state.hideQuestionFromTv ? (
                <div className="py-4 px-6 rounded-xl bg-black/35 border border-white/10 max-w-xl mx-auto mt-3">
                  <p className="text-gold/85 font-display text-lg sm:text-xl font-bold">
                    Saatejuht esitab küsimuse suuliselt...
                  </p>
                </div>
              ) : (
                <p className="text-white text-lg md:text-2xl mt-2.5 max-w-2xl mx-auto font-semibold leading-snug">
                  {round.question}
                </p>
              )}

              <p className="text-white/40 text-xs mt-2 font-mono tabular-nums">
                Voor {currentRoundIdx + 1} / {rounds.length}
              </p>
            </div>

            {/* HOST SOUNDBOARD BAR */}
            {isHost && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 p-2 rounded-2xl bg-black/40 border border-white/10 mb-5 max-w-2xl mx-auto shadow-inner">
                <span className="text-[10px] uppercase font-bold text-gold/60 px-2 tracking-wider">
                  Helipult:
                </span>
                <button
                  type="button"
                  onClick={() => triggerSoundFx('applause')}
                  className="btn-outline text-xs !py-1 !px-2.5 flex items-center gap-1 hover:border-gold hover:text-gold"
                  title="Publiku ovatsioon (Kiirklahv: A)"
                >
                  <span>👏</span>
                  <span>Aplaus</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerSoundFx('drumroll')}
                  className="btn-outline text-xs !py-1 !px-2.5 flex items-center gap-1 hover:border-gold hover:text-gold"
                  title="Pinge enne avamist (Kiirklahv: D)"
                >
                  <span>🥁</span>
                  <span>Põrin</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerSoundFx('ding')}
                  className="btn-outline text-xs !py-1 !px-2.5 flex items-center gap-1 hover:border-accent-cyan hover:text-accent-cyan"
                  title="Kell"
                >
                  <span>🔔</span>
                  <span>Kell</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerSoundFx('buzz')}
                  className="btn-outline text-xs !py-1 !px-2.5 flex items-center gap-1 border-accent-red/40 text-accent-red hover:bg-accent-red/10"
                  title="Vale vastuse signaal"
                >
                  <span>✕</span>
                  <span>Buzzer</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerSoundFx('victory')}
                  className="btn-outline text-xs !py-1 !px-2.5 flex items-center gap-1 border-gold/40 text-gold hover:bg-gold/10"
                  title="Võidufanfaar"
                >
                  <span>🎺</span>
                  <span>Fanfaar</span>
                </button>
                <button
                  type="button"
                  onClick={triggerDuplicateAlert}
                  className="btn-outline text-xs !py-1 !px-2.5 flex items-center gap-1 border-amber-500/50 text-amber-300 hover:bg-amber-500/10 font-bold"
                  title="Korduv / Juba öeldud vastus (Kiirklahv: J)"
                >
                  <span>⚠️</span>
                  <span>Juba laual!</span>
                </button>
              </div>
            )}

            {/* FACE-OFF BANNER */}
            {roundPhase === 'faceoff' && (
              <div className="mb-6 p-4 md:p-5 rounded-2xl bg-[#0d1626] border border-gold/40 text-center max-w-3xl mx-auto">
                <div className="inline-flex items-center gap-1.5 text-gold font-display font-bold text-xs uppercase tracking-[0.2em] mb-1">
                  <Flame size={13} className="text-amber-400" />
                  <span>Vooru algusduell</span>
                </div>
                <h3 className="text-xl md:text-2xl font-display font-black text-white mt-1">
                  Mõlema meeskonna esindajad laua juurde
                </h3>
                <p className="text-white/60 text-xs sm:text-sm mt-1 max-w-xl mx-auto">
                  Kiirem nupuvajutaja vastab esimesena. Kõrgema vastuse pakkuja otsustab: mängime ise või anname vastastele.
                </p>

                {typeof state.faceoffBuzzerTeam === 'number' && (
                  <div className="my-3 py-3 px-6 rounded-xl bg-amber-500/15 border border-gold/60 text-gold font-display font-black text-lg md:text-2xl max-w-xl mx-auto">
                    {teams[state.faceoffBuzzerTeam]?.name} vajutas esimesena!
                    {state.faceoffBuzzerName && (
                      <div className="text-xs font-sans font-medium text-white/80 mt-1">
                        Mängija: <span className="text-amber-200 font-bold">{state.faceoffBuzzerName}</span>
                      </div>
                    )}
                  </div>
                )}

                {isHost && (
                  <div className="mt-4 pt-3 border-t border-white/10 space-y-3">
                    <div className="text-xs font-bold text-gold uppercase tracking-wider">
                      {state.faceoffWinner !== null && state.faceoffWinner !== undefined
                        ? `Valitud duelli võitja: ${teams[state.faceoffWinner]?.name}`
                        : 'Vali duelli võitnud meeskond (või klahvid Z / X):'}
                    </div>
                    <div className="flex flex-wrap justify-center gap-2">
                      {teams.map((tm, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setFaceoffWinner(idx)}
                          className={`px-4 py-2 rounded-xl text-xs font-bold transition border ${
                            state.faceoffWinner === idx
                              ? 'bg-gold text-black border-gold shadow-md'
                              : 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                          }`}
                        >
                          {tm.name} võitis duelli ({idx === 0 ? 'Klahv Z' : 'Klahv X'})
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
                        className="btn-outline text-xs !py-1.5 !px-3 text-white/60 border-white/20 hover:text-white"
                        title="Lähtesta nupuvajutus ja luba mängijatel uuesti vajutada"
                      >
                        <RotateCcw size={12} className="inline mr-1" />
                        Lähtesta nupp
                      </button>
                    </div>

                    {state.faceoffWinner !== null && state.faceoffWinner !== undefined && (
                      <div className="flex flex-wrap justify-center gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => chooseFaceoffAction(true)}
                          className="btn-gold text-xs !py-2 !px-4 flex items-center gap-1.5 font-bold shadow-lg"
                        >
                          <Check size={14} />
                          <span>Mängime ise ({teams[state.faceoffWinner]?.name})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => chooseFaceoffAction(false)}
                          className="btn-outline text-xs !py-2 !px-4 flex items-center gap-1.5 border-cyan-400/50 text-cyan-300 hover:bg-cyan-500/10 font-bold"
                        >
                          <SkipForward size={14} />
                          <span>Anname vastastele ({teams[state.faceoffWinner === 0 ? 1 : 0]?.name})</span>
                        </button>
                      </div>
                    )}

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => update({ roundPhase: 'main' })}
                        className="text-[11px] text-white/40 hover:text-white underline"
                      >
                        Jäta duell vahele ja alusta vooru otse
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STEAL PHASE BANNER */}
            {roundPhase === 'steal' && (
              <div className="mb-6 p-4 md:p-5 rounded-2xl bg-[#1a1109] border border-amber-500/50 text-center max-w-3xl mx-auto">
                <div className="inline-flex items-center gap-1.5 text-amber-300 font-display font-bold text-xs uppercase tracking-[0.2em] mb-1">
                  <Zap size={13} />
                  <span>Varastamise võimalus</span>
                </div>
                <h3 className="text-2xl md:text-3xl font-display font-black text-white mt-1">
                  Meeskond <span className="text-amber-300">{teams[stealTeam]?.name}</span> võib panga ({bank} p) varastada
                </h3>
                <p className="text-white/65 text-xs sm:text-sm mt-1 max-w-xl mx-auto">
                  Esialgne tiim sai 3 viga. Vastased saavad ühe võimaluse pakkuda avamata vastust ja võita kogu panga.
                </p>

                {isHost && (
                  <div className="flex flex-wrap justify-center gap-2.5 mt-4 pt-3 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => resolveSteal(true)}
                      className="btn-gold !bg-emerald-500 hover:!bg-emerald-400 !text-black font-bold text-xs sm:text-sm !py-2 !px-4 flex items-center gap-1.5"
                    >
                      <Check size={15} />
                      <span>Vargus õnnestus (+{bank} p)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => resolveSteal(false)}
                      className="btn-outline border-accent-red/60 text-accent-red hover:bg-accent-red/15 font-bold text-xs sm:text-sm !py-2 !px-4 flex items-center gap-1.5"
                    >
                      <X size={15} />
                      <span>Vargus ebaõnnestus ({teams[activeTeam]?.name})</span>
                    </button>
                    <button
                      type="button"
                      onClick={cancelSteal}
                      className="btn-outline text-xs !py-2 !px-3 text-white/55 border-white/15"
                    >
                      Tühista
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* TURN TIMER BAR */}
            {turnTimer?.running && (
              <div className="max-w-md mx-auto mb-6 p-3 rounded-xl bg-black/45 border border-white/15 space-y-2 text-center">
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="text-gold font-bold flex items-center gap-1.5">
                    <Clock size={14} />
                    <span>Vastamisaeg</span>
                  </span>
                  <span className={`font-mono font-black text-lg tabular-nums ${timerRemaining !== null && timerRemaining <= 3 ? 'text-accent-red' : 'text-gold'}`}>
                    {timerRemaining !== null ? `${timerRemaining}s` : `${turnTimer.seconds}s`}
                  </span>
                  {isHost && (
                    <button
                      type="button"
                      onClick={stopTurnTimer}
                      className="text-white/50 hover:text-white text-xs underline"
                    >
                      Peata
                    </button>
                  )}
                </div>
                <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 rounded-full ${
                      timerRemaining !== null && timerRemaining <= 3
                        ? 'bg-accent-red'
                        : 'bg-gold'
                    }`}
                    style={{
                      width: timerRemaining !== null
                        ? `${(timerRemaining / turnTimer.seconds) * 100}%`
                        : '100%',
                    }}
                  />
                </div>
              </div>
            )}

            {/* BANK DISPLAY WITH FLOATING POINTS */}
            <div className="flex justify-center mb-6 relative">
              {state.lastBankAdded && (
                <div
                  key={state.lastBankAdded.at}
                  className="floating-score-badge absolute -top-7 left-1/2 -translate-x-1/2 z-20 font-display font-black text-2xl text-emerald-300 tabular-nums"
                >
                  +{state.lastBankAdded.amount}
                </div>
              )}
              <div className={`px-10 py-3.5 text-center rounded-2xl border border-gold/40 bg-[#0d1626] transition-opacity ${
                animatingBank ? 'opacity-50' : ''
              }`}>
                <div className="text-gold/65 text-[11px] uppercase tracking-[0.22em] mb-0.5">{t('bank')}</div>
                <div className="font-display text-5xl md:text-6xl font-black text-gold tabular-nums">
                  {animatingBank ? 0 : bank}
                </div>
              </div>
            </div>

            {/* 3D FLIP ANSWERS BOARD */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-7 max-w-3xl mx-auto">
              {round.answers.map((ans, idx) => {
                const isRevealed = revealed.includes(idx)
                const isCuriosity = !isRevealed && (state.revealedCuriosity || []).includes(idx)
                const isTopAnswer = idx === 0

                return (
                  <div
                    key={idx}
                    className="relative group min-h-[72px] [perspective:1000px]"
                  >
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() => reveal(idx)}
                      className={`w-full h-full flex items-center justify-between px-5 py-3.5 rounded-2xl border-2 text-left transition-all duration-300 shadow-lg ${
                        isRevealed
                          ? 'bg-gradient-to-r from-emerald-900/90 via-emerald-800/80 to-blue-900/90 border-emerald-400/80 shadow-emerald-950/50 scale-[1.01]'
                          : isCuriosity
                          ? 'bg-gradient-to-r from-purple-950/80 to-slate-900/80 border-purple-400/50 opacity-90'
                          : 'bg-gradient-to-br from-[#0a1426] via-[#10203e] to-[#0a1426] border-gold/40 hover:border-gold hover:shadow-[0_0_20px_rgba(223,179,66,0.3)] cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 pr-2">
                        {isRevealed ? (
                          <div className="flex items-center gap-2 truncate">
                            <span className="font-display font-black text-lg md:text-2xl uppercase tracking-wider text-white drop-shadow-md truncate">
                              {ans.text}
                            </span>
                            {isTopAnswer && (
                              <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-amber-400 text-black uppercase tracking-wider shadow shrink-0">
                                ★ TOP 1
                              </span>
                            )}
                          </div>
                        ) : isCuriosity ? (
                          <div className="flex items-center gap-2 truncate">
                            <span className="font-display font-bold text-base md:text-xl uppercase text-amber-200/90 italic truncate">
                              {ans.text}
                            </span>
                            <span className="text-[9px] uppercase font-mono px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-200 border border-purple-400/30 shrink-0">
                              laualt avatud
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-3">
                            <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-b from-amber-300 via-gold to-amber-600 text-bg font-display font-black text-xl shadow-md border border-white/20">
                              {idx + 1}
                            </span>
                            {isHost && (
                              <span className="text-xs text-white/35 font-medium truncate max-w-[180px] sm:max-w-xs group-hover:text-gold/70 transition">
                                {ans.text} ({ans.points}p)
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        {isRevealed ? (
                          <div className="flex items-center gap-2">
                            {isHost && (
                              <span className="text-[10px] text-white/40 uppercase tracking-widest font-sans opacity-0 group-hover:opacity-100 transition-opacity">
                                (peida)
                              </span>
                            )}
                            <span className="inline-flex items-center justify-center px-3.5 py-1 rounded-xl bg-black/60 border border-gold/50 font-display font-black text-gold text-2xl md:text-3xl tabular-nums shadow-inner">
                              {ans.points * (round.multiplier || 1)}
                            </span>
                          </div>
                        ) : isCuriosity ? (
                          <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-lg bg-black/40 border border-white/10 font-mono text-white/60 text-lg tabular-nums">
                            {ans.points * (round.multiplier || 1)}
                          </span>
                        ) : (
                          <span className="text-white/10 font-display font-bold text-xl">--</span>
                        )}
                      </div>
                    </button>
                  </div>
                )
              })}
            </div>

            {/* STRIKES DISPLAY */}
            <div className="flex justify-center gap-4 mb-6">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className={`w-14 h-14 md:w-16 md:h-16 rounded-full border-2 flex items-center justify-center text-3xl font-black transition-all ${
                    i < strikes
                      ? 'border-accent-red bg-accent-red/25 text-accent-red shadow-[0_0_24px_rgba(230,46,77,0.55)] scale-110'
                      : 'border-white/20 text-white/15'
                  }`}
                >
                  {i < strikes ? '✕' : ''}
                </div>
              ))}
            </div>

            {/* HOST CONTROLS BAR */}
            {isHost && (
              <div className="space-y-4 mb-8">
                <div className="flex flex-wrap justify-center items-center gap-2">
                  {/* Strike controls */}
                  <div className="flex rounded-xl overflow-hidden shadow-sm">
                    <button
                      type="button"
                      onClick={addStrike}
                      className="bg-accent-red/10 border-2 border-accent-red/50 text-accent-red hover:bg-accent-red hover:text-white px-4 py-2 font-bold uppercase tracking-wider transition-colors"
                      title="Lisa viga (Kiirklahv: TÜHIK)"
                    >
                      {t('strike')} ✕
                    </button>
                    {strikes > 0 && (
                      <button
                        type="button"
                        onClick={removeStrike}
                        title="Eemalda strike (Shift+Tühik)"
                        className="bg-accent-red/10 border-2 border-l-0 border-accent-red/50 text-accent-red hover:bg-accent-red hover:text-white px-3 py-2 transition-colors font-bold"
                      >
                        -1
                      </button>
                    )}
                  </div>

                  {/* Turn timer quick buttons */}
                  <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/10">
                    <button
                      type="button"
                      onClick={() => startTurnTimer(5)}
                      className="btn-outline text-xs !py-1.5 !px-2.5 flex items-center gap-1 hover:border-gold hover:text-gold"
                      title="Käivita 5-sekundiline vastamisaeg (Kiirklahv: T)"
                    >
                      <Clock size={12} />
                      <span>5s kell</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startTurnTimer(10)}
                      className="btn-outline text-xs !py-1.5 !px-2.5 flex items-center gap-1 hover:border-gold hover:text-gold"
                      title="Käivita 10-sekundiline vastamisaeg (Shift+T)"
                    >
                      <Clock size={12} />
                      <span>10s kell</span>
                    </button>
                  </div>

                  {/* Bank & Steal controls */}
                  <button
                    type="button"
                    disabled={bank === 0 || Boolean(animatingBank)}
                    onClick={awardBank}
                    className="btn-gold flex items-center gap-2 disabled:opacity-40"
                    title="Anna pank aktiivsele tiimile (Kiirklahv: B)"
                  >
                    <Banknote size={16} /> {t('awardBank')} ({teams[activeTeam]?.name})
                  </button>

                  <button
                    type="button"
                    onClick={() => update({
                      roundPhase: roundPhase === 'steal' ? 'main' : 'steal',
                      stealTeam: activeTeam === 0 ? 1 : 0,
                    })}
                    className="btn-outline flex items-center gap-1.5 border-amber-500/50 text-amber-300 hover:bg-amber-500/10"
                    title="Käivita varastamise võimalus vastastele"
                  >
                    <Zap size={14} />
                    <span>{roundPhase === 'steal' ? 'Lõpeta vargus' : 'Varastamine'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={startFaceoff}
                    className="btn-outline flex items-center gap-1 text-gold/80 hover:text-gold"
                    title="Alusta vooru algusduelli"
                  >
                    <Flame size={14} />
                    <span>Algusduell</span>
                  </button>

                  <button
                    type="button"
                    onClick={revealRemaining}
                    className="btn-outline flex items-center gap-1.5 border-purple-400/50 text-purple-200 hover:bg-purple-500/10 font-medium text-xs"
                    title="Ava kõik vastused mida tiimid ei arvanud ära (Kiirklahv: O)"
                  >
                    <span>👁️</span>
                    <span>Mis veel oli?</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => update({ hideQuestionFromTv: !state.hideQuestionFromTv })}
                    className={`btn-outline flex items-center gap-1 text-xs ${
                      state.hideQuestionFromTv ? 'border-amber-400 text-amber-300 bg-amber-500/10' : 'text-white/60'
                    }`}
                    title="Peida küsimus telerist kuni oled selle suuliselt ette lugenud"
                  >
                    <span>{state.hideQuestionFromTv ? '❓ Küsimus peidus' : '👁️ Küsimus näha'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => update({ suddenDeath: !state.suddenDeath })}
                    className={`btn-outline flex items-center gap-1 text-xs ${
                      state.suddenDeath ? 'border-accent-red text-accent-red bg-accent-red/15 font-bold' : 'text-white/60'
                    }`}
                    title="Lülita sisse äkksurm (viigi lahendamiseks)"
                  >
                    <span>☠️ Äkksurm</span>
                  </button>

                  <button type="button" onClick={switchTeam} className="btn-outline" title="Kiirklahv: S">
                    {t('switchTeam')}
                  </button>

                  <button
                    type="button"
                    disabled={currentRoundIdx <= 0}
                    onClick={prevRound}
                    className="btn-outline text-sm disabled:opacity-35"
                  >
                    ◄ {t('round')}
                  </button>
                  <button
                    type="button"
                    disabled={currentRoundIdx >= rounds.length - 1}
                    onClick={nextRound}
                    className="btn-outline flex items-center gap-1 disabled:opacity-35"
                  >
                    {t('round')} ► <SkipForward size={14} />
                  </button>

                  {currentRoundIdx === rounds.length - 1 && packData.finalRound && (
                    <button 
                      type="button" 
                      onClick={() => update({ finalPhase: 'intro' })} 
                      className="btn-gold flex items-center gap-1.5 ml-2 shadow-gold font-bold"
                    >
                      <Sparkles size={14} />
                      <span>SUUR FINAAL</span>
                      <SkipForward size={14} />
                    </button>
                  )}
                </div>

                {/* Host Quick Shortcuts Legend */}
                <div className="text-[11px] text-white/40 flex items-center justify-center gap-3 flex-wrap">
                  <span>Kiirklahvid:</span>
                  <span className="font-mono text-white/60"><kbd className="bg-white/10 px-1 rounded">Tühik</kbd> = Strike</span>
                  <span className="font-mono text-white/60"><kbd className="bg-white/10 px-1 rounded">1..{round.answers.length}</kbd> = Ava</span>
                  <span className="font-mono text-white/60"><kbd className="bg-white/10 px-1 rounded">O</kbd> = Mis veel oli</span>
                  <span className="font-mono text-white/60"><kbd className="bg-white/10 px-1 rounded">B</kbd> = Pank</span>
                  <span className="font-mono text-white/60"><kbd className="bg-white/10 px-1 rounded">T</kbd> = 5s Kell</span>
                  <span className="font-mono text-white/60"><kbd className="bg-white/10 px-1 rounded">Z / X</kbd> = Duell</span>
                  <span className="font-mono text-white/60"><kbd className="bg-white/10 px-1 rounded">J</kbd> = Juba öeldud</span>
                  <span className="font-mono text-white/60"><kbd className="bg-white/10 px-1 rounded">A</kbd> = Aplaus</span>
                  <span className="font-mono text-white/60"><kbd className="bg-white/10 px-1 rounded">M</kbd> = Muusika</span>
                </div>
              </div>
            )}

            {/* TEAMS SCOREBOARD */}
            <div className="grid grid-cols-2 gap-4 max-w-xl mx-auto">
              {teams.map((team, i) => (
                <div
                  key={i}
                  className={`card-panel p-4 text-center border transition-colors bg-[#0d1626] ${
                    i === activeTeam ? 'border-gold/70' : 'border-white/[0.08] opacity-85'
                  } ${pulseTeam === i ? 'score-pulse' : ''}`}
                >
                  {isHost ? (
                    <input
                      className="bg-transparent text-center font-display text-gold text-lg font-bold border-b border-gold/30 focus:outline-none w-full max-w-[150px] mx-auto"
                      value={team.name}
                      onChange={(e) => renameTeam(i, e.target.value)}
                    />
                  ) : (
                    <div className="font-display text-gold text-lg font-bold">{team.name}</div>
                  )}
                  <div className="text-4xl md:text-5xl font-display font-black mt-1 tabular-nums">
                    {team.score}
                  </div>
                  {isHost && (
                    <div className="flex justify-center gap-2 mt-2">
                      <button
                        type="button"
                        onClick={() => adjustScore(i, -10)}
                        className="p-1 rounded-full border border-white/20 hover:border-accent-red"
                      >
                        <Minus size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustScore(i, 10)}
                        className="p-1 rounded-full border border-white/20 hover:border-accent-green"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  )}
                  {i === activeTeam && (
                    <div className="text-xs text-gold/70 mt-1 uppercase tracking-wider">{t('activeTeam')}</div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* STRIKE OVERLAY */}
      {showStrikeOverlay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs pointer-events-none">
          <div className="flex items-center gap-5 text-accent-red text-8xl md:text-[10rem] font-black">
            {Array.from({ length: Math.min(Math.max(strikes, 1), 3) }).map((_, i) => (
              <span key={i}>✕</span>
            ))}
          </div>
        </div>
      )}

      {/* DUPLICATE ANSWER OVERLAY */}
      {state.duplicateAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm pointer-events-none">
          <div className="card-panel p-8 max-w-xl mx-4 text-center border border-accent-red/70 bg-[#1a0b10] shadow-2xl">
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
          update({
            packData: { rounds: data.rounds, finalRound: data.finalRound },
            currentRoundIdx: 0,
            activeTeam: 0,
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
              <div key={rIdx} className="p-3.5 rounded-xl bg-slate-900/80 border border-gold/30 space-y-2">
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
                      className="p-1.5 rounded-lg bg-slate-950/60 border border-white/5 text-[11px] flex items-center justify-between"
                    >
                      <span className="text-white/90">
                        {aIdx + 1}. {ans.text}
                      </span>
                      <span className="font-mono font-bold text-amber-400">{ans.points}p</span>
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
            className="card-panel p-6 max-w-sm w-full text-center relative border-white/15 bg-[#0d1626] shadow-2xl"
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
