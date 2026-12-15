/**
 * Отрисовка задания: суждения (для выбора или с разбором) и блок с баллами.
 * Используется и на экране задания, и на экране итогов.
 */
(function () {
  'use strict';

  var EGE = window.EGE;
  var scoring = EGE.scoring;

  /*
   * Разбор позиции — две независимые характеристики (решение преподавателя от 15.11.2026):
   *  1) правильность самого варианта — нейтральная метка без цвета, по формату задания;
   *  2) оценка действия ученика — цвет и значок: выбрано верно / ошибочно, пропущен верный
   *     вариант, верно не выбрано.
   * Стандартный вердикт в начале объяснения («Верно.», «Неверно:», «Выпадает из общего ряда.»…)
   * при показе не повторяется — его уже сообщает метка. Тексты объяснений в данных не меняются.
   */
  var TRUTH_LABELS = {
    'statements': ['Верное суждение', 'Неверное суждение'],
    'items': ['Подходит', 'Не подходит'],
    'exclude-two': ['Выпадает из общего ряда', 'Не выпадает из общего ряда']
  };

  var ACTION_LABELS = {
    hit: 'Выбрано верно',
    wrong: 'Выбрано ошибочно',
    missed: 'Пропущен верный вариант',
    skip: 'Верно не выбрано'
  };

  /** Вводные вердикты объяснений: [для верного варианта, для неверного]. «Неверно по двум причинам» не скрывается. */
  var VERDICT_PREFIXES = {
    true: ['Выпадает из общего ряда.', 'Выпадает.', 'Подходит.', 'Верно.', 'Верно:'],
    false: ['Не выпадает из общего ряда.', 'Не выпадает.', 'Не подходит.', 'Неверно.', 'Неверно:']
  };

  /** Значки статусов: дублируют цвет формой. Для экранных дикторов скрыты — статус есть в подписи. */
  var STATUS_ICONS = { hit: '✓', missed: '!', wrong: '✕', skip: '✓', right: '✓' };

  /** Ярлык статуса со значком. */
  function statusTag(status, label) {
    var tag = el('span', 'statement__tag');
    var icon = el('span', 'statement__icon', STATUS_ICONS[status]);
    icon.setAttribute('aria-hidden', 'true');
    tag.appendChild(icon);
    tag.appendChild(document.createTextNode(label));
    return tag;
  }

  function truthKind(task) {
    if (scoring.getTaskType(task) === 'exclude-two') return 'exclude-two';
    return task.choiceOf === 'items' ? 'items' : 'statements';
  }

  /** Метка правильности самого варианта: «Верное суждение», «Подходит», «Выпадает из общего ряда»… */
  function truthLabel(task, statement) {
    return TRUTH_LABELS[truthKind(task)][statement.correct ? 0 : 1];
  }

  /** Метка действия ученика по статусу (hit, wrong, missed, skip). */
  function actionLabel(status) {
    return ACTION_LABELS[status];
  }

  /** Подписи для доступности и совместимости: «Верное суждение; выбрано верно». */
  function statusLabels(task) {
    var kind = truthKind(task);
    var t = TRUTH_LABELS[kind];
    return {
      hit: t[0] + '; ' + ACTION_LABELS.hit.toLowerCase(),
      missed: t[0] + '; ' + ACTION_LABELS.missed.toLowerCase(),
      wrong: t[1] + '; ' + ACTION_LABELS.wrong.toLowerCase(),
      skip: t[1] + '; ' + ACTION_LABELS.skip.toLowerCase()
    };
  }

  function upperFirst(text) {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  /**
   * Объяснение для показа: без вводного вердикта, если он совпадает с правильностью варианта
   * (иначе — полностью, чтобы не скрыть возможное расхождение). Пустой остаток — исходный текст.
   */
  function displayExplanation(statement) {
    var text = statement.explanation || '';
    var prefixes = VERDICT_PREFIXES[!!statement.correct];
    for (var i = 0; i < prefixes.length; i++) {
      if (text.indexOf(prefixes[i] + ' ') === 0) {
        var rest = text.slice(prefixes[i].length).trim();
        return rest ? upperFirst(rest) : text;
      }
    }
    return text;
  }

  /**
   * Объяснение позиции соответствия без повтора правильного варианта, который уже показан
   * строкой «Ваш ответ» / «Правильно»: «1 — традиционное. Земледелие…» → «Земледелие…».
   */
  function displayMatchExplanation(task, item) {
    var text = item.explanation || '';
    var prefix = item.match + ' — ' + task.options[item.match - 1];
    var m = text.indexOf(prefix) === 0 ? text.slice(prefix.length).match(/^[.:]\s+(.+)$/) : null;
    return m ? upperFirst(m[1]) : text;
  }

  // Подписи к баллам по индексу-баллу; у заданий на 1 балл ошибка сразу даёт 0.
  var POINTS_CAPTIONS = {
    2: ['Две ошибки и больше', 'Одна ошибка', 'Ответ полностью верный'],
    1: ['Ответ неверный', 'Ответ полностью верный']
  };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  /** Подпись темы задания: «Раздел · Тема». */
  function topicLabel(task) {
    var section = EGE.getSection(task.section);
    var topic = EGE.getTopic(task.topic);
    return section.title + ' · ' + topic.title;
  }

  /** Цветной ярлык темы задания. */
  function topicChip(task, small) {
    var chip = el('span', small ? 'chip chip--sm' : 'chip', topicLabel(task));
    chip.style.setProperty('--topic-color', EGE.getSection(task.section).color);
    return chip;
  }

  function statusOf(statement, isChosen) {
    if (statement.correct) return isChosen ? 'hit' : 'missed';
    return isChosen ? 'wrong' : 'skip';
  }

  /**
   * Заполняет список суждений.
   * options.answer — засчитанный ответ: суждения показываются с разбором, выбор недоступен.
   * Иначе суждения — кнопки-флажки: options.selected — отмеченные номера,
   * options.onToggle(number) — обработчик нажатия.
   */
  function renderStatements(list, task, options) {
    var answer = options.answer || null;
    var chosen = new Set(answer ? answer.selected : options.selected || []);

    list.textContent = '';
    list.classList.toggle('is-answered', !!answer);

    task.statements.forEach(function (statement, i) {
      var number = i + 1;
      var isChosen = chosen.has(number);
      var li = el('li', 'statement');
      li.dataset.number = String(number);

      var btn = el('button', 'statement__btn');
      btn.type = 'button';
      btn.appendChild(el('span', 'statement__num', String(number)));
      btn.appendChild(el('span', 'statement__text', statement.text));
      btn.appendChild(el('span', 'statement__check'));
      li.appendChild(btn);

      if (answer) {
        var status = statusOf(statement, isChosen);
        var truth = truthLabel(task, statement);
        btn.disabled = true;
        btn.setAttribute('aria-label', number + '. ' + statement.text + ' — ' + truth + '; ' + actionLabel(status).toLowerCase());
        li.classList.add('status-' + status);

        var details = el('div', 'statement__details');
        // Строка разбора: слева — правильность варианта (без цвета), справа — оценка действия ученика.
        var verdict = el('p', 'statement__verdict');
        verdict.appendChild(el('span', 'statement__truth', truth));
        var action = statusTag(status, actionLabel(status));
        action.classList.add('statement__action');
        verdict.appendChild(action);
        details.appendChild(verdict);
        // Объяснение необязательно: если его нет, показывается только строка разбора.
        if (statement.explanation) {
          details.appendChild(el('p', 'statement__explanation', displayExplanation(statement)));
        }
        appendMistake(details, statement.mistake);
        appendTrap(details, statement.trap);
        appendExtra(details, statement.extra);
        li.appendChild(details);
      } else {
        btn.setAttribute('role', 'checkbox');
        btn.setAttribute('aria-checked', String(isChosen));
        li.classList.toggle('is-selected', isChosen);
        if (options.onToggle) {
          btn.addEventListener('click', function () { options.onToggle(number); });
        }
      }

      list.appendChild(li);
    });
  }

  /** «Типичная ошибка: …» под объяснением суждения или позиции (поле mistake). */
  function appendMistake(parent, mistake) {
    if (!mistake) return;
    var p = el('p', 'statement__mistake');
    p.appendChild(el('strong', null, 'Типичная ошибка: '));
    p.appendChild(document.createTextNode(mistake));
    parent.appendChild(p);
  }

  /**
   * «Ловушка: подмена типа общества — признак индустриального общества» (поле trap неверной
   * позиции, см. EGE.TRAP_TAGS). Показывается в разборе после ответа.
   */
  function trapText(trap) {
    if (!trap) return null;
    var tags = (trap.tags || []).map(function (t) { return (EGE.TRAP_TAGS || {})[t] || t; });
    var text = tags.join(trap.combine === 'and' ? ' и ' : ' / ');
    if (trap.comment) text += ' (' + trap.comment + ')';
    var types = EGE.SOCIETY_TYPES || {};
    var actual = (trap.actual || []).map(function (id) { return types[id] ? types[id].genitive : id; });
    if (actual.length) {
      text += (text ? '; ' : '') + 'на самом деле это признак ' + actual.join(' и ') +
        (actual.length > 1 ? ' обществ' : ' общества');
    }
    return text ? text.charAt(0).toUpperCase() + text.slice(1) + '.' : null;
  }

  function appendTrap(parent, trap) {
    var text = trapText(trap);
    if (!text) return;
    var p = el('p', 'statement__trap');
    p.appendChild(el('strong', null, 'Ловушка: '));
    p.appendChild(document.createTextNode(text));
    parent.appendChild(p);
  }

  /** «Дополнительно: …» — положение сверх учебной таблицы (поле extra). */
  function appendExtra(parent, extra) {
    if (!extra) return;
    var p = el('p', 'statement__extra');
    p.appendChild(el('span', 'statement__extra-tag', 'дополнительно'));
    p.appendChild(document.createTextNode(' Положение сверх таблицы: ' + extra));
    parent.appendChild(p);
  }

  /**
   * Подпись источника для разбора или null, если источник не указан.
   * Поле source задаётся только для достоверно установленных источников.
   */
  function sourceLabel(task) {
    var src = task.source;
    if (!src) return null;
    if (src.kind === 'author') return 'Авторское задание';
    // Происхождение не установлено: авторство не приписывается, подписи нет.
    if (src.kind === 'unattributed') return null;
    if (src.kind !== 'original' || !src.title) return null;
    var parts = [src.title];
    if (src.authors) parts.push(src.authors);
    if (src.year) parts.push(String(src.year));
    if (src.ref) parts.push(src.ref);
    return 'Источник: ' + parts.join(', ') + (src.adapted ? ' (формулировка адаптирована)' : '');
  }

  /**
   * Заполняет блок пояснений к заданию после ответа: «Как решать» (необязательное
   * поле solution), общий признак ряда (exclude-two, поле commonFeature) и источник.
   * Возвращает true, если блок не пуст.
   */
  function renderTaskNotes(box, task) {
    box.textContent = '';
    if (task.solution) {
      var solution = el('div', 'task-notes__feature');
      solution.appendChild(el('span', 'statement__tag', 'Как решать'));
      solution.appendChild(el('p', 'task-notes__text', task.solution));
      box.appendChild(solution);
    }
    if (scoring.getTaskType(task) === 'exclude-two' && task.commonFeature) {
      var feature = el('div', 'task-notes__feature');
      feature.appendChild(el('span', 'statement__tag', 'Общий признак ряда'));
      feature.appendChild(el('p', 'task-notes__text', task.commonFeature));
      box.appendChild(feature);
    }
    // Методические поля банка «Типы обществ» (необязательные): пояснение ко всему заданию,
    // проверяемое знание, типичная ошибка, опора в таблице, действие и уровень.
    if (task.explanationNote) appendNote(box, 'Пояснение', sentence(task.explanationNote));
    if (task.checks) appendNote(box, 'Проверяемое знание', sentence(task.checks));
    if (task.typicalMistake) appendNote(box, 'Типичная ошибка', sentence(task.typicalMistake), 'task-notes__feature--warn');
    var meta = taskMetaLine(task);
    if (meta) box.appendChild(el('p', 'task-notes__source', meta));
    if (task.basis) box.appendChild(el('p', 'task-notes__source', 'Опора: ' + task.basis));
    var source = sourceLabel(task);
    if (source) box.appendChild(el('p', 'task-notes__source', source));
    return box.childNodes.length > 0;
  }

  function sentence(text) {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function appendNote(box, title, text, extraClass) {
    var block = el('div', 'task-notes__feature' + (extraClass ? ' ' + extraClass : ''));
    block.appendChild(el('span', 'statement__tag', title));
    block.appendChild(el('p', 'task-notes__text', text));
    box.appendChild(block);
  }

  var ACTION_TITLES = { recognition: 'узнавание', understanding: 'понимание', distinction: 'различение' };
  var LEVEL_TITLES = { 1: 'базовый', 2: 'средний', 3: 'повышенный' };

  /** «Познавательное действие: различение · Уровень: средний» — только у заданий с полем cognitiveActions. */
  function taskMetaLine(task) {
    if (!Array.isArray(task.cognitiveActions)) return null;
    var line = 'Познавательное действие: ' + task.cognitiveActions.map(function (a) { return ACTION_TITLES[a] || a; }).join(', ');
    if (LEVEL_TITLES[task.difficulty]) line += ' · Уровень: ' + LEVEL_TITLES[task.difficulty];
    return line;
  }

  /** Новый блок пояснений (для экрана итогов) или null, если пояснять нечего. */
  function createTaskNotes(task) {
    var box = el('div', 'task-notes');
    return renderTaskNotes(box, task) ? box : null;
  }

  /** Отмечает или снимает отметку с суждения в режиме выбора. */
  function setStatementSelected(list, number, isOn) {
    var li = list.querySelector('[data-number="' + number + '"]');
    if (!li) return;
    li.classList.toggle('is-selected', isOn);
    li.querySelector('.statement__btn').setAttribute('aria-checked', String(isOn));
  }

  /* ---------- Соответствие (matching) ---------- */

  /** Текст варианта второго столбца по номеру с 1. */
  function optionText(task, n) {
    return n == null ? '' : task.options[n - 1];
  }

  /** «3 — Игровая» */
  function optionLabel(task, n) {
    return n == null ? 'не выбран' : n + ' — ' + optionText(task, n);
  }

  /**
   * Заполняет задание на соответствие.
   * options.answer — засчитанный ответ: у каждой позиции — свой и правильный вариант
   * и объяснение. Иначе — выбор: options.selected — номера по позициям (null — не выбран),
   * options.activeRow — позиция, куда попадёт цифра с клавиатуры,
   * options.onChoose(row, number) — обработчик нажатия.
   */
  function renderMatching(box, task, options) {
    var answer = options.answer || null;
    var selected = answer ? answer.selected : options.selected || [];
    var columns = task.columns || [];
    var used = Object.create(null);
    selected.forEach(function (n, row) { if (n != null) used[n] = row; });

    var focused = document.activeElement && box.contains(document.activeElement)
      ? document.activeElement.dataset : null;

    box.textContent = '';
    box.classList.add('matching');
    box.classList.toggle('is-answered', !!answer);

    var legend = el('div', 'matching__legend');
    if (columns[1]) legend.appendChild(el('p', 'matching__col-title', columns[1]));
    var legendList = el('ol', 'matching__options');
    task.options.forEach(function (text, i) {
      var li = el('li', 'matching__option');
      li.appendChild(el('span', 'matching__option-num', String(i + 1)));
      li.appendChild(el('span', 'matching__option-text', text));
      legendList.appendChild(li);
    });
    legend.appendChild(legendList);
    box.appendChild(legend);

    if (columns[0]) box.appendChild(el('p', 'matching__col-title', columns[0]));
    var rows = el('ol', 'matching__rows');

    task.items.forEach(function (item, row) {
      var letter = scoring.letter(row + 1);
      var value = selected[row] == null ? null : selected[row];
      var li = el('li', 'match-row');
      li.dataset.row = String(row);

      var head = el('div', 'match-row__head');
      head.appendChild(el('span', 'match-row__letter', letter));
      head.appendChild(el('span', 'match-row__text', item.text));
      li.appendChild(head);

      if (answer) {
        var ok = value === item.match;
        li.classList.add(ok ? 'status-right' : 'status-wrong');
        var result = el('div', 'match-row__result');
        result.appendChild(statusTag(ok ? 'right' : 'wrong', ok ? ACTION_LABELS.hit : ACTION_LABELS.wrong));
        var mine = el('p', 'match-row__line');
        mine.appendChild(el('span', 'muted', 'Ваш ответ: '));
        mine.appendChild(el('strong', ok ? 'text-right' : 'text-wrong', optionLabel(task, value)));
        result.appendChild(mine);
        if (!ok) {
          var right = el('p', 'match-row__line');
          right.appendChild(el('span', 'muted', 'Правильно: '));
          right.appendChild(el('strong', 'text-right', optionLabel(task, item.match)));
          result.appendChild(right);
        }
        if (item.explanation) result.appendChild(el('p', 'statement__explanation', displayMatchExplanation(task, item)));
        appendMistake(result, item.mistake);
        appendExtra(result, item.extra);
        li.appendChild(result);
      } else {
        li.classList.toggle('is-filled', value !== null);
        li.classList.toggle('is-active', row === options.activeRow);
        var choices = el('div', 'match-row__choices');
        choices.setAttribute('role', 'radiogroup');
        choices.setAttribute('aria-label', letter + ') ' + item.text + ': выберите вариант');
        task.options.forEach(function (text, i) {
          var n = i + 1;
          var btn = el('button', 'match-choice', String(n));
          btn.type = 'button';
          btn.dataset.row = String(row);
          btn.dataset.n = String(n);
          btn.setAttribute('role', 'radio');
          btn.setAttribute('aria-checked', String(value === n));
          var takenBy = used[n];
          var label = n + ' — ' + text;
          if (value === n) {
            btn.classList.add('is-selected');
          } else if (task.oneToOne && takenBy !== undefined) {
            btn.classList.add('is-taken');
            label += ' (сейчас выбран для ' + scoring.letter(takenBy + 1) + ')';
          }
          btn.setAttribute('aria-label', label);
          btn.title = label;
          if (options.onChoose) {
            btn.addEventListener('click', function () { options.onChoose(row, n); });
          }
          choices.appendChild(btn);
        });
        li.appendChild(choices);
        li.appendChild(el('p', 'match-row__picked', value === null ? 'Вариант не выбран' : '→ ' + optionText(task, value)));
      }
      rows.appendChild(li);
    });
    box.appendChild(rows);

    if (answer) {
      var key = el('p', 'matching__key');
      key.appendChild(el('span', 'muted', 'Правильное соответствие: '));
      key.appendChild(el('strong', null, scoring.formatTaskAnswer(task, answer.correct)));
      box.appendChild(key);
    }

    // Перерисовка не должна сбивать фокус клавиатуры.
    if (focused && focused.row !== undefined && focused.n !== undefined) {
      var again = box.querySelector('.match-choice[data-row="' + focused.row + '"][data-n="' + focused.n + '"]');
      if (again) again.focus({ preventScroll: true });
    }
  }

  /** Заполняет блок «баллы + правильный ответ + ответ ученика». */
  function renderFeedback(parts, answer, task) {
    parts.points.textContent = '';
    parts.points.className = 'points points--' + scoring.pointsLevel(answer.points, answer.maxPoints);
    parts.points.appendChild(el('span', 'points__value',
      scoring.formatPointsOutOf(answer.points, answer.maxPoints)));
    var captions = POINTS_CAPTIONS[answer.maxPoints] || POINTS_CAPTIONS[2];
    parts.points.appendChild(el('span', 'points__caption', captions[answer.points]));
    parts.correct.textContent = task ? scoring.formatTaskAnswer(task, answer.correct) : scoring.formatAnswer(answer.correct);
    parts.user.textContent = task ? scoring.formatTaskAnswer(task, answer.selected) : scoring.formatAnswer(answer.selected);
  }

  /** Создаёт новый блок с баллами (для экрана итогов). */
  function createFeedback(answer, task) {
    var box = el('div', 'feedback feedback--static');
    var head = el('div', 'feedback__head');
    var points = el('div', 'points');
    var answers = el('div', 'feedback__answers');

    var rowCorrect = el('div');
    rowCorrect.appendChild(el('span', 'muted', 'Правильный ответ: '));
    var correct = el('strong');
    rowCorrect.appendChild(correct);

    var rowUser = el('div');
    rowUser.appendChild(el('span', 'muted', 'Ваш ответ: '));
    var user = el('strong');
    rowUser.appendChild(user);

    answers.appendChild(rowCorrect);
    answers.appendChild(rowUser);
    head.appendChild(points);
    head.appendChild(answers);
    box.appendChild(head);

    renderFeedback({ points: points, correct: correct, user: user }, answer, task);
    return box;
  }

  EGE.taskView = {
    el: el,
    topicLabel: topicLabel,
    topicChip: topicChip,
    renderStatements: renderStatements,
    setStatementSelected: setStatementSelected,
    renderMatching: renderMatching,
    sourceLabel: sourceLabel,
    trapText: trapText,
    statusLabels: statusLabels,
    truthLabel: truthLabel,
    actionLabel: actionLabel,
    displayExplanation: displayExplanation,
    displayMatchExplanation: displayMatchExplanation,
    renderTaskNotes: renderTaskNotes,
    createTaskNotes: createTaskNotes,
    renderFeedback: renderFeedback,
    createFeedback: createFeedback
  };
})();
