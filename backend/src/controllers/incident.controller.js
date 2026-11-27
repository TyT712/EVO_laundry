import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { toNullableString } from '../utils/helpers.js';

export async function listIncidents(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT
          sc.*,
          dg.TenKhachHang,
          dg.SoDienThoaiKhach,
          dg.TongTienDichVu,
          dg.TongTienThanhToan,
          dg.TrangThaiDon
       FROM dbo.SUCOBOITHUONG sc
       INNER JOIN dbo.vw_DonGiatSay_TongHop dg ON sc.MaDonGiat = dg.MaDonGiat
       ORDER BY sc.ThoiDiemGhiNhan DESC`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createIncident(req, res, next) {
  try {
    const maSuCo = toNullableString(req.body.maSuCo ?? req.body.MaSuCo);
    const maDonGiat = req.body.maDonGiat ?? req.body.MaDonGiat;
    const hangMucHuHong = (req.body.hangMucHuHong ?? req.body.HangMucHuHong ?? '').trim();
    const moTaNguyenNhan = (req.body.moTaNguyenNhan ?? req.body.MoTaNguyenNhan ?? '').trim();
    const mucTienBoiThuong = Number(
      req.body.mucTienBoiThuong ?? req.body.MucTienBoiThuong ?? 0
    );

    if (!maDonGiat || !hangMucHuHong || !moTaNguyenNhan || Number.isNaN(mucTienBoiThuong)) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ thông tin sự cố và mức tiền bồi thường.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaSuCo', sql.VarChar(20), maSuCo)
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('HangMucHuHong', sql.NVarChar(200), hangMucHuHong)
      .input('MoTaNguyenNhan', sql.NVarChar(500), moTaNguyenNhan)
      .input('MucTienBoiThuong', sql.Decimal(14, 0), mucTienBoiThuong)
      .input('MaNhanVienLap', sql.VarChar(20), req.user.MaNhanVien)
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
    const mucTienBoiThuong =
      mucTienRaw === undefined || mucTienRaw === null || mucTienRaw === ''
        ? null
        : Number(mucTienRaw);

    if (!trangThaiMoi || (mucTienBoiThuong !== null && Number.isNaN(mucTienBoiThuong))) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn trạng thái xử lý và mức tiền hợp lệ.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaSuCo', sql.VarChar(20), maSuCo)
      .input('TrangThaiMoi', sql.NVarChar(30), trangThaiMoi)
      .input('MucTienBoiThuong', sql.Decimal(14, 0), mucTienBoiThuong)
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
