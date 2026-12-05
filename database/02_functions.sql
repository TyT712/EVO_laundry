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

-- 2. Hàm tính Tổng tiền dịch vụ của một Đơn giặt sấy
CREATE OR ALTER FUNCTION dbo.fn_TinhTongTienDichVu (
    @MaDonGiat VARCHAR(20)
)
RETURNS DECIMAL(14, 0)
AS
BEGIN
    DECLARE @TongTienDichVu DECIMAL(14, 0);

    SELECT @TongTienDichVu = ISNULL(SUM(
        dbo.fn_TinhThanhTienDong(ct.SoLuong, ct.DonGiaApDung, dv.MucGiaToiThieu, dv.DonViTinh)
    ), 0)
    FROM dbo.CHITIETDONGIAT ct
    INNER JOIN dbo.DICHVU dv ON ct.MaDichVu = dv.MaDichVu
    WHERE ct.MaDonGiat = @MaDonGiat;

    RETURN ISNULL(@TongTienDichVu, 0);
END;
GO

-- 3. Hàm tính Tổng phí giao nhận tận nơi của một Đơn giặt sấy (tách riêng với tiền dịch vụ)
CREATE OR ALTER FUNCTION dbo.fn_TinhTongPhiGiaoNhan (
    @MaDonGiat VARCHAR(20)
)
RETURNS DECIMAL(14, 0)
AS
BEGIN
    DECLARE @TongPhiShip DECIMAL(14, 0);

    SELECT @TongPhiShip = ISNULL(SUM(yc.PhiGiaoNhan), 0)
    FROM dbo.YEUCAUGIAONHAN yc
    WHERE yc.MaDonGiat = @MaDonGiat;

    RETURN ISNULL(@TongPhiShip, 0);
END;
GO

-- 4. Hàm tính Tổng số tiền khách phải thanh toán trên hóa đơn
CREATE OR ALTER FUNCTION dbo.fn_TinhTongThanhToan (
    @MaDonGiat VARCHAR(20)
)
RETURNS DECIMAL(14, 0)
AS
BEGIN
    RETURN dbo.fn_TinhTongTienDichVu(@MaDonGiat) + dbo.fn_TinhTongPhiGiaoNhan(@MaDonGiat);
END;
GO

-- 4b. Inline TVF dùng chung làm nguồn tính duy nhất cho các View (hiệu năng cao, tránh phân kỳ công thức)
CREATE OR ALTER FUNCTION dbo.fn_TinhTienDonGiat_ITVF (
    @MaDonGiat VARCHAR(20)
)
RETURNS TABLE
AS
RETURN (
    SELECT
        ISNULL(dv.TongTienDichVu, CAST(0 AS DECIMAL(14, 0))) AS TongTienDichVu,
        ISNULL(gn.TongPhiGiaoNhan, CAST(0 AS DECIMAL(14, 0))) AS TongPhiGiaoNhan,
        CAST(ISNULL(dv.TongTienDichVu, 0) + ISNULL(gn.TongPhiGiaoNhan, 0) AS DECIMAL(14, 0)) AS TongTienThanhToan,
        ISNULL(dv.ConChoCanKg, CAST(0 AS BIT)) AS ConChoCanKg
    FROM (SELECT @MaDonGiat AS MaDonGiat) src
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
        WHERE ct.MaDonGiat = src.MaDonGiat
    ) dv
    OUTER APPLY (
        SELECT
            CAST(ISNULL(SUM(yc.PhiGiaoNhan), 0) AS DECIMAL(14, 0)) AS TongPhiGiaoNhan
        FROM dbo.YEUCAUGIAONHAN yc
        WHERE yc.MaDonGiat = src.MaDonGiat
    ) gn
);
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

PRINT N'==> [02] Đã tạo thành công các Function tính tiền dịch vụ, phí giao nhận và mốc quá hạn.';
GO
