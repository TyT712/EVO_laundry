import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';

export async function healthCheck(req, res, next) {
  try {
    const pool = await getPool();
    await pool.request().query('SELECT 1 AS ok');
    return res.json({
      success: true,
      data: { status: 'OK', db: 'EVO_Laundry' },
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const tenDangNhap = (req.body.tenDangNhap ?? req.body.TenDangNhap ?? '').trim();
    const matKhau = req.body.matKhau ?? req.body.MatKhau ?? '';

    if (!tenDangNhap || !matKhau) {
      return res.status(400).json({
        success: false,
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
      return res.status(401).json({
        success: false,
        message: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
      });
    }

    if (staff.TrangThaiLamViec !== 'Đang làm việc') {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản nhân viên đã ngừng làm việc hoặc bị khóa.',
      });
    }

    const storedPassword = String(staff.MatKhau || '');
    const isMatch = storedPassword.startsWith('$2')
      ? await bcrypt.compare(String(matKhau), storedPassword)
      : String(matKhau) === storedPassword;

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
      });
    }

    const user = {
      MaNhanVien: staff.MaNhanVien,
      HoTen: staff.HoTen,
      SoDienThoai: staff.SoDienThoai,
      TenDangNhap: staff.TenDangNhap,
      VaiTro: staff.VaiTro,
      TrangThaiLamViec: staff.TrangThaiLamViec,
    };

    const secret = process.env.JWT_SECRET || 'evo-laundry-super-secret-jwt-key-2025';
    const expiresIn = process.env.JWT_EXPIRES_IN || '12h';
    const token = jwt.sign(user, secret, { expiresIn });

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
    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaNhanVien', sql.VarChar(20), req.user.MaNhanVien)
      .query(
        `SELECT MaNhanVien, HoTen, SoDienThoai, TenDangNhap, VaiTro, TrangThaiLamViec
         FROM dbo.NHANVIEN
         WHERE MaNhanVien = @MaNhanVien`
      );

    const user = result.recordset?.[0];
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Không tìm thấy thông tin tài khoản.',
      });
    }

    return res.json({
      success: true,
      data: { user },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
