import test from 'node:test';
import assert from 'node:assert/strict';

import {
  api,
  invalidateGetCache,
  peekGetCache,
  peekGetCacheData,
} from '../src/api/client.js';

test('client caches includeEnvelope=true under separate env:: namespace and invalidates cleanly', async () => {
  invalidateGetCache();
  let fetchCount = 0;
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (url) => {
    fetchCount += 1;
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          success: true,
          data: [{ id: 1, url }],
          meta: { total: 42, page: 1 },
        };
      },
    };
  };

  try {
    // Cold cache misses for both plain and envelope
    assert.deepEqual(peekGetCache('/deliveries', { includeEnvelope: true }), {
      hit: false,
      data: undefined,
    });
    assert.deepEqual(peekGetCache('/deliveries', { includeEnvelope: false }), {
      hit: false,
      data: undefined,
    });

    // Fetch with includeEnvelope: true
    const envRes1 = await api.get('/deliveries', { includeEnvelope: true });
    assert.equal(fetchCount, 1);
    assert.equal(envRes1.success, true);
    assert.equal(envRes1.meta.total, 42);
    assert.equal(Array.isArray(envRes1.data), true);

    // Warm peek for includeEnvelope: true hits; plain peek misses (separate namespace!)
    assert.deepEqual(peekGetCache('/deliveries', { includeEnvelope: true }), {
      hit: true,
      data: envRes1,
    });
    assert.deepEqual(peekGetCacheData('/deliveries', { includeEnvelope: true }), envRes1);
    assert.deepEqual(peekGetCache('/deliveries'), { hit: false, data: undefined });

    // Second GET with includeEnvelope: true serves from warm cache (no new fetch)
    const envRes2 = await api.get('/deliveries', { includeEnvelope: true });
    assert.equal(fetchCount, 1);
    assert.deepEqual(envRes2, envRes1);

    // Plain GET fetches independently and caches under non-env key
    const plainRes = await api.get('/deliveries');
    assert.equal(fetchCount, 2);
    assert.equal(Array.isArray(plainRes), true);
    assert.deepEqual(peekGetCache('/deliveries'), { hit: true, data: plainRes });
    assert.deepEqual(peekGetCache('/deliveries', { includeEnvelope: true }), {
      hit: true,
      data: envRes1,
    });

    // Prefix invalidation clears BOTH plain and env:: keys
    invalidateGetCache('/deliveries');
    assert.deepEqual(peekGetCache('/deliveries'), { hit: false, data: undefined });
    assert.deepEqual(peekGetCache('/deliveries', { includeEnvelope: true }), {
      hit: false,
      data: undefined,
    });
  } finally {
    globalThis.fetch = originalFetch;
    invalidateGetCache();
  }
});

test('/api/portal/track/ uses 5_000ms short default TTL', async () => {
  invalidateGetCache();
  const originalFetch = globalThis.fetch;
  const originalDateNow = Date.now;
  let now = 1_700_000_000_000;
  Date.now = () => now;

  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return {
      ok: true,
      status: 200,
      async json() {
        return { success: true, data: { MaTraCuu: 'TRK001', calls } };
      },
    };
  };

  try {
    const first = await api.get('/portal/track/TRK001');
    assert.equal(first.calls, 1);

    // At +4_999ms, cache is still warm
    now += 4_999;
    assert.equal(peekGetCache('/portal/track/TRK001').hit, true);
    const second = await api.get('/portal/track/TRK001');
    assert.equal(second.calls, 1);

    // At +5_000ms total, cache expires and re-fetches
    now += 1;
    assert.equal(peekGetCache('/portal/track/TRK001').hit, false);
    const third = await api.get('/portal/track/TRK001');
    assert.equal(third.calls, 2);
  } finally {
    Date.now = originalDateNow;
    globalThis.fetch = originalFetch;
    invalidateGetCache();
  }
});
