/*
 * Автоматическая проверка контраста на реальных страницах для каждого варианта.
 * Запуск (сервер: npm start):  node experiments/bg-color/scripts/contrast-audit.js
 * Для каждого видимого текстового элемента: цвет текста против фактического фона
 * (ближайший непрозрачный предок, с учётом полупрозрачных слоёв). Для интерактивных
 * элементов: контраст рамки с фоном вокруг (WCAG 1.4.11, нужно ≥ 3:1, если рамка — единственная граница).
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const X = require('../variants.js');
const ORIGIN = process.env.ORIGIN || 'http://localhost:8080';
const VARIANTS = (process.env.VARIANTS || 'orig,neutral,lavender,neutral-alt,lavender-alt').split(',');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'variants.js'), 'utf8');
const SCREENS = [
  ['topic', '/economics/introduction/index.html'],
  ['book-why-choose', '/economics/introduction/book/why-choose/index.html'],
  ['book-economy', '/economics/introduction/book/economy/index.html'],
  ['lab', '/economics/introduction/labs/choice/index.html'],
  ['video', '/economics/introduction/video/index.html'],
  ['trainer-start', '/index.html?practicum=ECO-INT-P01'],
  ['trainer-task', '/index.html?practicum=ECO-INT-P01', async (p) => {
    await p.locator('.practicum-card__start').first().click();
    await p.locator('.practicum-card__confirm-yes').first().click();
    await p.waitForTimeout(300);
  }],
];

function measure() {
  const parse = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const a = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [a[0], a[1], a[2], a.length > 3 ? a[3] : 1]; };
  const lum = ([r, g, b]) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const over = (top, under) => { const a = top[3]; return [top[0] * a + under[0] * (1 - a), top[1] * a + under[1] * (1 - a), top[2] * a + under[2] * (1 - a), 1]; };
  const hasImageBg = (cs) => cs.backgroundImage && cs.backgroundImage !== 'none';
  function bgOf(el) {
    const layers = []; let n = el;
    while (n && n.nodeType === 1) {
      const cs = getComputedStyle(n);
      if (hasImageBg(cs) && !/radial-gradient\(circle, rgba\(96, 70, 224/.test(cs.backgroundImage)) return null; // градиент/картинка — пропускаем
      const c = parse(cs.backgroundColor);
      if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break; }
      n = n.parentElement;
    }
    let col = [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i--) col = over(layers[i], col);
    return col;
  }
  const visible = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.1 && !el.closest('[hidden],[aria-hidden="true"] svg'); };
  const text = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el) || /^(SCRIPT|STYLE|SVG|PATH|IMG|IFRAME|svg|path)$/.test(el.tagName)) continue;
    const own = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim().length > 1);
    if (!own) continue;
    const cs = getComputedStyle(el);
    const bg = bgOf(el); if (!bg) continue;
    const fg = over(parse(cs.color), bg);
    const size = parseFloat(cs.fontSize), w = +cs.fontWeight;
    const large = size >= 24 || (size >= 18.66 && w >= 700);
    const disabled = el.closest(':disabled,[aria-disabled="true"]');
    text.push({ sel: el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : ''), txt: el.textContent.trim().slice(0, 40), ratio: +cr(fg, bg).toFixed(2), need: large ? 3 : 4.5, disabled: !!disabled });
  }
  const ui = [];
  for (const el of document.querySelectorAll('button, a.lrn-btn, a.btn, input, select, textarea, label, [role=button], summary, .lrn-chip, [class*=option], [class*=step]')) {
    if (!visible(el)) continue;
    const cs = getComputedStyle(el);
    const bw = parseFloat(cs.borderTopWidth); const bc = parse(cs.borderTopColor);
    if (!bw || !bc || bc[3] === 0 || cs.borderTopStyle === 'none') continue;
    const around = el.parentElement ? bgOf(el.parentElement) : null; if (!around) continue;
    const own = parse(cs.backgroundColor);
    const fill = own && own[3] > 0 ? over(own, around) : around;
    const border = over(bc, around);
    // Граница не нужна, если заливка сама отличается от фона на ≥ 3:1
    if (cr(fill, around) >= 3) continue;
    ui.push({ sel: el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/)[0] : ''), ratio: +cr(border, around).toFixed(2), disabled: !!el.closest(':disabled,[aria-disabled="true"]') });
  }
  return { text, ui };
}

(async () => {
  const b = await chromium.launch();
  const rows = [];
  for (const [id, url, prepare] of SCREENS) {
    for (const v of VARIANTS) {
      const p = await b.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
      await p.goto(ORIGIN + url, { waitUntil: 'load' });
      if (prepare) await prepare(p);
      await p.evaluate(({ src, v, origin }) => { (0, eval)(src.replace('(this)', '(window)')); window.BG_EXPERIMENT.apply(document, v, { origin }); }, { src: SRC, v, origin: ORIGIN });
      await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
      await p.waitForTimeout(200);
      const { text, ui } = await p.evaluate(measure);
      const t = text.filter((x) => !x.disabled), fails = t.filter((x) => x.ratio < x.need);
      const uiF = ui.filter((x) => !x.disabled && x.ratio < 3);
      rows.push({ screen: id, variant: v, textCount: t.length, textMin: Math.min(...t.map((x) => x.ratio)), textMedian: t.map((x) => x.ratio).sort((a, b) => a - b)[Math.floor(t.length / 2)],
        textFails: fails.length, failSamples: [...new Set(fails.map((x) => `${x.sel} ${x.ratio}/${x.need}`))].slice(0, 6),
        uiCount: ui.length, uiBelow3: uiF.length, uiMin: ui.length ? Math.min(...ui.map((x) => x.ratio)) : null, uiSamples: [...new Set(uiF.map((x) => `${x.sel} ${x.ratio}`))].slice(0, 6) });
      await p.close();
      process.stdout.write('.');
    }
  }
  await b.close();
  const out = path.join(__dirname, '..', 'contrast-audit.json');
  fs.writeFileSync(out, JSON.stringify(rows, null, 2));
  console.log('\n' + rows.map((r) => `${r.screen.padEnd(16)} ${r.variant.padEnd(13)} текст: n=${r.textCount} min=${r.textMin} med=${r.textMedian} ниже нормы=${r.textFails} | рамки: n=${r.uiCount} <3:1=${r.uiBelow3} min=${r.uiMin}`).join('\n'));
})();
