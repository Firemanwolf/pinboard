import {
  AlertCircle,
  CalendarDays,
  ChevronDown,
  Flag,
  RotateCcw,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Modal } from '../../components/Modal'
import { Popover } from '../../components/Popover'
import { describeError, type BoardApi } from '../../data/api'
import { COLUMNS, LIMITS, STATUS_TITLES } from '../../lib/constants'
import { formatTimestamp } from '../../lib/dates'
import type { Label, Member, NamedColor, Status, Task, TaskEdits } from '../../lib/types'
import type { MoveResult } from '../board/useBoardData'
import { ActivityPanel, CommentsPanel } from './TaskTimeline'
import { editsFromTask, sameEdits } from './edits'
import { AssigneeField, DueDateField, LabelField, PrioritySegmented } from './fields'
import './TaskForms.css'

interface TaskDrawerProps {
  task: Task
  members: Member[]
  labels: Label[]
  today: string
  api: BoardApi
  moveTask: (taskId: string, status: Status) => Promise<MoveResult>
  saveTask: (taskId: string, edits: TaskEdits) => Promise<Task>
  deleteTask: (taskId: string) => Promise<void>
  createMember: (input: NamedColor) => Promise<Member>
  createLabel: (input: NamedColor) => Promise<Label>
  deleteLabel: (labelId: string) => Promise<void>
  onDeleted: (task: Task) => void
  onClose: () => void
}

type Tab = 'comments' | 'activity'

export function TaskDrawer(props: TaskDrawerProps) {
  const { task, members, labels, today, api, onClose } = props
  const ids = { heading: useId(), title: useId(), description: useId(), due: useId(), tabs: useId() }
  const titleRef = useRef<HTMLTextAreaElement>(null)

  const baseline = useMemo(() => editsFromTask(task), [task])
  const [draft, setDraft] = useState<TaskEdits>(baseline)
  const [syncedBaseline, setSyncedBaseline] = useState<TaskEdits>(baseline)
  // If the task changes underneath an untouched form (e.g. a label was deleted), follow it.
  if (!sameEdits(baseline, syncedBaseline)) {
    setSyncedBaseline(baseline)
    if (sameEdits(draft, syncedBaseline)) setDraft(baseline)
  }
  const dirty = !sameEdits(draft, baseline)

  const [titleError, setTitleError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [justSaved, setJustSaved] = useState(false)
  const [confirm, setConfirm] = useState<'discard' | 'delete' | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [moving, setMoving] = useState(false)
  const [moveError, setMoveError] = useState<{ to: Status; message: string } | null>(null)
  const [tab, setTab] = useState<Tab>('comments')
  const [commentCount, setCommentCount] = useState<number | null>(null)

  // Grow the title field with its content.
  useLayoutEffect(() => {
    const el = titleRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [draft.title])

  const update = (patch: Partial<TaskEdits>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setJustSaved(false)
    if (confirm === 'discard') setConfirm(null)
  }

  function requestClose() {
    if (saving || deleting) return
    if (dirty) setConfirm('discard')
    else onClose()
  }

  async function save() {
    if (saving || !dirty) return
    if (!draft.title.trim()) {
      setTitleError('A task needs a title.')
      titleRef.current?.focus()
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      const saved = await props.saveTask(task.id, draft)
      setDraft(editsFromTask(saved))
      setJustSaved(true)
    } catch (e) {
      // Edits stay in the form so nothing typed is lost.
      setSaveError(describeError(e, 'Couldn’t save your changes.'))
    } finally {
      setSaving(false)
    }
  }

  async function move(status: Status) {
    setMoving(true)
    setMoveError(null)
    const result = await props.moveTask(task.id, status)
    setMoving(false)
    if (result.outcome === 'failed') setMoveError({ to: status, message: result.error })
  }

  async function remove() {
    setDeleting(true)
    setDeleteError(null)
    try {
      await props.deleteTask(task.id)
      props.onDeleted(task)
    } catch (e) {
      setDeleteError(describeError(e, 'Couldn’t delete the task.'))
      setDeleting(false)
    }
  }

  // Activity refreshes whenever the stored task changes.
  const activityKey = `${task.updatedAt}|${task.status}|${task.assigneeIds.join()}|${task.labelIds.join()}`

  const onTabKey = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const next: Tab = tab === 'comments' ? 'activity' : 'comments'
      setTab(next)
      document.getElementById(`${ids.tabs}-${next}`)?.focus()
    }
  }

  return (
    <Modal
      variant="drawer"
      labelledBy={ids.heading}
      onRequestClose={requestClose}
      returnFocusTo={() => document.querySelector<HTMLElement>(`[data-task-open="${task.id}"]`)}
    >
      <header className="modal-header drawer-header">
        <h2 className="sr-only" id={ids.heading}>
          Task details: {task.title}
        </h2>
        <Popover
          label="Change column"
          className="move-menu"
          trigger={(p) => (
            <button
              type="button"
              className="status-pill"
              style={{ '--accent': `var(--accent-${task.status})`, '--tray': `var(--tray-${task.status})` } as CSSProperties}
              disabled={moving}
              aria-label={`Column: ${STATUS_TITLES[task.status]}. Change column`}
              {...p}
            >
              <span className="status-dot" aria-hidden="true" />
              {STATUS_TITLES[task.status]}
              {moving ? <span className="spinner spinner--sm" aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
            </button>
          )}
        >
          {({ close }) => (
            <>
              <div className="popover__heading">Move to</div>
              {COLUMNS.map((c) => (
                <button
                  key={c.status}
                  type="button"
                  className="menu-item"
                  aria-current={c.status === task.status || undefined}
                  disabled={c.status === task.status}
                  onClick={() => {
                    close()
                    void move(c.status)
                  }}
                >
                  <span className="status-dot" style={{ '--accent': `var(--accent-${c.status})` } as CSSProperties} aria-hidden="true" />
                  <span className="menu-item__label">{c.title}</span>
                </button>
              ))}
            </>
          )}
        </Popover>
        <span className="drawer-header__meta">Created {formatTimestamp(task.createdAt)}</span>
        <button
          type="button"
          className="icon-btn"
          onClick={() => setConfirm('delete')}
          aria-label="Delete task"
          title="Delete task"
          disabled={deleting}
        >
          <Trash2 size={17} />
        </button>
        <button type="button" className="icon-btn" onClick={requestClose} aria-label="Close task details">
          <X size={19} />
        </button>
      </header>

      {moveError && (
        <div className="alert alert--error drawer-alert" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span className="drawer-alert__text">
            {moveError.message} It’s still in {STATUS_TITLES[task.status]}.
          </span>
          <button type="button" className="btn btn--sm btn--secondary" onClick={() => void move(moveError.to)}>
            <RotateCcw size={14} aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      <div className="modal-body drawer-body">
        <div className="field">
          <label className="sr-only" htmlFor={ids.title}>
            Title
          </label>
          <textarea
            ref={titleRef}
            id={ids.title}
            className="drawer-title"
            rows={1}
            maxLength={LIMITS.title}
            value={draft.title}
            aria-invalid={titleError ? true : undefined}
            onChange={(e) => {
              update({ title: e.target.value })
              if (titleError && e.target.value.trim()) setTitleError(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault()
            }}
          />
          {titleError && (
            <p className="field__error">
              <AlertCircle size={14} aria-hidden="true" />
              {titleError}
            </p>
          )}
        </div>

        <div className="field">
          <label className="sr-only" htmlFor={ids.description}>
            Description
          </label>
          <textarea
            id={ids.description}
            className="textarea drawer-description"
            rows={4}
            maxLength={LIMITS.description}
            placeholder="Add a description…"
            value={draft.description}
            onChange={(e) => update({ description: e.target.value })}
          />
        </div>

        <dl className="props">
          <div className="props__row">
            <dt>
              <Flag size={15} aria-hidden="true" />
              Priority
            </dt>
            <dd>
              <PrioritySegmented value={draft.priority} onChange={(priority) => update({ priority })} hideLegend />
            </dd>
          </div>
          <div className="props__row">
            <dt>
              <CalendarDays size={15} aria-hidden="true" />
              <label htmlFor={ids.due}>Due date</label>
            </dt>
            <dd>
              <DueDateField
                id={ids.due}
                value={draft.dueDate}
                onChange={(dueDate) => update({ dueDate })}
                today={today}
                status={task.status}
              />
            </dd>
          </div>
          <div className="props__row">
            <dt>
              <Users size={15} aria-hidden="true" />
              Assignees
            </dt>
            <dd>
              <AssigneeField
                value={draft.assigneeIds}
                onChange={(assigneeIds) => update({ assigneeIds })}
                members={members}
                onCreateMember={props.createMember}
              />
            </dd>
          </div>
          <div className="props__row">
            <dt>
              <Tag size={15} aria-hidden="true" />
              Labels
            </dt>
            <dd>
              <LabelField
                value={draft.labelIds}
                onChange={(labelIds) => update({ labelIds })}
                labels={labels}
                onCreateLabel={props.createLabel}
                onDeleteLabel={props.deleteLabel}
              />
            </dd>
          </div>
        </dl>

        <section className="timeline-section">
          <div className="tabs" role="tablist" aria-label="Task history">
            <button
              type="button"
              role="tab"
              id={`${ids.tabs}-comments`}
              aria-controls={`${ids.tabs}-comments-panel`}
              aria-selected={tab === 'comments'}
              tabIndex={tab === 'comments' ? 0 : -1}
              className="tab"
              onClick={() => setTab('comments')}
              onKeyDown={onTabKey}
            >
              Comments
              {commentCount !== null && commentCount > 0 && <span className="tab__count">{commentCount}</span>}
            </button>
            <button
              type="button"
              role="tab"
              id={`${ids.tabs}-activity`}
              aria-controls={`${ids.tabs}-activity-panel`}
              aria-selected={tab === 'activity'}
              tabIndex={tab === 'activity' ? 0 : -1}
              className="tab"
              onClick={() => setTab('activity')}
              onKeyDown={onTabKey}
            >
              Activity
            </button>
          </div>
          <div
            role="tabpanel"
            id={`${ids.tabs}-comments-panel`}
            aria-labelledby={`${ids.tabs}-comments`}
            hidden={tab !== 'comments'}
          >
            <CommentsPanel taskId={task.id} api={api} onCountChange={setCommentCount} />
          </div>
          <div
            role="tabpanel"
            id={`${ids.tabs}-activity-panel`}
            aria-labelledby={`${ids.tabs}-activity`}
            hidden={tab !== 'activity'}
          >
            <ActivityPanel taskId={task.id} api={api} refreshKey={activityKey} today={today} />
          </div>
        </section>
      </div>

      {(saveError || deleteError) && (
        <div className="alert alert--error drawer-alert drawer-alert--bottom" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span className="drawer-alert__text">
            {deleteError ?? `${saveError} Your edits are still here.`}
          </span>
        </div>
      )}

      <footer className="modal-footer">
        {confirm === 'discard' ? (
          <>
            <span className="modal-footer__status modal-footer__status--strong">Discard unsaved changes?</span>
            <button type="button" className="btn btn--ghost" onClick={() => setConfirm(null)}>
              Keep editing
            </button>
            <button type="button" className="btn btn--danger" onClick={onClose}>
              Discard
            </button>
          </>
        ) : confirm === 'delete' ? (
          <>
            <span className="modal-footer__status modal-footer__status--strong">Delete this task for good?</span>
            <button type="button" className="btn btn--ghost" onClick={() => setConfirm(null)} disabled={deleting}>
              Cancel
            </button>
            <button type="button" className="btn btn--danger" onClick={() => void remove()} disabled={deleting}>
              {deleting && <span className="spinner" aria-hidden="true" />}
              Delete task
            </button>
          </>
        ) : (
          <>
            <span className="modal-footer__status" aria-live="polite">
              {saving ? 'Saving…' : dirty ? (
                <span className="unsaved">
                  <span className="unsaved__dot" aria-hidden="true" />
                  Unsaved changes
                </span>
              ) : justSaved ? (
                'All changes saved'
              ) : (
                ''
              )}
            </span>
            <button type="button" className="btn btn--secondary" onClick={onClose} disabled={saving}>
              {dirty ? 'Cancel' : 'Close'}
            </button>
            <button type="button" className="btn btn--primary" onClick={() => void save()} disabled={!dirty || saving}>
              {saving && <span className="spinner" aria-hidden="true" />}
              Save
            </button>
          </>
        )}
      </footer>
    </Modal>
  )
}
