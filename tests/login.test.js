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
        user: { id: 1, username: 'admin', is_staff: true }
      });
      return LoginPage.attempt('admin', 'secret').then(function (res) {
        assertEqual(res, { ok: true });
        assertEqual(FakeApi.calls.length, 1);
        assertEqual(FakeApi.calls[0].body, { username: 'admin', password: 'secret' });
        assertEqual(Auth.get(), { token: 'tok-123', username: 'admin' });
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

  test('LoginPage.nextFrom: only admin paths, fallback /admin/', function () {
    assertEqual(LoginPage.nextFrom('?next=%2Fadmin%2Frooms%2F'), '/admin/rooms/');
    assertEqual(LoginPage.nextFrom('?next=https%3A%2F%2Fevil.com'), '/admin/');
    assertEqual(LoginPage.nextFrom(''), '/admin/');
  });
})();
