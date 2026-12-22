import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import {
  generateCode,
  nowHueSqlDate,
  parseBoolean,
  parseStrictSqlDate,
  toNullableString,
} from '../utils/helpers.js';
import { parseB2BSchedule } from './b2b.controller.js';

// ============================================================================
// Ưu tiên Khung giờ giao nhận cố định của Hợp đồng B2B trên màn hình Shipper
// Giờ địa phương TP. Huế (UTC+7); cửa sổ ưu tiên ±60 phút quanh khung giờ cố định / giờ hẹn.
// ============================================================================
const B2B_PRIORITY_WINDOW_MINUTES = 60;
const DELIVERY_DONE_STATUS = 'Giao thành công';
const DELIVERY_CANCELLED_STATUS = 'Đã hủy';

const pad2 = (n) => String(n).padStart(2, '0');

function getHueNowParts(nowMs = Date.now()) {
  const hueNow = new Date(nowMs + 7 * 60 * 60 * 1000);
  return {
    ymd: `${hueNow.getUTCFullYear()}-${pad2(hueNow.getUTCMonth() + 1)}-${pad2(hueNow.getUTCDate())}`,
    minutes: hueNow.getUTCHours() * 60 + hueNow.getUTCMinutes(),
  };
}

function parseHhMmToMinutes(hhmm) {
  if (typeof hhmm !== 'string') return null;
  const match = hhmm.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Tách ThoiGianHen trả từ mssql (DATETIME2 lưu giờ tường Huế) thành ngày YYYY-MM-DD + số phút trong ngày.
 * Với Date, thành phần UTC chính là giờ tường Huế (cùng quy ước với formatSqlWallClockIso trong helpers.js),
 * tránh lệch múi giờ của máy chủ.
 */
function getSqlWallClockParts(value) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return {
      ymd: `${value.getUTCFullYear()}-${pad2(value.getUTCMonth() + 1)}-${pad2(value.getUTCDate())}`,
      minutes: value.getUTCHours() * 60 + value.getUTCMinutes(),
    };
  }
  if (typeof value === 'string') {
    const match = value
      .trim()
      .match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?/);
    if (!match) return null;
    return {
      ymd: `${match[1]}-${match[2]}-${match[3]}`,
      minutes: Number(match[4] ?? 0) * 60 + Number(match[5] ?? 0),
    };
  }
  return null;
}

function isDeliveryPendingStatus(trangThaiGiaoNhan) {
  return ![DELIVERY_DONE_STATUS, DELIVERY_CANCELLED_STATUS].includes(trangThaiGiaoNhan);
}

/** Gắn thông tin khung giờ B2B + cờ ưu tiên (đang trong/gần khung giờ cố định ±60 phút) lên từng lượt giao nhận. */
export function enrichDeliveryItem(item, nowParts = getHueNowParts()) {
  if (!item) return item;

  const schedule = parseB2BSchedule(item.GhiChuHopDong);
  const khungGioCoDinh =
    item.LoaiLuot === 'Lấy đồ tận nơi' ? schedule.gioLayCoDinh : schedule.gioGiaoCoDinh;
  const isPending = isDeliveryPendingStatus(item.TrangThaiGiaoNhan);
  const laDonB2B = Boolean(item.LaDonB2B || item.MaHopDong);

  let laUuTienKhungGioB2B = false;
  let chenhLechPhutKhungGio = null;

  if (isPending && laDonB2B) {
    const henParts = getSqlWallClockParts(item.ThoiGianHen);
    const slotMinutes = parseHhMmToMinutes(khungGioCoDinh);
    const henTrongCuaSo =
      henParts !== null &&
      henParts.ymd <= nowParts.ymd &&
      Math.abs(henParts.minutes - nowParts.minutes) <= B2B_PRIORITY_WINDOW_MINUTES;

    if (slotMinutes !== null) {
      // Cách 1: hợp đồng đã cài khung giờ cố định cho loại lượt này
      const henHomNayHoacQuaHan = !henParts || henParts.ymd <= nowParts.ymd;
      if (
        henHomNayHoacQuaHan &&
        Math.abs(nowParts.minutes - slotMinutes) <= B2B_PRIORITY_WINDOW_MINUTES
      ) {
        laUuTienKhungGioB2B = true;
        chenhLechPhutKhungGio = slotMinutes - nowParts.minutes;
      } else if (henTrongCuaSo) {
        // ThoiGianHen thực tế cũng nằm trong ±60 phút so với giờ hiện tại Huế
        laUuTienKhungGioB2B = true;
        chenhLechPhutKhungGio = henParts.minutes - nowParts.minutes;
      }
    } else if (henTrongCuaSo) {
      // Cách 2: đơn B2B nhưng hợp đồng chưa cài khung giờ cố định -> xét theo ThoiGianHen thực tế
      laUuTienKhungGioB2B = true;
      chenhLechPhutKhungGio = henParts.minutes - nowParts.minutes;
    }
  }

  return {
    ...item,
    LaDonB2B: laDonB2B,
    GioLayCoDinh: schedule.gioLayCoDinh,
    GioGiaoCoDinh: schedule.gioGiaoCoDinh,
    KhungGioCoDinh: khungGioCoDinh,
    LaUuTienKhungGioB2B: laUuTienKhungGioB2B,
    ChenhLechPhutKhungGio: chenhLechPhutKhungGio,
    GhiChuHopDongSach: schedule.ghiChuSach,
  };
}

function toSortableDateTime(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? Number.NEGATIVE_INFINITY : value.getTime();
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed;
  }
  return Number.NEGATIVE_INFINITY;
}

function compareNullableDates(a, b) {
  const timeA = toSortableDateTime(a);
  const timeB = toSortableDateTime(b);
  if (timeA === timeB) return 0;
  if (timeA === Number.NEGATIVE_INFINITY) return -1;
  if (timeB === Number.NEGATIVE_INFINITY) return 1;
  return timeA - timeB;
}

/**
 * Thứ tự ưu tiên nhóm chờ giao nhận:
 *   1. LaUuTienKhungGioB2B = true lên đầu
 *   2. ThoiGianHen ASC
 *   3. ThoiDiemCapNhat ASC
 *   4. MaYeuCauGiaoNhan ASC
 */
export function compareDeliveryPriority(a, b) {
  const priorityDiff =
    Number(Boolean(b.LaUuTienKhungGioB2B)) - Number(Boolean(a.LaUuTienKhungGioB2B));
  if (priorityDiff !== 0) return priorityDiff;

  const henDiff = compareNullableDates(a.ThoiGianHen, b.ThoiGianHen);
  if (henDiff !== 0) return henDiff;

  const capNhatDiff = compareNullableDates(a.ThoiDiemCapNhat, b.ThoiDiemCapNhat);
  if (capNhatDiff !== 0) return capNhatDiff;

  return String(a.MaYeuCauGiaoNhan ?? '').localeCompare(String(b.MaYeuCauGiaoNhan ?? ''));
}

export async function listDeliveries(req, res, next) {
  try {
    const pool = await getPool();
    const pendingCod = req.query.pendingCod === '1';
    const includeCancelled = req.query.includeCancelled === '1';
    const statusFilter = toNullableString(req.query.status);
    const groupFilter = toNullableString(req.query.group); // 'pending' | 'done' | 'all'
    const paged = req.query.paged === '1';
    const nowParts = getHueNowParts();

    const doneSql = "TrangThaiGiaoNhan = N'Giao thành công'";
    const pendingSql = "TrangThaiGiaoNhan NOT IN (N'Giao thành công', N'Đã hủy')";

    const baseWhereClauses = [];
    const baseBindings = [];

    if (req.user.VaiTro === 'Nhân viên giao hàng') {
      // R06 & R03: Shipper chỉ thấy các lượt đã được phân công đích danh cho mình và không thuộc đơn đã hủy
      baseBindings.push(['MaNV', sql.VarChar(20), req.user.MaNhanVien]);
      baseWhereClauses.push('MaNhanVienGiaoHang = @MaNV');
      baseWhereClauses.push("TrangThaiDon <> N'Đã hủy'");
    } else if (!includeCancelled) {
      baseWhereClauses.push("TrangThaiDon <> N'Đã hủy'");
    }

    if (pendingCod) {
      baseWhereClauses.push(
        "TrangThaiGiaoNhan = N'Giao thành công' AND TrangThaiThanhToan = N'Chưa thanh toán' AND SoTienCanThuHo > 0"
      );
    }

    if (statusFilter) {
      baseBindings.push(['StatusFilter', sql.NVarChar(40), statusFilter]);
      baseWhereClauses.push('TrangThaiGiaoNhan = @StatusFilter');
    }

    const bindBase = (reqObj) => {
      for (const [name, type, val] of baseBindings) {
        reqObj.input(name, type, val);
      }
      return reqObj;
    };

    const listWhereClauses = [...baseWhereClauses];
    if (groupFilter === 'pending') {
      listWhereClauses.push(pendingSql);
    } else if (groupFilter === 'done') {
      listWhereClauses.push(doneSql);
    }

    const listWhereSql =
      listWhereClauses.length > 0 ? `WHERE ${listWhereClauses.join(' AND ')} ` : '';
    const orderBySql =
      groupFilter === 'pending'
        ? 'ORDER BY ThoiGianHen ASC, ThoiDiemCapNhat ASC, MaYeuCauGiaoNhan ASC'
        : 'ORDER BY ThoiDiemCapNhat DESC, MaYeuCauGiaoNhan DESC';

    // P2: Lọc theo nhóm trạng thái trên server + trả bộ đếm tồn độc lập + phân trang tải tiếp lịch sử
    if (paged) {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
      const offset = (page - 1) * limit;

      const baseWhereSql =
        baseWhereClauses.length > 0 ? `WHERE ${baseWhereClauses.join(' AND ')} ` : '';

      const pendingCodSql =
        "TrangThaiGiaoNhan = N'Giao thành công' AND TrangThaiThanhToan = N'Chưa thanh toán' AND SoTienCanThuHo > 0";

      const countsRes = await bindBase(pool.request()).query(
        `SELECT
            COUNT(*) AS totalAll,
            SUM(CASE WHEN ${pendingSql} THEN 1 ELSE 0 END) AS pendingCount,
            SUM(CASE WHEN ${doneSql} THEN 1 ELSE 0 END) AS doneCount,
            SUM(CASE WHEN ${pendingCodSql} THEN 1 ELSE 0 END) AS pendingCodCount,
            ISNULL(SUM(CASE WHEN ${pendingCodSql} THEN SoTienCanThuHo ELSE 0 END), 0) AS pendingCodAmount
         FROM dbo.vw_LichGiaoNhanShipper
         ${baseWhereSql}`
      );
      const c = countsRes.recordset?.[0] ?? {};
      const counts = {
        all: Number(c.totalAll ?? 0),
        pending: Number(c.pendingCount ?? 0),
        done: Number(c.doneCount ?? 0),
        pendingCod: Number(c.pendingCodCount ?? 0),
        pendingCodAmount: Number(c.pendingCodAmount ?? 0),
      };

      const total = pendingCod
        ? counts.pendingCod
        : groupFilter === 'pending'
        ? counts.pending
        : groupFilter === 'done'
        ? counts.done
        : counts.all;

      let items = [];
      let priorityB2BCount = null;
      const shouldPrioritizeB2BWindow = groupFilter === 'pending' && !pendingCod;

      if (shouldPrioritizeB2BWindow) {
        // Nhóm lượt đang chờ thường nhỏ: tải toàn bộ, enrich + sắp xếp ưu tiên khung giờ B2B rồi mới cắt trang
        // để đơn B2B đang trong/gần khung giờ cố định luôn nằm đầu trang 1.
        const allRes = await bindBase(pool.request()).query(
          `SELECT *
           FROM dbo.vw_LichGiaoNhanShipper
           ${listWhereSql}${orderBySql}`
        );
        const enriched = (allRes.recordset ?? []).map((row) =>
          enrichDeliveryItem(row, nowParts)
        );
        priorityB2BCount = enriched.filter((row) => row.LaUuTienKhungGioB2B).length;
        enriched.sort(compareDeliveryPriority);
        items = enriched.slice(offset, offset + limit);
      } else if (total > 0 && offset < total) {
        const itemsRes = await bindBase(pool.request())
          .input('Offset', sql.Int, offset)
          .input('Limit', sql.Int, limit)
          .query(
            `SELECT *
             FROM dbo.vw_LichGiaoNhanShipper
             ${listWhereSql}${orderBySql}
             OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY`
          );
        items = (itemsRes.recordset ?? []).map((row) => enrichDeliveryItem(row, nowParts));
      }

      const countsPayload = { ...counts };
      if (priorityB2BCount !== null) countsPayload.priorityB2B = priorityB2BCount;

      return res.json({
        success: true,
        data: {
          items,
          total,
          page,
          limit,
          hasMore: offset + items.length < total,
          counts: countsPayload,
        },
      });
    }

    const rawLimit = req.query.limit;
    const parsedLimit = rawLimit !== undefined && rawLimit !== '' ? parseInt(rawLimit, 10) : 300;
    const limit = Number.isInteger(parsedLimit)
      ? Math.min(500, Math.max(1, parsedLimit))
      : 300;

    if (groupFilter === 'pending' && !pendingCod) {
      // Non-paged nhóm đang chờ: sắp xếp ưu tiên khung giờ B2B trước khi cắt TOP limit
      const pendingRes = await bindBase(pool.request()).query(
        `SELECT *
         FROM dbo.vw_LichGiaoNhanShipper
         ${listWhereSql}${orderBySql}`
      );
      const enriched = (pendingRes.recordset ?? []).map((row) => enrichDeliveryItem(row, nowParts));
      enriched.sort(compareDeliveryPriority);
      return res.json({
        success: true,
        data: enriched.slice(0, limit),
      });
    }

    const result = await bindBase(pool.request())
      .input('Limit', sql.Int, limit)
      .query(
        `SELECT TOP (@Limit) * FROM dbo.vw_LichGiaoNhanShipper ${listWhereSql}${orderBySql}`
      );
    return res.json({
      success: true,
      data: (result.recordset ?? []).map((row) => enrichDeliveryItem(row, nowParts)),
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listShippers(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT MaNhanVien, HoTen, SoDienThoai
       FROM dbo.NHANVIEN
       WHERE VaiTro = N'Nhân viên giao hàng' AND TrangThaiLamViec = N'Đang làm việc'
       ORDER BY MaNhanVien`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createDelivery(req, res, next) {
  try {
    const maYeuCauGiaoNhan =
      toNullableString(req.body.maYeuCauGiaoNhan ?? req.body.MaYeuCauGiaoNhan) || generateCode('YC');
    const maDonGiat = toNullableString(req.body.maDonGiat ?? req.body.MaDonGiat);
    const loaiLuot = toNullableString(req.body.loaiLuot ?? req.body.LoaiLuot);
    const diaChiLayGiao = String(req.body.diaChiLayGiao ?? req.body.DiaChiLayGiao ?? '').trim();
    const soDienThoaiNhan = String(req.body.soDienThoaiNhan ?? req.body.SoDienThoaiNhan ?? '').trim();
    const maNhanVienShipper = toNullableString(
      req.body.maNhanVienShipper ?? req.body.MaNhanVienShipper
    );
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    // R11 & R12: Kiểm tra chặt định dạng ngày hẹn & boolean thu hộ
    const parsedHen = parseStrictSqlDate(req.body.thoiGianHen ?? req.body.ThoiGianHen);
    if (!parsedHen.valid) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_DELIVERY_DATE',
        field: 'thoiGianHen',
        message: 'Thời gian hẹn giao nhận không đúng định dạng ngày giờ hợp lệ.',
      });
    }
    const thoiGianHen = parsedHen.provided
      ? parsedHen.value
      : nowHueSqlDate(2 * 60 * 60 * 1000);

    const parsedCod = parseBoolean(req.body.thuHoTienDon ?? req.body.ThuHoTienDon, false);
    if (!parsedCod.valid) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_BOOLEAN',
        field: 'thuHoTienDon',
        message: 'Giá trị cờ thu hộ COD không hợp lệ (chỉ chấp nhận true/false).',
      });
    }

    if (!maDonGiat || !loaiLuot || !diaChiLayGiao || !soDienThoaiNhan) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ mã đơn giặt, loại lượt, địa chỉ và SĐT nhận.',
      });
    }

    const pool = await getPool();
    const orderResult = await pool.request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .query('SELECT MaHopDong, MaBangKe FROM dbo.vw_DonGiatSay_Nguon WHERE MaDonGiat = @MaDonGiat');
    const order = orderResult.recordset?.[0];
    if (order?.MaBangKe) {
      return res.status(409).json({ success: false, code: 'SQL_50978',
        message: 'Đơn đã chốt bảng kê B2B, không thể phát sinh thêm phí giao nhận.' });
    }
    if (order?.MaHopDong && parsedCod.value) {
      return res.status(409).json({ success: false, code: 'B2B_STATEMENT_REQUIRED',
        message: 'Đơn hợp đồng B2B thu tiền qua bảng kê, không thu hộ COD riêng.' });
    }
    const result = await pool
      .request()
      .input('MaYeuCauGiaoNhan', sql.VarChar(20), maYeuCauGiaoNhan)
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('LoaiLuot', sql.NVarChar(30), loaiLuot)
      .input('DiaChiLayGiao', sql.NVarChar(255), diaChiLayGiao)
      .input('SoDienThoaiNhan', sql.VarChar(15), soDienThoaiNhan)
      .input('ThoiGianHen', sql.DateTime2(0), thoiGianHen)
      .input('MaNhanVienShipper', sql.VarChar(20), maNhanVienShipper)
      .input('ThuHoTienDon', sql.Bit, parsedCod.value ? 1 : 0)
      .input('GhiChu', sql.NVarChar(255), ghiChu)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_TaoYeuCauGiaoNhan');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateDeliveryStatus(req, res, next) {
  try {
    const { maYeuCau } = req.params;
    const trangThaiMoi = toNullableString(req.body.trangThaiMoi ?? req.body.TrangThaiMoi);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);
    const maNhanVienShipper = toNullableString(
      req.body.maNhanVienShipper ?? req.body.MaNhanVienShipper
    );

    if (!trangThaiMoi) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn trạng thái giao nhận mới.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaYeuCauGiaoNhan', sql.VarChar(20), maYeuCau)
      .input('TrangThaiMoi', sql.NVarChar(40), trangThaiMoi)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .input('MaShipperPhanCong', sql.VarChar(20), maNhanVienShipper)
      .input('GhiChu', sql.NVarChar(255), ghiChu)
      .execute('dbo.sp_CapNhatTrangThaiGiaoNhan');

    let delivery = result.recordset?.[0] ?? null;
    if (!delivery) {
      const check = await pool
        .request()
        .input('MaYeuCauGiaoNhan', sql.VarChar(20), maYeuCau)
        .query('SELECT * FROM dbo.vw_LichGiaoNhanShipper WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan');
      delivery = check.recordset?.[0] ?? null;
    }

    return res.json({
      success: true,
      data: delivery,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function settleDeliveryCod(req, res, next) {
  try {
    const { maYeuCau } = req.params;
    const maCaLamViec = toNullableString(req.body.maCaLamViec ?? req.body.MaCaLamViec);
    const phuongThucThanhToan =
      toNullableString(req.body.phuongThucThanhToan ?? req.body.PhuongThucThanhToan) || 'Tiền mặt';

    if (!maCaLamViec) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn ca làm việc đang mở để quy tiền thu hộ COD.',
      });
    }

    if (phuongThucThanhToan !== 'Tiền mặt') {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        field: 'phuongThucThanhToan',
        message: 'Quy tiền thu hộ COD vào két ca chỉ hỗ trợ phương thức Tiền mặt.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaYeuCauGiaoNhan', sql.VarChar(20), maYeuCau)
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_QuyTienThuHoVaoCa');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
