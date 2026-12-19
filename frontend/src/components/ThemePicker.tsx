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
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/15 text-slate-300 hover:text-white hover:border-white/30 transition-colors text-xs"
        title="Teema"
        aria-label="Teema"
      >
        <Palette size={13} />
        <span>Teema</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 bottom-full mb-2 z-50 bg-[#0d1626] border border-white/15 rounded-xl p-1.5 min-w-[180px] shadow-xl">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => pick(t.id)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors ${
                  theme === t.id ? 'bg-gold/15 text-gold font-semibold' : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {t.label[L]}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
