-- ============================================================================
-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY (TP. HUẾ)
-- FILE 04: HỆ THỐNG TRIGGERS TOÀN VẸN DỮ LIỆU, TỒN KHO, THANH LÝ, B2B & AUDIT
-- Toàn bộ Trigger đều viết theo tập hợp (set-based), không giả định 1 dòng.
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

-- 2. Trigger bảo vệ chi tiết phiếu nhập sau khi phiếu đã duyệt hoặc đã hủy
CREATE OR ALTER TRIGGER dbo.trg_ChiTietPhieuNhap_BaoVePhieuDaXuLy
ON dbo.CHITIETPHIEUNHAP
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM (
            SELECT MaPhieuNhap FROM inserted
            UNION
            SELECT MaPhieuNhap FROM deleted
        ) t
        INNER JOIN dbo.PHIEUNHAPVATTU pn ON t.MaPhieuNhap = pn.MaPhieuNhap
        WHERE pn.TrangThaiDuyet <> N'Chờ duyệt'
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50012, N'Không thể thêm, sửa hoặc xóa chi tiết của phiếu nhập vật tư đã duyệt hoặc đã hủy.', 1;
    END;
END;
GO

-- 3. Trigger tự động kiểm tra & khấu trừ tồn kho khi xuất dùng vật tư (có khóa UPDLOCK/HOLDLOCK)
CREATE OR ALTER TRIGGER dbo.trg_SuDungVatTu_KhauTruTonKho
ON dbo.SUDUNGVATTU
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @TongXuat TABLE (
        MaVatTu       VARCHAR(20) PRIMARY KEY,
        TongLuongXuat DECIMAL(10, 2) NOT NULL
    );

    INSERT INTO @TongXuat (MaVatTu, TongLuongXuat)
    SELECT MaVatTu, SUM(SoLuongXuatDung)
    FROM inserted
    GROUP BY MaVatTu;

    IF EXISTS (
        SELECT 1
        FROM dbo.VATTU vt WITH (UPDLOCK, HOLDLOCK)
        INNER JOIN @TongXuat tx ON vt.MaVatTu = tx.MaVatTu
        WHERE vt.SoLuongTon < tx.TongLuongXuat
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50020, N'Số lượng tồn kho vật tư hiện tại không đủ để khấu trừ sử dụng.', 1;
    END;

    UPDATE vt
    SET vt.SoLuongTon = vt.SoLuongTon - tx.TongLuongXuat
    FROM dbo.VATTU vt
    INNER JOIN @TongXuat tx ON vt.MaVatTu = tx.MaVatTu;
END;
GO

-- 4. Trigger kiểm soát trần bồi thường tích lũy <= 10 lần tổng tiền dịch vụ của đơn
CREATE OR ALTER TRIGGER dbo.trg_SuCoBoiThuong_GioiHan10Lan
ON dbo.SUCOBOITHUONG
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DonBiTacDong TABLE (MaDonGiat VARCHAR(20) PRIMARY KEY);
    INSERT INTO @DonBiTacDong (MaDonGiat)
    SELECT DISTINCT MaDonGiat
    FROM inserted
    WHERE TrangThaiXuLy <> N'Từ chối';

    IF NOT EXISTS (SELECT 1 FROM @DonBiTacDong)
        RETURN;

    IF EXISTS (
        SELECT 1
        FROM @DonBiTacDong d
        OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(d.MaDonGiat) tt
        WHERE ISNULL(tt.ConChoCanKg, 0) = 1
           OR ISNULL(tt.TongTienDichVu, 0) <= 0
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50031, N'Đơn giặt chưa cân đủ khối lượng dịch vụ nên chưa thể lập hoặc duyệt bồi thường.', 1;
    END;

    IF EXISTS (
        SELECT 1
        FROM @DonBiTacDong d
        INNER JOIN (
            SELECT sc.MaDonGiat, SUM(sc.MucTienBoiThuong) AS TongBoiThuongDon
            FROM dbo.SUCOBOITHUONG sc WITH (UPDLOCK, HOLDLOCK)
            WHERE sc.TrangThaiXuLy <> N'Từ chối'
              AND sc.MaDonGiat IN (SELECT MaDonGiat FROM @DonBiTacDong)
            GROUP BY sc.MaDonGiat
        ) agg ON d.MaDonGiat = agg.MaDonGiat
        OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(d.MaDonGiat) tt
        WHERE agg.TongBoiThuongDon > (10 * ISNULL(tt.TongTienDichVu, 0))
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50030, N'Tổng mức tiền bồi thường tích lũy của đơn vượt quá quy định tối đa 10 lần tổng phí dịch vụ.', 1;
    END;
END;
GO

-- 5. Trigger lưu vết NHATKYTHAOTAC tự động khi tạo mới, chuyển trạng thái hoặc thanh toán đơn giặt
CREATE OR ALTER TRIGGER dbo.trg_DonGiatSay_NhatKyThaoTac
ON dbo.DONGIATSAY
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @MaNVContext VARCHAR(20) = TRY_CAST(SESSION_CONTEXT(N'MaNhanVien') AS VARCHAR(20));

    IF NOT EXISTS (SELECT 1 FROM deleted)
    BEGIN
        INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        SELECT
            SYSDATETIME(),
            N'Tạo đơn giặt sấy',
            CONCAT(N'DONGIATSAY:', i.MaDonGiat),
            CONCAT(N'Tạo mới đơn giặt trạng thái [', i.TrangThaiDon, N'], khách hàng: ', i.MaKhachHang),
            COALESCE(@MaNVContext, i.MaNhanVien)
        FROM inserted i;
        RETURN;
    END;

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

    INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
    SELECT
        SYSDATETIME(),
        N'Thanh toán đơn giặt',
        CONCAT(N'DONGIATSAY:', i.MaDonGiat),
        CONCAT(
            N'Thanh toán [', ISNULL(i.PhuongThucThanhToan, N'N/A'),
            N'], ca [', ISNULL(i.MaCaLamViec, N'N/A'),
            N'], điểm đổi: ', i.DiemSuDung,
            N', tổng thu: ', FORMAT(dbo.fn_TinhTongThanhToan(i.MaDonGiat), 'N0'), N'đ'
        ),
        COALESCE(@MaNVContext, i.MaNhanVien)
    FROM inserted i
    INNER JOIN deleted d ON i.MaDonGiat = d.MaDonGiat
    WHERE d.TrangThaiThanhToan <> N'Đã thanh toán'
      AND i.TrangThaiThanhToan = N'Đã thanh toán';
END;
GO

-- 6. Trigger bảo vệ trạng thái, số tiền & khóa sổ đối soát của CALAMVIEC
CREATE OR ALTER TRIGGER dbo.trg_CaLamViec_BaoVeTrangThai
ON dbo.CALAMVIEC
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;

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

    DECLARE @AllowReopen INT = TRY_CAST(SESSION_CONTEXT(N'AllowReopenShift') AS INT);
    IF EXISTS (
        SELECT 1
        FROM deleted d
        INNER JOIN inserted i ON d.MaCaLamViec = i.MaCaLamViec
        WHERE d.TrangThaiChotCa = N'Đã chốt ca'
          AND i.TrangThaiChotCa = N'Đang mở'
    ) AND NOT (
        ISNULL(@AllowReopen, 0) = 1
        AND (ISNULL(IS_ROLEMEMBER(N'Role_ChuTiem'), 0) = 1 OR ISNULL(IS_MEMBER(N'db_owner'), 0) = 1)
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50041, N'Không thể mở lại ca đã chốt trực tiếp. Vui lòng sử dụng chức năng Mở lại ca của Chủ tiệm.', 1;
    END;

    IF EXISTS (
        SELECT 1
        FROM deleted d
        INNER JOIN inserted i ON d.MaCaLamViec = i.MaCaLamViec
        WHERE d.TrangThaiChotCa = N'Đã đối soát'
          AND (
              ISNULL(d.SoTienTheoSo, 0) <> ISNULL(i.SoTienTheoSo, 0)
              OR ISNULL(d.SoTienThucNhan, -1) <> ISNULL(i.SoTienThucNhan, -1)
          )
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50042, N'Không thể chỉnh sửa số tiền của ca làm việc đã đối soát.', 1;
    END;
END;
GO

-- 7. Trigger 3 lớp bảo vệ thanh lý đồ tồn: >365 ngày + hết gia hạn + >=3 ngày liên hệ trong NHATKYTHAOTAC
CREATE OR ALTER TRIGGER dbo.trg_ThanhLyDoTon_KiemTraDieuKien3Lop
ON dbo.THANHLYDOTON
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    -- Bắt buộc người xử lý là Chủ tiệm
    IF EXISTS (
        SELECT 1
        FROM inserted i
        INNER JOIN dbo.NHANVIEN nv ON nv.MaNhanVien = i.MaChuTiem
        WHERE nv.VaiTro <> N'Chủ tiệm'
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50280, N'Chỉ Chủ tiệm mới có quyền lập và chốt xử lý thanh lý đồ tồn.', 1;
    END;

    -- Kiểm tra điều kiện 3 lớp tính tại thời điểm xử lý (ThoiDiemXuLy)
    IF EXISTS (
        SELECT 1
        FROM inserted i
        INNER JOIN dbo.DONGIATSAY dg ON i.MaDonGiat = dg.MaDonGiat
        OUTER APPLY (
            SELECT
                COUNT(DISTINCT CAST(nk.ThoiDiemThaoTac AS DATE)) AS SoNgayLienHe,
                MAX(CASE WHEN nk.ChiTietThayDoi LIKE N'%Khách xác nhận bỏ đồ%' THEN 1 ELSE 0 END) AS DaXacNhanBoDo
            FROM dbo.NHATKYTHAOTAC nk
            WHERE nk.HanhDong = N'LIEN_HE_QUA_HAN'
              AND nk.DoiTuongTacDong = dg.MaDonGiat
              AND nk.ThoiDiemThaoTac <= i.ThoiDiemXuLy
        ) lh
        OUTER APPLY (
            SELECT MAX(g.DenNgay) AS GiaHanDenNgay
            FROM dbo.GIAHANLUUKHO g
            WHERE g.MaDonGiat = dg.MaDonGiat
              AND g.TrangThaiThanhToan = N'Đã thanh toán'
        ) gh
        WHERE dg.ThoiDiemTraDo IS NOT NULL
           OR dg.TrangThaiDon IN (N'Đã trả hàng', N'Đã hủy')
           OR DATEDIFF(DAY, dg.ThoiDiemTao, i.ThoiDiemXuLy) <= 365
           OR (gh.GiaHanDenNgay IS NOT NULL AND gh.GiaHanDenNgay >= CAST(i.ThoiDiemXuLy AS DATE))
           OR (ISNULL(lh.SoNgayLienHe, 0) < 3 AND ISNULL(lh.DaXacNhanBoDo, 0) = 0)
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50281, N'Chỉ được xử lý đồ tồn khi đơn đã quá 365 ngày, hết hạn gia hạn lưu kho và có tối thiểu 3 lần liên hệ ở 3 ngày khác nhau trong NHATKYTHAOTAC (hoặc khách xác nhận bỏ đồ).', 1;
    END;
END;
GO

-- 8. Trigger bảo vệ snapshot giá & ngăn sửa dòng của đơn đã chốt bảng kê B2B
CREATE OR ALTER TRIGGER dbo.trg_ChiTietDonGiat_BaoVeGiaLichSu
ON dbo.CHITIETDONGIAT
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;

    -- Không cho thêm dòng mới vào đơn đã chốt bảng kê B2B
    IF EXISTS (
        SELECT 1
        FROM inserted moi
        INNER JOIN dbo.CHITIETBANGKEB2B bk ON bk.MaDonGiat = moi.MaDonGiat
        WHERE NOT EXISTS (
            SELECT 1 FROM deleted cu
            WHERE cu.MaDonGiat = moi.MaDonGiat AND cu.MaDichVu = moi.MaDichVu
        )
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50978, N'Không được thêm chi tiết vào đơn đã chốt bảng kê B2B.', 1;
    END;

    -- Không cho sửa snapshot đơn giá / giá sàn lịch sử
    IF EXISTS (SELECT 1 FROM deleted) AND EXISTS (SELECT 1 FROM inserted)
    BEGIN
        IF EXISTS (
            SELECT 1
            FROM inserted moi
            INNER JOIN deleted cu ON cu.MaDonGiat = moi.MaDonGiat AND cu.MaDichVu = moi.MaDichVu
            WHERE moi.DonGiaApDung <> cu.DonGiaApDung
               OR moi.MucGiaToiThieuApDung <> cu.MucGiaToiThieuApDung
        )
        BEGIN
            IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
            THROW 50970, N'Không được sửa đơn giá hoặc giá sàn lịch sử của dòng đơn giặt.', 1;
        END;
    END;

    -- Không cho sửa/xóa dòng của đơn đã chốt bảng kê B2B
    IF EXISTS (
        SELECT 1
        FROM deleted cu
        INNER JOIN dbo.CHITIETBANGKEB2B bk ON bk.MaDonGiat = cu.MaDonGiat
        LEFT JOIN inserted moi ON moi.MaDonGiat = cu.MaDonGiat AND moi.MaDichVu = cu.MaDichVu
        WHERE moi.MaDonGiat IS NULL OR moi.SoLuong <> cu.SoLuong
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50978, N'Không được thay đổi chi tiết đơn đã chốt bảng kê B2B.', 1;
    END;
END;
GO

-- 9. Trigger bảo vệ toàn vẹn đơn giặt B2B, khách vãng lai không đổi điểm & B2B không dùng mã KM/điểm
CREATE OR ALTER TRIGGER dbo.trg_DonGiat_ToanVenNghiepVu
ON dbo.DONGIATSAY
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    -- Kiểm tra ghi nợ B2B chỉ dành cho đơn có bản ghi DONGIATB2B và đúng khách hàng hợp đồng
    IF EXISTS (
        SELECT 1
        FROM inserted moi
        LEFT JOIN dbo.DONGIATB2B b2b ON b2b.MaDonGiat = moi.MaDonGiat
        LEFT JOIN dbo.HOPDONGB2B hd ON hd.MaHopDong = b2b.MaHopDong
        WHERE (moi.TrangThaiThanhToan = N'Ghi nợ B2B' AND b2b.MaDonGiat IS NULL)
           OR (b2b.MaDonGiat IS NOT NULL AND hd.MaKhachHang <> moi.MaKhachHang)
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50971, N'Khách hàng hoặc trạng thái ghi nợ không khớp hợp đồng B2B.', 1;
    END;

    -- Khách vãng lai (SoDienThoai IS NULL) và khách B2B không được đổi điểm tích lũy
    IF EXISTS (
        SELECT 1
        FROM inserted moi
        INNER JOIN dbo.KHACHHANG kh ON kh.MaKhachHang = moi.MaKhachHang
        WHERE moi.DiemSuDung > 0
          AND (kh.SoDienThoai IS NULL OR kh.LoaiKhachHang <> N'Cá nhân')
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50305, N'Chỉ khách hàng cá nhân có số điện thoại mới được sử dụng điểm tích lũy.', 1;
    END;

    -- Đơn B2B không được áp mã khuyến mãi lẻ hoặc đổi điểm
    IF EXISTS (
        SELECT 1
        FROM inserted moi
        INNER JOIN dbo.DONGIATB2B b2b ON b2b.MaDonGiat = moi.MaDonGiat
        WHERE moi.MaKhuyenMai IS NOT NULL OR moi.SoTienGiam > 0 OR moi.DiemSuDung > 0
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50306, N'Đơn doanh nghiệp B2B áp dụng chiết khấu theo hợp đồng, không cộng dồn mã giảm giá lẻ hoặc điểm tích lũy.', 1;
    END;
END;
GO

-- 10. Trigger chặn đổi NhomDichVu của dịch vụ đã có đơn lịch sử
CREATE OR ALTER TRIGGER dbo.trg_DichVu_BaoVeNhomLichSu
ON dbo.DICHVU
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1
        FROM inserted moi
        INNER JOIN deleted cu ON cu.MaDichVu = moi.MaDichVu
        WHERE moi.NhomDichVu <> cu.NhomDichVu
          AND EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT ct WHERE ct.MaDichVu = moi.MaDichVu)
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50977, N'Không được đổi nhóm hoặc đơn vị tính của dịch vụ đã có đơn lịch sử.', 1;
    END;
END;
GO

-- 11. Trigger toàn vẹn BCNF cho DONGIATB2B (MaKhachHang đơn = MaKhachHang hợp đồng, không đổi HĐ khi đã có chi tiết)
CREATE OR ALTER TRIGGER dbo.trg_DonGiatB2B_ToanVen
ON dbo.DONGIATB2B
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM inserted moi
        INNER JOIN dbo.DONGIATSAY dg ON dg.MaDonGiat = moi.MaDonGiat
        INNER JOIN dbo.HOPDONGB2B hd ON hd.MaHopDong = moi.MaHopDong
        WHERE dg.MaKhachHang <> hd.MaKhachHang
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50971, N'Khách hàng của đơn giặt không khớp với khách hàng trên hợp đồng B2B.', 1;
    END;

    IF EXISTS (
        SELECT 1
        FROM inserted moi
        INNER JOIN dbo.DONGIATSAY dg ON dg.MaDonGiat = moi.MaDonGiat
        WHERE dg.MaKhuyenMai IS NOT NULL OR dg.SoTienGiam > 0 OR dg.DiemSuDung > 0
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50306, N'Đơn B2B không được gắn mã khuyến mãi lẻ hoặc điểm tích lũy.', 1;
    END;

    IF EXISTS (
        SELECT 1
        FROM inserted moi
        WHERE NOT EXISTS (SELECT 1 FROM deleted cu WHERE cu.MaDonGiat = moi.MaDonGiat)
          AND EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT ct WHERE ct.MaDonGiat = moi.MaDonGiat)
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50972, N'Phải gắn hợp đồng B2B trước khi lập chi tiết đơn giặt.', 1;
    END;

    IF EXISTS (
        SELECT 1
        FROM deleted cu
        LEFT JOIN inserted moi ON moi.MaDonGiat = cu.MaDonGiat
        INNER JOIN dbo.DONGIATSAY dg ON dg.MaDonGiat = cu.MaDonGiat
        WHERE (moi.MaDonGiat IS NULL OR moi.MaHopDong <> cu.MaHopDong)
          AND (
              dg.TrangThaiThanhToan = N'Ghi nợ B2B'
              OR EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT ct WHERE ct.MaDonGiat = cu.MaDonGiat)
          )
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50972, N'Không được thay đổi hoặc gỡ hợp đồng của đơn đã có chi tiết hoặc đang ghi nợ B2B.', 1;
    END;
END;
GO

-- 12. Trigger toàn vẹn BCNF cho CHITIETBANGKEB2B (cùng MaHopDong, bất biến sau khi chốt)
CREATE OR ALTER TRIGGER dbo.trg_ChiTietBangKeB2B_ToanVen
ON dbo.CHITIETBANGKEB2B
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM inserted moi
        INNER JOIN dbo.DONGIATB2B don ON don.MaDonGiat = moi.MaDonGiat
        INNER JOIN dbo.BANGKECONGNOB2B bk ON bk.MaBangKe = moi.MaBangKe
        WHERE don.MaHopDong <> bk.MaHopDong
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50973, N'Đơn giặt và bảng kê công nợ phải thuộc cùng một hợp đồng B2B.', 1;
    END;

    IF EXISTS (SELECT 1 FROM deleted)
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50974, N'Không được sửa hoặc xóa liên kết đơn đã chốt vào bảng kê công nợ B2B.', 1;
    END;
END;
GO

-- 13. Trigger bảo vệ MaKhachHang trên HOPDONGB2B & MaHopDong trên BANGKECONGNOB2B
CREATE OR ALTER TRIGGER dbo.trg_HopDongB2B_BaoVeKhachHang
ON dbo.HOPDONGB2B
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM inserted moi
        INNER JOIN dbo.KHACHHANG kh ON kh.MaKhachHang = moi.MaKhachHang
        WHERE kh.LoaiKhachHang <> N'Doanh nghiệp B2B'
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50330, N'Hợp đồng B2B chỉ được ký với khách hàng có phân loại Doanh nghiệp B2B.', 1;
    END;

    IF EXISTS (
        SELECT 1
        FROM inserted moi
        INNER JOIN dbo.DONGIATB2B don ON don.MaHopDong = moi.MaHopDong
        INNER JOIN dbo.DONGIATSAY dg ON dg.MaDonGiat = don.MaDonGiat
        WHERE dg.MaKhachHang <> moi.MaKhachHang
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50971, N'Không được đổi khách hàng chủ hợp đồng làm lệch đơn giặt B2B đã phát sinh.', 1;
    END;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_BangKeB2B_BaoVeHopDong
ON dbo.BANGKECONGNOB2B
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM inserted moi
        INNER JOIN dbo.CHITIETBANGKEB2B ct ON ct.MaBangKe = moi.MaBangKe
        INNER JOIN dbo.DONGIATB2B don ON don.MaDonGiat = ct.MaDonGiat
        WHERE don.MaHopDong <> moi.MaHopDong
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50973, N'Không được đổi hợp đồng của bảng kê đã chứa đơn giặt.', 1;
    END;

    IF EXISTS (
        SELECT 1
        FROM deleted cu
        INNER JOIN inserted moi ON moi.MaBangKe = cu.MaBangKe
        WHERE cu.TrangThaiThanhToan = N'Đã thanh toán'
          AND (
              moi.TrangThaiThanhToan <> N'Đã thanh toán'
              OR moi.TongTienDichVu <> cu.TongTienDichVu
              OR moi.TongPhiGiaoNhan <> cu.TongPhiGiaoNhan
          )
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50975, N'Không được hoàn tác hoặc thay đổi số tiền của bảng kê công nợ B2B đã thanh toán.', 1;
    END;
END;
GO

PRINT N'==> [04] Đã tạo thành công 15 Trigger nghiệp vụ, tồn kho, đồ tồn 3 lớp, bảo toàn giá lịch sử & BCNF.';
GO

CREATE OR ALTER TRIGGER dbo.trg_YeuCauGiaoNhan_Timeline
ON dbo.YEUCAUGIAONHAN
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    INSERT dbo.LICHSUGIAONHAN (
        MaYeuCauGiaoNhan, TrangThaiTruoc, TrangThaiSau, LyDo,
        ThoiGianHenLaiDeXuat, GhiChu, MaNhanVienThucHien, ThoiDiemCapNhat
    )
    SELECT i.MaYeuCauGiaoNhan, d.TrangThaiGiaoNhan, i.TrangThaiGiaoNhan, i.LyDoThatBai,
        i.ThoiGianHenLaiDeXuat,
        CASE WHEN ISNULL(i.GhiChuBanGiao, N'') <> ISNULL(d.GhiChuBanGiao, N'') THEN i.GhiChuBanGiao ELSE i.GhiChu END,
        COALESCE(actor.MaNhanVien, i.MaNhanVien, dg.MaNhanVien), i.ThoiDiemCapNhat
    FROM inserted i
    LEFT JOIN deleted d ON d.MaYeuCauGiaoNhan = i.MaYeuCauGiaoNhan
    JOIN dbo.DONGIATSAY dg ON dg.MaDonGiat = i.MaDonGiat
    LEFT JOIN dbo.NHANVIEN actor ON actor.MaNhanVien = TRY_CONVERT(VARCHAR(20), SESSION_CONTEXT(N'MaNhanVien'))
    WHERE d.MaYeuCauGiaoNhan IS NULL OR d.TrangThaiGiaoNhan <> i.TrangThaiGiaoNhan;
END;
GO
