/* Smoke test for UI.pluralForm (assets/js/ui.js). */
test('UI.pluralForm: Ukrainian plural forms', function () {
  assertEqual(UI.pluralForm(1, 'пара', 'пари', 'пар'), 'пара');
  assertEqual(UI.pluralForm(3, 'пара', 'пари', 'пар'), 'пари');
  assertEqual(UI.pluralForm(5, 'пара', 'пари', 'пар'), 'пар');
  assertEqual(UI.pluralForm(11, 'пара', 'пари', 'пар'), 'пар');
  assertEqual(UI.pluralForm(21, 'пара', 'пари', 'пар'), 'пара');
  assertEqual(UI.plural(3, 'пара', 'пари', 'пар'), '3 пари');
});

/* UI.confirmInline (plan 0003 T2): the onNo callback fires on «Ні» and Escape, not on yes. */
test('UI.confirmInline: «Ні» calls onNo once', function () {
  var el = document.createElement('div');
  var calls = 0;
  try {
    UI.confirmInline(el, {
      question: 'Перемістити?',
      onYes: function () {},
      onNo: function () { calls++; }
    });
    el.querySelector('.btn-ghost').click();
    assertEqual(calls, 1);
    assert(!el.classList.contains('is-confirm'), 'confirm closes on cancel');
  } finally {
    el.remove();
  }
});

test('UI.confirmInline: Escape calls onNo once', function () {
  var el = document.createElement('div');
  var calls = 0;
  try {
    UI.confirmInline(el, {
      question: 'Перемістити?',
      onYes: function () {},
      onNo: function () { calls++; }
    });
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assertEqual(calls, 1);
    assert(!el.classList.contains('is-confirm'), 'confirm closes on Escape');
  } finally {
    el.remove();
  }
});

test('UI.confirmInline: yes does not call onNo', function () {
  var el = document.createElement('div');
  var cancelCalls = 0;
  var yesCalls = 0;
  try {
    UI.confirmInline(el, {
      question: 'Перемістити?',
      onYes: function () { yesCalls++; },
      onNo: function () { cancelCalls++; }
    });
    el.querySelector('.btn-danger').click();
    assertEqual(yesCalls, 1);
    assertEqual(cancelCalls, 0);
  } finally {
    el.remove();
  }
});
