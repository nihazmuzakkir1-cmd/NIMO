const IMAGE_DB_NAME = 'nimo_image_db_v1';
const IMAGE_STORE_NAME = 'images';
const IMAGE_DB_VERSION = 1;

export const IDB_IMAGE_PREFIX = 'idb-img://';

const resolvedImageCache = new Map<string, string>();
let preloadPromise: Promise<void> | null = null;

function openImageDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable on this browser.'));
      return;
    }
    const request = indexedDB.open(IMAGE_DB_NAME, IMAGE_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IMAGE_STORE_NAME)) {
        db.createObjectStore(IMAGE_STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('Could not open local image storage.'));
  });
}

export function isStoredImageRef(src: string): boolean {
  return typeof src === 'string' && src.trim().startsWith(IDB_IMAGE_PREFIX);
}

export function resolveStoredImageUrl(src: string): string {
  if (!src) return '';
  const trimmed = src.trim();
  if (!isStoredImageRef(trimmed)) return trimmed;
  return resolvedImageCache.get(trimmed) || '';
}

export async function preloadAllStoredImages(): Promise<void> {
  if (preloadPromise) return preloadPromise;
  preloadPromise = (async () => {
    try {
      const db = await openImageDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IMAGE_STORE_NAME, 'readonly');
        const store = tx.objectStore(IMAGE_STORE_NAME);
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (cursor) {
            const key = String(cursor.key);
            const val = cursor.value;
            if (typeof val === 'string' && val.startsWith('data:image/')) {
              resolvedImageCache.set(key, val);
            }
            cursor.continue();
          } else {
            resolve();
          }
        };
        req.onerror = () => reject(req.error);
      });
      db.close();
    } catch {
      // Fallback safely when IndexedDB is unavailable in private windows
    }
  })();
  return preloadPromise;
}

export async function loadStoredImageAsync(ref: string): Promise<string | null> {
  if (!isStoredImageRef(ref)) return ref;
  const cached = resolvedImageCache.get(ref);
  if (cached) return cached;
  try {
    const db = await openImageDb();
    const result = await new Promise<string | null>((resolve, reject) => {
      const tx = db.transaction(IMAGE_STORE_NAME, 'readonly');
      const req = tx.objectStore(IMAGE_STORE_NAME).get(ref);
      req.onsuccess = () =>
        resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (result) {
      resolvedImageCache.set(ref, result);
    }
    return result;
  } catch {
    return null;
  }
}

export async function saveProductImage(dataUrl: string): Promise<string> {
  const key = `${IDB_IMAGE_PREFIX}img_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
  resolvedImageCache.set(key, dataUrl);
  try {
    const db = await openImageDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IMAGE_STORE_NAME, 'readwrite');
      tx.objectStore(IMAGE_STORE_NAME).put(dataUrl, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to store image.'));
    });
    db.close();
    return key;
  } catch {
    // Graceful fallback: return compressed data URL directly if IndexedDB fails
    return dataUrl;
  }
}

export async function deleteStoredImage(ref: string): Promise<void> {
  if (!isStoredImageRef(ref)) return;
  resolvedImageCache.delete(ref);
  try {
    const db = await openImageDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IMAGE_STORE_NAME, 'readwrite');
      tx.objectStore(IMAGE_STORE_NAME).delete(ref);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup errors
  }
}
