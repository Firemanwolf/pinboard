import type {
  ActivityEvent,
  BoardSnapshot,
  Comment,
  Label,
  Member,
  NamedColor,
  Status,
  Task,
  TaskDraft,
  TaskEdits,
} from '../lib/types'

/**
 * Everything the UI needs from storage. The production implementation talks
 * to Supabase; an in-browser implementation exists only for offline UI
 * previews and is never used when Supabase is configured.
 */
export interface BoardApi {
  readonly kind: 'supabase' | 'memory'
  loadBoard(): Promise<BoardSnapshot>

  createTask(draft: TaskDraft): Promise<Task>
  saveTask(taskId: string, edits: TaskEdits): Promise<Task>
  moveTask(taskId: string, status: Status): Promise<Task>
  deleteTask(taskId: string): Promise<void>

  createMember(input: NamedColor): Promise<Member>
  deleteMember(memberId: string): Promise<void>

  createLabel(input: NamedColor): Promise<Label>
  deleteLabel(labelId: string): Promise<void>

  listComments(taskId: string): Promise<Comment[]>
  addComment(taskId: string, body: string): Promise<Comment>
  listActivity(taskId: string): Promise<ActivityEvent[]>
}

/** An error with a message that is safe and useful to show to the guest. */
export class ApiError extends Error {
  readonly code?: string
  constructor(message: string, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.code = code
  }
}

export function describeError(error: unknown, fallback = 'Something went wrong.'): string {
  if (error instanceof ApiError) return error.message
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'You appear to be offline. Check your connection and try again.'
  }
  if (error instanceof Error && /fetch|network/i.test(error.message)) {
    return 'Couldn’t reach the server. Check your connection and try again.'
  }
  return fallback
}
