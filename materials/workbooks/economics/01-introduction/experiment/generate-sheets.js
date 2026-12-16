'use strict';
/**
 * Генератор листов расчётов для эксперимента «КПВ нашей группы».
 * Лист А — 60 примеров (раунды «только расчёты»), Лист Б — 40 примеров (смешанный раунд).
 * Пример: двузначное × однозначное. Двузначное: десятки и единицы 2–9 (без 0 и 1 — слишком лёгкие),
 * множитель 3–9.
 * Условия сопоставимости (проверяются, генерация повторяется до выполнения):
 *  - ни одна пара (a, b) не повторяется ни внутри листа, ни между листами; внутри листа a не повторяется;
 *  - в каждом блоке из 10 примеров каждый множитель 3–9 встречается 1–2 раза;
 *  - средняя «трудность» блока (модель ниже) отличается от общей средней не больше чем на 0,15;
 *  - средний ответ блока отличается от среднего по всем возможным примерам не больше чем на 30
 *    (длина ответа влияет на время записи);
 *  - средняя трудность листов А и Б отличается не больше чем на 0,05.
 * Модель трудности (условная, для балансировки): 1 за перенос из единиц, 1 за трёхзначный результат,
 * 1 за множитель 7–9, 0,5 за единицы 6–9. Это не измерение реальной трудности, а способ сделать листы
 * похожими по составу.
 * Запуск: node generate-sheets.js → sheets.json (зерно фиксировано: результат воспроизводим).
 */
const fs = require('node:fs');
const path = require('node:path');

let seed = Number(process.argv[2] || 20261216);
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const difficulty = (a, b) => {
  const u = a % 10;
  return (u * b >= 10 ? 1 : 0) + (a * b >= 100 ? 1 : 0) + (b >= 7 ? 1 : 0) + (u >= 6 ? 0.5 : 0);
};

const pool = [];
for (let t = 2; t <= 9; t++) for (let u = 2; u <= 9; u++) for (let b = 3; b <= 9; b++) pool.push([t * 10 + u, b]);
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
const overall = mean(pool.map(([a, b]) => difficulty(a, b)));
const overallAnswer = mean(pool.map(([a, b]) => a * b));

function makeSheet(n, used) {
  const items = [];
  const usedA = new Set();
  for (let block = 0; block < n / 10; block++) {
    // множители блока: 3..9 по одному + 3 случайных разных
    const extra = shuffle([3, 4, 5, 6, 7, 8, 9]).slice(0, 3);
    const bs = shuffle([3, 4, 5, 6, 7, 8, 9, ...extra]);
    for (const b of bs) {
      const cand = shuffle(pool.filter(([a, bb]) => bb === b && !usedA.has(a) && !used.has(a + 'x' + bb)));
      if (!cand.length) return null;
      const [a] = cand[0];
      usedA.add(a); used.add(a + 'x' + b);
      items.push({ a, b, answer: a * b, difficulty: difficulty(a, b) });
    }
  }
  return items;
}

function blocksOk(items) {
  for (let i = 0; i < items.length; i += 10) {
    const m = mean(items.slice(i, i + 10).map((x) => x.difficulty));
    if (Math.abs(m - overall) > 0.15) return false;
    const ma = mean(items.slice(i, i + 10).map((x) => x.answer));
    if (Math.abs(ma - overallAnswer) > 30) return false;
  }
  return true;
}

let result = null;
for (let attempt = 0; attempt < 200000 && !result; attempt++) {
  const used = new Set();
  const A = makeSheet(60, used);
  const B = A && makeSheet(40, used);
  if (!A || !B || !blocksOk(A) || !blocksOk(B)) continue;
  const dA = mean(A.map((x) => x.difficulty));
  const dB = mean(B.map((x) => x.difficulty));
  if (Math.abs(dA - dB) > 0.05) continue;
  result = { seed: Number(process.argv[2] || 20261216), attempt, model: 'см. комментарий в generate-sheets.js', overallPoolDifficulty: +overall.toFixed(3), overallPoolAnswer: +overallAnswer.toFixed(1),
    sheetA: { meanDifficulty: +dA.toFixed(3), items: A }, sheetB: { meanDifficulty: +dB.toFixed(3), items: B } };
}
if (!result) { console.error('Не удалось подобрать листы: смягчите условия или смените зерно'); process.exit(1); }

// независимая проверка
const all = [...result.sheetA.items, ...result.sheetB.items].map((x) => x.a + 'x' + x.b);
if (new Set(all).size !== all.length) throw new Error('повтор пары');
for (const s of [result.sheetA.items, result.sheetB.items]) if (new Set(s.map((x) => x.a)).size !== s.length) throw new Error('повтор a');
fs.writeFileSync(path.join(__dirname, 'sheets.json'), JSON.stringify(result, null, 1));
console.log('попытка', result.attempt, 'трудность: пул', result.overallPoolDifficulty, 'А', result.sheetA.meanDifficulty, 'Б', result.sheetB.meanDifficulty);

// копия данных для страниц, открытых локально (file:// не позволяет fetch JSON)
fs.writeFileSync(path.join(__dirname, 'sheets-data.js'),
  '// Сгенерировано generate-sheets.js — не редактировать вручную\nwindow.SHEETS = ' + JSON.stringify(result) + ';\n');
