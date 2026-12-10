import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { parseBoolean } from '../utils/helpers.js';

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
    const {
      paged,
      page: rawPage,
      limit: rawLimit,
      status,
      month,
      range,
      maNhanVien,
      maCa,
      search,
    } = req.query;
    const pool = await getPool();
    const isOwner = req.user?.VaiTro === 'Chủ tiệm';
    const currentMaNV = req.user?.MaNhanVien || '';

    if (paged === '1') {
      const page = Math.max(1, parseInt(rawPage, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(rawLimit, 10) || 30));
      const offset = (page - 1) * limit;

      const trimmedStatus = status && status !== 'Tất cả' ? String(status).trim() : null;
      const trimmedMonth =
        month && /^\d{4}-\d{2}$/.test(String(month).trim()) ? String(month).trim() : null;
      const monthStartStr = trimmedMonth ? `${trimmedMonth}-01` : null;
      const trimmedRange = ['7d', '30d', 'all'].includes(String(range || '').trim())
        ? String(range).trim()
        : null;
      const filterMaNV = isOwner && maNhanVien ? String(maNhanVien).trim() : null;
      const filterMaCa = maCa && maCa !== 'Tất cả' ? String(maCa).trim() : null;
      const trimmedSearch = search ? String(search).trim() : '';

      const listConds = [];
      const statsConds = [];
      const bindings = [];

      if (!isOwner && currentMaNV) {
        bindings.push(['CurrentMaNV', sql.VarChar(20), currentMaNV]);
        listConds.push('clv.MaNhanVien = @CurrentMaNV');
        statsConds.push('clv.MaNhanVien = @CurrentMaNV');
      } else if (filterMaNV) {
        bindings.push(['FilterMaNV', sql.VarChar(20), filterMaNV]);
        listConds.push('clv.MaNhanVien = @FilterMaNV');
        statsConds.push('clv.MaNhanVien = @FilterMaNV');
      }

      if (monthStartStr) {
        bindings.push(['MonthStart', sql.VarChar(10), monthStartStr]);
        const monthSql =
          'clv.NgayLamViec >= CAST(@MonthStart AS DATE) AND clv.NgayLamViec < DATEADD(MONTH, 1, CAST(@MonthStart AS DATE))';
        listConds.push(monthSql);
        statsConds.push(monthSql);
      } else if (trimmedRange === '7d' || trimmedRange === '30d') {
        const daysBack = trimmedRange === '7d' ? -7 : -30;
        const rangeSql = `clv.NgayLamViec >= DATEADD(DAY, ${daysBack}, CAST(SYSDATETIME() AS DATE))`;
        listConds.push(rangeSql);
        statsConds.push(rangeSql);
      }

      if (filterMaCa) {
        bindings.push(['FilterMaCa', sql.VarChar(20), filterMaCa]);
        listConds.push('clv.MaCa = @FilterMaCa');
        statsConds.push('clv.MaCa = @FilterMaCa');
      }

      if (trimmedSearch) {
        bindings.push(['Search', sql.NVarChar(120), `%${trimmedSearch}%`]);
        const searchSql = '(clv.MaCaLamViec LIKE @Search OR nv.HoTen LIKE @Search)';
        listConds.push(searchSql);
        statsConds.push(searchSql);
      }

      if (trimmedStatus) {
        bindings.push(['Status', sql.NVarChar(30), trimmedStatus]);
        listConds.push('clv.TrangThaiChotCa = @Status');
      }

      const listWhere = listConds.length > 0 ? `WHERE ${listConds.join(' AND ')}` : '';
      const statsWhere = statsConds.length > 0 ? `WHERE ${statsConds.join(' AND ')}` : '';
      const staffJoin = trimmedSearch
        ? 'INNER JOIN dbo.NHANVIEN nv ON clv.MaNhanVien = nv.MaNhanVien'
        : '';

      const bindParams = (reqObj) => {
        for (const [name, type, val] of bindings) {
          reqObj.input(name, type, val);
        }
        return reqObj;
      };

      const totalRes = await bindParams(pool.request()).query(
        `SELECT COUNT(*) AS TotalCount
         FROM dbo.CALAMVIEC clv
         ${staffJoin}
         ${listWhere}`
      );
      const total = Number(totalRes.recordset?.[0]?.TotalCount ?? 0);

      let items = [];
      if (total > 0 && offset < total) {
        const itemsRes = await bindParams(pool.request())
          .input('Offset', sql.Int, offset)
          .input('Limit', sql.Int, limit)
          .query(
            `WITH PagedShifts AS (
                SELECT clv.MaCaLamViec
                FROM dbo.CALAMVIEC clv
                INNER JOIN dbo.CA c ON clv.MaCa = c.MaCa
                ${staffJoin}
                ${listWhere}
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

      const statsRes = await bindParams(pool.request()).query(
        `SELECT
            COUNT(*) AS totalAll,
            SUM(CASE WHEN clv.TrangThaiChotCa = N'Đang mở ca' THEN 1 ELSE 0 END) AS openCount,
            SUM(CASE WHEN clv.TrangThaiChotCa = N'Đã chốt ca' THEN 1 ELSE 0 END) AS waitingCount,
            SUM(CASE WHEN clv.TrangThaiChotCa = N'Đã đối soát' THEN 1 ELSE 0 END) AS reconciledCount,
            ISNULL(SUM(CASE WHEN clv.SoTienThucNhan IS NOT NULL THEN (clv.SoTienThucNhan - clv.SoTienTheoSo) ELSE 0 END), 0) AS totalDiff
         FROM dbo.CALAMVIEC clv
         ${staffJoin}
         ${statsWhere}`
      );
      const st = statsRes.recordset?.[0] ?? {};

      const monthsReq = pool.request();
      let monthsWhere = '';
      if (!isOwner && currentMaNV) {
        monthsReq.input('CurrentMaNV', sql.VarChar(20), currentMaNV);
        monthsWhere = 'WHERE MaNhanVien = @CurrentMaNV';
      }
      const monthsRes = await monthsReq.query(
        `SELECT DISTINCT CONVERT(VARCHAR(7), NgayLamViec, 23) AS Thang
         FROM dbo.CALAMVIEC
         ${monthsWhere}
         ORDER BY Thang DESC`
      );
      const availableMonths = (monthsRes.recordset ?? []).map((r) => r.Thang).filter(Boolean);

      let staffOptions = [];
      if (isOwner) {
        const staffRes = await pool.request().query(
          `SELECT DISTINCT nv.MaNhanVien, nv.HoTen
           FROM dbo.CALAMVIEC clv
           INNER JOIN dbo.NHANVIEN nv ON clv.MaNhanVien = nv.MaNhanVien
           ORDER BY nv.HoTen`
        );
        staffOptions = staffRes.recordset ?? [];
      }

      return res.json({
        success: true,
        data: {
          items,
          total,
          page,
          limit,
          hasMore: offset + items.length < total,
          availableMonths,
          staffOptions,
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

    const reqNonPaged = pool.request();
    let nonPagedWhere = '';
    if (!isOwner && currentMaNV) {
      reqNonPaged.input('CurrentMaNV', sql.VarChar(20), currentMaNV);
      nonPagedWhere = 'WHERE MaNhanVien = @CurrentMaNV';
    }
    const result = await reqNonPaged.query(
      `SELECT * FROM dbo.vw_DoiSoatCaLamViec ${nonPagedWhere} ORDER BY NgayLamViec DESC, GioBatDau DESC`
    );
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
    // Bất biến toàn hệ thống (trigger trg_CaLamViec_BaoVeTrangThai): tối đa 1 ca Đang mở ca.
    // Giữ nguyên định dạng mảng (0 hoặc 1 phần tử) để tương thích ngược với toàn bộ client.
    const result = await pool.request().query(
      `SELECT TOP (1)
          v.*,
          CAST(CASE
              WHEN v.NgayLamViec = CAST(SYSDATETIME() AS DATE)
               AND CAST(SYSDATETIME() AS TIME(0)) >= v.GioBatDau
               AND CAST(SYSDATETIME() AS TIME(0)) < v.GioKetThuc
              THEN 1 ELSE 0
          END AS BIT) AS LaCaHienTai,
          CAST(CASE
              WHEN v.NgayLamViec < CAST(SYSDATETIME() AS DATE)
              THEN 1 ELSE 0
          END AS BIT) AS LaCaQuaNgay
       FROM dbo.vw_DoiSoatCaLamViec v
       WHERE v.TrangThaiChotCa = N'Đang mở ca'
       ORDER BY LaCaHienTai DESC, v.NgayLamViec DESC, v.GioBatDau DESC`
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
    const offHoursParsed = parseBoolean(
      req.body.xacNhanNgoaiKhungGio ?? req.body.XacNhanNgoaiKhungGio,
      false
    );
    if (!offHoursParsed.valid) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_BOOLEAN',
        field: 'xacNhanNgoaiKhungGio',
        message: 'Giá trị xác nhận mở ca ngoài khung giờ không hợp lệ (chỉ chấp nhận true/false).',
      });
    }
    if (!maCa) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn ca làm việc cần mở.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaCaLamViec', sql.VarChar(20), null)
      .input('MaCa', sql.VarChar(10), maCa)
      .input('MaNhanVien', sql.VarChar(20), req.user.MaNhanVien)
      .input('XacNhanNgoaiKhungGio', sql.Bit, offHoursParsed.value ? 1 : 0)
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
    const rawCash = req.body.soTienThucNhan ?? req.body.SoTienThucNhan;

    if (rawCash === undefined || rawCash === null || String(rawCash).trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập số tiền mặt thực nhận (>= 0).',
      });
    }

    const soTienThucNhan = Number(rawCash);
    if (!Number.isFinite(soTienThucNhan) || soTienThucNhan < 0) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập số tiền thực nhận hợp lệ (>= 0).',
      });
    }

    const rawReason = String(
      req.body.ghiChuBanGiao ?? req.body.GhiChuBanGiao ?? ''
    ).trim();
    const ghiChuBanGiao = rawReason ? rawReason.slice(0, 300) : null;

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('SoTienThucNhan', sql.Decimal(14, 0), soTienThucNhan)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .input('GhiChuBanGiao', sql.NVarChar(300), ghiChuBanGiao)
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

export async function reopenShift(req, res, next) {
  try {
    const { maCaLamViec } = req.params;
    const lyDo = String(req.body.lyDo ?? req.body.LyDo ?? '').trim();

    if (!lyDo) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập lý do mở lại ca đã chốt.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('LyDo', sql.NVarChar(300), lyDo.slice(0, 300))
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_MoLaiCaChuTiem');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
