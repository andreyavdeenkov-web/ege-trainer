'use strict';

/**
 * Браузерные тесты страниц школы: лекция 1.1 «Гражданского права».
 * Видео по нажатию, юридическая лаборатория (ответ → разбор, восстановление
 * после перезагрузки, ключи localStorage), работа без JavaScript,
 * мобильная вёрстка без горизонтальной прокрутки, переходы между уровнями.
 *
 * Запуск: npm run test:e2e
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..', '..');
const port = 21000 + Math.floor(Math.random() * 1000);
const base = `http://localhost:${port}/`;
const lectureUrl = base + 'school/social/civil-law/1-1/';
const LAB = '[data-lab="CVL-1-1-LAB-1"]';

let server;
let browser;

test.before(async () => {
  server = spawn(process.execPath, [path.join(root, 'scripts/serve.js'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => {
    server.stdout.once('data', resolve);
    server.once('error', reject);
  });
  browser = await chromium.launch();
});

test.after(async () => {
  if (browser) await browser.close();
  if (server) server.kill();
});

async function openPage(options = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  // Внешние ресурсы (YouTube) в тестах не загружаются.
  await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { context, page, errors };
}

test('лаборатория: разбор открывается после ответа и восстанавливается после перезагрузки', async () => {
  const { context, page, errors } = await openPage();
  await page.goto(lectureUrl);
  const lab = page.locator(LAB);
  const analysis = lab.locator('[data-lab-analysis]');
  const reveal = lab.locator('[data-lab-reveal]');

  assert.equal(await analysis.isVisible(), false, 'до ответа разбор скрыт');
  assert.equal(await reveal.isDisabled(), true, 'без ответа сравнивать не с чем');

  await lab.locator('[data-lab-answer]').fill('Основание: договор и закон. Вопрос: откуда взялась обязанность?');
  assert.equal(await reveal.isDisabled(), false);
  assert.equal(await lab.locator('[data-lab-reveal-paper]').isVisible(), false, 'есть ответ — кнопка «в тетради» не нужна');
  await page.waitForFunction(() => /сохранён/.test(document.querySelector('[data-lab-status]').textContent));

  await reveal.click();
  assert.equal(await analysis.isVisible(), true);
  assert.match(await analysis.textContent(), /Встречное предоставление/);
  assert.equal(await page.evaluate(() => document.activeElement.hasAttribute('data-lab-analysis')), true, 'фокус переходит к разбору');

  await page.reload();
  assert.match(await lab.locator('[data-lab-answer]').inputValue(), /откуда взялась обязанность/);
  assert.equal(await analysis.isVisible(), true, 'открытый разбор остаётся открытым');

  const keys = await page.evaluate(() => Object.keys(localStorage));
  assert.deepEqual(keys, ['sch:v1:lab:CVL-1-1-LAB-1']);
  const saved = JSON.parse(await page.evaluate(() => localStorage.getItem('sch:v1:lab:CVL-1-1-LAB-1')));
  assert.equal(saved.revealed, true);
  assert.equal(saved.revealedBy, 'answer');

  await lab.locator('[data-lab-hide]').click();
  assert.equal(await analysis.isVisible(), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test('лаборатория: «Ответ записан в тетради» открывает разбор без ответа на странице', async () => {
  const { context, page } = await openPage();
  await page.goto(lectureUrl);
  const lab = page.locator(LAB);
  await lab.locator('[data-lab-reveal-paper]').click();
  assert.equal(await lab.locator('[data-lab-analysis]').isVisible(), true);
  const saved = JSON.parse(await page.evaluate(() => localStorage.getItem('sch:v1:lab:CVL-1-1-LAB-1')));
  assert.equal(saved.revealedBy, 'notebook');
  await context.close();
});

test('видео: плеер загружается только по нажатию, через youtube-nocookie', async () => {
  const { context, page } = await openPage();
  await page.goto(lectureUrl);
  assert.equal(await page.locator('iframe').count(), 0, 'до нажатия плеер не загружается');
  await page.locator('[data-video-play]').click();
  const src = await page.locator('.video iframe').getAttribute('src');
  assert.match(src, /^https:\/\/www\.youtube-nocookie\.com\/embed\/L2auzTZSPM8\?autoplay=1/);
  assert.match(await page.locator('.video iframe').getAttribute('title'), /Почему гражданское право называется гражданским/);
  await context.close();
});

test('без JavaScript: разбор доступен, поле ответа скрыто, видео — ссылка на YouTube', async () => {
  const { context, page } = await openPage({ javaScriptEnabled: false });
  await page.goto(lectureUrl);
  assert.equal(await page.locator(`${LAB} [data-lab-analysis]`).isVisible(), true);
  assert.equal(await page.locator(`${LAB} [data-lab-workspace]`).isVisible(), false);
  assert.equal(await page.locator('[data-video-play]').getAttribute('href'), 'https://www.youtube.com/watch?v=L2auzTZSPM8');
  await context.close();
});

test('смартфон: нет горизонтальной прокрутки на всех уровнях, тёмная тема', async () => {
  const { context, page, errors } = await openPage({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  for (const url of ['school/', 'school/social/', 'school/social/civil-law/', 'school/social/civil-law/1-1/']) {
    await page.goto(base + url);
    const [scroll, width] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    assert.ok(scroll <= width, `${url}: ширина ${scroll} > ${width}`);
  }
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert.notEqual(bg, 'rgb(255, 255, 255)');
  assert.deepEqual(errors, []);
  await context.close();
});

test('переходы: школа → направление → курс → лекция и обратно к курсу', async () => {
  const { context, page } = await openPage();
  await page.goto(base + 'school/');
  await page.getByRole('link', { name: /^Гражданское право/ }).first().click();
  await page.waitForURL(/\/school\/social\/civil-law\/$/);
  await page.locator('a.lecture-card').first().click();
  await page.waitForURL(/\/school\/social\/civil-law\/1-1\/$/);
  assert.equal(await page.locator('h1').textContent(), 'Почему гражданское право называется гражданским?');
  await page.getByRole('link', { name: /Все лекции курса/ }).click();
  await page.waitForURL(/\/school\/social\/civil-law\/$/);
  await page.locator('.crumbs a', { hasText: 'Школа социальных наук' }).click();
  await page.waitForURL(/\/school\/social\/$/);
  await context.close();
});

test('материалы: PDF слайдов и превью отдаются сервером', async () => {
  for (const file of ['slides-1-1.pdf', 'preview.webp']) {
    const res = await fetch(lectureUrl + file);
    assert.equal(res.status, 200, file);
  }
});
