// KUSH — Append-Only IndexedDB Storage (No-Delete Guarantee)
import { ENTRY_TYPES, generateUUID, getDeviceId, normalizePaymentMode } from './constants.js';
import { getActiveFestivalId } from './festivals.js';

const DB_NAME = 'kush_utsav_db';
const DB_VERSION = 1;
const STORE_NAME = 'entries';
const VALID_TYPES = new Set(Object.values(ENTRY_TYPES));

function broadcastLedgerUpdate(year, festivalId = 'ganesh') {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('kush_ledger_realtime');
      ch.postMessage({ type: 'ledger_updated', year, festivalId, ts: Date.now() });
      ch.close();
    }
  } catch {
    // ignore
  }
  try {
    localStorage.setItem('kush_ledger_ping', `${Date.now()}`);
  } catch {
    // ignore
  }
}

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('year', 'year', { unique: false });
        store.createIndex('entry_type', 'entry_type', { unique: false });
        store.createIndex('sync_status', 'sync_status', { unique: false });
        store.createIndex('created_at', 'created_at', { unique: false });
      }
    };
    req.onblocked = () => {
      dbPromise = null;
      reject(new Error('Database upgrade blocked by another open tab.'));
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function normalizeRecord(raw, markAsSynced = null) {
  if (!raw || !VALID_TYPES.has(raw.entry_type)) {
    throw new Error(`Invalid entry type: ${raw?.entry_type}`);
  }
  const amount = Number(raw.amount);
  if (!Number.isFinite(amount)) {
    throw new Error('Invalid amount');
  }
  const nameOrItem = String(raw.name_or_item || '').trim();
  if (!nameOrItem) {
    throw new Error('Name or item description is required');
  }
  return {
    id: String(raw.id || generateUUID()),
    year: Number(raw.year) || new Date().getFullYear(),
    festival_id: String(raw.festival_id || 'ganesh'),
    entry_type: raw.entry_type,
    date: String(raw.date || '').trim(),
    name_or_item: nameOrItem,
    amount,
    payment_mode: normalizePaymentMode(raw.payment_mode || 'Cash'),
    category: String(raw.category || '').trim(),
    member_name: String(raw.member_name || '').trim(),
    mobile: String(raw.mobile || '').trim(),
    in_kind_item: String(raw.in_kind_item || '').trim(),
    notes: String(raw.notes || '').trim(),
    ref_entry_id: String(raw.ref_entry_id || '').trim(),
    created_by: String(raw.created_by || raw.member_name || 'Member').trim(),
    created_at: String(raw.created_at || new Date().toISOString()),
    device_id: String(raw.device_id || getDeviceId()),
    sync_status: markAsSynced === true ? 'synced' : (markAsSynced === false ? 'pending' : (raw.sync_status || 'pending'))
  };
}

/**
 * Append a brand-new immutable entry to local IndexedDB.
 * Note: No delete or amount-edit methods exist by design.
 */
export async function appendEntry(payload) {
  const db = await openDB();
  const entry = normalizeRecord({ festival_id: getActiveFestivalId(), ...payload }, false);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.add(entry);
    req.onsuccess = () => {
      broadcastLedgerUpdate(entry.year, entry.festival_id);
      resolve(entry);
    };
    req.onerror = () => reject(req.error);
  });
}

/**
 * Upsert remote/imported entries without overwriting existing local entries.
 * Deduplicates incoming batch by `id` before writing.
 */
export async function mergeExternalEntries(entries, markAsSynced = true) {
  if (!Array.isArray(entries) || entries.length === 0) return 0;

  const deduped = new Map();
  for (const raw of entries) {
    if (!raw || !raw.id || !VALID_TYPES.has(raw.entry_type)) continue;
    if (!deduped.has(String(raw.id))) {
      try {
        deduped.set(String(raw.id), normalizeRecord(raw, markAsSynced));
      } catch {
        // skip invalid rows cleanly
      }
    }
  }
  if (deduped.size === 0) return 0;

  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    let added = 0;

    deduped.forEach((record) => {
      const getReq = store.get(record.id);
      getReq.onsuccess = () => {
        if (!getReq.result) {
          const addReq = store.add(record);
          addReq.onsuccess = () => {
            added += 1;
          };
        }
      };
    });

    tx.oncomplete = () => {
      if (added > 0) broadcastLedgerUpdate();
      resolve(added);
    };
    tx.onerror = () => reject(tx.error);
  });
}

function sortEntries(list) {
  list.sort((a, b) =>
    (b.date || '').localeCompare(a.date || '') ||
    (b.created_at || '').localeCompare(a.created_at || '')
  );
  return list;
}

export async function getAllEntries() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(sortEntries(req.result || []));
    req.onerror = () => reject(req.error);
  });
}

export async function getEntriesByYear(year, festivalId = 'ganesh') {
  const db = await openDB();
  const fId = String(festivalId || 'ganesh');
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const idx = tx.objectStore(STORE_NAME).index('year');
    const req = idx.getAll(Number(year));
    req.onsuccess = () => {
      const rows = (req.result || []).filter((e) =>
        fId === 'ganesh' ? (!e.festival_id || e.festival_id === 'ganesh') : e.festival_id === fId
      );
      resolve(sortEntries(rows));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getPendingEntries() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const idx = tx.objectStore(STORE_NAME).index('sync_status');
    const req = idx.getAll('pending');
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function markEntriesSynced(ids) {
  if (!ids || ids.length === 0) return;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    ids.forEach((id) => {
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const rec = getReq.result;
        if (rec && rec.sync_status !== 'synced') {
          rec.sync_status = 'synced';
          store.put(rec);
        }
      };
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
