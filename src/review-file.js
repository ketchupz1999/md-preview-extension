// A picker handle can be persisted and compared across tabs. Its name alone is not a file identity.
const pending = new WeakMap();
function openHandles() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('md-review-files', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('handles', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function findIdentity(handle) {
  if (handle.url) return handle.url;
  if (handle.reviewId) return 'import:' + handle.reviewId;
  if (!handle.isSameEntry) return 'temporary:' + crypto.randomUUID();
  return navigator.locks.request('md-review-files', async () => {
    const db = await openHandles();
    try {
      const rows = await new Promise((resolve, reject) => {
        const q = db.transaction('handles').objectStore('handles').getAll();
        q.onsuccess = () => resolve(q.result);
        q.onerror = () => reject(q.error);
      });
      for (const row of rows) {
        if (await handle.isSameEntry(row.handle)) return row.id;
      }
      const id = 'picker:' + crypto.randomUUID();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('handles', 'readwrite');
        tx.objectStore('handles').put({id, handle});
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
      return id;
    } finally { db.close(); }
  });
}
export function reviewIdentity(handle) {
  if (!pending.has(handle)) pending.set(handle, findIdentity(handle).catch(error => { pending.delete(handle); throw error; }));
  return pending.get(handle);
}
export const pathAlias = id => 'md-review:file-url:' + id;
export const notePrefix = id => 'md-review:note:' + encodeURIComponent(id) + ':';
export function noteNamespace(id) { return notePrefix(localStorage.getItem(pathAlias(id)) || id); }

// Copy first, then switch the pointer. A retry after storage failure is safe.
export function bindReviewPath(id, url) {
  const old = noteNamespace(id), target = notePrefix(url);
  if (old === target) return;
  const keys = Object.keys(localStorage).filter(k => k.startsWith(old));
  for (const k of keys) localStorage.setItem(target + k.slice(old.length), localStorage.getItem(k));
  localStorage.setItem(pathAlias(id), url);
  for (const k of keys) localStorage.removeItem(k);
}
