import type { Priority, Task } from './types'

export interface BoardFilters {
  query: string
  priorities: Priority[]
  assigneeIds: string[]
  labelIds: string[]
}

export const EMPTY_FILTERS: BoardFilters = {
  query: '',
  priorities: [],
  assigneeIds: [],
  labelIds: [],
}

/**
 * Search is a case-insensitive substring match on the title. Within a
 * category any selected value matches; across categories all must match.
 */
export function matchesFilters(task: Task, filters: BoardFilters): boolean {
  const query = filters.query.trim().toLocaleLowerCase()
  if (query && !task.title.toLocaleLowerCase().includes(query)) return false
  if (filters.priorities.length > 0 && !filters.priorities.includes(task.priority)) return false
  if (
    filters.assigneeIds.length > 0 &&
    !task.assigneeIds.some((id) => filters.assigneeIds.includes(id))
  ) {
    return false
  }
  if (filters.labelIds.length > 0 && !task.labelIds.some((id) => filters.labelIds.includes(id))) {
    return false
  }
  return true
}

export function filterTasks(tasks: Task[], filters: BoardFilters): Task[] {
  return isFiltering(filters) ? tasks.filter((t) => matchesFilters(t, filters)) : tasks
}

/** Number of selected filter values (search not included). */
export function activeFilterCount(filters: BoardFilters): number {
  return filters.priorities.length + filters.assigneeIds.length + filters.labelIds.length
}

export function isFiltering(filters: BoardFilters): boolean {
  return filters.query.trim() !== '' || activeFilterCount(filters) > 0
}

export function toggleValue<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

/** Drop references to members or labels that no longer exist. */
export function pruneFilters(
  filters: BoardFilters,
  memberIds: Set<string>,
  labelIds: Set<string>,
): BoardFilters {
  const assigneeIds = filters.assigneeIds.filter((id) => memberIds.has(id))
  const labels = filters.labelIds.filter((id) => labelIds.has(id))
  if (assigneeIds.length === filters.assigneeIds.length && labels.length === filters.labelIds.length) {
    return filters
  }
  return { ...filters, assigneeIds, labelIds: labels }
}
