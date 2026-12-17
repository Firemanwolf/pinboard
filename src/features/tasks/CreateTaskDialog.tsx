import { AlertCircle, X } from 'lucide-react'
import { useId, useRef, useState, type FormEvent } from 'react'
import { Modal } from '../../components/Modal'
import { describeError } from '../../data/api'
import { LIMITS } from '../../lib/constants'
import type { Label, Member, NamedColor, Status, Task, TaskDraft } from '../../lib/types'
import { AssigneeField, DueDateField, LabelField, PrioritySegmented, StatusSegmented } from './fields'
import './TaskForms.css'

interface CreateTaskDialogProps {
  initialStatus: Status
  members: Member[]
  labels: Label[]
  today: string
  createTask: (draft: TaskDraft) => Promise<Task>
  createMember: (input: NamedColor) => Promise<Member>
  createLabel: (input: NamedColor) => Promise<Label>
  deleteLabel: (labelId: string) => Promise<void>
  onCreated: (task: Task) => void
  onClose: () => void
}

export function CreateTaskDialog({
  initialStatus,
  members,
  labels,
  today,
  createTask,
  createMember,
  createLabel,
  deleteLabel,
  onCreated,
  onClose,
}: CreateTaskDialogProps) {
  const ids = { title: useId(), heading: useId(), description: useId(), due: useId(), titleError: useId() }
  const titleRef = useRef<HTMLInputElement>(null)
  const savingRef = useRef(false)
  const [draft, setDraft] = useState<TaskDraft>({
    title: '',
    description: '',
    status: initialStatus,
    priority: 'normal',
    dueDate: null,
    assigneeIds: [],
    labelIds: [],
  })
  const [titleError, setTitleError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)

  const update = (patch: Partial<TaskDraft>) => setDraft((d) => ({ ...d, ...patch }))
  const hasInput =
    draft.title.trim() !== '' ||
    draft.description.trim() !== '' ||
    draft.dueDate !== null ||
    draft.assigneeIds.length > 0 ||
    draft.labelIds.length > 0

  function requestClose() {
    if (saving) return
    if (hasInput) setConfirmDiscard(true)
    else onClose()
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault()
    if (savingRef.current) return // never double-save
    const title = draft.title.trim()
    if (!title) {
      setTitleError('Give the task a title.')
      titleRef.current?.focus()
      return
    }
    savingRef.current = true
    setSaving(true)
    setError(null)
    try {
      const task = await createTask({ ...draft, title, description: draft.description.trim() })
      onCreated(task)
    } catch (e) {
      // Keep everything the guest typed so they can retry.
      setError(describeError(e, 'Couldn’t create the task.'))
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <Modal variant="dialog" labelledBy={ids.heading} onRequestClose={requestClose}>
      <form
        className="task-form"
        onSubmit={submit}
        noValidate
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit(e)
        }}
      >
        <header className="modal-header">
          <h2 className="modal-header__title" id={ids.heading}>
            New task
          </h2>
          <button type="button" className="icon-btn" onClick={requestClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>

        <div className="modal-body task-form__body">
          <div className="field">
            <label className="field__label" htmlFor={ids.title}>
              Title <span className="field__required">Required</span>
            </label>
            <input
              ref={titleRef}
              id={ids.title}
              className="input input--lg"
              value={draft.title}
              maxLength={LIMITS.title}
              placeholder="What needs doing?"
              data-autofocus
              autoComplete="off"
              aria-invalid={titleError ? true : undefined}
              aria-describedby={titleError ? ids.titleError : undefined}
              onChange={(e) => {
                update({ title: e.target.value })
                if (titleError && e.target.value.trim()) setTitleError(null)
              }}
            />
            {titleError && (
              <p className="field__error" id={ids.titleError}>
                <AlertCircle size={14} aria-hidden="true" />
                {titleError}
              </p>
            )}
          </div>

          <div className="field">
            <label className="field__label" htmlFor={ids.description}>
              Description <span className="field__optional">Optional</span>
            </label>
            <textarea
              id={ids.description}
              className="textarea"
              rows={3}
              maxLength={LIMITS.description}
              placeholder="Add context, links or acceptance criteria…"
              value={draft.description}
              onChange={(e) => update({ description: e.target.value })}
            />
          </div>

          <StatusSegmented value={draft.status} onChange={(status) => update({ status })} />

          <div className="task-form__grid">
            <PrioritySegmented value={draft.priority} onChange={(priority) => update({ priority })} />
            <div className="field">
              <label className="field__label" htmlFor={ids.due}>
                Due date
              </label>
              <DueDateField
                id={ids.due}
                value={draft.dueDate}
                onChange={(dueDate) => update({ dueDate })}
                today={today}
                status={draft.status}
              />
            </div>
          </div>

          <div className="field" role="group" aria-label="Assignees">
            <span className="field__label">Assignees</span>
            <AssigneeField
              value={draft.assigneeIds}
              onChange={(assigneeIds) => update({ assigneeIds })}
              members={members}
              onCreateMember={createMember}
            />
          </div>

          <div className="field" role="group" aria-label="Labels">
            <span className="field__label">Labels</span>
            <LabelField
              value={draft.labelIds}
              onChange={(labelIds) => update({ labelIds })}
              labels={labels}
              onCreateLabel={createLabel}
              onDeleteLabel={deleteLabel}
            />
          </div>
        </div>

        {error && (
          <div className="task-form__alert alert alert--error" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{error} Your details are still here.</span>
          </div>
        )}

        <footer className="modal-footer">
          {confirmDiscard ? (
            <>
              <span className="modal-footer__status modal-footer__status--strong">Discard this task?</span>
              <button type="button" className="btn btn--ghost" onClick={() => setConfirmDiscard(false)}>
                Keep editing
              </button>
              <button type="button" className="btn btn--danger" onClick={onClose}>
                Discard
              </button>
            </>
          ) : (
            <>
              <span className="modal-footer__status task-form__hint">
                <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to create
              </span>
              <button type="button" className="btn btn--secondary" onClick={requestClose} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving && <span className="spinner" aria-hidden="true" />}
                {saving ? 'Creating…' : 'Create task'}
              </button>
            </>
          )}
        </footer>
      </form>
    </Modal>
  )
}
