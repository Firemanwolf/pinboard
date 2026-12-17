# Verification checklist

Status key: **Pass** = verified · **Pending** = needs the real Supabase project / deployment · **Auto** = covered by `npm test`.

## Automated

| Check | Status |
| --- | --- |
| `npm run lint` clean | Pass |
| `npm run build` (type-check + bundle) | Pass |
| Unit tests: dates, filters, summary counts, drop position, reducer rollback (18) | Auto · Pass |
| Database tests on the real migration in PGlite (16): two-guest isolation for every table, no cross-guest links, read-only history, anonymous callers blocked, validation, activity events | Auto · Pass |
| Negative control: with RLS disabled on `tasks`, guest B sees A’s row (proves the isolation test is meaningful) | Pass |

## In the browser (local preview store, desktop + 375 px phone)

| Check | Status |
| --- | --- |
| First visit: four trays, illustration + “Add your first task” in To Do, quiet drop areas elsewhere | Pass |
| Loading skeleton while the board loads; load failure shows a recoverable error with no stale data | Pass |
| Empty-title validation; Ctrl+Enter creates; column-specific creation pre-selects the column | Pass |
| Labels and teammates created inline from the task form, auto-selected, distinct colours | Pass |
| Card shows title, two labels + “+N”, due badge, priority cue, description icon, assignee initials | Pass |
| Summary: yesterday/today/tomorrow tasks → 3 / 0 done / 1 overdue; drag yesterday’s to Done → 3 / 1 / 0 | Pass |
| Real pointer drag into an empty column; toast with Undo | Pass |
| Keyboard drag (Space, →, Space) with drop outline, highlighted tray and screen-reader announcement | Pass |
| Simulated failed move → card returns, error toast with Retry → Retry succeeds | Pass |
| Drawer: comment posted with timestamp; edits + Save; Escape with unsaved edits asks to discard; activity timeline lists each change once and nothing for the failed move; focus returns to the card | Pass |
| Search (case-insensitive) + assignee filter; chips, match count, “No matches”, Clear filters | Pass |
| Creating a task hidden by filters shows a confirmation with “Clear filters” | Pass |
| Reload keeps everything | Pass |
| Phone width: stacked summary, snap-scrolling columns with the next one peeking, always-visible grip + move button, full-screen drawer | Pass |
| Production build without env vars shows the “Connect Supabase” setup screen | Pass |

## Against the real Supabase project (to do after setup)

| Check | Status |
| --- | --- |
| Fresh private window opens a board without any login; reload keeps the same guest and tasks | Pending |
| Two browser profiles A and B: each sees only its own tasks, team and labels | Pending |
| Create → move → reload on the production URL | Pending |
| DevTools “Offline” during a drag → rollback + Retry | Pending |
| Repository contains no `.env.local`, secret or service-role key | Pending (checked locally before commit) |
