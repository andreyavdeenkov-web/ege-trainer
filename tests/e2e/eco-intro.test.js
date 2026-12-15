'use strict';

/**
 * «Экономика → Введение в экономику», Практикум № 1 (ECO-INT-P01) в браузере:
 * путь со страницы темы учебника («Решать задания»), карточка практикума в тренажёре,
 * все 15 заданий с полными, частичными и нулевыми ответами, баллы по модели ЕГЭ,
 * разбор только после ответа, продолжение после перезагрузки, итоги и ссылки на материалы
 * темы — на компьютере и смартфоне. Без ошибок в консоли и горизонтальной прокрутки.
 *
 * Снимки экрана: E2E_SCREENSHOTS=путь/к/папке npm run test:e2e
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..', '..');
const port = 20000 + Math.floor(Math.random() * 1000);
const base = `http://localhost:${port}/`;
const TOPIC = base + 'economics/introduction/index.html';
const shotsDir = process.env.E2E_SCREENSHOTS || null;

const CONFIGS = [
  { name: 'desktop', viewport: { width: 1280, height: 900 }, colorScheme: 'light' },
  { name: 'mobile', viewport: { width: 390, height: 844 }, colorScheme: 'light', isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
];

/**
 * Ответы ученика по порядку практикума и ожидаемые баллы. Цифры — номера суждений
 * (два лишних, суждения) или номера вариантов для позиций А–Д (соответствие).
 */
const PLAN = [
  { answer: [4, 6], points: '1 из 1 балла' },               // 1 — ключ 46
  { answer: [2, 2, 3, 3, 2], points: '1 из 2 баллов' },      // 2 — ключ 22331, одна позиция неверна
  { answer: [2, 2, 4, 1, 3], points: '2 из 2 баллов' },      // 3 — ключ 22413
  { answer: [1, 5], points: '0 из 1 балла' },               // 4 — ключ 14, одна позиция неверна
  { answer: [1, 3, 1, 1, 2], points: '2 из 2 баллов' },      // 5 — ключ 13112
  { answer: [3], points: '1 из 2 баллов' },                 // 6 — ключ 34, пропущено одно верное
  { answer: [1, 2, 1, 2, 2], points: '2 из 2 баллов' },      // 7 — ключ 12122
  { answer: [1, 2, 2, 3, 1], points: '0 из 2 баллов' },      // 8 — ключ 21231, две позиции неверны
  { answer: [2, 5], points: '1 из 1 балла' },               // 9 — ключ 25
  { answer: [1, 2, 3, 4], points: '1 из 2 баллов' },        // 10 — ключ 123, одно лишнее
  { answer: [2, 4, 5], points: '2 из 2 баллов' },           // 11 — ключ 245
  { answer: [1, 3], points: '0 из 2 баллов' },              // 12 — ключ 245
  { answer: [1, 3, 5], points: '2 из 2 баллов' },           // 13 — ключ 135
  { answer: [1, 1, 2, 3, 4], points: '2 из 2 баллов' },      // 14 — ключ 11234
  { answer: [1, 2, 1, 2, 1], points: '2 из 2 баллов' }       // 15 — ключ 12121
];
const MATCHING = [2, 3, 5, 7, 8, 14, 15];

let server;
let browser;

test.before(async () => {
  server = spawn(process.execPath, [path.join(root, 'scripts/serve.js'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
  browser = await chromium.launch();
});

test.after(async () => {
  if (browser) await browser.close();
  if (server) server.kill();
});

async function open(config) {
  const context = await browser.newContext({
    viewport: config.viewport, colorScheme: config.colorScheme, isMobile: !!config.isMobile,
    hasTouch: !!config.hasTouch, deviceScaleFactor: config.deviceScaleFactor || 1
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', (err) => errors.push(String(err)));
  return { context, page, errors };
}

async function shot(page, config, name, options = {}) {
  if (!shotsDir) return;
  fs.mkdirSync(shotsDir, { recursive: true });
  const file = path.join(shotsDir, `${config.name}-${name}.png`);
  if (options.locator) await options.locator.screenshot({ path: file });
  else await page.screenshot({ path: file, fullPage: !!options.fullPage });
}

async function noHorizontalScroll(page, where) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(over <= 1, `${where}: горизонтальная прокрутка ${over}px`);
}

/** Отмечает ответ кликами, как ученик (без отправки). */
async function mark(page, n, answer) {
  if (MATCHING.includes(n)) {
    for (let row = 0; row < answer.length; row++) await page.click(`.match-choice[data-row="${row}"][data-n="${answer[row]}"]`);
  } else {
    for (const x of answer) await page.click(`#statements .statement[data-number="${x}"] .statement__btn`);
  }
}

/** До ответа на странице нет ни правильного ответа, ни разбора. */
async function assertNoSpoilers(page, n) {
  assert.ok(await page.locator('#feedback').isHidden(), `№ ${n}: блок с правильным ответом скрыт`);
  assert.ok(await page.locator('#task-notes').isHidden(), `№ ${n}: «Как решать» и общий признак скрыты`);
  assert.equal(await page.locator('#task-card .statement__explanation, #task-card .match-row__result, #task-card .statement__mistake').count(), 0, `№ ${n}: объяснений нет`);
  const text = await page.locator('#task-card').innerText();
  for (const word of ['Правильно:', 'Выпадает', 'Типичная ошибка', 'Проверяемое знание']) {
    assert.ok(!text.includes(word), `№ ${n}: до ответа виден текст «${word}»`);
  }
}

for (const config of CONFIGS) {
  test(`${config.name}: со страницы темы в практикум, 15 заданий, частичные баллы, продолжение, итоги`, async () => {
    const { context, page, errors } = await open(config);

    // Страница темы: карточка в блоке «Подготовка к ЕГЭ», без заданий на самой странице.
    await page.goto(TOPIC);
    const examCard = page.locator('.lrn-band--exam .lrn-exam-card');
    assert.equal(await examCard.count(), 1);
    assert.equal(await page.textContent('#exam-title'), 'Экзаменационный практикум');
    assert.equal(await page.locator('.lrn-band--exam > p').textContent(), 'Закрепите изученный материал, решая задания в формате ЕГЭ.');
    assert.equal(await examCard.locator('.lrn-exam-card__title').textContent(), 'Практикум № 1');
    assert.equal(await examCard.locator('.lrn-exam-card__text').textContent(),
      '15 заданий в формате ЕГЭ с автоматической проверкой и подробным разбором ответов');
    const go = examCard.getByRole('link', { name: 'Решать задания' });
    assert.ok(await go.isVisible());
    // Видеолекция, учебник и конспект на странице темы на месте.
    assert.equal(await page.locator('#lecture .lrn-player').count(), 1);
    assert.equal(await page.locator('.lrn-workbook').count(), 1);
    assert.ok(await page.locator('#path').count() === 1);
    await noHorizontalScroll(page, 'страница темы');
    await examCard.scrollIntoViewIfNeeded();
    await shot(page, config, '01-topic-exam-card', { locator: page.locator('.lrn-band--exam') });

    await go.click();
    await page.waitForURL(/index\.html\?practicum=ECO-INT-P01$/);

    // Тренажёр: «Экономика» → «Введение в экономику», карточка практикума подсвечена.
    assert.ok(await page.locator('input[name="section"][value="ECO"]').isChecked());
    assert.ok(await page.locator('input[name="topic"][value="ECO-INT"]').isChecked());
    const card = page.locator('.practicum-card[data-practicum="ECO-INT-P01"]');
    assert.ok(await card.isVisible());
    assert.match(await card.getAttribute('class'), /is-target/);
    assert.equal(await card.locator('.practicum-card__title').textContent(), 'Практикум № 1');
    assert.equal(await card.locator('.practicum-card__meta').textContent(), '15 заданий · максимум 27 баллов');
    const cardLearn = card.locator('.practicum-card__learn a');
    assert.equal(await cardLearn.getAttribute('href'), 'economics/introduction/index.html');
    assert.equal(await page.textContent('#practicum-title'), 'Практикумы по теме «Введение в экономику»');
    await noHorizontalScroll(page, 'карточка практикума');
    await shot(page, config, '02-trainer-card');

    await card.locator('.practicum-card__start').click();
    await card.locator('.practicum-card__confirm-yes').click();
    assert.equal(await page.textContent('#quiz-title'), 'Введение в экономику · Практикум № 1');
    const quizLearn = page.locator('#quiz-learn');
    assert.ok(await quizLearn.isVisible(), 'ссылка на материалы темы в практикуме');
    assert.equal(await quizLearn.getAttribute('href'), 'economics/introduction/index.html');
    assert.equal(await quizLearn.getAttribute('target'), '_blank', 'практикум не прерывается');

    for (let i = 0; i < PLAN.length; i++) {
      const n = i + 1;
      // Продолжение после перезагрузки: середина практикума.
      if (n === 8) {
        await page.reload();
        const again = page.locator('.practicum-card[data-practicum="ECO-INT-P01"]');
        assert.match(await again.locator('.practicum-card__progress').textContent(), /^Выполнено 7 из 15 · баллы 9 из 12 · сохранено /);
        await again.locator('.practicum-card__continue').click();
      }
      assert.match(await page.textContent('#progress-label'), new RegExp(`^Задание ${n} из 15`));
      const id = await page.evaluate(() => {
        const q = document.getElementById('task-question').textContent;
        const first = document.querySelector('#statements:not([hidden]) .statement__text, #matching:not([hidden]) .match-row__text').textContent;
        return EGE.tasks.find((t) => t.question === q && (t.statements ? t.statements[0].text : t.items[0].text) === first).id;
      });
      assert.equal(id, 'ECO-INT-' + String(n).padStart(3, '0'), 'порядок документа');
      assert.equal(await page.textContent('#task-topic'), 'Экономика · Введение в экономику');
      await assertNoSpoilers(page, n);
      await mark(page, n, PLAN[i].answer);
      await assertNoSpoilers(page, n);
      if (n === 2 || n === 6) await shot(page, config, `03-task-${n}-before`);
      await page.click('#submit-btn');
      await page.waitForSelector('#feedback:not([hidden])');
      assert.equal(await page.textContent('#feedback-points .points__value'), PLAN[i].points, `№ ${n}: баллы`);
      // После ответа — правильный ответ, разбор каждого варианта, «Как решать» и типичная ошибка.
      const explanations = page.locator(MATCHING.includes(n) ? '#matching .match-row .statement__explanation' : '#statements .statement__explanation');
      assert.equal(await explanations.count(), MATCHING.includes(n) ? 5 : (n === 1 || n === 4 || n === 9 ? 6 : 5), `№ ${n}: объяснён каждый вариант`);
      const notes = await page.locator('#task-notes').innerText();
      for (const part of ['Как решать', 'Проверяемое знание', 'Типичная ошибка']) assert.ok(notes.includes(part), `№ ${n}: ${part}`);
      if (n === 1 || n === 4 || n === 9) assert.ok(notes.includes('Общий признак ряда'), `№ ${n}`);
      // Происхождение заданий не установлено: подписи «Авторское задание» нет.
      assert.equal(await page.locator('#task-notes .task-notes__source').count(), 0, `№ ${n}: подпись источника`);
      assert.ok(!notes.includes('Авторское задание'), `№ ${n}`);
      await noHorizontalScroll(page, `задание ${n}`);
      if (n === 2 || n === 6 || n === 1) await shot(page, config, `04-task-${n}-review`, { fullPage: true });
      await page.click('#next-btn');
    }

    // Итоги: 19 из 27, разбор всех заданий, ссылка на материалы темы.
    await page.waitForSelector('#screen-result:not([hidden])');
    assert.equal(await page.textContent('#result-score'), '19 из 27 баллов');
    assert.equal(await page.textContent('#result-percent'), '70%');
    assert.equal(await page.textContent('#result-context'), 'Введение в экономику · Практикум № 1');
    assert.equal(await page.locator('#result-learn-link').getAttribute('href'), 'economics/introduction/index.html');
    assert.ok(await page.locator('#result-learn').isVisible());
    assert.equal(await page.textContent('#filter-all-label'), 'Все задания (15)');
    assert.equal(await page.textContent('#filter-mistakes-label'), 'Только с ошибками (6)');
    await shot(page, config, '05-result');
    await page.locator('#review-filter input[value="all"]').check({ force: true });
    assert.equal(await page.locator('#review-list > li').count(), 15);
    await noHorizontalScroll(page, 'итоги');

    // Результат зафиксирован: после перезагрузки — «Посмотреть результаты», без новой попытки.
    await page.goto(base + 'index.html?practicum=ECO-INT-P01');
    const done = page.locator('.practicum-card[data-practicum="ECO-INT-P01"]');
    assert.match(await done.locator('.practicum-card__result').textContent(), /^Результат: 19 из 27 баллов \(70%\)/);
    assert.equal(await done.locator('.practicum-card__start').count(), 0);
    await shot(page, config, '06-card-done');

    // Ссылка «Вернуться к материалам темы» ведёт на страницу темы учебника.
    await done.locator('.practicum-card__results').click();
    await page.click('#result-learn-link');
    await page.waitForURL(TOPIC);
    assert.ok(await page.locator('.lrn-exam-card').isVisible());

    assert.deepEqual(errors, []);
    await context.close();
  });
}

test('ссылка на неизвестный практикум не ломает главную страницу', async () => {
  const { context, page, errors } = await open(CONFIGS[0]);
  await page.goto(base + 'index.html?practicum=ECO-INT-P99');
  assert.equal(await page.locator('.practicum-card.is-target').count(), 0);
  assert.ok(await page.locator('#screen-start').isVisible());
  assert.deepEqual(errors, []);
  await context.close();
});
