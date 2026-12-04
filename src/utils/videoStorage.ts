const DB_NAME = 'nimo_media_db_v1';
const STORE_NAME = 'videos';
const DB_VERSION = 1;
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB limit per video

function openVideoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Browser video storage is not supported on this device.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open video storage.'));
  });
}

export async function saveVideoFile(
  key: string,
  file: File
): Promise<{ ok: true; fileName: string } | { ok: false; error: string }> {
  const isVideoMime = file.type.startsWith('video/');
  const isVideoExt = /\.(mp4|mov|webm|m4v|3gp|mkv)$/i.test(file.name);
  if (!isVideoMime && !isVideoExt) {
    return { ok: false, error: 'Please select a valid video file (MP4, WebM, or MOV).' };
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return {
      ok: false,
      error: 'Video file is too large. Please upload a video under 25 MB.',
    };
  }

  try {
    const db = await openVideoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(file, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to store video.'));
    });
    db.close();
    return { ok: true, fileName: file.name };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not save video on this device.',
    };
  }
}

export async function loadVideoObjectUrl(key: string): Promise<string | null> {
  try {
    const db = await openVideoDb();
    const blob = await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result as Blob | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!blob) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function deleteVideoFile(key: string): Promise<void> {
  try {
    const db = await openVideoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup failures
  }
}
