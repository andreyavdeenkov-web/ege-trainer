'use strict';

/**
 * Сборка статических страниц Школы философии и социальных наук.
 *
 *   node scripts/build-school.js          собрать school/**\/index.html из data/school/
 *   node scripts/build-school.js --check  только проверить, что страницы актуальны (для тестов и перед коммитом)
 *
 * Данные (data/school/**\/*.js) выполняются в отдельном контексте вместе
 * с js/school/registry.js и js/school/render.js; глобальные объекты
 * тренажёра (EGE, OLY) не затрагиваются. Файлы материалов лекции
 * (PDF, превью) лежат рядом со страницей лекции: размер и число страниц
 * PDF подставляются автоматически, отсутствующий файл — ошибка сборки.
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const GENERATED_MARK = '<!-- Страница собрана scripts/build-school.js';

function listDataFiles(dir = path.join(root, 'data', 'school')) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listDataFiles(full));
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

/** Независимый экземпляр SCH с загруженными данными (dataFiles — для тестов). */
function loadSchool(dataFiles = listDataFiles()) {
  const sandbox = {};
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const file of ['js/school/registry.js', 'js/school/render.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), sandbox, { filename: file });
  }
  for (const file of dataFiles) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: path.relative(root, file) });
  }
  sandbox.SCH.validate();
  return sandbox.SCH;
}

function pdfPages(buffer) {
  const matches = buffer.toString('latin1').match(/\/Type\s*\/Page(?![a-zA-Z])/g);
  return matches ? matches.length : 0;
}

/** Сведения о файлах лекции; бросает ошибку, если файла нет. */
function lectureFiles(SCH, lecture) {
  const dir = path.join(root, SCH.pathOf('lecture', lecture));
  const info = {};
  const names = (lecture.materials || []).filter((m) => m.file).map((m) => m.file);
  if (lecture.video && lecture.video.poster) names.push(lecture.video.poster);
  for (const name of names) {
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) {
      throw new Error(`Лекция ${lecture.id}: нет файла ${path.relative(root, file)}`);
    }
    const buffer = fs.readFileSync(file);
    info[name] = { bytes: buffer.length };
    if (name.endsWith('.pdf')) info[name].pages = pdfPages(buffer);
  }
  return info;
}

function buildPages(SCH = loadSchool()) {
  return SCH.render.site((lecture) => lectureFiles(SCH, lecture));
}

/** Сгенерированные страницы, которые уже лежат в school/. */
function existingGenerated(dir = path.join(root, 'school')) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...existingGenerated(full));
    else if (entry.name === 'index.html' && fs.readFileSync(full, 'utf8').includes(GENERATED_MARK)) out.push(full);
  }
  return out;
}

/** Расхождения между данными и файлами страниц: { changed: [...], stale: [...] }. */
function diff(pages = buildPages()) {
  const expected = new Set();
  const changed = [];
  for (const page of pages) {
    const file = path.join(root, page.path, 'index.html');
    expected.add(file);
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (current !== page.html) changed.push(path.relative(root, file));
  }
  const stale = existingGenerated().filter((f) => !expected.has(f)).map((f) => path.relative(root, f));
  return { changed, stale };
}

function main() {
  const check = process.argv.includes('--check');
  const pages = buildPages();
  if (check) {
    const { changed, stale } = diff(pages);
    if (changed.length || stale.length) {
      console.error('Страницы школы не совпадают с данными. Запустите: node scripts/build-school.js');
      changed.forEach((f) => console.error('  изменится: ' + f));
      stale.forEach((f) => console.error('  лишняя:    ' + f));
      process.exit(1);
    }
    console.log(`Страницы школы актуальны: ${pages.length}`);
    return;
  }
  for (const page of pages) {
    const file = path.join(root, page.path, 'index.html');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, page.html);
    console.log('  ' + path.relative(root, file));
  }
  for (const file of diff(pages).stale) {
    fs.unlinkSync(path.join(root, file));
    console.log('  удалена: ' + file);
  }
  console.log(`Готово, страниц: ${pages.length}.`);
}

if (require.main === module) main();

module.exports = { loadSchool, listDataFiles, buildPages, diff, lectureFiles, GENERATED_MARK };
