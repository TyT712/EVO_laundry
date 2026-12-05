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

-- 5. Trigger bảo vệ trạng thái, số tiền và bất biến 1 ca mở toàn hệ thống của Ca làm việc
CREATE OR ALTER TRIGGER dbo.trg_CaLamViec_BaoVeTrangThai
ON dbo.CALAMVIEC
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    -- Bất biến toàn cục: Tại một thời điểm chỉ tồn tại duy nhất 1 ca ở trạng thái Đang mở ca trên toàn hệ thống (R5)
    IF EXISTS (SELECT 1 FROM inserted WHERE TrangThaiChotCa = N'Đang mở ca')
       AND (SELECT COUNT(*) FROM dbo.CALAMVIEC WHERE TrangThaiChotCa = N'Đang mở ca') > 1
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50043, N'Hệ thống chỉ cho phép duy nhất 1 ca làm việc ở trạng thái Đang mở ca tại một thời điểm.', 1;
    END;

    -- Nếu chỉ là INSERT thì kết thúc kiểm tra các quy tắc chuyển trạng thái UPDATE
    IF NOT EXISTS (SELECT 1 FROM deleted)
        RETURN;

    -- Chặn thay đổi trạng thái của ca đã đối soát
    IF EXISTS (
        SELECT 1
        FROM deleted d
        INNER JOIN inserted i ON d.MaCaLamViec = i.MaCaLamViec
        WHERE d.TrangThaiChotCa = N'Đã đối soát'
          AND i.TrangThaiChotCa <> N'Đã đối soát'
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50040, N'Không thể thay đổi trạng thái ca làm việc đã đối soát.', 1;
    END;

    -- Chặn mở lại ca đã chốt trực tiếp nếu không đi qua sp_MoLaiCaChuTiem
    DECLARE @AllowReopen INT = TRY_CAST(SESSION_CONTEXT(N'AllowReopenShift') AS INT);
    IF EXISTS (
        SELECT 1
        FROM deleted d
        INNER JOIN inserted i ON d.MaCaLamViec = i.MaCaLamViec
        WHERE d.TrangThaiChotCa = N'Đã chốt ca'
          AND i.TrangThaiChotCa = N'Đang mở ca'
    ) AND ISNULL(@AllowReopen, 0) <> 1
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50041, N'Không thể mở lại ca đã chốt trực tiếp. Vui lòng sử dụng chức năng Mở lại ca của Chủ tiệm.', 1;
    END;

    -- Chặn chỉnh sửa số tiền của ca đã đối soát (chỉ cho phép khi bật tường minh SESSION_CONTEXT AllowSeedBackfill = 1 lúc nạp seed) (R8)
    DECLARE @AllowSeedBackfill INT = TRY_CAST(SESSION_CONTEXT(N'AllowSeedBackfill') AS INT);
    IF EXISTS (
        SELECT 1
        FROM deleted d
        INNER JOIN inserted i ON d.MaCaLamViec = i.MaCaLamViec
        WHERE d.TrangThaiChotCa = N'Đã đối soát'
          AND (
              ISNULL(d.SoTienTheoSo, 0) <> ISNULL(i.SoTienTheoSo, 0)
              OR ISNULL(d.SoTienThucNhan, -1) <> ISNULL(i.SoTienThucNhan, -1)
          )
    ) AND ISNULL(@AllowSeedBackfill, 0) <> 1
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50042, N'Không thể chỉnh sửa số tiền của ca làm việc đã đối soát.', 1;
    END;
END;
GO

PRINT N'==> [04] Đã tạo thành công 5 Trigger tự động quản lý kho, bảo vệ ca làm việc, kiểm soát đền bù <=10x và lưu vết nhật ký.';
GO
