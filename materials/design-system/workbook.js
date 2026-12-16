/*
 * Рантайм дизайн-системы: готовит HTML-документ серии к просмотру и к печати в PDF.
 *  - добавляет на каждый .page рамку, верхний и нижний колонтитулы, номер страницы;
 *  - включает режим (?mode=fill | print | teacher), по умолчанию fill;
 *  - даёт полям ответа (.ans, .blank, .cell, .box, .choice) уникальные имена и типы (data-field, data-type),
 *    которые затем читает scripts/materials/build.js и превращает в поля AcroForm;
 *  - рисует графики (элементы с data-fig, см. figures.js);
 *  - по готовности ставит window.__ready = true.
 *
 * Настройки документа — атрибуты <body>:
 *   data-series="ЭКОНОМИКА / ТЕМА 01 · ВВЕДЕНИЕ В ЭКОНОМИКУ"   (левый колонтитул; на странице можно переопределить data-head)
 *   data-kind="РАБОЧАЯ ТЕТРАДЬ"                                  (правый колонтитул)
 *   data-author="Андрей Авдеенков · Философия и социальные науки"
 *   data-site="learn.avdeenkov.com"
 * Имена полей: data-name у элемента, иначе «<задание>_<вид><№>», где задание — data-task ближайшего предка
 * (например, 2.1 → z2_1_cell03). Имена в документе уникальны: повтор — ошибка сборки.
 */
(function () {
  'use strict';
  const params = new URLSearchParams(location.search);
  const mode = params.get('mode') || document.body.dataset.mode || 'fill';
  document.body.classList.add('mode-' + mode);
  if (mode === 'teacher') document.body.classList.add('mode-print');

  const b = document.body.dataset;
  const pages = Array.from(document.querySelectorAll('.page'));
  pages.forEach((page, i) => {
    page.dataset.index = String(i);
    const frame = document.createElement('div');
    frame.className = 'frame';
    page.prepend(frame);
    if (!page.classList.contains('first')) {
      const head = document.createElement('div');
      head.className = 'run-head';
      head.innerHTML = `<span class="series">${page.dataset.head || b.series || ''}</span><span class="kind">${b.kind || ''}</span>`;
      page.appendChild(head);
    }
    const foot = document.createElement('div');
    foot.className = 'run-foot';
    foot.innerHTML = `<span class="author">${b.author || ''}</span><span class="site">${b.site || ''}</span><span class="num">${i + 1}</span>`;
    page.appendChild(foot);
  });

  // пиктограммы формата работы: <span class="fmt" data-f="solo|pair|group|teacher"></span>
  const head = (cx, cy, r, fill) => `<circle cx="${cx}" cy="${cy - r * 0.9}" r="${r * 0.55}" fill="${fill}"/><path d="M${cx - r},${cy + r * 0.9} a${r},${r * 0.95} 0 0 1 ${2 * r},0 z" fill="${fill}"/>`;
  const FMT = {
    solo: ['самостоятельно', head(11, 8, 5, '#29213D')],
    pair: ['в парах', head(7, 8, 4.4, '#29213D') + head(16, 8, 4.4, '#6046E0')],
    group: ['всей группой', head(4.5, 9, 3.4, '#29213D') + head(11, 7.5, 3.6, '#6046E0') + head(17.5, 9, 3.4, '#29213D')],
    teacher: ['с преподавателем', `<rect x="1" y="1" width="20" height="11" rx="3" fill="#D4E12F" stroke="#29213D" stroke-width="1.4"/><path d="M5,12 L5,16 L9,12" fill="#D4E12F" stroke="#29213D" stroke-width="1.4"/><circle cx="7" cy="6.5" r="1.2" fill="#29213D"/><circle cx="11" cy="6.5" r="1.2" fill="#29213D"/><circle cx="15" cy="6.5" r="1.2" fill="#29213D"/>`]
  };
  document.querySelectorAll('.fmt[data-f]').forEach((el) => {
    const f = FMT[el.dataset.f];
    if (!f) throw new Error('Неизвестный формат работы: ' + el.dataset.f);
    el.innerHTML = `<svg viewBox="0 0 22 17" aria-hidden="true">${f[1]}</svg>${el.dataset.label === 'no' ? '' : f[0]}`;
  });

  // высота областей ответа
  document.querySelectorAll('.ans').forEach((el) => { el.style.setProperty('--lines', el.dataset.lines || 2); });

  // имена и типы полей
  const used = new Map();
  const counters = new Map();
  const kinds = { ans: 'multi', blank: 'text', cell: 'text', box: 'text', choice: 'radio' };
  const sel = '.ans, .blank, .cell, .box, .choice';
  document.querySelectorAll(sel).forEach((el) => {
    if (el.closest('.no-field')) return;
    const kind = Object.keys(kinds).find((k) => el.classList.contains(k));
    const taskEl = el.closest('[data-task]');
    const task = taskEl ? 'z' + taskEl.dataset.task.replace(/[^0-9a-zA-Zа-яА-Я]+/g, '_') : 'doc';
    let name = el.dataset.name ? task + '_' + el.dataset.name : null;
    if (!name) {
      const key = task + '_' + kind;
      const n = (counters.get(key) || 0) + 1;
      counters.set(key, n);
      name = key + String(n).padStart(2, '0');
    }
    name = name.replace(/[^0-9a-zA-Z_]/g, (c) => '_');
    if (used.has(name)) throw new Error('Повтор имени поля: ' + name);
    used.set(name, el);
    el.dataset.field = name;
    // высокая ячейка таблицы (.cell.tall) — многострочное поле: ответ переносится, а не уезжает вбок
    el.dataset.type = kind === 'cell' && el.classList.contains('tall') ? 'multi' : kinds[kind];
    if (kind === 'choice') {
      el.innerHTML = (el.dataset.options || '').split('|').map((o, k) =>
        `<span class="opt"><span class="dot" data-option="${k}"></span>${o}</span>`).join('');
    }
  });

  function ready() {
    if (window.Figures) window.Figures.renderAll(document);
    window.__fieldCount = used.size;
    window.__ready = true;
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTimeout(ready, 50));
  else setTimeout(ready, 300);
})();
