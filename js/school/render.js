/**
 * Школа: отрисовка статических страниц из реестра SCH (js/school/registry.js).
 *
 * Чистые функции: данные → HTML-строка. Вызываются при сборке
 * (scripts/build-school.js) в Node.js; в браузере не нужны.
 * Каждый компонент лекции — отдельная функция, которая возвращает
 * пустую строку, если содержимого нет: отсутствующий материал не
 * отображается, «заглушек» на странице не бывает.
 *
 * Разметка текстов в данных: **полужирный**, *курсив*; всё остальное
 * экранируется.
 */
(function (root) {
  'use strict';

  var SCH = root.SCH || (root.SCH = {});
  var render = SCH.render = {};

  var SCHOOL_SHORT = 'Школа';

  /* ---------- Помощники ---------- */

  function esc(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /** Экранирование и **полужирный** / *курсив*. */
  function inline(text) {
    return esc(text)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  }

  /** Текст без разметки — для title, description, aria-label. */
  function plain(text) {
    return String(text).replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1');
  }

  function list(value) {
    if (value === undefined || value === null) return [];
    return Array.isArray(value) ? value : [value];
  }

  function plural(n, one, few, many) {
    var mod10 = n % 10;
    var mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  /** Относительная ссылка со страницы from на страницу или файл to (оба — пути от корня сайта). */
  function rel(from, to) {
    var fromDirs = from.split('/').filter(Boolean);
    var toParts = to.split('/').filter(Boolean);
    var toIsDir = /\/$/.test(to);
    var toDirs = toIsDir ? toParts : toParts.slice(0, -1);
    var k = 0;
    while (k < fromDirs.length && k < toDirs.length && fromDirs[k] === toDirs[k]) k++;
    var out = '';
    for (var i = k; i < fromDirs.length; i++) out += '../';
    var rest = toParts.slice(k).join('/');
    out += rest + (toIsDir && rest ? '/' : '');
    return out || './';
  }

  /** id для атрибутов: CVL-1-1-LAB-1 → cvl-1-1-lab-1. */
  function domId(value) {
    return String(value).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  }

  function fileSize(bytes) {
    if (!(bytes > 0)) return '';
    if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' КБ';
    return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' МБ';
  }

  /* ---------- Блоки содержания ---------- */

  function renderBlock(block) {
    if (typeof block === 'string') return '<p>' + inline(block) + '</p>';
    switch (block.type) {
      case 'p':
        return '<p>' + inline(block.text) + '</p>';
      case 'list': {
        var tag = block.ordered ? 'ol' : 'ul';
        return '<' + tag + '>' + block.items.map(function (item) { return '<li>' + inline(item) + '</li>'; }).join('') + '</' + tag + '>';
      }
      case 'table':
        return renderTable(block);
      case 'note':
        return '<div class="callout">' +
          (block.title ? '<p class="callout__title">' + inline(block.title) + '</p>' : '') +
          '<p>' + inline(block.text) + '</p></div>';
      case 'quote':
        return '<blockquote class="quote"><p>' + inline(block.text) + '</p>' +
          (block.source ? '<footer class="quote__source">' + inline(block.source) + '</footer>' : '') +
          '</blockquote>';
      case 'definition':
        return '<div class="definition"><p class="definition__label">Записываем</p><p><strong>' + inline(block.term) + '</strong> — ' + inline(block.text) + '</p></div>';
      default:
        throw new Error('SCH.render: неизвестный блок ' + block.type);
    }
  }

  /** Таблица: на узком экране строки превращаются в карточки (подписи — из data-label). */
  function renderTable(block) {
    var head = block.head;
    var label = block.caption ? plain(block.caption) : 'Таблица';
    return '<div class="table-wrap" role="region" aria-label="' + esc(label) + '" tabindex="0">' +
      '<table class="sch-table">' +
      (block.caption ? '<caption>' + inline(block.caption) + '</caption>' : '') +
      '<thead><tr>' + head.map(function (h) { return '<th scope="col">' + inline(h) + '</th>'; }).join('') + '</tr></thead>' +
      '<tbody>' + block.rows.map(function (row) {
        return '<tr>' + row.map(function (cell, i) {
          if (i === 0) return '<th scope="row">' + inline(cell) + '</th>';
          return '<td data-label="' + esc(plain(head[i])) + '">' + inline(cell) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function renderBlocks(blocks) {
    return list(blocks).map(renderBlock).join('\n');
  }
  render.blocks = renderBlocks;

  /* ---------- Каркас страницы ---------- */

  var ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%236046E0'/%3E%3Ctext x='16' y='22' font-family='Arial' font-size='15' font-weight='700' fill='white' text-anchor='middle'%3EАА%3C/text%3E%3C/svg%3E";

  /**
   * page: { path, title, description, image?, ogType?, body, scripts? }
   * path — путь страницы от корня сайта (school/social/).
   */
  function layout(page) {
    var schoolTitle = SCH.school.title;
    var fullTitle = page.title === schoolTitle ? schoolTitle : page.title + ' · ' + schoolTitle;
    var url = SCH.SITE_URL + '/' + page.path;
    var head = [
      '<!DOCTYPE html>',
      '<!-- Страница собрана scripts/build-school.js из data/school/. Не редактируйте вручную: измените данные и пересоберите. -->',
      '<html lang="ru" class="no-js">',
      '<head>',
      '  <meta charset="UTF-8">',
      '  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
      '  <title>' + esc(fullTitle) + '</title>',
      '  <meta name="description" content="' + esc(page.description) + '">',
      '  <link rel="canonical" href="' + esc(url) + '">',
      '  <meta property="og:type" content="' + (page.ogType || 'website') + '">',
      '  <meta property="og:site_name" content="' + esc(schoolTitle) + '">',
      '  <meta property="og:title" content="' + esc(page.title) + '">',
      '  <meta property="og:description" content="' + esc(page.description) + '">',
      '  <meta property="og:url" content="' + esc(url) + '">'
    ];
    if (page.image) {
      head.push('  <meta property="og:image" content="' + esc(SCH.SITE_URL + '/' + page.image) + '">');
      head.push('  <meta name="twitter:card" content="summary_large_image">');
    }
    head.push(
      '  <meta name="theme-color" content="#6046E0">',
      '  <link rel="icon" href="' + ICON + '">',
      '  <script>document.documentElement.className = document.documentElement.className.replace(\'no-js\', \'js\');</script>',
      '  <link rel="stylesheet" href="' + rel(page.path, 'css/styles.css') + '">',
      '  <link rel="stylesheet" href="' + rel(page.path, 'css/school.css') + '">',
      '</head>'
    );
    var body = [
      '<body class="school">',
      '  <a class="skip-link" href="#main">Перейти к содержанию</a>',
      topbar(page.path),
      '  <main class="sch-main" id="main" tabindex="-1">',
      page.body,
      '  </main>',
      '  <footer class="footer">Андрей Авдеенков · ' + esc(schoolTitle) + '</footer>'
    ];
    (page.scripts || []).forEach(function (src) {
      body.push('  <script src="' + rel(page.path, src) + '" defer></script>');
    });
    body.push('</body>', '</html>', '');
    return head.concat(body).join('\n');
  }

  function topbar(path) {
    return [
      '  <header class="topbar">',
      '    <div class="topbar__inner">',
      '      <a class="brand" href="' + rel(path, SCH.pathOf('school')) + '" aria-label="' + esc(SCH.school.title) + ' — на главную школы">',
      '        <span class="brand__logo" aria-hidden="true">АА</span>',
      '        <span class="brand__text">',
      '          <span class="brand__title">Андрей Авдеенков</span>',
      '          <span class="brand__subtitle">' + esc(SCH.school.title) + '</span>',
      '        </span>',
      '      </a>',
      '      <nav class="site-nav" aria-label="Направления">',
      '        <a class="site-nav__link" href="' + rel(path, 'index.html') + '">ЕГЭ</a>',
      '        <a class="site-nav__link" href="' + rel(path, 'olympiad.html') + '">Олимпиады</a>',
      '        <a class="site-nav__link" href="' + rel(path, SCH.pathOf('school')) + '" aria-current="' + (path === SCH.pathOf('school') ? 'page' : 'true') + '">' + SCHOOL_SHORT + '</a>',
      '      </nav>',
      '    </div>',
      '  </header>'
    ].join('\n');
  }

  /** Хлебные крошки: items = [{ title, path }], последний — текущая страница. */
  function crumbs(path, items) {
    return '<nav class="crumbs" aria-label="Путь по школе"><ol class="crumbs__list">' +
      items.map(function (item, i) {
        if (i === items.length - 1) return '<li><span aria-current="page">' + esc(item.title) + '</span></li>';
        return '<li><a href="' + rel(path, item.path) + '">' + esc(item.title) + '</a></li>';
      }).join('') + '</ol></nav>';
  }

  function lead(paragraphs, className) {
    var items = list(paragraphs);
    if (items.length === 0) return '';
    return '<div class="' + className + '">' + items.map(function (p) { return '<p>' + inline(p) + '</p>'; }).join('') + '</div>';
  }

  function description(paragraphs, fallback) {
    var first = list(paragraphs)[0];
    var text = plain(first || fallback);
    return text.length > 200 ? text.slice(0, 197).replace(/\s+\S*$/, '') + '…' : text;
  }

  function section(id, title, inner, extraClass) {
    if (!inner) return '';
    return '<section class="sch-section' + (extraClass ? ' ' + extraClass : '') + '" id="' + id + '" aria-labelledby="' + id + '-title">' +
      '<h2 class="sch-section__title" id="' + id + '-title">' + esc(title) + '</h2>' + inner + '</section>';
  }

  /* ---------- Компоненты лекции ---------- */

  /**
   * Видео: превью-«фасад», плеер загружается по нажатию (js/school/lecture.js).
   * Если платформ несколько — переключатель «Смотреть на: YouTube | VK Видео | RuTube»;
   * без JavaScript остаются обычные ссылки на ролик на каждой платформе.
   */
  render.video = function (lecture, ctx) {
    var video = lecture.video;
    if (!video) return '';
    var sources = SCH.videoSources(video);
    var first = sources[0];
    var title = plain(lecture.title);
    var poster = video.poster ? esc(video.poster) : esc(first.poster || '');
    var label = function (s) { return 'Смотреть видеолекцию «' + title + '» — ' + s.title; };
    var switcher = sources.length < 2 ? '' :
      '<div class="video-sources" role="group" aria-label="Платформа для просмотра" data-video-sources>' +
      '<span class="video-sources__label" aria-hidden="true">Смотреть на:</span>' +
      sources.map(function (s, i) {
        return '<button type="button" class="video-source" data-video-source="' + s.id + '" data-embed="' + esc(s.embed) +
          '" data-watch="' + esc(s.watch) + '" data-label="' + esc(label(s)) + '" aria-pressed="' + (i === 0) + '">' + esc(s.title) + '</button>';
      }).join('') + '</div>';
    return '<section class="video-block" aria-label="Видеолекция">' +
      '<div class="video" data-video data-title="' + esc(title) + '" data-provider="' + first.id + '" data-embed="' + esc(first.embed) + '">' +
      '<a class="video__facade" href="' + esc(first.watch) + '" data-video-play aria-label="' + esc(label(first)) + '">' +
      (poster ? '<img class="video__poster" src="' + poster + '" width="1280" height="720" alt="" decoding="async" fetchpriority="high">' : '') +
      '<span class="video__play" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span>' +
      '</a></div>' +
      '<div class="video-block__bar">' + switcher +
      '<p class="video-block__links">' + sources.map(function (s) {
        return '<a href="' + esc(s.watch) + '" target="_blank" rel="noopener" data-video-link="' + s.id + '">Открыть на ' + esc(s.title) + '</a>';
      }).join('<span aria-hidden="true">·</span>') + '</p></div>' +
      (ctx.hasLabs ? '<p class="video-block__hint">Когда в видео появится «' + esc(ctx.course.labTitle) + '», остановите его и решите задачу ниже.</p>' : '') +
      '</section>';
  };

  render.outcomes = function (lecture) {
    var items = list(lecture.outcomes);
    if (items.length === 0) return '';
    return section('outcomes', 'После лекции вы сможете',
      '<ul class="outcomes">' + items.map(function (o) { return '<li>' + inline(o) + '</li>'; }).join('') + '</ul>');
  };

  render.theory = function (lecture) {
    if (!lecture.theory) return '';
    return section('theory', 'Теоретический материал', '<div class="prose">' + renderBlocks(lecture.theory) + '</div>');
  };

  render.materials = function (lecture, ctx) {
    var items = list(lecture.materials);
    if (items.length === 0) return '';
    var files = ctx.files || {};
    return section('materials', 'Материалы лекции', '<ul class="materials">' + items.map(function (m) {
      var info = m.file ? (files[m.file] || {}) : {};
      var href = m.file ? esc(m.file) : esc(m.href);
      var ext = m.file ? m.file.split('.').pop().toUpperCase() : '';
      var meta = [SCH.MATERIAL_KINDS[m.kind], ext,
        info.pages ? info.pages + ' ' + plural(info.pages, 'страница', 'страницы', 'страниц') : '',
        fileSize(info.bytes)].filter(Boolean).join(' · ');
      return '<li><a class="material" href="' + href + '"' + (m.file ? '' : ' target="_blank" rel="noopener"') + '>' +
        '<span class="material__icon" aria-hidden="true">' + (ext || '↗') + '</span>' +
        '<span class="material__body"><span class="material__title">' + inline(m.title) + '</span>' +
        (m.description ? '<span class="material__desc">' + inline(m.description) + '</span>' : '') +
        '<span class="material__meta">' + esc(meta) + '</span></span></a></li>';
    }).join('') + '</ul>');
  };

  function renderLab(lab, ctx) {
    var id = domId(lab.id);
    var label = ctx.course.labTitle + ' № ' + lab.number;
    return '<article class="lab" id="' + id + '" data-lab="' + esc(lab.id) + '" aria-labelledby="' + id + '-title">' +
      '<header class="lab__head">' +
      '<p class="lab__eyebrow">' + esc(label) + '</p>' +
      '<h3 class="lab__title" id="' + id + '-title">' + inline(lab.title) + '</h3>' +
      '<p class="lab__time">' + (lab.duration ? '<span class="lab__badge">' + esc(lab.duration) + '</span>' : '') +
      'Остановите видео и решите самостоятельно</p>' +
      '</header>' +
      '<div class="lab__part"><h4 class="lab__label">Ситуация</h4><div class="prose">' + renderBlocks(lab.situation) + '</div></div>' +
      '<div class="lab__part"><h4 class="lab__label">Задание</h4><div class="prose">' + renderBlocks(lab.task) + '</div></div>' +
      '<div class="lab__workspace" data-lab-workspace>' +
      '<label class="lab__label" for="' + id + '-answer">Ваш ответ</label>' +
      '<textarea class="lab__answer" id="' + id + '-answer" rows="6" data-lab-answer aria-describedby="' + id + '-status"' +
      (lab.placeholder ? ' placeholder="' + esc(lab.placeholder) + '"' : '') + '></textarea>' +
      '<p class="lab__status" id="' + id + '-status" data-lab-status aria-live="polite">Ответ сохраняется только в этом браузере.</p>' +
      '<div class="lab__actions">' +
      '<button type="button" class="btn btn--primary" data-lab-reveal disabled>Сравнить с авторским разбором</button>' +
      '<button type="button" class="btn btn--ghost" data-lab-reveal-paper>Ответ записан в тетради — показать разбор</button>' +
      '</div></div>' +
      '<section class="lab__analysis" id="' + id + '-analysis" data-lab-analysis aria-labelledby="' + id + '-analysis-title" tabindex="-1">' +
      '<h4 class="lab__analysis-title" id="' + id + '-analysis-title">Авторский разбор</h4>' +
      '<div class="prose">' + renderBlocks(lab.analysis) + '</div>' +
      '<button type="button" class="btn btn--ghost btn--sm lab__hide" data-lab-hide>Скрыть разбор</button>' +
      '</section>' +
      '</article>';
  }

  render.labs = function (lecture, ctx) {
    var labs = list(lecture.labs);
    if (labs.length === 0) return '';
    var title = labs.length === 1 ? ctx.course.labTitle : ctx.course.labTitle + ': задачи лекции';
    return section('lab', title, labs.map(function (lab) { return renderLab(lab, ctx); }).join(''), 'sch-section--lab');
  };

  render.concepts = function (lecture) {
    var items = list(lecture.concepts);
    if (items.length === 0) return '';
    return section('concepts', 'Ключевые понятия', '<dl class="concepts">' + items.map(function (c) {
      return '<div class="concept"><dt class="concept__term">' + inline(c.term) +
        (c.original ? ' <span class="concept__original">' + inline(c.original) + '</span>' : '') + '</dt>' +
        '<dd class="concept__def">' + inline(c.definition) +
        (c.note ? '<span class="concept__note">' + inline(c.note) + '</span>' : '') + '</dd></div>';
    }).join('') + '</dl>');
  };

  render.takeaways = function (lecture) {
    if (!lecture.takeaways) return '';
    return section('takeaways', 'Зафиксируйте в конспекте', '<ol class="takeaways">' + list(lecture.takeaways).map(function (t) {
      return '<li>' + (typeof t === 'string' ? inline(t) : renderBlock(t)) + '</li>';
    }).join('') + '</ol>');
  };

  render.literature = function (lecture) {
    var items = list(lecture.literature);
    if (items.length === 0) return '';
    return section('literature', 'Дополнительная литература', '<ul class="links-list">' + items.map(function (l) {
      var title = l.href ? '<a href="' + esc(l.href) + '" target="_blank" rel="noopener">' + inline(l.title) + '</a>' : inline(l.title);
      return '<li>' + title + (l.note ? '<span class="links-list__note">' + inline(l.note) + '</span>' : '') + '</li>';
    }).join('') + '</ul>');
  };

  /** Ссылки на задания тренажёра: href — путь от корня сайта (olympiad.html#/…). */
  render.practice = function (lecture, ctx) {
    var items = list(lecture.practice);
    if (items.length === 0) return '';
    return section('practice', 'Задания тренажёра по теме', '<ul class="links-list">' + items.map(function (p) {
      var href = /^https?:/.test(p.href) ? p.href : rel(ctx.path, p.href);
      return '<li><a href="' + esc(href) + '">' + inline(p.title) + '</a>' + (p.note ? '<span class="links-list__note">' + inline(p.note) + '</span>' : '') + '</li>';
    }).join('') + '</ul>');
  };

  /** Главы учебника по теме лекции (course.chapters[].lectures содержит номер лекции). */
  render.book = function (lecture, ctx) {
    var chapters = SCH.publishedChapters(ctx.course.id).filter(function (ch) { return (ch.lectures || []).indexOf(lecture.number) !== -1; });
    if (chapters.length === 0) return '';
    return section('book', 'Учебник по теме лекции', '<p class="sch-section__note">Глава учебника объясняет ту же тему подробнее: с первоисточниками, моделями и заданиями. Её можно читать и без видео.</p>' +
      '<ol class="lecture-list">' + chapters.map(function (ch) { return chapterCard(ctx.path, ch); }).join('') + '</ol>');
  };

  function chapterCard(fromPath, ch) {
    return '<li><a class="lecture-card" href="' + rel(fromPath, SCH.pathOf('chapter', ch)) + '">' +
      '<span class="lecture-card__num">Гл. ' + esc(ch.number) + '</span>' +
      '<span class="lecture-card__body"><span class="lecture-card__title">' + inline(ch.title) + '</span>' +
      '<span class="lecture-card__meta">' + esc(['Интерактивная глава'].concat(ch.lectures && ch.lectures.length ? ['к лекции ' + ch.lectures.join(', ')] : []).join(' · ')) + '</span>' +
      (ch.subtitle ? '<span class="lecture-card__meta">' + inline(ch.subtitle) + '</span>' : '') + '</span>' +
      '<span class="lecture-card__arrow" aria-hidden="true">→</span></a></li>';
  }

  render.pager = function (lecture, ctx) {
    var n = SCH.neighbours(lecture);
    var coursePath = SCH.pathOf('course', ctx.course);
    function link(l, dir) {
      if (!l) return '<span class="pager__slot" aria-hidden="true"></span>';
      return '<a class="pager__link pager__link--' + dir + '" href="' + rel(ctx.path, SCH.pathOf('lecture', l)) + '" rel="' + dir + '">' +
        '<span class="pager__dir">' + (dir === 'prev' ? '← Предыдущая' : 'Следующая →') + ' · ' + esc(l.number) + '</span>' +
        '<span class="pager__title">' + inline(l.title) + '</span></a>';
    }
    return '<nav class="pager" aria-label="Лекции курса">' + link(n.prev, 'prev') +
      '<a class="pager__course" href="' + rel(ctx.path, coursePath) + '">Все материалы курса «' + esc(ctx.course.title) + '»</a>' +
      link(n.next, 'next') + '</nav>';
  };

  /** Метки содержимого лекции: для шапки и карточки в списке курса. */
  function features(lecture, course) {
    var out = [];
    if (lecture.video) out.push('Видеолекция');
    if (list(lecture.labs).length) out.push(course.labTitle);
    if (list(lecture.concepts).length) out.push('Ключевые понятия');
    if (SCH.publishedChapters(course.id).some(function (ch) { return (ch.lectures || []).indexOf(lecture.number) !== -1; })) out.push('Глава учебника');
    list(lecture.materials).forEach(function (m) {
      var label = SCH.MATERIAL_KINDS[m.kind];
      if (out.indexOf(label) === -1) out.push(label);
    });
    return out;
  }

  var TOC = [
    ['outcomes', 'Результаты обучения'],
    ['theory', 'Теоретический материал'],
    ['materials', 'Материалы'],
    ['lab', null],
    ['concepts', 'Ключевые понятия'],
    ['takeaways', 'Конспект'],
    ['literature', 'Литература'],
    ['book', 'Учебник'],
    ['practice', 'Задания тренажёра']
  ];

  /* ---------- Страницы ---------- */

  render.lecturePage = function (lecture, opts) {
    var course = SCH.course(lecture.course);
    var direction = SCH.direction(course.direction);
    var path = SCH.pathOf('lecture', lecture);
    var ctx = { path: path, course: course, direction: direction, files: (opts && opts.files) || {}, hasLabs: list(lecture.labs).length > 0 };

    var parts = {
      outcomes: render.outcomes(lecture, ctx),
      theory: render.theory(lecture, ctx),
      materials: render.materials(lecture, ctx),
      lab: render.labs(lecture, ctx),
      concepts: render.concepts(lecture, ctx),
      takeaways: render.takeaways(lecture, ctx),
      literature: render.literature(lecture, ctx),
      book: render.book(lecture, ctx),
      practice: render.practice(lecture, ctx)
    };
    var toc = TOC.filter(function (t) { return parts[t[0]]; });
    var main = toc.map(function (t) { return parts[t[0]]; }).join('\n');

    var tocHtml = toc.length < 2 ? '' :
      '<aside class="lecture-aside"><nav class="toc" aria-label="Разделы лекции"><p class="toc__title">В этой лекции</p><ol>' +
      toc.map(function (t) { return '<li><a href="#' + t[0] + '">' + esc(t[1] || course.labTitle) + '</a></li>'; }).join('') +
      '</ol></nav></aside>';

    var meta = features(lecture, course);
    var body = [
      '<div class="sch-wrap">',
      crumbs(path, [
        { title: SCHOOL_SHORT, path: SCH.pathOf('school') },
        { title: direction.title, path: SCH.pathOf('direction', direction) },
        { title: course.title, path: SCH.pathOf('course', course) },
        { title: 'Лекция ' + lecture.number, path: path }
      ]),
      '<header class="lecture-hero">',
      '<p class="lecture-hero__eyebrow"><span class="lecture-num">Лекция ' + esc(lecture.number) + '</span><a href="' + rel(path, SCH.pathOf('course', course)) + '">' + esc(course.title) + '</a></p>',
      '<h1 class="lecture-hero__title">' + inline(lecture.title) + '</h1>',
      lead(lecture.lead, 'lecture-hero__lead'),
      meta.length ? '<ul class="tags" aria-label="Что есть в лекции">' + meta.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>' : '',
      '</header>',
      render.video(lecture, ctx),
      '<div class="lecture-layout' + (tocHtml ? '' : ' lecture-layout--single') + '">',
      '<div class="lecture-content">', main, '</div>',
      tocHtml,
      '</div>',
      render.pager(lecture, ctx),
      '</div>'
    ].filter(Boolean).join('\n');

    return layout({
      path: path,
      title: plain(lecture.title),
      description: description(lecture.lead, lecture.title),
      image: lecture.video && lecture.video.poster ? path + lecture.video.poster : null,
      ogType: lecture.video ? 'video.other' : 'article',
      body: body,
      scripts: ['js/school/lecture.js']
    });
  };

  render.coursePage = function (course) {
    var direction = SCH.direction(course.direction);
    var path = SCH.pathOf('course', course);
    var lectures = SCH.publishedLectures(course.id);
    var chapters = SCH.publishedChapters(course.id);
    var practice = list(course.practice);
    var body = [
      '<div class="sch-wrap sch-wrap--narrow">',
      crumbs(path, [
        { title: SCHOOL_SHORT, path: SCH.pathOf('school') },
        { title: direction.title, path: SCH.pathOf('direction', direction) },
        { title: course.title, path: path }
      ]),
      '<header class="page-hero">',
      '<p class="page-hero__eyebrow">' + esc(direction.title) + ' · курс</p>',
      '<h1 class="page-hero__title">' + inline(course.title) + '</h1>',
      lead(course.lead, 'page-hero__lead'),
      '</header>',
      '<section class="sch-section" aria-labelledby="lectures-title">',
      '<h2 class="sch-section__title" id="lectures-title">Лекции <span class="count">' + lectures.length + '</span></h2>',
      '<ol class="lecture-list">' + lectures.map(function (l) {
        return '<li><a class="lecture-card" href="' + rel(path, SCH.pathOf('lecture', l)) + '">' +
          '<span class="lecture-card__num">' + esc(l.number) + '</span>' +
          '<span class="lecture-card__body"><span class="lecture-card__title">' + inline(l.title) + '</span>' +
          '<span class="lecture-card__meta">' + esc(features(l, course).join(' · ')) + '</span></span>' +
          '<span class="lecture-card__arrow" aria-hidden="true">→</span></a></li>';
      }).join('') + '</ol>',
      '</section>',
      chapters.length ? '<section class="sch-section" aria-labelledby="book-title"><h2 class="sch-section__title" id="book-title">Учебник <span class="count">' + chapters.length + '</span></h2>' +
        '<p class="sch-section__note">Интерактивные главы: подробное изложение темы с первоисточниками, моделями и заданиями. Главы можно читать без видео.</p>' +
        '<ol class="lecture-list">' + chapters.map(function (ch) { return chapterCard(path, ch); }).join('') + '</ol></section>' : '',
      practice.length ? '<section class="sch-section" aria-labelledby="practice-title"><h2 class="sch-section__title" id="practice-title">Практикум</h2>' +
        '<ul class="links-list">' + practice.map(function (pr) { return '<li><a href="' + esc(/^https?:/.test(pr.href) ? pr.href : rel(path, pr.href)) + '">' + inline(pr.title) + '</a>' + (pr.note ? '<span class="links-list__note">' + inline(pr.note) + '</span>' : '') + '</li>'; }).join('') + '</ul></section>' : '',
      '</div>'
    ].filter(Boolean).join('\n');
    return layout({ path: path, title: plain(course.title), description: description(course.lead, course.title), body: body });
  };

  function courseCard(fromPath, course) {
    var count = SCH.publishedLectures(course.id).length;
    return '<li><a class="course-card" href="' + rel(fromPath, SCH.pathOf('course', course)) + '">' +
      '<span class="course-card__title">' + inline(course.title) + '</span>' +
      (list(course.lead)[0] ? '<span class="course-card__lead">' + inline(list(course.lead)[0]) + '</span>' : '') +
      '<span class="course-card__meta">' + count + ' ' + plural(count, 'лекция', 'лекции', 'лекций') + '</span></a></li>';
  }

  render.directionPage = function (direction) {
    var path = SCH.pathOf('direction', direction);
    var courses = SCH.publishedCourses(direction.id);
    var body = [
      '<div class="sch-wrap sch-wrap--narrow">',
      crumbs(path, [
        { title: SCHOOL_SHORT, path: SCH.pathOf('school') },
        { title: direction.title, path: path }
      ]),
      '<header class="page-hero">',
      '<p class="page-hero__eyebrow">' + esc(SCH.school.title) + '</p>',
      '<h1 class="page-hero__title">' + inline(direction.title) + '</h1>',
      lead(direction.lead, 'page-hero__lead'),
      '</header>',
      '<section class="sch-section" aria-labelledby="courses-title">',
      '<h2 class="sch-section__title" id="courses-title">Курсы</h2>',
      '<ul class="course-list">' + courses.map(function (c) { return courseCard(path, c); }).join('') + '</ul>',
      '</section>',
      '</div>'
    ].filter(Boolean).join('\n');
    return layout({ path: path, title: plain(direction.title), description: description(direction.lead, direction.title + ': курсы и лекции'), body: body });
  };

  render.schoolPage = function () {
    var path = SCH.pathOf('school');
    var directions = SCH.publishedDirections();
    var body = [
      '<div class="sch-wrap sch-wrap--narrow">',
      '<header class="page-hero page-hero--school">',
      '<h1 class="page-hero__title">' + inline(SCH.school.title) + '</h1>',
      lead(SCH.school.lead, 'page-hero__lead'),
      '</header>',
      directions.map(function (d) {
        var dPath = SCH.pathOf('direction', d);
        return '<section class="sch-section direction" aria-labelledby="dir-' + d.id + '">' +
          '<h2 class="sch-section__title direction__title" id="dir-' + d.id + '"><a href="' + rel(path, dPath) + '">' + esc(d.title) + '</a></h2>' +
          lead(d.lead, 'direction__lead') +
          '<ul class="course-list">' + SCH.publishedCourses(d.id).map(function (c) { return courseCard(path, c); }).join('') + '</ul>' +
          '</section>';
      }).join('\n'),
      '</div>'
    ].filter(Boolean).join('\n');
    return layout({ path: path, title: SCH.school.title, description: description(SCH.school.lead, SCH.school.title), body: body });
  };

  /** Все страницы школы: [{ path, html }]. files(lecture) → { 'имя-файла': { bytes, pages } }. */
  render.site = function (files) {
    var pages = [{ path: SCH.pathOf('school'), html: render.schoolPage() }];
    SCH.publishedDirections().forEach(function (d) {
      pages.push({ path: SCH.pathOf('direction', d), html: render.directionPage(d) });
      SCH.publishedCourses(d.id).forEach(function (c) {
        pages.push({ path: SCH.pathOf('course', c), html: render.coursePage(c) });
        SCH.publishedLectures(c.id).forEach(function (l) {
          pages.push({ path: SCH.pathOf('lecture', l), html: render.lecturePage(l, { files: files ? files(l) : {} }) });
        });
      });
    });
    return pages;
  };

  render._internal = { esc: esc, inline: inline, rel: rel, fileSize: fileSize };
})(typeof window !== 'undefined' ? window : globalThis);
