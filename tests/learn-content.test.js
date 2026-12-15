'use strict';

/**
 * Учебник: модель контента lrn-doc/1, разметка, лаборатория «Цена выбора»,
 * хранилище прогресса и соответствие сгенерированных страниц контенту.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const YAML = require('yaml');

const builder = require('../scripts/build-learn.js');
const md = require('../scripts/learn/markdown.js');
const LRN = require('../js/learn/core.js');
const choice = require('../js/learn/labs/choice.js');
require('../js/learn/store.js');

const root = path.join(__dirname, '..');
const SECTION = path.join(root, 'content/economics/introduction/book/02-choice.md');

const ctx = (extra) => Object.assign({
  concept: (id) => (id === 'need' ? { title: 'Потребность' } : null),
  ref: (r) => (r === 'lab/choice' ? { href: '../labs/choice/index.html' } : r === 'diary' ? { planned: true } : null),
  errors: []
}, extra);

test('контент учебника проходит проверку, все страницы собираются', () => {
  const { errors, files } = builder.build();
  assert.deepEqual(errors, []);
  assert.ok(Object.keys(files).includes('economics/introduction/book/why-choose/index.html'));
});

test('ученик видит только опубликованные параграфы: черновики и демонстрационные тексты скрыты, но сохранены', () => {
  const { courses } = builder.load();
  const topic = courses[0].topics[0];
  // Все параграфы главы остаются в контенте: идентификаторы, файлы, настройки.
  assert.deepEqual(topic.allSections.map((s) => s.id), ['why-choose', 'economy', 'choice', 'ppf', 'science', 'levels', 'factors', 'practicum']);
  topic.allSections.filter((s) => s.file).forEach((s) => assert.ok(s.doc && fs.existsSync(s.file), s.id));
  assert.equal(topic.allSections.find((s) => s.id === 'choice').demo, true);
  assert.equal(topic.allSections.find((s) => s.id === 'ppf').draft, true);
  // На сайте — только опубликованные.
  assert.deepEqual(topic.sections.map((s) => s.id), ['why-choose', 'economy']);
  const { files } = builder.build();
  const pages = Object.keys(files);
  ['choice', 'ppf', 'science', 'levels', 'factors'].forEach((id) => assert.ok(!pages.includes(`economics/introduction/book/${id}/index.html`), id));
  const hidden = ['Блага, ограниченность ресурсов', 'Кривая производственных возможностей', 'Уровни и субъекты экономики', 'Факторы производства и факторные доходы'];
  ['economics/introduction/index.html', 'economics/introduction/book/why-choose/index.html', 'economics/introduction/book/economy/index.html', 'economics/introduction/video/index.html']
    .forEach((f) => {
      const visible = files[f].replace(/<script[\s\S]*?<\/script>/g, '');
      hidden.forEach((t) => assert.ok(!visible.includes(t), `${f}: ${t}`));
    });
  const hub = files['economics/introduction/index.html'];
  assert.ok(!/опубликовано \d/.test(hub) && !/готовятся \d/.test(hub));
  assert.match(hub, /Развернуть список параграфов/);
  assert.ok(!hub.includes('к параграфу 2'), 'подписи не ссылаются на скрытые параграфы');
  assert.match(hub, /Свернуть список параграфов/);
  const bookStep = hub.slice(hub.indexOf('data-group="book"'), hub.indexOf('</li>', hub.indexOf('data-group="book"')));
  assert.ok(!bookStep.includes('обязательно'), 'у учебника нет плашки «обязательно»');
  // Данные для прогресса — только доступные параграфы.
  const data = JSON.parse(hub.match(/<script type="application\/json" id="lrn-data">(.*?)<\/script>/s)[1]);
  assert.deepEqual(data.sections.map((s) => s.id), ['why-choose', 'economy']);
});

test('экзаменационный практикум: общий заголовок из school.yaml не затирает настройки практикума темы', () => {
  const { files, site } = builder.build();
  const hub = files['economics/introduction/index.html'];
  assert.ok(!/Отдельный блок|Практикум: задания ЕГЭ|Практикум:\s*<span/.test(hub));
  assert.match(hub, /id="exam-title">Экзаменационный <span class="lrn-accent">практикум<\/span>/);
  const topic = site.courses[0].topics[0];
  // Общий шаблон — только заголовок и вступление блока; карточка практикума — из topic.yaml.
  assert.deepEqual(Object.keys(site.school.examPracticum).sort(), ['accent', 'text', 'title']);
  assert.deepEqual(topic.exam.practicums[0], { id: 'ECO-INT-P01', title: 'Практикум № 1',
    text: '15 заданий в формате ЕГЭ с автоматической проверкой и подробным разбором ответов', button: 'Решать задания' });
  // Тема может заменить заголовок и вступление; лишние поля ловятся.
  assert.deepEqual(builder.examErrors({ ...topic, exam: { ...topic.exam, title: 'Свой', text: 'Своё' } }), []);
  assert.match(builder.examErrors({ ...topic, exam: { ...topic.exam, button: 'x' } }).join(), /неизвестное поле button/);
  // Тема без практикумов — без блока: старой общей ссылки на тренажёр нет.
  assert.equal(builder.examBlock(site, { ...topic, exam: undefined }, builder.P.topic(topic)), '');
  const own = builder.examBlock(site, { ...topic, exam: { ...topic.exam, text: 'Своё вступление.' } }, builder.P.topic(topic));
  assert.match(own, /<p>Своё вступление\.<\/p>/);
  assert.match(own, /\?practicum=ECO-INT-P01">Решать задания<\/a>/);
});

test('сгенерированные страницы соответствуют контенту (node scripts/build-learn.js)', () => {
  const { files } = builder.build();
  for (const [file, html] of Object.entries(files)) {
    const full = path.join(root, file);
    assert.ok(fs.existsSync(full), `нет файла ${file}`);
    assert.equal(fs.readFileSync(full, 'utf8'), html, `устарела страница ${file}`);
  }
});

test('Markdown ↔ дерево блоков: сериализация без потерь', () => {
  const doc = md.parse(fs.readFileSync(SECTION, 'utf8'), '02-choice.md');
  assert.equal(doc.schema, LRN.SCHEMA);
  assert.ok(doc.blocks.length > 20);
  const again = md.parse(md.serialize(doc), 'roundtrip');
  assert.deepEqual(again, doc);
  // Повторная сериализация стабильна.
  assert.equal(md.serialize(again), md.serialize(doc));
});

test('строковые абзацы, похожие на разметку, переживают сериализацию', () => {
  const doc = { schema: LRN.SCHEMA, meta: { title: 'Т' }, blocks: [
    { type: 'paragraph', text: '## это не заголовок' },
    { type: 'paragraph', text: '- и не список' },
    { type: 'paragraph', text: '::: и не блок' }
  ] };
  assert.deepEqual(md.parse(md.serialize(doc), 't'), doc);
});

test('строчная разметка: выделения, термины, ссылки, без HTML', () => {
  const c = ctx();
  const html = LRN.inline('**жирный** *курсив* ==важно== [[нужды|need]] [лаб](ref:lab/choice) <b>x</b>', c);
  assert.match(html, /<strong>жирный<\/strong>/);
  assert.match(html, /<em>курсив<\/em>/);
  assert.match(html, /<mark class="lrn-hl">важно<\/mark>/);
  assert.match(html, /class="lrn-term"[^>]*data-concept="need"/);
  assert.match(html, /href="\.\.\/labs\/choice\/index\.html"/);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.deepEqual(c.errors, []);
});

test('строчная разметка сообщает об ошибках автора', () => {
  const c = ctx();
  LRN.inline('[[x|nope]] [a](ref:lab/none) [b](javascript:alert(1)) **не закрыто', c);
  assert.equal(c.errors.length, 4, c.errors.join('\n'));
  const p = ctx();
  const html = LRN.inline('[дневник](ref:diary)', p);
  assert.match(html, /lrn-ref--planned/);
  assert.doesNotMatch(html, /href=/);
});

test('проверка блоков: неизвестные поля и типы — ошибки', () => {
  const errs = (b) => LRN.blocks.validate([b], ctx(), [], 'w');
  assert.deepEqual(errs({ type: 'paragraph', text: 'ok' }), []);
  assert.ok(errs({ type: 'paragraph', text: 'ok', extra: 1 }).length);
  assert.ok(errs({ type: 'nope' }).length);
  assert.ok(errs({ type: 'callout', kind: 'unknown', text: 'x' }).length);
});

test('видео: адреса встраивания YouTube (без cookie) и Rutube с таймкодом', () => {
  assert.equal(LRN.parseTime('02:05'), 125);
  assert.match(LRN.videoEmbedUrl('youtube', 'abc', 125), /^https:\/\/www\.youtube-nocookie\.com\/embed\/abc\?start=125/);
  assert.match(LRN.videoEmbedUrl('rutube', 'xyz', 60), /^https:\/\/rutube\.ru\/play\/embed\/xyz\?t=60/);
});

const lab = YAML.parse(fs.readFileSync(path.join(root, 'content/economics/introduction/labs/choice.yaml'), 'utf8'));
const scenario = (id) => lab.scenarios.find((s) => s.id === id);

test('лаборатория: параметры из контента проходят проверку движка', () => {
  assert.deepEqual(choice.validate(lab), []);
});

test('лаборатория: ограниченность ресурсов', () => {
  const s = scenario('bonus');
  assert.equal(choice.model.feasible(s, ['headphones']), true);
  assert.deepEqual(choice.model.shortfall(s, ['headphones', 'course']).map((x) => [x.id, x.missing]), [['money', 20000]]);
});

test('лаборатория: альтернативная стоимость — лучшая из отвергнутых, а не сумма', () => {
  const f = scenario('farmer');
  const cost = choice.model.opportunityCost(f, ['wheat']);
  assert.equal(cost.by, 'condition');
  assert.equal(cost.option.id, 'sunflower');
  assert.equal(choice.model.sumOfForgone(f, ['wheat']), 700000);
  const s = scenario('saturday');
  assert.equal(choice.model.opportunityCost(s, ['courses']), null);
  assert.equal(choice.model.opportunityCost(s, ['courses'], 'freelance').by, 'chooser');
});

function memoryAdapter() {
  const m = new Map();
  return {
    get: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null),
    set: (k, v) => { m.set(k, JSON.stringify(v)); return true; },
    remove: (k) => { m.delete(k); },
    keys: () => [...m.keys()]
  };
}

test('прогресс: экспорт, сброс и импорт', () => {
  LRN.store.use(memoryAdapter());
  LRN.progress.update('econ-intro', (p) => { p.sections.choice = { readAt: 'x' }; });
  LRN.store.save('settings', { font: 'serif' });
  LRN.events.emit({ verb: 'opened', object: 'econ-intro/book/choice' });
  const file = LRN.transfer.exportData();
  assert.equal(file.format, 'learn-progress');
  assert.ok(!('outbox' in file.data), 'очередь событий не экспортируется');
  LRN.transfer.reset();
  assert.deepEqual(LRN.progress.get('econ-intro').sections, {});
  assert.deepEqual(LRN.store.load('settings'), { font: 'serif' }, 'настройки сброс не затрагивает');
  assert.deepEqual(LRN.transfer.importData(JSON.parse(JSON.stringify(file))), { ok: true, count: 2 });
  assert.equal(LRN.progress.get('econ-intro').sections.choice.readAt, 'x');
  assert.equal(LRN.transfer.importData({ format: 'other' }).ok, false);
  assert.equal(LRN.transfer.importData({ format: 'learn-progress', version: 1, data: { 'topic:econ-intro': { bad: 1 } } }).ok, false);
});

test('прогресс раздела считается по списку элементов', () => {
  const p = { sections: { choice: { readAt: 'x' } }, blocks: { 'choice/ex-goods': { done: true } }, labs: {} };
  const st = LRN.progress.sectionState(p, { id: 'choice', track: [
    { kind: 'read', id: 'read' }, { kind: 'exercise', id: 'ex-goods' }, { kind: 'lab', id: 'choice-lab', lab: 'choice' }
  ] });
  assert.equal(st.done, 2);
  assert.equal(st.pct, 67);
});

test('маршрут темы: единый список, учебник — опубликованные параграфы главы', () => {
  const { courses } = builder.load();
  const topic = courses[0].topics[0];
  const steps = builder.pathSteps(topic, builder.P.topic(topic));
  assert.deepEqual(steps.map((s) => s.kind), ['video', 'book', 'labs', 'practicum', 'sources', 'diary']);
  const book = steps.find((s) => s.kind === 'book');
  const paragraphs = topic.sections.filter((x) => x.file);
  assert.deepEqual(book.children.map((c) => c.auto.section), paragraphs.map((x) => x.id), 'в учебнике опубликованные параграфы, практикума нет');
  assert.ok(book.children.every((c) => c.available));
  const leaves = builder.pathLeaves(steps);
  leaves.forEach((s) => { if (!s.available) assert.equal(s.required, false, s.id); });
  steps.forEach((s) => { if (!s.available) assert.equal(s.required, false, s.id); });
  assert.equal(leaves.find((s) => s.id === 'section-ppf'), undefined);
  const first = leaves.find((s) => s.id === 'section-why-choose');
  assert.ok(first.required && first.minutes > 0 && first.href);
  assert.equal(leaves.find((s) => s.id === 'section-choice'), undefined);
  assert.equal(leaves.find((s) => s.id === 'lab-choice').required, false);
  const broken = { ...topic, path: { steps: [{ kind: 'section', ref: 'nope' }, { kind: 'quiz' }, { kind: 'lab', ref: 'choice', time: 'долго' }, { kind: 'book', items: { practicum: {} } }] } };
  assert.equal(builder.pathErrors(broken).length, 4);
});

test('прогресс темы: отметки маршрута сохраняются и не ломают старые записи', () => {
  LRN.store.save('topic:t-path', { schemaVersion: 1, topicId: 't-path', sections: {}, blocks: {}, labs: {} });
  assert.deepEqual(LRN.progress.get('t-path').steps, {});
  LRN.progress.update('t-path', (p) => { p.steps['section-a'] = true; });
  assert.equal(LRN.progress.get('t-path').steps['section-a'], true);
  LRN.store.remove('topic:t-path');
});

test('видеолекция: ссылки YouTube и VK Видео распознаются, плохие ссылки ловятся', () => {
  assert.equal(LRN.videoSource('youtube', 'https://www.youtube.com/watch?v=abcDEF12345&t=3').id, 'abcDEF12345');
  assert.equal(LRN.videoSource('youtube', 'https://youtu.be/abcDEF12345').id, 'abcDEF12345');
  const vk = LRN.videoSource('vk', 'https://vk.com/video_ext.php?oid=-123&id=456&hash=ab12&hd=2');
  assert.deepEqual([vk.id, vk.hash], ['-123_456', 'ab12']);
  assert.equal(LRN.videoSource('vk', 'https://vkvideo.ru/video-123_456').id, '-123_456');
  assert.equal(LRN.videoSource('vk', 'какая-то ссылка'), null);
  assert.match(LRN.videoEmbedUrl('vk', '-123_456', 90, 'ab12'), /oid=-123&id=456&hash=ab12.*t=1m30s/);
  const { courses } = builder.load();
  const topic = courses[0].topics[0];
  assert.ok(Array.isArray(topic.video.sources));
});

test('рабочий конспект: карточка с миниатюрой на странице темы и видеолекции, PDF не подгружается', () => {
  const { files } = builder.build();
  for (const file of ['economics/introduction/index.html', 'economics/introduction/video/index.html']) {
    const html = files[file];
    const card = html.match(/<div class="lrn-workbook has-cover">[\s\S]*?<\/div>\s*<\/div>/);
    assert.ok(card, `${file}: нет карточки конспекта с миниатюрой`);
    assert.match(card[0], /<img src="[^"]*econ-intro-workbook-cover\.webp" alt="" width="\d+" height="\d+" loading="lazy"/);
    assert.match(card[0], /PDF · 12 страниц/);
    assert.match(card[0], /class="lrn-workbook__cover" href="[^"]*econ-intro-workbook\.pdf" target="_blank" rel="noopener"/);
    assert.match(card[0], />Открыть<\/a>/);
    assert.match(card[0], /href="[^"]*econ-intro-workbook\.pdf" download>Скачать<\/a>/);
    // Сам PDF не предзагружается: ни preload/prefetch, ни встраивания.
    assert.doesNotMatch(html, /<link[^>]+\.pdf|<(iframe|embed|object)[^>]+\.pdf/);
  }
});

test('подготовка к ЕГЭ: карточка «Практикум № 1» ведёт в тренажёр, задания на странице темы не дублируются', () => {
  const { files, site } = builder.build();
  const html = files['economics/introduction/index.html'];
  const band = html.match(/<section class="lrn-band lrn-band--exam"[\s\S]*?<\/section>/)[0];
  assert.match(band, /<h3 class="lrn-exam-card__title" id="exam-ECO-INT-P01">Практикум № 1<\/h3>/);
  assert.match(band, /<p class="lrn-exam-card__text">15 заданий в формате ЕГЭ с автоматической проверкой и подробным разбором ответов<\/p>/);
  assert.match(band, /<a class="lrn-btn lrn-btn--primary" href="\.\.\/\.\.\/index\.html\?practicum=ECO-INT-P01">Решать задания<\/a>/);
  assert.match(band, /Тренажёр ЕГЭ · до 27 баллов/);
  assert.match(band, /<h2 class="lrn-band__title" id="exam-title">Экзаменационный <span class="lrn-accent">практикум<\/span><\/h2>/);
  assert.match(band, /<p>Закрепите изученный материал, решая задания в формате ЕГЭ\.<\/p>/);
  assert.doesNotMatch(band, /Отдельный блок|появятся там после утверждения|отдельно от фундаментального курса/);
  // Задания живут только в тренажёре: ни условий, ни вариантов на странице темы.
  for (const phrase of ['за исключением двух', 'Установите соответствие', 'Выберите верные суждения', 'факторный доход – рента']) {
    assert.ok(!html.includes(phrase), phrase);
  }
  // Ссылка на несуществующий или неопубликованный практикум останавливает сборку.
  const topic = site.courses[0].topics[0];
  const bad = (x) => builder.examErrors({ ...topic, exam: { practicums: [{ ...topic.exam.practicums[0], ...x }] } });
  assert.deepEqual(builder.examErrors(topic), []);
  assert.match(bad({ id: 'ECO-INT-P09' }).join(), /нет практикума ECO-INT-P09/);
  assert.match(bad({ button: '' }).join(), /нет поля button/);
  assert.match(bad({ href: 'x' }).join(), /неизвестное поле href/);
});
