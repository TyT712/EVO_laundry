import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import {
  generateCode,
  nowHueSqlDate,
  parseStrictNumber,
  parseStrictSqlDate,
  toNullableString,
} from '../utils/helpers.js';

export async function listCustomerPoints(req, res, next) {
  try {
    const search = toNullableString(req.query.search);
    const pool = await getPool();
    const request = pool.request();
    const conds = ["kh.LoaiKhachHang = N'Cá nhân'", 'kh.SoDienThoai IS NOT NULL'];
    if (search) {
      request.input('Search', sql.NVarChar(120), `%${search}%`);
      conds.push('(kh.MaKhachHang LIKE @Search OR kh.HoTen LIKE @Search OR kh.SoDienThoai LIKE @Search)');
    }

    const result = await request.query(
      `SELECT
          kh.MaKhachHang,
          kh.HoTen,
          kh.SoDienThoai,
          kh.DiaChi,
          kh.DiemTichLuy,
          CAST(kh.DiemTichLuy * 10 AS DECIMAL(14, 0)) AS GiaTriDoiToiDa,
          ISNULL(don.TongSoDon, 0) AS TongSoDon,
          ISNULL(don.TongDiemDaDung, 0) AS TongDiemDaDung,
          don.LanGuiGanNhat
       FROM dbo.KHACHHANG kh
       OUTER APPLY (
          SELECT
              COUNT(*) AS TongSoDon,
              SUM(dg.DiemSuDung) AS TongDiemDaDung,
              MAX(dg.ThoiDiemTao) AS LanGuiGanNhat
          FROM dbo.DONGIATSAY dg
          WHERE dg.MaKhachHang = kh.MaKhachHang
            AND dg.TrangThaiDon <> N'Đã hủy'
       ) don
       WHERE ${conds.join(' AND ')}
       ORDER BY kh.DiemTichLuy DESC, kh.MaKhachHang ASC`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getCustomerPointsDetail(req, res, next) {
  try {
    const { maKhachHang } = req.params;
    const pool = await getPool();

    const [custRes, ordersRes] = await Promise.all([
      pool
        .request()
        .input('MaKhachHang', sql.VarChar(20), maKhachHang)
        .query(
          `SELECT MaKhachHang, HoTen, SoDienThoai, DiaChi, GhiChu, LoaiKhachHang, DiemTichLuy,
                  CAST(CASE WHEN SoDienThoai IS NULL THEN 1 ELSE 0 END AS BIT) AS LaKhachVangLai,
                  CAST(DiemTichLuy * 10 AS DECIMAL(14, 0)) AS GiaTriDoiToiDa
           FROM dbo.KHACHHANG
           WHERE MaKhachHang = @MaKhachHang`
        ),
      pool
        .request()
        .input('MaKhachHang', sql.VarChar(20), maKhachHang)
        .query(
          `SELECT TOP 50
              MaDonGiat, ThoiDiemTao, ThoiDiemThanhToan, TrangThaiDon, TrangThaiThanhToan,
              MaCodeKhuyenMai, SoTienGiamKhuyenMai, DiemSuDung, SoTienGiamTuDiem, TongTienThanhToan
           FROM dbo.vw_DonGiatSay_TongHop
           WHERE MaKhachHang = @MaKhachHang
           ORDER BY ThoiDiemTao DESC`
        ),
    ]);

    const customer = custRes.recordset?.[0];
    if (!customer) {
      return res.status(404).json({
        success: false,
        code: 'CUSTOMER_NOT_FOUND',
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

export async function applyVoucherToOrder(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const maCode = toNullableString(req.body.maCode ?? req.body.MaCode);

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('MaCode', sql.VarChar(30), maCode ? maCode.toUpperCase() : null)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_ApDungKhuyenMaiChoDon');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listVouchers(req, res, next) {
  try {
    const activeOnly = req.query.activeOnly === '1' || req.query.activeOnly === 'true';
    const pool = await getPool();
    const whereSql = activeOnly
      ? "WHERE TrangThai = N'Đang áp dụng' AND CAST(SYSDATETIME() AS DATE) BETWEEN NgayBatDau AND NgayKetThuc"
      : '';
    const result = await pool
      .request()
      .query(`SELECT * FROM dbo.KHUYENMAI ${whereSql} ORDER BY NgayKetThuc DESC, MaKhuyenMai DESC`);

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createVoucher(req, res, next) {
  try {
    const maKhuyenMai =
      toNullableString(req.body.maKhuyenMai ?? req.body.MaKhuyenMai) || generateCode('KM');
    const maCode = toNullableString(req.body.maCode ?? req.body.MaCode);
    const tenChuongTrinh = String(req.body.tenChuongTrinh ?? req.body.TenChuongTrinh ?? '').trim();
    const loaiGiam = toNullableString(req.body.loaiGiam ?? req.body.LoaiGiam);
    const valParsed = parseStrictNumber(req.body.giaTriGiam ?? req.body.GiaTriGiam);
    const maxRaw = req.body.giamToiDa ?? req.body.GiamToiDa;
    const maxParsed =
      maxRaw === undefined || maxRaw === null || maxRaw === ''
        ? { valid: true, value: null }
        : parseStrictNumber(maxRaw);
    const minRaw = req.body.donToiThieu ?? req.body.DonToiThieu;
    const minParsed =
      minRaw === undefined || minRaw === null || minRaw === ''
        ? { valid: true, value: 0 }
        : parseStrictNumber(minRaw);
    const limitRaw = req.body.gioiHanLuot ?? req.body.GioiHanLuot;
    const limitParsed =
      limitRaw === undefined || limitRaw === null || limitRaw === ''
        ? { valid: true, value: null }
        : parseStrictNumber(limitRaw);

    const gioBatDauApDung = toNullableString(req.body.gioBatDauApDung ?? req.body.GioBatDauApDung);
    const gioKetThucApDung = toNullableString(req.body.gioKetThucApDung ?? req.body.GioKetThucApDung);
    const ngayBatDau = toNullableString(req.body.ngayBatDau ?? req.body.NgayBatDau);
    const ngayKetThuc = toNullableString(req.body.ngayKetThuc ?? req.body.NgayKetThuc);

    if (
      !maCode ||
      !tenChuongTrinh ||
      !loaiGiam ||
      !ngayBatDau ||
      !ngayKetThuc ||
      !valParsed.valid ||
      valParsed.value <= 0 ||
      !maxParsed.valid ||
      !minParsed.valid ||
      !limitParsed.valid
    ) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ thông tin mã khuyến mãi hợp lệ.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaKhuyenMai', sql.VarChar(20), maKhuyenMai)
      .input('MaCode', sql.VarChar(30), maCode.toUpperCase())
      .input('TenChuongTrinh', sql.NVarChar(150), tenChuongTrinh)
      .input('LoaiGiam', sql.NVarChar(20), loaiGiam)
      .input('GiaTriGiam', sql.Decimal(12, 0), valParsed.value)
      .input('GiamToiDa', sql.Decimal(12, 0), maxParsed.value)
      .input('DonToiThieu', sql.Decimal(12, 0), minParsed.value)
      .input('GioBatDauApDung', sql.VarChar(8), gioBatDauApDung)
      .input('GioKetThucApDung', sql.VarChar(8), gioKetThucApDung)
      .input('NgayBatDau', sql.Date, ngayBatDau)
      .input('NgayKetThuc', sql.Date, ngayKetThuc)
      .input('GioiHanLuot', sql.Int, limitParsed.value)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_TaoKhuyenMai');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function toggleVoucherStatus(req, res, next) {
  try {
    const { maKhuyenMai } = req.params;
    const trangThaiMoi = toNullableString(
      req.body.trangThaiMoi ?? req.body.TrangThaiMoi ?? req.body.trangThai ?? req.body.TrangThai
    );
    if (!trangThaiMoi) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn trạng thái khuyến mãi mới.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaKhuyenMai', sql.VarChar(20), maKhuyenMai)
      .input('TrangThaiMoi', sql.NVarChar(30), trangThaiMoi)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_DoiTrangThaiKhuyenMai');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listOnlineBookings(req, res, next) {
  try {
    const status = toNullableString(req.query.status);
    const pool = await getPool();
    const request = pool.request();
    const whereSql = status ? 'WHERE dl.TrangThaiDatLich = @Status' : '';
    if (status) request.input('Status', sql.NVarChar(30), status);

    const result = await request.query(
      `SELECT dl.*, nv.HoTen AS TenNhanVienXuLy
       FROM dbo.DATLICHONLINE dl
       LEFT JOIN dbo.NHANVIEN nv ON nv.MaNhanVien = dl.MaNhanVienXuLy
       ${whereSql}
       ORDER BY CASE WHEN dl.TrangThaiDatLich = N'Chờ xác nhận' THEN 0 ELSE 1 END, dl.ThoiDiemTao DESC`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function processOnlineBooking(req, res, next) {
  try {
    const { maDatLich } = req.params;
    const trangThaiMoi = toNullableString(
      req.body.trangThaiMoi ?? req.body.TrangThaiMoi ?? req.body.hanhDong ?? req.body.HanhDong
    );
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!trangThaiMoi || !['Đã xác nhận', 'Đã hủy'].includes(trangThaiMoi)) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Trạng thái xử lý đặt lịch chỉ nhận Đã xác nhận hoặc Đã hủy.',
      });
    }

    let maDonGiatMoi = null;
    let chiTietDichVuJson = null;
    let thoiGianHenTra = null;
    const maShipperLayDo = toNullableString(
      req.body.maShipperLayDo ?? req.body.MaShipperLayDo ?? req.body.maNhanVienShipper
    );

    if (trangThaiMoi === 'Đã xác nhận') {
      maDonGiatMoi =
        toNullableString(req.body.maDonGiatMoi ?? req.body.MaDonGiatMoi) || generateCode('DG');
      const rawItems = req.body.chiTietDichVu ?? req.body.items ?? [{ MaDichVu: 'DV_AQ_GS', SoLuong: 0 }];
      chiTietDichVuJson = typeof rawItems === 'string' ? rawItems : JSON.stringify(rawItems);

      const parsedDue = parseStrictSqlDate(req.body.thoiGianHenTra ?? req.body.ThoiGianHenTra);
      if (!parsedDue.valid) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_DUE_DATE',
          message: 'Thời gian hẹn trả không hợp lệ.',
        });
      }
      thoiGianHenTra = parsedDue.provided ? parsedDue.value : nowHueSqlDate(24 * 60 * 60 * 1000);
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDatLich', sql.VarChar(20), maDatLich)
      .input('TrangThaiMoi', sql.NVarChar(30), trangThaiMoi)
      .input('MaNhanVienXuLy', sql.VarChar(20), req.user.MaNhanVien)
      .input('MaDonGiatMoi', sql.VarChar(20), maDonGiatMoi)
      .input('ChiTietDichVuJson', sql.NVarChar(sql.MAX), chiTietDichVuJson)
      .input('ThoiGianHenTra', sql.DateTime2(0), thoiGianHenTra)
      .input('MaShipperLayDo', sql.VarChar(20), maShipperLayDo)
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .execute('dbo.sp_XacNhanDatLichOnline');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listCustomerReviews(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT TOP 100 *
       FROM dbo.vw_DanhGiaDichVu
       ORDER BY ThoiDiemDanhGia DESC`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
