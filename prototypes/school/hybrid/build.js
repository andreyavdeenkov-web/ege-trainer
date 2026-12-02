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

const here = __dirname;
const repo = path.join(here, '..', '..', '..');
const read = (f) => JSON.parse(fs.readFileSync(path.join(here, f), 'utf8'));

const lecture = read('content/lecture-1-1.json');
const media = read('content/media.json');
const course = read('content/course.json');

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
  '<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;1,7..72,400&family=Onest:wght@500;600;700&display=swap" rel="stylesheet">';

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
</head>
<body data-lecture="${esc(lecture.id)}">
<div class="proto-bar"><div class="wrap"><span>Гибридный прототип A + B · Intellectual Lab Design System</span>${o.nav}</div></div>
<header class="masthead"><div class="wrap">
  <nav class="masthead__nav" aria-label="Направления"><a href="#">ЕГЭ</a><a href="#">Олимпиады</a><a href="#" aria-current="true">Школа</a></nav>
  <a class="masthead__logo" href="#">Школа философии и&nbsp;социальных наук<small>Андрей Авдеенков</small></a>
  <div class="masthead__tools"><button class="theme-btn" type="button" data-theme-toggle aria-label="Тёмная тема">Тема ◐</button></div>
</div></header>
${o.body}
<script src="blocks/behaviors.js" defer></script>
</body>
</html>
`;
}

const NAV = (cur) => [['lecture-1-1.html', 'Лекция 1.1'], ['lecture-1-1-platforms.html', 'Демо: три платформы'], ['components.html', 'Компоненты'], ['../lecture-1-1/index.html', 'Концепции A · B · C']]
  .map(([h, t]) => `<a href="${h}"${h === cur ? ' aria-current="page"' : ''}>${t}</a>`).join('');

function lecturePage(lec, file, banner) {
  const ctx = ILDS.context(lec, media, { course, mediaBase: 'media/' });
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
${ILDS.renderBlocks(lec, media, { course, mediaBase: 'media/' })}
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
  return shell({ title: `${ILDS.plain(lec.title)} · гибрид A + B`, nav: NAV(file), body });
}

const out = [];
function write(file, html) { fs.writeFileSync(path.join(here, file), html); out.push(file); }

write('lecture-1-1.html', lecturePage(lecture, 'lecture-1-1.html'));

const demo = JSON.parse(JSON.stringify(lecture));
Object.assign(demo.blocks.find((b) => b.type === 'video'), { vk: 'https://vkvideo.ru/video-1_2', rutube: 'https://rutube.ru/video/0123456789abcdef0123456789abcdef/' });
write('lecture-1-1-platforms.html', lecturePage(demo, 'lecture-1-1-platforms.html',
  '<div class="wrap"><p class="small" style="padding:14px 0;border-bottom:1px dashed var(--rule)"><b>Демонстрация.</b> Ссылки VK Видео и RuTube — тестовые: показан переключатель платформ, ролики по ним не откроются.</p></div>'));

/* Каталог компонентов */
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
const te = ILDS.validate({ schemaVersion: 2, id: 'PHI-1-1', course: 'PHI', number: '1.1', status: 'draft', title: 'схема', blocks: [EXAMPLE_TE] }, {});
if (te.errors.length) { console.error(te.errors); process.exit(1); }

const used = {};
lecture.blocks.forEach((b) => { (used[b.type] = used[b.type] || []).push(b.id); });
const fields = (schema) => Object.keys(schema.properties).filter((k) => k !== 'id' && k !== 'type')
  .map((k) => `<code>${k}</code>${(schema.required || []).includes(k) ? '*' : ''}`).join(', ');
const catalog = `<main>
<section class="cover"><div class="wrap"><div class="cover__text" style="grid-column:1/-1">
  <p class="kicker"><span class="num">ILDS</span>Intellectual Lab Design System</p>
  <h1>Компоненты <em>образовательной</em> страницы</h1>
  <div class="standfirst"><p>Каждый тип блока описан один раз: педагогическая функция, визуальный формат, доступная альтернатива, поведение на телефоне, что сохраняется у ученика и какие поля редактирует автор. Схемы полей выгружены в <a href="schema/lecture.schema.json">schema/lecture.schema.json</a> — их сможет использовать любая CMS.</p></div>
</div></div></section>
<div class="blocks">
${Object.keys(ILDS.TYPES).map((t, i) => {
  const T = ILDS.TYPES[t];
  const where = used[t] ? used[t].map((id) => `<a href="lecture-1-1.html#${id}">${id}</a>`).join(', ') : 'в лекции 1.1 не используется';
  return `<section class="block" id="type-${t}" aria-labelledby="type-${t}-t"><div class="wrap">
  <header class="block__head"><p class="block__kicker"><span class="block__n">${String(i + 1).padStart(2, '0')}</span><code>${t}</code></p><h2 class="block__title" id="type-${t}-t">${esc(T.title)}</h2></header>
  <dl class="glossary">
    <div class="entry"><dt>Функция</dt><dd>${esc(T.meta.function)}</dd></div>
    <div class="entry"><dt>Визуальный формат</dt><dd>${esc(T.meta.format)}</dd></div>
    <div class="entry"><dt>Доступная альтернатива</dt><dd>${esc(T.meta.fallback)}</dd></div>
    <div class="entry"><dt>Телефон</dt><dd>${esc(T.meta.mobile)}</dd></div>
    <div class="entry"><dt>Сохраняется у ученика</dt><dd>${esc(T.meta.saves)}</dd></div>
    <div class="entry"><dt>Поля для CMS</dt><dd>${fields(T.schema)}<small>* — обязательное поле</small></dd></div>
    <div class="entry"><dt>В лекции 1.1</dt><dd>${where}</dd></div>
  </dl>
</div></section>`;
}).join('\n')}
<section class="block" aria-labelledby="te-demo"><div class="wrap">
  <header class="block__head"><p class="block__kicker"><span class="block__n">∗</span>Схема</p><h2 class="block__title" id="te-demo">Мысленный эксперимент: как выглядит компонент</h2></header>
  <p class="block__lead">Пример построен на подстановочных полях ‹…›: учебного содержания для философии пока нет, поэтому компонент показан без него.</p>
</div></section>
${ILDS.renderBlocks({ id: 'PHI-1-1', title: 'схема', blocks: [EXAMPLE_TE] }, {}, { course: { labTitle: 'Лаборатория' } })}
</div>
</main>`;
write('components.html', shell({ title: 'Компоненты · Intellectual Lab Design System', nav: NAV('components.html'), body: catalog }));

/* 4. Схемы */
fs.mkdirSync(path.join(here, 'schema'), { recursive: true });
const js = ILDS.jsonSchema();
fs.writeFileSync(path.join(here, 'schema/lecture.schema.json'), JSON.stringify(js.lecture, null, 2) + '\n');
fs.writeFileSync(path.join(here, 'schema/media.schema.json'), JSON.stringify(js.media, null, 2) + '\n');
out.push('schema/lecture.schema.json', 'schema/media.schema.json');

console.log('Сверка с рабочими данными:\n  ' + fidelity.join('\n  '));
if (warnings.length) console.log('Не выводятся (права не подтверждены):\n  ' + warnings.join('\n  '));
console.log('Собрано:\n  ' + out.join('\n  '));
