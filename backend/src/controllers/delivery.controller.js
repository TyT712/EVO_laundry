import { getPool, queryWithSessionContext, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { fetchDeliveries } from '../services/deliveryPriority.service.js';
import {
  generateCode,
  nowHueSqlDate,
  parseBoolean,
  parseStrictSqlDate,
  toNullableString,
} from '../utils/helpers.js';
import { getOrLoadReadCache, makeReadCacheKey } from '../services/readCache.service.js';

export async function listDeliveries(req, res, next) {
  try {
    const key = makeReadCacheKey('listDeliveries', req, { scoped: true });
    const payload = await getOrLoadReadCache(key, req, 60_000, () =>
      fetchDeliveries(req.query, req.user)
    );
    return res.json(payload);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listShippers(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT MaNhanVien, HoTen, SoDienThoai
       FROM dbo.NHANVIEN
       WHERE VaiTro = N'Nhân viên giao hàng' AND TrangThaiLamViec = N'Đang làm việc'
       ORDER BY MaNhanVien`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createDelivery(req, res, next) {
  try {
    const maYeuCauGiaoNhan =
      toNullableString(req.body.maYeuCauGiaoNhan ?? req.body.MaYeuCauGiaoNhan) || generateCode('YC');
    const maDonGiat = toNullableString(req.body.maDonGiat ?? req.body.MaDonGiat);
    const loaiLuot = toNullableString(req.body.loaiLuot ?? req.body.LoaiLuot);
    const diaChiLayGiao = String(req.body.diaChiLayGiao ?? req.body.DiaChiLayGiao ?? '').trim();
    const soDienThoaiNhan = String(req.body.soDienThoaiNhan ?? req.body.SoDienThoaiNhan ?? '').trim();
    const maNhanVienShipper = toNullableString(
      req.body.maNhanVienShipper ?? req.body.MaNhanVienShipper
    );
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    // R11 & R12: Kiểm tra chặt định dạng ngày hẹn & boolean thu hộ
    const parsedHen = parseStrictSqlDate(req.body.thoiGianHen ?? req.body.ThoiGianHen);
    if (!parsedHen.valid) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_DELIVERY_DATE',
        field: 'thoiGianHen',
        message: 'Thời gian hẹn giao nhận không đúng định dạng ngày giờ hợp lệ.',
      });
    }
    const thoiGianHen = parsedHen.provided
      ? parsedHen.value
      : nowHueSqlDate(2 * 60 * 60 * 1000);

    const parsedCod = parseBoolean(req.body.thuHoTienDon ?? req.body.ThuHoTienDon, false);
    if (!parsedCod.valid) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_BOOLEAN',
        field: 'thuHoTienDon',
        message: 'Giá trị cờ thu hộ COD không hợp lệ (chỉ chấp nhận true/false).',
      });
    }

    if (!maDonGiat || !loaiLuot || !diaChiLayGiao || !soDienThoaiNhan) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ mã đơn giặt, loại lượt, địa chỉ và SĐT nhận.',
      });
    }

    const pool = await getPool();
    const orderResult = await pool.request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .query('SELECT MaHopDong, MaBangKe FROM dbo.vw_DonGiatSay_Nguon WHERE MaDonGiat = @MaDonGiat');
    const order = orderResult.recordset?.[0];
    if (order?.MaBangKe) {
      return res.status(409).json({ success: false, code: 'SQL_50978',
        message: 'Đơn đã chốt bảng kê B2B, không thể phát sinh thêm phí giao nhận.' });
    }
    if (order?.MaHopDong && parsedCod.value) {
      return res.status(409).json({ success: false, code: 'B2B_STATEMENT_REQUIRED',
        message: 'Đơn hợp đồng B2B thu tiền qua bảng kê, không thu hộ COD riêng.' });
    }
    const result = await pool
      .request()
      .input('MaYeuCauGiaoNhan', sql.VarChar(20), maYeuCauGiaoNhan)
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('LoaiLuot', sql.NVarChar(30), loaiLuot)
      .input('DiaChiLayGiao', sql.NVarChar(255), diaChiLayGiao)
      .input('SoDienThoaiNhan', sql.VarChar(15), soDienThoaiNhan)
      .input('ThoiGianHen', sql.DateTime2(0), thoiGianHen)
      .input('MaNhanVienShipper', sql.VarChar(20), maNhanVienShipper)
      .input('ThuHoTienDon', sql.Bit, parsedCod.value ? 1 : 0)
      .input('GhiChu', sql.NVarChar(255), ghiChu)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_TaoYeuCauGiaoNhan');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateDeliveryStatus(req, res, next) {
  try {
    const { maYeuCau } = req.params;
    const trangThaiMoi = toNullableString(req.body.trangThaiMoi ?? req.body.TrangThaiMoi);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);
    const maNhanVienShipper = toNullableString(
      req.body.maNhanVienShipper ?? req.body.MaNhanVienShipper
    );

    const soTuiNhan = req.body.soTuiNhan ?? null;
    const lyDo = toNullableString(req.body.lyDoThatBai);
    const banGiao = toNullableString(req.body.ghiChuBanGiao);
    const henLai = parseStrictSqlDate(req.body.thoiGianHenLaiDeXuat);
    const xacNhan = req.body.xacNhanDaThuCOD;
    if (!henLai.valid || (xacNhan !== undefined && typeof xacNhan !== 'boolean')
        || (soTuiNhan !== null && (!Number.isInteger(soTuiNhan) || soTuiNhan < 1 || soTuiNhan > 2147483647))
        || (trangThaiMoi === 'Đã lấy đồ' && soTuiNhan === null)
        || (trangThaiMoi === 'Giao thất bại' && !lyDo) || lyDo?.length > 255 || banGiao?.length > 255) {
      return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Dữ liệu giao nhận không hợp lệ.' });
    }

    if (!trangThaiMoi) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn trạng thái giao nhận mới.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaYeuCauGiaoNhan', sql.VarChar(20), maYeuCau)
      .input('TrangThaiMoi', sql.NVarChar(40), trangThaiMoi)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .input('MaShipperPhanCong', sql.VarChar(20), maNhanVienShipper)
      .input('GhiChu', sql.NVarChar(255), ghiChu)
      .input('SoTuiNhan', sql.Int, soTuiNhan)
      .input('LyDoThatBai', sql.NVarChar(255), lyDo)
      .input('GhiChuBanGiao', sql.NVarChar(255), banGiao)
      .input('ThoiGianHenLaiDeXuat', sql.DateTime2(0), henLai.value ?? null)
      .input('XacNhanDaThuCOD', sql.Bit, xacNhan === true)
      .execute('dbo.sp_CapNhatTrangThaiGiaoNhan');

    let delivery = result.recordset?.[0] ?? null;
    if (!delivery) {
      const check = await queryWithSessionContext(
        pool,
        req.user.MaNhanVien,
        'SELECT * FROM dbo.vw_LichGiaoNhanShipper WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan',
        (request) => request.input('MaYeuCauGiaoNhan', sql.VarChar(20), maYeuCau)
      );
      delivery = check.recordset?.[0] ?? null;
    }

    return res.json({
      success: true,
      data: delivery,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function settleDeliveryCod(req, res, next) {
  try {
    const { maYeuCau } = req.params;
    const maCaLamViec = toNullableString(req.body.maCaLamViec ?? req.body.MaCaLamViec);
    const phuongThucThanhToan =
      toNullableString(req.body.phuongThucThanhToan ?? req.body.PhuongThucThanhToan) || 'Tiền mặt';

    if (!maCaLamViec) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn ca làm việc đang mở để quy tiền thu hộ COD.',
      });
    }

    if (phuongThucThanhToan !== 'Tiền mặt') {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        field: 'phuongThucThanhToan',
        message: 'Quy tiền thu hộ COD vào két ca chỉ hỗ trợ phương thức Tiền mặt.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaYeuCauGiaoNhan', sql.VarChar(20), maYeuCau)
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_QuyTienThuHoVaoCa');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function claimDelivery(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('MaYeuCauGiaoNhan', sql.VarChar(20), req.params.maYeuCau)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_NhanLuotGiaoNhan');
    return res.json({ success: true, data: result.recordset[0] });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function deliveryTimeline(req, res, next) {
  try {
    const pool = await getPool();
    const result = await queryWithSessionContext(pool, req.user.MaNhanVien, `
      SELECT ls.* FROM dbo.vw_LichSuGiaoNhan ls
      JOIN dbo.vw_LichGiaoNhanShipper yc ON yc.MaYeuCauGiaoNhan = ls.MaYeuCauGiaoNhan
      WHERE ls.MaYeuCauGiaoNhan = @Ma AND (@Shipper IS NULL OR yc.MaNhanVienGiaoHang = @Shipper)
      ORDER BY ls.ThoiDiemCapNhat DESC, ls.MaLichSuGiaoNhan DESC`, (q) => q
      .input('Ma', sql.VarChar(20), req.params.maYeuCau)
      .input('Shipper', sql.VarChar(20), req.user.VaiTro === 'Nhân viên giao hàng' ? req.user.MaNhanVien : null));
    if (!result.recordset.length) return res.status(404).json({ success: false, message: 'Không tìm thấy lượt giao nhận.' });
    return res.json({ success: true, data: result.recordset });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function settleDeliveryCodBatch(req, res, next) {
  try {
    const ids = req.body.maYeuCauGiaoNhans ?? req.body.maYeuCaus;
    const ca = toNullableString(req.body.maCaLamViec);
    if (!ca || ca.length > 20 || !Array.isArray(ids) || ids.length < 1 || ids.length > 100
        || ids.some((id) => typeof id !== 'string' || !/^[a-z0-9_-]{1,20}$/i.test(id))
        || (req.body.phuongThucThanhToan ?? 'Tiền mặt') !== 'Tiền mặt') {
      return res.status(400).json({ success: false, message: 'Danh sách lượt hoặc ca thu COD không hợp lệ.' });
    }
    const pool = await getPool();
    const result = await pool.request()
      .input('DanhSach', sql.NVarChar(sql.MAX), JSON.stringify(ids))
      .input('MaCaLamViec', sql.VarChar(20), ca)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_QuyTienThuHoVaoCaTheoLo');
    return res.json({
      success: true,
      data: result.recordset,
      shiftSummary: result.recordsets?.[1]?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
