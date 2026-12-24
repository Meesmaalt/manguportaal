import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { formatPbError } from '@/lib/pocketbase'
import { createOwnedPack, parseImportedPack } from '@/lib/sessions'
import { useAuth } from '@/hooks/useAuth'
import { useI18n } from '@/i18n/I18nContext'
import { useFeedback } from '@/components/FeedbackProvider'
import { ArrowLeft, Upload, FileJson } from 'lucide-react'

export default function ImportPack() {
  const { t } = useI18n()
  const { isLoggedIn } = useAuth()
  const { toast } = useFeedback()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)

  if (!isLoggedIn) {
    return (
      <div className="max-w-md mx-auto px-5 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-semibold text-cream">{t('importPack')}</h1>
        <p className="text-stone text-sm">{t('importNeedLogin')}</p>
        <Link to="/login" className="btn-gold">
          {t('navLogin')}
        </Link>
      </div>
    )
  }

  async function onFile(file: File) {
    setError('')
    setOk('')
    setBusy(true)
    try {
      const text = await file.text()
      let parsed: { name: string; description?: string; game_type: string; data: unknown }
      const nameGuess = file.name.replace(/\.[^.]+$/, '') || 'Imporditud pakk'
      if (file.name.endsWith('.csv') || file.name.endsWith('.tsv') || file.name.endsWith('.txt')) {
        const { parseBlitzQuestions } = await import('@/games/blitz/parseQuestions')
        const { questions, meta } = parseBlitzQuestions(text)
        if (!questions.length) throw new Error('CSV-st küsimusi ei leitud')
        parsed = {
          name: nameGuess,
          description: 'Imporditud CSV/TSV',
          game_type: 'blitz',
          data: {
            questions,
            secondsPerQuestion: meta?.secondsPerQuestion ?? 20,
            pointsMax: meta?.pointsMax ?? 1000,
            revealSeconds: meta?.revealSeconds ?? 5,
            shuffleOnStart: true,
          },
        }
      } else {
        parsed = parseImportedPack(JSON.parse(text))
      }
      await createOwnedPack({
        name: parsed.name,
        description: parsed.description,
        game_type: parsed.game_type,
        data: parsed.data,
      })
      setOk(t('importSuccess'))
      toast(t('importSuccess'), 'success')
      setTimeout(() => navigate(`/play/${parsed.game_type}`), 750)
    } catch (e: any) {
      const msg = formatPbError(e) || t('importError')
      setError(msg)
      toast(msg, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-xl mx-auto px-5 py-10 sm:py-14">
      <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-stone hover:text-cream text-xs mb-6 transition-colors">
        <ArrowLeft size={14} /> {t('packBack')}
      </Link>

      <h1 className="font-display text-3xl font-semibold text-cream mb-2">
        {t('importPack')}
      </h1>
      <p className="text-stone text-sm mb-8">{t('importHint')}</p>

      <label
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          const f = e.dataTransfer.files?.[0]
          if (f && !busy) onFile(f)
        }}
        className={`rounded-2xl p-10 border-2 border-dashed flex flex-col items-center gap-3 cursor-pointer transition-colors ${
          dragging
            ? 'border-gold bg-gold/10'
            : 'border-cream/20 bg-surface hover:border-gold/60'
        }`}
      >
        <div className="w-12 h-12 rounded-xl bg-elevated border border-hairline flex items-center justify-center text-gold">
          {dragging ? <FileJson size={22} /> : <Upload size={22} />}
        </div>
        <span className="text-cream font-semibold text-sm">
          {busy ? t('importing') : dragging ? 'Lase fail lahti' : t('importChoose')}
        </span>
        <span className="text-stone text-xs font-mono">.json · .csv · .tsv · .txt (Blitz)</span>
        <input
          type="file"
          accept="application/json,.json,.csv,.tsv,.txt"
          className="hidden"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) onFile(f)
          }}
        />
      </label>

      {error && (
        <div className="mt-5 rounded-xl bg-rose-500/10 border border-rose-500/35 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}
      {ok && (
        <div className="mt-5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 px-4 py-3 text-sm text-emerald-200">
          {ok}
        </div>
      )}
    </div>
  )
}
