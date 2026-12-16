'use strict';
/**
 * Дизайн-система, этап 1: общие CSS-токены объявляются в одном месте.
 *
 * 1. Переменные, объявленные в css/aa-tokens.css, не переобъявляются
 *    ни в одном другом файле css/*.css (иначе старые стили перекрывают токены).
 * 2. Каждая HTML-страница, подключающая стили из css/, подключает
 *    css/aa-tokens.css первой — раньше styles.css и стилей направлений.
 * 3. Шаблон генератора учебника (scripts/build-learn.js) делает то же самое.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const CSS_DIR = path.join(ROOT, 'css');
const TOKENS = 'aa-tokens.css';

// Комментарии заменяются пробелами той же длины, чтобы номера строк не сдвигались.
function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}

function declaredVars(css) {
  const out = [];
  const re = /(^|[{;\s])(--[A-Za-z0-9_-]+)\s*:/g;
  let m;
  while ((m = re.exec(css))) {
    const line = css.slice(0, m.index + m[1].length).split('\n').length;
    out.push({ name: m[2], line });
  }
  return out;
}

const tokenNames = new Set(
  declaredVars(stripComments(fs.readFileSync(path.join(CSS_DIR, TOKENS), 'utf8'))).map((d) => d.name),
);

test('aa-tokens.css объявляет основные семантические токены', () => {
  for (const name of ['--bg', '--surface', '--text', '--text-muted', '--border', '--primary', '--on-primary',
    '--focus', '--right', '--warn', '--wrong', '--font-ui', '--font', '--radius', '--shadow']) {
    assert.ok(tokenNames.has(name), `в ${TOKENS} нет ${name}`);
  }
});

test('общие токены не переобъявляются в других файлах css/', () => {
  const problems = [];
  for (const file of fs.readdirSync(CSS_DIR).filter((f) => f.endsWith('.css') && f !== TOKENS)) {
    const css = stripComments(fs.readFileSync(path.join(CSS_DIR, file), 'utf8'));
    for (const d of declaredVars(css)) {
      if (tokenNames.has(d.name)) problems.push(`css/${file}:${d.line} ${d.name}`);
    }
  }
  assert.deepEqual(problems, [], 'Объявляйте общие переменные только в css/aa-tokens.css:\n' + problems.join('\n'));
});

function htmlPages(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || ['node_modules', 'proposals', 'tests', 'test-results'].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) htmlPages(p, acc);
    else if (e.name.endsWith('.html')) acc.push(p);
  }
  return acc;
}

function cssLinks(html) {
  return [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*>/g)]
    .map((m) => (m[0].match(/href="([^"]+)"/) || [])[1] || '')
    .filter((href) => /(^|\/)css\/[^/]+\.css$/.test(href));
}

test('страницы подключают css/aa-tokens.css первым', () => {
  const pages = htmlPages(ROOT);
  const checked = [];
  for (const file of pages) {
    const links = cssLinks(fs.readFileSync(file, 'utf8'));
    if (!links.length) continue;
    const rel = path.relative(ROOT, file);
    checked.push(rel);
    assert.match(links[0], /(^|\/)css\/aa-tokens\.css$/, `${rel}: первым должен идти aa-tokens.css, сейчас ${links[0]}`);
    assert.equal(links.filter((h) => h.endsWith('/aa-tokens.css') || h === 'css/aa-tokens.css').length, 1,
      `${rel}: aa-tokens.css подключён не один раз`);
  }
  for (const must of ['index.html', 'olympiad.html', path.join('economics', 'introduction', 'index.html')]) {
    assert.ok(checked.includes(must), `не найдена страница ${must}`);
  }
});

test('шаблон учебника подключает aa-tokens.css перед styles.css и learn.css', () => {
  const src = fs.readFileSync(path.join(ROOT, 'scripts', 'build-learn.js'), 'utf8');
  const iTokens = src.indexOf("a('css/aa-tokens.css')");
  const iStyles = src.indexOf("a('css/styles.css')");
  const iLearn = src.indexOf("a('css/learn.css')");
  assert.ok(iTokens > -1, 'в build-learn.js нет ссылки на aa-tokens.css');
  assert.ok(iTokens < iStyles && iStyles < iLearn, 'порядок должен быть aa-tokens → styles → learn');
});

test('каждая переменная, используемая в css/ без запасного значения, где-то объявлена', () => {
  const files = fs.readdirSync(CSS_DIR).filter((f) => f.endsWith('.css'));
  const declared = new Set();
  const texts = {};
  for (const f of files) {
    texts[f] = stripComments(fs.readFileSync(path.join(CSS_DIR, f), 'utf8'));
    for (const d of declaredVars(texts[f])) declared.add(d.name);
  }
  const missing = [];
  for (const f of files) {
    for (const m of texts[f].matchAll(/var\(\s*(--[A-Za-z0-9_-]+)\s*\)/g)) {
      if (!declared.has(m[1])) missing.push(`css/${f}: ${m[1]}`);
    }
  }
  assert.deepEqual([...new Set(missing)], [], 'Не объявлены переменные:\n' + missing.join('\n'));
});
