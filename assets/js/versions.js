/* Schedule versions client (plan 0011 T1): list/create/publish/restore/compare and row labels.
   Classic script: window.Versions. Needs api.js (apiRequest). */
(function () {
  'use strict';

  function list(semId) {
    return apiRequest('/schedule_versions/?semester=' + encodeURIComponent(semId));
  }

  function create(semId, comment) {
    var body = { semester_id: semId };
    if (typeof comment === 'string' && comment !== '') body.comment = comment;
    return apiRequest('/schedule_versions/', 'POST', body);
  }

  function publish(id) {
    return apiRequest('/schedule_versions/' + id + '/publish/', 'POST');
  }

  function restore(id) {
    return apiRequest('/schedule_versions/' + id + '/restore/', 'POST');
  }

  function compare(a, b) {
    return apiRequest('/schedule_versions/' + a + '/compare/?with=' + encodeURIComponent(b));
  }

  function pad(value) {
    return value < 10 ? '0' + value : '' + value;
  }

  function label(version) {
    var base = 'Версія ' + version.number;
    var raw = version.created_at;
    if (!raw) return base;
    var date = new Date(raw);
    if (isNaN(date.getTime())) return base;
    return base + ' · ' + pad(date.getDate()) + '.' + pad(date.getMonth() + 1) +
      ', ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
  }

  function sourceText(version) {
    if (version.source === 'initial') return 'початкова';
    if (version.source === 'manual') return 'вручну';
    if (version.source === 'generation') {
      return version.mode === 'optimise' ? 'генерація: оптимізація' : 'генерація: швидко';
    }
    return version.source || '—';
  }

  window.Versions = {
    list: list,
    create: create,
    publish: publish,
    restore: restore,
    compare: compare,
    label: label,
    sourceText: sourceText
  };
})();
