/*
 * ПРОТОТИП: отрисовка трёх экранов на реальных данных проекта.
 * Источники (только чтение, ничего не изменяется): js/registry.js, js/scoring.js,
 * data/tasks/**, data/practicums.js. Баллы считает настоящая функция EGE.scoring.scoreTask.
 * Ответы ученика — тот же сценарий, что в tests/e2e/eco-intro.test.js (итог 19 из 27).
 * Прототип не пишет в localStorage ничего, кроме выбора темы (см. shell.js).
 */
(function () {
  'use strict';
  var EGE = window.EGE;
  var S = EGE.scoring;
  var ROOT = '../../';
  var ICONS = ROOT + 'assets/learn/icons/';
  var PRACTICUM_ID = 'ECO-INT-P01';
  var TOPIC_URL = ROOT + 'economics/introduction/index.html';

  /** Сценарий ответов из tests/e2e/eco-intro.test.js: номера суждений или номера вариантов по позициям А–Д. */
  var PLAN = [[4, 6], [2, 2, 3, 3, 2], [2, 2, 4, 1, 3], [1, 5], [1, 3, 1, 1, 2], [3], [1, 2, 1, 2, 2], [1, 2, 2, 3, 1],
    [2, 5], [1, 2, 3, 4], [2, 4, 5], [1, 3], [1, 3, 5], [1, 1, 2, 3, 4], [1, 2, 1, 2, 1]];
  /** Экран B: текущее задание № 6 (самые длинные формулировки практикума), ответ «2, 3» — замена одной цифры. */
  var B_INDEX = 5;
  var B_SELECTED = [2, 3];

  var SECTION_ICONS = { OBS: 'student', ECO: 'firm', SOC: 'family', POL: 'state', LAW: 'scales' };
  var TRUTH = { statements: ['Верное суждение', 'Неверное суждение'], items: ['Подходит', 'Не подходит'], 'exclude-two': ['Выпадает из общего ряда', 'Не выпадает из общего ряда'] };
  var ACTION = { hit: 'Выбрано верно', wrong: 'Выбрано ошибочно', missed: 'Пропущен верный вариант', skip: 'Верно не выбрано' };
  var ICON = { hit: '✓', wrong: '✕', missed: '!', skip: '–' };
  var PREFIXES = { true: ['Выпадает из общего ряда.', 'Выпадает.', 'Подходит.', 'Верно.', 'Верно:'], false: ['Не выпадает из общего ряда.', 'Не выпадает.', 'Не подходит.', 'Неверно.', 'Неверно:'] };
  var CAPTIONS = { 2: ['Две ошибки и больше', 'Одна ошибка', 'Ответ полностью верный'], 1: ['Ответ неверный', 'Ответ полностью верный'] };
  var HINTS = { multiple: 'Отметьте все верные суждения. Можно выбрать несколько вариантов.', 'exclude-two': 'Отметьте ровно два термина.', matching: 'К каждой позиции подберите номер из второго столбца.' };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function img(name, cls, size) {
    var i = el('img', cls); i.src = ICONS + name + '.svg'; i.alt = ''; i.width = size || 48; i.height = size || 48; i.decoding = 'async';
    return i;
  }
  function upper(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function type(task) { return S.getTaskType(task); }
  function truthKind(task) { return type(task) === 'exclude-two' ? 'exclude-two' : task.choiceOf === 'items' ? 'items' : 'statements'; }
  function explanation(st) {
    var text = st.explanation || '';
    var p = PREFIXES[!!st.correct];
    for (var i = 0; i < p.length; i++) if (text.indexOf(p[i] + ' ') === 0) { var r = text.slice(p[i].length).trim(); return r ? upper(r) : text; }
    return text;
  }
  function matchExplanation(task, item) {
    var text = item.explanation || '';
    var prefix = item.match + ' — ' + task.options[item.match - 1];
    var m = text.indexOf(prefix) === 0 ? text.slice(prefix.length).match(/^[.:]\s+(.+)$/) : null;
    return m ? upper(m[1]) : text;
  }
  function letter(i) { return S.letter(i + 1); }

  // ----- Попытка по сценарию -----
  var practicum = EGE.getPracticum(PRACTICUM_ID);
  var tasks = EGE.getPracticumTasks(practicum);
  var maxTotal = EGE.getPracticumMaxScore(practicum);
  var answers = tasks.map(function (task, i) {
    var sel = PLAN[i];
    var pts = S.scoreTask(task, sel);
    var max = S.getMaxPoints(task);
    return { task: task, n: i + 1, selected: sel, points: pts, max: max, level: S.pointsLevel(pts, max), mistakes: S.countTaskMistakes(task, sel) };
  });
  function sum(list, key) { return list.reduce(function (a, x) { return a + x[key]; }, 0); }
  var topic = EGE.getTopic(practicum.topic);
  var section = EGE.getSection(tasks[0].section);

  function tag(status, label) {
    var t = el('span', 'aa-tag aa-tag--' + status);
    var i = el('span', 'aa-tag__icon', ICON[status]); i.setAttribute('aria-hidden', 'true');
    t.appendChild(i); t.appendChild(document.createTextNode(label));
    return t;
  }
  function truthTag(text) { return el('span', 'aa-tag aa-tag--truth', text); }

  // ----- Варианты ответа -----
  function renderOptions(list, task, selected, review, opts) {
    opts = opts || {};
    list.textContent = '';
    var chosen = new Set(selected);
    var kind = truthKind(task);
    task.statements.forEach(function (st, i) {
      var n = i + 1;
      var li = el('li', 'aa-opt');
      var btn = el('button', 'aa-opt__btn'); btn.type = 'button';
      btn.appendChild(el('span', 'aa-opt__num', String(n)));
      btn.appendChild(el('span', 'aa-opt__text', st.text));
      var check = el('span', 'aa-opt__check'); check.setAttribute('aria-hidden', 'true');
      btn.appendChild(check);
      li.appendChild(btn);
      if (!review) {
        btn.setAttribute('aria-pressed', chosen.has(n) ? 'true' : 'false');
        if (chosen.has(n)) li.classList.add('is-selected');
        btn.addEventListener('click', function () {
          var on = li.classList.toggle('is-selected');
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
          if (opts.onToggle) opts.onToggle();
        });
      } else {
        var status = st.correct ? (chosen.has(n) ? 'hit' : 'missed') : (chosen.has(n) ? 'wrong' : 'skip');
        li.classList.add('is-reviewed', 'st-' + status);
        btn.disabled = true;
        var truth = TRUTH[kind][st.correct ? 0 : 1];
        btn.setAttribute('aria-label', n + '. ' + st.text + ' — ' + truth + '; ' + ACTION[status].toLowerCase());
        var body = el('div', 'aa-opt__body');
        var tags = el('div', 'aa-opt__tags');
        tags.appendChild(truthTag(truth)); tags.appendChild(tag(status, ACTION[status]));
        body.appendChild(tags);
        var content = body;
        if (status === 'skip' && opts.collapseSkip) {
          var det = el('details', 'aa-why');
          det.appendChild(el('summary', null, 'Почему вариант неверный'));
          body.appendChild(det); content = det;
        }
        if (st.explanation) content.appendChild(el('p', 'aa-opt__explanation', explanation(st)));
        if (st.mistake) {
          var m = el('p', 'aa-opt__mistake'); m.appendChild(el('b', null, 'Типичная ошибка: ')); m.appendChild(document.createTextNode(st.mistake));
          content.appendChild(m);
        }
        btn.appendChild(body);
      }
      list.appendChild(li);
    });
  }

  function renderMatching(box, task, selected) {
    box.textContent = '';
    task.items.forEach(function (item, r) {
      var ok = selected[r] === item.match;
      var row = el('div', 'aa-mrow ' + (ok ? 'st-ok' : 'st-bad'));
      row.appendChild(el('span', 'aa-mrow__letter', letter(r)));
      row.appendChild(el('p', 'aa-mrow__text', item.text));
      var res = el('div', 'aa-mrow__res');
      if (ok) res.appendChild(tag('hit', 'Верно: ' + item.match + ' — ' + task.options[item.match - 1]));
      else {
        res.appendChild(tag('wrong', 'Ваш ответ: ' + selected[r] + ' — ' + task.options[selected[r] - 1]));
        res.appendChild(truthTag('Правильно: ' + item.match + ' — ' + task.options[item.match - 1]));
      }
      row.appendChild(res);
      var exp = el('p', 'aa-opt__explanation', matchExplanation(task, item)); exp.style.gridColumn = '2';
      row.appendChild(exp);
      if (item.mistake && !ok) {
        var m = el('p', 'aa-opt__mistake'); m.style.gridColumn = '2';
        m.appendChild(el('b', null, 'Типичная ошибка: ')); m.appendChild(document.createTextNode(item.mistake));
        row.appendChild(m);
      }
      box.appendChild(row);
    });
  }

  function renderNotes(box, task) {
    box.textContent = '';
    function note(title, text, sticker, extra) {
      var d = el('div', 'aa-note' + (extra ? ' ' + extra : ''));
      d.appendChild(el('span', 'aa-sticker aa-sticker--flat ' + sticker, title));
      d.appendChild(el('p', 'aa-note__text', upper(text)));
      box.appendChild(d);
    }
    if (task.solution) note('Как решать', task.solution, '');
    if (type(task) === 'exclude-two' && task.commonFeature) note('Общий признак ряда', task.commonFeature, 'aa-sticker--violet');
    if (task.checks) note('Проверяемое знание', task.checks, 'aa-sticker--ink');
    if (task.typicalMistake) note('Типичная ошибка', task.typicalMistake, 'aa-sticker--paper', 'aa-note--mistake');
  }

  function answerText(task, sel) { return S.formatTaskAnswer(task, sel); }
  function correctText(task) { return S.formatTaskAnswer(task, S.getCorrect(task)); }

  function verdict(a) {
    var v = el('div', 'aa-verdict aa-verdict--' + a.level);
    var left = el('div');
    left.appendChild(el('span', 'aa-verdict__points', S.formatPointsOutOf(a.points, a.max)));
    left.appendChild(el('span', 'aa-verdict__caption', CAPTIONS[a.max][a.points]));
    v.appendChild(left);
    var right = el('div', 'aa-verdict__answers');
    var p1 = el('p'); p1.appendChild(document.createTextNode('Ваш ответ: ')); p1.appendChild(el('b', null, answerText(a.task, a.selected)));
    var p2 = el('p'); p2.appendChild(document.createTextNode('Правильный ответ: ')); p2.appendChild(el('b', null, correctText(a.task)));
    right.appendChild(p1); right.appendChild(p2);
    v.appendChild(right);
    v.appendChild(el('p', 'aa-verdict__locked', 'Ответ засчитан — изменить его нельзя.'));
    v.setAttribute('role', 'status');
    return v;
  }

  function legend() {
    var box = el('div', 'aa-legend'); box.setAttribute('aria-label', 'Обозначения');
    ['hit', 'wrong', 'missed', 'skip'].forEach(function (s) { box.appendChild(tag(s, ACTION[s])); });
    return box;
  }

  function isPhone() { return window.matchMedia('(max-width: 720px)').matches; }
  function fmtDate() { return '15.12 в 20:57'; }

  // =========================== A. Каталог ===========================
  function renderCatalog() {
    var root = document.getElementById('proto-a');
    if (!root) return;
    // Разделы
    var sections = document.getElementById('a-sections');
    var available = EGE.getAvailableSections().map(function (s) { return s.id; });
    EGE.sections.forEach(function (s) {
      var ready = available.indexOf(s.id) >= 0;
      var b = el('button', 'aa-choice' + (ready ? '' : ' is-soon')); b.type = 'button';
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', s.id === section.id ? 'true' : 'false');
      if (!ready) b.setAttribute('aria-disabled', 'true');
      var art = el('span', 'aa-choice__art'); art.appendChild(img(SECTION_ICONS[s.id] || 'book', 'aa-choice__icon', 62));
      b.appendChild(art);
      b.appendChild(el('span', 'aa-choice__mark', 'Выбран'));
      b.appendChild(el('span', 'aa-choice__title', s.title));
      var n = EGE.getAvailableTopics(s.id).length;
      b.appendChild(el('span', 'aa-choice__meta', ready ? n + ' ' + (n === 1 ? 'тема' : n < 5 ? 'темы' : 'тем') : 'В разработке'));
      sections.appendChild(b);
    });
    // Темы раздела
    var topics = document.getElementById('a-topics');
    EGE.getAvailableTopics(section.id).forEach(function (t) {
      var b = el('button', 'aa-topic'); b.type = 'button';
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', t.id === topic.id ? 'true' : 'false');
      b.appendChild(el('span', null, t.title));
      var k = EGE.getPublishedPracticums(t.id).length;
      b.appendChild(el('span', 'aa-topic__count', k + ' ' + (k === 1 ? 'практикум' : 'практикума')));
      topics.appendChild(b);
    });
    document.getElementById('a-practicum-title').textContent = 'Практикумы по теме «' + topic.title + '»';
    document.getElementById('a-cards').appendChild(practicumCard('new', true));
    var states = document.getElementById('a-states');
    ['new', 'progress', 'done'].forEach(function (s) { states.appendChild(practicumCard(s, false)); });
  }

  function practicumCard(state, target) {
    var c = el('article', 'aa-pcard' + (target ? ' is-target' : ''));
    c.dataset.state = state;
    if (state === 'progress') c.appendChild(el('span', 'aa-sticker aa-pcard__status', 'В процессе'));
    if (state === 'done') c.appendChild(el('span', 'aa-sticker aa-sticker--ink aa-pcard__status', 'Завершён'));
    var head = el('div', 'aa-pcard__head');
    head.appendChild(img('practicum', 'aa-pcard__icon', 52));
    var titles = el('div');
    titles.appendChild(el('p', 'aa-pcard__kicker', 'Экзаменационный практикум'));
    titles.appendChild(el('h3', 'aa-pcard__title', EGE.practicumTitle(practicum)));
    head.appendChild(titles);
    c.appendChild(head);

    var facts = el('div', 'aa-pcard__facts');
    [[tasks.length, 'заданий в формате ЕГЭ'], [maxTotal, 'максимум баллов']].forEach(function (f) {
      var d = el('div', 'aa-fact'); d.appendChild(el('span', 'aa-fact__value', String(f[0]))); d.appendChild(el('span', 'aa-fact__label', f[1])); facts.appendChild(d);
    });
    var actions = el('div');
    if (state === 'new') {
      c.appendChild(facts);
      c.appendChild(el('p', 'aa-pcard__note', 'Одна попытка. Прерваться и продолжить можно в любой момент.'));
      actions.appendChild(button('Начать практикум', 'aa-btn aa-btn--primary aa-btn--block aa-btn--lg'));
    } else if (state === 'progress') {
      var done = answers.slice(0, 7);
      var p = el('div', 'aa-pcard__progress');
      var bar = el('div', 'aa-bar'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', String(tasks.length)); bar.setAttribute('aria-valuenow', '7');
      var fill = el('div', 'aa-bar__fill'); fill.style.width = (7 / tasks.length * 100) + '%'; bar.appendChild(fill);
      p.appendChild(bar);
      var line = el('p', 'aa-pcard__line');
      line.innerHTML = 'Выполнено <b>7 из ' + tasks.length + '</b> · баллы <b>' + sum(done, 'points') + ' из ' + sum(done, 'max') + '</b>';
      p.appendChild(line);
      p.appendChild(el('p', 'aa-pcard__sub', 'Сохранено 15.12 в 20:41 · продолжить можно с того же задания'));
      c.appendChild(p);
      actions.appendChild(button('Продолжить', 'aa-btn aa-btn--primary aa-btn--block aa-btn--lg'));
    } else {
      var total = sum(answers, 'points');
      var pct = S.percent(total, maxTotal);
      var r = el('div', 'aa-pcard__result');
      var ring = el('div', 'aa-ring'); ring.style.cssText = '--p:' + pct + ';width:72px;height:72px;box-shadow:2px 2px 0 var(--ink)';
      var rv = el('span', 'aa-ring__value', pct + '%'); rv.style.fontSize = '17px';
      ring.appendChild(rv);
      ring.classList.add('aa-ring--sm');
      r.appendChild(ring);
      var txt = el('div');
      var l = el('p', 'aa-pcard__line'); l.innerHTML = 'Результат: <b>' + S.formatPointsOutOf(total, maxTotal) + '</b>';
      txt.appendChild(l); txt.appendChild(el('p', 'aa-pcard__sub', 'Завершён ' + fmtDate() + ' · одна попытка использована'));
      r.appendChild(txt);
      c.appendChild(r);
      actions.appendChild(button('Посмотреть результаты', 'aa-btn aa-btn--primary aa-btn--block aa-btn--lg'));
    }
    c.appendChild(actions);
    var learn = el('p', 'aa-pcard__learn');
    var a = el('a', 'aa-linkgo', 'Материалы темы: видеолекция, учебник, конспект →'); a.href = TOPIC_URL;
    learn.appendChild(a);
    c.appendChild(learn);
    return c;
  }
  function button(text, cls) { var b = el('button', cls, text); b.type = 'button'; return b; }

  // =========================== B. Задание ===========================
  function renderTask() {
    var root = document.getElementById('proto-b');
    if (!root) return;
    var state = new URLSearchParams(location.search).get('state') === 'after' ? 'after' : 'before';
    var cur = answers[B_INDEX].task;
    var curAnswer = { task: cur, n: B_INDEX + 1, selected: B_SELECTED, points: S.scoreTask(cur, B_SELECTED), max: S.getMaxPoints(cur) };
    curAnswer.level = S.pointsLevel(curAnswer.points, curAnswer.max);
    var before = answers.slice(0, B_INDEX);
    var done = state === 'after' ? before.concat([curAnswer]) : before;

    document.getElementById('b-title').textContent = topic.title;
    document.getElementById('b-label').innerHTML = 'Задание ' + (B_INDEX + 1) + ' из ' + tasks.length + ' <span>· выполнено ' + done.length + '</span>';
    document.getElementById('b-score').innerHTML = 'Баллы <b>' + sum(done, 'points') + '</b> из ' + sum(done, 'max');
    var bar = document.getElementById('b-bar');
    bar.setAttribute('aria-valuemax', String(tasks.length)); bar.setAttribute('aria-valuenow', String(done.length));
    bar.firstElementChild.style.width = (done.length / tasks.length * 100) + '%';

    var nav = document.getElementById('b-nav');
    tasks.forEach(function (t, i) {
      var li = el('li');
      var b = el('button', 'aa-tasknav__item', String(i + 1)); b.type = 'button';
      var a = i === B_INDEX ? (state === 'after' ? curAnswer : null) : (i < B_INDEX ? answers[i] : null);
      if (i === B_INDEX) { b.classList.add('is-current'); b.setAttribute('aria-current', 'step'); }
      else if (a) b.classList.add('is-' + a.level);
      else { b.classList.add('is-locked'); b.disabled = true; }
      b.setAttribute('aria-label', 'Задание ' + (i + 1) + (a ? ': ' + S.formatPointsOutOf(a.points, a.max) : i === B_INDEX ? ', текущее' : ', ещё не выполнено'));
      li.appendChild(b); nav.appendChild(li);
    });

    document.getElementById('b-chip').textContent = section.title + ' · ' + topic.title;
    document.getElementById('b-kim').textContent = 'Задание ЕГЭ № ' + cur.kimTask + ' · до ' + S.formatPointsOutOf(curAnswer.max, curAnswer.max).replace(/^\d+ из /, '');
    document.getElementById('b-question').textContent = cur.question;
    var hint = document.getElementById('b-hint');
    var list = document.getElementById('b-options');
    var submit = document.getElementById('b-submit');
    var next = document.getElementById('b-next');
    if (state === 'before') {
      hint.textContent = HINTS[type(cur)];
      renderOptions(list, cur, B_SELECTED, false, { onToggle: function () { submit.disabled = !list.querySelector('.is-selected'); } });
      next.hidden = true;
    } else {
      hint.hidden = true;
      var head = document.getElementById('b-after');
      head.appendChild(verdict(curAnswer));
      head.appendChild(legend());
      renderOptions(list, cur, B_SELECTED, true, { collapseSkip: isPhone() });
      renderNotes(document.getElementById('b-notes'), cur);
      submit.hidden = true;
      document.getElementById('b-kbd').hidden = true;
    }
  }

  // =========================== C. Итоги ===========================
  function renderResult() {
    var root = document.getElementById('proto-c');
    if (!root) return;
    var total = sum(answers, 'points');
    var pct = S.percent(total, maxTotal);
    document.getElementById('c-ring').style.setProperty('--p', pct);
    document.getElementById('c-pct').firstChild.textContent = pct + '%';
    document.getElementById('c-context').textContent = topic.title + ' · ' + EGE.practicumTitle(practicum);
    document.getElementById('c-score').textContent = S.formatPointsOutOf(total, maxTotal);
    document.getElementById('c-message').textContent = message(pct);
    var counts = { full: 0, partial: 0, none: 0 };
    answers.forEach(function (a) { counts[a.level]++; });
    document.getElementById('c-full').textContent = counts.full;
    document.getElementById('c-partial').textContent = counts.partial;
    document.getElementById('c-none').textContent = counts.none;

    var map = document.getElementById('c-map');
    answers.forEach(function (a) {
      var cell = el('a', 'aa-map__cell is-' + a.level, String(a.n)); cell.href = '#task-' + a.n;
      cell.setAttribute('aria-label', 'Задание ' + a.n + ': ' + S.formatPointsOutOf(a.points, a.max));
      map.appendChild(cell);
    });

    var mistakes = answers.filter(function (a) { return a.level !== 'full'; });
    document.getElementById('c-all-label').textContent = 'Все задания (' + answers.length + ')';
    document.getElementById('c-mis-label').textContent = 'Только с ошибками (' + mistakes.length + ')';
    var list = document.getElementById('c-list');
    var openN = Number(new URLSearchParams(location.search).get('open') || 6);
    answers.forEach(function (a) {
      var li = el('li'); li.id = 'task-' + a.n; li.dataset.level = a.level;
      var d = el('details', 'aa-ritem is-' + a.level);
      var sum_ = el('summary');
      sum_.appendChild(el('span', 'aa-ritem__n', String(a.n)));
      var mid = el('div');
      mid.appendChild(el('p', 'aa-ritem__q', a.task.question));
      var ans = el('p', 'aa-ritem__answers');
      var s1 = el('span'); s1.appendChild(document.createTextNode('Ваш ответ: ')); s1.appendChild(el('b', null, answerText(a.task, a.selected)));
      var s2 = el('span'); s2.appendChild(document.createTextNode('Правильный: ')); s2.appendChild(el('b', null, correctText(a.task)));
      ans.appendChild(s1); ans.appendChild(s2); mid.appendChild(ans);
      var tg = el('span', 'aa-ritem__toggle'); tg.appendChild(el('span', 't-open', 'Показать разбор')); tg.appendChild(el('span', 't-close', 'Скрыть разбор'));
      mid.appendChild(tg);
      sum_.appendChild(mid);
      sum_.appendChild(el('span', 'aa-ritem__pts', S.formatPointsOutOf(a.points, a.max)));
      d.appendChild(sum_);
      var body = el('div', 'aa-ritem__body');
      body.appendChild(legend());
      if (type(a.task) === 'matching') { var mb = el('div'); mb.style.marginTop = '14px'; renderMatching(mb, a.task, a.selected); body.appendChild(mb); }
      else { var ol = el('ol', 'aa-options'); renderOptions(ol, a.task, a.selected, true, { collapseSkip: isPhone() }); body.appendChild(ol); }
      var notes = el('div', 'aa-notes'); renderNotes(notes, a.task); body.appendChild(notes);
      d.appendChild(body);
      if (a.n === openN) d.open = true;
      li.appendChild(d); list.appendChild(li);
    });

    function applyFilter() {
      var only = document.querySelector('input[name="c-filter"]:checked').value === 'mistakes';
      list.querySelectorAll('li').forEach(function (li) { li.hidden = only && li.dataset.level === 'full'; });
    }
    document.querySelectorAll('input[name="c-filter"]').forEach(function (r) { r.addEventListener('change', applyFilter); });
    if (new URLSearchParams(location.search).get('filter') === 'all') document.querySelector('input[name="c-filter"][value="all"]').checked = true;
    applyFilter();
    var expand = document.getElementById('c-expand');
    expand.addEventListener('click', function () {
      var all = Array.prototype.slice.call(list.querySelectorAll('li:not([hidden]) details'));
      var open = !all.every(function (x) { return x.open; });
      all.forEach(function (x) { x.open = open; });
      expand.textContent = open ? 'Свернуть все' : 'Развернуть все';
    });
  }
  function message(pct) {
    if (pct === 100) return 'Идеально! Все ответы верные.';
    if (pct >= 80) return 'Отличный результат! Осталось разобрать несколько неточностей.';
    if (pct >= 50) return 'Неплохо, но есть над чем поработать. Перечитайте объяснения к ошибкам.';
    return 'Стоит повторить теорию по этой теме и попробовать ещё раз.';
  }

  renderCatalog();
  renderTask();
  renderResult();
  document.documentElement.dataset.protoReady = '1';
})();
