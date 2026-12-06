# 0004 — P1: semester calendar editor, constraint save errors, «not current» banner (B-7)

| | |
|---|---|
| Status | Approved 2026-12-06; delegated to omp (§6), in progress on `p1-fixes`. Phases 1–2 wait on the backend phases with the same numbers; phase 3 (B-7) can go first. |
| Baseline | frontend `014b542` (branch `p0-fixes`, plan 0003 done, not deployed). New branch `p1-fixes`, from `main` once 0003 is deployed, otherwise from `p0-fixes`. |
| Lead plan | Backend [`schedule_backend/docs/plans/0004-p1-calendar-constraints-demo-data.md`](../../../schedule_backend/docs/plans/0004-p1-calendar-constraints-demo-data.md). Findings, decisions and the config format live there. |
| Scope | `admin/semesters/semester.js`, `admin/semesters/calendar.js`, `assets/css/pages/semester.css`, `admin/constraints/constraint.js`, `tests/`, `docs/regression-checklist.md`. |
| Out of scope | Any change to the public page; a new visual pattern beyond Mosaic components already in use. |

## 1. Goal

- **Phase 1:** the semester form edits all four calendar keys with proper inputs, and shows the backend's `invalid_calendar` field errors next to the fields.
- **Phase 2:** the constraint editor cannot keep a chain's plans from the old semester, and shows the backend's `invalid_constraint` message when a save is refused.
- **Phase 3:** fix B-7, the «Цей семестр не поточний» banner that collapses into a narrow column when «Зробити поточним» is pressed.

## 2. Facts (checked in code, 2026-12-06)

- The form builds `generation_config` in `collect()` with `dates_excluded`/`dates_included` from two free-text textareas and hard-coded `day_time_excluded: {}`, `date_time_excluded: {}` (`admin/semesters/semester.js:428-457`).
- The calendar step lists the excluded and included dates (`admin/semesters/calendar.js:161-171`) and marks only Saturday/Sunday as `.is-weekend` in the month grid (`:90`), whatever the semester's `weekends` are.
- On semester change the constraint editor sets `w.semester` and commits the whole working copy, chain plan ids included (`admin/constraints/constraint.js:268-273`); chain plans are held in `w.cfg.value.leader_plan_id`/`follower_plan_id` (`:540-556`).
- **B-7 cause.** `.sem-hint` is a `.hint` flex row (`assets/css/components.css:92`) with no `flex-wrap`. Pressing «Зробити поточним» turns its `.danger` into `.is-confirm`, which gets `width:100%` (`assets/css/pages/semester.css:22`). In a non-wrapping row that 100 % item squeezes the `.grow` text (which has `min-width:0`) to a few characters per line, as in `Bugs/Test 1/B-7.png`. The markup is in `semester.js:147-149`.

## 3. Decisions

1. **Dates:** the two textareas become lists of date inputs (`<input type="date">`, min/max = semester dates) with «Додати дату» and an inline remove, the same row pattern as «Розклад дзвінків». Values stay `YYYY-MM-DD`.
2. **Blocked periods:**
   - «Заблоковані пари щотижня»: a weekday × period grid of toggle buttons (rows = working weekdays, columns = periods from «Розклад дзвінків»), same toggle style as the «Вихідні дні» day buttons → `day_time_excluded`.
   - «Заблоковані пари на дату»: rows of date input + period toggles → `date_time_excluded`.
   Periods follow the time rows: deleting a time row drops that period from both editors.
3. **Errors:** on 400 `invalid_calendar`, each `errors[].field` is mapped to its control and shown as Mosaic field help in the error colour; the form keeps the user's input. Unknown fields go to the form-level message.
4. **Calendar step:** days off follow the semester's `weekends` and `dates_excluded`; extra working days and blocked periods are shown in the day drawer (unavailable slots greyed, labelled «Заблоковано»). The settings summary shows the blocked periods.
5. **Constraint semester change:** for a chain, changing the semester clears both plan ids and their snapshots before the commit, so the record becomes an unfinished chain (allowed by the backend) and the editor asks for plans of the new semester. Other types keep their config.
6. **Constraint save refused:** a 400 `invalid_constraint` shows its `detail` in the editor's status line (the MasterDetail status chip already shows write errors) and keeps the working copy.
7. **B-7:** `.sem-hint{flex-wrap:wrap}` and `.sem-hint .grow{flex:1 1 280px}` so the confirm drops onto its own full-width line under the text. Check both themes and the 1280 px and 1024 px widths.

## 4. Phases

### Phase 1 — Calendar editor (1–1½ days, after backend phase 1)

- Decisions 1–4; `version-assets.py`.
- Tests (FakeApi): `collect()` builds all four keys from the controls; a deleted time row drops its period; a 400 with `errors` puts each message under its control; the calendar marks configured weekends, not Saturday/Sunday.
- Regression checklist: add a holiday and a blocked period to a semester without a schedule, then with one (confirm path).
- **Done when:** against the local backend, a holiday shows as a day off in the calendar with no slots, and a blocked Thursday period 4 shows greyed in the day drawer.

### Phase 2 — Constraint editor (½ day, after backend phase 2)

- Decisions 5–6. Tests: semester change on a chain sends `leader_plan_id: null, follower_plan_id: null`; a 400 shows the detail and keeps the draft.
- **Done when:** a chain moved to another semester asks for new plans instead of failing at generation.

### Phase 3 — B-7 (¼ day, independent)

- Decision 7. Before/after screenshots of the banner in confirm state, light and dark.
- **Done when:** the text stays on one or two full-width lines with the confirm below it.

## 5. Estimate

2–2½ days.

## Revision log

| Date | Baseline | Change |
|---|---|---|
| 2026-12-06 | `014b542` | First draft, frontend half of backend plan 0004 plus B-7. |

## 6. Tasks for implementation (executable)

Base: branch `p1-fixes` from `origin/main` (plan 0003 is merged). The backend half is implemented on backend branch `p1-fixes` (not deployed): semester writes answer 400 `{"detail", "code": "invalid_calendar", "errors": [{"field", "detail"}]}`; constraint writes answer 400 `{"detail", "code": "invalid_constraint"}`. Error `field` names: `end_date`, `generation_config`, `time_schedule`, `time_schedule[i]`, `weekends`, `dates_excluded`, `dates_excluded[i]`, `dates_included`, `dates_included[i]`, `day_time_excluded`, `day_time_excluded.<Weekday>`, `date_time_excluded`, `date_time_excluded.<YYYY-MM-DD>`. Config format: `dates_excluded`/`dates_included`: list of `YYYY-MM-DD`; `day_time_excluded`: `{"Monday": [4], ...}` (English weekday names, periods 1-based); `date_time_excluded`: `{"2027-03-09": [3, 4]}`.

**Verify command** (repo root): `py scripts/version-assets.py --check` and `py scripts/run-tests.py` (headless Chrome; exit 0 only on PASS). After every CSS/JS change run `py scripts/version-assets.py` before committing (the pre-commit hook checks it).

**Rules:** UI text Ukrainian; colours only from `assets/css/tokens.css`; no modals, no emoji, no pill badges, no uppercase micro-labels (see `docs/design-system.md`). Commit each task separately by explicit path, conventional commits with suffix ` (0004 T<n>)`. Do not touch files outside the task's list (version hashes in `*.html` updated by `version-assets.py` are allowed in every task). The public page (`index.html`, `assets/js/schedule*`) is out of scope.

**Order:** T1 → T2 → T3 (all touch the semester page); T4 and T5 are independent of them and of each other, except that T4 and T2 both edit `tests/index.html` — run T4 after T2 is committed. T6 last.

### T1 — Calendar config editor module

Files: `admin/semesters/calendar-config.js` (new), `admin/semesters/index.html` (add the script before `semester.js`), `assets/css/pages/semester.css`, `tests/calendar-config.test.js` (new), `tests/index.html` (add `/admin/semesters/calendar-config.js` and the test file).

Classic script exporting `window.SemConfig`:

```js
SemConfig.html(config, opts)       // opts: {start, end} = semester dates 'YYYY-MM-DD' (may be '' for a new semester)
SemConfig.bind(root, getPeriods)   // event delegation on root; getPeriods() -> number of time rows now
SemConfig.read(root)               // -> {dates_excluded:[], dates_included:[], day_time_excluded:{}, date_time_excluded:{}}
SemConfig.setPeriods(root, n)      // re-render the period toggles for n periods, dropping periods > n from both editors
SemConfig.setRange(root, start, end) // update min/max of every date input
```

- `html` renders four `.field` blocks inside a wrapper `<div data-cal-config>`:
  1. «Святкові дні (без пар)» `data-list="dates_excluded"`: rows `<div class="date-row"><input type="date" class="input" min max value><button class="icon-btn sm bare" data-rm-date aria-label="Прибрати дату">x icon</button></div>` and a `btn btn-sm btn-ghost` «Додати дату» `data-add-date="dates_excluded"`.
  2. «Додаткові робочі дні» `data-list="dates_included"`: same.
  3. «Заблоковані пари щотижня» `data-weekly`: a grid, one row per weekday (all seven, `Пн`…`Нд`, same labels as `DAYS` in `semester.js`), one toggle button per period `1..n` (`<button type="button" data-wd="Monday" data-p="4" aria-pressed>`), styled like `.days button` (reuse that look via a new `.cfg-grid` class in `semester.css`: `is-on` uses `var(--c1)` like `.days button.is-on`). Help text: «Пари, недоступні для планування щотижня (наприклад, кураторська година).»
  4. «Заблоковані пари на дату» `data-dated`: rows of `<input type="date">` + period toggles (`data-p`) + remove button; «Додати дату» `data-add-dated`.
- `read` drops empty date inputs, removes duplicate dates (keeps first), and omits weekdays/dates with no periods on. Periods are sorted numbers. Dated rows with an empty date are dropped.
- Every field block has an empty `<span class="help field-err" data-err-for="<field>" hidden></span>` slot; `.field-err` colour `var(--high)` in `semester.css`. For list rows the slot sits under the list (errors of `dates_excluded[i]` go there; T2 maps them).
- CSS in `semester.css` only: `.date-row` (grid like `.time-row`, without the number column), `.cfg-grid` (rows: label column 28px + toggle buttons 34×30px, gap 4px), `.field-err`. Both themes via tokens.

Tests (pattern of `tests/moves.test.js`, DOM in a detached `div`): `html` + `read` round-trip for a full config; empty and duplicate dates dropped; `setPeriods(root, 3)` removes period 4 from weekly and dated selections and from `read`; weekday with no periods omitted; `setRange` updates `min`/`max`.

### T2 — Use the editor in the semester form; show `invalid_calendar` errors

Files: `admin/semesters/semester.js`, `admin/semesters/calendar-config.js` (only to add `SemConfig.showErrors` / `SemConfig.clearErrors`), `tests/calendar-config.test.js`.

- `formHtml`: replace the two textareas with `SemConfig.html(c, {start: sem && sem.start_date || '', end: sem && sem.end_date || ''})` inside `#fCfg`, after «Розклад дзвінків».
- `openForm`: `SemConfig.bind(cfg, () => form.querySelectorAll('.time-row').length)`; after adding or removing a time row call `SemConfig.setPeriods(cfg, rowCount)`; on `change` of `#fStart`/`#fEnd` call `SemConfig.setRange`. Remove `lines()`.
- `collect`: `Object.assign(data.generation_config, SemConfig.read(cfg))` instead of the textarea values and the hard-coded `{}`.
- `SemConfig.showErrors(root, errors) -> unmatched[]`: for each `{field, detail}` find the slot: exact `data-err-for` match, else the prefix before `[` or `.` (`dates_excluded[2]` → `dates_excluded`, `day_time_excluded.Monday` → `day_time_excluded`); append the detail (several messages joined with `; `), unhide, mark the related input `is-err` when it can be found (`dates_excluded[i]` → the i-th date input of that list). Fields `time_schedule[i]` → the i-th `.time-row` inputs get `is-err` and the message goes into a new slot `data-err-for="time_schedule"` under «Розклад дзвінків» (add that slot in `formHtml`); `weekends` → a slot under «Вихідні дні» (add it). `end_date` → `#fEnd` gets `is-err` and a slot under it (add it). Fields with no slot are returned as unmatched. `SemConfig.clearErrors(root)` hides all slots and removes `is-err` inside `root`.
- `save()` error path: before the existing 409 handling, if `err.status === 400 && err.data && err.data.code === 'invalid_calendar'`: make sure `#fCfg` is visible (and `#fGen` checked if config fields failed), call `showErrors(form, err.data.errors || [])`, toast `err.data.detail` plus the unmatched details, keep the drawer open with the user's input, re-enable the save button. `clearErrors(form)` at the start of every submit.
- Tests: `showErrors` puts `dates_excluded[1]` under the excluded list and marks the second date input; `day_time_excluded.Monday` → weekly slot; unknown field returned as unmatched; `clearErrors` resets.

### T3 — Calendar step shows the real calendar

Files: `admin/semesters/calendar.js`, `assets/css/pages/semester.css`, `tests/calendar-config.test.js` (or a new `tests/sem-calendar.test.js` + `tests/index.html` entry).

- Month grid: a day is `is-weekend` when its English weekday name is in `configuration.weekends` (not Saturday/Sunday) or its date is in `dates_excluded`; a date in `dates_included` is never `is-weekend`. Legend: «вихідні та свята» instead of «субота, неділя». Expose the rule as `SemCalendar.dayKind(config, isoDate) -> 'off' | 'extra' | 'work'` (pure) and use it; an `extra` day gets class `is-extra` (outline in `var(--c3)`, legend «додатковий робочий день»).
- Day drawer: a slot with `is_available === false` shows greyed (`.slot-row.is-blocked`, `color: var(--muted)`) with the label «Заблоковано» after the period; delete stays possible. Slot stats: add «заблоковано» count when > 0 (available slots count separately: «доступних слотів»).
- `settingsHtml`: rename rows to «Святкові дні» and «Додаткові робочі дні»; add «Заблоковані пари щотижня» (`Пн: 4, 5 · Чт: 2` built from `day_time_excluded`, Ukrainian short day names) and «Заблоковані пари на дату» (`9 березня 2027: 3, 4`).
- Tests: `dayKind` for a configured weekend that is not Sat/Sun, a holiday, an extra working Sunday, a normal day.

### T4 — Constraint editor: semester change clears chain plans; save error kept

Files: `admin/constraints/constraint.js`, `tests/constraints.test.js` (new), `tests/index.html` (add `/admin/constraints/constraint.js` and the test file). Start after T2 is committed.

- Add near the top of `constraint.js` a pure function `changeSemester(w, id)`: sets `w.semester = Number(id)`; when `w.type === 'sequential_lessons'` and `w.cfg && w.cfg.value`, sets `leader_plan_id` and `follower_plan_id` to `null` and deletes `_snapshot_leader` / `_snapshot_follower`. Other types: config untouched. Export `window.ConstraintRules = { changeSemester: changeSemester }` **before** the page's boot code runs, and make the boot code return early when `document.getElementById(<the page root id it already uses>)` is missing, so the script can be loaded in `tests/index.html` without side effects (check how it finds its root and guard on that).
- The `#cn-sem` change handler calls `changeSemester(w, sem.value)` then, for a chain, `paintEditor(ctx)` before `commit(ctx)` (so the plan selects show the new semester's plans and «Оберіть опорний план»).
- Save refused: check that a 400 `invalid_constraint` from `ctx.save` already shows its `detail` in the error toast (`master-detail.js` uses `UI.errorText`) and that the working copy `w` is not reset. If it is reset, keep it (no other change). Do not change `master-detail.js`.
- Tests: `changeSemester` on a chain → both ids `null`, snapshots gone, `semester` a number; on a `day_off` → config unchanged.

### T5 — B-7 banner

Files: `assets/css/pages/semester.css` only.

`.sem-hint{flex-wrap:wrap}` and `.sem-hint .grow{flex:1 1 280px}` (keep `min-width:0`). Nothing else.

### T6 — Docs

Files: `docs/regression-checklist.md` (Семестр and Обмеження sections), this plan (`Status` row).

- Семестр: replace the line about «виключені та включені дати» with: святкові дні й додаткові робочі дні — списки дат із «Додати дату»; заблоковані пари щотижня (сітка днів × пар) і на дату; прибрана пара зникає з обох сіток; помилки сервера показуються під полями. Add: календар — вихідні з налаштувань семестру, свята як вихідні, додатковий робочий день виділений; у drawer заблоковані пари сірі з «Заблоковано». Add: банер «Цей семестр не поточний» після «Зробити поточним» — текст на всю ширину, підтвердження під ним (обидві теми, 1280 і 1024 px).
- Обмеження: зміна семестру в ланцюжку очищає опорний і залежний плани й просить обрати плани нового семестру; відмова сервера показує причину й не скидає форму.
- Status: `Phases 1–3 implemented on p1-fixes, not deployed; needs backend p1-fixes.`
