import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { closePool, getPool, ROLE_MAP, sql, withDbRoleContext } from '../src/config/db.js';
import { errorHandler } from '../src/middlewares/error.middleware.js';
import adminRoutes from '../src/routes/admin.routes.js';
import analyticsRoutes from '../src/routes/analytics.routes.js';
import overdueRoutes from '../src/routes/overdue.routes.js';
import { generateCode } from '../src/utils/helpers.js';

const secret = generateCode('WAVE3TEST') + generateCode('WAVE3TEST');
const originalEnforcement = process.env.DB_ENFORCE_SQL_ROLE;
let pool, server, baseUrl, owner, staff, shipper;

before(async () => {
  process.env.JWT_SECRET = secret;
  if (process.env.E2E_DB_NAME) process.env.DB_NAME = process.env.E2E_DB_NAME;
  process.env.DB_ENFORCE_SQL_ROLE = 'true';
  pool = await getPool();
  const { recordset: employees } = await pool.request().query(`
    SELECT MaNhanVien, VaiTro FROM dbo.NHANVIEN
    WHERE TrangThaiLamViec = N'Đang làm việc' ORDER BY MaNhanVien;
  `);
  owner = employees.find((row) => row.VaiTro === 'Chủ tiệm');
  staff = employees.find((row) => row.VaiTro === 'Nhân viên tại quầy');
  shipper = employees.find((row) => row.VaiTro === 'Nhân viên giao hàng');
  assert.ok(owner && staff && shipper, 'Requires seeded employees for the three staff roles');

  const app = express();
  app.use(express.json());
  app.use('/api/admin', adminRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/overdue', overdueRoutes);
  app.use(errorHandler);
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (originalEnforcement === undefined) delete process.env.DB_ENFORCE_SQL_ROLE;
  else process.env.DB_ENFORCE_SQL_ROLE = originalEnforcement;
  if (server) await new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
  if (pool) await closePool();
});

async function api(path, { claims = owner, body, status = 200 } = {}) {
  const headers = claims ? { Authorization: `Bearer ${jwt.sign(claims, secret)}` } : {};
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(baseUrl + path, {
    method: body ? 'POST' : 'GET', headers,
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000),
  });
  const json = await response.json();
  assert.equal(response.status, status, JSON.stringify(json));
  assert.equal(json.success, status < 400);
  if (status >= 400) return json;
  assert.deepEqual(Object.keys(json).sort(), ['data', 'success']);
  return json.data;
}

test('objects-only deployment retains 29 application tables and 255 columns', async () => {
  const { recordset: [counts] } = await pool.request().query(`
    SELECT COUNT(DISTINCT t.object_id) AS tables, COUNT(*) AS columns
    FROM sys.tables t JOIN sys.columns c ON t.object_id = c.object_id
    WHERE t.is_ms_shipped = 0;
  `);
  assert.deepEqual(counts, { tables: 29, columns: 255 });
});

test('alert procedure and Owner API return five result sets with consistent counts', async () => {
  const { recordsets } = await pool.request().execute('dbo.sp_TrungTamCanhBaoChuTiem');
  const keys = ['slaUrgent', 'lowStock', 'b2bAlerts', 'shiftVariance', 'pendingImports'];
  assert.equal(recordsets.length, keys.length);
  const [urgent, stock, , shifts, imports] = recordsets;
  assert.ok(urgent.length <= 15 && urgent.every((row, i) =>
    (row.IsQuaHan || row.IsSapDenHan2Gio) && (i === 0 || urgent[i - 1].ThoiGianHenTra <= row.ThoiGianHenTra)));
  assert.ok(stock.every((row) => row.SoLuongTon <= row.MucTonToiThieu
    || (row.BurnRate30Ngay > 0 && row.SoNgayConLaiDuKien <= 14)));
  assert.ok(shifts.every((row) => row.ChenhLechKet !== 0));
  assert.ok(imports.every((row) => row.TrangThaiDuyet === 'Chờ duyệt' && row.TongTienPhieuNhap >= 0));
  const data = await api('/api/admin/action-alerts');
  for (const key of keys) {
    assert.ok(Array.isArray(data[key]));
    assert.equal(data.counts[key], data[key].length);
  }
  assert.equal(data.counts.total, keys.reduce((sum, key) => sum + data.counts[key], 0));
  await api('/api/admin/action-alerts', { claims: staff, status: 403 });
});

test('operations has all weekday/shift cells and a valid SLA summary', async () => {
  const data = await api('/api/analytics/operations');
  assert.deepEqual(Object.keys(data), ['serviceMix', 'heatmap', 'shiftPerformance', 'sla']);
  assert.equal(new Set(data.heatmap.map((row) => `${row.ThuTrongTuan}:${row.KhungCa}`)).size, 28);
  assert.equal(data.shiftPerformance.length, 3);
  assert.ok(data.serviceMix.every((row) => row.SoDongNangGiaSan + row.SoDongBangGiaSan <= row.SoDongKgDaCan));
  assert.ok(data.sla.SoDonDungHen <= data.sla.TongDonHoanTat);
});

test('customer analytics includes retention, RFM, booking, churn, promos and quality', async () => {
  const data = await api('/api/analytics/customers');
  assert.deepEqual(Object.keys(data),
    ['rfmSummary', 'rfmTop', 'walkInStats', 'cohort', 'churnSignals', 'promos', 'bookingFunnel', 'quality']);
  assert.ok(data.rfmTop.every((row) => row.SoDienThoai && row.TyLeTichLuyPareto >= 0 && row.TyLeTichLuyPareto <= 1));
  assert.ok(data.cohort.every((row) => row.ThangThu >= 0 && row.ThangThu <= 3
    && row.SoKhachQuayLai <= row.SoKhachMoi && (row.ThangThu !== 0 || row.TyLeQuayLaiPct === 100)));
  assert.ok(data.churnSignals.every((row) => row.SoDon >= 2 && row.RecencyNgay > 60));
  assert.ok(data.walkInStats.SoDonVangLai >= 0);
  assert.ok(data.bookingFunnel.every((row) => row.TrangThaiDatLich && row.SoLuong >= 0));
});

test('logistics totals reconcile COD and B2B debt and include all overdue and clearance tiers', async () => {
  const data = await api('/api/analytics/logistics-inventory');
  assert.deepEqual(Object.keys(data),
    ['shippers', 'b2bAging', 'stockForecast', 'materialCostPerKg', 'overdueTiers', 'clearanceSummary']);
  const total = data.shippers.find((row) => row.MaNhanVien === null);
  assert.equal(total.TenShipper, 'Toàn đội Shipper');
  for (const field of ['SoLuotLayDo', 'SoLuotGiaoTra', 'SoLuotThanhCong', 'SoLuotThatBai', 'CODDangGiu', 'SoLuotCODDangGiu']) {
    assert.equal(total[field], data.shippers.filter((row) => row.MaNhanVien).reduce((sum, row) => sum + row[field], 0));
  }
  const { recordset: balances } = await pool.request().query(
    'SELECT MaHopDong, TongCongNoHienTai FROM dbo.vw_HopDongB2B_CongNo');
  const balancesById = new Map(balances.map((row) => [row.MaHopDong, row.TongCongNoHienTai]));
  assert.equal(data.b2bAging.length, balances.length);
  for (const row of data.b2bAging) {
    const buckets = row.NoChuaLenBangKe + row.TrongHan + row.QuaHan1_15 + row.QuaHan16_30 + row.QuaHanTren30;
    assert.equal(buckets, balancesById.get(row.MaHopDong), row.MaHopDong);
  }
  assert.equal(data.overdueTiers.length, 6);
  assert.equal(data.clearanceSummary.length, 3);
});

test('every analytics API requires an authenticated Owner', async () => {
  for (const endpoint of ['operations', 'customers', 'logistics-inventory']) {
    for (const claims of [staff, shipper, null]) {
      await api(`/api/analytics/${endpoint}`, { claims, status: claims ? 403 : 401 });
    }
  }
});

test('SQL grants Owner access and explicitly denies all Wave 3 report objects to other roles', async () => {
  const { recordset: permissions } = await pool.request().query(`
    SELECT p.name AS role, o.name AS objectName, m.permission_name AS permission, m.state_desc AS state
    FROM sys.database_permissions m
    JOIN sys.database_principals p ON p.principal_id = m.grantee_principal_id
    JOIN sys.objects o ON o.object_id = m.major_id
    WHERE (o.type = 'V' AND o.name LIKE 'vw[_]ThongKe[_]%') OR o.name = 'sp_TrungTamCanhBaoChuTiem';
  `);
  for (const role of [staff.VaiTro, shipper.VaiTro, 'Khách hàng']) {
    const denied = permissions.filter((entry) => entry.role === ROLE_MAP[role] && entry.state === 'DENY');
    assert.equal(denied.filter((entry) => entry.permission === 'SELECT').length, 18);
    assert.equal(denied.filter((entry) =>
      entry.permission === 'EXECUTE' && entry.objectName === 'sp_TrungTamCanhBaoChuTiem').length, 1);
    await withDbRoleContext({ role }, async (db) => {
      await assert.rejects(db.request().query('SELECT * FROM dbo.vw_ThongKe_KhachHangRFM'), /permission was denied/i);
      await assert.rejects(db.request().execute('dbo.sp_TrungTamCanhBaoChuTiem'), /permission was denied/i);
    });
  }
});

test('withDbRoleContext pins the SQL session and isolates context after callback and SQL errors', async () => {
  const session = `SELECT @@SPID AS sessionId, USER_NAME() AS userName, @@TRANCOUNT AS transactionCount,
    CONVERT(VARCHAR(20), SESSION_CONTEXT(N'MaNhanVien')) AS actor,
    CONVERT(VARCHAR(15), SESSION_CONTEXT(N'SoDienThoai')) AS phone;`;
  const failure = new Error('callback failure');
  await assert.rejects(withDbRoleContext({
    role: owner.VaiTro, maNhanVien: owner.MaNhanVien, soDienThoai: '0905000010',
  }, async (db) => {
    const { recordset: [first] } = await db.request().query(session);
    const { recordset: [second] } = await db.request().query(session);
    assert.deepEqual(first, second);
    assert.equal(first.userName, 'App_ChuTiem');
    assert.equal(first.actor, owner.MaNhanVien);
    assert.equal(first.phone, '0905000010');
    assert.equal(first.transactionCount, 1);
    throw failure;
  }), (err) => err === failure);
  await assert.rejects(withDbRoleContext({ role: owner.VaiTro }, (db) =>
    db.request().batch("SET XACT_ABORT ON; THROW 50999, N'Wave 3 test rollback', 1;")), /Wave 3 test rollback/);
  const pristine = await withDbRoleContext({ role: 'Khách hàng' }, async (db) => {
    const { recordset: [row] } = await db.request().query(session);
    return row;
  });
  assert.equal(pristine.userName, 'App_KhachHang');
  assert.equal(pristine.actor, null);
  assert.equal(pristine.phone, null);
  const { recordset: [shared] } = await pool.request().query(session);
  assert.doesNotMatch(shared.userName, /^App_/);
  assert.equal(shared.transactionCount, 0);
});

test('PII check detects generic and order-specific details and blocks publication', async () => {
  const { recordset: [order] } = await pool.request().query(`
    SELECT TOP (1) d.MaDonGiat, d.MaTraCuu, k.HoTen, k.DiaChi
    FROM dbo.DONGIATSAY d JOIN dbo.KHACHHANG k ON k.MaKhachHang = d.MaKhachHang
    WHERE d.MaTraCuu IS NOT NULL AND k.DiaChi IS NOT NULL AND LEN(k.DiaChi) <= 100
    ORDER BY d.MaDonGiat;
  `);
  assert.ok(order, 'Requires a seeded order with an address and a tracking code');
  const checkPath = '/api/overdue/2hand/pii-check';
  const draft = {
    tieuDeCongKhai: 'Áo khoác xanh', moTaCongKhai: 'Chất vải dày', tinhTrangDo: 'Còn tốt', giaNiemYet: 0,
  };
  const clean = await api(checkPath, { body: draft });
  assert.deepEqual(clean, {
    safe: true, violations: [], publicPreview: {
      TieuDeCongKhai: draft.tieuDeCongKhai, MoTaCongKhai: draft.moTaCongKhai, TinhTrangDo: draft.tinhTrangDo, GiaNiemYet: 0,
    },
  });
  const generic = await api(checkPath, {
    body: { ...draft, moTaCongKhai: '0905 000 010 | test@example.com | A1B2C3D4E5F67890' },
  });
  assert.deepEqual(new Set(generic.violations.map((entry) => entry.type)), new Set(['phone', 'email', 'tracking_token']));
  assert.equal(generic.publicPreview.MoTaCongKhai, null);
  const unsafe = {
    maDonGiat: order.MaDonGiat, tieuDeCongKhai: order.HoTen.toUpperCase(),
    moTaCongKhai: order.MaTraCuu, tinhTrangDo: order.DiaChi, giaNiemYet: 30000,
  };
  await api(checkPath, { body: unsafe, claims: staff, status: 403 });
  const contextual = await api(checkPath, { body: unsafe });
  assert.equal(contextual.safe, false);
  assert.ok(['owner_name', 'owner_address', 'tracking_token'].every((type) =>
    contextual.violations.some((entry) => entry.type === type && entry.match && entry.message)));
  const beforeClear = await readClearance(order.MaDonGiat);
  const blocked = await api(`/api/overdue/${order.MaDonGiat}/clear`, {
    body: { ...unsafe, hinhThucXuLy: 'Bán thanh lý', moTaDoTon: 'Áo khoác' }, status: 400,
  });
  assert.equal(blocked.code, 'PII_LEAK_BLOCKED');
  assert.deepEqual(blocked.data.violations, contextual.violations);
  assert.deepEqual(await readClearance(order.MaDonGiat), beforeClear);
});

async function readClearance(maDonGiat) {
  const { recordset } = await pool.request().input('order', sql.VarChar(20), maDonGiat)
    .query('SELECT * FROM dbo.THANHLYDOTON WHERE MaDonGiat = @order');
  return recordset;
}
