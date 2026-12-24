import { useEffect, useState } from 'react'
import { Download, Share, PlusSquare, X } from 'lucide-react'
import { usePWAInstall } from '@/hooks/usePWAInstall'

type Props = {
  className?: string
  compact?: boolean
}

export function PWAInstallButton({ className = '', compact = false }: Props) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall()
  const [showIOSGuide, setShowIOSGuide] = useState(false)

  useEffect(() => {
    if (!showIOSGuide) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showIOSGuide])

  if (isInstalled) return null

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 hover:bg-gold/20 text-gold text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[34px] px-2.5 py-1' : 'min-h-[40px] px-3.5 py-2'
        } ${className}`}
      >
        <Download size={14} />
        <span>Paigalda äpp</span>
      </button>
    )
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface hover:border-gold/45 text-cream/90 hover:text-gold text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'min-h-[34px] px-2.5 py-1' : 'min-h-[40px] px-3.5 py-2'
          } ${className}`}
        >
          <Download size={14} />
          <span>Lisa avaekraanile</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
            onClick={() => setShowIOSGuide(false)}
            role="presentation"
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-surface border border-gold/30 p-6 shadow-2xl space-y-4 relative"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="Lisa iPhone või iPad avaekraanile"
            >
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Sulge"
                className="absolute top-3.5 right-3.5 text-stone hover:text-cream min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-elevated transition"
              >
                <X size={18} />
              </button>
              <h3 className="font-display text-lg font-bold text-cream pr-8">
                Lisa telefoni avaekraanile
              </h3>
              <ol className="space-y-3 text-sm text-stone leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <Share size={16} className="text-gold shrink-0 mt-0.5" />
                  <span>
                    Vajuta Safari alumises või ülemises ribas nuppu <strong className="text-cream">Jaga</strong> (Share).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <PlusSquare size={16} className="text-gold shrink-0 mt-0.5" />
                  <span>
                    Keri alla ja vali <strong className="text-cream">Lisa avaekraanile</strong> (Add to Home Screen).
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="btn-gold w-full min-h-[42px] text-sm font-semibold"
              >
                Selge
              </button>
            </div>
          </div>
        )}
      </>
    )
  }

  return null
}
