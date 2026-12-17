import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js'
import type {
  ActivityEvent,
  ActivityType,
  Comment,
  Label,
  Member,
  Priority,
  Status,
  Task,
} from '../lib/types'
import { ApiError, type BoardApi } from './api'

const TASK_COLUMNS =
  'id, title, description, status, priority, due_date, created_at, updated_at, task_assignees(member_id), task_labels(label_id)'

interface TaskRow {
  id: string
  title: string
  description: string | null
  status: Status
  priority: Priority
  due_date: string | null
  created_at: string
  updated_at: string
  task_assignees?: { member_id: string }[]
  task_labels?: { label_id: string }[]
}

interface NamedRow {
  id: string
  name: string
  color: string
  created_at: string
}

function toTask(row: TaskRow, assigneeIds?: string[], labelIds?: string[]): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    dueDate: row.due_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    assigneeIds: assigneeIds ?? row.task_assignees?.map((a) => a.member_id) ?? [],
    labelIds: labelIds ?? row.task_labels?.map((l) => l.label_id) ?? [],
  }
}

const toNamed = (row: NamedRow): Member & Label => ({
  id: row.id,
  name: row.name,
  color: row.color,
  createdAt: row.created_at,
})

/** Turn a PostgREST/Postgres error into a message a guest can act on. */
function fail(error: PostgrestError | Error, context: string): never {
  const code = 'code' in error ? (error as PostgrestError).code : undefined
  switch (code) {
    case '23505':
      throw new ApiError('That name is already in use on this board.', code)
    case '23514':
      throw new ApiError('Some details aren’t valid. Check the highlighted fields.', code)
    case '23503':
    case 'P0002':
    case 'PGRST116':
      throw new ApiError('This item no longer exists. Refresh the board to catch up.', code)
    case '42501':
    case 'PGRST301':
    case 'PGRST303':
      throw new ApiError('Your guest session has expired or lost access. Reload to reconnect.', code)
  }
  if (/fetch|network|load failed/i.test(error.message)) {
    throw new ApiError(`${context} Couldn’t reach the server — check your connection.`, code)
  }
  throw new ApiError(`${context} Please try again.`, code)
}

export function createSupabaseApi(client: SupabaseClient): BoardApi {
  return {
    kind: 'supabase',

    async loadBoard() {
      const [tasks, members, labels] = await Promise.all([
        client.from('tasks').select(TASK_COLUMNS).order('created_at').order('id'),
        client.from('team_members').select('id, name, color, created_at').order('created_at'),
        client.from('labels').select('id, name, color, created_at').order('name'),
      ])
      const error = tasks.error ?? members.error ?? labels.error
      if (error) fail(error, 'Couldn’t load your board.')
      return {
        tasks: (tasks.data as TaskRow[]).map((row) => toTask(row)),
        members: (members.data as NamedRow[]).map(toNamed),
        labels: (labels.data as NamedRow[]).map(toNamed),
      }
    },

    async createTask(draft) {
      const { data, error } = await client.rpc('create_task', {
        p_title: draft.title,
        p_description: draft.description,
        p_status: draft.status,
        p_priority: draft.priority,
        p_due_date: draft.dueDate,
        p_assignee_ids: draft.assigneeIds,
        p_label_ids: draft.labelIds,
      })
      if (error) fail(error, 'Couldn’t create the task.')
      const row = (Array.isArray(data) ? data[0] : data) as TaskRow
      // Same transaction inserted exactly these links.
      return toTask(row, [...new Set(draft.assigneeIds)], [...new Set(draft.labelIds)])
    },

    async saveTask(taskId, edits) {
      const { data, error } = await client.rpc('save_task', {
        p_task_id: taskId,
        p_title: edits.title,
        p_description: edits.description,
        p_priority: edits.priority,
        p_due_date: edits.dueDate,
        p_assignee_ids: edits.assigneeIds,
        p_label_ids: edits.labelIds,
      })
      if (error) fail(error, 'Couldn’t save your changes.')
      const row = (Array.isArray(data) ? data[0] : data) as TaskRow
      return toTask(row, [...new Set(edits.assigneeIds)], [...new Set(edits.labelIds)])
    },

    async moveTask(taskId, status) {
      const { data, error } = await client
        .from('tasks')
        .update({ status })
        .eq('id', taskId)
        .select(TASK_COLUMNS)
        .single()
      if (error) fail(error, 'Couldn’t move the task.')
      return toTask(data as TaskRow)
    },

    async deleteTask(taskId) {
      const { error } = await client.from('tasks').delete().eq('id', taskId)
      if (error) fail(error, 'Couldn’t delete the task.')
    },

    async createMember(input) {
      const { data, error } = await client
        .from('team_members')
        .insert({ name: input.name, color: input.color })
        .select('id, name, color, created_at')
        .single()
      if (error) fail(error, 'Couldn’t add the team member.')
      return toNamed(data as NamedRow)
    },


    async deleteMember(memberId) {
      const { error } = await client.from('team_members').delete().eq('id', memberId)
      if (error) fail(error, 'Couldn’t remove the team member.')
    },

    async createLabel(input) {
      const { data, error } = await client
        .from('labels')
        .insert({ name: input.name, color: input.color })
        .select('id, name, color, created_at')
        .single()
      if (error) fail(error, 'Couldn’t create the label.')
      return toNamed(data as NamedRow)
    },


    async deleteLabel(labelId) {
      const { error } = await client.from('labels').delete().eq('id', labelId)
      if (error) fail(error, 'Couldn’t delete the label.')
    },

    async listComments(taskId): Promise<Comment[]> {
      const { data, error } = await client
        .from('comments')
        .select('id, task_id, body, created_at')
        .eq('task_id', taskId)
        .order('created_at')
        .order('id')
      if (error) fail(error, 'Couldn’t load comments.')
      return (data ?? []).map((row) => ({
        id: row.id as string,
        taskId: row.task_id as string,
        body: row.body as string,
        createdAt: row.created_at as string,
      }))
    },

    async addComment(taskId, body) {
      const { data, error } = await client
        .from('comments')
        .insert({ task_id: taskId, body })
        .select('id, task_id, body, created_at')
        .single()
      if (error) fail(error, 'Couldn’t post your comment.')
      return {
        id: data.id as string,
        taskId: data.task_id as string,
        body: data.body as string,
        createdAt: data.created_at as string,
      }
    },

    async listActivity(taskId): Promise<ActivityEvent[]> {
      const { data, error } = await client
        .from('task_activity')
        .select('id, task_id, event_type, from_value, to_value, created_at')
        .eq('task_id', taskId)
        .order('seq')
      if (error) fail(error, 'Couldn’t load activity.')
      return (data ?? []).map((row) => ({
        id: row.id as string,
        taskId: row.task_id as string,
        type: row.event_type as ActivityType,
        fromValue: row.from_value as string | null,
        toValue: row.to_value as string | null,
        createdAt: row.created_at as string,
      }))
    },
  }
}
