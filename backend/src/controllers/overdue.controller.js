import { getPool, sql, withDbRoleContext } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import {
  generateCode,
  parseStrictNumber,
  parseStrictSqlDate,
  toNullableString,
} from '../utils/helpers.js';
import { getOrLoadReadCache, makeReadCacheKey } from '../services/readCache.service.js';
import { scanPublicSecondhandPii } from '../utils/piiGuard.js';

export async function listOverdueOrders(req, res, next) {
  try {
    const key = makeReadCacheKey('listOverdueOrders', req);
    const data = await getOrLoadReadCache(key, req, 60_000, async () => {
      const filter = String(req.query.filter || 'ALL').trim().toUpperCase();
      const rawLimit = req.query.limit;
      const parsedLimit = rawLimit !== undefined && rawLimit !== '' ? parseInt(rawLimit, 10) : 200;
      const limit = Number.isInteger(parsedLimit) ? Math.min(500, Math.max(1, parsedLimit)) : 200;

      const pool = await getPool();
      const conds = [];
      if (filter === 'ELIGIBLE') {
        conds.push('DuDieuKienXuLy = 1');
      } else if (filter === 'CLEARED') {
        conds.push('MaThanhLy IS NOT NULL');
      } else if (filter === 'ACTIVE') {
        conds.push('MaThanhLy IS NULL');
      } else if (filter === 'OVER365') {
        conds.push('SoNgayLuuTiem > 365 AND MaThanhLy IS NULL');
      }

      const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      const result = await pool
        .request()
        .input('Limit', sql.Int, limit)
        .query(
          `SELECT TOP (@Limit) *
           FROM dbo.vw_CanhBaoDoTonQuaHan
           ${whereSql}
           ORDER BY SoNgayLuuTiem DESC, ThoiDiemTao ASC`
        );
      return result.recordset ?? [];
    });
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listClearances(req, res, next) {
  try {
    const hinhThuc = toNullableString(req.query.hinhThuc);
    const pool = await getPool();
    const request = pool.request();
    const whereSql = hinhThuc ? 'WHERE tl.HinhThucXuLy = @HinhThuc' : '';
    if (hinhThuc) request.input('HinhThuc', sql.NVarChar(30), hinhThuc);

    const result = await request.query(
      `SELECT
          tl.*,
          kh.MaKhachHang,
          kh.HoTen AS TenKhachHangCu,
          kh.SoDienThoai AS SoDienThoaiKhachCu,
          dg.ThoiDiemTao AS ThoiDiemTaoDon,
          nv.HoTen AS TenChuTiem
       FROM dbo.THANHLYDOTON tl
       INNER JOIN dbo.DONGIATSAY dg ON dg.MaDonGiat = tl.MaDonGiat
       INNER JOIN dbo.KHACHHANG kh ON kh.MaKhachHang = dg.MaKhachHang
       INNER JOIN dbo.NHANVIEN nv ON nv.MaNhanVien = tl.MaChuTiem
       ${whereSql}
       ORDER BY tl.ThoiDiemXuLy DESC`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getOverdueOrderHistory(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const pool = await getPool();

    const [summaryRes, contactsRes, extensionsRes, clearanceRes] = await Promise.all([
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query('SELECT * FROM dbo.vw_CanhBaoDoTonQuaHan WHERE MaDonGiat = @MaDonGiat'),
      pool
        .request()
        .input('MaDonGiat', sql.NVarChar(100), maDonGiat)
        .query(
          `SELECT nk.MaNhatKy, nk.ThoiDiemThaoTac, nk.HanhDong, nk.DoiTuongTacDong, nk.ChiTietThayDoi,
                  nk.MaNhanVien, nv.HoTen AS TenNhanVien
           FROM dbo.NHATKYTHAOTAC nk
           INNER JOIN dbo.NHANVIEN nv ON nv.MaNhanVien = nk.MaNhanVien
           WHERE nk.HanhDong = N'LIEN_HE_QUA_HAN' AND nk.DoiTuongTacDong = @MaDonGiat
           ORDER BY nk.ThoiDiemThaoTac DESC`
        ),
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query(
          `SELECT gh.*, nv.HoTen AS TenNhanVien
           FROM dbo.vw_GiaHanLuuKho gh
           LEFT JOIN dbo.NHANVIEN nv ON nv.MaNhanVien = gh.MaNhanVien
           WHERE gh.MaDonGiat = @MaDonGiat
           ORDER BY gh.ThoiDiemTao DESC`
        ),
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query(
          `SELECT tl.*, nv.HoTen AS TenChuTiem
           FROM dbo.THANHLYDOTON tl
           INNER JOIN dbo.NHANVIEN nv ON nv.MaNhanVien = tl.MaChuTiem
           WHERE tl.MaDonGiat = @MaDonGiat`
        ),
    ]);

    if (!summaryRes.recordset?.length) {
      return res.status(404).json({
        success: false,
        code: 'OVERDUE_ORDER_NOT_FOUND',
        message: `Không tìm thấy hồ sơ đồ tồn quá hạn cho đơn ${maDonGiat}.`,
      });
    }

    return res.json({
      success: true,
      data: {
        summary: summaryRes.recordset[0],
        contacts: contactsRes.recordset ?? [],
        extensions: extensionsRes.recordset ?? [],
        clearance: clearanceRes.recordset?.[0] ?? null,
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function recordOverdueContact(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const kenhLienHe = toNullableString(req.body.kenhLienHe ?? req.body.KenhLienHe);
    const ketQuaLienHe = toNullableString(req.body.ketQuaLienHe ?? req.body.KetQuaLienHe);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);
    const parsedTime = parseStrictSqlDate(req.body.thoiDiemLienHe ?? req.body.ThoiDiemLienHe);

    if (!kenhLienHe || !ketQuaLienHe) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập kênh liên hệ và kết quả liên hệ nhắc khách.',
      });
    }
    if (!parsedTime.valid) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_DATE',
        field: 'thoiDiemLienHe',
        message: 'Thời điểm liên hệ không đúng định dạng ngày giờ hợp lệ.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('KenhLienHe', sql.NVarChar(30), kenhLienHe)
      .input('KetQuaLienHe', sql.NVarChar(100), ketQuaLienHe)
      .input('GhiChu', sql.NVarChar(500), ghiChu)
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
    const { maDonGiat } = req.params;
    const maGiaHan = toNullableString(req.body.maGiaHan ?? req.body.MaGiaHan) || generateCode('GH');
    const tuNgay = toNullableString(req.body.tuNgay ?? req.body.TuNgay);
    const denNgay = toNullableString(req.body.denNgay ?? req.body.DenNgay);
    const rawPhi = req.body.phiLuuKho ?? req.body.PhiLuuKho;
    const phiParsed =
      rawPhi === undefined || rawPhi === null || rawPhi === ''
        ? { valid: true, value: null }
        : parseStrictNumber(rawPhi);
    const phuongThucThanhToan = toNullableString(
      req.body.phuongThucThanhToan ?? req.body.PhuongThucThanhToan
    );
    const trangThaiThanhToan =
      toNullableString(req.body.trangThaiThanhToan ?? req.body.TrangThaiThanhToan) ||
      'Đã thanh toán';
    const kenhYeuCau =
      toNullableString(req.body.kenhYeuCau ?? req.body.KenhYeuCau) || 'Tại quầy';
    const maCaLamViec = toNullableString(req.body.maCaLamViec ?? req.body.MaCaLamViec);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!tuNgay || !denNgay || !dateRegex.test(tuNgay) || !dateRegex.test(denNgay)) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập ngày bắt đầu và ngày kết thúc gia hạn hợp lệ (YYYY-MM-DD).',
      });
    }
    if (!phiParsed.valid || (phiParsed.value !== null && phiParsed.value < 0)) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        field: 'phiLuuKho',
        message: 'Phí lưu kho phải là số không âm.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaGiaHan', sql.VarChar(20), maGiaHan)
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('TuNgay', sql.Date, tuNgay)
      .input('DenNgay', sql.Date, denNgay)
      .input('PhiLuuKho', sql.Decimal(12, 0), phiParsed.value)
      .input('PhuongThucThanhToan', sql.NVarChar(30), phuongThucThanhToan)
      .input('TrangThaiThanhToan', sql.NVarChar(30), trangThaiThanhToan)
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

export async function payStorageExtension(req, res, next) {
  try {
    const { maGiaHan } = req.params;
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
      .input('MaGiaHan', sql.VarChar(20), maGiaHan)
      .input('PhuongThucThanhToan', sql.NVarChar(30), phuongThucThanhToan)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('GhiChu', sql.NVarChar(300), ghiChu)
      .execute('dbo.sp_XacNhanThanhToanGiaHanLuuKho');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

async function getSecondhandOwnerContext(db, maDonGiat, lock = false) {
  const result = await db.request()
    .input('MaDonGiat', sql.VarChar(20), maDonGiat)
    .query(`
      SELECT k.HoTen, k.SoDienThoai, k.DiaChi, d.MaTraCuu
      FROM dbo.DONGIATSAY d ${lock ? 'WITH (UPDLOCK, HOLDLOCK)' : ''}
      JOIN dbo.KHACHHANG k ${lock ? 'WITH (HOLDLOCK)' : ''} ON k.MaKhachHang = d.MaKhachHang
      WHERE d.MaDonGiat = @MaDonGiat;
    `);
  return result.recordset[0];
}

export async function checkSecondhandPii(req, res, next) {
  try {
    const { maDonGiat, tieuDeCongKhai, moTaCongKhai, tinhTrangDo, giaNiemYet } = req.body ?? {};
    const fields = { tieuDeCongKhai, moTaCongKhai, tinhTrangDo };
    const orderCode = typeof maDonGiat === 'string' ? maDonGiat.trim() : '';
    const price = parseStrictNumber(giaNiemYet);
    if ((maDonGiat != null && (!orderCode || orderCode.length > 20))
        || Object.values(fields).some((value) => value != null && typeof value !== 'string')
        || (price.provided && (!Number.isInteger(price.value) || price.value < 0 || price.value > 999999999999))) {
      return res.status(400).json({ success: false, message: 'Thông tin kiểm tra Kệ 2hand không hợp lệ.' });
    }
    const ownerContext = orderCode ? await withDbRoleContext(
      { role: req.user.VaiTro, maNhanVien: req.user.MaNhanVien },
      (db) => getSecondhandOwnerContext(db, orderCode),
    ) : null;
    if (orderCode && !ownerContext) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn giặt sấy.' });
    }
    const data = scanPublicSecondhandPii({ ...fields, ownerContext });
    data.publicPreview.GiaNiemYet = price.provided ? price.value : null;
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function clearOverdueOrder(req, res, next) {
  try {
    const maDonGiat = req.params.maDonGiat.trim();
    const { hinhThucXuLy, moTaDoTon, giaNiemYet, tieuDeCongKhai, moTaCongKhai, tinhTrangDo, ghiChu } = req.body ?? {};
    const listed = hinhThucXuLy === 'Bán thanh lý';
    const title = toNullableString(tieuDeCongKhai);
    const condition = toNullableString(tinhTrangDo);
    const description = toNullableString(moTaCongKhai);
    const internal = toNullableString(moTaDoTon);
    const price = parseStrictNumber(giaNiemYet);
    if (!maDonGiat || maDonGiat.length > 20 || !['Bán thanh lý', 'Từ thiện', 'Tiêu hủy'].includes(hinhThucXuLy)
        || !internal || internal.length > 200 || (listed && (!title || title.length > 150
        || !condition || condition.length > 100 || description?.length > 255 || !Number.isInteger(price.value) || price.value < 1 || price.value > 999999999999))) {
      return res.status(400).json({ success: false, message: 'Thông tin lô thanh lý không hợp lệ.' });
    }
    const outcome = await withDbRoleContext(
      { role: req.user.VaiTro, maNhanVien: req.user.MaNhanVien },
      async (db) => {
        if (listed) {
          const ownerContext = await getSecondhandOwnerContext(db, maDonGiat, true);
          if (!ownerContext) return { missing: true };
          const scan = scanPublicSecondhandPii({
            tieuDeCongKhai: title, moTaCongKhai: description, tinhTrangDo: condition, ownerContext,
          });
          if (!scan.safe) return { violations: scan.violations };
        }
        const result = await db.request()
          .input('MaThanhLy', sql.VarChar(20), generateCode('TL'))
          .input('MaDonGiat', sql.VarChar(20), maDonGiat)
          .input('HinhThucXuLy', sql.NVarChar(30), hinhThucXuLy)
          .input('MoTaDoTon', sql.NVarChar(200), internal)
          .input('GiaNiemYet', sql.Decimal(12, 0), listed ? price.value : null)
          .input('TieuDeCongKhai', sql.NVarChar(150), listed ? title : null)
          .input('MoTaCongKhai', sql.NVarChar(255), listed ? description : null)
          .input('TinhTrangDo', sql.NVarChar(100), listed ? condition : null)
          .input('MaChuTiem', sql.VarChar(20), req.user.MaNhanVien)
          .input('GhiChu', sql.NVarChar(300), toNullableString(ghiChu))
          .execute('dbo.sp_XuLyThanhLyDoTon');
        return { clearance: result.recordset[0] };
      },
    );
    if (outcome.missing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn giặt sấy.' });
    }
    if (outcome.violations) {
      return res.status(400).json({
        success: false,
        code: 'PII_LEAK_BLOCKED',
        message: 'Nội dung niêm yết Kệ 2hand chứa thông tin cá nhân (PII). Vui lòng xóa SĐT/email/tên khách trước khi công khai.',
        data: { violations: outcome.violations },
      });
    }
    return res.status(201).json({ success: true, data: outcome.clearance });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function sellClearance(req, res, next) {
  try {
    const { phuongThucThanhToan, maCaLamViec, giaThanhLy } = req.body;
    const price = parseStrictNumber(giaThanhLy);
    if ((price.provided && (!Number.isInteger(price.value) || price.value < 1 || price.value > 999999999999)) || !['Tiền mặt', 'Chuyển khoản'].includes(phuongThucThanhToan)
        || (phuongThucThanhToan === 'Tiền mặt' && !maCaLamViec)) {
      return res.status(400).json({ success: false, message: 'Thông tin chốt bán không hợp lệ.' });
    }
    const pool = await getPool();
    const result = await pool.request()
      .input('MaThanhLy', sql.VarChar(20), req.params.maThanhLy)
      .input('MaNhanVien', sql.VarChar(20), req.user.MaNhanVien)
      .input('PhuongThucThanhToan', sql.NVarChar(30), phuongThucThanhToan)
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec ?? null)
      .input('GiaThanhLy', sql.Decimal(12, 0), price.provided ? price.value : null)
      .execute('dbo.sp_ChotBanKe2Hand');
    return res.json({ success: true, data: result.recordset[0] });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function withdrawClearance(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('MaThanhLy', sql.VarChar(20), req.params.maThanhLy)
      .input('MaNhanVien', sql.VarChar(20), req.user.MaNhanVien)
      .input('HinhThucXuLy', sql.NVarChar(30), req.body.hinhThucXuLy ?? null)
      .execute('dbo.sp_GoNiemYetKe2Hand');
    return res.json({ success: true, data: result.recordset[0] });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
