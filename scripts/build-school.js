'use strict';

/**
 * Единый сборщик школы: content/**.json → статические страницы /school/….
 *
 *   node scripts/build-school.js            — проверить контент и записать страницы
 *   node scripts/build-school.js --check    — проверить, что записанные страницы соответствуют контенту
 *   node scripts/build-school.js --review   — редакторская сборка (пометки согласования и паспорта
 *                                             элементов) в build/review/ — не публикуется
 *
 * Канонический формат — JSON (content/), Markdown — импорт и экспорт (scripts/school/markdown.js).
 * Иерархия: школа → направление → курс → тема программы → ресурсы темы (учебник, видеолекции,
 * лаборатории; практикум, первоисточники, дневник). Ресурсы связаны по id (ref:вид/id), а не по адресам.
 *
 * Две среды страниц:
 *   платформа (школа, направление, курс, тема, видео, лаборатория, словарь) — css/learn/platform.css;
 *   авторский учебник (глава, раздел)                                       — css/learn/book*.css.
 * Обе пользуются общей библиотекой компонентов (css/learn/components.css) и единым реестром блоков
 * (js/learn/core.js: семейства platform и book). Основное содержание читается без JavaScript.
 */
const fs = require('node:fs');
const path = require('node:path');
const LRN = require('../js/learn/core.js');
require('../js/learn/blocks.js');
require('../js/learn/labs/choice.js');
const BOOK = require('../js/learn/book/chapter.js');
const ILDX = require('../js/learn/book/details.js');

const CMP = LRN.book;
const ROOT = path.join(__dirname, '..');
const CONTENT = path.join(ROOT, 'content');
const esc = LRN.esc;
const LAB_SCRIPTS = { 'choice-cost': 'js/learn/labs/choice.js' };
const PROVIDERS = Object.keys(LRN.VIDEO_PROVIDERS);

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const list = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []);

/* ================= Загрузка ================= */

function load() {
  const errors = [];
  const school = readJson(path.join(CONTENT, 'school.json'));
  const media = readJson(path.join(CONTENT, 'media.json'));
  const directions = school.directions.map((d) => {
    const dir = readJson(path.join(CONTENT, d.id, 'direction.json'));
    dir.courses = dir.courses.map((slug) => loadCourse(d.id, slug, errors));
    return dir;
  });
  const courses = [].concat(...directions.map((d) => d.courses));
  return { school, media, directions, courses, errors };
}

function loadCourse(direction, slug, errors) {
  const dir = path.join(CONTENT, direction, slug);
  const course = readJson(path.join(dir, 'course.json'));
  if (course.slug !== slug) errors.push(`${direction}/${slug}/course.json: slug ${course.slug} не совпадает с папкой`);
  course.direction = direction;
  course.glossary = fs.existsSync(path.join(dir, 'glossary.json')) ? readJson(path.join(dir, 'glossary.json')) : [];
  course.docs = list(path.join(dir, 'book')).map((f) => Object.assign(readJson(path.join(dir, 'book', f)), { key: f.replace(/\.json$/, ''), file: path.join(dir, 'book', f) }));
  course.videos = list(path.join(dir, 'video')).map((f) => readJson(path.join(dir, 'video', f)));
  course.labs = list(path.join(dir, 'labs')).map((f) => readJson(path.join(dir, 'labs', f)));
  course.topics = course.topics.map((id) => {
    const t = readJson(path.join(dir, 'topics', id + '.json'));
    t.course = course;
    t.book = (t.book || []).map((s) => {
      if (!s.doc) return Object.assign({ status: 'planned' }, s);
      const doc = course.docs.find((d) => d.key === s.doc);
      if (!doc) { errors.push(`${course.slug}/topics/${id}: нет документа book/${s.doc}.json`); return Object.assign({}, s, { status: 'planned' }); }
      if (doc.topic !== t.id) errors.push(`book/${s.doc}.json: topic ${doc.topic}, а входит в тему ${t.id}`);
      doc.topicRef = t;
      return Object.assign({}, s, { status: 'published', docRef: doc });
    });
    t.videoRefs = (t.video || []).map((v) => course.videos.find((x) => x.id === v) || (errors.push(`${course.slug}/topics/${id}: нет видео ${v}`), null)).filter(Boolean);
    t.labRefs = (t.labs || []).map((l) => course.labs.find((x) => x.id === l) || (errors.push(`${course.slug}/topics/${id}: нет лаборатории ${l}`), null)).filter(Boolean);
    return t;
  });
  course.docs.forEach((d) => { if (!d.topicRef) errors.push(`book/${d.key}.json: документ не входит ни в одну тему курса ${course.slug}`); });
  return course;
}

/* ================= Адреса ================= */

const P = {
  school: () => 'school/index.html',
  direction: (d) => `school/${d.id}/index.html`,
  course: (c) => `school/${c.direction}/${c.slug}/index.html`,
  topic: (c, t) => `school/${c.direction}/${c.slug}/topics/${t.id}/index.html`,
  book: (c, d) => `school/${c.direction}/${c.slug}/book/${d.chapter ? d.chapter + '/' + d.number : d.number}/index.html`,
  video: (c, v) => `school/${c.direction}/${c.slug}/video/${v.id}/index.html`,
  lab: (c, l) => `school/${c.direction}/${c.slug}/labs/${l.id}/index.html`,
  glossary: (c) => `school/${c.direction}/${c.slug}/glossary/index.html`
};

function rel(from, to) {
  const r = path.posix.relative(path.posix.dirname(from), to);
  return r || path.posix.basename(to);
}
const dirHref = (from, to) => rel(from, to).replace(/index\.html$/, '') || './';

/* ================= Ссылки по id ================= */

function resolver(course, page) {
  return function ref(target) {
    const [kind, rest = ''] = String(target).split(/\/(.*)/s);
    const [id, anchor] = rest.split('#');
    if (kind === 'book') {
      const doc = course.docs.find((d) => d.slug === id);
      if (doc) {
        if (anchor && !LRN.blocks.collectIds(doc.blocks).concat(doc.blocks.map((b) => b.id)).includes(anchor)) return null;
        return { href: dirHref(page, P.book(course, doc)) + (anchor ? '#' + anchor : ''), title: doc.title };
      }
      for (const t of course.topics) {
        const s = t.book.find((x) => x.id === id);
        if (s) return { planned: true, title: s.title };
      }
      return null;
    }
    if (kind === 'video') {
      const v = course.videos.find((x) => x.id === id);
      if (v) return { href: dirHref(page, P.video(course, v)), title: v.title };
      for (const vv of course.videos) {
        const m = (vv.moments || []).find((x) => x.id === id);
        if (m) return { href: dirHref(page, P.video(course, vv)) + '#' + m.id, title: m.title, time: m.at, id: m.id };
      }
      return null;
    }
    if (kind === 'lab') {
      const l = course.labs.find((x) => x.id === id);
      return l ? { href: dirHref(page, P.lab(course, l)), title: l.title, id: l.id } : null;
    }
    if (kind === 'glossary') {
      const c = course.glossary.find((x) => x.id === id);
      return c ? { href: dirHref(page, P.glossary(course)) + '#' + c.id, title: c.term } : null;
    }
    if (['practicum', 'sources', 'diary'].includes(kind)) {
      const t = course.topics.find((x) => x[kind]);
      return t ? { planned: true, title: t[kind].title } : null;
    }
    return null;
  };
}

function renderCtx(site, course, page, errors) {
  const root = rel(page, 'index.html').replace(/index\.html$/, '');
  return {
    errors,
    asset: (p) => root + p,
    mediaBase: root,
    concept: (id) => {
      const c = course.glossary.find((x) => x.id === id);
      return c ? { href: dirHref(page, P.glossary(course)) + '#' + c.id, title: c.term } : null;
    },
    ref: resolver(course, page),
    /* Изображение выводится только при подтверждённых правах (status: verified). */
    media: (id) => {
      const m = id && site.media[id];
      return m && m.status === 'verified' ? Object.assign({ id }, m) : null;
    }
  };
}

/** Ссылки вида ref:вид/id в полях href документа заменяются адресами страниц. */
function resolveHrefs(value, ref, errors, where) {
  if (Array.isArray(value)) return value.map((v) => resolveHrefs(v, ref, errors, where));
  if (value && typeof value === 'object') {
    const out = {};
    Object.keys(value).forEach((k) => {
      const v = value[k];
      if (k === 'href' && typeof v === 'string' && v.startsWith('ref:')) {
        const r = ref(v.slice(4));
        if (!r) errors.push(`${where}: нет объекта ${v}`);
        out[k] = r && r.href ? r.href : '#';
      } else out[k] = resolveHrefs(v, ref, errors, where);
    });
    return out;
  }
  return value;
}

/* ================= Проверка ================= */

const DOC_REQUIRED = ['schemaVersion', 'kind', 'id', 'slug', 'course', 'space', 'topic', 'number', 'status', 'title', 'lead', 'blocks'];
/* Политика учебника, принцип 1: у каждого интерактивного элемента книги — паспорт (операция, знание, обоснование). */
const INTERACTIVE = new Set(['sort', 'toc-compare', 'simulation', 'facsimile', 'explain', 'cases', 'source', 'trap', 'norm', 'hypothesis', 'lab-journal', 'model', 'thought-experiment']);

function validate(site) {
  const errors = [...site.errors];
  Object.keys(site.media).forEach((id) => {
    const m = site.media[id];
    ['file', 'alt', 'width', 'height', 'credit', 'license', 'status'].forEach((k) => {
      if (m[k] === undefined || m[k] === '') errors.push(`media.json: ${id}: нет поля ${k}`);
    });
    if (m.file && !fs.existsSync(path.join(ROOT, m.file))) errors.push(`media.json: ${id}: нет файла ${m.file}`);
  });
  site.courses.forEach((course) => {
    const where0 = `${course.direction}/${course.slug}`;
    const gids = course.glossary.map((c) => c.id);
    if (new Set(gids).size !== gids.length) errors.push(`${where0}/glossary.json: id повторяются`);
    course.glossary.forEach((c) => (c.related || []).forEach((r) => { if (!gids.includes(r)) errors.push(`${where0}/glossary.json: ${c.id}.related: нет понятия ${r}`); }));
    const slugs = course.docs.map((d) => d.slug);
    if (new Set(slugs).size !== slugs.length) errors.push(`${where0}: slug документов учебника повторяются`);

    course.docs.forEach((doc) => {
      const where = path.relative(ROOT, doc.file);
      DOC_REQUIRED.forEach((k) => { if (doc[k] === undefined) errors.push(`${where}: нет поля ${k}`); });
      if (doc.course !== course.id) errors.push(`${where}: course ${doc.course}, а лежит в курсе ${course.id}`);
      if (!/^[A-Z]{3,4}-B\d{1,2}(-\d{1,2})?$/.test(doc.id)) errors.push(`${where}: id вида CVL-B1 или ECO-B1-2`);
      const page = P.book(course, doc);
      const ctx = Object.assign(renderCtx(site, course, page, []), bookCtx(doc, course, site, page));
      LRN.blocks.validate(doc.blocks, ctx, [], where).forEach((e) => errors.push(e));
      const ids = doc.blocks.map((b) => b.id).filter(Boolean);
      const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
      if (dup.length) errors.push(`${where}: повторяются id блоков: ${[...new Set(dup)].join(', ')}`);
      const idSet = new Set(ids);
      walk(doc.blocks, (k, v, at) => {
        if ((k === 'media' || k === 'poster') && typeof v === 'string' && !site.media[v]) errors.push(`${where}: ${at}: нет изображения ${v} в медиатеке`);
      });
      resolveHrefs(doc.blocks, ctx.ref, errors, where);
      if (doc.moment && !ctx.ref(doc.moment)) errors.push(`${where}: нет фрагмента ${doc.moment}`);
      (doc.links && doc.links.video || []).forEach((r) => { if (!ctx.ref(r)) errors.push(`${where}: links.video: нет объекта ${r}`); });
      doc.blocks.forEach((b) => {
        if (b.type === 'sort' && b.phase === 'revision' && !idSet.has(b.ref)) errors.push(`${where}: ${b.id}: ref на несуществующий блок`);
        (b.back || []).forEach((r) => { if (!idSet.has(r)) errors.push(`${where}: ${b.id}: back → ${r}`); });
        (b.revisit || []).forEach((r) => { if (!idSet.has(r.block)) errors.push(`${where}: ${b.id}: revisit → ${r.block}`); });
        if (b.type === 'simulation') {
          const S = (k) => new Set(b[k].map((x) => x.id));
          const Pp = S('personas'), A = S('actions'), E = S('epochs'), R = S('scale');
          b.cells.forEach((c, i) => { if (!Pp.has(c.persona) || !A.has(c.action) || !E.has(c.epoch) || !R.has(c.result)) errors.push(`${where}: ${b.id}: клетка ${i} ссылается на неизвестное значение`); });
          b.personas.forEach((p) => b.actions.forEach((a) => b.epochs.forEach((e) => {
            if (!b.cells.some((c) => c.persona === p.id && c.action === a.id && c.epoch === e.id)) errors.push(`${where}: ${b.id}: нет клетки ${[p.id, a.id, e.id].join(':')}`);
          })));
        }
      });
      const passports = doc.passports || {};
      Object.keys(passports).forEach((k) => {
        if (!idSet.has(k)) errors.push(`${where}: паспорт для несуществующего блока ${k}`);
        const miss = ['operation', 'knowledge', 'why'].filter((f) => !passports[k][f]);
        if (miss.length) errors.push(`${where}: паспорт ${k}: нет полей ${miss.join(', ')}`);
      });
      const noPass = doc.blocks.filter((b) => INTERACTIVE.has(b.type) && !passports[b.id]).map((b) => b.id);
      if (noPass.length) errors.push(`${where}: нет паспорта у интерактивных блоков: ${noPass.join(', ')}`);
      const renderErrors = [];
      renderDoc(site, course, doc, page, { errors: renderErrors });
      renderErrors.forEach((e) => errors.push(`${where}: ${e}`));
    });

    course.videos.forEach((v) => {
      const where = `${where0}/video/${v.id}.json`;
      Object.keys(v.sources || {}).forEach((p) => {
        if (!PROVIDERS.includes(p)) errors.push(`${where}: площадка ${p} не поддерживается (${PROVIDERS.join(', ')})`);
        else if (!LRN.videoEmbedUrl(p, v.sources[p], 0)) errors.push(`${where}: некорректный id ролика ${p}: ${v.sources[p]}`);
      });
      (v.moments || []).forEach((m) => {
        if (LRN.parseTime(m.at) === null) errors.push(`${where}: ${m.id}: некорректное время ${m.at}`);
        if (m.section && !resolver(course, P.video(course, v))(`book/${m.section}${m.anchor ? '#' + m.anchor : ''}`)) errors.push(`${where}: ${m.id}: нет раздела или якоря ${m.section}#${m.anchor || ''}`);
      });
    });
    course.labs.forEach((lab) => {
      const where = `${where0}/labs/${lab.id}.json`;
      const engine = LRN.labs.get(lab.engine);
      if (!engine) { errors.push(`${where}: неизвестный движок ${lab.engine}`); return; }
      const { id, engine: _e, schemaVersion, kind, topic, ...params } = lab;
      const ctx = renderCtx(site, course, P.lab(course, lab), []);
      LRN.validateFields(engine.fields, params, ctx, where).forEach((e) => errors.push(e));
      engine.validate(params).forEach((e) => errors.push(`${where}: ${e}`));
    });
  });
  return errors;
}

function walk(value, fn, at = '') {
  if (Array.isArray(value)) value.forEach((v, i) => walk(v, fn, `${at}[${i}]`));
  else if (value && typeof value === 'object') Object.keys(value).forEach((k) => { fn(k, value[k], at + '.' + k); walk(value[k], fn, at + '.' + k); });
}

/* ================= Отрисовка документа учебника ================= */

/** Контекст книжных компонентов: номер параграфа, части, ссылки на блоки, оформление (ILDX). */
function bookCtx(doc, course, site, page) {
  const blocks = {};
  doc.blocks.forEach((b) => { blocks[b.id] = b; });
  let parts = 0;
  const ctx = {
    lecture: { title: doc.title, blocks: doc.blocks },
    course: { labTitle: course.labTitle || 'Лаборатория' },
    para: '',
    part: () => parts++,
    deco: ILDX.deco,
    block: (id) => blocks[id]
  };
  /* в главе вместо сквозной нумерации блоков — номер параграфа; this — итоговый контекст отрисовки */
  ctx.counter = function () { return this.para; };
  return ctx;
}

function renderDoc(site, course, doc, page, opts = {}) {
  const errors = opts.errors || [];
  const ctx = Object.assign(renderCtx(site, course, page, errors), bookCtx(doc, course, site, page));
  ctx.public = !opts.review;
  const resolved = resolveHrefs(doc.blocks, ctx.ref, [], '');
  const passports = doc.passports || {};
  return resolved.map((b) => {
    const def = LRN.blocks.get(b.type);
    if (!def) { errors.push(`неизвестный тип блока ${b.type}`); return ''; }
    let html = def.render(b, ctx) || '';
    if (def.family === 'book') {
      if (!opts.review) html = html.replace(/<ul class="review"[\s\S]*?<\/ul>/g, '');
      else if (passports[b.id] && html) html = html.replace('</header>', '</header>' + BOOK.passportHtml(passports[b.id]));
    }
    return html;
  }).join('\n');
}

/* ================= Общие фрагменты ================= */

function json(data) { return JSON.stringify(data).replace(/</g, '\\u003c'); }
function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
function words(value) {
  if (typeof value === 'string') return (value.match(/[\p{L}\d]+/gu) || []).length;
  if (Array.isArray(value)) return value.reduce((s, v) => s + words(v), 0);
  if (value && typeof value === 'object') return Object.keys(value).filter((k) => !['id', 'type', 'review', 'concept', 'icon', 'lab', 'moment', 'media'].includes(k)).reduce((s, k) => s + words(value[k]), 0);
  return 0;
}
function icon(page, name, cls = 'lrn-icon', size = 48) {
  return `<img class="${cls}" src="${rel(page, `assets/learn/icons/${name}.svg`)}" alt="" width="${size}" height="${size}" decoding="async">`;
}
function accentTitle(title, accent, cls = 'lrn-accent') {
  const t = String(title);
  if (!accent || !t.includes(accent)) return LRN.inline(t);
  const i = t.indexOf(accent);
  return `${LRN.inline(t.slice(0, i))}<span class="${cls}">${LRN.inline(accent)}</span>${LRN.inline(t.slice(i + accent.length))}`;
}
function crumbs(page, items, cls = 'lrn-crumbs') {
  return `<nav class="${cls}" aria-label="Вы здесь"><ol>${items.map((it, i) => (i === items.length - 1 || !it[1]
    ? `<li><span${i === items.length - 1 ? ' aria-current="page"' : ''}>${esc(it[0])}</span></li>`
    : `<li><a href="${dirHref(page, it[1])}">${esc(it[0])}</a></li>`)).join('')}</ol></nav>`;
}

/* Настройки применяются до отрисовки, чтобы не было вспышки. */
const SETTINGS_BOOT = `(function(){var d=document.documentElement;d.className=d.className.replace('no-js','js');try{var s=JSON.parse(localStorage.getItem('learn:v1:settings')||'{}');if(s.font)d.dataset.lrnFont=s.font;if(s.size)d.dataset.lrnSize=s.size;if(s.theme&&s.theme!=='auto')d.dataset.theme=s.theme;if(s.focus==='on')d.dataset.lrnFocus='on';}catch(e){}})();`;
const FAVICON = `<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%236046E0'/%3E%3Ctext x='16' y='22' font-family='Arial' font-size='14' font-weight='700' fill='%23D4E12F' text-anchor='middle'%3EАА%3C/text%3E%3C/svg%3E">`;
const GENERATOR = '<meta name="generator" content="scripts/build-school.js — страница собирается из content/, вручную не правится">';

function settingsDialog(book) {
  const fonts = [
    ['literata', 'Literata', 'Книжная антиква для экрана — основной шрифт учебника'],
    ['ptserif', 'PT Serif', 'Классическая антиква ParaType'],
    ['manrope', 'Manrope', 'Гротеск интерфейса школы'],
    ['golos', 'Golos Text', 'Гротеск для длинного чтения']
  ];
  const ordered = book ? fonts : [fonts[2], fonts[3], fonts[0], fonts[1]];
  return `<dialog class="lrn-dialog" id="lrn-settings" aria-labelledby="lrn-settings-title">
  <form method="dialog" class="lrn-dialog__inner">
    <header class="lrn-dialog__head">
      <h2 id="lrn-settings-title">Настройки чтения</h2>
      <button class="lrn-iconbtn" value="close" aria-label="Закрыть">✕</button>
    </header>
    <fieldset class="lrn-set">
      <legend>Шрифт основного текста</legend>
      ${ordered.map(([id, name, note]) => `<label class="lrn-set__font" data-font-sample="${id}">
        <input type="radio" name="font" value="${id}">
        <span class="lrn-set__font-name">${name}</span>
        <span class="lrn-set__font-sample">Название отрасли хранит память о праве общины граждан.</span>
        <span class="lrn-set__font-note">${note}</span>
      </label>`).join('\n      ')}
    </fieldset>
    <fieldset class="lrn-set lrn-set--row">
      <legend>Размер текста</legend>
      <label><input type="radio" name="size" value="s"><span>Меньше</span></label>
      <label><input type="radio" name="size" value="m"><span>Обычный</span></label>
      <label><input type="radio" name="size" value="l"><span>Крупнее</span></label>
    </fieldset>
    <fieldset class="lrn-set lrn-set--row">
      <legend>Тема</legend>
      <label><input type="radio" name="theme" value="auto"><span>Как в системе</span></label>
      <label><input type="radio" name="theme" value="light"><span>Светлая</span></label>
      <label><input type="radio" name="theme" value="dark"><span>Тёмная</span></label>
    </fieldset>
    <fieldset class="lrn-set lrn-set--row">
      <legend>Сосредоточенное чтение</legend>
      <label><input type="radio" name="focus" value="off"><span>Выключено</span></label>
      <label><input type="radio" name="focus" value="on"><span>Включено</span></label>
      <p class="lrn-set__note">Скрывает индикаторы прогресса и служебные панели; меню появляется при прокрутке вверх.</p>
    </fieldset>
    <section class="lrn-set lrn-set--progress" aria-labelledby="lrn-progress-title">
      <h3 id="lrn-progress-title">Мой прогресс</h3>
      <p class="lrn-set__note">Ответы и прогресс хранятся только в этом браузере и никуда не отправляются. Сохраните копию, чтобы перенести их на другое устройство.</p>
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

function videoDialog() {
  return `<dialog class="lrn-dialog lrn-dialog--video" id="lrn-video" aria-labelledby="lrn-video-title">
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

const POPOVER = `<div class="lrn-pop" id="lrn-pop" role="dialog" aria-modal="false" aria-labelledby="lrn-pop-term" hidden>
  <p class="lrn-pop__kicker">Понятие</p>
  <p class="lrn-pop__term" id="lrn-pop-term"></p>
  <p class="lrn-pop__def"></p>
  <div class="lrn-pop__actions"><a class="lrn-pop__more" href="#">В словаре →</a><button type="button" class="lrn-iconbtn" data-close="pop" aria-label="Закрыть">✕</button></div>
</div>`;

/* ================= Данные страницы для браузера ================= */

function track(doc) {
  const out = [{ id: 'read', kind: 'read', title: 'Текст прочитан' }];
  doc.blocks.forEach((b) => {
    if (b.type === 'flow') out.push({ id: b.id, kind: 'flow', title: 'Схема: ' + LRN.plain(b.title) });
    else if (b.type === 'exercise') out.push({ id: b.id, kind: 'exercise', title: 'Упражнение: ' + LRN.plain(b.title) });
    else if (b.type === 'lab') out.push({ id: b.id, kind: 'lab', title: 'Лаборатория', lab: b.lab.split('/')[1] });
    else if (INTERACTIVE.has(b.type) || b.type === 'self-check') out.push({ id: b.id, kind: 'state', title: LRN.plain(b.title || b.kicker || b.type) });
  });
  return out;
}

function videoData(course, v, page) {
  return v && {
    id: v.id, title: v.title, sources: v.sources || {}, href: dirHref(page, P.video(course, v)),
    moments: Object.fromEntries((v.moments || []).map((m) => [m.id, {
      at: m.at, sec: LRN.parseTime(m.at), title: m.title,
      href: m.section ? (resolver(course, page)(`book/${m.section}${m.anchor ? '#' + m.anchor : ''}`) || {}).href : null
    }]))
  };
}

function pageData(site, course, page, extra) {
  const topicVideo = extra.topic && extra.topic.videoRefs[0];
  return Object.assign({
    base: rel(page, 'index.html').replace(/index\.html$/, ''),
    course: { id: course.id, title: course.title, href: dirHref(page, P.course(course)) },
    docs: course.docs.map((d) => ({ id: d.id, number: d.number, title: d.title, status: 'published', href: dirHref(page, P.book(course, d)), track: track(d) })),
    glossary: Object.fromEntries(course.glossary.map((c) => [c.id, { term: c.term, definition: c.definition, href: dirHref(page, P.glossary(course)) + '#' + c.id }])),
    video: videoData(course, topicVideo, page),
    labs: course.labs.map((l) => ({ id: l.id, title: l.title, href: dirHref(page, P.lab(course, l)) }))
  }, extra.data || {});
}

function interactiveData(blocks, ctx) {
  const out = {};
  blocks.forEach((b) => {
    if (b.type === 'exercise') {
      out[b.id] = {
        kind: b.kind,
        fingerprint: LRN.fingerprint({ c: b.categories, i: b.items.map((it) => [it.id, it.text, it.category]) }),
        categories: b.categories.map((c) => ({ id: c.id, label: c.label })),
        items: b.items.map((it) => ({ id: it.id, category: it.category, explanation: LRN.inline(it.explanation, ctx) }))
      };
    }
    if (b.type === 'flow') out[b.id] = { steps: b.steps.map((s) => s.id), perspectives: (b.perspectives || []).map((p) => p.id) };
  });
  return out;
}

function labParams(course, blocks) {
  const out = {};
  blocks.filter((b) => b.type === 'lab').forEach((b) => {
    const lab = course.labs.find((l) => `lab/${l.id}` === b.lab);
    out[lab.id] = lab;
  });
  return out;
}

const labScripts = (page) => Object.fromEntries(Object.entries(LAB_SCRIPTS).map(([k, v]) => [k, rel(page, v)]));
const BASE_SCRIPTS = ['js/olymp/normalize.js', 'js/olymp/types.js', 'js/learn/core.js', 'js/learn/store.js', 'js/learn/page.js'];
const BOOK_SCRIPTS = ['js/learn/core.js', 'js/learn/store.js', 'js/learn/book/details.js', 'js/learn/book/components.js', 'js/learn/book/chapter.js', 'js/learn/book/behaviors.js', 'js/learn/book/chapter-behaviors.js', 'js/olymp/normalize.js', 'js/olymp/types.js', 'js/learn/page.js'];

/* ================= Среда платформы ================= */

function layout(site, page, opts) {
  const a = (p) => rel(page, p);
  const brand = site.school.brand;
  const home = dirHref(page, P.school());
  return `<!DOCTYPE html>
<html lang="ru" class="no-js" data-lrn-font="manrope">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex">
  <title>${esc(opts.title)} — ${esc(brand.name)}</title>
  <meta name="description" content="${esc(opts.description || site.school.lead)}">
  <meta name="theme-color" content="#6046E0">
  <meta property="og:title" content="${esc(opts.title)}">
  <meta property="og:description" content="${esc(opts.description || site.school.lead)}">
  <meta property="og:site_name" content="${esc(brand.name)} — ${esc(brand.tagline)}">
  ${GENERATOR}
  ${FAVICON}
  <link rel="preload" href="${a('assets/fonts/manrope-cyrillic-wght-normal.woff2')}" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${a('css/styles.css')}">
  <link rel="stylesheet" href="${a('css/learn/fonts.css')}">
  <link rel="stylesheet" href="${a('css/learn/components.css')}">
  <link rel="stylesheet" href="${a('css/learn/platform.css')}">
  <script>${SETTINGS_BOOT}</script>
</head>
<body class="lrn lrn--${opts.kind}">
  <a class="skip-link" href="#main">Перейти к содержанию</a>
  <header class="topbar lrn-topbar">
    <div class="topbar__inner lrn-topbar__inner">
      <a class="brand lrn-brand" href="${home}" aria-label="${esc(brand.name)} — ${esc(brand.tagline)}: главная школы">
        <span class="brand__logo lrn-brand__logo" aria-hidden="true">АА</span>
        <span class="brand__text">
          <span class="brand__title">${esc(brand.name)}</span>
          <span class="brand__subtitle">${esc(brand.tagline)}</span>
        </span>
      </a>
      <nav class="site-nav" aria-label="Разделы">
        <a class="site-nav__link" href="${home}"${opts.kind === 'school' ? ' aria-current="page"' : ''}>Школа</a>
        <a class="site-nav__link" href="${home}#courses">Курсы</a>
        <a class="site-nav__link lrn-nav-secondary" href="${home}#special">ЕГЭ и олимпиады</a>
      </nav>
      <button type="button" class="lrn-iconbtn lrn-settings-btn" data-open="settings" aria-haspopup="dialog" aria-label="Настройки чтения и прогресс"><span aria-hidden="true">Aa</span></button>
    </div>
  </header>
${opts.body}
  <footer class="footer lrn-footer">
    <p>${esc(brand.name)} — ${esc(brand.tagline)}</p>
    <p class="lrn-footer__note">Прототип единой архитектуры школы. Демонстрационные тексты помечены.</p>
  </footer>
${settingsDialog(false)}
  <script type="application/json" id="lrn-data">${json(opts.data || { base: rel(page, 'index.html').replace(/index\.html$/, ''), page: { kind: opts.kind } })}</script>
${(opts.scripts || BASE_SCRIPTS).map((s) => `  <script src="${a(s)}"></script>`).join('\n')}
</body>
</html>
`;
}

/** Прототип 1. Главная школы: взрослая аудитория; ЕГЭ и олимпиады — отдельные специализированные направления. */
function schoolPage(site) {
  const page = P.school();
  const s = site.school;
  const docs = [].concat(...site.courses.map((c) => c.docs.map((d) => ({ c, d }))));
  const art = { 'civil-law': ['book', 'lrn-sticker--paper', 'Право'], economics: ['firm', 'lrn-sticker--lime', 'Экономика'] };
  const html = `  <main class="lrn-page lrn-page--home" id="main" tabindex="-1">
    <section class="sch-hero" aria-labelledby="sch-title">
      <div class="sch-hero__text">
        <p class="sch-kicker">${esc(s.brand.name)} · ${esc(s.brand.tagline)}</p>
        <h1 class="sch-hero__title" id="sch-title">${accentTitle(s.title, 'философии и социальных наук', 'sch-accent')}</h1>
        <p class="sch-hero__lead">${esc(s.lead)}</p>
        <div class="sch-hero__actions">
          <a class="lrn-btn lrn-btn--primary lrn-btn--lg" href="#courses">Выбрать курс</a>
          <a class="lrn-btn lrn-btn--ghost lrn-btn--lg" data-continue-any href="#courses" hidden>Продолжить чтение</a>
        </div>
      </div>
      <div class="sch-hero__art" aria-hidden="true">
        <span class="sch-card sch-card--book"><span class="lrn-sticker lrn-sticker--lime">Учебник</span><b>Глава I</b><i>Чьё это право?</i></span>
        <span class="sch-card sch-card--lab">${icon(page, 'lab', 'sch-card__icon', 72)}<span class="lrn-sticker lrn-sticker--violet">Лаборатория</span></span>
        <span class="sch-card sch-card--video"><span class="sch-play">▶</span><span>Видеолекция</span></span>
        <span class="sch-hand">думать, а не заучивать</span>
      </div>
    </section>

    <section class="sch-band" aria-labelledby="how-title">
      <h2 class="sch-band__title" id="how-title">Как устроено <span class="sch-accent">обучение</span></h2>
      <ul class="sch-ways">
        <li>${icon(page, 'video', 'sch-ways__icon', 56)}<b>Видеолекции</b><span>Устное объяснение темы автором курса.</span></li>
        <li>${icon(page, 'book', 'sch-ways__icon', 56)}<b>Авторский учебник</b><span>Полное самостоятельное изложение теории — с источниками, схемами и экспериментами.</span></li>
        <li>${icon(page, 'lab', 'sch-ways__icon', 56)}<b>Лаборатории</b><span>Модели и эксперименты: проверить гипотезу и увидеть следствия.</span></li>
        <li>${icon(page, 'library', 'sch-ways__icon', 56)}<b>Первоисточники</b><span>Аналитическое чтение текстов, на которых стоит наука.</span></li>
        <li>${icon(page, 'diary', 'sch-ways__icon', 56)}<b>Дневник</b><span>Собственные записи и размышления по ходу курса.</span></li>
      </ul>
      <p class="sch-note">Практикум — отдельное пространство для закрепления: там есть баллы. В учебнике и лабораториях — содержательная обратная связь, без оценок.</p>
    </section>

    <section class="sch-band" id="courses" aria-labelledby="courses-title">
      ${site.directions.map((d) => `<h2 class="sch-band__title" id="courses-title">${esc(d.title)}</h2>
      <div class="sch-courses">
        ${d.courses.map((c) => {
          const [ic, st, label] = art[c.slug] || ['book', 'lrn-sticker--lime', c.title];
          const first = c.docs[0];
          return `<article class="sch-course sch-course--${esc(c.slug)}">
          <a class="sch-course__link" href="${dirHref(page, P.course(c))}"><span class="lrn-sticker ${st} sch-course__sticker">${esc(label)}</span>
            ${icon(page, ic, 'sch-course__icon', 88)}
            <h3 class="sch-course__title">${esc(c.title)}</h3>
            <p class="sch-course__lead">${LRN.inline(String(c.lead).split('\n\n')[0])}</p></a>
          <ul class="sch-course__res">
            <li>${c.topics.length} ${plural(c.topics.length, 'тема', 'темы', 'тем')} программы</li>
            ${first ? `<li><a href="${dirHref(page, P.book(c, first))}">Учебник: ${esc(LRN.plain(first.title))}</a></li>` : ''}
            ${c.videos.length ? `<li>${c.videos.length} ${plural(c.videos.length, 'видеолекция', 'видеолекции', 'видеолекций')}</li>` : ''}
            ${c.labs.length ? `<li>${c.labs.length} ${plural(c.labs.length, 'лаборатория', 'лаборатории', 'лабораторий')}</li>` : ''}
          </ul>
        </article>`;
        }).join('\n        ')}
        <article class="sch-course is-planned"><span class="sch-course__title">Философия · социология · политология</span><p class="sch-course__lead">Следующие курсы готовятся.</p></article>
      </div>`).join('\n')}
    </section>

    <section class="sch-band sch-band--special" id="special" aria-labelledby="special-title">
      <h2 class="sch-band__title" id="special-title">Специализированные направления</h2>
      <p class="sch-note">Подготовка к экзаменам и олимпиадам живёт отдельно от фундаментальных курсов и пользуется их материалами по ссылкам.</p>
      <div class="sch-special">
        ${s.specialized.map((d) => `<a class="sch-special__item" href="${rel(page, d.href)}">${icon(page, d.icon, 'sch-special__icon', 40)}<span><b>${esc(d.title)}</b><span>${esc(d.text)}</span></span></a>`).join('')}
      </div>
    </section>
    <p class="lrn-demo" role="note"><strong>Прототип.</strong> Структура главной и подписи — для согласования; описания курсов взяты из их материалов (${docs.length} ${plural(docs.length, 'документ', 'документа', 'документов')} учебника).</p>
  </main>`;
  return layout(site, page, { kind: 'school', title: s.title, body: html, data: { base: rel(page, 'index.html').replace(/index\.html$/, ''), page: { kind: 'school' } } });
}

function directionPage(site, d) {
  const page = P.direction(d);
  const html = `  <main class="lrn-page" id="main" tabindex="-1">
    ${crumbs(page, [['Школа', P.school()], [d.title]])}
    <header class="lrn-pagehead"><span class="lrn-sticker lrn-sticker--violet">Направление</span><h1 class="lrn-pagehead__title">${esc(d.title)}</h1></header>
    <ul class="lrn-topics">${d.courses.map((c) => `<li><a class="lrn-topic" href="${dirHref(page, P.course(c))}"><span class="lrn-topic__title">${esc(c.title)}</span><span class="lrn-topic__lead">${LRN.inline(String(c.lead).split('\n\n')[0])}</span></a></li>`).join('')}</ul>
  </main>`;
  return layout(site, page, { kind: 'direction', title: d.title, body: html });
}

function coursePage(site, course) {
  const page = P.course(course);
  const html = `  <main class="lrn-page" id="main" tabindex="-1">
    ${crumbs(page, [['Школа', P.school()], [course.title]])}
    <header class="lrn-pagehead lrn-pagehead--course">
      ${icon(page, course.icon || 'book', 'lrn-pagehead__art', 96)}
      <span class="lrn-sticker lrn-sticker--violet">Курс</span>
      <h1 class="lrn-pagehead__title">${esc(course.title)}</h1>
      <div class="lrn-pagehead__lead">${LRN.md(course.lead)}</div>
    </header>
    <h2 class="lrn-band__title">Программа <span class="lrn-accent">курса</span></h2>
    <ol class="lrn-topics">
      ${course.topics.map((t) => `<li><a class="lrn-topic" href="${dirHref(page, P.topic(course, t))}">
        <span class="lrn-num lrn-num--lg">${t.number}</span>
        <span class="lrn-topic__title">${LRN.inline(t.title)}</span>
        ${t.lead ? `<span class="lrn-topic__lead">${esc(t.lead)}</span>` : ''}
        <span class="lrn-topic__res">${resourceSummary(t)}</span>
      </a></li>`).join('')}
      <li class="lrn-topics__more">Следующие темы курса готовятся.</li>
    </ol>
    ${course.glossary.length ? `<p class="lrn-course-links"><a href="${dirHref(page, P.glossary(course))}">Словарь понятий курса →</a></p>` : ''}
  </main>`;
  return layout(site, page, { kind: 'course', title: course.title, description: LRN.plain(String(course.lead).split('\n\n')[0]), body: html });
}

function resourceSummary(t) {
  const n = t.book.filter((s) => s.status === 'published').length;
  return [n ? `учебник (${t.book.length > 1 ? n + ' из ' + t.book.length + ' разделов' : 'глава'})` : 'учебник готовится',
    t.videoRefs.length ? 'видеолекция' : '', t.labRefs.length ? t.labRefs.length + ' ' + plural(t.labRefs.length, 'лаборатория', 'лаборатории', 'лабораторий') : ''].filter(Boolean).join(' · ');
}

/** Прототип 2. Страница темы: основная навигация — темы программы, вторичная — виды ресурсов. */
function topicPage(site, course, topic) {
  const page = P.topic(course, topic);
  const ctx = renderCtx(site, course, page, []);
  const first = topic.book.find((x) => x.status === 'published');
  const card = (iconName, kind, title, text, href, extra = '') => href
    ? `<a class="lrn-res" data-kind="${kind}" href="${href}">${icon(page, iconName, 'lrn-res__icon', 56)}<span class="lrn-res__title">${title}</span><span class="lrn-res__text">${text}</span>${extra}</a>`
    : `<div class="lrn-res is-planned" data-kind="${kind}">${icon(page, iconName, 'lrn-res__icon', 56)}<span class="lrn-res__title">${title}</span><span class="lrn-res__text">${text}</span><span class="lrn-res__soon">готовится</span></div>`;
  const v = topic.videoRefs[0];
  const html = `  <div class="lrn-topicshell">
  <nav class="lrn-programme" aria-label="Программа курса">
    <a class="lrn-programme__course" href="${dirHref(page, P.course(course))}"><span class="lrn-programme__kicker">Курс</span>${esc(course.title)}</a>
    <ol>${course.topics.map((t) => `<li><a href="${dirHref(page, P.topic(course, t))}"${t === topic ? ' aria-current="page"' : ''}><span class="lrn-num">${t.number}</span>${LRN.inline(t.title)}</a></li>`).join('')}
      <li class="is-planned"><span><span class="lrn-num">${topic.number + 1}</span>Следующие темы готовятся</span></li></ol>
  </nav>
  <main class="lrn-page" id="main" tabindex="-1">
    <section class="lrn-cover">
      ${crumbs(page, [['Школа', P.school()], [course.title, P.course(course)], [`Тема ${topic.number}`]])}
      <p class="lrn-cover__kicker"><span class="lrn-num">${topic.number}</span> ${esc(course.title)} · тема ${topic.number}</p>
      <h1 class="lrn-cover__title">${LRN.inline(topic.title)}</h1>
      ${topic.lead ? `<p class="lrn-cover__lead">${esc(topic.lead)}</p>` : ''}
      <div class="lrn-cover__stickers" aria-hidden="true">${(topic.stickers || []).map((t, i) => `<span class="lrn-sticker ${i % 2 ? 'lrn-sticker--paper' : 'lrn-sticker--ink'}">${esc(t)}</span>`).join('')}</div>
      <img class="lrn-cover__art" src="${rel(page, 'assets/learn/icons/' + (course.icon || 'book') + '.svg')}" alt="" width="160" height="160">
      <div class="lrn-cover__actions">
        ${first ? `<a class="lrn-btn lrn-btn--primary lrn-btn--lg" data-continue href="${dirHref(page, P.book(course, first.docRef))}">Читать учебник</a>` : ''}
        ${v ? `<a class="lrn-btn lrn-btn--ghost lrn-btn--lg" href="${dirHref(page, P.video(course, v))}"><span aria-hidden="true">▶</span> Смотреть лекцию</a>` : ''}
      </div>
      <p class="lrn-cover__note">Видеолекция и учебник — самостоятельные пути к одной теории: учебник излагает её полнее и работает с источниками, лекция объясняет устно. Они связаны ссылками.</p>
    </section>

    <nav class="lrn-restabs" aria-label="Ресурсы темы по видам">
      <a href="#book">Учебник</a>${v ? '<a href="#res-video">Видео</a>' : ''}${topic.labRefs.length ? '<a href="#res-labs">Лаборатории</a>' : ''}<a href="#res-more">Практикум и источники</a>
    </nav>

    <section class="lrn-band" id="book" aria-labelledby="route-title">
      <h2 class="lrn-band__title" id="route-title">Учебник: <span class="lrn-accent">маршрут темы</span></h2>
      <ol class="lrn-route">
        ${topic.book.map((x) => {
          const inner = `<span class="lrn-num">${x.number}</span><span class="lrn-route__title">${LRN.inline(x.title)}</span>` +
            (x.sticker ? `<span class="lrn-sticker lrn-sticker--lime lrn-route__sticker">${esc(x.sticker)}</span>` : '') +
            (x.status === 'published' ? `<span class="lrn-route__status" data-route-status="${esc(x.docRef.id)}"></span>` : '<span class="lrn-route__soon">готовится</span>');
          return `<li class="lrn-route__item${x.status !== 'published' ? ' is-planned' : ''}${x.id === 'practicum' ? ' is-separate' : ''}">${x.status === 'published' ? `<a href="${dirHref(page, P.book(course, x.docRef))}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
        }).join('\n        ')}
      </ol>
    </section>

    <section class="lrn-band" aria-labelledby="res-title">
      <h2 class="lrn-band__title" id="res-title">Другие ресурсы <span class="lrn-accent">темы</span></h2>
      <div class="lrn-res-grid">
        <span id="res-video" class="lrn-anchor"></span>${v ? card('video', 'video', 'Видеолекция', (v.moments || []).length ? `${v.moments.length} фрагментов, связанных с учебником` : 'Лекция по теме', dirHref(page, P.video(course, v))) : ''}
        <span id="res-labs" class="lrn-anchor"></span>${topic.labRefs.map((l) => card('lab', 'lab', `Лаборатория «${esc(l.title)}»`, LRN.inline(l.lead || '', ctx), dirHref(page, P.lab(course, l)))).join('')}
        <span id="res-more" class="lrn-anchor"></span>${card('library', 'sources', topic.sources ? esc(topic.sources.title) : 'Первоисточники', 'Фрагменты текстов и вопросы к ним', null)}
        ${card('diary', 'diary', topic.diary ? esc(topic.diary.title) : 'Дневник', 'Рефлексия и записи по ходу обучения', null)}
        ${card('practicum', 'practicum', topic.practicum ? esc(topic.practicum.title) : 'Практикум', 'Закрепление с баллами — отдельно от учебника', null)}
      </div>
      ${course.glossary.length ? `<p class="lrn-course-links"><a href="${dirHref(page, P.glossary(course))}">Словарь понятий курса →</a></p>` : ''}
    </section>
  </main>
  </div>`;
  return layout(site, page, {
    kind: 'topic', title: LRN.plain(topic.title), description: topic.lead, body: html,
    data: pageData(site, course, page, { topic, data: { page: { kind: 'topic' } } })
  });
}

function videoPage(site, course, v) {
  const page = P.video(course, v);
  const topic = course.topics.find((t) => t.id === v.topic);
  const ref = resolver(course, page);
  const docs = topic.book.filter((s) => s.status === 'published');
  const html = `  <main class="lrn-page" id="main" tabindex="-1">
    ${crumbs(page, [['Школа', P.school()], [course.title, P.course(course)], [`Тема ${topic.number}`, P.topic(course, topic)], ['Видеолекция']])}
    <header class="lrn-pagehead">
      <span class="lrn-sticker lrn-sticker--violet">Видеолекция${v.number ? ' ' + esc(v.number) : ''}</span>
      <h1 class="lrn-pagehead__title">${LRN.inline(v.title)}</h1>
      ${v.lead ? `<div class="lrn-pagehead__lead">${LRN.md(v.lead)}</div>` : ''}
    </header>
    <div class="lrn-videopage">
      <div class="lrn-player lrn-player--page" data-player data-start="0"><noscript><p>Видео открывается при включённом JavaScript.${Object.keys(v.sources || {}).map((p) => ` <a href="${esc(watchUrl(p, v.sources[p]))}">${esc(LRN.VIDEO_PROVIDERS[p])}</a>`).join(' ·')}</p></noscript></div>
      <section class="lrn-moments" aria-labelledby="mom-title">
        ${(v.moments || []).length ? `<h2 id="mom-title" class="lrn-moments__title">Фрагменты лекции</h2>
        <ol class="lrn-moments__list">
          ${v.moments.map((m) => {
            const r = m.section && ref(`book/${m.section}${m.anchor ? '#' + m.anchor : ''}`);
            return `<li class="lrn-moment" id="${esc(m.id)}">
            <button type="button" class="lrn-moment__time" data-seek="${LRN.parseTime(m.at)}" aria-label="Смотреть с ${esc(m.at)}: ${esc(m.title)}">▶ ${esc(m.at)}</button>
            <span class="lrn-moment__title">${esc(m.title)}</span>
            ${r && !r.planned ? `<a class="lrn-moment__link" href="${esc(r.href)}">Читать в учебнике</a>` : '<span class="lrn-moment__soon">Раздел учебника готовится</span>'}
          </li>`;
          }).join('\n          ')}
        </ol>` : `<h2 id="mom-title" class="lrn-moments__title">Учебник по теме</h2>
        <ul class="lrn-moments__list">${docs.map((s) => `<li class="lrn-moment"><a class="lrn-moment__link" href="${dirHref(page, P.book(course, s.docRef))}">${LRN.inline(s.docRef.title)}</a></li>`).join('')}</ul>`}
        ${v.note ? `<p class="lrn-related__note">${esc(v.note)}</p>` : ''}
      </section>
    </div>
  </main>`;
  return layout(site, page, {
    kind: 'video', title: LRN.plain(v.title), description: LRN.plain(v.lead || topic.lead || ''), body: html,
    data: pageData(site, course, page, { topic, data: { page: { kind: 'video' }, video: videoData(course, v, page) } })
  });
}

function watchUrl(provider, id) {
  if (provider === 'youtube') return 'https://www.youtube.com/watch?v=' + id;
  if (provider === 'rutube') return 'https://rutube.ru/video/' + id + '/';
  const m = /^(-?\d+)_(\d+)$/.exec(id);
  return m ? 'https://vk.com/video' + m[1] + '_' + m[2] : '#';
}

function labPage(site, course, lab) {
  const page = P.lab(course, lab);
  const topic = course.topics.find((t) => t.id === lab.topic);
  const ctx = renderCtx(site, course, page, []);
  const usedIn = [];
  course.docs.forEach((d) => d.blocks.filter((b) => b.type === 'lab' && b.lab === `lab/${lab.id}`).forEach((b) => {
    usedIn.push(`<li><a href="${dirHref(page, P.book(course, d))}#${b.id}">Учебник · ${esc(LRN.plain(d.title))}</a></li>`);
  }));
  const html = `  <main class="lrn-page lrn-page--narrow lrn-page--lab" id="main" tabindex="-1">
    ${crumbs(page, [['Школа', P.school()], [course.title, P.course(course)], [`Тема ${topic.number}`, P.topic(course, topic)], ['Лаборатория']])}
    <header class="lrn-pagehead">
      <span class="lrn-sticker lrn-sticker--violet">Лаборатория</span>
      <h1 class="lrn-pagehead__title">${esc(lab.title)}</h1>
      <p class="lrn-pagehead__lead">${LRN.inline(lab.lead || '', ctx)}</p>
    </header>
    <section class="lrn-labbox lrn-labbox--page lrn-block" data-kind="lab" data-block="lab-page" data-lab="${esc(lab.id)}" aria-label="${esc(lab.title)}">
      <div class="lrn-lab" data-lab-root><noscript><p class="lrn-noscript">Лаборатория работает при включённом JavaScript.</p></noscript></div>
      <p class="lrn-block__status" data-status aria-live="polite"></p>
    </section>
    <section class="lrn-related" aria-labelledby="rel-title">
      <h2 id="rel-title" class="lrn-related__title">Эта лаборатория встречается</h2>
      <ul>${usedIn.join('')}</ul>
      <p class="lrn-related__note">Это один и тот же компонент: параметры описаны один раз, прогресс общий для всех мест, где он встроен.</p>
    </section>
  </main>
${videoDialog()}`;
  return layout(site, page, {
    kind: 'lab', title: `Лаборатория «${lab.title}»`, description: LRN.plain(lab.lead || ''), body: html,
    data: pageData(site, course, page, { topic, data: { page: { kind: 'lab', lab: lab.id }, blocks: {}, labParams: { [lab.id]: lab }, labScripts: labScripts(page) } })
  });
}

function glossaryPage(site, course) {
  const page = P.glossary(course);
  const uses = {};
  course.docs.forEach((d) => {
    const found = new Set();
    walk(d.blocks, (k, v) => {
      if (typeof v === 'string') for (const m of v.matchAll(/\[\[[^\]|]*\|([a-z0-9-]+)\]\]/g)) found.add(m[1]);
      if (k === 'concept' && typeof v === 'string') found.add(v);
    });
    found.forEach((id) => (uses[id] = uses[id] || []).push(`<a href="${dirHref(page, P.book(course, d))}">${esc(LRN.plain(d.title))}</a>`));
  });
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
          ${(c.related || []).length ? `<p class="lrn-glossary__rel">Связанные понятия: ${c.related.map((r) => `<a href="#${r}">${esc(course.glossary.find((g) => g.id === r).term)}</a>`).join(', ')}</p>` : ''}
          ${uses[c.id] ? `<p class="lrn-glossary__uses">Где встречается: ${uses[c.id].join(', ')}</p>` : ''}</dd>
      </div>`).join('\n      ')}
    </dl>
  </main>`;
  return layout(site, page, { kind: 'glossary', title: `Словарь — ${course.title}`, body: html });
}

/* ================= Среда авторского учебника ================= */

const TOC_KIND = { sort: 'гипотеза', simulation: 'модель', facsimile: 'документы', 'toc-compare': 'сличение', explain: 'своими словами', cases: 'перенос', source: 'источник', norm: 'норма', 'self-check': 'самопроверка', flow: 'схема', exercise: 'упражнение', lab: 'лаборатория', compare: 'сравнение' };

function docLabel(doc) { return doc.chapter ? `§ ${doc.number}` : `Глава ${doc.number}`; }

function bookPage(site, course, doc, opts = {}) {
  const page = P.book(course, doc);
  const topic = doc.topicRef;
  const ctx = renderCtx(site, course, page, []);
  const a = (p) => rel(page, p);
  const brand = site.school.brand;
  const body = renderDoc(site, course, doc, page, { review: opts.review });
  const isChapter = !doc.chapter;
  const lectures = (doc.links && doc.links.video || []).map((r) => ({ r, v: course.videos.find((x) => 'video/' + x.id === r) })).filter((x) => x.v);
  const topicVideo = topic.videoRefs[0];
  const minutes = doc.time ? doc.time.reading : Math.max(1, Math.round(words(doc.blocks) / 170));

  /* Оглавление документа: параграфы и ключевые элементы (книжные блоки) или подзаголовки (раздел). */
  let tocItems = '';
  let h2 = 0;
  doc.blocks.forEach((b) => {
    if (b.type === 'prose' && !b.cont) tocItems += `<li class="toc__part"><a href="#${b.id}"><span>${esc(b.numeral)}</span>${LRN.inline(b.title)}</a></li>`;
    else if (b.type === 'heading' && b.level === 2) tocItems += `<li class="toc__part"><a href="#${b.id}" data-spy="${b.id}"><span>${esc(doc.number + '.' + (++h2))}</span>${LRN.inline(b.text)}</a></li>`;
    else if (TOC_KIND[b.type] && b.title) tocItems += `<li><a href="#${b.id}"><span>${esc(TOC_KIND[b.type])}</span>${LRN.inline(b.title)}</a></li>`;
  });
  const tocbar = `<div class="tocbar" data-toc-bar><div class="wrap">
  <p class="tocbar__title"><b>${esc(docLabel(doc))}</b>${LRN.inline(doc.title)}</p>
  <details class="toc" data-toc-nav><summary><span data-toc-current>${isChapter ? 'Разделы главы' : 'Разделы параграфа'}</span></summary>
  <nav class="toc__panel" aria-label="Разделы"><ol>${tocItems}</ol></nav></details>
</div></div>`;

  /* Выдвижное оглавление школы: темы курса → документы учебника; ресурсы темы. */
  const drawer = `<nav class="lrn-toc book-drawer" id="lrn-toc" aria-label="Оглавление курса">
  <div class="lrn-toc__head">
    <a class="lrn-toc__topic" href="${dirHref(page, P.topic(course, topic))}"><span class="lrn-toc__kicker">${esc(course.title)} · тема ${topic.number}</span>${LRN.inline(topic.title)}</a>
    <button type="button" class="lrn-iconbtn lrn-toc__close" data-close="toc" aria-label="Закрыть оглавление">✕</button>
  </div>
  <p class="lrn-toc__label">Учебник</p>
  <ol class="lrn-toc__list">
    ${topic.book.map((x) => {
      const cur = x.docRef === doc;
      const inner = `<span class="lrn-num">${x.number}</span><span class="lrn-toc__title">${LRN.inline(x.title)}</span>` +
        (x.status === 'published' ? `<span class="lrn-ring" data-ring="${esc(x.docRef.id)}" aria-hidden="true"></span>` : '<span class="lrn-toc__soon">готовится</span>');
      return `<li class="lrn-toc__item${cur ? ' is-current' : ''}${x.status !== 'published' ? ' is-planned' : ''}">${x.status === 'published'
        ? `<a class="lrn-toc__link" href="${dirHref(page, P.book(course, x.docRef))}"${cur ? ' aria-current="page"' : ''}>${inner}</a>`
        : `<span class="lrn-toc__link is-planned">${inner}</span>`}</li>`;
    }).join('\n    ')}
  </ol>
  <p class="lrn-toc__label">Ресурсы темы</p>
  <ul class="lrn-toc__res">
    ${topic.videoRefs.map((v) => `<li><a href="${dirHref(page, P.video(course, v))}">${icon(page, 'video', 'lrn-toc__icon', 28)}Видеолекция${v.number ? ' ' + esc(v.number) : ''}</a></li>`).join('')}
    ${topic.labRefs.map((l) => `<li><a href="${dirHref(page, P.lab(course, l))}">${icon(page, 'lab', 'lrn-toc__icon', 28)}Лаборатория «${esc(l.title)}»</a></li>`).join('')}
    ${course.glossary.length ? `<li><a href="${dirHref(page, P.glossary(course))}">${icon(page, 'book', 'lrn-toc__icon', 28)}Словарь понятий</a></li>` : ''}
    <li><span class="is-planned">${icon(page, 'practicum', 'lrn-toc__icon', 28)}Практикум <span class="lrn-toc__soon">готовится</span></span></li>
  </ul>
  <p class="lrn-toc__label">Программа курса</p>
  <ol class="lrn-toc__res">${course.topics.map((t) => `<li><a href="${dirHref(page, P.topic(course, t))}"${t === topic ? ' aria-current="true"' : ''}><span class="lrn-num">${t.number}</span> ${LRN.inline(t.title)}</a></li>`).join('')}</ol>
</nav>
<div class="lrn-scrim" data-close="toc" hidden></div>`;

  const cover = isChapter ? chapterCover(site, course, doc, page, ctx, lectures) : sectionCover(site, course, doc, page, ctx);
  const article = isChapter
    ? `<div class="blocks" data-article>\n${body}\n</div>`
    : `<div class="wrap"><article class="ebook lrn-article" data-article>\n${body}\n</article></div>`;

  /* Куда дальше: соседние документы темы, видеолекции, лаборатории, страница темы. */
  const idx = topic.book.findIndex((x) => x.docRef === doc);
  const prev = topic.book.slice(0, idx).reverse().find((x) => x.status === 'published');
  const next = topic.book.slice(idx + 1).find((x) => x.status === 'published');
  const nextPlanned = topic.book[idx + 1];
  const nextItems = [
    ...lectures.map(({ v }) => `<li><a href="${dirHref(page, P.video(course, v))}"><b>${esc(v.number || '▶')}</b><span>${LRN.inline(v.title)}</span><small>Видеолекция</small></a></li>`),
    ...(!lectures.length && topicVideo ? [`<li><a href="${dirHref(page, P.video(course, topicVideo))}"><b>▶</b><span>${LRN.inline(topicVideo.title)}</span><small>Видеолекция</small></a></li>`] : []),
    ...topic.labRefs.map((l) => `<li><a href="${dirHref(page, P.lab(course, l))}"><b>⚗</b><span>${esc(l.title)} — все сценарии</span><small>Лаборатория</small></a></li>`),
    ...(next ? [`<li><a href="${dirHref(page, P.book(course, next.docRef))}"><b>${esc(String(next.number))}</b><span>${LRN.inline(next.title)}</span><small>Следующий раздел</small></a></li>`]
      : nextPlanned ? [`<li class="is-planned"><span class="course-nav__planned"><b>${esc(String(nextPlanned.number))}</b><span>${LRN.inline(nextPlanned.title)}</span><small>готовится</small></span></li>`] : [])
  ].join('');
  const nextNav = `<nav class="course-nav chap-next" aria-labelledby="chap-next-title"><div class="wrap">
  <h2 id="chap-next-title">Куда дальше</h2>
  <div class="course-nav__list"><ol>${nextItems}</ol>
  <a class="all" href="${dirHref(page, P.topic(course, topic))}">Все материалы темы «${esc(LRN.plain(topic.title))}» →</a></div>
</div></nav>`;

  const credits = [];
  const seen = new Set();
  walk({ art: doc.art, blocks: doc.blocks }, (k, v) => {
    if ((k === 'media' || k === 'poster') && typeof v === 'string' && !seen.has(v) && ctx.media(v)) { seen.add(v); credits.push(ctx.media(v)); }
  });
  const footer = `<footer class="site-foot"><div class="wrap">
  ${credits.length ? `<h2>Изображения</h2>\n  <ul>${credits.map((m) => `<li>${LRN.inline(m.caption || m.alt)} — ${CMP.credit(m)}</li>`).join('')}</ul>` : ''}
  ${doc.textCredits ? `<h2 style="margin-top:16px">Тексты источников</h2>\n  <ul>${doc.textCredits.map((t) => `<li>${LRN.inline(t)}</li>`).join('')}</ul>` : ''}
  <p class="site-foot__brand">${esc(brand.name)} — ${esc(brand.tagline)}</p>
</div></footer>`;

  const bottombar = `<nav class="lrn-bottombar book-bottombar" aria-label="Навигация по учебнику" data-autohide>
  <button type="button" class="lrn-bottombar__btn" data-open="toc" aria-controls="lrn-toc" aria-expanded="false"><span aria-hidden="true">☰</span> Оглавление</button>
  <span class="lrn-bottombar__progress" data-bottom-progress aria-hidden="true"></span>
  <button type="button" class="lrn-bottombar__btn" data-open="settings" aria-label="Настройки чтения"><span aria-hidden="true">Aa</span></button>
  ${prev ? `<a class="lrn-bottombar__btn" href="${dirHref(page, P.book(course, prev.docRef))}" aria-label="Предыдущий раздел">←</a>` : ''}
  ${next ? `<a class="lrn-bottombar__btn" href="${dirHref(page, P.book(course, next.docRef))}" aria-label="Следующий раздел">→</a>` : ''}
</nav>`;

  const desc = LRN.plain(doc.lead).replace(/\s+/g, ' ');
  const discipline = course.slug === 'civil-law' ? 'law' : 'econ';
  const data = pageData(site, course, page, {
    topic,
    data: { page: { kind: 'book', doc: doc.id }, blocks: interactiveData(doc.blocks, ctx), labParams: labParams(course, doc.blocks), labScripts: labScripts(page) }
  });
  return `<!DOCTYPE html>
<html lang="ru" class="no-js" data-lrn-font="literata">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${esc(LRN.plain(doc.title))} · ${esc(course.title)} · ${esc(docLabel(doc).toLowerCase())}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${esc(brand.name)} — ${esc(brand.tagline)}">
<meta property="og:title" content="${esc(LRN.plain(doc.title))} — ${esc(course.title)}">
<meta property="og:description" content="${esc(desc)}">
<meta name="theme-color" content="#6046E0">
${GENERATOR}
${FAVICON}
<link rel="preload" href="${a('assets/fonts/literata-cyrillic-wght-normal.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${a('assets/fonts/cormorant-garamond-cyrillic-600-normal.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${a('css/learn/fonts.css')}">
<link rel="stylesheet" href="${a('css/learn/book.css')}">
<link rel="stylesheet" href="${a('css/learn/book-details.css')}">
<link rel="stylesheet" href="${a('css/learn/book-covers.css')}">
<link rel="stylesheet" href="${a('css/learn/book-chapter.css')}">
<link rel="stylesheet" href="${a('css/learn/components.css')}">
<link rel="stylesheet" href="${a('css/learn/book-shell.css')}">
<script>${SETTINGS_BOOT}</script>
</head>
<body class="book-page${isChapter ? ' chapter-page' : ' section-page'}" data-course="${esc(course.id)}" data-doc="${esc(doc.id)}" data-lecture="${esc(doc.id)}" data-discipline="${discipline}">
<a class="skip" href="#doc-title">Перейти к содержанию</a>
${opts.review ? '<div class="proto-bar"><div class="wrap"><span>Редакторская сборка · пометки согласования и паспорта элементов</span><button class="review-btn" type="button" data-review-toggle aria-pressed="false">Режим согласования</button></div></div>\n' : ''}<header class="masthead book-masthead" data-autohide><div class="wrap">
  <a class="masthead__logo" href="${dirHref(page, P.school())}">${esc(brand.name)}<small>${esc(brand.tagline)}</small></a>
  <nav class="masthead__nav" aria-label="Путь"><a href="${dirHref(page, P.course(course))}">${esc(course.title)}</a><a href="${dirHref(page, P.topic(course, topic))}">Тема ${topic.number}</a><span aria-current="page">Учебник</span></nav>
  <div class="masthead__tools">
    <button class="book-tool" type="button" data-open="toc" aria-controls="lrn-toc" aria-expanded="false"><span aria-hidden="true">☰</span><span class="book-tool__label"> Оглавление</span></button>
    <button class="book-tool" type="button" data-open="settings" aria-haspopup="dialog" aria-label="Настройки чтения"><span aria-hidden="true">Aa</span></button>
  </div>
</div></header>
${ILDX.DEFS}
${tocbar}
${drawer}
<main id="main">
${cover}
${article}
${nextNav}
</main>
${footer}
${bottombar}
${settingsDialog(true)}
${videoDialog()}
${POPOVER}
<script type="application/json" id="lrn-data">${json(data)}</script>
${BOOK_SCRIPTS.map((s) => `<script src="${a(s)}" defer></script>`).join('\n')}
</body>
</html>
`;
}

/** Обложка главы: композиция из данных art (пластины-документы, штамп, рукописная пометка). */
function chapterCover(site, course, doc, page, ctx, lectures) {
  const art = doc.art || {};
  const plates = (art.plates || []).map((p) => {
    const m = ctx.media(p.media);
    return m ? `<figure class="plate ${esc(p.class || '')}"><img src="${esc(ctx.asset(m.file))}" alt="${esc(m.alt)}" width="${m.width}" height="${m.height}"><figcaption>${LRN.inline(p.caption)}</figcaption></figure>` : '';
  }).join('\n    ');
  const st = art.stamp, nt = art.note;
  const v = lectures[0] && lectures[0].v;
  return `<section class="cover-x cvA chap-cover" aria-labelledby="doc-title"><div class="wrap">
  <p class="cvA__catalog cover-meta"><span>${esc(art.catalog || course.title + ' · Учебник')}</span><span>Глава ${esc(doc.number)} · тема программы: ${LRN.inline(doc.topicRef.title)}</span></p>
  <div class="cvA__text">
    ${art.numeral ? `<p class="cvA__no" aria-hidden="true">${esc(art.numeral)}</p>` : ''}
    <h1 id="doc-title">${accentTitle(doc.title, art.titleAccent, 'hl')}</h1>
    ${doc.subtitle ? `<p class="chap-sub">${LRN.inline(doc.subtitle)}</p>` : ''}
    <p class="cvA__rule cover-meta" aria-hidden="true">✦</p>
    <div class="cvA__lead">${LRN.md(doc.lead)}</div>
    <p class="byline" style="margin-top:24px">${doc.byline ? `<span>Автор — <b>${esc(doc.byline)}</b></span>` : ''}${art.sources ? `<span>Источники главы: ${LRN.inline(art.sources)}</span>` : ''}</p>
  </div>
  <div class="cvA__plates" aria-label="Документы главы">
    ${plates}
    ${st ? `<span class="cvA__stamp" aria-hidden="true">${ILDX.stamp(st.kind || 'source', { ring: st.ring, center: st.center, centerY: st.centerY, tilt: st.tilt })}</span>` : ''}
    ${nt ? `<span class="cvA__margin" aria-hidden="true">${ILDX.note(nt.text, { tone: nt.tone, arrow: nt.arrow, side: nt.side, tilt: nt.tilt })}</span>` : ''}
    ${art.platesCredit ? `<p class="cvA__ex">${esc(art.platesCredit)}</p>` : ''}
  </div>
</div></section>
<div class="cover cover-sentinel" aria-hidden="true"></div>
<section class="chap-pass" aria-label="Как устроена глава"><div class="wrap">
  <dl class="chap-pass__grid">
    ${doc.time ? `<div><dt>Время</dt><dd>≈ ${doc.time.reading} мин чтения и ≈ ${doc.time.activity} мин исследования · ${doc.time.sessions} ${plural(doc.time.sessions, 'сессия', 'сессии', 'сессий')}${doc.time.note ? ', ' + esc(doc.time.note) : ''}</dd></div>` : ''}
    ${v ? `<div><dt>Маршрут</dt><dd>Глава понятна без видео. Видеолекция ${esc(v.number || '')} — другой путь к той же теме: <a href="${dirHref(page, P.video(course, v))}">открыть</a></dd></div>` : ''}
    <div><dt>Ваши ответы</dt><dd>Сохраняются только в этом браузере. Оценок нет: сопоставление с источником и версией автора</dd></div>
  </dl>
</div></section>`;
}

/** Прототип 3. Раздел учебника экономики в книжной эстетике с выразительным языком экономики. */
function sectionCover(site, course, doc, page, ctx) {
  const topic = doc.topicRef;
  const moment = doc.moment && ctx.ref(doc.moment);
  const labs = doc.blocks.filter((b) => b.type === 'lab');
  const minutes = Math.max(1, Math.round(words(doc.blocks) / 170));
  const fig = doc.blocks.find((b) => b.type === 'figure');
  return `<section class="ecover" aria-labelledby="doc-title"><div class="wrap">
  <div class="ecover__text">
    <p class="ecover__kicker"><span>§ ${esc(doc.number)}</span> · ${esc(course.title)} · тема ${topic.number}: ${LRN.inline(topic.title)}</p>
    ${doc.sticker ? `<span class="lrn-sticker lrn-sticker--lime ecover__sticker">${esc(doc.sticker)}</span>` : ''}
    <h1 class="ecover__title" id="doc-title">${accentTitle(doc.title, doc.accent, 'ecover__accent')}</h1>
    <div class="ecover__lead">${LRN.md(doc.lead, ctx)}</div>
    <ul class="ecover__meta">
      <li>≈ ${minutes} ${plural(minutes, 'минута', 'минуты', 'минут')} чтения</li>
      ${moment ? `<li><a class="ecover__video" href="${esc(moment.href)}" data-moment="${esc(doc.moment)}"><span aria-hidden="true">▶</span> Эта тема в видеолекции · с ${esc(moment.time)}</a></li>` : ''}
      ${labs.length ? `<li><a href="#${labs[0].id}">Лаборатория в разделе ↓</a></li>` : ''}
    </ul>
  </div>
  <div class="ecover__art" aria-hidden="true">
    <span class="ecover__plate">${icon(page, 'goods', 'ecover__icon ecover__icon--a', 132)}${icon(page, 'sun', 'ecover__icon ecover__icon--b', 104)}${icon(page, 'hourglass', 'ecover__icon ecover__icon--c', 84)}</span>
    <span class="lrn-sticker lrn-sticker--ink ecover__tag ecover__tag--1">Ресурсы ограничены</span>
    <span class="lrn-sticker lrn-sticker--violet ecover__tag ecover__tag--2">Потребности — нет</span>
    <span class="ecover__hand">цена любого выбора →</span>
  </div>
  ${doc.goals ? `<details class="ecover__goals" open><summary><span class="lrn-sticker lrn-sticker--paper">Цели раздела</span><span>После раздела вы сможете</span></summary><ul>${doc.goals.map((g) => `<li>${LRN.inline(g, ctx)}</li>`).join('')}</ul></details>` : ''}
  ${doc.demo ? `<p class="lrn-demo ecover__demo" role="note"><strong>Прототип.</strong> ${esc(doc.demo)}</p>` : ''}
</div></section>`;
}

/* ================= Сборка ================= */

function build(opts = {}) {
  const site = load();
  const errors = validate(site);
  if (errors.length) return { errors, files: {}, site };
  const files = {};
  files[P.school()] = schoolPage(site);
  site.directions.forEach((d) => { files[P.direction(d)] = directionPage(site, d); });
  site.courses.forEach((course) => {
    files[P.course(course)] = coursePage(site, course);
    if (course.glossary.length) files[P.glossary(course)] = glossaryPage(site, course);
    course.topics.forEach((t) => { files[P.topic(course, t)] = topicPage(site, course, t); });
    course.videos.forEach((v) => { files[P.video(course, v)] = videoPage(site, course, v); });
    course.labs.forEach((l) => { files[P.lab(course, l)] = labPage(site, course, l); });
    course.docs.forEach((d) => { files[P.book(course, d)] = bookPage(site, course, d, { review: !!opts.review }); });
  });
  if (opts.review) {
    const out = {};
    Object.keys(files).filter((f) => f.includes('/book/')).forEach((f) => { out['build/review/' + f] = files[f].replace(/(href|src)="((?:\.\.\/)+)(?=(css|js|assets)\/)/g, (m, attr, up) => `${attr}="${up}../../`); });
    return { errors, files: out, site };
  }
  return { errors, files, site };
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  const review = process.argv.includes('--review');
  const { errors, files } = build({ review });
  if (errors.length) {
    console.error(`Контент содержит ошибки (${errors.length}):\n- ` + errors.join('\n- '));
    process.exit(1);
  }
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
  if (check && stale) { console.error('Запустите: node scripts/build-school.js'); process.exit(1); }
  console.log(check ? 'Страницы соответствуют контенту.' : `Готово: ${Object.keys(files).length} страниц.`);
}

module.exports = { build, load, validate, P, rel, renderDoc };
