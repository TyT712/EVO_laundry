import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import {
  formatSqlWallClockIso,
  generateCode,
  nowHueSqlDate,
  parseBoolean,
  parseStrictNumber,
  parseStrictSqlDate,
  toNullableString,
} from '../utils/helpers.js';

// ============================================================================
// Khung giờ giao nhận cố định của Hợp đồng Doanh nghiệp B2B
// Quy ước (không thêm bảng/cột): lưu tag ở đầu HOPDONGB2B.GhiChu
//   [LICH_B2B:LAY=09:00|GIAO=16:00|SHIPPER=NV03]
// Mỗi thành phần có thể vắng mặt khi chưa cấu hình, VD: [LICH_B2B:LAY=09:00|GIAO=16:00]
// ============================================================================
const SCHEDULE_TAG_PATTERN = /\[LICH_B2B:([^\]]*)\]/i;
const SCHEDULE_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const SCHEDULE_NOTE_MAX_LENGTH = 400;
const SCHEDULE_SHIPPER_MAX_LENGTH = 20;

export function isValidScheduleTime(value) {
  return typeof value === 'string' && SCHEDULE_TIME_PATTERN.test(value);
}

function buildInvalidScheduleTimeError() {
  const err = new Error('Khung giờ cố định phải đúng định dạng HH:MM (00:00–23:59).');
  err.statusCode = 400;
  err.code = 'INVALID_SCHEDULE_TIME';
  return err;
}

function normalizeScheduleTime(value) {
  const raw = toNullableString(value);
  if (raw === null) return null;
  if (!isValidScheduleTime(raw)) throw buildInvalidScheduleTimeError();
  return raw;
}

function normalizeScheduleShipper(value) {
  const raw = toNullableString(value);
  return raw === null ? null : raw.slice(0, SCHEDULE_SHIPPER_MAX_LENGTH);
}

/**
 * Tách GhiChu của hợp đồng B2B thành khung giờ lấy/giao cố định + shipper mặc định + ghi chú sạch.
 * Giá trị giờ không đúng HH:MM bị coi như chưa cấu hình để không làm hỏng dữ liệu cũ.
 */
export function parseB2BSchedule(ghiChu) {
  const raw = ghiChu === null || ghiChu === undefined ? '' : String(ghiChu);
  const schedule = {
    gioLayCoDinh: null,
    gioGiaoCoDinh: null,
    maShipperMacDinh: null,
    ghiChuSach: toNullableString(raw.replace(SCHEDULE_TAG_PATTERN, ' ')),
  };

  const tagMatch = raw.match(SCHEDULE_TAG_PATTERN);
  if (!tagMatch) return schedule;

  for (const segment of tagMatch[1].split('|')) {
    const separatorIndex = segment.indexOf('=');
    if (separatorIndex < 0) continue;
    const key = segment.slice(0, separatorIndex).trim().toUpperCase();
    const value = toNullableString(segment.slice(separatorIndex + 1));
    if (value === null) continue;
    if (key === 'LAY' && isValidScheduleTime(value)) {
      schedule.gioLayCoDinh = value;
    } else if (key === 'GIAO' && isValidScheduleTime(value)) {
      schedule.gioGiaoCoDinh = value;
    } else if (key === 'SHIPPER') {
      schedule.maShipperMacDinh = value.slice(0, SCHEDULE_SHIPPER_MAX_LENGTH);
    }
  }

  return schedule;
}

/**
 * Ghép tag [LICH_B2B:...] với ghi chú tự do, tối đa 400 ký tự (đúng NVARCHAR(400) của HOPDONGB2B.GhiChu).
 * Không cấu hình thành phần nào -> chỉ giữ ghi chú tự do (hoặc null).
 * Ném lỗi INVALID_SCHEDULE_TIME (HTTP 400) nếu giờ truyền vào sai định dạng.
 */
export function formatB2BNoteWithSchedule({
  gioLayCoDinh = null,
  gioGiaoCoDinh = null,
  maShipperMacDinh = null,
  userNote = null,
} = {}) {
  const gioLay = normalizeScheduleTime(gioLayCoDinh);
  const gioGiao = normalizeScheduleTime(gioGiaoCoDinh);
  const shipper = normalizeScheduleShipper(maShipperMacDinh);
  const noteSach = toNullableString(
    userNote === null || userNote === undefined
      ? null
      : String(userNote).replace(SCHEDULE_TAG_PATTERN, ' ')
  );

  const segments = [];
  if (gioLay) segments.push(`LAY=${gioLay}`);
  if (gioGiao) segments.push(`GIAO=${gioGiao}`);
  if (shipper) segments.push(`SHIPPER=${shipper}`);
  if (segments.length === 0) return noteSach;

  const tag = `[LICH_B2B:${segments.join('|')}]`;
  return (noteSach ? `${tag} ${noteSach}` : tag).slice(0, SCHEDULE_NOTE_MAX_LENGTH);
}

/** Gắn các trường lịch cố định (đã parse) lên bản ghi hợp đồng trả về cho client. */
function attachScheduleFields(contract) {
  if (!contract) return null;
  const schedule = parseB2BSchedule(contract.GhiChu);
  return {
    ...contract,
    GioLayCoDinh: schedule.gioLayCoDinh,
    GioGiaoCoDinh: schedule.gioGiaoCoDinh,
    MaShipperMacDinh: schedule.maShipperMacDinh,
    GhiChuSach: schedule.ghiChuSach,
  };
}

/** Đọc trường body theo cả camelCase và PascalCase, phân biệt "không gửi" với "gửi rỗng". */
function pickBodyField(body, camelKey, pascalKey) {
  if (!body) return { provided: false, value: null };
  if (Object.prototype.hasOwnProperty.call(body, camelKey)) {
    return { provided: true, value: body[camelKey] };
  }
  if (Object.prototype.hasOwnProperty.call(body, pascalKey)) {
    return { provided: true, value: body[pascalKey] };
  }
  return { provided: false, value: null };
}

function invalidScheduleTimeResponse(res) {
  return res.status(400).json({
    success: false,
    code: 'INVALID_SCHEDULE_TIME',
    message: 'Khung giờ lấy/giao cố định phải đúng định dạng HH:MM (00:00–23:59).',
  });
}

export async function listB2BContracts(req, res, next) {
  try {
    const status = toNullableString(req.query.status);
    const pool = await getPool();
    const request = pool.request();
    const whereSql = status ? 'WHERE TrangThaiHopDong = @Status' : '';
    if (status) request.input('Status', sql.NVarChar(30), status);

    const result = await request.query(
      `SELECT * FROM dbo.vw_HopDongB2B_CongNo ${whereSql} ORDER BY ThoiDiemTao DESC`
    );

    return res.json({
      success: true,
      data: (result.recordset ?? []).map(attachScheduleFields),
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getB2BContractDetail(req, res, next) {
  try {
    const { maHopDong } = req.params;
    const pool = await getPool();

    const [contractRes, ordersRes, statementsRes] = await Promise.all([
      pool
        .request()
        .input('MaHopDong', sql.VarChar(20), maHopDong)
        .query('SELECT * FROM dbo.vw_HopDongB2B_CongNo WHERE MaHopDong = @MaHopDong'),
      pool
        .request()
        .input('MaHopDong', sql.VarChar(20), maHopDong)
        .query(
          `SELECT TOP 100 *
           FROM dbo.vw_DonGiatSay_TongHop
           WHERE MaHopDong = @MaHopDong
           ORDER BY ThoiDiemTao DESC`
        ),
      pool
        .request()
        .input('MaHopDong', sql.VarChar(20), maHopDong)
        .query(
          `SELECT *
           FROM dbo.vw_BangKeCongNoB2B
           WHERE MaHopDong = @MaHopDong
           ORDER BY ThoiDiemChot DESC`
        ),
    ]);

    const contract = contractRes.recordset?.[0];
    if (!contract) {
      return res.status(404).json({
        success: false,
        code: 'CONTRACT_NOT_FOUND',
        message: 'Không tìm thấy hợp đồng B2B.',
      });
    }

    return res.json({
      success: true,
      data: {
        contract: attachScheduleFields(contract),
        orders: ordersRes.recordset ?? [],
        statements: statementsRes.recordset ?? [],
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createB2BContract(req, res, next) {
  try {
    const maHopDong =
      toNullableString(req.body.maHopDong ?? req.body.MaHopDong) || generateCode('HD');
    const maKhachHang = toNullableString(req.body.maKhachHang ?? req.body.MaKhachHang);
    const soHopDong = toNullableString(req.body.soHopDong ?? req.body.SoHopDong);
    const tenDonVi = String(req.body.tenDonVi ?? req.body.TenDonVi ?? '').trim();
    const loaiDoiTac = toNullableString(req.body.loaiDoiTac ?? req.body.LoaiDoiTac);
    const nguoiDaiDien = toNullableString(req.body.nguoiDaiDien ?? req.body.NguoiDaiDien);
    const soDienThoaiLienHe = toNullableString(
      req.body.soDienThoaiLienHe ?? req.body.SoDienThoaiLienHe
    );
    const ckParsed = parseStrictNumber(req.body.tyLeChietKhau ?? req.body.TyLeChietKhau ?? 0);
    const chuKyDoiSoat =
      toNullableString(req.body.chuKyDoiSoat ?? req.body.ChuKyDoiSoat) || 'Hàng tháng';
    const ngayChotParsed = parseStrictNumber(req.body.ngayChotSo ?? req.body.NgayChotSo ?? 25);
    const hanMucParsed = parseStrictNumber(
      req.body.hanMucCongNo ?? req.body.HanMucCongNo ?? 20000000
    );
    const ngayBatDau = toNullableString(req.body.ngayBatDau ?? req.body.NgayBatDau);
    const ngayKetThuc = toNullableString(req.body.ngayKetThuc ?? req.body.NgayKetThuc);
    const rawGhiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);
    const gioLayField = pickBodyField(req.body, 'gioLayCoDinh', 'GioLayCoDinh');
    const gioGiaoField = pickBodyField(req.body, 'gioGiaoCoDinh', 'GioGiaoCoDinh');
    const shipperField = pickBodyField(req.body, 'maShipperMacDinh', 'MaShipperMacDinh');
    const gioLayCoDinh = gioLayField.provided ? toNullableString(gioLayField.value) : null;
    const gioGiaoCoDinh = gioGiaoField.provided ? toNullableString(gioGiaoField.value) : null;
    const maShipperMacDinh = shipperField.provided
      ? toNullableString(shipperField.value)
      : null;

    if (
      (gioLayCoDinh !== null && !isValidScheduleTime(gioLayCoDinh)) ||
      (gioGiaoCoDinh !== null && !isValidScheduleTime(gioGiaoCoDinh))
    ) {
      return invalidScheduleTimeResponse(res);
    }

    if (
      !maKhachHang ||
      !soHopDong ||
      !tenDonVi ||
      !loaiDoiTac ||
      !ngayBatDau ||
      !ngayKetThuc ||
      !ckParsed.valid ||
      ckParsed.value < 0 ||
      ckParsed.value > 50 ||
      !ngayChotParsed.valid ||
      !hanMucParsed.valid
    ) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ thông tin hợp đồng B2B và tỷ lệ chiết khấu hợp lệ (0–50%).',
      });
    }

    const ghiChu = formatB2BNoteWithSchedule({
      gioLayCoDinh,
      gioGiaoCoDinh,
      maShipperMacDinh,
      userNote: rawGhiChu,
    });

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaHopDong', sql.VarChar(20), maHopDong)
      .input('MaKhachHang', sql.VarChar(20), maKhachHang)
      .input('SoHopDong', sql.VarChar(40), soHopDong)
      .input('TenDonVi', sql.NVarChar(150), tenDonVi)
      .input('LoaiDoiTac', sql.NVarChar(40), loaiDoiTac)
      .input('NguoiDaiDien', sql.NVarChar(100), nguoiDaiDien)
      .input('SoDienThoaiLienHe', sql.VarChar(15), soDienThoaiLienHe)
      .input('TyLeChietKhau', sql.Decimal(5, 2), ckParsed.value)
      .input('ChuKyDoiSoat', sql.NVarChar(20), chuKyDoiSoat)
      .input('NgayChotSo', sql.TinyInt, ngayChotParsed.value)
      .input('HanMucCongNo', sql.Decimal(14, 0), hanMucParsed.value)
      .input('NgayBatDau', sql.Date, ngayBatDau)
      .input('NgayKetThuc', sql.Date, ngayKetThuc)
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_TaoHopDongB2B');

    return res.status(201).json({
      success: true,
      data: attachScheduleFields(result.recordset?.[0] ?? null),
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateB2BContract(req, res, next) {
  try {
    const { maHopDong } = req.params;
    const rawCk = req.body.tyLeChietKhau ?? req.body.TyLeChietKhau;
    const ckParsed =
      rawCk === undefined || rawCk === null || rawCk === ''
        ? { valid: true, value: null }
        : parseStrictNumber(rawCk);
    const rawHm = req.body.hanMucCongNo ?? req.body.HanMucCongNo;
    const hmParsed =
      rawHm === undefined || rawHm === null || rawHm === ''
        ? { valid: true, value: null }
        : parseStrictNumber(rawHm);
    const ngayKetThuc = toNullableString(req.body.ngayKetThuc ?? req.body.NgayKetThuc);
    const trangThaiHopDong = toNullableString(
      req.body.trangThaiHopDong ?? req.body.TrangThaiHopDong
    );
    const ghiChuField = pickBodyField(req.body, 'ghiChu', 'GhiChu');
    const gioLayField = pickBodyField(req.body, 'gioLayCoDinh', 'GioLayCoDinh');
    const gioGiaoField = pickBodyField(req.body, 'gioGiaoCoDinh', 'GioGiaoCoDinh');
    const shipperField = pickBodyField(req.body, 'maShipperMacDinh', 'MaShipperMacDinh');

    if (
      !ckParsed.valid ||
      (ckParsed.value !== null && (ckParsed.value < 0 || ckParsed.value > 50)) ||
      !hmParsed.valid ||
      (hmParsed.value !== null && hmParsed.value < 0)
    ) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Tỷ lệ chiết khấu (0–50%) hoặc hạn mức công nợ không hợp lệ.',
      });
    }

    const gioLayInput = gioLayField.provided ? toNullableString(gioLayField.value) : null;
    const gioGiaoInput = gioGiaoField.provided ? toNullableString(gioGiaoField.value) : null;
    if (
      (gioLayInput !== null && !isValidScheduleTime(gioLayInput)) ||
      (gioGiaoInput !== null && !isValidScheduleTime(gioGiaoInput))
    ) {
      return invalidScheduleTimeResponse(res);
    }

    const touchesSchedule =
      gioLayField.provided || gioGiaoField.provided || shipperField.provided;
    const touchesNote = ghiChuField.provided;

    const pool = await getPool();
    let ghiChu = null;

    // Chỉ chạm tới GhiChu khi client thực sự gửi trường lịch hoặc ghi chú;
    // nếu chỉ sửa chiết khấu/hạn mức thì truyền NULL để SP giữ nguyên GhiChu (kể cả tag [LICH_B2B:...]).
    if (touchesSchedule || touchesNote) {
      const currentRes = await pool
        .request()
        .input('MaHopDong', sql.VarChar(20), maHopDong)
        .query('SELECT GhiChu FROM dbo.HOPDONGB2B WHERE MaHopDong = @MaHopDong');
      const current = currentRes.recordset?.[0];
      if (!current) {
        return res.status(404).json({
          success: false,
          code: 'CONTRACT_NOT_FOUND',
          message: 'Không tìm thấy hợp đồng B2B.',
        });
      }

      const currentSchedule = parseB2BSchedule(current.GhiChu);
      ghiChu = formatB2BNoteWithSchedule({
        gioLayCoDinh: gioLayField.provided ? gioLayInput : currentSchedule.gioLayCoDinh,
        gioGiaoCoDinh: gioGiaoField.provided ? gioGiaoInput : currentSchedule.gioGiaoCoDinh,
        maShipperMacDinh: shipperField.provided
          ? toNullableString(shipperField.value)
          : currentSchedule.maShipperMacDinh,
        userNote: touchesNote ? toNullableString(ghiChuField.value) : currentSchedule.ghiChuSach,
      });

      // SP dùng COALESCE(@GhiChu, GhiChu): chuỗi rỗng để xóa hẳn tag + ghi chú khi client chủ động xóa hết.
      if (ghiChu === null) ghiChu = '';
    }

    const result = await pool
      .request()
      .input('MaHopDong', sql.VarChar(20), maHopDong)
      .input('TyLeChietKhau', sql.Decimal(5, 2), ckParsed.value)
      .input('HanMucCongNo', sql.Decimal(14, 0), hmParsed.value)
      .input('NgayKetThuc', sql.Date, ngayKetThuc)
      .input('TrangThaiHopDong', sql.NVarChar(30), trangThaiHopDong)
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatHopDongB2B');

    return res.json({
      success: true,
      data: attachScheduleFields(result.recordset?.[0] ?? null),
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createB2BOrder(req, res, next) {
  try {
    const maDonGiat =
      toNullableString(req.body.maDonGiat ?? req.body.MaDonGiat) || generateCode('B2B');
    const maHopDong = toNullableString(req.body.maHopDong ?? req.body.MaHopDong);
    const ghiChuDon = toNullableString(req.body.ghiChuDon ?? req.body.GhiChuDon);
    const parsedDue = parseStrictSqlDate(req.body.thoiGianHenTra ?? req.body.ThoiGianHenTra);
    const overrideParsed = parseBoolean(
      req.body.duyetVuotHanMuc ?? req.body.DuyetVuotHanMuc,
      false
    );

    if (!maHopDong || !parsedDue.valid || !overrideParsed.valid) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn hợp đồng B2B và thời gian hẹn trả hợp lệ.',
      });
    }

    const rawItems = req.body.chiTietDichVu ?? req.body.items ?? req.body.ChiTietDichVu;
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Đơn B2B cần tối thiểu 1 dòng dịch vụ.',
      });
    }

    const normalizedItems = rawItems.map((it) => ({
      MaDichVu: toNullableString(it.MaDichVu ?? it.maDichVu),
      SoLuong: Number(it.SoLuong ?? it.soLuong ?? 0),
    }));

    const thoiGianHenTra = parsedDue.provided
      ? parsedDue.value
      : nowHueSqlDate(24 * 60 * 60 * 1000);

    let yeuCauGiaoNhanJson = null;
    const rawDel = req.body.yeuCauGiaoNhan ?? req.body.deliveries ?? null;
    if (Array.isArray(rawDel) && rawDel.length > 0) {
      yeuCauGiaoNhanJson = JSON.stringify(
        rawDel.map((d) => ({
          MaYeuCauGiaoNhan: toNullableString(d.maYeuCauGiaoNhan ?? d.MaYeuCauGiaoNhan) || generateCode('GN'),
          LoaiLuot: d.loaiLuot ?? d.LoaiLuot ?? 'Giao trả tận nơi',
          DiaChiLayGiao: d.diaChiLayGiao ?? d.DiaChiLayGiao,
          SoDienThoaiNhan: d.soDienThoaiNhan ?? d.SoDienThoaiNhan,
          ThoiGianHen: formatSqlWallClockIso(
            parseStrictSqlDate(d.thoiGianHen ?? d.ThoiGianHen).value || thoiGianHenTra
          ),
          PhiGiaoNhan: Number(d.phiGiaoNhan ?? d.PhiGiaoNhan ?? 20000),
          MaNhanVienShipper: toNullableString(d.maNhanVienShipper ?? d.MaNhanVienShipper),
          GhiChu: toNullableString(d.ghiChu ?? d.GhiChu),
        }))
      );
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('MaHopDong', sql.VarChar(20), maHopDong)
      .input('ThoiGianHenTra', sql.DateTime2(0), thoiGianHenTra)
      .input('GhiChuDon', sql.NVarChar(500), ghiChuDon)
      .input('MaNhanVienLap', sql.VarChar(20), req.user.MaNhanVien)
      .input('ChiTietDichVuJson', sql.NVarChar(sql.MAX), JSON.stringify(normalizedItems))
      .input('YeuCauGiaoNhanJson', sql.NVarChar(sql.MAX), yeuCauGiaoNhanJson)
      .input('DuyetVuotHanMuc', sql.Bit, overrideParsed.value ? 1 : 0)
      .execute('dbo.sp_LapDonGiatB2B');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listB2BStatements(req, res, next) {
  try {
    const maHopDong = toNullableString(req.query.maHopDong);
    const status = toNullableString(req.query.status);
    const pool = await getPool();
    const request = pool.request();
    const conds = [];
    if (maHopDong) {
      request.input('MaHopDong', sql.VarChar(20), maHopDong);
      conds.push('MaHopDong = @MaHopDong');
    }
    if (status) {
      request.input('Status', sql.NVarChar(30), status);
      conds.push('TrangThaiThanhToan = @Status');
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const result = await request.query(
      `SELECT * FROM dbo.vw_BangKeCongNoB2B ${whereSql} ORDER BY ThoiDiemChot DESC`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getB2BStatementDetail(req, res, next) {
  try {
    const { maBangKe } = req.params;
    const pool = await getPool();

    const [stmtRes, ordersRes] = await Promise.all([
      pool
        .request()
        .input('MaBangKe', sql.VarChar(20), maBangKe)
        .query('SELECT * FROM dbo.vw_BangKeCongNoB2B WHERE MaBangKe = @MaBangKe'),
      pool
        .request()
        .input('MaBangKe', sql.VarChar(20), maBangKe)
        .query(
          `SELECT *
           FROM dbo.vw_DonGiatSay_TongHop
           WHERE MaBangKe = @MaBangKe
           ORDER BY ThoiDiemTao ASC`
        ),
    ]);

    const statement = stmtRes.recordset?.[0];
    if (!statement) {
      return res.status(404).json({
        success: false,
        code: 'STATEMENT_NOT_FOUND',
        message: 'Không tìm thấy bảng kê công nợ B2B.',
      });
    }

    return res.json({
      success: true,
      data: {
        statement,
        orders: ordersRes.recordset ?? [],
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function closeB2BStatement(req, res, next) {
  try {
    const { maHopDong } = req.params;
    const maBangKe =
      toNullableString(req.body.maBangKe ?? req.body.MaBangKe) || generateCode('BK');
    const tuNgay = toNullableString(req.body.tuNgay ?? req.body.TuNgay);
    const denNgay = toNullableString(req.body.denNgay ?? req.body.DenNgay);
    const hanThanhToan = toNullableString(req.body.hanThanhToan ?? req.body.HanThanhToan);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!tuNgay || !denNgay || !hanThanhToan) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ kỳ chốt (tuNgay, denNgay) và hạn thanh toán.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaBangKe', sql.VarChar(20), maBangKe)
      .input('MaHopDong', sql.VarChar(20), maHopDong)
      .input('TuNgay', sql.Date, tuNgay)
      .input('DenNgay', sql.Date, denNgay)
      .input('HanThanhToan', sql.Date, hanThanhToan)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .execute('dbo.sp_ChotBangKeCongNoB2B');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function payB2BStatement(req, res, next) {
  try {
    const { maBangKe } = req.params;
    const phuongThucThanhToan = toNullableString(
      req.body.phuongThucThanhToan ?? req.body.PhuongThucThanhToan
    );
    const maCaLamViec = toNullableString(req.body.maCaLamViec ?? req.body.MaCaLamViec);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!phuongThucThanhToan || !['Tiền mặt', 'Chuyển khoản'].includes(phuongThucThanhToan)) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn phương thức thanh toán hợp lệ (Tiền mặt hoặc Chuyển khoản).',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaBangKe', sql.VarChar(20), maBangKe)
      .input('PhuongThucThanhToan', sql.NVarChar(30), phuongThucThanhToan)
      .input('MaNhanVienThu', sql.VarChar(20), req.user.MaNhanVien)
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .execute('dbo.sp_ThanhToanBangKeB2B');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
