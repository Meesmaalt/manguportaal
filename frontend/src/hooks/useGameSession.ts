import { useEffect, useState, useCallback, useRef } from 'react'
import { pb, type GameSession } from '@/lib/pocketbase'

export type ConnectionStatus = 'live' | 'local' | 'reconnecting' | 'offline'

const LAST_SESSION_KEY = 'ohtu_last_session'

/** Remember host session for refresh recovery. */
export function rememberHostSession(opts: {
  sessionId: string
  code: string
  gameType: string
}) {
  try {
    localStorage.setItem(
      LAST_SESSION_KEY,
      JSON.stringify({ ...opts, at: Date.now() })
    )
  } catch {
    /* ignore */
  }
}

export function getRememberedHostSession(): {
  sessionId: string
  code: string
  gameType: string
  at: number
} | null {
  try {
    const raw = localStorage.getItem(LAST_SESSION_KEY)
    if (!raw) return null
    const p = JSON.parse(raw)
    if (!p?.sessionId || !p?.code) return null
    // expire after 12h
    if (Date.now() - (p.at || 0) > 12 * 60 * 60 * 1000) return null
    return p
  } catch {
    return null
  }
}

export function clearRememberedHostSession() {
  try {
    localStorage.removeItem(LAST_SESSION_KEY)
  } catch {
    /* ignore */
  }
}

/**
 * Syncs game state with PocketBase (or localStorage fallback for local-* sessions).
 * Heartbeat only patches hostBeat on the server copy (avoids stomping large fields with stale client state).
 */
export function useGameSession<T extends Record<string, unknown>>(sessionId: string) {
  const [session, setSession] = useState<GameSession | null>(null)
  const [state, setState] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [connection, setConnection] = useState<ConnectionStatus>('offline')
  const [lastSync, setLastSync] = useState<number>(0)
  const isLocal = sessionId.startsWith('local-')
  const unsubRef = useRef<(() => void) | null>(null)
  const stateRef = useRef<T | null>(null)
  const beatRef = useRef<number>(0)
  const pushingRef = useRef(false)
  const updateSeqRef = useRef(0)
  const pendingPushesRef = useRef(0)
  const pushQueueRef = useRef<Promise<void>>(Promise.resolve())
  const localBeatRef = useRef<number>(0)

  stateRef.current = state

  const markSync = useCallback((mode: ConnectionStatus) => {
    setLastSync(Date.now())
    setConnection(mode)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (isLocal) {
        const raw = localStorage.getItem(`session_${sessionId}`)
        if (!raw) throw new Error('Local session missing')
        const parsed = JSON.parse(raw) as T & { code?: string; hostBeat?: number }
        if (parsed.hostBeat) localBeatRef.current = Math.max(localBeatRef.current, parsed.hostBeat)
        setState(parsed)
        setSession({
          id: sessionId,
          code: (parsed as any).code || 'LOCAL',
          game_type: (parsed as any).game_type || 'kuldvillak',
          pack: '',
          host: '',
          state: parsed,
          status: 'playing',
          created: '',
          updated: '',
        })
        markSync('local')
      } else {
        const rec = await pb.collection('game_sessions').getOne<GameSession>(sessionId, { requestKey: null })
        const recState = (rec.state || {}) as T & { hostBeat?: number }
        if (recState.hostBeat) localBeatRef.current = Math.max(localBeatRef.current, recState.hostBeat)
        setSession(rec)
        setState(recState)
        if ((recState as any)?.code) {
          rememberHostSession({
            sessionId,
            code: String((recState as any).code),
            gameType: rec.game_type,
          })
        }
        markSync('live')
      }
    } catch (e: any) {
      setError(e.message || 'Failed to load session')
      setConnection('offline')
    } finally {
      setLoading(false)
    }
  }, [sessionId, isLocal, markSync])

  useEffect(() => {
    load()

    if (!isLocal) {
      setConnection('reconnecting')
      pb.collection('game_sessions')
        .subscribe<GameSession>(sessionId, (e) => {
          if (e.action === 'update') {
            setSession(e.record)
            markSync('live')
            // Don't overwrite host's optimistic state while pushes are in flight or if echo is older
            const incomingState = (e.record.state || {}) as T & { hostBeat?: number }
            const incomingBeat = Number(incomingState.hostBeat || 0)
            if (pushingRef.current || pendingPushesRef.current > 0) {
              return
            }
            if (incomingBeat && localBeatRef.current && incomingBeat < localBeatRef.current) {
              return
            }
            if (incomingBeat) localBeatRef.current = Math.max(localBeatRef.current, incomingBeat)
            setState(incomingState)
          }
        })
        .then((unsub) => {
          unsubRef.current = unsub
          markSync('live')
        })
        .catch(() => setConnection('reconnecting'))
    } else {
      const onStorage = (ev: StorageEvent) => {
        if (ev.key === `session_${sessionId}` && ev.newValue) {
          const parsed = JSON.parse(ev.newValue)
          setState(parsed)
          if (parsed.hostBeat) localBeatRef.current = Math.max(localBeatRef.current, parsed.hostBeat)
          markSync('local')
        }
      }
      window.addEventListener('storage', onStorage)
      const poll = window.setInterval(() => {
        const raw = localStorage.getItem(`session_${sessionId}`)
        if (!raw) return
        try {
          const parsed = JSON.parse(raw)
          const beat = parsed.hostBeat || 0
          if (beat && beat !== beatRef.current) {
            beatRef.current = beat
            setState(parsed)
            markSync('local')
          }
        } catch {}
      }, 1000)
      unsubRef.current = () => {
        window.removeEventListener('storage', onStorage)
        clearInterval(poll)
      }
      markSync('local')
    }

    return () => {
      unsubRef.current?.()
      if (!isLocal) {
        pb.collection('game_sessions').unsubscribe(sessionId).catch(() => {})
      }
    }
  }, [sessionId, isLocal, load, markSync])

  // Keep card games current when a realtime connection is temporarily unavailable.
  useEffect(() => {
    if (isLocal) return
    const id=window.setInterval(async()=>{
      if (stateRef.current?.game_type !== 'kinnistu_deal' || pushingRef.current) return
      try {
        const rec=await pb.collection('game_sessions').getOne<GameSession>(sessionId,{requestKey:null})
        if (!pushingRef.current) { setSession(rec); setState(rec.state as T); markSync('live') }
      } catch { setConnection('reconnecting') }
    },3000)
    return()=>clearInterval(id)
  },[sessionId,isLocal,markSync])

  // Light heartbeat: send fresh hostBeat without ever overwriting newer optimistic host changes
  useEffect(() => {
    if (loading) return
    const sendBeat = async () => {
      const current = stateRef.current
      if (!current) return
      if (pendingPushesRef.current > 0 || pushingRef.current) return

      if (current.game_type === 'kinnistu_deal') {
        try {
          if (isLocal) {
            const raw=localStorage.getItem(`session_${sessionId}`)
            if (raw) localStorage.setItem(`session_${sessionId}`,JSON.stringify({...JSON.parse(raw),hostBeat:Date.now()}))
          } else await pb.send(`/api/kinnistu-deal/${sessionId}/heartbeat`, { method: 'POST', requestKey: null })
          markSync(isLocal?'local':'live')
        }
        catch { setConnection('reconnecting') }
        return
      }
      if (current.game_type === 'uno_flex') {
        try {
          if (isLocal) {
            const raw = localStorage.getItem(`session_${sessionId}`)
            if (raw) localStorage.setItem(`session_${sessionId}`, JSON.stringify({ ...JSON.parse(raw), hostBeat: Date.now() }))
          } else {
            await pb.send(`/api/uno-flex/${sessionId}/heartbeat`, { method: 'POST', body: { token: current.hostToken }, requestKey: null })
          }
          markSync(isLocal ? 'local' : 'live')
        } catch { setConnection('reconnecting') }
        return
      }

      const beat = Math.max(Date.now(), localBeatRef.current + 1)
      beatRef.current = beat
      localBeatRef.current = beat

      if (isLocal) {
        const next = { ...current, hostBeat: beat } as T
        localStorage.setItem(`session_${sessionId}`, JSON.stringify(next))
        markSync('local')
        return
      }

      const seqAtStart = updateSeqRef.current
      try {
        const rec = await pb.collection('game_sessions').getOne<GameSession>(sessionId, { requestKey: null })
        // Abort if host made any state update while fetching
        if (updateSeqRef.current !== seqAtStart || pendingPushesRef.current > 0 || pushingRef.current) return
        const serverState = { ...(rec.state as Record<string, unknown>), hostBeat: beat }
        await pb.collection('game_sessions').update(sessionId, { state: serverState }, { requestKey: null })
        markSync('live')
      } catch {
        setConnection('reconnecting')
      }
    }

    // Immediate heartbeat on host connect so TV knows host is online right away
    const initialTimer = window.setTimeout(sendBeat, 400)
    const id = window.setInterval(sendBeat, 7000)
    return () => {
      window.clearTimeout(initialTimer)
      clearInterval(id)
    }
  }, [loading, sessionId, isLocal, markSync])

  const update = useCallback(
    (partial: Partial<T> | ((prev: T) => T)) => {
      setState((prev) => {
        if (!prev) return prev
        const next =
          typeof partial === 'function'
            ? (partial as (p: T) => T)(prev)
            : ({ ...prev, ...partial } as T)
        const beat = Math.max(Date.now(), localBeatRef.current + 1)
        localBeatRef.current = beat
        updateSeqRef.current += 1
        const mySeq = updateSeqRef.current
        const withBeat = { ...next, hostBeat: beat } as T
        stateRef.current = withBeat

        if (isLocal) {
          localStorage.setItem(`session_${sessionId}`, JSON.stringify(withBeat))
          markSync('local')
        } else {
          pendingPushesRef.current += 1
          pushingRef.current = true
          pushQueueRef.current = pushQueueRef.current
            .catch(() => {})
            .then(async () => {
              try {
                const rec = await pb.collection('game_sessions').update(
                  sessionId,
                  { state: withBeat },
                  { requestKey: null }
                )
                setSession(rec as unknown as GameSession)
                markSync('live')
              } catch (err) {
                console.warn('[ohtu] session update failed', err)
                setConnection('reconnecting')
                // One quick retry if no newer update has replaced this snapshot
                if (mySeq === updateSeqRef.current) {
                  await new Promise((r) => setTimeout(r, 350))
                  try {
                    const retryRec = await pb.collection('game_sessions').update(
                      sessionId,
                      { state: stateRef.current || withBeat },
                      { requestKey: null }
                    )
                    setSession(retryRec as unknown as GameSession)
                    markSync('live')
                  } catch {
                    setConnection('reconnecting')
                  }
                }
              } finally {
                pendingPushesRef.current = Math.max(0, pendingPushesRef.current - 1)
                if (pendingPushesRef.current === 0) {
                  window.setTimeout(() => {
                    if (pendingPushesRef.current === 0) pushingRef.current = false
                  }, 300)
                }
              }
            })
        }
        return withBeat
      })
    },
    [sessionId, isLocal, markSync]
  )

  // Apply a server-confirmed command result without issuing a generic state update.
  const receiveState = useCallback((next: T) => {
    stateRef.current = next
    setState(next)
    markSync(isLocal ? 'local' : 'live')
  }, [isLocal, markSync])

  const retry = useCallback(() => {
    setConnection('reconnecting')
    load()
  }, [load])

  return {
    session,
    state,
    update,
    loading,
    error,
    connection,
    lastSync,
    receiveState,
    reload: load,
    retry,
  }
}
