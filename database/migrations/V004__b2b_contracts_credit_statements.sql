-- ============================================================================
-- DỰ ÁN: EVO LAUNDRY v2 — MIGRATION V004 (PHASE 3: GIẶT HỢP ĐỒNG B2B)
-- Mục tiêu (idempotent / chạy lặp an toàn):
--   1. Mở rộng KHACHHANG (LoaiKhachHang, MaSoThue, Email)
--   2. Tạo 4 bảng B2B: HOPDONGB2B, BANGGIAB2B, BANGKECONGNOB2B, THANHTOANBANGKEB2B
--   3. Bổ sung DONGIATSAY.MaHopDong & DONGIATSAY.MaBangKe + mở rộng CHECK chỉ cho
--      phép 'Ghi nợ B2B' khi MaHopDong IS NOT NULL (khách lẻ B2C vẫn khóa ghi nợ 100%)
--   4. Seed sẵn 1 hợp đồng mẫu tại TP. Huế (Khách sạn Sông Hương Riverside)
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Mở rộng KHACHHANG hỗ trợ phân loại Doanh nghiệp B2B
IF COL_LENGTH(N'dbo.KHACHHANG', N'LoaiKhachHang') IS NULL
BEGIN
    ALTER TABLE dbo.KHACHHANG
    ADD LoaiKhachHang NVARCHAR(20) NOT NULL CONSTRAINT DF_KHACHHANG_Loai DEFAULT (N'Cá nhân');
END;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = N'CK_KHACHHANG_Loai' AND parent_object_id = OBJECT_ID(N'dbo.KHACHHANG')
)
BEGIN
    ALTER TABLE dbo.KHACHHANG WITH CHECK
    ADD CONSTRAINT CK_KHACHHANG_Loai CHECK (LoaiKhachHang IN (N'Cá nhân', N'Doanh nghiệp B2B'));
END;
GO

IF COL_LENGTH(N'dbo.KHACHHANG', N'MaSoThue') IS NULL
BEGIN
    ALTER TABLE dbo.KHACHHANG ADD MaSoThue VARCHAR(20) NULL;
END;
GO

IF COL_LENGTH(N'dbo.KHACHHANG', N'Email') IS NULL
BEGIN
    ALTER TABLE dbo.KHACHHANG ADD Email VARCHAR(120) NULL;
END;
GO

-- 2. Bảng Hợp đồng B2B (Khách sạn, Homestay, Spa, Nhà hàng)
IF OBJECT_ID(N'dbo.HOPDONGB2B', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.HOPDONGB2B (
        MaHopDong        VARCHAR(20)     NOT NULL,
        MaKhachHang      VARCHAR(20)     NOT NULL,
        SoHopDong        VARCHAR(40)     NOT NULL,
        TenDonVi         NVARCHAR(150)   NOT NULL,
        LoaiDoiTac       NVARCHAR(40)    NOT NULL CONSTRAINT DF_HDB2B_Loai DEFAULT (N'Khách sạn'),
        NguoiDaiDien     NVARCHAR(100)   NULL,
        SoDienThoaiLienHe VARCHAR(15)    NULL,
        ChuKyDoiSoat     NVARCHAR(20)    NOT NULL CONSTRAINT DF_HDB2B_ChuKy DEFAULT (N'Tháng'),
        NgayChotSo       TINYINT         NOT NULL CONSTRAINT DF_HDB2B_NgayChot DEFAULT (28),
        HanMucCongNo     DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_HDB2B_HanMuc DEFAULT (10000000),
        NgayBatDau       DATE            NOT NULL,
        NgayKetThuc      DATE            NOT NULL,
        TrangThaiHopDong NVARCHAR(30)    NOT NULL CONSTRAINT DF_HDB2B_TrangThai DEFAULT (N'Đang hiệu lực'),
        GhiChu           NVARCHAR(400)   NULL,
        ThoiDiemTao      DATETIME2(0)    NOT NULL CONSTRAINT DF_HDB2B_Tao DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_HOPDONGB2B PRIMARY KEY (MaHopDong),
        CONSTRAINT UQ_HOPDONGB2B_SoHopDong UNIQUE (SoHopDong),
        CONSTRAINT FK_HDB2B_KHACHHANG FOREIGN KEY (MaKhachHang) REFERENCES dbo.KHACHHANG (MaKhachHang),
        CONSTRAINT CK_HDB2B_Loai CHECK (LoaiDoiTac IN (N'Khách sạn', N'Homestay', N'Spa', N'Nhà hàng', N'Khác')),
        CONSTRAINT CK_HDB2B_ChuKy CHECK (ChuKyDoiSoat IN (N'Tuần', N'Tháng')),
        CONSTRAINT CK_HDB2B_NgayChot CHECK (NgayChotSo BETWEEN 1 AND 31),
        CONSTRAINT CK_HDB2B_HanMuc CHECK (HanMucCongNo >= 0),
        CONSTRAINT CK_HDB2B_Ngay CHECK (NgayKetThuc >= NgayBatDau),
        CONSTRAINT CK_HDB2B_TrangThai CHECK (TrangThaiHopDong IN (N'Đang hiệu lực', N'Tạm ngưng', N'Hết hạn'))
    );
    PRINT N'==> [V004] Đã tạo bảng dbo.HOPDONGB2B.';
END;
GO

-- 3. Bảng Bảng giá hợp đồng riêng cho từng đối tác B2B
IF OBJECT_ID(N'dbo.BANGGIAB2B', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.BANGGIAB2B (
        MaHopDong             VARCHAR(20)    NOT NULL,
        MaDichVu              VARCHAR(20)    NOT NULL,
        DonGiaHopDong         DECIMAL(12, 0) NOT NULL,
        MucGiaToiThieuHopDong DECIMAL(12, 0) NOT NULL CONSTRAINT DF_BGB2B_Min DEFAULT (0),
        NgayHieuLuc           DATE           NOT NULL CONSTRAINT DF_BGB2B_Ngay DEFAULT (CAST(SYSDATETIME() AS DATE)),
        CONSTRAINT PK_BANGGIAB2B PRIMARY KEY (MaHopDong, MaDichVu),
        CONSTRAINT FK_BGB2B_HOPDONG FOREIGN KEY (MaHopDong) REFERENCES dbo.HOPDONGB2B (MaHopDong) ON DELETE CASCADE,
        CONSTRAINT FK_BGB2B_DICHVU FOREIGN KEY (MaDichVu) REFERENCES dbo.DICHVU (MaDichVu),
        CONSTRAINT CK_BGB2B_Gia CHECK (DonGiaHopDong > 0 AND MucGiaToiThieuHopDong >= 0)
    );
    PRINT N'==> [V004] Đã tạo bảng dbo.BANGGIAB2B.';
END;
GO

-- 4. Bảng Bảng kê Công nợ định kỳ B2B
IF OBJECT_ID(N'dbo.BANGKECONGNOB2B', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.BANGKECONGNOB2B (
        MaBangKe            VARCHAR(20)     NOT NULL,
        MaHopDong           VARCHAR(20)     NOT NULL,
        TuNgay              DATE            NOT NULL,
        DenNgay             DATE            NOT NULL,
        SoDonTrongKy        INT             NOT NULL CONSTRAINT DF_BKB2B_SoDon DEFAULT (0),
        TongTienDichVu      DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_BKB2B_DV DEFAULT (0),
        TongPhiGiaoNhan     DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_BKB2B_Ship DEFAULT (0),
        TongPhaiThu         DECIMAL(14, 0)  NOT NULL,
        DaThanhToan         DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_BKB2B_DaTT DEFAULT (0),
        HanThanhToan        DATE            NOT NULL,
        TrangThaiThanhToan  NVARCHAR(30)    NOT NULL CONSTRAINT DF_BKB2B_TTTT DEFAULT (N'Chưa thanh toán'),
        PhuongThucThanhToan NVARCHAR(30)    NULL,
        MaCaLamViec         VARCHAR(20)     NULL,
        ThoiDiemChot        DATETIME2(0)    NOT NULL CONSTRAINT DF_BKB2B_Chot DEFAULT (SYSDATETIME()),
        ThoiDiemThanhToan   DATETIME2(0)    NULL,
        MaNhanVienChot      VARCHAR(20)     NOT NULL,
        GhiChu              NVARCHAR(400)   NULL,
        CONSTRAINT PK_BANGKECONGNOB2B PRIMARY KEY (MaBangKe),
        CONSTRAINT FK_BKB2B_HOPDONG FOREIGN KEY (MaHopDong) REFERENCES dbo.HOPDONGB2B (MaHopDong),
        CONSTRAINT FK_BKB2B_CA FOREIGN KEY (MaCaLamViec) REFERENCES dbo.CALAMVIEC (MaCaLamViec),
        CONSTRAINT FK_BKB2B_NV FOREIGN KEY (MaNhanVienChot) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT CK_BKB2B_Ngay CHECK (DenNgay >= TuNgay),
        CONSTRAINT CK_BKB2B_SoTien CHECK (TongPhaiThu >= 0 AND DaThanhToan >= 0 AND DaThanhToan <= TongPhaiThu),
        CONSTRAINT CK_BKB2B_TTTT CHECK (TrangThaiThanhToan IN (N'Chưa thanh toán', N'Thanh toán một phần', N'Đã thanh toán')),
        CONSTRAINT CK_BKB2B_PTTT CHECK (PhuongThucThanhToan IS NULL OR PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản'))
    );
    PRINT N'==> [V004] Đã tạo bảng dbo.BANGKECONGNOB2B.';
END;
GO

-- 5. Bảng Nhật ký đợt thanh toán bảng kê B2B (hỗ trợ thanh toán 1 phần / nhiều đợt, đối soát két ca không đếm trùng)
IF OBJECT_ID(N'dbo.THANHTOANBANGKEB2B', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.THANHTOANBANGKEB2B (
        MaThanhToanBK       VARCHAR(20)     NOT NULL,
        MaBangKe            VARCHAR(20)     NOT NULL,
        SoTienThanhToan     DECIMAL(14, 0)  NOT NULL,
        PhuongThucThanhToan NVARCHAR(30)    NOT NULL,
        MaCaLamViec         VARCHAR(20)     NOT NULL,
        MaNhanVienThu       VARCHAR(20)     NOT NULL,
        ThoiDiemThu         DATETIME2(0)    NOT NULL CONSTRAINT DF_TTBK_ThoiDiem DEFAULT (SYSDATETIME()),
        GhiChu              NVARCHAR(300)   NULL,
        CONSTRAINT PK_THANHTOANBANGKEB2B PRIMARY KEY (MaThanhToanBK),
        CONSTRAINT FK_TTBK_BANGKE FOREIGN KEY (MaBangKe) REFERENCES dbo.BANGKECONGNOB2B (MaBangKe),
        CONSTRAINT FK_TTBK_CA FOREIGN KEY (MaCaLamViec) REFERENCES dbo.CALAMVIEC (MaCaLamViec),
        CONSTRAINT FK_TTBK_NV FOREIGN KEY (MaNhanVienThu) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT CK_TTBK_SoTien CHECK (SoTienThanhToan > 0),
        CONSTRAINT CK_TTBK_PTTT CHECK (PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản'))
    );
    PRINT N'==> [V004] Đã tạo bảng dbo.THANHTOANBANGKEB2B.';
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_THANHTOANBANGKEB2B_Ca' AND object_id = OBJECT_ID(N'dbo.THANHTOANBANGKEB2B'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_THANHTOANBANGKEB2B_Ca
    ON dbo.THANHTOANBANGKEB2B (MaCaLamViec, PhuongThucThanhToan, ThoiDiemThu DESC)
    INCLUDE (SoTienThanhToan, MaBangKe);
END;
GO

-- 6. Gắn MaHopDong & MaBangKe vào DONGIATSAY + tách chặt luật ghi nợ B2B vs B2C
IF COL_LENGTH(N'dbo.DONGIATSAY', N'MaHopDong') IS NULL
BEGIN
    ALTER TABLE dbo.DONGIATSAY ADD MaHopDong VARCHAR(20) NULL;
    ALTER TABLE dbo.DONGIATSAY ADD CONSTRAINT FK_DONGIATSAY_HOPDONGB2B FOREIGN KEY (MaHopDong) REFERENCES dbo.HOPDONGB2B (MaHopDong);
END;
GO

IF COL_LENGTH(N'dbo.DONGIATSAY', N'MaBangKe') IS NULL
BEGIN
    ALTER TABLE dbo.DONGIATSAY ADD MaBangKe VARCHAR(20) NULL;
    ALTER TABLE dbo.DONGIATSAY ADD CONSTRAINT FK_DONGIATSAY_BANGKEB2B FOREIGN KEY (MaBangKe) REFERENCES dbo.BANGKECONGNOB2B (MaBangKe);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DONGIATSAY_HopDong_BangKe' AND object_id = OBJECT_ID(N'dbo.DONGIATSAY'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_DONGIATSAY_HopDong_BangKe
    ON dbo.DONGIATSAY (MaHopDong, MaBangKe, TrangThaiThanhToan)
    INCLUDE (TrangThaiDon, ThoiDiemTao)
    WHERE MaHopDong IS NOT NULL;
END;
GO

-- Mở rộng 3 ràng buộc CHECK trên DONGIATSAY: CHỈ cho phép 'Ghi nợ B2B' khi MaHopDong IS NOT NULL
IF EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = N'CK_DONGIATSAY_TrangThaiTT'
      AND parent_object_id = OBJECT_ID(N'dbo.DONGIATSAY')
      AND definition NOT LIKE N'%Ghi nợ B2B%'
)
BEGIN
    ALTER TABLE dbo.DONGIATSAY DROP CONSTRAINT CK_DONGIATSAY_TrangThaiTT;
    ALTER TABLE dbo.DONGIATSAY WITH CHECK
    ADD CONSTRAINT CK_DONGIATSAY_TrangThaiTT CHECK (
        TrangThaiThanhToan IN (N'Chưa thanh toán', N'Đã thanh toán')
        OR (TrangThaiThanhToan = N'Ghi nợ B2B' AND MaHopDong IS NOT NULL)
    );
END;
GO

IF EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = N'CK_DONGIATSAY_DongBoThanhToan'
      AND parent_object_id = OBJECT_ID(N'dbo.DONGIATSAY')
      AND definition NOT LIKE N'%Ghi nợ B2B%'
)
BEGIN
    ALTER TABLE dbo.DONGIATSAY DROP CONSTRAINT CK_DONGIATSAY_DongBoThanhToan;
    ALTER TABLE dbo.DONGIATSAY WITH CHECK
    ADD CONSTRAINT CK_DONGIATSAY_DongBoThanhToan CHECK (
        (TrangThaiThanhToan IN (N'Chưa thanh toán', N'Ghi nợ B2B') AND PhuongThucThanhToan IS NULL AND ThoiDiemThanhToan IS NULL AND MaCaLamViec IS NULL)
        OR
        (TrangThaiThanhToan = N'Đã thanh toán' AND PhuongThucThanhToan IS NOT NULL AND ThoiDiemThanhToan IS NOT NULL AND MaCaLamViec IS NOT NULL)
    );
END;
GO

IF EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = N'CK_DONGIATSAY_DongBoTraDo'
      AND parent_object_id = OBJECT_ID(N'dbo.DONGIATSAY')
      AND definition NOT LIKE N'%Ghi nợ B2B%'
)
BEGIN
    ALTER TABLE dbo.DONGIATSAY DROP CONSTRAINT CK_DONGIATSAY_DongBoTraDo;
    ALTER TABLE dbo.DONGIATSAY WITH CHECK
    ADD CONSTRAINT CK_DONGIATSAY_DongBoTraDo CHECK (
        (TrangThaiDon <> N'Đã trả hàng' AND ThoiDiemTraDo IS NULL)
        OR
        (TrangThaiDon = N'Đã trả hàng' AND ThoiDiemTraDo IS NOT NULL AND (TrangThaiThanhToan = N'Đã thanh toán' OR (TrangThaiThanhToan = N'Ghi nợ B2B' AND MaHopDong IS NOT NULL)))
    );
END;
GO

-- Ghi nhận phiên bản migration V004
IF OBJECT_ID(N'dbo.LICHSUMIGRATION', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.LICHSUMIGRATION WHERE PhienBan = 'V004')
BEGIN
    INSERT INTO dbo.LICHSUMIGRATION (PhienBan, TenFile)
    VALUES ('V004', N'V004__b2b_contracts_credit_statements.sql');
END;
GO

PRINT N'==> [V004] Hoàn tất nâng cấp lược đồ Phase 3 (Giặt hợp đồng B2B, Bảng giá riêng & Công nợ định kỳ).';
GO
