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
    const { paged, page: rawPage, limit: rawLimit, status } = req.query;
    const pool = await getPool();

    if (paged === '1') {
      const page = Math.max(1, parseInt(rawPage, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(rawLimit, 10) || 30));
      const offset = (page - 1) * limit;

      const trimmedStatus = status && status !== 'Tất cả' ? String(status).trim() : null;
      const whereClause = trimmedStatus ? 'WHERE clv.TrangThaiChotCa = @Status' : '';

      const totalReq = pool.request();
      if (trimmedStatus) totalReq.input('Status', sql.NVarChar(30), trimmedStatus);
      const totalRes = await totalReq.query(
        `SELECT COUNT(*) AS TotalCount FROM dbo.CALAMVIEC clv ${whereClause}`
      );
      const total = Number(totalRes.recordset?.[0]?.TotalCount ?? 0);

      let items = [];
      if (total > 0 && offset < total) {
        const listReq = pool
          .request()
          .input('Offset', sql.Int, offset)
          .input('Limit', sql.Int, limit);
        if (trimmedStatus) listReq.input('Status', sql.NVarChar(30), trimmedStatus);

        const itemsRes = await listReq.query(
          `WITH PagedShifts AS (
              SELECT clv.MaCaLamViec
              FROM dbo.CALAMVIEC clv
              INNER JOIN dbo.CA c ON clv.MaCa = c.MaCa
              ${whereClause}
              ORDER BY clv.NgayLamViec DESC, c.GioBatDau DESC
              OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
           )
           SELECT v.*
           FROM PagedShifts ps
           INNER JOIN dbo.vw_DoiSoatCaLamViec v ON ps.MaCaLamViec = v.MaCaLamViec
           ORDER BY v.NgayLamViec DESC, v.GioBatDau DESC`
        );
        items = itemsRes.recordset ?? [];
      }

      const statsRes = await pool.request().query(
        `SELECT
            COUNT(*) AS totalAll,
            SUM(CASE WHEN TrangThaiChotCa = N'Đang mở ca' THEN 1 ELSE 0 END) AS openCount,
            SUM(CASE WHEN TrangThaiChotCa = N'Đã chốt ca' THEN 1 ELSE 0 END) AS waitingCount,
            SUM(CASE WHEN TrangThaiChotCa = N'Đã đối soát' THEN 1 ELSE 0 END) AS reconciledCount,
            ISNULL(SUM(CASE WHEN SoTienThucNhan IS NOT NULL THEN (SoTienThucNhan - SoTienTheoSo) ELSE 0 END), 0) AS totalDiff
         FROM dbo.CALAMVIEC`
      );
      const st = statsRes.recordset?.[0] ?? {};

      return res.json({
        success: true,
        data: {
          items,
          total,
          page,
          limit,
          hasMore: offset + items.length < total,
          stats: {
            totalAll: Number(st.totalAll ?? 0),
            openCount: Number(st.openCount ?? 0),
            waitingCount: Number(st.waitingCount ?? 0),
            reconciledCount: Number(st.reconciledCount ?? 0),
            totalDiff: Number(st.totalDiff ?? 0),
          },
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
