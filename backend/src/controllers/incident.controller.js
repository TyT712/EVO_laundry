import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { generateCode, parseStrictNumber, toNullableString } from '../utils/helpers.js';
import { getOrLoadReadCache, makeReadCacheKey } from '../services/readCache.service.js';

export async function listIncidents(req, res, next) {
  try {
    const key = makeReadCacheKey('listIncidents', req);
    const data = await getOrLoadReadCache(key, req, 60_000, async () => {
      const statusFilter = toNullableString(req.query.status);
      const rawLimit = req.query.limit;
      const parsedLimit = rawLimit !== undefined && rawLimit !== '' ? parseInt(rawLimit, 10) : 200;
      const limit = Number.isInteger(parsedLimit)
        ? Math.min(500, Math.max(1, parsedLimit))
        : 200;

      const pool = await getPool();
      const request = pool.request().input('Limit', sql.Int, limit);
      const whereSql = statusFilter ? 'WHERE sc.TrangThaiXuLy = @StatusFilter ' : '';
      if (statusFilter) {
        request.input('StatusFilter', sql.NVarChar(30), statusFilter);
      }

      const result = await request.query(
        `SELECT TOP (@Limit)
            sc.*,
            dg.TenKhachHang,
            dg.SoDienThoaiKhach,
            dg.TongTienDichVu,
            dg.TongTienThanhToan,
            dg.TrangThaiDon
         FROM dbo.SUCOBOITHUONG sc
         INNER JOIN dbo.vw_DonGiatSay_TongHop dg ON sc.MaDonGiat = dg.MaDonGiat
         ${whereSql}ORDER BY sc.ThoiDiemGhiNhan DESC`
      );
      return result.recordset ?? [];
    });
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createIncident(req, res, next) {
  try {
    const maSuCo = toNullableString(req.body.maSuCo ?? req.body.MaSuCo) || generateCode('SC');
    const maDonGiat = toNullableString(req.body.maDonGiat ?? req.body.MaDonGiat);
    const hangMucHuHong = String(req.body.hangMucHuHong ?? req.body.HangMucHuHong ?? '').trim();
    const moTaNguyenNhan = String(req.body.moTaNguyenNhan ?? req.body.MoTaNguyenNhan ?? '').trim();
    const amtRaw = req.body.mucTienBoiThuong ?? req.body.MucTienBoiThuong;
    const amtParsed =
      amtRaw === undefined || amtRaw === null || amtRaw === ''
        ? { valid: true, value: 0 }
        : parseStrictNumber(amtRaw);

    if (!maDonGiat || !hangMucHuHong || !moTaNguyenNhan || !amtParsed.valid || amtParsed.value < 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ thông tin sự cố và mức tiền bồi thường hợp lệ (>= 0).',
      });
    }
    const mucTienBoiThuong = amtParsed.value;

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaSuCo', sql.VarChar(20), maSuCo)
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('HangMucHuHong', sql.NVarChar(200), hangMucHuHong)
      .input('MoTaNguyenNhan', sql.NVarChar(500), moTaNguyenNhan)
      .input('MucTienBoiThuong', sql.Decimal(14, 0), mucTienBoiThuong)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_LapHoSoSuCoBoiThuong');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateIncident(req, res, next) {
  try {
    const { maSuCo } = req.params;
    const trangThaiMoi = req.body.trangThaiMoi ?? req.body.TrangThaiMoi;
    const mucTienRaw = req.body.mucTienBoiThuong ?? req.body.MucTienBoiThuong;
    const hasMucTien = mucTienRaw !== undefined && mucTienRaw !== null && mucTienRaw !== '';
    const parsedMucTien = hasMucTien ? parseStrictNumber(mucTienRaw) : { valid: true, value: null };
    const mucTienBoiThuong = hasMucTien ? parsedMucTien.value : null;

    if (!trangThaiMoi || !parsedMucTien.valid || (mucTienBoiThuong !== null && mucTienBoiThuong < 0)) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn trạng thái xử lý và mức tiền hợp lệ (>= 0).',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaSuCo', sql.VarChar(20), maSuCo)
      .input('TrangThaiMoi', sql.NVarChar(30), trangThaiMoi)
      .input('MucTienDieuChinh', sql.Decimal(14, 0), mucTienBoiThuong)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_XuLySuCoBoiThuong');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
