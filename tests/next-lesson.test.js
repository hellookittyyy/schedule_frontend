/* Tests for admin/me/next-lesson.js (plan 0014 T1): pick, relDay, slotDate. */

function L(date, start, end, period) {
  var t = { date: date, start_time: start, period_number: period };
  if (end !== undefined) t.end_time = end;
  return { time_slot_details: t };
}

test('NextLesson.pick: empty input and lessons without a date', function () {
  var now = new Date(2026, 11, 9, 10, 0);
  assertEqual(NextLesson.pick([], now), null);

  var dated = L('2027-02-01', '10:10', '11:30', 1);
  var res = NextLesson.pick([{ study_plan_details: {} }, dated], now);
  assert(res.lesson === dated);
  assertEqual(res.now, false);
});

test('NextLesson.pick: unsorted input returns the earliest eligible lesson', function () {
  var now = new Date(2026, 11, 9, 10, 0);

  var late = L('2027-02-03', '10:10', '11:30', 1);
  var first = L('2027-02-01', '12:00', '13:00', 2);
  var middle = L('2027-02-02', '09:00', '10:00', 1);
  var input = [late, first, middle];
  assert(NextLesson.pick(input, now).lesson === first);
  assertEqual(input.map(function (l) { return l.time_slot_details.date; }), ['2027-02-03', '2027-02-01', '2027-02-02']);
  assert(input[0] === late && input[1] === first && input[2] === middle);

  var startLate = L('2027-02-01', '12:00', '13:00', 2);
  var startEarly = L('2027-02-01', '09:00', '10:00', 1);
  assert(NextLesson.pick([startLate, startEarly], now).lesson === startEarly);

  var period3 = L('2027-02-01', '09:00', '10:00', 3);
  var period1 = L('2027-02-01', '09:00', '10:00', 1);
  assert(NextLesson.pick([period3, period1], now).lesson === period1);
});

test('NextLesson.pick: today skips a lesson that already ended', function () {
  var now = new Date(2026, 11, 9, 10, 0);
  var done = L('2026-12-09', '08:00', '09:50', 1);
  var ahead = L('2026-12-09', '10:10', '11:30', 2);
  var res = NextLesson.pick([done, ahead], now);
  assert(res.lesson === ahead);
  assertEqual(res.now, false);
});

test('NextLesson.pick: a lesson in progress is flagged with now: true', function () {
  var lesson = L('2026-12-09', '10:10', '11:30', 2);
  var res = NextLesson.pick([lesson], new Date(2026, 11, 9, 10, 30));
  assert(res.lesson === lesson);
  assertEqual(res.now, true);

  var atStart = NextLesson.pick([lesson], new Date(2026, 11, 9, 10, 10));
  assertEqual(atStart.now, true);
});

test('NextLesson.pick: all lessons in the past -> null', function () {
  var now = new Date(2026, 11, 9, 10, 0);
  var yesterday = L('2026-12-08', '12:00', '13:00', 1);
  var ended = L('2026-12-09', '08:00', '09:00', 1);
  assertEqual(NextLesson.pick([yesterday, ended], now), null);
});

test('NextLesson.pick: missing end_time uses start_time as the end', function () {
  var lesson = L('2026-12-09', '10:10', undefined, 2);
  var before = NextLesson.pick([lesson], new Date(2026, 11, 9, 10, 9));
  assert(before.lesson === lesson);
  assertEqual(before.now, false);

  assertEqual(NextLesson.pick([lesson], new Date(2026, 11, 9, 10, 10)), null);
});

test('NextLesson.relDay: whole calendar days', function () {
  var now = new Date(2026, 11, 9, 12, 0);
  assertEqual(NextLesson.relDay('2026-12-09', now), 'сьогодні');
  assertEqual(NextLesson.relDay('2026-12-10', now), 'завтра');
  assertEqual(NextLesson.relDay('2027-02-01', now), 'через 54 дн.');
  assertEqual(NextLesson.relDay('2027-04-05', new Date(2027, 2, 25, 12, 0)), 'через 11 дн.');
});

test('NextLesson.slotDate: local midnight of the slot date', function () {
  var d = NextLesson.slotDate(L('2027-02-01', '10:10', '11:30', 1));
  assertEqual(d.getDay(), 1);
  assertEqual(d.getHours(), 0);
  assertEqual(d.getMinutes(), 0);
  assertEqual(d.getFullYear(), 2027);
  assertEqual(d.getMonth(), 1);
  assertEqual(d.getDate(), 1);

  assertEqual(NextLesson.slotDate({ study_plan_details: {} }), null);
});
