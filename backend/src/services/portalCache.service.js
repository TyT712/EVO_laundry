const MAX_ENTRIES = 200;
const entries = new Map();
const inflight = new Map();

export async function getOrLoadPortalCache(key, ttlMs, loader, { forceRefresh = false } = {}) {
  const entry = entries.get(key);
  if (!forceRefresh && entry && Date.now() < entry.expiresAt) return entry.value;

  const existingLoad = inflight.get(key);
  if (existingLoad) return existingLoad;

  const pending = Promise.resolve().then(loader).then((value) => {
    // A write can invalidate this load before it completes.
    if (inflight.get(key) === pending) {
      entries.delete(key);
      entries.set(key, { value, expiresAt: Date.now() + ttlMs });
      if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value);
    }
    return value;
  }).finally(() => {
    if (inflight.get(key) === pending) inflight.delete(key);
  });
  inflight.set(key, pending);
  return pending;
}

export function invalidatePortalCache(prefix = null) {
  for (const map of [entries, inflight]) {
    if (prefix === null) {
      map.clear();
    } else {
      for (const key of map.keys()) {
        if (key.startsWith(prefix)) map.delete(key);
      }
    }
  }
}
