import { useEffect } from 'react'
import { useI18n } from '@/i18n/I18nContext'
import { getGuide } from '@/i18n/guides'
import { X, Monitor, BookOpen } from 'lucide-react'

type Props = {
  gameType: string
  open: boolean
  onClose: () => void
  publicShown?: boolean
  onTogglePublic?: () => void
}

export default function GameHelpModal({
  gameType,
  open,
  onClose,
  publicShown,
  onTogglePublic,
}: Props) {
  const { t, lang } = useI18n()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  const text = getGuide(lang, gameType)

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="w-full max-w-2xl md:max-w-3xl max-h-[90vh] overflow-y-auto p-6 md:p-9 rounded-2xl bg-surface border border-gold/30 relative shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('helpTitle')}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t('helpClose')}
          className="absolute top-4 right-4 min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl text-stone hover:text-cream hover:bg-elevated transition"
        >
          <X size={22} />
        </button>
        <div className="flex items-center gap-3 mb-6 pr-12">
          <span className="w-10 h-10 rounded-xl bg-gold/15 border border-gold/30 flex items-center justify-center text-gold shrink-0">
            <BookOpen size={20} />
          </span>
          <h2 className="font-display text-2xl md:text-3xl text-cream tracking-tight">
            {t('helpTitle')}
          </h2>
        </div>
        <div className="text-base md:text-lg text-cream/90 leading-relaxed whitespace-pre-wrap font-sans">
          {text}
        </div>
        <div className="flex flex-wrap gap-3 mt-8 pt-6 border-t border-hairline">
          {onTogglePublic && (
            <button
              type="button"
              className="btn-outline text-sm flex items-center gap-2 min-h-[44px] px-4"
              onClick={onTogglePublic}
            >
              <Monitor size={18} />
              {publicShown ? t('helpHidePublic') : t('helpShowPublic')}
            </button>
          )}
          <button
            type="button"
            className="btn-gold text-sm min-h-[44px] px-6 font-semibold"
            onClick={onClose}
          >
            {t('helpClose')}
          </button>
        </div>
      </div>
    </div>
  )
}

export function PublicGuideOverlay({ gameType, onClose }: { gameType: string; onClose?: () => void }) {
  const { t, lang } = useI18n()
  const guideText = getGuide(lang, gameType)

  useEffect(() => {
    if (!onClose) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 sm:p-8 md:p-14 bg-bg-deep/90 backdrop-blur-md"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="max-w-4xl w-full max-h-[88vh] overflow-y-auto p-6 sm:p-10 md:p-12 rounded-2xl border border-gold/40 bg-surface shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('helpTitle')}
      >
        <div className="flex items-center justify-between gap-4 border-b border-hairline pb-5 mb-6">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-gold/15 border border-gold/30 flex items-center justify-center text-gold shrink-0">
              <BookOpen size={20} />
            </div>
            <div>
              <div className="text-gold text-xs sm:text-sm uppercase tracking-[0.2em] font-semibold">
                {t('helpTitle')}
              </div>
              <div className="text-stone text-xs mt-0.5">
                Saatejuht tutvustab reegleid ekraanil
              </div>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-3 rounded-xl text-stone hover:text-cream border border-hairline hover:bg-elevated text-xs flex items-center gap-1.5 transition"
            >
              <X size={14} /> Sulge
            </button>
          )}
        </div>

        <div className="text-base sm:text-lg md:text-xl text-cream/95 leading-relaxed whitespace-pre-wrap font-sans">
          {guideText}
        </div>
      </div>
    </div>
  )
}
