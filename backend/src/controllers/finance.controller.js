import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { parseStrictNumber, parseStrictSqlDate, toNullableString } from '../utils/helpers.js';

function isValidYearMonth(val) {
  return typeof val === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(val.trim());
}

function getCurrentHueYearMonth() {
  const shifted = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export async function getMonthlyPnL(req, res, next) {
  try {
    const thangNam = isValidYearMonth(req.query.thangNam) ? req.query.thangNam.trim() : null;
    const pool = await getPool();

    const [monthsRes, expenseBreakdownRes] = await Promise.all([
      pool.request().query(
        `SELECT TOP (18) *
         FROM dbo.vw_BaoCaoPnLThang
         ORDER BY ThangNam DESC`
      ),
      pool
        .request()
        .input('Ky', sql.Char(7), thangNam || getCurrentHueYearMonth())
        .query(
          `SELECT
             NhomChiPhi,
             COUNT(*) AS SoKhoanChi,
             CAST(SUM(SoTien) AS DECIMAL(14, 0)) AS TongSoTien
           FROM dbo.vw_ChiPhiVanHanh
           WHERE KyKeToan = @Ky
           GROUP BY NhomChiPhi
           ORDER BY TongSoTien DESC`
        ),
    ]);

    const months = monthsRes.recordset ?? [];
    const targetMonth = thangNam || months[0]?.ThangNam || getCurrentHueYearMonth();
    const selected =
      months.find((m) => m.ThangNam === targetMonth) || {
        ThangNam: targetMonth,
        DoanhThuB2C: 0,
        DoanhThuGoiThang: 0,
        DoanhThuB2B: 0,
        DoanhThuLuuKho: 0,
        DoanhThuThanhLy: 0,
        TongDoanhThu: 0,
        ChiPhiVatTu: 0,
        ChiPhiVanHanh: 0,
        ChiPhiBoiThuong: 0,
        ChiPhiLuong: 0,
        TongChiPhi: 0,
        LaiGop: 0,
        LaiRong: 0,
        BienLoiNhuanPct: 0,
      };

    return res.json({
      success: true,
      data: {
        selectedMonth: targetMonth,
        selected,
        expenseBreakdown: expenseBreakdownRes.recordset ?? [],
        months,
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listOperatingExpenses(req, res, next) {
  try {
    const kyKeToan = isValidYearMonth(req.query.kyKeToan) ? req.query.kyKeToan.trim() : null;
    const nhomChiPhi = toNullableString(req.query.nhomChiPhi);
    const pool = await getPool();
    const request = pool.request();
    const conditions = [];

    if (kyKeToan) {
      request.input('Ky', sql.Char(7), kyKeToan);
      conditions.push('cp.KyKeToan = @Ky');
    }
    if (nhomChiPhi && nhomChiPhi !== 'all') {
      request.input('Nhom', sql.NVarChar(40), nhomChiPhi);
      conditions.push('cp.NhomChiPhi = @Nhom');
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await request.query(
      `SELECT TOP (200) cp.*, nv.HoTen AS TenNhanVienGhiNhan
       FROM dbo.vw_ChiPhiVanHanh cp
       INNER JOIN dbo.NHANVIEN nv ON cp.MaNhanVienGhiNhan = nv.MaNhanVien
       ${whereSql}
       ORDER BY cp.NgayChi DESC, cp.ThoiDiemTao DESC`
    );

    const items = result.recordset ?? [];
    const totalAmount = items.reduce((sum, i) => sum + Number(i.SoTien || 0), 0);

    return res.json({
      success: true,
      data: {
        totalAmount,
        items,
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createOperatingExpense(req, res, next) {
  try {
    const nhomChiPhi = toNullableString(req.body.nhomChiPhi ?? req.body.NhomChiPhi);
    const tenKhoanChi = toNullableString(req.body.tenKhoanChi ?? req.body.TenKhoanChi);
    const soTienParsed = parseStrictNumber(req.body.soTien ?? req.body.SoTien);
    const ngayChiParsed = parseStrictSqlDate(req.body.ngayChi ?? req.body.NgayChi);
    const phuongThucChi = String(
      req.body.phuongThucChi ?? req.body.PhuongThucChi ?? 'Chuyển khoản'
    ).trim();
    const soChungTu = toNullableString(req.body.soChungTu ?? req.body.SoChungTu);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!nhomChiPhi || !tenKhoanChi || !soTienParsed.valid || soTienParsed.value <= 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập nhóm chi phí, tên khoản chi và số tiền > 0.',
      });
    }
    if (!ngayChiParsed.provided || !ngayChiParsed.valid) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Ngày chi không hợp lệ.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('NhomChiPhi', sql.NVarChar(40), nhomChiPhi)
      .input('TenKhoanChi', sql.NVarChar(200), tenKhoanChi)
      .input('SoTien', sql.Decimal(14, 0), Math.round(soTienParsed.value))
      .input('NgayChi', sql.Date, ngayChiParsed.value)
      .input('PhuongThucChi', sql.NVarChar(30), phuongThucChi)
      .input('SoChungTu', sql.VarChar(50), soChungTu)
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_GhiNhanChiPhiVanHanh');

    return res.status(201).json({
      success: true,
      message: 'Ghi nhận chi phí vận hành thành công.',
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function deleteOperatingExpense(req, res, next) {
  try {
    const maChiPhi = String(req.params.maChiPhi || '').trim();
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
    const isOwner = req.user.VaiTro === 'Chủ tiệm';
    const thangNam = isValidYearMonth(req.query.thangNam)
      ? req.query.thangNam.trim()
      : getCurrentHueYearMonth();
    const requestedStaff = toNullableString(req.query.maNhanVien);
    const targetStaff = isOwner ? requestedStaff : req.user.MaNhanVien;

    const pool = await getPool();
    const request = pool.request().input('Thang', sql.Char(7), thangNam);
    const conditions = ['CONVERT(CHAR(7), NgayLamViec, 120) = @Thang'];

    if (targetStaff) {
      request.input('MaNV', sql.VarChar(20), targetStaff);
      conditions.push('MaNhanVien = @MaNV');
    }

    const result = await request.query(
      `SELECT TOP (300) *
       FROM dbo.vw_ChamCong_ChiTiet
       WHERE ${conditions.join(' AND ')}
       ORDER BY NgayLamViec DESC, GioVao DESC`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function checkInAttendance(req, res, next) {
  try {
    const isOwner = req.user.VaiTro === 'Chủ tiệm';
    const requestedStaff = toNullableString(req.body.maNhanVien ?? req.body.MaNhanVien);
    const maNhanVien = isOwner && requestedStaff ? requestedStaff : req.user.MaNhanVien;
    const maCa = toNullableString(req.body.maCa ?? req.body.MaCa);
    const ngayRaw = req.body.ngayLamViec ?? req.body.NgayLamViec;
    const gioVaoRaw = req.body.gioVao ?? req.body.GioVao;
    const maCaLamViec = toNullableString(req.body.maCaLamViec ?? req.body.MaCaLamViec);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!maCa) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn ca làm việc (CA_SANG, CA_CHIEU hoặc CA_TOI).',
      });
    }

    let ngayLamViec = null;
    if (ngayRaw) {
      const parsed = parseStrictSqlDate(ngayRaw);
      if (!parsed.valid) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Ngày làm việc không hợp lệ.',
        });
      }
      ngayLamViec = parsed.value;
    }

    let gioVao = null;
    if (gioVaoRaw) {
      const parsed = parseStrictSqlDate(gioVaoRaw);
      if (!parsed.valid) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Giờ vào ca không hợp lệ.',
        });
      }
      gioVao = parsed.value;
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaNhanVien', sql.VarChar(20), maNhanVien)
      .input('MaCa', sql.VarChar(10), maCa)
      .input('NgayLamViec', sql.Date, ngayLamViec)
      .input('GioVao', sql.DateTime2(0), gioVao)
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('GhiChu', sql.NVarChar(300), ghiChu)
      .execute('dbo.sp_ChamCongVaoCa');

    return res.status(201).json({
      success: true,
      message: 'Chấm công vào ca thành công.',
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function checkOutAttendance(req, res, next) {
  try {
    const maChamCong = String(req.params.maChamCong || '').trim();
    const gioRaRaw = req.body.gioRa ?? req.body.GioRa;
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    let gioRa = null;
    if (gioRaRaw) {
      const parsed = parseStrictSqlDate(gioRaRaw);
      if (!parsed.valid) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Giờ ra ca không hợp lệ.',
        });
      }
      gioRa = parsed.value;
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaChamCong', sql.VarChar(20), maChamCong)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .input('GioRa', sql.DateTime2(0), gioRa)
      .input('GhiChu', sql.NVarChar(300), ghiChu)
      .execute('dbo.sp_ChamCongRaCa');

    return res.json({
      success: true,
      message: 'Chấm công ra ca thành công.',
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listSalaryConfigs(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT
         nv.MaNhanVien,
         nv.HoTen,
         nv.VaiTro,
         nv.SoDienThoai,
         nv.TrangThaiLamViec,
         ISNULL(c.LuongCoBan, CASE WHEN nv.VaiTro = N'Chủ tiệm' THEN 0 WHEN nv.VaiTro = N'Nhân viên tại quầy' THEN 1500000 ELSE 1000000 END) AS LuongCoBan,
         ISNULL(c.DonGiaMoiCa, CASE WHEN nv.VaiTro = N'Chủ tiệm' THEN 0 WHEN nv.VaiTro = N'Nhân viên tại quầy' THEN 150000 ELSE 100000 END) AS DonGiaMoiCa,
         ISNULL(c.TyLeHoaHongDon, 0) AS TyLeHoaHongDon,
         ISNULL(c.HoaHongMoiLuotShip, CASE WHEN nv.VaiTro = N'Nhân viên giao hàng' THEN 8000 ELSE 0 END) AS HoaHongMoiLuotShip,
         c.NgayHieuLuc,
         c.GhiChu
       FROM dbo.NHANVIEN nv
       LEFT JOIN dbo.CAUHINHLUONG c ON nv.MaNhanVien = c.MaNhanVien
       WHERE nv.VaiTro <> N'Chủ tiệm'
       ORDER BY nv.TrangThaiLamViec ASC, nv.VaiTro, nv.HoTen`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function upsertSalaryConfig(req, res, next) {
  try {
    const maNhanVien = String(req.params.maNhanVien || '').trim();
    const lcb = parseStrictNumber(req.body.luongCoBan ?? req.body.LuongCoBan ?? 0);
    const dgCa = parseStrictNumber(req.body.donGiaMoiCa ?? req.body.DonGiaMoiCa ?? 0);
    const tyLe = parseStrictNumber(req.body.tyLeHoaHongDon ?? req.body.TyLeHoaHongDon ?? 0);
    const hhShip = parseStrictNumber(
      req.body.hoaHongMoiLuotShip ?? req.body.HoaHongMoiLuotShip ?? 0
    );
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (
      !lcb.valid ||
      lcb.value < 0 ||
      !dgCa.valid ||
      dgCa.value < 0 ||
      !tyLe.valid ||
      tyLe.value < 0 ||
      tyLe.value > 50 ||
      !hhShip.valid ||
      hhShip.value < 0
    ) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Các thông số lương và hoa hồng không hợp lệ (không âm, tỷ lệ <= 50%).',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaNhanVien', sql.VarChar(20), maNhanVien)
      .input('LuongCoBan', sql.Decimal(14, 0), Math.round(lcb.value))
      .input('DonGiaMoiCa', sql.Decimal(12, 0), Math.round(dgCa.value))
      .input('TyLeHoaHongDon', sql.Decimal(5, 2), tyLe.value)
      .input('HoaHongMoiLuotShip', sql.Decimal(12, 0), Math.round(hhShip.value))
      .input('GhiChu', sql.NVarChar(300), ghiChu)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatCauHinhLuong');

    return res.json({
      success: true,
      message: 'Cập nhật cấu hình lương thành công.',
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listPayroll(req, res, next) {
  try {
    const isOwner = req.user.VaiTro === 'Chủ tiệm';
    const thangNam = isValidYearMonth(req.query.thangNam)
      ? req.query.thangNam.trim()
      : getCurrentHueYearMonth();

    const pool = await getPool();
    const request = pool.request().input('Thang', sql.Char(7), thangNam);
    const conditions = ['bl.ThangNam = @Thang'];

    if (!isOwner) {
      request.input('MaNV', sql.VarChar(20), req.user.MaNhanVien);
      conditions.push("bl.MaNhanVien = @MaNV AND bl.TrangThaiDuyet IN (N'Đã duyệt', N'Đã thanh toán')");
    }

    const result = await request.query(
      `SELECT bl.*, nv.HoTen AS TenNhanVien, nv.VaiTro, nv.SoDienThoai
       FROM dbo.vw_BangLuongThang bl
       INNER JOIN dbo.NHANVIEN nv ON bl.MaNhanVien = nv.MaNhanVien
       WHERE ${conditions.join(' AND ')}
       ORDER BY nv.VaiTro, nv.HoTen`
    );

    const slips = result.recordset ?? [];
    const totalNetPay = slips.reduce((sum, s) => sum + Number(s.TongThucLinh || 0), 0);

    return res.json({
      success: true,
      data: {
        thangNam,
        totalNetPay,
        slips,
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function calculatePayroll(req, res, next) {
  try {
    const thangNam = isValidYearMonth(req.body.thangNam ?? req.body.ThangNam)
      ? String(req.body.thangNam ?? req.body.ThangNam).trim()
      : getCurrentHueYearMonth();
    const maNhanVien = toNullableString(req.body.maNhanVien ?? req.body.MaNhanVien);

    const pool = await getPool();
    const result = await pool
      .request()
      .input('ThangNam', sql.Char(7), thangNam)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .input('MaNhanVien', sql.VarChar(20), maNhanVien)
      .execute('dbo.sp_TinhBangLuongThang');

    return res.json({
      success: true,
      message: `Đã tính và đồng bộ bảng lương kỳ ${thangNam}.`,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateAndApprovePayroll(req, res, next) {
  try {
    const maBangLuong = String(req.params.maBangLuong || '').trim();
    const fields = {
      thuongKhac: req.body.thuongKhac ?? req.body.ThuongKhac,
      khauTruChenhLechKet: req.body.khauTruChenhLechKet ?? req.body.KhauTruChenhLechKet,
      khauTruKhac: req.body.khauTruKhac ?? req.body.KhauTruKhac,
    };

    const parsed = {};
    for (const [k, v] of Object.entries(fields)) {
      if (v === undefined || v === null || v === '') {
        parsed[k] = null;
      } else {
        const p = parseStrictNumber(v);
        if (!p.valid || p.value < 0) {
          return res.status(400).json({
            success: false,
            code: 'VALIDATION_ERROR',
            message: 'Khoản thưởng và khấu trừ phải là số không âm.',
          });
        }
        parsed[k] = Math.round(p.value);
      }
    }

    const trangThaiMoi = toNullableString(req.body.trangThaiMoi ?? req.body.TrangThaiMoi);
    const phuongThucThanhToan = toNullableString(
      req.body.phuongThucThanhToan ?? req.body.PhuongThucThanhToan
    );
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaBangLuong', sql.VarChar(20), maBangLuong)
      .input('ThuongKhac', sql.Decimal(14, 0), parsed.thuongKhac)
      .input('KhauTruChenhLechKet', sql.Decimal(14, 0), parsed.khauTruChenhLechKet)
      .input('KhauTruKhac', sql.Decimal(14, 0), parsed.khauTruKhac)
      .input('TrangThaiMoi', sql.NVarChar(30), trangThaiMoi)
      .input('PhuongThucThanhToan', sql.NVarChar(30), phuongThucThanhToan)
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatVaDuyetBangLuong');

    return res.json({
      success: true,
      message: 'Cập nhật phiếu lương thành công.',
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
