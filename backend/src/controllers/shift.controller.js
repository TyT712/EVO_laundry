import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import {
  generateCode,
  parseBoolean,
  parseStrictNumber,
  toNullableString,
} from '../utils/helpers.js';

const SHIFT_NOTE_MAX_LENGTH = 300;
const CASH_DRAWER_ACTIONS = ['Nạp két', 'Rút két', 'Điều chỉnh'];
// Tag đầu ca chuẩn đặt ở đầu CALAMVIEC.GhiChu:
// [KET_DAU_CA:<soTienDauCa>|KY_VONG:<kyVong>|LECH:<chenhLech>] <ghi chú thêm>
const OPENING_META_PATTERN =
  /^\s*\[KET_DAU_CA:\s*(-?\d+(?:\.\d+)?)\s*\|\s*KY_VONG:\s*(-?\d+(?:\.\d+)?)\s*\|\s*LECH:\s*(-?\d+(?:\.\d+)?)\s*\]/;

function toAmount(value) {
  const num = Number(value);
  return Number.isFinite(num) ? Math.round(num) : 0;
}

/**
 * Bóc metadata két tiền mặt đầu ca khỏi CALAMVIEC.GhiChu.
 * Ca lịch sử chưa có tag sẽ trả về toàn bộ giá trị null và giữ nguyên ghi chú.
 */
export function parseShiftOpeningMeta(ghiChu) {
  const raw = typeof ghiChu === 'string' ? ghiChu : ghiChu == null ? '' : String(ghiChu);
  const match = raw.match(OPENING_META_PATTERN);

  if (!match) {
    return {
      tienDauCa: null,
      tienKetKyVongDauCa: null,
      chenhLechDauCa: null,
      coLechDauCa: false,
      ghiChuSach: raw,
    };
  }

  const tienDauCa = Number(match[1]);
  const tienKetKyVongDauCa = Number(match[2]);
  const chenhLechDauCa = Number(match[3]);
  const hopLe =
    Number.isFinite(tienDauCa) &&
    Number.isFinite(tienKetKyVongDauCa) &&
    Number.isFinite(chenhLechDauCa);

  return {
    tienDauCa: Number.isFinite(tienDauCa) ? tienDauCa : null,
    tienKetKyVongDauCa: Number.isFinite(tienKetKyVongDauCa) ? tienKetKyVongDauCa : null,
    chenhLechDauCa: Number.isFinite(chenhLechDauCa) ? chenhLechDauCa : null,
    coLechDauCa: hopLe && chenhLechDauCa !== 0,
    ghiChuSach: raw.slice(match[0].length).trim(),
  };
}

/**
 * Ghép tag đầu ca + ghi chú người dùng, cắt tối đa 300 ký tự (NVARCHAR(300)).
 * Tag luôn nằm ở đầu nên không bị cắt mất khi ghi chú quá dài.
 */
export function formatShiftNoteWithOpening({ tienDauCa, kyVong, chenhLech, userNote }) {
  const tag = `[KET_DAU_CA:${toAmount(tienDauCa)}|KY_VONG:${toAmount(kyVong)}|LECH:${toAmount(chenhLech)}]`;
  const note = toNullableString(userNote);
  const combined = note ? `${tag} ${note}` : tag;
  return combined.slice(0, SHIFT_NOTE_MAX_LENGTH);
}

/**
 * Trạng thái két tiền mặt hiện tại = mốc mới nhất giữa lần điều chỉnh két (NHATKYTHAOTAC)
 * và ca đã chốt/bàn giao gần nhất (CALAMVIEC.SoTienThucNhan).
 */
async function getCashDrawerState(pool) {
  const [logRes, closedRes, openRes] = await Promise.all([
    pool.request().query(
      `SELECT TOP 20
          nk.MaNhatKy,
          nk.ThoiDiemThaoTac,
          nk.ChiTietThayDoi,
          nk.MaNhanVien,
          nv.HoTen AS TenChuTiem
       FROM dbo.NHATKYTHAOTAC nk
       INNER JOIN dbo.NHANVIEN nv ON nk.MaNhanVien = nv.MaNhanVien
       WHERE nk.HanhDong = N'Cập nhật két tiền mặt'
         AND nk.DoiTuongTacDong = N'KET_TIEN_MAT'
       ORDER BY nk.ThoiDiemThaoTac DESC, nk.MaNhatKy DESC`
    ),
    pool.request().query(
      `SELECT TOP 1
          MaCaLamViec,
          NgayLamViec,
          SoTienThucNhan,
          ThoiGianBanGiao,
          TrangThaiChotCa
       FROM dbo.CALAMVIEC
       WHERE TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát')
         AND SoTienThucNhan IS NOT NULL
       ORDER BY ThoiGianBanGiao DESC, MaCaLamViec DESC`
    ),
    pool.request().query(
      `SELECT TOP 1 v.*
       FROM dbo.vw_DoiSoatCaLamViec v
       WHERE v.TrangThaiChotCa = N'Đang mở'
       ORDER BY v.NgayLamViec DESC, v.GioBatDau DESC`
    ),
  ]);

  const lichSuKet = (logRes.recordset ?? []).map((row) => {
    let detail = null;
    if (row.ChiTietThayDoi) {
      try {
        detail = JSON.parse(row.ChiTietThayDoi);
      } catch {
        detail = null;
      }
    }
    const info = detail && typeof detail === 'object' ? detail : {};
    return {
      MaNhatKy: row.MaNhatKy,
      ThoiDiemThaoTac: row.ThoiDiemThaoTac,
      MaNhanVien: row.MaNhanVien,
      TenChuTiem: row.TenChuTiem,
      loai: info.loai ?? null,
      soTien: Number(info.soTien ?? 0),
      soDuTruoc: Number(info.soDuTruoc ?? 0),
      soDuSau: Number(info.soDuSau ?? 0),
      lyDo: info.lyDo ?? null,
      ChiTietThayDoi: row.ChiTietThayDoi,
    };
  });

  const caChotGanNhat = closedRes.recordset?.[0] ?? null;
  const caDangMo = openRes.recordset?.[0] ?? null;
  const lanCapNhatGanNhat = lichSuKet[0] ?? null;

  const mocCapNhat = lanCapNhatGanNhat
    ? new Date(lanCapNhatGanNhat.ThoiDiemThaoTac).getTime()
    : Number.NaN;
  const mocChotCa = caChotGanNhat
    ? new Date(caChotGanNhat.ThoiGianBanGiao).getTime()
    : Number.NaN;
  const coMocCapNhat = Number.isFinite(mocCapNhat);
  const coMocChotCa = Number.isFinite(mocChotCa);

  let soDuKetHienTai = 0;
  let nguonMoc = null;
  let thoiDiemMoc = null;

  if (coMocCapNhat && (!coMocChotCa || mocCapNhat >= mocChotCa)) {
    soDuKetHienTai = toAmount(lanCapNhatGanNhat.soDuSau);
    nguonMoc = 'Cập nhật két tiền mặt';
    thoiDiemMoc = lanCapNhatGanNhat.ThoiDiemThaoTac;
  } else if (coMocChotCa) {
    soDuKetHienTai = toAmount(caChotGanNhat.SoTienThucNhan);
    nguonMoc = 'Chốt ca bàn giao';
    thoiDiemMoc = caChotGanNhat.ThoiGianBanGiao;
  }

  const doanhThuTmCaDangMo = Number(caDangMo?.DoanhThuTienMatTinhToan || 0);
  let soDuKetUocTinhHienTai = soDuKetHienTai;
  if (caDangMo) {
    const metaCaDangMo = parseShiftOpeningMeta(caDangMo.GhiChu);
    const tienDauCaMo = metaCaDangMo.tienDauCa ?? soDuKetHienTai;
    soDuKetUocTinhHienTai = tienDauCaMo + doanhThuTmCaDangMo;
  }

  return {
    soDuKetHienTai,
    nguonMoc,
    thoiDiemMoc,
    caDangMo,
    doanhThuTmCaDangMo,
    soDuKetUocTinhHienTai,
    lichSuKet,
  };
}

/**
 * Che số liệu sổ sách/chuyển khoản với Nhân viên tại quầy (xóa hẳn khỏi payload,
 * không chỉ ẩn ở UI) để không lộ qua DevTools.
 */
function sanitizeShiftForRole(row, isOwner) {
  if (!row) return row;

  const meta = parseShiftOpeningMeta(row.GhiChu);
  const enriched = {
    ...row,
    TienDauCa: meta.tienDauCa,
    TienKetKyVongDauCa: meta.tienKetKyVongDauCa,
    ChenhLechDauCa: meta.chenhLechDauCa,
    CoLechDauCa: meta.coLechDauCa,
    GhiChuSach: meta.ghiChuSach,
  };

  if (isOwner) return enriched;

  const {
    DoanhThuTienMatTinhToan,
    DoanhThuChuyenKhoan,
    SoTienTheoSo,
    ChenhLechKet,
    TienKetKyVongDauCa,
    ChenhLechDauCa,
    CoLechDauCa,
    ...rest
  } = enriched;

  return {
    ...rest,
    GhiChu: meta.ghiChuSach,
  };
}

export async function listShiftCatalog(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query('SELECT * FROM dbo.CA ORDER BY GioBatDau');
    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listShifts(req, res, next) {
  try {
    const {
      paged,
      page: rawPage,
      limit: rawLimit,
      status,
      month,
      range,
      maNhanVien,
      maCa,
      search,
    } = req.query;
    const pool = await getPool();
    const isOwner = req.user?.VaiTro === 'Chủ tiệm';
    const currentMaNV = req.user?.MaNhanVien || '';

    if (paged === '1') {
      const page = Math.max(1, parseInt(rawPage, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(rawLimit, 10) || 30));
      const offset = (page - 1) * limit;

      const trimmedStatus = status && status !== 'Tất cả' ? String(status).trim() : null;
      const trimmedMonth =
        month && /^\d{4}-\d{2}$/.test(String(month).trim()) ? String(month).trim() : null;
      const monthStartStr = trimmedMonth ? `${trimmedMonth}-01` : null;
      const trimmedRange = ['7d', '30d', 'all'].includes(String(range || '').trim())
        ? String(range).trim()
        : null;
      const filterMaNV = isOwner && maNhanVien ? String(maNhanVien).trim() : null;
      const filterMaCa = maCa && maCa !== 'Tất cả' ? String(maCa).trim() : null;
      const trimmedSearch = search ? String(search).trim() : '';

      const listConds = ["clv.TrangThaiChotCa <> N'Không giữ két'"];
      const statsConds = ["clv.TrangThaiChotCa <> N'Không giữ két'"];
      const bindings = [];

      if (!isOwner && currentMaNV) {
        bindings.push(['CurrentMaNV', sql.VarChar(20), currentMaNV]);
        listConds.push('clv.MaNhanVien = @CurrentMaNV');
        statsConds.push('clv.MaNhanVien = @CurrentMaNV');
      } else if (filterMaNV) {
        bindings.push(['FilterMaNV', sql.VarChar(20), filterMaNV]);
        listConds.push('clv.MaNhanVien = @FilterMaNV');
        statsConds.push('clv.MaNhanVien = @FilterMaNV');
      }

      if (monthStartStr) {
        bindings.push(['MonthStart', sql.VarChar(10), monthStartStr]);
        const monthSql =
          'clv.NgayLamViec >= CAST(@MonthStart AS DATE) AND clv.NgayLamViec < DATEADD(MONTH, 1, CAST(@MonthStart AS DATE))';
        listConds.push(monthSql);
        statsConds.push(monthSql);
      } else if (trimmedRange === '7d' || trimmedRange === '30d') {
        const daysBack = trimmedRange === '7d' ? -7 : -30;
        const rangeSql = `clv.NgayLamViec >= DATEADD(DAY, ${daysBack}, CAST(SYSDATETIME() AS DATE))`;
        listConds.push(rangeSql);
        statsConds.push(rangeSql);
      }

      if (filterMaCa) {
        bindings.push(['FilterMaCa', sql.VarChar(20), filterMaCa]);
        listConds.push('clv.MaCa = @FilterMaCa');
        statsConds.push('clv.MaCa = @FilterMaCa');
      }

      if (trimmedSearch) {
        bindings.push(['Search', sql.NVarChar(120), `%${trimmedSearch}%`]);
        const searchSql = '(clv.MaCaLamViec LIKE @Search OR nv.HoTen LIKE @Search)';
        listConds.push(searchSql);
        statsConds.push(searchSql);
      }

      if (trimmedStatus) {
        bindings.push(['Status', sql.NVarChar(30), trimmedStatus]);
        listConds.push('clv.TrangThaiChotCa = @Status');
      }

      const listWhere = listConds.length > 0 ? `WHERE ${listConds.join(' AND ')}` : '';
      const statsWhere = statsConds.length > 0 ? `WHERE ${statsConds.join(' AND ')}` : '';
      const staffJoin = trimmedSearch
        ? 'INNER JOIN dbo.NHANVIEN nv ON clv.MaNhanVien = nv.MaNhanVien'
        : '';

      const bindParams = (reqObj) => {
        for (const [name, type, val] of bindings) {
          reqObj.input(name, type, val);
        }
        return reqObj;
      };

      const totalRes = await bindParams(pool.request()).query(
        `SELECT COUNT(*) AS TotalCount
         FROM dbo.CALAMVIEC clv
         ${staffJoin}
         ${listWhere}`
      );
      const total = Number(totalRes.recordset?.[0]?.TotalCount ?? 0);

      let items = [];
      if (total > 0 && offset < total) {
        const itemsRes = await bindParams(pool.request())
          .input('Offset', sql.Int, offset)
          .input('Limit', sql.Int, limit)
          .query(
            `WITH PagedShifts AS (
                SELECT clv.MaCaLamViec
                FROM dbo.CALAMVIEC clv
                INNER JOIN dbo.CA c ON clv.MaCa = c.MaCa
                ${staffJoin}
                ${listWhere}
                ORDER BY clv.NgayLamViec DESC, c.GioBatDau DESC
                OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
             )
             SELECT v.*
             FROM PagedShifts ps
             INNER JOIN dbo.vw_DoiSoatCaLamViec v ON ps.MaCaLamViec = v.MaCaLamViec
             ORDER BY v.NgayLamViec DESC, v.GioBatDau DESC`
          );
        items = (itemsRes.recordset ?? []).map((row) => sanitizeShiftForRole(row, isOwner));
      }

      const statsRes = await bindParams(pool.request()).query(
        `SELECT
            COUNT(*) AS totalAll,
            SUM(CASE WHEN clv.TrangThaiChotCa = N'Đang mở' THEN 1 ELSE 0 END) AS openCount,
            SUM(CASE WHEN clv.TrangThaiChotCa = N'Đã chốt ca' THEN 1 ELSE 0 END) AS waitingCount,
            SUM(CASE WHEN clv.TrangThaiChotCa = N'Đã đối soát' THEN 1 ELSE 0 END) AS reconciledCount,
            ISNULL(SUM(CASE WHEN clv.SoTienThucNhan IS NOT NULL THEN (clv.SoTienThucNhan - clv.SoTienTheoSo) ELSE 0 END), 0) AS totalDiff
         FROM dbo.CALAMVIEC clv
         ${staffJoin}
         ${statsWhere}`
      );
      const st = statsRes.recordset?.[0] ?? {};

      const monthsReq = pool.request();
      const monthsConds = ["TrangThaiChotCa <> N'Không giữ két'"];
      if (!isOwner && currentMaNV) {
        monthsReq.input('CurrentMaNV', sql.VarChar(20), currentMaNV);
        monthsConds.push('MaNhanVien = @CurrentMaNV');
      }
      const [monthsRes, staffRes] = await Promise.all([
        monthsReq.query(
          `SELECT DISTINCT CONVERT(VARCHAR(7), NgayLamViec, 23) AS Thang
           FROM dbo.CALAMVIEC
           WHERE ${monthsConds.join(' AND ')}
           ORDER BY Thang DESC`
        ),
        isOwner
          ? pool.request().query(
              `SELECT DISTINCT nv.MaNhanVien, nv.HoTen
               FROM dbo.CALAMVIEC clv
               INNER JOIN dbo.NHANVIEN nv ON clv.MaNhanVien = nv.MaNhanVien
               WHERE clv.TrangThaiChotCa <> N'Không giữ két'
               ORDER BY nv.HoTen`
            )
          : Promise.resolve(null),
      ]);
      const availableMonths = (monthsRes.recordset ?? []).map((r) => r.Thang).filter(Boolean);
      const staffOptions = staffRes?.recordset ?? [];

      return res.json({
        success: true,
        data: {
          items,
          total,
          page,
          limit,
          hasMore: offset + items.length < total,
          availableMonths,
          staffOptions,
          stats: {
            totalAll: Number(st.totalAll ?? 0),
            openCount: Number(st.openCount ?? 0),
            waitingCount: Number(st.waitingCount ?? 0),
            reconciledCount: Number(st.reconciledCount ?? 0),
            // Nhân viên tại quầy không được thấy tổng chênh lệch két toàn cửa hàng.
            ...(isOwner ? { totalDiff: Number(st.totalDiff ?? 0) } : {}),
          },
        },
      });
    }

    const reqNonPaged = pool.request();
    let nonPagedWhere = '';
    if (!isOwner && currentMaNV) {
      reqNonPaged.input('CurrentMaNV', sql.VarChar(20), currentMaNV);
      nonPagedWhere = 'WHERE MaNhanVien = @CurrentMaNV';
    }
    const result = await reqNonPaged.query(
      `SELECT * FROM dbo.vw_DoiSoatCaLamViec ${nonPagedWhere} ORDER BY NgayLamViec DESC, GioBatDau DESC`
    );
    return res.json({
      success: true,
      data: (result.recordset ?? []).map((row) => sanitizeShiftForRole(row, isOwner)),
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getCurrentShifts(req, res, next) {
  try {
    const pool = await getPool();
    const isOwner = req.user?.VaiTro === 'Chủ tiệm';
    // Bất biến toàn hệ thống (trigger trg_CaLamViec_BaoVeTrangThai): tối đa 1 ca Đang mở ca.
    // Giữ nguyên định dạng mảng (0 hoặc 1 phần tử) để tương thích ngược với toàn bộ client.
    const result = await pool.request().query(
      `SELECT TOP (1)
          v.*,
          CAST(CASE
              WHEN v.NgayLamViec = CAST(SYSDATETIME() AS DATE)
               AND CAST(SYSDATETIME() AS TIME(0)) >= v.GioBatDau
               AND CAST(SYSDATETIME() AS TIME(0)) < v.GioKetThuc
              THEN 1 ELSE 0
          END AS BIT) AS LaCaHienTai,
          CAST(CASE
              WHEN v.NgayLamViec < CAST(SYSDATETIME() AS DATE)
              THEN 1 ELSE 0
          END AS BIT) AS LaCaQuaNgay
       FROM dbo.vw_DoiSoatCaLamViec v
       WHERE v.TrangThaiChotCa = N'Đang mở'
       ORDER BY LaCaHienTai DESC, v.NgayLamViec DESC, v.GioBatDau DESC`
    );
    return res.json({
      success: true,
      data: (result.recordset ?? []).map((row) => sanitizeShiftForRole(row, isOwner)),
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function openShift(req, res, next) {
  try {
    const isOwner = req.user?.VaiTro === 'Chủ tiệm';
    const maCaLamViec =
      toNullableString(req.body.maCaLamViec ?? req.body.MaCaLamViec) || generateCode('CLV');
    const maCa = toNullableString(req.body.maCa ?? req.body.MaCa);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);
    const lyDoLech = toNullableString(req.body.lyDoLech ?? req.body.LyDoLech);
    const openingAmount = parseStrictNumber(req.body.soTienDauCa ?? req.body.SoTienDauCa);

    if (!maCa) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn ca làm việc cần mở.',
      });
    }

    if (!openingAmount.provided || !openingAmount.valid || openingAmount.value < 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập số tiền mặt thực đếm trong két khi vào ca (>= 0).',
      });
    }

    const soTienDauCa = openingAmount.value;
    const pool = await getPool();
    const drawer = await getCashDrawerState(pool);
    const kyVong = Number(drawer.soDuKetHienTai || 0);
    const chenhLech = soTienDauCa - kyVong;
    const xacNhanLech = parseBoolean(
      req.body.xacNhanLech ?? req.body.XacNhanLech,
      false
    ).value;

    if (chenhLech !== 0) {
      if (!xacNhanLech) {
        // Đếm mù: tuyệt đối không tiết lộ số kỳ vọng hay số chênh lệch cho nhân viên.
        return res.status(409).json({
          success: false,
          code: 'OPENING_CASH_MISMATCH',
          message:
            'Số tiền mặt đầu ca bạn đếm chưa khớp với két bàn giao. Vui lòng kiểm đếm lại; nếu vẫn lệch hãy nhập lý do để xác nhận mở ca và báo Chủ tiệm.',
        });
      }

      if (!lyDoLech) {
        return res.status(400).json({
          success: false,
          code: 'OPENING_MISMATCH_REASON_REQUIRED',
          message: 'Vui lòng nhập lý do chênh lệch tiền mặt đầu ca.',
        });
      }
    }

    const ghiChuFull = formatShiftNoteWithOpening({
      tienDauCa: soTienDauCa,
      kyVong,
      chenhLech,
      userNote: lyDoLech || ghiChu,
    });

    const result = await pool
      .request()
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('MaCa', sql.VarChar(10), maCa)
      .input('MaNhanVien', sql.VarChar(20), req.user.MaNhanVien)
      .input('GhiChu', sql.NVarChar(300), ghiChuFull)
      .input('SoTienDauCa', sql.Decimal(14, 0), soTienDauCa)
      .input('SoTienKetKyVong', sql.Decimal(14, 0), kyVong)
      .input('ChenhLechDauCa', sql.Decimal(14, 0), chenhLech)
      .execute('dbo.sp_MoCaLamViec');

    return res.status(201).json({
      success: true,
      data: sanitizeShiftForRole(result.recordset?.[0] ?? null, isOwner),
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function closeShift(req, res, next) {
  try {
    const isOwner = req.user?.VaiTro === 'Chủ tiệm';
    const { maCaLamViec } = req.params;
    const rawCash = req.body.soTienThucNhan ?? req.body.SoTienThucNhan;

    if (rawCash === undefined || rawCash === null || String(rawCash).trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập số tiền mặt thực nhận (>= 0).',
      });
    }

    const soTienThucNhan = Number(rawCash);
    if (!Number.isFinite(soTienThucNhan) || soTienThucNhan < 0) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập số tiền thực nhận hợp lệ (>= 0).',
      });
    }

    const rawReason = String(
      req.body.ghiChu ?? req.body.GhiChu ?? req.body.ghiChuBanGiao ?? req.body.GhiChuBanGiao ?? ''
    ).trim();

    const pool = await getPool();

    // Đọc ghi chú hiện tại để giữ tag [KET_DAU_CA:...] và số tiền đầu ca khi chốt.
    const curRes = await pool
      .request()
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .query('SELECT GhiChu FROM dbo.CALAMVIEC WHERE MaCaLamViec = @MaCaLamViec');
    const curNote = curRes.recordset?.[0]?.GhiChu ?? null;
    const meta = parseShiftOpeningMeta(curNote);
    const tienDauCa = meta.tienDauCa ?? 0;

    let ghiChu = null;
    const openingTagMatch =
      typeof curNote === 'string' ? curNote.match(OPENING_META_PATTERN) : null;

    if (openingTagMatch) {
      // Giữ nguyên tag đầu ca ở đầu GhiChu, nối thêm ghi chú đóng ca (nếu có).
      const noteParts = [meta.ghiChuSach, rawReason].filter((part) => Boolean(part));
      const tail = noteParts.length > 0 ? ` ${noteParts.join(' | ')}` : '';
      ghiChu = `${openingTagMatch[0]}${tail}`.slice(0, SHIFT_NOTE_MAX_LENGTH);
    } else if (rawReason) {
      ghiChu = rawReason.slice(0, SHIFT_NOTE_MAX_LENGTH);
    }

    const result = await pool
      .request()
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('SoTienThucNhan', sql.Decimal(14, 0), soTienThucNhan)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .input('GhiChu', sql.NVarChar(300), ghiChu)
      .input('SoTienDauCa', sql.Decimal(14, 0), tienDauCa)
      .execute('dbo.sp_ChotVaBanGiaoCa');

    return res.json({
      success: true,
      data: sanitizeShiftForRole(result.recordset?.[0] ?? null, isOwner),
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function reconcileShift(req, res, next) {
  try {
    const { maCaLamViec } = req.params;
    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_DoiSoatCaChuTiem');

    let shift = result.recordset?.[0] ?? null;
    if (!shift) {
      const check = await pool
        .request()
        .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
        .query('SELECT * FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = @MaCaLamViec');
      shift = check.recordset?.[0] ?? null;
    }

    return res.json({
      success: true,
      data: shift,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function reopenShift(req, res, next) {
  try {
    const { maCaLamViec } = req.params;
    const lyDo = String(req.body.lyDo ?? req.body.LyDo ?? '').trim();

    if (!lyDo) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập lý do mở lại ca đã chốt.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('LyDo', sql.NVarChar(300), lyDo.slice(0, 300))
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_MoLaiCaChuTiem');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

// ============================================================================
// QUẢN LÝ KÉT TIỀN MẶT (CHỦ TIỆM)
// ============================================================================

export async function getCashDrawer(req, res, next) {
  try {
    const pool = await getPool();
    const drawer = await getCashDrawerState(pool);
    return res.json({
      success: true,
      data: drawer,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateCashDrawer(req, res, next) {
  try {
    const loaiThaoTac = toNullableString(req.body.loaiThaoTac ?? req.body.LoaiThaoTac);
    const lyDo = toNullableString(req.body.lyDo ?? req.body.LyDo);
    const amount = parseStrictNumber(req.body.soTien ?? req.body.SoTien);

    if (!loaiThaoTac || !CASH_DRAWER_ACTIONS.includes(loaiThaoTac)) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Loại thao tác két tiền mặt không hợp lệ.',
      });
    }

    if (!amount.provided || !amount.valid || amount.value < 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Số tiền thao tác két phải là số hợp lệ (>= 0).',
      });
    }

    if (!lyDo) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập lý do cập nhật két tiền mặt.',
      });
    }

    if ((loaiThaoTac === 'Nạp két' || loaiThaoTac === 'Rút két') && amount.value <= 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Số tiền nạp hoặc rút két phải lớn hơn 0.',
      });
    }

    const pool = await getPool();
    const drawer = await getCashDrawerState(pool);
    const soDuTruoc = Number(drawer.soDuKetHienTai || 0);
    const soTien = amount.value;

    let soDuSau;
    if (loaiThaoTac === 'Nạp két') {
      soDuSau = soDuTruoc + soTien;
    } else if (loaiThaoTac === 'Rút két') {
      soDuSau = soDuTruoc - soTien;
    } else {
      soDuSau = soTien;
    }

    if (soDuSau < 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Số tiền rút vượt quá số dư két hiện tại.',
      });
    }

    const result = await pool
      .request()
      .input('LoaiThaoTac', sql.NVarChar(30), loaiThaoTac)
      .input('SoTien', sql.Decimal(14, 0), soTien)
      .input('SoDuTruoc', sql.Decimal(14, 0), soDuTruoc)
      .input('SoDuSau', sql.Decimal(14, 0), soDuSau)
      .input('LyDo', sql.NVarChar(300), lyDo.slice(0, 300))
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatKetTienMat');

    const entry = result.recordset?.[0] ?? null;

    return res.status(201).json({
      success: true,
      data: {
        entry,
        drawer: await getCashDrawerState(pool),
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
