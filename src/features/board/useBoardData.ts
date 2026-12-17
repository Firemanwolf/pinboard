import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { describeError, type BoardApi } from '../../data/api'
import type {
  BoardSnapshot,
  Label,
  Member,
  NamedColor,
  Status,
  Task,
  TaskDraft,
  TaskEdits,
} from '../../lib/types'

export interface BoardState {
  phase: 'loading' | 'ready' | 'error'
  error: string | null
  tasks: Task[]
  members: Member[]
  labels: Label[]
}

type Action =
  | { type: 'loading' }
  | { type: 'loaded'; snapshot: BoardSnapshot }
  | { type: 'failed'; error: string }
  | { type: 'taskUpserted'; task: Task }
  | { type: 'taskRemoved'; id: string }
  | { type: 'taskStatus'; id: string; status: Status }
  | { type: 'memberUpserted'; member: Member }
  | { type: 'memberRemoved'; id: string }
  | { type: 'labelUpserted'; label: Label }
  | { type: 'labelRemoved'; id: string }

const initialState: BoardState = { phase: 'loading', error: null, tasks: [], members: [], labels: [] }

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  const index = list.findIndex((x) => x.id === item.id)
  if (index === -1) return [...list, item]
  const next = list.slice()
  next[index] = item
  return next
}

const byName = (a: Label, b: Label) => a.name.localeCompare(b.name)

export function boardReducer(state: BoardState, action: Action): BoardState {
  switch (action.type) {
    case 'loading':
      // Never keep showing a previous board while reloading.
      return initialState
    case 'loaded':
      return { phase: 'ready', error: null, ...action.snapshot }
    case 'failed':
      return { ...initialState, phase: 'error', error: action.error }
    case 'taskUpserted':
      return { ...state, tasks: upsert(state.tasks, action.task) }
    case 'taskRemoved':
      return { ...state, tasks: state.tasks.filter((t) => t.id !== action.id) }
    case 'taskStatus':
      return {
        ...state,
        tasks: state.tasks.map((t) => (t.id === action.id ? { ...t, status: action.status } : t)),
      }
    case 'memberUpserted':
      return { ...state, members: upsert(state.members, action.member) }
    case 'memberRemoved':
      return {
        ...state,
        members: state.members.filter((m) => m.id !== action.id),
        tasks: state.tasks.map((t) =>
          t.assigneeIds.includes(action.id)
            ? { ...t, assigneeIds: t.assigneeIds.filter((id) => id !== action.id) }
            : t,
        ),
      }
    case 'labelUpserted':
      return { ...state, labels: upsert(state.labels, action.label).sort(byName) }
    case 'labelRemoved':
      return {
        ...state,
        labels: state.labels.filter((l) => l.id !== action.id),
        tasks: state.tasks.map((t) =>
          t.labelIds.includes(action.id) ? { ...t, labelIds: t.labelIds.filter((id) => id !== action.id) } : t,
        ),
      }
  }
}

export type MoveResult =
  | { outcome: 'moved'; task: Task; from: Status }
  | { outcome: 'unchanged' }
  | { outcome: 'failed'; task: Task; from: Status; to: Status; error: string }

/**
 * Board state for one guest plus every mutation the UI can make.
 * Moves are optimistic with rollback; other writes wait for the server so the
 * UI never shows data that was not saved.
 */
export function useBoardData(api: BoardApi) {
  const [state, dispatch] = useReducer(boardReducer, initialState)
  const [loadKey, setLoadKey] = useState(0)
  const stateRef = useRef(state)
  const moveTokens = useRef(new Map<string, number>())

  useEffect(() => {
    stateRef.current = state
  })

  useEffect(() => {
    let cancelled = false
    api.loadBoard().then(
      (snapshot) => {
        if (!cancelled) dispatch({ type: 'loaded', snapshot })
      },
      (error: unknown) => {
        if (!cancelled) dispatch({ type: 'failed', error: describeError(error, 'Couldn’t load your board.') })
      },
    )
    return () => {
      cancelled = true
    }
  }, [api, loadKey])

  const reload = useCallback(() => {
    dispatch({ type: 'loading' })
    setLoadKey((k) => k + 1)
  }, [])

  const moveTask = useCallback(
    async (taskId: string, status: Status): Promise<MoveResult> => {
      const task = stateRef.current.tasks.find((t) => t.id === taskId)
      if (!task || task.status === status) return { outcome: 'unchanged' }

      const from = task.status
      const token = (moveTokens.current.get(taskId) ?? 0) + 1
      moveTokens.current.set(taskId, token)
      dispatch({ type: 'taskStatus', id: taskId, status })
      stateRef.current = boardReducer(stateRef.current, { type: 'taskStatus', id: taskId, status })

      try {
        const saved = await api.moveTask(taskId, status)
        if (moveTokens.current.get(taskId) === token) dispatch({ type: 'taskUpserted', task: saved })
        return { outcome: 'moved', task: saved, from }
      } catch (error) {
        // Only roll back if no newer move of this task has happened since.
        if (moveTokens.current.get(taskId) === token) {
          dispatch({ type: 'taskStatus', id: taskId, status: from })
          stateRef.current = boardReducer(stateRef.current, { type: 'taskStatus', id: taskId, status: from })
        }
        return { outcome: 'failed', task, from, to: status, error: describeError(error, 'Couldn’t move the task.') }
      }
    },
    [api],
  )

  const createTask = useCallback(
    async (draft: TaskDraft) => {
      const task = await api.createTask(draft)
      dispatch({ type: 'taskUpserted', task })
      return task
    },
    [api],
  )

  const saveTask = useCallback(
    async (taskId: string, edits: TaskEdits) => {
      const task = await api.saveTask(taskId, edits)
      // Keep the status the board currently shows (moves are saved separately).
      const current = stateRef.current.tasks.find((t) => t.id === taskId)
      dispatch({ type: 'taskUpserted', task: current ? { ...task, status: current.status } : task })
      return task
    },
    [api],
  )

  const deleteTask = useCallback(
    async (taskId: string) => {
      await api.deleteTask(taskId)
      dispatch({ type: 'taskRemoved', id: taskId })
    },
    [api],
  )

  const createMember = useCallback(
    async (input: NamedColor) => {
      const member = await api.createMember(input)
      dispatch({ type: 'memberUpserted', member })
      return member
    },
    [api],
  )

  const deleteMember = useCallback(
    async (memberId: string) => {
      await api.deleteMember(memberId)
      dispatch({ type: 'memberRemoved', id: memberId })
    },
    [api],
  )

  const createLabel = useCallback(
    async (input: NamedColor) => {
      const label = await api.createLabel(input)
      dispatch({ type: 'labelUpserted', label })
      return label
    },
    [api],
  )

  const deleteLabel = useCallback(
    async (labelId: string) => {
      await api.deleteLabel(labelId)
      dispatch({ type: 'labelRemoved', id: labelId })
    },
    [api],
  )

  return {
    state,
    reload,
    moveTask,
    createTask,
    saveTask,
    deleteTask,
    createMember,
    deleteMember,
    createLabel,
    deleteLabel,
  }
}

export type BoardActions = Omit<ReturnType<typeof useBoardData>, 'state'>
