'use strict';
/*
 * Собирает HTML-страницы прототипа из общих шаблонов шапки и подвала.
 * node proposals/design-system/tools/build-pages.js
 * Так же предлагается собирать единую шапку и подвал на сайте: scripts/build-learn.js уже
 * генерирует страницы учебника; index.html и olympiad.html получат шапку из того же шаблона.
 */
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, '..');
const R = '../../';

const FAVICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%236046E0'/%3E%3Ctext x='16' y='22' font-family='Arial' font-size='14' font-weight='700' fill='%23D4E12F' text-anchor='middle'%3EАА%3C/text%3E%3C/svg%3E";

const DATA_SCRIPTS = [
  'js/registry.js', 'js/scoring.js',
  'data/tasks/society/general.js', 'data/tasks/society/activity.js', 'data/tasks/society/cognition.js', 'data/tasks/society/science.js',
  'data/tasks/society/scientific-cognition.js', 'data/tasks/society/scientific-cognition-2.js', 'data/tasks/society/society-system.js',
  'data/tasks/society/society-types.js', 'data/tasks/society/society-types-training.js', 'data/tasks/economy/introduction.js',
  'data/tasks/economy/general.js', 'data/tasks/social/stratification.js', 'data/tasks/social/mobility.js', 'data/tasks/social/family.js',
  'data/tasks/social/family-2.js', 'data/tasks/politics/general.js', 'data/tasks/law/general.js', 'data/practicums.js'
];

const THEME_ICONS = `<svg data-icon="auto" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/></svg><svg data-icon="light" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><svg data-icon="dark" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" fill="currentColor"/></svg>`;

function brand(extra = '') {
  return `<a class="aa-brand" href="${R}courses/index.html" aria-label="Андрей Авдеенков — Философия и социальные науки: главная школы"${extra}>
        <span class="aa-brand__logo" aria-hidden="true">АА</span>
        <span class="aa-brand__text"><span class="aa-brand__title">Андрей Авдеенков</span><span class="aa-brand__subtitle">Философия и социальные науки</span></span>
      </a>`;
}
const SECTIONS = [['courses', 'Курсы', 'courses/index.html'], ['ege', 'ЕГЭ', 'index.html'], ['olymp', 'Олимпиады', 'olympiad.html']];
function nav(active, cls) {
  return SECTIONS.map(([id, title, href]) => `<a class="${cls}" href="${R}${href}"${id === active ? ' aria-current="page"' : ''}>${title}</a>`).join('\n        ');
}

function page({ file, title, active, body, scripts = true, work = false, tone = 'showcase' }) {
  const html = `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex">
  <title>${title} — прототип дизайн-системы</title>
  <meta name="theme-color" content="#6046E0">
  <link rel="icon" href="${FAVICON}">
  <link rel="preload" href="${R}assets/fonts/manrope-cyrillic-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="css/tokens.css">
  <link rel="stylesheet" href="css/shell.css">
  <link rel="stylesheet" href="css/components.css">
  <script src="js/shell.js"></script>
</head>
<body data-aa-tone="${tone}">
  <a class="aa-skip" href="#main">Перейти к содержанию</a>
  <!-- Единая шапка: одна разметка для всех направлений; меняется только aria-current -->
  <header class="aa-header">
    <div class="aa-header__inner">
      ${brand()}
      <nav class="aa-nav" aria-label="Направления">
        ${nav(active, 'aa-nav__link')}
      </nav>
      <button type="button" class="aa-iconbtn aa-theme" data-mode="auto" aria-label="Тема оформления">${THEME_ICONS}</button>
    </div>
  </header>
  <main class="${work ? 'aa-work' : 'aa-page'}" id="main" tabindex="-1">
${body}
  </main>
  <!-- Единый подвал -->
  <footer class="aa-footer">
    <div class="aa-footer__inner">
      <div class="aa-footer__brand">
        ${brand()}
        <p class="aa-footer__about">Авторская школа философии и социальных наук: курсы, видеолекции, интерактивные учебники, лаборатории, практикумы ЕГЭ и олимпиад.</p>
      </div>
      <div>
        <p class="aa-footer__title">Направления</p>
        <ul class="aa-footer__list">
          ${SECTIONS.map(([id, t, h]) => `<li><a href="${R}${h}"${id === active ? ' aria-current="page"' : ''}>${t}</a></li>`).join('\n          ')}
        </ul>
      </div>
      <div>
        <p class="aa-footer__title">Курсы</p>
        <ul class="aa-footer__list">
          <li><a href="${R}economics/index.html">Экономика</a></li>
          <li><a href="${R}economics/glossary/index.html">Глоссарий</a></li>
        </ul>
      </div>
      <div class="aa-footer__bottom"><span>© 2026 Андрей Авдеенков</span><span>Прототип дизайн-системы · не опубликован</span></div>
    </div>
  </footer>
${scripts ? DATA_SCRIPTS.map((s) => `  <script src="${R}${s}"></script>`).join('\n') + '\n  <script src="js/proto.js"></script>\n' : ''}</body>
</html>
`;
  fs.writeFileSync(path.join(dir, file), html);
  console.log('записан', file);
}

// ---------------- A. Каталог практикумов ЕГЭ ----------------
page({
  file: 'prototype-a.html', title: 'A · Каталог практикумов ЕГЭ', active: 'ege', body: `    <div id="proto-a">
      <section class="aa-cover" aria-labelledby="a-title">
        <nav aria-label="Вы здесь"><ol class="aa-crumbs aa-cover__crumbs"><li><a href="${R}courses/index.html">Школа</a></li><li><span aria-current="page">ЕГЭ</span></li></ol></nav>
        <p class="aa-kicker aa-cover__kicker"><span class="aa-sticker aa-sticker--violet">ЕГЭ · Обществознание</span> Экзаменационные практикумы</p>
        <h1 class="aa-cover__title" id="a-title">От знаний — к <span class="aa-accent">практике</span></h1>
        <p class="aa-cover__lead">Практикумы по обществознанию в формате ЕГЭ: автоматическая проверка, баллы по правилам экзамена и подробный разбор каждого ответа.</p>
        <div class="aa-cover__stickers"><span class="aa-sticker">Баллы по правилам ЕГЭ</span><span class="aa-sticker aa-sticker--paper">Разбор каждого ответа</span></div>
        <img class="aa-cover__art" src="${R}assets/learn/icons/practicum.svg" alt="" width="150" height="150">
      </section>

      <section class="aa-band" aria-labelledby="a-step1">
        <h2 class="aa-step aa-step--band" id="a-step1"><span class="aa-num">1</span><span>Выберите <span class="aa-accent">раздел</span></span></h2>
        <div class="aa-choices" id="a-sections" role="radiogroup" aria-labelledby="a-step1"></div>
      </section>

      <div class="aa-catalog aa-band">
        <div>
          <section aria-labelledby="a-step2">
            <h2 class="aa-step aa-step--band" id="a-step2"><span class="aa-num">2</span><span>Выберите <span class="aa-accent">тему</span></span></h2>
            <div class="aa-topics" id="a-topics" role="radiogroup" aria-labelledby="a-step2"></div>
          </section>
          <section class="aa-band" aria-labelledby="a-practicum-title">
            <h2 class="aa-step aa-step--band"><span class="aa-num">3</span><span>Практи<span class="aa-accent">кумы</span></span></h2>
            <p class="aa-band__lead" id="a-practicum-title" style="margin:-8px 0 18px">Практикумы</p>
            <div class="aa-pcards" id="a-cards"></div>
          </section>
        </div>
        <aside class="aa-catalog__aside" aria-label="К практикуму">
          <section class="aa-materials" aria-labelledby="a-mat">
            <p class="aa-kicker">Материалы темы</p>
            <h2 class="aa-materials__title" id="a-mat" style="margin-top:6px">Введение <span class="aa-accent">в экономику</span></h2>
            <p class="aa-materials__lead">Повторите теорию перед практикумом или вернитесь к ней после разбора ошибок.</p>
            <!-- Только опубликованные ресурсы темы (content/economics/introduction/topic.yaml): черновики и запланированное не показываются -->
            <ul class="aa-materials__list">
              <li><a class="aa-materials__link" href="${R}economics/introduction/video/index.html"><img class="aa-materials__icon" src="${R}assets/learn/icons/video.svg" alt="" width="40" height="40"><span>Видеолекция<small>«Что такое экономика?»</small></span><span class="aa-materials__go" aria-hidden="true">→</span></a></li>
              <li><a class="aa-materials__link" href="${R}economics/introduction/book/why-choose/index.html"><img class="aa-materials__icon" src="${R}assets/learn/icons/book.svg" alt="" width="40" height="40"><span>Интерактивный учебник<small>Опубликовано: § 0 и § 1</small></span><span class="aa-materials__go" aria-hidden="true">→</span></a></li>
              <li><a class="aa-materials__link" href="${R}assets/media/econ-intro/econ-intro-workbook.pdf"><img class="aa-materials__icon" src="${R}assets/learn/icons/diary.svg" alt="" width="40" height="40"><span>Рабочий конспект<small>PDF для печати</small></span><span class="aa-materials__go" aria-hidden="true">→</span></a></li>
              <li><a class="aa-materials__link" href="${R}economics/introduction/labs/choice/index.html"><img class="aa-materials__icon" src="${R}assets/learn/icons/lab.svg" alt="" width="40" height="40"><span>Лаборатория<small>«Цена выбора»</small></span><span class="aa-materials__go" aria-hidden="true">→</span></a></li>
            </ul>
          </section>
          <details class="aa-disclosure">
            <summary>Как начисляются баллы</summary>
            <div class="aa-disclosure__body">
              <ul>
                <li><strong>2 балла</strong> — ответ полностью совпадает с правильным.</li>
                <li><strong>1 балл</strong> — ровно одна ошибка: одна цифра заменена другой, пропущено одно верное суждение или выбрано одно лишнее.</li>
                <li><strong>0 баллов</strong> — две ошибки и больше.</li>
              </ul>
              <p class="aa-muted">«Два термина, выпадающих из ряда» — 1 балл, только если обе позиции указаны верно.</p>
            </div>
          </details>
        </aside>
      </div>

      <section class="aa-demo" aria-labelledby="a-states-title">
        <p class="aa-kicker"><span class="aa-sticker aa-sticker--paper aa-sticker--flat">Только для согласования</span></p>
        <h2 class="aa-band__title" id="a-states-title" style="margin-top:14px">Состояния <span class="aa-accent">карточки практикума</span></h2>
        <p class="aa-demo__note">На сайте этого блока нет: в шаге 3 показывается одна карточка — с фактическим состоянием практикума у ученика (новый, начат или завершён). Цифры — сценарий автотеста «Введение в экономику»: 7 заданий из 15; итог 19 из 27.</p>
        <div class="aa-pcards" id="a-states" style="margin-top:26px"></div>
      </section>
    </div>`
});

// ---------------- B. Экран выполнения задания ----------------
page({
  file: 'prototype-b.html', title: 'B · Выполнение задания', active: 'ege', work: true, tone: 'focus', body: `    <div id="proto-b">
      <div class="aa-runhead">
        <div class="aa-runhead__titles">
          <ol class="aa-crumbs" aria-label="Вы здесь"><li><a href="prototype-a.html">ЕГЭ</a></li><li>Экономика</li><li><span aria-current="page">Практикум № 1</span></li></ol>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><span class="aa-sticker aa-sticker--violet">Практикум № 1</span><h1 class="aa-runhead__title" id="b-title">Тема</h1></div>
        </div>
        <div class="aa-runhead__actions">
          <a class="aa-btn aa-btn--sm aa-btn--quiet" href="${R}economics/introduction/index.html" target="_blank" rel="noopener">Материалы темы <span aria-hidden="true">↗</span></a>
          <button type="button" class="aa-btn aa-btn--sm aa-btn--quiet">Прервать</button>
        </div>
      </div>

      <div class="aa-progress">
        <div class="aa-progress__row">
          <p class="aa-progress__label" id="b-label"></p>
          <p class="aa-score" id="b-score"></p>
        </div>
        <div class="aa-bar" id="b-bar" role="progressbar" aria-label="Прогресс" aria-valuemin="0"><div class="aa-bar__fill"></div></div>
        <nav aria-label="Задания практикума"><ol class="aa-tasknav" id="b-nav"></ol></nav>
      </div>

      <article class="aa-task" aria-labelledby="b-question">
        <div class="aa-task__meta"><span class="aa-chip" id="b-chip"></span><span class="aa-chip aa-chip--violet" id="b-kim"></span></div>
        <h2 class="aa-task__question" id="b-question"></h2>
        <p class="aa-task__hint" id="b-hint"></p>
        <div id="b-after"></div>
        <ol class="aa-options" id="b-options"></ol>
        <div class="aa-notes" id="b-notes"></div>
        <div class="aa-task__actions">
          <button type="button" class="aa-btn aa-btn--ghost aa-btn--lg">← Назад</button>
          <span class="aa-task__spacer"></span>
          <button type="button" class="aa-btn aa-btn--primary aa-btn--lg" id="b-submit">Ответить</button>
          <button type="button" class="aa-btn aa-btn--primary aa-btn--lg" id="b-next">Следующее задание →</button>
        </div>
        <p class="aa-kbd" id="b-kbd" aria-hidden="true">Клавиши <kbd>1</kbd>–<kbd>9</kbd> отмечают суждения, <kbd>Enter</kbd> — ответить / дальше, <kbd>←</kbd> <kbd>→</kbd> — к выполненным заданиям</p>
      </article>
    </div>`
});

// ---------------- C. Итоги практикума ----------------
page({
  file: 'prototype-c.html', title: 'C · Результаты практикума', active: 'ege', body: `    <div id="proto-c">
      <section class="aa-cover" aria-labelledby="c-title">
        <div class="aa-result">
          <div class="aa-ring" id="c-ring" aria-hidden="true"><span class="aa-ring__value" id="c-pct">0%<small>результат</small></span></div>
          <div>
            <p class="aa-kicker"><span class="aa-sticker aa-sticker--ink">Практикум завершён</span> <span id="c-context"></span></p>
            <h1 class="visually-hidden" id="c-title">Результаты практикума</h1>
            <p class="aa-result__score" id="c-score"></p>
            <p class="aa-result__message" id="c-message"></p>
            <p class="aa-result__fixed">Результат зафиксирован 15.12 в 20:57 · одна попытка</p>
            <div class="aa-tiles">
              <div class="aa-tile aa-tile--full"><p class="aa-tile__value" id="c-full">0</p><p class="aa-tile__label">полностью верно</p></div>
              <div class="aa-tile aa-tile--partial"><p class="aa-tile__value" id="c-partial">0</p><p class="aa-tile__label">частично верно</p></div>
              <div class="aa-tile aa-tile--none"><p class="aa-tile__value" id="c-none">0</p><p class="aa-tile__label">без баллов</p></div>
            </div>
          </div>
        </div>
        <div class="aa-map" id="c-map" aria-label="Задания практикума по результату"></div>
      </section>

      <section class="aa-band aa-materials" aria-labelledby="c-mat" style="display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:16px;align-items:center">
        <img src="${R}assets/learn/icons/book.svg" alt="" width="56" height="56">
        <div>
          <h2 class="aa-materials__title" id="c-mat">Вернуться <span class="aa-accent">к материалам</span></h2>
          <p class="aa-materials__lead">Перечитайте разборы ниже, а затем повторите тему: видеолекция, интерактивный учебник, рабочий конспект.</p>
        </div>
        <a class="aa-btn aa-btn--primary" href="${R}economics/introduction/index.html">К теме «Введение в экономику» →</a>
      </section>

      <section class="aa-band" aria-labelledby="c-review">
        <div class="aa-reviewhead">
          <h2 class="aa-band__title" id="c-review">Разбор <span class="aa-accent">заданий</span></h2>
          <div class="aa-seg" role="radiogroup" aria-label="Какие задания показать">
            <label class="aa-seg__item"><input type="radio" name="c-filter" value="all"><span id="c-all-label">Все задания</span></label>
            <label class="aa-seg__item"><input type="radio" name="c-filter" value="mistakes" checked><span id="c-mis-label">Только с ошибками</span></label>
          </div>
          <button type="button" class="aa-btn aa-btn--sm aa-btn--quiet" id="c-expand">Развернуть все</button>
        </div>
        <ol class="aa-reviewlist" id="c-list"></ol>
      </section>
      <div class="aa-result__actions" style="justify-content:center;margin-top:32px">
        <a class="aa-btn aa-btn--ghost aa-btn--lg" href="prototype-a.html">К выбору практикума</a>
      </div>
    </div>`
});

// ---------------- Витрина: палитра, типографика, компоненты ----------------
const SW = [
  ['Кремовый фон', '--aa-cream', '#F5F1E6'], ['Бумага', '--aa-paper', '#FFFDF8'], ['Чернила', '--aa-ink', '#29213D'], ['Второстепенный текст', '--aa-ink-2', '#5C556B'],
  ['Фирменный фиолетовый', '--aa-violet', '#6046E0'], ['Фиолетовый глубокий', '--aa-violet-deep', '#4F2BEA'], ['Фиолетовый мягкий', '--aa-violet-soft', '#ECE8FB'], ['Лаванда', '--aa-lav', '#E4DEF2'],
  ['Лайм', '--aa-lime', '#D4E12F'], ['Лайм мягкий', '--aa-lime-soft', '#F2F5C9'], ['Рамка', '--aa-line', '#DCD6C8'], ['Ночь (тёмная тема)', '--aa-night', '#17131F']
];
const PED = [['Верно / полный балл', 'right'], ['Частично / пропущен верный', 'warn'], ['Ошибка / 0 баллов', 'wrong']];
page({
  file: 'index.html', title: 'Дизайн-система', active: 'courses', scripts: false, body: `    <section class="aa-cover">
      <p class="aa-kicker"><span class="aa-sticker aa-sticker--ink">Прототип</span> Дизайн-система · этап согласования</p>
      <h1 class="aa-cover__title">Единый <span class="aa-accent">стиль</span> школы</h1>
      <p class="aa-cover__lead">Визуальный язык учебника «Введение в экономику», распространённый на тренажёр ЕГЭ и олимпиады.</p>
      <img class="aa-cover__art" src="${R}assets/learn/icons/idea.svg" alt="" width="150" height="150">
    </section>
    <section class="aa-band"><h2 class="aa-band__title">Прото<span class="aa-accent">типы</span></h2>
      <div class="aa-protos" style="margin-top:16px">
        <a class="aa-proto" href="prototype-a.html"><span class="aa-sticker">A</span><b>Каталог практикумов ЕГЭ</b><span>Раздел, тема, карточка практикума в трёх состояниях, материалы темы.</span></a>
        <a class="aa-proto" href="prototype-b.html"><span class="aa-sticker aa-sticker--violet">B</span><b>Выполнение задания</b><span>Два состояния: до проверки и после неё (prototype-b.html?state=after) с подробным разбором.</span></a>
        <a class="aa-proto" href="prototype-c.html"><span class="aa-sticker aa-sticker--ink">C</span><b>Результаты практикума</b><span>Итог, визуализация, фильтр «Только с ошибками», раскрытие разборов.</span></a>
      </div>
    </section>
    <section class="aa-band"><h2 class="aa-band__title">Пали<span class="aa-accent">тра</span></h2>
      <p class="aa-band__lead">Значения взяты из css/learn.css. Лайм — только заливка под тёмным текстом, не цвет текста.</p>
      <div class="aa-swatches" style="margin-top:16px">
        ${SW.map(([n, v, h]) => `<div class="aa-swatch"><div class="aa-swatch__color" style="background:var(${v})"></div><div class="aa-swatch__meta"><b>${n}</b><code>${v} · ${h}</code></div></div>`).join('\n        ')}
      </div>
      <h3 class="aa-step" style="margin-top:28px">Педагогические обозначения</h3>
      <div class="aa-swatches">
        ${PED.map(([n, k]) => `<div class="aa-swatch"><div class="aa-swatch__color" style="background:var(--${k}-bg);border-left:8px solid var(--${k})"></div><div class="aa-swatch__meta"><b>${n}</b><code>--${k} / --${k}-bg / --${k}-line</code></div></div>`).join('\n        ')}
      </div>
      <div class="aa-legend" style="margin-top:14px"><span class="aa-tag aa-tag--hit"><span class="aa-tag__icon">✓</span>Выбрано верно</span><span class="aa-tag aa-tag--wrong"><span class="aa-tag__icon">✕</span>Выбрано ошибочно</span><span class="aa-tag aa-tag--missed"><span class="aa-tag__icon">!</span>Пропущен верный вариант</span><span class="aa-tag aa-tag--skip"><span class="aa-tag__icon">–</span>Верно не выбрано</span></div>
    </section>
    <section class="aa-band"><h2 class="aa-band__title">Типо<span class="aa-accent">графика</span></h2>
      <div class="aa-specimen" style="margin-top:16px">
        <div class="aa-specimen__row"><code>Обложка · 800 · ПРОПИСНЫЕ<br>clamp(34–64px)</code><p style="font:800 var(--fs-display)/1 var(--font-ui);text-transform:uppercase;letter-spacing:-.02em">Выбор <span class="aa-accent">и цена</span></p></div>
        <div class="aa-specimen__row"><code>Полоса · 800 · ПРОПИСНЫЕ<br>clamp(21–28px)</code><p class="aa-band__title">О чём <span class="aa-accent">эта тема</span></p></div>
        <div class="aa-specimen__row"><code>Формулировка задания<br>800 · clamp(19–22px)</code><p class="aa-task__question">Выберите верные суждения о факторах производства и факторных доходах.</p></div>
        <div class="aa-specimen__row"><code>Текст · 500 · 17/1.6</code><p>Каждый день вы делаете десятки выборов: на что потратить вечер, стоит ли брать подработку, купить вещь сейчас или подождать скидки.</p></div>
        <div class="aa-specimen__row"><code>Надзаголовок · 800<br>12.5px · разрядка .08em</code><p class="aa-kicker">Экономика · тема 1</p></div>
        <div class="aa-specimen__row"><code>Рукописный акцент<br>Caveat 600</code><p class="aa-hand">а за каждым выбором — цена</p></div>
      </div>
    </section>
    <section class="aa-band"><h2 class="aa-band__title">Компо<span class="aa-accent">ненты</span></h2>
      <div class="aa-specimen" style="margin-top:16px">
        <div class="aa-specimen__row"><code>Кнопки</code><div class="aa-demo-row"><button class="aa-btn aa-btn--primary aa-btn--lg">Начать практикум</button><button class="aa-btn aa-btn--ghost aa-btn--lg">← Назад</button><button class="aa-btn aa-btn--sm aa-btn--quiet">Развернуть все</button><button class="aa-btn aa-btn--primary" disabled>Ответить</button></div></div>
        <div class="aa-specimen__row"><code>Стикеры</code><div class="aa-demo-row"><span class="aa-sticker">Выбор</span><span class="aa-sticker aa-sticker--ink">Завершён</span><span class="aa-sticker aa-sticker--violet">ЕГЭ</span><span class="aa-sticker aa-sticker--paper">Ресурсы</span></div></div>
        <div class="aa-specimen__row"><code>Баллы и прогресс</code><div class="aa-demo-row"><span class="aa-score">Баллы <b>9</b> из 12</span><div class="aa-bar" style="width:220px"><div class="aa-bar__fill" style="width:47%"></div></div></div></div>
        <div class="aa-specimen__row"><code>Навигация по заданиям</code><ol class="aa-tasknav" style="margin:0"><li><span class="aa-tasknav__item is-full">1</span></li><li><span class="aa-tasknav__item is-partial">2</span></li><li><span class="aa-tasknav__item is-none">3</span></li><li><span class="aa-tasknav__item is-current">4</span></li><li><span class="aa-tasknav__item is-locked">5</span></li></ol></div>
      </div>
    </section>`
});
