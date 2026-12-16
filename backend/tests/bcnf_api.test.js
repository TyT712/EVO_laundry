import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.BCNF_API_PORT || 5056);
const TARGET_DB = process.env.E2E_DB_NAME || process.env.DB_NAME || 'EVO_BCNF_Upgrade_20261216';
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
  for (const key of keys) assert.ok(Object.hasOwn(row, key), `Missing ${key}`);
}

async function waitForServerReady(proc, started, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    assert.equal(proc.exitCode, null, 'Own server exited before becoming ready');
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
  throw new Error('Timed out waiting for own BCNF API server');
}

async function stopServer(proc) {
  if (!proc || proc.exitCode !== null) return;
  proc.kill('SIGTERM');
  const deadline = Date.now() + 5000;
  while (proc.exitCode === null && Date.now() < deadline) await sleep(100);
  if (proc.exitCode === null) proc.kill('SIGKILL');
}

async function runBCNF() {
  assert.match(TARGET_DB, /BCNF/i, 'Refusing to run against a database without BCNF in its name');
  assert.ok(Number.isInteger(PORT) && PORT > 0 && PORT < 65536, 'Invalid BCNF_API_PORT');
  process.env.DB_NAME = TARGET_DB;
  const { getPool, closePool } = await import('../src/config/db.js');
  let serverLogs = '';
  let spawnError;
  const serverProc = spawn(process.execPath, ['src/server.js'], {
    cwd: backendDir,
    env: { ...process.env, PORT: String(PORT), DB_NAME: TARGET_DB },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  serverProc.on('error', (err) => { spawnError = err; });
  serverProc.stdout.on('data', (chunk) => { serverLogs += chunk.toString(); });
  serverProc.stderr.on('data', (chunk) => { serverLogs += chunk.toString(); });
  let passed = 0;
  const step = async (name, fn) => {
    await fn();
    passed += 1;
    console.log(`[PASS ${passed}] ${name}`);
  };

  try {
    await waitForServerReady(serverProc, () => {
      if (spawnError) throw spawnError;
      return serverLogs.includes(`listening on http://localhost:${PORT}`);
    });
    console.log(`BCNF read API smoke test: ${TARGET_DB} on ${BASE_URL}`);
    const users = {};
    for (const [name, role] of [
      ['chutiem', 'Chủ tiệm'],
      ['nvquay01', 'Nhân viên tại quầy'],
      ['shipper01', 'Nhân viên giao hàng'],
    ]) {
      await step(`Login ${role}`, async () => {
        const res = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: { tenDangNhap: name, matKhau: '123456' },
        });
        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.equal(res.json.success, true);
        assert.equal(res.json.data.user.VaiTro, role);
        assert.ok(res.json.data.token);
        users[name] = res.json.data;
      });
    }
    const owner = users.chutiem.token;
    const pos = users.nvquay01.token;
    const shipper = users.shipper01.token;
    const pool = await getPool();
    const representative = await pool.request().query(`
      SELECT TOP (1) ct.MaDonGiat, ct.MaDichVu, ct.SoLuong, ct.DonGiaApDung,
        ct.MucGiaToiThieuApDung, dg.MaKhachHang
      FROM dbo.CHITIETDONGIAT ct
      JOIN dbo.vw_DichVu dv ON dv.MaDichVu = ct.MaDichVu
      JOIN dbo.vw_DonGiatSay_Nguon dg ON dg.MaDonGiat = ct.MaDonGiat
      WHERE dv.DonViTinh = N'Kg' AND ct.SoLuong > 0
      ORDER BY CASE WHEN ROUND(ct.SoLuong * ct.DonGiaApDung, 0) < ct.MucGiaToiThieuApDung THEN 0 ELSE 1 END,
        dg.ThoiDiemTao DESC, ct.MaDonGiat, ct.MaDichVu;
    `);
    const sample = representative.recordset[0];
    assert.ok(sample, 'Expected a seeded Kg order');

    await step('Services retain normalized units', async () => {
      const groups = await read('/api/services/groups', pos);
      assert.equal(groups.length, 3);
      const unitByGroup = new Map(groups.map((group) => [group.NhomDichVu, group.DonViTinh]));
      assert.equal((await apiRequest('/api/services/groups', { token: shipper })).status, 403);
      const services = await read('/api/services?includeAll=1', pos);
      assert.ok(Array.isArray(services) && services.length > 0);
      for (const service of services) {
        hasKeys(service, ['MaDichVu', 'DonViTinh', 'MucGiaToiThieu']);
        assert.equal(service.DonViTinh, service.NhomDichVu === 'Là hơi' ? 'Chiếc' : 'Kg');
        assert.equal(service.DonViTinh, unitByGroup.get(service.NhomDichVu));
      }
    });

    await step('Order detail uses stored line floor; both list shapes work', async () => {
      const detail = await read(`/api/orders/${encodeURIComponent(sample.MaDonGiat)}`, pos);
      hasKeys(detail, ['order', 'items', 'deliveries', 'incidents']);
      const line = detail.items.find((item) => item.MaDichVu === sample.MaDichVu);
      assert.ok(line);
      assert.equal(Number(line.MucGiaToiThieu), Number(sample.MucGiaToiThieuApDung));
      assert.equal(Number(line.MucGiaToiThieuApDung), Number(sample.MucGiaToiThieuApDung));
      assert.equal(Number(line.ThanhTien), Math.max(
        Math.round(Number(sample.SoLuong) * Number(sample.DonGiaApDung)),
        Number(sample.MucGiaToiThieuApDung)
      ));
      assert.equal(Number(detail.order.TongTienDichVu), detail.items.reduce((sum, item) => sum + Number(item.ThanhTien), 0));
      for (const paged of [false, true]) {
        const data = await read(`/api/orders?search=${encodeURIComponent(sample.MaDonGiat)}${paged ? '&paged=1&limit=10' : ''}`, pos);
        if (paged) hasKeys(data, ['items', 'total', 'page', 'counts']);
        const items = paged ? data.items : data;
        assert.ok(items.some((item) => item.MaDonGiat === sample.MaDonGiat));
      }
    });

    await step('Finance expense periods and derived payroll totals', async () => {
      const expenses = await read('/api/finance/expenses', owner);
      hasKeys(expenses, ['items', 'totalAmount']);
      const month = expenses.items[0]?.KyKeToan || new Date().toISOString().slice(0, 7);
      const filtered = await read(`/api/finance/expenses?kyKeToan=${month}`, owner);
      assert.ok(Array.isArray(filtered.items));
      for (const item of filtered.items) {
        hasKeys(item, ['KyKeToan', 'NgayChi', 'SoTien']);
        assert.equal(item.KyKeToan, month);
        assert.equal(item.KyKeToan, item.NgayChi.slice(0, 7));
      }
      assert.equal(Number(filtered.totalAmount), filtered.items.reduce((sum, item) => sum + Number(item.SoTien), 0));
      const payroll = await read(`/api/finance/payroll?thangNam=${month}`, owner);
      hasKeys(payroll, ['thangNam', 'slips', 'totalNetPay']);
      assert.ok(Array.isArray(payroll.slips));
      for (const slip of payroll.slips) {
        hasKeys(slip, ['TongThucLinh', 'LuongCoBan', 'LuongTheoCa', 'TienHoaHong', 'ThuongKhac', 'KhauTruChenhLechKet', 'KhauTruKhac']);
        const expected = Math.max(0, Number(slip.LuongCoBan) + Number(slip.LuongTheoCa) + Number(slip.TienHoaHong) + Number(slip.ThuongKhac) - Number(slip.KhauTruChenhLechKet) - Number(slip.KhauTruKhac));
        assert.equal(Number(slip.TongThucLinh), expected);
      }
      assert.equal(Number(payroll.totalNetPay), payroll.slips.reduce((sum, slip) => sum + Number(slip.TongThucLinh), 0));
    });

    await step('B2B statement fields and member tiers', async () => {
      const statements = await read('/api/b2b/statements', pos);
      assert.ok(Array.isArray(statements));
      for (const statement of statements) {
        hasKeys(statement, ['DaThanhToan', 'TrangThaiThanhToan', 'PhuongThucThanhToan', 'MaCaLamViec', 'ThoiDiemThanhToan', 'ConPhaiThu']);
        assert.equal(Number(statement.ConPhaiThu), Number(statement.TongPhaiThu) - Number(statement.DaThanhToan));
      }
      if (statements.length) {
        const detail = await read(`/api/b2b/statements/${encodeURIComponent(statements[0].MaBangKe)}`, pos);
        hasKeys(detail, ['statement', 'orders', 'orderItems', 'payments']);
        assert.equal(Number(detail.statement.DaThanhToan), detail.payments.reduce((sum, payment) => sum + Number(payment.SoTienThanhToan), 0));
      }
      const members = await read('/api/loyalty/customers?limit=200', pos);
      assert.ok(Array.isArray(members));
      for (const member of members) {
        hasKeys(member, ['HangThanhVien', 'DiemTichLuy']);
        assert.equal(member.HangThanhVien, Number(member.DiemTichLuy) >= 150 ? 'Vàng' : Number(member.DiemTichLuy) >= 50 ? 'Bạc' : 'Đồng');
      }
      console.log(`  Existing rows: ${statements.length} statements, ${members.length} member profiles`);
    });

    await step('Overdue clearance, storage and shipper reads', async () => {
      const overdue = await read('/api/overdue?limit=10', pos);
      hasKeys(overdue, ['items', 'summary']);
      assert.ok(Array.isArray(overdue.items));
      const storageSample = await pool.request().query('SELECT TOP (1) MaDonGiat FROM dbo.vw_GiaHanLuuKho ORDER BY ThoiDiemTao DESC');
      const orderId = storageSample.recordset[0]?.MaDonGiat || overdue.items[0]?.MaDonGiat || sample.MaDonGiat;
      const history = await read(`/api/overdue/${encodeURIComponent(orderId)}/history`, pos);
      hasKeys(history, ['order', 'contacts', 'extensions', 'clearanceItems']);
      assert.ok(Array.isArray(history.extensions));
      for (const extension of history.extensions) {
        hasKeys(extension, ['SoTuanTinhPhi', 'TuNgay', 'DenNgay']);
        const days = (Date.parse(extension.DenNgay.slice(0, 10)) - Date.parse(extension.TuNgay.slice(0, 10))) / 86400000;
        assert.equal(Number(extension.SoTuanTinhPhi), Math.ceil(days / 7));
      }
      const clearance = await read('/api/overdue/clearance', pos);
      hasKeys(clearance, ['items', 'summary']);
      assert.ok(Array.isArray(clearance.items));
      for (const item of clearance.items) {
        hasKeys(item, ['SoTienDoanhThuPhu', 'SoTienThu', 'SoTienBuPhiGiatCu']);
        if (item.MaDonTL) assert.equal(Number(item.SoTienDoanhThuPhu), Number(item.SoTienThu) - Number(item.SoTienBuPhiGiatCu));
      }
      const deliveries = await read('/api/deliveries', shipper);
      assert.ok(Array.isArray(deliveries));
      for (const item of deliveries) assert.equal(item.MaNhanVienGiaoHang, users.shipper01.user.MaNhanVien);
      const denied = await apiRequest('/api/finance/expenses', { token: shipper });
      assert.equal(denied.status, 403);
      console.log(`  Existing rows: ${history.extensions.length} storage extensions, ${clearance.items.length} clearance items`);
    });
    console.log(`[SUCCESS] ${passed} BCNF read API steps passed.`);
  } catch (err) {
    console.error('[FAILED]', err);
    console.error(serverLogs.slice(-6000));
    process.exitCode = 1;
  } finally {
    await stopServer(serverProc);
    await closePool();
  }
}

runBCNF().catch((err) => {
  console.error('[FAILED]', err.message);
  process.exitCode = 1;
});
