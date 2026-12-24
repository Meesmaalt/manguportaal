import { useEffect, useRef, useState } from 'react'
import {
  DISPLAY_FONTS,
  type DisplayFontId,
  type KuldvillakSettings,
  getGameSettings,
  saveGameSettings,
} from '@/lib/gameSettings'
import { X, Tv, Clock, Check, BookOpen, Brain, Sliders } from 'lucide-react'

type Props = {
  open: boolean
  onClose: () => void
  currentSettings?: Partial<KuldvillakSettings> | null
  currentFont?: string
  onSave: (settings: KuldvillakSettings) => void
}

export default function GameSettingsModal({
  open,
  onClose,
  currentSettings,
  currentFont,
  onSave,
}: Props) {
  function buildSettings(): KuldvillakSettings {
    const base = getGameSettings('kuldvillak')
    return {
      ...base,
      ...(currentSettings || {}),
      displayFont:
        (currentFont as DisplayFontId) ||
        currentSettings?.displayFont ||
        base.displayFont ||
        'cinzel',
    }
  }

  const [settings, setSettings] = useState<KuldvillakSettings>(buildSettings)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    setSettings(buildSettings())
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // Intentionally only re-seed when modal transitions open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (!open) return null

  function handleSave() {
    saveGameSettings('kuldvillak', settings)
    onSave(settings)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="w-full max-w-xl p-5 sm:p-6 rounded-2xl border border-hairline bg-surface shadow-2xl relative max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-stone hover:text-cream min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-elevated transition"
          aria-label="Sulge"
        >
          <X size={20} />
        </button>

        <div className="flex items-center gap-3 mb-5 pb-3.5 border-b border-hairline">
          <div className="w-9 h-9 rounded-xl bg-gold/15 border border-gold/30 flex items-center justify-center text-gold shrink-0">
            <Sliders size={18} />
          </div>
          <div>
            <h3 className="font-display text-lg text-cream font-bold">Mängu ja ekraani seaded</h3>
            <p className="text-stone text-xs">Mõjutab mängujuhi vaadet ja sünkroniseeritud telerit (Display)</p>
          </div>
        </div>

        <div className="space-y-5">
          {/* FONT SELECTOR */}
          <div>
            <div className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-gold font-bold mb-2">
              <Tv size={14} />
              <span>Avaliku ekraani font:</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {DISPLAY_FONTS.map((f) => {
                const isSel = settings.displayFont === f.id
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, displayFont: f.id }))}
                    className={`p-2.5 rounded-xl border text-left transition flex flex-col justify-between min-h-[56px] ${
                      isSel
                        ? 'bg-gold/15 border-gold text-cream shadow-md'
                        : 'bg-elevated border-hairline text-cream/75 hover:border-gold/40'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold">{f.name}</span>
                      {isSel && <Check size={12} className="text-gold" />}
                    </div>
                    <div
                      className="text-gold text-xs font-bold truncate mt-1"
                      style={{ fontFamily: f.cssFamily }}
                    >
                      500 PUNKTI
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* TIMER SETTINGS */}
          <div className="p-4 rounded-2xl bg-bg-deep border border-hairline space-y-4">
            <div className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-gold font-semibold">
              <Clock size={14} />
              <span>Küsimuse aja jaotused (Kahefaasiline taimer):</span>
            </div>

            {/* Reading Time */}
            <div>
              <div className="flex justify-between items-center text-xs mb-1.5">
                <span className="text-cream/85 font-semibold flex items-center gap-1.5">
                  <BookOpen size={13} className="text-amber-300" />
                  <span>1. Lugemisaeg (ettelugemine enne mõtlemist):</span>
                </span>
                <span className="font-mono tabular-nums text-sm font-bold text-amber-300 bg-amber-500/15 border border-amber-400/25 px-2 py-0.5 rounded-lg">
                  {settings.readingTimeSec}s
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={15}
                step={1}
                value={settings.readingTimeSec}
                onChange={(e) => setSettings((s) => ({ ...s, readingTimeSec: Number(e.target.value) }))}
                className="w-full accent-amber-400 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-stone tabular-nums">
                <span>0s (Väljas)</span>
                <span>5s (Soovitatav)</span>
                <span>15s</span>
              </div>
            </div>

            {/* Thinking Time */}
            <div>
              <div className="flex justify-between items-center text-xs mb-1.5">
                <span className="text-cream/85 font-semibold flex items-center gap-1.5">
                  <Brain size={13} className="text-gold" />
                  <span>2. Mõtlemisaeg (vastamise aeg):</span>
                </span>
                <span className="font-mono tabular-nums text-sm font-bold text-gold bg-gold/15 border border-gold/30 px-2 py-0.5 rounded-lg">
                  {settings.thinkingTimeSec}s
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={60}
                step={5}
                value={settings.thinkingTimeSec}
                onChange={(e) => setSettings((s) => ({ ...s, thinkingTimeSec: Number(e.target.value) }))}
                className="w-full accent-gold cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-stone tabular-nums">
                <span>10s</span>
                <span>25s (Klassikaline)</span>
                <span>60s</span>
              </div>
            </div>
          </div>

          {/* TOGGLES */}
          <div className="space-y-2">
            <label className="flex items-center gap-3 p-3 rounded-xl bg-elevated border border-hairline cursor-pointer min-h-[46px]">
              <input
                type="checkbox"
                checked={settings.autoTimer}
                onChange={(e) => setSettings((s) => ({ ...s, autoTimer: e.target.checked }))}
                className="rounded accent-gold w-4 h-4 cursor-pointer"
              />
              <span className="text-xs font-semibold text-cream">Käivita taimer automaatselt küsimuse avamisel</span>
            </label>

            <label className="flex items-center gap-3 p-3 rounded-xl bg-elevated border border-hairline cursor-pointer min-h-[46px]">
              <input
                type="checkbox"
                checked={settings.soundEnabled}
                onChange={(e) => setSettings((s) => ({ ...s, soundEnabled: e.target.checked }))}
                className="rounded accent-gold w-4 h-4 cursor-pointer"
              />
              <span className="text-xs font-semibold text-cream">Heliefektid (üleminekud, tiksumine, buzzer)</span>
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 mt-6 pt-4 border-t border-hairline">
          <button
            type="button"
            onClick={onClose}
            className="btn-outline text-xs min-h-[42px] px-4"
          >
            Loobu
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="btn-gold text-xs min-h-[42px] px-5 font-bold"
          >
            Rakenda ja sünkroniseeri
          </button>
        </div>
      </div>
    </div>
  )
}
