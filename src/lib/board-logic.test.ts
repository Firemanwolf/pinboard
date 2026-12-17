import { describe, expect, it } from 'vitest'
import { boardReducer, type BoardState } from '../features/board/useBoardData'
import { addDays, daysBetween, dueLabel, getDueState, localISODate } from './dates'
import { EMPTY_FILTERS, activeFilterCount, filterTasks, isFiltering, matchesFilters, pruneFilters } from './filters'
import { compareTasks, groupByStatus, landingIndex, summarize } from './stats'
import type { Task } from './types'

const TODAY = '2026-12-16'

let seq = 0
function task(overrides: Partial<Task> = {}): Task {
  seq += 1
  return {
    id: `t${String(seq).padStart(3, '0')}`,
    title: `Task ${seq}`,
    description: null,
    status: 'todo',
    priority: 'normal',
    dueDate: null,
    createdAt: `2026-12-01T10:00:${String(seq).padStart(2, '0')}.000Z`,
    updatedAt: `2026-12-01T10:00:${String(seq).padStart(2, '0')}.000Z`,
    assigneeIds: [],
    labelIds: [],
    ...overrides,
  }
}

describe('dates', () => {
  it('uses the local calendar day, not UTC', () => {
    // 23:30 local time must still be "today" locally.
    expect(localISODate(new Date(2026, 11, 16, 23, 30))).toBe('2026-12-16')
    expect(localISODate(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01')
  })

  it('does calendar arithmetic across months, years and DST', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2) // US DST change
    expect(daysBetween('2026-12-16', '2026-12-15')).toBe(-1)
  })

  it('classifies due dates', () => {
    expect(getDueState(null, 'todo', TODAY)).toBe('none')
    expect(getDueState('2026-12-15', 'todo', TODAY)).toBe('overdue')
    expect(getDueState('2026-12-16', 'in_progress', TODAY)).toBe('today')
    expect(getDueState('2026-12-17', 'todo', TODAY)).toBe('soon')
    expect(getDueState('2026-12-18', 'todo', TODAY)).toBe('soon')
    expect(getDueState('2026-12-19', 'todo', TODAY)).toBe('later')
  })

  it('never treats completed tasks as overdue', () => {
    expect(getDueState('2026-12-01', 'done', TODAY)).toBe('complete')
  })

  it('labels urgency in words', () => {
    expect(dueLabel('overdue', '2026-12-10', TODAY)).toBe('Overdue')
    expect(dueLabel('today', TODAY, TODAY)).toBe('Today')
    expect(dueLabel('soon', '2026-12-17', TODAY)).toBe('Tomorrow')
    expect(dueLabel('soon', '2026-12-18', TODAY)).toBe('Due soon')
  })
})

describe('filters', () => {
  const art = 'label-art'
  const bug = 'label-bug'
  const al = 'member-al'
  const jm = 'member-jm'
  const sketch = task({ title: 'Sketch map', priority: 'high', labelIds: [art], assigneeIds: [al] })
  const paint = task({ title: 'Paint skyline', priority: 'high', labelIds: [art], assigneeIds: [jm] })
  const fix = task({ title: 'Fix MAP crash', priority: 'low', labelIds: [bug], assigneeIds: [al] })
  const all = [sketch, paint, fix]

  it('searches titles case-insensitively', () => {
    expect(filterTasks(all, { ...EMPTY_FILTERS, query: '  map ' }).map((t) => t.title)).toEqual([
      'Sketch map',
      'Fix MAP crash',
    ])
  })

  it('matches any value within a category', () => {
    expect(filterTasks(all, { ...EMPTY_FILTERS, priorities: ['high', 'low'] })).toHaveLength(3)
    expect(filterTasks(all, { ...EMPTY_FILTERS, assigneeIds: [jm] })).toEqual([paint])
  })

  it('requires every active category (and the search) to match', () => {
    const f = { query: 'map', priorities: ['high' as const], assigneeIds: [al], labelIds: [art] }
    expect(filterTasks(all, f)).toEqual([sketch])
    expect(matchesFilters(fix, f)).toBe(false)
  })

  it('reports whether filtering is active', () => {
    expect(isFiltering(EMPTY_FILTERS)).toBe(false)
    expect(isFiltering({ ...EMPTY_FILTERS, query: '   ' })).toBe(false)
    expect(activeFilterCount({ ...EMPTY_FILTERS, priorities: ['high'], labelIds: [art, bug] })).toBe(3)
  })

  it('drops filters for deleted members and labels', () => {
    const f = { ...EMPTY_FILTERS, assigneeIds: [al, 'gone'], labelIds: ['gone'] }
    expect(pruneFilters(f, new Set([al]), new Set())).toEqual({ ...EMPTY_FILTERS, assigneeIds: [al] })
    const unchanged = { ...EMPTY_FILTERS, assigneeIds: [al] }
    expect(pruneFilters(unchanged, new Set([al]), new Set())).toBe(unchanged)
  })
})

describe('summary', () => {
  it('counts the handoff scenario: yesterday, today, tomorrow', () => {
    const yesterday = task({ dueDate: '2026-12-15' })
    const tasks = [yesterday, task({ dueDate: TODAY }), task({ dueDate: '2026-12-17' })]
    expect(summarize(tasks, TODAY)).toEqual({ total: 3, done: 0, overdue: 1 })

    const completed = tasks.map((t) => (t.id === yesterday.id ? { ...t, status: 'done' as const } : t))
    expect(summarize(completed, TODAY)).toEqual({ total: 3, done: 1, overdue: 0 })
  })

  it('is independent of filters', () => {
    const tasks = [task({ priority: 'high', dueDate: '2026-12-01' }), task({ priority: 'low' })]
    const visible = filterTasks(tasks, { ...EMPTY_FILTERS, priorities: ['low'] })
    expect(visible).toHaveLength(1)
    expect(summarize(tasks, TODAY)).toEqual({ total: 2, done: 0, overdue: 1 })
  })
})

describe('ordering and drop preview', () => {
  it('sorts deterministically by creation time, then id', () => {
    const a = task({ id: 'b', createdAt: '2026-12-01T00:00:00Z' })
    const b = task({ id: 'a', createdAt: '2026-12-01T00:00:00Z' })
    const c = task({ id: 'c', createdAt: '2026-11-30T00:00:00Z' })
    expect([a, b, c].sort(compareTasks).map((t) => t.id)).toEqual(['c', 'a', 'b'])
  })

  it('groups into the four columns', () => {
    const groups = groupByStatus([task({ status: 'done' }), task(), task({ status: 'in_review' })])
    expect(Object.keys(groups)).toEqual(['todo', 'in_progress', 'in_review', 'done'])
    expect(groups.todo).toHaveLength(1)
    expect(groups.in_progress).toHaveLength(0)
  })

  it('predicts where a moved card will land', () => {
    const older = task({ createdAt: '2026-12-01T00:00:00Z' })
    const newer = task({ createdAt: '2026-12-03T00:00:00Z' })
    const moving = task({ createdAt: '2026-12-02T00:00:00Z', status: 'in_progress' })
    expect(landingIndex([older, newer], moving)).toBe(1)
    expect(landingIndex([], moving)).toBe(0)
    expect(landingIndex([older], moving)).toBe(1)
  })
})

describe('board reducer', () => {
  const base = (): BoardState => ({
    phase: 'ready',
    error: null,
    tasks: [task({ id: 'x', assigneeIds: ['m1', 'm2'], labelIds: ['l1'] })],
    members: [
      { id: 'm1', name: 'Ada', color: '#000000', createdAt: '' },
      { id: 'm2', name: 'Bo', color: '#000000', createdAt: '' },
    ],
    labels: [{ id: 'l1', name: 'Bug', color: '#000000', createdAt: '' }],
  })

  it('moves optimistically and can roll back', () => {
    const moved = boardReducer(base(), { type: 'taskStatus', id: 'x', status: 'done' })
    expect(moved.tasks[0].status).toBe('done')
    const rolledBack = boardReducer(moved, { type: 'taskStatus', id: 'x', status: 'todo' })
    expect(rolledBack.tasks[0].status).toBe('todo')
  })

  it('unassigns and unlabels when members or labels are removed', () => {
    let s = boardReducer(base(), { type: 'memberRemoved', id: 'm1' })
    s = boardReducer(s, { type: 'labelRemoved', id: 'l1' })
    expect(s.tasks[0].assigneeIds).toEqual(['m2'])
    expect(s.tasks[0].labelIds).toEqual([])
    expect(s.members.map((m) => m.id)).toEqual(['m2'])
  })

  it('never keeps the previous board while reloading or after a failure', () => {
    expect(boardReducer(base(), { type: 'loading' }).tasks).toEqual([])
    const failed = boardReducer(base(), { type: 'failed', error: 'nope' })
    expect(failed).toMatchObject({ phase: 'error', error: 'nope', tasks: [] })
  })
})
