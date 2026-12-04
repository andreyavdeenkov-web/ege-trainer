/* Копия prototypes/school/book/book.js — собирается prototypes/school/book/build.js; не редактируйте здесь. */
/**
 * Интерактивный учебник — поведение блоков главы в браузере (прототип).
 * Общие блоки (ответы с разбором, самопроверка, оглавление, тема, режим согласования)
 * обслуживает ../hybrid/blocks/behaviors.js. Здесь — типы главы: раскладка, сличение
 * оглавлений, модель, документ под лупой. Без JavaScript всё содержание читается.
 * Ключи localStorage: sch:book:<id главы>:<id блока>[:часть].
 */
(function () {
  'use strict';

  var chapterId = document.body.getAttribute('data-lecture') || 'x';
  var PREFIX = 'sch:book:' + chapterId + ':';
  function get(k) { try { return JSON.parse(localStorage.getItem(PREFIX + k)); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function all(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function data(el, attr) { try { return JSON.parse(el.getAttribute(attr)); } catch (e) { return null; } }

  /* ================= Раскладка ================= */
  all('[data-sort]').forEach(function (box) {
    var d = data(box, 'data-sort');
    var revision = d.phase === 'revision';
    var st = get(d.ref) || {};
    st.before = st.before || {}; st.after = st.after || {};
    var phase = revision ? 'after' : 'before';
    var cards = all('[data-card]', box);
    var crit = box.querySelector('[data-crit]');
    var status = box.querySelector('[data-sort-status]');
    var open = box.querySelector('[data-sort-open]');
    var comm = box.querySelector('[data-sort-comm]');
    var labels = {};
    all('.bpile', box).forEach(function (p) { labels[p.getAttribute('data-pile')] = p.querySelector('.bpile__h').firstChild.textContent.trim(); });

    if (revision && !Object.keys(st.after).length) Object.keys(st.before).forEach(function (c) { st.after[c] = st.before[c]; });
    if (crit) crit.value = (revision ? st.critAfter : st.crit) || '';

    function save() { set(d.ref, st); }
    function render() {
      var placed = 0, changed = 0;
      cards.forEach(function (li) {
        var c = li.getAttribute('data-card'), pile = st[phase][c];
        if (pile) placed++;
        li.setAttribute('data-pile', pile || '');
        all('input', li).forEach(function (r) { r.checked = r.value === pile; });
        var was = li.querySelector('[data-was]');
        if (revision && was) {
          var b = st.before[c];
          var diff = b && pile && b !== pile;
          if (diff) changed++;
          was.hidden = !diff;
          was.textContent = diff ? 'было: ' + (labels[b] || b) : '';
        }
      });
      all('.bpile', box).forEach(function (p) {
        var id = p.getAttribute('data-pile');
        var list = cards.filter(function (li) { return st[phase][li.getAttribute('data-card')] === id; });
        p.querySelector('[data-count]').textContent = list.length;
        p.querySelector('[data-pile-list]').innerHTML = list.map(function (li) { return '<li>' + li.querySelector('.bcard__t').textContent + '</li>'; }).join('');
      });
      var msg = 'Разложено ' + placed + ' из ' + cards.length + '.';
      if (revision) {
        if (!Object.keys(st.before).length) msg = 'Раскладки из пролога в этом браузере нет — разложите карточки сейчас. ' + msg;
        else msg += ' Переложено: ' + changed + '.';
      } else if (placed === cards.length) msg += ' Гипотеза сохранена — вы вернётесь к ней в § 6.';
      status.textContent = msg;
      if (open) open.disabled = placed < cards.length;
      if (comm && st.opened && placed === cards.length) comm.hidden = false;
    }
    box.addEventListener('change', function (e) {
      if (e.target.type !== 'radio') return;
      var li = e.target.closest('[data-card]');
      st[phase][li.getAttribute('data-card')] = e.target.value;
      save(); render();
    });
    if (crit) crit.addEventListener('input', function () { if (revision) st.critAfter = crit.value; else st.crit = crit.value; save(); });
    if (open) open.addEventListener('click', function () {
      st.opened = true; save(); comm.hidden = false;
      /* В сопоставлении отмечаем, куда положил карточку ученик — без оценки */
      all('[data-gcard]', comm).forEach(function (li) {
        var p = st.after[li.getAttribute('data-gcard')];
        var tag = li.querySelector('.gtag') || document.createElement('span');
        tag.className = 'gtag'; tag.textContent = p ? 'у вас: ' + (labels[p] || p) : '';
        li.appendChild(tag);
      });
      comm.setAttribute('tabindex', '-1'); comm.focus();
    });
    /* Показ критерия из пролога рядом с новым */
    if (revision && st.crit && crit) {
      var prev = document.createElement('p');
      prev.className = 'sort__prev';
      prev.innerHTML = '<span class="label">Ваш критерий в прологе</span>';
      prev.appendChild(document.createTextNode(st.crit));
      crit.parentNode.insertBefore(prev, crit.previousElementSibling);
    }
    render();
    if (st.opened && open && !open.disabled) open.click();
  });

  /* ================= Сличение оглавлений: отметки ================= */
  all('[data-tocc]').forEach(function (box) {
    var id = box.getAttribute('data-lab') + ':marks';
    var marks = get(id) || [];
    var btns = all('[data-mark]', box);
    function render() { btns.forEach(function (b) { b.setAttribute('aria-pressed', String(marks.indexOf(b.getAttribute('data-mark')) !== -1)); }); }
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-mark'), i = marks.indexOf(k);
        if (i === -1) marks.push(k); else marks.splice(i, 1);
        set(id, marks); render();
      });
    });
    render();
  });

  /* ================= Модель ================= */
  all('[data-sim]').forEach(function (box) {
    var d = data(box, 'data-sim');
    var app = box.querySelector('[data-sim-app]');
    var tables = box.querySelector('[data-sim-tables]');
    var status = box.querySelector('[data-sim-status]');
    var st = get(d.id) || {};
    st.guess = st.guess || {}; st.checked = st.checked || {};
    st.epoch = st.epoch || d.epochs[0];
    var personas = all('[data-persona]', box);
    st.persona = st.persona || personas[0].getAttribute('data-persona');
    var labelOf = {};
    all('.sim__scale .res', box).forEach(function (r) { labelOf[r.className.replace(/.*res--/, '')] = r.textContent; });
    app.hidden = false; tables.hidden = true;
    var tablesBtn = box.querySelector('[data-sim-table]');

    function key(a) { return st.persona + ':' + a + ':' + st.epoch; }
    function save() { set(d.id, st); }
    function cellOf(k) { return box.querySelector('[data-simc="' + k + '"]'); }
    function resultOf(k) { var c = cellOf(k); return c ? c.querySelector('.simc__res').className.replace(/.*res--/, '') : null; }

    function show(li, k) {
      var out = li.querySelector('[data-out]');
      var c = cellOf(k);
      if (!c) { out.innerHTML = ''; return; }
      var g = st.guess[k], r = resultOf(k);
      var cmp = !g ? '<p class="act__cmp">Прогноз не был выбран.</p>' :
        g === r ? '<p class="act__cmp act__cmp--same">Ваш прогноз — «' + labelOf[g] + '» — совпадает с источником.</p>' :
        '<p class="act__cmp act__cmp--diff">Ваш прогноз — «' + labelOf[g] + '». По источнику — «' + labelOf[r] + '». Посмотрите, на чём основано расхождение.</p>';
      out.innerHTML = cmp + c.innerHTML;
      li.classList.add('is-checked');
    }
    function render() {
      personas.forEach(function (b) {
        var on = b.getAttribute('data-persona') === st.persona;
        b.setAttribute('aria-pressed', String(on));
      });
      all('[data-epoch]', box).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-epoch') === st.epoch)); });
      all('[data-pdesc]', box).forEach(function (p) {
        p.hidden = p.getAttribute('data-pdesc') !== st.persona;
        var after = p.querySelector('[data-after]'); if (after) after.hidden = st.epoch === d.epochs[0];
      });
      all('[data-enote]', box).forEach(function (n) { n.hidden = n.getAttribute('data-enote') !== st.epoch; });
      all('[data-action]', box).forEach(function (li) {
        var k = key(li.getAttribute('data-action'));
        li.querySelector('[data-guess]').value = st.guess[k] || '';
        li.classList.remove('is-checked');
        if (st.checked[k]) show(li, k); else li.querySelector('[data-out]').innerHTML = '';
      });
      var ks = Object.keys(st.checked), same = 0, guessed = 0;
      ks.forEach(function (k) { if (st.guess[k]) { guessed++; if (st.guess[k] === resultOf(k)) same++; } });
      var total = box.querySelectorAll('[data-simc]').length;
      status.textContent = 'Открыто клеток модели: ' + ks.length + ' из ' + total + '. ' + (guessed ? 'Прогноз совпал с источником в ' + same + ' из ' + guessed + ' случаев — расхождения не ошибки, а материал для вывода.' : '');
    }
    personas.forEach(function (b) { b.addEventListener('click', function () { st.persona = b.getAttribute('data-persona'); save(); render(); }); });
    all('[data-epoch]', box).forEach(function (b) { b.addEventListener('click', function () { st.epoch = b.getAttribute('data-epoch'); save(); render(); }); });
    all('[data-action]', box).forEach(function (li) {
      var a = li.getAttribute('data-action');
      li.querySelector('[data-guess]').addEventListener('change', function (e) { st.guess[key(a)] = e.target.value; save(); });
      li.querySelector('[data-check]').addEventListener('click', function () { st.checked[key(a)] = 1; save(); render(); });
    });
    tablesBtn.addEventListener('click', function () {
      var on = tables.hidden;
      tables.hidden = !on;
      tablesBtn.textContent = on ? 'Скрыть таблицу' : 'Показать всю таблицу';
      st.table = on; save();
      if (on) {
        all('[data-cell]', tables).forEach(function (td) { td.classList.toggle('is-seen', !!st.checked[td.getAttribute('data-cell')]); });
        tables.setAttribute('tabindex', '-1'); tables.focus();
      }
    });
    if (st.table) tablesBtn.click();
    render();
  });

  /* ================= Документ под лупой ================= */
  all('[data-fac]').forEach(function (box) {
    var DOCS = data(box, 'data-fac');
    var app = box.querySelector('.fac__app');
    box.querySelector('.fac__nojs').hidden = true;
    app.hidden = false;
    var viewer = app.querySelector('[data-viewer]');
    var stage = app.querySelector('[data-stage]');
    var zoomLabel = app.querySelector('[data-zoom-label]');
    var list = app.querySelector('[data-annots]');
    var labelCard = app.querySelector('[data-label-card]');
    var proof = app.querySelector('[data-proof]');
    var doc, s = 1, x = 0, y = 0, fit = 1;

    function apply(anim) {
      viewer.classList.toggle('no-anim', !anim);
      stage.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
      stage.style.setProperty('--inv', (1 / s).toFixed(4));
      zoomLabel.textContent = Math.round(s / fit * 100) + '%';
    }
    function maxS() { return Math.max(fit * 3.2, Math.min(1.4, fit * 2.4)); }
    function clamp() {
      var W = viewer.clientWidth, H = viewer.clientHeight, w = doc.w * s, h = doc.h * s;
      x = w <= W ? (W - w) / 2 : Math.min(40, Math.max(W - w - 40, x));
      y = h <= H ? (H - h) / 2 : Math.min(40, Math.max(H - h - 40, y));
    }
    function zoomAt(ns, cx, cy, anim) { ns = Math.max(fit, Math.min(maxS(), ns)); x = cx - (cx - x) * ns / s; y = cy - (cy - y) * ns / s; s = ns; clamp(); apply(anim); }
    function toFit(anim) { if (!viewer.clientWidth) return; fit = Math.min(viewer.clientWidth / doc.w, viewer.clientHeight / doc.h) * .94; s = fit; clamp(); apply(anim); }

    function load(id) {
      doc = DOCS.filter(function (dd) { return dd.id === id; })[0];
      doc.notes.forEach(function (n) { n.x = n.box[0] + n.box[2] / 2; n.y = n.box[1] + n.box[3] / 2; n.hx = Math.max(2.5, n.box[0] - 3); });
      all('[data-doc]', app).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-doc') === id)); });
      stage.innerHTML = '<img src="' + doc.img + '" width="' + doc.w + '" height="' + doc.h + '" alt="' + doc.alt.replace(/"/g, '&quot;') + '" draggable="false">' +
        doc.notes.map(function (n, i) { return '<span class="mark-box" data-box="' + i + '" style="left:' + n.box[0] + '%;top:' + n.box[1] + '%;width:' + n.box[2] + '%;height:' + n.box[3] + '%"></span>'; }).join('') +
        doc.notes.map(function (n, i) { return '<button type="button" class="hotspot" style="left:' + n.hx + '%;top:' + n.y + '%;transform:translate(-50%,-50%) scale(var(--inv,1))" data-spot="' + i + '" aria-label="Пометка ' + (i + 1) + '" aria-pressed="false">' + (i + 1) + '</button>'; }).join('');
      stage.style.width = doc.w + 'px'; stage.style.height = doc.h + 'px';
      labelCard.innerHTML = '<p class="label">Этикетка экспоната</p><h2>' + doc.label.title + '</h2><dl>' + doc.label.rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl>';
      list.innerHTML = doc.notes.map(function (n, i) {
        return '<li class="annot" data-annot="' + i + '"><button type="button" aria-expanded="false"><span class="n">' + (i + 1) + '</span><span class="annot__t">' + n.t + '</span>' +
          '<span class="annot__body">' + (n.tr ? '<span class="tr">' + n.tr + '</span>' : '') + n.body + '<span class="src">' + n.src + (n.proposed ? ' · <span class="x-proposed">на утверждение</span>' : '') + '</span></span></button></li>';
      }).join('');
      proof.innerHTML = (doc.proves ? '<div class="proof proof--yes"><p class="label">Что страница доказывает</p>' + doc.proves + '</div>' : '') + (doc.notProves ? '<div class="proof proof--no"><p class="label">Чего она не доказывает</p>' + doc.notProves + '</div>' : '');
      var img = stage.querySelector('img');
      if (img.complete) toFit(false); else img.addEventListener('load', function () { toFit(false); });
      toFit(false);
    }
    function focusNote(i) {
      var n = doc.notes[i];
      all('[data-spot]', stage).forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-spot') === i)); });
      all('[data-box]', stage).forEach(function (b) { b.classList.toggle('is-on', +b.getAttribute('data-box') === i); });
      all('[data-annot]', list).forEach(function (li) { var on = +li.getAttribute('data-annot') === i; li.setAttribute('aria-current', String(on)); li.querySelector('button').setAttribute('aria-expanded', String(on)); });
      s = Math.min(maxS(), fit * 2.4); x = viewer.clientWidth / 2 - doc.w * n.x / 100 * s; y = viewer.clientHeight / 2 - doc.h * n.y / 100 * s; clamp(); apply(true);
    }
    stage.addEventListener('click', function (e) { var b = e.target.closest('[data-spot]'); if (b) focusNote(+b.getAttribute('data-spot')); });
    list.addEventListener('click', function (e) { var li = e.target.closest('[data-annot]'); if (li) focusNote(+li.getAttribute('data-annot')); });
    all('[data-doc]', app).forEach(function (b) { b.addEventListener('click', function () { load(b.getAttribute('data-doc')); }); });
    all('[data-zoom]', app).forEach(function (b) {
      b.addEventListener('click', function () { var k = b.getAttribute('data-zoom'); if (k === 'fit') toFit(true); else zoomAt(s * (k === 'in' ? 1.4 : 1 / 1.4), viewer.clientWidth / 2, viewer.clientHeight / 2, true); });
    });
    viewer.addEventListener('wheel', function (e) { if (!e.ctrlKey && s <= fit && e.deltaY > 0) return; e.preventDefault(); var r = viewer.getBoundingClientRect(); zoomAt(s * Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top, false); }, { passive: false });
    var pts = {}, pan = null, pinch = null;
    viewer.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) return;
      viewer.setPointerCapture(e.pointerId); pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pts);
      if (ids.length === 1) { pan = { x: e.clientX - x, y: e.clientY - y }; viewer.classList.add('is-panning'); }
      if (ids.length === 2) { var a = pts[ids[0]], c = pts[ids[1]]; pinch = { d: Math.hypot(a.x - c.x, a.y - c.y), s: s }; pan = null; }
    });
    viewer.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return; pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pts);
      if (pinch && ids.length === 2) { var a = pts[ids[0]], c = pts[ids[1]], r = viewer.getBoundingClientRect(); zoomAt(pinch.s * Math.hypot(a.x - c.x, a.y - c.y) / pinch.d, (a.x + c.x) / 2 - r.left, (a.y + c.y) / 2 - r.top, false); }
      else if (pan) { x = e.clientX - pan.x; y = e.clientY - pan.y; clamp(); apply(false); }
    });
    function up(e) { delete pts[e.pointerId]; if (Object.keys(pts).length < 2) pinch = null; if (!Object.keys(pts).length) { pan = null; viewer.classList.remove('is-panning'); } }
    viewer.addEventListener('pointerup', up); viewer.addEventListener('pointercancel', up);
    viewer.addEventListener('keydown', function (e) {
      var cx = viewer.clientWidth / 2, cy = viewer.clientHeight / 2, step = 60;
      if (e.key === '+' || e.key === '=') zoomAt(s * 1.3, cx, cy, true);
      else if (e.key === '-') zoomAt(s / 1.3, cx, cy, true);
      else if (e.key === '0') toFit(true);
      else if (e.key === 'ArrowLeft') { x += step; clamp(); apply(true); }
      else if (e.key === 'ArrowRight') { x -= step; clamp(); apply(true); }
      else if (e.key === 'ArrowUp') { y += step; clamp(); apply(true); }
      else if (e.key === 'ArrowDown') { y -= step; clamp(); apply(true); }
      else return;
      e.preventDefault();
    });
    window.addEventListener('resize', function () { toFit(false); });
    load(DOCS[0].id);
  });
})();

/* Подпись закреплённого оглавления: в главе — «Разделы главы» (общий скрипт пишет «лекции»). */
(function () {
  var cur = document.querySelector('[data-toc-current]');
  if (!cur) return;
  function fix() { if (cur.textContent === 'Разделы лекции') cur.textContent = 'Разделы главы'; }
  document.addEventListener('scroll', fix, { passive: true });
  fix();
})();
