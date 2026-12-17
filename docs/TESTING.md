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

## Against the real Supabase project

| Check | Status |
| --- | --- |
| API script with two anonymous guests (22 checks): B reads none of A’s rows in all 7 tables; B can’t update, delete, `save_task`, comment on, label, assign or forge A’s data; history is read-only; signed-out requests get nothing; test rows cleaned up | Pass |
| Fresh browser opens a board without any login; reload keeps the same guest and tasks | Pass (local dev server) |
| Two guests in separate browser storage (`localhost` vs `127.0.0.1`): each sees only its own tasks and team | Pass (local dev server) |
| Create with inline label + teammate, drag to another column, comment, activity timeline, delete task / teammate / label | Pass (local dev server) |
| Production URL (`pinboard-zeta-two.vercel.app`) opens without any login, auto-creates a guest, no console errors | Pass |
| Create (High, due tomorrow) → drag to In Progress → reload on the production URL: same guest, task still in In Progress, activity shows Created + Moved | Pass |
| Second guest on another Vercel origin of the same deployment sees an empty board, not the first guest’s task | Pass |
| Production bundle is built with the project URL and publishable key and contains no secret key | Pass |
| DevTools “Offline” during a drag → rollback + Retry | Pending (verified with simulated failures in preview mode) |
| Repository contains no `.env.local`, secret or service-role key | Pass |
