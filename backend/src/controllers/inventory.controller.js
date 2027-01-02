import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { generateCode, parseReportDate, parseStrictNumber, toNullableString } from '../utils/helpers.js';
import { getOrLoadReadCache, makeReadCacheKey } from '../services/readCache.service.js';
import { sendCsv } from '../utils/reportExport.js';

const ledgerColumns = [
  'MaVatTu', 'TenVatTu', 'DonViTinh', 'SoLuongTon', 'LoaiPhatSinh', 'MaChungTu', 'ThoiDiem',
  'SoLuongBienDong', 'DonGia', 'ThanhTien', 'DoiTacHoacGhiChu',
];

export async function listInventoryLedger(req, res, next) {
  try {
    const { maVatTu, format = 'json' } = req.query;
    const from = parseReportDate(req.query.from);
    const to = parseReportDate(req.query.to);
    if (!from.valid || !to.valid || (from.value && to.value && from.value > to.value)
        || (maVatTu !== undefined && (typeof maVatTu !== 'string' || maVatTu.trim().length > 20))
        || !['json', 'csv'].includes(format)) {
      return res.status(400).json({
        success: false, code: 'VALIDATION_ERROR', message: 'Bộ lọc thẻ kho không hợp lệ.',
      });
    }

    const pool = await getPool();
    const { recordset: items } = await pool.request()
      .input('MaVatTu', sql.VarChar(20), toNullableString(maVatTu))
      .input('TuNgay', sql.Date, from.value)
      .input('DenNgay', sql.Date, to.value)
      .execute('dbo.sp_SoPhatSinhVatTu');
    if (format === 'csv') return sendCsv(res, 'TheKhoVatTu.csv', ledgerColumns, items);

    const summary = items.reduce((totals, row) => {
      if (row.LoaiPhatSinh === 'NHAP') {
        totals.totalIn += Math.round(row.SoLuongBienDong * 100);
        totals.importCost += row.ThanhTien;
      } else {
        totals.totalOut -= Math.round(row.SoLuongBienDong * 100);
      }
      return totals;
    }, { totalIn: 0, totalOut: 0, importCost: 0, count: items.length });
    summary.totalIn /= 100;
    summary.totalOut /= 100;
    return res.json({ success: true, data: { items, summary } });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listDuplicateImports(req, res, next) {
  try {
    const { days: raw = '3' } = req.query;
    const days = Number(raw);
    if (typeof raw !== 'string' || !raw || /\D/.test(raw) || days > 2147483647) {
      return res.status(400).json({
        success: false, code: 'VALIDATION_ERROR', message: 'Số ngày lân cận phải là số nguyên không âm hợp lệ.',
      });
    }

    const pool = await getPool();
    const { recordset: pairs } = await pool.request()
      .input('SoNgayLanCan', sql.Int, days)
      .execute('dbo.sp_RaPhieuNhapNghiTrung');
    return res.json({ success: true, data: { days, pairs } });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listMaterials(req, res, next) {
  try {
    const key = makeReadCacheKey('listMaterials', req);
    const data = await getOrLoadReadCache(key, req, 60_000, async () => {
      const pool = await getPool();
      const result = await pool
        .request()
        .query('SELECT * FROM dbo.vw_CanhBaoTonKhoVatTu ORDER BY MaVatTu');
      return result.recordset ?? [];
    });
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createMaterial(req, res, next) {
  try {
    const maVatTu =
      toNullableString(req.body.maVatTu ?? req.body.MaVatTu) || generateCode('VT');
    const tenVatTu = (req.body.tenVatTu ?? req.body.TenVatTu ?? '').trim();
    const donViTinh = (req.body.donViTinh ?? req.body.DonViTinh ?? '').trim();
    const mucTonToiThieu = Number(
      req.body.mucTonToiThieu ?? req.body.MucTonToiThieu ?? 1
    );

    if (!tenVatTu || !donViTinh || Number.isNaN(mucTonToiThieu)) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ tên vật tư, đơn vị tính và mức tồn tối thiểu.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaVatTu', sql.VarChar(20), maVatTu)
      .input('TenVatTu', sql.NVarChar(100), tenVatTu)
      .input('DonViTinh', sql.NVarChar(30), donViTinh)
      .input('MucTonToiThieu', sql.Decimal(10, 2), mucTonToiThieu)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_ThemVatTuMoi');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listMaterialUsage(req, res, next) {
  try {
    const key = makeReadCacheKey('listMaterialUsage', req);
    const data = await getOrLoadReadCache(key, req, 60_000, async () => {
      const pool = await getPool();
      const result = await pool.request().query(
        `SELECT TOP 50
            sd.MaLanSuDung,
            sd.SoLuongXuatDung,
            sd.ThoiDiemCapNhat,
            sd.MaVatTu,
            vt.TenVatTu,
            vt.DonViTinh,
            sd.MaNhanVien,
            nv.HoTen AS TenNhanVien
         FROM dbo.SUDUNGVATTU sd
         INNER JOIN dbo.VATTU vt ON sd.MaVatTu = vt.MaVatTu
         INNER JOIN dbo.NHANVIEN nv ON sd.MaNhanVien = nv.MaNhanVien
         ORDER BY sd.ThoiDiemCapNhat DESC`
      );
      return result.recordset ?? [];
    });
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function recordMaterialUsage(req, res, next) {
  try {
    const maVatTu = req.body.maVatTu ?? req.body.MaVatTu;
    const qtyParsed = parseStrictNumber(req.body.soLuongXuatDung ?? req.body.SoLuongXuatDung ?? 1);
    if (!maVatTu || !qtyParsed.valid || qtyParsed.value <= 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn vật tư và số lượng xuất dùng hợp lệ (> 0).',
      });
    }
    const soLuongXuatDung = qtyParsed.value;

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaLanSuDung', sql.VarChar(20), generateCode('SD'))
      .input('MaVatTu', sql.VarChar(20), maVatTu)
      .input('SoLuongXuatDung', sql.Decimal(10, 2), soLuongXuatDung)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_GhiNhanSuDungVatTu');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listSuppliers(req, res, next) {
  try {
    const key = makeReadCacheKey('listSuppliers', req);
    const data = await getOrLoadReadCache(key, req, 300_000, async () => {
      const pool = await getPool();
      const result = await pool
        .request()
        .query('SELECT * FROM dbo.NHACUNGCAP ORDER BY MaNhaCungCap');
      return result.recordset ?? [];
    });
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createSupplier(req, res, next) {
  try {
    const maNhaCungCap =
      toNullableString(req.body.maNhaCungCap ?? req.body.MaNhaCungCap) || generateCode('NCC');
    const tenNhaCungCap = (req.body.tenNhaCungCap ?? req.body.TenNhaCungCap ?? '').trim();
    const soDienThoai = (req.body.soDienThoai ?? req.body.SoDienThoai ?? '').trim();
    const diaChi = toNullableString(req.body.diaChi ?? req.body.DiaChi);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!tenNhaCungCap || !soDienThoai) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập tên nhà cung cấp và số điện thoại.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaNhaCungCap', sql.VarChar(20), maNhaCungCap)
      .input('TenNhaCungCap', sql.NVarChar(150), tenNhaCungCap)
      .input('SoDienThoai', sql.VarChar(15), soDienThoai)
      .input('DiaChi', sql.NVarChar(255), diaChi)
      .input('GhiChu', sql.NVarChar(255), ghiChu)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_ThemNhaCungCap');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listImports(req, res, next) {
  try {
    const key = makeReadCacheKey('listImports', req);
    const payload = await getOrLoadReadCache(key, req, 60_000, () => loadImports(req));
    return res.json(payload);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

async function loadImports(req) {
  const {
    paged,
    page: rawPage,
    limit: rawLimit,
    status: rawStatus,
  } = req.query;
  const pool = await getPool();

  if (paged === '1') {
    const page = Math.max(1, parseInt(rawPage, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(rawLimit, 10) || 10));
    const offset = (page - 1) * limit;
    const status = String(rawStatus ?? 'ALL').trim() || 'ALL';

    const countsRes = await pool.request().query(
      `SELECT
          COUNT(*) AS allCount,
          SUM(CASE WHEN TrangThaiDuyet = N'Chờ duyệt' THEN 1 ELSE 0 END) AS pending,
          SUM(CASE WHEN TrangThaiDuyet = N'Đã duyệt' THEN 1 ELSE 0 END) AS approved,
          SUM(CASE WHEN TrangThaiDuyet = N'Đã hủy' THEN 1 ELSE 0 END) AS cancelled
       FROM dbo.PHIEUNHAPVATTU`
    );
    const c = countsRes.recordset?.[0] ?? {};
    const counts = {
      all: Number(c.allCount ?? 0),
      pending: Number(c.pending ?? 0),
      approved: Number(c.approved ?? 0),
      cancelled: Number(c.cancelled ?? 0),
    };

    let total = counts.all;
    if (status === 'Chờ duyệt') {
      total = counts.pending;
    } else if (status === 'Đã duyệt') {
      total = counts.approved;
    } else if (status === 'Đã hủy') {
      total = counts.cancelled;
    } else if (status !== 'ALL') {
      const totalRes = await pool
        .request()
        .input('Status', sql.NVarChar(30), status)
        .query(
          'SELECT COUNT(*) AS TotalFiltered FROM dbo.PHIEUNHAPVATTU WHERE TrangThaiDuyet = @Status'
        );
      total = Number(totalRes.recordset?.[0]?.TotalFiltered ?? 0);
    }

    let items = [];
    if (total > 0 && offset < total) {
      const headerReq = pool
        .request()
        .input('Offset', sql.Int, offset)
        .input('Limit', sql.Int, limit);
      const whereClause = status !== 'ALL' ? 'WHERE pn.TrangThaiDuyet = @Status' : '';
      if (status !== 'ALL') {
        headerReq.input('Status', sql.NVarChar(30), status);
      }

      const headersRes = await headerReq.query(
        `SELECT
            pn.MaPhieuNhap,
            pn.ThoiDiemNhap,
            pn.TrangThaiDuyet,
            pn.MaNhaCungCap,
            ncc.TenNhaCungCap
         FROM dbo.PHIEUNHAPVATTU pn
         INNER JOIN dbo.NHACUNGCAP ncc ON pn.MaNhaCungCap = ncc.MaNhaCungCap
         ${whereClause}
         ORDER BY CASE WHEN pn.TrangThaiDuyet = N'Chờ duyệt' THEN 0 ELSE 1 END, pn.ThoiDiemNhap DESC
         OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY`
      );

      const headers = headersRes.recordset ?? [];
      if (headers.length > 0) {
        const detailReq = pool.request();
        const placeholders = headers.map((pn, idx) => {
          const paramName = `Id${idx}`;
          detailReq.input(paramName, sql.VarChar(20), pn.MaPhieuNhap);
          return `@${paramName}`;
        });

        const itemsRes = await detailReq.query(
          `SELECT
              ct.MaPhieuNhap,
              ct.MaVatTu,
              vt.TenVatTu,
              vt.DonViTinh,
              ct.SoLuongNhap,
              ct.DonGiaNhap,
              ROUND(ct.SoLuongNhap * ct.DonGiaNhap, 0) AS ThanhTien
           FROM dbo.CHITIETPHIEUNHAP ct
           INNER JOIN dbo.VATTU vt ON ct.MaVatTu = vt.MaVatTu
           WHERE ct.MaPhieuNhap IN (${placeholders.join(', ')})
           ORDER BY ct.MaPhieuNhap, ct.MaVatTu`
        );

        const itemsByImport = new Map();
        for (const item of itemsRes.recordset ?? []) {
          if (!itemsByImport.has(item.MaPhieuNhap)) {
            itemsByImport.set(item.MaPhieuNhap, []);
          }
          itemsByImport.get(item.MaPhieuNhap).push(item);
        }

        items = headers.map((pn) => {
          const lineItems = itemsByImport.get(pn.MaPhieuNhap) || [];
          const tongTienNhap = lineItems.reduce(
            (sum, it) => sum + Number(it.ThanhTien || 0),
            0
          );
          return {
            ...pn,
            TongTienPhieuNhap: tongTienNhap,
            items: lineItems,
          };
        });
      }
    }

    return {
      success: true,
      data: {
        items,
        total,
        page,
        limit,
        hasMore: offset + items.length < total,
        counts,
      },
    };
  }

  const [headersRes, itemsRes] = await Promise.all([
    pool.request().query(
      `SELECT
          pn.MaPhieuNhap,
          pn.ThoiDiemNhap,
          pn.TrangThaiDuyet,
          pn.MaNhaCungCap,
          ncc.TenNhaCungCap
       FROM dbo.PHIEUNHAPVATTU pn
       INNER JOIN dbo.NHACUNGCAP ncc ON pn.MaNhaCungCap = ncc.MaNhaCungCap
       ORDER BY pn.ThoiDiemNhap DESC`
    ),
    pool.request().query(
      `SELECT
          ct.MaPhieuNhap,
          ct.MaVatTu,
          vt.TenVatTu,
          vt.DonViTinh,
          ct.SoLuongNhap,
          ct.DonGiaNhap,
          ROUND(ct.SoLuongNhap * ct.DonGiaNhap, 0) AS ThanhTien
       FROM dbo.CHITIETPHIEUNHAP ct
       INNER JOIN dbo.VATTU vt ON ct.MaVatTu = vt.MaVatTu
       ORDER BY ct.MaPhieuNhap, ct.MaVatTu`
    ),
  ]);

  const itemsByImport = new Map();
  for (const item of itemsRes.recordset ?? []) {
    if (!itemsByImport.has(item.MaPhieuNhap)) {
      itemsByImport.set(item.MaPhieuNhap, []);
    }
    itemsByImport.get(item.MaPhieuNhap).push(item);
  }

  const imports = (headersRes.recordset ?? []).map((pn) => {
    const items = itemsByImport.get(pn.MaPhieuNhap) || [];
    const tongTienNhap = items.reduce((sum, it) => sum + Number(it.ThanhTien || 0), 0);
    return {
      ...pn,
      TongTienPhieuNhap: tongTienNhap,
      items,
    };
  });

  return {
    success: true,
    data: imports,
  };
}

export async function createImport(req, res, next) {
  try {
    const maPhieuNhap =
      toNullableString(req.body.maPhieuNhap ?? req.body.MaPhieuNhap) || generateCode('PN');
    const maNhaCungCap = req.body.maNhaCungCap ?? req.body.MaNhaCungCap;
    const rawItems = req.body.items ?? req.body.chiTietNhap ?? req.body.ChiTietNhapJson;

    let chiTietNhapJson = '';
    if (typeof rawItems === 'string') {
      chiTietNhapJson = rawItems;
    } else if (Array.isArray(rawItems)) {
      const normalized = rawItems.map((it) => ({
        MaVatTu: it.MaVatTu ?? it.maVatTu,
        SoLuongNhap: Number(it.SoLuongNhap ?? it.soLuongNhap),
        DonGiaNhap: Number(it.DonGiaNhap ?? it.donGiaNhap),
      }));
      chiTietNhapJson = JSON.stringify(normalized);
    }

    if (!maNhaCungCap || !chiTietNhapJson) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn nhà cung cấp và danh sách vật tư nhập kho.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaPhieuNhap', sql.VarChar(20), maPhieuNhap)
      .input('MaNhaCungCap', sql.VarChar(20), maNhaCungCap)
      .input('ChiTietNhapJson', sql.NVarChar(sql.MAX), chiTietNhapJson)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_TaoPhieuNhapVatTu');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function approveImport(req, res, next) {
  try {
    const { maPhieuNhap } = req.params;
    const pool = await getPool();

    const result = await pool
      .request()
      .input('MaPhieuNhap', sql.VarChar(20), maPhieuNhap)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_DuyetPhieuNhapVatTu');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function cancelImport(req, res, next) {
  try {
    const { maPhieuNhap } = req.params;
    const pool = await getPool();

    const result = await pool
      .request()
      .input('MaPhieuNhap', sql.VarChar(20), maPhieuNhap)
      .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_HuyPhieuNhapVatTu');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
