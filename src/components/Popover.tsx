import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import './Popover.css'

export interface PopoverTriggerProps {
  ref: RefObject<HTMLButtonElement | null>
  popoverTarget: string
  'aria-expanded': boolean
  'aria-haspopup': 'dialog'
  'aria-controls': string
}

interface PopoverProps {
  /** Accessible name of the panel. */
  label: string
  trigger: (props: PopoverTriggerProps) => ReactNode
  children: ReactNode | ((api: { close: () => void; open: boolean }) => ReactNode)
  align?: 'start' | 'end'
  className?: string
  onOpenChange?: (open: boolean) => void
}

/**
 * Anchored panel built on the native Popover API: it renders in the top layer
 * (never clipped by scrolling columns or dialogs), closes on outside click and
 * Escape, and returns focus to its trigger.
 */
export function Popover({ label, trigger, children, align = 'start', className, onOpenChange }: PopoverProps) {
  const id = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const onOpenChangeRef = useRef(onOpenChange)

  useEffect(() => {
    onOpenChangeRef.current = onOpenChange
  })

  const place = useCallback(() => {
    const anchor = triggerRef.current
    const panel = panelRef.current
    if (!anchor || !panel) return
    const rect = anchor.getBoundingClientRect()
    const gap = 6
    const margin = 8
    const width = panel.offsetWidth
    const height = panel.offsetHeight

    let left = align === 'end' ? rect.right - width : rect.left
    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin))

    let top = rect.bottom + gap
    const fitsBelow = top + height <= window.innerHeight - margin
    const fitsAbove = rect.top - gap - height >= margin
    if (!fitsBelow && fitsAbove) top = rect.top - gap - height
    top = Math.max(margin, top)

    panel.style.left = `${Math.round(left)}px`
    panel.style.top = `${Math.round(top)}px`
    panel.style.maxHeight = `${Math.max(160, window.innerHeight - top - margin)}px`
  }, [align])

  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const handleToggle = (event: Event) => {
      const isOpen = (event as ToggleEvent).newState === 'open'
      setOpen(isOpen)
      onOpenChangeRef.current?.(isOpen)
      if (isOpen) {
        place()
        const focusable =
          panel.querySelector<HTMLElement>('[data-autofocus]') ??
          panel.querySelector<HTMLElement>('input, button:not([disabled])')
        focusable?.focus({ preventScroll: true })
      }
    }
    panel.addEventListener('toggle', handleToggle)
    return () => panel.removeEventListener('toggle', handleToggle)
  }, [place])

  useEffect(() => {
    if (!open) return
    const reposition = () => place()
    window.addEventListener('resize', reposition)
    window.addEventListener('scroll', reposition, true)
    const observer = new ResizeObserver(reposition)
    if (panelRef.current) observer.observe(panelRef.current)
    return () => {
      window.removeEventListener('resize', reposition)
      window.removeEventListener('scroll', reposition, true)
      observer.disconnect()
    }
  }, [open, place])

  // Looks elements up by id (not refs) so it can be handed to render-prop children.
  const close = useCallback(() => {
    const panel = document.getElementById(id)
    if (panel?.matches(':popover-open')) panel.hidePopover()
    document.querySelector<HTMLElement>(`[popovertarget="${CSS.escape(id)}"]`)?.focus({ preventScroll: true })
  }, [id])

  return (
    <>
      {trigger({
        ref: triggerRef,
        popoverTarget: id,
        'aria-expanded': open,
        'aria-haspopup': 'dialog',
        'aria-controls': id,
      })}
      <div
        ref={panelRef}
        id={id}
        popover="auto"
        role="dialog"
        aria-label={label}
        className={`popover ${className ?? ''}`}
      >
        {/* Always rendered (the UA hides closed popovers) so it can be measured and focused on open. */}
        {typeof children === 'function' ? children({ close, open }) : children}
      </div>
    </>
  )
}
