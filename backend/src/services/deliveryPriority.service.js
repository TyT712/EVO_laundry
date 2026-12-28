import { parseB2BSchedule, stripBookingMetaTags } from '../utils/domainTags.js';
import { parseStrictSqlDate, toNullableString } from '../utils/helpers.js';

let dbModulePromise = null;
function loadDbModule() {
  if (!dbModulePromise) dbModulePromise = import('../config/db.js');
  return dbModulePromise;
}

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
  return ![DELIVERY_DONE_STATUS, DELIVERY_CANCELLED_STATUS, 'Giao thất bại'].includes(trangThaiGiaoNhan);
}

/** Gắn thông tin khung giờ B2B + cờ ưu tiên (đang trong/gần khung giờ cố định ±60 phút) lên từng lượt giao nhận. */
function enrichDeliveryItem(item, nowParts = getHueNowParts()) {
  if (!item) return item;

  const schedule = parseB2BSchedule(item.GhiChuHopDong);
  const khungGioCoDinh =
    item.KhungGioCoDinh ?? (item.LoaiLuot === 'Lấy đồ tận nơi' ? schedule.gioLayCoDinh : schedule.gioGiaoCoDinh);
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
    ...(item.GhiChu !== undefined && { GhiChu: stripBookingMetaTags(item.GhiChu) }),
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
function compareDeliveryPriority(a, b) {
  const priorityDiff =
    Number(Boolean(b.LaUuTienKhungGioB2B)) - Number(Boolean(a.LaUuTienKhungGioB2B));
  if (priorityDiff !== 0) return priorityDiff;

  const henDiff = compareNullableDates(a.ThoiGianHen, b.ThoiGianHen);
  if (henDiff !== 0) return henDiff;

  const capNhatDiff = compareNullableDates(a.ThoiDiemCapNhat, b.ThoiDiemCapNhat);
  if (capNhatDiff !== 0) return capNhatDiff;

  return String(a.MaYeuCauGiaoNhan ?? '').localeCompare(String(b.MaYeuCauGiaoNhan ?? ''));
}

export async function fetchDeliveries(query, user, deps = {}) {
  const hasFullDeps = deps.getPool && deps.queryWithSessionContext && deps.sql;
  const db = hasFullDeps ? deps : await loadDbModule();
  const getPoolFn = deps.getPool ?? db.getPool;
  const queryWithSessionContextFn = deps.queryWithSessionContext ?? db.queryWithSessionContext;
  const sql = deps.sql ?? db.sql;
  const pool = await getPoolFn();
  const pendingCod = query.pendingCod === '1' || query.codStatus === 'pending';
  const poolScope = query.scope === 'pool';
  const from = parseStrictSqlDate(query.fromDate);
  const to = parseStrictSqlDate(query.toDate);
  if (!from.valid || !to.valid || (from.provided && to.provided && from.value > to.value)
    || (query.scope && !['mine', 'pool'].includes(query.scope))
    || (query.codStatus && !['pending', 'settled'].includes(query.codStatus))
    || (query.loaiLuot && !['Lấy đồ tận nơi', 'Giao trả tận nơi'].includes(query.loaiLuot))) {
    throw Object.assign(new Error('Bộ lọc giao nhận không hợp lệ.'), { statusCode: 400 });
  }
  const commission = await pool.request().input('MaNV', sql.VarChar(20), user.MaNhanVien)
    .query('SELECT HoaHongMoiLuotShip FROM dbo.NHANVIEN WHERE MaNhanVien = @MaNV');
  const hoaHongMoiLuotShip = Number(commission.recordset[0]?.HoaHongMoiLuotShip ?? 0);

  if (poolScope) {
    const result = await pool.request()
      .input('Loai', sql.NVarChar(30), query.loaiLuot ?? null)
      .input('Tu', sql.Date, from.value ?? null).input('Den', sql.Date, to.value ?? null)
      .query(`SELECT * FROM dbo.vw_LuotGiaoNhanChoNhan
        WHERE (@Loai IS NULL OR LoaiLuot = @Loai)
          AND (@Tu IS NULL OR ThoiGianHen >= @Tu)
          AND (@Den IS NULL OR CAST(ThoiGianHen AS DATE) <= @Den)`);
    const rows = query.codStatus || pendingCod ? [] : result.recordset.map((row) => enrichDeliveryItem(row));
    rows.sort(compareDeliveryPriority);
    const data = rows.map((row) => ({
      MaYeuCauGiaoNhan: row.MaYeuCauGiaoNhan,
      MaDonGiat: row.MaDonGiat,
      LoaiLuot: row.LoaiLuot,
      TenKhachHang: row.TenKhachHang,
      SoDienThoaiNhan: row.SoDienThoaiNhan,
      DiaChiLayGiao: row.DiaChiLayGiao,
      KhuVuc: row.KhuVuc,
      ThoiGianHen: row.ThoiGianHen,
      PhiGiaoNhan: row.PhiGiaoNhan,
      SoTienThuHo: row.SoTienThuHo,
      GhiChu: row.GhiChu,
      LaDonB2B: row.LaDonB2B,
      LaUuTienKhungGioB2B: row.LaUuTienKhungGioB2B,
      KhungGioCoDinh: row.KhungGioCoDinh,
    }));
    if (query.paged === '1') {
      const page = Math.max(1, parseInt(query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 25));
      const end = page * limit;
      return { success: true, hoaHongMoiLuotShip, data: {
        items: data.slice(end - limit, end), page, limit, total: data.length, hasMore: end < data.length,
      } };
    }
    return { success: true, hoaHongMoiLuotShip, data: data.slice(0, Math.min(500, Math.max(1, parseInt(query.limit, 10) || 300))) };
  }
  const includeCancelled = query.includeCancelled === '1';
  const statusFilter = toNullableString(query.status);
  const groupFilter = toNullableString(query.group); // 'pending' | 'done' | 'all'
  const paged = query.paged === '1';
  const nowParts = getHueNowParts();

  const doneSql = "TrangThaiGiaoNhan = N'Giao thành công'";
  const pendingSql = "TrangThaiGiaoNhan NOT IN (N'Giao thành công', N'Đã hủy', N'Giao thất bại')";

  const baseWhereClauses = [];
  const baseBindings = [];

  if (user.VaiTro === 'Nhân viên giao hàng' || query.scope === 'mine') {
    // R06 & R03: Shipper chỉ thấy các lượt đã được phân công đích danh cho mình và không thuộc đơn đã hủy
    baseBindings.push(['MaNV', sql.VarChar(20), user.MaNhanVien]);
    baseWhereClauses.push('MaNhanVienGiaoHang = @MaNV');
    baseWhereClauses.push("TrangThaiDon <> N'Đã hủy'");
  } else if (!includeCancelled) {
    baseWhereClauses.push("TrangThaiDon <> N'Đã hủy'");
  }

  if (query.loaiLuot) {
    baseBindings.push(['LoaiLuot', sql.NVarChar(30), query.loaiLuot]);
    baseWhereClauses.push('LoaiLuot = @LoaiLuot');
  }
  if (from.provided) {
    baseBindings.push(['TuNgay', sql.Date, from.value]);
    baseWhereClauses.push('ThoiGianHen >= @TuNgay');
  }
  if (to.provided) {
    baseBindings.push(['DenNgay', sql.Date, to.value]);
    baseWhereClauses.push('CAST(ThoiGianHen AS DATE) <= @DenNgay');
  }
  if (query.codStatus === 'settled') baseWhereClauses.push('MaCaThuHoiCOD IS NOT NULL');

  if (pendingCod) {
    baseWhereClauses.push(
      "TrangThaiGiaoNhan = N'Giao thành công' AND MaCaThuHoiCOD IS NULL AND SoTienThuHo > 0"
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
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 25));
    const offset = (page - 1) * limit;

    const baseWhereSql =
      baseWhereClauses.length > 0 ? `WHERE ${baseWhereClauses.join(' AND ')} ` : '';

    const pendingCodSql =
      "TrangThaiGiaoNhan = N'Giao thành công' AND MaCaThuHoiCOD IS NULL AND SoTienThuHo > 0";

    const countsRes = await queryWithSessionContextFn(
      pool,
      user.MaNhanVien,
      `SELECT
          COUNT(*) AS totalAll,
          SUM(CASE WHEN ${pendingSql} THEN 1 ELSE 0 END) AS pendingCount,
          SUM(CASE WHEN ${doneSql} THEN 1 ELSE 0 END) AS doneCount,
          SUM(CASE WHEN ${pendingCodSql} THEN 1 ELSE 0 END) AS pendingCodCount,
          ISNULL(SUM(CASE WHEN ${pendingCodSql} THEN SoTienThuHo ELSE 0 END), 0) AS pendingCodAmount
       FROM dbo.vw_LichGiaoNhanShipper
       ${baseWhereSql}`,
      bindBase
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
      const allRes = await queryWithSessionContextFn(
        pool,
        user.MaNhanVien,
        `SELECT *
         FROM dbo.vw_LichGiaoNhanShipper
         ${listWhereSql}${orderBySql}`,
        bindBase
      );
      const enriched = (allRes.recordset ?? []).map((row) =>
        enrichDeliveryItem(row, nowParts)
      );
      priorityB2BCount = enriched.filter((row) => row.LaUuTienKhungGioB2B).length;
      enriched.sort(compareDeliveryPriority);
      items = enriched.slice(offset, offset + limit);
    } else if (total > 0 && offset < total) {
      const itemsRes = await queryWithSessionContextFn(
        pool,
        user.MaNhanVien,
        `SELECT *
         FROM dbo.vw_LichGiaoNhanShipper
         ${listWhereSql}${orderBySql}
         OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY`,
        (request) => bindBase(request).input('Offset', sql.Int, offset).input('Limit', sql.Int, limit)
      );
      items = (itemsRes.recordset ?? []).map((row) => enrichDeliveryItem(row, nowParts));
    }

    const countsPayload = { ...counts };
    if (priorityB2BCount !== null) countsPayload.priorityB2B = priorityB2BCount;

    return {
      success: true,
      hoaHongMoiLuotShip,
      data: {
        items,
        total,
        page,
        limit,
        hasMore: offset + items.length < total,
        counts: countsPayload,
      },
    };
  }

  const rawLimit = query.limit;
  const parsedLimit = rawLimit !== undefined && rawLimit !== '' ? parseInt(rawLimit, 10) : 300;
  const limit = Number.isInteger(parsedLimit)
    ? Math.min(500, Math.max(1, parsedLimit))
    : 300;

  if (groupFilter === 'pending' && !pendingCod) {
    // Non-paged nhóm đang chờ: sắp xếp ưu tiên khung giờ B2B trước khi cắt TOP limit
    const pendingRes = await queryWithSessionContextFn(
      pool,
      user.MaNhanVien,
      `SELECT *
       FROM dbo.vw_LichGiaoNhanShipper
       ${listWhereSql}${orderBySql}`,
      bindBase
    );
    const enriched = (pendingRes.recordset ?? []).map((row) => enrichDeliveryItem(row, nowParts));
    enriched.sort(compareDeliveryPriority);
    return {
      success: true,
      hoaHongMoiLuotShip,
      data: enriched.slice(0, limit),
    };
  }

  const result = await queryWithSessionContextFn(
    pool,
    user.MaNhanVien,
    `SELECT TOP (@Limit) * FROM dbo.vw_LichGiaoNhanShipper ${listWhereSql}${orderBySql}`,
    (request) => bindBase(request).input('Limit', sql.Int, limit)
  );
  return {
    success: true,
    hoaHongMoiLuotShip,
    data: (result.recordset ?? []).map((row) => enrichDeliveryItem(row, nowParts)),
  };
}
