# Pinboard

A calm, private Kanban board. Open it, add a task, drag it across **To Do → In Progress → In Review → Done**, refresh, and it is still there — no sign-up. Every visitor gets their own anonymous guest account, and Postgres Row Level Security guarantees nobody else can read or change their board.

**Live demo:** https://pinboard-zeta-two.vercel.app

**Stack:** React 19 · TypeScript · Vite · dnd kit · Supabase (Postgres, Auth, RLS) · plain CSS with design tokens · Lucide icons · Vitest + PGlite.

---

## Features

**Core**
- Four colour-coded columns with live counts and a roomy drop area, even when empty.
- Create tasks from the header (lands in To Do) or from any column (pre-selects that column). Title is required and trimmed; description, priority, due date, assignees and labels are optional.
- Drag and drop with mouse, touch (press and hold) or keyboard (focus the grip, <kbd>Space</kbd>, arrow keys, <kbd>Space</kbd>). Every card also has a **Move to…** menu.
- Moves are optimistic: the card lands immediately, a toast confirms it with **Undo**, and if the save fails the card goes back and the toast offers **Retry**.
- Guest accounts via Supabase anonymous sign-in; the session is restored on reload and a new guest is created only when none exists.
- Loading skeletons, a distinct first-visit empty state, “No matches” states, and recoverable errors everywhere (sign-in, board load, saves, comments, activity).

**Advanced (all seven from the brief)**
1. **Team & assignees** — build a private roster (name + avatar colour) from **Team** or straight from a task; assign several people per task; initials show on cards.
2. **Comments** — task drawer → Comments tab; oldest first with timestamps; stored in a `comments` table; the draft survives a failed post.
3. **Activity log** — database triggers record creation, moves, renames, description/priority/due-date changes, (un)assignments and (un)labelling with before/after values, e.g. “Moved from To Do → In Progress · 2 hours ago”. Failed or no-op changes record nothing.
4. **Labels** — create coloured labels inline, attach several per task, delete them from the label picker, filter by them. Names are unique per guest (case-insensitive).
5. **Due-date indicators** — *Overdue* (red), *Today* (amber), *Tomorrow / Due soon* (yellow), otherwise a short date. Completed tasks never count as overdue. Dates are calendar dates in the guest’s local time zone.
6. **Search & filters** — case-insensitive title search (<kbd>/</kbd> to focus), plus priority, assignee and label filters. Any value within a category, all categories together. Applied filters show as removable chips with a match count and **Clear all**.
7. **Board summary** — total, done and overdue counts for the whole board in the header; they stay stable while filtering.

**Also:** a right-side task drawer (full-screen sheet on phones) with Save/Cancel always visible, unsaved-change protection, Escape to close and focus returned to the card; responsive layout with horizontal snap-scrolling columns on small screens; reduced-motion support; screen-reader announcements for drags.

---

## Run it locally

Requirements: Node 20+ and npm.

```bash
npm install
cp .env.example .env.local   # then fill in the two values below
npm run dev                  # http://localhost:5173
```

### 1. Create the Supabase project (free tier)

1. Create a project at [supabase.com](https://supabase.com/dashboard).
2. **Authentication → Sign In / Providers →** enable **Allow anonymous sign-ins**.
3. **SQL Editor →** paste and run [`supabase/migrations/20261216000000_pinboard_schema.sql`](supabase/migrations/20261216000000_pinboard_schema.sql) (or `supabase db push` with the Supabase CLI).
4. **Project Settings → API Keys:** copy the project URL and the **publishable** key (`sb_publishable_…`, or the legacy `anon` key) into `.env.local`:

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

> Only the browser-safe publishable/anon key belongs in the frontend. Never use the secret or `service_role` key. `.env.local` is git-ignored.

### 2. Optional: UI preview without Supabase

```bash
npm run dev:preview
```

Runs the same UI against an in-browser store (`src/data/memoryApi.ts`) that mirrors the database rules. It is clearly labelled **Preview** in the header and is never used when Supabase is configured. Append `?fail=move` (or `load`, `create`, `save`, `comment`…) to the URL to rehearse error states, or call `pinboardPreview.failNext('move')` in the console.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server against Supabase |
| `npm run dev:preview` | Dev server against the local preview store |
| `npm test` | Unit tests + database tests |
| `npm run lint` | ESLint (incl. React hooks rules) |
| `npm run build` | Type-check and production build to `dist/` |

---

## Deploy (Vercel, free tier)

1. Push this repository to GitHub.
2. In Vercel: **Add New → Project →** import the repo. Framework preset **Vite** is detected (build `npm run build`, output `dist`).
3. Add the environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, then deploy.
4. Open the production URL in a private window: you should land on an empty board without any login.

Netlify and Cloudflare Pages work the same way (build `npm run build`, publish `dist`).

---

## How it is built

```
src/
  lib/            types, constants, date/filter/summary logic (pure, unit-tested), Supabase client + guest session
  data/           BoardApi interface · Supabase implementation · local preview implementation
  features/
    session/      GuestGate: restore-or-create the anonymous session before anything renders
    board/        BoardScreen (state, drag & drop), Column, TaskCard, TopBar, BoardToolbar (search/filters/team)
    tasks/        CreateTaskDialog, TaskDrawer, shared fields, comments + activity timeline
  components/     Modal (native <dialog>), Popover (native popover API), Toaster, Avatar, LabelChip, artwork
  styles/         design tokens + base styles
supabase/
  migrations/     the full schema: tables, RLS policies, grants, triggers, RPCs
  tests/          runs the real migration in PGlite and checks isolation as two guests
```

**Data flow.** `GuestGate` waits for a session, then `useBoardData` loads tasks, team members and labels in parallel. Moves update local state first and roll back on failure (with a per-task token so a stale response never overwrites a newer move). Creates and edits wait for the server so the UI never shows unsaved data. Multi-table saves (a task plus its assignees and labels) run in one Postgres transaction via the `create_task` / `save_task` RPCs.

**Security model.**
- RLS is enabled on **every** table; each policy checks `(select auth.uid()) = user_id`, with `WITH CHECK` on inserts and updates.
- `anon` gets no table access at all; `authenticated` gets only the operations the UI needs, with column-level `INSERT`/`UPDATE` grants so clients can’t write `user_id` or timestamps.
- Child rows use composite foreign keys `(user_id, task_id)`, `(user_id, member_id)`, `(user_id, label_id)`, so a guest can’t attach another guest’s label or teammate even with a guessed id.
- The activity log is written only by `SECURITY DEFINER` triggers (in a non-exposed `private` schema, `search_path = ''`) and is read-only to clients.
- RPCs are `SECURITY INVOKER`, so they run under the caller’s RLS.

**Design.** Warm dotted canvas, ink text, one violet for actions, a small golden sun mark, and one tinted tray per column (peach, lavender, blue, sage). Colour always supplements text. System font stack; 32 px board title, 14.5 px card titles, 12–13 px metadata. Native `<dialog>` and the Popover API give focus trapping, Escape handling and top-layer rendering without a UI library.

---

## Tests

```bash
npm test
```

- `src/lib/board-logic.test.ts` — due-date rules (local calendar, DST, month/year boundaries), filters (case-insensitive search, any-within/all-across), summary counts (the “yesterday / today / tomorrow → 3 total, 0 done, 1 overdue” scenario and its completion), drop-position prediction, and reducer rollback.
- `supabase/tests/rls.test.ts` — applies the real migration to PGlite (Postgres in WASM) on a stub of Supabase’s auth schema, then acts as two guests through the `authenticated` role: B cannot read, update, move, delete, comment on, attach to or read the history of A’s data; anonymous callers get nothing; validation, unique labels, and activity events (once per change, none for failed or no-op saves, cascades clean).

Manual checks against a real Supabase project (two browser profiles, failed-network rollback, phone width) are listed in [`docs/TESTING.md`](docs/TESTING.md).

---

## Trade-offs and next steps

- **Guest access is per browser.** Clearing site data or switching devices starts a new board. Next: let a guest upgrade to email/OAuth with `linkIdentity` so the same user id keeps its data.
- **No manual ordering inside a column.** Cards sort by creation time so the result is deterministic; a fractional `position` column would allow reordering.
- **Updates on drop, not live.** Supabase Realtime on `tasks` would sync multiple tabs/devices.
- **Anonymous-user hygiene.** Production should add CAPTCHA (Turnstile) on anonymous sign-in and a scheduled cleanup of stale anonymous users.
- **Team members are labels for people,** not invitations — assigning never grants access. Real collaboration would need shared boards and membership tables.
- **End-to-end tests.** Behaviour was verified in a real browser by hand; Playwright tests against a disposable Supabase project would automate it.
