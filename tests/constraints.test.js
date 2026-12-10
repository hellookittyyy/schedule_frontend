/* admin/constraints/constraint.js (plan 0004 T4): semester change clears a chain's plans. */
(function () {
  'use strict';

  function work(type, value) {
    return { cat: 'global', entity: null, type: type, cfg: { type: type, value: value }, active: true, semester: 3 };
  }

  test('ConstraintRules.changeSemester: a chain loses both plans and snapshots', function () {
    var w = work('sequential_lessons', {
      leader_plan_id: 11,
      follower_plan_id: 12,
      time_gap: 2,
      _snapshot_leader: { id: 11, name: 'План А' },
      _snapshot_follower: { id: 12, name: 'План Б' }
    });
    ConstraintRules.changeSemester(w, '7');
    assertEqual(w.semester, 7);
    assertEqual(typeof w.semester, 'number');
    assertEqual(w.cfg.value.leader_plan_id, null);
    assertEqual(w.cfg.value.follower_plan_id, null);
    assert(!('_snapshot_leader' in w.cfg.value), 'leader snapshot still present');
    assert(!('_snapshot_follower' in w.cfg.value), 'follower snapshot still present');
    assertEqual(w.cfg.value.time_gap, 2);
    assertEqual(w.cfg.type, 'sequential_lessons');
  });

  test('ConstraintRules.changeSemester: day_off configuration is untouched', function () {
    var w = work('day_off', undefined);
    w.cfg = { type: 'day_off', days: [1, 3, 5] };
    var before = JSON.stringify(w.cfg);
    ConstraintRules.changeSemester(w, 9);
    assertEqual(w.semester, 9);
    assertEqual(JSON.stringify(w.cfg), before);
    assertEqual(w.cfg.days, [1, 3, 5]);
  });

  test('ConstraintRules.changeSemester: time_block configuration is untouched', function () {
    var w = work('time_block', { Monday: [1, 4], Thursday: [2] });
    var before = JSON.stringify(w.cfg);
    ConstraintRules.changeSemester(w, '5');
    assertEqual(w.semester, 5);
    assertEqual(JSON.stringify(w.cfg), before);
    assertEqual(w.cfg.value, { Monday: [1, 4], Thursday: [2] });
  });
  function ids(cat) { return ConstraintRules.typesFor(cat).map(function (t) { return t.id; }); }

  test('ConstraintRules.typesFor: unwanted_time is offered for a teacher only', function () {
    assert(ids('teacher').indexOf('unwanted_time') >= 0, 'teacher lacks unwanted_time');
    ['group', 'room', 'stream', 'global'].forEach(function (cat) {
      assert(ids(cat).indexOf('unwanted_time') < 0, cat + ' offers unwanted_time');
    });
    assert(ids('group').indexOf('time_block') >= 0, 'group lost time_block');
    assertEqual(ids('global'), ['sequential_lessons']);
  });

  test('ConstraintRules.summary: unwanted_time reads as a soft preference', function () {
    var cfg = { type: 'unwanted_time', value: { '1': [1, 2], '5': [5] } };
    assertEqual(ConstraintRules.summary('teacher', cfg), 'небажано у пн, 1–2 пара; пт, 5 пара');
    assertEqual(ConstraintRules.summary('teacher', { type: 'unwanted_time', value: {} }), 'небажані пари не обрано');
    assertEqual(ConstraintRules.defaultCfg('unwanted_time'), { type: 'unwanted_time', value: {} });
  });
})();
