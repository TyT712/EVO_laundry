import bcrypt from 'bcryptjs';
import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { generateCode, toNullableString } from '../utils/helpers.js';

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
       LEFT JOIN dbo.DONGIATSAY dg ON kh.MaKhachHang = dg.MaKhachHang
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
    const pool = await getPool();
    const [kpiRes, shiftsByMonthRes] = await Promise.all([
      pool.request().query(
        `SELECT
            ISNULL((
              SELECT SUM(dbo.fn_TinhTongThanhToan(dg.MaDonGiat))
              FROM dbo.DONGIATSAY dg
              WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
                AND dg.ThoiDiemThanhToan >= CAST(SYSDATETIME() AS DATE)
                AND dg.ThoiDiemThanhToan < DATEADD(DAY, 1, CAST(SYSDATETIME() AS DATE))
            ), 0) AS DoanhThuHomNay,
            (
              SELECT COUNT(*)
              FROM dbo.DONGIATSAY
              WHERE TrangThaiDon IN (N'Nhận đồ', N'Thực hiện dịch vụ', N'Chờ trả hàng')
            ) AS SoDonDangXuLy,
            (
              SELECT COUNT(*)
              FROM dbo.VATTU
              WHERE SoLuongTon <= MucTonToiThieu
            ) AS SoVatTuCanhBao,
            (
              SELECT COUNT(*)
              FROM dbo.vw_CanhBaoDoTonQuaHan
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
            ) AS SoSuCoChoDuyet`
      ),
      pool.request().query(
        `SELECT FORMAT(NgayLamViec, 'yyyy-MM') AS Thang, COUNT(*) AS SoCa
         FROM dbo.CALAMVIEC
         GROUP BY FORMAT(NgayLamViec, 'yyyy-MM')
         ORDER BY Thang ASC`
      ),
    ]);

    const kpi = kpiRes.recordset?.[0] ?? {
      DoanhThuHomNay: 0,
      SoDonDangXuLy: 0,
      SoVatTuCanhBao: 0,
      SoDonQuaHan: 0,
      SoPhieuNhapChoDuyet: 0,
      SoSuCoChoDuyet: 0,
    };

    return res.json({
      success: true,
      data: {
        ...kpi,
        BaoCao14Ngay: [],
        CaTheoThang: shiftsByMonthRes.recordset ?? [],
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getDailyReports(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .query('SELECT * FROM dbo.vw_BaoCaoTaiChinhTheoNgay ORDER BY NgayBaoCao DESC');

    return res.json({
      success: true,
      data: result.recordset ?? [],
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
