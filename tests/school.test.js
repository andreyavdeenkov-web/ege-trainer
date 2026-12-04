'use strict';

/**
 * Школа философии и социальных наук: реестр, данные, сборка страниц,
 * скрытие пустых компонентов, ссылки и изоляция от тренажёра.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadSchool, listDataFiles, buildPages, diff } = require('../scripts/build-school.js');

const root = path.join(__dirname, '..');
/** Массивы из контекста vm — к обычным, для deepEqual. */
const own = (value) => JSON.parse(JSON.stringify(value));
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

/** Временный набор данных для проверки реестра и отрисовки. */
function withData(files, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sch-'));
  try {
    const paths = Object.entries(files).map(([name, code]) => {
      const file = path.join(dir, name);
      fs.writeFileSync(file, code);
      return file;
    });
    return fn(() => loadSchool(paths));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const SCHOOL = `
SCH.defineSchool({ title: 'Школа' });
SCH.defineDirection({ id: 'social', title: 'Социальные науки' });
SCH.defineDirection({ id: 'philosophy', title: 'Философия' });
SCH.defineCourse({ id: 'TST', slug: 'test-course', direction: 'social', title: 'Тестовый курс', labTitle: 'Лаборатория' });
`;

const MINIMAL_LECTURE = `SCH.addLecture({ id: 'TST-1-1', course: 'TST', number: '1.1', status: 'published', title: 'Только название' });`;

/* ---------- Реальные данные ---------- */

test('данные школы загружаются и проходят проверку', () => {
  const SCH = loadSchool();
  const all = SCH.all();
  assert.equal(all.school.title, 'Школа философии и социальных наук');
  assert.deepEqual(own(SCH.publishedDirections().map((d) => d.id)), ['social']);
  assert.deepEqual(own(SCH.publishedCourses('social').map((c) => c.id)), ['CVL']);
  assert.deepEqual(own(SCH.publishedLectures('CVL').map((l) => l.id)), ['CVL-1-1']);
});

test('лекция 1.1: курс, номер, видео, задание лаборатории', () => {
  const SCH = loadSchool();
  const lecture = SCH.lecture('CVL-1-1');
  assert.equal(lecture.title, 'Почему гражданское право называется гражданским?');
  assert.equal(lecture.number, '1.1');
  assert.equal(SCH.course(lecture.course).title, 'Гражданское право');
  assert.equal(SCH.course(lecture.course).direction, 'social');
  assert.equal(lecture.video.youtube, 'L2auzTZSPM8');
  assert.deepEqual(own(lecture.labs.map((l) => l.id)), ['CVL-1-1-LAB-1']);
});

test('адреса четырёх уровней: школа → направление → курс → лекция', () => {
  const pages = own(buildPages().map((p) => p.path));
  assert.deepEqual(pages, ['school/', 'school/social/', 'school/social/civil-law/', 'school/social/civil-law/1-1/']);
});

test('направления без опубликованных курсов не создаются (пустых разделов нет)', () => {
  const pages = buildPages().map((p) => p.path);
  assert.ok(!pages.some((p) => p.startsWith('school/philosophy')));
  assert.ok(!fs.existsSync(path.join(root, 'school/philosophy')));
});

test('страницы school/ совпадают с данными (node scripts/build-school.js)', () => {
  const { changed, stale } = diff();
  assert.deepEqual(changed, [], 'пересоберите страницы: node scripts/build-school.js');
  assert.deepEqual(stale, []);
});

test('ID курсов, лекций и заданий уникальны и соответствуют шаблонам', () => {
  const SCH = loadSchool();
  const { courses, lectures } = SCH.all();
  const ids = [...courses.map((c) => c.id), ...lectures.map((l) => l.id), ...lectures.flatMap((l) => (l.labs || []).map((t) => t.id))];
  assert.equal(new Set(ids).size, ids.length);
  courses.forEach((c) => assert.match(c.id, SCH.COURSE_ID_PATTERN));
  lectures.forEach((l) => {
    assert.match(l.id, SCH.LECTURE_ID_PATTERN);
    (l.labs || []).forEach((t) => assert.match(t.id, SCH.LAB_ID_PATTERN));
  });
});

/* ---------- Реестр ---------- */

test('реестр отклоняет неверные ID и ссылки', () => {
  const cases = [
    [`SCH.defineCourse({ id: 'civil', slug: 'x', direction: 'social', title: 'x', labTitle: 'x' });`, /код из 3–4 заглавных/],
    [`SCH.addLecture({ id: 'TST-1-2', course: 'TST', number: '1.1', status: 'published', title: 'x' });`, /не соответствует номеру/],
    [`SCH.addLecture({ id: 'TST-1-1', course: 'TST', number: '1.1', status: 'soon', title: 'x' });`, /status/],
    [`SCH.addLecture({ id: 'TST-1-1', course: 'TST', number: '1.1', status: 'published', title: 'x', video: { youtube: 'https://youtu.be/x' } });`, /video\.youtube/],
    [`SCH.addLecture({ id: 'TST-1-1', course: 'TST', number: '1.1', status: 'published', title: 'x', video: { rutube: 'https://rutube.ru/video/abc/' } });`, /video\.rutube/],
    [`SCH.addLecture({ id: 'TST-1-1', course: 'TST', number: '1.1', status: 'published', title: 'x', video: { vk: 'https://example.com/video-1_2' } });`, /video\.vk/],
    [`SCH.addLecture({ id: 'TST-1-1', course: 'TST', number: '1.1', status: 'published', title: 'x', video: { poster: 'p.webp' } });`, /укажите youtube, vk или rutube/],
    [`SCH.addLecture({ id: 'TST-1-1', course: 'TST', number: '1.1', status: 'published', title: 'x', video: { youtube: 'L2auzTZSPM8', default: 'vk' } });`, /video\.default/],
    [`SCH.addLecture({ id: 'TST-1-1', course: 'TST', number: '1.1', status: 'published', title: 'x', labs: [{ id: 'LAB-1', number: 1, title: 'x', situation: ['x'], task: ['x'], analysis: ['x'] }] });`, /id вида TST-1-1-LAB-1/],
    [`SCH.addLecture({ id: 'TST-1-1', course: 'TST', number: '1.1', status: 'published', title: 'x', labs: [{ id: 'TST-1-1-LAB-1', number: 1, title: 'x', situation: ['x'], task: ['x'] }] });`, /analysis/],
    [`SCH.addLecture({ id: 'TST-1-1', course: 'TST', number: '1.1', status: 'published', title: 'x', materials: [{ kind: 'video', title: 'x', file: 'a.pdf' }] });`, /kind/],
    [`SCH.addLecture({ id: 'NOP-1-1', course: 'NOP', number: '1.1', status: 'published', title: 'x' });`, /нет курса NOP/],
    [`${MINIMAL_LECTURE}\n${MINIMAL_LECTURE}`, /повторный id/]
  ];
  for (const [code, message] of cases) {
    withData({ 'a.js': SCHOOL, 'b.js': code }, (load) => assert.throws(load, message, code));
  }
});

test('порядок лекций — по номеру (1.2 < 1.10 < 2), черновики не публикуются', () => {
  const lectures = ['1.10', '2', '1.2', '1.1'].map((n) =>
    `SCH.addLecture({ id: 'TST-${n.replace('.', '-')}', course: 'TST', number: '${n}', status: 'published', title: 'Л ${n}' });`).join('\n') +
    `\nSCH.addLecture({ id: 'TST-3', course: 'TST', number: '3', status: 'draft', title: 'Черновик' });`;
  withData({ 'a.js': SCHOOL, 'b.js': lectures }, (load) => {
    const SCH = load();
    assert.deepEqual(own(SCH.publishedLectures('TST').map((l) => l.number)), ['1.1', '1.2', '1.10', '2']);
    const second = SCH.lecture('TST-1-2');
    assert.equal(SCH.neighbours(second).prev.number, '1.1');
    assert.equal(SCH.neighbours(second).next.number, '1.10');
    assert.ok(!SCH.render.site().some((p) => p.html.includes('Черновик')));
  });
});

/* ---------- Отрисовка ---------- */

test('компонент без содержимого не выводится: на странице нет пустых разделов', () => {
  withData({ 'a.js': SCHOOL, 'b.js': MINIMAL_LECTURE }, (load) => {
    const SCH = load();
    const html = SCH.render.lecturePage(SCH.lecture('TST-1-1'), { files: {} });
    for (const id of ['outcomes', 'materials', 'lab', 'concepts', 'takeaways', 'theory', 'literature', 'practice']) {
      assert.ok(!html.includes(`id="${id}"`), `раздел ${id} скрыт`);
    }
    assert.ok(!html.includes('data-video'), 'видео скрыто');
    assert.ok(!html.includes('class="toc"'), 'оглавление не нужно');
    assert.match(html, /<h1 class="lecture-hero__title">Только название<\/h1>/);
    assert.ok(!html.includes('rel="prev"') && !html.includes('rel="next"'), 'соседних лекций нет');
  });
});

test('лекция 1.1: компоненты на месте, материалов пока нет', () => {
  const html = read('school/social/civil-law/1-1/index.html');
  assert.match(html, /<nav class="crumbs"[^>]*>.*Школа социальных наук.*Гражданское право.*Лекция 1\.1/s);
  assert.match(html, /<h1 class="lecture-hero__title">Почему гражданское право называется гражданским\?<\/h1>/);
  assert.match(html, /id="outcomes"/);
  assert.match(html, /data-embed="https:\/\/www\.youtube-nocookie\.com\/embed\/L2auzTZSPM8\?autoplay=1&amp;rel=0"/);
  assert.ok(!html.includes('data-video-sources'), 'одна платформа — переключателя нет');
  assert.match(html, /Алексей платит 800 тысяч рублей продавцу/);
  assert.doesNotMatch(html, /Андре[йяюем]+(?! Авдеенков)/, "в казусе — Алексей");
  assert.match(html, /href="https:\/\/www\.youtube\.com\/watch\?v=L2auzTZSPM8"/);
  assert.ok(!html.includes('id="materials"'), 'материалы скрыты до ученической версии презентации');
  assert.match(html, /data-lab="CVL-1-1-LAB-1"/);
  assert.match(html, /Юридическая лаборатория № 1/);
  assert.match(html, /data-lab-analysis/);
  assert.match(html, /id="concepts"/);
  assert.match(html, /<nav class="pager" aria-label="Лекции курса">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/learn\.avdeenkov\.com\/school\/social\/civil-law\/1-1\/">/);
});

test('страница курса: описание и ссылки на опубликованные лекции', () => {
  const html = read('school/social/civil-law/index.html');
  assert.match(html, /<h1 class="page-hero__title">Гражданское право<\/h1>/);
  assert.match(html, /class="page-hero__lead"/);
  assert.match(html, /<a class="lecture-card" href="1-1\/">/);
});

test('разметка текста экранируется, **полужирный** и *курсив* поддерживаются', () => {
  const SCH = loadSchool();
  const { inline } = SCH.render._internal;
  assert.equal(inline('<script>'), '&lt;script&gt;');
  assert.equal(inline('**а** и *b*'), '<strong>а</strong> и <em>b</em>');
});

test('относительные ссылки между уровнями', () => {
  const { rel } = loadSchool().render._internal;
  assert.equal(rel('school/social/civil-law/1-1/', 'school/'), '../../../');
  assert.equal(rel('school/social/civil-law/1-1/', 'css/school.css'), '../../../../css/school.css');
  assert.equal(rel('school/social/civil-law/', 'school/social/civil-law/1-1/'), '1-1/');
  assert.equal(rel('school/', 'school/'), './');
});

test('все локальные ссылки и файлы на страницах школы существуют', () => {
  for (const page of buildPages()) {
    const dir = path.join(root, page.path);
    const refs = [...page.html.matchAll(/(?:href|src)="([^"#][^"]*)"/g)].map((m) => m[1])
      .filter((u) => !/^(https?:|data:|mailto:)/.test(u));
    for (const ref of refs) {
      let target = path.join(dir, ref);
      if (ref.endsWith('/') || ref === './') target = path.join(target, 'index.html');
      assert.ok(fs.existsSync(target), `${page.path}: нет ${ref}`);
    }
  }
});

/* ---------- Изоляция ---------- */

test('ключи localStorage школы изолированы префиксом sch:v1:', () => {
  const SCH = loadSchool();
  assert.equal(SCH.STORAGE_PREFIX, 'sch:v1:');
  assert.equal(SCH.storageKey('lab', 'CVL-1-1-LAB-1'), 'sch:v1:lab:CVL-1-1-LAB-1');
  const lectureJs = read('js/school/lecture.js');
  assert.match(lectureJs, /var PREFIX = 'sch:v1:';/);
  const keys = [...lectureJs.matchAll(/PREFIX \+ '([^']*)'/g)].map((m) => m[1]);
  assert.ok(keys.length > 0);
  for (const other of ['ege-trainer:', 'olymp-trainer:']) {
    assert.ok(!lectureJs.includes(other));
    assert.ok(!SCH.STORAGE_PREFIX.startsWith(other));
  }
});

test('модуль школы не зависит от тренажёра ЕГЭ и олимпиад', () => {
  for (const file of ['js/school/registry.js', 'js/school/render.js', 'js/school/lecture.js', ...listDataFiles().map((f) => path.relative(root, f))]) {
    const code = read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /\b(EGE|OLY)\./, file);
  }
});

test('страницы тренажёра не подключают файлы школы', () => {
  for (const file of ['index.html', 'olympiad.html', 'preview-cognition.html', 'preview-poznanie.html']) {
    assert.doesNotMatch(read(file), /school/, file);
  }
});

/* ---------- Видеоплатформы ---------- */

const RUTUBE_ID = '0123456789abcdef0123456789abcdef';

test('ссылки YouTube, VK Видео и RuTube → адреса просмотра и встраивания', () => {
  const SCH = loadSchool();
  const src = (video) => own(SCH.videoSources(video)).map(({ id, watch, embed }) => ({ id, watch, embed }));
  assert.deepEqual(src({ youtube: 'https://youtu.be/L2auzTZSPM8' }), [{
    id: 'youtube', watch: 'https://www.youtube.com/watch?v=L2auzTZSPM8',
    embed: 'https://www.youtube-nocookie.com/embed/L2auzTZSPM8?autoplay=1&rel=0'
  }]);
  for (const vk of ['https://vkvideo.ru/video-123_456', 'https://vk.com/video-123_456', 'https://vk.com/wesotka?z=video-123_456%2Fpl_-123']) {
    assert.deepEqual(src({ vk }), [{ id: 'vk', watch: 'https://vkvideo.ru/video-123_456', embed: 'https://vkvideo.ru/video_ext.php?oid=-123&id=456&hd=2&autoplay=1' }], vk);
  }
  assert.equal(src({ vk: 'https://vk.com/video_ext.php?oid=-123&id=456&hash=abc' })[0].embed,
    'https://vkvideo.ru/video_ext.php?oid=-123&id=456&hash=abc&hd=2&autoplay=1');
  assert.deepEqual(src({ rutube: `https://rutube.ru/video/${RUTUBE_ID}/` }), [{
    id: 'rutube', watch: `https://rutube.ru/video/${RUTUBE_ID}/`, embed: `https://rutube.ru/play/embed/${RUTUBE_ID}/?autoplay=1`
  }]);
  assert.equal(src({ rutube: `https://rutube.ru/video/private/${RUTUBE_ID}/?p=KEY_1` })[0].embed,
    `https://rutube.ru/play/embed/${RUTUBE_ID}/?p=KEY_1&autoplay=1`);
});

test('несколько платформ: переключатель, порядок и платформа по умолчанию', () => {
  const lecture = `SCH.addLecture({ id: 'TST-1-1', course: 'TST', number: '1.1', status: 'published', title: 'Видео',
    video: { youtube: 'L2auzTZSPM8', vk: 'https://vkvideo.ru/video-1_2', rutube: 'https://rutube.ru/video/${RUTUBE_ID}/', default: 'rutube' } });`;
  withData({ 'a.js': SCHOOL, 'b.js': lecture }, (load) => {
    const SCH = load();
    const html = SCH.render.lecturePage(SCH.lecture('TST-1-1'), { files: {} });
    assert.match(html, /data-video-sources/);
    const order = [...html.matchAll(/data-video-source="([a-z]+)"/g)].map((m) => m[1]);
    assert.deepEqual(order, ['rutube', 'youtube', 'vk']);
    assert.match(html, /data-provider="rutube"/);
    assert.match(html, /data-video-source="rutube"[^>]*aria-pressed="true"/);
    for (const name of ['Открыть на YouTube', 'Открыть на VK Видео', 'Открыть на RuTube']) assert.ok(html.includes(name), name);
  });
});

test('учебник: курс и лекция ссылаются на главу 1, глава — на лекцию и курс', () => {
  const course = read('school/social/civil-law/index.html');
  assert.match(course, /id="book-title">Учебник/);
  assert.match(course, /<a class="lecture-card" href="book\/1\/">/);
  assert.ok(!course.includes('id="practice-title"'), 'практикум скрыт, пока нет коллекции заданий');
  const lecture = read('school/social/civil-law/1-1/index.html');
  assert.match(lecture, /id="book"/);
  assert.match(lecture, /<a class="lecture-card" href="\.\.\/book\/1\/">/);
  const chapter = read('school/social/civil-law/book/1/index.html');
  assert.match(chapter, /<h1 id="chap-title">/);
  assert.match(chapter, /href="\.\.\/\.\.\/1-1\/"/);
  assert.match(chapter, /class="all" href="\.\.\/\.\.\/\.\.\/\.\.\/social\/civil-law\/"/);
});

test('глава учебника: локальные ссылки и файлы существуют', () => {
  const rel = 'school/social/civil-law/book/1/';
  const html = read(rel + 'index.html');
  const refs = [...html.matchAll(/\s(?:href|src)="([^"#][^"]*)"/g)].map((m) => m[1]).filter((u) => !/^(https?:|data:|mailto:)/.test(u));
  assert.ok(refs.length > 10);
  for (const ref of refs) {
    let target = path.join(root, rel, ref);
    if (ref.endsWith('/')) target = path.join(target, 'index.html');
    assert.ok(fs.existsSync(target), `${rel}: нет ${ref}`);
  }
});

test('глава учебника: в публичной версии нет режима согласования и служебных пометок', () => {
  const html = read('school/social/civil-law/book/1/index.html');
  for (const s of ['review', 'Паспорт элемента', 'на утверждение', 'новая формулировка', 'proto-bar', 'sch-proto:']) assert.ok(!html.includes(s), s);
  const js = read('school/assets/book/behaviors.js');
  assert.ok(!js.includes('review'), 'переключатель режима согласования вырезан');
  assert.ok(read('school/assets/book/book.js').includes("'sch:book:'"), 'изолированные ключи хранения');
});
