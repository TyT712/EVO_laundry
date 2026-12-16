import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import {
  parseStrictNumber,
  parseStrictSqlDate,
  toNullableString,
} from '../utils/helpers.js';

export async function listOverdueV2(req, res, next) {
  try {
    const milestone = String(req.query.milestone || 'all').trim();
    const eligibleOnly = req.query.eligible === '1';
    const search = toNullableString(req.query.search);
    const parsedLimit = parseInt(req.query.limit, 10);
    const limit = Number.isInteger(parsedLimit)
      ? Math.min(500, Math.max(1, parsedLimit))
      : 200;

    const pool = await getPool();
    const reqList = pool.request().input('Limit', sql.Int, limit);
    const conditions = [];

    if (milestone === '10d') {
      conditions.push('SoNgayLuuTiem >= 10 AND SoNgayLuuTiem < 30');
    } else if (milestone === '1m') {
      conditions.push('SoNgayLuuTiem >= 30 AND SoNgayLuuTiem < 90');
    } else if (milestone === '3m') {
      conditions.push('SoNgayLuuTiem >= 90 AND SoNgayLuuTiem < 150');
    } else if (milestone === '5-6m') {
      conditions.push('SoNgayLuuTiem >= 150 AND SoNgayLuuTiem < 365');
    } else if (milestone === '1y') {
      conditions.push('SoNgayLuuTiem >= 365');
    }

    if (eligibleOnly) {
      conditions.push('DuDieuKienXuLy = 1');
    }

    if (search) {
      reqList.input('Search', sql.NVarChar(120), `%${search}%`);
      conditions.push(
        '(MaDonGiat LIKE @Search OR TenKhachHang LIKE @Search OR SoDienThoai LIKE @Search)'
      );
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [itemsRes, summaryRes] = await Promise.all([
      reqList.query(
        `SELECT TOP (@Limit) *
         FROM dbo.vw_DoTonQuaHan_ChiTietV2
         ${whereSql}
         ORDER BY SoNgayLuuTiem DESC, MaDonGiat ASC`
      ),
      pool.request().query(
        `SELECT
            COUNT(*) AS totalOverdue,
            SUM(CASE WHEN SoNgayLuuTiem >= 365 THEN 1 ELSE 0 END) AS over1Year,
            SUM(CASE WHEN DuDieuKienXuLy = 1 THEN 1 ELSE 0 END) AS eligibleCount,
            SUM(CASE WHEN MaDotXuLyGanNhat IS NOT NULL THEN 1 ELSE 0 END) AS inBatchCount,
            CAST(ISNULL(SUM(PhiLuuKhoDuKien), 0) AS DECIMAL(14, 0)) AS totalExpectedStorageFee,
            CAST(ISNULL(SUM(TongPhiGiaHanDaThu), 0) AS DECIMAL(14, 0)) AS totalCollectedStorageFee
         FROM dbo.vw_DoTonQuaHan_ChiTietV2`
      ),
    ]);

    const s = summaryRes.recordset?.[0] ?? {};
    return res.json({
      success: true,
      data: {
        items: itemsRes.recordset ?? [],
        summary: {
          totalOverdue: Number(s.totalOverdue ?? 0),
          over1Year: Number(s.over1Year ?? 0),
          eligibleCount: Number(s.eligibleCount ?? 0),
          inBatchCount: Number(s.inBatchCount ?? 0),
          totalExpectedStorageFee: Number(s.totalExpectedStorageFee ?? 0),
          totalCollectedStorageFee: Number(s.totalCollectedStorageFee ?? 0),
        },
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getOverdueOrderHistory(req, res, next) {
  try {
    const maDonGiat = String(req.params.maDonGiat || '').trim();
    if (!maDonGiat) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Thiếu mã đơn giặt.',
      });
    }

    const pool = await getPool();
    const [orderRes, contactsRes, extensionsRes, clearanceRes] = await Promise.all([
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query('SELECT * FROM dbo.vw_DoTonQuaHan_ChiTietV2 WHERE MaDonGiat = @MaDonGiat'),
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query(
          `SELECT l.*, nv.HoTen AS TenNhanVienLienHe
           FROM dbo.LICHSULIENHEQUAHAN l
           INNER JOIN dbo.NHANVIEN nv ON l.MaNhanVien = nv.MaNhanVien
           WHERE l.MaDonGiat = @MaDonGiat
           ORDER BY l.ThoiDiemLienHe DESC, l.LanThu DESC`
        ),
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query(
          `SELECT g.*, nv.HoTen AS TenNhanVienThucHien
           FROM dbo.vw_GiaHanLuuKho g
           LEFT JOIN dbo.NHANVIEN nv ON g.MaNhanVien = nv.MaNhanVien
           WHERE g.MaDonGiat = @MaDonGiat
           ORDER BY g.ThoiDiemTao DESC`
        ),
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query(
          `SELECT * FROM dbo.vw_KeThanhLy2Hand
           WHERE MaDonGiat = @MaDonGiat
           ORDER BY ThoiDiemCapNhat DESC`
        ),
    ]);

    return res.json({
      success: true,
      data: {
        order: orderRes.recordset?.[0] ?? null,
        contacts: contactsRes.recordset ?? [],
        extensions: extensionsRes.recordset ?? [],
        clearanceItems: clearanceRes.recordset ?? [],
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function recordOverdueContact(req, res, next) {
  try {
    const maDonGiat = String(req.params.maDonGiat || '').trim();
    const kenhLienHe = String(req.body.kenhLienHe ?? req.body.KenhLienHe ?? '').trim();
    const ketQuaLienHe = String(req.body.ketQuaLienHe ?? req.body.KetQuaLienHe ?? '').trim();
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);
    const duongDanBangChung = toNullableString(
      req.body.duongDanBangChung ?? req.body.DuongDanBangChung
    );

    if (!maDonGiat || !kenhLienHe || !ketQuaLienHe) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn kênh liên hệ và kết quả liên hệ khách hàng.',
      });
    }

    const parsedTime = parseStrictSqlDate(req.body.thoiDiemLienHe ?? req.body.ThoiDiemLienHe);
    if (!parsedTime.valid) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_DATE',
        message: 'Thời điểm liên hệ không hợp lệ.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('KenhLienHe', sql.NVarChar(30), kenhLienHe)
      .input('KetQuaLienHe', sql.NVarChar(50), ketQuaLienHe)
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .input('DuongDanBangChung', sql.NVarChar(500), duongDanBangChung)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .input('ThoiDiemLienHe', sql.DateTime2(0), parsedTime.provided ? parsedTime.value : null)
      .execute('dbo.sp_GhiNhanLienHeQuaHan');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function extendStorage(req, res, next) {
  try {
    const maDonGiat = String(req.params.maDonGiat || '').trim();
    const daysParsed = parseStrictNumber(req.body.soNgayGiaHan ?? req.body.SoNgayGiaHan);
    if (!maDonGiat || !daysParsed.valid || !Number.isInteger(daysParsed.value)) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Số ngày gia hạn lưu kho phải là số nguyên hợp lệ (7–365 ngày).',
      });
    }

    const rawFee = req.body.phiLuuKho ?? req.body.PhiLuuKho;
    let phiLuuKho = null;
    if (rawFee !== undefined && rawFee !== null && rawFee !== '') {
      const feeParsed = parseStrictNumber(rawFee);
      if (!feeParsed.valid || feeParsed.value < 0) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Phí lưu kho phải là số >= 0.',
        });
      }
      phiLuuKho = Math.round(feeParsed.value);
    }

    const phuongThucThanhToan = String(
      req.body.phuongThucThanhToan ?? req.body.PhuongThucThanhToan ?? 'Tiền mặt'
    ).trim();
    const kenhYeuCau = String(
      req.body.kenhYeuCau ?? req.body.KenhYeuCau ?? 'Tại quầy'
    ).trim();
    const maCaLamViec = toNullableString(req.body.maCaLamViec ?? req.body.MaCaLamViec);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('SoNgayGiaHan', sql.Int, daysParsed.value)
      .input('PhiLuuKho', sql.Decimal(12, 0), phiLuuKho)
      .input('PhuongThucThanhToan', sql.NVarChar(30), phuongThucThanhToan)
      .input('KenhYeuCau', sql.NVarChar(30), kenhYeuCau)
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .input('GhiChu', sql.NVarChar(300), ghiChu)
      .execute('dbo.sp_GiaHanLuuKho');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listDisposalBatches(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT
          d.MaDotXuLy,
          d.NgayLap,
          d.TrangThaiDuyet,
          d.ThoiDiemDuyet,
          d.GhiChu,
          nvLap.HoTen AS TenNhanVienLap,
          nvDuyet.HoTen AS TenChuTiemDuyet,
          COUNT(s.MaSanPhamTL) AS SoHangMuc,
          SUM(CASE WHEN s.HinhThucXuLy = N'Bán thanh lý 2hand' THEN 1 ELSE 0 END) AS SoMon2Hand,
          SUM(CASE WHEN s.HinhThucXuLy = N'Bán tái chế vải' THEN 1 ELSE 0 END) AS SoMonTaiChe,
          SUM(CASE WHEN s.HinhThucXuLy = N'Từ thiện' THEN 1 ELSE 0 END) AS SoMonTuThien,
          SUM(CASE WHEN s.HinhThucXuLy = N'Tiêu hủy' THEN 1 ELSE 0 END) AS SoMonTieuHuy,
          CAST(ISNULL(SUM(s.GiaNiemYetTL), 0) AS DECIMAL(14, 0)) AS TongGiaNiemYet,
          CAST(ISNULL(SUM(b.SoTienThu), 0) AS DECIMAL(14, 0)) AS TongDaThu
       FROM dbo.DOTXULYDOTON d
       INNER JOIN dbo.NHANVIEN nvLap ON d.MaNhanVienLap = nvLap.MaNhanVien
       LEFT JOIN dbo.NHANVIEN nvDuyet ON d.MaChuTiemDuyet = nvDuyet.MaNhanVien
       LEFT JOIN dbo.SANPHAMTHANHLY s ON d.MaDotXuLy = s.MaDotXuLy
       LEFT JOIN dbo.vw_DonBanThanhLy b ON s.MaSanPhamTL = b.MaSanPhamTL
       GROUP BY
          d.MaDotXuLy, d.NgayLap, d.TrangThaiDuyet, d.ThoiDiemDuyet, d.GhiChu,
          nvLap.HoTen, nvDuyet.HoTen
       ORDER BY d.NgayLap DESC`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createDisposalBatch(req, res, next) {
  try {
    const maDotXuLy = toNullableString(req.body.maDotXuLy ?? req.body.MaDotXuLy);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);
    const rawItems = req.body.items ?? req.body.chiTietXuLy ?? req.body.ChiTietXuLy;

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn ít nhất một đơn đồ tồn đủ điều kiện để lập đợt xử lý.',
      });
    }

    const normalized = [];
    for (let i = 0; i < rawItems.length; i += 1) {
      const it = rawItems[i];
      const maDonGiat = toNullableString(it?.maDonGiat ?? it?.MaDonGiat);
      const hinhThucXuLy = String(it?.hinhThucXuLy ?? it?.HinhThucXuLy ?? '').trim();
      const tenMoTaMonDo = String(it?.tenMoTaMonDo ?? it?.TenMoTaMonDo ?? '').trim();
      const phanLoaiDo = String(it?.phanLoaiDo ?? it?.PhanLoaiDo ?? 'Áo quần').trim();
      const hinhAnhUrl = toNullableString(it?.hinhAnhUrl ?? it?.HinhAnhUrl);
      const donViNhanTuThien = toNullableString(it?.donViNhanTuThien ?? it?.DonViNhanTuThien);

      const rawPrice = it?.giaNiemYetTL ?? it?.GiaNiemYetTL;
      const priceParsed =
        rawPrice === undefined || rawPrice === null || rawPrice === ''
          ? { valid: true, value: 0 }
          : parseStrictNumber(rawPrice);
      if (!priceParsed.valid || priceParsed.value < 0) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: `Giá niêm yết của hạng mục thứ ${i + 1} không hợp lệ.`,
        });
      }

      const rawWeight = it?.khoiLuongKg ?? it?.KhoiLuongKg;
      let khoiLuongKg = null;
      if (rawWeight !== undefined && rawWeight !== null && rawWeight !== '') {
        const wParsed = parseStrictNumber(rawWeight);
        if (!wParsed.valid || wParsed.value <= 0) {
          return res.status(400).json({
            success: false,
            code: 'VALIDATION_ERROR',
            message: `Khối lượng (Kg) của hạng mục thứ ${i + 1} phải > 0.`,
          });
        }
        khoiLuongKg = wParsed.value;
      }

      if (!maDonGiat || !hinhThucXuLy || !tenMoTaMonDo) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: `Hạng mục thứ ${i + 1} bị thiếu mã đơn, hình thức xử lý hoặc mô tả món đồ.`,
        });
      }

      normalized.push({
        MaDonGiat: maDonGiat,
        HinhThucXuLy: hinhThucXuLy,
        TenMoTaMonDo: tenMoTaMonDo,
        PhanLoaiDo: phanLoaiDo,
        HinhAnhUrl: hinhAnhUrl,
        GiaNiemYetTL: Math.round(priceParsed.value),
        KhoiLuongKg: khoiLuongKg,
        DonViNhanTuThien: donViNhanTuThien,
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDotXuLy', sql.VarChar(20), maDotXuLy)
      .input('ChiTietXuLyJson', sql.NVarChar(sql.MAX), JSON.stringify(normalized))
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_TaoDotXuLyDoTon');

    const rows = result.recordset ?? [];
    return res.status(201).json({
      success: true,
      data: {
        maDotXuLy: rows[0]?.MaDotXuLy ?? maDotXuLy,
        items: rows,
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function reviewDisposalBatch(req, res, next) {
  try {
    const maDotXuLy = String(req.params.maDotXuLy || '').trim();
    const trangThaiMoi = String(req.body.trangThaiMoi ?? req.body.TrangThaiMoi ?? '').trim();
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!maDotXuLy || !trangThaiMoi) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng cung cấp mã đợt xử lý và trạng thái duyệt.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDotXuLy', sql.VarChar(20), maDotXuLy)
      .input('TrangThaiMoi', sql.NVarChar(30), trangThaiMoi)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .input('GhiChu', sql.NVarChar(400), ghiChu)
      .execute('dbo.sp_DuyetDotXuLyDoTon');

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listClearanceItems(req, res, next) {
  try {
    const status = toNullableString(req.query.status);
    const type = toNullableString(req.query.type);
    const search = toNullableString(req.query.search);

    const pool = await getPool();
    const listReq = pool.request();
    const conditions = [];

    if (status && status !== 'all') {
      listReq.input('Status', sql.NVarChar(30), status);
      conditions.push('TrangThaiBan = @Status');
    }
    if (type && type !== 'all') {
      listReq.input('Type', sql.NVarChar(40), type);
      conditions.push('HinhThucXuLy = @Type');
    }
    if (search) {
      listReq.input('Search', sql.NVarChar(120), `%${search}%`);
      conditions.push(
        '(MaSanPhamTL LIKE @Search OR MaDonGiat LIKE @Search OR TenMoTaMonDo LIKE @Search OR TenKhachHangCu LIKE @Search)'
      );
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [itemsRes, summaryRes] = await Promise.all([
      listReq.query(
        `SELECT * FROM dbo.vw_KeThanhLy2Hand
         ${whereSql}
         ORDER BY
           CASE TrangThaiBan
             WHEN N'Đang bán' THEN 0
             WHEN N'Chờ duyệt' THEN 1
             WHEN N'Đã bán' THEN 2
             WHEN N'Đã xử lý' THEN 3
             ELSE 4
           END,
           ThoiDiemCapNhat DESC`
      ),
      pool.request().query(
        `SELECT
            SUM(CASE WHEN TrangThaiBan = N'Chờ duyệt' THEN 1 ELSE 0 END) AS pendingCount,
            SUM(CASE WHEN TrangThaiBan = N'Đang bán' THEN 1 ELSE 0 END) AS onSaleCount,
            SUM(CASE WHEN TrangThaiBan = N'Đã bán' THEN 1 ELSE 0 END) AS soldCount,
            SUM(CASE WHEN TrangThaiBan = N'Đã xử lý' THEN 1 ELSE 0 END) AS processedCount,
            CAST(ISNULL(SUM(SoTienThu), 0) AS DECIMAL(14, 0)) AS totalSales,
            CAST(ISNULL(SUM(SoTienBuPhiGiatCu), 0) AS DECIMAL(14, 0)) AS totalOffsetOldFee,
            CAST(ISNULL(SUM(SoTienDoanhThuPhu), 0) AS DECIMAL(14, 0)) AS totalExtraRevenue
         FROM dbo.vw_KeThanhLy2Hand`
      ),
    ]);

    const s = summaryRes.recordset?.[0] ?? {};
    return res.json({
      success: true,
      data: {
        items: itemsRes.recordset ?? [],
        summary: {
          pendingCount: Number(s.pendingCount ?? 0),
          onSaleCount: Number(s.onSaleCount ?? 0),
          soldCount: Number(s.soldCount ?? 0),
          processedCount: Number(s.processedCount ?? 0),
          totalSales: Number(s.totalSales ?? 0),
          totalOffsetOldFee: Number(s.totalOffsetOldFee ?? 0),
          totalExtraRevenue: Number(s.totalExtraRevenue ?? 0),
        },
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function sellClearanceItem(req, res, next) {
  try {
    const maSanPhamTL = String(req.params.maSanPhamTL || '').trim();
    const phuongThucThanhToan = String(
      req.body.phuongThucThanhToan ?? req.body.PhuongThucThanhToan ?? 'Tiền mặt'
    ).trim();
    const tenKhachMua = String(
      req.body.tenKhachMua ?? req.body.TenKhachMua ?? 'Khách mua kệ 2hand'
    ).trim();
    const maKhachMua = toNullableString(req.body.maKhachMua ?? req.body.MaKhachMua);
    const maCaLamViec = toNullableString(req.body.maCaLamViec ?? req.body.MaCaLamViec);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!maSanPhamTL || !maCaLamViec) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn ca làm việc đang mở để ghi nhận thanh toán bán thanh lý.',
      });
    }

    const rawAmount = req.body.soTienThu ?? req.body.SoTienThu;
    let soTienThu = null;
    if (rawAmount !== undefined && rawAmount !== null && rawAmount !== '') {
      const amountParsed = parseStrictNumber(rawAmount);
      if (!amountParsed.valid || amountParsed.value <= 0) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Số tiền thu bán thanh lý phải là số > 0.',
        });
      }
      soTienThu = Math.round(amountParsed.value);
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaSanPhamTL', sql.VarChar(20), maSanPhamTL)
      .input('SoTienThu', sql.Decimal(14, 0), soTienThu)
      .input('PhuongThucThanhToan', sql.NVarChar(30), phuongThucThanhToan)
      .input('TenKhachMua', sql.NVarChar(100), tenKhachMua)
      .input('MaKhachMua', sql.VarChar(20), maKhachMua)
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('MaNhanVienBan', sql.VarChar(20), req.user.MaNhanVien)
      .input('GhiChu', sql.NVarChar(300), ghiChu)
      .execute('dbo.sp_BanSanPhamThanhLy');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
