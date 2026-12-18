import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { generateCode, toNullableString } from '../utils/helpers.js';

export async function listCustomers(req, res, next) {
  try {
    const {
      paged,
      page: rawPage,
      limit: rawLimit,
      filter: rawFilter,
      search,
    } = req.query;
    const pool = await getPool();

    if (paged === '1') {
      const page = Math.max(1, parseInt(rawPage, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(rawLimit, 10) || 25));
      const offset = (page - 1) * limit;
      const filter = String(rawFilter ?? 'ALL').trim().toUpperCase();
      const trimmedSearch = search ? String(search).trim() : '';

      const conditions = [];
      const bindings = [];

      if (filter === 'PHONE') {
        conditions.push('kh.SoDienThoai IS NOT NULL');
      } else if (filter === 'WALKIN') {
        conditions.push('kh.SoDienThoai IS NULL');
      } else if (filter === 'LOYAL') {
        conditions.push('ISNULL(dk.SoDonDaGui, 0) >= 25');
      }

      if (trimmedSearch) {
        bindings.push(['Search', sql.NVarChar(150), `%${trimmedSearch}%`]);
        conditions.push(
          '(kh.MaKhachHang LIKE @Search OR kh.HoTen LIKE @Search OR kh.SoDienThoai LIKE @Search OR kh.DiaChi LIKE @Search OR kh.GhiChu LIKE @Search)'
        );
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const bindParams = (reqObj) => {
        for (const [name, type, value] of bindings) {
          reqObj.input(name, type, value);
        }
        return reqObj;
      };

      const statsRes = await pool.request().query(
        `WITH DonKhach AS (
            SELECT
                dg.MaKhachHang,
                COUNT(*) AS SoDonDaGui
            FROM dbo.vw_DonGiatSay_Nguon dg
            GROUP BY dg.MaKhachHang
         )
         SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN kh.SoDienThoai IS NOT NULL THEN 1 ELSE 0 END) AS withPhone,
            SUM(CASE WHEN kh.SoDienThoai IS NULL THEN 1 ELSE 0 END) AS walkIn,
            SUM(CASE WHEN ISNULL(dk.SoDonDaGui, 0) >= 25 THEN 1 ELSE 0 END) AS loyal
         FROM dbo.KHACHHANG kh
         LEFT JOIN DonKhach dk ON kh.MaKhachHang = dk.MaKhachHang`
      );
      const s = statsRes.recordset?.[0] ?? {};
      const stats = {
        total: Number(s.total ?? 0),
        withPhone: Number(s.withPhone ?? 0),
        walkIn: Number(s.walkIn ?? 0),
        loyal: Number(s.loyal ?? 0),
      };

      let total = stats.total;
      if (conditions.length > 0) {
        const totalRes = await bindParams(pool.request()).query(
          `WITH DonKhach AS (
              SELECT
                  dg.MaKhachHang,
                  COUNT(*) AS SoDonDaGui
              FROM dbo.vw_DonGiatSay_Nguon dg
              GROUP BY dg.MaKhachHang
           )
           SELECT COUNT(*) AS TotalFiltered
           FROM dbo.KHACHHANG kh
           LEFT JOIN DonKhach dk ON kh.MaKhachHang = dk.MaKhachHang
           ${whereClause}`
        );
        total = Number(totalRes.recordset?.[0]?.TotalFiltered ?? 0);
      }

      let items = [];
      if (total > 0 && offset < total) {
        const itemsReq = bindParams(pool.request())
          .input('Offset', sql.Int, offset)
          .input('Limit', sql.Int, limit);

        const itemsRes = await itemsReq.query(
          `WITH DonKhach AS (
              SELECT
                  dg.MaKhachHang,
                  COUNT(*) AS SoDonDaGui,
                  MAX(dg.ThoiDiemTao) AS LanGuiGanNhat
              FROM dbo.vw_DonGiatSay_Nguon dg
              GROUP BY dg.MaKhachHang
           ),
           PagedKeys AS (
              SELECT
                  kh.MaKhachHang,
                  ISNULL(dk.SoDonDaGui, 0) AS SoDonDaGui,
                  dk.LanGuiGanNhat
              FROM dbo.KHACHHANG kh
              LEFT JOIN DonKhach dk ON kh.MaKhachHang = dk.MaKhachHang
              ${whereClause}
              ORDER BY ISNULL(dk.SoDonDaGui, 0) DESC, kh.MaKhachHang DESC
              OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
           ),
           ChiTieuKhach AS (
              SELECT
                  t.MaKhachHang,
                  SUM(t.SoTien) AS TongChiTieu
              FROM (
                  SELECT
                      dg.MaKhachHang,
                      CAST(
                          CASE
                              WHEN ct.SoLuong IS NULL OR ct.SoLuong <= 0 THEN 0
                              WHEN dv.DonViTinh = N'Kg' AND ROUND(ct.SoLuong * ct.DonGiaApDung, 0) < ct.MucGiaToiThieuApDung
                                  THEN ct.MucGiaToiThieuApDung
                              ELSE ROUND(ct.SoLuong * ct.DonGiaApDung, 0)
                          END AS DECIMAL(14, 0)
                      ) AS SoTien
                  FROM PagedKeys pk
                  INNER JOIN dbo.vw_DonGiatSay_Nguon dg ON pk.MaKhachHang = dg.MaKhachHang
                  INNER JOIN dbo.CHITIETDONGIAT ct ON dg.MaDonGiat = ct.MaDonGiat
                  INNER JOIN dbo.vw_DichVu dv ON ct.MaDichVu = dv.MaDichVu
                  WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'

                  UNION ALL

                  SELECT
                      dg.MaKhachHang,
                      CAST(ISNULL(yc.PhiGiaoNhan, 0) AS DECIMAL(14, 0)) AS SoTien
                  FROM PagedKeys pk
                  INNER JOIN dbo.vw_DonGiatSay_Nguon dg ON pk.MaKhachHang = dg.MaKhachHang
                  INNER JOIN dbo.YEUCAUGIAONHAN yc ON dg.MaDonGiat = yc.MaDonGiat
                  WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
              ) t
              GROUP BY t.MaKhachHang
           )
           SELECT
              kh.MaKhachHang,
              kh.HoTen,
              kh.SoDienThoai,
              kh.DiaChi,
              kh.GhiChu,
              kh.LoaiKhachHang,
              kh.MaSoThue,
              kh.Email,
              kh.DiemTichLuy,
              CAST(CASE WHEN kh.SoDienThoai IS NULL THEN 1 ELSE 0 END AS BIT) AS LaKhachVangLai,
              pk.SoDonDaGui,
              ISNULL(ctk.TongChiTieu, CAST(0 AS DECIMAL(14, 0))) AS TongChiTieu,
              pk.LanGuiGanNhat
           FROM PagedKeys pk
           INNER JOIN dbo.KHACHHANG kh ON pk.MaKhachHang = kh.MaKhachHang
           LEFT JOIN ChiTieuKhach ctk ON pk.MaKhachHang = ctk.MaKhachHang
           ORDER BY pk.SoDonDaGui DESC, kh.MaKhachHang DESC`
        );
        items = itemsRes.recordset ?? [];
      }

      return res.json({
        success: true,
        data: {
          items,
          total,
          page,
          limit,
          hasMore: offset + items.length < total,
          stats,
        },
      });
    }

    const result = await pool.request().query(
      `WITH DonKhach AS (
          SELECT
              dg.MaKhachHang,
              COUNT(*) AS SoDonDaGui,
              MAX(dg.ThoiDiemTao) AS LanGuiGanNhat
          FROM dbo.vw_DonGiatSay_Nguon dg
          GROUP BY dg.MaKhachHang
       ),
       ChiTieuKhach AS (
          SELECT
              t.MaKhachHang,
              SUM(t.SoTien) AS TongChiTieu
          FROM (
              SELECT
                  dg.MaKhachHang,
                  CAST(
                      CASE
                          WHEN ct.SoLuong IS NULL OR ct.SoLuong <= 0 THEN 0
                          WHEN dv.DonViTinh = N'Kg' AND ROUND(ct.SoLuong * ct.DonGiaApDung, 0) < ct.MucGiaToiThieuApDung
                              THEN ct.MucGiaToiThieuApDung
                          ELSE ROUND(ct.SoLuong * ct.DonGiaApDung, 0)
                      END AS DECIMAL(14, 0)
                  ) AS SoTien
              FROM dbo.vw_DonGiatSay_Nguon dg
              INNER JOIN dbo.CHITIETDONGIAT ct ON dg.MaDonGiat = ct.MaDonGiat
              INNER JOIN dbo.vw_DichVu dv ON ct.MaDichVu = dv.MaDichVu
              WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'

              UNION ALL

              SELECT
                  dg.MaKhachHang,
                  CAST(ISNULL(yc.PhiGiaoNhan, 0) AS DECIMAL(14, 0)) AS SoTien
              FROM dbo.vw_DonGiatSay_Nguon dg
              INNER JOIN dbo.YEUCAUGIAONHAN yc ON dg.MaDonGiat = yc.MaDonGiat
              WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
          ) t
          GROUP BY t.MaKhachHang
       )
       SELECT
          kh.MaKhachHang,
          kh.HoTen,
          kh.SoDienThoai,
          kh.DiaChi,
          kh.GhiChu,
          kh.LoaiKhachHang,
          kh.MaSoThue,
          kh.Email,
          kh.DiemTichLuy,
          CAST(CASE WHEN kh.SoDienThoai IS NULL THEN 1 ELSE 0 END AS BIT) AS LaKhachVangLai,
          ISNULL(dk.SoDonDaGui, 0) AS SoDonDaGui,
          ISNULL(ctk.TongChiTieu, CAST(0 AS DECIMAL(14, 0))) AS TongChiTieu,
          dk.LanGuiGanNhat
       FROM dbo.KHACHHANG kh
       LEFT JOIN DonKhach dk ON kh.MaKhachHang = dk.MaKhachHang
       LEFT JOIN ChiTieuKhach ctk ON kh.MaKhachHang = ctk.MaKhachHang
       ORDER BY ISNULL(dk.SoDonDaGui, 0) DESC, kh.MaKhachHang DESC`
    );

    return res.json({
      success: true,
      data: result.recordset ?? [],
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function getCustomerOrders(req, res, next) {
  try {
    const { maKhachHang } = req.params;
    const pool = await getPool();

    const [customerRes, ordersRes] = await Promise.all([
      pool
        .request()
        .input('MaKhachHang', sql.VarChar(20), maKhachHang)
        .query('SELECT * FROM dbo.KHACHHANG WHERE MaKhachHang = @MaKhachHang'),
      pool
        .request()
        .input('MaKhachHang', sql.VarChar(20), maKhachHang)
        .query(
          `SELECT *
           FROM dbo.vw_DonGiatSay_TongHop
           WHERE MaKhachHang = @MaKhachHang
           ORDER BY ThoiDiemTao DESC`
        ),
    ]);

    const customer = customerRes.recordset?.[0];
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy khách hàng.',
      });
    }

    return res.json({
      success: true,
      data: {
        customer,
        orders: ordersRes.recordset ?? [],
      },
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function createCustomer(req, res, next) {
  try {
    const maKhachHang =
      toNullableString(req.body.maKhachHang ?? req.body.MaKhachHang) || generateCode('KH');
    const hoTen = (req.body.hoTen ?? req.body.HoTen ?? '').trim();
    const soDienThoai = toNullableString(req.body.soDienThoai ?? req.body.SoDienThoai);
    const diaChi = toNullableString(req.body.diaChi ?? req.body.DiaChi);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    const loaiKhachHang =
      toNullableString(req.body.loaiKhachHang ?? req.body.LoaiKhachHang) || 'Cá nhân';
    const maSoThue = toNullableString(req.body.maSoThue ?? req.body.MaSoThue);
    const email = toNullableString(req.body.email ?? req.body.Email);

    if (!hoTen) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập họ tên khách hàng.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaKhachHang', sql.VarChar(20), maKhachHang)
      .input('HoTen', sql.NVarChar(100), hoTen)
      .input('SoDienThoai', sql.VarChar(15), soDienThoai)
      .input('DiaChi', sql.NVarChar(255), diaChi)
      .input('GhiChu', sql.NVarChar(255), ghiChu)
      .input('LoaiKhachHang', sql.NVarChar(20), loaiKhachHang)
      .input('MaSoThue', sql.VarChar(20), maSoThue)
      .input('Email', sql.VarChar(120), email)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_ThemKhachHang');

    return res.status(201).json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}

export async function updateCustomer(req, res, next) {
  try {
    const { maKhachHang } = req.params;
    const hoTen = (req.body.hoTen ?? req.body.HoTen ?? '').trim();
    const soDienThoai = toNullableString(req.body.soDienThoai ?? req.body.SoDienThoai);
    const diaChi = toNullableString(req.body.diaChi ?? req.body.DiaChi);
    const ghiChu = toNullableString(req.body.ghiChu ?? req.body.GhiChu);

    const maSoThue = toNullableString(req.body.maSoThue ?? req.body.MaSoThue);
    const email = toNullableString(req.body.email ?? req.body.Email);

    if (!hoTen) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập họ tên khách hàng.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaKhachHang', sql.VarChar(20), maKhachHang)
      .input('HoTen', sql.NVarChar(100), hoTen)
      .input('SoDienThoai', sql.VarChar(15), soDienThoai)
      .input('DiaChi', sql.NVarChar(255), diaChi)
      .input('GhiChu', sql.NVarChar(255), ghiChu)
      .input('MaSoThue', sql.VarChar(20), maSoThue)
      .input('Email', sql.VarChar(120), email)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatKhachHang');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
