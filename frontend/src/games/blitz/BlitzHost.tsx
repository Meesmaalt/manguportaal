import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { BlitzState } from './types'
import { CHOICE_COLORS, sortedPlayers } from './types'
import {
  startQuestion,
  openQuestion,
  reveal,
  nextQuestion,
  removePlayer,
  restartQuiz,
  skipQuestionVoid,
  toggleTeams,
  setCaptain,
  setPlayerTeam,
  teamTotals,
  startWarmup,
  continueAfterMidboard,
  jumpToQuestion,
  setPowerUpsEnabled,
  setQuestionLimit,
  setRequireReady,
  refillPowerUps,
  allPlayersReady,
  normalizeBlitzState,
} from './logic'
import SessionCodeBadge from '@/components/SessionCodeBadge'
import GameToolbar from '@/components/GameToolbar'
import { appUrl } from '@/lib/config'
import { playFx } from '@/lib/audio'
import {
  Tv,
  ExternalLink,
  Play,
  SkipForward,
  Eye,
  Trophy,
  UserMinus,
  Copy,
  Check,
  Sparkles,
  Layers,
  ChevronDown,
  ChevronUp,
  FileText,
  X,
  Download,
} from 'lucide-react'
import BilingualText from '@/components/BilingualText'
import BlitzPackEditor from './BlitzPackEditor'
import { BLITZ_ANSWER_STYLE } from './BlitzStage'
import {
  BLITZ_KAHOOT_SHOWCASE_QUESTIONS,
  BLITZ_CLASSIC_QUESTIONS,
  BLITZ_PARTY_QUESTIONS,
  BLITZ_WEDDING_QUESTIONS,
  BLITZ_OFFICE_QUESTIONS,
  BLITZ_KIDS_QUESTIONS,
} from './classicQuestions'

type Props = {
  state: BlitzState
  update: (p: Partial<BlitzState> | ((s: BlitzState) => BlitzState)) => void
  sessionCode?: string
  isHost?: boolean
}

export default function BlitzHost({ state: rawState, update, sessionCode, isHost = true }: Props) {
  const state = normalizeBlitzState(rawState) || rawState
  const code = sessionCode || state.code || ''
  const [copied, setCopied] = useState(false)
  const [copiedResults, setCopiedResults] = useState(false)
  const [confirmVoid, setConfirmVoid] = useState(false)
  const [listOpen, setListOpen] = useState(true)
  const [soundOk, setSoundOk] = useState(false)
  const [tvOpened, setTvOpened] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)

  const questions = state.questions || []
  const players = state.players || []
  const answers = state.answers || {}
  const lastRoundPoints = state.lastRoundPoints || {}
  const q = questions[state.qIndex]
  const answered = Object.keys(answers).length
  const ranked = useMemo(() => sortedPlayers(state.players || []), [state.players])
  const teams = useMemo(() => teamTotals(state), [state])
  const currentDuration = q?.timeLimit || state.secondsPerQuestion || 20
  const revealTriggeredRef = useRef<string | null>(null)
  const prevPhaseRef = useRef<BlitzState['phase']>(state.phase)

  // Reset inline void confirm when phase or question changes
  useEffect(() => {
    setConfirmVoid(false)
  }, [state.phase, state.qIndex])

  // Podium drumroll only on transition into podium
  useEffect(() => {
    const prev = prevPhaseRef.current
    prevPhaseRef.current = state.phase
    if (state.phase === 'podium' && prev !== 'podium') {
      playFx('drumroll', { prefer: 'blitz_podium' })
    }
  }, [state.phase])

  const remaining = useCountdown(
    state.phase === 'question' ? state.questionStartedAt : undefined,
    currentDuration
  )
  const revealLeft = useCountdown(
    state.phase === 'reveal' ? state.revealStartedAt : undefined,
    state.revealSeconds || 0
  )
  const cdLeft = useCountdown(
    state.phase === 'countdown' ? state.countdownStartedAt : undefined,
    state.preCountdownSeconds ?? 3
  )

  const questionKey = `${state.qIndex}-${state.questionStartedAt || 0}`

  // Reset reveal guard when a new question starts
  useEffect(() => {
    if (state.phase !== 'question') {
      revealTriggeredRef.current = null
    }
  }, [state.phase, state.qIndex])

  // 3-2-1 → open question
  useEffect(() => {
    if (!isHost || state.phase !== 'countdown' || cdLeft == null) return
    if (cdLeft <= 0) {
      playFx('jingle', { prefer: 'blitz_countdown' })
      update((s) => openQuestion(s))
    }
  }, [cdLeft, state.phase, isHost]) // eslint-disable-line

  // Auto-close question when timer hits 0
  useEffect(() => {
    if (!isHost || state.phase !== 'question' || remaining == null) return
    if (remaining <= 0 && revealTriggeredRef.current !== questionKey) {
      revealTriggeredRef.current = questionKey
      playFx('reveal')
      update((s) => reveal(s))
    }
  }, [remaining, state.phase, isHost, questionKey]) // eslint-disable-line

  // All players answered → close early
  useEffect(() => {
    if (!isHost || state.phase !== 'question') return
    if (players.length < 1) return
    if (answered >= players.length && answered > 0 && revealTriggeredRef.current !== questionKey) {
      revealTriggeredRef.current = questionKey
      playFx('reveal')
      update((s) => {
        if (s.phase !== 'question') return s
        const ans = s.answers || {}
        const pl = s.players || []
        if (Object.keys(ans).length < pl.length) return s
        return reveal(s)
      })
    }
  }, [answered, players.length, state.phase, isHost, questionKey]) // eslint-disable-line

  // Auto-advance after reveal
  useEffect(() => {
    if (!isHost || state.phase !== 'reveal') return
    if (!state.revealSeconds || revealLeft == null) return
    if (revealLeft <= 0) {
      playFx('click')
      update((s) => nextQuestion(s))
    }
  }, [revealLeft, state.phase, isHost, state.revealSeconds]) // eslint-disable-line

  // Mid-board auto continue
  useEffect(() => {
    if (!isHost || state.phase !== 'midboard' || !state.midboardUntil) return
    const ms = state.midboardUntil - Date.now()
    const t = window.setTimeout(() => {
      playFx('click')
      update((s) => continueAfterMidboard(s))
    }, Math.max(500, ms))
    return () => clearTimeout(t)
  }, [state.phase, state.midboardUntil, isHost]) // eslint-disable-line

  // Keyboard shortcuts: Esc closes modal; Space/Enter reveals or advances
  useEffect(() => {
    if (!isHost) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && sheetOpen) {
        setSheetOpen(false)
        return
      }
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') {
        return
      }
      if (e.key === ' ' || e.key === 'Enter') {
        if (state.phase === 'question') {
          e.preventDefault()
          playFx('reveal')
          update((s) => reveal(s))
        } else if (state.phase === 'reveal') {
          e.preventDefault()
          playFx('click')
          update((s) => nextQuestion(s))
        } else if (state.phase === 'midboard') {
          e.preventDefault()
          playFx('click')
          update((s) => continueAfterMidboard(s))
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isHost, sheetOpen, state.phase, update])

  function copyJoin() {
    navigator.clipboard
      .writeText(appUrl(`/blitz/${code}`))
      .then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      })
      .catch(() => {})
  }

  function copyResults() {
    navigator.clipboard
      .writeText(appUrl(`/blitz/${code}/tulemused`))
      .then(() => {
        setCopiedResults(true)
        setTimeout(() => setCopiedResults(false), 2000)
      })
      .catch(() => {})
  }

  function exportCsv() {
    const rows = [['Koht', 'Nimi', 'Punktid', 'Pikim seeria', 'Avatar']]
    let lastScore: number | null = null
    let lastRank = 1
    ranked.forEach((p, i) => {
      const rank = lastScore === p.score ? lastRank : i + 1
      lastScore = p.score
      lastRank = rank
      rows.push([String(rank), p.name, String(p.score), String(p.bestStreak || 0), p.avatar || ''])
    })
    const csv =
      '\uFEFF' + rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `blitz-${code}-tulemused.csv`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const totalAnswersInReveal = useMemo(() => {
    if (!state.lastAnswerDist) return 0
    return Object.values(state.lastAnswerDist).reduce((sum, count) => sum + count, 0)
  }, [state.lastAnswerDist])

  const effectiveCount =
    state.questionLimit && state.questionLimit > 0 && state.questionLimit < questions.length
      ? state.questionLimit
      : questions.length

  const isFinal =
    !state.isWarmup &&
    questions.length > 0 &&
    state.qIndex === questions.length - 1 &&
    state.phase !== 'lobby' &&
    state.phase !== 'podium'

  return (
    <div className="max-w-5xl mx-auto px-2 pb-12 space-y-4">
      {isHost && state.phase !== 'lobby' && <SessionCodeBadge code={code} compact />}
      {isHost && (
        <GameToolbar
          onReset={() => update((s) => restartQuiz(s))}
          extra={
            <div className="flex flex-wrap gap-1.5 items-center">
              {state.phase === 'lobby' && (
                <>
                  <button
                    type="button"
                    className="btn-outline text-xs flex items-center gap-1"
                    disabled={players.length < 1}
                    onClick={() => {
                      playFx('click')
                      update((s) => startWarmup(s))
                    }}
                  >
                    Proovivoor
                  </button>
                  <button
                    type="button"
                    className="btn-gold text-xs flex items-center gap-1"
                    disabled={
                      players.length < 1 ||
                      !questions.length ||
                      (!!state.requireReady && !allPlayersReady(state))
                    }
                    title={
                      players.length < 1 || !questions.length
                        ? 'Vaja küsimusi ja vähemalt 1 mängijat'
                        : state.requireReady && !allPlayersReady(state)
                          ? 'Kõik mängijad peavad olema “valmis”'
                          : 'Alusta mängu'
                    }
                    onClick={() => {
                      playFx('correct', { prefer: 'blitz_correct' })
                      update((s) => startQuestion(s, 0))
                    }}
                  >
                    <Play size={14} /> Alusta
                  </button>
                </>
              )}
              {state.phase === 'question' && (
                <>
                  <button
                    type="button"
                    className="btn-gold text-xs flex items-center gap-1"
                    onClick={() => {
                      playFx('reveal')
                      update((s) => reveal(s))
                    }}
                  >
                    <Eye size={14} /> Sulge & näita
                  </button>
                  {confirmVoid ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="btn-outline text-xs !border-rose-400/70 !text-rose-300"
                        onClick={() => {
                          setConfirmVoid(false)
                          playFx('wrong')
                          update((s) => skipQuestionVoid(s))
                        }}
                      >
                        Kinnita vahelejätmine
                      </button>
                      <button
                        type="button"
                        className="btn-outline text-xs"
                        onClick={() => setConfirmVoid(false)}
                      >
                        Loobu
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn-outline text-xs border-rose-400/40 text-rose-300 hover:bg-rose-500/10"
                      onClick={() => setConfirmVoid(true)}
                    >
                      Jäta vahele
                    </button>
                  )}
                </>
              )}
              {state.phase === 'midboard' && (
                <button
                  type="button"
                  className="btn-gold text-xs"
                  onClick={() => {
                    playFx('click')
                    update((s) => continueAfterMidboard(s))
                  }}
                >
                  Jätka mängu
                </button>
              )}
              {state.phase === 'reveal' && (
                <button
                  type="button"
                  className="btn-gold text-xs flex items-center gap-1"
                  onClick={() => {
                    playFx('click')
                    update((s) => nextQuestion(s))
                  }}
                >
                  <SkipForward size={14} />{' '}
                  {state.isWarmup
                    ? 'Tagasi lobby'
                    : state.suddenDeathActive || state.qIndex + 1 >= questions.length
                      ? 'Poodium'
                      : 'Järgmine'}
                  {state.revealSeconds > 0 && revealLeft != null && revealLeft > 0 && (
                    <span className="opacity-70 tabular-nums">({revealLeft}s)</span>
                  )}
                </button>
              )}
              {state.phase === 'podium' && (
                <button
                  type="button"
                  className="btn-gold text-xs"
                  onClick={() => update((s) => restartQuiz(s))}
                >
                  Uus voor
                </button>
              )}
              <button
                type="button"
                className="btn-outline text-xs flex items-center gap-1"
                onClick={() => setSheetOpen(true)}
                title="Ava küsimuste ja vastuste spikker"
              >
                <FileText size={13} /> Spikker
              </button>
            </div>
          }
        />
      )}

      {/* Title */}
      <div className="text-center py-1">
        <h2 className="font-display text-3xl blitz-logo">BLITZ</h2>
        <p className="text-white/50 text-xs mt-0.5">Kiire viktoriin · õige vastus + kiirus = punktid</p>
        {isFinal && (
          <p className="inline-block mt-2 px-3 py-0.5 rounded-full bg-[#d48a4e]/15 border border-[#d48a4e]/45 text-[#f3dc9a] text-[11px] font-bold uppercase tracking-[0.14em]">
            ★ Viimane küsimus · 2× punktid
          </p>
        )}
      </div>

      {/* LOBBY — spacious full-width cards */}
      {isHost && code && state.phase === 'lobby' && (
        <div className="space-y-4">
          {/* Card 1: Join QR & Quick actions */}
          <div className="card-panel border-[#d48a4e]/25 p-5 flex flex-wrap gap-5 items-center">
            <div className="bg-white p-2 rounded-xl shrink-0 shadow-lg">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(appUrl(`/blitz/${code}`))}`}
                width={112}
                height={112}
                alt="Liitumise QR-kood"
                referrerPolicy="no-referrer"
                className="rounded"
              />
              <p className="text-[11px] text-center text-[#181513] mt-1 font-mono font-bold tracking-widest">
                {code}
              </p>
            </div>
            <div className="flex-1 min-w-[220px] space-y-3">
              <div>
                <p className="text-white font-semibold text-base">Liitumine ja teleriekraan</p>
                <p className="text-sm text-white/55 mt-0.5">
                  Mängijad skannivad QR-koodi või avavad lingi telefonis.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-outline text-xs flex items-center gap-1.5" onClick={copyJoin}>
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? 'Kopeeritud' : 'Kopeeri link'}
                </button>
                <a
                  href={appUrl(`/ekraan/${code}`)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-outline text-xs flex items-center gap-1.5"
                  onClick={() => setTvOpened(true)}
                >
                  <Tv size={13} /> <ExternalLink size={12} /> Ava teler
                </a>
                <button
                  type="button"
                  className="btn-outline text-xs flex items-center gap-1.5 border-[#d48a4e]/35 text-[#f3dc9a] hover:bg-[#d48a4e]/10"
                  onClick={() => setSheetOpen(true)}
                >
                  <FileText size={13} /> Spikker
                </button>
              </div>
              <p className="text-xs text-white/45 tabular-nums">
                {effectiveCount < questions.length
                  ? `Mängitakse ${effectiveCount}/${questions.length} küsimust`
                  : `${questions.length} küsimust`}{' '}
                · {state.secondsPerQuestion}s voor ·{' '}
                {state.revealSeconds ? `auto edasi ${state.revealSeconds}s` : 'käsitsi edasi'} · max{' '}
                {state.pointsMax} p
              </p>
            </div>
          </div>

          {/* Card 2: Settings & Readiness 2-col grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="card-panel border-white/10 p-4 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#d48a4e]">Seaded</p>
              <label className="flex items-center justify-between gap-3 text-xs text-white/75">
                <span>Vooru pikkus (sek)</span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  className="input-field !py-1 !px-2 w-20 text-sm tabular-nums"
                  value={state.secondsPerQuestion}
                  onChange={(e) => {
                    const n = Math.min(120, Math.max(5, Number(e.target.value) || 20))
                    update({ secondsPerQuestion: n })
                  }}
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-xs text-white/75">
                <span>Juhuslik N küsimust (0 = kõik)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  className="input-field !py-1 !px-2 w-20 text-sm tabular-nums"
                  value={state.questionLimit || 0}
                  onChange={(e) => update((s) => setQuestionLimit(s, Number(e.target.value) || 0))}
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-white/75 cursor-pointer">
                <input
                  type="checkbox"
                  checked={(state.revealSeconds ?? 0) > 0}
                  onChange={(e) =>
                    update({ revealSeconds: e.target.checked ? (state.revealSeconds || 5) : 0 })
                  }
                />
                Järgmine küsimus automaatselt
              </label>
              {(state.revealSeconds ?? 0) > 0 && (
                <label className="flex items-center justify-between gap-3 text-xs text-white/65 pl-6">
                  <span>Ooteaeg enne järgmist (sek)</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    className="input-field !py-1 !px-2 w-20 text-sm tabular-nums"
                    value={state.revealSeconds ?? 5}
                    onChange={(e) => {
                      const n = Math.min(30, Math.max(1, Number(e.target.value) || 5))
                      update({ revealSeconds: n })
                    }}
                  />
                </label>
              )}
              <label className="flex items-center gap-2 text-xs text-white/75 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!state.teamsEnabled}
                  onChange={(e) => update((s) => toggleTeams(s, e.target.checked))}
                />
                Meeskonnad (Tiim A / Tiim B)
              </label>
              <label className="flex items-center gap-2 text-xs text-white/75 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.powerUpsEnabled !== false}
                  onChange={(e) => update((s) => setPowerUpsEnabled(s, e.target.checked))}
                />
                Lisavõimalused (50/50, 2×, +5s)
              </label>
              <label className="flex items-center gap-2 text-xs text-white/75 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!state.requireReady}
                  onChange={(e) => update((s) => setRequireReady(s, e.target.checked))}
                />
                Nõua „valmis” märget enne starti
              </label>
              {state.powerUpsEnabled !== false && (
                <button
                  type="button"
                  className="btn-outline text-[11px] !py-1"
                  onClick={() => {
                    playFx('click')
                    update((s) => refillPowerUps(s))
                  }}
                >
                  Taasta kõigile lisavõimalused
                </button>
              )}
            </div>

            <div className="card-panel border-white/10 p-4 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#d48a4e]">Enne starti</p>
              <ul className="space-y-2 text-xs text-white/75">
                <li className="flex items-center gap-2">
                  <span className={questions.length > 0 ? 'text-emerald-400' : 'text-white/30'}>
                    {questions.length > 0 ? '✓' : '○'}
                  </span>
                  Küsimused valmis ({questions.length})
                </li>
                <li className="flex items-center gap-2">
                  <span className={players.length >= 1 ? 'text-emerald-400' : 'text-white/30'}>
                    {players.length >= 1 ? '✓' : '○'}
                  </span>
                  Mängijad liitunud ({players.length})
                </li>
                <li className="flex items-center gap-2">
                  <span className={tvOpened ? 'text-emerald-400' : 'text-white/30'}>
                    {tvOpened ? '✓' : '○'}
                  </span>
                  {tvOpened ? (
                    <span>Teleriekraan avatud</span>
                  ) : (
                    <a
                      href={appUrl(`/ekraan/${code}`)}
                      target="_blank"
                      rel="noreferrer"
                      className="underline decoration-white/30 hover:text-[#f3dc9a]"
                      onClick={() => setTvOpened(true)}
                    >
                      Ava teleriekraan
                    </a>
                  )}
                </li>
                <li className="flex items-center gap-2">
                  <span className={soundOk ? 'text-emerald-400' : 'text-white/30'}>
                    {soundOk ? '✓' : '○'}
                  </span>
                  {soundOk ? (
                    <span>Heli testitud</span>
                  ) : (
                    <button
                      type="button"
                      className="underline decoration-white/30 hover:text-[#f3dc9a]"
                      onClick={() => {
                        playFx('jingle', { prefer: 'blitz_countdown' })
                        setSoundOk(true)
                      }}
                    >
                      Testi heli
                    </button>
                  )}
                </li>
                {state.requireReady && (
                  <li className="flex items-center gap-2">
                    <span className={allPlayersReady(state) ? 'text-emerald-400' : 'text-white/30'}>
                      {allPlayersReady(state) ? '✓' : '○'}
                    </span>
                    Kõik „valmis” ({players.filter((p) => p.ready).length}/{players.length})
                  </li>
                )}
              </ul>
              <p className="text-[11px] text-white/40 pt-1">
                Vihje: mängu ajal saab tühikuklahviga vastuseid näidata või järgmise küsimuse avada.
              </p>
            </div>
          </div>

          {/* Card 3: Pack picker & Editor */}
          <div className="card-panel border-white/10 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#d48a4e] flex items-center gap-1.5">
                <Layers size={14} /> Küsimuste komplekt & redaktor
              </span>
              <button
                type="button"
                className="btn-outline !text-xs !py-1 !px-2.5 flex items-center gap-1"
                onClick={() => setEditorOpen((v) => !v)}
              >
                <Sparkles size={12} className="text-[#d48a4e]" />
                {editorOpen ? 'Peida redaktor' : 'Muuda küsimusi / AI'}
                {editorOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { label: '★ Hitid', qs: BLITZ_KAHOOT_SHOWCASE_QUESTIONS, accent: true },
                { label: 'Klassika', qs: BLITZ_CLASSIC_QUESTIONS },
                { label: 'Pidu', qs: BLITZ_PARTY_QUESTIONS },
                { label: 'Kontor', qs: BLITZ_OFFICE_QUESTIONS },
                { label: 'Pulmad', qs: BLITZ_WEDDING_QUESTIONS },
                { label: 'Lapsed', qs: BLITZ_KIDS_QUESTIONS },
              ].map((pack) => (
                <button
                  key={pack.label}
                  type="button"
                  className={`text-xs px-3 py-1.5 rounded-lg border transition ${
                    pack.accent
                      ? 'bg-[#d48a4e]/15 border-[#d48a4e]/45 text-[#f3dc9a] font-semibold hover:bg-[#d48a4e]/25'
                      : 'bg-white/[0.04] border-white/12 text-white/75 hover:bg-white/[0.09]'
                  }`}
                  onClick={() => {
                    playFx('click')
                    update({ questions: pack.qs })
                  }}
                >
                  {pack.label} ({pack.qs.length})
                </button>
              ))}
            </div>

            {editorOpen && (
              <div className="pt-3 border-t border-white/10">
                <BlitzPackEditor
                  questions={state.questions}
                  secondsPerQuestion={state.secondsPerQuestion}
                  pointsMax={state.pointsMax}
                  revealSeconds={state.revealSeconds || 0}
                  onChange={(next) => update(next)}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Team totals bar */}
      {state.teamsEnabled && (
        <div className="flex justify-center gap-8 font-display font-bold text-lg tabular-nums">
          <span className="text-rose-300">Tiim A · {teams.a}</span>
          <span className="text-sky-300">Tiim B · {teams.b}</span>
        </div>
      )}

      {/* Status banner */}
      <div className="rounded-2xl border border-white/10 bg-[#181513]/75 px-4 py-3 text-center">
        {state.phase === 'lobby' && (
          <p className="text-white/65 text-sm tabular-nums">
            Ooteruum · <strong className="text-[#f3dc9a]">{players.length}</strong> mängijat
          </p>
        )}
        {state.phase === 'countdown' && (
          <p className="text-[#f3dc9a] font-display text-4xl font-black tabular-nums">
            {cdLeft != null && cdLeft > 0 ? cdLeft : '!'}
          </p>
        )}
        {state.phase === 'question' && q && (
          <div>
            <p className="text-sky-200 font-display text-xl font-black tabular-nums">
              {state.qIndex + 1} / {questions.length}
              {remaining != null && <span className="text-[#f3dc9a] ml-3">{remaining}s</span>}
              <span className="text-white/55 text-sm font-sans font-normal ml-3">
                vastanud {answered}/{players.length}
              </span>
            </p>
            {remaining != null && currentDuration > 0 && (
              <div className="blitz-progress mt-2 max-w-sm mx-auto">
                <i
                  style={{
                    width: `${Math.max(0, Math.min(100, (remaining / currentDuration) * 100))}%`,
                  }}
                />
              </div>
            )}
          </div>
        )}
        {state.phase === 'reveal' && (
          <p className="text-emerald-200 font-display text-xl font-black">
            Tulemused
            {revealLeft != null && state.revealSeconds > 0 && (
              <span className="text-white/45 text-sm font-sans font-normal ml-2 tabular-nums">
                → {revealLeft}s
              </span>
            )}
          </p>
        )}
        {state.phase === 'midboard' && (
          <p className="text-[#f3dc9a] font-display text-2xl font-black">Vaheseis</p>
        )}
        {state.suddenDeathActive && state.phase !== 'podium' && (
          <p className="text-rose-300 font-display text-lg font-bold uppercase tracking-wide mt-1">
            Äkk-surm · viik
          </p>
        )}
        {state.isWarmup && state.phase !== 'lobby' && (
          <p className="text-sky-200 text-xs font-semibold mt-1">Proovivoor — punktid ei loe</p>
        )}
        {state.phase === 'podium' && (
          <div className="space-y-3 py-1">
            <p className="text-[#f3dc9a] font-display text-2xl font-black flex items-center justify-center gap-2">
              <Trophy size={22} className="text-[#d48a4e]" /> Mäng lõppenud
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {code && (
                <>
                  <Link
                    to={`/blitz/${code}/tulemused`}
                    className="btn-gold text-xs inline-flex items-center gap-1.5"
                  >
                    <Trophy size={13} /> Tulemuste leht
                  </Link>
                  <button
                    type="button"
                    className="btn-outline text-xs inline-flex items-center gap-1.5"
                    onClick={copyResults}
                  >
                    {copiedResults ? <Check size={13} /> : <Copy size={13} />}
                    {copiedResults ? 'Kopeeritud' : 'Kopeeri tulemuste link'}
                  </button>
                </>
              )}
              {isHost && (
                <button
                  type="button"
                  className="btn-outline text-xs inline-flex items-center gap-1.5"
                  onClick={exportCsv}
                >
                  <Download size={13} /> Ekspordi CSV
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Host compact answer distribution during reveal */}
      {state.phase === 'reveal' &&
        q &&
        (q.type === 'quiz' || q.type === 'true_false' || q.type === 'multi' || !q.type) &&
        totalAnswersInReveal > 0 && (
          <div className="card-panel border-white/10 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-white/50 mb-2.5">
              Vastuste jaotus ({totalAnswersInReveal})
            </p>
            <div className="space-y-1.5">
              {q.choices.map((c, i) => {
                if (q.type === 'true_false' && i >= 2) return null
                const count = state.lastAnswerDist?.[i] || 0
                const pct = Math.round((count / totalAnswersInReveal) * 100)
                const isCorrect =
                  q.type === 'multi'
                    ? (q.multiCorrect || [q.correct]).includes(i)
                    : q.correct === i
                const st = BLITZ_ANSWER_STYLE[i]
                return (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span className="w-5 font-bold text-white/70">{st.label}</span>
                    <div className="flex-1 h-5 rounded-md bg-white/[0.06] overflow-hidden relative">
                      <div
                        className={`h-full transition-all duration-500 ${st.bar} ${isCorrect ? '' : 'opacity-50'}`}
                        style={{ width: `${pct}%` }}
                      />
                      <span className="absolute inset-0 px-2 flex items-center justify-between text-[11px] text-white font-medium">
                        <span className="truncate">{q.type === 'true_false' ? c || (i === 0 ? 'TÕENE' : 'VÄÄR') : c}</span>
                        <span className="tabular-nums shrink-0 ml-2">
                          {count} ({pct}%){isCorrect ? ' ✓' : ''}
                        </span>
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

      {/* Photo finish */}
      {state.phase === 'reveal' && (state.lastPhotoFinish?.length || 0) > 0 && (
        <div className="card-panel border-sky-400/25 p-3.5 max-w-xl mx-auto">
          <p className="text-sky-200 text-xs font-bold uppercase tracking-wider mb-2">
            Kiireimad õiged vastajad
          </p>
          <div className="space-y-1">
            {state.lastPhotoFinish!.map((row, i) => (
              <div key={row.playerId} className="flex justify-between text-sm">
                <span className="text-white/85">
                  {i + 1}. {row.name}
                </span>
                <span className="text-sky-200 tabular-nums">
                  {(row.atMs / 1000).toFixed(2)}s · +{row.points}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Next question preview */}
      {isHost && state.phase === 'reveal' && state.questions[state.qIndex + 1] && (
        <div className="card-panel border-[#d48a4e]/25 p-3.5 text-sm">
          <p className="text-[#d48a4e]/80 text-[11px] uppercase tracking-wider font-bold mb-1">
            Järgmine küsimus (ainult mängujuht)
          </p>
          <BilingualText
            text={state.questions[state.qIndex + 1].q}
            translation={state.questions[state.qIndex + 1].q_tr}
            layout="inline"
            primaryClassName="text-white/85 font-medium"
            translationClassName="text-sky-300/80 text-xs italic ml-1.5"
          />
          <div className="text-[11px] text-white/50 mt-1 flex items-center gap-1.5">
            <span>Õige:</span>
            <BilingualText
              text={state.questions[state.qIndex + 1].choices[state.questions[state.qIndex + 1].correct]}
              translation={
                state.questions[state.qIndex + 1].choices_tr?.[
                  state.questions[state.qIndex + 1].correct
                ]
              }
              layout="inline"
              primaryClassName="text-emerald-300 font-semibold"
              translationClassName="text-emerald-200/70 italic text-[10px] ml-1"
            />
          </div>
        </div>
      )}

      {/* Active question panel */}
      {q && state.phase !== 'lobby' && state.phase !== 'podium' && (
        <div className="card-panel border-[#d48a4e]/20 p-4">
          {q.imageUrl && (
            <img
              src={q.imageUrl}
              alt=""
              className="max-h-40 mx-auto mb-3 rounded-xl object-contain border border-white/10"
            />
          )}

          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-sky-400/35 bg-sky-500/10 text-sky-200">
              {q.type === 'true_false'
                ? 'Tõene / Väär'
                : q.type === 'slider'
                  ? 'Paku arv'
                  : q.type === 'type_answer'
                    ? 'Kirjuta vastus'
                    : q.type === 'multi'
                      ? 'Mitmikvalik'
                      : q.type === 'poll'
                        ? 'Küsitlus'
                        : 'Valikvastus'}
            </span>
            {q.pointsMultiplier === 2 && (
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-[#d48a4e]/45 bg-[#d48a4e]/15 text-[#f3dc9a]">
                ★ 2× kuldne
              </span>
            )}
            {q.difficulty && (
              <span
                className={`inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                  q.difficulty === 'easy'
                    ? 'border-emerald-400/40 text-emerald-300'
                    : q.difficulty === 'hard'
                      ? 'border-rose-400/40 text-rose-300'
                      : 'border-[#d48a4e]/40 text-[#f3dc9a]'
                }`}
              >
                {q.difficulty}
              </span>
            )}
          </div>

          <div className="mb-3">
            <BilingualText
              text={q.q}
              translation={q.q_tr}
              layout="block"
              primaryClassName="text-white text-lg md:text-xl font-semibold leading-snug"
              translationClassName="text-sky-200/85 text-sm font-medium mt-1 leading-snug"
            />
          </div>

          {q.type === 'slider' && (
            <div className="p-3 bg-white/[0.04] rounded-xl border border-white/10 mb-2 text-sm tabular-nums">
              <span className="text-white/60">Õige sihtnumber: </span>
              <span className="font-bold text-[#f3dc9a] font-display text-base">
                {q.sliderTarget ?? 50} {q.sliderUnit || ''}
              </span>{' '}
              <span className="text-xs text-white/45">
                (vahemik {q.sliderMin ?? 0} – {q.sliderMax ?? 100})
              </span>
            </div>
          )}

          {q.type === 'type_answer' && (
            <div className="p-3 bg-white/[0.04] rounded-xl border border-white/10 mb-2 text-sm">
              <span className="text-white/60">Aktsepteeritud vastused: </span>
              <span className="font-bold text-emerald-300">
                {(q.acceptedAnswers || [q.choices[q.correct]]).join(' · ')}
              </span>
            </div>
          )}

          {q.type !== 'slider' && q.type !== 'type_answer' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {q.choices.map((c, i) => {
                if (q.type === 'true_false' && i >= 2) return null
                const isCorrect =
                  q.type === 'multi'
                    ? (q.multiCorrect || [q.correct]).includes(i)
                    : q.correct === i
                return (
                  <div
                    key={i}
                    className={`rounded-xl border px-3 py-2 text-sm font-medium ${CHOICE_COLORS[i].bg}/85 ${CHOICE_COLORS[i].border}/60 ${
                      state.phase === 'reveal' && isCorrect ? 'ring-2 ring-emerald-300' : ''
                    }`}
                  >
                    <div className="flex items-start gap-1.5 flex-1 min-w-0">
                      <span className="opacity-80 shrink-0 font-bold">{CHOICE_COLORS[i].label}</span>
                      <div className="flex-1 min-w-0">
                        <BilingualText
                          text={q.type === 'true_false' ? c || (i === 0 ? 'TÕENE' : 'VÄÄR') : c}
                          translation={q.choices_tr?.[i]}
                          layout="inline"
                          primaryClassName="font-medium text-white"
                          translationClassName="text-white/80 text-xs italic ml-1.5"
                        />
                      </div>
                      {isCorrect && (
                        <span className="shrink-0 text-xs font-bold text-emerald-200 ml-1">✓</span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {isHost && q.hostNote && (
            <p className="text-[11px] text-[#f3dc9a]/75 mt-2">Märkus: {q.hostNote}</p>
          )}
        </div>
      )}

      {/* Question list */}
      {isHost && (
        <div className="card-panel border-white/10 p-3.5">
          <button
            type="button"
            className="w-full flex items-center justify-between text-xs uppercase tracking-wider text-[#d48a4e] font-bold"
            onClick={() => setListOpen((v) => !v)}
          >
            <span>Küsimuste nimekiri ({questions.length})</span>
            <span className="text-white/40 font-normal normal-case">{listOpen ? 'peida' : 'näita'}</span>
          </button>
          {listOpen && (
            <div className="mt-2.5 max-h-64 overflow-y-auto space-y-1">
              {questions.map((qq, i) => {
                const done = !state.isWarmup && state.phase !== 'lobby' && i < state.qIndex
                const current =
                  !state.isWarmup &&
                  (state.phase === 'question' ||
                    state.phase === 'countdown' ||
                    state.phase === 'reveal') &&
                  i === state.qIndex
                const canJump =
                  state.phase === 'lobby' ||
                  state.phase === 'reveal' ||
                  state.phase === 'midboard' ||
                  state.phase === 'podium'
                return (
                  <div
                    key={qq.id || i}
                    className={`rounded-lg px-2.5 py-1.5 text-xs border ${
                      current
                        ? 'border-[#d48a4e]/50 bg-[#d48a4e]/10'
                        : done
                          ? 'border-white/5 bg-white/[0.03] opacity-55'
                          : 'border-white/[0.08] bg-black/20'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <span className="text-white/40 tabular-nums w-5 shrink-0">{i + 1}.</span>
                      <div className="flex-1 min-w-0">
                        <BilingualText
                          text={qq.q}
                          translation={qq.q_tr}
                          layout="inline"
                          primaryClassName="text-white/85 font-medium"
                          translationClassName="text-sky-300/80 text-[11px] italic ml-1 truncate"
                        />
                        {qq.hostNote && (
                          <p className="text-[#f3dc9a]/70 text-[10px] mt-0.5">Märkus: {qq.hostNote}</p>
                        )}
                      </div>
                      {canJump && (
                        <button
                          type="button"
                          className="btn-outline !text-[10px] !py-0.5 !px-2 shrink-0"
                          disabled={state.isWarmup}
                          onClick={() => {
                            playFx('click')
                            update((s) => jumpToQuestion(s, i))
                          }}
                        >
                          Mine
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
              {questions.length === 0 && (
                <p className="text-white/40 text-xs py-2">Küsimusi pole — vali komplekt ülalpool.</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Leaderboard */}
      <div className="space-y-1.5">
        <h3 className="text-xs uppercase tracking-wider text-white/45 mb-1">
          Edetabel ({ranked.length})
        </h3>
        {ranked.map((p, i) => (
          <div
            key={p.id}
            className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#181513]/70 px-3 py-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-white/40 w-5 text-sm tabular-nums">{i + 1}.</span>
              <span className="font-semibold text-[#f3dc9a] truncate">
                {p.avatar ? p.avatar + ' ' : ''}
                {p.name}
                {state.phase === 'lobby' && state.requireReady && (
                  <span className={`ml-1.5 text-[10px] ${p.ready ? 'text-emerald-400' : 'text-white/30'}`}>
                    {p.ready ? '✓' : '…'}
                  </span>
                )}
              </span>
              {state.teamsEnabled && (
                <span className="flex gap-0.5 items-center shrink-0">
                  {(['a', 'b'] as const).map((tid) => (
                    <button
                      key={tid}
                      type="button"
                      className={`text-[10px] px-1.5 py-0.5 rounded ${
                        p.team === tid
                          ? tid === 'a'
                            ? 'bg-rose-600 text-white'
                            : 'bg-sky-600 text-white'
                          : 'bg-white/10 text-white/40'
                      }`}
                      onClick={() => isHost && update((s) => setPlayerTeam(s, p.id, tid))}
                    >
                      {tid.toUpperCase()}
                    </button>
                  ))}
                  {p.team && isHost && (
                    <button
                      type="button"
                      title="Kapten"
                      className={`text-[11px] px-1 rounded ${
                        state.captains?.[p.team] === p.id
                          ? 'text-[#d48a4e]'
                          : 'text-white/25 hover:text-[#f3dc9a]'
                      }`}
                      onClick={() =>
                        update((s) =>
                          setCaptain(
                            s,
                            p.team!,
                            s.captains?.[p.team!] === p.id ? undefined : p.id
                          )
                        )
                      }
                    >
                      ★
                    </button>
                  )}
                </span>
              )}
              {state.phase === 'question' && state.answers[p.id] && (
                <span className="text-[11px] text-emerald-300 font-semibold">✓</span>
              )}
              {state.phase === 'reveal' && (lastRoundPoints[p.id] || 0) > 0 && (
                <span className="text-[11px] text-emerald-300 font-semibold tabular-nums">
                  +{lastRoundPoints[p.id]}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-display font-black text-white tabular-nums">{p.score}</span>
              {isHost && (
                <button
                  type="button"
                  className="text-rose-400/70 hover:text-rose-300 p-1"
                  title="Eemalda mängija"
                  onClick={() => update((s) => removePlayer(s, p.id))}
                >
                  <UserMinus size={14} />
                </button>
              )}
            </div>
          </div>
        ))}
        {!ranked.length && (
          <p className="text-white/40 text-sm text-center py-4">Ootame mängijaid…</p>
        )}
      </div>

      {/* Host Spikker modal */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={() => setSheetOpen(false)}
          role="presentation"
        >
          <div
            className="card-panel max-w-3xl w-full max-h-[85vh] overflow-y-auto p-5 md:p-6 border-[#d48a4e]/40 relative shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="absolute top-3.5 right-3.5 text-white/50 hover:text-white transition"
              aria-label="Sulge spikker"
            >
              <X size={20} />
            </button>
            <h2 className="font-display text-2xl text-[#f3dc9a] font-bold mb-1">
              Mängujuhi spikker
            </h2>
            <p className="text-white/45 text-xs mb-4">
              Kõik küsimused, tõlked ja õiged vastused ühes vaates. Sulgemiseks vajuta Esc.
            </p>

            <div className="space-y-3">
              {questions.map((qItem, idx) => {
                const letters = ['A', 'B', 'C', 'D']
                const isTF = qItem.type === 'true_false'
                const isSlider = qItem.type === 'slider'
                const isTypeAns = qItem.type === 'type_answer'
                return (
                  <div
                    key={idx}
                    className="bg-black/35 rounded-xl p-3 border border-white/10 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[#f3dc9a] font-bold text-xs bg-[#d48a4e]/15 px-2 py-0.5 rounded border border-[#d48a4e]/30 tabular-nums">
                          #{idx + 1}
                        </span>
                        <span className="text-[10px] uppercase font-bold text-sky-300">
                          {qItem.type || 'quiz'}
                        </span>
                        {qItem.pointsMultiplier === 2 && (
                          <span className="text-[10px] text-[#f3dc9a] font-bold bg-[#d48a4e]/15 px-1.5 py-0.5 rounded">
                            ★ 2×
                          </span>
                        )}
                      </div>
                      {qItem.difficulty && (
                        <span className="text-[10px] text-white/40 uppercase">{qItem.difficulty}</span>
                      )}
                    </div>

                    <BilingualText
                      text={qItem.q}
                      translation={qItem.q_tr}
                      layout="block"
                      primaryClassName="text-white font-semibold text-sm"
                      translationClassName="text-sky-200/80 text-xs italic"
                    />

                    {!isSlider && !isTypeAns && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-xs">
                        {qItem.choices.map((c, ci) => {
                          if (isTF && ci >= 2) return null
                          const isCorrect =
                            qItem.type === 'multi'
                              ? (qItem.multiCorrect || [qItem.correct]).includes(ci)
                              : qItem.correct === ci
                          const label = isTF ? c || (ci === 0 ? 'TÕENE' : 'VÄÄR') : c
                          return (
                            <div
                              key={ci}
                              className={`p-1.5 rounded-lg border flex items-center justify-between gap-1.5 ${
                                isCorrect
                                  ? 'bg-emerald-950/60 border-emerald-400/50 text-emerald-200 font-semibold'
                                  : 'bg-white/[0.04] border-white/[0.06] text-white/70'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                <span className="opacity-70 font-mono text-[11px]">{letters[ci]}:</span>
                                <BilingualText
                                  text={label}
                                  translation={qItem.choices_tr?.[ci]}
                                  layout="inline"
                                  primaryClassName="truncate"
                                  translationClassName="text-[10px] opacity-80 italic ml-1"
                                />
                              </div>
                              {isCorrect && <span className="text-emerald-300 text-xs shrink-0">✓</span>}
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {isSlider && (
                      <div className="text-xs text-[#f3dc9a] bg-[#d48a4e]/10 p-2 rounded-lg border border-[#d48a4e]/25 tabular-nums">
                        Õige number: <strong>{qItem.sliderTarget} {qItem.sliderUnit || ''}</strong>{' '}
                        (vahemik {qItem.sliderMin ?? 0} – {qItem.sliderMax ?? 100})
                      </div>
                    )}

                    {isTypeAns && (
                      <div className="text-xs text-emerald-300 bg-emerald-950/30 p-2 rounded-lg border border-emerald-500/20">
                        <div>
                          Õiged:{' '}
                          <strong>
                            {(qItem.acceptedAnswers || [qItem.choices[qItem.correct]]).join(' · ')}
                          </strong>
                        </div>
                        {qItem.acceptedAnswers_tr && qItem.acceptedAnswers_tr.length > 0 && (
                          <div className="text-emerald-200/70 text-[11px] italic mt-0.5">
                            Tõlgitud: {qItem.acceptedAnswers_tr.join(' · ')}
                          </div>
                        )}
                      </div>
                    )}

                    {qItem.hostNote && (
                      <div className="text-[11px] text-[#f3dc9a]/70 italic pt-0.5">
                        Märkus: {qItem.hostNote}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function useCountdown(startedAt: number | undefined, seconds: number): number | null {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!startedAt || seconds <= 0) return
    const t = window.setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(t)
  }, [startedAt, seconds])
  if (!startedAt || seconds <= 0) return null
  return Math.max(0, Math.ceil(seconds - (now - startedAt) / 1000))
}
