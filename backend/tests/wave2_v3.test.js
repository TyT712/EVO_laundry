import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { closePool, getPool, sql } from '../src/config/db.js';
import { errorHandler } from '../src/middlewares/error.middleware.js';
import b2bRoutes from '../src/routes/b2b.routes.js';
import deliveryRoutes from '../src/routes/delivery.routes.js';
import financeRoutes from '../src/routes/finance.routes.js';
import inventoryRoutes from '../src/routes/inventory.routes.js';
import portalRoutes from '../src/routes/portal.routes.js';
import { generateCode, storeDateJsonReplacer } from '../src/utils/helpers.js';

const secret = generateCode('WAVE2TEST') + generateCode('WAVE2TEST');
const date = '2090-07-19';
let pool, server, baseUrl, owner, staff, shipper;

before(async () => {
  process.env.JWT_SECRET = secret;
  if (process.env.E2E_DB_NAME) process.env.DB_NAME = process.env.E2E_DB_NAME;
  pool = await getPool();
  const { recordset: employees } = await pool.request().query(`
    SELECT MaNhanVien, VaiTro FROM dbo.NHANVIEN
    WHERE TrangThaiLamViec = N'Đang làm việc' ORDER BY MaNhanVien;`);
  owner = employees.find((row) => row.VaiTro === 'Chủ tiệm');
  staff = employees.find((row) => row.VaiTro === 'Nhân viên tại quầy');
  shipper = employees.find((row) => row.VaiTro === 'Nhân viên giao hàng');
  assert.ok(owner && staff && shipper, 'Requires three seeded staff roles');

  const app = express();
  app.set('json replacer', storeDateJsonReplacer);
  app.use(express.json());
  app.use('/api/b2b', b2bRoutes);
  app.use('/api/deliveries', deliveryRoutes);
  app.use('/api/finance', financeRoutes);
  app.use('/api/inventory', inventoryRoutes);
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

async function api(path, { claims = owner, body, status = 200, csv = false } = {}) {
  const headers = claims ? { Authorization: `Bearer ${jwt.sign(claims, secret)}` } : {};
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(baseUrl + path, {
    method: body ? 'POST' : 'GET', headers,
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000),
  });
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(response.status, status, bytes.toString());
  if (!csv) {
    const parsed = JSON.parse(bytes.toString());
    if (status < 400) {
      assert.equal(parsed.success, true);
      return parsed.shiftSummary !== undefined ? parsed : (parsed.data ?? parsed);
    }
    return parsed;
  }
  assert.match(response.headers.get('content-type'), /^text\/csv; charset=utf-8$/i);
  assert.equal(bytes.subarray(0, 3).toString('hex'), 'efbbbf');
  return { csv: bytes.subarray(3).toString(), filename: response.headers.get('content-disposition') };
}

async function rollbackFixture(t, run) {
  const transaction = pool.transaction();
  let rolledBack = false;
  transaction.on('rollback', () => { rolledBack = true; });
  await transaction.begin();
  const mock = t.mock.method(pool, 'request', () => transaction.request());
  try {
    await run();
  } finally {
    mock.mock.restore();
    if (!rolledBack) await transaction.rollback();
  }
}

function request(values = {}) {
  const req = pool.request();
  for (const [name, value] of Object.entries(values)) req.input(name, sql.VarChar(20), value);
  return req;
}

const dates = (req) => req.input('TuNgay', sql.Date, date).input('DenNgay', sql.Date, date);

test('single-delivery COD batch settles the order and updates the shift cash drawer', async (t) => {
  await rollbackFixture(t, async () => {
    const trip = generateCode('TGN');
    const order = generateCode('TDG');
    const { recordset: [fixture] } = await request({
      Trip: trip, Order: order, Owner: owner.MaNhanVien, Shipper: shipper.MaNhanVien, Shift: generateCode('TCA'),
    }).query(`
      DECLARE @ShiftId VARCHAR(20) = (SELECT MaCaLamViec FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE TrangThaiChotCa = N'Đang mở');
      IF @ShiftId IS NULL
      BEGIN
        SET @ShiftId = @Shift;
        INSERT dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, MaCa, MaNhanVien)
        SELECT TOP (1) @ShiftId, '20900719', MaCa, @Owner FROM dbo.CA ORDER BY MaCa;
      END;
      INSERT dbo.DONGIATSAY (MaDonGiat, ThoiGianHenTra, MaKhachHang, MaNhanVien)
      SELECT TOP (1) @Order, DATEADD(DAY,1,SYSDATETIME()), MaKhachHang, @Owner
      FROM dbo.KHACHHANG WHERE LoaiKhachHang = N'Cá nhân' ORDER BY MaKhachHang;
      INSERT dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung)
      SELECT TOP (1) @Order, MaDichVu, 1, 15000 FROM dbo.vw_DichVu WHERE DonViTinh = N'Chiếc' ORDER BY MaDichVu;
      INSERT dbo.YEUCAUGIAONHAN
        (MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan, ThoiGianHen, PhiGiaoNhan,
         SoTienThuHo, TrangThaiGiaoNhan, MaDonGiat, MaNhanVien)
      VALUES (@Trip, N'Giao trả tận nơi', N'Đường Lê Lợi, Huế', '0905000010', SYSDATETIME(),
        20000, 35000, N'Giao thành công', @Order, @Shipper);
      SELECT MaCaLamViec, DoanhThuTienMatTinhToan FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = @ShiftId;`);
    const { data, shiftSummary } = await api('/api/deliveries/settle-cod-batch', {
      body: { maYeuCauGiaoNhans: [trip], maCaLamViec: fixture.MaCaLamViec },
    });
    assert.equal(data.length, 1);
    assert.equal(data[0].MaYeuCauGiaoNhan, trip);
    assert.equal(data[0].MaCaThuHoiCOD, fixture.MaCaLamViec);
    assert.equal(shiftSummary.DoanhThuTienMatTinhToan, fixture.DoanhThuTienMatTinhToan + 35000);
    const { recordset: [paid] } = await request({ Order: order }).query(
      'SELECT TrangThaiThanhToan, PhuongThucThanhToan FROM dbo.DONGIATSAY WHERE MaDonGiat = @Order');
    assert.deepEqual(paid, { TrangThaiThanhToan: 'Đã thanh toán', PhuongThucThanhToan: 'Tiền mặt' });
  });
});

test('B2B preview agrees with closing, exports escaped CSV, and shares portal access rules', async (t) => {
  await rollbackFixture(t, async () => {
    const eligibleId = generateCode('TDG');
    const pendingId = generateCode('TDG');
    const maBangKe = generateCode('TBK');
    const note = '=Gấp, "chăn"\r\nHuế';
    const { recordset: [rep] } = await request({
      Eligible: eligibleId, Pending: pendingId, Owner: owner.MaNhanVien, Day: date,
    }).input('Note', sql.NVarChar(500), note).query(`
      DECLARE @Contract VARCHAR(20), @Customer VARCHAR(20), @Service VARCHAR(20);
      SELECT TOP (1) @Contract = h.MaHopDong, @Customer = h.MaKhachHang
      FROM dbo.HOPDONGB2B h JOIN dbo.DAIDIENB2B r ON r.MaHopDong = h.MaHopDong
      WHERE r.TrangThai = N'Đang hoạt động' AND h.TyLeChietKhau > 0 ORDER BY h.MaHopDong;
      SELECT TOP (1) @Service = MaDichVu FROM dbo.vw_DichVu WHERE DonViTinh = N'Kg' ORDER BY MaDichVu;
      INSERT dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, MaKhachHang, MaNhanVien, GhiChu)
      SELECT Id, @Day, @Day, @Customer, @Owner, @Note FROM (VALUES (@Eligible), (@Pending)) t(Id);
      INSERT dbo.DONGIATB2B (MaDonGiat, MaHopDong) VALUES (@Eligible, @Contract), (@Pending, @Contract);
      UPDATE dbo.DONGIATSAY SET TrangThaiThanhToan = N'Ghi nợ B2B', PhuongThucThanhToan = N'Ghi nợ B2B'
      WHERE MaDonGiat IN (@Eligible, @Pending);
      INSERT dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung)
      VALUES (@Eligible, @Service, 3, 8000, 25000), (@Pending, @Service, 0, 8000, 25000);
      SELECT TOP (1) MaDaiDien, SoDienThoai, MaHopDong FROM dbo.DAIDIENB2B
      WHERE MaHopDong = @Contract AND TrangThai = N'Đang hoạt động' ORDER BY MaDaiDien;`);
    const previewPath = `/api/b2b/contracts/${rep.MaHopDong}/statements/preview?tuNgay=${date}&denNgay=${date}`;
    await api(previewPath, { claims: staff, status: 403 });
    await api(previewPath.replace(date, '2090-02-30'), { status: 400 });
    const preview = await api(previewPath);
    assert.ok(preview.contract.TyLeChietKhau > 0);
    assert.deepEqual(preview.eligible.map((row) => row.MaDonGiat), [eligibleId]);
    assert.deepEqual(preview.excluded.map((row) => [row.MaDonGiat, row.LyDoLoai]),
      [[pendingId, 'Chưa cân đủ khối lượng Kg']]);
    const { recordsets } = await dates(request({ MaHopDong: rep.MaHopDong }))
      .execute('dbo.sp_XemTruocChotBangKeB2B');
    assert.deepEqual(JSON.parse(JSON.stringify(recordsets, storeDateJsonReplacer)),
      [[preview.contract], preview.eligible, preview.excluded]);

    const { recordset: [statement] } = await dates(request({
      MaHopDong: rep.MaHopDong, MaBangKe: maBangKe, MaChuTiem: owner.MaNhanVien,
    })).input('HanThanhToan', sql.Date, date).execute('dbo.sp_ChotBangKeCongNoB2B');
    assert.equal(statement.SoDonTrongKy, preview.summary.eligibleCount);
    assert.equal(statement.TongPhaiThu, preview.summary.tongPhaiThuDuKien);
    assert.equal(preview.summary.soTienChietKhau, 0);
    const { recordset: exported } = await request({ MaBangKe: maBangKe }).execute('dbo.sp_XuatChiTietBangKeB2B');
    assert.deepEqual(exported.map((row) => [row.MaDonGiat, row.GhiChu]), [[eligibleId, note]]);
    const afterClose = await api(previewPath);
    assert.equal(afterClose.eligible.length, 0);
    assert.equal(afterClose.excluded.find((row) => row.MaDonGiat === eligibleId).MaBangKeDaThuoc, maBangKe);

    const staffPath = `/api/b2b/statements/${maBangKe}/export-csv`;
    const portalPath = `/api/portal/me/b2b/statements/${maBangKe}/export-csv`;
    const { csv } = await api(staffPath, { claims: staff, csv: true });
    assert.match(csv, /,"'=Gấp, ""chăn""\r\nHuế"\r\n$/);
    await api(staffPath, { claims: shipper, status: 403 });
    const claims = {
      VaiTro: 'Khách hàng', tokenType: 'customer', scopes: ['b2b:representative'],
      SoDienThoai: rep.SoDienThoai, representatives: [rep],
    };
    await api(portalPath, { claims: null, status: 401 });
    await api(portalPath, { claims: { ...claims, representatives: [] }, status: 404 });
    assert.equal((await api(portalPath, { claims, csv: true })).csv, csv);
    await request({ Rep: rep.MaDaiDien }).query("UPDATE dbo.DAIDIENB2B SET TrangThai = N'Đã thu hồi' WHERE MaDaiDien = @Rep");
    await api(portalPath, { claims, status: 404 });
  });
});

test('transfer reconciliation uses payment date and excludes paid B2B orders', async (t) => {
  await rollbackFixture(t, async () => {
    const retail = generateCode('TDG');
    const b2b = generateCode('TDG');
    await request({ Retail: retail, B2B: b2b, Owner: owner.MaNhanVien, Day: date }).query(`
      DECLARE @Contract VARCHAR(20), @Business VARCHAR(20), @Customer VARCHAR(20), @Service VARCHAR(20);
      SELECT TOP (1) @Contract = MaHopDong, @Business = MaKhachHang FROM dbo.HOPDONGB2B ORDER BY MaHopDong;
      SELECT TOP (1) @Customer = MaKhachHang FROM dbo.KHACHHANG WHERE LoaiKhachHang = N'Cá nhân' ORDER BY MaKhachHang;
      SELECT TOP (1) @Service = MaDichVu FROM dbo.vw_DichVu WHERE DonViTinh = N'Chiếc' ORDER BY MaDichVu;
      INSERT dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, MaKhachHang, MaNhanVien)
      SELECT Id, DATEADD(DAY,-1,CAST(@Day AS DATE)), @Day, Customer, @Owner
      FROM (VALUES (@Retail,@Customer), (@B2B,@Business)) t(Id,Customer);
      INSERT dbo.DONGIATB2B (MaDonGiat, MaHopDong) VALUES (@B2B,@Contract);
      INSERT dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung)
      VALUES (@Retail,@Service,1,15000), (@B2B,@Service,1,15000);
      UPDATE dbo.DONGIATSAY SET TrangThaiThanhToan = N'Đã thanh toán', PhuongThucThanhToan = N'Chuyển khoản',
        ThoiDiemThanhToan = @Day WHERE MaDonGiat IN (@Retail,@B2B);`);
    const { recordset } = await dates(pool.request()).execute('dbo.sp_BangDoChuyenKhoanB2C');
    assert.deepEqual(recordset.map((row) => row.MaDonGiat), [retail]);
    const path = `/api/finance/b2c-transfers?from=${date}&to=${date}`;
    await api(path, { claims: staff, status: 403 });
    const report = await api(path);
    assert.deepEqual([report.from, report.to, report.count, report.totalAmount], [date, date, 1, 15000]);
    assert.equal(report.items[0].MaDonGiat, retail);
    const download = await api(path + '&format=csv', { csv: true });
    assert.ok(download.filename.includes(`DoiSoatChuyenKhoanB2C_${date}_${date}.csv`));
    assert.ok(download.csv.includes(`${retail},${date},`));
    assert.ok(!download.csv.includes(b2b));
  });
});

test('inventory ledger includes approved imports and signed usage, and duplicates match canonical item signatures', async (t) => {
  await rollbackFixture(t, async () => {
    const material = generateCode('TVT');
    const usage = generateCode('TSD');
    const [a, b, cancelled, different] = Array.from({ length: 4 }, () => generateCode('TPN')).sort();
    await request({
      Material: material, Supplier: generateCode('TNCC'), A: a, B: b, Cancelled: cancelled,
      Different: different, Usage: usage, Owner: owner.MaNhanVien, Day: date,
    }).query(`
      INSERT dbo.VATTU (MaVatTu, TenVatTu, DonViTinh) VALUES (@Material, N'Nước giặt', N'Lít');
      INSERT dbo.NHACUNGCAP (MaNhaCungCap, TenNhaCungCap, SoDienThoai)
      VALUES (@Supplier, N'Vật tư Huế', '0905000010');
      INSERT dbo.PHIEUNHAPVATTU (MaPhieuNhap, ThoiDiemNhap, MaNhaCungCap)
      SELECT Id, DATEADD(DAY, OffsetDays, CAST(@Day AS DATE)), @Supplier
      FROM (VALUES (@A,0),(@B,2),(@Cancelled,0),(@Different,0)) t(Id,OffsetDays);
      INSERT dbo.CHITIETPHIEUNHAP (MaVatTu, MaPhieuNhap, SoLuongNhap, DonGiaNhap)
      VALUES (@Material,@A,4.25,2000), (@Material,@B,4.25,2000),
        (@Material,@Cancelled,4.25,2000), (@Material,@Different,4.25,3000);
      UPDATE dbo.PHIEUNHAPVATTU SET TrangThaiDuyet = N'Đã duyệt' WHERE MaPhieuNhap = @A;
      UPDATE dbo.PHIEUNHAPVATTU SET TrangThaiDuyet = N'Đã hủy' WHERE MaPhieuNhap = @Cancelled;
      INSERT dbo.SUDUNGVATTU (MaLanSuDung, SoLuongXuatDung, ThoiDiemCapNhat, MaVatTu, MaNhanVien)
      VALUES (@Usage, 1.5, DATEADD(HOUR, 12, CAST(@Day AS DATETIME2)), @Material, @Owner);`);

    const ledgerPath = `/api/inventory/ledger?maVatTu=${material}&from=${date}&to=${date}`;
    await api(ledgerPath, { claims: staff, status: 403 });
    await api(ledgerPath + '&format=invalid', { status: 400 });
    const { items, summary } = await api(ledgerPath);
    assert.deepEqual(await api(`/api/inventory/ledger?maVatTu=${material}&from=&to=`), { items, summary });
    const { recordset } = await dates(request({ MaVatTu: material })).execute('dbo.sp_SoPhatSinhVatTu');
    assert.deepEqual(items, JSON.parse(JSON.stringify(recordset, storeDateJsonReplacer)));
    assert.deepEqual(items.map((row) => [row.LoaiPhatSinh, row.MaChungTu, row.SoLuongBienDong, row.SoLuongTon]),
      [['XUAT', usage, -1.5, 2.75], ['NHAP', a, 4.25, 2.75]]);
    assert.deepEqual(summary, { totalIn: 4.25, totalOut: 1.5, importCost: 8500, count: 2 });
    const download = await api(ledgerPath + '&format=csv', { csv: true });
    assert.ok(download.filename.includes('TheKhoVatTu.csv'));
    assert.ok(download.csv.includes(',-1.5,0,0,'));

    const duplicatesPath = '/api/inventory/imports/duplicates';
    await api(duplicatesPath, { claims: staff, status: 403 });
    await api(duplicatesPath + '?days=1.5', { status: 400 });
    const { days, pairs } = await api(duplicatesPath);
    const { recordset: sqlPairs } = await pool.request().execute('dbo.sp_RaPhieuNhapNghiTrung');
    assert.deepEqual(pairs, JSON.parse(JSON.stringify(sqlPairs, storeDateJsonReplacer)));
    assert.equal(days, 3);
    const ids = new Set([a, b, cancelled, different]);
    const fixturePairs = pairs.filter((pair) => ids.has(pair.MaPhieuNhap1) || ids.has(pair.MaPhieuNhap2));
    assert.deepEqual(fixturePairs.map((pair) => [
      pair.MaPhieuNhap1, pair.MaPhieuNhap2, pair.ChenhLechNgay, pair.TongTienPhieu, pair.ChiTietMatHang,
    ]), [[a, b, 2, 8500, `${material}:4.25:2000`]]);
    assert.ok(!(await api(duplicatesPath + '?days=1')).pairs.some((pair) => ids.has(pair.MaPhieuNhap1)));
  });
});

test('SQL denies the Wave 2 procedures to shipper and customer and grants staff statement exports only', async () => {
  const names = [
    'sp_XemTruocChotBangKeB2B', 'sp_XuatChiTietBangKeB2B', 'sp_BangDoChuyenKhoanB2C',
    'sp_SoPhatSinhVatTu', 'sp_RaPhieuNhapNghiTrung',
  ];
  const { recordset: permissions } = await pool.request().query(`
    SELECT r.name AS RoleName, OBJECT_NAME(p.major_id) AS ObjectName, p.state_desc AS State
    FROM sys.database_permissions p
    JOIN sys.database_principals r ON r.principal_id = p.grantee_principal_id
    WHERE p.class = 1 AND p.permission_name = N'EXECUTE';`);
  for (const name of names) {
    for (const role of ['Role_NhanVienQuay', 'Role_NhanVienGiaoHang', 'Role_KhachHang']) {
      const expected = role === 'Role_NhanVienQuay' && name === 'sp_XuatChiTietBangKeB2B' ? 'GRANT' : 'DENY';
      assert.equal(permissions.find((row) => row.RoleName === role && row.ObjectName === name)?.State, expected);
    }
  }
});
