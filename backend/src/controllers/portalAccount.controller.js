import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { getOrLoadPortalCache } from '../services/portalCache.service.js';
import { generateCode, nowHueSqlDate, parseStrictSqlDate, toNullableString } from '../utils/helpers.js';
import { sendB2BStatementCsv } from '../utils/reportExport.js';

const customerMatch = 'k.MaKhachHang = @Khach AND k.SoDienThoai = @Phone';
const contractAccess = `(
  EXISTS (SELECT 1 FROM dbo.KHACHHANG k WHERE ${customerMatch} AND k.MaKhachHang = h.MaKhachHang)
  OR EXISTS (SELECT 1 FROM dbo.DAIDIENB2B d
    JOIN OPENJSON(@Representatives) WITH (MaDaiDien VARCHAR(20), MaHopDong VARCHAR(20)) r
      ON r.MaDaiDien = d.MaDaiDien AND r.MaHopDong = d.MaHopDong
    WHERE d.MaHopDong = h.MaHopDong AND d.SoDienThoai = @Phone AND d.TrangThai = N'Đang hoạt động')
)`;

async function accountRequest(req) {
  const pool = await getPool();
  const { MaKhachHang, SoDienThoai, scopes, representatives } = req.customer;
  return pool.request()
    .input('Khach', sql.VarChar(20), scopes.includes('customer') ? MaKhachHang : null)
    .input('Phone', sql.VarChar(15), SoDienThoai)
    .input('Representatives', sql.NVarChar(sql.MAX), JSON.stringify(
      scopes.includes('b2b:representative') ? representatives ?? [] : []));
}

export function requireCustomerProfile(req, res, next) {
  if (req.customer.scopes.includes('customer') && req.customer.MaKhachHang) return next();
  return res.status(403).json({ success: false, message: 'Phiên này chỉ có quyền đại diện B2B.' });
}

const addressSelect = `SELECT a.* FROM dbo.SODIACHIKHACHHANG a
  JOIN dbo.KHACHHANG k ON k.MaKhachHang = a.MaKhachHang WHERE ${customerMatch}
  ORDER BY a.LaMacDinh DESC, a.NgayTao DESC, a.MaDiaChi`;

export async function getBookingAssist(req, res, next) {
  res.set('Cache-Control', 'no-store');
  try {
    const result = await (await accountRequest(req)).query(`
      SELECT TOP (1) a.MaDiaChi, a.MaKhachHang, a.NhanDiaChi, a.DiaChiChiTiet,
             a.GhiChuDiaChi, a.LaMacDinh, a.NgayTao
      FROM dbo.SODIACHIKHACHHANG a
      JOIN dbo.KHACHHANG k ON k.MaKhachHang = a.MaKhachHang
      WHERE ${customerMatch}
      ORDER BY a.LaMacDinh DESC, a.NgayTao DESC, a.MaDiaChi;

      SELECT TOP (4) dv.MaDichVu, dv.TenDichVu, dv.NhomDichVu, dv.DonViTinh, COUNT(*) AS SoLanDat
      FROM dbo.DONGIATSAY o
      JOIN dbo.KHACHHANG k ON k.MaKhachHang = o.MaKhachHang
      JOIN dbo.CHITIETDONGIAT c ON c.MaDonGiat = o.MaDonGiat
      JOIN dbo.vw_DichVu dv ON dv.MaDichVu = c.MaDichVu
      WHERE ${customerMatch} AND dv.TrangThaiApDung = N'Đang áp dụng'
      GROUP BY dv.MaDichVu, dv.TenDichVu, dv.NhomDichVu, dv.DonViTinh
      ORDER BY COUNT(*) DESC, dv.MaDichVu;

      SELECT b.MaDatLich, b.HoTenKhach, b.DiaChiLayDo, b.ThoiGianHenLay,
             b.NhomDichVuDuKien, b.TrangThaiDatLich, b.ThoiDiemTao
      FROM dbo.DATLICHONLINE b
      JOIN dbo.KHACHHANG k ON k.SoDienThoai = b.SoDienThoai
      WHERE ${customerMatch} AND b.TrangThaiDatLich IN (N'Chờ xác nhận', N'Đã xác nhận')
      ORDER BY b.ThoiGianHenLay ASC, b.MaDatLich;`);
    const [[defaultAddress], frequentServices, openBookings] = result.recordsets;
    return res.json({
      success: true,
      data: { defaultAddress: defaultAddress ?? null, frequentServices, openBookings },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getCustomerPortalMe(req, res, next) {
  res.set('Cache-Control', 'no-store');
  try {
    const result = await (await accountRequest(req)).query(`
      SELECT k.MaKhachHang, k.HoTen, k.SoDienThoai, k.DiaChi, k.LoaiKhachHang, k.DiemTichLuy,
             CAST((k.DiemTichLuy / 100) * 1000.0 AS DECIMAL(14,0)) AS GiaTriDoiToiDa
      FROM dbo.KHACHHANG k WHERE ${customerMatch};
      ${addressSelect};
      SELECT TOP (50) b.MaDatLich, b.HoTenKhach, b.DiaChiLayDo, b.ThoiGianHenLay, b.NhomDichVuDuKien,
             b.TrangThaiDatLich, b.ThoiDiemTao, b.NguoiHuy, b.LyDoHuy, d.MaTraCuu
      FROM dbo.DATLICHONLINE b
      JOIN dbo.KHACHHANG k ON k.SoDienThoai = b.SoDienThoai
      LEFT JOIN dbo.DONGIATSAY d ON d.MaDonGiat = b.MaDonGiat AND d.MaKhachHang = k.MaKhachHang
         AND b.TrangThaiDatLich = N'Đã xác nhận'
      WHERE ${customerMatch} ORDER BY b.ThoiDiemTao DESC, b.MaDatLich;
      SELECT TOP (30) o.MaDonGiat, o.MaTraCuu, o.ThoiDiemTao, o.ThoiGianHenTra, o.ThoiDiemTraDo,
             o.TrangThaiDon, o.TrangThaiThanhToan, o.PhuongThucThanhToan, o.TongTienDichVu,
             o.TongPhiGiaoNhan, o.TongTienThanhToan, q.MocCanhBao, q.SoNgayLuuTiem,
             (SELECT c.MaDichVu, c.SoLuong, dv.TenDichVu, dv.NhomDichVu, dv.DonViTinh
              FROM dbo.CHITIETDONGIAT c JOIN dbo.vw_DichVu dv ON dv.MaDichVu = c.MaDichVu
              WHERE c.MaDonGiat = o.MaDonGiat ORDER BY c.MaDichVu FOR JSON PATH) AS ServicesJson
      FROM dbo.vw_DonGiatSay_TongHop o JOIN dbo.KHACHHANG k ON k.MaKhachHang = o.MaKhachHang
      LEFT JOIN dbo.vw_DonGiatQuaHan_3Lop q ON q.MaDonGiat = o.MaDonGiat
      WHERE ${customerMatch} ORDER BY o.ThoiDiemTao DESC, o.MaDonGiat;
      SELECT h.MaHopDong, h.SoHopDong, h.TenDonVi, h.TrangThaiHopDong, h.NgayBatDau, h.NgayKetThuc,
             h.TongCongNoHienTai, h.HanMucCongNo
      FROM dbo.vw_HopDongB2B_CongNo h WHERE ${contractAccess};
      SELECT TOP (100) b.MaBangKe, b.MaHopDong, b.TenDonVi, b.TuNgay, b.DenNgay, b.HanThanhToan,
             b.TongPhaiThu, b.ConNo, b.TrangThaiThanhToan
      FROM dbo.vw_BangKeCongNoB2B b JOIN dbo.HOPDONGB2B h ON h.MaHopDong = b.MaHopDong
      WHERE ${contractAccess} ORDER BY b.DenNgay DESC, b.MaBangKe;`);
    const [[profile], addresses, bookings, orderRows, contracts, statementsSummary] = result.recordsets;
    const orders = orderRows.map(({ ServicesJson, ...order }) => ({ ...order, services: JSON.parse(ServicesJson || '[]') }));
    return res.json({ success: true, data: {
      profile: profile ?? null, addresses, bookings, orders,
      b2b: contracts.length ? {
        contracts, currentDebt: contracts.reduce((sum, c) => sum + Number(c.TongCongNoHienTai), 0), statementsSummary,
      } : null,
    } });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getPortalB2BStatement(req, res, next) {
  res.set('Cache-Control', 'no-store');
  try {
    const result = await (await accountRequest(req)).input('BangKe', sql.VarChar(20), req.params.maBangKe).query(`
      SELECT b.MaBangKe, b.MaHopDong, b.SoHopDong, b.TenDonVi, b.TuNgay, b.DenNgay, b.HanThanhToan,
        b.SoDonTrongKy, b.TongTienDichVu, b.TongPhiGiaoNhan, b.TongPhaiThu, b.DaThanhToan, b.ConNo,
        b.TrangThaiThanhToan, b.PhuongThucThanhToan, b.ThoiDiemThanhToan,
        (SELECT o.MaDonGiat, o.ThoiDiemTao, o.TongTienDichVu, o.TongPhiGiaoNhan, o.TongTienThanhToan
         FROM dbo.vw_DonGiatSay_TongHop o WHERE o.MaBangKe = b.MaBangKe AND o.MaHopDong = b.MaHopDong
         ORDER BY o.ThoiDiemTao, o.MaDonGiat FOR JSON PATH) AS OrdersJson
      FROM dbo.vw_BangKeCongNoB2B b JOIN dbo.HOPDONGB2B h ON h.MaHopDong = b.MaHopDong
      WHERE b.MaBangKe = @BangKe AND ${contractAccess};`);
    if (!result.recordset.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bảng kê B2B.' });
    }
    const { OrdersJson, ...statement } = result.recordset[0];
    return res.json({ success: true, data: { statement, orders: JSON.parse(OrdersJson || '[]') } });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function exportPortalB2BStatementCsv(req, res, next) {
  res.set('Cache-Control', 'no-store');
  try {
    const { maBangKe } = req.params;
    const notFound = () => res.status(404).json({ success: false, message: 'Không tìm thấy bảng kê B2B.' });
    if (maBangKe.length > 20) return notFound();

    const result = await (await accountRequest(req)).input('BangKe', sql.VarChar(20), maBangKe).query(`
      IF EXISTS (
        SELECT 1 FROM dbo.vw_BangKeCongNoB2B b JOIN dbo.HOPDONGB2B h ON h.MaHopDong = b.MaHopDong
        WHERE b.MaBangKe = @BangKe AND ${contractAccess}
      ) EXEC dbo.sp_XuatChiTietBangKeB2B @MaBangKe = @BangKe;`);
    if (!result.recordset) return notFound();
    return sendB2BStatementCsv(res, result.recordset);
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateCustomerProfile(req, res, next) {
  try {
    const name = toNullableString(req.body.hoTen);
    if (!name || name.length > 100) return res.status(400).json({ success: false, message: 'Họ tên không hợp lệ.' });
    const result = await (await accountRequest(req)).input('HoTen', sql.NVarChar(100), name).query(`
      UPDATE k SET HoTen = @HoTen OUTPUT inserted.MaKhachHang, inserted.HoTen, inserted.SoDienThoai
      FROM dbo.KHACHHANG k WHERE ${customerMatch};`);
    if (!result.recordset.length) return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ.' });
    return res.json({ success: true, data: result.recordset[0] });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listCustomerAddresses(req, res, next) {
  try {
    const result = await (await accountRequest(req)).query(addressSelect);
    return res.json({ success: true, data: result.recordset });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function saveCustomerAddress(req, res, next) {
  try {
    const create = req.method === 'POST';
    const remove = req.method === 'DELETE';
    const body = req.body ?? {};
    const label = toNullableString(body.nhanDiaChi);
    const address = toNullableString(body.diaChiChiTiet);
    const note = toNullableString(body.ghiChuDiaChi);
    if (!remove && ((create && (!label || !address))
        || (body.nhanDiaChi !== undefined && !label) || (body.diaChiChiTiet !== undefined && !address)
        || label?.length > 50 || address?.length > 255 || note?.length > 255
        || (address && !/(?:^|[\s,])Huế(?:\s|[,.]|$)/iu.test(address))
        || (body.laMacDinh !== undefined && typeof body.laMacDinh !== 'boolean'))) {
      return res.status(400).json({ success: false, message: 'Thông tin địa chỉ tại Huế không hợp lệ.' });
    }
    const pool = await getPool();
    const result = await pool.request()
      .input('MaKhachHang', sql.VarChar(20), req.customer.MaKhachHang)
      .input('SoDienThoai', sql.VarChar(15), req.customer.SoDienThoai)
      .input('MaDiaChi', sql.VarChar(20), create ? generateCode('DC') : req.params.maDiaChi)
      .input('ThaoTac', sql.Char(1), remove ? 'D' : create ? 'I' : 'U')
      .input('Nhan', sql.NVarChar(50), remove ? null : label)
      .input('DiaChi', sql.NVarChar(255), remove ? null : address)
      .input('GhiChu', sql.NVarChar(255), remove ? null : note)
      .input('CoGhiChu', sql.Bit, !remove && Object.hasOwn(body, 'ghiChuDiaChi'))
      .input('MacDinh', sql.Bit, remove ? null : body.laMacDinh ?? null)
      .execute('dbo.sp_LuuSoDiaChiKhachHang');
    if (remove) return res.status(204).end();
    return res.status(create ? 201 : 200).json({ success: true, data: result.recordset[0] });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function cancelCustomerBooking(req, res, next) {
  try {
    const reason = toNullableString(req.body?.lyDoHuy);
    if (reason?.length > 255) return res.status(400).json({ success: false, message: 'Lý do hủy quá dài.' });
    const pool = await getPool();
    const result = await pool.request()
      .input('MaDatLich', sql.VarChar(20), req.params.maDatLich)
      .input('SoDienThoai', sql.VarChar(15), req.customer.SoDienThoai)
      .input('MaKhachHang', sql.VarChar(20), req.customer.MaKhachHang)
      .input('LyDoHuy', sql.NVarChar(255), reason)
      .execute('dbo.sp_HuyDatLichOnlineKhachHang');
    return res.json({ success: true, data: result.recordset[0] });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listPublicSecondhand(req, res, next) {
  try {
    const status = req.query.status === '' ? null : req.query.status ?? null;
    const search = toNullableString(req.query.search);
    if ((status && !['Đang bán', 'Đã bán'].includes(status)) || search?.length > 150) {
      return res.status(400).json({ success: false, message: 'Bộ lọc lô thanh lý không hợp lệ.' });
    }
    const data = await getOrLoadPortalCache(`2hand:${status || ''}:${search || ''}`, 60_000, async () => {
      const pool = await getPool();
      const result = await pool.request()
        .input('Status', sql.NVarChar(20), status).input('Search', sql.NVarChar(150), search)
        .query(`SELECT TOP (100) * FROM dbo.vw_Ke2HandCongKhai
          WHERE (@Status IS NULL OR TrangThaiKe2Hand = @Status)
            AND (@Search IS NULL OR CHARINDEX(@Search, TieuDeCongKhai) > 0 OR CHARINDEX(@Search, MoTaCongKhai) > 0)
          ORDER BY ThoiDiemXuLy DESC, MaThanhLy`);
      return result.recordset;
    }, { forceRefresh: req.query.refresh === '1' });
    res.set('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=30');
    return res.json({ success: true, data });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function requestPortalDelivery(req, res, next) {
  try {
    const token = String(req.params.maTraCuu || '').trim().toUpperCase();
    const address = toNullableString(req.body.diaChiLayGiao ?? req.body.diaChi);
    const phone = toNullableString(req.body.soDienThoaiNhan ?? req.body.soDienThoai);
    const time = parseStrictSqlDate(req.body.thoiGianHen);
    if (!/^[A-Z0-9]{8,32}$/.test(token) || !address || address.length > 255 || !/^0\d{8,10}$/.test(phone)
        || !time.valid || (time.provided && time.value < nowHueSqlDate())) {
      return res.status(400).json({ success: false, message: 'Thông tin hẹn giao trả không hợp lệ.' });
    }
    const pool = await getPool();
    const result = await pool.request()
      .input('MaTraCuu', sql.VarChar(32), token).input('MaYeuCau', sql.VarChar(20), generateCode('YC'))
      .input('DiaChi', sql.NVarChar(255), address).input('SoDienThoai', sql.VarChar(15), phone)
      .input('ThoiGianHen', sql.DateTime2(0), time.value ?? nowHueSqlDate(2 * 60 * 60 * 1000))
      .execute('dbo.sp_YeuCauGiaoTraPortal');
    return res.status(201).json({ success: true, data: result.recordset[0] });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
