// Рендер листа расчётов из window.SHEETS. Лист задаётся атрибутом <body data-sheet="A|B">.
(function () {
  const id = document.body.dataset.sheet;
  const data = window.SHEETS[id === 'A' ? 'sheetA' : 'sheetB'];
  const host = document.getElementById('items');
  const cols = id === 'A' ? 3 : 2;
  const per = Math.ceil(data.items.length / cols);
  host.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  for (let c = 0; c < cols; c++) {
    const col = document.createElement('div');
    col.className = 'col-items';
    data.items.slice(c * per, (c + 1) * per).forEach((it, k) => {
      const n = c * per + k + 1;
      const row = document.createElement('div');
      row.className = 'item' + (n % 10 === 0 ? ' tenth' : '');
      row.innerHTML = `<span class="n">${n}</span><span class="ex">${it.a} × ${it.b}</span><span class="eq">=</span>`;
      col.appendChild(row);
    });
    host.appendChild(col);
  }
})();
