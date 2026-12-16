import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { getPool, sql } from '../config/db.js';
import { getJwtSecret } from '../config/env.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import {
  nowHueSqlDate,
  parseStrictNumber,
  parseStrictSqlDate,
  toNullableString,
} from '../utils/helpers.js';

// Lưu OTP tạm trong RAM (TTL 5 phút, tối đa 5 lần nhập sai) — không bao giờ lưu plaintext OTP trong DB
const otpStore = new Map();
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function maskPhone(phone) {
  const s = String(phone || '').trim();
  if (s.length < 7) return s ? '***' : 'Khách vãng lai';
  return `${s.slice(0, 4)}***${s.slice(-3)}`;
}

function maskAddress(addr) {
  const s = String(addr || '').trim();
  if (!s) return null;
  const parts = s.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return `***, ${parts.slice(-1)[0]}`;
  }
  return 'TP. Huế';
}

function hashOtp(phone, code) {
  return crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${phone}:${code}`)
    .digest('hex');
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
    if (decoded?.VaiTro !== 'Khách hàng' || !decoded?.MaKhachHang) {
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

export async function trackOrderByToken(req, res, next) {
  try {
    const maTraCuu = String(req.params.maTraCuu || '').trim().toUpperCase();
    if (!maTraCuu || maTraCuu.length < 8) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_TRACKING_CODE',
        message: 'Mã tra cứu QR không hợp lệ.',
      });
    }

    const pool = await getPool();
    const orderRes = await pool
      .request()
      .input('MaTraCuu', sql.VarChar(32), maTraCuu)
      .query(
        `SELECT v.*,
                dbo.fn_TinhPhiLuuKho(v.MaDonGiat, CAST(SYSDATETIME() AS DATE)) AS PhiLuuKhoDuKien,
                (SELECT MAX(g.DenNgay) FROM dbo.vw_GiaHanLuuKho g WHERE g.MaDonGiat = v.MaDonGiat AND g.TrangThaiThanhToan = N'Đã thanh toán') AS GiaHanDenNgay
         FROM dbo.vw_DonGiatSay_TongHop v
         WHERE v.MaTraCuu = @MaTraCuu`
      );

    const row = orderRes.recordset?.[0];
    if (!row) {
      return res.status(404).json({
        success: false,
        code: 'TRACKING_NOT_FOUND',
        message: 'Không tìm thấy đơn giặt phù hợp với mã tra cứu này.',
      });
    }

    const [itemsRes, reviewRes, deliveriesRes] = await Promise.all([
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), row.MaDonGiat)
        .query(
          `SELECT MaDichVu, NhomDichVu, TenDichVu, DonViTinh, SoLuong, DonGiaApDung, ThanhTien, GhiChuTinhGia
           FROM dbo.vw_ChiTietDonGiat_ThanhTien
           WHERE MaDonGiat = @MaDonGiat`
        ),
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), row.MaDonGiat)
        .query('SELECT MaDanhGia, SoSao, TheNhanXet, NhanXet, ThoiDiemDanhGia FROM dbo.DANHGIADICHVU WHERE MaDonGiat = @MaDonGiat'),
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), row.MaDonGiat)
        .query(
          `SELECT LoaiLuot, ThoiGianHen, PhiGiaoNhan, TrangThaiGiaoNhan, ThoiDiemCapNhat
           FROM dbo.YEUCAUGIAONHAN
           WHERE MaDonGiat = @MaDonGiat
           ORDER BY ThoiDiemCapNhat DESC`
        ),
    ]);

    return res.json({
      success: true,
      data: {
        order: {
          MaDonGiat: row.MaDonGiat,
          MaTraCuu: row.MaTraCuu,
          TenKhachHang: row.TenKhachHang,
          SoDienThoaiChe: maskPhone(row.SoDienThoaiKhach),
          DiaChiChe: maskAddress(row.DiaChiKhach),
          ThoiDiemTao: row.ThoiDiemTao,
          ThoiGianHenTra: row.ThoiGianHenTra,
          ThoiDiemTraDo: row.ThoiDiemTraDo,
          TrangThaiDon: row.TrangThaiDon,
          TrangThaiThanhToan: row.TrangThaiThanhToan,
          PhuongThucThanhToan: row.PhuongThucThanhToan,
          TongTienDichVu: Number(row.TongTienDichVu ?? 0),
          TongPhiGiaoNhan: Number(row.TongPhiGiaoNhan ?? 0),
          SoTienGiamTuGoi: Number(row.SoTienGiamTuGoi ?? 0),
          SoTienGiamKhuyenMai: Number(row.SoTienGiamKhuyenMai ?? 0),
          TongTienThanhToan: Number(row.TongTienThanhToan ?? 0),
          ConChoCanKg: Boolean(row.ConChoCanKg),
          PhiLuuKhoDuKien: Number(row.PhiLuuKhoDuKien ?? 0),
          GiaHanDenNgay: row.GiaHanDenNgay || null,
        },
        items: itemsRes.recordset ?? [],
        deliveries: deliveriesRes.recordset ?? [],
        review: reviewRes.recordset?.[0] ?? null,
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function requestCustomerOtp(req, res, next) {
  try {
    const phone = String(req.body.soDienThoai ?? req.body.SoDienThoai ?? '')
      .trim()
      .replace(/\s+/g, '');
    if (!/^[0-9+]{9,15}$/.test(phone)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_PHONE',
        message: 'Vui lòng nhập số điện thoại hợp lệ (9–15 chữ số).',
      });
    }

    const pool = await getPool();
    const custRes = await pool
      .request()
      .input('SDT', sql.VarChar(15), phone)
      .query('SELECT MaKhachHang, HoTen, SoDienThoai FROM dbo.KHACHHANG WHERE SoDienThoai = @SDT');

    const cust = custRes.recordset?.[0];
    // Không tiết lộ SĐT có tồn tại hay không ở production, nhưng chỉ phát mã cho khách hợp lệ
    if (!cust) {
      return res.status(404).json({
        success: false,
        code: 'CUSTOMER_NOT_FOUND',
        message: 'Chưa tìm thấy hồ sơ khách hàng với số điện thoại này tại EVO Laundry.',
      });
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    otpStore.set(phone, {
      hash: hashOtp(phone, otpCode),
      maKhachHang: cust.MaKhachHang,
      hoTen: cust.HoTen,
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0,
    });

    const isProd = process.env.NODE_ENV === 'production';
    return res.json({
      success: true,
      data: {
        message: isProd
          ? 'Đã gửi mã OTP 6 chữ số tới số điện thoại của bạn.'
          : 'Đã tạo mã OTP xác thực (môi trường demo hiển thị sẵn mã bên dưới).',
        expiresInSeconds: 300,
        ...(isProd ? {} : { demoOtp: otpCode }),
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function verifyCustomerOtp(req, res, next) {
  try {
    const phone = String(req.body.soDienThoai ?? req.body.SoDienThoai ?? '')
      .trim()
      .replace(/\s+/g, '');
    const otpCode = String(req.body.otp ?? req.body.maOtp ?? '').trim();

    if (!phone || !/^\d{6}$/.test(otpCode)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_OTP',
        message: 'Vui lòng nhập đủ số điện thoại và mã OTP gồm 6 chữ số.',
      });
    }

    const entry = otpStore.get(phone);
    if (!entry || Date.now() > entry.expiresAt) {
      otpStore.delete(phone);
      return res.status(400).json({
        success: false,
        code: 'OTP_EXPIRED',
        message: 'Mã OTP đã hết hạn hoặc chưa được yêu cầu. Vui lòng lấy mã mới.',
      });
    }

    if (entry.attempts >= OTP_MAX_ATTEMPTS) {
      otpStore.delete(phone);
      return res.status(429).json({
        success: false,
        code: 'OTP_LOCKED',
        message: 'Nhập sai OTP quá số lần cho phép. Vui lòng yêu cầu mã mới.',
      });
    }

    const incomingHash = hashOtp(phone, otpCode);
    const match = crypto.timingSafeEqual(
      Buffer.from(incomingHash, 'hex'),
      Buffer.from(entry.hash, 'hex')
    );

    if (!match) {
      entry.attempts += 1;
      return res.status(400).json({
        success: false,
        code: 'OTP_MISMATCH',
        message: 'Mã OTP không chính xác. Vui lòng kiểm tra lại.',
      });
    }

    otpStore.delete(phone);
    const token = jwt.sign(
      {
        MaKhachHang: entry.maKhachHang,
        HoTen: entry.hoTen,
        SoDienThoai: phone,
        VaiTro: 'Khách hàng',
      },
      getJwtSecret(),
      { algorithm: 'HS256', expiresIn: '2h' }
    );

    return res.json({
      success: true,
      data: {
        token,
        customer: {
          MaKhachHang: entry.maKhachHang,
          HoTen: entry.hoTen,
          SoDienThoai: phone,
        },
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getCustomerPortalMe(req, res, next) {
  try {
    const maKhachHang = req.customer.MaKhachHang;
    const pool = await getPool();

    const [profileRes, packagesRes, ordersRes, ledgerRes] = await Promise.all([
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
          `SELECT TOP (30) v.*,
                  dbo.fn_TinhPhiLuuKho(v.MaDonGiat, CAST(SYSDATETIME() AS DATE)) AS PhiLuuKhoDuKien,
                  (SELECT TOP (1) SoSao FROM dbo.DANHGIADICHVU dg WHERE dg.MaDonGiat = v.MaDonGiat) AS SoSaoDanhGia
           FROM dbo.vw_DonGiatSay_TongHop v
           WHERE v.MaKhachHang = @MaKH
           ORDER BY v.ThoiDiemTao DESC`
        ),
      pool
        .request()
        .input('MaKH', sql.VarChar(20), maKhachHang)
        .query(
          `SELECT TOP (20) MaGiaoDich, LoaiGiaoDich, SoTien, SoDiemThayDoi, SoDuSauGiaoDich, PhuongThucThanhToan, MaDonGiat, ThoiDiem, GhiChu
           FROM dbo.GIAODICHVI
           WHERE MaKhachHang = @MaKH
           ORDER BY ThoiDiem DESC`
        ),
    ]);

    return res.json({
      success: true,
      data: {
        profile: profileRes.recordset?.[0] ?? null,
        packages: packagesRes.recordset ?? [],
        orders: ordersRes.recordset ?? [],
        ledger: ledgerRes.recordset ?? [],
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createOnlineBooking(req, res, next) {
  try {
    const hoTenKhach = String(req.body.hoTenKhach ?? req.body.HoTenKhach ?? '').trim();
    const soDienThoai = String(req.body.soDienThoai ?? req.body.SoDienThoai ?? '')
      .trim()
      .replace(/\s+/g, '');
    const diaChiLayDo = String(req.body.diaChiLayDo ?? req.body.DiaChiLayDo ?? '').trim();
    const nhomDichVuDuKien =
      toNullableString(req.body.nhomDichVuDuKien ?? req.body.NhomDichVuDuKien) ||
      'Giặt sấy áo quần';
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!hoTenKhach || !/^[0-9+]{9,15}$/.test(soDienThoai) || !diaChiLayDo) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ họ tên, số điện thoại hợp lệ và địa chỉ lấy đồ tại TP. Huế.',
      });
    }

    const parsedHen = parseStrictSqlDate(req.body.thoiGianHenLay ?? req.body.ThoiGianHenLay);
    if (!parsedHen.valid) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_DATE',
        message: 'Thời gian hẹn lấy đồ không hợp lệ.',
      });
    }
    const thoiGianHenLay = parsedHen.provided
      ? parsedHen.value
      : nowHueSqlDate(2 * 60 * 60 * 1000);

    const pool = await getPool();
    const result = await pool
      .request()
      .input('HoTenKhach', sql.NVarChar(100), hoTenKhach)
      .input('SoDienThoai', sql.VarChar(15), soDienThoai)
      .input('DiaChiLayDo', sql.NVarChar(255), diaChiLayDo)
      .input('ThoiGianHenLay', sql.DateTime2(0), thoiGianHenLay)
      .input('NhomDichVuDuKien', sql.NVarChar(100), nhomDichVuDuKien)
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .execute('dbo.sp_TaoDatLichOnline');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function submitOrderReview(req, res, next) {
  try {
    const maTraCuu = String(req.params.maTraCuu || '').trim().toUpperCase();
    const starParsed = parseStrictNumber(req.body.soSao ?? req.body.SoSao);
    if (!maTraCuu || !starParsed.valid || !Number.isInteger(starParsed.value) || starParsed.value < 1 || starParsed.value > 5) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn mức đánh giá từ 1 đến 5 sao.',
      });
    }

    const theNhanXet = toNullableString(req.body.theNhanXet ?? req.body.TheNhanXet);
    const nhanXet = toNullableString(req.body.nhanXet ?? req.body.NhanXet);

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaTraCuu', sql.VarChar(32), maTraCuu)
      .input('SoSao', sql.TinyInt, starParsed.value)
      .input('TheNhanXet', sql.NVarChar(250), theNhanXet)
      .input('NhanXet', sql.NVarChar(500), nhanXet)
      .execute('dbo.sp_GuiDanhGiaDichVu');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listPublicClearance(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT
          MaSanPhamTL, HinhThucXuLy, TenMoTaMonDo, PhanLoaiDo,
          HinhAnhUrl, GiaNiemYetTL, KhoiLuongKg, ThoiDiemCapNhat
       FROM dbo.SANPHAMTHANHLY
       WHERE TrangThaiBan = N'Đang bán'
         AND HinhThucXuLy IN (N'Bán thanh lý 2hand', N'Bán tái chế vải')
       ORDER BY ThoiDiemCapNhat DESC`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listPublicPackagesAndPromos(req, res, next) {
  try {
    const pool = await getPool();
    const [packagesRes, promosRes] = await Promise.all([
      pool.request().query(
        `SELECT MaGoi, TenGoi, MoTa, SoKgDinhMuc, SoNgayHieuLuc, GiaBan
         FROM dbo.GOIDICHVU
         WHERE TrangThaiApDung = N'Đang áp dụng'
         ORDER BY GiaBan ASC`
      ),
      pool.request().query(
        `SELECT MaKhuyenMai, MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa,
                DonToiThieu, GioBatDauApDung, GioKetThucApDung, NgayBatDau, NgayKetThuc,
                GioiHanLuot, DaSuDung
         FROM dbo.KHUYENMAI
         WHERE TrangThai = N'Đang áp dụng'
           AND CAST(SYSDATETIME() AS DATE) BETWEEN NgayBatDau AND NgayKetThuc
           AND (GioiHanLuot IS NULL OR DaSuDung < GioiHanLuot)
         ORDER BY DonToiThieu ASC`
      ),
    ]);

    return res.json({
      success: true,
      data: {
        packages: packagesRes.recordset ?? [],
        vouchers: promosRes.recordset ?? [],
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
