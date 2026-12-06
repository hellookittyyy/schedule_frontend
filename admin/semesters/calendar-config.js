/* Calendar constraints editor for the semester form (plan 0004 T1).
   Four blocks: excluded dates, extra working dates, weekly blocked periods,
   blocked periods on a date. Classic script: window.SemConfig. */
(function () {
  'use strict';

  var esc = function (s) { return UI.escapeHtml(s); };
  var ic = function (n, size) { return Icons.svg(n, { size: size || 16 }); };

  var WEEKDAYS = [
    ['Monday', 'Пн'], ['Tuesday', 'Вт'], ['Wednesday', 'Ср'], ['Thursday', 'Чт'],
    ['Friday', 'Пт'], ['Saturday', 'Сб'], ['Sunday', 'Нд']
  ];

  function qsa(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }

  function rangeAttrs(min, max) {
    return (min ? ' min="' + esc(min) + '"' : '') + (max ? ' max="' + esc(max) + '"' : '');
  }

  function togglesHtml(n, on, wd) {
    var html = '';
    for (var p = 1; p <= n; p++) {
      var active = !!(on && on[p]);
      html += '<button type="button" class="p-toggle' + (active ? ' is-on' : '') + '"' +
        (wd ? ' data-wd="' + esc(wd) + '"' : '') + ' data-p="' + p + '" aria-pressed="' +
        (active ? 'true' : 'false') + '">' + p + '</button>';
    }
    return html;
  }

  function onMap(container) {
    var map = {};
    qsa(container, '[data-p].is-on').forEach(function (b) { map[Number(b.getAttribute('data-p'))] = true; });
    return map;
  }

  function dateRowHtml(value, min, max) {
    return '<div class="date-row">' +
      '<input type="date" class="input"' + rangeAttrs(min, max) + ' value="' + esc(value || '') + '">' +
      '<button type="button" class="icon-btn sm bare" data-rm-date aria-label="Прибрати дату">' + ic('x', 14) + '</button>' +
      '</div>';
  }

  function datedRowHtml(value, n, periods, min, max) {
    var on = {};
    (periods || []).forEach(function (p) { on[Number(p)] = true; });
    return '<div class="dated-row">' +
      '<input type="date" class="input"' + rangeAttrs(min, max) + ' value="' + esc(value || '') + '">' +
      '<span class="cfg-toggles">' + togglesHtml(n, on) + '</span>' +
      '<button type="button" class="icon-btn sm bare" data-rm-dated aria-label="Прибрати дату">' + ic('x', 14) + '</button>' +
      '</div>';
  }

  function addBtn(attr, value) {
    return '<div><button type="button" class="btn btn-sm btn-ghost" ' + attr + '="' + esc(value) + '">' +
      ic('plus', 14) + 'Додати дату</button></div>';
  }

  function listBlock(title, field, values, min, max) {
    return '<div class="field"><span class="label">' + esc(title) + '</span>' +
      '<div data-list="' + field + '">' +
      (values || []).map(function (v) { return dateRowHtml(v, min, max); }).join('') +
      '</div>' +
      '<span class="help field-err" data-err-for="' + field + '" hidden></span>' +
      addBtn('data-add-date', field) +
      '</div>';
  }

  function weeklyBlock(n, dayTime) {
    var rows = WEEKDAYS.map(function (d) {
      var on = dayTime && dayTime[d[0]] || [];
      var map = {};
      on.forEach(function (p) { map[Number(p)] = true; });
      return '<div class="cfg-wd" data-wd-row="' + d[0] + '"><span class="wd">' + d[1] + '</span>' +
        '<span class="cfg-toggles">' + togglesHtml(n, map, d[0]) + '</span></div>';
    }).join('');
    return '<div class="field"><span class="label">Заблоковані пари щотижня</span>' +
      '<div class="cfg-grid" data-weekly>' + rows + '</div>' +
      '<span class="help">Пари, недоступні для планування щотижня (наприклад, кураторська година).</span>' +
      '<span class="help field-err" data-err-for="day_time_excluded" hidden></span>' +
      '</div>';
  }

  function datedBlock(n, dateTime, min, max) {
    var rows = Object.keys(dateTime || {}).map(function (date) {
      return datedRowHtml(date, n, dateTime[date], min, max);
    }).join('');
    return '<div class="field"><span class="label">Заблоковані пари на дату</span>' +
      '<div data-dated>' + rows + '</div>' +
      '<span class="help field-err" data-err-for="date_time_excluded" hidden></span>' +
      addBtn('data-add-dated', '') +
      '</div>';
  }

  function html(config, opts) {
    var c = config || {};
    opts = opts || {};
    var start = opts.start || '';
    var end = opts.end || '';
    var n = (c.time_schedule || []).length;
    return '<div data-cal-config' +
      (start ? ' data-start="' + esc(start) + '"' : '') +
      (end ? ' data-end="' + esc(end) + '"' : '') + '>' +
      listBlock('Святкові дні (без пар)', 'dates_excluded', c.dates_excluded, start, end) +
      listBlock('Додаткові робочі дні', 'dates_included', c.dates_included, start, end) +
      weeklyBlock(n, c.day_time_excluded) +
      datedBlock(n, c.date_time_excluded, start, end) +
      '</div>';
  }

  function dateValues(root, field) {
    var out = [], seen = {};
    qsa(root, '[data-list="' + field + '"] .date-row input[type="date"]').forEach(function (inp) {
      var v = (inp.value || '').trim();
      if (!v || seen[v]) return;
      seen[v] = true;
      out.push(v);
    });
    return out;
  }

  function read(root) {
    var weekly = {};
    qsa(root, '[data-weekly] [data-wd].is-on').forEach(function (b) {
      var wd = b.getAttribute('data-wd');
      (weekly[wd] = weekly[wd] || []).push(Number(b.getAttribute('data-p')));
    });
    var dayTime = {};
    WEEKDAYS.forEach(function (d) {
      var list = weekly[d[0]];
      if (list && list.length) dayTime[d[0]] = list.sort(function (a, b) { return a - b; });
    });

    var dated = {}, seenDated = {};
    qsa(root, '[data-dated] .dated-row').forEach(function (row) {
      var inp = row.querySelector('input[type="date"]');
      var v = ((inp && inp.value) || '').trim();
      if (!v || seenDated[v]) return;
      seenDated[v] = true;
      var periods = [];
      qsa(row, '[data-p].is-on').forEach(function (b) { periods.push(Number(b.getAttribute('data-p'))); });
      periods.sort(function (a, b) { return a - b; });
      if (periods.length) dated[v] = periods;
    });

    return {
      dates_excluded: dateValues(root, 'dates_excluded'),
      dates_included: dateValues(root, 'dates_included'),
      day_time_excluded: dayTime,
      date_time_excluded: dated
    };
  }

  function setPeriods(root, n) {
    n = Math.max(0, Number(n) || 0);
    qsa(root, '[data-weekly] .cfg-wd').forEach(function (row) {
      var wd = row.getAttribute('data-wd-row') || '';
      var box = row.querySelector('.cfg-toggles');
      if (!box) return;
      box.innerHTML = togglesHtml(n, onMap(box), wd);
    });
    qsa(root, '[data-dated] .dated-row').forEach(function (row) {
      var box = row.querySelector('.cfg-toggles');
      if (!box) return;
      box.innerHTML = togglesHtml(n, onMap(box));
    });
  }

  function dropPeriod(root, p) {
    p = Number(p);
    if (p < 1) return;
    qsa(root, '.cfg-toggles').forEach(function (box) {
      var dropped = null;
      qsa(box, '[data-p]').forEach(function (b) {
        var n = Number(b.getAttribute('data-p'));
        if (n === p) { dropped = b; return; }
        if (n > p) {
          b.setAttribute('data-p', String(n - 1));
          b.textContent = String(n - 1);
        }
      });
      if (dropped && dropped.parentNode) dropped.parentNode.removeChild(dropped);
    });
  }

  function wrapOf(root) {
    return root.hasAttribute && root.hasAttribute('data-cal-config')
      ? root : root.querySelector('[data-cal-config]');
  }

  function setRange(root, start, end) {
    qsa(root, 'input[type="date"]').forEach(function (inp) {
      if (start) inp.setAttribute('min', start); else inp.removeAttribute('min');
      if (end) inp.setAttribute('max', end); else inp.removeAttribute('max');
    });
    var wrap = wrapOf(root);
    if (wrap) {
      if (start) wrap.setAttribute('data-start', start); else wrap.removeAttribute('data-start');
      if (end) wrap.setAttribute('data-end', end); else wrap.removeAttribute('data-end');
    }
  }

  function currentRange(root) {
    var inp = root.querySelector('input[type="date"]');
    var wrap = wrapOf(root);
    var min = inp ? inp.getAttribute('min') || '' : '';
    var max = inp ? inp.getAttribute('max') || '' : '';
    if (!min && wrap) min = wrap.getAttribute('data-start') || '';
    if (!max && wrap) max = wrap.getAttribute('data-end') || '';
    return { min: min, max: max };
  }

  function bind(root, getPeriods) {
    root.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;

      var addDate = t.closest('[data-add-date]');
      if (addDate && root.contains(addDate)) {
        var field = addDate.getAttribute('data-add-date');
        var list = root.querySelector('[data-list="' + field + '"]');
        if (!list) return;
        var range = currentRange(root);
        list.insertAdjacentHTML('beforeend', dateRowHtml('', range.min, range.max));
        var inp = list.lastElementChild && list.lastElementChild.querySelector('input[type="date"]');
        if (inp) inp.focus();
        return;
      }

      var addDated = t.closest('[data-add-dated]');
      if (addDated && root.contains(addDated)) {
        var box = root.querySelector('[data-dated]');
        if (!box) return;
        var r = currentRange(root);
        box.insertAdjacentHTML('beforeend', datedRowHtml('', Number(getPeriods()) || 0, [], r.min, r.max));
        var last = box.lastElementChild;
        var di = last && last.querySelector('input[type="date"]');
        if (di) di.focus();
        return;
      }

      var rmDate = t.closest('[data-rm-date]');
      if (rmDate && root.contains(rmDate)) {
        var row = rmDate.closest('.date-row');
        if (row) row.remove();
        return;
      }

      var rmDated = t.closest('[data-rm-dated]');
      if (rmDated && root.contains(rmDated)) {
        var dRow = rmDated.closest('.dated-row');
        if (dRow) dRow.remove();
        return;
      }

      var toggle = t.closest('button[data-p]');
      if (toggle && root.contains(toggle)) {
        var on = toggle.classList.toggle('is-on');
        toggle.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    });
  }

  function splitField(field) {
    var m = String(field || '').match(/^([^\[.]+)(?:\[(\d+)\]|\.(.+))?$/);
    if (!m) return { base: String(field || ''), index: null, sub: null };
    return { base: m[1], index: m[2] != null ? Number(m[2]) : null, sub: m[3] || null };
  }

  function markField(root, field) {
    var parts = splitField(field);
    var base = parts.base;
    if (base === 'dates_excluded' || base === 'dates_included') {
      if (parts.index != null) {
        var inp = qsa(root, '[data-list="' + base + '"] input[type="date"]')[parts.index];
        if (inp) inp.classList.add('is-err');
      }
      return;
    }
    if (base === 'time_schedule') {
      var rows = qsa(root, '.time-row');
      var targets = parts.index != null ? (rows[parts.index] ? [rows[parts.index]] : []) : rows;
      targets.forEach(function (row) {
        qsa(row, 'input').forEach(function (i) { i.classList.add('is-err'); });
      });
      return;
    }
    if (base === 'end_date') {
      var end = root.querySelector('#fEnd');
      if (end) end.classList.add('is-err');
      return;
    }
    if (base === 'weekends') return;
    if (base === 'day_time_excluded') {
      if (parts.sub) qsa(root, '[data-wd="' + parts.sub + '"]').forEach(function (b) { b.classList.add('is-err'); });
      return;
    }
    if (base === 'date_time_excluded' && parts.sub) {
      qsa(root, '[data-dated] .dated-row').forEach(function (row) {
        var di = row.querySelector('input[type="date"]');
        if (di && di.value === parts.sub) di.classList.add('is-err');
      });
    }
  }

  function showErrors(root, errors) {
    var unmatched = [];
    var slots = qsa(root, '[data-err-for]');
    (errors || []).forEach(function (e) {
      if (!e) return;
      var field = String(e.field || '');
      var detail = e.detail != null ? String(e.detail) : '';
      var slot = null, i;
      for (i = 0; i < slots.length; i++) {
        if (slots[i].getAttribute('data-err-for') === field) { slot = slots[i]; break; }
      }
      if (!slot) {
        var base = splitField(field).base;
        for (i = 0; i < slots.length; i++) {
          if (slots[i].getAttribute('data-err-for') === base) { slot = slots[i]; break; }
        }
      }
      if (!slot) { unmatched.push({ field: field, detail: detail }); return; }
      slot.textContent = slot.textContent ? slot.textContent + '; ' + detail : detail;
      slot.hidden = false;
      markField(root, field);
    });
    return unmatched;
  }

  function clearErrors(root) {
    qsa(root, '[data-err-for]').forEach(function (s) { s.hidden = true; s.textContent = ''; });
    qsa(root, '.is-err').forEach(function (el) { el.classList.remove('is-err'); });
  }

  window.SemConfig = {
    html: html,
    bind: bind,
    read: read,
    setPeriods: setPeriods,
    dropPeriod: dropPeriod,
    setRange: setRange,
    showErrors: showErrors,
    clearErrors: clearErrors
  };
})();
