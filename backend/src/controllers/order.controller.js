import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { generateCode, toNullableString, toSqlDate } from '../utils/helpers.js';

export async function listOrders(req, res, next) {
  try {
    const { trangThaiDon, trangThaiThanhToan, search } = req.query;
    const pool = await getPool();
    const request = pool.request();

    const conditions = [];
    if (trangThaiDon) {
      request.input('TrangThaiDon', sql.NVarChar(30), trangThaiDon);
      conditions.push('TrangThaiDon = @TrangThaiDon');
    }
    if (trangThaiThanhToan) {
      request.input('TrangThaiThanhToan', sql.NVarChar(30), trangThaiThanhToan);
      conditions.push('TrangThaiThanhToan = @TrangThaiThanhToan');
    }
    if (search && String(search).trim()) {
      request.input('Search', sql.NVarChar(120), `%${String(search).trim()}%`);
      conditions.push(
        '(MaDonGiat LIKE @Search OR TenKhachHang LIKE @Search OR SoDienThoaiKhach LIKE @Search)'
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await request.query(
      `SELECT * FROM dbo.vw_DonGiatSay_TongHop ${whereClause} ORDER BY ThoiDiemTao DESC`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function searchOrdersByPhone(req, res, next) {
  try {
    const sdt = String(req.query.sdt ?? '').trim();
    if (!sdt) {
      return res.json({ success: true, data: [] });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('TuKhoaSDT', sql.VarChar(15), sdt)
      .execute('dbo.sp_TraCuuDonTheoSDT');

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listOverdueOrders(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .query('SELECT * FROM dbo.vw_CanhBaoDoTonQuaHan ORDER BY SoNgayLuuTiem DESC');

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getOrderDetail(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const pool = await getPool();

    const [orderRes, itemsRes, deliveriesRes, incidentsRes] = await Promise.all([
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query('SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat'),
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query('SELECT * FROM dbo.vw_ChiTietDonGiat_ThanhTien WHERE MaDonGiat = @MaDonGiat'),
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query(
          'SELECT * FROM dbo.vw_LichGiaoNhanShipper WHERE MaDonGiat = @MaDonGiat ORDER BY ThoiDiemCapNhat DESC'
        ),
      pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query(
          'SELECT * FROM dbo.SUCOBOITHUONG WHERE MaDonGiat = @MaDonGiat ORDER BY ThoiDiemGhiNhan DESC'
        ),
    ]);

    const order = orderRes.recordset?.[0];
    if (!order) {
      return res.status(404).json({
        success: false,
        message: `Không tìm thấy đơn giặt ${maDonGiat}.`,
      });
    }

    return res.json({
      success: true,
      data: {
        order,
        items: itemsRes.recordset ?? [],
        deliveries: deliveriesRes.recordset ?? [],
        incidents: incidentsRes.recordset ?? [],
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createOrder(req, res, next) {
  try {
    const maDonGiat = toNullableString(req.body.maDonGiat ?? req.body.MaDonGiat) || generateCode('DG');
    const hoTenKhach = (req.body.hoTenKhach ?? req.body.HoTenKhach ?? '').trim();
    const soDienThoaiKhach = toNullableString(req.body.soDienThoaiKhach ?? req.body.SoDienThoaiKhach);
    const diaChiKhach = toNullableString(req.body.diaChiKhach ?? req.body.DiaChiKhach);
    const thoiGianHenTraRaw = req.body.thoiGianHenTra ?? req.body.ThoiGianHenTra;
    const thoiGianHenTra =
      toSqlDate(thoiGianHenTraRaw) || new Date(Date.now() + 24 * 60 * 60 * 1000);
    const ghiChuDon = toNullableString(req.body.ghiChuDon ?? req.body.GhiChuDon);

    const rawItems =
      req.body.chiTietDichVu ??
      req.body.items ??
      req.body.ChiTietDichVu ??
      req.body.ChiTietDichVuJson;

    let chiTietDichVuJson = '';
    if (typeof rawItems === 'string') {
      chiTietDichVuJson = rawItems;
    } else if (Array.isArray(rawItems)) {
      const normalized = rawItems.map((item) => ({
        MaDichVu: item.MaDichVu ?? item.maDichVu,
        SoLuong: Number(item.SoLuong ?? item.soLuong ?? 0),
      }));
      chiTietDichVuJson = JSON.stringify(normalized);
    }

    if (!hoTenKhach || !chiTietDichVuJson) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập họ tên khách hàng và chọn ít nhất một dịch vụ.',
      });
    }

    const pool = await getPool();
    const createRes = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('HoTenKhach', sql.NVarChar(100), hoTenKhach)
      .input('SoDienThoaiKhach', sql.VarChar(15), soDienThoaiKhach)
      .input('DiaChiKhach', sql.NVarChar(255), diaChiKhach)
      .input('ThoiGianHenTra', sql.DateTime2(0), thoiGianHenTra)
      .input('GhiChuDon', sql.NVarChar(500), ghiChuDon)
      .input('MaNhanVienLap', sql.VarChar(20), req.user.MaNhanVien)
      .input('ChiTietDichVuJson', sql.NVarChar(sql.MAX), chiTietDichVuJson)
      .execute('dbo.sp_TiepNhanDonGiat');

    let order = createRes.recordset?.[0] ?? null;

    const yc = req.body.yeuCauGiaoNhan ?? req.body.YeuCauGiaoNhan;
    if (yc && typeof yc === 'object') {
      const maYeuCau = toNullableString(yc.maYeuCauGiaoNhan ?? yc.MaYeuCauGiaoNhan) || generateCode('YC');
      const loaiLuot = yc.loaiLuot ?? yc.LoaiLuot ?? 'Giao trả tận nơi';
      const diaChiLayGiao = (yc.diaChiLayGiao ?? yc.DiaChiLayGiao ?? diaChiKhach ?? '').trim();
      const soDienThoaiNhan = (yc.soDienThoaiNhan ?? yc.SoDienThoaiNhan ?? soDienThoaiKhach ?? '').trim();
      const thoiGianHen = toSqlDate(yc.thoiGianHen ?? yc.ThoiGianHen) || thoiGianHenTra;
      const maNhanVienShipper = toNullableString(yc.maNhanVienShipper ?? yc.MaNhanVienShipper);
      const thuHoTienDon = Boolean(yc.thuHoTienDon ?? yc.ThuHoTienDon ?? false);
      const ghiChu = toNullableString(yc.ghiChu ?? yc.GhiChu);

      if (!diaChiLayGiao || !soDienThoaiNhan) {
        return res.status(400).json({
          success: false,
          message: 'Đã tạo đơn nhưng thiếu địa chỉ hoặc SĐT cho yêu cầu giao nhận.',
        });
      }

      await pool
        .request()
        .input('MaYeuCauGiaoNhan', sql.VarChar(20), maYeuCau)
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .input('LoaiLuot', sql.NVarChar(30), loaiLuot)
        .input('DiaChiLayGiao', sql.NVarChar(255), diaChiLayGiao)
        .input('SoDienThoaiNhan', sql.VarChar(15), soDienThoaiNhan)
        .input('ThoiGianHen', sql.DateTime2(0), thoiGianHen)
        .input('MaNhanVienShipper', sql.VarChar(20), maNhanVienShipper)
        .input('ThuHoTienDon', sql.Bit, thuHoTienDon ? 1 : 0)
        .input('GhiChu', sql.NVarChar(255), ghiChu)
        .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
        .execute('dbo.sp_TaoYeuCauGiaoNhan');

      const refreshed = await pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query('SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat');
      order = refreshed.recordset?.[0] ?? order;
    }

    return res.status(201).json({
      success: true,
      data: order,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateOrderWeight(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const maDichVu = req.body.maDichVu ?? req.body.MaDichVu;
    const soLuong = Number(req.body.soLuong ?? req.body.SoLuong);

    if (!maDichVu || Number.isNaN(soLuong)) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng cung cấp mã dịch vụ và khối lượng/số lượng hợp lệ.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('MaDichVu', sql.VarChar(20), maDichVu)
      .input('SoLuong', sql.Decimal(10, 2), soLuong)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatKhoiLuongSauGiat');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateOrderStatus(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const trangThaiMoi = req.body.trangThaiMoi ?? req.body.TrangThaiMoi;

    if (!trangThaiMoi) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn trạng thái mới cho đơn giặt.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('TrangThaiMoi', sql.NVarChar(30), trangThaiMoi)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_ChuyenTrangThaiDon');

    let order = result.recordset?.[0] ?? null;
    if (!order) {
      const check = await pool
        .request()
        .input('MaDonGiat', sql.VarChar(20), maDonGiat)
        .query('SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat');
      order = check.recordset?.[0] ?? null;
    }

    return res.json({
      success: true,
      data: order,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function payOrder(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const phuongThucThanhToan = req.body.phuongThucThanhToan ?? req.body.PhuongThucThanhToan;
    const maCaLamViec = req.body.maCaLamViec ?? req.body.MaCaLamViec;
    const traDoNgay = Boolean(req.body.traDoNgay ?? req.body.TraDoNgay ?? false);

    if (!phuongThucThanhToan || !maCaLamViec) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn phương thức thanh toán và ca làm việc đang mở.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('PhuongThucThanhToan', sql.NVarChar(30), phuongThucThanhToan)
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .input('TraDoNgay', sql.Bit, traDoNgay ? 1 : 0)
      .execute('dbo.sp_ThanhToanDonGiat');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
