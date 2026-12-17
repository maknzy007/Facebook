import type { OfflineMediaItem } from '../types/offline';

const DB_NAME = 'facebookoffline_db';
const DB_VERSION = 1;
const ITEMS_STORE = 'items';
const BLOBS_STORE = 'blobs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ITEMS_STORE)) {
        db.createObjectStore(ITEMS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(BLOBS_STORE)) {
        db.createObjectStore(BLOBS_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

export async function getAllItems(): Promise<OfflineMediaItem[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ITEMS_STORE, 'readonly');
    const store = tx.objectStore(ITEMS_STORE);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result as OfflineMediaItem[]).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      resolve(items);
    };
    req.onerror = () => reject(req.error || new Error('Failed to read items'));
  });
}

export async function upsertItem(item: OfflineMediaItem): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ITEMS_STORE, 'readwrite');
    tx.objectStore(ITEMS_STORE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save item'));
  });
}

export async function upsertItems(items: OfflineMediaItem[]): Promise<void> {
  if (items.length === 0) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ITEMS_STORE, 'readwrite');
    const store = tx.objectStore(ITEMS_STORE);
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save items'));
  });
}

export async function deleteItemWithBlobs(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([ITEMS_STORE, BLOBS_STORE], 'readwrite');
    tx.objectStore(ITEMS_STORE).delete(id);
    tx.objectStore(BLOBS_STORE).delete(id);
    tx.objectStore(BLOBS_STORE).delete(`thumb_${id}`);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to delete item'));
  });
}

export async function saveMediaBlob(key: string, blob: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BLOBS_STORE, 'readwrite');
    tx.objectStore(BLOBS_STORE).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save media blob'));
  });
}

export async function getMediaBlob(key: string): Promise<Blob | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BLOBS_STORE, 'readonly');
    const req = tx.objectStore(BLOBS_STORE).get(key);
    req.onsuccess = () => resolve(req.result as Blob | undefined);
    req.onerror = () => reject(req.error || new Error('Failed to read media blob'));
  });
}

export async function clearAllOfflineCache(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([ITEMS_STORE, BLOBS_STORE], 'readwrite');
    tx.objectStore(ITEMS_STORE).clear();
    tx.objectStore(BLOBS_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to clear cache'));
  });
}

export async function getBrowserStorageEstimate(): Promise<{
  usageBytes: number;
  quotaBytes: number;
}> {
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      return {
        usageBytes: est.usage ?? 0,
        quotaBytes: est.quota ?? 0,
      };
    } catch {
      return { usageBytes: 0, quotaBytes: 0 };
    }
  }
  return { usageBytes: 0, quotaBytes: 0 };
}

export function formatBytesArabic(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 ميجا';
  const mb = bytes / (1024 * 1024);
  if (mb < 1) {
    const kb = Math.max(1, Math.round(bytes / 1024));
    return `${kb} كيلوبايت`;
  }
  if (mb < 1024) {
    return `${mb >= 100 ? Math.round(mb) : mb.toFixed(1)} ميجا`;
  }
  const gb = mb / 1024;
  return `${gb.toFixed(2)} جيجا`;
}

export function formatLimitLabel(mb: number): string {
  if (mb >= 10240) return 'غير محدود (+10 جيجا)';
  if (mb >= 1024) {
    const gb = mb / 1024;
    return Number.isInteger(gb) ? `${gb} جيجا` : `${gb.toFixed(1)} جيجا`;
  }
  return `${mb} ميجا`;
}
