'use strict';

/**
 * Подготовка страниц школы из авторского контента (content/).
 *
 *   node scripts/build-learn.js           — проверить контент и записать страницы
 *   node scripts/build-learn.js --check   — проверить, что записанные страницы соответствуют контенту
 *
 * Контент → канонические документы (lrn-doc/1) → проверка по реестру блоков →
 * статические HTML-страницы (текст читается без JavaScript) + данные для
 * интерактивных блоков внутри страницы. Сгенерированные страницы вручную не правятся.
 *
 * Иерархия: Школа (content/school.yaml) → Курс (content/<курс>/course.yaml) →
 * Тема (content/<курс>/<тема>/topic.yaml) → ресурсы темы: учебник (book/*.md),
 * видеолекция (video.yaml), лаборатории (labs/*.yaml), практикум, первоисточники, дневник.
 * Каждый ресурс описан один раз и связан с остальными по id (ref:…).
 */
const fs = require('node:fs');
const path = require('node:path');
const YAML = require('yaml');
const LRN = require('../js/learn/core.js');
require('../js/learn/blocks.js');
require('../js/learn/labs/choice.js');
const md = require('./learn/markdown.js');

const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const CONTENT = path.join(ROOT, 'content');
const esc = LRN.esc;

const LAB_SCRIPTS = { 'choice-cost': 'js/learn/labs/choice.js' };

function readYaml(file) {
  return YAML.parse(fs.readFileSync(file, 'utf8'));
}

/* ---------- Загрузка контента ---------- */

function load() {
  const errors = [];
  const school = readYaml(path.join(CONTENT, 'school.yaml'));
  const media = readYaml(path.join(CONTENT, 'media.yaml'));
  const courses = school.courses.map((slug) => {
    const dir = path.join(CONTENT, slug);
    const course = readYaml(path.join(dir, 'course.yaml'));
    course.dir = dir;
    const glossaryFile = path.join(CONTENT, 'glossary', `${course.id}.yaml`);
    course.glossary = fs.existsSync(glossaryFile) ? readYaml(glossaryFile) : [];
    course.topics = course.topics.map((tslug) => {
      const tdir = path.join(dir, tslug);
      const topic = readYaml(path.join(tdir, 'topic.yaml'));
      topic.dir = tdir;
      topic.course = course;
      topic.allSections = topic.book.sections.map((s) => {
        if (!s.file) return { ...s, status: s.status || 'planned' };
        const file = path.join(tdir, s.file);
        const doc = md.parse(fs.readFileSync(file, 'utf8'), path.relative(ROOT, file));
        if (doc.meta.id !== s.id) errors.push(`${s.file}: id в паспорте (${doc.meta.id}) не совпадает с topic.yaml (${s.id})`);
        // status: draft — файл есть, но раздел ещё не публикуется.
        if (s.status === 'draft') return { ...s, status: 'planned', draft: true, doc, file };
        // demo: в паспорте — демонстрационный текст; на сайт попадает только после замены авторским.
        if (doc.meta.demo) return { ...s, status: 'planned', demo: true, doc, file };
        return { ...s, status: 'published', doc, file };
      });
      // Ученик видит только опубликованные параграфы: черновики, демонстрационные тексты
      // и запланированные разделы остаются в репозитории (allSections), но не выводятся
      // ни в списках, ни в навигации, ни в прогрессе. Опубликовали — появились сами.
      topic.sections = topic.allSections.filter((s) => s.status === 'published');
      topic.video = topic.resources.video ? normalizeVideo(readYaml(path.join(tdir, topic.resources.video))) : null;
      topic.labs = (topic.resources.labs || []).map((f) => readYaml(path.join(tdir, f)));
      return topic;
    });
    return course;
  });
  return { school, media, courses, errors };
}

/**
 * Видеолекция: одна лекция на нескольких площадках (sources) и рабочий конспект (workbook).
 * Старый формат provider + videoId тоже понимается.
 */
const VIDEO_PLATFORMS = ['youtube', 'vk', 'rutube'];
function normalizeVideo(v) {
  const raw = { ...(v.sources || {}) };
  if (v.provider && v.videoId && !raw[v.provider]) raw[v.provider] = v.videoId;
  v.rawSources = raw;
  v.sources = Object.keys(raw).map((p) => LRN.videoSource(p, raw[p])).filter(Boolean);
  v.ready = v.sources.length > 0;
  const wb = typeof v.workbook === 'string' ? { file: v.workbook } : v.workbook;
  if (wb && wb.file) {
    const full = path.join(ROOT, wb.file);
    // Миниатюра первой страницы: поле cover или файл <имя PDF>-cover.webp рядом с PDF.
    const autoCover = wb.file.replace(/\.pdf$/i, '') + '-cover.webp';
    const cover = wb.cover || (fs.existsSync(path.join(ROOT, autoCover)) ? autoCover : null);
    v.workbook = {
      title: wb.title || 'Рабочий конспект', file: wb.file, pages: wb.pages,
      text: wb.text || 'Распечатайте конспект или откройте его рядом с видео. Заполняйте по ходу просмотра.',
      download: wb.download || null,
      exists: fs.existsSync(full), size: fs.existsSync(full) ? fs.statSync(full).size : 0,
      cover, coverExists: !cover || fs.existsSync(path.join(ROOT, cover)),
      coverSize: cover && fs.existsSync(path.join(ROOT, cover)) ? imageSize(path.join(ROOT, cover)) : null
    };
  } else v.workbook = null;
  v.posterExists = !v.poster || fs.existsSync(path.join(ROOT, v.poster));
  v.posterSet = v.poster && v.posterExists ? posterVariants(v.poster) : [];
  v.showMoments = v.showMoments !== false;
  return v;
}

// Облегчённые копии обложки рядом с исходным файлом: <имя>-640.avif, <имя>-1280.webp и т. п.
// Браузер выбирает подходящий формат и размер; исходный JPG остаётся запасным вариантом.
function posterVariants(file) {
  const base = file.replace(/\.[a-z0-9]+$/i, '');
  return [['avif', 'image/avif'], ['webp', 'image/webp']].map(([ext, type]) => {
    const files = [640, 1280].map((w) => [`${base}-${w}.${ext}`, w]).filter(([f]) => fs.existsSync(path.join(ROOT, f)));
    return files.length ? { type, files } : null;
  }).filter(Boolean);
}

function posterHtml(v, page, eager) {
  if (!v.poster || !v.posterExists) return '';
  const sources = v.posterSet.map((s) => `<source type="${s.type}" srcset="${s.files.map(([f, w]) => `${rel(page, f)} ${w}w`).join(', ')}" sizes="${POSTER_SIZES}">`).join('');
  return `<picture class="lrn-player__poster">${sources}<img src="${rel(page, v.poster)}" alt="" width="1280" height="720" ${eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'} decoding="async"></picture>`;
}
const POSTER_SIZES = '(max-width: 720px) 100vw, 800px';

/* ---------- Адреса ---------- */

const P = {
  school: () => 'courses/index.html',
  course: (c) => `${c.slug}/index.html`,
  glossary: (c) => `${c.slug}/glossary/index.html`,
  topic: (t) => `${t.course.slug}/${t.slug}/index.html`,
  section: (t, s) => `${t.course.slug}/${t.slug}/book/${s.id}/index.html`,
  video: (t) => `${t.course.slug}/${t.slug}/video/index.html`,
  lab: (t, l) => `${t.course.slug}/${t.slug}/labs/${l.id}/index.html`
};

/** Относительный адрес от страницы from к файлу to (оба — от корня сайта). */
function rel(from, to) {
  const r = path.posix.relative(path.posix.dirname(from), to);
  return r || path.posix.basename(to);
}

/* ---------- Ссылки внутри темы (ref:…) ---------- */

function resolver(topic, page) {
  const course = topic.course;
  return function ref(target) {
    const [kind, rest = ''] = target.split(/\/(.*)/s);
    const [id, anchor] = rest.split('#');
    if (kind === 'book') {
      const s = topic.allSections.find((x) => x.id === id);
      if (!s) return null;
      if (s.status !== 'published') return { planned: true, title: s.title };
      if (anchor && !LRN.blocks.collectIds(s.doc.blocks).includes(anchor)) return null;
      return { href: rel(page, P.section(topic, s)) + (anchor ? '#' + anchor : ''), title: s.title };
    }
    if (kind === 'video') {
      if (!topic.video) return null;
      if (!id) return { href: rel(page, P.video(topic)), title: topic.video.title };
      const m = topic.video.moments.find((x) => x.id === id);
      if (!m) return null;
      // Скрытые тайм-коды (showMoments: false): ссылка существует, но на страницах не показывается.
      return { href: rel(page, P.video(topic)) + '#' + m.id, title: m.title, time: m.at, id: m.id, hidden: !topic.video.showMoments };
    }
    if (kind === 'lab') {
      const l = topic.labs.find((x) => x.id === id);
      return l ? { href: rel(page, P.lab(topic, l)), title: l.title, id: l.id } : null;
    }
    if (kind === 'glossary') {
      const c = course.glossary.find((x) => x.id === id);
      return c ? { href: rel(page, P.glossary(course)) + '#' + c.id, title: c.term } : null;
    }
    if (['practicum', 'sources', 'diary'].includes(kind) && topic.resources[kind]) {
      return topic.resources[kind].status === 'planned' ? { planned: true, title: topic.resources[kind].title } : null;
    }
    return null;
  };
}

function renderCtx(site, topic, page, errors) {
  const course = topic.course;
  return {
    errors,
    asset: (p) => rel(page, p),
    concept: (id) => {
      const c = course.glossary.find((x) => x.id === id);
      return c ? { href: rel(page, P.glossary(course)) + '#' + c.id, title: c.term } : null;
    },
    ref: resolver(topic, page),
    media: (id) => site.media.find((m) => m.id === id) || null
  };
}

/* ---------- Проверка ---------- */

function validate(site) {
  const errors = [...site.errors];
  site.media.forEach((m) => {
    ['id', 'file', 'alt', 'width', 'height', 'credit', 'license'].forEach((k) => {
      if (m[k] === undefined || m[k] === '') errors.push(`media.yaml: ${m.id || '?'}: нет поля ${k}`);
    });
    if (m.file && !fs.existsSync(path.join(ROOT, m.file))) errors.push(`media.yaml: ${m.id}: нет файла ${m.file}`);
  });
  site.courses.forEach((course) => {
    const ids = course.glossary.map((c) => c.id);
    if (new Set(ids).size !== ids.length) errors.push(`словарь ${course.id}: id повторяются`);
    course.glossary.forEach((c) => (c.related || []).forEach((r) => {
      if (!ids.includes(r)) errors.push(`словарь ${course.id}: ${c.id}.related: нет понятия ${r}`);
    }));
    course.topics.forEach((topic) => {
      topic.sections.filter((s) => s.status === 'published').forEach((s) => {
        const where = path.relative(ROOT, s.file);
        const ctx = renderCtx(site, topic, P.section(topic, s), []);
        LRN.blocks.validate(s.doc.blocks, ctx, [], where).forEach((e) => errors.push(e));
        const blockIds = LRN.blocks.collectIds(s.doc.blocks);
        const dup = blockIds.filter((id, i) => blockIds.indexOf(id) !== i);
        if (dup.length) errors.push(`${where}: повторяются id блоков: ${[...new Set(dup)].join(', ')}`);
        ['id', 'title', 'lead'].forEach((k) => { if (!s.doc.meta[k]) errors.push(`${where}: в паспорте нет поля ${k}`); });
        if (s.doc.meta.moment && !ctx.ref(s.doc.meta.moment)) errors.push(`${where}: нет фрагмента ${s.doc.meta.moment}`);
        // Ошибки строчной разметки появляются при отрисовке.
        const renderErrors = [];
        LRN.blocks.render(s.doc.blocks, { ...ctx, errors: renderErrors });
        renderErrors.forEach((e) => errors.push(`${where}: ${e}`));
      });
      if (topic.video) {
        const v = topic.video;
        Object.keys(v.rawSources).forEach((p) => {
          if (!VIDEO_PLATFORMS.includes(p)) errors.push(`${topic.id}/video: sources — площадки ${VIDEO_PLATFORMS.join(', ')}, а не ${p}`);
          else if (v.rawSources[p] && !LRN.videoSource(p, v.rawSources[p])) errors.push(`${topic.id}/video: sources.${p} — не удалось распознать ссылку ${v.rawSources[p]}`);
        });
        if (!v.posterExists) errors.push(`${topic.id}/video: poster — нет файла ${v.poster}`);
        if (v.workbook && !v.workbook.exists) errors.push(`${topic.id}/video: workbook — нет файла ${v.workbook.file}`);
        if (v.workbook && !/\.pdf$/i.test(v.workbook.file)) errors.push(`${topic.id}/video: workbook — нужен PDF`);
        if (v.workbook && v.workbook.pages !== undefined && !(Number.isInteger(v.workbook.pages) && v.workbook.pages > 0)) errors.push(`${topic.id}/video: workbook.pages — целое число страниц`);
        if (v.workbook && !v.workbook.coverExists) errors.push(`${topic.id}/video: workbook.cover — нет файла ${v.workbook.cover}`);
        v.moments.forEach((m) => {
          if (LRN.parseTime(m.at) === null) errors.push(`${topic.id}/video: ${m.id}: некорректное время ${m.at}`);
          const ref = resolver(topic, P.video(topic))(`book/${m.section}${m.anchor ? '#' + m.anchor : ''}`);
          if (!ref) errors.push(`${topic.id}/video: ${m.id}: нет раздела или якоря ${m.section}#${m.anchor}`);
        });
      }
      pathErrors(topic).forEach((e) => errors.push(e));
      examErrors(topic).forEach((e) => errors.push(e));
      topic.labs.forEach((lab) => {
        const engine = LRN.labs.get(lab.engine);
        if (!engine) { errors.push(`${topic.id}/labs/${lab.id}: неизвестный движок ${lab.engine}`); return; }
        const { id, engine: _e, ...params } = lab;
        const ctx = renderCtx(site, topic, P.lab(topic, lab), []);
        const where = `${topic.id}/labs/${lab.id}`;
        LRN.validateFields(engine.fields, params, ctx, where).forEach((e) => errors.push(e));
        engine.validate(params).forEach((e) => errors.push(`${where}: ${e}`));
      });
    });
  });
  return errors;
}

// Предупреждения (сборку не останавливают): тяжёлые файлы медиатеки замедляют страницы на мобильной связи.
const MEDIA_WARN_BYTES = 150 * 1024;
function mediaWarnings(site) {
  const warnings = [];
  const size = (f) => { try { return fs.statSync(path.join(ROOT, f)).size; } catch (e) { return 0; } };
  const kb = (n) => Math.round(n / 1024) + ' КБ';
  site.media.forEach((m) => {
    if (m.file && size(m.file) > MEDIA_WARN_BYTES) warnings.push(`media.yaml: ${m.id}: файл ${m.file} весит ${kb(size(m.file))} (рекомендуется до ${kb(MEDIA_WARN_BYTES)}; для SVG — сократить встроенные шрифты: scripts/svg-subset-fonts.py)`);
  });
  site.courses.forEach((course) => course.topics.forEach((topic) => {
    const v = topic.video;
    if (v && v.poster && v.posterExists && size(v.poster) > MEDIA_WARN_BYTES && !v.posterSet.length) {
      warnings.push(`${topic.id}/video: обложка ${v.poster} весит ${kb(size(v.poster))}, а облегчённых копий (-640/-1280 .avif/.webp) рядом нет`);
    }
    const wb = v && v.workbook;
    if (wb && wb.cover && wb.coverExists && size(wb.cover) > MEDIA_WARN_BYTES) warnings.push(`${topic.id}/video: миниатюра конспекта ${wb.cover} весит ${kb(size(wb.cover))}; сделайте её заново: python3 scripts/pdf-cover.py ${wb.file}`);
    if (wb && wb.exists && !wb.cover) warnings.push(`${topic.id}/video: у конспекта нет миниатюры первой страницы — python3 scripts/pdf-cover.py ${wb.file}`);
  }));
  return warnings;
}

/* ---------- Шаблоны ---------- */

function json(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

const SETTINGS_BOOT = `(function(){try{var s=JSON.parse(localStorage.getItem('learn:v1:settings')||'{}');var d=document.documentElement;if(s.font)d.dataset.lrnFont=s.font;if(s.size)d.dataset.lrnSize=s.size;if(s.theme&&s.theme!=='auto')d.dataset.theme=s.theme;if(s.layout==='focus')d.dataset.lrnLayout='focus';}catch(e){}})();`;

// Год начала публикации материалов школы: «© 2026», с 2027 — «© 2026–<текущий год>».
// Конечный год обновляется в браузере; дата раньше начального года не показывается.
const COPYRIGHT_START = 2026;
function copyrightYears(year) {
  const y = Math.max(year, COPYRIGHT_START);
  return y > COPYRIGHT_START ? `${COPYRIGHT_START}\u2013${y}` : String(COPYRIGHT_START);
}

function layout(site, page, opts) {
  const a = (p) => rel(page, p);
  const brand = site.school.brand;
  return `<!DOCTYPE html>
<html lang="ru" data-lrn-font="manrope">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(opts.title)} — ${esc(brand.name)}</title>
  <meta name="description" content="${esc(opts.description || site.school.lead)}">
  <meta name="theme-color" content="#6046E0">
  <meta property="og:title" content="${esc(opts.title)}">
  <meta property="og:description" content="${esc(opts.description || site.school.lead)}">
  <meta property="og:site_name" content="${esc(brand.name)} — ${esc(brand.tagline)}">
  <meta name="generator" content="scripts/build-learn.js — страница генерируется из content/, вручную не правится">
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%236046E0'/%3E%3Ctext x='16' y='22' font-family='Arial' font-size='14' font-weight='700' fill='%23D4E12F' text-anchor='middle'%3EАА%3C/text%3E%3C/svg%3E">
  <link rel="preload" href="${a('assets/fonts/manrope-cyrillic-wght-normal.woff2')}" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${a('css/aa-tokens.css')}">
  <link rel="stylesheet" href="${a('css/styles.css')}">
  <link rel="stylesheet" href="${a('css/learn.css')}">
  <script>${SETTINGS_BOOT}</script>
</head>
<body class="lrn lrn--${opts.kind}">
  <a class="skip-link" href="#main">Перейти к содержанию</a>
  <header class="topbar lrn-topbar">
    <div class="topbar__inner lrn-topbar__inner">
      <a class="brand lrn-brand" href="${a(P.school())}" aria-label="${esc(brand.name)} — ${esc(brand.tagline)}: школа">
        <span class="brand__logo lrn-brand__logo" aria-hidden="true">АА</span>
        <span class="brand__text">
          <span class="brand__title">${esc(brand.name)}</span>
          <span class="brand__subtitle">${esc(brand.tagline)}</span>
        </span>
      </a>
      <nav class="site-nav" aria-label="Направления">
        <a class="site-nav__link" href="${a(P.school())}" aria-current="page">Курсы</a>
        <a class="site-nav__link" href="${a('index.html')}">ЕГЭ</a>
        <a class="site-nav__link" href="${a('olympiad.html')}">Олимпиады</a>
      </nav>
      <button type="button" class="lrn-iconbtn lrn-settings-btn" data-open="settings" aria-haspopup="dialog" aria-label="Настройки чтения и прогресс">
        <span aria-hidden="true">Aa</span>
      </button>
    </div>
  </header>
${opts.body}
  <footer class="footer lrn-footer">
    <p>${esc(brand.name)} — ${esc(brand.tagline)}</p>
    <p class="lrn-footer__note">© <span data-lrn-years="${COPYRIGHT_START}">${copyrightYears(new Date().getFullYear())}</span> ${esc(brand.name)}. Все права защищены.</p>
    <script>document.querySelectorAll('[data-lrn-years]').forEach(function (el) { var s = +el.getAttribute('data-lrn-years'), y = Math.max(new Date().getFullYear(), s); el.textContent = y > s ? s + '\u2013' + y : String(s); });</script>
  </footer>
${settingsDialog()}
  <script type="application/json" id="lrn-data">${json({ base: rel(page, 'index.html').replace(/index\.html$/, ''), ...(opts.data || {}) })}</script>
${(opts.scripts || []).map((s) => `  <script src="${a(s)}"></script>`).join('\n')}
</body>
</html>
`;
}

function settingsDialog() {
  const fonts = [
    ['manrope', 'А. Manrope', 'Как в презентации: геометрический гротеск, единый с заголовками'],
    ['golos', 'Б. Golos Text', 'Гротеск для длинного чтения, создан для кириллицы'],
    ['literata', 'В. Literata', 'Книжная антиква для экрана, спокойный ритм длинного текста'],
    ['ptserif', 'Г. PT Serif', 'Классическая антиква ParaType, привычная по учебникам']
  ];
  return `  <dialog class="lrn-dialog" id="lrn-settings" aria-labelledby="lrn-settings-title">
    <form method="dialog" class="lrn-dialog__inner">
      <header class="lrn-dialog__head">
        <h2 id="lrn-settings-title">Настройки чтения</h2>
        <button class="lrn-iconbtn" value="close" aria-label="Закрыть">✕</button>
      </header>
      <fieldset class="lrn-set">
        <legend>Шрифт основного текста <span class="lrn-proto-tag">варианты на выбор</span></legend>
        ${fonts.map(([id, name, note]) => `<label class="lrn-set__font" data-font-sample="${id}">
          <input type="radio" name="font" value="${id}">
          <span class="lrn-set__font-name">${name}</span>
          <span class="lrn-set__font-sample">Альтернативная стоимость — ценность лучшей из отвергнутых альтернатив.</span>
          <span class="lrn-set__font-note">${note}</span>
        </label>`).join('\n        ')}
      </fieldset>
      <fieldset class="lrn-set lrn-set--row">
        <legend>Размер текста</legend>
        <label><input type="radio" name="size" value="s"><span>Меньше</span></label>
        <label><input type="radio" name="size" value="m"><span>Обычный</span></label>
        <label><input type="radio" name="size" value="l"><span>Крупнее</span></label>
      </fieldset>
      <fieldset class="lrn-set lrn-set--row">
        <legend>Режим чтения</legend>
        <label><input type="radio" name="layout" value="normal"><span>Обычный</span></label>
        <label><input type="radio" name="layout" value="focus"><span>Сосредоточенное чтение</span></label>
      </fieldset>
      <fieldset class="lrn-set lrn-set--row">
        <legend>Тема</legend>
        <label><input type="radio" name="theme" value="auto"><span>Как в системе</span></label>
        <label><input type="radio" name="theme" value="light"><span>Светлая</span></label>
        <label><input type="radio" name="theme" value="dark"><span>Тёмная</span></label>
      </fieldset>
      <section class="lrn-set lrn-set--progress" aria-labelledby="lrn-progress-title">
        <h3 id="lrn-progress-title">Мой прогресс</h3>
        <p class="lrn-set__note">Прогресс хранится только в этом браузере. Сохраните копию, чтобы перенести его на другое устройство или не потерять при очистке браузера.</p>
        <div class="lrn-set__actions">
          <button type="button" class="lrn-btn lrn-btn--ghost" data-action="export">Сохранить копию прогресса</button>
          <label class="lrn-btn lrn-btn--ghost lrn-file">Загрузить из файла<input type="file" accept="application/json,.json" data-action="import"></label>
          <button type="button" class="lrn-btn lrn-btn--ghost lrn-btn--danger" data-action="reset">Сбросить прогресс</button>
        </div>
        <p class="lrn-set__status" data-progress-status role="status" aria-live="polite"></p>
      </section>
    </form>
  </dialog>`;
}

function crumbs(page, items) {
  return `<nav class="lrn-crumbs" aria-label="Вы здесь"><ol>${items.map((it, i) => (i === items.length - 1
    ? `<li><span aria-current="page">${esc(it[0])}</span></li>`
    : `<li><a href="${rel(page, it[1])}">${esc(it[0])}</a></li>`)).join('')}</ol></nav>`;
}

function icon(page, name, cls = 'lrn-icon', size = 48) {
  return `<img class="${cls}" src="${rel(page, `assets/learn/icons/${name}.svg`)}" alt="" width="${size}" height="${size}" decoding="async">`;
}

/** Двухцветный заголовок: акцентная часть — фиолетовым (как на слайдах). */
function twoTone(title, accent) {
  if (!accent || !title.includes(accent)) return esc(title);
  const i = title.indexOf(accent);
  return `${esc(title.slice(0, i))}<span class="lrn-accent">${esc(accent)}</span>${esc(title.slice(i + accent.length))}`;
}

function words(blocks) {
  let text = '';
  const walk = (list) => list.forEach((b) => {
    Object.values(b).forEach((v) => {
      if (typeof v === 'string') text += ' ' + v;
      else if (Array.isArray(v)) v.forEach((x) => { if (typeof x === 'string') text += ' ' + x; else if (x && typeof x === 'object') walk([x]); });
      else if (v && typeof v === 'object') walk([v]);
    });
  });
  walk(blocks);
  return text.split(/\s+/).filter(Boolean).length;
}

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/* ---------- Данные темы для браузера ---------- */

function topicData(site, topic, page) {
  const course = topic.course;
  return {
    topic: { id: topic.id, title: topic.title, href: rel(page, P.topic(topic)) },
    sections: topic.sections.map((s) => ({
      id: s.id, number: s.number, title: s.title, status: s.status, paragraph: Boolean(s.file),
      href: s.status === 'published' ? rel(page, P.section(topic, s)) : null,
      track: s.status === 'published' ? trackable(s.doc.blocks) : []
    })),
    labs: topic.labs.map((l) => ({ id: l.id, title: l.title, href: rel(page, P.lab(topic, l)) })),
    glossary: Object.fromEntries(course.glossary.map((c) => [c.id, {
      term: c.term, definition: c.definition, href: rel(page, P.glossary(course)) + '#' + c.id
    }])),
    video: topic.video && {
      sources: topic.video.sources, title: topic.video.title, poster: topic.video.poster ? rel(page, topic.video.poster) : null,
      posterSources: topic.video.posterSet.map((s) => ({ type: s.type, srcset: s.files.map(([f, w]) => `${rel(page, f)} ${w}w`).join(', ') })),
      posterSizes: POSTER_SIZES,
      href: rel(page, P.video(topic)),
      moments: Object.fromEntries(topic.video.moments.map((m) => [m.id, {
        at: m.at, sec: LRN.parseTime(m.at), title: m.title,
        section: m.section, href: momentHref(resolver(topic, page)(`book/${m.section}${m.anchor ? '#' + m.anchor : ''}`))
      }]))
    }
  };
}

// Ссылка тайм-кода на учебник; у неопубликованного параграфа — пусто (название не раскрывается).
const momentHref = (r) => (r && !r.planned ? r : null);

/** Что учитывается в прогрессе раздела: чтение и каждый интерактивный блок. */
function trackable(blocks) {
  const out = [{ id: 'read', kind: 'read', title: 'Текст раздела прочитан' }];
  blocks.forEach((b) => {
    if (b.type === 'flow') out.push({ id: b.id, kind: 'flow', title: 'Схема: ' + b.title });
    if (b.type === 'exercise') out.push({ id: b.id, kind: 'exercise', title: 'Упражнение: ' + b.title });
    if (b.type === 'lab') out.push({ id: b.id, kind: 'lab', title: 'Лаборатория', lab: b.lab.split('/')[1] });
  });
  return out;
}

function interactiveData(blocks, ctx) {
  const out = {};
  blocks.forEach((b) => {
    if (b.type === 'exercise') {
      out[b.id] = {
        kind: b.kind,
        fingerprint: LRN.fingerprint({ c: b.categories, i: b.items.map((it) => [it.id, it.text, it.category]) }),
        categories: b.categories.map((c) => ({ id: c.id, label: c.label })),
        items: b.items.map((it) => ({ id: it.id, category: it.category, explanation: it.explanation ? LRN.inline(it.explanation, ctx) : '' }))
      };
    }
    if (b.type === 'flow') out[b.id] = { steps: b.steps.map((s) => s.id), perspectives: (b.perspectives || []).map((p) => p.id) };
  });
  return out;
}

const SCRIPTS = ['js/olymp/normalize.js', 'js/olymp/types.js', 'js/learn/core.js', 'js/learn/store.js', 'js/learn/page.js'];

/* ---------- Страницы ---------- */

function sectionPage(site, topic, s) {
  const page = P.section(topic, s);
  const course = topic.course;
  const ctx = renderCtx(site, topic, page, []);
  const meta = s.doc.meta;
  const body = LRN.blocks.render(s.doc.blocks, ctx);
  const minutes = readingMinutes(s);
  const subToc = s.doc.blocks.filter((b) => b.type === 'heading' && b.level === 2);
  const moment = meta.moment && ctx.ref(meta.moment);
  const idx = topic.sections.indexOf(s);
  const prev = topic.sections[idx - 1];
  const next = topic.sections[idx + 1];
  const labs = s.doc.blocks.filter((b) => b.type === 'lab');
  // Разделы-параграфы учебника темы (у каждого есть файл); итоговый практикум — отдельный блок.
  const paragraphs = topic.sections.filter((x) => x.file);
  const pos = paragraphs.indexOf(s) + 1;

  const toc = `<nav class="lrn-toc" id="lrn-toc" aria-label="Оглавление темы">
      <div class="lrn-toc__head">
        <a class="lrn-toc__topic" href="${rel(page, P.topic(topic))}"><span class="lrn-toc__kicker">${esc(course.title)} · тема ${topic.number}</span>${esc(topic.title)}</a>
        <button type="button" class="lrn-iconbtn lrn-toc__close" data-close="toc" aria-label="Закрыть оглавление">✕</button>
      </div>
      <p class="lrn-toc__label">Учебник</p>
      <ol class="lrn-toc__list">
        ${topic.sections.map((x) => {
          const cur = x === s;
          const inner = `<span class="lrn-num">${x.number}</span><span class="lrn-toc__title">${esc(x.title)}</span>` +
            (x.status === 'published' ? `<span class="lrn-ring" data-ring="${x.id}" aria-hidden="true"></span>` : '<span class="lrn-toc__soon">готовится</span>');
          const link = x.status === 'published'
            ? `<a class="lrn-toc__link" href="${rel(page, P.section(topic, x))}"${cur ? ' aria-current="page"' : ''}>${inner}</a>`
            : `<span class="lrn-toc__link is-planned">${inner}</span>`;
          const sub = cur ? `<ol class="lrn-toc__sub">${subToc.map((h) => `<li><a href="#${h.id}" data-spy="${h.id}">${LRN.inline(h.text, ctx)}</a></li>`).join('')}</ol>` : '';
          return `<li class="lrn-toc__item${cur ? ' is-current' : ''}${x.status !== 'published' ? ' is-planned' : ''}">${link}${sub}</li>`;
        }).join('\n        ')}
      </ol>
      <p class="lrn-toc__label">Ресурсы темы</p>
      <ul class="lrn-toc__res">
        ${topic.video ? `<li><a href="${rel(page, P.video(topic))}">${icon(page, 'video', 'lrn-toc__icon', 28)}Видеолекция</a></li>` : ''}
        ${topic.labs.map((l) => `<li><a href="${rel(page, P.lab(topic, l))}">${icon(page, 'lab', 'lrn-toc__icon', 28)}Лаборатория «${esc(l.title)}»</a></li>`).join('')}
        <li><a href="${rel(page, P.glossary(course))}">${icon(page, 'book', 'lrn-toc__icon', 28)}Словарь понятий</a></li>
        <li><span class="is-planned">${icon(page, 'practicum', 'lrn-toc__icon', 28)}Практикум <span class="lrn-toc__soon">готовится</span></span></li>
        <li><span class="is-planned">${icon(page, 'diary', 'lrn-toc__icon', 28)}Дневник <span class="lrn-toc__soon">готовится</span></span></li>
      </ul>
    </nav>`;

  const hero = `<header class="lrn-hero">
        ${crumbs(page, [['Школа', P.school()], [course.title, P.course(course)], [topic.title, P.topic(topic)], [`Раздел ${s.number}`]])}
        <p class="lrn-where">
          <a class="lrn-where__back" href="${rel(page, P.topic(topic))}"><span aria-hidden="true">←</span> К материалам темы</a>
          <span class="lrn-where__pos">Параграф ${pos} из ${paragraphs.length}</span>
          <span class="lrn-where__book" title="Параграф изучен, когда отмечено «Текст раздела прочитан»">Изучено <b data-book-read>0</b> из ${paragraphs.length}</span>
        </p>
        <div class="lrn-hero__top"><span class="lrn-num lrn-num--lg" aria-hidden="true">${s.number}</span>${meta.sticker ? `<span class="lrn-sticker lrn-sticker--lime lrn-hero__sticker">${esc(meta.sticker)}</span>` : ''}</div>
        <h1 class="lrn-hero__title"><span class="visually-hidden">Раздел ${s.number}. </span>${twoTone(meta.title, meta.accent)}</h1>
        <p class="lrn-hero__lead">${LRN.inline(meta.lead, ctx)}</p>
        <ul class="lrn-hero__meta">
          <li>≈ ${minutes} ${plural(minutes, 'минута', 'минуты', 'минут')} чтения</li>
          ${moment && !moment.hidden ? `<li><a class="lrn-hero__video" href="${esc(moment.href)}" data-moment="${esc(meta.moment)}"><span aria-hidden="true">▶</span> Эта тема в видеолекции · с ${esc(moment.time)}</a></li>` : ''}
          ${labs.length ? `<li><a href="#${labs[0].id}">Лаборатория в разделе</a></li>` : ''}
        </ul>
        ${meta.goals ? `<details class="lrn-goals" open><summary><span class="lrn-sticker lrn-sticker--ink">Цели раздела</span><span class="lrn-goals__hint">После раздела вы сможете</span></summary><ul>${meta.goals.map((g) => `<li>${LRN.inline(g, ctx)}</li>`).join('')}</ul></details>` : ''}
        ${meta.demo ? `<p class="lrn-demo" role="note"><strong>Прототип.</strong> ${esc(meta.demo)}</p>` : ''}
      </header>`;

  const pagerCard = (x, label, dir) => !x ? '<span class="lrn-pager__gap"></span>'
    : x.status === 'published'
      ? `<a class="lrn-pager__card lrn-pager__card--${dir}" href="${rel(page, P.section(topic, x))}" rel="${dir}"><span class="lrn-pager__kicker">${label}</span><span class="lrn-pager__title"><span class="lrn-num">${x.number}</span> ${esc(x.title)}</span></a>`
      : `<div class="lrn-pager__card lrn-pager__card--${dir} is-planned"><span class="lrn-pager__kicker">${label} · готовится</span><span class="lrn-pager__title"><span class="lrn-num">${x.number}</span> ${esc(x.title)}</span></div>`;
  const pager = `<nav class="lrn-pager" aria-label="Соседние разделы">
        ${pagerCard(prev, '← Предыдущий раздел', 'prev')}
        ${pagerCard(next, 'Следующий раздел →', 'next')}
      </nav>`;

  const end = `<section class="lrn-end" aria-labelledby="lrn-end-title">
        <h2 id="lrn-end-title" class="lrn-end__title">Что дальше</h2>
        <div class="lrn-end__progress" data-section-progress>
          <p class="lrn-end__label">Прогресс раздела</p>
          <ul class="lrn-checklist" data-checklist></ul>
        </div>
        <div class="lrn-next">
          ${labs.map((b) => { const l = ctx.ref(b.lab); return `<a class="lrn-next__card lrn-next__card--lab" href="${esc(l.href)}"><span class="lrn-next__kicker">Лаборатория целиком</span>${esc(l.title)} — все сценарии</a>`; }).join('')}
          ${topic.video ? `<a class="lrn-next__card lrn-next__card--video" href="${rel(page, P.video(topic))}"><span class="lrn-next__kicker">Видеолекция</span>Посмотреть тему в формате лекции</a>` : ''}
          <div class="lrn-next__card is-planned"><span class="lrn-next__kicker">Практикум · готовится</span>Итоговый практикум темы</div>
        </div>
      </section>`;

  const bottom = `<nav class="lrn-bottombar" aria-label="Навигация по разделу">
    <button type="button" class="lrn-bottombar__btn" data-open="toc" aria-controls="lrn-toc" aria-expanded="false" title="Оглавление"><span aria-hidden="true">☰</span> <span class="lrn-bottombar__label">Оглавление</span></button>
    <span class="lrn-bottombar__progress" data-bottom-progress aria-hidden="true">0%</span>
    ${prev && prev.status === 'published' ? `<a class="lrn-bottombar__btn" href="${rel(page, P.section(topic, prev))}" aria-label="Предыдущий раздел">←</a>` : '<span class="lrn-bottombar__btn is-disabled" aria-hidden="true">←</span>'}
    ${next && next.status === 'published' ? `<a class="lrn-bottombar__btn" href="${rel(page, P.section(topic, next))}" aria-label="Следующий раздел">→</a>` : '<span class="lrn-bottombar__btn is-disabled" aria-hidden="true">→</span>'}
  </nav>`;

  const html = `  <div class="lrn-readbar" aria-hidden="true"><div class="lrn-readbar__fill" data-readbar></div></div>
  <div class="lrn-shell">
    ${toc}
    <div class="lrn-scrim" data-close="toc" hidden></div>
    <main class="lrn-main" id="main" tabindex="-1">
      ${hero}
      <article class="lrn-article" data-article>
${body}
      </article>
      ${pager}
      ${end}
    </main>
    <aside class="lrn-rail" aria-label="Прогресс раздела">
      <div class="lrn-rail__card">
        <p class="lrn-rail__label">В этом разделе</p>
        <div class="lrn-rail__ring"><span class="lrn-ring lrn-ring--lg" data-ring="${s.id}"></span><span class="lrn-rail__pct" data-section-pct>0%</span></div>
        <ul class="lrn-checklist lrn-checklist--rail" data-checklist></ul>
      </div>
    </aside>
  </div>
  ${bottom}
${videoDialog()}
  <div class="lrn-pop" id="lrn-pop" role="dialog" aria-modal="false" aria-labelledby="lrn-pop-term" hidden>
    <p class="lrn-pop__kicker">Понятие</p>
    <p class="lrn-pop__term" id="lrn-pop-term"></p>
    <p class="lrn-pop__def"></p>
    <div class="lrn-pop__actions"><a class="lrn-pop__more" href="#">В словаре →</a><button type="button" class="lrn-iconbtn" data-close="pop" aria-label="Закрыть">✕</button></div>
  </div>`;

  return layout(site, page, {
    kind: 'section', title: `${s.number}. ${meta.title}`, description: LRN.plain(meta.lead), body: html,
    data: { page: { kind: 'section', section: s.id }, ...topicData(site, topic, page), blocks: interactiveData(s.doc.blocks, ctx), labParams: labParams(topic, s.doc.blocks), labScripts: labScripts(page) },
    scripts: SCRIPTS
  });
}

function labParams(topic, blocks) {
  const out = {};
  blocks.filter((b) => b.type === 'lab').forEach((b) => {
    const lab = topic.labs.find((l) => `lab/${l.id}` === b.lab);
    out[lab.id] = lab;
  });
  return out;
}

function labScripts(page) {
  return Object.fromEntries(Object.entries(LAB_SCRIPTS).map(([k, v]) => [k, rel(page, v)]));
}

function videoDialog() {
  return `  <dialog class="lrn-dialog lrn-dialog--video" id="lrn-video" aria-labelledby="lrn-video-title">
    <div class="lrn-dialog__inner">
      <header class="lrn-dialog__head">
        <h2 id="lrn-video-title">Видеолекция</h2>
        <button type="button" class="lrn-iconbtn" data-close="video" aria-label="Закрыть">✕</button>
      </header>
      <div class="lrn-player" data-player></div>
      <p class="lrn-video__moment" data-moment-info></p>
      <a class="lrn-video__all" data-video-page href="#">Все фрагменты лекции и связи с учебником →</a>
    </div>
  </dialog>`;
}

/* ---------- Маршрут изучения темы ---------- */

// Виды этапов маршрута (topic.yaml → path.steps) и их объёмные иконки.
// Виды этапов маршрута и их иконки. book и labs — группы: учебник со всеми параграфами главы
// и все лаборатории темы; section и lab — отдельный параграф или лаборатория.
const PATH_KINDS = { book: 'book', labs: 'lab', section: 'book', lab: 'lab', video: 'video', practicum: 'practicum', sources: 'library', diary: 'diary' };
const GROUP_TITLES = { book: 'Интерактивный учебник', labs: 'Лаборатории' };
const GROUP_LABELS = { book: 'Изучено', labs: 'Пройдено' };
// Группа длиннее этого числа элементов сворачивается в раскрывающийся список.
const GROUP_OPEN_MAX = 3;

const readingMinutes = (s) => Math.max(1, Math.round(words(s.doc.blocks) / 170));

/** Ошибки в описании маршрута: неизвестный вид, ссылка в никуда, повтор id. */
function pathErrors(topic) {
  const where = `${topic.id}/topic.yaml → path`;
  const steps = (topic.path && topic.path.steps) || [];
  const out = [];
  const ids = steps.map(stepId);
  ids.forEach((id, i) => { if (ids.indexOf(id) !== i) out.push(`${where}: этап ${id} повторяется`); });
  steps.forEach((st, i) => {
    const at = `${where}: этап ${i + 1}`;
    if (!PATH_KINDS[st.kind]) out.push(`${at}: kind — одно из ${Object.keys(PATH_KINDS).join(', ')}`);
    if (st.kind === 'section' && !topic.allSections.some((x) => x.id === st.ref)) out.push(`${at}: нет раздела ${st.ref}`);
    if (st.kind === 'lab' && !topic.labs.some((x) => x.id === st.ref)) out.push(`${at}: нет лаборатории ${st.ref}`);
    if (st.time !== undefined && !(Number.isInteger(st.time) && st.time > 0)) out.push(`${at}: time — число минут`);
    Object.keys(st.items || {}).forEach((ref) => {
      if (st.kind === 'book' && !topic.allSections.some((x) => x.id === ref && x.file)) out.push(`${at}: items — нет параграфа ${ref}`);
      if (st.kind === 'labs' && !topic.labs.some((x) => x.id === ref)) out.push(`${at}: items — нет лаборатории ${ref}`);
      if (st.kind !== 'book' && st.kind !== 'labs') out.push(`${at}: items бывают только у book и labs`);
    });
  });
  return out;
}

function stepId(st) { return st.id || `${st.kind}-${st.ref || st.kind}`; }

/**
 * Этапы маршрута для страницы. Этап доступен, только если материал опубликован;
 * недоступный этап показывается как «готовится» и обязательным не бывает.
 * У групп (book, labs) — children; id детей совпадают с id одиночных этапов section/lab,
 * поэтому отметки, сделанные раньше, сохраняются.
 */
function pathSteps(topic, page) {
  const sectionLeaf = (x, o = {}) => {
    const pub = x.status === 'published';
    return { id: `section-${x.id}`, kind: 'section', icon: 'book', number: x.number, title: o.title || x.title, sticker: x.sticker || '',
      href: pub ? rel(page, P.section(topic, x)) : null, minutes: pub ? o.time || readingMinutes(x) : null, note: o.note || '',
      available: pub, required: pub && o.required !== false, auto: { section: x.id } };
  };
  const labLeaf = (l, o = {}) => ({ id: `lab-${l.id}`, kind: 'lab', icon: 'lab', title: o.title || l.title, sticker: '',
    href: rel(page, P.lab(topic, l)), minutes: o.time || null, note: o.note || '', available: true, required: o.required !== false, auto: { lab: l.id } });
  return ((topic.path && topic.path.steps) || []).map((st) => {
    const base = { id: stepId(st), kind: st.kind, icon: PATH_KINDS[st.kind], note: st.note || '', auto: {} };
    if (st.kind === 'book' || st.kind === 'labs') {
      const items = st.items || {};
      const children = st.kind === 'book'
        ? topic.sections.filter((x) => x.file).map((x) => sectionLeaf(x, { required: st.required, ...items[x.id] }))
        : topic.labs.map((l) => labLeaf(l, { required: st.required, ...items[l.id] }));
      const ready = children.filter((c) => c.available);
      const req = ready.filter((c) => c.required);
      const timed = req.length ? req : ready;
      return { ...base, group: true, title: st.title || GROUP_TITLES[st.kind], label: GROUP_LABELS[st.kind], children,
        href: ready.length ? ready[0].href : null, available: ready.length > 0, required: req.length > 0,
        minutes: st.time || (timed.length && timed.every((c) => c.minutes) ? timed.reduce((a, c) => a + c.minutes, 0) : null) };
    }
    if (st.kind === 'section') {
      const leaf = sectionLeaf(topic.allSections.find((y) => y.id === st.ref), st);
      return { ...leaf, id: base.id, title: st.title || `Параграф ${leaf.number}. ${leaf.title}` };
    }
    if (st.kind === 'lab') {
      const leaf = labLeaf(topic.labs.find((y) => y.id === st.ref), st);
      return { ...leaf, id: base.id, title: st.title || `Лаборатория «${leaf.title}»` };
    }
    let title = st.title;
    let href = null;
    if (st.kind === 'video') {
      title = title || 'Видеолекция';
      if (topic.video && topic.video.ready) href = page === P.topic(topic) ? '#lecture' : rel(page, P.video(topic));
    } else {
      const r = topic.resources[st.kind];
      title = title || (r && r.title) || st.kind;
      if (r && r.href) href = r.href;
    }
    return { ...base, title, href, minutes: st.time || null, available: Boolean(href), required: Boolean(href) && st.required !== false };
  });
}

/** Листья маршрута — то, что ученик отмечает: одиночные этапы и элементы групп. */
function pathLeaves(steps) {
  return steps.flatMap((x) => (x.group ? x.children : [x]));
}

function pathBlock(topic, page, ctx) {
  // Неопубликованные этапы на странице ученика не показываются (полная архитектура остаётся в topic.yaml);
  // path.showPlanned: true — показать их с пометкой «готовится». В учебнике — только опубликованные параграфы.
  const steps = pathSteps(topic, page).filter((x) => x.available || topic.path.showPlanned);
  if (!steps.length) return '';
  const leaves = pathLeaves(steps).filter((x) => x.available);
  const required = leaves.filter((x) => x.required);
  const total = required.every((x) => x.minutes) ? required.reduce((a, x) => a + x.minutes, 0) : 0;
  const cls = (x) => (x.available ? (x.required ? ' is-required' : ' is-optional') : ' is-planned');
  const auto = (x) => (x.auto.section ? ` data-auto-section="${x.auto.section}"` : '') + (x.auto.lab ? ` data-auto-lab="${x.auto.lab}"` : '');
  // У интерактивного учебника плашки «обязательно» нет: он основа темы, а не отдельное требование.
  const tag = (x) => (!x.available ? '<span class="lrn-sticker lrn-sticker--paper">готовится</span>'
    : x.required ? (x.kind === 'book' ? '' : '<span class="lrn-sticker lrn-sticker--lime">обязательно</span>') : '<span class="lrn-sticker lrn-sticker--paper">дополнительно</span>');
  const title = (x, c) => (x.href ? `<a class="${c}" href="${x.href}">${esc(x.title)}</a>` : `<span class="${c}">${esc(x.title)}</span>`);
  const check = (x, word) => (x.available ? `<label class="lrn-path__check"><input type="checkbox" data-step-check="${x.id}" disabled><span>${word}</span></label>` : '');
  const note = (x) => (x.note ? `<span class="lrn-path__note">${LRN.inline(x.note, ctx)}</span>` : '');

  const sub = (x, parent) => `<li class="lrn-path__sub-item${cls(x)}" data-step="${x.id}"${auto(x)}>
              ${x.kind === 'section' ? `<span class="lrn-num">${x.number}</span>` : icon(page, x.icon, 'lrn-path__subicon', 32)}
              <span class="lrn-path__body">
                ${title(x, 'lrn-path__subtitle')}
                <span class="lrn-path__meta">${x.available && !x.required && parent.required ? tag(x) : ''}${x.available && x.minutes ? `<span class="lrn-path__time">≈ ${x.minutes} мин</span>` : ''}${x.auto.section && x.available ? `<span class="lrn-path__status" data-route-status="${x.auto.section}"></span>` : ''}<span class="lrn-path__here" aria-hidden="true"></span></span>
                ${note(x)}
              </span>
              ${x.auto.section && x.available ? `<span class="lrn-ring" data-ring="${x.auto.section}" aria-hidden="true"></span>` : '<span></span>'}
              ${check(x, x.kind === 'section' ? 'прочитан' : 'пройдено')}
            </li>`;

  const groupBody = (x) => {
    const list = `<ol class="lrn-path__sub">
            ${x.children.map((c) => sub(c, x)).join('\n            ')}
          </ol>`;
    // Список параграфов учебника сворачивается всегда; другие группы — когда элементов больше GROUP_OPEN_MAX.
    if (x.kind !== 'book' && x.children.length <= GROUP_OPEN_MAX) return `<div class="lrn-path__more">${list}</div>`;
    const [open, close] = x.kind === 'book'
      ? ['Развернуть список параграфов', 'Свернуть список параграфов']
      : [`Все ${x.children.length} ${plural(x.children.length, 'элемент', 'элемента', 'элементов')}`, 'Свернуть список'];
    return `<details class="lrn-path__more">
          <summary><span class="lrn-path__more-open">${open}</span><span class="lrn-path__more-close">${close}</span></summary>
          ${list}
        </details>`;
  };

  const row = (x, i) => `<li class="lrn-path__step${cls(x)}${x.group ? ' is-group' : ''}" data-step="${x.id}"${x.group ? ` data-group="${x.kind}"` : ''}${auto(x)}${x.kind === 'book' ? ' id="book"' : ''}>
          <span class="lrn-path__n" aria-hidden="true">${i + 1}</span>
          ${icon(page, x.icon, 'lrn-path__icon', 44)}
          <span class="lrn-path__body">
            ${title(x, 'lrn-path__title')}
            <span class="lrn-path__meta">${tag(x)}${x.available && x.minutes ? `<span class="lrn-path__time">≈ ${x.minutes} мин</span>` : ''}${x.group ? `<span class="lrn-path__progress" data-group-count data-label="${x.label}"></span>` : ''}<span class="lrn-path__here" aria-hidden="true"></span></span>
            ${note(x)}
          </span>
          ${x.group ? '' : check(x, 'пройдено')}
          ${x.group ? groupBody(x) : ''}
        </li>`;

  return `<section class="lrn-band lrn-path" id="path" aria-labelledby="path-title" data-path>
      <div class="lrn-path__head">
        <h2 class="lrn-band__title" id="path-title">Ваш маршрут <span class="lrn-accent">изучения темы</span></h2>
        <p class="lrn-path__summary"><span>Обязательных шагов: ${required.length}${total ? ` · ≈ ${total} мин` : ''}</span><span class="lrn-path__count" data-path-count aria-live="polite"></span></p>
      </div>
      ${topic.path.intro ? `<p class="lrn-path__intro">${LRN.inline(topic.path.intro, ctx)}</p>` : ''}
      <ol class="lrn-path__list">
        ${steps.map(row).join('\n        ')}
      </ol>
    </section>`;
}

/** Справочные инструменты курса — отдельно от маршрута: к ним обращаются по ходу всего обучения. */
function toolsBlock(course, page) {
  const tools = [];
  if (course.glossary.length) {
    const n = course.glossary.length;
    tools.push(`<a class="lrn-res" href="${rel(page, P.glossary(course))}">${icon(page, 'idea', 'lrn-res__icon', 56)}<span class="lrn-res__title">Словарь понятий курса</span><span class="lrn-res__text">${n} ${plural(n, 'понятие', 'понятия', 'понятий')} · те же определения всплывают при чтении учебника</span></a>`);
  }
  if (!tools.length) return '';
  return `<section class="lrn-band" aria-labelledby="tools-title">
      <h2 class="lrn-band__title" id="tools-title">Справочные <span class="lrn-accent">инструменты</span></h2>
      <div class="lrn-res-grid">
        ${tools.join('\n        ')}
      </div>
    </section>`;
}

/** Введение автора и «Что вы узнаете?» — из topic.yaml (about, questions). */
function aboutBlock(topic, page, ctx) {
  const paras = String(topic.about || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  const qs = topic.questions || [];
  if (!paras.length && !qs.length) return '';
  return `<section class="lrn-band lrn-about" aria-labelledby="about-title">
      ${paras.length ? `<div class="lrn-about__intro">
        <h2 class="lrn-band__title" id="about-title">О чём <span class="lrn-accent">эта тема</span></h2>
        ${paras.map((p) => `<p>${LRN.inline(p, ctx)}</p>`).join('\n        ')}
      </div>` : ''}
      ${qs.length ? `<div class="lrn-learn">
        <h2 class="lrn-band__title"${paras.length ? '' : ' id="about-title"'}>Что вы <span class="lrn-accent">узнаете?</span></h2>
        <ul class="lrn-learn__list">
          ${qs.map((q) => `<li class="lrn-learn__item">${icon(page, q.icon || 'idea', 'lrn-learn__icon', 44)}<span>${LRN.inline(q.text, ctx)}</span></li>`).join('\n          ')}
        </ul>
      </div>` : ''}
    </section>`;
}

/** Переключатель площадок и рабочий конспект — общие для страницы темы и страницы лекции. */
function videoSwitch(v) {
  if (v.sources.length < 2) return '';
  return `<div class="lrn-vswitch" role="group" aria-label="Площадка для просмотра">
          <span class="lrn-vswitch__label">Смотреть на</span>
          ${v.sources.map((x, i) => `<button type="button" class="lrn-vswitch__btn" data-provider="${x.provider}" aria-pressed="${i === 0}">${LRN.VIDEO_PROVIDERS[x.provider]}</button>`).join('')}
        </div>`;
}

function fileSize(n) {
  if (n >= 1048576) return (n / 1048576).toFixed(1).replace('.', ',') + ' МБ';
  return Math.max(1, Math.round(n / 1024)) + ' КБ';
}

// Размер картинки по заголовку файла (WebP, PNG, JPEG) — для width/height миниатюры без сдвигов страницы.
function imageSize(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (kind === 'VP8L') { const n = b.readUInt32LE(21); return { width: 1 + (n & 0x3fff), height: 1 + ((n >> 14) & 0x3fff) }; }
    if (kind === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  }
  if (b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i < b.length - 9;) {
      const marker = b[i + 1], len = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xc3) return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  return null;
}

function pagesLabel(n) {
  const m10 = n % 10, m100 = n % 100;
  const word = m10 === 1 && m100 !== 11 ? 'страница' : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 'страницы' : 'страниц';
  return `${n} ${word}`;
}

/**
 * Карточка рабочего конспекта: миниатюра первой страницы, название, «PDF · N страниц», описание,
 * кнопки «Открыть» (новая вкладка) и «Скачать». Сам PDF до нажатия не загружается.
 * Всё берётся из video.yaml → workbook (file, title, pages, text, cover, download).
 */
function workbookCard(v, page) {
  const w = v.workbook;
  if (!w) return '';
  const href = rel(page, w.file);
  const meta = ['PDF', w.pages ? pagesLabel(w.pages) : (w.size ? fileSize(w.size) : '')].filter(Boolean).join(' · ');
  // Имя файла при скачивании — как у PDF на сайте (латиница надёжно сохраняется во всех браузерах) или поле download.
  const downloadAttr = w.download ? `download="${esc(w.download)}"` : 'download';
  const size = w.coverSize || { width: 210, height: 297 };
  const cover = w.cover
    ? `<a class="lrn-workbook__cover" href="${href}" target="_blank" rel="noopener" aria-label="${esc(w.title)}: открыть PDF в новой вкладке">
            <span class="lrn-workbook__sheet"><img src="${rel(page, w.cover)}" alt="" width="${size.width}" height="${size.height}" loading="lazy" decoding="async"></span>
          </a>`
    : icon(page, 'practicum', 'lrn-workbook__icon', 48);
  return `<div class="lrn-workbook${w.cover ? ' has-cover' : ''}">
          ${cover}
          <div class="lrn-workbook__body">
            <p class="lrn-workbook__title">${esc(w.title)}</p>
            <p class="lrn-workbook__meta">${esc(meta)}</p>
            <p class="lrn-workbook__text">${esc(w.text)}</p>
            <p class="lrn-workbook__actions"><a class="lrn-btn lrn-btn--primary" href="${href}" target="_blank" rel="noopener">Открыть</a><a class="lrn-btn lrn-btn--ghost" href="${href}" ${downloadAttr}>Скачать</a></p>
          </div>
        </div>`;
}

/** Видеолекция прямо на странице темы: один плеер, переключение площадок, конспект, ссылка на тайм-коды. */
function lectureBlock(topic, page) {
  const v = topic.video;
  if (!v || (!v.ready && !v.workbook)) return '';
  // Рядом с плеером — конспект и ссылка на тайм-коды (пока тайм-коды скрыты, ссылки нет).
  const side = [workbookCard(v, page),
    v.showMoments ? `<a class="lrn-lecture__more" href="${rel(page, P.video(topic))}">${icon(page, 'video', 'lrn-lecture__more-icon', 32)}<span><strong>Тайм-коды лекции</strong><span>Фрагменты и связи с параграфами учебника</span></span></a>` : ''
  ].filter(Boolean).join('\n          ');
  return `<section class="lrn-band lrn-lecture" id="lecture" aria-labelledby="lecture-title">
      <h2 class="lrn-band__title" id="lecture-title">Видеолекция <span class="lrn-accent">темы</span></h2>
      <div class="lrn-lecture__grid${v.ready ? '' : ' is-noplayer'}${side ? '' : ' is-noside'}${v.workbook && v.workbook.cover ? ' has-workbook' : ''}">
        ${v.ready ? `<div class="lrn-lecture__main">
          <div class="lrn-player lrn-player--inline" data-player data-player-inline>${posterHtml(v, page, false)}</div>
          ${videoSwitch(v)}
        </div>` : ''}
        ${side ? `<div class="lrn-lecture__side">
          ${side}
        </div>` : ''}
      </div>
    </section>`;
}

/* ---------- Экзаменационный практикум ---------- */

/**
 * Практикумы тренажёра ЕГЭ (index.html): реестр data/practicums.js с заданиями, загруженный
 * так же, как в браузере (скрипты в порядке index.html). Нужен, чтобы карточка на странице
 * темы ссылалась только на опубликованный практикум и показывала его число заданий и максимум.
 * Сами задания на страницы учебника не попадают.
 */
let egeCache = null;
function ege() {
  if (egeCache) return egeCache;
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const data = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1])
    .filter((s) => s.startsWith('data/tasks/') || s === 'data/practicums.js');
  const context = vm.createContext({});
  context.globalThis = context;
  for (const src of ['js/registry.js', 'js/scoring.js', ...data]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, src), 'utf8'), context, { filename: src });
  }
  egeCache = context.EGE;
  return egeCache;
}

const EXAM_FIELDS = ['id', 'title', 'text', 'button'];
// Поля самого блока в topic.yaml → exam (заголовок и вступление); по умолчанию — school.yaml → examPracticum.
const EXAM_BLOCK_FIELDS = ['practicums', 'title', 'accent', 'text'];

/** Ошибки в topic.yaml → exam: практикум должен существовать и быть опубликован. */
function examErrors(topic) {
  const where = `${topic.id}/topic.yaml → exam`;
  const exam = topic.exam;
  if (!exam) return [];
  const out = [];
  Object.keys(exam).forEach((k) => { if (!EXAM_BLOCK_FIELDS.includes(k)) out.push(`${where}: неизвестное поле ${k}`); });
  if (!Array.isArray(exam.practicums) || !exam.practicums.length) return [...out, `${where}: practicums — список практикумов`];
  exam.practicums.forEach((x, i) => {
    const at = `${where}: практикум ${i + 1}`;
    Object.keys(x).forEach((k) => { if (!EXAM_FIELDS.includes(k)) out.push(`${at}: неизвестное поле ${k}`); });
    ['id', 'title', 'text', 'button'].forEach((k) => { if (!x[k]) out.push(`${at}: нет поля ${k}`); });
    const p = x.id && ege().getPracticum(x.id);
    if (x.id && !p) out.push(`${at}: в тренажёре ЕГЭ нет практикума ${x.id} (data/practicums.js)`);
    else if (p && !ege().isPracticumReady(p)) out.push(`${at}: практикум ${x.id} не опубликован`);
  });
  return out;
}

function tasksWord(n) {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? 'задание' : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 'задания' : 'заданий';
}

/**
 * Блок «Экзаменационный практикум»: карточки практикумов тренажёра (topic.yaml → exam.practicums).
 * Кнопка ведёт в тренажёр (index.html?practicum=ID): там открывается тема с карточкой практикума.
 * Заголовок и вступление — общий шаблон school.yaml → examPracticum; тема может заменить их
 * (exam.title, exam.accent, exam.text). Карточки практикумов задаёт только тема.
 * Пока у темы нет опубликованных практикумов, блок не показывается.
 */
function examBlock(site, topic, page) {
  const list = ((topic.exam && topic.exam.practicums) || []).filter((x) => ege().getPracticum(x.id));
  const cards = list.map((x) => {
    const p = ege().getPracticum(x.id);
    const n = p.taskIds.length;
    const max = ege().getPracticumMaxScore(p);
    const meta = `Тренажёр ЕГЭ · до ${max} ${ege().scoring.pluralPoints(max)}`;
    return `<article class="lrn-exam-card" aria-labelledby="exam-${esc(x.id)}">
          ${icon(page, 'practicum', 'lrn-exam-card__icon', 56)}
          <div class="lrn-exam-card__body">
            <p class="lrn-exam-card__meta">${esc(meta)}</p>
            <h3 class="lrn-exam-card__title" id="exam-${esc(x.id)}">${esc(x.title)}</h3>
            <p class="lrn-exam-card__text">${esc(x.text)}</p>
            <p class="lrn-exam-card__actions"><a class="lrn-btn lrn-btn--primary" href="${rel(page, 'index.html')}?practicum=${encodeURIComponent(x.id)}">${esc(x.button)}</a></p>
          </div>
        </article>`;
  }).join('\n        ');
  if (!cards) return '';
  const { practicums, ...own } = topic.exam || {};
  const head = { ...(site.school.examPracticum || {}), ...own };
  return `<section class="lrn-band lrn-band--exam" id="exam" aria-labelledby="exam-title">
      <h2 class="lrn-band__title" id="exam-title">${esc(head.title)}${head.accent ? ` <span class="lrn-accent">${esc(head.accent)}</span>` : ''}</h2>
      ${head.text ? `<p>${esc(head.text)}</p>` : ''}
      <div class="lrn-exam">
        ${cards}
      </div>
    </section>`;
}

function topicPage(site, topic) {
  const page = P.topic(topic);
  const course = topic.course;
  const ctx = renderCtx(site, topic, page, []);
  const first = topic.sections.find((x) => x.status === 'published');
  const html = `  <main class="lrn-page" id="main" tabindex="-1">
    <section class="lrn-cover">
      ${crumbs(page, [['Школа', P.school()], [course.title, P.course(course)], [topic.title]])}
      <p class="lrn-cover__kicker"><span class="lrn-num">${topic.number}</span> ${esc(course.title)} · тема ${topic.number}</p>
      <h1 class="lrn-cover__title">${esc(topic.title)}</h1>
      <p class="lrn-cover__lead">${esc(topic.lead)}</p>
      <div class="lrn-cover__stickers" aria-hidden="true">${(topic.stickers || []).map((t, i) => `<span class="lrn-sticker ${i % 2 ? 'lrn-sticker--paper' : 'lrn-sticker--ink'}">${esc(t)}</span>`).join('')}</div>
      <img class="lrn-cover__art" src="${rel(page, 'assets/learn/icons/firm.svg')}" alt="" width="160" height="160">
      <div class="lrn-cover__actions">
        <a class="lrn-btn lrn-btn--primary lrn-btn--lg" data-continue href="${first ? rel(page, P.section(topic, first)) : '#'}">Начать с учебника</a>
        ${topic.video && topic.video.ready ? `<a class="lrn-btn lrn-btn--ghost lrn-btn--lg" href="#lecture"><span aria-hidden="true">▶</span> Смотреть лекцию</a>` : ''}
      </div>
      <p class="lrn-cover__note">Видеолекция и интерактивный учебник дополняют друг друга. Видеолекция помогает понять основные идеи темы, а учебник — углубить знания, исследовать новые примеры и самостоятельно применить изученное. Лаборатории и практические задания позволяют перейти от понимания теории к её использованию.</p>
    </section>

    ${aboutBlock(topic, page, ctx)}

    ${lectureBlock(topic, page)}

    ${pathBlock(topic, page, ctx)}

    ${toolsBlock(course, page)}

    ${examBlock(site, topic, page)}
  </main>`;
  return layout(site, page, {
    kind: 'topic', title: topic.title, description: topic.lead, body: html,
    data: { page: { kind: 'topic' }, ...topicData(site, topic, page) }, scripts: SCRIPTS
  });
}

function labPage(site, topic, lab) {
  const page = P.lab(topic, lab);
  const course = topic.course;
  const ctx = renderCtx(site, topic, page, []);
  const usedIn = [];
  topic.sections.filter((s) => s.status === 'published').forEach((s) => {
    s.doc.blocks.filter((b) => b.type === 'lab' && b.lab === `lab/${lab.id}`).forEach((b) => {
      usedIn.push(`<li><a href="${rel(page, P.section(topic, s))}#${b.id}">Учебник · раздел ${s.number}. ${esc(s.title)}</a></li>`);
    });
  });
  (topic.video && topic.video.showMoments ? topic.video.moments : []).filter((m) => m.anchor && topic.sections.some((s) => s.doc && LRN.blocks.collectIds(s.doc.blocks).includes(m.anchor) && s.doc.blocks.some((b) => b.type === 'lab' && b.id === m.anchor)))
    .forEach((m) => usedIn.push(`<li><a href="${rel(page, P.video(topic))}#${m.id}" data-moment="video/${m.id}">Видеолекция · ${esc(m.at)} · ${esc(m.title)}</a></li>`));
  const html = `  <main class="lrn-page lrn-page--narrow" id="main" tabindex="-1">
    ${crumbs(page, [['Школа', P.school()], [course.title, P.course(course)], [topic.title, P.topic(topic)], ['Лаборатории', P.topic(topic) + '#path'], [lab.title]])}
    <header class="lrn-pagehead">
      <span class="lrn-sticker lrn-sticker--violet">Лаборатория</span>
      <h1 class="lrn-pagehead__title">${esc(lab.title)}</h1>
      <p class="lrn-pagehead__lead">${LRN.inline(lab.lead || '', ctx)}</p>
    </header>
    <section class="lrn-labbox lrn-labbox--page lrn-block" data-kind="lab" data-block="lab-page" data-lab="${esc(lab.id)}" aria-label="${esc(lab.title)}">
      <div class="lrn-lab" data-lab-root><noscript><p class="lrn-noscript">Лаборатория работает при включённом JavaScript.</p></noscript></div>
      <p class="lrn-block__status" data-status aria-live="polite"></p>
    </section>
    ${usedIn.length ? `<section class="lrn-related" aria-labelledby="rel-title">
      <h2 id="rel-title" class="lrn-related__title">Эта лаборатория встречается</h2>
      <ul>${usedIn.join('')}</ul>
      <p class="lrn-related__note">Это один и тот же компонент: параметры описаны один раз, а прогресс общий для всех мест, где он встроен.</p>
    </section>` : ''}
  </main>`;
  return layout(site, page, {
    kind: 'lab', title: `Лаборатория «${lab.title}»`, description: LRN.plain(lab.lead || ''), body: html + '\n' + videoDialog(),
    data: { page: { kind: 'lab', lab: lab.id }, ...topicData(site, topic, page), blocks: {}, labParams: { [lab.id]: lab }, labScripts: labScripts(page) },
    scripts: SCRIPTS
  });
}

function momentsList(topic, page) {
  const v = topic.video;
  const ref = resolver(topic, page);
  return `<section class="lrn-moments" aria-labelledby="mom-title">
        <h2 id="mom-title" class="lrn-moments__title">Фрагменты лекции</h2>
        <ol class="lrn-moments__list">
          ${v.moments.map((m) => {
            const r = ref(`book/${m.section}${m.anchor ? '#' + m.anchor : ''}`);
            const s = topic.sections.find((x) => x.id === m.section);
            return `<li class="lrn-moment" id="${esc(m.id)}">
            <button type="button" class="lrn-moment__time" data-seek="${LRN.parseTime(m.at)}" aria-label="Смотреть с ${esc(m.at)}: ${esc(m.title)}">▶ ${esc(m.at)}</button>
            <span class="lrn-moment__title">${esc(m.title)}</span>
            ${r && !r.planned ? `<a class="lrn-moment__link" href="${esc(r.href)}">Читать в учебнике: раздел ${s.number}</a>` : `<span class="lrn-moment__soon">Раздел ${s.number} учебника готовится</span>`}
          </li>`;
          }).join('\n          ')}
        </ol>
      </section>`;
}

function videoPage(site, topic) {
  const page = P.video(topic);
  const course = topic.course;
  const v = topic.video;
  const ref = resolver(topic, page);
  const html = `  <main class="lrn-page" id="main" tabindex="-1">
    ${crumbs(page, [['Школа', P.school()], [course.title, P.course(course)], [topic.title, P.topic(topic)], ['Видеолекция']])}
    <header class="lrn-pagehead">
      <span class="lrn-sticker lrn-sticker--violet">Видеолекция</span>
      <h1 class="lrn-pagehead__title">${esc(topic.title)}</h1>
      <p class="lrn-pagehead__lead">Видеолекция и интерактивный учебник дополняют друг друга. Видеолекция помогает понять основные идеи темы, а учебник — углубить знания, исследовать новые примеры и самостоятельно применить изученное. Лаборатории и практические задания позволяют перейти от понимания теории к её использованию.${v.showMoments ? ' Фрагменты лекции связаны с разделами учебника.' : ''}</p>
    </header>
    <div class="lrn-videoarea">
    <div class="lrn-videopage${v.showMoments || v.workbook ? '' : ' is-single'}${!v.showMoments && v.workbook && v.workbook.cover ? ' has-workbook' : ''}">
      <div class="lrn-videopage__main">
        <div class="lrn-player lrn-player--page" data-player data-start="0">${posterHtml(v, page, true)}</div>
        ${videoSwitch(v)}
      </div>
      ${v.showMoments || v.workbook ? `<div class="lrn-videopage__side">
        ${workbookCard(v, page)}
        ${v.showMoments ? momentsList(topic, page) : ''}
      </div>` : ''}
    </div>
    </div>
  </main>`;
  return layout(site, page, {
    kind: 'video', title: `Видеолекция «${topic.title}»`, description: topic.lead, body: html,
    data: { page: { kind: 'video' }, ...topicData(site, topic, page) }, scripts: SCRIPTS
  });
}

function glossaryPage(site, course) {
  const page = P.glossary(course);
  const uses = {};
  course.topics.forEach((topic) => topic.sections.filter((s) => s.status === 'published').forEach((s) => {
    const found = new Set();
    const scan = (v) => {
      if (typeof v === 'string') { for (const m of v.matchAll(/\[\[[^\]|]*\|([a-z0-9-]+)\]\]/g)) found.add(m[1]); }
      else if (Array.isArray(v)) v.forEach(scan);
      else if (v && typeof v === 'object') Object.values(v).forEach(scan);
    };
    scan(s.doc.blocks);
    s.doc.blocks.filter((b) => b.type === 'definition' && b.concept).forEach((b) => found.add(b.concept));
    found.forEach((id) => (uses[id] = uses[id] || []).push(`<a href="${rel(page, P.section(topic, s))}">${esc(topic.title)} · раздел ${s.number}</a>`));
  }));
  const sorted = [...course.glossary].sort((a, b) => a.term.localeCompare(b.term, 'ru'));
  const html = `  <main class="lrn-page lrn-page--narrow" id="main" tabindex="-1">
    ${crumbs(page, [['Школа', P.school()], [course.title, P.course(course)], ['Словарь понятий']])}
    <header class="lrn-pagehead">
      <span class="lrn-sticker lrn-sticker--lime">Словарь</span>
      <h1 class="lrn-pagehead__title">Понятия курса «${esc(course.title)}»</h1>
      <p class="lrn-pagehead__lead">Единый словарь курса: те же определения показываются во всплывающих подсказках учебника.</p>
    </header>
    <dl class="lrn-glossary">
      ${sorted.map((c) => `<div class="lrn-glossary__item" id="${esc(c.id)}">
        <dt>${esc(c.term)}${c.synonyms ? ` <span class="lrn-glossary__syn">(${c.synonyms.map(esc).join(', ')})</span>` : ''}</dt>
        <dd><p>${esc(c.definition)}</p>
          ${(c.related || []).length ? `<p class="lrn-glossary__rel">Связанные понятия: ${c.related.map((r) => { const x = course.glossary.find((g) => g.id === r); return `<a href="#${r}">${esc(x.term)}</a>`; }).join(', ')}</p>` : ''}
          ${uses[c.id] ? `<p class="lrn-glossary__uses">Где встречается: ${uses[c.id].join(', ')}</p>` : ''}</dd>
      </div>`).join('\n      ')}
    </dl>
  </main>`;
  return layout(site, page, { kind: 'glossary', title: `Словарь — ${course.title}`, body: html, data: { page: { kind: 'glossary' } }, scripts: SCRIPTS });
}

function coursePage(site, course) {
  const page = P.course(course);
  const html = `  <main class="lrn-page" id="main" tabindex="-1">
    ${crumbs(page, [['Школа', P.school()], [course.title]])}
    <header class="lrn-pagehead lrn-pagehead--course">
      ${icon(page, course.icon || 'book', 'lrn-pagehead__art', 96)}
      <span class="lrn-sticker lrn-sticker--violet">Курс</span>
      <h1 class="lrn-pagehead__title">${esc(course.title)}</h1>
      <p class="lrn-pagehead__lead">${esc(course.lead)}</p>
    </header>
    <ol class="lrn-topics">
      ${course.topics.map((t) => `<li><a class="lrn-topic" href="${rel(page, P.topic(t))}">
        <span class="lrn-num lrn-num--lg">${t.number}</span>
        <span class="lrn-topic__title">${esc(t.title)}</span>
        <span class="lrn-topic__lead">${esc(t.lead)}</span>
        <span class="lrn-topic__res">Учебник · ${t.video ? 'видеолекция · ' : ''}${t.labs.length} ${plural(t.labs.length, 'лаборатория', 'лаборатории', 'лабораторий')}</span>
      </a></li>`).join('')}
      <li class="lrn-topics__more">Следующие темы курса готовятся.</li>
    </ol>
    <p class="lrn-course-links"><a href="${rel(page, P.glossary(course))}">Словарь понятий курса →</a></p>
  </main>`;
  return layout(site, page, { kind: 'course', title: course.title, description: course.lead, body: html, data: { page: { kind: 'course' } }, scripts: SCRIPTS });
}

function schoolPage(site) {
  const page = P.school();
  const s = site.school;
  const html = `  <main class="lrn-page" id="main" tabindex="-1">
    <section class="lrn-cover lrn-cover--school">
      <p class="lrn-cover__kicker">${esc(s.brand.name)}</p>
      <h1 class="lrn-cover__title">${esc(s.brand.tagline)}</h1>
      <p class="lrn-cover__lead">${esc(s.lead)}</p>
      <img class="lrn-cover__art" src="${rel(page, 'assets/learn/icons/state.svg')}" alt="" width="160" height="160">
    </section>
    <section class="lrn-band" aria-labelledby="courses-title">
      <h2 class="lrn-band__title" id="courses-title">Курсы <span class="lrn-accent">школы</span></h2>
      <div class="lrn-res-grid">
        ${site.courses.map((c) => `<a class="lrn-res" href="${rel(page, P.course(c))}">${icon(page, c.icon || 'book', 'lrn-res__icon', 56)}<span class="lrn-res__title">${esc(c.title)}</span><span class="lrn-res__text">${esc(c.lead)}</span></a>`).join('')}
        <div class="lrn-res is-planned">${icon(page, 'book', 'lrn-res__icon', 56)}<span class="lrn-res__title">Следующие курсы</span><span class="lrn-res__text">Философия, социология, политология, право</span><span class="lrn-res__soon">готовятся</span></div>
      </div>
    </section>
    <section class="lrn-band" aria-labelledby="dir-title">
      <h2 class="lrn-band__title" id="dir-title">Специализированные <span class="lrn-accent">направления</span></h2>
      <div class="lrn-res-grid">
        ${s.directions.map((d) => `<a class="lrn-res" href="${rel(page, d.href)}">${icon(page, d.icon, 'lrn-res__icon', 56)}<span class="lrn-res__title">${esc(d.title)}</span><span class="lrn-res__text">${esc(d.text)}</span></a>`).join('')}
      </div>
    </section>
  </main>`;
  return layout(site, page, { kind: 'school', title: s.title, body: html, data: { page: { kind: 'school' } }, scripts: SCRIPTS });
}

/* ---------- Сборка ---------- */

function build() {
  const site = load();
  const errors = validate(site);
  if (errors.length) return { errors, files: {} };
  const files = {};
  files[P.school()] = schoolPage(site);
  site.courses.forEach((course) => {
    files[P.course(course)] = coursePage(site, course);
    files[P.glossary(course)] = glossaryPage(site, course);
    course.topics.forEach((topic) => {
      files[P.topic(topic)] = topicPage(site, topic);
      if (topic.video) files[P.video(topic)] = videoPage(site, topic);
      topic.labs.forEach((lab) => { files[P.lab(topic, lab)] = labPage(site, topic, lab); });
      topic.sections.filter((s) => s.status === 'published').forEach((s) => { files[P.section(topic, s)] = sectionPage(site, topic, s); });
    });
  });
  return { errors, files, site };
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  const { errors, files, site } = build();
  if (errors.length) {
    console.error(`Контент содержит ошибки (${errors.length}):\n- ` + errors.join('\n- '));
    process.exit(1);
  }
  const warnings = mediaWarnings(load());
  if (warnings.length) console.warn(`Предупреждения (${warnings.length}):\n- ` + warnings.join('\n- '));
  let stale = 0;
  for (const [file, html] of Object.entries(files)) {
    const full = path.join(ROOT, file);
    const current = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
    if (current === html) continue;
    if (check) { console.error(`Устарела страница: ${file}`); stale++; continue; }
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, html);
    console.log(`записано: ${file}`);
  }
  // Страница параграфа, снятого с публикации (черновик, демонстрационный текст), убирается с сайта;
  // исходный файл параграфа в content/ остаётся. Удаляются только страницы параграфов из topic.yaml.
  site.courses.forEach((course) => course.topics.forEach((topic) => topic.allSections.forEach((s) => {
    const file = P.section(topic, s);
    if (files[file] || !fs.existsSync(path.join(ROOT, file))) return;
    if (check) { console.error(`Лишняя страница неопубликованного параграфа: ${file}`); stale++; return; }
    fs.unlinkSync(path.join(ROOT, file));
    try { fs.rmdirSync(path.dirname(path.join(ROOT, file))); } catch (e) { /* в папке есть другие файлы */ }
    console.log(`снято с публикации: ${file}`);
  })));
  if (check && stale) {
    console.error('Запустите: node scripts/build-learn.js');
    process.exit(1);
  }
  console.log(check ? 'Страницы соответствуют контенту.' : `Готово: ${Object.keys(files).length} страниц.`);
}

module.exports = { build, load, validate, mediaWarnings, P, rel, pathSteps, pathErrors, pathLeaves, examErrors, examBlock, copyrightYears };
