import test from 'node:test';
import assert from 'node:assert/strict';

import {
  api,
  invalidateGetCache,
  peekGetCache,
  peekGetCacheData,
} from '../src/api/client.js';
import {
  groupRevenue,
  normalizePnlMonths,
  PENDING_IMPORTS_PARAMS,
  PENDING_INCIDENTS_PARAMS,
  readDashboardCacheSnapshot,
} from '../src/pages/owner/ownerDashboardHelpers.js';

function createJsonFetchMock(routes) {
  return async (url) => {
    const pathnameAndSearch = new URL(url, 'http://localhost').pathname + new URL(url, 'http://localhost').search;
    const handler = routes[pathnameAndSearch] ?? routes[new URL(url, 'http://localhost').pathname];
    if (!handler) {
      throw new Error(`Unexpected fetch URL in test: ${url}`);
    }
    const data = typeof handler === 'function' ? handler(url) : handler;
    return {
      ok: true,
      status: 200,
      async json() {
        return { success: true, data };
      },
    };
  };
}

test('peekGetCache returns { hit: false, data: undefined } on cold cache and { hit: true, data } on warm cache', async () => {
  invalidateGetCache();
  assert.deepEqual(peekGetCache('/admin/reports/daily'), { hit: false, data: undefined });
  assert.equal(peekGetCacheData('/admin/reports/daily'), undefined);

  const sampleDaily = [
    { NgayBaoCao: '2026-04-01', DoanhThuB2C: 150000, DoanhThuLuuKho: 0, DoanhThuThanhLy: 0 },
  ];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = createJsonFetchMock({
    '/api/admin/reports/daily': sampleDaily,
  });

  try {
    const fetched = await api.get('/admin/reports/daily');
    assert.deepEqual(fetched, sampleDaily);
    assert.deepEqual(peekGetCache('/admin/reports/daily'), { hit: true, data: sampleDaily });
    assert.deepEqual(peekGetCacheData('/admin/reports/daily'), sampleDaily);
    assert.deepEqual(peekGetCache('/admin/reports/daily', { skipCache: true }), { hit: false, data: undefined });
    assert.deepEqual(peekGetCache('/admin/reports/daily', { forceRefresh: true }), { hit: false, data: undefined });
  } finally {
    globalThis.fetch = originalFetch;
    invalidateGetCache();
  }
});

test('groupRevenue never throws on cache miss objects, null/undefined, primitives, or malformed rows', () => {
  const coldCacheResult = { hit: false, data: undefined };
  assert.deepEqual(groupRevenue(coldCacheResult, 'day'), []);
  assert.deepEqual(groupRevenue(null, 'day'), []);
  assert.deepEqual(groupRevenue(undefined, 'week'), []);
  assert.deepEqual(groupRevenue('not-an-array', 'month'), []);
  assert.deepEqual(groupRevenue(123, 'day'), []);
  assert.deepEqual(groupRevenue([null, undefined, {}, { NgayBaoCao: 'invalid' }], 'day'), []);

  const valid = groupRevenue([
    { NgayBaoCao: '2026-04-01', DoanhThuB2C: 120000, DoanhThuLuuKho: 5000, DoanhThuThanhLy: 0 },
    { NgayBaoCao: '2026-04-02', DoanhThuB2C: 230000, DoanhThuLuuKho: 0, DoanhThuThanhLy: 40000 },
  ], 'day');
  assert.equal(valid.length, 2);
  assert.equal(valid[0].DoanhThuB2C, 120000);
  assert.equal(valid[1].DoanhThuThanhLy, 40000);
});

test('readDashboardCacheSnapshot returns safe defaults on cold cache and never feeds non-arrays into groupRevenue', () => {
  invalidateGetCache();
  const snapshot = readDashboardCacheSnapshot(peekGetCache);

  assert.equal(snapshot.hasWarmSnapshot, false);
  assert.equal(snapshot.kpi, null);
  assert.deepEqual(snapshot.daily, []);
  assert.equal(snapshot.months, null);
  assert.equal(snapshot.pendingImports, null);
  assert.equal(snapshot.pendingIncidents, null);
  assert.deepEqual(groupRevenue(snapshot.daily, 'day'), []);
});

test('readDashboardCacheSnapshot safely unwraps warm cache entries and guards malformed cached values', async () => {
  invalidateGetCache();

  const kpiPayload = { DoanhThuHomNay: 500000, SoDonDangXuLy: 4, SoVatTuCanhBao: 1, SoDonQuaHan: 0 };
  const dailyPayload = [
    { NgayBaoCao: '2026-04-10', DoanhThuB2C: 500000, DoanhThuLuuKho: 10000, DoanhThuThanhLy: 0 },
  ];
  const pnlPayload = [
    { ThangNam: '2026-04', DoanhThuB2B: 1000000, LaiRong: 350000, TongChiPhi: 650000 },
    { ThangNam: '2026-03', DoanhThuB2B: 800000, LaiRong: 200000, TongChiPhi: 600000 },
  ];
  const importsPayload = { items: [{ MaPhieuNhap: 'PN001', TenNhaCungCap: 'NCC Hue' }] };
  const incidentsPayload = [{ MaSuCo: 'SC001', MaDonGiat: 'DG001', HangMucHuHong: 'Ao so mi' }];

  const originalFetch = globalThis.fetch;
  globalThis.fetch = createJsonFetchMock({
    '/api/admin/dashboard': kpiPayload,
    '/api/admin/reports/daily': dailyPayload,
    '/api/finance/pnl': pnlPayload,
    '/api/inventory/imports': importsPayload,
    '/api/incidents': incidentsPayload,
  });

  try {
    await Promise.all([
      api.get('/admin/dashboard'),
      api.get('/admin/reports/daily'),
      api.get('/finance/pnl'),
      api.get('/inventory/imports', { params: PENDING_IMPORTS_PARAMS }),
      api.get('/incidents', { params: PENDING_INCIDENTS_PARAMS }),
    ]);

    const warm = readDashboardCacheSnapshot(peekGetCache);
    assert.equal(warm.hasWarmSnapshot, true);
    assert.deepEqual(warm.kpi, kpiPayload);
    assert.deepEqual(warm.daily, dailyPayload);
    assert.equal(warm.months?.length, 2);
    assert.equal(warm.months[0].ThangNam, '2026-03');
    assert.equal(warm.months[1].LoiNhuanRong, 350000);
    assert.deepEqual(warm.pendingImports, importsPayload.items);
    assert.deepEqual(warm.pendingIncidents, incidentsPayload);
    assert.equal(groupRevenue(warm.daily, 'day').length, 1);
  } finally {
    globalThis.fetch = originalFetch;
    invalidateGetCache();
  }

  // Malformed / non-array warm cache values must never crash or pass through invalid shapes
  const malformedSnapshot = readDashboardCacheSnapshot((url) => {
    if (url === '/admin/dashboard') return { hit: true, data: ['unexpected-array'] };
    if (url === '/admin/reports/daily') return { hit: true, data: { unexpected: true } };
    if (url === '/finance/pnl') return { hit: true, data: 'corrupt-pnl' };
    if (url === '/inventory/imports') return { hit: true, data: { items: 'not-an-array' } };
    if (url === '/incidents') return { hit: true, data: { notAnArray: true } };
    return { hit: false, data: undefined };
  });

  assert.equal(malformedSnapshot.hasWarmSnapshot, false);
  assert.equal(malformedSnapshot.kpi, null);
  assert.deepEqual(malformedSnapshot.daily, []);
  assert.equal(malformedSnapshot.months, null);
  assert.equal(malformedSnapshot.pendingImports, null);
  assert.equal(malformedSnapshot.pendingIncidents, null);
  assert.deepEqual(groupRevenue(malformedSnapshot.daily, 'day'), []);
  assert.equal(normalizePnlMonths({ hit: false, data: undefined }), null);
});
