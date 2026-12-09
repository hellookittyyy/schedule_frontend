/* Stored staff session: window.Auth. Classic script, loaded before api.js on admin pages. */
(function () {
  'use strict';

  var KEY = 'schedule.auth';

  function get() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data.token !== 'string') return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function set(obj) {
    var data = { token: obj.token, username: obj.username };
    if (obj.role != null) data.role = obj.role;
    if (obj.teacherId != null) data.teacherId = obj.teacherId;
    if (obj.teacherName != null) data.teacherName = obj.teacherName;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {}
  }

  function clear() {
    try { localStorage.removeItem(KEY); } catch (e) {}
  }

  function token() {
    var data = get();
    return data ? data.token : null;
  }

  function role() {
    var data = get();
    return (data && data.role) || 'admin';
  }

  function teacherId() {
    var data = get();
    return data && typeof data.teacherId === 'number' ? data.teacherId : null;
  }

  function teacherName() {
    var data = get();
    return data && typeof data.teacherName === 'string' ? data.teacherName : '';
  }

  function isAdminPath(p) {
    var path = p == null ? location.pathname : String(p);
    return path.indexOf('/admin/') === 0 && path.indexOf('/admin/login/') !== 0;
  }

  function loginUrl(next) {
    var target = next == null ? location.pathname + location.search : next;
    return '/admin/login/?next=' + encodeURIComponent(target);
  }

  function safeNext(next) {
    if (typeof next !== 'string') return '/admin/';
    if (next.indexOf('/admin/') !== 0) return '/admin/';
    if (next.indexOf('//') === 0 || next.indexOf('/admin/login') === 0) return '/admin/';
    if (next.indexOf('\\') !== -1 || next.indexOf(':') !== -1) return '/admin/';
    return next;
  }

  function redirectToLogin() {
    location.replace(loginUrl());
  }

  function go(url) {
    location.replace(url);
  }

  async function logout() {
    try {
      await apiRequest('/auth/logout/', 'POST');
    } catch (e) {}
    Auth.clear();
    Auth.go('/admin/login/');
  }

  window.Auth = {
    KEY: KEY,
    get: get,
    set: set,
    clear: clear,
    token: token,
    role: role,
    teacherId: teacherId,
    teacherName: teacherName,
    isAdminPath: isAdminPath,
    loginUrl: loginUrl,
    safeNext: safeNext,
    redirectToLogin: redirectToLogin,
    logout: logout,
    go: go,
  };
})();
