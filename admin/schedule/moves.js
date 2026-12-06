/* Checked lesson moves: slot map, grid painting and constraint confirmation. Classic script: window.ScheduleMoves. */
(function () {
  'use strict';

  var LABELS = {
    teacher_busy: 'Викладач зайнятий',
    group_busy: 'Група зайнята',
    stream_busy: 'Потік зайнятий',
    room_busy: 'Аудиторія зайнята',
    room_type: 'Аудиторія не того типу',
    room_capacity: 'Аудиторія замала',
    no_room: 'Немає вільної аудиторії потрібного типу й місткості',
    day_off: 'Вихідний день',
    time_block: 'Заблокований час',
    max_daily: 'Перевищено ліміт пар на день',
    exam_per_day: 'Цього дня вже є екзамен',
    chain_order: 'Порушено порядок пар у ланцюжку',
    daily_balance: 'Нерівномірне навантаження',
    slot_unavailable: 'Слот неактивний',
    slot_other_semester: 'Слот іншого семестру'
  };

  function label(code) {
    return LABELS[code] || code;
  }

  function labels(codes) {
    if (!Array.isArray(codes)) return [];
    var out = [];
    for (var i = 0; i < codes.length; i++) out.push(label(codes[i]));
    return out;
  }

  function reasons(err) {
    var violations = err && err.data && err.data.violations;
    if (Array.isArray(violations)) {
      return violations.map(function (v) {
        return (v && v.detail) || label(v && v.code);
      });
    }
    return [(err && err.message) || 'Не вдалося перемістити'];
  }

  function errorCode(err) {
    if (err && err.status === 409 && err.data && typeof err.data === 'object') return err.data.code || null;
    return null;
  }

  function createTracker(onChange) {
    var token = 0;
    var isActive = false;
    var map = {};

    function notify() {
      if (onChange) onChange();
    }

    return {
      start: function (lessonId) {
        var myToken = ++token;
        map = {};
        isActive = true;
        notify();
        return window.apiRequest('/lessons/' + lessonId + '/slots/').then(function (data) {
          if (myToken !== token || !isActive) return;
          var slots = (data && data.slots) || [];
          for (var i = 0; i < slots.length; i++) {
            var s = slots[i];
            map[String(s.slot)] = { status: s.status, room: s.room, codes: s.codes || [] };
          }
          notify();
        }, function (err) {
          console.warn('Не вдалося отримати слоти для переміщення', err);
        });
      },
      end: function () {
        token++;
        isActive = false;
        map = {};
        notify();
      },
      status: function (slotId) {
        return map[String(slotId)] || null;
      },
      active: function () {
        return isActive;
      }
    };
  }

  function paint(grid, tracker) {
    if (!grid) return;
    var cells = grid.querySelectorAll('.cell[data-slot-id]');
    var i;
    for (i = 0; i < cells.length; i++) {
      var cell = cells[i];
      cell.classList.remove('sch-warn', 'sch-no');
      if (cell.hasAttribute('data-move-title')) {
        cell.removeAttribute('title');
        cell.removeAttribute('data-move-title');
      }
    }
    if (!tracker) return;
    for (i = 0; i < cells.length; i++) {
      var el = cells[i];
      var info = tracker.status(el.getAttribute('data-slot-id'));
      if (!info) continue;
      var title = labels(info.codes).join('; ');
      if (info.status === 'constraint') {
        el.classList.add('sch-warn');
      } else if (info.status === 'conflict') {
        el.classList.add('sch-no');
      } else {
        continue;
      }
      el.setAttribute('title', title);
      el.setAttribute('data-move-title', '1');
    }
  }

  var pendingCancel = null;

  function rejectPending() {
    var cancel = pendingCancel;
    pendingCancel = null;
    if (cancel) cancel();
  }

  function asMoveError(err) {
    var e = new Error(reasons(err).join('; '));
    e.status = err && err.status;
    e.data = err && err.data;
    return e;
  }

  function cancelledError() {
    var e = new Error('Переміщення скасовано');
    e.cancelled = true;
    return e;
  }

  function patch(lessonId, body) {
    return window.apiRequest('/lessons/' + lessonId + '/', 'PATCH', body);
  }

  function drop(opts) {
    opts = opts || {};
    var lessonId = opts.lessonId;
    var slotId = opts.slotId;
    var info = opts.info;
    var confirmEl = opts.confirmEl;

    return new Promise(function (resolve, reject) {
      function fail(err) {
        reject(asMoveError(err));
      }

      function openConfirm(reasonList) {
        rejectPending();
        var settled = false;
        function close() {
          if (pendingCancel === close) pendingCancel = null;
        }
        pendingCancel = function () {
          close();
          if (settled) return;
          settled = true;
          reject(cancelledError());
        };
        window.UI.confirmInline(confirmEl, {
          warning: 'Порушено обмеження: ' + reasonList.join('; '),
          question: 'Перемістити заняття?',
          yes: 'Перемістити все одно',
          no: 'Скасувати',
          onYes: function () {
            close();
            return patch(lessonId, { time_slot: slotId, confirm_constraints: true }).then(function (data) {
              settled = true;
              resolve(data);
            }, function (err) {
              settled = true;
              fail(err);
            });
          },
          onNo: function () {
            if (settled) return;
            settled = true;
            close();
            reject(cancelledError());
          }
        });
      }

      if (info && info.status === 'constraint') {
        openConfirm(labels(info.codes));
        return;
      }

      patch(lessonId, { time_slot: slotId }).then(function (data) {
        resolve(data);
      }, function (err) {
        if (errorCode(err) === 'constraint_violation') {
          openConfirm(reasons(err));
          return;
        }
        fail(err);
      });
    });
  }

  function why(report) {
    var slots = report && Array.isArray(report.slots) ? report.slots : [];
    var total = slots.length, free = 0;
    for (var i = 0; i < total; i++) if (slots[i] && slots[i].status === 'ok') free++;
    var summary = report && report.summary && typeof report.summary === 'object' ? report.summary : {};
    var out = Object.keys(summary).map(function (code) {
      return { code: code, label: label(code), count: summary[code] };
    });
    out.sort(function (a, b) { return (b.count - a.count) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0); });
    return { total: total, free: free, reasons: out };
  }

  window.ScheduleMoves = {
    LABELS: LABELS,
    labels: labels,
    why: why,
    reasons: reasons,
    errorCode: errorCode,
    createTracker: createTracker,
    paint: paint,
    drop: drop
  };

})();
