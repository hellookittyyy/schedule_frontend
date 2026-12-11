/* Мій кабінет (plan 0009 T3, 0010 T3): week of lessons and preference grid. Needs auth, api, ui, icons, shell, avail-grid. */
(function () {
  'use strict';

  // Semesters list (array or paginated), the current one first.
  function orderSemesters(data) {
    var list = (data && data.results) || data || [];
    return list.filter(function (s) { return s.is_current; })
      .concat(list.filter(function (s) { return !s.is_current; }));
  }

  // Serial write queue for AvailGrid: a failed write calls onError and does not block the next one.
  function serialQueue(onError) {
    var chain = Promise.resolve();
    var q = { pending: 0 };
    q.run = function (fn, opts) {
      q.pending++;
      var p = chain.then(function () { return fn(); });
      chain = p.catch(function () {});
      return p.then(function (v) {
        q.pending--;
        return v;
      }, function (err) {
        q.pending--;
        if (onError) onError(err, opts || {});
        throw err;
      });
    };
    return q;
  }

  window.MePrefs = { orderSemesters: orderSemesters, serialQueue: serialQueue };

  if (!document.getElementById('me') || Auth.role() !== 'teacher' || Auth.teacherId() == null) return;
  Shell.setTitle('Мій кабінет');

  var esc = UI.escapeHtml;
  var ic = function (n, size) { return Icons.svg(n, { size: size || 16 }); };
  var id = Auth.teacherId();
  var root = document.getElementById('me');
  var WEEKDAYS = ['Неділя', 'Понеділок', 'Вівторок', 'Середа', 'Четвер', 'П’ятниця', 'Субота'];
  var WD_SHORT = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

  function addDays(d, n) {
    var x = new Date(d.getTime());
    x.setDate(x.getDate() + n);
    return x;
  }

  function iso(d) {
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function mondayOf(d) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  }

  function dm(d) { return d.getDate() + '.' + (d.getMonth() + 1); }

  function dayShort(d) { return WD_SHORT[d.getDay()] + ', ' + dm(d); }

  var weekStart = mondayOf(new Date());
  var req = 0;
  var next;
  var weekRows = null;
  var weekFor = null;

  function syncBar() {
    var range = root.querySelector('#me-bar .me-range');
    var today = root.querySelector('#me-bar [data-week="today"]');
    if (range) range.textContent = dm(weekStart) + ' – ' + dm(addDays(weekStart, 6));
    if (today) today.disabled = iso(weekStart) === iso(mondayOf(new Date()));
    var jump = root.querySelector('#me-next [data-week="jump"]');
    if (jump && next && next.lesson) {
      var d = NextLesson.slotDate(next.lesson);
      jump.disabled = !!d && d >= weekStart && d <= addDays(weekStart, 6);
    }
  }

  function paintNext() {
    var el = document.getElementById('me-next');
    if (!el) return;
    if (next === undefined) {
      el.hidden = true;
      return;
    }
    if (next === null) {
      el.hidden = false;
      el.innerHTML = '<div class="card"><span class="muted">Найближчих занять немає</span></div>';
      syncBar();
      return;
    }
    var d = NextLesson.slotDate(next.lesson);
    if (!d) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.innerHTML =
      '<div class="card">' +
        '<div class="me-next-cap">' + (next.now ? 'Зараз триває' : 'Наступне заняття') + '</div>' +
        '<div class="me-next-when">' + esc(dayShort(d) + ' · ' + NextLesson.relDay(iso(d), new Date())) + '</div>' +
        row(next.lesson) +
        '<button type="button" class="btn btn-sm" data-week="jump">Показати тиждень</button>' +
      '</div>';
    syncBar();
  }

  function row(l) {
    var t = l.time_slot_details || {};
    var p = l.study_plan_details || {};
    var r = l.room_details || {};
    var start = t.start_time ? String(t.start_time).slice(0, 5) : '';
    var end = t.end_time ? String(t.end_time).slice(0, 5) : '';
    var time = start && end ? start + '–' + end : (start || end);
    var bits = [];
    if (p.subject) bits.push(String(p.subject) + (p.class_type ? ' (' + p.class_type + ')' : ''));
    var g = p.group || p.stream;
    if (g) bits.push(String(g));
    if (r.title) bits.push('ауд. ' + r.title);
    return '<div class="me-row">' +
      '<span class="me-time">' + esc(time) + '</span>' +
      '<span class="me-txt">' + bits.map(function (s) { return esc(s); }).join(' · ') + '</span>' +
    '</div>';
  }

  function paint(box, lessons) {
    weekRows = lessons;
    weekFor = iso(weekStart);
    if (!lessons.length) {
      UI.state(box, 'empty', { text: 'Цього тижня занять немає' });
      var nd = next && next.lesson ? NextLesson.slotDate(next.lesson) : null;
      if (nd && nd > addDays(weekStart, 6)) {
        box.insertAdjacentHTML('beforeend', '<div class="me-hint">' +
          esc('Найближче заняття — ' + dayShort(nd)) +
          '<button type="button" class="btn btn-sm" data-week="jump">Перейти</button>' +
        '</div>');
      }
      return;
    }
    var today = iso(new Date());
    var out = '', cur = null;
    lessons.forEach(function (l) {
      var date = (l.time_slot_details && l.time_slot_details.date) || '';
      if (date !== cur) {
        if (cur != null) out += '</div>';
        cur = date;
        var d = date ? new Date(date + 'T00:00:00') : null;
        var cap = d && !isNaN(d.getTime()) ? WEEKDAYS[d.getDay()] + ', ' + d.getDate() + '.' + (d.getMonth() + 1) : date;
        out += '<div class="me-day' + (date === today ? ' is-today' : '') + '">' +
          '<div class="me-day-cap">' + esc(cap) + '</div>';
      }
      out += row(l);
    });
    if (cur != null) out += '</div>';
    box.innerHTML = out;
  }

  function cmpStr(a, b) {
    a = a || ''; b = b || '';
    return a < b ? -1 : a > b ? 1 : 0;
  }

  function cmp(a, b) {
    var x = a.time_slot_details || {}, y = b.time_slot_details || {};
    return cmpStr(x.date, y.date) ||
      cmpStr(x.start_time, y.start_time) ||
      (x.period_number || 0) - (y.period_number || 0);
  }

  function loadNext() {
    apiRequest('/lessons/?teacher_id=' + encodeURIComponent(String(id)) + '&date_from=' + iso(new Date()))
      .then(function (data) {
        var rows = Array.isArray(data) ? data : (data && data.results) || [];
        next = NextLesson.pick(rows, new Date());
        paintNext();
        if (weekRows !== null && weekRows.length === 0 && weekFor === iso(weekStart)) paint(document.getElementById('me-list'), weekRows);
      })
      .catch(function () {
        next = undefined;
        paintNext();
      });
  }

  function load() {
    var box = document.getElementById('me-list');
    var mine = ++req;
    weekRows = null;
    UI.state(box, 'loading');
    apiRequest('/lessons/?teacher_id=' + encodeURIComponent(String(id)) +
      '&date_from=' + iso(weekStart) + '&date_to=' + iso(addDays(weekStart, 6)))
      .then(function (data) {
        if (mine !== req) return;
        var rows = Array.isArray(data) ? data : (data && data.results) || [];
        rows.sort(cmp);
        paint(box, rows);
      })
      .catch(function (err) {
        if (mine !== req) return;
        UI.state(box, 'error', {
          text: UI.errorText(err, 'Не вдалося завантажити розклад'),
          actionLabel: 'Спробувати ще',
          onAction: load
        });
      });
  }

  if (!root) return;

  var me = Auth.get() || {};
  root.innerHTML =
    '<div class="detail-head me-head">' +
      '<div class="detail-name">' + esc(Auth.teacherName() || me.username || '') + '</div>' +
      '<a class="btn btn-sm" href="/?t=' + encodeURIComponent(String(id)) + '">Публічна сторінка</a>' +
    '</div>' +
    '<section class="section" id="me-next" hidden></section>' +
    '<section class="section" id="me-week">' +
      '<div class="me-bar" id="me-bar">' +
        '<button type="button" class="icon-btn sm" data-week="prev" aria-label="Попередній тиждень">' + ic('chevL', 16) + '</button>' +
        '<span class="me-range" aria-live="polite"></span>' +
        '<button type="button" class="btn btn-sm" data-week="today">Сьогодні</button>' +
        '<button type="button" class="icon-btn sm" data-week="next" aria-label="Наступний тиждень">' + ic('chevR', 16) + '</button>' +
      '</div>' +
      '<div class="card" id="me-list"></div>' +
    '</section>';

  root.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-week]') : null;
    if (!b || b.disabled || !root.contains(b)) return;
    var k = b.getAttribute('data-week');
    if (k === 'prev') weekStart = addDays(weekStart, -7);
    else if (k === 'next') weekStart = addDays(weekStart, 7);
    else if (k === 'jump') {
      if (!next || !next.lesson) return;
      weekStart = mondayOf(NextLesson.slotDate(next.lesson));
    } else weekStart = mondayOf(new Date());
    syncBar();
    load();
  });

  /* ---------- Мої побажання: the availability grid for a semester ---------- */
  var semSel = document.getElementById('me-sem');
  var availBox = document.getElementById('me-avail');
  var semList = [];
  var availReq = 0;
  var writes = serialQueue(function (err, o) {
    UI.toast(UI.errorText(err, o.errorText || 'Не вдалося зберегти'), { type: 'err' });
  });

  function loadAvail() {
    var sid = semSel.value;
    if (!sid) return;
    var mine = ++availReq;
    UI.state(availBox, 'loading');
    Promise.all([
      AvailGrid.semesterGrid(sid, semList),
      apiRequest('/semester_constraints/?semester=' + encodeURIComponent(sid) + '&teacher=' + encodeURIComponent(String(id)) + '&is_active=true')
    ]).then(function (r) {
      if (mine !== availReq) return;
      AvailGrid.mount(availBox, {
        teacherId: id, semId: sid, grid: r[0], constraints: (r[1] && r[1].results) || r[1] || [],
        queue: writes.run,
        idle: function () { return writes.pending === 0 && mine === availReq; },
        reload: function () { if (mine === availReq) loadAvail(); }
      });
    }, function (err) {
      if (mine !== availReq) return;
      UI.state(availBox, 'error', { text: UI.errorText(err, 'Не вдалося завантажити побажання'), actionLabel: 'Спробувати ще', onAction: loadAvail });
    });
  }

  function loadSemesters() {
    UI.state(availBox, 'loading');
    apiRequest('/semesters/').then(function (data) {
      semList = orderSemesters(data);
      if (!semList.length) {
        semSel.hidden = true;
        UI.state(availBox, 'empty', { text: 'Семестрів ще немає' });
        return;
      }
      semSel.innerHTML = semList.map(function (s) {
        return '<option value="' + esc(String(s.id)) + '">' + esc(String(s.name || '')) + '</option>';
      }).join('');
      semSel.value = String(semList[0].id);
      semSel.disabled = false;
      loadAvail();
    }, function (err) {
      UI.state(availBox, 'error', { text: UI.errorText(err, 'Не вдалося завантажити семестри'), actionLabel: 'Спробувати ще', onAction: loadSemesters });
    });
  }

  syncBar();
  load();
  loadNext();
  if (semSel && availBox) {
    semSel.addEventListener('change', loadAvail);
    loadSemesters();
  }
})();
