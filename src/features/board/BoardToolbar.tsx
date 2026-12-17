import { ArrowDown, ArrowUp, Check, Minus, Search, SlidersHorizontal, Trash2, Users, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Avatar, AvatarStack } from '../../components/Avatar'
import { LabelChip } from '../../components/LabelChip'
import { Popover } from '../../components/Popover'
import { describeError } from '../../data/api'
import { LIMITS, PRIORITIES, PRIORITY_TITLES, nextSwatch } from '../../lib/constants'
import { activeFilterCount, isFiltering, toggleValue, type BoardFilters } from '../../lib/filters'
import type { Label, Member, NamedColor, Priority } from '../../lib/types'
import { SwatchPicker } from '../tasks/fields'
import './BoardToolbar.css'

interface BoardToolbarProps {
  filters: BoardFilters
  onFiltersChange: (filters: BoardFilters) => void
  members: Member[]
  labels: Label[]
  /** Visible tasks / all tasks */
  resultCount: number
  disabled: boolean
  onCreateMember: (input: NamedColor) => Promise<Member>
  onDeleteMember: (memberId: string) => Promise<void>
}

const PRIORITY_ICONS: Record<Priority, typeof ArrowUp> = { high: ArrowUp, normal: Minus, low: ArrowDown }

export function BoardToolbar({
  filters,
  onFiltersChange,
  members,
  labels,
  resultCount,
  disabled,
  onCreateMember,
  onDeleteMember,
}: BoardToolbarProps) {
  const searchRef = useRef<HTMLInputElement>(null)
  const count = activeFilterCount(filters)
  const filtering = isFiltering(filters)

  // "/" focuses search, like most productivity tools.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      if (target.closest('input, textarea, select, [contenteditable="true"], dialog')) return
      event.preventDefault()
      searchRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const set = (patch: Partial<BoardFilters>) => onFiltersChange({ ...filters, ...patch })
  const membersById = new Map(members.map((m) => [m.id, m]))
  const labelsById = new Map(labels.map((l) => [l.id, l]))

  return (
    <>
      <div className="board-head">
        <div className="board-head__titles">
          <h1 className="board-head__title">My board</h1>
          <p className="board-head__subtitle">Private guest board · no sign-up needed</p>
        </div>

        <div className="board-head__controls">
          <label className="search">
            <Search size={16} className="search__icon" aria-hidden="true" />
            <span className="sr-only">Search task titles</span>
            <input
              ref={searchRef}
              type="search"
              className="input search__input"
              placeholder="Search titles…"
              value={filters.query}
              disabled={disabled}
              onChange={(e) => set({ query: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && filters.query) {
                  e.preventDefault()
                  set({ query: '' })
                }
              }}
            />
            <kbd className="search__kbd" aria-hidden="true">
              /
            </kbd>
          </label>

          <Popover
            label="Filter tasks"
            align="end"
            className="filter-panel"
            trigger={(p) => (
              <button type="button" className={`btn btn--secondary${count ? ' btn--active' : ''}`} disabled={disabled} {...p}>
                <SlidersHorizontal size={16} aria-hidden="true" />
                Filters
                {count > 0 && <span className="count-badge">{count}</span>}
              </button>
            )}
          >
            <FilterGroup title="Priority">
              {PRIORITIES.map((p) => {
                const Icon = PRIORITY_ICONS[p]
                return (
                  <FilterOption
                    key={p}
                    checked={filters.priorities.includes(p)}
                    onToggle={() => set({ priorities: toggleValue(filters.priorities, p) })}
                  >
                    <Icon size={14} strokeWidth={2.4} className={`filter-priority filter-priority--${p}`} aria-hidden="true" />
                    <span className="menu-item__label">{PRIORITY_TITLES[p]}</span>
                  </FilterOption>
                )
              })}
            </FilterGroup>
            <FilterGroup title="Assignee">
              {members.length === 0 && <p className="popover__empty">Add people in Team to filter by assignee.</p>}
              {members.map((m) => (
                <FilterOption
                  key={m.id}
                  checked={filters.assigneeIds.includes(m.id)}
                  onToggle={() => set({ assigneeIds: toggleValue(filters.assigneeIds, m.id) })}
                >
                  <Avatar member={m} size="sm" decorative />
                  <span className="menu-item__label">{m.name}</span>
                </FilterOption>
              ))}
            </FilterGroup>
            <FilterGroup title="Label">
              {labels.length === 0 && <p className="popover__empty">Labels you create on tasks show up here.</p>}
              {labels.map((l) => (
                <FilterOption
                  key={l.id}
                  checked={filters.labelIds.includes(l.id)}
                  onToggle={() => set({ labelIds: toggleValue(filters.labelIds, l.id) })}
                >
                  <LabelChip label={l} />
                </FilterOption>
              ))}
            </FilterGroup>
            {count > 0 && (
              <div className="popover__section filter-panel__footer">
                <button
                  type="button"
                  className="btn btn--sm btn--ghost"
                  onClick={() => set({ priorities: [], assigneeIds: [], labelIds: [] })}
                >
                  Clear filters
                </button>
              </div>
            )}
          </Popover>

          <Popover
            label="Team"
            align="end"
            className="team-panel"
            trigger={(p) => (
              <button type="button" className="btn btn--secondary team-button" disabled={disabled} {...p}>
                {members.length > 0 ? <AvatarStack members={members} max={3} /> : <Users size={16} aria-hidden="true" />}
                Team
              </button>
            )}
          >
            <TeamPanel members={members} onCreate={onCreateMember} onDelete={onDeleteMember} />
          </Popover>
        </div>
      </div>

      {filtering && (
        <div className="filter-bar" role="region" aria-label="Active filters">
          <span className="filter-bar__count" aria-live="polite">
            {resultCount === 0 ? 'No matches' : `${resultCount} ${resultCount === 1 ? 'match' : 'matches'}`}
          </span>
          {filters.query.trim() && (
            <AppliedChip onRemove={() => set({ query: '' })} label={`Search “${filters.query.trim()}”`}>
              <Search size={12} aria-hidden="true" />“{filters.query.trim()}”
            </AppliedChip>
          )}
          {filters.priorities.map((p) => (
            <AppliedChip key={p} label={`${PRIORITY_TITLES[p]} priority`} onRemove={() => set({ priorities: toggleValue(filters.priorities, p) })}>
              {PRIORITY_TITLES[p]}
            </AppliedChip>
          ))}
          {filters.assigneeIds.map((id) => {
            const m = membersById.get(id)
            return m ? (
              <AppliedChip key={id} label={`Assigned to ${m.name}`} onRemove={() => set({ assigneeIds: toggleValue(filters.assigneeIds, id) })}>
                <Avatar member={m} size="sm" decorative />
                {m.name}
              </AppliedChip>
            ) : null
          })}
          {filters.labelIds.map((id) => {
            const l = labelsById.get(id)
            return l ? (
              <AppliedChip key={id} label={`Label ${l.name}`} onRemove={() => set({ labelIds: toggleValue(filters.labelIds, id) })}>
                <span className="applied-chip__dot" style={{ background: l.color }} aria-hidden="true" />
                {l.name}
              </AppliedChip>
            ) : null
          })}
          <button
            type="button"
            className="btn btn--link"
            onClick={() => onFiltersChange({ query: '', priorities: [], assigneeIds: [], labelIds: [] })}
          >
            Clear all
          </button>
        </div>
      )}
    </>
  )
}

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="popover__section" role="group" aria-label={title}>
      <div className="popover__heading">{title}</div>
      {children}
    </div>
  )
}

function FilterOption({
  checked,
  onToggle,
  children,
}: {
  checked: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <button type="button" className="menu-item" aria-pressed={checked} onClick={onToggle}>
      <span className="menu-item__check" aria-hidden="true">
        {checked && <Check size={12} strokeWidth={3} />}
      </span>
      {children}
    </button>
  )
}

function AppliedChip({ children, label, onRemove }: { children: ReactNode; label: string; onRemove: () => void }) {
  return (
    <span className="applied-chip">
      {children}
      <button type="button" className="applied-chip__remove" onClick={onRemove} aria-label={`Remove filter: ${label}`}>
        <X size={12} strokeWidth={2.6} />
      </button>
    </span>
  )
}

function TeamPanel({
  members,
  onCreate,
  onDelete,
}: {
  members: Member[]
  onCreate: (input: NamedColor) => Promise<Member>
  onDelete: (memberId: string) => Promise<void>
}) {
  const [name, setName] = useState('')
  // null = suggest the next unused color for whatever the team looks like now.
  const [pickedColor, setColor] = useState<string | null>(null)
  const color = pickedColor ?? nextSwatch(members.map((m) => m.color))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)

  async function add(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || busy) return
    setBusy(true)
    setError(null)
    try {
      await onCreate({ name: trimmed, color })
      setName('')
      setColor(null)
    } catch (e) {
      setError(describeError(e, 'Couldn’t add that person.'))
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: string) {
    setRemovingId(id)
    setError(null)
    try {
      await onDelete(id)
      setConfirmId(null)
    } catch (e) {
      setError(describeError(e, 'Couldn’t remove that person.'))
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <div className="team">
      <div className="team__intro">
        <p className="team__title">Team</p>
        <p className="team__text">People you can assign on this board. Profiles are private to you — nobody gets access.</p>
      </div>
      {members.length > 0 ? (
        <ul className="team__list">
          {members.map((m) => (
            <li key={m.id} className="team__row">
              <Avatar member={m} size="md" decorative />
              <span className="team__name">{m.name}</span>
              {confirmId === m.id ? (
                <span className="team__confirm">
                  <button type="button" className="btn btn--sm btn--ghost" onClick={() => setConfirmId(null)}>
                    Keep
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm btn--danger"
                    disabled={removingId === m.id}
                    onClick={() => void remove(m.id)}
                  >
                    {removingId === m.id ? <span className="spinner" /> : 'Remove'}
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className="icon-btn icon-btn--sm"
                  onClick={() => setConfirmId(m.id)}
                  aria-label={`Remove ${m.name} from the team`}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="team__empty">No one here yet. Add your first teammate below.</p>
      )}
      {confirmId && <p className="team__note">They’ll be unassigned from every task.</p>}
      <form className="team__form" onSubmit={add}>
        <label className="sr-only" htmlFor="team-new-name">
          New teammate name
        </label>
        <div className="team__form-row">
          <span className="team__preview" aria-hidden="true">
            <Avatar member={{ name: name || '?', color }} size="md" decorative />
          </span>
          <input
            id="team-new-name"
            className="input input--compact"
            placeholder="Name, e.g. Alex Lee"
            value={name}
            maxLength={LIMITS.memberName}
            onChange={(e) => setName(e.target.value)}
            data-autofocus
          />
          <button type="submit" className="btn btn--sm btn--primary" disabled={!name.trim() || busy}>
            {busy ? <span className="spinner" /> : 'Add'}
          </button>
        </div>
        <SwatchPicker value={color} onChange={setColor} legend="Avatar color" />
        {error && (
          <p className="field__error" role="alert">
            {error}
          </p>
        )}
      </form>
    </div>
  )
}
