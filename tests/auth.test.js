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

  test('Auth.set/get: stores the role and the teacher fields', function () {
    var prev = saveAuth();
    try {
      Auth.set({
        token: 'tok',
        username: 'ivanov',
        role: 'teacher',
        teacherId: 7,
        teacherName: 'Іванов Іван Іванович',
      });
      assertEqual(Auth.get(), {
        token: 'tok',
        username: 'ivanov',
        role: 'teacher',
        teacherId: 7,
        teacherName: 'Іванов Іван Іванович',
      });
      assertEqual(Auth.role(), 'teacher');
      assertEqual(Auth.teacherId(), 7);
      assertEqual(Auth.teacherName(), 'Іванов Іван Іванович');
    } finally {
      restoreAuth(prev);
    }
  });

  test('Auth.role: a session stored before the change counts as admin', function () {
    var prev = saveAuth();
    try {
      localStorage.setItem(KEY, JSON.stringify({ token: 'abc', username: 'admin' }));
      assertEqual(Auth.role(), 'admin');
      assertEqual(Auth.teacherId(), null);
      assertEqual(Auth.teacherName(), '');
    } finally {
      restoreAuth(prev);
    }
  });

  test('Auth role fields: no session falls back to admin', function () {
    var prev = saveAuth();
    try {
      Auth.clear();
      assertEqual(Auth.role(), 'admin');
      assertEqual(Auth.teacherId(), null);
      assertEqual(Auth.teacherName(), '');
    } finally {
      restoreAuth(prev);
    }
  });
})();
