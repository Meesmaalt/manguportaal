import { useEffect, useState } from 'react'
import { Key, ExternalLink, Check, AlertCircle, Trash2, X } from 'lucide-react'
import { getClientGeminiKey, setClientGeminiKey } from '@/lib/geminiClient'
import { appToast } from '@/components/FeedbackProvider'

type Props = {
  isOpen: boolean
  onClose: () => void
  onSaved?: () => void
}

export default function GeminiApiKeyModal({ isOpen, onClose, onSaved }: Props) {
  const [keyInput, setKeyInput] = useState(() => getClientGeminiKey())
  const [savedMessage, setSavedMessage] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null)

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  function handleSave() {
    setClientGeminiKey(keyInput.trim())
    setSavedMessage(true)
    setTestResult(null)
    appToast('API võti salvestati.', 'success')
    onSaved?.()
    setTimeout(() => {
      setSavedMessage(false)
      onClose()
    }, 800)
  }

  function handleClear() {
    setClientGeminiKey('')
    setKeyInput('')
    setTestResult({ success: true, message: 'API võti eemaldatud.' })
    onSaved?.()
  }

  async function handleTest() {
    const key = keyInput.trim()
    if (!key) {
      setTestResult({ success: false, message: 'Sisesta enne testimist võti.' })
      return
    }
    setTesting(true)
    setTestResult(null)
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=${encodeURIComponent(key)}`
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Say "OK"' }] }],
        }),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err?.error?.message || `Viga (${res.status})`)
      }

      setTestResult({ success: true, message: 'API võti on kehtiv ja töötab.' })
    } catch (e: any) {
      setTestResult({ success: false, message: `Test ebaõnnestus: ${e?.message || 'Kontrolli võtit'}` })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="max-w-lg w-full p-6 rounded-2xl bg-surface border border-gold/30 shadow-2xl relative space-y-4"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Gemini API võti"
      >
        <div className="flex items-center justify-between border-b border-hairline pb-3">
          <div className="flex items-center gap-2.5 text-cream font-display font-bold text-lg">
            <span className="w-9 h-9 rounded-xl bg-gold/15 border border-gold/30 flex items-center justify-center text-gold shrink-0">
              <Key size={18} />
            </span>
            <span>Gemini API võti</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sulge"
            className="text-stone hover:text-cream min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-elevated transition"
          >
            <X size={20} />
          </button>
        </div>

        <p className="text-xs text-stone leading-relaxed">
          AI abil mängude sisu genereerimiseks saab igaüks kasutada oma <strong className="text-cream">tasuta</strong> Google AI Studio API võtit. Võti salvestatakse ainult Sinu brauseri mällu (localStorage).
        </p>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-cream/85 block">
            Google AI Studio API võti
          </label>
          <input
            type="password"
            placeholder="AIzaSy..."
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            className="input-field text-sm font-mono tracking-wider min-h-[44px]"
            autoFocus
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
          <a
            href="https://aistudio.google.com/app/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="text-gold hover:underline flex items-center gap-1 font-medium"
          >
            Hangi tasuta API võti (Google AI Studio)
            <ExternalLink size={12} />
          </a>

          {keyInput.trim() && (
            <button
              type="button"
              onClick={handleClear}
              className="text-rose-300/85 hover:text-rose-200 flex items-center gap-1 text-[11px] transition"
            >
              <Trash2 size={11} /> Eemalda võti
            </button>
          )}
        </div>

        {testResult && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
              testResult.success
                ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
            }`}
          >
            {testResult.success ? <Check size={14} className="shrink-0" /> : <AlertCircle size={14} className="shrink-0" />}
            <span>{testResult.message}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
          <button
            type="button"
            onClick={handleTest}
            disabled={testing || !keyInput.trim()}
            className="btn-outline text-xs min-h-[42px] px-4"
          >
            {testing ? 'Kontrollin...' : 'Testi võtit'}
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="btn-gold text-xs min-h-[42px] px-5 flex items-center gap-1.5 font-semibold"
          >
            {savedMessage ? (
              <>
                <Check size={14} /> Salvestatud
              </>
            ) : (
              'Salvesta'
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
