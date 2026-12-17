import {
  defaultDropAnimationSideEffects,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type DropAnimation,
} from '@dnd-kit/core'
import { CloudOff, RotateCcw, SearchX } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useToast } from '../../components/Toaster'
import type { BoardApi } from '../../data/api'
import { COLUMNS, STATUS_TITLES, isStatus } from '../../lib/constants'
import { EMPTY_FILTERS, filterTasks, isFiltering, matchesFilters, pruneFilters, type BoardFilters } from '../../lib/filters'
import { groupByStatus, landingIndex, summarize } from '../../lib/stats'
import type { Status, Task } from '../../lib/types'
import { useToday } from '../../lib/useToday'
import { CreateTaskDialog } from '../tasks/CreateTaskDialog'
import { TaskDrawer } from '../tasks/TaskDrawer'
import { BoardToolbar } from './BoardToolbar'
import { Column } from './Column'
import { buildAnnouncements, columnCollision, columnKeyboardCoordinates, screenReaderInstructions } from './dnd'
import { TaskCard, TaskCardPreview } from './TaskCard'
import { TopBar, type GuestInfo } from './TopBar'
import { useBoardData } from './useBoardData'
import './Board.css'

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const settleBack: DropAnimation = {
  duration: 220,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: '0.38' } } }),
}

export function BoardScreen({ api, guest }: { api: BoardApi; guest: GuestInfo }) {
  const board = useBoardData(api)
  const { state } = board
  const toast = useToast()
  const today = useToday()

  const [rawFilters, setFilters] = useState<BoardFilters>(EMPTY_FILTERS)
  const [createIn, setCreateIn] = useState<Status | null>(null)
  const [openTaskId, setOpenTaskId] = useState<string | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [overStatus, setOverStatus] = useState<Status | null>(null)
  const [activeHeight, setActiveHeight] = useState(72)
  const ignoreClicksUntil = useRef(0)
  const highlightTimer = useRef<number | undefined>(undefined)

  const ready = state.phase === 'ready'
  const { tasks, members, labels } = state

  // Filters never point at members/labels that were deleted.
  const filters = useMemo(
    () => pruneFilters(rawFilters, new Set(members.map((m) => m.id)), new Set(labels.map((l) => l.id))),
    [rawFilters, members, labels],
  )
  const filtering = isFiltering(filters)
  const membersById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members])
  const labelsById = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels])
  const allByStatus = useMemo(() => groupByStatus(tasks), [tasks])
  const visible = useMemo(() => filterTasks(tasks, filters), [tasks, filters])
  const visibleByStatus = useMemo(() => groupByStatus(visible), [visible])
  const summary = useMemo(() => (ready ? summarize(tasks, today) : null), [ready, tasks, today])

  const getTask = (id: string) => tasks.find((t) => t.id === id)

  const highlight = useCallback((taskId: string) => {
    window.clearTimeout(highlightTimer.current)
    setHighlightId(taskId)
    highlightTimer.current = window.setTimeout(() => setHighlightId(null), 1000)
  }, [])
  useEffect(() => () => window.clearTimeout(highlightTimer.current), [])

  const { moveTask } = board
  /** Move with text feedback: Undo on success, Retry after a rollback. */
  const handleMove = useMemo(() => {
    const run = async (taskId: string, status: Status): Promise<void> => {
      const result = await moveTask(taskId, status)
      if (result.outcome === 'moved') {
        highlight(taskId)
        toast.show({
          tone: 'success',
          title: `Moved to ${STATUS_TITLES[status]}`,
          description: `“${result.task.title}” was in ${STATUS_TITLES[result.from]}.`,
          action: { label: 'Undo', onClick: () => void run(taskId, result.from) },
        })
      } else if (result.outcome === 'failed') {
        toast.show({
          tone: 'error',
          title: `Couldn’t move “${result.task.title}”`,
          description: `${result.error} It’s back in ${STATUS_TITLES[result.from]}.`,
          action: { label: 'Retry', onClick: () => void run(taskId, status) },
        })
      }
    }
    return run
  }, [highlight, moveTask, toast])

  const openTask = useCallback((taskId: string) => setOpenTaskId(taskId), [])
  const shouldIgnoreClick = useCallback(() => Date.now() < ignoreClicksUntil.current, [])

  /* ---------------- Drag and drop ---------------- */

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: columnKeyboardCoordinates }),
  )
  const announcements = useMemo(() => buildAnnouncements((id) => tasks.find((t) => t.id === id)), [tasks])

  const onDragStart = ({ active }: DragStartEvent) => {
    const task = getTask(String(active.id))
    setActiveId(String(active.id))
    setOverStatus(task?.status ?? null)
    setActiveHeight(active.rect.current.initial?.height ?? 72)
    navigator.vibrate?.(8)
  }
  const onDragOver = ({ over }: DragOverEvent) => {
    setOverStatus(over && isStatus(over.id) ? over.id : null)
  }
  const resetDrag = () => {
    setActiveId(null)
    setOverStatus(null)
    ignoreClicksUntil.current = Date.now() + 250
  }
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    resetDrag()
    const task = getTask(String(active.id))
    if (!task || !over || !isStatus(over.id) || over.id === task.status) return
    void handleMove(task.id, over.id)
  }

  const activeTask = activeId ? getTask(activeId) : undefined
  const movingToNewColumn = Boolean(activeTask && overStatus && overStatus !== activeTask.status)

  /* ---------------- Creation ---------------- */

  const onCreated = (task: Task) => {
    setCreateIn(null)
    if (matchesFilters(task, filters)) {
      highlight(task.id)
      toast.show({ tone: 'success', title: 'Task created', description: `“${task.title}” is in ${STATUS_TITLES[task.status]}.` })
    } else {
      toast.show({
        tone: 'neutral',
        title: 'Task created, but hidden by your filters',
        description: `“${task.title}” is in ${STATUS_TITLES[task.status]}.`,
        action: {
          label: 'Clear filters',
          onClick: () => {
            setFilters(EMPTY_FILTERS)
            highlight(task.id)
          },
        },
        duration: 8000,
      })
    }
  }

  const openTaskObj = openTaskId ? tasks.find((t) => t.id === openTaskId) : undefined

  /* ---------------- Render ---------------- */

  let content
  if (state.phase === 'loading') {
    content = <BoardSkeleton />
  } else if (state.phase === 'error') {
    content = (
      <div className="board-message" role="alert">
        <div className="board-message__card">
          <span className="board-message__icon board-message__icon--error" aria-hidden="true">
            <CloudOff size={22} />
          </span>
          <h2 className="board-message__title">We couldn’t load your board</h2>
          <p className="board-message__text">{state.error} Your tasks are safe — nothing was changed.</p>
          <button type="button" className="btn btn--primary" onClick={board.reload}>
            <RotateCcw size={16} aria-hidden="true" />
            Try again
          </button>
        </div>
      </div>
    )
  } else {
    content = (
      <DndContext
        sensors={sensors}
        collisionDetection={columnCollision}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={resetDrag}
        accessibility={{ announcements, screenReaderInstructions }}
        autoScroll={{ threshold: { x: 0.18, y: 0.2 } }}
      >
        {filtering && visible.length === 0 && (
          <div className="no-results" role="status">
            <SearchX size={18} aria-hidden="true" />
            <span>No tasks match these filters.</span>
            <button type="button" className="btn btn--sm btn--secondary" onClick={() => setFilters(EMPTY_FILTERS)}>
              Clear filters
            </button>
          </div>
        )}
        <div className="board" aria-label="Task board">
          {COLUMNS.map((column) => {
            const columnTasks = visibleByStatus[column.status]
            const showLanding = movingToNewColumn && activeTask && overStatus === column.status
            return (
              <Column
                key={column.status}
                column={column}
                tasks={columnTasks}
                total={allByStatus[column.status].length}
                filtering={filtering}
                boardEmpty={tasks.length === 0}
                landing={
                  showLanding ? { index: landingIndex(columnTasks, activeTask), height: activeHeight } : null
                }
                onAdd={() => setCreateIn(column.status)}
                renderCard={(task) => (
                  <TaskCard
                    task={task}
                    membersById={membersById}
                    labelsById={labelsById}
                    today={today}
                    onOpen={openTask}
                    onMove={handleMove}
                    highlighted={highlightId === task.id}
                    shouldIgnoreClick={shouldIgnoreClick}
                  />
                )}
              />
            )
          })}
        </div>
        <DragOverlay dropAnimation={movingToNewColumn || prefersReducedMotion() ? null : settleBack}>
          {activeTask ? (
            <TaskCardPreview task={activeTask} membersById={membersById} labelsById={labelsById} today={today} />
          ) : null}
        </DragOverlay>
      </DndContext>
    )
  }

  return (
    <div className="app">
      <TopBar summary={summary} guest={guest} onNewTask={() => setCreateIn('todo')} canCreate={ready} />
      <main className="board-page" aria-busy={state.phase === 'loading'}>
        <BoardToolbar
          filters={filters}
          onFiltersChange={setFilters}
          members={members}
          labels={labels}
          resultCount={visible.length}
          disabled={!ready}
          onCreateMember={board.createMember}
          onDeleteMember={board.deleteMember}
        />
        {content}
      </main>

      {createIn && (
        <CreateTaskDialog
          initialStatus={createIn}
          members={members}
          labels={labels}
          today={today}
          createTask={board.createTask}
          createMember={board.createMember}
          createLabel={board.createLabel}
          deleteLabel={board.deleteLabel}
          onCreated={onCreated}
          onClose={() => setCreateIn(null)}
        />
      )}

      {openTaskObj && (
        <TaskDrawer
          key={openTaskObj.id}
          task={openTaskObj}
          members={members}
          labels={labels}
          today={today}
          api={api}
          moveTask={board.moveTask}
          saveTask={board.saveTask}
          deleteTask={board.deleteTask}
          createMember={board.createMember}
          createLabel={board.createLabel}
          deleteLabel={board.deleteLabel}
          onDeleted={(task) => {
            setOpenTaskId(null)
            toast.show({ title: 'Task deleted', description: `“${task.title}” and its history were removed.` })
          }}
          onClose={() => setOpenTaskId(null)}
        />
      )}
    </div>
  )
}

function BoardSkeleton() {
  return (
    <div className="board board--loading" aria-hidden="true">
      {COLUMNS.map((c, i) => (
        <div key={c.status} className="column skeleton-column" style={{ background: `var(--tray-${c.status})` }}>
          <div className="skeleton-column__head">
            <span className="skeleton-bar skeleton-bar--title" />
          </div>
          <div className="skeleton-column__body">
            {Array.from({ length: 3 - (i % 2) }, (_, j) => (
              <div key={j} className="skeleton-card">
                <span className="skeleton-bar" style={{ width: `${70 - j * 12}%` }} />
                <span className="skeleton-bar skeleton-bar--short" />
              </div>
            ))}
          </div>
        </div>
      ))}
      <span className="sr-only">Loading your board…</span>
    </div>
  )
}
