-- ============================================================================
-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY (TP. HUẾ)
-- FILE 02: CÁC VIEW NGUỒN DẪN XUẤT & HÀM TÍNH TOÁN NGHIỆP VỤ (FUNCTIONS)
-- ============================================================================
USE [EVO_Laundry];
GO

CREATE OR ALTER FUNCTION dbo.fn_ChuanHoaKhongDau(@Text NVARCHAR(400))
RETURNS NVARCHAR(400)
WITH SCHEMABINDING
AS
BEGIN
    SET @Text = TRANSLATE(
        ISNULL(@Text, N'') COLLATE Latin1_General_100_BIN2,
        N'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ',
        N'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyydAAAAAAAAAAAAAAAAAEEEEEEEEEEEIIIIIOOOOOOOOOOOOOOOOOUUUUUUUUUUUYYYYYD'
    );

    -- Fold decomposed Vietnamese vowels as well as precomposed characters.
    SET @Text = REPLACE(@Text COLLATE Latin1_General_100_BIN2, NCHAR(768), N''); -- grave
    SET @Text = REPLACE(@Text COLLATE Latin1_General_100_BIN2, NCHAR(769), N''); -- acute
    SET @Text = REPLACE(@Text COLLATE Latin1_General_100_BIN2, NCHAR(770), N''); -- circumflex
    SET @Text = REPLACE(@Text COLLATE Latin1_General_100_BIN2, NCHAR(771), N''); -- tilde
    SET @Text = REPLACE(@Text COLLATE Latin1_General_100_BIN2, NCHAR(774), N''); -- breve
    SET @Text = REPLACE(@Text COLLATE Latin1_General_100_BIN2, NCHAR(777), N''); -- hook above
    SET @Text = REPLACE(@Text COLLATE Latin1_General_100_BIN2, NCHAR(795), N''); -- horn
    SET @Text = REPLACE(@Text COLLATE Latin1_General_100_BIN2, NCHAR(803), N''); -- dot below
    RETURN LOWER(@Text COLLATE Latin1_General_100_CI_AS);
END;
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- ============================================================================
-- PHẦN 1: VIEW NGUỒN DỊCH VỤ & HÀM TÍNH TIỀN ĐƠN GIẶT
-- ============================================================================

-- 1. View Dịch vụ kèm Đơn vị tính từ NHOMDICHVU
CREATE OR ALTER VIEW dbo.vw_DichVu
AS
SELECT
    dv.MaDichVu,
    dv.NhomDichVu,
    nhom.DonViTinh,
    dv.TenDichVu,
    dv.DonGiaNiemYet,
    dv.MucGiaToiThieu,
    dv.NgayHieuLuc,
    dv.TrangThaiApDung
FROM dbo.DICHVU dv
INNER JOIN dbo.NHOMDICHVU nhom ON nhom.NhomDichVu = dv.NhomDichVu;
GO

-- 2. Hàm tính thành tiền của 1 dòng chi tiết dịch vụ (có áp giá sàn tối thiểu cho nhóm Kg)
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
        RETURN CAST(0 AS DECIMAL(14, 0));

    DECLARE @TienTheoLuong DECIMAL(14, 0) = ROUND(@SoLuong * @DonGiaApDung, 0);

    IF @DonViTinh = N'Kg' AND @TienTheoLuong < @MucGiaToiThieu
        RETURN CAST(@MucGiaToiThieu AS DECIMAL(14, 0));

    RETURN @TienTheoLuong;
END;
GO

-- 3. Inline TVF làm nguồn tính toán duy nhất cho mọi View, Trigger & Stored Procedure
-- Công thức: TongTienThanhToan = MAX(0, TongTienDichVu + TongPhiGiaoNhan - SoTienGiam - DiemSuDung * 10)
CREATE OR ALTER FUNCTION dbo.fn_TinhTienDonGiat_ITVF (
    @MaDonGiat VARCHAR(20)
)
RETURNS TABLE
AS
RETURN (
    SELECT
        ISNULL(dv.TongTienDichVu, CAST(0 AS DECIMAL(14, 0))) AS TongTienDichVu,
        ISNULL(gn.TongPhiGiaoNhan, CAST(0 AS DECIMAL(14, 0))) AS TongPhiGiaoNhan,
        ISNULL(dg.SoTienGiam, CAST(0 AS DECIMAL(12, 0))) AS SoTienGiamKhuyenMai,
        ISNULL(dg.DiemSuDung, 0) AS DiemSuDung,
        CAST(ISNULL(dg.DiemSuDung, 0) * 10 AS DECIMAL(14, 0)) AS SoTienGiamTuDiem,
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
        ) AS TongTienThanhToan,
        ISNULL(dv.ConChoCanKg, CAST(0 AS BIT)) AS ConChoCanKg
    FROM dbo.DONGIATSAY dg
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
        WHERE ct.MaDonGiat = dg.MaDonGiat
    ) dv
    OUTER APPLY (
        SELECT
            CAST(ISNULL(SUM(yc.PhiGiaoNhan), 0) AS DECIMAL(14, 0)) AS TongPhiGiaoNhan
        FROM dbo.YEUCAUGIAONHAN yc
        WHERE yc.MaDonGiat = dg.MaDonGiat
          AND yc.TrangThaiGiaoNhan <> N'Đã hủy'
          AND yc.TrangThaiGiaoNhan <> N'Giao thất bại'
    ) gn
    WHERE dg.MaDonGiat = @MaDonGiat
);
GO

-- 4. Scalar Functions bọc quanh fn_TinhTienDonGiat_ITVF
CREATE OR ALTER FUNCTION dbo.fn_TinhTongTienDichVu (
    @MaDonGiat VARCHAR(20)
)
RETURNS DECIMAL(14, 0)
AS
BEGIN
    DECLARE @KetQua DECIMAL(14, 0);
    SELECT @KetQua = TongTienDichVu
    FROM dbo.fn_TinhTienDonGiat_ITVF(@MaDonGiat);
    RETURN ISNULL(@KetQua, CAST(0 AS DECIMAL(14, 0)));
END;
GO

CREATE OR ALTER FUNCTION dbo.fn_TinhTongPhiGiaoNhan (
    @MaDonGiat VARCHAR(20)
)
RETURNS DECIMAL(14, 0)
AS
BEGIN
    DECLARE @KetQua DECIMAL(14, 0);
    SELECT @KetQua = TongPhiGiaoNhan
    FROM dbo.fn_TinhTienDonGiat_ITVF(@MaDonGiat);
    RETURN ISNULL(@KetQua, CAST(0 AS DECIMAL(14, 0)));
END;
GO

CREATE OR ALTER FUNCTION dbo.fn_TinhTongThanhToan (
    @MaDonGiat VARCHAR(20)
)
RETURNS DECIMAL(14, 0)
AS
BEGIN
    DECLARE @KetQua DECIMAL(14, 0);
    SELECT @KetQua = TongTienThanhToan
    FROM dbo.fn_TinhTienDonGiat_ITVF(@MaDonGiat);
    RETURN ISNULL(@KetQua, CAST(0 AS DECIMAL(14, 0)));
END;
GO

-- 5. Hàm phân loại mốc cảnh báo đồ tồn quá hạn 6 cấp
CREATE OR ALTER FUNCTION dbo.fn_PhanLoaiMocQuaHan (
    @SoNgayLuuTiem INT
)
RETURNS NVARCHAR(60)
WITH SCHEMABINDING
AS
BEGIN
    RETURN CASE
        WHEN @SoNgayLuuTiem > 365 THEN N'Quá 1 năm (>365 ngày) - Đủ mốc xử lý thanh lý'
        WHEN @SoNgayLuuTiem >= 180 THEN N'Mốc 6 tháng (>=180 ngày) - Nhắc lần cuối'
        WHEN @SoNgayLuuTiem >= 150 THEN N'Mốc 5 tháng (>=150 ngày)'
        WHEN @SoNgayLuuTiem >= 90  THEN N'Mốc 3 tháng (>=90 ngày)'
        WHEN @SoNgayLuuTiem >= 30  THEN N'Mốc 1 tháng (>=30 ngày) - Bắt đầu tính phí lưu kho'
        WHEN @SoNgayLuuTiem >= 10  THEN N'Mốc 10 ngày (>=10 ngày) - Cần liên hệ nhắc khách'
        ELSE N'Trong hạn lưu đồ'
    END;
END;
GO

-- 6. Hàm tính phí lưu kho lũy tiến sau 30 ngày miễn phí (5.000đ/tuần)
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

    IF @NgayTao IS NULL
       OR @ThoiDiemTra IS NOT NULL
       OR @TrangThaiDon IN (N'Đã trả hàng', N'Đã hủy')
       OR EXISTS (SELECT 1 FROM dbo.THANHLYDOTON WHERE MaDonGiat = @MaDonGiat)
        RETURN CAST(0 AS DECIMAL(12, 0));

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

-- ============================================================================
-- PHẦN 2: CÁC VIEW NGUỒN CHUẨN BCNF (THAY THẾ CỘT DẪN XUẤT)
-- ============================================================================

-- 7. View nguồn Đơn giặt sấy ghép B2B & tính chỉ tiêu tiền tệ (tránh tự join lại DONGIATSAY)
CREATE OR ALTER VIEW dbo.vw_DonGiatSay_Nguon
AS
SELECT
    dg.*,
    b2b.MaHopDong,
    ct.MaBangKe,
    ISNULL(dv.TongTienDichVu, CAST(0 AS DECIMAL(14, 0))) AS TongTienDichVu,
    ISNULL(gn.TongPhiGiaoNhan, CAST(0 AS DECIMAL(14, 0))) AS TongPhiGiaoNhan,
    CAST(ISNULL(dg.DiemSuDung, 0) * 10 AS DECIMAL(14, 0)) AS SoTienGiamTuDiem,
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
    ) AS TongTienThanhToan,
    ISNULL(dv.ConChoCanKg, CAST(0 AS BIT)) AS ConChoCanKg
FROM dbo.DONGIATSAY dg
LEFT JOIN dbo.DONGIATB2B b2b ON b2b.MaDonGiat = dg.MaDonGiat
LEFT JOIN dbo.CHITIETBANGKEB2B ct ON ct.MaDonGiat = dg.MaDonGiat
OUTER APPLY (
    SELECT
        CAST(ISNULL(SUM(
            CASE
                WHEN c.SoLuong IS NULL OR c.SoLuong <= 0 THEN 0
                WHEN nhom.DonViTinh = N'Kg'
                     AND ROUND(c.SoLuong * c.DonGiaApDung, 0) < c.MucGiaToiThieuApDung
                    THEN c.MucGiaToiThieuApDung
                ELSE ROUND(c.SoLuong * c.DonGiaApDung, 0)
            END
        ), 0) AS DECIMAL(14, 0)) AS TongTienDichVu,
        CAST(ISNULL(MAX(CASE WHEN nhom.DonViTinh = N'Kg' AND c.SoLuong = 0 THEN 1 ELSE 0 END), 0) AS BIT) AS ConChoCanKg
    FROM dbo.CHITIETDONGIAT c
    INNER JOIN dbo.DICHVU d ON d.MaDichVu = c.MaDichVu
    INNER JOIN dbo.NHOMDICHVU nhom ON nhom.NhomDichVu = d.NhomDichVu
    WHERE c.MaDonGiat = dg.MaDonGiat
) dv
OUTER APPLY (
    SELECT
        CAST(ISNULL(SUM(yc.PhiGiaoNhan), 0) AS DECIMAL(14, 0)) AS TongPhiGiaoNhan
    FROM dbo.YEUCAUGIAONHAN yc
    WHERE yc.MaDonGiat = dg.MaDonGiat
      AND yc.TrangThaiGiaoNhan <> N'Đã hủy'
      AND yc.TrangThaiGiaoNhan <> N'Giao thất bại'
) gn;
GO

-- 8. View Gia hạn lưu kho kèm số tuần tính phí dẫn xuất
CREATE OR ALTER VIEW dbo.vw_GiaHanLuuKho
AS
SELECT
    gh.*,
    CAST(CEILING(DATEDIFF(DAY, gh.TuNgay, gh.DenNgay) / 7.0) AS INT) AS SoTuanTinhPhi
FROM dbo.GIAHANLUUKHO gh;
GO

-- 9. View Chi phí vận hành kèm Kỳ kế toán (YYYY-MM)
CREATE OR ALTER VIEW dbo.vw_ChiPhiVanHanh
AS
SELECT
    cp.*,
    CONVERT(CHAR(7), cp.NgayChi, 120) AS KyKeToan
FROM dbo.CHIPHIVANHANH cp;
GO

-- 10. View Bảng kê công nợ B2B kèm TongPhaiThu, DaThanhToan & số ngày quá hạn
CREATE OR ALTER VIEW dbo.vw_BangKeCongNoB2B
AS
SELECT
    bk.*,
    hd.MaKhachHang,
    hd.TenDonVi,
    hd.SoHopDong,
    CAST(bk.TongTienDichVu + bk.TongPhiGiaoNhan AS DECIMAL(14, 0)) AS TongPhaiThu,
    CAST(
        CASE WHEN bk.TrangThaiThanhToan = N'Đã thanh toán'
             THEN bk.TongTienDichVu + bk.TongPhiGiaoNhan
             ELSE 0 END
        AS DECIMAL(14, 0)
    ) AS DaThanhToan,
    CAST(
        CASE WHEN bk.TrangThaiThanhToan = N'Đã thanh toán'
             THEN 0
             ELSE bk.TongTienDichVu + bk.TongPhiGiaoNhan END
        AS DECIMAL(14, 0)
    ) AS ConNo,
    CASE
        WHEN bk.TrangThaiThanhToan = N'Đã thanh toán' THEN 0
        WHEN DATEDIFF(DAY, bk.HanThanhToan, CAST(SYSDATETIME() AS DATE)) > 0
            THEN DATEDIFF(DAY, bk.HanThanhToan, CAST(SYSDATETIME() AS DATE))
        ELSE 0
    END AS SoNgayQuaHan
FROM dbo.BANGKECONGNOB2B bk
INNER JOIN dbo.HOPDONGB2B hd ON hd.MaHopDong = bk.MaHopDong;
GO

-- 11. View Chấm công 3 ca (tính động SoPhutDiTre từ CALAMVIEC + CA)
CREATE OR ALTER VIEW dbo.vw_ChamCongCa
AS
SELECT
    clv.MaCaLamViec,
    clv.NgayLamViec,
    clv.MaCa,
    ca.TenCa,
    ca.GioBatDau,
    ca.GioKetThuc,
    clv.MaNhanVien,
    nv.HoTen AS TenNhanVien,
    nv.VaiTro,
    clv.GioVao,
    clv.GioRa,
    CASE
        WHEN clv.GioVao IS NULL THEN 0
        WHEN DATEDIFF(MINUTE, moc.MocBatDau, clv.GioVao) > 0
            THEN DATEDIFF(MINUTE, moc.MocBatDau, clv.GioVao)
        ELSE 0
    END AS SoPhutDiTre,
    clv.TrangThaiCong,
    clv.TrangThaiChotCa,
    clv.GhiChu
FROM dbo.CALAMVIEC clv
INNER JOIN dbo.CA ca ON ca.MaCa = clv.MaCa
INNER JOIN dbo.NHANVIEN nv ON nv.MaNhanVien = clv.MaNhanVien
CROSS APPLY (
    SELECT DATETIME2FROMPARTS(
        YEAR(clv.NgayLamViec), MONTH(clv.NgayLamViec), DAY(clv.NgayLamViec),
        DATEPART(HOUR, ca.GioBatDau), DATEPART(MINUTE, ca.GioBatDau), 0, 0, 0
    ) AS MocBatDau
) moc
WHERE (
    IS_ROLEMEMBER(N'Role_ChuTiem') = 1
    OR (
        IS_ROLEMEMBER(N'Role_NhanVienQuay') <> 1
        AND IS_ROLEMEMBER(N'Role_NhanVienGiaoHang') <> 1
    )
    OR clv.MaNhanVien = TRY_CAST(SESSION_CONTEXT(N'MaNhanVien') AS VARCHAR(20))
);
GO

-- 12. View Đánh giá dịch vụ ghép thông tin khách hàng qua DONGIATSAY (BCNF)
CREATE OR ALTER VIEW dbo.vw_DanhGiaDichVu
AS
SELECT
    dgv.MaDanhGia,
    dgv.MaDonGiat,
    dg.MaKhachHang,
    kh.HoTen AS TenKhachHang,
    kh.SoDienThoai,
    dgv.SoSao,
    dgv.TheNhanXet,
    dgv.NhanXet,
    dgv.ThoiDiemDanhGia
FROM dbo.DANHGIADICHVU dgv
INNER JOIN dbo.DONGIATSAY dg ON dg.MaDonGiat = dgv.MaDonGiat
INNER JOIN dbo.KHACHHANG kh ON kh.MaKhachHang = dg.MaKhachHang;
GO

PRINT N'==> [02] Đã tạo thành công các Function tính toán nghiệp vụ và View nguồn BCNF.';
GO
