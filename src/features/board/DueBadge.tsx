import { AlertCircle, CalendarCheck2, CalendarDays, Clock } from 'lucide-react'
import { dueLabel, formatLongDate, getDueState } from '../../lib/dates'
import type { Status } from '../../lib/types'

export function DueBadge({ dueDate, status, today }: { dueDate: string; status: Status; today: string }) {
  const state = getDueState(dueDate, status, today)
  const Icon =
    state === 'overdue' ? AlertCircle : state === 'today' || state === 'soon' ? Clock : state === 'complete' ? CalendarCheck2 : CalendarDays
  const long = formatLongDate(dueDate)
  const spoken =
    state === 'overdue' ? `Overdue, was due ${long}` : state === 'complete' ? `Was due ${long}, completed` : `Due ${long}`
  return (
    <span className={`due-badge due-badge--${state}`} title={spoken}>
      <Icon size={13} strokeWidth={2.3} aria-hidden="true" />
      <span aria-hidden="true">{dueLabel(state, dueDate, today)}</span>
      <span className="sr-only">{spoken}</span>
    </span>
  )
}
