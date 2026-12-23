import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Tv, Zap } from 'lucide-react'

const RECENT_CODES_KEY = 'ohtu_recent_codes'

function getRecentCodes(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_CODES_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed.slice(0, 4)
    }
  } catch {}
  return []
}

function saveRecentCode(code: string) {
  try {
    const trimmed = code.trim().toUpperCase()
    if (trimmed.length < 3) return
    const existing = getRecentCodes().filter((c) => c !== trimmed)
    localStorage.setItem(RECENT_CODES_KEY, JSON.stringify([trimmed, ...existing].slice(0, 4)))
  } catch {}
}

type Props = {
  compact?: boolean
  className?: string
  onJoined?: () => void
  defaultTab?: 'player' | 'tv'
}

export default function QuickJoinCard({ compact = false, className = '', onJoined, defaultTab = 'player' }: Props) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [recentCodes, setRecentCodes] = useState<string[]>([])
  const navigate = useNavigate()

  useEffect(() => {
    setRecentCodes(getRecentCodes())
  }, [])

  function handleJoin(mode: 'buzzer' | 'tv', targetCode?: string) {
    const c = (targetCode || code).trim().toUpperCase()
    if (!c || c.length < 3) {
      setError('Sisesta vähemalt 3-kohaline kood')
      return
    }
    setError('')
    saveRecentCode(c)
    onJoined?.()
    navigate(mode === 'tv' ? `/ekraan/${c}` : `/buzzer/${c}`)
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleJoin(defaultTab === 'tv' ? 'tv' : 'buzzer')
    }
  }

  return (
    <div
      className={`rounded-xl bg-[#0d1626] border border-white/[0.08] ${
        compact ? 'p-5' : 'p-6 sm:p-7'
      } ${className}`}
    >
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <h2 className="font-display text-lg font-semibold text-white tracking-tight">
          {defaultTab === 'tv' ? 'Ühenda teleriekraan' : 'Liitu mängukoodiga'}
        </h2>
        <span className="text-xs text-slate-400 hidden sm:inline">
          {defaultTab === 'tv' ? 'Suur ekraan' : 'Telefonipult või teler'}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
            if (error) setError('')
          }}
          onKeyDown={handleKeyDown}
          placeholder="NT. AB12CD"
          maxLength={10}
          autoFocus={defaultTab === 'tv'}
          className="input-field flex-1 min-h-[44px] text-center sm:text-left font-mono font-semibold text-base tracking-[0.2em] uppercase tabular-nums placeholder:font-sans placeholder:tracking-normal placeholder:font-normal"
          aria-label="Mängu kood"
        />

        <div className="flex gap-2 shrink-0">
          {defaultTab === 'tv' ? (
            <>
              <button
                type="button"
                onClick={() => handleJoin('tv')}
                className="btn-gold flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-1.5 text-sm !py-2.5 !px-4"
              >
                <Tv size={15} />
                <span>Ava TV</span>
              </button>
              <button
                type="button"
                onClick={() => handleJoin('buzzer')}
                className="btn-outline flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-1.5 text-sm !py-2.5 !px-3.5"
              >
                <Zap size={15} />
                <span>Pult</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleJoin('buzzer')}
                className="btn-gold flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-1.5 text-sm !py-2.5 !px-4"
              >
                <Zap size={15} />
                <span>Liitu</span>
              </button>
              <button
                type="button"
                onClick={() => handleJoin('tv')}
                className="btn-outline flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-1.5 text-sm !py-2.5 !px-3.5"
              >
                <Tv size={15} />
                <span>TV-ekraan</span>
              </button>
            </>
          )}
        </div>
      </div>

      {error && <p className="text-rose-400 text-xs mt-2.5">{error}</p>}

      {recentCodes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-white/[0.06] text-xs text-slate-400">
          <span>Hiljutised:</span>
          {recentCodes.map((rc) => (
            <button
              key={rc}
              type="button"
              onClick={() => {
                setCode(rc)
                handleJoin(defaultTab === 'tv' ? 'tv' : 'buzzer', rc)
              }}
              className="font-mono tabular-nums text-slate-200 hover:text-gold transition-colors underline-offset-4 hover:underline"
            >
              {rc}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
