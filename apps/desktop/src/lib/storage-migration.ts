const LEGACY_PREFIX = "writer-copilot";
const CURRENT_PREFIX = "coauthor";

function migrateStorage(storage: Storage): void {
  const legacyKeys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith(LEGACY_PREFIX)) legacyKeys.push(key);
  }
  for (const key of legacyKeys) {
    const nextKey = `${CURRENT_PREFIX}${key.slice(LEGACY_PREFIX.length)}`;
    const value = storage.getItem(key);
    if (value !== null && storage.getItem(nextKey) === null) {
      storage.setItem(nextKey, value);
    }
    storage.removeItem(key);
  }
}

/** Move browser-preview and UI storage keys from the legacy product prefix to Coauthor. */
export function migrateLegacyStorage(): void {
  if (typeof window === "undefined") return;
  for (const getStorage of [() => window.localStorage, () => window.sessionStorage]) {
    try {
      migrateStorage(getStorage());
    } catch {
      // Storage may be unavailable in private preview contexts.
    }
  }
}
