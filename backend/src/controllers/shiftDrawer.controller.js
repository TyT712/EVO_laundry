import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import {
  buildShiftClosingNote,
  calculateCashDrawerBalance,
  formatShiftNoteWithOpening,
  getCashDrawerState,
  sanitizeShiftForRole,
} from '../services/shiftCashDrawer.service.js';
import {
  generateCode,
  parseBoolean,
  parseStrictNumber,
  toNullableString,
} from '../utils/helpers.js';

const CASH_DRAWER_ACTIONS = ['Nạp két', 'Rút két', 'Điều chỉnh'];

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
    const { ghiChu, tienDauCa } = buildShiftClosingNote(curNote, rawReason);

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

    const soDuSau = calculateCashDrawerBalance(loaiThaoTac, soDuTruoc, soTien);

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
