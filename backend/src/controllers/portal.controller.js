import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { ensureTodayFlashPromos, getFlashPromos, promoReservationsSql } from '../services/flashPromo.service.js';
import { getOrLoadPortalCache } from '../services/portalCache.service.js';
import {
  formatBookingMeta,
  maskAddress,
  maskPhone,
  maskReviewName,
  normalizePromoCode,
  withBookingMeta,
} from '../utils/domainTags.js';
import {
  generateCode,
  nowHueSqlDate,
  parseStrictNumber,
  parseStrictSqlDate,
  toNullableString,
} from '../utils/helpers.js';

export async function listPublicServices(req, res, next) {
  try {
    const forceRefresh = req.query.refresh === '1';
    const data = await getOrLoadPortalCache('services', 300_000, async () => {
      const pool = await getPool();
      const result = await pool.request().query(
        `SELECT MaDichVu, NhomDichVu, DonViTinh, TenDichVu, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc
         FROM dbo.vw_DichVu
         WHERE TrangThaiApDung = N'Đang áp dụng'
         ORDER BY NhomDichVu, MaDichVu`
      );
      return result.recordset ?? [];
    }, { forceRefresh });
    res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=60');
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listPublicReviews(req, res, next) {
  try {
    const forceRefresh = req.query.refresh === '1';
    const data = await getOrLoadPortalCache('reviews', 120_000, loadPublicReviews, { forceRefresh });
    res.set('Cache-Control', 'public, max-age=30, s-maxage=120, stale-while-revalidate=60');
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

async function loadPublicReviews() {
  const pool = await getPool();
  const [summaryResult, itemsResult] = await Promise.all([
    pool.request().query(
      `SELECT COUNT(*) AS totalReviews,
              COUNT(CASE WHEN SoSao = 5 THEN 1 END) AS fiveStarCount,
              CAST(ISNULL(AVG(CAST(SoSao AS DECIMAL(4,2))), 0) AS DECIMAL(4,2)) AS averageRating
       FROM dbo.vw_DanhGiaDichVu`
    ),
    pool.request().query(
      `WITH RankedFiveStar AS (
         SELECT MaDanhGia, TenKhachHang, SoSao, TheNhanXet, NhanXet, ThoiDiemDanhGia,
                ROW_NUMBER() OVER (
                  PARTITION BY ISNULL(NULLIF(LTRIM(RTRIM(NhanXet)), N''), MaDanhGia)
                  ORDER BY ThoiDiemDanhGia DESC, MaDanhGia DESC
                ) AS rn
         FROM dbo.vw_DanhGiaDichVu
         WHERE SoSao = 5
       )
       SELECT TOP (6) MaDanhGia, TenKhachHang, SoSao, TheNhanXet, NhanXet, ThoiDiemDanhGia
       FROM RankedFiveStar
       WHERE rn = 1
       ORDER BY ThoiDiemDanhGia DESC, MaDanhGia DESC`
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
  return {
    summary: {
      totalReviews: Number(row.totalReviews ?? 0),
      fiveStarCount: Number(row.fiveStarCount ?? 0),
      averageRating: Number(row.averageRating ?? 0),
    },
    items,
  };
}

export async function listPublicFlashPromos(req, res, next) {
  res.set('Cache-Control', 'no-store');
  try {
    const forceRefresh = req.query.refresh === '1';
    const data = await getOrLoadPortalCache('flash-promos', 10_000,
      async () => getFlashPromos(await getPool()), { forceRefresh });
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listPublicPromos(req, res, next) {
  res.set('Cache-Control', 'no-store');
  try {
    const forceRefresh = req.query.refresh === '1';
    const data = await getOrLoadPortalCache('promos', 10_000, loadPublicPromos, { forceRefresh });
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

async function loadPublicPromos() {
  const pool = await getPool();
  const { today, time } = await ensureTodayFlashPromos(pool);
  const result = await pool.request()
    .input('Today', sql.VarChar(10), today)
    .input('StoreTime', sql.VarChar(8), time)
    .query(`SELECT MaKhuyenMai, MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa,
            DonToiThieu, GioBatDauApDung, GioKetThucApDung, NgayBatDau, NgayKetThuc,
            GioiHanLuot, DaSuDung
     FROM dbo.KHUYENMAI AS promo
     ${promoReservationsSql}
     WHERE TrangThai = N'Đang áp dụng'
       AND @Today BETWEEN NgayBatDau AND NgayKetThuc
       AND (GioBatDauApDung IS NULL OR CONVERT(TIME(0), @StoreTime) BETWEEN GioBatDauApDung AND GioKetThucApDung)
       AND (GioiHanLuot IS NULL OR DaSuDung + ReservedCount < GioiHanLuot)
     ORDER BY NgayKetThuc ASC`);
  return result.recordset ?? [];
}

async function checkPublicPromo(connection, maCode, checkTime) {
  const result = await connection.request()
    .input('MaCode', sql.VarChar(30), maCode)
    .input('CheckTime', sql.Bit, checkTime)
    .query(`DECLARE @Now DATETIME2(7) = SYSDATETIME();
       DECLARE @StoreTime TIME(0) = CONVERT(TIME(0), CONVERT(CHAR(8), @Now, 108));
       SELECT MaKhuyenMai, MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa,
              DonToiThieu, GioBatDauApDung, GioKetThucApDung, NgayBatDau, NgayKetThuc,
              GioiHanLuot, DaSuDung,
              CASE
                WHEN TrangThai <> N'Đang áp dụng' THEN 'INACTIVE'
                WHEN CAST(@Now AS DATE) NOT BETWEEN NgayBatDau AND NgayKetThuc THEN 'OUTSIDE_DATES'
                WHEN (@CheckTime = 1 OR MaKhuyenMai LIKE 'FD%') AND (
                  @StoreTime < GioBatDauApDung OR @StoreTime > GioKetThucApDung
                ) THEN 'OUTSIDE_HOURS'
                WHEN GioiHanLuot IS NOT NULL AND DaSuDung + ReservedCount >= GioiHanLuot THEN 'LIMIT_REACHED'
              END AS InvalidReason
       FROM dbo.KHUYENMAI AS promo
       ${promoReservationsSql}
       WHERE MaCode = @MaCode`);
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
    const pool = await getPool();
    await ensureTodayFlashPromos(pool);
    const data = await checkPublicPromo(pool, maCode, true);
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
  res.set('Cache-Control', 'no-store');
  try {
    const maTraCuu = String(req.params.maTraCuu || '').trim().toUpperCase();
    if (!maTraCuu || maTraCuu.length < 3) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_TRACKING_CODE',
        message: 'Mã đơn giặt hoặc mã tra cứu không hợp lệ.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaTraCuu', sql.VarChar(32), maTraCuu)
      .execute('dbo.sp_TraCuuDonTheoMaTraCuu');

    const [orderRows = [], items = [], reviewRows = [], deliveries = [], extensions = []] = result.recordsets ?? [];
    const row = orderRows[0];
    if (!row) {
      return res.status(404).json({
        success: false,
        code: 'TRACKING_NOT_FOUND',
        message: 'Không tìm thấy đơn giặt phù hợp với mã đơn hoặc mã tra cứu này.',
      });
    }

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
        items,
        deliveries,
        extensions,
        review: reviewRows[0] ?? null,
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
      .query('SELECT TOP (1) MaDonGiat FROM dbo.DONGIATSAY WHERE MaTraCuu = @MaTraCuu OR MaDonGiat = @MaTraCuu');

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
      .query('SELECT TOP (1) MaDonGiat FROM dbo.DONGIATSAY WHERE MaTraCuu = @MaTraCuu OR MaDonGiat = @MaTraCuu');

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
    if (rawPromo != null && rawPromo !== '' && !maCode) return invalid('Mã khuyến mãi không hợp lệ.');
    // Only server-validated codes can produce reservation tags in a booking note.
    const ghiChu = formatBookingMeta(services, maCode, ghiChuKhach?.replace(/\[KM:/gi, '(KM:'));
    if (ghiChu === null) return invalid('Danh sách dịch vụ vượt quá dung lượng ghi chú của đặt lịch.');

    const saveBooking = (connection) => connection
      .request()
      .input('MaDatLich', sql.VarChar(20), maDatLich)
      .input('HoTenKhach', sql.NVarChar(100), hoTenKhach)
      .input('SoDienThoai', sql.VarChar(15), soDienThoai)
      .input('DiaChiLayDo', sql.NVarChar(255), diaChiLayDo)
      .input('ThoiGianHenLay', sql.DateTime2(0), thoiGianHenLay)
      .input('NhomDichVuDuKien', sql.NVarChar(100), nhomDichVuDuKien.slice(0, 100))
      .input('GhiChu', sql.NVarChar(400), ghiChu || null)
      .execute('dbo.sp_TaoDatLichOnline');

    let result;
    if (maCode) {
      await ensureTodayFlashPromos(pool);
      const transaction = pool.transaction();
      let rolledBack = false;
      transaction.on('rollback', () => { rolledBack = true; });
      await transaction.begin();
      try {
        // Hold the promo's update lock through the reservation write.
        await transaction.request()
          .input('MaCode', sql.VarChar(30), maCode)
          .query(`SELECT MaKhuyenMai FROM dbo.KHUYENMAI WITH (UPDLOCK, HOLDLOCK)
                  WHERE MaCode = @MaCode`);
        const promoCheck = await checkPublicPromo(transaction, maCode, false);
        if (!promoCheck.valid) {
          await transaction.rollback();
          return res.status(400).json({ success: false, code: promoCheck.reason, message: promoCheck.message });
        }
        result = await saveBooking(transaction);
        await transaction.commit();
      } catch (err) {
        if (!rolledBack) await transaction.rollback();
        throw err;
      }
    } else {
      result = await saveBooking(pool);
    }

    return res.status(201).json({
      success: true,
      data: withBookingMeta(result.recordset?.[0]),
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
