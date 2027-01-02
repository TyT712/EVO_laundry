import { getPool, sql } from '../config/db.js';
import { stripBookingMetaTags } from '../utils/domainTags.js';
import {
  formatSqlWallClockIso,
  generateCode,
  parseBoolean,
  parseStrictNumber,
  parseStrictSqlDate,
  toNullableString,
} from '../utils/helpers.js';

export function cleanOrderNote(row) {
  return row?.GhiChu === undefined ? row : { ...row, GhiChu: stripBookingMetaTags(row.GhiChu) };
}

export async function fetchOrders(query) {
  const {
    trangThaiDon,
    trangThaiThanhToan,
    search,
    tab,
    dateRange,
    paged,
    page: rawPage,
    limit: rawLimit,
  } = query;
  const pool = await getPool();
  const trimmedSearch = search ? String(search).trim() : '';
  const normalizedSearch = 'dbo.fn_ChuanHoaKhongDau(@Search)';

  if (paged === '1') {
    const page = Math.max(1, parseInt(rawPage, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(rawLimit, 10) || 30));
    const offset = (page - 1) * limit;

    const choCanExists =
      "EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT ct INNER JOIN dbo.vw_DichVu dv ON ct.MaDichVu = dv.MaDichVu WHERE ct.MaDonGiat = dg.MaDonGiat AND dv.DonViTinh = N'Kg' AND ct.SoLuong = 0)";

    const narrowConditions = [];
    const bindings = [];

    if (tab && tab !== 'Tất cả') {
      if (tab === 'Cần xử lý') {
        narrowConditions.push(
          `((${choCanExists} AND dg.TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy')) OR dg.TrangThaiDon = N'Chờ trả hàng')`
        );
      } else if (tab === 'Chờ cân Kg') {
        narrowConditions.push(
          `(${choCanExists} AND dg.TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy'))`
        );
      } else if (tab === 'Đang xử lý') {
        narrowConditions.push(
          "dg.TrangThaiDon IN (N'Tiếp nhận', N'Đang giặt', N'Đang sấy/là')"
        );
      } else if (tab === 'Lịch sử') {
        narrowConditions.push("dg.TrangThaiDon IN (N'Đã trả hàng', N'Đã hủy')");
      } else {
        bindings.push(['TabStatus', sql.NVarChar(30), tab]);
        narrowConditions.push('dg.TrangThaiDon = @TabStatus');
      }
    } else if (trangThaiDon) {
      bindings.push(['TrangThaiDon', sql.NVarChar(30), trangThaiDon]);
      narrowConditions.push('dg.TrangThaiDon = @TrangThaiDon');
    }

    if (trangThaiThanhToan) {
      bindings.push(['TrangThaiThanhToan', sql.NVarChar(30), trangThaiThanhToan]);
      narrowConditions.push('dg.TrangThaiThanhToan = @TrangThaiThanhToan');
    }

    const dateFilters = new Map([
      ['today', 'dg.ThoiDiemTao >= CAST(SYSDATETIME() AS DATE)'],
      ['7d', 'dg.ThoiDiemTao >= DATEADD(DAY, -7, CAST(SYSDATETIME() AS DATE))'],
      ['30d', 'dg.ThoiDiemTao >= DATEADD(DAY, -30, CAST(SYSDATETIME() AS DATE))'],
    ]);
    const dateFilter = dateFilters.get(dateRange);
    if (dateFilter) narrowConditions.push(dateFilter);

    const hasSearch = Boolean(trimmedSearch);
    if (hasSearch) {
      bindings.push(['Search', sql.NVarChar(400), `%${trimmedSearch}%`]);
      narrowConditions.push(
        `(dg.MaDonGiat LIKE @Search OR dg.MaTraCuu LIKE @Search OR kh.SoDienThoai LIKE @Search
          OR dbo.fn_ChuanHoaKhongDau(kh.HoTen) LIKE ${normalizedSearch}
          OR dbo.fn_ChuanHoaKhongDau(dg.GhiChu) LIKE ${normalizedSearch}
          OR dbo.fn_ChuanHoaKhongDau(dg.ViTriKeLuuKho) LIKE ${normalizedSearch})`
      );
    }

    const searchJoin = hasSearch
      ? 'INNER JOIN dbo.KHACHHANG kh ON dg.MaKhachHang = kh.MaKhachHang'
      : '';
    const narrowWhere =
      narrowConditions.length > 0 ? `WHERE ${narrowConditions.join(' AND ')}` : '';
    const narrowOrderBy =
      tab === 'Cần xử lý'
        ? `ORDER BY CASE WHEN ${choCanExists} AND dg.TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy') THEN 0 ELSE 1 END, dg.ThoiDiemTao DESC, dg.MaDonGiat DESC`
        : 'ORDER BY dg.ThoiDiemTao DESC, dg.MaDonGiat DESC';
    const viewOrderBy =
      tab === 'Cần xử lý'
        ? "ORDER BY CASE WHEN v.ConChoCanKg = 1 AND v.TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy') THEN 0 ELSE 1 END, v.ThoiDiemTao DESC, v.MaDonGiat DESC"
        : 'ORDER BY v.ThoiDiemTao DESC, v.MaDonGiat DESC';

    const bindParams = (reqObj) => {
      for (const [name, type, value] of bindings) {
        reqObj.input(name, type, value);
      }
      return reqObj;
    };

    const [totalRes, countRes] = await Promise.all([
      bindParams(pool.request()).query(
        `SELECT COUNT(*) AS TotalFiltered
         FROM dbo.DONGIATSAY dg
         ${searchJoin}
         ${narrowWhere}`
      ),
      pool.request().query(
        `SELECT
            COUNT(*) AS totalAll,
            SUM(CASE WHEN (w.ConChoCanKg = 1 AND dg.TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy')) OR dg.TrangThaiDon = N'Chờ trả hàng' THEN 1 ELSE 0 END) AS needAction,
            SUM(CASE WHEN w.ConChoCanKg = 1 AND dg.TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy') THEN 1 ELSE 0 END) AS waitingWeight,
            SUM(CASE WHEN dg.TrangThaiDon = N'Chờ trả hàng' THEN 1 ELSE 0 END) AS waitingPickup,
            SUM(CASE WHEN dg.TrangThaiDon = N'Tiếp nhận' THEN 1 ELSE 0 END) AS received,
            SUM(CASE WHEN dg.TrangThaiDon = N'Đang giặt' THEN 1 ELSE 0 END) AS washing,
            SUM(CASE WHEN dg.TrangThaiDon = N'Đang sấy/là' THEN 1 ELSE 0 END) AS drying,
            SUM(CASE WHEN dg.TrangThaiDon = N'Đã trả hàng' THEN 1 ELSE 0 END) AS returned,
            SUM(CASE WHEN dg.TrangThaiDon = N'Đã hủy' THEN 1 ELSE 0 END) AS cancelled
         FROM dbo.DONGIATSAY dg
         OUTER APPLY (
            SELECT TOP (1) 1 AS ConChoCanKg
            FROM dbo.CHITIETDONGIAT ct
            INNER JOIN dbo.vw_DichVu dv ON ct.MaDichVu = dv.MaDichVu
            WHERE ct.MaDonGiat = dg.MaDonGiat
              AND dv.DonViTinh = N'Kg'
              AND ct.SoLuong = 0
         ) w
         ${dateFilter ? `WHERE ${dateFilter}` : ''}`
      ),
    ]);
    const total = Number(totalRes.recordset?.[0]?.TotalFiltered ?? 0);

    let items = [];
    if (total > 0 && offset < total) {
      const itemsReq = bindParams(pool.request())
        .input('Offset', sql.Int, offset)
        .input('Limit', sql.Int, limit);
      const itemsRes = await itemsReq.query(
        `WITH PagedKeys AS (
            SELECT dg.MaDonGiat
            FROM dbo.DONGIATSAY dg
            ${searchJoin}
            ${narrowWhere}
            ${narrowOrderBy}
            OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
         )
         SELECT v.*
         FROM PagedKeys pk
         INNER JOIN dbo.vw_DonGiatSay_TongHop v ON pk.MaDonGiat = v.MaDonGiat
         ${viewOrderBy}`
      );
      items = (itemsRes.recordset ?? []).map(cleanOrderNote);
    }
    const c = countRes.recordset?.[0] ?? {};

    return {
      success: true,
      data: {
        items,
        total,
        page,
        limit,
        hasMore: offset + items.length < total,
        counts: {
          'Cần xử lý': Number(c.needAction ?? 0),
          'Đang xử lý': Number(c.received ?? 0) + Number(c.washing ?? 0) + Number(c.drying ?? 0),
          'Chờ cân Kg': Number(c.waitingWeight ?? 0),
          'Chờ trả hàng': Number(c.waitingPickup ?? 0),
          'Tiếp nhận': Number(c.received ?? 0),
          'Đang giặt': Number(c.washing ?? 0),
          'Đang sấy/là': Number(c.drying ?? 0),
          'Đã trả hàng': Number(c.returned ?? 0),
          'Lịch sử': Number(c.returned ?? 0) + Number(c.cancelled ?? 0),
          'Tất cả': Number(c.totalAll ?? 0),
        },
      },
    };
  }

  const request = pool.request();
  const conditions = [];
  if (tab && tab !== 'Tất cả') {
    if (tab === 'Cần xử lý') {
      conditions.push(
        "((ConChoCanKg = 1 AND TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy')) OR TrangThaiDon = N'Chờ trả hàng')"
      );
    } else if (tab === 'Chờ cân Kg') {
      conditions.push(
        "(ConChoCanKg = 1 AND TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy'))"
      );
    } else if (tab === 'Đang xử lý') {
      conditions.push("TrangThaiDon IN (N'Tiếp nhận', N'Đang giặt', N'Đang sấy/là')");
    } else if (tab === 'Lịch sử') {
      conditions.push("TrangThaiDon IN (N'Đã trả hàng', N'Đã hủy')");
    } else {
      request.input('TabStatus', sql.NVarChar(30), tab);
      conditions.push('TrangThaiDon = @TabStatus');
    }
  } else if (trangThaiDon) {
    request.input('TrangThaiDon', sql.NVarChar(30), trangThaiDon);
    conditions.push('TrangThaiDon = @TrangThaiDon');
  }

  if (trangThaiThanhToan) {
    request.input('TrangThaiThanhToan', sql.NVarChar(30), trangThaiThanhToan);
    conditions.push('TrangThaiThanhToan = @TrangThaiThanhToan');
  }

  const unpagedDateFilters = new Map([
    ['today', 'ThoiDiemTao >= CAST(SYSDATETIME() AS DATE)'],
    ['7d', 'ThoiDiemTao >= DATEADD(DAY, -7, CAST(SYSDATETIME() AS DATE))'],
    ['30d', 'ThoiDiemTao >= DATEADD(DAY, -30, CAST(SYSDATETIME() AS DATE))'],
  ]);
  const unpagedDateFilter = unpagedDateFilters.get(dateRange);
  if (unpagedDateFilter) conditions.push(unpagedDateFilter);

  if (trimmedSearch) {
    request.input('Search', sql.NVarChar(400), `%${trimmedSearch}%`);
    conditions.push(
      `(MaDonGiat LIKE @Search OR MaTraCuu LIKE @Search OR SoDienThoaiKhach LIKE @Search
        OR dbo.fn_ChuanHoaKhongDau(TenKhachHang) LIKE ${normalizedSearch}
        OR dbo.fn_ChuanHoaKhongDau(GhiChu) LIKE ${normalizedSearch}
        OR dbo.fn_ChuanHoaKhongDau(ViTriKeLuuKho) LIKE ${normalizedSearch})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderBy =
    tab === 'Cần xử lý'
      ? "ORDER BY CASE WHEN ConChoCanKg = 1 AND TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy') THEN 0 ELSE 1 END, ThoiDiemTao DESC, MaDonGiat DESC"
      : 'ORDER BY ThoiDiemTao DESC, MaDonGiat DESC';

  const result = await request.query(
    `SELECT * FROM dbo.vw_DonGiatSay_TongHop ${whereClause} ${orderBy}`
  );

  return {
    success: true,
    data: (result.recordset ?? []).map(cleanOrderNote),
  };
}

export function normalizeOrderItems(body, hoTenKhach) {
  const rawItems =
    body.chiTietDichVu ??
    body.items ??
    body.ChiTietDichVu ??
    body.ChiTietDichVuJson;

  // R07 & R12: Chuẩn hóa & kiểm tra chặt từng dòng dịch vụ trước khi gửi xuống SQL (không ép NaN về 0)
  let parsedItemsArray = null;
  if (typeof rawItems === 'string') {
    try {
      const parsed = JSON.parse(rawItems);
      if (!Array.isArray(parsed)) {
        return {
          error: {
            success: false,
            code: 'INVALID_ITEMS',
            field: 'chiTietDichVu',
            message: 'Danh sách dịch vụ phải là một mảng JSON hợp lệ.',
          },
        };
      }
      parsedItemsArray = parsed;
    } catch {
      return {
        error: {
          success: false,
          code: 'INVALID_ITEMS',
          field: 'chiTietDichVu',
          message: 'Danh sách dịch vụ JSON không hợp lệ.',
        },
      };
    }
  } else if (Array.isArray(rawItems)) {
    parsedItemsArray = rawItems;
  }

  if (!hoTenKhach || !Array.isArray(parsedItemsArray) || parsedItemsArray.length === 0) {
    return {
      error: {
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập họ tên khách hàng và chọn ít nhất một dịch vụ.',
      },
    };
  }

  const normalizedItems = [];
  for (let i = 0; i < parsedItemsArray.length; i += 1) {
    const item = parsedItemsArray[i];
    if (!item || typeof item !== 'object') {
      return {
        error: {
          success: false,
          code: 'INVALID_ITEM_ROW',
          field: `chiTietDichVu[${i}]`,
          message: `Dòng dịch vụ thứ ${i + 1} không hợp lệ.`,
        },
      };
    }
    const maDichVu = toNullableString(item.MaDichVu ?? item.maDichVu);
    const rawQty = item.SoLuong ?? item.soLuong;
    const qtyParsed =
      rawQty === undefined || rawQty === null || rawQty === ''
        ? { provided: false, valid: true, value: 0 }
        : parseStrictNumber(rawQty);

    if (!maDichVu) {
      return {
        error: {
          success: false,
          code: 'INVALID_ITEM_SERVICE',
          field: `chiTietDichVu[${i}].maDichVu`,
          message: `Dòng dịch vụ thứ ${i + 1} bị thiếu mã dịch vụ.`,
        },
      };
    }
    if (!qtyParsed.valid || qtyParsed.value < 0) {
      return {
        error: {
          success: false,
          code: 'INVALID_ITEM_QTY',
          field: `chiTietDichVu[${i}].soLuong`,
          message: `Số lượng của dịch vụ [${maDichVu}] không hợp lệ (phải là số >= 0).`,
        },
      };
    }
    normalizedItems.push({
      MaDichVu: maDichVu,
      SoLuong: qtyParsed.value,
    });
  }
  return { json: JSON.stringify(normalizedItems) };
}

export function normalizeOrderDeliveries(body, { diaChiKhach, soDienThoaiKhach, thoiGianHenTra }) {
  // R02: Nhận 1 lượt (object) hoặc nhiều lượt (array) và truyền thẳng vào sp_TiepNhanDonGiat trong 1 SQL transaction duy nhất
  const rawDeliveryInput =
    body.yeuCauGiaoNhan ??
    body.YeuCauGiaoNhan ??
    body.deliveries ??
    null;

  let yeuCauGiaoNhanJson = null;
  if (rawDeliveryInput !== null && rawDeliveryInput !== undefined) {
    const rawDeliveryList = Array.isArray(rawDeliveryInput)
      ? rawDeliveryInput
      : typeof rawDeliveryInput === 'object'
      ? [rawDeliveryInput]
      : null;

    if (!rawDeliveryList) {
      return {
        error: {
          success: false,
          code: 'INVALID_DELIVERY_PAYLOAD',
          field: 'yeuCauGiaoNhan',
          message: 'Thông tin yêu cầu giao nhận không hợp lệ.',
        },
      };
    }

    if (rawDeliveryList.length > 0) {
      const normalizedDeliveries = [];
      for (let i = 0; i < rawDeliveryList.length; i += 1) {
        const yc = rawDeliveryList[i];
        if (!yc || typeof yc !== 'object') {
          return {
            error: {
              success: false,
              code: 'INVALID_DELIVERY_PAYLOAD',
              field: `yeuCauGiaoNhan[${i}]`,
              message: `Yêu cầu giao nhận thứ ${i + 1} không hợp lệ.`,
            },
          };
        }

        const maYeuCauGiaoNhan =
          toNullableString(yc.maYeuCauGiaoNhan ?? yc.MaYeuCauGiaoNhan) ||
          generateCode('YC');
        const loaiLuot = String(yc.loaiLuot ?? yc.LoaiLuot ?? 'Giao trả tận nơi').trim();
        const diaChiLayGiao = String(
          yc.diaChiLayGiao ?? yc.DiaChiLayGiao ?? diaChiKhach ?? ''
        ).trim();
        const soDienThoaiNhan = String(
          yc.soDienThoaiNhan ?? yc.SoDienThoaiNhan ?? soDienThoaiKhach ?? ''
        ).trim();
        const maNhanVienShipper = toNullableString(
          yc.maNhanVienShipper ?? yc.MaNhanVienShipper
        );
        const ghiChu = toNullableString(yc.ghiChu ?? yc.GhiChu);

        const parsedHen = parseStrictSqlDate(yc.thoiGianHen ?? yc.ThoiGianHen);
        if (!parsedHen.valid) {
          return {
            error: {
              success: false,
              code: 'INVALID_DELIVERY_DATE',
              field: `yeuCauGiaoNhan[${i}].thoiGianHen`,
              message: `Thời gian hẹn của lượt "${loaiLuot}" không đúng định dạng ngày giờ hợp lệ.`,
            },
          };
        }
        const thoiGianHen = parsedHen.provided ? parsedHen.value : thoiGianHenTra;

        const parsedCod = parseBoolean(yc.thuHoTienDon ?? yc.ThuHoTienDon, false);
        if (!parsedCod.valid) {
          return {
            error: {
              success: false,
              code: 'INVALID_BOOLEAN',
              field: `yeuCauGiaoNhan[${i}].thuHoTienDon`,
              message: 'Giá trị cờ thu hộ COD không hợp lệ (chỉ chấp nhận true/false).',
            },
          };
        }

        if (!diaChiLayGiao || !soDienThoaiNhan) {
          return {
            error: {
              success: false,
              code: 'VALIDATION_ERROR',
              field: `yeuCauGiaoNhan[${i}]`,
              message: `Thiếu địa chỉ hoặc số điện thoại cho lượt "${loaiLuot}".`,
            },
          };
        }

        normalizedDeliveries.push({
          MaYeuCauGiaoNhan: maYeuCauGiaoNhan,
          LoaiLuot: loaiLuot,
          DiaChiLayGiao: diaChiLayGiao,
          SoDienThoaiNhan: soDienThoaiNhan,
          ThoiGianHen: formatSqlWallClockIso(thoiGianHen),
          MaNhanVienShipper: maNhanVienShipper,
          ThuHoTienDon: parsedCod.value,
          GhiChu: ghiChu,
        });
      }
      yeuCauGiaoNhanJson = JSON.stringify(normalizedDeliveries);
    }
  }
  return { json: yeuCauGiaoNhanJson };
}
