/**
 * Учебник: стандартные блоки. Каждый блок — схема полей (для проверки контента
 * и будущих форм редактора) и статическая разметка. Интерактивные блоки
 * (flow, exercise, lab, video-moment) отдают разметку, которая читается и без
 * JavaScript, а «оживает» в js/learn/page.js.
 *
 * ctx при отрисовке: { concept(id), ref(target), media(id), asset(path), errors }.
 */
(function (root) {
  'use strict';

  var LRN = root.LRN || (typeof require === 'function' ? require('./core.js') : null);
  var esc = LRN.esc;
  var reg = LRN.blocks.register;

  function rich(src, ctx) { return LRN.inline(src, ctx); }

  function content(list, ctx) { return LRN.blocks.render(list, ctx); }

  function idAttr(block) { return block.id ? ' id="' + esc(block.id) + '"' : ''; }

  function icon(ctx, name, cls) {
    if (!name) return '';
    return '<img class="' + (cls || 'lrn-icon') + '" src="' + esc(ctx.asset('assets/learn/icons/' + name + '.svg')) +
      '" alt="" width="48" height="48" decoding="async">';
  }

  function sticker(text, tone) {
    if (!text) return '';
    return '<span class="lrn-sticker' + (tone ? ' lrn-sticker--' + tone : '') + '">' + esc(text) + '</span>';
  }

  LRN.ICONS = ['needs', 'resources', 'choice', 'cost', 'student', 'family', 'firm', 'state', 'idea',
    'warning', 'check', 'scales', 'hourglass', 'goods', 'sun', 'library', 'video', 'lab', 'book', 'practicum', 'diary'];

  /* ---------- Текст ---------- */

  reg('paragraph', {
    label: 'Абзац', group: 'text',
    fields: { text: { type: 'richtext', label: 'Текст', required: true } },
    render: function (b, ctx) { return '<p' + idAttr(b) + '>' + rich(b.text, ctx) + '</p>'; }
  });

  reg('heading', {
    label: 'Подзаголовок', group: 'text',
    description: 'Подзаголовок второго уровня попадает в оглавление раздела.',
    fields: {
      level: { type: 'enum', label: 'Уровень', options: [2, 3], required: true },
      text: { type: 'richtext', label: 'Текст', required: true },
      moment: { type: 'ref', label: 'Фрагмент видеолекции' }
    },
    validate: function (b) { return b.level === 2 && !b.id ? ['подзаголовку второго уровня нужен id (якорь в оглавлении)'] : []; },
    render: function (b, ctx) {
      var tag = 'h' + b.level;
      var video = '';
      if (b.moment) {
        var m = ctx.ref(b.moment);
        if (m && !m.hidden) {
          video = '<a class="lrn-h-video" href="' + esc(m.href) + '" data-moment="' + esc(b.moment) + '">' +
            '<span aria-hidden="true">▶</span> ' + esc(m.time) + '<span class="visually-hidden"> — этот фрагмент в видеолекции</span></a>';
        }
      }
      return '<' + tag + idAttr(b) + ' class="lrn-h' + b.level + '"><span class="lrn-h__text">' + rich(b.text, ctx) + '</span>' + video + '</' + tag + '>';
    }
  });

  reg('list', {
    label: 'Список', group: 'text',
    fields: {
      ordered: { type: 'boolean', label: 'Нумерованный' },
      items: { type: 'list', label: 'Пункты', required: true, of: { type: 'richtext', required: true } }
    },
    render: function (b, ctx) {
      var tag = b.ordered ? 'ol' : 'ul';
      return '<' + tag + idAttr(b) + ' class="lrn-list">' + b.items.map(function (item) {
        return '<li>' + rich(item, ctx) + '</li>';
      }).join('') + '</' + tag + '>';
    }
  });

  /* ---------- Определения и смысловые акценты ---------- */

  reg('definition', {
    label: 'Определение', group: 'accent',
    fields: {
      term: { type: 'text', label: 'Термин', required: true },
      concept: { type: 'concept', label: 'Понятие словаря' },
      text: { type: 'content', label: 'Определение', required: true }
    },
    render: function (b, ctx) {
      return '<section class="lrn-def"' + idAttr(b) + ' aria-label="Определение: ' + esc(b.term) + '">' +
        '<p class="lrn-def__label">Определение</p>' +
        '<p class="lrn-def__term"><dfn>' + esc(b.term) + '</dfn></p>' +
        '<div class="lrn-def__body">' + content(b.text, ctx) + '</div></section>';
    }
  });

  var CALLOUTS = {
    'main-idea': { title: 'Главная мысль', icon: 'idea' },
    important: { title: 'Важно', icon: 'check' },
    'dont-confuse': { title: 'Не путать', icon: 'warning' },
    trap: { title: 'Ловушка', icon: 'warning' },
    law: { title: 'Закон', icon: 'scales' },
    hint: { title: 'Подсказка', icon: 'idea' }
  };
  LRN.CALLOUTS = CALLOUTS;

  reg('callout', {
    label: 'Смысловой акцент', group: 'accent',
    description: 'Вид рамки определяет оформление; автор выбирает смысл, а не цвет.',
    fields: {
      kind: { type: 'enum', label: 'Вид', options: Object.keys(CALLOUTS), required: true },
      title: { type: 'text', label: 'Заголовок (если отличается от стандартного)' },
      text: { type: 'content', label: 'Текст', required: true }
    },
    render: function (b, ctx) {
      var kind = CALLOUTS[b.kind];
      return '<aside class="lrn-callout lrn-callout--' + esc(b.kind) + '"' + idAttr(b) + '>' +
        icon(ctx, kind.icon, 'lrn-callout__icon') +
        '<p class="lrn-callout__title">' + sticker(b.title || kind.title, b.kind === 'main-idea' ? 'ink' : (b.kind === 'important' ? 'violet' : 'ink')) + '</p>' +
        '<div class="lrn-callout__body">' + content(b.text, ctx) + '</div></aside>';
    }
  });

  reg('compare', {
    label: 'Сравнение', group: 'accent',
    fields: {
      title: { type: 'text', label: 'Заголовок' },
      separator: { type: 'enum', label: 'Знак между колонками', options: ['vs', 'neq', 'and'] },
      tilt: { type: 'boolean', label: 'Наклонённые карточки' },
      columns: {
        type: 'list', label: 'Колонки', required: true, min: 2,
        fields: {
          label: { type: 'text', label: 'Название', required: true },
          sticker: { type: 'text', label: 'Стикер' },
          icon: { type: 'enum', label: 'Иконка', options: LRN.ICONS },
          accent: { type: 'boolean', label: 'Акцентная колонка' },
          text: { type: 'content', label: 'Текст', required: true },
          examples: { type: 'richtext', label: 'Примеры' }
        }
      }
    },
    render: function (b, ctx) {
      var sep = { vs: 'vs', neq: '≠', and: 'и' }[b.separator || 'vs'];
      var cols = b.columns.map(function (c) {
        return '<div class="lrn-compare__col' + (c.accent ? ' is-accent' : '') + '">' +
          '<div class="lrn-compare__head">' + sticker(c.sticker, c.accent ? 'lime' : 'lime') +
          '<h4 class="lrn-compare__label">' + esc(c.label) + '</h4>' + icon(ctx, c.icon, 'lrn-compare__icon') + '</div>' +
          content(c.text, ctx) +
          (c.examples ? '<p class="lrn-compare__examples">' + rich(c.examples, ctx) + '</p>' : '') + '</div>';
      });
      var grid = b.columns.length === 2 ? '' : ' style="--cmp:' + b.columns.map(function () { return 'minmax(0,1fr)'; }).join(' auto ') + '"';
      return '<figure class="lrn-compare' + (b.tilt ? ' lrn-compare--tilt' : '') + '"' + idAttr(b) + '>' +
        (b.title ? '<figcaption class="lrn-compare__title">' + esc(b.title) + '</figcaption>' : '') +
        '<div class="lrn-compare__grid"' + grid + '>' + cols.join('<span class="lrn-compare__sep" aria-hidden="true">' + sep + '</span>') + '</div></figure>';
    }
  });

  reg('example', {
    label: 'Раскрывающийся пример', group: 'accent',
    fields: {
      title: { type: 'text', label: 'Заголовок', required: true },
      sticker: { type: 'text', label: 'Стикер', },
      kind: { type: 'enum', label: 'Вид', options: ['example', 'deep-dive'] },
      label: { type: 'text', label: 'Надпись над заголовком (вместо «Пример» / «Углублённо»)' },
      open: { type: 'boolean', label: 'Открыт по умолчанию' },
      text: { type: 'content', label: 'Содержание', required: true }
    },
    render: function (b, ctx) {
      var deep = b.kind === 'deep-dive';
      return '<details class="lrn-example' + (deep ? ' lrn-example--deep' : '') + '"' + idAttr(b) + (b.open ? ' open' : '') + '>' +
        '<summary><span class="lrn-example__kind">' + esc(b.label || (deep ? 'Углублённо' : 'Пример')) + '</span>' +
        '<span class="lrn-example__title">' + esc(b.title) + '</span>' + sticker(b.sticker, 'lime') +
        '<span class="lrn-example__toggle" aria-hidden="true"></span></summary>' +
        '<div class="lrn-example__body">' + content(b.text, ctx) + '</div></details>';
    }
  });

  /* ---------- Таблица ---------- */

  reg('table', {
    label: 'Таблица', group: 'accent',
    description: 'Статичная таблица; первая колонка — заголовки строк. На телефоне строки раскладываются карточками.',
    fields: {
      title: { type: 'text', label: 'Заголовок' },
      sticker: { type: 'text', label: 'Стикер' },
      columns: { type: 'list', label: 'Заголовки колонок', required: true, min: 2, of: { type: 'richtext', required: true } },
      rows: { type: 'list', label: 'Строки', required: true, min: 1, of: { type: 'list', required: true, of: { type: 'richtext', required: true } } }
    },
    validate: function (b) {
      return (b.rows || []).map(function (r, i) { return Array.isArray(r) && r.length !== b.columns.length ? 'строка ' + (i + 1) + ': ячеек должно быть ' + b.columns.length : null; })
        .filter(Boolean);
    },
    render: function (b, ctx) {
      var plainCols = b.columns.map(function (c) { return LRN.plain(c); });
      return '<figure class="lrn-table"' + idAttr(b) + '>' +
        (b.title || b.sticker ? '<figcaption class="lrn-table__title">' + sticker(b.sticker, 'lime') + (b.title ? '<span>' + esc(b.title) + '</span>' : '') + '</figcaption>' : '') +
        '<div class="lrn-table__scroll"><table><thead><tr>' +
        b.columns.map(function (c) { return '<th scope="col">' + rich(c, ctx) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        b.rows.map(function (r) {
          return '<tr>' + r.map(function (c, i) {
            return i === 0 ? '<th scope="row">' + rich(c, ctx) + '</th>' : '<td data-label="' + esc(plainCols[i]) + '">' + rich(c, ctx) + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div></figure>';
    }
  });

  /* ---------- Медиа ---------- */

  reg('figure', {
    label: 'Иллюстрация', group: 'media',
    description: 'Изображение берётся из медиатеки (там же — alt, источник и лицензия).',
    fields: {
      media: { type: 'media', label: 'Изображение', required: true },
      caption: { type: 'richtext', label: 'Подпись' },
      sticker: { type: 'text', label: 'Стикер на изображении' },
      size: { type: 'enum', label: 'Размер', options: ['column', 'wide', 'small'] }
    },
    render: function (b, ctx) {
      var m = ctx.media(b.media);
      // Первая иллюстрация раздела обычно видна сразу: она грузится без отложенной загрузки и с высоким приоритетом.
      ctx.figureCount = (ctx.figureCount || 0) + 1;
      var load = ctx.figureCount === 1 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
      return '<figure class="lrn-figure lrn-figure--' + esc(b.size || 'column') + '"' + idAttr(b) + '>' +
        '<div class="lrn-figure__frame">' +
        '<img src="' + esc(ctx.asset(m.file)) + '" alt="' + esc(m.alt) + '" width="' + m.width + '" height="' + m.height + '" ' + load + ' decoding="async">' +
        (b.sticker ? sticker(b.sticker, 'lime') : '') + '</div>' +
        '<figcaption>' + (b.caption ? rich(b.caption, ctx) : '') +
        (m.credit ? ' <span class="lrn-figure__credit">' + esc(m.credit) + '</span>' : '') + '</figcaption></figure>';
    }
  });

  /* ---------- Интерактивная схема ---------- */

  reg('flow', {
    label: 'Интерактивная схема', group: 'interactive', idRequired: true,
    description: 'Цепочка шагов; ученик открывает шаги и переключает точку зрения (например: ученик, семья, фирма, государство).',
    fields: {
      title: { type: 'text', label: 'Заголовок', required: true },
      intro: { type: 'richtext', label: 'Вводная фраза' },
      steps: {
        type: 'list', label: 'Шаги', required: true, min: 2,
        fields: {
          id: { type: 'id', label: 'id', required: true },
          label: { type: 'text', label: 'Название', required: true },
          icon: { type: 'enum', label: 'Иконка', options: LRN.ICONS },
          text: { type: 'richtext', label: 'Пояснение', required: true }
        }
      },
      perspectives: {
        type: 'list', label: 'Точки зрения',
        fields: {
          id: { type: 'id', label: 'id', required: true },
          label: { type: 'text', label: 'Название', required: true },
          icon: { type: 'enum', label: 'Иконка', options: LRN.ICONS },
          notes: { type: 'list', label: 'Пояснение к каждому шагу', required: true, of: { type: 'richtext', required: true } }
        }
      },
      conclusion: { type: 'richtext', label: 'Вывод (после всех шагов)' }
    },
    validate: function (b) {
      return (b.perspectives || []).filter(function (p) { return p.notes && p.notes.length !== b.steps.length; })
        .map(function (p) { return 'точка зрения ' + p.id + ': пояснений должно быть столько же, сколько шагов (' + b.steps.length + ')'; });
    },
    render: function (b, ctx) {
      var persp = b.perspectives || [];
      var tabs = persp.length ? '<div class="lrn-flow__persp" role="group" aria-label="Чья ситуация">' +
        '<span class="lrn-flow__persp-label">Чей выбор:</span>' +
        persp.map(function (p, i) {
          return '<button type="button" class="lrn-chip" data-persp="' + esc(p.id) + '" aria-pressed="' + (i === 0) + '">' +
            icon(ctx, p.icon, 'lrn-chip__icon') + esc(p.label) + '</button>';
        }).join('') + '</div>' : '';
      var steps = b.steps.map(function (s, i) {
        var notes = persp.map(function (p, j) {
          return '<p class="lrn-flow__note" data-persp="' + esc(p.id) + '"' + (j ? ' hidden' : '') + '>' +
            '<span class="lrn-flow__note-who">' + esc(p.label) + ':</span> ' + rich(p.notes[i], ctx) + '</p>';
        }).join('');
        return '<li class="lrn-flow__step" data-step="' + esc(s.id) + '">' +
          '<h4 class="lrn-flow__head"><button type="button" class="lrn-flow__btn" aria-expanded="true" aria-controls="' + esc(b.id + '-' + s.id) + '">' +
          '<span class="lrn-flow__num">' + (i + 1) + '</span>' + icon(ctx, s.icon, 'lrn-flow__icon') +
          '<span class="lrn-flow__label">' + esc(s.label) + '</span></button></h4>' +
          '<div class="lrn-flow__body" id="' + esc(b.id + '-' + s.id) + '"><p>' + rich(s.text, ctx) + '</p>' + notes + '</div></li>';
      }).join('<li class="lrn-flow__arrow" aria-hidden="true">→</li>');
      return '<section class="lrn-flow lrn-block" data-block="' + esc(b.id) + '" data-kind="flow" id="' + esc(b.id) + '" aria-labelledby="' + esc(b.id) + '-title">' +
        '<header class="lrn-block__head">' + sticker('Схема', 'violet') +
        '<h3 class="lrn-block__title" id="' + esc(b.id) + '-title">' + esc(b.title) + '</h3>' +
        (b.intro ? '<p class="lrn-block__lead">' + rich(b.intro, ctx) + '</p>' : '') + '</header>' +
        tabs + '<ol class="lrn-flow__steps" style="--steps:' + b.steps.length + '">' + steps + '</ol>' +
        (b.conclusion ? '<div class="lrn-flow__conclusion"><p>' + rich(b.conclusion, ctx) + '</p></div>' : '') +
        '<p class="lrn-block__status" data-status aria-live="polite"></p></section>';
    }
  });

  /* ---------- Упражнение ---------- */

  reg('exercise', {
    label: 'Упражнение', group: 'interactive', idRequired: true,
    description: 'Проверка — через общий реестр типов заданий платформы (OLY.types): классификация = соответствие по группам.',
    fields: {
      kind: { type: 'enum', label: 'Вид', options: ['classify'], required: true },
      title: { type: 'text', label: 'Заголовок', required: true },
      prompt: { type: 'richtext', label: 'Задание', required: true },
      categories: {
        type: 'list', label: 'Группы', required: true, min: 2,
        fields: { id: { type: 'id', label: 'id', required: true }, label: { type: 'text', label: 'Название', required: true } }
      },
      items: {
        type: 'list', label: 'Объекты', required: true, min: 2,
        fields: {
          id: { type: 'id', label: 'id', required: true },
          text: { type: 'richtext', label: 'Объект', required: true },
          category: { type: 'id', label: 'Верная группа', required: true },
          explanation: { type: 'richtext', label: 'Объяснение' }
        }
      },
      summary: { type: 'content', label: 'Вывод после проверки' }
    },
    validate: function (b) {
      var cats = (b.categories || []).map(function (c) { return c.id; });
      return (b.items || []).filter(function (it) { return cats.indexOf(it.category) === -1; })
        .map(function (it) { return 'объект ' + it.id + ': нет группы ' + it.category; });
    },
    render: function (b, ctx) {
      var items = b.items.map(function (it, i) {
        var name = b.id + '-' + it.id;
        return '<li class="lrn-ex__item" data-item="' + esc(it.id) + '">' +
          '<p class="lrn-ex__text" id="' + esc(name) + '-t"><span class="lrn-ex__n">' + (i + 1) + '</span>' + rich(it.text, ctx) + '</p>' +
          '<div class="lrn-ex__choices" role="radiogroup" aria-labelledby="' + esc(name) + '-t">' +
          b.categories.map(function (c) {
            return '<label class="lrn-ex__choice"><input type="radio" name="' + esc(name) + '" value="' + esc(c.id) + '" disabled>' +
              '<span>' + esc(c.label) + '</span></label>';
          }).join('') + '</div>' +
          '<div class="lrn-ex__feedback" hidden></div></li>';
      }).join('');
      return '<section class="lrn-ex lrn-block" data-block="' + esc(b.id) + '" data-kind="exercise" id="' + esc(b.id) + '" aria-labelledby="' + esc(b.id) + '-title">' +
        '<header class="lrn-block__head">' + sticker('Проверь себя', 'lime') +
        '<h3 class="lrn-block__title" id="' + esc(b.id) + '-title">' + esc(b.title) + '</h3>' +
        '<p class="lrn-block__lead">' + rich(b.prompt, ctx) + '</p></header>' +
        '<ol class="lrn-ex__items">' + items + '</ol>' +
        '<div class="lrn-ex__actions"><button type="button" class="lrn-btn lrn-btn--primary" data-action="check" disabled>Проверить</button>' +
        '<button type="button" class="lrn-btn lrn-btn--ghost" data-action="retry" hidden>Попробовать ещё раз</button>' +
        '<span class="lrn-ex__count" data-count></span></div>' +
        '<div class="lrn-ex__result" data-result role="status" aria-live="polite" hidden></div>' +
        (b.summary ? '<div class="lrn-ex__summary" hidden>' + content(b.summary, ctx) + '</div>' : '') +
        '<noscript><p class="lrn-noscript">Упражнение работает при включённом JavaScript.</p></noscript></section>';
    }
  });

  /* ---------- Лаборатория (встраивание по ссылке) ---------- */

  reg('lab', {
    label: 'Лаборатория', group: 'interactive', idRequired: true,
    description: 'Лаборатория описана один раз (content/…/labs/*.yaml) и встраивается по ссылке: в разделе, на странице лабораторий, в практикуме.',
    fields: {
      lab: { type: 'ref', label: 'Лаборатория', required: true },
      scenario: { type: 'text', label: 'Сценарий по умолчанию' },
      lead: { type: 'richtext', label: 'Связка с текстом' }
    },
    render: function (b, ctx) {
      var lab = ctx.ref(b.lab);
      return '<section class="lrn-labbox lrn-block" data-block="' + esc(b.id) + '" data-kind="lab" data-lab="' + esc(lab.id) + '"' +
        (b.scenario ? ' data-scenario="' + esc(b.scenario) + '"' : '') + ' id="' + esc(b.id) + '" aria-labelledby="' + esc(b.id) + '-title">' +
        '<header class="lrn-block__head">' + sticker('Лаборатория', 'violet') +
        '<h3 class="lrn-block__title" id="' + esc(b.id) + '-title">' + esc(lab.title) + '</h3>' +
        (b.lead ? '<p class="lrn-block__lead">' + rich(b.lead, ctx) + '</p>' : '') +
        '<a class="lrn-labbox__open" href="' + esc(lab.href) + '">Открыть на отдельной странице</a></header>' +
        '<div class="lrn-lab" data-lab-root><noscript><p class="lrn-noscript">Лаборатория работает при включённом JavaScript.</p></noscript></div>' +
        '<p class="lrn-block__status" data-status aria-live="polite"></p></section>';
    }
  });

  /* ---------- Связь с видеолекцией ---------- */

  reg('video-moment', {
    label: 'Фрагмент видеолекции', group: 'link',
    fields: {
      moment: { type: 'ref', label: 'Фрагмент', required: true },
      note: { type: 'richtext', label: 'Пояснение' }
    },
    render: function (b, ctx) {
      var m = ctx.ref(b.moment);
      if (!m || m.hidden) return '';
      return '<aside class="lrn-vm"' + idAttr(b) + '>' +
        '<a class="lrn-vm__link" href="' + esc(m.href) + '" data-moment="' + esc(b.moment) + '">' +
        '<span class="lrn-vm__play" aria-hidden="true">▶</span>' +
        '<span class="lrn-vm__text"><span class="lrn-vm__kicker">В видеолекции · ' + esc(m.time) + '</span>' +
        '<span class="lrn-vm__title">' + esc(m.title) + '</span></span></a>' +
        (b.note ? '<p class="lrn-vm__note">' + rich(b.note, ctx) + '</p>' : '') + '</aside>';
    }
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = LRN;
})(typeof window !== 'undefined' ? window : globalThis);
