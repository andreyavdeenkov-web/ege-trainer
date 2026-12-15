/*
 * ПРОТОТИП: единая шапка, подвал и тема оформления для всех направлений.
 *
 * Тема хранится в той же записи, что уже использует учебник: localStorage 'learn:v1:settings',
 * поле theme ('auto' | 'light' | 'dark'). Поэтому выбор, сделанный в «Настройках чтения»
 * учебника, сразу действует в тренажёре ЕГЭ и олимпиадах, и наоборот, без переноса данных.
 * Остальные поля записи (шрифт, размер, режим чтения) не трогаются.
 *
 * Разметка шапки задаётся на странице (<header data-aa-header data-section="ege">), а не
 * строится скриптом: без JavaScript навигация остаётся рабочей.
 */
(function () {
  'use strict';
  var KEY = 'learn:v1:settings';
  var ORDER = ['auto', 'light', 'dark'];
  var LABELS = { auto: 'Тема: как в системе', light: 'Тема: светлая', dark: 'Тема: тёмная' };

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function getTheme() {
    var t = read().theme;
    return ORDER.indexOf(t) >= 0 ? t : 'auto';
  }
  function apply(theme) {
    var html = document.documentElement;
    if (theme === 'auto') delete html.dataset.theme; else html.dataset.theme = theme;
  }
  function save(theme) {
    var s = read();
    s.theme = theme;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* хранилище недоступно: тема действует до перезагрузки */ }
  }
  function syncButtons(theme) {
    document.querySelectorAll('.aa-theme').forEach(function (btn) {
      btn.dataset.mode = theme;
      btn.setAttribute('aria-label', LABELS[theme] + '. Переключить');
      btn.title = LABELS[theme];
    });
  }

  // Тема из адреса (?theme=dark) — только для снимков прототипа.
  var forced = null;
  try { forced = new URLSearchParams(location.search).get('theme'); } catch (e) { /* старый браузер */ }
  var theme = ORDER.indexOf(forced) >= 0 ? forced : getTheme();
  apply(theme);

  document.addEventListener('DOMContentLoaded', function () {
    syncButtons(theme);
    document.addEventListener('click', function (e) {
      var btn = e.target.closest('.aa-theme');
      if (!btn) return;
      theme = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];
      apply(theme); save(theme); syncButtons(theme);
    });
  });
  // Другая вкладка сменила тему — применяем сразу.
  window.addEventListener('storage', function (e) {
    if (e.key !== KEY) return;
    theme = getTheme(); apply(theme); syncButtons(theme);
  });
})();
