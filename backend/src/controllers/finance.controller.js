import { getPool, queryWithSessionContext, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { generateCode, nowHueSqlDate, parseReportDate, parseStrictNumber, toNullableString } from '../utils/helpers.js';
import { getOrLoadReadCache, makeReadCacheKey } from '../services/readCache.service.js';
import { sendCsv } from '../utils/reportExport.js';

const transferColumns = [
  'MaDonGiat', 'NgayGiaoDich', 'ThoiDiemTao', 'TenKhachHang', 'SoDienThoaiKhach',
  'MaCaLamViec', 'TenCa', 'TongTienThanhToan', 'GhiChu',
];

export async function listB2CTransfers(req, res, next) {
  try {
    const today = nowHueSqlDate().toISOString().slice(0, 10);
    const { to = today, format = 'json' } = req.query;
    const end = parseReportDate(to).value;
    const from = req.query.from ?? (end ? to.slice(0, 8) + '01' : null);
    const start = parseReportDate(from).value;
    if (!start || !end || start > end || !['json', 'csv'].includes(format)) {
      return res.status(400).json({
        success: false, code: 'VALIDATION_ERROR', message: 'Khoảng ngày hoặc định dạng báo cáo không hợp lệ.',
      });
    }
    const pool = await getPool();
    const { recordset: items } = await pool.request()
      .input('TuNgay', sql.Date, start)
      .input('DenNgay', sql.Date, end)
      .execute('dbo.sp_BangDoChuyenKhoanB2C');
    if (format === 'csv') {
      return sendCsv(res, `DoiSoatChuyenKhoanB2C_${from}_${to}.csv`, transferColumns, items, ['NgayGiaoDich']);
    }
    const totalAmount = items.reduce((sum, row) => sum + row.TongTienThanhToan, 0);
    return res.json({ success: true, data: { from, to, count: items.length, totalAmount, items } });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getMonthlyPnL(req, res, next) {
  try {
    const year = toNullableString(req.query.year);
    const validYear = year && /^\d{4}$/.test(year) ? year : null;
    const data = await loadMonthlyPnL(req, validYear);

    return res.json({
      success: true,
      data,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export function loadMonthlyPnL(req, validYear) {
  const cacheKey = `finance:pnl:${validYear || '*'}`;
  return getOrLoadReadCache(cacheKey, req, 300_000, async () => {
    const pool = await getPool();
    const request = pool.request();
    const whereSql = validYear ? 'WHERE ThangNam LIKE @YearPrefix' : '';
    if (whereSql) request.input('YearPrefix', sql.VarChar(6), `${validYear}-%`);

    const result = await request.query(
      `SELECT * FROM dbo.vw_BaoCaoPnLThang ${whereSql} ORDER BY ThangNam DESC`
    );
    return result.recordset ?? [];
  });
}

export async function listOperatingExpenses(req, res, next) {
  try {
    const key = makeReadCacheKey('listOperatingExpenses', req);
    const data = await getOrLoadReadCache(key, req, 60_000, async () => {
      const month = toNullableString(req.query.month);
      const nhom = toNullableString(req.query.nhomChiPhi);
      const pool = await getPool();
      const request = pool.request();
      const conds = [];

      if (month && /^\d{4}-\d{2}$/.test(month)) {
        request.input('KyKeToan', sql.Char(7), month);
        conds.push('cp.KyKeToan = @KyKeToan');
      }
      if (nhom) {
        request.input('NhomChiPhi', sql.NVarChar(40), nhom);
        conds.push('cp.NhomChiPhi = @NhomChiPhi');
      }
      const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';

      const result = await request.query(
        `SELECT cp.*, nv.HoTen AS TenNhanVienGhiNhan
         FROM dbo.vw_ChiPhiVanHanh cp
         INNER JOIN dbo.NHANVIEN nv ON nv.MaNhanVien = cp.MaNhanVienGhiNhan
         ${whereSql}
         ORDER BY cp.NgayChi DESC, cp.ThoiDiemTao DESC`
      );
      return result.recordset ?? [];
    });
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createOperatingExpense(req, res, next) {
  try {
    const maChiPhi =
      toNullableString(req.body.maChiPhi ?? req.body.MaChiPhi) || generateCode('CP');
    const nhomChiPhi = toNullableString(req.body.nhomChiPhi ?? req.body.NhomChiPhi);
    const tenKhoanChi = String(req.body.tenKhoanChi ?? req.body.TenKhoanChi ?? '').trim();
    const tienParsed = parseStrictNumber(req.body.soTien ?? req.body.SoTien);
    const ngayChi = toNullableString(req.body.ngayChi ?? req.body.NgayChi);
    const phuongThucChi =
      toNullableString(req.body.phuongThucChi ?? req.body.PhuongThucChi) || 'Chuyển khoản';
    const soChungTu = toNullableString(req.body.soChungTu ?? req.body.SoChungTu);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!nhomChiPhi || !tenKhoanChi || !ngayChi || !tienParsed.valid || tienParsed.value <= 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ nhóm chi phí, tên khoản chi, ngày chi và số tiền > 0.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaChiPhi', sql.VarChar(20), maChiPhi)
      .input('NhomChiPhi', sql.NVarChar(40), nhomChiPhi)
      .input('TenKhoanChi', sql.NVarChar(200), tenKhoanChi)
      .input('SoTien', sql.Decimal(14, 0), tienParsed.value)
      .input('NgayChi', sql.Date, ngayChi)
      .input('PhuongThucChi', sql.NVarChar(30), phuongThucChi)
      .input('SoChungTu', sql.VarChar(50), soChungTu)
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_GhiNhanChiPhiVanHanh');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function deleteOperatingExpense(req, res, next) {
  try {
    const { maChiPhi } = req.params;
    const pool = await getPool();
    await pool
      .request()
      .input('MaChiPhi', sql.VarChar(20), maChiPhi)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_XoaChiPhiVanHanh');

    return res.json({
      success: true,
      message: 'Đã xóa khoản chi phí vận hành.',
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listAttendance(req, res, next) {
  try {
    const key = makeReadCacheKey('listAttendance', req, { scoped: true });
    const data = await getOrLoadReadCache(key, req, 60_000, async () => {
      const isOwner = req.user.VaiTro === 'Chủ tiệm';
      const month = toNullableString(req.query.month);
      const maNhanVien = isOwner ? toNullableString(req.query.maNhanVien) : req.user.MaNhanVien;

      const pool = await getPool();
      const hasMonth = month && /^\d{4}-\d{2}$/.test(month);
      const conds = [];

      if (maNhanVien) {
        conds.push('MaNhanVien = @MaNhanVien');
      }
      if (hasMonth) {
        conds.push('CONVERT(CHAR(7), NgayLamViec, 120) = @MonthPrefix');
      }

      const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      const result = await queryWithSessionContext(
        pool,
        req.user.MaNhanVien,
        `SELECT TOP 200 * FROM dbo.vw_ChamCongCa ${whereSql} ORDER BY NgayLamViec DESC, GioBatDau DESC`,
        (request) => {
          if (maNhanVien) request.input('MaNhanVien', sql.VarChar(20), maNhanVien);
          if (hasMonth) request.input('MonthPrefix', sql.Char(7), month);
        }
      );
      return result.recordset ?? [];
    });
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function checkInAttendance(req, res, next) {
  try {
    const maCaLamViec =
      toNullableString(req.body.maCaLamViec ?? req.body.MaCaLamViec) || generateCode('CC');
    const maCa = toNullableString(req.body.maCa ?? req.body.MaCa);
    const ngayLamViec = toNullableString(req.body.ngayLamViec ?? req.body.NgayLamViec);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!maCa) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn khung ca chấm công (CA_SANG, CA_CHIEU, CA_TOI).',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('MaCa', sql.VarChar(10), maCa)
      .input('MaNhanVien', sql.VarChar(20), req.user.MaNhanVien)
      .input('NgayLamViec', sql.Date, ngayLamViec)
      .input('GhiChu', sql.NVarChar(300), ghiChu)
      .execute('dbo.sp_ChamCongVaoCa');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function checkOutAttendance(req, res, next) {
  try {
    const { maCaLamViec } = req.params;
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .input('GhiChu', sql.NVarChar(300), ghiChu)
      .execute('dbo.sp_ChamCongRaCa');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listSalaryConfigs(req, res, next) {
  try {
    const key = makeReadCacheKey('listSalaryConfigs', req);
    const data = await getOrLoadReadCache(key, req, 120_000, async () => {
      const pool = await getPool();
      const result = await pool.request().query(
        `SELECT MaNhanVien, HoTen, VaiTro, TrangThaiLamViec,
                LuongCoBan, DonGiaMoiCa, TyLeHoaHongDon, HoaHongMoiLuotShip
         FROM dbo.NHANVIEN
         ORDER BY MaNhanVien`
      );
      return result.recordset ?? [];
    });
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateSalaryConfig(req, res, next) {
  try {
    const { maNhanVien } = req.params;
    const lcb = parseStrictNumber(req.body.luongCoBan ?? req.body.LuongCoBan);
    const dgmc = parseStrictNumber(req.body.donGiaMoiCa ?? req.body.DonGiaMoiCa);
    const tlhh = parseStrictNumber(req.body.tyLeHoaHongDon ?? req.body.TyLeHoaHongDon);
    const hhShip = parseStrictNumber(req.body.hoaHongMoiLuotShip ?? req.body.HoaHongMoiLuotShip);

    if (
      !lcb.valid || lcb.value < 0 ||
      !dgmc.valid || dgmc.value < 0 ||
      !tlhh.valid || tlhh.value < 0 || tlhh.value > 100 ||
      !hhShip.valid || hhShip.value < 0
    ) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Các tham số cấu hình lương phải là số không âm hợp lệ (tỷ lệ hoa hồng 0–100%).',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaNhanVien', sql.VarChar(20), maNhanVien)
      .input('LuongCoBan', sql.Decimal(14, 0), lcb.value)
      .input('DonGiaMoiCa', sql.Decimal(12, 0), dgmc.value)
      .input('TyLeHoaHongDon', sql.Decimal(5, 2), tlhh.value)
      .input('HoaHongMoiLuotShip', sql.Decimal(12, 0), hhShip.value)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatCauHinhLuong');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listPayroll(req, res, next) {
  try {
    const key = makeReadCacheKey('listPayroll', req, { scoped: true });
    const data = await getOrLoadReadCache(key, req, 120_000, async () => {
      const isOwner = req.user.VaiTro === 'Chủ tiệm';
      const month = toNullableString(req.query.month);
      const maNhanVien = isOwner ? toNullableString(req.query.maNhanVien) : req.user.MaNhanVien;

      const pool = await getPool();
      const hasMonth = month && /^\d{4}-\d{2}$/.test(month);
      const conds = [];

      if (hasMonth) {
        conds.push('ThangNam = @ThangNam');
      }
      if (maNhanVien) {
        conds.push('MaNhanVien = @MaNhanVien');
      }
      const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';

      const result = await queryWithSessionContext(
        pool,
        req.user.MaNhanVien,
        `SELECT * FROM dbo.vw_BangLuongThang ${whereSql} ORDER BY ThangNam DESC, MaNhanVien ASC`,
        (request) => {
          if (hasMonth) request.input('ThangNam', sql.Char(7), month);
          if (maNhanVien) request.input('MaNhanVien', sql.VarChar(20), maNhanVien);
        }
      );
      return result.recordset ?? [];
    });
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function payMonthlySalary(req, res, next) {
  try {
    const namParsed = parseStrictNumber(req.body.nam ?? req.body.Nam);
    const thangParsed = parseStrictNumber(req.body.thang ?? req.body.Thang);
    const maNhanVien = toNullableString(req.body.maNhanVien ?? req.body.MaNhanVien);
    const phuongThucChi =
      toNullableString(req.body.phuongThucChi ?? req.body.PhuongThucChi) || 'Chuyển khoản';
    const thuongParsed = parseStrictNumber(req.body.thuongThem ?? req.body.ThuongThem ?? 0);
    const phatParsed = parseStrictNumber(req.body.phatThem ?? req.body.PhatThem ?? 0);
    const ngayChi = toNullableString(req.body.ngayChi ?? req.body.NgayChi);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (
      !maNhanVien ||
      !namParsed.valid ||
      !thangParsed.valid ||
      !thuongParsed.valid ||
      !phatParsed.valid ||
      thuongParsed.value < 0 ||
      phatParsed.value < 0
    ) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ năm, tháng, mã nhân viên và khoản thưởng/phạt không âm.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('Nam', sql.Int, namParsed.value)
      .input('Thang', sql.Int, thangParsed.value)
      .input('MaNhanVien', sql.VarChar(20), maNhanVien)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .input('PhuongThucChi', sql.NVarChar(30), phuongThucChi)
      .input('ThuongThem', sql.Decimal(14, 0), thuongParsed.value)
      .input('PhatThem', sql.Decimal(14, 0), phatParsed.value)
      .input('NgayChi', sql.Date, ngayChi)
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .execute('dbo.sp_ChiTraLuongThang');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
