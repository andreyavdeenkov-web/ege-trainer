'use strict';
// node shoot-stage1.js <корень сайта> <папка снимков>
const path = require('node:path'), fs = require('node:fs');
const { spawn } = require('node:child_process');
const { chromium } = require('/home/user/ege-trainer/node_modules/playwright');
const root = path.resolve(process.argv[2]); const out = path.resolve(process.argv[3]);
const port = 22000 + Math.floor(Math.random() * 3000); const base = `http://localhost:${port}/`;
const PLAN = [[4,6],[2,2,3,3,2],[2,2,4,1,3],[1,5],[1,3,1,1,2],[3],[1,2,1,2,2],[1,2,2,3,1],[2,5],[1,2,3,4],[2,4,5],[1,3],[1,3,5],[1,1,2,3,4],[1,2,1,2,1]];
const MATCHING = [2,3,5,7,8,14,15];
const W = [320, 390, 768, 1440];
const FREEZE = '.topbar{position:static!important}*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important;caret-color:transparent!important}';
async function mark(page, n, a) {
  if (MATCHING.includes(n)) for (let r = 0; r < a.length; r++) await page.click(`.match-choice[data-row="${r}"][data-n="${a[r]}"]`);
  else for (const x of a) await page.click(`#statements .statement[data-number="${x}"] .statement__btn`);
}
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const server = spawn(process.execPath, [path.join(root, 'scripts/serve.js'), String(port)], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r) => server.stdout.once('data', r));
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const report = [];
  try {
    for (const w of W) for (const scheme of ['light', 'dark']) {
      const name = `${w}-${scheme}`;
      const mobile = w < 768;
      const ctx = await browser.newContext({ viewport: { width: w, height: mobile ? 800 : (w === 768 ? 1024 : 900) }, colorScheme: scheme, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      const shot = async (id) => {
        await page.addStyleTag({ content: FREEZE }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(150);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        report.push(`${name} ${id}: прокрутка ${over}px`);
        await page.screenshot({ path: path.join(out, `${name}--${id}.png`), fullPage: true });
      };
      const go = async (u) => { await page.goto(base + u, { waitUntil: 'load' }); };
      for (const [id, u] of [['learn-courses', 'courses/index.html'], ['learn-economics', 'economics/index.html'], ['learn-topic', 'economics/introduction/index.html'],
        ['learn-book-economy', 'economics/introduction/book/economy/index.html'], ['learn-book-why', 'economics/introduction/book/why-choose/index.html'],
        ['learn-lab', 'economics/introduction/labs/choice/index.html'], ['learn-video', 'economics/introduction/video/index.html'], ['learn-glossary', 'economics/glossary/index.html'],
        ['ege-start', 'index.html'], ['olymp-home', 'olympiad.html'], ['preview-poznanie', 'preview-poznanie.html'], ['preview-cognition', 'preview-cognition.html']]) { await go(u); await shot(id); }
      await go('olympiad.html'); await page.locator('#olympiad-list a, #olympiad-list button').first().click(); await page.waitForTimeout(300); await shot('olymp-olympiad');
      await go('index.html?practicum=ECO-INT-P01');
      await page.waitForSelector('.practicum-card[data-practicum="ECO-INT-P01"]');
      await shot('ege-catalog');
      const card = page.locator('.practicum-card[data-practicum="ECO-INT-P01"]');
      await card.locator('.practicum-card__start').click();
      await card.locator('.practicum-card__confirm-yes').click();
      for (let i = 0; i < PLAN.length; i++) {
        const n = i + 1;
        await mark(page, n, PLAN[i]);
        if (n === 10 || n === 2) await shot(`ege-task${n}-before`);
        await page.click('#submit-btn'); await page.waitForSelector('#feedback:not([hidden])');
        if (n === 10 || n === 2) await shot(`ege-task${n}-review`);
        await page.click('#next-btn');
      }
      await page.waitForSelector('#screen-result:not([hidden])'); await shot('ege-result');
      if (errors.length) report.push(`${name} ОШИБКИ: ${errors.join(' | ')}`);
      await ctx.close();
    }
  } finally { await browser.close(); server.kill(); }
  fs.writeFileSync(path.join(out, 'report.txt'), report.join('\n') + '\n');
  console.log(report.filter((l) => !/ 0px$/.test(l)).join('\n') || 'без прокрутки и ошибок');
})().catch((e) => { console.error(e); process.exit(1); });
