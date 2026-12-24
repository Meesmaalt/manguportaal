import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'

export type ToastKind = 'success' | 'info' | 'warning' | 'error'

export type ConfirmOptions = {
  title?: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
}

type ToastItem = {
  id: number
  message: string
  kind: ToastKind
}

type PendingConfirm = ConfirmOptions & {
  resolve: (value: boolean) => void
}

type FeedbackContextValue = {
  toast: (message: string, kind?: ToastKind) => void
  confirm: (options: ConfirmOptions | string) => Promise<boolean>
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null)

let globalToastImpl: ((message: string, kind?: ToastKind) => void) | null = null
let globalConfirmImpl: ((options: ConfirmOptions | string) => Promise<boolean>) | null = null

export function appToast(message: string, kind: ToastKind = 'info') {
  if (globalToastImpl) {
    globalToastImpl(message, kind)
  }
}

export function appConfirm(options: ConfirmOptions | string): Promise<boolean> {
  if (globalConfirmImpl) {
    return globalConfirmImpl(options)
  }
  return Promise.resolve(false)
}

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext)
  if (!ctx) {
    return {
      toast: appToast,
      confirm: appConfirm,
    }
  }
  return ctx
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [confirmQueue, setConfirmQueue] = useState<PendingConfirm[]>([])
  const nextId = useRef(1)
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null)

  const activeConfirm = confirmQueue[0] || null

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback((message: string, kind: ToastKind = 'info') => {
    const id = nextId.current++
    setToasts((prev) => [...prev.slice(-3), { id, message, kind }])
    if (kind !== 'error') {
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id))
      }, 3600)
    }
  }, [])

  const confirm = useCallback((options: ConfirmOptions | string) => {
    const opts: ConfirmOptions =
      typeof options === 'string' ? { message: options } : options
    return new Promise<boolean>((resolve) => {
      setConfirmQueue((prev) => [...prev, { ...opts, resolve }])
    })
  }, [])

  const resolveActive = useCallback((accepted: boolean) => {
    setConfirmQueue((prev) => {
      if (!prev.length) return prev
      const [first, ...rest] = prev
      first.resolve(accepted)
      return rest
    })
  }, [])

  useEffect(() => {
    globalToastImpl = toast
    globalConfirmImpl = confirm
    return () => {
      if (globalToastImpl === toast) globalToastImpl = null
      if (globalConfirmImpl === confirm) globalConfirmImpl = null
    }
  }, [toast, confirm])

  useEffect(() => {
    if (!activeConfirm) return
    const timer = window.setTimeout(() => confirmBtnRef.current?.focus(), 20)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        resolveActive(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [activeConfirm, resolveActive])

  return (
    <FeedbackContext.Provider value={{ toast, confirm }}>
      {children}

      {/* Global toast stack */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 z-[120] flex flex-col gap-2 sm:w-full sm:max-w-sm pointer-events-none"
          aria-live="polite"
        >
          {toasts.map((item) => {
            const meta =
              item.kind === 'success'
                ? {
                    border: 'border-emerald-500/35',
                    icon: <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />,
                  }
                : item.kind === 'warning'
                  ? {
                      border: 'border-gold/45',
                      icon: <AlertTriangle size={16} className="text-gold shrink-0 mt-0.5" />,
                    }
                  : item.kind === 'error'
                    ? {
                        border: 'border-rose-500/45',
                        icon: <XCircle size={16} className="text-rose-400 shrink-0 mt-0.5" />,
                      }
                    : {
                        border: 'border-hairline',
                        icon: <Info size={16} className="text-gold shrink-0 mt-0.5" />,
                      }
            return (
              <div
                key={item.id}
                role={item.kind === 'error' ? 'alert' : 'status'}
                className={`pointer-events-auto flex items-start gap-2.5 rounded-xl bg-surface/95 backdrop-blur-md border ${meta.border} px-4 py-3 text-sm text-cream shadow-2xl`}
              >
                {meta.icon}
                <p className="flex-1 leading-snug break-words">{item.message}</p>
                <button
                  type="button"
                  onClick={() => dismissToast(item.id)}
                  className="text-stone hover:text-cream p-0.5 rounded transition-colors shrink-0"
                  aria-label="Sulge teavitus"
                >
                  <X size={14} />
                </button>
              </div>
            )
          })}
        </div>
      )}

      {/* Global confirm dialog */}
      {activeConfirm && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-[#0b0a09]/80 backdrop-blur-sm"
          onClick={() => resolveActive(false)}
          role="presentation"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="app-confirm-title"
            aria-describedby="app-confirm-message"
            className="w-full max-w-md rounded-2xl bg-surface border border-cream/15 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {activeConfirm.danger ? (
                  <AlertTriangle size={18} className="text-rose-400 shrink-0" />
                ) : (
                  <Info size={18} className="text-gold shrink-0" />
                )}
                <h2
                  id="app-confirm-title"
                  className="font-display text-xl font-semibold text-cream leading-snug"
                >
                  {activeConfirm.title || 'Kinnita tegevus'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => resolveActive(false)}
                className="text-stone hover:text-cream p-1 rounded-lg hover:bg-cream/5 transition-colors"
                aria-label="Sulge"
              >
                <X size={16} />
              </button>
            </div>

            <p id="app-confirm-message" className="text-sm text-stone leading-relaxed">
              {activeConfirm.message}
            </p>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => resolveActive(false)}
                className="btn-outline text-sm !min-h-[42px]"
              >
                {activeConfirm.cancelLabel || 'Tühista'}
              </button>
              <button
                ref={confirmBtnRef}
                type="button"
                onClick={() => resolveActive(true)}
                className={
                  activeConfirm.danger
                    ? 'min-h-[42px] px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-cream font-semibold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#1a1816] whitespace-nowrap'
                    : 'btn-gold text-sm !min-h-[42px]'
                }
              >
                {activeConfirm.confirmLabel || 'Kinnita'}
              </button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  )
}
