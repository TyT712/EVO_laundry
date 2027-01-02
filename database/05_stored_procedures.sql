-- ============================================================================
-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY (TP. HUẾ)
-- FILE 05: HỆ THỐNG 48 STORED PROCEDURES XỬ LÝ GIAO DỊCH (TRANSACTIONS)
-- Toàn bộ SP đều có SET NOCOUNT ON, SET XACT_ABORT ON, SESSION_CONTEXT & UPDLOCK
-- ============================================================================
USE [EVO_Laundry];
GO

-- V3-05. Tra cứu nhanh đơn, khách hàng và giao nhận tại quầy
CREATE OR ALTER PROCEDURE dbo.sp_TimKiemToanCucPOS
    @TuKhoa NVARCHAR(120),
    @GioiHan INT = 8
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Norm NVARCHAR(400) = dbo.fn_ChuanHoaKhongDau(LTRIM(RTRIM(@TuKhoa)));
    DECLARE @Pattern NVARCHAR(122) = N'%' + @Norm + N'%';
    SET @GioiHan = CASE WHEN @GioiHan < 1 THEN 1 WHEN @GioiHan > 25 THEN 25 ELSE ISNULL(@GioiHan, 8) END;

    DECLARE @MatchedCust TABLE (MaKhachHang VARCHAR(20) PRIMARY KEY);
    INSERT INTO @MatchedCust (MaKhachHang)
    SELECT MaKhachHang
    FROM dbo.KHACHHANG
    WHERE MaKhachHang LIKE @Pattern
       OR ISNULL(SoDienThoai, '') LIKE @Pattern
       OR dbo.fn_ChuanHoaKhongDau(HoTen) LIKE @Pattern
       OR dbo.fn_ChuanHoaKhongDau(DiaChi) LIKE @Pattern;

    ;WITH MatchedOrders AS (
        SELECT TOP (@GioiHan) d.MaDonGiat, d.ThoiDiemTao
        FROM dbo.DONGIATSAY d
        WHERE d.MaDonGiat LIKE @Pattern
           OR d.MaTraCuu LIKE @Pattern
           OR EXISTS (SELECT 1 FROM @MatchedCust mc WHERE mc.MaKhachHang = d.MaKhachHang)
           OR (d.GhiChu IS NOT NULL AND dbo.fn_ChuanHoaKhongDau(d.GhiChu) LIKE @Pattern)
           OR (d.ViTriKeLuuKho IS NOT NULL AND dbo.fn_ChuanHoaKhongDau(d.ViTriKeLuuKho) LIKE @Pattern)
        ORDER BY d.ThoiDiemTao DESC, d.MaDonGiat DESC
    )
    SELECT
        v.MaDonGiat, v.MaTraCuu, v.TenKhachHang, v.SoDienThoaiKhach, v.TrangThaiDon,
        v.TrangThaiThanhToan, v.TongTienThanhToan, v.ViTriKeLuuKho, v.ThoiGianHenTra, v.ConChoCanKg
    FROM MatchedOrders m
    INNER JOIN dbo.vw_DonGiatSay_TongHop v ON v.MaDonGiat = m.MaDonGiat
    ORDER BY m.ThoiDiemTao DESC, m.MaDonGiat DESC;

    SELECT TOP (@GioiHan) kh.MaKhachHang, kh.HoTen, kh.SoDienThoai, kh.DiaChi, kh.DiemTichLuy
    FROM dbo.KHACHHANG kh
    INNER JOIN @MatchedCust mc ON mc.MaKhachHang = kh.MaKhachHang
    ORDER BY kh.HoTen ASC, kh.MaKhachHang ASC;

    SELECT TOP (@GioiHan)
        yc.MaYeuCauGiaoNhan, yc.MaDonGiat, yc.LoaiLuot, yc.TrangThaiGiaoNhan,
        yc.DiaChiLayGiao, yc.SoDienThoaiNhan, yc.ThoiGianHen, nv.HoTen AS TenShipper
    FROM dbo.YEUCAUGIAONHAN yc
    LEFT JOIN dbo.NHANVIEN nv ON nv.MaNhanVien = yc.MaNhanVien
    WHERE yc.MaYeuCauGiaoNhan LIKE @Pattern
       OR yc.MaDonGiat LIKE @Pattern
       OR ISNULL(yc.SoDienThoaiNhan, '') LIKE @Pattern
       OR (yc.DiaChiLayGiao IS NOT NULL AND dbo.fn_ChuanHoaKhongDau(yc.DiaChiLayGiao) LIKE @Pattern)
       OR (yc.GhiChu IS NOT NULL AND dbo.fn_ChuanHoaKhongDau(yc.GhiChu) LIKE @Pattern)
    ORDER BY yc.ThoiGianHen DESC, yc.MaYeuCauGiaoNhan DESC;
END;
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- ============================================================================
-- NHÓM 1: POS ĐƠN GIẶT, KHÁCH HÀNG, KHUYẾN MÃI & ĐỔI ĐIỂM (11 SP)
-- ============================================================================

-- 1. Tiếp nhận khách & lập Đơn giặt sấy B2C (+ giao nhận nguyên tử, idempotent)
-- Quy tắc khách vãng lai: bắt buộc HoTen; không nhập SĐT -> tạo mới KHACHHANG với SoDienThoai = NULL (không tích/đổi điểm)
CREATE OR ALTER PROCEDURE dbo.sp_TiepNhanDonGiat
    @MaDonGiat          VARCHAR(20),
    @HoTenKhach         NVARCHAR(100),
    @SoDienThoaiKhach   VARCHAR(15) = NULL,
    @DiaChiKhach        NVARCHAR(255) = NULL,
    @ThoiGianHenTra     DATETIME2(0),
    @GhiChuDon          NVARCHAR(500) = NULL,
    @MaNhanVienLap      VARCHAR(20),
    @ChiTietDichVuJson  NVARCHAR(MAX),
    @YeuCauGiaoNhanJson NVARCHAR(MAX) = NULL,
    @MaIdempotency      VARCHAR(64) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienLap;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaNhanVienLap
              AND TrangThaiLamViec = N'Đang làm việc'
              AND VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy')
        )
            THROW 50155, N'Nhân viên lập đơn không tồn tại, không có quyền hoặc đã ngừng làm việc.', 1;

        SET @MaDonGiat = NULLIF(LTRIM(RTRIM(@MaDonGiat)), '');
        SET @HoTenKhach = NULLIF(LTRIM(RTRIM(@HoTenKhach)), N'');
        SET @SoDienThoaiKhach = NULLIF(LTRIM(RTRIM(@SoDienThoaiKhach)), '');
        SET @DiaChiKhach = NULLIF(LTRIM(RTRIM(@DiaChiKhach)), N'');
        SET @GhiChuDon = NULLIF(LTRIM(RTRIM(@GhiChuDon)), N'');
        SET @MaIdempotency = NULLIF(LTRIM(RTRIM(@MaIdempotency)), '');

        IF @MaDonGiat IS NULL
            THROW 50100, N'Mã đơn giặt sấy không hợp lệ.', 1;

        IF @HoTenKhach IS NULL
            THROW 50109, N'Họ tên khách hàng là bắt buộc (kể cả khách vãng lai không cung cấp SĐT).', 1;

        -- Idempotency theo MaIdempotency (nếu client gửi lại request trùng khóa)
        IF @MaIdempotency IS NOT NULL
        BEGIN
            DECLARE @DonDaTonTai VARCHAR(20);
            SELECT @DonDaTonTai = MaDonGiat
            FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
            WHERE MaIdempotency = @MaIdempotency;

            IF @DonDaTonTai IS NOT NULL
            BEGIN
                COMMIT TRANSACTION;
                SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @DonDaTonTai;
                RETURN;
            END;
        END;

        IF EXISTS (SELECT 1 FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK) WHERE MaDonGiat = @MaDonGiat)
            THROW 50105, N'Mã đơn giặt sấy đã tồn tại trên hệ thống.', 1;

        IF @ChiTietDichVuJson IS NULL OR ISJSON(@ChiTietDichVuJson) = 0
            THROW 50100, N'Danh sách dịch vụ gửi vào không đúng định dạng JSON.', 1;

        DECLARE @ParsedItems TABLE (
            RowId    INT IDENTITY(1, 1) PRIMARY KEY,
            MaDichVu VARCHAR(20) NULL,
            SoLuong  DECIMAL(10, 2) NULL
        );

        INSERT INTO @ParsedItems (MaDichVu, SoLuong)
        SELECT
            NULLIF(LTRIM(RTRIM(j.MaDichVu)), ''),
            j.SoLuong
        FROM OPENJSON(@ChiTietDichVuJson)
        WITH (
            MaDichVu VARCHAR(20)    '$.MaDichVu',
            SoLuong  DECIMAL(10, 2) '$.SoLuong'
        ) j;

        IF NOT EXISTS (SELECT 1 FROM @ParsedItems)
            THROW 50102, N'Đơn giặt sấy phải có ít nhất một dịch vụ đang áp dụng.', 1;

        IF EXISTS (SELECT 1 FROM @ParsedItems WHERE MaDichVu IS NULL)
            THROW 50104, N'Có dòng dịch vụ bị thiếu mã dịch vụ.', 1;

        IF EXISTS (SELECT MaDichVu FROM @ParsedItems GROUP BY MaDichVu HAVING COUNT(*) > 1)
            THROW 50103, N'Danh sách dịch vụ chứa mã dịch vụ bị trùng lặp trong cùng một đơn.', 1;

        IF EXISTS (SELECT 1 FROM @ParsedItems WHERE SoLuong IS NULL OR SoLuong < 0)
            THROW 50106, N'Số lượng dịch vụ phải lớn hơn hoặc bằng 0.', 1;

        IF EXISTS (
            SELECT 1
            FROM @ParsedItems p
            LEFT JOIN dbo.vw_DichVu dv ON p.MaDichVu = dv.MaDichVu
            WHERE dv.MaDichVu IS NULL OR dv.TrangThaiApDung <> N'Đang áp dụng'
        )
            THROW 50104, N'Có dịch vụ không tồn tại hoặc đã ngừng áp dụng.', 1;

        IF EXISTS (
            SELECT 1
            FROM @ParsedItems p
            INNER JOIN dbo.vw_DichVu dv ON p.MaDichVu = dv.MaDichVu
            WHERE dv.DonViTinh = N'Chiếc'
              AND (p.SoLuong < 1 OR p.SoLuong <> FLOOR(p.SoLuong))
        )
            THROW 50101, N'Dịch vụ tính theo Chiếc (Là hơi) bắt buộc nhập số nguyên dương >= 1 ngay khi nhận đồ.', 1;

        -- Phân tích danh sách lượt giao nhận kèm theo (nếu có)
        DECLARE @ParsedDeliveries TABLE (
            RowId             INT IDENTITY(1, 1) PRIMARY KEY,
            MaYeuCauGiaoNhan  VARCHAR(20) NULL,
            LoaiLuot          NVARCHAR(30) NULL,
            DiaChiLayGiao     NVARCHAR(255) NULL,
            SoDienThoaiNhan   VARCHAR(15) NULL,
            ThoiGianHen       DATETIME2(0) NULL,
            PhiGiaoNhan       DECIMAL(12, 0) NULL,
            MaNhanVienShipper VARCHAR(20) NULL,
            ThuHoTienDon      BIT NOT NULL DEFAULT (0),
            GhiChu            NVARCHAR(255) NULL
        );

        SET @YeuCauGiaoNhanJson = NULLIF(LTRIM(RTRIM(@YeuCauGiaoNhanJson)), N'');
        IF @YeuCauGiaoNhanJson IS NOT NULL
        BEGIN
            IF ISJSON(@YeuCauGiaoNhanJson) = 0
                THROW 50107, N'Danh sách yêu cầu giao nhận không đúng định dạng JSON.', 1;

            INSERT INTO @ParsedDeliveries (
                MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan,
                ThoiGianHen, PhiGiaoNhan, MaNhanVienShipper, ThuHoTienDon, GhiChu
            )
            SELECT
                NULLIF(LTRIM(RTRIM(d.MaYeuCauGiaoNhan)), ''),
                NULLIF(LTRIM(RTRIM(d.LoaiLuot)), N''),
                NULLIF(LTRIM(RTRIM(d.DiaChiLayGiao)), N''),
                NULLIF(LTRIM(RTRIM(d.SoDienThoaiNhan)), ''),
                d.ThoiGianHen,
                ISNULL(d.PhiGiaoNhan, CAST(20000 AS DECIMAL(12, 0))),
                NULLIF(LTRIM(RTRIM(d.MaNhanVienShipper)), ''),
                ISNULL(d.ThuHoTienDon, 0),
                NULLIF(LTRIM(RTRIM(d.GhiChu)), N'')
            FROM OPENJSON(@YeuCauGiaoNhanJson)
            WITH (
                MaYeuCauGiaoNhan  VARCHAR(20)    '$.MaYeuCauGiaoNhan',
                LoaiLuot          NVARCHAR(30)   '$.LoaiLuot',
                DiaChiLayGiao     NVARCHAR(255)  '$.DiaChiLayGiao',
                SoDienThoaiNhan   VARCHAR(15)    '$.SoDienThoaiNhan',
                ThoiGianHen       DATETIME2(0)   '$.ThoiGianHen',
                PhiGiaoNhan       DECIMAL(12, 0) '$.PhiGiaoNhan',
                MaNhanVienShipper VARCHAR(20)    '$.MaNhanVienShipper',
                ThuHoTienDon      BIT            '$.ThuHoTienDon',
                GhiChu            NVARCHAR(255)  '$.GhiChu'
            ) d;

            IF EXISTS (
                SELECT 1 FROM @ParsedDeliveries
                WHERE LoaiLuot IS NULL OR LoaiLuot NOT IN (N'Lấy đồ tận nơi', N'Giao trả tận nơi')
                   OR DiaChiLayGiao IS NULL OR SoDienThoaiNhan IS NULL OR ThoiGianHen IS NULL
                   OR PhiGiaoNhan < 0
            )
                THROW 50107, N'Thông tin yêu cầu giao nhận không hợp lệ.', 1;

            IF EXISTS (SELECT LoaiLuot FROM @ParsedDeliveries GROUP BY LoaiLuot HAVING COUNT(*) > 1)
                THROW 50172, N'Mỗi đơn giặt chỉ được có tối đa 1 lượt Lấy đồ tận nơi và 1 lượt Giao trả tận nơi.', 1;

            IF EXISTS (SELECT 1 FROM @ParsedDeliveries WHERE ThuHoTienDon = 1 AND LoaiLuot <> N'Giao trả tận nơi')
                THROW 50143, N'Chỉ được bật thu hộ COD cho lượt Giao trả tận nơi.', 1;

            IF EXISTS (
                SELECT 1
                FROM @ParsedDeliveries pd
                WHERE pd.MaNhanVienShipper IS NOT NULL
                  AND NOT EXISTS (
                      SELECT 1 FROM dbo.NHANVIEN nv
                      WHERE nv.MaNhanVien = pd.MaNhanVienShipper
                        AND nv.VaiTro = N'Nhân viên giao hàng'
                        AND nv.TrangThaiLamViec = N'Đang làm việc'
                  )
            )
                THROW 50174, N'Shipper được phân công không tồn tại hoặc đã ngừng làm việc.', 1;
        END;

        -- Xử lý hồ sơ khách hàng:
        -- Có SĐT -> tái sử dụng hồ sơ theo SĐT (hoặc tạo mới khách thường).
        -- Không SĐT -> luôn tạo mới 1 hồ sơ khách vãng lai với HoTen bắt buộc & SoDienThoai = NULL.
        DECLARE @MaKhachHang VARCHAR(20) = NULL;
        IF @SoDienThoaiKhach IS NOT NULL
        BEGIN
            SELECT @MaKhachHang = MaKhachHang
            FROM dbo.KHACHHANG WITH (UPDLOCK, HOLDLOCK)
            WHERE SoDienThoai = @SoDienThoaiKhach;
        END;

        IF @MaKhachHang IS NULL
        BEGIN
            SET @MaKhachHang = 'KH' + UPPER(LEFT(REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', ''), 14));
            INSERT INTO dbo.KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi, LoaiKhachHang, DiemTichLuy)
            VALUES (@MaKhachHang, @HoTenKhach, @SoDienThoaiKhach, @DiaChiKhach, N'Cá nhân', 0);
        END;

        DECLARE @Now DATETIME2(0) = SYSDATETIME();
        IF @ThoiGianHenTra < @Now
            SET @ThoiGianHenTra = DATEADD(HOUR, 6, @Now);

        DECLARE @MaTraCuuMoi VARCHAR(32) = UPPER(LEFT(REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', ''), 16));

        INSERT INTO dbo.DONGIATSAY (
            MaDonGiat, ThoiDiemTao, ThoiGianHenTra, TrangThaiDon, TrangThaiThanhToan,
            GhiChu, MaKhachHang, MaNhanVien, MaTraCuu, MaIdempotency
        )
        VALUES (
            @MaDonGiat, @Now, @ThoiGianHenTra, N'Tiếp nhận', N'Chưa thanh toán',
            @GhiChuDon, @MaKhachHang, @MaNhanVienLap, @MaTraCuuMoi, @MaIdempotency
        );

        -- Đóng băng cả DonGiaApDung & MucGiaToiThieuApDung ngay lúc tiếp nhận
        INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung)
        SELECT
            @MaDonGiat,
            dv.MaDichVu,
            p.SoLuong,
            dv.DonGiaNiemYet,
            dv.MucGiaToiThieu
        FROM @ParsedItems p
        INNER JOIN dbo.vw_DichVu dv ON p.MaDichVu = dv.MaDichVu;

        IF EXISTS (SELECT 1 FROM @ParsedDeliveries)
        BEGIN
            UPDATE @ParsedDeliveries
            SET MaYeuCauGiaoNhan = 'GN' + FORMAT(@Now, 'yyMMddHHmmss')
                + RIGHT('0' + CAST(RowId AS VARCHAR(2)), 2)
                + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 2)
            WHERE MaYeuCauGiaoNhan IS NULL;

            INSERT INTO dbo.YEUCAUGIAONHAN (
                MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan,
                ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan,
                ThoiDiemCapNhat, GhiChu, MaDonGiat, MaNhanVien
            )
            SELECT
                pd.MaYeuCauGiaoNhan,
                pd.LoaiLuot,
                pd.DiaChiLayGiao,
                pd.SoDienThoaiNhan,
                pd.ThoiGianHen,
                pd.PhiGiaoNhan,
                CAST(0 AS DECIMAL(14, 0)),
                IIF(pd.MaNhanVienShipper IS NULL, N'Chờ điều phối', N'Đã nhận lượt'),
                @Now,
                pd.GhiChu,
                @MaDonGiat,
                pd.MaNhanVienShipper
            FROM @ParsedDeliveries pd;

            IF EXISTS (SELECT 1 FROM @ParsedDeliveries WHERE ThuHoTienDon = 1)
            BEGIN
                DECLARE @TongCOD DECIMAL(14, 0) = dbo.fn_TinhTongThanhToan(@MaDonGiat);
                UPDATE yc
                SET yc.SoTienThuHo = @TongCOD,
                    yc.ThoiDiemCapNhat = @Now
                FROM dbo.YEUCAUGIAONHAN yc
                INNER JOIN @ParsedDeliveries pd ON yc.MaYeuCauGiaoNhan = pd.MaYeuCauGiaoNhan
                WHERE pd.ThuHoTienDon = 1;
            END;
        END;

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 2. Cập nhật khối lượng cân sau giặt (chỉ áp dụng cho dịch vụ tính theo Kg)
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

        IF @SoLuong IS NULL OR @SoLuong <= 0
            THROW 50110, N'Khối lượng cân sau giặt phải lớn hơn 0.', 1;

        DECLARE @TrangThaiDon NVARCHAR(30), @TrangThaiTT NVARCHAR(30);
        SELECT @TrangThaiDon = TrangThaiDon, @TrangThaiTT = TrangThaiThanhToan
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        IF @TrangThaiTT IS NULL
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        IF @TrangThaiTT = N'Đã thanh toán'
            THROW 50111, N'Không thể sửa khối lượng của đơn giặt đã thanh toán.', 1;

        IF @TrangThaiDon IN (N'Đã hủy', N'Đã trả hàng')
            THROW 50113, N'Không thể sửa khối lượng của đơn giặt đã hủy hoặc đã trả hàng.', 1;

        IF EXISTS (SELECT 1 FROM dbo.CHITIETBANGKEB2B WHERE MaDonGiat = @MaDonGiat)
            THROW 50978, N'Không thể sửa khối lượng của đơn B2B đã chốt bảng kê công nợ.', 1;

        IF EXISTS (
            SELECT 1 FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
            WHERE MaDonGiat = @MaDonGiat
              AND LoaiLuot = N'Giao trả tận nơi'
              AND TrangThaiGiaoNhan = N'Giao thành công'
        )
            THROW 50114, N'Đơn đã được shipper giao thành công, không thể sửa cân nặng làm lệch khoản COD.', 1;

        DECLARE @DonViTinh NVARCHAR(20);
        SELECT @DonViTinh = dv.DonViTinh
        FROM dbo.CHITIETDONGIAT ct
        INNER JOIN dbo.vw_DichVu dv ON ct.MaDichVu = dv.MaDichVu
        WHERE ct.MaDonGiat = @MaDonGiat AND ct.MaDichVu = @MaDichVu;

        IF @DonViTinh IS NULL
            THROW 50112, N'Không tìm thấy dòng dịch vụ tương ứng trong đơn giặt.', 1;

        IF @DonViTinh <> N'Kg'
            THROW 50115, N'Chức năng cập nhật cân nặng sau giặt chỉ áp dụng cho dịch vụ tính theo Kg.', 1;

        UPDATE dbo.CHITIETDONGIAT
        SET SoLuong = @SoLuong
        WHERE MaDonGiat = @MaDonGiat AND MaDichVu = @MaDichVu;

        -- Đảm bảo tổng bồi thường không vượt trần 10x sau khi cập nhật lại cân nặng
        DECLARE @TongBT DECIMAL(14, 0) = (
            SELECT ISNULL(SUM(MucTienBoiThuong), 0)
            FROM dbo.SUCOBOITHUONG WITH (UPDLOCK, HOLDLOCK)
            WHERE MaDonGiat = @MaDonGiat AND TrangThaiXuLy <> N'Từ chối'
        );
        IF @TongBT > (10 * dbo.fn_TinhTongTienDichVu(@MaDonGiat))
            THROW 50116, N'Không thể giảm khối lượng vì sẽ làm tổng tiền bồi thường vượt quá trần 10 lần phí dịch vụ.', 1;

        -- Đồng bộ lại COD cho lượt giao trả chưa hoàn thành
        UPDATE dbo.YEUCAUGIAONHAN
        SET SoTienThuHo = dbo.fn_TinhTongThanhToan(@MaDonGiat),
            ThoiDiemCapNhat = SYSDATETIME()
        WHERE MaDonGiat = @MaDonGiat
          AND LoaiLuot = N'Giao trả tận nơi'
          AND SoTienThuHo > 0
          AND TrangThaiGiaoNhan NOT IN (N'Giao thành công', N'Đã hủy');

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Cập nhật khối lượng sau giặt',
            CONCAT(N'CHITIETDONGIAT:', @MaDonGiat, N'-', @MaDichVu),
            CONCAT(N'Cập nhật khối lượng dịch vụ [', @MaDichVu, N'] = ', @SoLuong, N' Kg'),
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

-- 3. Chuyển đổi trạng thái xử lý Đơn giặt sấy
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

        IF @TrangThaiMoi IS NULL
           OR @TrangThaiMoi NOT IN (N'Tiếp nhận', N'Đang giặt', N'Đang sấy/là', N'Chờ trả hàng', N'Đã trả hàng', N'Đã hủy')
            THROW 50125, N'Trạng thái đơn giặt mới không hợp lệ.', 1;

        DECLARE @TrangThaiCu NVARCHAR(30), @TrangThaiTT NVARCHAR(30), @MaKhuyenMaiCu VARCHAR(20);
        SELECT
            @TrangThaiCu = TrangThaiDon,
            @TrangThaiTT = TrangThaiThanhToan,
            @MaKhuyenMaiCu = MaKhuyenMai
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        IF @TrangThaiCu IS NULL
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        IF EXISTS (SELECT 1 FROM dbo.THANHLYDOTON WHERE MaDonGiat = @MaDonGiat)
            THROW 50127, N'Đơn giặt này đã được xử lý thanh lý đồ tồn, không thể thay đổi trạng thái.', 1;

        IF @TrangThaiCu = @TrangThaiMoi
        BEGIN
            COMMIT TRANSACTION;
            SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat;
            RETURN;
        END;

        IF @TrangThaiCu = N'Đã hủy'
            THROW 50123, N'Đơn giặt đã hủy, không thể chuyển sang trạng thái khác.', 1;

        DECLARE @LaDonB2B BIT = IIF(EXISTS (SELECT 1 FROM dbo.DONGIATB2B WHERE MaDonGiat = @MaDonGiat), 1, 0);
        DECLARE @DaChotBangKe BIT = IIF(EXISTS (SELECT 1 FROM dbo.CHITIETBANGKEB2B WHERE MaDonGiat = @MaDonGiat), 1, 0);

        IF @TrangThaiMoi = N'Đã hủy'
        BEGIN
            IF @TrangThaiTT = N'Đã thanh toán' OR @TrangThaiCu = N'Đã trả hàng' OR @DaChotBangKe = 1
                THROW 50124, N'Không thể hủy đơn giặt đã thanh toán, đã chốt bảng kê B2B hoặc đã trả hàng.', 1;

            IF EXISTS (
                SELECT 1 FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
                WHERE MaDonGiat = @MaDonGiat
                  AND LoaiLuot = N'Giao trả tận nơi'
                  AND TrangThaiGiaoNhan = N'Giao thành công'
            )
                THROW 50126, N'Không thể hủy đơn giặt đã được shipper giao thành công.', 1;
        END
        ELSE
        BEGIN
            IF @TrangThaiCu = N'Đã trả hàng'
                THROW 50125, N'Đơn giặt đã trả hàng, không thể chuyển sang trạng thái khác.', 1;

            DECLARE @StepCu INT = CASE @TrangThaiCu
                WHEN N'Tiếp nhận' THEN 1
                WHEN N'Đang giặt' THEN 2
                WHEN N'Đang sấy/là' THEN 3
                WHEN N'Chờ trả hàng' THEN 4
                ELSE 5
            END;
            DECLARE @StepMoi INT = CASE @TrangThaiMoi
                WHEN N'Tiếp nhận' THEN 1
                WHEN N'Đang giặt' THEN 2
                WHEN N'Đang sấy/là' THEN 3
                WHEN N'Chờ trả hàng' THEN 4
                ELSE 5
            END;

            IF @StepMoi < @StepCu
                THROW 50125, N'Không thể chuyển ngược trạng thái đơn giặt về bước trước đó.', 1;
        END;

        IF @TrangThaiMoi IN (N'Chờ trả hàng', N'Đã trả hàng')
           AND EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT WHERE MaDonGiat = @MaDonGiat AND SoLuong <= 0)
            THROW 50121, N'Vui lòng cập nhật đầy đủ khối lượng cân sau giặt cho tất cả dịch vụ trước khi chờ trả hoặc trả đồ.', 1;

        IF @TrangThaiMoi = N'Đã trả hàng'
           AND @TrangThaiTT <> N'Đã thanh toán'
           AND NOT (@LaDonB2B = 1 AND @TrangThaiTT = N'Ghi nợ B2B')
            THROW 50122, N'Cửa hàng không áp dụng ghi nợ với khách lẻ. Vui lòng thu tiền trước khi trả đồ.', 1;

        UPDATE dbo.DONGIATSAY
        SET TrangThaiDon = @TrangThaiMoi,
            ThoiDiemTraDo = CASE
                WHEN @TrangThaiMoi = N'Đã trả hàng' THEN COALESCE(ThoiDiemTraDo, SYSDATETIME())
                ELSE ThoiDiemTraDo
            END,
            MaKhuyenMai = CASE WHEN @TrangThaiMoi = N'Đã hủy' THEN NULL ELSE MaKhuyenMai END,
            SoTienGiam = CASE WHEN @TrangThaiMoi = N'Đã hủy' THEN 0 ELSE SoTienGiam END
        WHERE MaDonGiat = @MaDonGiat;

        -- Nếu hủy đơn có áp mã khuyến mãi thì hoàn trả lượt sử dụng mã
        IF @TrangThaiMoi = N'Đã hủy' AND @MaKhuyenMaiCu IS NOT NULL
        BEGIN
            UPDATE dbo.KHUYENMAI
            SET DaSuDung = CASE WHEN DaSuDung > 0 THEN DaSuDung - 1 ELSE 0 END
            WHERE MaKhuyenMai = @MaKhuyenMaiCu;
        END;

        IF @TrangThaiMoi = N'Đã hủy'
        BEGIN
            UPDATE dbo.YEUCAUGIAONHAN
            SET SoTienThuHo = 0,
                TrangThaiGiaoNhan = CASE
                    WHEN TrangThaiGiaoNhan IN (N'Chờ điều phối', N'Đã nhận lượt') THEN N'Đã hủy'
                    ELSE TrangThaiGiaoNhan
                END,
                ThoiDiemCapNhat = SYSDATETIME()
            WHERE MaDonGiat = @MaDonGiat;
        END;

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 4. Áp dụng hoặc gỡ Mã khuyến mãi cho đơn B2C (tối đa 1 mã/đơn)
CREATE OR ALTER PROCEDURE dbo.sp_ApDungKhuyenMaiChoDon
    @MaDonGiat          VARCHAR(20),
    @MaCode             VARCHAR(30) = NULL,
    @MaNhanVienThucHien VARCHAR(20),
    @ChiApKhiChuaCoMa   BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        DECLARE @TrangThaiDon NVARCHAR(30), @TrangThaiTT NVARCHAR(30), @ThoiDiemTao DATETIME2(0), @MaKMCu VARCHAR(20);
        SELECT
            @TrangThaiDon = TrangThaiDon,
            @TrangThaiTT = TrangThaiThanhToan,
            @ThoiDiemTao = ThoiDiemTao,
            @MaKMCu = MaKhuyenMai
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        IF @ChiApKhiChuaCoMa = 1
           AND (@TrangThaiDon IS NULL OR @MaKMCu IS NOT NULL
                OR @TrangThaiTT <> N'Chưa thanh toán'
                OR @TrangThaiDon IN (N'Đã hủy', N'Đã trả hàng'))
        BEGIN
            COMMIT TRANSACTION;
            SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE 1 = 0;
            RETURN;
        END;

        IF @TrangThaiDon IS NULL
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        IF @TrangThaiTT = N'Đã thanh toán' OR @TrangThaiDon = N'Đã hủy'
            THROW 50320, N'Không thể áp dụng hoặc gỡ mã khuyến mãi cho đơn đã thanh toán hoặc đã hủy.', 1;

        IF EXISTS (SELECT 1 FROM dbo.DONGIATB2B WHERE MaDonGiat = @MaDonGiat)
            THROW 50306, N'Đơn doanh nghiệp B2B áp dụng chiết khấu hợp đồng, không áp mã khuyến mãi lẻ.', 1;

        SET @MaCode = NULLIF(UPPER(LTRIM(RTRIM(@MaCode))), '');

        -- Trường hợp gỡ mã khuyến mãi hiện tại (@MaCode IS NULL)
        IF @MaCode IS NULL
        BEGIN
            IF @MaKMCu IS NOT NULL
            BEGIN
                UPDATE dbo.DONGIATSAY
                SET MaKhuyenMai = NULL, SoTienGiam = 0
                WHERE MaDonGiat = @MaDonGiat;

                UPDATE dbo.KHUYENMAI
                SET DaSuDung = CASE WHEN DaSuDung > 0 THEN DaSuDung - 1 ELSE 0 END
                WHERE MaKhuyenMai = @MaKMCu;
            END;

            COMMIT TRANSACTION;
            SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat;
            RETURN;
        END;

        IF EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT WHERE MaDonGiat = @MaDonGiat AND SoLuong <= 0)
            THROW 50321, N'Vui lòng cân đầy đủ khối lượng các dòng dịch vụ trước khi áp mã khuyến mãi.', 1;

        DECLARE @MaKM VARCHAR(20), @LoaiGiam NVARCHAR(20), @GiaTriGiam DECIMAL(12, 0), @GiamToiDa DECIMAL(12, 0),
                @DonToiThieu DECIMAL(12, 0), @GioBD TIME(0), @GioKT TIME(0),
                @NgayBD DATE, @NgayKT DATE, @GioiHan INT, @DaSuDung INT, @TrangThaiKM NVARCHAR(30);

        SELECT
            @MaKM = MaKhuyenMai, @LoaiGiam = LoaiGiam, @GiaTriGiam = GiaTriGiam, @GiamToiDa = GiamToiDa,
            @DonToiThieu = DonToiThieu, @GioBD = GioBatDauApDung, @GioKT = GioKetThucApDung,
            @NgayBD = NgayBatDau, @NgayKT = NgayKetThuc, @GioiHan = GioiHanLuot,
            @DaSuDung = DaSuDung, @TrangThaiKM = TrangThai
        FROM dbo.KHUYENMAI WITH (UPDLOCK, HOLDLOCK)
        WHERE MaCode = @MaCode;

        IF @MaKM IS NULL
            THROW 50322, N'Mã khuyến mãi không tồn tại.', 1;

        IF @TrangThaiKM <> N'Đang áp dụng'
            THROW 50323, N'Chương trình khuyến mãi này hiện không còn áp dụng.', 1;

        DECLARE @NgayTao DATE = CAST(@ThoiDiemTao AS DATE);
        DECLARE @GioTao TIME(0) = CAST(@ThoiDiemTao AS TIME(0));

        IF @NgayTao < @NgayBD OR @NgayTao > @NgayKT
            THROW 50324, N'Mã khuyến mãi không nằm trong thời gian hiệu lực.', 1;

        IF @GioBD IS NOT NULL AND (@GioTao < @GioBD OR @GioTao > @GioKT)
            THROW 50325, N'Đơn giặt không nằm trong khung giờ thấp điểm áp dụng mã khuyến mãi.', 1;

        IF @MaKMCu IS NULL OR @MaKMCu <> @MaKM
        BEGIN
            IF @GioiHan IS NOT NULL AND @DaSuDung >= @GioiHan
                THROW 50326, N'Mã khuyến mãi đã hết lượt sử dụng.', 1;
        END;

        DECLARE @TongTienDV DECIMAL(14, 0) = dbo.fn_TinhTongTienDichVu(@MaDonGiat);
        IF @TongTienDV < @DonToiThieu
            THROW 50327, N'Tổng tiền dịch vụ của đơn chưa đạt mức tối thiểu để áp dụng mã khuyến mãi.', 1;

        DECLARE @SoTienGiamMoi DECIMAL(12, 0);
        IF @LoaiGiam = N'Phần trăm'
        BEGIN
            SET @SoTienGiamMoi = CAST(ROUND(@TongTienDV * @GiaTriGiam / 100.0, 0) AS DECIMAL(12, 0));
            IF @GiamToiDa IS NOT NULL AND @SoTienGiamMoi > @GiamToiDa
                SET @SoTienGiamMoi = @GiamToiDa;
        END
        ELSE
        BEGIN
            SET @SoTienGiamMoi = @GiaTriGiam;
        END;

        IF @SoTienGiamMoi > @TongTienDV
            SET @SoTienGiamMoi = CAST(@TongTienDV AS DECIMAL(12, 0));

        -- Hoàn lượt mã cũ nếu đang đổi sang mã khác
        IF @MaKMCu IS NOT NULL AND @MaKMCu <> @MaKM
        BEGIN
            UPDATE dbo.KHUYENMAI
            SET DaSuDung = CASE WHEN DaSuDung > 0 THEN DaSuDung - 1 ELSE 0 END
            WHERE MaKhuyenMai = @MaKMCu;
        END;

        IF @MaKMCu IS NULL OR @MaKMCu <> @MaKM
        BEGIN
            UPDATE dbo.KHUYENMAI
            SET DaSuDung = DaSuDung + 1
            WHERE MaKhuyenMai = @MaKM;
        END;

        UPDATE dbo.DONGIATSAY
        SET MaKhuyenMai = @MaKM,
            SoTienGiam = @SoTienGiamMoi
        WHERE MaDonGiat = @MaDonGiat;

        -- Đồng bộ COD nếu đơn có lượt giao chưa hoàn thành
        UPDATE dbo.YEUCAUGIAONHAN
        SET SoTienThuHo = dbo.fn_TinhTongThanhToan(@MaDonGiat),
            ThoiDiemCapNhat = SYSDATETIME()
        WHERE MaDonGiat = @MaDonGiat
          AND LoaiLuot = N'Giao trả tận nơi'
          AND SoTienThuHo > 0
          AND TrangThaiGiaoNhan NOT IN (N'Giao thành công', N'Đã hủy');

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Áp dụng mã khuyến mãi',
            CONCAT(N'DONGIATSAY:', @MaDonGiat),
            CONCAT(N'Áp mã [', @MaCode, N'], giảm: ', FORMAT(@SoTienGiamMoi, 'N0'), N'đ'),
            @MaNhanVienThucHien
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 5. Thanh toán Đơn giặt B2C (Tiền mặt / Chuyển khoản + Đổi điểm theo yêu cầu + Tích điểm 1.000đ = 1 điểm)
-- Tuyệt đối KHÔNG tự động trừ điểm; chỉ trừ khi truyền @DiemSuDung > 0 (bội số 100).
-- Khách vãng lai (SoDienThoai IS NULL) không được đổi điểm và không được tích điểm.
CREATE OR ALTER PROCEDURE dbo.sp_ThanhToanDonGiat
    @MaDonGiat           VARCHAR(20),
    @PhuongThucThanhToan NVARCHAR(30),
    @MaCaLamViec         VARCHAR(20),
    @MaNhanVienThucHien  VARCHAR(20),
    @DiemSuDung          INT = 0,
    @TraDoNgay           BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        SET @DiemSuDung = ISNULL(@DiemSuDung, 0);
        IF @DiemSuDung < 0 OR @DiemSuDung % 100 <> 0
            THROW 50304, N'Số điểm sử dụng phải là bội số không âm của 100 (100 điểm = 1.000đ).', 1;

        IF @PhuongThucThanhToan NOT IN (N'Tiền mặt', N'Chuyển khoản')
            THROW 50135, N'Phương thức thanh toán đơn lẻ chỉ chấp nhận Tiền mặt hoặc Chuyển khoản.', 1;

        -- Thứ tự khóa chuẩn: CALAMVIEC -> DONGIATSAY -> KHACHHANG -> YEUCAUGIAONHAN
        DECLARE @CaNgay DATE, @CaTrangThai NVARCHAR(30), @CaMaNhanVien VARCHAR(20);
        SELECT
            @CaNgay = NgayLamViec,
            @CaTrangThai = TrangThaiChotCa,
            @CaMaNhanVien = MaNhanVien
        FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE MaCaLamViec = @MaCaLamViec;

        IF @CaTrangThai IS NULL OR @CaTrangThai <> N'Đang mở'
            THROW 50132, N'Ca làm việc không tồn tại hoặc không ở trạng thái Đang mở.', 1;

        IF @CaMaNhanVien <> @MaNhanVienThucHien
           AND NOT EXISTS (
               SELECT 1 FROM dbo.NHANVIEN
               WHERE MaNhanVien = @MaNhanVienThucHien
                 AND VaiTro = N'Chủ tiệm'
                 AND TrangThaiLamViec = N'Đang làm việc'
           )
            THROW 50133, N'Chỉ nhân viên đang trực ca hoặc Chủ tiệm mới được thu tiền vào ca này.', 1;

        DECLARE @DonTrangThai NVARCHAR(30), @DonTrangThaiTT NVARCHAR(30), @DonMaKhach VARCHAR(20), @SoTienGiam DECIMAL(12, 0);
        SELECT
            @DonTrangThai = TrangThaiDon,
            @DonTrangThaiTT = TrangThaiThanhToan,
            @DonMaKhach = MaKhachHang,
            @SoTienGiam = SoTienGiam
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        IF @DonTrangThai IS NULL
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        IF EXISTS (SELECT 1 FROM dbo.DONGIATB2B WHERE MaDonGiat = @MaDonGiat)
            THROW 50335, N'Đơn thuộc hợp đồng B2B được tất toán qua Bảng kê công nợ B2B, không thu lẻ tại quầy.', 1;

        IF EXISTS (SELECT 1 FROM dbo.THANHLYDOTON WHERE MaDonGiat = @MaDonGiat)
            THROW 50127, N'Đơn đã xử lý thanh lý đồ tồn, không thể thanh toán.', 1;

        IF @DonTrangThaiTT = N'Đã thanh toán'
            THROW 50130, N'Đơn giặt này đã được thanh toán trước đó.', 1;

        IF @DonTrangThai = N'Đã hủy'
            THROW 50134, N'Không thể thanh toán đơn giặt đã bị hủy.', 1;

        IF EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT WHERE MaDonGiat = @MaDonGiat AND SoLuong <= 0)
            THROW 50131, N'Chưa thể thanh toán vì còn dòng dịch vụ Kg chưa cân khối lượng sau giặt.', 1;

        IF EXISTS (
            SELECT 1 FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
            WHERE MaDonGiat = @MaDonGiat
              AND TrangThaiGiaoNhan = N'Giao thành công'
              AND SoTienThuHo > 0
        )
            THROW 50148, N'Đơn đã được shipper thu hộ COD. Vui lòng dùng chức năng Quy tiền thu hộ vào ca.', 1;

        -- Khóa hồ sơ khách hàng để kiểm tra & cập nhật điểm tích lũy
        DECLARE @KhSDT VARCHAR(15), @KhLoai NVARCHAR(20), @KhDiemHienTai INT;
        SELECT
            @KhSDT = SoDienThoai,
            @KhLoai = LoaiKhachHang,
            @KhDiemHienTai = DiemTichLuy
        FROM dbo.KHACHHANG WITH (UPDLOCK, HOLDLOCK)
        WHERE MaKhachHang = @DonMaKhach;

        DECLARE @TongTruocDiem DECIMAL(14, 0) =
            dbo.fn_TinhTongTienDichVu(@MaDonGiat) + dbo.fn_TinhTongPhiGiaoNhan(@MaDonGiat) - ISNULL(@SoTienGiam, 0);
        IF @TongTruocDiem < 0 SET @TongTruocDiem = 0;

        IF @DiemSuDung > 0
        BEGIN
            IF @KhSDT IS NULL OR @KhLoai <> N'Cá nhân'
                THROW 50305, N'Khách vãng lai (không có SĐT) hoặc khách B2B không được đổi điểm tích lũy.', 1;

            IF @KhDiemHienTai < @DiemSuDung
                THROW 50302, N'Số điểm tích lũy hiện có của khách hàng không đủ để sử dụng.', 1;

            IF CAST(@DiemSuDung * 10 AS DECIMAL(14, 0)) > @TongTruocDiem
                THROW 50303, N'Số tiền quy đổi từ điểm vượt quá giá trị cần thanh toán của đơn giặt.', 1;
        END;

        DECLARE @TongThucThu DECIMAL(14, 0) = @TongTruocDiem - CAST(@DiemSuDung * 10 AS DECIMAL(14, 0));
        IF @TongThucThu < 0 SET @TongThucThu = 0;

        -- Tính điểm tích lũy mới (chỉ cho khách cá nhân có SĐT: 1.000đ = 1 điểm)
        DECLARE @DiemCongThem INT = 0;
        IF @KhSDT IS NOT NULL AND @KhLoai = N'Cá nhân'
            SET @DiemCongThem = CAST(FLOOR(@TongThucThu / 1000.0) AS INT);

        IF @DiemSuDung > 0 OR @DiemCongThem > 0
        BEGIN
            UPDATE dbo.KHACHHANG
            SET DiemTichLuy = DiemTichLuy - @DiemSuDung + @DiemCongThem
            WHERE MaKhachHang = @DonMaKhach;
        END;

        DECLARE @Now DATETIME2(0) = SYSDATETIME();

        UPDATE dbo.DONGIATSAY
        SET TrangThaiThanhToan = N'Đã thanh toán',
            PhuongThucThanhToan = @PhuongThucThanhToan,
            ThoiDiemThanhToan = @Now,
            MaCaLamViec = @MaCaLamViec,
            DiemSuDung = @DiemSuDung,
            TrangThaiDon = CASE WHEN @TraDoNgay = 1 THEN N'Đã trả hàng' ELSE TrangThaiDon END,
            ThoiDiemTraDo = CASE WHEN @TraDoNgay = 1 THEN COALESCE(ThoiDiemTraDo, @Now) ELSE ThoiDiemTraDo END
        WHERE MaDonGiat = @MaDonGiat;

        -- Ngăn thu tiền 2 lần: xóa COD trên các lượt giao chưa hoàn thành
        UPDATE dbo.YEUCAUGIAONHAN
        SET SoTienThuHo = 0,
            ThoiDiemCapNhat = @Now
        WHERE MaDonGiat = @MaDonGiat
          AND TrangThaiGiaoNhan NOT IN (N'Giao thành công', N'Đã hủy')
          AND SoTienThuHo > 0;

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 6. Tra cứu đơn giặt theo SĐT khách hàng (POS)
CREATE OR ALTER PROCEDURE dbo.sp_TraCuuDonTheoSDT
    @SoDienThoai VARCHAR(15)
AS
BEGIN
    SET NOCOUNT ON;
    SET @SoDienThoai = NULLIF(LTRIM(RTRIM(@SoDienThoai)), '');

    SELECT *
    FROM dbo.vw_DonGiatSay_TongHop
    WHERE SoDienThoaiKhach = @SoDienThoai
    ORDER BY ThoiDiemTao DESC;
END;
GO

-- 7. Tra cứu công khai đơn giặt bằng mã QR MaTraCuu (Customer Portal)
CREATE OR ALTER PROCEDURE dbo.sp_TraCuuDonTheoMaTraCuu
    @MaTraCuu VARCHAR(32)
AS
BEGIN
    SET NOCOUNT ON;
    SET @MaTraCuu = NULLIF(UPPER(LTRIM(RTRIM(@MaTraCuu))), '');

    DECLARE @MaDonGiat VARCHAR(20);
    SELECT TOP (1) @MaDonGiat = MaDonGiat
    FROM dbo.DONGIATSAY
    WHERE MaTraCuu = @MaTraCuu OR MaDonGiat = @MaTraCuu;

    SELECT
        dg.MaDonGiat,
        dg.MaTraCuu,
        dg.ThoiDiemTao,
        dg.ThoiGianHenTra,
        dg.ThoiDiemTraDo,
        dg.TrangThaiDon,
        dg.TrangThaiThanhToan,
        dg.PhuongThucThanhToan,
        dg.TenKhachHang,
        dg.SoDienThoaiKhach,
        dg.DiaChiKhach,
        dg.DiemTichLuyHienTai,
        dg.LaKhachVangLai,
        dg.TongTienDichVu,
        dg.TongPhiGiaoNhan,
        dg.MaCodeKhuyenMai,
        dg.SoTienGiamKhuyenMai,
        dg.DiemSuDung,
        dg.SoTienGiamTuDiem,
        dg.TongTienThanhToan,
        dg.ConChoCanKg,
        dbo.fn_TinhPhiLuuKho(dg.MaDonGiat, CAST(SYSDATETIME() AS DATE)) AS PhiLuuKhoDuKien,
        (
            SELECT MAX(g.DenNgay)
            FROM dbo.GIAHANLUUKHO g
            WHERE g.MaDonGiat = dg.MaDonGiat
              AND g.TrangThaiThanhToan = N'Đã thanh toán'
        ) AS GiaHanDenNgay
    FROM dbo.vw_DonGiatSay_TongHop dg
    WHERE dg.MaDonGiat = @MaDonGiat;

    IF @MaDonGiat IS NULL
        RETURN;

    SELECT MaDichVu, NhomDichVu, TenDichVu, DonViTinh, SoLuong, DonGiaApDung, MucGiaToiThieuApDung, ThanhTien, GhiChuTinhGia
    FROM dbo.vw_ChiTietDonGiat_ThanhTien
    WHERE MaDonGiat = @MaDonGiat;

    SELECT MaDanhGia, SoSao, TheNhanXet, NhanXet, ThoiDiemDanhGia
    FROM dbo.DANHGIADICHVU
    WHERE MaDonGiat = @MaDonGiat;

    SELECT LoaiLuot, ThoiGianHen, PhiGiaoNhan, TrangThaiGiaoNhan, ThoiDiemCapNhat
    FROM dbo.YEUCAUGIAONHAN
    WHERE MaDonGiat = @MaDonGiat
    ORDER BY ThoiDiemCapNhat DESC;

    SELECT MaGiaHan, TuNgay, DenNgay, SoTuanTinhPhi, PhiLuuKho, TrangThaiThanhToan, KenhYeuCau, ThoiDiemTao
    FROM dbo.vw_GiaHanLuuKho
    WHERE MaDonGiat = @MaDonGiat
    ORDER BY ThoiDiemTao DESC;
END;
GO

-- 8. Thêm mới Khách hàng
CREATE OR ALTER PROCEDURE dbo.sp_ThemKhachHang
    @MaKhachHang        VARCHAR(20),
    @HoTen              NVARCHAR(100),
    @SoDienThoai        VARCHAR(15) = NULL,
    @DiaChi             NVARCHAR(255) = NULL,
    @GhiChu             NVARCHAR(255) = NULL,
    @LoaiKhachHang      NVARCHAR(20) = N'Cá nhân',
    @MaSoThue           VARCHAR(20) = NULL,
    @Email              VARCHAR(120) = NULL,
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        SET @HoTen = NULLIF(LTRIM(RTRIM(@HoTen)), N'');
        SET @SoDienThoai = NULLIF(LTRIM(RTRIM(@SoDienThoai)), '');

        IF @HoTen IS NULL
            THROW 50109, N'Họ tên khách hàng không được để trống.', 1;

        IF @SoDienThoai IS NOT NULL AND EXISTS (SELECT 1 FROM dbo.KHACHHANG WHERE SoDienThoai = @SoDienThoai)
            THROW 50190, N'Số điện thoại khách hàng đã tồn tại trên hệ thống.', 1;

        INSERT INTO dbo.KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi, GhiChu, LoaiKhachHang, MaSoThue, Email, DiemTichLuy)
        VALUES (@MaKhachHang, @HoTen, @SoDienThoai, @DiaChi, @GhiChu, ISNULL(@LoaiKhachHang, N'Cá nhân'), @MaSoThue, @Email, 0);

        COMMIT TRANSACTION;
        SELECT * FROM dbo.KHACHHANG WHERE MaKhachHang = @MaKhachHang;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 9. Cập nhật thông tin Khách hàng
CREATE OR ALTER PROCEDURE dbo.sp_CapNhatKhachHang
    @MaKhachHang        VARCHAR(20),
    @HoTen              NVARCHAR(100),
    @SoDienThoai        VARCHAR(15) = NULL,
    @DiaChi             NVARCHAR(255) = NULL,
    @GhiChu             NVARCHAR(255) = NULL,
    @MaSoThue           VARCHAR(20) = NULL,
    @Email              VARCHAR(120) = NULL,
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        SET @HoTen = NULLIF(LTRIM(RTRIM(@HoTen)), N'');
        SET @SoDienThoai = NULLIF(LTRIM(RTRIM(@SoDienThoai)), '');

        IF @HoTen IS NULL
            THROW 50109, N'Họ tên khách hàng không được để trống.', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.KHACHHANG WHERE MaKhachHang = @MaKhachHang)
            THROW 50191, N'Không tìm thấy khách hàng cần cập nhật.', 1;

        IF @SoDienThoai IS NOT NULL
           AND EXISTS (SELECT 1 FROM dbo.KHACHHANG WHERE SoDienThoai = @SoDienThoai AND MaKhachHang <> @MaKhachHang)
            THROW 50190, N'Số điện thoại này đã thuộc về một khách hàng khác.', 1;

        UPDATE dbo.KHACHHANG
        SET HoTen = @HoTen,
            SoDienThoai = @SoDienThoai,
            DiaChi = @DiaChi,
            GhiChu = @GhiChu,
            MaSoThue = @MaSoThue,
            Email = @Email
        WHERE MaKhachHang = @MaKhachHang;

        COMMIT TRANSACTION;
        SELECT * FROM dbo.KHACHHANG WHERE MaKhachHang = @MaKhachHang;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 10. Tạo chương trình / Mã khuyến mãi (Chỉ Chủ tiệm)
CREATE OR ALTER PROCEDURE dbo.sp_TaoKhuyenMai
    @MaKhuyenMai        VARCHAR(20),
    @MaCode             VARCHAR(30),
    @TenChuongTrinh     NVARCHAR(150),
    @LoaiGiam           NVARCHAR(20),
    @GiaTriGiam         DECIMAL(12, 0),
    @GiamToiDa          DECIMAL(12, 0) = NULL,
    @DonToiThieu        DECIMAL(12, 0) = 0,
    @GioBatDauApDung    TIME(0) = NULL,
    @GioKetThucApDung   TIME(0) = NULL,
    @NgayBatDau         DATE,
    @NgayKetThuc        DATE,
    @GioiHanLuot        INT = NULL,
    @MaChuTiem          VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền tạo chương trình khuyến mãi.', 1;

        SET @MaCode = UPPER(LTRIM(RTRIM(@MaCode)));

        INSERT INTO dbo.KHUYENMAI (
            MaKhuyenMai, MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa,
            DonToiThieu, GioBatDauApDung, GioKetThucApDung, NgayBatDau, NgayKetThuc,
            GioiHanLuot, DaSuDung, TrangThai
        )
        VALUES (
            @MaKhuyenMai, @MaCode, @TenChuongTrinh, @LoaiGiam, @GiaTriGiam, @GiamToiDa,
            ISNULL(@DonToiThieu, 0), @GioBatDauApDung, @GioKetThucApDung, @NgayBatDau, @NgayKetThuc,
            @GioiHanLuot, 0, N'Đang áp dụng'
        );

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (N'Tạo khuyến mãi', CONCAT(N'KHUYENMAI:', @MaKhuyenMai), CONCAT(N'Mã [', @MaCode, N'] - ', @TenChuongTrinh), @MaChuTiem);

        COMMIT TRANSACTION;
        SELECT * FROM dbo.KHUYENMAI WHERE MaKhuyenMai = @MaKhuyenMai;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 11. Đổi trạng thái Khuyến mãi (Chỉ Chủ tiệm)
CREATE OR ALTER PROCEDURE dbo.sp_DoiTrangThaiKhuyenMai
    @MaKhuyenMai    VARCHAR(20),
    @TrangThaiMoi   NVARCHAR(30),
    @MaChuTiem      VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền thay đổi trạng thái khuyến mãi.', 1;

        UPDATE dbo.KHUYENMAI
        SET TrangThai = @TrangThaiMoi
        WHERE MaKhuyenMai = @MaKhuyenMai;

        IF @@ROWCOUNT = 0
            THROW 50322, N'Không tìm thấy chương trình khuyến mãi.', 1;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (N'Đổi trạng thái khuyến mãi', CONCAT(N'KHUYENMAI:', @MaKhuyenMai), CONCAT(N'Trạng thái mới: ', @TrangThaiMoi), @MaChuTiem);

        COMMIT TRANSACTION;
        SELECT * FROM dbo.KHUYENMAI WHERE MaKhuyenMai = @MaKhuyenMai;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ============================================================================
-- NHÓM 2: CA LÀM VIỆC, CHẤM CÔNG 3 CA & ĐỐI SOÁT KÉT TIỀN MẶT (6 SP)
-- ============================================================================

-- 12. Mở ca két tiền mặt tại quầy (tự động chấm công vào ca trên CALAMVIEC)
CREATE OR ALTER PROCEDURE dbo.sp_MoCaLamViec
    @MaCaLamViec        VARCHAR(20),
    @MaCa               VARCHAR(10),
    @MaNhanVien         VARCHAR(20),
    @NgayLamViec        DATE = NULL,
    @GhiChu             NVARCHAR(300) = NULL,
    @SoTienDauCa        DECIMAL(14, 0) = NULL,
    @SoTienKetKyVong    DECIMAL(14, 0) = NULL,
    @ChenhLechDauCa     DECIMAL(14, 0) = NULL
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
              AND VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy')
              AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50155, N'Chỉ Chủ tiệm hoặc Nhân viên tại quầy đang làm việc mới được mở ca két.', 1;

        IF @SoTienDauCa IS NOT NULL AND @SoTienDauCa < 0
            THROW 50166, N'Số tiền mặt đầu ca phải lớn hơn hoặc bằng 0.', 1;

        DECLARE @GioBatDau TIME(0);
        SELECT @GioBatDau = GioBatDau FROM dbo.CA WHERE MaCa = @MaCa;
        IF @GioBatDau IS NULL
            THROW 50165, N'Mã khung ca làm việc không tồn tại.', 1;

        IF EXISTS (SELECT 1 FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK) WHERE TrangThaiChotCa = N'Đang mở')
            THROW 50043, N'Đang có một ca làm việc khác ở trạng thái Đang mở. Vui lòng chốt ca cũ trước khi mở ca mới.', 1;

        DECLARE @Now DATETIME2(0) = SYSDATETIME();
        DECLARE @Ngay DATE = ISNULL(@NgayLamViec, CAST(@Now AS DATE));
        DECLARE @MocBatDau DATETIME2(0) = DATETIME2FROMPARTS(
            YEAR(@Ngay), MONTH(@Ngay), DAY(@Ngay),
            DATEPART(HOUR, @GioBatDau), DATEPART(MINUTE, @GioBatDau), 0, 0, 0
        );
        DECLARE @TrangThaiCong NVARCHAR(30) = IIF(DATEDIFF(MINUTE, @MocBatDau, @Now) > 5, N'Đi trễ', N'Đúng giờ');

        DECLARE @MaChamCong VARCHAR(20);
        SELECT @MaChamCong = MaCaLamViec, @TrangThaiCong = TrangThaiCong
        FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE MaNhanVien = @MaNhanVien AND MaCa = @MaCa AND NgayLamViec = @Ngay
          AND TrangThaiChotCa = N'Không giữ két';

        IF @MaChamCong IS NOT NULL
        BEGIN
            SET @MaCaLamViec = @MaChamCong;
            UPDATE dbo.CALAMVIEC
            SET TrangThaiChotCa = N'Đang mở', GhiChu = COALESCE(@GhiChu, GhiChu),
                GioRa = NULL
            WHERE MaCaLamViec = @MaCaLamViec;
        END
        ELSE
        BEGIN
            INSERT INTO dbo.CALAMVIEC (
                MaCaLamViec, NgayLamViec, MaCa, MaNhanVien,
                GioVao, GioRa, TrangThaiCong,
                SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, GhiChu
            )
            VALUES (
                @MaCaLamViec, @Ngay, @MaCa, @MaNhanVien,
                @Now, NULL, @TrangThaiCong,
                0, NULL, NULL, N'Đang mở', @GhiChu
            );

        END;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Mở ca làm việc',
            CONCAT(N'CALAMVIEC:', @MaCaLamViec),
            CONCAT(
                N'Mở ca két [', @MaCa, N'] ngày ', CONVERT(CHAR(10), @Ngay, 120), N', trạng thái công: ', @TrangThaiCong,
                CASE WHEN @SoTienDauCa IS NOT NULL THEN CONCAT(
                    N' | Tiền mặt đầu ca: ', FORMAT(@SoTienDauCa, 'N0'), N'đ',
                    N' | Kỳ vọng két: ', COALESCE(FORMAT(@SoTienKetKyVong, 'N0') + N'đ', N'Chưa cung cấp'),
                    N' | Chênh lệch đầu ca: ', COALESCE(FORMAT(@ChenhLechDauCa, 'N0') + N'đ', N'Chưa cung cấp')
                ) END
            ),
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

-- 13. Chốt và bàn giao ca két tiền mặt (tổng hợp đủ 4 nguồn thu tiền mặt + tự động chấm công ra ca)
CREATE OR ALTER PROCEDURE dbo.sp_ChotVaBanGiaoCa
    @MaCaLamViec        VARCHAR(20),
    @SoTienThucNhan     DECIMAL(14, 0),
    @MaNhanVienThucHien VARCHAR(20),
    @GhiChu             NVARCHAR(300) = NULL,
    @SoTienDauCa        DECIMAL(14, 0) = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        IF @SoTienThucNhan IS NULL OR @SoTienThucNhan < 0
            THROW 50162, N'Số tiền thực kiểm đếm trong két phải lớn hơn hoặc bằng 0.', 1;

        IF @SoTienDauCa IS NULL OR @SoTienDauCa < 0 SET @SoTienDauCa = 0;

        DECLARE @TrangThaiCu NVARCHAR(30), @CaNV VARCHAR(20);
        SELECT @TrangThaiCu = TrangThaiChotCa, @CaNV = MaNhanVien
        FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE MaCaLamViec = @MaCaLamViec;

        IF @TrangThaiCu IS NULL
            THROW 50161, N'Không tìm thấy ca làm việc.', 1;

        IF @TrangThaiCu <> N'Đang mở'
            THROW 50163, N'Chỉ có thể chốt ca đang ở trạng thái Đang mở.', 1;

        IF @CaNV <> @MaNhanVienThucHien
           AND NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaNhanVienThucHien AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50133, N'Chỉ nhân viên trực ca hoặc Chủ tiệm mới được chốt ca này.', 1;

        DECLARE @DoanhThuTM DECIMAL(14, 0) = 0;
        SELECT @DoanhThuTM = ISNULL(DoanhThuTienMatTinhToan, 0)
        FROM dbo.vw_DoiSoatCaLamViec
        WHERE MaCaLamViec = @MaCaLamViec;

        DECLARE @SoTienTheoSo DECIMAL(14, 0) = @SoTienDauCa + @DoanhThuTM;
        DECLARE @Now DATETIME2(0) = SYSDATETIME();

        UPDATE dbo.CALAMVIEC
        SET SoTienTheoSo = @SoTienTheoSo,
            SoTienThucNhan = @SoTienThucNhan,
            GioRa = @Now,
            ThoiGianBanGiao = @Now,
            TrangThaiChotCa = N'Đã chốt ca',
            GhiChu = COALESCE(@GhiChu, GhiChu)
        WHERE MaCaLamViec = @MaCaLamViec;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Chốt ca bàn giao két',
            CONCAT(N'CALAMVIEC:', @MaCaLamViec),
            CONCAT(
                N'Đầu ca: ', FORMAT(@SoTienDauCa, 'N0'), N'đ',
                N' | Thu TM trong ca: ', FORMAT(@DoanhThuTM, 'N0'), N'đ',
                N' | Kỳ vọng cuối ca: ', FORMAT(@SoTienTheoSo, 'N0'), N'đ',
                N' | Thực đếm: ', FORMAT(@SoTienThucNhan, 'N0'), N'đ',
                N' | Chênh lệch: ', FORMAT(@SoTienThucNhan - @SoTienTheoSo, 'N0'), N'đ'
            ),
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

-- 14. Chủ tiệm đối soát & khóa sổ ca làm việc
CREATE OR ALTER PROCEDURE dbo.sp_DoiSoatCaChuTiem
    @MaCaLamViec    VARCHAR(20),
    @MaChuTiem      VARCHAR(20),
    @GhiChu         NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền đối soát khóa sổ ca làm việc.', 1;

        DECLARE @TrangThai NVARCHAR(30);
        SELECT @TrangThai = TrangThaiChotCa
        FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE MaCaLamViec = @MaCaLamViec;

        IF @TrangThai IS NULL
            THROW 50161, N'Không tìm thấy ca làm việc.', 1;

        IF @TrangThai <> N'Đã chốt ca'
            THROW 50164, N'Chỉ có thể đối soát ca đang ở trạng thái Đã chốt ca.', 1;

        UPDATE dbo.CALAMVIEC
        SET TrangThaiChotCa = N'Đã đối soát',
            GhiChu = COALESCE(@GhiChu, GhiChu)
        WHERE MaCaLamViec = @MaCaLamViec;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (N'Đối soát ca làm việc', CONCAT(N'CALAMVIEC:', @MaCaLamViec), ISNULL(@GhiChu, N'Chủ tiệm xác nhận đối soát khóa sổ ca'), @MaChuTiem);

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = @MaCaLamViec;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 15. Chủ tiệm mở lại ca đã chốt (chưa đối soát) khi chưa có ca khác đang mở
CREATE OR ALTER PROCEDURE dbo.sp_MoLaiCaChuTiem
    @MaCaLamViec    VARCHAR(20),
    @MaChuTiem      VARCHAR(20),
    @LyDo           NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        EXEC sys.sp_set_session_context @key = N'AllowReopenShift', @value = 1;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền mở lại ca đã chốt.', 1;

        IF EXISTS (SELECT 1 FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK) WHERE TrangThaiChotCa = N'Đang mở')
            THROW 50043, N'Hiện đang có một ca khác mở. Vui lòng chốt ca hiện tại trước khi mở lại ca cũ.', 1;

        DECLARE @TrangThai NVARCHAR(30);
        SELECT @TrangThai = TrangThaiChotCa
        FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE MaCaLamViec = @MaCaLamViec;

        IF @TrangThai <> N'Đã chốt ca'
            THROW 50164, N'Chỉ được mở lại ca đang ở trạng thái Đã chốt ca (chưa đối soát).', 1;

        UPDATE dbo.CALAMVIEC
        SET TrangThaiChotCa = N'Đang mở',
            GioRa = NULL,
            SoTienThucNhan = NULL,
            ThoiGianBanGiao = NULL,
            GhiChu = COALESCE(@LyDo, GhiChu)
        WHERE MaCaLamViec = @MaCaLamViec;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (N'Mở lại ca đã chốt', CONCAT(N'CALAMVIEC:', @MaCaLamViec), ISNULL(@LyDo, N'Chủ tiệm mở lại ca'), @MaChuTiem);

        COMMIT TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'AllowReopenShift', @value = 0;
        SELECT * FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = @MaCaLamViec;
    END TRY
    BEGIN CATCH
        EXEC sys.sp_set_session_context @key = N'AllowReopenShift', @value = 0;
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- Chủ tiệm cập nhật két tiền mặt qua nhật ký thao tác
CREATE OR ALTER PROCEDURE dbo.sp_CapNhatKetTienMat
    @LoaiThaoTac    NVARCHAR(30),
    @SoTien         DECIMAL(14, 0),
    @SoDuTruoc      DECIMAL(14, 0),
    @SoDuSau        DECIMAL(14, 0),
    @LyDo           NVARCHAR(300),
    @MaChuTiem      VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN WITH (HOLDLOCK)
            WHERE MaNhanVien = @MaChuTiem
              AND VaiTro = N'Chủ tiệm'
              AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền cập nhật két tiền mặt.', 1;

        IF @LoaiThaoTac IS NULL OR @LoaiThaoTac NOT IN (N'Nạp két', N'Rút két', N'Điều chỉnh')
            THROW 50167, N'Loại thao tác két tiền mặt không hợp lệ.', 1;

        IF @SoTien IS NULL OR @SoDuTruoc IS NULL OR @SoDuSau IS NULL
           OR @SoTien < 0 OR @SoDuTruoc < 0 OR @SoDuSau < 0
            THROW 50168, N'Số tiền và số dư két tiền mặt phải lớn hơn hoặc bằng 0.', 1;

        IF @LyDo IS NULL OR LEN(LTRIM(RTRIM(@LyDo))) = 0
            THROW 50169, N'Vui lòng nhập lý do cập nhật két tiền mặt.', 1;

        DECLARE @ChiTietJson NVARCHAR(MAX) = (
            SELECT @LoaiThaoTac AS loai,
                   @SoTien AS soTien,
                   @SoDuTruoc AS soDuTruoc,
                   @SoDuSau AS soDuSau,
                   LTRIM(RTRIM(@LyDo)) AS lyDo
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
        );

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (N'Cập nhật két tiền mặt', N'KET_TIEN_MAT', @ChiTietJson, @MaChuTiem);

        DECLARE @NewId BIGINT = SCOPE_IDENTITY();
        COMMIT TRANSACTION;

        SELECT nk.*, nv.HoTen AS TenChuTiem
        FROM dbo.NHATKYTHAOTAC nk
        INNER JOIN dbo.NHANVIEN nv ON nk.MaNhanVien = nv.MaNhanVien
        WHERE nk.MaNhatKy = @NewId;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 16. Chấm công vào ca cho Shipper hoặc nhân viên quầy phụ ca (TrangThaiChotCa = N'Không giữ két')
CREATE OR ALTER PROCEDURE dbo.sp_ChamCongVaoCa
    @MaCaLamViec    VARCHAR(20),
    @MaCa           VARCHAR(10),
    @MaNhanVien     VARCHAR(20),
    @NgayLamViec    DATE = NULL,
    @GhiChu         NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaNhanVien AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50155, N'Nhân viên không tồn tại hoặc đã ngừng làm việc.', 1;

        DECLARE @GioBatDau TIME(0);
        SELECT @GioBatDau = GioBatDau FROM dbo.CA WHERE MaCa = @MaCa;
        IF @GioBatDau IS NULL
            THROW 50165, N'Mã khung ca làm việc không tồn tại.', 1;

        DECLARE @Now DATETIME2(0) = SYSDATETIME();
        DECLARE @Ngay DATE = ISNULL(@NgayLamViec, CAST(@Now AS DATE));

        IF EXISTS (
            SELECT 1 FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
            WHERE MaNhanVien = @MaNhanVien AND MaCa = @MaCa AND NgayLamViec = @Ngay
        )
            THROW 50360, N'Nhân viên đã chấm công hoặc mở ca cho khung ca này trong ngày hôm nay rồi.', 1;

        DECLARE @MocBatDau DATETIME2(0) = DATETIME2FROMPARTS(
            YEAR(@Ngay), MONTH(@Ngay), DAY(@Ngay),
            DATEPART(HOUR, @GioBatDau), DATEPART(MINUTE, @GioBatDau), 0, 0, 0
        );
        DECLARE @TrangThaiCong NVARCHAR(30) = IIF(DATEDIFF(MINUTE, @MocBatDau, @Now) > 5, N'Đi trễ', N'Đúng giờ');

        INSERT INTO dbo.CALAMVIEC (
            MaCaLamViec, NgayLamViec, MaCa, MaNhanVien,
            GioVao, GioRa, TrangThaiCong,
            SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, GhiChu
        )
        VALUES (
            @MaCaLamViec, @Ngay, @MaCa, @MaNhanVien,
            @Now, NULL, @TrangThaiCong,
            0, NULL, NULL, N'Không giữ két', @GhiChu
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_ChamCongCa WHERE MaCaLamViec = @MaCaLamViec;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 17. Chấm công ra ca cho Shipper hoặc nhân viên quầy phụ ca (Không giữ két)
CREATE OR ALTER PROCEDURE dbo.sp_ChamCongRaCa
    @MaCaLamViec        VARCHAR(20),
    @MaNhanVienThucHien VARCHAR(20),
    @GhiChu             NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        DECLARE @NV VARCHAR(20), @TrangThaiCa NVARCHAR(30), @GioRaCu DATETIME2(0),
                @Ngay DATE, @MaCa VARCHAR(10), @TrangThaiCongCu NVARCHAR(30);
        SELECT
            @NV = MaNhanVien,
            @TrangThaiCa = TrangThaiChotCa,
            @GioRaCu = GioRa,
            @Ngay = NgayLamViec,
            @MaCa = MaCa,
            @TrangThaiCongCu = TrangThaiCong
        FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE MaCaLamViec = @MaCaLamViec;

        IF @NV IS NULL
            THROW 50161, N'Không tìm thấy bản ghi chấm công ca làm việc.', 1;

        IF @TrangThaiCa <> N'Không giữ két'
            THROW 50361, N'Ca giữ két tiền mặt cần được kết thúc bằng chức năng Chốt và bàn giao ca.', 1;

        IF @NV <> @MaNhanVienThucHien
           AND NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaNhanVienThucHien AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50362, N'Chỉ chính nhân viên hoặc Chủ tiệm mới được chấm công ra ca.', 1;

        IF @GioRaCu IS NOT NULL
            THROW 50363, N'Ca làm việc này đã được chấm công ra ca trước đó.', 1;

        DECLARE @GioKT TIME(0);
        SELECT @GioKT = GioKetThuc FROM dbo.CA WHERE MaCa = @MaCa;
        DECLARE @Now DATETIME2(0) = SYSDATETIME();
        DECLARE @MocKT DATETIME2(0) = DATETIME2FROMPARTS(
            YEAR(@Ngay), MONTH(@Ngay), DAY(@Ngay),
            DATEPART(HOUR, @GioKT), DATEPART(MINUTE, @GioKT), 0, 0, 0
        );

        DECLARE @TrangThaiCongMoi NVARCHAR(30) = CASE
            WHEN @TrangThaiCongCu = N'Đúng giờ' AND DATEDIFF(MINUTE, @Now, @MocKT) > 15 THEN N'Về sớm'
            ELSE @TrangThaiCongCu
        END;

        UPDATE dbo.CALAMVIEC
        SET GioRa = @Now,
            TrangThaiCong = @TrangThaiCongMoi,
            GhiChu = COALESCE(@GhiChu, GhiChu)
        WHERE MaCaLamViec = @MaCaLamViec;

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_ChamCongCa WHERE MaCaLamViec = @MaCaLamViec;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ============================================================================
-- NHÓM 3: GIAO NHẬN TẬN NƠI & QUY TIỀN THU HỘ COD (3 SP)
-- ============================================================================

-- 18. Tạo yêu cầu giao nhận tận nơi (mặc định 20.000đ/lượt, chống thu tiền 2 lần)
CREATE OR ALTER PROCEDURE dbo.sp_TaoYeuCauGiaoNhan
    @MaYeuCauGiaoNhan   VARCHAR(20),
    @MaDonGiat          VARCHAR(20),
    @LoaiLuot           NVARCHAR(30),
    @DiaChiLayGiao      NVARCHAR(255),
    @SoDienThoaiNhan    VARCHAR(15),
    @ThoiGianHen        DATETIME2(0),
    @PhiGiaoNhan        DECIMAL(12, 0) = 20000,
    @MaNhanVienShipper  VARCHAR(20) = NULL,
    @ThuHoTienDon       BIT = 0,
    @GhiChu             NVARCHAR(255) = NULL,
    @MaNhanVienThucHien VARCHAR(20),
    @TraKetQua BIT = 1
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

        IF @TrangThaiDon IS NULL
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        IF @TrangThaiDon = N'Đã hủy' OR EXISTS (SELECT 1 FROM dbo.THANHLYDOTON WHERE MaDonGiat = @MaDonGiat)
            THROW 50141, N'Không thể tạo yêu cầu giao nhận cho đơn đã hủy.', 1;

        IF @LoaiLuot NOT IN (N'Lấy đồ tận nơi', N'Giao trả tận nơi')
            THROW 50107, N'Loại lượt giao nhận không hợp lệ.', 1;

        IF EXISTS (
            SELECT 1 FROM dbo.YEUCAUGIAONHAN
            WHERE MaDonGiat = @MaDonGiat AND LoaiLuot = @LoaiLuot AND TrangThaiGiaoNhan NOT IN (N'Đã hủy', N'Giao thất bại')
        )
            THROW 50172, N'Đơn giặt đã có lượt giao nhận hoạt động thuộc loại này.', 1;

        IF @ThuHoTienDon = 1 AND @LoaiLuot <> N'Giao trả tận nơi'
            THROW 50143, N'Chỉ lượt Giao trả tận nơi mới được bật thu hộ COD.', 1;

        IF @MaNhanVienShipper IS NOT NULL
           AND NOT EXISTS (
               SELECT 1 FROM dbo.NHANVIEN
               WHERE MaNhanVien = @MaNhanVienShipper
                 AND VaiTro = N'Nhân viên giao hàng'
                 AND TrangThaiLamViec = N'Đang làm việc'
           )
            THROW 50174, N'Shipper phân công không hợp lệ.', 1;

        INSERT INTO dbo.YEUCAUGIAONHAN (
            MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan,
            ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan,
            ThoiDiemCapNhat, GhiChu, MaDonGiat, MaNhanVien
        )
        VALUES (
            @MaYeuCauGiaoNhan, @LoaiLuot, @DiaChiLayGiao, @SoDienThoaiNhan,
            @ThoiGianHen, ISNULL(@PhiGiaoNhan, 20000), 0,
            IIF(@MaNhanVienShipper IS NULL, N'Chờ điều phối', N'Đã nhận lượt'),
            SYSDATETIME(), @GhiChu, @MaDonGiat, @MaNhanVienShipper
        );

        -- Chỉ gán COD nếu đơn chưa thanh toán và không phải ghi nợ B2B
        IF @ThuHoTienDon = 1 AND @TrangThaiTT = N'Chưa thanh toán'
        BEGIN
            UPDATE dbo.YEUCAUGIAONHAN
            SET SoTienThuHo = dbo.fn_TinhTongThanhToan(@MaDonGiat)
            WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;
        END;

        COMMIT TRANSACTION;
        IF @TraKetQua = 1 SELECT * FROM dbo.vw_LichGiaoNhanShipper WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 19. Cập nhật trạng thái Giao nhận tận nơi (Shipper chỉ cập nhật lượt của chính mình)
CREATE OR ALTER PROCEDURE dbo.sp_CapNhatTrangThaiGiaoNhan
    @MaYeuCauGiaoNhan   VARCHAR(20),
    @TrangThaiMoi       NVARCHAR(40),
    @MaNhanVienThucHien VARCHAR(20),
    @MaShipperPhanCong  VARCHAR(20) = NULL,
    @GhiChu             NVARCHAR(255) = NULL,
    @SoTuiNhan INT = NULL,
    @GhiChuBanGiao NVARCHAR(255) = NULL,
    @LyDoThatBai NVARCHAR(255) = NULL,
    @ThoiGianHenLaiDeXuat DATETIME2(0) = NULL,
    @XacNhanDaThuCOD BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        DECLARE @VaiTroNV NVARCHAR(30);
        SELECT @VaiTroNV = VaiTro
        FROM dbo.NHANVIEN
        WHERE MaNhanVien = @MaNhanVienThucHien AND TrangThaiLamViec = N'Đang làm việc';

        IF @VaiTroNV IS NULL
            THROW 50155, N'Nhân viên thực hiện không hợp lệ hoặc đã ngừng làm việc.', 1;

        DECLARE @ShipperHienTai VARCHAR(20), @TrangThaiCu NVARCHAR(40), @MaDonGiat VARCHAR(20), @LoaiLuot NVARCHAR(30);
        SELECT @MaDonGiat = MaDonGiat FROM dbo.YEUCAUGIAONHAN WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;
        DECLARE @TTDon NVARCHAR(30), @TTThanhToan NVARCHAR(30), @COD DECIMAL(14,0);
        SELECT @TTDon = TrangThaiDon, @TTThanhToan = TrangThaiThanhToan
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK) WHERE MaDonGiat = @MaDonGiat;

        SELECT
            @COD = SoTienThuHo,
            @ShipperHienTai = MaNhanVien,
            @TrangThaiCu = TrangThaiGiaoNhan,
            @MaDonGiat = MaDonGiat,
            @LoaiLuot = LoaiLuot
        FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
        WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;

        IF @TrangThaiCu IS NULL
            THROW 50170, N'Không tìm thấy yêu cầu giao nhận.', 1;

        IF @VaiTroNV = N'Nhân viên giao hàng' AND ISNULL(@ShipperHienTai, '') <> @MaNhanVienThucHien
            THROW 50171, N'Shipper chỉ được cập nhật trạng thái cho lượt giao nhận được phân công cho chính mình.', 1;

        IF @MaShipperPhanCong IS NOT NULL AND (
            @VaiTroNV = N'Nhân viên giao hàng' OR @TrangThaiCu NOT IN (N'Chờ điều phối', N'Đã nhận lượt')
            OR NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaShipperPhanCong
                AND VaiTro = N'Nhân viên giao hàng' AND TrangThaiLamViec = N'Đang làm việc'))
            THROW 50174, N'Không thể phân công Shipper cho lượt này.', 1;

        DECLARE @ShipperMoi VARCHAR(20) = COALESCE(@MaShipperPhanCong, @ShipperHienTai);
        IF @TrangThaiMoi IS NULL OR @TTDon = N'Đã hủy'
           OR EXISTS (SELECT 1 FROM dbo.THANHLYDOTON WHERE MaDonGiat = @MaDonGiat)
           OR NOT (
            (@TrangThaiCu = N'Chờ điều phối' AND @TrangThaiMoi = N'Đã nhận lượt' AND @ShipperMoi IS NOT NULL)
            OR (@TrangThaiCu = N'Đã nhận lượt' AND @TrangThaiMoi = N'Đang thực hiện')
            OR (@TrangThaiCu = N'Đang thực hiện' AND @TrangThaiMoi = N'Đã lấy đồ' AND @LoaiLuot = N'Lấy đồ tận nơi')
            OR (@TrangThaiCu = N'Đã lấy đồ' AND @TrangThaiMoi = N'Giao thành công')
            OR (@TrangThaiCu = N'Đang thực hiện' AND @TrangThaiMoi = N'Giao thành công' AND @LoaiLuot = N'Giao trả tận nơi')
            OR (@TrangThaiCu IN (N'Đã nhận lượt', N'Đang thực hiện') AND @TrangThaiMoi = N'Giao thất bại')
            OR (@TrangThaiCu IN (N'Chờ điều phối', N'Đã nhận lượt', N'Đang thực hiện')
                AND @TrangThaiMoi = N'Đã hủy' AND @VaiTroNV <> N'Nhân viên giao hàng')
        )
            THROW 50173, N'Chuyển trạng thái giao nhận không hợp lệ.', 1;

        IF @TrangThaiMoi = N'Đã lấy đồ' AND (@SoTuiNhan IS NULL OR @SoTuiNhan < 1)
            THROW 50107, N'Cần nhập số túi đã lấy.', 1;

        IF @TrangThaiMoi = N'Giao thất bại' AND NULLIF(TRIM(@LyDoThatBai), N'') IS NULL
            THROW 50107, N'Cần nhập lý do giao thất bại.', 1;

        IF @TrangThaiMoi = N'Giao thành công' AND @LoaiLuot = N'Giao trả tận nơi'
        BEGIN
            IF @TTDon NOT IN (N'Chờ trả hàng', N'Đã trả hàng')
                THROW 50173, N'Đơn chưa sẵn sàng giao trả.', 1;
            IF @COD > 0 AND ISNULL(@XacNhanDaThuCOD, 0) <> 1
                THROW 50107, N'Cần xác nhận đã thu đủ tiền COD.', 1;
            IF @TTThanhToan = N'Chưa thanh toán' AND @COD = 0
                THROW 50173, N'Đơn chưa thanh toán và lượt giao chưa có COD.', 1;
        END;

        DECLARE @Now DATETIME2(0) = SYSDATETIME();

        UPDATE dbo.YEUCAUGIAONHAN
        SET TrangThaiGiaoNhan = @TrangThaiMoi,
            MaNhanVien = @ShipperMoi,
            ThoiDiemCapNhat = @Now,
            GhiChu = COALESCE(@GhiChu, GhiChu),
            SoTuiNhan = CASE WHEN @TrangThaiMoi = N'Đã lấy đồ' THEN @SoTuiNhan ELSE SoTuiNhan END,
            GhiChuBanGiao = COALESCE(@GhiChuBanGiao, GhiChuBanGiao),
            LyDoThatBai = CASE WHEN @TrangThaiMoi = N'Giao thất bại' THEN @LyDoThatBai END,
            ThoiGianHenLaiDeXuat = CASE WHEN @TrangThaiMoi = N'Giao thất bại' THEN @ThoiGianHenLaiDeXuat END,
            ThoiDiemLayDo = CASE WHEN @TrangThaiMoi = N'Đã lấy đồ' THEN @Now ELSE ThoiDiemLayDo END,
            ThoiDiemBanGiaoQuay = CASE WHEN @TrangThaiMoi = N'Giao thành công'
                AND @LoaiLuot = N'Lấy đồ tận nơi' THEN @Now ELSE ThoiDiemBanGiaoQuay END,
            SoTienThuHo = CASE WHEN @TrangThaiMoi = N'Đã hủy' THEN 0 ELSE SoTienThuHo END
        WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;

        -- Nếu giao trả thành công cho đơn đã thanh toán hoặc ghi nợ B2B -> tự chuyển đơn sang Đã trả hàng
        IF @TrangThaiMoi = N'Giao thành công' AND @LoaiLuot = N'Giao trả tận nơi'
        BEGIN
            UPDATE dbo.DONGIATSAY
            SET TrangThaiDon = N'Đã trả hàng',
                ThoiDiemTraDo = COALESCE(ThoiDiemTraDo, @Now)
            WHERE MaDonGiat = @MaDonGiat
              AND TrangThaiThanhToan IN (N'Đã thanh toán', N'Ghi nợ B2B')
              AND TrangThaiDon <> N'Đã trả hàng';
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

-- 20. Quy tiền thu hộ COD từ Shipper vào Ca két tiền mặt đang mở
CREATE OR ALTER PROCEDURE dbo.sp_QuyTienThuHoVaoCa
    @MaYeuCauGiaoNhan   VARCHAR(20),
    @MaCaLamViec        VARCHAR(20),
    @MaNhanVienThucHien VARCHAR(20),
    @TraKetQua BIT = 1
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
            WHERE MaCaLamViec = @MaCaLamViec AND TrangThaiChotCa = N'Đang mở'
        )
            THROW 50132, N'Ca làm việc nhận tiền COD phải ở trạng thái Đang mở.', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaNhanVienThucHien
            AND TrangThaiLamViec = N'Đang làm việc' AND (VaiTro = N'Chủ tiệm'
                OR (VaiTro = N'Nhân viên tại quầy' AND EXISTS (SELECT 1 FROM dbo.CALAMVIEC
                    WHERE MaCaLamViec = @MaCaLamViec AND MaNhanVien = @MaNhanVienThucHien))))
            THROW 50133, N'Không có quyền thu tiền vào ca này.', 1;

        DECLARE @MaDonGiat VARCHAR(20), @TrangThaiGN NVARCHAR(40), @SoTienThuHo DECIMAL(14, 0);
        SELECT @MaDonGiat = MaDonGiat FROM dbo.YEUCAUGIAONHAN WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;
        DECLARE @TrangThaiTT NVARCHAR(30), @MaKhach VARCHAR(20);
        SELECT @TrangThaiTT = TrangThaiThanhToan, @MaKhach = MaKhachHang
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK) WHERE MaDonGiat = @MaDonGiat;

        SELECT @MaDonGiat = MaDonGiat, @TrangThaiGN = TrangThaiGiaoNhan, @SoTienThuHo = SoTienThuHo
        FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
        WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;

        IF @MaDonGiat IS NULL
            THROW 50170, N'Không tìm thấy yêu cầu giao nhận.', 1;

        IF @TrangThaiGN <> N'Giao thành công' OR ISNULL(@SoTienThuHo, 0) <= 0
            THROW 50175, N'Chỉ quy tiền thu hộ cho lượt đã Giao thành công và có số tiền COD > 0.', 1;

        IF @TrangThaiTT = N'Đã thanh toán'
            THROW 50130, N'Đơn giặt này đã được quy tiền / thanh toán trước đó.', 1;

        DECLARE @TongThu DECIMAL(14, 0) = dbo.fn_TinhTongThanhToan(@MaDonGiat);
        IF @TongThu <> @SoTienThuHo
            THROW 50175, N'Tiền phải thu đã thay đổi so với số tiền Shipper thu.', 1;
        DECLARE @Now DATETIME2(0) = SYSDATETIME();

        UPDATE dbo.YEUCAUGIAONHAN
        SET MaCaThuHoiCOD = @MaCaLamViec, ThoiDiemThuHoiCOD = @Now
        WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan AND MaCaThuHoiCOD IS NULL;
        IF @@ROWCOUNT = 0 THROW 50130, N'Lượt COD đã thu hồi.', 1;

        -- Tích điểm nếu khách cá nhân có SĐT (khách vãng lai không tích điểm)
        UPDATE dbo.KHACHHANG
        SET DiemTichLuy = DiemTichLuy + CAST(FLOOR(@TongThu / 1000.0) AS INT)
        WHERE MaKhachHang = @MaKhach
          AND LoaiKhachHang = N'Cá nhân'
          AND SoDienThoai IS NOT NULL;

        UPDATE dbo.DONGIATSAY
        SET TrangThaiThanhToan = N'Đã thanh toán',
            PhuongThucThanhToan = N'Tiền mặt',
            ThoiDiemThanhToan = @Now,
            MaCaLamViec = @MaCaLamViec,
            TrangThaiDon = N'Đã trả hàng',
            ThoiDiemTraDo = COALESCE(ThoiDiemTraDo, @Now)
        WHERE MaDonGiat = @MaDonGiat;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Quy tiền thu hộ COD vào ca',
            CONCAT(N'YEUCAUGIAONHAN:', @MaYeuCauGiaoNhan),
            CONCAT(N'Quy COD đơn ', @MaDonGiat, N' vào ca ', @MaCaLamViec, N', số tiền: ', FORMAT(@TongThu, 'N0'), N'đ'),
            @MaNhanVienThucHien
        );

        COMMIT TRANSACTION;
        IF @TraKetQua = 1 SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ============================================================================
-- NHÓM 4: SỰ CỐ BỒI THƯỜNG & KHO VẬT TƯ TIÊU HAO (8 SP)
-- ============================================================================

-- 21. Lập hồ sơ Sự cố bồi thường (NV quầy / Chủ tiệm -> Chờ duyệt)
CREATE OR ALTER PROCEDURE dbo.sp_LapHoSoSuCoBoiThuong
    @MaSuCo             VARCHAR(20),
    @MaDonGiat          VARCHAR(20),
    @HangMucHuHong      NVARCHAR(200),
    @MoTaNguyenNhan     NVARCHAR(500),
    @MucTienBoiThuong   DECIMAL(14, 0),
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        INSERT INTO dbo.SUCOBOITHUONG (
            MaSuCo, HangMucHuHong, MoTaNguyenNhan, MucTienBoiThuong,
            ThoiDiemGhiNhan, TrangThaiXuLy, MaDonGiat
        )
        VALUES (
            @MaSuCo, @HangMucHuHong, @MoTaNguyenNhan, @MucTienBoiThuong,
            SYSDATETIME(), N'Chờ duyệt', @MaDonGiat
        );

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Lập hồ sơ sự cố bồi thường',
            CONCAT(N'SUCOBOITHUONG:', @MaSuCo),
            CONCAT(N'Đơn ', @MaDonGiat, N' - Đề xuất bồi thường: ', FORMAT(@MucTienBoiThuong, 'N0'), N'đ'),
            @MaNhanVienThucHien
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

-- 22. Chủ tiệm duyệt / chi trả / từ chối hồ sơ Sự cố bồi thường
CREATE OR ALTER PROCEDURE dbo.sp_XuLySuCoBoiThuong
    @MaSuCo             VARCHAR(20),
    @TrangThaiMoi       NVARCHAR(30),
    @MucTienDieuChinh   DECIMAL(14, 0) = NULL,
    @MaChuTiem          VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền duyệt hoặc xử lý sự cố bồi thường.', 1;

        IF @TrangThaiMoi NOT IN (N'Đã duyệt', N'Đã bồi thường', N'Từ chối')
            THROW 50180, N'Trạng thái xử lý sự cố không hợp lệ.', 1;

        UPDATE dbo.SUCOBOITHUONG
        SET TrangThaiXuLy = @TrangThaiMoi,
            MucTienBoiThuong = COALESCE(@MucTienDieuChinh, MucTienBoiThuong)
        WHERE MaSuCo = @MaSuCo;

        IF @@ROWCOUNT = 0
            THROW 50181, N'Không tìm thấy hồ sơ sự cố bồi thường.', 1;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Xử lý sự cố bồi thường',
            CONCAT(N'SUCOBOITHUONG:', @MaSuCo),
            CONCAT(N'Chuyển trạng thái -> [', @TrangThaiMoi, N']'),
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

-- 23. Lập Phiếu nhập vật tư (Chờ duyệt)
CREATE OR ALTER PROCEDURE dbo.sp_TaoPhieuNhapVatTu
    @MaPhieuNhap        VARCHAR(20),
    @MaNhaCungCap       VARCHAR(20),
    @ChiTietNhapJson    NVARCHAR(MAX),
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        IF @ChiTietNhapJson IS NULL OR ISJSON(@ChiTietNhapJson) = 0
            THROW 50185, N'Danh sách chi tiết nhập vật tư không đúng định dạng JSON.', 1;

        INSERT INTO dbo.PHIEUNHAPVATTU (MaPhieuNhap, ThoiDiemNhap, TrangThaiDuyet, MaNhaCungCap)
        VALUES (@MaPhieuNhap, SYSDATETIME(), N'Chờ duyệt', @MaNhaCungCap);

        INSERT INTO dbo.CHITIETPHIEUNHAP (MaVatTu, MaPhieuNhap, SoLuongNhap, DonGiaNhap)
        SELECT j.MaVatTu, @MaPhieuNhap, j.SoLuongNhap, j.DonGiaNhap
        FROM OPENJSON(@ChiTietNhapJson)
        WITH (
            MaVatTu     VARCHAR(20)    '$.MaVatTu',
            SoLuongNhap DECIMAL(10, 2) '$.SoLuongNhap',
            DonGiaNhap  DECIMAL(12, 0) '$.DonGiaNhap'
        ) j;

        IF @@ROWCOUNT = 0
            THROW 50011, N'Phiếu nhập vật tư phải có ít nhất 1 mặt hàng.', 1;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (N'Lập phiếu nhập vật tư', CONCAT(N'PHIEUNHAPVATTU:', @MaPhieuNhap), CONCAT(N'Nhà cung cấp: ', @MaNhaCungCap), @MaNhanVienThucHien);

        COMMIT TRANSACTION;
        SELECT * FROM dbo.PHIEUNHAPVATTU WHERE MaPhieuNhap = @MaPhieuNhap;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 24. Chủ tiệm duyệt Phiếu nhập vật tư (Trigger tự động cộng VATTU.SoLuongTon)
CREATE OR ALTER PROCEDURE dbo.sp_DuyetPhieuNhapVatTu
    @MaPhieuNhap VARCHAR(20),
    @MaChuTiem   VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền duyệt phiếu nhập kho vật tư.', 1;

        DECLARE @TrangThai NVARCHAR(30);
        SELECT @TrangThai = TrangThaiDuyet
        FROM dbo.PHIEUNHAPVATTU WITH (UPDLOCK, HOLDLOCK)
        WHERE MaPhieuNhap = @MaPhieuNhap;

        IF @TrangThai IS NULL
            THROW 50186, N'Không tìm thấy phiếu nhập vật tư.', 1;

        IF @TrangThai <> N'Chờ duyệt'
            THROW 50187, N'Chỉ có thể duyệt phiếu nhập đang ở trạng thái Chờ duyệt.', 1;

        UPDATE dbo.PHIEUNHAPVATTU
        SET TrangThaiDuyet = N'Đã duyệt'
        WHERE MaPhieuNhap = @MaPhieuNhap;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (N'Duyệt phiếu nhập vật tư', CONCAT(N'PHIEUNHAPVATTU:', @MaPhieuNhap), N'Đã duyệt và cộng tồn kho vật tư', @MaChuTiem);

        COMMIT TRANSACTION;
        SELECT * FROM dbo.PHIEUNHAPVATTU WHERE MaPhieuNhap = @MaPhieuNhap;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 25. Chủ tiệm hủy Phiếu nhập vật tư (chỉ khi Chờ duyệt)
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

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền hủy phiếu nhập vật tư.', 1;

        UPDATE dbo.PHIEUNHAPVATTU
        SET TrangThaiDuyet = N'Đã hủy'
        WHERE MaPhieuNhap = @MaPhieuNhap AND TrangThaiDuyet = N'Chờ duyệt';

        IF @@ROWCOUNT = 0
            THROW 50187, N'Không tìm thấy phiếu nhập hoặc phiếu không còn ở trạng thái Chờ duyệt.', 1;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (N'Hủy phiếu nhập vật tư', CONCAT(N'PHIEUNHAPVATTU:', @MaPhieuNhap), N'Chủ tiệm hủy phiếu nhập chờ duyệt', @MaChuTiem);

        COMMIT TRANSACTION;
        SELECT * FROM dbo.PHIEUNHAPVATTU WHERE MaPhieuNhap = @MaPhieuNhap;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 26. Ghi nhận xuất dùng vật tư tiêu hao (Trigger tự kiểm tra & trừ tồn kho có khóa)
CREATE OR ALTER PROCEDURE dbo.sp_GhiNhanSuDungVatTu
    @MaLanSuDung        VARCHAR(20),
    @MaVatTu            VARCHAR(20),
    @SoLuongXuatDung    DECIMAL(10, 2),
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        INSERT INTO dbo.SUDUNGVATTU (MaLanSuDung, SoLuongXuatDung, ThoiDiemCapNhat, MaVatTu, MaNhanVien)
        VALUES (@MaLanSuDung, @SoLuongXuatDung, SYSDATETIME(), @MaVatTu, @MaNhanVienThucHien);

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_CanhBaoTonKhoVatTu WHERE MaVatTu = @MaVatTu;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 27. Thêm vật tư mới (Chỉ Chủ tiệm)
CREATE OR ALTER PROCEDURE dbo.sp_ThemVatTuMoi
    @MaVatTu        VARCHAR(20),
    @TenVatTu       NVARCHAR(100),
    @DonViTinh      NVARCHAR(30),
    @SoLuongTon     DECIMAL(10, 2) = 0,
    @MucTonToiThieu DECIMAL(10, 2) = 5,
    @MaChuTiem      VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền thêm danh mục vật tư mới.', 1;

        INSERT INTO dbo.VATTU (MaVatTu, TenVatTu, DonViTinh, SoLuongTon, MucTonToiThieu)
        VALUES (@MaVatTu, @TenVatTu, @DonViTinh, ISNULL(@SoLuongTon, 0), ISNULL(@MucTonToiThieu, 0));

        COMMIT TRANSACTION;
        SELECT * FROM dbo.VATTU WHERE MaVatTu = @MaVatTu;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 28. Thêm nhà cung cấp mới
CREATE OR ALTER PROCEDURE dbo.sp_ThemNhaCungCap
    @MaNhaCungCap       VARCHAR(20),
    @TenNhaCungCap      NVARCHAR(150),
    @SoDienThoai        VARCHAR(15),
    @DiaChi             NVARCHAR(255) = NULL,
    @GhiChu             NVARCHAR(255) = NULL,
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        INSERT INTO dbo.NHACUNGCAP (MaNhaCungCap, TenNhaCungCap, SoDienThoai, DiaChi, GhiChu)
        VALUES (@MaNhaCungCap, @TenNhaCungCap, @SoDienThoai, @DiaChi, @GhiChu);

        COMMIT TRANSACTION;
        SELECT * FROM dbo.NHACUNGCAP WHERE MaNhaCungCap = @MaNhaCungCap;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ============================================================================
-- NHÓM 5: QUẢN TRỊ DANH MỤC DỊCH VỤ & NHÂN SỰ (5 SP)
-- ============================================================================

-- 29. Thêm dịch vụ mới (Chỉ Chủ tiệm)
CREATE OR ALTER PROCEDURE dbo.sp_ThemDichVuMoi
    @MaDichVu       VARCHAR(20),
    @NhomDichVu     NVARCHAR(30),
    @TenDichVu      NVARCHAR(100),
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

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền thêm dịch vụ mới.', 1;

        INSERT INTO dbo.DICHVU (MaDichVu, NhomDichVu, TenDichVu, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung)
        VALUES (@MaDichVu, @NhomDichVu, @TenDichVu, @DonGiaNiemYet, ISNULL(@MucGiaToiThieu, 0), CAST(SYSDATETIME() AS DATE), N'Đang áp dụng');

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (N'Thêm dịch vụ mới', CONCAT(N'DICHVU:', @MaDichVu), CONCAT(@TenDichVu, N' - Giá: ', FORMAT(@DonGiaNiemYet, 'N0'), N'đ'), @MaChuTiem);

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_DichVu WHERE MaDichVu = @MaDichVu;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 30. Cập nhật bảng giá dịch vụ (Chỉ Chủ tiệm — không làm đổi tiền đơn cũ nhờ snapshot)
CREATE OR ALTER PROCEDURE dbo.sp_CapNhatBangGiaDichVu
    @MaDichVu           VARCHAR(20),
    @DonGiaNiemYetMoi   DECIMAL(12, 0),
    @MucGiaToiThieuMoi  DECIMAL(12, 0) = NULL,
    @MaChuTiem          VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền điều chỉnh bảng giá dịch vụ.', 1;

        DECLARE @GiaCu DECIMAL(12, 0), @SanCu DECIMAL(12, 0);
        SELECT @GiaCu = DonGiaNiemYet, @SanCu = MucGiaToiThieu
        FROM dbo.DICHVU WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDichVu = @MaDichVu;

        IF @GiaCu IS NULL
            THROW 50104, N'Không tìm thấy dịch vụ cần cập nhật giá.', 1;

        UPDATE dbo.DICHVU
        SET DonGiaNiemYet = @DonGiaNiemYetMoi,
            MucGiaToiThieu = COALESCE(@MucGiaToiThieuMoi, MucGiaToiThieu),
            NgayHieuLuc = CAST(SYSDATETIME() AS DATE)
        WHERE MaDichVu = @MaDichVu;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Cập nhật bảng giá',
            CONCAT(N'DICHVU:', @MaDichVu),
            CONCAT(N'Giá: ', FORMAT(@GiaCu, 'N0'), N'đ -> ', FORMAT(@DonGiaNiemYetMoi, 'N0'), N'đ | Giá sàn: ', FORMAT(@SanCu, 'N0'), N'đ -> ', FORMAT(COALESCE(@MucGiaToiThieuMoi, @SanCu), 'N0'), N'đ'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_DichVu WHERE MaDichVu = @MaDichVu;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 31. Đổi trạng thái áp dụng dịch vụ (Chỉ Chủ tiệm)
CREATE OR ALTER PROCEDURE dbo.sp_DoiTrangThaiDichVu
    @MaDichVu       VARCHAR(20),
    @TrangThaiMoi   NVARCHAR(30),
    @MaChuTiem      VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền ngừng/kích hoạt dịch vụ.', 1;

        UPDATE dbo.DICHVU SET TrangThaiApDung = @TrangThaiMoi WHERE MaDichVu = @MaDichVu;
        IF @@ROWCOUNT = 0 THROW 50104, N'Không tìm thấy dịch vụ.', 1;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (N'Đổi trạng thái dịch vụ', CONCAT(N'DICHVU:', @MaDichVu), CONCAT(N'Trạng thái: ', @TrangThaiMoi), @MaChuTiem);

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_DichVu WHERE MaDichVu = @MaDichVu;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 32. Thêm Nhân viên kèm cấu hình lương 4 tham số (Chỉ Chủ tiệm)
CREATE OR ALTER PROCEDURE dbo.sp_ThemNhanVien
    @MaNhanVien         VARCHAR(20),
    @HoTen              NVARCHAR(100),
    @SoDienThoai        VARCHAR(15),
    @SoCCCD             VARCHAR(20),
    @TenDangNhap        VARCHAR(50),
    @MatKhau            VARCHAR(255),
    @VaiTro             NVARCHAR(30),
    @LuongCoBan         DECIMAL(14, 0) = NULL,
    @DonGiaMoiCa        DECIMAL(12, 0) = NULL,
    @TyLeHoaHongDon     DECIMAL(5, 2) = NULL,
    @HoaHongMoiLuotShip DECIMAL(12, 0) = NULL,
    @MaChuTiem          VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền thêm nhân viên.', 1;

        -- Áp mặc định cấu hình lương theo vai trò nếu không truyền tường minh
        DECLARE @LCB DECIMAL(14, 0) = COALESCE(@LuongCoBan, CASE @VaiTro WHEN N'Nhân viên tại quầy' THEN 1500000 WHEN N'Nhân viên giao hàng' THEN 1000000 ELSE 0 END);
        DECLARE @DGMC DECIMAL(12, 0) = COALESCE(@DonGiaMoiCa, CASE @VaiTro WHEN N'Nhân viên tại quầy' THEN 150000 WHEN N'Nhân viên giao hàng' THEN 100000 ELSE 0 END);
        DECLARE @TLHH DECIMAL(5, 2) = COALESCE(@TyLeHoaHongDon, CASE @VaiTro WHEN N'Nhân viên tại quầy' THEN 1.00 ELSE 0.00 END);
        DECLARE @HHSHIP DECIMAL(12, 0) = COALESCE(@HoaHongMoiLuotShip, CASE @VaiTro WHEN N'Nhân viên giao hàng' THEN 8000 ELSE 0 END);

        INSERT INTO dbo.NHANVIEN (
            MaNhanVien, HoTen, SoDienThoai, SoCCCD, TenDangNhap, MatKhau,
            VaiTro, TrangThaiLamViec, LuongCoBan, DonGiaMoiCa, TyLeHoaHongDon, HoaHongMoiLuotShip
        )
        VALUES (
            @MaNhanVien, @HoTen, @SoDienThoai, @SoCCCD, @TenDangNhap, @MatKhau,
            @VaiTro, N'Đang làm việc', @LCB, @DGMC, @TLHH, @HHSHIP
        );

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (N'Thêm nhân viên', CONCAT(N'NHANVIEN:', @MaNhanVien), CONCAT(@HoTen, N' (', @VaiTro, N')'), @MaChuTiem);

        COMMIT TRANSACTION;
        SELECT MaNhanVien, HoTen, SoDienThoai, SoCCCD, TenDangNhap, VaiTro, TrangThaiLamViec,
               LuongCoBan, DonGiaMoiCa, TyLeHoaHongDon, HoaHongMoiLuotShip
        FROM dbo.NHANVIEN WHERE MaNhanVien = @MaNhanVien;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 33. Đổi trạng thái làm việc của Nhân viên (Chỉ Chủ tiệm)
CREATE OR ALTER PROCEDURE dbo.sp_DoiTrangThaiNhanVien
    @MaNhanVien     VARCHAR(20),
    @TrangThaiMoi   NVARCHAR(30),
    @MaChuTiem      VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền thay đổi trạng thái nhân viên.', 1;

        IF @MaNhanVien = @MaChuTiem AND @TrangThaiMoi <> N'Đang làm việc'
            THROW 50156, N'Không thể tự khóa hoặc cho nghỉ tài khoản Chủ tiệm đang thao tác.', 1;

        UPDATE dbo.NHANVIEN SET TrangThaiLamViec = @TrangThaiMoi WHERE MaNhanVien = @MaNhanVien;
        IF @@ROWCOUNT = 0 THROW 50155, N'Không tìm thấy nhân viên.', 1;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (N'Đổi trạng thái nhân viên', CONCAT(N'NHANVIEN:', @MaNhanVien), CONCAT(N'Trạng thái mới: ', @TrangThaiMoi), @MaChuTiem);

        COMMIT TRANSACTION;
        SELECT MaNhanVien, HoTen, VaiTro, TrangThaiLamViec FROM dbo.NHANVIEN WHERE MaNhanVien = @MaNhanVien;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ============================================================================
-- NHÓM 6: ĐỒ TỒN QUÁ HẠN 3 LỚP, GIA HẠN LƯU KHO & THANH LÝ 1 BƯỚC (3 SP)
-- ============================================================================

-- 34. Ghi nhận lần liên hệ nhắc khách có đồ tồn quá hạn vào NHATKYTHAOTAC (HanhDong = N'LIEN_HE_QUA_HAN')
CREATE OR ALTER PROCEDURE dbo.sp_GhiNhanLienHeQuaHan
    @MaDonGiat          VARCHAR(20),
    @KenhLienHe         NVARCHAR(30),
    @KetQuaLienHe       NVARCHAR(100),
    @GhiChu             NVARCHAR(500) = NULL,
    @MaNhanVienThucHien VARCHAR(20),
    @ThoiDiemLienHe     DATETIME2(0) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.DONGIATSAY
            WHERE MaDonGiat = @MaDonGiat
              AND ThoiDiemTraDo IS NULL
              AND TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy')
        )
            THROW 50270, N'Chỉ ghi nhận liên hệ quá hạn cho đơn tồn chưa trả hàng và chưa hủy.', 1;

        INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            ISNULL(@ThoiDiemLienHe, SYSDATETIME()),
            N'LIEN_HE_QUA_HAN',
            @MaDonGiat,
            CONCAT(N'Kênh: ', @KenhLienHe, N' | Kết quả: ', @KetQuaLienHe,
                   CASE WHEN @GhiChu IS NOT NULL THEN CONCAT(N' | Ghi chú: ', @GhiChu) ELSE N'' END),
            @MaNhanVienThucHien
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_CanhBaoDoTonQuaHan WHERE MaDonGiat = @MaDonGiat;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 35. Lập & thu phí Gia hạn lưu kho (5.000đ/tuần sau mốc 30 ngày miễn phí)
CREATE OR ALTER PROCEDURE dbo.sp_GiaHanLuuKho
    @MaGiaHan            VARCHAR(20),
    @MaDonGiat           VARCHAR(20),
    @TuNgay              DATE,
    @DenNgay             DATE,
    @PhiLuuKho           DECIMAL(12, 0) = NULL,
    @PhuongThucThanhToan NVARCHAR(30) = NULL,
    @TrangThaiThanhToan  NVARCHAR(30) = N'Đã thanh toán',
    @KenhYeuCau          NVARCHAR(30) = N'Tại quầy',
    @MaCaLamViec         VARCHAR(20) = NULL,
    @MaNhanVienThucHien  VARCHAR(20) = NULL,
    @GhiChu              NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        IF @MaNhanVienThucHien IS NOT NULL
            EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        IF @TrangThaiThanhToan = N'Đã thanh toán'
           AND (@PhuongThucThanhToan = N'Tiền mặt'
                OR (@PhuongThucThanhToan = N'Chuyển khoản' AND @MaCaLamViec IS NOT NULL))
        BEGIN
            DECLARE @CaNhanVien VARCHAR(20);
            SELECT @CaNhanVien = MaNhanVien
            FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
            WHERE MaCaLamViec = @MaCaLamViec AND TrangThaiChotCa = N'Đang mở';

            IF @CaNhanVien IS NULL
                THROW 50132, N'Ca làm việc không tồn tại hoặc không ở trạng thái Đang mở.', 1;

            IF @PhuongThucThanhToan = N'Tiền mặt'
               AND (@MaNhanVienThucHien IS NULL OR @CaNhanVien <> @MaNhanVienThucHien)
               AND NOT EXISTS (
                   SELECT 1 FROM dbo.NHANVIEN
                   WHERE MaNhanVien = @MaNhanVienThucHien AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc'
               )
                THROW 50133, N'Chỉ nhân viên đang trực ca hoặc Chủ tiệm mới được thu tiền vào ca này.', 1;
        END;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
            WHERE MaDonGiat = @MaDonGiat
              AND ThoiDiemTraDo IS NULL
              AND TrangThaiDon NOT IN (N'Đã trả hàng', N'Đã hủy')
        )
            THROW 50271, N'Chỉ gia hạn lưu kho cho đơn tồn chưa trả hàng.', 1;

        IF EXISTS (SELECT 1 FROM dbo.THANHLYDOTON WHERE MaDonGiat = @MaDonGiat)
            THROW 50127, N'Đơn này đã được xử lý thanh lý đồ tồn, không thể gia hạn lưu kho.', 1;

        IF @DenNgay <= @TuNgay
            THROW 50272, N'Ngày hết hạn gia hạn (DenNgay) phải lớn hơn ngày bắt đầu (TuNgay).', 1;

        DECLARE @SoTuan INT = CEILING(DATEDIFF(DAY, @TuNgay, @DenNgay) / 7.0);
        DECLARE @PhiChot DECIMAL(12, 0) = COALESCE(@PhiLuuKho, CAST(@SoTuan * 5000 AS DECIMAL(12, 0)));

        INSERT INTO dbo.GIAHANLUUKHO (
            MaGiaHan, MaDonGiat, TuNgay, DenNgay, PhiLuuKho,
            PhuongThucThanhToan, TrangThaiThanhToan, KenhYeuCau,
            ThoiDiemTao, MaCaLamViec, MaNhanVien, GhiChu
        )
        VALUES (
            @MaGiaHan, @MaDonGiat, @TuNgay, @DenNgay, @PhiChot,
            @PhuongThucThanhToan, @TrangThaiThanhToan, @KenhYeuCau,
            SYSDATETIME(), IIF(@TrangThaiThanhToan = N'Đã thanh toán', @MaCaLamViec, NULL), @MaNhanVienThucHien, @GhiChu
        );

        IF @MaNhanVienThucHien IS NOT NULL
        BEGIN
            INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
            VALUES (
                N'Gia hạn lưu kho',
                CONCAT(N'GIAHANLUUKHO:', @MaGiaHan),
                CONCAT(N'Đơn ', @MaDonGiat, N' gia hạn tới ', CONVERT(CHAR(10), @DenNgay, 120), N', phí: ', FORMAT(@PhiChot, 'N0'), N'đ'),
                @MaNhanVienThucHien
            );
        END;

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_GiaHanLuuKho WHERE MaGiaHan = @MaGiaHan;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 35b. Xác nhận thu tiền phiếu Gia hạn lưu kho đang Chờ thanh toán (yêu cầu gửi từ Portal)
CREATE OR ALTER PROCEDURE dbo.sp_XacNhanThanhToanGiaHanLuuKho
    @MaGiaHan            VARCHAR(20),
    @PhuongThucThanhToan NVARCHAR(30),
    @MaNhanVienThucHien  VARCHAR(20),
    @MaCaLamViec         VARCHAR(20) = NULL,
    @GhiChu              NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        IF @PhuongThucThanhToan NOT IN (N'Tiền mặt', N'Chuyển khoản')
            THROW 50135, N'Phương thức thanh toán phí lưu kho chỉ chấp nhận Tiền mặt hoặc Chuyển khoản.', 1;

        IF @PhuongThucThanhToan = N'Tiền mặt'
           OR (@PhuongThucThanhToan = N'Chuyển khoản' AND @MaCaLamViec IS NOT NULL)
        BEGIN
            DECLARE @CaNhanVien VARCHAR(20);
            SELECT @CaNhanVien = MaNhanVien
            FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
            WHERE MaCaLamViec = @MaCaLamViec AND TrangThaiChotCa = N'Đang mở';

            IF @CaNhanVien IS NULL
                THROW 50132, N'Ca làm việc không tồn tại hoặc không ở trạng thái Đang mở.', 1;

            IF @PhuongThucThanhToan = N'Tiền mặt'
               AND (@MaNhanVienThucHien IS NULL OR @CaNhanVien <> @MaNhanVienThucHien)
               AND NOT EXISTS (
                   SELECT 1 FROM dbo.NHANVIEN
                   WHERE MaNhanVien = @MaNhanVienThucHien AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc'
               )
                THROW 50133, N'Chỉ nhân viên đang trực ca hoặc Chủ tiệm mới được thu tiền vào ca này.', 1;
        END;

        DECLARE @TrangThaiCu NVARCHAR(30), @MaDonGiat VARCHAR(20), @Phi DECIMAL(12, 0);
        SELECT @TrangThaiCu = TrangThaiThanhToan, @MaDonGiat = MaDonGiat, @Phi = PhiLuuKho
        FROM dbo.GIAHANLUUKHO WITH (UPDLOCK, HOLDLOCK)
        WHERE MaGiaHan = @MaGiaHan;

        IF @TrangThaiCu IS NULL
            THROW 50273, N'Không tìm thấy phiếu gia hạn lưu kho.', 1;

        IF @TrangThaiCu <> N'Chờ thanh toán'
            THROW 50274, N'Phiếu gia hạn lưu kho này không còn ở trạng thái Chờ thanh toán.', 1;

        UPDATE dbo.GIAHANLUUKHO
        SET TrangThaiThanhToan = N'Đã thanh toán',
            PhuongThucThanhToan = @PhuongThucThanhToan,
            MaCaLamViec = @MaCaLamViec,
            MaNhanVien = @MaNhanVienThucHien,
            GhiChu = COALESCE(@GhiChu, GhiChu)
        WHERE MaGiaHan = @MaGiaHan;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Thu phí gia hạn lưu kho',
            CONCAT(N'GIAHANLUUKHO:', @MaGiaHan),
            CONCAT(N'Đơn ', @MaDonGiat, N' | PTTT: ', @PhuongThucThanhToan, N' | Phí: ', FORMAT(@Phi, 'N0'), N'đ'),
            @MaNhanVienThucHien
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_GiaHanLuuKho WHERE MaGiaHan = @MaGiaHan;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 36. Xử lý thanh lý đồ tồn quá 1 năm theo 1 bước bởi Chủ tiệm (THANHLYDOTON)
CREATE OR ALTER PROCEDURE dbo.sp_XuLyThanhLyDoTon
    @MaThanhLy           VARCHAR(20),
    @MaDonGiat           VARCHAR(20),
    @HinhThucXuLy        NVARCHAR(30),
    @MoTaDoTon           NVARCHAR(200),
    @GiaNiemYet DECIMAL(12,0) = NULL,
    @TieuDeCongKhai NVARCHAR(150) = NULL,
    @MoTaCongKhai NVARCHAR(255) = NULL,
    @TinhTrangDo NVARCHAR(100) = NULL,
    @MaChuTiem           VARCHAR(20),
    @GhiChu              NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50280, N'Chỉ Chủ tiệm mới có quyền lập và chốt xử lý thanh lý đồ tồn.', 1;

        -- Khóa đơn giặt; Trigger trg_ThanhLyDoTon_KiemTraDieuKien3Lop sẽ khóa cứng điều kiện >365 ngày + hết gia hạn + >=3 ngày liên hệ
        IF NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK) WHERE MaDonGiat = @MaDonGiat)
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        INSERT INTO dbo.THANHLYDOTON (
            MaThanhLy, MaDonGiat, HinhThucXuLy, MoTaDoTon, MaChuTiem, GhiChu,
            GiaNiemYet, TieuDeCongKhai, MoTaCongKhai, TinhTrangDo, TrangThaiKe2Hand
        )
        VALUES (@MaThanhLy, @MaDonGiat, @HinhThucXuLy, @MoTaDoTon, @MaChuTiem, @GhiChu,
            @GiaNiemYet, @TieuDeCongKhai, @MoTaCongKhai, @TinhTrangDo,
            IIF(@HinhThucXuLy = N'Bán thanh lý', N'Đang bán', N'Không bán'));

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Xử lý thanh lý đồ tồn',
            CONCAT(N'THANHLYDOTON:', @MaThanhLy),
            CONCAT(N'Đơn ', @MaDonGiat, N' | Hình thức: ', @HinhThucXuLy, N' | Giá niêm yết: ', FORMAT(ISNULL(@GiaNiemYet, 0), 'N0'), N'đ'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.THANHLYDOTON WHERE MaThanhLy = @MaThanhLy;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ============================================================================
-- NHÓM 7: CỔNG KHÁCH HÀNG ONLINE — ĐẶT LỊCH & ĐÁNH GIÁ (3 SP)
-- ============================================================================

-- 37. Khách gửi yêu cầu đặt lịch lấy đồ online (/portal)
CREATE OR ALTER PROCEDURE dbo.sp_TaoDatLichOnline
    @MaDatLich          VARCHAR(20),
    @HoTenKhach         NVARCHAR(100),
    @SoDienThoai        VARCHAR(15),
    @DiaChiLayDo        NVARCHAR(255),
    @ThoiGianHenLay     DATETIME2(0),
    @NhomDichVuDuKien   NVARCHAR(100),
    @GhiChu             NVARCHAR(400) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        INSERT INTO dbo.DATLICHONLINE (
            MaDatLich, HoTenKhach, SoDienThoai, DiaChiLayDo, ThoiGianHenLay,
            NhomDichVuDuKien, GhiChu, TrangThaiDatLich, ThoiDiemTao, ThoiDiemCapNhat
        )
        VALUES (
            @MaDatLich, @HoTenKhach, @SoDienThoai, @DiaChiLayDo, @ThoiGianHenLay,
            @NhomDichVuDuKien, @GhiChu, N'Chờ xác nhận', SYSDATETIME(), SYSDATETIME()
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.DATLICHONLINE WHERE MaDatLich = @MaDatLich;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 38. Nhân viên quầy xác nhận (tạo đơn + lượt lấy đồ) hoặc hủy Đặt lịch online
CREATE OR ALTER PROCEDURE dbo.sp_XacNhanDatLichOnline
    @MaDatLich          VARCHAR(20),
    @TrangThaiMoi       NVARCHAR(30),
    @MaNhanVienXuLy     VARCHAR(20),
    @MaDonGiatMoi       VARCHAR(20) = NULL,
    @ChiTietDichVuJson  NVARCHAR(MAX) = NULL,
    @ThoiGianHenTra     DATETIME2(0) = NULL,
    @MaShipperLayDo     VARCHAR(20) = NULL,
    @GhiChu             NVARCHAR(400) = NULL,
    @GhiChuSach         NVARCHAR(400) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienXuLy;
        BEGIN TRANSACTION;

        DECLARE @HoTen NVARCHAR(100), @SDT VARCHAR(15), @DiaChi NVARCHAR(255),
                @HenLay DATETIME2(0), @TrangThaiCu NVARCHAR(30), @GhiChuCu NVARCHAR(400);
        SELECT
            @HoTen = HoTenKhach, @SDT = SoDienThoai, @DiaChi = DiaChiLayDo,
            @HenLay = ThoiGianHenLay, @TrangThaiCu = TrangThaiDatLich, @GhiChuCu = GhiChu
        FROM dbo.DATLICHONLINE WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDatLich = @MaDatLich;

        IF @TrangThaiCu IS NULL
            THROW 50310, N'Không tìm thấy yêu cầu đặt lịch online.', 1;

        IF @TrangThaiCu <> N'Chờ xác nhận'
            THROW 50311, N'Yêu cầu đặt lịch này đã được xử lý trước đó.', 1;

        IF @TrangThaiMoi = N'Đã hủy'
        BEGIN
            UPDATE dbo.DATLICHONLINE
            SET TrangThaiDatLich = N'Đã hủy', NguoiHuy = N'Nhân viên', LyDoHuy = LEFT(@GhiChu, 255),
                MaNhanVienXuLy = @MaNhanVienXuLy,
                GhiChu = COALESCE(@GhiChu, GhiChu),
                ThoiDiemCapNhat = SYSDATETIME()
            WHERE MaDatLich = @MaDatLich;

            COMMIT TRANSACTION;
            SELECT * FROM dbo.DATLICHONLINE WHERE MaDatLich = @MaDatLich;
            RETURN;
        END;

        IF @TrangThaiMoi <> N'Đã xác nhận'
            THROW 50312, N'Trạng thái xác nhận đặt lịch chỉ nhận Đã xác nhận hoặc Đã hủy.', 1;

        IF @MaDonGiatMoi IS NULL OR @ChiTietDichVuJson IS NULL
            THROW 50313, N'Khi xác nhận đặt lịch cần truyền mã đơn mới và danh sách dịch vụ khởi tạo.', 1;

        DECLARE @Now DATETIME2(0) = SYSDATETIME();
        DECLARE @HenTra DATETIME2(0) = COALESCE(@ThoiGianHenTra, DATEADD(HOUR, 24, @HenLay));
        IF @HenTra < @Now SET @HenTra = DATEADD(HOUR, 24, @Now);

        DECLARE @KhoangTrang NVARCHAR(7) = N' ' + NCHAR(9) + NCHAR(10) + NCHAR(11)
            + NCHAR(12) + NCHAR(13) + NCHAR(160);
        DECLARE @GhiChuDonSach NVARCHAR(400) = NULLIF(TRIM(@KhoangTrang FROM @GhiChuSach), N'');
        IF @GhiChuDonSach IS NULL
        BEGIN
            SET @GhiChuDonSach = TRIM(@KhoangTrang FROM COALESCE(@GhiChu, @GhiChuCu));
            DECLARE @CuoiTag INT = CHARINDEX(N']', @GhiChuDonSach);
            WHILE @CuoiTag > 0 AND (
                LEFT(UPPER(@GhiChuDonSach), 4) IN (N'[DV:', N'[KM:')
                OR LEFT(UPPER(@GhiChuDonSach), 12) = N'[KM_DATLICH:'
            )
            BEGIN
                SET @GhiChuDonSach = TRIM(@KhoangTrang FROM SUBSTRING(@GhiChuDonSach, @CuoiTag + 1, 400));
                SET @CuoiTag = CHARINDEX(N']', @GhiChuDonSach);
            END;
            SET @GhiChuDonSach = NULLIF(@GhiChuDonSach, N'');
        END;

        DECLARE @YcJson NVARCHAR(MAX) = (
            SELECT
                N'Lấy đồ tận nơi' AS LoaiLuot,
                @DiaChi AS DiaChiLayGiao,
                @SDT AS SoDienThoaiNhan,
                @HenLay AS ThoiGianHen,
                CAST(20000 AS DECIMAL(12, 0)) AS PhiGiaoNhan,
                @MaShipperLayDo AS MaNhanVienShipper,
                CAST(0 AS BIT) AS ThuHoTienDon,
                @GhiChuDonSach AS GhiChu
            FOR JSON PATH
        );

        -- Tạo đơn giặt + lượt lấy đồ nguyên tử
        EXEC dbo.sp_TiepNhanDonGiat
            @MaDonGiat = @MaDonGiatMoi,
            @HoTenKhach = @HoTen,
            @SoDienThoaiKhach = @SDT,
            @DiaChiKhach = @DiaChi,
            @ThoiGianHenTra = @HenTra,
            @GhiChuDon = @GhiChuDonSach,
            @MaNhanVienLap = @MaNhanVienXuLy,
            @ChiTietDichVuJson = @ChiTietDichVuJson,
            @YeuCauGiaoNhanJson = @YcJson;

        UPDATE dbo.DATLICHONLINE
        SET TrangThaiDatLich = N'Đã xác nhận',
            MaDonGiat = @MaDonGiatMoi,
            MaNhanVienXuLy = @MaNhanVienXuLy,
            GhiChu = COALESCE(@GhiChu, GhiChu),
            ThoiDiemCapNhat = SYSDATETIME()
        WHERE MaDatLich = @MaDatLich;

        COMMIT TRANSACTION;
        SELECT * FROM dbo.DATLICHONLINE WHERE MaDatLich = @MaDatLich;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 39. Khách hàng gửi Đánh giá dịch vụ (1 lần duy nhất cho mỗi đơn đã thanh toán / đã trả hàng)
CREATE OR ALTER PROCEDURE dbo.sp_GuiDanhGiaDichVu
    @MaDanhGia  VARCHAR(20),
    @MaDonGiat  VARCHAR(20),
    @SoSao      TINYINT,
    @TheNhanXet NVARCHAR(250) = NULL,
    @NhanXet    NVARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @TrangThaiDon NVARCHAR(30), @TrangThaiTT NVARCHAR(30);
        SELECT @TrangThaiDon = TrangThaiDon, @TrangThaiTT = TrangThaiThanhToan
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        IF @TrangThaiDon IS NULL
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        IF @TrangThaiDon = N'Đã hủy'
           OR (@TrangThaiDon <> N'Đã trả hàng' AND @TrangThaiTT <> N'Đã thanh toán')
            THROW 50315, N'Chỉ có thể đánh giá đơn giặt đã thanh toán hoặc đã trả hàng.', 1;

        IF EXISTS (SELECT 1 FROM dbo.DANHGIADICHVU WHERE MaDonGiat = @MaDonGiat)
            THROW 50316, N'Đơn giặt này đã được đánh giá trước đó.', 1;

        INSERT INTO dbo.DANHGIADICHVU (MaDanhGia, MaDonGiat, SoSao, TheNhanXet, NhanXet, ThoiDiemDanhGia)
        VALUES (@MaDanhGia, @MaDonGiat, @SoSao, @TheNhanXet, @NhanXet, SYSDATETIME());

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_DanhGiaDichVu WHERE MaDanhGia = @MaDanhGia;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ============================================================================
-- NHÓM 8: HỢP ĐỒNG & CÔNG NỢ DOANH NGHIỆP B2B (5 SP)
-- ============================================================================

-- 40. Tạo Hợp đồng B2B kèm TyLeChietKhau (Chỉ Chủ tiệm)
CREATE OR ALTER PROCEDURE dbo.sp_TaoHopDongB2B
    @MaHopDong          VARCHAR(20),
    @MaKhachHang        VARCHAR(20),
    @SoHopDong          VARCHAR(40),
    @TenDonVi           NVARCHAR(150),
    @LoaiDoiTac         NVARCHAR(40),
    @NguoiDaiDien       NVARCHAR(100) = NULL,
    @SoDienThoaiLienHe  VARCHAR(15) = NULL,
    @TyLeChietKhau      DECIMAL(5, 2) = 0,
    @ChuKyDoiSoat       NVARCHAR(20) = N'Hàng tháng',
    @NgayChotSo         TINYINT = 25,
    @HanMucCongNo       DECIMAL(14, 0) = 20000000,
    @NgayBatDau         DATE,
    @NgayKetThuc        DATE,
    @GhiChu             NVARCHAR(400) = NULL,
    @MaChuTiem          VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền ký hợp đồng B2B.', 1;

        INSERT INTO dbo.HOPDONGB2B (
            MaHopDong, MaKhachHang, SoHopDong, TenDonVi, LoaiDoiTac,
            NguoiDaiDien, SoDienThoaiLienHe, TyLeChietKhau, ChuKyDoiSoat,
            NgayChotSo, HanMucCongNo, NgayBatDau, NgayKetThuc, TrangThaiHopDong, GhiChu, ThoiDiemTao
        )
        VALUES (
            @MaHopDong, @MaKhachHang, @SoHopDong, @TenDonVi, @LoaiDoiTac,
            @NguoiDaiDien, @SoDienThoaiLienHe, ISNULL(@TyLeChietKhau, 0), @ChuKyDoiSoat,
            @NgayChotSo, @HanMucCongNo, @NgayBatDau, @NgayKetThuc, N'Đang hiệu lực', @GhiChu, SYSDATETIME()
        );

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Tạo hợp đồng B2B',
            CONCAT(N'HOPDONGB2B:', @MaHopDong),
            CONCAT(@TenDonVi, N' | Chiết khấu: ', @TyLeChietKhau, N'% | Hạn mức: ', FORMAT(@HanMucCongNo, 'N0'), N'đ'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_HopDongB2B_CongNo WHERE MaHopDong = @MaHopDong;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 41. Cập nhật Hợp đồng B2B (Chỉ Chủ tiệm)
CREATE OR ALTER PROCEDURE dbo.sp_CapNhatHopDongB2B
    @MaHopDong          VARCHAR(20),
    @TyLeChietKhau      DECIMAL(5, 2) = NULL,
    @HanMucCongNo       DECIMAL(14, 0) = NULL,
    @NgayKetThuc        DATE = NULL,
    @TrangThaiHopDong   NVARCHAR(30) = NULL,
    @GhiChu             NVARCHAR(400) = NULL,
    @MaChuTiem          VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền cập nhật hợp đồng B2B.', 1;

        UPDATE dbo.HOPDONGB2B
        SET TyLeChietKhau = COALESCE(@TyLeChietKhau, TyLeChietKhau),
            HanMucCongNo = COALESCE(@HanMucCongNo, HanMucCongNo),
            NgayKetThuc = COALESCE(@NgayKetThuc, NgayKetThuc),
            TrangThaiHopDong = COALESCE(@TrangThaiHopDong, TrangThaiHopDong),
            GhiChu = COALESCE(@GhiChu, GhiChu)
        WHERE MaHopDong = @MaHopDong;

        IF @@ROWCOUNT = 0
            THROW 50331, N'Không tìm thấy hợp đồng B2B.', 1;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (N'Cập nhật hợp đồng B2B', CONCAT(N'HOPDONGB2B:', @MaHopDong), N'Cập nhật điều khoản/chiết khấu/hạn mức hợp đồng B2B', @MaChuTiem);

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_HopDongB2B_CongNo WHERE MaHopDong = @MaHopDong;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 42. Lập Đơn giặt B2B (tính giá theo HOPDONGB2B.TyLeChietKhau & kiểm soát HanMucCongNo)
CREATE OR ALTER PROCEDURE dbo.sp_LapDonGiatB2B
    @MaDonGiat          VARCHAR(20),
    @MaHopDong          VARCHAR(20),
    @ThoiGianHenTra     DATETIME2(0),
    @GhiChuDon          NVARCHAR(500) = NULL,
    @MaNhanVienLap      VARCHAR(20),
    @ChiTietDichVuJson  NVARCHAR(MAX),
    @YeuCauGiaoNhanJson NVARCHAR(MAX) = NULL,
    @DuyetVuotHanMuc    BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienLap;
        BEGIN TRANSACTION;

        DECLARE @VaiTroNV NVARCHAR(30);
        SELECT @VaiTroNV = VaiTro
        FROM dbo.NHANVIEN
        WHERE MaNhanVien = @MaNhanVienLap
          AND TrangThaiLamViec = N'Đang làm việc'
          AND VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy');

        IF @VaiTroNV IS NULL
            THROW 50155, N'Nhân viên lập đơn B2B không hợp lệ.', 1;

        IF @DuyetVuotHanMuc = 1 AND @VaiTroNV <> N'Chủ tiệm'
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền duyệt lập đơn vượt hạn mức công nợ B2B.', 1;

        DECLARE @MaKhachHang VARCHAR(20), @TyLeChietKhau DECIMAL(5, 2), @HanMuc DECIMAL(14, 0),
                @TrangThaiHD NVARCHAR(30), @NgayBD DATE, @NgayKT DATE;
        SELECT
            @MaKhachHang = MaKhachHang,
            @TyLeChietKhau = TyLeChietKhau,
            @HanMuc = HanMucCongNo,
            @TrangThaiHD = TrangThaiHopDong,
            @NgayBD = NgayBatDau,
            @NgayKT = NgayKetThuc
        FROM dbo.HOPDONGB2B WITH (UPDLOCK, HOLDLOCK)
        WHERE MaHopDong = @MaHopDong;

        IF @MaKhachHang IS NULL
            THROW 50331, N'Không tìm thấy hợp đồng B2B.', 1;

        DECLARE @Today DATE = CAST(SYSDATETIME() AS DATE);
        IF @TrangThaiHD <> N'Đang hiệu lực' OR @Today < @NgayBD OR @Today > @NgayKT
            THROW 50333, N'Hợp đồng B2B không còn hiệu lực để lập đơn mới.', 1;

        IF @ChiTietDichVuJson IS NULL OR ISJSON(@ChiTietDichVuJson) = 0
            THROW 50100, N'Danh sách dịch vụ B2B không đúng định dạng JSON.', 1;

        DECLARE @Now DATETIME2(0) = SYSDATETIME();
        DECLARE @MaTraCuuMoi VARCHAR(32) = UPPER(LEFT(REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', ''), 16));

        INSERT INTO dbo.DONGIATSAY (
            MaDonGiat, ThoiDiemTao, ThoiGianHenTra, TrangThaiDon, TrangThaiThanhToan,
            PhuongThucThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaTraCuu
        )
        VALUES (
            @MaDonGiat, @Now, @ThoiGianHenTra, N'Tiếp nhận', N'Chưa thanh toán',
            NULL, @GhiChuDon, @MaKhachHang, @MaNhanVienLap, @MaTraCuuMoi
        );

        -- Bắt buộc gắn DONGIATB2B trước khi kích hoạt Ghi nợ B2B và thêm CHITIETDONGIAT (theo chuẩn BCNF)
        INSERT INTO dbo.DONGIATB2B (MaDonGiat, MaHopDong)
        VALUES (@MaDonGiat, @MaHopDong);

        UPDATE dbo.DONGIATSAY
        SET TrangThaiThanhToan = N'Ghi nợ B2B',
            PhuongThucThanhToan = N'Ghi nợ B2B'
        WHERE MaDonGiat = @MaDonGiat;

        -- Đóng băng DonGiaApDung đã chiết khấu theo HOPDONGB2B.TyLeChietKhau & giữ nguyên MucGiaToiThieuApDung
        INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung)
        SELECT
            @MaDonGiat,
            dv.MaDichVu,
            j.SoLuong,
            CAST(ROUND(dv.DonGiaNiemYet * (100.0 - @TyLeChietKhau) / 100.0, 0) AS DECIMAL(12, 0)),
            dv.MucGiaToiThieu
        FROM OPENJSON(@ChiTietDichVuJson)
        WITH (
            MaDichVu VARCHAR(20)    '$.MaDichVu',
            SoLuong  DECIMAL(10, 2) '$.SoLuong'
        ) j
        INNER JOIN dbo.vw_DichVu dv ON dv.MaDichVu = j.MaDichVu
        WHERE dv.TrangThaiApDung = N'Đang áp dụng';

        IF @@ROWCOUNT = 0
            THROW 50102, N'Đơn B2B phải có ít nhất 1 dịch vụ đang áp dụng.', 1;

        -- Thêm lượt giao nhận B2B nếu có
        SET @YeuCauGiaoNhanJson = NULLIF(LTRIM(RTRIM(@YeuCauGiaoNhanJson)), N'');
        IF @YeuCauGiaoNhanJson IS NOT NULL AND ISJSON(@YeuCauGiaoNhanJson) = 1
        BEGIN
            INSERT INTO dbo.YEUCAUGIAONHAN (
                MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan,
                ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan,
                ThoiDiemCapNhat, GhiChu, MaDonGiat, MaNhanVien
            )
            SELECT
                ISNULL(NULLIF(LTRIM(RTRIM(d.MaYeuCauGiaoNhan)), ''),
                       'GN' + FORMAT(@Now, 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 4)),
                d.LoaiLuot,
                d.DiaChiLayGiao,
                d.SoDienThoaiNhan,
                d.ThoiGianHen,
                ISNULL(d.PhiGiaoNhan, CAST(20000 AS DECIMAL(12, 0))),
                CAST(0 AS DECIMAL(14, 0)), -- Đơn B2B ghi nợ, không thu COD lẻ
                IIF(d.MaNhanVienShipper IS NULL, N'Chờ điều phối', N'Đã nhận lượt'),
                @Now,
                d.GhiChu,
                @MaDonGiat,
                d.MaNhanVienShipper
            FROM OPENJSON(@YeuCauGiaoNhanJson)
            WITH (
                MaYeuCauGiaoNhan  VARCHAR(20)    '$.MaYeuCauGiaoNhan',
                LoaiLuot          NVARCHAR(30)   '$.LoaiLuot',
                DiaChiLayGiao     NVARCHAR(255)  '$.DiaChiLayGiao',
                SoDienThoaiNhan   VARCHAR(15)    '$.SoDienThoaiNhan',
                ThoiGianHen       DATETIME2(0)   '$.ThoiGianHen',
                PhiGiaoNhan       DECIMAL(12, 0) '$.PhiGiaoNhan',
                MaNhanVienShipper VARCHAR(20)    '$.MaNhanVienShipper',
                GhiChu            NVARCHAR(255)  '$.GhiChu'
            ) d;
        END;

        -- Kiểm tra hạn mức công nợ hiện tại (bao gồm cả đơn mới lập)
        DECLARE @TongCongNo DECIMAL(14, 0) = 0;
        SELECT @TongCongNo = ISNULL(TongCongNoHienTai, 0)
        FROM dbo.vw_HopDongB2B_CongNo
        WHERE MaHopDong = @MaHopDong;

        IF @TongCongNo > @HanMuc AND ISNULL(@DuyetVuotHanMuc, 0) = 0
            THROW 50332, N'Tổng công nợ của đối tác B2B vượt quá hạn mức cho phép. Cần thanh toán bảng kê cũ hoặc Chủ tiệm duyệt vượt hạn mức.', 1;

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 43. Chốt Bảng kê công nợ B2B theo kỳ (Chỉ Chủ tiệm)
CREATE OR ALTER PROCEDURE dbo.sp_ChotBangKeCongNoB2B
    @MaBangKe       VARCHAR(20),
    @MaHopDong      VARCHAR(20),
    @TuNgay         DATE,
    @DenNgay        DATE,
    @HanThanhToan   DATE,
    @MaChuTiem      VARCHAR(20),
    @GhiChu         NVARCHAR(400) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền chốt bảng kê công nợ B2B.', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.HOPDONGB2B WITH (UPDLOCK, HOLDLOCK) WHERE MaHopDong = @MaHopDong)
            THROW 50331, N'Không tìm thấy hợp đồng B2B.', 1;

        DECLARE @DonTrongKy TABLE (
            MaDonGiat       VARCHAR(20) PRIMARY KEY,
            TongTienDichVu  DECIMAL(14, 0) NOT NULL,
            TongPhiGiaoNhan DECIMAL(14, 0) NOT NULL
        );

        INSERT INTO @DonTrongKy (MaDonGiat, TongTienDichVu, TongPhiGiaoNhan)
        SELECT
            dg.MaDonGiat,
            dg.TongTienDichVu,
            dg.TongPhiGiaoNhan
        FROM dbo.vw_DonGiatSay_Nguon dg
        WHERE dg.MaHopDong = @MaHopDong
          AND dg.MaBangKe IS NULL
          AND dg.TrangThaiThanhToan = N'Ghi nợ B2B'
          AND dg.TrangThaiDon <> N'Đã hủy'
          AND dg.ConChoCanKg = 0
          AND CAST(dg.ThoiDiemTao AS DATE) BETWEEN @TuNgay AND @DenNgay;

        DECLARE @SoDon INT = (SELECT COUNT(*) FROM @DonTrongKy);
        IF @SoDon = 0
            THROW 50334, N'Không có đơn giặt B2B đủ điều kiện (đã cân đủ Kg, chưa lên bảng kê) trong kỳ đối soát này.', 1;

        DECLARE @TongDV DECIMAL(14, 0) = (SELECT SUM(TongTienDichVu) FROM @DonTrongKy);
        DECLARE @TongGN DECIMAL(14, 0) = (SELECT SUM(TongPhiGiaoNhan) FROM @DonTrongKy);

        INSERT INTO dbo.BANGKECONGNOB2B (
            MaBangKe, MaHopDong, TuNgay, DenNgay, SoDonTrongKy,
            TongTienDichVu, TongPhiGiaoNhan, HanThanhToan, ThoiDiemChot,
            MaNhanVienChot, TrangThaiThanhToan, GhiChu
        )
        VALUES (
            @MaBangKe, @MaHopDong, @TuNgay, @DenNgay, @SoDon,
            @TongDV, @TongGN, @HanThanhToan, SYSDATETIME(),
            @MaChuTiem, N'Chưa thanh toán', @GhiChu
        );

        INSERT INTO dbo.CHITIETBANGKEB2B (MaDonGiat, MaBangKe)
        SELECT MaDonGiat, @MaBangKe FROM @DonTrongKy;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Chốt bảng kê công nợ B2B',
            CONCAT(N'BANGKECONGNOB2B:', @MaBangKe),
            CONCAT(N'Hợp đồng ', @MaHopDong, N' | ', @SoDon, N' đơn | Phải thu: ', FORMAT(@TongDV + @TongGN, 'N0'), N'đ'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_BangKeCongNoB2B WHERE MaBangKe = @MaBangKe;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 44. Thanh toán tất toán dứt điểm 1 lần Bảng kê công nợ B2B
CREATE OR ALTER PROCEDURE dbo.sp_ThanhToanBangKeB2B
    @MaBangKe            VARCHAR(20),
    @PhuongThucThanhToan NVARCHAR(30),
    @MaNhanVienThu       VARCHAR(20),
    @MaCaLamViec         VARCHAR(20) = NULL,
    @GhiChu              NVARCHAR(400) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThu;
        BEGIN TRANSACTION;

        IF @PhuongThucThanhToan NOT IN (N'Tiền mặt', N'Chuyển khoản')
            THROW 50135, N'Phương thức thanh toán bảng kê B2B chỉ chấp nhận Tiền mặt hoặc Chuyển khoản.', 1;

        IF @PhuongThucThanhToan = N'Tiền mặt'
           OR (@PhuongThucThanhToan = N'Chuyển khoản' AND @MaCaLamViec IS NOT NULL)
        BEGIN
            DECLARE @CaNhanVien VARCHAR(20);
            SELECT @CaNhanVien = MaNhanVien
            FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
            WHERE MaCaLamViec = @MaCaLamViec AND TrangThaiChotCa = N'Đang mở';

            IF @CaNhanVien IS NULL
                THROW 50132, N'Ca làm việc không tồn tại hoặc không ở trạng thái Đang mở.', 1;

            IF @PhuongThucThanhToan = N'Tiền mặt'
               AND (@MaNhanVienThu IS NULL OR @CaNhanVien <> @MaNhanVienThu)
               AND NOT EXISTS (
                   SELECT 1 FROM dbo.NHANVIEN
                   WHERE MaNhanVien = @MaNhanVienThu AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc'
               )
                THROW 50133, N'Chỉ nhân viên đang trực ca hoặc Chủ tiệm mới được thu tiền vào ca này.', 1;
        END;

        DECLARE @TrangThaiTT NVARCHAR(30), @TongPhaiThu DECIMAL(14, 0);
        SELECT
            @TrangThaiTT = TrangThaiThanhToan,
            @TongPhaiThu = TongTienDichVu + TongPhiGiaoNhan
        FROM dbo.BANGKECONGNOB2B WITH (UPDLOCK, HOLDLOCK)
        WHERE MaBangKe = @MaBangKe;

        IF @TrangThaiTT IS NULL
            THROW 50336, N'Không tìm thấy bảng kê công nợ B2B.', 1;

        IF @TrangThaiTT = N'Đã thanh toán'
            THROW 50337, N'Bảng kê công nợ B2B này đã được tất toán trước đó.', 1;

        DECLARE @Now DATETIME2(0) = SYSDATETIME();

        UPDATE dbo.BANGKECONGNOB2B
        SET TrangThaiThanhToan = N'Đã thanh toán',
            PhuongThucThanhToan = @PhuongThucThanhToan,
            ThoiDiemThanhToan = @Now,
            MaCaLamViec = @MaCaLamViec,
            MaNhanVienThu = @MaNhanVienThu,
            GhiChu = COALESCE(@GhiChu, GhiChu)
        WHERE MaBangKe = @MaBangKe;

        -- Đồng bộ trạng thái thanh toán của toàn bộ đơn trong bảng kê (phục vụ báo cáo & hoa hồng NV)
        UPDATE dg
        SET dg.TrangThaiThanhToan = N'Đã thanh toán',
            dg.ThoiDiemThanhToan = @Now
        FROM dbo.DONGIATSAY dg
        INNER JOIN dbo.CHITIETBANGKEB2B ct ON ct.MaDonGiat = dg.MaDonGiat
        WHERE ct.MaBangKe = @MaBangKe
          AND dg.TrangThaiThanhToan = N'Ghi nợ B2B';

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Thanh toán bảng kê B2B',
            CONCAT(N'BANGKECONGNOB2B:', @MaBangKe),
            CONCAT(N'Tất toán [', @PhuongThucThanhToan, N'], số tiền: ', FORMAT(@TongPhaiThu, 'N0'), N'đ'),
            @MaNhanVienThu
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_BangKeCongNoB2B WHERE MaBangKe = @MaBangKe;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ============================================================================
-- NHÓM 9: TÀI CHÍNH P&L, CẤU HÌNH LƯƠNG & CHI TRẢ LƯƠNG THÁNG (4 SP)
-- ============================================================================

-- 45. Ghi nhận Chi phí vận hành (Chỉ Chủ tiệm)
CREATE OR ALTER PROCEDURE dbo.sp_GhiNhanChiPhiVanHanh
    @MaChiPhi       VARCHAR(20),
    @NhomChiPhi     NVARCHAR(40),
    @TenKhoanChi    NVARCHAR(200),
    @SoTien         DECIMAL(14, 0),
    @NgayChi        DATE,
    @PhuongThucChi  NVARCHAR(30) = N'Chuyển khoản',
    @SoChungTu      VARCHAR(50) = NULL,
    @GhiChu         NVARCHAR(400) = NULL,
    @MaChuTiem      VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền ghi nhận chi phí vận hành.', 1;

        SET @SoChungTu = NULLIF(LTRIM(RTRIM(@SoChungTu)), '');

        INSERT INTO dbo.CHIPHIVANHANH (
            MaChiPhi, NhomChiPhi, TenKhoanChi, SoTien, NgayChi,
            PhuongThucChi, SoChungTu, GhiChu, MaNhanVienGhiNhan, ThoiDiemTao
        )
        VALUES (
            @MaChiPhi, @NhomChiPhi, @TenKhoanChi, @SoTien, @NgayChi,
            @PhuongThucChi, @SoChungTu, @GhiChu, @MaChuTiem, SYSDATETIME()
        );

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Ghi nhận chi phí vận hành',
            CONCAT(N'CHIPHIVANHANH:', @MaChiPhi),
            CONCAT(@NhomChiPhi, N' - ', @TenKhoanChi, N': ', FORMAT(@SoTien, 'N0'), N'đ'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_ChiPhiVanHanh WHERE MaChiPhi = @MaChiPhi;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 46. Xóa phiếu Chi phí vận hành (Chỉ Chủ tiệm)
CREATE OR ALTER PROCEDURE dbo.sp_XoaChiPhiVanHanh
    @MaChiPhi   VARCHAR(20),
    @MaChuTiem  VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền xóa khoản chi phí vận hành.', 1;

        DECLARE @TenKhoan NVARCHAR(200), @SoTien DECIMAL(14, 0);
        SELECT @TenKhoan = TenKhoanChi, @SoTien = SoTien FROM dbo.CHIPHIVANHANH WHERE MaChiPhi = @MaChiPhi;
        IF @TenKhoan IS NULL
            THROW 50350, N'Không tìm thấy khoản chi phí vận hành cần xóa.', 1;

        DELETE FROM dbo.CHIPHIVANHANH WHERE MaChiPhi = @MaChiPhi;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Xóa chi phí vận hành',
            CONCAT(N'CHIPHIVANHANH:', @MaChiPhi),
            CONCAT(N'Đã xóa: ', @TenKhoan, N' (', FORMAT(@SoTien, 'N0'), N'đ)'),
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

-- 47. Cập nhật cấu hình lương 4 tham số trên NHANVIEN (Chỉ Chủ tiệm)
CREATE OR ALTER PROCEDURE dbo.sp_CapNhatCauHinhLuong
    @MaNhanVien         VARCHAR(20),
    @LuongCoBan         DECIMAL(14, 0),
    @DonGiaMoiCa        DECIMAL(12, 0),
    @TyLeHoaHongDon     DECIMAL(5, 2),
    @HoaHongMoiLuotShip DECIMAL(12, 0),
    @MaChuTiem          VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền cập nhật cấu hình lương nhân viên.', 1;

        UPDATE dbo.NHANVIEN
        SET LuongCoBan = @LuongCoBan,
            DonGiaMoiCa = @DonGiaMoiCa,
            TyLeHoaHongDon = @TyLeHoaHongDon,
            HoaHongMoiLuotShip = @HoaHongMoiLuotShip
        WHERE MaNhanVien = @MaNhanVien;

        IF @@ROWCOUNT = 0
            THROW 50155, N'Không tìm thấy nhân viên cần cập nhật cấu hình lương.', 1;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Cập nhật cấu hình lương',
            CONCAT(N'NHANVIEN:', @MaNhanVien),
            CONCAT(N'LCB: ', FORMAT(@LuongCoBan, 'N0'), N'đ | Mỗi ca: ', FORMAT(@DonGiaMoiCa, 'N0'), N'đ | HH đơn: ', @TyLeHoaHongDon, N'% | HH ship: ', FORMAT(@HoaHongMoiLuotShip, 'N0'), N'đ'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;
        SELECT MaNhanVien, HoTen, VaiTro, LuongCoBan, DonGiaMoiCa, TyLeHoaHongDon, HoaHongMoiLuotShip
        FROM dbo.NHANVIEN WHERE MaNhanVien = @MaNhanVien;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 48. Chốt & Chi trả lương tháng từ vw_BangLuongThang -> CHIPHIVANHANH (chống chi trùng bằng LUONG-YYYYMM-MaNV)
CREATE OR ALTER PROCEDURE dbo.sp_ChiTraLuongThang
    @Nam            INT,
    @Thang          INT,
    @MaNhanVien     VARCHAR(20),
    @MaChuTiem      VARCHAR(20),
    @PhuongThucChi  NVARCHAR(30) = N'Chuyển khoản',
    @ThuongThem     DECIMAL(14, 0) = 0,
    @PhatThem       DECIMAL(14, 0) = 0,
    @NgayChi        DATE = NULL,
    @GhiChu         NVARCHAR(400) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaChuTiem;
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
            THROW 50160, N'Chỉ Chủ tiệm mới có quyền chi trả lương nhân viên.', 1;

        IF @Thang NOT BETWEEN 1 AND 12 OR @Nam < 2020
            THROW 50370, N'Tháng hoặc năm kỳ lương không hợp lệ.', 1;

        IF ISNULL(@ThuongThem, 0) < 0 OR ISNULL(@PhatThem, 0) < 0
            THROW 50371, N'Khoản thưởng thêm và phạt thêm phải là số không âm.', 1;

        DECLARE @ThangNam CHAR(7) = CONCAT(CAST(@Nam AS CHAR(4)), '-', RIGHT('0' + CAST(@Thang AS VARCHAR(2)), 2));
        DECLARE @SoChungTu VARCHAR(50) = CONCAT('LUONG-', CAST(@Nam AS CHAR(4)), RIGHT('0' + CAST(@Thang AS VARCHAR(2)), 2), '-', @MaNhanVien);

        IF EXISTS (SELECT 1 FROM dbo.CHIPHIVANHANH WITH (UPDLOCK, HOLDLOCK) WHERE SoChungTu = @SoChungTu)
            THROW 50372, N'Nhân viên này đã được chi trả lương cho tháng đã chọn (trùng mã chứng từ LUONG-YYYYMM-MaNV).', 1;

        DECLARE @HoTen NVARCHAR(100), @TongThucLinh DECIMAL(14, 0);
        SELECT @HoTen = HoTen, @TongThucLinh = TongThucLinh
        FROM dbo.vw_BangLuongThang
        WHERE ThangNam = @ThangNam AND MaNhanVien = @MaNhanVien;

        IF @HoTen IS NULL
            THROW 50373, N'Không tìm thấy dữ liệu lương của nhân viên trong tháng này (hoặc nhân sự là Chủ tiệm).', 1;

        DECLARE @SoTienThucChi DECIMAL(14, 0) = @TongThucLinh + ISNULL(@ThuongThem, 0) - ISNULL(@PhatThem, 0);
        IF @SoTienThucChi <= 0
            THROW 50374, N'Số tiền thực chi lương phải lớn hơn 0.', 1;

        DECLARE @MaChiPhi VARCHAR(20) = 'CP' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 4);
        DECLARE @TenKhoanChi NVARCHAR(200) = CONCAT(N'Chi lương tháng ', RIGHT('0' + CAST(@Thang AS VARCHAR(2)), 2), N'/', @Nam, N' - ', @HoTen, N' (', @MaNhanVien, N')');
        DECLARE @GhiChuDayDu NVARCHAR(400) = CONCAT(
            N'Lương tính động: ', FORMAT(@TongThucLinh, 'N0'), N'đ',
            CASE WHEN ISNULL(@ThuongThem, 0) > 0 THEN CONCAT(N' | Thưởng: +', FORMAT(@ThuongThem, 'N0'), N'đ') ELSE N'' END,
            CASE WHEN ISNULL(@PhatThem, 0) > 0 THEN CONCAT(N' | Phạt: -', FORMAT(@PhatThem, 'N0'), N'đ') ELSE N'' END,
            CASE WHEN @GhiChu IS NOT NULL THEN CONCAT(N' | ', @GhiChu) ELSE N'' END
        );

        INSERT INTO dbo.CHIPHIVANHANH (
            MaChiPhi, NhomChiPhi, TenKhoanChi, SoTien, NgayChi,
            PhuongThucChi, SoChungTu, GhiChu, MaNhanVienGhiNhan, ThoiDiemTao
        )
        VALUES (
            @MaChiPhi, N'Lương nhân viên', @TenKhoanChi, @SoTienThucChi,
            ISNULL(@NgayChi, CAST(SYSDATETIME() AS DATE)),
            @PhuongThucChi, @SoChungTu, @GhiChuDayDu, @MaChuTiem, SYSDATETIME()
        );

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Chi trả lương tháng',
            CONCAT(N'CHIPHIVANHANH:', @MaChiPhi),
            CONCAT(@SoChungTu, N' | Thực chi: ', FORMAT(@SoTienThucChi, 'N0'), N'đ'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_BangLuongThang WHERE ThangNam = @ThangNam AND MaNhanVien = @MaNhanVien;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

PRINT N'==> [05] Đã tạo thành công toàn bộ Stored Procedures nghiệp vụ giao dịch an toàn cho 29 bảng.';
GO

CREATE OR ALTER PROCEDURE dbo.sp_NhanLuotGiaoNhan
    @MaYeuCauGiaoNhan VARCHAR(20), @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaNhanVienThucHien
        AND VaiTro = N'Nhân viên giao hàng' AND TrangThaiLamViec = N'Đang làm việc')
        THROW 50171, N'Chỉ Shipper đang làm việc mới được nhận lượt.', 1;

    DECLARE @MaDonGiat VARCHAR(20), @TrangThaiDon NVARCHAR(30);
    SELECT @MaDonGiat = MaDonGiat FROM dbo.YEUCAUGIAONHAN WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;
    SELECT @TrangThaiDon = TrangThaiDon FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK) WHERE MaDonGiat = @MaDonGiat;
    IF @TrangThaiDon IS NULL OR @TrangThaiDon = N'Đã hủy'
       OR EXISTS (SELECT 1 FROM dbo.THANHLYDOTON WHERE MaDonGiat = @MaDonGiat)
        THROW 50172, N'Lượt giao nhận không còn khả dụng.', 1;

    UPDATE dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
    SET MaNhanVien = @MaNhanVienThucHien, TrangThaiGiaoNhan = N'Đã nhận lượt', ThoiDiemCapNhat = SYSDATETIME()
    WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan AND MaNhanVien IS NULL AND TrangThaiGiaoNhan = N'Chờ điều phối';
    IF @@ROWCOUNT = 0 THROW 50172, N'Lượt giao nhận đã được nhận hoặc không còn khả dụng.', 1;
    SELECT * FROM dbo.vw_LichGiaoNhanShipper WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;
    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_QuyTienThuHoVaoCaTheoLo
    @DanhSach NVARCHAR(MAX), @MaCaLamViec VARCHAR(20), @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF ISJSON(@DanhSach) <> 1 OR LEFT(@DanhSach, 1) <> '['
        THROW 50107, N'Danh sách COD không hợp lệ.', 1;
    IF EXISTS (SELECT 1 FROM OPENJSON(@DanhSach) WHERE [type] <> 1 OR LEN([value]) NOT BETWEEN 1 AND 20)
        THROW 50107, N'Mã yêu cầu giao nhận không hợp lệ.', 1;

    DECLARE @Ids TABLE (MaYeuCau VARCHAR(20) PRIMARY KEY);
    INSERT @Ids SELECT DISTINCT CONVERT(VARCHAR(20), [value]) FROM OPENJSON(@DanhSach);
    DECLARE @Count INT = (SELECT COUNT(*) FROM @Ids);
    IF @Count NOT BETWEEN 1 AND 100 OR @Count <> (SELECT COUNT(*) FROM OPENJSON(@DanhSach))
        THROW 50107, N'Danh sách COD phải có từ 1 đến 100 lượt khác nhau.', 1;

    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE MaCaLamViec = @MaCaLamViec AND TrangThaiChotCa = N'Đang mở')
        THROW 50132, N'Ca nhận COD phải đang mở.', 1;

    IF NOT EXISTS (
        SELECT yc.MaNhanVien FROM @Ids a JOIN dbo.YEUCAUGIAONHAN yc ON yc.MaYeuCauGiaoNhan = a.MaYeuCau
        WHERE yc.MaNhanVien IS NOT NULL AND yc.TrangThaiGiaoNhan = N'Giao thành công'
        GROUP BY yc.MaNhanVien HAVING COUNT(*) = @Count
    ) THROW 50175, N'Mọi lượt phải đã giao thành công và cùng một Shipper.', 1;

    DECLARE @Ma VARCHAR(20);
    WHILE EXISTS (SELECT 1 FROM @Ids WHERE @Ma IS NULL OR MaYeuCau > @Ma)
    BEGIN
        SELECT @Ma = MIN(MaYeuCau) FROM @Ids WHERE @Ma IS NULL OR MaYeuCau > @Ma;
        EXEC dbo.sp_QuyTienThuHoVaoCa @Ma, @MaCaLamViec, @MaNhanVienThucHien, 0;
    END;

    SELECT yc.MaYeuCauGiaoNhan, yc.MaDonGiat, yc.SoTienThuHo, yc.MaCaThuHoiCOD, yc.ThoiDiemThuHoiCOD
    FROM @Ids a JOIN dbo.YEUCAUGIAONHAN yc ON yc.MaYeuCauGiaoNhan = a.MaYeuCau;
    SELECT * FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = @MaCaLamViec;
    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_XemTruocChotBangKeB2B
    @MaHopDong VARCHAR(20), @TuNgay DATE, @DenNgay DATE
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.HOPDONGB2B WHERE MaHopDong = @MaHopDong)
        THROW 50331, N'Không tìm thấy hợp đồng B2B.', 1;

    SELECT MaHopDong, SoHopDong, TenDonVi, TyLeChietKhau, HanMucCongNo, TrangThaiHopDong
    FROM dbo.HOPDONGB2B WHERE MaHopDong = @MaHopDong;

    DECLARE @DonTrongKy TABLE (
        MaDonGiat VARCHAR(20) PRIMARY KEY,
        ThoiDiemTao DATETIME2(0),
        TrangThaiDon NVARCHAR(30),
        TrangThaiThanhToan NVARCHAR(30),
        MaBangKeDaThuoc VARCHAR(20),
        TongTienDichVu DECIMAL(14,0),
        TongPhiGiaoNhan DECIMAL(14,0),
        TongTienThanhToan DECIMAL(14,0),
        LyDoLoai NVARCHAR(100)
    );

    INSERT INTO @DonTrongKy
    SELECT dg.MaDonGiat, dg.ThoiDiemTao, dg.TrangThaiDon, dg.TrangThaiThanhToan, dg.MaBangKe,
           dg.TongTienDichVu, dg.TongPhiGiaoNhan, dg.TongTienThanhToan,
           CASE WHEN dg.MaBangKe IS NOT NULL THEN N'Đã thuộc bảng kê ' + dg.MaBangKe
                WHEN dg.TrangThaiDon = N'Đã hủy' THEN N'Đơn đã hủy'
                WHEN dg.TrangThaiThanhToan <> N'Ghi nợ B2B' THEN N'Đơn chưa ở trạng thái Ghi nợ B2B'
                WHEN dg.ConChoCanKg <> 0 THEN N'Chưa cân đủ khối lượng Kg'
           END
    FROM dbo.vw_DonGiatSay_Nguon dg
    WHERE dg.MaHopDong = @MaHopDong
      AND CAST(dg.ThoiDiemTao AS DATE) BETWEEN @TuNgay AND @DenNgay;

    -- Đơn giá lúc lập đơn đã gồm chiết khấu. Chốt kỳ cộng tiền dịch vụ và phí giao nhận.
    SELECT MaDonGiat, ThoiDiemTao, TrangThaiDon, TrangThaiThanhToan,
           TongTienDichVu, TongPhiGiaoNhan, TongTienThanhToan,
           CAST(0 AS DECIMAL(14,0)) AS ChietKhauDuKien,
           CAST(TongTienDichVu + TongPhiGiaoNhan AS DECIMAL(14,0)) AS ThanhTienSauChietKhau
    FROM @DonTrongKy WHERE LyDoLoai IS NULL
    ORDER BY ThoiDiemTao, MaDonGiat;

    SELECT MaDonGiat, ThoiDiemTao, TrangThaiDon, TrangThaiThanhToan, MaBangKeDaThuoc,
           TongTienThanhToan, LyDoLoai
    FROM @DonTrongKy WHERE LyDoLoai IS NOT NULL
    ORDER BY ThoiDiemTao, MaDonGiat;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_XuatChiTietBangKeB2B
    @MaBangKe VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.BANGKECONGNOB2B WHERE MaBangKe = @MaBangKe)
        THROW 50336, N'Không tìm thấy bảng kê công nợ B2B.', 1;

    SELECT b.MaBangKe, h.SoHopDong, h.TenDonVi, b.TuNgay, b.DenNgay, h.TyLeChietKhau,
           d.MaDonGiat, d.ThoiDiemTao, d.TrangThaiDon, d.TongTienDichVu,
           d.TongPhiGiaoNhan, d.TongTienThanhToan, d.GhiChu
    FROM dbo.BANGKECONGNOB2B b
    JOIN dbo.HOPDONGB2B h ON h.MaHopDong = b.MaHopDong
    JOIN dbo.CHITIETBANGKEB2B c ON c.MaBangKe = b.MaBangKe
    JOIN dbo.vw_DonGiatSay_TongHop d ON d.MaDonGiat = c.MaDonGiat AND d.MaHopDong = b.MaHopDong
    WHERE b.MaBangKe = @MaBangKe
    ORDER BY d.ThoiDiemTao, d.MaDonGiat;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_BangDoChuyenKhoanB2C
    @TuNgay DATE, @DenNgay DATE
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SELECT d.MaDonGiat, t.NgayGiaoDich, d.ThoiDiemTao, d.TenKhachHang, d.SoDienThoaiKhach,
           d.MaCaLamViec, ca.TenCa, d.TongTienThanhToan, d.GhiChu
    FROM dbo.vw_DonGiatSay_TongHop d
    CROSS APPLY (VALUES (CAST(ISNULL(d.ThoiDiemThanhToan, d.ThoiDiemTao) AS DATE))) t(NgayGiaoDich)
    LEFT JOIN dbo.CALAMVIEC clv ON clv.MaCaLamViec = d.MaCaLamViec
    LEFT JOIN dbo.CA ca ON ca.MaCa = clv.MaCa
    WHERE d.TrangThaiThanhToan = N'Đã thanh toán'
      AND d.PhuongThucThanhToan = N'Chuyển khoản'
      AND d.TrangThaiDon <> N'Đã hủy'
      AND NOT EXISTS (SELECT 1 FROM dbo.DONGIATB2B b WHERE b.MaDonGiat = d.MaDonGiat)
      AND t.NgayGiaoDich BETWEEN @TuNgay AND @DenNgay
    ORDER BY t.NgayGiaoDich DESC, d.ThoiDiemTao DESC, d.MaDonGiat DESC;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_SoPhatSinhVatTu
    @MaVatTu VARCHAR(20) = NULL, @TuNgay DATE = NULL, @DenNgay DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    WITH PhatSinh AS (
        SELECT ct.MaVatTu, N'NHAP' AS LoaiPhatSinh, pn.MaPhieuNhap AS MaChungTu,
               pn.ThoiDiemNhap AS ThoiDiem, CAST(ct.SoLuongNhap AS DECIMAL(12,2)) AS SoLuongBienDong,
               ct.DonGiaNhap AS DonGia, ct.SoLuongNhap * ct.DonGiaNhap AS ThanhTien,
               ncc.TenNhaCungCap AS DoiTacHoacGhiChu
        FROM dbo.PHIEUNHAPVATTU pn
        JOIN dbo.CHITIETPHIEUNHAP ct ON ct.MaPhieuNhap = pn.MaPhieuNhap
        JOIN dbo.NHACUNGCAP ncc ON ncc.MaNhaCungCap = pn.MaNhaCungCap
        WHERE pn.TrangThaiDuyet = N'Đã duyệt'

        UNION ALL

        SELECT sd.MaVatTu, N'XUAT', sd.MaLanSuDung, sd.ThoiDiemCapNhat,
               -CAST(sd.SoLuongXuatDung AS DECIMAL(12,2)),
               CAST(0 AS DECIMAL(14,0)), CAST(0 AS DECIMAL(14,0)), nv.HoTen
        FROM dbo.SUDUNGVATTU sd
        JOIN dbo.NHANVIEN nv ON nv.MaNhanVien = sd.MaNhanVien
    )
    SELECT vt.MaVatTu, vt.TenVatTu, vt.DonViTinh, vt.SoLuongTon, p.LoaiPhatSinh,
           p.MaChungTu, p.ThoiDiem, p.SoLuongBienDong, p.DonGia, p.ThanhTien, p.DoiTacHoacGhiChu
    FROM PhatSinh p
    JOIN dbo.VATTU vt ON vt.MaVatTu = p.MaVatTu
    WHERE (@MaVatTu IS NULL OR p.MaVatTu = @MaVatTu)
      AND (@TuNgay IS NULL OR CAST(p.ThoiDiem AS DATE) >= @TuNgay)
      AND (@DenNgay IS NULL OR CAST(p.ThoiDiem AS DATE) <= @DenNgay)
    ORDER BY p.ThoiDiem DESC, p.MaChungTu DESC, vt.MaVatTu;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_RaPhieuNhapNghiTrung
    @SoNgayLanCan INT = 3
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @SoNgayLanCan IS NULL OR @SoNgayLanCan < 0
        THROW 50107, N'Số ngày lân cận không hợp lệ.', 1;

    DECLARE @HomNay DATE = CAST(SYSDATETIME() AS DATE);

    WITH ChuKyMatHang AS (
        SELECT ct.MaPhieuNhap, SUM(ct.SoLuongNhap * ct.DonGiaNhap) AS TongTienPhieu,
               STRING_AGG(CAST(CONCAT(ct.MaVatTu, ':', CAST(ct.SoLuongNhap AS VARCHAR(30)), ':',
                   CAST(ct.DonGiaNhap AS VARCHAR(30))) AS VARCHAR(MAX)), '|')
                   WITHIN GROUP (ORDER BY ct.MaVatTu) AS ChiTietMatHang
        FROM dbo.CHITIETPHIEUNHAP ct
        GROUP BY ct.MaPhieuNhap
    )
    SELECT pn1.MaPhieuNhap AS MaPhieuNhap1, pn1.TrangThaiDuyet AS TrangThai1, pn1.ThoiDiemNhap AS ThoiDiemNhap1,
           pn2.MaPhieuNhap AS MaPhieuNhap2, pn2.TrangThaiDuyet AS TrangThai2, pn2.ThoiDiemNhap AS ThoiDiemNhap2,
           pn1.MaNhaCungCap, ncc.TenNhaCungCap, c1.TongTienPhieu, c1.ChiTietMatHang,
           ABS(DATEDIFF(DAY, pn1.ThoiDiemNhap, pn2.ThoiDiemNhap)) AS ChenhLechNgay
    FROM dbo.PHIEUNHAPVATTU pn1
    JOIN dbo.PHIEUNHAPVATTU pn2 ON pn1.MaPhieuNhap < pn2.MaPhieuNhap
        AND pn1.MaNhaCungCap = pn2.MaNhaCungCap
    JOIN ChuKyMatHang c1 ON c1.MaPhieuNhap = pn1.MaPhieuNhap
    JOIN ChuKyMatHang c2 ON c2.MaPhieuNhap = pn2.MaPhieuNhap AND c2.ChiTietMatHang = c1.ChiTietMatHang
    JOIN dbo.NHACUNGCAP ncc ON ncc.MaNhaCungCap = pn1.MaNhaCungCap
    WHERE pn1.TrangThaiDuyet <> N'Đã hủy'
      AND pn2.TrangThaiDuyet <> N'Đã hủy'
      AND ABS(DATEDIFF(DAY, pn1.ThoiDiemNhap, pn2.ThoiDiemNhap)) <= @SoNgayLanCan
      AND (pn1.TrangThaiDuyet = N'Chờ duyệt' OR pn2.TrangThaiDuyet = N'Chờ duyệt'
           OR (DATEDIFF(DAY, pn1.ThoiDiemNhap, @HomNay) BETWEEN 0 AND @SoNgayLanCan
               AND DATEDIFF(DAY, pn2.ThoiDiemNhap, @HomNay) BETWEEN 0 AND @SoNgayLanCan))
    ORDER BY pn1.MaPhieuNhap, pn2.MaPhieuNhap;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_ChotBanKe2Hand
    @MaThanhLy VARCHAR(20), @MaNhanVien VARCHAR(20), @PhuongThucThanhToan NVARCHAR(30),
    @MaCaLamViec VARCHAR(20) = NULL, @GiaThanhLy DECIMAL(12,0) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien;
    BEGIN TRANSACTION;
    DECLARE @VaiTro NVARCHAR(30);
    SELECT @VaiTro = VaiTro FROM dbo.NHANVIEN WHERE MaNhanVien = @MaNhanVien AND TrangThaiLamViec = N'Đang làm việc';
    IF @VaiTro IS NULL OR @VaiTro NOT IN (N'Chủ tiệm', N'Nhân viên tại quầy')
        THROW 50155, N'Nhân viên không có quyền chốt bán.', 1;
    IF @PhuongThucThanhToan IS NULL OR @PhuongThucThanhToan NOT IN (N'Tiền mặt', N'Chuyển khoản') OR @GiaThanhLy <= 0
        THROW 50107, N'Giá bán hoặc phương thức thanh toán không hợp lệ.', 1;
    IF (@MaCaLamViec IS NOT NULL OR @PhuongThucThanhToan = N'Tiền mặt')
        AND NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
            WHERE MaCaLamViec = @MaCaLamViec AND TrangThaiChotCa = N'Đang mở'
                AND (MaNhanVien = @MaNhanVien OR @VaiTro = N'Chủ tiệm'))
        THROW 50132, N'Cần ca thu ngân đang mở.', 1;

    UPDATE dbo.THANHLYDOTON WITH (UPDLOCK, HOLDLOCK)
    SET TrangThaiKe2Hand = N'Đã bán', GiaThanhLy = COALESCE(@GiaThanhLy, GiaNiemYet),
        PhuongThucThanhToan = @PhuongThucThanhToan, MaCaLamViec = @MaCaLamViec, ThoiDiemBan = SYSDATETIME()
    WHERE MaThanhLy = @MaThanhLy AND TrangThaiKe2Hand = N'Đang bán';
    IF @@ROWCOUNT = 0 THROW 50282, N'Lô thanh lý không còn đang bán.', 1;
    INSERT dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, MaNhanVien)
    VALUES (N'Chốt bán Kệ 2hand', CONCAT(N'THANHLYDOTON:', @MaThanhLy), @MaNhanVien);
    SELECT * FROM dbo.THANHLYDOTON WHERE MaThanhLy = @MaThanhLy;
    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_GoNiemYetKe2Hand
    @MaThanhLy VARCHAR(20), @MaNhanVien VARCHAR(20), @HinhThucXuLy NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien;
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaNhanVien
        AND TrangThaiLamViec = N'Đang làm việc' AND VaiTro = N'Chủ tiệm')
        THROW 50280, N'Chỉ Chủ tiệm có quyền gỡ niêm yết.', 1;
    IF @HinhThucXuLy IS NULL OR @HinhThucXuLy NOT IN (N'Từ thiện', N'Tiêu hủy')
        THROW 50107, N'Hình thức xử lý không hợp lệ.', 1;

    UPDATE dbo.THANHLYDOTON WITH (UPDLOCK, HOLDLOCK)
    SET TrangThaiKe2Hand = N'Không bán', HinhThucXuLy = @HinhThucXuLy, GiaNiemYet = NULL,
        TieuDeCongKhai = NULL, MoTaCongKhai = NULL, TinhTrangDo = NULL
    WHERE MaThanhLy = @MaThanhLy AND TrangThaiKe2Hand = N'Đang bán';
    IF @@ROWCOUNT = 0 THROW 50282, N'Lô thanh lý không còn đang bán.', 1;
    INSERT dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, MaNhanVien)
    VALUES (N'Gỡ niêm yết Kệ 2hand', CONCAT(N'THANHLYDOTON:', @MaThanhLy), @MaNhanVien);
    SELECT * FROM dbo.THANHLYDOTON WHERE MaThanhLy = @MaThanhLy;
    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_HuyDatLichOnlineKhachHang
    @MaDatLich VARCHAR(20), @SoDienThoai VARCHAR(15), @MaKhachHang VARCHAR(20), @LyDoHuy NVARCHAR(255) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @TrangThai NVARCHAR(30);
    SELECT @TrangThai = TrangThaiDatLich FROM dbo.DATLICHONLINE WITH (UPDLOCK, HOLDLOCK)
    WHERE MaDatLich = @MaDatLich AND SoDienThoai = @SoDienThoai
      AND EXISTS (SELECT 1 FROM dbo.KHACHHANG WHERE MaKhachHang = @MaKhachHang AND SoDienThoai = @SoDienThoai);
    IF @TrangThai IS NULL THROW 50310, N'Không tìm thấy lịch đặt.', 1;
    IF @TrangThai <> N'Chờ xác nhận' THROW 50311, N'Lịch đặt đã được xử lý.', 1;
    UPDATE dbo.DATLICHONLINE SET TrangThaiDatLich = N'Đã hủy', NguoiHuy = N'Khách hàng',
        LyDoHuy = @LyDoHuy, ThoiDiemCapNhat = SYSDATETIME()
    OUTPUT inserted.MaDatLich, inserted.TrangThaiDatLich, inserted.NguoiHuy, inserted.LyDoHuy
    WHERE MaDatLich = @MaDatLich;
    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_CapNhatViTriKe
    @MaDonGiat VARCHAR(20), @ViTri NVARCHAR(30), @MaNhanVien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien;
    UPDATE dbo.DONGIATSAY SET ViTriKeLuuKho = @ViTri
    WHERE MaDonGiat = @MaDonGiat;
    IF @@ROWCOUNT = 0 THROW 50120, N'Không tìm thấy đơn giặt.', 1;
    SELECT @MaDonGiat AS MaDonGiat, @ViTri AS ViTriKeLuuKho;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_YeuCauGiaoTraPortal
    @MaTraCuu VARCHAR(32), @MaYeuCau VARCHAR(20), @DiaChi NVARCHAR(255),
    @SoDienThoai VARCHAR(15), @ThoiGianHen DATETIME2(0)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    SET @MaTraCuu = NULLIF(UPPER(LTRIM(RTRIM(@MaTraCuu))), '');
    DECLARE @MaDon VARCHAR(20), @Actor VARCHAR(20);
    SELECT TOP (1) @MaDon = dg.MaDonGiat, @Actor = dg.MaNhanVien
    FROM dbo.DONGIATSAY dg WITH (UPDLOCK, HOLDLOCK)
    WHERE (dg.MaTraCuu = @MaTraCuu OR dg.MaDonGiat = @MaTraCuu) AND dg.ThoiDiemTraDo IS NULL
      AND dg.TrangThaiDon NOT IN (N'Đã hủy', N'Đã trả hàng')
      AND (dg.TrangThaiDon = N'Chờ trả hàng' OR DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME()) >= 10)
      AND NOT EXISTS (SELECT 1 FROM dbo.THANHLYDOTON tl WHERE tl.MaDonGiat = dg.MaDonGiat)
      AND NOT EXISTS (SELECT 1 FROM dbo.DONGIATB2B b WHERE b.MaDonGiat = dg.MaDonGiat);
    IF @MaDon IS NULL THROW 50120, N'Không tìm thấy đơn có thể yêu cầu giao trả.', 1;
    EXEC dbo.sp_TaoYeuCauGiaoNhan @MaYeuCauGiaoNhan = @MaYeuCau, @MaDonGiat = @MaDon,
        @LoaiLuot = N'Giao trả tận nơi', @DiaChiLayGiao = @DiaChi, @SoDienThoaiNhan = @SoDienThoai,
        @ThoiGianHen = @ThoiGianHen, @ThuHoTienDon = 1, @GhiChu = N'Khách gửi yêu cầu qua mã tra cứu',
        @MaNhanVienThucHien = @Actor, @TraKetQua = 0;
    COMMIT;
    SELECT @MaYeuCau AS MaYeuCauGiaoNhan, 20000 AS PhiGiaoNhan;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_LuuSoDiaChiKhachHang
    @MaKhachHang VARCHAR(20), @SoDienThoai VARCHAR(15), @MaDiaChi VARCHAR(20),
    @ThaoTac CHAR(1), @Nhan NVARCHAR(50) = NULL, @DiaChi NVARCHAR(255) = NULL,
    @GhiChu NVARCHAR(255) = NULL, @CoGhiChu BIT = 0, @MacDinh BIT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM dbo.KHACHHANG WITH (UPDLOCK, HOLDLOCK)
        WHERE MaKhachHang = @MaKhachHang AND SoDienThoai = @SoDienThoai)
        THROW 50120, N'Không tìm thấy hồ sơ khách hàng.', 1;
    IF @ThaoTac <> 'I' AND NOT EXISTS (
        SELECT 1 FROM dbo.SODIACHIKHACHHANG WHERE MaDiaChi = @MaDiaChi AND MaKhachHang = @MaKhachHang
    ) THROW 50120, N'Không tìm thấy địa chỉ.', 1;

    IF @ThaoTac = 'D'
        DELETE dbo.SODIACHIKHACHHANG WHERE MaDiaChi = @MaDiaChi AND MaKhachHang = @MaKhachHang;
    ELSE
    BEGIN
        IF @MacDinh = 1
            UPDATE dbo.SODIACHIKHACHHANG SET LaMacDinh = 0
            WHERE MaKhachHang = @MaKhachHang AND LaMacDinh = 1 AND MaDiaChi <> @MaDiaChi;
        IF @ThaoTac = 'I'
            INSERT dbo.SODIACHIKHACHHANG (MaDiaChi, MaKhachHang, NhanDiaChi, DiaChiChiTiet, GhiChuDiaChi, LaMacDinh)
            VALUES (@MaDiaChi, @MaKhachHang, @Nhan, @DiaChi, @GhiChu, ISNULL(@MacDinh, 0));
        ELSE
            UPDATE dbo.SODIACHIKHACHHANG
            SET NhanDiaChi = COALESCE(@Nhan, NhanDiaChi), DiaChiChiTiet = COALESCE(@DiaChi, DiaChiChiTiet),
                GhiChuDiaChi = CASE WHEN @CoGhiChu = 1 THEN @GhiChu ELSE GhiChuDiaChi END,
                LaMacDinh = COALESCE(@MacDinh, LaMacDinh)
            WHERE MaDiaChi = @MaDiaChi AND MaKhachHang = @MaKhachHang;
    END;
    SELECT * FROM dbo.SODIACHIKHACHHANG WHERE MaDiaChi = @MaDiaChi AND MaKhachHang = @MaKhachHang;
    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_LuuDaiDienB2B
    @MaHopDong VARCHAR(20), @MaDaiDien VARCHAR(20), @MaNhanVien VARCHAR(20), @ThaoTac CHAR(1),
    @HoTen NVARCHAR(100) = NULL, @SoDienThoai VARCHAR(15) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien;
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaNhanVien AND VaiTro = N'Chủ tiệm'
        AND TrangThaiLamViec = N'Đang làm việc')
        THROW 50155, N'Chỉ Chủ tiệm có quyền quản lý đại diện.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.HOPDONGB2B WITH (UPDLOCK, HOLDLOCK) WHERE MaHopDong = @MaHopDong)
        THROW 50331, N'Không tìm thấy hợp đồng.', 1;
    IF @ThaoTac = 'I'
        INSERT dbo.DAIDIENB2B (MaDaiDien, MaHopDong, HoTen, SoDienThoai)
        VALUES (@MaDaiDien, @MaHopDong, @HoTen, @SoDienThoai);
    ELSE
    BEGIN
        UPDATE dbo.DAIDIENB2B
        SET HoTen = COALESCE(@HoTen, HoTen), SoDienThoai = COALESCE(@SoDienThoai, SoDienThoai),
            TrangThai = CASE WHEN @ThaoTac = 'D' THEN N'Đã thu hồi' ELSE TrangThai END
        WHERE MaDaiDien = @MaDaiDien AND MaHopDong = @MaHopDong AND TrangThai = N'Đang hoạt động';
        IF @@ROWCOUNT = 0 THROW 50331, N'Không tìm thấy đại diện đang hoạt động.', 1;
    END;
    INSERT dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, MaNhanVien)
    VALUES (CASE @ThaoTac WHEN 'I' THEN N'Cấp quyền đại diện B2B' WHEN 'D' THEN N'Thu hồi đại diện B2B'
        ELSE N'Cập nhật đại diện B2B' END, CONCAT(N'DAIDIENB2B:', @MaDaiDien), @MaNhanVien);
    SELECT * FROM dbo.DAIDIENB2B WHERE MaHopDong = @MaHopDong AND MaDaiDien = @MaDaiDien;
    COMMIT;
END;
GO

-- V3-12. Trung tâm cảnh báo dành cho Chủ tiệm
CREATE OR ALTER PROCEDURE dbo.sp_TrungTamCanhBaoChuTiem
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Today DATE = CAST(SYSDATETIME() AS DATE);

    SELECT TOP (15) *
    FROM dbo.vw_DonGiat_SLAUuTien
    WHERE IsQuaHan = 1 OR IsSapDenHan2Gio = 1
    ORDER BY ThoiGianHenTra, MaDonGiat;

    SELECT MaVatTu, TenVatTu, DonViTinh, SoLuongTon, MucTonToiThieu, BurnRate30Ngay, SoNgayConLaiDuKien
    FROM dbo.vw_ThongKe_DuBaoCanKho
    WHERE SoLuongTon <= MucTonToiThieu OR (BurnRate30Ngay > 0 AND SoNgayConLaiDuKien <= 14)
    ORDER BY CASE WHEN SoLuongTon <= MucTonToiThieu THEN 0 ELSE 1 END, SoNgayConLaiDuKien, MaVatTu;

    SELECT h.MaHopDong, h.SoHopDong, h.TenDonVi, h.NgayKetThuc,
        DATEDIFF(DAY, @Today, h.NgayKetThuc) AS SoNgayConLai,
        h.HanMucCongNo, h.TongCongNoHienTai, CAST(a.TyLe AS DECIMAL(19,6)) AS TyLeDungHanMuc,
        CASE WHEN h.NgayKetThuc <= DATEADD(DAY, 30, @Today) AND a.TyLe >= 0.8 THEN N'Sắp hết hạn và gần hạn mức công nợ'
             WHEN h.NgayKetThuc <= DATEADD(DAY, 30, @Today) THEN N'Sắp hết hạn hợp đồng'
             ELSE N'Đã sử dụng ít nhất 80% hạn mức công nợ' END AS LyDoCanhBao
    FROM dbo.vw_HopDongB2B_CongNo h
    CROSS APPLY (VALUES (h.TongCongNoHienTai * 1.0 / NULLIF(h.HanMucCongNo, 0))) a(TyLe)
    WHERE h.TrangThaiHopDong = N'Đang hiệu lực'
        AND (h.NgayKetThuc <= DATEADD(DAY, 30, @Today) OR a.TyLe >= 0.8)
    ORDER BY h.NgayKetThuc, h.MaHopDong;

    SELECT *
    FROM dbo.vw_DoiSoatCaLamViec
    WHERE TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát')
        AND NgayLamViec BETWEEN DATEADD(DAY, -13, @Today) AND @Today
        AND ISNULL(ChenhLechKet, 0) <> 0
    ORDER BY NgayLamViec DESC, MaCaLamViec;

    SELECT p.MaPhieuNhap, p.ThoiDiemNhap, p.TrangThaiDuyet, p.MaNhaCungCap, n.TenNhaCungCap,
        c.SoDongVatTu, COALESCE(c.TongTienPhieuNhap, 0) AS TongTienPhieuNhap
    FROM dbo.PHIEUNHAPVATTU p
    JOIN dbo.NHACUNGCAP n ON n.MaNhaCungCap = p.MaNhaCungCap
    CROSS APPLY (
        SELECT COUNT(*) AS SoDongVatTu, SUM(SoLuongNhap * DonGiaNhap) AS TongTienPhieuNhap
        FROM dbo.CHITIETPHIEUNHAP WHERE MaPhieuNhap = p.MaPhieuNhap
    ) c
    WHERE p.TrangThaiDuyet = N'Chờ duyệt'
    ORDER BY p.ThoiDiemNhap, p.MaPhieuNhap;
END;
GO
