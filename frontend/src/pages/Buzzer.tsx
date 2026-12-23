import { useEffect, useRef, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { pb, type GameSession } from '@/lib/pocketbase'
import { tryClaimBuzz, submitPlayerInput } from '@/lib/sessions'
import { useGameSession } from '@/hooks/useGameSession'
import { useI18n } from '@/i18n/I18nContext'
import { Zap, Send, Pencil, Check, CheckCircle2, XCircle, ArrowLeft, Loader2, BellRing, MessageSquare } from 'lucide-react'
import { playFx } from '@/lib/audio'
import QuickJoinCard from '@/components/QuickJoinCard'

export default function Buzzer() {
  const { code: codeParam } = useParams<{ code: string }>()
  const code = (codeParam || '').toUpperCase()
  const { t } = useI18n()
  const navigate = useNavigate()

  const [sessionId, setSessionId] = useState<string | null>(null)
  const [isLocal, setIsLocal] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (!code) return
    let cancelled = false
    ;(async () => {
      try {
        const list = await pb.collection('game_sessions').getList<GameSession>(1, 1, {
          filter: `code = "${code}" && status != "finished"`,
        })
        if (cancelled) return
        if (list.items.length) {
          const item = list.items[0]
          if (item.game_type === 'blitz') {
            navigate(`/blitz/${code}`, { replace: true })
            return
          }
          if (item.game_type === 'miljonar') {
            navigate(`/miljonar/${code}`, { replace: true })
            return
          }
          setSessionId(item.id)
          setIsLocal(false)
          return
        }
      } catch {}

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (!key?.startsWith('session_')) continue
        try {
          const data = JSON.parse(localStorage.getItem(key)!)
          if (data.code?.toUpperCase() === code) {
            if (cancelled) return
            if (data.game_type === 'blitz') {
              navigate(`/blitz/${code}`, { replace: true })
              return
            }
            if (data.game_type === 'miljonar') {
              navigate(`/miljonar/${code}`, { replace: true })
              return
            }
            setSessionId(key.replace('session_', ''))
            setIsLocal(true)
            return
          }
        } catch {}
      }

      if (!cancelled) {
        setErrorMsg(t('buzzSessionMissing'))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [code, t, navigate])

  if (!code) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#121110] px-4 py-10">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center space-y-1.5">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {t('buzzTitle')}
            </h1>
            <p className="text-sm text-slate-400">{t('buzzGuestLead')}</p>
          </div>
          <QuickJoinCard className="w-full" />
          <div className="text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-slate-400 hover:text-gold text-sm transition-colors"
            >
              <ArrowLeft size={14} />
              <span>{t('brand')}</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (errorMsg) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#121110] px-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <div className="bg-rose-500/10 border border-rose-500/25 rounded-xl p-4 text-center">
            <p className="text-rose-300 text-sm leading-relaxed">{errorMsg}</p>
          </div>
          <QuickJoinCard compact className="w-full" />
          <div className="text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-gold text-sm hover:underline"
            >
              <ArrowLeft size={14} />
              <span>{t('packBack')}</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (!sessionId) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#121110] px-4 gap-3 text-slate-300">
        <Loader2 size={24} className="animate-spin text-gold" />
        <p className="text-sm">{t('connecting')}</p>
      </div>
    )
  }

  return <BuzzerClient sessionId={sessionId} isLocal={isLocal} code={code} />
}

function BuzzerClient({ sessionId, isLocal, code }: { sessionId: string; isLocal: boolean; code: string }) {
  const { t } = useI18n()
  const { state } = useGameSession<any>(sessionId)

  const [name, setName] = useState(() => localStorage.getItem('ohtu_buzz_name') || '')
  const [selectedTeam, setSelectedTeam] = useState<string>(() => localStorage.getItem('ohtu_buzz_team') || '')
  const [isEditingName, setIsEditingName] = useState(() => !localStorage.getItem('ohtu_buzz_name'))
  const [status, setStatus] = useState<'ready' | 'won' | 'lost' | 'submitted' | 'loading'>('ready')
  const [msg, setMsg] = useState(isLocal ? t('sessionLocalWarn') : '')
  const [locked, setLocked] = useState(false)
  const [inputValue, setInputValue] = useState('')
  const [reactionSent, setReactionSent] = useState<string | null>(null)
  const reactionTimerRef = useRef<number | null>(null)

  const inputMode = state?.inputMode || 'buzz'
  const sessionTeams: Array<{ name: string }> = Array.isArray(state?.teams) ? state.teams : []

  useEffect(() => {
    return () => {
      if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current)
    }
  }, [])

  // Reset status if buzz is cleared by host
  useEffect(() => {
    if (inputMode === 'buzz' && !state?.buzz && (status === 'won' || status === 'lost')) {
      setStatus('ready')
      setLocked(false)
      setMsg('')
    }
  }, [state?.buzz, inputMode, status])

  // Reset status if inputMode changes or playerInputs is cleared
  useEffect(() => {
    if (inputMode === 'text') {
      const trimmed = name.trim()
      const displayName =
        selectedTeam && sessionTeams.some((tm) => tm.name === selectedTeam)
          ? `${trimmed} [${selectedTeam}]`
          : trimmed
      const myInput = state?.playerInputs?.[displayName] || state?.playerInputs?.[trimmed]
      if (!myInput && status === 'submitted') {
        setStatus('ready')
        setLocked(false)
        setMsg('')
        setInputValue('')
      } else if (myInput && status !== 'submitted') {
        setStatus('submitted')
        setLocked(true)
        setMsg('Vastus on saadetud.')
      }
    }
  }, [state?.playerInputs, inputMode, name, selectedTeam, sessionTeams, status])

  function getEffectiveName() {
    const raw = name.trim()
    if (!raw) return ''
    if (selectedTeam && sessionTeams.some((tm) => tm.name === selectedTeam)) {
      return `${raw} [${selectedTeam}]`
    }
    return raw
  }

  function saveName() {
    const trimmed = name.trim()
    if (!trimmed) return
    localStorage.setItem('ohtu_buzz_name', trimmed)
    setIsEditingName(false)
  }

  async function buzz() {
    const effName = getEffectiveName()
    if (!effName || locked) return
    localStorage.setItem('ohtu_buzz_name', name.trim())
    if (selectedTeam) localStorage.setItem('ohtu_buzz_team', selectedTeam)
    try {
      if ('vibrate' in navigator) navigator.vibrate([40, 20, 60])
    } catch {}
    setLocked(true)
    const res = await tryClaimBuzz({ sessionId, isLocal, name: effName })
    if (res.ok) {
      playFx('buzz')
      setStatus('won')
      setMsg(t('buzzYou'))
      if (navigator.vibrate) navigator.vibrate([100, 50, 100])
    } else if (res.reason === 'taken') {
      setStatus('lost')
      setMsg(`${t('buzzTooLate')}: ${res.by || '?'}`)
      if (navigator.vibrate) navigator.vibrate([200])
    } else if (res.reason === 'disabled') {
      setMsg(t('buzzDisabled'))
      setLocked(false)
    } else {
      setMsg(t('buzzError'))
      setLocked(false)
    }
  }

  async function submitText() {
    const effName = getEffectiveName()
    if (!effName || !inputValue.trim() || locked) return
    localStorage.setItem('ohtu_buzz_name', name.trim())
    if (selectedTeam) localStorage.setItem('ohtu_buzz_team', selectedTeam)
    setLocked(true)
    const res = await submitPlayerInput({ sessionId, isLocal, name: effName, value: inputValue.trim() })
    if (res.ok) {
      setStatus('submitted')
      setMsg('Vastus on saadetud.')
      if (navigator.vibrate) navigator.vibrate([50])
    } else {
      setMsg('Saatmine ebaõnnestus, proovi uuesti.')
      setLocked(false)
    }
  }

  function sendReaction(emoji: string) {
    setReactionSent(emoji)
    try {
      if ('vibrate' in navigator) navigator.vibrate([30])
    } catch {}
    if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current)
    reactionTimerRef.current = window.setTimeout(() => setReactionSent(null), 1300)
  }

  const canAct = Boolean(name.trim()) && status === 'ready'

  return (
    <div className="min-h-screen bg-[#121110] text-slate-100 flex flex-col justify-between px-4 py-5 sm:py-8">
      {/* Compact top bar */}
      <div className="w-full max-w-md mx-auto flex items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-2 text-sm font-display font-semibold text-white min-w-0">
          {inputMode === 'text' ? (
            <MessageSquare size={17} className="text-gold shrink-0" />
          ) : (
            <BellRing size={17} className="text-gold shrink-0" />
          )}
          <span className="truncate">{inputMode === 'text' ? 'Vastus' : t('buzzTitle')}</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400 shrink-0">
          <span>{t('sessionCode')}</span>
          <span className="font-mono font-semibold text-gold tracking-widest tabular-nums">{code || '—'}</span>
        </div>
      </div>

      {/* Main interactive thumb-friendly area */}
      <div className="w-full max-w-md mx-auto flex-1 flex flex-col justify-center py-6 gap-5">
        <div className="text-center space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight text-balance">
            {inputMode === 'text' ? 'Sisesta oma vastus' : 'Ole valmis vajutama'}
          </h1>
          <p className="text-slate-400 text-sm leading-relaxed">{t('buzzGuestLead')}</p>
        </div>

        {msg && status === 'ready' && (
          <div className="text-amber-200 text-xs text-center leading-relaxed bg-amber-500/10 border border-amber-500/25 py-2.5 px-3.5 rounded-xl">
            {msg}
          </div>
        )}

        {/* Player identity card */}
        {!isEditingName && name.trim() && status === 'ready' ? (
          <div className="rounded-xl bg-[#1a1816] border border-white/[0.08] px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs text-slate-400 flex items-center gap-1.5">
                <span>Mängija</span>
                {selectedTeam && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-cyan-300 font-medium truncate">{selectedTeam}</span>
                  </>
                )}
              </div>
              <div className="text-white font-semibold text-base truncate mt-0.5">{name}</div>
            </div>
            <button
              type="button"
              onClick={() => setIsEditingName(true)}
              className="btn-outline text-xs !py-2 !px-3 min-h-[40px] inline-flex items-center gap-1.5 shrink-0"
              title="Muuda nime või tiimi"
            >
              <Pencil size={13} />
              <span>Muuda</span>
            </button>
          </div>
        ) : (
          <div className="rounded-xl bg-[#1a1816] border border-white/[0.08] p-4 space-y-3">
            <label htmlFor="buzzer-player-name" className="text-xs font-medium text-slate-300 block">
              {t('buzzName')}
            </label>
            <div className="flex gap-2">
              <input
                id="buzzer-player-name"
                className="input-field flex-1 min-h-[46px] text-base font-medium"
                placeholder={t('buzzNamePlaceholder')}
                value={name}
                disabled={status !== 'ready'}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && name.trim()) saveName()
                }}
                maxLength={24}
                autoComplete="nickname"
                autoFocus={isEditingName}
              />
              {name.trim() && (
                <button
                  type="button"
                  onClick={saveName}
                  className="btn-gold !px-4 min-h-[46px] inline-flex items-center justify-center shrink-0"
                  title="Salvesta nimi"
                  aria-label="Salvesta nimi"
                >
                  <Check size={18} />
                </button>
              )}
            </div>

            {sessionTeams.length > 0 && (
              <div className="pt-3 border-t border-white/[0.06] space-y-2">
                <span className="text-xs text-slate-400 block">Vali tiim (valikuline)</span>
                <div className="grid grid-cols-2 gap-2">
                  {sessionTeams.map((tm) => {
                    const active = selectedTeam === tm.name
                    return (
                      <button
                        key={tm.name}
                        type="button"
                        onClick={() => {
                          const next = active ? '' : tm.name
                          setSelectedTeam(next)
                          if (next) localStorage.setItem('ohtu_buzz_team', next)
                          else localStorage.removeItem('ohtu_buzz_team')
                        }}
                        className={`text-xs px-3 py-2.5 min-h-[42px] rounded-lg border font-medium transition-colors truncate ${
                          active
                            ? 'bg-cyan-500/15 border-cyan-400/70 text-cyan-200 font-semibold'
                            : 'bg-[#121110]/60 border-white/[0.08] text-slate-300 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        {tm.name}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Primary Action Area */}
        {inputMode === 'text' ? (
          <div className="space-y-3">
            <input
              className="input-field w-full text-center text-lg min-h-[54px] rounded-xl"
              placeholder="Kirjuta oma vastus…"
              value={inputValue}
              disabled={status === 'submitted'}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitText()}
              aria-label="Sinu vastus"
            />
            <button
              type="button"
              disabled={!canAct || !inputValue.trim()}
              onClick={submitText}
              className={`w-full min-h-[56px] rounded-xl font-display text-lg font-bold transition-colors active:scale-[0.98] flex items-center justify-center gap-2 ${
                status === 'submitted'
                  ? 'bg-emerald-600 text-white border border-emerald-400/50'
                  : 'bg-gold text-[#121110] hover:bg-gold-hover disabled:opacity-40 disabled:pointer-events-none'
              }`}
            >
              {status === 'submitted' ? <CheckCircle2 size={20} /> : <Send size={20} />}
              <span>{status === 'submitted' ? 'Vastus saadetud' : 'Saada vastus'}</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={!name.trim() || status === 'won' || status === 'lost'}
            onClick={buzz}
            className={`w-full min-h-[188px] sm:min-h-[210px] rounded-2xl font-display text-3xl sm:text-4xl font-bold transition-transform active:scale-[0.97] flex flex-col items-center justify-center gap-3 select-none border ${
              status === 'won'
                ? 'bg-emerald-600 text-white border-emerald-300/70'
                : status === 'lost'
                ? 'bg-[#1a1816] text-slate-400 border-rose-500/35'
                : 'bg-gold text-[#121110] border-amber-200/40 hover:bg-gold-hover disabled:opacity-40 disabled:pointer-events-none'
            }`}
          >
            {status === 'won' ? (
              <CheckCircle2 size={44} strokeWidth={2.2} />
            ) : status === 'lost' ? (
              <XCircle size={44} strokeWidth={2} className="text-rose-400" />
            ) : (
              <Zap size={44} strokeWidth={2.2} />
            )}
            <span>
              {status === 'won' ? 'Sinu kord!' : status === 'lost' ? 'Liiga hilja' : t('buzzMe')}
            </span>
          </button>
        )}

        {/* Status feedback */}
        {msg && (status === 'won' || status === 'lost' || status === 'submitted') && (
          <div
            className={`text-center text-sm font-medium px-4 py-3 rounded-xl border ${
              status === 'won' || status === 'submitted'
                ? 'text-emerald-200 bg-emerald-500/10 border-emerald-500/30'
                : 'text-rose-200 bg-rose-500/10 border-rose-500/30'
            }`}
          >
            {msg}
          </div>
        )}
      </div>

      {/* Bottom reaction dock */}
      <footer className="w-full max-w-md mx-auto pt-4 border-t border-white/[0.08] space-y-2">
        {reactionSent && (
          <div className="text-center text-xs text-gold">
            Reaktsioon saadetud: {reactionSent}
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          {['👏', '🔥', '😂', '🎯', '🎉'].map((emo) => (
            <button
              key={emo}
              type="button"
              onClick={() => sendReaction(emo)}
              className="flex-1 min-h-[46px] rounded-xl bg-[#1a1816] border border-white/[0.08] hover:border-gold/40 active:scale-95 text-xl transition-transform flex items-center justify-center"
              title="Saada reaktsioon"
              aria-label={`Saada reaktsioon ${emo}`}
            >
              {emo}
            </button>
          ))}
        </div>
      </footer>
    </div>
  )
}
