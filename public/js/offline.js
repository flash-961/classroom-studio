// Client-side offline file availability (IndexedDB) + service worker registration.
// Each signed-in user's offline copies are isolated and cleared on account switch.
const OfflineFiles = (() => {
  const DB = 'cs-offline-files';
  const STORE = 'files';
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('Offline storage is not supported in this browser.'));
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'uploadId' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Could not open offline storage.'));
    });
    return dbPromise;
  }

  async function put(uploadId, blob, meta = {}) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({
        uploadId: String(uploadId),
        blob,
        name: meta.name || 'File',
        mimeType: meta.mimeType || blob.type || 'application/octet-stream',
        size: blob.size || meta.size || 0,
        text: meta.text || '',
        savedAt: Date.now(),
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function get(uploadId) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(String(uploadId));
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function remove(uploadId) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(String(uploadId));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function list() {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function clearAll() {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  // Fetch a file with auth and store it locally for offline opening,
  // including extracted text for DOCX/PDF/text preview without internet.
  async function saveFromServer(uploadId, meta = {}) {
    const headers = window.API && window.API.token ? { Authorization: 'Bearer ' + window.API.token } : {};
    const res = await fetch('/api/files/' + encodeURIComponent(uploadId) + '/download', { headers });
    if (!res.ok) throw new Error('Could not download file for offline use.');
    const blob = await res.blob();
    let text = '';
    try {
      const tr = await fetch('/api/files/' + encodeURIComponent(uploadId) + '/text', { headers });
      if (tr.ok) text = (await tr.json()).text || '';
    } catch {}
    await put(uploadId, blob, { ...meta, text });
    return blob;
  }

  return { put, get, remove, list, clearAll, saveFromServer };
})();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
