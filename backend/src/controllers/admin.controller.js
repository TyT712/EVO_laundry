import { getPool, sql, withDbRoleContext } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { generateCode, toNullableString } from '../utils/helpers.js';
import { getOrLoadReadCache, makeReadCacheKey } from '../services/readCache.service.js';

export { invalidateReadCache as invalidateAdminCache } from '../services/readCache.service.js';

export async function getActionAlerts(req, res, next) {
  try {
    const { recordsets } = await withDbRoleContext(
      { role: req.user.VaiTro, maNhanVien: req.user.MaNhanVien },
      (db) => db.request().execute('dbo.sp_TrungTamCanhBaoChuTiem'),
    );
    const [slaUrgent, lowStock, b2bRows, shiftVariance, pendingImports] = recordsets;
    const b2bAlerts = b2bRows.map((row) => ({
      ...row,
      LyDo: row.LyDoCanhBao,
      NgayHetHan: row.NgayKetThuc,
      TyLeDungHanMucPct: row.TyLeDungHanMuc === null ? null : row.TyLeDungHanMuc * 100,
    }));
    const alerts = { slaUrgent, lowStock, b2bAlerts, shiftVariance, pendingImports };
    const counts = Object.fromEntries(Object.entries(alerts).map(([key, rows]) => [key, rows.length]));
    counts.total = Object.values(counts).reduce((total, count) => total + count, 0);
    return res.json({ success: true, data: { ...alerts, counts } });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export function getCachedAdminData(key, req, loader) {
  return getOrLoadReadCache(key, req, 300_000, loader);
}

export async function getDashboard(req, res, next) {
  try {
    const data = await loadDashboard(req);

    return res.json({
      success: true,
      data,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export function loadDashboard(req) {
  return getCachedAdminData('dashboard', req, async () => {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT
          ISNULL((
            SELECT SUM(ISNULL(dg.TongTienThanhToan, 0))
            FROM dbo.vw_DonGiatSay_Nguon dg
            WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
              AND dg.ThoiDiemThanhToan >= CAST(SYSDATETIME() AS DATE)
              AND dg.ThoiDiemThanhToan < DATEADD(DAY, 1, CAST(SYSDATETIME() AS DATE))
          ), 0) AS DoanhThuHomNay,
          (
            SELECT COUNT(*)
            FROM dbo.DONGIATSAY
            WHERE TrangThaiDon IN (N'Tiếp nhận', N'Đang giặt', N'Đang sấy/là', N'Chờ trả hàng')
          ) AS SoDonDangXuLy,
          (
            SELECT COUNT(*)
            FROM dbo.VATTU
            WHERE SoLuongTon <= MucTonToiThieu
          ) AS SoVatTuCanhBao,
          (
            SELECT COUNT(*)
            FROM dbo.vw_CanhBaoDoTonQuaHan
            WHERE MaThanhLy IS NULL
          ) AS SoDonQuaHan,
          (
            SELECT COUNT(*)
            FROM dbo.PHIEUNHAPVATTU
            WHERE TrangThaiDuyet = N'Chờ duyệt'
          ) AS SoPhieuNhapChoDuyet,
          (
            SELECT COUNT(*)
            FROM dbo.SUCOBOITHUONG
            WHERE TrangThaiXuLy = N'Chờ duyệt'
          ) AS SoSuCoChoDuyet;

       SELECT CONVERT(CHAR(7), NgayLamViec, 120) AS Thang, COUNT(*) AS SoCa
       FROM dbo.CALAMVIEC
       WHERE TrangThaiChotCa <> N'Không giữ két'
       GROUP BY CONVERT(CHAR(7), NgayLamViec, 120)
       ORDER BY Thang ASC;`
    );

    const kpi = result.recordsets?.[0]?.[0] ?? {
      DoanhThuHomNay: 0,
      SoDonDangXuLy: 0,
      SoVatTuCanhBao: 0,
      SoDonQuaHan: 0,
      SoPhieuNhapChoDuyet: 0,
      SoSuCoChoDuyet: 0,
    };

    return {
      ...kpi,
      BaoCao14Ngay: [],
      CaTheoThang: result.recordsets?.[1] ?? [],
    };
  });
}

export async function getDailyReports(req, res, next) {
  try {
    const rawFrom = toNullableString(req.query.fromDate ?? req.query.from);
    const rawTo = toNullableString(req.query.toDate ?? req.query.to);
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

    if (rawFrom && !dateRegex.test(rawFrom)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_DATE_RANGE',
        field: 'fromDate',
        message: 'Tham số fromDate phải theo định dạng YYYY-MM-DD.',
      });
    }
    if (rawTo && !dateRegex.test(rawTo)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_DATE_RANGE',
        field: 'toDate',
        message: 'Tham số toDate phải theo định dạng YYYY-MM-DD.',
      });
    }

    const data = await loadDailyReports(req, rawFrom, rawTo);

    return res.json({
      success: true,
      data,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export function loadDailyReports(req, rawFrom, rawTo) {
  const cacheKey = `dailyReports:${rawFrom || '*'}:${rawTo || '*'}`;
  return getCachedAdminData(cacheKey, req, async () => {
    const pool = await getPool();
    const request = pool.request();
    const conds = [];
    if (rawFrom) {
      request.input('FromDate', sql.Date, rawFrom);
      conds.push('NgayBaoCao >= @FromDate');
    }
    if (rawTo) {
      request.input('ToDate', sql.Date, rawTo);
      conds.push('NgayBaoCao <= @ToDate');
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')} ` : '';
    const result = await request.query(
      `SELECT * FROM dbo.vw_BaoCaoTaiChinhTheoNgay ${whereSql}ORDER BY NgayBaoCao DESC`
    );
    return result.recordset ?? [];
  });
}

export async function getAuditLogs(req, res, next) {
  try {
    const key = makeReadCacheKey('getAuditLogs', req);
    const data = await getOrLoadReadCache(key, req, 60_000, async () => {
      const pool = await getPool();
      const result = await pool.request().query(
        `SELECT TOP 100
            nk.*,
            nv.HoTen AS TenNhanVien,
            nv.VaiTro
         FROM dbo.NHATKYTHAOTAC nk
         INNER JOIN dbo.NHANVIEN nv ON nk.MaNhanVien = nv.MaNhanVien
         ORDER BY nk.ThoiDiemThaoTac DESC, nk.MaNhatKy DESC`
      );
      return result.recordset ?? [];
    });
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listStaff(req, res, next) {
  try {
    const key = makeReadCacheKey('listStaff', req);
    const data = await getOrLoadReadCache(key, req, 60_000, async () => {
      const pool = await getPool();
      const result = await pool.request().query(
        `SELECT MaNhanVien, HoTen, SoDienThoai, SoCCCD, TenDangNhap, VaiTro, TrangThaiLamViec,
                LuongCoBan, DonGiaMoiCa, TyLeHoaHongDon, HoaHongMoiLuotShip
         FROM dbo.NHANVIEN
         ORDER BY MaNhanVien`
      );
      return result.recordset ?? [];
    });
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createStaff(req, res, next) {
  try {
    const maNhanVien =
      toNullableString(req.body.maNhanVien ?? req.body.MaNhanVien) || generateCode('NV');
    const hoTen = (req.body.hoTen ?? req.body.HoTen ?? '').trim();
    const soDienThoai = (req.body.soDienThoai ?? req.body.SoDienThoai ?? '').trim();
    const soCCCD = (req.body.soCCCD ?? req.body.SoCCCD ?? '').trim();
    const tenDangNhap = (req.body.tenDangNhap ?? req.body.TenDangNhap ?? '').trim();
    const matKhauRaw = String(req.body.matKhau ?? req.body.MatKhau ?? '');
    const vaiTro = req.body.vaiTro ?? req.body.VaiTro;

    if (!hoTen || !soDienThoai || !soCCCD || !tenDangNhap || !matKhauRaw || !vaiTro) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ thông tin nhân viên và mật khẩu.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaNhanVien', sql.VarChar(20), maNhanVien)
      .input('HoTen', sql.NVarChar(100), hoTen)
      .input('SoDienThoai', sql.VarChar(15), soDienThoai)
      .input('SoCCCD', sql.VarChar(20), soCCCD)
      .input('TenDangNhap', sql.VarChar(50), tenDangNhap)
      .input('MatKhau', sql.VarChar(255), matKhauRaw)
      .input('VaiTro', sql.NVarChar(30), vaiTro)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_ThemNhanVien');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateStaffStatus(req, res, next) {
  try {
    const { maNhanVien } = req.params;
    const trangThaiLamViec = req.body.trangThaiLamViec ?? req.body.TrangThaiLamViec;

    if (!trangThaiLamViec) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn trạng thái làm việc mới.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaNhanVien', sql.VarChar(20), maNhanVien)
      .input('TrangThaiMoi', sql.NVarChar(30), trangThaiLamViec)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_DoiTrangThaiNhanVien');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
