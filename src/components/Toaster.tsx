import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import './Toaster.css'

export interface ToastInput {
  tone?: 'neutral' | 'success' | 'error'
  title: string
  description?: string
  action?: { label: string; onClick: () => void }
  /** ms; errors with an action stay until dismissed */
  duration?: number
}

interface Toast extends ToastInput {
  id: number
}

interface ToastApi {
  show: (toast: ToastInput) => number
  dismiss: (id: number) => void
}

const ToastContext = createContext<ToastApi | null>(null)

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): ToastApi {
  const api = useContext(ToastContext)
  if (!api) throw new Error('useToast must be used inside <Toaster>')
  return api
}

const ICONS = {
  neutral: Info,
  success: CheckCircle2,
  error: AlertTriangle,
}

export function Toaster({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)
  const timers = useRef(new Map<number, number>())

  const dismiss = useCallback((id: number) => {
    window.clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    setToasts((list) => list.filter((t) => t.id !== id))
  }, [])

  const show = useCallback(
    (input: ToastInput) => {
      const id = nextId.current++
      const tone = input.tone ?? 'neutral'
      const sticky = tone === 'error' && input.action
      const duration = input.duration ?? (tone === 'error' ? 9000 : 5000)
      setToasts((list) => [...list.slice(-2), { ...input, tone, id }])
      if (!sticky) timers.current.set(id, window.setTimeout(() => dismiss(id), duration))
      return id
    },
    [dismiss],
  )

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toaster" aria-live="polite" aria-relevant="additions">
        {toasts.map((toast) => {
          const tone = toast.tone ?? 'neutral'
          const Icon = ICONS[tone]
          return (
            <div key={toast.id} className={`toast toast--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
              <Icon className="toast__icon" size={18} aria-hidden="true" />
              <div className="toast__text">
                <p className="toast__title">{toast.title}</p>
                {toast.description && <p className="toast__description">{toast.description}</p>}
              </div>
              {toast.action && (
                <button
                  type="button"
                  className="toast__action"
                  onClick={() => {
                    dismiss(toast.id)
                    toast.action?.onClick()
                  }}
                >
                  {toast.action.label}
                </button>
              )}
              <button
                type="button"
                className="toast__close"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
              >
                <X size={15} />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
