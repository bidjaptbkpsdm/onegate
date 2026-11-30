/* OneGate Hub — views-user.js
 * Halaman autentikasi dan portal pengguna: W-01 Masuk, W-02 Akun tidak terdaftar, W-03/04 Dasbor, W-05 Peluncuran. */
(function (g) {
  'use strict';
  const { h, icon, toast } = UI;
  const { api, apiGet, swr, Cache, Session, LS } = OG;
  const Views = (g.Views = g.Views || {});

  // ---------------------------------------------------------------- Google Identity Services
  let gisPromise = null;
  function loadGIS() {
    if (g.google && g.google.accounts && g.google.accounts.id) return Promise.resolve();
    if (gisPromise) return gisPromise;
    gisPromise = new Promise((resolve, reject) => {
      const sc = h('script', { src: 'https://accounts.google.com/gsi/client', async: true, defer: true });
      sc.onload = () => resolve();
      sc.onerror = () => { gisPromise = null; sc.remove(); reject(new Error('gis')); };
      document.head.appendChild(sc);
    });
    return gisPromise;
  }
  function loadConfig() {
    const cached = LS.get('cfg');
    const fresh = apiGet({ action: 'publicConfig' }).then(r => { if (r && r.success && r.data.clientId) LS.set('cfg', r.data); return r.data; });
    return cached && cached.clientId ? (fresh.catch(() => { }), Promise.resolve(cached)) : fresh;
  }
  // Dipanggil sedini mungkin (sebelum halaman masuk dirender) agar tombol Google muncul cepat.
  Views.preloadLogin = function () { if (OG.configured()) { loadGIS().catch(() => { }); loadConfig().catch(() => { }); } };

  // ---------------------------------------------------------------- W-01 Masuk
  Views.login = function (ctx) {
    ctx.setTitle('Masuk');
    const btnHost = h('div', { class: 'gbtn' }, h('div', { class: 'skel btn-skel' }));
    const msg = h('div', { class: 'form-msg bad', role: 'alert', hidden: true });
    const busy = h('div', { class: 'auth-busy', hidden: true }, h('div', { class: 'spin' }), h('span', null, 'Memeriksa akun Anda…'));
    const card = h('div', { class: 'auth-card card' },
      h('div', { class: 'brand-lg' }, icon('gate', 30)),
      h('h1', null, 'OneGate Hub'),
      h('p', { class: 'muted lead' }, 'Satu kali masuk untuk semua aplikasi Anda'),
      btnHost, busy, msg,
      h('p', { class: 'fine' }, 'Hanya akun yang terdaftar yang dapat masuk.'),
      h('p', { class: 'fine' }, 'Butuh akses? Hubungi administrator Anda.'));
    ctx.main.appendChild(h('div', { class: 'auth-wrap' }, card));

    function showErr(text, retry) {
      msg.hidden = false; UI.clear(msg);
      msg.appendChild(h('span', null, text));
      if (retry) msg.appendChild(h('button', { class: 'btn btn-sm', type: 'button', onclick: init }, 'Coba lagi'));
    }
    async function onCredential(resp) {
      if (!ctx.alive()) return;
      msg.hidden = true; busy.hidden = false; btnHost.style.display = 'none';
      try {
        const r = await api('auth.login', { credential: resp.credential }, { auth: false });
        Session.save(r.token, r.exp, r.user);
        Cache.set('boot', { user: r.user, apps: r.apps, exp: r.exp }, true);
        LS.del('denied');
        OG.Bus.emit('logged-in');
        location.hash = '#/';
      } catch (e) {
        busy.hidden = true; btnHost.style.display = '';
        if (e.code === 'NOT_REGISTERED') { LS.set('denied', { email: e.extra.email || '' }); location.hash = '#/denied'; return; }
        showErr(e.message, false);
      }
    }
    async function init() {
      msg.hidden = true;
      if (!OG.configured()) { UI.clear(btnHost); showErr('URL server belum diisi. Buka berkas js/config.js lalu isi GAS_URL dengan URL Web App /exec.', false); return; }
      try {
        const [cfg] = await Promise.all([loadConfig(), loadGIS()]);
        if (!ctx.alive()) return;
        if (!cfg || !cfg.clientId) throw new Error('cfg');
        g.google.accounts.id.initialize({ client_id: cfg.clientId, callback: onCredential, auto_select: false, ux_mode: 'popup' });
        UI.clear(btnHost);
        const w = Math.max(220, Math.min(340, (card.clientWidth || 340) - 48));
        g.google.accounts.id.renderButton(btnHost, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', width: w, logo_alignment: 'left', locale: 'id' });
      } catch (e) {
        UI.clear(btnHost);
        showErr('Tidak dapat memuat tombol Masuk dengan Google. Periksa koneksi internet atau Client ID di server.', true);
      }
    }
    init();
  };

  // ---------------------------------------------------------------- W-02 Akun tidak terdaftar
  Views.denied = function (ctx) {
    ctx.setTitle('Akun belum terdaftar');
    const d = LS.get('denied') || {};
    ctx.main.appendChild(h('div', { class: 'auth-wrap' }, h('div', { class: 'auth-card card center' },
      h('div', { class: 'state-ico bad' }, icon('lock', 30)),
      h('h1', null, 'Akun belum terdaftar'),
      d.email ? h('p', { class: 'mono-chip' }, d.email) : null,
      h('p', { class: 'muted' }, 'Akun Google ini belum terdaftar atau tidak aktif di OneGate Hub. Minta administrator untuk menambahkan email di atas.'),
      h('button', { class: 'btn btn-primary block', type: 'button', onclick: () => { try { g.google.accounts.id.disableAutoSelect(); } catch (e) { } location.hash = '#/login'; } }, 'Masuk dengan akun lain'),
      h('p', { class: 'fine' }, 'Hubungi administrator untuk meminta akses.'))));
  };

  // ---------------------------------------------------------------- W-03/04 Dasbor
  Views.dashboard = function (ctx) {
    ctx.setTitle('Dasbor');
    let apps = (Cache.get('boot') || {}).apps || null, q = '';
    const grid = h('div', { class: 'app-grid' });
    const sub = h('p', { class: 'muted' });
    const search = h('input', { class: 'input search', type: 'search', placeholder: 'Cari aplikasi…', 'aria-label': 'Cari aplikasi', autocomplete: 'off' });
    const banner = h('div', { class: 'banner warn', hidden: true });
    const nama = (Session.user && Session.user.nama) || '';
    ctx.main.appendChild(h('div', { class: 'page-in' },
      h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Selamat datang' + (nama ? ', ' + nama.split(' ')[0] : '')), sub)),
      banner, h('div', { class: 'toolbar' }, h('div', { class: 'search-box' }, icon('search', 16), search)), grid));

    function card(a) {
      return h('a', { class: 'app-card', href: '#/launch/' + encodeURIComponent(a.id_app), 'aria-label': 'Buka ' + a.nama_app },
        UI.appIcon(a, 46),
        h('div', { class: 'app-meta' }, h('h3', null, a.nama_app), h('p', null, a.deskripsi || 'Aplikasi')),
        h('div', { class: 'app-foot' }, h('span', { class: 'status-dot' }, h('i', { class: 'dot ok' }), 'Aktif'), h('span', { class: 'btn btn-primary btn-sm' }, 'Buka', icon('right', 14))));
    }
    function render() {
      UI.clear(grid);
      if (!apps) { for (let i = 0; i < 4; i++) grid.appendChild(h('div', { class: 'app-card skel-card' }, h('div', { class: 'skel', style: { width: '46px', height: '46px' } }), h('div', { class: 'skel', style: { height: '16px', width: '60%' } }), h('div', { class: 'skel', style: { height: '12px', width: '90%' } }))); sub.textContent = 'Memuat aplikasi…'; return; }
      sub.textContent = apps.length ? 'Anda memiliki akses ke ' + apps.length + ' aplikasi' : 'Belum ada aplikasi yang tersedia untuk Anda';
      const list = apps.filter(a => !q || (a.nama_app + ' ' + (a.deskripsi || '')).toLowerCase().indexOf(q) > -1);
      if (!apps.length) grid.appendChild(UI.empty('Belum ada aplikasi', 'Belum ada aplikasi yang ditetapkan untuk Anda. Hubungi administrator.'));
      else if (!list.length) grid.appendChild(UI.empty('Tidak ditemukan', 'Tidak ada aplikasi yang cocok dengan "' + q + '".'));
      else list.forEach(a => grid.appendChild(card(a)));
    }
    search.addEventListener('input', () => { q = search.value.trim().toLowerCase(); render(); });
    render();

    swr('boot', () => api('hub.boot', {}, { read: true }), {
      ttl: 15000, persist: true,
      onData: d => {
        if (!ctx.alive()) return;
        apps = d.apps; banner.hidden = true;
        if (d.user && Session.user && (d.user.peran !== Session.user.peran || d.user.nama !== Session.user.nama)) { Session.save(Session.token, Session.exp, d.user); OG.Bus.emit('user-changed'); }
        render();
      },
      onError: (e, had) => {
        if (!ctx.alive() || e.code === 'AUTH') return;
        if (had) { banner.hidden = false; UI.clear(banner); banner.appendChild(icon('wifioff', 16)); banner.appendChild(h('span', null, ' Menampilkan data tersimpan. ' + e.message)); }
        else { UI.clear(grid); grid.appendChild(UI.empty('Gagal memuat aplikasi', e.message, h('button', { class: 'btn btn-primary', type: 'button', onclick: () => Views.dashboard.retry && Views.dashboard.retry() }, 'Coba lagi'))); }
      }
    }).catch(() => { });
    Views.dashboard.retry = () => { UI.clear(ctx.main); Views.dashboard(ctx); };
  };

  // ---------------------------------------------------------------- W-05 Peluncuran aplikasi (SSO)
  Views.launch = function (ctx) {
    const id = ctx.params[0];
    const apps = (Cache.get('boot') || {}).apps || [];
    const app = apps.filter(a => a.id_app === id)[0];
    ctx.setTitle('Membuka aplikasi');
    const body = h('div', { class: 'auth-card card center' });
    ctx.main.appendChild(h('div', { class: 'auth-wrap' }, body));

    function working() {
      UI.clear(body);
      body.appendChild(app ? UI.appIcon(app, 56) : h('div', { class: 'state-ico' }, icon('layers', 28)));
      body.appendChild(h('div', { class: 'spin big' }));
      body.appendChild(h('h1', null, 'Membuka ' + (app ? app.nama_app : 'aplikasi') + '…'));
      body.appendChild(h('p', { class: 'muted' }, 'Mengamankan sesi Anda'));
      const slow = h('p', { class: 'fine', hidden: true }, 'Terlalu lama? ', h('a', { href: '#/launch/' + encodeURIComponent(id), onclick: e => { e.preventDefault(); go(); } }, 'Coba lagi'));
      body.appendChild(slow);
      setTimeout(() => { slow.hidden = false; }, 7000);
    }
    function failed(e) {
      UI.clear(body);
      body.appendChild(h('div', { class: 'state-ico bad' }, icon(e.code === 'FORBIDDEN' ? 'ban' : 'alert', 30)));
      body.appendChild(h('h1', null, e.code === 'FORBIDDEN' ? 'Akses ditolak' : 'Gagal membuka aplikasi'));
      body.appendChild(h('p', { class: 'muted' }, e.message));
      body.appendChild(h('a', { class: 'btn btn-primary block', href: '#/' }, 'Kembali ke dasbor'));
    }
    async function go() {
      working();
      try {
        const r = await api('hub.launch', { id_app: id });
        if (!ctx.alive()) return;
        // Ganti riwayat agar tombol "kembali" dari aplikasi mendarat di dasbor, bukan meluncurkan ulang.
        history.replaceState(null, '', '#/');
        location.assign(r.url);
      } catch (e) { if (ctx.alive() && e.code !== 'AUTH') failed(e); }
    }
    go();
  };
})(window);
