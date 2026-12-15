import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { parseStrictNumber, parseStrictSqlDate, toNullableString } from '../utils/helpers.js';

export async function listB2BContracts(req, res, next) {
  try {
    const search = toNullableString(req.query.search);
    const status = toNullableString(req.query.status);
    const partnerType = toNullableString(req.query.partnerType);

    const pool = await getPool();
    const request = pool.request();
    const conditions = [];

    if (search) {
      request.input('Search', sql.NVarChar(150), `%${search}%`);
      conditions.push(
        '(MaHopDong LIKE @Search OR SoHopDong LIKE @Search OR TenDonVi LIKE @Search OR SoDienThoaiLienHe LIKE @Search OR MaSoThue LIKE @Search)'
      );
    }
    if (status && status !== 'all') {
      request.input('Status', sql.NVarChar(30), status);
      conditions.push('TrangThaiHopDong = @Status');
    }
    if (partnerType && partnerType !== 'all') {
      request.input('PartnerType', sql.NVarChar(40), partnerType);
      conditions.push('LoaiDoiTac = @PartnerType');
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await request.query(
      `SELECT *
       FROM dbo.vw_HopDongB2B_CongNo
       ${whereSql}
       ORDER BY
         CASE WHEN TrangThaiHopDong = N'Đang hiệu lực' THEN 0 ELSE 1 END,
         TongCongNoHienTai DESC,
         ThoiDiemTao DESC`
    );

    const contracts = result.recordset ?? [];
    const summary = contracts.reduce(
      (acc, c) => {
        if (c.TrangThaiHopDong === 'Đang hiệu lực') acc.activeContracts += 1;
        acc.totalUnbilledOrders += Number(c.SoDonChuaChotKy || 0);
        acc.totalUnbilledAmount += Number(c.CongNoChuaChotKy || 0);
        acc.totalStatementDue += Number(c.CongNoBangKeChuaThu || 0);
        acc.totalCreditExposure += Number(c.TongCongNoHienTai || 0);
        return acc;
      },
      {
        totalContracts: contracts.length,
        activeContracts: 0,
        totalUnbilledOrders: 0,
        totalUnbilledAmount: 0,
        totalStatementDue: 0,
        totalCreditExposure: 0,
      }
    );

    return res.json({
      success: true,
      data: {
        summary,
        contracts,
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getB2BContractDetail(req, res, next) {
  try {
    const maHopDong = String(req.params.maHopDong || '').trim();
    const pool = await getPool();

    const [contractRes, pricesRes, ordersRes, statementsRes] = await Promise.all([
      pool
        .request()
        .input('MaHD', sql.VarChar(20), maHopDong)
        .query('SELECT * FROM dbo.vw_HopDongB2B_CongNo WHERE MaHopDong = @MaHD'),
      pool
        .request()
        .input('MaHD', sql.VarChar(20), maHopDong)
        .query(
          `SELECT
             dv.MaDichVu,
             dv.NhomDichVu,
             dv.TenDichVu,
             dv.DonViTinh,
             dv.DonGiaNiemYet,
             dv.MucGiaToiThieu,
             dv.TrangThaiApDung,
             bg.DonGiaHopDong,
             bg.MucGiaToiThieuHopDong,
             bg.NgayHieuLuc AS NgayHieuLucGiaB2B,
             COALESCE(bg.DonGiaHopDong, dv.DonGiaNiemYet) AS DonGiaApDungThucTe,
             COALESCE(bg.MucGiaToiThieuHopDong, dv.MucGiaToiThieu) AS MucGiaToiThieuThucTe
           FROM dbo.DICHVU dv
           LEFT JOIN dbo.BANGGIAB2B bg ON bg.MaDichVu = dv.MaDichVu AND bg.MaHopDong = @MaHD
           WHERE dv.TrangThaiApDung = N'Đang áp dụng' OR bg.MaDichVu IS NOT NULL
           ORDER BY dv.NhomDichVu, dv.TenDichVu`
        ),
      pool
        .request()
        .input('MaHD', sql.VarChar(20), maHopDong)
        .query(
          `SELECT TOP (50) *
           FROM dbo.vw_DonGiatSay_TongHop
           WHERE MaHopDong = @MaHD
           ORDER BY ThoiDiemTao DESC`
        ),
      pool
        .request()
        .input('MaHD', sql.VarChar(20), maHopDong)
        .query(
          `SELECT bk.*, nv.HoTen AS TenNhanVienChot
           FROM dbo.BANGKECONGNOB2B bk
           LEFT JOIN dbo.NHANVIEN nv ON bk.MaNhanVienChot = nv.MaNhanVien
           WHERE bk.MaHopDong = @MaHD
           ORDER BY bk.ThoiDiemChot DESC`
        ),
    ]);

    const contract = contractRes.recordset?.[0];
    if (!contract) {
      return res.status(404).json({
        success: false,
        code: 'SQL_50331',
        message: `Không tìm thấy hợp đồng B2B ${maHopDong}.`,
      });
    }

    return res.json({
      success: true,
      data: {
        contract,
        prices: pricesRes.recordset ?? [],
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
    const soHopDong = toNullableString(req.body.soHopDong ?? req.body.SoHopDong);
    const tenDonVi = toNullableString(req.body.tenDonVi ?? req.body.TenDonVi);
    const loaiDoiTac = String(req.body.loaiDoiTac ?? req.body.LoaiDoiTac ?? 'Khách sạn').trim();
    const nguoiDaiDien = toNullableString(req.body.nguoiDaiDien ?? req.body.NguoiDaiDien);
    const soDienThoaiLienHe = toNullableString(
      req.body.soDienThoaiLienHe ?? req.body.SoDienThoaiLienHe
    );
    const diaChi = toNullableString(req.body.diaChi ?? req.body.DiaChi);
    const maSoThue = toNullableString(req.body.maSoThue ?? req.body.MaSoThue);
    const email = toNullableString(req.body.email ?? req.body.Email);
    const chuKyDoiSoat = String(req.body.chuKyDoiSoat ?? req.body.ChuKyDoiSoat ?? 'Tháng').trim();
    const ngayChotSoParsed = parseStrictNumber(req.body.ngayChotSo ?? req.body.NgayChotSo ?? 28);
    const hanMucParsed = parseStrictNumber(
      req.body.hanMucCongNo ?? req.body.HanMucCongNo ?? 15000000
    );
    const ngayBatDauParsed = parseStrictSqlDate(req.body.ngayBatDau ?? req.body.NgayBatDau);
    const ngayKetThucParsed = parseStrictSqlDate(req.body.ngayKetThuc ?? req.body.NgayKetThuc);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!soHopDong || !tenDonVi || !soDienThoaiLienHe) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ số hợp đồng, tên đơn vị và số điện thoại liên hệ.',
      });
    }
    if (
      !ngayBatDauParsed.provided ||
      !ngayBatDauParsed.valid ||
      !ngayKetThucParsed.provided ||
      !ngayKetThucParsed.valid
    ) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Ngày bắt đầu và ngày kết thúc hợp đồng không hợp lệ.',
      });
    }
    if (ngayKetThucParsed.value < ngayBatDauParsed.value) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Ngày kết thúc hợp đồng phải lớn hơn hoặc bằng ngày bắt đầu.',
      });
    }
    if (!ngayChotSoParsed.valid || ngayChotSoParsed.value < 1 || ngayChotSoParsed.value > 28) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Ngày chốt sổ phải nằm từ ngày 1 đến 28.',
      });
    }
    if (!hanMucParsed.valid || hanMucParsed.value < 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Hạn mức công nợ phải là số không âm.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('SoHopDong', sql.VarChar(40), soHopDong)
      .input('TenDonVi', sql.NVarChar(150), tenDonVi)
      .input('LoaiDoiTac', sql.NVarChar(40), loaiDoiTac)
      .input('NguoiDaiDien', sql.NVarChar(100), nguoiDaiDien)
      .input('SoDienThoaiLienHe', sql.VarChar(15), soDienThoaiLienHe)
      .input('DiaChi', sql.NVarChar(255), diaChi)
      .input('MaSoThue', sql.VarChar(20), maSoThue)
      .input('Email', sql.VarChar(120), email)
      .input('ChuKyDoiSoat', sql.NVarChar(20), chuKyDoiSoat)
      .input('NgayChotSo', sql.TinyInt, Math.round(ngayChotSoParsed.value))
      .input('HanMucCongNo', sql.Decimal(14, 0), Math.round(hanMucParsed.value))
      .input('NgayBatDau', sql.Date, ngayBatDauParsed.value)
      .input('NgayKetThuc', sql.Date, ngayKetThucParsed.value)
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_TaoHopDongB2B');

    return res.status(201).json({
      success: true,
      message: 'Tạo hợp đồng B2B thành công.',
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateB2BContract(req, res, next) {
  try {
    const maHopDong = String(req.params.maHopDong || '').trim();
    const hanMucRaw = req.body.hanMucCongNo ?? req.body.HanMucCongNo;
    const ngayKetThucRaw = req.body.ngayKetThuc ?? req.body.NgayKetThuc;
    const trangThaiHopDong = toNullableString(
      req.body.trangThaiHopDong ?? req.body.TrangThaiHopDong
    );
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    let hanMucCongNo = null;
    if (hanMucRaw !== undefined && hanMucRaw !== null && hanMucRaw !== '') {
      const parsed = parseStrictNumber(hanMucRaw);
      if (!parsed.valid || parsed.value < 0) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Hạn mức công nợ phải là số không âm.',
        });
      }
      hanMucCongNo = Math.round(parsed.value);
    }

    let ngayKetThuc = null;
    if (ngayKetThucRaw !== undefined && ngayKetThucRaw !== null && ngayKetThucRaw !== '') {
      const parsed = parseStrictSqlDate(ngayKetThucRaw);
      if (!parsed.valid) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Ngày kết thúc hợp đồng không hợp lệ.',
        });
      }
      ngayKetThuc = parsed.value;
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaHopDong', sql.VarChar(20), maHopDong)
      .input('HanMucCongNo', sql.Decimal(14, 0), hanMucCongNo)
      .input('NgayKetThuc', sql.Date, ngayKetThuc)
      .input('TrangThaiHopDong', sql.NVarChar(30), trangThaiHopDong)
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatHopDongB2B');

    return res.json({
      success: true,
      message: 'Cập nhật hợp đồng B2B thành công.',
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function configureB2BPrices(req, res, next) {
  try {
    const maHopDong = String(req.params.maHopDong || '').trim();
    const rawItems = Array.isArray(req.body.items)
      ? req.body.items
      : req.body.maDichVu || req.body.MaDichVu
        ? [req.body]
        : [];

    if (rawItems.length === 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng cung cấp ít nhất một dòng bảng giá B2B để cập nhật.',
      });
    }

    const pool = await getPool();
    let latestRows = [];

    for (const item of rawItems) {
      const maDichVu = toNullableString(item.maDichVu ?? item.MaDichVu);
      const donGiaParsed = parseStrictNumber(item.donGiaHopDong ?? item.DonGiaHopDong);
      const mucToiThieuParsed = parseStrictNumber(
        item.mucGiaToiThieuHopDong ?? item.MucGiaToiThieuHopDong ?? 0
      );

      if (!maDichVu || !donGiaParsed.valid || donGiaParsed.value <= 0) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Mã dịch vụ và đơn giá hợp đồng (> 0) là bắt buộc.',
        });
      }
      if (!mucToiThieuParsed.valid || mucToiThieuParsed.value < 0) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Mức giá tối thiểu hợp đồng phải >= 0.',
        });
      }

      const result = await pool
        .request()
        .input('MaHopDong', sql.VarChar(20), maHopDong)
        .input('MaDichVu', sql.VarChar(20), maDichVu)
        .input('DonGiaHopDong', sql.Decimal(12, 0), Math.round(donGiaParsed.value))
        .input('MucGiaToiThieuHopDong', sql.Decimal(12, 0), Math.round(mucToiThieuParsed.value))
        .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
        .execute('dbo.sp_CauHinhBangGiaB2B');

      latestRows = result.recordset ?? [];
    }

    return res.json({
      success: true,
      message: 'Cập nhật bảng giá riêng theo hợp đồng B2B thành công.',
      data: latestRows,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createB2BOrder(req, res, next) {
  try {
    const maHopDong = toNullableString(req.body.maHopDong ?? req.body.MaHopDong);
    const thoiGianHenTraRaw = req.body.thoiGianHenTra ?? req.body.ThoiGianHenTra;
    const ghiChuDon = toNullableString(req.body.ghiChuDon ?? req.body.GhiChuDon ?? req.body.ghiChu);
    const vuotHanMucChuTiem = Boolean(req.body.vuotHanMucChuTiem ?? req.body.VuotHanMucChuTiem);
    const rawItems = req.body.chiTietDichVu ?? req.body.items ?? [];

    if (!maHopDong) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn hợp đồng B2B.',
      });
    }
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Đơn giặt lô B2B phải có ít nhất một dịch vụ.',
      });
    }

    let thoiGianHenTra = parseStrictSqlDate(new Date(Date.now() + 24 * 60 * 60 * 1000)).value;
    if (thoiGianHenTraRaw) {
      const parsedDate = parseStrictSqlDate(thoiGianHenTraRaw);
      if (!parsedDate.valid) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Thời gian hẹn trả không hợp lệ.',
        });
      }
      thoiGianHenTra = parsedDate.value;
    }

    const normalizedItems = [];
    for (const item of rawItems) {
      const maDichVu = toNullableString(item.MaDichVu ?? item.maDichVu);
      const slParsed = parseStrictNumber(item.SoLuong ?? item.soLuong ?? 0);
      if (!maDichVu || !slParsed.valid || slParsed.value < 0) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Chi tiết dịch vụ không hợp lệ (số lượng phải >= 0).',
        });
      }
      normalizedItems.push({ MaDichVu: maDichVu, SoLuong: slParsed.value });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaHopDong', sql.VarChar(20), maHopDong)
      .input('ThoiGianHenTra', sql.DateTime2(0), thoiGianHenTra)
      .input('GhiChuDon', sql.NVarChar(500), ghiChuDon)
      .input('ChiTietDichVuJson', sql.NVarChar(sql.MAX), JSON.stringify(normalizedItems))
      .input('MaNhanVienLap', sql.VarChar(20), req.user.MaNhanVien)
      .input('VuotHanMucChuTiem', sql.Bit, vuotHanMucChuTiem ? 1 : 0)
      .execute('dbo.sp_LapDonGiatB2B');

    return res.status(201).json({
      success: true,
      message: 'Lập đơn giặt lô B2B thành công (ghi nợ theo kỳ hợp đồng).',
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
    const conditions = [];

    if (maHopDong) {
      request.input('MaHD', sql.VarChar(20), maHopDong);
      conditions.push('bk.MaHopDong = @MaHD');
    }
    if (status && status !== 'all') {
      request.input('Status', sql.NVarChar(30), status);
      conditions.push('bk.TrangThaiThanhToan = @Status');
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await request.query(
      `SELECT
         bk.*,
         (bk.TongPhaiThu - bk.DaThanhToan) AS ConPhaiThu,
         hd.SoHopDong,
         hd.TenDonVi,
         hd.LoaiDoiTac,
         hd.NguoiDaiDien,
         hd.SoDienThoaiLienHe,
         kh.MaSoThue,
         kh.DiaChi AS DiaChiDoiTac,
         nv.HoTen AS TenNhanVienChot
       FROM dbo.BANGKECONGNOB2B bk
       INNER JOIN dbo.HOPDONGB2B hd ON bk.MaHopDong = hd.MaHopDong
       INNER JOIN dbo.KHACHHANG kh ON hd.MaKhachHang = kh.MaKhachHang
       LEFT JOIN dbo.NHANVIEN nv ON bk.MaNhanVienChot = nv.MaNhanVien
       ${whereSql}
       ORDER BY bk.ThoiDiemChot DESC`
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
    const maBangKe = String(req.params.maBangKe || '').trim();
    const pool = await getPool();

    const [statementRes, ordersRes, itemsRes, paymentsRes] = await Promise.all([
      pool
        .request()
        .input('MaBK', sql.VarChar(20), maBangKe)
        .query(
          `SELECT
             bk.*,
             (bk.TongPhaiThu - bk.DaThanhToan) AS ConPhaiThu,
             hd.SoHopDong,
             hd.TenDonVi,
             hd.LoaiDoiTac,
             hd.NguoiDaiDien,
             hd.SoDienThoaiLienHe,
             hd.ChuKyDoiSoat,
             kh.MaSoThue,
             kh.Email,
             kh.DiaChi AS DiaChiDoiTac,
             nv.HoTen AS TenNhanVienChot
           FROM dbo.BANGKECONGNOB2B bk
           INNER JOIN dbo.HOPDONGB2B hd ON bk.MaHopDong = hd.MaHopDong
           INNER JOIN dbo.KHACHHANG kh ON hd.MaKhachHang = kh.MaKhachHang
           LEFT JOIN dbo.NHANVIEN nv ON bk.MaNhanVienChot = nv.MaNhanVien
           WHERE bk.MaBangKe = @MaBK`
        ),
      pool
        .request()
        .input('MaBK', sql.VarChar(20), maBangKe)
        .query(
          `SELECT *
           FROM dbo.vw_DonGiatSay_TongHop
           WHERE MaBangKe = @MaBK
           ORDER BY ThoiDiemTao ASC`
        ),
      pool
        .request()
        .input('MaBK', sql.VarChar(20), maBangKe)
        .query(
          `SELECT
             ct.MaDonGiat,
             ct.MaDichVu,
             dv.TenDichVu,
             dv.DonViTinh,
             ct.SoLuong,
             ct.DonGiaApDung,
             dbo.fn_TinhThanhTienDong(
               ct.SoLuong,
               ct.DonGiaApDung,
               COALESCE(bg.MucGiaToiThieuHopDong, dv.MucGiaToiThieu),
               dv.DonViTinh
             ) AS ThanhTien
           FROM dbo.CHITIETDONGIAT ct
           INNER JOIN dbo.DONGIATSAY dg ON ct.MaDonGiat = dg.MaDonGiat
           INNER JOIN dbo.DICHVU dv ON ct.MaDichVu = dv.MaDichVu
           LEFT JOIN dbo.BANGGIAB2B bg ON bg.MaHopDong = dg.MaHopDong AND bg.MaDichVu = ct.MaDichVu
           WHERE dg.MaBangKe = @MaBK
           ORDER BY dg.ThoiDiemTao ASC, ct.MaDichVu ASC`
        ),
      pool
        .request()
        .input('MaBK', sql.VarChar(20), maBangKe)
        .query(
          `SELECT tt.*, nv.HoTen AS TenNhanVienThu
           FROM dbo.THANHTOANBANGKEB2B tt
           LEFT JOIN dbo.NHANVIEN nv ON tt.MaNhanVienThu = nv.MaNhanVien
           WHERE tt.MaBangKe = @MaBK
           ORDER BY tt.ThoiDiemThu DESC`
        ),
    ]);

    const statement = statementRes.recordset?.[0];
    if (!statement) {
      return res.status(404).json({
        success: false,
        code: 'SQL_50338',
        message: `Không tìm thấy bảng kê công nợ B2B ${maBangKe}.`,
      });
    }

    return res.json({
      success: true,
      data: {
        statement,
        orders: ordersRes.recordset ?? [],
        orderItems: itemsRes.recordset ?? [],
        payments: paymentsRes.recordset ?? [],
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function closeB2BStatement(req, res, next) {
  try {
    const maHopDong = String(req.params.maHopDong || '').trim();
    const tuNgayParsed = parseStrictSqlDate(req.body.tuNgay ?? req.body.TuNgay);
    const denNgayParsed = parseStrictSqlDate(req.body.denNgay ?? req.body.DenNgay);
    const hanTTRaw = req.body.hanThanhToan ?? req.body.HanThanhToan;
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (
      !tuNgayParsed.provided ||
      !tuNgayParsed.valid ||
      !denNgayParsed.provided ||
      !denNgayParsed.valid
    ) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn Từ ngày và Đến ngày hợp lệ để chốt bảng kê.',
      });
    }
    if (denNgayParsed.value < tuNgayParsed.value) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Đến ngày phải lớn hơn hoặc bằng Từ ngày.',
      });
    }

    let hanThanhToan = null;
    if (hanTTRaw) {
      const parsed = parseStrictSqlDate(hanTTRaw);
      if (!parsed.valid) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Hạn thanh toán không hợp lệ.',
        });
      }
      hanThanhToan = parsed.value;
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaHopDong', sql.VarChar(20), maHopDong)
      .input('TuNgay', sql.Date, tuNgayParsed.value)
      .input('DenNgay', sql.Date, denNgayParsed.value)
      .input('HanThanhToan', sql.Date, hanThanhToan)
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_ChotBangKeCongNoB2B');

    return res.status(201).json({
      success: true,
      message: 'Chốt bảng kê công nợ B2B thành công.',
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function payB2BStatement(req, res, next) {
  try {
    const maBangKe = String(req.params.maBangKe || '').trim();
    const soTienParsed = parseStrictNumber(req.body.soTienThanhToan ?? req.body.SoTienThanhToan);
    const phuongThucThanhToan = String(
      req.body.phuongThucThanhToan ?? req.body.PhuongThucThanhToan ?? 'Chuyển khoản'
    ).trim();
    const maCaLamViec = toNullableString(req.body.maCaLamViec ?? req.body.MaCaLamViec);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!soTienParsed.valid || soTienParsed.value <= 0 || !maCaLamViec) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập số tiền thanh toán > 0 và chọn ca làm việc đang mở.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaBangKe', sql.VarChar(20), maBangKe)
      .input('SoTienThanhToan', sql.Decimal(14, 0), Math.round(soTienParsed.value))
      .input('PhuongThucThanhToan', sql.NVarChar(30), phuongThucThanhToan)
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('MaNhanVienThu', sql.VarChar(20), req.user.MaNhanVien)
      .input('GhiChu', sql.NVarChar(300), ghiChu)
      .execute('dbo.sp_ThanhToanBangKeB2B');

    return res.json({
      success: true,
      message: 'Ghi nhận thanh toán bảng kê công nợ B2B thành công.',
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
