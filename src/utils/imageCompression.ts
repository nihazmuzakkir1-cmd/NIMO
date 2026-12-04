import { saveProductImage } from './imageStorage';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const ALLOWED_IMAGE_EXT_REGEX = /\.(jpe?g|png|webp)$/i;
const MAX_INPUT_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB per source photo

export function isSupportedProductImageFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (ALLOWED_IMAGE_MIME_TYPES.has(mime)) return true;
  if ((!mime || mime === 'application/octet-stream') && ALLOWED_IMAGE_EXT_REGEX.test(file.name)) {
    return true;
  }
  return ALLOWED_IMAGE_EXT_REGEX.test(file.name);
}

export async function compressImageFile(
  file: File,
  maxWidth = 900,
  quality = 0.82
): Promise<string> {
  if (!isSupportedProductImageFile(file)) {
    throw new Error(
      `Unsupported image format (${file.name}). Please select JPG, JPEG, PNG, or WEBP photos.`
    );
  }
  if (file.size > MAX_INPUT_IMAGE_BYTES) {
    throw new Error(
      `Photo "${file.name}" is larger than 15 MB. Please choose a smaller image.`
    );
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(new Error(`Could not read "${file.name}" from your device gallery.`));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () =>
        reject(new Error(`"${file.name}" could not be decoded as a valid photo.`));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Image optimization is unavailable on this device.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Prefer compact WebP for mobile performance with JPEG fallback
        let dataUrl = canvas.toDataURL('image/webp', quality);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function optimizeAndStoreProductImage(file: File): Promise<string> {
  const compressedDataUrl = await compressImageFile(file, 960, 0.82);
  return saveProductImage(compressedDataUrl);
}
