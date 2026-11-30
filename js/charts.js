/* OneGate Hub — charts.js
 * Grafik SVG ringan tanpa pustaka: garis (area 10%), batang horizontal, kartu dengan tampilan tabel.
 * Spesifikasi: garis 2px, penanda ≥8px dengan cincin 2px warna permukaan, batang ≤24px berujung membulat 4px,
 * grid hairline, label selektif, tooltip saat hover/sentuh, dan tabel sebagai alternatif yang dapat diakses. */
(function (g) {
  'use strict';
  const { h, s, clear } = UI;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  function fmtDay(k) { const p = String(k).split('-'); return p.length === 3 ? (+p[2]) + ' ' + MONTHS[+p[1] - 1] : String(k); }
  function niceStep(max) {
    const raw = Math.max(1, max) / 4, p = Math.pow(10, Math.floor(Math.log10(raw)));
    const c = [1, 2, 2.5, 5, 10].map(m => m * p).filter(v => v >= raw)[0];
    return Math.max(1, c);
  }
  function ticksFor(max) {
    const st = niceStep(max), top = Math.max(st, Math.ceil(max / st) * st), t = [];
    for (let v = 0; v <= top + 1e-9; v += st) t.push(Math.round(v * 100) / 100);
    return t;
  }
  function trunc(str, n) { str = String(str); return str.length > n ? str.slice(0, Math.max(1, n - 1)) + '…' : str; }

  // Wadah responsif: menggambar ulang saat lebarnya berubah.
  function host(draw, cls) {
    const el = h('div', { class: 'chart ' + (cls || '') });
    let last = 0;
    function run() {
      const w = Math.floor(el.clientWidth);
      if (w < 60 || w === last) return;
      last = w; clear(el); draw(el, w);
    }
    el._redraw = function () { last = 0; run(); };
    if ('ResizeObserver' in window) new ResizeObserver(run).observe(el);
    else { window.addEventListener('resize', run); requestAnimationFrame(function tick() { if (!last) { run(); requestAnimationFrame(tick); } }); }
    return el;
  }

  function tooltip(wrap) {
    const tip = h('div', { class: 'tip', role: 'tooltip', hidden: true });
    wrap.appendChild(tip);
    return {
      show(x, y, title, lines, w) {
        clear(tip); tip.appendChild(h('b', null, title));
        lines.forEach(l => tip.appendChild(h('div', null, l)));
        tip.hidden = false;
        const tw = tip.offsetWidth;
        let left = x + 14; if (left + tw > w - 4) left = x - tw - 14;
        tip.style.left = Math.max(4, left) + 'px'; tip.style.top = Math.max(0, y - 10) + 'px';
      },
      hide() { tip.hidden = true; }
    };
  }

  // ---------------------------------------------------------------- garis
  function lineChart(o) {
    const data = o.data || [], H = o.height || 220, name = o.name || 'Jumlah';
    const fmtX = o.fmtX || fmtDay;
    return host(function (el, W) {
      const m = { l: 36, r: 16, t: 14, b: 26 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
      const max = Math.max.apply(null, data.map(d => d.y).concat([0]));
      const ticks = ticksFor(max), top = ticks[ticks.length - 1];
      const X = i => m.l + (data.length < 2 ? pw / 2 : (i * pw) / (data.length - 1));
      const Y = v => m.t + ph - (v / top) * ph;
      const svg = s('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': name + ': ' + data.length + ' titik data, tertinggi ' + max });
      ticks.forEach(t => {
        svg.appendChild(s('line', { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), class: 'c-grid' }));
        svg.appendChild(s('text', { x: m.l - 8, y: Y(t) + 4, 'text-anchor': 'end', class: 'c-tick' }, String(t)));
      });
      const nx = Math.min(6, data.length);
      for (let k = 0; k < nx; k++) {
        const i = nx === 1 ? 0 : Math.round((k * (data.length - 1)) / (nx - 1));
        svg.appendChild(s('text', { x: X(i), y: H - 7, 'text-anchor': k === 0 ? 'start' : k === nx - 1 ? 'end' : 'middle', class: 'c-tick' }, fmtX(data[i].x)));
      }
      if (data.length) {
        const pts = data.map((d, i) => X(i) + ',' + Y(d.y));
        if (data.length > 1) {
          svg.appendChild(s('path', { d: 'M' + pts.join('L') + 'L' + X(data.length - 1) + ',' + Y(0) + 'L' + X(0) + ',' + Y(0) + 'Z', class: 'c-area' }));
          svg.appendChild(s('path', { d: 'M' + pts.join('L'), class: 'c-line' }));
        }
        const li = data.length - 1;
        svg.appendChild(s('circle', { cx: X(li), cy: Y(data[li].y), r: 6, class: 'c-ring' }));
        svg.appendChild(s('circle', { cx: X(li), cy: Y(data[li].y), r: 4, class: 'c-dot' }));
        svg.appendChild(s('text', { x: X(li), y: Y(data[li].y) - 10, 'text-anchor': 'end', class: 'c-val' }, String(data[li].y)));
      }
      if (!max) svg.appendChild(s('text', { x: m.l + pw / 2, y: m.t + ph / 2, 'text-anchor': 'middle', class: 'c-note' }, 'Belum ada aktivitas pada rentang ini'));

      // hover / sentuh: garis bidik + tooltip
      const cross = s('line', { y1: m.t, y2: m.t + ph, class: 'c-cross', visibility: 'hidden' });
      const hl1 = s('circle', { r: 6, class: 'c-ring', visibility: 'hidden' }), hl2 = s('circle', { r: 4, class: 'c-dot', visibility: 'hidden' });
      svg.appendChild(cross); svg.appendChild(hl1); svg.appendChild(hl2);
      const hit = s('rect', { x: m.l, y: m.t, width: pw, height: ph, fill: 'transparent', style: 'touch-action:pan-y' });
      svg.appendChild(hit);
      el.appendChild(svg);
      const tip = tooltip(el);
      function at(ev) {
        if (!data.length) return;
        const r = svg.getBoundingClientRect(), px = ev.clientX - r.left;
        const i = Math.max(0, Math.min(data.length - 1, data.length < 2 ? 0 : Math.round(((px - m.l) / pw) * (data.length - 1))));
        const x = X(i), y = Y(data[i].y);
        cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
        [hl1, hl2].forEach(c => { c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('visibility', 'visible'); });
        tip.show(x, y, fmtX(data[i].x), [name + ': ' + UI.nf(data[i].y)], W);
      }
      function out() { cross.setAttribute('visibility', 'hidden'); hl1.setAttribute('visibility', 'hidden'); hl2.setAttribute('visibility', 'hidden'); tip.hide(); }
      hit.addEventListener('pointermove', at); hit.addEventListener('pointerdown', at);
      hit.addEventListener('pointerleave', out); hit.addEventListener('pointercancel', out);
    });
  }

  // ---------------------------------------------------------------- batang horizontal
  function hbarChart(o) {
    let data = (o.data || []).filter(d => d.value > 0).slice();
    const maxRows = o.maxRows || 10, name = o.name || 'Jumlah';
    if (data.length > maxRows) {
      const rest = data.slice(maxRows - 1);
      data = data.slice(0, maxRows - 1).concat([{ label: 'Lainnya (' + rest.length + ')', value: rest.reduce((a, b) => a + b.value, 0) }]);
    }
    const total = data.reduce((a, b) => a + b.value, 0);
    const RH = 32, BT = 16;
    return host(function (el, W) {
      if (!data.length) { el.appendChild(h('div', { class: 'c-empty' }, 'Belum ada data pada rentang ini')); return; }
      const labelW = Math.min(170, Math.round(W * 0.38)), valW = 44, bx = labelW + 8, bw = Math.max(20, W - bx - valW);
      const max = Math.max.apply(null, data.map(d => d.value));
      const H = data.length * RH + 6;
      const svg = s('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': name + ' per kategori, ' + data.length + ' baris' });
      svg.appendChild(s('line', { x1: bx, x2: bx, y1: 0, y2: H, class: 'c-grid' }));
      const tip = tooltip(el);
      data.forEach((d, i) => {
        const y = i * RH + 3, cy = y + RH / 2, len = Math.max(4, (d.value / max) * bw), r = Math.min(4, len);
        svg.appendChild(s('text', { x: labelW, y: cy + 4, 'text-anchor': 'end', class: 'c-lab' }, trunc(d.label, Math.floor(labelW / 6.6))));
        // sisi kiri (garis dasar) lurus, ujung data membulat 4px
        const x0 = bx, x1 = bx + len, y0 = cy - BT / 2, y1 = cy + BT / 2;
        svg.appendChild(s('path', { class: 'c-bar', d: 'M' + x0 + ',' + y0 + 'H' + (x1 - r) + 'Q' + x1 + ',' + y0 + ' ' + x1 + ',' + (y0 + r) + 'V' + (y1 - r) + 'Q' + x1 + ',' + y1 + ' ' + (x1 - r) + ',' + y1 + 'H' + x0 + 'Z' }));
        svg.appendChild(s('text', { x: x1 + 8, y: cy + 4, class: 'c-val' }, UI.nf(d.value)));
        const row = s('rect', { x: 0, y: y, width: W, height: RH, fill: 'transparent', style: 'touch-action:pan-y' });
        const show = ev => { const r0 = svg.getBoundingClientRect(); tip.show(ev.clientX - r0.left, cy, d.label, [name + ': ' + UI.nf(d.value) + (total ? ' (' + Math.round((d.value / total) * 100) + '%)' : '')].concat(d.sub ? [d.sub] : []), W); };
        row.addEventListener('pointermove', show); row.addEventListener('pointerdown', show);
        row.addEventListener('pointerleave', () => tip.hide());
        svg.appendChild(row);
      });
      el.appendChild(svg);
    });
  }

  // ---------------------------------------------------------------- kartu grafik + tabel
  function card(o) {
    let mode = 'chart';
    const body = h('div', { class: 'chart-body' });
    const btnC = h('button', { type: 'button', class: 'seg on', 'aria-pressed': 'true' }, 'Grafik');
    const btnT = h('button', { type: 'button', class: 'seg', 'aria-pressed': 'false' }, 'Tabel');
    const chartEl = o.chart, tableEl = h('div', { class: 'tbl-wrap' }, o.table);
    function set(m) {
      mode = m; clear(body);
      body.appendChild(m === 'chart' ? chartEl : tableEl);
      btnC.classList.toggle('on', m === 'chart'); btnT.classList.toggle('on', m === 'table');
      btnC.setAttribute('aria-pressed', m === 'chart'); btnT.setAttribute('aria-pressed', m === 'table');
      if (m === 'chart' && chartEl._redraw) requestAnimationFrame(chartEl._redraw);
    }
    btnC.onclick = () => set('chart'); btnT.onclick = () => set('table');
    set('chart');
    return h('section', { class: 'card chart-card' },
      h('div', { class: 'chart-head' }, h('div', null, h('h3', null, o.title), o.subtitle ? h('p', { class: 'muted' }, o.subtitle) : null), h('div', { class: 'segs', role: 'group', 'aria-label': 'Tampilan' }, btnC, btnT)),
      body);
  }

  function simpleTable(headers, rows) {
    return h('table', { class: 'tbl compact' },
      h('thead', null, h('tr', null, headers.map(x => h('th', null, x)))),
      h('tbody', null, rows.length ? rows.map(r => h('tr', null, r.map(c => h('td', null, c)))) : [h('tr', null, h('td', { colspan: headers.length, class: 'muted' }, 'Belum ada data'))]));
  }

  g.Charts = { lineChart, hbarChart, card, simpleTable, fmtDay };
})(window);
