import { useEffect, useState } from 'react'
import { Palette } from 'lucide-react'
import { THEMES, applyTheme, getStoredTheme, type ThemeId } from '@/lib/themes'
import { useI18n } from '@/i18n/I18nContext'

export default function ThemePicker() {
  const { lang } = useI18n()
  const [open, setOpen] = useState(false)
  const [theme, setTheme] = useState<ThemeId>(() => getStoredTheme())

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  function pick(id: ThemeId) {
    setTheme(id)
    setOpen(false)
  }

  const L = lang === 'en' || lang === 'ru' ? lang : 'et'

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg border border-cream/15 text-stone hover:text-cream hover:border-cream/30 transition-colors text-xs"
        title="Teema"
        aria-label="Teema"
      >
        <Palette size={13} />
        <span>Teema</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 bottom-full mb-2 z-50 bg-surface border border-cream/15 rounded-xl p-1.5 min-w-[186px] shadow-2xl">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => pick(t.id)}
                className={`w-full flex items-center gap-2.5 text-left px-3 py-2 rounded-lg text-xs transition-colors ${
                  theme === t.id ? 'bg-gold/15 text-cream font-semibold' : 'text-stone hover:bg-cream/5 hover:text-cream'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-cream/20"
                  style={{ backgroundColor: t.swatch }}
                  aria-hidden="true"
                />
                <span>{t.label[L]}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
