// Picture, table and coordinate-graph tools for the content editor. Changes are made inside the editor box only.
(() => {
  const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
  const btn = (parent, text, fn) => { const b = el('button', 'sm-btn', text, parent); b.type = 'button'; b.onclick = fn; return b; };
  const field = (parent, label, type, value) => { const i = el(type === 'area' ? 'textarea' : 'input', '', undefined, el('label', type === 'area' ? 'md-wide' : '', label, parent)); if (type !== 'area') i.type = type; i.value = value; return i; };
  const changed = (area) => area.dispatchEvent(new Event('input', { bubbles: true }));
  function close() { document.querySelector('.md-panel')?.remove(); document.querySelector('.md-on')?.classList.remove('md-on'); }
  function panel(after) { close(); const p = el('div', 'md-panel'); after.after(p); return p; }

  function picture(img, area) {
    const p = panel(area); img.classList.add('md-on');
    let figure = img.closest('figure');
    if (!figure) { figure = el('figure'); img.before(figure); figure.appendChild(img); }
    const size = field(p, 'Width %', 'range', parseInt(img.getAttribute('width'), 10) || 100);
    Object.assign(size, { min: 10, max: 100, step: 5 }); size.value = parseInt(img.getAttribute('width'), 10) || 100;
    size.oninput = () => { img.setAttribute('width', size.value + '%'); changed(area); };
    const align = el('select', '', undefined, el('label', '', 'Position', p));
    ['center', 'left', 'right'].forEach(v => { el('option', '', v, align).value = v; });
    align.value = figure.style.textAlign || 'center'; align.onchange = () => { figure.style.textAlign = align.value; changed(area); };
    const alt = field(p, 'Description (alt text)', 'text', img.alt); alt.oninput = () => { img.alt = alt.value; changed(area); };
    const caption = field(p, 'Caption', 'text', figure.querySelector('figcaption')?.textContent || '');
    caption.oninput = () => { let c = figure.querySelector('figcaption'); if (!c) c = el('figcaption', '', undefined, figure); c.textContent = caption.value; if (!caption.value) c.remove(); changed(area); };
    btn(p, 'Remove picture', () => { figure.remove(); close(); changed(area); });
    btn(p, 'Done', close);
  }

  function table(cell, area) {
    const p = panel(area), t = cell.closest('table');
    const blank = (tag) => { const c = document.createElement(tag); c.innerHTML = '&nbsp;'; return c; };
    const run = (fn) => () => { if (cell.isConnected) { fn(cell.parentElement, cell.cellIndex); changed(area); } if (!cell.isConnected) close(); };
    btn(p, 'Row below', run((row) => { const next = document.createElement('tr'); [...row.cells].forEach(() => next.appendChild(blank('td'))); row.after(next); }));
    btn(p, 'Column right', run((row, i) => [...t.rows].forEach(r => { const after = r.cells[i]; if (after) after.after(blank(after.tagName.toLowerCase())); })));
    btn(p, 'Delete row', run((row) => { row.remove(); if (!t.rows.length) t.remove(); }));
    btn(p, 'Delete column', run((row, i) => { [...t.rows].forEach(r => r.cells[i]?.remove()); if (!t.rows[0]?.cells.length) t.remove(); }));
    btn(p, 'Header row on/off', run(() => { const first = t.rows[0], tag = first.cells[0].tagName === 'TH' ? 'td' : 'th'; [...first.cells].forEach(c => { const n = document.createElement(tag); n.innerHTML = c.innerHTML; c.replaceWith(n); if (c === cell) cell = n; }); }));
    btn(p, 'Delete table', run(() => t.remove()));
    btn(p, 'Done', close);
  }
  document.addEventListener('click', (e) => {
    const area = e.target.closest?.('#smContent .ct-area'); if (!area) return;
    if (e.target.tagName === 'IMG') return picture(e.target, area);
    const cell = e.target.closest('td, th');
    if (cell && area.contains(cell)) return table(cell, area);
    close();
  });

  // "y = 2x^2 - 3x + 1" as coefficients [a, b, c]; null if it cannot be read
  function parse(text) {
    const s = text.replace(/\s+/g, '').replace(/²/g, '^2').replace(/−/g, '-').replace(/^y=/i, '');
    const terms = s.match(/[+-]?[^+-]+/g); if (!terms || terms.join('') !== s) return null;
    const out = [0, 0, 0];
    for (const term of terms) {
      const m = term.match(/^([+-]?)(\d*\.?\d*)(x(\^2)?)?$/); if (!m || (!m[2] && !m[3])) return null;
      out[m[4] ? 0 : m[3] ? 1 : 2] += (m[1] === '-' ? -1 : 1) * (m[2] ? Number(m[2]) : 1);
    }
    return out.every(Number.isFinite) ? out : null;
  }
  function draw({ xMin, xMax, yMin, yMax, curves, points }) {
    const W = 420, H = 420, M = 30, x = (v) => M + (v - xMin) / (xMax - xMin) * (W - 2 * M), y = (v) => H - M - (v - yMin) / (yMax - yMin) * (H - 2 * M);
    const safe = (t) => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    const line = (x1, y1, x2, y2, color, width) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}"/>`;
    const text = (tx, ty, t, anchor = 'middle') => `<text x="${tx}" y="${ty}" font-size="12" font-family="sans-serif" text-anchor="${anchor}" fill="#0f172a">${safe(t)}</text>`;
    let body = `<rect width="${W}" height="${H}" fill="#fff"/>`;
    const step = (span) => { const raw = span / 10, p = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 5, 10].map(k => k * p).find(k => k >= raw); };
    const ax = x(Math.min(Math.max(0, xMin), xMax)), ay = y(Math.min(Math.max(0, yMin), yMax));
    for (let v = Math.ceil(xMin / step(xMax - xMin)) * step(xMax - xMin); v <= xMax + 1e-9; v += step(xMax - xMin)) { body += line(x(v), M, x(v), H - M, '#e2e8f0', 1); if (Math.abs(v) > 1e-9) body += text(x(v), ay + 15, +v.toFixed(6)); }
    for (let v = Math.ceil(yMin / step(yMax - yMin)) * step(yMax - yMin); v <= yMax + 1e-9; v += step(yMax - yMin)) { body += line(M, y(v), W - M, y(v), '#e2e8f0', 1); if (Math.abs(v) > 1e-9) body += text(ax - 6, y(v) + 4, +v.toFixed(6), 'end'); }
    body += line(M, ay, W - M, ay, '#0f172a', 2) + line(ax, M, ax, H - M, '#0f172a', 2) + text(W - M + 12, ay + 4, 'x') + text(ax, M - 10, 'y');
    const colors = ['#1d4ed8', '#b91c1c', '#047857'];
    body += `<clipPath id="c"><rect x="${M}" y="${M}" width="${W - 2 * M}" height="${H - 2 * M}"/></clipPath>`;
    curves.forEach(([a, b, c], i) => {
      const pts = Array.from({ length: 201 }, (_, n) => { const v = xMin + (xMax - xMin) * n / 200; return `${x(v).toFixed(1)},${y(a * v * v + b * v + c).toFixed(1)}`; });
      body += `<polyline clip-path="url(#c)" fill="none" stroke="${colors[i % 3]}" stroke-width="2.5" points="${pts.join(' ')}"/>`;
    });
    points.forEach(([px, py, label]) => { if (px < xMin || px > xMax || py < yMin || py > yMax) return; body += `<circle cx="${x(px)}" cy="${y(py)}" r="4" fill="#0f172a"/>` + (label ? text(x(px) + 8, y(py) - 8, label, 'start') : ''); });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
  }

  function graph(insert, after) {
    const p = panel(after);
    const range = [['x from', -10], ['x to', 10], ['y from', -10], ['y to', 10]].map(([label, v]) => field(p, label, 'number', v));
    const curves = field(p, 'Lines or parabolas, one per line (y = 2x + 1)', 'area', ''), points = field(p, 'Points, one per line (3, 4, A)', 'area', '');
    const alt = field(p, 'Description for students who cannot see it', 'area', '');
    const status = el('p', 'md-wide', '', p); status.setAttribute('role', 'status');
    const shown = el('div', 'md-wide', undefined, p);
    const make = () => {
      const [xMin, xMax, yMin, yMax] = range.map(i => Number(i.value));
      if (!(xMax > xMin && yMax > yMin)) { status.textContent = 'Each "to" value must be larger than its "from" value.'; return null; }
      const lines = curves.value.split('\n').map(s => s.trim()).filter(Boolean), parsed = lines.map(parse);
      if (parsed.includes(null)) { status.textContent = `Could not read: ${lines[parsed.indexOf(null)]}`; return null; }
      const dots = points.value.split('\n').map(s => s.trim()).filter(Boolean).map(s => { const [a, b, ...c] = s.split(','); return [Number(a), Number(b), c.join(',').trim()]; });
      if (dots.some(([a, b]) => !Number.isFinite(a) || !Number.isFinite(b))) { status.textContent = 'Write each point as x, y.'; return null; }
      status.textContent = '';
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(draw({ xMin, xMax, yMin, yMax, curves: parsed, points: dots }))}`;
    };
    btn(p, 'Preview graph', () => { const src = make(); if (!src) return; shown.replaceChildren(); el('img', '', undefined, shown).src = src; });
    btn(p, 'Insert graph', () => {
      const src = make(); if (!src) return;
      if (!alt.value.trim()) { status.textContent = 'Add a short description first.'; return; }
      const safe = alt.value.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
      close(); insert(`<figure><img src="${src}" alt="${safe}" width="80%"></figure><p><br></p>`);
    });
    btn(p, 'Cancel', close);
  }
  window.SMMedia = { graph, parse, draw, close };
})();
