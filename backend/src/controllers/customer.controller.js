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
          COUNT(dg.MaDonGiat) AS SoDonDaGui,
          ISNULL(SUM(CASE WHEN dg.TrangThaiThanhToan = N'Đã thanh toán' THEN dg.TongTienThanhToan ELSE 0 END), 0) AS TongChiTieu,
          MAX(dg.ThoiDiemTao) AS LanGuiGanNhat
       FROM dbo.KHACHHANG kh
       LEFT JOIN dbo.vw_DonGiatSay_TongHop dg ON kh.MaKhachHang = dg.MaKhachHang
       GROUP BY kh.MaKhachHang, kh.HoTen, kh.SoDienThoai, kh.DiaChi, kh.GhiChu
       ORDER BY COUNT(dg.MaDonGiat) DESC, kh.MaKhachHang DESC`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getCustomerOrders(req, res, next) {
  try {
    const { maKhachHang } = req.params;
    const pool = await getPool();

    const [customerRes, ordersRes] = await Promise.all([
      pool
        .request()
        .input('MaKhachHang', sql.VarChar(20), maKhachHang)
        .query('SELECT * FROM dbo.KHACHHANG WHERE MaKhachHang = @MaKhachHang'),
      pool
        .request()
        .input('MaKhachHang', sql.VarChar(20), maKhachHang)
        .query(
          `SELECT *
           FROM dbo.vw_DonGiatSay_TongHop
           WHERE MaKhachHang = @MaKhachHang
           ORDER BY ThoiDiemTao DESC`
        ),
    ]);

    const customer = customerRes.recordset?.[0];
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy khách hàng.',
      });
    }

    return res.json({
      success: true,
      data: {
        customer,
        orders: ordersRes.recordset ?? [],
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createCustomer(req, res, next) {
  try {
    const maKhachHang =
      toNullableString(req.body.maKhachHang ?? req.body.MaKhachHang) || generateCode('KH');
    const hoTen = (req.body.hoTen ?? req.body.HoTen ?? '').trim();
    const soDienThoai = toNullableString(req.body.soDienThoai ?? req.body.SoDienThoai);
    const diaChi = toNullableString(req.body.diaChi ?? req.body.DiaChi);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!hoTen) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập họ tên khách hàng.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaKhachHang', sql.VarChar(20), maKhachHang)
      .input('HoTen', sql.NVarChar(100), hoTen)
      .input('SoDienThoai', sql.VarChar(15), soDienThoai)
      .input('DiaChi', sql.NVarChar(255), diaChi)
      .input('GhiChu', sql.NVarChar(255), ghiChu)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_ThemKhachHang');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateCustomer(req, res, next) {
  try {
    const { maKhachHang } = req.params;
    const hoTen = (req.body.hoTen ?? req.body.HoTen ?? '').trim();
    const soDienThoai = toNullableString(req.body.soDienThoai ?? req.body.SoDienThoai);
    const diaChi = toNullableString(req.body.diaChi ?? req.body.DiaChi);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!hoTen) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập họ tên khách hàng.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaKhachHang', sql.VarChar(20), maKhachHang)
      .input('HoTen', sql.NVarChar(100), hoTen)
      .input('SoDienThoai', sql.VarChar(15), soDienThoai)
      .input('DiaChi', sql.NVarChar(255), diaChi)
      .input('GhiChu', sql.NVarChar(255), ghiChu)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatKhachHang');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
