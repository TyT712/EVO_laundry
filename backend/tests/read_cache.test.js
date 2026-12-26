import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import {
  getOrLoadReadCache,
  invalidateReadCache,
  makeReadCacheKey,
} from '../src/services/readCache.service.js';

beforeEach(invalidateReadCache);

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

test('serves a hit until its TTL expires', async (t) => {
  let now = 1_000;
  t.mock.method(Date, 'now', () => now);
  let loads = 0;
  const read = () => getOrLoadReadCache('orders', {}, 60, () => ++loads);

  assert.equal(await read(), 1);
  now += 59;
  assert.equal(await read(), 1);
  now += 1;
  assert.equal(await read(), 2);
});

test('coalesces simultaneous reads for one key', async () => {
  const pending = deferred();
  let loads = 0;
  const read = () => getOrLoadReadCache('orders', {}, 60_000, () => {
    loads += 1;
    return pending.promise;
  });

  const reads = [read(), read(), read()];
  pending.resolve('shared');
  assert.deepEqual(await Promise.all(reads), ['shared', 'shared', 'shared']);
  assert.equal(loads, 1);
});

test('invalidation clears cached reads and prevents stale in-flight writes', async () => {
  const pending = deferred();
  await getOrLoadReadCache('cached', {}, 60_000, () => 'before');
  const oldRead = getOrLoadReadCache('orders', {}, 60_000, () => pending.promise);
  invalidateReadCache();

  assert.equal(await getOrLoadReadCache('cached', {}, 60_000, () => 'after'), 'after');
  assert.equal(await getOrLoadReadCache('orders', {}, 60_000, () => 'fresh'), 'fresh');
  pending.resolve('stale');
  assert.equal(await oldRead, 'stale');
  assert.equal(await getOrLoadReadCache('orders', {}, 60_000, () => 'unused'), 'fresh');
});

test('refresh query and Cache-Control bypass a cached result', async () => {
  let loads = 0;
  const read = (req) => getOrLoadReadCache('orders', req, 60_000, () => ++loads);

  assert.equal(await read(), 1);
  assert.equal(await read({ query: { refresh: '1' } }), 2);
  assert.equal(await read({ headers: { 'cache-control': 'max-age=0, No-Cache' } }), 3);
  assert.equal(await read(), 3);
});

test('a refresh supersedes an older in-flight load', async () => {
  const pending = deferred();
  const oldRead = getOrLoadReadCache('orders', {}, 60_000, () => pending.promise);
  const refresh = { query: { refresh: '1' } };

  assert.equal(await getOrLoadReadCache('orders', refresh, 60_000, () => 'refreshed'), 'refreshed');
  pending.resolve('older');
  assert.equal(await oldRead, 'older');
  assert.equal(await getOrLoadReadCache('orders', {}, 60_000, () => 'unused'), 'refreshed');
});

test('scoped keys isolate employees, roles, and filters', async () => {
  const role = 'Nhân viên giao hàng';
  const read = (MaNhanVien, VaiTro, query, loader) => {
    const req = { user: { MaNhanVien, VaiTro }, query };
    const key = makeReadCacheKey('listDeliveries', req, { scoped: true });
    return getOrLoadReadCache(key, req, 60_000, loader);
  };
  const query = { status: 'open', page: '1' };

  assert.equal(await read('NV01', role, query, () => 'employee 1'), 'employee 1');
  assert.equal(await read('NV02', role, query, () => 'employee 2'), 'employee 2');
  assert.equal(await read('NV01', 'Chủ tiệm', query, () => 'owner'), 'owner');
  assert.equal(await read('NV01', role, { ...query, page: '2' }, () => 'next page'), 'next page');
  assert.equal(await read('NV01', role, { page: '1', status: 'open' }, () => 'unused'), 'employee 1');
});

test('evicts the oldest entry when the cache reaches its limit', async () => {
  for (let index = 0; index <= 300; index += 1) {
    await getOrLoadReadCache(index, {}, 60_000, () => index);
  }

  assert.equal(await getOrLoadReadCache(1, {}, 60_000, () => 'unused'), 1);
  assert.equal(await getOrLoadReadCache(0, {}, 60_000, () => 'reloaded'), 'reloaded');
});
