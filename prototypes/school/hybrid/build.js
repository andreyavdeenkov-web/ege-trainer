'use strict';

/**
 * Сборка гибридного прототипа (Intellectual Lab Design System).
 *
 *   node prototypes/school/hybrid/build.js
 *
 * 1. Проверяет content/*.json по схемам из blocks/registry.js.
 * 2. Сверяет перенесённое содержание с рабочими данными лекции
 *    (data/school/social/civil-law/1-1.js): разбор лаборатории, понятия,
 *    тезисы, результаты — дословно.
 * 3. Собирает статические страницы: lecture-1-1.html, lecture-1-1-platforms.html
 *    (демонстрация переключения платформ на тестовых ссылках), components.html.
 * 4. Выгружает JSON Schema: schema/lecture.schema.json, schema/media.schema.json.
 *
 * Рабочий модуль школы, его страницы и тесты не затрагиваются.
 */
const fs = require('node:fs');
const path = require('node:path');
const ILDS = require('./blocks/registry.js');
const ILDX = require('./blocks/details.js');

const here = __dirname;
const repo = path.join(here, '..', '..', '..');
const read = (f) => JSON.parse(fs.readFileSync(path.join(here, f), 'utf8'));

const lecture = read('content/lecture-1-1.json');
const media = read('content/media.json');
const course = read('content/course.json');
const school = read('content/school.json');

/* 1. Схемы */
const { errors, warnings } = ILDS.validate(lecture, media);
if (errors.length) {
  console.error('Ошибки в данных:\n  ' + errors.join('\n  '));
  process.exit(1);
}
Object.keys(media).forEach((k) => {
  const m = media[k];
  if (m.status === 'verified' && !fs.existsSync(path.join(here, 'media', m.file))) {
    console.error('Нет файла media/' + m.file);
    process.exit(1);
  }
});

/* 2. Сверка с рабочими данными */
const { loadSchool } = require(path.join(repo, 'scripts/build-school.js'));
const W = JSON.parse(JSON.stringify(loadSchool().lecture('CVL-1-1')));
const block = (id) => lecture.blocks.find((b) => b.id === id);
const fidelity = [];
function same(label, a, b) {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  fidelity.push((ok ? '✓ ' : '✗ ') + label);
  if (!ok) { console.error('Расхождение: ' + label); process.exit(1); }
}
const wlab = W.labs[0];
const flat = (items) => items.map((it) => typeof it === 'string' ? ['text', it] : it.type === 'table' ? ['table', it.caption, it.head, it.rows] : ['note', it.title, it.text]);
const flatV2 = (items) => items.map((it) => it.kind === 'text' ? ['text', it.body] : it.kind === 'table' ? ['table', it.caption, it.columns, it.rows.map((r) => r.cells)] : ['note', it.title, it.body]);
same('разбор лаборатории — дословно (вводный абзац, таблица, 4 различия, 2 вывода)', flatV2(block('lab-1').analysis), flat(wlab.analysis));
same('ситуация лаборатории', block('lab-1').situation, wlab.situation.join('\n\n'));
same('задание лаборатории', block('lab-1').task, wlab.task[0].items.map((t) => '- ' + t).join('\n'));
same('результаты обучения', block('outcomes').items, W.outcomes);
same('ключевые понятия', block('concepts').items.map((c) => [c.term, c.original, c.definition, c.note]), W.concepts.map((c) => [c.term, c.original, c.definition, c.note]));
same('тезисы конспекта', block('takeaways').items, W.takeaways);
same('видео YouTube', block('video').youtube, W.video.youtube);

/* 3. Страницы */
const md = ILDS.md;
const esc = ILDS.esc;
const inline = ILDS.inline;
const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
  '<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;1,7..72,400&family=Onest:wght@500;600;700;800&family=Caveat:wght@500;600&display=swap" rel="stylesheet">';

function shell(o) {
  return `<!DOCTYPE html>
<!-- Собрано prototypes/school/hybrid/build.js из content/*.json. Прототип: не редактируйте вручную. -->
<html lang="ru" class="no-js">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${esc(o.title)}</title>
<script>document.documentElement.className = document.documentElement.className.replace('no-js', 'js');try{var t=localStorage.getItem('sch-proto:hybrid:theme');if(t)document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>
${FONTS}
<link rel="stylesheet" href="hybrid.css">
${o.plain ? '' : '<link rel="stylesheet" href="details.css">'}
</head>
<body data-lecture="${esc(lecture.id)}" data-discipline="${esc(o.discipline || course.discipline || 'law')}">
<div class="proto-bar"><div class="wrap"><span>Intellectual Lab Design System · прототип</span>${o.nav}${o.review ? '<button class="review-btn" type="button" data-review-toggle aria-pressed="false">Режим согласования</button>' : ''}${o.scale ? '<button class="review-btn" type="button" data-scale-toggle aria-pressed="false">Макет наполнения</button>' : ''}</div></div>
<header class="masthead"><div class="wrap">
  <nav class="masthead__nav" aria-label="Направления"><a href="#">ЕГЭ</a><a href="#">Олимпиады</a><a href="#" aria-current="true">Школа</a></nav>
  <a class="masthead__logo" href="#">Школа философии и&nbsp;социальных наук<small>Андрей Авдеенков</small></a>
  <div class="masthead__tools"><button class="theme-btn" type="button" data-theme-toggle aria-label="Тёмная тема">Тема ◐</button></div>
</div></header>
${o.plain ? '' : ILDX.DEFS}
${o.toc || ''}
${o.body}
<script src="blocks/registry.js" defer></script>
<script src="blocks/behaviors.js" defer></script>
</body>
</html>
`;
}

const NAV = (cur) => [['home.html', 'Главная'], ['direction.html', 'Направление'], ['course.html', 'Курс'], ['lecture-1-1.html', 'Лекция 1.1'], ['details.html', 'Детали'], ['components.html', 'Компоненты'], ['approvals.html', 'На утверждение'], ['lecture-1-1-platforms.html', 'Демо: платформы']]
  .map(([h, t]) => `<a href="${h}"${h === cur ? ' aria-current="page"' : ''}>${t}</a>`).join('');

/** Закреплённое оглавление: части и разделы. Работает и без JavaScript (details/summary). */
function tocFor(lec) {
  let n = 0;
  const items = lec.blocks.map((b) => {
    if (b.type === 'part') return `<li class="toc__part"><a href="#${b.id}"><span>${esc(b.numeral || '')}</span>${inline(b.title)}</a></li>`;
    if (b.type === 'video') return '';
    n += 1;
    if (!b.title && b.type !== 'video') return '';
    return `<li><a href="#${b.id}"><span>${String(n).padStart(2, '0')}</span>${inline(b.title)}</a></li>`;
  }).join('');
  return `<div class="tocbar" data-toc-bar><div class="wrap">
  <p class="tocbar__title"><b>${esc(lec.number)}</b>${inline(lec.title)}</p>
  <details class="toc" data-toc-nav><summary><span data-toc-current>Разделы лекции</span></summary>
  <nav class="toc__panel" aria-label="Разделы лекции"><ol><li><a href="#video"><span>▶</span>Видеолекция</a></li>${items}</ol></nav></details>
</div></div>`;
}

function lecturePage(lec, file, banner, plain) {
  const ropts = { course, mediaBase: 'media/', deco: plain ? null : ILDX.deco };
  const ctx = ILDS.context(lec, media, ropts);
  const cover = ctx.media(lec.cover);
  const credits = Object.keys(media).filter((k) => media[k].status === 'verified').map((k) => media[k]);
  const body = `<nav class="path" aria-label="Путь по школе"><div class="wrap">
  <ol><li><a href="#">Школа</a></li><li><a href="#">Школа социальных наук</a></li><li><a href="#">${esc(course.title)}</a></li><li aria-current="page">Лекция ${esc(lec.number)}</li></ol>
  <span>${esc(course.labTitle)} · видеолекция</span>
</div></nav>
<main>
${banner || ''}
<section class="cover" aria-labelledby="title"><div class="wrap">
  <div class="cover__text">
    <p class="kicker"><span class="num">${esc(lec.number.replace(/^(\d)\./, '0$1.'))}</span><a href="#">${esc(course.title)}</a></p>
    <h1 id="title">${inline(lec.title).replace(/гражданским\?$/, '<em>гражданским?</em>')}</h1>
    <div class="standfirst">${md(lec.lead)}</div>
    <p class="byline"><span>Автор — <b>${esc(lec.byline)}</b></span><span>Школа социальных наук</span></p>
  </div>
  ${cover ? `<figure class="cover__fig"><div class="frame"><img src="media/${esc(cover.file)}" alt="${esc(cover.alt)}" width="${cover.width}" height="${cover.height}"></div><figcaption>${inline(cover.caption)}<span class="credit">${ILDS.credit(cover)}</span></figcaption></figure>` : ''}
</div></section>
<div class="blocks">
${ILDS.renderBlocks(lec, media, ropts)}
</div>
<nav class="course-nav" aria-labelledby="cn"><div class="wrap">
  <h2 id="cn">Курс «${esc(course.title)}»</h2>
  <div class="course-nav__list"><ol><li><a href="#" aria-current="page"><b>${esc(lec.number)}</b><span>${inline(lec.title)}</span><small>Вы здесь</small></a></li></ol>
  <a class="all" href="#">Все лекции курса →</a></div>
</div></nav>
</main>
<footer class="site-foot"><div class="wrap">
  <h2>Изображения</h2>
  <ul>${credits.map((m) => `<li>${inline(m.caption)} — ${ILDS.credit(m)}</li>`).join('')}</ul>
</div></footer>`;
  return shell({ title: `${ILDS.plain(lec.title)} · гибрид A + B`, nav: NAV(file), body, toc: tocFor(lec), review: true, plain });
}

const out = [];
function write(file, html) { fs.writeFileSync(path.join(here, file), html); out.push(file); }

write('lecture-1-1.html', lecturePage(lecture, 'lecture-1-1.html'));
write('lecture-1-1-plain.html', lecturePage(lecture, 'lecture-1-1-plain.html',
  '<div class="wrap"><p class="small" style="padding:14px 0;border-bottom:1px dashed var(--rule)"><b>Для сравнения.</b> Та же страница без слоя Creative Editorial Details.</p></div>', true));

const demo = JSON.parse(JSON.stringify(lecture));
Object.assign(demo.blocks.find((b) => b.type === 'video'), { vk: 'https://vkvideo.ru/video-1_2', rutube: 'https://rutube.ru/video/0123456789abcdef0123456789abcdef/' });
write('lecture-1-1-platforms.html', lecturePage(demo, 'lecture-1-1-platforms.html',
  '<div class="wrap"><p class="small" style="padding:14px 0;border-bottom:1px dashed var(--rule)"><b>Демонстрация.</b> Ссылки VK Видео и RuTube — тестовые: показан переключатель платформ, ролики по ним не откроются.</p></div>'));

const EXAMPLE_TE = {
  id: 'te-scheme', type: 'thought-experiment', title: '‹Название проблемы›',
  scenario: 'Представьте, что… ‹условие мысленного эксперимента из материалов лекции›',
  variations: [{ label: 'Изменим условие', text: '‹вариант условия›' }],
  question: '‹Философский вопрос к ученику›',
  positions: [
    { id: 'p1', label: '‹Позиция A›', argument: '‹аргумент позиции›', thinker: '‹автор›' },
    { id: 'p2', label: '‹Позиция B›', argument: '‹аргумент позиции›', thinker: '‹автор›' }
  ],
  commentary: [{ kind: 'text', body: '‹комментарий автора лекции›' }]
};
/* Каталог компонентов */
const PH = (t) => `‹${t}›`;
const SPECIMENS = {
  part: { id: 'sp-part', type: 'part', numeral: 'II', title: PH('Название части'), summary: PH('Одна фраза о том, что исследуется в этой части') },
  norm: { id: 'sp-norm', type: 'norm', act: PH('Нормативный акт'), article: PH('Статья N'), clauses: [{ n: '1.', text: PH('Текст пункта 1 по официальной публикации') }, { n: '2.', text: PH('Текст пункта 2') }], questions: [PH('Вопрос к норме: кто, при каких условиях, какое последствие?')] },
  model: { id: 'sp-model', type: 'model', demo: true, title: PH('Название модели'), lead: 'Пример показывает механику компонента на условной линейной зависимости; это **не** учебное содержание.',
    x: { label: 'x', from: 0, to: 10, step: 1 }, y: { label: 'y', min: 0, max: 20 },
    params: [{ id: 'a', label: 'Параметр a', min: 0, max: 20, value: 12 }, { id: 'b', label: 'Параметр b', min: 0, max: 3, step: 0.1, value: 1 }],
    series: [{ label: 'y₁ = a − b·x', formula: 'a - b * x' }, { label: 'y₂ = b·x', formula: 'b * x' }], question: PH('Вопрос-наблюдение к модели') },
  trap: { id: 'sp-trap', type: 'trap', claim: PH('Правдоподобное, но неверное утверждение из материалов лекции'), verdict: 'false', explanation: [{ kind: 'text', body: PH('Разбор автора: почему утверждение кажется верным и где ошибка') }] },
  'thought-experiment': EXAMPLE_TE
};

for (const sp of Object.values(SPECIMENS)) {
  const r = ILDS.validate({ schemaVersion: 2, id: 'TST-1-1', course: 'TST', number: '1.1', status: 'draft', title: 'схема', blocks: [sp] }, {});
  if (r.errors.length) { console.error(r.errors); process.exit(1); }
}

const used = {};
lecture.blocks.forEach((b) => { (used[b.type] = used[b.type] || []).push(b.id); });
const fields = (schema) => Object.keys(schema.properties).filter((k) => !['id', 'type', 'review', 'variant'].includes(k))
  .map((k) => `<code>${k}</code>${(schema.required || []).includes(k) ? '*' : ''}`).join(', ');
const DN = (list) => (list || []).map((d) => d === 'all' ? 'все дисциплины' : ILDS.DISCIPLINES[d].title.toLowerCase()).join(', ');
const catalog = `<main>
<section class="cover"><div class="wrap"><div class="cover__text" style="grid-column:1/-1">
  <p class="kicker"><span class="num">ILDS</span>Intellectual Lab Design System</p>
  <h1>Компоненты <em>образовательной</em> страницы</h1>
  <div class="standfirst"><p>Каждый тип блока описан один раз: педагогическая функция, визуальный формат, доступная альтернатива, поведение на телефоне, что сохраняется у ученика и какие поля редактирует автор. Набор и порядок блоков в лекции выбирает автор; сценарии ниже — подсказки, а не шаблоны. Схемы полей: <a href="schema/lecture.schema.json">schema/lecture.schema.json</a>.</p></div>
</div></div></section>
<div class="blocks">
<section class="block block--v-band" aria-labelledby="disc-t"><div class="wrap">
  <header class="block__head"><p class="block__kicker"><span class="block__n">§?∂</span>Дисциплины</p><h2 class="block__title" id="disc-t">Общая идентичность — собственный характер</h2></header>
  <ul class="disc-grid">${Object.keys(ILDS.DISCIPLINES).map((k) => { const d = ILDS.DISCIPLINES[k]; return `<li><span class="mark" style="color:${d.accent}">${esc(d.mark)}</span><b>${esc(d.title)}</b><p>Мотив: ${esc(d.motif)}. Характерные компоненты: ${d.signature.map((t) => `<a href="#type-${t}">${esc(ILDS.TYPES[t].title.toLowerCase())}</a>`).join(', ')}. Акцент <code>${d.accent}</code>${k === 'law' ? ' (фирменный цвет)' : ''}.</p></li>`; }).join('')}</ul>
</div></section>
<section class="block" aria-labelledby="pat-t"><div class="wrap">
  <header class="block__head"><p class="block__kicker"><span class="block__n">→</span>Сценарии</p><h2 class="block__title" id="pat-t">Рекомендованные сценарии занятия</h2></header>
  <p class="block__lead">Подсказка автору при создании лекции. Любой шаг можно удалить, переставить или заменить; лекция 1.1 построена по собственному замыслу.</p>
  <ul class="patterns">${ILDS.PATTERNS.map((pt) => `<li><b>${esc(pt.title)}</b> <span class="small">· ${DN(pt.disciplines)}</span><ol>${pt.steps.map((st) => `<li>${esc(ILDS.TYPES[st].title)}</li>`).join('')}</ol></li>`).join('')}</ul>
</div></section>
${Object.keys(ILDS.TYPES).map((t, i) => {
  const T = ILDS.TYPES[t];
  const where = used[t] ? used[t].map((id) => `<a href="lecture-1-1.html#${id}">${id}</a>`).join(', ') : 'в лекции 1.1 не используется';
  const sp = SPECIMENS[t];
  return `<section class="block" id="type-${t}" aria-labelledby="type-${t}-t"><div class="wrap">
  <header class="block__head"><p class="block__kicker"><span class="block__n">${String(i + 1).padStart(2, '0')}</span><code>${t}</code></p><h2 class="block__title" id="type-${t}-t">${esc(T.title)}</h2></header>
  <dl class="glossary">
    <div class="entry"><dt>Функция</dt><dd>${esc(T.meta.function)}</dd></div>
    <div class="entry"><dt>Визуальный формат</dt><dd>${esc(T.meta.format)}</dd></div>
    <div class="entry"><dt>Доступная альтернатива</dt><dd>${esc(T.meta.fallback)}</dd></div>
    <div class="entry"><dt>Телефон</dt><dd>${esc(T.meta.mobile)}</dd></div>
    <div class="entry"><dt>Сохраняется у ученика</dt><dd>${esc(T.meta.saves)}</dd></div>
    <div class="entry"><dt>Дисциплины</dt><dd>${DN(T.meta.disciplines)}</dd></div>
    <div class="entry"><dt>Поля для CMS</dt><dd>${fields(T.schema)}<small>* — обязательное поле; у всех блоков есть также <code>variant</code> (оформление) и <code>review</code> (происхождение текста)</small></dd></div>
    <div class="entry"><dt>В лекции 1.1</dt><dd>${where}</dd></div>
  </dl>
  ${sp ? '<p class="label" style="margin:18px 0 0 calc(25% + 7px)">Образец компонента (подстановочные поля ‹…›)</p>' : ''}
</div></section>${sp ? ILDS.renderBlocks({ id: 'TST-1-1', title: 'образец', blocks: [sp] }, {}, { course: { labTitle: 'Лаборатория' } }) : ''}`;
}).join('\n')}
</div>
</main>`;
write('components.html', shell({ title: 'Компоненты · Intellectual Lab Design System', nav: NAV('components.html'), body: catalog }));

/* Главная, направление, курс — из тех же данных */
const lectures = course.lectures.map((f) => read('content/' + f));
const L1 = lectures[0];
const inside = (lec) => {
  const seen = [];
  lec.blocks.filter((b) => !['part', 'outcomes', 'concepts', 'takeaways'].includes(b.type)).forEach((b) => {
    const t = b.type === 'lab' ? course.labTitle : ILDS.TYPES[b.type].title;
    if (!seen.includes(t)) seen.push(t);
  });
  return seen;
};
const D = ILDS.DISCIPLINES[course.discipline];
const demoRow = (mark, title, note) => `<li class="register__row is-demo demo-fill"><a href="#" tabindex="-1" aria-hidden="true"><span class="mark">${mark}</span><span><b>${title}</b><em>${note}</em></span><span class="count">‹N лекций›</span></a></li>`;
const coverFig = (m) => m ? `<figure class="issue__fig"><div class="frame"><img src="media/${esc(m.file)}" alt="${esc(m.alt)}" width="${m.width}" height="${m.height}"></div><figcaption>${inline(m.caption)}<span class="credit">${ILDS.credit(m)}</span></figcaption></figure>` : '';
const verified = (id) => (media[id] && media[id].status === 'verified') ? media[id] : null;
const pathNav = (items) => `<nav class="path" aria-label="Путь по школе"><div class="wrap"><ol>${items.map((it, i) => i === items.length - 1 ? `<li aria-current="page">${esc(it[0])}</li>` : `<li><a href="${it[1]}">${esc(it[0])}</a></li>`).join('')}</ol><span>${esc(school.title)}</span></div></nav>`;

const issue = `<section class="issue" aria-labelledby="issue-t"><div class="wrap">
  <div class="issue__label"><p class="label">Лекция курса «${esc(course.title)}»</p><p class="issue__num">${esc(L1.number.replace(/^(\d)\./, '0$1.'))}</p></div>
  <div class="issue__body"><h2 id="issue-t"><a href="lecture-1-1.html">${inline(L1.title)}</a></h2><div class="prose">${md(L1.lead.split('\n\n')[0])}</div>
  <p class="issue__inside">${inside(L1).map((t) => `<span>${esc(t)}</span>`).join('')}</p>
  <a class="cta" href="lecture-1-1.html"><i aria-hidden="true">▶</i>Открыть лекцию</a></div>
  ${coverFig(verified(L1.cover))}
</div></section>`;

const home = `${pathNav([[school.title, 'home.html']])}<main>
<section class="index-hero"><div class="wrap"><h1>Школа философии <em>и</em> социальных наук</h1><p class="index-hero__lead">${inline(school.lead)}</p></div></section>
${issue}
<section class="register" aria-label="Направления и курсы"><div class="wrap">
  ${school.directions.map((d) => `<div class="register__dir"><h2>${ILDX.emblem(course.discipline)}<a href="direction.html">${esc(d.title)}</a><small>${d.courses.length} ${d.courses.length === 1 ? 'курс' : 'курса'}</small></h2>
  <ul class="register__list"><li class="register__row"><a href="course.html"><span class="mark" aria-hidden="true">${esc(D.mark)}</span><span><b>${esc(course.title)}</b><em>${esc(D.title)} · ${md(course.lead.split('\n\n')[0]).replace(/<\/?p>/g, '')}</em></span><span class="count">${lectures.length} ${lectures.length === 1 ? 'лекция' : 'лекции'}</span></a></li>
  ${demoRow('∂', '‹Курс экономики›', 'Экономика · макет наполнения')}${demoRow('%', '‹Курс социологии›', 'Социология · макет наполнения')}</ul></div>`).join('')}
  <div class="register__dir demo-fill"><h2>‹Школа философии›<small>макет наполнения</small></h2><ul class="register__list">${demoRow('?', '‹Курс философии›', 'Философия · условная позиция')}</ul></div>
</div></section></main>`;
write('home.html', shell({ title: school.title + ' · прототип', nav: NAV('home.html'), body: home, scale: true }));

const dir = school.directions[0];
const direction = `${pathNav([['Школа', 'home.html'], [dir.title, 'direction.html']])}<main>
<section class="index-hero"><div class="wrap"><h1>${esc(dir.title)}</h1><p class="index-hero__lead">Курсы по дисциплинам: право, экономика, социология, политология.</p></div></section>
<section class="register" aria-label="Курсы по дисциплинам"><div class="wrap">
  <div class="register__dir"><h2>${ILDX.emblem(course.discipline)}${esc(D.title)}<small>${esc(D.motif)}</small></h2>
  <ul class="register__list"><li class="register__row"><a href="course.html"><span class="mark" aria-hidden="true">${esc(L1.number)}</span><span><b>${esc(course.title)}</b><em>${lectures.length} ${lectures.length === 1 ? 'лекция' : 'лекции'} · ${esc(course.labTitle)}</em></span><span class="count">→</span></a></li></ul></div>
  ${['economics', 'sociology', 'politics'].map((k) => `<div class="register__dir demo-fill"><h2>${ILDX.emblem(k)}${esc(ILDS.DISCIPLINES[k].title)}<small>макет наполнения</small></h2><ul class="register__list">${demoRow(ILDS.DISCIPLINES[k].mark, '‹Название курса›', 'условная позиция')}</ul></div>`).join('')}
</div></section></main>`;
write('direction.html', shell({ title: dir.title + ' · прототип', nav: NAV('direction.html'), body: direction, scale: true }));

const courseHtml = `${pathNav([['Школа', 'home.html'], [dir.title, 'direction.html'], [course.title, 'course.html']])}<main>
<section class="cover"><div class="wrap"><div class="cover__text">
  <p class="kicker"><span class="num">${esc(D.mark)}</span>${esc(D.title)} · курс</p>
  <h1>${esc(course.title)}</h1>
  <div class="standfirst">${md(course.lead)}</div>
  <p class="byline"><span>Автор — <b>Андрей Авдеенков</b></span><span>${lectures.length} ${lectures.length === 1 ? 'лекция' : 'лекции'}</span><span>${esc(course.labTitle)}</span></p>
</div>${verified('svod-1832') ? `<figure class="cover__fig"><div class="frame"><img src="media/${media['svod-1832'].file}" alt="${esc(media['svod-1832'].alt)}" width="720" height="1073"></div><figcaption>${inline(media['svod-1832'].caption)}<span class="credit">${ILDS.credit(media['svod-1832'])}</span></figcaption></figure>` : ''}</div></section>
<section class="programme" aria-labelledby="prog-t"><div class="wrap">
  <header class="block__head"><p class="block__kicker"><span class="block__n">${lectures.length}</span>Программа</p><h2 class="block__title" id="prog-t">Лекции курса</h2></header>
  <ol>${lectures.map((l) => `<li class="lesson"><p class="lesson__num">${esc(l.number)}</p><div class="lesson__body"><h3><a href="lecture-1-1.html">${inline(l.title)}</a></h3><div class="prose">${md(l.lead.split('\n\n')[0])}</div></div>
    <ul class="lesson__parts" aria-label="Что в лекции">${inside(l).map((t) => `<li>${esc(t)}</li>`).join('')}</ul></li>`).join('')}
    <li class="lesson is-demo demo-fill" aria-hidden="true"><p class="lesson__num">1.2</p><div class="lesson__body"><h3>‹Название следующей лекции›</h3><div class="prose"><p>‹Описание появится вместе с лекцией›</p></div></div><ul class="lesson__parts"><li>‹состав блоков›</li></ul></li>
  </ol>
</div></section></main>`;
write('course.html', shell({ title: course.title + ' · прототип', nav: NAV('course.html'), body: courseHtml, scale: true }));


/* Галерея Creative Editorial Details */
const USAGE = { pause: 'лекция: под видео', hypothesis: 'лекция: «Что значит „гражданское“?»', source: 'лекция: первоисточник Гая', lab: 'лекция: печать лаборатории',
  thought: 'философия: мысленный эксперимент', challenge: 'ловушки во всех дисциплинах', attention: 'лекция: «Два юридических факта»', conclusion: 'лекция: «Вывод» разбора',
  notes: 'лекция: «Зафиксируйте в конспекте»', check: 'лекция: «Проверьте себя»' };
const VIG = { inkwell: ['Перо и чернильница', 'часть I «Вопрос»'], portico: ['Портик', 'часть II «История термина»'], scales: ['Весы', 'часть III «Практика»'], laurel: ['Лавровый венок', 'часть IV «Итоги»'] };
const detailsPage = `<main>
<section class="cover"><div class="wrap"><div class="cover__text" style="grid-column:1/-1">
  <p class="kicker"><span class="num">ILDS</span>Creative Editorial Details</p>
  <h1>Детали, которые <em>делают</em> школу узнаваемой</h1>
  <div class="standfirst"><p>Собственная графика школы: пиктограммы учебных ситуаций, наклонные стикеры, резиновые штампы, пометки на полях, маркер, гравюрные виньетки и эмблемы дисциплин. Всё нарисовано в SVG и наследует цвет темы. Слой подключается поверх основы и не меняет содержания: <a href="lecture-1-1.html">лекция с деталями</a> · <a href="lecture-1-1-plain.html">без деталей</a>.</p></div>
</div></div></section>
<div class="blocks">
<section class="block" aria-labelledby="gx-s"><div class="wrap">
  <header class="block__head"><p class="block__kicker"><span class="block__n">10</span>Учебные ситуации</p><h2 class="block__title" id="gx-s">Пиктограмма, стикер, штамп, пометка</h2></header>
  ${ILDX.SITUATIONS.map((st, i) => `<div class="gx-row">
    <div class="gx-name">${ILDX.glyph(st.id)}<div><b>${esc(st.label)}</b><small>${esc(USAGE[st.id])}</small></div></div>
    <div class="gx-stickers">${ILDX.sticker(st.id, { tone: 'ink', tilt: -3 })}${ILDX.sticker(st.id, { tone: i % 2 ? 'violet' : 'yellow', tilt: 2.5 })}</div>
    <div class="gx-stamp">${st.id === 'conclusion' ? ILDX.boxStamp('ВАЖНЫЙ ВЫВОД') : ILDX.stamp(st.id, { tilt: i % 2 ? 7 : -9, tone: st.id === 'challenge' || st.id === 'attention' ? 'red' : 'violet' })}</div>
    <div class="gx-hand">${ILDX.note(st.hand, { arrow: ['curve', 'loop', 'down', 'back'][i % 4], tone: i % 3 === 0 ? 'violet' : 'pencil', tilt: i % 2 ? 3 : -4 })}</div>
  </div>`).join('')}
</div></section>
<section class="block block--v-band" aria-labelledby="gx-g"><div class="wrap">
  <header class="block__head"><p class="block__kicker"><span class="block__n">✎</span>Пиктограммы</p><h2 class="block__title" id="gx-g">Авторский набор знаков</h2></header>
  <p class="block__lead">Линейный рисунок пером, штриховка гравюры, круглые окончания. Работают от 16 до 64 пикселей и наследуют цвет дисциплины.</p>
  <div class="gx-glyphs">${ILDX.SITUATIONS.map((st) => `<figure>${ILDX.glyph(st.id)}<div class="sizes">${[16, 24, 32].map((z) => `<span style="font-size:${z}px">${ILDX.glyph(st.id)}</span>`).join('')}</div><figcaption>${esc(st.label)}</figcaption></figure>`).join('')}</div>
</div></section>
<section class="block" aria-labelledby="gx-v"><div class="wrap">
  <header class="block__head"><p class="block__kicker"><span class="block__n">IV</span>Гравюры</p><h2 class="block__title" id="gx-v">Виньетки частей лекции</h2></header>
  <div class="gx-vignettes">${Object.keys(VIG).map((k) => `<figure><div class="frame">${ILDX.vignette(k)}</div><figcaption><b>${VIG[k][0]}</b> · ${VIG[k][1]}</figcaption></figure>`).join('')}</div>
</div></section>
<section class="block" aria-labelledby="gx-e"><div class="wrap">
  <header class="block__head"><p class="block__kicker"><span class="block__n">5</span>Дисциплины</p><h2 class="block__title" id="gx-e">Эмблемы-печати дисциплин</h2></header>
  <div class="gx-emblems">${Object.keys(ILDX.EMBLEMS).map((k) => `<figure>${ILDX.emblem(k)}<figcaption>${esc(ILDS.DISCIPLINES[k].title)}</figcaption></figure>`).join('')}</div>
</div></section>
<section class="block block--v-band" aria-labelledby="gx-h"><div class="wrap">
  <header class="block__head"><p class="block__kicker"><span class="block__n">↷</span>От руки</p><h2 class="block__title" id="gx-h">Стрелки, подчёркивания, маркер</h2></header>
  <div class="gx-hands">${Object.keys(ILDX.ARROWS).map((k) => ILDX.arrow(k)).join('')}
    <span style="position:relative;display:inline-block;font:600 44px var(--display)">История термина${ILDX.underline()}</span>
    <p style="font-size:19px;max-width:30em">Обычный текст абзаца, в котором <span class="mk">ключевая фраза выделена маркером</span> неровным мазком, как в рабочем конспекте.</p></div>
</div></section>
<section class="block" aria-labelledby="gx-c"><div class="wrap">
  <header class="block__head"><p class="block__kicker"><span class="block__n">Aa</span>Типографика</p><h2 class="block__title" id="gx-c">Декоративные композиции</h2></header>
  <div class="gx-compos">
    <div class="gx-compo"><span class="compo-para">§</span><p class="label">Право</p><p style="font:600 26px/1.15 var(--display)">Гражданский кодекс Российской Федерации</p><p class="small">Знак дисциплины как буквица.</p></div>
    <div class="gx-compo"><p class="compo-inscription">Ius · civile<small>надпись в духе античной эпиграфики</small></p></div>
    <div class="gx-compo compo-nb">${ILDX.glyph('conclusion')}<div><p class="label">Nota bene</p><p style="font:italic 500 24px/1.3 var(--display)">Название «гражданское право» — историческое.</p></div></div>
  </div>
</div></section>
<section class="block block--v-quiet" aria-labelledby="gx-r"><div class="wrap">
  <header class="block__head"><p class="block__kicker"><span class="block__n">!</span>Правила</p><h2 class="block__title" id="gx-r">Как пользоваться слоем</h2></header>
  <ul class="gx-rules">
    <li>Не больше одного акцента (стикер, штамп или пометка) на блок.</li>
    <li>Наклон штампов — до ±10°, стикеров — до ±4°: «живость», а не беспорядок.</li>
    <li>Рукописные пометки — два-три слова и только на полях, никогда не поверх текста.</li>
    <li>Цвета: чернила, фирменный фиолетовый, жёлтый маркер, красный карандаш редактора.</li>
    <li>Украшение никогда не единственный носитель смысла: всё декоративное скрыто от экранных дикторов.</li>
    <li>Виньетки — только у разворотов частей; эмблемы — у курса и дисциплины.</li>
    <li>Анимация — один раз при появлении (подчёркивание «пишется»), с учётом настройки «уменьшить движение».</li>
    <li>Новые элементы добавляются в <code>blocks/details.js</code> и в эту галерею; автор лекции выбирает только вариант блока.</li>
  </ul>
</div></section>
</div></main>`;
write('details.html', shell({ title: 'Creative Editorial Details · прототип', nav: NAV('details.html'), body: detailsPage }));

/* Перечень формулировок на утверждение */
const rows = [];
lecture.blocks.forEach((b) => (b.review || []).forEach((r) => {
  if (r.status === 'approved' || r.status === 'verbatim') return;
  const val = r.fields.map((f) => {
    const v = b[f];
    if (v === undefined) return '';
    if (typeof v === 'string') return v;
    if (f === 'edges') return v.map((e) => e.label).filter((x, i, a) => a.indexOf(x) === i).join(' | ');
    if (f === 'scale') return v.join(' | ');
    if (f === 'task') return 'Вопрос: ' + v.question + '\n\nРазбор: ' + v.answer;
    if (f === 'answer') return 'Столбцы: ' + v.columns.join(' | ') + '\n\nПодсказки: ' + (v.placeholders || []).join(' | ');
    if (f === 'specimens') return v.map((x) => x.label + ': ' + x.value + ' — ' + x.text).join(' | ');
    if (f === 'revisit') return v.map((x) => 'результат ' + x.outcome + ' → ' + x.block).join(', ');
    if (f === 'grid') return v.map((x) => x.label + ': ' + x.text).join('\n\n');
    if (f === 'evidence') return v.map((x) => x.body).join('\n\n');
    if (f === 'events') return v.map((x) => x.date + ' — ' + x.title + ': ' + x.text).join('\n\n');
    if (f === 'sides') return v.map((x) => x.label + ' (' + x.sub + '): ' + x.summary).join('\n\n');
    if (f === 'conclusion') return v.body;
    if (f === 'nodes') return v.filter((n) => !/^[a-z]+$/.test(n.label) || true).map((n) => n.label + ': ' + (n.text || '')).join('\n\n');
    return JSON.stringify(v);
  }).filter(Boolean).join('\n\n');
  rows.push({ block: b.id, title: b.title || b.type, status: r.status, fields: r.fields, source: r.source, note: r.note, val });
}));
const pageTexts = [
  ['Главная', 'подзаголовок «Лекция курса …», кнопка «Открыть лекцию», подпись количества курсов'],
  ['Направление', 'подзаголовок «Курсы по дисциплинам: право, экономика, социология, политология.»'],
  ['Курс', 'заголовок программы «Лекции курса», список «Что в лекции» (собирается из типов блоков автоматически)'],
  ['Лекция', 'подписи интерфейса: «Разделы лекции», «В разборе», «Ваша гипотеза», «Проверить по источнику», «Ответ в тетради — показать разбор»'],
  ['Стикеры и штампы', 'названия учебных ситуаций (из вашего задания); надпись стикера под видео «Остановите видео · на заставке „Лаборатория“»; печать «№ 1»; штамп «Важный вывод»'],
  ['Пометки на полях', ILDX.SITUATIONS.map((x) => '«' + x.hand + '»').join(', ') + ' — в лекции используются «читаем медленно» и «обратите внимание»']
];
const approvals = `<main><section class="cover"><div class="wrap"><div class="cover__text" style="grid-column:1/-1">
  <p class="kicker"><span class="num">${rows.filter((r) => r.status === 'proposed').length}</span>Контроль изменений</p>
  <h1>Формулировки <em>на утверждение</em></h1>
  <div class="standfirst"><p>Перечень собирается автоматически из пометок <code>review</code> в данных лекции. Утверждённое содержание видеолекции и авторского разбора не изменено: оно помечено как «дословно» и сверяется с рабочими данными при каждой сборке. На странице лекции те же пометки показывает кнопка «Режим согласования».</p></div>
</div></div></section>
<div class="blocks">${['proposed', 'adapted'].map((st) => `<section class="block" aria-labelledby="ap-${st}"><div class="wrap">
  <header class="block__head"><p class="block__kicker"><span class="block__n">${rows.filter((r) => r.status === st).length}</span>${esc(ILDS.REVIEW_LABEL[st])}</p><h2 class="block__title" id="ap-${st}">${st === 'proposed' ? 'Новые формулировки' : 'Адаптированный текст авторских материалов'}</h2></header>
  <ol class="theses" style="margin-left:0">${rows.filter((r) => r.status === st).map((r) => `<li><span><b><a href="lecture-1-1.html#${r.block}">${inline(r.title)}</a></b> · <code>${r.fields.join(', ')}</code>${r.source ? ` · <i>${esc(r.source)}</i>` : ''}${r.note ? ` · ${esc(r.note)}` : ''}<div class="prose" style="font:400 16px/1.6 var(--text);margin-top:8px;color:var(--ink-2)">${md(r.val)}</div></span></li>`).join('')}</ol>
</div></section>`).join('')}
<section class="block" aria-labelledby="ap-ui"><div class="wrap">
  <header class="block__head"><p class="block__kicker"><span class="block__n">${pageTexts.length}</span>интерфейс</p><h2 class="block__title" id="ap-ui">Подписи интерфейса страниц</h2></header>
  <dl class="glossary">${pageTexts.map(([k, v]) => `<div class="entry"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
</div></section></div></main>`;
write('approvals.html', shell({ title: 'На утверждение · прототип', nav: NAV('approvals.html'), body: approvals }));

/* 4. Схемы */
fs.mkdirSync(path.join(here, 'schema'), { recursive: true });
const js = ILDS.jsonSchema();
fs.writeFileSync(path.join(here, 'schema/lecture.schema.json'), JSON.stringify(js.lecture, null, 2) + '\n');
fs.writeFileSync(path.join(here, 'schema/media.schema.json'), JSON.stringify(js.media, null, 2) + '\n');
out.push('schema/lecture.schema.json', 'schema/media.schema.json');

console.log('Сверка с рабочими данными:\n  ' + fidelity.join('\n  '));
if (warnings.length) console.log('Не выводятся (права не подтверждены):\n  ' + warnings.join('\n  '));
console.log('Собрано:\n  ' + out.join('\n  '));
