import { compressImageFile, isSupportedProductImageFile } from './imageCompression';

// Auth token is kept strictly in runtime JavaScript memory (never localStorage/sessionStorage).
// Persistent auth is handled by the HttpOnly SameSite cookie set by the Express backend.
let memoryAuthToken: string | null = null;

export function setMemoryAuthToken(token: string | null): void {
  memoryAuthToken = token && token.trim() ? token.trim() : null;
}

export function getMemoryAuthToken(): string | null {
  return memoryAuthToken;
}

export interface ApiBaseResponse {
  ok?: boolean;
  error?: string;
  [key: string]: unknown;
}

export async function apiFetch<T = ApiBaseResponse>(
  url: string,
  options: Omit<RequestInit, 'body'> & { body?: unknown } = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'NIMO-SPA');
  }
  if (memoryAuthToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }

  let bodyPayload: BodyInit | undefined;
  if (options.body !== undefined) {
    if (typeof options.body === 'string' || options.body instanceof FormData) {
      bodyPayload = options.body;
    } else {
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      bodyPayload = JSON.stringify(options.body);
    }
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers,
      body: bodyPayload,
      credentials: 'include',
    });

    const text = await res.text();
    let parsed: Record<string, unknown> = {};
    if (text) {
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        parsed = { ok: false, error: res.ok ? 'Invalid server JSON' : `HTTP ${res.status}` };
      }
    }

    if (!res.ok && parsed.ok === undefined) {
      parsed.ok = false;
    }
    if (res.ok && parsed.ok === undefined) {
      parsed.ok = true;
    }
    return parsed as T;
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Network error: ${err.message}`
          : 'Unable to reach NIMO server. Please check your connection.',
    } as T;
  }
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Failed to read "${file.name}".`));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

export async function uploadAdminMediaFile(
  file: File,
  options?: { maxWidth?: number; compressRasterImages?: boolean }
): Promise<{ ok: boolean; url?: string; fileName?: string; error?: string }> {
  const lowerName = file.name.toLowerCase();
  const isVideo = /\.(mp4|webm|mov|m4v)$/i.test(lowerName) || file.type.startsWith('video/');
  const isSvgOrGif = /\.(svg|gif)$/i.test(lowerName) || file.type === 'image/svg+xml' || file.type === 'image/gif';

  try {
    let dataBase64 = '';
    let uploadName = file.name;
    let mimeType = file.type;

    if (isVideo) {
      if (file.size > 38 * 1024 * 1024) {
        return {
          ok: false,
          error: 'Reel video must be 38 MB or smaller. Please choose a shorter/compressed MP4 or WebM clip.',
        };
      }
      dataBase64 = await readFileAsDataUrl(file);
    } else if (isSvgOrGif) {
      if (file.size > 4 * 1024 * 1024) {
        return { ok: false, error: 'Logo SVG/GIF must be 4 MB or smaller.' };
      }
      dataBase64 = await readFileAsDataUrl(file);
    } else if (isSupportedProductImageFile(file)) {
      if (options?.compressRasterImages !== false) {
        dataBase64 = await compressImageFile(file, options?.maxWidth || 1080, 0.84);
        if (dataBase64.startsWith('data:image/webp')) {
          uploadName = file.name.replace(/\.[^.]+$/, '') + '.webp';
          mimeType = 'image/webp';
        } else {
          uploadName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
          mimeType = 'image/jpeg';
        }
      } else {
        if (file.size > 12 * 1024 * 1024) {
          return { ok: false, error: 'Image file must be 12 MB or smaller.' };
        }
        dataBase64 = await readFileAsDataUrl(file);
      }
    } else {
      return {
        ok: false,
        error: `Unsupported file format (${file.name}). Please choose PNG, JPG, WEBP, SVG, MP4, WEBM, or MOV.`,
      };
    }

    const res = await apiFetch<{ ok: boolean; url?: string; fileName?: string; error?: string }>(
      '/api/admin/upload',
      {
        method: 'POST',
        body: {
          fileName: uploadName,
          mimeType,
          dataBase64,
        },
      }
    );
    return res;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to upload file.',
    };
  }
}

export async function uploadDeliveryPhotoFile(
  file: File
): Promise<{ ok: boolean; url?: string; error?: string }> {
  try {
    const compressed = await compressImageFile(file, 720, 0.82);
    const isWebp = compressed.startsWith('data:image/webp');
    const res = await apiFetch<{ ok: boolean; url?: string; error?: string }>(
      '/api/delivery/photo-upload',
      {
        method: 'POST',
        body: {
          fileName: file.name.replace(/\.[^.]+$/, '') + (isWebp ? '.webp' : '.jpg'),
          mimeType: isWebp ? 'image/webp' : 'image/jpeg',
          dataBase64: compressed,
        },
      }
    );
    return res;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to upload delivery photo.',
    };
  }
}
