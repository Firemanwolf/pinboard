import { ArrowDown, ArrowUp, Check, Minus, Plus, Trash2, UserPlus, X } from 'lucide-react'
import { useId, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { Avatar } from '../../components/Avatar'
import { LabelChip } from '../../components/LabelChip'
import { Popover } from '../../components/Popover'
import { describeError } from '../../data/api'
import { COLUMNS, LIMITS, PRIORITIES, PRIORITY_TITLES, SWATCHES, nextSwatch } from '../../lib/constants'
import { addDays, dueLabel, formatLongDate, getDueState } from '../../lib/dates'
import type { Label, Member, NamedColor, Priority, Status } from '../../lib/types'
import './fields.css'

/* ------------------------------------------------------------------ */
/* Segmented radio groups                                              */
/* ------------------------------------------------------------------ */

export function StatusSegmented({ value, onChange }: { value: Status; onChange: (s: Status) => void }) {
  const name = useId()
  return (
    <fieldset className="segmented segmented--status">
      <legend className="field__label">Column</legend>
      <div className="segmented__track">
        {COLUMNS.map((c) => (
          <label key={c.status} className="segmented__option" style={{ '--accent': `var(--accent-${c.status})` } as CSSProperties}>
            <input
              type="radio"
              name={name}
              value={c.status}
              checked={value === c.status}
              onChange={() => onChange(c.status)}
            />
            <span className="segmented__dot" aria-hidden="true" />
            {c.title}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const PRIORITY_ICONS: Record<Priority, typeof ArrowUp> = { high: ArrowUp, normal: Minus, low: ArrowDown }

export function PrioritySegmented({
  value,
  onChange,
  legend = 'Priority',
  hideLegend = false,
}: {
  value: Priority
  onChange: (p: Priority) => void
  legend?: string
  hideLegend?: boolean
}) {
  const name = useId()
  return (
    <fieldset className="segmented segmented--priority">
      <legend className={hideLegend ? 'sr-only' : 'field__label'}>{legend}</legend>
      <div className="segmented__track">
        {[...PRIORITIES].reverse().map((p) => {
          const Icon = PRIORITY_ICONS[p]
          return (
            <label key={p} className={`segmented__option segmented__option--${p}`}>
              <input type="radio" name={name} value={p} checked={value === p} onChange={() => onChange(p)} />
              <Icon size={14} strokeWidth={2.4} aria-hidden="true" />
              {PRIORITY_TITLES[p]}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

/* ------------------------------------------------------------------ */
/* Due date                                                            */
/* ------------------------------------------------------------------ */

export function DueDateField({
  value,
  onChange,
  today,
  status,
  id,
}: {
  value: string | null
  onChange: (value: string | null) => void
  today: string
  status: Status
  id?: string
}) {
  const state = value ? getDueState(value, status, today) : 'none'
  return (
    <div className="due-field">
      <div className="due-field__row">
        <input
          id={id}
          type="date"
          className="input due-field__input"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value || null)}
        />
        {value ? (
          <button type="button" className="icon-btn" onClick={() => onChange(null)} aria-label="Clear due date">
            <X size={16} />
          </button>
        ) : null}
      </div>
      <div className="due-field__quick">
        <button type="button" className="quick-chip" onClick={() => onChange(today)}>
          Today
        </button>
        <button type="button" className="quick-chip" onClick={() => onChange(addDays(today, 1))}>
          Tomorrow
        </button>
        <button type="button" className="quick-chip" onClick={() => onChange(addDays(today, 7))}>
          In a week
        </button>
        {value && state !== 'none' && state !== 'later' && state !== 'complete' && (
          <span className={`due-badge due-badge--${state}`} title={formatLongDate(value)}>
            {dueLabel(state, value, today)}
          </span>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Color swatches                                                      */
/* ------------------------------------------------------------------ */

export function SwatchPicker({
  value,
  onChange,
  legend,
}: {
  value: string
  onChange: (color: string) => void
  legend: string
}) {
  const name = useId()
  return (
    <fieldset className="swatches">
      <legend className="sr-only">{legend}</legend>
      {SWATCHES.map((s) => (
        <label key={s.color} className="swatch" style={{ '--swatch': s.color } as CSSProperties} title={s.name}>
          <input
            type="radio"
            name={name}
            value={s.color}
            checked={value.toLowerCase() === s.color.toLowerCase()}
            onChange={() => onChange(s.color)}
            aria-label={s.name}
          />
          <Check size={12} strokeWidth={3} aria-hidden="true" />
        </label>
      ))}
    </fieldset>
  )
}

/* ------------------------------------------------------------------ */
/* Assignees                                                           */
/* ------------------------------------------------------------------ */

export function AssigneeField({
  value,
  onChange,
  members,
  onCreateMember,
}: {
  value: string[]
  onChange: (ids: string[]) => void
  members: Member[]
  onCreateMember: (input: NamedColor) => Promise<Member>
}) {
  const selected = members.filter((m) => value.includes(m.id))
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])

  return (
    <div className="picker-field">
      {selected.map((m) => (
        <span key={m.id} className="person-chip">
          <Avatar member={m} size="sm" decorative />
          <span className="person-chip__name">{m.name}</span>
          <button type="button" className="person-chip__remove" onClick={() => toggle(m.id)} aria-label={`Unassign ${m.name}`}>
            <X size={12} strokeWidth={2.4} />
          </button>
        </span>
      ))}
      <Popover
        label="Assign team members"
        trigger={(p) => (
          <button type="button" className="add-chip" {...p}>
            <UserPlus size={14} aria-hidden="true" />
            {selected.length ? 'Edit' : 'Assign'}
          </button>
        )}
        className="picker-popover"
      >
        <div className="popover__heading">Assign to</div>
        {members.length === 0 && <p className="popover__empty">No team members yet. Add the first one below.</p>}
        {members.map((m) => {
          const checked = value.includes(m.id)
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={checked}
              className="menu-item"
              onClick={() => toggle(m.id)}
            >
              <span className="menu-item__check" aria-hidden="true">
                {checked && <Check size={12} strokeWidth={3} />}
              </span>
              <Avatar member={m} size="sm" decorative />
              <span className="menu-item__label">{m.name}</span>
            </button>
          )
        })}
        <div className="popover__section">
          <InlineCreate
            placeholder="Add a team member…"
            label="New team member name"
            maxLength={LIMITS.memberName}
            onCreate={async (name) => {
              const member = await onCreateMember({ name, color: nextSwatch(members.map((m) => m.color)) })
              onChange([...value, member.id])
            }}
          />
        </div>
      </Popover>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Labels                                                              */
/* ------------------------------------------------------------------ */

export function LabelField({
  value,
  onChange,
  labels,
  onCreateLabel,
  onDeleteLabel,
}: {
  value: string[]
  onChange: (ids: string[]) => void
  labels: Label[]
  onCreateLabel: (input: NamedColor) => Promise<Label>
  onDeleteLabel: (labelId: string) => Promise<void>
}) {
  const selected = labels.filter((l) => value.includes(l.id))
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])

  return (
    <div className="picker-field">
      {selected.map((l) => (
        <LabelChip key={l.id} label={l} size="md" onRemove={() => toggle(l.id)} />
      ))}
      <Popover
        label="Labels"
        trigger={(p) => (
          <button type="button" className="add-chip" {...p}>
            <Plus size={14} aria-hidden="true" />
            {selected.length ? 'Edit' : 'Add label'}
          </button>
        )}
        className="picker-popover"
      >
        <LabelPickerPanel
            labels={labels}
            value={value}
            toggle={toggle}
            onCreate={async (input) => {
              const label = await onCreateLabel(input)
              onChange([...value, label.id])
            }}
            onDelete={async (id) => {
              await onDeleteLabel(id)
              onChange(value.filter((v) => v !== id))
            }}
          />
      </Popover>
    </div>
  )
}

function LabelPickerPanel({
  labels,
  value,
  toggle,
  onCreate,
  onDelete,
}: {
  labels: Label[]
  value: string[]
  toggle: (id: string) => void
  onCreate: (input: NamedColor) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const [manageMode, setManaging] = useState(false)
  // With nothing left to manage, fall back to the picker so a new label can be created.
  const managing = manageMode && labels.length > 0
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pickedColor, setColor] = useState<string | null>(null)
  const color = pickedColor ?? nextSwatch(labels.map((l) => l.color))

  return (
    <>
      <div className="popover__heading picker-heading">
        <span>Labels</span>
        {labels.length > 0 && (
          <button
            type="button"
            className="btn btn--link picker-heading__action"
            onClick={() => {
              setManaging((m) => !m)
              setConfirmId(null)
            }}
          >
            {managing ? 'Done' : 'Manage'}
          </button>
        )}
      </div>
      {labels.length === 0 && <p className="popover__empty">Create labels like “Bug”, “Feature” or “Design”.</p>}
      {labels.map((l) => {
        const checked = value.includes(l.id)
        if (managing) {
          const confirming = confirmId === l.id
          return (
            <div key={l.id} className="menu-item menu-item--static">
              <LabelChip label={l} />
              <span className="menu-item__label" />
              {confirming ? (
                <>
                  <button type="button" className="btn btn--sm btn--ghost" onClick={() => setConfirmId(null)}>
                    Keep
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm btn--danger"
                    disabled={busyId === l.id}
                    onClick={async () => {
                      setBusyId(l.id)
                      setError(null)
                      try {
                        await onDelete(l.id)
                        setConfirmId(null)
                        if (labels.length <= 1) setManaging(false)
                      } catch (e) {
                        setError(describeError(e, 'Couldn’t delete the label.'))
                      } finally {
                        setBusyId(null)
                      }
                    }}
                  >
                    {busyId === l.id ? <span className="spinner" /> : 'Delete'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="icon-btn icon-btn--sm"
                  onClick={() => setConfirmId(l.id)}
                  aria-label={`Delete label ${l.name} from the board`}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          )
        }
        return (
          <button
            key={l.id}
            type="button"
            aria-pressed={checked}
            className="menu-item"
            onClick={() => toggle(l.id)}
          >
            <span className="menu-item__check" aria-hidden="true">
              {checked && <Check size={12} strokeWidth={3} />}
            </span>
            <LabelChip label={l} />
          </button>
        )
      })}
      {managing && confirmId && (
        <p className="picker-note">Deleting removes this label from every task.</p>
      )}
      {error && (
        <p className="field__error picker-note" role="alert">
          {error}
        </p>
      )}
      {!managing && (
        <div className="popover__section">
          <InlineCreate
            placeholder="Create a label…"
            label="New label name"
            maxLength={LIMITS.labelName}
            onCreate={async (name) => {
              await onCreate({ name, color })
              setColor(null)
            }}
          >
            <SwatchPicker value={color} onChange={setColor} legend="New label color" />
          </InlineCreate>
        </div>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Inline "type a name, press Enter" creator                           */
/* ------------------------------------------------------------------ */

function InlineCreate({
  placeholder,
  label,
  maxLength,
  onCreate,
  children,
}: {
  placeholder: string
  label: string
  maxLength: number
  onCreate: (name: string) => Promise<void>
  children?: ReactNode
}) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    event.stopPropagation()
    const trimmed = name.trim()
    if (!trimmed || busy) return
    setBusy(true)
    setError(null)
    try {
      await onCreate(trimmed)
      setName('')
    } catch (e) {
      setError(describeError(e, 'Couldn’t save that. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    // A real <form> can't nest inside the task form, so handle Enter manually.
    <div className="inline-create">
      <div className="inline-create__row">
        <input
          className="input input--compact"
          value={name}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void submit(e)
          }}
        />
        <button
          type="button"
          className="btn btn--sm btn--primary"
          disabled={!name.trim() || busy}
          onClick={(e) => void submit(e)}
        >
          {busy ? <span className="spinner" /> : 'Add'}
        </button>
      </div>
      {children}
      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
