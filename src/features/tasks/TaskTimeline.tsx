import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  Flag,
  MessageSquare,
  PencilLine,
  Sparkles,
  Tag,
  UserMinus,
  UserPlus,
} from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { describeError, type BoardApi } from '../../data/api'
import { LIMITS, PRIORITY_TITLES, STATUS_TITLES, isStatus } from '../../lib/constants'
import { formatRelativeTime, formatShortDate, formatTimestamp } from '../../lib/dates'
import type { ActivityEvent, Comment, Priority } from '../../lib/types'
import './TaskTimeline.css'

/** Re-render every minute so "5 minutes ago" stays honest. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

function TimeAgo({ timestamp, now }: { timestamp: string; now: Date }) {
  return (
    <time dateTime={timestamp} title={formatTimestamp(timestamp)}>
      {formatRelativeTime(timestamp, now)}
    </time>
  )
}

/* ------------------------------------------------------------------ */
/* Comments                                                            */
/* ------------------------------------------------------------------ */

export function CommentsPanel({
  taskId,
  api,
  onCountChange,
}: {
  taskId: string
  api: BoardApi
  onCountChange: (count: number) => void
}) {
  const now = useNow()
  const [comments, setComments] = useState<Comment[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [body, setBody] = useState('')
  const [posting, setPosting] = useState(false)
  const [postError, setPostError] = useState<string | null>(null)
  const listEnd = useRef<HTMLDivElement>(null)
  const onCountRef = useRef(onCountChange)

  useEffect(() => {
    onCountRef.current = onCountChange
  })

  useEffect(() => {
    let cancelled = false
    api.listComments(taskId).then(
      (list) => {
        if (cancelled) return
        setComments(list)
        setLoadError(null)
        onCountRef.current(list.length)
      },
      (e: unknown) => {
        if (!cancelled) setLoadError(describeError(e, 'Couldn’t load comments.'))
      },
    )
    return () => {
      cancelled = true
    }
  }, [api, taskId, attempt])

  async function submit(event?: FormEvent) {
    event?.preventDefault()
    const text = body.trim()
    if (!text || posting) return
    setPosting(true)
    setPostError(null)
    try {
      const comment = await api.addComment(taskId, text)
      const next = [...(comments ?? []), comment]
      setComments(next)
      onCountRef.current(next.length)
      setBody('')
      requestAnimationFrame(() => listEnd.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
    } catch (e) {
      // Keep the draft so nothing is lost.
      setPostError(describeError(e, 'Couldn’t post your comment.'))
    } finally {
      setPosting(false)
    }
  }

  return (
    <div className="timeline">
      {comments === null && !loadError && <TimelineSkeleton />}
      {loadError && (
        <div className="alert alert--error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span className="drawer-alert__text">{loadError}</span>
          <button
            type="button"
            className="btn btn--sm btn--secondary"
            onClick={() => {
              setLoadError(null)
              setAttempt((a) => a + 1)
            }}
          >
            Retry
          </button>
        </div>
      )}
      {comments && comments.length === 0 && (
        <p className="timeline__empty">
          <MessageSquare size={16} aria-hidden="true" />
          No comments yet. Notes, decisions and links live here.
        </p>
      )}
      {comments && comments.length > 0 && (
        <ol className="comments">
          {comments.map((c) => (
            <li key={c.id} className="comment">
              <span className="comment__avatar" aria-hidden="true">
                You
              </span>
              <div className="comment__bubble">
                <p className="comment__meta">
                  <span className="comment__author">You</span> · <TimeAgo timestamp={c.createdAt} now={now} />
                </p>
                <p className="comment__body">{c.body}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
      <div ref={listEnd} />

      <form className="composer" onSubmit={submit}>
        <label className="sr-only" htmlFor={`comment-${taskId}`}>
          Write a comment
        </label>
        <textarea
          id={`comment-${taskId}`}
          className="textarea composer__input"
          rows={2}
          maxLength={LIMITS.comment}
          placeholder="Write a comment…"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit()
          }}
          aria-invalid={postError ? true : undefined}
        />
        <div className="composer__row">
          {postError ? (
            <p className="field__error" role="alert">
              <AlertCircle size={14} aria-hidden="true" />
              {postError}
            </p>
          ) : (
            <span className="composer__hint">Ctrl + Enter to post</span>
          )}
          <button type="submit" className="btn btn--sm btn--primary" disabled={!body.trim() || posting}>
            {posting && <span className="spinner" aria-hidden="true" />}
            {posting ? 'Posting…' : 'Comment'}
          </button>
        </div>
      </form>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Activity                                                            */
/* ------------------------------------------------------------------ */

export function ActivityPanel({
  taskId,
  api,
  refreshKey,
  today,
}: {
  taskId: string
  api: BoardApi
  refreshKey: string
  today: string
}) {
  const now = useNow()
  const [events, setEvents] = useState<ActivityEvent[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    api.listActivity(taskId).then(
      (list) => {
        if (cancelled) return
        setEvents(list)
        setError(null)
      },
      (e: unknown) => {
        if (!cancelled) setError(describeError(e, 'Couldn’t load activity.'))
      },
    )
    return () => {
      cancelled = true
    }
  }, [api, taskId, refreshKey, attempt])

  if (error) {
    return (
      <div className="timeline">
        <div className="alert alert--error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span className="drawer-alert__text">{error}</span>
          <button
            type="button"
            className="btn btn--sm btn--secondary"
            onClick={() => {
              setError(null)
              setAttempt((a) => a + 1)
            }}
          >
            Retry
          </button>
        </div>
      </div>
    )
  }
  if (!events) return <TimelineSkeleton />

  return (
    <ol className="activity">
      {events.map((event) => {
        const { icon: Icon, text } = describeActivity(event, today)
        return (
          <li key={event.id} className={`activity__item activity__item--${event.type}`}>
            <span className="activity__icon" aria-hidden="true">
              <Icon size={13} strokeWidth={2.4} />
            </span>
            <p className="activity__text">
              {text}
              <span className="activity__time">
                {' · '}
                <TimeAgo timestamp={event.createdAt} now={now} />
              </span>
            </p>
          </li>
        )
      })}
    </ol>
  )
}

const statusName = (value: string | null) => (value && isStatus(value) ? STATUS_TITLES[value] : (value ?? '—'))
const priorityName = (value: string | null) => (value ? (PRIORITY_TITLES[value as Priority] ?? value) : '—')

function describeActivity(event: ActivityEvent, today: string): { icon: typeof Sparkles; text: string } {
  const { fromValue: from, toValue: to } = event
  switch (event.type) {
    case 'created':
      return { icon: Sparkles, text: `Created in ${statusName(to)}` }
    case 'moved':
      return { icon: ArrowRight, text: `Moved from ${statusName(from)} → ${statusName(to)}` }
    case 'renamed':
      return { icon: PencilLine, text: `Renamed from “${from}” to “${to}”` }
    case 'description':
      return {
        icon: PencilLine,
        text: !from ? 'Added a description' : !to ? 'Removed the description' : 'Edited the description',
      }
    case 'priority':
      return { icon: Flag, text: `Changed priority from ${priorityName(from)} to ${priorityName(to)}` }
    case 'due_date':
      if (!from && to) return { icon: CalendarDays, text: `Set the due date to ${formatShortDate(to, today)}` }
      if (from && !to) return { icon: CalendarDays, text: `Removed the due date (was ${formatShortDate(from, today)})` }
      return {
        icon: CalendarDays,
        text: `Changed the due date from ${formatShortDate(from!, today)} to ${formatShortDate(to!, today)}`,
      }
    case 'assigned':
      return { icon: UserPlus, text: `Assigned ${to}` }
    case 'unassigned':
      return { icon: UserMinus, text: `Unassigned ${to}` }
    case 'labeled':
      return { icon: Tag, text: `Added the label ${to}` }
    case 'unlabeled':
      return { icon: Tag, text: `Removed the label ${to}` }
  }
}

function TimelineSkeleton() {
  return (
    <div className="timeline-skeleton" aria-busy="true" aria-label="Loading">
      <span />
      <span />
      <span />
    </div>
  )
}
