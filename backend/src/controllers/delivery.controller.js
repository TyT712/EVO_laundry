import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { generateCode, toNullableString, toSqlDate } from '../utils/helpers.js';

export async function listDeliveries(req, res, next) {
  try {
    const pool = await getPool();
    const request = pool.request();
    const pendingCod = req.query.pendingCod === '1';

    const whereClauses = [];
    if (req.user.VaiTro === 'Nhân viên giao hàng') {
      request.input('MaNV', sql.VarChar(20), req.user.MaNhanVien);
      whereClauses.push('(MaNhanVienGiaoHang = @MaNV OR MaNhanVienGiaoHang IS NULL)');
    }
    if (pendingCod) {
      whereClauses.push(
        "TrangThaiGiaoNhan = N'Giao thành công' AND TrangThaiThanhToan = N'Chưa thanh toán' AND SoTienCanThuHo > 0"
      );
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')} ` : '';
    const queryText = `SELECT * FROM dbo.vw_LichGiaoNhanShipper ${whereSql}ORDER BY ThoiDiemCapNhat DESC`;

    const result = await request.query(queryText);
    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function listShippers(req, res, next) {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT MaNhanVien, HoTen, SoDienThoai
       FROM dbo.NHANVIEN
       WHERE VaiTro = N'Nhân viên giao hàng' AND TrangThaiLamViec = N'Đang làm việc'
       ORDER BY MaNhanVien`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createDelivery(req, res, next) {
  try {
    const maYeuCauGiaoNhan =
      toNullableString(req.body.maYeuCauGiaoNhan ?? req.body.MaYeuCauGiaoNhan) || generateCode('YC');
    const maDonGiat = req.body.maDonGiat ?? req.body.MaDonGiat;
    const loaiLuot = req.body.loaiLuot ?? req.body.LoaiLuot;
    const diaChiLayGiao = (req.body.diaChiLayGiao ?? req.body.DiaChiLayGiao ?? '').trim();
    const soDienThoaiNhan = (req.body.soDienThoaiNhan ?? req.body.SoDienThoaiNhan ?? '').trim();
    const thoiGianHen =
      toSqlDate(req.body.thoiGianHen ?? req.body.ThoiGianHen) || new Date(Date.now() + 2 * 60 * 60 * 1000);
    const maNhanVienShipper = toNullableString(
      req.body.maNhanVienShipper ?? req.body.MaNhanVienShipper
    );
    const thuHoTienDon = Boolean(req.body.thuHoTienDon ?? req.body.ThuHoTienDon ?? false);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    if (!maDonGiat || !loaiLuot || !diaChiLayGiao || !soDienThoaiNhan) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ mã đơn giặt, loại lượt, địa chỉ và SĐT nhận.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaYeuCauGiaoNhan', sql.VarChar(20), maYeuCauGiaoNhan)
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

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateDeliveryStatus(req, res, next) {
  try {
    const { maYeuCau } = req.params;
    const trangThaiMoi = req.body.trangThaiMoi ?? req.body.TrangThaiMoi;
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);
    const maNhanVienShipper = toNullableString(
      req.body.maNhanVienShipper ?? req.body.MaNhanVienShipper
    );

    if (!trangThaiMoi) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn trạng thái giao nhận mới.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaYeuCauGiaoNhan', sql.VarChar(20), maYeuCau)
      .input('TrangThaiMoi', sql.NVarChar(40), trangThaiMoi)
      .input('GhiChu', sql.NVarChar(255), ghiChu)
      .input('MaNhanVienShipper', sql.VarChar(20), maNhanVienShipper)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatTrangThaiGiaoNhan');

    let delivery = result.recordset?.[0] ?? null;
    if (!delivery) {
      const check = await pool
        .request()
        .input('MaYeuCauGiaoNhan', sql.VarChar(20), maYeuCau)
        .query('SELECT * FROM dbo.vw_LichGiaoNhanShipper WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan');
      delivery = check.recordset?.[0] ?? null;
    }

    return res.json({
      success: true,
      data: delivery,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function settleDeliveryCod(req, res, next) {
  try {
    const { maYeuCau } = req.params;
    const maCaLamViec = toNullableString(req.body.maCaLamViec ?? req.body.MaCaLamViec);
    const phuongThucThanhToan =
      toNullableString(req.body.phuongThucThanhToan ?? req.body.PhuongThucThanhToan) || 'Tiền mặt';

    if (!maCaLamViec) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn ca làm việc đang mở để quy tiền thu hộ COD.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaYeuCauGiaoNhan', sql.VarChar(20), maYeuCau)
      .input('MaCaLamViec', sql.VarChar(20), maCaLamViec)
      .input('PhuongThucThanhToan', sql.NVarChar(30), phuongThucThanhToan)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_QuyTienThuHoVaoCa');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
