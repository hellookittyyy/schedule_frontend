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
})();
