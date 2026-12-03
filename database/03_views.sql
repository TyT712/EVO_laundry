-- ============================================================================
-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY
-- FILE 03: HỆ THỐNG KHUNG NHÌN TỔNG HỢP & ĐỐI SOÁT (VIEWS)
-- Loại bỏ dư thừa dữ liệu theo đúng thiết kế báo cáo
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. View Chi tiết từng dòng dịch vụ trong đơn kèm Thành tiền đã xét giá tối thiểu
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
    dv.MucGiaToiThieu,
    dbo.fn_TinhThanhTienDong(ct.SoLuong, ct.DonGiaApDung, dv.MucGiaToiThieu, dv.DonViTinh) AS ThanhTien,
    CASE
        WHEN dv.DonViTinh = N'Kg' AND ct.SoLuong = 0 THEN N'Chờ cân sau giặt'
        WHEN dv.DonViTinh = N'Kg' AND (ct.SoLuong * ct.DonGiaApDung) < dv.MucGiaToiThieu THEN N'Áp mức giá tối thiểu'
        ELSE N'Tính theo khối lượng/số lượng'
    END AS GhiChuTinhGia
FROM dbo.CHITIETDONGIAT ct
INNER JOIN dbo.DICHVU dv ON ct.MaDichVu = dv.MaDichVu;
GO

-- 2. View Tổng hợp Đơn giặt sấy (phục vụ màn hình POS, tra cứu SĐT & in hóa đơn)
CREATE OR ALTER VIEW dbo.vw_DonGiatSay_TongHop
AS
SELECT
    dg.MaDonGiat,
    dg.ThoiDiemTao,
    dg.ThoiGianHenTra,
    dg.ThoiDiemTraDo,
    dg.TrangThaiDon,
    dg.TrangThaiThanhToan,
    dg.PhuongThucThanhToan,
    dg.ThoiDiemThanhToan,
    dg.MaCaLamViec,
    dg.GhiChu,
    kh.MaKhachHang,
    kh.HoTen AS TenKhachHang,
    kh.SoDienThoai AS SoDienThoaiKhach,
    kh.DiaChi AS DiaChiKhach,
    nv.MaNhanVien AS MaNhanVienLap,
    nv.HoTen AS TenNhanVienLap,
    ISNULL(dv.TongTienDichVu, CAST(0 AS DECIMAL(14, 0))) AS TongTienDichVu,
    ISNULL(gn.TongPhiGiaoNhan, CAST(0 AS DECIMAL(14, 0))) AS TongPhiGiaoNhan,
    CAST(ISNULL(dv.TongTienDichVu, 0) + ISNULL(gn.TongPhiGiaoNhan, 0) AS DECIMAL(14, 0)) AS TongTienThanhToan,
    ISNULL(dv.ConChoCanKg, CAST(0 AS BIT)) AS ConChoCanKg
FROM dbo.DONGIATSAY dg
INNER JOIN dbo.KHACHHANG kh ON dg.MaKhachHang = kh.MaKhachHang
INNER JOIN dbo.NHANVIEN nv ON dg.MaNhanVien = nv.MaNhanVien
OUTER APPLY (
    SELECT
        CAST(ISNULL(SUM(
            CASE
                WHEN ct.SoLuong IS NULL OR ct.SoLuong <= 0 THEN 0
                WHEN d.DonViTinh = N'Kg' AND ROUND(ct.SoLuong * ct.DonGiaApDung, 0) < d.MucGiaToiThieu
                    THEN d.MucGiaToiThieu
                ELSE ROUND(ct.SoLuong * ct.DonGiaApDung, 0)
            END
        ), 0) AS DECIMAL(14, 0)) AS TongTienDichVu,
        CAST(ISNULL(MAX(CASE WHEN d.DonViTinh = N'Kg' AND ct.SoLuong = 0 THEN 1 ELSE 0 END), 0) AS BIT) AS ConChoCanKg
    FROM dbo.CHITIETDONGIAT ct
    INNER JOIN dbo.DICHVU d ON ct.MaDichVu = d.MaDichVu
    WHERE ct.MaDonGiat = dg.MaDonGiat
) dv
OUTER APPLY (
    SELECT
        CAST(ISNULL(SUM(yc.PhiGiaoNhan), 0) AS DECIMAL(14, 0)) AS TongPhiGiaoNhan
    FROM dbo.YEUCAUGIAONHAN yc
    WHERE yc.MaDonGiat = dg.MaDonGiat
) gn;
GO

-- 3. View Cảnh báo tồn kho vật tư tiêu hao (Câu 13, 16 Khảo sát)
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

-- 4. View Cảnh báo đồ tồn quá hạn khách chưa đến nhận (Câu 24 Khảo sát)
CREATE OR ALTER VIEW dbo.vw_CanhBaoDoTonQuaHan
AS
SELECT
    dg.MaDonGiat,
    kh.MaKhachHang,
    kh.HoTen AS TenKhachHang,
    kh.SoDienThoai,
    dg.ThoiDiemTao,
    dg.ThoiGianHenTra,
    dg.TrangThaiDon,
    dg.TrangThaiThanhToan,
    dbo.fn_TinhTongThanhToan(dg.MaDonGiat) AS TongTienDon,
    DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME()) AS SoNgayLuuTiem,
    dbo.fn_PhanLoaiMocQuaHan(DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME())) AS MocCanhBao
FROM dbo.DONGIATSAY dg
INNER JOIN dbo.KHACHHANG kh ON dg.MaKhachHang = kh.MaKhachHang
WHERE dg.ThoiDiemTraDo IS NULL
  AND dg.TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy')
  AND DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME()) >= 10;
GO

-- 5. View Đối soát Ca làm việc & Chênh lệch tiền mặt bàn giao (Câu 18, 25, 30 Khảo sát)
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
    ISNULL(tk.TongSoDonThuTien, 0) AS TongSoDonThuTien,
    ISNULL(tk.DoanhThuTienMatThucTinh, CAST(0 AS DECIMAL(14, 0))) AS DoanhThuTienMatTinhToan,
    ISNULL(tk.DoanhThuChuyenKhoan, CAST(0 AS DECIMAL(14, 0))) AS DoanhThuChuyenKhoan,
    clv.SoTienTheoSo,
    clv.SoTienThucNhan,
    CASE
        WHEN clv.SoTienThucNhan IS NULL THEN NULL
        ELSE (clv.SoTienThucNhan - clv.SoTienTheoSo)
    END AS ChenhLechTienMat,
    clv.ThoiGianBanGiao,
    clv.TrangThaiChotCa
FROM dbo.CALAMVIEC clv
INNER JOIN dbo.CA c ON clv.MaCa = c.MaCa
INNER JOIN dbo.NHANVIEN nv ON clv.MaNhanVien = nv.MaNhanVien
OUTER APPLY (
    SELECT
        COUNT(*) AS TongSoDonThuTien,
        CAST(ISNULL(SUM(CASE WHEN dg.PhuongThucThanhToan = N'Tiền mặt'
                 THEN ISNULL(dv.TongTienDichVu, 0) + ISNULL(gn.TongPhiGiaoNhan, 0) ELSE 0 END), 0) AS DECIMAL(14, 0)) AS DoanhThuTienMatThucTinh,
        CAST(ISNULL(SUM(CASE WHEN dg.PhuongThucThanhToan = N'Chuyển khoản'
                 THEN ISNULL(dv.TongTienDichVu, 0) + ISNULL(gn.TongPhiGiaoNhan, 0) ELSE 0 END), 0) AS DECIMAL(14, 0)) AS DoanhThuChuyenKhoan
    FROM dbo.DONGIATSAY dg
    OUTER APPLY (
        SELECT
            CAST(ISNULL(SUM(
                CASE
                    WHEN ct.SoLuong IS NULL OR ct.SoLuong <= 0 THEN 0
                    WHEN d.DonViTinh = N'Kg' AND ROUND(ct.SoLuong * ct.DonGiaApDung, 0) < d.MucGiaToiThieu
                        THEN d.MucGiaToiThieu
                    ELSE ROUND(ct.SoLuong * ct.DonGiaApDung, 0)
                END
            ), 0) AS DECIMAL(14, 0)) AS TongTienDichVu
        FROM dbo.CHITIETDONGIAT ct
        INNER JOIN dbo.DICHVU d ON ct.MaDichVu = d.MaDichVu
        WHERE ct.MaDonGiat = dg.MaDonGiat
    ) dv
    OUTER APPLY (
        SELECT
            CAST(ISNULL(SUM(yc.PhiGiaoNhan), 0) AS DECIMAL(14, 0)) AS TongPhiGiaoNhan
        FROM dbo.YEUCAUGIAONHAN yc
        WHERE yc.MaDonGiat = dg.MaDonGiat
    ) gn
    WHERE dg.MaCaLamViec = clv.MaCaLamViec
      AND dg.TrangThaiThanhToan = N'Đã thanh toán'
) tk;
GO

-- 6. View Dành riêng cho Nhân viên giao hàng (chỉ hiển thị thông tin cần thiết + chống thu 2 lần)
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
        WHEN dg.TrangThaiThanhToan = N'Đã thanh toán' THEN CAST(0 AS DECIMAL(14, 0))
        ELSE yc.SoTienThuHo
    END AS SoTienCanThuHo,
    dg.TrangThaiThanhToan,
    yc.TrangThaiGiaoNhan,
    yc.ThoiDiemCapNhat,
    yc.GhiChu,
    yc.MaNhanVien AS MaNhanVienGiaoHang,
    nv.HoTen AS TenNhanVienGiaoHang
FROM dbo.YEUCAUGIAONHAN yc
INNER JOIN dbo.DONGIATSAY dg ON yc.MaDonGiat = dg.MaDonGiat
INNER JOIN dbo.KHACHHANG kh ON dg.MaKhachHang = kh.MaKhachHang
LEFT JOIN dbo.NHANVIEN nv ON yc.MaNhanVien = nv.MaNhanVien;
GO

-- 7. View Báo cáo Tài chính Doanh thu - Chi phí vật tư - Chi phí bồi thường theo Ngày (Câu 25 Khảo sát)
CREATE OR ALTER VIEW dbo.vw_BaoCaoTaiChinhTheoNgay
AS
WITH DongTaiChinh AS (
    SELECT
        CAST(dg.ThoiDiemThanhToan AS DATE) AS NgayBaoCao,
        1 AS SoDonDaThanhToan,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuDichVu,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuGiaoNhan,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiBoiThuong
    FROM dbo.DONGIATSAY dg
    WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.ThoiDiemThanhToan IS NOT NULL

    UNION ALL

    SELECT
        CAST(dg.ThoiDiemThanhToan AS DATE) AS NgayBaoCao,
        0 AS SoDonDaThanhToan,
        CAST(
            CASE
                WHEN ct.SoLuong IS NULL OR ct.SoLuong <= 0 THEN 0
                WHEN dv.DonViTinh = N'Kg' AND ROUND(ct.SoLuong * ct.DonGiaApDung, 0) < dv.MucGiaToiThieu
                    THEN dv.MucGiaToiThieu
                ELSE ROUND(ct.SoLuong * ct.DonGiaApDung, 0)
            END AS DECIMAL(14, 0)
        ) AS DoanhThuDichVu,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuGiaoNhan,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiBoiThuong
    FROM dbo.DONGIATSAY dg
    INNER JOIN dbo.CHITIETDONGIAT ct ON dg.MaDonGiat = ct.MaDonGiat
    INNER JOIN dbo.DICHVU dv ON ct.MaDichVu = dv.MaDichVu
    WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.ThoiDiemThanhToan IS NOT NULL

    UNION ALL

    SELECT
        CAST(dg.ThoiDiemThanhToan AS DATE) AS NgayBaoCao,
        0 AS SoDonDaThanhToan,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuDichVu,
        CAST(ISNULL(yc.PhiGiaoNhan, 0) AS DECIMAL(14, 0)) AS DoanhThuGiaoNhan,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiBoiThuong
    FROM dbo.DONGIATSAY dg
    INNER JOIN dbo.YEUCAUGIAONHAN yc ON dg.MaDonGiat = yc.MaDonGiat
    WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.ThoiDiemThanhToan IS NOT NULL

    UNION ALL

    SELECT
        CAST(pn.ThoiDiemNhap AS DATE) AS NgayBaoCao,
        0 AS SoDonDaThanhToan,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuDichVu,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuGiaoNhan,
        CAST(ROUND(ct.SoLuongNhap * ct.DonGiaNhap, 0) AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiBoiThuong
    FROM dbo.PHIEUNHAPVATTU pn
    INNER JOIN dbo.CHITIETPHIEUNHAP ct ON pn.MaPhieuNhap = ct.MaPhieuNhap
    WHERE pn.TrangThaiDuyet = N'Đã duyệt'

    UNION ALL

    SELECT
        CAST(sc.ThoiDiemGhiNhan AS DATE) AS NgayBaoCao,
        0 AS SoDonDaThanhToan,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuDichVu,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuGiaoNhan,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(sc.MucTienBoiThuong AS DECIMAL(14, 0)) AS ChiPhiBoiThuong
    FROM dbo.SUCOBOITHUONG sc
    WHERE sc.TrangThaiXuLy = N'Đã đền bù'
)
SELECT
    NgayBaoCao,
    SUM(SoDonDaThanhToan) AS SoDonDaThanhToan,
    SUM(DoanhThuDichVu) AS DoanhThuDichVu,
    SUM(DoanhThuGiaoNhan) AS DoanhThuGiaoNhan,
    SUM(DoanhThuDichVu) + SUM(DoanhThuGiaoNhan) AS TongDoanhThu,
    SUM(ChiPhiNhapVatTu) AS ChiPhiNhapVatTu,
    SUM(ChiPhiBoiThuong) AS ChiPhiBoiThuong,
    SUM(DoanhThuDichVu) + SUM(DoanhThuGiaoNhan) - SUM(ChiPhiNhapVatTu) - SUM(ChiPhiBoiThuong) AS LoiNhuanThuan
FROM DongTaiChinh
GROUP BY NgayBaoCao;
GO

PRINT N'==> [03] Đã tạo thành công 7 View tổng hợp, đối soát ca, cảnh báo kho/quá hạn và báo cáo tài chính.';
GO
