/*
 * Варианты эксперимента и функция их применения к документу страницы платформы.
 * Общий модуль для демо-страницы (браузер) и скрипта скриншотов (Node + Playwright).
 * Ничего не меняет в рабочих файлах: стили и подмена картинок применяются только
 * к открытому документу и только в этом просмотре.
 */
(function (root) {
  var BASE = '/experiments/bg-color/';

  var VARIANTS = [
    { id: 'orig', group: 'Контроль', label: 'Оригинал', note: 'молочный #F5F1E6', swatch: ['#F5F1E6', '#FFFDF8'] },
    { id: 'a', group: 'Этап 1 · только фон', label: 'A', note: '#EDEDED', bg: '#EDEDED', swatch: ['#EDEDED', '#FFFDF8'], retired: true },
    { id: 'b', group: 'Этап 1 · только фон', label: 'B', note: '#F5F5F5', bg: '#F5F5F5', swatch: ['#F5F5F5', '#FFFDF8'] },
    { id: 'c', group: 'Этап 1 · только фон', label: 'C', note: '#F4F3F8', bg: '#F4F3F8', swatch: ['#F4F3F8', '#FFFDF8'] },
    { id: 'neutral', group: 'Этап 2 · цветовая система', label: 'B · Neutral Editorial', note: 'фон #F5F5F5', css: 'systems/neutral-editorial.css', svg: 'systems/svg-b/', swatch: ['#F5F5F5', '#FFFFFF', '#EAE5FA'] },
    { id: 'lavender', group: 'Этап 2 · цветовая система', label: 'C · Lavender Editorial', note: 'фон #F4F3F8', css: 'systems/lavender-editorial.css', svg: 'systems/svg-c/', swatch: ['#F4F3F8', '#FFFFFF', '#EAE5FA'] },
    // Альтернативы (не заменяют исходные системы): светлее только второстепенная подложка --surface-2
    { id: 'neutral-alt', group: 'Альтернативы · на согласование', label: 'B′', note: 'подложка #FAFAFA', css: ['systems/neutral-editorial.css', 'systems/neutral-editorial-alt.css'], svg: 'systems/svg-b/', swatch: ['#F5F5F5', '#FAFAFA', '#FFFFFF'] },
    { id: 'lavender-alt', group: 'Альтернативы · на согласование', label: 'C′', note: 'подложка #F9F8FC', css: ['systems/lavender-editorial.css', 'systems/lavender-editorial-alt.css'], svg: 'systems/svg-c/', swatch: ['#F4F3F8', '#F9F8FC', '#FFFFFF'] }
  ];

  var PAGES = [
    { id: 'topic', label: 'Тема: Введение в экономику', url: '/economics/introduction/index.html' },
    { id: 'book', label: 'Учебник § 0: Почему нам приходится выбирать?', url: '/economics/introduction/book/why-choose/index.html' },
    { id: 'book2', label: 'Учебник § 1: Экономика как хозяйство и наука', url: '/economics/introduction/book/economy/index.html' },
    { id: 'lab', label: 'Лаборатория: Цена выбора', url: '/economics/introduction/labs/choice/index.html' },
    { id: 'video', label: 'Видеолекция', url: '/economics/introduction/video/index.html' },
    { id: 'trainer', label: 'Тренажёр ЕГЭ: Практикум № 1', url: '/index.html?practicum=ECO-INT-P01' }
  ];

  var SVG_RE = /\/assets\/media\/econ-intro\/([a-z0-9-]+\.svg)(\?.*)?$/i;

  function byId(id) { for (var i = 0; i < VARIANTS.length; i++) if (VARIANTS[i].id === id) return VARIANTS[i]; return VARIANTS[0]; }

  /**
   * Применить вариант к документу.
   * opts.origin — origin сервера (для абсолютных ссылок на файлы эксперимента);
   * opts.illustrations — 'system' (подложки иллюстраций в тон системе) | 'original'.
   */
  function apply(doc, id, opts) {
    opts = opts || {};
    var v = byId(id), origin = opts.origin || '';
    var html = doc.documentElement, head = doc.head || html;
    // Светлая тема только в этом просмотре (настройки читателя не перезаписываются).
    html.setAttribute('data-theme', 'light');
    html.setAttribute('data-bg-experiment', v.id);

    var st = doc.getElementById('bg-experiment-style');
    if (!st) { st = doc.createElement('style'); st.id = 'bg-experiment-style'; head.appendChild(st); }
    var css = v.bg ? 'html body { background-color: ' + v.bg + ' !important; }' : '';
    if (st.textContent !== css) st.textContent = css; // без лишних мутаций DOM (демо следит за ними)

    var files = v.css ? [].concat(v.css) : [];
    for (var k = 0; k < 4; k++) {
      var link = doc.getElementById('bg-experiment-system-' + k);
      if (k < files.length) {
        var href = origin + BASE + files[k];
        if (!link) { link = doc.createElement('link'); link.id = 'bg-experiment-system-' + k; link.rel = 'stylesheet'; head.appendChild(link); }
        if (link.getAttribute('href') !== href) link.setAttribute('href', href);
      } else if (link) { link.parentNode.removeChild(link); }
    }

    var useSvg = v.svg && opts.illustrations !== 'original';
    var imgs = doc.querySelectorAll('img');
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      var orig = img.getAttribute('data-bg-orig-src');
      if (!orig) {
        var m = SVG_RE.exec(img.src || '');
        if (!m) continue;
        orig = img.getAttribute('src');
        img.setAttribute('data-bg-orig-src', orig);
        img.setAttribute('data-bg-svg', m[1]);
      }
      var want = useSvg ? origin + BASE + v.svg + img.getAttribute('data-bg-svg') : orig;
      if (img.getAttribute('src') !== want) img.setAttribute('src', want);
    }
    return v;
  }

  var api = { VARIANTS: VARIANTS, PAGES: PAGES, apply: apply, byId: byId };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BG_EXPERIMENT = api;
})(this);
