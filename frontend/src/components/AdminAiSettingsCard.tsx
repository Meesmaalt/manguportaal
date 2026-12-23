import { aiHeaders } from '@/lib/aiAuth'
import { useState, useEffect } from 'react'
import { Sparkles, Key, Check, ExternalLink, ShieldCheck, Trash2, RefreshCw, Cpu, AlertCircle } from 'lucide-react'
import { appUrl } from '@/lib/config'

type FetchedModel = {
  name: string
  displayName?: string
  description?: string
  tier?: 'flash' | 'pro' | 'other'
  recommended?: boolean
  supportedActions?: string[]
}

const DEFAULT_MODEL = 'gemini-helium'

const RECOMMENDED_MODELS = [
  { id: 'gemini-helium', label: 'Vaikimisi', note: 'Kiire, täpne eesti keeles ja soodne' },
  { id: 'gemini-3.5-flash-lite', label: 'Kiireim', note: 'Kerge ja soodne suurte pakkide jaoks' },
  { id: 'gemini-4-neon', label: 'Tugev loogika', note: 'Keerukamate mängude ja tõlgete jaoks (tasuline võti)' },
  { id: 'gemini-4-carbon', label: 'Sügavaim', note: 'Maksimaalne kvaliteet (tasuline võti)' },
]

export default function AdminAiSettingsCard() {
  const [apiKey, setApiKey] = useState('')
  const [maskedKey, setMaskedKey] = useState('')
  const [source, setSource] = useState<'admin' | 'env' | 'none'>('none')
  const [model, setModel] = useState(DEFAULT_MODEL)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [hasKey, setHasKey] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)

  const [availableModels, setAvailableModels] = useState<FetchedModel[]>([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [modelError, setModelError] = useState('')

  useEffect(() => {
    fetch(appUrl('/api/ai/key'), { headers: aiHeaders() })
      .then((res) => res.json())
      .then((data) => {
        if (data.ok) {
          setHasKey(Boolean(data.hasKey))
          setMaskedKey(data.maskedKey || '')
          setSource(data.source || (data.hasKey ? 'admin' : 'none'))
          if (data.model) setModel(data.model)
        }
      })
      .catch(() => {})
  }, [])

  async function fetchModels() {
    setLoadingModels(true)
    setModelError('')
    try {
      const res = await fetch(appUrl('/api/ai/models'), {
        method: 'POST',
        headers: aiHeaders(),
        body: JSON.stringify({ key: apiKey.trim() || undefined }),
      })
      const data = await res.json()
      if (!data.ok) {
        throw new Error(data.error || 'Mudelite pärimine ebaõnnestus')
      }
      setAvailableModels(data.models || [])
    } catch (err: any) {
      setModelError(err.message || 'Mudelite pärimine ebaõnnestus')
    } finally {
      setLoadingModels(false)
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaveError('')
    setSaved(false)
    setSaving(true)
    const val = apiKey.trim()
    try {
      const res = await fetch(appUrl('/api/ai/key'), {
        method: 'POST',
        headers: aiHeaders(),
        body: JSON.stringify({
          ...(val ? { key: val } : {}),
          model: model.trim() || DEFAULT_MODEL,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Salvestamine ebaõnnestus')
      }
      setHasKey(Boolean(data.hasKey))
      setMaskedKey(data.maskedKey || '')
      setSource(data.source || (data.hasKey ? 'admin' : 'none'))
      if (data.model) setModel(data.model)
      setApiKey('')
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (err: any) {
      setSaveError(err?.message || 'Salvestamine ebaõnnestus')
    } finally {
      setSaving(false)
    }
  }

  async function handleClear() {
    setSaveError('')
    setSaved(false)
    setSaving(true)
    setConfirmClear(false)
    try {
      const res = await fetch(appUrl('/api/ai/key'), {
        method: 'POST',
        headers: aiHeaders(),
        body: JSON.stringify({ clearKey: true, model: DEFAULT_MODEL }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Eemaldamine ebaõnnestus')
      }
      setApiKey('')
      setHasKey(Boolean(data.hasKey))
      setMaskedKey(data.maskedKey || '')
      setSource(data.source || 'none')
      setModel(data.model || DEFAULT_MODEL)
      setAvailableModels([])
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (err: any) {
      setSaveError(err?.message || 'Eemaldamine ebaõnnestus')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-xl bg-[#0d1626] border border-white/[0.08] overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 sm:px-6 border-b border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
            <Sparkles size={17} className="text-gold shrink-0" />
            <span>Google Gemini AI</span>
          </h2>
          <p className="text-xs text-slate-400">
            Võti salvestub serverisse (<code className="text-slate-300">/app/data</code>) · ühtegi .env muutujat pole vaja
          </p>
        </div>
        <div className="text-xs text-slate-400 shrink-0">
          {hasKey ? (
            <span className="text-emerald-400 font-medium">
              Aktiivne · {source === 'admin' ? 'Admin-paneel' : 'Keskkond'}
            </span>
          ) : (
            <span className="text-amber-400 font-medium">Võti puudub</span>
          )}
        </div>
      </div>

      <form onSubmit={handleSave} className="p-5 sm:p-6 space-y-6">
        {/* API key row */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label htmlFor="gemini-api-key" className="text-sm font-medium text-white flex items-center gap-1.5">
              <Key size={14} className="text-gold shrink-0" />
              <span>API võti</span>
            </label>
            {hasKey && maskedKey && (
              <span className="text-xs text-slate-400 font-mono tabular-nums">
                Salvestatud: <span className="text-emerald-400">{maskedKey}</span>
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="gemini-api-key"
              type="password"
              placeholder={hasKey ? 'Uus võti (jäta tühjaks, et säilitada praegune)' : 'AIzaSy...'}
              className="input-field font-mono text-sm flex-1 min-h-[42px]"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              autoComplete="off"
            />
            <button
              type="submit"
              disabled={saving}
              className="btn-gold text-sm !py-2.5 !px-5 min-h-[42px] inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <Check size={15} />
              <span>{saving ? 'Salvestan…' : 'Salvesta'}</span>
            </button>
            {hasKey && source === 'admin' && !confirmClear && (
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmClear(true)}
                className="btn-outline text-sm !py-2.5 !px-3.5 min-h-[42px] border-rose-500/35 text-rose-400 hover:bg-rose-500/10 hover:border-rose-500/60 hover:text-rose-300 inline-flex items-center justify-center gap-1.5 shrink-0"
                title="Kustuta salvestatud võti"
              >
                <Trash2 size={14} />
                <span>Eemalda</span>
              </button>
            )}
            {confirmClear && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-3.5 py-2.5 min-h-[42px] rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium whitespace-nowrap"
                >
                  Jah, kustuta
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3 py-2.5 min-h-[42px] rounded-lg border border-white/15 text-slate-300 hover:text-white text-xs whitespace-nowrap"
                >
                  Tühista
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Model selector */}
        <div className="pt-5 border-t border-white/[0.06] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="gemini-model-input" className="text-sm font-medium text-white flex items-center gap-1.5">
              <Cpu size={14} className="text-gold shrink-0" />
              <span>Valitud mudel</span>
            </label>
            <button
              type="button"
              onClick={fetchModels}
              disabled={loadingModels || (!apiKey && !hasKey)}
              className="text-xs text-slate-300 hover:text-gold inline-flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg border border-white/10 hover:border-gold/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              title="Päri Google API-st sinu võtmega ligipääsetavad mudelid"
            >
              <RefreshCw size={12} className={loadingModels ? 'animate-spin' : ''} />
              <span>{loadingModels ? 'Laadin…' : 'Päri mudelid API-st'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {RECOMMENDED_MODELS.map((m) => {
              const active = model === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setModel(m.id)}
                  className={`text-left p-3.5 rounded-lg border transition-colors min-h-[44px] ${
                    active
                      ? 'bg-gold/10 border-gold/70 text-white'
                      : 'bg-[#070d18]/60 border-white/[0.08] text-slate-300 hover:border-white/20 hover:text-white'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`font-mono text-xs font-semibold ${active ? 'text-gold' : 'text-white'}`}>
                      {m.id}
                    </span>
                    <span className="text-[11px] text-slate-400 shrink-0">{m.label}</span>
                  </div>
                  <div className="text-xs text-slate-400 mt-1 leading-snug">{m.note}</div>
                </button>
              )
            })}
          </div>

          <div>
            {availableModels.length > 0 ? (
              <select
                id="gemini-model-input"
                className="input-field text-sm font-mono min-h-[42px]"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              >
                {availableModels.map((m) => (
                  <option key={m.name} value={m.name}>
                    {m.name} {m.displayName && m.displayName !== m.name ? `(${m.displayName})` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="gemini-model-input"
                type="text"
                list="gemini-models"
                className="input-field text-sm font-mono min-h-[42px]"
                value={model}
                placeholder="nt gemini-helium"
                onChange={(e) => setModel(e.target.value)}
              />
            )}

            <datalist id="gemini-models">
              {RECOMMENDED_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.note}
                </option>
              ))}
              <option value="gemini-2.5-flash">Varasem kiire mudel</option>
              <option value="gemini-flash-latest">Uusim Flash alias</option>
            </datalist>
          </div>

          {modelError && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle size={14} className="shrink-0" />
              <span>{modelError}</span>
            </div>
          )}

          {availableModels.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="tabular-nums">Leitud {availableModels.length} sobivat mudelit</span>
                <span className="font-mono text-gold">{model}</span>
              </div>
              <div className="max-h-52 overflow-y-auto divide-y divide-white/[0.06] border border-white/[0.08] rounded-lg bg-[#070d18]/60">
                {availableModels.map((m) => {
                  const isSelected = model === m.name
                  const tierLabel = m.tier === 'flash' ? 'Kiire' : m.tier === 'pro' ? 'Pro' : 'Muu'
                  return (
                    <button
                      key={m.name}
                      type="button"
                      onClick={() => setModel(m.name)}
                      className={`w-full text-left px-3.5 py-2.5 text-xs transition-colors flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-gold/10 text-gold font-semibold'
                          : 'text-slate-300 hover:bg-white/[0.03] hover:text-white'
                      }`}
                    >
                      <span className="font-mono truncate">{m.name}</span>
                      <span className="text-[11px] text-slate-400 shrink-0 whitespace-nowrap">
                        {m.recommended ? 'Soovitatud · ' : ''}
                        {tierLabel}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Help line */}
        <div className="pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-slate-500 shrink-0" />
            <span>Võti ei jõua kunagi brauserisse ega klientrakendusse.</span>
          </span>
          <a
            href="https://aistudio.google.com/app/apikey"
            target="_blank"
            rel="noreferrer"
            className="text-gold hover:text-gold-hover inline-flex items-center gap-1 underline underline-offset-4"
          >
            <span>Loo võti Google AI Studios</span>
            <ExternalLink size={11} />
          </a>
        </div>

        {saveError && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle size={14} className="shrink-0" />
            <span>{saveError}</span>
          </div>
        )}

        {saved && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs flex items-center gap-2">
            <Check size={14} className="shrink-0" />
            <span>Gemini seaded on serverisse salvestatud.</span>
          </div>
        )}
      </form>
    </div>
  )
}
