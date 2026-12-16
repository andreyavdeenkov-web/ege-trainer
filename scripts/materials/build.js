#!/usr/bin/env node
'use strict';
/**
 * Сборка учебных материалов серии в PDF (рабочие тетради, пособия, листы).
 *
 *   node scripts/materials/build.js materials/workbooks/economics/01-introduction/build.json
 *
 * build.json: { "documents": [ { "html": "workbook.html", "mode": "fill", "out": "dist/….pdf",
 *               "form": true, "title": "…", "subject": "…" } ] }   (пути — относительно build.json)
 *
 * Конвейер (тот же, что у рабочего конспекта): HTML + series.css → печать Chromium (Playwright) →
 * pdf-lib добавляет поля AcroForm по координатам элементов с data-field (их размечает workbook.js).
 * Атрибут data-comb="N" у однострочного поля делает его «гребёнкой» из N клеток (ответ цифрами).
 * Поля: шрифт Manrope Medium (встроен целиком — кириллица и ₽ доступны при вводе), цвет «чернил» как в конспекте.
 * Сборка останавливается, если содержимое страницы не помещается в рамку или имена полей повторяются.
 *
 * Chromium: по умолчанию — из установленного Playwright; иначе укажите CHROMIUM_PATH.
 */
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { PDFDocument, PDFName, PDFString, PDFHexString, rgb } = require('pdf-lib');
const fontkit = require('@pdf-lib/fontkit');

const ROOT = path.resolve(__dirname, '..', '..');
const FONT = path.join(ROOT, 'materials', 'design-system', 'fonts', 'Manrope-Medium.ttf');
const INK = rgb(0.19, 0.15, 0.55);           // цвет вводимого текста, как в полях конспекта
const PX = 595.28 / 794;                     // 1 CSS px в пунктах PDF

async function launch() {
  try { return await chromium.launch(); } catch (e) {
    const p = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
    if (fs.existsSync(p)) return chromium.launch({ executablePath: p });
    throw e;
  }
}

async function render(browser, doc, baseDir) {
  const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
  const url = 'file://' + path.resolve(baseDir, doc.html) + '?mode=' + (doc.mode || 'fill');
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  if (errors.length) throw new Error(doc.html + ': ошибки на странице:\n' + errors.join('\n'));

  // 1) проверка вёрстки: содержимое не выходит за рамку
  const overflow = await page.evaluate(() => {
    const bad = [];
    document.querySelectorAll('.page').forEach((pg, i) => {
      const body = pg.querySelector('.body');
      if (!body) return;
      const lim = body.getBoundingClientRect();
      body.querySelectorAll('*').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return;
        if (r.bottom > lim.bottom + 1.5 || r.right > lim.right + 12) bad.push(`стр. ${i + 1}: ${el.tagName.toLowerCase()}.${el.className} (${Math.round(r.bottom - lim.bottom)}px вниз, ${Math.round(r.right - lim.right)}px вправо)`);
      });
    });
    return bad.slice(0, 15);
  });
  if (overflow.length && process.env.PREVIEW) console.warn('ВНИМАНИЕ (PREVIEW): ' + overflow.join('; '));
  else if (overflow.length) throw new Error(doc.html + ': содержимое выходит за рамку страницы:\n' + overflow.join('\n'));

  // 2) координаты полей
  const fields = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('[data-field]').forEach((el) => {
      const pg = el.closest('.page');
      const pr = pg.getBoundingClientRect();
      const task = el.closest('[data-task]');
      const head = task && task.querySelector('h3, .q');
      const tip = (el.dataset.tip || (head ? head.textContent : '') || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      const rect = (r) => ({ x: r.left - pr.left, y: r.top - pr.top, w: r.width, h: r.height });
      const f = { name: el.dataset.field, type: el.dataset.type, page: Number(pg.dataset.index), tip,
        cls: el.className, size: Number(el.dataset.size || 0), comb: Number(el.dataset.comb || 0), rect: rect(el.getBoundingClientRect()), align: el.dataset.align || '' };
      if (f.type === 'radio') f.options = Array.from(el.querySelectorAll('.dot')).map((d) => rect(d.getBoundingClientRect()));
      out.push(f);
    });
    return out;
  });

  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  await page.close();
  return { pdf, fields };
}

async function addForm(pdfBytes, fields, doc) {
  const pdfDoc = await PDFDocument.load(pdfBytes);
  pdfDoc.registerFontkit(fontkit);
  const font = await pdfDoc.embedFont(fs.readFileSync(FONT), { subset: false });
  const form = pdfDoc.getForm();
  const pages = pdfDoc.getPages();
  for (const f of fields) {
    const pg = pages[f.page];
    const H = pg.getHeight();
    const inset = f.cls.includes('ans') ? 5 : f.cls.includes('box') ? 2 : 1;
    const r = f.rect;
    const x = (r.x + inset) * PX;
    const w = (r.w - 2 * inset) * PX;
    const h = (r.h - 2 * inset - (f.cls.includes('blank') ? 1 : 0)) * PX;
    const y = H - (r.y + inset) * PX - h;
    if (f.type === 'radio') {
      const rg = form.createRadioGroup(f.name);
      f.options.forEach((o, k) => {
        rg.addOptionToPage(String(k + 1), pg, { x: (o.x + 1) * PX, y: H - (o.y + o.h - 1) * PX, width: (o.w - 2) * PX, height: (o.h - 2) * PX,
          textColor: INK, backgroundColor: undefined, borderColor: undefined, borderWidth: 0 });
      });
      setTip(rg, f.tip);
      continue;
    }
    const tf = form.createTextField(f.name);
    const multi = f.type === 'multi';
    if (multi) tf.enableMultiline(); else if (!f.cls.includes('blank')) tf.enableScrolling();
    tf.disableRichFormatting && tf.disableRichFormatting();
    tf.addToPage(pg, { x, y, width: w, height: h, font, textColor: INK, backgroundColor: undefined, borderColor: undefined, borderWidth: 0 });
    tf.setFontSize(f.size || (multi && f.cls.includes('cell') ? 8.5 : multi ? 10.5 : f.cls.includes('box') ? 11 : 10.5));
    if (f.cls.includes('box') || f.align === 'center') tf.setAlignment(1);
    // data-comb="N": поле-«гребёнка» из N клеток (ответ цифрами в заданиях ЕГЭ); без атрибута поведение прежнее
    if (f.comb && !multi) { tf.setMaxLength(f.comb); tf.enableCombing(); }
    setTip(tf, f.tip);
  }
  form.updateFieldAppearances(font);
  // Chromium помечает страницы /Tabs /S (порядок по структуре), но поля не входят в дерево структуры:
  // убираем ключ, чтобы просмотрщики обходили поля в порядке их добавления — это порядок вёрстки.
  for (const pg of pages) pg.node.delete(PDFName.of('Tabs'));
  pdfDoc.setTitle(doc.title || '');
  pdfDoc.setAuthor('Андрей Авдеенков · Философия и социальные науки');
  pdfDoc.setSubject(doc.subject || '');
  pdfDoc.setCreator('learn.avdeenkov.com · materials build');
  pdfDoc.setProducer('Chromium + pdf-lib');
  pdfDoc.setLanguage('ru-RU');
  return pdfDoc.save();
}

function setTip(field, tip) {
  if (!tip) return;
  field.acroField.dict.set(PDFName.of('TU'), PDFHexString.fromText(tip));
}

async function main() {
  const manifest = process.argv[2];
  if (!manifest) { console.error('Укажите build.json'); process.exit(1); }
  const baseDir = path.dirname(path.resolve(manifest));
  const cfg = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  const only = process.argv[3];
  const browser = await launch();
  try {
    for (const doc of cfg.documents) {
      if (only && !doc.out.includes(only)) continue;
      const t0 = Date.now();
      const { pdf, fields } = await render(browser, doc, baseDir);
      let bytes = pdf;
      if (doc.form) bytes = await addForm(pdf, fields, doc);
      else {
        const d = await PDFDocument.load(pdf);
        d.setTitle(doc.title || ''); d.setAuthor('Андрей Авдеенков · Философия и социальные науки'); d.setSubject(doc.subject || '');
        d.setCreator('learn.avdeenkov.com · materials build'); d.setProducer('Chromium + pdf-lib'); d.setLanguage('ru-RU');
        bytes = await d.save();
      }
      const out = path.resolve(baseDir, doc.out);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, bytes);
      if (doc.form) fs.writeFileSync(out.replace(/\.pdf$/, '.fields.json'), JSON.stringify(fields.map(({ name, type, page, tip }) => ({ name, type, page: page + 1, tip })), null, 1));
      console.log(`${doc.out}: ${doc.form ? fields.length + ' полей, ' : ''}${Math.round(bytes.length / 1024)} КБ, ${Date.now() - t0} мс`);
    }
  } finally { await browser.close(); }
}
main().catch((e) => { console.error(e.message || e); process.exit(1); });
