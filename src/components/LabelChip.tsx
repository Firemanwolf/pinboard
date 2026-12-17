import { X } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { Label } from '../lib/types'
import './LabelChip.css'

interface LabelChipProps {
  label: Pick<Label, 'name' | 'color'>
  onRemove?: () => void
  size?: 'sm' | 'md'
}

export function LabelChip({ label, onRemove, size = 'sm' }: LabelChipProps) {
  return (
    <span className={`label-chip label-chip--${size}`} style={{ '--chip': label.color } as CSSProperties}>
      <span className="label-chip__dot" aria-hidden="true" />
      <span className="label-chip__name">{label.name}</span>
      {onRemove && (
        <button
          type="button"
          className="label-chip__remove"
          onClick={onRemove}
          aria-label={`Remove label ${label.name}`}
        >
          <X size={12} strokeWidth={2.4} />
        </button>
      )}
    </span>
  )
}
