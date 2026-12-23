import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { getPool, sql } from '../config/db.js';
import { getJwtSecret } from '../config/env.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import {
  generateCode,
  nowHueSqlDate,
  parseStrictNumber,
  parseStrictSqlDate,
  toNullableString,
} from '../utils/helpers.js';

// Lưu OTP tạm trong RAM (TTL 5 phút, tối đa 5 lần nhập sai) — không lưu plaintext OTP trong DB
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

export async function listPublicServices(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT MaDichVu, NhomDichVu, DonViTinh, TenDichVu, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc
       FROM dbo.vw_DichVu
       WHERE TrangThaiApDung = N'Đang áp dụng'
       ORDER BY NhomDichVu, MaDichVu`
    );
    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

function maskReviewName(name) {
  const words = name?.trim() ? name.trim().split(/\s+/u) : [];
  if (words.length === 0) return 'Khách hàng EVO';
  const initial = (word) => [...word][0];
  if (words.length === 1) return `${initial(words[0])}***`;
  if (words.length === 2) return `${words[0]} ${initial(words[1])}***`;
  return [words[0], ...words.slice(1, -1).map((word) => `${initial(word)}.`), words.at(-1)].join(' ');
}

export async function listPublicReviews(req, res, next) {
  try {
    const pool = await getPool();
    const [summaryResult, itemsResult] = await Promise.all([
      pool.request().query(
        `SELECT COUNT(*) AS totalReviews,
                CAST(ISNULL(AVG(CAST(SoSao AS DECIMAL(4,2))), 0) AS DECIMAL(4,2)) AS averageRating
         FROM dbo.vw_DanhGiaDichVu`
      ),
      pool.request().query(
        `SELECT TOP (6) MaDanhGia, TenKhachHang, SoSao, TheNhanXet, NhanXet, ThoiDiemDanhGia
         FROM dbo.vw_DanhGiaDichVu
         ORDER BY CASE WHEN SoSao >= 4 THEN 0 ELSE 1 END, ThoiDiemDanhGia DESC, MaDanhGia DESC`
      ),
    ]);
    const row = summaryResult.recordset?.[0] ?? {};
    const items = itemsResult.recordset.map((review) => ({
      MaDanhGia: review.MaDanhGia,
      TenKhachHangAnDanh: maskReviewName(review.TenKhachHang),
      SoSao: review.SoSao,
      TheNhanXet: review.TheNhanXet,
      NhanXet: review.NhanXet,
      ThoiDiemDanhGia: review.ThoiDiemDanhGia,
    }));
    return res.json({
      success: true,
      data: {
        summary: {
          totalReviews: Number(row.totalReviews ?? 0),
          averageRating: Number(row.averageRating ?? 0),
        },
        items,
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listPublicPromos(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT MaKhuyenMai, MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa,
              DonToiThieu, GioBatDauApDung, GioKetThucApDung, NgayBatDau, NgayKetThuc,
              GioiHanLuot, DaSuDung
       FROM dbo.KHUYENMAI
       WHERE TrangThai = N'Đang áp dụng'
         AND CAST(SYSDATETIME() AS DATE) BETWEEN NgayBatDau AND NgayKetThuc
         AND (GioiHanLuot IS NULL OR DaSuDung < GioiHanLuot)
       ORDER BY NgayKetThuc ASC`
    );
    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export function parseBookingMeta(ghiChu) {
  const [, services, promo, note] =
    /^(?:\[DV:([^\]\r\n]+)\][ \t]*)?(?:\[KM:([^\]\r\n]+)\])?([\s\S]*)$/.exec(ghiChu?.trim() ?? '');
  const dichVuKhachChon = [];
  for (const item of services?.split(',') ?? []) {
    const [MaDichVu, quantity, extra] = item.split(':');
    const SoLuong = Number(quantity);
    if (MaDichVu && quantity && extra === undefined && Number.isFinite(SoLuong) && SoLuong >= 0) {
      dichVuKhachChon.push({ MaDichVu, SoLuong });
    }
  }
  return { dichVuKhachChon, maCodeKhuyenMai: promo ?? null, ghiChuSach: note.trim() };
}

export function withBookingMeta(booking) {
  if (!booking) return null;
  const { dichVuKhachChon, maCodeKhuyenMai, ghiChuSach } = parseBookingMeta(booking.GhiChu);
  return { ...booking, DichVuKhachChon: dichVuKhachChon, MaCodeKhuyenMai: maCodeKhuyenMai, GhiChuSach: ghiChuSach };
}

export function formatBookingMeta(services, promo, note) {
  const serviceTag = services.length
    ? `[DV:${services.map(({ MaDichVu, SoLuong }) => `${MaDichVu}:${SoLuong}`).join(',')}]`
    : '';
  const prefix = serviceTag + (promo ? `[KM:${promo}]` : '');
  if (prefix.length > 400) return null;
  // Các tag đầu ghi chú được dành riêng cho dữ liệu do backend tạo.
  const cleanNote = (note ?? '')
    .replace(/\[KM_DATLICH:[^\]\r\n]*\]/g, '')
    .trim()
    .replace(/^(?:\[(?:DV|KM):[^\]\r\n]*\]\s*)+/, '');
  return [prefix, cleanNote].filter(Boolean).join(' ').slice(0, 400);
}

export function normalizePromoCode(value) {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return /^[^\[\]\r\n]{1,30}$/.test(code) ? code : null;
}

async function checkPublicPromo(pool, maCode, checkTime) {
  const result = await pool.request()
    .input('MaCode', sql.VarChar(30), maCode)
    .input('CheckTime', sql.Bit, checkTime)
    .query(`DECLARE @Now DATETIME2(0) = SYSDATETIME();
       SELECT MaKhuyenMai, MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa,
              DonToiThieu, GioBatDauApDung, GioKetThucApDung, NgayBatDau, NgayKetThuc,
              GioiHanLuot, DaSuDung,
              CASE
                WHEN TrangThai <> N'Đang áp dụng' THEN 'INACTIVE'
                WHEN CAST(@Now AS DATE) NOT BETWEEN NgayBatDau AND NgayKetThuc THEN 'OUTSIDE_DATES'
                WHEN @CheckTime = 1 AND (
                  CAST(@Now AS TIME(0)) < GioBatDauApDung OR CAST(@Now AS TIME(0)) > GioKetThucApDung
                ) THEN 'OUTSIDE_HOURS'
                WHEN GioiHanLuot IS NOT NULL AND DaSuDung >= GioiHanLuot THEN 'LIMIT_REACHED'
              END AS InvalidReason
       FROM dbo.KHUYENMAI WHERE MaCode = @MaCode`);
  const row = result.recordset?.[0];
  if (!row) {
    return { valid: false, reason: 'NOT_FOUND', message: 'Mã khuyến mãi không tồn tại.' };
  }
  const { InvalidReason: reason, ...promo } = row;
  const messages = {
    INACTIVE: 'Chương trình khuyến mãi hiện không áp dụng.',
    OUTSIDE_DATES: 'Mã khuyến mãi chưa đến ngày áp dụng hoặc đã hết hạn.',
    OUTSIDE_HOURS: 'Hiện tại ngoài khung giờ áp dụng mã khuyến mãi.',
    LIMIT_REACHED: 'Mã khuyến mãi đã hết lượt sử dụng.',
  };
  return reason ? { valid: false, reason, message: messages[reason] } : { valid: true, promo };
}

export async function validatePublicPromo(req, res, next) {
  try {
    const maCode = normalizePromoCode(req.body.maCode);
    if (!maCode) {
      return res.json({
        success: true,
        data: { valid: false, reason: 'INVALID_CODE', message: 'Vui lòng nhập mã khuyến mãi hợp lệ.' },
      });
    }
    const data = await checkPublicPromo(await getPool(), maCode, true);
    if (!data.valid) return res.json({ success: true, data });

    const total = parseStrictNumber(req.body.tongTienDuKien);
    const { promo } = data;
    let uocTinhGiam = 0;
    if (total.valid && total.value > 0 && total.value >= Number(promo.DonToiThieu)) {
      const giaTri = Number(promo.GiaTriGiam);
      const discount = promo.LoaiGiam === 'Phần trăm'
        ? Math.min(Math.round(total.value * (giaTri / 100)), promo.GiamToiDa ?? Infinity)
        : giaTri;
      uocTinhGiam = Math.min(total.value, discount);
    }
    return res.json({
      success: true,
      data: { ...data, uocTinhGiam, message: 'Mã giảm giá hợp lệ.' },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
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
                (SELECT MAX(g.DenNgay) FROM dbo.GIAHANLUUKHO g WHERE g.MaDonGiat = v.MaDonGiat AND g.TrangThaiThanhToan = N'Đã thanh toán') AS GiaHanDenNgay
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

    const [itemsRes, reviewRes, deliveriesRes, extensionsRes] = await Promise.all([
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), row.MaDonGiat)
        .query(
          `SELECT MaDichVu, NhomDichVu, TenDichVu, DonViTinh, SoLuong, DonGiaApDung, MucGiaToiThieuApDung, ThanhTien, GhiChuTinhGia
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
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), row.MaDonGiat)
        .query(
          `SELECT MaGiaHan, TuNgay, DenNgay, SoTuanTinhPhi, PhiLuuKho, TrangThaiThanhToan, KenhYeuCau, ThoiDiemTao
           FROM dbo.vw_GiaHanLuuKho
           WHERE MaDonGiat = @MaDonGiat
           ORDER BY ThoiDiemTao DESC`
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
          LaKhachVangLai: Boolean(row.LaKhachVangLai),
          DiemTichLuyHienTai: Number(row.DiemTichLuyHienTai ?? 0),
          ThoiDiemTao: row.ThoiDiemTao,
          ThoiGianHenTra: row.ThoiGianHenTra,
          ThoiDiemTraDo: row.ThoiDiemTraDo,
          TrangThaiDon: row.TrangThaiDon,
          TrangThaiThanhToan: row.TrangThaiThanhToan,
          PhuongThucThanhToan: row.PhuongThucThanhToan,
          MaCodeKhuyenMai: row.MaCodeKhuyenMai,
          TongTienDichVu: Number(row.TongTienDichVu ?? 0),
          TongPhiGiaoNhan: Number(row.TongPhiGiaoNhan ?? 0),
          SoTienGiamKhuyenMai: Number(row.SoTienGiamKhuyenMai ?? 0),
          DiemSuDung: Number(row.DiemSuDung ?? 0),
          SoTienGiamTuDiem: Number(row.SoTienGiamTuDiem ?? 0),
          TongTienThanhToan: Number(row.TongTienThanhToan ?? 0),
          ConChoCanKg: Boolean(row.ConChoCanKg),
          PhiLuuKhoDuKien: Number(row.PhiLuuKhoDuKien ?? 0),
          GiaHanDenNgay: row.GiaHanDenNgay,
        },
        items: itemsRes.recordset ?? [],
        deliveries: deliveriesRes.recordset ?? [],
        extensions: extensionsRes.recordset ?? [],
        review: reviewRes.recordset?.[0] ?? null,
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function submitOrderReview(req, res, next) {
  try {
    const maTraCuu = String(req.params.maTraCuu || '').trim().toUpperCase();
    const saoParsed = parseStrictNumber(req.body.soSao ?? req.body.SoSao);
    const theNhanXet = toNullableString(req.body.theNhanXet ?? req.body.TheNhanXet);
    const nhanXet = toNullableString(req.body.nhanXet ?? req.body.NhanXet);

    if (!saoParsed.valid || !Number.isInteger(saoParsed.value) || saoParsed.value < 1 || saoParsed.value > 5) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Số sao đánh giá phải là số nguyên từ 1 đến 5.',
      });
    }

    const pool = await getPool();
    const lookup = await pool
      .request()
      .input('MaTraCuu', sql.VarChar(32), maTraCuu)
      .query('SELECT MaDonGiat FROM dbo.DONGIATSAY WHERE MaTraCuu = @MaTraCuu');

    const maDonGiat = lookup.recordset?.[0]?.MaDonGiat;
    if (!maDonGiat) {
      return res.status(404).json({
        success: false,
        code: 'TRACKING_NOT_FOUND',
        message: 'Không tìm thấy đơn giặt tương ứng với mã tra cứu.',
      });
    }

    const result = await pool
      .request()
      .input('MaDanhGia', sql.VarChar(20), generateCode('DGIA'))
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('SoSao', sql.TinyInt, saoParsed.value)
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

export async function requestStorageExtensionPublic(req, res, next) {
  try {
    const maTraCuu = String(req.params.maTraCuu || '').trim().toUpperCase();
    const tuNgay = toNullableString(req.body.tuNgay ?? req.body.TuNgay);
    const denNgay = toNullableString(req.body.denNgay ?? req.body.DenNgay);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

    if (!tuNgay || !denNgay || !dateRegex.test(tuNgay) || !dateRegex.test(denNgay)) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn khoảng ngày gia hạn hợp lệ (YYYY-MM-DD).',
      });
    }

    const pool = await getPool();
    const lookup = await pool
      .request()
      .input('MaTraCuu', sql.VarChar(32), maTraCuu)
      .query('SELECT MaDonGiat FROM dbo.DONGIATSAY WHERE MaTraCuu = @MaTraCuu');

    const maDonGiat = lookup.recordset?.[0]?.MaDonGiat;
    if (!maDonGiat) {
      return res.status(404).json({
        success: false,
        code: 'TRACKING_NOT_FOUND',
        message: 'Không tìm thấy đơn giặt tương ứng với mã tra cứu.',
      });
    }

    const result = await pool
      .request()
      .input('MaGiaHan', sql.VarChar(20), generateCode('GH'))
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('TuNgay', sql.Date, tuNgay)
      .input('DenNgay', sql.Date, denNgay)
      .input('PhiLuuKho', sql.Decimal(12, 0), null)
      .input('PhuongThucThanhToan', sql.NVarChar(30), null)
      .input('TrangThaiThanhToan', sql.NVarChar(30), 'Chờ thanh toán')
      .input('KenhYeuCau', sql.NVarChar(30), 'Cổng khách hàng')
      .input('MaCaLamViec', sql.VarChar(20), null)
      .input('MaNhanVienThucHien', sql.VarChar(20), null)
      .input('GhiChu', sql.NVarChar(300), ghiChu)
      .execute('dbo.sp_GiaHanLuuKho');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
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

export async function createOnlineBooking(req, res, next) {
  try {
    const maDatLich =
      toNullableString(req.body.maDatLich ?? req.body.MaDatLich) || generateCode('DL');
    const hoTenKhach = String(req.body.hoTenKhach ?? req.body.HoTenKhach ?? '').trim();
    const soDienThoai = String(req.body.soDienThoai ?? req.body.SoDienThoai ?? '').trim();
    const diaChiLayDo = String(req.body.diaChiLayDo ?? req.body.DiaChiLayDo ?? '').trim();
    let nhomDichVuDuKien = String(
      req.body.nhomDichVuDuKien ?? req.body.NhomDichVuDuKien ?? ''
    ).trim();
    const rawItems = req.body.dichVuChon ?? req.body.items;
    const rawPromo = req.body.maCodeKhuyenMai;
    const maCode = normalizePromoCode(rawPromo);
    const ghiChuKhach = toNullableString(req.body.ghiChu ?? req.body.GhiChu);
    const parsedHen = parseStrictSqlDate(req.body.thoiGianHenLay ?? req.body.ThoiGianHenLay);

    const invalid = (message) => res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message });
    if (!hoTenKhach || !soDienThoai || !diaChiLayDo || (rawItems == null && !nhomDichVuDuKien)) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ họ tên, SĐT, địa chỉ lấy đồ tại TP. Huế và nhóm dịch vụ dự kiến.',
      });
    }
    if (!parsedHen.valid) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_DATE',
        field: 'thoiGianHenLay',
        message: 'Thời gian hẹn lấy đồ không hợp lệ.',
      });
    }

    const thoiGianHenLay = parsedHen.provided ? parsedHen.value : nowHueSqlDate(2 * 60 * 60 * 1000);

    const pool = await getPool();
    const services = [];
    if (rawItems != null) {
      if (!Array.isArray(rawItems) || !rawItems.length) {
        return invalid('Vui lòng chọn ít nhất một dịch vụ.');
      }
      const result = await pool.request().query(
        `SELECT MaDichVu, TenDichVu, DonViTinh FROM dbo.vw_DichVu
         WHERE TrangThaiApDung = N'Đang áp dụng'`
      );
      const available = new Map((result.recordset ?? []).map((row) => [row.MaDichVu.toUpperCase(), row]));
      const selected = new Set();
      const names = [];
      for (const item of rawItems) {
        const code = toNullableString(item?.maDichVu ?? item?.MaDichVu)?.toUpperCase();
        const service = available.get(code);
        if (!service) return invalid('Có dịch vụ không tồn tại hoặc đã ngừng áp dụng.');
        if (selected.has(code)) return invalid('Danh sách dịch vụ có mã bị trùng.');
        const quantity = parseStrictNumber(item.soLuong ?? item.SoLuong);
        let SoLuong = 0;
        if (service.DonViTinh === 'Chiếc') {
          if (quantity.provided && (!quantity.valid || !Number.isInteger(quantity.value) || quantity.value > 99999999)) {
            return invalid('Số lượng dịch vụ tính theo chiếc phải là số nguyên hợp lệ.');
          }
          SoLuong = Math.max(1, quantity.provided ? quantity.value : 1);
        }
        selected.add(code);
        names.push(service.TenDichVu);
        services.push({ MaDichVu: service.MaDichVu, SoLuong });
      }
      nhomDichVuDuKien = names.join(', ');
    }
    let promoCode = null;
    if (rawPromo != null && rawPromo !== '') {
      if (!maCode) return invalid('Mã khuyến mãi không hợp lệ.');
      const promoCheck = await checkPublicPromo(pool, maCode, false);
      if (!promoCheck.valid) return invalid(promoCheck.message);
      promoCode = promoCheck.promo.MaCode;
    }
    const ghiChu = formatBookingMeta(services, promoCode, ghiChuKhach);
    if (ghiChu === null) return invalid('Danh sách dịch vụ vượt quá dung lượng ghi chú của đặt lịch.');

    const result = await pool
      .request()
      .input('MaDatLich', sql.VarChar(20), maDatLich)
      .input('HoTenKhach', sql.NVarChar(100), hoTenKhach)
      .input('SoDienThoai', sql.VarChar(15), soDienThoai)
      .input('DiaChiLayDo', sql.NVarChar(255), diaChiLayDo)
      .input('ThoiGianHenLay', sql.DateTime2(0), thoiGianHenLay)
      .input('NhomDichVuDuKien', sql.NVarChar(100), nhomDichVuDuKien.slice(0, 100))
      .input('GhiChu', sql.NVarChar(400), ghiChu || null)
      .execute('dbo.sp_TaoDatLichOnline');

    return res.status(201).json({
      success: true,
      data: withBookingMeta(result.recordset?.[0]),
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
