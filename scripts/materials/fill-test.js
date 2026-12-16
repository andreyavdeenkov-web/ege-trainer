'use strict';
/**
 * Тест заполнения формы: записывает во все поля кириллический текст (включая ₽, ≈, ё),
 * в многострочные — длинный ответ, в переключатели — вариант; сохраняет копию и список ожидаемых значений.
 *   node scripts/materials/fill-test.js <тетрадь.pdf> <заполненная.pdf>
 * Если доступен pdfjs-dist (переменная PDFJS — путь к pdf.mjs), форма дополнительно читается движком pdf.js.
 * Затем: python3 scripts/materials/check_pdf.py <тетрадь.pdf> --filled <заполненная.pdf> <заполненная.expected.json>
 */
const fs = require('node:fs');
const path = require('node:path');
const { PDFDocument, PDFTextField, PDFRadioGroup } = require('pdf-lib');
const fontkit = require('@pdf-lib/fontkit');

const FONT = path.join(__dirname, '../../materials/design-system/fonts/Manrope-Medium.ttf');
const LONG = 'Альтернативная стоимость — ценность лучшей из упущенных возможностей. Ёлка, щука, объём: 450 тыс. ₽ ≈ 0,22 т. ';

(async () => {
  const [src, out] = process.argv.slice(2);
  const doc = await PDFDocument.load(fs.readFileSync(src));
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fs.readFileSync(FONT), { subset: false });
  const form = doc.getForm();
  const expected = {};
  let k = 0;
  for (const f of form.getFields()) {
    const name = f.getName();
    if (f instanceof PDFTextField) {
      const multi = f.isMultiline();
      const max = f.getMaxLength();
      // поля-«гребёнки» (data-comb) ограничены по длине: заполняем цифрами ответа ЕГЭ
      const v = max ? '1234567890'.slice(0, max) : multi ? LONG.repeat(2).trim() : (name.match(/_(s\d+_vn|n\d|h\d|m\d|o\d|e\d+_n|ab|bc|cd|de|ef|where)$/) ? 'Н' : `Ответ ${++k}: ₽ ≈ ё`);
      f.setText(v);
      expected[name] = v;
    } else if (f instanceof PDFRadioGroup) {
      const opts = f.getOptions();
      f.select(opts[opts.length - 1]);
      expected[name] = opts[opts.length - 1];
    }
  }
  form.updateFieldAppearances(font);
  fs.writeFileSync(out, await doc.save());
  fs.writeFileSync(out.replace(/\.pdf$/, '.expected.json'), JSON.stringify(expected, null, 1));
  console.log(`Заполнено полей: ${Object.keys(expected).length} → ${out}`);

  if (process.env.PDFJS) {
    const pdfjs = await import(process.env.PDFJS);
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(out)), disableFontFace: true }).promise;
    const objs = await pdf.getFieldObjects();
    const names = Object.keys(objs || {});
    let ok = 0, bad = [];
    for (const n of names) {
      const o = objs[n].find((x) => x.type === 'text') ;
      if (!o) continue;
      if (o.value === expected[n]) ok++; else bad.push(n);
    }
    let annots = 0;
    for (let p = 1; p <= pdf.numPages; p++) annots += (await (await pdf.getPage(p)).getAnnotations()).filter((a) => a.subtype === 'Widget').length;
    console.log(`pdf.js ${pdfjs.version}: страниц ${pdf.numPages}, полей ${names.length}, виджетов ${annots}, текстовых значений совпало ${ok}, расхождений ${bad.length}${bad.length ? ' ' + bad.slice(0, 5) : ''}`);
    if (bad.length) process.exitCode = 1;
  }
})().catch((e) => { console.error(e); process.exit(1); });
