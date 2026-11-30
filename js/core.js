/* OneGate Hub — core.js
 * Sesi, klien REST (fetch text/plain → bebas CORS preflight), cache stale-while-revalidate,
 * deduplikasi permintaan kembar, dan event bus. Tanpa dependensi. */
(function (g) {
  'use strict';
  const NS = 'og1.';

  const LS = {
    get(k) { try { const v = localStorage.getItem(NS + k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) { /* penyimpanan penuh/diblokir: abaikan */ } },
    del(k) { try { localStorage.removeItem(NS + k); } catch (e) { } },
    wipe() { try { Object.keys(localStorage).filter(k => k.indexOf(NS) === 0 && k !== NS + 'theme').forEach(k => localStorage.removeItem(k)); } catch (e) { } }
  };

  const Bus = {
    h: {},
    on(ev, fn) { (this.h[ev] = this.h[ev] || []).push(fn); },
    emit(ev, d) { (this.h[ev] || []).slice().forEach(fn => { try { fn(d); } catch (e) { console.error(e); } }); }
  };

  class ApiError extends Error {
    constructor(message, code, extra) { super(message); this.code = code || 'ERR'; this.extra = extra || {}; }
  }

  // ---------- cache memori (+ persistensi opsional) ----------
  const Cache = {
    m: new Map(),
    has(k) { return this.m.has(k); },
    get(k) { const e = this.m.get(k); return e ? e.data : undefined; },
    age(k) { const e = this.m.get(k); return e ? Date.now() - e.t : Infinity; },
    set(k, data, persist) {
      this.m.set(k, { t: Date.now(), data });
      if (persist) LS.set('c.' + k, { t: Date.now(), data });
    },
    restore(k) { const e = LS.get('c.' + k); if (e && e.data !== undefined) { this.m.set(k, e); return e.data; } return undefined; },
    del(prefix) { Array.from(this.m.keys()).forEach(k => { if (k.indexOf(prefix) === 0) this.m.delete(k); }); },
    // Tandai basi tanpa menghapus: tampilan tetap instan, data diperbarui di latar.
    stale(prefix) { this.m.forEach((e, k) => { if (k.indexOf(prefix) === 0) e.t = 0; }); },
    clear() { this.m.clear(); }
  };

  // ---------- sesi ----------
  const Session = {
    token: null, exp: 0, user: null,
    load() {
      const s = LS.get('ses');
      if (s && s.token && s.exp > Date.now()) { this.token = s.token; this.exp = s.exp; this.user = s.user; return true; }
      this.clear();
      return false;
    },
    save(token, exp, user) { this.token = token; this.exp = exp; this.user = user; LS.set('ses', { token, exp, user }); },
    clear() { this.token = null; this.exp = 0; this.user = null; LS.wipe(); Cache.clear(); },
    get ok() { return !!this.token && this.exp > Date.now(); },
    get isAdmin() { return !!this.user && this.user.peran === 'Admin'; }
  };

  // ---------- klien REST ----------
  const gasUrl = () => (g.APP_CONFIG && g.APP_CONFIG.GAS_URL) || '';
  const configured = () => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(gasUrl()) || /^https?:\/\/(localhost|127\.0\.0\.1)/.test(gasUrl());

  async function rpc(body, timeout, retries) {
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), timeout || 30000);
    try {
      const res = await fetch(gasUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // WAJIB text/plain agar tidak memicu preflight
        body: JSON.stringify(body), signal: ctl.signal, redirect: 'follow'
      });
      return await res.json();
    } catch (e) {
      if (retries > 0) return rpc(body, timeout, retries - 1);
      throw e;
    } finally { clearTimeout(to); }
  }

  const inflight = new Map();

  function fail(res, auth) {
    if (res.code === 'AUTH' && auth) Bus.emit('auth-lost');
    const extra = {};
    Object.keys(res).forEach(k => { if (['success', 'message', 'code', 'ms', 'v'].indexOf(k) < 0) extra[k] = res[k]; });
    return new ApiError(res.message || 'Terjadi kesalahan.', res.code, extra);
  }

  // opt: { read:true → dedupe + 1x ulang otomatis, auth:false → tanpa token, timeout }
  function api(action, data, opt) {
    opt = opt || {};
    if (!configured()) return Promise.reject(new ApiError('URL server belum diisi. Edit js/config.js lalu isi GAS_URL.', 'SETUP'));
    const body = { action: action, data: data || {} };
    if (opt.auth !== false && Session.token) body.token = Session.token;
    const key = opt.read ? action + '|' + JSON.stringify(data || {}) : null;
    if (key && inflight.has(key)) return inflight.get(key);
    const p = (async () => {
      let res;
      try { res = await rpc(body, opt.timeout, opt.read ? 1 : 0); }
      catch (e) { throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.', 'NET'); }
      if (!res || !res.success) throw fail(res || {}, opt.auth !== false);
      return res.data;
    })();
    if (key) { inflight.set(key, p); p.then(() => inflight.delete(key), () => inflight.delete(key)); }
    return p;
  }

  // Beberapa panggilan dalam satu permintaan.
  async function apiBatch(calls) {
    let res;
    try { res = await rpc({ action: 'batch', token: Session.token, calls: calls }, 45000, 0); }
    catch (e) { throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.', 'NET'); }
    if (!res || !res.success) throw fail(res || {}, true);
    const out = res.data.results;
    if (out.some(r => r.code === 'AUTH')) Bus.emit('auth-lost');
    return out;
  }

  // GET publik ringan (ping, publicConfig)
  async function apiGet(params) {
    const q = Object.keys(params).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(params[k])).join('&');
    const res = await fetch(gasUrl() + '?' + q, { redirect: 'follow' });
    return res.json();
  }

  // ---------- stale-while-revalidate ----------
  const pending = new Map();
  /** Tampilkan data cache SEKETIKA, lalu perbarui di latar bila sudah basi. */
  function swr(key, fetcher, opt) {
    opt = opt || {};
    const ttl = opt.ttl == null ? 30000 : opt.ttl;
    const has = Cache.has(key);
    if (has && opt.onData) opt.onData(Cache.get(key), { cached: true });
    if (has && Cache.age(key) < ttl && !opt.force) return Promise.resolve(Cache.get(key));
    let p = pending.get(key);
    if (!p) {
      p = Promise.resolve().then(fetcher).then(d => { Cache.set(key, d, opt.persist); return d; });
      pending.set(key, p);
      p.then(() => pending.delete(key), () => pending.delete(key));
    }
    return p.then(d => { if (opt.onData) opt.onData(d, { cached: false }); return d; })
      .catch(e => { if (opt.onError) opt.onError(e, has); else if (!has) throw e; });
  }

  g.OG = { LS, Bus, ApiError, Cache, Session, api, apiBatch, apiGet, swr, configured, gasUrl };
})(window);
