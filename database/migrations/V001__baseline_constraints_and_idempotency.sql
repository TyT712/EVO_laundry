-- ============================================================================
-- DỰ ÁN: EVO LAUNDRY — MIGRATION V001 (IDEMPOTENT / CHẠY LẶP AN TOÀN)
-- Mục tiêu: Nâng cấp CSDL hiện hữu đồng nhất với bản cài mới 01_create_database_and_tables.sql
--   1. Tạo bảng hạ tầng dbo.LICHSUMIGRATION & dbo.YEUCAULAPDON_IDEMPOTENCY
--   2. Bổ sung an toàn các ràng buộc CHECK & UNIQUE INDEX (pre-check dữ liệu cũ)
--   3. Bổ sung index tối ưu phân trang Shipper (IX_YEUCAUGIAONHAN_Shipper_Queue)
--   4. Kiểm tra tài khoản mật khẩu plaintext cũ chưa băm bcrypt
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Bảng theo dõi lịch sử migration
IF OBJECT_ID(N'dbo.LICHSUMIGRATION', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.LICHSUMIGRATION (
        PhienBan        VARCHAR(30)     NOT NULL,
        TenFile         NVARCHAR(200)   NOT NULL,
        ThoiDiemApDung  DATETIME2(0)    NOT NULL CONSTRAINT DF_LICHSUMIGRATION_ThoiDiem DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_LICHSUMIGRATION PRIMARY KEY (PhienBan)
    );
    PRINT N'==> [V001] Đã tạo bảng dbo.LICHSUMIGRATION.';
END;
GO

-- 2. Bảng lưu dấu vân tay (SHA-256) của yêu cầu lập đơn để chống retry nhận nhầm đơn khác nội dung
IF OBJECT_ID(N'dbo.YEUCAULAPDON_IDEMPOTENCY', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.YEUCAULAPDON_IDEMPOTENCY (
        MaDonGiat       VARCHAR(20)     NOT NULL,
        MaNhanVien      VARCHAR(20)     NOT NULL,
        HashYeuCau      CHAR(64)        NOT NULL,
        ThoiDiemTao     DATETIME2(0)    NOT NULL CONSTRAINT DF_IDEMP_ThoiDiem DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_YEUCAULAPDON_IDEMPOTENCY PRIMARY KEY (MaDonGiat),
        CONSTRAINT FK_IDEMP_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY (MaDonGiat) ON DELETE CASCADE
    );
    PRINT N'==> [V001] Đã tạo bảng dbo.YEUCAULAPDON_IDEMPOTENCY.';
END;
GO

-- 3. Ràng buộc tương quan Nhóm dịch vụ - Đơn vị tính - Giá sàn (CK_DICHVU_Nhom_DVT_GiaSan)
IF NOT EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = N'CK_DICHVU_Nhom_DVT_GiaSan' AND parent_object_id = OBJECT_ID(N'dbo.DICHVU')
)
BEGIN
    IF EXISTS (
        SELECT 1 FROM dbo.DICHVU
        WHERE NOT (
            (NhomDichVu = N'Là hơi' AND DonViTinh = N'Chiếc' AND MucGiaToiThieu = 0)
            OR
            (NhomDichVu IN (N'Áo quần', N'Chăn ga') AND DonViTinh = N'Kg')
        )
    )
        THROW 50901, N'[V001] Phát hiện dòng DICHVU lịch sử vi phạm CK_DICHVU_Nhom_DVT_GiaSan. Vui lòng rà soát dữ liệu trước khi nâng cấp.', 1;

    ALTER TABLE dbo.DICHVU WITH CHECK
    ADD CONSTRAINT CK_DICHVU_Nhom_DVT_GiaSan CHECK (
        (NhomDichVu = N'Là hơi' AND DonViTinh = N'Chiếc' AND MucGiaToiThieu = 0)
        OR
        (NhomDichVu IN (N'Áo quần', N'Chăn ga') AND DonViTinh = N'Kg')
    );
    PRINT N'==> [V001] Đã thêm ràng buộc CK_DICHVU_Nhom_DVT_GiaSan.';
END;
GO

-- 4. Unique filtered index: chỉ 1 ca đang mở mỗi ngày
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'UX_CALAMVIEC_MotCaMoMoiNgay' AND object_id = OBJECT_ID(N'dbo.CALAMVIEC')
)
BEGIN
    IF EXISTS (
        SELECT NgayLamViec FROM dbo.CALAMVIEC
        WHERE TrangThaiChotCa = N'Đang mở ca'
        GROUP BY NgayLamViec HAVING COUNT(*) > 1
    )
        THROW 50902, N'[V001] Phát hiện nhiều hơn 1 ca đang mở trong cùng một ngày trên CALAMVIEC.', 1;

    CREATE UNIQUE NONCLUSTERED INDEX UX_CALAMVIEC_MotCaMoMoiNgay
    ON dbo.CALAMVIEC (NgayLamViec)
    WHERE TrangThaiChotCa = N'Đang mở ca';
    PRINT N'==> [V001] Đã thêm UX_CALAMVIEC_MotCaMoMoiNgay.';
END;
GO

-- 5. Unique filtered index: tối đa 1 lượt giữ tiền COD (> 0) mỗi đơn
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'UX_YEUCAUGIAONHAN_MotLuotCOD' AND object_id = OBJECT_ID(N'dbo.YEUCAUGIAONHAN')
)
BEGIN
    IF EXISTS (
        SELECT MaDonGiat FROM dbo.YEUCAUGIAONHAN
        WHERE SoTienThuHo > 0
        GROUP BY MaDonGiat HAVING COUNT(*) > 1
    )
        THROW 50903, N'[V001] Phát hiện đơn giặt có hơn 1 lượt giao nhận giữ SoTienThuHo > 0.', 1;

    CREATE UNIQUE NONCLUSTERED INDEX UX_YEUCAUGIAONHAN_MotLuotCOD
    ON dbo.YEUCAUGIAONHAN (MaDonGiat)
    WHERE SoTienThuHo > 0;
    PRINT N'==> [V001] Đã thêm UX_YEUCAUGIAONHAN_MotLuotCOD.';
END;
GO

-- 6. Unique index: tối đa 1 lượt Lấy đồ tận nơi & 1 lượt Giao trả tận nơi mỗi đơn
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'UX_YEUCAUGIAONHAN_MotLuotMoiLoai' AND object_id = OBJECT_ID(N'dbo.YEUCAUGIAONHAN')
)
BEGIN
    IF EXISTS (
        SELECT MaDonGiat, LoaiLuot FROM dbo.YEUCAUGIAONHAN
        GROUP BY MaDonGiat, LoaiLuot HAVING COUNT(*) > 1
    )
        THROW 50904, N'[V001] Phát hiện đơn giặt có trùng lặp LoaiLuot trong YEUCAUGIAONHAN.', 1;

    CREATE UNIQUE NONCLUSTERED INDEX UX_YEUCAUGIAONHAN_MotLuotMoiLoai
    ON dbo.YEUCAUGIAONHAN (MaDonGiat, LoaiLuot);
    PRINT N'==> [V001] Đã thêm UX_YEUCAUGIAONHAN_MotLuotMoiLoai.';
END;
GO

-- 7. Index tối ưu hàng đợi & phân trang Shipper theo thứ tự ổn định (kèm khóa phụ MaYeuCauGiaoNhan)
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_YEUCAUGIAONHAN_Shipper_Queue' AND object_id = OBJECT_ID(N'dbo.YEUCAUGIAONHAN')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_YEUCAUGIAONHAN_Shipper_Queue
    ON dbo.YEUCAUGIAONHAN (MaNhanVien, TrangThaiGiaoNhan, ThoiGianHen, ThoiDiemCapNhat, MaYeuCauGiaoNhan);
    PRINT N'==> [V001] Đã thêm IX_YEUCAUGIAONHAN_Shipper_Queue.';
END;
GO

-- 8. Kiểm tra mật khẩu nhân viên chưa băm bcrypt (chỉ cảnh báo để quản trị viên chạy tool đặt lại/chuyển đổi)
DECLARE @LegacyPlaintextCount INT = 0;
SELECT @LegacyPlaintextCount = COUNT(*)
FROM dbo.NHANVIEN
WHERE MatKhau NOT LIKE '$2[aby]$%';

IF @LegacyPlaintextCount > 0
BEGIN
    PRINT CONCAT(
        N'==> [CANH BAO BAO MAT] Có ', @LegacyPlaintextCount,
        N' tài khoản NHANVIEN chưa dùng bcrypt. Chạy: node backend/scripts/migrate_passwords.mjs để chuyển đổi an toàn.'
    );
END;
GO

-- 9. Ghi nhận lịch sử áp dụng migration V001
IF NOT EXISTS (SELECT 1 FROM dbo.LICHSUMIGRATION WHERE PhienBan = 'V001')
BEGIN
    INSERT INTO dbo.LICHSUMIGRATION (PhienBan, TenFile)
    VALUES ('V001', N'V001__baseline_constraints_and_idempotency.sql');
END;
GO

PRINT N'==> [V001] Hoàn tất kiểm tra và nâng cấp migration V001.';
GO
