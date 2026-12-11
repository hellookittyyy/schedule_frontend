/* Teacher availability grid (days × periods) over the teacher's semester constraints:
   `unwanted_time` (soft: the generator tries to avoid these periods), `time_block` (hard: never
   scheduled) and `day_off` (whole days). A cell click cycles free → unwanted → blocked → free.
   Shared by the admin teacher page and the teacher cabinet. Classic script: window.AvailGrid.
     AvailGrid.semesterGrid(semId, semesters) -> Promise<{days, periods}>
     AvailGrid.mount(box, {teacherId, semId, grid, constraints, queue, idle, reload})
   `queue(fn, {errorText})` runs writes in order and returns a Promise; `idle()` says whether the
   caller has no writes pending (re-render only then); `reload()` runs after a failed write. */
(function () {
  'use strict';

  var DAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
  var DAY_FULL = ['Понеділок', 'Вівторок', 'Середа', 'Четвер', 'П’ятниця', 'Субота', 'Неділя'];
  function esc(s) { return UI.escapeHtml(s); }

  // Cell states: CSS class and the name read out in the cell's aria-label.
  var STATES = { free: { cls: '', name: 'вільно' }, soft: { cls: 'soft', name: 'небажано' }, off: { cls: 'off', name: 'неможливо' } };
  var NEXT = { free: 'soft', soft: 'off', off: 'free' };
  function cellAttrs(state, label) {
    return 'class="c' + (STATES[state].cls ? ' ' + STATES[state].cls : '') + '" data-state="' + state + '" aria-label="' + label + ': ' + STATES[state].name + '"';
  }

  /* ---------- semester grid: days × periods from the semester's timeslots ---------- */
  var gridCache = {}; // semester id -> Promise<{days, periods}>
  function semesterGrid(id, semesters) {
    if (!gridCache[id]) {
      gridCache[id] = apiRequest('/timeslots/?semester=' + encodeURIComponent(id)).then(function (slots) {
        slots = (slots && slots.results) || slots || [];
        var per = {}, sunday = false;
        slots.forEach(function (s) {
          if (Number(s.day_of_week) === 7) sunday = true;
          var n = Number(s.period_number);
          if (!per[n]) per[n] = { n: n, start: String(s.start_time || '').slice(0, 5), end: String(s.end_time || '').slice(0, 5) };
        });
        var periods = Object.keys(per).map(function (k) { return per[k]; }).sort(function (a, b) { return a.n - b.n; });
        if (!periods.length) {
          var sem = (semesters || []).find(function (x) { return String(x.id) === String(id); });
          var ts = (sem && sem.configuration && sem.configuration.time_schedule) || [];
          periods = ts.map(function (p, i) { return { n: i + 1, start: String(p[0] || ''), end: String(p[1] || '') }; });
        }
        return { days: sunday ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6], periods: periods };
      });
      gridCache[id].catch(function () { delete gridCache[id]; });
    }
    return gridCache[id];
  }

  /* ---------- the grid ---------- */
  function Grid(box, opts) {
    this.box = box;
    this.teacherId = opts.teacherId;
    this.sid = opts.semId;
    this.grid = opts.grid;
    this.cons = opts.constraints || [];
    this.queue = opts.queue || function (fn) { return Promise.resolve().then(fn); };
    this.idle = opts.idle || function () { return true; };
    this.reload = opts.reload || function () {};
    this.inflight = 0; // this grid's queued writes not yet settled
    this.failed = false;
  }

  function mount(box, opts) {
    if (!opts.grid.periods.length) {
      UI.state(box, 'empty', { text: 'У семестрі ще немає розкладу дзвінків' });
      return null;
    }
    var g = new Grid(box, opts);
    g.render();
    box._grid = g; // one listener per box; a reload replaces the grid it talks to
    if (!box._gridWired) {
      box._gridWired = true;
      box.addEventListener('click', function (e) { if (box._grid) box._grid.onClick(e); });
    }
    return g;
  }

  // Reload after a failure only once all of this grid's writes settle, so it reads fresh rows.
  Grid.prototype.after = function (p) {
    var self = this;
    this.inflight++;
    function settled(ok) {
      self.inflight--;
      if (!ok) self.failed = true;
      if (self.inflight > 0) return;
      if (self.failed) { self.failed = false; self.reload(); }
      else if (self.idle() && document.contains(self.box)) self.render();
    }
    return p.then(function () { settled(true); }, function () { settled(false); });
  };

  Grid.prototype.onClick = function (e) {
    var self = this;
    var c = e.target.closest('button.c[data-day]');
    var h = e.target.closest('button.hd[data-day]');
    if (c) {
      var day = Number(c.dataset.day), p = Number(c.dataset.p);
      var next = NEXT[c.dataset.state] || 'soft';
      var label = String(c.getAttribute('aria-label') || '').replace(/: [^:]*$/, '');
      c.className = 'c' + (STATES[next].cls ? ' ' + STATES[next].cls : '');
      c.dataset.state = next;
      c.setAttribute('aria-label', label + ': ' + STATES[next].name);
      return this.after(this.queue(function () { return self.setState(day, p, next); },
        { errorText: 'Не вдалося зберегти доступність' }));
    }
    if (h) {
      var d = Number(h.dataset.day);
      var off = !h.classList.contains('is-off');
      h.classList.toggle('is-off', off); h.setAttribute('aria-pressed', String(off));
      return this.after(this.queue(function () { return self.setDayOff(d, off); },
        { errorText: 'Не вдалося зберегти доступність' }));
    }
  };

  Grid.prototype.of = function (type) {
    return this.cons.filter(function (c) { return c.configuration && c.configuration.type === type; });
  };
  Grid.prototype.has = function (type, day, p) {
    return this.of(type).some(function (c) {
      var v = (c.configuration.value || {})[String(day)] || [];
      return v.map(Number).indexOf(p) >= 0;
    });
  };
  Grid.prototype.isBlocked = function (day, p) { return this.has('time_block', day, p); };
  Grid.prototype.isUnwanted = function (day, p) { return this.has('unwanted_time', day, p); };
  // A cell found in both lists (edited elsewhere) shows as blocked: the hard rule wins.
  Grid.prototype.stateOf = function (day, p) {
    return this.isBlocked(day, p) ? 'off' : this.isUnwanted(day, p) ? 'soft' : 'free';
  };
  Grid.prototype.isDayOff = function (day) {
    return this.of('day_off').some(function (c) { return (c.configuration.days || []).map(Number).indexOf(day) >= 0; });
  };

  Grid.prototype.render = function () {
    var self = this, g = this.grid;
    var h = '<span></span>' + g.days.map(function (d) {
      var off = self.isDayOff(d);
      return '<button type="button" class="hd' + (off ? ' is-off' : '') + '" data-day="' + d + '" aria-pressed="' + off + '" title="' +
        DAY_FULL[d - 1] + (off ? ': вихідний — натисніть, щоб скасувати' : ': зробити вихідним') + '">' + DAY_SHORT[d - 1] + '</button>';
    }).join('');
    g.periods.forEach(function (p) {
      var time = p.start ? p.start + (p.end ? '–' + p.end : '') : '';
      h += '<span class="hd tm" title="' + p.n + ' пара' + (time ? ', ' + time : '') + '">' + esc(p.start || p.n) + '</span>';
      g.days.forEach(function (d) {
        var label = DAY_FULL[d - 1] + ', ' + p.n + ' пара';
        if (self.isDayOff(d)) {
          h += '<button type="button" class="c block" disabled aria-label="' + label + ': вихідний день"></button>';
        } else {
          h += '<button type="button" ' + cellAttrs(self.stateOf(d, p.n), label) + ' data-day="' + d + '" data-p="' + p.n + '"></button>';
        }
      });
    });
    this.box.innerHTML = '<div class="avail" style="--days:' + g.days.length + '">' + h + '</div>' +
      '<div class="legend"><span><i class="free"></i>доступний</span><span><i class="soft"></i>небажано</span>' +
      '<span><i class="off"></i>неможливо</span><span><i class="block"></i>вихідний</span></div>';
  };

  /* ---------- writes ---------- */
  Grid.prototype.replace = function (old, fresh) {
    var i = this.cons.indexOf(old);
    if (fresh) { if (i >= 0) this.cons[i] = fresh; else this.cons.push(fresh); }
    else if (i >= 0) this.cons.splice(i, 1);
  };
  // Same shape as admin/constraints (the API validates the entity even on partial updates).
  Grid.prototype.payload = function (configuration, active) {
    return { semester: Number(this.sid), teacher: this.teacherId, group: null, stream: null, room: null, configuration: configuration, is_active: active };
  };
  Grid.prototype.post = function (configuration) {
    var self = this;
    return apiRequest('/semester_constraints/', 'POST', this.payload(configuration, true))
      .then(function (c) { self.replace(null, c); });
  };
  // Write a new configuration; an emptied rule is deleted instead of kept empty.
  Grid.prototype.write = function (c, configuration, empty) {
    var self = this;
    if (empty) return apiRequest('/semester_constraints/' + c.id + '/', 'DELETE').then(function () { self.replace(c, null); });
    return apiRequest('/semester_constraints/' + c.id + '/', 'PUT', this.payload(configuration, c.is_active !== false))
      .then(function (fresh) { self.replace(c, fresh); });
  };
  // Add or remove one period in the teacher's `type` rule ({type, value: {"<day>": [periods]}}).
  Grid.prototype.setCell = function (type, day, p, on) {
    var self = this, key = String(day);
    if (on === this.has(type, day, p)) return Promise.resolve();
    var rules = this.of(type);
    if (on) {
      if (!rules.length) { var v = {}; v[key] = [p]; return this.post({ type: type, value: v }); }
      var val = JSON.parse(JSON.stringify(rules[0].configuration.value || {}));
      val[key] = (val[key] || []).map(Number).concat([p]).sort(function (a, b) { return a - b; });
      return this.write(rules[0], { type: type, value: val }, false);
    }
    return rules.reduce(function (pr, c) {
      return pr.then(function () {
        var val = JSON.parse(JSON.stringify(c.configuration.value || {}));
        var arr = (val[key] || []).map(Number);
        if (arr.indexOf(p) < 0) return;
        arr = arr.filter(function (x) { return x !== p; });
        if (arr.length) val[key] = arr; else delete val[key];
        return self.write(c, { type: type, value: val }, !Object.keys(val).length);
      });
    }, Promise.resolve());
  };
  Grid.prototype.setBlocked = function (day, p, on) { return this.setCell('time_block', day, p, on); };
  Grid.prototype.setUnwanted = function (day, p, on) { return this.setCell('unwanted_time', day, p, on); };
  // Move a cell to `state`, removing it from the other list first so the two lists stay disjoint.
  Grid.prototype.setState = function (day, p, state) {
    var self = this;
    var hard = state === 'off', soft = state === 'soft';
    var first = hard ? function () { return self.setUnwanted(day, p, false); } : function () { return self.setBlocked(day, p, false); };
    var second = hard ? function () { return self.setBlocked(day, p, true); } : function () { return self.setUnwanted(day, p, soft); };
    return first().then(second);
  };
  Grid.prototype.setDayOff = function (day, on) {
    var self = this;
    if (on === this.isDayOff(day)) return Promise.resolve();
    var dos = this.of('day_off');
    if (on) {
      if (!dos.length) return this.post({ type: 'day_off', days: [day] });
      var days = (dos[0].configuration.days || []).map(Number).concat([day]).sort(function (a, b) { return a - b; });
      return this.write(dos[0], { type: 'day_off', days: days }, false);
    }
    return dos.reduce(function (pr, c) {
      return pr.then(function () {
        var days = (c.configuration.days || []).map(Number);
        if (days.indexOf(day) < 0) return;
        days = days.filter(function (x) { return x !== day; });
        return self.write(c, { type: 'day_off', days: days }, !days.length);
      });
    }, Promise.resolve());
  };

  window.AvailGrid = { semesterGrid: semesterGrid, mount: mount, Grid: Grid };
})();
