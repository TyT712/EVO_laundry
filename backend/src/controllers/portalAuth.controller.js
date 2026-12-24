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

    const isProd = process.env.NODE_ENV === 'production';
    const smsUrl = process.env.PORTAL_OTP_SMS_URL;
    const smsToken = process.env.PORTAL_OTP_SMS_TOKEN;
    if (isProd && (!smsToken || !smsUrl?.startsWith('https://'))) {
      return res.status(503).json({ success: false, message: 'Dịch vụ gửi OTP đang tạm gián đoạn.' });
    }

    const pool = await getPool();
    const custRes = await pool
      .request()
      .input('SoDienThoai', sql.VarChar(15), phone)
      .query(`
        SELECT MaKhachHang FROM dbo.KHACHHANG WHERE SoDienThoai = @SoDienThoai;
        SELECT MaDaiDien, MaHopDong FROM dbo.DAIDIENB2B
        WHERE SoDienThoai = @SoDienThoai AND TrangThai = N'Đang hoạt động';`);

    const cust = custRes.recordset?.[0];
    const otpCode = String(crypto.randomInt(100000, 1000000));

    const delegates = custRes.recordsets[1];
    const eligible = Boolean(cust || delegates.length);
    let delivered = eligible;
    if (eligible && isProd) {
      try {
        const response = await fetch(smsUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${smsToken}` },
          body: JSON.stringify({ to: phone, message: `EVO Laundry: Mã OTP của bạn là ${otpCode}, có hiệu lực 5 phút.` }),
          signal: AbortSignal.timeout(5000),
        });
        delivered = response.ok;
      } catch {
        delivered = false;
      }
    }
    if (delivered) {
      otpStore.set(phone, {
        hash: hashOtp(phone, otpCode),
        maKhachHang: cust?.MaKhachHang ?? null,
        delegates,
        expiresAt: Date.now() + OTP_TTL_MS,
        attempts: 0,
      });
    }

    return res.json({
      success: true,
      message: 'Nếu số điện thoại tồn tại trên hệ thống, mã OTP 6 chữ số đã được gửi.',
      data: {
        expiresInSeconds: OTP_TTL_MS / 1000,
        ...(isProd || !eligible ? {} : { demoOtp: otpCode }),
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
        sub: entry.maKhachHang ?? phone,
        tokenType: 'customer',
        SoDienThoai: phone,
        scopes: [...(entry.maKhachHang ? ['customer'] : []), ...(entry.delegates.length ? ['b2b:representative'] : [])],
        representatives: entry.delegates,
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
