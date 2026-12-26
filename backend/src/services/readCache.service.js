const MAX_ENTRIES = 300;
const cache = new Map();
const inflight = new Map();
let cacheEpoch = 0;

export function makeReadCacheKey(endpoint, { query = {}, user } = {}, { scoped = false } = {}) {
  const filters = Object.keys(query)
    .filter((name) => name !== 'refresh')
    .sort()
    .map((name) => [name, query[name]]);
  const scope = scoped ? [user?.VaiTro, user?.MaNhanVien] : null;
  return JSON.stringify([endpoint, scope, filters]);
}

export async function getOrLoadReadCache(key, req, ttlMs, loader) {
  const bypass = req?.query?.refresh === '1' ||
    /(?:^|,)\s*no-cache\s*(?:[=,]|$)/i.test(String(req?.headers?.['cache-control'] ?? ''));

  if (!bypass) {
    const cached = cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.data;
    if (cached) cache.delete(key);
  }

  const pending = inflight.get(key);
  if (pending && (!bypass || pending.bypass)) return pending.promise;

  const startEpoch = cacheEpoch;
  const promise = Promise.resolve().then(loader).then((data) => {
    if (startEpoch === cacheEpoch && inflight.get(key)?.promise === promise) {
      // Reinsert refreshed entries so eviction follows insertion time.
      cache.delete(key);
      cache.set(key, { data, expiresAt: Date.now() + ttlMs });
      if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
    }
    return data;
  }).finally(() => {
    if (inflight.get(key)?.promise === promise) inflight.delete(key);
  });

  inflight.set(key, { promise, bypass });
  return promise;
}

export function invalidateReadCache() {
  cacheEpoch += 1;
  cache.clear();
  inflight.clear();
}
