'use strict';
/* Снимки ТЕКУЩЕГО сайта (локальный сервер, без изменений кода) для сравнения «сейчас / предлагаемое».
   node proposals/design-system/tools/shoot-current.js <папка> */
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..', '..', '..');
const out = path.resolve(process.argv[2] || path.join(__dirname, '..', 'screens', 'current'));
const port = 21000 + Math.floor(Math.random() * 500);
const base = `http://localhost:${port}/`;
const PLAN = [[4,6],[2,2,3,3,2],[2,2,4,1,3],[1,5],[1,3,1,1,2],[3],[1,2,1,2,2],[1,2,2,3,1],[2,5],[1,2,3,4],[2,4,5],[1,3],[1,3,5],[1,1,2,3,4],[1,2,1,2,1]];
const MATCHING = [2,3,5,7,8,14,15];
const CONFIGS = [
  { name: 'desktop-light', viewport: { width: 1440, height: 900 }, colorScheme: 'light' },
  { name: 'desktop-dark', viewport: { width: 1440, height: 900 }, colorScheme: 'dark' },
  { name: 'mobile-light', viewport: { width: 390, height: 844 }, colorScheme: 'light', isMobile: true, hasTouch: true },
  { name: 'mobile-dark', viewport: { width: 390, height: 844 }, colorScheme: 'dark', isMobile: true, hasTouch: true }
];
async function mark(page, n, a) {
  if (MATCHING.includes(n)) for (let r = 0; r < a.length; r++) await page.click(`.match-choice[data-row="${r}"][data-n="${a[r]}"]`);
  else for (const x of a) await page.click(`#statements .statement[data-number="${x}"] .statement__btn`);
}
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const server = spawn(process.execPath, [path.join(root, 'scripts/serve.js'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r) => server.stdout.once('data', r));
  const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  const report = [];
  try {
    for (const c of CONFIGS) {
      const ctx = await browser.newContext({ viewport: c.viewport, colorScheme: c.colorScheme, isMobile: !!c.isMobile, hasTouch: !!c.hasTouch, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const shot = async (name, full) => {
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        report.push(`${c.name} ${name}: горизонтальная прокрутка ${over}px`);
        // Полная страница: липкая шапка не попадает в середину снимка, анимации завершены.
        if (full) { await page.addStyleTag({ content: '.topbar{position:static!important}*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important}' }); await page.waitForTimeout(100); }
        await page.screenshot({ path: path.join(out, `${c.name}-${name}.png`), fullPage: !!full });
      };
      await page.goto(base + 'economics/introduction/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(300); await shot('00-topic');
      await page.goto(base + 'courses/index.html', { waitUntil: 'domcontentloaded' }); await shot('00-courses');
      await page.goto(base + 'olympiad.html', { waitUntil: 'domcontentloaded' }); await shot('00-olympiad');
      await page.goto(base + 'index.html?practicum=ECO-INT-P01', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.practicum-card[data-practicum="ECO-INT-P01"]');
      await page.locator('#practicum-field').scrollIntoViewIfNeeded();
      await shot('A-catalog', true);
      const card = page.locator('.practicum-card[data-practicum="ECO-INT-P01"]');
      await card.locator('.practicum-card__start').click();
      await card.locator('.practicum-card__confirm-yes').click();
      for (let i = 0; i < PLAN.length; i++) {
        const n = i + 1;
        await mark(page, n, PLAN[i]);
        if (n === 10) await shot('B-task-before');
        await page.click('#submit-btn');
        await page.waitForSelector('#feedback:not([hidden])');
        if (n === 10) await shot('B-task-review', true);
        await page.click('#next-btn');
      }
      await page.waitForSelector('#screen-result:not([hidden])');
      await shot('C-result', true);
      await ctx.close();
    }
  } finally { await browser.close(); server.kill(); }
  fs.writeFileSync(path.join(out, 'report.txt'), report.join('\n') + '\n');
  console.log(report.join('\n'));
})().catch((e) => { console.error(e); process.exit(1); });
