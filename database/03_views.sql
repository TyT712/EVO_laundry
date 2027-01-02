-- ============================================================================
-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY (TP. HUẾ)
-- FILE 03: HỆ THỐNG KHUNG NHÌN TỔNG HỢP, ĐỐI SOÁT, LƯƠNG ĐỘNG & P&L (VIEWS)
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. View Chi tiết dòng dịch vụ trong đơn kèm Thành tiền đã xét giá sàn tối thiểu
CREATE OR ALTER VIEW dbo.vw_ChiTietDonGiat_ThanhTien
AS
SELECT
    ct.MaDonGiat,
    ct.MaDichVu,
    dv.NhomDichVu,
    dv.TenDichVu,
    dv.DonViTinh,
    ct.SoLuong,
    ct.DonGiaApDung,
    ct.MucGiaToiThieuApDung,
    dbo.fn_TinhThanhTienDong(ct.SoLuong, ct.DonGiaApDung, ct.MucGiaToiThieuApDung, dv.DonViTinh) AS ThanhTien,
    CASE
        WHEN dv.DonViTinh = N'Kg' AND ct.SoLuong = 0 THEN N'Chờ cân sau giặt'
        WHEN dv.DonViTinh = N'Kg' AND ROUND(ct.SoLuong * ct.DonGiaApDung, 0) < ct.MucGiaToiThieuApDung THEN N'Áp mức giá sàn tối thiểu'
        ELSE N'Tính theo khối lượng/số lượng'
    END AS GhiChuTinhGia
FROM dbo.CHITIETDONGIAT ct
INNER JOIN dbo.vw_DichVu dv ON ct.MaDichVu = dv.MaDichVu;
GO

-- 2. View Tổng hợp Đơn giặt sấy phục vụ màn hình POS, hóa đơn K80 & Cổng Khách hàng
CREATE OR ALTER VIEW dbo.vw_DonGiatSay_TongHop
AS
SELECT
    dg.MaDonGiat,
    dg.MaTraCuu,
    dg.MaIdempotency,
    dg.MaHopDong,
    dg.MaBangKe,
    hd.TenDonVi AS TenDonViB2B,
    dg.ThoiDiemTao,
    dg.ThoiGianHenTra,
    dg.ThoiDiemTraDo,
    dg.TrangThaiDon,
    dg.TrangThaiThanhToan,
    dg.PhuongThucThanhToan,
    dg.ThoiDiemThanhToan,
    dg.MaCaLamViec,
    dg.MaKhuyenMai,
    km.MaCode AS MaCodeKhuyenMai,
    km.TenChuongTrinh AS TenChuongTrinhKhuyenMai,
    dg.GhiChu,
    dg.ViTriKeLuuKho,
    kh.MaKhachHang,
    kh.HoTen AS TenKhachHang,
    kh.SoDienThoai AS SoDienThoaiKhach,
    kh.DiaChi AS DiaChiKhach,
    kh.LoaiKhachHang,
    kh.DiemTichLuy AS DiemTichLuyHienTai,
    CAST(CASE WHEN kh.SoDienThoai IS NULL THEN 1 ELSE 0 END AS BIT) AS LaKhachVangLai,
    nv.MaNhanVien AS MaNhanVienLap,
    nv.HoTen AS TenNhanVienLap,
    dg.TongTienDichVu,
    dg.TongPhiGiaoNhan,
    dg.SoTienGiam AS SoTienGiamKhuyenMai,
    dg.DiemSuDung,
    dg.SoTienGiamTuDiem,
    dg.TongTienThanhToan,
    dg.ConChoCanKg
FROM dbo.vw_DonGiatSay_Nguon dg
INNER JOIN dbo.KHACHHANG kh ON dg.MaKhachHang = kh.MaKhachHang
INNER JOIN dbo.NHANVIEN nv ON dg.MaNhanVien = nv.MaNhanVien
LEFT JOIN dbo.KHUYENMAI km ON dg.MaKhuyenMai = km.MaKhuyenMai
LEFT JOIN dbo.HOPDONGB2B hd ON dg.MaHopDong = hd.MaHopDong;
GO

-- V3-01. Bảng ưu tiên tiến độ tại quầy
CREATE OR ALTER VIEW dbo.vw_DonGiat_SLAUuTien
AS
SELECT
    t.MaDonGiat, t.MaTraCuu, t.MaKhachHang, t.TenKhachHang, t.SoDienThoaiKhach,
    d.TrangThaiDon, t.TrangThaiThanhToan, t.ThoiDiemTao, d.ThoiGianHenTra,
    t.ViTriKeLuuKho, t.TongTienThanhToan, t.ConChoCanKg, t.MaHopDong, t.TenDonViB2B,
    c.SoDongChoCan,
    sla.SoPhutConLai,
    sla.IsQuaHan,
    CAST(CASE WHEN sla.IsQuaHan = 0 AND sla.SoPhutConLai <= 120 THEN 1 ELSE 0 END AS BIT) AS IsSapDenHan2Gio,
    sla.IsDaGiatChuaCanKg,
    CASE
        WHEN sla.IsQuaHan = 1 THEN N'QUA_HAN'
        WHEN sla.SoPhutConLai <= 120 THEN N'SAP_DEN_HAN'
        WHEN sla.IsDaGiatChuaCanKg = 1 THEN N'CHUA_CAN_KG'
        ELSE N'BINH_THUONG'
    END AS NhomUuTienSLA
FROM dbo.vw_DonGiatSay_TongHop t
INNER JOIN dbo.DONGIATSAY d ON d.MaDonGiat = t.MaDonGiat
CROSS APPLY (
    SELECT COUNT(*) AS SoDongChoCan
    FROM dbo.CHITIETDONGIAT ct
    INNER JOIN dbo.vw_DichVu dv ON dv.MaDichVu = ct.MaDichVu
    WHERE ct.MaDonGiat = d.MaDonGiat AND ct.SoLuong <= 0 AND dv.DonViTinh = N'Kg'
) c
CROSS APPLY (VALUES (SYSDATETIME())) now(ThoiDiemHienTai)
CROSS APPLY (
    SELECT
        DATEDIFF(MINUTE, now.ThoiDiemHienTai, d.ThoiGianHenTra) AS SoPhutConLai,
        CAST(CASE WHEN d.ThoiGianHenTra < now.ThoiDiemHienTai THEN 1 ELSE 0 END AS BIT) AS IsQuaHan,
        CAST(CASE WHEN t.ConChoCanKg = 1
            AND d.TrangThaiDon IN (N'Đang giặt', N'Đang sấy/là', N'Chờ trả hàng')
            THEN 1 ELSE 0 END AS BIT) AS IsDaGiatChuaCanKg
) sla
WHERE d.TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy');
GO

-- 3. View Cảnh báo tồn kho vật tư tiêu hao
CREATE OR ALTER VIEW dbo.vw_CanhBaoTonKhoVatTu
AS
SELECT
    vt.MaVatTu,
    vt.TenVatTu,
    vt.DonViTinh,
    vt.SoLuongTon,
    vt.MucTonToiThieu,
    (vt.SoLuongTon - vt.MucTonToiThieu) AS LuongDuAnToan,
    CASE
        WHEN vt.SoLuongTon = 0 THEN N'Hết hàng - Cần nhập gấp'
        WHEN vt.SoLuongTon <= vt.MucTonToiThieu THEN N'Sắp hết - Cần nhập bổ sung'
        ELSE N'Đủ dùng'
    END AS TrangThaiTonKho
FROM dbo.VATTU vt;
GO

-- 4. View Cảnh báo đồ tồn quá hạn 3 lớp (6 mốc + phí lưu kho + 3 ngày liên hệ trong NHATKYTHAOTAC + thanh lý)
CREATE OR ALTER VIEW dbo.vw_DonGiatQuaHan_3Lop
AS
SELECT
    dg.MaDonGiat,
    dg.MaKhachHang,
    kh.HoTen AS TenKhachHang,
    kh.SoDienThoai,
    dg.ThoiDiemTao,
    dg.ThoiGianHenTra,
    dg.TrangThaiDon,
    dg.TrangThaiThanhToan,
    dg.TongTienThanhToan AS TongTienDon,
    DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME()) AS SoNgayLuuTiem,
    dbo.fn_PhanLoaiMocQuaHan(DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME())) AS MocCanhBao,
    dbo.fn_TinhPhiLuuKho(dg.MaDonGiat, CAST(SYSDATETIME() AS DATE)) AS PhiLuuKhoDuKien,
    gh.GiaHanDenNgay,
    ISNULL(gh.TongPhiGiaHanDaThu, CAST(0 AS DECIMAL(14, 0))) AS TongPhiGiaHanDaThu,
    ISNULL(lh.SoLanLienHe, 0) AS SoLanLienHe,
    ISNULL(lh.SoNgayLienHeKhacNhau, 0) AS SoNgayLienHeKhacNhau,
    lh.LanLienHeGanNhat,
    ISNULL(lh.DaXacNhanBoDo, CAST(0 AS BIT)) AS DaXacNhanBoDo,
    tl.MaThanhLy,
    tl.HinhThucXuLy,
    dg.ViTriKeLuuKho,
    CASE WHEN DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME()) > 365 THEN 3
         WHEN DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME()) > 30 THEN 2 ELSE 1 END AS TangRuiRo,
    CAST(CASE WHEN EXISTS (SELECT 1 FROM dbo.GIAHANLUUKHO g
        WHERE g.MaDonGiat = dg.MaDonGiat AND g.TrangThaiThanhToan = N'Chờ thanh toán') THEN 1 ELSE 0 END AS BIT) AS CoGiaHanChoThu,
    tl.GiaThanhLy, tl.GiaNiemYet, tl.TrangThaiKe2Hand, tl.TieuDeCongKhai, tl.ThoiDiemBan,
    tl.ThoiDiemXuLy,
    CAST(
        CASE
            WHEN tl.MaThanhLy IS NULL
                 AND DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME()) > 365
                 AND (gh.GiaHanDenNgay IS NULL OR gh.GiaHanDenNgay < CAST(SYSDATETIME() AS DATE))
                 AND (ISNULL(lh.SoNgayLienHeKhacNhau, 0) >= 3 OR ISNULL(lh.DaXacNhanBoDo, 0) = 1)
                THEN 1
            ELSE 0
        END AS BIT
    ) AS DuDieuKienThanhLy,
    CAST(CASE WHEN DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME()) > 365 THEN 1 ELSE 0 END AS BIT) AS Qua365Ngay,
    CAST(CASE WHEN gh.GiaHanDenNgay IS NULL OR gh.GiaHanDenNgay < CAST(SYSDATETIME() AS DATE)
        THEN 1 ELSE 0 END AS BIT) AS DaHetHanGiaHan,
    CAST(CASE WHEN ISNULL(lh.SoNgayLienHeKhacNhau, 0) >= 3 OR lh.DaXacNhanBoDo = 1
        THEN 1 ELSE 0 END AS BIT) AS DuDieuKienLienHe
FROM dbo.vw_DonGiatSay_Nguon dg
INNER JOIN dbo.KHACHHANG kh ON dg.MaKhachHang = kh.MaKhachHang
LEFT JOIN dbo.THANHLYDOTON tl ON tl.MaDonGiat = dg.MaDonGiat
OUTER APPLY (
    SELECT
        MAX(g.DenNgay) AS GiaHanDenNgay,
        CAST(ISNULL(SUM(g.PhiLuuKho), 0) AS DECIMAL(14, 0)) AS TongPhiGiaHanDaThu
    FROM dbo.GIAHANLUUKHO g
    WHERE g.MaDonGiat = dg.MaDonGiat
      AND g.TrangThaiThanhToan = N'Đã thanh toán'
) gh
OUTER APPLY (
    SELECT
        COUNT(*) AS SoLanLienHe,
        COUNT(DISTINCT CAST(nk.ThoiDiemThaoTac AS DATE)) AS SoNgayLienHeKhacNhau,
        MAX(nk.ThoiDiemThaoTac) AS LanLienHeGanNhat,
        CAST(MAX(CASE WHEN nk.ChiTietThayDoi LIKE N'%Khách xác nhận bỏ đồ%' THEN 1 ELSE 0 END) AS BIT) AS DaXacNhanBoDo
    FROM dbo.NHATKYTHAOTAC nk
    WHERE nk.HanhDong = N'LIEN_HE_QUA_HAN'
      AND nk.DoiTuongTacDong = dg.MaDonGiat
) lh
WHERE dg.ThoiDiemTraDo IS NULL
  AND dg.TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy')
  AND DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME()) >= 10;
GO

CREATE OR ALTER VIEW dbo.vw_CanhBaoDoTonQuaHan
AS
SELECT q.*, q.DuDieuKienThanhLy AS DuDieuKienXuLy
FROM dbo.vw_DonGiatQuaHan_3Lop q;
GO

-- 5. View Đối soát Ca làm việc & Chênh lệch két tiền mặt (4 nguồn thu tiền mặt)
CREATE OR ALTER VIEW dbo.vw_DoiSoatCaLamViec
AS
SELECT
    clv.MaCaLamViec,
    clv.NgayLamViec,
    c.MaCa,
    c.TenCa,
    c.GioBatDau,
    c.GioKetThuc,
    nv.MaNhanVien,
    nv.HoTen AS TenNhanVienTrucCa,
    clv.GioVao,
    clv.GioRa,
    clv.TrangThaiCong,
    ISNULL(tk.TongSoDonThuTien, 0) AS TongSoDonThuTien,
    CAST(
        ISNULL(tk.TienMatB2C, 0)
        + ISNULL(gh.TienMatGiaHan, 0)
        + ISNULL(tl.TienMatThanhLy, 0)
        + ISNULL(b2b.TienMatB2B, 0)
        AS DECIMAL(14, 0)
    ) AS DoanhThuTienMatTinhToan,
    CAST(
        ISNULL(tk.ChuyenKhoanB2C, 0)
        + ISNULL(gh.ChuyenKhoanGiaHan, 0)
        + ISNULL(tl.ChuyenKhoanThanhLy, 0)
        + ISNULL(b2b.ChuyenKhoanB2B, 0)
        AS DECIMAL(14, 0)
    ) AS DoanhThuChuyenKhoan,
    clv.SoTienTheoSo,
    clv.SoTienThucNhan,
    CASE
        WHEN clv.SoTienThucNhan IS NULL THEN NULL
        ELSE CAST(clv.SoTienThucNhan - clv.SoTienTheoSo AS DECIMAL(14, 0))
    END AS ChenhLechKet,
    clv.ThoiGianBanGiao,
    clv.TrangThaiChotCa,
    clv.GhiChu
FROM dbo.CALAMVIEC clv
INNER JOIN dbo.CA c ON clv.MaCa = c.MaCa
INNER JOIN dbo.NHANVIEN nv ON clv.MaNhanVien = nv.MaNhanVien
OUTER APPLY (
    SELECT
        COUNT(*) AS TongSoDonThuTien,
        CAST(ISNULL(SUM(CASE WHEN dg.PhuongThucThanhToan = N'Tiền mặt' THEN dg.TongTienThanhToan ELSE 0 END), 0) AS DECIMAL(14, 0)) AS TienMatB2C,
        CAST(ISNULL(SUM(CASE WHEN dg.PhuongThucThanhToan = N'Chuyển khoản' THEN dg.TongTienThanhToan ELSE 0 END), 0) AS DECIMAL(14, 0)) AS ChuyenKhoanB2C
    FROM dbo.vw_DonGiatSay_Nguon dg
    WHERE dg.MaCaLamViec = clv.MaCaLamViec
      AND dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.TrangThaiDon <> N'Đã hủy'
      AND dg.MaHopDong IS NULL
) tk
OUTER APPLY (
    SELECT
        CAST(ISNULL(SUM(CASE WHEN g.PhuongThucThanhToan = N'Tiền mặt' THEN g.PhiLuuKho ELSE 0 END), 0) AS DECIMAL(14, 0)) AS TienMatGiaHan,
        CAST(ISNULL(SUM(CASE WHEN g.PhuongThucThanhToan = N'Chuyển khoản' THEN g.PhiLuuKho ELSE 0 END), 0) AS DECIMAL(14, 0)) AS ChuyenKhoanGiaHan
    FROM dbo.GIAHANLUUKHO g
    WHERE g.MaCaLamViec = clv.MaCaLamViec
      AND g.TrangThaiThanhToan = N'Đã thanh toán'
) gh
OUTER APPLY (
    SELECT
        CAST(ISNULL(SUM(CASE WHEN t.PhuongThucThanhToan = N'Tiền mặt' THEN t.GiaThanhLy ELSE 0 END), 0) AS DECIMAL(14, 0)) AS TienMatThanhLy,
        CAST(ISNULL(SUM(CASE WHEN t.PhuongThucThanhToan = N'Chuyển khoản' THEN t.GiaThanhLy ELSE 0 END), 0) AS DECIMAL(14, 0)) AS ChuyenKhoanThanhLy
    FROM dbo.THANHLYDOTON t
    WHERE t.MaCaLamViec = clv.MaCaLamViec
      AND t.TrangThaiKe2Hand = N'Đã bán'
) tl
OUTER APPLY (
    SELECT
        CAST(ISNULL(SUM(CASE WHEN bk.PhuongThucThanhToan = N'Tiền mặt' THEN bk.TongTienDichVu + bk.TongPhiGiaoNhan ELSE 0 END), 0) AS DECIMAL(14, 0)) AS TienMatB2B,
        CAST(ISNULL(SUM(CASE WHEN bk.PhuongThucThanhToan = N'Chuyển khoản' THEN bk.TongTienDichVu + bk.TongPhiGiaoNhan ELSE 0 END), 0) AS DECIMAL(14, 0)) AS ChuyenKhoanB2B
    FROM dbo.BANGKECONGNOB2B bk
    WHERE bk.MaCaLamViec = clv.MaCaLamViec
      AND bk.TrangThaiThanhToan = N'Đã thanh toán'
) b2b
WHERE clv.TrangThaiChotCa <> N'Không giữ két';
GO

-- 6. View Dành riêng cho Nhân viên giao hàng (cô lập phạm vi theo Role & SESSION_CONTEXT)
CREATE OR ALTER VIEW dbo.vw_LichGiaoNhanShipper
AS
SELECT
    yc.MaYeuCauGiaoNhan,
    yc.MaDonGiat,
    yc.LoaiLuot,
    kh.HoTen AS TenKhachHang,
    yc.SoDienThoaiNhan,
    yc.DiaChiLayGiao,
    yc.ThoiGianHen,
    yc.PhiGiaoNhan,
    CASE
        WHEN dg.TrangThaiThanhToan = N'Đã thanh toán' OR dg.TrangThaiDon = N'Đã hủy' THEN CAST(0 AS DECIMAL(14, 0))
        ELSE yc.SoTienThuHo
    END AS SoTienCanThuHo,
    dg.TrangThaiDon,
    dg.TrangThaiThanhToan,
    yc.TrangThaiGiaoNhan,
    yc.ThoiDiemCapNhat,
    yc.GhiChu,
    yc.SoTienThuHo, yc.MaCaThuHoiCOD, yc.ThoiDiemThuHoiCOD,
    yc.SoTuiNhan, yc.GhiChuBanGiao, yc.LyDoThatBai, yc.ThoiGianHenLaiDeXuat,
    yc.ThoiDiemLayDo, yc.ThoiDiemBanGiaoQuay,
    yc.MaNhanVien AS MaNhanVienGiaoHang,
    nv.HoTen AS TenNhanVienGiaoHang,
    CAST(CASE WHEN b2b.MaHopDong IS NOT NULL THEN 1 ELSE 0 END AS BIT) AS LaDonB2B,
    b2b.MaHopDong,
    hd.TenDonVi AS TenDonViB2B,
    hd.LoaiDoiTac AS LoaiDoiTacB2B,
    hd.GhiChu AS GhiChuHopDong
FROM dbo.YEUCAUGIAONHAN yc
INNER JOIN dbo.DONGIATSAY dg ON yc.MaDonGiat = dg.MaDonGiat
INNER JOIN dbo.KHACHHANG kh ON dg.MaKhachHang = kh.MaKhachHang
LEFT JOIN dbo.NHANVIEN nv ON yc.MaNhanVien = nv.MaNhanVien
LEFT JOIN dbo.DONGIATB2B b2b ON dg.MaDonGiat = b2b.MaDonGiat
LEFT JOIN dbo.HOPDONGB2B hd ON b2b.MaHopDong = hd.MaHopDong
WHERE (
    IS_ROLEMEMBER(N'Role_NhanVienGiaoHang') <> 1
    OR IS_ROLEMEMBER(N'Role_ChuTiem') = 1
    OR IS_ROLEMEMBER(N'Role_NhanVienQuay') = 1
    OR (
        yc.MaNhanVien = TRY_CAST(SESSION_CONTEXT(N'MaNhanVien') AS VARCHAR(20))
        AND dg.TrangThaiDon <> N'Đã hủy'
    )
);
GO

-- 7. View Tổng hợp Hợp đồng B2B & Công nợ hiện tại (sử dụng TyLeChietKhau)
CREATE OR ALTER VIEW dbo.vw_HopDongB2B_CongNo
AS
SELECT
    hd.MaHopDong,
    hd.SoHopDong,
    hd.TenDonVi,
    hd.LoaiDoiTac,
    hd.MaKhachHang,
    kh.HoTen AS TenKhachHang,
    ISNULL(hd.SoDienThoaiLienHe, kh.SoDienThoai) AS SoDienThoaiLienHe,
    kh.DiaChi,
    kh.MaSoThue,
    kh.Email,
    hd.NguoiDaiDien,
    hd.TyLeChietKhau,
    hd.ChuKyDoiSoat,
    hd.NgayChotSo,
    hd.HanMucCongNo,
    hd.NgayBatDau,
    hd.NgayKetThuc,
    hd.TrangThaiHopDong,
    hd.GhiChu,
    hd.ThoiDiemTao,
    ISNULL(openOrd.SoDonChuaChotKy, 0) AS SoDonChuaChotKy,
    ISNULL(openOrd.CongNoChuaChotKy, CAST(0 AS DECIMAL(14, 0))) AS CongNoChuaChotKy,
    ISNULL(stmt.SoBangKeChuaTatToan, 0) AS SoBangKeChuaTatToan,
    ISNULL(stmt.CongNoBangKeChuaThu, CAST(0 AS DECIMAL(14, 0))) AS CongNoBangKeChuaThu,
    CAST(ISNULL(openOrd.CongNoChuaChotKy, 0) + ISNULL(stmt.CongNoBangKeChuaThu, 0) AS DECIMAL(14, 0)) AS TongCongNoHienTai,
    CAST(hd.HanMucCongNo - (ISNULL(openOrd.CongNoChuaChotKy, 0) + ISNULL(stmt.CongNoBangKeChuaThu, 0)) AS DECIMAL(14, 0)) AS HanMucConLai
FROM dbo.HOPDONGB2B hd
INNER JOIN dbo.KHACHHANG kh ON hd.MaKhachHang = kh.MaKhachHang
OUTER APPLY (
    SELECT
        COUNT(*) AS SoDonChuaChotKy,
        CAST(ISNULL(SUM(dg.TongTienThanhToan), 0) AS DECIMAL(14, 0)) AS CongNoChuaChotKy
    FROM dbo.vw_DonGiatSay_Nguon dg
    WHERE dg.MaHopDong = hd.MaHopDong
      AND dg.MaBangKe IS NULL
      AND dg.TrangThaiThanhToan = N'Ghi nợ B2B'
      AND dg.TrangThaiDon <> N'Đã hủy'
) openOrd
OUTER APPLY (
    SELECT
        COUNT(*) AS SoBangKeChuaTatToan,
        CAST(ISNULL(SUM(bk.ConNo), 0) AS DECIMAL(14, 0)) AS CongNoBangKeChuaThu
    FROM dbo.vw_BangKeCongNoB2B bk
    WHERE bk.MaHopDong = hd.MaHopDong
      AND bk.TrangThaiThanhToan <> N'Đã thanh toán'
) stmt;
GO

-- 8. View Tính lương động hàng tháng (4 thành phần: Lương cơ bản + Theo ca + Hoa hồng - Khấu trừ thiếu két)
-- Chủ tiệm không nằm trong bảng lương (VaiTro <> N'Chủ tiệm'); tự đối chiếu trạng thái chi trả trong CHIPHIVANHANH
CREATE OR ALTER VIEW dbo.vw_BangLuongThang
AS
WITH CacThangPhatSinh AS (
    SELECT DISTINCT CONVERT(CHAR(7), NgayLamViec, 120) AS ThangNam FROM dbo.CALAMVIEC
    UNION
    SELECT DISTINCT CONVERT(CHAR(7), ThoiDiemThanhToan, 120) FROM dbo.DONGIATSAY WHERE ThoiDiemThanhToan IS NOT NULL
    UNION
    SELECT DISTINCT CONVERT(CHAR(7), ThoiDiemCapNhat, 120) FROM dbo.YEUCAUGIAONHAN WHERE TrangThaiGiaoNhan = N'Giao thành công'
    UNION
    SELECT CONVERT(CHAR(7), SYSDATETIME(), 120)
),
KhungLuong AS (
    SELECT
        t.ThangNam,
        nv.MaNhanVien,
        nv.HoTen,
        nv.VaiTro,
        nv.TrangThaiLamViec,
        nv.LuongCoBan,
        nv.DonGiaMoiCa,
        nv.TyLeHoaHongDon,
        nv.HoaHongMoiLuotShip,
        ISNULL(
            CASE
                WHEN nv.VaiTro = N'Nhân viên giao hàng' THEN ca.SoCaLamShipper
                ELSE ca.SoCaLamQuay
            END, 0
        ) AS SoCaLam,
        ISNULL(ca.SoCaDiTre, 0) AS SoCaDiTre,
        CAST(
            CASE
                WHEN nv.VaiTro = N'Nhân viên tại quầy' THEN ISNULL(ca.KhauTruThieuKet, 0)
                ELSE 0
            END AS DECIMAL(14, 0)
        ) AS KhauTruChenhLechKet,
        ISNULL(don.SoDonLapThanhToan, 0) AS SoDonLapThanhToan,
        ISNULL(don.DoanhThuTinhHoaHong, CAST(0 AS DECIMAL(14, 0))) AS DoanhThuTinhHoaHong,
        ISNULL(ship.SoLuotShipHoanThanh, 0) AS SoLuotShipHoanThanh
    FROM CacThangPhatSinh t
    CROSS JOIN dbo.NHANVIEN nv
    OUTER APPLY (
        SELECT
            SUM(
                CASE
                    WHEN clv.TrangThaiCong NOT IN (N'Vắng mặt', N'Nghỉ có phép')
                         AND clv.TrangThaiChotCa = N'Không giữ két'
                         AND clv.GioRa IS NOT NULL THEN 1
                    ELSE 0
                END
            ) AS SoCaLamShipper,
            SUM(
                CASE
                    WHEN clv.TrangThaiCong NOT IN (N'Vắng mặt', N'Nghỉ có phép')
                         AND (
                             clv.TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát')
                             OR (clv.TrangThaiChotCa = N'Không giữ két' AND clv.GioRa IS NOT NULL)
                         ) THEN 1
                    ELSE 0
                END
            ) AS SoCaLamQuay,
            SUM(CASE WHEN clv.TrangThaiCong = N'Đi trễ' THEN 1 ELSE 0 END) AS SoCaDiTre,
            CAST(ISNULL(SUM(
                CASE
                    WHEN clv.TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát')
                         AND clv.SoTienThucNhan IS NOT NULL
                         AND clv.SoTienThucNhan < clv.SoTienTheoSo
                    THEN clv.SoTienTheoSo - clv.SoTienThucNhan
                    ELSE 0
                END
            ), 0) AS DECIMAL(14, 0)) AS KhauTruThieuKet
        FROM dbo.CALAMVIEC clv
        WHERE clv.MaNhanVien = nv.MaNhanVien
          AND CONVERT(CHAR(7), clv.NgayLamViec, 120) = t.ThangNam
    ) ca
    OUTER APPLY (
        SELECT
            COUNT(*) AS SoDonLapThanhToan,
            CAST(ISNULL(SUM(dg.TongTienDichVu), 0) AS DECIMAL(14, 0)) AS DoanhThuTinhHoaHong
        FROM dbo.vw_DonGiatSay_Nguon dg
        WHERE nv.VaiTro = N'Nhân viên tại quầy'
          AND dg.MaNhanVien = nv.MaNhanVien
          AND dg.TrangThaiThanhToan = N'Đã thanh toán'
          AND dg.TrangThaiDon <> N'Đã hủy'
          AND dg.ThoiDiemThanhToan IS NOT NULL
          AND CONVERT(CHAR(7), dg.ThoiDiemThanhToan, 120) = t.ThangNam
    ) don
    OUTER APPLY (
        SELECT COUNT(*) AS SoLuotShipHoanThanh
        FROM dbo.YEUCAUGIAONHAN yc
        WHERE nv.VaiTro = N'Nhân viên giao hàng'
          AND yc.MaNhanVien = nv.MaNhanVien
          AND yc.TrangThaiGiaoNhan = N'Giao thành công'
          AND CONVERT(CHAR(7), yc.ThoiDiemCapNhat, 120) = t.ThangNam
    ) ship
    WHERE nv.VaiTro <> N'Chủ tiệm'
      AND (
          ISNULL(CASE WHEN nv.VaiTro = N'Nhân viên giao hàng' THEN ca.SoCaLamShipper ELSE ca.SoCaLamQuay END, 0) > 0
          OR ISNULL(don.SoDonLapThanhToan, 0) > 0
          OR ISNULL(ship.SoLuotShipHoanThanh, 0) > 0
          OR (nv.TrangThaiLamViec = N'Đang làm việc' AND t.ThangNam = CONVERT(CHAR(7), SYSDATETIME(), 120))
      )
),
ChiTietLuong AS (
    SELECT
        k.*,
        CAST(k.SoCaLam * k.DonGiaMoiCa AS DECIMAL(14, 0)) AS LuongTheoCa,
        CAST(
            CASE
                WHEN k.VaiTro = N'Nhân viên tại quầy'
                    THEN ROUND(k.DoanhThuTinhHoaHong * k.TyLeHoaHongDon / 100.0, 0)
                WHEN k.VaiTro = N'Nhân viên giao hàng'
                    THEN k.SoLuotShipHoanThanh * k.HoaHongMoiLuotShip
                ELSE 0
            END AS DECIMAL(14, 0)
        ) AS TienHoaHong,
        CONCAT('LUONG-', REPLACE(k.ThangNam, '-', ''), '-', k.MaNhanVien) AS MaChungTuLuongDuKien
    FROM KhungLuong k
)
SELECT
    c.ThangNam,
    c.MaNhanVien,
    c.HoTen,
    c.VaiTro,
    c.SoCaLam,
    c.SoCaDiTre,
    c.SoDonLapThanhToan,
    c.DoanhThuTinhHoaHong,
    c.SoLuotShipHoanThanh,
    c.LuongCoBan,
    c.LuongTheoCa,
    c.TienHoaHong,
    c.KhauTruChenhLechKet,
    CAST(
        CASE
            WHEN (c.LuongCoBan + c.LuongTheoCa + c.TienHoaHong - c.KhauTruChenhLechKet) > 0
                THEN (c.LuongCoBan + c.LuongTheoCa + c.TienHoaHong - c.KhauTruChenhLechKet)
            ELSE 0
        END AS DECIMAL(14, 0)
    ) AS TongThucLinh,
    c.MaChungTuLuongDuKien,
    CASE WHEN cp.MaChiPhi IS NOT NULL THEN N'Đã chi trả' ELSE N'Chưa chi trả' END AS TrangThaiChiTra,
    cp.MaChiPhi AS MaChiPhiLuong,
    cp.SoTien AS SoTienDaChiTra,
    cp.NgayChi AS NgayChiTra,
    cp.GhiChu AS GhiChuChiTra
FROM ChiTietLuong c
LEFT JOIN dbo.CHIPHIVANHANH cp
    ON cp.NhomChiPhi = N'Lương nhân viên'
   AND cp.SoChungTu = c.MaChungTuLuongDuKien
WHERE (
    IS_ROLEMEMBER(N'Role_ChuTiem') = 1
    OR (
        IS_ROLEMEMBER(N'Role_NhanVienQuay') <> 1
        AND IS_ROLEMEMBER(N'Role_NhanVienGiaoHang') <> 1
    )
    OR c.MaNhanVien = TRY_CAST(SESSION_CONTEXT(N'MaNhanVien') AS VARCHAR(20))
);
GO

-- 9. View Báo cáo Tài chính theo Ngày (Set-based Pre-Aggregation: Doanh thu 4 nguồn vs Chi phí vật tư & bồi thường)
CREATE OR ALTER VIEW dbo.vw_BaoCaoTaiChinhTheoNgay
AS
WITH DichVuTheoDon AS (
    SELECT
        ct.MaDonGiat,
        CAST(ISNULL(SUM(
            CASE
                WHEN ct.SoLuong IS NULL OR ct.SoLuong <= 0 THEN 0
                WHEN nhom.DonViTinh = N'Kg'
                     AND ROUND(ct.SoLuong * ct.DonGiaApDung, 0) < ct.MucGiaToiThieuApDung
                    THEN ct.MucGiaToiThieuApDung
                ELSE ROUND(ct.SoLuong * ct.DonGiaApDung, 0)
            END
        ), 0) AS DECIMAL(14, 0)) AS TongTienDichVu
    FROM dbo.CHITIETDONGIAT ct
    INNER JOIN dbo.DICHVU dv ON dv.MaDichVu = ct.MaDichVu
    INNER JOIN dbo.NHOMDICHVU nhom ON nhom.NhomDichVu = dv.NhomDichVu
    GROUP BY ct.MaDonGiat
),
GiaoNhanTheoDon AS (
    SELECT
        yc.MaDonGiat,
        CAST(ISNULL(SUM(yc.PhiGiaoNhan), 0) AS DECIMAL(14, 0)) AS TongPhiGiaoNhan
    FROM dbo.YEUCAUGIAONHAN yc
    WHERE yc.TrangThaiGiaoNhan <> N'Đã hủy'
      AND yc.TrangThaiGiaoNhan <> N'Giao thất bại'
    GROUP BY yc.MaDonGiat
),
DongTaiChinh AS (
    -- 1. Đơn B2C đã thanh toán (Set-based Hash/Merge Join thay cho OUTER APPLY lặp từng đơn)
    SELECT
        CAST(dg.ThoiDiemThanhToan AS DATE) AS NgayBaoCao,
        1 AS SoDonDaThanhToan,
        ISNULL(dv.TongTienDichVu, CAST(0 AS DECIMAL(14, 0))) AS DoanhThuDichVu,
        ISNULL(gn.TongPhiGiaoNhan, CAST(0 AS DECIMAL(14, 0))) AS DoanhThuGiaoNhan,
        CAST(ISNULL(dg.SoTienGiam, 0) + CAST(ISNULL(dg.DiemSuDung, 0) * 10 AS DECIMAL(14, 0)) AS DECIMAL(14, 0)) AS TongGiamGia,
        CAST(
            CASE
                WHEN (
                    ISNULL(dv.TongTienDichVu, 0)
                    + ISNULL(gn.TongPhiGiaoNhan, 0)
                    - ISNULL(dg.SoTienGiam, 0)
                    - CAST(ISNULL(dg.DiemSuDung, 0) * 10 AS DECIMAL(14, 0))
                ) > 0
                THEN (
                    ISNULL(dv.TongTienDichVu, 0)
                    + ISNULL(gn.TongPhiGiaoNhan, 0)
                    - ISNULL(dg.SoTienGiam, 0)
                    - CAST(ISNULL(dg.DiemSuDung, 0) * 10 AS DECIMAL(14, 0))
                )
                ELSE 0
            END AS DECIMAL(14, 0)
        ) AS DoanhThuB2CThucThu,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuB2B,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiBoiThuong
    FROM dbo.DONGIATSAY dg
    LEFT JOIN DichVuTheoDon dv ON dv.MaDonGiat = dg.MaDonGiat
    LEFT JOIN GiaoNhanTheoDon gn ON gn.MaDonGiat = dg.MaDonGiat
    WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.TrangThaiDon <> N'Đã hủy'
      AND dg.ThoiDiemThanhToan IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM dbo.DONGIATB2B b2b WHERE b2b.MaDonGiat = dg.MaDonGiat)

    UNION ALL

    -- 2. Bảng kê B2B đã thanh toán
    SELECT
        CAST(bk.ThoiDiemThanhToan AS DATE),
        0, 0, 0, 0, 0,
        CAST(bk.TongTienDichVu + bk.TongPhiGiaoNhan AS DECIMAL(14, 0)),
        0, 0, 0, 0
    FROM dbo.BANGKECONGNOB2B bk
    WHERE bk.TrangThaiThanhToan = N'Đã thanh toán'
      AND bk.ThoiDiemThanhToan IS NOT NULL

    UNION ALL

    -- 3. Phí lưu kho gia hạn đã thanh toán
    SELECT
        CAST(g.ThoiDiemTao AS DATE),
        0, 0, 0, 0, 0, 0,
        CAST(g.PhiLuuKho AS DECIMAL(14, 0)),
        0, 0, 0
    FROM dbo.GIAHANLUUKHO g
    WHERE g.TrangThaiThanhToan = N'Đã thanh toán'
      AND g.PhiLuuKho > 0

    UNION ALL

    -- 4. Doanh thu bán thanh lý đồ tồn
    SELECT
        CAST(tl.ThoiDiemBan AS DATE),
        0, 0, 0, 0, 0, 0, 0,
        CAST(tl.GiaThanhLy AS DECIMAL(14, 0)),
        0, 0
    FROM dbo.THANHLYDOTON tl
    WHERE tl.TrangThaiKe2Hand = N'Đã bán'
      AND tl.GiaThanhLy > 0

    UNION ALL

    -- 5. Chi phí nhập vật tư đã duyệt
    SELECT
        CAST(pn.ThoiDiemNhap AS DATE),
        0, 0, 0, 0, 0, 0, 0, 0,
        CAST(ROUND(ct.SoLuongNhap * ct.DonGiaNhap, 0) AS DECIMAL(14, 0)),
        0
    FROM dbo.PHIEUNHAPVATTU pn
    INNER JOIN dbo.CHITIETPHIEUNHAP ct ON pn.MaPhieuNhap = ct.MaPhieuNhap
    WHERE pn.TrangThaiDuyet = N'Đã duyệt'

    UNION ALL

    -- 6. Chi phí bồi thường sự cố đã duyệt / đã bồi thường
    SELECT
        CAST(sc.ThoiDiemGhiNhan AS DATE),
        0, 0, 0, 0, 0, 0, 0, 0, 0,
        CAST(sc.MucTienBoiThuong AS DECIMAL(14, 0))
    FROM dbo.SUCOBOITHUONG sc
    WHERE sc.TrangThaiXuLy IN (N'Đã duyệt', N'Đã bồi thường')
)
SELECT
    NgayBaoCao,
    SUM(SoDonDaThanhToan) AS SoDonDaThanhToan,
    CAST(SUM(DoanhThuDichVu) AS DECIMAL(14, 0)) AS DoanhThuDichVu,
    CAST(SUM(DoanhThuGiaoNhan) AS DECIMAL(14, 0)) AS DoanhThuGiaoNhan,
    CAST(SUM(TongGiamGia) AS DECIMAL(14, 0)) AS TongGiamGia,
    CAST(SUM(DoanhThuB2CThucThu) AS DECIMAL(14, 0)) AS DoanhThuB2C,
    CAST(SUM(DoanhThuB2B) AS DECIMAL(14, 0)) AS DoanhThuB2B,
    CAST(SUM(DoanhThuLuuKho) AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
    CAST(SUM(DoanhThuThanhLy) AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
    CAST(SUM(DoanhThuB2CThucThu + DoanhThuB2B + DoanhThuLuuKho + DoanhThuThanhLy) AS DECIMAL(14, 0)) AS TongDoanhThu,
    CAST(SUM(ChiPhiNhapVatTu) AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
    CAST(SUM(ChiPhiBoiThuong) AS DECIMAL(14, 0)) AS ChiPhiBoiThuong,
    CAST(SUM(DoanhThuB2CThucThu + DoanhThuB2B + DoanhThuLuuKho + DoanhThuThanhLy - ChiPhiNhapVatTu - ChiPhiBoiThuong) AS DECIMAL(14, 0)) AS LoiNhuanThuan
FROM DongTaiChinh
WHERE NgayBaoCao IS NOT NULL
GROUP BY NgayBaoCao;
GO

-- 10. View Báo cáo Lãi/Lỗ P&L hàng tháng (Set-based Pre-Aggregation: 4 nguồn thu + 4 nguồn chi phí)
CREATE OR ALTER VIEW dbo.vw_BaoCaoPnLThang
AS
WITH DichVuTheoDon AS (
    SELECT
        ct.MaDonGiat,
        CAST(ISNULL(SUM(
            CASE
                WHEN ct.SoLuong IS NULL OR ct.SoLuong <= 0 THEN 0
                WHEN nhom.DonViTinh = N'Kg'
                     AND ROUND(ct.SoLuong * ct.DonGiaApDung, 0) < ct.MucGiaToiThieuApDung
                    THEN ct.MucGiaToiThieuApDung
                ELSE ROUND(ct.SoLuong * ct.DonGiaApDung, 0)
            END
        ), 0) AS DECIMAL(14, 0)) AS TongTienDichVu
    FROM dbo.CHITIETDONGIAT ct
    INNER JOIN dbo.DICHVU dv ON dv.MaDichVu = ct.MaDichVu
    INNER JOIN dbo.NHOMDICHVU nhom ON nhom.NhomDichVu = dv.NhomDichVu
    GROUP BY ct.MaDonGiat
),
GiaoNhanTheoDon AS (
    SELECT
        yc.MaDonGiat,
        CAST(ISNULL(SUM(yc.PhiGiaoNhan), 0) AS DECIMAL(14, 0)) AS TongPhiGiaoNhan
    FROM dbo.YEUCAUGIAONHAN yc
    WHERE yc.TrangThaiGiaoNhan <> N'Đã hủy'
      AND yc.TrangThaiGiaoNhan <> N'Giao thất bại'
    GROUP BY yc.MaDonGiat
),
DongPnL AS (
    -- 1. Doanh thu B2C thực thu (sau giảm mã khuyến mãi & đổi điểm)
    SELECT
        CONVERT(CHAR(7), dg.ThoiDiemThanhToan, 120) AS ThangNam,
        CAST(
            CASE
                WHEN (
                    ISNULL(dv.TongTienDichVu, 0)
                    + ISNULL(gn.TongPhiGiaoNhan, 0)
                    - ISNULL(dg.SoTienGiam, 0)
                    - CAST(ISNULL(dg.DiemSuDung, 0) * 10 AS DECIMAL(14, 0))
                ) > 0
                THEN (
                    ISNULL(dv.TongTienDichVu, 0)
                    + ISNULL(gn.TongPhiGiaoNhan, 0)
                    - ISNULL(dg.SoTienGiam, 0)
                    - CAST(ISNULL(dg.DiemSuDung, 0) * 10 AS DECIMAL(14, 0))
                )
                ELSE 0
            END AS DECIMAL(14, 0)
        ) AS DoanhThuB2C,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuB2B,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiBoiThuong,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiVanHanhKhac,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiLuong
    FROM dbo.DONGIATSAY dg
    LEFT JOIN DichVuTheoDon dv ON dv.MaDonGiat = dg.MaDonGiat
    LEFT JOIN GiaoNhanTheoDon gn ON gn.MaDonGiat = dg.MaDonGiat
    WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.TrangThaiDon <> N'Đã hủy'
      AND dg.ThoiDiemThanhToan IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM dbo.DONGIATB2B b2b WHERE b2b.MaDonGiat = dg.MaDonGiat)

    UNION ALL

    -- 2. Doanh thu Bảng kê B2B đã thanh toán
    SELECT
        CONVERT(CHAR(7), bk.ThoiDiemThanhToan, 120),
        0, CAST(bk.TongTienDichVu + bk.TongPhiGiaoNhan AS DECIMAL(14, 0)), 0, 0, 0, 0, 0, 0
    FROM dbo.BANGKECONGNOB2B bk
    WHERE bk.TrangThaiThanhToan = N'Đã thanh toán'
      AND bk.ThoiDiemThanhToan IS NOT NULL

    UNION ALL

    -- 3. Doanh thu Phí lưu kho gia hạn
    SELECT
        CONVERT(CHAR(7), gh.ThoiDiemTao, 120),
        0, 0, CAST(gh.PhiLuuKho AS DECIMAL(14, 0)), 0, 0, 0, 0, 0
    FROM dbo.GIAHANLUUKHO gh
    WHERE gh.TrangThaiThanhToan = N'Đã thanh toán'
      AND gh.PhiLuuKho > 0

    UNION ALL

    -- 4. Doanh thu Bán thanh lý đồ tồn
    SELECT
        CONVERT(CHAR(7), tl.ThoiDiemBan, 120),
        0, 0, 0, CAST(tl.GiaThanhLy AS DECIMAL(14, 0)), 0, 0, 0, 0
    FROM dbo.THANHLYDOTON tl
    WHERE tl.TrangThaiKe2Hand = N'Đã bán'
      AND tl.GiaThanhLy > 0

    UNION ALL

    -- 5. Chi phí nhập vật tư đã duyệt
    SELECT
        CONVERT(CHAR(7), pn.ThoiDiemNhap, 120),
        0, 0, 0, 0, CAST(ROUND(ct.SoLuongNhap * ct.DonGiaNhap, 0) AS DECIMAL(14, 0)), 0, 0, 0
    FROM dbo.PHIEUNHAPVATTU pn
    INNER JOIN dbo.CHITIETPHIEUNHAP ct ON pn.MaPhieuNhap = ct.MaPhieuNhap
    WHERE pn.TrangThaiDuyet = N'Đã duyệt'

    UNION ALL

    -- 6. Chi phí bồi thường sự cố đã duyệt / đã bồi thường
    SELECT
        CONVERT(CHAR(7), sc.ThoiDiemGhiNhan, 120),
        0, 0, 0, 0, 0, CAST(sc.MucTienBoiThuong AS DECIMAL(14, 0)), 0, 0
    FROM dbo.SUCOBOITHUONG sc
    WHERE sc.TrangThaiXuLy IN (N'Đã duyệt', N'Đã bồi thường')

    UNION ALL

    -- 7. Chi phí vận hành khác (Mặt bằng, Điện, Nước, Bảo trì, Marketing, Khác)
    SELECT
        cp.KyKeToan,
        0, 0, 0, 0, 0, 0, CAST(cp.SoTien AS DECIMAL(14, 0)), 0
    FROM dbo.vw_ChiPhiVanHanh cp
    WHERE cp.NhomChiPhi <> N'Lương nhân viên'

    UNION ALL

    -- 8. Chi phí lương thực chi (NhomChiPhi = N'Lương nhân viên')
    SELECT
        cp.KyKeToan,
        0, 0, 0, 0, 0, 0, 0, CAST(cp.SoTien AS DECIMAL(14, 0))
    FROM dbo.vw_ChiPhiVanHanh cp
    WHERE cp.NhomChiPhi = N'Lương nhân viên'
),
TongHop AS (
    SELECT
        ThangNam,
        CAST(SUM(DoanhThuB2C) AS DECIMAL(14, 0)) AS DoanhThuB2C,
        CAST(SUM(DoanhThuB2B) AS DECIMAL(14, 0)) AS DoanhThuB2B,
        CAST(SUM(DoanhThuLuuKho) AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
        CAST(SUM(DoanhThuThanhLy) AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
        CAST(SUM(DoanhThuB2C + DoanhThuB2B + DoanhThuLuuKho + DoanhThuThanhLy) AS DECIMAL(14, 0)) AS TongDoanhThu,
        CAST(SUM(ChiPhiNhapVatTu) AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(SUM(ChiPhiBoiThuong) AS DECIMAL(14, 0)) AS ChiPhiBoiThuong,
        CAST(SUM(ChiPhiVanHanhKhac) AS DECIMAL(14, 0)) AS ChiPhiVanHanhKhac,
        CAST(SUM(ChiPhiLuong) AS DECIMAL(14, 0)) AS ChiPhiLuong,
        CAST(SUM(ChiPhiNhapVatTu + ChiPhiBoiThuong + ChiPhiVanHanhKhac + ChiPhiLuong) AS DECIMAL(14, 0)) AS TongChiPhi
    FROM DongPnL
    WHERE ThangNam IS NOT NULL
    GROUP BY ThangNam
)
SELECT
    ThangNam,
    DoanhThuB2C,
    DoanhThuB2B,
    DoanhThuLuuKho,
    DoanhThuThanhLy,
    TongDoanhThu,
    ChiPhiNhapVatTu,
    ChiPhiBoiThuong,
    ChiPhiVanHanhKhac,
    ChiPhiLuong,
    TongChiPhi,
    CAST(TongDoanhThu - ChiPhiNhapVatTu - ChiPhiBoiThuong AS DECIMAL(14, 0)) AS LaiGop,
    CAST(TongDoanhThu - TongChiPhi AS DECIMAL(14, 0)) AS LaiRong,
    CAST(
        CASE
            WHEN TongDoanhThu > 0 THEN ROUND((TongDoanhThu - TongChiPhi) * 100.0 / TongDoanhThu, 2)
            ELSE 0
        END AS DECIMAL(7, 2)
    ) AS BienLoiNhuan
FROM TongHop;
GO

PRINT N'==> [03] Đã tạo thành công hệ thống Views tổng hợp POS, đối soát ca, đồ tồn 3 lớp, B2B, bảng lương động và P&L tháng.';
GO

CREATE OR ALTER VIEW dbo.vw_Ke2HandCongKhai
AS
SELECT MaThanhLy, TieuDeCongKhai, MoTaCongKhai, TinhTrangDo, GiaNiemYet,
       TrangThaiKe2Hand, ThoiDiemXuLy, ThoiDiemBan
FROM dbo.THANHLYDOTON
WHERE TrangThaiKe2Hand IN (N'Đang bán', N'Đã bán');
GO

CREATE OR ALTER VIEW dbo.vw_LuotGiaoNhanChoNhan
AS
SELECT yc.MaYeuCauGiaoNhan, yc.MaDonGiat, yc.LoaiLuot, kh.HoTen AS TenKhachHang,
       yc.SoDienThoaiNhan, yc.DiaChiLayGiao,
       COALESCE(
            NULLIF(
                CASE WHEN CHARINDEX(N',', yc.DiaChiLayGiao) > 0
                     THEN LTRIM(RTRIM(SUBSTRING(yc.DiaChiLayGiao, CHARINDEX(N',', yc.DiaChiLayGiao) + 1, 255)))
                END,
                N''
            ),
            N'TP. Huế'
       ) AS KhuVuc,
       yc.ThoiGianHen, yc.ThoiDiemCapNhat, yc.TrangThaiGiaoNhan,
       yc.PhiGiaoNhan,
       CASE WHEN dg.TrangThaiThanhToan = N'Đã thanh toán' OR dg.TrangThaiDon = N'Đã hủy'
            THEN CAST(0 AS DECIMAL(14, 0)) ELSE yc.SoTienThuHo END AS SoTienThuHo,
       yc.GhiChu,
       CONVERT(BIT, CASE WHEN b.MaHopDong IS NULL THEN 0 ELSE 1 END) AS LaDonB2B,
       CONVERT(CHAR(5), TRY_CONVERT(TIME(0), SUBSTRING(slot.Tag, NULLIF(pos.SlotPos, 0) + pos.KeyLength, 5)), 108) AS KhungGioCoDinh
FROM dbo.YEUCAUGIAONHAN yc
JOIN dbo.DONGIATSAY dg ON dg.MaDonGiat = yc.MaDonGiat
JOIN dbo.KHACHHANG kh ON kh.MaKhachHang = dg.MaKhachHang
LEFT JOIN dbo.DONGIATB2B b ON b.MaDonGiat = dg.MaDonGiat
LEFT JOIN dbo.HOPDONGB2B hd ON hd.MaHopDong = b.MaHopDong
OUTER APPLY (SELECT NULLIF(CHARINDEX(N'[LICH_B2B:', hd.GhiChu), 0) AS StartPos) tagStart
OUTER APPLY (SELECT SUBSTRING(hd.GhiChu, tagStart.StartPos,
    NULLIF(CHARINDEX(N']', hd.GhiChu, tagStart.StartPos), 0) - tagStart.StartPos) AS Tag) slot
OUTER APPLY (SELECT CASE WHEN yc.LoaiLuot = N'Lấy đồ tận nơi' THEN CHARINDEX(N'LAY=', slot.Tag)
    ELSE CHARINDEX(N'GIAO=', slot.Tag) END AS SlotPos,
    CASE WHEN yc.LoaiLuot = N'Lấy đồ tận nơi' THEN 4 ELSE 5 END AS KeyLength) pos
WHERE yc.MaNhanVien IS NULL AND yc.TrangThaiGiaoNhan = N'Chờ điều phối'
  AND dg.TrangThaiDon <> N'Đã hủy'
  AND NOT EXISTS (SELECT 1 FROM dbo.THANHLYDOTON tl WHERE tl.MaDonGiat = dg.MaDonGiat);
GO

CREATE OR ALTER VIEW dbo.vw_LichSuGiaoNhan
AS
SELECT ls.*
FROM dbo.LICHSUGIAONHAN ls
JOIN dbo.YEUCAUGIAONHAN yc ON yc.MaYeuCauGiaoNhan = ls.MaYeuCauGiaoNhan
WHERE IS_ROLEMEMBER(N'Role_NhanVienGiaoHang') <> 1
   OR yc.MaNhanVien = TRY_CONVERT(VARCHAR(20), SESSION_CONTEXT(N'MaNhanVien'));
GO

-- Wave 3: Phân tích vận hành
CREATE OR ALTER VIEW dbo.vw_ThongKe_DichVuGiaSan
AS
WITH ServiceTotals AS (
    SELECT v.MaDichVu, v.TenDichVu, v.NhomDichVu, v.DonViTinh,
        COUNT(d.MaDonGiat) AS SoDon,
        COALESCE(SUM(ct.SoLuong), 0) AS TongSanLuong,
        COALESCE(SUM(ct.ThanhTien), 0) AS TongDoanhThu,
        SUM(CASE WHEN v.DonViTinh = N'Kg' AND ct.SoLuong > 0 THEN 1 ELSE 0 END) AS SoDongKgDaCan,
        SUM(CASE WHEN v.DonViTinh = N'Kg' AND ct.SoLuong > 0
            AND ROUND(ct.SoLuong * ct.DonGiaApDung, 0) < ct.MucGiaToiThieuApDung THEN 1 ELSE 0 END) AS SoDongNangGiaSan,
        SUM(CASE WHEN v.DonViTinh = N'Kg' AND ct.SoLuong > 0
            AND ROUND(ct.SoLuong * ct.DonGiaApDung, 0) = ct.MucGiaToiThieuApDung THEN 1 ELSE 0 END) AS SoDongBangGiaSan
    FROM dbo.vw_DichVu v
    LEFT JOIN (dbo.vw_ChiTietDonGiat_ThanhTien ct JOIN dbo.DONGIATSAY d
        ON d.MaDonGiat = ct.MaDonGiat AND d.TrangThaiDon <> N'Đã hủy')
        ON ct.MaDichVu = v.MaDichVu
    GROUP BY v.MaDichVu, v.TenDichVu, v.NhomDichVu, v.DonViTinh
)
SELECT MaDichVu, TenDichVu, NhomDichVu, DonViTinh, SoDon, TongSanLuong, TongDoanhThu,
    CAST(COALESCE(100.0 * TongDoanhThu / NULLIF(SUM(TongDoanhThu) OVER (), 0), 0) AS DECIMAL(7,2)) AS TyTrongDoanhThuPct,
    SoDongKgDaCan, SoDongNangGiaSan, SoDongBangGiaSan,
    CAST(COALESCE(100.0 * (SoDongNangGiaSan + SoDongBangGiaSan) / NULLIF(SoDongKgDaCan, 0), 0) AS DECIMAL(7,2)) AS TyLeChamGiaSanPct
FROM ServiceTotals;
GO

CREATE OR ALTER VIEW dbo.vw_ThongKe_HeatmapTiepNhan
AS
WITH OrderBuckets AS (
    SELECT 2 + ((DATEDIFF(DAY, '19000101', d.ThoiDiemTao) % 7 + 7) % 7) AS ThuTrongTuan,
        CASE WHEN t.Gio >= '07:00' AND t.Gio < '12:00' THEN N'Ca Sáng'
             WHEN t.Gio >= '12:00' AND t.Gio < '17:00' THEN N'Ca Chiều'
             WHEN t.Gio >= '17:00' AND t.Gio < '22:00' THEN N'Ca Tối'
             ELSE N'Ngoài giờ' END AS KhungCa,
        d.TongTienThanhToan
    FROM dbo.vw_DonGiatSay_Nguon d
    CROSS APPLY (VALUES (CAST(d.ThoiDiemTao AS TIME))) t(Gio)
    WHERE d.TrangThaiDon <> N'Đã hủy'
), Totals AS (
    SELECT ThuTrongTuan, KhungCa, COUNT(*) AS SoDonTiepNhan, SUM(TongTienThanhToan) AS TongDoanhThu
    FROM OrderBuckets
    GROUP BY ThuTrongTuan, KhungCa
)
SELECT n.ThuTrongTuan, n.TenThu, c.KhungCa,
    COALESCE(t.SoDonTiepNhan, 0) AS SoDonTiepNhan, COALESCE(t.TongDoanhThu, 0) AS TongDoanhThu
FROM (VALUES (2,N'T2'),(3,N'T3'),(4,N'T4'),(5,N'T5'),(6,N'T6'),(7,N'T7'),(8,N'CN')) n(ThuTrongTuan, TenThu)
CROSS JOIN (VALUES (N'Ca Sáng'),(N'Ca Chiều'),(N'Ca Tối'),(N'Ngoài giờ')) c(KhungCa)
LEFT JOIN Totals t ON t.ThuTrongTuan = n.ThuTrongTuan AND t.KhungCa = c.KhungCa;
GO

CREATE OR ALTER VIEW dbo.vw_ThongKe_HieuSuatCaKet
AS
WITH CashTotals AS (
    SELECT MaCa, COUNT(*) AS SoCaDaChot, SUM(SoTienTheoSo) AS TongTienMatTheoSo,
        SUM(SoTienThucNhan) AS TongTienThucNhan, SUM(ChenhLechKet) AS TongChenhLechKet,
        SUM(CASE WHEN ChenhLechKet <> 0 THEN 1 ELSE 0 END) AS SoCaLechKet
    FROM dbo.vw_DoiSoatCaLamViec
    WHERE TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát')
    GROUP BY MaCa
), AttendanceTotals AS (
    SELECT MaCa, COUNT(*) AS SoLuotDiTre FROM dbo.vw_ChamCongCa WHERE SoPhutDiTre > 0 GROUP BY MaCa
)
SELECT c.MaCa, c.TenCa, COALESCE(k.SoCaDaChot, 0) AS SoCaDaChot,
    COALESCE(k.TongTienMatTheoSo, 0) AS TongTienMatTheoSo, COALESCE(k.TongTienThucNhan, 0) AS TongTienThucNhan,
    COALESCE(k.TongChenhLechKet, 0) AS TongChenhLechKet, COALESCE(k.SoCaLechKet, 0) AS SoCaLechKet,
    COALESCE(a.SoLuotDiTre, 0) AS SoLuotDiTre
FROM dbo.CA c
LEFT JOIN CashTotals k ON k.MaCa = c.MaCa
LEFT JOIN AttendanceTotals a ON a.MaCa = c.MaCa;
GO

CREATE OR ALTER VIEW dbo.vw_ThongKe_SLAXuLyDon
AS
WITH Completed AS (
    SELECT CASE WHEN ThoiDiemTraDo <= ThoiGianHenTra THEN 1 ELSE 0 END AS DungHen,
        DATEDIFF_BIG(SECOND, ThoiDiemTao, ThoiDiemTraDo) / 3600.0 AS TATGio
    FROM dbo.DONGIATSAY
    WHERE TrangThaiDon = N'Đã trả hàng' AND ThoiDiemTraDo IS NOT NULL
), WithMedian AS (
    SELECT *, PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY TATGio) OVER () AS TrungVi
    FROM Completed
)
SELECT CAST(NULL AS CHAR(7)) AS ThangNam, COUNT(*) AS TongDonHoanTat,
    COALESCE(SUM(DungHen), 0) AS SoDonDungHen,
    CAST(COALESCE(100.0 * SUM(DungHen) / NULLIF(COUNT(*), 0), 0) AS DECIMAL(7,2)) AS TyLeDungHenPct,
    CAST(AVG(TATGio) AS DECIMAL(18,2)) AS TATGioTrungBinh,
    CAST(MAX(TrungVi) AS DECIMAL(18,2)) AS TATGioTrungVi,
    (SELECT COUNT(*) FROM dbo.DONGIATSAY
     WHERE TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy') AND ThoiGianHenTra < SYSDATETIME()) AS SoDonMoQuaHen
FROM WithMedian;
GO

-- Các báo cáo khách hàng dùng chung định nghĩa đơn B2C hợp lệ.
CREATE OR ALTER VIEW dbo.vw_ThongKe_DonB2C
AS
SELECT d.MaDonGiat, d.MaKhachHang, d.ThoiDiemTao, d.ThoiGianHenTra, d.ThoiDiemTraDo,
    d.TongTienThanhToan, d.TrangThaiThanhToan
FROM dbo.vw_DonGiatSay_Nguon d
WHERE d.MaHopDong IS NULL AND d.TrangThaiDon <> N'Đã hủy';
GO

CREATE OR ALTER VIEW dbo.vw_ThongKe_KhachHangRFM
AS
WITH CustomerTotals AS (
    SELECT k.MaKhachHang, k.HoTen, k.SoDienThoai, COUNT(*) AS SoDon,
        DATEDIFF(DAY, MAX(d.ThoiDiemTao), SYSDATETIME()) AS RecencyNgay,
        SUM(CASE WHEN d.TrangThaiThanhToan = N'Đã thanh toán' THEN d.TongTienThanhToan ELSE 0 END) AS TongChiTieu
    FROM dbo.vw_ThongKe_DonB2C d
    JOIN dbo.KHACHHANG k ON k.MaKhachHang = d.MaKhachHang
    WHERE k.SoDienThoai IS NOT NULL
    GROUP BY k.MaKhachHang, k.HoTen, k.SoDienThoai
)
SELECT MaKhachHang, HoTen, SoDienThoai, RecencyNgay, SoDon, TongChiTieu,
    CASE WHEN SoDon >= 2 AND RecencyNgay > 60 THEN N'Nguy cơ rời bỏ'
         WHEN SoDon >= 5 AND TongChiTieu >= 500000 THEN N'VIP'
         WHEN SoDon >= 2 THEN N'Thân thiết' ELSE N'Mới' END AS PhanKhucRFM,
    CAST(COALESCE(1.0 * SUM(TongChiTieu) OVER (ORDER BY TongChiTieu DESC, MaKhachHang ROWS UNBOUNDED PRECEDING)
        / NULLIF(SUM(TongChiTieu) OVER (), 0), 0) AS DECIMAL(9,6)) AS TyLeTichLuyPareto
FROM CustomerTotals;
GO

CREATE OR ALTER VIEW dbo.vw_ThongKe_CohortRetention
AS
WITH ActiveMonths AS (
    SELECT DISTINCT d.MaKhachHang, DATEFROMPARTS(YEAR(d.ThoiDiemTao), MONTH(d.ThoiDiemTao), 1) AS ThangHoatDong
    FROM dbo.vw_ThongKe_DonB2C d
    JOIN dbo.KHACHHANG k ON k.MaKhachHang = d.MaKhachHang
    WHERE k.SoDienThoai IS NOT NULL AND d.ThoiDiemTao <= SYSDATETIME()
), FirstMonths AS (
    SELECT MaKhachHang, MIN(ThangHoatDong) AS ThangCohort FROM ActiveMonths GROUP BY MaKhachHang
), CohortTotals AS (
    SELECT ThangCohort, COUNT(*) AS SoKhachMoi FROM FirstMonths GROUP BY ThangCohort
), Retained AS (
    SELECT f.ThangCohort, DATEDIFF(MONTH, f.ThangCohort, a.ThangHoatDong) AS ThangThu,
        COUNT(*) AS SoKhachQuayLai
    FROM FirstMonths f
    JOIN ActiveMonths a ON a.MaKhachHang = f.MaKhachHang
    WHERE a.ThangHoatDong < DATEADD(MONTH, 4, f.ThangCohort)
    GROUP BY f.ThangCohort, DATEDIFF(MONTH, f.ThangCohort, a.ThangHoatDong)
)
SELECT CONVERT(CHAR(7), c.ThangCohort, 126) AS ThangCohort, c.SoKhachMoi, m.ThangThu,
    COALESCE(r.SoKhachQuayLai, 0) AS SoKhachQuayLai,
    CAST(100.0 * COALESCE(r.SoKhachQuayLai, 0) / c.SoKhachMoi AS DECIMAL(7,2)) AS TyLeQuayLaiPct
FROM CohortTotals c
CROSS JOIN (VALUES (0),(1),(2),(3)) m(ThangThu)
LEFT JOIN Retained r ON r.ThangCohort = c.ThangCohort AND r.ThangThu = m.ThangThu
WHERE DATEADD(MONTH, m.ThangThu, c.ThangCohort) <= (SELECT MAX(ThangHoatDong) FROM ActiveMonths);
GO

CREATE OR ALTER VIEW dbo.vw_ThongKe_PhanTichRoiBo
AS
SELECT r.MaKhachHang, r.HoTen, r.SoDienThoai, r.RecencyNgay,
    d.MaDonGiat AS MaDonCuoi, d.ThoiDiemTao AS NgayDonCuoi,
    CAST(CASE WHEN COALESCE(d.ThoiDiemTraDo, SYSDATETIME()) > d.ThoiGianHenTra THEN 1 ELSE 0 END AS BIT) AS CoTreHen,
    CAST(CASE WHEN EXISTS (SELECT 1 FROM dbo.SUCOBOITHUONG s WHERE s.MaDonGiat = d.MaDonGiat) THEN 1 ELSE 0 END AS BIT) AS CoSuCo,
    CAST(CASE WHEN EXISTS (SELECT 1 FROM dbo.DANHGIADICHVU a WHERE a.MaDonGiat = d.MaDonGiat AND a.SoSao <= 3) THEN 1 ELSE 0 END AS BIT) AS CoDanhGiaThap,
    r.TongChiTieu, r.SoDon
FROM dbo.vw_ThongKe_KhachHangRFM r
CROSS APPLY (
    SELECT TOP (1) d.MaDonGiat, d.ThoiDiemTao, d.ThoiDiemTraDo, d.ThoiGianHenTra
    FROM dbo.vw_ThongKe_DonB2C d WHERE d.MaKhachHang = r.MaKhachHang
    ORDER BY d.ThoiDiemTao DESC, d.MaDonGiat DESC
) d
WHERE r.SoDon >= 2 AND r.RecencyNgay > 60;
GO

CREATE OR ALTER VIEW dbo.vw_ThongKe_HieuQuaKhuyenMai
AS
SELECT k.MaCode, k.TenChuongTrinh, COUNT(d.MaDonGiat) AS SoLuotDung,
    COALESCE(SUM(d.SoTienGiam), 0) AS TongGiamGia, COALESCE(SUM(d.TongTienThanhToan), 0) AS DoanhThuDonCoMa,
    CAST(SUM(d.TongTienThanhToan) * 1.0 / NULLIF(SUM(d.SoTienGiam), 0) AS DECIMAL(19,2)) AS BoiSoDoanhThuGiamGia
FROM dbo.KHUYENMAI k
LEFT JOIN dbo.vw_DonGiatSay_Nguon d ON d.MaKhuyenMai = k.MaKhuyenMai AND d.TrangThaiDon <> N'Đã hủy'
GROUP BY k.MaKhuyenMai, k.MaCode, k.TenChuongTrinh;
GO

CREATE OR ALTER VIEW dbo.vw_ThongKe_ChatLuongVaSuCo
AS
WITH Incidents AS (
    SELECT MaDonGiat, SUM(CASE WHEN TrangThaiXuLy = N'Đã bồi thường' THEN MucTienBoiThuong ELSE 0 END) AS TongTienBoiThuong
    FROM dbo.SUCOBOITHUONG GROUP BY MaDonGiat
)
SELECT CONVERT(CHAR(7), d.ThoiDiemTraDo, 126) AS ThangNam, COUNT(*) AS TongDonHoanTat,
    COUNT(a.MaDanhGia) AS SoDanhGia,
    CAST(100.0 * COUNT(a.MaDanhGia) / COUNT(*) AS DECIMAL(7,2)) AS DoPhuDanhGiaPct,
    CAST(AVG(CAST(a.SoSao AS DECIMAL(5,2))) AS DECIMAL(5,2)) AS DiemSaoTrungBinh,
    CAST(100.0 * SUM(CASE WHEN a.SoSao >= 4 THEN 1 ELSE 0 END) / NULLIF(COUNT(a.MaDanhGia), 0) AS DECIMAL(7,2)) AS CSATPct,
    COUNT(s.MaDonGiat) AS SoDonSuCo, COALESCE(SUM(s.TongTienBoiThuong), 0) AS TongTienBoiThuong
FROM dbo.DONGIATSAY d
LEFT JOIN dbo.DANHGIADICHVU a ON a.MaDonGiat = d.MaDonGiat
LEFT JOIN Incidents s ON s.MaDonGiat = d.MaDonGiat
WHERE d.TrangThaiDon = N'Đã trả hàng' AND d.ThoiDiemTraDo IS NOT NULL
GROUP BY CONVERT(CHAR(7), d.ThoiDiemTraDo, 126);
GO

CREATE OR ALTER VIEW dbo.vw_ThongKe_KhachVangLai
AS
SELECT COUNT(DISTINCT CASE WHEN k.SoDienThoai IS NULL THEN k.MaKhachHang END) AS SoKhachVangLai,
    COUNT(CASE WHEN k.SoDienThoai IS NULL THEN 1 END) AS SoDonVangLai,
    COALESCE(SUM(CASE WHEN k.SoDienThoai IS NULL AND d.TrangThaiThanhToan = N'Đã thanh toán'
        THEN d.TongTienThanhToan ELSE 0 END), 0) AS TongDoanhThuVangLai,
    CAST(COALESCE(100.0 * COUNT(CASE WHEN k.SoDienThoai IS NULL THEN 1 END) / NULLIF(COUNT(*), 0), 0)
        AS DECIMAL(7,2)) AS TyTrongDonVangLaiPct
FROM dbo.vw_ThongKe_DonB2C d
JOIN dbo.KHACHHANG k ON k.MaKhachHang = d.MaKhachHang;
GO

CREATE OR ALTER VIEW dbo.vw_ThongKe_PheuDatLich
AS
SELECT COUNT(*) AS SoLuotDatLich,
    COUNT(CASE WHEN TrangThaiDatLich = N'Chờ xác nhận' THEN 1 END) AS SoChoXacNhan,
    COUNT(CASE WHEN TrangThaiDatLich = N'Đã xác nhận' THEN 1 END) AS SoDaXacNhan,
    COUNT(CASE WHEN TrangThaiDatLich = N'Đã hủy' THEN 1 END) AS SoDaHuy,
    COUNT(MaDonGiat) AS SoDaTaoDon
FROM dbo.DATLICHONLINE;
GO


-- Wave 3: Giao nhận, công nợ, kho và thu hồi đồ tồn
CREATE OR ALTER VIEW dbo.vw_ThongKe_HieuSuatShipper
AS
WITH Totals AS (
    SELECT n.MaNhanVien,
        CASE WHEN GROUPING(n.MaNhanVien) = 1 THEN N'Toàn đội Shipper' ELSE n.HoTen END AS TenShipper,
        COUNT(CASE WHEN y.LoaiLuot = N'Lấy đồ tận nơi' THEN 1 END) AS SoLuotLayDo,
        COUNT(CASE WHEN y.LoaiLuot = N'Giao trả tận nơi' THEN 1 END) AS SoLuotGiaoTra,
        COUNT(CASE WHEN y.TrangThaiGiaoNhan IN (N'Đã lấy đồ', N'Giao thành công') THEN 1 END) AS SoLuotThanhCong,
        COUNT(CASE WHEN y.TrangThaiGiaoNhan = N'Giao thất bại' THEN 1 END) AS SoLuotThatBai,
        SUM(CASE WHEN y.TrangThaiGiaoNhan = N'Giao thành công' AND y.MaCaThuHoiCOD IS NULL THEN y.SoTienThuHo ELSE 0 END) AS CODDangGiu,
        COUNT(CASE WHEN y.TrangThaiGiaoNhan = N'Giao thành công' AND y.MaCaThuHoiCOD IS NULL AND y.SoTienThuHo > 0 THEN 1 END) AS SoLuotCODDangGiu
    FROM dbo.NHANVIEN n
    LEFT JOIN dbo.YEUCAUGIAONHAN y ON y.MaNhanVien = n.MaNhanVien AND y.TrangThaiGiaoNhan <> N'Đã hủy'
    WHERE n.VaiTro = N'Nhân viên giao hàng'
    GROUP BY ROLLUP ((n.MaNhanVien, n.HoTen))
)
SELECT MaNhanVien, TenShipper, SoLuotLayDo, SoLuotGiaoTra, SoLuotThanhCong, SoLuotThatBai,
    CAST(COALESCE(100.0 * SoLuotThanhCong / NULLIF(SoLuotThanhCong + SoLuotThatBai, 0), 0) AS DECIMAL(7,2)) AS TyLeThanhCongPct,
    COALESCE(CODDangGiu, 0) AS CODDangGiu, SoLuotCODDangGiu
FROM Totals;
GO

CREATE OR ALTER VIEW dbo.vw_ThongKe_TuoiNoB2B
AS
WITH Aging AS (
    SELECT MaHopDong,
        SUM(CASE WHEN SoNgayQuaHan = 0 THEN ConNo ELSE 0 END) AS TrongHan,
        SUM(CASE WHEN SoNgayQuaHan BETWEEN 1 AND 15 THEN ConNo ELSE 0 END) AS QuaHan1_15,
        SUM(CASE WHEN SoNgayQuaHan BETWEEN 16 AND 30 THEN ConNo ELSE 0 END) AS QuaHan16_30,
        SUM(CASE WHEN SoNgayQuaHan > 30 THEN ConNo ELSE 0 END) AS QuaHanTren30
    FROM dbo.vw_BangKeCongNoB2B
    WHERE TrangThaiThanhToan <> N'Đã thanh toán'
    GROUP BY MaHopDong
)
SELECT h.MaHopDong, h.SoHopDong, h.TenDonVi, h.LoaiDoiTac, h.HanMucCongNo, h.TongCongNoHienTai,
    CAST(COALESCE(100.0 * h.TongCongNoHienTai / NULLIF(h.HanMucCongNo, 0), 0) AS DECIMAL(19,2)) AS TyLeDungHanMucPct,
    h.CongNoChuaChotKy AS NoChuaLenBangKe, COALESCE(a.TrongHan, 0) AS TrongHan,
    COALESCE(a.QuaHan1_15, 0) AS QuaHan1_15, COALESCE(a.QuaHan16_30, 0) AS QuaHan16_30,
    COALESCE(a.QuaHanTren30, 0) AS QuaHanTren30
FROM dbo.vw_HopDongB2B_CongNo h
LEFT JOIN Aging a ON a.MaHopDong = h.MaHopDong;
GO

CREATE OR ALTER VIEW dbo.vw_ThongKe_DuBaoCanKho
AS
WITH Usage30 AS (
    SELECT MaVatTu, SUM(SoLuongXuatDung) AS TongXuat30Ngay
    FROM dbo.SUDUNGVATTU
    WHERE ThoiDiemCapNhat >= DATEADD(DAY, -30, SYSDATETIME()) AND ThoiDiemCapNhat <= SYSDATETIME()
    GROUP BY MaVatTu
), ApprovedPrices AS (
    SELECT c.MaVatTu, c.DonGiaNhap,
        ROW_NUMBER() OVER (PARTITION BY c.MaVatTu ORDER BY p.ThoiDiemNhap DESC, p.MaPhieuNhap DESC) AS ThuTu,
        SUM(c.SoLuongNhap * c.DonGiaNhap) OVER (PARTITION BY c.MaVatTu) /
            SUM(c.SoLuongNhap) OVER (PARTITION BY c.MaVatTu) AS DonGiaNhapBinhQuan
    FROM dbo.CHITIETPHIEUNHAP c
    JOIN dbo.PHIEUNHAPVATTU p ON p.MaPhieuNhap = c.MaPhieuNhap AND p.TrangThaiDuyet = N'Đã duyệt'
)
SELECT v.MaVatTu, v.TenVatTu, v.DonViTinh, v.SoLuongTon, v.MucTonToiThieu,
    COALESCE(u.TongXuat30Ngay, 0) AS TongXuat30Ngay,
    CAST(COALESCE(u.TongXuat30Ngay, 0) / 30.0 AS DECIMAL(24,8)) AS BurnRate30Ngay,
    CAST(FLOOR(v.SoLuongTon * 30.0 / NULLIF(u.TongXuat30Ngay, 0)) AS BIGINT) AS SoNgayConLaiDuKien,
    p.DonGiaNhap AS DonGiaNhapGanNhat, CAST(p.DonGiaNhapBinhQuan AS DECIMAL(18,2)) AS DonGiaNhapBinhQuan
FROM dbo.VATTU v
LEFT JOIN Usage30 u ON u.MaVatTu = v.MaVatTu
LEFT JOIN ApprovedPrices p ON p.MaVatTu = v.MaVatTu AND p.ThuTu = 1;
GO

CREATE OR ALTER VIEW dbo.vw_ThongKe_ChiPhiVatTuTrenKg
AS
WITH MaterialCost AS (
    SELECT COALESCE(SUM(TongXuat30Ngay * DonGiaNhapBinhQuan), 0) AS TongChiPhiVatTu,
        COUNT(CASE WHEN TongXuat30Ngay > 0 AND DonGiaNhapBinhQuan IS NULL THEN 1 END) AS SoVatTuChuaCoGiaNhap
    FROM dbo.vw_ThongKe_DuBaoCanKho
), WeighedOrders AS (
    SELECT COALESCE(SUM(c.SoLuong), 0) AS TongKgDaCan
    FROM dbo.CHITIETDONGIAT c
    JOIN dbo.vw_DichVu v ON v.MaDichVu = c.MaDichVu
    JOIN dbo.DONGIATSAY d ON d.MaDonGiat = c.MaDonGiat
    WHERE v.DonViTinh = N'Kg' AND c.SoLuong > 0 AND d.TrangThaiDon = N'Đã trả hàng'
        AND d.ThoiDiemTraDo BETWEEN DATEADD(DAY, -30, SYSDATETIME()) AND SYSDATETIME()
)
SELECT m.TongChiPhiVatTu, w.TongKgDaCan,
    CAST(m.TongChiPhiVatTu / NULLIF(w.TongKgDaCan, 0) AS DECIMAL(19,2)) AS ChiPhiVatTuTrenKg,
    m.SoVatTuChuaCoGiaNhap
FROM MaterialCost m CROSS JOIN WeighedOrders w;
GO

CREATE OR ALTER VIEW dbo.vw_ThongKe_DoTon6Moc
AS
WITH Totals AS (
    SELECT MocCanhBao, COUNT(*) AS SoDon, SUM(TongTienDon) AS TongGiaTriDon
    FROM dbo.vw_DonGiatQuaHan_3Lop
    WHERE MaThanhLy IS NULL
    GROUP BY MocCanhBao
)
SELECT m.SoNgay AS SoNgayMoc, m.MocQuaHan, COALESCE(t.SoDon, 0) AS SoDon,
    COALESCE(t.TongGiaTriDon, 0) AS TongGiaTriDon
FROM (VALUES (10,N'10 ngày'),(30,N'1 tháng'),(90,N'3 tháng'),(150,N'5 tháng'),(180,N'6 tháng'),(366,N'Quá 1 năm')) m(SoNgay, MocQuaHan)
LEFT JOIN Totals t ON t.MocCanhBao = dbo.fn_PhanLoaiMocQuaHan(m.SoNgay);
GO

CREATE OR ALTER VIEW dbo.vw_ThongKe_ThuHoi2Hand
AS
SELECT h.HinhThucXuLy, COUNT(t.MaThanhLy) AS SoLuong, COALESCE(SUM(t.GiaThanhLy), 0) AS TongThuHoi
FROM (VALUES (N'Bán thanh lý'), (N'Từ thiện'), (N'Tiêu hủy')) h(HinhThucXuLy)
LEFT JOIN dbo.THANHLYDOTON t ON t.HinhThucXuLy = h.HinhThucXuLy
GROUP BY h.HinhThucXuLy;
GO
