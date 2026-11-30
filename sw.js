/* OneGate Hub service worker: cache-first untuk cangkang statis, jaringan untuk semua panggilan API (GAS).
 * Naikkan VERSI setiap kali berkas frontend berubah. */
const VERSI = 'og-v1';
const SHELL = ['./', './index.html', './css/style.css', './manifest.json', './js/config.js', './js/core.js', './js/ui.js', './js/charts.js', './js/export.js', './js/views-user.js', './js/views-admin.js', './js/app.js', './icons/icon-192.png', './icons/favicon-32.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSI).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSI).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return; // API GAS, Google GSI: langsung ke jaringan
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => {
    const net = fetch(r).then(res => { if (res && res.ok) { const cp = res.clone(); caches.open(VERSI).then(c => c.put(r, cp)); } return res; });
    if (hit) { net.catch(() => { }); return hit; }  // stale-while-revalidate
    return net.catch(() => caches.match('./index.html'));
  }));
});
