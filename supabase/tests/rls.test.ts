/**
 * Runs the real migration inside PGlite (Postgres compiled to WASM) on top of
 * a small stub of Supabase's auth schema, then exercises it as two separate
 * guests through the `authenticated` role, exactly as PostgREST would.
 * No admin session is used for any isolation assertion.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const here = (file: string) => fileURLToPath(new URL(file, import.meta.url))
const stubSql = readFileSync(here('./supabase-stub.sql'), 'utf8')
const migrationSql = readFileSync(
  here('../migrations/20261216000000_pinboard_schema.sql'),
  'utf8',
)

const GUEST_A = '11111111-1111-4111-8111-111111111111'
const GUEST_B = '22222222-2222-4222-8222-222222222222'

type Row = Record<string, unknown>

let db: PGlite

/** Run one statement as a guest (or as an anonymous, signed-out caller). */
async function as<T extends Row = Row>(
  uid: string | null,
  sql: string,
  params: unknown[] = [],
) {
  return db.transaction(async (tx) => {
    await tx.query(`set local role ${uid ? 'authenticated' : 'anon'}`)
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify(uid ? { sub: uid, role: 'authenticated' } : { role: 'anon' }),
    ])
    return tx.query<T>(sql, params)
  })
}

async function createTask(uid: string, title: string, extra: Partial<Record<string, unknown>> = {}) {
  const res = await as<{ id: string; user_id: string; status: string }>(
    uid,
    `select * from public.create_task(p_title => $1, p_status => $2, p_priority => $3,
       p_due_date => $4, p_assignee_ids => $5, p_label_ids => $6)`,
    [
      title,
      extra.status ?? 'todo',
      extra.priority ?? 'normal',
      extra.due_date ?? null,
      extra.assignees ?? [],
      extra.labels ?? [],
    ],
  )
  return res.rows[0]
}

async function activity(uid: string, taskId: string) {
  const res = await as<{ event_type: string; from_value: string | null; to_value: string | null }>(
    uid,
    'select event_type, from_value, to_value from public.task_activity where task_id = $1 order by seq',
    [taskId],
  )
  return res.rows
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(stubSql)
  await db.exec(migrationSql)
  await db.query('insert into auth.users (id) values ($1), ($2)', [GUEST_A, GUEST_B])
})

describe('guest isolation (RLS + grants + composite keys)', () => {
  let taskA: string
  let memberA: string
  let labelA: string

  beforeAll(async () => {
    const member = await as<{ id: string }>(
      GUEST_A,
      `insert into public.team_members (name, color) values ('Ada', '#5B3CC4') returning id`,
    )
    memberA = member.rows[0].id
    const label = await as<{ id: string }>(
      GUEST_A,
      `insert into public.labels (name, color) values ('Bug', '#B42D25') returning id`,
    )
    labelA = label.rows[0].id
    const task = await createTask(GUEST_A, 'A private task', {
      assignees: [memberA],
      labels: [labelA],
    })
    taskA = task.id
    expect(task.user_id).toBe(GUEST_A)
    await as(GUEST_A, `insert into public.comments (task_id, body) values ($1, 'A only')`, [taskA])
  })

  it('stamps new rows with the caller as owner', async () => {
    const res = await as<{ user_id: string }>(GUEST_A, 'select user_id from public.tasks')
    expect(res.rows).toEqual([{ user_id: GUEST_A }])
  })

  it('B cannot read anything A owns', async () => {
    for (const table of [
      'tasks',
      'team_members',
      'labels',
      'task_assignees',
      'task_labels',
      'comments',
      'task_activity',
    ]) {
      const res = await as(GUEST_B, `select * from public.${table}`)
      expect(res.rows, table).toHaveLength(0)
    }
    const direct = await as(GUEST_B, 'select * from public.tasks where id = $1', [taskA])
    expect(direct.rows).toHaveLength(0)
  })

  it('B cannot update, move or delete A’s task', async () => {
    const upd = await as(GUEST_B, `update public.tasks set status = 'done', title = 'pwned' where id = $1`, [taskA])
    expect(upd.affectedRows).toBe(0)
    const del = await as(GUEST_B, 'delete from public.tasks where id = $1', [taskA])
    expect(del.affectedRows).toBe(0)
    await expect(
      as(GUEST_B, `select * from public.save_task($1, 'pwned', null, 'high', null, '{}', '{}')`, [taskA]),
    ).rejects.toThrow(/Task not found/)

    const still = await as<{ title: string; status: string }>(
      GUEST_A,
      'select title, status from public.tasks where id = $1',
      [taskA],
    )
    expect(still.rows[0]).toEqual({ title: 'A private task', status: 'todo' })
  })

  it('B cannot create rows owned by A', async () => {
    await expect(
      as(GUEST_B, `insert into public.tasks (user_id, title) values ($1, 'sneaky')`, [GUEST_A]),
    ).rejects.toThrow(/permission denied/)
    await expect(
      as(GUEST_B, `update public.tasks set user_id = $1`, [GUEST_B]),
    ).rejects.toThrow(/permission denied/)
  })

  it('B cannot attach A’s member or label, even to B’s own task', async () => {
    const taskB = await createTask(GUEST_B, 'B task')
    await expect(
      as(GUEST_B, 'insert into public.task_assignees (task_id, member_id) values ($1, $2)', [taskB.id, memberA]),
    ).rejects.toThrow(/foreign key/)
    await expect(
      as(GUEST_B, 'insert into public.task_labels (task_id, label_id) values ($1, $2)', [taskB.id, labelA]),
    ).rejects.toThrow(/foreign key/)
    await expect(createTask(GUEST_B, 'B task 2', { assignees: [memberA] })).rejects.toThrow(/foreign key/)

    const memberB = await as<{ id: string }>(
      GUEST_B,
      `insert into public.team_members (name) values ('Bo') returning id`,
    )
    await expect(
      as(GUEST_B, 'insert into public.task_assignees (task_id, member_id) values ($1, $2)', [taskA, memberB.rows[0].id]),
    ).rejects.toThrow(/foreign key/)
  })

  it('B cannot comment on A’s task or read its history', async () => {
    await expect(
      as(GUEST_B, `insert into public.comments (task_id, body) values ($1, 'hi')`, [taskA]),
    ).rejects.toThrow(/foreign key/)
    const hist = await as(GUEST_B, 'select * from public.task_activity where task_id = $1', [taskA])
    expect(hist.rows).toHaveLength(0)
    const aComments = await as(GUEST_A, 'select body from public.comments where task_id = $1', [taskA])
    expect(aComments.rows).toEqual([{ body: 'A only' }])
  })

  it('history is read-only to clients', async () => {
    await expect(
      as(GUEST_A, `insert into public.task_activity (user_id, task_id, event_type) values ($1, $2, 'created')`, [GUEST_A, taskA]),
    ).rejects.toThrow(/permission denied/)
    await expect(
      as(GUEST_A, 'delete from public.task_activity where task_id = $1', [taskA]),
    ).rejects.toThrow(/permission denied/)
  })

  it('signed-out callers get nothing', async () => {
    await expect(as(null, 'select * from public.tasks')).rejects.toThrow(/permission denied/)
    await expect(
      as(null, `select * from public.create_task('x')`),
    ).rejects.toThrow(/permission denied/)
  })
})

describe('validation', () => {
  it('rejects blank titles and unknown statuses', async () => {
    await expect(createTask(GUEST_A, '   ')).rejects.toThrow(/check constraint/)
    await expect(createTask(GUEST_A, 'x', { status: 'archived' })).rejects.toThrow(/check constraint/)
    await expect(createTask(GUEST_A, 'x', { priority: 'urgent' })).rejects.toThrow(/check constraint/)
  })

  it('trims titles and blank descriptions', async () => {
    const res = await as<{ title: string; description: string | null }>(
      GUEST_A,
      `select title, description from public.create_task('  Tidy up  ', '   ')`,
    )
    expect(res.rows[0]).toEqual({ title: 'Tidy up', description: null })
  })

  it('keeps label names unique per guest, ignoring case', async () => {
    await as(GUEST_A, `insert into public.labels (name) values ('Design')`)
    await expect(
      as(GUEST_A, `insert into public.labels (name) values ('design ')`),
    ).rejects.toThrow(/duplicate key/)
    // …but another guest can have their own "Design"
    await as(GUEST_B, `insert into public.labels (name) values ('Design')`)
  })
})

describe('activity log', () => {
  it('records creation, moves and edits once each, with before/after values', async () => {
    const t = await createTask(GUEST_A, 'Sketch map')
    await as(GUEST_A, `update public.tasks set status = 'in_progress' where id = $1`, [t.id])
    await as(
      GUEST_A,
      `select * from public.save_task($1, 'Sketch world map', 'Rough pass', 'high', '2026-12-20', '{}', '{}')`,
      [t.id],
    )
    expect(await activity(GUEST_A, t.id)).toEqual([
      { event_type: 'created', from_value: null, to_value: 'todo' },
      { event_type: 'moved', from_value: 'todo', to_value: 'in_progress' },
      { event_type: 'renamed', from_value: 'Sketch map', to_value: 'Sketch world map' },
      { event_type: 'description', from_value: null, to_value: 'Rough pass' },
      { event_type: 'priority', from_value: 'normal', to_value: 'high' },
      { event_type: 'due_date', from_value: null, to_value: '2026-12-20' },
    ])
  })

  it('leaves no event for unchanged saves or same-status moves', async () => {
    const t = await createTask(GUEST_A, 'Paint skyline')
    await as(GUEST_A, `update public.tasks set status = 'todo' where id = $1`, [t.id])
    await as(GUEST_A, `select * from public.save_task($1, 'Paint skyline', null, 'normal', null, '{}', '{}')`, [t.id])
    expect(await activity(GUEST_A, t.id)).toHaveLength(1)
  })

  it('leaves no phantom event when a change fails', async () => {
    const t = await createTask(GUEST_A, 'Review icons')
    await expect(
      as(GUEST_A, `update public.tasks set status = 'nope' where id = $1`, [t.id]),
    ).rejects.toThrow()
    await expect(
      as(GUEST_A, `select * from public.save_task($1, '   ', null, 'normal', null, '{}', '{}')`, [t.id]),
    ).rejects.toThrow()
    expect(await activity(GUEST_A, t.id)).toEqual([
      { event_type: 'created', from_value: null, to_value: 'todo' },
    ])
  })

  it('records assignment and label changes by name, and only the differences', async () => {
    const m1 = (await as<{ id: string }>(GUEST_A, `insert into public.team_members (name) values ('Jo') returning id`)).rows[0].id
    const m2 = (await as<{ id: string }>(GUEST_A, `insert into public.team_members (name) values ('Lu') returning id`)).rows[0].id
    const l1 = (await as<{ id: string }>(GUEST_A, `insert into public.labels (name) values ('Art') returning id`)).rows[0].id

    const t = await createTask(GUEST_A, 'Ship', { assignees: [m1] })
    // keep m1, add m2, add label
    await as(GUEST_A, `select * from public.save_task($1, 'Ship', null, 'normal', null, $2, $3)`, [t.id, [m1, m2], [l1]])
    // drop m1, drop label
    await as(GUEST_A, `select * from public.save_task($1, 'Ship', null, 'normal', null, $2, '{}')`, [t.id, [m2]])

    const events = (await activity(GUEST_A, t.id)).map((e) => `${e.event_type}:${e.to_value}`)
    expect(events).toEqual([
      'created:todo',
      'assigned:Jo',
      'assigned:Lu',
      'labeled:Art',
      'unassigned:Jo',
      'unlabeled:Art',
    ])
  })

  it('deleting members, labels and tasks cascades cleanly', async () => {
    const m = (await as<{ id: string }>(GUEST_A, `insert into public.team_members (name) values ('Temp') returning id`)).rows[0].id
    const l = (await as<{ id: string }>(GUEST_A, `insert into public.labels (name) values ('Temp') returning id`)).rows[0].id
    const t = await createTask(GUEST_A, 'Doomed', { assignees: [m], labels: [l] })
    await as(GUEST_A, `insert into public.comments (task_id, body) values ($1, 'bye')`, [t.id])

    await as(GUEST_A, 'delete from public.team_members where id = $1', [m])
    await as(GUEST_A, 'delete from public.labels where id = $1', [l])
    const left = await as(GUEST_A, 'select * from public.task_assignees where task_id = $1', [t.id])
    expect(left.rows).toHaveLength(0)

    const del = await as(GUEST_A, 'delete from public.tasks where id = $1', [t.id])
    expect(del.affectedRows).toBe(1)
    expect(await activity(GUEST_A, t.id)).toHaveLength(0)
  })
})
