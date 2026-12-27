// Tiny API client. Stores JWT in localStorage.
const API = {
  base: '/api',
  token: localStorage.getItem('cs.token') || '',
  user: JSON.parse(localStorage.getItem('cs.user') || 'null'),
  listeners: new Set(),
  getCache: new Map(),
  inflight: new Map(),

  setSession(token, user) {
    this.token = token || '';
    this.user = user || null;
    localStorage.setItem('cs.token', this.token);
    localStorage.setItem('cs.user', JSON.stringify(this.user));
    this.syncAuthCookie();
    this.invalidate();
    this.emit();
  },
  syncAuthCookie() {
    try {
      const secure = location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = this.token
        ? `cs.auth=${encodeURIComponent(this.token)}; path=/; SameSite=Lax${secure}`
        : 'cs.auth=; path=/; Max-Age=0; SameSite=Lax';
    } catch {}
  },
  clearSession() { this.setSession('', null); },
  invalidate() { this.getCache.clear(); this.inflight.clear(); },
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  emit() { this.listeners.forEach(fn => { try { fn(); } catch {} }); },

  async request(method, path, { body, headers = {}, raw = false, form, signal } = {}) {
    const opts = { method, headers: { ...headers } };
    if (signal) opts.signal = signal;
    if (this.token) opts.headers.Authorization = `Bearer ${this.token}`;
    if (form) {
      opts.body = form; // FormData; browser sets multipart boundary
    } else if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(this.base + path, opts);
    if (raw) return res;
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('application/json') ? await res.json() : await res.text();
    if (!res.ok) {
      const msg = (data && data.error) || (typeof data === 'string' && data) || `Request failed (${res.status})`;
      const err = new Error(msg); err.status = res.status; err.data = data; throw err;
    }
    return data;
  },
  // GETs are cached for a moment and shared while in flight: several widgets
  // often ask for the same resource during one render pass.
  get(path) {
    const cacheable = !/unread-count|events/.test(path);
    if (cacheable) {
      const hit = this.getCache.get(path);
      if (hit && Date.now() - hit.at < 5000) return Promise.resolve(hit.data);
      const running = this.inflight.get(path);
      if (running) return running;
    }
    const p = this.request('GET', path).then(data => {
      if (cacheable) { this.getCache.set(path, { at: Date.now(), data }); this.inflight.delete(path); }
      return data;
    }).catch(err => { this.inflight.delete(path); throw err; });
    if (cacheable) this.inflight.set(path, p);
    return p;
  },
  post(path, body) { this.invalidate(); return this.request('POST', path, { body }); },
  patch(path, body) { this.invalidate(); return this.request('PATCH', path, { body }); },
  del(path) { this.invalidate(); return this.request('DELETE', path); },
  upload(path, formData, method = 'POST', signal) { this.invalidate(); return this.request(method, path, { form: formData, signal }); },

  // Trigger a real browser download of an authenticated URL (e.g. ZIP / CSV / file).
  async download(url, filename) {
    const res = await this.request('GET', url, { raw: true });
    if (!res.ok) { const t = await res.text(); throw new Error(t || `Download failed (${res.status})`); }
    const blob = await res.blob();
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href; a.download = filename || 'download';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  },
};

API.syncAuthCookie();
window.API = API;
