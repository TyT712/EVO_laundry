import { getPool, queryWithSessionContext, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import {
  cleanOrderNote,
  fetchOrders,
  normalizeOrderDeliveries,
  normalizeOrderItems,
} from '../services/order.service.js';
import { applyBookingVoucher } from '../services/voucher.service.js';
import { normalizePromoCode, parseBookingMeta } from '../utils/domainTags.js';
import {
  generateCode,
  nowHueSqlDate,
  parseBoolean,
  parseStrictNumber,
  parseStrictSqlDate,
  toNullableString,
} from '../utils/helpers.js';
import { getOrLoadReadCache, makeReadCacheKey } from '../services/readCache.service.js';

export async function listOrders(req, res, next) {
  try {
    const key = makeReadCacheKey('listOrders', req);
    const payload = await getOrLoadReadCache(key, req, 60_000, () =>
      fetchOrders(req.query)
    );
    return res.json(payload);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function searchOrdersByPhone(req, res, next) {
  try {
    const sdt = String(req.query.sdt ?? '').trim();
    const rawLimit = req.query.limit;
    const parsedLimit = rawLimit !== undefined && rawLimit !== '' ? parseInt(rawLimit, 10) : NaN;
    const hasLimit = Number.isInteger(parsedLimit) && parsedLimit > 0;
    const limit = hasLimit ? Math.min(50, Math.max(1, parsedLimit)) : null;

    if (!sdt) {
      return res.json({
        success: true,
        data: hasLimit ? { items: [], total: 0 } : [],
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('SoDienThoai', sql.VarChar(15), sdt)
      .execute('dbo.sp_TraCuuDonTheoSDT');

    const rows = (result.recordset ?? []).map(cleanOrderNote);
    if (hasLimit) {
      const getPriority = (row) => {
        if (row.TrangThaiDon === 'Chờ trả hàng') return 0;
        if (Boolean(row.ConChoCanKg)) return 1;
        return 2;
      };
      const sorted = [...rows].sort((a, b) => {
        const diff = getPriority(a) - getPriority(b);
        if (diff !== 0) return diff;
        return new Date(b.ThoiDiemTao).getTime() - new Date(a.ThoiDiemTao).getTime();
      });

      return res.json({
        success: true,
        data: {
          items: sorted.slice(0, limit),
          total: sorted.length,
        },
      });
    }

    return res.json({
      success: true,
      data: rows,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getOrderDetail(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const pool = await getPool();

    const [orderRes, itemsRes, deliveriesRes, incidentsRes] = await Promise.all([
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query('SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat'),
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query('SELECT * FROM dbo.vw_ChiTietDonGiat_ThanhTien WHERE MaDonGiat = @MaDonGiat'),
      queryWithSessionContext(
        pool,
        req.user.MaNhanVien,
        'SELECT * FROM dbo.vw_LichGiaoNhanShipper WHERE MaDonGiat = @MaDonGiat ORDER BY ThoiDiemCapNhat DESC',
        (request) => request.input('MaDonGiat', sql.VarChar(20), maDonGiat)
      ),
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query(
          'SELECT * FROM dbo.SUCOBOITHUONG WHERE MaDonGiat = @MaDonGiat ORDER BY ThoiDiemGhiNhan DESC'
        ),
    ]);

    const order = orderRes.recordset?.[0];
    if (!order) {
      return res.status(404).json({
        success: false,
        message: `Không tìm thấy đơn giặt ${maDonGiat}.`,
      });
    }

    return res.json({
      success: true,
      data: {
        order: cleanOrderNote(order),
        items: itemsRes.recordset ?? [],
        deliveries: (deliveriesRes.recordset ?? []).map(cleanOrderNote),
        incidents: incidentsRes.recordset ?? [],
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createOrder(req, res, next) {
  try {
    const explicitMaDon = toNullableString(req.body.maDonGiat ?? req.body.MaDonGiat);
    const maDonGiat = explicitMaDon || generateCode('DG');
    const hoTenKhach = String(req.body.hoTenKhach ?? req.body.HoTenKhach ?? '').trim();
    const soDienThoaiKhach = toNullableString(req.body.soDienThoaiKhach ?? req.body.SoDienThoaiKhach);
    const diaChiKhach = toNullableString(req.body.diaChiKhach ?? req.body.DiaChiKhach);
    const ghiChuDon = toNullableString(req.body.ghiChuDon ?? req.body.GhiChuDon);

    // R11 & R12: Từ chối ngày hẹn trả sai định dạng thay vì tự chuyển sang ngày mai
    const parsedDue = parseStrictSqlDate(req.body.thoiGianHenTra ?? req.body.ThoiGianHenTra);
    if (!parsedDue.valid) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_DUE_DATE',
        field: 'thoiGianHenTra',
        message: 'Thời gian hẹn trả không đúng định dạng ngày giờ hợp lệ.',
      });
    }
    const thoiGianHenTra = parsedDue.provided
      ? parsedDue.value
      : nowHueSqlDate(24 * 60 * 60 * 1000);

    // Idempotency key trực tiếp trên DONGIATSAY.MaIdempotency (header X-Idempotency-Key / Idempotency-Key hoặc body)
    const maIdempotency = toNullableString(
      req.headers['idempotency-key'] ??
        req.headers['x-idempotency-key'] ??
        req.body.maIdempotency ??
        req.body.MaIdempotency
    );

    const items = normalizeOrderItems(req.body, hoTenKhach);
    if (items.error) return res.status(400).json(items.error);

    const deliveries = normalizeOrderDeliveries(req.body, {
      diaChiKhach,
      soDienThoaiKhach,
      thoiGianHenTra,
    });
    if (deliveries.error) return res.status(400).json(deliveries.error);

    const pool = await getPool();
    const createRes = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('HoTenKhach', sql.NVarChar(100), hoTenKhach)
      .input('SoDienThoaiKhach', sql.VarChar(15), soDienThoaiKhach)
      .input('DiaChiKhach', sql.NVarChar(255), diaChiKhach)
      .input('ThoiGianHenTra', sql.DateTime2(0), thoiGianHenTra)
      .input('GhiChuDon', sql.NVarChar(500), ghiChuDon)
      .input('MaNhanVienLap', sql.VarChar(20), req.user.MaNhanVien)
      .input('ChiTietDichVuJson', sql.NVarChar(sql.MAX), items.json)
      .input('YeuCauGiaoNhanJson', sql.NVarChar(sql.MAX), deliveries.json)
      .input('MaIdempotency', sql.VarChar(64), maIdempotency)
      .execute('dbo.sp_TiepNhanDonGiat');

    const order = createRes.recordset?.[0] ?? null;

    return res.status(201).json({
      success: true,
      data: order,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateOrderWeight(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const maDichVu = toNullableString(req.body.maDichVu ?? req.body.MaDichVu);
    const qtyParsed = parseStrictNumber(req.body.soLuong ?? req.body.SoLuong);

    if (!maDichVu || !qtyParsed.valid || qtyParsed.value <= 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng cung cấp mã dịch vụ và khối lượng hợp lệ (> 0).',
      });
    }

    const pool = await getPool();
    const statementResult = await pool.request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .query('SELECT MaBangKe FROM dbo.CHITIETBANGKEB2B WHERE MaDonGiat = @MaDonGiat');
    if (statementResult.recordset?.length) {
      return res.status(409).json({ success: false, code: 'SQL_50978',
        message: 'Đơn đã chốt bảng kê B2B, không thể thay đổi chi tiết.' });
    }
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('MaDichVu', sql.VarChar(20), maDichVu)
      .input('SoLuong', sql.Decimal(10, 2), qtyParsed.value)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatKhoiLuongSauGiat');

    const detail = result.recordset?.[0];
    const orderResult = await pool.request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .query('SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat');
    let order = orderResult.recordset?.[0];
    if (order && !order.ConChoCanKg && !order.MaKhuyenMai
        && order.TrangThaiThanhToan === 'Chưa thanh toán' && !order.MaHopDong) {
      try {
        const booking = await pool.request()
          .input('MaDonGiat', sql.VarChar(20), maDonGiat)
          .query(`SELECT TOP (1) GhiChu FROM dbo.DATLICHONLINE
                  WHERE MaDonGiat = @MaDonGiat AND TrangThaiDatLich = N'Đã xác nhận'
                  ORDER BY ThoiDiemCapNhat DESC, MaDatLich DESC`);
        const { maCodeKhuyenMai } = parseBookingMeta(booking.recordset?.[0]?.GhiChu);
        const legacyCode = /\[KM_DATLICH:([^\]\r\n]+)\]/.exec(order.GhiChu ?? '')?.[1];
        const code = normalizePromoCode(maCodeKhuyenMai ?? legacyCode);
        if (code) {
          const updated = await applyBookingVoucher(pool, maDonGiat, code, req.user.MaNhanVien);
          if (updated) order = { ...updated, AutoAppliedVoucher: code };
        }
      } catch (err) {
        order.AutoVoucherWarning = err.message;
      }
    }

    return res.json({
      success: true,
      data: cleanOrderNote(order ? { ...detail, ...order } : detail ?? null),
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateOrderStatus(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const trangThaiMoi = toNullableString(req.body.trangThaiMoi ?? req.body.TrangThaiMoi);

    if (!trangThaiMoi) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn trạng thái mới cho đơn giặt.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('TrangThaiMoi', sql.NVarChar(30), trangThaiMoi)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_ChuyenTrangThaiDon');

    let order = result.recordset?.[0] ?? null;
    if (!order) {
      const check = await pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query('SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat');
      order = check.recordset?.[0] ?? null;
    }

    return res.json({
      success: true,
      data: order,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function payOrder(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const phuongThucThanhToan = toNullableString(
      req.body.phuongThucThanhToan ?? req.body.PhuongThucThanhToan
    );
    const maCaLamViec = toNullableString(req.body.maCaLamViec ?? req.body.MaCaLamViec);
    const traDoParsed = parseBoolean(req.body.traDoNgay ?? req.body.TraDoNgay, false);
    const rawDiem = req.body.diemSuDung ?? req.body.DiemSuDung;
    const diemParsed =
      rawDiem === undefined || rawDiem === null || rawDiem === ''
        ? { valid: true, value: 0 }
        : parseStrictNumber(rawDiem);

    if (!traDoParsed.valid) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_BOOLEAN',
        field: 'traDoNgay',
        message: 'Giá trị cờ trả đồ ngay không hợp lệ (chỉ chấp nhận true/false).',
      });
    }

    if (
      !diemParsed.valid ||
      !Number.isInteger(diemParsed.value) ||
      diemParsed.value < 0 ||
      diemParsed.value % 100 !== 0
    ) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_POINTS',
        field: 'diemSuDung',
        message: 'Số điểm sử dụng phải là bội số không âm của 100 (100 điểm = 1.000đ).',
      });
    }

    if (!phuongThucThanhToan || !['Tiền mặt', 'Chuyển khoản'].includes(phuongThucThanhToan)) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        field: 'phuongThucThanhToan',
        message: 'Phương thức thanh toán đơn lẻ chỉ chấp nhận Tiền mặt hoặc Chuyển khoản.',
      });
    }

    if (!maCaLamViec) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn ca làm việc đang mở.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('PhuongThucThanhToan', sql.NVarChar(30), phuongThucThanhToan)
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .input('DiemSuDung', sql.Int, diemParsed.value)
      .input('TraDoNgay', sql.Bit, traDoParsed.value ? 1 : 0)
      .execute('dbo.sp_ThanhToanDonGiat');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateOrderShelf(req, res, next) {
  try {
    const shelf = req.body.viTriKeLuuKho;
    if (shelf !== null && (typeof shelf !== 'string' || shelf.trim().length > 30)) {
      return res.status(400).json({ success: false, message: 'Vị trí kệ phải có tối đa 30 ký tự.' });
    }
    const pool = await getPool();
    const result = await pool.request()
      .input('MaDonGiat', sql.VarChar(20), req.params.maDonGiat)
      .input('ViTri', sql.NVarChar(30), shelf?.trim() || null)
      .input('MaNhanVien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatViTriKe');
    return res.json({ success: true, data: result.recordset[0] });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
