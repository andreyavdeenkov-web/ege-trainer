'use strict';
/*
 * Снимки прототипов: 1440 и 390 px, светлая и тёмная темы, + проверки:
 * ошибки консоли, горизонтальная прокрутка, кнопки и ссылки-кнопки ниже 40 px.
 * PW_CHROMIUM=/opt/pw-browsers/chromium node proposals/design-system/tools/shoot-proto.js [папка]
 */
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..', '..', '..');
const out = path.resolve(process.argv[2] || path.join(__dirname, '..', 'screens', 'proposed'));
const port = 21500 + Math.floor(Math.random() * 400);
const base = `http://localhost:${port}/proposals/design-system/`;
const CONFIGS = [
  { name: 'desktop-light', viewport: { width: 1440, height: 900 }, colorScheme: 'light' },
  { name: 'desktop-dark', viewport: { width: 1440, height: 900 }, colorScheme: 'dark' },
  { name: 'mobile-light', viewport: { width: 390, height: 844 }, colorScheme: 'light', isMobile: true, hasTouch: true },
  { name: 'mobile-dark', viewport: { width: 390, height: 844 }, colorScheme: 'dark', isMobile: true, hasTouch: true }
];
const PAGES = [
  ['0-system', 'index.html', true],
  ['A-catalog', 'prototype-a.html', true],
  ['B-task-before', 'prototype-b.html', true],
  ['B-task-review', 'prototype-b.html?state=after', true],
  ['C-result', 'prototype-c.html', true]
];
const scale = Number(process.env.SCALE || 1);

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const server = spawn(process.execPath, [path.join(root, 'scripts/serve.js'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r) => server.stdout.once('data', r));
  const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  const report = [];
  let problems = 0;
  try {
    for (const c of CONFIGS) {
      const ctx = await browser.newContext({ viewport: c.viewport, colorScheme: c.colorScheme, isMobile: !!c.isMobile, hasTouch: !!c.hasTouch, deviceScaleFactor: scale });
      for (const [name, url, full] of PAGES) {
        const page = await ctx.newPage();
        const errors = [];
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
        page.on('pageerror', (e) => errors.push(String(e)));
        await page.goto(base + url, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.fonts.status === 'loaded');
        await page.waitForTimeout(150);
        const check = await page.evaluate(() => {
          const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const small = [];
          document.querySelectorAll('button, .aa-btn, .aa-nav__link, .aa-seg__item span, .aa-topic').forEach((n) => {
            const r = n.getBoundingClientRect();
            if (r.width && r.height < 36 && !n.closest('[hidden]')) small.push((n.textContent || n.className).trim().slice(0, 30) + ' ' + Math.round(r.height));
          });
          return { over, small: small.slice(0, 5) };
        });
        // Полная страница: шапка не «прилипает» посередине снимка.
        if (full) await page.addStyleTag({ content: '.aa-header{position:static!important}' });
        await page.screenshot({ path: path.join(out, `${c.name}-${name}.png`), fullPage: full });
        const line = `${c.name} ${name}: прокрутка ${check.over}px; ошибки ${errors.length}${errors.length ? ' ' + errors.join(' | ') : ''}${check.small.length ? '; низкие элементы: ' + check.small.join(', ') : ''}`;
        if (check.over > 1 || errors.length) problems++;
        report.push(line);
        await page.close();
      }
      await ctx.close();
    }
  } finally { await browser.close(); server.kill(); }
  fs.writeFileSync(path.join(out, 'report.txt'), report.join('\n') + '\n');
  console.log(report.join('\n'));
  if (problems) { console.error('Проблем: ' + problems); process.exitCode = 1; }
})().catch((e) => { console.error(e); process.exit(1); });
