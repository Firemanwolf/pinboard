import { FlaskConical, Plus, ShieldCheck, UserRound } from 'lucide-react'
import { useState } from 'react'
import { SunMark } from '../../components/Artwork'
import { Popover } from '../../components/Popover'
import type { BoardSummary } from '../../lib/stats'
import './TopBar.css'

export interface GuestInfo {
  mode: 'supabase' | 'memory'
  userId: string
  startFresh: () => void
}

interface TopBarProps {
  summary: BoardSummary | null
  guest: GuestInfo
  onNewTask: () => void
  canCreate: boolean
}

export function TopBar({ summary, guest, onNewTask, canCreate }: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar__brand">
        <SunMark />
        <span className="topbar__name">Pinboard</span>
      </div>

      <dl className="stats" aria-label="Board summary">
        <Stat value={summary?.total} label={summary?.total === 1 ? 'task' : 'tasks'} />
        <Stat value={summary?.done} label="done" tone="done" />
        <Stat value={summary?.overdue} label="overdue" tone={summary && summary.overdue > 0 ? 'overdue' : undefined} />
      </dl>

      <div className="topbar__actions">
        <GuestMenu guest={guest} />
        <button
          type="button"
          className="btn btn--primary topbar__new"
          onClick={onNewTask}
          disabled={!canCreate}
          aria-label="New task"
        >
          <Plus size={17} strokeWidth={2.4} aria-hidden="true" />
          <span>New task</span>
        </button>
      </div>
    </header>
  )
}

function Stat({ value, label, tone }: { value: number | undefined; label: string; tone?: 'done' | 'overdue' }) {
  return (
    <div className={`stat${tone ? ` stat--${tone}` : ''}`}>
      <dt className="sr-only">{label}</dt>
      <dd>
        <span className="stat__value">{value ?? '–'}</span>
        <span className="stat__label" aria-hidden="true">
          {label}
        </span>
      </dd>
    </div>
  )
}

function GuestMenu({ guest }: { guest: GuestInfo }) {
  const [confirming, setConfirming] = useState(false)
  const preview = guest.mode === 'memory'
  return (
    <Popover
      label="Guest account"
      align="end"
      className="guest-panel"
      onOpenChange={(open) => {
        if (!open) setConfirming(false)
      }}
      trigger={(p) => (
        <button type="button" className={`guest-chip${preview ? ' guest-chip--preview' : ''}`} {...p}>
          {preview ? <FlaskConical size={15} aria-hidden="true" /> : <UserRound size={15} aria-hidden="true" />}
          <span>{preview ? 'Preview' : 'Guest'}</span>
        </button>
      )}
    >
      <div className="guest-panel__body">
        <div className="guest-panel__icon" aria-hidden="true">
          {preview ? <FlaskConical size={18} /> : <ShieldCheck size={18} />}
        </div>
        {preview ? (
          <>
            <p className="guest-panel__title">Local preview mode</p>
            <p className="guest-panel__text">
              Supabase isn’t connected in this build, so tasks are kept in this browser only. Set
              <code> VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> to use the real database.
            </p>
          </>
        ) : (
          <>
            <p className="guest-panel__title">You’re using a private guest board</p>
            <p className="guest-panel__text">
              No sign-up needed. Your tasks are saved to an anonymous guest account that only this browser can open.
              Clearing site data or switching devices starts a new, empty board.
            </p>
            <p className="guest-panel__id">
              Guest ID <code>{guest.userId.slice(0, 8)}</code>
            </p>
          </>
        )}
      </div>
      <div className="guest-panel__footer">
        {confirming ? (
          <div className="guest-panel__confirm" role="group" aria-label="Confirm starting a new board">
            <p>
              {preview
                ? 'This clears every task in this preview.'
                : 'You’ll lose access to this board for good. Continue?'}
            </p>
            <div className="guest-panel__confirm-actions">
              <button type="button" className="btn btn--sm btn--ghost" onClick={() => setConfirming(false)}>
                Keep this board
              </button>
              <button type="button" className="btn btn--sm btn--danger" onClick={guest.startFresh}>
                Start new board
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn--sm btn--danger-ghost" onClick={() => setConfirming(true)}>
            Start a new empty board…
          </button>
        )}
      </div>
    </Popover>
  )
}
