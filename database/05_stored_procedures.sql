-- ============================================================================
-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY
-- FILE 05: HỆ THỐNG STORED PROCEDURES XỬ LÝ GIAO DỊCH (TRANSACTIONS)
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- ----------------------------------------------------------------------------
-- 1. Tiếp nhận khách & tạo Đơn giặt sấy mới (bảo toàn DonGiaApDung từ DonGiaNiemYet)
-- @ChiTietDichVuJson mẫu: '[{"MaDichVu":"DV_AQ_GS","SoLuong":0},{"MaDichVu":"DV_LH_SOMI","SoLuong":2}]'
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_TiepNhanDonGiat
    @MaDonGiat          VARCHAR(20),
    @HoTenKhach         NVARCHAR(100),
    @SoDienThoaiKhach   VARCHAR(15) = NULL,
    @DiaChiKhach        NVARCHAR(255) = NULL,
    @ThoiGianHenTra     DATETIME2(0),
    @GhiChuDon          NVARCHAR(500) = NULL,
    @MaNhanVienLap      VARCHAR(20),
    @ChiTietDichVuJson  NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienLap;
        BEGIN TRANSACTION;

        IF ISJSON(@ChiTietDichVuJson) = 0
            THROW 50100, N'Danh sách dịch vụ gửi vào không đúng định dạng JSON.', 1;

        DECLARE @MaKhachHang VARCHAR(20);
        SET @SoDienThoaiKhach = NULLIF(LTRIM(RTRIM(@SoDienThoaiKhach)), '');

        -- Tìm khách cũ theo SĐT hoặc tạo mới MaKhachHang tự động
        IF @SoDienThoaiKhach IS NOT NULL
        BEGIN
            SELECT @MaKhachHang = MaKhachHang
            FROM dbo.KHACHHANG
            WHERE SoDienThoai = @SoDienThoaiKhach;
        END;

        IF @MaKhachHang IS NULL
        BEGIN
            SET @MaKhachHang = 'KH' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 2);
            INSERT INTO dbo.KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi)
            VALUES (@MaKhachHang, @HoTenKhach, @SoDienThoaiKhach, @DiaChiKhach);
        END;

        -- Tạo đơn giặt sấy ở trạng thái Nhận đồ
        INSERT INTO dbo.DONGIATSAY (
            MaDonGiat, ThoiDiemTao, ThoiGianHenTra, TrangThaiDon,
            TrangThaiThanhToan, GhiChu, MaKhachHang, MaNhanVien
        )
        VALUES (
            @MaDonGiat, SYSDATETIME(), @ThoiGianHenTra, N'Nhận đồ',
            N'Chưa thanh toán', @GhiChuDon, @MaKhachHang, @MaNhanVienLap
        );

        -- Kiểm tra dịch vụ Là hơi (Chiếc) bắt buộc phải nhập số lượng > 0 ngay lúc nhận
        IF EXISTS (
            SELECT 1
            FROM OPENJSON(@ChiTietDichVuJson)
            WITH (MaDichVu VARCHAR(20), SoLuong DECIMAL(10, 2)) j
            INNER JOIN dbo.DICHVU dv ON j.MaDichVu = dv.MaDichVu
            WHERE dv.DonViTinh = N'Chiếc' AND ISNULL(j.SoLuong, 0) <= 0
        )
            THROW 50101, N'Dịch vụ tính theo Chiếc (Là hơi) bắt buộc phải nhập số lượng cụ thể ngay khi nhận đồ.', 1;

        -- Lưu chi tiết đơn giặt và sao chép DonGiaNiemYet hiện hành vào DonGiaApDung
        INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung)
        SELECT
            @MaDonGiat,
            dv.MaDichVu,
            ISNULL(j.SoLuong, 0),
            dv.DonGiaNiemYet
        FROM OPENJSON(@ChiTietDichVuJson)
        WITH (
            MaDichVu VARCHAR(20) '$.MaDichVu',
            SoLuong  DECIMAL(10, 2) '$.SoLuong'
        ) j
        INNER JOIN dbo.DICHVU dv ON j.MaDichVu = dv.MaDichVu
        WHERE dv.TrangThaiApDung = N'Đang áp dụng';

        IF @@ROWCOUNT = 0
            THROW 50102, N'Đơn giặt sấy phải có ít nhất một dịch vụ đang áp dụng.', 1;

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 2. Cập nhật cân nặng thực tế sau khi giặt xong (Câu 6, 8 Khảo sát)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_CapNhatKhoiLuongSauGiat
    @MaDonGiat          VARCHAR(20),
    @MaDichVu           VARCHAR(20),
    @SoLuong            DECIMAL(10, 2),
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        IF @SoLuong <= 0
            THROW 50110, N'Khối lượng/số lượng cập nhật sau giặt phải lớn hơn 0.', 1;

        DECLARE @TrangThaiTT_KL NVARCHAR(30);
        SELECT @TrangThaiTT_KL = TrangThaiThanhToan
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        IF @TrangThaiTT_KL IS NULL
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        IF @TrangThaiTT_KL = N'Đã thanh toán'
            THROW 50111, N'Không thể sửa khối lượng của đơn giặt đã hoàn tất thanh toán.', 1;

        UPDATE dbo.CHITIETDONGIAT
        SET SoLuong = @SoLuong
        WHERE MaDonGiat = @MaDonGiat AND MaDichVu = @MaDichVu;

        IF @@ROWCOUNT = 0
            THROW 50112, N'Không tìm thấy dòng dịch vụ tương ứng trong đơn giặt.', 1;

        -- Đồng bộ lại số tiền thu hộ COD của các lượt giao chưa hoàn thành (nếu có bật thu hộ)
        UPDATE dbo.YEUCAUGIAONHAN
        SET SoTienThuHo = dbo.fn_TinhTongThanhToan(@MaDonGiat),
            ThoiDiemCapNhat = SYSDATETIME()
        WHERE MaDonGiat = @MaDonGiat
          AND SoTienThuHo > 0
          AND TrangThaiGiaoNhan <> N'Giao thành công';

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Cập nhật khối lượng/số lượng',
            CONCAT(N'CHITIETDONGIAT:', @MaDonGiat, N'-', @MaDichVu),
            CONCAT(N'Cập nhật số lượng dịch vụ [', @MaDichVu, N'] = ', @SoLuong),
            @MaNhanVienThucHien
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_ChiTietDonGiat_ThanhTien
        WHERE MaDonGiat = @MaDonGiat AND MaDichVu = @MaDichVu;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 3. Chuyển đổi trạng thái xử lý Đơn giặt sấy
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_ChuyenTrangThaiDon
    @MaDonGiat          VARCHAR(20),
    @TrangThaiMoi       NVARCHAR(30),
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        DECLARE @TrangThaiCu NVARCHAR(30), @TrangThaiTT NVARCHAR(30);
        SELECT @TrangThaiCu = TrangThaiDon, @TrangThaiTT = TrangThaiThanhToan
        FROM dbo.DONGIATSAY
        WHERE MaDonGiat = @MaDonGiat;

        IF @TrangThaiCu IS NULL
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        IF @TrangThaiCu = N'Đã hủy' AND @TrangThaiMoi <> N'Đã hủy'
            THROW 50123, N'Đơn giặt đã hủy, không thể chuyển sang trạng thái khác.', 1;

        -- Không cho hủy đơn đã thanh toán hoặc đã trả hàng để bảo toàn doanh thu & sổ quỹ ca (R10)
        IF @TrangThaiMoi = N'Đã hủy' AND (@TrangThaiTT = N'Đã thanh toán' OR @TrangThaiCu = N'Đã trả hàng')
            THROW 50124, N'Không thể hủy đơn giặt đã thanh toán hoặc đã trả hàng.', 1;

        -- Muốn chuyển sang Chờ trả hàng hoặc Đã trả hàng, mọi dịch vụ Kg phải cân xong (> 0)
        IF @TrangThaiMoi IN (N'Chờ trả hàng', N'Đã trả hàng')
           AND EXISTS (
               SELECT 1 FROM dbo.CHITIETDONGIAT
               WHERE MaDonGiat = @MaDonGiat AND SoLuong <= 0
           )
            THROW 50121, N'Vui lòng cập nhật đầy đủ khối lượng cân sau giặt cho tất cả dịch vụ trước khi chờ trả/trả đồ.', 1;

        -- Muốn trả đồ cho khách, đơn phải đã thanh toán (không cho ghi nợ - Câu 22)
        IF @TrangThaiMoi = N'Đã trả hàng' AND @TrangThaiTT <> N'Đã thanh toán'
            THROW 50122, N'Cửa hàng không áp dụng ghi nợ. Vui lòng thu tiền đơn giặt trước khi xác nhận Đã trả hàng.', 1;

        UPDATE dbo.DONGIATSAY
        SET TrangThaiDon = @TrangThaiMoi,
            ThoiDiemTraDo = CASE WHEN @TrangThaiMoi = N'Đã trả hàng' THEN SYSDATETIME() ELSE ThoiDiemTraDo END
        WHERE MaDonGiat = @MaDonGiat;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 4. Thanh toán Đơn giặt sấy gắn với Ca làm việc (Câu 18, 21, 22 Khảo sát)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_ThanhToanDonGiat
    @MaDonGiat              VARCHAR(20),
    @PhuongThucThanhToan    NVARCHAR(30),
    @MaCaLamViec            VARCHAR(20),
    @MaNhanVienThucHien     VARCHAR(20),
    @TraDoNgay              BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        -- N7: Chuẩn hóa thứ tự khóa CALAMVIEC -> DONGIATSAY -> YEUCAUGIAONHAN
        DECLARE @CaNgay DATE, @CaTrangThai NVARCHAR(30), @CaMaNhanVien VARCHAR(20);
        SELECT
            @CaNgay = NgayLamViec,
            @CaTrangThai = TrangThaiChotCa,
            @CaMaNhanVien = MaNhanVien
        FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE MaCaLamViec = @MaCaLamViec;

        IF @CaTrangThai IS NULL
           OR @CaTrangThai <> N'Đang mở ca'
           OR @CaNgay <> CAST(SYSDATETIME() AS DATE)
            THROW 50132, N'Ca làm việc không mở trong hôm nay hoặc đã chốt ca, không thể ghi nhận phiếu thu vào ca này.', 1;

        IF @CaMaNhanVien <> @MaNhanVienThucHien
           AND NOT EXISTS (
               SELECT 1
               FROM dbo.NHANVIEN
               WHERE MaNhanVien = @MaNhanVienThucHien
                 AND VaiTro = N'Chủ tiệm'
                 AND TrangThaiLamViec = N'Đang làm việc'
           )
            THROW 50133, N'Chỉ nhân viên trực ca hoặc Chủ tiệm mới được ghi nhận thanh toán vào ca làm việc này.', 1;

        DECLARE @DonTrangThai NVARCHAR(30), @DonTrangThaiTT NVARCHAR(30);
        SELECT @DonTrangThai = TrangThaiDon, @DonTrangThaiTT = TrangThaiThanhToan
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        IF @DonTrangThai IS NULL
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        IF @DonTrangThaiTT = N'Đã thanh toán'
            THROW 50130, N'Đơn giặt này đã được thanh toán trước đó. Không thu tiền lần hai!', 1;

        IF @DonTrangThai = N'Đã hủy'
            THROW 50134, N'Không thể thanh toán đơn giặt đã bị hủy.', 1;

        IF EXISTS (
            SELECT 1 FROM dbo.CHITIETDONGIAT
            WHERE MaDonGiat = @MaDonGiat AND SoLuong <= 0
        )
            THROW 50131, N'Chưa thể thanh toán vì còn dịch vụ tính theo Kg chưa cập nhật cân nặng sau giặt.', 1;

        -- N1: Chặn thu tiền tại quầy nếu shipper đã Giao thành công và đang giữ khoản thu hộ COD
        IF EXISTS (
            SELECT 1
            FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
            WHERE MaDonGiat = @MaDonGiat
              AND TrangThaiGiaoNhan = N'Giao thành công'
              AND SoTienThuHo > 0
        )
            THROW 50148, N'Đơn đã được shipper thu hộ COD. Vui lòng dùng chức năng Quy tiền thu hộ vào ca thay vì thu tiền tại quầy.', 1;

        UPDATE dbo.DONGIATSAY
        SET TrangThaiThanhToan = N'Đã thanh toán',
            PhuongThucThanhToan = @PhuongThucThanhToan,
            ThoiDiemThanhToan = SYSDATETIME(),
            MaCaLamViec = @MaCaLamViec,
            TrangThaiDon = CASE WHEN @TraDoNgay = 1 THEN N'Đã trả hàng' ELSE TrangThaiDon END,
            ThoiDiemTraDo = CASE WHEN @TraDoNgay = 1 THEN SYSDATETIME() ELSE ThoiDiemTraDo END
        WHERE MaDonGiat = @MaDonGiat;

        -- Đảm bảo các yêu cầu giao trả chưa hoàn thành của đơn này tự động về SoTienThuHo = 0 (tránh Shipper thu lần 2)
        UPDATE dbo.YEUCAUGIAONHAN
        SET SoTienThuHo = 0,
            ThoiDiemCapNhat = SYSDATETIME()
        WHERE MaDonGiat = @MaDonGiat
          AND TrangThaiGiaoNhan NOT IN (N'Giao thành công');

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 5. Tra cứu nhanh Đơn giặt sấy theo Số điện thoại khách hàng (Câu 2 Khảo sát)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_TraCuuDonTheoSDT
    @TuKhoaSDT VARCHAR(15)
AS
BEGIN
    SET NOCOUNT ON;

    SELECT *
    FROM dbo.vw_DonGiatSay_TongHop
    WHERE SoDienThoaiKhach LIKE '%' + @TuKhoaSDT + '%'
    ORDER BY
        CASE WHEN TrangThaiDon = N'Chờ trả hàng' THEN 0
             WHEN TrangThaiDon IN (N'Nhận đồ', N'Thực hiện dịch vụ') THEN 1
             ELSE 2 END,
        ThoiDiemTao DESC;
END;
GO

-- ----------------------------------------------------------------------------
-- 6. Tạo Yêu cầu giao nhận tận nơi (đồng giá 20.000đ/lượt - Câu 27, 29 Khảo sát)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_TaoYeuCauGiaoNhan
    @MaYeuCauGiaoNhan   VARCHAR(20),
    @MaDonGiat          VARCHAR(20),
    @LoaiLuot           NVARCHAR(30),
    @DiaChiLayGiao      NVARCHAR(255),
    @SoDienThoaiNhan    VARCHAR(15),
    @ThoiGianHen        DATETIME2(0),
    @MaNhanVienShipper  VARCHAR(20) = NULL,
    @ThuHoTienDon       BIT = 0,
    @GhiChu             NVARCHAR(255) = NULL,
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        DECLARE @TrangThaiDon NVARCHAR(30), @TrangThaiTT NVARCHAR(30);
        SELECT @TrangThaiDon = TrangThaiDon, @TrangThaiTT = TrangThaiThanhToan
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;
        IF @TrangThaiTT IS NULL
            THROW 50140, N'Không tìm thấy mã đơn giặt sấy để liên kết giao nhận.', 1;

        IF @TrangThaiDon = N'Đã hủy'
            THROW 50142, N'Không thể tạo yêu cầu giao nhận cho đơn giặt đã hủy.', 1;

        -- R2: Chặn phát sinh thêm phí giao nhận sau khi đơn đã thanh toán (tránh làm phồng sổ quỹ ca đang mở hoặc đã chốt)
        IF @TrangThaiTT = N'Đã thanh toán'
            THROW 50144, N'Đơn giặt đã thanh toán, không thể phát sinh thêm phí giao nhận vào đơn này.', 1;

        -- N2: Mỗi đơn chỉ được có tối đa 1 lượt giữ khoản thu hộ COD (> 0)
        IF @ThuHoTienDon = 1
           AND EXISTS (
               SELECT 1
               FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
               WHERE MaDonGiat = @MaDonGiat AND SoTienThuHo > 0
           )
            THROW 50149, N'Đơn giặt này đã có một lượt giao nhận giữ khoản thu hộ COD. Không thể tạo thêm lượt thu hộ thứ hai.', 1;

        DECLARE @PhiMacDinh DECIMAL(12, 0) = 20000;
        DECLARE @TrangThaiKhoiTao NVARCHAR(40) = IIF(@LoaiLuot = N'Lấy đồ tận nơi', N'Chờ lấy đồ', N'Chờ giao trả');

        -- Insert yêu cầu trước để phí ship 20.000đ được cộng vào tổng thanh toán nếu cần thu hộ
        INSERT INTO dbo.YEUCAUGIAONHAN (
            MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan,
            ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan,
            GhiChu, MaDonGiat, MaNhanVien
        )
        VALUES (
            @MaYeuCauGiaoNhan, @LoaiLuot, @DiaChiLayGiao, @SoDienThoaiNhan,
            @ThoiGianHen, @PhiMacDinh, 0, @TrangThaiKhoiTao,
            @GhiChu, @MaDonGiat, @MaNhanVienShipper
        );

        IF @ThuHoTienDon = 1 AND @TrangThaiTT = N'Chưa thanh toán'
        BEGIN
            UPDATE dbo.YEUCAUGIAONHAN
            SET SoTienThuHo = dbo.fn_TinhTongThanhToan(@MaDonGiat)
            WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;
        END;

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_LichGiaoNhanShipper WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 7. Mở ca & Chốt bàn giao ca làm việc tự động (Câu 18, 30 Khảo sát)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_ChotVaBanGiaoCa
    @MaCaLamViec        VARCHAR(20),
    @SoTienThucNhan     DECIMAL(14, 0),
    @MaNhanVienThucHien VARCHAR(20),
    @GhiChuBanGiao      NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        DECLARE @TrangThaiCa NVARCHAR(30), @CaMaNhanVien VARCHAR(20);
        SELECT
            @TrangThaiCa = TrangThaiChotCa,
            @CaMaNhanVien = MaNhanVien
        FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE MaCaLamViec = @MaCaLamViec;

        IF @TrangThaiCa IS NULL
            THROW 50150, N'Không tìm thấy mã ca làm việc cần chốt.', 1;

        IF @TrangThaiCa <> N'Đang mở ca'
            THROW 50156, N'Ca làm việc đã được chốt hoặc đã đối soát, không thể chốt lại.', 1;

        IF @CaMaNhanVien <> @MaNhanVienThucHien
           AND NOT EXISTS (
               SELECT 1
               FROM dbo.NHANVIEN
               WHERE MaNhanVien = @MaNhanVienThucHien
                 AND VaiTro = N'Chủ tiệm'
                 AND TrangThaiLamViec = N'Đang làm việc'
           )
            THROW 50158, N'Chỉ nhân viên trực ca hoặc Chủ tiệm mới được chốt ca làm việc này.', 1;

        DECLARE @TongTienMatTheoSo DECIMAL(14, 0);
        SELECT @TongTienMatTheoSo = ISNULL(DoanhThuTienMatTinhToan, 0)
        FROM dbo.vw_DoiSoatCaLamViec
        WHERE MaCaLamViec = @MaCaLamViec;

        DECLARE @LyDoSach NVARCHAR(300) = NULLIF(LTRIM(RTRIM(@GhiChuBanGiao)), N'');
        IF @SoTienThucNhan <> @TongTienMatTheoSo AND @LyDoSach IS NULL
            THROW 50159, N'Số tiền thực nhận có chênh lệch so với sổ quỹ. Vui lòng nhập lý do chênh lệch trước khi chốt ca.', 1;

        UPDATE dbo.CALAMVIEC
        SET SoTienTheoSo = @TongTienMatTheoSo,
            SoTienThucNhan = @SoTienThucNhan,
            ThoiGianBanGiao = SYSDATETIME(),
            TrangThaiChotCa = N'Đã chốt ca'
        WHERE MaCaLamViec = @MaCaLamViec;

        DECLARE @ChiTietNhatKy NVARCHAR(1000) = CONCAT(
            N'Tiền mặt theo sổ: ', FORMAT(@TongTienMatTheoSo, 'N0', 'vi-VN'),
            N'đ | Thực nhận: ', FORMAT(@SoTienThucNhan, 'N0', 'vi-VN'),
            N'đ | Chênh lệch: ', FORMAT(@SoTienThucNhan - @TongTienMatTheoSo, 'N0', 'vi-VN'), N'đ'
        );

        IF @MaNhanVienThucHien <> @CaMaNhanVien
            SET @ChiTietNhatKy = CONCAT(@ChiTietNhatKy, N' [Chốt hộ ca của ', @CaMaNhanVien, N']');

        IF @LyDoSach IS NOT NULL
            SET @ChiTietNhatKy = CONCAT(@ChiTietNhatKy, N' | Lý do: ', @LyDoSach);

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Chốt và bàn giao ca',
            CONCAT(N'CALAMVIEC:', @MaCaLamViec),
            @ChiTietNhatKy,
            @MaNhanVienThucHien
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = @MaCaLamViec;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 8. Lập & Duyệt Phiếu nhập vật tư + Ghi nhận sử dụng vật tư
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_DuyetPhieuNhapVatTu
    @MaPhieuNhap        VARCHAR(20),
    @MaChuTiem          VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền phê duyệt phiếu nhập kho vật tư.', 1;

        -- Trigger trg_PhieuNhap_CapNhatTonKho sẽ tự động cộng tồn kho vào VATTU
        UPDATE dbo.PHIEUNHAPVATTU
        SET TrangThaiDuyet = N'Đã duyệt'
        WHERE MaPhieuNhap = @MaPhieuNhap AND TrangThaiDuyet = N'Chờ duyệt';

        IF @@ROWCOUNT = 0
            THROW 50161, N'Phiếu nhập không tồn tại hoặc đã được xử lý trước đó.', 1;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (N'Duyệt phiếu nhập vật tư', CONCAT(N'PHIEUNHAPVATTU:', @MaPhieuNhap), N'Đã duyệt nhập kho và cộng tồn kho tự động', @MaChuTiem);

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 9. Chủ tiệm điều chỉnh Bảng giá dịch vụ (Bảo toàn DonGiaApDung của đơn cũ - Câu 7)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_CapNhatBangGiaDichVu
    @MaDichVu           VARCHAR(20),
    @DonGiaMoi          DECIMAL(12, 0),
    @MucGiaToiThieuMoi  DECIMAL(12, 0),
    @MaChuTiem          VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm'
        )
            THROW 50170, N'Chỉ Chủ tiệm mới có quyền điều chỉnh bảng giá niêm yết.', 1;

        DECLARE @GiaCu DECIMAL(12, 0), @GiaSanCu DECIMAL(12, 0);
        SELECT @GiaCu = DonGiaNiemYet, @GiaSanCu = MucGiaToiThieu
        FROM dbo.DICHVU WHERE MaDichVu = @MaDichVu;

        IF @GiaCu IS NULL
            THROW 50171, N'Không tìm thấy mã dịch vụ cần cập nhật.', 1;

        -- Chỉ cập nhật bảng DICHVU cho các đơn lập từ nay về sau; CHITIETDONGIAT cũ giữ nguyên DonGiaApDung
        UPDATE dbo.DICHVU
        SET DonGiaNiemYet = @DonGiaMoi,
            MucGiaToiThieu = @MucGiaToiThieuMoi,
            NgayHieuLuc = CAST(SYSDATETIME() AS DATE)
        WHERE MaDichVu = @MaDichVu;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Điều chỉnh bảng giá dịch vụ',
            CONCAT(N'DICHVU:', @MaDichVu),
            CONCAT(
                N'Đơn giá: ', FORMAT(@GiaCu, 'N0'), N'đ -> ', FORMAT(@DonGiaMoi, 'N0'),
                N'đ | Giá tối thiểu: ', FORMAT(@GiaSanCu, 'N0'), N'đ -> ', FORMAT(@MucGiaToiThieuMoi, 'N0'), N'đ'
            ),
            @MaChuTiem
        );

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 10. Mở Ca làm việc theo ngày và ca tiêu chuẩn (Chỉ 1 ca mở tại 1 thời điểm)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_MoCaLamViec
    @MaCaLamViec            VARCHAR(20) = NULL,
    @MaCa                   VARCHAR(10),
    @MaNhanVien             VARCHAR(20),
    @XacNhanNgoaiKhungGio   BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien;
        BEGIN TRANSACTION;

        DECLARE @GioBatDau TIME(0), @GioKetThuc TIME(0);
        SELECT @GioBatDau = GioBatDau, @GioKetThuc = GioKetThuc
        FROM dbo.CA WHERE MaCa = @MaCa;

        IF @GioBatDau IS NULL
            THROW 50154, N'Mã ca làm việc tiêu chuẩn không tồn tại.', 1;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaNhanVien AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50155, N'Nhân viên không tồn tại hoặc đã nghỉ/khóa.', 1;

        -- R12: Kiểm tra ca đang mở trước khi kiểm tra khung giờ để gọi lại ca đang mở ngoài giờ vẫn idempotent
        DECLARE @HomNay DATE = CAST(SYSDATETIME() AS DATE);
        DECLARE @OpenMaCLV VARCHAR(20), @OpenNgay DATE, @OpenMaCa VARCHAR(10), @OpenMaNV VARCHAR(20);

        SELECT TOP (1)
            @OpenMaCLV = MaCaLamViec,
            @OpenNgay = NgayLamViec,
            @OpenMaCa = MaCa,
            @OpenMaNV = MaNhanVien
        FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE TrangThaiChotCa = N'Đang mở ca'
        ORDER BY NgayLamViec DESC, MaCaLamViec DESC;

        IF @OpenMaCLV IS NOT NULL
        BEGIN
            IF @OpenNgay <> @HomNay OR @OpenMaCa <> @MaCa
            BEGIN
                DECLARE @MsgCaMo NVARCHAR(300) = CONCAT(
                    N'Hiện đang có ca chưa chốt [', @OpenMaCLV,
                    N' - ngày ', CONVERT(VARCHAR(10), @OpenNgay, 23),
                    N']. Vui lòng chốt ca đang mở trước khi mở ca mới.'
                );
                THROW 50157, @MsgCaMo, 1;
            END;

            DECLARE @InputMaCLV VARCHAR(20) = NULLIF(LTRIM(RTRIM(@MaCaLamViec)), '');
            IF @InputMaCLV IS NOT NULL AND @InputMaCLV <> @OpenMaCLV
                THROW 50261, N'Mã ca làm việc truyền vào không khớp với ca đang mở hiện tại.', 1;

            IF @OpenMaNV <> @MaNhanVien
            BEGIN
                DECLARE @TenNguoiTruc NVARCHAR(100) = (SELECT HoTen FROM dbo.NHANVIEN WHERE MaNhanVien = @OpenMaNV);
                DECLARE @MsgKhacNV NVARCHAR(300) = CONCAT(
                    N'Ca này trong hôm nay đang được mở bởi nhân viên khác (',
                    ISNULL(@TenNguoiTruc, @OpenMaNV), N').'
                );
                THROW 50260, @MsgKhacNV, 1;
            END;

            COMMIT TRANSACTION;
            SELECT * FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = @OpenMaCLV;
            RETURN;
        END;

        IF EXISTS (SELECT 1 FROM dbo.CALAMVIEC WHERE NgayLamViec = @HomNay AND MaCa = @MaCa)
            THROW 50151, N'Ca làm việc này trong ngày hôm nay đã được chốt trước đó.', 1;

        DECLARE @GioHienTai TIME(0) = CAST(SYSDATETIME() AS TIME(0));
        IF (@GioHienTai < @GioBatDau OR @GioHienTai >= @GioKetThuc)
           AND ISNULL(@XacNhanNgoaiKhungGio, 0) = 0
            THROW 50262, N'Thời điểm hiện tại nằm ngoài khung giờ của ca đã chọn. Vui lòng xác nhận nếu bạn chắc chắn muốn mở ca này.', 1;

        SET @MaCaLamViec = NULLIF(LTRIM(RTRIM(@MaCaLamViec)), '');
        IF @MaCaLamViec IS NULL
            SET @MaCaLamViec = CONCAT('CLV', FORMAT(SYSDATETIME(), 'yyMMdd'), '_', REPLACE(@MaCa, 'CA_', ''));

        INSERT INTO dbo.CALAMVIEC (
            MaCaLamViec, NgayLamViec, SoTienTheoSo, TrangThaiChotCa, MaNhanVien, MaCa
        )
        VALUES (
            @MaCaLamViec, @HomNay, 0, N'Đang mở ca', @MaNhanVien, @MaCa
        );

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Mở ca làm việc',
            CONCAT(N'CALAMVIEC:', @MaCaLamViec),
            CONCAT(N'Mở ca [', @MaCa, N'] ngày ', CONVERT(VARCHAR(10), @HomNay, 23)),
            @MaNhanVien
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = @MaCaLamViec;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 11. Chủ tiệm đối soát ca làm việc đã chốt
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_DoiSoatCaChuTiem
    @MaCaLamViec VARCHAR(20),
    @MaChuTiem   VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaChuTiem
              AND VaiTro = N'Chủ tiệm'
              AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50152, N'Chỉ Chủ tiệm mới có quyền đối soát ca làm việc.', 1;

        -- R7: Khóa dòng ca bằng UPDLOCK, HOLDLOCK để tránh race condition với sp_MoLaiCaChuTiem
        DECLARE @TrangThaiCa NVARCHAR(30);
        SELECT @TrangThaiCa = TrangThaiChotCa
        FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE MaCaLamViec = @MaCaLamViec;

        IF @TrangThaiCa IS NULL
            THROW 50150, N'Không tìm thấy mã ca làm việc cần đối soát.', 1;

        IF @TrangThaiCa <> N'Đã chốt ca'
            THROW 50153, N'Chỉ có thể đối soát ca đã chốt.', 1;

        UPDATE dbo.CALAMVIEC
        SET TrangThaiChotCa = N'Đã đối soát'
        WHERE MaCaLamViec = @MaCaLamViec;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Đối soát ca làm việc',
            CONCAT(N'CALAMVIEC:', @MaCaLamViec),
            N'Chủ tiệm xác nhận đã đối soát tiền mặt bàn giao ca',
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = @MaCaLamViec;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 11b. Chủ tiệm mở lại ca Đã chốt (chưa đối soát) khi nhân viên nhập nhầm số tiền
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_MoLaiCaChuTiem
    @MaCaLamViec VARCHAR(20),
    @LyDo        NVARCHAR(300),
    @MaChuTiem   VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaChuTiem
              AND VaiTro = N'Chủ tiệm'
              AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50152, N'Chỉ Chủ tiệm mới có quyền mở lại ca đã chốt.', 1;

        DECLARE @LyDoSach NVARCHAR(300) = NULLIF(LTRIM(RTRIM(@LyDo)), N'');
        IF @LyDoSach IS NULL
            THROW 50263, N'Vui lòng nhập lý do mở lại ca đã chốt.', 1;

        DECLARE @TrangThai NVARCHAR(30), @SoTienThucNhanCu DECIMAL(14, 0), @NgayLamViecCa DATE;
        SELECT
            @TrangThai = TrangThaiChotCa,
            @SoTienThucNhanCu = SoTienThucNhan,
            @NgayLamViecCa = NgayLamViec
        FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE MaCaLamViec = @MaCaLamViec;

        IF @TrangThai IS NULL
            THROW 50150, N'Không tìm thấy mã ca làm việc.', 1;

        IF @TrangThai <> N'Đã chốt ca'
            THROW 50153, N'Chỉ có thể mở lại ca đang ở trạng thái Đã chốt ca (chưa đối soát).', 1;

        -- R6: Giới hạn chỉ cho mở lại ca trong vòng 7 ngày gần nhất
        IF DATEDIFF(DAY, @NgayLamViecCa, CAST(SYSDATETIME() AS DATE)) > 7
            THROW 50264, N'Chỉ cho phép mở lại ca đã chốt trong vòng 7 ngày gần nhất.', 1;

        IF EXISTS (SELECT 1 FROM dbo.CALAMVIEC WHERE TrangThaiChotCa = N'Đang mở ca')
            THROW 50157, N'Đang có một ca khác ở trạng thái Đang mở ca. Vui lòng chốt ca đó trước khi mở lại ca này.', 1;

        EXEC sys.sp_set_session_context @key = N'AllowReopenShift', @value = 1;

        UPDATE dbo.CALAMVIEC
        SET TrangThaiChotCa = N'Đang mở ca',
            SoTienThucNhan = NULL,
            ThoiGianBanGiao = NULL
        WHERE MaCaLamViec = @MaCaLamViec;

        EXEC sys.sp_set_session_context @key = N'AllowReopenShift', @value = 0;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Mở lại ca đã chốt',
            CONCAT(N'CALAMVIEC:', @MaCaLamViec),
            CONCAT(
                N'Thực nhận trước đó: ', FORMAT(ISNULL(@SoTienThucNhanCu, 0), 'N0', 'vi-VN'),
                N'đ | Lý do: ', @LyDoSach
            ),
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = @MaCaLamViec;
    END TRY
    BEGIN CATCH
        EXEC sys.sp_set_session_context @key = N'AllowReopenShift', @value = 0;
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 12. Cập nhật trạng thái yêu cầu giao nhận & phân công Shipper
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_CapNhatTrangThaiGiaoNhan
    @MaYeuCauGiaoNhan   VARCHAR(20),
    @TrangThaiMoi       NVARCHAR(40),
    @GhiChu             NVARCHAR(255) = NULL,
    @MaNhanVienShipper  VARCHAR(20) = NULL,
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        DECLARE @TrangThaiCu NVARCHAR(40), @LoaiLuotYC NVARCHAR(30), @MaShipperHienTai VARCHAR(20);
        SELECT
            @TrangThaiCu = TrangThaiGiaoNhan,
            @LoaiLuotYC = LoaiLuot,
            @MaShipperHienTai = MaNhanVien
        FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
        WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;

        IF @TrangThaiCu IS NULL
            THROW 50141, N'Không tìm thấy yêu cầu giao nhận cần cập nhật.', 1;

        SET @MaNhanVienShipper = NULLIF(LTRIM(RTRIM(@MaNhanVienShipper)), '');

        DECLARE @VaiTroThucHien NVARCHAR(30);
        SELECT @VaiTroThucHien = VaiTro
        FROM dbo.NHANVIEN
        WHERE MaNhanVien = @MaNhanVienThucHien AND TrangThaiLamViec = N'Đang làm việc';

        IF @VaiTroThucHien IS NULL
            THROW 50155, N'Nhân viên không tồn tại hoặc đã nghỉ/khóa.', 1;

        -- N6: Shipper chỉ được cập nhật lượt của mình (hoặc lượt chưa gán) và không được gán cho shipper khác
        IF @VaiTroThucHien = N'Nhân viên giao hàng'
        BEGIN
            IF @MaShipperHienTai IS NOT NULL AND @MaShipperHienTai <> @MaNhanVienThucHien
                THROW 50138, N'Bạn không được phân công xử lý lượt giao nhận này.', 1;
            IF @MaNhanVienShipper IS NOT NULL AND @MaNhanVienShipper <> @MaNhanVienThucHien
                THROW 50138, N'Chỉ Quản lý hoặc Nhân viên tại quầy mới có quyền phân công cho shipper khác.', 1;
            IF @MaShipperHienTai IS NULL
                SET @MaNhanVienShipper = @MaNhanVienThucHien;
        END;

        -- N6: Kiểm tra tính hợp lệ của chuyển trạng thái & loại lượt
        IF @TrangThaiCu = N'Giao thành công' AND @TrangThaiMoi <> N'Giao thành công'
            THROW 50139, N'Không thể chuyển ngược trạng thái của lượt giao đã Giao thành công.', 1;

        IF @LoaiLuotYC = N'Lấy đồ tận nơi'
           AND @TrangThaiMoi IN (N'Chờ giao trả', N'Đang đi giao', N'Giao thành công', N'Giao thất bại/hẹn lại')
            THROW 50139, N'Trạng thái giao trả không áp dụng cho lượt Lấy đồ tận nơi.', 1;

        IF @LoaiLuotYC = N'Giao trả tận nơi'
           AND @TrangThaiMoi IN (N'Chờ lấy đồ', N'Đã lấy đồ')
            THROW 50139, N'Trạng thái lấy đồ không áp dụng cho lượt Giao trả tận nơi.', 1;

        UPDATE dbo.YEUCAUGIAONHAN
        SET TrangThaiGiaoNhan = @TrangThaiMoi,
            ThoiDiemCapNhat   = SYSDATETIME(),
            GhiChu            = COALESCE(@GhiChu, GhiChu),
            MaNhanVien        = COALESCE(@MaNhanVienShipper, MaNhanVien)
        WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Cập nhật trạng thái giao nhận',
            CONCAT(N'YEUCAUGIAONHAN:', @MaYeuCauGiaoNhan),
            CONCAT(N'Trạng thái giao nhận: [', @TrangThaiCu, N'] -> [', @TrangThaiMoi, N']'),
            @MaNhanVienThucHien
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_LichGiaoNhanShipper WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 12b. Quy tiền thu hộ COD từ Shipper vào Ca làm việc đang mở tại quầy (R4)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_QuyTienThuHoVaoCa
    @MaYeuCauGiaoNhan    VARCHAR(20),
    @MaCaLamViec         VARCHAR(20),
    @PhuongThucThanhToan NVARCHAR(30) = N'Tiền mặt',
    @MaNhanVienThucHien  VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        IF @PhuongThucThanhToan NOT IN (N'Tiền mặt', N'Chuyển khoản')
            THROW 50135, N'Phương thức thanh toán không hợp lệ (chỉ chấp nhận Tiền mặt hoặc Chuyển khoản).', 1;

        -- N7: Chuẩn hóa thứ tự khóa CALAMVIEC -> DONGIATSAY -> YEUCAUGIAONHAN chống deadlock
        DECLARE @CaNgay DATE, @CaTrangThai NVARCHAR(30), @CaMaNhanVien VARCHAR(20);
        SELECT
            @CaNgay = NgayLamViec,
            @CaTrangThai = TrangThaiChotCa,
            @CaMaNhanVien = MaNhanVien
        FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE MaCaLamViec = @MaCaLamViec;

        IF @CaTrangThai IS NULL
           OR @CaTrangThai <> N'Đang mở ca'
           OR @CaNgay <> CAST(SYSDATETIME() AS DATE)
            THROW 50132, N'Ca làm việc không mở trong hôm nay hoặc đã chốt ca, không thể quy tiền thu hộ vào ca này.', 1;

        IF @CaMaNhanVien <> @MaNhanVienThucHien
           AND NOT EXISTS (
               SELECT 1
               FROM dbo.NHANVIEN
               WHERE MaNhanVien = @MaNhanVienThucHien
                 AND VaiTro = N'Chủ tiệm'
                 AND TrangThaiLamViec = N'Đang làm việc'
           )
            THROW 50133, N'Chỉ nhân viên trực ca hoặc Chủ tiệm mới được quy tiền thu hộ COD vào ca làm việc này.', 1;

        DECLARE @MaDonGiat VARCHAR(20),
                @LoaiLuot NVARCHAR(30),
                @TrangThaiGN NVARCHAR(40),
                @SoTienThuHo DECIMAL(14, 0),
                @MaShipper VARCHAR(20);

        SELECT @MaDonGiat = MaDonGiat
        FROM dbo.YEUCAUGIAONHAN
        WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;

        IF @MaDonGiat IS NULL
            THROW 50141, N'Không tìm thấy yêu cầu giao nhận cần quy tiền thu hộ.', 1;

        DECLARE @TrangThaiDon NVARCHAR(30), @TrangThaiTT NVARCHAR(30);
        SELECT @TrangThaiDon = TrangThaiDon, @TrangThaiTT = TrangThaiThanhToan
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        IF @TrangThaiTT = N'Đã thanh toán'
            THROW 50130, N'Đơn giặt này đã được thanh toán trước đó. Không thu tiền lần hai!', 1;

        IF @TrangThaiDon = N'Đã hủy'
            THROW 50134, N'Không thể quy tiền thu hộ cho đơn giặt đã bị hủy.', 1;

        -- N3: Chỉ quy COD khi đơn đã sẵn sàng trả hàng
        IF @TrangThaiDon NOT IN (N'Chờ trả hàng', N'Đã trả hàng')
            THROW 50136, N'Chỉ quy COD cho đơn đã ở trạng thái Chờ trả hàng/Đã trả hàng.', 1;

        IF EXISTS (
            SELECT 1 FROM dbo.CHITIETDONGIAT
            WHERE MaDonGiat = @MaDonGiat AND SoLuong <= 0
        )
            THROW 50131, N'Chưa thể quy tiền thu hộ vì còn dịch vụ tính theo Kg chưa cập nhật cân nặng sau giặt.', 1;

        SELECT
            @LoaiLuot = LoaiLuot,
            @TrangThaiGN = TrangThaiGiaoNhan,
            @SoTienThuHo = SoTienThuHo,
            @MaShipper = MaNhanVien
        FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
        WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;

        -- N3: Chỉ quy COD cho lượt Giao trả tận nơi
        IF @LoaiLuot <> N'Giao trả tận nơi'
            THROW 50137, N'Chỉ quy COD cho lượt Giao trả tận nơi đã giao thành công.', 1;

        IF @TrangThaiGN <> N'Giao thành công'
            THROW 50145, N'Chỉ có thể quy tiền thu hộ COD vào ca sau khi shipper đã xác nhận Giao thành công.', 1;

        IF ISNULL(@SoTienThuHo, 0) <= 0
            THROW 50146, N'Yêu cầu giao nhận này không có khoản tiền thu hộ COD cần quy vào ca.', 1;

        DECLARE @TongThanhToan DECIMAL(14, 0) = dbo.fn_TinhTongThanhToan(@MaDonGiat);
        IF @SoTienThuHo <> @TongThanhToan
            THROW 50147, N'Số tiền thu hộ COD trên phiếu giao không khớp với tổng thanh toán hiện tại của đơn giặt.', 1;

        -- 1. Đánh dấu đơn đã thanh toán & gắn vào ca làm việc đang mở
        UPDATE dbo.DONGIATSAY
        SET TrangThaiThanhToan = N'Đã thanh toán',
            PhuongThucThanhToan = @PhuongThucThanhToan,
            ThoiDiemThanhToan = SYSDATETIME(),
            MaCaLamViec = @MaCaLamViec,
            TrangThaiDon = N'Đã trả hàng',
            ThoiDiemTraDo = COALESCE(ThoiDiemTraDo, SYSDATETIME())
        WHERE MaDonGiat = @MaDonGiat;

        -- 2. Đưa SoTienThuHo về 0 sau khi đã bàn giao về két ca & ghi chú rõ ràng
        DECLARE @GhiChuQuyCod NVARCHAR(255) = CONCAT(
            N'Đã quy COD ', FORMAT(@SoTienThuHo, 'N0', 'vi-VN'),
            N'đ (', @PhuongThucThanhToan, N') vào ca ', @MaCaLamViec
        );
        UPDATE dbo.YEUCAUGIAONHAN
        SET SoTienThuHo = 0,
            ThoiDiemCapNhat = SYSDATETIME(),
            GhiChu = LEFT(
                CASE
                    WHEN NULLIF(LTRIM(RTRIM(GhiChu)), N'') IS NOT NULL THEN CONCAT(GhiChu, N' | ', @GhiChuQuyCod)
                    ELSE @GhiChuQuyCod
                END,
                255
            )
        WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;

        -- Đảm bảo các yêu cầu giao khác chưa hoàn thành của cùng đơn cũng về 0
        UPDATE dbo.YEUCAUGIAONHAN
        SET SoTienThuHo = 0,
            ThoiDiemCapNhat = SYSDATETIME()
        WHERE MaDonGiat = @MaDonGiat
          AND MaYeuCauGiaoNhan <> @MaYeuCauGiaoNhan
          AND SoTienThuHo > 0;

        -- 3. Ghi nhật ký thao tác quy tiền COD
        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Quy tiền thu hộ COD vào ca',
            CONCAT(N'YEUCAUGIAONHAN:', @MaYeuCauGiaoNhan),
            CONCAT(
                N'Shipper [', ISNULL(@MaShipper, N'Chưa gán'),
                N'] bàn giao COD ', FORMAT(@SoTienThuHo, 'N0', 'vi-VN'),
                N'đ (', @PhuongThucThanhToan, N') cho đơn [', @MaDonGiat,
                N'] vào ca [', @MaCaLamViec, N']'
            ),
            @MaNhanVienThucHien
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_LichGiaoNhanShipper WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 13. Tạo Phiếu nhập vật tư ở trạng thái Chờ duyệt (kèm chi tiết JSON)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_TaoPhieuNhapVatTu
    @MaPhieuNhap     VARCHAR(20),
    @MaNhaCungCap    VARCHAR(20),
    @ChiTietNhapJson NVARCHAR(MAX),
    @MaNhanVienLap   VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienLap;
        BEGIN TRANSACTION;

        IF ISJSON(@ChiTietNhapJson) = 0
            THROW 50162, N'Danh sách chi tiết nhập vật tư không đúng định dạng JSON.', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNhaCungCap = @MaNhaCungCap)
            THROW 50163, N'Không tìm thấy mã nhà cung cấp.', 1;

        INSERT INTO dbo.PHIEUNHAPVATTU (MaPhieuNhap, ThoiDiemNhap, TrangThaiDuyet, MaNhaCungCap)
        VALUES (@MaPhieuNhap, SYSDATETIME(), N'Chờ duyệt', @MaNhaCungCap);

        INSERT INTO dbo.CHITIETPHIEUNHAP (MaVatTu, MaPhieuNhap, SoLuongNhap, DonGiaNhap)
        SELECT
            j.MaVatTu,
            @MaPhieuNhap,
            j.SoLuongNhap,
            j.DonGiaNhap
        FROM OPENJSON(@ChiTietNhapJson)
        WITH (
            MaVatTu     VARCHAR(20)    '$.MaVatTu',
            SoLuongNhap DECIMAL(10, 2) '$.SoLuongNhap',
            DonGiaNhap  DECIMAL(12, 0) '$.DonGiaNhap'
        ) j;

        IF @@ROWCOUNT = 0
            THROW 50164, N'Phiếu nhập vật tư phải có ít nhất một mặt hàng hợp lệ.', 1;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Lập phiếu nhập vật tư',
            CONCAT(N'PHIEUNHAPVATTU:', @MaPhieuNhap),
            CONCAT(N'Tạo phiếu nhập vật tư chờ duyệt từ nhà cung cấp [', @MaNhaCungCap, N']'),
            @MaNhanVienLap
        );

        COMMIT TRANSACTION;

        SELECT
            pn.MaPhieuNhap,
            pn.ThoiDiemNhap,
            pn.TrangThaiDuyet,
            pn.MaNhaCungCap,
            ncc.TenNhaCungCap,
            COUNT(ct.MaVatTu) AS SoMatHang,
            ISNULL(SUM(ROUND(ct.SoLuongNhap * ct.DonGiaNhap, 0)), 0) AS TongTienNhap
        FROM dbo.PHIEUNHAPVATTU pn
        INNER JOIN dbo.NHACUNGCAP ncc ON pn.MaNhaCungCap = ncc.MaNhaCungCap
        LEFT JOIN dbo.CHITIETPHIEUNHAP ct ON pn.MaPhieuNhap = ct.MaPhieuNhap
        WHERE pn.MaPhieuNhap = @MaPhieuNhap
        GROUP BY pn.MaPhieuNhap, pn.ThoiDiemNhap, pn.TrangThaiDuyet, pn.MaNhaCungCap, ncc.TenNhaCungCap;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 14. Chủ tiệm hủy Phiếu nhập vật tư đang Chờ duyệt
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_HuyPhieuNhapVatTu
    @MaPhieuNhap VARCHAR(20),
    @MaChuTiem   VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaChuTiem
              AND VaiTro = N'Chủ tiệm'
              AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50165, N'Chỉ Chủ tiệm mới có quyền hủy phiếu nhập kho vật tư.', 1;

        UPDATE dbo.PHIEUNHAPVATTU
        SET TrangThaiDuyet = N'Đã hủy'
        WHERE MaPhieuNhap = @MaPhieuNhap
          AND TrangThaiDuyet = N'Chờ duyệt';

        IF @@ROWCOUNT = 0
            THROW 50166, N'Phiếu nhập không tồn tại hoặc đã được xử lý trước đó.', 1;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Hủy phiếu nhập vật tư',
            CONCAT(N'PHIEUNHAPVATTU:', @MaPhieuNhap),
            N'Chủ tiệm đã hủy phiếu nhập vật tư đang chờ duyệt',
            @MaChuTiem
        );

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 15. Ghi nhận xuất dùng vật tư (Trigger tự kiểm tra & trừ tồn kho)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_GhiNhanSuDungVatTu
    @MaLanSuDung     VARCHAR(20) = NULL,
    @MaVatTu         VARCHAR(20),
    @SoLuongXuatDung DECIMAL(10, 2),
    @MaNhanVien      VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien;
        BEGIN TRANSACTION;

        IF @SoLuongXuatDung <= 0
            THROW 50167, N'Số lượng vật tư xuất dùng phải lớn hơn 0.', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.VATTU WHERE MaVatTu = @MaVatTu)
            THROW 50168, N'Không tìm thấy mã vật tư cần xuất dùng.', 1;

        SET @MaLanSuDung = NULLIF(LTRIM(RTRIM(@MaLanSuDung)), '');
        IF @MaLanSuDung IS NULL
            SET @MaLanSuDung = 'SD' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 2);

        INSERT INTO dbo.SUDUNGVATTU (MaLanSuDung, SoLuongXuatDung, MaVatTu, MaNhanVien)
        VALUES (@MaLanSuDung, @SoLuongXuatDung, @MaVatTu, @MaNhanVien);

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Ghi nhận sử dụng vật tư',
            CONCAT(N'SUDUNGVATTU:', @MaLanSuDung),
            CONCAT(N'Xuất dùng vật tư [', @MaVatTu, N'], số lượng: ', @SoLuongXuatDung),
            @MaNhanVien
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_CanhBaoTonKhoVatTu WHERE MaVatTu = @MaVatTu;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 16. Lập hồ sơ sự cố bồi thường (Trigger tự kiểm tra giới hạn <= 10x phí dịch vụ)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_LapHoSoSuCoBoiThuong
    @MaSuCo           VARCHAR(20) = NULL,
    @MaDonGiat        VARCHAR(20),
    @HangMucHuHong    NVARCHAR(200),
    @MoTaNguyenNhan   NVARCHAR(500),
    @MucTienBoiThuong DECIMAL(14, 0),
    @MaNhanVienLap    VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienLap;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY WHERE MaDonGiat = @MaDonGiat)
            THROW 50180, N'Không tìm thấy đơn giặt sấy liên quan đến sự cố.', 1;

        SET @MaSuCo = NULLIF(LTRIM(RTRIM(@MaSuCo)), '');
        IF @MaSuCo IS NULL
            SET @MaSuCo = 'SC' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 2);

        INSERT INTO dbo.SUCOBOITHUONG (
            MaSuCo, HangMucHuHong, MoTaNguyenNhan, MucTienBoiThuong, TrangThaiXuLy, MaDonGiat
        )
        VALUES (
            @MaSuCo, @HangMucHuHong, @MoTaNguyenNhan, @MucTienBoiThuong, N'Chờ duyệt', @MaDonGiat
        );

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Lập hồ sơ sự cố bồi thường',
            CONCAT(N'SUCOBOITHUONG:', @MaSuCo),
            CONCAT(N'Đơn [', @MaDonGiat, N'] - ', @HangMucHuHong, N' | Mức đề xuất: ', FORMAT(@MucTienBoiThuong, 'N0'), N'đ'),
            @MaNhanVienLap
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.SUCOBOITHUONG WHERE MaSuCo = @MaSuCo;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 17. Chủ tiệm phê duyệt / từ chối hồ sơ sự cố bồi thường
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_XuLySuCoBoiThuong
    @MaSuCo           VARCHAR(20),
    @TrangThaiMoi     NVARCHAR(30),
    @MucTienBoiThuong DECIMAL(14, 0) = NULL,
    @MaChuTiem        VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaChuTiem
              AND VaiTro = N'Chủ tiệm'
              AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50181, N'Chỉ Chủ tiệm mới có quyền xử lý hồ sơ sự cố bồi thường.', 1;

        IF @TrangThaiMoi NOT IN (N'Đã đền bù', N'Từ chối')
            THROW 50182, N'Trạng thái xử lý sự cố không hợp lệ (chỉ chấp nhận Đã đền bù hoặc Từ chối).', 1;

        UPDATE dbo.SUCOBOITHUONG
        SET TrangThaiXuLy    = @TrangThaiMoi,
            MucTienBoiThuong = COALESCE(@MucTienBoiThuong, MucTienBoiThuong)
        WHERE MaSuCo = @MaSuCo
          AND TrangThaiXuLy = N'Chờ duyệt';

        IF @@ROWCOUNT = 0
            THROW 50183, N'Không tìm thấy hồ sơ sự cố đang Chờ duyệt.', 1;

        DECLARE @MucTienChot DECIMAL(14, 0);
        SELECT @MucTienChot = MucTienBoiThuong FROM dbo.SUCOBOITHUONG WHERE MaSuCo = @MaSuCo;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Xử lý sự cố bồi thường',
            CONCAT(N'SUCOBOITHUONG:', @MaSuCo),
            CONCAT(N'Kết quả: [', @TrangThaiMoi, N'] | Mức tiền bồi thường: ', FORMAT(@MucTienChot, 'N0'), N'đ'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.SUCOBOITHUONG WHERE MaSuCo = @MaSuCo;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 18a. Quản trị danh mục: Thêm dịch vụ mới (Chủ tiệm)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_ThemDichVuMoi
    @MaDichVu       VARCHAR(20),
    @NhomDichVu     NVARCHAR(30),
    @TenDichVu      NVARCHAR(100),
    @DonViTinh      NVARCHAR(20),
    @DonGiaNiemYet  DECIMAL(12, 0),
    @MucGiaToiThieu DECIMAL(12, 0) = 0,
    @MaChuTiem      VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaChuTiem
              AND VaiTro = N'Chủ tiệm'
              AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50190, N'Chỉ Chủ tiệm mới có quyền thêm dịch vụ mới.', 1;

        INSERT INTO dbo.DICHVU (
            MaDichVu, NhomDichVu, TenDichVu, DonViTinh,
            DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung
        )
        VALUES (
            @MaDichVu, @NhomDichVu, @TenDichVu, @DonViTinh,
            @DonGiaNiemYet, ISNULL(@MucGiaToiThieu, 0), CAST(SYSDATETIME() AS DATE), N'Đang áp dụng'
        );

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Thêm dịch vụ mới',
            CONCAT(N'DICHVU:', @MaDichVu),
            CONCAT(N'Thêm dịch vụ [', @TenDichVu, N'] (', @DonViTinh, N') - Đơn giá: ', FORMAT(@DonGiaNiemYet, 'N0'), N'đ'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.DICHVU WHERE MaDichVu = @MaDichVu;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 18b. Quản trị danh mục: Đổi trạng thái áp dụng dịch vụ (Chủ tiệm)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_DoiTrangThaiDichVu
    @MaDichVu        VARCHAR(20),
    @TrangThaiApDung NVARCHAR(30),
    @MaChuTiem       VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaChuTiem
              AND VaiTro = N'Chủ tiệm'
              AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50192, N'Chỉ Chủ tiệm mới có quyền thay đổi trạng thái áp dụng dịch vụ.', 1;

        UPDATE dbo.DICHVU
        SET TrangThaiApDung = @TrangThaiApDung
        WHERE MaDichVu = @MaDichVu;

        IF @@ROWCOUNT = 0
            THROW 50193, N'Không tìm thấy mã dịch vụ cần cập nhật.', 1;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Đổi trạng thái dịch vụ',
            CONCAT(N'DICHVU:', @MaDichVu),
            CONCAT(N'Chuyển trạng thái áp dụng thành [', @TrangThaiApDung, N']'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.DICHVU WHERE MaDichVu = @MaDichVu;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 18c. Quản trị danh mục: Thêm vật tư tiêu hao mới (Chủ tiệm)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_ThemVatTuMoi
    @MaVatTu        VARCHAR(20),
    @TenVatTu       NVARCHAR(100),
    @DonViTinh      NVARCHAR(30),
    @MucTonToiThieu DECIMAL(10, 2),
    @MaChuTiem      VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaChuTiem
              AND VaiTro = N'Chủ tiệm'
              AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50194, N'Chỉ Chủ tiệm mới có quyền thêm vật tư tiêu hao mới.', 1;

        INSERT INTO dbo.VATTU (MaVatTu, TenVatTu, DonViTinh, SoLuongTon, MucTonToiThieu)
        VALUES (@MaVatTu, @TenVatTu, @DonViTinh, 0, @MucTonToiThieu);

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Thêm vật tư mới',
            CONCAT(N'VATTU:', @MaVatTu),
            CONCAT(N'Thêm vật tư [', @TenVatTu, N'] (', @DonViTinh, N'), mức tồn tối thiểu: ', @MucTonToiThieu),
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_CanhBaoTonKhoVatTu WHERE MaVatTu = @MaVatTu;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 18d. Quản trị danh mục: Thêm nhà cung cấp mới
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_ThemNhaCungCap
    @MaNhaCungCap  VARCHAR(20),
    @TenNhaCungCap NVARCHAR(150),
    @SoDienThoai   VARCHAR(15),
    @DiaChi        NVARCHAR(255) = NULL,
    @GhiChu        NVARCHAR(255) = NULL,
    @MaNhanVien    VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaNhanVien
              AND TrangThaiLamViec = N'Đang làm việc'
              AND VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy')
        )
            THROW 50195, N'Nhân viên không tồn tại hoặc không có quyền thêm nhà cung cấp.', 1;

        INSERT INTO dbo.NHACUNGCAP (MaNhaCungCap, TenNhaCungCap, SoDienThoai, DiaChi, GhiChu)
        VALUES (@MaNhaCungCap, @TenNhaCungCap, @SoDienThoai, @DiaChi, @GhiChu);

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Thêm nhà cung cấp',
            CONCAT(N'NHACUNGCAP:', @MaNhaCungCap),
            CONCAT(N'Thêm nhà cung cấp [', @TenNhaCungCap, N'] - SĐT: ', @SoDienThoai),
            @MaNhanVien
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.NHACUNGCAP WHERE MaNhaCungCap = @MaNhaCungCap;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 18e. Quản trị danh mục: Thêm nhân viên mới (Chủ tiệm)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_ThemNhanVien
    @MaNhanVien  VARCHAR(20),
    @HoTen       NVARCHAR(100),
    @SoDienThoai VARCHAR(15),
    @SoCCCD      VARCHAR(20),
    @TenDangNhap VARCHAR(50),
    @MatKhau     VARCHAR(255),
    @VaiTro      NVARCHAR(30),
    @MaChuTiem   VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaChuTiem
              AND VaiTro = N'Chủ tiệm'
              AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50196, N'Chỉ Chủ tiệm mới có quyền thêm nhân viên mới.', 1;

        INSERT INTO dbo.NHANVIEN (
            MaNhanVien, HoTen, SoDienThoai, SoCCCD,
            TenDangNhap, MatKhau, VaiTro, TrangThaiLamViec
        )
        VALUES (
            @MaNhanVien, @HoTen, @SoDienThoai, @SoCCCD,
            @TenDangNhap, @MatKhau, @VaiTro, N'Đang làm việc'
        );

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Thêm nhân viên mới',
            CONCAT(N'NHANVIEN:', @MaNhanVien),
            CONCAT(N'Tạo tài khoản nhân viên [', @HoTen, N'] - Vai trò: ', @VaiTro),
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT MaNhanVien, HoTen, SoDienThoai, SoCCCD, TenDangNhap, VaiTro, TrangThaiLamViec
        FROM dbo.NHANVIEN
        WHERE MaNhanVien = @MaNhanVien;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 18f. Quản trị danh mục: Đổi trạng thái làm việc nhân viên (Chủ tiệm)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_DoiTrangThaiNhanVien
    @MaNhanVien       VARCHAR(20),
    @TrangThaiLamViec NVARCHAR(30),
    @MaChuTiem        VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaChuTiem
              AND VaiTro = N'Chủ tiệm'
              AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50197, N'Chỉ Chủ tiệm mới có quyền thay đổi trạng thái làm việc của nhân viên.', 1;

        IF @MaNhanVien = @MaChuTiem AND @TrangThaiLamViec = N'Đã nghỉ/Khóa'
            THROW 50198, N'Không thể tự khóa tài khoản Chủ tiệm đang thao tác.', 1;

        UPDATE dbo.NHANVIEN
        SET TrangThaiLamViec = @TrangThaiLamViec
        WHERE MaNhanVien = @MaNhanVien;

        IF @@ROWCOUNT = 0
            THROW 50199, N'Không tìm thấy mã nhân viên cần cập nhật.', 1;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Đổi trạng thái nhân viên',
            CONCAT(N'NHANVIEN:', @MaNhanVien),
            CONCAT(N'Chuyển trạng thái làm việc thành [', @TrangThaiLamViec, N']'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT MaNhanVien, HoTen, SoDienThoai, SoCCCD, TenDangNhap, VaiTro, TrangThaiLamViec
        FROM dbo.NHANVIEN
        WHERE MaNhanVien = @MaNhanVien;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 24. Thêm Khách hàng mới (hỗ trợ khách vãng lai SoDienThoai IS NULL)
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_ThemKhachHang
    @MaKhachHang        VARCHAR(20)     = NULL,
    @HoTen              NVARCHAR(100),
    @SoDienThoai        VARCHAR(15)     = NULL,
    @DiaChi             NVARCHAR(255)   = NULL,
    @GhiChu             NVARCHAR(255)   = NULL,
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        SET @SoDienThoai = NULLIF(LTRIM(RTRIM(@SoDienThoai)), '');
        SET @DiaChi      = NULLIF(LTRIM(RTRIM(@DiaChi)), N'');
        SET @GhiChu      = NULLIF(LTRIM(RTRIM(@GhiChu)), N'');

        IF @SoDienThoai IS NOT NULL AND EXISTS (
            SELECT 1 FROM dbo.KHACHHANG WHERE SoDienThoai = @SoDienThoai
        )
            THROW 50250, N'Số điện thoại này đã tồn tại trên hệ thống khách hàng.', 1;

        IF @MaKhachHang IS NULL OR LTRIM(RTRIM(@MaKhachHang)) = ''
            SET @MaKhachHang = 'KH' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 2);

        INSERT INTO dbo.KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi, GhiChu)
        VALUES (@MaKhachHang, LTRIM(RTRIM(@HoTen)), @SoDienThoai, @DiaChi, @GhiChu);

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Thêm khách hàng mới',
            CONCAT(N'KHACHHANG:', @MaKhachHang),
            CONCAT(N'Thêm khách hàng [', LTRIM(RTRIM(@HoTen)), N'] - SĐT: ', ISNULL(@SoDienThoai, N'Khách vãng lai')),
            @MaNhanVienThucHien
        );

        COMMIT TRANSACTION;

        SELECT kh.*, CAST(0 AS INT) AS SoDonDaGui, CAST(0 AS DECIMAL(14, 0)) AS TongChiTieu
        FROM dbo.KHACHHANG kh
        WHERE kh.MaKhachHang = @MaKhachHang;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ----------------------------------------------------------------------------
-- 25. Cập nhật thông tin Khách hàng
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_CapNhatKhachHang
    @MaKhachHang        VARCHAR(20),
    @HoTen              NVARCHAR(100),
    @SoDienThoai        VARCHAR(15)     = NULL,
    @DiaChi             NVARCHAR(255)   = NULL,
    @GhiChu             NVARCHAR(255)   = NULL,
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.KHACHHANG WHERE MaKhachHang = @MaKhachHang)
            THROW 50251, N'Không tìm thấy mã khách hàng cần cập nhật.', 1;

        SET @SoDienThoai = NULLIF(LTRIM(RTRIM(@SoDienThoai)), '');
        SET @DiaChi      = NULLIF(LTRIM(RTRIM(@DiaChi)), N'');
        SET @GhiChu      = NULLIF(LTRIM(RTRIM(@GhiChu)), N'');

        IF @SoDienThoai IS NOT NULL AND EXISTS (
            SELECT 1 FROM dbo.KHACHHANG WHERE SoDienThoai = @SoDienThoai AND MaKhachHang <> @MaKhachHang
        )
            THROW 50250, N'Số điện thoại này đã tồn tại trên hệ thống khách hàng.', 1;

        UPDATE dbo.KHACHHANG
        SET HoTen       = LTRIM(RTRIM(@HoTen)),
            SoDienThoai = @SoDienThoai,
            DiaChi      = @DiaChi,
            GhiChu      = @GhiChu
        WHERE MaKhachHang = @MaKhachHang;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Cập nhật thông tin khách hàng',
            CONCAT(N'KHACHHANG:', @MaKhachHang),
            CONCAT(N'Cập nhật hồ sơ [', LTRIM(RTRIM(@HoTen)), N'] - SĐT: ', ISNULL(@SoDienThoai, N'Khách vãng lai')),
            @MaNhanVienThucHien
        );

        COMMIT TRANSACTION;

        SELECT kh.*,
               (SELECT COUNT(*) FROM dbo.DONGIATSAY dg WHERE dg.MaKhachHang = kh.MaKhachHang) AS SoDonDaGui
        FROM dbo.KHACHHANG kh
        WHERE kh.MaKhachHang = @MaKhachHang;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

PRINT N'==> [05] Đã tạo thành công toàn bộ bộ Stored Procedures giao dịch và quản trị danh mục.';
GO
