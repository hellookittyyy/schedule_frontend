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
      day_time_excluded: { Monday: [4, 5], Thursday: [2] },
      date_time_excluded: { '2027-03-09': [3, 4] }
    };
    var root = mount(cfg, { start: '2027-02-01', end: '2027-06-30' });
    assert(root.querySelector('[data-cal-config]'), 'wrapper is missing');
    assertEqual(root.querySelectorAll('[data-cal-config] .field').length, 4);
    assertEqual(SemConfig.read(root), {
      dates_excluded: ['2027-03-08', '2027-01-01'],
      dates_included: ['2027-03-13'],
      day_time_excluded: { Monday: [4, 5], Thursday: [2] },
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
})();
