/* assets/js/shell.js (plan 0009 T2): the menu depends on the session role. */
(function () {
  'use strict';

  var KEY = 'schedule.auth';

  function saveAuth() {
    return localStorage.getItem(KEY);
  }

  function restoreAuth(prev) {
    if (prev === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, prev);
  }

  // The nav links only, so the brand name ("Розклад") does not shadow the item text.
  function navLinks(html) {
    var box = document.createElement('div');
    box.innerHTML = html;
    return Array.prototype.slice.call(box.querySelectorAll('a.sh-nav-item'));
  }

  function navTexts(html) {
    return navLinks(html).map(function (a) { return a.textContent; });
  }

  function adminSession() {
    Auth.set({ token: 't', username: 'admin' });
  }

  function teacherSession() {
    Auth.set({ token: 't', username: 'teacher', role: 'teacher', teacherId: 5, teacherName: 'Іван Петренко' });
  }

  test('Shell.navHtml: admin sees the admin menu', function () {
    var prev = saveAuth();
    try {
      adminSession();
      var html = Shell.navHtml('/admin/');
      var texts = navTexts(html);
      assert(texts.indexOf('Розклад') !== -1, 'no schedule item');
      assert(texts.indexOf('Викладачі') !== -1, 'no teachers item');
      assert(texts.indexOf('Мій кабінет') === -1, 'cabinet shown to admin');
    } finally {
      restoreAuth(prev);
    }
  });

  test('Shell.navHtml: teacher sees only the cabinet', function () {
    var prev = saveAuth();
    try {
      teacherSession();
      var html = Shell.navHtml('/admin/me/');
      var links = navLinks(html);
      var texts = navTexts(html);
      assert(texts.indexOf('Мій кабінет') !== -1, 'no cabinet item');
      assert(texts.indexOf('Розклад') === -1, 'schedule shown to teacher');
      assert(texts.indexOf('Викладачі') === -1, 'teachers shown to teacher');
      assertEqual(links.length, 1, 'teacher has more than one menu item');
    } finally {
      restoreAuth(prev);
    }
  });

  test('Shell.navHtml: the cabinet is current on /admin/me/', function () {
    var prev = saveAuth();
    try {
      teacherSession();
      var links = navLinks(Shell.navHtml('/admin/me/'));
      assertEqual(links.length, 1, 'expected one menu item');
      assertEqual(links[0].getAttribute('aria-current'), 'page');
      assert(links[0].className.indexOf('is-active') !== -1, 'item is not active');
    } finally {
      restoreAuth(prev);
    }
  });

  test('Shell.navHtml: without Auth the menu is the admin one', function () {
    var auth = window.Auth;
    var prev = saveAuth();
    try {
      window.Auth = undefined;
      var texts = navTexts(Shell.navHtml('/admin/'));
      assert(texts.indexOf('Розклад') !== -1, 'admin menu missing without Auth');
    } finally {
      window.Auth = auth;
      restoreAuth(prev);
    }
  });
})();
