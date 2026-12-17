export type Status = 'todo' | 'in_progress' | 'in_review' | 'done'
export type Priority = 'low' | 'normal' | 'high'

export interface Task {
  id: string
  title: string
  description: string | null
  status: Status
  priority: Priority
  /** Calendar date `YYYY-MM-DD`, no time zone. */
  dueDate: string | null
  createdAt: string
  updatedAt: string
  assigneeIds: string[]
  labelIds: string[]
}

export interface Member {
  id: string
  name: string
  color: string
  createdAt: string
}

export interface Label {
  id: string
  name: string
  color: string
  createdAt: string
}

export interface Comment {
  id: string
  taskId: string
  body: string
  createdAt: string
}

export type ActivityType =
  | 'created'
  | 'moved'
  | 'renamed'
  | 'description'
  | 'priority'
  | 'due_date'
  | 'assigned'
  | 'unassigned'
  | 'labeled'
  | 'unlabeled'

export interface ActivityEvent {
  id: string
  taskId: string
  type: ActivityType
  fromValue: string | null
  toValue: string | null
  createdAt: string
}

export interface BoardSnapshot {
  tasks: Task[]
  members: Member[]
  labels: Label[]
}

/** Fields the user can edit in the task drawer (status moves separately). */
export interface TaskEdits {
  title: string
  description: string
  priority: Priority
  dueDate: string | null
  assigneeIds: string[]
  labelIds: string[]
}

export interface TaskDraft extends TaskEdits {
  status: Status
}

export interface NamedColor {
  name: string
  color: string
}
