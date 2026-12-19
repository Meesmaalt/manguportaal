import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { pb, type GameSession } from '@/lib/pocketbase'
import type { BlitzState, BlitzTeamId } from '@/games/blitz/types'
import { sortedPlayers } from '@/games/blitz/types'
import { teamTotals } from '@/games/blitz/logic'
import { BlitzStage } from '@/games/blitz/BlitzStage'
import { appUrl } from '@/lib/config'
import { Trophy, Copy, Check, Share2 } from 'lucide-react'
import { playFx } from '@/lib/audio'

type ResultRow = { name: string; score: number; avatar?: string; team?: BlitzTeamId }

function findLocalResults(code: string): BlitzState | null {
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key?.startsWith('session_')) continue
    try {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const data = JSON.parse(raw) as BlitzState
      if (data.code?.toUpperCase() === code) return data
    } catch {}
  }
  return null
}

export default function BlitzResults() {
  const { code: codeParam } = useParams<{ code: string }>()
  const code = (codeParam || '').toUpperCase()
  const [state, setState] = useState<BlitzState | null>(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!code) {
      setError('Puudub kood')
      setLoading(false)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const list = await pb.collection('game_sessions').getList<GameSession>(1, 1, {
          filter: `code = "${code}"`,
        })
        if (list.items.length) {
          if (!cancelled) setState(list.items[0].state as BlitzState)
        } else {
          const local = findLocalResults(code)
          if (!cancelled && local) setState(local)
        }
      } catch (e: any) {
        const local = findLocalResults(code)
        if (!cancelled) {
          if (local) setState(local)
          else setError(e?.message || 'Ei õnnestunud laadida')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [code])

  const rows: ResultRow[] = useMemo(() => {
    if (state?.resultsSnapshot?.rows?.length) {
      return state.resultsSnapshot.rows
    }
    if (!state) return []
    return sortedPlayers(state.players || []).map((p) => ({
      name: p.name,
      score: p.score,
      avatar: p.avatar,
      team: p.team,
    }))
  }, [state])

  // Tie-aware ranking (e.g. 1, 1, 3)
  const rankedRows = useMemo(() => {
    let lastScore: number | null = null
    let lastRank = 1
    return rows.map((r, i) => {
      const rank = lastScore === r.score ? lastRank : i + 1
      lastScore = r.score
      lastRank = rank
      return { ...r, rank }
    })
  }, [rows])

  const teams = useMemo(() => {
    if (!state?.teamsEnabled) return null
    if (state.resultsSnapshot?.rows?.length) {
      let a = 0
      let b = 0
      for (const r of state.resultsSnapshot.rows) {
        if (r.team === 'a') a += r.score
        else if (r.team === 'b') b += r.score
      }
      return { a, b }
    }
    return teamTotals(state)
  }, [state])

  const shareUrl = appUrl(`/blitz/${code}/tulemused`)

  function copyLink() {
    navigator.clipboard
      .writeText(shareUrl)
      .then(() => {
        setCopied(true)
        playFx('click')
        setTimeout(() => setCopied(false), 2000)
      })
      .catch(() => {})
  }

  async function nativeShare() {
    try {
      if (navigator.share) {
        await navigator.share({
          title: `Blitz tulemused · ${code}`,
          text: rankedRows
            .slice(0, 3)
            .map((r) => `${r.rank}. ${r.name} ${r.score}p`)
            .join('\n'),
          url: shareUrl,
        })
      } else {
        copyLink()
      }
    } catch {
      copyLink()
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#060b16] text-[#dfba58] text-sm">
        Laadin tulemusi…
      </div>
    )
  }

  return (
    <BlitzStage>
      <div className="min-h-screen px-4 py-10">
        <div className="max-w-md mx-auto">
          <div className="text-center mb-6">
            <Trophy className="mx-auto text-[#dfba58] mb-2" size={44} />
            <h1 className="font-display text-3xl blitz-logo">Tulemused</h1>
            <p className="blitz-code-pill inline-block mt-3 text-sm">{code}</p>
          </div>

          {error && <p className="text-rose-400 text-sm text-center mb-4">{error}</p>}

          {teams && rows.length > 0 && (
            <div className="grid grid-cols-2 gap-2 mb-4">
              <div
                className={`rounded-xl border px-3 py-2.5 text-center ${
                  teams.a >= teams.b
                    ? 'bg-rose-500/15 border-rose-400/50'
                    : 'bg-white/[0.03] border-white/10'
                }`}
              >
                <div className="text-[11px] uppercase tracking-wider text-rose-300 font-bold">Tiim A</div>
                <div className="font-display font-black text-2xl text-white tabular-nums">{teams.a}</div>
              </div>
              <div
                className={`rounded-xl border px-3 py-2.5 text-center ${
                  teams.b >= teams.a
                    ? 'bg-sky-500/15 border-sky-400/50'
                    : 'bg-white/[0.03] border-white/10'
                }`}
              >
                <div className="text-[11px] uppercase tracking-wider text-sky-300 font-bold">Tiim B</div>
                <div className="font-display font-black text-2xl text-white tabular-nums">{teams.b}</div>
              </div>
            </div>
          )}

          {!rankedRows.length ? (
            <p className="text-center text-white/55 text-sm">
              Tulemusi ei leitud. Mäng võib olla alles pooleli või sessioon aegunud.
            </p>
          ) : (
            <div className="blitz-glass rounded-2xl p-4 space-y-2 mb-6">
              {rankedRows.map((r, i) => (
                <div
                  key={`${r.name}-${i}`}
                  className={`flex justify-between items-center px-3.5 py-2.5 rounded-xl text-sm border ${
                    r.rank === 1
                      ? 'bg-[#dfba58]/15 border-[#dfba58]/45'
                      : 'bg-white/[0.03] border-white/10'
                  }`}
                >
                  <span className="font-semibold text-white flex items-center gap-2 min-w-0">
                    <span className="w-6 text-center shrink-0 tabular-nums">
                      {r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : `${r.rank}.`}
                    </span>
                    {r.avatar ? <span className="shrink-0">{r.avatar}</span> : null}
                    <span className="truncate">{r.name}</span>
                    {r.team && state?.teamsEnabled && (
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0 ${
                          r.team === 'a'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {r.team}
                      </span>
                    )}
                  </span>
                  <span className="font-display font-black text-[#f3dc9a] tabular-nums shrink-0 ml-2">
                    {r.score} p
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col items-center gap-3 mb-8">
            <img
              src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(shareUrl)}`}
              alt="QR"
              referrerPolicy="no-referrer"
              className="rounded-xl border border-white/15 bg-white p-2"
              width={160}
              height={160}
            />
            <p className="text-xs text-white/45 text-center break-all max-w-xs">{shareUrl}</p>
            <div className="flex flex-wrap gap-2 justify-center">
              <button type="button" className="btn-outline text-xs flex items-center gap-1" onClick={copyLink}>
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? 'Kopeeritud' : 'Kopeeri link'}
              </button>
              <button type="button" className="btn-gold text-xs flex items-center gap-1" onClick={nativeShare}>
                <Share2 size={12} /> Jaga
              </button>
            </div>
          </div>

          <p className="text-center">
            <Link to={`/blitz/${code}`} className="text-[#dfba58]/85 text-sm hover:text-[#f3dc9a]">
              ← Tagasi mängija vaatesse
            </Link>
          </p>
        </div>
      </div>
    </BlitzStage>
  )
}
