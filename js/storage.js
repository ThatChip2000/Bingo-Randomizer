/**
 * IndexedDB persistence wrapper for Bingo Randomizer.
 * Stores application JSON state and uploaded image Blobs locally in the browser.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'bingo-randomizer-db';
  const DB_VERSION = 1;
  const STATE_STORE = 'state';
  const BLOBS_STORE = 'blobs';
  const STATE_KEY = 'appState';

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve) => {
      if (!('indexedDB' in global)) {
        console.warn('IndexedDB no disponible; ejecutando en memoria.');
        resolve(null);
        return;
      }

      try {
        const req = global.indexedDB.open(DB_NAME, DB_VERSION);

        req.onupgradeneeded = (event) => {
          const db = event.target.result;
          if (!db.objectStoreNames.contains(STATE_STORE)) {
            db.createObjectStore(STATE_STORE);
          }
          if (!db.objectStoreNames.contains(BLOBS_STORE)) {
            db.createObjectStore(BLOBS_STORE);
          }
        };

        req.onsuccess = () => resolve(req.result);
        req.onerror = () => {
          console.warn('Error al abrir IndexedDB:', req.error);
          resolve(null);
        };
      } catch (err) {
        console.warn('Excepción al abrir IndexedDB:', err);
        resolve(null);
      }
    });

    return dbPromise;
  }

  function runTx(storeName, mode, executor) {
    return openDb().then((db) => {
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(storeName, mode);
          const store = tx.objectStore(storeName);
          let result;
          const req = executor(store);
          if (req && typeof req.onsuccess !== 'undefined') {
            req.onsuccess = () => {
              result = req.result;
            };
          }
          tx.oncomplete = () => resolve(result !== undefined ? result : true);
          tx.onerror = () => {
            console.warn('Error en transacción IndexedDB:', tx.error);
            resolve(null);
          };
          tx.onabort = () => resolve(null);
        } catch (err) {
          console.warn('Excepción en transacción IndexedDB:', err);
          resolve(null);
        }
      });
    });
  }

  async function init() {
    const db = await openDb();
    return Boolean(db);
  }

  async function loadState() {
    const data = await runTx(STATE_STORE, 'readonly', (store) => store.get(STATE_KEY));
    return data && typeof data === 'object' ? data : null;
  }

  async function saveState(state) {
    return runTx(STATE_STORE, 'readwrite', (store) => store.put(state, STATE_KEY));
  }

  async function saveBlob(id, blob) {
    return runTx(BLOBS_STORE, 'readwrite', (store) => store.put(blob, id));
  }

  async function getBlob(id) {
    return runTx(BLOBS_STORE, 'readonly', (store) => store.get(id));
  }

  async function getAllBlobs() {
    const db = await openDb();
    if (!db) return new Map();

    return new Promise((resolve) => {
      const map = new Map();
      try {
        const tx = db.transaction(BLOBS_STORE, 'readonly');
        const store = tx.objectStore(BLOBS_STORE);
        const req = store.openCursor();
        req.onsuccess = (event) => {
          const cursor = event.target.result;
          if (cursor) {
            map.set(cursor.key, cursor.value);
            cursor.continue();
          }
        };
        tx.oncomplete = () => resolve(map);
        tx.onerror = () => resolve(map);
      } catch (err) {
        console.warn('Error al leer blobs de IndexedDB:', err);
        resolve(map);
      }
    });
  }

  async function deleteBlob(id) {
    return runTx(BLOBS_STORE, 'readwrite', (store) => store.delete(id));
  }

  async function clearAll() {
    await runTx(STATE_STORE, 'readwrite', (store) => store.clear());
    await runTx(BLOBS_STORE, 'readwrite', (store) => store.clear());
    return true;
  }

  global.BingoStorage = {
    init,
    loadState,
    saveState,
    saveBlob,
    getBlob,
    getAllBlobs,
    deleteBlob,
    clearAll
  };
})(window);
