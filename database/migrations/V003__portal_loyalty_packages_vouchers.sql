-- ============================================================================
-- DỰ ÁN: EVO LAUNDRY v2 — MIGRATION V003 (PHASE 2: PORTAL, THÀNH VIÊN, GÓI & VOUCHER)
-- Mục tiêu (idempotent / chạy lặp an toàn):
--   1. DONGIATSAY.MaTraCuu + mở rộng Phương thức thanh toán hỗ trợ 'Ví thành viên'
--   2. TAIKHOANTHANHVIEN & GIAODICHVI (Hạng thành viên, tích điểm, ví trả trước sổ cái)
--   3. GOIDICHVU, DANGKYGOIGIAT, SUDUNGGOIGIAT (Gói giặt tháng theo kg)
--   4. KHUYENMAI & APDUNGKHUYENMAI (Mã giảm giá / khung giờ thấp điểm)
--   5. DANHGIADICHVU & DATLICHONLINE (Đánh giá 1–5 sao & Đặt lịch lấy đồ từ Cổng Khách hàng)
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Bổ sung cột MaTraCuu (QR token chống đoán mã tuần tự) trên DONGIATSAY
IF COL_LENGTH(N'dbo.DONGIATSAY', N'MaTraCuu') IS NULL
BEGIN
    ALTER TABLE dbo.DONGIATSAY ADD MaTraCuu VARCHAR(32) NULL;
    PRINT N'==> [V003] Đã thêm cột dbo.DONGIATSAY.MaTraCuu.';
END;
GO

-- Backfill MaTraCuu ngẫu nhiên cho các đơn lịch sử chưa có mã tra cứu
UPDATE dbo.DONGIATSAY
SET MaTraCuu = UPPER(LEFT(REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', ''), 16))
WHERE MaTraCuu IS NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_DONGIATSAY_MaTraCuu' AND object_id = OBJECT_ID(N'dbo.DONGIATSAY'))
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX UX_DONGIATSAY_MaTraCuu
    ON dbo.DONGIATSAY (MaTraCuu)
    WHERE MaTraCuu IS NOT NULL;
    PRINT N'==> [V003] Đã thêm UX_DONGIATSAY_MaTraCuu.';
END;
GO

-- Mở rộng CK_DONGIATSAY_PhuongThucTT để chấp nhận 'Ví thành viên' (giữ nguyên tương thích ngược)
IF EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = N'CK_DONGIATSAY_PhuongThucTT'
      AND parent_object_id = OBJECT_ID(N'dbo.DONGIATSAY')
      AND definition NOT LIKE N'%Ví thành viên%'
)
BEGIN
    ALTER TABLE dbo.DONGIATSAY DROP CONSTRAINT CK_DONGIATSAY_PhuongThucTT;
    ALTER TABLE dbo.DONGIATSAY WITH CHECK
    ADD CONSTRAINT CK_DONGIATSAY_PhuongThucTT CHECK (
        PhuongThucThanhToan IS NULL
        OR PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản', N'Ví thành viên')
    );
    PRINT N'==> [V003] Đã mở rộng CK_DONGIATSAY_PhuongThucTT hỗ trợ Ví thành viên.';
END;
GO

-- 2. Tài khoản thành viên (Hạng, Điểm tích lũy, Ví trả trước)
IF OBJECT_ID(N'dbo.TAIKHOANTHANHVIEN', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.TAIKHOANTHANHVIEN (
        MaKhachHang     VARCHAR(20)     NOT NULL,
        HangThanhVien   NVARCHAR(20)    NOT NULL CONSTRAINT DF_TKTV_Hang DEFAULT (N'Đồng'),
        DiemTichLuy     INT             NOT NULL CONSTRAINT DF_TKTV_Diem DEFAULT (0),
        SoDuVi          DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_TKTV_SoDu DEFAULT (0),
        NgayCapNhat     DATETIME2(0)    NOT NULL CONSTRAINT DF_TKTV_CapNhat DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_TAIKHOANTHANHVIEN PRIMARY KEY (MaKhachHang),
        CONSTRAINT FK_TKTV_KHACHHANG FOREIGN KEY (MaKhachHang) REFERENCES dbo.KHACHHANG (MaKhachHang),
        CONSTRAINT CK_TKTV_Hang CHECK (HangThanhVien IN (N'Đồng', N'Bạc', N'Vàng')),
        CONSTRAINT CK_TKTV_DiemSoDu CHECK (DiemTichLuy >= 0 AND SoDuVi >= 0)
    );
    PRINT N'==> [V003] Đã tạo bảng dbo.TAIKHOANTHANHVIEN.';
END;
GO

-- 3. Sổ cái giao dịch ví & điểm (bất biến / append-only)
IF OBJECT_ID(N'dbo.GIAODICHVI', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.GIAODICHVI (
        MaGiaoDich          VARCHAR(20)     NOT NULL,
        MaKhachHang         VARCHAR(20)     NOT NULL,
        LoaiGiaoDich        NVARCHAR(30)    NOT NULL,
        SoTien              DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_GDV_SoTien DEFAULT (0),
        SoDiemThayDoi       INT             NOT NULL CONSTRAINT DF_GDV_SoDiem DEFAULT (0),
        SoDuSauGiaoDich     DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_GDV_SoDuSau DEFAULT (0),
        PhuongThucThanhToan NVARCHAR(30)    NULL,
        MaDonGiat           VARCHAR(20)     NULL,
        MaCaLamViec         VARCHAR(20)     NULL,
        MaNhanVien          VARCHAR(20)     NULL,
        ThoiDiem            DATETIME2(0)    NOT NULL CONSTRAINT DF_GDV_ThoiDiem DEFAULT (SYSDATETIME()),
        GhiChu              NVARCHAR(300)   NULL,
        CONSTRAINT PK_GIAODICHVI PRIMARY KEY (MaGiaoDich),
        CONSTRAINT FK_GDV_KHACHHANG FOREIGN KEY (MaKhachHang) REFERENCES dbo.KHACHHANG (MaKhachHang),
        CONSTRAINT FK_GDV_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY (MaDonGiat),
        CONSTRAINT FK_GDV_CALAMVIEC FOREIGN KEY (MaCaLamViec) REFERENCES dbo.CALAMVIEC (MaCaLamViec),
        CONSTRAINT FK_GDV_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT CK_GDV_Loai CHECK (
            LoaiGiaoDich IN (N'Nạp ví', N'Thanh toán đơn', N'Tích điểm', N'Đổi điểm', N'Mua gói tháng', N'Hoàn tiền')
        ),
        CONSTRAINT CK_GDV_PTTT CHECK (
            PhuongThucThanhToan IS NULL
            OR PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản', N'Ví thành viên')
        )
    );
    PRINT N'==> [V003] Đã tạo bảng dbo.GIAODICHVI.';
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_GIAODICHVI_Khach_ThoiDiem' AND object_id = OBJECT_ID(N'dbo.GIAODICHVI'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_GIAODICHVI_Khach_ThoiDiem
    ON dbo.GIAODICHVI (MaKhachHang, ThoiDiem DESC)
    INCLUDE (LoaiGiaoDich, SoTien, SoDiemThayDoi, SoDuSauGiaoDich);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_GIAODICHVI_Ca_Loai' AND object_id = OBJECT_ID(N'dbo.GIAODICHVI'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_GIAODICHVI_Ca_Loai
    ON dbo.GIAODICHVI (MaCaLamViec, LoaiGiaoDich, PhuongThucThanhToan)
    INCLUDE (SoTien)
    WHERE MaCaLamViec IS NOT NULL;
END;
GO

-- 4. Danh mục Gói giặt theo tháng (Kg)
IF OBJECT_ID(N'dbo.GOIDICHVU', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.GOIDICHVU (
        MaGoi           VARCHAR(20)     NOT NULL,
        TenGoi          NVARCHAR(120)   NOT NULL,
        MoTa            NVARCHAR(300)   NULL,
        SoKgDinhMuc     DECIMAL(10, 2)  NOT NULL,
        SoNgayHieuLuc   INT             NOT NULL,
        GiaBan          DECIMAL(12, 0)  NOT NULL,
        TrangThaiApDung NVARCHAR(30)    NOT NULL CONSTRAINT DF_GDV_TrangThai DEFAULT (N'Đang áp dụng'),
        CONSTRAINT PK_GOIDICHVU PRIMARY KEY (MaGoi),
        CONSTRAINT CK_GOIDICHVU_SoLieu CHECK (SoKgDinhMuc > 0 AND SoNgayHieuLuc > 0 AND GiaBan > 0),
        CONSTRAINT CK_GOIDICHVU_TrangThai CHECK (TrangThaiApDung IN (N'Đang áp dụng', N'Ngừng áp dụng'))
    );
    PRINT N'==> [V003] Đã tạo bảng dbo.GOIDICHVU.';
END;
GO

-- 5. Đăng ký Gói giặt tháng của khách hàng
IF OBJECT_ID(N'dbo.DANGKYGOIGIAT', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DANGKYGOIGIAT (
        MaDangKyGoi         VARCHAR(20)     NOT NULL,
        MaKhachHang         VARCHAR(20)     NOT NULL,
        MaGoi               VARCHAR(20)     NOT NULL,
        NgayBatDau          DATE            NOT NULL,
        NgayHetHan          DATE            NOT NULL,
        SoKgBanDau          DECIMAL(10, 2)  NOT NULL,
        SoKgConLai          DECIMAL(10, 2)  NOT NULL,
        GiaMuaThucTe        DECIMAL(12, 0)  NOT NULL,
        PhuongThucThanhToan NVARCHAR(30)    NOT NULL,
        TrangThai           NVARCHAR(30)    NOT NULL CONSTRAINT DF_DKGG_TrangThai DEFAULT (N'Đang hiệu lực'),
        MaCaLamViec         VARCHAR(20)     NULL,
        MaNhanVien          VARCHAR(20)     NOT NULL,
        ThoiDiemDangKy      DATETIME2(0)    NOT NULL CONSTRAINT DF_DKGG_Tao DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_DANGKYGOIGIAT PRIMARY KEY (MaDangKyGoi),
        CONSTRAINT FK_DKGG_KHACHHANG FOREIGN KEY (MaKhachHang) REFERENCES dbo.KHACHHANG (MaKhachHang),
        CONSTRAINT FK_DKGG_GOI FOREIGN KEY (MaGoi) REFERENCES dbo.GOIDICHVU (MaGoi),
        CONSTRAINT FK_DKGG_CA FOREIGN KEY (MaCaLamViec) REFERENCES dbo.CALAMVIEC (MaCaLamViec),
        CONSTRAINT FK_DKGG_NV FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT CK_DKGG_Ngay CHECK (NgayHetHan >= NgayBatDau),
        CONSTRAINT CK_DKGG_Kg CHECK (SoKgBanDau > 0 AND SoKgConLai >= 0 AND SoKgConLai <= SoKgBanDau),
        CONSTRAINT CK_DKGG_Gia CHECK (GiaMuaThucTe > 0),
        CONSTRAINT CK_DKGG_PTTT CHECK (PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản', N'Ví thành viên')),
        CONSTRAINT CK_DKGG_TrangThai CHECK (TrangThai IN (N'Đang hiệu lực', N'Đã dùng hết', N'Hết hạn', N'Đã hủy'))
    );
    PRINT N'==> [V003] Đã tạo bảng dbo.DANGKYGOIGIAT.';
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DANGKYGOIGIAT_Khach_TrangThai' AND object_id = OBJECT_ID(N'dbo.DANGKYGOIGIAT'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_DANGKYGOIGIAT_Khach_TrangThai
    ON dbo.DANGKYGOIGIAT (MaKhachHang, TrangThai, NgayHetHan)
    INCLUDE (MaGoi, SoKgConLai, GiaMuaThucTe);
END;
GO

-- 6. Nhật ký khấu trừ Kg từ Gói tháng cho từng đơn giặt
IF OBJECT_ID(N'dbo.SUDUNGGOIGIAT', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SUDUNGGOIGIAT (
        MaSuDungGoi     VARCHAR(20)     NOT NULL,
        MaDangKyGoi     VARCHAR(20)     NOT NULL,
        MaDonGiat       VARCHAR(20)     NOT NULL,
        SoKgKhauTru     DECIMAL(10, 2)  NOT NULL,
        SoTienGiamTuGoi DECIMAL(14, 0)  NOT NULL,
        ThoiDiemKhauTru DATETIME2(0)    NOT NULL CONSTRAINT DF_SDGG_ThoiDiem DEFAULT (SYSDATETIME()),
        MaNhanVien      VARCHAR(20)     NOT NULL,
        CONSTRAINT PK_SUDUNGGOIGIAT PRIMARY KEY (MaSuDungGoi),
        CONSTRAINT UQ_SUDUNGGOIGIAT_Don UNIQUE (MaDonGiat),
        CONSTRAINT FK_SDGG_DANGKY FOREIGN KEY (MaDangKyGoi) REFERENCES dbo.DANGKYGOIGIAT (MaDangKyGoi),
        CONSTRAINT FK_SDGG_DON FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY (MaDonGiat),
        CONSTRAINT FK_SDGG_NV FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT CK_SDGG_SoLieu CHECK (SoKgKhauTru > 0 AND SoTienGiamTuGoi >= 0)
    );
    PRINT N'==> [V003] Đã tạo bảng dbo.SUDUNGGOIGIAT.';
END;
GO

-- 7. Chương trình Khuyến mãi & Mã giảm giá (Voucher / Giờ thấp điểm)
IF OBJECT_ID(N'dbo.KHUYENMAI', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.KHUYENMAI (
        MaKhuyenMai      VARCHAR(20)     NOT NULL,
        MaCode           VARCHAR(30)     NOT NULL,
        TenChuongTrinh   NVARCHAR(150)   NOT NULL,
        LoaiGiam         NVARCHAR(20)    NOT NULL,
        GiaTriGiam       DECIMAL(12, 0)  NOT NULL,
        GiamToiDa        DECIMAL(12, 0)  NULL,
        DonToiThieu      DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_KM_DonTT DEFAULT (0),
        GioBatDauApDung  TIME(0)         NULL,
        GioKetThucApDung TIME(0)         NULL,
        NgayBatDau       DATE            NOT NULL,
        NgayKetThuc      DATE            NOT NULL,
        GioiHanLuot      INT             NULL,
        DaSuDung         INT             NOT NULL CONSTRAINT DF_KM_DaDung DEFAULT (0),
        TrangThai        NVARCHAR(30)    NOT NULL CONSTRAINT DF_KM_TrangThai DEFAULT (N'Đang áp dụng'),
        CONSTRAINT PK_KHUYENMAI PRIMARY KEY (MaKhuyenMai),
        CONSTRAINT UQ_KHUYENMAI_MaCode UNIQUE (MaCode),
        CONSTRAINT CK_KM_Loai CHECK (LoaiGiam IN (N'Phần trăm', N'Số tiền cố định')),
        CONSTRAINT CK_KM_GiaTri CHECK (
            GiaTriGiam > 0
            AND (LoaiGiam <> N'Phần trăm' OR GiaTriGiam <= 100)
            AND (GiamToiDa IS NULL OR GiamToiDa >= 0)
            AND DonToiThieu >= 0
        ),
        CONSTRAINT CK_KM_Ngay CHECK (NgayKetThuc >= NgayBatDau),
        CONSTRAINT CK_KM_Luot CHECK ((GioiHanLuot IS NULL OR GioiHanLuot > 0) AND DaSuDung >= 0),
        CONSTRAINT CK_KM_TrangThai CHECK (TrangThai IN (N'Đang áp dụng', N'Tạm ngừng', N'Hết hạn'))
    );
    PRINT N'==> [V003] Đã tạo bảng dbo.KHUYENMAI.';
END;
GO

-- 8. Lịch sử áp dụng Voucher cho từng đơn giặt (tối đa 1 voucher / đơn)
IF OBJECT_ID(N'dbo.APDUNGKHUYENMAI', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.APDUNGKHUYENMAI (
        MaDonGiat       VARCHAR(20)     NOT NULL,
        MaKhuyenMai     VARCHAR(20)     NOT NULL,
        SoTienGiam      DECIMAL(14, 0)  NOT NULL,
        ThoiDiemApDung  DATETIME2(0)    NOT NULL CONSTRAINT DF_ADKM_ThoiDiem DEFAULT (SYSDATETIME()),
        MaNhanVien      VARCHAR(20)     NULL,
        CONSTRAINT PK_APDUNGKHUYENMAI PRIMARY KEY (MaDonGiat),
        CONSTRAINT FK_ADKM_DON FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY (MaDonGiat),
        CONSTRAINT FK_ADKM_KM FOREIGN KEY (MaKhuyenMai) REFERENCES dbo.KHUYENMAI (MaKhuyenMai),
        CONSTRAINT FK_ADKM_NV FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT CK_ADKM_Giam CHECK (SoTienGiam > 0)
    );
    PRINT N'==> [V003] Đã tạo bảng dbo.APDUNGKHUYENMAI.';
END;
GO

-- 9. Đánh giá dịch vụ 1–5 sao từ Cổng Khách hàng
IF OBJECT_ID(N'dbo.DANHGIADICHVU', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DANHGIADICHVU (
        MaDanhGia       VARCHAR(20)     NOT NULL,
        MaDonGiat       VARCHAR(20)     NOT NULL,
        MaKhachHang     VARCHAR(20)     NOT NULL,
        SoSao           TINYINT         NOT NULL,
        TheNhanXet      NVARCHAR(250)   NULL,
        NhanXet         NVARCHAR(500)   NULL,
        ThoiDiemDanhGia DATETIME2(0)    NOT NULL CONSTRAINT DF_DGDV_ThoiDiem DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_DANHGIADICHVU PRIMARY KEY (MaDanhGia),
        CONSTRAINT UQ_DANHGIADICHVU_Don UNIQUE (MaDonGiat),
        CONSTRAINT FK_DGDV_DON FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY (MaDonGiat),
        CONSTRAINT FK_DGDV_KH FOREIGN KEY (MaKhachHang) REFERENCES dbo.KHACHHANG (MaKhachHang),
        CONSTRAINT CK_DGDV_Sao CHECK (SoSao BETWEEN 1 AND 5)
    );
    PRINT N'==> [V003] Đã tạo bảng dbo.DANHGIADICHVU.';
END;
GO

-- 10. Đặt lịch lấy đồ online từ Cổng Khách hàng (chờ quầy POS xác nhận)
IF OBJECT_ID(N'dbo.DATLICHONLINE', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DATLICHONLINE (
        MaDatLich          VARCHAR(20)     NOT NULL,
        HoTenKhach         NVARCHAR(100)   NOT NULL,
        SoDienThoai        VARCHAR(15)     NOT NULL,
        DiaChiLayDo        NVARCHAR(255)   NOT NULL,
        ThoiGianHenLay     DATETIME2(0)    NOT NULL,
        NhomDichVuDuKien   NVARCHAR(100)   NOT NULL CONSTRAINT DF_DLO_Nhom DEFAULT (N'Giặt sấy áo quần'),
        GhiChu             NVARCHAR(400)   NULL,
        TrangThaiDatLich   NVARCHAR(30)    NOT NULL CONSTRAINT DF_DLO_TrangThai DEFAULT (N'Chờ xác nhận'),
        MaDonGiat          VARCHAR(20)     NULL,
        MaNhanVienXuLy     VARCHAR(20)     NULL,
        ThoiDiemTao        DATETIME2(0)    NOT NULL CONSTRAINT DF_DLO_Tao DEFAULT (SYSDATETIME()),
        ThoiDiemCapNhat    DATETIME2(0)    NOT NULL CONSTRAINT DF_DLO_CapNhat DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_DATLICHONLINE PRIMARY KEY (MaDatLich),
        CONSTRAINT FK_DLO_DON FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY (MaDonGiat),
        CONSTRAINT FK_DLO_NV FOREIGN KEY (MaNhanVienXuLy) REFERENCES dbo.NHANVIEN (MaNhanVien),
        CONSTRAINT CK_DLO_TrangThai CHECK (TrangThaiDatLich IN (N'Chờ xác nhận', N'Đã xác nhận', N'Đã hủy'))
    );
    PRINT N'==> [V003] Đã tạo bảng dbo.DATLICHONLINE.';
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DATLICHONLINE_TrangThai_Tao' AND object_id = OBJECT_ID(N'dbo.DATLICHONLINE'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_DATLICHONLINE_TrangThai_Tao
    ON dbo.DATLICHONLINE (TrangThaiDatLich, ThoiDiemTao DESC);
END;
GO

-- Dữ liệu mẫu mặc định: 3 Gói giặt tháng & 2 Voucher EVO Huế (idempotent)
IF NOT EXISTS (SELECT 1 FROM dbo.GOIDICHVU WHERE MaGoi = 'GOI_SV_25')
BEGIN
    INSERT INTO dbo.GOIDICHVU (MaGoi, TenGoi, MoTa, SoKgDinhMuc, SoNgayHieuLuc, GiaBan, TrangThaiApDung)
    VALUES
        ('GOI_SV_25',   N'Gói Sinh viên Huế 25kg',   N'Tiết kiệm cho sinh viên ĐH Huế: 25kg giặt sấy dùng trong 30 ngày (~12.800đ/kg)', 25.00, 30, 320000, N'Đang áp dụng'),
        ('GOI_GD_50',   N'Gói Gia đình 50kg',        N'Phù hợp hộ gia đình tại TP. Huế: 50kg giặt sấy dùng trong 45 ngày (~11.800đ/kg)', 50.00, 45, 590000, N'Đang áp dụng'),
        ('GOI_PRO_100', N'Gói Tiết kiệm 100kg',      N'Dành cho khách giặt thường xuyên / nhà đông người: 100kg dùng trong 60 ngày', 100.00, 60, 1100000, N'Đang áp dụng');
END;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.KHUYENMAI WHERE MaKhuyenMai = 'KM_SANG10')
BEGIN
    INSERT INTO dbo.KHUYENMAI (
        MaKhuyenMai, MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa,
        DonToiThieu, GioBatDauApDung, GioKetThucApDung, NgayBatDau, NgayKetThuc, GioiHanLuot, TrangThai
    )
    VALUES
        ('KM_SANG10',  'EVOSANG10',  N'Ưu đãi giờ thấp điểm Ca sáng (07:00–12:00) giảm 10%', N'Phần trăm',       10,    20000, 30000, '07:00:00', '12:00:00', '2025-07-01', '2027-12-31', 500, N'Đang áp dụng'),
        ('KM_CHAO15K', 'EVOCHAO15K', N'Ưu đãi khách hàng EVO Huế giảm trực tiếp 15.000đ',    N'Số tiền cố định', 15000, 15000, 50000, NULL,       NULL,       '2025-07-01', '2027-12-31', 300, N'Đang áp dụng');
END;
GO

-- Ghi nhận phiên bản migration V003
IF OBJECT_ID(N'dbo.LICHSUMIGRATION', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.LICHSUMIGRATION WHERE PhienBan = 'V003')
BEGIN
    INSERT INTO dbo.LICHSUMIGRATION (PhienBan, TenFile)
    VALUES ('V003', N'V003__portal_loyalty_packages_vouchers.sql');
END;
GO

PRINT N'==> [V003] Hoàn tất nâng cấp lược đồ Phase 2 (Portal, Thành viên, Ví, Gói tháng & Khuyến mãi).';
GO
