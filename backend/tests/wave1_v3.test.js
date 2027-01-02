import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { closePool, getPool, sql } from '../src/config/db.js';
import { errorHandler } from '../src/middlewares/error.middleware.js';
import orderRoutes from '../src/routes/order.routes.js';
import portalRoutes from '../src/routes/portal.routes.js';
import { generateCode, storeDateJsonReplacer } from '../src/utils/helpers.js';

const missingOrder = generateCode('TEST');
const secret = generateCode('WAVE1TEST') + generateCode('WAVE1TEST');
let pool;
let server;
let baseUrl;
let staffToken;
let shipperToken;

before(async () => {
  process.env.JWT_SECRET = secret;
  if (process.env.E2E_DB_NAME) process.env.DB_NAME = process.env.E2E_DB_NAME;
  pool = await getPool();
  const { recordset: employees } = await pool.request().query(`
    SELECT MaNhanVien, VaiTro FROM dbo.NHANVIEN
    WHERE TrangThaiLamViec = N'Đang làm việc'
    ORDER BY MaNhanVien;`);
  staffToken = jwt.sign(employees.find((row) => row.VaiTro === 'Nhân viên tại quầy'), secret);
  shipperToken = jwt.sign(employees.find((row) => row.VaiTro === 'Nhân viên giao hàng'), secret);

  const app = express();
  app.set('json replacer', storeDateJsonReplacer);
  app.use(express.json());
  app.use('/api/orders', orderRoutes);
  app.use('/api/portal', portalRoutes);
  app.use(errorHandler);
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
  if (pool) await closePool();
});

async function api(path, { token = staffToken, body, status = 200 } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(baseUrl + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const json = await response.json();
  assert.equal(response.status, status, JSON.stringify(json));
  assert.equal(json.success, status === 200);
  return json.data;
}

test('fn_ChuanHoaKhongDau folds Vietnamese vowels and đ/Đ for precomposed and decomposed text', async () => {
  const sample = 'Nguyễn Văn Đức - Đường Lê Lợi - Chăn lông vũ';
  const expected = 'nguyen van duc - duong le loi - chan long vu';
  const { recordset: [row] } = await pool.request()
    .input('Sample', sql.NVarChar(400), sample)
    .input('Decomposed', sql.NVarChar(400), sample.normalize('NFD'))
    .query(`SELECT dbo.fn_ChuanHoaKhongDau(@Sample) AS Folded,
                   dbo.fn_ChuanHoaKhongDau(@Decomposed) AS FoldedNfd,
                   dbo.fn_ChuanHoaKhongDau(N'đĐ') AS CrossedD,
                   dbo.fn_ChuanHoaKhongDau(NULL) AS EmptyText,
                   OBJECTPROPERTY(OBJECT_ID(N'dbo.fn_ChuanHoaKhongDau'), 'IsDeterministic') AS IsDeterministic;`);
  assert.deepEqual(row, {
    Folded: expected, FoldedNfd: expected, CrossedD: 'dd', EmptyText: '', IsDeterministic: 1,
  });
});

test('vw_DonGiat_SLAUuTien excludes closed orders and counts pending Kg lines', async () => {
  const { recordset: rows } = await pool.request().query(`
    SELECT s.*, (
      SELECT COUNT(*) FROM dbo.CHITIETDONGIAT c
      JOIN dbo.vw_DichVu dv ON dv.MaDichVu = c.MaDichVu
      WHERE c.MaDonGiat = s.MaDonGiat AND c.SoLuong <= 0 AND dv.DonViTinh = N'Kg'
    ) AS ExpectedCount
    FROM dbo.vw_DonGiat_SLAUuTien s;`);
  assert.ok(rows.length > 0, 'Requires seeded active orders');
  for (const row of rows) {
    assert.ok(!['Đã trả hàng', 'Đã hủy'].includes(row.TrangThaiDon));
    assert.equal(row.SoDongChoCan, row.ExpectedCount);
    assert.equal(row.IsDaGiatChuaCanKg, row.ConChoCanKg
      && ['Đang giặt', 'Đang sấy/là', 'Chờ trả hàng'].includes(row.TrangThaiDon));
    assert.equal(row.IsSapDenHan2Gio, !row.IsQuaHan && row.SoPhutConLai <= 120);
    assert.equal(row.NhomUuTienSLA, row.IsQuaHan ? 'QUA_HAN' : row.IsSapDenHan2Gio
      ? 'SAP_DEN_HAN' : row.IsDaGiatChuaCanKg ? 'CHUA_CAN_KG' : 'BINH_THUONG');
  }
});

test('SQL grants both POS objects to counter staff and denies both to shipper and customer roles', async () => {
  const { recordset: permissions } = await pool.request().query(`
    SELECT r.name AS RoleName, OBJECT_NAME(p.major_id) AS ObjectName, p.state_desc AS PermissionState
    FROM sys.database_permissions p
    JOIN sys.database_principals r ON r.principal_id = p.grantee_principal_id
    WHERE p.class = 1 AND (
      (p.major_id = OBJECT_ID(N'dbo.vw_DonGiat_SLAUuTien') AND p.permission_name = N'SELECT')
      OR (p.major_id = OBJECT_ID(N'dbo.sp_TimKiemToanCucPOS') AND p.permission_name = N'EXECUTE')
    );`);
  for (const [RoleName, PermissionState] of [
    ['Role_NhanVienQuay', 'GRANT'],
    ['Role_NhanVienGiaoHang', 'DENY'],
    ['Role_KhachHang', 'DENY'],
  ]) {
    for (const ObjectName of ['vw_DonGiat_SLAUuTien', 'sp_TimKiemToanCucPOS']) {
      assert.ok(permissions.some((row) => row.RoleName === RoleName
        && row.ObjectName === ObjectName && row.PermissionState === PermissionState));
    }
  }
});

test('SLA board preserves due-date order, counts each group, and counts unique orders', async () => {
  await api('/api/orders/sla-board', { token: shipperToken, status: 403 });
  const { overdue, dueSoon2h, unweighedDone, counts } = await api('/api/orders/sla-board');
  for (const [rows, flag] of [
    [overdue, 'IsQuaHan'],
    [dueSoon2h, 'IsSapDenHan2Gio'],
    [unweighedDone, 'IsDaGiatChuaCanKg'],
  ]) {
    assert.ok(rows.every((row) => row[flag]));
    assert.ok(rows.every((row, i) => i === 0
      || Date.parse(rows[i - 1].ThoiGianHenTra) <= Date.parse(row.ThoiGianHenTra)));
  }
  assert.deepEqual(counts, {
    overdue: overdue.length, dueSoon2h: dueSoon2h.length, unweighedDone: unweighedDone.length,
    total: new Set([...overdue, ...dueSoon2h, ...unweighedDone].map((row) => row.MaDonGiat)).size,
  });
});

test('POS search returns three result sets, folds accents, and clamps limits', async () => {
  const search = (keyword, limit) => pool.request()
    .input('TuKhoa', sql.NVarChar(120), keyword)
    .input('GioiHan', sql.Int, limit)
    .execute('dbo.sp_TimKiemToanCucPOS');
  const { recordset: [fixture] } = await pool.request().query(`
    SELECT TOP (1) k.HoTen, k.MaKhachHang, dbo.fn_ChuanHoaKhongDau(k.HoTen) AS NormalizedName
    FROM dbo.KHACHHANG k
    WHERE (k.HoTen LIKE N'%đ%' OR k.HoTen LIKE N'%Đ%')
      AND EXISTS (SELECT 1 FROM dbo.DONGIATSAY o WHERE o.MaKhachHang = k.MaKhachHang)
    ORDER BY k.MaKhachHang;`);
  assert.ok(fixture, 'Requires a seeded order with đ/Đ in the customer name');
  const { recordsets } = await search(`  ${fixture.NormalizedName}  `, 25);
  assert.equal(recordsets.length, 3);
  assert.ok(recordsets[0].some((row) => row.TenKhachHang === fixture.HoTen));
  assert.ok(recordsets[1].some((row) => row.MaKhachHang === fixture.MaKhachHang));
  assert.deepEqual((await search(fixture.HoTen, 100)).recordsets, recordsets);
  assert.ok((await search(fixture.HoTen, 0)).recordsets.every((rows) => rows.length <= 1));
  const { recordset: [delivery] } = await pool.request().query(`
    SELECT TOP (1) y.MaYeuCauGiaoNhan, nv.HoTen AS TenShipper
    FROM dbo.YEUCAUGIAONHAN y JOIN dbo.NHANVIEN nv ON nv.MaNhanVien = y.MaNhanVien
    ORDER BY y.MaYeuCauGiaoNhan;`);
  const { recordsets: [, , deliveryMatches] } = await search(delivery.MaYeuCauGiaoNhan, 8);
  assert.equal(deliveryMatches.find((row) => row.MaYeuCauGiaoNhan === delivery.MaYeuCauGiaoNhan)?.TenShipper,
    delivery.TenShipper);

  const query = encodeURIComponent(fixture.NormalizedName);
  const { orders, customers, deliveries, total } = await api(`/api/orders/global-search?q=${query}&limit=1`);
  const expected = JSON.parse(JSON.stringify(recordsets.map((rows) => rows.slice(0, 1)), storeDateJsonReplacer));
  assert.deepEqual([orders, customers, deliveries], expected);
  assert.equal(total, orders.length + customers.length + deliveries.length);
  await api('/api/orders/global-search?q=x', { status: 400 });
  await api('/api/orders/global-search?q=hue&limit=26', { status: 400 });
  for (const paged of [false, true]) {
    const data = await api(`/api/orders?search=${query}${paged ? '&paged=1' : ''}`);
    assert.ok((paged ? data.items : data).some((row) => row.MaKhachHang === fixture.MaKhachHang));
  }
});

test('batch status trims IDs and reports an idempotent transition and a missing order independently', async () => {
  const { recordset: [order] } = await pool.request().query(`
    SELECT TOP (1) o.MaDonGiat, o.TrangThaiDon FROM dbo.DONGIATSAY o
    WHERE o.TrangThaiDon IN (N'Đang giặt', N'Đang sấy/là', N'Chờ trả hàng', N'Đã trả hàng')
      AND NOT EXISTS (SELECT 1 FROM dbo.THANHLYDOTON t WHERE t.MaDonGiat = o.MaDonGiat)
    ORDER BY o.MaDonGiat;`);
  assert.ok(order, 'Requires a seeded order with a batch-compatible status');
  const path = '/api/orders/batch-status';
  const data = await api(path, {
    body: { maDonGiats: [missingOrder, ` ${order.MaDonGiat} `], trangThaiMoi: order.TrangThaiDon },
  });
  assert.deepEqual(data.succeeded, [{ maDonGiat: order.MaDonGiat, trangThaiMoi: order.TrangThaiDon }]);
  assert.equal(data.failed[0].maDonGiat, missingOrder);
  assert.match(data.failed[0].message, /không tìm thấy/i);
  assert.deepEqual([data.totalRequested, data.totalSucceeded, data.totalFailed], [2, 1, 1]);
  await api(path, {
    body: { maDonGiats: [order.MaDonGiat, ` ${order.MaDonGiat} `], trangThaiMoi: order.TrangThaiDon },
    status: 400,
  });
  await api(path, { body: { maDonGiats: [order.MaDonGiat], trangThaiMoi: 'Đã hủy' }, status: 400 });
});

test('batch delivery reports missing orders and validates date inputs', async () => {
  const path = '/api/orders/batch-delivery';
  const data = await api(path, { body: { maDonGiats: [missingOrder] } });
  assert.equal(data.succeeded.length, 0);
  assert.equal(data.failed[0].maDonGiat, missingOrder);
  assert.deepEqual([data.totalRequested, data.totalSucceeded, data.totalFailed], [1, 0, 1]);
  await api(path, { body: { maDonGiats: [missingOrder], thoiGianHen: 'invalid' }, status: 400 });
});

test('batch delivery creates a trip using stored contact details and keeps partial failures independent', async (t) => {
  const { recordset: [order] } = await pool.request().query(`
    SELECT TOP (1) o.MaDonGiat, k.DiaChi, k.SoDienThoai
    FROM dbo.DONGIATSAY o JOIN dbo.KHACHHANG k ON k.MaKhachHang = o.MaKhachHang
    WHERE o.TrangThaiDon NOT IN (N'Đã hủy', N'Đã trả hàng')
      AND NULLIF(TRIM(k.DiaChi), N'') IS NOT NULL AND k.SoDienThoai IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM dbo.DONGIATB2B b WHERE b.MaDonGiat = o.MaDonGiat)
      AND NOT EXISTS (SELECT 1 FROM dbo.THANHLYDOTON t WHERE t.MaDonGiat = o.MaDonGiat)
      AND NOT EXISTS (
        SELECT 1 FROM dbo.YEUCAUGIAONHAN y WHERE y.MaDonGiat = o.MaDonGiat
          AND y.LoaiLuot = N'Giao trả tận nơi'
          AND y.TrangThaiGiaoNhan NOT IN (N'Đã hủy', N'Giao thất bại')
      )
    ORDER BY o.MaDonGiat;`);
  assert.ok(order, 'Requires an active seeded retail order eligible for delivery');
  const transaction = pool.transaction();
  let rolledBack = false;
  transaction.on('rollback', () => { rolledBack = true; });
  await transaction.begin();
  const requestMock = t.mock.method(pool, 'request', () => transaction.request());
  try {
    const data = await api('/api/orders/batch-delivery', { body: { maDonGiats: [missingOrder, order.MaDonGiat] } });
    assert.deepEqual([data.totalRequested, data.totalSucceeded, data.totalFailed], [2, 1, 1]);
    assert.equal(data.failed[0].maDonGiat, missingOrder);
    const [created] = data.succeeded;
    assert.equal(created.maDonGiat, order.MaDonGiat);
    assert.match(created.maYeuCauGiaoNhan, /^GN/);
    const { recordset: [trip] } = await transaction.request()
      .input('Trip', sql.VarChar(20), created.maYeuCauGiaoNhan)
      .query(`SELECT DiaChiLayGiao, SoDienThoaiNhan, LoaiLuot, PhiGiaoNhan, SoTienThuHo
        FROM dbo.YEUCAUGIAONHAN WHERE MaYeuCauGiaoNhan = @Trip;`);
    assert.deepEqual(trip, {
      DiaChiLayGiao: order.DiaChi.trim(), SoDienThoaiNhan: order.SoDienThoai.trim(),
      LoaiLuot: 'Giao trả tận nơi', PhiGiaoNhan: 20000, SoTienThuHo: 0,
    });
  } finally {
    requestMock.mock.restore();
    if (!rolledBack) await transaction.rollback();
  }
});

test('booking assist returns the authenticated customer’s address, active services, and open bookings', async () => {
  const { recordset: [customer] } = await pool.request().query(`
    SELECT TOP (1) k.MaKhachHang, k.SoDienThoai, a.MaDiaChi
    FROM dbo.KHACHHANG k
    CROSS APPLY (
      SELECT TOP (1) MaDiaChi FROM dbo.SODIACHIKHACHHANG
      WHERE MaKhachHang = k.MaKhachHang ORDER BY LaMacDinh DESC, NgayTao DESC, MaDiaChi
    ) a
    WHERE EXISTS (SELECT 1 FROM dbo.DATLICHONLINE b WHERE b.SoDienThoai = k.SoDienThoai
      AND b.TrangThaiDatLich IN (N'Chờ xác nhận', N'Đã xác nhận'))
      AND EXISTS (SELECT 1 FROM dbo.DONGIATSAY o JOIN dbo.CHITIETDONGIAT c ON c.MaDonGiat = o.MaDonGiat
        JOIN dbo.vw_DichVu dv ON dv.MaDichVu = c.MaDichVu
        WHERE o.MaKhachHang = k.MaKhachHang AND dv.TrangThaiApDung = N'Đang áp dụng')
    ORDER BY k.MaKhachHang;`);
  assert.ok(customer, 'Requires a seeded customer with an address, an active service, and an open booking');
  const claims = {
    VaiTro: 'Khách hàng', tokenType: 'customer',
    MaKhachHang: customer.MaKhachHang, SoDienThoai: customer.SoDienThoai, scopes: ['customer'],
  };
  const path = '/api/portal/me/booking-assist';
  await api(path, { token: null, status: 401 });
  await api(path, { token: jwt.sign({ ...claims, scopes: ['b2b:representative'] }, secret), status: 403 });
  const data = await api(path, { token: jwt.sign(claims, secret) });
  assert.equal(data.defaultAddress.MaDiaChi, customer.MaDiaChi);
  assert.ok(data.frequentServices.length > 0 && data.frequentServices.length <= 4);
  assert.ok(data.frequentServices.every((row, i, rows) => i === 0 || rows[i - 1].SoLanDat >= row.SoLanDat));
  const { recordset: expectedBookings } = await pool.request()
    .input('Phone', sql.VarChar(15), customer.SoDienThoai)
    .query(`SELECT MaDatLich FROM dbo.DATLICHONLINE
      WHERE SoDienThoai = @Phone AND TrangThaiDatLich IN (N'Chờ xác nhận', N'Đã xác nhận')
      ORDER BY ThoiGianHenLay ASC, MaDatLich;`);
  assert.deepEqual(data.openBookings.map((row) => row.MaDatLich), expectedBookings.map((row) => row.MaDatLich));
  assert.deepEqual(await api(path, { token: jwt.sign({ ...claims, MaKhachHang: missingOrder }, secret) }), {
    defaultAddress: null, frequentServices: [], openBookings: [],
  });
});
