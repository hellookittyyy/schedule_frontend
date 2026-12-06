# 0003 — P0: admin login, checked moves in the grid, why a lesson is unplaced

| | |
|---|---|
| Status | Phases 1–2 implemented on `p0-fixes` (2026-12-06). Phase 3 not started. |
| Baseline | frontend `86173f8` (`main`, not pushed); branch `remove-test-checklist` (`5c9a52c`) is one commit ahead and unmerged. New branch `p0-fixes` from `main`. |
| Lead plan | Backend [`schedule_backend/docs/plans/0003-p0-access-and-lesson-integrity.md`](../../../schedule_backend/docs/plans/0003-p0-access-and-lesson-integrity.md). Findings, decisions and the API contract live there; this plan covers only the frontend side. |
| Scope | `assets/js/api.js`, new `assets/js/auth.js`, `assets/js/auth-boot.js` and `admin/login/`, the `<head>` of every admin page, `assets/js/shell.js`, `admin/schedule/schedule.js`, `assets/js/checks.js`, `admin/semesters/semester.js`, `tests/`, `docs/regression-checklist.md`. The public page `index.html` must behave exactly as today. |
| Out of scope | Roles beyond staff, a teacher cabinet, any visual redesign. |

## 1. Goal

- **Phase 1:** only a signed-in staff user can open `/admin/` and write; the public page needs no login.
- **Phase 2:** while dragging a lesson the grid shows which slots are free, which break a constraint and which are impossible; a refused move says why.
- **Phase 3:** the preflight reports infeasible data before generation, and an unplaced lesson explains why it is unplaced.

## 2. Facts (checked in code, 2026-12-06)

- `apiRequest` (`assets/js/api.js:9-55`) is the one seam for every call; it sends no credentials and already keeps `err.status` and `err.data` from JSON errors.
- Every admin page loads `theme-boot.js` in `<head>` and `api.js`, `ui.js`, `shell.js` at the end of `<body>` (e.g. `admin/index.html:7`, `:24-27`).
- `UI.dnd` already supports `canDrop(card, zone)`, which marks the zone `.is-conflict` and refuses the drop (`assets/js/ui.js:249-290`). `schedule.js` does not pass it (`admin/schedule/schedule.js:44-48`).
- `moveLesson` sends `PATCH {time_slot}` and on success keeps the old room in local state (`schedule.js:333-345`). With the backend change the server may pick a new room, so local state must come from the response.
- The room drawer lists every room (`schedule.js:356-358`), regardless of type, size or whether it is free.
- The preflight already warns «Планів без відповідної аудиторії» (`assets/js/checks.js:105`) but has no load-versus-slots check.
- `tests/fake-api.js` replaces `window.apiRequest`, so page tests never see the header logic; `api.js` itself needs its own test with a stubbed `fetch`.

## 3. Decisions

1. Token in `localStorage` under `schedule.auth` (`{token, username}`), sent as `Authorization: Token …` by `apiRequest` whenever present. Risk accepted in the backend plan §8.
2. **Guard in two steps.** `assets/js/auth-boot.js` in the `<head>` of every admin page, beside `theme-boot.js`: no stored token → `location.replace('/admin/login/?next=…')` before anything paints. Then any 401 from `apiRequest` on an `/admin/` page clears the token and redirects the same way (the token was revoked or the user lost staff). On the public page a 401 never redirects.
3. `/admin/login/` is a standalone Mosaic page without the shell menu: username, password, «Увійти», Ukrainian error from `detail`, a 429 message («Забагато спроб, спробуйте за хвилину»). After login it goes to `next` (only same-origin `/admin/…` paths are accepted) or `/admin/`.
4. The shell top bar shows the username and «Вийти» (`POST /auth/logout/`, then clear and redirect).
5. **Grid during a drag:** on `dragstart` the page requests `GET /lessons/{id}/slots/` once and paints each cell: `ok` → normal drop target, `constraint` → droppable with a warning tint and a tooltip listing the reasons, `conflict` → `.is-conflict` via `canDrop`. Until the answer arrives every cell is droppable (the server still checks). An answer for a drag that has ended is dropped.
6. **Drop on a `constraint` cell** → `UI.confirmInline` with the reasons and «Перемістити все одно»; yes → `PATCH {time_slot, confirm_constraints: true}`. 409 `lesson_conflict` on any drop → the card goes back, the toast lists the reasons from `violations`.
7. After every successful PATCH the lesson in local state is replaced by the response body (time, room, details).
8. The room drawer lists only rooms the server reports as fitting for the lesson's current slot, plus the current one; a 409 shows the reasons inline.
9. The lesson drawer of an unplaced lesson gets «Чому не розміщено»: the `summary` of `/lessons/{id}/slots/`, sorted, in words («Викладач зайнятий: 72 з 72 слотів», «Немає аудиторії потрібного типу й місткості»).
10. The preflight adds the backend `issues` from `/semesters/{id}/feasibility/` as **blocking** items in `Checks.preflight`, so «Згенерувати» stays disabled until the data can be satisfied. `no_room` replaces the client-side `plans-without-room` warning, which becomes redundant.

## 4. Phases

### Phase 1 — Login and guard (1 day)

- `auth.js` (`Auth.get/set/clear/logout`), `auth-boot.js`, `api.js` header + 401 rule, `admin/login/`, shell user block, `<head>` include on every admin page, `version-assets.py`.
- Tests: `api.js` with a stubbed `fetch` (header sent when a token exists; 401 on an admin path clears and redirects; 401 on `/` does not); login page with FakeApi (success, 400, 429, unsafe `next`).
- Regression checklist: sign-in, sign-out, expired token, public page with and without a token.
- **Done when:** with the local backend from backend phase 1, an anonymous visit to `/admin/teachers/` lands on the login page; after login all admin pages work; the public page works signed out.

### Phase 1 — executable tasks

Backend phase 1 is done (`schedule_backend` branch `p0-fixes`, `f9de0e0`): `POST /auth/login/` → `200 {token, user:{id,username,is_staff}}` | `400 {detail, code:"invalid_credentials"}` | `403 {detail, code:"not_staff"}` | `429`; `POST /auth/logout/` → 204; `GET /auth/me/`; any write without a staff token → 401 `{detail, code:"not_authenticated"}`.

Baseline on `p0-fixes`: `py scripts/run-tests.py` → `PASS 30/30`.

**Verify command** (repo root): `py scripts/version-assets.py --check && py scripts/run-tests.py` — both exit 0, tests `PASS n/n` with n > 30.

**Rules:** classic scripts (no modules, no build), `'use strict'` IIFE style like `assets/js/ui.js`; UI text Ukrainian; colours only via `tokens.css` variables; no emoji. Do not touch `index.html` (public page), `js/public.js`, `design/`, or any admin page logic other than what is listed. After any `.js`/`.css` change run `py scripts/version-assets.py` (rewrites `?v=` hashes) and include the rewritten HTML files in the commit. Commit by explicit path, conventional commits, **no `Co-Authored-By` or other attribution lines**. Never push.

#### T1 — `assets/js/auth.js` (new) — `window.Auth`

```
KEY = 'schedule.auth'
Auth.get()            -> {token, username} | null   // JSON.parse in try/catch; anything without a string token -> null
Auth.set(obj)         -> stores {token, username}
Auth.clear()          -> removes KEY
Auth.token()          -> string | null
Auth.isAdminPath(p)   -> p (default location.pathname) starts with '/admin/' and does NOT start with '/admin/login/'
Auth.loginUrl(next)   -> '/admin/login/?next=' + encodeURIComponent(next)   // next defaults to location.pathname + location.search
Auth.safeNext(next)   -> next if typeof string, starts with '/admin/', does not start with '//' or '/admin/login', contains no '\\' and no ':'; else '/admin/'
Auth.redirectToLogin()-> location.replace(Auth.loginUrl())     // tests overwrite this property with a spy
Auth.logout()         -> async: try { await apiRequest('/auth/logout/', 'POST') } catch (_) {}; Auth.clear(); Auth.go('/admin/login/')
Auth.go(url)          -> location.replace(url)                 // tests overwrite this property with a spy
```
All internal calls go through `Auth.<name>` (not closure-local functions), so tests can stub `redirectToLogin` and `go`.

#### T2 — `assets/js/auth-boot.js` (new)

Self-contained (does not need `auth.js`), runs in `<head>`: reads `localStorage['schedule.auth']`, parses it in try/catch; if the path starts with `/admin/`, is not under `/admin/login/`, and there is no string `token` → `location.replace('/admin/login/?next=' + encodeURIComponent(location.pathname + location.search))`. Nothing else.

#### T3 — `assets/js/api.js`

- In `apiRequest`, after building `options`: `var auth = window.Auth && window.Auth.get(); if (auth && auth.token) options.headers.Authorization = 'Token ' + auth.token;`
- In the `!response.ok` branch, before throwing: `if (response.status === 401 && window.Auth && window.Auth.isAdminPath()) { window.Auth.clear(); window.Auth.redirectToLogin(); }` — then throw the same error as today.
- Nothing else changes. The public page does not load `auth.js`, so it never sends a header or redirects.

#### T4 — include on every admin page

In `admin/index.html` and the ten `admin/<section>/index.html` (constraints, groups, rooms, schedule, semesters, streams, study-plans, subjects, tasks, teachers):
- `<script src="/assets/js/auth-boot.js"></script>` on the line right after the `theme-boot.js` script in `<head>`;
- `<script src="/assets/js/auth.js"></script>` on the line right before the `api.js` script at the end of `<body>`.
Then `py scripts/version-assets.py` adds the hashes.

#### T5 — login page `admin/login/index.html`, `admin/login/login.js`, `assets/css/pages/login.css` (all new)

- HTML `<head>` like `admin/index.html` (theme-boot, fonts, tokens/base/components CSS, plus `pages/login.css`), **no** `auth-boot.js`, no shell, no `#sidebar-container`. Title «Вхід — Адмін панель».
- Body: a centred `.card` (max-width 360px) with heading «Вхід до адмін-панелі», `<form id="loginForm" novalidate>` with two `.field`s (`<label for="lg-user">Логін</label>` + `<input class="input" id="lg-user" name="username" autocomplete="username" required>`; «Пароль», `id="lg-pass"`, `type="password"`, `autocomplete="current-password"`), an error line `<p id="lg-error" class="hint" role="alert" hidden>` styled with `color: var(--high)`, and `<button type="submit" class="btn btn-primary btn-block">Увійти</button>`. Scripts at the end of `<body>`: `auth.js`, `api.js`, `ui.js`, `login.js`.
- `login.js` exposes `window.LoginPage`:
  - `LoginPage.nextFrom(search)` → `Auth.safeNext(new URLSearchParams(search).get('next'))`.
  - `LoginPage.attempt(username, password)` → Promise of `{ok: true}` or `{ok: false, message}`. Empty username or password → `{ok:false, message:'Введіть логін і пароль'}` without a request. Else `apiRequest('/auth/login/', 'POST', {username, password})`; on success `Auth.set({token: data.token, username: data.user.username})` → `{ok:true}`. On error: `err.status === 429` → «Забагато спроб, спробуйте за хвилину»; `err.status === 0` → «Немає зв'язку з сервером»; otherwise `(err.data && err.data.detail) || err.message`.
  - On load, only if `#loginForm` exists: if `Auth.token()` already exists → `Auth.go(LoginPage.nextFrom(location.search))`. Submit handler: `preventDefault`, disable the button while waiting, call `attempt`; ok → `Auth.go(LoginPage.nextFrom(location.search))`; else show the message in `#lg-error` (unhide) and re-enable. Focus `#lg-user` on load.
- `login.css`: page layout only (centre the card vertically and horizontally on `var(--bg)`, spacing between fields). Colours only from `tokens.css` variables.

#### T6 — shell user block (`assets/js/shell.js`, `assets/css/shell.css`)

- In `topHtml()`, inside `.sh-actions` after the theme button: when `window.Auth && Auth.get()`, add `<span class="sh-account">` + escaped username + `</span><button type="button" class="btn btn-ghost btn-sm sh-logout">Вийти</button>`. Use the existing `esc()`.
- In `render()`, after the theme button wiring: if `.sh-logout` exists, its click → `Auth.logout()`.
- `shell.css`: `.sh-account{font-size:13px;color:var(--muted);max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}` (the design mockups keep `.sh-user` for the sidebar block).

#### T7 — tests (`tests/auth.test.js`, `tests/api.test.js`, `tests/login.test.js` new; `tests/index.html`)

- `tests/index.html`: add `<script src="/assets/js/auth.js"></script>` before `api.js`; add `/admin/login/login.js` after `master-detail.js`; add the three test files after `fake-api.test.js`. Run `version-assets.py`.
- Every test that touches storage saves `localStorage.getItem('schedule.auth')` first and restores it in `finally`; every stub of `window.fetch`, `Auth.redirectToLogin`, `Auth.go`, `Auth.isAdminPath` is restored in `finally`.
- `auth.test.js`: get/set/clear round trip; corrupt JSON → `null`; `isAdminPath` for `/admin/`, `/admin/rooms/` (true), `/admin/login/`, `/`, `/tests/` (false); `safeNext` accepts `/admin/rooms/?id=3`, rejects `//evil.com`, `https://evil.com`, `/admin/login/`, `/\\evil`, `null`, `/index.html` (→ `/admin/`); `loginUrl('/admin/rooms/?x=1')` encodes.
- `api.test.js` — call the **real** function via `window.Api.request` (FakeApi replaces only `window.apiRequest`); stub `window.fetch` to record the request and return `new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}})`:
  1. token stored → request has header `Authorization: Token abc`;
  2. no token → no `Authorization` header;
  3. 401 with `Auth.isAdminPath` stubbed to `() => true` → `Auth.redirectToLogin` called once, storage cleared, promise rejects with `status 401`;
  4. 401 with `isAdminPath` → false → no redirect, token kept, still rejects.
- `login.test.js` with `FakeApi` (see `tests/fake-api.js` for the route API): success stores token+username and returns `{ok:true}`; 400 with `data.detail` → that message; 429 → the throttle message; empty password → no request made; `nextFrom('?next=%2Fadmin%2Frooms%2F')` → `/admin/rooms/`, `nextFrom('?next=https%3A%2F%2Fevil.com')` → `/admin/`, `nextFrom('')` → `/admin/`. To make a route fail, register a handler function that throws an `Error` with `.status` and `.data` set (FakeApi turns it into a rejection).

#### T8 — docs (`docs/regression-checklist.md`, `CLAUDE.md`)

- Checklist: new section «Вхід — /admin/login/» before «Каркас»: anonymous visit to `/admin/teachers/` lands on the login page with `next`; wrong password shows «Невірний логін або пароль»; 11 quick wrong attempts show the 429 message; login returns to `next`; top bar shows the username and «Вийти»; «Вийти» returns to the login page and `/admin/` then redirects again; a token deleted on the server (logout in another tab) → the next save redirects to login; the public page `/` works with and without a stored token.
- `CLAUDE.md`: under «Run locally» one bullet: the admin needs a local staff user from the backend (`manage.py createsuperuser` in `../schedule_backend`); the token lives in `localStorage['schedule.auth']`. Fix the «Checking changes» line «There are no automated tests» → automated tests run with `py scripts/run-tests.py`, plus the manual checklist. Status line of this plan → «Phase 1 implemented on `p0-fixes`».

**Order and commits:** T1+T2+T3 (`feat(auth): ...`), T4+T5+T6 (`feat(admin): ...`), T7 (`test(auth): ...`), T8 (`docs: ...`). T7 may run in parallel with T4–T6 once T1–T3 exist.

### Phase 2 — Checked moves (1–1½ days)

- Decisions 5–8 in `schedule.js`; styles for the warning tint in `pages/schedule.css` from `tokens.css` colours only, checked in both themes and for contrast as in plan 0001 §2.2.
- Tests with FakeApi: cells painted from a `/slots/` answer; stale answer ignored; constraint drop asks and resends with the flag; 409 reverts and shows reasons; room taken from the response.
- **Done when:** dragging a lesson on the local semester 4 shows red cells where its teacher or group is busy, and a forced drop onto one is refused with the reason.

### Phase 2 — executable tasks

Backend phase 2 is done (`schedule_backend` `p0-fixes`, `cd759e2`):
- `PATCH /lessons/{id}/` with `time_slot` and/or `room` → `200` full lesson (`id, is_locked, time_slot, study_plan, room, time_slot_details, study_plan_details, room_details`); the server keeps the current room if it fits, else picks one.
- Refusals are `409 {detail, code, violations:[{code, level, detail}]}`; `detail` is all reasons joined with `; ` (so `err.message` from `apiRequest` already reads well). `code` is `lesson_conflict` (always refused), `constraint_violation` (resend with `confirm_constraints: true` to force) or `lesson_locked`.
- `GET /lessons/{id}/slots/` → `{lesson, locked, slots:[{slot, status:'ok'|'constraint'|'conflict', room, codes:[…]}], summary:{code:n}}`, public, ~50 ms.
- Violation codes: `teacher_busy, group_busy, stream_busy, room_busy, room_type, room_capacity, no_room, day_off, time_block, max_daily, exam_per_day, chain_order, daily_balance, slot_unavailable, slot_other_semester`.

Baseline on `p0-fixes` `f3c5c2f`: `py scripts/run-tests.py` → `PASS 44/44`.

**Verify command:** `py scripts/version-assets.py --check && py scripts/run-tests.py` — both exit 0, `PASS n/n` with n > 44.

**Rules:** same as phase 1 (classic `'use strict'` IIFE scripts, Ukrainian UI text, colours only from `tokens.css`, no emoji, run `version-assets.py` and commit the rewritten HTML, explicit-path commits, conventional commits, **no `Co-Authored-By` or other attribution lines**, never push). `schedule.js` is not unit-testable (it runs `init` on load), so all logic goes in the new `moves.js`; `schedule.js` only wires it.

**Deviation from decision 8 (recorded here):** `/slots/` reports one room per slot, not every fitting room, so the room drawer keeps listing all rooms; the server now refuses a room that does not fit and the drawer shows the reasons inline. A filtered list needs a backend route and is out of this phase.

#### T1 — `admin/schedule/moves.js` (new) — `window.ScheduleMoves`

IIFE, uses only `window.apiRequest` (looked up at call time, so FakeApi works) and `UI.confirmInline`. Exports:
- `LABELS`: code → short Ukrainian text: `teacher_busy` «Викладач зайнятий», `group_busy` «Група зайнята», `stream_busy` «Потік зайнятий», `room_busy` «Аудиторія зайнята», `room_type` «Аудиторія не того типу», `room_capacity` «Аудиторія замала», `no_room` «Немає вільної аудиторії потрібного типу й місткості», `day_off` «Вихідний день», `time_block` «Заблокований час», `max_daily` «Перевищено ліміт пар на день», `exam_per_day` «Цього дня вже є екзамен», `chain_order` «Порушено порядок пар у ланцюжку», `daily_balance` «Нерівномірне навантаження», `slot_unavailable` «Слот неактивний», `slot_other_semester` «Слот іншого семестру».
- `labels(codes)` → array of texts; unknown code → the code itself; non-array → `[]`.
- `reasons(err)` → if `err.data.violations` is an array: each `v.detail || label(v.code)`; else `[err.message || 'Не вдалося перемістити']`.
- `errorCode(err)` → `err.data.code` when `err.status === 409` and `err.data` is an object, else `null`.
- `createTracker(onChange)` → `{start(lessonId), end(), status(slotId), active()}`:
  - `start`: increments an internal token, clears the map, marks active, calls `onChange()`, then `apiRequest('/lessons/' + id + '/slots/')`. On success, **only if the token is unchanged and still active**, stores `{status, room, codes}` keyed by `String(slot)` and calls `onChange()`. On failure: `console.warn`, map stays empty (every cell stays droppable; the server still checks).
  - `end`: increments the token, marks inactive, clears the map, calls `onChange()`.
  - `status(slotId)` → the entry for `String(slotId)` or `null`.
- `paint(grid, tracker)`: for every `.cell[data-slot-id]` in `grid`: remove classes `sch-warn`, `sch-no` and any `title` it set earlier (mark cells it titled with `data-move-title`; remove both). Then for each with an entry: `constraint` → add `sch-warn`, `title` = `labels(codes).join('; ')`; `conflict` → add `sch-no`, same title. `ok` → nothing. `grid` null → no-op.
- `drop({lessonId, slotId, info, confirmEl})` → Promise resolving to the updated lesson (the PATCH response) or rejecting with an `Error` whose message is `reasons(err).join('; ')` (keep `.status`/`.data` from the original error):
  1. `info && info.status === 'constraint'` → go straight to confirm with `labels(info.codes)`.
  2. Otherwise `PATCH /lessons/{id}/` with `{time_slot: slotId}`. On `409` with `errorCode === 'constraint_violation'` → confirm with `reasons(err)`. Any other error → reject.
  3. Confirm: `UI.confirmInline(confirmEl, {warning: 'Порушено обмеження: ' + reasons.join('; '), question: 'Перемістити заняття?', yes: 'Перемістити все одно', no: 'Скасувати', onYes, onNo})`. `onYes` sends `PATCH {time_slot: slotId, confirm_constraints: true}`, settles the drop promise with its result, and itself returns a promise that always resolves (so the confirm row closes either way). `onNo` → reject with `Error('Переміщення скасовано')` and `cancelled = true`.
  4. Only one confirm at a time: if a previous drop is still waiting on its confirm, reject that one as cancelled before opening the new one.

#### T2 — `assets/js/ui.js` — `confirmInline` gets `onNo`

In `cancel()` (used by «Ні» and Escape), after `finish()`: `if (opts.onNo) opts.onNo();`. Update the comment above `confirmInline` if there is one. Nothing else in `ui.js` changes.

#### T3 — `admin/schedule/index.html`, `admin/schedule/schedule.js`

- `index.html`: after `#genConfirm` add `<div class="danger sch-gen-confirm" id="moveConfirm"></div>`; add `<script src="moves.js"></script>` before `schedule.js` (version-assets adds the hash).
- `schedule.js`:
  - module-level `const moveTracker = ScheduleMoves.createTracker(() => ScheduleMoves.paint($('scheduleGrid'), moveTracker));`
  - In `init`, before `UI.dnd`: `layout.addEventListener('dragstart', e => { const c = e.target.closest && e.target.closest('.ls'); if (c && !c.classList.contains('is-locked')) moveTracker.start(+c.dataset.id); });` and `layout.addEventListener('dragend', () => moveTracker.end());`
  - `UI.dnd` options: `canDrop: (card, zone) => { if (!zone.dataset.slotId || zone.contains(card)) return true; const s = moveTracker.status(zone.dataset.slotId); return !(s && s.status === 'conflict'); }` and `onDrop: (card, zone) => dropLesson(+card.dataset.id, zone.dataset.slotId ? +zone.dataset.slotId : null)`.
  - Replace `moveLesson` with `dropLesson(id, slotId)`: missing lesson → throw `Error('Заняття не знайдено')`; locked → throw `Error('Заняття закріплене')`; read `info = slotId ? moveTracker.status(slotId) : null` **synchronously** (before returning: `dragend` clears the tracker right after the drop); return `ScheduleMoves.drop({lessonId: id, slotId, info, confirmEl: $('moveConfirm')}).then(applyLesson, err => { if (err && err.cancelled) { renderLessons(); return; } throw err; })`. (A rejection makes `UI.dnd` put the card back and toast `err.message`, which is now the reasons.)
  - New `applyLesson(updated)`: replace the entry with the same `id` in `lessons` by `updated`, then `renderLessons()`.
  - Room drawer (`openLesson`): add `<div class="sch-room-err" id="drRoomErr" role="alert" hidden></div>` under the help text. Unplaced lesson (`!lesson.time_slot`) → select disabled, help «Спершу розмістіть заняття в сітці.», save disabled. On save success → `applyLesson(response)` instead of patching fields by hand. On error → `#drRoomErr` shows `ScheduleMoves.reasons(error).join('; ')`, unhidden; save re-enabled; keep no toast for 409, keep the existing toast for other errors.
  - Lock toggle: on success use the response via `applyLesson` too (keep the optimistic flip and the rollback on error).

#### T4 — `assets/css/pages/schedule.css`

- `.wk .cell.sch-warn{background:color-mix(in srgb,var(--mid) 16%,var(--surface));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--mid) 55%,transparent)}`
- `.wk .cell.sch-no{background:color-mix(in srgb,var(--high) 10%,var(--surface))}`
- `.wk .cell.sch-no.is-conflict{box-shadow:inset 0 0 0 2px var(--high)}`
- `.sch-room-err{margin-top:6px;font-size:12.5px;color:var(--high)}`
Only `tokens.css` variables; no new colours.

#### T5 — tests (`tests/moves.test.js` new, `tests/ui.test.js`, `tests/index.html`)

- `tests/index.html`: add `<script src="/admin/schedule/moves.js"></script>` after `login.js`, and `moves.test.js` after `login.test.js`; run `version-assets.py`.
- Every test: `FakeApi.reset(); FakeApi.install();` at start and `FakeApi.reset()` in `finally`; any DOM it appends is removed in `finally`. A failing route = handler that throws an `Error` with `.status = 409` and `.data = {detail, code, violations:[…]}`.
- `moves.test.js`:
  1. `labels(['teacher_busy','xyz'])` → `['Викладач зайнятий','xyz']`; `reasons` with and without `data.violations`; `errorCode` for 409 vs 400.
  2. Tracker: `start(7)` calls `GET /lessons/7/slots/`; after it resolves `status(5).status === 'conflict'` and `onChange` was called; `status(999) === null`.
  3. Stale answer: route with `FakeApi.defer()`; `start(7)`, `end()`, then resolve → `status(5) === null`. Also `start(7)` then `start(8)`, resolve the first one only → map stays empty.
  4. `paint`: a detached grid with three `.cell[data-slot-id]` (ok, constraint, conflict) → classes `sch-warn` / `sch-no` and titles with labels; after `end()` + `paint` the classes and titles are gone; a cell with its own pre-existing `title` but no `data-move-title` keeps it.
  5. `drop` on ok info → exactly one `PATCH /lessons/7/` with body `{time_slot: 5}`; resolves to the route's response object.
  6. `drop` with `info.status === 'constraint'` → no PATCH yet, `confirmEl` has class `is-confirm` and the warning text contains «Вихідний день»; click the `.btn-danger` → one PATCH with `{time_slot: 5, confirm_constraints: true}`; resolves.
  7. Unknown info, server answers 409 `constraint_violation` → confirm opens; click yes → second PATCH carries the flag; resolves.
  8. 409 `lesson_conflict` → rejects, message contains the violation `detail`, confirm never opened (`confirmEl` has no `is-confirm`), one PATCH only.
  9. Cancel: constraint info, click the `.btn-ghost` → rejects with `cancelled === true`, zero PATCH calls.
- `ui.test.js`: `confirmInline` with `onNo`: clicking «Ні» calls it once; Escape calls it once; clicking yes does not call it.

#### T6 — docs (`docs/regression-checklist.md`, this plan)

- Checklist, schedule section: dragging a lesson tints cells (amber = breaks a constraint, red = impossible, tooltip lists reasons); drop on red is refused; drop on amber asks «Перемістити все одно» and moves on yes, puts the card back on «Скасувати»; a move the server refuses puts the card back and the toast names the reasons; after a move the card shows the room the server picked; the room drawer shows a refused room's reasons inline; unplaced lesson's room select is disabled.
- Status line of this plan → «Phases 1–2 implemented on `p0-fixes`».

**Order and commits:** T1+T2 (`feat(schedule): checked moves module ...`), T3+T4 (`feat(schedule): paint drag targets, confirm constraint moves ...`), T5 (`test(schedule): ...`), T6 (`docs: ...`). T5 can start once T1+T2 exist.

### Phase 3 — Feasibility and «Чому не розміщено» (½–1 day)

- Decisions 9–10 in `checks.js`, `semester.js`, `schedule.js`; `checks.test.js` for the new blocking items.
- **Done when:** on the local DB semester 1 shows two `teacher_overload` blockers (К, Д) and semester 4 shows `no_room` for group 2.4's labs; an unplaced 2.4 lab explains itself in the drawer.

### Phase 3 — executable tasks

Backend phase 3 (`schedule_backend` `p0-fixes`, plan §6c): `GET /semesters/{id}/feasibility/` → `{semester, issues:[{code, severity:'block'|'warn', entity:{type, id, name}, detail, numbers}]}`. Codes: `teacher_overload` (block, numbers `{demand, capacity}`), `group_overload` (block, same), `no_room` (block, `{audience, largest}`, entity type `plan`), `room_type_overload` (warn, `{demand, capacity}`). `POST /generate-schedule/` responses carry the same `issues`. `GET /lessons/{id}/slots/` (phase 2) gives `slots[].status` and `summary {code: n}`.

Baseline on `p0-fixes` `2fec542`: `PASS 56/56`.

**Verify command:** `py scripts/version-assets.py --check && py scripts/run-tests.py` — both exit 0, `PASS n/n` with n > 56.

**Rules:** same as phase 2. Do not touch `index.html`, `js/public.js`, `design/`.

#### T1 — `assets/js/checks.js` — feasibility in the preflight

- `data()`: add an eighth request `get('/semesters/' + key + '/feasibility/')` wrapped so it never rejects: `.then(function (r) { return { issues: (r && r.issues) || [] }; }, function (err) { return { error: err }; })`; store as `d.feasibility`.
- `evaluate()`:
  - `d.feasibility` **undefined** (old fixtures, old backend shape) → behaviour exactly as today.
  - `d.feasibility.error` → as today, plus one `warn` check `{id: 'feasibility', title: 'Не вдалося перевірити навантаження: ' + UI.errorText(err), items: []}`.
  - `d.feasibility.issues` (array) → **drop** the client-side `plans-without-room` check (the server's `no_room` replaces it; `teacher-not-on-subject` stays) and add, in this order, one check per code that has issues:
    - `feas-teacher-overload` block, title `'Викладачам не вистачає слотів: ' + n`, action `{label: 'Плани', href: '/admin/study-plans/?semester=' + sid}`;
    - `feas-group-overload` block, `'Групам не вистачає слотів: ' + n`, same action;
    - `feas-no-room` block, `'Планів без аудиторії потрібного типу й місткості: ' + n`, action `{label: 'Аудиторії', href: '/admin/rooms/'}`;
    - `feas-room-type-overload` warn, `'Аудиторій потрібного типу замало на всі заняття: ' + n`, action Аудиторії.
    Items: `{id: entity.id, label, detail: issue.detail}` with short labels: overloads `name + ' (' + demand + ' занять на ' + capacity + ' слотів)'`; `no_room` `name + ' (' + audience + ' місць, найбільша ' + largest + ')'`.
    If there are no `block`/`warn` issues at all, add one `ok` check `{id: 'feasibility', title: 'Навантаження вміщується в розклад, аудиторії є для всіх планів'}` (so the passed-check count stays the same as with `plans-without-room`).
- Nothing else changes; `run`, `summary`, `isBlocked`, `readiness`, `stages` pick the new checks up as they are. (So generation from both pages is blocked while the server reports a `block` issue — decision 10.)

#### T2 — `admin/schedule/moves.js` + `admin/schedule/schedule.js` — «Чому не розміщено»

- `ScheduleMoves.why(report)` (pure): input is the `/slots/` answer; returns `{total, free, reasons:[{code, label, count}]}` where `total = report.slots.length`, `free` = slots with status `ok`, `reasons` from `report.summary` sorted by count desc, then code; `label` from `LABELS`. Missing/empty report → `{total: 0, free: 0, reasons: []}`.
- `openLesson`: for an unplaced lesson (`!lesson.time_slot`) add, after the `<dl>`, a section `<div class="sch-why" id="drWhy"><h3 class="sch-why-title">Чому не розміщено</h3><div class="sch-why-body"></div></div>`. Body starts with `UI.state(body, 'loading', {text: 'Перевіряємо слоти…'})`, then `apiRequest('/lessons/' + id + '/slots/')`:
  - `free > 0` → first line «Вільних слотів: {free} з {total}. Перетягніть заняття в сітку.»;
  - `free === 0` → first line «Немає жодного вільного слоту з {total}.»;
  - then a `<ul class="sch-why-list">` with one `<li>` per reason: `label + ': ' + count + ' з ' + total + ' слотів'`.
  - Error → `UI.state(body, 'error', {text: 'Не вдалося перевірити слоти'})`. If the drawer was closed meanwhile (body no longer in the document), do nothing.
- Generation result (`runGeneration` in `schedule.js`): after the logs, if `data.issues` has items, append to the log box a blank line, `'Причини:'`, then `'• ' + issue.detail` per issue.

#### T3 — `admin/semesters/semester.js` — issues after generation

In the generate success branch: when `data.issues` has any `block` items, the toast becomes `'… не розміщено: ' + miss + '. Причина: ' + first block issue detail` (+ `' та ще ' + (k - 1)` when there are more). Keep `console.log` of the logs. Nothing else changes.

#### T4 — styles (`assets/css/pages/schedule.css`)

`.sch-why{margin:0 0 20px;padding:12px 14px;border:1px solid var(--line);border-radius:var(--radius-sm);background:var(--surface-2)}`, `.sch-why-title{margin:0 0 6px;font-size:13.5px;font-weight:600}`, `.sch-why-list{margin:6px 0 0;padding-left:18px;font-size:13px;color:var(--muted)}`. Tokens only.

#### T5 — tests (`tests/checks.test.js`, `tests/moves.test.js`)

- `checks.test.js` (use the existing `checksFixture`):
  1. no `feasibility` key → `plans-without-room` still present, no `feas-*`/`feasibility` checks;
  2. `feasibility: {issues: []}` → no `plans-without-room`, one `ok` `feasibility` check; total count equals case 1's;
  3. issues with two `teacher_overload` + one `no_room` + one `room_type_overload` → `feas-teacher-overload` block with 2 items and label `'К (160 занять на 72 слотів)'`, `feas-no-room` block, `feas-room-type-overload` warn; `Checks.isBlocked` true; `readiness(...).capped` behaves as for other blockers;
  4. `feasibility: {error: Object.assign(new Error('x'), {status: 500})}` → `plans-without-room` present plus a `warn` `feasibility` check.
  5. `Checks.data` with FakeApi: the feasibility route throwing → `data()` still resolves with `feasibility.error` set (register the other seven routes with empty lists / a semester object).
- `moves.test.js`: `why()` sorting and counts (`summary {group_busy: 3, no_room: 10, teacher_busy: 10}`, 12 slots, 2 ok → `free 2`, reasons order `no_room, teacher_busy, group_busy`); empty input.

#### T6 — docs (`docs/regression-checklist.md`, this plan)

- Checklist: semester page preflight shows server feasibility blockers (e.g. «Викладачам не вистачає слотів») and «Згенерувати» stays disabled; drawer of an unplaced lesson shows «Чому не розміщено» with counts; the generation log lists reasons.
- Status line → «Phases 1–3 implemented on `p0-fixes`».

**Order and commits:** T1 (`feat(checks): server feasibility in preflight`), T2+T3+T4 (`feat(schedule): explain unplaced lessons`), T5 (`test: ...`), T6 (`docs: ...`).

## 5. Estimate

2½–3½ days.

## Revision log

| Date | Baseline | Change |
|---|---|---|
| 2026-12-06 | `86173f8` | First draft, frontend half of backend plan 0003. |
| 2026-12-06 | `f3c5c2f` | Phase 2 executable tasks; room drawer keeps the full list (deviation from decision 8). |
| 2026-12-06 | `2fec542` | Phase 3 executable tasks. |
