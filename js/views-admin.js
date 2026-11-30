/* OneGate Hub — views-admin.js
 * Panel Admin: W-07 Dasbor, W-08/09 Aplikasi, W-10/11 Pengguna & akses, W-12 Laporan, W-13 Log, W-14 Sesi.
 * Prinsip kecepatan: data ditampilkan seketika dari cache (SWR), perubahan bersifat optimistis, dan data
 * admin diambil sekali lewat batch begitu masuk (prefetch) sehingga berpindah menu tidak menunggu jaringan. */
(function (g) {
  'use strict';
  const { h, icon, toast, fmtDT, rel, nf } = UI;
  const { api, apiBatch, swr, Cache } = OG;
  const Views = (g.Views = g.Views || {});

  const OFF = () => new Date().getTimezoneOffset();
  const F = {
    dash: () => api('admin.dashboard', { off: OFF() }, { read: true }),
    apps: () => api('admin.apps.list', {}, { read: true }),
    users: () => api('admin.users.list', {}, { read: true }),
    sess: () => api('admin.sessions.list', {}, { read: true })
  };

  function dayBounds(days) {
    const to = new Date(); to.setHours(23, 59, 59, 999);
    const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - (days - 1));
    return { from: from.toISOString(), to: to.toISOString() };
  }
  const repKey = (from, to) => 'a.rep.' + from + '|' + to;
  const dateVal = d => { const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  const startOf = v => { const d = new Date(v + 'T00:00:00'); return d.toISOString(); };
  const endOf = v => { const d = new Date(v + 'T23:59:59.999'); return d.toISOString(); };

  // Panggilan yang diambil sekali (batch) begitu admin masuk, agar semua menu terasa instan.
  Views.adminPrefetch = function () {
    const b = dayBounds(30);
    return [
      { key: 'a.dash', action: 'admin.dashboard', data: { off: OFF() } },
      { key: 'a.apps', action: 'admin.apps.list', data: {} },
      { key: 'a.users', action: 'admin.users.list', data: {} },
      { key: 'a.sess', action: 'admin.sessions.list', data: {} },
      { key: repKey(b.from, b.to), action: 'admin.reports', data: { from: b.from, to: b.to, off: OFF() } }
    ];
  };

  const appMap = () => { const m = {}; ((Cache.get('a.apps')) || ((Cache.get('boot') || {}).apps) || []).forEach(a => { m[a.id_app] = a.nama_app; }); return m; };
  const userMap = () => { const m = {}; (Cache.get('a.users') || []).forEach(u => { m[u.email] = u.nama; }); return m; };

  // ---------------------------------------------------------------- komponen bersama
  function pageHead(title, sub, actions) { return h('div', { class: 'page-head' }, h('div', null, h('h1', null, title), sub ? h('p', { class: 'muted' }, sub) : null), actions ? h('div', { class: 'head-actions' }, actions) : null); }
  function statusPill(v) { return UI.pill(String(v).toUpperCase() === 'TRUE' ? 'Aktif' : 'Nonaktif', String(v).toUpperCase() === 'TRUE' ? 'ok' : 'mute'); }
  function logPill(s) { return UI.pill(s, s === 'OK' ? 'ok' : s === 'DITOLAK' || s === 'GAGAL' ? 'bad' : 'mute'); }
  function rolePill(r) { return UI.pill(r, r === 'Admin' ? 'info' : 'mute'); }
  function field(label, input, hint, id) { return h('div', { class: 'field' }, h('label', { for: id }, label), input, hint ? h('small', null, hint) : null); }
  function errBox(e, retry) { return h('div', { class: 'card' }, UI.empty('Gagal memuat data', e.message, retry ? h('button', { class: 'btn btn-primary', type: 'button', onclick: retry }, 'Coba lagi') : null)); }
  function tblWrap(t) { return h('div', { class: 'tbl-wrap' }, t); }
  function pager(page, pages, total, onGo, size, onSize) {
    return h('div', { class: 'pager' },
      h('span', { class: 'muted' }, nf(total) + ' data'),
      onSize ? h('label', { class: 'size' }, 'Baris ', h('select', { class: 'select sm', onchange: e => onSize(+e.target.value) }, [25, 50, 100].map(n => h('option', { value: n, selected: n === size }, n)))) : null,
      h('div', { class: 'pager-btns' },
        h('button', { class: 'btn btn-sm', type: 'button', disabled: page <= 1, onclick: () => onGo(page - 1), 'aria-label': 'Halaman sebelumnya' }, icon('left', 14)),
        h('span', null, 'Hal ' + page + ' / ' + pages),
        h('button', { class: 'btn btn-sm', type: 'button', disabled: page >= pages, onclick: () => onGo(page + 1), 'aria-label': 'Halaman berikutnya' }, icon('right', 14))));
  }
  function stat(ico, label, value, sub) {
    return h('div', { class: 'stat card' }, h('div', { class: 'stat-ico' }, icon(ico, 20)), h('div', null, h('p', { class: 'muted' }, label), h('b', null, value), sub ? h('small', null, sub) : null));
  }
  function guard(e) { return e && e.code === 'AUTH'; }
  const stamp = () => Export.stamp();

  // ---------------------------------------------------------------- W-07 Dasbor admin
  Views.adminDash = function (ctx) {
    ctx.setTitle('Dasbor Admin');
    const wrap = h('div', { class: 'page-in' }, pageHead('Dasbor Admin', 'Ringkasan aktivitas OneGate Hub'), UI.skeletonRows(3, 'tall'));
    ctx.main.appendChild(wrap);
    function draw(d) {
      if (!ctx.alive()) return;
      UI.clear(wrap);
      const am = appMap(), um = userMap();
      wrap.appendChild(pageHead('Dasbor Admin', 'Ringkasan aktivitas OneGate Hub', h('button', { class: 'btn btn-sm', type: 'button', onclick: () => { swr('a.dash', F.dash, { force: true, onData: draw }).catch(() => { }); } }, icon('refresh', 14), 'Segarkan')));
      wrap.appendChild(h('div', { class: 'stat-grid' },
        stat('users', 'Pengguna aktif', nf(d.users.aktif), 'dari ' + nf(d.users.total) + ' terdaftar'),
        stat('layers', 'Aplikasi aktif', nf(d.apps.aktif), 'dari ' + nf(d.apps.total) + ' aplikasi'),
        stat('pulse', 'Login hari ini', nf(d.loginsToday)),
        stat('clock', 'Sesi aktif', nf(d.sessionsAktif))));
      wrap.appendChild(h('div', { class: 'two-col' },
        Charts.card({ title: 'Login per hari', subtitle: '30 hari terakhir', chart: Charts.lineChart({ data: d.perDay.map(x => ({ x: x.d, y: x.n })), name: 'Login' }), table: Charts.simpleTable(['Tanggal', 'Login'], d.perDay.slice().reverse().map(x => [Charts.fmtDay(x.d), nf(x.n)])) }),
        Charts.card({ title: 'Akses per aplikasi', subtitle: '30 hari terakhir', chart: Charts.hbarChart({ data: d.perApp.map(x => ({ label: x.nama_app, value: x.n })), name: 'Peluncuran' }), table: Charts.simpleTable(['Aplikasi', 'Peluncuran'], d.perApp.map(x => [x.nama_app, nf(x.n)])) })));
      wrap.appendChild(h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, 'Aktivitas terbaru'), h('a', { class: 'btn btn-sm', href: '#/admin/log' }, 'Lihat semua log', icon('right', 14))),
        tblWrap(Charts.simpleTable(['Waktu', 'Pengguna', 'Aplikasi', 'Aksi', 'Status'], d.recent.map(r => [fmtDT(r[0]), um[r[1]] || r[1], r[2] === '-' ? '—' : (am[r[2]] || r[2]), r[3], logPill(r[4])])))));
      OG.Bus.emit('admin-stats', d);
    }
    swr('a.dash', F.dash, { ttl: 20000, onData: draw, onError: e => { if (ctx.alive() && !guard(e)) { UI.clear(wrap); wrap.appendChild(errBox(e, () => { UI.clear(ctx.main); Views.adminDash(ctx); })); } } }).catch(() => { });
    swr('a.apps', F.apps, { ttl: 60000 }).catch(() => { });
    swr('a.users', F.users, { ttl: 60000 }).catch(() => { });
  };

  // ---------------------------------------------------------------- W-08 Kelola aplikasi
  Views.adminApps = function (ctx) {
    ctx.setTitle('Kelola Aplikasi');
    const state = { q: '', status: '' };
    let apps = Cache.get('a.apps') || null, saveT = null, dragId = null;
    const body = h('div');
    const search = h('input', { class: 'input', type: 'search', placeholder: 'Cari aplikasi…', 'aria-label': 'Cari aplikasi', oninput: e => { state.q = e.target.value.trim().toLowerCase(); draw(); } });
    const sel = h('select', { class: 'select', 'aria-label': 'Filter status', onchange: e => { state.status = e.target.value; draw(); } }, h('option', { value: '' }, 'Semua status'), h('option', { value: 'TRUE' }, 'Aktif'), h('option', { value: 'FALSE' }, 'Nonaktif'));
    ctx.main.appendChild(h('div', { class: 'page-in' },
      pageHead('Kelola Aplikasi', 'Aplikasi yang terhubung ke hub', h('a', { class: 'btn btn-primary', href: '#/admin/apps/new' }, icon('plus', 16), 'Tambah Aplikasi')),
      h('div', { class: 'toolbar' }, h('div', { class: 'search-box' }, icon('search', 16), search), sel), body));

    function commitOrder() {
      clearTimeout(saveT);
      saveT = setTimeout(() => {
        const ids = apps.map(a => a.id_app);
        api('admin.apps.reorder', { ids }).then(() => { Cache.stale('boot'); }).catch(e => { toast(e.message, 'bad'); swr('a.apps', F.apps, { force: true, onData: d => { apps = d; draw(); } }).catch(() => { }); });
      }, 700);
    }
    function move(i, dir) {
      const j = i + dir; if (j < 0 || j >= apps.length) return;
      const t = apps[i]; apps[i] = apps[j]; apps[j] = t;
      apps.forEach((a, k) => { a.urutan = k + 1; });
      Cache.set('a.apps', apps); draw(); commitOrder();
    }
    function toggle(a) {
      const next = a.status_aktif === 'TRUE' ? 'FALSE' : 'TRUE', prev = a.status_aktif;
      a.status_aktif = next; Cache.set('a.apps', apps); draw();
      api('admin.apps.toggle', { id_app: a.id_app, status_aktif: next }).then(() => { toast(next === 'TRUE' ? a.nama_app + ' diaktifkan' : a.nama_app + ' dinonaktifkan', 'ok'); Cache.stale('boot'); Cache.stale('a.dash'); })
        .catch(e => { a.status_aktif = prev; Cache.set('a.apps', apps); draw(); toast(e.message, 'bad'); });
    }
    function draw() {
      if (!ctx.alive()) return;
      UI.clear(body);
      if (!apps) { body.appendChild(UI.skeletonRows(5)); return; }
      const filtering = !!(state.q || state.status);
      const list = apps.filter(a => (!state.status || a.status_aktif === state.status) && (!state.q || (a.nama_app + ' ' + a.url_app).toLowerCase().indexOf(state.q) > -1));
      if (!apps.length) { body.appendChild(h('div', { class: 'card' }, UI.empty('Belum ada aplikasi', 'Tambahkan aplikasi pertama agar muncul di dasbor pengguna.', h('a', { class: 'btn btn-primary', href: '#/admin/apps/new' }, icon('plus', 16), 'Tambah Aplikasi')))); return; }
      const rows = list.map(a => {
        const i = apps.indexOf(a);
        const tr = h('tr', { class: a.status_aktif === 'TRUE' ? '' : 'dim', dataset: { id: a.id_app } },
          h('td', { class: 'w-handle' }, filtering ? null : h('span', { class: 'grip', title: 'Seret untuk mengurutkan', onmousedown: () => { tr.draggable = true; }, onmouseup: () => { tr.draggable = false; } }, icon('grip', 16))),
          h('td', null, UI.appIcon(a, 34)),
          h('td', null, h('b', null, a.nama_app), a.deskripsi ? h('div', { class: 'muted small' }, a.deskripsi) : null),
          h('td', { class: 'url' }, h('span', { title: a.url_app }, a.url_app)),
          h('td', null, statusPill(a.status_aktif)),
          h('td', { class: 'acts' },
            filtering ? null : h('button', { class: 'btn btn-sm icon-btn', type: 'button', disabled: i === 0, onclick: () => move(i, -1), 'aria-label': 'Naikkan ' + a.nama_app }, icon('up', 14)),
            filtering ? null : h('button', { class: 'btn btn-sm icon-btn', type: 'button', disabled: i === apps.length - 1, onclick: () => move(i, 1), 'aria-label': 'Turunkan ' + a.nama_app }, icon('down', 14)),
            h('a', { class: 'btn btn-sm', href: '#/admin/apps/' + encodeURIComponent(a.id_app) }, icon('edit', 14), 'Ubah'),
            h('button', { class: 'btn btn-sm', type: 'button', onclick: () => toggle(a) }, a.status_aktif === 'TRUE' ? 'Nonaktifkan' : 'Aktifkan')));
        tr.addEventListener('dragstart', e => { dragId = a.id_app; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', a.id_app); } catch (x) { } tr.classList.add('dragging'); });
        tr.addEventListener('dragend', () => { tr.draggable = false; tr.classList.remove('dragging'); body.querySelectorAll('.over').forEach(x => x.classList.remove('over')); });
        tr.addEventListener('dragover', e => { if (dragId && dragId !== a.id_app) { e.preventDefault(); tr.classList.add('over'); } });
        tr.addEventListener('dragleave', () => tr.classList.remove('over'));
        tr.addEventListener('drop', e => {
          e.preventDefault(); tr.classList.remove('over');
          const from = apps.findIndex(x => x.id_app === dragId), to = apps.findIndex(x => x.id_app === a.id_app);
          dragId = null; if (from < 0 || to < 0 || from === to) return;
          const [it] = apps.splice(from, 1); apps.splice(to, 0, it);
          apps.forEach((x, k) => { x.urutan = k + 1; });
          Cache.set('a.apps', apps); draw(); commitOrder();
        });
        return tr;
      });
      body.appendChild(h('div', { class: 'card flush' }, tblWrap(h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, h('th', { class: 'w-handle' }), h('th', null, 'Ikon'), h('th', null, 'Aplikasi'), h('th', null, 'URL'), h('th', null, 'Status'), h('th', { class: 'acts' }, 'Aksi'))),
        h('tbody', null, rows.length ? rows : [h('tr', null, h('td', { colspan: 6, class: 'muted center' }, 'Tidak ada aplikasi yang cocok.'))])))));
      if (!filtering) body.appendChild(h('p', { class: 'hint' }, 'Urutan ini dipakai di dasbor pengguna. Seret baris (komputer) atau gunakan tombol panah.'));
    }
    draw();
    swr('a.apps', F.apps, { ttl: 30000, onData: d => { apps = d; draw(); }, onError: e => { if (!apps && ctx.alive() && !guard(e)) { UI.clear(body); body.appendChild(errBox(e, () => { UI.clear(ctx.main); Views.adminApps(ctx); })); } } }).catch(() => { });
  };

  // ---------------------------------------------------------------- W-09 Tambah / ubah aplikasi
  function fileToIcon(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\//.test(file.type)) return reject(new Error('Berkas harus berupa gambar.'));
      if (file.size > 5e6) return reject(new Error('Ukuran gambar maksimal 5 MB.'));
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = 128;
        const x = c.getContext('2d'), side = Math.min(img.width, img.height);
        x.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 128, 128);
        URL.revokeObjectURL(url); resolve(c.toDataURL('image/png'));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Gambar tidak dapat dibaca.')); };
      img.src = url;
    });
  }

  Views.adminAppForm = function (ctx) {
    const id = ctx.params[0] === 'new' ? null : ctx.params[0];
    ctx.setTitle(id ? 'Ubah Aplikasi' : 'Tambah Aplikasi');
    const host = h('div', { class: 'page-in' });
    ctx.main.appendChild(host);
    let iconData = null;

    function build(apps) {
      if (!ctx.alive()) return;
      const cur = id ? (apps || []).filter(a => a.id_app === id)[0] : null;
      if (id && !cur) { UI.clear(host); host.appendChild(h('div', { class: 'card' }, UI.empty('Aplikasi tidak ditemukan', 'Aplikasi ini mungkin sudah dihapus.', h('a', { class: 'btn btn-primary', href: '#/admin/apps' }, 'Kembali')))); return; }
      UI.clear(host);
      const a = cur || { nama_app: '', url_app: '', deskripsi: '', ikon_url: '', status_aktif: 'TRUE' };
      const nama = h('input', { class: 'input', id: 'f-nama', value: a.nama_app, maxlength: 80, required: true, autocomplete: 'off', autofocus: true });
      const url = h('input', { class: 'input', id: 'f-url', value: a.url_app, type: 'url', placeholder: 'https://script.google.com/macros/s/…/exec', autocomplete: 'off', spellcheck: 'false' });
      const urlErr = h('small', { class: 'err', hidden: true }, 'URL wajib diawali https://');
      const desk = h('textarea', { class: 'input', id: 'f-desk', rows: 3, maxlength: 300 }, a.deskripsi);
      const ikonUrl = h('input', { class: 'input', id: 'f-ikon', value: /^data:/.test(a.ikon_url) ? '' : a.ikon_url, placeholder: 'https://… (opsional)', autocomplete: 'off' });
      const prev = h('div', { class: 'icon-prev' }, UI.appIcon({ nama_app: a.nama_app || 'App', ikon_url: a.ikon_url }, 64));
      function setPrev(src) { UI.clear(prev); prev.appendChild(UI.appIcon({ nama_app: nama.value || 'App', ikon_url: src }, 64)); }
      const file = h('input', { type: 'file', accept: 'image/*', hidden: true, id: 'f-file', onchange: async e => { const f = e.target.files[0]; if (!f) return; try { iconData = await fileToIcon(f); setPrev(iconData); ikonUrl.value = ''; } catch (x) { toast(x.message, 'bad'); } } });
      const status = h('input', { type: 'checkbox', id: 'f-aktif', checked: a.status_aktif === 'TRUE' });
      const saveBtn = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Simpan');
      const form = h('form', { class: 'card form', novalidate: true, onsubmit: async e => {
        e.preventDefault();
        const okUrl = /^https:\/\/\S+$/i.test(url.value.trim());
        urlErr.hidden = okUrl; if (!okUrl) { url.focus(); return; }
        if (!nama.value.trim()) { nama.focus(); return; }
        saveBtn.disabled = true; saveBtn.textContent = 'Menyimpan…';
        try {
          const saved = await api('admin.apps.save', { id_app: id || undefined, nama_app: nama.value, url_app: url.value.trim(), deskripsi: desk.value, ikon_url: ikonUrl.value.trim(), ikon_data: iconData || undefined, status_aktif: status.checked ? 'TRUE' : 'FALSE' });
          const list = (Cache.get('a.apps') || []).slice(), i = list.findIndex(x => x.id_app === saved.id_app);
          if (i > -1) list[i] = saved; else list.push(saved);
          Cache.set('a.apps', list); Cache.stale('boot'); Cache.stale('a.dash');
          toast(id ? 'Aplikasi diperbarui' : 'Aplikasi ditambahkan', 'ok');
          location.hash = '#/admin/apps';
        } catch (x) { saveBtn.disabled = false; saveBtn.textContent = 'Simpan'; if (!guard(x)) toast(x.message, 'bad'); }
      } },
        field('Nama aplikasi', nama, null, 'f-nama'),
        field('URL aplikasi', url, 'Alamat aplikasi anak. Wajib https://. Token SSO ditambahkan otomatis saat dibuka.', 'f-url'), urlErr,
        field('Deskripsi', desk, 'Tampil di kartu aplikasi (maks. 300 karakter).', 'f-desk'),
        h('div', { class: 'field' }, h('label', null, 'Ikon'), h('div', { class: 'icon-row' }, prev, h('div', { class: 'icon-ctl' },
          h('label', { class: 'btn btn-sm', for: 'f-file' }, icon('upload', 14), 'Unggah gambar'), file,
          h('small', null, 'Gambar dipotong persegi 128 px dan disimpan ke Google Drive.'), ikonUrl))),
        h('label', { class: 'check' }, status, h('span', null, 'Aplikasi aktif (tampil di dasbor)')),
        h('div', { class: 'sticky-bar' }, h('a', { class: 'btn', href: '#/admin/apps' }, 'Batal'), saveBtn));
      nama.addEventListener('input', () => { if (!iconData && !ikonUrl.value) setPrev(a.ikon_url); });
      host.appendChild(h('a', { class: 'back', href: '#/admin/apps' }, icon('left', 14), 'Kelola Aplikasi'));
      host.appendChild(pageHead(id ? 'Ubah Aplikasi' : 'Tambah Aplikasi'));
      host.appendChild(form);
    }
    const have = Cache.get('a.apps');
    if (have) build(have); else host.appendChild(UI.skeletonRows(4, 'tall'));
    if (!have) swr('a.apps', F.apps, { ttl: 30000, onData: build, onError: e => { if (!guard(e)) toast(e.message, 'bad'); } }).catch(() => { });
  };

  // ---------------------------------------------------------------- W-10 Kelola pengguna
  Views.adminUsers = function (ctx) {
    ctx.setTitle('Kelola Pengguna');
    const PAGE = 20, st = { q: '', peran: '', status: '', page: 1 }, sel = new Set();
    let users = Cache.get('a.users') || null;
    const body = h('div'), bulk = h('div', { class: 'bulk', hidden: true });
    const search = h('input', { class: 'input', type: 'search', placeholder: 'Cari nama atau email…', 'aria-label': 'Cari pengguna', oninput: UI.debounce(e => { st.q = e.target.value.trim().toLowerCase(); st.page = 1; draw(); }, 120) });
    const fRole = h('select', { class: 'select', 'aria-label': 'Filter peran', onchange: e => { st.peran = e.target.value; st.page = 1; draw(); } }, h('option', { value: '' }, 'Semua peran'), h('option', { value: 'Admin' }, 'Admin'), h('option', { value: 'Pengguna' }, 'Pengguna'));
    const fSt = h('select', { class: 'select', 'aria-label': 'Filter status', onchange: e => { st.status = e.target.value; st.page = 1; draw(); } }, h('option', { value: '' }, 'Semua status'), h('option', { value: 'TRUE' }, 'Aktif'), h('option', { value: 'FALSE' }, 'Nonaktif'));
    ctx.main.appendChild(h('div', { class: 'page-in' },
      pageHead('Kelola Pengguna', 'Akun Google yang boleh masuk dan aplikasi yang boleh dibuka',
        [h('button', { class: 'btn', type: 'button', onclick: openImport }, icon('upload', 16), 'Impor Email'), h('a', { class: 'btn btn-primary', href: '#/admin/users/new' }, icon('plus', 16), 'Tambah Pengguna')]),
      h('div', { class: 'toolbar' }, h('div', { class: 'search-box' }, icon('search', 16), search), fRole, fSt), bulk, body));

    const refresh = () => swr('a.users', F.users, { force: true, onData: d => { users = d; draw(); } }).catch(() => { });
    function setStatus(u, next) {
      const prev = u.status_aktif; u.status_aktif = next; Cache.set('a.users', users); draw();
      return api('admin.users.toggle', { email: u.email, status_aktif: next }).then(() => { toast((u.nama || u.email) + (next === 'TRUE' ? ' diaktifkan' : ' dinonaktifkan'), 'ok'); Cache.stale('a.dash'); Cache.stale('a.sess'); })
        .catch(e => { u.status_aktif = prev; Cache.set('a.users', users); draw(); if (!guard(e)) toast(e.message, 'bad'); });
    }
    async function bulkToggle(next) {
      const emails = Array.from(sel), me = OG.Session.user.email;
      const targets = emails.filter(e => e !== me || next === 'TRUE');
      const calls = targets.map(e => ({ action: 'admin.users.toggle', data: { email: e, status_aktif: next } }));
      let okN = 0, bad = 0, msg = '';
      for (let i = 0; i < calls.length; i += 10) {
        const res = await apiBatch(calls.slice(i, i + 10)).catch(e => { msg = e.message; return []; });
        res.forEach(r => { if (r.success) okN++; else { bad++; msg = r.message; } });
      }
      sel.clear(); await refresh(); Cache.stale('a.dash'); Cache.stale('a.sess');
      toast(okN + ' pengguna diubah' + (bad || emails.length !== targets.length ? ', ' + (bad + emails.length - targets.length) + ' dilewati' + (msg ? ' (' + msg + ')' : '') : ''), bad ? 'bad' : 'ok');
    }
    function openGrant() {
      const apps = Cache.get('a.apps') || [], chosen = new Set();
      UI.openModal(close => h('div', null,
        h('h2', { class: 'modal-title' }, 'Beri akses aplikasi'),
        h('div', { class: 'modal-body' }, h('p', { class: 'muted' }, sel.size + ' pengguna dipilih. Pilih aplikasi yang akan ditambahkan:'),
          h('div', { class: 'checklist' }, apps.length ? apps.map(a => h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: e => { e.target.checked ? chosen.add(a.id_app) : chosen.delete(a.id_app); } }), UI.appIcon(a, 24), h('span', null, a.nama_app))) : h('p', { class: 'muted' }, 'Belum ada aplikasi.'))),
        h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onclick: () => close() }, 'Batal'),
          h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => {
            if (!chosen.size) { toast('Pilih minimal satu aplikasi', 'bad'); return; }
            try { await api('admin.users.grant', { emails: Array.from(sel), apps: Array.from(chosen), mode: 'add' }); toast('Akses diberikan', 'ok'); close(); sel.clear(); Cache.stale('boot'); refresh(); }
            catch (e) { if (!guard(e)) toast(e.message, 'bad'); }
          } }, 'Berikan'))), { title: 'Beri akses aplikasi' });
    }
    function openImport() {
      const apps = Cache.get('a.apps') || [], chosen = new Set();
      const ta = h('textarea', { class: 'input', rows: 7, placeholder: 'budi@gmail.com\nsiti@gmail.com\n…satu email per baris (atau pisahkan dengan koma)', autofocus: true, 'aria-label': 'Daftar email' });
      const role = h('select', { class: 'select', 'aria-label': 'Peran' }, h('option', { value: 'Pengguna' }, 'Pengguna'), h('option', { value: 'Admin' }, 'Admin'));
      const btn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Impor');
      UI.openModal(close => {
        btn.onclick = async () => {
          if (!ta.value.trim()) { ta.focus(); return; }
          btn.disabled = true; btn.textContent = 'Mengimpor…';
          try {
            const r = await api('admin.users.import', { emails: ta.value, peran: role.value, akses: Array.from(chosen) });
            toast(r.ditambah + ' ditambahkan, ' + r.dilewati + ' sudah ada' + (r.tidakValid ? ', ' + r.tidakValid + ' tidak valid' : ''), 'ok');
            close(); Cache.stale('a.dash'); refresh();
          } catch (e) { btn.disabled = false; btn.textContent = 'Impor'; if (!guard(e)) toast(e.message, 'bad'); }
        };
        return h('div', null, h('h2', { class: 'modal-title' }, 'Impor Email'),
          h('div', { class: 'modal-body' }, ta, h('div', { class: 'field' }, h('label', null, 'Peran'), role),
            apps.length ? h('div', { class: 'field' }, h('label', null, 'Akses aplikasi (opsional)'), h('div', { class: 'checklist small' }, apps.map(a => h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: e => { e.target.checked ? chosen.add(a.id_app) : chosen.delete(a.id_app); } }), h('span', null, a.nama_app))))) : null),
          h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onclick: () => close() }, 'Batal'), btn));
      }, { title: 'Impor Email', wide: true });
    }
    function drawBulk() {
      bulk.hidden = !sel.size; UI.clear(bulk);
      if (!sel.size) return;
      bulk.appendChild(h('b', null, sel.size + ' dipilih'));
      bulk.appendChild(h('button', { class: 'btn btn-sm', type: 'button', onclick: openGrant }, 'Beri akses aplikasi'));
      bulk.appendChild(h('button', { class: 'btn btn-sm', type: 'button', onclick: () => bulkToggle('TRUE') }, 'Aktifkan'));
      bulk.appendChild(h('button', { class: 'btn btn-sm', type: 'button', onclick: () => bulkToggle('FALSE') }, 'Nonaktifkan'));
      bulk.appendChild(h('button', { class: 'btn btn-sm btn-ghost', type: 'button', onclick: () => { sel.clear(); draw(); } }, 'Batal'));
    }
    function draw() {
      if (!ctx.alive()) return;
      UI.clear(body);
      if (!users) { body.appendChild(UI.skeletonRows(6)); drawBulk(); return; }
      const list = users.filter(u => (!st.peran || u.peran === st.peran) && (!st.status || u.status_aktif === st.status) && (!st.q || ((u.nama || '') + ' ' + u.email).toLowerCase().indexOf(st.q) > -1));
      const pages = Math.max(1, Math.ceil(list.length / PAGE));
      st.page = Math.min(st.page, pages);
      const view = list.slice((st.page - 1) * PAGE, st.page * PAGE);
      const allOn = view.length && view.every(u => sel.has(u.email));
      const head = h('input', { type: 'checkbox', 'aria-label': 'Pilih semua di halaman ini', checked: !!allOn, onchange: e => { view.forEach(u => { e.target.checked ? sel.add(u.email) : sel.delete(u.email); }); draw(); } });
      const apps = Cache.get('a.apps') || [];
      const rows = view.map(u => h('tr', { class: u.status_aktif === 'TRUE' ? '' : 'dim' },
        h('td', { class: 'w-check' }, h('input', { type: 'checkbox', 'aria-label': 'Pilih ' + u.email, checked: sel.has(u.email), onchange: e => { e.target.checked ? sel.add(u.email) : sel.delete(u.email); drawBulk(); } })),
        h('td', null, h('div', { class: 'who' }, h('span', { class: 'avatar sm', style: { '--h': UI.hue(u.email) } }, UI.initials(u.nama || u.email)), h('span', null, h('b', null, u.nama || '—'), h('div', { class: 'muted small' }, u.email)))),
        h('td', null, rolePill(u.peran)),
        h('td', null, u.peran === 'Admin' ? h('span', { class: 'muted' }, 'Semua') : h('span', null, (u.akses.indexOf('*') > -1 ? apps.length : u.akses.length) + ' aplikasi')),
        h('td', null, statusPill(u.status_aktif)),
        h('td', { class: 'muted' }, rel(u.terakhir_login)),
        h('td', { class: 'acts' },
          h('a', { class: 'btn btn-sm', href: '#/admin/users/' + encodeURIComponent(u.email) }, icon('edit', 14), 'Akses'),
          h('button', { class: 'btn btn-sm', type: 'button', onclick: () => setStatus(u, u.status_aktif === 'TRUE' ? 'FALSE' : 'TRUE') }, u.status_aktif === 'TRUE' ? 'Nonaktifkan' : 'Aktifkan'))));
      body.appendChild(h('div', { class: 'card flush' }, tblWrap(h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, h('th', { class: 'w-check' }, head), h('th', null, 'Pengguna'), h('th', null, 'Peran'), h('th', null, 'Akses'), h('th', null, 'Status'), h('th', null, 'Login terakhir'), h('th', { class: 'acts' }, 'Aksi'))),
        h('tbody', null, rows.length ? rows : [h('tr', null, h('td', { colspan: 7, class: 'muted center' }, users.length ? 'Tidak ada pengguna yang cocok.' : 'Belum ada pengguna.'))]))),
        list.length > PAGE ? pager(st.page, pages, list.length, p => { st.page = p; draw(); }) : null));
      drawBulk();
    }
    draw();
    swr('a.users', F.users, { ttl: 30000, onData: d => { users = d; draw(); }, onError: e => { if (!users && ctx.alive() && !guard(e)) { UI.clear(body); body.appendChild(errBox(e, () => { UI.clear(ctx.main); Views.adminUsers(ctx); })); } } }).catch(() => { });
    swr('a.apps', F.apps, { ttl: 60000, onData: () => { if (users) draw(); } }).catch(() => { });
  };

  // ---------------------------------------------------------------- W-11 Ubah pengguna & akses aplikasi
  Views.adminUserForm = function (ctx) {
    const key = ctx.params[0], isNew = key === 'new', email0 = isNew ? '' : key;
    ctx.setTitle(isNew ? 'Tambah Pengguna' : 'Akses Pengguna');
    const host = h('div', { class: 'page-in' });
    ctx.main.appendChild(host);

    function build() {
      if (!ctx.alive()) return;
      const users = Cache.get('a.users'), apps = Cache.get('a.apps');
      if (!users || !apps) return;
      const cur = isNew ? null : users.filter(u => u.email === email0)[0];
      if (!isNew && !cur) { UI.clear(host); host.appendChild(h('div', { class: 'card' }, UI.empty('Pengguna tidak ditemukan', email0, h('a', { class: 'btn btn-primary', href: '#/admin/users' }, 'Kembali')))); return; }
      UI.clear(host);
      const u = cur || { email: '', nama: '', peran: 'Pengguna', status_aktif: 'TRUE', akses: [] };
      const me = OG.Session.user.email === u.email;
      const email = h('input', { class: 'input', id: 'u-email', type: 'email', value: u.email, disabled: !isNew, placeholder: 'nama@gmail.com', autocomplete: 'off', spellcheck: 'false', autofocus: isNew });
      const nama = h('input', { class: 'input', id: 'u-nama', value: u.nama, maxlength: 80, autocomplete: 'off' });
      const peran = h('select', { class: 'select', id: 'u-peran', disabled: me, onchange: syncRole }, h('option', { value: 'Pengguna', selected: u.peran !== 'Admin' }, 'Pengguna'), h('option', { value: 'Admin', selected: u.peran === 'Admin' }, 'Admin'));
      const aktif = h('input', { type: 'checkbox', id: 'u-aktif', checked: u.status_aktif === 'TRUE', disabled: me });
      const all = u.akses.indexOf('*') > -1;
      const boxes = apps.map(a => h('input', { type: 'checkbox', value: a.id_app, checked: all || u.akses.indexOf(a.id_app) > -1, 'aria-label': a.nama_app }));
      const selAll = h('input', { type: 'checkbox', id: 'u-all', onchange: e => boxes.forEach(b => { b.checked = e.target.checked; }) });
      const adminNote = h('p', { class: 'banner info', hidden: true }, icon('shield', 16), h('span', null, ' Admin otomatis memiliki akses ke semua aplikasi.'));
      const list = h('div', { class: 'checklist' }, apps.length ? apps.map((a, i) => h('label', { class: 'check' + (a.status_aktif === 'TRUE' ? '' : ' dim') }, boxes[i], UI.appIcon(a, 26), h('span', null, a.nama_app, a.status_aktif === 'TRUE' ? '' : ' (nonaktif)'))) : [h('p', { class: 'muted' }, 'Belum ada aplikasi. Tambahkan di menu Kelola Aplikasi.')]);
      function syncRole() { const adm = peran.value === 'Admin'; adminNote.hidden = !adm; list.classList.toggle('off', adm); selAll.disabled = adm; boxes.forEach(b => { b.disabled = adm; }); }
      const saveBtn = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Simpan Perubahan');
      const form = h('form', { class: 'card form', novalidate: true, onsubmit: async e => {
        e.preventDefault();
        const em = email.value.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { email.focus(); toast('Email tidak valid', 'bad'); return; }
        saveBtn.disabled = true; saveBtn.textContent = 'Menyimpan…';
        try {
          await api('admin.users.save', { email: em, nama: nama.value, peran: peran.value, status_aktif: aktif.checked ? 'TRUE' : 'FALSE', akses: peran.value === 'Admin' ? [] : boxes.filter(b => b.checked).map(b => b.value) });
          Cache.stale('a.users'); Cache.stale('a.dash'); Cache.stale('a.sess'); Cache.stale('boot');
          // perbarui cache lokal seketika agar daftar langsung benar
          const l = (Cache.get('a.users') || []).slice(), i = l.findIndex(x => x.email === em);
          const nu = { email: em, nama: nama.value || (i > -1 ? l[i].nama : ''), peran: peran.value, status_aktif: aktif.checked ? 'TRUE' : 'FALSE', terakhir_login: i > -1 ? l[i].terakhir_login : '', akses: peran.value === 'Admin' ? [] : boxes.filter(b => b.checked).map(b => b.value) };
          if (i > -1) l[i] = nu; else l.push(nu);
          Cache.set('a.users', l);
          toast('Perubahan disimpan', 'ok'); location.hash = '#/admin/users';
        } catch (x) { saveBtn.disabled = false; saveBtn.textContent = 'Simpan Perubahan'; if (!guard(x)) toast(x.message, 'bad'); }
      } },
        h('h3', null, 'Informasi pengguna'),
        h('div', { class: 'grid2' }, field('Email', email, isNew ? 'Akun Google yang akan dipakai masuk.' : 'Email tidak dapat diubah.', 'u-email'), field('Nama', nama, null, 'u-nama')),
        h('div', { class: 'grid2' }, field('Peran', peran, me ? 'Anda tidak dapat mengubah peran sendiri.' : null, 'u-peran'),
          h('div', { class: 'field' }, h('label', null, 'Status'), h('label', { class: 'check inline' }, aktif, h('span', null, 'Akun aktif')))),
        h('h3', null, 'Akses aplikasi'), adminNote,
        h('label', { class: 'check strong' }, selAll, h('span', null, 'Pilih semua')), list,
        h('div', { class: 'sticky-bar' }, h('a', { class: 'btn', href: '#/admin/users' }, 'Batal'), saveBtn));
      host.appendChild(h('a', { class: 'back', href: '#/admin/users' }, icon('left', 14), 'Kelola Pengguna'));
      host.appendChild(pageHead(isNew ? 'Tambah Pengguna' : (u.nama || u.email), isNew ? null : u.email));
      host.appendChild(form);
      if (!isNew && !me) host.appendChild(h('div', { class: 'card danger-zone' }, h('div', null, h('h3', null, 'Cabut semua sesi'), h('p', { class: 'muted' }, 'Pengguna ini akan dikeluarkan dari semua perangkat dan harus masuk kembali.')),
        h('button', { class: 'btn btn-danger-o', type: 'button', onclick: async () => {
          if (!(await UI.confirmDialog({ title: 'Cabut semua sesi?', body: (u.nama || u.email) + ' akan keluar dari semua perangkat.', confirmLabel: 'Cabut sesi', danger: true }))) return;
          try { await api('admin.sessions.revoke', { email: u.email }); Cache.stale('a.sess'); toast('Semua sesi dicabut', 'ok'); } catch (x) { if (!guard(x)) toast(x.message, 'bad'); }
        } }, 'Cabut sesi')));
      syncRole();
    }
    const need = () => { if (!ctx.alive()) return; if (Cache.get('a.users') && Cache.get('a.apps')) build(); };
    if (!(Cache.get('a.users') && Cache.get('a.apps'))) host.appendChild(UI.skeletonRows(4, 'tall'));
    need();
    swr('a.users', F.users, { ttl: 30000, onData: () => need() }).catch(() => { });
    swr('a.apps', F.apps, { ttl: 60000, onData: () => need() }).catch(() => { });
  };

  // ---------------------------------------------------------------- W-12 Laporan
  Views.adminReports = function (ctx) {
    ctx.setTitle('Laporan');
    const st = { preset: 30, from: '', to: '' };
    const body = h('div');
    let data = null, bounds = dayBounds(30);
    const fromI = h('input', { class: 'input', type: 'date', 'aria-label': 'Dari tanggal', onchange: () => { st.preset = 0; st.from = fromI.value; load(); markPreset(); } });
    const toI = h('input', { class: 'input', type: 'date', 'aria-label': 'Sampai tanggal', onchange: () => { st.preset = 0; st.to = toI.value; load(); markPreset(); } });
    const presets = [7, 30, 90].map(n => h('button', { class: 'seg', type: 'button', onclick: () => { st.preset = n; load(); markPreset(); } }, n + ' hari'));
    function markPreset() { presets.forEach((b, i) => { const on = st.preset === [7, 30, 90][i]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
    const exX = h('button', { class: 'btn', type: 'button', onclick: () => doExport('xlsx') }, icon('download', 16), 'Excel');
    const exP = h('button', { class: 'btn', type: 'button', onclick: () => doExport('pdf') }, icon('download', 16), 'PDF');
    ctx.main.appendChild(h('div', { class: 'page-in' }, pageHead('Laporan', 'Penggunaan aplikasi berdasarkan peluncuran', [exX, exP]),
      h('div', { class: 'toolbar' }, h('div', { class: 'segs', role: 'group', 'aria-label': 'Rentang cepat' }, presets), h('div', { class: 'range' }, fromI, h('span', null, 's/d'), toI)), body));

    function rangeLabel() { return fmtDT(bounds.from).slice(0, 11) + ' - ' + fmtDT(bounds.to).slice(0, 11); }
    function doExport(kind) {
      if (!data) return;
      const am = data.perApp, pd = data.perDay, tu = data.topUsers, name = 'laporan-onegate-' + stamp();
      if (kind === 'xlsx') Export.download(Export.xlsx([
        { name: 'Per Aplikasi', headers: ['Aplikasi', 'Peluncuran'], rows: am.map(x => [x.nama_app, x.n]) },
        { name: 'Per Hari', headers: ['Tanggal', 'Peluncuran'], rows: pd.map(x => [x.d, x.n]) },
        { name: 'Pengguna Teraktif', headers: ['Nama', 'Email', 'Peluncuran'], rows: tu.map(x => [x.nama, x.email, x.n]) }]), name + '.xlsx');
      else Export.download(Export.pdf({ title: 'Laporan OneGate Hub', subtitle: 'Rentang: ' + rangeLabel() + '  |  Total peluncuran: ' + data.total + '  |  Dibuat: ' + fmtDT(new Date().toISOString()), sections: [
        { title: 'Akses per aplikasi', columns: [{ h: 'Aplikasi', w: 4 }, { h: 'Peluncuran', w: 1 }], rows: am.map(x => [x.nama_app, x.n]) },
        { title: 'Peluncuran per hari', columns: [{ h: 'Tanggal', w: 2 }, { h: 'Peluncuran', w: 1 }], rows: pd.filter(x => x.n > 0).map(x => [x.d, x.n]) },
        { title: '10 pengguna teraktif', columns: [{ h: 'Nama', w: 2 }, { h: 'Email', w: 3 }, { h: 'Peluncuran', w: 1 }], rows: tu.map(x => [x.nama || '-', x.email, x.n]) }] }), name + '.pdf');
      toast('Berkas ' + kind.toUpperCase() + ' diunduh', 'ok');
    }
    function draw() {
      if (!ctx.alive()) return;
      UI.clear(body);
      if (!data) { body.appendChild(UI.skeletonRows(3, 'tall')); return; }
      body.appendChild(h('p', { class: 'muted small' }, 'Total ' + nf(data.total) + ' peluncuran' + (data.partial ? ' (data lebih lama dari 20.000 baris log terakhir tidak ikut dihitung)' : '')));
      body.appendChild(h('div', { class: 'two-col' },
        Charts.card({ title: 'Akses per aplikasi', chart: Charts.hbarChart({ data: data.perApp.map(x => ({ label: x.nama_app, value: x.n })), name: 'Peluncuran' }), table: Charts.simpleTable(['Aplikasi', 'Peluncuran'], data.perApp.map(x => [x.nama_app, nf(x.n)])) }),
        Charts.card({ title: '10 pengguna teraktif', chart: Charts.hbarChart({ data: data.topUsers.map(x => ({ label: x.nama || x.email, value: x.n, sub: x.nama ? x.email : '' })), name: 'Peluncuran' }), table: Charts.simpleTable(['Pengguna', 'Email', 'Peluncuran'], data.topUsers.map(x => [x.nama || '—', x.email, nf(x.n)])) })));
      body.appendChild(Charts.card({ title: 'Peluncuran per hari', chart: Charts.lineChart({ data: data.perDay.map(x => ({ x: x.d, y: x.n })), name: 'Peluncuran' }), table: Charts.simpleTable(['Tanggal', 'Peluncuran'], data.perDay.slice().reverse().map(x => [Charts.fmtDay(x.d), nf(x.n)])) }));
    }
    function load() {
      if (st.preset) { bounds = dayBounds(st.preset); fromI.value = dateVal(new Date(bounds.from)); toI.value = dateVal(new Date(bounds.to)); st.from = fromI.value; st.to = toI.value; }
      else {
        if (!st.from || !st.to) return;
        if (st.from > st.to) { toast('Tanggal awal harus sebelum tanggal akhir', 'bad'); return; }
        bounds = { from: startOf(st.from), to: endOf(st.to) };
      }
      const key = repKey(bounds.from, bounds.to), mine = key;
      data = Cache.get(key) || null; draw();
      swr(key, () => api('admin.reports', { from: bounds.from, to: bounds.to, off: OFF() }, { read: true }), { ttl: 30000, onData: d => { if (mine === repKey(bounds.from, bounds.to) && ctx.alive()) { data = d; draw(); } }, onError: e => { if (ctx.alive() && !guard(e)) { toast(e.message, 'bad'); if (!data) { UI.clear(body); body.appendChild(errBox(e, load)); } } } }).catch(() => { });
    }
    load(); markPreset();
  };

  // ---------------------------------------------------------------- W-13 Log akses
  Views.adminLog = function (ctx) {
    ctx.setTitle('Log Akses');
    const st = { from: '', to: '', email: '', id_app: '', aksi: '', status: '', q: '', page: 1, size: 25 };
    const body = h('div');
    const params = () => ({ from: st.from ? startOf(st.from) : '', to: st.to ? endOf(st.to) : '', email: st.email, id_app: st.id_app, aksi: st.aksi, status: st.status, q: st.q });
    const apps = (Cache.get('a.apps') || (Cache.get('boot') || {}).apps || []), users = Cache.get('a.users') || [];
    const mkSel = (label, opts, key) => h('select', { class: 'select', 'aria-label': label, onchange: e => { st[key] = e.target.value; st.page = 1; load(); } }, h('option', { value: '' }, label), opts.map(o => h('option', { value: o[0] }, o[1])));
    const fFrom = h('input', { class: 'input', type: 'date', 'aria-label': 'Dari tanggal', onchange: e => { st.from = e.target.value; st.page = 1; load(); } });
    const fTo = h('input', { class: 'input', type: 'date', 'aria-label': 'Sampai tanggal', onchange: e => { st.to = e.target.value; st.page = 1; load(); } });
    const fUser = h('input', { class: 'input', list: 'dl-users', placeholder: 'Email pengguna', 'aria-label': 'Filter pengguna', autocomplete: 'off', onchange: e => { st.email = e.target.value.trim().toLowerCase(); st.page = 1; load(); } });
    const dl = h('datalist', { id: 'dl-users' }, users.map(u => h('option', { value: u.email }, u.nama)));
    const fQ = h('input', { class: 'input', type: 'search', placeholder: 'Cari teks…', 'aria-label': 'Cari teks', oninput: UI.debounce(e => { st.q = e.target.value.trim(); st.page = 1; load(); }, 350) });
    const reset = h('button', { class: 'btn btn-sm btn-ghost', type: 'button', onclick: () => { Object.assign(st, { from: '', to: '', email: '', id_app: '', aksi: '', status: '', q: '', page: 1 }); ctx.main.innerHTML = ''; Views.adminLog(ctx); } }, 'Reset');
    const exBtns = [['xlsx', 'Excel'], ['pdf', 'PDF'], ['csv', 'CSV']].map(x => h('button', { class: 'btn btn-sm', type: 'button', onclick: () => doExport(x[0]) }, icon('download', 14), x[1]));
    ctx.main.appendChild(h('div', { class: 'page-in' }, pageHead('Log Akses', 'Riwayat masuk, keluar, dan pembukaan aplikasi', h('div', { class: 'row-gap' }, exBtns)),
      h('div', { class: 'filters card' },
        h('div', { class: 'range' }, fFrom, h('span', null, 's/d'), fTo), fUser, dl,
        mkSel('Semua aplikasi', apps.map(a => [a.id_app, a.nama_app]), 'id_app'),
        mkSel('Semua aksi', [['LOGIN', 'Masuk'], ['LOGOUT', 'Keluar'], ['LAUNCH', 'Buka aplikasi'], ['SSO_VERIFY', 'Verifikasi SSO']], 'aksi'),
        mkSel('Semua status', [['OK', 'OK'], ['DITOLAK', 'Ditolak']], 'status'), fQ, reset), body));

    async function doExport(kind) {
      try {
        toast('Menyiapkan unduhan…');
        const r = await api('admin.logs.export', params());
        const am = appMap(), um = userMap();
        const headers = ['Waktu', 'Nama', 'Email', 'Aplikasi', 'Aksi', 'Status'];
        const rows = r.rows.map(x => [x[0], um[x[1]] || '', x[1], x[2] === '-' ? '' : (am[x[2]] || x[2]), x[3], x[4]]);
        const name = 'log-akses-onegate-' + stamp();
        if (kind === 'xlsx') Export.download(Export.xlsx([{ name: 'Log Akses', headers, rows }]), name + '.xlsx');
        else if (kind === 'csv') Export.download(Export.csv(headers, rows), name + '.csv');
        else Export.download(Export.pdf({ title: 'Log Akses OneGate Hub', subtitle: r.total + ' baris' + (r.terpotong ? ' (dipotong ' + r.rows.length + ' terbaru)' : '') + '  |  Dibuat: ' + fmtDT(new Date().toISOString()), sections: [{ title: '', columns: [{ h: 'Waktu', w: 2.2 }, { h: 'Nama', w: 2 }, { h: 'Email', w: 3 }, { h: 'Aplikasi', w: 2.4 }, { h: 'Aksi', w: 1.8 }, { h: 'Status', w: 1 }], rows: rows.map(x => [fmtDT(x[0]), x[1], x[2], x[3], x[4], x[5]]) }] }), name + '.pdf');
        toast(kind.toUpperCase() + ' diunduh (' + r.rows.length + ' baris)', 'ok');
      } catch (e) { if (!guard(e)) toast(e.message, 'bad'); }
    }
    function draw(d, loading) {
      if (!ctx.alive()) return;
      UI.clear(body);
      if (!d) { body.appendChild(UI.skeletonRows(6)); return; }
      const am = appMap(), um = userMap();
      const rows = d.rows.map(r => h('tr', null,
        h('td', { class: 'nowrap' }, fmtDT(r[0])),
        h('td', null, um[r[1]] ? h('span', null, h('b', null, um[r[1]]), h('div', { class: 'muted small' }, r[1])) : r[1]),
        h('td', null, r[2] === '-' ? '—' : (am[r[2]] || r[2])),
        h('td', null, h('code', null, r[3])), h('td', null, logPill(r[4]))));
      body.appendChild(h('div', { class: 'card flush' + (loading ? ' busy' : '') }, tblWrap(h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, ['Waktu', 'Pengguna', 'Aplikasi', 'Aksi', 'Status'].map(x => h('th', null, x)))),
        h('tbody', null, rows.length ? rows : [h('tr', null, h('td', { colspan: 5, class: 'muted center' }, 'Tidak ada log yang cocok dengan filter.'))]))),
        pager(d.page, d.pages, d.total, p => { st.page = p; load(); }, st.size, n => { st.size = n; st.page = 1; load(); })));
      if (d.partial) body.appendChild(h('p', { class: 'hint' }, 'Rentang ini lebih panjang dari log yang dibaca (20.000 baris terbaru). Hasil mungkin tidak lengkap.'));
    }
    let last = null;
    function load() {
      const p = Object.assign(params(), { page: st.page, size: st.size }), key = 'a.log.' + JSON.stringify(p);
      last = key;
      if (!Cache.has(key)) draw(null); else draw(Cache.get(key), true);
      swr(key, () => api('admin.logs.query', p, { read: true }), { ttl: 20000, onData: d => { if (last === key) draw(d); }, onError: e => { if (last === key && ctx.alive() && !guard(e)) { UI.clear(body); body.appendChild(errBox(e, load)); } } }).catch(() => { });
    }
    load();
    if (!Cache.get('a.users')) swr('a.users', F.users, { ttl: 60000, onData: u => { UI.clear(dl); u.forEach(x => dl.appendChild(h('option', { value: x.email }, x.nama))); } }).catch(() => { });
  };

  // ---------------------------------------------------------------- W-14 Sesi aktif
  Views.adminSessions = function (ctx) {
    ctx.setTitle('Sesi Aktif');
    const body = h('div');
    let data = Cache.get('a.sess') || null;
    ctx.main.appendChild(h('div', { class: 'page-in' }, pageHead('Sesi Aktif', 'Pantau dan cabut sesi masuk pengguna', h('button', { class: 'btn btn-sm', type: 'button', onclick: () => swr('a.sess', F.sess, { force: true, onData: d => { data = d; draw(); } }).catch(() => { }) }, icon('refresh', 14), 'Segarkan')), body));
    async function revoke(r) {
      if (!(await UI.confirmDialog({ title: 'Cabut sesi ini?', body: (r.nama || r.email) + (r.saya ? ' (ini sesi Anda — Anda akan keluar).' : ' akan keluar dari sesi ini dan harus masuk kembali.'), confirmLabel: 'Cabut', danger: true }))) return;
      const prev = r.status; r.status = 'Dicabut'; data.aktif = Math.max(0, data.aktif - 1); Cache.set('a.sess', data); draw();
      try { await api('admin.sessions.revoke', { sid: r.sid }); toast('Sesi dicabut', 'ok'); Cache.stale('a.dash'); }
      catch (e) { r.status = prev; data.aktif++; Cache.set('a.sess', data); draw(); if (!guard(e)) toast(e.message, 'bad'); }
    }
    function draw() {
      if (!ctx.alive()) return;
      UI.clear(body);
      if (!data) { body.appendChild(UI.skeletonRows(5)); return; }
      OG.Bus.emit('sessions-count', data.aktif);
      const rows = data.rows.map(r => h('tr', { class: r.status === 'Aktif' ? '' : 'dim' },
        h('td', null, h('b', null, r.nama || '—'), r.saya ? h('span', { class: 'me' }, ' (Anda)') : null, h('div', { class: 'muted small' }, r.email)),
        h('td', { class: 'nowrap' }, fmtDT(r.dibuat)), h('td', { class: 'nowrap' }, fmtDT(r.exp)),
        h('td', null, UI.pill(r.status, r.status === 'Aktif' ? 'ok' : r.status === 'Dicabut' ? 'bad' : 'mute')),
        h('td', { class: 'acts' }, r.status === 'Aktif' ? h('button', { class: 'btn btn-sm btn-danger-o', type: 'button', onclick: () => revoke(r) }, 'Cabut') : null)));
      body.appendChild(h('p', { class: 'muted small' }, data.aktif + ' sesi aktif dari ' + data.rows.length + ' sesi terbaru'));
      body.appendChild(h('div', { class: 'card flush' }, tblWrap(h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, ['Pengguna', 'Masuk', 'Berakhir', 'Status', 'Aksi'].map((x, i) => h('th', { class: i === 4 ? 'acts' : '' }, x)))),
        h('tbody', null, rows.length ? rows : [h('tr', null, h('td', { colspan: 5, class: 'muted center' }, 'Belum ada sesi.'))])))));
    }
    draw();
    swr('a.sess', F.sess, { ttl: 15000, onData: d => { data = d; draw(); }, onError: e => { if (!data && ctx.alive() && !guard(e)) { UI.clear(body); body.appendChild(errBox(e, () => { UI.clear(ctx.main); Views.adminSessions(ctx); })); } } }).catch(() => { });
  };
})(window);
