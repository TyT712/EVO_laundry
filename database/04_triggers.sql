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

-- 1b. Trigger chặn thêm/sửa/xóa dòng CHITIETPHIEUNHAP sau khi phiếu đã Đã duyệt hoặc Đã hủy (R09)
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

-- 2. Trigger tự động kiểm tra tồn kho và khấu trừ khi nhân viên ghi nhận Sử dụng vật tư (có khóa UPDLOCK/HOLDLOCK chống race condition - R09)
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

    -- Khóa dòng VATTU theo tập hợp trước khi kiểm tra và khấu trừ để đảm bảo 2 phiên xuất đồng thời tuần tự hóa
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

-- 3. Trigger kiểm tra quy định bồi thường tích lũy tối đa 10 lần tổng phí dịch vụ trên mỗi đơn & chặn đơn chưa cân (Câu 23 Khảo sát, R09)
CREATE OR ALTER TRIGGER dbo.trg_SuCoBoiThuong_GioiHan10Lan
ON dbo.SUCOBOITHUONG
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    -- Chỉ kiểm tra các đơn có hồ sơ ở trạng thái khác Từ chối (Chờ duyệt hoặc Đã đền bù)
    DECLARE @DonBiTacDong TABLE (MaDonGiat VARCHAR(20) PRIMARY KEY);
    INSERT INTO @DonBiTacDong (MaDonGiat)
    SELECT DISTINCT MaDonGiat
    FROM inserted
    WHERE TrangThaiXuLy <> N'Từ chối';

    IF NOT EXISTS (SELECT 1 FROM @DonBiTacDong)
        RETURN;

    -- Chặn lập/duyệt bồi thường khi đơn chưa cân xong khối lượng Kg hoặc tổng phí dịch vụ = 0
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

    -- Kiểm tra tổng tiền bồi thường tích lũy của tất cả hồ sơ không bị từ chối trên cùng đơn <= 10 lần tổng phí dịch vụ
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

-- 7. Trigger chặn đưa đơn chưa đủ mốc 365 ngày / đang gia hạn / chưa đủ 3 ngày liên hệ vào xử lý đồ tồn (v2 Phase 1)
CREATE OR ALTER TRIGGER dbo.trg_SanPhamThanhLy_ChanXuLyKhiChuaDu3LanLienHe
ON dbo.SANPHAMTHANHLY
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM inserted i
        INNER JOIN dbo.DONGIATSAY dg ON i.MaDonGiat = dg.MaDonGiat
        OUTER APPLY (
            SELECT
                COUNT(DISTINCT CAST(l.ThoiDiemLienHe AS DATE)) AS SoNgayLienHe,
                MAX(CASE WHEN l.KetQuaLienHe = N'Khách xác nhận bỏ đồ' THEN 1 ELSE 0 END) AS DaXacNhanBoDo
            FROM dbo.LICHSULIENHEQUAHAN l
            WHERE l.MaDonGiat = dg.MaDonGiat
        ) lh
        OUTER APPLY (
            SELECT MAX(g.DenNgay) AS GiaHanDenNgay
            FROM dbo.GIAHANLUUKHO g
            WHERE g.MaDonGiat = dg.MaDonGiat
              AND g.TrangThaiThanhToan = N'Đã thanh toán'
        ) gh
        WHERE dg.ThoiDiemTraDo IS NOT NULL
           OR dg.TrangThaiDon IN (N'Đã trả hàng', N'Đã hủy')
           OR DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME()) < 365
           OR (gh.GiaHanDenNgay IS NOT NULL AND gh.GiaHanDenNgay >= CAST(SYSDATETIME() AS DATE))
           OR (ISNULL(lh.SoNgayLienHe, 0) < 3 AND ISNULL(lh.DaXacNhanBoDo, 0) = 0)
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50281, N'Chỉ được đưa đơn quá 365 ngày (hết hạn gia hạn) và đã có tối thiểu 3 lần liên hệ ở 3 ngày khác nhau (hoặc xác nhận bỏ đồ) vào xử lý đồ tồn.', 1;
    END;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_ChiTietDonGiat_ChotGiaSan
ON dbo.CHITIETDONGIAT
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM inserted moi JOIN dbo.CHITIETBANGKEB2B bk ON bk.MaDonGiat = moi.MaDonGiat
    ) THROW 50978, N'Không được thêm chi tiết vào đơn đã chốt bảng kê B2B.', 1;
    UPDATE ct SET MucGiaToiThieuApDung = COALESCE(bg.MucGiaToiThieuHopDong, dv.MucGiaToiThieu)
    FROM dbo.CHITIETDONGIAT ct
    JOIN inserted moi ON moi.MaDonGiat = ct.MaDonGiat AND moi.MaDichVu = ct.MaDichVu
    JOIN dbo.DICHVU dv ON dv.MaDichVu = ct.MaDichVu
    LEFT JOIN dbo.DONGIATB2B don ON don.MaDonGiat = ct.MaDonGiat
    LEFT JOIN dbo.BANGGIAB2B bg ON bg.MaHopDong = don.MaHopDong AND bg.MaDichVu = ct.MaDichVu;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_ChiTietDonGiat_BaoVeGiaLichSu
ON dbo.CHITIETDONGIAT
AFTER UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    IF TRIGGER_NESTLEVEL(OBJECT_ID(N'dbo.trg_ChiTietDonGiat_ChotGiaSan')) > 0 RETURN;
    IF EXISTS (
        SELECT MaDonGiat, MaDichVu, DonGiaApDung, MucGiaToiThieuApDung FROM inserted
        EXCEPT
        SELECT MaDonGiat, MaDichVu, DonGiaApDung, MucGiaToiThieuApDung FROM deleted
    ) THROW 50970, N'Không được sửa đơn giá hoặc giá sàn lịch sử của dòng đơn giặt.', 1;
    IF EXISTS (
        SELECT 1 FROM deleted cu
        JOIN dbo.CHITIETBANGKEB2B bk ON bk.MaDonGiat = cu.MaDonGiat
        LEFT JOIN inserted moi ON moi.MaDonGiat = cu.MaDonGiat AND moi.MaDichVu = cu.MaDichVu
        WHERE moi.MaDonGiat IS NULL OR moi.SoLuong <> cu.SoLuong
    ) THROW 50978, N'Không được thay đổi chi tiết đơn đã chốt bảng kê B2B.', 1;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_DonGiat_KiemTraB2B
ON dbo.DONGIATSAY
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM inserted moi
        LEFT JOIN dbo.DONGIATB2B b2b ON b2b.MaDonGiat = moi.MaDonGiat
        LEFT JOIN dbo.HOPDONGB2B hd ON hd.MaHopDong = b2b.MaHopDong
        WHERE (moi.TrangThaiThanhToan = N'Ghi nợ B2B' AND b2b.MaDonGiat IS NULL)
           OR (b2b.MaDonGiat IS NOT NULL AND hd.MaKhachHang <> moi.MaKhachHang)
    ) THROW 50971, N'Khách hàng hoặc trạng thái ghi nợ không khớp hợp đồng B2B.', 1;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_DichVu_BaoVeNhomLichSu
ON dbo.DICHVU
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM inserted moi JOIN deleted cu ON cu.MaDichVu = moi.MaDichVu
        WHERE moi.NhomDichVu <> cu.NhomDichVu
            AND EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT ct WHERE ct.MaDichVu = moi.MaDichVu)
    ) THROW 50977, N'Không được đổi nhóm hoặc đơn vị của dịch vụ đã có đơn lịch sử.', 1;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_DonGiatB2B_ToanVen
ON dbo.DONGIATB2B
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM inserted moi
        JOIN dbo.DONGIATSAY dg ON dg.MaDonGiat = moi.MaDonGiat
        JOIN dbo.HOPDONGB2B hd ON hd.MaHopDong = moi.MaHopDong
        WHERE dg.MaKhachHang <> hd.MaKhachHang
    ) THROW 50971, N'Khách hàng của đơn không thuộc hợp đồng B2B.', 1;
    IF EXISTS (
        SELECT 1 FROM inserted moi
        WHERE NOT EXISTS (SELECT 1 FROM deleted cu WHERE cu.MaDonGiat = moi.MaDonGiat)
            AND EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT ct WHERE ct.MaDonGiat = moi.MaDonGiat)
    ) THROW 50972, N'Phải gắn hợp đồng B2B trước khi lập chi tiết và chốt giá sàn.', 1;
    IF EXISTS (
        SELECT 1 FROM deleted cu
        LEFT JOIN inserted moi ON moi.MaDonGiat = cu.MaDonGiat
        JOIN dbo.DONGIATSAY dg ON dg.MaDonGiat = cu.MaDonGiat
        WHERE (moi.MaDonGiat IS NULL OR moi.MaHopDong <> cu.MaHopDong)
            AND (dg.TrangThaiThanhToan = N'Ghi nợ B2B'
                 OR EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT ct WHERE ct.MaDonGiat = cu.MaDonGiat))
    ) THROW 50972, N'Không được thay đổi hợp đồng của đơn đã có chi tiết hoặc đang ghi nợ.', 1;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_ChiTietBangKeB2B_ToanVen
ON dbo.CHITIETBANGKEB2B
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM inserted moi
        JOIN dbo.DONGIATB2B don ON don.MaDonGiat = moi.MaDonGiat
        JOIN dbo.BANGKECONGNOB2B bk ON bk.MaBangKe = moi.MaBangKe
        WHERE don.MaHopDong <> bk.MaHopDong
    ) THROW 50973, N'Đơn và bảng kê phải thuộc cùng hợp đồng B2B.', 1;
    IF EXISTS (SELECT 1 FROM deleted)
        THROW 50974, N'Không được sửa hoặc xóa liên kết đơn đã chốt bảng kê.', 1;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_HopDongB2B_BaoVeKhachHang
ON dbo.HOPDONGB2B
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM inserted moi JOIN dbo.DONGIATB2B don ON don.MaHopDong = moi.MaHopDong
        JOIN dbo.DONGIATSAY dg ON dg.MaDonGiat = don.MaDonGiat
        WHERE dg.MaKhachHang <> moi.MaKhachHang
    ) THROW 50971, N'Không được đổi chủ hợp đồng làm sai khách hàng của đơn B2B.', 1;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_BangKeB2B_BaoVeHopDong
ON dbo.BANGKECONGNOB2B
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM inserted moi JOIN dbo.CHITIETBANGKEB2B ct ON ct.MaBangKe = moi.MaBangKe
        JOIN dbo.DONGIATB2B don ON don.MaDonGiat = ct.MaDonGiat
        WHERE don.MaHopDong <> moi.MaHopDong
    ) THROW 50973, N'Không được đổi hợp đồng làm sai các đơn trong bảng kê.', 1;
    IF EXISTS (
        SELECT 1 FROM inserted moi
        CROSS APPLY (SELECT SUM(tt.SoTienThanhToan) AS DaThu FROM dbo.THANHTOANBANGKEB2B tt WHERE tt.MaBangKe = moi.MaBangKe) thu
        WHERE thu.DaThu > moi.TongPhaiThu
    ) THROW 50976, N'Số phải thu không được thấp hơn tổng tiền đã thu của bảng kê.', 1;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_ThanhToanBangKeB2B_KhoaTruocKhiThu
ON dbo.THANHTOANBANGKEB2B
INSTEAD OF INSERT
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM dbo.BANGKECONGNOB2B bk WITH (UPDLOCK, HOLDLOCK)
        JOIN (SELECT MaBangKe, SUM(SoTienThanhToan) AS ThuMoi FROM inserted GROUP BY MaBangKe) moi
            ON moi.MaBangKe = bk.MaBangKe
        CROSS APPLY (SELECT ISNULL(SUM(tt.SoTienThanhToan), 0) AS DaThu FROM dbo.THANHTOANBANGKEB2B tt WHERE tt.MaBangKe = bk.MaBangKe) thu
        WHERE thu.DaThu + moi.ThuMoi > bk.TongPhaiThu
    ) THROW 50976, N'Tổng tiền thu vượt quá số phải thu của bảng kê.', 1;
    INSERT INTO dbo.THANHTOANBANGKEB2B (
        MaThanhToanBK, MaBangKe, SoTienThanhToan, PhuongThucThanhToan,
        MaCaLamViec, MaNhanVienThu, ThoiDiemThu, GhiChu
    )
    SELECT MaThanhToanBK, MaBangKe, SoTienThanhToan, PhuongThucThanhToan,
        MaCaLamViec, MaNhanVienThu, ThoiDiemThu, GhiChu
    FROM inserted;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_ThanhToanBangKeB2B_SoCai
ON dbo.THANHTOANBANGKEB2B
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (SELECT 1 FROM deleted)
        THROW 50975, N'Sổ thu công nợ B2B không cho phép sửa hoặc xóa giao dịch.', 1;
    IF EXISTS (
        SELECT 1 FROM dbo.BANGKECONGNOB2B bk WITH (UPDLOCK, HOLDLOCK)
        JOIN (SELECT DISTINCT MaBangKe FROM inserted) moi ON moi.MaBangKe = bk.MaBangKe
        CROSS APPLY (SELECT SUM(tt.SoTienThanhToan) AS DaThu FROM dbo.THANHTOANBANGKEB2B tt WHERE tt.MaBangKe = bk.MaBangKe) thu
        WHERE thu.DaThu > bk.TongPhaiThu
    ) THROW 50976, N'Tổng tiền thu vượt quá số phải thu của bảng kê.', 1;
END;
GO

PRINT N'==> [04] Đã tạo các trigger nghiệp vụ, bảo toàn giá lịch sử và toàn vẹn mô hình BCNF.';
GO
