/* admin/schedule/moves.js (plan 0003 T5): labels, tracker, paint and checked drop, with FakeApi. */
(function () {
  'use strict';

  function failRoute(status, data) {
    return function () {
      var err = new Error((data && data.detail) || 'request failed');
      err.status = status;
      err.data = data;
      throw err;
    };
  }

  function expectReject(promise) {
    return Promise.resolve(promise).then(function () {
      throw new Error('expected the promise to reject');
    }, function (err) {
      return err;
    });
  }

  test('ScheduleMoves.labels/reasons/errorCode', function () {
    FakeApi.reset();
    FakeApi.install();
    try {
      assertEqual(ScheduleMoves.labels(['teacher_busy', 'xyz']), ['Викладач зайнятий', 'xyz']);
      assertEqual(ScheduleMoves.labels(null), []);

      assertEqual(
        ScheduleMoves.reasons({
          status: 409,
          data: { violations: [{ code: 'day_off', detail: 'Вихідний день' }, { code: 'teacher_busy' }] }
        }),
        ['Вихідний день', 'Викладач зайнятий']
      );
      assertEqual(ScheduleMoves.reasons({ message: 'Помилка мережі' }), ['Помилка мережі']);
      assertEqual(ScheduleMoves.reasons(null), ['Не вдалося перемістити']);

      assertEqual(ScheduleMoves.errorCode({ status: 409, data: { code: 'lesson_conflict' } }), 'lesson_conflict');
      assertEqual(ScheduleMoves.errorCode({ status: 400, data: { code: 'lesson_conflict' } }), null);
      assertEqual(ScheduleMoves.errorCode({ status: 409, data: 'nope' }), null);
    } finally {
      FakeApi.reset();
    }
  });

  test('ScheduleMoves tracker: start loads slots and paints statuses', function () {
    FakeApi.install();
    var changes = 0;
    try {
      FakeApi.route('GET /lessons/7/slots/', {
        lesson: 7,
        locked: false,
        slots: [
          { slot: 5, status: 'conflict', room: null, codes: ['teacher_busy'] },
          { slot: 6, status: 'ok', room: 12, codes: [] }
        ],
        summary: { teacher_busy: 1 }
      });
      var tracker = ScheduleMoves.createTracker(function () { changes++; });
      return tracker.start(7).then(function () {
        assertEqual(FakeApi.calls.length, 1);
        assertEqual(FakeApi.calls[0].method, 'GET');
        assertEqual(FakeApi.calls[0].endpoint, '/lessons/7/slots/');
        assertEqual(tracker.status(5), { status: 'conflict', room: null, codes: ['teacher_busy'] });
        assertEqual(tracker.status(6).status, 'ok');
        assertEqual(tracker.status(999), null);
        assert(changes >= 2, 'onChange must run on start and on the answer');
      }).finally(function () {
        FakeApi.reset();
      });
    } catch (err) {
      FakeApi.reset();
      throw err;
    }
  });

  test('ScheduleMoves tracker: answers for ended or superseded drags are dropped', function () {
    FakeApi.install();
    var defers = [];
    try {
      FakeApi.route('GET /lessons/7/slots/', function () {
        var d = FakeApi.defer();
        defers.push(d);
        return d.promise;
      });
      FakeApi.route('GET /lessons/8/slots/', function () {
        var d = FakeApi.defer();
        defers.push(d);
        return d.promise;
      });

      var tracker = ScheduleMoves.createTracker(null);
      var first = tracker.start(7);
      tracker.end();
      return delay(0).then(function () {
        defers[0].resolve({ slots: [{ slot: 5, status: 'conflict', codes: ['teacher_busy'] }] });
        return first;
      }).then(function () {
        assertEqual(tracker.status(5), null, 'ended drag must ignore the answer');

        var a = tracker.start(7);
        tracker.start(8);
        return delay(0).then(function () {
          defers[1].resolve({ slots: [{ slot: 5, status: 'constraint', codes: ['day_off'] }] });
          return a;
        });
      }).then(function () {
        assertEqual(tracker.status(5), null, 'superseded answer must be ignored');
        assertEqual(tracker.active(), true);
      }).finally(function () {
        FakeApi.reset();
      });
    } catch (err) {
      FakeApi.reset();
      throw err;
    }
  });

  test('ScheduleMoves.paint: classes and titles for the current tracker only', function () {
    FakeApi.install();
    var grid = document.createElement('div');
    grid.innerHTML =
      '<div class="cell" data-slot-id="1"></div>' +
      '<div class="cell" data-slot-id="2"></div>' +
      '<div class="cell" data-slot-id="3"></div>' +
      '<div class="cell" data-slot-id="4" title="own title"></div>';
    try {
      FakeApi.route('GET /lessons/7/slots/', {
        slots: [
          { slot: 1, status: 'ok', codes: [] },
          { slot: 2, status: 'constraint', codes: ['day_off'] },
          { slot: 3, status: 'conflict', codes: ['teacher_busy', 'room_busy'] }
        ]
      });
      var tracker = ScheduleMoves.createTracker(null);
      return tracker.start(7).then(function () {
        ScheduleMoves.paint(grid, tracker);
        var one = grid.querySelector('[data-slot-id="1"]');
        var two = grid.querySelector('[data-slot-id="2"]');
        var three = grid.querySelector('[data-slot-id="3"]');
        var four = grid.querySelector('[data-slot-id="4"]');
        assert(!one.classList.contains('sch-warn') && !one.classList.contains('sch-no'), 'ok cell stays plain');
        assert(two.classList.contains('sch-warn'), 'constraint cell is warned');
        assertEqual(two.getAttribute('title'), 'Вихідний день');
        assert(three.classList.contains('sch-no'), 'conflict cell is marked');
        assertEqual(three.getAttribute('title'), 'Викладач зайнятий; Аудиторія зайнята');
        assertEqual(four.getAttribute('title'), 'own title');

        tracker.end();
        ScheduleMoves.paint(grid, tracker);
        assert(!two.classList.contains('sch-warn') && !three.classList.contains('sch-no'), 'classes are cleared');
        assertEqual(two.hasAttribute('title'), false);
        assertEqual(three.hasAttribute('title'), false);
        assertEqual(four.getAttribute('title'), 'own title', 'pre-existing title survives');
      }).finally(function () {
        FakeApi.reset();
        grid.remove();
      });
    } catch (err) {
      FakeApi.reset();
      grid.remove();
      throw err;
    }
  });

  test('ScheduleMoves.drop: ok move sends one PATCH and resolves with the response', function () {
    FakeApi.install();
    var confirmEl = document.createElement('div');
    var updated = { id: 7, time_slot: 5, room: 3, room_details: { id: 3 } };
    try {
      FakeApi.route('PATCH /lessons/7/', updated);
      return ScheduleMoves.drop({ lessonId: 7, slotId: 5, info: { status: 'ok', codes: [] }, confirmEl: confirmEl })
        .then(function (res) {
          assertEqual(res, updated);
          assertEqual(FakeApi.calls.length, 1);
          assertEqual(FakeApi.calls[0].method, 'PATCH');
          assertEqual(FakeApi.calls[0].endpoint, '/lessons/7/');
          assertEqual(FakeApi.calls[0].body, { time_slot: 5 });
          assert(!confirmEl.classList.contains('is-confirm'));
        }).finally(function () {
          FakeApi.reset();
          confirmEl.remove();
        });
    } catch (err) {
      FakeApi.reset();
      confirmEl.remove();
      throw err;
    }
  });

  test('ScheduleMoves.drop: constraint info asks first, then forces the move', function () {
    FakeApi.install();
    var confirmEl = document.createElement('div');
    var updated = { id: 7, time_slot: 5, room: 3 };
    try {
      FakeApi.route('PATCH /lessons/7/', updated);
      var p = ScheduleMoves.drop({
        lessonId: 7,
        slotId: 5,
        info: { status: 'constraint', codes: ['day_off'] },
        confirmEl: confirmEl
      });
      assertEqual(FakeApi.calls.length, 0, 'no PATCH before the user confirms');
      assert(confirmEl.classList.contains('is-confirm'), 'confirm row is open');
      var warning = confirmEl.querySelector('.confirm-warning');
      assert(warning && warning.textContent.indexOf('Вихідний день') !== -1, 'warning names the reason');
      confirmEl.querySelector('.btn-danger').click();
      return p.then(function (res) {
        assertEqual(res, updated);
        assertEqual(FakeApi.calls.length, 1);
        assertEqual(FakeApi.calls[0].body, { time_slot: 5, confirm_constraints: true });
      }).finally(function () {
        FakeApi.reset();
        confirmEl.remove();
      });
    } catch (err) {
      FakeApi.reset();
      confirmEl.remove();
      throw err;
    }
  });

  test('ScheduleMoves.drop: server 409 constraint_violation asks, retry carries the flag', function () {
    FakeApi.install();
    var confirmEl = document.createElement('div');
    var updated = { id: 7, time_slot: 5, room: 8 };
    var attempts = 0;
    try {
      FakeApi.route('PATCH /lessons/7/', function () {
        attempts++;
        if (attempts === 1) {
          var err = new Error('Вихідний день');
          err.status = 409;
          err.data = {
            detail: 'Вихідний день',
            code: 'constraint_violation',
            violations: [{ code: 'day_off', level: 'warning', detail: 'Вихідний день' }]
          };
          throw err;
        }
        return updated;
      });
      var p = ScheduleMoves.drop({ lessonId: 7, slotId: 5, info: null, confirmEl: confirmEl });
      return delay(0).then(function () {
        assert(confirmEl.classList.contains('is-confirm'), 'confirm opens after the 409');
        assertEqual(FakeApi.calls.length, 1);
        confirmEl.querySelector('.btn-danger').click();
        return p;
      }).then(function (res) {
        assertEqual(res, updated);
        assertEqual(FakeApi.calls.length, 2);
        assertEqual(FakeApi.calls[1].body, { time_slot: 5, confirm_constraints: true });
      }).finally(function () {
        FakeApi.reset();
        confirmEl.remove();
      });
    } catch (err) {
      FakeApi.reset();
      confirmEl.remove();
      throw err;
    }
  });

  test('ScheduleMoves.drop: 409 lesson_conflict rejects with the reasons and never confirms', function () {
    FakeApi.install();
    var confirmEl = document.createElement('div');
    try {
      FakeApi.route('PATCH /lessons/7/', failRoute(409, {
        detail: 'Група зайнята у слоті 5',
        code: 'lesson_conflict',
        violations: [{ code: 'group_busy', level: 'error', detail: 'Група зайнята у слоті 5' }]
      }));
      return expectReject(ScheduleMoves.drop({ lessonId: 7, slotId: 5, info: null, confirmEl: confirmEl }))
        .then(function (err) {
          assert(err.message.indexOf('Група зайнята у слоті 5') !== -1, 'message carries the violation detail');
          assertEqual(err.status, 409);
          assertEqual(FakeApi.calls.length, 1);
          assert(!confirmEl.classList.contains('is-confirm'), 'no confirm for an impossible move');
        }).finally(function () {
          FakeApi.reset();
          confirmEl.remove();
        });
    } catch (err) {
      FakeApi.reset();
      confirmEl.remove();
      throw err;
    }
  });

  test('ScheduleMoves.drop: cancelling the confirm rejects as cancelled without a PATCH', function () {
    FakeApi.install();
    var confirmEl = document.createElement('div');
    try {
      var p = ScheduleMoves.drop({
        lessonId: 7,
        slotId: 5,
        info: { status: 'constraint', codes: ['day_off'] },
        confirmEl: confirmEl
      });
      assert(confirmEl.classList.contains('is-confirm'), 'confirm row is open');
      confirmEl.querySelector('.btn-ghost').click();
      return expectReject(p).then(function (err) {
        assertEqual(err.cancelled, true);
        assertEqual(FakeApi.calls.length, 0);
      }).finally(function () {
        FakeApi.reset();
        confirmEl.remove();
      });
    } catch (err) {
      FakeApi.reset();
      confirmEl.remove();
      throw err;
    }
  });

  test('ScheduleMoves.why: totals and reasons sorted by count', function () {
    var slots = [];
    for (var i = 0; i < 12; i++) slots.push({ slot: i + 1, status: i < 2 ? 'ok' : 'conflict' });
    var out = ScheduleMoves.why({
      slots: slots,
      summary: { group_busy: 3, no_room: 10, teacher_busy: 10 }
    });
    assertEqual(out.total, 12);
    assertEqual(out.free, 2);
    assertEqual(out.reasons.map(function (r) { return r.code; }),
      ['no_room', 'teacher_busy', 'group_busy']);
    assertEqual(out.reasons.map(function (r) { return r.label; }), [
      ScheduleMoves.LABELS.no_room, ScheduleMoves.LABELS.teacher_busy, ScheduleMoves.LABELS.group_busy
    ]);
    assertEqual(out.reasons.map(function (r) { return r.count; }), [10, 10, 3]);

    assertEqual(ScheduleMoves.why(null), { total: 0, free: 0, reasons: [] });
    assertEqual(ScheduleMoves.why({}), { total: 0, free: 0, reasons: [] });
  });
})();
