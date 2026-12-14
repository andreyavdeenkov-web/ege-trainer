/**
 * Intellectual Lab Design System — слой Creative Editorial Details (прототип).
 *
 * Собственная декоративная графика школы: пиктограммы учебных ситуаций,
 * наклонные стикеры, резиновые штампы, рукописные пометки и стрелки, маркер,
 * гравюрные виньетки, эмблемы дисциплин. Всё — SVG и CSS, без шрифтов иконок.
 *
 * Слой не меняет содержание: реестр блоков вызывает необязательный хук
 * ctx.deco(...), и без него страница выглядит как прежде.
 * Цвет наследуется (currentColor), поэтому элементы работают в обеих темах.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ILDX = api; if (root.LRN) root.LRN.details = api; }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  function esc(v) { return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var uid = 0;

  /* ---------- Общие определения: штриховка, «оттиск», «перо» ---------- */
  var DEFS = '<svg class="ildx-defs" width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute">' +
    '<defs>' +
    '<pattern id="ildx-hatch" width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><line x1="0" y1="0" x2="0" y2="3.2" stroke="currentColor" stroke-width=".9"/></pattern>' +
    '<pattern id="ildx-hatch-fine" width="2.2" height="2.2" patternUnits="userSpaceOnUse" patternTransform="rotate(-42)"><line x1="0" y1="0" x2="0" y2="2.2" stroke="currentColor" stroke-width=".55"/></pattern>' +
    '<pattern id="ildx-cross" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v3.4M0 0h3.4" stroke="currentColor" stroke-width=".55"/></pattern>' +
    '<filter id="ildx-ink" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.2"/>' +
    '<feComponentTransfer><feFuncA type="discrete" tableValues="0 .85 1 1"/></feComponentTransfer></filter>' +
    '<filter id="ildx-pen"><feTurbulence type="turbulence" baseFrequency=".035" numOctaves="2" seed="3" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="1.6"/></filter>' +
    '</defs></svg>';

  function svg(viewBox, body, cls, label) {
    return '<svg class="ildx ' + (cls || '') + '" viewBox="' + viewBox + '" ' +
      (label ? 'role="img" aria-label="' + esc(label) + '"' : 'aria-hidden="true" focusable="false"') + '>' + body + '</svg>';
  }

  /* ================= Пиктограммы учебных ситуаций (64 × 64) ================= */
  var S = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  var GLYPHS = {
    /* Кадр кинопленки с паузой */
    pause: '<rect x="8" y="14" width="48" height="36" rx="3" ' + S + '/>' +
      '<path d="M8 21h48M8 43h48" ' + S + ' stroke-width="1.2"/>' +
      [12, 20, 28, 36, 44, 52].map(function (x) { return '<rect x="' + (x - 1.5) + '" y="16" width="3" height="3" fill="currentColor"/><rect x="' + (x - 1.5) + '" y="45" width="3" height="3" fill="currentColor"/>'; }).join('') +
      '<rect x="25" y="25" width="5" height="14" rx="1" fill="currentColor"/><rect x="34" y="25" width="5" height="14" rx="1" fill="currentColor"/>',
    /* Перо, выводящее вопросительный знак */
    hypothesis: '<path d="M52 6c-9 3-19 12-26 24l-4 9 8-5c12-7 20-17 22-28z" fill="url(#ildx-hatch-fine)" ' + S + '/>' +
      '<path d="M30 30 22 39" ' + S + '/><path d="M22 39l-3 6" ' + S + ' stroke-width="1.4"/>' +
      '<path d="M8 22c0-6 4-9 9-9 4.5 0 8 2.8 8 7 0 6-8 6-8 12v2" ' + S + ' stroke-width="2.4"/><circle cx="17" cy="41" r="1.8" fill="currentColor"/>' +
      '<path d="M8 54c8-3 16 2 24-1s14 1 22-1" ' + S + ' stroke-width="1.3"/>',
    /* Свиток и лупа */
    source: '<path d="M14 12h30a5 5 0 0 1 0 10H14a5 5 0 0 1 0-10z" ' + S + '/><path d="M14 22v28a5 5 0 0 0 5 5h27" ' + S + '/>' +
      '<path d="M44 22v12" ' + S + '/><path d="M20 28h16M20 33h12M20 38h8" ' + S + ' stroke-width="1.4"/>' +
      '<circle cx="42" cy="44" r="8" fill="url(#ildx-hatch-fine)" ' + S + '/><path d="M48 50l7 7" ' + S + ' stroke-width="3"/>',
    /* Весы: колба и параграф */
    lab: '<path d="M32 10v40M22 54h20M32 14l-18 4M32 14l18 4" ' + S + '/><circle cx="32" cy="10" r="2.4" fill="currentColor"/>' +
      '<path d="M14 18 7 33h14z" ' + S + ' stroke-width="1.4"/><path d="M50 18 43 33h14z" ' + S + ' stroke-width="1.4"/>' +
      '<path d="M7 33a7 4 0 0 0 14 0M43 33a7 4 0 0 0 14 0" ' + S + '/>' +
      '<path d="M12 24h4v3l3 5h-10l3-5z" fill="currentColor"/>' +
      '<text x="50" y="31" text-anchor="middle" font-family="Georgia,serif" font-size="11" font-weight="700" fill="currentColor">§</text>',
    /* Сад расходящихся тропок */
    thought: '<path d="M32 58V40c0-6-4-10-10-14S12 16 12 10M32 40c0-6 4-10 10-14s10-10 10-16" ' + S + '/>' +
      '<path d="M32 46c-4-1-8 0-12 3" ' + S + ' stroke-width="1.3" stroke-dasharray="2 3"/>' +
      '<circle cx="12" cy="8" r="3.4" ' + S + '/><circle cx="52" cy="8" r="3.4" fill="currentColor"/><circle cx="18" cy="50" r="2.6" ' + S + ' stroke-width="1.4"/>' +
      '<circle cx="32" cy="40" r="2.2" fill="currentColor"/>',
    /* Лабиринт */
    challenge: '<path d="M10 10h44v44H10z" ' + S + '/><path d="M10 20h34M20 30h34M10 40h24M44 40v14M30 20v10M20 48h14" ' + S + ' stroke-width="1.8"/>' +
      '<circle cx="15" cy="15" r="2" fill="currentColor"/><path d="M49 47l3 3-3 3" ' + S + ' stroke-width="1.6"/>',
    /* Манушка — указующая рука маргиналий */
    attention: '<path d="M6 24h9v18H6z" fill="url(#ildx-hatch)" ' + S + ' stroke-width="1.6"/>' +
      '<path d="M15 26c3-1 6-3 9-3h25a3.4 3.4 0 0 1 0 6.8H34' +
      'm0 0h4a3 3 0 0 1 0 6h-4m0 0h3a3 3 0 0 1 0 6h-3m0 0h2a2.6 2.6 0 0 1 0 5.2H24c-4 0-6-1-9-2" ' + S + ' stroke-width="1.7"/>' +
      '<path d="M24 23c0 4 2 6 6 7" ' + S + ' stroke-width="1.3"/>',
    /* N.B. в двойном кольце */
    conclusion: '<circle cx="32" cy="32" r="25" ' + S + '/><circle cx="32" cy="32" r="20.5" ' + S + ' stroke-width="1"/>' +
      '<text x="32" y="38.5" text-anchor="middle" font-family="Georgia,\'Times New Roman\',serif" font-style="italic" font-weight="700" font-size="17" fill="currentColor">N.B.</text>' +
      '<path d="M15 47c5 4 11 6 17 6s12-2 17-6" ' + S + ' stroke-width="1"/>',
    /* Карандаш над строками конспекта */
    notes: '<path d="M10 22h34M10 32h40M10 42h26M10 52h36" ' + S + ' stroke-width="1.2" stroke-dasharray="1 0"/>' +
      '<path d="M12 31c3-3 5 2 8-1s5 2 8-1 4 1 6 0" ' + S + ' stroke-width="1.6"/>' +
      '<path d="M40 50 56 18l4 2-16 32-5 3z" fill="url(#ildx-hatch-fine)" ' + S + ' stroke-width="1.7"/><path d="M54 22l4 2" ' + S + ' stroke-width="1.4"/>',
    /* Отметка учителя: галочка в круге от руки */
    check: '<path d="M33 7c-15-1-26 10-26 25 0 14 11 25 25 25 15 0 25-11 25-25 0-9-4-16-11-21" ' + S + ' stroke-width="2.2"/>' +
      '<path d="M19 33l9 9 20-25" ' + S + ' stroke-width="3.4"/>'
  };

  /* ================= Учебные ситуации ================= */
  var SITUATIONS = [
    { id: 'pause', label: 'Остановите видео', stamp: 'ОСТАНОВИТЕ ВИДЕО', ring: '· ПАУЗА · ПОДУМАЙТЕ · ', hand: 'пауза — и подумайте' },
    { id: 'hypothesis', label: 'Сформулируйте гипотезу', stamp: 'ГИПОТЕЗА', ring: '· СФОРМУЛИРУЙТЕ ГИПОТЕЗУ · ', hand: 'ваша версия?' },
    { id: 'source', label: 'Изучите первоисточник', stamp: 'ПЕРВОИСТОЧНИК', ring: '· ИЗУЧИТЕ ПЕРВОИСТОЧНИК · ', hand: 'читаем медленно' },
    { id: 'lab', label: 'Юридическая лаборатория', stamp: 'ЛАБОРАТОРИЯ', ring: '· ЮРИДИЧЕСКАЯ ЛАБОРАТОРИЯ · ', hand: 'решите сами' },
    { id: 'thought', label: 'Мысленный эксперимент', stamp: 'ДОПУСТИМ…', ring: '· МЫСЛЕННЫЙ ЭКСПЕРИМЕНТ · ', hand: 'а если иначе?' },
    { id: 'challenge', label: 'Интеллектуальный вызов', stamp: 'ВЫЗОВ', ring: '· ИНТЕЛЛЕКТУАЛЬНЫЙ ВЫЗОВ · ', hand: 'осторожно, ловушка' },
    { id: 'attention', label: 'Обратите внимание', stamp: 'ВНИМАНИЕ', ring: '· ОБРАТИТЕ ВНИМАНИЕ · ', hand: 'обратите внимание' },
    { id: 'conclusion', label: 'Важный вывод', stamp: 'ВЫВОД', ring: '· ВАЖНЫЙ ВЫВОД · NOTA BENE · ', hand: 'главное здесь' },
    { id: 'notes', label: 'Зафиксируйте в конспекте', stamp: 'В КОНСПЕКТ', ring: '· ЗАФИКСИРУЙТЕ В КОНСПЕКТЕ · ', hand: 'запишите' },
    { id: 'check', label: 'Проверьте себя', stamp: 'ПРОВЕРКА', ring: '· ПРОВЕРЬТЕ СЕБЯ · ', hand: 'честно оцените' }
  ];
  var BY_ID = {};
  SITUATIONS.forEach(function (s) { BY_ID[s.id] = s; });

  function glyph(id, cls, label) { return svg('0 0 64 64', GLYPHS[id] || '', 'ildx-glyph ' + (cls || ''), label); }

  /** Наклонный стикер: пиктограмма + подпись капителью; tone: ink | yellow | violet | paper. */
  function sticker(id, opts) {
    var s = BY_ID[id];
    opts = opts || {};
    var tilt = opts.tilt !== undefined ? opts.tilt : -3;
    return '<span class="ildx-sticker ildx-sticker--' + (opts.tone || 'ink') + '" style="--tilt:' + tilt + 'deg">' + glyph(id) +
      '<span>' + esc(opts.text || s.label) + (opts.meta ? ' · <b>' + esc(opts.meta) + '</b>' : '') + '</span></span>';
  }

  /** Круглый резиновый штамп: текст по окружности, пиктограмма в центре, «оттиск». */
  function stamp(id, opts) {
    var s = BY_ID[id];
    opts = opts || {};
    var n = ++uid;
    var ring = opts.ring || s.ring;
    var center = opts.center ? '<text x="60" y="' + (opts.centerY || 70) + '" text-anchor="middle" class="ildx-stamp__c">' + esc(opts.center) + '</text>' : '<g transform="translate(40 38) scale(.62)">' + GLYPHS[id] + '</g>';
    return '<span class="ildx-stamp ildx-stamp--' + (opts.tone || 'violet') + '" style="--tilt:' + (opts.tilt !== undefined ? opts.tilt : -9) + 'deg">' +
      svg('0 0 120 120', '<g filter="url(#ildx-ink)">' +
        '<circle cx="60" cy="60" r="55" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="60" cy="60" r="49" fill="none" stroke="currentColor" stroke-width="1.2"/>' +
        '<circle cx="60" cy="60" r="31" fill="none" stroke="currentColor" stroke-width="1.2"/>' +
        '<path id="ildx-ring-' + n + '" d="M60 60m-40 0a40 40 0 1 1 80 0a40 40 0 1 1-80 0" fill="none"/>' +
        '<text class="ildx-stamp__ring"><textPath href="#ildx-ring-' + n + '" startOffset="0" textLength="248" lengthAdjust="spacingAndGlyphs">' + esc(ring) + '</textPath></text>' +
        center + '</g>', 'ildx-stamp__svg', opts.label || s.label) + '</span>';
  }

  /** Прямоугольный штамп-рамка: «ВЫВОД», «ПРОВЕРЕНО». */
  function boxStamp(text, opts) {
    opts = opts || {};
    return '<span class="ildx-boxstamp ildx-boxstamp--' + (opts.tone || 'red') + '" style="--tilt:' + (opts.tilt !== undefined ? opts.tilt : -6) + 'deg">' +
      svg('0 0 200 64', '<g filter="url(#ildx-ink)"><rect x="4" y="4" width="192" height="56" rx="6" fill="none" stroke="currentColor" stroke-width="3.2"/>' +
        '<rect x="10" y="10" width="180" height="44" rx="3" fill="none" stroke="currentColor" stroke-width="1"/>' +
        '<text x="100" y="41" text-anchor="middle" class="ildx-boxstamp__t">' + esc(text) + '</text></g>', '', opts.label || text) + '</span>';
  }

  /* ================= Рукописные стрелки и пометки ================= */
  var ARROWS = {
    curve: '<path d="M6 10c20 0 36 6 46 26" class="ildx-pen"/><path d="M44 30l8 7 2-11" class="ildx-pen"/>',
    loop: '<path d="M6 34c10-22 34-24 34-8 0 9-12 9-11 0 1-10 16-16 28-8" class="ildx-pen"/><path d="M50 14l8 4-6 7" class="ildx-pen"/>',
    down: '<path d="M30 4c-10 12-12 26-4 40" class="ildx-pen"/><path d="M19 37l7 9 6-10" class="ildx-pen"/>',
    back: '<path d="M58 30C42 34 22 30 10 16" class="ildx-pen"/><path d="M10 27 9 15l11 0" class="ildx-pen"/>'
  };
  function arrow(kind, cls) { return svg('0 0 64 50', ARROWS[kind] || ARROWS.curve, 'ildx-arrow ' + (cls || '')); }

  /** Пометка на полях: рукописный текст + стрелка. */
  function note(text, opts) {
    opts = opts || {};
    return '<span class="ildx-note ildx-note--' + (opts.side || 'left') + ' ildx-note--' + (opts.tone || 'pencil') + '" style="--tilt:' + (opts.tilt !== undefined ? opts.tilt : -4) + 'deg">' +
      '<span class="ildx-note__t">' + esc(text) + '</span>' + arrow(opts.arrow || 'curve') + '</span>';
  }

  /** Подчёркивание от руки (декор заголовка). */
  function underline(cls) {
    return svg('0 0 300 18', '<path d="M3 12C60 5 120 4 170 7s92 4 126-3" class="ildx-pen" stroke-width="3.2"/><path d="M40 15c50-4 120-5 200-3" class="ildx-pen" stroke-width="1.4" opacity=".6"/>', 'ildx-underline ' + (cls || ''));
  }

  /* ================= Гравюрные виньетки (200 × 120) ================= */
  var H = 'fill="url(#ildx-hatch)"', HF = 'fill="url(#ildx-hatch-fine)"', HC = 'fill="url(#ildx-cross)"';
  var L = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
  var VIGNETTES = {
    /* Портик: история термина */
    portico: '<path d="M30 40 100 12l70 28z" ' + HF + ' ' + L + ' stroke-width="1.6"/><path d="M52 36 100 18l48 18z" fill="none" stroke="currentColor" stroke-width=".8"/>' +
      '<path d="M28 40h144v8H28z" ' + H + ' ' + L + ' stroke-width="1.4"/><path d="M28 52h144" ' + L + ' stroke-width="1"/>' +
      [44, 76, 108, 140].map(function (x) {
        return '<path d="M' + x + ' 52h16v52H' + x + 'z" ' + L + ' stroke-width="1.3"/><path d="M' + (x + 4) + ' 55v46M' + (x + 8) + ' 55v46M' + (x + 12) + ' 55v46" ' + L + ' stroke-width=".7"/>' +
          '<path d="M' + (x - 2) + ' 52h20M' + (x - 2) + ' 104h20" ' + L + ' stroke-width="1.6"/><path d="M' + (x + 12) + ' 56h4v46h-4z" ' + HC + ' stroke="none"/>';
      }).join('') +
      '<path d="M20 106h160v5H20zM12 111h176v5H12z" ' + H + ' ' + L + ' stroke-width="1.2"/>' +
      '<text x="100" y="47" text-anchor="middle" font-family="Georgia,serif" font-size="6.5" letter-spacing="2" fill="currentColor">IUS · CIVILE</text>',
    /* Весы на пьедестале: практика */
    scales: '<path d="M100 14v76" ' + L + ' stroke-width="2.4"/><circle cx="100" cy="12" r="4" ' + H + ' ' + L + ' stroke-width="1.4"/>' +
      '<path d="M48 30c20-8 84-8 104 0" ' + L + ' stroke-width="2.4"/><path d="M48 30 30 64M48 30l18 34M152 30l-18 34M152 30l18 34" ' + L + ' stroke-width=".9"/>' +
      '<path d="M26 64h44c-2 9-10 14-22 14S28 73 26 64zM130 64h44c-2 9-10 14-22 14s-20-5-22-14z" ' + H + ' ' + L + ' stroke-width="1.4"/>' +
      '<path d="M84 90h32l6 12H78z" ' + HF + ' ' + L + ' stroke-width="1.4"/><path d="M68 102h64v8H68z" ' + H + ' ' + L + ' stroke-width="1.4"/>' +
      '<path d="M100 30c-8-5-8-12 0-14 8 2 8 9 0 14z" ' + HF + ' ' + L + ' stroke-width=".8"/>',
    /* Перо и чернильница: вопрос */
    inkwell: '<path d="M70 76c0-12 12-18 30-18s30 6 30 18v18c0 6-12 10-30 10s-30-4-30-10z" ' + H + ' ' + L + ' stroke-width="1.6"/>' +
      '<path d="M86 58v-8h28v8" ' + L + ' stroke-width="1.4"/><ellipse cx="100" cy="50" rx="14" ry="4" ' + HF + ' ' + L + ' stroke-width="1.2"/>' +
      '<path d="M104 48C118 30 140 14 172 6c-8 18-26 36-52 46z" ' + HF + ' ' + L + ' stroke-width="1.4"/><path d="M104 48 160 14" ' + L + ' stroke-width=".9"/>' +
      [0, 1, 2, 3, 4, 5].map(function (i) { return '<path d="M' + (120 + i * 8) + ' ' + (38 - i * 4.5) + 'l' + (6 - i * .3) + ' ' + (5 + i * .4) + '" ' + L + ' stroke-width=".6"/>'; }).join('') +
      '<path d="M30 104h140" ' + L + ' stroke-width="1"/><path d="M40 108h120" ' + L + ' stroke-width=".6"/>',
    /* Лавровый венок: итоги */
    laurel: (function () {
      var cx = 100, cy = 54, r = 46;
      function pt(a) { var t = a * Math.PI / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; }
      function branch(dir) {
        var a0 = dir > 0 ? 96 : 84, a1 = dir > 0 ? 214 : -34;
        var p0 = pt(a0), p1 = pt(a1);
        var out = '<path d="M' + p0[0].toFixed(1) + ' ' + p0[1].toFixed(1) + 'A' + r + ' ' + r + ' 0 0 ' + (dir > 0 ? 1 : 0) + ' ' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) + '" ' + L + ' stroke-width="1.6"/>';
        for (var i = 1; i <= 9; i++) {
          var ang = a0 + (a1 - a0) * i / 10;
          var p = pt(ang);
          var tang = ang + (dir > 0 ? 90 : -90);
          [-1, 1].forEach(function (side) {
            var off = 7, t = (ang + side * 90) * Math.PI / 180;
            var lx = p[0] + side * 0 + Math.cos(t) * off * .2, ly = p[1] + Math.sin(t) * off * .2;
            var rot = tang + side * 32;
            var ex = lx + Math.cos(rot * Math.PI / 180) * 8, ey = ly + Math.sin(rot * Math.PI / 180) * 8;
            out += '<ellipse cx="' + ex.toFixed(1) + '" cy="' + ey.toFixed(1) + '" rx="8.5" ry="3.3" transform="rotate(' + rot.toFixed(0) + ' ' + ex.toFixed(1) + ' ' + ey.toFixed(1) + ')" ' + (side > 0 ? HF : 'fill="none"') + ' ' + L + ' stroke-width="1"/>';
          });
        }
        return out;
      }
      return branch(1) + branch(-1) + '<path d="M90 102c5 5 15 5 20 0M96 99l-6 12M104 99l6 12" ' + L + ' stroke-width="1.4"/>';
    })()
  };
  function vignette(id, label) { return svg('0 0 200 120', VIGNETTES[id] || '', 'ildx-vignette', label); }

  /* ================= Эмблемы дисциплин (печать 96 × 96) ================= */
  var EMBLEMS = {
    law: '<text x="48" y="62" text-anchor="middle" font-family="Georgia,serif" font-size="44" font-weight="700" fill="currentColor">§</text>',
    philosophy: '<path d="M48 22a26 26 0 1 0 0.1 0M48 30a18 18 0 1 1-.1 0M48 38a10 10 0 1 0 .1 0" ' + L + ' stroke-width="1.6"/><path d="M48 22v8M30 48h8M58 48h8M48 58v8" stroke="var(--sheet,#fff)" stroke-width="4"/><circle cx="48" cy="48" r="2.4" fill="currentColor"/>',
    economics: '<path d="M24 26v46h48" ' + L + ' stroke-width="1.6"/><path d="M28 32c14 6 26 20 40 36M28 66c12-6 26-20 40-34" ' + L + ' stroke-width="2"/><circle cx="48" cy="49" r="2.6" fill="currentColor"/><path d="M48 49v23M24 49h24" ' + L + ' stroke-width=".8" stroke-dasharray="2 2"/>',
    sociology: [0, 1, 2, 3, 4, 5].map(function (c) { var h = [2, 4, 6, 5, 3, 1][c]; var o = ''; for (var r = 0; r < h; r++) o += '<circle cx="' + (26 + c * 9) + '" cy="' + (70 - r * 8) + '" r="3" fill="currentColor"/>'; return o; }).join('') + '<path d="M20 76h56" ' + L + ' stroke-width="1.2"/>',
    politics: '<path d="M26 36 48 22l22 14z" ' + HF + ' ' + L + ' stroke-width="1.4"/><path d="M26 38h44M26 72h44M22 76h52" ' + L + ' stroke-width="1.6"/>' + [32, 44, 56].map(function (x) { return '<path d="M' + x + ' 40v30M' + (x + 6) + ' 40v30" ' + L + ' stroke-width="1.2"/>'; }).join('')
  };
  function emblem(id, label) {
    return svg('0 0 96 96', '<circle cx="48" cy="48" r="45" ' + L + ' stroke-width="1.6"/><circle cx="48" cy="48" r="40" ' + L + ' stroke-width=".7" stroke-dasharray="1.5 2.5"/>' + (EMBLEMS[id] || ''), 'ildx-emblem ildx-emblem--' + id, label);
  }

  /* ================= Хук для реестра блоков ================= */
  /**
   * Сопоставление «тип блока → учебная ситуация» и места украшений.
   * Возвращает HTML или пустую строку; содержание блоков не меняется.
   */
  var TYPE_SITUATION = { hypothesis: 'hypothesis', source: 'source', lab: 'lab', 'thought-experiment': 'thought', trap: 'challenge', takeaways: 'notes', 'self-check': 'check', concepts: 'notes' };
  var PART_VIGNETTE = ['inkwell', 'portico', 'scales', 'laurel'];

  function deco(slot, b, extra) {
    switch (slot) {
      case 'kicker':
        return TYPE_SITUATION[b.type] ? glyph(TYPE_SITUATION[b.type], 'ildx-kicker') : '';
      case 'head-aside':
        if (b.type === 'hypothesis') return sticker('hypothesis', { tone: 'yellow', tilt: 3 });
        if (b.type === 'source') return note('читаем медленно', { side: 'right', arrow: 'down', tilt: 3 });
        if (b.type === 'takeaways') return sticker('notes', { tone: 'ink', tilt: -2 });
        if (b.type === 'self-check') return stamp('check', { tilt: 8 });
        return '';
      case 'part':
        return vignette(PART_VIGNETTE[(extra || 0) % PART_VIGNETTE.length]);
      case 'lab-seal':
        return stamp('lab', { center: '№ ' + (b.number || 1), centerY: 74, tilt: -11 });
      case 'video':
        return sticker('pause', { tone: 'yellow', tilt: -2.5, meta: 'на заставке «Лаборатория»' });
      case 'note':
        return /вывод/i.test(extra || '') ? boxStamp('ВАЖНЫЙ ВЫВОД', { tone: 'red', tilt: -5 }) : note('обратите внимание', { side: 'left', arrow: 'curve', tilt: -6, tone: 'red' });
      case 'title-underline':
        return underline();
      default:
        return '';
    }
  }

  return {
    DEFS: DEFS, SITUATIONS: SITUATIONS, GLYPHS: GLYPHS, VIGNETTES: VIGNETTES, EMBLEMS: EMBLEMS, ARROWS: ARROWS,
    glyph: glyph, sticker: sticker, stamp: stamp, boxStamp: boxStamp, note: note, arrow: arrow, underline: underline,
    vignette: vignette, emblem: emblem, deco: deco
  };
});
