import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';

export async function listShiftCatalog(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query('SELECT * FROM dbo.CA ORDER BY GioBatDau');
    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listShifts(req, res, next) {
  try {
    const { paged, page: rawPage, limit: rawLimit } = req.query;
    const pool = await getPool();

    if (paged === '1') {
      const page = Math.max(1, parseInt(rawPage, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(rawLimit, 10) || 30));
      const offset = (page - 1) * limit;

      const result = await pool
        .request()
        .input('Offset', sql.Int, offset)
        .input('Limit', sql.Int, limit)
        .query(
          `SELECT *, COUNT(*) OVER() AS TotalCount
           FROM dbo.vw_DoiSoatCaLamViec
           ORDER BY NgayLamViec DESC, GioBatDau DESC
           OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY`
        );

      const rows = result.recordset ?? [];
      const total = rows.length > 0 ? Number(rows[0].TotalCount) : 0;
      const items = rows.map(({ TotalCount, ...rest }) => rest);

      return res.json({
        success: true,
        data: {
          items,
          total,
          page,
          limit,
          hasMore: offset + items.length < total,
        },
      });
    }

    const result = await pool
      .request()
      .query('SELECT * FROM dbo.vw_DoiSoatCaLamViec ORDER BY NgayLamViec DESC, GioBatDau DESC');
    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getCurrentShifts(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT * FROM dbo.vw_DoiSoatCaLamViec
       WHERE TrangThaiChotCa = N'Đang mở ca'
       ORDER BY NgayLamViec DESC, GioBatDau DESC`
    );
    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function openShift(req, res, next) {
  try {
    const maCa = req.body.maCa ?? req.body.MaCa;
    if (!maCa) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn ca làm việc cần mở.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaCaLamViec', sql.VarChar(20), null)
      .input('MaCa', sql.VarChar(10), maCa)
      .input('MaNhanVien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_MoCaLamViec');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function closeShift(req, res, next) {
  try {
    const { maCaLamViec } = req.params;
    const soTienThucNhan = Number(req.body.soTienThucNhan ?? req.body.SoTienThucNhan);

    if (Number.isNaN(soTienThucNhan) || soTienThucNhan < 0) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập số tiền thực nhận hợp lệ (>= 0).',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('SoTienThucNhan', sql.Decimal(14, 0), soTienThucNhan)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_ChotVaBanGiaoCa');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function reconcileShift(req, res, next) {
  try {
    const { maCaLamViec } = req.params;
    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_DoiSoatCaChuTiem');

    let shift = result.recordset?.[0] ?? null;
    if (!shift) {
      const check = await pool
        .request()
        .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
        .query('SELECT * FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = @MaCaLamViec');
      shift = check.recordset?.[0] ?? null;
    }

    return res.json({
      success: true,
      data: shift,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
