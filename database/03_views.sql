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
    ct.MucGiaToiThieuApDung AS MucGiaToiThieu,
    ct.MucGiaToiThieuApDung,
    dbo.fn_TinhThanhTienDong(ct.SoLuong, ct.DonGiaApDung, ct.MucGiaToiThieuApDung, dv.DonViTinh) AS ThanhTien,
    CASE
        WHEN dv.DonViTinh = N'Kg' AND ct.SoLuong = 0 THEN N'Chờ cân sau giặt'
        WHEN dv.DonViTinh = N'Kg' AND ROUND(ct.SoLuong * ct.DonGiaApDung, 0) < ct.MucGiaToiThieuApDung THEN N'Áp mức giá tối thiểu'
        ELSE N'Tính theo khối lượng/số lượng'
    END AS GhiChuTinhGia
FROM dbo.CHITIETDONGIAT ct
INNER JOIN dbo.vw_DichVu dv ON ct.MaDichVu = dv.MaDichVu;
GO

-- 2. View Tổng hợp Đơn giặt sấy (phục vụ màn hình POS, tra cứu SĐT & in hóa đơn)
CREATE OR ALTER VIEW dbo.vw_DonGiatSay_TongHop
AS
SELECT
    dg.MaDonGiat,
    dg.MaTraCuu,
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
    dg.GhiChu,
    kh.MaKhachHang,
    kh.HoTen AS TenKhachHang,
    kh.SoDienThoai AS SoDienThoaiKhach,
    kh.DiaChi AS DiaChiKhach,
    nv.MaNhanVien AS MaNhanVienLap,
    nv.HoTen AS TenNhanVienLap,
    ISNULL(tt.TongTienDichVu, CAST(0 AS DECIMAL(14, 0))) AS TongTienDichVu,
    ISNULL(tt.TongPhiGiaoNhan, CAST(0 AS DECIMAL(14, 0))) AS TongPhiGiaoNhan,
    ISNULL(tt.SoTienGiamTuGoi, CAST(0 AS DECIMAL(14, 0))) AS SoTienGiamTuGoi,
    ISNULL(tt.SoTienGiamKhuyenMai, CAST(0 AS DECIMAL(14, 0))) AS SoTienGiamKhuyenMai,
    ISNULL(tt.TongTienThanhToan, CAST(0 AS DECIMAL(14, 0))) AS TongTienThanhToan,
    ISNULL(tt.ConChoCanKg, CAST(0 AS BIT)) AS ConChoCanKg
FROM dbo.vw_DonGiatSay_Nguon dg
INNER JOIN dbo.KHACHHANG kh ON dg.MaKhachHang = kh.MaKhachHang
INNER JOIN dbo.NHANVIEN nv ON dg.MaNhanVien = nv.MaNhanVien
LEFT JOIN dbo.HOPDONGB2B hd ON dg.MaHopDong = hd.MaHopDong
OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(dg.MaDonGiat) tt;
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
FROM dbo.vw_DonGiatSay_Nguon dg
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
    ISNULL(tk.DoanhThuTienMatThucTinh, CAST(0 AS DECIMAL(14, 0)))
        + ISNULL(gh.TienMatGiaHan, CAST(0 AS DECIMAL(14, 0)))
        + ISNULL(tl.TienMatThanhLy, CAST(0 AS DECIMAL(14, 0)))
        + ISNULL(nv_vi.TienMatNapVi, CAST(0 AS DECIMAL(14, 0)))
        + ISNULL(gt.TienMatGoiThang, CAST(0 AS DECIMAL(14, 0)))
        + ISNULL(b2b.TienMatB2B, CAST(0 AS DECIMAL(14, 0))) AS DoanhThuTienMatTinhToan,
    ISNULL(tk.DoanhThuChuyenKhoan, CAST(0 AS DECIMAL(14, 0)))
        + ISNULL(gh.ChuyenKhoanGiaHan, CAST(0 AS DECIMAL(14, 0)))
        + ISNULL(tl.ChuyenKhoanThanhLy, CAST(0 AS DECIMAL(14, 0)))
        + ISNULL(nv_vi.ChuyenKhoanNapVi, CAST(0 AS DECIMAL(14, 0)))
        + ISNULL(gt.ChuyenKhoanGoiThang, CAST(0 AS DECIMAL(14, 0)))
        + ISNULL(b2b.ChuyenKhoanB2B, CAST(0 AS DECIMAL(14, 0))) AS DoanhThuChuyenKhoan,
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
                 THEN ISNULL(tt.TongTienThanhToan, 0) ELSE 0 END), 0) AS DECIMAL(14, 0)) AS DoanhThuTienMatThucTinh,
        CAST(ISNULL(SUM(CASE WHEN dg.PhuongThucThanhToan = N'Chuyển khoản'
                 THEN ISNULL(tt.TongTienThanhToan, 0) ELSE 0 END), 0) AS DECIMAL(14, 0)) AS DoanhThuChuyenKhoan
    FROM dbo.vw_DonGiatSay_Nguon dg
    OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(dg.MaDonGiat) tt
    WHERE dg.MaCaLamViec = clv.MaCaLamViec
      AND dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.TrangThaiDon <> N'Đã hủy'
      AND dg.MaHopDong IS NULL
) tk
OUTER APPLY (
    SELECT
        CAST(ISNULL(SUM(CASE WHEN g.PhuongThucThanhToan = N'Tiền mặt' THEN g.PhiLuuKho ELSE 0 END), 0) AS DECIMAL(14, 0)) AS TienMatGiaHan,
        CAST(ISNULL(SUM(CASE WHEN g.PhuongThucThanhToan = N'Chuyển khoản' THEN g.PhiLuuKho ELSE 0 END), 0) AS DECIMAL(14, 0)) AS ChuyenKhoanGiaHan
    FROM dbo.vw_GiaHanLuuKho g
    WHERE g.MaCaLamViec = clv.MaCaLamViec
      AND g.TrangThaiThanhToan = N'Đã thanh toán'
) gh
OUTER APPLY (
    SELECT
        CAST(ISNULL(SUM(CASE WHEN b.PhuongThucThanhToan = N'Tiền mặt' THEN b.SoTienThu ELSE 0 END), 0) AS DECIMAL(14, 0)) AS TienMatThanhLy,
        CAST(ISNULL(SUM(CASE WHEN b.PhuongThucThanhToan = N'Chuyển khoản' THEN b.SoTienThu ELSE 0 END), 0) AS DECIMAL(14, 0)) AS ChuyenKhoanThanhLy
    FROM dbo.vw_DonBanThanhLy b
    WHERE b.MaCaLamViec = clv.MaCaLamViec
) tl
OUTER APPLY (
    SELECT
        CAST(ISNULL(SUM(CASE WHEN v.PhuongThucThanhToan = N'Tiền mặt' THEN v.SoTien ELSE 0 END), 0) AS DECIMAL(14, 0)) AS TienMatNapVi,
        CAST(ISNULL(SUM(CASE WHEN v.PhuongThucThanhToan = N'Chuyển khoản' THEN v.SoTien ELSE 0 END), 0) AS DECIMAL(14, 0)) AS ChuyenKhoanNapVi
    FROM dbo.GIAODICHVI v
    WHERE v.MaCaLamViec = clv.MaCaLamViec
      AND v.LoaiGiaoDich = N'Nạp ví'
) nv_vi
OUTER APPLY (
    SELECT
        CAST(ISNULL(SUM(CASE WHEN dk.PhuongThucThanhToan = N'Tiền mặt' THEN dk.GiaMuaThucTe ELSE 0 END), 0) AS DECIMAL(14, 0)) AS TienMatGoiThang,
        CAST(ISNULL(SUM(CASE WHEN dk.PhuongThucThanhToan = N'Chuyển khoản' THEN dk.GiaMuaThucTe ELSE 0 END), 0) AS DECIMAL(14, 0)) AS ChuyenKhoanGoiThang
    FROM dbo.DANGKYGOIGIAT dk
    WHERE dk.MaCaLamViec = clv.MaCaLamViec
      AND dk.TrangThai <> N'Đã hủy'
) gt
OUTER APPLY (
    SELECT
        CAST(ISNULL(SUM(CASE WHEN tt.PhuongThucThanhToan = N'Tiền mặt' THEN tt.SoTienThanhToan ELSE 0 END), 0) AS DECIMAL(14, 0)) AS TienMatB2B,
        CAST(ISNULL(SUM(CASE WHEN tt.PhuongThucThanhToan = N'Chuyển khoản' THEN tt.SoTienThanhToan ELSE 0 END), 0) AS DECIMAL(14, 0)) AS ChuyenKhoanB2B
    FROM dbo.THANHTOANBANGKEB2B tt
    WHERE tt.MaCaLamViec = clv.MaCaLamViec
) b2b;
GO

-- 6. View Dành riêng cho Nhân viên giao hàng (chỉ hiển thị thông tin cần thiết + chống thu 2 lần + cô lập phạm vi theo Role)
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
    yc.MaNhanVien AS MaNhanVienGiaoHang,
    nv.HoTen AS TenNhanVienGiaoHang
FROM dbo.YEUCAUGIAONHAN yc
INNER JOIN dbo.vw_DonGiatSay_Nguon dg ON yc.MaDonGiat = dg.MaDonGiat
INNER JOIN dbo.KHACHHANG kh ON dg.MaKhachHang = kh.MaKhachHang
LEFT JOIN dbo.NHANVIEN nv ON yc.MaNhanVien = nv.MaNhanVien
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

-- 7. View Báo cáo Tài chính Doanh thu - Chi phí vật tư - Chi phí bồi thường theo Ngày (Câu 25 Khảo sát)
CREATE OR ALTER VIEW dbo.vw_BaoCaoTaiChinhTheoNgay
AS
WITH DongTaiChinh AS (
    SELECT
        CAST(dg.ThoiDiemThanhToan AS DATE) AS NgayBaoCao,
        1 AS SoDonDaThanhToan,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuDichVu,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuGiaoNhan,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiBoiThuong
    FROM dbo.vw_DonGiatSay_Nguon dg
    WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.TrangThaiDon <> N'Đã hủy'
      AND dg.MaHopDong IS NULL
      AND dg.ThoiDiemThanhToan IS NOT NULL

    UNION ALL

    SELECT
        CAST(dg.ThoiDiemThanhToan AS DATE) AS NgayBaoCao,
        0 AS SoDonDaThanhToan,
        CAST(
            CASE
                WHEN ct.SoLuong IS NULL OR ct.SoLuong <= 0 THEN 0
                WHEN dv.DonViTinh = N'Kg' AND ROUND(ct.SoLuong * ct.DonGiaApDung, 0) < ct.MucGiaToiThieuApDung
                    THEN ct.MucGiaToiThieuApDung
                ELSE ROUND(ct.SoLuong * ct.DonGiaApDung, 0)
            END AS DECIMAL(14, 0)
        ) AS DoanhThuDichVu,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuGiaoNhan,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiBoiThuong
    FROM dbo.vw_DonGiatSay_Nguon dg
    INNER JOIN dbo.CHITIETDONGIAT ct ON dg.MaDonGiat = ct.MaDonGiat
    INNER JOIN dbo.vw_DichVu dv ON ct.MaDichVu = dv.MaDichVu
    WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.TrangThaiDon <> N'Đã hủy'
      AND dg.MaHopDong IS NULL
      AND dg.ThoiDiemThanhToan IS NOT NULL

    UNION ALL

    SELECT
        CAST(dg.ThoiDiemThanhToan AS DATE) AS NgayBaoCao,
        0 AS SoDonDaThanhToan,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuDichVu,
        CAST(ISNULL(yc.PhiGiaoNhan, 0) AS DECIMAL(14, 0)) AS DoanhThuGiaoNhan,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiBoiThuong
    FROM dbo.vw_DonGiatSay_Nguon dg
    INNER JOIN dbo.YEUCAUGIAONHAN yc ON dg.MaDonGiat = yc.MaDonGiat
    WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.TrangThaiDon <> N'Đã hủy'
      AND dg.MaHopDong IS NULL
      AND dg.ThoiDiemThanhToan IS NOT NULL

    UNION ALL

    SELECT
        CAST(pn.ThoiDiemNhap AS DATE) AS NgayBaoCao,
        0 AS SoDonDaThanhToan,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuDichVu,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuGiaoNhan,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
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
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(sc.MucTienBoiThuong AS DECIMAL(14, 0)) AS ChiPhiBoiThuong
    FROM dbo.SUCOBOITHUONG sc
    WHERE sc.TrangThaiXuLy = N'Đã đền bù'

    UNION ALL

    SELECT
        CAST(g.ThoiDiemTao AS DATE) AS NgayBaoCao,
        0 AS SoDonDaThanhToan,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuDichVu,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuGiaoNhan,
        CAST(g.PhiLuuKho AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiBoiThuong
    FROM dbo.vw_GiaHanLuuKho g
    WHERE g.TrangThaiThanhToan = N'Đã thanh toán' AND g.PhiLuuKho > 0

    UNION ALL

    SELECT
        CAST(b.ThoiDiemBan AS DATE) AS NgayBaoCao,
        0 AS SoDonDaThanhToan,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuDichVu,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuGiaoNhan,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
        CAST(b.SoTienThu AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiBoiThuong
    FROM dbo.vw_DonBanThanhLy b

    UNION ALL

    SELECT
        CAST(tt.ThoiDiemThu AS DATE) AS NgayBaoCao,
        0 AS SoDonDaThanhToan,
        CAST(tt.SoTienThanhToan AS DECIMAL(14, 0)) AS DoanhThuDichVu,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuGiaoNhan,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiBoiThuong
    FROM dbo.THANHTOANBANGKEB2B tt
)
SELECT
    NgayBaoCao,
    SUM(SoDonDaThanhToan) AS SoDonDaThanhToan,
    SUM(DoanhThuDichVu) AS DoanhThuDichVu,
    SUM(DoanhThuGiaoNhan) AS DoanhThuGiaoNhan,
    SUM(DoanhThuLuuKho) AS DoanhThuLuuKho,
    SUM(DoanhThuThanhLy) AS DoanhThuThanhLy,
    SUM(DoanhThuDichVu) + SUM(DoanhThuGiaoNhan) + SUM(DoanhThuLuuKho) + SUM(DoanhThuThanhLy) AS TongDoanhThu,
    SUM(ChiPhiNhapVatTu) AS ChiPhiNhapVatTu,
    SUM(ChiPhiBoiThuong) AS ChiPhiBoiThuong,
    SUM(DoanhThuDichVu) + SUM(DoanhThuGiaoNhan) + SUM(DoanhThuLuuKho) + SUM(DoanhThuThanhLy)
        - SUM(ChiPhiNhapVatTu) - SUM(ChiPhiBoiThuong) AS LoiNhuanThuan
FROM DongTaiChinh
GROUP BY NgayBaoCao;
GO

-- 8. View Đồ tồn quá hạn v2 (Phí lưu kho + Gia hạn + Tiến độ liên hệ 3 ngày + Mở khóa xử lý)
CREATE OR ALTER VIEW dbo.vw_DoTonQuaHan_ChiTietV2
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
    dbo.fn_TinhTongThanhToan(dg.MaDonGiat) AS TongTienDon,
    DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME()) AS SoNgayLuuTiem,
    dbo.fn_PhanLoaiMocQuaHan(DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME())) AS MocCanhBao,
    dbo.fn_TinhPhiLuuKho(dg.MaDonGiat, CAST(SYSDATETIME() AS DATE)) AS PhiLuuKhoDuKien,
    gh.GiaHanDenNgay,
    ISNULL(gh.TongPhiGiaHanDaThu, CAST(0 AS DECIMAL(14, 0))) AS TongPhiGiaHanDaThu,
    ISNULL(lh.SoLanLienHe, 0) AS SoLanLienHe,
    ISNULL(lh.SoNgayLienHeKhacNhau, 0) AS SoNgayLienHeKhacNhau,
    lh.LanLienHeGanNhat,
    ISNULL(lh.DaXacNhanBoDo, CAST(0 AS BIT)) AS DaXacNhanBoDo,
    sp.MaDotXuLyGanNhat,
    sp.HinhThucXuLyGanNhat,
    sp.TrangThaiXuLyDoTon,
    CAST(
        CASE
            WHEN DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME()) >= 365
                 AND (gh.GiaHanDenNgay IS NULL OR gh.GiaHanDenNgay < CAST(SYSDATETIME() AS DATE))
                 AND (ISNULL(lh.SoNgayLienHeKhacNhau, 0) >= 3 OR ISNULL(lh.DaXacNhanBoDo, 0) = 1)
                 AND sp.MaDotXuLyGanNhat IS NULL
                THEN 1
            ELSE 0
        END AS BIT
    ) AS DuDieuKienXuLy
FROM dbo.vw_DonGiatSay_Nguon dg
INNER JOIN dbo.KHACHHANG kh ON dg.MaKhachHang = kh.MaKhachHang
OUTER APPLY (
    SELECT
        MAX(g.DenNgay) AS GiaHanDenNgay,
        CAST(ISNULL(SUM(g.PhiLuuKho), 0) AS DECIMAL(14, 0)) AS TongPhiGiaHanDaThu
    FROM dbo.vw_GiaHanLuuKho g
    WHERE g.MaDonGiat = dg.MaDonGiat
      AND g.TrangThaiThanhToan = N'Đã thanh toán'
) gh
OUTER APPLY (
    SELECT
        COUNT(*) AS SoLanLienHe,
        COUNT(DISTINCT CAST(l.ThoiDiemLienHe AS DATE)) AS SoNgayLienHeKhacNhau,
        MAX(l.ThoiDiemLienHe) AS LanLienHeGanNhat,
        CAST(MAX(CASE WHEN l.KetQuaLienHe = N'Khách xác nhận bỏ đồ' THEN 1 ELSE 0 END) AS BIT) AS DaXacNhanBoDo
    FROM dbo.LICHSULIENHEQUAHAN l
    WHERE l.MaDonGiat = dg.MaDonGiat
) lh
OUTER APPLY (
    SELECT TOP (1)
        s.MaDotXuLy AS MaDotXuLyGanNhat,
        s.HinhThucXuLy AS HinhThucXuLyGanNhat,
        s.TrangThaiBan AS TrangThaiXuLyDoTon
    FROM dbo.SANPHAMTHANHLY s
    INNER JOIN dbo.DOTXULYDOTON d ON s.MaDotXuLy = d.MaDotXuLy
    WHERE s.MaDonGiat = dg.MaDonGiat
      AND d.TrangThaiDuyet <> N'Đã hủy'
      AND s.TrangThaiBan <> N'Đã hủy'
    ORDER BY s.ThoiDiemCapNhat DESC
) sp
WHERE dg.ThoiDiemTraDo IS NULL
  AND dg.TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy')
  AND DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME()) >= 10;
GO

-- 9. View Kệ Thanh lý 2hand & Nhật ký xử lý đồ tồn (4 đầu ra + đối trừ công nợ đơn cũ)
CREATE OR ALTER VIEW dbo.vw_KeThanhLy2Hand
AS
SELECT
    s.MaSanPhamTL,
    s.MaDotXuLy,
    d.NgayLap AS NgayLapDot,
    d.TrangThaiDuyet AS TrangThaiDot,
    d.MaNhanVienLap,
    nvLap.HoTen AS TenNhanVienLapDot,
    d.MaChuTiemDuyet,
    nvDuyet.HoTen AS TenChuTiemDuyet,
    d.ThoiDiemDuyet,
    s.MaDonGiat,
    kh.HoTen AS TenKhachHangCu,
    kh.SoDienThoai AS SoDienThoaiKhachCu,
    dg.TrangThaiThanhToan AS TrangThaiTTDonCu,
    dbo.fn_TinhTongThanhToan(dg.MaDonGiat) AS TongTienDonCu,
    s.HinhThucXuLy,
    s.TenMoTaMonDo,
    s.PhanLoaiDo,
    s.HinhAnhUrl,
    s.GiaNiemYetTL,
    s.KhoiLuongKg,
    s.TrangThaiBan,
    s.DonViNhanTuThien,
    s.ThoiDiemCapNhat,
    b.MaDonTL,
    b.SoTienThu,
    b.PhuongThucThanhToan AS PhuongThucBan,
    b.ThoiDiemBan,
    b.TenKhachMua,
    b.SoTienBuPhiGiatCu,
    b.SoTienDoanhThuPhu,
    b.MaCaLamViec AS MaCaBan,
    nvBan.HoTen AS TenNhanVienBan
FROM dbo.SANPHAMTHANHLY s
INNER JOIN dbo.DOTXULYDOTON d ON s.MaDotXuLy = d.MaDotXuLy
INNER JOIN dbo.vw_DonGiatSay_Nguon dg ON s.MaDonGiat = dg.MaDonGiat
INNER JOIN dbo.KHACHHANG kh ON dg.MaKhachHang = kh.MaKhachHang
INNER JOIN dbo.NHANVIEN nvLap ON d.MaNhanVienLap = nvLap.MaNhanVien
LEFT JOIN dbo.NHANVIEN nvDuyet ON d.MaChuTiemDuyet = nvDuyet.MaNhanVien
LEFT JOIN dbo.vw_DonBanThanhLy b ON s.MaSanPhamTL = b.MaSanPhamTL
LEFT JOIN dbo.NHANVIEN nvBan ON b.MaNhanVienBan = nvBan.MaNhanVien;
GO

-- 10. View Hồ sơ Thành viên (Hạng, Điểm tích lũy, Số dư ví & Tổng Kg gói tháng còn lại - v2 Phase 2)
CREATE OR ALTER VIEW dbo.vw_KhachHangThanhVien
AS
SELECT
    kh.MaKhachHang,
    kh.HoTen,
    kh.SoDienThoai,
    kh.DiaChi,
    ISNULL(tk.HangThanhVien, N'Đồng') AS HangThanhVien,
    ISNULL(tk.DiemTichLuy, 0) AS DiemTichLuy,
    ISNULL(tk.SoDuVi, CAST(0 AS DECIMAL(14, 0))) AS SoDuVi,
    tk.NgayCapNhat AS NgayCapNhatThanhVien,
    ISNULL(goi.SoGoiHieuLuc, 0) AS SoGoiHieuLuc,
    ISNULL(goi.TongKgConLai, CAST(0 AS DECIMAL(10, 2))) AS TongKgConLai,
    goi.HanGoiXaNhat,
    ISNULL(don.TongSoDon, 0) AS TongSoDon
FROM dbo.KHACHHANG kh
LEFT JOIN dbo.vw_TaiKhoanThanhVien tk ON kh.MaKhachHang = tk.MaKhachHang
OUTER APPLY (
    SELECT
        COUNT(*) AS SoGoiHieuLuc,
        CAST(ISNULL(SUM(d.SoKgConLai), 0) AS DECIMAL(10, 2)) AS TongKgConLai,
        MAX(d.NgayHetHan) AS HanGoiXaNhat
    FROM dbo.DANGKYGOIGIAT d
    WHERE d.MaKhachHang = kh.MaKhachHang
      AND d.TrangThai = N'Đang hiệu lực'
      AND d.NgayHetHan >= CAST(SYSDATETIME() AS DATE)
      AND d.SoKgConLai > 0
) goi
OUTER APPLY (
    SELECT COUNT(*) AS TongSoDon
    FROM dbo.vw_DonGiatSay_Nguon dg
    WHERE dg.MaKhachHang = kh.MaKhachHang
      AND dg.TrangThaiDon <> N'Đã hủy'
) don;
GO

-- 11. View Tổng hợp Hợp đồng B2B & Công nợ thực tế (v2 Phase 3)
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
    CAST(hd.HanMucCongNo - (ISNULL(openOrd.CongNoChuaChotKy, 0) + ISNULL(stmt.CongNoBangKeChuaThu, 0)) AS DECIMAL(14, 0)) AS HanMucConLai,
    ISNULL(gia.SoDichVuGiaRieng, 0) AS SoDichVuGiaRieng
FROM dbo.HOPDONGB2B hd
INNER JOIN dbo.KHACHHANG kh ON hd.MaKhachHang = kh.MaKhachHang
OUTER APPLY (
    SELECT COUNT(*) AS SoDichVuGiaRieng
    FROM dbo.BANGGIAB2B bg
    WHERE bg.MaHopDong = hd.MaHopDong
) gia
OUTER APPLY (
    SELECT
        COUNT(*) AS SoDonChuaChotKy,
        CAST(ISNULL(SUM(tt.TongTienThanhToan), 0) AS DECIMAL(14, 0)) AS CongNoChuaChotKy
    FROM dbo.vw_DonGiatSay_Nguon dg
    OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(dg.MaDonGiat) tt
    WHERE dg.MaHopDong = hd.MaHopDong
      AND dg.MaBangKe IS NULL
      AND dg.TrangThaiThanhToan = N'Ghi nợ B2B'
      AND dg.TrangThaiDon <> N'Đã hủy'
) openOrd
OUTER APPLY (
    SELECT
        COUNT(*) AS SoBangKeChuaTatToan,
        CAST(ISNULL(SUM(bk.TongPhaiThu - bk.DaThanhToan), 0) AS DECIMAL(14, 0)) AS CongNoBangKeChuaThu
    FROM dbo.vw_BangKeCongNoB2B bk
    WHERE bk.MaHopDong = hd.MaHopDong
      AND bk.TrangThaiThanhToan <> N'Đã thanh toán'
) stmt;
GO

-- 12. View Báo cáo Lãi/Lỗ P&L hàng tháng (v2 Phase 4: Toàn bộ nguồn thu & chi phí thực tế)
CREATE OR ALTER VIEW dbo.vw_BaoCaoPnLThang
AS
WITH DongPnL AS (
    -- 1. Doanh thu đơn lẻ B2C đã thanh toán (sau khấu trừ gói tháng & mã giảm giá)
    SELECT
        CONVERT(CHAR(7), dg.ThoiDiemThanhToan, 120) AS ThangNam,
        CAST(ISNULL(tt.TongTienThanhToan, 0) AS DECIMAL(14, 0)) AS DoanhThuB2C,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuGoiThang,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuB2B,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiVatTu,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiVanHanh,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiBoiThuong,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiLuong
    FROM dbo.vw_DonGiatSay_Nguon dg
    OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(dg.MaDonGiat) tt
    WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.TrangThaiDon <> N'Đã hủy'
      AND dg.MaHopDong IS NULL
      AND dg.ThoiDiemThanhToan IS NOT NULL

    UNION ALL

    -- 2. Doanh thu bán Gói giặt tháng
    SELECT
        CONVERT(CHAR(7), dk.ThoiDiemDangKy, 120),
        0, CAST(dk.GiaMuaThucTe AS DECIMAL(14, 0)), 0, 0, 0, 0, 0, 0, 0
    FROM dbo.DANGKYGOIGIAT dk
    WHERE dk.TrangThai <> N'Đã hủy'

    UNION ALL

    -- 3. Doanh thu thực thu Bảng kê công nợ B2B
    SELECT
        CONVERT(CHAR(7), ttbk.ThoiDiemThu, 120),
        0, 0, CAST(ttbk.SoTienThanhToan AS DECIMAL(14, 0)), 0, 0, 0, 0, 0, 0
    FROM dbo.THANHTOANBANGKEB2B ttbk

    UNION ALL

    -- 4. Doanh thu Phí lưu kho gia hạn
    SELECT
        CONVERT(CHAR(7), gh.ThoiDiemTao, 120),
        0, 0, 0, CAST(gh.PhiLuuKho AS DECIMAL(14, 0)), 0, 0, 0, 0, 0
    FROM dbo.vw_GiaHanLuuKho gh
    WHERE gh.TrangThaiThanhToan = N'Đã thanh toán'

    UNION ALL

    -- 5. Doanh thu Kệ thanh lý 2hand / tái chế vải
    SELECT
        CONVERT(CHAR(7), tl.ThoiDiemBan, 120),
        0, 0, 0, 0, CAST(tl.SoTienThu AS DECIMAL(14, 0)), 0, 0, 0, 0
    FROM dbo.vw_DonBanThanhLy tl

    UNION ALL

    -- 6. Chi phí nhập vật tư (Phiếu đã duyệt)
    SELECT
        CONVERT(CHAR(7), pn.ThoiDiemNhap, 120),
        0, 0, 0, 0, 0, CAST(ROUND(ctpn.SoLuongNhap * ctpn.DonGiaNhap, 0) AS DECIMAL(14, 0)), 0, 0, 0
    FROM dbo.PHIEUNHAPVATTU pn
    INNER JOIN dbo.CHITIETPHIEUNHAP ctpn ON pn.MaPhieuNhap = ctpn.MaPhieuNhap
    WHERE pn.TrangThaiDuyet = N'Đã duyệt'

    UNION ALL

    -- 7. Chi phí vận hành (Mặt bằng, Điện, Nước, Bảo trì, Marketing, Khác)
    SELECT
        cp.KyKeToan,
        0, 0, 0, 0, 0, 0, CAST(cp.SoTien AS DECIMAL(14, 0)), 0, 0
    FROM dbo.vw_ChiPhiVanHanh cp

    UNION ALL

    -- 8. Chi phí bồi thường sự cố (Đã đền bù)
    SELECT
        CONVERT(CHAR(7), sc.ThoiDiemGhiNhan, 120),
        0, 0, 0, 0, 0, 0, 0, CAST(sc.MucTienBoiThuong AS DECIMAL(14, 0)), 0
    FROM dbo.SUCOBOITHUONG sc
    WHERE sc.TrangThaiXuLy = N'Đã đền bù'

    UNION ALL

    -- 9. Chi phí lương & hoa hồng nhân sự (Bảng lương Đã duyệt / Đã thanh toán)
    SELECT
        bl.ThangNam,
        0, 0, 0, 0, 0, 0, 0, 0, CAST(bl.TongThucLinh AS DECIMAL(14, 0))
    FROM dbo.vw_BangLuongThang bl
    WHERE bl.TrangThaiDuyet IN (N'Đã duyệt', N'Đã thanh toán')
),
TongHop AS (
    SELECT
        ThangNam,
        CAST(SUM(DoanhThuB2C) AS DECIMAL(14, 0)) AS DoanhThuB2C,
        CAST(SUM(DoanhThuGoiThang) AS DECIMAL(14, 0)) AS DoanhThuGoiThang,
        CAST(SUM(DoanhThuB2B) AS DECIMAL(14, 0)) AS DoanhThuB2B,
        CAST(SUM(DoanhThuLuuKho) AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
        CAST(SUM(DoanhThuThanhLy) AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
        CAST(SUM(DoanhThuB2C + DoanhThuGoiThang + DoanhThuB2B + DoanhThuLuuKho + DoanhThuThanhLy) AS DECIMAL(14, 0)) AS TongDoanhThu,
        CAST(SUM(ChiPhiVatTu) AS DECIMAL(14, 0)) AS ChiPhiVatTu,
        CAST(SUM(ChiPhiVanHanh) AS DECIMAL(14, 0)) AS ChiPhiVanHanh,
        CAST(SUM(ChiPhiBoiThuong) AS DECIMAL(14, 0)) AS ChiPhiBoiThuong,
        CAST(SUM(ChiPhiLuong) AS DECIMAL(14, 0)) AS ChiPhiLuong,
        CAST(SUM(ChiPhiVatTu + ChiPhiVanHanh + ChiPhiBoiThuong + ChiPhiLuong) AS DECIMAL(14, 0)) AS TongChiPhi
    FROM DongPnL
    WHERE ThangNam IS NOT NULL
    GROUP BY ThangNam
)
SELECT
    ThangNam,
    DoanhThuB2C,
    DoanhThuGoiThang,
    DoanhThuB2B,
    DoanhThuLuuKho,
    DoanhThuThanhLy,
    TongDoanhThu,
    ChiPhiVatTu,
    ChiPhiVanHanh,
    ChiPhiBoiThuong,
    ChiPhiLuong,
    TongChiPhi,
    CAST(TongDoanhThu - ChiPhiVatTu - ChiPhiBoiThuong AS DECIMAL(14, 0)) AS LaiGop,
    CAST(TongDoanhThu - TongChiPhi AS DECIMAL(14, 0)) AS LaiRong,
    CAST(
        CASE
            WHEN TongDoanhThu > 0 THEN ROUND((TongDoanhThu - TongChiPhi) * 100.0 / TongDoanhThu, 2)
            ELSE 0
        END AS DECIMAL(7, 2)
    ) AS BienLoiNhuanPct
FROM TongHop;
GO

-- 13. View Chi tiết Chấm công 3 ca (v2 Phase 4)
CREATE OR ALTER VIEW dbo.vw_ChamCong_ChiTiet
AS
SELECT
    cc.MaChamCong,
    cc.MaNhanVien,
    nv.HoTen AS TenNhanVien,
    nv.VaiTro,
    cc.MaCa,
    c.TenCa,
    c.GioBatDau,
    c.GioKetThuc,
    cc.MaCaLamViec,
    cc.NgayLamViec,
    cc.GioVao,
    cc.GioRa,
    cc.SoPhutDiTre,
    cc.TrangThaiCong,
    cc.GhiChu
FROM dbo.vw_ChamCongCa cc
INNER JOIN dbo.NHANVIEN nv ON cc.MaNhanVien = nv.MaNhanVien
INNER JOIN dbo.CA c ON cc.MaCa = c.MaCa;
GO

PRINT N'==> [03] Đã tạo thành công 13 View tổng hợp, đối soát ca, đồ tồn v2, kệ 2hand, thành viên, B2B, P&L tháng và chấm công.';
GO
