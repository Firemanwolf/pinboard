import { useDroppable } from '@dnd-kit/core'
import { Plus, SearchX } from 'lucide-react'
import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { PinnedNoteIllustration } from '../../components/Artwork'
import type { ColumnDef } from '../../lib/constants'
import type { Task } from '../../lib/types'
import './Column.css'

interface ColumnProps {
  column: ColumnDef
  tasks: Task[]
  /** Unfiltered number of tasks in this column. */
  total: number
  filtering: boolean
  /** The guest has no tasks at all yet. */
  boardEmpty: boolean
  /** Where the dragged card will land, when it is over this column. */
  landing: { index: number; height: number } | null
  renderCard: (task: Task) => ReactNode
  onAdd: () => void
}

export function Column({ column, tasks, total, filtering, boardEmpty, landing, renderCard, onAdd }: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: column.status, data: { status: column.status } })
  const headingId = `column-${column.status}`
  const countLabel = filtering ? `${tasks.length} of ${total} tasks shown` : `${total} ${total === 1 ? 'task' : 'tasks'}`

  const placeholder = landing && (
    <div className="landing" style={{ height: landing.height }} aria-hidden="true" key="landing" />
  )

  let body: ReactNode
  if (tasks.length > 0) {
    const cards: ReactNode[] = tasks.map((t) => <Fragment key={t.id}>{renderCard(t)}</Fragment>)
    if (landing) cards.splice(landing.index, 0, placeholder)
    body = cards
  } else if (landing) {
    body = placeholder
  } else if (boardEmpty && column.status === 'todo') {
    body = (
      <div className="column-empty column-empty--welcome">
        <PinnedNoteIllustration />
        <p className="column-empty__title">Start with one small thing</p>
        <p className="column-empty__text">Your board is private to you and saves as you go — no sign-up needed.</p>
        <button type="button" className="btn btn--primary" onClick={onAdd}>
          <Plus size={16} aria-hidden="true" />
          Add your first task
        </button>
      </div>
    )
  } else if (filtering && total > 0) {
    body = (
      <div className="column-empty column-empty--quiet">
        <SearchX size={16} aria-hidden="true" />
        No matches
      </div>
    )
  } else {
    body = <div className="column-empty column-empty--quiet">Drop tasks here</div>
  }

  return (
    <section
      ref={setNodeRef}
      className={`column${isOver ? ' column--over' : ''}`}
      style={{ '--tray': `var(--tray-${column.status})`, '--accent': `var(--accent-${column.status})` } as CSSProperties}
      aria-labelledby={headingId}
      data-status={column.status}
    >
      <header className="column__head">
        <span className="column__dot" aria-hidden="true" />
        <h2 className="column__title" id={headingId}>
          {column.title}
        </h2>
        <span className="column__count" title={countLabel}>
          <span aria-hidden="true">{filtering ? tasks.length : total}</span>
          <span className="sr-only">{countLabel}</span>
        </span>
        <button type="button" className="icon-btn icon-btn--sm column__quick-add" onClick={onAdd} aria-label={`Add task to ${column.title}`}>
          <Plus size={16} />
        </button>
      </header>
      <div className="column__body">{body}</div>
      <footer className="column__foot">
        <button type="button" className="column__add" onClick={onAdd}>
          <Plus size={16} aria-hidden="true" />
          Add task
        </button>
      </footer>
    </section>
  )
}
