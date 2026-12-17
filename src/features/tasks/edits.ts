import type { Task, TaskEdits } from '../../lib/types'

export function editsFromTask(task: Task): TaskEdits {
  return {
    title: task.title,
    description: task.description ?? '',
    priority: task.priority,
    dueDate: task.dueDate,
    assigneeIds: task.assigneeIds,
    labelIds: task.labelIds,
  }
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))

export function sameEdits(a: TaskEdits, b: TaskEdits): boolean {
  return (
    a.title.trim() === b.title.trim() &&
    a.description.trim() === b.description.trim() &&
    a.priority === b.priority &&
    a.dueDate === b.dueDate &&
    sameSet(a.assigneeIds, b.assigneeIds) &&
    sameSet(a.labelIds, b.labelIds)
  )
}
