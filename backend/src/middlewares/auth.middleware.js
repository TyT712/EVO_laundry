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
    decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({
      success: false,
      code: 'AUTH_TOKEN_EXPIRED',
      message: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.',
    });
  }

  if (decoded.VaiTro === 'Khách hàng' || decoded.tokenType === 'customer') {
    return res.status(401).json({
      success: false,
      code: 'AUTH_INVALID_TOKEN',
      message: 'Token khách hàng không được phép truy cập hệ thống nội bộ.',
    });
  }

  const maNhanVien = String(decoded.MaNhanVien || '').trim();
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

export function authenticateCustomer(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      code: 'CUSTOMER_AUTH_REQUIRED',
      message: 'Vui lòng xác thực OTP khách hàng để xem hồ sơ cá nhân.',
    });
  }
  try {
    const token = authHeader.slice(7).trim();
    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
    if (decoded?.VaiTro !== 'Khách hàng' || decoded.tokenType !== 'customer'
        || !/^0\d{8,10}$/.test(decoded.SoDienThoai) || !Array.isArray(decoded.scopes)) {
      return res.status(403).json({
        success: false,
        code: 'INVALID_CUSTOMER_TOKEN',
        message: 'Phiên đăng nhập không phải tài khoản khách hàng.',
      });
    }
    req.customer = decoded;
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      code: 'CUSTOMER_TOKEN_EXPIRED',
      message: 'Phiên tra cứu khách hàng đã hết hạn. Vui lòng xác thực lại OTP.',
    });
  }
}
