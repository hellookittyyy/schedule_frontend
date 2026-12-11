/* assets/js/avail-grid.js (FE plan 0010 task 2): free → unwanted → blocked → free. */
(function () {
  'use strict';

  var GRID = { days: [1, 2], periods: [{ n: 1, start: '08:30', end: '09:50' }, { n: 2, start: '10:00', end: '11:20' }] };

  function rule(id, type, value) {
    return { id: id, semester: 3, teacher: 7, group: null, stream: null, room: null, is_active: true, configuration: { type: type, value: value } };
  }

  // Mounts a grid over `cons` with a serial queue and a FakeApi that echoes writes.
  function setup(cons) {
    FakeApi.reset();
    FakeApi.install();
    var nextId = 100;
    function routes(id) {
      FakeApi.route('PUT /semester_constraints/' + id + '/', function (r) { return Object.assign({ id: id }, r.body); });
      FakeApi.route('DELETE /semester_constraints/' + id + '/', null);
    }
    FakeApi.route('POST /semester_constraints/', function (r) { var id = nextId++; routes(id); return Object.assign({ id: id }, r.body); });
    cons.forEach(function (c) { routes(c.id); });
    var chain = Promise.resolve();
    var box = document.createElement('div');
    var g = AvailGrid.mount(box, {
      teacherId: 7, semId: '3', grid: GRID, constraints: cons,
      queue: function (fn) { chain = chain.then(fn); return chain; }
    });
    return {
      box: box, grid: g,
      cell: function (day, p) { return box.querySelector('button.c[data-day="' + day + '"][data-p="' + p + '"]'); },
      click: function (day, p) { this.cell(day, p).click(); },
      settle: function () { return chain.then(function () { return delay(0); }); },
      writes: function () {
        return FakeApi.calls.map(function (c) { return c.method + ' ' + c.endpoint + (c.body ? ' ' + c.body.configuration.type : ''); });
      }
    };
  }

  function done() { FakeApi.reset(); }

  test('AvailGrid: first click marks a free cell unwanted (POST unwanted_time)', function () {
    var t = setup([]);
    assertEqual(t.cell(1, 2).dataset.state, 'free');
    t.click(1, 2);
    assert(t.cell(1, 2).classList.contains('soft'), 'cell not shown as unwanted at once');
    return t.settle().then(function () {
      assertEqual(t.writes(), ['POST /semester_constraints/ unwanted_time']);
      var body = FakeApi.calls[0].body;
      assertEqual(body.configuration, { type: 'unwanted_time', value: { '1': [2] } });
      assertEqual([body.semester, body.teacher, body.group, body.stream, body.room, body.is_active], [3, 7, null, null, null, true]);
      assertEqual(t.grid.stateOf(1, 2), 'soft');
      assert(/небажано$/.test(t.cell(1, 2).getAttribute('aria-label')), 'aria-label lacks the state');
    }).then(done, function (e) { done(); throw e; });
  });

  test('AvailGrid: second click removes the unwanted cell, then blocks it', function () {
    var t = setup([rule(5, 'unwanted_time', { '1': [2] })]);
    assertEqual(t.cell(1, 2).dataset.state, 'soft');
    t.click(1, 2);
    assertEqual(t.cell(1, 2).dataset.state, 'off');
    return t.settle().then(function () {
      assertEqual(t.writes(), ['DELETE /semester_constraints/5/', 'POST /semester_constraints/ time_block']);
      assertEqual(FakeApi.calls[1].body.configuration.value, { '1': [2] });
      assertEqual(t.grid.of('unwanted_time').length, 0);
      assertEqual(t.grid.stateOf(1, 2), 'off');
    }).then(done, function (e) { done(); throw e; });
  });

  test('AvailGrid: removing one of several unwanted cells keeps the rule (PUT)', function () {
    var t = setup([rule(5, 'unwanted_time', { '1': [1, 2] }), rule(6, 'time_block', { '2': [1] })]);
    t.click(1, 2);
    return t.settle().then(function () {
      assertEqual(t.writes(), ['PUT /semester_constraints/5/ unwanted_time', 'PUT /semester_constraints/6/ time_block']);
      assertEqual(FakeApi.calls[0].body.configuration.value, { '1': [1] });
      assertEqual(FakeApi.calls[1].body.configuration.value, { '1': [2], '2': [1] });
      assertEqual(FakeApi.calls[1].body.group, null);
    }).then(done, function (e) { done(); throw e; });
  });

  test('AvailGrid: third click frees a blocked cell', function () {
    var t = setup([rule(6, 'time_block', { '1': [1, 2] })]);
    assertEqual(t.cell(1, 1).dataset.state, 'off');
    t.click(1, 1);
    assertEqual(t.cell(1, 1).dataset.state, 'free');
    return t.settle().then(function () {
      assertEqual(t.writes(), ['PUT /semester_constraints/6/ time_block']);
      assertEqual(FakeApi.calls[0].body.configuration.value, { '1': [2] });
      assertEqual(t.grid.stateOf(1, 1), 'free');
    }).then(done, function (e) { done(); throw e; });
  });

  test('AvailGrid: a cell in both lists shows blocked; a click clears both', function () {
    var t = setup([rule(5, 'unwanted_time', { '2': [2] }), rule(6, 'time_block', { '2': [2] })]);
    assertEqual(t.cell(2, 2).dataset.state, 'off');
    assert(t.cell(2, 2).classList.contains('off'), 'not rendered as blocked');
    t.click(2, 2);
    return t.settle().then(function () {
      assertEqual(t.writes(), ['DELETE /semester_constraints/6/', 'DELETE /semester_constraints/5/']);
      assertEqual(t.grid.stateOf(2, 2), 'free');
    }).then(done, function (e) { done(); throw e; });
  });

  test('AvailGrid: two quick clicks go free → unwanted → blocked in order', function () {
    var t = setup([]);
    t.click(1, 1);
    t.click(1, 1);
    assertEqual(t.cell(1, 1).dataset.state, 'off');
    return t.settle().then(function () {
      assertEqual(t.writes(), [
        'POST /semester_constraints/ unwanted_time',
        'DELETE /semester_constraints/100/',
        'POST /semester_constraints/ time_block'
      ]);
      assertEqual(t.grid.stateOf(1, 1), 'off');
      assertEqual(t.grid.of('unwanted_time').length, 0);
    }).then(done, function (e) { done(); throw e; });
  });

  // A grid whose queue hands back promises the test settles by hand; counts reload() calls.
  function manual() {
    var pending = [], box = document.createElement('div'), reloads = { n: 0 };
    AvailGrid.mount(box, {
      teacherId: 7, semId: '3', grid: GRID, constraints: [],
      queue: function () {
        var d = {}; d.p = new Promise(function (res, rej) { d.resolve = res; d.reject = rej; });
        pending.push(d); return d.p;
      },
      reload: function () { reloads.n++; }
    });
    return {
      pending: pending, reloads: reloads,
      click: function (day, p) { box.querySelector('button.c[data-day="' + day + '"][data-p="' + p + '"]').click(); }
    };
  }

  test('AvailGrid: a failed write waits for the queued ones, then reloads once', function () {
    var t = manual();
    t.click(1, 1);
    t.click(1, 2);
    t.pending[0].reject(new Error('boom'));
    return delay(0).then(function () {
      assertEqual(t.reloads.n, 0);
      t.pending[1].resolve();
      return delay(0);
    }).then(function () { assertEqual(t.reloads.n, 1); });
  });

  test('AvailGrid: a single failed write reloads once', function () {
    var t = manual();
    t.click(2, 1);
    t.pending[0].reject(new Error('boom'));
    return delay(0).then(function () { assertEqual(t.reloads.n, 1); });
  });

  test('AvailGrid: writes that all succeed do not reload', function () {
    var t = manual();
    t.click(1, 1);
    t.click(2, 2);
    t.pending[0].resolve();
    t.pending[1].resolve();
    return delay(0).then(function () { assertEqual(t.reloads.n, 0); });
  });

  test('AvailGrid: the legend names all four states', function () {
    var t = setup([]);
    var items = Array.prototype.map.call(t.box.querySelectorAll('.legend span'), function (s) { return s.textContent; });
    assertEqual(items, ['доступний', 'небажано', 'неможливо', 'вихідний']);
    done();
  });
})();
