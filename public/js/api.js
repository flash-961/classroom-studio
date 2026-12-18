// Tiny API client. Stores JWT in localStorage.
const API = {
  base: '/api',
  token: localStorage.getItem('cs.token') || '',
  user: JSON.parse(localStorage.getItem('cs.user') || 'null'),
  listeners: new Set(),

  setSession(token, user) {
    this.token = token || '';
    this.user = user || null;
    localStorage.setItem('cs.token', this.token);
    localStorage.setItem('cs.user', JSON.stringify(this.user));
    this.emit();
  },
  clearSession() { this.setSession('', null); },
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  emit() { this.listeners.forEach(fn => { try { fn(); } catch {} }); },

  async request(method, path, { body, headers = {}, raw = false, form } = {}) {
    const opts = { method, headers: { ...headers } };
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
  get(path) { return this.request('GET', path); },
  post(path, body) { return this.request('POST', path, { body }); },
  patch(path, body) { return this.request('PATCH', path, { body }); },
  del(path) { return this.request('DELETE', path); },
  upload(path, formData, method = 'POST') { return this.request(method, path, { form: formData }); },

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

window.API = API;
