/* admin/login/login.js (plan 0003 T5): LoginPage.attempt and nextFrom, with FakeApi. */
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

  function failRoute(status, data) {
    return function () {
      var err = new Error((data && data.detail) || 'request failed');
      err.status = status;
      err.data = data;
      throw err;
    };
  }

  test('LoginPage.attempt: success stores the session', function () {
    var prev = saveAuth();
    FakeApi.install();
    try {
      Auth.clear();
      FakeApi.route('POST /auth/login/', {
        token: 'tok-123',
        user: { id: 1, username: 'admin', is_staff: true, role: 'admin', teacher_id: null, teacher_name: '' }
      });
      return LoginPage.attempt('admin', 'secret').then(function (res) {
        assertEqual(res, { ok: true });
        assertEqual(FakeApi.calls.length, 1);
        assertEqual(FakeApi.calls[0].body, { username: 'admin', password: 'secret' });
        assertEqual(Auth.get(), {
          token: 'tok-123',
          username: 'admin',
          role: 'admin',
          teacherName: ''
        });
      }).finally(function () {
        FakeApi.reset();
        restoreAuth(prev);
      });
    } catch (err) {
      FakeApi.reset();
      restoreAuth(prev);
      throw err;
    }
  });

  test('LoginPage.attempt: teacher login stores the cabinet fields and lands in /admin/me/', function () {
    var prev = saveAuth();
    FakeApi.install();
    try {
      Auth.clear();
      FakeApi.route('POST /auth/login/', {
        token: 'tok-teacher',
        user: { id: 5, username: 'ivanov', is_staff: false, role: 'teacher', teacher_id: 7, teacher_name: 'Іванов Іван Іванович' }
      });
      return LoginPage.attempt('ivanov', 'secret').then(function (res) {
        assertEqual(res, { ok: true });
        assertEqual(Auth.get(), {
          token: 'tok-teacher',
          username: 'ivanov',
          role: 'teacher',
          teacherId: 7,
          teacherName: 'Іванов Іван Іванович'
        });
        assertEqual(LoginPage.landing('?next=/admin/rooms/'), '/admin/me/');
      }).finally(function () {
        FakeApi.reset();
        restoreAuth(prev);
      });
    } catch (err) {
      FakeApi.reset();
      restoreAuth(prev);
      throw err;
    }
  });

  test('LoginPage.landing: an admin keeps next', function () {
    var prev = saveAuth();
    try {
      Auth.set({ token: 'abc', username: 'admin', role: 'admin' });
      assertEqual(LoginPage.landing('?next=/admin/rooms/'), '/admin/rooms/');
      assertEqual(LoginPage.landing(''), '/admin/');
    } finally {
      restoreAuth(prev);
    }
  });

  test('LoginPage.attempt: 403 not_staff without detail shows the fallback message', function () {
    var prev = saveAuth();
    FakeApi.install();
    try {
      Auth.clear();
      FakeApi.route('POST /auth/login/', failRoute(403, { code: 'not_staff' }));
      return LoginPage.attempt('nobody', 'secret').then(function (res) {
        assertEqual(res, { ok: false, message: 'Обліковий запис не має доступу до системи' });
        assertEqual(Auth.get(), null);
      }).finally(function () {
        FakeApi.reset();
        restoreAuth(prev);
      });
    } catch (err) {
      FakeApi.reset();
      restoreAuth(prev);
      throw err;
    }
  });

  test('LoginPage.attempt: 403 with a detail still shows the detail', function () {
    var prev = saveAuth();
    FakeApi.install();
    try {
      Auth.clear();
      FakeApi.route('POST /auth/login/', failRoute(403, { code: 'not_staff', detail: 'Обліковий запис викладача видалено' }));
      return LoginPage.attempt('nobody', 'secret').then(function (res) {
        assertEqual(res, { ok: false, message: 'Обліковий запис викладача видалено' });
        assertEqual(Auth.get(), null);
      }).finally(function () {
        FakeApi.reset();
        restoreAuth(prev);
      });
    } catch (err) {
      FakeApi.reset();
      restoreAuth(prev);
      throw err;
    }
  });

  test('LoginPage.attempt: 400 shows detail and stores nothing', function () {
    var prev = saveAuth();
    FakeApi.install();
    try {
      Auth.clear();
      FakeApi.route('POST /auth/login/', failRoute(400, { detail: 'Невірний логін або пароль', code: 'invalid_credentials' }));
      return LoginPage.attempt('admin', 'wrong').then(function (res) {
        assertEqual(res, { ok: false, message: 'Невірний логін або пароль' });
        assertEqual(Auth.get(), null);
      }).finally(function () {
        FakeApi.reset();
        restoreAuth(prev);
      });
    } catch (err) {
      FakeApi.reset();
      restoreAuth(prev);
      throw err;
    }
  });

  test('LoginPage.attempt: 429 shows the throttle message', function () {
    var prev = saveAuth();
    FakeApi.install();
    try {
      Auth.clear();
      FakeApi.route('POST /auth/login/', failRoute(429, null));
      return LoginPage.attempt('admin', 'secret').then(function (res) {
        assertEqual(res, { ok: false, message: 'Забагато спроб, спробуйте за хвилину' });
      }).finally(function () {
        FakeApi.reset();
        restoreAuth(prev);
      });
    } catch (err) {
      FakeApi.reset();
      restoreAuth(prev);
      throw err;
    }
  });

  test('LoginPage.attempt: empty password makes no request', function () {
    var prev = saveAuth();
    FakeApi.install();
    try {
      Auth.clear();
      return LoginPage.attempt('admin', '').then(function (res) {
        assertEqual(res, { ok: false, message: 'Введіть логін і пароль' });
        assertEqual(FakeApi.calls.length, 0);
      }).finally(function () {
        FakeApi.reset();
        restoreAuth(prev);
      });
    } catch (err) {
      FakeApi.reset();
      restoreAuth(prev);
      throw err;
    }
  });

  test('LoginPage.init: the form sends a teacher to the cabinet', function () {
    var prev = saveAuth();
    var hadToken = Object.prototype.hasOwnProperty.call(Auth, 'token');
    var prevToken = Auth.token;
    var hadGo = Object.prototype.hasOwnProperty.call(Auth, 'go');
    var prevGo = Auth.go;
    var host = document.createElement('div');
    host.innerHTML =
      '<form id="loginForm">' +
        '<input id="lg-user">' +
        '<input id="lg-pass">' +
        '<p id="lg-error" hidden></p>' +
        '<button type="submit">Увійти</button>' +
      '</form>';
    document.body.appendChild(host);
    var landed = [];

    function cleanup() {
      if (host.parentNode) host.parentNode.removeChild(host);
      FakeApi.reset();
      if (hadToken) Auth.token = prevToken;
      else delete Auth.token;
      if (hadGo) Auth.go = prevGo;
      else delete Auth.go;
      restoreAuth(prev);
    }

    FakeApi.install();
    try {
      Auth.clear();
      Auth.token = function () { return null; };
      Auth.go = function (url) { landed.push(url); };
      FakeApi.route('POST /auth/login/', {
        token: 't',
        user: { id: 2, username: 't1', is_staff: false, role: 'teacher', teacher_id: 7, teacher_name: 'Іванов Іван Іванович' }
      });
      LoginPage.init();
      document.getElementById('lg-user').value = 't1';
      document.getElementById('lg-pass').value = 'pw';
      document.getElementById('loginForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      return delay(0).then(function () {
        return delay(0);
      }).then(function () {
        assertEqual(landed, ['/admin/me/']);
        assertEqual(Auth.get().role, 'teacher');
      }).finally(cleanup);
    } catch (err) {
      cleanup();
      throw err;
    }
  });

  test('LoginPage.nextFrom: only admin paths, fallback /admin/', function () {
    assertEqual(LoginPage.nextFrom('?next=%2Fadmin%2Frooms%2F'), '/admin/rooms/');
    assertEqual(LoginPage.nextFrom('?next=https%3A%2F%2Fevil.com'), '/admin/');
    assertEqual(LoginPage.nextFrom(''), '/admin/');
  });
})();
