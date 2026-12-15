'use strict';

/**
 * Браузерные тесты эталонного раздела учебника (Playwright + Chromium):
 * упражнение с обратной связью, схема, глоссарий, лаборатория, видео,
 * прогресс, экспорт и мобильное оглавление. Без ошибок в консоли
 * и без горизонтальной прокрутки.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..', '..');
const port = 19000 + Math.floor(Math.random() * 1000);
const base = `http://localhost:${port}/`;
// Опубликованный параграф с упражнениями и понятиями словаря; лаборатория проверяется на своей странице.
const SECTION = base + 'economics/introduction/book/economy/index.html';
const LAB = base + 'economics/introduction/labs/choice/index.html';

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

async function open(options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', (err) => errors.push(String(err)));
  return { context, page, errors };
}

async function noHorizontalScroll(page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(over <= 1, `горизонтальная прокрутка: ${over}px`);
}

test('раздел на компьютере: упражнение, глоссарий, лаборатория, видео, прогресс', async () => {
  const { context, page, errors } = await open({ viewport: { width: 1280, height: 900 } });
  await page.goto(SECTION);
  await noHorizontalScroll(page);

  // Упражнение: всем ответам — первая категория → часть верна, есть объяснения и повтор.
  const ex = page.locator('.lrn-ex').first();
  const items = ex.locator('.lrn-ex__item');
  const n = await items.count();
  assert.ok(n >= 4);
  for (let i = 0; i < n; i++) await items.nth(i).locator('input[type=radio]').first().check();
  await ex.locator('[data-action=check]').click();
  await assert.doesNotReject(ex.locator('[data-result]').filter({ hasText: /Верно \d+ из \d+/ }).waitFor());
  await ex.locator('[data-action=retry]').click();
  assert.equal(await ex.locator('input[type=radio]:checked').count(), 0);

  // Всплывающие определения словаря — там, где в опубликованном тексте размечены понятия.
  const term = page.locator('.lrn-term');
  if (await term.count()) {
    await term.first().click();
    await assert.doesNotReject(page.locator('.lrn-pop').waitFor({ state: 'visible' }));
    await page.keyboard.press('Escape');
  }

  // Видео: момент лекции открывает плеер. Пока тайм-коды скрыты (showMoments: false), ссылок на фрагменты нет.
  const momentLinks = page.locator('.lrn-vm a, .lrn-vm button, .lrn-h-video');
  if (await momentLinks.count()) {
    await momentLinks.first().click();
    await assert.doesNotReject(page.locator('dialog[open]').waitFor());
    await page.keyboard.press('Escape');
  }

  // Лаборатория: сценарий «Фермер» до конца, ловушка «сумма упущенного».
  await page.goto(LAB);
  const lab = page.locator('.lrn-labbox');
  await lab.scrollIntoViewIfNeeded();
  await lab.getByRole('button', { name: 'Фермер' }).click();
  await lab.getByRole('button', { name: /Посеять пшеницу/ }).click();
  await lab.getByRole('button', { name: 'Зафиксировать выбор' }).click();
  const reveal = lab.getByRole('button', { name: 'Узнать цену выбора' });
  if (await reveal.count()) await reveal.click();
  await assert.doesNotReject(lab.locator('.lab-result__value', { hasText: 'подсолнечник' }).waitFor());
  await lab.getByRole('button', { name: 'Нет, только лучшая альтернатива' }).click();
  await assert.doesNotReject(lab.locator('.lab-trap__fb.is-right').waitFor());

  // Прогресс сохранён и экспортируется.
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('learn:v1:topic:econ-intro')));
  assert.ok(stored.blocks['economy/ex-meanings'], 'нет прогресса упражнения');
  assert.ok(stored.labs.choice && stored.labs.choice.completed.includes('farmer'), 'нет прогресса лаборатории');
  await page.locator('[data-open=settings], [aria-controls=lrn-settings]').first().click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action=export]').click()]);
  assert.match(download.suggestedFilename(), /\.json$/);

  assert.deepEqual(errors, []);
  await context.close();
});

test('раздел на смартфоне: оглавление, без прокрутки вбок', async () => {
  const { context, page, errors } = await open({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  await page.goto(SECTION);
  await noHorizontalScroll(page);
  await page.locator('.lrn-bottombar [data-open=toc]').click();
  await assert.doesNotReject(page.locator('#lrn-toc').getByText('Почему нам приходится выбирать?').waitFor({ state: 'visible' }));
  // В оглавлении — только опубликованные параграфы.
  assert.equal(await page.locator('#lrn-toc .lrn-toc__list > li').count(), 2);
  await page.keyboard.press('Escape');
  await noHorizontalScroll(page);
  assert.deepEqual(errors, []);
  await context.close();
});

test('страницы школы, темы, лаборатории, видео и глоссария открываются без ошибок', async () => {
  const { context, page, errors } = await open({ viewport: { width: 1280, height: 900 } });
  for (const p of ['courses/', 'economics/', 'economics/introduction/', 'economics/introduction/labs/choice/',
    'economics/introduction/video/', 'economics/glossary/']) {
    const res = await page.goto(base + p + 'index.html');
    assert.equal(res.status(), 200, p);
    await noHorizontalScroll(page);
  }
  assert.deepEqual(errors, []);
  await context.close();
});
