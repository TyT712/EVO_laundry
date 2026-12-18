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
      data: result.recordset ?? [],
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
        contract,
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
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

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
      data: result.recordset?.[0] ?? null,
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
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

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

    const pool = await getPool();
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
      data: result.recordset?.[0] ?? null,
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
