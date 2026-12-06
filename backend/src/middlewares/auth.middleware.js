import jwt from 'jsonwebtoken';
import { getPool, sql } from '../config/db.js';
import { getJwtSecret } from '../config/env.js';

export async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      code: 'AUTH_REQUIRED',
      message: 'Vui lòng đăng nhập để tiếp tục.',
    });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      success: false,
      code: 'AUTH_INVALID_TOKEN',
      message: 'Token xác thực không hợp lệ.',
    });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, getJwtSecret());
  } catch {
    return res.status(401).json({
      success: false,
      code: 'AUTH_TOKEN_EXPIRED',
      message: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.',
    });
  }

  const maNhanVien = String(decoded.MaNhanVien || decoded.sub || '').trim();
  if (!maNhanVien) {
    return res.status(401).json({
      success: false,
      code: 'AUTH_INVALID_TOKEN',
      message: 'Token xác thực không chứa định danh nhân viên hợp lệ.',
    });
  }

  // R05: Đối chiếu trạng thái hoạt động & vai trò trực tiếp từ CSDL để khóa tài khoản có hiệu lực tức thì
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaNhanVien', sql.VarChar(20), maNhanVien)
      .query(
        `SELECT MaNhanVien, HoTen, SoDienThoai, TenDangNhap, VaiTro, TrangThaiLamViec
         FROM dbo.NHANVIEN
         WHERE MaNhanVien = @MaNhanVien`
      );

    const staff = result.recordset?.[0];
    if (!staff) {
      return res.status(401).json({
        success: false,
        code: 'ACCOUNT_NOT_FOUND',
        message: 'Tài khoản nhân viên không còn tồn tại.',
      });
    }

    if (staff.TrangThaiLamViec !== 'Đang làm việc') {
      return res.status(401).json({
        success: false,
        code: 'ACCOUNT_LOCKED',
        message: 'Tài khoản nhân viên đã ngừng làm việc hoặc bị khóa.',
      });
    }

    req.user = {
      MaNhanVien: staff.MaNhanVien,
      HoTen: staff.HoTen,
      SoDienThoai: staff.SoDienThoai,
      TenDangNhap: staff.TenDangNhap,
      VaiTro: staff.VaiTro,
      TrangThaiLamViec: staff.TrangThaiLamViec,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}
