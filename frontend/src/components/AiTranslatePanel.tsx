import { useState } from 'react'
import { Languages, Loader2, CheckCircle2, AlertCircle, Trash2 } from 'lucide-react'
import { aiHeaders } from '@/lib/aiAuth'
import { appUrl } from '@/lib/config'

export const TRANSLATE_LANGUAGES = [
  'Inglise',
  'Vene',
  'Soome',
  'Saksa',
  'Hispaania',
  'Prantsuse',
  'Läti',
  'Leedu',
  'Rootsi',
] as const

/** Removes " / translation" suffix from every non-header line in line-based games. */
export function stripLineTranslations(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) return line
      if (trimmed.includes(' / ')) return trimmed.slice(0, trimmed.indexOf(' / ')).trim()
      if (trimmed.includes(' // ')) return trimmed.slice(0, trimmed.indexOf(' // ')).trim()
      return line
    })
    .join('\n')
}

export function hasLineTranslations(text: string): boolean {
  return text.split('\n').some((line) => {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) return false
    return trimmed.includes(' / ') || trimmed.includes(' // ')
  })
}

type Props = {
  open: boolean
  onToggleOpen: (next: boolean) => void
  gameType: string
  hasTranslations: boolean
  itemCountLabel?: string
  helperText?: string
  disabled?: boolean
  onGetData: () => any
  onApplyTranslated: (translatedData: any, targetLang: string) => void
  onClearTranslations: () => void
}

export default function AiTranslatePanel({
  open,
  onToggleOpen,
  gameType,
  hasTranslations,
  itemCountLabel,
  helperText = 'Vali sihtkeel ja vajuta tõlkimise nuppu. Allpool ilmuvad tõlke lahtrid, mida saad enne salvestamist ka käsitsi muuta.',
  disabled = false,
  onGetData,
  onApplyTranslated,
  onClearTranslations,
}: Props) {
  const [selectedLang, setSelectedLang] = useState<string>('Inglise')
  const [customLang, setCustomLang] = useState('')
  const [translating, setTranslating] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [successMsg, setSuccessMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const effectiveLang = (customLang.trim() || selectedLang).trim()

  async function handleTranslate() {
    if (!effectiveLang) {
      setErrorMsg('Vali sihtkeel või sisesta keele nimi.')
      return
    }
    let payloadData: any
    try {
      payloadData = onGetData()
    } catch (e: any) {
      setErrorMsg(e?.message || 'Andmete lugemine ebaõnnestus.')
      return
    }

    setTranslating(true)
    setErrorMsg('')
    setSuccessMsg('')
    setConfirmClear(false)

    try {
      const res = await fetch(appUrl('/api/ai/translate'), {
        method: 'POST',
        headers: aiHeaders(),
        body: JSON.stringify({
          packData: payloadData,
          gameType,
          targetLanguage: effectiveLang,
        }),
      })

      const rawText = await res.text()
      let json: any = null
      try {
        json = rawText ? JSON.parse(rawText) : null
      } catch {
        json = null
      }

      if (res.status === 401) {
        throw new Error('Tõlkimiseks logi kõigepealt sisse.')
      }
      if (!res.ok || !json?.ok) {
        const msg = json?.error || `Tõlkimine ebaõnnestus (HTTP ${res.status}).`
        if (/GEMINI_API_KEY/i.test(msg)) {
          throw new Error('Gemini API võti puudub. Lisa see lehelt Admin → Gemini AI seaded.')
        }
        throw new Error(msg)
      }

      if (!json.translatedData) {
        throw new Error('AI ei tagastanud tõlgitud andmeid. Proovi uuesti.')
      }

      onApplyTranslated(json.translatedData, effectiveLang)
      onToggleOpen(true)
      setSuccessMsg(`Tõlge (${effectiveLang}) lisatud! Saad väljad allpool üle vaadata ja siis salvestada.`)
    } catch (e: any) {
      setErrorMsg(e?.message || 'Tõlkimine ebaõnnestus.')
    } finally {
      setTranslating(false)
    }
  }

  function handleClearConfirmed() {
    onClearTranslations()
    setConfirmClear(false)
    setErrorMsg('')
    setSuccessMsg('Tõlked eemaldatud.')
  }

  return (
    <div className="rounded-2xl border border-white/[0.1] bg-[#0d1626] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-400/25 flex items-center justify-center shrink-0">
            <Languages size={17} className="text-cyan-300" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-display font-bold text-white flex items-center gap-2 flex-wrap">
              <span>Tõlge ja kakskeelsus</span>
              {hasTranslations && (
                <span className="text-[11px] font-sans font-semibold text-cyan-300">
                  · tõlked olemas
                </span>
              )}
            </div>
            <p className="text-[11px] text-white/50 truncate">
              {open
                ? `Tõlkeväljad on nähtaval${itemCountLabel ? ` (${itemCountLabel})` : ''}`
                : 'Tõlkeväljad on peidetud — ava tõlge, et keel valida ja tõlkida'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMsg('')
            setSuccessMsg('')
            setConfirmClear(false)
            onToggleOpen(!open)
          }}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-bold border transition flex items-center gap-2 shrink-0 ${
            open
              ? 'bg-white/[0.06] border-white/20 text-white hover:bg-white/[0.1]'
              : 'bg-cyan-500/10 border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/20'
          }`}
        >
          <Languages size={14} />
          <span>{open ? 'Sulge tõlge' : 'Ava tõlge'}</span>
        </button>
      </div>

      {successMsg && (
        <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 size={14} className="shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle size={14} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {open && (
        <div className="pt-3 border-t border-white/[0.08] space-y-3">
          <p className="text-xs text-white/65 leading-relaxed">{helperText}</p>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-white/80 block">
              Vali sihtkeel:
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {TRANSLATE_LANGUAGES.map((lang) => {
                const active = !customLang.trim() && selectedLang === lang
                return (
                  <button
                    key={lang}
                    type="button"
                    disabled={translating}
                    onClick={() => {
                      setSelectedLang(lang)
                      setCustomLang('')
                      setErrorMsg('')
                    }}
                    className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-semibold transition ${
                      active
                        ? 'bg-cyan-400/20 border-cyan-400 text-cyan-200'
                        : 'bg-[#070d18] border-white/[0.08] text-white/70 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {lang}
                  </button>
                )
              })}
              <input
                type="text"
                disabled={translating}
                value={customLang}
                onChange={(e) => {
                  setCustomLang(e.target.value)
                  setErrorMsg('')
                }}
                placeholder="Muu keel…"
                className="min-h-[40px] px-3 rounded-xl border border-white/[0.1] bg-[#070d18] text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={translating || disabled || !effectiveLang}
              onClick={handleTranslate}
              className="min-h-[44px] flex-1 min-w-[200px] px-4 rounded-xl bg-[#dfba58] text-[#070d18] font-bold text-xs flex items-center justify-center gap-2 hover:brightness-105 disabled:opacity-50 transition"
            >
              {translating ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Tõlgin ({effectiveLang})…</span>
                </>
              ) : (
                <>
                  <Languages size={15} />
                  <span>
                    Tõlgi {effectiveLang} keelde{itemCountLabel ? ` (${itemCountLabel})` : ''}
                  </span>
                </>
              )}
            </button>

            {hasTranslations && !confirmClear && (
              <button
                type="button"
                disabled={translating}
                onClick={() => setConfirmClear(true)}
                className="min-h-[44px] px-3.5 rounded-xl border border-white/[0.12] text-xs font-semibold text-white/70 hover:text-rose-300 hover:border-rose-400/40 flex items-center gap-1.5 transition"
              >
                <Trash2 size={14} />
                <span>Eemalda tõlked</span>
              </button>
            )}

            {hasTranslations && confirmClear && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleClearConfirmed}
                  className="min-h-[44px] px-3.5 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-200 text-xs font-bold hover:bg-rose-500/30 transition"
                >
                  Kinnita eemaldamine
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[44px] px-3 rounded-xl border border-white/[0.12] text-xs text-white/60 hover:text-white transition"
                >
                  Tühista
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
