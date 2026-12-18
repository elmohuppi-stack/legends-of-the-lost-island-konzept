/**
 * Speicherung in IndexedDB. Jeder Speicherplatz ist ein Eintrag mit dem Slot-Namen als Schlüssel.
 * Laden startet die Seite neu: der gewählte Slot steht bis dahin in sessionStorage.
 */
const DB_NAME = 'legends-of-the-lost-island';
const STORE = 'saves';
const PENDING_KEY = 'lotli.pendingLoad';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, action) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** @param {string} slot @param {object} data */
export function writeSave(slot, data) {
  return run('readwrite', (store) => store.put(data, slot));
}

/** @param {string} slot @returns {Promise<any | undefined>} */
export function readSave(slot) {
  return run('readonly', (store) => store.get(slot));
}

/** Ladeanforderung für nach dem Neustart merken. @param {string} slot */
export function requestLoadAfterReload(slot) {
  sessionStorage.setItem(PENDING_KEY, slot);
}

/** Ladeanforderung abholen und löschen. @returns {string | null} */
export function takePendingLoad() {
  const slot = sessionStorage.getItem(PENDING_KEY);
  sessionStorage.removeItem(PENDING_KEY);
  return slot;
}
