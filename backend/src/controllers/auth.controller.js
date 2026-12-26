import jwt from 'jsonwebtoken';
import { getPool, sql } from '../config/db.js';
import { getJwtExpiresIn, getJwtSecret } from '../config/env.js';
import { handleControllerError } from '../middlewares/error.middleware.js';

export async function healthCheck(req, res, next) {
  try {
    const pool = await getPool();
    await pool.request().query('SELECT 1 AS ok');
    return res.json({
      success: true,
      data: {
        status: 'OK',
        db: process.env.DB_NAME || 'EVO_Laundry',
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const tenDangNhap = String(req.body.tenDangNhap ?? req.body.TenDangNhap ?? '').trim();
    const matKhau = req.body.matKhau ?? req.body.MatKhau ?? '';

    if (!tenDangNhap || !matKhau) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập tên đăng nhập và mật khẩu.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('TenDangNhap', sql.VarChar(50), tenDangNhap)
      .query(
        `SELECT MaNhanVien, HoTen, SoDienThoai, TenDangNhap, MatKhau, VaiTro, TrangThaiLamViec
         FROM dbo.NHANVIEN
         WHERE TenDangNhap = @TenDangNhap`
      );

    const staff = result.recordset?.[0];
    if (!staff) {
      const countRes = await pool.request().query('SELECT COUNT(*) AS Total FROM dbo.NHANVIEN');
      if (Number(countRes.recordset?.[0]?.Total ?? 0) === 0) {
        console.warn(
          '[AUTH] Bảng dbo.NHANVIEN đang trống. Hãy khởi tạo dữ liệu mẫu bằng: .\\database\\setup_db.ps1 -Force'
        );
      }
      req.recordLoginFailure?.();
      return res.status(401).json({
        success: false,
        code: 'INVALID_CREDENTIALS',
        message: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
      });
    }

    if (staff.TrangThaiLamViec !== 'Đang làm việc') {
      req.recordLoginFailure?.();
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_LOCKED',
        message: 'Tài khoản nhân viên đã ngừng làm việc hoặc bị khóa.',
      });
    }

    const storedPassword = String(staff.MatKhau || '');
    const isMatch = storedPassword === String(matKhau);

    if (!isMatch) {
      if (storedPassword.startsWith('$2')) {
        console.warn(
          `[AUTH] Tài khoản "${staff.TenDangNhap}" đang lưu mật khẩu dạng bcrypt cũ. Hãy chạy: UPDATE dbo.NHANVIEN SET MatKhau = '123456' hoặc .\\database\\setup_db.ps1 -Force`
        );
      }
      req.recordLoginFailure?.();
      return res.status(401).json({
        success: false,
        code: 'INVALID_CREDENTIALS',
        message: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
      });
    }

    req.clearLoginFailures?.();

    const user = {
      MaNhanVien: staff.MaNhanVien,
      HoTen: staff.HoTen,
      SoDienThoai: staff.SoDienThoai,
      TenDangNhap: staff.TenDangNhap,
      VaiTro: staff.VaiTro,
      TrangThaiLamViec: staff.TrangThaiLamViec,
    };

    // R05: Giảm thiểu PII trong payload JWT (chỉ giữ định danh & vai trò tối thiểu; trạng thái xác minh trực tiếp ở DB)
    const tokenPayload = {
      sub: staff.MaNhanVien,
      MaNhanVien: staff.MaNhanVien,
      VaiTro: staff.VaiTro,
      tokenType: 'staff',
    };

    const token = jwt.sign(tokenPayload, getJwtSecret(), {
      algorithm: 'HS256',
      expiresIn: getJwtExpiresIn(),
    });

    return res.json({
      success: true,
      data: { token, user },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getMe(req, res, next) {
  try {
    // authenticate() đã truy vấn bản ghi NHANVIEN mới nhất và xác minh TrangThaiLamViec = 'Đang làm việc'
    return res.json({
      success: true,
      data: { user: req.user },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
