import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import './Modal.css'

interface ModalProps {
  /** Called for Escape and backdrop clicks; the parent decides whether to close. */
  onRequestClose: () => void
  labelledBy: string
  variant: 'dialog' | 'drawer'
  children: ReactNode
  /** Element to focus when the modal closes (defaults to whatever was focused before). */
  returnFocusTo?: () => HTMLElement | null
}

/**
 * Mount to open, unmount to close. Uses the native <dialog> for a real focus
 * trap, inert background and top-layer stacking.
 */
export function Modal({ onRequestClose, labelledBy, variant, children, returnFocusTo }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const onRequestCloseRef = useRef(onRequestClose)
  const returnFocusRef = useRef(returnFocusTo)

  useEffect(() => {
    onRequestCloseRef.current = onRequestClose
    returnFocusRef.current = returnFocusTo
  })

  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    dialog.showModal()
    // showModal() focuses the first control; prefer the one marked for it.
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    document.documentElement.classList.add('has-modal')

    const handleCancel = (event: Event) => {
      event.preventDefault()
      onRequestCloseRef.current()
    }
    dialog.addEventListener('cancel', handleCancel)

    return () => {
      dialog.removeEventListener('cancel', handleCancel)
      if (dialog.open) dialog.close()
      if (!document.querySelector('dialog[open]')) {
        document.documentElement.classList.remove('has-modal')
      }
      const target = returnFocusRef.current?.() ?? previouslyFocused
      if (target?.isConnected) {
        requestAnimationFrame(() => target.focus({ preventScroll: false }))
      }
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className={`modal modal--${variant}`}
      aria-labelledby={labelledBy}
      onMouseDown={(event) => {
        // Clicks on the ::backdrop target the dialog element itself.
        if (event.target === event.currentTarget) onRequestClose()
      }}
    >
      <div className="modal__surface">{children}</div>
    </dialog>
  )
}
