import type { Priority, Status } from './types'

export interface ColumnDef {
  status: Status
  title: string
}

/** Board order and the exact mapping between column names and stored codes. */
export const COLUMNS: readonly ColumnDef[] = [
  { status: 'todo', title: 'To Do' },
  { status: 'in_progress', title: 'In Progress' },
  { status: 'in_review', title: 'In Review' },
  { status: 'done', title: 'Done' },
]

export const STATUS_TITLES: Record<Status, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  in_review: 'In Review',
  done: 'Done',
}

export const STATUSES = COLUMNS.map((c) => c.status)

export function isStatus(value: unknown): value is Status {
  return typeof value === 'string' && (STATUSES as string[]).includes(value)
}

export const PRIORITIES: readonly Priority[] = ['high', 'normal', 'low']

export const PRIORITY_TITLES: Record<Priority, string> = {
  high: 'High',
  normal: 'Normal',
  low: 'Low',
}

/**
 * Swatches for labels and team avatars. Each is dark enough to carry white
 * initials (≥ 4.5:1) and is tinted for label chips.
 */
export const SWATCHES = [
  { name: 'Violet', color: '#5B3CC4' },
  { name: 'Blue', color: '#1F6FB2' },
  { name: 'Teal', color: '#13796B' },
  { name: 'Green', color: '#3F7A22' },
  { name: 'Amber', color: '#946200' },
  { name: 'Orange', color: '#B8541A' },
  { name: 'Red', color: '#B42D25' },
  { name: 'Pink', color: '#AD3672' },
  { name: 'Slate', color: '#4F5566' },
] as const

/** First swatch not used yet, so new labels and teammates look distinct. */
export function nextSwatch(used: string[]): string {
  const lower = used.map((c) => c.toLowerCase())
  return (SWATCHES.find((s) => !lower.includes(s.color.toLowerCase())) ?? SWATCHES[used.length % SWATCHES.length]).color
}

export const LIMITS = {
  title: 200,
  description: 5000,
  comment: 4000,
  memberName: 60,
  labelName: 40,
} as const
