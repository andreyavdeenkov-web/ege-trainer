'use strict';

/**
 * Экспорт рукописи главы интерактивного учебника для научной и литературной редакции.
 *
 *   node prototypes/school/manuscript/export-chapter.js
 *
 * Читает те же данные, из которых собрана цифровая глава (book/content/chapter-1.json),
 * и выводит текст ДОСЛОВНО — без правки и улучшения — в двух форматах:
 *   chapter-1/CHAPTER-1-MANUSCRIPT.md
 *   chapter-1/CHAPTER-1-MANUSCRIPT.docx
 * Затем проверяет полноту: каждая текстовая строка главы должна попасть в рукопись.
 *
 * Код главы, её данные и дизайн не изменяются.
 */
const fs = require('node:fs');
const path = require('node:path');
const D = require('docx');

const here = __dirname;
const book = path.join(here, '..', 'book');
const chapter = JSON.parse(fs.readFileSync(path.join(book, 'content/chapter-1.json'), 'utf8'));
const media = JSON.parse(fs.readFileSync(path.join(book, 'content/media.json'), 'utf8'));
const OUT = path.join(here, 'chapter-1');
fs.mkdirSync(OUT, { recursive: true });

const byId = {};
chapter.blocks.forEach((b) => { byId[b.id] = b; });
const passports = chapter.passports || {};

/* ============ Промежуточное представление ============ */
const N = [];
const h = (level, text) => N.push({ t: 'h', level, text });
const p = (text, style) => N.push({ t: 'p', text, style });
const quote = (text, cite) => N.push({ t: 'quote', text, cite });
const list = (items, ordered) => N.push({ t: 'list', items, ordered });
const boxStart = (label, title) => N.push({ t: 'box', on: true, label, title });
const boxEnd = () => N.push({ t: 'box', on: false });
const rule = () => N.push({ t: 'rule' });
const ed = (text) => N.push({ t: 'p', text, style: 'ed' });

/** Абзацы Markdown главы → узлы (текст не меняется). */
function body(text, style) {
  String(text || '').trim().split(/\n\s*\n/).forEach((chunk) => {
    const lines = chunk.split('\n');
    if (lines.every((l) => /^\s*-\s+/.test(l))) return list(lines.map((l) => l.replace(/^\s*-\s+/, '')), false);
    if (lines.every((l) => /^\s*\d+\.\s+/.test(l))) return list(lines.map((l) => l.replace(/^\s*\d+\.\s+/, '')), true);
    p(lines.join(' '), style);
  });
}

const REVIEW_LABEL = { approved: 'утверждено', verbatim: 'дословно из материалов', adapted: 'адаптировано', proposed: 'новая формулировка — на утверждении' };
function review(b) {
  (b.review || []).forEach((r) => ed('Происхождение текста — ' + REVIEW_LABEL[r.status] + ': ' + r.fields.join(', ') + (r.source ? ' · ' + r.source : '') + (r.note ? ' · ' + r.note : '')));
}
function passport(b) {
  const x = passports[b.id];
  if (!x) return;
  ed('Паспорт элемента (служебно, ученику не показывается)' + (x.model ? ' · модель: ' + x.model : '') + '. Операция: ' + x.operation + '. Знание: ' + x.knowledge + '. Почему так: ' + x.why);
}
function rich(items) {
  (items || []).forEach((it) => {
    if (it.kind === 'text') body(it.body);
    else if (it.kind === 'note') { if (it.title) p('**' + it.title + '**'); body(it.body); }
    else if (it.kind === 'table') list(it.rows.map((r) => r.cells.join(' — ')), false);
  });
}

const MARGIN = { source: 'Источник', caveat: 'Оговорка', olymp: 'Для олимпиады', video: 'В видеолекции', term: 'Термин', conclusion: 'Вывод', link: 'Связь' };
const MSTATUS = { verified: 'сверено с источником', materials: 'по материалам курса', proposed: 'новая формулировка', check: 'требует проверки' };
const KIND = {
  sort: 'Раскладка по собственному критерию', 'toc-compare': 'Сличение оглавлений', simulation: 'Историко-правовая модель (находка главы)',
  facsimile: 'Документ под лупой', explain: 'Объяснить своими словами / вспомнить', cases: 'Перенос на новые ситуации',
  source: 'Первоисточник', trap: 'Интеллектуальная ловушка', norm: 'Нормативный источник', 'self-check': 'Самопроверка'
};

/* ============ Заголовок рукописи ============ */
h(0, chapter.title);
p(chapter.subtitle, 'subtitle');
p('Гражданское право · Учебник · Глава ' + chapter.number + ' · Автор — ' + chapter.byline, 'meta');
p('Окончательная редакция MVP — версия к публикации. Текст выгружен из цифровой главы дословно (prototypes/school/book/content/chapter-1.json; страница — school/social/civil-law/book/1/). Статус — ожидает утверждения автора; в main не опубликовано.', 'meta');
h(2, 'Как читать рукопись');
list([
  'Основной текст — так, как его читает ученик.',
  'Блоки «Интерактивный элемент» стоят там, где элемент расположен в главе; внутри — все формулировки элемента, разборы и комментарии.',
  '«На полях» — маргиналии к предшествующему фрагменту текста (в цифровой главе — на правом поле).',
  'Курсивные пометки «Происхождение текста» и «Паспорт элемента» — служебные (видны только в режиме согласования).',
  '==…== — выделение маркером в цифровой главе.'
], false);
rule();

/* Обложка */
h(2, 'Обложка главы');
p('Каталожная строка: «Школа социальных наук · Гражданское право · Учебник» · «Глава ' + chapter.number + ' · тема программы: ' + chapter.topic + '»', 'meta');
p('Название: **' + chapter.title + '**');
p('Подзаголовок: ' + chapter.subtitle);
p('Вводный абзац (лид):');
body(chapter.lead, 'lead');
p('Подпись: Автор — ' + chapter.byline + ' · Источники главы: Гай · Дигесты · Code civil, 1804 · Свод законов, 1832 · ГК РФ', 'meta');
p('Изображения на обложке: Code civil des Français, 1804; Законы гражданские, 1832. Печать: «· IUS CIVILE · IUS GENTIUM ·», в центре — «I». Карандашная пометка: «чьё — а не о чём».', 'meta');
p('Полоса под обложкой:', 'meta');
list([
  'Время — ≈ ' + chapter.time.reading + ' мин чтения и ≈ ' + chapter.time.activity + ' мин исследования · ' + chapter.time.sessions + ' сессии, пауза после § 3',
  'Маршрут — Глава понятна без видео. Видеолекция 1.1 — другой путь к той же теме: открыть',
  'Ваши ответы — Сохраняются только в этом браузере. Оценок нет: сопоставление с источником и версией автора'
], false);
ed('Служебные поля главы (на странице не выводятся): тема программы — ' + chapter.topic + '; открытие главы — ' + chapter.discovery);
review(chapter);
rule();

/* ============ Блоки ============ */
let para = '';
chapter.blocks.forEach((b) => {
  const T = b.type;
  if (T === 'prose') {
    if (!b.cont) {
      para = b.numeral;
      h(1, b.numeral + '. ' + b.title);
      if (b.lead) body(b.lead, 'lead');
      if (b.time) p('чтение ≈ ' + b.time + ' мин', 'meta');
      if (b.epigraph) quote(b.epigraph.text, b.epigraph.cite);
    } else p('(продолжение ' + para + ')', 'meta');
    review(b);
    b.segments.forEach((s) => {
      if (s.heading) h(3, s.heading);
      body(s.body);
      if (s.table) N.push({ t: 'table', caption: s.table.caption, columns: s.table.columns, rows: s.table.rows });
      (s.margin || []).forEach((m) => {
        const k = MARGIN[m.kind];
        const label = m.title && m.title !== k ? k + ' — ' + m.title : (m.title || k);
        N.push({ t: 'margin', label, text: m.body, extra: [m.href ? 'в главе — ссылка «▶ Открыть видеолекцию»' : '', m.status ? 'статус: ' + MSTATUS[m.status] : ''].filter(Boolean).join(' · ') });
      });
    });
    return;
  }

  if (T === 'outcomes') {
    h(2, b.title);
    if (b.lead) body(b.lead, 'lead');
    list(b.items, true);
    review(b);
    return;
  }
  if (T === 'takeaways') { h(2, b.title + ' (тезисы)'); list(b.items, true); review(b); return; }
  if (T === 'concepts') {
    h(2, b.title + ' (глоссарий)');
    b.items.forEach((c) => { p('**' + c.term + '**' + (c.original ? ' (' + c.original + ')' : '') + ' — ' + c.definition); if (c.note) p(c.note, 'small'); });
    review(b);
    return;
  }

  boxStart(KIND[T] || T, b.title);
  if (T === 'self-check') {
    p('Ученик оценивает каждый результат из блока «' + byId[b.outcomes].title + '» по шкале: ' + b.scale.map((x) => '«' + x + '»').join(' · ') + '.');
    p('Ссылки «Вернуться» при оценке:', 'meta');
    const g = {};
    (b.revisit || []).forEach((r) => { (g[r.outcome] = g[r.outcome] || []).push(byId[r.block].title || r.block); });
    list(Object.keys(g).map((k) => 'результат ' + k + ' → ' + g[k].map((x) => '«' + x + '»').join(', ')), false);
  }

  if (T === 'sort') {
    const src = b.phase === 'revision' ? byId[b.ref] : b;
    if (b.phase === 'revision') p('Вторая фаза раскладки из пролога: карточки стоят там, куда их положил ученик; у переложенных — метка «было: …». Над полем критерия показывается «Ваш критерий в прологе».', 'meta');
    body(b.prompt);
    if (b.phase !== 'revision') {
      p('Карточки:', 'meta'); list(src.cards.map((c) => c.text), true);
      p('Стопки: ' + src.piles.map((x) => '«' + x.label + '»').join(' · '), 'meta');
      if (src.source) p(src.source, 'small');
    }
    if (b.criterion) p('Поле: «' + b.criterion.label + '»' + (b.criterion.placeholder ? ' — подсказка в поле: «' + b.criterion.placeholder + '»' : ''), 'meta');
    if (b.phase !== 'revision') p('Статус после раскладки: «Разложено 12 из 12. Гипотеза сохранена — вы вернётесь к ней в § 6.»', 'meta');
    if (b.commentary) {
      p('Кнопка: «Сопоставить с раскладкой курса». После неё — **' + b.commentary.title + '**:');
      (b.commentary.groups || []).forEach((gr) => {
        p('**' + gr.label + ':** ' + gr.cards.map((id) => src.cards.find((c) => c.id === id).text).join('; ') + '.');
        if (gr.note) body(gr.note, 'small');
      });
      if (b.commentary.body) body(b.commentary.body);
      p('У каждой карточки в сопоставлении — пометка «у вас: …» (куда её положил ученик).', 'meta');
    }
  }

  if (T === 'toc-compare') {
    if (b.lead) body(b.lead, 'lead');
    p('**Вопрос.**'); body(b.question);
    b.columns.forEach((c) => {
      p('**' + c.title + '**' + (c.sub ? ' — ' + c.sub : ''));
      list(c.items.map((it) => (it.n ? it.n + '. ' : '') + it.label + (it.meta ? ' (' + it.meta + ')' : '')), false);
      if (c.source) body(c.source, 'small');
    });
    p('Поле «Ваше наблюдение»' + (b.placeholder ? ' — подсказка: «' + b.placeholder + '»' : '') + '. Кнопки: «Сопоставить с комментарием автора», «Обдумал(а) — показать».', 'meta');
    p('**Комментарий автора.**'); body(b.commentary);
  }

  if (T === 'source') {
    p([b.author, b.work, b.ref, b.date].filter(Boolean).join(' · '), 'meta');
    p('**' + (b.original.label || 'Оригинал') + '**'); body(b.original.text, 'orig');
    p('**' + (b.translation.label || 'Перевод') + '**'); body(b.translation.text, 'tr');
    if (b.translation.note) body(b.translation.note, 'small');
    if (b.verified) p('Текст сверен: ' + b.verified.map((v) => v.title + (v.url ? ' (' + v.url + ')' : '')).join('; '), 'small');
    if (b.glossary) { p('**Разбираем термин**'); list(b.glossary.map((g) => '*' + g.term + '* — ' + g.meaning), false); }
    if (b.definition) p('**Записываем.** **' + b.definition.term + '** — ' + b.definition.text);
    if (b.task) {
      p('**Вопрос к тексту.**'); body(b.task.question);
      p('**Разбор.**'); body(b.task.answer);
      if (b.task.answerNote) p(b.task.answerNote, 'small');
    }
  }

  if (T === 'norm') {
    p(b.act + ' · ' + b.article, 'meta');
    if (b.edition) p(b.edition, 'small');
    if (b.url) p('Текст акта: ' + b.url, 'small');
    b.clauses.forEach((c) => p((c.n ? c.n + ' ' : '') + c.text, 'norm'));
    if (b.questions) { p('**Вопросы к норме**'); list(b.questions, true); }
  }

  if (T === 'trap') {
    p('Утверждение: «' + b.claim + '»');
    p('Варианты: «Верно» · «Неверно» · «Отчасти верно»; поле «Почему».', 'meta');
    p('**Вердикт:** ' + ({ 'true': 'Верно', 'false': 'Неверно', partly: 'Отчасти верно' })[b.verdict]);
    rich(b.explanation);
  }

  if (T === 'explain') {
    p('Режим: ' + (b.mode === 'recall' ? '«Вспомните без подсказки»' : '«Объясните своими словами»'), 'meta');
    body(b.prompt);
    if (b.placeholder) p('Подсказка в поле: «' + b.placeholder + '»', 'meta');
    p('**Версия автора — для сопоставления**'); body(b.author);
    if (b.compare) { p('**Сопоставьте**'); body(b.compare); }
    if (b.back) p('Вернуться: ' + b.back.map((id) => { const x = byId[id]; return (x.numeral ? x.numeral + ' · ' : '') + (x.title || id); }).join(', '), 'meta');
  }

  if (T === 'cases') {
    if (b.lead) body(b.lead, 'lead');
    p('Варианты решения: ' + b.options.map((o) => '«' + o.label + '»').join(' · ') + '; поле «Почему — со ссылкой на текст нормы».', 'meta');
    b.items.forEach((it, i) => {
      p('**Ситуация ' + (i + 1) + '.** ' + it.text);
      p('**Разбор.**'); body(it.analysis);
    });
  }

  if (T === 'facsimile') {
    if (b.lead) body(b.lead, 'lead');
    b.docs.forEach((d) => {
      const m = media[d.media];
      p('**Документ: ' + d.tab + '**');
      if (d.label) { p('Этикетка: ' + d.label.title, 'meta'); list(d.label.rows.map((r) => r[0] + ' — ' + r[1]).concat(['Права — ' + m.credit + ' · ' + m.license]), false); }
      if (d.proves) { p('**Что страница доказывает.**'); body(d.proves); }
      if (d.notProves) { p('**Чего она не доказывает.**'); body(d.notProves); }
      p('Пометки на странице:', 'meta');
      list(d.notes.map((n, i) => (i + 1) + '. «' + n.t + '»' + (n.tr ? ' — ' + n.tr : '') + '. ' + n.body + (n.src ? ' [' + n.src + ']' : '') + (n.proposed ? ' [на утверждение]' : '')), false);
    });
    if (b.question) { p('**Вопрос к документам.**'); body(b.question); }
  }

  if (T === 'simulation') {
    if (b.lead) body(b.lead, 'lead');
    p('**Шкала результатов — не «да или нет»**');
    list(b.scale.map((s) => '«' + s.label + '»' + (s.desc ? ' — ' + s.desc : '') + (s.short && s.short !== s.label ? ' (в таблице — «' + s.short + '»)' : '')), false);
    p('**Эпохи**');
    b.epochs.forEach((e) => { p('«' + e.label + '»' + (e.note ? ': ' + e.note : '')); if (e.cite) p(e.cite, 'small'); });
    p('**Лица**');
    b.personas.forEach((x) => {
      p('**' + x.name + '** — ' + x.status + (x.latin ? ' (*' + x.latin + '*)' : '') + '. ' + (x.desc || '') + (x.cite ? ' [' + x.cite + ']' : ''));
      if (x.after) p('После 212 года: ' + x.after.status + ' — ' + x.after.desc, 'small');
    });
    p('**Правовые действия**');
    list(b.actions.map((a) => a.label + (a.desc ? ' — ' + a.desc : '')), true);
    if (b.predict) { p('**Перед сверкой с источником**'); body(b.predict.prompt); }
    p('У каждого действия — поле «Ваш прогноз» (варианты шкалы) и кнопка «Сверить с источником». После сверки ученик видит одно из сообщений: «Ваш прогноз — «…» — совпадает с источником.» / «Ваш прогноз — «…». По источнику — «…». Посмотрите, на чём основано расхождение.» / «Прогноз не был выбран.» Под списком: «Открыто клеток модели: N из 40. Прогноз совпал с источником в M из K случаев — расхождения не ошибки, а материал для вывода.» Кнопка «Показать всю таблицу».', 'meta');
    const scale = {}; b.scale.forEach((s) => { scale[s.id] = s.label; });
    b.epochs.forEach((e) => {
      h(4, 'Клетки модели: ' + e.label);
      b.personas.forEach((x) => {
        p('**' + x.name + '**');
        b.actions.forEach((a) => {
          const c = b.cells.find((y) => y.persona === x.id && y.action === a.id && y.epoch === e.id);
          p('*' + a.label + '* — [' + scale[c.result] + '] ' + c.text + (c.cite ? ' (' + c.cite + ')' : ''));
          if (c.latin) p(c.latin, 'orig');
          if (c.translation) p(c.translation, 'tr');
          if (c.check) ed('Проверить (видно в режиме согласования): ' + c.check);
        });
      });
    });
    if (b.pattern) {
      p('**Закономерность.**'); body(b.pattern.prompt);
      if (b.pattern.placeholder) p('Подсказка в поле: «' + b.pattern.placeholder + '»', 'meta');
      p('**Формулировка автора — для сопоставления, не эталон**'); body(b.pattern.author);
    }
    if (b.bridge) { p('**Тот же вопрос в другие эпохи**'); b.bridge.forEach((x) => { p('**' + x.title + '.** ' + x.text); if (x.cite) p(x.cite, 'small'); }); }
    if (b.limits) { p('**Ограничения модели — прочитайте, прежде чем обобщать**'); list(b.limits, true); }
  }

  review(b);
  passport(b);
  boxEnd();
});

/* ============ Источники ============ */
rule();
h(1, 'Список использованных источников');
h(3, 'Источники римского права: тексты и переводы');
list([
  'Гай. Институции (Gai Institutiones): 1.1, 1.8–1.10, 1.13–1.14, 1.17, 1.22–1.26, 1.55–1.56, 1.75–1.77, 2.40, 2.65, 2.109–2.110, 3.92–3.93. Латинский текст: The Latin Library — https://www.thelatinlibrary.com/gaius1.html (gaius2.html, gaius3.html); для 1.1 также Ancientrome.ru — https://ancientrome.ru/ius/library/gaius/gai1.htm.',
  'Русский перевод Гая: Институции Гая. Текст и перевод / пер. Ф. Дыдынского. Варшава, 1891 (транскрипция — Викитека: «Институции (Гай; Дыдынский)»). Используется во всех русских цитатах Гая, кроме 2.110: здесь *alioquin* передано как «вообще же» (у Дыдынского — «прежде», что противоречит латинскому тексту), перевод учебника.',
  'Ульпиан. Tituli ex corpore Ulpiani (Regulae), 5.4 (*conubium* с латинами и перегринами — только если предоставлен) и 19.4 (круг лиц, между которыми совершается манципация). Сверено по латинской цитате в научной литературе (Heidelberg, Propylaeum) и по английскому переводу: S. P. Scott. The Civil Law. Vol. I. Cincinnati, 1932 (droitromain.univ-grenoble-alpes.fr).',
  'Дигесты Юстиниана, D. 1.5.17 (Ульпиан). Латинский текст: The Latin Library — https://www.thelatinlibrary.com/justinian/digest1.shtml. Перевод — со слайда 5 лекции 1.1; сопоставлен с английским переводом S. P. Scott (1932).'
], true);
h(3, 'Кодификации Нового времени');
list([
  'Code civil des Français. Paris, 1804. Стереотипное издание, «conforme à l’édition originale de l’imprimerie de la République»; экземпляр Баварской государственной библиотеки (J.gall. 15 a), цифровая копия: https://archive.org/details/10548846bsb. По нему сверены ст. 7, 8, 11, 13 и названия книг. Первая страница текста в главе — скан Gallica (BnF), Wikimedia Commons: https://commons.wikimedia.org/wiki/File:Code_Civil_1804.png.',
  'Русский перевод ст. 11 Code civil — по изд.: Международное частное право: Иностранное законодательство / предисл. А. Л. Маковского; сост. и науч. ред. А. Н. Жильцов, А. И. Муранов. М.: Статут, 2000. С. 592–601. Ст. 7, 8, 13 — перевод учебника. Перевод И. С. Перетерского (М., 1941) выполнен по тексту с изменениями до 1939 г. и для первоначальной редакции 1804 г. не использовался.',
  'Свод законов Российской империи. Т. X. Свод законов гражданских и межевых. Ч. 1: Законы гражданские. СПб.: Тип. II Отделения Собственной Е. И. В. Канцелярии, 1832. Титульный лист и «Содержание Свода законов гражданских» — скан экземпляра Австрийской национальной библиотеки (Google Books), Wikimedia Commons.'
], true);
h(3, 'Действующее законодательство');
list([
  'Гражданский кодекс Российской Федерации (часть первая) от 30.11.1994 № 51-ФЗ: ст. 2 (п. 1 в ред. Федерального закона от 26.07.2017 № 199-ФЗ; п. 2), ст. 17, п. 1 ст. 21; оглавление разделов I–VII частей первой — четвёртой; названия глав 2, 3 и 8, ст. 152. Текст сверен по системе «Гарант» (base.garant.ru), декабрь 2026 г.',
  'Конституция Российской Федерации: оглавление глав 1–9. Сверено по системе «Гарант», декабрь 2026 г.'
], true);
h(3, 'Материалы курса');
list([
  'Авдеенков А. Гражданское право. Лекция 1.1 «Почему гражданское право называется гражданским?»: сценарий, презентация (слайды 2–10), видеозапись (YouTube, L2auzTZSPM8).'
], true);
h(3, 'Изображения');
list(Object.keys(media).map((k) => { const m = media[k]; return m.caption.replace(/\*/g, '') + ' — ' + m.credit + ' · ' + m.license + (m.sourceUrl ? ' · ' + m.sourceUrl : ''); }), false);
h(1, 'Научная литература');
p('В текущей редакции главы научная литература **не использовалась**: утверждения опираются на первоисточники, действующие акты и материалы курса. Места, где требуется опора на литературу, перечислены в реестре научных вопросов (CHAPTER-1-REGISTER.md).');

/* ============ Приложение: строки интерфейса ============ */
h(1, 'Приложение. Формулировки интерфейса главы');
p('Эти строки заданы в коде компонентов главы (prototypes/school/book), а не в данных. Ученик их видит; они тоже подлежат утверждению.', 'meta');
list([
  'Кнопки: «Сохранить гипотезу» · «Сопоставить с раскладкой курса» · «Сопоставить с комментарием автора» · «Обдумал(а) — показать» · «Сопоставить с версией автора» · «Ответил(а) устно — показать» · «Сопоставить с формулировкой автора» · «Сверить с источником» · «Показать всю таблицу» / «Скрыть таблицу» · «Сверить с текстом нормы».',
  'Подписи элементов (над заголовком): «Гипотеза» · «Возвращение к гипотезе» · «Сличение документов» · «Модель» · «Документ под лупой» · «Вспомните без подсказки» · «Объясните своими словами» · «Перенос».',
  'Подписи маргиналий: «Источник» · «Оговорка» · «Для олимпиады» · «В видеолекции» · «Термин» · «Вывод» · «Связь»; ссылка «▶ Открыть видеолекцию».',
  'Раскладка: «Ваш критерий» (по умолчанию) · «Разложено N из 12.» · «Гипотеза сохранена — вы вернётесь к ней в § 6.» · «Переложено: N.» · «Раскладки из пролога в этом браузере нет — разложите карточки сейчас.» · «было: …» · «у вас: …» · «Ваш критерий в прологе».',
  'Модель: «Шкала результатов — не «да или нет»» · «Ваш прогноз» · «— не выбрано —» · «Закономерность» · «Формулировка автора — для сопоставления, не эталон» · «Тот же вопрос в другие эпохи» · «Ограничения модели — прочитайте, прежде чем обобщать» · сообщения сверки (см. блок модели).',
  'Документ под лупой: «Этикетка экспоната» · «Что страница доказывает» · «Чего она не доказывает» · «Вопрос к документам» · «Колесо или щипок — масштаб · перетаскивание — перемещение · метки — пометки».',
  'Объяснение и перенос: «Версия автора — для сопоставления» · «Сопоставьте» · «Вернуться: …» · «Почему — со ссылкой на текст нормы» · «Разбор».',
  'Общие: «Ответ сохраняется только в этом браузере» · «Разделы главы» · «Чтение ≈ N мин».'
], false);
p('Общие подписи компонентов утверждённой системы (первоисточник, ловушка, норма, самопроверка, глоссарий, тезисы) взяты из гибридного прототипа без изменений.', 'meta');

/* ============ Markdown ============ */
function mdOut() {
  const out = [];
  let inBox = false;
  const push = (s) => { s.split('\n').forEach((l) => out.push(inBox ? (l ? '> ' + l : '>') : l)); };
  N.forEach((n) => {
    if (n.t === 'h') { if (inBox) { push('**' + n.text + '**'); push(''); } else { out.push('#'.repeat(n.level === 0 ? 1 : n.level + 1) + ' ' + n.text, ''); } return; }
    if (n.t === 'rule') { out.push('---', ''); return; }
    if (n.t === 'table') {
      const cell = (c) => String(c).replace(/\|/g, '\\|');
      if (n.caption) { push('**Таблица. ' + n.caption + '**'); push(''); }
      push('| ' + n.columns.map(cell).join(' | ') + ' |');
      push('|' + n.columns.map(() => '---').join('|') + '|');
      n.rows.forEach((r) => push('| ' + r.map(cell).join(' | ') + ' |'));
      push('');
      return;
    }
    if (n.t === 'box') {
      if (n.on) { inBox = true; push('**▣ Интерактивный элемент · ' + n.label + '**' + (n.title ? ' — «' + n.title + '»' : '')); push(''); }
      else { inBox = false; out.push(''); }
      return;
    }
    if (n.t === 'list') { n.items.forEach((it, i) => push((n.ordered ? (i + 1) + '. ' : '- ') + it)); push(''); return; }
    if (n.t === 'quote') { push('> ' + n.text + (n.cite ? '  \n> — ' + n.cite : '')); push(''); return; }
    if (n.t === 'margin') { push('> **На полях · ' + n.label + '.** ' + n.text + (n.extra ? ' *(' + n.extra + ')*' : '')); push(''); return; }
    if (n.t === 'p') {
      const s = n.style;
      if (s === 'ed') push('*⟨ред.⟩ ' + n.text.replace(/\*/g, '') + '*');
      else if (s === 'meta' || s === 'small') push('<small>' + n.text + '</small>');
      else if (s === 'lead') push('*' + n.text.replace(/(^|[^*])\*([^*]+)\*/g, '$1$2') + '*');
      else if (s === 'orig') push('> ' + n.text);
      else if (s === 'tr') push('> ' + n.text);
      else if (s === 'subtitle') push('**' + n.text + '**');
      else if (s === 'norm') push('> ' + n.text);
      else push(n.text);
      push('');
    }
  });
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}
const MD = mdOut();
fs.writeFileSync(path.join(OUT, 'CHAPTER-1-MANUSCRIPT.md'), MD);

/* ============ DOCX ============ */
const FONT = 'Times New Roman';
const VIOLET = '6046E0';
function runs(text, base) {
  const res = [];
  const re = /(\*\*([^*]+)\*\*|==([^=]+)==|\*([^*]+)\*)/g;
  let last = 0, m;
  const s = String(text);
  while ((m = re.exec(s))) {
    if (m.index > last) res.push(new D.TextRun(Object.assign({ text: s.slice(last, m.index) }, base)));
    if (m[2] !== undefined) res.push(...runs(m[2], Object.assign({}, base, { bold: true })));
    else if (m[3] !== undefined) res.push(new D.TextRun(Object.assign({ text: m[3], highlight: 'yellow' }, base)));
    else res.push(new D.TextRun(Object.assign({ text: m[4], italics: !(base && base.italics) }, base, { italics: !(base && base.italics) })));
    last = re.lastIndex;
  }
  if (last < s.length) res.push(new D.TextRun(Object.assign({ text: s.slice(last) }, base)));
  return res;
}
const BOX = { shading: { type: D.ShadingType.CLEAR, color: 'auto', fill: 'F1EEFB' }, border: { left: { style: D.BorderStyle.SINGLE, size: 18, color: VIOLET, space: 8 } }, indent: { left: 240, right: 120 } };
const children = [];
let box = false;
N.forEach((n) => {
  const inBox = box ? BOX : {};
  if (n.t === 'h') {
    if (box) { children.push(new D.Paragraph(Object.assign({ children: runs(n.text, { bold: true }), spacing: { before: 160, after: 80 }, keepNext: true }, inBox))); return; }
    const level = [D.HeadingLevel.TITLE, D.HeadingLevel.HEADING_1, D.HeadingLevel.HEADING_2, D.HeadingLevel.HEADING_3, D.HeadingLevel.HEADING_4][n.level];
    children.push(new D.Paragraph({ heading: level, children: runs(n.text), pageBreakBefore: n.level === 1 && children.length > 0 }));
    return;
  }
  if (n.t === 'table') {
    const W = 9354, k = n.columns.length;
    const widths = k === 2 ? [2800, W - 2800] : k === 3 ? [2400, 4954, 2000] : [1800].concat(Array(k - 1).fill(Math.floor((W - 1800) / (k - 1))));
    widths[k - 1] += W - widths.reduce((a, b) => a + b, 0);
    if (n.caption) children.push(new D.Paragraph({ keepNext: true, spacing: { before: 120, after: 80 }, children: [new D.TextRun({ text: 'Таблица. ' + n.caption, bold: true, size: 20, font: 'Arial', color: '4B4762' })] }));
    const mk = (text, head, i) => new D.TableCell({ width: { size: widths[i], type: D.WidthType.DXA }, shading: head ? { type: D.ShadingType.CLEAR, color: 'auto', fill: 'EFE9DC' } : undefined,
      margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: [new D.Paragraph({ children: runs(text, Object.assign({ size: 21 }, head || i === 0 ? { bold: true } : {})) })] });
    children.push(new D.Table({ width: { size: W, type: D.WidthType.DXA }, columnWidths: widths,
      rows: [new D.TableRow({ tableHeader: true, children: n.columns.map((c, i) => mk(c, true, i)) })].concat(n.rows.map((r) => new D.TableRow({ children: r.map((c, i) => mk(c, false, i)) }))) }));
    children.push(new D.Paragraph({ spacing: { after: 120 } }));
    return;
  }
  if (n.t === 'rule') { children.push(new D.Paragraph({ border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: 'BBBBBB', space: 4 } }, spacing: { after: 200 } })); return; }
  if (n.t === 'box') {
    if (n.on) {
      box = true;
      children.push(new D.Paragraph(Object.assign({}, BOX, { keepNext: true, spacing: { before: 240, after: 120 }, children: [new D.TextRun({ text: '▣ ИНТЕРАКТИВНЫЙ ЭЛЕМЕНТ · ' + n.label.toUpperCase(), bold: true, size: 18, color: VIOLET, font: 'Arial' })].concat(n.title ? [new D.TextRun({ break: 1, text: '«' + n.title + '»', bold: true, size: 26 })] : []) })));
    } else { box = false; children.push(new D.Paragraph({ spacing: { after: 120 } })); }
    return;
  }
  if (n.t === 'list') {
    n.items.forEach((it) => children.push(new D.Paragraph(Object.assign({ numbering: { reference: n.ordered ? 'num' : 'bul', level: 0, instance: n.ordered ? (children.length) : 0 }, children: runs(it), spacing: { after: 60 } }, box ? { shading: BOX.shading, border: BOX.border } : {}))));
    return;
  }
  if (n.t === 'quote') {
    children.push(new D.Paragraph(Object.assign({ indent: { left: 720 }, children: runs(n.text, { italics: true }) }, box ? { shading: BOX.shading } : {})));
    if (n.cite) children.push(new D.Paragraph({ indent: { left: 720 }, alignment: D.AlignmentType.LEFT, children: [new D.TextRun({ text: '— ' + n.cite, size: 20, color: '555555' })] }));
    return;
  }
  if (n.t === 'margin') {
    children.push(new D.Paragraph(Object.assign({ indent: { left: 360 }, border: { left: { style: D.BorderStyle.SINGLE, size: 8, color: 'B4532A', space: 8 } }, spacing: { after: 120 },
      children: [new D.TextRun({ text: 'На полях · ' + n.label + '. ', bold: true, size: 20, font: 'Arial', color: '6F6A86' })].concat(runs(n.text, { size: 21 })).concat(n.extra ? [new D.TextRun({ text: ' (' + n.extra + ')', size: 18, color: '9A5B00', italics: true })] : []) }, box ? { shading: BOX.shading } : {})));
    return;
  }
  if (n.t === 'p') {
    const s = n.style;
    let base = {};
    let extra = {};
    if (s === 'ed') { base = { size: 18, color: '9A5B00', italics: true, font: 'Arial' }; }
    else if (s === 'meta' || s === 'small') base = { size: 19, color: '555555', font: 'Arial' };
    else if (s === 'lead') base = { italics: true };
    else if (s === 'subtitle') base = { size: 28, color: '4B4762' };
    else if (s === 'orig') { base = { italics: true, color: '5B4A2E' }; extra = { indent: { left: box ? 600 : 720 } }; }
    else if (s === 'tr' || s === 'norm') extra = { indent: { left: box ? 600 : 720 } };
    children.push(new D.Paragraph(Object.assign({ children: runs(s === 'ed' ? '⟨ред.⟩ ' + n.text.replace(/\*/g, '') : n.text, base), spacing: { after: 120 } }, box ? BOX : {}, extra)));
  }
});

const doc = new D.Document({
  creator: chapter.byline,
  title: chapter.title + ' — рукопись',
  styles: {
    default: { document: { run: { font: FONT, size: 24 }, paragraph: { spacing: { line: 300 } } } },
    paragraphStyles: [
      { id: 'Title', name: 'Title', basedOn: 'Normal', run: { font: FONT, size: 52, bold: true }, paragraph: { spacing: { before: 0, after: 120 }, keepNext: true } },
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', run: { font: FONT, size: 36, bold: true }, paragraph: { spacing: { before: 240, after: 160 }, keepNext: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', run: { font: FONT, size: 30, bold: true }, paragraph: { spacing: { before: 280, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', run: { font: FONT, size: 26, bold: true, italics: true }, paragraph: { spacing: { before: 240, after: 100 }, keepNext: true, outlineLevel: 2 } },
      { id: 'Heading4', name: 'Heading 4', basedOn: 'Normal', next: 'Normal', run: { font: 'Arial', size: 21, bold: true, color: VIOLET }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 3 } }
    ]
  },
  numbering: { config: [
    { reference: 'bul', levels: [{ level: 0, format: D.LevelFormat.BULLET, text: '–', alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
    { reference: 'num', levels: [{ level: 0, format: D.LevelFormat.DECIMAL, text: '%1.', alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] }
  ] },
  sections: [{
    properties: { page: { margin: { top: 1134, bottom: 1134, left: 1418, right: 1134 } } },
    footers: { default: new D.Footer({ children: [new D.Paragraph({ alignment: D.AlignmentType.CENTER, children: [new D.TextRun({ text: 'Глава 1 «Чьё это право?» — рукопись для редакции · ', size: 16, color: '888888' }), new D.TextRun({ children: [D.PageNumber.CURRENT], size: 16, color: '888888' })] })] }) },
    children
  }]
});

/* ============ Проверка полноты ============ */
const strings = [];
(function walk(x, key) {
  if (typeof x === 'string') { if (!['id', 'type', 'status', 'kind', 'media', 'ref', 'persona', 'action', 'epoch', 'result', 'phase', 'mode', 'href', 'url', 'lang', 'variant', 'outcomes', 'block', 'space', 'course', 'verdict', 'back', 'cards'].includes(key)) strings.push(x); return; }
  if (Array.isArray(x)) return x.forEach((y) => walk(y, key));
  if (x && typeof x === 'object') Object.keys(x).forEach((k) => { if (!['review', 'passports', 'links', 'art'].includes(k)) walk(x[k], k); });
})(chapter.blocks, '');
const flat = MD.replace(/\n>\s?/g, '\n').replace(/\*/g, '').replace(/\s+/g, ' ');
const missing = [];
strings.forEach((s) => s.split(/\n\s*\n|\n/).forEach((part) => {
  const t = part.replace(/^\s*(-|\d+\.)\s+/, '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  if (t.length > 3 && !flat.includes(t)) missing.push(t.slice(0, 90));
}));
const ids = new Set(chapter.blocks.map((b) => b.id));
const pass = Object.keys(passports).every((k) => ids.has(k));
if (missing.length || !pass) { console.error('Не попали в рукопись:\n  ' + missing.join('\n  ')); process.exit(1); }

D.Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(path.join(OUT, 'CHAPTER-1-MANUSCRIPT.docx'), buf);
  console.log('Рукопись: ' + path.relative(process.cwd(), OUT) + ' · строк текста главы проверено: ' + strings.length + ', все на месте');
});
