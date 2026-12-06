/* admin/semesters/calendar-config.js (plan 0004 T1): render, read, periods, range. */
(function () {
  'use strict';

  var TIMES4 = [['08:30', '10:00'], ['10:10', '11:40'], ['12:00', '13:30'], ['13:40', '15:10']];

  function mount(config, opts) {
    var root = document.createElement('div');
    root.innerHTML = SemConfig.html(config, opts || {});
    return root;
  }

  function dateInputs(root) {
    return Array.prototype.slice.call(root.querySelectorAll('input[type="date"]'));
  }

  test('SemConfig.html/read: full config round-trip', function () {
    var cfg = {
      time_schedule: TIMES4,
      dates_excluded: ['2027-03-08', '2027-01-01'],
      dates_included: ['2027-03-13'],
      day_time_excluded: { Monday: [3, 4], Thursday: [2] },
      date_time_excluded: { '2027-03-09': [3, 4] }
    };
    var root = mount(cfg, { start: '2027-02-01', end: '2027-06-30' });
    assert(root.querySelector('[data-cal-config]'), 'wrapper is missing');
    assertEqual(root.querySelectorAll('[data-cal-config] .field').length, 4);
    assertEqual(SemConfig.read(root), {
      dates_excluded: ['2027-03-08', '2027-01-01'],
      dates_included: ['2027-03-13'],
      day_time_excluded: { Monday: [3, 4], Thursday: [2] },
      date_time_excluded: { '2027-03-09': [3, 4] }
    });
  });

  test('SemConfig.read: empty and duplicate dates are dropped', function () {
    var root = mount({
      time_schedule: TIMES4,
      dates_excluded: ['2027-01-01', '2027-01-01', '', '   '],
      dates_included: ['', '2027-01-02', '2027-01-02']
    });
    var out = SemConfig.read(root);
    assertEqual(out.dates_excluded, ['2027-01-01']);
    assertEqual(out.dates_included, ['2027-01-02']);
  });

  test('SemConfig.setPeriods: period 4 goes away from weekly and dated rows', function () {
    var root = mount({
      time_schedule: TIMES4,
      day_time_excluded: { Monday: [3, 4] },
      date_time_excluded: { '2027-03-09': [2, 4] }
    });
    SemConfig.setPeriods(root, 3);
    var out = SemConfig.read(root);
    assertEqual(out.day_time_excluded, { Monday: [3] });
    assertEqual(out.date_time_excluded, { '2027-03-09': [2] });
    assertEqual(root.querySelectorAll('[data-weekly] [data-p]').length, 21);
    assertEqual(root.querySelectorAll('[data-dated] [data-p]').length, 3);
    assertEqual(root.querySelectorAll('[data-weekly] [data-p="4"]').length, 0);
  });

  test('SemConfig.read: weekday with no periods is omitted', function () {
    var root = mount({
      time_schedule: [['08:30', '10:00'], ['10:10', '11:40']],
      day_time_excluded: { Monday: [], Friday: [1, 2] }
    });
    assertEqual(SemConfig.read(root).day_time_excluded, { Friday: [1, 2] });
  });

  test('SemConfig.setRange: min/max on every date input, dated rows included', function () {
    var root = mount({
      time_schedule: [['08:30', '10:00']],
      dates_excluded: ['2027-03-08'],
      date_time_excluded: { '2027-03-09': [1] }
    });
    var inputs = dateInputs(root);
    assertEqual(inputs.length, 2);
    SemConfig.setRange(root, '2027-02-01', '2027-06-30');
    inputs.forEach(function (inp) {
      assertEqual(inp.getAttribute('min'), '2027-02-01');
      assertEqual(inp.getAttribute('max'), '2027-06-30');
    });
  });

  test('SemConfig.dropPeriod: deleting a time row drops that period and shifts the rest', function () {
    var root = mount({
      time_schedule: TIMES4,
      day_time_excluded: { Monday: [2, 3, 4] },
      date_time_excluded: { '2027-03-09': [1, 4] }
    });
    SemConfig.dropPeriod(root, 2);
    SemConfig.setPeriods(root, 3);
    var out = SemConfig.read(root);
    assertEqual(out.day_time_excluded, { Monday: [2, 3] });
    assertEqual(out.date_time_excluded, { '2027-03-09': [1, 3] });
    assertEqual(root.querySelectorAll('[data-weekly] [data-wd="Monday"] [data-p]').length, 3);
  });

  test('SemConfig.bind: first added date uses the wrapper range when no rows exist', function () {
    var root = mount({
      time_schedule: TIMES4,
      dates_excluded: [],
      date_time_excluded: {}
    }, { start: '2027-02-01', end: '2027-06-30' });
    assertEqual(root.querySelectorAll('input[type="date"]').length, 0);
    SemConfig.bind(root, function () { return 0; });

    root.querySelector('[data-add-date="dates_excluded"]').click();
    var first = root.querySelector('[data-list="dates_excluded"] input[type="date"]');
    assertEqual(first.getAttribute('min'), '2027-02-01');
    assertEqual(first.getAttribute('max'), '2027-06-30');

    SemConfig.setRange(root, '2027-03-01', '2027-05-01');
    root.querySelector('[data-add-date="dates_excluded"]').click();
    var rows = root.querySelectorAll('[data-list="dates_excluded"] .date-row');
    var second = rows[rows.length - 1].querySelector('input[type="date"]');
    assertEqual(second.getAttribute('min'), '2027-03-01');
    assertEqual(second.getAttribute('max'), '2027-05-01');
  });

  test('SemConfig.bind: add/remove rows and toggle periods', function () {
    var root = mount({
      time_schedule: [['08:30', '10:00'], ['10:10', '11:40']],
      dates_excluded: [],
      date_time_excluded: {}
    });
    var periods = 2;
    SemConfig.bind(root, function () { return periods; });

    root.querySelector('[data-add-date="dates_excluded"]').click();
    assertEqual(root.querySelectorAll('[data-list="dates_excluded"] .date-row').length, 1);
    var dateInp = root.querySelector('[data-list="dates_excluded"] input[type="date"]');
    dateInp.value = '2027-04-01';

    var monday = root.querySelector('[data-weekly] [data-wd="Monday"][data-p="1"]');
    monday.click();
    assertEqual(monday.getAttribute('aria-pressed'), 'true');
    assertEqual(SemConfig.read(root).day_time_excluded, { Monday: [1] });

    root.querySelector('[data-add-dated]').click();
    var dated = root.querySelector('[data-dated] .dated-row');
    assertEqual(root.querySelectorAll('[data-dated] .dated-row').length, 1);
    assertEqual(dated.querySelectorAll('[data-p]').length, 2);
    dated.querySelector('input[type="date"]').value = '2027-04-01';
    dated.querySelector('[data-p="2"]').click();
    assertEqual(SemConfig.read(root).date_time_excluded, { '2027-04-01': [2] });

    root.querySelector('[data-list="dates_excluded"] [data-rm-date]').click();
    assertEqual(root.querySelectorAll('[data-list="dates_excluded"] .date-row').length, 0);
    root.querySelector('[data-rm-dated]').click();
    assertEqual(root.querySelectorAll('[data-dated] .dated-row').length, 0);
  });

  function errorsRoot() {
    var root = document.createElement('div');
    root.innerHTML =
      '<input type="date" id="fEnd" value="2027-06-30">' +
      '<span class="help field-err" data-err-for="end_date" hidden></span>' +
      '<div data-list="dates_excluded">' +
      '<div class="date-row"><input type="date" value="2027-03-08"></div>' +
      '<div class="date-row"><input type="date" value="2027-03-09"></div>' +
      '</div>' +
      '<span class="help field-err" data-err-for="dates_excluded" hidden></span>' +
      '<div data-weekly>' +
      '<button type="button" data-wd="Monday" data-p="1"></button>' +
      '<button type="button" data-wd="Monday" data-p="2"></button>' +
      '</div>' +
      '<span class="help field-err" data-err-for="day_time_excluded" hidden></span>' +
      '<div data-dated>' +
      '<div class="dated-row"><input type="date" value="2027-03-09"><button type="button" data-p="1"></button></div>' +
      '</div>' +
      '<span class="help field-err" data-err-for="date_time_excluded" hidden></span>' +
      '<div class="time-row"><input aria-label="Початок"><input aria-label="Кінець"></div>' +
      '<div class="time-row"><input aria-label="Початок"><input aria-label="Кінець"></div>' +
      '<span class="help field-err" data-err-for="time_schedule" hidden></span>';
    return root;
  }

  test('SemConfig.showErrors: dates_excluded[i] writes under the list slot', function () {
    var root = errorsRoot();
    var unmatched = SemConfig.showErrors(root, [
      { field: 'dates_excluded[1]', detail: 'Дата поза межами семестру' }
    ]);
    assertEqual(unmatched, []);
    var slot = root.querySelector('[data-err-for="dates_excluded"]');
    assertEqual(slot.textContent, 'Дата поза межами семестру');
    assertEqual(slot.hidden, false);
    var inputs = root.querySelectorAll('[data-list="dates_excluded"] input[type="date"]');
    assertEqual(inputs[0].classList.contains('is-err'), false);
    assertEqual(inputs[1].classList.contains('is-err'), true);
  });

  test('SemConfig.showErrors: day_time_excluded.Monday writes to the weekly slot', function () {
    var root = errorsRoot();
    SemConfig.showErrors(root, [{ field: 'day_time_excluded.Monday', detail: 'Пара вже зайнята' }]);
    var slot = root.querySelector('[data-err-for="day_time_excluded"]');
    assertEqual(slot.textContent, 'Пара вже зайнята');
    assertEqual(slot.hidden, false);
    assertEqual(root.querySelectorAll('[data-wd="Monday"].is-err').length, 2);
    assertEqual(root.querySelector('[data-err-for="day_time_excluded"]').hidden, false);
  });

  test('SemConfig.showErrors: unknown field is returned and writes no slot', function () {
    var root = errorsRoot();
    var unmatched = SemConfig.showErrors(root, [
      { field: 'foo', detail: 'Дивна помилка' },
      { field: 'dates_excluded[0]', detail: 'Дата поза межами семестру' }
    ]);
    assertEqual(unmatched.length, 1);
    assertEqual(unmatched[0].field, 'foo');
    assertEqual(unmatched[0].detail, 'Дивна помилка');
    assertEqual(root.querySelector('[data-err-for="foo"]'), null);
    assertEqual(root.querySelectorAll('[data-err-for]').length, 5);
    assertEqual(root.querySelector('[data-err-for="day_time_excluded"]').hidden, true);
  });

  test('SemConfig.clearErrors: hides slots, clears text and removes is-err', function () {
    var root = errorsRoot();
    SemConfig.showErrors(root, [
      { field: 'dates_excluded[1]', detail: 'Дата поза межами семестру' },
      { field: 'day_time_excluded.Monday', detail: 'Пара вже зайнята' },
      { field: 'time_schedule[0]', detail: 'Неправильний час' },
      { field: 'end_date', detail: 'Дата завершення раніше за початок' }
    ]);
    assert(root.querySelectorAll('.is-err').length > 0, 'expected marked controls');
    SemConfig.clearErrors(root);
    assertEqual(root.querySelectorAll('.is-err').length, 0);
    Array.prototype.forEach.call(root.querySelectorAll('[data-err-for]'), function (slot) {
      assertEqual(slot.hidden, true);
      assertEqual(slot.textContent, '');
    });
  });
  test('SemCalendar.dayKind: configured weekend that is not Sat/Sun is off', function () {
    assertEqual(SemCalendar.dayKind({ weekends: ['Friday'] }, '2027-03-05'), 'off');
    assertEqual(SemCalendar.dayKind({ weekends: ['Monday', 'Tuesday'] }, '2027-03-05'), 'work');
  });

  test('SemCalendar.dayKind: date in dates_excluded is off', function () {
    var config = { weekends: ['Saturday', 'Sunday'], dates_excluded: ['2027-03-08'] };
    assertEqual(SemCalendar.dayKind(config, '2027-03-08'), 'off');
  });

  test('SemCalendar.dayKind: date in dates_included is extra', function () {
    var config = { weekends: ['Saturday', 'Sunday'], dates_included: ['2027-03-14'] };
    assertEqual(SemCalendar.dayKind(config, '2027-03-14'), 'extra');
  });

  test('SemCalendar.dayKind: normal working day', function () {
    var config = { weekends: ['Saturday', 'Sunday'], dates_excluded: ['2027-03-08'] };
    assertEqual(SemCalendar.dayKind(config, '2027-03-09'), 'work');
    assertEqual(SemCalendar.dayKind({}, '2027-03-09'), 'work');
  });

  test('SemCalendar.dayKind: dates_included wins over dates_excluded', function () {
    var config = {
      weekends: ['Sunday'],
      dates_excluded: ['2027-03-14'],
      dates_included: ['2027-03-14']
    };
    assertEqual(SemCalendar.dayKind(config, '2027-03-14'), 'extra');
  });
})();
