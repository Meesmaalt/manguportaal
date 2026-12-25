import { initialFlex } from '@/games/uno-flex/rules'

/** Shared initial game state factory used by both PackSelect and Gallery. */
export function buildInitialState(gameType: string, packData: any, code: string) {
  switch (gameType) {
    case 'kuldvillak':
      return {
        teams: [
          { name: 'Meeskond 1', score: 0 },
          { name: 'Meeskond 2', score: 0 },
        ],
        disabledCards: [],
        currentQuestion: null,
        showAnswer: false,
        packData,
        code,
        buzzEnabled: true,
        showBuzzQr: false,
        buzz: null,
        finalPhase: 'none',
        finalWagers: [0, 0],
      }
    case 'roosidesoda':
      return {
        teams: [
          { name: 'Meeskond 1', score: 0 },
          { name: 'Meeskond 2', score: 0 },
        ],
        currentRoundIdx: 0,
        revealed: [],
        revealedCuriosity: [],
        strikes: 0,
        bank: 0,
        activeTeam: 0,
        roundPhase: 'main',
        buzzEnabled: true,
        hostBeat: Date.now(),
        packData,
        code,
      }
    case 'sonaseletus': {
      const words = [...(packData?.words || [])].sort(() => Math.random() - 0.5)
      return {
        teams: [
          { name: 'Tiim 1', score: 0 },
          { name: 'Tiim 2', score: 0 },
        ],
        activeTeam: 0,
        words,
        wordIndex: 0,
        roundSeconds: packData?.roundSeconds || 60,
        timeLeft: packData?.roundSeconds || 60,
        running: false,
        packData,
        code,
      }
    }
    case 'ma_ei_ole_kunagi':
      return {
        players: [
          { name: 'Mängija 1', lives: 3 },
          { name: 'Mängija 2', lives: 3 },
          { name: 'Mängija 3', lives: 3 },
        ],
        statements: packData?.statements || [],
        index: 0,
        packData,
        code,
      }
    case 'viimane_pusti': {
      const lives = packData?.startingLives || 3
      return {
        players: [
          { name: 'Mängija 1', lives, standing: true },
          { name: 'Mängija 2', lives, standing: true },
          { name: 'Mängija 3', lives, standing: true },
        ],
        statements: packData?.statements || [],
        index: 0,
        startingLives: lives,
        packData,
        code,
      }
    }
    case 'tode_voi_tegu':
      return {
        players: [{ name: 'Mängija 1' }, { name: 'Mängija 2' }, { name: 'Mängija 3' }],
        currentPlayer: 0,
        truths: packData?.truths || [],
        dares: packData?.dares || [],
        currentCard: null,
        packData,
        code,
      }
    case 'blitz':
      return {
        phase: 'lobby',
        players: [],
        questions: packData?.questions || [],
        qIndex: 0,
        secondsPerQuestion: packData?.secondsPerQuestion || 20,
        pointsMax: packData?.pointsMax || 1000,
        answers: {},
        lastRoundPoints: {},
        revealSeconds: packData?.revealSeconds ?? 5,
        shuffleOnStart: packData?.shuffleOnStart !== false,
        preCountdownSeconds: packData?.preCountdownSeconds ?? 3,
        teamsEnabled: !!packData?.teamsEnabled,
        code,
        packData,
      }
    case 'uno_flex':
      return initialFlex(
        code,
        crypto.randomUUID(),
        [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()],
        packData?.startHand || 7
      )
    case 'kinnistu_deal': {
      const tok = () => Math.random().toString(36).slice(2, 10)
      return {
        players: [
          { token: tok(), name: 'Mängija 1', hand: [], bank: [], props: {} },
          { token: tok(), name: 'Mängija 2', hand: [], bank: [], props: {} },
          { token: tok(), name: 'Mängija 3', hand: [], bank: [], props: {} },
        ],
        deck: [],
        discard: [],
        current: 0,
        playsLeft: 0,
        phase: 'lobby',
        log: [],
        code,
        packData: {
          winSets: packData?.winSets || 3,
          startHand: packData?.startHand || 5,
          theme: packData?.theme || 'classic',
        },
      }
    }
    case 'miljonar': {
      const qs = Array.isArray(packData?.questions) ? packData.questions : []
      const backupQs = Array.isArray(packData?.backupQuestions) ? packData.backupQuestions : []
      return {
        phase: 'lobby',
        contestant: { name: 'Mängija 1' },
        questions: qs,
        backupQuestions: backupQs,
        currentTierIndex: 0,
        lifelines: {
          fifty_fifty: true,
          ask_audience: true,
          phone_friend: true,
          switch_question: true,
        },
        selectedChoice: null,
        isLocked: false,
        eliminatedChoices: [],
        accumulatedBank: 0,
        guaranteedBank: 0,
        musicEnabled: true,
        sfxEnabled: true,
        audienceVotes: {},
        audienceStats: null,
        phoneTimer: null,
        contestantHistory: [],
        code,
        packData,
      }
    }
    default:
      return { packData, code }
  }
}
