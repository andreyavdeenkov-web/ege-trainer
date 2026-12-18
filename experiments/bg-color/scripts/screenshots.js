/*
 * Скриншоты этапа 2: оригинал и две цветовые системы на ключевых экранах платформы.
 * Запуск (сервер должен работать: npm start):
 *   node experiments/bg-color/scripts/screenshots.js
 * Одинаковые параметры для всех вариантов: Chromium, светлая тема, ru-RU, шрифт по умолчанию;
 * десктоп — окно 1440×900, масштаб 1×; мобильный — 390×844, масштаб 2×; полная высота страницы.
 */
const path = require('path');
const { chromium } = require('playwright');
const X = require('../variants.js');

const ORIGIN = process.env.ORIGIN || 'http://localhost:8080';
const OUT = path.join(__dirname, '..', 'screenshots', 'stage2');
const VARIANTS = (process.env.VARIANTS || 'orig,neutral,lavender').split(',');
const VIEWPORTS = [
  { id: 'desktop', width: 1440, height: 900, dsf: 1 },
  { id: 'mobile', width: 390, height: 844, dsf: 2 },
];
const page = (id) => X.PAGES.find((p) => p.id === id).url;
const SCREENS = [
  { id: '1-topic', url: page('topic') },
  { id: '2-book-why-choose', url: page('book') },
  { id: '3-book-economy', url: page('book2') },
  { id: '4-lab-choice', url: page('lab'), prepare: async (p) => {
    await p.getByRole('button', { name: /Новые наушники/ }).click();
    await p.getByRole('button', { name: /Неделя в горах/ }).click();
  } },
  { id: '5-video', url: page('video') },
  { id: '6-trainer-start', url: page('trainer') },
  { id: '7-trainer-task', url: page('trainer'), prepare: async (p) => {
    await p.locator('.practicum-card__start').first().click();
    await p.locator('.practicum-card__confirm-yes').first().click();
    await p.waitForTimeout(400);
    // Отметить один вариант ответа, чтобы были видны состояния выбора
    await p.getByText('прибыль', { exact: true }).first().click({ timeout: 3000 }).catch(() => {});
  } },
];

const ONLY = process.env.SCREENS ? process.env.SCREENS.split(',') : null; // напр. SCREENS=1-topic,7-trainer-task

(async () => {
  const fs = require('fs'); fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const vp of VIEWPORTS) {
    for (const s of SCREENS) {
      if (ONLY && !ONLY.includes(s.id)) continue;
      for (const v of VARIANTS) {
        const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.dsf, colorScheme: 'light', locale: 'ru-RU', reducedMotion: 'reduce' });
        const p = await ctx.newPage();
        await p.goto(ORIGIN + s.url, { waitUntil: 'load' });
        await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
        if (s.prepare) await s.prepare(p);
        await p.addScriptTag({ path: path.join(__dirname, '..', 'variants.js') });
        await p.evaluate(({ id, origin }) => window.BG_EXPERIMENT.apply(document, id, { origin, illustrations: 'system' }), { id: v, origin: ORIGIN });
        await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
        // Ленивые картинки: прокрутить страницу целиком, затем дождаться загрузки (не дольше 5 с)
        await p.evaluate(async () => {
          document.querySelectorAll('img[loading=lazy]').forEach((i) => { i.loading = 'eager'; });
          for (let y = 0; y < document.body.scrollHeight; y += innerHeight) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); }
          await document.fonts.ready;
          await Promise.race([
            Promise.all([...document.images].map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))),
            new Promise((r) => setTimeout(r, 5000)),
          ]);
          scrollTo(0, 0);
        });
        await p.waitForTimeout(150);
        const file = path.join(OUT, `${vp.id}_${s.id}_${v}.png`);
        await p.screenshot({ path: file, fullPage: true });
        await ctx.close();
        process.stdout.write('.');
      }
    }
  }
  await browser.close();
  console.log('\nготово:', OUT);
})();
