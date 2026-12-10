/* Семестр page (plan 0001 phase 4): semester list, semester overview (steps, preflight,
   plans by group), «Календар» step, create/edit drawer, generation. Needs checks.js, calendar.js. */
(function () {
  'use strict';

  var esc = function (s) { return UI.escapeHtml(s); };
  var ic = function (n, size) { return Icons.svg(n, { size: size || 16 }); };
  var errText = function (e) { return SemCalendar.errText(e); };
  var page = document.getElementById('semPage');

  var DEFAULT_TIMES = [['08:30', '09:50'], ['10:10', '11:30'], ['11:50', '13:10'], ['13:30', '14:50']];
  var DAYS = [['Monday', 'Пн'], ['Tuesday', 'Вт'], ['Wednesday', 'Ср'], ['Thursday', 'Чт'],
    ['Friday', 'Пт'], ['Saturday', 'Сб'], ['Sunday', 'Нд']];

  var st = { semesters: [], sem: null, view: 'overview', checks: null, data: null, lessons: null,
    constraints: null, calendar: null, token: 0, run: null, versions: null, verSel: [] };
  var genSeq = 0;

  /* ---------- routing ---------- */
  function params() { return new URLSearchParams(location.search); }

  function go(query, replace) {
    var url = location.pathname + (query ? '?' + query : '');
    history[replace ? 'replaceState' : 'pushState'](null, '', url);
    route();
  }

  function route() {
    var p = params();
    if (st.calendar) { st.calendar.close(); st.calendar = null; }
    if (p.has('list')) return renderList();
    var id = p.get('id');
    var sem = id ? st.semesters.find(function (s) { return String(s.id) === id; })
      : st.semesters.find(function (s) { return s.is_current; });
    if (id && !sem) {
      UI.toast('Семестр не знайдено', { type: 'err' });
      return go('list=1', true);
    }
    if (!sem) return renderList();
    renderSemester(sem, p.get('view') === 'calendar' ? 'calendar' : 'overview');
  }

  function loadSemesters() {
    return apiRequest('/semesters/').then(function (list) { st.semesters = list || []; });
  }

  function init() {
    UI.state(page, 'loading', { text: 'Завантаження семестрів…' });
    loadSemesters().then(route, function () {
      UI.state(page, 'error', { text: 'Не вдалося завантажити семестри', actionLabel: 'Спробувати ще', onAction: init });
    });
  }

  function setActions(html) {
    var a = Shell.actionsEl();
    if (a) a.innerHTML = html || '';
    return a;
  }

  function fmtShort(s) {
    return new Date(s + 'T00:00:00').toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
  var plural = UI.plural;

  /* ---------- semester list ---------- */
  function renderList() {
    st.sem = null; st.checks = null; st.token++; st.run = null; genSeq++;
    document.title = 'Семестри — Адмін панель';
    Shell.setTitle('Семестри');
    Shell.setCrumbs(st.semesters.some(function (s) { return s.is_current; })
      ? [{ text: 'Поточний семестр', href: '/admin/semesters/' }] : []);
    setActions('<button type="button" class="btn btn-primary" data-new>' + ic('plus') + 'Новий семестр</button>')
      .querySelector('[data-new]').addEventListener('click', function () { openForm(null); });

    if (!st.semesters.length) {
      UI.state(page, 'empty', { text: 'Семестрів поки немає', actionLabel: 'Створити семестр', onAction: function () { openForm(null); } });
      return;
    }
    var rows = st.semesters.slice().sort(function (a, b) { return b.start_date.localeCompare(a.start_date); });
    page.innerHTML = (st.semesters.some(function (s) { return s.is_current; }) ? '' :
      '<div class="hint warn">' + ic('alert') + '<span><b>Поточний семестр не вибрано.</b> Оберіть семестр, з яким працюють усі сторінки за замовчуванням.</span></div>') +
      '<div class="card flush sem-list"><div class="sem-row sem-head"><span>Семестр</span><span>Період</span><span>Статус</span><span></span></div>' +
      rows.map(function (s) {
        var href = '/admin/semesters/?id=' + encodeURIComponent(s.id);
        return '<div class="sem-item danger" data-sem="' + s.id + '"><div class="sem-row' + (s.is_current ? ' is-current' : '') + '">' +
          '<span class="sem-name"><a href="' + href + '" data-open>' + esc(s.name || 'Без назви') + '</a></span>' +
          '<span class="muted num">' + esc(fmtShort(s.start_date)) + ' — ' + esc(fmtShort(s.end_date)) + '</span>' +
          '<span>' + (s.is_current ? '<span class="badge badge-ok">Поточний</span>' : '') + '</span>' +
          '<span class="sem-row-actions">' + (s.is_current ? '' :
            '<button type="button" class="btn btn-sm btn-ghost" data-confirm data-set-current>Зробити поточним</button>') +
          '<a class="btn btn-sm" href="' + href + '" data-open>Відкрити' + ic('chevron-right', 14) + '</a></span></div></div>';
      }).join('') + '</div>';
  }

  page.addEventListener('click', function (e) {
    var open = e.target.closest('a[data-open]');
    if (open && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
      e.preventDefault();
      go(open.getAttribute('href').split('?')[1] || '');
      return;
    }
    var sc = e.target.closest('[data-set-current]');
    if (sc) {
      var host = sc.closest('[data-sem]');
      confirmSetCurrent(host, Number(host.getAttribute('data-sem')));
    }
  });

  window.addEventListener('popstate', function () { if (st.semesters.length) route(); });

  function confirmSetCurrent(host, id) {
    UI.confirmInline(host, {
      warning: 'Поточний семестр бачать усі користувачі за замовчуванням: це змінить активний розклад для всіх.',
      question: 'Зробити семестр поточним?', yes: 'Так, зробити поточним', no: 'Скасувати',
      onYes: function () {
        return apiRequest('/semesters/' + id + '/set_current/', 'POST').then(function () {
          UI.toast('Поточний семестр змінено', { type: 'ok' });
          return loadSemesters().then(route);
        }, function (err) { UI.toast('Помилка оновлення статусу: ' + errText(err), { type: 'err' }); });
      }
    });
  }

  /* ---------- semester page ---------- */
  function renderSemester(sem, view) {
    var same = st.sem && st.sem.id === sem.id;
    st.sem = sem; st.view = view;
    var token = ++st.token;
    if (!same) { st.checks = st.data = st.lessons = st.constraints = null; st.run = null; genSeq++; st.versions = null; st.verSel = []; }

    document.title = (sem.name || 'Семестр') + ' — Адмін панель';
    Shell.setTitle(sem.name || 'Без назви');
    var h = document.querySelector('.sh-title');
    if (h && sem.is_current) h.insertAdjacentHTML('beforeend', '<span class="badge badge-ok">Поточний</span>');
    Shell.setCrumbs([{ text: 'Усі семестри', href: '/admin/semesters/?list=1' }]);

    var a = setActions(
      (view === 'calendar'
        ? '<button type="button" class="btn btn-ghost" data-view="overview">' + ic('chevron-left') + 'Огляд</button>'
        : '<button type="button" class="btn btn-ghost" data-view="calendar">' + ic('calendar') + 'Календар</button>') +
      '<span class="sem-gen" id="semGen" hidden><span class="sem-gen-stage" id="semGenStage"></span><span class="progress sm sem-gen-bar"><i id="semGenBar" style="width:0"></i></span></span>' +
      '<button type="button" class="btn btn-primary' + (st.run ? ' is-busy' : '') + '" data-generate disabled>' + ic('bolt') + 'Згенерувати</button>');
    a.querySelector('[data-view]').addEventListener('click', function (e) { setView(e.currentTarget.getAttribute('data-view')); });
    a.querySelector('[data-generate]').addEventListener('click', askGenerate);

    if (st.run) {
      paintGenerate();
    } else {
      var joinSemId = sem.id;
      var join = ++genSeq;
      Generation.active(sem.id).then(function (run) {
        if (join !== genSeq || !run || st.run || !st.sem || st.sem.id !== joinSemId) return;
        st.run = run;
        paintGenerate();
        Generation.follow(run.id, { onProgress: function (r) {
          if (join !== genSeq || !st.sem || st.sem.id !== joinSemId) return;
          st.run = r;
          paintGenerate();
        } }).then(function (r) {
          if (join !== genSeq || !st.sem || st.sem.id !== joinSemId) return;
          return finishRun(r);
        }, function (err) {
          if (join !== genSeq || !st.sem || st.sem.id !== joinSemId) return;
          failRun(err);
        });
      }, function () {});
    }

    page.innerHTML =
      '<div class="danger sem-confirm" id="genConfirm"></div>' +
      '<div class="card steps" id="semSteps" aria-label="Етапи семестру"><div class="loading" style="grid-column:1/-1"><span class="spinner"></span>Перевірка семестру…</div></div>' +
      (sem.is_current ? '' :
        '<div class="hint sem-hint">' + ic('info') + '<span class="grow"><b>Цей семестр не поточний.</b> Інші сторінки за замовчуванням працюють з поточним семестром.</span>' +
        '<div class="danger" data-sem="' + sem.id + '"><button type="button" class="btn btn-sm" data-confirm data-set-current>Зробити поточним</button></div></div>') +
      '<div id="semView"></div>';

    var viewEl = document.getElementById('semView');
    if (view === 'calendar') {
      renderCalendarView(viewEl, sem);
    } else {
      viewEl.innerHTML = '<div class="sem-grid"><div class="card" id="preflight"></div><div class="card" id="groupPlans"></div></div>' +
        '<div class="card" id="semVersions"></div>';
      mountVersions();
      loadVersions();
    }

    page.querySelector('#semSteps').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-step-view]');
      if (b) setView(b.getAttribute('data-step-view'));
    });

    if (st.checks && same) { paint(); return; }
    if (view !== 'calendar') {
      UI.state(document.getElementById('preflight'), 'loading', { text: 'Передперевірка…' });
      UI.state(document.getElementById('groupPlans'), 'loading');
    }
    loadSemesterData(sem.id).then(function () { if (token === st.token) paint(); }, function (err) {
      if (token !== st.token) return;
      // Lessons unknown: allow editing anyway; the server's 409/500 handling still protects.
      var edit = document.querySelector('[data-edit]');
      if (edit) { edit.disabled = false; edit.title = 'Не вдалося перевірити заняття семестру — попередження про них не буде показано'; }
      var box = document.getElementById('semSteps');
      UI.state(box, 'error', { text: 'Не вдалося перевірити семестр: ' + errText(err), actionLabel: 'Спробувати ще',
        onAction: function () { Checks.invalidate(sem.id); st.checks = null; renderSemester(sem, st.view); } });
      box.firstChild.style.gridColumn = '1/-1';
      var pf = document.getElementById('preflight');
      if (pf) pf.closest('.sem-grid').remove();
    });
  }

  function setView(view) {
    if (!st.sem || view === st.view) return;
    go('id=' + encodeURIComponent(st.sem.id) + (view === 'calendar' ? '&view=calendar' : ''));
  }

  // {total, locked}. The current semester's total comes from /stats/, so only locked lessons are
  // listed; other semesters have no count endpoint and still need the full lesson list.
  function lessonCounts(id) {
    var q = '/lessons/?semester=' + encodeURIComponent(id);
    var sem = st.semesters.find(function (s) { return String(s.id) === String(id); });
    if (sem && sem.is_current) {
      return Promise.all([apiRequest('/stats/'), apiRequest(q + '&is_locked=true')]).then(function (r) {
        return { total: (r[0] && r[0].classes_scheduled) || 0, locked: (r[1] || []).length };
      });
    }
    return apiRequest(q).then(function (ls) {
      return { total: ls.length, locked: ls.filter(function (l) { return l.is_locked; }).length };
    });
  }

  function loadSemesterData(id, force) {
    if (force) Checks.invalidate(id);
    return Promise.all([
      Checks.run(id, { includeOk: true }), Checks.data(id),
      lessonCounts(id),
      apiRequest('/semester_constraints/?semester=' + encodeURIComponent(id))
    ]).then(function (r) {
      st.checks = r[0]; st.data = r[1];
      st.lessons = r[2];
      st.constraints = r[3].length;
    });
  }

  function paint() {
    renderSteps();
    renderPreflight();
    renderGroupPlans();
    paintGenerate();
    var edit = document.querySelector('[data-edit]');
    if (edit && st.lessons) { edit.disabled = false; edit.title = ''; }
  }

  function paintGenerate() {
    var gen = document.querySelector('[data-generate]');
    if (!gen) return;
    var blocks = Checks.summary(st.checks).block;
    gen.disabled = !!st.run || !st.checks || !!blocks;
    gen.classList.toggle('is-busy', !!st.run);
    gen.title = st.run ? 'Генерація триває…' : !st.checks ? 'Перевірка семестру…' : blocks ? 'Спершу усуньте блокери: ' + blocks : '';
    var wrap = document.getElementById('semGen');
    if (!wrap) return;
    wrap.hidden = !st.run;
    if (!st.run) return;
    var stage = document.getElementById('semGenStage');
    var bar = document.getElementById('semGenBar');
    if (stage) stage.textContent = Generation.STAGES[st.run.stage] || 'Генерація…';
    if (bar) bar.style.width = (Number(st.run.progress) || 0) + '%';
  }

  function groupStats() {
    var per = Checks.plansPerGroup(st.data);
    var total = st.data.groups.length;
    var ready = st.data.groups.filter(function (g) { return per[g.id] > 0; }).length;
    return { per: per, total: total, ready: ready };
  }

  function renderSteps() {
    var byId = {
      calendar: { view: 'calendar' },
      resources: { view: 'overview' },
      plans: { href: '/admin/study-plans/?semester=' + encodeURIComponent(st.sem.id) },
      constraints: { href: '/admin/constraints/?semester=' + encodeURIComponent(st.sem.id) },
      generation: { view: 'overview' }
    };
    var steps = Checks.stages(st.data, st.checks, { constraints: st.constraints, lessons: st.lessons.total });
    steps.forEach(function (s) {
      if (byId[s.id].href) s.href = byId[s.id].href;
      if (byId[s.id].view) s.view = byId[s.id].view;
    });
    var cur = steps.find(function (s) { return s.req && !s.done; });
    document.getElementById('semSteps').innerHTML = steps.map(function (s, i) {
      var cls = 'step ' + (s.done ? 'is-done' : s === cur ? 'is-cur' : 'is-todo') + (s.view === 'calendar' && st.view === 'calendar' ? ' is-view' : '');
      var inner = '<span class="step-n">' + (s.done ? Icons.svg('check', { cls: 'xs', size: 14 }) : i + 1) + '</span>' +
        '<span class="step-name">' + s.name + '</span><span class="step-meta">' + esc(s.meta) + '</span>';
      return s.href ? '<a class="' + cls + '" href="' + s.href + '">' + inner + '</a>'
        : '<button type="button" class="' + cls + '" data-step-view="' + s.view + '"' +
          (s.view === st.view && s.view === 'calendar' ? ' aria-current="page"' : '') + '>' + inner + '</button>';
    }).join('');
  }

  var SEV = { block: ['is-err', 'x'], warn: ['is-warn', 'alert'], tip: ['is-tip', 'info'], ok: ['is-ok', 'check'] };

  function renderPreflight() {
    var box = document.getElementById('preflight');
    if (!box) return;
    var sum = Checks.summary(st.checks);
    var head = [];
    if (sum.block) head.push('блокує: ' + sum.block);
    if (sum.warn) head.push('попереджень: ' + sum.warn);
    if (sum.tip) head.push('порад: ' + sum.tip);
    box.innerHTML = '<div class="card-head"><h2 class="card-title">Передперевірка</h2><span class="sp"></span>' +
      '<span class="muted sm">' + esc(head.length ? head.join(' · ') : 'усе гаразд') + '</span>' +
      '<button type="button" class="icon-btn sm bare" data-recheck aria-label="Перевірити ще раз" title="Перевірити ще раз">' + ic('clock', 15) + '</button></div>' +
      (sum.block ? '<div class="hint err" style="margin-bottom:6px">' + ic('alert') + '<span><b>Генерацію заблоковано.</b> Усуньте блокери нижче, і кнопка «Згенерувати» стане активною.</span></div>' : '') +
      st.checks.map(function (c) {
        var sv = SEV[c.severity];
        var preview = c.items && c.items.length ? c.items.slice(0, 4).map(function (it) { return it.label; }).join(', ') +
          (c.items.length > 4 ? ' та ще ' + (c.items.length - 4) : '') : '';
        return '<div class="check ' + sv[0] + '"><span class="check-ico">' + Icons.svg(sv[1], { cls: 'xs', size: 14 }) + '</span>' +
          '<span>' + esc(c.title) + (preview ? '<span class="check-sub">' + esc(preview) + '</span>' : '') + '</span>' +
          (c.severity !== 'ok' && c.action ? '<a class="btn btn-sm btn-ghost" href="' + esc(c.action.href) + '">' + esc(c.action.label) + '</a>' : '<span></span>') +
          '</div>';
      }).join('');
    box.querySelector('[data-recheck]').addEventListener('click', function () { refresh(true); });
  }

  function refresh(announce) {
    var token = st.token, sem = st.sem;
    return loadSemesterData(sem.id, true).then(function () {
      if (token === st.token) { paint(); if (announce) UI.toast('Перевірку оновлено', { type: 'ok', timeout: 2000 }); }
    }, function (err) { UI.toast('Не вдалося перевірити семестр: ' + errText(err), { type: 'err' }); });
  }

  function renderGroupPlans() {
    var box = document.getElementById('groupPlans');
    if (!box) return;
    var g = groupStats();
    if (!g.total) {
      box.innerHTML = '<div class="card-head"><h2 class="card-title">Навчальні плани по групах</h2></div>';
      box.insertAdjacentHTML('beforeend', '<div></div>');
      UI.state(box.lastChild, 'empty', { text: 'Груп ще немає' });
      return;
    }
    var list = st.data.groups.slice().sort(function (a, b) {
      var x = g.per[a.id] > 0, y = g.per[b.id] > 0;
      return x === y ? String(a.name).localeCompare(String(b.name), 'uk') : x ? 1 : -1;
    });
    box.innerHTML = '<div class="card-head"><h2 class="card-title">Навчальні плани по групах</h2><span class="sp"></span>' +
      '<span class="muted sm num">' + g.ready + ' / ' + g.total + '</span></div>' +
      '<div class="grp-sum"><div class="progress' + (g.ready < g.total ? ' warn' : '') + '"><i style="width:' + Math.round(g.ready / g.total * 100) + '%"></i></div></div>' +
      '<p class="muted sm" style="margin-bottom:8px">Група має план, якщо в цьому семестрі для неї є хоча б один план (власний або її потоку).</p>' +
      list.map(function (gr) {
        var n = g.per[gr.id] || 0;
        return '<div class="grp-row"><span class="g">' + esc(gr.name) + '</span>' +
          (n ? '<span class="muted num">' + esc(plural(n, 'план', 'плани', 'планів')) + '</span>' : '<span class="t-err">немає планів</span>') + '</div>';
      }).join('') +
      '<div class="form-actions"><a class="btn btn-sm" href="/admin/study-plans/?semester=' + encodeURIComponent(st.sem.id) + '">' + ic('clipboard') + 'Навчальні плани</a></div>';
  }

  /* ---------- schedule versions (plan 0011) ---------- */
  function verPad(n) { return n < 10 ? '0' + n : '' + n; }

  function verStamp(v) {
    var d = v && v.created_at ? new Date(v.created_at) : null;
    if (!d || isNaN(d.getTime())) return '—';
    return verPad(d.getDate()) + '.' + verPad(d.getMonth() + 1) + '.' + d.getFullYear() +
      ', ' + verPad(d.getHours()) + ':' + verPad(d.getMinutes());
  }

  function verMetric(v, key) {
    return v.metrics && v.metrics[key] != null ? String(v.metrics[key]) : '—';
  }

  function verPenalty(v) { return verMetric(v, 'total'); }

  function findVersion(id) {
    return (st.versions || []).find(function (v) { return String(v.id) === String(id); });
  }

  function mountVersions() {
    var box = document.getElementById('semVersions');
    if (!box) return;
    box.addEventListener('change', function (e) {
      var cb = e.target.closest('[data-ver-check]');
      if (!cb) return;
      var id = String(cb.getAttribute('data-ver-check'));
      var i = st.verSel.indexOf(id);
      if (cb.checked) {
        if (i === -1) {
          if (st.verSel.length < 2) st.verSel.push(id);
          else cb.checked = false;
        }
      } else if (i !== -1) {
        st.verSel.splice(i, 1);
      }
      hideCompare(box);
      syncCompare(box);
    });
    box.addEventListener('click', function (e) {
      var act = e.target.closest('[data-ver-act]');
      if (act) { askVersionAction(box, act.getAttribute('data-ver-act'), act.getAttribute('data-ver-id')); return; }
      if (e.target.closest('[data-compare]')) compareVersions(box);
    });
  }

  function loadVersions() {
    var box = document.getElementById('semVersions');
    if (!box || !st.sem) return;
    var semId = st.sem.id, token = st.token;
    st.versions = null;
    st.verSel = [];
    UI.state(box, 'loading', { text: 'Завантаження версій…' });
    Versions.list(semId).then(function (rows) {
      if (token !== st.token || !st.sem || st.sem.id !== semId || !document.contains(box)) return;
      st.versions = rows || [];
      renderVersions(box);
    }, function () {
      if (token !== st.token || !st.sem || st.sem.id !== semId || !document.contains(box)) return;
      UI.state(box, 'error', {
        text: 'Не вдалося завантажити версії', actionLabel: 'Спробувати ще',
        onAction: function () { if (st.sem && st.sem.id === semId) loadVersions(); }
      });
    });
  }

  function renderVersions(box) {
    var rows = st.versions || [];
    var head = '<div class="card-head"><h2 class="card-title">Версії розкладу</h2><span class="sp"></span>' +
      '<button type="button" class="btn btn-sm" data-compare disabled>Порівняти</button></div>';
    if (!rows.length) {
      box.innerHTML = head;
      var empty = document.createElement('div');
      box.appendChild(empty);
      UI.state(empty, 'empty', { text: 'Версій ще немає' });
      return;
    }
    box.innerHTML = head + '<div class="tbl-wrap"><table class="tbl sem-ver-tbl">' +
      '<thead><tr><th class="ver-pick"></th><th>№</th><th>Створено</th><th>Джерело</th>' +
      '<th class="r">Розміщено</th><th class="r">Не розміщено</th><th class="r">Штраф</th><th></th><th></th></tr></thead><tbody>' +
      rows.map(function (v) {
        var id = esc(v.id);
        var pub = !!v.is_published;
        return '<tr>' +
          '<td class="ver-pick"><input type="checkbox" data-ver-check="' + id + '" aria-label="Порівняти версію ' + esc(v.number) + '"></td>' +
          '<td class="num">' + esc(v.number) + '</td>' +
          '<td class="num">' + esc(verStamp(v)) + '</td>' +
          '<td>' + esc(Versions.sourceText(v)) + '</td>' +
          '<td class="num r">' + esc(verMetric(v, 'placed')) + '</td>' +
          '<td class="num r">' + esc(verMetric(v, 'unassigned')) + '</td>' +
          '<td class="num r">' + esc(verPenalty(v)) + '</td>' +
          '<td>' + (pub ? 'опубліковано' : '') + '</td>' +
          '<td class="act"><div class="sem-ver-actions">' +
            (pub ? '' : '<button type="button" class="btn btn-sm" data-ver-act="publish" data-ver-id="' + id + '">Опублікувати</button>') +
            '<button type="button" class="btn btn-sm btn-ghost" data-ver-act="restore" data-ver-id="' + id + '">Відновити</button>' +
          '</div></td></tr>' +
          '<tr class="ver-cf"><td colspan="9">' +
            '<div class="danger sem-ver-confirm" data-ver-pub="' + id + '"></div>' +
            '<div class="danger sem-ver-confirm" data-ver-res="' + id + '"></div>' +
          '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="muted sm ver-compare" data-compare-line hidden></p>';
    st.verSel = [];
    syncCompare(box);
  }

  function syncCompare(box) {
    var two = st.verSel.length === 2;
    var btn = box.querySelector('[data-compare]');
    if (btn) btn.disabled = !two;
    Array.prototype.forEach.call(box.querySelectorAll('[data-ver-check]'), function (cb) {
      cb.disabled = two && !cb.checked;
    });
  }

  function hideCompare(box) {
    var line = box.querySelector('[data-compare-line]');
    if (!line) return;
    line.hidden = true;
    line.textContent = '';
  }

  function signedDelta(n) {
    n = Number(n) || 0;
    return n >= 0 ? '+' + n : '−' + Math.abs(n);
  }

  function penText(p) { return p == null ? '—' : String(p); }

  function compareVersions(box) {
    if (st.verSel.length !== 2 || !st.sem) return;
    var a = st.verSel[0], b = st.verSel[1];
    var semId = st.sem.id, token = st.token;
    var line = box.querySelector('[data-compare-line]');
    var pair = a + '|' + b;
    Versions.compare(a, b).then(function (res) {
      if (token !== st.token || !st.sem || st.sem.id !== semId || !document.contains(box) || !line) return;
      if (st.verSel.length !== 2 || st.verSel[0] + '|' + st.verSel[1] !== pair) return;
      var pen = (res && res.penalty) || {};
      var moved = Number(res && res.moved) || 0;
      line.textContent = 'Переміщено ' + plural(moved, 'заняття', 'заняття', 'занять') +
        ', не розміщено ' + signedDelta(res && res.unplaced_delta) +
        ', штраф ' + penText(pen.a) + ' → ' + penText(pen.b);
      line.hidden = false;
    }, function (err) {
      if (line) { line.hidden = true; line.textContent = ''; }
      UI.toast(errText(err), { type: 'err', timeout: 8000 });
    });
  }

  function verError(prefix, err) {
    var bare = err && err.data && err.data.code === 'generation_running';
    UI.toast(bare ? errText(err) : prefix + ': ' + errText(err), { type: 'err', timeout: 8000 });
  }

  function askVersionAction(box, act, id) {
    var v = findVersion(id);
    if (!v) return;
    var host = box.querySelector('[data-ver-' + (act === 'publish' ? 'pub' : 'res') + '="' + id + '"]');
    if (!host) return;
    Array.prototype.forEach.call(box.querySelectorAll('.sem-ver-confirm.is-confirm'), function (h) {
      if (h !== host) h.classList.remove('is-confirm');
    });
    if (act === 'publish') {
      UI.confirmInline(host, {
        warning: 'Публічний розклад і кабінети викладачів показуватимуть цю версію після підтвердження.',
        question: 'Опублікувати версію ' + v.number + '?', yes: 'Так, опублікувати', no: 'Скасувати',
        onYes: function () { return publishVersion(v); }
      });
    } else {
      UI.confirmInline(host, {
        warning: 'Поточний розклад семестру буде замінено цією версією. Дію не можна скасувати.',
        question: 'Відновити версію ' + v.number + '?', yes: 'Так, відновити', no: 'Скасувати',
        onYes: function () { return restoreVersion(v); }
      });
    }
    host.scrollIntoView({ block: 'nearest' });
  }

  function publishVersion(v) {
    var semId = st.sem ? st.sem.id : null, token = st.token;
    return Versions.publish(v.id).then(function (res) {
      var n = Number(res && res.published) || 0;
      var msg = 'Опубліковано: ' + plural(n, 'заняття', 'заняття', 'занять');
      var skipped = Number(res && res.skipped) || 0;
      if (skipped > 0) msg += ', пропущено ' + plural(skipped, 'заняття', 'заняття', 'занять');
      var room = Number(res && res.room_cleared) || 0;
      if (room > 0) msg += ', без аудиторії ' + room;
      UI.toast(msg, { type: 'ok' });
      if (token === st.token && st.sem && st.sem.id === semId) loadVersions();
    }, function (err) { verError('Не вдалося опублікувати версію', err); });
  }

  function restoreVersion(v) {
    var semId = st.sem ? st.sem.id : null, token = st.token;
    return Versions.restore(v.id).then(function (res) {
      var n = Number(res && res.restored) || 0;
      var msg = 'Відновлено: ' + plural(n, 'заняття', 'заняття', 'занять');
      var skipped = Number(res && res.skipped) || 0;
      if (skipped > 0) msg += ', пропущено ' + plural(skipped, 'заняття', 'заняття', 'занять');
      var room = Number(res && res.room_cleared) || 0;
      if (room > 0) msg += ', без аудиторії ' + room;
      UI.toast(msg, { type: 'ok' });
      if (semId != null) Checks.invalidate(semId);
      if (token === st.token && st.sem && st.sem.id === semId) loadVersions();
    }, function (err) { verError('Не вдалося відновити версію', err); });
  }

  /* ---------- «Календар» step ---------- */
  function renderCalendarView(el, sem) {
    var days = Math.round((new Date(sem.end_date + 'T00:00:00') - new Date(sem.start_date + 'T00:00:00')) / 864e5);
    el.innerHTML = '<div class="stack">' +
      '<div class="card"><div class="card-head"><h2 class="card-title">Про семестр</h2><span class="sp"></span>' +
      '<button type="button" class="btn btn-sm" data-edit' + (st.lessons ? '' : ' disabled title="Завантаження даних семестру…"') + '>' + ic('edit', 14) + 'Редагувати</button></div>' +
      '<dl class="kv"><dt>Назва</dt><dd>' + esc(sem.name) + '</dd><dt>Початок</dt><dd>' + esc(SemCalendar.fmtDate(sem.start_date)) + '</dd>' +
      '<dt>Кінець</dt><dd>' + esc(SemCalendar.fmtDate(sem.end_date)) + '</dd><dt>Тривалість</dt><dd class="num">' + esc(plural(days, 'день', 'дні', 'днів')) + '</dd>' +
      '<dt>Статус</dt><dd>' + (sem.is_current ? 'поточний' : 'не поточний') + '</dd></dl></div>' +
      '<div data-calendar class="stack"></div>' +
      '<div class="danger" id="semDanger" style="margin-top:8px"><div class="grow"><b>Видалити семестр</b><div class="muted sm">Разом із семестром буде видалено всі його слоти та заняття.</div></div>' +
      '<button type="button" class="btn btn-sm btn-danger-ghost" data-confirm data-del>' + ic('trash', 14) + 'Видалити</button></div></div>';
    el.querySelector('[data-edit]').addEventListener('click', function () { openForm(sem); });
    el.querySelector('[data-del]').addEventListener('click', function () { confirmDelete(sem); });
    st.calendar = SemCalendar.mount(el.querySelector('[data-calendar]'), sem, {
      onChange: function () { refresh(); }
    });
  }

  function confirmDelete(sem) {
    UI.confirmInline(document.getElementById('semDanger'), {
      warning: 'Це призведе до видалення всіх слотів та занять цього семестру. Дію не можна скасувати.',
      question: 'Видалити семестр «' + (sem.name || '') + '»?', yes: 'Так, видалити', no: 'Скасувати',
      onYes: function () {
        return apiRequest('/semesters/' + sem.id + '/', 'DELETE').then(function () {
          UI.toast('Семестр видалено', { type: 'ok' });
          Checks.invalidate(sem.id);
          return loadSemesters().then(function () { go('list=1'); });
        }, function (err) { UI.toast('Помилка при видаленні: ' + errText(err), { type: 'err' }); });
      }
    });
  }

  /* ---------- generation ---------- */
  function askGenerate() {
    var btn = document.querySelector('[data-generate]');
    if (!st.sem || !st.lessons || st.run || (btn && btn.disabled)) return;
    var L = st.lessons, unlocked = L.total - L.locked;
    var warning = L.total
      ? 'Буде видалено ' + plural(unlocked, 'незаблоковане заняття', 'незаблоковані заняття', 'незаблокованих занять') +
        ' цього семестру, і розклад буде складено заново з навчальних планів.' +
        (L.locked ? ' Заблоковані заняття (' + L.locked + ') залишаться.' : '')
      : 'Розклад цього семестру буде складено з навчальних планів. Генерація може тривати кілька хвилин.';
    var host = document.getElementById('genConfirm');
    var opts = Generation.mountOptions(host);
    UI.confirmInline(host, { warning: warning, question: 'Згенерувати розклад для «' + st.sem.name + '»?',
      yes: 'Так, згенерувати', no: 'Скасувати', onYes: function () { runGenerate(opts.get()); } });
    host.scrollIntoView({ block: 'nearest' });
  }

  function finishRun(run) {
    st.run = null;
    paintGenerate();
    var result = (run && run.result) || {};
    var created = Number(result.created) || 0;
    var unassigned = Number(result.unassigned) || 0;
    var msg = 'Генерацію завершено: розміщено ' + created + ', не розміщено ' + unassigned;
    var opt = result.optimisation;
    if (opt && opt.start && Number(opt.start.total) > 0) {
      var total = result.metrics ? Number(result.metrics.total) || 0 : 0;
      var pct = Math.round((1 - total / Number(opt.start.total)) * 100);
      msg += ', штраф ' + (pct === 0 ? '0 %' : pct < 0 ? '+' + Math.abs(pct) + ' %' : '−' + pct + ' %');
    }
    var blocks = (result.issues || []).filter(function (i) { return i && i.severity === 'block'; });
    if (blocks.length) {
      msg += '. Причина: ' + (blocks[0].detail || '');
      if (blocks.length > 1) msg += ' та ще ' + (blocks.length - 1);
    }
    UI.toast(msg, {
      type: (unassigned > 0 || blocks.length) ? 'warn' : 'ok', timeout: 10000,
      action: { label: 'Відкрити розклад', onClick: function () { location.href = '/admin/schedule/'; } }
    });
    return refresh();
  }

  function failRun(err) {
    st.run = null;
    paintGenerate();
    UI.toast('Помилка генерації: ' + errText(err), { type: 'err', timeout: 8000 });
  }

  function runGenerate(opts) {
    if (st.run || !st.sem) return;
    var join = ++genSeq;
    var semId = st.sem.id;
    st.run = { status: 'running', progress: 0, stage: 'snapshot' };
    paintGenerate();
    UI.toast('Генерація розпочата, зачекайте…', { timeout: 6000 });
    var onProgress = function (run) {
      if (join !== genSeq || !st.sem || st.sem.id !== semId) return;
      st.run = run;
      paintGenerate();
    };
    return Generation.start(semId, {
      mode: opts.mode, timeBudget: opts.timeBudget, onProgress: onProgress,
      onAttach: function (run) {
        if (join !== genSeq || !st.sem || st.sem.id !== semId) return;
        st.run = run;
        paintGenerate();
        UI.toast('Генерація вже триває — показуємо її хід', { timeout: 6000 });
      }
    }).then(function (run) {
      if (join !== genSeq || !st.sem || st.sem.id !== semId) return;
      return finishRun(run);
    }, function (err) {
      if (join !== genSeq || !st.sem || st.sem.id !== semId) return;
      failRun(err);
    });
  }

  /* ---------- create / edit drawer ---------- */
  function timeRow(a, b) {
    return '<div class="time-row"><span class="n"></span>' +
      '<input type="time" class="input slot-start" value="' + esc(a || '') + '" required aria-label="Початок пари">' +
      '<span class="muted">–</span><input type="time" class="input slot-end" value="' + esc(b || '') + '" required aria-label="Кінець пари">' +
      '<button type="button" class="icon-btn sm bare" data-rm-time aria-label="Прибрати пару">' + ic('x', 14) + '</button></div>';
  }

  function formHtml(sem) {
    var c = (sem && sem.configuration) || {};
    var times = c.time_schedule && c.time_schedule.length ? c.time_schedule : DEFAULT_TIMES;
    var weekends = c.weekends || ['Saturday', 'Sunday'];
    return '<form class="sem-form" id="semForm" novalidate>' +
      '<div class="field"><label for="fName">Назва семестру <span class="req">*</span></label>' +
      '<input class="input" id="fName" required placeholder="Наприклад: Осінній 2025" value="' + esc(sem ? sem.name : '') + '"></div>' +
      '<div class="form-grid"><div class="field"><label for="fStart">Дата початку <span class="req">*</span></label>' +
      '<input type="date" class="input" id="fStart" required value="' + esc(sem ? sem.start_date : '') + '"></div>' +
      '<div class="field"><label for="fEnd">Дата завершення <span class="req">*</span></label>' +
      '<input type="date" class="input" id="fEnd" required value="' + esc(sem ? sem.end_date : '') + '">' +
      '<span class="help field-err" data-err-for="end_date" hidden></span></div></div>' +
      '<label class="check-row"><input type="checkbox" id="fGen"> Згенерувати часові слоти</label>' +
      (sem ? '<p class="muted sm" style="margin-top:-8px">Без цієї позначки слоти синхронізуються з уже збереженими налаштуваннями.</p>' : '') +
      '<div class="cfg-block" id="fCfg" hidden>' +
      '<span class="help field-err" data-err-for="generation_config" hidden></span>' +
      '<div class="field"><span class="label">Вихідні дні</span><div class="days" role="group" aria-label="Вихідні дні">' +
      DAYS.map(function (d) {
        var on = weekends.indexOf(d[0]) !== -1;
        return '<button type="button" class="' + (on ? 'is-on' : '') + '" aria-pressed="' + on + '" data-day="' + d[0] + '">' + d[1] + '</button>';
      }).join('') + '</div>' +
      '<span class="help field-err" data-err-for="weekends" hidden></span></div>' +
      '<div class="field"><span class="label">Розклад дзвінків</span><div class="time-rows" id="fTimes">' +
      times.map(function (t) { return timeRow(t[0], t[1]); }).join('') + '</div>' +
      '<div><button type="button" class="btn btn-sm btn-ghost" data-add-time>' + ic('plus', 14) + 'Додати пару</button></div>' +
      '<span class="help field-err" data-err-for="time_schedule" hidden></span></div>' +
      SemConfig.html(c, { start: (sem && sem.start_date) || '', end: (sem && sem.end_date) || '' }) +
      '</div></form>';
  }

  function numberTimes(form) {
    Array.prototype.forEach.call(form.querySelectorAll('.time-row .n'), function (n, i) { n.textContent = (i + 1) + '.'; });
  }

  function collect(form) {
    var data = {
      name: form.querySelector('#fName').value.trim(),
      start_date: form.querySelector('#fStart').value,
      end_date: form.querySelector('#fEnd').value
    };
    if (form.querySelector('#fGen').checked) {
      var cal = SemConfig.read(form.querySelector('#fCfg'));
      data.generation_config = {
        weekends: Array.prototype.map.call(form.querySelectorAll('[data-day].is-on'), function (b) { return b.getAttribute('data-day'); }),
        time_schedule: Array.prototype.map.call(form.querySelectorAll('.time-row'), function (r) {
          return [r.querySelector('.slot-start').value, r.querySelector('.slot-end').value];
        }),
        dates_excluded: cal.dates_excluded,
        dates_included: cal.dates_included,
        day_time_excluded: cal.day_time_excluded,
        date_time_excluded: cal.date_time_excluded
      };
    }
    return data;
  }

  function validate(form, data) {
    var bad = null;
    ['#fName', '#fStart', '#fEnd'].forEach(function (s) {
      var el = form.querySelector(s), empty = !el.value.trim();
      el.classList.toggle('is-err', empty);
      if (empty && !bad) bad = el;
    });
    if (bad) { bad.focus(); UI.toast('Заповніть обовʼязкові поля', { type: 'err' }); return false; }
    if (data.end_date < data.start_date) {
      form.querySelector('#fEnd').classList.add('is-err');
      UI.toast('Дата завершення раніше за дату початку', { type: 'err' });
      return false;
    }
    if (data.generation_config && data.generation_config.time_schedule.some(function (t) { return !t[0] || !t[1]; })) {
      UI.toast('Вкажіть початок і кінець кожної пари', { type: 'err' });
      return false;
    }
    return true;
  }

  function openForm(sem) {
    var foot = '<div class="danger sem-confirm" id="fFoot"><span data-confirm class="row">' +
      '<button type="button" class="btn btn-ghost" data-cancel>Скасувати</button>' +
      '<button type="submit" form="semForm" class="btn btn-primary" data-save>Зберегти</button></span></div>';
    var dr = UI.drawer({ title: sem ? 'Редагувати семестр' : 'Новий семестр', body: formHtml(sem), foot: foot });
    var form = dr.el.querySelector('#semForm');
    var cfg = form.querySelector('#fCfg');
    numberTimes(form);
    SemConfig.setPeriods(cfg, form.querySelectorAll('.time-row').length);
    SemConfig.bind(cfg, function () { return form.querySelectorAll('.time-row').length; });

    form.querySelector('#fGen').addEventListener('change', function (e) { cfg.hidden = !e.target.checked; });
    ['#fStart', '#fEnd'].forEach(function (s) {
      form.querySelector(s).addEventListener('change', function () {
        SemConfig.setRange(cfg, form.querySelector('#fStart').value, form.querySelector('#fEnd').value);
      });
    });
    form.addEventListener('click', function (e) {
      var day = e.target.closest('[data-day]');
      if (day) { var on = day.classList.toggle('is-on'); day.setAttribute('aria-pressed', String(on)); return; }
      if (e.target.closest('[data-add-time]')) {
        form.querySelector('#fTimes').insertAdjacentHTML('beforeend', timeRow('', ''));
        numberTimes(form);
        SemConfig.setPeriods(cfg, form.querySelectorAll('.time-row').length);
        form.querySelector('#fTimes .time-row:last-child .slot-start').focus();
        return;
      }
      var rm = e.target.closest('[data-rm-time]');
      if (rm) {
        var row = rm.closest('.time-row');
        var idx = Array.prototype.indexOf.call(form.querySelectorAll('.time-row'), row);
        row.remove();
        numberTimes(form);
        SemConfig.dropPeriod(cfg, idx + 1);
        SemConfig.setPeriods(cfg, form.querySelectorAll('.time-row').length);
      }
    });
    dr.el.querySelector('[data-cancel]').addEventListener('click', dr.close);

    var footHost = dr.el.querySelector('#fFoot');
    var saveBtn = dr.el.querySelector('[data-save]');

    function askScheduleDeletion(data) {
      UI.confirmInline(footHost, {
        warning: 'Цей семестр вже має згенерований розклад. Редагування параметрів семестру призведе до повного видалення поточного розкладу.',
        question: 'Продовжити?', yes: 'Так, видалити та змінити', no: 'Скасувати',
        onYes: function () {
          var d = Object.assign({}, data, { confirm_schedule_deletion: true });
          return save(d);
        }
      });
    }

    function save(data) {
      saveBtn.disabled = true; saveBtn.textContent = 'Збереження…';
      var req = sem ? apiRequest('/semesters/' + sem.id + '/', 'PUT', data) : apiRequest('/semesters/', 'POST', data);
      return req.then(function (res) {
        UI.toast(sem ? 'Семестр оновлено' : 'Семестр створено', { type: 'ok' });
        if (sem) Checks.invalidate(sem.id);
        dr.close();
        return loadSemesters().then(function () {
          var id = sem ? sem.id : res && res.id;
          if (sem) { st.checks = null; st.sem = null; }
          go(id ? 'id=' + encodeURIComponent(id) + (sem && st.view === 'calendar' ? '&view=calendar' : '') : 'list=1', !!sem);
        });
      }, function (err) {
        saveBtn.disabled = false; saveBtn.textContent = 'Зберегти';
        if (err.status === 400 && err.data && err.data.code === 'invalid_calendar') {
          var errors = err.data.errors || [];
          var cfgFailed = errors.some(function (x) {
            return /^(generation_config|time_schedule|weekends|dates_excluded|dates_included|day_time_excluded|date_time_excluded)(\[|\.|$)/.test(String(x && x.field || ''));
          });
          if (cfgFailed) {
            form.querySelector('#fGen').checked = true;
            cfg.hidden = false;
          }
          var unmatched = SemConfig.showErrors(form, errors);
          var msg = err.data.detail || 'Помилка збереження';
          unmatched.forEach(function (u) { if (u.detail) msg += '; ' + u.detail; });
          UI.toast(msg, { type: 'err', timeout: 8000 });
          return;
        }
        if (sem && err.status === 409 && !data.confirm_schedule_deletion) {
          setTimeout(function () { askScheduleDeletion(data); }, 0);
          return;
        }
        if (sem && err.status >= 500) {
          UI.toast('Сервер не зміг оновити семестр (помилка ' + err.status + '). Якщо в семестрі вже є розклад, бекенд поки не дозволяє змінювати його параметри.', { type: 'err', timeout: 10000 });
          return;
        }
        UI.toast('Помилка: ' + errText(err), { type: 'err', timeout: 8000 });
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      SemConfig.clearErrors(form);
      if (saveBtn.disabled) return;
      var data = collect(form);
      if (!validate(form, data)) return;
      var hasSchedule = sem && (sem.is_generated || sem.schedule ||
        (st.sem && st.sem.id === sem.id && st.lessons && st.lessons.total > 0));
      if (hasSchedule) { askScheduleDeletion(data); return; }
      save(data);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
