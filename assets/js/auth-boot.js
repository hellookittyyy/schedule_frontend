/* Redirects an anonymous or out-of-place admin visit before first paint. Self-contained; load in <head>. */
(function () {
  if (location.pathname.indexOf('/admin/') !== 0) return;
  if (location.pathname.indexOf('/admin/login/') === 0) return;

  var data = null;
  try {
    var raw = localStorage.getItem('schedule.auth');
    if (raw) data = JSON.parse(raw);
  } catch (e) {}

  if (!data || typeof data.token !== 'string') {
    location.replace('/admin/login/?next=' + encodeURIComponent(location.pathname + location.search));
    return;
  }

  var role = data.role || 'admin';
  var isMe = location.pathname === '/admin/me' || location.pathname.indexOf('/admin/me/') === 0;

  if (role === 'teacher' && !isMe) {
    location.replace('/admin/me/');
    return;
  }
  if (role !== 'teacher' && isMe) {
    location.replace('/admin/');
  }
})();
