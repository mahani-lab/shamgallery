const ALLOWED_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  '.avif',
  '.mp4',
  '.webm',
  '.mov',
]);

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
};

export const MAX_ADMIN_UPLOAD_BYTES = 20 * 1024 * 1024;

export function isLocalUploadUrl(value: string): boolean {
  if (typeof value !== 'string') return false;
  return /^\/uploads\/[a-zA-Z0-9._-]+$/.test(value) &&
    value !== '/uploads/.' &&
    value !== '/uploads/..';
}

export function sanitizeUploadedExtension(
  originalName: string,
  contentType: string,
): string {
  const mime = contentType.split(';')[0].trim().toLowerCase();
  const mimeExtension = MIME_EXTENSIONS[mime];
  const match = originalName.toLowerCase().match(/\.[a-z0-9]+$/);
  const fileExtension = match?.[0] || '';

  if (fileExtension && ALLOWED_EXTENSIONS.has(fileExtension)) {
    if (mimeExtension && fileExtension === '.jpeg' && mimeExtension === '.jpg') {
      return '.jpg';
    }
    if (mimeExtension && fileExtension !== mimeExtension) {
      return mimeExtension;
    }
    return fileExtension;
  }

  return mimeExtension || '.bin';
}
