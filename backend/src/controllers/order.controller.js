import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { applyBookingVoucher } from './loyalty.controller.js';
import { normalizePromoCode, parseBookingMeta } from './portal.controller.js';
import {
  formatSqlWallClockIso,
  generateCode,
  nowHueSqlDate,
  parseBoolean,
  parseStrictNumber,
  parseStrictSqlDate,
  toNullableString,
} from '../utils/helpers.js';

export async function listOrders(req, res, next) {
  try {
    const {
      trangThaiDon,
      trangThaiThanhToan,
      search,
      tab,
      dateRange,
      paged,
      page: rawPage,
      limit: rawLimit,
    } = req.query;
    const pool = await getPool();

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

      const trimmedSearch = search ? String(search).trim() : '';
      const hasSearch = Boolean(trimmedSearch);
      if (hasSearch) {
        bindings.push(['Search', sql.NVarChar(120), `%${trimmedSearch}%`]);
        narrowConditions.push(
          '(dg.MaDonGiat LIKE @Search OR kh.HoTen LIKE @Search OR kh.SoDienThoai LIKE @Search)'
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
        items = itemsRes.recordset ?? [];
      }
      const c = countRes.recordset?.[0] ?? {};

      return res.json({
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
      });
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

    if (search && String(search).trim()) {
      request.input('Search', sql.NVarChar(120), `%${String(search).trim()}%`);
      conditions.push(
        '(MaDonGiat LIKE @Search OR TenKhachHang LIKE @Search OR SoDienThoaiKhach LIKE @Search)'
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

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function searchOrdersByPhone(req, res, next) {
  try {
    const sdt = String(req.query.sdt ?? '').trim();
    const rawLimit = req.query.limit;
    const parsedLimit = rawLimit !== undefined && rawLimit !== '' ? parseInt(rawLimit, 10) : NaN;
    const hasLimit = Number.isInteger(parsedLimit) && parsedLimit > 0;
    const limit = hasLimit ? Math.min(50, Math.max(1, parsedLimit)) : null;

    if (!sdt) {
      return res.json({
        success: true,
        data: hasLimit ? { items: [], total: 0 } : [],
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('SoDienThoai', sql.VarChar(15), sdt)
      .execute('dbo.sp_TraCuuDonTheoSDT');

    const rows = result.recordset ?? [];
    if (hasLimit) {
      const getPriority = (row) => {
        if (row.TrangThaiDon === 'Chờ trả hàng') return 0;
        if (Boolean(row.ConChoCanKg)) return 1;
        return 2;
      };
      const sorted = [...rows].sort((a, b) => {
        const diff = getPriority(a) - getPriority(b);
        if (diff !== 0) return diff;
        return new Date(b.ThoiDiemTao).getTime() - new Date(a.ThoiDiemTao).getTime();
      });

      return res.json({
        success: true,
        data: {
          items: sorted.slice(0, limit),
          total: sorted.length,
        },
      });
    }

    return res.json({
      success: true,
      data: rows,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listOverdueOrders(req, res, next) {
  try {
    const rawLimit = req.query.limit;
    const parsedLimit = rawLimit !== undefined && rawLimit !== '' ? parseInt(rawLimit, 10) : 200;
    const limit = Number.isInteger(parsedLimit)
      ? Math.min(500, Math.max(1, parsedLimit))
      : 200;

    const pool = await getPool();
    const result = await pool
      .request()
      .input('Limit', sql.Int, limit)
      .query('SELECT TOP (@Limit) * FROM dbo.vw_CanhBaoDoTonQuaHan ORDER BY SoNgayLuuTiem DESC');

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getOrderDetail(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const pool = await getPool();

    const [orderRes, itemsRes, deliveriesRes, incidentsRes] = await Promise.all([
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query('SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat'),
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query('SELECT * FROM dbo.vw_ChiTietDonGiat_ThanhTien WHERE MaDonGiat = @MaDonGiat'),
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query(
          'SELECT * FROM dbo.vw_LichGiaoNhanShipper WHERE MaDonGiat = @MaDonGiat ORDER BY ThoiDiemCapNhat DESC'
        ),
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query(
          'SELECT * FROM dbo.SUCOBOITHUONG WHERE MaDonGiat = @MaDonGiat ORDER BY ThoiDiemGhiNhan DESC'
        ),
    ]);

    const order = orderRes.recordset?.[0];
    if (!order) {
      return res.status(404).json({
        success: false,
        message: `Không tìm thấy đơn giặt ${maDonGiat}.`,
      });
    }

    return res.json({
      success: true,
      data: {
        order,
        items: itemsRes.recordset ?? [],
        deliveries: deliveriesRes.recordset ?? [],
        incidents: incidentsRes.recordset ?? [],
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createOrder(req, res, next) {
  try {
    const explicitMaDon = toNullableString(req.body.maDonGiat ?? req.body.MaDonGiat);
    const maDonGiat = explicitMaDon || generateCode('DG');
    const hoTenKhach = String(req.body.hoTenKhach ?? req.body.HoTenKhach ?? '').trim();
    const soDienThoaiKhach = toNullableString(req.body.soDienThoaiKhach ?? req.body.SoDienThoaiKhach);
    const diaChiKhach = toNullableString(req.body.diaChiKhach ?? req.body.DiaChiKhach);
    const ghiChuDon = toNullableString(req.body.ghiChuDon ?? req.body.GhiChuDon);

    // R11 & R12: Từ chối ngày hẹn trả sai định dạng thay vì tự chuyển sang ngày mai
    const parsedDue = parseStrictSqlDate(req.body.thoiGianHenTra ?? req.body.ThoiGianHenTra);
    if (!parsedDue.valid) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_DUE_DATE',
        field: 'thoiGianHenTra',
        message: 'Thời gian hẹn trả không đúng định dạng ngày giờ hợp lệ.',
      });
    }
    const thoiGianHenTra = parsedDue.provided
      ? parsedDue.value
      : nowHueSqlDate(24 * 60 * 60 * 1000);

    // Idempotency key trực tiếp trên DONGIATSAY.MaIdempotency (header X-Idempotency-Key / Idempotency-Key hoặc body)
    const maIdempotency = toNullableString(
      req.headers['idempotency-key'] ??
        req.headers['x-idempotency-key'] ??
        req.body.maIdempotency ??
        req.body.MaIdempotency
    );

    const rawItems =
      req.body.chiTietDichVu ??
      req.body.items ??
      req.body.ChiTietDichVu ??
      req.body.ChiTietDichVuJson;

    // R07 & R12: Chuẩn hóa & kiểm tra chặt từng dòng dịch vụ trước khi gửi xuống SQL (không ép NaN về 0)
    let parsedItemsArray = null;
    if (typeof rawItems === 'string') {
      try {
        const parsed = JSON.parse(rawItems);
        if (!Array.isArray(parsed)) {
          return res.status(400).json({
            success: false,
            code: 'INVALID_ITEMS',
            field: 'chiTietDichVu',
            message: 'Danh sách dịch vụ phải là một mảng JSON hợp lệ.',
          });
        }
        parsedItemsArray = parsed;
      } catch {
        return res.status(400).json({
          success: false,
          code: 'INVALID_ITEMS',
          field: 'chiTietDichVu',
          message: 'Danh sách dịch vụ JSON không hợp lệ.',
        });
      }
    } else if (Array.isArray(rawItems)) {
      parsedItemsArray = rawItems;
    }

    if (!hoTenKhach || !Array.isArray(parsedItemsArray) || parsedItemsArray.length === 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập họ tên khách hàng và chọn ít nhất một dịch vụ.',
      });
    }

    const normalizedItems = [];
    for (let i = 0; i < parsedItemsArray.length; i += 1) {
      const item = parsedItemsArray[i];
      if (!item || typeof item !== 'object') {
        return res.status(400).json({
          success: false,
          code: 'INVALID_ITEM_ROW',
          field: `chiTietDichVu[${i}]`,
          message: `Dòng dịch vụ thứ ${i + 1} không hợp lệ.`,
        });
      }
      const maDichVu = toNullableString(item.MaDichVu ?? item.maDichVu);
      const rawQty = item.SoLuong ?? item.soLuong;
      const qtyParsed =
        rawQty === undefined || rawQty === null || rawQty === ''
          ? { provided: false, valid: true, value: 0 }
          : parseStrictNumber(rawQty);

      if (!maDichVu) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_ITEM_SERVICE',
          field: `chiTietDichVu[${i}].maDichVu`,
          message: `Dòng dịch vụ thứ ${i + 1} bị thiếu mã dịch vụ.`,
        });
      }
      if (!qtyParsed.valid || qtyParsed.value < 0) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_ITEM_QTY',
          field: `chiTietDichVu[${i}].soLuong`,
          message: `Số lượng của dịch vụ [${maDichVu}] không hợp lệ (phải là số >= 0).`,
        });
      }
      normalizedItems.push({
        MaDichVu: maDichVu,
        SoLuong: qtyParsed.value,
      });
    }
    const chiTietDichVuJson = JSON.stringify(normalizedItems);

    // R02: Nhận 1 lượt (object) hoặc nhiều lượt (array) và truyền thẳng vào sp_TiepNhanDonGiat trong 1 SQL transaction duy nhất
    const rawDeliveryInput =
      req.body.yeuCauGiaoNhan ??
      req.body.YeuCauGiaoNhan ??
      req.body.deliveries ??
      null;

    let yeuCauGiaoNhanJson = null;
    if (rawDeliveryInput !== null && rawDeliveryInput !== undefined) {
      const rawDeliveryList = Array.isArray(rawDeliveryInput)
        ? rawDeliveryInput
        : typeof rawDeliveryInput === 'object'
        ? [rawDeliveryInput]
        : null;

      if (!rawDeliveryList) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_DELIVERY_PAYLOAD',
          field: 'yeuCauGiaoNhan',
          message: 'Thông tin yêu cầu giao nhận không hợp lệ.',
        });
      }

      if (rawDeliveryList.length > 0) {
        const normalizedDeliveries = [];
        for (let i = 0; i < rawDeliveryList.length; i += 1) {
          const yc = rawDeliveryList[i];
          if (!yc || typeof yc !== 'object') {
            return res.status(400).json({
              success: false,
              code: 'INVALID_DELIVERY_PAYLOAD',
              field: `yeuCauGiaoNhan[${i}]`,
              message: `Yêu cầu giao nhận thứ ${i + 1} không hợp lệ.`,
            });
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
            return res.status(400).json({
              success: false,
              code: 'INVALID_DELIVERY_DATE',
              field: `yeuCauGiaoNhan[${i}].thoiGianHen`,
              message: `Thời gian hẹn của lượt "${loaiLuot}" không đúng định dạng ngày giờ hợp lệ.`,
            });
          }
          const thoiGianHen = parsedHen.provided ? parsedHen.value : thoiGianHenTra;

          const parsedCod = parseBoolean(yc.thuHoTienDon ?? yc.ThuHoTienDon, false);
          if (!parsedCod.valid) {
            return res.status(400).json({
              success: false,
              code: 'INVALID_BOOLEAN',
              field: `yeuCauGiaoNhan[${i}].thuHoTienDon`,
              message: 'Giá trị cờ thu hộ COD không hợp lệ (chỉ chấp nhận true/false).',
            });
          }

          if (!diaChiLayGiao || !soDienThoaiNhan) {
            return res.status(400).json({
              success: false,
              code: 'VALIDATION_ERROR',
              field: `yeuCauGiaoNhan[${i}]`,
              message: `Thiếu địa chỉ hoặc số điện thoại cho lượt "${loaiLuot}".`,
            });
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

    const pool = await getPool();
    const createRes = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('HoTenKhach', sql.NVarChar(100), hoTenKhach)
      .input('SoDienThoaiKhach', sql.VarChar(15), soDienThoaiKhach)
      .input('DiaChiKhach', sql.NVarChar(255), diaChiKhach)
      .input('ThoiGianHenTra', sql.DateTime2(0), thoiGianHenTra)
      .input('GhiChuDon', sql.NVarChar(500), ghiChuDon)
      .input('MaNhanVienLap', sql.VarChar(20), req.user.MaNhanVien)
      .input('ChiTietDichVuJson', sql.NVarChar(sql.MAX), chiTietDichVuJson)
      .input('YeuCauGiaoNhanJson', sql.NVarChar(sql.MAX), yeuCauGiaoNhanJson)
      .input('MaIdempotency', sql.VarChar(64), maIdempotency)
      .execute('dbo.sp_TiepNhanDonGiat');

    const order = createRes.recordset?.[0] ?? null;

    return res.status(201).json({
      success: true,
      data: order,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateOrderWeight(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const maDichVu = toNullableString(req.body.maDichVu ?? req.body.MaDichVu);
    const qtyParsed = parseStrictNumber(req.body.soLuong ?? req.body.SoLuong);

    if (!maDichVu || !qtyParsed.valid || qtyParsed.value <= 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng cung cấp mã dịch vụ và khối lượng hợp lệ (> 0).',
      });
    }

    const pool = await getPool();
    const statementResult = await pool.request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .query('SELECT MaBangKe FROM dbo.CHITIETBANGKEB2B WHERE MaDonGiat = @MaDonGiat');
    if (statementResult.recordset?.length) {
      return res.status(409).json({ success: false, code: 'SQL_50978',
        message: 'Đơn đã chốt bảng kê B2B, không thể thay đổi chi tiết.' });
    }
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('MaDichVu', sql.VarChar(20), maDichVu)
      .input('SoLuong', sql.Decimal(10, 2), qtyParsed.value)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatKhoiLuongSauGiat');

    const detail = result.recordset?.[0];
    const orderResult = await pool.request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .query('SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat');
    let order = orderResult.recordset?.[0];
    if (order && !order.ConChoCanKg && !order.MaKhuyenMai
        && order.TrangThaiThanhToan === 'Chưa thanh toán' && !order.MaHopDong) {
      try {
        const booking = await pool.request()
          .input('MaDonGiat', sql.VarChar(20), maDonGiat)
          .query(`SELECT TOP (1) GhiChu FROM dbo.DATLICHONLINE
                  WHERE MaDonGiat = @MaDonGiat AND TrangThaiDatLich = N'Đã xác nhận'
                  ORDER BY ThoiDiemCapNhat DESC, MaDatLich DESC`);
        const { maCodeKhuyenMai } = parseBookingMeta(booking.recordset?.[0]?.GhiChu);
        const legacyCode = /\[KM_DATLICH:([^\]\r\n]+)\]/.exec(order.GhiChu ?? '')?.[1];
        const code = normalizePromoCode(maCodeKhuyenMai ?? legacyCode);
        if (code) {
          const updated = await applyBookingVoucher(pool, maDonGiat, code, req.user.MaNhanVien);
          if (updated) order = { ...updated, AutoAppliedVoucher: code };
        }
      } catch (err) {
        order.AutoVoucherWarning = err.message;
      }
    }

    return res.json({
      success: true,
      data: order ? { ...detail, ...order } : detail ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateOrderStatus(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const trangThaiMoi = toNullableString(req.body.trangThaiMoi ?? req.body.TrangThaiMoi);

    if (!trangThaiMoi) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn trạng thái mới cho đơn giặt.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('TrangThaiMoi', sql.NVarChar(30), trangThaiMoi)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_ChuyenTrangThaiDon');

    let order = result.recordset?.[0] ?? null;
    if (!order) {
      const check = await pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query('SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat');
      order = check.recordset?.[0] ?? null;
    }

    return res.json({
      success: true,
      data: order,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function payOrder(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const phuongThucThanhToan = toNullableString(
      req.body.phuongThucThanhToan ?? req.body.PhuongThucThanhToan
    );
    const maCaLamViec = toNullableString(req.body.maCaLamViec ?? req.body.MaCaLamViec);
    const traDoParsed = parseBoolean(req.body.traDoNgay ?? req.body.TraDoNgay, false);
    const rawDiem = req.body.diemSuDung ?? req.body.DiemSuDung;
    const diemParsed =
      rawDiem === undefined || rawDiem === null || rawDiem === ''
        ? { valid: true, value: 0 }
        : parseStrictNumber(rawDiem);

    if (!traDoParsed.valid) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_BOOLEAN',
        field: 'traDoNgay',
        message: 'Giá trị cờ trả đồ ngay không hợp lệ (chỉ chấp nhận true/false).',
      });
    }

    if (
      !diemParsed.valid ||
      !Number.isInteger(diemParsed.value) ||
      diemParsed.value < 0 ||
      diemParsed.value % 100 !== 0
    ) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_POINTS',
        field: 'diemSuDung',
        message: 'Số điểm sử dụng phải là bội số không âm của 100 (100 điểm = 1.000đ).',
      });
    }

    if (!phuongThucThanhToan || !['Tiền mặt', 'Chuyển khoản'].includes(phuongThucThanhToan)) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        field: 'phuongThucThanhToan',
        message: 'Phương thức thanh toán đơn lẻ chỉ chấp nhận Tiền mặt hoặc Chuyển khoản.',
      });
    }

    if (!maCaLamViec) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn ca làm việc đang mở.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('PhuongThucThanhToan', sql.NVarChar(30), phuongThucThanhToan)
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .input('DiemSuDung', sql.Int, diemParsed.value)
      .input('TraDoNgay', sql.Bit, traDoParsed.value ? 1 : 0)
      .execute('dbo.sp_ThanhToanDonGiat');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
