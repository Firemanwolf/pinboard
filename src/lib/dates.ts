import type { Status } from './types'

/**
 * Due dates are calendar dates (`YYYY-MM-DD`) compared against the guest's
 * local calendar day, never converted through UTC, so a task due "Dec 18"
 * is due Dec 18 wherever the guest is.
 */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/** The interface is written in English, so dates are formatted to match it. */
const LOCALE = 'en-US'

/** The local calendar date for `now`, as `YYYY-MM-DD`. */
export function localISODate(now: Date = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = parts(iso)
  return localISODate(new Date(y, m - 1, d + days))
}

function parts(iso: string): [number, number, number] {
  const match = ISO_DATE.exec(iso)
  if (!match) throw new Error(`Not a calendar date: ${iso}`)
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: string, to: string): number {
  const [y1, m1, d1] = parts(from)
  const [y2, m2, d2] = parts(to)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)
}

export type DueState = 'none' | 'overdue' | 'today' | 'soon' | 'later' | 'complete'

/**
 * - unfinished and before today → overdue
 * - today → today
 * - the next two days → soon
 * - completed tasks never count as overdue
 */
export function getDueState(dueDate: string | null, status: Status, today: string): DueState {
  if (!dueDate) return 'none'
  if (status === 'done') return 'complete'
  const diff = daysBetween(today, dueDate)
  if (diff < 0) return 'overdue'
  if (diff === 0) return 'today'
  if (diff <= 2) return 'soon'
  return 'later'
}

export function isOverdue(dueDate: string | null, status: Status, today: string): boolean {
  return getDueState(dueDate, status, today) === 'overdue'
}

/** "Dec 18", or "Dec 18, 2027" outside the current year. */
export function formatShortDate(iso: string, today: string): string {
  const [y, m, d] = parts(iso)
  const sameYear = y === parts(today)[0]
  return new Date(y, m - 1, d).toLocaleDateString(LOCALE, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}

/** "Friday, December 18, 2026" for tooltips and screen readers. */
export function formatLongDate(iso: string): string {
  const [y, m, d] = parts(iso)
  return new Date(y, m - 1, d).toLocaleDateString(LOCALE, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

export function dueLabel(state: DueState, dueDate: string, today: string): string {
  switch (state) {
    case 'overdue':
      return 'Overdue'
    case 'today':
      return 'Today'
    case 'soon':
      return daysBetween(today, dueDate) === 1 ? 'Tomorrow' : 'Due soon'
    default:
      return formatShortDate(dueDate, today)
  }
}

const relativeFormat = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' })
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
]

/** "just now", "5 minutes ago", "yesterday", "2 weeks ago". */
export function formatRelativeTime(timestamp: string, now: Date = new Date()): string {
  const seconds = (new Date(timestamp).getTime() - now.getTime()) / 1000
  if (Math.abs(seconds) < 45) return 'just now'
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size || unit === 'minute') {
      return relativeFormat.format(Math.round(seconds / size), unit)
    }
  }
  return 'just now'
}

export function formatTimestamp(timestamp: string): string {
  return new Date(timestamp).toLocaleString(LOCALE, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}
