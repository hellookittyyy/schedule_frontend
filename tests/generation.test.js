/* assets/js/generation.js (plan 0007 T1): run start/follow over FakeApi, join-on-409, summary rows. */
(function () {
  'use strict';

  function microTimer(cb) {
    Promise.resolve().then(cb);
    return 0;
  }

  function setup() {
    FakeApi.reset();
    FakeApi.install();
    Generation._setTimer(microTimer);
  }

  function cleanup() {
    Generation._setTimer(null);
    Generation._setNow(null);
    FakeApi.reset();
  }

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

  function callsTo(method) {
    return FakeApi.calls.filter(function (call) { return call.method === method; });
  }

  test('Generation.start: polls until done and reports progress 40 then 100', function () {
    setup();
    try {
      var seen = [];
      FakeApi.route('POST /generation_runs/', { id: 1, status: 'queued' });
      var polls = 0;
      FakeApi.route('GET /generation_runs/1/', function () {
        polls++;
        if (polls === 1) return { id: 1, status: 'running', progress: 40, stage: 'placement' };
        return { id: 1, status: 'done', progress: 100, stage: 'saving', result: { created: 2 } };
      });
      return Generation.start(5, {
        mode: 'greedy',
        onProgress: function (run) { seen.push(run.progress); }
      }).then(function (run) {
        assertEqual(run.status, 'done');
        assertEqual(run.result, { created: 2 });
        assertEqual(seen, [40, 100]);
        assertEqual(callsTo('POST').length, 1);
        assertEqual(callsTo('POST')[0].body, { semester_id: 5, mode: 'greedy' });
        assertEqual(callsTo('GET').length, 2);
      }).finally(cleanup);
    } catch (err) {
      cleanup();
      throw err;
    }
  });

  test('Generation.start: a failed run rejects with its error and run', function () {
    setup();
    try {
      var failed = { id: 1, status: 'failed', progress: 88, error: 'Генерацію перервано (сервер перезапущено)' };
      FakeApi.route('POST /generation_runs/', { id: 1, status: 'queued' });
      FakeApi.route('GET /generation_runs/1/', failed);
      return expectReject(Generation.start(5)).then(function (err) {
        assertEqual(err.message, failed.error);
        assertEqual(err.run.id, 1);
        assertEqual(err.status, 0);
      }).finally(cleanup);
    } catch (err) {
      cleanup();
      throw err;
    }
  });

  test('Generation.start: 409 generation_running attaches and polls the existing run', function () {
    setup();
    try {
      var attached = null;
      FakeApi.route('POST /generation_runs/', failRoute(409, {
        code: 'generation_running',
        run: { id: 7, status: 'running', progress: 12 }
      }));
      FakeApi.route('GET /generation_runs/7/', { id: 7, status: 'done', progress: 100, result: { created: 3 } });
      return Generation.start(5, { onAttach: function (run) { attached = run; } }).then(function (run) {
        assertEqual(attached.id, 7);
        assertEqual(attached.progress, 12);
        assertEqual(run.id, 7);
        assertEqual(callsTo('POST').length, 1);
        assertEqual(callsTo('GET').length, 1);
        assertEqual(callsTo('GET')[0].endpoint, '/generation_runs/7/');
      }).finally(cleanup);
    } catch (err) {
      cleanup();
      throw err;
    }
  });

  test('Generation.start: a 400 rejects with its status and never polls', function () {
    setup();
    try {
      FakeApi.route('POST /generation_runs/', failRoute(400, { code: 'invalid_options', detail: 'Bad options' }));
      return expectReject(Generation.start(5, { mode: 'optimise' })).then(function (err) {
        assertEqual(err.status, 400);
        assertEqual(err.data.code, 'invalid_options');
        assertEqual(FakeApi.calls.length, 1);
        assertEqual(FakeApi.calls[0].method, 'POST');
      }).finally(cleanup);
    } catch (err) {
      cleanup();
      throw err;
    }
  });

  test('Generation.start: polling stops after done', function () {
    setup();
    try {
      FakeApi.route('POST /generation_runs/', { id: 1, status: 'queued' });
      FakeApi.route('GET /generation_runs/1/', { id: 1, status: 'done', progress: 100 });
      return Generation.start(5).then(function () {
        var count = FakeApi.calls.length;
        return delay(20).then(function () {
          assertEqual(FakeApi.calls.length, count);
        });
      }).finally(cleanup);
    } catch (err) {
      cleanup();
      throw err;
    }
  });

  test('Generation.start: the ten-minute cap rejects', function () {
    setup();
    try {
      var fakeNow = 0;
      Generation._setNow(function () { return fakeNow; });
      FakeApi.route('POST /generation_runs/', { id: 1, status: 'queued' });
      FakeApi.route('GET /generation_runs/1/', function () {
        fakeNow = 600001;
        return { id: 1, status: 'running', progress: 10 };
      });
      return expectReject(Generation.start(5)).then(function (err) {
        assertEqual(err.message, 'Генерація триває задовго — оновіть сторінку пізніше');
        assertEqual(err.status, 0);
      }).finally(cleanup);
    } catch (err) {
      cleanup();
      throw err;
    }
  });

  test('Generation.start: retries network failures up to three in a row', function () {
    setup();
    try {
      var original = new Error('network');
      FakeApi.route('POST /generation_runs/', { id: 1, status: 'queued' });
      FakeApi.route('GET /generation_runs/1/', function () {
        throw original;
      });
      return expectReject(Generation.start(5)).then(function (err) {
        assertEqual(err.message, "Немає зв'язку з сервером. Генерація могла тривати далі — оновіть сторінку пізніше.");
        assertEqual(err.status, 0);
        assertEqual(err.data, null);
        assertEqual(err.cause, original);
        assertEqual(callsTo('GET').length, 3);
        return null;
      }).then(function () {
        var attempts = 0;
        FakeApi.route('GET /generation_runs/1/', function () {
          attempts++;
          if (attempts <= 2) throw new Error('network');
          return { id: 1, status: 'done', progress: 100 };
        });
        return Generation.start(5).then(function (run) {
          assertEqual(run.status, 'done');
          assertEqual(attempts, 3);
        });
      }).finally(cleanup);
    } catch (err) {
      cleanup();
      throw err;
    }
  });

  test('Generation.start: a network failure on POST rejects with the Ukrainian message and does not poll', function () {
    setup();
    try {
      FakeApi.route('POST /generation_runs/', function () {
        var err = new Error('Failed to fetch');
        err.status = 0;
        err.data = null;
        throw err;
      });
      return expectReject(Generation.start(5)).then(function (err) {
        assertEqual(err.message, "Немає зв'язку з сервером. Генерація могла тривати далі — оновіть сторінку пізніше.");
        assertEqual(err.status, 0);
        assertEqual(FakeApi.calls.length, 1);
        assertEqual(callsTo('GET').length, 0);
      }).finally(cleanup);
    } catch (err) {
      cleanup();
      throw err;
    }
  });

  test('Generation.active: empty list gives null, one run gives the run', function () {
    setup();
    try {
      var route = 'GET /generation_runs/?semester=5&active=true';
      FakeApi.route(route, []);
      return Generation.active(5).then(function (run) {
        assertEqual(run, null);
        FakeApi.route(route, [{ id: 3, status: 'running', progress: 5 }]);
        return Generation.active(5);
      }).then(function (run) {
        assertEqual(run.id, 3);
        assertEqual(run.progress, 5);
      }).finally(cleanup);
    } catch (err) {
      cleanup();
      throw err;
    }
  });

  test('Generation.summary: greedy and optimise rows', function () {
    var greedy = {
      created: 120,
      unassigned: 3,
      metrics: { group_gaps: 4, teacher_gaps: 6, late: 2, total: 9931 }
    };
    var greedyRows = Generation.summary(greedy);
    assertEqual(greedyRows.map(function (row) { return row.label; }),
      ['Розміщено', 'Не розміщено', 'Штраф', 'Вікна груп', 'Вікна викладачів', 'Пізні пари']);
    assertEqual(greedyRows.map(function (row) { return row.value; }),
      ['120', '3', '9931', '4', '6', '2']);

    var optimise = {
      created: 130,
      unassigned: 1,
      metrics: { group_gaps: 2, teacher_gaps: 0, late: 1, total: 4888 },
      optimisation: {
        start: { group_gaps: 9, teacher_gaps: 12, late: 4, total: 9931 },
        iterations: 42,
        stopped_by: 'stale'
      }
    };
    var optimiseRows = Generation.summary(optimise);
    assertEqual(optimiseRows.map(function (row) { return row.label; }),
      ['Розміщено', 'Не розміщено', 'Штраф', 'Вікна груп', 'Вікна викладачів', 'Пізні пари', 'Ітерацій', 'Зупинка']);
    assertEqual(optimiseRows.map(function (row) { return row.value; }),
      ['130', '1', '4888, було 9931, −51 %', '2, було 9', '0, було 12', '1, було 4', '42', 'без покращень']);
  });
})();
