/* assets/js/auth.js (plan 0003 T1): token storage, admin path check, safe next, login URL. */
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

  test('Auth: set/get/clear round trip', function () {
    var prev = saveAuth();
    try {
      Auth.set({ token: 'abc', username: 'admin' });
      assertEqual(Auth.get(), { token: 'abc', username: 'admin' });
      assertEqual(Auth.token(), 'abc');
      Auth.clear();
      assertEqual(Auth.get(), null);
      assertEqual(Auth.token(), null);
    } finally {
      restoreAuth(prev);
    }
  });

  test('Auth: corrupt JSON reads as null', function () {
    var prev = saveAuth();
    try {
      localStorage.setItem(KEY, '{not json');
      assertEqual(Auth.get(), null);
      localStorage.setItem(KEY, JSON.stringify({ username: 'admin' }));
      assertEqual(Auth.get(), null, 'an object without a string token is not a session');
    } finally {
      restoreAuth(prev);
    }
  });

  test('Auth.isAdminPath: admin pages, but not the login page', function () {
    assertEqual(Auth.isAdminPath('/admin/'), true);
    assertEqual(Auth.isAdminPath('/admin/rooms/'), true);
    assertEqual(Auth.isAdminPath('/admin/login/'), false);
    assertEqual(Auth.isAdminPath('/'), false);
    assertEqual(Auth.isAdminPath('/tests/'), false);
  });

  test('Auth.safeNext: only same-origin admin paths survive', function () {
    assertEqual(Auth.safeNext('/admin/rooms/?id=3'), '/admin/rooms/?id=3');
    assertEqual(Auth.safeNext('//evil.com'), '/admin/');
    assertEqual(Auth.safeNext('https://evil.com'), '/admin/');
    assertEqual(Auth.safeNext('/admin/login/'), '/admin/');
    assertEqual(Auth.safeNext('/\\evil'), '/admin/');
    assertEqual(Auth.safeNext(null), '/admin/');
    assertEqual(Auth.safeNext('/index.html'), '/admin/');
  });

  test('Auth.loginUrl: encodes next', function () {
    assertEqual(
      Auth.loginUrl('/admin/rooms/?x=1'),
      '/admin/login/?next=%2Fadmin%2Frooms%2F%3Fx%3D1'
    );
  });
})();
