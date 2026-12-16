-- ============================================================================
-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY
-- FILE 02: CÁC HÀM TÍNH TOÁN NGHIỆP VỤ (SCALAR & TABLE-VALUED FUNCTIONS)
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

CREATE OR ALTER VIEW dbo.vw_DichVu
AS
SELECT dv.*, nhom.DonViTinh
FROM dbo.DICHVU dv
JOIN dbo.NHOMDICHVU nhom ON nhom.NhomDichVu = dv.NhomDichVu;
GO

CREATE OR ALTER VIEW dbo.vw_DonGiatSay_Nguon
AS
SELECT dg.*, b2b.MaHopDong, ct.MaBangKe
FROM dbo.DONGIATSAY dg
LEFT JOIN dbo.DONGIATB2B b2b ON b2b.MaDonGiat = dg.MaDonGiat
LEFT JOIN dbo.CHITIETBANGKEB2B ct ON ct.MaDonGiat = dg.MaDonGiat;
GO

CREATE OR ALTER VIEW dbo.vw_TaiKhoanThanhVien
AS
SELECT tk.*, CASE WHEN tk.DiemTichLuy >= 150 THEN N'Vàng'
    WHEN tk.DiemTichLuy >= 50 THEN N'Bạc' ELSE N'Đồng' END AS HangThanhVien
FROM dbo.TAIKHOANTHANHVIEN tk;
GO

CREATE OR ALTER VIEW dbo.vw_GiaHanLuuKho
AS
SELECT gh.*, CAST(CEILING(DATEDIFF(DAY, gh.TuNgay, gh.DenNgay) / 7.0) AS INT) AS SoTuanTinhPhi
FROM dbo.GIAHANLUUKHO gh;
GO

CREATE OR ALTER VIEW dbo.vw_DonBanThanhLy
AS
SELECT tl.*, CAST(tl.SoTienThu - tl.SoTienBuPhiGiatCu AS DECIMAL(14, 0)) AS SoTienDoanhThuPhu
FROM dbo.DONBANTHANHLY tl;
GO

CREATE OR ALTER VIEW dbo.vw_ChiPhiVanHanh
AS
SELECT cp.*, CONVERT(CHAR(7), cp.NgayChi, 120) AS KyKeToan
FROM dbo.CHIPHIVANHANH cp;
GO

CREATE OR ALTER VIEW dbo.vw_BangLuongThang
AS
SELECT bl.*, CAST(CASE
    WHEN bl.LuongCoBan + bl.LuongTheoCa + bl.TienHoaHong + bl.ThuongKhac - bl.KhauTruChenhLechKet - bl.KhauTruKhac > 0
    THEN bl.LuongCoBan + bl.LuongTheoCa + bl.TienHoaHong + bl.ThuongKhac - bl.KhauTruChenhLechKet - bl.KhauTruKhac
    ELSE 0 END AS DECIMAL(14, 0)) AS TongThucLinh
FROM dbo.BANGLUONGTHANG bl;
GO

CREATE OR ALTER VIEW dbo.vw_BangKeCongNoB2B
AS
SELECT bk.*, CAST(ISNULL(thu.DaThanhToan, 0) AS DECIMAL(14, 0)) AS DaThanhToan,
    CAST(CASE WHEN ISNULL(thu.DaThanhToan, 0) >= bk.TongPhaiThu THEN N'Đã thanh toán'
        WHEN ISNULL(thu.DaThanhToan, 0) > 0 THEN N'Thanh toán một phần'
        ELSE N'Chưa thanh toán' END AS NVARCHAR(30)) AS TrangThaiThanhToan,
    lanCuoi.PhuongThucThanhToan, lanCuoi.MaCaLamViec,
    CASE WHEN ISNULL(thu.DaThanhToan, 0) >= bk.TongPhaiThu THEN lanCuoi.ThoiDiemThu END AS ThoiDiemThanhToan
FROM dbo.BANGKECONGNOB2B bk
OUTER APPLY (
    SELECT SUM(tt.SoTienThanhToan) AS DaThanhToan
    FROM dbo.THANHTOANBANGKEB2B tt WHERE tt.MaBangKe = bk.MaBangKe
) thu
OUTER APPLY (
    SELECT TOP (1) tt.PhuongThucThanhToan, tt.MaCaLamViec, tt.ThoiDiemThu
    FROM dbo.THANHTOANBANGKEB2B tt WHERE tt.MaBangKe = bk.MaBangKe
    ORDER BY tt.ThoiDiemThu DESC, tt.MaThanhToanBK DESC
) lanCuoi;
GO

CREATE OR ALTER VIEW dbo.vw_ChamCongCa
AS
SELECT cc.*, clv.MaCaLamViec,
    CASE WHEN DATEDIFF(MINUTE, moc.GioBatDau, cc.GioVao) > 0
        THEN DATEDIFF(MINUTE, moc.GioBatDau, cc.GioVao) ELSE 0 END AS SoPhutDiTre
FROM dbo.CHAMCONGCA cc
JOIN dbo.CA ca ON ca.MaCa = cc.MaCa
LEFT JOIN dbo.CALAMVIEC clv ON clv.NgayLamViec = cc.NgayLamViec AND clv.MaCa = cc.MaCa
    AND clv.MaNhanVien = cc.MaNhanVien
CROSS APPLY (
    SELECT DATETIME2FROMPARTS(YEAR(cc.NgayLamViec), MONTH(cc.NgayLamViec), DAY(cc.NgayLamViec),
        DATEPART(HOUR, ca.GioBatDau), DATEPART(MINUTE, ca.GioBatDau), 0, 0, 0) AS GioBatDau
) moc;
GO

-- 1. Hàm tính thành tiền của 1 dòng chi tiết dịch vụ (có áp mức giá sàn tối thiểu cho đồ tính theo Kg)
CREATE OR ALTER FUNCTION dbo.fn_TinhThanhTienDong (
    @SoLuong        DECIMAL(10, 2),
    @DonGiaApDung   DECIMAL(12, 0),
    @MucGiaToiThieu DECIMAL(12, 0),
    @DonViTinh      NVARCHAR(20)
)
RETURNS DECIMAL(14, 0)
WITH SCHEMABINDING
AS
BEGIN
    IF @SoLuong IS NULL OR @SoLuong <= 0
        RETURN 0;

    DECLARE @TienTheoLuong DECIMAL(14, 0) = ROUND(@SoLuong * @DonGiaApDung, 0);

    IF @DonViTinh = N'Kg' AND @TienTheoLuong < @MucGiaToiThieu
        RETURN @MucGiaToiThieu;

    RETURN @TienTheoLuong;
END;
GO

-- 1b. Inline TVF dùng chung làm nguồn tính duy nhất cho các View & Scalar Functions (N5 + v2 Phase 2 gói/voucher)
CREATE OR ALTER FUNCTION dbo.fn_TinhTienDonGiat_ITVF (
    @MaDonGiat VARCHAR(20)
)
RETURNS TABLE
AS
RETURN (
    SELECT
        ISNULL(dv.TongTienDichVu, CAST(0 AS DECIMAL(14, 0))) AS TongTienDichVu,
        ISNULL(gn.TongPhiGiaoNhan, CAST(0 AS DECIMAL(14, 0))) AS TongPhiGiaoNhan,
        ISNULL(sd.SoTienGiamTuGoi, CAST(0 AS DECIMAL(14, 0))) AS SoTienGiamTuGoi,
        ISNULL(km.SoTienGiamKhuyenMai, CAST(0 AS DECIMAL(14, 0))) AS SoTienGiamKhuyenMai,
        CAST(
            CASE
                WHEN (ISNULL(dv.TongTienDichVu, 0) + ISNULL(gn.TongPhiGiaoNhan, 0)
                      - ISNULL(sd.SoTienGiamTuGoi, 0) - ISNULL(km.SoTienGiamKhuyenMai, 0)) > 0
                    THEN (ISNULL(dv.TongTienDichVu, 0) + ISNULL(gn.TongPhiGiaoNhan, 0)
                          - ISNULL(sd.SoTienGiamTuGoi, 0) - ISNULL(km.SoTienGiamKhuyenMai, 0))
                ELSE 0
            END AS DECIMAL(14, 0)
        ) AS TongTienThanhToan,
        ISNULL(dv.ConChoCanKg, CAST(0 AS BIT)) AS ConChoCanKg
    FROM (SELECT @MaDonGiat AS MaDonGiat) src
    OUTER APPLY (
        SELECT
            CAST(ISNULL(SUM(
                CASE
                    WHEN ct.SoLuong IS NULL OR ct.SoLuong <= 0 THEN 0
                    WHEN d.DonViTinh = N'Kg'
                         AND ROUND(ct.SoLuong * ct.DonGiaApDung, 0) < ct.MucGiaToiThieuApDung
                        THEN ct.MucGiaToiThieuApDung
                    ELSE ROUND(ct.SoLuong * ct.DonGiaApDung, 0)
                END
            ), 0) AS DECIMAL(14, 0)) AS TongTienDichVu,
            CAST(ISNULL(MAX(CASE WHEN d.DonViTinh = N'Kg' AND ct.SoLuong = 0 THEN 1 ELSE 0 END), 0) AS BIT) AS ConChoCanKg
        FROM dbo.CHITIETDONGIAT ct
        INNER JOIN dbo.vw_DichVu d ON ct.MaDichVu = d.MaDichVu
        WHERE ct.MaDonGiat = src.MaDonGiat
    ) dv
    OUTER APPLY (
        SELECT
            CAST(ISNULL(SUM(yc.PhiGiaoNhan), 0) AS DECIMAL(14, 0)) AS TongPhiGiaoNhan
        FROM dbo.YEUCAUGIAONHAN yc
        WHERE yc.MaDonGiat = src.MaDonGiat
    ) gn
    OUTER APPLY (
        SELECT CAST(ISNULL(SUM(s.SoTienGiamTuGoi), 0) AS DECIMAL(14, 0)) AS SoTienGiamTuGoi
        FROM dbo.SUDUNGGOIGIAT s
        WHERE s.MaDonGiat = src.MaDonGiat
    ) sd
    OUTER APPLY (
        SELECT CAST(ISNULL(SUM(a.SoTienGiam), 0) AS DECIMAL(14, 0)) AS SoTienGiamKhuyenMai
        FROM dbo.APDUNGKHUYENMAI a
        WHERE a.MaDonGiat = src.MaDonGiat
    ) km
);
GO

-- 2. Hàm tính Tổng tiền dịch vụ của một Đơn giặt sấy (đọc từ ITVF)
CREATE OR ALTER FUNCTION dbo.fn_TinhTongTienDichVu (
    @MaDonGiat VARCHAR(20)
)
RETURNS DECIMAL(14, 0)
AS
BEGIN
    DECLARE @TongTienDichVu DECIMAL(14, 0);
    SELECT @TongTienDichVu = TongTienDichVu
    FROM dbo.fn_TinhTienDonGiat_ITVF(@MaDonGiat);
    RETURN ISNULL(@TongTienDichVu, 0);
END;
GO

-- 3. Hàm tính Tổng phí giao nhận tận nơi của một Đơn giặt sấy (đọc từ ITVF)
CREATE OR ALTER FUNCTION dbo.fn_TinhTongPhiGiaoNhan (
    @MaDonGiat VARCHAR(20)
)
RETURNS DECIMAL(14, 0)
AS
BEGIN
    DECLARE @TongPhiShip DECIMAL(14, 0);
    SELECT @TongPhiShip = TongPhiGiaoNhan
    FROM dbo.fn_TinhTienDonGiat_ITVF(@MaDonGiat);
    RETURN ISNULL(@TongPhiShip, 0);
END;
GO

-- 4. Hàm tính Tổng số tiền khách phải thanh toán trên hóa đơn (đọc từ ITVF)
CREATE OR ALTER FUNCTION dbo.fn_TinhTongThanhToan (
    @MaDonGiat VARCHAR(20)
)
RETURNS DECIMAL(14, 0)
AS
BEGIN
    DECLARE @Tong DECIMAL(14, 0);
    SELECT @Tong = TongTienThanhToan
    FROM dbo.fn_TinhTienDonGiat_ITVF(@MaDonGiat);
    RETURN ISNULL(@Tong, 0);
END;
GO

-- 5. Hàm phân loại mốc cảnh báo đồ tồn quá hạn theo số ngày lưu tiệm (Câu 24 Khảo sát)
CREATE OR ALTER FUNCTION dbo.fn_PhanLoaiMocQuaHan (
    @SoNgayLuuTiem INT
)
RETURNS NVARCHAR(60)
WITH SCHEMABINDING
AS
BEGIN
    RETURN CASE
        WHEN @SoNgayLuuTiem >= 365 THEN N'Quá 1 năm (>=365 ngày) - Chuyển từ thiện'
        WHEN @SoNgayLuuTiem >= 180 THEN N'Mốc 6 tháng (>=180 ngày) - Nhắc lần cuối'
        WHEN @SoNgayLuuTiem >= 150 THEN N'Mốc 5 tháng (>=150 ngày)'
        WHEN @SoNgayLuuTiem >= 90  THEN N'Mốc 3 tháng (>=90 ngày)'
        WHEN @SoNgayLuuTiem >= 30  THEN N'Mốc 1 tháng (>=30 ngày)'
        WHEN @SoNgayLuuTiem >= 10  THEN N'Mốc 10 ngày (>=10 ngày) - Cần gọi nhắc khách'
        WHEN @SoNgayLuuTiem > 7    THEN N'Quá quy định 7 ngày'
        ELSE N'Trong hạn lưu đồ'
    END;
END;
GO

-- 6. Hàm tính Phí lưu kho dự kiến (v2 Phase 1: miễn 30 ngày đầu hoặc đến hạn gia hạn gần nhất, sau đó 5.000đ/tuần)
CREATE OR ALTER FUNCTION dbo.fn_TinhPhiLuuKho (
    @MaDonGiat VARCHAR(20),
    @NgayTinh  DATE = NULL
)
RETURNS DECIMAL(12, 0)
AS
BEGIN
    DECLARE @MocTinh DATE = ISNULL(@NgayTinh, CAST(SYSDATETIME() AS DATE));
    DECLARE @NgayTao DATE, @ThoiDiemTra DATETIME2(0), @TrangThaiDon NVARCHAR(30);

    SELECT
        @NgayTao = CAST(ThoiDiemTao AS DATE),
        @ThoiDiemTra = ThoiDiemTraDo,
        @TrangThaiDon = TrangThaiDon
    FROM dbo.DONGIATSAY
    WHERE MaDonGiat = @MaDonGiat;

    IF @NgayTao IS NULL OR @ThoiDiemTra IS NOT NULL OR @TrangThaiDon IN (N'Đã trả hàng', N'Đã hủy')
        RETURN CAST(0 AS DECIMAL(12, 0));

    -- Mốc miễn phí: tối thiểu 30 ngày kể từ ngày tạo đơn, hoặc DenNgay của lần gia hạn đã thanh toán gần nhất
    DECLARE @MocMienPhi DATE = DATEADD(DAY, 30, @NgayTao);
    DECLARE @GiaHanDenNgay DATE;
    SELECT @GiaHanDenNgay = MAX(DenNgay)
    FROM dbo.GIAHANLUUKHO
    WHERE MaDonGiat = @MaDonGiat
      AND TrangThaiThanhToan = N'Đã thanh toán';

    IF @GiaHanDenNgay IS NOT NULL AND @GiaHanDenNgay > @MocMienPhi
        SET @MocMienPhi = @GiaHanDenNgay;

    DECLARE @SoNgayTinhPhi INT = DATEDIFF(DAY, @MocMienPhi, @MocTinh);
    IF @SoNgayTinhPhi <= 0
        RETURN CAST(0 AS DECIMAL(12, 0));

    DECLARE @SoTuan INT = CEILING(@SoNgayTinhPhi / 7.0);
    RETURN CAST(@SoTuan * 5000 AS DECIMAL(12, 0));
END;
GO

PRINT N'==> [02] Đã tạo thành công các Function tính tiền dịch vụ, phí giao nhận, phí lưu kho và mốc quá hạn.';
GO
