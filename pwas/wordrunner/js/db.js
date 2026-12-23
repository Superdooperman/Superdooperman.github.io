/**
 * IndexedDB persistence layer for WordRunner (books, reading progress, bookmarks).
 * Falls back cleanly to in-memory storage if IndexedDB is unavailable.
 * © 2026 Superdooperman
 */

const DB_NAME = "wordrunner_db";
const DB_VERSION = 1;

const STORE_BOOKS = "books";
const STORE_PROGRESS = "progress";
const STORE_BOOKMARKS = "bookmarks";

let dbPromise = null;
const memoryFallback = {
  books: new Map(),
  progress: new Map(),
  bookmarks: new Map()
};

function hasIndexedDB() {
  return typeof indexedDB !== "undefined";
}

function openDB() {
  if (!hasIndexedDB()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_BOOKS)) {
          db.createObjectStore(STORE_BOOKS, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_PROGRESS)) {
          db.createObjectStore(STORE_PROGRESS, { keyPath: "bookId" });
        }
        if (!db.objectStoreNames.contains(STORE_BOOKMARKS)) {
          const bm = db.createObjectStore(STORE_BOOKMARKS, { keyPath: "id" });
          bm.createIndex("byBook", "bookId", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function txOp(storeName, mode, fn) {
  return openDB().then((db) => {
    if (!db) return null;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = fn(store);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  });
}

export async function saveBook(bookRecord) {
  memoryFallback.books.set(bookRecord.id, bookRecord);
  const db = await openDB();
  if (!db) return bookRecord;
  await txOp(STORE_BOOKS, "readwrite", (s) => s.put(bookRecord));
  return bookRecord;
}

export async function getBook(bookId) {
  const db = await openDB();
  if (!db) return memoryFallback.books.get(bookId) || null;
  const res = await txOp(STORE_BOOKS, "readonly", (s) => s.get(bookId));
  return res || memoryFallback.books.get(bookId) || null;
}

export async function listBooks() {
  const db = await openDB();
  if (!db) return Array.from(memoryFallback.books.values());
  const res = await txOp(STORE_BOOKS, "readonly", (s) => s.getAll());
  return Array.isArray(res) ? res : [];
}

export async function deleteBook(bookId) {
  memoryFallback.books.delete(bookId);
  memoryFallback.progress.delete(bookId);
  for (const [k, v] of memoryFallback.bookmarks.entries()) {
    if (v.bookId === bookId) memoryFallback.bookmarks.delete(k);
  }
  const db = await openDB();
  if (!db) return;
  await txOp(STORE_BOOKS, "readwrite", (s) => s.delete(bookId));
  await txOp(STORE_PROGRESS, "readwrite", (s) => s.delete(bookId));
  const bms = await listBookmarks(bookId);
  for (const bm of bms) {
    await deleteBookmark(bm.id);
  }
}

export async function saveProgress(progressRecord) {
  memoryFallback.progress.set(progressRecord.bookId, progressRecord);
  const db = await openDB();
  if (!db) return progressRecord;
  await txOp(STORE_PROGRESS, "readwrite", (s) => s.put(progressRecord));
  return progressRecord;
}

export async function getProgress(bookId) {
  const db = await openDB();
  if (!db) return memoryFallback.progress.get(bookId) || null;
  const res = await txOp(STORE_PROGRESS, "readonly", (s) => s.get(bookId));
  return res || memoryFallback.progress.get(bookId) || null;
}

export async function listAllProgress() {
  const db = await openDB();
  if (!db) return Array.from(memoryFallback.progress.values());
  const res = await txOp(STORE_PROGRESS, "readonly", (s) => s.getAll());
  return Array.isArray(res) ? res : [];
}

export async function saveBookmark(bm) {
  memoryFallback.bookmarks.set(bm.id, bm);
  const db = await openDB();
  if (!db) return bm;
  await txOp(STORE_BOOKMARKS, "readwrite", (s) => s.put(bm));
  return bm;
}

export async function listBookmarks(bookId) {
  const db = await openDB();
  if (!db) {
    return Array.from(memoryFallback.bookmarks.values())
      .filter((b) => !bookId || b.bookId === bookId)
      .sort((a, b) => b.createdAt - a.createdAt);
  }
  const all = await txOp(STORE_BOOKMARKS, "readonly", (s) =>
    bookId ? s.index("byBook").getAll(bookId) : s.getAll()
  );
  return (Array.isArray(all) ? all : []).sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteBookmark(id) {
  memoryFallback.bookmarks.delete(id);
  const db = await openDB();
  if (!db) return;
  await txOp(STORE_BOOKMARKS, "readwrite", (s) => s.delete(id));
}
