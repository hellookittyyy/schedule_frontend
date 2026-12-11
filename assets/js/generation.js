/* Background generation runs (plan 0007): start/follow/active polling, summary rows, options row.
   Classic script: window.Generation. Needs api.js (apiRequest). */
(function () {
  'use strict';

  var POLL_MS = 1000;
  var MAX_MS = 600000;
  var LS_KEY = 'schedule.genOptions';
  var BUDGETS = [5, 10, 30, 60];

  var STAGES = {
    snapshot: 'Підготовка даних',
    placement: 'Розміщення занять',
    optimisation: 'Оптимізація',
    saving: 'Збереження'
  };

  var STOPPED = {
    iterations: 'ліміт ітерацій',
    stale: 'без покращень',
    time: 'ліміт часу',
    nothing_to_move: 'нічого переставляти'
  };

  var defaultTimer = function (cb, ms) { return window.setTimeout(cb, ms); };
  var defaultNow = function () { return Date.now(); };
  var scheduleTimer = defaultTimer;
  var clock = defaultNow;

  function _setTimer(fn) {
    scheduleTimer = typeof fn === 'function' ? fn : defaultTimer;
  }

  function _setNow(fn) {
    clock = typeof fn === 'function' ? fn : defaultNow;
  }

  function networkError(cause) {
    var err = new Error("Немає зв'язку з сервером. Генерація могла тривати далі — оновіть сторінку пізніше.");
    err.status = 0;
    err.data = null;
    err.cause = cause;
    return err;
  }

  function follow(runId, opts) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      var startedAt = clock();
      var failures = 0;
      var stopped = false;

      function detach() {
        window.removeEventListener('pagehide', onPageHide);
      }

      function onPageHide() {
        stopped = true;
        detach();
      }

      function stop() {
        stopped = true;
        detach();
      }

      function succeed(run) {
        if (stopped) return;
        stop();
        resolve(run);
      }

      function fail(err) {
        if (stopped) return;
        stop();
        reject(err);
      }

      window.addEventListener('pagehide', onPageHide);

      function tick() {
        if (stopped) return;
        if (clock() - startedAt > MAX_MS) {
          var slow = new Error('Генерація триває задовго — оновіть сторінку пізніше');
          slow.status = 0;
          fail(slow);
          return;
        }
        apiRequest('/generation_runs/' + encodeURIComponent(runId) + '/').then(function (run) {
          if (stopped) return;
          failures = 0;
          if (typeof opts.onProgress === 'function') opts.onProgress(run);
          if (run.status === 'done') {
            succeed(run);
            return;
          }
          if (run.status === 'failed') {
            var err = new Error(run.error || 'Генерацію не виконано');
            err.status = 0;
            err.data = null;
            err.run = run;
            fail(err);
            return;
          }
          scheduleTimer(tick, POLL_MS);
        }, function (err) {
          if (stopped) return;
          if (err && typeof err.status === 'number' && err.status !== 0) {
            fail(err);
            return;
          }
          failures++;
          if (failures >= 3) {
            fail(networkError(err));
            return;
          }
          scheduleTimer(tick, POLL_MS);
        });
      }

      tick();
    });
  }

  function start(semId, opts) {
    opts = opts || {};
    var mode = opts.mode === 'optimise' ? 'optimise' : 'greedy';
    var body = { semester_id: semId, mode: mode };
    if (mode === 'optimise') body.time_budget = opts.timeBudget != null ? opts.timeBudget : 10;
    if (opts.seed != null) body.seed = opts.seed;
    return apiRequest('/generation_runs/', 'POST', body).then(function (run) {
      return follow(run.id, opts);
    }, function (err) {
      if (err && err.status === 0) {
        throw networkError(err);
      }
      if (err && err.status === 409 && err.data && err.data.code === 'generation_running' && err.data.run) {
        if (typeof opts.onAttach === 'function') opts.onAttach(err.data.run);
        return follow(err.data.run.id, opts);
      }
      throw err;
    });
  }

  function active(semId) {
    return apiRequest('/generation_runs/?semester=' + encodeURIComponent(semId) + '&active=true').then(function (data) {
      var list = Array.isArray(data) ? data : (data && Array.isArray(data.results) ? data.results : []);
      return list[0] || null;
    });
  }

  function number(value) {
    return value == null ? 0 : value;
  }

  function percent(total, startTotal) {
    var pct = Math.round((1 - total / startTotal) * 100);
    if (pct === 0) return '0 %';
    if (pct < 0) return '+' + Math.abs(pct) + ' %';
    return '−' + pct + ' %';
  }

  function summary(result) {
    result = result || {};
    var metrics = result.metrics || {};
    var opt = result.optimisation || null;
    var from = opt && opt.start ? opt.start : null;
    var total = number(metrics.total);
    var rows = [
      { label: 'Розміщено', value: String(number(result.created)) },
      { label: 'Не розміщено', value: String(number(result.unassigned)) },
      { label: 'Штраф', value: String(total) },
      { label: 'Вікна груп', value: String(number(metrics.group_gaps)) },
      { label: 'Вікна викладачів', value: String(number(metrics.teacher_gaps)) },
      { label: 'Пізні пари', value: String(number(metrics.late)) }
    ];
    if (from && number(from.total) > 0) {
      rows[2].value = total + ', було ' + number(from.total) + ', ' + percent(total, number(from.total));
    }
    if (from) {
      rows[3].value = number(metrics.group_gaps) + ', було ' + number(from.group_gaps);
      rows[4].value = number(metrics.teacher_gaps) + ', було ' + number(from.teacher_gaps);
      rows[5].value = number(metrics.late) + ', було ' + number(from.late);
    }
    if (opt) {
      rows.push({ label: 'Ітерацій', value: String(number(opt.iterations)) });
      rows.push({ label: 'Зупинка', value: STOPPED[opt.stopped_by] || '—' });
    }
    if (result.version && result.version.number != null) {
      rows.push({ label: 'Збережено як версію', value: String(result.version.number) });
    }
    return rows;
  }

  function loadPrefs() {
    var prefs = { mode: 'greedy', timeBudget: 10 };
    try {
      var raw = window.localStorage.getItem(LS_KEY);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && (saved.mode === 'greedy' || saved.mode === 'optimise')) prefs.mode = saved.mode;
        var budget = parseInt(saved && saved.timeBudget, 10);
        if (BUDGETS.indexOf(budget) !== -1) prefs.timeBudget = budget;
      }
    } catch (e) {}
    return prefs;
  }

  function savePrefs(prefs) {
    try { window.localStorage.setItem(LS_KEY, JSON.stringify(prefs)); } catch (e) {}
  }

  function readDom(root) {
    var on = root.querySelector('[data-gen-mode].is-on');
    var select = root.querySelector('select');
    var mode = on && on.getAttribute('data-gen-mode') === 'optimise' ? 'optimise' : 'greedy';
    var budget = select ? parseInt(select.value, 10) : 10;
    return { mode: mode, timeBudget: budget };
  }

  function mountOptions(host) {
    if (!host) return { get: function () { return { mode: 'greedy', timeBudget: 10 }; } };
    var existing = host.querySelector('.gen-opts');
    if (existing) return { get: function () { return readDom(existing); } };

    var prefs = loadPrefs();
    var root = document.createElement('div');
    root.className = 'gen-opts';

    var seg = document.createElement('div');
    seg.className = 'seg';
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Режим генерації');

    var greedy = document.createElement('button');
    greedy.type = 'button';
    greedy.setAttribute('data-gen-mode', 'greedy');
    greedy.textContent = 'Швидко';
    var optimise = document.createElement('button');
    optimise.type = 'button';
    optimise.setAttribute('data-gen-mode', 'optimise');
    optimise.textContent = 'Оптимізувати';
    seg.appendChild(greedy);
    seg.appendChild(optimise);

    var label = document.createElement('label');
    label.className = 'gen-time';
    label.appendChild(document.createTextNode('Час '));
    var select = document.createElement('select');
    select.className = 'select sm';
    select.setAttribute('aria-label', 'Часовий бюджет');
    BUDGETS.forEach(function (budget) {
      var option = document.createElement('option');
      option.value = String(budget);
      option.textContent = budget + ' с';
      select.appendChild(option);
    });
    select.value = String(prefs.timeBudget);
    label.appendChild(select);

    greedy.classList.toggle('is-on', prefs.mode === 'greedy');
    optimise.classList.toggle('is-on', prefs.mode === 'optimise');
    label.hidden = prefs.mode !== 'optimise';

    root.appendChild(seg);
    root.appendChild(label);
    host.insertBefore(root, host.firstChild);

    function current() {
      return {
        mode: optimise.classList.contains('is-on') ? 'optimise' : 'greedy',
        timeBudget: parseInt(select.value, 10)
      };
    }

    function setMode(mode) {
      greedy.classList.toggle('is-on', mode === 'greedy');
      optimise.classList.toggle('is-on', mode === 'optimise');
      label.hidden = mode !== 'optimise';
      savePrefs(current());
    }

    greedy.addEventListener('click', function () { setMode('greedy'); });
    optimise.addEventListener('click', function () { setMode('optimise'); });
    select.addEventListener('change', function () { savePrefs(current()); });

    return { get: current };
  }

  window.Generation = {
    STAGES: STAGES,
    start: start,
    follow: follow,
    active: active,
    summary: summary,
    mountOptions: mountOptions,
    _setTimer: _setTimer,
    _setNow: _setNow
  };
})();
