/* «Викладачі»: master–detail (assets/js/master-detail.js). */
(function () {
  'use strict';

  var esc = UI.escapeHtml;
  function ic(name, size) { return Icons.svg(name, { size: size || 16 }); }

  var allSubjects = [];
  var semesters = [];
  var semId = null;
  var md;

  var plural = UI.pluralForm;
  function initials(name) {
    var p = String(name || '').trim().split(/\s+/).filter(Boolean);
    return ((p[0] || '').charAt(0) + (p[1] || '').charAt(0)).toUpperCase() || '?';
  }
  function subjOf(t) { return t.subjects_details || []; }
  function byName(a, b) { return String(a.name || '').localeCompare(String(b.name || ''), 'uk'); }
  function semName(id) {
    var s = semesters.find(function (x) { return String(x.id) === String(id); });
    return s ? s.name : '';
  }
  function subjCountText(n) { return n ? n + ' ' + plural(n, 'предмет', 'предмети', 'предметів') : 'Без предметів'; }
  function errText(err, fb) { return UI.errorText(err, fb); }

  /* ---------- list ---------- */
  function renderRow(t) {
    var s = subjOf(t);
    return '<span class="avatar sm sec">' + esc(initials(t.name)) + '</span>' +
      '<div class="grow"><div class="name">' + esc(t.name) + '</div>' +
      '<div class="meta">' + (s.length ? esc(s.map(function (x) { return x.name; }).join(', ')) : 'Без предметів') + '</div></div>' +
      '<span class="num">' + s.length + '</span>';
  }

  /* ---------- detail ---------- */
  // Sections that exist only for a saved teacher (MasterDetail re-renders the detail after a Draft is created).
  function savedHtml() {
    var h = '';
    if (semesters.length) {
      var semOptions = semesters.map(function (s) {
        return '<option value="' + esc(s.id) + '"' + (String(s.id) === String(semId) ? ' selected' : '') + '>' + esc(s.name) + '</option>';
      }).join('');
      h = '<div class="section"><div class="section-title">Доступність <span class="muted sm">клік по клітинці: небажано → неможливо → вільно; по дню — вихідний</span>' +
          '<select class="select sm" id="t-sem" aria-label="Семестр">' + semOptions + '</select></div>' +
          '<div id="t-avail"></div></div>' +
        '<div class="section"><div class="section-title">Веде в групах <span class="muted sm" id="t-groups-sem"></span></div>' +
          '<div id="t-groups"></div></div>';
    }
    return h + '<div class="section"><div class="section-title">Обліковий запис</div><div id="t-account"></div></div>';
  }

  function renderDetail(t, ctx) {
    var draft = ctx.isDraft;
    return '' +
      '<div class="detail-head">' +
        '<span class="avatar lg sec">' + (draft && !t.name ? ic('user', 22) : esc(initials(t.name))) + '</span>' +
        '<div class="grow"><h2 class="detail-name" id="t-title">' + esc(t.name || 'Новий викладач') + '</h2>' +
        '<div class="muted" id="t-sub">' + esc(subjCountText(subjOf(t).length)) + '</div></div>' +
        '<span class="saved" data-md-saved hidden></span>' +
      '</div>' +
      '<div class="section"><div class="section-title">Основне</div>' +
        '<div class="fields">' +
          '<label class="f-label" for="t-name">ПІБ</label>' +
          '<div class="f-value"><input class="input" id="t-name" data-md-field="name" required autocomplete="off" ' +
            'placeholder="Наприклад: Іванов Іван Іванович" value="' + esc(t.name || '') + '"></div>' +
        '</div></div>' +
      '<div class="section"><div class="section-title">Предмети</div>' +
        '<div class="chips" id="t-subj-chips"></div>' +
        (allSubjects.length
          ? '<div class="combo inline mt"><input class="input sm" id="t-subj-add" role="combobox" aria-expanded="false" aria-controls="t-subj-list" ' +
              'aria-autocomplete="list" autocomplete="off" placeholder="Додати предмет…">' +
              '<div class="combo-list" id="t-subj-list" role="listbox" aria-label="Предмети"></div></div>'
          : '<p class="muted sm mt">У довіднику ще немає предметів. <a href="/admin/subjects/">Додати предмети</a></p>') +
      '</div>' +
      (draft ? '' : savedHtml()) +
      ctx.danger({ title: 'Видалити викладача', text: 'Разом із викладачем буде видалено його навчальні плани й заняття в розкладі.' });
  }

  function mount(el, t, ctx) {
    var name = el.querySelector('#t-name');
    name.addEventListener('input', function () {
      el.querySelector('#t-title').textContent = name.value.trim() || 'Новий викладач';
    });
    renderSubjectChips(t, ctx);
    wireCombo(t, ctx);
    if (!ctx.isDraft) mountSaved(el, t, ctx);
  }

  function mountSaved(el, t, ctx) {
    var sel = el.querySelector('#t-sem');
    if (sel) {
      sel.addEventListener('change', function () {
        semId = sel.value;
        md.setScope(semId);
      });
      loadSemesterParts(t, ctx);
    }
    mountAccount(el, t, ctx);
  }

  /* ---------- sign-in account ---------- */
  function mountAccount(el, t, ctx) {
    var box = el.querySelector('#t-account');
    if (!box) return;

    function paint(username) {
      if (!ctx.alive()) return;
      if (username) {
        box.innerHTML = '<div>Логін: <b>' + esc(username) + '</b></div>' +
          '<div class="danger" id="t-acc-danger" style="margin-top:12px">' +
            '<button type="button" class="btn btn-sm btn-danger-ghost" data-confirm>Видалити обліковий запис</button>' +
          '</div>';
        var danger = box.querySelector('#t-acc-danger');
        danger.addEventListener('click', function (e) {
          if (!e.target.closest('[data-confirm]')) return;
          UI.confirmInline(danger, {
            question: 'Видалити обліковий запис?',
            warning: 'Викладач більше не зможе увійти.',
            yes: 'Видалити',
            no: 'Скасувати',
            onYes: function () {
              return apiRequest('/teachers/' + t.id + '/account/', 'DELETE').then(function () {
                t.account_username = null;
                md.refresh(t);
                paint(null);
                UI.toast('Обліковий запис видалено', { type: 'ok' });
              }, function (err) {
                UI.toast(UI.errorText(err, 'Не вдалося видалити обліковий запис'), { type: 'err' });
              });
            }
          });
        });
        return;
      }
      box.innerHTML = '' +
        '<form class="acc-form" novalidate>' +
          '<div class="form-grid">' +
            '<div class="field"><label for="t-acc-user">Логін</label>' +
              '<input class="input" id="t-acc-user" autocomplete="username" required>' +
              '<div class="err-t" data-err="username"></div></div>' +
            '<div class="field"><label for="t-acc-pass">Пароль</label>' +
              '<input class="input" type="password" id="t-acc-pass" autocomplete="new-password" required>' +
              '<div class="err-t" data-err="password"></div></div>' +
          '</div>' +
          '<div class="form-actions"><button type="submit" class="btn btn-primary btn-sm">Створити</button></div>' +
        '</form>';
      var form = box.querySelector('form');
      var btn = form.querySelector('[type="submit"]');
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var errs = box.querySelectorAll('[data-err]');
        Array.prototype.forEach.call(errs, function (n) { n.textContent = ''; });
        btn.disabled = true;
        btn.classList.add('is-busy');
        apiRequest('/teachers/' + t.id + '/account/', 'POST', {
          username: form.querySelector('#t-acc-user').value.trim(),
          password: form.querySelector('#t-acc-pass').value
        }).then(function (res) {
          t.account_username = res.username;
          md.refresh(t);
          paint(res.username);
          UI.toast('Обліковий запис створено', { type: 'ok' });
        }, function (err) {
          if (!ctx.alive()) return;
          var data = err && err.data;
          if (err && err.status === 400 && data && Array.isArray(data.errors)) {
            var matched = false;
            data.errors.forEach(function (x) {
              var cell = Array.prototype.find.call(errs, function (n) { return n.getAttribute('data-err') === x.field; });
              if (cell) { cell.textContent = x.detail || ''; matched = true; }
            });
            btn.disabled = false;
            btn.classList.remove('is-busy');
            if (!matched) UI.toast(data.detail || 'Не вдалося створити обліковий запис', { type: 'err' });
            return;
          }
          if (err && err.status === 409 && data && data.code === 'account_exists') {
            UI.toast('У викладача вже є обліковий запис', { type: 'err' });
            apiRequest('/teachers/' + t.id + '/').then(function (fresh) {
              Object.assign(t, fresh);
              md.refresh(t);
              paint(fresh.account_username);
            }, function () {
              btn.disabled = false;
              btn.classList.remove('is-busy');
            });
            return;
          }
          btn.disabled = false;
          btn.classList.remove('is-busy');
          UI.toast(UI.errorText(err, 'Не вдалося створити обліковий запис'), { type: 'err' });
        });
      });
    }

    function load() {
      UI.state(box, 'loading');
      apiRequest('/teachers/' + t.id + '/').then(function (fresh) {
        Object.assign(t, fresh);
        paint(t.account_username);
      }, function (err) {
        if (!ctx.alive()) return;
        UI.state(box, 'error', {
          text: UI.errorText(err, 'Не вдалося завантажити обліковий запис'),
          actionLabel: 'Спробувати ще',
          onAction: load
        });
      });
    }

    if (t.account_username !== undefined) paint(t.account_username);
    else load();
  }

  /* ---------- subjects ---------- */
  function renderSubjectChips(t, ctx) {
    var box = ctx.el.querySelector('#t-subj-chips');
    if (!box || !ctx.alive()) return;
    var s = subjOf(t);
    box.innerHTML = s.length ? s.map(function (x) {
      return '<span class="chip static">' + esc(x.name) +
        '<button type="button" class="x" data-rm="' + esc(x.id) + '" aria-label="Прибрати «' + esc(x.name) + '»">' + ic('x', 12) + '</button></span>';
    }).join('') : '<span class="muted sm">Не призначено</span>';
    var sub = ctx.el.querySelector('#t-sub');
    if (sub) sub.textContent = subjCountText(s.length);
  }

  function wireCombo(t, ctx) {
    var el = ctx.el;
    el.querySelector('#t-subj-chips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-rm]');
      if (b) removeSubject(t, ctx, Number(b.getAttribute('data-rm')));
    });
    var input = el.querySelector('#t-subj-add');
    if (!input) return;
    var list = el.querySelector('#t-subj-list');
    var active = 0, opts = [];
    function available() {
      var have = subjOf(t).map(function (s) { return s.id; });
      var q = input.value.trim().toLowerCase();
      return allSubjects.filter(function (s) {
        return have.indexOf(s.id) < 0 && (!q || String(s.name).toLowerCase().indexOf(q) >= 0);
      });
    }
    function open() {
      opts = available();
      active = Math.min(active, Math.max(opts.length - 1, 0));
      list.innerHTML = opts.length ? opts.map(function (s, i) {
        return '<div class="combo-item' + (i === active ? ' is-active' : '') + '" role="option" id="t-subj-o' + i + '" aria-selected="' + (i === active) + '" data-add="' + esc(s.id) + '">' + esc(s.name) + '</div>';
      }).join('') : '<div class="combo-empty">' + (input.value.trim() ? 'Нічого не знайдено' : 'Усі предмети вже призначено') + '</div>';
      list.classList.add('is-open');
      input.setAttribute('aria-expanded', 'true');
      if (opts.length) input.setAttribute('aria-activedescendant', 't-subj-o' + active); else input.removeAttribute('aria-activedescendant');
      var a = list.querySelector('.is-active');
      if (a) a.scrollIntoView({ block: 'nearest' });
    }
    function close() {
      list.classList.remove('is-open');
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
    }
    function pick(id) {
      input.value = ''; active = 0;
      addSubject(t, ctx, id).then(function () { if (document.activeElement === input) open(); });
    }
    input.addEventListener('focus', open);
    input.addEventListener('input', function () { active = 0; open(); });
    input.addEventListener('blur', function () { setTimeout(close, 120); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(active + 1, opts.length - 1); open(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(active - 1, 0); open(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (opts[active]) pick(opts[active].id); }
      else if (e.key === 'Escape') { if (list.classList.contains('is-open')) { e.stopPropagation(); close(); } }
    });
    list.addEventListener('mousedown', function (e) { e.preventDefault(); });
    list.addEventListener('click', function (e) {
      var it = e.target.closest('[data-add]');
      if (it) pick(Number(it.getAttribute('data-add')));
    });
  }

  function syncTeacher(t, ctx, quiet) {
    return apiRequest('/teachers/' + t.id + '/').then(function (fresh) {
      Object.assign(t, fresh);
      md.refresh(t);
      if (ctx.alive()) { renderSubjectChips(t, ctx); if (!quiet) ctx.status('saved'); }
    });
  }

  function subjectIds(t) {
    return subjOf(t).map(function (s) { return s.id; }).join(',');
  }

  // One PUT per chip edit. Chip edits queue, so a newer edit may already be in flight when this
  // op fails; that newer op carries the failed change, so only re-read the server when it does not.
  function saveSubjects(t, ctx, failText) {
    var sent = null;
    return ctx.queue(function () {
      sent = subjectIds(t);
      return apiRequest('/teachers/' + t.id + '/', 'PUT', { name: t.name, subjects: subjOf(t).map(function (s) { return s.id; }) });
    }, { errorText: failText }).then(function (fresh) {
      var local = subjOf(t);
      var localIds = subjectIds(t);
      Object.assign(t, fresh);
      if (localIds !== sent) t.subjects_details = local; // a newer chip write owns the list; its response follows
      md.refresh(t);
      if (ctx.alive()) renderSubjectChips(t, ctx);
    }, function () {
      // No newer chip edit: re-read the server truth. Otherwise the queued op already carries the failed change.
      if (sent == null || sent !== subjectIds(t)) return;
      return syncTeacher(t, ctx, true).catch(function () {});
    });
  }

  // On a Draft the PUT is held until the teacher is created (it sends the full list, so a chip
  // already in the create is harmless); the chips repaint at once.
  function addSubject(t, ctx, subjectId) {
    var subj = allSubjects.find(function (s) { return s.id === subjectId; });
    if (!subj) return Promise.resolve();
    if (!subjOf(t).some(function (s) { return s.id === subjectId; })) {
      t.subjects_details = subjOf(t).concat([subj]);
    }
    var p = saveSubjects(t, ctx, 'Не вдалося додати предмет');
    if (!ctx.isDraft) return p;
    renderSubjectChips(t, ctx);
    p.catch(function () {});
    return Promise.resolve();
  }

  function removeSubject(t, ctx, subjectId) {
    var subj = subjOf(t).find(function (s) { return s.id === subjectId; });
    if (!subj) return;
    var draft = ctx.isDraft;
    t.subjects_details = subjOf(t).filter(function (s) { return s.id !== subjectId; });
    if (draft) renderSubjectChips(t, ctx);
    saveSubjects(t, ctx, 'Не вдалося прибрати предмет').then(function () {
      if (draft) return;
      UI.toast('Предмет «' + subj.name + '» прибрано', {
        type: 'ok',
        action: { label: 'Повернути', onClick: function () { addSubject(t, ctx, subjectId); } }
      });
    }, function () {});
  }

  function loadSemesterParts(t, ctx) {
    var sid = semId;
    var sub = ctx.el.querySelector('#t-groups-sem');
    if (sub) sub.textContent = semName(sid);
    loadAvailability(t, ctx, sid);
    loadGroups(t, ctx, sid);
  }

  /* ---------- availability: time_block / day_off constraints of this teacher ---------- */
  function loadAvailability(t, ctx, sid) {
    var box = ctx.el.querySelector('#t-avail');
    if (!box) return;
    UI.state(box, 'loading');
    ctx.load(Promise.all([
      AvailGrid.semesterGrid(sid, semesters),
      apiRequest('/semester_constraints/?semester=' + encodeURIComponent(sid) + '&teacher=' + t.id + '&is_active=true')
    ])).then(function (r) {
      var cons = (r[1] && r[1].results) || r[1] || [];
      AvailGrid.mount(box, {
        teacherId: t.id, semId: sid, grid: r[0], constraints: cons, queue: ctx.queue,
        idle: function () { return ctx.pending === 0 && ctx.alive(); },
        reload: function () { if (ctx.alive()) loadAvailability(t, ctx, sid); }
      });
    }, function (err) {
      UI.state(box, 'error', { text: errText(err, 'Не вдалося завантажити доступність'), actionLabel: 'Спробувати ще', onAction: function () { loadAvailability(t, ctx, sid); } });
    });
  }

  /* ---------- groups / streams taught in the semester (study plans) ---------- */
  function loadGroups(t, ctx, sid) {
    var box = ctx.el.querySelector('#t-groups');
    if (!box) return;
    UI.state(box, 'loading');
    ctx.load(apiRequest('/study_plans/?semester=' + encodeURIComponent(sid) + '&teacher=' + t.id)).then(function (plans) {
      plans = (plans && plans.results) || plans || [];
      var seen = {}, list = [];
      plans.forEach(function (p) {
        var key = p.group ? 'g' + p.group : 's' + p.stream;
        if (!seen[key]) {
          seen[key] = { href: p.group ? '/admin/groups/?id=' + p.group : '/admin/streams/?id=' + p.stream, name: p.group ? p.group_name : p.stream_name, stream: !p.group, subj: [] };
          list.push(seen[key]);
        }
        if (p.subject_name && seen[key].subj.indexOf(p.subject_name) < 0) seen[key].subj.push(p.subject_name);
      });
      if (!list.length) { box.innerHTML = '<span class="muted sm">У цьому семестрі занять немає</span>'; return; }
      list.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'uk'); });
      box.innerHTML = '<div class="chips">' + list.map(function (g) {
        return '<a class="chip link" href="' + esc(g.href) + '" title="' + esc(g.subj.join(', ')) + '">' +
          esc(g.name) + (g.stream ? ' <span class="muted">потік</span>' : '') + ic('chevR', 12) + '</a>';
      }).join('') + '</div>';
    }, function (err) {
      UI.state(box, 'error', { text: errText(err, 'Не вдалося завантажити навчальні плани'), actionLabel: 'Спробувати ще', onAction: function () { loadGroups(t, ctx, sid); } });
    });
  }

  /* ---------- controller ---------- */
  md = MasterDetail.create({
    root: '#teachers',
    title: 'Викладачі',
    color: '--c4',
    searchPlaceholder: 'Пошук викладача або предмета',
    addLabel: 'Додати викладача',
    draftLabel: 'Новий викладач',
    emptyText: 'Викладачів поки немає',
    removedText: 'Викладача видалено',
    removeQuestion: 'Точно видалити викладача?',
    countLabel: function (n) { return n + ' ' + plural(n, 'викладач', 'викладачі', 'викладачів'); },
    load: function () {
      return Promise.all([
        apiRequest('/teachers/'),
        apiRequest('/subjects/').catch(function () { UI.toast('Не вдалося завантажити предмети', { type: 'warn' }); return []; }),
        apiRequest('/semesters/').catch(function () { return []; })
      ]).then(function (r) {
        allSubjects = ((r[1] && r[1].results) || r[1] || []).slice().sort(byName);
        semesters = (r[2] && r[2].results) || r[2] || [];
        if (semId == null || !semName(semId)) {
          var cur = semesters.find(function (s) { return s.is_current; }) || semesters[0];
          semId = cur ? String(cur.id) : null;
        }
        return r[0];
      });
    },
    sort: byName,
    search: function (t, q) {
      if (String(t.name || '').toLowerCase().indexOf(q) >= 0) return true;
      return subjOf(t).some(function (s) { return String(s.name).toLowerCase().indexOf(q) >= 0; });
    },
    filters: [{ id: 'no-subjects', label: 'Без предметів', test: function (t) { return !subjOf(t).length; } }],
    renderRow: renderRow,
    renderDetail: renderDetail,
    mount: mount,
    newItem: function () { return { name: '', subjects_details: [] }; },
    create: function (v, t) {
      var payload = { name: v.name };
      if (subjOf(t).length) payload.subjects = subjOf(t).map(function (s) { return s.id; });
      return apiRequest('/teachers/', 'POST', payload);
    },
    update: function (t, ch) {
      return apiRequest('/teachers/' + t.id + '/', 'PUT', { name: ch.name != null ? ch.name : t.name });
    },
    // The backend deletes a teacher's study plans and their lessons with the teacher (CASCADE).
    removeWarning: function (t) {
      return Promise.all([
        apiRequest('/study_plans/?teacher=' + t.id),
        apiRequest('/lessons/?teacher_id=' + t.id)
      ]).then(function (r) {
        var plans = ((r[0] && r[0].results) || r[0] || []).length;
        var lessons = ((r[1] && r[1].results) || r[1] || []).length;
        if (!plans) return '';
        return 'Разом із викладачем буде видалено ' + UI.plural(plans, 'навчальний план', 'навчальні плани', 'навчальних планів') +
          (lessons ? ' і ' + UI.plural(lessons, 'пару', 'пари', 'пар') + ' в розкладі' : '') + '. Повернути їх не можна.';
      });
    },
    remove: function (t) { return apiRequest('/teachers/' + t.id + '/', 'DELETE'); }
  });
})();
