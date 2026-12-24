import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.E2E_PORT || 5057);
const TARGET_DB = process.env.E2E_DB_NAME || 'EVO_Laundry_29_ApiTest';
const BASE_URL = `http://127.0.0.1:${PORT}`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function api(endpoint, { method = 'GET', token, body, headers: extraHeaders } = {}) {
  const headers = { 'Content-Type': 'application/json', ...(extraHeaders || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  return { status: res.status, json: res.status === 204 ? null : await res.json() };
}

async function waitForServer(proc, started) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    assert.equal(proc.exitCode, null, 'E2E server exited prematurely');
    if (started()) {
      try {
        const r = await api('/api/health');
        if (r.status === 200 && r.json.data?.db === TARGET_DB) return;
      } catch {}
    }
    await sleep(200);
  }
  throw new Error('Timed out waiting for E2E server');
}

async function stopServer(proc) {
  if (!proc || proc.exitCode !== null) return;
  proc.kill('SIGTERM');
  const deadline = Date.now() + 5000;
  while (proc.exitCode === null && Date.now() < deadline) await sleep(100);
  if (proc.exitCode === null) proc.kill('SIGKILL');
}

async function login(tenDangNhap, matKhau = '123456') {
  const r = await api('/api/auth/login', { method: 'POST', body: { tenDangNhap, matKhau } });
  assert.equal(r.status, 200, `Login ${tenDangNhap} failed: ${JSON.stringify(r.json)}`);
  return r.json.data.token;
}

async function runE2E() {
  assert.notEqual(TARGET_DB.toLowerCase(), 'evo_laundry', 'Refusing to run mutating E2E directly on live EVO_Laundry');

  let logs = '';
  const proc = spawn(process.execPath, ['src/server.js'], {
    cwd: backendDir,
    env: { ...process.env, PORT: String(PORT), DB_NAME: TARGET_DB },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proc.stdout.on('data', (c) => { logs += c.toString(); });
  proc.stderr.on('data', (c) => { logs += c.toString(); });

  let passed = 0;
  const step = async (title, fn) => {
    await fn();
    passed += 1;
    console.log(`[PASS ${passed}] ${title}`);
  };

  try {
    await waitForServer(proc, () => logs.includes(`http://localhost:${PORT}`));

    const owner = await login('chutiem');
    const staff2 = await login('nvquay02'); // NV003 (holds open shift CLV_HOMNAY_C)
    const shipper2 = await login('shipper02'); // NV006

    await step('1. Walk-in customer flow: mandatory name, no SĐT -> 0 points & blocks redemption', async () => {
      // Reject blank name
      const bad = await api('/api/orders', {
        method: 'POST',
        token: staff2,
        body: { hoTenKhach: '   ', soDienThoaiKhach: null, chiTietDichVu: [{ MaDichVu: 'DV_AQ_GS', SoLuong: 2 }] },
      });
      assert.equal(bad.status, 400);

      // Create walk-in with name & no SĐT + Idempotency-Key
      const idemKey = `IDEM_E2E_WALKIN_${Date.now()}`;
      const r1 = await api('/api/orders', {
        method: 'POST',
        token: staff2,
        headers: { 'Idempotency-Key': idemKey },
        body: {
          hoTenKhach: 'Trần Văn Vãng Lai',
          soDienThoaiKhach: null,
          chiTietDichVu: [{ MaDichVu: 'DV_AQ_GS', SoLuong: 0 }],
        },
      });
      assert.equal(r1.status, 201, JSON.stringify(r1.json));
      assert.equal(r1.json.data.LaKhachVangLai, true);
      assert.equal(r1.json.data.TrangThaiDon, 'Tiếp nhận');
      const ordId = r1.json.data.MaDonGiat;

      // Retry with same Idempotency-Key -> returns same order
      const rDup = await api('/api/orders', {
        method: 'POST',
        token: staff2,
        headers: { 'Idempotency-Key': idemKey },
        body: {
          hoTenKhach: 'Trần Văn Vãng Lai',
          soDienThoaiKhach: null,
          chiTietDichVu: [{ MaDichVu: 'DV_AQ_GS', SoLuong: 0 }],
        },
      });
      assert.equal(rDup.status, 201);
      assert.equal(rDup.json.data.MaDonGiat, ordId);

      // Weigh 1.2kg -> triggers 50,000đ minimum floor
      const wRes = await api(`/api/orders/${ordId}/weight`, {
        method: 'PATCH',
        token: staff2,
        body: { maDichVu: 'DV_AQ_GS', soLuong: 1.2 },
      });
      assert.equal(wRes.status, 200);
      assert.equal(Number(wRes.json.data.ThanhTien), 50000);

      // Walk-in attempting to redeem points -> 409 SQL_50305
      const badPay = await api(`/api/orders/${ordId}/pay`, {
        method: 'POST',
        token: staff2,
        body: { phuongThucThanhToan: 'Tiền mặt', maCaLamViec: 'CLV_HOMNAY_C', diemSuDung: 100 },
      });
      assert.equal(badPay.status, 409);
      assert.equal(badPay.json.code, 'SQL_50305');

      // Walk-in normal cash pay -> succeeds & earns 0 points
      const okPay = await api(`/api/orders/${ordId}/pay`, {
        method: 'POST',
        token: staff2,
        body: { phuongThucThanhToan: 'Tiền mặt', maCaLamViec: 'CLV_HOMNAY_C', traDoNgay: true },
      });
      assert.equal(okPay.status, 200);
      assert.equal(Number(okPay.json.data.TongTienThanhToan), 50000);
      assert.equal(Number(okPay.json.data.DiemTichLuyHienTai), 0);
    });

    await step('2. Promo apply/remove + On-demand point redemption + Earning on B2C order', async () => {
      // DG_TODAY_05 belongs to KH0001 (101.400đ)
      const beforeCust = await api('/api/loyalty/customers/KH0001', { token: staff2 });
      const ptsBefore = Number(beforeCust.json.data.customer.DiemTichLuy);
      assert.ok(ptsBefore >= 300);

      // Apply GIAM20K (-20,000)
      const ap1 = await api('/api/loyalty/orders/DG_TODAY_05/apply-voucher', {
        method: 'POST',
        token: staff2,
        body: { maCode: 'GIAM20K' },
      });
      assert.equal(ap1.status, 200, JSON.stringify(ap1.json));
      assert.equal(Number(ap1.json.data.SoTienGiamKhuyenMai), 20000);

      // Remove voucher (maCode: null)
      const rem = await api('/api/loyalty/orders/DG_TODAY_05/apply-voucher', {
        method: 'POST',
        token: staff2,
        body: { maCode: null },
      });
      assert.equal(rem.status, 200);
      assert.equal(Number(rem.json.data.SoTienGiamKhuyenMai), 0);

      // Re-apply GIAM20K and pay with 200 points (-2,000đ) -> 79,400đ -> earns 79 points
      await api('/api/loyalty/orders/DG_TODAY_05/apply-voucher', {
        method: 'POST',
        token: staff2,
        body: { maCode: 'GIAM20K' },
      });
      const pay = await api('/api/orders/DG_TODAY_05/pay', {
        method: 'POST',
        token: staff2,
        body: {
          phuongThucThanhToan: 'Chuyển khoản',
          maCaLamViec: 'CLV_HOMNAY_C',
          diemSuDung: 200,
          traDoNgay: true,
        },
      });
      assert.equal(pay.status, 200, JSON.stringify(pay.json));
      assert.equal(Number(pay.json.data.TongTienThanhToan), 79400);
      assert.equal(Number(pay.json.data.DiemSuDung), 200);
      assert.equal(Number(pay.json.data.SoTienGiamTuDiem), 2000);
      assert.equal(Number(pay.json.data.DiemTichLuyHienTai), ptsBefore - 200 + 79);
    });

    await step('3. Shipper delivery completion & Counter Staff COD settlement into open shift', async () => {
      const done = await api('/api/deliveries/GN_TODAY_01/status', {
        method: 'PATCH',
        token: shipper2,
        body: { trangThaiMoi: 'Giao thành công', xacNhanDaThuCOD: true },
      });
      assert.equal(done.status, 200, JSON.stringify(done.json));

      const direct = await api('/api/orders/DG_TODAY_08/pay', {
        method: 'POST', token: staff2, body: { maCaLamViec: 'CLV_HOMNAY_C', phuongThucThanhToan: 'Tiền mặt' },
      });
      assert.equal(direct.status, 409, JSON.stringify(direct.json));
      assert.equal(direct.json.code, 'SQL_50148');

      const cod = await api('/api/deliveries/GN_TODAY_01/settle-cod', {
        method: 'POST',
        token: staff2,
        body: { maCaLamViec: 'CLV_HOMNAY_C' },
      });
      assert.equal(cod.status, 200, JSON.stringify(cod.json));
      assert.equal(cod.json.data.TrangThaiThanhToan, 'Đã thanh toán');
    });

    await step('Shipper claim is atomic and batch COD settles both trips', async () => {
      const other = await login('shipper01');
      const claim = '/api/deliveries/GN_POOL_HUE_01/claim';
      const candidates = [shipper2, other];
      const claims = await Promise.all(candidates.map((token) => api(claim, { method: 'POST', token })));
      assert.deepEqual(claims.map((response) => response.status).sort(), [200, 409]);
      assert.ok(claims.find((response) => response.status === 200).json.data.DiaChiLayGiao);
      const winner = candidates[claims.findIndex((response) => response.status === 200)];
      const statusUrl = '/api/deliveries/GN_POOL_HUE_01/status';
      for (const body of [{ trangThaiMoi: 'Đang thực hiện' }, { trangThaiMoi: 'Đã lấy đồ', soTuiNhan: 2 },
        { trangThaiMoi: 'Giao thành công', ghiChuBanGiao: 'Bàn giao đủ hai túi' }]) {
        const response = await api(statusUrl, { method: 'PATCH', token: winner, body });
        assert.equal(response.status, 200, JSON.stringify(response.json));
      }
      const timeline = await api('/api/deliveries/GN_POOL_HUE_01/timeline', { token: winner });
      assert.deepEqual(timeline.json.data.map((event) => event.TrangThaiSau), [
        'Giao thành công', 'Đã lấy đồ', 'Đang thực hiện', 'Đã nhận lượt', 'Chờ điều phối',
      ]);
      const invalidBatch = await api('/api/deliveries/settle-cod-batch', {
        method: 'POST', token: staff2,
        body: { maYeuCauGiaoNhans: ['GN_COD_HUE_01', 'GN_COD_HUE_03'], maCaLamViec: 'CLV_HOMNAY_C' },
      });
      assert.equal(invalidBatch.status, 409, JSON.stringify(invalidBatch.json));
      const batch = await api('/api/deliveries/settle-cod-batch', {
        method: 'POST', token: staff2,
        body: { maYeuCauGiaoNhans: ['GN_COD_HUE_01', 'GN_COD_HUE_02'], maCaLamViec: 'CLV_HOMNAY_C' },
      });
      assert.equal(batch.status, 200, JSON.stringify(batch.json));
      assert.equal(batch.json.data.length, 2);
      assert.ok(batch.json.data.every((trip) => trip.MaCaThuHoiCOD === 'CLV_HOMNAY_C'));
    });

    await step('4. Inventory 2-step approval & usage deduction + Incident 10x cap', async () => {
      const appr = await api('/api/inventory/imports/PN_CHO_DUYET_01/approve', {
        method: 'POST',
        token: owner,
      });
      assert.equal(appr.status, 200);
      assert.equal(appr.json.data.TrangThaiDuyet, 'Đã duyệt');

      const use = await api('/api/inventory/usage', {
        method: 'POST',
        token: staff2,
        body: { maVatTu: 'VT001', soLuongXuatDung: 1 },
      });
      assert.equal(use.status, 201);

      // Incident over 10x cap -> 400 SQL_50030
      const badInc = await api('/api/incidents', {
        method: 'POST',
        token: staff2,
        body: {
          maDonGiat: 'DG_TODAY_01',
          hangMucHuHong: 'Test vượt trần',
          moTaNguyenNhan: 'Test',
          mucTienBoiThuong: 9999999,
        },
      });
      assert.equal(badInc.status, 400);
      assert.equal(badInc.json.code, 'SQL_50030');

      const updInc = await api('/api/incidents/SC20261201', {
        method: 'PATCH',
        token: owner,
        body: { trangThaiMoi: 'Đã bồi thường', mucTienBoiThuong: 50000 },
      });
      assert.equal(updInc.status, 200);
      assert.equal(updInc.json.data.TrangThaiXuLy, 'Đã bồi thường');
    });

    await step('5. Customer Portal: Booking -> Confirm, Review, Storage Extension -> Counter Pay, OTP -> /me', async () => {
      // Online booking
      const bk = await api('/api/portal/bookings', {
        method: 'POST',
        body: {
          hoTenKhach: 'Nguyễn Minh Quân',
          soDienThoai: '0905827361',
          diaChiLayDo: '22 Hùng Vương, Phú Hội, TP. Huế',
          nhomDichVuDuKien: 'Áo quần + Chăn ga',
        },
      });
      assert.equal(bk.status, 201, JSON.stringify(bk.json));
      const maDatLich = bk.json.data.MaDatLich;

      // Staff confirms booking -> creates order + pickup delivery
      const conf = await api(`/api/loyalty/bookings/${maDatLich}/process`, {
        method: 'POST',
        token: staff2,
        body: {
          trangThaiMoi: 'Đã xác nhận',
          chiTietDichVu: [{ MaDichVu: 'DV_AQ_GS', SoLuong: 0 }],
          maShipperLayDo: 'NV006',
        },
      });
      assert.equal(conf.status, 200, JSON.stringify(conf.json));
      assert.ok(conf.json.data.MaDonGiat);

      // Review completed order DG_TODAY_01 via its MaTraCuu
      const ord1 = await api('/api/orders/DG_TODAY_01', { token: staff2 });
      const rev = await api(`/api/portal/track/${ord1.json.data.order.MaTraCuu}/review`, {
        method: 'POST',
        body: { soSao: 5, theNhanXet: 'Thơm sạch', nhanXet: 'Rất hài lòng!' },
      });
      assert.equal(rev.status, 201, JSON.stringify(rev.json));

      // Customer requests storage extension via Portal on overdue DG_QH_10N -> Counter Staff confirms payment
      const ov10 = await api('/api/orders/DG_QH_10N', { token: staff2 });
      const extReq = await api(`/api/portal/track/${ov10.json.data.order.MaTraCuu}/extend-storage`, {
        method: 'POST',
        body: { tuNgay: '2026-12-18', denNgay: '2027-01-01', ghiChu: 'Xin giữ thêm 2 tuần' },
      });
      assert.equal(extReq.status, 201, JSON.stringify(extReq.json));
      assert.equal(extReq.json.data.TrangThaiThanhToan, 'Chờ thanh toán');

      const extPay = await api(`/api/overdue/extensions/${extReq.json.data.MaGiaHan}/pay`, {
        method: 'PATCH',
        token: staff2,
        body: { phuongThucThanhToan: 'Tiền mặt', maCaLamViec: 'CLV_HOMNAY_C' },
      });
      assert.equal(extPay.status, 200, JSON.stringify(extPay.json));
      assert.equal(extPay.json.data.TrangThaiThanhToan, 'Đã thanh toán');

      // OTP flow for KH0001 -> /portal/me
      const kh1Phone = ord1.json.data.order.SoDienThoaiKhach;
      const otpReq = await api('/api/portal/otp/request', { method: 'POST', body: { soDienThoai: kh1Phone } });
      assert.equal(otpReq.status, 200);
      assert.ok(otpReq.json.data.demoOtp);
      const otpVer = await api('/api/portal/otp/verify', {
        method: 'POST',
        body: { soDienThoai: kh1Phone, otp: otpReq.json.data.demoOtp },
      });
      assert.equal(otpVer.status, 200);
      const me = await api('/api/portal/me', { token: otpVer.json.data.token });
      assert.equal(me.status, 200);
      assert.equal(me.json.data.profile.MaKhachHang, 'KH0001');
      assert.ok(me.json.data.orders.some((order) => order.services.length > 0));
      const token = otpVer.json.data.token;
      const addressRoute = '/api/portal/me/addresses';
      const address = await api(addressRoute, {
        method: 'POST', token, body: { nhanDiaChi: 'Nhà riêng', diaChiChiTiet: '15 Lê Lợi, TP. Huế', laMacDinh: true },
      });
      assert.equal(address.status, 201, JSON.stringify(address.json));
      const addressUrl = `${addressRoute}/${address.json.data.MaDiaChi}`;
      try {
        const edit = await api(addressUrl, { method: 'PATCH', token, body: { nhanDiaChi: 'Nơi ở' } });
        assert.equal(edit.status, 200);
        assert.equal(edit.json.data.NhanDiaChi, 'Nơi ở');
        const list = await api(addressRoute, { token });
        assert.equal(list.json.data.filter((item) => item.LaMacDinh).length, 1);
      } finally {
        assert.equal((await api(addressUrl, { method: 'DELETE', token })).status, 204);
      }

      const ownBooking = await api('/api/portal/bookings', { method: 'POST', body: {
        hoTenKhach: me.json.data.profile.HoTen, soDienThoai: kh1Phone,
        diaChiLayDo: '15 Lê Lợi, TP. Huế', nhomDichVuDuKien: 'Áo quần',
      } });
      assert.equal(ownBooking.status, 201);
      const cancel = (id) => api(`/api/portal/me/bookings/${id}/cancel`, {
        method: 'POST', token, body: { lyDoHuy: 'Khách đổi lịch' },
      });
      assert.equal((await cancel(maDatLich)).status, 404);
      const cancelled = await cancel(ownBooking.json.data.MaDatLich);
      assert.equal(cancelled.status, 200, JSON.stringify(cancelled.json));
      assert.equal(cancelled.json.data.NguoiHuy, 'Khách hàng');
      assert.equal((await cancel(ownBooking.json.data.MaDatLich)).status, 409);

      const delivery = await api(`/api/portal/track/${ov10.json.data.order.MaTraCuu}/request-delivery`, {
        method: 'POST', body: { diaChi: '15 Lê Lợi, TP. Huế', soDienThoai: kh1Phone },
      });
      assert.equal(delivery.status, 201, JSON.stringify(delivery.json));
      assert.equal(delivery.json.data.PhiGiaoNhan, 20000);
      assert.equal('MaDonGiat' in delivery.json.data, false);
    });

    await step('6. Overdue 3-layer protection, listing, and cash sale', async () => {
      // Blocked when < 3 distinct contact days
      const blk = await api('/api/overdue/DG_QH_1NAM_CHUADU/clear', {
        method: 'POST',
        token: owner,
        body: {
          hinhThucXuLy: 'Bán thanh lý',
          moTaDoTon: 'Thử thanh lý khi chưa đủ 3 ngày liên hệ',
          giaNiemYet: 100000, tieuDeCongKhai: 'Lô áo', tinhTrangDo: 'Đã giặt sạch',
        },
      });
      assert.equal(blk.status, 409);
      assert.equal(blk.json.code, 'SQL_50281');

      // Eligible order is listed before recording cash.
      const ok = await api('/api/overdue/DG_QH_1NAM_SAN1/clear', {
        method: 'POST',
        token: owner,
        body: {
          hinhThucXuLy: 'Bán thanh lý',
          moTaDoTon: 'Lô áo quần quá 1 năm thanh lý tại quầy',
          giaNiemYet: 160000, tieuDeCongKhai: 'Lô áo quần', tinhTrangDo: 'Đã giặt sạch',
        },
      });
      assert.equal(ok.status, 201, JSON.stringify(ok.json));
      assert.equal(ok.json.data.TrangThaiKe2Hand, 'Đang bán');
      assert.equal(Number(ok.json.data.GiaThanhLy), 0);
      const sold = await api(`/api/overdue/clearances/${ok.json.data.MaThanhLy}/sell`, {
        method: 'POST', token: staff2, body: {
          giaThanhLy: 150000, phuongThucThanhToan: 'Tiền mặt', maCaLamViec: 'CLV_HOMNAY_C',
        },
      });
      assert.equal(sold.status, 200, JSON.stringify(sold.json));
      assert.equal(sold.json.data.TrangThaiKe2Hand, 'Đã bán');
      assert.equal(Number(sold.json.data.GiaThanhLy), 150000);
    });

    await step('7. B2B discounted order -> Statement close -> 1-time lump-sum settlement', async () => {
      const b2bOrd = await api('/api/b2b/orders', {
        method: 'POST',
        token: staff2,
        body: {
          maHopDong: 'HD_B2B_01',
          chiTietDichVu: [{ MaDichVu: 'DV_CG_GS_MONG', SoLuong: 15.0 }],
        },
      });
      assert.equal(b2bOrd.status, 201, JSON.stringify(b2bOrd.json));
      // 15 * (20,000 * 0.82 = 16,400) = 246,000đ
      assert.equal(Number(b2bOrd.json.data.TongTienDichVu), 246000);

      const stmt = await api('/api/b2b/contracts/HD_B2B_01/statements', {
        method: 'POST',
        token: owner,
        body: { tuNgay: '2026-12-01', denNgay: '2026-12-31', hanThanhToan: '2027-01-10' },
      });
      assert.equal(stmt.status, 201, JSON.stringify(stmt.json));
      const maBK = stmt.json.data.MaBangKe;

      const payBk = await api(`/api/b2b/statements/${maBK}/pay`, {
        method: 'POST',
        token: staff2,
        body: { phuongThucThanhToan: 'Chuyển khoản', ghiChu: 'CK tất toán T12' },
      });
      assert.equal(payBk.status, 200, JSON.stringify(payBk.json));
      assert.equal(payBk.json.data.TrangThaiThanhToan, 'Đã thanh toán');
    });

    await step('8. Attendance check-in/out + Dynamic Payroll payout (anti-duplicate 50372) + Operating Expense', async () => {
      const checkIn = await api('/api/finance/attendance/check-in', {
        method: 'POST',
        token: shipper2,
        body: { maCa: 'CA_TOI', ghiChu: 'Shipper vào ca tối E2E' },
      });
      assert.equal(checkIn.status, 201, JSON.stringify(checkIn.json));
      const caId = checkIn.json.data.MaCaLamViec;

      const checkOut = await api(`/api/finance/attendance/${caId}/check-out`, {
        method: 'POST',
        token: shipper2,
        body: { ghiChu: 'Hoàn tất ca tối' },
      });
      assert.equal(checkOut.status, 200, JSON.stringify(checkOut.json));
      assert.ok(checkOut.json.data.GioRa);

      // Pay Dec 2026 salary for NV002
      const paySal = await api('/api/finance/payroll/pay', {
        method: 'POST',
        token: owner,
        body: { nam: 2026, thang: 12, maNhanVien: 'NV002', thuongThem: 150000, ghiChu: 'Thưởng cuối năm' },
      });
      assert.equal(paySal.status, 201, JSON.stringify(paySal.json));
      assert.equal(paySal.json.data.TrangThaiChiTra, 'Đã chi trả');

      // Duplicate payout blocked (409 SQL_50372)
      const dupSal = await api('/api/finance/payroll/pay', {
        method: 'POST',
        token: owner,
        body: { nam: 2026, thang: 12, maNhanVien: 'NV002' },
      });
      assert.equal(dupSal.status, 409);
      assert.equal(dupSal.json.code, 'SQL_50372');

      // Create & delete operating expense
      const exp = await api('/api/finance/expenses', {
        method: 'POST',
        token: owner,
        body: {
          nhomChiPhi: 'Marketing',
          tenKhoanChi: 'In tờ rơi khuyến mãi sinh viên Huế',
          soTien: 350000,
          ngayChi: '2026-12-18',
        },
      });
      assert.equal(exp.status, 201);
      const del = await api(`/api/finance/expenses/${exp.json.data.MaChiPhi}`, {
        method: 'DELETE',
        token: owner,
      });
      assert.equal(del.status, 200);
    });

    console.log(`\n=== [E2E_FLOW_TEST] ${passed}/${passed} WORKFLOWS 100% PASS ===`);
  } finally {
    await stopServer(proc);
  }
}

runE2E().catch((err) => {
  console.error('[E2E_FLOW_TEST FAILED]', err);
  process.exit(1);
});
