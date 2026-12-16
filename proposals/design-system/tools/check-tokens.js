'use strict';
/*
 * Защита общих токенов: ни один CSS-файл, кроме файла токенов, не объявляет общие переменные.
 * Список общих переменных берётся из самого файла токенов — всё, что там объявлено, зарезервировано.
 * Локальные переменные компонентов (--p, --pct, --ring-color, --text-size, --m0-bg…) разрешены.
 *
 *   node proposals/design-system/tools/check-tokens.js            — проверить css/*.css сайта
 *   node proposals/design-system/tools/check-tokens.js файл.css…  — проверить указанные файлы
 *
 * На этапе 1 внедрения превращается в тест tests/design-tokens.test.js и запускается в npm test.
 */
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', '..', '..');
const TOKENS = path.join(__dirname, '..', 'css', 'tokens.css');

function declared(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const out = new Map();
  const re = /(^|[;{\s])(--[a-z0-9-]+)\s*:/gi;
  let m;
  while ((m = re.exec(clean))) {
    const line = clean.slice(0, m.index).split('\n').length;
    if (!out.has(m[2])) out.set(m[2], line);
  }
  return out;
}

const reserved = new Set(declared(fs.readFileSync(TOKENS, 'utf8')).keys());
const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : fs.readdirSync(path.join(root, 'css')).filter((f) => f.endsWith('.css') && f !== 'aa-tokens.css').map((f) => path.join(root, 'css', f));

let bad = 0;
for (const file of files) {
  const hits = [...declared(fs.readFileSync(file, 'utf8'))].filter(([name]) => reserved.has(name));
  const rel = path.relative(root, file);
  if (!hits.length) { console.log(`✓ ${rel}`); continue; }
  bad += hits.length;
  console.log(`✕ ${rel}: ${hits.map(([n, l]) => `${n} (стр. ${l})`).join(', ')}`);
}
console.log(bad ? `\nПереопределений общих токенов: ${bad}. Их нужно удалить из файлов разделов.` : '\nОбщие токены объявлены только в файле токенов.');
process.exitCode = bad ? 1 : 0;
