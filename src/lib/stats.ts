import { isOverdue } from './dates'
import type { Status, Task } from './types'

export interface BoardSummary {
  total: number
  done: number
  overdue: number
}

/** Board-wide counts. Always computed from every task, never the filtered view. */
export function summarize(tasks: Task[], today: string): BoardSummary {
  let done = 0
  let overdue = 0
  for (const task of tasks) {
    if (task.status === 'done') done += 1
    if (isOverdue(task.dueDate, task.status, today)) overdue += 1
  }
  return { total: tasks.length, done, overdue }
}

/** Deterministic order inside a column: oldest first, then id. */
export function compareTasks(a: Task, b: Task): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

export function groupByStatus(tasks: Task[]): Record<Status, Task[]> {
  const groups: Record<Status, Task[]> = { todo: [], in_progress: [], in_review: [], done: [] }
  for (const task of tasks) groups[task.status].push(task)
  for (const list of Object.values(groups)) list.sort(compareTasks)
  return groups
}

/** Where `task` will land in a column, so the drop preview matches the result. */
export function landingIndex(columnTasks: Task[], task: Task): number {
  const index = columnTasks.findIndex((t) => t.id !== task.id && compareTasks(task, t) < 0)
  const others = columnTasks.filter((t) => t.id !== task.id).length
  return index === -1 ? others : columnTasks.slice(0, index).filter((t) => t.id !== task.id).length
}
