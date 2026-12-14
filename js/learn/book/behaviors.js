/**
 * Поведение компонентов книжной среды в браузере (перенесено из учебника
 * «Гражданское право»). Страница полностью читается без JavaScript; скрипт
 * только добавляет интерактивность.
 *
 * Хранение — единое: LRN.docStore(курс, документ) → прогресс курса
 * (learn:v1:course:<курс>, блоки <документ>/<ключ>). Тема и видеоплатформа —
 * в общих настройках (learn:v1:settings).
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var LRN = window.LRN;
  var docId = document.body.getAttribute('data-doc') || 'x';
  var courseId = document.body.getAttribute('data-course') || 'x';
  var state = LRN.docStore(courseId, docId);
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function get(k) { return state.get(k); }
  function set(k, v) { return state.set(k, v); }
  function all(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function key(id) { return id; }
  function setting(name, value) {
    var s = LRN.store.load('settings') || {};
    if (value === undefined) return s[name];
    s[name] = value; LRN.store.save('settings', s);
  }

  /* ---------- Видео и платформы ---------- */
  all('[data-video]').forEach(function (box) {
    var block = box.parentNode;
    var link = box.querySelector('[data-play]');
    var buttons = all('[data-video-source]', block);
    var PKEY = 'videoProvider';
    function play() {
      var f = document.createElement('iframe');
      f.src = box.getAttribute('data-embed');
      f.title = 'Видеолекция: ' + box.getAttribute('data-title');
      f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share';
      f.allowFullscreen = true;
      f.className = 'video__frame';
      var cur = box.querySelector('iframe');
      box.replaceChild(f, cur || link);
      box.classList.add('is-playing');
      f.focus();
    }
    function select(btn, remember) {
      buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
      box.setAttribute('data-embed', btn.getAttribute('data-embed'));
      link.href = btn.getAttribute('data-watch');
      link.setAttribute('aria-label', btn.getAttribute('data-label'));
      if (remember) setting(PKEY, btn.getAttribute('data-video-source'));
      if (box.classList.contains('is-playing')) play();
    }
    buttons.forEach(function (b) {
      b.addEventListener('click', function () { if (b.getAttribute('aria-pressed') !== 'true') select(b, true); });
      if (b.getAttribute('data-video-source') === setting(PKEY)) select(b, false);
    });
    link.addEventListener('click', function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault(); play();
    });
  });

  /* ---------- Ответ → разбор (лаборатория, гипотеза, вопрос к источнику, мысленный эксперимент) ---------- */
  all('[data-lab]').forEach(function (lab) {
    var k = key(lab.getAttribute('data-lab'));
    var fields = all('[data-answer]', lab).filter(function (f) { return f.closest('[data-lab]') === lab; });
    var choice = all('[data-answer-choice]', lab);
    var reveal = lab.querySelector('[data-reveal]');
    var paper = lab.querySelector('[data-reveal-paper]');
    var analysis = lab.querySelector('[data-analysis]');
    var hide = analysis && analysis.querySelector('[data-hide]');
    var status = lab.querySelector('[data-status]');
    var state = {};
    try { state = JSON.parse(get(k)) || {}; } catch (e) { state = {}; }
    (state.answers || []).forEach(function (v, i) { if (fields[i]) fields[i].value = v; });
    choice.forEach(function (c) { c.checked = c.value === state.choice; });

    function has() {
      return fields.some(function (f) { return f.value.trim() !== ''; }) || choice.some(function (c) { return c.checked; });
    }
    function save(extra) {
      state.answers = fields.map(function (f) { return f.value; });
      var c = choice.filter(function (x) { return x.checked; })[0];
      if (c) state.choice = c.value;
      state.updatedAt = new Date().toISOString();
      if (extra) Object.keys(extra).forEach(function (x) { state[x] = extra[x]; });
      return set(k, JSON.stringify(state));
    }
    function render(open) {
      lab.classList.toggle('is-open', open);
      if (analysis) analysis.hidden = !open;
      if (reveal) { reveal.disabled = !has(); reveal.hidden = open; }
      if (paper) paper.hidden = open || has();
    }
    function open(by) {
      save({ revealed: true, revealedBy: by });
      render(true);
      analysis.focus({ preventScroll: true });
      analysis.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }
    var t;
    lab.addEventListener('input', function (e) {
      if (!e.target.matches('[data-answer], [data-answer-choice]')) return;
      if (reveal) reveal.disabled = !has();
      if (paper && !lab.classList.contains('is-open')) paper.hidden = has();
      clearTimeout(t);
      t = setTimeout(function () {
        var ok = save();
        if (status) status.textContent = ok ? 'Черновик сохранён в этом браузере' : 'Сохранить в этом браузере не удалось — скопируйте ответ, если он нужен';
      }, 400);
    });
    lab.addEventListener('change', function (e) { if (e.target.matches('[data-answer-choice]')) { save(); if (reveal) reveal.disabled = !has(); } });
    if (reveal) reveal.addEventListener('click', function () { if (has()) open('answer'); });
    if (paper) paper.addEventListener('click', function () { open('notebook'); });
    if (hide) hide.addEventListener('click', function () { save({ revealed: false }); render(false); (fields[0] || reveal).focus(); });
    if (state.answers && state.answers.some(Boolean) && status) status.textContent = 'Черновик восстановлен из этого браузера';
    render(state.revealed === true);
  });

  /* ---------- Первоисточник: перевод / оригинал (на узком экране) ---------- */
  all('.source').forEach(function (src) {
    var pair = src.querySelector('[data-source-pair]');
    all('[data-src]', src).forEach(function (b) {
      b.addEventListener('click', function () {
        all('[data-src]', src).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        pair.setAttribute('data-show', b.getAttribute('data-src'));
      });
    });
    pair.setAttribute('data-show', 'tr');
  });

  /* ---------- Карта понятий ---------- */
  all('[data-map]').forEach(function (map) {
    var data = JSON.parse(map.getAttribute('data-map'));
    var stage = map.querySelector('[data-map-stage]');
    var list = map.querySelector('[data-map-list]');
    var entry = map.querySelector('[data-map-entry]');
    var modeBtn = map.querySelector('[data-map-mode]');
    var ns = 'http://www.w3.org/2000/svg';
    var byId = {};
    data.nodes.forEach(function (n) { byId[n.id] = n; });
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 100 56');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    stage.appendChild(svg);
    var lines = data.edges.map(function (e) {
      var l = document.createElementNS(ns, 'line');
      l.setAttribute('x1', byId[e.from].x); l.setAttribute('y1', byId[e.from].y);
      l.setAttribute('x2', byId[e.to].x); l.setAttribute('y2', byId[e.to].y);
      if (e.kind === 'contrast') l.setAttribute('class', 'contrast');
      svg.appendChild(l);
      return { el: l, e: e };
    });
    var buttons = {};
    data.nodes.forEach(function (n) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'node node--' + n.kind;
      b.style.left = n.x + '%';
      b.style.top = (n.y / 56 * 100) + '%';
      b.textContent = n.label;
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { select(n.id); });
      stage.appendChild(b);
      buttons[n.id] = b;
    });
    function select(id) {
      var linked = {}; linked[id] = true;
      var rel = [];
      lines.forEach(function (l) {
        var on = l.e.from === id || l.e.to === id;
        l.el.classList.toggle('on', on);
        if (on) {
          var other = l.e.from === id ? l.e.to : l.e.from;
          linked[other] = true;
          rel.push('<li><b>' + byId[other].label + '</b> — ' + (l.e.label || '') + '</li>');
        }
      });
      Object.keys(buttons).forEach(function (k) {
        buttons[k].setAttribute('aria-pressed', String(k === id));
        buttons[k].classList.toggle('is-far', !linked[k]);
      });
      var n = byId[id];
      entry.innerHTML = (n.img ? '<img src="' + n.img + '" alt="">' : '') + '<div><h3>' + n.label + '</h3>' + n.html +
        (rel.length ? '<p class="label">Связи</p><ul>' + rel.join('') + '</ul>' : '') + '</div>';
    }
    function mode(asList) {
      var narrow = window.matchMedia('(max-width: 760px)').matches;
      var showList = asList || narrow;
      stage.hidden = showList;
      list.hidden = !showList;
      entry.hidden = showList;
      modeBtn.hidden = narrow;
      modeBtn.setAttribute('aria-pressed', String(!!asList));
      modeBtn.textContent = asList ? 'Показать схемой' : 'Показать списком';
    }
    var asList = false;
    modeBtn.addEventListener('click', function () { asList = !asList; mode(asList); });
    window.addEventListener('resize', function () { mode(asList); });
    select(data.start || data.nodes[0].id);
    mode(false);
  });

  /* ---------- Самопроверка ---------- */
  all('[data-selfcheck]').forEach(function (box) {
    var k = key(box.getAttribute('data-selfcheck'));
    var sum = box.parentNode.querySelector('[data-selfcheck-sum]');
    var items = all('li', box);
    var state = {};
    try { state = JSON.parse(get(k)) || {}; } catch (e) { state = {}; }
    items.forEach(function (li, i) {
      all('input', li).forEach(function (r) { r.checked = String(state[i]) === r.value; });
    });
    function update() {
      var done = 0, weak = 0;
      items.forEach(function (li, i) {
        var r = li.querySelector('input:checked');
        var back = li.querySelector('[data-back]');
        if (r) { state[i] = Number(r.value); done++; if (state[i] < 2) weak++; }
        if (back) back.hidden = !(r && Number(r.value) < 2);
        li.setAttribute('data-level', r ? r.value : '');
      });
      set(k, JSON.stringify(state));
      sum.textContent = done === 0 ? '' : 'Оценено: ' + done + ' из ' + items.length + (weak ? '. Ссылки «Вернуться» ведут к разделам, которые стоит перечитать.' : done === items.length ? '. Все результаты достигнуты.' : '');
    }
    box.addEventListener('change', update);
    update();
  });


  /* ---------- Закреплённое оглавление ---------- */
  var toc = document.querySelector('[data-toc-nav]');
  if (toc) {
    var current = toc.querySelector('[data-toc-current]');
    var links = all('a[href^="#"]', toc);
    var targets = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
    var bar = document.querySelector('[data-toc-bar]');
    var cover = document.querySelector('.cover');
    function onScroll() {
      var mid = window.innerHeight * 0.3, cur = -1;
      targets.forEach(function (t, i) { if (t && t.getBoundingClientRect().top <= mid) cur = i; });
      links.forEach(function (a, i) { if (i === cur) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
      if (current) {
        var label = 'Разделы лекции';
        if (cur >= 0) { var c = links[cur].cloneNode(true); var n = c.querySelector('span'); if (n) n.remove(); label = c.textContent.trim(); }
        current.textContent = label;
      }
      if (bar && cover) bar.classList.toggle('is-shown', cover.getBoundingClientRect().bottom < 0);
      var h = document.documentElement, max = h.scrollHeight - h.clientHeight;
      if (bar) bar.style.setProperty('--p', max > 0 ? (h.scrollTop / max * 100).toFixed(1) + '%' : '0%');
    }
    links.forEach(function (a) { a.addEventListener('click', function () { toc.removeAttribute('open'); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && toc.hasAttribute('open')) { toc.removeAttribute('open'); toc.querySelector('summary').focus(); } });
    document.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- Модель ---------- */
  all('[data-model]').forEach(function (m) {
    if (!LRN.book) return;
    var d = JSON.parse(m.getAttribute('data-model'));
    var plot = m.querySelector('[data-model-plot]');
    var table = m.querySelector('[data-model-table]');
    function draw() {
      var v = {};
      all('[data-param]', m).forEach(function (r) { v[r.getAttribute('data-param')] = Number(r.value); m.querySelector('[data-out="' + r.getAttribute('data-param') + '"]').textContent = r.value; });
      plot.innerHTML = LRN.book.modelSVG(d, v);
      table.innerHTML = LRN.book.modelTable(d, v);
    }
    m.addEventListener('input', function (e) { if (e.target.hasAttribute('data-param')) draw(); });
  });

  /* ---------- Режим согласования формулировок ---------- */
  // Пометки согласования есть только в сборке для редакции (build-school --review): в публичной сборке их нет в разметке.
  function setReview(on) { root.classList.toggle('review-on', on); setting('review', on); all('[data-review-toggle]').forEach(function (b) { b.setAttribute('aria-pressed', String(on)); }); }
  all('[data-review-toggle]').forEach(function (b) { b.addEventListener('click', function () { setReview(!root.classList.contains('review-on')); }); });
  if (document.querySelector('.review')) setReview(setting('review') === true || /[?&]review/.test(location.search));


  /* ---------- Макет наполнения (главная, направление, курс) ---------- */
  all('[data-scale-toggle]').forEach(function (b) {
    b.addEventListener('click', function () {
      var on = !root.classList.contains('scale-on');
      root.classList.toggle('scale-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  });

  /* ---------- Появление при прокрутке ---------- */
  var reveals = all('[data-rise]');
  if (!('IntersectionObserver' in window) || reduce) reveals.forEach(function (n) { n.classList.add('is-in'); });
  else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -10% 0px' });
    reveals.forEach(function (n) { io.observe(n); });
  }

  root.classList.remove('no-js');
  root.classList.add('js');
})();
