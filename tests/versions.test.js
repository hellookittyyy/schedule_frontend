/* assets/js/versions.js (plan 0011 T1): routes, create body, compare error, labels over FakeApi. */
(function () {
  'use strict';

  function setup() {
    FakeApi.reset();
    FakeApi.install();
  }

  function cleanup() {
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

  test('Versions.list: GET /schedule_versions/?semester=7 resolves the array', function () {
    setup();
    try {
      var rows = [{ id: 3, number: 3 }];
      FakeApi.route('GET /schedule_versions/?semester=7', rows);
      return Versions.list(7).then(function (data) {
        assertEqual(data, rows);
        assertEqual(FakeApi.calls.length, 1);
        assertEqual(FakeApi.calls[0].method, 'GET');
        assertEqual(FakeApi.calls[0].endpoint, '/schedule_versions/?semester=7');
      }).finally(cleanup);
    } catch (err) {
      cleanup();
      throw err;
    }
  });

  test('Versions.create: body has semester_id and comment only when non-empty', function () {
    setup();
    try {
      FakeApi.route('POST /schedule_versions/', { id: 1 });
      return Versions.create(7).then(function () {
        assertEqual(FakeApi.calls[0].method, 'POST');
        assertEqual(FakeApi.calls[0].endpoint, '/schedule_versions/');
        assertEqual(FakeApi.calls[0].body, { semester_id: 7 });
        return Versions.create(7, 'x');
      }).then(function () {
        assertEqual(FakeApi.calls[1].body, { semester_id: 7, comment: 'x' });
        return Versions.create(7, '');
      }).then(function () {
        assertEqual(FakeApi.calls[2].body, { semester_id: 7 });
      }).finally(cleanup);
    } catch (err) {
      cleanup();
      throw err;
    }
  });

  test('Versions.publish/restore: POST the action routes', function () {
    setup();
    try {
      FakeApi.route('POST /schedule_versions/3/publish/', { published: 1 });
      FakeApi.route('POST /schedule_versions/3/restore/', { restored: 1 });
      return Versions.publish(3).then(function (data) {
        assertEqual(data, { published: 1 });
        assertEqual(FakeApi.calls[0].method, 'POST');
        assertEqual(FakeApi.calls[0].endpoint, '/schedule_versions/3/publish/');
        return Versions.restore(3);
      }).then(function (data) {
        assertEqual(data, { restored: 1 });
        assertEqual(FakeApi.calls[1].method, 'POST');
        assertEqual(FakeApi.calls[1].endpoint, '/schedule_versions/3/restore/');
      }).finally(cleanup);
    } catch (err) {
      cleanup();
      throw err;
    }
  });

  test('Versions.compare: GET /schedule_versions/3/compare/?with=2 resolves the payload', function () {
    setup();
    try {
      var payload = { a: 3, b: 2, moved: 214, unchanged: 10, unplaced_delta: 0, penalty: { a: 9931, b: 4888 } };
      FakeApi.route('GET /schedule_versions/3/compare/?with=2', payload);
      return Versions.compare(3, 2).then(function (data) {
        assertEqual(data, payload);
        assertEqual(FakeApi.calls[0].method, 'GET');
        assertEqual(FakeApi.calls[0].endpoint, '/schedule_versions/3/compare/?with=2');
      }).finally(cleanup);
    } catch (err) {
      cleanup();
      throw err;
    }
  });

  test('Versions.compare: a 400 keeps err.status and err.data.code', function () {
    setup();
    try {
      FakeApi.route('GET /schedule_versions/3/compare/?with=2', failRoute(400, { code: 'invalid_compare' }));
      return expectReject(Versions.compare(3, 2)).then(function (err) {
        assertEqual(err.status, 400);
        assertEqual(err.data.code, 'invalid_compare');
      }).finally(cleanup);
    } catch (err) {
      cleanup();
      throw err;
    }
  });

  test('Versions.sourceText: sources and generation modes', function () {
    assertEqual(Versions.sourceText({ source: 'initial' }), 'початкова');
    assertEqual(Versions.sourceText({ source: 'manual' }), 'вручну');
    assertEqual(Versions.sourceText({ source: 'generation', mode: 'greedy' }), 'генерація: швидко');
    assertEqual(Versions.sourceText({ source: 'generation', mode: 'optimise' }), 'генерація: оптимізація');
    assertEqual(Versions.sourceText({ source: 'generation', mode: '' }), 'генерація: швидко');
    assertEqual(Versions.sourceText({ source: 'generation' }), 'генерація: швидко');
    assertEqual(Versions.sourceText({ source: 'other' }), 'other');
    assertEqual(Versions.sourceText({}), '—');
  });

  test('Versions.label: «Версія 3 · 10.12, 14:05» and a bare number', function () {
    assertEqual(Versions.label({ number: 3, created_at: '2026-12-10T14:05:00' }), 'Версія 3 · 10.12, 14:05');
    assertEqual(Versions.label({ number: 5 }), 'Версія 5');
    assertEqual(Versions.label({ number: 5, created_at: '' }), 'Версія 5');
  });
})();
