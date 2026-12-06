/* assets/js/api.js (plan 0003 T3): token header and the admin 401 guard.
   Calls the real window.Api.request: FakeApi only replaces window.apiRequest. */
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

  function stubFetch(body, status) {
    var calls = [];
    window.fetch = function (url, options) {
      calls.push({ url: url, options: options });
      return Promise.resolve(new Response(JSON.stringify(body), {
        status: status,
        headers: { 'Content-Type': 'application/json' }
      }));
    };
    return calls;
  }

  function expectReject(promise) {
    return Promise.resolve(promise).then(function () {
      throw new Error('expected the request to reject');
    }, function (err) {
      return err;
    });
  }

  test('Api.request: sends Authorization when a token is stored', function () {
    var prev = saveAuth();
    var realFetch = window.fetch;
    try {
      Auth.set({ token: 'abc', username: 'admin' });
      var calls = stubFetch({ ok: true }, 200);
      return Api.request('/test/', 'GET').then(function (data) {
        assertEqual(data, { ok: true });
        assertEqual(calls.length, 1);
        assertEqual(calls[0].options.headers.Authorization, 'Token abc');
      }).finally(function () {
        window.fetch = realFetch;
        restoreAuth(prev);
      });
    } catch (err) {
      window.fetch = realFetch;
      restoreAuth(prev);
      throw err;
    }
  });

  test('Api.request: no Authorization header without a token', function () {
    var prev = saveAuth();
    var realFetch = window.fetch;
    try {
      Auth.clear();
      var calls = stubFetch({ ok: true }, 200);
      return Api.request('/test/', 'GET').then(function () {
        assertEqual('Authorization' in calls[0].options.headers, false);
      }).finally(function () {
        window.fetch = realFetch;
        restoreAuth(prev);
      });
    } catch (err) {
      window.fetch = realFetch;
      restoreAuth(prev);
      throw err;
    }
  });

  test('Api.request: 401 on an admin path clears the token and redirects', function () {
    var prev = saveAuth();
    var realFetch = window.fetch;
    var realIsAdminPath = Auth.isAdminPath;
    var realRedirect = Auth.redirectToLogin;
    var redirects = 0;
    try {
      Auth.clear();
      Auth.set({ token: 'abc', username: 'admin' });
      Auth.isAdminPath = function () { return true; };
      Auth.redirectToLogin = function () { redirects++; };
      stubFetch({ detail: 'expired' }, 401);
      return expectReject(Api.request('/test/', 'GET')).then(function (err) {
        assertEqual(err.status, 401);
        assertEqual(redirects, 1, 'redirect once');
        assertEqual(Auth.get(), null, 'storage cleared');
      }).finally(function () {
        window.fetch = realFetch;
        Auth.isAdminPath = realIsAdminPath;
        Auth.redirectToLogin = realRedirect;
        restoreAuth(prev);
      });
    } catch (err) {
      window.fetch = realFetch;
      Auth.isAdminPath = realIsAdminPath;
      Auth.redirectToLogin = realRedirect;
      restoreAuth(prev);
      throw err;
    }
  });

  test('Api.request: 401 outside admin keeps the token and does not redirect', function () {
    var prev = saveAuth();
    var realFetch = window.fetch;
    var realIsAdminPath = Auth.isAdminPath;
    var realRedirect = Auth.redirectToLogin;
    var redirects = 0;
    try {
      Auth.clear();
      Auth.set({ token: 'abc', username: 'admin' });
      Auth.isAdminPath = function () { return false; };
      Auth.redirectToLogin = function () { redirects++; };
      stubFetch({ detail: 'expired' }, 401);
      return expectReject(Api.request('/test/', 'GET')).then(function (err) {
        assertEqual(err.status, 401);
        assertEqual(redirects, 0, 'no redirect');
        assertEqual(Auth.token(), 'abc', 'token kept');
      }).finally(function () {
        window.fetch = realFetch;
        Auth.isAdminPath = realIsAdminPath;
        Auth.redirectToLogin = realRedirect;
        restoreAuth(prev);
      });
    } catch (err) {
      window.fetch = realFetch;
      Auth.isAdminPath = realIsAdminPath;
      Auth.redirectToLogin = realRedirect;
      restoreAuth(prev);
      throw err;
    }
  });
})();
