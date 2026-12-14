/**
 * Интерактивный учебник — типы блоков главы (прототип эталонной главы).
 *
 * Перенесены из учебника «Гражданское право» (prototypes/school/book/blocks/book-blocks.js)
 * без изменения отрисовки; регистрируются в едином реестре LRN.blocks (family: 'book')
 * через LRN.book.add. В браузере модуль доступен как LRN.book.chapter.
 *
 *   prose        — авторский текст параграфа: разделы, маргиналии (источник, оговорка,
 *                  для олимпиады, видео, термин, вывод), эпиграф;
 *   sort         — раскладка ситуаций по собственному критерию (гипотеза и её пересмотр);
 *   toc-compare  — сличение оглавлений документов: отметить, наблюдать, сопоставить;
 *   simulation   — модель «лицо × правовое действие × эпоха» с прогнозом и таблицей;
 *   facsimile    — документ под лупой: изображение, метки, транскрипция, этикетка;
 *   explain      — объяснить своими словами или вспомнить без подсказки, затем сопоставить;
 *   cases        — перенос: короткие ситуации, решение с обоснованием и разбор.
 *
 * Все поля — данные (Markdown в текстовых полях); отрисовка — чистые функции.
 * Поведение в браузере — js/learn/book/chapter-behaviors.js. Без JavaScript всё содержание читается.
 */
(function (root, factory) {
  var ILDS = typeof module === 'object' && module.exports ? require('./components.js') : root.LRN.book;
  var api = factory(ILDS);
  ILDS.chapter = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis, function (ILDS) {
  'use strict';

  var esc = ILDS.esc, md = ILDS.md, inline = ILDS.inline, plain = ILDS.plain;  // общие LRN.md / LRN.inline с контекстом блока
  function domId(v) { return String(v).toLowerCase().replace(/[^a-z0-9-]+/g, '-'); }
  function json(v) { return esc(JSON.stringify(v)); }

  /* ---------- Схемы ---------- */
  var S = {
    id: { type: 'string', pattern: '^[a-z][a-z0-9-]*$' },
    md: { type: 'string', format: 'markdown' },
    line: { type: 'string', maxLength: 240 },
    mediaRef: { type: 'string', pattern: '^[a-z0-9-]+$' }
  };
  var REVIEW = {
    type: 'array',
    items: { type: 'object', required: ['status', 'fields'], properties: {
      status: { type: 'string', enum: ['approved', 'verbatim', 'adapted', 'proposed'] },
      fields: { type: 'array', items: { type: 'string' } }, source: { type: 'string' }, note: { type: 'string' }
    } }
  };
  /** Паспорт элемента: какую операцию совершает ученик, какое знание приобретает, почему так (политика, п. 1). Хранится в главе. */
  var PASSPORT = {
    type: 'object', required: ['operation', 'knowledge', 'why'], additionalProperties: false,
    properties: { model: S.line, operation: S.md, knowledge: S.md, why: S.md },
    description: 'Паспорт интерактивного элемента — для автора и режима согласования; ученику не показывается'
  };
  function block(type, props, required) {
    var p = { id: S.id, type: { type: 'string', enum: [type] }, title: S.line, kicker: S.line, variant: { type: 'string', enum: ['default', 'wide', 'band', 'quiet'] }, review: REVIEW };
    Object.keys(props).forEach(function (k) { p[k] = props[k]; });
    return { type: 'object', required: ['id', 'type'].concat(required || []), properties: p, additionalProperties: false };
  }

  /* ---------- Общие фрагменты отрисовки ---------- */
  var REVIEW_LABEL = ILDS.REVIEW_LABEL;
  function reviewFlags(b, ctx) {
    if (ctx && ctx.public) return '';
    var items = (b.review || []).filter(function (r) { return r.status === 'proposed' || r.status === 'adapted'; });
    if (!items.length) return '';
    return '<ul class="review" aria-label="Происхождение текста">' + items.map(function (r) {
      return '<li class="review--' + r.status + '"><b>' + esc(REVIEW_LABEL[r.status]) + '</b>: ' + r.fields.map(function (f) { return '<code>' + esc(f) + '</code>'; }).join(', ') +
        (r.source ? ' · ' + esc(r.source) : '') + (r.note ? ' · ' + esc(r.note) : '') + '</li>';
    }).join('') + '</ul>';
  }
  function head(b, ctx, kicker) {
    var d = ctx.deco || function () { return ''; };
    return '<header class="block__head"><p class="block__kicker"><span class="block__n">' + esc(ctx.para || '') + '</span>' + d('kicker', b) + esc(b.kicker || kicker) + '</p>' +
      (b.title ? '<h2 class="block__title" id="' + domId(b.id) + '-title">' + inline(b.title) + '</h2>' : '') + '</header>';
  }
  function section(b, ctx, kicker, inner, extra) {
    var v = b.variant && b.variant !== 'default' ? ' block--v-' + b.variant : '';
    return '<section class="block block--' + b.type + v + (extra ? ' ' + extra : '') + '" id="' + domId(b.id) + '" data-block="' + esc(b.id) + '" data-block-type="' + b.type + '"' +
      (b.title ? ' aria-labelledby="' + domId(b.id) + '-title"' : ' aria-label="' + esc(b.kicker || kicker) + '"') + '><div class="wrap">' + head(b, ctx, kicker) + reviewFlags(b, ctx) + inner + '</div></section>';
  }
  function revealControls(labelAnswer, labelPaper) {
    return '<p class="status" data-status aria-live="polite">Ответ сохраняется только в этом браузере</p>' +
      '<div class="actions"><button class="btn btn--ink" type="button" data-reveal disabled>' + esc(labelAnswer) + '</button>' +
      (labelPaper ? '<button class="btn" type="button" data-reveal-paper>' + esc(labelPaper) + '</button>' : '') + '</div>';
  }

  var TYPES = {};

  /** Таблица внутри авторского текста: первая колонка — заголовки строк; на телефоне строки раскладываются карточками. */
  function segTable(t) {
    if (!t) return '';
    var cols = t.columns;
    return '<div class="table seg__table" role="region" tabindex="0" aria-label="' + esc(plain(t.caption || 'Таблица')) + '"><table>' +
      (t.caption ? '<caption>' + inline(t.caption) + '</caption>' : '') +
      '<thead><tr>' + cols.map(function (c) { return '<th scope="col">' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      t.rows.map(function (r) {
        return '<tr>' + r.map(function (c, i) { return i === 0 ? '<th scope="row">' + inline(c) + '</th>' : '<td data-label="' + esc(plain(cols[i] || '')) + '">' + inline(c) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* ================= Авторский текст ================= */
  var MARGIN_KINDS = { source: 'Источник', caveat: 'Оговорка', olymp: 'Для олимпиады', video: 'В видеолекции', term: 'Термин', conclusion: 'Вывод', link: 'Связь' };
  TYPES.prose = {
    title: 'Авторский текст параграфа',
    meta: {
      function: 'Основа главы: связное научное изложение — тезис, аргумент, источник, оговорка, вывод. Маргиналии несут научные нюансы, ссылки на источники и видео, не прерывая чтение.',
      format: 'Колонка чтения 38–40 em и широкое поле справа; номер параграфа крупным контурным шрифтом; разделы с заголовками-вопросами.',
      fallback: 'Полностью статичный текст.',
      mobile: 'Маргиналии раскрываются под своим абзацем.',
      saves: '—',
      disciplines: ['all']
    },
    schema: block('prose', {
      numeral: S.line, lead: S.md,
      cont: { type: 'boolean', description: 'Продолжение параграфа после интерактивного элемента: без заголовка' },
      epigraph: { type: 'object', required: ['text'], properties: { text: S.md, cite: S.line } },
      time: { type: 'number', description: 'Оценка времени чтения, мин' },
      segments: { type: 'array', minItems: 1, items: { type: 'object', required: ['body'], additionalProperties: false, properties: {
        id: S.id, heading: S.line, body: S.md,
        table: { type: 'object', required: ['columns', 'rows'], additionalProperties: false, properties: { caption: S.line, columns: { type: 'array', items: { type: 'string' } }, rows: { type: 'array', items: { type: 'array', items: S.md } } } },
        margin: { type: 'array', items: { type: 'object', required: ['kind', 'body'], additionalProperties: false, properties: {
          kind: { type: 'string', enum: Object.keys(MARGIN_KINDS) }, title: S.line, body: S.md, href: { type: 'string' }, status: { type: 'string', enum: ['verified', 'materials', 'proposed', 'check'] }
        } } }
      } } }
    }, ['segments']),
    render: function (b, ctx) {
      if (!b.cont) ctx.para = b.numeral || '';
      var id = domId(b.id);
      var d = ctx.deco || function () { return ''; };
      var STATUS = { verified: 'сверено с источником', materials: 'по материалам курса', proposed: 'новая формулировка', check: 'требует проверки' };
      var segs = b.segments.map(function (s, i) {
        var notes = (s.margin || []).map(function (m) {
          return '<aside class="mnote mnote--' + m.kind + '"><p class="mnote__k">' + esc(m.title || MARGIN_KINDS[m.kind]) + '</p>' + md(m.body) +
            (m.href ? '<p class="mnote__go"><a href="' + esc(m.href) + '">' + (m.kind === 'video' ? '▶ Открыть видеолекцию' : 'Перейти') + '</a></p>' : '') +
            (m.status && !ctx.public ? '<p class="mnote__st" data-review-only>' + esc(STATUS[m.status]) + '</p>' : '') + '</aside>';
        }).join('');
        return '<div class="seg' + (notes ? ' has-notes' : '') + '"' + (s.id ? ' id="' + domId(s.id) + '"' : ' id="' + id + '-' + (i + 1) + '"') + '>' +
          '<div class="seg__text">' + (s.heading ? '<h3 class="seg__h">' + inline(s.heading) + '</h3>' : '') + '<div class="prose">' + md(s.body) + '</div></div>' +
          (notes ? '<div class="seg__margin">' + notes + '</div>' : '') + (s.table ? '<div class="seg__wide">' + segTable(s.table) + '</div>' : '') + '</div>';
      }).join('');
      if (b.cont) return '<section class="block block--prose block--cont" id="' + id + '" data-block="' + esc(b.id) + '" data-block-type="prose" aria-label="' + esc(ctx.para + ' (продолжение)') + '"><div class="wrap">' + reviewFlags(b, ctx) + '<div class="segs">' + segs + '</div></div></section>';
      return '<section class="block block--prose" id="' + id + '" data-block="' + esc(b.id) + '" data-block-type="prose" data-toc="para" aria-labelledby="' + id + '-title"><div class="wrap">' +
        '<header class="para-head"><p class="para-head__n' + (/^§/.test(b.numeral || '') ? '' : ' para-head__n--word') + '" aria-hidden="true">' + esc(b.numeral || '') + '</p>' +
        '<div class="para-head__t"><h2 id="' + id + '-title"><span class="sr">' + esc(b.numeral || '') + '. </span>' + '<span class="para-t">' + inline(b.title) + d('title-underline', b) + '</span></h2>' +
        (b.lead ? '<div class="para-head__lead">' + md(b.lead) + '</div>' : '') +
        (b.time ? '<p class="para-head__time">чтение ≈ ' + b.time + ' мин</p>' : '') + '</div>' +
        (b.epigraph ? '<blockquote class="epigraph">' + md(b.epigraph.text) + (b.epigraph.cite ? '<cite>' + inline(b.epigraph.cite) + '</cite>' : '') + '</blockquote>' : '') +
        '</header>' + reviewFlags(b, ctx) + '<div class="segs">' + segs + '</div></div></section>';
    }
  };

  /* ================= Раскладка ================= */
  TYPES.sort = {
    title: 'Раскладка по собственному критерию',
    meta: {
      function: 'Выявляет реальную гипотезу ученика: он раскладывает ситуации и называет свой критерий. Вторая фаза (revision) возвращает ту же раскладку после исследования.',
      format: 'Карточки ситуаций и три стопки; у каждой карточки — кнопки выбора стопки; поле «мой критерий».',
      fallback: 'Список ситуаций с переключателями.',
      mobile: 'Стопки — друг под другом; карточки во всю ширину.',
      saves: 'Положение карточек в обеих фазах, критерий, комментарий к изменениям.',
      disciplines: ['all']
    },
    schema: block('sort', {
      phase: { type: 'string', enum: ['hypothesis', 'revision'] },
      ref: S.id,
      prompt: S.md,
      cards: { type: 'array', items: { type: 'object', required: ['id', 'text'], additionalProperties: false, properties: { id: S.id, text: S.line, group: S.line } } },
      piles: { type: 'array', minItems: 2, items: { type: 'object', required: ['id', 'label'], additionalProperties: false, properties: { id: S.id, label: S.line } } },
      criterion: { type: 'object', properties: { label: S.line, placeholder: S.line } },
      source: S.line,
      commentary: { type: 'object', properties: { title: S.line, body: S.md, groups: { type: 'array', items: { type: 'object', required: ['label', 'cards'], properties: { label: S.line, cards: { type: 'array', items: S.id }, note: S.md } } } } }
    }, ['phase', 'prompt']),
    render: function (b, ctx) {
      var src = b.phase === 'revision' ? ctx.block(b.ref) : b;
      if (!src || !src.cards) return '';
      var id = domId(b.id);
      var piles = src.piles;
      var cards = src.cards;
      var data = { id: b.id, phase: b.phase, ref: b.ref || b.id, piles: piles.map(function (p) { return p.id; }) };
      var cardHtml = cards.map(function (c) {
        return '<li class="bcard" data-card="' + esc(c.id) + '"><span class="bcard__t">' + inline(c.text) + '</span>' +
          '<span class="bcard__was" data-was hidden></span>' +
          '<fieldset class="bcard__pick"><legend class="sr">' + esc(plain(c.text)) + '</legend>' + piles.map(function (p) {
            return '<label><input type="radio" name="' + id + '-' + esc(c.id) + '" value="' + esc(p.id) + '"><span>' + esc(p.label) + '</span></label>';
          }).join('') + '</fieldset></li>';
      }).join('');
      var comm = b.commentary ? '<div class="sort__comm" data-sort-comm hidden><p class="label">' + esc(b.commentary.title || 'Как эти ситуации раскладывает курс') + '</p>' +
        (b.commentary.groups ? '<div class="sort__groups">' + b.commentary.groups.map(function (g) {
          return '<div><p class="sort__gl">' + inline(g.label) + '</p><ul>' + g.cards.map(function (cid) { var c = cards.filter(function (x) { return x.id === cid; })[0]; return c ? '<li data-gcard="' + esc(cid) + '">' + inline(c.text) + '</li>' : ''; }).join('') + '</ul>' + (g.note ? '<div class="small">' + md(g.note) + '</div>' : '') + '</div>';
        }).join('') + '</div>' : '') + (b.commentary.body ? '<div class="prose">' + md(b.commentary.body) + '</div>' : '') + '</div>' : '';
      return section(b, ctx, b.phase === 'revision' ? 'Возвращение к гипотезе' : 'Гипотеза',
        '<div class="sort" data-sort="' + json(data) + '">' +
        '<div class="prose sort__prompt">' + md(b.prompt) + '</div>' +
        '<div class="sort__board">' +
        '<ol class="sort__deck" data-deck aria-label="Ситуации">' + cardHtml + '</ol>' +
        '<div class="sort__piles" aria-hidden="true">' + piles.map(function (p) { return '<div class="bpile" data-pile="' + esc(p.id) + '"><p class="bpile__h">' + esc(p.label) + ' <span data-count>0</span></p><ul data-pile-list></ul></div>'; }).join('') + '</div>' +
        '</div>' +
        (src.source ? '<p class="small">' + inline(src.source) + '</p>' : '') +
        '<div class="sort__crit"><label class="label" for="' + id + '-crit">' + esc((b.criterion && b.criterion.label) || 'Ваш критерий') + '</label>' +
        '<textarea class="ruled ruled--short" id="' + id + '-crit" data-crit rows="3" placeholder="' + esc((b.criterion && b.criterion.placeholder) || '') + '"></textarea></div>' +
        '<p class="status" data-sort-status aria-live="polite">Раскладка сохраняется только в этом браузере</p>' +
        (comm ? '<div class="actions"><button class="btn btn--ink" type="button" data-sort-open disabled>' + (b.phase === 'revision' ? 'Сопоставить с раскладкой курса' : 'Сохранить гипотезу') + '</button></div>' + comm : '') +
        '</div>');
    }
  };

  /* ================= Сличение оглавлений ================= */
  TYPES['toc-compare'] = {
    title: 'Сличение оглавлений',
    meta: {
      function: 'Сравнительный анализ структуры документов: ученик отмечает разделы по вопросу, формулирует наблюдение и сопоставляет его с комментарием автора.',
      format: 'Колонки-оглавления в стиле титульных листов; отмеченные строки — маркером; поле наблюдения.',
      fallback: 'Оглавления, вопрос и комментарий подряд.',
      mobile: 'Колонки друг под другом.',
      saves: 'Отмеченные строки и наблюдение.',
      disciplines: ['law', 'politics', 'philosophy', 'all']
    },
    schema: block('toc-compare', {
      lead: S.md, question: S.md,
      columns: { type: 'array', minItems: 2, items: { type: 'object', required: ['id', 'title', 'items'], additionalProperties: false, properties: {
        id: S.id, title: S.line, sub: S.line, source: S.md,
        items: { type: 'array', items: { type: 'object', required: ['label'], additionalProperties: false, properties: { n: S.line, label: S.line, meta: S.line } } }
      } } },
      commentary: S.md, placeholder: S.line
    }, ['columns', 'question', 'commentary']),
    render: function (b, ctx) {
      var id = domId(b.id);
      return section(b, ctx, 'Сличение документов',
        (b.lead ? '<div class="block__lead prose">' + md(b.lead) + '</div>' : '') +
        '<div class="tocc" data-lab="' + esc(b.id) + '" data-tocc>' +
        '<div class="tocc__q"><p class="label">Вопрос</p><div class="prose">' + md(b.question) + '</div></div>' +
        '<div class="tocc__cols tocc__cols--' + b.columns.length + '">' + b.columns.map(function (c) {
          return '<div class="tocc__col"><p class="tocc__title">' + inline(c.title) + '</p>' + (c.sub ? '<p class="tocc__sub">' + inline(c.sub) + '</p>' : '') +
            '<ol class="tocc__list">' + c.items.map(function (it, i) {
              return '<li><button type="button" aria-pressed="false" data-mark="' + esc(c.id + ':' + i) + '"><span class="tocc__n">' + esc(it.n || '') + '</span><span class="tocc__l">' + inline(it.label) + '</span>' + (it.meta ? '<span class="tocc__m">' + inline(it.meta) + '</span>' : '') + '</button></li>';
            }).join('') + '</ol>' + (c.source ? '<div class="tocc__src">' + md(c.source) + '</div>' : '') + '</div>';
        }).join('') + '</div>' +
        '<div class="workspace"><label class="label" for="' + id + '-o">Ваше наблюдение</label><textarea class="ruled ruled--short" id="' + id + '-o" data-answer rows="3" placeholder="' + esc(b.placeholder || '') + '"></textarea>' +
        revealControls('Сопоставить с комментарием автора', 'Обдумал(а) — показать') + '</div>' +
        '<div class="tocc__comm" data-analysis tabindex="-1"><p class="label">Комментарий автора</p><div class="prose">' + md(b.commentary) + '</div><button class="btn btn--quiet" type="button" data-hide>Скрыть</button></div>' +
        '</div>');
    }
  };

  /* ================= Симуляция ================= */
  TYPES.simulation = {
    title: 'Историко-правовая модель',
    meta: {
      function: 'Моделирование: ученик выбирает лицо, эпоху и правовое действие, прогнозирует результат и сверяет с источником; затем видит всю таблицу и формулирует закономерность.',
      format: '«Римский кабинет»: таблички лиц, карточки действий, оттиски-результаты по небинарной шкале, цитата источника с переводом.',
      fallback: 'Полная таблица результатов по эпохам с цитатами.',
      mobile: 'Пошаговый выбор: лицо → действие → результат; таблица прокручивается.',
      saves: 'Прогнозы, открытые клетки, вывод ученика.',
      disciplines: ['law', 'politics', 'philosophy']
    },
    schema: block('simulation', {
      lead: S.md,
      scale: { type: 'array', minItems: 2, items: { type: 'object', required: ['id', 'label'], additionalProperties: false, properties: { id: S.id, label: S.line, short: S.line, desc: S.md } } },
      epochs: { type: 'array', minItems: 1, items: { type: 'object', required: ['id', 'label'], additionalProperties: false, properties: { id: S.id, label: S.line, note: S.md, cite: S.line } } },
      personas: { type: 'array', minItems: 1, items: { type: 'object', required: ['id', 'name', 'status'], additionalProperties: false, properties: {
        id: S.id, name: S.line, status: S.line, latin: S.line, desc: S.md, cite: S.line,
        after: { type: 'object', properties: { status: S.line, desc: S.md } }
      } } },
      actions: { type: 'array', minItems: 1, items: { type: 'object', required: ['id', 'label'], additionalProperties: false, properties: { id: S.id, label: S.line, desc: S.md } } },
      cells: { type: 'array', items: { type: 'object', required: ['persona', 'action', 'epoch', 'result', 'text'], additionalProperties: false, properties: {
        persona: S.id, action: S.id, epoch: S.id, result: S.id, text: S.md, latin: S.md, translation: S.md, cite: S.line, check: S.md
      } } },
      predict: { type: 'object', properties: { prompt: S.md } },
      pattern: { type: 'object', required: ['prompt', 'author'], properties: { prompt: S.md, author: S.md, placeholder: S.line } },
      bridge: { type: 'array', items: { type: 'object', required: ['title', 'text'], additionalProperties: false, properties: { title: S.line, text: S.md, cite: S.line } } },
      limits: { type: 'array', items: S.md }
    }, ['scale', 'epochs', 'personas', 'actions', 'cells']),
    render: function (b, ctx) {
      var id = domId(b.id);
      var scale = {}; b.scale.forEach(function (s) { scale[s.id] = s; });
      function cell(p, a, e) { return b.cells.filter(function (c) { return c.persona === p && c.action === a && c.epoch === e; })[0]; }
      var data = { id: b.id, epochs: b.epochs.map(function (e) { return e.id; }) };
      /* Таблица — основа для без-JS и итоговый вид */
      var tables = b.epochs.map(function (e) {
        return '<div class="simt" data-simt="' + esc(e.id) + '"><p class="simt__cap">' + inline(e.label) + '</p><div class="table" role="region" tabindex="0" aria-label="' + esc(plain(e.label)) + '"><table><thead><tr><th scope="col">Действие</th>' +
          b.personas.map(function (p) { return '<th scope="col">' + inline(p.name) + '<small>' + inline(e.id === b.epochs[0].id || !p.after ? p.status : p.after.status) + '</small></th>'; }).join('') + '</tr></thead><tbody>' +
          b.actions.map(function (a) {
            return '<tr><th scope="row">' + inline(a.label) + '</th>' + b.personas.map(function (p) {
              var c = cell(p.id, a.id, e.id);
              if (!c) return '<td data-label="' + esc(plain(p.name)) + '"><span class="res res--none">—</span></td>';
              return '<td data-label="' + esc(plain(p.name)) + '" data-cell="' + esc(p.id + ':' + a.id + ':' + e.id) + '"><span class="res res--' + esc(c.result) + '">' + esc((scale[c.result] || {}).short || (scale[c.result] || {}).label || c.result) + '</span>' + (c.cite ? '<small>' + inline(c.cite) + '</small>' : '') + '</td>';
            }).join('') + '</tr>';
          }).join('') + '</tbody></table></div></div>';
      }).join('');
      var cellsHtml = b.cells.map(function (c) {
        var s = scale[c.result] || { label: c.result };
        return '<article class="simc" data-simc="' + esc(c.persona + ':' + c.action + ':' + c.epoch) + '" hidden>' +
          '<p class="simc__res res res--' + esc(c.result) + '">' + esc(s.label) + '</p>' +
          '<div class="prose">' + md(c.text) + '</div>' +
          (c.latin ? '<blockquote class="simc__lat" lang="la">' + md(c.latin) + '</blockquote>' : '') +
          (c.translation ? '<blockquote class="simc__tr">' + md(c.translation) + '</blockquote>' : '') +
          (c.cite ? '<p class="simc__cite">' + inline(c.cite) + '</p>' : '') +
          (c.check && !ctx.public ? '<p class="simc__check" data-review-only>' + inline(c.check) + '</p>' : '') + '</article>';
      }).join('');
      return section(b, ctx, 'Модель',
        (b.lead ? '<div class="block__lead prose">' + md(b.lead) + '</div>' : '') +
        '<div class="sim" data-sim="' + json(data) + '">' +
        '<div class="sim__scale"><p class="label">Шкала результатов — не «да или нет»</p><ul>' + b.scale.map(function (s) { return '<li><span class="res res--' + esc(s.id) + '">' + esc(s.label) + '</span>' + (s.desc ? '<span>' + inline(s.desc) + '</span>' : '') + '</li>'; }).join('') + '</ul></div>' +
        '<div class="sim__app" data-sim-app hidden>' +
        '<div class="sim__epochs" role="group" aria-label="Эпоха">' + b.epochs.map(function (e, i) { return '<button type="button" data-epoch="' + esc(e.id) + '" aria-pressed="' + (i === 0) + '">' + inline(e.label) + '</button>'; }).join('') + '</div>' +
        b.epochs.map(function (e) { return e.note ? '<div class="sim__enote" data-enote="' + esc(e.id) + '" hidden><div class="prose">' + md(e.note) + '</div>' + (e.cite ? '<p class="simc__cite">' + inline(e.cite) + '</p>' : '') + '</div>' : ''; }).join('') +
        '<div class="sim__personas" role="group" aria-label="Лицо">' + b.personas.map(function (p, i) {
          return '<button type="button" class="tablet" data-persona="' + esc(p.id) + '" aria-pressed="' + (i === 0) + '"><span class="tablet__n">' + inline(p.name) + '</span><span class="tablet__s" data-pstatus>' + inline(p.status) + '</span>' + (p.latin ? '<span class="tablet__l" lang="la">' + esc(p.latin) + '</span>' : '') + '</button>';
        }).join('') + '</div>' +
        b.personas.map(function (p) { return '<div class="sim__pdesc" data-pdesc="' + esc(p.id) + '" hidden><div class="prose">' + md(p.desc || '') + '</div>' + (p.cite ? '<p class="simc__cite">' + inline(p.cite) + '</p>' : '') + (p.after ? '<div class="prose sim__after" data-after>' + md(p.after.desc || '') + '</div>' : '') + '</div>'; }).join('') +
        (b.predict ? '<div class="sim__predict prose">' + md(b.predict.prompt) + '</div>' : '') +
        '<ol class="sim__actions">' + b.actions.map(function (a) {
          return '<li class="act" data-action="' + esc(a.id) + '"><div class="act__h"><p class="act__t">' + inline(a.label) + '</p>' + (a.desc ? '<div class="act__d">' + md(a.desc) + '</div>' : '') + '</div>' +
            '<div class="act__ctl"><label class="act__guess"><span>Ваш прогноз</span><select data-guess><option value="">— не выбрано —</option>' + b.scale.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.label) + '</option>'; }).join('') + '</select></label>' +
            '<button class="btn btn--quiet" type="button" data-check>Сверить с источником</button></div>' +
            '<div class="act__out" data-out aria-live="polite"></div></li>';
        }).join('') + '</ol>' +
        '<div class="sim__pool" hidden>' + cellsHtml + '</div>' +
        '<p class="status" data-sim-status aria-live="polite"></p>' +
        '<div class="actions"><button class="btn" type="button" data-sim-table>Показать всю таблицу</button></div>' +
        '</div>' +
        '<div class="sim__tables" data-sim-tables>' + tables + '</div>' +
        (b.pattern ? '<div class="sim__pattern" data-lab="' + esc(b.id) + '-pattern"><p class="label">Закономерность</p><div class="prose">' + md(b.pattern.prompt) + '</div>' +
          '<div class="workspace"><label class="sr" for="' + id + '-pat">Ваша формулировка</label><textarea class="ruled ruled--short" id="' + id + '-pat" data-answer rows="3" placeholder="' + esc(b.pattern.placeholder || '') + '"></textarea>' +
          revealControls('Сопоставить с формулировкой автора', null) + '</div>' +
          '<div class="sim__author" data-analysis tabindex="-1"><p class="label">Формулировка автора — для сопоставления, не эталон</p><div class="prose">' + md(b.pattern.author) + '</div><button class="btn btn--quiet" type="button" data-hide>Скрыть</button></div></div>' : '') +
        (b.bridge ? '<div class="sim__bridge"><p class="label">Тот же вопрос в другие эпохи</p><div class="bridge">' + b.bridge.map(function (x) { return '<article><h3>' + inline(x.title) + '</h3><div class="prose">' + md(x.text) + '</div>' + (x.cite ? '<p class="simc__cite">' + inline(x.cite) + '</p>' : '') + '</article>'; }).join('') + '</div></div>' : '') +
        (b.limits ? '<details class="sim__limits"><summary>Ограничения модели — прочитайте, прежде чем обобщать</summary><ol>' + b.limits.map(function (l) { return '<li>' + inline(l) + '</li>'; }).join('') + '</ol></details>' : '') +
        '</div>');
    }
  };

  /* ================= Документ под лупой ================= */
  TYPES.facsimile = {
    title: 'Документ под лупой',
    meta: {
      function: 'Работа с подлинником как с доказательством: приблизить, прочитать надписи, понять, что именно документ доказывает и чего не доказывает.',
      format: 'Просмотрщик с масштабом и метками на полях, транскрипция и перевод, этикетка экспоната с правами.',
      fallback: 'Изображение и список пометок.',
      mobile: 'Просмотр во всю ширину, щипок — масштаб; пометки под изображением.',
      saves: '—',
      disciplines: ['all']
    },
    schema: block('facsimile', {
      lead: S.md,
      docs: { type: 'array', minItems: 1, items: { type: 'object', required: ['id', 'media', 'tab', 'notes'], additionalProperties: false, properties: {
        id: S.id, media: S.mediaRef, tab: S.line,
        label: { type: 'object', properties: { title: S.line, rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } } } },
        proves: S.md, notProves: S.md,
        notes: { type: 'array', items: { type: 'object', required: ['box', 't', 'body'], additionalProperties: false, properties: {
          box: { type: 'array', items: { type: 'number' } }, t: S.line, tr: S.md, body: S.md, src: S.line, proposed: { type: 'boolean' }
        } } }
      } } },
      question: S.md
    }, ['docs']),
    render: function (b, ctx) {
      var docs = b.docs.map(function (d) {
        var m = ctx.media(d.media);
        if (!m) return null;
        return { id: d.id, tab: d.tab, img: ctx.mediaBase + m.file, w: m.width, h: m.height, alt: m.alt, label: d.label || { title: m.caption }, credit: ILDS.credit(m), notes: d.notes, proves: d.proves, notProves: d.notProves };
      }).filter(Boolean);
      if (!docs.length) return '';
      var noJs = docs.map(function (d) {
        return '<figure class="fac__static"><img src="' + esc(d.img) + '" alt="' + esc(d.alt) + '" width="' + d.w + '" height="' + d.h + '" loading="lazy"><figcaption>' + inline(d.label.title || '') + '<span class="credit">' + d.credit + '</span></figcaption>' +
          '<ol>' + d.notes.map(function (n) { return '<li><b>' + inline(n.t) + '</b>' + (n.tr ? ' — ' + inline(n.tr) : '') + '. ' + inline(n.body) + '</li>'; }).join('') + '</ol></figure>';
      }).join('');
      var payload = docs.map(function (d) {
        return { id: d.id, tab: d.tab, img: d.img, w: d.w, h: d.h, alt: d.alt,
          label: { title: inline(d.label.title || ''), rows: (d.label.rows || []).map(function (r) { return [esc(r[0]), inline(r[1])]; }).concat([['Права', d.credit]]) },
          proves: d.proves ? md(d.proves) : '', notProves: d.notProves ? md(d.notProves) : '',
          notes: d.notes.map(function (n) { return { box: n.box, t: inline(n.t), tr: n.tr ? inline(n.tr) : '', body: inline(n.body), src: n.src ? esc(n.src) : '', proposed: !!n.proposed && !ctx.public }; }) };
      });
      return section(b, ctx, 'Документ под лупой',
        (b.lead ? '<div class="block__lead prose">' + md(b.lead) + '</div>' : '') +
        '<div class="fac" data-fac="' + json(payload) + '">' +
        '<div class="fac__nojs">' + noJs + '</div>' +
        '<div class="fac__app" hidden>' +
        '<div class="doc-tabs" role="group" aria-label="Документ">' + docs.map(function (d, i) { return '<button type="button" data-doc="' + esc(d.id) + '" aria-pressed="' + (i === 0) + '">' + inline(d.tab) + '</button>'; }).join('') + '</div>' +
        '<div class="loupe"><div class="viewer" data-viewer tabindex="0" role="application" aria-roledescription="просмотр документа" aria-label="Изображение документа. Плюс и минус — масштаб, стрелки — перемещение, ноль — показать целиком.">' +
        '<span class="viewer__zoom" data-zoom-label>100%</span><div class="viewer__tools"><button type="button" data-zoom="in" aria-label="Приблизить">+</button><button type="button" data-zoom="out" aria-label="Отдалить">−</button><button type="button" data-zoom="fit" aria-label="Показать целиком">⤢</button></div>' +
        '<div class="viewer__stage" data-stage></div><span class="viewer__hint">Колесо или щипок — масштаб · перетаскивание — перемещение · метки — пометки</span></div>' +
        '<div class="notes-col"><article class="label-card" data-label-card aria-live="polite"></article><ol class="annots" data-annots></ol><div class="fac__proof" data-proof></div></div></div>' +
        '</div>' +
        (b.question ? '<div class="fac__q"><p class="label">Вопрос к документам</p><div class="prose">' + md(b.question) + '</div></div>' : '') +
        '</div>');
    }
  };

  /* ================= Объяснить / вспомнить ================= */
  TYPES.explain = {
    title: 'Объяснить своими словами / вспомнить',
    meta: {
      function: 'Извлечение знания из памяти или объяснение своими словами, затем сопоставление с версией автора (без оценки «верно»).',
      format: 'Вопрос на поле тетради; после ответа — версия автора и вопросы для сопоставления.',
      fallback: 'Вопрос, версия автора и вопросы для сопоставления подряд.',
      mobile: 'Поле во всю ширину.',
      saves: 'Ответ ученика.',
      disciplines: ['all']
    },
    schema: block('explain', {
      mode: { type: 'string', enum: ['explain', 'recall'] },
      prompt: S.md, placeholder: S.line, author: S.md, compare: S.md, back: { type: 'array', items: S.id }
    }, ['mode', 'prompt', 'author']),
    render: function (b, ctx) {
      var id = domId(b.id);
      var back = (b.back || []).map(function (bid) { var t = ctx.block(bid); return t ? '<a href="#' + domId(bid) + '">' + inline((t.numeral ? t.numeral + ' · ' : '') + (t.title || bid)) + '</a>' : ''; }).filter(Boolean).join(', ');
      return section(b, ctx, b.mode === 'recall' ? 'Вспомните без подсказки' : 'Объясните своими словами',
        '<div class="explain explain--' + b.mode + '" data-lab="' + esc(b.id) + '"><div class="prose explain__q">' + md(b.prompt) + '</div>' +
        '<div class="workspace"><label class="sr" for="' + id + '-a">Ваш ответ</label><textarea class="ruled" id="' + id + '-a" data-answer rows="4" placeholder="' + esc(b.placeholder || '') + '"></textarea>' +
        revealControls('Сопоставить с версией автора', 'Ответил(а) устно — показать') + '</div>' +
        '<div class="explain__a" data-analysis tabindex="-1"><p class="label">Версия автора — для сопоставления</p><div class="prose">' + md(b.author) + '</div>' +
        (b.compare ? '<div class="reflect"><p class="label">Сопоставьте</p>' + md(b.compare) + '</div>' : '') +
        (back ? '<p class="small">Вернуться: ' + back + '</p>' : '') +
        '<button class="btn btn--quiet" type="button" data-hide>Скрыть</button></div></div>');
    }
  };

  /* ================= Перенос: ситуации ================= */
  TYPES.cases = {
    title: 'Перенос на новые ситуации',
    meta: {
      function: 'Применение нормы или понятия к новой ситуации: выбор и обоснование, затем разбор по тексту нормы.',
      format: 'Карточки ситуаций; варианты решения; поле «почему»; разбор с опорой на текст нормы.',
      fallback: 'Ситуации и разборы подряд.',
      mobile: 'Варианты во всю ширину.',
      saves: 'Выбор и обоснование по каждой ситуации.',
      disciplines: ['all']
    },
    schema: block('cases', {
      lead: S.md,
      options: { type: 'array', minItems: 2, items: { type: 'object', required: ['id', 'label'], additionalProperties: false, properties: { id: S.id, label: S.line } } },
      items: { type: 'array', minItems: 1, items: { type: 'object', required: ['id', 'text', 'analysis'], additionalProperties: false, properties: { id: S.id, text: S.md, analysis: S.md } } }
    }, ['options', 'items']),
    render: function (b, ctx) {
      var id = domId(b.id);
      return section(b, ctx, 'Перенос',
        (b.lead ? '<div class="block__lead prose">' + md(b.lead) + '</div>' : '') +
        '<ol class="cases">' + b.items.map(function (it, i) {
          var iid = id + '-' + domId(it.id);
          return '<li class="case" data-lab="' + esc(b.id + '-' + it.id) + '"><span class="case__n">' + (i + 1) + '</span><div class="case__body"><div class="prose case__t">' + md(it.text) + '</div>' +
            '<fieldset class="case__opts"><legend class="sr">Ваше решение</legend>' + b.options.map(function (o) { return '<label><input type="radio" name="' + iid + '" value="' + esc(o.id) + '" data-answer-choice><span>' + esc(o.label) + '</span></label>'; }).join('') + '</fieldset>' +
            '<div class="workspace"><label class="label" for="' + iid + '-w">Почему — со ссылкой на текст нормы</label><textarea class="ruled ruled--short" id="' + iid + '-w" data-answer rows="2"></textarea>' +
            revealControls('Сверить с текстом нормы', null) + '</div>' +
            '<div class="case__a" data-analysis tabindex="-1"><p class="label">Разбор</p><div class="prose">' + md(it.analysis) + '</div><button class="btn btn--quiet" type="button" data-hide>Скрыть</button></div></div></li>';
        }).join('') + '</ol>');
    }
  };

  /* Регистрация в едином реестре: существующие типы не меняются. */
  Object.keys(TYPES).forEach(function (k) {
    if (ILDS.TYPES[k]) throw new Error('Тип блока уже есть в реестре: ' + k);
    ILDS.add(k, TYPES[k]);
  });

  /** Паспорт элемента в режиме согласования (паспорта хранятся в главе: chapter.passports[id блока]). */
  function passportHtml(p) {
    return '<ul class="review review--pass" aria-label="Паспорт элемента"><li><b>Паспорт элемента</b>' + (p.model ? ' · модель: ' + esc(p.model) : '') +
      '<span><i>Операция:</i> ' + inline(p.operation) + '</span><span><i>Знание:</i> ' + inline(p.knowledge) + '</span><span><i>Почему так:</i> ' + inline(p.why) + '</span></li></ul>';
  }

  /**
   * Общие компоненты реестра, доступные главам учебника (вместе с типами выше).
   * concept-map — интерактивная схема понятий: узлы соединены стрелками, связи подписаны
   * (обычные → или противопоставление ↔), нажатие на узел открывает его статью; на телефоне
   * и без JavaScript — список связей. Утверждён в гибридном прототипе; применять, когда связи
   * между понятиями сами являются предметом понимания (обобщение главы, путь понятия).
   */
  var SHARED_TYPES = ['outcomes', 'source', 'norm', 'trap', 'takeaways', 'concepts', 'self-check', 'text', 'part', 'concept-map'];

  return { TYPES: TYPES, PASSPORT: PASSPORT, MARGIN_KINDS: MARGIN_KINDS, SHARED_TYPES: SHARED_TYPES, passportHtml: passportHtml };
});
