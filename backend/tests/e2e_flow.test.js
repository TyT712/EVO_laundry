import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '..');

const PORT = Number(process.env.E2E_PORT || 5055);
const TARGET_DB = process.env.E2E_DB_NAME || process.env.DB_NAME || 'EVO_Laundry_Test';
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
    env: {
      ...process.env,
      PORT: String(PORT),
      DB_NAME: TARGET_DB,
    },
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

    await step('1.7b R2 & R10: Paid order blocks extra delivery fee (409/50144) and blocks cancellation (409/50124)', async () => {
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
      assert.equal(addDelivRes.status, 409, `Expected 409 when adding delivery to paid order, got ${addDelivRes.status}`);

      const cancelRes = await apiRequest(`/api/orders/${maDonGiat}/status`, {
        method: 'PATCH',
        token: posToken,
        body: { trangThaiMoi: 'Đã hủy' },
      });
      assert.equal(cancelRes.status, 409, `Expected 409 when cancelling paid order, got ${cancelRes.status}`);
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

    await step('2.3 Shipper updates delivery status to Giao thành công (R03: prepaid order auto-marks Đã trả hàng)', async () => {
      const res = await apiRequest(`/api/deliveries/${maYeuCauGiaoNhan}/status`, {
        method: 'PATCH',
        token: shipperToken,
        body: { trangThaiMoi: 'Giao thành công' },
      });
      assert.equal(res.status, 200, `Update delivery status failed: ${JSON.stringify(res.json)}`);
      assert.equal(res.json.data.TrangThaiGiaoNhan, 'Giao thành công');

      const orderCheck = await apiRequest(`/api/orders/${maDonGiat}`, { token: posToken });
      assert.equal(orderCheck.status, 200);
      assert.equal(orderCheck.json.data.order.TrangThaiDon, 'Đã trả hàng');
      assert.ok(orderCheck.json.data.order.ThoiDiemTraDo, 'Prepaid delivered order must set ThoiDiemTraDo');
    });

    await step('2.4 R06: Shipper blocked from /api/admin/dashboard & /api/services (403) and cannot access unassigned delivery', async () => {
      const adminRes = await apiRequest('/api/admin/dashboard', { token: shipperToken });
      assert.equal(adminRes.status, 403, `Expected 403 for shipper on admin route, got ${adminRes.status}`);

      const svcRes = await apiRequest('/api/services', { token: shipperToken });
      assert.equal(svcRes.status, 403, `Expected 403 for shipper on /api/services, got ${svcRes.status}`);

      const unassignedOrderRes = await apiRequest('/api/orders', {
        method: 'POST',
        token: posToken,
        body: {
          hoTenKhach: 'Khách Chưa Gán Shipper',
          soDienThoaiKhach: '0905222333',
          diaChiKhach: '10 Lê Lợi, TP. Huế',
          chiTietDichVu: [{ MaDichVu: 'DV_LH_SOMI', SoLuong: 1 }],
          yeuCauGiaoNhan: {
            loaiLuot: 'Lấy đồ tận nơi',
            diaChiLayGiao: '10 Lê Lợi, TP. Huế',
            soDienThoaiNhan: '0905222333',
            maNhanVienShipper: null,
            thuHoTienDon: false,
          },
        },
      });
      assert.equal(unassignedOrderRes.status, 201);
      const unDetail = await apiRequest(`/api/orders/${unassignedOrderRes.json.data.MaDonGiat}`, { token: posToken });
      const unassignedYc = unDetail.json.data.deliveries[0].MaYeuCauGiaoNhan;

      const shipperList = await apiRequest('/api/deliveries', { token: shipperToken });
      assert.equal(shipperList.status, 200);
      assert.equal(
        shipperList.json.data.some((d) => d.MaYeuCauGiaoNhan === unassignedYc),
        false,
        'Shipper must NOT see unassigned deliveries'
      );

      const claimRes = await apiRequest(`/api/deliveries/${unassignedYc}/status`, {
        method: 'PATCH',
        token: shipperToken,
        body: { trangThaiMoi: 'Đã lấy đồ' },
      });
      assert.equal(claimRes.status, 403, `Expected 403 when shipper updates unassigned delivery, got ${claimRes.status}`);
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
      assert.equal(dupCodRes.status, 409, `Expected 409 when creating 2nd COD delivery, got ${dupCodRes.status}`);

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
      assert.equal(bypassPayRes.status, 409, `Expected 409 when paying delivered COD order at counter, got ${bypassPayRes.status}`);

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

    await step('V006 service groups determine unit when creating a service', async () => {
      const groups = await apiRequest('/api/services/groups', { token: ownerToken });
      assert.equal(groups.status, 200);
      assert.equal(groups.json.data.length, 3);
      const created = await apiRequest('/api/services', {
        method: 'POST', token: ownerToken,
        body: { nhomDichVu: 'Áo quần', tenDichVu: 'Giặt kiểm thử danh mục Huế', donGiaNiemYet: 7000, mucGiaToiThieu: 25000 },
      });
      assert.equal(created.status, 201, JSON.stringify(created.json));
      assert.equal(created.json.data.DonViTinh, 'Kg');
      const mismatch = await apiRequest('/api/services', {
        method: 'POST', token: ownerToken,
        body: { nhomDichVu: 'Áo quần', donViTinh: 'Chiếc', tenDichVu: 'Sai đơn vị', donGiaNiemYet: 7000 },
      });
      assert.equal(mismatch.status, 400);
      assert.equal(mismatch.json.code, 'INVALID_SERVICE_GROUP');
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
      assert.equal(recloseRes.status, 409, 'Expected 409 when re-closing closed shift');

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
      assert.equal(recloseReconciledRes.status, 409, 'Expected 409 when closing already reconciled shift');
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

    // =========================================================================
    // REGRESSION SUITE: PROJECT_REVIEW (R01, R02, R04, R05, R07, R09, R12)
    // =========================================================================
    await step('4.1 R01: Changing floor price versions DICHVU & preserves historical order total', async () => {
      const priceRes = await apiRequest('/api/services/DV_AQ_GIAT/price', {
        method: 'PUT',
        token: ownerToken,
        body: { donGiaMoi: 8000, mucGiaToiThieuMoi: 32000 },
      });
      assert.equal(priceRes.status, 200, `Update price failed: ${JSON.stringify(priceRes.json)}`);
      assert.equal(Boolean(priceRes.json.data.DaTaoPhienBanMoi), true);
      const newSvcCode = priceRes.json.data.MaDichVu;
      assert.notEqual(newSvcCode, 'DV_AQ_GIAT');

      // Đơn cũ maDonGiat vẫn giữ đúng 45.000đ (25k sàn cũ + 20k ship)
      const oldOrderRes = await apiRequest(`/api/orders/${maDonGiat}`, { token: posToken });
      assert.equal(Number(oldOrderRes.json.data.order.TongTienThanhToan), 45000);

      // Đơn mới dùng phiên bản mới áp giá sàn 32.000đ
      const newOrderRes = await apiRequest('/api/orders', {
        method: 'POST',
        token: posToken,
        body: {
          hoTenKhach: 'Khách Giá Mới R01',
          soDienThoaiKhach: '0905111222',
          chiTietDichVu: [{ MaDichVu: newSvcCode, SoLuong: 2 }],
        },
      });
      assert.equal(newOrderRes.status, 201);
      assert.equal(Number(newOrderRes.json.data.TongTienThanhToan), 32000);
    });

    await step('4.2 R02 & R07 & R12: Atomic 2-leg rollback, idempotent retry, strict date/boolean/decimal validation', async () => {
      // Invalid date rejected (400), NOT defaulted to tomorrow
      const badDateRes = await apiRequest('/api/orders', {
        method: 'POST',
        token: posToken,
        body: {
          hoTenKhach: 'Khách Sai Ngày',
          thoiGianHenTra: 'khong-phai-ngay',
          chiTietDichVu: [{ MaDichVu: 'DV_LH_SOMI', SoLuong: 1 }],
        },
      });
      assert.equal(badDateRes.status, 400);

      // Decimal Chiếc rejected (400)
      const badPieceRes = await apiRequest('/api/orders', {
        method: 'POST',
        token: posToken,
        body: {
          hoTenKhach: 'Khách Chiếc Lẻ',
          chiTietDichVu: [{ MaDichVu: 'DV_LH_SOMI', SoLuong: 1.5 }],
        },
      });
      assert.equal(badPieceRes.status, 400);

      // Atomic 2-leg rollback when leg 2 has invalid shipper
      const rollbackCode = `DG_RB_${Date.now().toString().slice(-8)}`;
      const rbRes = await apiRequest('/api/orders', {
        method: 'POST',
        token: posToken,
        body: {
          maDonGiat: rollbackCode,
          hoTenKhach: 'Khách Rollback API',
          soDienThoaiKhach: '0905333444',
          diaChiKhach: '50 Hùng Vương, TP. Huế',
          chiTietDichVu: [{ MaDichVu: 'DV_LH_SOMI', SoLuong: 2 }],
          yeuCauGiaoNhan: [
            {
              loaiLuot: 'Lấy đồ tận nơi',
              diaChiLayGiao: '50 Hùng Vương, TP. Huế',
              soDienThoaiNhan: '0905333444',
              maNhanVienShipper: 'NV004',
              thuHoTienDon: false,
            },
            {
              loaiLuot: 'Giao trả tận nơi',
              diaChiLayGiao: '50 Hùng Vương, TP. Huế',
              soDienThoaiNhan: '0905333444',
              maNhanVienShipper: 'NV_BAD_999',
              thuHoTienDon: true,
            },
          ],
        },
      });
      assert.equal(rbRes.status, 400);
      const checkGone = await apiRequest(`/api/orders/${rollbackCode}`, { token: posToken });
      assert.equal(checkGone.status, 404, 'Rolled-back order must NOT exist in DB');

      // Idempotent retry returns exact same order without duplicating
      const idempCode = `DG_ID_${Date.now().toString().slice(-8)}`;
      const idempBody = {
        maDonGiat: idempCode,
        idempotent: true,
        hoTenKhach: 'Khách Idempotent R02',
        soDienThoaiKhach: '0905444555',
        diaChiKhach: '60 Nguyễn Huệ, TP. Huế',
        chiTietDichVu: [{ MaDichVu: 'DV_LH_SOMI', SoLuong: 2 }],
        yeuCauGiaoNhan: [
          {
            loaiLuot: 'Lấy đồ tận nơi',
            diaChiLayGiao: '60 Nguyễn Huệ, TP. Huế',
            soDienThoaiNhan: '0905444555',
            maNhanVienShipper: 'NV004',
            thuHoTienDon: false,
          },
          {
            loaiLuot: 'Giao trả tận nơi',
            diaChiLayGiao: '60 Nguyễn Huệ, TP. Huế',
            soDienThoaiNhan: '0905444555',
            maNhanVienShipper: 'NV004',
            thuHoTienDon: true,
          },
        ],
      };
      const firstCreate = await apiRequest('/api/orders', { method: 'POST', token: posToken, body: idempBody });
      assert.equal(firstCreate.status, 201);
      const secondCreate = await apiRequest('/api/orders', { method: 'POST', token: posToken, body: idempBody });
      assert.equal(secondCreate.status, 201);
      assert.equal(secondCreate.json.data.MaDonGiat, idempCode);
      const idempDetail = await apiRequest(`/api/orders/${idempCode}`, { token: posToken });
      assert.equal(idempDetail.json.data.deliveries.length, 2);
      assert.equal(Number(idempDetail.json.data.order.TongPhiGiaoNhan), 40000);

      // Same maDonGiat + idempotent: true but DIFFERENT payload must fail with 409 Conflict (SQL_50108)
      const conflictCreate = await apiRequest('/api/orders', {
        method: 'POST',
        token: posToken,
        body: {
          ...idempBody,
          chiTietDichVu: [{ MaDichVu: 'DV_LH_SOMI', SoLuong: 5 }],
        },
      });
      assert.equal(
        conflictCreate.status,
        409,
        `Reusing maDonGiat with different payload must return 409, got ${conflictCreate.status}: ${JSON.stringify(conflictCreate.json)}`
      );
      assert.equal(conflictCreate.json.code, 'SQL_50108');
    });

    await step('4.3 R04 & R12: Parallel cancel vs pay race yields exactly 1 winner & "false" boolean is respected', async () => {
      // Mở ca tối để có ca mở cho test thanh toán song song
      const openNight = await apiRequest('/api/shifts/open', {
        method: 'POST',
        token: posToken,
        body: { maCa: 'CA_TOI', xacNhanNgoaiKhungGio: true },
      });
      assert.equal(openNight.status, 201, `Open CA_TOI failed: ${JSON.stringify(openNight.json)}`);
      const nightShiftId = openNight.json.data.MaCaLamViec;

      // Verify boolean "false" string on payOrder does NOT return order
      const boolOrderRes = await apiRequest('/api/orders', {
        method: 'POST',
        token: posToken,
        body: {
          hoTenKhach: 'Khách Boolean R12',
          chiTietDichVu: [{ MaDichVu: 'DV_LH_PHONG', SoLuong: 1 }],
        },
      });
      assert.equal(boolOrderRes.status, 201);
      const payBoolRes = await apiRequest(`/api/orders/${boolOrderRes.json.data.MaDonGiat}/pay`, {
        method: 'POST',
        token: posToken,
        body: { phuongThucThanhToan: 'Tiền mặt', maCaLamViec: nightShiftId, traDoNgay: 'false' },
      });
      assert.equal(payBoolRes.status, 200);
      assert.notEqual(payBoolRes.json.data.TrangThaiDon, 'Đã trả hàng', '"false" must NOT coerce to true');

      // Parallel cancel vs pay race
      const raceOrderRes = await apiRequest('/api/orders', {
        method: 'POST',
        token: posToken,
        body: {
          hoTenKhach: 'Khách Race R04',
          chiTietDichVu: [{ MaDichVu: 'DV_LH_SOMI', SoLuong: 2 }],
        },
      });
      assert.equal(raceOrderRes.status, 201);
      const raceId = raceOrderRes.json.data.MaDonGiat;

      const [cancelOut, payOut] = await Promise.all([
        apiRequest(`/api/orders/${raceId}/status`, {
          method: 'PATCH',
          token: posToken,
          body: { trangThaiMoi: 'Đã hủy' },
        }),
        apiRequest(`/api/orders/${raceId}/pay`, {
          method: 'POST',
          token: posToken,
          body: { phuongThucThanhToan: 'Tiền mặt', maCaLamViec: nightShiftId, traDoNgay: false },
        }),
      ]);

      const successes = [cancelOut, payOut].filter((r) => r.status === 200).length;
      const conflicts = [cancelOut, payOut].filter((r) => r.status === 409).length;
      assert.equal(successes, 1, `Expected exactly 1 winner in cancel/pay race, got cancel=${cancelOut.status}, pay=${payOut.status}`);
      assert.equal(conflicts, 1, `Expected exactly 1 409 conflict in cancel/pay race, got cancel=${cancelOut.status}, pay=${payOut.status}`);
    });

    await step('4.4 R05: Locking a logged-in staff account immediately revokes existing JWT on read & write routes', async () => {
      const loginNv2 = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { tenDangNhap: 'nvquay02', matKhau: '123456' },
      });
      assert.equal(loginNv2.status, 200);
      const nv2Token = loginNv2.json.data.token;

      // Before lock: token works
      const beforeRead = await apiRequest('/api/services', { token: nv2Token });
      assert.equal(beforeRead.status, 200);

      // Owner locks NV003 (nvquay02)
      const lockRes = await apiRequest('/api/admin/staff/NV003/status', {
        method: 'PATCH',
        token: ownerToken,
        body: { trangThaiLamViec: 'Đã nghỉ/Khóa' },
      });
      assert.equal(lockRes.status, 200);

      // After lock: existing JWT is immediately rejected with 401 on BOTH read and write routes
      const afterRead = await apiRequest('/api/services', { token: nv2Token });
      assert.equal(afterRead.status, 401, `Expected 401 on read after account lock, got ${afterRead.status}`);
      assert.equal(afterRead.json?.code, 'ACCOUNT_LOCKED');

      const afterWrite = await apiRequest('/api/orders', {
        method: 'POST',
        token: nv2Token,
        body: {
          hoTenKhach: 'Không được phép',
          chiTietDichVu: [{ MaDichVu: 'DV_LH_SOMI', SoLuong: 1 }],
        },
      });
      assert.equal(afterWrite.status, 401, `Expected 401 on write after account lock, got ${afterWrite.status}`);
    });

    await step('4.5 R09: Concurrent material usage deduction serializes safely without negative stock', async () => {
      const matsRes = await apiRequest('/api/inventory/materials', { token: posToken });
      const vt005 = matsRes.json.data.find((m) => m.MaVatTu === 'VT005');
      const currentStock = Number(vt005?.SoLuongTon ?? 0);
      assert.ok(vt005 && currentStock > 0, `Expected positive VT005 stock, got ${vt005?.SoLuongTon}`);

      const [u1, u2] = await Promise.all([
        apiRequest('/api/inventory/usage', {
          method: 'POST',
          token: posToken,
          body: { maVatTu: 'VT005', soLuongXuatDung: currentStock },
        }),
        apiRequest('/api/inventory/usage', {
          method: 'POST',
          token: posToken,
          body: { maVatTu: 'VT005', soLuongXuatDung: currentStock },
        }),
      ]);

      const okCount = [u1, u2].filter((r) => r.status === 201).length;
      const errCount = [u1, u2].filter((r) => r.status === 400 && r.json?.code === 'SQL_50020').length;
      assert.equal(okCount, 1, `Expected 1 success in stock race, got u1=${u1.status}, u2=${u2.status}`);
      assert.equal(errCount, 1, `Expected 1 SQL_50020 error in stock race, got u1=${JSON.stringify(u1.json)}, u2=${JSON.stringify(u2.json)}`);

      const afterRes = await apiRequest('/api/inventory/materials', { token: posToken });
      const vt005After = afterRes.json.data.find((m) => m.MaVatTu === 'VT005');
      assert.equal(Number(vt005After.SoLuongTon), 0, 'VT005 stock must be exactly 0, never negative');
    });

    await step('4.6 R11 & R12: Hue +07:00 date serialization, async gzip + Vary header preservation, CORS & unexpected error safety', async () => {
      const gzipRes = await fetch(`${BASE_URL}/api/admin/reports/daily`, {
        headers: {
          Authorization: `Bearer ${ownerToken}`,
          Origin: 'http://localhost:5173',
          'Accept-Encoding': 'gzip',
        },
      });
      assert.equal(gzipRes.status, 200);
      const vary = String(gzipRes.headers.get('vary') || '');
      assert.ok(vary.toLowerCase().includes('origin'), `Vary header must preserve Origin, got: ${vary}`);
      assert.ok(
        vary.toLowerCase().includes('accept-encoding'),
        `Vary header must include Accept-Encoding, got: ${vary}`
      );
      const reportJson = await gzipRes.json();
      assert.equal(reportJson.success, true);
      assert.ok(reportJson.data.length > 0);
      assert.ok(
        String(reportJson.data[0].NgayBaoCao).endsWith('+07:00'),
        `Dates must serialize with Hue +07:00 offset, got: ${reportJson.data[0].NgayBaoCao}`
      );
    });

    await step('4.7 P2 Shipper paging: 1 old pending delivery stays visible alongside 305 newer completed deliveries', async () => {
      // Dùng chính pool của SQL để chèn nhanh 1 chuyến cũ đang chờ + 305 chuyến mới đã hoàn thành cho NV006 (shipper02)
      process.env.DB_NAME = TARGET_DB;
      const { getPool, closePool } = await import('../src/config/db.js');
      const pool = await getPool();
      try {
        const dbCheck = await pool.request().query('SELECT DB_NAME() AS DbName');
        assert.equal(
          dbCheck.recordset?.[0]?.DbName,
          TARGET_DB,
          `Refusing to seed 306 test rows into unexpected DB: ${dbCheck.recordset?.[0]?.DbName}`
        );
        await pool.request().query(`
          DECLARE @kh VARCHAR(20) = (SELECT TOP 1 MaKhachHang FROM dbo.KHACHHANG ORDER BY MaKhachHang);
          DECLARE @i INT = 1;
          INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, TrangThaiDon, TrangThaiThanhToan, MaKhachHang, MaNhanVien)
          VALUES ('DG_P2_OLD', '2026-01-05T08:00:00', '2026-01-06T18:00:00', N'Chờ trả hàng', N'Chưa thanh toán', @kh, 'NV002');
          INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung)
          VALUES ('DG_P2_OLD', 'DV_LH_SOMI', 1, 15000);
          INSERT INTO dbo.YEUCAUGIAONHAN (MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan, ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan, ThoiDiemCapNhat, MaDonGiat, MaNhanVien)
          VALUES ('YC_P2_OLD', N'Giao trả tận nơi', N'10 Lê Lợi, TP. Huế', '0905000999', '2026-01-06T18:00:00', 20000, 35000, N'Chờ giao trả', '2026-01-05T08:05:00', 'DG_P2_OLD', 'NV006');

          WHILE @i <= 305
          BEGIN
            DECLARE @dg VARCHAR(20) = CONCAT('DG_P2D_', RIGHT('000' + CAST(@i AS VARCHAR(4)), 3));
            DECLARE @yc VARCHAR(20) = CONCAT('YC_P2D_', RIGHT('000' + CAST(@i AS VARCHAR(4)), 3));
            INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, TrangThaiDon, TrangThaiThanhToan, MaKhachHang, MaNhanVien)
            VALUES (@dg, DATEADD(MINUTE, @i, '2026-12-01T08:00:00'), DATEADD(MINUTE, @i + 60, '2026-12-01T08:00:00'), N'Chờ trả hàng', N'Chưa thanh toán', @kh, 'NV002');
            INSERT INTO dbo.YEUCAUGIAONHAN (MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan, ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan, ThoiDiemCapNhat, MaDonGiat, MaNhanVien)
            VALUES (@yc, N'Giao trả tận nơi', N'12 Hùng Vương, TP. Huế', '0905000998', DATEADD(MINUTE, @i + 60, '2026-12-01T08:00:00'), 20000, 0, N'Giao thành công', DATEADD(MINUTE, @i + 90, '2026-12-01T08:00:00'), @dg, 'NV006');
            SET @i += 1;
          END;
        `);
      } finally {
        await closePool();
      }

      const loginS2 = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { tenDangNhap: 'shipper02', matKhau: '123456' },
      });
      assert.equal(loginS2.status, 200);
      const s2Token = loginS2.json.data.token;

      const pendingPage = await apiRequest('/api/deliveries?paged=1&group=pending&page=1&limit=25', {
        token: s2Token,
      });
      assert.equal(pendingPage.status, 200);
      assert.ok(
        pendingPage.json.data.items.some((d) => d.MaYeuCauGiaoNhan === 'YC_P2_OLD'),
        'Old pending delivery YC_P2_OLD must NOT be hidden by 305 newer completed deliveries!'
      );
      assert.ok(pendingPage.json.data.counts.pending >= 1);
      assert.ok(pendingPage.json.data.counts.done >= 305);

      const donePage1 = await apiRequest('/api/deliveries?paged=1&group=done&page=1&limit=25', {
        token: s2Token,
      });
      assert.equal(donePage1.status, 200);
      assert.equal(donePage1.json.data.items.length, 25);
      assert.equal(donePage1.json.data.hasMore, true);

      const donePage2 = await apiRequest('/api/deliveries?paged=1&group=done&page=2&limit=25', {
        token: s2Token,
      });
      assert.equal(donePage2.status, 200);
      assert.equal(donePage2.json.data.items.length, 25);
      assert.equal(donePage2.json.data.hasMore, true);
      const page1Ids = new Set(donePage1.json.data.items.map((d) => d.MaYeuCauGiaoNhan));
      assert.equal(
        donePage2.json.data.items.some((d) => page1Ids.has(d.MaYeuCauGiaoNhan)),
        false,
        'Done page 2 must not duplicate items from page 1'
      );
    });

    await step('5.1 v2 Phase 1: Storage extension, 3-day contact gate (50281), 2hand batch & concurrent sale race (50286)', async () => {
      // RBAC: Shipper bị chặn /api/overdue; POS bị chặn lập đợt xử lý
      const shipperBlocked = await apiRequest('/api/overdue', { token: shipperToken });
      assert.equal(shipperBlocked.status, 403, 'Shipper must be blocked from /api/overdue');

      const posBatchBlocked = await apiRequest('/api/overdue/batches', {
        method: 'POST',
        token: posToken,
        body: {
          items: [
            {
              maDonGiat: 'DG0004',
              hinhThucXuLy: 'Bán thanh lý 2hand',
              tenMoTaMonDo: 'Áo khoác gió xanh',
              giaNiemYetTL: 50000,
            },
          ],
        },
      });
      assert.equal(posBatchBlocked.status, 403, 'POS staff must NOT be allowed to create disposal batch');

      // Kiểm tra danh sách quá hạn >= 1 năm có DG0004 chưa mở khóa
      const over1yRes = await apiRequest('/api/overdue?milestone=1y', { token: ownerToken });
      assert.equal(over1yRes.status, 200);
      const dg0004 = over1yRes.json.data.items.find((o) => o.MaDonGiat === 'DG0004');
      assert.ok(dg0004, 'DG0004 (>= 365 days) must exist in /api/overdue?milestone=1y');
      assert.equal(Boolean(dg0004.DuDieuKienXuLy), false, 'DG0004 must be LOCKED before 3 distinct contact days');
      assert.ok(Number(dg0004.PhiLuuKhoDuKien) > 0, 'DG0004 expected storage fee must be > 0');

      // Chủ tiệm cố đưa DG0004 vào đợt xử lý khi mới 0 lần liên hệ -> bị chặn SQL_50281
      const blockedBefore3 = await apiRequest('/api/overdue/batches', {
        method: 'POST',
        token: ownerToken,
        body: {
          items: [
            {
              maDonGiat: 'DG0004',
              hinhThucXuLy: 'Bán thanh lý 2hand',
              tenMoTaMonDo: 'Áo khoác gió tồn kho DG0004',
              phanLoaiDo: 'Áo khoác',
              giaNiemYetTL: 50000,
            },
          ],
        },
      });
      assert.equal(blockedBefore3.status, 400);
      assert.equal(blockedBefore3.json.code, 'SQL_50281');

      // Ghi nhận 2 lần liên hệ ở 2 ngày khác nhau -> vẫn bị chặn 50281
      const c1 = await apiRequest('/api/overdue/DG0004/contacts', {
        method: 'POST',
        token: posToken,
        body: {
          kenhLienHe: 'Gọi điện',
          ketQuaLienHe: 'Không nghe máy',
          ghiChu: 'Lần 1 nhắc lấy đồ quá hạn',
          thoiDiemLienHe: '2026-10-01T09:00:00',
        },
      });
      assert.equal(c1.status, 201);
      const c2 = await apiRequest('/api/overdue/DG0004/contacts', {
        method: 'POST',
        token: posToken,
        body: {
          kenhLienHe: 'Zalo',
          ketQuaLienHe: 'Không nghe máy',
          ghiChu: 'Lần 2 nhắn Zalo đính kèm phiếu',
          thoiDiemLienHe: '2026-11-01T10:30:00',
        },
      });
      assert.equal(c2.status, 201);

      const stillBlockedAt2 = await apiRequest('/api/overdue/batches', {
        method: 'POST',
        token: ownerToken,
        body: {
          items: [
            {
              maDonGiat: 'DG0004',
              hinhThucXuLy: 'Bán thanh lý 2hand',
              tenMoTaMonDo: 'Áo khoác gió tồn kho DG0004',
              phanLoaiDo: 'Áo khoác',
              giaNiemYetTL: 50000,
            },
          ],
        },
      });
      assert.equal(stillBlockedAt2.status, 400);
      assert.equal(stillBlockedAt2.json.code, 'SQL_50281');

      // Ghi nhận lần thứ 3 ở ngày thứ 3 -> mở khóa DuDieuKienXuLy = true
      const c3 = await apiRequest('/api/overdue/DG0004/contacts', {
        method: 'POST',
        token: ownerToken,
        body: {
          kenhLienHe: 'SMS',
          ketQuaLienHe: 'Thuê bao/Sai số',
          ghiChu: 'Lần 3 thông báo chót trước khi thanh lý',
          thoiDiemLienHe: '2026-12-01T14:00:00',
        },
      });
      assert.equal(c3.status, 201);

      const histAfter3 = await apiRequest('/api/overdue/DG0004/history', { token: ownerToken });
      assert.equal(histAfter3.status, 200);
      assert.equal(histAfter3.json.data.contacts.length, 3);
      assert.equal(Boolean(histAfter3.json.data.order.DuDieuKienXuLy), true, 'DG0004 must unlock after 3 distinct contact days');

      // Lấy ca đang mở hiện tại (CA_TOI từ bước 4.3)
      const shiftRes = await apiRequest('/api/shifts/current', { token: posToken });
      const activeOpenShift = Array.isArray(shiftRes.json.data)
        ? shiftRes.json.data[0]
        : shiftRes.json.data;
      assert.ok(activeOpenShift?.MaCaLamViec, 'Active open shift is required for Phase 1 cash tests');
      const shiftCashBefore = Number(activeOpenShift.DoanhThuTienMatTinhToan || 0);

      // Test gia hạn lưu kho 30 ngày cho DG0007 bằng tiền mặt -> cộng vào két ca
      const extRes = await apiRequest('/api/overdue/DG0007/extensions', {
        method: 'POST',
        token: posToken,
        body: {
          soNgayGiaHan: 30,
          phiLuuKho: 25000,
          phuongThucThanhToan: 'Tiền mặt',
          kenhYeuCau: 'Tại quầy',
          maCaLamViec: activeOpenShift.MaCaLamViec,
          ghiChu: 'Khách công tác Đà Nẵng xin giữ thêm 30 ngày',
        },
      });
      assert.equal(extRes.status, 201, `Storage extension failed: ${JSON.stringify(extRes.json)}`);

      // Chủ tiệm lập & duyệt đợt xử lý đưa DG0004 lên Kệ 2hand giá 50.000đ
      const batchRes = await apiRequest('/api/overdue/batches', {
        method: 'POST',
        token: ownerToken,
        body: {
          ghiChu: 'Đợt xử lý đồ tồn tháng 12/2026',
          items: [
            {
              maDonGiat: 'DG0004',
              hinhThucXuLy: 'Bán thanh lý 2hand',
              tenMoTaMonDo: 'Áo khoác gió xanh DG0004 (sạch đẹp)',
              phanLoaiDo: 'Áo khoác',
              giaNiemYetTL: 50000,
            },
          ],
        },
      });
      assert.equal(batchRes.status, 201, `Create batch failed: ${JSON.stringify(batchRes.json)}`);
      const maDotXuLy = batchRes.json.data.maDotXuLy;
      const maSanPhamTL = batchRes.json.data.items[0].MaSanPhamTL;
      assert.equal(batchRes.json.data.items[0].TrangThaiBan, 'Chờ duyệt');

      const approveBatchRes = await apiRequest(`/api/overdue/batches/${encodeURIComponent(maDotXuLy)}`, {
        method: 'PATCH',
        token: ownerToken,
        body: { trangThaiMoi: 'Đã duyệt' },
      });
      assert.equal(approveBatchRes.status, 200);
      assert.equal(approveBatchRes.json.data[0].TrangThaiBan, 'Đang bán');

      // Race-condition bán trùng cùng 1 món 2hand đồng thời -> đúng 1 giao dịch 201 và 1 giao dịch 409 (SQL_50286)
      const [saleA, saleB] = await Promise.all([
        apiRequest(`/api/overdue/clearance/${encodeURIComponent(maSanPhamTL)}/sell`, {
          method: 'POST',
          token: posToken,
          body: {
            soTienThu: 50000,
            phuongThucThanhToan: 'Tiền mặt',
            tenKhachMua: 'Khách mua 2hand A',
            maCaLamViec: activeOpenShift.MaCaLamViec,
          },
        }),
        apiRequest(`/api/overdue/clearance/${encodeURIComponent(maSanPhamTL)}/sell`, {
          method: 'POST',
          token: ownerToken,
          body: {
            soTienThu: 50000,
            phuongThucThanhToan: 'Tiền mặt',
            tenKhachMua: 'Khách mua 2hand B',
            maCaLamViec: activeOpenShift.MaCaLamViec,
          },
        }),
      ]);
      const statuses = [saleA.status, saleB.status].sort((a, b) => a - b);
      assert.deepEqual(
        statuses,
        [201, 409],
        `Concurrent 2hand sale must yield [201, 409], got ${JSON.stringify(statuses)}`
      );
      const winner = saleA.status === 201 ? saleA.json.data : saleB.json.data;
      const loser = saleA.status === 409 ? saleA.json : saleB.json;
      assert.equal(loser.code, 'SQL_50286');
      assert.equal(
        Number(winner.SoTienBuPhiGiatCu) + Number(winner.SoTienDoanhThuPhu),
        50000,
        'Offset old fee + extra revenue must equal total sale amount'
      );

      // Xác nhận két tiền mặt của ca đang mở đã cộng đúng +25.000đ (gia hạn) + 50.000đ (bán 2hand) = +75.000đ
      const shiftAfterRes = await apiRequest('/api/shifts/current', { token: posToken });
      const activeShiftAfter = Array.isArray(shiftAfterRes.json.data)
        ? shiftAfterRes.json.data[0]
        : shiftAfterRes.json.data;
      assert.equal(
        Number(activeShiftAfter.DoanhThuTienMatTinhToan),
        shiftCashBefore + 75000,
        'Shift cash book must include +25,000 storage extension + 50,000 2hand sale'
      );
    });

    await step('5.2 v2 Phase 2: Public Portal QR/OTP/Booking/Review + Wallet, Monthly Kg Package, Voucher & Auto Points', async () => {
      // 1. Public Portal: Đặt lịch lấy đồ online (không cần token nhân viên)
      const bookRes = await apiRequest('/api/portal/bookings', {
        method: 'POST',
        body: {
          hoTenKhach: 'Nguyễn Thảo Vy (Portal Hue)',
          soDienThoai: '0905777888',
          diaChiLayDo: '30 Bà Triệu, TP. Huế',
          nhomDichVuDuKien: 'Giặt sấy áo quần',
          ghiChu: 'Lấy giúp 1 túi đồ mùa đông',
        },
      });
      assert.equal(bookRes.status, 201, `Online booking failed: ${JSON.stringify(bookRes.json)}`);
      const maDatLich = bookRes.json.data.MaDatLich;

      // 2. POS xác nhận đặt lịch online -> tự tạo DONGIATSAY + YEUCAUGIAONHAN + MaTraCuu
      const confirmBook = await apiRequest(
        `/api/loyalty/bookings/${encodeURIComponent(maDatLich)}/process`,
        {
          method: 'POST',
          token: posToken,
          body: { hanhDong: 'Xác nhận', maNhanVienShipper: 'NV004' },
        }
      );
      assert.equal(confirmBook.status, 200, `Confirm booking failed: ${JSON.stringify(confirmBook.json)}`);
      const portalOrderId = confirmBook.json.data.MaDonGiat;
      const maTraCuu = confirmBook.json.data.MaTraCuu;
      assert.ok(portalOrderId && maTraCuu, 'Confirmed booking must return MaDonGiat and MaTraCuu');

      // 3. Public QR tracking: trả tiến độ đơn & ẨN SĐT gốc (masked)
      const trackRes = await apiRequest(`/api/portal/track/${encodeURIComponent(maTraCuu)}`);
      assert.equal(trackRes.status, 200);
      assert.equal(trackRes.json.data.order.MaDonGiat, portalOrderId);
      assert.ok(
        trackRes.json.data.order.SoDienThoaiChe.includes('***'),
        'Public QR tracking must mask customer phone'
      );
      assert.equal(trackRes.json.data.order.SoDienThoaiKhach, undefined);

      // 4. Customer OTP flow & anti-IDOR /api/portal/me
      const unauthMe = await apiRequest('/api/portal/me');
      assert.equal(unauthMe.status, 401);

      const otpReq = await apiRequest('/api/portal/otp/request', {
        method: 'POST',
        body: { soDienThoai: '0905777888' },
      });
      assert.equal(otpReq.status, 200);
      const demoOtp = otpReq.json.data.demoOtp;
      assert.match(demoOtp, /^\d{6}$/, 'Dev/test OTP request must return 6-digit demoOtp');

      const otpVerify = await apiRequest('/api/portal/otp/verify', {
        method: 'POST',
        body: { soDienThoai: '0905777888', otp: demoOtp },
      });
      assert.equal(otpVerify.status, 200);
      const custToken = otpVerify.json.data.token;
      const custId = otpVerify.json.data.customer.MaKhachHang;

      const meRes = await apiRequest('/api/portal/me', { token: custToken });
      assert.equal(meRes.status, 200);
      assert.equal(meRes.json.data.profile.MaKhachHang, custId);

      // 5. Nạp ví 400.000đ (Tiền mặt vào ca mở) + mua gói GOI_SV_25 (320.000đ) từ Ví thành viên -> còn 80.000đ ví & 25kg gói
      const shiftNowRes = await apiRequest('/api/shifts/current', { token: posToken });
      const openShift = Array.isArray(shiftNowRes.json.data)
        ? shiftNowRes.json.data[0]
        : shiftNowRes.json.data;

      const topUpRes = await apiRequest(`/api/loyalty/customers/${encodeURIComponent(custId)}/topup`, {
        method: 'POST',
        token: posToken,
        body: {
          soTienNap: 400000,
          phuongThucThanhToan: 'Tiền mặt',
          maCaLamViec: openShift.MaCaLamViec,
        },
      });
      assert.equal(topUpRes.status, 201);
      assert.equal(Number(topUpRes.json.data.SoDuVi), 400000);

      const subRes = await apiRequest(`/api/loyalty/customers/${encodeURIComponent(custId)}/subscribe`, {
        method: 'POST',
        token: posToken,
        body: {
          maGoi: 'GOI_SV_25',
          phuongThucThanhToan: 'Ví thành viên',
        },
      });
      assert.equal(subRes.status, 201);
      assert.equal(Number(subRes.json.data.SoKgConLai), 25);

      // 6. Cân đơn 5kg (DV_AQ_GS = 17.000đ/kg = 85.000đ + 20.000đ ship = 105.000đ), áp Voucher EVOCHAO15K (-15.000đ) + Khấu trừ Gói tháng (-85.000đ, 5kg) -> còn 5.000đ thanh toán bằng Ví thành viên!
      const weighRes = await apiRequest(`/api/orders/${encodeURIComponent(portalOrderId)}/weight`, {
        method: 'PATCH',
        token: posToken,
        body: { maDichVu: 'DV_AQ_GS', soLuong: 5 },
      });
      assert.equal(weighRes.status, 200);

      const voucherRes = await apiRequest(
        `/api/loyalty/orders/${encodeURIComponent(portalOrderId)}/apply-voucher`,
        {
          method: 'POST',
          token: posToken,
          body: { maCode: 'EVOCHAO15K' },
        }
      );
      assert.equal(voucherRes.status, 200, `Voucher failed: ${JSON.stringify(voucherRes.json)}`);
      assert.equal(Number(voucherRes.json.data.SoTienGiamKhuyenMai), 15000);

      const pkgDeductRes = await apiRequest(
        `/api/loyalty/orders/${encodeURIComponent(portalOrderId)}/apply-package`,
        {
          method: 'POST',
          token: posToken,
          body: {},
        }
      );
      assert.equal(pkgDeductRes.status, 200, `Package deduct failed: ${JSON.stringify(pkgDeductRes.json)}`);
      assert.equal(Number(pkgDeductRes.json.data.SoTienGiamTuGoi), 85000);
      assert.equal(Number(pkgDeductRes.json.data.TongTienThanhToan), 5000);

      // Thanh toán phần còn lại (5.000đ) bằng Ví thành viên (80.000đ -> 75.000đ)
      const walletPay = await apiRequest(`/api/orders/${encodeURIComponent(portalOrderId)}/pay`, {
        method: 'POST',
        token: posToken,
        body: {
          phuongThucThanhToan: 'Ví thành viên',
          maCaLamViec: openShift.MaCaLamViec,
          traDoNgay: true,
        },
      });
      assert.equal(walletPay.status, 200, `Wallet pay failed: ${JSON.stringify(walletPay.json)}`);
      assert.equal(walletPay.json.data.PhuongThucThanhToan, 'Ví thành viên');

      const custDetailAfter = await apiRequest(
        `/api/loyalty/customers/${encodeURIComponent(custId)}`,
        { token: posToken }
      );
      assert.equal(Number(custDetailAfter.json.data.profile.SoDuVi), 75000);
      assert.equal(Number(custDetailAfter.json.data.profile.TongKgConLai), 20);

      // 7. Khách hàng gửi đánh giá 5 sao qua MaTraCuu (lần 2 phải bị chặn 409 SQL_50320)
      const rev1 = await apiRequest(
        `/api/portal/track/${encodeURIComponent(maTraCuu)}/review`,
        {
          method: 'POST',
          body: { soSao: 5, theNhanXet: 'Thơm sạch, Giao đúng hẹn', nhanXet: 'Dịch vụ Huế rất chu đáo!' },
        }
      );
      assert.equal(rev1.status, 201);

      const revDup = await apiRequest(
        `/api/portal/track/${encodeURIComponent(maTraCuu)}/review`,
        {
          method: 'POST',
          body: { soSao: 4 },
        }
      );
      assert.equal(revDup.status, 409);
      assert.equal(revDup.json.code, 'SQL_50320');
    });

    await step('5.3 v2 Phase 3: B2B contract, custom pricing, credit limit gate (50332), period statement & partial/full payment without double-counting', async () => {
      // 1. RBAC: Shipper bị chặn /api/b2b/*; POS bị chặn tạo hợp đồng, cấu hình giá, chốt bảng kê
      const shipperB2b = await apiRequest('/api/b2b/contracts', { token: shipperToken });
      assert.equal(shipperB2b.status, 403, 'Shipper must be blocked from /api/b2b/contracts');

      const posCreateContract = await apiRequest('/api/b2b/contracts', {
        method: 'POST',
        token: posToken,
        body: {
          soHopDong: 'HD-POS-BLOCKED',
          tenDonVi: 'Test Blocked',
          soDienThoaiLienHe: '0911000111',
          ngayBatDau: '2026-01-01',
          ngayKetThuc: '2027-12-31',
        },
      });
      assert.equal(posCreateContract.status, 403, 'POS staff must not create B2B contracts');

      // 2. Chủ tiệm tạo Hợp đồng B2B cho Khách sạn Sông Hương Riverside (TP. Huế) với hạn mức 500.000đ
      const todayYmd = new Date().toISOString().slice(0, 10);
      const createContract = await apiRequest('/api/b2b/contracts', {
        method: 'POST',
        token: ownerToken,
        body: {
          soHopDong: 'HD-HUE-E2E-01',
          tenDonVi: 'Khách sạn Sông Hương Riverside',
          loaiDoiTac: 'Khách sạn',
          nguoiDaiDien: 'Trần Quang Minh',
          soDienThoaiLienHe: '0914888999',
          diaChi: '51 Lê Lợi, phường Phú Hội, TP. Huế',
          maSoThue: '3301234567',
          email: 'ketoan@songhuonghotel.vn',
          chuKyDoiSoat: 'Tháng',
          ngayChotSo: 28,
          hanMucCongNo: 500000,
          ngayBatDau: '2026-01-01',
          ngayKetThuc: '2027-12-31',
          ghiChu: 'Giặt ga giường, khăn tắm giao nhận hàng ngày',
        },
      });
      assert.equal(
        createContract.status,
        201,
        `Create B2B contract failed: ${JSON.stringify(createContract.json)}`
      );
      const maHopDong = createContract.json.data.MaHopDong;
      assert.ok(maHopDong);
      assert.equal(Number(createContract.json.data.HanMucCongNo), 500000);

      // 3. Chủ tiệm cấu hình bảng giá riêng: DV_AQ_GS = 14.000đ/kg (giá niêm yết 17.000đ), giá sàn B2B = 0đ
      const posPriceBlocked = await apiRequest(
        `/api/b2b/contracts/${encodeURIComponent(maHopDong)}/prices`,
        {
          method: 'PUT',
          token: posToken,
          body: { maDichVu: 'DV_AQ_GS', donGiaHopDong: 14000, mucGiaToiThieuHopDong: 0 },
        }
      );
      assert.equal(posPriceBlocked.status, 403, 'POS staff must not edit B2B custom prices');

      const cfgPrice = await apiRequest(
        `/api/b2b/contracts/${encodeURIComponent(maHopDong)}/prices`,
        {
          method: 'PUT',
          token: ownerToken,
          body: {
            items: [{ maDichVu: 'DV_AQ_GS', donGiaHopDong: 14000, mucGiaToiThieuHopDong: 0 }],
          },
        }
      );
      assert.equal(cfgPrice.status, 200, `Config B2B price failed: ${JSON.stringify(cfgPrice.json)}`);

      // 4. POS lập đơn lô B2B 10kg DV_AQ_GS -> áp giá hợp đồng 14.000đ/kg = 140.000đ, TrangThaiThanhToan = 'Ghi nợ B2B'
      const dueIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const b2bOrderRes = await apiRequest('/api/b2b/orders', {
        method: 'POST',
        token: posToken,
        body: {
          maHopDong,
          thoiGianHenTra: dueIso,
          ghiChuDon: 'Lô khăn + ga giường tầng 2 (10kg)',
          chiTietDichVu: [{ MaDichVu: 'DV_AQ_GS', SoLuong: 10 }],
        },
      });
      assert.equal(
        b2bOrderRes.status,
        201,
        `Create B2B batch order failed: ${JSON.stringify(b2bOrderRes.json)}`
      );
      const b2bOrderId = b2bOrderRes.json.data.MaDonGiat;
      assert.equal(b2bOrderRes.json.data.TrangThaiThanhToan, 'Ghi nợ B2B');
      assert.equal(Number(b2bOrderRes.json.data.TongTienDichVu), 140000);
      assert.equal(Number(b2bOrderRes.json.data.TongTienThanhToan), 140000);

      // 5. Đơn B2B ghi nợ ĐƯỢC PHÉP chuyển trạng thái đến Đã trả hàng mà không cần thu tiền ngay
      for (const nextStatus of ['Thực hiện dịch vụ', 'Chờ trả hàng', 'Đã trả hàng']) {
        const stRes = await apiRequest(`/api/orders/${encodeURIComponent(b2bOrderId)}/status`, {
          method: 'PATCH',
          token: posToken,
          body: { trangThaiMoi: nextStatus },
        });
        assert.equal(
          stRes.status,
          200,
          `B2B order transition to ${nextStatus} failed: ${JSON.stringify(stRes.json)}`
        );
      }

      // 6. Cổng hạn mức công nợ: POS lập thêm đơn 40kg (560.000đ -> tổng 700.000đ > 500.000đ) phải bị chặn 409 SQL_50332
      const overLimitRes = await apiRequest('/api/b2b/orders', {
        method: 'POST',
        token: posToken,
        body: {
          maHopDong,
          thoiGianHenTra: dueIso,
          chiTietDichVu: [{ MaDichVu: 'DV_AQ_GS', SoLuong: 40 }],
        },
      });
      assert.equal(overLimitRes.status, 409);
      assert.equal(overLimitRes.json.code, 'SQL_50332');

      // 7. Hồi quy B2C: Đơn B2C chưa thanh toán vẫn bị chặn chuyển Đã trả hàng (SQL_50122)
      const b2cCreate = await apiRequest('/api/orders', {
        method: 'POST',
        token: posToken,
        body: {
          maDonGiat: `DG_B2C_REG_${Date.now().toString().slice(-6)}`,
          hoTenKhach: 'Khách Lẻ Hồi Quy Huế',
          soDienThoaiKhach: '0905777888',
          thoiGianHenTra: dueIso,
          chiTietDichVu: [{ MaDichVu: 'DV_LH_SOMI', SoLuong: 1 }],
        },
      });
      assert.equal(b2cCreate.status, 201);
      const b2cOrderId = b2cCreate.json.data.MaDonGiat;
      await apiRequest(`/api/orders/${encodeURIComponent(b2cOrderId)}/status`, {
        method: 'PATCH',
        token: posToken,
        body: { trangThaiMoi: 'Thực hiện dịch vụ' },
      });
      await apiRequest(`/api/orders/${encodeURIComponent(b2cOrderId)}/status`, {
        method: 'PATCH',
        token: posToken,
        body: { trangThaiMoi: 'Chờ trả hàng' },
      });
      const b2cReturnBlocked = await apiRequest(
        `/api/orders/${encodeURIComponent(b2cOrderId)}/status`,
        {
          method: 'PATCH',
          token: posToken,
          body: { trangThaiMoi: 'Đã trả hàng' },
        }
      );
      assert.equal(b2cReturnBlocked.status, 400);
      assert.equal(b2cReturnBlocked.json.code, 'SQL_50122');

      // 8. Chủ tiệm chốt Bảng kê Công nợ kỳ hôm nay -> Tổng phải thu = 140.000đ, khóa đơn vào MaBangKe
      const posCloseBlocked = await apiRequest(
        `/api/b2b/contracts/${encodeURIComponent(maHopDong)}/statements`,
        {
          method: 'POST',
          token: posToken,
          body: { tuNgay: todayYmd, denNgay: todayYmd },
        }
      );
      assert.equal(posCloseBlocked.status, 403, 'POS staff must not close B2B statements');

      const closeStmt = await apiRequest(
        `/api/b2b/contracts/${encodeURIComponent(maHopDong)}/statements`,
        {
          method: 'POST',
          token: ownerToken,
          body: {
            tuNgay: todayYmd,
            denNgay: todayYmd,
            ghiChu: 'Đối soát công nợ kỳ E2E',
          },
        }
      );
      assert.equal(
        closeStmt.status,
        201,
        `Close B2B statement failed: ${JSON.stringify(closeStmt.json)}`
      );
      const maBangKe = closeStmt.json.data.MaBangKe;
      assert.equal(Number(closeStmt.json.data.SoDonTrongKy), 1);
      assert.equal(Number(closeStmt.json.data.TongPhaiThu), 140000);
      assert.equal(closeStmt.json.data.TrangThaiThanhToan, 'Chưa thanh toán');

      const lockedWeight = await apiRequest(`/api/orders/${encodeURIComponent(b2bOrderId)}/weight`, {
        method: 'PATCH', token: posToken, body: { maDichVu: 'DV_AQ_GS', soLuong: 12 },
      });
      assert.equal(lockedWeight.status, 409);
      assert.equal(lockedWeight.json.code, 'SQL_50978');
      const directPayment = await apiRequest(`/api/orders/${encodeURIComponent(b2bOrderId)}/pay`, {
        method: 'POST', token: posToken,
        body: { phuongThucThanhToan: 'Tiền mặt', maCaLamViec: activeShiftId },
      });
      assert.equal(directPayment.status, 409);
      assert.equal(directPayment.json.code, 'B2B_STATEMENT_REQUIRED');
      const extraDelivery = await apiRequest('/api/deliveries', {
        method: 'POST', token: posToken,
        body: { maDonGiat: b2bOrderId, loaiLuot: 'Giao trả tận nơi',
          diaChiLayGiao: '25 Bà Triệu, TP. Huế', soDienThoaiNhan: '0905777888' },
      });
      assert.equal(extraDelivery.status, 409);
      assert.equal(extraDelivery.json.code, 'SQL_50978');

      // 9. Lấy ca đang mở và đối chiếu SoTienTheoSo trước & sau khi thu 2 đợt tiền mặt (40k + 100k = 140k) -> KHÔNG ĐẾM TRÙNG!
      const curShifts = await apiRequest('/api/shifts/current', { token: posToken });
      assert.equal(curShifts.status, 200);
      const openShiftList = Array.isArray(curShifts.json.data)
        ? curShifts.json.data
        : curShifts.json.data
          ? [curShifts.json.data]
          : [];
      const activeShift = openShiftList.find((s) => !s.LaCaQuaNgay) || openShiftList[0];
      assert.ok(activeShift?.MaCaLamViec, 'An open shift must exist for B2B payment');

      const shiftsBefore = await apiRequest('/api/shifts', { token: ownerToken });
      const shiftRowBefore = shiftsBefore.json.data.find(
        (s) => s.MaCaLamViec === activeShift.MaCaLamViec
      );
      const bookBefore = Number(shiftRowBefore.SoTienTheoSo || 0);
      const viewCashBefore = Number(shiftRowBefore.DoanhThuTienMatTinhToan || 0);

      // Đợt 1: Thu một phần 40.000đ tiền mặt
      const pay1 = await apiRequest(
        `/api/b2b/statements/${encodeURIComponent(maBangKe)}/pay`,
        {
          method: 'POST',
          token: posToken,
          body: {
            soTienThanhToan: 40000,
            phuongThucThanhToan: 'Tiền mặt',
            maCaLamViec: activeShift.MaCaLamViec,
            ghiChu: 'Thanh toán đợt 1',
          },
        }
      );
      assert.equal(pay1.status, 200, `Partial B2B payment failed: ${JSON.stringify(pay1.json)}`);
      assert.equal(pay1.json.data.TrangThaiThanhToan, 'Thanh toán một phần');
      assert.equal(Number(pay1.json.data.DaThanhToan), 40000);

      // Cố thu vượt số dư còn lại (110k > 100k) -> bị chặn 400 SQL_50335
      const overPay = await apiRequest(
        `/api/b2b/statements/${encodeURIComponent(maBangKe)}/pay`,
        {
          method: 'POST',
          token: posToken,
          body: {
            soTienThanhToan: 110000,
            phuongThucThanhToan: 'Tiền mặt',
            maCaLamViec: activeShift.MaCaLamViec,
          },
        }
      );
      assert.equal(overPay.status, 400);
      assert.equal(overPay.json.code, 'SQL_50335');

      // Đợt 2: Tất toán phần còn lại 100.000đ tiền mặt
      const pay2 = await apiRequest(
        `/api/b2b/statements/${encodeURIComponent(maBangKe)}/pay`,
        {
          method: 'POST',
          token: posToken,
          body: {
            soTienThanhToan: 100000,
            phuongThucThanhToan: 'Tiền mặt',
            maCaLamViec: activeShift.MaCaLamViec,
            ghiChu: 'Tất toán đợt 2',
          },
        }
      );
      assert.equal(pay2.status, 200, `Final B2B payment failed: ${JSON.stringify(pay2.json)}`);
      assert.equal(pay2.json.data.TrangThaiThanhToan, 'Đã thanh toán');
      assert.equal(Number(pay2.json.data.DaThanhToan), 140000);

      // Kiểm tra chi tiết bảng kê: đơn liên kết đã chuyển sang 'Đã thanh toán', có đủ 2 giao dịch
      const stmtDetail = await apiRequest(
        `/api/b2b/statements/${encodeURIComponent(maBangKe)}`,
        { token: ownerToken }
      );
      assert.equal(stmtDetail.status, 200);
      assert.equal(stmtDetail.json.data.payments.length, 2);
      assert.equal(stmtDetail.json.data.orders[0].TrangThaiThanhToan, 'Đã thanh toán');

      // Kiểm tra chống đếm trùng két ca: SoTienTheoSo & TongThuTienMat đều tăng đúng +140.000đ (KHÔNG phải +280.000đ!)
      const shiftsAfter = await apiRequest('/api/shifts', { token: ownerToken });
      const shiftRowAfter = shiftsAfter.json.data.find(
        (s) => s.MaCaLamViec === activeShift.MaCaLamViec
      );
      assert.equal(
        Number(shiftRowAfter.SoTienTheoSo) - bookBefore,
        140000,
        'CALAMVIEC.SoTienTheoSo must increase by exactly 140,000đ'
      );
      assert.equal(
        Number(shiftRowAfter.DoanhThuTienMatTinhToan) - viewCashBefore,
        140000,
        'vw_DoiSoatCaLamViec.DoanhThuTienMatTinhToan must increase by exactly 140,000đ (zero double-counting!)'
      );
    });

    await step('5.4 v2 Phase 4: Operating expenses, live monthly P&L, 3-shift attendance & auto payroll/commission', async () => {
      const hueNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
      const currentMonth = `${hueNow.getUTCFullYear()}-${String(hueNow.getUTCMonth() + 1).padStart(2, '0')}`;
      const todayYmd = `${currentMonth}-${String(hueNow.getUTCDate()).padStart(2, '0')}`;

      // 1. RBAC: POS & Shipper bị chặn /api/finance/pnl, /expenses, /payroll/calculate
      for (const tok of [posToken, shipperToken]) {
        const pnlBlock = await apiRequest(`/api/finance/pnl?thangNam=${currentMonth}`, { token: tok });
        assert.equal(pnlBlock.status, 403, 'Non-owner must be blocked from /api/finance/pnl');
        const expBlock = await apiRequest('/api/finance/expenses', {
          method: 'POST',
          token: tok,
          body: { nhomChiPhi: 'Điện', tenKhoanChi: 'Test', soTien: 100000, ngayChi: todayYmd },
        });
        assert.equal(expBlock.status, 403, 'Non-owner must be blocked from POST /api/finance/expenses');
      }

      // 2. Lấy P&L tháng hiện tại trước khi ghi chi phí vận hành
      const pnlBeforeRes = await apiRequest(`/api/finance/pnl?thangNam=${currentMonth}`, {
        token: ownerToken,
      });
      assert.equal(pnlBeforeRes.status, 200);
      const pnlBefore = pnlBeforeRes.json.data.selected;
      assert.ok(Number(pnlBefore.TongDoanhThu) > 0, 'Current month P&L revenue should be > 0');
      assert.ok(Number(pnlBefore.DoanhThuB2B) >= 140000, 'P&L must include B2B collected revenue');

      // 3. Chủ tiệm ghi nhận chi phí vận hành 3.500.000đ -> ChiPhiVanHanh tăng đúng +3.500.000đ, LaiRong giảm -3.500.000đ
      const createExp = await apiRequest('/api/finance/expenses', {
        method: 'POST',
        token: ownerToken,
        body: {
          nhomChiPhi: 'Điện',
          tenKhoanChi: 'Tiền điện 3 pha cơ sở Lê Lợi, TP. Huế',
          soTien: 3500000,
          ngayChi: todayYmd,
          phuongThucChi: 'Chuyển khoản',
          soChungTu: 'EVN-HUE-E2E',
        },
      });
      assert.equal(createExp.status, 201, `Create expense failed: ${JSON.stringify(createExp.json)}`);
      const maChiPhi = createExp.json.data.MaChiPhi;

      const pnlAfterExp = (
        await apiRequest(`/api/finance/pnl?thangNam=${currentMonth}`, { token: ownerToken })
      ).json.data.selected;
      assert.equal(
        Number(pnlAfterExp.ChiPhiVanHanh) - Number(pnlBefore.ChiPhiVanHanh),
        3500000
      );
      assert.equal(Number(pnlBefore.LaiRong) - Number(pnlAfterExp.LaiRong), 3500000);

      // 4. Chấm công 3 ca: POS vào/ra CA_TOI (chặn chấm trùng 409 SQL_50342), Shipper vào/ra CA_SANG và chỉ thấy dữ liệu của mình
      const posIn = await apiRequest('/api/finance/attendance/check-in', {
        method: 'POST',
        token: posToken,
        body: { maCa: 'CA_TOI', ghiChu: 'Trực quầy ca tối' },
      });
      assert.equal(posIn.status, 201, `POS check-in failed: ${JSON.stringify(posIn.json)}`);
      const posAttId = posIn.json.data.MaChamCong;

      const posDup = await apiRequest('/api/finance/attendance/check-in', {
        method: 'POST',
        token: posToken,
        body: { maCa: 'CA_TOI' },
      });
      assert.equal(posDup.status, 409);
      assert.equal(posDup.json.code, 'SQL_50342');

      const posOut = await apiRequest(`/api/finance/attendance/${encodeURIComponent(posAttId)}/check-out`, {
        method: 'POST',
        token: posToken,
        body: {},
      });
      assert.equal(posOut.status, 200);
      assert.ok(posOut.json.data.GioRa);

      const shipIn = await apiRequest('/api/finance/attendance/check-in', {
        method: 'POST',
        token: shipperToken,
        body: { maCa: 'CA_SANG', ghiChu: 'Giao đồ tuyến Hùng Vương - Lê Lợi' },
      });
      assert.equal(shipIn.status, 201);
      const shipAttId = shipIn.json.data.MaChamCong;
      const shipOut = await apiRequest(`/api/finance/attendance/${encodeURIComponent(shipAttId)}/check-out`, {
        method: 'POST',
        token: shipperToken,
        body: {},
      });
      assert.equal(shipOut.status, 200);

      const shipAttList = await apiRequest(`/api/finance/attendance?thangNam=${currentMonth}`, {
        token: shipperToken,
      });
      assert.equal(shipAttList.status, 200);
      assert.ok(
        shipAttList.json.data.every((r) => r.MaNhanVien === 'NV004'),
        'Shipper must only see their own attendance records'
      );

      // 5. Cấu hình lương shipper01 (NV004) & tự động tính bảng lương tháng
      const cfgShip = await apiRequest('/api/finance/salary-configs/NV004', {
        method: 'PUT',
        token: ownerToken,
        body: {
          luongCoBan: 1000000,
          donGiaMoiCa: 100000,
          tyLeHoaHongDon: 0,
          hoaHongMoiLuotShip: 10000,
          ghiChu: 'Cấu hình E2E Shipper Huế',
        },
      });
      assert.equal(cfgShip.status, 200);

      const calcRes = await apiRequest('/api/finance/payroll/calculate', {
        method: 'POST',
        token: ownerToken,
        body: { thangNam: currentMonth },
      });
      assert.equal(calcRes.status, 200, `Calculate payroll failed: ${JSON.stringify(calcRes.json)}`);
      const shipSlip = calcRes.json.data.find((s) => s.MaNhanVien === 'NV004');
      assert.ok(shipSlip, 'NV004 payroll slip must be generated');
      assert.ok(Number(shipSlip.SoCaLam) >= 1, 'NV004 must have >= 1 worked shift');
      assert.ok(Number(shipSlip.SoLuotShipHoanThanh) >= 2, 'NV004 must have >= 2 completed deliveries');
      assert.equal(
        Number(shipSlip.TienHoaHong),
        Number(shipSlip.SoLuotShipHoanThanh) * 10000,
        'Shipper commission must equal completed deliveries * 10,000đ'
      );
      assert.equal(shipSlip.TrangThaiDuyet, 'Nháp');

      // Phiếu lương Nháp chưa hiển thị cho Shipper
      const shipPayslipBefore = await apiRequest(`/api/finance/payroll?thangNam=${currentMonth}`, {
        token: shipperToken,
      });
      assert.equal(shipPayslipBefore.status, 200);
      assert.equal(shipPayslipBefore.json.data.slips.length, 0);

      // 6. Chủ tiệm thưởng +200.000đ & duyệt thanh toán phiếu lương NV005 -> Shipper xem được, khóa sửa (409 SQL_50345), P&L cộng đúng ChiPhiLuong
      const paySlip = await apiRequest(
        `/api/finance/payroll/${encodeURIComponent(shipSlip.MaBangLuong)}`,
        {
          method: 'PATCH',
          token: ownerToken,
          body: {
            thuongKhac: 200000,
            trangThaiMoi: 'Đã thanh toán',
            phuongThucThanhToan: 'Chuyển khoản',
            ghiChu: 'Thưởng giao hàng đúng hẹn',
          },
        }
      );
      assert.equal(paySlip.status, 200);
      const expectedNet = Number(shipSlip.TongThucLinh) + 200000;
      assert.equal(Number(paySlip.json.data.TongThucLinh), expectedNet);
      assert.equal(paySlip.json.data.TrangThaiDuyet, 'Đã thanh toán');

      const editLocked = await apiRequest(
        `/api/finance/payroll/${encodeURIComponent(shipSlip.MaBangLuong)}`,
        {
          method: 'PATCH',
          token: ownerToken,
          body: { thuongKhac: 500000 },
        }
      );
      assert.equal(editLocked.status, 409);
      assert.equal(editLocked.json.code, 'SQL_50345');

      const shipPayslipAfter = await apiRequest(`/api/finance/payroll?thangNam=${currentMonth}`, {
        token: shipperToken,
      });
      assert.equal(shipPayslipAfter.json.data.slips.length, 1);
      assert.equal(Number(shipPayslipAfter.json.data.slips[0].TongThucLinh), expectedNet);

      const pnlAfterPayroll = (
        await apiRequest(`/api/finance/pnl?thangNam=${currentMonth}`, { token: ownerToken })
      ).json.data.selected;
      assert.equal(
        Number(pnlAfterPayroll.ChiPhiLuong) - Number(pnlAfterExp.ChiPhiLuong),
        expectedNet,
        'Paid payroll must flow directly into vw_BaoCaoPnLThang.ChiPhiLuong'
      );

      // 7. Xóa khoản chi phí vận hành test -> ChiPhiVanHanh giảm lại đúng 3.500.000đ
      const delExp = await apiRequest(`/api/finance/expenses/${encodeURIComponent(maChiPhi)}`, {
        method: 'DELETE',
        token: ownerToken,
      });
      assert.equal(delExp.status, 200);

      const pnlFinal = (
        await apiRequest(`/api/finance/pnl?thangNam=${currentMonth}`, { token: ownerToken })
      ).json.data.selected;
      assert.equal(Number(pnlFinal.ChiPhiVanHanh), Number(pnlBefore.ChiPhiVanHanh));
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
