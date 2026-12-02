/**
 * Общее поведение дизайн-прототипов лекции 1.1 (prototypes/school/).
 * Прототипы изолированы от рабочего модуля школы: свой скрипт, свои ключи
 * localStorage (sch-proto:…), рабочие страницы и тесты их не используют.
 *
 *   [data-theme-toggle]        переключатель светлой/тёмной темы
 *   [data-video] [data-play]   превью → плеер youtube-nocookie по нажатию
 *   [data-lab]                 ответ → авторский разбор (data-answer, data-reveal,
 *                              data-reveal-paper, data-analysis, data-hide)
 *   [data-reveal-on-scroll]    плавное появление при прокрутке (.is-in)
 *   [data-progress]            полоса прогресса чтения (ширина в %)
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var variant = root.getAttribute('data-proto') || 'x';

  function store() {
    try { return window.localStorage; } catch (e) { return null; }
  }
  function get(key) { try { return store() && store().getItem(key); } catch (e) { return null; } }
  function set(key, value) { try { if (store()) store().setItem(key, value); } catch (e) { /* без сохранения */ } }

  /* Тема */
  var THEME_KEY = 'sch-proto:theme';
  var saved = get(THEME_KEY);
  if (saved === 'light' || saved === 'dark') root.setAttribute('data-theme', saved);

  function currentTheme() {
    var t = root.getAttribute('data-theme');
    if (t) return t;
    return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function initTheme(btn) {
    function label() {
      var dark = currentTheme() === 'dark';
      btn.setAttribute('aria-pressed', String(dark));
      btn.setAttribute('aria-label', dark ? 'Включить светлую тему' : 'Включить тёмную тему');
    }
    btn.addEventListener('click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      set(THEME_KEY, next);
      label();
    });
    label();
  }

  /* Видео */
  function initVideo(box) {
    var play = box.querySelector('[data-play]');
    if (!play) return;
    play.addEventListener('click', function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + box.getAttribute('data-video') + '?autoplay=1&rel=0';
      f.title = 'Видеолекция: ' + (box.getAttribute('data-title') || '');
      f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      f.allowFullscreen = true;
      f.className = 'video-frame';
      box.replaceChild(f, play);
      box.classList.add('is-playing');
      f.focus();
    });
  }

  /* Лаборатория */
  function initLab(lab) {
    var key = 'sch-proto:' + variant + ':lab:' + lab.getAttribute('data-lab');
    var fields = Array.prototype.slice.call(lab.querySelectorAll('[data-answer]'));
    var reveal = lab.querySelector('[data-reveal]');
    var paper = lab.querySelector('[data-reveal-paper]');
    var analysis = lab.querySelector('[data-analysis]');
    var hide = lab.querySelector('[data-hide]');
    var status = lab.querySelector('[data-status]');
    var state = {};
    try { state = JSON.parse(get(key)) || {}; } catch (e) { state = {}; }
    (state.answers || []).forEach(function (v, i) { if (fields[i] && typeof v === 'string') fields[i].value = v; });

    function has() { return fields.some(function (f) { return f.value.trim() !== ''; }); }
    function save() { state.answers = fields.map(function (f) { return f.value; }); set(key, JSON.stringify(state)); }
    function render(open) {
      lab.classList.toggle('is-open', open);
      if (analysis) analysis.hidden = !open;
      if (reveal) { reveal.disabled = !has(); reveal.hidden = open; }
      if (paper) paper.hidden = open || has();
      if (hide) hide.hidden = !open;
    }
    function open() {
      state.revealed = true; save(); render(true);
      if (analysis) {
        analysis.focus({ preventScroll: true });
        analysis.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      }
      lab.dispatchEvent(new CustomEvent('lab:open', { bubbles: true }));
    }
    var t;
    lab.addEventListener('input', function (e) {
      if (!e.target.hasAttribute('data-answer')) return;
      if (reveal) reveal.disabled = !has();
      if (paper && !lab.classList.contains('is-open')) paper.hidden = has();
      clearTimeout(t);
      t = setTimeout(function () { save(); if (status) status.textContent = 'Черновик сохранён в этом браузере'; }, 400);
    });
    if (reveal) reveal.addEventListener('click', function () { if (has()) open(); });
    if (paper) paper.addEventListener('click', open);
    if (hide) hide.addEventListener('click', function () { state.revealed = false; save(); render(false); if (fields[0]) fields[0].focus(); });
    render(state.revealed === true);
  }

  /* Появление при прокрутке */
  function initReveal(nodes) {
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      nodes.forEach(function (n) { n.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
    nodes.forEach(function (n) { io.observe(n); });
  }

  /* Прогресс чтения */
  function initProgress(bar) {
    function update() {
      var h = document.documentElement;
      var max = h.scrollHeight - h.clientHeight;
      bar.style.setProperty('--p', max > 0 ? (h.scrollTop / max * 100).toFixed(2) + '%' : '0%');
    }
    document.addEventListener('scroll', update, { passive: true });
    update();
  }

  function all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  function init() {
    root.classList.remove('no-js');
    root.classList.add('js');
    all('[data-theme-toggle]').forEach(initTheme);
    all('[data-video]').forEach(initVideo);
    all('[data-lab]').forEach(initLab);
    initReveal(all('[data-reveal-on-scroll]'));
    all('[data-progress]').forEach(initProgress);
    document.dispatchEvent(new CustomEvent('proto:ready'));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
