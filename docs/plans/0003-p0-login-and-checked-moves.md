# 0003 — P0: admin login, checked moves in the grid, why a lesson is unplaced

| | |
|---|---|
| Status | Phase 1 implemented on `p0-fixes` (2026-12-06); backend phase done. Phases 2–3 not started. |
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

### Phase 3 — Feasibility and «Чому не розміщено» (½–1 day)

- Decisions 9–10 in `checks.js`, `semester.js`, `schedule.js`; `checks.test.js` for the new blocking items.
- **Done when:** on the local DB semester 1 shows two `teacher_overload` blockers (К, Д) and semester 4 shows `no_room` for group 2.4's labs; an unplaced 2.4 lab explains itself in the drawer.

## 5. Estimate

2½–3½ days.

## Revision log

| Date | Baseline | Change |
|---|---|---|
| 2026-12-06 | `86173f8` | First draft, frontend half of backend plan 0003. |
