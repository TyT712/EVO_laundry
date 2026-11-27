import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { generateCode } from '../utils/helpers.js';

export async function listServices(req, res, next) {
  try {
    const includeAll = req.query.all === '1' || req.query.all === 'true';
    const pool = await getPool();

    const queryText = includeAll
      ? `SELECT MaDichVu, NhomDichVu, TenDichVu, DonViTinh, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung
         FROM dbo.DICHVU
         ORDER BY NhomDichVu, MaDichVu`
      : `SELECT MaDichVu, NhomDichVu, TenDichVu, DonViTinh, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung
         FROM dbo.DICHVU
         WHERE TrangThaiApDung = N'Đang áp dụng'
         ORDER BY NhomDichVu, MaDichVu`;

    const result = await pool.request().query(queryText);
    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createService(req, res, next) {
  try {
    const maDichVu = (req.body.maDichVu ?? req.body.MaDichVu ?? '').trim() || generateCode('DV');
    const nhomDichVu = req.body.nhomDichVu ?? req.body.NhomDichVu;
    const tenDichVu = req.body.tenDichVu ?? req.body.TenDichVu;
    const donViTinh = req.body.donViTinh ?? req.body.DonViTinh;
    const donGiaNiemYet = Number(req.body.donGiaNiemYet ?? req.body.DonGiaNiemYet);
    const mucGiaToiThieu = Number(req.body.mucGiaToiThieu ?? req.body.MucGiaToiThieu ?? 0);

    if (!nhomDichVu || !tenDichVu || !donViTinh || Number.isNaN(donGiaNiemYet) || Number.isNaN(mucGiaToiThieu)) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ thông tin dịch vụ và đơn giá hợp lệ.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDichVu', sql.VarChar(20), maDichVu)
      .input('NhomDichVu', sql.NVarChar(30), nhomDichVu)
      .input('TenDichVu', sql.NVarChar(100), tenDichVu)
      .input('DonViTinh', sql.NVarChar(20), donViTinh)
      .input('DonGiaNiemYet', sql.Decimal(12, 0), donGiaNiemYet)
      .input('MucGiaToiThieu', sql.Decimal(12, 0), mucGiaToiThieu)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_ThemDichVuMoi');

    let service = result.recordset?.[0] ?? null;
    if (!service) {
      const check = await pool
        .request()
        .input('MaDichVu', sql.VarChar(20), maDichVu)
        .query('SELECT * FROM dbo.DICHVU WHERE MaDichVu = @MaDichVu');
      service = check.recordset?.[0] ?? null;
    }

    return res.status(201).json({
      success: true,
      data: service,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateServicePrice(req, res, next) {
  try {
    const { maDichVu } = req.params;
    const donGiaMoi = Number(req.body.donGiaMoi ?? req.body.DonGiaMoi);
    const mucGiaToiThieuMoi = Number(req.body.mucGiaToiThieuMoi ?? req.body.MucGiaToiThieuMoi ?? 0);

    if (Number.isNaN(donGiaMoi) || Number.isNaN(mucGiaToiThieuMoi)) {
      return res.status(400).json({
        success: false,
        message: 'Đơn giá mới và mức giá tối thiểu mới phải là số hợp lệ.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDichVu', sql.VarChar(20), maDichVu)
      .input('DonGiaMoi', sql.Decimal(12, 0), donGiaMoi)
      .input('MucGiaToiThieuMoi', sql.Decimal(12, 0), mucGiaToiThieuMoi)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatBangGiaDichVu');

    let service = result.recordset?.[0] ?? null;
    if (!service) {
      const check = await pool
        .request()
        .input('MaDichVu', sql.VarChar(20), maDichVu)
        .query('SELECT * FROM dbo.DICHVU WHERE MaDichVu = @MaDichVu');
      service = check.recordset?.[0] ?? null;
    }

    return res.json({
      success: true,
      data: service,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateServiceStatus(req, res, next) {
  try {
    const { maDichVu } = req.params;
    const trangThaiApDung = req.body.trangThaiApDung ?? req.body.TrangThaiApDung;

    if (!trangThaiApDung) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn trạng thái áp dụng mới.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDichVu', sql.VarChar(20), maDichVu)
      .input('TrangThaiApDung', sql.NVarChar(30), trangThaiApDung)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_DoiTrangThaiDichVu');

    let service = result.recordset?.[0] ?? null;
    if (!service) {
      const check = await pool
        .request()
        .input('MaDichVu', sql.VarChar(20), maDichVu)
        .query('SELECT * FROM dbo.DICHVU WHERE MaDichVu = @MaDichVu');
      service = check.recordset?.[0] ?? null;
    }

    return res.json({
      success: true,
      data: service,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
