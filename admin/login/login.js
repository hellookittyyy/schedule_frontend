/* Login page (plan 0003 T5): window.LoginPage. Needs auth.js, api.js. */
(function () {
  'use strict';

  function nextFrom(search) {
    return Auth.safeNext(new URLSearchParams(search).get('next'));
  }

  function landing(search) {
    if (Auth.role() === 'teacher') return '/admin/me/';
    return nextFrom(search);
  }

  async function attempt(username, password) {
    if (!username || !password) return { ok: false, message: 'Введіть логін і пароль' };
    try {
      var data = await apiRequest('/auth/login/', 'POST', { username: username, password: password });
      Auth.set({
        token: data.token,
        username: data.user.username,
        role: data.user.role,
        teacherId: data.user.teacher_id,
        teacherName: data.user.teacher_name,
      });
      return { ok: true };
    } catch (err) {
      if (err.status === 429) return { ok: false, message: 'Забагато спроб, спробуйте за хвилину' };
      if (err.status === 0) return { ok: false, message: 'Немає зв\'язку з сервером' };
      if (err.status === 403 && err.data && err.data.code === 'not_staff' && !err.data.detail) {
        return { ok: false, message: 'Обліковий запис не має доступу до системи' };
      }
      return { ok: false, message: (err.data && err.data.detail) || err.message };
    }
  }

  function init() {
    var form = document.getElementById('loginForm');
    if (!form) return;

    var params = new URLSearchParams(location.search);
    if (params.has('username') || params.has('password')) {
      var next = params.get('next');
      history.replaceState(null, '', location.pathname + (next ? '?next=' + encodeURIComponent(next) : ''));
    }

    if (Auth.token()) {
      Auth.go(landing(location.search));
      return;
    }

    var user = document.getElementById('lg-user');
    var pass = document.getElementById('lg-pass');
    var error = document.getElementById('lg-error');
    var submit = form.querySelector('button[type="submit"]');

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      error.hidden = true;
      submit.disabled = true;
      LoginPage.attempt(user.value.trim(), pass.value).then(function (res) {
        if (res.ok) {
          Auth.go(landing(location.search));
          return;
        }
        error.textContent = res.message;
        error.hidden = false;
        submit.disabled = false;
      });
    });

    submit.disabled = false;
    user.focus();
  }

  window.LoginPage = { nextFrom: nextFrom, landing: landing, attempt: attempt, init: init };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
