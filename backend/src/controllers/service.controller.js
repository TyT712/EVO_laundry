import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { generateCode, parseStrictNumber } from '../utils/helpers.js';
import { getOrLoadReadCache, makeReadCacheKey } from '../services/readCache.service.js';

export async function listServiceGroups(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      'SELECT NhomDichVu, DonViTinh FROM dbo.NHOMDICHVU ORDER BY NhomDichVu'
    );
    return res.json({ success: true, data: result.recordset ?? [] });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listServices(req, res, next) {
  try {
    const key = makeReadCacheKey('listServices', req);
    const data = await getOrLoadReadCache(key, req, 300_000, async () => {
      const allValue = req.query.all ?? req.query.includeAll;
      const includeAll = allValue === '1' || allValue === 'true';
      const pool = await getPool();

      const queryText = includeAll
        ? `SELECT MaDichVu, NhomDichVu, TenDichVu, DonViTinh, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung
           FROM dbo.vw_DichVu
           ORDER BY NhomDichVu, MaDichVu`
        : `SELECT MaDichVu, NhomDichVu, TenDichVu, DonViTinh, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung
           FROM dbo.vw_DichVu
           WHERE TrangThaiApDung = N'Đang áp dụng'
           ORDER BY NhomDichVu, MaDichVu`;

      const result = await pool.request().query(queryText);
      return result.recordset ?? [];
    });
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createService(req, res, next) {
  try {
    const maDichVu = (req.body.maDichVu ?? req.body.MaDichVu ?? '').trim() || generateCode('DV');
    const nhomDichVu = req.body.nhomDichVu ?? req.body.NhomDichVu;
    const tenDichVu = req.body.tenDichVu ?? req.body.TenDichVu;
    const requestedUnit = req.body.donViTinh ?? req.body.DonViTinh;
    const donGiaParsed = parseStrictNumber(req.body.donGiaNiemYet ?? req.body.DonGiaNiemYet);
    const minRaw = req.body.mucGiaToiThieu ?? req.body.MucGiaToiThieu;
    const minParsed =
      minRaw === undefined || minRaw === null || minRaw === ''
        ? { valid: true, value: 0 }
        : parseStrictNumber(minRaw);

    if (!nhomDichVu || !tenDichVu || !donGiaParsed.valid || !minParsed.valid) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ thông tin dịch vụ và đơn giá hợp lệ.',
      });
    }
    const donGiaNiemYet = donGiaParsed.value;
    const mucGiaToiThieu = minParsed.value;

    const pool = await getPool();
    const groupResult = await pool.request()
      .input('NhomDichVu', sql.NVarChar(30), nhomDichVu)
      .query('SELECT DonViTinh FROM dbo.NHOMDICHVU WHERE NhomDichVu = @NhomDichVu');
    const donViTinh = groupResult.recordset?.[0]?.DonViTinh;
    if (!donViTinh || (requestedUnit != null && requestedUnit !== donViTinh)) {
      return res.status(400).json({ success: false, code: 'INVALID_SERVICE_GROUP', field: 'nhomDichVu',
        message: 'Nhóm dịch vụ hoặc đơn vị tính không khớp danh mục.' });
    }
    const result = await pool
      .request()
      .input('MaDichVu', sql.VarChar(20), maDichVu)
      .input('NhomDichVu', sql.NVarChar(30), nhomDichVu)
      .input('TenDichVu', sql.NVarChar(100), tenDichVu)
      .input('DonGiaNiemYet', sql.Decimal(12, 0), donGiaNiemYet)
      .input('MucGiaToiThieu', sql.Decimal(12, 0), mucGiaToiThieu)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_ThemDichVuMoi');

    let service = result.recordset?.[0] ?? null;
    if (!service) {
      const check = await pool
        .request()
        .input('MaDichVu', sql.VarChar(20), maDichVu)
        .query('SELECT * FROM dbo.vw_DichVu WHERE MaDichVu = @MaDichVu');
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
    const donGiaParsed = parseStrictNumber(req.body.donGiaMoi ?? req.body.DonGiaMoi);
    const minRaw = req.body.mucGiaToiThieuMoi ?? req.body.MucGiaToiThieuMoi;
    const minParsed =
      minRaw === undefined || minRaw === null || minRaw === ''
        ? { valid: true, value: 0 }
        : parseStrictNumber(minRaw);

    if (!donGiaParsed.valid || !minParsed.valid) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Đơn giá mới và mức giá tối thiểu mới phải là số hợp lệ.',
      });
    }
    const donGiaMoi = donGiaParsed.value;
    const mucGiaToiThieuMoi = minParsed.value;

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDichVu', sql.VarChar(20), maDichVu)
      .input('DonGiaNiemYetMoi', sql.Decimal(12, 0), donGiaMoi)
      .input('MucGiaToiThieuMoi', sql.Decimal(12, 0), mucGiaToiThieuMoi)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatBangGiaDichVu');

    let service = result.recordset?.[0] ?? null;
    if (!service) {
      const check = await pool
        .request()
        .input('MaDichVu', sql.VarChar(20), maDichVu)
        .query('SELECT * FROM dbo.vw_DichVu WHERE MaDichVu = @MaDichVu');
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
      .input('TrangThaiMoi', sql.NVarChar(30), trangThaiApDung)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_DoiTrangThaiDichVu');

    let service = result.recordset?.[0] ?? null;
    if (!service) {
      const check = await pool
        .request()
        .input('MaDichVu', sql.VarChar(20), maDichVu)
        .query('SELECT * FROM dbo.vw_DichVu WHERE MaDichVu = @MaDichVu');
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
