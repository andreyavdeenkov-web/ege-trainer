/**
 * Школа: поведение страницы лекции в браузере.
 *
 *  - Видео: до нажатия показывается превью (плеер заранее не загружается);
 *    по нажатию — встроенный плеер выбранной платформы (YouTube через
 *    youtube-nocookie.com, VK Видео, RuTube). Выбор платформы запоминается
 *    (sch:v1:video-provider). Без JavaScript превью — ссылка на ролик.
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

  var PROVIDER_KEY = PREFIX + 'video-provider';

  function makeFrame(src, title) {
    var iframe = document.createElement('iframe');
    iframe.src = src;
    iframe.title = title;
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; screen-wake-lock; web-share';
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.className = 'video__frame';
    return iframe;
  }

  function initVideo(box, store) {
    var block = box.parentNode;
    var link = box.querySelector('[data-video-play]');
    var buttons = block.querySelectorAll('[data-video-source]');
    var title = 'Видеолекция: ' + box.getAttribute('data-title');

    function play() {
      var current = box.querySelector('iframe');
      var frame = makeFrame(box.getAttribute('data-embed'), title);
      if (current) box.replaceChild(frame, current);
      else box.replaceChild(frame, link);
      box.classList.add('is-playing');
      frame.focus();
    }

    function select(button, remember) {
      Array.prototype.forEach.call(buttons, function (b) { b.setAttribute('aria-pressed', String(b === button)); });
      box.setAttribute('data-provider', button.getAttribute('data-video-source'));
      box.setAttribute('data-embed', button.getAttribute('data-embed'));
      link.href = button.getAttribute('data-watch');
      link.setAttribute('aria-label', button.getAttribute('data-label'));
      if (remember && store) {
        try { store.setItem(PROVIDER_KEY, button.getAttribute('data-video-source')); } catch (e) { /* не сохранили — не страшно */ }
      }
      if (box.classList.contains('is-playing')) play();
    }

    Array.prototype.forEach.call(buttons, function (button) {
      button.addEventListener('click', function () {
        if (button.getAttribute('aria-pressed') !== 'true') select(button, true);
      });
    });

    var saved = null;
    try { saved = store && store.getItem(PROVIDER_KEY); } catch (e) { saved = null; }
    Array.prototype.forEach.call(buttons, function (b) {
      if (b.getAttribute('data-video-source') === saved) select(b, false);
    });

    link.addEventListener('click', function (event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.button === 1) return;
      event.preventDefault();
      play();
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
    Array.prototype.forEach.call(document.querySelectorAll('[data-video]'), function (box) { initVideo(box, store); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-lab]'), function (lab) { initLab(lab, store); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
