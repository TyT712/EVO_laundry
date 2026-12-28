import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.BCNF_API_PORT || 5056);
const TARGET_DB = process.env.E2E_DB_NAME || 'EVO_Laundry_29_ApiTest';
const BASE_URL = `http://127.0.0.1:${PORT}`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function apiRequest(endpoint, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  return { status: res.status, json: await res.json() };
}

async function read(endpoint, token) {
  const res = await apiRequest(endpoint, { token });
  assert.equal(res.status, 200, `${endpoint}: ${JSON.stringify(res.json)}`);
  assert.equal(res.json.success, true, endpoint);
  return res.json.data;
}

function hasKeys(row, keys) {
  for (const key of keys) assert.ok(Object.hasOwn(row, key), `Missing key "${key}"`);
}

async function waitForServerReady(proc, started, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    assert.equal(proc.exitCode, null, 'API test server exited prematurely');
    if (started()) {
      try {
        const res = await apiRequest('/api/health');
        if (res.status === 200 && res.json.success) {
          assert.equal(res.json.data.db, TARGET_DB);
          return;
        }
      } catch (err) {
        if (err instanceof assert.AssertionError) throw err;
      }
    }
    await sleep(200);
  }
  throw new Error('Timed out waiting for API test server');
}

async function stopServer(proc) {
  if (!proc || proc.exitCode !== null) return;
  proc.kill('SIGTERM');
  const deadline = Date.now() + 5000;
  while (proc.exitCode === null && Date.now() < deadline) await sleep(100);
  if (proc.exitCode === null) proc.kill('SIGKILL');
}

async function login(tenDangNhap, matKhau = '123456') {
  const res = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { tenDangNhap, matKhau },
  });
  assert.equal(res.status, 200, `Login failed for ${tenDangNhap}: ${JSON.stringify(res.json)}`);
  return res.json.data.token;
}

async function run() {
  assert.notEqual(TARGET_DB.toLowerCase(), 'evo_laundry', 'Refusing to run API tests directly against live EVO_Laundry');
  let serverLogs = '';
  let spawnError;
  const serverProc = spawn(process.execPath, ['src/server.js'], {
    cwd: backendDir,
    env: { ...process.env, PORT: String(PORT), DB_NAME: TARGET_DB },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  serverProc.on('error', (err) => { spawnError = err; });
  serverProc.stdout.on('data', (c) => { serverLogs += c.toString(); });
  serverProc.stderr.on('data', (c) => { serverLogs += c.toString(); });

  let passed = 0;
  const step = async (name, fn) => {
    await fn();
    passed += 1;
    console.log(`[PASS ${passed}] ${name}`);
  };

  try {
    await waitForServerReady(serverProc, () => {
      if (spawnError) throw spawnError;
      return serverLogs.includes(`http://localhost:${PORT}`);
    });

    const ownerToken = await login('chutiem');
    const staffToken = await login('nvquay01'); // NV002
    const shipperToken = await login('shipper02'); // NV006

    await step('Pool exposes delivery details, public 2hand uses safe fields, and B2B rights are live', async () => {
      const pool = await read('/api/deliveries?scope=pool', shipperToken);
      const trip = pool.find((row) => row.MaYeuCauGiaoNhan === 'GN_POOL_HUE_01');
      assert.ok(trip);
      assert.deepEqual(Object.keys(trip).sort(), [
        'MaYeuCauGiaoNhan', 'MaDonGiat', 'LoaiLuot', 'TenKhachHang', 'SoDienThoaiNhan',
        'DiaChiLayGiao', 'KhuVuc', 'ThoiGianHen', 'PhiGiaoNhan', 'SoTienThuHo', 'GhiChu',
        'LaDonB2B', 'LaUuTienKhungGioB2B', 'KhungGioCoDinh',
      ].sort());
      assert.equal((await apiRequest('/api/deliveries/GN_POOL_HUE_01/timeline', { token: shipperToken })).status, 404);
      const listings = await read('/api/portal/2hand?status=Đang+bán');
      assert.ok(listings.some((row) => row.MaThanhLy === 'TL_KE_HUE_01'));
      assert.ok(listings.every((row) => !('MaDonGiat' in row) && !('MoTaDoTon' in row) && !('GiaThanhLy' in row)));

      const soDienThoai = '0776045382';
      const issued = await apiRequest('/api/portal/otp/request', { method: 'POST', body: { soDienThoai } });
      const session = await apiRequest('/api/portal/otp/verify', {
        method: 'POST', body: { soDienThoai, otp: issued.json.data.demoOtp },
      });
      assert.equal(session.status, 200);
      const token = session.json.data.token;
      const me = await read('/api/portal/me', token);
      assert.equal(me.profile, null);
      assert.deepEqual(me.b2b.contracts.map((contract) => contract.MaHopDong), ['HD_B2B_04']);
      assert.ok(me.b2b.statementsSummary.length > 0);
      const allowed = me.b2b.statementsSummary[0].MaBangKe;
      await read(`/api/portal/me/b2b/statements/${allowed}`, token);
      const staffStatements = await read('/api/b2b/statements', ownerToken);
      const foreign = staffStatements.find((row) => row.MaHopDong !== 'HD_B2B_04');
      assert.ok(foreign);
      assert.equal((await apiRequest(`/api/portal/me/b2b/statements/${foreign.MaBangKe}`, { token })).status, 404);

      const list = '/api/b2b/contracts/HD_B2B_04/representatives';
      const active = (await read(list, ownerToken)).find((row) =>
        row.SoDienThoai === soDienThoai && row.TrangThai === 'Đang hoạt động');
      assert.ok(active);
      const url = `${list}/${active.MaDaiDien}`;
      assert.equal((await apiRequest(url, { method: 'DELETE', token: ownerToken })).status, 200);
      try {
        assert.equal((await apiRequest(`/api/portal/me/b2b/statements/${allowed}`, { token })).status, 404);
        assert.equal((await read('/api/portal/me', token)).b2b, null);
      } finally {
        const grant = await apiRequest('/api/b2b/contracts/HD_B2B_04/representatives', {
          method: 'POST', token: ownerToken, body: { soDienThoai, hoTen: 'Phan Hoài An' },
        });
        assert.equal(grant.status, 201);
        assert.equal((await apiRequest(`/api/portal/me/b2b/statements/${allowed}`, { token })).status, 404);
      }
    });

    await step('Services & Service Groups read from NHOMDICHVU + vw_DichVu', async () => {
      const groups = await read('/api/services/groups', ownerToken);
      assert.equal(groups.length, 3);
      const services = await read('/api/services', staffToken);
      assert.equal(services.length, 14);
      hasKeys(services[0], ['MaDichVu', 'NhomDichVu', 'DonViTinh', 'DonGiaNiemYet', 'MucGiaToiThieu']);
    });

    await step('Orders & Customer views expose 29-table points, walk-in flag, and price floor snapshot', async () => {
      const paged = await read('/api/orders?paged=1&limit=10', staffToken);
      assert.ok(paged.items.length > 0);
      hasKeys(paged.items[0], [
        'MaDonGiat', 'LaKhachVangLai', 'DiemSuDung', 'SoTienGiamTuDiem', 'TongTienThanhToan',
      ]);
      const detail = await read('/api/orders/DG_TODAY_01', staffToken);
      hasKeys(detail.items[0], ['DonGiaApDung', 'MucGiaToiThieuApDung', 'ThanhTien']);

      const customers = await read('/api/customers?paged=1&limit=10', staffToken);
      assert.ok(customers.stats.walkIn >= 10);
      hasKeys(customers.items[0], ['MaKhachHang', 'HoTen', 'DiemTichLuy', 'LaKhachVangLai']);
    });

    await step('Overdue 3-layer & THANHLYDOTON listing and sale read models work cleanly', async () => {
      const overdue = await read('/api/overdue', ownerToken);
      assert.ok(overdue.length >= 6);
      hasKeys(overdue[0], ['MaDonGiat', 'SoNgayLuuTiem', 'SoNgayLienHeKhacNhau', 'DuDieuKienXuLy']);
      const clearances = await read('/api/overdue/clearances', ownerToken);
      assert.ok(clearances.length >= 3);
      hasKeys(clearances[0], ['MaThanhLy', 'HinhThucXuLy', 'GiaThanhLy']);
      const hist = await read('/api/overdue/DG_QH_1NAM_SAN1/history', ownerToken);
      assert.ok(hist.contacts.length >= 3);
      assert.equal(Boolean(hist.summary.DuDieuKienXuLy), true);
    });

    await step('Loyalty points, vouchers, bookings, and vw_DanhGiaDichVu work cleanly', async () => {
      const pts = await read('/api/loyalty/customers', staffToken);
      assert.ok(pts.length > 0);
      hasKeys(pts[0], ['MaKhachHang', 'DiemTichLuy', 'GiaTriDoiToiDa']);
      const vouchers = await read('/api/loyalty/vouchers', staffToken);
      assert.ok(vouchers.length >= 5);
      const bookings = await read('/api/loyalty/bookings', staffToken);
      assert.ok(bookings.length >= 10);
      const reviews = await read('/api/loyalty/reviews', staffToken);
      assert.ok(reviews.length >= 20);
      hasKeys(reviews[0], ['MaDanhGia', 'MaKhachHang', 'TenKhachHang', 'SoSao']);
    });

    await step('B2B contracts (TyLeChietKhau) & statements (vw_BangKeCongNoB2B) work cleanly', async () => {
      const contracts = await read('/api/b2b/contracts', ownerToken);
      assert.ok(contracts.length >= 10);
      hasKeys(contracts[0], ['MaHopDong', 'TyLeChietKhau', 'TongCongNoHienTai', 'HanMucConLai']);
      const stmts = await read('/api/b2b/statements', ownerToken);
      assert.ok(stmts.length >= 40);
      hasKeys(stmts[0], ['MaBangKe', 'TongPhaiThu', 'DaThanhToan', 'ConNo', 'TrangThaiThanhToan']);
    });

    await step('Finance P&L, Operating Expenses, Attendance & Dynamic Payroll views work cleanly', async () => {
      const pnl = await read('/api/finance/pnl?year=2026', ownerToken);
      assert.equal(pnl.length, 12);
      hasKeys(pnl[0], ['ThangNam', 'DoanhThuB2C', 'DoanhThuB2B', 'DoanhThuLuuKho', 'DoanhThuThanhLy', 'ChiPhiLuong', 'LaiRong']);
      const expenses = await read('/api/finance/expenses?month=2026-11', ownerToken);
      assert.ok(expenses.length >= 8);
      const salaryConfigs = await read('/api/finance/salary-configs', ownerToken);
      assert.equal(salaryConfigs.length, 6);
      hasKeys(salaryConfigs[0], ['MaNhanVien', 'LuongCoBan', 'DonGiaMoiCa', 'TyLeHoaHongDon', 'HoaHongMoiLuotShip']);
      const payroll = await read('/api/finance/payroll?month=2026-12', ownerToken);
      assert.equal(payroll.length, 5);
      assert.ok(payroll.every((p) => p.TrangThaiChiTra === 'Chưa chi trả'));
    });

    await step('Public Customer Portal endpoints return price list, promos, and masked QR tracking', async () => {
      const pubServices = await read('/api/portal/services');
      assert.equal(pubServices.length, 14);
      const pubPromos = await read('/api/portal/promos');
      assert.ok(pubPromos.length >= 3);
      const ord = await read('/api/orders/DG_TODAY_01', staffToken);
      const tracked = await read(`/api/portal/track/${ord.order.MaTraCuu}`);
      assert.equal(tracked.order.MaDonGiat, 'DG_TODAY_01');
      assert.ok(tracked.order.SoDienThoaiChe.includes('***'));
    });

    await step('RBAC isolation across Owner, Counter Staff, and Shipper is strictly enforced', async () => {
      // Counter Staff blocked from P&L, expenses, payroll pay, clearance
      assert.equal((await apiRequest('/api/finance/pnl', { token: staffToken })).status, 403);
      assert.equal((await apiRequest('/api/finance/expenses', { token: staffToken })).status, 403);
      assert.equal((await apiRequest('/api/finance/payroll/pay', { method: 'POST', token: staffToken, body: {} })).status, 403);
      assert.equal((await apiRequest('/api/overdue/DG_QH_1NAM_SAN1/clear', { method: 'POST', token: staffToken, body: {} })).status, 403);
      // Counter Staff sees ONLY own payroll & attendance
      const staffPayroll = await read('/api/finance/payroll?month=2026-12', staffToken);
      assert.ok(staffPayroll.length === 1 && staffPayroll[0].MaNhanVien === 'NV002');
      const staffAttendance = await read('/api/finance/attendance?month=2026-12', staffToken);
      assert.ok(staffAttendance.length > 0 && staffAttendance.every((r) => r.MaNhanVien === 'NV002'));

      // Shipper blocked from orders, services, customers, P&L
      assert.equal((await apiRequest('/api/orders', { token: shipperToken })).status, 403);
      assert.equal((await apiRequest('/api/services', { token: shipperToken })).status, 403);
      assert.equal((await apiRequest('/api/customers', { token: shipperToken })).status, 403);
      // Shipper sees ONLY own deliveries, payroll, attendance
      const shipDeliveries = await read('/api/deliveries', shipperToken);
      assert.ok(shipDeliveries.length > 0 && shipDeliveries.every((d) => d.MaNhanVienGiaoHang === 'NV006'));
      const shipPayroll = await read('/api/finance/payroll?month=2026-12', shipperToken);
      assert.ok(shipPayroll.length === 1 && shipPayroll[0].MaNhanVien === 'NV006');
    });

    await step('Removed obsolete 42-table routes return 404 ROUTE_NOT_FOUND', async () => {
      for (const path of [
        '/api/loyalty/packages',
        '/api/overdue/batches',
        '/api/portal/clearance',
        '/api/finance/payroll/calculate',
      ]) {
        const res = await apiRequest(path, { token: ownerToken });
        assert.equal(res.status, 404, `Expected 404 for removed route ${path}`);
      }
    });

    console.log(`\n=== [BCNF_API_TEST] ${passed}/${passed} STEPS 100% PASS ===`);
  } finally {
    await stopServer(serverProc);
  }
}

run().catch((err) => {
  console.error('[BCNF_API_TEST FAILED]', err);
  process.exit(1);
});
