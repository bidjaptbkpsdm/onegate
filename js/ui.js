/* OneGate Hub — ui.js
 * Pembuat DOM aman (tanpa innerHTML untuk data), ikon, toast, modal, format tanggal, skeleton. */
(function (g) {
  'use strict';
  const SVGNS = 'http://www.w3.org/2000/svg';

  function append(el, kids) {
    kids.forEach(k => {
      if (k === null || k === undefined || k === false || k === true) return;
      if (Array.isArray(k)) append(el, k);
      else el.appendChild(k.nodeType ? k : document.createTextNode(String(k)));
    });
  }
  function setProps(el, props, isSvg) {
    Object.keys(props || {}).forEach(k => {
      const v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.setAttribute('class', v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'dataset') Object.keys(v).forEach(d => { el.dataset[d] = v[d]; });
      else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value' && !isSvg) el.value = v;
      else if (k === 'checked' && !isSvg) el.checked = !!v;
      else if (k === 'disabled' && !isSvg) el.disabled = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    });
  }
  function h(tag, props) { const el = document.createElement(tag); setProps(el, props); append(el, Array.prototype.slice.call(arguments, 2)); return el; }
  function s(tag, props) { const el = document.createElementNS(SVGNS, tag); setProps(el, props, true); append(el, Array.prototype.slice.call(arguments, 2)); return el; }
  const $ = (sel, root) => (root || document).querySelector(sel);
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

  // ---------- ikon (garis, 24x24) ----------
  const ICONS = {
    gate: '<path d="M5 21V10a7 7 0 0 1 14 0v11"/><path d="M9 21v-8a3 3 0 0 1 6 0v8"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    chart: '<line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/>',
    list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    upload: '<polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/><path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/>',
    up: '<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>',
    down: '<line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/>',
    right: '<polyline points="9 18 15 12 9 6"/>',
    left: '<polyline points="15 18 9 12 15 6"/>',
    external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
    sun: '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
    home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    ban: '<circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>',
    grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
    pulse: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    wifioff: '<line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
    alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>'
  };
  function icon(name, size) {
    const sp = document.createElement('span');
    sp.className = 'ico'; sp.setAttribute('aria-hidden', 'true');
    sp.innerHTML = '<svg viewBox="0 0 24 24" width="' + (size || 18) + '" height="' + (size || 18) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';
    return sp;
  }

  // ---------- toast ----------
  let toastBox = null;
  function toast(msg, kind) {
    if (!toastBox) { toastBox = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(toastBox); }
    const t = h('div', { class: 'toast ' + (kind || '') }, kind === 'bad' ? icon('alert', 16) : kind === 'ok' ? icon('check', 16) : null, h('span', null, msg));
    toastBox.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 250); }, kind === 'bad' ? 5000 : 2800);
  }

  // ---------- modal ----------
  function openModal(build, opt) {
    opt = opt || {};
    const prev = document.activeElement;
    const back = h('div', { class: 'modal-back' });
    const box = h('div', { class: 'modal' + (opt.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': opt.title || 'Dialog', tabindex: '-1' });
    back.appendChild(box);
    let closed = false;
    function close(val) {
      if (closed) return; closed = true;
      document.removeEventListener('keydown', onKey);
      back.remove();
      document.body.classList.remove('noscroll');
      if (prev && prev.focus) { try { prev.focus(); } catch (e) { } }
      if (opt.onClose) opt.onClose(val);
    }
    function onKey(e) {
      if (e.key === 'Escape' && !opt.persistent) close();
      if (e.key === 'Tab') {
        const f = box.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    back.addEventListener('mousedown', e => { if (e.target === back && !opt.persistent) close(); });
    document.addEventListener('keydown', onKey);
    box.appendChild(build(close));
    document.body.appendChild(back);
    document.body.classList.add('noscroll');
    const af = box.querySelector('[autofocus]') || box.querySelector('input,select,textarea,button');
    (af || box).focus();
    return { close: close, box: box };
  }

  function confirmDialog(o) {
    return new Promise(resolve => {
      let result = false;
      openModal(close => h('div', null,
        h('h2', { class: 'modal-title' }, o.title || 'Konfirmasi'),
        h('div', { class: 'modal-body' }, o.body || ''),
        h('div', { class: 'modal-actions' },
          h('button', { class: 'btn', type: 'button', onclick: () => close() }, o.cancelLabel || 'Batal'),
          h('button', { class: 'btn ' + (o.danger ? 'btn-primary btn-danger' : 'btn-primary'), type: 'button', autofocus: true, onclick: () => { result = true; close(); } }, o.confirmLabel || 'Ya')
        )), { title: o.title, onClose: () => resolve(result) });
    });
  }

  // ---------- format ----------
  const dtf = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  const df = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  function fmtDT(iso) { if (!iso) return '—'; const d = new Date(iso); return isNaN(d) ? '—' : dtf.format(d); }
  function fmtD(iso) { if (!iso) return '—'; const d = new Date(iso); return isNaN(d) ? '—' : df.format(d); }
  function rel(iso) {
    if (!iso) return 'Belum pernah';
    const d = new Date(iso); if (isNaN(d)) return '—';
    const m = Math.round((Date.now() - d.getTime()) / 60000);
    if (m < 1) return 'Baru saja';
    if (m < 60) return m + ' menit lalu';
    if (m < 1440) return Math.round(m / 60) + ' jam lalu';
    if (m < 43200) return Math.round(m / 1440) + ' hari lalu';
    return fmtD(iso);
  }
  function nf(n) { return new Intl.NumberFormat('id-ID').format(n || 0); }
  function hue(str) { let x = 0; for (let i = 0; i < str.length; i++) x = (x * 31 + str.charCodeAt(i)) % 360; return x; }
  function initials(name) { const p = String(name || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }
  function debounce(fn, ms) { let t; return function () { const a = arguments, c = this; clearTimeout(t); t = setTimeout(() => fn.apply(c, a), ms); }; }

  // Tile ikon aplikasi: gambar bila ada, huruf berwarna bila tidak/gagal dimuat.
  function appIcon(app, size) {
    const box = h('span', { class: 'app-ico', style: { '--h': hue(app.nama_app || app.id_app || 'x'), width: (size || 44) + 'px', height: (size || 44) + 'px' } }, initials(app.nama_app));
    if (app.ikon_url && /^(https:\/\/|data:image\/)/i.test(app.ikon_url)) {
      const img = h('img', { src: app.ikon_url, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
      img.addEventListener('load', () => { box.textContent = ''; box.appendChild(img); box.classList.add('has-img'); });
    }
    return box;
  }

  function skeletonRows(n, cls) { const w = h('div', { class: 'skel-wrap' }); for (let i = 0; i < n; i++) w.appendChild(h('div', { class: 'skel ' + (cls || '') })); return w; }
  function empty(title, text, action) {
    return h('div', { class: 'empty' }, h('div', { class: 'empty-ico' }, icon('layers', 28)), h('h3', null, title), text ? h('p', null, text) : null, action || null);
  }
  function pill(text, kind) { return h('span', { class: 'pill ' + (kind || '') }, text); }

  g.UI = { h, s, $, clear, icon, toast, openModal, confirmDialog, fmtDT, fmtD, rel, nf, hue, initials, debounce, appIcon, skeletonRows, empty, pill };
})(window);
