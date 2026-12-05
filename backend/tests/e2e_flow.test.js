import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '..');

const PORT = Number(process.env.E2E_PORT || 5000);
const BASE_URL = `http://127.0.0.1:${PORT}`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServerReady(url, serverProc, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (serverProc.exitCode !== null) {
      throw new Error(`Express server exited early with code ${serverProc.exitCode}`);
    }
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) {
        const body = await res.json();
        if (body?.success) return;
      }
    } catch {
      // Server not listening yet
    }
    await sleep(300);
  }
  throw new Error(`Timed out waiting for Express server at ${url}`);
}

async function apiRequest(endpoint, { method = 'GET', token = null, body = undefined } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }

  return { status: res.status, ok: res.ok, json };
}

async function stopServer(proc) {
  if (!proc || proc.exitCode !== null) return;
  proc.kill('SIGTERM');
  const deadline = Date.now() + 5000;
  while (proc.exitCode === null && Date.now() < deadline) {
    await sleep(100);
  }
  if (proc.exitCode === null) {
    proc.kill('SIGKILL');
    await sleep(200);
  }
}

async function runE2E() {
  console.log('==================================================================');
  console.log(' EVO LAUNDRY - END-TO-END INTEGRATION TEST (SQL <-> API)');
  console.log('==================================================================');

  let serverLogs = '';
  const serverProc = spawn(process.execPath, ['src/server.js'], {
    cwd: backendDir,
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  serverProc.stdout.on('data', (chunk) => {
    serverLogs += chunk.toString();
  });
  serverProc.stderr.on('data', (chunk) => {
    serverLogs += chunk.toString();
  });

  let passedCount = 0;
  const step = async (name, fn) => {
    await fn();
    passedCount += 1;
    console.log(`[PASS ${String(passedCount).padStart(2, '0')}] ${name}`);
  };

  try {
    await waitForServerReady(BASE_URL, serverProc);
    console.log(`-> Express server started on ${BASE_URL}\n`);

    // =========================================================================
    // ROLE 1: NHÂN VIÊN TẠI QUẦY (nvquay01 / 123456)
    // =========================================================================
    let posToken = '';
    let activeShiftId = '';
    let activeShiftCashBefore = 0;
    let maDonGiat = '';
    let maYeuCauGiaoNhan = '';
    let maDonCod = '';
    let maYeuCauCod = '';

    await step('1.1 POS (nvquay01) login & receive JWT', async () => {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { tenDangNhap: 'nvquay01', matKhau: '123456' },
      });
      assert.equal(res.status, 200, `Login failed: ${JSON.stringify(res.json)}`);
      assert.equal(res.json?.success, true);
      assert.ok(res.json?.data?.token, 'Missing JWT token');
      assert.equal(res.json?.data?.user?.VaiTro, 'Nhân viên tại quầy');
      posToken = res.json.data.token;
    });

    await step('1.2 POS fetches active open shift via GET /api/shifts/current', async () => {
      const res = await apiRequest('/api/shifts/current', { token: posToken });
      assert.equal(res.status, 200);
      assert.equal(res.json?.success, true);
      const openShifts = res.json.data;
      assert.ok(Array.isArray(openShifts));
      assert.equal(openShifts.length, 1, `Expected single open shift, got ${openShifts.length}`);
      activeShiftId = openShifts[0].MaCaLamViec;
      activeShiftCashBefore = Number(openShifts[0].DoanhThuTienMatTinhToan ?? 0);
      assert.equal(openShifts[0].TrangThaiChotCa, 'Đang mở ca');
    });

    await step('1.3 POS creates Kg order (DV_AQ_GIAT, SoLuong: 0) + delivery (PhiGiaoNhan = 20000)', async () => {
      const res = await apiRequest('/api/orders', {
        method: 'POST',
        token: posToken,
        body: {
          hoTenKhach: 'Trần Văn Kiểm Thử E2E',
          soDienThoaiKhach: '0919888777',
          diaChiKhach: 'Số 99 Hùng Vương, Phú Hội, TP. Huế',
          ghiChuDon: 'Đơn kiểm thử E2E tự động',
          chiTietDichVu: [{ MaDichVu: 'DV_AQ_GIAT', SoLuong: 0 }],
          yeuCauGiaoNhan: {
            loaiLuot: 'Giao trả tận nơi',
            diaChiLayGiao: 'Số 99 Hùng Vương, Phú Hội, TP. Huế',
            soDienThoaiNhan: '0919888777',
            maNhanVienShipper: 'NV004',
            thuHoTienDon: true,
            ghiChu: 'Giao giờ hành chính',
          },
        },
      });
      assert.equal(res.status, 201, `Create order failed: ${JSON.stringify(res.json)}`);
      assert.equal(res.json?.success, true);
      const order = res.json.data;
      assert.ok(order?.MaDonGiat, 'Missing MaDonGiat');
      maDonGiat = order.MaDonGiat;
      assert.equal(Number(order.TongTienDichVu), 0);
      assert.equal(Number(order.TongPhiGiaoNhan), 20000);
      assert.equal(Number(order.TongTienThanhToan), 20000);
      assert.equal(Boolean(order.ConChoCanKg), true);

      const detailRes = await apiRequest(`/api/orders/${maDonGiat}`, { token: posToken });
      assert.equal(detailRes.status, 200);
      assert.equal(detailRes.json.data.deliveries.length, 1);
      maYeuCauGiaoNhan = detailRes.json.data.deliveries[0].MaYeuCauGiaoNhan;
      assert.equal(Number(detailRes.json.data.deliveries[0].PhiGiaoNhan), 20000);
    });

    await step('1.4 POS payment before weighing Kg is blocked with HTTP 400', async () => {
      const res = await apiRequest(`/api/orders/${maDonGiat}/pay`, {
        method: 'POST',
        token: posToken,
        body: {
          phuongThucThanhToan: 'Tiền mặt',
          maCaLamViec: activeShiftId,
          traDoNgay: false,
        },
      });
      assert.equal(res.status, 400, `Expected 400 when paying unweighed order, got ${res.status}`);
      assert.equal(res.json?.success, false);
    });

    await step('1.5 POS updates weight to 2.0kg -> minimum floor 25,000đ + 20,000đ ship = 45,000đ', async () => {
      const weightRes = await apiRequest(`/api/orders/${maDonGiat}/weight`, {
        method: 'PATCH',
        token: posToken,
        body: { maDichVu: 'DV_AQ_GIAT', soLuong: 2.0 },
      });
      assert.equal(weightRes.status, 200, `Update weight failed: ${JSON.stringify(weightRes.json)}`);
      assert.equal(Number(weightRes.json.data.SoLuong), 2);
      assert.equal(Number(weightRes.json.data.ThanhTien), 25000);

      const detailRes = await apiRequest(`/api/orders/${maDonGiat}`, { token: posToken });
      assert.equal(detailRes.status, 200);
      const order = detailRes.json.data.order;
      assert.equal(Number(order.TongTienDichVu), 25000);
      assert.equal(Number(order.TongPhiGiaoNhan), 20000);
      assert.equal(Number(order.TongTienThanhToan), 45000);
      assert.equal(Boolean(order.ConChoCanKg), false);
    });

    await step('1.6 POS transitions order status to Chờ trả hàng', async () => {
      const res = await apiRequest(`/api/orders/${maDonGiat}/status`, {
        method: 'PATCH',
        token: posToken,
        body: { trangThaiMoi: 'Chờ trả hàng' },
      });
      assert.equal(res.status, 200, `Update status failed: ${JSON.stringify(res.json)}`);
      assert.equal(res.json.data.TrangThaiDon, 'Chờ trả hàng');
    });

    await step('1.7 POS pays order by Tiền mặt into active open shift', async () => {
      const res = await apiRequest(`/api/orders/${maDonGiat}/pay`, {
        method: 'POST',
        token: posToken,
        body: {
          phuongThucThanhToan: 'Tiền mặt',
          maCaLamViec: activeShiftId,
          traDoNgay: false,
        },
      });
      assert.equal(res.status, 200, `Payment failed: ${JSON.stringify(res.json)}`);
      const paidOrder = res.json.data;
      assert.equal(paidOrder.TrangThaiThanhToan, 'Đã thanh toán');
      assert.equal(paidOrder.PhuongThucThanhToan, 'Tiền mặt');
      assert.equal(paidOrder.MaCaLamViec, activeShiftId);
      assert.equal(Number(paidOrder.TongTienThanhToan), 45000);
    });

    await step('1.7b R2 & R10: Paid order blocks extra delivery fee (50144) and blocks cancellation (50124)', async () => {
      const addDelivRes = await apiRequest('/api/deliveries', {
        method: 'POST',
        token: posToken,
        body: {
          maDonGiat,
          loaiLuot: 'Giao trả tận nơi',
          diaChiLayGiao: 'Số 99 Hùng Vương, Phú Hội, TP. Huế',
          soDienThoaiNhan: '0919888777',
          thuHoTienDon: false,
        },
      });
      assert.equal(addDelivRes.status, 400, `Expected 400 when adding delivery to paid order, got ${addDelivRes.status}`);

      const cancelRes = await apiRequest(`/api/orders/${maDonGiat}/status`, {
        method: 'PATCH',
        token: posToken,
        body: { trangThaiMoi: 'Đã hủy' },
      });
      assert.equal(cancelRes.status, 400, `Expected 400 when cancelling paid order, got ${cancelRes.status}`);
    });

    let vt001Before = 0;
    await step('1.8 POS records usage of 1 unit of VT001 -> stock decreases from 8 to 7', async () => {
      const beforeRes = await apiRequest('/api/inventory/materials', { token: posToken });
      assert.equal(beforeRes.status, 200);
      const vt001Initial = beforeRes.json.data.find((m) => m.MaVatTu === 'VT001');
      assert.ok(vt001Initial, 'VT001 not found');
      vt001Before = Number(vt001Initial.SoLuongTon);
      assert.equal(vt001Before, 8);

      const usageRes = await apiRequest('/api/inventory/usage', {
        method: 'POST',
        token: posToken,
        body: { maVatTu: 'VT001', soLuongXuatDung: 1 },
      });
      assert.equal(usageRes.status, 201, `Usage failed: ${JSON.stringify(usageRes.json)}`);
      assert.equal(Number(usageRes.json.data.SoLuongTon), vt001Before - 1);
    });

    // =========================================================================
    // ROLE 2: NHÂN VIÊN GIAO HÀNG (shipper01 / 123456)
    // =========================================================================
    let shipperToken = '';

    await step('2.1 Shipper (shipper01) login & receive JWT', async () => {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { tenDangNhap: 'shipper01', matKhau: '123456' },
      });
      assert.equal(res.status, 200, `Shipper login failed: ${JSON.stringify(res.json)}`);
      assert.equal(res.json?.data?.user?.VaiTro, 'Nhân viên giao hàng');
      shipperToken = res.json.data.token;
    });

    await step('2.2 Shipper GET /api/deliveries confirms SoTienCanThuHo === 0 for paid order', async () => {
      const res = await apiRequest('/api/deliveries', { token: shipperToken });
      assert.equal(res.status, 200);
      const delivery = res.json.data.find((d) => d.MaYeuCauGiaoNhan === maYeuCauGiaoNhan);
      assert.ok(delivery, `Delivery ${maYeuCauGiaoNhan} not visible to shipper01`);
      assert.equal(delivery.MaDonGiat, maDonGiat);
      assert.equal(delivery.TrangThaiThanhToan, 'Đã thanh toán');
      assert.equal(Number(delivery.SoTienCanThuHo), 0, 'Paid order must have SoTienCanThuHo === 0');
    });

    await step('2.3 Shipper updates delivery status to Giao thành công', async () => {
      const res = await apiRequest(`/api/deliveries/${maYeuCauGiaoNhan}/status`, {
        method: 'PATCH',
        token: shipperToken,
        body: { trangThaiMoi: 'Giao thành công' },
      });
      assert.equal(res.status, 200, `Update delivery status failed: ${JSON.stringify(res.json)}`);
      assert.equal(res.json.data.TrangThaiGiaoNhan, 'Giao thành công');
    });

    await step('2.4 Shipper calling GET /api/admin/dashboard is blocked with HTTP 403', async () => {
      const res = await apiRequest('/api/admin/dashboard', { token: shipperToken });
      assert.equal(res.status, 403, `Expected 403 for shipper on admin route, got ${res.status}`);
      assert.equal(res.json?.success, false);
    });

    await step('2.5 R4 COD flow: unpaid COD order -> weigh syncs COD (71,000đ) -> shipper delivers -> POS settles COD into shift', async () => {
      const createCodRes = await apiRequest('/api/orders', {
        method: 'POST',
        token: posToken,
        body: {
          hoTenKhach: 'Lê Thị Thu Hộ COD',
          soDienThoaiKhach: '0905777888',
          diaChiKhach: '25 Bà Triệu, Xuân Phú, TP. Huế',
          ghiChuDon: 'Đơn E2E quy tiền COD vào ca',
          chiTietDichVu: [{ MaDichVu: 'DV_AQ_GS', SoLuong: 0 }],
          yeuCauGiaoNhan: {
            loaiLuot: 'Giao trả tận nơi',
            diaChiLayGiao: '25 Bà Triệu, Xuân Phú, TP. Huế',
            soDienThoaiNhan: '0905777888',
            maNhanVienShipper: 'NV004',
            thuHoTienDon: true,
          },
        },
      });
      assert.equal(createCodRes.status, 201, `Create COD order failed: ${JSON.stringify(createCodRes.json)}`);
      maDonCod = createCodRes.json.data.MaDonGiat;

      const weightCodRes = await apiRequest(`/api/orders/${maDonCod}/weight`, {
        method: 'PATCH',
        token: posToken,
        body: { maDichVu: 'DV_AQ_GS', soLuong: 3.0 }, // 3 * 17,000 = 51,000 + 20,000 ship = 71,000đ
      });
      assert.equal(weightCodRes.status, 200);

      const codDetailRes = await apiRequest(`/api/orders/${maDonCod}`, { token: posToken });
      assert.equal(codDetailRes.status, 200);
      maYeuCauCod = codDetailRes.json.data.deliveries[0].MaYeuCauGiaoNhan;
      assert.equal(Number(codDetailRes.json.data.deliveries[0].SoTienCanThuHo), 71000);

      // N2: Tạo lượt COD thứ hai cho cùng đơn phải bị chặn 400 (50149)
      const dupCodRes = await apiRequest('/api/deliveries', {
        method: 'POST',
        token: posToken,
        body: {
          maDonGiat: maDonCod,
          loaiLuot: 'Giao trả tận nơi',
          diaChiLayGiao: '25 Bà Triệu, Xuân Phú, TP. Huế',
          soDienThoaiNhan: '0905777888',
          thuHoTienDon: true,
        },
      });
      assert.equal(dupCodRes.status, 400, `Expected 400 when creating 2nd COD delivery, got ${dupCodRes.status}`);

      // Chuyển đơn sang Chờ trả hàng trước khi shipper giao & quy COD (N3)
      const readyRes = await apiRequest(`/api/orders/${maDonCod}/status`, {
        method: 'PATCH',
        token: posToken,
        body: { trangThaiMoi: 'Chờ trả hàng' },
      });
      assert.equal(readyRes.status, 200);

      const deliverRes = await apiRequest(`/api/deliveries/${maYeuCauCod}/status`, {
        method: 'PATCH',
        token: shipperToken,
        body: { trangThaiMoi: 'Giao thành công' },
      });
      assert.equal(deliverRes.status, 200);

      // N1: Thu tiền tại quầy khi COD đã giao chưa quy phải bị chặn 400 (50148)
      const bypassPayRes = await apiRequest(`/api/orders/${maDonCod}/pay`, {
        method: 'POST',
        token: posToken,
        body: {
          phuongThucThanhToan: 'Tiền mặt',
          maCaLamViec: activeShiftId,
          traDoNgay: false,
        },
      });
      assert.equal(bypassPayRes.status, 400, `Expected 400 when paying delivered COD order at counter, got ${bypassPayRes.status}`);

      const pendingRes = await apiRequest('/api/deliveries?pendingCod=1', { token: posToken });
      assert.equal(pendingRes.status, 200);
      assert.ok(
        pendingRes.json.data.some((d) => d.MaYeuCauGiaoNhan === maYeuCauCod && Number(d.SoTienCanThuHo) === 71000),
        'Pending COD list must include delivered unpaid COD item'
      );

      const settleRes = await apiRequest(`/api/deliveries/${maYeuCauCod}/settle-cod`, {
        method: 'POST',
        token: posToken,
        body: { maCaLamViec: activeShiftId, phuongThucThanhToan: 'Tiền mặt' },
      });
      assert.equal(settleRes.status, 200, `Settle COD failed: ${JSON.stringify(settleRes.json)}`);
      assert.equal(Number(settleRes.json.data.SoTienCanThuHo), 0);
      assert.equal(settleRes.json.data.TrangThaiThanhToan, 'Đã thanh toán');
    });

    // =========================================================================
    // ROLE 3: CHỦ TIỆM (chutiem / 123456)
    // =========================================================================
    let ownerToken = '';

    await step('3.1 Owner (chutiem) login & receive JWT', async () => {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { tenDangNhap: 'chutiem', matKhau: '123456' },
      });
      assert.equal(res.status, 200, `Owner login failed: ${JSON.stringify(res.json)}`);
      assert.equal(res.json?.data?.user?.VaiTro, 'Chủ tiệm');
      ownerToken = res.json.data.token;
    });

    await step('3.2 Owner GET /api/admin/dashboard returns valid KPIs', async () => {
      const res = await apiRequest('/api/admin/dashboard', { token: ownerToken });
      assert.equal(res.status, 200);
      const kpi = res.json.data;
      assert.ok(Number(kpi.DoanhThuHomNay) >= 45000);
      assert.ok(Number(kpi.SoDonDangXuLy) >= 1);
      assert.ok(Number(kpi.SoPhieuNhapChoDuyet) >= 1);
      assert.ok(Array.isArray(kpi.BaoCao14Ngay));
    });

    await step('3.3 Owner approves PN001 -> Trigger adds +10 units to VT001 (7 -> 17)', async () => {
      const approveRes = await apiRequest('/api/inventory/imports/PN001/approve', {
        method: 'POST',
        token: ownerToken,
      });
      assert.equal(approveRes.status, 200, `Approve PN001 failed: ${JSON.stringify(approveRes.json)}`);
      assert.equal(approveRes.json.data.TrangThaiDuyet, 'Đã duyệt');

      const materialsRes = await apiRequest('/api/inventory/materials', { token: ownerToken });
      assert.equal(materialsRes.status, 200);
      const vt001After = materialsRes.json.data.find((m) => m.MaVatTu === 'VT001');
      assert.equal(Number(vt001After.SoLuongTon), 17);
    });

    await step('3.4 Shift close validations (null cash, discrepancy reason, double close, reopen & reconcile)', async () => {
      const expectedCash = activeShiftCashBefore + 45000 + 71000;

      const nullRes = await apiRequest(`/api/shifts/${activeShiftId}/close`, {
        method: 'POST',
        token: posToken,
        body: { soTienThucNhan: null },
      });
      assert.equal(nullRes.status, 400, 'Expected 400 when closing shift with null cash');

      const noReasonRes = await apiRequest(`/api/shifts/${activeShiftId}/close`, {
        method: 'POST',
        token: posToken,
        body: { soTienThucNhan: expectedCash + 5000 },
      });
      assert.equal(noReasonRes.status, 400, 'Expected 400 when closing shift with discrepancy and no reason');

      const closeRes = await apiRequest(`/api/shifts/${activeShiftId}/close`, {
        method: 'POST',
        token: posToken,
        body: { soTienThucNhan: expectedCash },
      });
      assert.equal(closeRes.status, 200, `Close shift failed: ${JSON.stringify(closeRes.json)}`);
      assert.equal(closeRes.json.data.TrangThaiChotCa, 'Đã chốt ca');

      const recloseRes = await apiRequest(`/api/shifts/${activeShiftId}/close`, {
        method: 'POST',
        token: ownerToken,
        body: { soTienThucNhan: expectedCash },
      });
      assert.equal(recloseRes.status, 400, 'Expected 400 when re-closing closed shift');

      const reopenRes = await apiRequest(`/api/shifts/${activeShiftId}/reopen`, {
        method: 'POST',
        token: ownerToken,
        body: { lyDo: 'E2E kiểm thử mở lại ca' },
      });
      assert.equal(reopenRes.status, 200, `Reopen shift failed: ${JSON.stringify(reopenRes.json)}`);
      assert.equal(reopenRes.json.data.TrangThaiChotCa, 'Đang mở ca');

      const closeAgainRes = await apiRequest(`/api/shifts/${activeShiftId}/close`, {
        method: 'POST',
        token: posToken,
        body: { soTienThucNhan: expectedCash },
      });
      assert.equal(closeAgainRes.status, 200);

      const reconcileRes = await apiRequest(`/api/shifts/${activeShiftId}/reconcile`, {
        method: 'POST',
        token: ownerToken,
      });
      assert.equal(reconcileRes.status, 200, `Reconcile shift failed: ${JSON.stringify(reconcileRes.json)}`);
      assert.equal(reconcileRes.json.data.TrangThaiChotCa, 'Đã đối soát');

      const recloseReconciledRes = await apiRequest(`/api/shifts/${activeShiftId}/close`, {
        method: 'POST',
        token: ownerToken,
        body: { soTienThucNhan: expectedCash },
      });
      assert.equal(recloseReconciledRes.status, 400, 'Expected 400 when closing already reconciled shift');
    });

    await step('3.5 Owner checks GET /api/admin/audit-logs contains full trail', async () => {
      const res = await apiRequest('/api/admin/audit-logs', { token: ownerToken });
      assert.equal(res.status, 200);
      const logs = res.json.data;
      assert.ok(Array.isArray(logs) && logs.length > 0);

      const expectedTargets = [
        `DONGIATSAY:${maDonGiat}`,
        `CHITIETDONGIAT:${maDonGiat}-DV_AQ_GIAT`,
        `YEUCAUGIAONHAN:${maYeuCauGiaoNhan}`,
        'PHIEUNHAPVATTU:PN001',
        `CALAMVIEC:${activeShiftId}`,
      ];

      for (const target of expectedTargets) {
        const found = logs.some((l) => l.DoiTuongTacDong === target);
        assert.ok(found, `Missing audit log for target ${target}`);
      }

      const actionsForOrder = logs
        .filter((l) => l.DoiTuongTacDong === `DONGIATSAY:${maDonGiat}`)
        .map((l) => l.HanhDong);

      assert.ok(actionsForOrder.includes('Tạo đơn giặt sấy'), 'Missing audit: Tạo đơn giặt sấy');
      assert.ok(actionsForOrder.includes('Chuyển trạng thái đơn'), 'Missing audit: Chuyển trạng thái đơn');
      assert.ok(actionsForOrder.includes('Thanh toán đơn giặt'), 'Missing audit: Thanh toán đơn giặt');

      const hasMaterialUsageLog = logs.some(
        (l) => l.HanhDong === 'Ghi nhận sử dụng vật tư' && String(l.ChiTietThayDoi).includes('VT001')
      );
      assert.ok(hasMaterialUsageLog, 'Missing audit: Ghi nhận sử dụng vật tư (VT001)');
    });

    console.log(`\n[SUCCESS] All ${passedCount}/${passedCount} End-to-End integration steps PASSED 100%!`);
  } catch (err) {
    console.error('\n[FAILED] E2E integration test failed:', err);
    if (serverLogs) {
      console.error('\n--- Server Logs ---\n' + serverLogs);
    }
    process.exitCode = 1;
  } finally {
    await stopServer(serverProc);
    console.log('-> Express server process stopped cleanly.');
  }
}

runE2E();
