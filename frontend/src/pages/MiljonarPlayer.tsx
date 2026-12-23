import { useEffect, useState, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { pb, type GameSession } from '@/lib/pocketbase'
import type { MiljonarState } from '@/games/miljonar/types'
import MiljonarPlayerComponent from '@/games/miljonar/MiljonarPlayer'
import { Loader2 } from 'lucide-react'

export default function MiljonarPlayer() {
  const { code: codeParam } = useParams<{ code: string }>()
  const code = (codeParam || '').toUpperCase()
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [isLocal, setIsLocal] = useState(false)
  const [state, setState] = useState<MiljonarState | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const stateRef = useRef<MiljonarState | null>(null)
  stateRef.current = state

  useEffect(() => {
    if (!code) {
      setError('Mängukood puudub')
      setLoading(false)
      return
    }

    let unsub: (() => void) | null = null
    let pollId: number | null = null
    let cancelled = false

    async function connect() {
      setLoading(true)
      setError('')

      try {
        const list = await pb.collection('game_sessions').getList<GameSession>(1, 1, {
          filter: `code = "${code}"`,
        })

        if (!list.items.length) throw new Error('Session not found')
        const rec = list.items[0]
        if (cancelled) return
        setSessionId(rec.id)
        setState(rec.state as MiljonarState)
        setIsLocal(false)

        unsub = await pb
          .collection('game_sessions')
          .subscribe<GameSession>(rec.id, (e) => {
            if (!cancelled && e.action === 'update') {
              setState(e.record.state as MiljonarState)
            }
          })
          .catch(() => () => {})

        if (cancelled) {
          unsub?.()
          return
        }

        pollId = window.setInterval(() => {
          pb.collection('game_sessions')
            .getOne<GameSession>(rec.id, { requestKey: null })
            .then((r) => {
              if (!cancelled) setState(r.state as MiljonarState)
            })
            .catch(() => {})
        }, 3000)
      } catch {
        let found = false
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i)
          if (!key?.startsWith('session_')) continue
          try {
            const data = JSON.parse(localStorage.getItem(key)!)
            if (data.code?.toUpperCase() === code) {
              setSessionId(key.replace('session_', ''))
              setState(data as MiljonarState)
              setIsLocal(true)
              found = true

              pollId = window.setInterval(() => {
                const raw = localStorage.getItem(key!)
                if (raw && !cancelled) setState(JSON.parse(raw))
              }, 700)
              break
            }
          } catch {}
        }

        if (!found && !cancelled) {
          setError('Mängu ei leitud selle koodiga. Kontrolli koodi või palu saatejuhil ekraani näidata.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    connect()

    return () => {
      cancelled = true
      unsub?.()
      if (pollId) clearInterval(pollId)
    }
  }, [code])

  async function updateState(
    partialOrFn: Partial<MiljonarState> | ((prev: MiljonarState) => MiljonarState)
  ) {
    const current = stateRef.current
    if (!current) return

    const nextState = typeof partialOrFn === 'function' ? partialOrFn(current) : { ...current, ...partialOrFn }
    stateRef.current = nextState
    setState(nextState)

    if (isLocal && sessionId) {
      localStorage.setItem(`session_${sessionId}`, JSON.stringify(nextState))
    } else if (sessionId) {
      try {
        await pb.collection('game_sessions').update(sessionId, { state: nextState })
      } catch {
        // Silent retry happens via background polling
      }
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#060b16] flex flex-col items-center justify-center text-[#d48a4e] p-4 text-sm">
        <Loader2 className="animate-spin mb-2.5" size={28} />
        <p className="tracking-widest uppercase text-xs">Ühendan stuudioga…</p>
      </div>
    )
  }

  if (error || !state) {
    return (
      <div className="min-h-screen bg-[#060b16] flex flex-col items-center justify-center p-6 text-center text-white">
        <h2 className="text-xl font-bold font-display text-[#d48a4e] mb-2">Miljonimäng</h2>
        <p className="text-white/65 max-w-xs text-sm mb-6">{error || 'Mänguseanssi ei leitud'}</p>
        <Link to="/" className="btn-outline text-sm px-5 py-2.5">
          Tagasi avalehele
        </Link>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#060b16]">
      <MiljonarPlayerComponent state={state} update={updateState} sessionCode={code} />
    </div>
  )
}
