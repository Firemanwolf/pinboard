import { useDraggable } from '@dnd-kit/core'
import { AlignLeft, ArrowDown, ArrowRightLeft, ArrowUp, Check, GripVertical } from 'lucide-react'
import {
  memo,
  useEffect,
  useRef,
  type CSSProperties,
  type KeyboardEventHandler,
  type MouseEventHandler,
  type TouchEventHandler,
} from 'react'
import { AvatarStack } from '../../components/Avatar'
import { LabelChip } from '../../components/LabelChip'
import { Popover } from '../../components/Popover'
import { COLUMNS, STATUS_TITLES } from '../../lib/constants'
import type { Label, Member, Status, Task } from '../../lib/types'
import { DueBadge } from './DueBadge'
import './TaskCard.css'

interface SensorListeners {
  onMouseDown?: MouseEventHandler<HTMLElement>
  onTouchStart?: TouchEventHandler<HTMLElement>
  onKeyDown?: KeyboardEventHandler<HTMLElement>
}

interface CardContentProps {
  task: Task
  membersById: Map<string, Member>
  labelsById: Map<string, Label>
  today: string
}

/** The visual body of a card, shared by the board card and the drag preview. */
function CardContent({ task, membersById, labelsById, today }: CardContentProps) {
  const labels = task.labelIds.map((id) => labelsById.get(id)).filter((l): l is Label => Boolean(l))
  const assignees = task.assigneeIds.map((id) => membersById.get(id)).filter((m): m is Member => Boolean(m))
  const shownLabels = labels.slice(0, 2)
  const hiddenLabels = labels.length - shownLabels.length
  const hasMeta = task.dueDate || task.priority !== 'normal' || task.description || assignees.length > 0

  return (
    <>
      {labels.length > 0 && (
        <div className="card__labels">
          {shownLabels.map((l) => (
            <LabelChip key={l.id} label={l} />
          ))}
          {hiddenLabels > 0 && (
            <span className="card__more" title={labels.slice(2).map((l) => l.name).join(', ')}>
              +{hiddenLabels}
              <span className="sr-only"> more labels</span>
            </span>
          )}
        </div>
      )}
      {hasMeta && (
        <div className="card__meta">
          {task.dueDate && <DueBadge dueDate={task.dueDate} status={task.status} today={today} />}
          {task.priority === 'high' && (
            <span className="card__priority card__priority--high">
              <ArrowUp size={13} strokeWidth={2.6} aria-hidden="true" />
              High
            </span>
          )}
          {task.priority === 'low' && (
            <span className="card__priority card__priority--low">
              <ArrowDown size={13} strokeWidth={2.6} aria-hidden="true" />
              Low
            </span>
          )}
          {task.description && (
            <span className="card__desc-icon" title="Has a description">
              <AlignLeft size={14} aria-hidden="true" />
              <span className="sr-only">Has a description</span>
            </span>
          )}
          {assignees.length > 0 && (
            <span className="card__assignees" title={assignees.map((m) => m.name).join(', ')}>
              <AvatarStack members={assignees} max={3} />
              <span className="sr-only">Assigned to {assignees.map((m) => m.name).join(', ')}</span>
            </span>
          )}
        </div>
      )}
    </>
  )
}

interface TaskCardProps extends CardContentProps {
  onOpen: (taskId: string) => void
  onMove: (taskId: string, status: Status) => void
  /** Set briefly after a move or creation to draw the eye. */
  highlighted: boolean
  shouldIgnoreClick: () => boolean
}

export const TaskCard = memo(function TaskCard({
  task,
  membersById,
  labelsById,
  today,
  onOpen,
  onMove,
  highlighted,
  shouldIgnoreClick,
}: TaskCardProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: task.id,
    data: { task },
  })
  const nodeRef = useRef<HTMLElement | null>(null)
  // Pointer sensors listen on the whole card; the keyboard sensor only on the handle,
  // so Enter on the title still opens the task.
  const on = listeners as SensorListeners | undefined

  useEffect(() => {
    if (!highlighted || !nodeRef.current) return
    // Keep the card visible inside its column without jumping between columns.
    const el = nodeRef.current
    const body = el.closest('.column__body')
    if (!body) return
    const r = el.getBoundingClientRect()
    const b = body.getBoundingClientRect()
    if (r.top < b.top || r.bottom > b.bottom) {
      body.scrollTo({ top: body.scrollTop + r.top - b.top - 12, behavior: 'smooth' })
    }
  }, [highlighted])

  const className = ['card', isDragging && 'card--placeholder', highlighted && 'card--highlight']
    .filter(Boolean)
    .join(' ')

  return (
    <article
      ref={(node) => {
        setNodeRef(node)
        nodeRef.current = node
      }}
      className={className}
      style={{ '--accent': `var(--accent-${task.status})` } as CSSProperties}
      onMouseDown={on?.onMouseDown}
      onTouchStart={on?.onTouchStart}
    >
      <h3 className="card__title">
        <button
          type="button"
          className="card__open"
          data-task-open={task.id}
          onClick={() => {
            if (!shouldIgnoreClick()) onOpen(task.id)
          }}
        >
          {task.title}
        </button>
      </h3>
      <CardContent task={task} membersById={membersById} labelsById={labelsById} today={today} />
      <div className="card__tools">
        <MoveMenu task={task} onMove={onMove} />
        <button
          type="button"
          ref={setActivatorNodeRef}
          className="card__tool card__handle"
          {...attributes}
          onKeyDown={on?.onKeyDown}
          aria-label={`Drag “${task.title}”`}
          title="Drag to move (or press Space, then arrow keys)"
        >
          <GripVertical size={15} aria-hidden="true" />
        </button>
      </div>
    </article>
  )
})

/** The floating copy that follows the pointer while dragging. */
export function TaskCardPreview(props: CardContentProps) {
  return (
    <article className="card card--overlay" style={{ '--accent': `var(--accent-${props.task.status})` } as CSSProperties}>
      <h3 className="card__title">
        <span className="card__open">{props.task.title}</span>
      </h3>
      <CardContent {...props} />
      <div className="card__tools card__tools--visible">
        <span className="card__tool card__handle" aria-hidden="true">
          <GripVertical size={15} />
        </span>
      </div>
    </article>
  )
}

/** Status picker on each card: the keyboard- and touch-friendly way to move. */
function MoveMenu({ task, onMove }: { task: Task; onMove: (taskId: string, status: Status) => void }) {
  return (
    <Popover
      label={`Move “${task.title}”`}
      align="end"
      className="move-menu"
      trigger={(p) => (
        <button
          type="button"
          className="card__tool"
          aria-label={`Move “${task.title}” to another column`}
          title="Move to…"
          {...p}
        >
          <ArrowRightLeft size={14} aria-hidden="true" />
        </button>
      )}
    >
      {({ close }) => (
        <>
          <div className="popover__heading">Move to</div>
          {COLUMNS.map((c) => {
            const current = c.status === task.status
            return (
              <button
                key={c.status}
                type="button"
                className="menu-item"
                aria-current={current || undefined}
                disabled={current}
                onClick={() => {
                  close()
                  onMove(task.id, c.status)
                }}
              >
                <span className="status-dot" style={{ '--accent': `var(--accent-${c.status})` } as CSSProperties} aria-hidden="true" />
                <span className="menu-item__label">{STATUS_TITLES[c.status]}</span>
                {current && <Check size={14} className="menu-item__meta" aria-label="Current column" />}
              </button>
            )
          })}
        </>
      )}
    </Popover>
  )
}
