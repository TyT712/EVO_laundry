import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import {
  formatB2BNoteWithSchedule,
  isValidScheduleTime,
  parseB2BSchedule,
} from '../utils/domainTags.js';
import {
  generateCode,
  parseStrictNumber,
  toNullableString,
} from '../utils/helpers.js';
import { getOrLoadReadCache, makeReadCacheKey } from '../services/readCache.service.js';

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
    const key = makeReadCacheKey('listB2BContracts', req);
    const data = await getOrLoadReadCache(key, req, 60_000, async () => {
      const status = toNullableString(req.query.status);
      const pool = await getPool();
      const request = pool.request();
      const whereSql = status ? 'WHERE TrangThaiHopDong = @Status' : '';
      if (status) request.input('Status', sql.NVarChar(30), status);

      const result = await request.query(
        `SELECT * FROM dbo.vw_HopDongB2B_CongNo ${whereSql} ORDER BY ThoiDiemTao DESC`
      );
      return (result.recordset ?? []).map(attachScheduleFields);
    });
    return res.json({ success: true, data });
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

export async function listB2BRepresentatives(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('MaHopDong', sql.VarChar(20), req.params.maHopDong)
      .input('MaDaiDien', sql.VarChar(20), req.params.maDaiDien ?? null)
      .query(`SELECT * FROM dbo.DAIDIENB2B WHERE MaHopDong = @MaHopDong
        AND (@MaDaiDien IS NULL OR MaDaiDien = @MaDaiDien) ORDER BY NgayCapQuyen DESC, MaDaiDien`);
    if (req.params.maDaiDien && !result.recordset.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đại diện.' });
    }
    return res.json({ success: true, data: req.params.maDaiDien ? result.recordset[0] : result.recordset });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function saveB2BRepresentative(req, res, next) {
  try {
    const create = req.method === 'POST';
    const revoke = req.method === 'DELETE' || req.body?.trangThai === 'Đã thu hồi';
    const name = toNullableString(req.body?.hoTen);
    const phone = toNullableString(req.body?.soDienThoai);
    if ((create && (revoke || !name || !phone)) || name?.length > 100 || (phone && !/^0\d{8,10}$/.test(phone))
        || (!create && !revoke && !name && !phone)) {
      return res.status(400).json({ success: false, message: 'Thông tin đại diện không hợp lệ.' });
    }
    const pool = await getPool();
    const result = await pool.request()
      .input('MaHopDong', sql.VarChar(20), req.params.maHopDong)
      .input('MaDaiDien', sql.VarChar(20), create ? generateCode('DD') : req.params.maDaiDien)
      .input('MaNhanVien', sql.VarChar(20), req.user.MaNhanVien)
      .input('ThaoTac', sql.Char(1), revoke ? 'D' : create ? 'I' : 'U')
      .input('HoTen', sql.NVarChar(100), revoke ? null : name)
      .input('SoDienThoai', sql.VarChar(15), revoke ? null : phone)
      .execute('dbo.sp_LuuDaiDienB2B');
    return res.status(create ? 201 : 200).json({ success: true, data: result.recordset[0] });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
