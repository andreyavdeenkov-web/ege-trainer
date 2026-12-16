/*
 * Графики дизайн-системы (SVG). Элемент <div data-fig="тип" data-cfg='{JSON}'></div> превращается в SVG.
 * Типы:
 *   ppf   — координатная плоскость с сеткой, кривой (по точкам, отрезками) и отмеченными точками;
 *   grid  — пустая координатная сетка для построения от руки (подписи осей, без делений или с делениями);
 *   mini  — маленькие оси с серой исходной кривой для набросков сдвигов.
 * Стиль повторяет графики конспекта: чернильные оси, светлая сетка, фиолетовая кривая,
 * точки — белые с обводкой, «особые» — лаймовые.
 */
(function () {
  'use strict';
  const C = { ink: '#29213D', ink2: '#5C556B', grid: '#E4DFD3', purple: '#6046E0', lime: '#D4E12F', lav: '#ECE8FB', curveGrey: '#B5AEC6' };
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const t = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="Manrope, sans-serif" font-size="${o.size || 11}" font-weight="${o.weight || 600}" fill="${o.fill || C.ink}" text-anchor="${o.anchor || 'start'}"${o.extra || ''}>${esc(s)}</text>`;
  const arrowDefs = (id, color) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${color}"/></marker>`;

  function axes(cfg) {
    const W = cfg.w || 320, H = cfg.h || 280;
    const m = Object.assign({ l: 46, r: 18, t: 22, b: 40 }, cfg.margin || {});
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const X = (v) => m.l + (v / cfg.x.max) * pw;
    const Y = (v) => m.t + ph - (v / cfg.y.max) * ph;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${arrowDefs('ax' + cfg._id, C.ink)}</defs>`;
    if (cfg.gridLines !== false) {
      for (let v = 0; v <= cfg.x.max + 1e-9; v += cfg.x.step) s += `<line x1="${X(v)}" y1="${m.t}" x2="${X(v)}" y2="${m.t + ph}" stroke="${C.grid}" stroke-width="1"/>`;
      for (let v = 0; v <= cfg.y.max + 1e-9; v += cfg.y.step) s += `<line x1="${m.l}" y1="${Y(v)}" x2="${m.l + pw}" y2="${Y(v)}" stroke="${C.grid}" stroke-width="1"/>`;
    }
    s += `<line x1="${m.l}" y1="${m.t + ph}" x2="${m.l + pw + 10}" y2="${m.t + ph}" stroke="${C.ink}" stroke-width="2" marker-end="url(#ax${cfg._id})"/>`;
    s += `<line x1="${m.l}" y1="${m.t + ph}" x2="${m.l}" y2="${m.t - 10}" stroke="${C.ink}" stroke-width="2" marker-end="url(#ax${cfg._id})"/>`;
    if (cfg.ticks !== false) {
      const xt = cfg.x.ticks || range(0, cfg.x.max, cfg.x.labelStep || cfg.x.step);
      const yt = cfg.y.ticks || range(0, cfg.y.max, cfg.y.labelStep || cfg.y.step);
      xt.forEach((v) => { if (v !== 0) s += t(X(v), m.t + ph + 15, fmt(v), { anchor: 'middle', size: 10, fill: C.ink2 }); });
      yt.forEach((v) => { if (v !== 0) s += t(m.l - 6, Y(v) + 3.5, fmt(v), { anchor: 'end', size: 10, fill: C.ink2 }); });
      s += t(m.l - 6, m.t + ph + 15, '0', { anchor: 'end', size: 10, fill: C.ink2 });
    }
    if (cfg.x.label) s += t(m.l + pw + 8, m.t + ph + 31, cfg.x.label, { anchor: 'end', size: 10.5, weight: 700 });
    if (cfg.y.label) s += t(m.l + 8, m.t - 6, cfg.y.label, { size: 10.5, weight: 700 });
    return { s, X, Y, W, H, m, pw, ph };
  }
  const range = (a, b, st) => { const r = []; for (let v = a; v <= b + 1e-9; v += st) r.push(+v.toFixed(6)); return r; };
  const fmt = (v) => String(v).replace('.', ',');

  function ppf(cfg) {
    const g = axes(cfg);
    let s = g.s;
    (cfg.curves || (cfg.curve ? [{ pts: cfg.curve }] : [])).forEach((c) => {
      const d = c.pts.map((p, i) => (i ? 'L' : 'M') + g.X(p[0]).toFixed(1) + ',' + g.Y(p[1]).toFixed(1)).join(' ');
      s += `<path d="${d}" fill="none" stroke="${c.color || C.purple}" stroke-width="${c.width || 3}" stroke-linejoin="round" ${c.dash ? `stroke-dasharray="${c.dash}"` : ''}/>`;
      if (c.vertices !== false) c.pts.forEach((p) => { s += `<circle cx="${g.X(p[0])}" cy="${g.Y(p[1])}" r="3.2" fill="${c.color || C.purple}"/>`; });
    });
    (cfg.points || []).forEach((p) => {
      const x = g.X(p.x), y = g.Y(p.y);
      const fill = p.style === 'lime' ? C.lime : p.style === 'purple' ? C.purple : '#fff';
      s += `<circle cx="${x}" cy="${y}" r="5.5" fill="${fill}" stroke="${C.ink}" stroke-width="2"/>`;
      if (p.label) s += t(x + (p.dx ?? 8), y + (p.dy ?? -7), p.label, { size: 12, weight: 800 });
    });
    return s + '</svg>';
  }

  function grid(cfg) {
    // пустая сетка: cols × rows клеток размера cell; оси без делений (ученик сам выбирает масштаб) или с делениями
    const W = cfg.cols * cfg.cell + 70, H = cfg.rows * cfg.cell + 56;
    const c = Object.assign({ w: W, h: H, margin: { l: 46, r: 24, t: 24, b: 32 } }, cfg);
    c.x = Object.assign({ max: cfg.cols, step: 1 }, cfg.x || {});
    c.y = Object.assign({ max: cfg.rows, step: 1 }, cfg.y || {});
    if (cfg.scaled) { c.x.max = cfg.x.max; c.x.step = cfg.x.max / cfg.cols; c.y.max = cfg.y.max; c.y.step = cfg.y.max / cfg.rows; }
    else c.ticks = false;
    const g = axes(c);
    let s = g.s;
    if (!cfg.scaled) s += t(g.m.l - 6, g.m.t + g.ph + 15, '0', { anchor: 'end', size: 10, fill: C.ink2 });
    return s + '</svg>';
  }

  function mini(cfg) {
    const W = cfg.w || 150, H = cfg.h || 120;
    const m = { l: 18, b: 18, t: 12, r: 12 };
    const x0 = m.l, y0 = H - m.b, x1 = W - m.r, y1 = m.t;
    const sx = (x1 - x0) * 0.72, sy = (y0 - y1) * 0.72;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${arrowDefs('mn' + cfg._id, C.ink)}</defs>`;
    s += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y0}" stroke="${C.ink}" stroke-width="1.6" marker-end="url(#mn${cfg._id})"/>`;
    s += `<line x1="${x0}" y1="${y0}" x2="${x0}" y2="${y1}" stroke="${C.ink}" stroke-width="1.6" marker-end="url(#mn${cfg._id})"/>`;
    // четверть эллипса — «типичная» КПВ
    s += `<path d="M${x0},${y0 - sy} A${sx},${sy} 0 0 1 ${x0 + sx},${y0}" fill="none" stroke="${C.curveGrey}" stroke-width="2.4"/>`;
    if (cfg.xl) s += t(x1, y0 + 13, cfg.xl, { anchor: 'end', size: 9, fill: C.ink2 });
    if (cfg.yl) s += t(x0 + 4, y1 + 2, cfg.yl, { size: 9, fill: C.ink2 });
    return s + '</svg>';
  }

  let seq = 0;
  function renderAll(root) {
    root.querySelectorAll('[data-fig]').forEach((el) => {
      const cfg = el.dataset.cfg ? JSON.parse(el.dataset.cfg) : {};
      cfg._id = ++seq;
      const fn = { ppf, grid, mini }[el.dataset.fig];
      if (!fn) throw new Error('Неизвестный тип графика: ' + el.dataset.fig);
      el.innerHTML = fn(cfg);
    });
  }
  window.Figures = { renderAll, ppf, grid, mini, colors: C };
})();
