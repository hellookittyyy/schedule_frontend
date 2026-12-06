# 0003 — P0: admin login, checked moves in the grid, why a lesson is unplaced

| | |
|---|---|
| Status | Draft 2026-12-06, not started. Waits on the backend phase with the same number. |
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
