import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { pb, type GameSession } from '@/lib/pocketbase'
import type { BlitzState, BlitzTeamId } from '@/games/blitz/types'
import { sortedPlayers } from '@/games/blitz/types'
import { teamTotals } from '@/games/blitz/logic'
import { BlitzStage } from '@/games/blitz/BlitzStage'
import { appUrl } from '@/lib/config'
import { Trophy, Copy, Check, Share2, QrCode, ArrowLeft } from 'lucide-react'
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
  const [qrFailed, setQrFailed] = useState(false)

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
      <div className="min-h-screen flex items-center justify-center bg-[#060b16] text-slate-400 text-sm">
        Laadin tulemusi…
      </div>
    )
  }

  return (
    <BlitzStage>
      <div className="min-h-screen px-4 py-8 sm:py-12">
        <div className="max-w-lg mx-auto space-y-6">
          <div className="text-center space-y-2">
            <Trophy className="mx-auto text-gold" size={38} strokeWidth={1.75} />
            <h1 className="font-display text-3xl font-bold text-white tracking-tight">Tulemused</h1>
            <p className="text-xs text-slate-400 font-mono tracking-[0.2em] tabular-nums">
              {code}
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-sm text-center">
              {error}
            </div>
          )}

          {teams && rows.length > 0 && (
            <div className="grid grid-cols-2 divide-x divide-white/[0.08] rounded-xl bg-[#1a1816] border border-white/[0.08] overflow-hidden">
              <div className={`px-4 py-4 text-center ${teams.a >= teams.b ? 'bg-rose-500/10' : ''}`}>
                <div className="text-xs text-rose-300 font-medium">Tiim A</div>
                <div className="font-display font-bold text-2xl text-white tabular-nums mt-0.5">{teams.a}</div>
              </div>
              <div className={`px-4 py-4 text-center ${teams.b >= teams.a ? 'bg-sky-500/10' : ''}`}>
                <div className="text-xs text-sky-300 font-medium">Tiim B</div>
                <div className="font-display font-bold text-2xl text-white tabular-nums mt-0.5">{teams.b}</div>
              </div>
            </div>
          )}

          {!rankedRows.length ? (
            <div className="rounded-xl bg-[#1a1816] border border-white/[0.08] p-8 text-center text-slate-400 text-sm">
              Tulemusi ei leitud. Mäng võib olla alles pooleli või sessioon aegunud.
            </div>
          ) : (
            <div className="rounded-xl bg-[#1a1816] border border-white/[0.08] overflow-hidden divide-y divide-white/[0.06]">
              {rankedRows.map((r, i) => (
                <div
                  key={`${r.name}-${i}`}
                  className={`flex items-center justify-between gap-3 px-4 py-3.5 text-sm ${
                    r.rank === 1 ? 'bg-gold/[0.08]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-6 text-center shrink-0 font-mono tabular-nums font-semibold ${
                        r.rank === 1 ? 'text-gold' : r.rank === 2 ? 'text-slate-200' : r.rank === 3 ? 'text-amber-500' : 'text-slate-500'
                      }`}
                    >
                      {r.rank}.
                    </span>
                    {r.avatar && <span className="shrink-0 text-base">{r.avatar}</span>}
                    <div className="min-w-0">
                      <span className="font-medium text-white truncate block">{r.name}</span>
                      {r.team && state?.teamsEnabled && (
                        <span className={`text-[11px] ${r.team === 'a' ? 'text-rose-300' : 'text-sky-300'}`}>
                          Tiim {r.team.toUpperCase()}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className={`font-display font-bold tabular-nums shrink-0 ${r.rank === 1 ? 'text-gold' : 'text-slate-200'}`}>
                    {r.score} p
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-xl bg-[#1a1816] border border-white/[0.08] p-5 flex flex-col items-center gap-4">
            {qrFailed ? (
              <div className="w-36 h-36 rounded-xl bg-[#121110] border border-white/[0.08] flex flex-col items-center justify-center gap-2 text-slate-400">
                <QrCode size={36} className="text-gold/70" />
                <span className="text-xs font-mono tracking-widest text-white tabular-nums">{code}</span>
              </div>
            ) : (
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(shareUrl)}`}
                alt={`QR-kood tulemustele ${code}`}
                referrerPolicy="no-referrer"
                onError={() => setQrFailed(true)}
                className="rounded-xl bg-white p-2"
                width={148}
                height={148}
              />
            )}
            <p className="text-xs text-slate-400 text-center break-all max-w-xs">{shareUrl}</p>
            <div className="flex flex-wrap gap-2.5 justify-center w-full sm:w-auto">
              <button
                type="button"
                className="btn-outline flex-1 sm:flex-initial text-xs min-h-[42px] inline-flex items-center justify-center gap-1.5"
                onClick={copyLink}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                <span>{copied ? 'Kopeeritud' : 'Kopeeri link'}</span>
              </button>
              <button
                type="button"
                className="btn-gold flex-1 sm:flex-initial text-xs min-h-[42px] inline-flex items-center justify-center gap-1.5"
                onClick={nativeShare}
              >
                <Share2 size={14} />
                <span>Jaga</span>
              </button>
            </div>
          </div>

          <div className="text-center">
            <Link
              to={`/blitz/${code}`}
              className="inline-flex items-center gap-1.5 text-slate-400 hover:text-gold text-sm transition-colors"
            >
              <ArrowLeft size={14} />
              <span>Tagasi mängija vaatesse</span>
            </Link>
          </div>
        </div>
      </div>
    </BlitzStage>
  )
}
