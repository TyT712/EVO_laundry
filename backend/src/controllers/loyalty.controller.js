import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { parseStrictNumber, toNullableString } from '../utils/helpers.js';

export async function listLoyaltyCustomers(req, res, next) {
  try {
    const search = toNullableString(req.query.search);
    const tier = toNullableString(req.query.tier);
    const parsedLimit = parseInt(req.query.limit, 10);
    const limit = Number.isInteger(parsedLimit) ? Math.min(200, Math.max(1, parsedLimit)) : 50;

    const pool = await getPool();
    const request = pool.request().input('Limit', sql.Int, limit);
    const conditions = [];

    if (search) {
      request.input('Search', sql.NVarChar(120), `%${search}%`);
      conditions.push('(MaKhachHang LIKE @Search OR HoTen LIKE @Search OR SoDienThoai LIKE @Search)');
    }
    if (tier && tier !== 'all') {
      request.input('Tier', sql.NVarChar(20), tier);
      conditions.push('HangThanhVien = @Tier');
    }
    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await request.query(
      `SELECT TOP (@Limit) *
       FROM dbo.vw_KhachHangThanhVien
       ${whereSql}
       ORDER BY DiemTichLuy DESC, SoDuVi DESC, TongSoDon DESC`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getCustomerLoyaltyDetail(req, res, next) {
  try {
    const maKhachHang = String(req.params.maKhachHang || '').trim();
    const pool = await getPool();

    const [profileRes, packagesRes, ledgerRes] = await Promise.all([
      pool
        .request()
        .input('MaKH', sql.VarChar(20), maKhachHang)
        .query('SELECT * FROM dbo.vw_KhachHangThanhVien WHERE MaKhachHang = @MaKH'),
      pool
        .request()
        .input('MaKH', sql.VarChar(20), maKhachHang)
        .query(
          `SELECT dk.*, g.TenGoi, g.MoTa
           FROM dbo.DANGKYGOIGIAT dk
           INNER JOIN dbo.GOIDICHVU g ON dk.MaGoi = g.MaGoi
           WHERE dk.MaKhachHang = @MaKH
           ORDER BY dk.ThoiDiemDangKy DESC`
        ),
      pool
        .request()
        .input('MaKH', sql.VarChar(20), maKhachHang)
        .query(
          `SELECT TOP (30) v.*, nv.HoTen AS TenNhanVien
           FROM dbo.GIAODICHVI v
           LEFT JOIN dbo.NHANVIEN nv ON v.MaNhanVien = nv.MaNhanVien
           WHERE v.MaKhachHang = @MaKH
           ORDER BY v.ThoiDiem DESC`
        ),
    ]);

    const profile = profileRes.recordset?.[0];
    if (!profile) {
      return res.status(404).json({
        success: false,
        code: 'CUSTOMER_NOT_FOUND',
        message: `Không tìm thấy khách hàng ${maKhachHang}.`,
      });
    }

    return res.json({
      success: true,
      data: {
        profile,
        packages: packagesRes.recordset ?? [],
        ledger: ledgerRes.recordset ?? [],
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function topUpCustomerWallet(req, res, next) {
  try {
    const maKhachHang = String(req.params.maKhachHang || '').trim();
    const amountParsed = parseStrictNumber(req.body.soTienNap ?? req.body.SoTienNap);
    const phuongThucThanhToan = String(
      req.body.phuongThucThanhToan ?? req.body.PhuongThucThanhToan ?? 'Tiền mặt'
    ).trim();
    const maCaLamViec = toNullableString(req.body.maCaLamViec ?? req.body.MaCaLamViec);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!maKhachHang || !amountParsed.valid || amountParsed.value <= 0 || !maCaLamViec) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập số tiền nạp > 0 và chọn ca làm việc đang mở.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaKhachHang', sql.VarChar(20), maKhachHang)
      .input('SoTienNap', sql.Decimal(14, 0), Math.round(amountParsed.value))
      .input('PhuongThucThanhToan', sql.NVarChar(30), phuongThucThanhToan)
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .input('GhiChu', sql.NVarChar(300), ghiChu)
      .execute('dbo.sp_NapViThanhVien');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function subscribeCustomerPackage(req, res, next) {
  try {
    const maKhachHang = String(req.params.maKhachHang || '').trim();
    const maGoi = toNullableString(req.body.maGoi ?? req.body.MaGoi);
    const phuongThucThanhToan = String(
      req.body.phuongThucThanhToan ?? req.body.PhuongThucThanhToan ?? 'Tiền mặt'
    ).trim();
    const maCaLamViec = toNullableString(req.body.maCaLamViec ?? req.body.MaCaLamViec);

    if (!maKhachHang || !maGoi) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn gói giặt tháng muốn đăng ký.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaKhachHang', sql.VarChar(20), maKhachHang)
      .input('MaGoi', sql.VarChar(20), maGoi)
      .input('PhuongThucThanhToan', sql.NVarChar(30), phuongThucThanhToan)
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_DangKyGoiGiat');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function applyPackageToOrder(req, res, next) {
  try {
    const maDonGiat = String(req.params.maDonGiat || '').trim();
    const maDangKyGoi = toNullableString(req.body.maDangKyGoi ?? req.body.MaDangKyGoi);

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('MaDangKyGoi', sql.VarChar(20), maDangKyGoi)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_KhauTruGoiGiatChoDon');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function applyVoucherToOrder(req, res, next) {
  try {
    const maDonGiat = String(req.params.maDonGiat || '').trim();
    const maCode = String(req.body.maCode ?? req.body.MaCode ?? '').trim().toUpperCase();

    if (!maDonGiat || !maCode) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập mã khuyến mãi cần áp dụng.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('MaCode', sql.VarChar(30), maCode)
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

export async function listPackages(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .query('SELECT * FROM dbo.GOIDICHVU ORDER BY TrangThaiApDung ASC, GiaBan ASC');
    return res.json({ success: true, data: result.recordset ?? [] });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createPackage(req, res, next) {
  try {
    const maGoi = toNullableString(req.body.maGoi ?? req.body.MaGoi);
    const tenGoi = String(req.body.tenGoi ?? req.body.TenGoi ?? '').trim();
    const moTa = toNullableString(req.body.moTa ?? req.body.MoTa);
    const kgParsed = parseStrictNumber(req.body.soKgDinhMuc ?? req.body.SoKgDinhMuc);
    const daysParsed = parseStrictNumber(req.body.soNgayHieuLuc ?? req.body.SoNgayHieuLuc);
    const priceParsed = parseStrictNumber(req.body.giaBan ?? req.body.GiaBan);

    if (
      !tenGoi ||
      !kgParsed.valid ||
      kgParsed.value <= 0 ||
      !daysParsed.valid ||
      daysParsed.value <= 0 ||
      !priceParsed.valid ||
      priceParsed.value <= 0
    ) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ tên gói, định mức Kg > 0, số ngày > 0 và giá bán > 0.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaGoi', sql.VarChar(20), maGoi)
      .input('TenGoi', sql.NVarChar(120), tenGoi)
      .input('MoTa', sql.NVarChar(300), moTa)
      .input('SoKgDinhMuc', sql.Decimal(10, 2), kgParsed.value)
      .input('SoNgayHieuLuc', sql.Int, Math.round(daysParsed.value))
      .input('GiaBan', sql.Decimal(12, 0), Math.round(priceParsed.value))
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_TaoGoiDichVu');

    return res.status(201).json({ success: true, data: result.recordset?.[0] ?? null });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listVouchers(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .query('SELECT * FROM dbo.KHUYENMAI ORDER BY TrangThai ASC, NgayKetThuc DESC');
    return res.json({ success: true, data: result.recordset ?? [] });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createVoucher(req, res, next) {
  try {
    const maCode = String(req.body.maCode ?? req.body.MaCode ?? '').trim().toUpperCase();
    const tenChuongTrinh = String(
      req.body.tenChuongTrinh ?? req.body.TenChuongTrinh ?? ''
    ).trim();
    const loaiGiam = String(req.body.loaiGiam ?? req.body.LoaiGiam ?? 'Phần trăm').trim();
    const valParsed = parseStrictNumber(req.body.giaTriGiam ?? req.body.GiaTriGiam);
    const maxRaw = req.body.giamToiDa ?? req.body.GiamToiDa;
    const minParsed = parseStrictNumber(req.body.donToiThieu ?? req.body.DonToiThieu ?? 0);
    const limitRaw = req.body.gioiHanLuot ?? req.body.GioiHanLuot;
    const ngayBatDau = toNullableString(req.body.ngayBatDau ?? req.body.NgayBatDau);
    const ngayKetThuc = toNullableString(req.body.ngayKetThuc ?? req.body.NgayKetThuc);
    const gioBatDau = toNullableString(req.body.gioBatDauApDung ?? req.body.GioBatDauApDung);
    const gioKetThuc = toNullableString(req.body.gioKetThucApDung ?? req.body.GioKetThucApDung);

    if (!maCode || !tenChuongTrinh || !valParsed.valid || valParsed.value <= 0 || !ngayBatDau || !ngayKetThuc) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đủ mã code, tên chương trình, giá trị giảm và thời gian hiệu lực.',
      });
    }

    const giamToiDa =
      maxRaw === undefined || maxRaw === null || maxRaw === '' ? null : Math.round(Number(maxRaw));
    const gioiHanLuot =
      limitRaw === undefined || limitRaw === null || limitRaw === ''
        ? null
        : Math.round(Number(limitRaw));

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaCode', sql.VarChar(30), maCode)
      .input('TenChuongTrinh', sql.NVarChar(150), tenChuongTrinh)
      .input('LoaiGiam', sql.NVarChar(20), loaiGiam)
      .input('GiaTriGiam', sql.Decimal(12, 0), Math.round(valParsed.value))
      .input('GiamToiDa', sql.Decimal(12, 0), giamToiDa)
      .input('DonToiThieu', sql.Decimal(12, 0), minParsed.valid ? Math.round(minParsed.value) : 0)
      .input('GioBatDauApDung', sql.VarChar(8), gioBatDau)
      .input('GioKetThucApDung', sql.VarChar(8), gioKetThuc)
      .input('NgayBatDau', sql.Date, ngayBatDau)
      .input('NgayKetThuc', sql.Date, ngayKetThuc)
      .input('GioiHanLuot', sql.Int, gioiHanLuot)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_TaoKhuyenMai');

    return res.status(201).json({ success: true, data: result.recordset?.[0] ?? null });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function toggleVoucherStatus(req, res, next) {
  try {
    const maKhuyenMai = String(req.params.maKhuyenMai || '').trim();
    const trangThai = String(req.body.trangThai ?? req.body.TrangThai ?? '').trim();

    if (!maKhuyenMai || !trangThai) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Thiếu mã khuyến mãi hoặc trạng thái cần cập nhật.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaKhuyenMai', sql.VarChar(20), maKhuyenMai)
      .input('TrangThai', sql.NVarChar(30), trangThai)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_DoiTrangThaiKhuyenMai');

    return res.json({ success: true, data: result.recordset?.[0] ?? null });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listOnlineBookings(req, res, next) {
  try {
    const status = toNullableString(req.query.status);
    const pool = await getPool();
    const reqObj = pool.request();
    let whereSql = '';
    if (status && status !== 'all') {
      reqObj.input('Status', sql.NVarChar(30), status);
      whereSql = 'WHERE d.TrangThaiDatLich = @Status';
    }

    const result = await reqObj.query(
      `SELECT d.*, nv.HoTen AS TenNhanVienXuLy, dg.MaTraCuu
       FROM dbo.DATLICHONLINE d
       LEFT JOIN dbo.NHANVIEN nv ON d.MaNhanVienXuLy = nv.MaNhanVien
       LEFT JOIN dbo.vw_DonGiatSay_Nguon dg ON d.MaDonGiat = dg.MaDonGiat
       ${whereSql}
       ORDER BY
         CASE d.TrangThaiDatLich WHEN N'Chờ xác nhận' THEN 0 ELSE 1 END,
         d.ThoiDiemTao DESC`
    );

    return res.json({ success: true, data: result.recordset ?? [] });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function processOnlineBooking(req, res, next) {
  try {
    const maDatLich = String(req.params.maDatLich || '').trim();
    const hanhDong = String(req.body.hanhDong ?? req.body.HanhDong ?? 'Xác nhận').trim();
    const maDichVuMacDinh =
      toNullableString(req.body.maDichVuMacDinh ?? req.body.MaDichVuMacDinh) || 'DV_AQ_GS';
    const maNhanVienShipper = toNullableString(
      req.body.maNhanVienShipper ?? req.body.MaNhanVienShipper
    );
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDatLich', sql.VarChar(20), maDatLich)
      .input('HanhDong', sql.NVarChar(20), hanhDong)
      .input('MaDichVuMacDinh', sql.VarChar(20), maDichVuMacDinh)
      .input('MaNhanVienShipper', sql.VarChar(20), maNhanVienShipper)
      .input('MaNhanVienXuLy', sql.VarChar(20), req.user.MaNhanVien)
      .input('GhiChu', sql.NVarChar(300), ghiChu)
      .execute('dbo.sp_XacNhanDatLichOnline');

    return res.json({ success: true, data: result.recordset?.[0] ?? null });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listCustomerReviews(req, res, next) {
  try {
    const pool = await getPool();
    const [itemsRes, statsRes] = await Promise.all([
      pool.request().query(
        `SELECT TOP (100) r.*, kh.HoTen AS TenKhachHang, kh.SoDienThoai
         FROM dbo.DANHGIADICHVU r
         INNER JOIN dbo.KHACHHANG kh ON r.MaKhachHang = kh.MaKhachHang
         ORDER BY r.ThoiDiemDanhGia DESC`
      ),
      pool.request().query(
        `SELECT
            COUNT(*) AS totalReviews,
            CAST(ISNULL(AVG(CAST(SoSao AS DECIMAL(4, 2))), 0) AS DECIMAL(4, 2)) AS averageStars,
            SUM(CASE WHEN SoSao = 5 THEN 1 ELSE 0 END) AS fiveStarCount
         FROM dbo.DANHGIADICHVU`
      ),
    ]);

    const s = statsRes.recordset?.[0] ?? {};
    return res.json({
      success: true,
      data: {
        items: itemsRes.recordset ?? [],
        summary: {
          totalReviews: Number(s.totalReviews ?? 0),
          averageStars: Number(s.averageStars ?? 0),
          fiveStarCount: Number(s.fiveStarCount ?? 0),
        },
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
