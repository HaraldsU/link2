// Preference storage adapter. Async API so the extension can swap in
// chrome.storage without changing callers. Never throws.

const PREFIX = 'ell:';

function defaultBackend() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // access itself can throw when storage is blocked
  }
}

/** @param {Pick<Storage, 'getItem'|'setItem'|'removeItem'>|null} [backend] */
export function createStorage(backend = defaultBackend()) {
  return {
    async get(key, fallback = undefined) {
      try {
        const raw = backend?.getItem(PREFIX + key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    async set(key, value) {
      try {
        backend?.setItem(PREFIX + key, JSON.stringify(value));
      } catch {
        /* storage full or blocked: preferences just won't persist */
      }
    },
    async remove(key) {
      try {
        backend?.removeItem(PREFIX + key);
      } catch {
        /* ignore */
      }
    },
  };
}
