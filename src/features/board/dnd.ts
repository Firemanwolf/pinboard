import {
  KeyboardCode,
  pointerWithin,
  rectIntersection,
  type Announcements,
  type CollisionDetection,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core'
import { STATUS_TITLES, isStatus } from '../../lib/constants'
import type { Task } from '../../lib/types'

/** Pointer position decides the column; keyboard drags fall back to overlap. */
export const columnCollision: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  return hits.length > 0 ? hits : rectIntersection(args)
}

/**
 * Keyboard dragging jumps a whole column per arrow press instead of nudging
 * by pixels: ←/↑ previous column, →/↓ next column.
 */
export const columnKeyboardCoordinates: KeyboardCoordinateGetter = (event, { context }) => {
  const forward = event.code === KeyboardCode.Right || event.code === KeyboardCode.Down
  const backward = event.code === KeyboardCode.Left || event.code === KeyboardCode.Up
  if (!forward && !backward) return undefined
  event.preventDefault()

  const { collisionRect, droppableRects, droppableContainers } = context
  if (!collisionRect) return undefined

  const columns = droppableContainers
    .getEnabled()
    .map((container) => ({ id: container.id, rect: droppableRects.get(container.id) }))
    .filter((c): c is { id: typeof c.id; rect: NonNullable<typeof c.rect> } => Boolean(c.rect))
    .sort((a, b) => a.rect.left - b.rect.left)
  if (columns.length === 0) return undefined

  const centerX = collisionRect.left + collisionRect.width / 2
  let current = columns.findIndex((c) => centerX >= c.rect.left && centerX <= c.rect.right)
  if (current === -1) {
    current = columns.reduce(
      (best, c, i) =>
        Math.abs(c.rect.left + c.rect.width / 2 - centerX) <
        Math.abs(columns[best].rect.left + columns[best].rect.width / 2 - centerX)
          ? i
          : best,
      0,
    )
  }
  const target = columns[Math.min(columns.length - 1, Math.max(0, current + (forward ? 1 : -1)))]

  return {
    x: target.rect.left + (target.rect.width - collisionRect.width) / 2,
    y: target.rect.top + 52,
  }
}

const titleOf = (task: Task | undefined) => (task ? `“${task.title}”` : 'Task')
const columnName = (id: unknown) => (isStatus(id) ? STATUS_TITLES[id] : 'no column')

export function buildAnnouncements(getTask: (id: string) => Task | undefined): Announcements {
  return {
    onDragStart({ active }) {
      const task = getTask(String(active.id))
      return `Picked up ${titleOf(task)} from ${task ? STATUS_TITLES[task.status] : 'its column'}. Use the arrow keys to choose a column, Space to drop, or Escape to cancel.`
    },
    onDragOver({ active, over }) {
      return over
        ? `${titleOf(getTask(String(active.id)))} is over ${columnName(over.id)}.`
        : `${titleOf(getTask(String(active.id)))} is not over a column.`
    },
    onDragEnd({ active, over }) {
      const task = getTask(String(active.id))
      if (!over) return `${titleOf(task)} was dropped outside the board and did not move.`
      if (task && over.id === task.status) return `${titleOf(task)} stayed in ${columnName(over.id)}.`
      return `${titleOf(task)} moved to ${columnName(over.id)}.`
    },
    onDragCancel({ active }) {
      const task = getTask(String(active.id))
      return `Move cancelled. ${titleOf(task)} stays in ${task ? STATUS_TITLES[task.status] : 'its column'}.`
    },
  }
}

export const screenReaderInstructions = {
  draggable:
    'To move this task, press Space or Enter to pick it up. Use the arrow keys to choose a column, then press Space or Enter to drop it, or Escape to cancel.',
}
