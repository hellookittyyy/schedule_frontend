/* admin/me/me.js (FE plan 0010 task 3): semester order and the cabinet's serial write queue. */
(function () {
  'use strict';

  test('MePrefs.orderSemesters: current semester first, others keep their order', function () {
    var list = [{ id: 1, name: 'A' }, { id: 2, name: 'B', is_current: true }, { id: 3, name: 'C' }];
    assertEqual(MePrefs.orderSemesters(list).map(function (s) { return s.id; }), [2, 1, 3]);
    assertEqual(MePrefs.orderSemesters({ results: list }).map(function (s) { return s.id; }), [2, 1, 3]);
    assertEqual(MePrefs.orderSemesters([{ id: 5 }, { id: 6 }]).map(function (s) { return s.id; }), [5, 6]);
    assertEqual(MePrefs.orderSemesters(null), []);
  });

  test('MePrefs.serialQueue: a failed write reports and does not block the next', function () {
    var errors = [], order = [];
    var q = MePrefs.serialQueue(function (err, o) { errors.push(o.errorText + ': ' + err.message); });
    var first = q.run(function () { order.push(1); return Promise.reject(new Error('boom')); }, { errorText: 'save' });
    var second = q.run(function () { order.push(2); return 'ok'; });
    assertEqual(q.pending, 2);
    return first.then(function () { throw new Error('first should reject'); }, function (err) {
      assertEqual(err.message, 'boom');
      return second;
    }).then(function (v) {
      assertEqual(v, 'ok');
      assertEqual(order, [1, 2]);
      assertEqual(errors, ['save: boom']);
      assertEqual(q.pending, 0);
    });
  });
})();
