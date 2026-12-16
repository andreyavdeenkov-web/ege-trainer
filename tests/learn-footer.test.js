'use strict';
// Подвал учебника: «Школа философии и социальных наук»; «© 2026», с 2027 — «© 2026–<год>»; год раньше 2026 не показывается.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { copyrightYears } = require('../scripts/build-learn.js');

test('годы в копирайте', () => {
  assert.equal(copyrightYears(2024), '2026');
  assert.equal(copyrightYears(2026), '2026');
  assert.equal(copyrightYears(2027), '2026–2027');
  assert.equal(copyrightYears(2031), '2026–2031');
});

test('подвал страниц учебника: копирайт без пометки «Прототип»', () => {
  for (const rel of ['courses/index.html', 'economics/index.html', 'economics/introduction/index.html',
    'economics/introduction/book/economy/index.html', 'economics/introduction/labs/choice/index.html']) {
    const html = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
    assert.doesNotMatch(html, /Прототип интерактивного учебника/, rel);
    assert.match(html, /<footer class="footer lrn-footer">\s*<p>Школа философии и социальных наук<\/p>/, rel);
    assert.match(html, /<p class="lrn-footer__note">© <span data-lrn-years="2026">[0-9–]+<\/span> Андрей Авдеенков\. Все права защищены\.<\/p>/, rel);
  }
});
