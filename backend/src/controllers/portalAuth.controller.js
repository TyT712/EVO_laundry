import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { getPool, sql } from '../config/db.js';
import { getJwtSecret } from '../config/env.js';
import { handleControllerError } from '../middlewares/error.middleware.js';

// Lưu OTP tạm trong RAM (TTL 5 phút, tối đa 5 lần nhập sai) — không lưu plaintext OTP trong DB
const otpStore = new Map();
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function hashOtp(phone, code) {
  return crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${phone}:${code}`)
    .digest('hex');
}

export async function requestCustomerOtp(req, res, next) {
  try {
    const phone = String(req.body.soDienThoai ?? req.body.SoDienThoai ?? '').trim();
    if (!/^0\d{8,10}$/.test(phone)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_PHONE',
        message: 'Số điện thoại không đúng định dạng Việt Nam.',
      });
    }

    const pool = await getPool();
    const custRes = await pool
      .request()
      .input('SoDienThoai', sql.VarChar(15), phone)
      .query('SELECT MaKhachHang, HoTen FROM dbo.KHACHHANG WHERE SoDienThoai = @SoDienThoai');

    const cust = custRes.recordset?.[0];
    const otpCode = String(crypto.randomInt(100000, 999999));

    if (cust) {
      otpStore.set(phone, {
        hash: hashOtp(phone, otpCode),
        maKhachHang: cust.MaKhachHang,
        expiresAt: Date.now() + OTP_TTL_MS,
        attempts: 0,
      });
    }

    const isProd = process.env.NODE_ENV === 'production';
    return res.json({
      success: true,
      message: 'Nếu số điện thoại tồn tại trên hệ thống, mã OTP 6 chữ số đã được gửi.',
      data: {
        expiresInSeconds: OTP_TTL_MS / 1000,
        ...(isProd || !cust ? {} : { demoOtp: otpCode }),
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function verifyCustomerOtp(req, res, next) {
  try {
    const phone = String(req.body.soDienThoai ?? req.body.SoDienThoai ?? '').trim();
    const otp = String(req.body.otp ?? req.body.maOtp ?? '').trim();
    const entry = otpStore.get(phone);

    if (!entry || entry.expiresAt < Date.now()) {
      otpStore.delete(phone);
      return res.status(401).json({
        success: false,
        code: 'OTP_INVALID_OR_EXPIRED',
        message: 'Mã OTP không chính xác hoặc đã hết hạn.',
      });
    }

    entry.attempts += 1;
    if (entry.attempts > OTP_MAX_ATTEMPTS) {
      otpStore.delete(phone);
      return res.status(429).json({
        success: false,
        code: 'OTP_MAX_ATTEMPTS',
        message: 'Bạn đã nhập sai OTP quá nhiều lần. Vui lòng yêu cầu mã mới.',
      });
    }

    const expected = Buffer.from(entry.hash, 'hex');
    const actual = Buffer.from(hashOtp(phone, otp), 'hex');
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      return res.status(401).json({
        success: false,
        code: 'OTP_INVALID_OR_EXPIRED',
        message: 'Mã OTP không chính xác hoặc đã hết hạn.',
      });
    }

    otpStore.delete(phone);
    const token = jwt.sign(
      {
        sub: entry.maKhachHang,
        MaKhachHang: entry.maKhachHang,
        VaiTro: 'Khách hàng',
      },
      getJwtSecret(),
      { algorithm: 'HS256', expiresIn: '2h' }
    );

    return res.json({
      success: true,
      data: {
        token,
        maKhachHang: entry.maKhachHang,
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

    const [profileRes, ordersRes] = await Promise.all([
      pool
        .request()
        .input('MaKhachHang', sql.VarChar(20), maKhachHang)
        .query(
          `SELECT MaKhachHang, HoTen, SoDienThoai, DiaChi, LoaiKhachHang, DiemTichLuy,
                  CAST(DiemTichLuy * 10 AS DECIMAL(14, 0)) AS GiaTriDoiToiDa
           FROM dbo.KHACHHANG
           WHERE MaKhachHang = @MaKhachHang`
        ),
      pool
        .request()
        .input('MaKhachHang', sql.VarChar(20), maKhachHang)
        .query(
          `SELECT TOP 30
              MaDonGiat, MaTraCuu, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo,
              TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan,
              MaCodeKhuyenMai, TongTienDichVu, TongPhiGiaoNhan,
              SoTienGiamKhuyenMai, DiemSuDung, SoTienGiamTuDiem, TongTienThanhToan
           FROM dbo.vw_DonGiatSay_TongHop
           WHERE MaKhachHang = @MaKhachHang
           ORDER BY ThoiDiemTao DESC`
        ),
    ]);

    return res.json({
      success: true,
      data: {
        profile: profileRes.recordset?.[0] ?? null,
        orders: ordersRes.recordset ?? [],
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
