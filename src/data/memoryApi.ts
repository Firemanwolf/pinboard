import type {
  ActivityEvent,
  ActivityType,
  BoardSnapshot,
  Comment,
  Label,
  Member,
  NamedColor,
  Task,
} from '../lib/types'
import { ApiError, type BoardApi } from './api'

/**
 * Local preview backend (VITE_DATA_SOURCE=memory). Lets the UI be developed
 * and demoed without a Supabase project. It mirrors the database rules
 * (validation, unique label names, activity events) but stores everything in
 * this browser's localStorage and is never used when Supabase is configured.
 *
 * Failure simulation for testing error states:
 *   ?fail=move,save      → those operations always fail
 *   window.pinboardPreview.failNext('move') → the next move fails once
 */

interface Store {
  tasks: Task[]
  members: Member[]
  labels: Label[]
  comments: Comment[]
  activity: ActivityEvent[]
}

type Op =
  | 'load'
  | 'create'
  | 'save'
  | 'move'
  | 'delete'
  | 'member'
  | 'label'
  | 'comment'
  | 'activity'

const STORAGE_KEY = 'pinboard-preview-board-v1'
const LATENCY_MS = 280

const emptyStore = (): Store => ({ tasks: [], members: [], labels: [], comments: [], activity: [] })

function readStore(): Store {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? { ...emptyStore(), ...(JSON.parse(raw) as Store) } : emptyStore()
  } catch {
    return emptyStore()
  }
}

const clone = <T,>(value: T): T => structuredClone(value)
const now = () => new Date().toISOString()
const uuid = () => crypto.randomUUID()
const trim = (s: string) => s.replace(/^\s+|\s+$/g, '')

export function createMemoryApi(): BoardApi {
  let store = readStore()
  const alwaysFail = new Set(
    (new URLSearchParams(window.location.search).get('fail') ?? '').split(',').filter(Boolean),
  )
  const failOnce = new Set<string>()
  ;(window as unknown as { pinboardPreview: unknown }).pinboardPreview = {
    failNext: (op: Op) => failOnce.add(op),
    reset: () => {
      localStorage.removeItem(STORAGE_KEY)
      store = emptyStore()
    },
  }

  const persist = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(store))

  async function run<T>(op: Op, fn: () => T): Promise<T> {
    await new Promise((resolve) => setTimeout(resolve, LATENCY_MS))
    if (alwaysFail.has(op) || failOnce.delete(op)) {
      throw new ApiError('Simulated network failure (preview mode). Please try again.')
    }
    // Work on a copy so a thrown validation error leaves no partial change.
    const draft = clone(store)
    const previous = store
    store = draft
    try {
      const result = fn()
      persist()
      return clone(result)
    } catch (error) {
      store = previous
      throw error
    }
  }

  function log(taskId: string, type: ActivityType, fromValue: string | null, toValue: string | null) {
    store.activity.push({ id: uuid(), taskId, type, fromValue, toValue, createdAt: now() })
  }

  function findTask(id: string): Task {
    const task = store.tasks.find((t) => t.id === id)
    if (!task) throw new ApiError('This item no longer exists. Refresh the board to catch up.')
    return task
  }

  function checkTitle(title: string) {
    if (!/\S/.test(title)) throw new ApiError('Give the task a title.')
  }

  function checkName(name: string, list: { id: string; name: string }[], selfId?: string) {
    if (!/\S/.test(name)) throw new ApiError('Name can’t be blank.')
    const key = trim(name).toLowerCase()
    if (list.some((item) => item.id !== selfId && trim(item.name).toLowerCase() === key)) {
      throw new ApiError('That name is already in use on this board.')
    }
  }

  function setLinks(task: Task, field: 'assigneeIds' | 'labelIds', next: string[]) {
    const unique = [...new Set(next)]
    const source = field === 'assigneeIds' ? store.members : store.labels
    for (const id of unique) {
      if (!source.some((item) => item.id === id)) {
        throw new ApiError('This item no longer exists. Refresh the board to catch up.')
      }
    }
    const removed = task[field].filter((id) => !unique.includes(id))
    const added = unique.filter((id) => !task[field].includes(id))
    const name = (id: string) => source.find((item) => item.id === id)?.name ?? null
    for (const id of removed) {
      log(task.id, field === 'assigneeIds' ? 'unassigned' : 'unlabeled', null, name(id))
    }
    for (const id of added) {
      log(task.id, field === 'assigneeIds' ? 'assigned' : 'labeled', null, name(id))
    }
    task[field] = [...task[field].filter((id) => unique.includes(id)), ...added]
  }

  const namedEntity = (input: NamedColor): Member => ({
    id: uuid(),
    name: trim(input.name),
    color: input.color,
    createdAt: now(),
  })

  return {
    kind: 'memory',

    loadBoard: () =>
      run('load', (): BoardSnapshot => ({
        tasks: store.tasks,
        members: store.members,
        labels: [...store.labels].sort((a, b) => a.name.localeCompare(b.name)),
      })),

    createTask: (draft) =>
      run('create', () => {
        checkTitle(draft.title)
        const time = now()
        const task: Task = {
          id: uuid(),
          title: trim(draft.title),
          description: trim(draft.description) || null,
          status: draft.status,
          priority: draft.priority,
          dueDate: draft.dueDate,
          createdAt: time,
          updatedAt: time,
          assigneeIds: [],
          labelIds: [],
        }
        store.tasks.push(task)
        log(task.id, 'created', null, task.status)
        setLinks(task, 'assigneeIds', draft.assigneeIds)
        setLinks(task, 'labelIds', draft.labelIds)
        return task
      }),

    saveTask: (taskId, edits) =>
      run('save', () => {
        checkTitle(edits.title)
        const task = findTask(taskId)
        const next = {
          title: trim(edits.title),
          description: trim(edits.description) || null,
          priority: edits.priority,
          dueDate: edits.dueDate,
        }
        let changed = false
        if (next.title !== task.title) {
          log(task.id, 'renamed', task.title, next.title)
          changed = true
        }
        if (next.description !== task.description) {
          log(task.id, 'description', task.description, next.description)
          changed = true
        }
        if (next.priority !== task.priority) {
          log(task.id, 'priority', task.priority, next.priority)
          changed = true
        }
        if (next.dueDate !== task.dueDate) {
          log(task.id, 'due_date', task.dueDate, next.dueDate)
          changed = true
        }
        Object.assign(task, next)
        if (changed) task.updatedAt = now()
        setLinks(task, 'assigneeIds', edits.assigneeIds)
        setLinks(task, 'labelIds', edits.labelIds)
        return task
      }),

    moveTask: (taskId, status) =>
      run('move', () => {
        const task = findTask(taskId)
        if (task.status !== status) {
          log(task.id, 'moved', task.status, status)
          task.status = status
          task.updatedAt = now()
        }
        return task
      }),

    deleteTask: (taskId) =>
      run('delete', () => {
        store.tasks = store.tasks.filter((t) => t.id !== taskId)
        store.comments = store.comments.filter((c) => c.taskId !== taskId)
        store.activity = store.activity.filter((a) => a.taskId !== taskId)
      }),

    createMember: (input) =>
      run('member', () => {
        if (!/\S/.test(input.name)) throw new ApiError('Name can’t be blank.')
        const member = namedEntity(input)
        store.members.push(member)
        return member
      }),


    deleteMember: (memberId) =>
      run('member', () => {
        store.members = store.members.filter((m) => m.id !== memberId)
        for (const task of store.tasks) {
          task.assigneeIds = task.assigneeIds.filter((id) => id !== memberId)
        }
      }),

    createLabel: (input) =>
      run('label', () => {
        checkName(input.name, store.labels)
        const label = namedEntity(input)
        store.labels.push(label)
        return label
      }),


    deleteLabel: (labelId) =>
      run('label', () => {
        store.labels = store.labels.filter((l) => l.id !== labelId)
        for (const task of store.tasks) {
          task.labelIds = task.labelIds.filter((id) => id !== labelId)
        }
      }),

    listComments: (taskId) =>
      run('comment', () => store.comments.filter((c) => c.taskId === taskId)),

    addComment: (taskId, body) =>
      run('comment', () => {
        findTask(taskId)
        if (!/\S/.test(body)) throw new ApiError('Write something first.')
        const comment: Comment = { id: uuid(), taskId, body: trim(body), createdAt: now() }
        store.comments.push(comment)
        return comment
      }),

    listActivity: (taskId) =>
      run('activity', () => store.activity.filter((a) => a.taskId === taskId)),
  }
}
