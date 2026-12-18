import { ComponentType, LazyExoticComponent, lazy } from 'react';

const RELOAD_STORAGE_KEY = 'sham_module_reload_at';
const RELOAD_COOLDOWN_MS = 15_000;

export function isModuleVersionMismatchError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : String(error || '');
  const normalized = message.toLowerCase();
  return (
    normalized.includes('does not provide an export named') ||
    normalized.includes("doesn't provide an export named") ||
    normalized.includes('failed to fetch dynamically imported module') ||
    normalized.includes('error loading dynamically imported module') ||
    normalized.includes('importing a module script failed') ||
    normalized.includes('chunkloaderror') ||
    normalized.includes('loading chunk')
  );
}

export function triggerGuardedPageReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const now = Date.now();
    const lastReloadRaw = window.sessionStorage.getItem(RELOAD_STORAGE_KEY);
    const lastReload = lastReloadRaw ? Number(lastReloadRaw) : 0;
    if (Number.isFinite(lastReload) && lastReload > 0 && now - lastReload < RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return lazy(() =>
    importer().catch((error: unknown) => {
      if (isModuleVersionMismatchError(error) && triggerGuardedPageReload()) {
        return new Promise<{ default: T }>(() => {
          // Keep Suspense fallback mounted while browser reloads fresh ES modules.
        });
      }
      throw error;
    })
  );
}
