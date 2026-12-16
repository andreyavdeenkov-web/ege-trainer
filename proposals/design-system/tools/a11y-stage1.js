'use strict';
// node a11y-stage1.js <корень сайта>  — контраст текста и видимость фокуса при Tab
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('/home/user/ege-trainer/node_modules/playwright');
const root = path.resolve(process.argv[2]);
const port = 25000 + Math.floor(Math.random() * 3000); const base = `http://localhost:${port}/`;
const PAGES = ['index.html', 'index.html?practicum=ECO-INT-P01', 'olympiad.html', 'courses/index.html', 'economics/introduction/index.html',
  'economics/introduction/book/economy/index.html', 'economics/introduction/labs/choice/index.html', 'economics/glossary/index.html', 'preview-poznanie.html'];
function contrastScan() {
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const blend = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
  const bgOf = (el) => { const layers = []; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none' && !cs.backgroundImage.startsWith('url')) return null; const c = parse(cs.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } } let res = { r: 255, g: 255, b: 255, a: 1 }; for (let i = layers.length - 1; i >= 0; i--) res = blend(layers[i], res); return res; };
  const out = []; const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const t = walker.currentNode; if (!t.textContent.trim()) continue; const el = t.parentElement; if (seen.has(el)) continue; seen.add(el);
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === 'hidden' || +cs.opacity === 0 || el.closest('[hidden],[aria-hidden="true"]')) continue;
    if (el.closest('.sr-only, .visually-hidden') || (r.width <= 1 && r.height <= 1)) continue;
    const fg = parse(cs.color); const bg = bgOf(el); if (!fg || !bg) continue;
    const f = blend(fg, bg); const L1 = lum(f), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700; const large = size >= 24 || (bold && size >= 18.66);
    const need = large ? 3 : 4.5; const disabled = !!el.closest(':disabled,[aria-disabled="true"]');
    if (ratio < need && !disabled) out.push(`${ratio.toFixed(2)} (<${need}) «${t.textContent.trim().slice(0, 40)}» ${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`);
  }
  return out;
}
(async () => {
  const server = spawn(process.execPath, [path.join(root, 'scripts/serve.js'), String(port)], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r) => server.stdout.once('data', r));
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  try {
    for (const scheme of ['light', 'dark']) for (const w of [390, 1440]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: scheme }); const page = await ctx.newPage();
      for (const u of PAGES) {
        await page.goto(base + u, { waitUntil: 'load' }); await page.waitForTimeout(200);
        const low = await page.evaluate(contrastScan);
        // Tab: первые 12 фокусируемых элементов — фокус виден (outline или box-shadow)
        const noFocus = [];
        for (let i = 0; i < 12; i++) {
          await page.keyboard.press('Tab');
          const info = await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const cs = getComputedStyle(e); const vis = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none'; return { vis, d: `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} «${(e.textContent || '').trim().slice(0, 25)}»` }; });
          if (info && !info.vis) noFocus.push(info.d);
        }
        console.log(`${scheme} ${w} ${u}: контраст<норма ${low.length}${low.length ? '\n   ' + [...new Set(low)].slice(0, 8).join('\n   ') : ''}; фокус не виден: ${noFocus.length}${noFocus.length ? ' ' + [...new Set(noFocus)].join('; ') : ''}`);
      }
      await ctx.close();
    }
  } finally { await browser.close(); server.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });
