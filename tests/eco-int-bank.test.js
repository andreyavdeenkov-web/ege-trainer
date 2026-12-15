'use strict';

/**
 * «Экономика → Введение в экономику» (ECO-INT), Практикум № 1: 15 заданий документа
 * преподавателя «Понятие „экономика“: тестовые задания (ДЗ) с ответами» в его порядке.
 * Ключи и форматы — по документу (контрольные ключи утверждены преподавателем),
 * оценивание — по действующей модели ЕГЭ (js/scoring.js). Менять только по решению преподавателя.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../js/scoring.js');
const { loadBank } = require('./helpers/ege.js');

const EGE = loadBank();
const id = (n) => 'ECO-INT-' + String(n).padStart(3, '0');

/** Контрольные ключи документа: № задания → ключ. */
const KEYS = ['46', '22331', '22413', '14', '13112', '34', '12122', '21231', '25', '123', '245', '245', '135', '11234', '12121'];
/** Формат каждого задания документа. */
const EXCLUDE = [1, 4, 9];
const MATCHING = [2, 3, 5, 7, 8, 14, 15];
const MULTIPLE = [6, 10, 11, 12, 13];
const typeOf = (n) => (EXCLUDE.includes(n) ? 'exclude-two' : MATCHING.includes(n) ? 'matching' : 'multiple');
/** Позиция КИМ по формату: два лишних — 1, суждения об экономике — 5, соответствие по экономике — 6. */
const KIM = { 'exclude-two': 1, multiple: 5, matching: 6 };
const keyOf = (task) => S.getCorrect(task).join('');
const digits = (s) => s.split('').map(Number);

test('ECO-INT: тема «Введение в экономику» в разделе «Экономика», ссылка на страницу учебника', () => {
  const topic = EGE.getTopic('ECO-INT');
  assert.equal(topic.title, 'Введение в экономику');
  assert.equal(topic.section, 'ECO');
  assert.equal(topic.learnUrl, 'economics/introduction/index.html');
  assert.deepEqual(Array.from(EGE.getAvailableTopics('ECO'), (t) => t.id), ['ECO-INT']);
});

test('ECO-INT: 15 заданий в порядке документа, ключи и форматы документа', () => {
  const tasks = EGE.getTasksByTopic('ECO-INT');
  assert.deepEqual(Array.from(tasks, (t) => t.id), KEYS.map((_, i) => id(i + 1)));
  tasks.forEach((task, i) => {
    const n = i + 1;
    assert.equal(S.getTaskType(task), typeOf(n), `№ ${n}: формат`);
    assert.equal(keyOf(task), KEYS[i], `№ ${n}: ключ`);
    assert.equal(task.kimTask, KIM[typeOf(n)], `№ ${n}: позиция КИМ`);
    // Происхождение не установлено: «Авторское задание» не показывается.
    assert.equal(task.source.kind, 'unattributed', `№ ${n}`);
    assert.equal(task.source.ref, `Введение в экономику, практикум № 1, задание ${n}`, `№ ${n}`);
    assert.equal(task.source.adapted, true, `№ ${n}`);
  });
  assert.equal(MULTIPLE.length + MATCHING.length + EXCLUDE.length, 15);
});

test('ECO-INT-P01: опубликован, 15 заданий в постоянном порядке, максимум 27 баллов', () => {
  const p = EGE.getPracticum('ECO-INT-P01');
  assert.equal(p.status, 'published');
  assert.equal(p.kind, 'training');
  assert.ok(!p.shuffle, 'порядок документа');
  assert.equal(EGE.practicumTitle(p), 'Практикум № 1');
  assert.deepEqual(Array.from(p.taskIds), KEYS.map((_, i) => id(i + 1)));
  assert.ok(EGE.isPracticumReady(p));
  // 3 × 1 (два лишних) + 5 × 2 (суждения) + 7 × 2 (соответствие).
  assert.equal(EGE.getPracticumMaxScore(p), 27);
  const points = EGE.getPracticumTasks(p).map(S.getMaxPoints);
  assert.deepEqual(Array.from(points), KEYS.map((_, i) => (EXCLUDE.includes(i + 1) ? 1 : 2)));
});

test('ECO-INT: структура заданий по формату ЕГЭ', () => {
  for (const task of EGE.getTasksByTopic('ECO-INT')) {
    const type = S.getTaskType(task);
    if (type === 'exclude-two') {
      assert.equal(task.statements.length, 6, task.id);
      assert.equal(S.getCorrect(task).length, 2, task.id);
      assert.ok(task.commonFeature, `${task.id}: общий признак ряда`);
    } else if (type === 'matching') {
      assert.equal(task.items.length, 5, `${task.id}: позиции А–Д`);
      assert.ok(!task.oneToOne, `${task.id}: номера могут повторяться`);
      assert.equal(task.columns.length, 2, task.id);
      // Каждый номер ключа — существующий вариант второго столбца.
      task.items.forEach((item) => assert.ok(item.match >= 1 && item.match <= task.options.length, task.id));
    } else {
      assert.equal(task.statements.length, 5, task.id);
    }
    // Бланковые указания убраны: ученик отвечает кнопками.
    assert.doesNotMatch(task.question + ' ' + (task.instruction || ''), /запишите|в таблицу|цифры, под которыми/i, task.id);
  }
});

test('ECO-INT: подробный разбор — каждый вариант, «Как решать», проверяемое знание, типичная ошибка', () => {
  for (const task of EGE.getTasksByTopic('ECO-INT')) {
    assert.ok(task.solution && task.solution.length > 60, `${task.id}: «Как решать»`);
    assert.ok(task.checks && task.checks.length > 40, `${task.id}: проверяемое знание`);
    assert.ok(task.typicalMistake && task.typicalMistake.length > 40, `${task.id}: типичная ошибка`);
    if (S.getTaskType(task) === 'matching') {
      task.items.forEach((item, i) => {
        const where = `${task.id}, позиция ${S.letter(i + 1)}`;
        assert.ok(item.explanation.length > 80, `${where}: объяснение пары`);
        // Объяснение пары говорит и о том, почему не подходят другие варианты («Не …»).
        assert.match(item.explanation, /(^|\. )Не [а-яё«]/, `${where}: почему не другие варианты`);
      });
    } else {
      const right = S.getTaskType(task) === 'exclude-two' ? 'Выпадает.' : 'Верно.';
      const wrong = S.getTaskType(task) === 'exclude-two' ? 'Не выпадает.' : 'Неверно.';
      task.statements.forEach((s, i) => {
        const where = `${task.id}, вариант ${i + 1}`;
        assert.ok(s.explanation.startsWith(s.correct ? right : wrong), `${where}: вердикт по ключу`);
        assert.ok(s.explanation.length > 60, `${where}: содержательное объяснение`);
      });
      // У каждого неверного суждения задания на выбор суждений — разобранная ловушка, кроме очевидных.
      if (S.getTaskType(task) === 'multiple') {
        assert.ok(task.statements.some((s) => !s.correct && s.mistake), `${task.id}: ловушка неверного суждения`);
      }
    }
  }
});

test('ECO-INT: частично верные ответы оцениваются по модели ЕГЭ', () => {
  const t = (n) => EGE.getTask(id(n));
  // Два лишних (позиция 1): 1 балл только за обе позиции.
  assert.equal(S.scoreTask(t(1), [4, 6]), 1);
  assert.equal(S.scoreTask(t(1), [4, 5]), 0, 'одна позиция неверна');
  assert.equal(S.scoreTask(t(1), [4]), 0, 'одна позиция из двух');
  assert.equal(S.scoreTask(t(9), [2, 5]), 1);
  assert.equal(S.scoreTask(t(4), [1, 5]), 0);
  // Суждения (позиция 5): 2 / 1 / 0 по числу ошибок.
  assert.equal(S.scoreTask(t(11), [2, 4, 5]), 2);
  assert.equal(S.scoreTask(t(11), [2, 4]), 1, 'пропущено одно верное');
  assert.equal(S.scoreTask(t(11), [1, 2, 4, 5]), 1, 'одно лишнее');
  assert.equal(S.scoreTask(t(11), [2, 3, 5]), 1, 'одна цифра заменена');
  assert.equal(S.scoreTask(t(11), [2]), 0, 'пропущены два верных');
  assert.equal(S.scoreTask(t(11), [1, 3, 4, 5]), 0, 'два лишних и пропуск');
  assert.equal(S.scoreTask(t(6), [3, 4]), 2);
  assert.equal(S.scoreTask(t(6), [1, 3, 4]), 1);
  assert.equal(S.scoreTask(t(6), [1, 2]), 0);
  assert.equal(S.scoreTask(t(10), [1, 2]), 1);
  // Соответствие (позиция 6): 2 балла, одна неверная позиция — 1, две и более — 0.
  assert.equal(S.scoreTask(t(2), digits('22331')), 2);
  assert.equal(S.scoreTask(t(2), digits('22332')), 1, 'одна позиция');
  assert.equal(S.scoreTask(t(2), digits('32331')), 1);
  assert.equal(S.scoreTask(t(2), digits('22313')), 0, 'перестановка двух позиций');
  assert.equal(S.scoreTask(t(15), digits('12121')), 2);
  assert.equal(S.scoreTask(t(15), digits('12122')), 1);
  assert.equal(S.scoreTask(t(15), digits('21212')), 0);
  assert.equal(S.scoreTask(t(14), digits('11243')), 0);
  assert.equal(S.scoreTask(t(14), digits('21234')), 1);
});

test('ECO-INT: полное и нулевое прохождение практикума дают 27 и 0 баллов', () => {
  const A = EGE.attempt;
  const p = EGE.getPracticum('ECO-INT-P01');
  const wrongAnswer = (task) => {
    if (S.getTaskType(task) === 'matching') return S.getCorrect(task).map((m) => (m % task.options.length) + 1);
    const correct = S.getCorrect(task);
    const others = task.statements.map((_, i) => i + 1).filter((n) => !correct.includes(n));
    return S.getTaskType(task) === 'exclude-two' ? others.slice(0, 2) : others;
  };
  for (const [answer, total] of [[(task) => S.getCorrect(task), 27], [wrongAnswer, 0]]) {
    const attempt = A.createAttempt({ settings: { section: 'ECO', topic: 'ECO-INT', practicum: p.id }, taskIds: p.taskIds });
    p.taskIds.forEach((tid) => A.recordAnswer(attempt, EGE.getTask(tid), answer(EGE.getTask(tid))));
    assert.ok(A.isComplete(attempt));
    assert.equal(A.totalScore(attempt), total);
    assert.equal(A.maxScore ? A.maxScore(attempt) : A.answeredMaxScore(attempt), 27);
  }
});

test('ECO-INT: правки преподавателя от 15.12.2026 — формулировки уточнены, ключи прежние', () => {
  const t = (n) => EGE.getTask(id(n));
  assert.equal(t(13).statements[4].text, 'Капитал как фактор производства включает в себя созданные человеком здания, оборудование, транспорт и т.п.');
  assert.deepEqual(Array.from(t(8).columns), ['Примеры', 'Стадии экономической деятельности']);
  assert.equal(t(8).items[0].text, 'проживание туриста в гостинице');
  assert.equal(t(8).items[2].text, 'поездка пассажира в общественном транспорте');
  assert.equal(t(5).items[4].text, 'часть зерна нового урожая была безвозмездно передана в фонд государственных резервов');
  assert.match(t(5).items[4].explanation, /безвозмездно/);
  assert.equal(keyOf(t(5)), '13112');
  assert.equal(keyOf(t(8)), '21231');
  assert.equal(keyOf(t(13)), '135');
  // Во всех формулировках только кириллица (в документе в задании 14 буквы А и В были латинскими).
  for (const task of EGE.getTasksByTopic('ECO-INT')) {
    const texts = [task.question, task.instruction || '', ...(task.columns || []), ...(task.options || []),
      ...(task.items || []).map((i) => i.text), ...(task.statements || []).map((s) => s.text)];
    texts.forEach((x) => assert.doesNotMatch(x, /[A-Za-z]/, `${task.id}: латиница в «${x}»`));
  }
});

test('ECO-INT: подпись «Авторское задание» не показывается — происхождение не установлено', () => {
  const V = require('./helpers/ege.js').loadWithView();
  for (const task of EGE.getTasksByTopic('ECO-INT')) assert.equal(V.taskView.sourceLabel ? V.taskView.sourceLabel(task) : null, null, task.id);
});
