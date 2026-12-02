/**
 * Школа: поведение страницы лекции в браузере.
 *
 *  - Видео: до нажатия показывается превью (страница не загружает плеер
 *    YouTube заранее); по нажатию — встроенный плеер youtube-nocookie.com.
 *    Без JavaScript превью остаётся ссылкой на ролик.
 *  - Лаборатория: ответ сохраняется в localStorage этого браузера
 *    (ключи sch:v1:lab:<ID задания>); авторский разбор открывается после
 *    ответа или по кнопке «Ответ записан в тетради». Без JavaScript разбор
 *    просто показан под заданием.
 *
 * Модуль самостоятельный: не использует EGE, OLY и их ключи localStorage.
 */
(function () {
  'use strict';

  var PREFIX = 'sch:v1:';
  var SAVE_DELAY = 400;

  function storage() {
    try {
      var s = window.localStorage;
      var probe = PREFIX + 'probe';
      s.setItem(probe, '1');
      s.removeItem(probe);
      return s;
    } catch (e) {
      return null;
    }
  }

  function readState(store, key) {
    if (!store) return null;
    try {
      var value = JSON.parse(store.getItem(key));
      return value && typeof value === 'object' ? value : null;
    } catch (e) {
      return null;
    }
  }

  function writeState(store, key, state) {
    if (!store) return false;
    try {
      store.setItem(key, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------- Видео ---------- */

  function initVideo(box) {
    var link = box.querySelector('[data-video-play]');
    if (!link) return;
    link.addEventListener('click', function (event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.button === 1) return;
      event.preventDefault();
      var iframe = document.createElement('iframe');
      iframe.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(box.getAttribute('data-youtube')) +
        '?autoplay=1&rel=0&modestbranding=1';
      iframe.title = 'Видеолекция: ' + box.getAttribute('data-title');
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      iframe.className = 'video__frame';
      box.replaceChild(iframe, link);
      box.classList.add('is-playing');
      iframe.focus();
    });
  }

  /* ---------- Лаборатория ---------- */

  function initLab(lab, store) {
    var id = lab.getAttribute('data-lab');
    var key = PREFIX + 'lab:' + id;
    var answer = lab.querySelector('[data-lab-answer]');
    var status = lab.querySelector('[data-lab-status]');
    var reveal = lab.querySelector('[data-lab-reveal]');
    var revealPaper = lab.querySelector('[data-lab-reveal-paper]');
    var hide = lab.querySelector('[data-lab-hide]');
    var analysis = lab.querySelector('[data-lab-analysis]');
    var timer = null;

    var state = readState(store, key) || {};
    if (typeof state.answer === 'string') answer.value = state.answer;

    function hasAnswer() {
      return answer.value.trim() !== '';
    }

    function save(extra) {
      state.answer = answer.value;
      state.updatedAt = new Date().toISOString();
      if (extra) Object.keys(extra).forEach(function (k) { state[k] = extra[k]; });
      return writeState(store, key, state);
    }

    function setStatus(text) {
      status.textContent = text;
    }

    function render(open) {
      lab.classList.toggle('is-revealed', open);
      analysis.hidden = !open;
      reveal.disabled = !hasAnswer();
      reveal.hidden = open;
      revealPaper.hidden = open || hasAnswer();
    }

    function open(source) {
      save({ revealed: true, revealedBy: source });
      render(true);
      analysis.focus({ preventScroll: true });
      analysis.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }

    answer.addEventListener('input', function () {
      reveal.disabled = !hasAnswer();
      if (!lab.classList.contains('is-revealed')) revealPaper.hidden = hasAnswer();
      clearTimeout(timer);
      timer = setTimeout(function () {
        setStatus(save() ? 'Черновик сохранён в этом браузере.' : 'Сохранить ответ в этом браузере не удалось — скопируйте его, если он нужен.');
      }, SAVE_DELAY);
    });

    reveal.addEventListener('click', function () { if (hasAnswer()) open('answer'); });
    revealPaper.addEventListener('click', function () { open('notebook'); });
    hide.addEventListener('click', function () {
      save({ revealed: false });
      render(false);
      answer.focus();
    });

    if (!store) setStatus('Браузер не разрешает сохранять ответ: он останется только до закрытия страницы.');
    else if (state.answer) setStatus('Черновик восстановлен из этого браузера.');
    render(state.revealed === true);
  }

  function init() {
    var store = storage();
    Array.prototype.forEach.call(document.querySelectorAll('[data-video]'), initVideo);
    Array.prototype.forEach.call(document.querySelectorAll('[data-lab]'), function (lab) { initLab(lab, store); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
