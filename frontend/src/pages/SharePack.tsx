import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { pb, formatPbError, type Pack } from '@/lib/pocketbase'
import { createOwnedPack } from '@/lib/sessions'
import { useAuth } from '@/hooks/useAuth'
import { useI18n } from '@/i18n/I18nContext'
import type { TranslationKey } from '@/i18n/translations'
import { getGameVisual } from '@/lib/gameVisuals'
import { GameCoverArt } from '@/components/GameCoverArt'
import { useFeedback } from '@/components/FeedbackProvider'
import { ArrowLeft, Copy, Check, Play } from 'lucide-react'

export default function SharePack() {
  const { id } = useParams<{ id: string }>()
  const { isLoggedIn } = useAuth()
  const { t } = useI18n()
  const { toast } = useFeedback()
  const navigate = useNavigate()
  const [pack, setPack] = useState<Pack | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!id) return
    pb.collection('packs')
      .getOne<Pack>(id)
      .then(setPack)
      .catch((e) => setError(formatPbError(e) || 'Pakki ei leitud või see pole avalik.'))
  }, [id])

  async function clonePack() {
    if (!pack || !isLoggedIn) {
      navigate('/login')
      return
    }
    setBusy(true)
    setError('')
    try {
      const created = await createOwnedPack({
        name: `${pack.name} (koopia)`,
        description: pack.description || '',
        game_type: pack.game_type,
        data: pack.data,
      })
      toast('Pakk kopeeriti sinu kontole.', 'success')
      navigate(`/packs/${created.id}/edit`)
    } catch (e: any) {
      const msg = formatPbError(e) || 'Kloonimine ebaõnnestus.'
      setError(msg)
      toast(msg, 'error')
    } finally {
      setBusy(false)
    }
  }

  function copyLink() {
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true)
      toast('Jagamislink kopeeriti lõikelauale.', 'success')
      setTimeout(() => setCopied(false), 2000)
    }).catch(() => {
      toast('Lingi kopeerimine ebaõnnestus.', 'error')
    })
  }

  const qCount =
    pack && typeof pack.data === 'object' && pack.data && Array.isArray((pack.data as any).questions)
      ? (pack.data as any).questions.length
      : null

  return (
    <div className="max-w-xl mx-auto px-5 py-10 sm:py-14">
      <Link to="/gallery" className="inline-flex items-center gap-1.5 text-stone hover:text-cream text-xs mb-6 transition-colors">
        <ArrowLeft size={14} /> Tagasi galeriisse
      </Link>

      {error && !pack && (
        <div className="card-panel border-rose-500/35 bg-rose-500/10 p-6 text-sm text-rose-200">
          {error}
        </div>
      )}

      {!pack && !error && (
        <div className="rounded-2xl bg-surface border border-hairline overflow-hidden" aria-busy="true">
          <div className="h-36 bg-elevated/60" />
          <div className="p-6 space-y-3">
            <div className="h-4 w-24 bg-elevated rounded" />
            <div className="h-7 w-2/3 bg-elevated rounded" />
            <div className="h-4 w-full bg-elevated/70 rounded" />
          </div>
        </div>
      )}

      {pack && (
        <div className="rounded-2xl bg-surface border border-hairline overflow-hidden shadow-xl">
          <div className="relative h-36 w-full">
            <GameCoverArt
              gameId={pack.game_type}
              title={t(('game_' + pack.game_type) as TranslationKey)}
              className="h-full w-full"
            />
          </div>
          <div className="p-6 sm:p-7 space-y-4">
            <div>
              <p
                className="text-xs font-semibold uppercase tracking-[0.06em] mb-1.5"
                style={{ color: getGameVisual(pack.game_type).accent }}
              >
                {t(('game_' + pack.game_type) as TranslationKey)}
                {qCount != null ? ` · ${qCount} küsimust` : ''}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-cream leading-tight">
                {pack.name}
              </h1>
              {pack.description && (
                <p className="text-stone text-sm mt-2 leading-relaxed">{pack.description}</p>
              )}
            </div>

            {error && <p className="text-rose-300 text-sm">{error}</p>}

            <div className="flex flex-wrap gap-2.5 pt-3 border-t border-hairline">
              <Link to={`/play/${pack.game_type}`} className="btn-gold text-sm">
                <Play size={14} className="fill-current" /> Mängi
              </Link>
              <button
                type="button"
                className="btn-outline text-sm"
                disabled={busy}
                onClick={clonePack}
              >
                {busy ? 'Kopeerin…' : 'Klooni endale'}
              </button>
              <button type="button" className="btn-outline text-sm" onClick={copyLink}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                <span>{copied ? 'Kopeeritud' : 'Kopeeri link'}</span>
              </button>
            </div>

            {!isLoggedIn && (
              <p className="text-xs text-stone">
                Kloonimiseks <Link to="/login" className="text-gold hover:underline">logi sisse</Link>.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
