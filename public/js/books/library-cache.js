import { getToken } from '../core/state.js';

const STORE = 'snapshots';
const LIBRARY = 'my-books';
let opening;
let lastSnapshot;
let revision = 0;

function openCache() {
  if (!globalThis.indexedDB) return Promise.resolve(null);
  opening ??= new Promise(resolve => {
    const request = indexedDB.open('pathmap-library-cache', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        opening = undefined;
      };
      resolve(request.result);
    };
    request.onerror = request.onblocked = () => resolve(null);
  });
  return opening;
}

async function sessionFingerprint(token) {
  if (!token || !globalThis.crypto?.subtle) return null;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function readLibraryCache(token) {
  try {
    const session = await sessionFingerprint(token);
    if (!session) return null;
    const db = await openCache();
    if (!db || getToken() !== token) return null;
    const snapshot = await new Promise(resolve => {
      const request = db.transaction(STORE).objectStore(STORE).get(LIBRARY);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    });
    if (getToken() !== token || snapshot?.session !== session) return null;
    if (![snapshot.books, snapshot.series, snapshot.stashes].every(Array.isArray)) return null;
    lastSnapshot = snapshot;
    return snapshot;
  } catch {
    return null;
  }
}

export async function writeLibraryCache(books, series, stashes) {
  try {
    const token = getToken();
    if (!token || ![books, series, stashes].every(Array.isArray)) return;
    if (lastSnapshot?.books === books && lastSnapshot.series === series && lastSnapshot.stashes === stashes) return;
    const writeRevision = ++revision;
    const session = await sessionFingerprint(token);
    if (!session) return;
    const db = await openCache();
    if (!db || getToken() !== token || revision !== writeRevision) return;
    const snapshot = { session, books, series, stashes };
    const transaction = db.transaction(STORE, 'readwrite');
    transaction.oncomplete = () => { if (getToken() === token) lastSnapshot = snapshot; };
    transaction.objectStore(STORE).put(snapshot, LIBRARY);
  } catch {
    // The library can always be loaded directly from the server.
  }
}

export async function clearLibraryCache() {
  lastSnapshot = undefined;
  revision++;
  try {
    const db = await openCache();
    if (db && !getToken()) db.transaction(STORE, 'readwrite').objectStore(STORE).delete(LIBRARY);
  } catch {
    // A cached snapshot is only readable by the session that wrote it.
  }
}
