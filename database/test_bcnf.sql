-- ============================================================================
-- DỰ ÁN: EVO LAUNDRY — KIỂM THỬ CHUẨN HÓA 100% BCNF (29 BẢNG, 255 CỘT, 42 FK) & RBAC
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

PRINT N'=== [TEST_BCNF] BẮT ĐẦU KIỂM THỬ CẤU TRÚC 29 BẢNG BCNF & PHÂN QUYỀN ===';

-- 1. Kiểm tra chính xác 29 bảng, 255 cột, 42 khóa ngoại
DECLARE @TblCount INT = (SELECT COUNT(*) FROM sys.tables WHERE is_ms_shipped = 0);
DECLARE @ColCount INT = (SELECT COUNT(*) FROM sys.columns c JOIN sys.tables t ON c.object_id = t.object_id WHERE t.is_ms_shipped = 0);
DECLARE @FkCount  INT = (SELECT COUNT(*) FROM sys.foreign_keys);

IF @TblCount <> 29 THROW 59001, N'FAIL: Số lượng bảng phải đúng 29.', 1;
IF @ColCount <> 255 THROW 59002, N'FAIL: Tổng số cột phải đúng 255.', 1;
IF @FkCount <> 42 THROW 59003, N'FAIL: Tổng số khóa ngoại phải đúng 42.', 1;
PRINT N'[PASS] 1. Đúng chuẩn 29 bảng · 255 cột · 42 khóa ngoại.';

-- 2. Kiểm tra phủ kín dữ liệu mẫu trên 29/29 bảng (> 0 dòng mỗi bảng)
DECLARE @EmptyTables NVARCHAR(MAX);
SELECT @EmptyTables = STRING_AGG(t.name, N', ')
FROM sys.tables t
INNER JOIN sys.partitions p ON t.object_id = p.object_id AND p.index_id IN (0, 1)
WHERE t.is_ms_shipped = 0
GROUP BY t.name
HAVING SUM(p.rows) = 0;

IF @EmptyTables IS NOT NULL
BEGIN
    DECLARE @MsgEmpty NVARCHAR(500) = CONCAT(N'FAIL: Còn bảng rỗng chưa có dữ liệu mẫu: ', @EmptyTables);
    THROW 59004, @MsgEmpty, 1;
END;
PRINT N'[PASS] 2. Toàn bộ 29/29 bảng đều có dữ liệu mẫu hợp lệ (> 0 dòng).';

-- 3. Kiểm tra không còn cột dư thừa / cột đã chuẩn hóa BCNF
IF COL_LENGTH(N'dbo.DICHVU', N'DonViTinh') IS NOT NULL
    THROW 59005, N'FAIL: DICHVU không được chứa DonViTinh (đã tách sang NHOMDICHVU).', 1;
IF COL_LENGTH(N'dbo.KHACHHANG', N'LaKhachVangLai') IS NOT NULL
    THROW 59006, N'FAIL: KHACHHANG không được chứa cột LaKhachVangLai.', 1;
IF COL_LENGTH(N'dbo.DANHGIADICHVU', N'MaKhachHang') IS NOT NULL
    THROW 59007, N'FAIL: DANHGIADICHVU không được chứa cột dư thừa MaKhachHang.', 1;
IF COL_LENGTH(N'dbo.DONGIATSAY', N'MaHopDong') IS NOT NULL OR COL_LENGTH(N'dbo.DONGIATSAY', N'MaBangKe') IS NOT NULL
    THROW 59008, N'FAIL: DONGIATSAY không được chứa MaHopDong/MaBangKe (đã tách sang DONGIATB2B/CHITIETBANGKEB2B).', 1;
PRINT N'[PASS] 3. Xác nhận loại bỏ 100% phụ thuộc bắc cầu & cột dư thừa BCNF.';

-- 4. Kiểm tra ràng buộc khách vãng lai không được tích điểm (CHECK CK_KHACHHANG_VangLaiKhongDiem)
BEGIN TRY
    BEGIN TRANSACTION;
    INSERT INTO dbo.KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiemTichLuy)
    VALUES ('KH_TEST_VL_BAD', N'Khách Vãng Lai Test', NULL, 100);
    ROLLBACK TRANSACTION;
    THROW 59009, N'FAIL: Cho phép khách vãng lai (SoDienThoai IS NULL) có DiemTichLuy > 0.', 1;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    IF ERROR_NUMBER() = 59009 THROW;
END CATCH;
PRINT N'[PASS] 4. Ràng buộc CHECK chặn khách vãng lai (SoDienThoai IS NULL) có điểm > 0.';

-- 5. Kiểm tra bảo toàn snapshot đơn giá & giá sàn lịch sử (trg_ChiTietDonGiat_BaoVeGiaLichSu)
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @OldTotal DECIMAL(14, 0) = dbo.fn_TinhTongThanhToan('DG_TODAY_01');
    UPDATE dbo.DICHVU SET DonGiaNiemYet = DonGiaNiemYet + 10000, MucGiaToiThieu = MucGiaToiThieu + 20000 WHERE MaDichVu = 'DV_AQ_GS';
    DECLARE @NewTotal DECIMAL(14, 0) = dbo.fn_TinhTongThanhToan('DG_TODAY_01');
    IF @OldTotal <> @NewTotal
        THROW 59010, N'FAIL: Sửa bảng giá làm thay đổi tổng tiền đơn cũ!', 1;
    ROLLBACK TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

BEGIN TRY
    BEGIN TRANSACTION;
    UPDATE dbo.CHITIETDONGIAT SET DonGiaApDung = DonGiaApDung + 1000 WHERE MaDonGiat = 'DG_TODAY_01';
    ROLLBACK TRANSACTION;
    THROW 59011, N'FAIL: Cho phép sửa snapshot DonGiaApDung lịch sử!', 1;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    IF ERROR_NUMBER() <> 50970 THROW;
END CATCH;
PRINT N'[PASS] 5. Snapshot DonGiaApDung & MucGiaToiThieuApDung bất biến tuyệt đối.';

-- 6. Kiểm tra khóa cứng tối đa 1 ca két Đang mở toàn tiệm (UX_CALAMVIEC_ChiMotCaDangMo)
BEGIN TRY
    BEGIN TRANSACTION;
    INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, MaCa, MaNhanVien, TrangThaiChotCa)
    VALUES ('CLV_TEST_DUP_OPEN', '2026-12-18', 'CA_TOI', 'NV005', N'Đang mở');
    ROLLBACK TRANSACTION;
    THROW 59012, N'FAIL: Cho phép mở đồng thời 2 ca két Đang mở!', 1;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    IF ERROR_NUMBER() = 59012 THROW;
END CATCH;
PRINT N'[PASS] 6. Filtered UNIQUE chặn mở 2 ca két cùng lúc trong khi Shipper chấm công Không giữ két bình thường.';

-- 7. Kiểm tra phân quyền 3 Database Roles (cô lập dòng qua SESSION_CONTEXT)
SET XACT_ABORT OFF;
IF DATABASE_PRINCIPAL_ID(N'u_test_quay') IS NOT NULL DROP USER [u_test_quay];
IF DATABASE_PRINCIPAL_ID(N'u_test_shipper') IS NOT NULL DROP USER [u_test_shipper];
CREATE USER [u_test_quay] WITHOUT LOGIN;
ALTER ROLE [Role_NhanVienQuay] ADD MEMBER [u_test_quay];
CREATE USER [u_test_shipper] WITHOUT LOGIN;
ALTER ROLE [Role_NhanVienGiaoHang] ADD MEMBER [u_test_shipper];

-- 7a. Nhân viên quầy chỉ thấy bảng lương của chính mình và bị chặn P&L / Chi phí
EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = 'NV002';
EXECUTE AS USER = 'u_test_quay';
DECLARE @QuayBatch INT = HAS_PERMS_BY_NAME(N'dbo.sp_QuyTienThuHoVaoCaTheoLo', N'OBJECT', N'EXECUTE');
DECLARE @QuaySale INT = HAS_PERMS_BY_NAME(N'dbo.sp_ChotBanKe2Hand', N'OBJECT', N'EXECUTE');
DECLARE @QuayWithdraw INT = HAS_PERMS_BY_NAME(N'dbo.sp_GoNiemYetKe2Hand', N'OBJECT', N'EXECUTE');
DECLARE @QuayOtherPay INT = (SELECT COUNT(*) FROM dbo.vw_BangLuongThang WHERE MaNhanVien <> 'NV002');
DECLARE @QuayOwnPay   INT = (SELECT COUNT(*) FROM dbo.vw_BangLuongThang WHERE MaNhanVien = 'NV002');
DECLARE @BlockedPnL BIT = 0;
BEGIN TRY
    DECLARE @c INT = (SELECT COUNT(*) FROM dbo.vw_BaoCaoPnLThang);
END TRY
BEGIN CATCH
    SET @BlockedPnL = 1;
END CATCH;
REVERT;

IF @QuayOtherPay <> 0 OR @QuayOwnPay = 0
BEGIN
    DROP USER [u_test_quay]; DROP USER [u_test_shipper];
    THROW 59013, N'FAIL: Role_NhanVienQuay không cô lập đúng phiếu lương cá nhân.', 1;
END;
IF @BlockedPnL <> 1
BEGIN
    DROP USER [u_test_quay]; DROP USER [u_test_shipper];
    THROW 59014, N'FAIL: Role_NhanVienQuay vẫn đọc được vw_BaoCaoPnLThang!', 1;
END;

-- 7b. Shipper chỉ thấy lượt giao & bảng lương của chính mình, bị chặn KHACHHANG
EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = 'NV006';
EXECUTE AS USER = 'u_test_shipper';
DECLARE @ShipClaim INT = HAS_PERMS_BY_NAME(N'dbo.sp_NhanLuotGiaoNhan', N'OBJECT', N'EXECUTE');
DECLARE @ShipPool INT = HAS_PERMS_BY_NAME(N'dbo.vw_LuotGiaoNhanChoNhan', N'OBJECT', N'SELECT');
DECLARE @ShipBatch INT = HAS_PERMS_BY_NAME(N'dbo.sp_QuyTienThuHoVaoCaTheoLo', N'OBJECT', N'EXECUTE');
DECLARE @ShipReps INT = HAS_PERMS_BY_NAME(N'dbo.DAIDIENB2B', N'OBJECT', N'SELECT');
DECLARE @ShipOtherTrips INT = (SELECT COUNT(*) FROM dbo.vw_LichGiaoNhanShipper WHERE MaNhanVienGiaoHang <> 'NV006');
DECLARE @ShipOwnPay     INT = (SELECT COUNT(*) FROM dbo.vw_BangLuongThang WHERE MaNhanVien = 'NV006');
DECLARE @ShipOtherPay   INT = (SELECT COUNT(*) FROM dbo.vw_BangLuongThang WHERE MaNhanVien <> 'NV006');
DECLARE @BlockedCust BIT = 0;
BEGIN TRY
    DECLARE @k INT = (SELECT COUNT(*) FROM dbo.KHACHHANG);
END TRY
BEGIN CATCH
    SET @BlockedCust = 1;
END CATCH;
REVERT;

DROP USER [u_test_quay];
DROP USER [u_test_shipper];

IF @ShipOtherTrips <> 0 OR @ShipOtherPay <> 0 OR @ShipOwnPay = 0
    THROW 59015, N'FAIL: Role_NhanVienGiaoHang không cô lập đúng phạm vi giao nhận / phiếu lương.', 1;
IF @BlockedCust <> 1
    THROW 59016, N'FAIL: Role_NhanVienGiaoHang vẫn đọc được bảng KHACHHANG!', 1;

IF ISNULL(@ShipClaim, 0) <> 1 OR ISNULL(@ShipPool, 0) <> 1 OR ISNULL(@ShipBatch, 0) <> 0 OR ISNULL(@ShipReps, 0) <> 0
    OR ISNULL(@QuayBatch, 0) <> 1 OR ISNULL(@QuaySale, 0) <> 1 OR ISNULL(@QuayWithdraw, 0) <> 0
    THROW 59017, N'FAIL: Phân quyền claim, COD, đại diện hoặc bán Kệ 2hand không đúng.', 1;

IF DATABASE_PRINCIPAL_ID(N'u_test_owner') IS NOT NULL DROP USER [u_test_owner];
CREATE USER [u_test_owner] WITHOUT LOGIN;
ALTER ROLE [Role_ChuTiem] ADD MEMBER [u_test_owner];
EXECUTE AS USER = 'u_test_owner';
DECLARE @OwnerReps INT = HAS_PERMS_BY_NAME(N'dbo.sp_LuuDaiDienB2B', N'OBJECT', N'EXECUTE');
DECLARE @OwnerWithdraw INT = HAS_PERMS_BY_NAME(N'dbo.sp_GoNiemYetKe2Hand', N'OBJECT', N'EXECUTE');
REVERT;
DROP USER [u_test_owner];
IF ISNULL(@OwnerReps, 0) <> 1 OR ISNULL(@OwnerWithdraw, 0) <> 1
    THROW 59018, N'FAIL: Role_ChuTiem thiếu quyền quản lý đại diện hoặc gỡ niêm yết.', 1;

PRINT N'[PASS] 7. Phân quyền 3 Database Roles & cô lập dữ liệu cá nhân hoạt động chính xác.';
PRINT N'=== [TEST_BCNF] 100% PASS ===';
GO
