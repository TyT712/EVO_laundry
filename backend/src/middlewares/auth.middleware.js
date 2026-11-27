import jwt from 'jsonwebtoken';

export function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Vui lòng đăng nhập để tiếp tục.',
    });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Token xác thực không hợp lệ.',
    });
  }

  try {
    const secret = process.env.JWT_SECRET || 'evo-laundry-super-secret-jwt-key-2025';
    const decoded = jwt.verify(token, secret);
    req.user = {
      MaNhanVien: decoded.MaNhanVien,
      HoTen: decoded.HoTen,
      SoDienThoai: decoded.SoDienThoai,
      TenDangNhap: decoded.TenDangNhap,
      VaiTro: decoded.VaiTro,
      TrangThaiLamViec: decoded.TrangThaiLamViec,
    };
    return next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.',
    });
  }
}
