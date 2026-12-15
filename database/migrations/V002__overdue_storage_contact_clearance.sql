-- ============================================================================
-- DỰ ÁN: EVO LAUNDRY v2 — MIGRATION V002 (PHASE 1: ĐỒ TỒN QUÁ HẠN & KỆ 2HAND)
-- Mục tiêu (idempotent / chạy lặp an toàn):
--   1. GIAHANLUUKHO       : Phí lưu kho lũy tiến & Gia hạn giữ đồ (sau 30 ngày)
--   2. LICHSULIENHEQUAHAN : Nhật ký bằng chứng liên hệ khách (khóa cứng 3 lần / 3 ngày)
--   3. DOTXULYDOTON       : Đợt xử lý đồ tồn quá 1 năm (Chủ tiệm duyệt)
--   4. SANPHAMTHANHLY     : Danh mục món xử lý 4 đầu ra (2hand / Tái chế / Từ thiện / Tiêu hủy)
--   5. DONBANTHANHLY      : Hóa đơn bán thanh lý 2hand & tái chế, tự đối trừ phí giặt cũ
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Bảng Gia hạn lưu kho & Thu phí lưu kho
IF OBJECT_ID(N'dbo.GIAHANLUUKHO', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.GIAHANLUUKHO (
        MaGiaHan            VARCHAR(20)     NOT NULL,
        MaDonGiat           VARCHAR(20)     NOT NULL,
        TuNgay              DATE            NOT NULL,
        DenNgay             DATE            NOT NULL,
        SoTuanTinhPhi       INT             NOT NULL CONSTRAINT DF_GHLK_SoTuan DEFAULT (0),
        PhiLuuKho           DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_GHLK_Phi DEFAULT (0),
        PhuongThucThanhToan NVARCHAR(30)    NULL,
        TrangThaiThanhToan  NVARCHAR(30)    NOT NULL CONSTRAINT DF_GHLK_TTTT DEFAULT (N'Đã thanh toán'),
        KenhYeuCau          NVARCHAR(30)    NOT NULL CONSTRAINT DF_GHLK_Kenh DEFAULT (N'Tại quầy'),
        ThoiDiemTao         DATETIME2(0)    NOT NULL CONSTRAINT DF_GHLK_Tao DEFAULT (SYSDATETIME()),
        MaCaLamViec         VARCHAR(20)     NULL,
        MaNhanVien          VARCHAR(20)     NULL,
        GhiChu              NVARCHAR(300)   NULL,
        CONSTRAINT PK_GIAHANLUUKHO PRIMARY KEY (MaGiaHan),
        CONSTRAINT FK_GHLK_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY (MaDonGiat),
        CONSTRAINT FK_GHLK_CALAMVIEC FOREIGN KEY (MaCaLamViec) REFERENCES dbo.CALAMVIEC (MaCaLamViec),
        CONSTRAINT FK_GHLK_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT CK_GHLK_Ngay CHECK (DenNgay > TuNgay),
        CONSTRAINT CK_GHLK_SoTuanPhi CHECK (SoTuanTinhPhi >= 0 AND PhiLuuKho >= 0),
        CONSTRAINT CK_GHLK_PTTT CHECK (PhuongThucThanhToan IS NULL OR PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản')),
        CONSTRAINT CK_GHLK_TTTT CHECK (TrangThaiThanhToan IN (N'Chờ thanh toán', N'Đã thanh toán')),
        CONSTRAINT CK_GHLK_Kenh CHECK (KenhYeuCau IN (N'Tại quầy', N'Cổng khách hàng', N'Điện thoại/Zalo')),
        CONSTRAINT CK_GHLK_DongBoTT CHECK (
            (TrangThaiThanhToan = N'Chờ thanh toán')
            OR
            (TrangThaiThanhToan = N'Đã thanh toán' AND (PhiLuuKho = 0 OR (PhuongThucThanhToan IS NOT NULL AND MaCaLamViec IS NOT NULL)))
        )
    );
    PRINT N'==> [V002] Đã tạo bảng dbo.GIAHANLUUKHO.';
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_GIAHANLUUKHO_MaDonGiat' AND object_id = OBJECT_ID(N'dbo.GIAHANLUUKHO'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_GIAHANLUUKHO_MaDonGiat
    ON dbo.GIAHANLUUKHO (MaDonGiat, DenNgay DESC)
    INCLUDE (TrangThaiThanhToan, PhiLuuKho, PhuongThucThanhToan, MaCaLamViec, ThoiDiemTao);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_GIAHANLUUKHO_CaLamViec' AND object_id = OBJECT_ID(N'dbo.GIAHANLUUKHO'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_GIAHANLUUKHO_CaLamViec
    ON dbo.GIAHANLUUKHO (MaCaLamViec, TrangThaiThanhToan, PhuongThucThanhToan)
    INCLUDE (PhiLuuKho, ThoiDiemTao)
    WHERE MaCaLamViec IS NOT NULL;
END;
GO

-- 2. Bảng Nhật ký bằng chứng liên hệ khách (bắt buộc >= 3 lần ở 3 ngày khác nhau mới mở khóa xử lý quá hạn)
IF OBJECT_ID(N'dbo.LICHSULIENHEQUAHAN', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.LICHSULIENHEQUAHAN (
        MaLienHe            VARCHAR(20)     NOT NULL,
        MaDonGiat           VARCHAR(20)     NOT NULL,
        LanThu              INT             NOT NULL,
        KenhLienHe          NVARCHAR(30)    NOT NULL,
        ThoiDiemLienHe      DATETIME2(0)    NOT NULL CONSTRAINT DF_LSLH_ThoiDiem DEFAULT (SYSDATETIME()),
        KetQuaLienHe        NVARCHAR(50)    NOT NULL,
        GhiChu              NVARCHAR(400)   NULL,
        DuongDanBangChung   NVARCHAR(500)   NULL,
        MaNhanVien          VARCHAR(20)     NOT NULL,
        CONSTRAINT PK_LICHSULIENHEQUAHAN PRIMARY KEY (MaLienHe),
        CONSTRAINT FK_LSLH_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY (MaDonGiat),
        CONSTRAINT FK_LSLH_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT CK_LSLH_LanThu CHECK (LanThu >= 1),
        CONSTRAINT CK_LSLH_Kenh CHECK (KenhLienHe IN (N'Gọi điện', N'Zalo', N'SMS', N'Email')),
        CONSTRAINT CK_LSLH_KetQua CHECK (
            KetQuaLienHe IN (N'Khách hẹn lấy', N'Khách xin gia hạn', N'Không nghe máy', N'Thuê bao/Sai số', N'Khách xác nhận bỏ đồ')
        )
    );
    PRINT N'==> [V002] Đã tạo bảng dbo.LICHSULIENHEQUAHAN.';
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LICHSULIENHEQUAHAN_MaDonGiat' AND object_id = OBJECT_ID(N'dbo.LICHSULIENHEQUAHAN'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_LICHSULIENHEQUAHAN_MaDonGiat
    ON dbo.LICHSULIENHEQUAHAN (MaDonGiat, ThoiDiemLienHe DESC)
    INCLUDE (LanThu, KenhLienHe, KetQuaLienHe, MaNhanVien);
END;
GO

-- 3. Bảng Đợt xử lý đồ tồn quá 1 năm (do Chủ tiệm lập/duyệt)
IF OBJECT_ID(N'dbo.DOTXULYDOTON', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DOTXULYDOTON (
        MaDotXuLy           VARCHAR(20)     NOT NULL,
        NgayLap             DATETIME2(0)    NOT NULL CONSTRAINT DF_DOTXL_NgayLap DEFAULT (SYSDATETIME()),
        MaNhanVienLap       VARCHAR(20)     NOT NULL,
        MaChuTiemDuyet      VARCHAR(20)     NULL,
        ThoiDiemDuyet       DATETIME2(0)    NULL,
        TrangThaiDuyet      NVARCHAR(30)    NOT NULL CONSTRAINT DF_DOTXL_TrangThai DEFAULT (N'Chờ duyệt'),
        GhiChu              NVARCHAR(400)   NULL,
        CONSTRAINT PK_DOTXULYDOTON PRIMARY KEY (MaDotXuLy),
        CONSTRAINT FK_DOTXL_NVLap FOREIGN KEY (MaNhanVienLap) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT FK_DOTXL_ChuTiem FOREIGN KEY (MaChuTiemDuyet) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT CK_DOTXL_TrangThai CHECK (TrangThaiDuyet IN (N'Chờ duyệt', N'Đã duyệt', N'Đã hủy'))
    );
    PRINT N'==> [V002] Đã tạo bảng dbo.DOTXULYDOTON.';
END;
GO

-- 4. Bảng Sản phẩm / Hạng mục xử lý đồ tồn (4 đầu ra: 2hand / Tái chế vải / Từ thiện / Tiêu hủy)
IF OBJECT_ID(N'dbo.SANPHAMTHANHLY', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SANPHAMTHANHLY (
        MaSanPhamTL         VARCHAR(20)     NOT NULL,
        MaDotXuLy           VARCHAR(20)     NOT NULL,
        MaDonGiat           VARCHAR(20)     NOT NULL,
        HinhThucXuLy        NVARCHAR(40)    NOT NULL,
        TenMoTaMonDo        NVARCHAR(200)   NOT NULL,
        PhanLoaiDo          NVARCHAR(50)    NOT NULL CONSTRAINT DF_SPTL_PhanLoai DEFAULT (N'Áo quần'),
        HinhAnhUrl          NVARCHAR(500)   NULL,
        GiaNiemYetTL        DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_SPTL_Gia DEFAULT (0),
        KhoiLuongKg         DECIMAL(10, 2)  NULL,
        TrangThaiBan        NVARCHAR(30)    NOT NULL CONSTRAINT DF_SPTL_TrangThai DEFAULT (N'Chờ duyệt'),
        DonViNhanTuThien    NVARCHAR(200)   NULL,
        ThoiDiemCapNhat     DATETIME2(0)    NOT NULL CONSTRAINT DF_SPTL_CapNhat DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_SANPHAMTHANHLY PRIMARY KEY (MaSanPhamTL),
        CONSTRAINT FK_SPTL_DOTXULY FOREIGN KEY (MaDotXuLy) REFERENCES dbo.DOTXULYDOTON (MaDotXuLy) ON DELETE CASCADE,
        CONSTRAINT FK_SPTL_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY (MaDonGiat),
        CONSTRAINT CK_SPTL_HinhThuc CHECK (
            HinhThucXuLy IN (N'Bán thanh lý 2hand', N'Bán tái chế vải', N'Từ thiện', N'Tiêu hủy')
        ),
        CONSTRAINT CK_SPTL_PhanLoai CHECK (
            PhanLoaiDo IN (N'Áo quần', N'Áo khoác', N'Chăn ga', N'Phụ kiện/Khác')
        ),
        CONSTRAINT CK_SPTL_GiaKL CHECK (
            GiaNiemYetTL >= 0 AND (KhoiLuongKg IS NULL OR KhoiLuongKg > 0)
        ),
        CONSTRAINT CK_SPTL_TrangThai CHECK (
            TrangThaiBan IN (N'Chờ duyệt', N'Đang bán', N'Đã bán', N'Đã xử lý', N'Đã hủy')
        )
    );
    PRINT N'==> [V002] Đã tạo bảng dbo.SANPHAMTHANHLY.';
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_SANPHAMTHANHLY_TrangThai' AND object_id = OBJECT_ID(N'dbo.SANPHAMTHANHLY'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_SANPHAMTHANHLY_TrangThai
    ON dbo.SANPHAMTHANHLY (TrangThaiBan, HinhThucXuLy, ThoiDiemCapNhat DESC)
    INCLUDE (MaDotXuLy, MaDonGiat, TenMoTaMonDo, PhanLoaiDo, GiaNiemYetTL);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_SANPHAMTHANHLY_MaDonGiat' AND object_id = OBJECT_ID(N'dbo.SANPHAMTHANHLY'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_SANPHAMTHANHLY_MaDonGiat
    ON dbo.SANPHAMTHANHLY (MaDonGiat, TrangThaiBan);
END;
GO

-- 5. Bảng Hóa đơn bán thanh lý 2hand / vải tái chế (tự động đối trừ phí giặt chưa thu & hạch toán vào P&L)
IF OBJECT_ID(N'dbo.DONBANTHANHLY', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DONBANTHANHLY (
        MaDonTL             VARCHAR(20)     NOT NULL,
        MaSanPhamTL         VARCHAR(20)     NOT NULL,
        SoTienThu           DECIMAL(14, 0)  NOT NULL,
        PhuongThucThanhToan NVARCHAR(30)    NOT NULL,
        ThoiDiemBan         DATETIME2(0)    NOT NULL CONSTRAINT DF_DBTL_ThoiDiem DEFAULT (SYSDATETIME()),
        MaKhachMua          VARCHAR(20)     NULL,
        TenKhachMua         NVARCHAR(100)   NOT NULL,
        SoTienBuPhiGiatCu   DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_DBTL_BuPhi DEFAULT (0),
        SoTienDoanhThuPhu   DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_DBTL_DTPhu DEFAULT (0),
        MaCaLamViec         VARCHAR(20)     NOT NULL,
        MaNhanVienBan       VARCHAR(20)     NOT NULL,
        GhiChu              NVARCHAR(300)   NULL,
        CONSTRAINT PK_DONBANTHANHLY PRIMARY KEY (MaDonTL),
        CONSTRAINT UQ_DONBANTHANHLY_SanPham UNIQUE (MaSanPhamTL),
        CONSTRAINT FK_DBTL_SANPHAM FOREIGN KEY (MaSanPhamTL) REFERENCES dbo.SANPHAMTHANHLY (MaSanPhamTL),
        CONSTRAINT FK_DBTL_KHACHHANG FOREIGN KEY (MaKhachMua) REFERENCES dbo.KHACHHANG (MaKhachHang),
        CONSTRAINT FK_DBTL_CALAMVIEC FOREIGN KEY (MaCaLamViec) REFERENCES dbo.CALAMVIEC (MaCaLamViec),
        CONSTRAINT FK_DBTL_NHANVIEN FOREIGN KEY (MaNhanVienBan) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT CK_DBTL_SoTien CHECK (
            SoTienThu > 0 AND SoTienBuPhiGiatCu >= 0 AND SoTienDoanhThuPhu >= 0
            AND (SoTienBuPhiGiatCu + SoTienDoanhThuPhu = SoTienThu)
        ),
        CONSTRAINT CK_DBTL_PTTT CHECK (PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản'))
    );
    PRINT N'==> [V002] Đã tạo bảng dbo.DONBANTHANHLY.';
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DONBANTHANHLY_Ca_ThoiDiem' AND object_id = OBJECT_ID(N'dbo.DONBANTHANHLY'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_DONBANTHANHLY_Ca_ThoiDiem
    ON dbo.DONBANTHANHLY (MaCaLamViec, PhuongThucThanhToan, ThoiDiemBan DESC)
    INCLUDE (SoTienThu, SoTienBuPhiGiatCu, SoTienDoanhThuPhu);
END;
GO

-- Ghi nhận phiên bản migration V002
IF OBJECT_ID(N'dbo.LICHSUMIGRATION', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.LICHSUMIGRATION WHERE PhienBan = 'V002')
BEGIN
    INSERT INTO dbo.LICHSUMIGRATION (PhienBan, TenFile)
    VALUES ('V002', N'V002__overdue_storage_contact_clearance.sql');
END;
GO

PRINT N'==> [V002] Hoàn tất nâng cấp lược đồ Phase 1 (Lưu kho, Nhật ký liên hệ 3 lần, Đợt xử lý & Kệ 2hand).';
GO
