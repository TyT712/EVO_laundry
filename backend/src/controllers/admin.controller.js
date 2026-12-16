import bcrypt from 'bcryptjs';
import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { generateCode, toNullableString } from '../utils/helpers.js';

const ADMIN_CACHE_TTL_MS = 20_000;
const adminCache = new Map();
const inflightAdminQueries = new Map();

export function invalidateAdminCache() {
  adminCache.clear();
}

function shouldBypassCache(req) {
  return (
    req.query?.refresh === '1' ||
    String(req.headers['cache-control'] || '').toLowerCase().includes('no-cache')
  );
}

async function getCachedAdminData(key, req, loader) {
  const bypass = shouldBypassCache(req);
  if (!bypass) {
    const cached = adminCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
  }

  const inflightKey = bypass ? `${key}:refresh` : key;
  if (inflightAdminQueries.has(inflightKey)) {
    return inflightAdminQueries.get(inflightKey);
  }

  const promise = loader()
    .then((data) => {
      adminCache.set(key, {
        data,
        expiresAt: Date.now() + ADMIN_CACHE_TTL_MS,
      });
      return data;
    })
    .finally(() => {
      inflightAdminQueries.delete(inflightKey);
    });

  inflightAdminQueries.set(inflightKey, promise);
  return promise;
}

export async function listCustomers(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT
          kh.MaKhachHang,
          kh.HoTen,
          kh.SoDienThoai,
          kh.DiaChi,
          kh.GhiChu,
          COUNT(dg.MaDonGiat) AS SoDonDaGui
       FROM dbo.KHACHHANG kh
       LEFT JOIN dbo.vw_DonGiatSay_Nguon dg ON kh.MaKhachHang = dg.MaKhachHang
       GROUP BY kh.MaKhachHang, kh.HoTen, kh.SoDienThoai, kh.DiaChi, kh.GhiChu
       ORDER BY kh.MaKhachHang DESC`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getDashboard(req, res, next) {
  try {
    const data = await getCachedAdminData('dashboard', req, async () => {
      const pool = await getPool();
      const result = await pool.request().query(
        `SELECT
            ISNULL((
              SELECT SUM(ISNULL(tt.TongTienThanhToan, 0))
              FROM dbo.vw_DonGiatSay_Nguon dg
              OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(dg.MaDonGiat) tt
              WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
                AND dg.ThoiDiemThanhToan >= CAST(SYSDATETIME() AS DATE)
                AND dg.ThoiDiemThanhToan < DATEADD(DAY, 1, CAST(SYSDATETIME() AS DATE))
            ), 0) AS DoanhThuHomNay,
            (
              SELECT COUNT(*)
              FROM dbo.vw_DonGiatSay_Nguon
              WHERE TrangThaiDon IN (N'Nhận đồ', N'Thực hiện dịch vụ', N'Chờ trả hàng')
            ) AS SoDonDangXuLy,
            (
              SELECT COUNT(*)
              FROM dbo.VATTU
              WHERE SoLuongTon <= MucTonToiThieu
            ) AS SoVatTuCanhBao,
            (
              SELECT COUNT(*)
              FROM dbo.vw_DonGiatSay_Nguon
              WHERE ThoiDiemTraDo IS NULL
                AND TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy')
                AND DATEDIFF(DAY, ThoiDiemTao, SYSDATETIME()) >= 10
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

    return res.json({
      success: true,
      data,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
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

    const cacheKey = `dailyReports:${rawFrom || '*'}:${rawTo || '*'}`;
    const data = await getCachedAdminData(cacheKey, req, async () => {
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

    return res.json({
      success: true,
      data,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getAuditLogs(req, res, next) {
  try {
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

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listStaff(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT MaNhanVien, HoTen, SoDienThoai, SoCCCD, TenDangNhap, VaiTro, TrangThaiLamViec
       FROM dbo.NHANVIEN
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

    const hashedPassword = await bcrypt.hash(matKhauRaw, 10);

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaNhanVien', sql.VarChar(20), maNhanVien)
      .input('HoTen', sql.NVarChar(100), hoTen)
      .input('SoDienThoai', sql.VarChar(15), soDienThoai)
      .input('SoCCCD', sql.VarChar(20), soCCCD)
      .input('TenDangNhap', sql.VarChar(50), tenDangNhap)
      .input('MatKhau', sql.VarChar(255), hashedPassword)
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
      .input('TrangThaiLamViec', sql.NVarChar(30), trangThaiLamViec)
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
