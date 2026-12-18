import type { MediaAsset } from '../types/store';

export const MAX_ADMIN_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
  'image/svg+xml': '.svg',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
};

const ALLOWED_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.avif',
  '.svg',
  '.mp4',
  '.webm',
  '.mov',
]);

export function sanitizeUploadedExtension(fileName: string, mimeType: string): string {
  const cleanMime = mimeType.toLowerCase().split(';')[0].trim();
  if (MIME_TO_EXT[cleanMime]) {
    return MIME_TO_EXT[cleanMime];
  }
  const dotIdx = fileName.lastIndexOf('.');
  if (dotIdx !== -1) {
    const ext = fileName.slice(dotIdx).toLowerCase().replace(/[^a-z0-9.]/g, '');
    if (ALLOWED_EXTENSIONS.has(ext)) {
      return ext;
    }
  }
  return cleanMime.startsWith('video/') ? '.mp4' : '.png';
}

export function isLocalUploadUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return /^\/uploads\/[a-zA-Z0-9._-]+$/.test(trimmed);
}

export function validateUploadFile(
  file: { name: string; size: number; type: string },
  maxSizeBytes = MAX_ADMIN_UPLOAD_BYTES
): { ok: true } | { ok: false; error: string } {
  if (!file || typeof file.size !== 'number' || file.size <= 0) {
    return { ok: false, error: 'فایل انتخاب‌شده معتبر یا دارای محتوا نیست.' };
  }
  if (file.size > maxSizeBytes) {
    const maxMb = Math.round(maxSizeBytes / (1024 * 1024));
    return { ok: false, error: `حجم فایل نباید بیشتر از ${maxMb} مگابایت باشد.` };
  }
  const cleanMime = (file.type || '').toLowerCase();
  const extIdx = file.name.lastIndexOf('.');
  const ext = extIdx >= 0 ? file.name.slice(extIdx).toLowerCase() : '';
  const mimeAllowed = cleanMime.startsWith('image/') || cleanMime.startsWith('video/');
  const extAllowed = ALLOWED_EXTENSIONS.has(ext);
  if (!mimeAllowed && !extAllowed) {
    return { ok: false, error: 'فرمت فایل پشتیبانی نمی‌شود. لطفاً تصویر یا ویدیوی معتبر انتخاب کنید.' };
  }
  return { ok: true };
}

export interface ImagePixelDimensions {
  width: number;
  height: number;
}

export function readImagePixelDimensions(file: File): Promise<ImagePixelDimensions | null> {
  if (typeof window === 'undefined' || !file || !file.type.startsWith('image/')) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      const dims =
        img.naturalWidth > 0 && img.naturalHeight > 0
          ? { width: img.naturalWidth, height: img.naturalHeight }
          : null;
      URL.revokeObjectURL(objectUrl);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = objectUrl;
  });
}

export interface UploadMediaResult {
  ok: boolean;
  url?: string;
  thumbnailUrl?: string;
  asset?: MediaAsset;
  dimensions?: ImagePixelDimensions | null;
  sizeBytes?: number;
  error?: string;
}

export async function uploadAdminMediaFile(
  file: File,
  authToken?: string | null,
  options?: {
    addToLibrary?: boolean;
    maxSizeBytes?: number;
    resizeWidth?: number;
    resizeHeight?: number;
    resizeFit?: 'inside' | 'cover' | 'fill';
    skipOptimize?: boolean;
  }
): Promise<UploadMediaResult> {
  const check = validateUploadFile(file, options?.maxSizeBytes);
  if (!check.ok) {
    return { ok: false, error: check.error };
  }

  try {
    const dimensionsPromise = readImagePixelDimensions(file);
    const headers: Record<string, string> = {
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name || 'upload.png'),
    };
    if (options?.addToLibrary) {
      headers['X-Add-To-Library'] = '1';
    }
    if (options?.resizeWidth && options.resizeWidth > 0) {
      headers['X-Resize-Width'] = String(Math.round(options.resizeWidth));
    }
    if (options?.resizeHeight && options.resizeHeight > 0) {
      headers['X-Resize-Height'] = String(Math.round(options.resizeHeight));
    }
    if (options?.resizeFit) {
      headers['X-Resize-Fit'] = options.resizeFit;
    }
    if (options?.skipOptimize) {
      headers['X-Skip-Optimize'] = '1';
    }
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }

    const res = await fetch('/api/admin/upload', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: file,
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      url?: string;
      thumbnailUrl?: string;
      width?: number;
      height?: number;
      sizeBytes?: number;
      asset?: MediaAsset;
      error?: string;
    };
    const clientDims = await dimensionsPromise;
    if (!res.ok || !data.url) {
      return { ok: false, error: data.error || 'آپلود فایل روی سرور ناموفق بود.' };
    }
    const serverDims =
      data.width && data.height ? { width: data.width, height: data.height } : clientDims;
    return {
      ok: true,
      url: data.url,
      thumbnailUrl: data.thumbnailUrl,
      asset: data.asset,
      dimensions: serverDims,
      sizeBytes: data.sizeBytes,
    };
  } catch {
    return { ok: false, error: 'ارتباط با سرور برای آپلود فایل برقرار نشد.' };
  }
}

export async function resizeAdminMediaFile(
  params: {
    url: string;
    width?: number;
    height?: number;
    fit?: 'cover' | 'contain' | 'fill' | 'inside';
  },
  authToken?: string | null
): Promise<UploadMediaResult> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    const res = await fetch('/api/admin/media/resize', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      url?: string;
      thumbnailUrl?: string;
      width?: number;
      height?: number;
      error?: string;
    };
    if (!res.ok || !data.url) {
      return { ok: false, error: data.error || 'تغییر اندازه تصویر ناموفق بود.' };
    }
    return {
      ok: true,
      url: data.url,
      thumbnailUrl: data.thumbnailUrl,
      dimensions: data.width && data.height ? { width: data.width, height: data.height } : null,
    };
  } catch {
    return { ok: false, error: 'خطا در ارتباط با سرور برای تغییر اندازه تصویر.' };
  }
}

export async function deleteAdminMediaFile(
  url: string,
  authToken?: string | null,
  removeFromLibrary = false
): Promise<{ ok: boolean; error?: string }> {
  if (!isLocalUploadUrl(url)) {
    return { ok: true };
  }
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    const res = await fetch(`/api/admin/upload?url=${encodeURIComponent(url)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers,
      body: JSON.stringify({ url, removeFromLibrary }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: data.error || 'حذف فایل از سرور ناموفق بود.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'خطا در ارتباط با سرور هنگام حذف فایل.' };
  }
}
