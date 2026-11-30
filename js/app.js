/* OneGate Hub — app.js
 * Router hash + cangkang (shell). Cangkang hanya dibangun ulang saat "mode" berubah (bare/user/admin);
 * berpindah menu hanya mengganti isi <main>, sehingga navigasi terasa instan. */
(function (g) {
  'use strict';
  const { h, icon, toast } = UI;
  const { Session, Cache, LS, Bus, api, apiBatch } = OG;
  const root = document.getElementById('app');

  const ROUTES = [
    [/^$|^\/$/, 'user', 'dashboard', Views.dashboard],
    [/^\/login$/, 'bare', 'login', Views.login],
    [/^\/denied$/, 'bare', 'denied', Views.denied],
    [/^\/launch\/(.+)$/, 'bare', 'launch', Views.launch],
    [/^\/admin\/?$/, 'admin', 'admin', Views.adminDash],
    [/^\/admin\/apps\/(.+)$/, 'admin', 'apps', Views.adminAppForm],
    [/^\/admin\/apps\/?$/, 'admin', 'apps', Views.adminApps],
    [/^\/admin\/users\/(.+)$/, 'admin', 'users', Views.adminUserForm],
    [/^\/admin\/users\/?$/, 'admin', 'users', Views.adminUsers],
    [/^\/admin\/reports\/?$/, 'admin', 'reports', Views.adminReports],
    [/^\/admin\/log\/?$/, 'admin', 'log', Views.adminLog],
    [/^\/admin\/sessions\/?$/, 'admin', 'sessions', Views.adminSessions]
  ];

  let shell = null, mode = null, token = 0, leave = [], installEvt = null, prefetched = false;

  // ---------------------------------------------------------------- tema
  function applyTheme(t) {
    if (t === 'dark' || t === 'light') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
    const dark = t === 'dark' || (!t && matchMedia('(prefers-color-scheme: dark)').matches);
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.setAttribute('content', dark ? '#0B1220' : '#F8FAFC');
  }
  function isDark() { const t = document.documentElement.getAttribute('data-theme'); return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; }
  function toggleTheme() { const t = isDark() ? 'light' : 'dark'; LS.set('theme', t); applyTheme(t); refreshThemeBtn(); }
  function refreshThemeBtn() { document.querySelectorAll('[data-theme-btn]').forEach(b => { UI.clear(b); b.appendChild(icon(isDark() ? 'sun' : 'moon', 18)); b.setAttribute('aria-label', isDark() ? 'Mode terang' : 'Mode gelap'); }); }
  applyTheme(LS.get('theme'));

  // ---------------------------------------------------------------- aksi sesi
  async function logout() {
    const had = Session.token;
    try { g.google && g.google.accounts && g.google.accounts.id.disableAutoSelect(); } catch (e) { }
    if (had) api('auth.logout', {}).catch(() => { });
    Session.clear(); prefetched = false;
    go('#/login');
  }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }

  Bus.on('auth-lost', () => { if (!Session.token) return; Session.clear(); prefetched = false; toast('Sesi berakhir, silakan masuk kembali', 'bad'); go('#/login'); });
  Bus.on('logged-in', () => { prefetched = false; });
  Bus.on('user-changed', () => { if (mode && shell) { const m = mode; mode = null; route(); } });
  Bus.on('sessions-count', n => { const b = document.getElementById('nav-sess-badge'); if (b) { b.textContent = n; b.hidden = !n; } });

  // Ambil semua data admin sekali (satu panggilan batch) agar perpindahan menu tanpa menunggu.
  function prefetchAdmin() {
    if (prefetched || !Session.isAdmin) return;
    prefetched = true;
    const calls = Views.adminPrefetch();
    const run = () => apiBatch(calls.map(c => ({ action: c.action, data: c.data }))).then(res => {
      res.forEach((r, i) => { if (r && r.success) Cache.set(calls[i].key, r.data); });
      const s = Cache.get('a.sess'); if (s) Bus.emit('sessions-count', s.aktif);
    }).catch(() => { prefetched = false; });
    (g.requestIdleCallback || (f => setTimeout(f, 300)))(run);
  }

  // ---------------------------------------------------------------- cangkang
  function avatarMenu() {
    const u = Session.user || {};
    const menu = h('div', { class: 'menu', hidden: true, role: 'menu' },
      h('div', { class: 'menu-head' }, h('b', null, u.nama || u.email), h('div', { class: 'muted small' }, u.email), h('div', null, UI.pill(u.peran, u.peran === 'Admin' ? 'info' : 'mute'))),
      u.peran === 'Admin' ? h('a', { class: 'menu-item', role: 'menuitem', href: '#/admin' }, icon('shield', 16), 'Panel Admin') : null,
      h('button', { class: 'menu-item install', type: 'button', role: 'menuitem', hidden: !installEvt, onclick: doInstall }, icon('download', 16), 'Pasang aplikasi'),
      h('button', { class: 'menu-item', type: 'button', role: 'menuitem', onclick: logout }, icon('logout', 16), 'Keluar'));
    const btn = h('button', { class: 'avatar', type: 'button', 'aria-haspopup': 'menu', 'aria-label': 'Menu akun', style: { '--h': UI.hue(u.email || 'x') }, onclick: e => { e.stopPropagation(); menu.hidden = !menu.hidden; } }, UI.initials(u.nama || u.email));
    document.addEventListener('click', () => { menu.hidden = true; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') menu.hidden = true; });
    return h('div', { class: 'acct' }, btn, menu);
  }
  function doInstall() { if (!installEvt) return; installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; document.querySelectorAll('.install').forEach(b => { b.hidden = true; }); }); }
  g.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; document.querySelectorAll('.install').forEach(b => { b.hidden = false; }); });

  const themeBtn = () => h('button', { class: 'icon-btn', type: 'button', 'data-theme-btn': '1', onclick: toggleTheme });
  const offline = () => h('div', { class: 'banner warn offline', hidden: navigator.onLine, id: 'offline-bar' }, icon('wifioff', 16), h('span', null, ' Anda sedang offline. Menampilkan data tersimpan.'));

  function buildShell(m) {
    UI.clear(root); leave = [];
    const main = h('main', { id: 'main', tabindex: '-1' });
    if (m === 'bare') {
      root.appendChild(h('div', { class: 'bare' }, h('div', { class: 'bare-top' }, themeBtn()), offline(), main));
    } else if (m === 'user') {
      root.appendChild(h('div', { class: 'user-shell' },
        h('header', { class: 'topbar' }, h('a', { class: 'brand', href: '#/' }, h('span', { class: 'brand-ico' }, icon('gate', 20)), 'OneGate Hub'), h('div', { class: 'top-r' }, themeBtn(), avatarMenu())),
        offline(), h('div', { class: 'content' }, main)));
    } else {
      const nav = [['admin', '#/admin', 'grid', 'Dasbor'], ['apps', '#/admin/apps', 'layers', 'Kelola Aplikasi'], ['users', '#/admin/users', 'users', 'Kelola Pengguna'], ['reports', '#/admin/reports', 'chart', 'Laporan'], ['log', '#/admin/log', 'list', 'Log Akses'], ['sessions', '#/admin/sessions', 'clock', 'Sesi Aktif']];
      const close = () => document.body.classList.remove('drawer-open');
      const side = h('aside', { class: 'sidebar', 'aria-label': 'Navigasi admin' },
        h('a', { class: 'brand', href: '#/admin' }, h('span', { class: 'brand-ico' }, icon('gate', 20)), 'OneGate Hub', h('span', { class: 'tag' }, 'Admin')),
        h('nav', null, nav.map(n => h('a', { class: 'nav-item', href: n[1], 'data-nav': n[0], onclick: close }, icon(n[2], 18), h('span', null, n[3]), n[0] === 'sessions' ? h('i', { class: 'badge', id: 'nav-sess-badge', hidden: true }) : null))),
        h('a', { class: 'nav-item back-portal', href: '#/', onclick: close }, icon('left', 18), h('span', null, 'Kembali ke Portal')));
      root.appendChild(h('div', { class: 'admin-shell' }, side, h('div', { class: 'scrim', onclick: close }),
        h('div', { class: 'admin-main' },
          h('header', { class: 'topbar' }, h('button', { class: 'icon-btn menu-btn', type: 'button', 'aria-label': 'Buka menu', onclick: () => document.body.classList.add('drawer-open') }, icon('menu', 20)), h('span', { class: 'top-title', id: 'top-title' }), h('div', { class: 'top-r' }, themeBtn(), avatarMenu())),
          offline(), h('div', { class: 'content' }, main))));
      const s = Cache.get('a.sess'); if (s) Bus.emit('sessions-count', s.aktif);
    }
    shell = { main }; mode = m; refreshThemeBtn();
  }

  function setActive(key) {
    document.querySelectorAll('.nav-item[data-nav]').forEach(a => { const on = a.getAttribute('data-nav') === key; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }

  // ---------------------------------------------------------------- router
  function route() {
    const my = ++token;
    leave.forEach(f => { try { f(); } catch (e) { } }); leave = [];
    document.body.classList.remove('drawer-open');
    const path = (location.hash || '#/').replace(/^#/, '').replace(/\?.*$/, '');
    let hit = null;
    for (const r of ROUTES) { const m = path.match(r[0]); if (m) { hit = { mode: r[1], key: r[2], view: r[3], params: m.slice(1).map(decodeURIComponent) }; break; } }
    const logged = Session.ok;
    if (!hit) { go(logged ? '#/' : '#/login'); return; }
    if (!logged && hit.key !== 'login' && hit.key !== 'denied') { go('#/login'); return; }
    if (logged && hit.key === 'login') { go('#/'); return; }
    if (hit.mode === 'admin' && !Session.isAdmin) { toast('Halaman ini khusus Admin', 'bad'); go('#/'); return; }

    if (mode !== hit.mode || !shell || !root.contains(shell.main)) buildShell(hit.mode);
    UI.clear(shell.main);
    window.scrollTo(0, 0);
    setActive(hit.key);
    const ctx = {
      main: shell.main, params: hit.params,
      alive: () => my === token,
      setTitle: t => { document.title = t + ' · OneGate Hub'; const e = document.getElementById('top-title'); if (e) e.textContent = t; },
      onLeave: f => { leave.push(f); }
    };
    try { hit.view(ctx); }
    catch (e) { console.error(e); shell.main.appendChild(UI.empty('Terjadi kesalahan', 'Halaman gagal ditampilkan.', h('a', { class: 'btn btn-primary', href: '#/' }, 'Kembali'))); }
    if (hit.mode === 'admin' || (logged && Session.isAdmin)) prefetchAdmin();
  }

  // ---------------------------------------------------------------- start
  g.addEventListener('hashchange', route);
  g.addEventListener('online', () => { document.querySelectorAll('.offline').forEach(b => { b.hidden = true; }); Cache.stale('a.'); Cache.stale('boot'); });
  g.addEventListener('offline', () => { document.querySelectorAll('.offline').forEach(b => { b.hidden = false; }); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener && matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!LS.get('theme')) { applyTheme(null); refreshThemeBtn(); } });

  if (Session.load()) Cache.restore('boot');
  else { Views.preloadLogin(); }
  // bangunkan server GAS lebih awal (hindari cold start saat tombol masuk ditekan)
  if (OG.configured() && !Session.ok) OG.apiGet({ ping: 1 }).catch(() => { });
  route();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    g.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { }); });
  }
})(window);
