/* Копия prototypes/school/hybrid/blocks/registry.js — собирается prototypes/school/book/build.js; не редактируйте здесь. */
/**
 * Intellectual Lab Design System — реестр типов образовательных блоков (прототип).
 *
 * Один реестр, независимый от CMS:
 *   schema   — описание полей в подмножестве JSON Schema (type, required, properties,
 *              items, enum, pattern, minItems, maxLength). Из него строятся проверка данных,
 *              файл schema/*.schema.json и в будущем — конфигурация любой CMS;
 *   meta     — педагогическая функция, визуальный формат, доступная альтернатива,
 *              мобильная адаптация, что сохраняется у ученика;
 *   render   — чистая функция: данные блока → HTML (работает в Node при сборке
 *              и в браузере для предпросмотра CMS).
 *
 * Лекция — JSON-документ: заголовочные поля + упорядоченный массив blocks.
 * У каждого блока постоянный id: на нём держатся якоря, сохранённые ответы
 * (sch:v1:<id лекции>:<id блока>) и будущий учёт прогресса.
 * Тексты внутри полей — Markdown (абзацы, списки, **полужирный**, *курсив*, ссылки).
 *
 * Файл работает в браузере (window.ILDS) и в Node.js (module.exports).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ILDS = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var STORAGE_PREFIX = 'sch:book:';

  /* ================= Markdown (безопасное подмножество) ================= */

  function esc(v) {
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function inline(text) {
    return esc(text)
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/==([^=]+)==/g, '<mark class="hl">$1</mark>');
  }

  /** Абзацы через пустую строку, списки «- » и «1. ». HTML в тексте экранируется. */
  function md(text) {
    if (!text) return '';
    return String(text).trim().split(/\n\s*\n/).map(function (chunk) {
      var lines = chunk.split('\n');
      if (lines.every(function (l) { return /^\s*-\s+/.test(l); })) {
        return '<ul>' + lines.map(function (l) { return '<li>' + inline(l.replace(/^\s*-\s+/, '')) + '</li>'; }).join('') + '</ul>';
      }
      if (lines.every(function (l) { return /^\s*\d+\.\s+/.test(l); })) {
        return '<ol>' + lines.map(function (l) { return '<li>' + inline(l.replace(/^\s*\d+\.\s+/, '')) + '</li>'; }).join('') + '</ol>';
      }
      return '<p>' + inline(lines.join(' ')) + '</p>';
    }).join('');
  }

  function plain(text) { return String(text || '').replace(/\*\*|\*|==/g, ''); }
  function domId(v) { return String(v).toLowerCase().replace(/[^a-z0-9-]+/g, '-'); }

  /* ================= Общие фрагменты схем ================= */

  var S = {
    id: { type: 'string', pattern: '^[a-z][a-z0-9-]*$', description: 'Постоянный id блока: якорь и ключ сохранённых ответов' },
    md: { type: 'string', format: 'markdown' },
    line: { type: 'string', maxLength: 200 },
    mediaRef: { type: 'string', pattern: '^[a-z0-9-]+$', description: 'id изображения из медиатеки (media.json)' }
  };

  /** Вложенное содержание разборов и пояснений: текст, таблица, заметка. */
  var RICH = {
    type: 'array', minItems: 1,
    items: {
      type: 'object', required: ['kind'],
      properties: {
        kind: { type: 'string', enum: ['text', 'table', 'note'] },
        body: S.md,
        title: S.line,
        caption: S.line,
        numbered: { type: 'boolean', description: 'Нумеровать строки (связь с пунктами разбора)' },
        columns: { type: 'array', items: S.line },
        rows: { type: 'array', items: { type: 'object', required: ['cells'], properties: { cells: { type: 'array', items: S.md } } } }
      }
    }
  };

  /** Вариант оформления блока, который выбирает автор (широкий, на подложке…). */
  var VARIANT = { type: 'string', enum: ['default', 'wide', 'band', 'quiet'], description: 'Вариант оформления' };
  /**
   * Контроль изменений: откуда текст блока.
   *   approved — утверждено автором; verbatim — дословно из авторских материалов;
   *   adapted — адаптировано из материалов (указать source); proposed — новая формулировка, ждёт утверждения.
   * fields — какие поля блока имеет в виду статус.
   */
  var REVIEW = {
    type: 'array',
    items: { type: 'object', required: ['status', 'fields'], properties: {
      status: { type: 'string', enum: ['approved', 'verbatim', 'adapted', 'proposed'] },
      fields: { type: 'array', items: { type: 'string' } },
      source: { type: 'string' }, note: { type: 'string' }
    } }
  };
  var REVIEW_LABEL = { verbatim: 'дословно из материалов', adapted: 'адаптировано', proposed: 'новая формулировка — на утверждении', approved: 'утверждено' };

  function block(type, props, required) {
    var p = { id: S.id, type: { type: 'string', enum: [type] }, title: S.line, variant: VARIANT, review: REVIEW };
    Object.keys(props).forEach(function (k) { p[k] = props[k]; });
    return { type: 'object', required: ['id', 'type'].concat(required || []), properties: p, additionalProperties: false };
  }

  /* ================= Отрисовка вложенного содержания ================= */

  /** Абзац, начинающийся с «**N. Заголовок.**», — подраздел разбора (текст не меняется). */
  var POINT = /^\*\*(\d+)\.\s+([^*]+?)\.?\*\*\s*([\s\S]*)$/;

  function richIndex(items) {
    var out = [];
    (items || []).forEach(function (it, i) {
      var m = it.kind === 'text' && POINT.exec(String(it.body).trim());
      if (m) out.push({ i: i, n: m[1], title: m[2] });
      else if (it.kind === 'table' && it.caption) out.push({ i: i, title: it.caption });
      else if (it.kind === 'note' && it.title) out.push({ i: i, title: it.title });
    });
    return out;
  }

  function renderRich(items, anchor, ctx) {
    var d = ctx && ctx.deco ? ctx.deco : function () { return ''; };
    return (items || []).map(function (it, i) {
      var aid = anchor ? ' id="' + anchor + '-' + i + '"' : '';
      if (it.kind === 'text') {
        var m = POINT.exec(String(it.body).trim());
        if (m) {
          return '<section class="point"' + aid + '><h4 class="point__title"><span class="point__n">' + esc(m[1]) + '</span>' + inline(m[2]) + '</h4><div class="prose">' + md(m[3]) + '</div></section>';
        }
        return '<div class="prose"' + aid + '>' + md(it.body) + '</div>';
      }
      if (it.kind === 'note') {
        var nd = d('note', null, it.title || '');
        return '<aside class="note' + (nd ? ' has-deco' : '') + '"' + aid + '>' + (nd ? '<span class="note__deco" aria-hidden="true">' + nd + '</span>' : '') + (it.title ? '<p class="note__title">' + inline(it.title) + '</p>' : '') + md(it.body) + '</aside>';
      }
      if (it.kind === 'table') return '<div' + aid + '>' + renderTable(it) + '</div>';
      return '';
    }).join('');
  }

  function renderTable(t) {
    var cols = t.columns || [];
    return '<div class="table" role="region" aria-label="' + esc(plain(t.caption || 'Таблица')) + '" tabindex="0"><table>' +
      (t.caption ? '<caption>' + inline(t.caption) + '</caption>' : '') +
      '<thead><tr>' + cols.map(function (c) { return '<th scope="col">' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      t.rows.map(function (r, ri) {
        return '<tr>' + r.cells.map(function (c, i) {
          return i === 0 ? '<th scope="row">' + (t.numbered ? '<span class="rown">' + (ri + 1) + '</span>' : '') + inline(c) + '</th>' : '<td data-label="' + esc(plain(cols[i] || '')) + '">' + inline(c) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function figure(ref, ctx, cls) {
    var m = ctx.media(ref);
    if (!m) return '';
    return '<figure class="' + (cls || 'fig') + '"><img src="' + esc(ctx.mediaBase + m.file) + '" alt="' + esc(m.alt || '') + '" width="' + (m.width || '') + '" height="' + (m.height || '') + '" loading="lazy">' +
      '<figcaption>' + inline(m.caption || '') + '<span class="credit">' + credit(m) + '</span></figcaption></figure>';
  }

  function credit(m) {
    var lic = m.licenseUrl ? '<a href="' + esc(m.licenseUrl) + '">' + esc(m.license) + '</a>' : esc(m.license || '');
    var src = m.sourceUrl ? ' · <a href="' + esc(m.sourceUrl) + '">источник</a>' : '';
    return esc(m.credit || '') + (lic ? ' · ' + lic : '') + src;
  }

  /** Заголовок блока: номер раздела (сквозной), подпись функции и название. */
  function head(b, ctx, kicker) {
    var n = ctx.counter();
    var d = ctx.deco || function () { return ''; };
    var aside = d('head-aside', b);
    return '<header class="block__head' + (aside ? ' has-aside' : '') + '"><p class="block__kicker"><span class="block__n">' + (n < 10 ? '0' + n : n) + '</span>' + d('kicker', b) + esc(kicker) + '</p>' +
      (b.title ? '<h2 class="block__title" id="' + domId(b.id) + '-title">' + inline(b.title) + '</h2>' : '') + (aside ? '<div class="block__aside" aria-hidden="true">' + aside + '</div>' : '') + '</header>';
  }

  /** Пометки «режима согласования»: какие поля блока — новые или адаптированные формулировки. */
  function reviewFlags(b) {
    var items = (b.review || []).filter(function (r) { return r.status === 'proposed' || r.status === 'adapted'; });
    if (!items.length) return '';
    return '<ul class="review" aria-label="Происхождение текста">' + items.map(function (r) {
      return '<li class="review--' + r.status + '"><b>' + esc(REVIEW_LABEL[r.status]) + '</b>: ' + r.fields.map(function (f) { return '<code>' + esc(f) + '</code>'; }).join(', ') +
        (r.source ? ' · ' + esc(r.source) : '') + (r.note ? ' · ' + esc(r.note) : '') + '</li>';
    }).join('') + '</ul>';
  }

  function variantClass(b) { return b.variant && b.variant !== 'default' ? ' block--v-' + b.variant : ''; }

  function section(b, ctx, kicker, inner, extra) {
    return '<section class="block block--' + b.type + variantClass(b) + (extra ? ' ' + extra : '') + '" id="' + domId(b.id) + '" data-block="' + esc(b.id) + '" data-block-type="' + b.type + '"' +
      (b.title ? ' aria-labelledby="' + domId(b.id) + '-title"' : ' aria-label="' + esc(kicker) + '"') + '><div class="wrap">' + head(b, ctx, kicker) + reviewFlags(b) + inner + '</div></section>';
  }

  /** Кнопки «показать разбор»: после ответа или «ответ в тетради». */
  function revealControls(labelAnswer, labelPaper) {
    return '<p class="status" data-status aria-live="polite">Ответ сохраняется только в этом браузере</p>' +
      '<div class="actions"><button class="btn btn--ink" type="button" data-reveal disabled>' + esc(labelAnswer) + '</button>' +
      '<button class="btn" type="button" data-reveal-paper>' + esc(labelPaper) + '</button></div>';
  }

  /* ================= Типы блоков ================= */

  var TYPES = {};

  /* --- Видео --- */
  TYPES.video = {
    title: 'Видеолекция',
    meta: {
      function: 'Основной источник знаний занятия; задаёт точки остановки для практики.',
      format: 'Кинокадр на всю ширину с фирменным превью; плеер грузится по нажатию; переключатель платформ.',
      fallback: 'Без JavaScript превью — ссылка на ролик; ссылки на все платформы под видео.',
      mobile: 'Кадр во всю ширину экрана, кнопки платформ переносятся.',
      saves: 'Выбранная платформа (sch:v1:video-provider).',
      disciplines: ['all']
    },
    schema: block('video', {
      youtube: { type: 'string' }, vk: { type: 'string' }, rutube: { type: 'string' },
      default: { type: 'string', enum: ['youtube', 'vk', 'rutube'] },
      poster: S.mediaRef, hint: S.md
    }),
    render: function (b, ctx) {
      var sources = videoSources(b);
      if (!sources.length) return '';
      var first = sources[0];
      var poster = ctx.media(b.poster);
      var title = plain(ctx.lecture.title);
      var label = function (s) { return 'Смотреть видеолекцию «' + title + '» — ' + s.title; };
      var switcher = sources.length < 2 ? '' : '<div class="platforms" role="group" aria-label="Платформа для просмотра" data-video-sources><span aria-hidden="true">Смотреть на</span>' +
        sources.map(function (s, i) {
          return '<button type="button" data-video-source="' + s.id + '" data-embed="' + esc(s.embed) + '" data-watch="' + esc(s.watch) + '" data-label="' + esc(label(s)) + '" aria-pressed="' + (i === 0) + '">' + esc(s.title) + '</button>';
        }).join('') + '</div>';
      return '<section class="block block--video" id="' + domId(b.id) + '" data-block="' + esc(b.id) + '" data-block-type="video" aria-label="Видеолекция"><div class="wrap">' +
        '<div class="video" data-video data-title="' + esc(title) + '" data-embed="' + esc(first.embed) + '">' +
        '<a class="video__facade" href="' + esc(first.watch) + '" data-play aria-label="' + esc(label(first)) + '">' +
        (poster ? '<img src="' + esc(ctx.mediaBase + poster.file) + '" alt="" width="1280" height="720">' : '') +
        '<span class="video__btn"><i aria-hidden="true">▶</i>Смотреть лекцию</span></a></div>' +
        '<div class="video__bar">' + (ctx.deco ? '<span class="video__pause" aria-hidden="true">' + ctx.deco('video', b) + '</span>' : '') + switcher + '<p class="video__links">' + sources.map(function (s) {
          return '<a href="' + esc(s.watch) + '" target="_blank" rel="noopener">Открыть на ' + esc(s.title) + '</a>';
        }).join('<span aria-hidden="true"> · </span>') + '</p></div>' +
        (b.hint ? '<div class="video__hint">' + md(b.hint) + '</div>' : '') + '</div></section>';
    }
  };

  function videoSources(v) {
    var out = [];
    var P = { youtube: 'YouTube', vk: 'VK Видео', rutube: 'RuTube' };
    ['youtube', 'vk', 'rutube'].forEach(function (id) {
      var val = v[id];
      if (!val) return;
      var m;
      if (id === 'youtube' && (m = /^([A-Za-z0-9_-]{11})$/.exec(val) || /[?&]v=([A-Za-z0-9_-]{11})/.exec(val) || /youtu\.be\/([A-Za-z0-9_-]{11})/.exec(val))) {
        out.push({ id: id, title: P[id], watch: 'https://www.youtube.com/watch?v=' + m[1], embed: 'https://www.youtube-nocookie.com/embed/' + m[1] + '?autoplay=1&rel=0' });
      } else if (id === 'vk' && (m = /video(-?\d+)_(\d+)/.exec(val))) {
        out.push({ id: id, title: P[id], watch: 'https://vkvideo.ru/video' + m[1] + '_' + m[2], embed: 'https://vkvideo.ru/video_ext.php?oid=' + m[1] + '&id=' + m[2] + '&hd=2&autoplay=1' });
      } else if (id === 'rutube' && (m = /rutube\.ru\/(?:video\/(?:private\/)?|play\/embed\/)([0-9a-f]{32})/.exec(val))) {
        out.push({ id: id, title: P[id], watch: 'https://rutube.ru/video/' + m[1] + '/', embed: 'https://rutube.ru/play/embed/' + m[1] + '/?autoplay=1' });
      } else {
        throw new Error('video.' + id + ': не удалось распознать ссылку «' + val + '»');
      }
    });
    if (v.default) out.sort(function (a, b) { return (b.id === v.default) - (a.id === v.default); });
    return out;
  }

  /* --- Образовательные результаты --- */
  TYPES.outcomes = {
    title: 'Образовательные результаты',
    meta: {
      function: 'Ставит цель занятия: что ученик сможет сделать после лекции.',
      format: 'Оглавление номера: крупные порядковые номера, две колонки.',
      fallback: 'Обычный нумерованный список.',
      mobile: 'Одна колонка.',
      saves: '—',
      disciplines: ['all']
    },
    schema: block('outcomes', { lead: S.line, items: { type: 'array', minItems: 1, items: S.md } }, ['items']),
    render: function (b, ctx) {
      return section(b, ctx, 'Цели занятия', (b.lead ? '<p class="block__lead">' + inline(b.lead) + '</p>' : '') +
        '<ol class="outcomes">' + b.items.map(function (o) { return '<li><span>' + inline(o) + '</span></li>'; }).join('') + '</ol>');
    }
  };

  /* --- Гипотеза --- */
  TYPES.hypothesis = {
    title: 'Собственная гипотеза',
    meta: {
      function: 'Ученик формулирует свою интерпретацию до изучения материала, затем сверяет её с данными источника.',
      format: 'Лист исследователя: вопрос крупным шрифтом, поле гипотезы, затем «данные» и вопрос для сопоставления.',
      fallback: 'Без JavaScript данные показаны сразу под вопросом.',
      mobile: 'Поле во всю ширину; сетка данных в одну колонку.',
      saves: 'Текст гипотезы и факт открытия данных.',
      disciplines: ['all']
    },
    schema: block('hypothesis', {
      question: S.md, placeholder: S.line,
      evidenceTitle: S.line, evidence: RICH, grid: { type: 'array', items: { type: 'object', required: ['label', 'text'], properties: { label: S.line, text: S.md } } },
      after: S.md, reflect: S.md
    }, ['question', 'evidence']),
    render: function (b, ctx) {
      var id = domId(b.id);
      return section(b, ctx, 'Гипотеза',
        '<div class="hypo" data-lab="' + esc(b.id) + '">' +
        '<div class="hypo__ask"><span class="hypo__mark" aria-hidden="true">?</span><div class="hypo__q">' + md(b.question) + '</div></div>' +
        '<div class="workspace"><label class="label" for="' + id + '-a">Ваша гипотеза</label>' +
        '<textarea class="ruled" id="' + id + '-a" data-answer rows="4"' + (b.placeholder ? ' placeholder="' + esc(b.placeholder) + '"' : '') + '></textarea>' +
        revealControls('Проверить по источнику', 'Записал(а) в тетради — проверить') + '</div>' +
        '<div class="hypo__data" data-analysis tabindex="-1">' +
        '<p class="label">' + esc(b.evidenceTitle || 'Данные') + '</p>' + renderRich(b.evidence) +
        (b.grid ? '<div class="datagrid">' + b.grid.map(function (g) { return '<div><b>' + inline(g.label) + '</b><span>' + inline(g.text) + '</span></div>'; }).join('') + '</div>' : '') +
        (b.after ? '<div class="prose hypo__after">' + md(b.after) + '</div>' : '') +
        (b.reflect ? '<div class="reflect"><p class="label">Сопоставьте</p>' + md(b.reflect) + '</div>' : '') +
        '<button class="btn btn--quiet" type="button" data-hide>Скрыть данные</button></div></div>');
    }
  };

  /* --- Первоисточник --- */
  TYPES.source = {
    title: 'Анализ первоисточника',
    meta: {
      function: 'Работа с подлинным текстом: оригинал и перевод рядом, разбор ключевых слов, вопрос к тексту.',
      format: 'Параллельный текст: оригинал курсивом на «пергаменте», перевод рядом, глоссы на полях.',
      fallback: 'Оригинал и перевод показаны подряд; переключатель на телефоне — обычные кнопки.',
      mobile: 'Переключатель «Перевод / Оригинал».',
      saves: 'Ответ на вопрос к тексту.',
      disciplines: ['philosophy', 'law', 'politics']
    },
    schema: block('source', {
      author: S.line, work: S.line, ref: S.line, date: S.line,
      original: { type: 'object', required: ['lang', 'text'], properties: { lang: { type: 'string', pattern: '^[a-z]{2,3}$' }, label: S.line, text: S.md } },
      translation: { type: 'object', required: ['text'], properties: { label: S.line, text: S.md, note: S.md } },
      verified: { type: 'array', items: { type: 'object', required: ['title'], properties: { title: S.line, url: { type: 'string' } } } },
      glossary: { type: 'array', items: { type: 'object', required: ['term', 'meaning'], properties: { term: S.line, meaning: S.md } } },
      definition: { type: 'object', properties: { term: S.line, text: S.md } },
      task: { type: 'object', required: ['question', 'answer'], properties: { question: S.md, answer: S.md, answerNote: S.md } }
    }, ['original', 'translation']),
    render: function (b, ctx) {
      var id = domId(b.id);
      var cite = [b.author, b.work, b.ref, b.date].filter(Boolean).map(esc).join(' · ');
      return section(b, ctx, 'Первоисточник',
        '<div class="source">' +
        '<div class="source__switch" role="group" aria-label="Текст фрагмента"><button type="button" data-src="tr" aria-pressed="true">Перевод</button><button type="button" data-src="or" aria-pressed="false">Оригинал</button></div>' +
        '<div class="source__pair" data-source-pair>' +
        '<div class="source__or" lang="' + esc(b.original.lang) + '" data-pane="or"><p class="label">' + esc(b.original.label || 'Оригинал') + '</p><blockquote>' + md(b.original.text) + '</blockquote></div>' +
        '<div class="source__tr" data-pane="tr"><p class="label">' + esc(b.translation.label || 'Перевод') + '</p><blockquote>' + md(b.translation.text) + '</blockquote>' +
        (b.translation.note ? '<div class="source__note">' + md(b.translation.note) + '</div>' : '') + '</div></div>' +
        '<p class="source__cite">' + cite + '</p>' +
        (b.verified ? '<p class="source__verified">Латинский текст сверен: ' + b.verified.map(function (v) { return v.url ? '<a href="' + esc(v.url) + '">' + esc(v.title) + '</a>' : esc(v.title); }).join('; ') + '</p>' : '') +
        (b.glossary ? '<dl class="glosses" aria-label="Разбираем термин">' + b.glossary.map(function (g) { return '<div><dt lang="la">' + esc(g.term) + '</dt><dd>' + inline(g.meaning) + '</dd></div>'; }).join('') + '</dl>' : '') +
        (b.definition ? '<div class="define"><p class="label">Записываем</p><p><strong>' + inline(b.definition.term) + '</strong> — ' + inline(b.definition.text) + '</p></div>' : '') +
        (b.task ? '<div class="source__task" data-lab="' + esc(b.id) + '-task"><p class="label">Вопрос к тексту</p><div class="prose">' + md(b.task.question) + '</div>' +
          '<div class="workspace"><label class="sr" for="' + id + '-t">Ваш ответ</label><textarea class="ruled" id="' + id + '-t" data-answer rows="3"></textarea>' +
          revealControls('Сверить', 'Ответил(а) устно — показать') + '</div>' +
          '<div class="source__answer" data-analysis tabindex="-1"><p class="label">Разбор</p>' + md(b.task.answer) + (b.task.answerNote ? '<p class="small">' + inline(b.task.answerNote) + '</p>' : '') +
          '<button class="btn btn--quiet" type="button" data-hide>Скрыть</button></div></div>' : '') +
        '</div>');
    }
  };

  /* --- Хронология --- */
  TYPES.timeline = {
    title: 'Историческая хронология',
    meta: {
      function: 'Показывает развитие понятия во времени; используется только там, где есть содержательная последовательность.',
      format: 'Хроника: крупные даты на полях, текст, подлинные документы как музейные экспонаты с подписью и правами.',
      fallback: 'Обычный упорядоченный список; изображения с альтернативным текстом.',
      mobile: 'Дата над текстом, изображения во всю ширину.',
      saves: '—',
      disciplines: ['law', 'politics', 'philosophy']
    },
    schema: block('timeline', {
      lead: S.md,
      events: { type: 'array', minItems: 2, items: { type: 'object', required: ['date', 'text'], properties: { date: S.line, title: S.line, text: S.md, media: S.mediaRef } } },
      conclusion: { type: 'object', properties: { title: S.line, body: S.md } }
    }, ['events']),
    render: function (b, ctx) {
      return section(b, ctx, 'Хронология',
        (b.lead ? '<div class="block__lead prose">' + md(b.lead) + '</div>' : '') +
        '<ol class="chronicle">' + b.events.map(function (e) {
          var fig = e.media ? figure(e.media, ctx, 'exhibit') : '';
          return '<li class="chronicle__item' + (fig ? ' has-media' : '') + '"><time>' + esc(e.date) + '</time><div class="chronicle__body">' +
            (e.title ? '<h3>' + inline(e.title) + '</h3>' : '') + md(e.text) + '</div>' + fig + '</li>';
        }).join('') + '</ol>' +
        (b.conclusion ? '<aside class="verdict"><p class="label">' + esc(b.conclusion.title || 'Вывод') + '</p>' + md(b.conclusion.body) + '</aside>' : ''));
    }
  };

  /* --- Сравнительный анализ --- */
  TYPES.comparison = {
    title: 'Сравнительный анализ',
    meta: {
      function: 'Сопоставление двух (или более) понятий, ситуаций или позиций по общим критериям.',
      format: 'Диптих: колонки-«створки» с общим критерием посередине строки.',
      fallback: 'Таблица с заголовками строк и столбцов.',
      mobile: 'Каждый критерий — отдельная карточка с подписями сторон.',
      saves: '—',
      disciplines: ['all']
    },
    schema: block('comparison', {
      lead: S.md,
      sides: { type: 'array', minItems: 2, maxItems: 4, items: { type: 'object', required: ['label'], properties: { label: S.line, sub: S.line, summary: S.md } } },
      criteria: { type: 'array', items: { type: 'object', required: ['label', 'values'], properties: { label: S.line, values: { type: 'array', items: S.md } } } },
      after: S.md
    }, ['sides']),
    render: function (b, ctx) {
      var sides = b.sides;
      var crit = b.criteria || [];
      return section(b, ctx, 'Сравнение',
        (b.lead ? '<div class="block__lead prose">' + md(b.lead) + '</div>' : '') +
        '<div class="diptych" style="--n:' + sides.length + '">' + sides.map(function (s, i) {
          return '<div class="diptych__leaf diptych__leaf--' + i + '"><h3>' + inline(s.label) + '</h3>' + (s.sub ? '<p class="diptych__sub">' + inline(s.sub) + '</p>' : '') + (s.summary ? md(s.summary) : '') + '</div>';
        }).join('') + '</div>' +
        (crit.length ? renderTable({ columns: ['Критерий'].concat(sides.map(function (s) { return s.label; })), rows: crit.map(function (c) { return { cells: [c.label].concat(c.values) }; }) }) : '') +
        (b.after ? '<div class="prose comparison__after">' + md(b.after) + '</div>' : ''));
    }
  };

  /* --- Карта понятий --- */
  TYPES['concept-map'] = {
    title: 'Карта понятий',
    meta: {
      function: 'Показывает связи понятий лекции; применяется, когда связи сами по себе — предмет понимания.',
      format: 'Схема на «бумаге»: узлы-подписи, тонкие связи; выбранный узел открывает словарную статью.',
      fallback: 'Кнопка «Показать списком» — те же связи текстом; без JavaScript — только список.',
      mobile: 'Список связей вместо схемы.',
      saves: '—',
      disciplines: ['all']
    },
    schema: block('concept-map', {
      lead: S.md,
      nodes: { type: 'array', minItems: 2, items: { type: 'object', required: ['id', 'label', 'x', 'y'], properties: { id: S.id, label: S.line, x: { type: 'number' }, y: { type: 'number' }, kind: { type: 'string', enum: ['key', 'now', 'plain'] }, text: S.md, media: S.mediaRef } } },
      edges: { type: 'array', items: { type: 'object', required: ['from', 'to'], properties: { from: S.id, to: S.id, label: S.line, kind: { type: 'string', enum: ['link', 'contrast'] } } } },
      start: S.id
    }, ['nodes', 'edges']),
    render: function (b, ctx) {
      var byId = {};
      b.nodes.forEach(function (n) { byId[n.id] = n; });
      var list = '<ul class="map__list" data-map-list>' + b.edges.map(function (e) {
        return '<li><b>' + inline(byId[e.from].label) + '</b> ' + (e.kind === 'contrast' ? '↔' : '→') + ' <b>' + inline(byId[e.to].label) + '</b>' + (e.label ? '<span>' + esc(e.label) + '</span>' : '') + '</li>';
      }).join('') + '</ul>';
      var data = esc(JSON.stringify({
        nodes: b.nodes.map(function (n) { return { id: n.id, label: plain(n.label), x: n.x, y: n.y, kind: n.kind || 'plain', html: md(n.text || ''), img: n.media && ctx.media(n.media) ? ctx.mediaBase + ctx.media(n.media).file : null }; }),
        edges: b.edges, start: b.start
      }));
      return section(b, ctx, 'Карта понятий',
        (b.lead ? '<div class="block__lead prose">' + md(b.lead) + '</div>' : '') +
        '<div class="map" data-map="' + data + '"><div class="map__tools"><button class="btn btn--quiet" type="button" data-map-mode aria-pressed="false">Показать списком</button></div>' +
        '<div class="map__stage" data-map-stage hidden></div>' + list +
        '<div class="map__entry" data-map-entry aria-live="polite"></div></div>');
    }
  };

  /* --- Лаборатория --- */
  TYPES.lab = {
    title: 'Лаборатория (юридическая, социологическая…)',
    meta: {
      function: 'Применение понятий к ситуации: ученик останавливает видео, решает задачу, сохраняет ответ и сверяет его с авторским разбором.',
      format: 'Бланк задания на бумаге с полями: «образцы» для сравнения, журнал ответа «различие → вопрос», разбор под чертой.',
      fallback: 'Без JavaScript — разбор под заданием; журнал — обычные поля формы с подписями.',
      mobile: 'Образцы друг под другом; строки журнала — пары полей; таблица разбора — карточки.',
      saves: 'Все поля журнала, факт открытия разбора и способ (ответ / тетрадь).',
      disciplines: ['law', 'sociology']
    },
    schema: block('lab', {
      taskId: { type: 'string', pattern: '^[A-Z]{3,4}-\\d{1,2}(-\\d{1,2})?-LAB-\\d{1,2}$' },
      label: S.line, number: { type: 'number' }, duration: S.line,
      situation: S.md,
      specimens: { type: 'array', items: { type: 'object', required: ['label', 'value'], properties: { label: S.line, value: S.line, text: S.md } } },
      task: S.md,
      answer: { type: 'object', required: ['mode'], properties: { mode: { type: 'string', enum: ['text', 'journal'] }, columns: { type: 'array', items: S.line }, rows: { type: 'number' }, optionalFrom: { type: 'number' }, placeholders: { type: 'array', items: S.line } } },
      analysis: RICH
    }, ['taskId', 'situation', 'task', 'analysis']),
    render: function (b, ctx) {
      var id = domId(b.id);
      var a = b.answer || { mode: 'text' };
      var work;
      if (a.mode === 'journal') {
        var cols = a.columns || ['Ответ'];
        var rows = [];
        for (var r = 1; r <= (a.rows || 3); r++) {
          var opt = a.optionalFrom && r >= a.optionalFrom;
          rows.push('<div class="journal__row"><span class="journal__n">' + r + '</span>' + cols.map(function (c, ci) {
            var ph = r === 1 && a.placeholders && a.placeholders[ci] ? a.placeholders[ci] : (opt && ci === 0 ? 'по желанию' : '');
            return '<input data-answer aria-label="' + esc(c + ' ' + r + (opt ? ' (по желанию)' : '')) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>';
          }).join('') + '</div>');
        }
        work = '<div class="journal" role="group" aria-label="Журнал ответа" style="--cols:' + cols.length + '"><div class="journal__row journal__head" aria-hidden="true"><span>№</span>' + cols.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div>' + rows.join('') + '</div>';
      } else {
        work = '<label class="label" for="' + id + '-a">Ваш ответ</label><textarea class="ruled" id="' + id + '-a" data-answer rows="6"></textarea>';
      }
      var label = (b.label || ctx.course.labTitle) + (b.number ? ' № ' + b.number : '');
      return '<section class="block block--lab' + variantClass(b) + '" id="' + id + '" data-block="' + esc(b.id) + '" data-block-type="lab" aria-labelledby="' + id + '-title"><div class="wrap">' + reviewFlags(b) +
        '<article class="lab" data-lab="' + esc(b.taskId) + '">' +
        '<header class="lab__head"><div><p class="lab__eyebrow">' + esc(label) + '</p><h2 class="lab__title" id="' + id + '-title">' + inline(b.title) + '</h2></div>' +
        (b.duration ? '<p class="stamp">Остановите видео · <b>' + esc(b.duration) + '</b></p>' : '') +
        (ctx.deco ? '<span class="lab__seal" aria-hidden="true">' + ctx.deco('lab-seal', b) + '</span>' : '') + '</header>' +
        '<div class="lab__body">' +
        '<div><p class="label">Ситуация</p><div class="prose case">' + md(b.situation) + '</div></div>' +
        (b.specimens ? '<div class="specimens">' + b.specimens.map(function (s, i) {
          return (i ? '<span class="vs" aria-hidden="true">и</span>' : '') + '<div class="specimen specimen--' + i + '"><p class="label">' + inline(s.label) + '</p><p class="specimen__v">' + inline(s.value) + '</p>' + (s.text ? md(s.text) : '') + '</div>';
        }).join('') + '</div>' : '') +
        '<div><p class="label">Задание</p><div class="prose task">' + md(b.task) + '</div></div>' +
        '<div class="workspace">' + work + revealControls('Сравнить с авторским разбором', 'Ответ в тетради — показать разбор') + '</div>' +
        '</div>' +
        '<section class="analysis" data-analysis tabindex="-1" aria-labelledby="' + id + '-an"><h3 id="' + id + '-an">Авторский <em>разбор</em></h3>' +
        (function () {
          var idx = richIndex(b.analysis);
          return idx.length > 2 ? '<nav class="an-index" aria-label="Структура разбора"><span class="label">В разборе</span><ol>' + idx.map(function (x) {
            return '<li><a href="#' + id + '-an-' + x.i + '">' + (x.n ? '<b>' + esc(x.n) + '</b> ' : '') + inline(x.title) + '</a></li>';
          }).join('') + '</ol></nav>' : '';
        })() +
        renderRich(b.analysis, id + '-an', ctx) +
        '<button class="btn" type="button" data-hide>Скрыть разбор</button></section>' +
        '</article></div></section>';
    }
  };

  /* --- Философский мысленный эксперимент (схема; в лекции 1.1 не используется) --- */
  TYPES['thought-experiment'] = {
    title: 'Мысленный эксперимент',
    meta: {
      function: 'Философская проблема через вымышленный сценарий: условия → вопрос → позиция ученика → аргументы позиций → комментарий автора.',
      format: 'Сцена-допущение («Представьте, что…») с изменяемыми условиями; позиции как реплики спорящих, а не карточки.',
      fallback: 'Все условия и позиции показаны подряд; выбор позиции — обычные переключатели.',
      mobile: 'Условия — пошаговая лента; позиции друг под другом.',
      saves: 'Выбранная позиция, обоснование, факт открытия комментария.',
      disciplines: ['philosophy']
    },
    schema: block('thought-experiment', {
      scenario: S.md,
      variations: { type: 'array', items: { type: 'object', required: ['label', 'text'], properties: { label: S.line, text: S.md } } },
      question: S.md,
      positions: { type: 'array', minItems: 2, items: { type: 'object', required: ['id', 'label', 'argument'], properties: { id: S.id, label: S.line, argument: S.md, thinker: S.line } } },
      commentary: RICH
    }, ['scenario', 'question', 'positions', 'commentary']),
    render: function (b, ctx) {
      var id = domId(b.id);
      return section(b, ctx, 'Мысленный эксперимент',
        '<div class="thought" data-lab="' + esc(b.id) + '"><div class="thought__scene">' + md(b.scenario) + '</div>' +
        (b.variations ? '<ol class="thought__vars">' + b.variations.map(function (v) { return '<li><b>' + inline(v.label) + '</b>' + md(v.text) + '</li>'; }).join('') + '</ol>' : '') +
        '<div class="thought__q">' + md(b.question) + '</div>' +
        '<fieldset class="thought__pos"><legend class="label">Ваша позиция</legend>' + b.positions.map(function (p) {
          return '<label><input type="radio" name="' + id + '-pos" value="' + esc(p.id) + '" data-answer-choice> ' + inline(p.label) + '</label>';
        }).join('') + '</fieldset>' +
        '<div class="workspace"><label class="label" for="' + id + '-w">Обоснование</label><textarea class="ruled" id="' + id + '-w" data-answer rows="4"></textarea>' +
        revealControls('Сравнить с позициями', 'Обсудили устно — показать') + '</div>' +
        '<div class="thought__debate" data-analysis tabindex="-1">' + b.positions.map(function (p) {
          return '<blockquote class="voice"><p class="voice__who">' + inline(p.label) + (p.thinker ? ' · ' + esc(p.thinker) : '') + '</p>' + md(p.argument) + '</blockquote>';
        }).join('') + renderRich(b.commentary) + '<button class="btn btn--quiet" type="button" data-hide>Скрыть</button></div></div>');
    }
  };

  /* --- Ключевые понятия --- */
  TYPES.concepts = {
    title: 'Ключевые понятия (глоссарий)',
    meta: {
      function: 'Точные формулировки для конспекта и повторения.',
      format: 'Словарные статьи в две колонки: термин, оригинал курсивом, определение, источник на полях.',
      fallback: 'Список определений (dl).',
      mobile: 'Одна колонка.',
      saves: '—',
      disciplines: ['all']
    },
    schema: block('concepts', { items: { type: 'array', minItems: 1, items: { type: 'object', required: ['term', 'definition'], properties: { id: S.id, term: S.line, original: S.line, definition: S.md, note: S.md } } } }, ['items']),
    render: function (b, ctx) {
      return section(b, ctx, 'Глоссарий', '<dl class="glossary">' + b.items.map(function (c) {
        return '<div class="entry"' + (c.id ? ' id="term-' + domId(c.id) + '"' : '') + '><dt>' + inline(c.term) + (c.original ? ' <i>' + inline(c.original) + '</i>' : '') + '</dt><dd>' + inline(c.definition) +
          (c.note ? '<small>' + inline(c.note) + '</small>' : '') + '</dd></div>';
      }).join('') + '</dl>');
    }
  };

  /* --- Тезисы для конспекта --- */
  TYPES.takeaways = {
    title: 'Тезисы для конспекта',
    meta: {
      function: 'Фиксация главных выводов занятия.',
      format: 'Нумерованные тезисы со знаком § крупным шрифтом с засечками.',
      fallback: 'Нумерованный список.',
      mobile: 'Знак над текстом.',
      saves: '—',
      disciplines: ['all']
    },
    schema: block('takeaways', { items: { type: 'array', minItems: 1, items: S.md } }, ['items']),
    render: function (b, ctx) {
      return section(b, ctx, 'Конспект', '<ol class="theses">' + b.items.map(function (t) { return '<li><span>' + inline(t) + '</span></li>'; }).join('') + '</ol>');
    }
  };

  /* --- Самопроверка (рефлексия) --- */
  TYPES['self-check'] = {
    title: 'Самопроверка результатов',
    meta: {
      function: 'Рефлексия после занятия: ученик оценивает каждый результат по шкале и видит, к чему вернуться.',
      format: 'Шкала из трёх делений у каждого результата; итог — какие разделы стоит перечитать.',
      fallback: 'Обычные переключатели (radio) с подписями.',
      mobile: 'Шкала под формулировкой.',
      saves: 'Оценка по каждому результату.',
      disciplines: ['all']
    },
    schema: block('self-check', {
      outcomes: S.id,
      scale: { type: 'array', minItems: 2, items: S.line },
      revisit: { type: 'array', items: { type: 'object', required: ['outcome', 'block'], properties: { outcome: { type: 'number' }, block: S.id } } }
    }, ['outcomes', 'scale']),
    render: function (b, ctx) {
      var src = ctx.block(b.outcomes);
      if (!src) return '';
      var id = domId(b.id);
      var revisit = {};
      (b.revisit || []).forEach(function (r) { (revisit[r.outcome] = revisit[r.outcome] || []).push(r.block); });
      return section(b, ctx, 'Самопроверка', '<ol class="selfcheck" data-selfcheck="' + esc(b.id) + '">' + src.items.map(function (o, i) {
        var links = (revisit[i + 1] || []).map(function (bid) { var t = ctx.block(bid); return t ? '<a href="#' + domId(bid) + '">' + inline(t.title || bid) + '</a>' : ''; }).filter(Boolean).join(', ');
        return '<li><fieldset><legend>' + inline(o) + '</legend><div class="scale">' + b.scale.map(function (s, si) {
          return '<label><input type="radio" name="' + id + '-' + i + '" value="' + si + '"><span>' + esc(s) + '</span></label>';
        }).join('') + '</div>' + (links ? '<p class="selfcheck__back" data-back>Вернуться: ' + links + '</p>' : '') + '</fieldset></li>';
      }).join('') + '</ol><p class="selfcheck__sum" data-selfcheck-sum aria-live="polite"></p>');
    }
  };

  /* --- Свободный текст --- */
  TYPES.text = {
    title: 'Текст',
    meta: { function: 'Объяснение, связка между блоками.', format: 'Колонка для чтения 60–70 знаков, выноски на полях.', fallback: '—', mobile: 'Выноски под текстом.', saves: '—', disciplines: ['all'] },
    schema: block('text', { kicker: S.line, body: S.md, aside: S.md }, ['body']),
    render: function (b, ctx) {
      return section(b, ctx, b.kicker || 'Текст', '<div class="textcol"><div class="prose">' + md(b.body) + '</div>' + (b.aside ? '<aside class="margin">' + md(b.aside) + '</aside>' : '') + '</div>');
    }
  };


  /* --- Часть лекции (разворот) --- */
  TYPES.part = {
    title: 'Часть лекции (разворот)',
    meta: {
      function: 'Делит лекцию на смысловые части и задаёт ритм: вопрос → исследование → практика → итоги.',
      format: 'Журнальный разворот: римская цифра, название части крупным шрифтом, короткое пояснение.',
      fallback: 'Обычный заголовок второго уровня.',
      mobile: 'Цифра над названием, уменьшенный кегль.',
      saves: '—',
      disciplines: ['all']
    },
    schema: block('part', { numeral: S.line, summary: S.md }, ['title']),
    render: function (b, ctx) {
      var pi = ctx.part(b);
      var d = ctx.deco || function () { return ''; };
      var vig = d('part', b, pi);
      return '<section class="part' + (vig ? ' has-vignette' : '') + variantClass(b) + '" id="' + domId(b.id) + '" data-block="' + esc(b.id) + '" data-block-type="part" data-toc="part" data-rise aria-labelledby="' + domId(b.id) + '-title"><div class="wrap">' +
        reviewFlags(b) +
        '<p class="part__numeral" aria-hidden="true">' + esc(b.numeral || '') + '</p>' +
        '<h2 class="part__title" id="' + domId(b.id) + '-title"><span class="part__t">' + inline(b.title) + d('title-underline', b) + '</span></h2>' +
        (b.summary ? '<div class="part__summary">' + md(b.summary) + '</div>' : '') +
        (vig ? '<div class="part__vignette" aria-hidden="true">' + vig + '</div>' : '') + '</div></section>';
    }
  };

  /* --- Нормативный источник (право) --- */
  TYPES.norm = {
    title: 'Нормативный источник',
    meta: {
      function: 'Работа с текстом нормы: ученик читает статью, находит элементы нормы и применяет её к казусу.',
      format: 'Выписка из кодекса: реквизиты акта на полях, текст статьи с нумерацией пунктов, выделения автора — маркером, вопросы к норме.',
      fallback: 'Текст статьи и вопросы подряд.',
      mobile: 'Реквизиты над текстом.',
      saves: 'Ответы на вопросы к норме.',
      disciplines: ['law']
    },
    schema: block('norm', {
      act: S.line, article: S.line, edition: S.line, url: { type: 'string' },
      clauses: { type: 'array', minItems: 1, items: { type: 'object', required: ['text'], properties: { n: S.line, text: S.md } } },
      questions: { type: 'array', items: S.md }
    }, ['act', 'article', 'clauses']),
    render: function (b, ctx) {
      return section(b, ctx, 'Норма', '<div class="norm"><div class="norm__req"><p class="norm__act">' + inline(b.act) + '</p><p class="norm__art">' + inline(b.article) + '</p>' +
        (b.edition ? '<p class="small">' + inline(b.edition) + '</p>' : '') + (b.url ? '<p class="small"><a href="' + esc(b.url) + '">Текст акта</a></p>' : '') + '</div>' +
        '<ol class="norm__text">' + b.clauses.map(function (c) { return '<li>' + (c.n ? '<span class="norm__n">' + esc(c.n) + '</span>' : '') + md(c.text) + '</li>'; }).join('') + '</ol>' +
        (b.questions ? '<div class="norm__q"><p class="label">Вопросы к норме</p><ol>' + b.questions.map(function (q) { return '<li>' + inline(q) + '</li>'; }).join('') + '</ol></div>' : '') + '</div>');
    }
  };

  /* --- График / модель (экономика, социология) --- */
  TYPES.model = {
    title: 'График и модель',
    meta: {
      function: 'Наглядная модель или данные: ученик меняет параметры и наблюдает, как меняется результат; формулирует закономерность.',
      format: 'Лист «миллиметровки»: график, параметры-ползунки на полях, значения моноширинными цифрами, вопрос-наблюдение.',
      fallback: 'Таблица значений под графиком; параметры — числовые поля.',
      mobile: 'График во всю ширину, ползунки под ним.',
      saves: 'Последние значения параметров и вывод ученика.',
      disciplines: ['economics', 'sociology', 'politics']
    },
    schema: block('model', {
      lead: S.md, demo: { type: 'boolean', description: 'Демонстрационные данные' },
      x: { type: 'object', required: ['label', 'from', 'to'], properties: { label: S.line, from: { type: 'number' }, to: { type: 'number' }, step: { type: 'number' } } },
      y: { type: 'object', required: ['label'], properties: { label: S.line, min: { type: 'number' }, max: { type: 'number' } } },
      params: { type: 'array', items: { type: 'object', required: ['id', 'label', 'min', 'max', 'value'], properties: { id: { type: 'string', pattern: '^[a-z]$' }, label: S.line, min: { type: 'number' }, max: { type: 'number' }, step: { type: 'number' }, value: { type: 'number' } } } },
      series: { type: 'array', minItems: 1, items: { type: 'object', required: ['label', 'formula'], properties: { label: S.line, formula: { type: 'string', pattern: '^[0-9a-z+\\-*/(). ]+$' } } } },
      question: S.md
    }, ['x', 'y', 'series']),
    render: function (b, ctx) {
      var id = domId(b.id);
      var data = esc(JSON.stringify({ x: b.x, y: b.y, params: b.params || [], series: b.series }));
      return section(b, ctx, 'Модель', (b.lead ? '<div class="block__lead prose">' + md(b.lead) + '</div>' : '') +
        '<div class="model" data-model="' + data + '" data-lab="' + esc(b.id) + '">' + (b.demo ? '<p class="demo-tag">Демонстрационные данные — не учебное содержание</p>' : '') +
        '<div class="model__plot" data-model-plot role="img" aria-label="' + esc(plain(b.y.label) + ' в зависимости от ' + plain(b.x.label)) + '">' + modelSVG(b, initial(b)) + '</div>' +
        '<div class="model__params">' + (b.params || []).map(function (p) {
          return '<label class="model__param"><span>' + inline(p.label) + ' <output data-out="' + esc(p.id) + '">' + p.value + '</output></span><input type="range" data-param="' + esc(p.id) + '" min="' + p.min + '" max="' + p.max + '" step="' + (p.step || 1) + '" value="' + p.value + '"></label>';
        }).join('') + '</div>' +
        '<details class="model__table"><summary>Таблица значений</summary><div data-model-table>' + modelTable(b, initial(b)) + '</div></details>' +
        (b.question ? '<div class="workspace"><label class="label" for="' + id + '-a">' + 'Что вы заметили?' + '</label><div class="prose">' + md(b.question) + '</div><textarea class="ruled" id="' + id + '-a" data-answer rows="3"></textarea></div>' : '') + '</div>');
    }
  };


  /* ---------- Модель: вычисление и график (общие для сборки и браузера) ---------- */
  function evalFormula(formula, vars) {
    if (!/^[0-9a-z+\-*/(). ]+$/.test(formula)) throw new Error('Недопустимая формула: ' + formula);
    var names = Object.keys(vars);
    names.forEach(function (n) { if (!/^[a-z]$/.test(n)) throw new Error('Недопустимая переменная: ' + n); });
    if (/[a-z]{2,}/.test(formula)) throw new Error('В формуле допустимы только однобуквенные переменные: ' + formula);
    /* eslint-disable-next-line no-new-func */
    return Function.apply(null, names.concat('return (' + formula + ');')).apply(null, names.map(function (n) { return vars[n]; }));
  }

  function modelPoints(d, values) {
    var step = d.x.step || (d.x.to - d.x.from) / 10;
    var out = d.series.map(function () { return []; });
    for (var x = d.x.from; x <= d.x.to + 1e-9; x += step) {
      var vars = { x: Math.round(x * 1000) / 1000 };
      (d.params || []).forEach(function (p) { vars[p.id] = values[p.id]; });
      d.series.forEach(function (s, i) { out[i].push([vars.x, evalFormula(s.formula, vars)]); });
    }
    return out;
  }

  function modelSVG(d, values) {
    var pts = modelPoints(d, values);
    var W = 600, H = 340, L = 54, B = 40, T = 16, R = 16;
    var ymin = d.y.min !== undefined ? d.y.min : Math.min.apply(null, [].concat.apply([], pts).map(function (p) { return p[1]; }));
    var ymax = d.y.max !== undefined ? d.y.max : Math.max.apply(null, [].concat.apply([], pts).map(function (p) { return p[1]; }));
    var sx = function (x) { return L + (x - d.x.from) / (d.x.to - d.x.from) * (W - L - R); };
    var sy = function (y) { return H - B - (y - ymin) / ((ymax - ymin) || 1) * (H - B - T); };
    var grid = '';
    for (var i = 0; i <= 5; i++) {
      var gy = T + i * (H - B - T) / 5, gx = L + i * (W - L - R) / 5;
      var vy = ymax - i * (ymax - ymin) / 5, vx = d.x.from + i * (d.x.to - d.x.from) / 5;
      grid += '<line class="g" x1="' + L + '" x2="' + (W - R) + '" y1="' + gy + '" y2="' + gy + '"/><text class="t" x="' + (L - 8) + '" y="' + (gy + 4) + '" text-anchor="end">' + Math.round(vy * 10) / 10 + '</text>' +
        '<line class="g" y1="' + T + '" y2="' + (H - B) + '" x1="' + gx + '" x2="' + gx + '"/><text class="t" y="' + (H - B + 18) + '" x="' + gx + '" text-anchor="middle">' + Math.round(vx * 10) / 10 + '</text>';
    }
    var lines = pts.map(function (ser, si) {
      return '<polyline class="s s' + si + '" points="' + ser.map(function (p) { return sx(p[0]).toFixed(1) + ',' + sy(Math.max(ymin, Math.min(ymax, p[1]))).toFixed(1); }).join(' ') + '"/>';
    }).join('');
    var legend = d.series.map(function (s, si) { return '<span class="lg lg' + si + '">' + esc(s.label) + '</span>'; }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + grid +
      '<text class="ax" x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end">' + esc(d.x.label) + '</text><text class="ax" x="' + (L) + '" y="' + (T - 4) + '">' + esc(d.y.label) + '</text>' + lines + '</svg><p class="model__legend">' + legend + '</p>';
  }

  function modelTable(d, values) {
    var pts = modelPoints(d, values);
    return '<table><caption>Значения</caption><thead><tr><th scope="col">' + esc(d.x.label) + '</th>' + d.series.map(function (s) { return '<th scope="col">' + esc(s.label) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      pts[0].map(function (p, i) { return '<tr><th scope="row">' + p[0] + '</th>' + pts.map(function (ser) { return '<td>' + Math.round(ser[i][1] * 100) / 100 + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
  }

  function initial(b) { var v = {}; (b.params || []).forEach(function (p) { v[p.id] = p.value; }); return v; }

  /* --- Интеллектуальная ловушка --- */
  TYPES.trap = {
    title: 'Интеллектуальная ловушка',
    meta: {
      function: 'Правдоподобное, но неверное утверждение: ученик решает «верно / неверно» и обосновывает, затем видит разбор.',
      format: 'Утверждение крупно, в кавычках и с пометкой «проверьте»; после ответа — вердикт штампом и объяснение.',
      fallback: 'Утверждение, вердикт и объяснение подряд.',
      mobile: 'Кнопки «верно / неверно» во всю ширину.',
      saves: 'Выбор ученика, обоснование.',
      disciplines: ['all']
    },
    schema: block('trap', { claim: S.md, verdict: { type: 'string', enum: ['true', 'false', 'partly'] }, explanation: RICH }, ['claim', 'verdict', 'explanation']),
    render: function (b, ctx) {
      var id = domId(b.id);
      var V = { 'true': 'Верно', 'false': 'Неверно', partly: 'Отчасти верно' };
      return section(b, ctx, 'Ловушка', '<div class="trap" data-lab="' + esc(b.id) + '"><blockquote class="trap__claim">' + md(b.claim) + '</blockquote>' +
        '<fieldset class="trap__choice"><legend class="label">Ваше решение</legend>' + ['true', 'false', 'partly'].map(function (v) {
          return '<label><input type="radio" name="' + id + '-v" value="' + v + '" data-answer-choice><span>' + V[v] + '</span></label>';
        }).join('') + '</fieldset>' +
        '<div class="workspace"><label class="label" for="' + id + '-w">Почему</label><textarea class="ruled" id="' + id + '-w" data-answer rows="3"></textarea>' +
        revealControls('Проверить', 'Решил(а) устно — проверить') + '</div>' +
        '<div class="trap__answer" data-analysis tabindex="-1"><p class="trap__stamp trap__stamp--' + b.verdict + '">' + V[b.verdict] + '</p>' + renderRich(b.explanation) +
        '<button class="btn btn--quiet" type="button" data-hide>Скрыть</button></div></div>');
    }
  };

  /* ================= Дисциплины и сценарии занятий ================= */

  /**
   * Профили дисциплин: общая идентичность школы + собственный акцент, знак и
   * «характерные» компоненты. Профиль задаётся курсом (course.discipline) и
   * влияет только на оформление и подсказки автору, но не ограничивает выбор блоков.
   */
  var DISCIPLINES = {
    law: { title: 'Право', mark: '§', accent: '#6046e0', motif: 'бланк с полями, параграфы, нормы', signature: ['lab', 'norm', 'comparison', 'trap'] },
    philosophy: { title: 'Философия', mark: '?', accent: '#2f4bb3', motif: 'диалог голосов, курсив, проблемный вопрос', signature: ['thought-experiment', 'source', 'comparison', 'hypothesis'] },
    economics: { title: 'Экономика', mark: '∂', accent: '#1f7a5a', motif: 'миллиметровка, графики, моноширинные цифры', signature: ['model', 'comparison', 'trap', 'self-check'] },
    sociology: { title: 'Социология', mark: '%', accent: '#a04a7a', motif: 'выборка, анкета, распределения', signature: ['model', 'hypothesis', 'source', 'comparison'] },
    politics: { title: 'Политология', mark: '⚖', accent: '#b4532a', motif: 'позиции акторов, институты, документы', signature: ['source', 'comparison', 'timeline', 'concept-map'] }
  };

  /**
   * Рекомендованные сценарии занятия: подсказка автору в CMS, а не обязательный шаблон.
   * Автор может удалить, переставить или заменить любой шаг.
   */
  var PATTERNS = [
    { id: 'case', title: 'Казус и квалификация', disciplines: ['law'], steps: ['video', 'hypothesis', 'norm', 'lab', 'trap', 'concepts', 'self-check'] },
    { id: 'term-history', title: 'История понятия', disciplines: ['law', 'politics', 'philosophy'], steps: ['video', 'hypothesis', 'source', 'timeline', 'concept-map', 'takeaways'] },
    { id: 'problem', title: 'Философская проблема', disciplines: ['philosophy'], steps: ['part', 'hypothesis', 'thought-experiment', 'source', 'comparison', 'self-check'] },
    { id: 'model', title: 'Модель и данные', disciplines: ['economics', 'sociology'], steps: ['video', 'hypothesis', 'model', 'trap', 'concepts', 'self-check'] }
  ];

  /* ================= Лекция ================= */

  var LECTURE_SCHEMA = {
    type: 'object',
    additionalProperties: false,
    required: ['schemaVersion', 'id', 'course', 'number', 'status', 'title', 'blocks'],
    properties: {
      schemaVersion: { type: 'number', enum: [2] },
      id: { type: 'string', pattern: '^[A-Z]{3,4}-\\d{1,2}(-\\d{1,2})?$' },
      course: { type: 'string', pattern: '^[A-Z]{3,4}$' },
      number: { type: 'string', pattern: '^\\d{1,2}(\\.\\d{1,2})?$' },
      status: { type: 'string', enum: ['published', 'draft'] },
      title: S.line,
      lead: S.md,
      cover: S.mediaRef,
      byline: S.line,
      blocks: { type: 'array', minItems: 1, items: { type: 'object', required: ['id', 'type'], properties: { id: S.id, type: { type: 'string' } } } }
    }
  };

  var MEDIA_SCHEMA = {
    type: 'object',
    additionalProperties: false,
    required: ['file', 'status'],
    properties: {
      file: { type: 'string' }, alt: { type: 'string' }, caption: S.md, credit: { type: 'string' },
      license: { type: 'string' }, licenseUrl: { type: 'string' }, sourceUrl: { type: 'string' },
      status: { type: 'string', enum: ['verified', 'unverified'] }, width: { type: 'number' }, height: { type: 'number' }, note: { type: 'string' }
    }
  };

  /* ================= Проверка по схеме ================= */

  function check(schema, value, path, errors) {
    var t = schema.type;
    var actual = Array.isArray(value) ? 'array' : typeof value;
    if (t && t !== actual) { errors.push(path + ': ожидается ' + t + ', получено ' + actual); return; }
    if (schema.enum && schema.enum.indexOf(value) === -1) errors.push(path + ': допустимо ' + schema.enum.join(', '));
    if (schema.pattern && typeof value === 'string' && !new RegExp(schema.pattern).test(value)) errors.push(path + ': не соответствует шаблону ' + schema.pattern);
    if (schema.maxLength && typeof value === 'string' && value.length > schema.maxLength) errors.push(path + ': длиннее ' + schema.maxLength + ' символов');
    if (t === 'array') {
      if (schema.minItems && value.length < schema.minItems) errors.push(path + ': минимум ' + schema.minItems + ' элемент(а)');
      if (schema.maxItems && value.length > schema.maxItems) errors.push(path + ': максимум ' + schema.maxItems);
      if (schema.items) value.forEach(function (v, i) { check(schema.items, v, path + '[' + i + ']', errors); });
    }
    if (t === 'object') {
      (schema.required || []).forEach(function (k) { if (value[k] === undefined || value[k] === '') errors.push(path + '.' + k + ': обязательное поле'); });
      Object.keys(value).forEach(function (k) {
        if (schema.properties && schema.properties[k]) check(schema.properties[k], value[k], path + '.' + k, errors);
        else if (schema.additionalProperties === false) errors.push(path + '.' + k + ': неизвестное поле');
      });
    }
  }

  function validate(lecture, media) {
    var errors = [];
    var warnings = [];
    check(LECTURE_SCHEMA, lecture, 'lecture', errors);
    var ids = {};
    (lecture.blocks || []).forEach(function (b, i) {
      var at = 'blocks[' + i + '] (' + b.id + ')';
      if (ids[b.id]) errors.push(at + ': повторный id');
      ids[b.id] = true;
      var T = TYPES[b.type];
      if (!T) { errors.push(at + ': неизвестный тип ' + b.type); return; }
      check(T.schema, b, at, errors);
    });
    Object.keys(media || {}).forEach(function (k) {
      check(MEDIA_SCHEMA, media[k], 'media.' + k, errors);
      if (media[k].status !== 'verified') warnings.push('media.' + k + ': права не подтверждены — изображение не выводится');
    });
    return { errors: errors, warnings: warnings };
  }

  /** JSON Schema для внешних систем (CMS, Supabase): лекция с блоками-вариантами. */
  function jsonSchema() {
    var lecture = JSON.parse(JSON.stringify(LECTURE_SCHEMA));
    lecture.$schema = 'https://json-schema.org/draft/2020-12/schema';
    lecture.title = 'Лекция Школы философии и социальных наук (schemaVersion 2)';
    lecture.properties.blocks = { type: 'array', minItems: 1, items: { oneOf: Object.keys(TYPES).map(function (k) { return Object.assign({ title: TYPES[k].title }, TYPES[k].schema); }) } };
    return { lecture: lecture, media: Object.assign({ $schema: 'https://json-schema.org/draft/2020-12/schema', title: 'Изображение медиатеки' }, MEDIA_SCHEMA) };
  }

  /* ================= Сборка страницы ================= */

  function context(lecture, media, opts) {
    var n = 0;
    var parts = 0;
    var blocks = {};
    lecture.blocks.forEach(function (b) { blocks[b.id] = b; });
    return {
      lecture: lecture,
      course: opts.course,
      mediaBase: opts.mediaBase || '',
      counter: function () { return ++n; },
      part: function () { return parts++; },
      deco: opts.deco || null,
      block: function (id) { return blocks[id]; },
      media: function (id) {
        var m = id && media[id];
        return m && m.status === 'verified' ? m : null;
      }
    };
  }

  function renderBlocks(lecture, media, opts) {
    var ctx = context(lecture, media, opts);
    return lecture.blocks.map(function (b) { return TYPES[b.type].render(b, ctx); }).join('\n');
  }

  return {
    STORAGE_PREFIX: STORAGE_PREFIX,
    TYPES: TYPES,
    DISCIPLINES: DISCIPLINES,
    PATTERNS: PATTERNS,
    REVIEW_LABEL: REVIEW_LABEL,
    richIndex: richIndex,
    modelSVG: modelSVG,
    modelTable: modelTable,
    LECTURE_SCHEMA: LECTURE_SCHEMA,
    MEDIA_SCHEMA: MEDIA_SCHEMA,
    validate: validate,
    jsonSchema: jsonSchema,
    renderBlocks: renderBlocks,
    context: context,
    md: md,
    inline: inline,
    esc: esc,
    plain: plain,
    figure: figure,
    credit: credit,
    videoSources: videoSources
  };
});
