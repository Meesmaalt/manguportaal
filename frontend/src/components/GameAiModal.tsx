import { useEffect, useState } from 'react'
import { Sparkles, Loader2, Copy, Check, ArrowRight, X } from 'lucide-react'
import { appToast } from '@/components/FeedbackProvider'

type Props<T = any> = {
  isOpen: boolean
  onClose: () => void
  title?: string
  subtitle?: string
  presetTopics?: string[]
  defaultTopic?: string
  promptTemplate?: string
  generateFn?: (topic: string) => Promise<T>
  onApply?: (data: T) => void
  renderPreview?: (data: T) => React.ReactNode
  onGenerate?: (topic: string, count: number, difficulty: string) => Promise<void>
  gameType?: 'kuldvillak' | 'miljonar' | 'roosid' | 'blitz' | 'alias'
}

export default function GameAiModal<T = any>({
  isOpen,
  onClose,
  title = 'AI Genereerimine',
  subtitle = 'Sisesta teema või märksõnad uue mängu sisu loomiseks',
  presetTopics = [],
  defaultTopic = '',
  promptTemplate,
  generateFn,
  onApply,
  renderPreview,
  onGenerate,
}: Props<T>) {
  const [topic, setTopic] = useState(defaultTopic)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [generatedData, setGeneratedData] = useState<T | null>(null)
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [copiedJson, setCopiedJson] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGeneratedData(null)
        setError('')
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  function handleClose() {
    setGeneratedData(null)
    setError('')
    onClose()
  }

  async function handleRun(customTopic?: string) {
    const t = (customTopic !== undefined ? customTopic : topic).trim()
    if (!t) return
    setLoading(true)
    setError('')
    try {
      if (typeof generateFn === 'function') {
        const res = await generateFn(t)
        setGeneratedData(res)
      } else if (typeof onGenerate === 'function') {
        await onGenerate(t, 15, 'medium')
        handleClose()
      } else {
        throw new Error('Mängu genereerimise funktsioon puudub.')
      }
    } catch (err: any) {
      console.error(err)
      setError(err?.message || 'AI genereerimine ebaõnnestus. Kontrolli Gemini API seadistust.')
    } finally {
      setLoading(false)
    }
  }

  function handleCopyPrompt() {
    const promptText = promptTemplate
      ? promptTemplate.replace('{TOPIC}', topic.trim() || 'Eesti popkultuur')
      : `Loo mäng teemal: ${topic.trim() || 'Eesti popkultuur'}`
    navigator.clipboard.writeText(promptText)
    setCopiedPrompt(true)
    appToast('Prompt kopeeriti lõikelauale.', 'success')
    setTimeout(() => setCopiedPrompt(false), 2000)
  }

  function handleCopyGeneratedJson() {
    if (!generatedData) return
    navigator.clipboard.writeText(JSON.stringify(generatedData, null, 2))
    setCopiedJson(true)
    appToast('JSON kopeeriti lõikelauale.', 'success')
    setTimeout(() => setCopiedJson(false), 2000)
  }

  function handleApply() {
    if (generatedData && onApply) {
      onApply(generatedData)
      handleClose()
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={handleClose}
      role="presentation"
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 rounded-2xl bg-surface border border-gold/25 shadow-2xl relative space-y-5"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-center justify-between border-b border-hairline pb-3.5">
          <div className="flex items-center gap-2.5 text-cream font-display font-bold text-lg">
            <span className="w-9 h-9 rounded-xl bg-gold/15 border border-gold/30 flex items-center justify-center text-gold shrink-0">
              <Sparkles size={18} />
            </span>
            <span>{title}</span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Sulge"
            className="text-stone hover:text-cream min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-elevated transition"
          >
            <X size={20} />
          </button>
        </div>

        {subtitle && <p className="text-xs text-stone -mt-2 leading-relaxed">{subtitle}</p>}

        {presetTopics.length > 0 && !generatedData && (
          <div className="space-y-2">
            <label className="text-[11px] font-semibold text-stone uppercase tracking-wider block">
              Kiirvalikud
            </label>
            <div className="flex flex-wrap gap-1.5">
              {presetTopics.map((pt, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setTopic(pt)
                    handleRun(pt)
                  }}
                  disabled={loading}
                  className="min-h-[34px] px-3 rounded-lg bg-elevated border border-hairline text-xs text-cream/85 hover:border-gold/50 hover:text-gold transition disabled:opacity-50"
                >
                  {pt}
                </button>
              ))}
            </div>
          </div>
        )}

        {!generatedData ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleRun()
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-cream/85">Teema või märksõnad</label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  placeholder="nt 90ndate eesti muusika, kosmos, geograafia..."
                  className="input-field text-sm flex-1 min-h-[44px]"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  autoFocus
                  disabled={loading}
                />
                <button
                  type="submit"
                  disabled={loading || !topic.trim()}
                  className="btn-gold text-xs px-5 min-h-[44px] flex items-center justify-center gap-2 font-semibold shrink-0"
                >
                  {loading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" /> Genereerin...
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} /> Genereeri
                    </>
                  )}
                </button>
              </div>
            </div>

            {promptTemplate && (
              <div className="pt-1 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="text-stone hover:text-gold flex items-center gap-1.5 transition"
                >
                  {copiedPrompt ? (
                    <>
                      <Check size={13} className="text-emerald-400" /> Kopeeritud lõikelauale
                    </>
                  ) : (
                    <>
                      <Copy size={13} /> Kopeeri prompt ChatGPT / teise AI jaoks
                    </>
                  )}
                </button>
              </div>
            )}

            {error && (
              <div className="text-rose-200 text-xs p-3 rounded-xl bg-rose-500/10 border border-rose-400/30">
                {error}
              </div>
            )}
          </form>
        ) : (
          <div className="space-y-4">
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-emerald-300 font-semibold flex items-center gap-1.5">
                <Check size={16} /> Uus mängu sisu on valmis!
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleCopyGeneratedJson}
                  className="text-xs text-gold hover:text-gold-hover flex items-center gap-1 transition"
                  title="Kopeeri sisu JSON kujul"
                >
                  {copiedJson ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedJson ? 'Kopeeritud' : 'Kopeeri JSON'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGeneratedData(null)}
                  className="text-xs text-stone hover:text-cream underline transition"
                >
                  Genereeri uuesti
                </button>
              </div>
            </div>

            {renderPreview ? (
              <div className="max-h-[50vh] overflow-y-auto pr-1">{renderPreview(generatedData)}</div>
            ) : (
              <div className="p-3.5 bg-bg-deep border border-hairline rounded-xl max-h-60 overflow-y-auto">
                <pre className="text-xs text-emerald-300 font-mono whitespace-pre-wrap break-words leading-relaxed">
                  {JSON.stringify(generatedData, null, 2)}
                </pre>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-hairline">
              <button
                type="button"
                onClick={() => setGeneratedData(null)}
                className="btn-outline text-xs min-h-[42px] px-4"
              >
                Tagasi
              </button>
              <button
                type="button"
                onClick={handleApply}
                className="btn-gold text-xs min-h-[42px] px-6 flex items-center gap-2 font-bold"
              >
                <span>Võta mängus kasutusse</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
