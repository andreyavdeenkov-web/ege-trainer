'use strict';

/**
 * Сборка эталонной главы интерактивного учебника.
 *
 *   node prototypes/school/book/build.js
 *
 * 1. Проверяет content/chapter-1.json: заголовок главы, блоки — по схемам общего реестра
 *    (../hybrid/blocks/registry.js) и типов главы (blocks/book-blocks.js), медиатеку,
 *    паспорта элементов (у каждого интерактивного блока — операция, знание, обоснование).
 * 2. Собирает статическую страницу chapter-1.html (читается без JavaScript).
 * 3. Выгружает JSON Schema главы: schema/chapter.schema.json.
 *
 * Рабочий модуль школы, утверждённый гибридный прототип и их тесты не изменяются.
 */
const fs = require('node:fs');
const path = require('node:path');
const ILDS = require('../hybrid/blocks/registry.js');
const BOOK = require('./blocks/book-blocks.js');
const ILDX = require('../hybrid/blocks/details.js');

const here = __dirname;
const read = (f) => JSON.parse(fs.readFileSync(path.join(here, f), 'utf8'));
const chapter = read('content/chapter-1.json');
const media = read('content/media.json');
const { esc, md, inline } = ILDS;

/* ---------- 1. Проверка ---------- */
const errors = [];
const CHAPTER_REQUIRED = ['schemaVersion', 'kind', 'id', 'course', 'space', 'number', 'status', 'title', 'blocks'];
CHAPTER_REQUIRED.forEach((k) => { if (chapter[k] === undefined) errors.push('глава: нет поля ' + k); });
if (chapter.kind !== 'chapter' || chapter.space !== 'book') errors.push('глава: kind/space должны быть chapter/book');
if (!/^[A-Z]{3,4}-B\d{1,2}$/.test(chapter.id)) errors.push('глава: id вида CVL-B1');

/* Блоки проверяются по схемам реестра: обёртка в форму документа реестра. */
const wrapper = { schemaVersion: 2, id: chapter.course + '-' + chapter.number, course: chapter.course, number: String(chapter.number), status: chapter.status, title: chapter.title, blocks: chapter.blocks };
const v = ILDS.validate(wrapper, media);
errors.push(...v.errors);
Object.keys(media).forEach((k) => {
  if (media[k].status === 'verified' && !fs.existsSync(path.join(here, 'media', media[k].file))) errors.push('нет файла media/' + media[k].file);
});
/* Ссылки внутри главы */
const ids = new Set(chapter.blocks.map((b) => b.id));
chapter.blocks.forEach((b) => {
  if (b.type === 'sort' && b.phase === 'revision' && !ids.has(b.ref)) errors.push(b.id + ': ref на несуществующий блок');
  (b.back || []).forEach((r) => { if (!ids.has(r)) errors.push(b.id + ': back → ' + r); });
  (b.revisit || []).forEach((r) => { if (!ids.has(r.block)) errors.push(b.id + ': revisit → ' + r.block); });
  if (b.type === 'simulation') {
    const P = new Set(b.personas.map((x) => x.id)), A = new Set(b.actions.map((x) => x.id)), E = new Set(b.epochs.map((x) => x.id)), R = new Set(b.scale.map((x) => x.id));
    b.cells.forEach((c, i) => { if (!P.has(c.persona) || !A.has(c.action) || !E.has(c.epoch) || !R.has(c.result)) errors.push(b.id + ': клетка ' + i + ' ссылается на неизвестное значение'); });
    b.personas.forEach((p) => b.actions.forEach((a) => b.epochs.forEach((e) => {
      if (!b.cells.some((c) => c.persona === p.id && c.action === a.id && c.epoch === e.id)) errors.push(b.id + ': нет клетки ' + [p.id, a.id, e.id].join(':'));
    })));
  }
});
/* Паспорта: у каждого интерактивного элемента — операция, знание, обоснование (политика, принцип 1). */
const INTERACTIVE = new Set(['sort', 'toc-compare', 'simulation', 'facsimile', 'explain', 'cases', 'source', 'trap', 'norm', 'hypothesis', 'lab', 'model', 'thought-experiment']);
const passports = chapter.passports || {};
Object.keys(passports).forEach((k) => {
  if (!ids.has(k)) errors.push('паспорт для несуществующего блока ' + k);
  const pErr = [];
  (function check(schema, val) { ['operation', 'knowledge', 'why'].forEach((f) => { if (!val[f]) pErr.push(f); }); })(BOOK.PASSPORT, passports[k]);
  if (pErr.length) errors.push('паспорт ' + k + ': нет полей ' + pErr.join(', '));
});
const noPassport = chapter.blocks.filter((b) => INTERACTIVE.has(b.type) && !passports[b.id]).map((b) => b.id);
if (noPassport.length) errors.push('нет паспорта у интерактивных блоков: ' + noPassport.join(', '));
/* Согласованность с рабочим модулем школы: глава описана в данных курса (навигация курса и лекции) */
const { loadSchool } = require(path.join(__dirname, '..', '..', '..', 'scripts/build-school.js'));
const SCH = loadSchool();
const schoolCourse = SCH.course(chapter.course);
const chapterEntry = (schoolCourse.chapters || []).find((c) => c.number === chapter.number);
if (!chapterEntry) errors.push('глава не описана в data/school/…/course.js (chapters)');
else if (chapterEntry.title !== chapter.title || chapterEntry.subtitle !== chapter.subtitle) errors.push('название или подзаголовок главы расходятся с data/school/…/course.js');
if (errors.length) { console.error('Ошибки:\n  ' + errors.join('\n  ')); process.exit(1); }

/* Библиотека: общие компоненты, доступные главам, проверяются отрисовкой образца в контексте главы. */
BOOK.SHARED_TYPES.forEach((k) => { if (!ILDS.TYPES[k]) errors.push('в реестре нет типа ' + k); });
{
  const spec = { id: 'spec-map', type: 'concept-map', title: 'Образец', nodes: [{ id: 'a', label: 'A', x: 20, y: 50, text: 'текст A' }, { id: 'b', label: 'B', x: 80, y: 50, text: 'текст B' }], edges: [{ from: 'a', to: 'b', label: 'связь' }], start: 'a' };
  const r = ILDS.validate({ schemaVersion: 2, id: 'TST-1', course: 'TST', number: '1', status: 'draft', title: 'x', blocks: [spec] }, {});
  const c = ILDS.context({ blocks: [spec] }, {}, { mediaBase: 'media/' }); c.para = '§ 1'; c.counter = () => c.para;
  if (r.errors.length || !/data-map=/.test(ILDS.TYPES['concept-map'].render(spec, c))) errors.push('компонент concept-map не работает в контексте главы');
  if (errors.length) { console.error('Ошибки:\n  ' + errors.join('\n  ')); process.exit(1); }
}

/* ---------- 2. Страница ---------- */
const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
  '<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;1,7..72,400&family=Onest:wght@500;600;700;800&family=Caveat:wght@500;600&display=swap" rel="stylesheet">';

/** Тело главы. publicMode: без пометок согласования, паспортов и статусов проверки (публикационная версия). */
function renderBody(publicMode) {
  const ctx = ILDS.context(wrapper, media, { mediaBase: 'media/', deco: ILDX.deco });
  ctx.para = '';
  ctx.public = !!publicMode;
  ctx.counter = () => ctx.para; /* в главе вместо сквозной нумерации блоков — номер параграфа */
  return chapter.blocks.map((b) => {
    let html = ILDS.TYPES[b.type].render(b, ctx);
    const p = passports[b.id];
    if (publicMode) html = html.replace(/<ul class="review"[\s\S]*?<\/ul>/g, '');
    else if (p && html) html = html.replace('</header>', '</header>' + BOOK.passportHtml(p));
    return html;
  }).join('\n');
}
const body = renderBody(false);
const publicBody = renderBody(true);

/* Оглавление главы: параграфы и ключевые элементы */
const TOC_KIND = { sort: 'гипотеза', simulation: 'модель', facsimile: 'документы', 'toc-compare': 'сличение', explain: 'своими словами', cases: 'перенос', source: 'источник', norm: 'норма', 'self-check': 'самопроверка' };
let tocItems = '';
chapter.blocks.forEach((b) => {
  if (b.type === 'prose' && !b.cont) tocItems += `<li class="toc__part"><a href="#${b.id}"><span>${esc(b.numeral)}</span>${inline(b.title)}</a></li>`;
  else if (TOC_KIND[b.type] && b.title) tocItems += `<li><a href="#${b.id}"><span>${esc(TOC_KIND[b.type])}</span>${inline(b.title)}</a></li>`;
});
const toc = `<div class="tocbar" data-toc-bar><div class="wrap">
  <p class="tocbar__title"><b>Глава ${esc(chapter.number)}</b>${inline(chapter.title)}</p>
  <details class="toc" data-toc-nav><summary><span data-toc-current>Разделы главы</span></summary>
  <nav class="toc__panel" aria-label="Разделы главы"><ol>${tocItems}</ol></nav></details>
</div></div>`;

const svodT = media['svod-title'], cc = media['code-civil'];
const cover = `<section class="cover-x cvA chap-cover" aria-labelledby="chap-title"><div class="wrap">
  <p class="cvA__catalog cover-meta"><span>Школа социальных наук · Гражданское право · Учебник</span><span>Глава ${esc(chapter.number)} · тема программы: ${esc(chapter.topic)}</span></p>
  <div class="cvA__text">
    <p class="cvA__no" aria-hidden="true">I</p>
    <h1 id="chap-title">Чьё это <span class="hl">право?</span></h1>
    <p class="chap-sub">${inline(chapter.subtitle)}</p>
    <p class="cvA__rule cover-meta" aria-hidden="true">✦</p>
    <div class="cvA__lead">${md(chapter.lead)}</div>
    <p class="byline" style="margin-top:24px"><span>Автор — <b>${esc(chapter.byline)}</b></span><span>Источники главы: Гай · Дигесты · Code civil, 1804 · Свод законов, 1832 · ГК РФ</span></p>
  </div>
  <div class="cvA__plates" aria-label="Документы главы">
    <figure class="plate plate--code"><img src="media/${esc(cc.file)}" alt="${esc(cc.alt)}" width="${cc.width}" height="${cc.height}"><figcaption>Code civil des Français, 1804</figcaption></figure>
    <figure class="plate plate--svod"><img src="media/${esc(svodT.file)}" alt="${esc(svodT.alt)}" width="${svodT.width}" height="${svodT.height}"><figcaption>Законы гражданские, 1832</figcaption></figure>
    <span class="cvA__stamp" aria-hidden="true">${ILDX.stamp('source', { ring: '· IUS CIVILE · IUS GENTIUM · ', center: 'I', centerY: 74, tilt: -12 })}</span>
    <span class="cvA__margin" aria-hidden="true">${ILDX.note('чьё — а не о чём', { tone: 'pencil', arrow: 'back', side: 'right', tilt: -5 })}</span>
    <p class="cvA__ex">Сканы: Gallica (BnF); Австрийская национальная библиотека / Google Books — общественное достояние</p>
  </div>
</div></section>
<div class="cover cover-sentinel" aria-hidden="true"></div>
<section class="chap-pass" aria-label="Как устроена глава"><div class="wrap">
  <dl class="chap-pass__grid">
    <div><dt>Время</dt><dd>≈ ${chapter.time.reading} мин чтения и ≈ ${chapter.time.activity} мин исследования · ${chapter.time.sessions} сессии, пауза после § 3</dd></div>
    <div><dt>Маршрут</dt><dd>Глава понятна без видео. Видеолекция 1.1 — другой путь к той же теме: <a href="${esc(chapter.links.video[0].href)}">открыть</a></dd></div>
    <div><dt>Ваши ответы</dt><dd>Сохраняются только в этом браузере. Оценок нет: сопоставление с источником и версией автора</dd></div>
  </dl>
</div></section>`;

/* Куда дальше: видеолекции главы, страница курса, практикум (когда появится коллекция заданий) */
const coursePath = '/' + SCH.pathOf('course', schoolCourse);
const lectureLinks = (chapterEntry.lectures || []).map((n) => {
  const l = SCH.publishedLectures(chapter.course).find((x) => x.number === n);
  return l ? `<li><a href="/${SCH.pathOf('lecture', l)}"><b>${esc(l.number)}</b><span>${inline(l.title)}</span><small>Видеолекция</small></a></li>` : '';
}).join('');
const practiceLinks = (schoolCourse.practice || []).filter((pr) => (pr.lectures || []).some((n) => (chapterEntry.lectures || []).includes(n)))
  .map((pr) => `<li><a href="${esc(/^https?:/.test(pr.href) ? pr.href : '/' + pr.href)}"><b>✎</b><span>${inline(pr.title)}</span><small>Практикум</small></a></li>`).join('');
const nextNav = `<nav class="course-nav chap-next" aria-labelledby="chap-next-title"><div class="wrap">
  <h2 id="chap-next-title">Куда дальше</h2>
  <div class="course-nav__list"><ol>${lectureLinks}${practiceLinks}</ol>
  <a class="all" href="${coursePath}">Все материалы курса «${esc(schoolCourse.title)}» →</a></div>
</div></nav>`;

const credits = Object.keys(media).filter((k) => media[k].status === 'verified').map((k) => media[k]);
const page = `<!DOCTYPE html>
<!-- Собрано prototypes/school/book/build.js из content/*.json. Прототип: не редактируйте вручную. -->
<html lang="ru" class="no-js">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${esc(ILDS.plain(chapter.title))} · Гражданское право · глава ${esc(chapter.number)}</title>
<script>document.documentElement.className = document.documentElement.className.replace('no-js', 'js');try{var t=localStorage.getItem('sch-proto:hybrid:theme');if(t)document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>
${FONTS}
<link rel="stylesheet" href="../hybrid/hybrid.css">
<link rel="stylesheet" href="../hybrid/details.css">
<link rel="stylesheet" href="../explorations/explorations.css">
<link rel="stylesheet" href="book.css">
</head>
<body data-lecture="${esc(chapter.id)}" data-discipline="law" class="chapter-page">
<div class="proto-bar"><div class="wrap"><span>Интерактивный учебник · эталонная глава · прототип</span><a href="../research/CHAPTER-1-SCENARIO.md">Сценарий</a><a href="../research/TEXTBOOK-POLICY.md">Политика учебника</a><button class="review-btn" type="button" data-review-toggle aria-pressed="false">Режим согласования</button></div></div>
<header class="masthead"><div class="wrap">
  <nav class="masthead__nav" aria-label="Направления"><a href="#">ЕГЭ</a><a href="#">Олимпиады</a><a href="#" aria-current="true">Школа</a></nav>
  <a class="masthead__logo" href="#">Школа философии и&nbsp;социальных наук<small>Андрей Авдеенков</small></a>
  <div class="masthead__tools"><button class="theme-btn" type="button" data-theme-toggle aria-label="Тёмная тема">Тема ◐</button></div>
</div></header>
${ILDX.DEFS}
${toc}
<nav class="path" aria-label="Путь по школе"><div class="wrap">
  <ol><li><a href="#">Школа</a></li><li><a href="#">Школа социальных наук</a></li><li><a href="#">Гражданское право</a></li><li><a href="#">Учебник</a></li><li aria-current="page">Глава ${esc(chapter.number)}</li></ol>
  <span>Видеокурс · <b>Учебник</b> · Практикум</span>
</div></nav>
<main>
${cover}
<div class="blocks">
${body}
</div>
${nextNav}
</main>
<footer class="site-foot"><div class="wrap">
  <h2>Изображения</h2>
  <ul>${credits.map((m) => `<li>${inline(m.caption)} — ${ILDS.credit(m)}</li>`).join('')}</ul>
  <h2 style="margin-top:16px">Тексты источников</h2>
  <ul><li>Гай, «Институции» — латинский текст: The Latin Library; Ancientrome.ru. Дигесты 1.5.17 — The Latin Library.</li><li>Code civil des Français, 1804 — французская Викитека.</li><li>Гражданский кодекс РФ, Конституция РФ — система «Гарант», декабрь 2026 г.</li></ul>
</div></footer>
<script src="../hybrid/blocks/registry.js" defer></script>
<script src="../hybrid/blocks/behaviors.js" defer></script>
<script src="book.js" defer></script>
</body>
</html>
`;
fs.writeFileSync(path.join(here, 'chapter-1.html'), page);

/* ---------- 2а. Публикационная версия ----------
 * Та же глава по адресу утверждённой архитектуры: /school/social/civil-law/book/1/.
 * Без служебной полосы прототипа; навигация сайта; ключи хранения sch:book:… (изолированы);
 * режим согласования доступен по ?review. Стили и скрипты копируются из единственного
 * источника (гибрид, книга) в /school/assets/book/ при каждой сборке.
 */
const repo = path.join(here, '..', '..', '..');
const SITE = 'https://learn.avdeenkov.com';
const PUB_PATH = '/school/social/civil-law/book/' + chapter.number + '/';
const pubDir = path.join(repo, PUB_PATH);
const assetsDir = path.join(repo, 'school/assets/book');
const A = '../../../../assets/book/';
const PREFIX_FROM = /sch-proto:hybrid:/g, PREFIX_TO = 'sch:book:';
const desc = ILDS.plain(chapter.lead).replace(/\s+/g, ' ');
let pub = page
  .replace(body, () => publicBody)
  .replace('<!-- Собрано prototypes/school/book/build.js из content/*.json. Прототип: не редактируйте вручную. -->', '<!-- Собрано prototypes/school/book/build.js из prototypes/school/book/content/*.json. Не редактируйте вручную. -->')
  .replace('<meta name="robots" content="noindex">\n', '<meta name="description" content="' + esc(desc) + '">\n<link rel="canonical" href="' + SITE + PUB_PATH + '">\n' +
    '<meta property="og:type" content="article">\n<meta property="og:site_name" content="Школа философии и социальных наук">\n<meta property="og:title" content="' + esc(ILDS.plain(chapter.title)) + ' — Гражданское право, глава ' + chapter.number + '">\n' +
    '<meta property="og:description" content="' + esc(desc) + '">\n<meta property="og:url" content="' + SITE + PUB_PATH + '">\n<meta name="theme-color" content="#6046E0">\n' +
    '<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 32 32\'%3E%3Crect width=\'32\' height=\'32\' rx=\'8\' fill=\'%236046E0\'/%3E%3Ctext x=\'16\' y=\'22\' font-family=\'Arial\' font-size=\'15\' font-weight=\'700\' fill=\'white\' text-anchor=\'middle\'%3EАА%3C/text%3E%3C/svg%3E">\n')
  .replace(PREFIX_FROM, PREFIX_TO)
  .replace('href="../hybrid/hybrid.css"', 'href="' + A + 'hybrid.css"').replace('href="../hybrid/details.css"', 'href="' + A + 'details.css"')
  .replace('href="../explorations/explorations.css"', 'href="' + A + 'explorations.css"').replace('href="book.css"', 'href="' + A + 'book.css"')
  .replace('src="../hybrid/blocks/registry.js"', 'src="' + A + 'registry.js"').replace('src="../hybrid/blocks/behaviors.js"', 'src="' + A + 'behaviors.js"').replace('src="book.js"', 'src="' + A + 'book.js"')
  .replace(/<div class="proto-bar">[\s\S]*?<\/div><\/div>\n/, '<a class="skip" href="#chap-title">Перейти к содержанию</a>\n')
  .replace('<nav class="masthead__nav" aria-label="Направления"><a href="#">ЕГЭ</a><a href="#">Олимпиады</a><a href="#" aria-current="true">Школа</a></nav>',
    '<nav class="masthead__nav" aria-label="Направления"><a href="../../../../../index.html">ЕГЭ</a><a href="../../../../../olympiad.html">Олимпиады</a><a href="../../../../" aria-current="true">Школа</a></nav>')
  .replace('<a class="masthead__logo" href="#">', '<a class="masthead__logo" href="../../../../">')
  .replace('<ol><li><a href="#">Школа</a></li><li><a href="#">Школа социальных наук</a></li><li><a href="#">Гражданское право</a></li><li><a href="#">Учебник</a></li>',
    '<ol><li><a href="../../../../">Школа</a></li><li><a href="../../../">Школа социальных наук</a></li><li><a href="../../">Гражданское право</a></li><li>Учебник</li>')
  .replace('<span>Видеокурс · <b>Учебник</b> · Практикум</span>', '<span><a href="../../1-1/">Видеолекция 1.1</a> · <b>Учебник</b></span>')
  .replace('<main>', '<main id="main">')
  .replace(/(href|src)="\/school\//g, '$1="../../../../');
if (/href="#"|proto-bar|\.\.\/hybrid\/|\.\.\/explorations\/|sch-proto:|class="review|data-review|Паспорт элемента|на утверждение|новая формулировка/.test(pub)) { console.error('Публикационная версия: остались служебные ссылки или ключи прототипа'); process.exit(1); }
fs.mkdirSync(path.join(pubDir, 'media'), { recursive: true });
fs.mkdirSync(assetsDir, { recursive: true });
fs.writeFileSync(path.join(pubDir, 'index.html'), pub);
Object.keys(media).filter((k) => media[k].status === 'verified').forEach((k) => fs.copyFileSync(path.join(here, 'media', media[k].file), path.join(pubDir, 'media', media[k].file)));
[['../hybrid/hybrid.css', 'hybrid.css'], ['../hybrid/details.css', 'details.css'], ['../explorations/explorations.css', 'explorations.css'], ['book.css', 'book.css'],
  ['../hybrid/blocks/registry.js', 'registry.js'], ['../hybrid/blocks/behaviors.js', 'behaviors.js'], ['book.js', 'book.js']].forEach(([from, to]) => {
  let src = fs.readFileSync(path.join(here, from), 'utf8').replace(PREFIX_FROM, PREFIX_TO);
  /* В публичной версии режима согласования нет: переключатель и параметр ?review вырезаются из скрипта. */
  if (to === 'behaviors.js') {
    const cut = src.replace(/\/\* -+ Режим согласования формулировок -+ \*\/[\s\S]*?(?=\/\* -+ )/, '');
    if (cut === src) { console.error('Не найден блок режима согласования в behaviors.js'); process.exit(1); }
    src = cut;
  }
  fs.writeFileSync(path.join(assetsDir, to), '/* Копия ' + from.replace('../', 'prototypes/school/').replace(/^(book\.)/, 'prototypes/school/book/$1') + ' — собирается prototypes/school/book/build.js; не редактируйте здесь. */\n' + src);
});

/* ---------- 3. Схема ---------- */
fs.mkdirSync(path.join(here, 'schema'), { recursive: true });
const types = Object.keys(BOOK.TYPES).concat(BOOK.SHARED_TYPES);
const schema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'Глава интерактивного учебника (schemaVersion 1)',
  type: 'object',
  required: CHAPTER_REQUIRED,
  properties: {
    schemaVersion: { enum: [1] }, kind: { enum: ['chapter'] }, space: { enum: ['book'] },
    id: { type: 'string', pattern: '^[A-Z]{3,4}-B\\d{1,2}$' }, course: { type: 'string' }, number: { type: 'number' },
    status: { enum: ['draft', 'published'] }, title: { type: 'string' }, subtitle: { type: 'string' }, lead: { type: 'string' }, byline: { type: 'string' },
    topic: { type: 'string' }, discovery: { type: 'string', description: 'Открытие главы (политика, принцип 6)' },
    time: { type: 'object', properties: { reading: { type: 'number' }, activity: { type: 'number' }, sessions: { type: 'number' } } },
    art: { type: 'object' }, links: { type: 'object' }, review: { type: 'array' },
    passports: { type: 'object', additionalProperties: BOOK.PASSPORT },
    blocks: { type: 'array', items: { oneOf: types.map((k) => Object.assign({ title: ILDS.TYPES[k].title }, ILDS.TYPES[k].schema)) } }
  }
};
fs.writeFileSync(path.join(here, 'schema/chapter.schema.json'), JSON.stringify(schema, null, 2) + '\n');

const words = (x) => typeof x === 'string' ? (x.match(/[\p{L}\d]+/gu) || []).length : Array.isArray(x) ? x.reduce((s, y) => s + words(y), 0) : x && typeof x === 'object' ? Object.keys(x).filter((k) => !['review', 'id', 'type', 'latin'].includes(k)).reduce((s, k) => s + words(x[k]), 0) : 0;
console.log('chapter-1.html собрана · блоков: ' + chapter.blocks.length + ' · слов авторского текста: ' + words(chapter.blocks.filter((b) => b.type === 'prose')) + ' · всего: ' + words(chapter.blocks));
if (v.warnings.length) console.log('Предупреждения:\n  ' + v.warnings.join('\n  '));
