-- ============================================================================
-- MIGRATION V005: TÀI CHÍNH P&L VẬN HÀNH, CHẤM CÔNG 3 CA & LƯƠNG/HOA HỒNG
-- (EVO Laundry v2 - Phase 4 | Idempotent, an toàn nâng cấp trên CSDL có dữ liệu)
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Bảng CHIPHIVANHANH (Mặt bằng, Điện, Nước, Bảo trì máy, Marketing, Khác)
IF OBJECT_ID(N'dbo.CHIPHIVANHANH', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CHIPHIVANHANH (
        MaChiPhi          VARCHAR(20)     NOT NULL,
        NhomChiPhi        NVARCHAR(40)    NOT NULL,
        TenKhoanChi       NVARCHAR(200)   NOT NULL,
        SoTien            DECIMAL(14, 0)  NOT NULL,
        NgayChi           DATE            NOT NULL,
        KyKeToan          CHAR(7)         NOT NULL,
        PhuongThucChi     NVARCHAR(30)    NOT NULL CONSTRAINT DF_CPVH_PTTT DEFAULT (N'Chuyển khoản'),
        SoChungTu         VARCHAR(50)     NULL,
        GhiChu            NVARCHAR(400)   NULL,
        MaNhanVienGhiNhan VARCHAR(20)     NOT NULL,
        ThoiDiemTao       DATETIME2(0)    NOT NULL CONSTRAINT DF_CPVH_ThoiDiem DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_CHIPHIVANHANH PRIMARY KEY (MaChiPhi),
        CONSTRAINT FK_CPVH_NHANVIEN FOREIGN KEY (MaNhanVienGhiNhan) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT CK_CPVH_Nhom CHECK (
            NhomChiPhi IN (N'Mặt bằng', N'Điện', N'Nước', N'Bảo trì máy', N'Marketing', N'Khác')
        ),
        CONSTRAINT CK_CPVH_SoTien CHECK (SoTien > 0),
        CONSTRAINT CK_CPVH_KyKeToan CHECK (KyKeToan LIKE '[2][0][0-9][0-9]-[0-1][0-9]'),
        CONSTRAINT CK_CPVH_PTTT CHECK (PhuongThucChi IN (N'Tiền mặt', N'Chuyển khoản'))
    );
    PRINT N'==> [V005] Đã tạo bảng dbo.CHIPHIVANHANH.';
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_CHIPHIVANHANH_Ky_Nhom' AND object_id = OBJECT_ID(N'dbo.CHIPHIVANHANH'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_CHIPHIVANHANH_Ky_Nhom
    ON dbo.CHIPHIVANHANH (KyKeToan, NhomChiPhi, NgayChi DESC)
    INCLUDE (SoTien, TenKhoanChi, PhuongThucChi);
END;
GO

-- 2. Bảng CAUHINHLUONG (Lương cơ bản, Đơn giá/ca, % hoa hồng đơn, Hoa hồng/lượt ship)
IF OBJECT_ID(N'dbo.CAUHINHLUONG', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CAUHINHLUONG (
        MaNhanVien         VARCHAR(20)     NOT NULL,
        LuongCoBan         DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_CHL_LuongCoBan DEFAULT (0),
        DonGiaMoiCa        DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_CHL_DonGiaCa DEFAULT (150000),
        TyLeHoaHongDon     DECIMAL(5, 2)   NOT NULL CONSTRAINT DF_CHL_TyLeHH DEFAULT (0),
        HoaHongMoiLuotShip DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_CHL_HHShip DEFAULT (0),
        NgayHieuLuc        DATE            NOT NULL CONSTRAINT DF_CHL_NgayHL DEFAULT (CAST(SYSDATETIME() AS DATE)),
        GhiChu             NVARCHAR(300)   NULL,
        CONSTRAINT PK_CAUHINHLUONG PRIMARY KEY (MaNhanVien),
        CONSTRAINT FK_CHL_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT CK_CHL_SoTien CHECK (
            LuongCoBan >= 0
            AND DonGiaMoiCa >= 0
            AND TyLeHoaHongDon >= 0 AND TyLeHoaHongDon <= 50
            AND HoaHongMoiLuotShip >= 0
        )
    );
    PRINT N'==> [V005] Đã tạo bảng dbo.CAUHINHLUONG.';
END;
GO

-- Nạp cấu hình lương chuẩn TP. Huế cho nhân viên đã có (an toàn khi bảng NHANVIEN còn trống)
INSERT INTO dbo.CAUHINHLUONG (MaNhanVien, LuongCoBan, DonGiaMoiCa, TyLeHoaHongDon, HoaHongMoiLuotShip, GhiChu)
SELECT
    nv.MaNhanVien,
    CASE
        WHEN nv.VaiTro = N'Chủ tiệm' THEN 0
        WHEN nv.VaiTro = N'Nhân viên tại quầy' THEN 1500000
        ELSE 1000000
    END,
    CASE
        WHEN nv.VaiTro = N'Chủ tiệm' THEN 0
        WHEN nv.VaiTro = N'Nhân viên tại quầy' THEN 150000
        ELSE 100000
    END,
    CASE WHEN nv.VaiTro = N'Nhân viên tại quầy' THEN 1.00 ELSE 0 END,
    CASE WHEN nv.VaiTro = N'Nhân viên giao hàng' THEN 8000 ELSE 0 END,
    N'Cấu hình mặc định EVO Laundry Huế'
FROM dbo.NHANVIEN nv
WHERE NOT EXISTS (SELECT 1 FROM dbo.CAUHINHLUONG c WHERE c.MaNhanVien = nv.MaNhanVien);
GO

-- 3. Bảng CHAMCONGCA (Chấm công vào/ra 3 ca sáng-chiều-tối, nối CALAMVIEC)
IF OBJECT_ID(N'dbo.CHAMCONGCA', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CHAMCONGCA (
        MaChamCong   VARCHAR(20)    NOT NULL,
        MaNhanVien   VARCHAR(20)    NOT NULL,
        MaCaLamViec  VARCHAR(20)    NULL,
        MaCa         VARCHAR(10)    NOT NULL,
        NgayLamViec  DATE           NOT NULL,
        GioVao       DATETIME2(0)   NOT NULL CONSTRAINT DF_CC_GioVao DEFAULT (SYSDATETIME()),
        GioRa        DATETIME2(0)   NULL,
        SoPhutDiTre  INT            NOT NULL CONSTRAINT DF_CC_DiTre DEFAULT (0),
        TrangThaiCong NVARCHAR(30)  NOT NULL CONSTRAINT DF_CC_TrangThai DEFAULT (N'Đúng giờ'),
        GhiChu       NVARCHAR(300)  NULL,
        CONSTRAINT PK_CHAMCONGCA PRIMARY KEY (MaChamCong),
        CONSTRAINT FK_CC_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT FK_CC_CALAMVIEC FOREIGN KEY (MaCaLamViec) REFERENCES dbo.CALAMVIEC (MaCaLamViec),
        CONSTRAINT FK_CC_CA FOREIGN KEY (MaCa) REFERENCES dbo.CA (MaCa),
        CONSTRAINT UQ_CC_NV_Ngay_Ca UNIQUE (MaNhanVien, NgayLamViec, MaCa),
        CONSTRAINT CK_CC_DiTre CHECK (SoPhutDiTre >= 0),
        CONSTRAINT CK_CC_GioRa CHECK (GioRa IS NULL OR GioRa >= GioVao),
        CONSTRAINT CK_CC_TrangThai CHECK (
            TrangThaiCong IN (N'Đúng giờ', N'Đi trễ', N'Về sớm', N'Nghỉ có phép', N'Vắng mặt')
        )
    );
    PRINT N'==> [V005] Đã tạo bảng dbo.CHAMCONGCA.';
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_CHAMCONGCA_Ngay_NV' AND object_id = OBJECT_ID(N'dbo.CHAMCONGCA'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_CHAMCONGCA_Ngay_NV
    ON dbo.CHAMCONGCA (NgayLamViec DESC, MaNhanVien)
    INCLUDE (MaCa, MaCaLamViec, GioVao, GioRa, SoPhutDiTre, TrangThaiCong);
END;
GO

-- 4. Bảng BANGLUONGTHANG (Phiếu lương tháng: số ca, hoa hồng, khấu trừ chênh lệch két, duyệt & thanh toán)
IF OBJECT_ID(N'dbo.BANGLUONGTHANG', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.BANGLUONGTHANG (
        MaBangLuong         VARCHAR(20)     NOT NULL,
        ThangNam            CHAR(7)         NOT NULL,
        MaNhanVien          VARCHAR(20)     NOT NULL,
        SoCaLam             INT             NOT NULL CONSTRAINT DF_BL_SoCa DEFAULT (0),
        SoLuotShipHoanThanh INT             NOT NULL CONSTRAINT DF_BL_SoShip DEFAULT (0),
        LuongCoBan          DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_BL_LCB DEFAULT (0),
        LuongTheoCa         DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_BL_LTC DEFAULT (0),
        TienHoaHong         DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_BL_HH DEFAULT (0),
        ThuongKhac          DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_BL_Thuong DEFAULT (0),
        KhauTruChenhLechKet DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_BL_KTKet DEFAULT (0),
        KhauTruKhac         DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_BL_KTKhac DEFAULT (0),
        TongThucLinh        DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_BL_ThucLinh DEFAULT (0),
        TrangThaiDuyet      NVARCHAR(30)    NOT NULL CONSTRAINT DF_BL_TrangThai DEFAULT (N'Nháp'),
        PhuongThucThanhToan NVARCHAR(30)    NULL,
        ThoiDiemThanhToan   DATETIME2(0)    NULL,
        GhiChu              NVARCHAR(400)   NULL,
        MaNhanVienLap       VARCHAR(20)     NOT NULL,
        ThoiDiemCapNhat     DATETIME2(0)    NOT NULL CONSTRAINT DF_BL_CapNhat DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_BANGLUONGTHANG PRIMARY KEY (MaBangLuong),
        CONSTRAINT UQ_BANGLUONG_Thang_NV UNIQUE (ThangNam, MaNhanVien),
        CONSTRAINT FK_BL_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT FK_BL_NVLAP FOREIGN KEY (MaNhanVienLap) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT CK_BL_ThangNam CHECK (ThangNam LIKE '[2][0][0-9][0-9]-[0-1][0-9]'),
        CONSTRAINT CK_BL_SoTien CHECK (
            SoCaLam >= 0 AND SoLuotShipHoanThanh >= 0
            AND LuongCoBan >= 0 AND LuongTheoCa >= 0 AND TienHoaHong >= 0
            AND ThuongKhac >= 0 AND KhauTruChenhLechKet >= 0 AND KhauTruKhac >= 0
            AND TongThucLinh >= 0
        ),
        CONSTRAINT CK_BL_TrangThai CHECK (TrangThaiDuyet IN (N'Nháp', N'Đã duyệt', N'Đã thanh toán')),
        CONSTRAINT CK_BL_PTTT CHECK (PhuongThucThanhToan IS NULL OR PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản'))
    );
    PRINT N'==> [V005] Đã tạo bảng dbo.BANGLUONGTHANG.';
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_BANGLUONGTHANG_Thang' AND object_id = OBJECT_ID(N'dbo.BANGLUONGTHANG'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_BANGLUONGTHANG_Thang
    ON dbo.BANGLUONGTHANG (ThangNam DESC, TrangThaiDuyet)
    INCLUDE (MaNhanVien, TongThucLinh);
END;
GO

-- Ghi nhận phiên bản V005 vào LICHSUMIGRATION
IF OBJECT_ID(N'dbo.LICHSUMIGRATION', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.LICHSUMIGRATION WHERE PhienBan = 'V005')
BEGIN
    INSERT INTO dbo.LICHSUMIGRATION (PhienBan, TenFile)
    VALUES ('V005', N'V005__pnl_operating_expenses_attendance_payroll.sql');
END;
GO

PRINT N'==> [V005] Hoàn tất nâng cấp lược đồ Phase 4 (Tài chính P&L, Chấm công 3 ca & Lương/Hoa hồng).';
GO
