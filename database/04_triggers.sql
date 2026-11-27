-- ============================================================================
-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY
-- FILE 04: HỆ THỐNG TRIGGERS TỰ ĐỘNG HÓA TỒN KHO, KIỂM TRA BỒI THƯỜNG & LƯU VẾT
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Trigger tự động cộng tồn kho vật tư khi Chủ tiệm duyệt Phiếu nhập vật tư
CREATE OR ALTER TRIGGER dbo.trg_PhieuNhap_CapNhatTonKho
ON dbo.PHIEUNHAPVATTU
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT UPDATE(TrangThaiDuyet)
        RETURN;

    -- Chặn việc sửa ngược trạng thái của phiếu đã duyệt trước đó để bảo toàn tồn kho
    IF EXISTS (
        SELECT 1
        FROM deleted d
        INNER JOIN inserted i ON d.MaPhieuNhap = i.MaPhieuNhap
        WHERE d.TrangThaiDuyet = N'Đã duyệt' AND i.TrangThaiDuyet <> N'Đã duyệt'
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50010, N'Không thể hủy hoặc hoàn tác phiếu nhập vật tư đã được duyệt nhập kho.', 1;
    END;

    -- Chặn duyệt phiếu rỗng (chưa có dòng CHITIETPHIEUNHAP nào)
    IF EXISTS (
        SELECT 1
        FROM inserted i
        INNER JOIN deleted d ON i.MaPhieuNhap = d.MaPhieuNhap
        WHERE d.TrangThaiDuyet = N'Chờ duyệt'
          AND i.TrangThaiDuyet = N'Đã duyệt'
          AND NOT EXISTS (SELECT 1 FROM dbo.CHITIETPHIEUNHAP ct WHERE ct.MaPhieuNhap = i.MaPhieuNhap)
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50011, N'Không thể duyệt phiếu nhập vật tư chưa có chi tiết mặt hàng.', 1;
    END;

    -- Cộng dồn SoLuongNhap vào VATTU.SoLuongTon theo tập hợp (Set-based)
    ;WITH LuongNhapMoiDuyet AS (
        SELECT
            ct.MaVatTu,
            SUM(ct.SoLuongNhap) AS TongLuongCongThem
        FROM inserted i
        INNER JOIN deleted d ON i.MaPhieuNhap = d.MaPhieuNhap
        INNER JOIN dbo.CHITIETPHIEUNHAP ct ON i.MaPhieuNhap = ct.MaPhieuNhap
        WHERE d.TrangThaiDuyet = N'Chờ duyệt'
          AND i.TrangThaiDuyet = N'Đã duyệt'
        GROUP BY ct.MaVatTu
    )
    UPDATE vt
    SET vt.SoLuongTon = vt.SoLuongTon + ln.TongLuongCongThem
    FROM dbo.VATTU vt
    INNER JOIN LuongNhapMoiDuyet ln ON vt.MaVatTu = ln.MaVatTu;
END;
GO

-- 2. Trigger tự động kiểm tra tồn kho và khấu trừ khi nhân viên ghi nhận Sử dụng vật tư
CREATE OR ALTER TRIGGER dbo.trg_SuDungVatTu_KhauTruTonKho
ON dbo.SUDUNGVATTU
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    ;WITH TongXuatTheoVatTu AS (
        SELECT MaVatTu, SUM(SoLuongXuatDung) AS TongLuongXuat
        FROM inserted
        GROUP BY MaVatTu
    )
    SELECT vt.MaVatTu
    INTO #VatTuThieuTon
    FROM dbo.VATTU vt
    INNER JOIN TongXuatTheoVatTu tx ON vt.MaVatTu = tx.MaVatTu
    WHERE vt.SoLuongTon < tx.TongLuongXuat;

    IF EXISTS (SELECT 1 FROM #VatTuThieuTon)
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50020, N'Số lượng tồn kho vật tư hiện tại không đủ để khấu trừ sử dụng.', 1;
    END;

    ;WITH TongXuatHopLe AS (
        SELECT MaVatTu, SUM(SoLuongXuatDung) AS TongLuongXuat
        FROM inserted
        GROUP BY MaVatTu
    )
    UPDATE vt
    SET vt.SoLuongTon = vt.SoLuongTon - tx.TongLuongXuat
    FROM dbo.VATTU vt
    INNER JOIN TongXuatHopLe tx ON vt.MaVatTu = tx.MaVatTu;
END;
GO

-- 3. Trigger kiểm tra quy định bồi thường tối đa 10 lần tổng phí dịch vụ (Câu 23 Khảo sát)
CREATE OR ALTER TRIGGER dbo.trg_SuCoBoiThuong_GioiHan10Lan
ON dbo.SUCOBOITHUONG
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM inserted i
        WHERE i.MucTienBoiThuong > (10 * dbo.fn_TinhTongTienDichVu(i.MaDonGiat))
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50030, N'Mức tiền bồi thường vượt quá quy định tối đa 10 lần tổng phí dịch vụ của đơn giặt sấy.', 1;
    END;
END;
GO

-- 4. Trigger tự động lưu vết NHATKYTHAOTAC khi tạo mới hoặc cập nhật Đơn giặt sấy (Câu 3, 20 Khảo sát)
CREATE OR ALTER TRIGGER dbo.trg_DonGiatSay_NhatKyThaoTac
ON dbo.DONGIATSAY
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @MaNVContext VARCHAR(20) = TRY_CAST(SESSION_CONTEXT(N'MaNhanVien') AS VARCHAR(20));

    -- Trường hợp tạo đơn mới (INSERT)
    IF NOT EXISTS (SELECT 1 FROM deleted)
    BEGIN
        INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        SELECT
            SYSDATETIME(),
            N'Tạo đơn giặt sấy',
            CONCAT(N'DONGIATSAY:', i.MaDonGiat),
            CONCAT(N'Tạo mới đơn giặt với trạng thái [', i.TrangThaiDon, N'], khách hàng: ', i.MaKhachHang),
            COALESCE(@MaNVContext, i.MaNhanVien)
        FROM inserted i;
        RETURN;
    END;

    -- Trường hợp chuyển trạng thái xử lý đơn hoặc hủy đơn
    INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
    SELECT
        SYSDATETIME(),
        CASE WHEN i.TrangThaiDon = N'Đã hủy' THEN N'Hủy đơn giặt sấy' ELSE N'Chuyển trạng thái đơn' END,
        CONCAT(N'DONGIATSAY:', i.MaDonGiat),
        CONCAT(N'Trạng thái đơn: [', d.TrangThaiDon, N'] -> [', i.TrangThaiDon, N']'),
        COALESCE(@MaNVContext, i.MaNhanVien)
    FROM inserted i
    INNER JOIN deleted d ON i.MaDonGiat = d.MaDonGiat
    WHERE i.TrangThaiDon <> d.TrangThaiDon;

    -- Trường hợp cập nhật thanh toán đơn giặt
    INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
    SELECT
        SYSDATETIME(),
        N'Thanh toán đơn giặt',
        CONCAT(N'DONGIATSAY:', i.MaDonGiat),
        CONCAT(
            N'Thanh toán [', i.PhuongThucThanhToan, N'] thuộc ca [', i.MaCaLamViec,
            N'], tổng tiền: ', FORMAT(dbo.fn_TinhTongThanhToan(i.MaDonGiat), 'N0'), N'đ'
        ),
        COALESCE(@MaNVContext, i.MaNhanVien)
    FROM inserted i
    INNER JOIN deleted d ON i.MaDonGiat = d.MaDonGiat
    WHERE d.TrangThaiThanhToan = N'Chưa thanh toán'
      AND i.TrangThaiThanhToan = N'Đã thanh toán';
END;
GO

PRINT N'==> [04] Đã tạo thành công 4 Trigger tự động quản lý kho, kiểm soát đền bù <=10x và lưu vết nhật ký.';
GO
