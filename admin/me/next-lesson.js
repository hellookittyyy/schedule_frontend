/* Next lesson (plan 0014 T1): pure picking/formatting for the teacher cabinet. Classic script: window.NextLesson. */
(function () {
  'use strict';

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function localDate(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function localTime(d) {
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function cmpStr(a, b) {
    a = a || ''; b = b || '';
    return a < b ? -1 : a > b ? 1 : 0;
  }

  function cmp(a, b) {
    var x = a.time_slot_details || {}, y = b.time_slot_details || {};
    return cmpStr(x.date, y.date) ||
      cmpStr(x.start_time, y.start_time) ||
      (x.period_number || 0) - (y.period_number || 0);
  }

  function slotDate(lesson) {
    var ts = lesson && lesson.time_slot_details;
    var s = ts && ts.date;
    if (!s) return null;
    var p = s.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }

  function pick(lessons, now) {
    var today = localDate(now);
    var time = localTime(now);
    var sorted = (lessons || []).filter(function (l) {
      return l && l.time_slot_details && l.time_slot_details.date;
    }).sort(cmp);
    for (var i = 0; i < sorted.length; i++) {
      var ts = sorted[i].time_slot_details;
      var start = (ts.start_time || '').slice(0, 5);
      var end = (ts.end_time || ts.start_time || '').slice(0, 5);
      if (ts.date > today || (ts.date === today && end > time)) {
        return { lesson: sorted[i], now: ts.date === today && start <= time && end > time };
      }
    }
    return null;
  }

  function relDay(dateStr, now) {
    var p = dateStr.split('-');
    var then = new Date(+p[0], +p[1] - 1, +p[2]);
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var days = Math.round((then.getTime() - today.getTime()) / 86400000);
    if (days <= 0) return 'сьогодні';
    if (days === 1) return 'завтра';
    return 'через ' + days + ' дн.';
  }

  window.NextLesson = { pick: pick, relDay: relDay, slotDate: slotDate };
})();
