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
-- 1. Tiếp nhận khách & tạo Đơn giặt sấy mới (+ giao nhận nguyên tử trong 1 transaction, idempotent - R02, R03, R07)
-- @ChiTietDichVuJson mẫu: '[{"MaDichVu":"DV_AQ_GS","SoLuong":0},{"MaDichVu":"DV_LH_SOMI","SoLuong":2}]'
-- @YeuCauGiaoNhanJson mẫu: '[{"MaYeuCauGiaoNhan":"YC...","LoaiLuot":"Lấy đồ tận nơi",...}]'
-- ----------------------------------------------------------------------------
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
    @Idempotent         BIT = 0,
    @HashYeuCau         CHAR(64) = NULL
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
            THROW 50155, N'Nhân viên lập đơn không tồn tại, không có quyền hoặc đã nghỉ/khóa.', 1;

        SET @MaDonGiat = NULLIF(LTRIM(RTRIM(@MaDonGiat)), '');
        IF @MaDonGiat IS NULL
            THROW 50100, N'Mã đơn giặt sấy không hợp lệ.', 1;

        -- Chuẩn hóa dấu vân tay nội dung yêu cầu (chống retry trùng mã nhưng khác khách/dịch vụ - Phase 0)
        DECLARE @EffectiveHash CHAR(64) = NULLIF(UPPER(LTRIM(RTRIM(@HashYeuCau))), '');
        IF @EffectiveHash IS NULL
        BEGIN
            SET @EffectiveHash = CONVERT(
                CHAR(64),
                HASHBYTES(
                    'SHA2_256',
                    CONCAT(
                        ISNULL(LTRIM(RTRIM(@HoTenKhach)), N''), N'|',
                        ISNULL(LTRIM(RTRIM(@SoDienThoaiKhach)), N''), N'|',
                        ISNULL(LTRIM(RTRIM(@DiaChiKhach)), N''), N'|',
                        ISNULL(LTRIM(RTRIM(@GhiChuDon)), N''), N'|',
                        ISNULL(@ChiTietDichVuJson, N''), N'|',
                        ISNULL(@YeuCauGiaoNhanJson, N'')
                    )
                ),
                2
            );
        END;

        -- Kiểm tra trùng mã / hỗ trợ gửi lại idempotent chỉ khi cùng nhân viên VÀ trùng nội dung nghiệp vụ
        DECLARE @ExistingOrderStaff VARCHAR(20);
        DECLARE @StoredHash CHAR(64);
        SELECT @ExistingOrderStaff = MaNhanVien
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        IF @ExistingOrderStaff IS NOT NULL
        BEGIN
            IF ISNULL(@Idempotent, 0) = 1 AND @ExistingOrderStaff = @MaNhanVienLap
            BEGIN
                SELECT @StoredHash = HashYeuCau
                FROM dbo.YEUCAULAPDON_IDEMPOTENCY WITH (UPDLOCK, HOLDLOCK)
                WHERE MaDonGiat = @MaDonGiat;

                IF @StoredHash IS NOT NULL AND @StoredHash = @EffectiveHash
                BEGIN
                    COMMIT TRANSACTION;
                    SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat;
                    RETURN;
                END;

                THROW 50108, N'Mã đơn giặt sấy đã tồn tại với nội dung khác. Vui lòng tạo mã đơn mới trước khi gửi lại.', 1;
            END;
            THROW 50105, N'Mã đơn giặt sấy đã tồn tại trên hệ thống.', 1;
        END;

        IF @ChiTietDichVuJson IS NULL OR ISJSON(@ChiTietDichVuJson) = 0
            THROW 50100, N'Danh sách dịch vụ gửi vào không đúng định dạng JSON.', 1;

        -- R07: Kiểm tra TOÀN BỘ dòng dịch vụ trước khi insert, không âm thầm bỏ sót qua INNER JOIN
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
            THROW 50106, N'Số lượng dịch vụ phải là số hợp lệ lớn hơn hoặc bằng 0.', 1;

        DECLARE @InvalidMaDV VARCHAR(20);
        SELECT TOP (1) @InvalidMaDV = p.MaDichVu
        FROM @ParsedItems p
        LEFT JOIN dbo.DICHVU dv ON p.MaDichVu = dv.MaDichVu
        WHERE dv.MaDichVu IS NULL OR dv.TrangThaiApDung <> N'Đang áp dụng'
        ORDER BY p.RowId;

        IF @InvalidMaDV IS NOT NULL
        BEGIN
            DECLARE @MsgBadDV NVARCHAR(300) = CONCAT(
                N'Dịch vụ [', @InvalidMaDV, N'] không tồn tại hoặc đã ngừng áp dụng. Vui lòng tải lại bảng giá.'
            );
            THROW 50104, @MsgBadDV, 1;
        END;

        -- R07: Dịch vụ tính theo Chiếc (Là hơi) bắt buộc là số nguyên dương >= 1 ngay lúc nhận
        IF EXISTS (
            SELECT 1
            FROM @ParsedItems p
            INNER JOIN dbo.DICHVU dv ON p.MaDichVu = dv.MaDichVu
            WHERE dv.DonViTinh = N'Chiếc'
              AND (p.SoLuong < 1 OR p.SoLuong <> FLOOR(p.SoLuong))
        )
            THROW 50101, N'Dịch vụ tính theo Chiếc (Là hơi) bắt buộc nhập số nguyên dương >= 1 ngay khi nhận đồ.', 1;

        -- R02 & R03: Kiểm tra toàn bộ danh sách lượt giao nhận (nếu có) trước khi ghi bất kỳ bảng nào
        DECLARE @ParsedDeliveries TABLE (
            RowId               INT IDENTITY(1, 1) PRIMARY KEY,
            MaYeuCauGiaoNhan    VARCHAR(20) NULL,
            LoaiLuot            NVARCHAR(30) NULL,
            DiaChiLayGiao       NVARCHAR(255) NULL,
            SoDienThoaiNhan     VARCHAR(15) NULL,
            ThoiGianHen         DATETIME2(0) NULL,
            MaNhanVienShipper   VARCHAR(20) NULL,
            ThuHoTienDon        BIT NOT NULL DEFAULT (0),
            GhiChu              NVARCHAR(255) NULL
        );

        SET @YeuCauGiaoNhanJson = NULLIF(LTRIM(RTRIM(@YeuCauGiaoNhanJson)), N'');
        IF @YeuCauGiaoNhanJson IS NOT NULL
        BEGIN
            IF ISJSON(@YeuCauGiaoNhanJson) = 0
                THROW 50107, N'Danh sách yêu cầu giao nhận không đúng định dạng JSON.', 1;

            INSERT INTO @ParsedDeliveries (
                MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan,
                ThoiGianHen, MaNhanVienShipper, ThuHoTienDon, GhiChu
            )
            SELECT
                NULLIF(LTRIM(RTRIM(d.MaYeuCauGiaoNhan)), ''),
                NULLIF(LTRIM(RTRIM(d.LoaiLuot)), N''),
                NULLIF(LTRIM(RTRIM(d.DiaChiLayGiao)), N''),
                NULLIF(LTRIM(RTRIM(d.SoDienThoaiNhan)), ''),
                d.ThoiGianHen,
                NULLIF(LTRIM(RTRIM(d.MaNhanVienShipper)), ''),
                ISNULL(d.ThuHoTienDon, 0),
                NULLIF(LTRIM(RTRIM(d.GhiChu)), N'')
            FROM OPENJSON(@YeuCauGiaoNhanJson)
            WITH (
                MaYeuCauGiaoNhan  VARCHAR(20)   '$.MaYeuCauGiaoNhan',
                LoaiLuot          NVARCHAR(30)  '$.LoaiLuot',
                DiaChiLayGiao     NVARCHAR(255) '$.DiaChiLayGiao',
                SoDienThoaiNhan   VARCHAR(15)   '$.SoDienThoaiNhan',
                ThoiGianHen       DATETIME2(0)  '$.ThoiGianHen',
                MaNhanVienShipper VARCHAR(20)   '$.MaNhanVienShipper',
                ThuHoTienDon      BIT           '$.ThuHoTienDon',
                GhiChu            NVARCHAR(255) '$.GhiChu'
            ) d;

            IF EXISTS (
                SELECT 1 FROM @ParsedDeliveries
                WHERE LoaiLuot IS NULL OR LoaiLuot NOT IN (N'Lấy đồ tận nơi', N'Giao trả tận nơi')
            )
                THROW 50107, N'Loại lượt giao nhận không hợp lệ (chỉ chấp nhận Lấy đồ tận nơi hoặc Giao trả tận nơi).', 1;

            IF EXISTS (
                SELECT 1 FROM @ParsedDeliveries
                WHERE DiaChiLayGiao IS NULL OR SoDienThoaiNhan IS NULL OR ThoiGianHen IS NULL
            )
                THROW 50107, N'Thiếu địa chỉ, số điện thoại nhận hoặc thời gian hẹn cho yêu cầu giao nhận.', 1;

            IF EXISTS (SELECT LoaiLuot FROM @ParsedDeliveries GROUP BY LoaiLuot HAVING COUNT(*) > 1)
                THROW 50172, N'Mỗi đơn giặt chỉ được có tối đa 1 lượt Lấy đồ tận nơi và 1 lượt Giao trả tận nơi.', 1;

            IF EXISTS (
                SELECT 1 FROM @ParsedDeliveries
                WHERE ThuHoTienDon = 1 AND LoaiLuot <> N'Giao trả tận nơi'
            )
                THROW 50143, N'Chỉ được bật thu hộ COD đối với lượt Giao trả tận nơi.', 1;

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
                THROW 50174, N'Nhân viên giao hàng được phân công không tồn tại hoặc đã ngừng làm việc.', 1;
        END;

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

        -- Tạo đơn giặt sấy ở trạng thái Nhận đồ (tự cấp mã QR tra cứu MaTraCuu ngẫu nhiên)
        DECLARE @MaTraCuuMoi VARCHAR(32) = UPPER(LEFT(REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', ''), 16));
        INSERT INTO dbo.DONGIATSAY (
            MaDonGiat, MaTraCuu, ThoiDiemTao, ThoiGianHenTra, TrangThaiDon,
            TrangThaiThanhToan, GhiChu, MaKhachHang, MaNhanVien
        )
        VALUES (
            @MaDonGiat, @MaTraCuuMoi, SYSDATETIME(), @ThoiGianHenTra, N'Nhận đồ',
            N'Chưa thanh toán', @GhiChuDon, @MaKhachHang, @MaNhanVienLap
        );

        -- Lưu dấu vân tay nội dung yêu cầu để xác thực chính xác khi retry
        INSERT INTO dbo.YEUCAULAPDON_IDEMPOTENCY (MaDonGiat, MaNhanVien, HashYeuCau)
        VALUES (@MaDonGiat, @MaNhanVienLap, @EffectiveHash);

        -- Lưu chi tiết đơn giặt và sao chép DonGiaNiemYet hiện hành vào DonGiaApDung
        INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung)
        SELECT
            @MaDonGiat,
            dv.MaDichVu,
            p.SoLuong,
            dv.DonGiaNiemYet
        FROM @ParsedItems p
        INNER JOIN dbo.DICHVU dv ON p.MaDichVu = dv.MaDichVu;

        -- Lưu toàn bộ lượt giao nhận trong cùng 1 transaction (nếu có)
        IF EXISTS (SELECT 1 FROM @ParsedDeliveries)
        BEGIN
            UPDATE @ParsedDeliveries
            SET MaYeuCauGiaoNhan = 'YC' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss')
                + RIGHT('0' + CAST(RowId AS VARCHAR(2)), 2)
                + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 2)
            WHERE MaYeuCauGiaoNhan IS NULL;

            INSERT INTO dbo.YEUCAUGIAONHAN (
                MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan,
                ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan,
                GhiChu, MaDonGiat, MaNhanVien
            )
            SELECT
                pd.MaYeuCauGiaoNhan,
                pd.LoaiLuot,
                pd.DiaChiLayGiao,
                pd.SoDienThoaiNhan,
                pd.ThoiGianHen,
                CAST(20000 AS DECIMAL(12, 0)),
                CAST(0 AS DECIMAL(14, 0)),
                IIF(pd.LoaiLuot = N'Lấy đồ tận nơi', N'Chờ lấy đồ', N'Chờ giao trả'),
                pd.GhiChu,
                @MaDonGiat,
                pd.MaNhanVienShipper
            FROM @ParsedDeliveries pd;

            -- Cập nhật SoTienThuHo sau khi đã insert đủ mọi lượt để tổng gồm cả phí lấy + phí giao
            IF EXISTS (SELECT 1 FROM @ParsedDeliveries WHERE ThuHoTienDon = 1)
            BEGIN
                DECLARE @TongThuHoMoi DECIMAL(14, 0) = dbo.fn_TinhTongThanhToan(@MaDonGiat);
                UPDATE yc
                SET yc.SoTienThuHo = @TongThuHoMoi,
                    yc.ThoiDiemCapNhat = SYSDATETIME()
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

-- ----------------------------------------------------------------------------
-- 2. Cập nhật cân nặng thực tế sau khi giặt xong (chỉ dịch vụ Kg, khóa sau giao/thanh toán/hủy - R03, R07, R09)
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

        IF @SoLuong IS NULL OR @SoLuong <= 0
            THROW 50110, N'Khối lượng/số lượng cập nhật sau giặt phải lớn hơn 0.', 1;

        DECLARE @TrangThaiDon_KL NVARCHAR(30), @TrangThaiTT_KL NVARCHAR(30);
        SELECT @TrangThaiDon_KL = TrangThaiDon, @TrangThaiTT_KL = TrangThaiThanhToan
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        IF @TrangThaiTT_KL IS NULL
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        IF @TrangThaiTT_KL = N'Đã thanh toán'
            THROW 50111, N'Không thể sửa khối lượng của đơn giặt đã hoàn tất thanh toán.', 1;

        IF @TrangThaiDon_KL IN (N'Đã hủy', N'Đã trả hàng')
            THROW 50113, N'Không thể sửa khối lượng của đơn giặt đã hủy hoặc đã trả hàng.', 1;

        -- R03: Cố định số tiền sau khi shipper đã xác nhận Giao thành công (tránh lệch khoản COD đã thu)
        IF EXISTS (
            SELECT 1
            FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
            WHERE MaDonGiat = @MaDonGiat
              AND LoaiLuot = N'Giao trả tận nơi'
              AND TrangThaiGiaoNhan = N'Giao thành công'
        )
            THROW 50114, N'Đơn giặt đã được shipper xác nhận Giao thành công, không thể sửa cân nặng làm lệch khoản thu hộ COD.', 1;

        DECLARE @DonViTinhLine NVARCHAR(20);
        SELECT @DonViTinhLine = dv.DonViTinh
        FROM dbo.CHITIETDONGIAT ct
        INNER JOIN dbo.DICHVU dv ON ct.MaDichVu = dv.MaDichVu
        WHERE ct.MaDonGiat = @MaDonGiat AND ct.MaDichVu = @MaDichVu;

        IF @DonViTinhLine IS NULL
            THROW 50112, N'Không tìm thấy dòng dịch vụ tương ứng trong đơn giặt.', 1;

        -- R07: Procedure cân sau giặt chỉ áp dụng cho dịch vụ tính theo Kg
        IF @DonViTinhLine <> N'Kg'
            THROW 50115, N'Chức năng cập nhật cân nặng sau giặt chỉ áp dụng cho dịch vụ tính theo Kg.', 1;

        UPDATE dbo.CHITIETDONGIAT
        SET SoLuong = @SoLuong
        WHERE MaDonGiat = @MaDonGiat AND MaDichVu = @MaDichVu;

        -- R09: Nếu giảm cân làm trần 10x phí dịch vụ thấp hơn tổng bồi thường đang chờ/đã đền thì từ chối
        DECLARE @TongBoiThuongHienCo DECIMAL(14, 0) = (
            SELECT ISNULL(SUM(MucTienBoiThuong), 0)
            FROM dbo.SUCOBOITHUONG WITH (UPDLOCK, HOLDLOCK)
            WHERE MaDonGiat = @MaDonGiat AND TrangThaiXuLy <> N'Từ chối'
        );
        IF @TongBoiThuongHienCo > (10 * dbo.fn_TinhTongTienDichVu(@MaDonGiat))
            THROW 50116, N'Không thể giảm khối lượng vì sẽ làm tổng tiền bồi thường hiện có vượt quá trần 10 lần phí dịch vụ.', 1;

        -- Đồng bộ lại số tiền thu hộ COD của lượt giao trả chưa hoàn thành (nếu có bật thu hộ)
        UPDATE dbo.YEUCAUGIAONHAN
        SET SoTienThuHo = dbo.fn_TinhTongThanhToan(@MaDonGiat),
            ThoiDiemCapNhat = SYSDATETIME()
        WHERE MaDonGiat = @MaDonGiat
          AND LoaiLuot = N'Giao trả tận nơi'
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
-- 3. Chuyển đổi trạng thái xử lý Đơn giặt sấy (Khóa UPDLOCK/HOLDLOCK + Ma trận trạng thái + Idempotent - R04)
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

        IF @TrangThaiMoi IS NULL
           OR @TrangThaiMoi NOT IN (N'Nhận đồ', N'Thực hiện dịch vụ', N'Chờ trả hàng', N'Đã trả hàng', N'Đã hủy')
            THROW 50125, N'Trạng thái đơn giặt mới không hợp lệ.', 1;

        -- R04: Khóa dòng đơn giặt để đồng bộ tuyệt đối với sp_ThanhToanDonGiat & sp_QuyTienThuHoVaoCa
        DECLARE @TrangThaiCu NVARCHAR(30), @TrangThaiTT NVARCHAR(30), @DonMaHopDong VARCHAR(20), @DonMaBangKe VARCHAR(20);
        SELECT @TrangThaiCu = TrangThaiDon, @TrangThaiTT = TrangThaiThanhToan, @DonMaHopDong = MaHopDong, @DonMaBangKe = MaBangKe
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        IF @TrangThaiCu IS NULL
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        -- Idempotent repeat: giữ nguyên dữ liệu & không ghi đè ThoiDiemTraDo
        IF @TrangThaiCu = @TrangThaiMoi
        BEGIN
            COMMIT TRANSACTION;
            SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonGiat;
            RETURN;
        END;

        IF @TrangThaiCu = N'Đã hủy'
            THROW 50123, N'Đơn giặt đã hủy, không thể chuyển sang trạng thái khác.', 1;

        -- Không cho hủy đơn đã thanh toán, đã trả hàng, đã chốt bảng kê B2B hoặc đã giao thành công cho khách
        IF @TrangThaiMoi = N'Đã hủy'
        BEGIN
            IF @TrangThaiTT = N'Đã thanh toán' OR @TrangThaiCu = N'Đã trả hàng' OR @DonMaBangKe IS NOT NULL
                THROW 50124, N'Không thể hủy đơn giặt đã thanh toán, đã chốt bảng kê B2B hoặc đã trả hàng.', 1;

            IF EXISTS (
                SELECT 1
                FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
                WHERE MaDonGiat = @MaDonGiat
                  AND LoaiLuot = N'Giao trả tận nơi'
                  AND TrangThaiGiaoNhan = N'Giao thành công'
            )
                THROW 50126, N'Không thể hủy đơn giặt đã được shipper giao thành công cho khách.', 1;
        END
        ELSE
        BEGIN
            IF @TrangThaiCu = N'Đã trả hàng'
                THROW 50125, N'Đơn giặt đã hoàn tất trả hàng, không thể chuyển sang trạng thái khác.', 1;
            -- Chặn đi lùi trong quy trình trạng thái (Nhận đồ -> Thực hiện dịch vụ -> Chờ trả hàng -> Đã trả hàng)
            DECLARE @StepCu INT = CASE @TrangThaiCu
                WHEN N'Nhận đồ' THEN 1
                WHEN N'Thực hiện dịch vụ' THEN 2
                WHEN N'Chờ trả hàng' THEN 3
                ELSE 4
            END;
            DECLARE @StepMoi INT = CASE @TrangThaiMoi
                WHEN N'Nhận đồ' THEN 1
                WHEN N'Thực hiện dịch vụ' THEN 2
                WHEN N'Chờ trả hàng' THEN 3
                ELSE 4
            END;

            IF @StepMoi < @StepCu
                THROW 50125, N'Không thể chuyển ngược trạng thái đơn giặt về bước trước đó.', 1;
        END;

        -- Muốn chuyển sang Chờ trả hàng hoặc Đã trả hàng, mọi dịch vụ phải có số lượng > 0
        IF @TrangThaiMoi IN (N'Chờ trả hàng', N'Đã trả hàng')
           AND EXISTS (
               SELECT 1 FROM dbo.CHITIETDONGIAT
               WHERE MaDonGiat = @MaDonGiat AND SoLuong <= 0
           )
            THROW 50121, N'Vui lòng cập nhật đầy đủ khối lượng cân sau giặt cho tất cả dịch vụ trước khi chờ trả/trả đồ.', 1;

        -- Muốn trả đồ cho khách B2C, đơn phải đã thanh toán (riêng đơn hợp đồng B2B được trả đồ theo cơ chế Ghi nợ B2B)
        IF @TrangThaiMoi = N'Đã trả hàng'
           AND @TrangThaiTT <> N'Đã thanh toán'
           AND NOT (@DonMaHopDong IS NOT NULL AND @TrangThaiTT = N'Ghi nợ B2B')
            THROW 50122, N'Cửa hàng không áp dụng ghi nợ. Vui lòng thu tiền đơn giặt trước khi xác nhận Đã trả hàng.', 1;

        UPDATE dbo.DONGIATSAY
        SET TrangThaiDon = @TrangThaiMoi,
            ThoiDiemTraDo = CASE
                WHEN @TrangThaiMoi = N'Đã trả hàng' THEN COALESCE(ThoiDiemTraDo, SYSDATETIME())
                ELSE ThoiDiemTraDo
            END
        WHERE MaDonGiat = @MaDonGiat;

        -- Nếu hủy đơn thì đưa mọi khoản thu hộ COD chưa giao về 0
        IF @TrangThaiMoi = N'Đã hủy'
        BEGIN
            UPDATE dbo.YEUCAUGIAONHAN
            SET SoTienThuHo = 0,
                ThoiDiemCapNhat = SYSDATETIME()
            WHERE MaDonGiat = @MaDonGiat
              AND SoTienThuHo > 0;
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

        IF @PhuongThucThanhToan NOT IN (N'Tiền mặt', N'Chuyển khoản', N'Ví thành viên')
            THROW 50135, N'Phương thức thanh toán không hợp lệ (chỉ chấp nhận Tiền mặt, Chuyển khoản hoặc Ví thành viên).', 1;

        DECLARE @DonTrangThai NVARCHAR(30), @DonTrangThaiTT NVARCHAR(30), @DonMaKhach VARCHAR(20);
        SELECT @DonTrangThai = TrangThaiDon, @DonTrangThaiTT = TrangThaiThanhToan, @DonMaKhach = MaKhachHang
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

        DECLARE @TongPhaiThu DECIMAL(14, 0) = dbo.fn_TinhTongThanhToan(@MaDonGiat);

        -- Thanh toán bằng Ví thành viên: khóa độc quyền TAIKHOANTHANHVIEN, kiểm tra đủ số dư và ghi sổ cái GIAODICHVI
        IF @PhuongThucThanhToan = N'Ví thành viên' AND @TongPhaiThu > 0
        BEGIN
            DECLARE @SoDuHienTai DECIMAL(14, 0);
            SELECT @SoDuHienTai = SoDuVi
            FROM dbo.TAIKHOANTHANHVIEN WITH (UPDLOCK, HOLDLOCK)
            WHERE MaKhachHang = @DonMaKhach;

            IF @SoDuHienTai IS NULL OR @SoDuHienTai < @TongPhaiThu
                THROW 50301, N'Số dư ví thành viên của khách hàng không đủ để thanh toán đơn giặt này.', 1;

            DECLARE @SoDuMoi DECIMAL(14, 0) = @SoDuHienTai - @TongPhaiThu;
            UPDATE dbo.TAIKHOANTHANHVIEN
            SET SoDuVi = @SoDuMoi,
                NgayCapNhat = SYSDATETIME()
            WHERE MaKhachHang = @DonMaKhach;

            INSERT INTO dbo.GIAODICHVI (
                MaGiaoDich, MaKhachHang, LoaiGiaoDich, SoTien, SoDiemThayDoi, SoDuSauGiaoDich,
                PhuongThucThanhToan, MaDonGiat, MaCaLamViec, MaNhanVien, GhiChu
            )
            VALUES (
                'GDV' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 4),
                @DonMaKhach, N'Thanh toán đơn', -@TongPhaiThu, 0, @SoDuMoi,
                N'Ví thành viên', @MaDonGiat, @MaCaLamViec, @MaNhanVienThucHien,
                CONCAT(N'Thanh toán đơn giặt ', @MaDonGiat, N' từ Ví thành viên')
            );
        END;

        UPDATE dbo.DONGIATSAY
        SET TrangThaiThanhToan = N'Đã thanh toán',
            PhuongThucThanhToan = @PhuongThucThanhToan,
            ThoiDiemThanhToan = SYSDATETIME(),
            MaCaLamViec = @MaCaLamViec,
            TrangThaiDon = CASE WHEN @TraDoNgay = 1 THEN N'Đã trả hàng' ELSE TrangThaiDon END,
            ThoiDiemTraDo = CASE WHEN @TraDoNgay = 1 THEN SYSDATETIME() ELSE ThoiDiemTraDo END
        WHERE MaDonGiat = @MaDonGiat;

        -- Tích điểm thành viên tự động (10.000đ = 1 điểm; >= 50 điểm -> Bạc, >= 150 điểm -> Vàng)
        DECLARE @DiemCong INT = CAST(FLOOR(@TongPhaiThu / 10000.0) AS INT);
        IF @DiemCong > 0 AND @DonMaKhach IS NOT NULL
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM dbo.TAIKHOANTHANHVIEN WITH (UPDLOCK, HOLDLOCK) WHERE MaKhachHang = @DonMaKhach)
            BEGIN
                INSERT INTO dbo.TAIKHOANTHANHVIEN (MaKhachHang, HangThanhVien, DiemTichLuy, SoDuVi)
                VALUES (@DonMaKhach, N'Đồng', 0, 0);
            END;

            DECLARE @DiemMoi INT, @SoDuHienTai2 DECIMAL(14, 0), @HangMoi NVARCHAR(20);
            SELECT @DiemMoi = DiemTichLuy + @DiemCong, @SoDuHienTai2 = SoDuVi
            FROM dbo.TAIKHOANTHANHVIEN WITH (UPDLOCK, HOLDLOCK)
            WHERE MaKhachHang = @DonMaKhach;

            SET @HangMoi = CASE
                WHEN @DiemMoi >= 150 THEN N'Vàng'
                WHEN @DiemMoi >= 50  THEN N'Bạc'
                ELSE N'Đồng'
            END;

            UPDATE dbo.TAIKHOANTHANHVIEN
            SET DiemTichLuy = @DiemMoi,
                HangThanhVien = @HangMoi,
                NgayCapNhat = SYSDATETIME()
            WHERE MaKhachHang = @DonMaKhach;

            INSERT INTO dbo.GIAODICHVI (
                MaGiaoDich, MaKhachHang, LoaiGiaoDich, SoTien, SoDiemThayDoi, SoDuSauGiaoDich,
                PhuongThucThanhToan, MaDonGiat, MaCaLamViec, MaNhanVien, GhiChu
            )
            VALUES (
                'GDV' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 4),
                @DonMaKhach, N'Tích điểm', 0, @DiemCong, @SoDuHienTai2,
                @PhuongThucThanhToan, @MaDonGiat, @MaCaLamViec, @MaNhanVienThucHien,
                CONCAT(N'Tích ', @DiemCong, N' điểm từ đơn ', @MaDonGiat, N' (Hạng: ', @HangMoi, N')')
            );
        END;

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
-- 6. Tạo Yêu cầu giao nhận tận nơi (đồng giá 20.000đ/lượt, tối đa 1 lượt mỗi loại, đồng bộ COD - R03)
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

        IF @LoaiLuot IS NULL OR @LoaiLuot NOT IN (N'Lấy đồ tận nơi', N'Giao trả tận nơi')
            THROW 50139, N'Loại lượt giao nhận không hợp lệ (chỉ chấp nhận Lấy đồ tận nơi hoặc Giao trả tận nơi).', 1;

        SET @MaNhanVienShipper = NULLIF(LTRIM(RTRIM(@MaNhanVienShipper)), '');
        IF @MaNhanVienShipper IS NOT NULL
           AND NOT EXISTS (
               SELECT 1 FROM dbo.NHANVIEN
               WHERE MaNhanVien = @MaNhanVienShipper
                 AND VaiTro = N'Nhân viên giao hàng'
                 AND TrangThaiLamViec = N'Đang làm việc'
           )
            THROW 50174, N'Nhân viên giao hàng được phân công không tồn tại hoặc đã ngừng làm việc.', 1;

        DECLARE @TrangThaiDon NVARCHAR(30), @TrangThaiTT NVARCHAR(30);
        SELECT @TrangThaiDon = TrangThaiDon, @TrangThaiTT = TrangThaiThanhToan
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;
        IF @TrangThaiTT IS NULL
            THROW 50140, N'Không tìm thấy mã đơn giặt sấy để liên kết giao nhận.', 1;

        IF @TrangThaiDon = N'Đã hủy'
            THROW 50142, N'Không thể tạo yêu cầu giao nhận cho đơn giặt đã hủy.', 1;

        -- R2: Chặn phát sinh thêm phí giao nhận sau khi đơn đã thanh toán
        IF @TrangThaiTT = N'Đã thanh toán'
            THROW 50144, N'Đơn giặt đã thanh toán, không thể phát sinh thêm phí giao nhận vào đơn này.', 1;

        IF @TrangThaiDon = N'Đã trả hàng'
            THROW 50173, N'Đơn giặt đã hoàn tất trả hàng, không thể phát sinh thêm yêu cầu giao nhận.', 1;

        -- R03: Chỉ cho phép bật thu hộ COD trên lượt Giao trả tận nơi
        IF @ThuHoTienDon = 1 AND @LoaiLuot <> N'Giao trả tận nơi'
            THROW 50143, N'Chỉ được bật thu hộ COD đối với lượt Giao trả tận nơi.', 1;

        -- N2: Mỗi đơn chỉ được có tối đa 1 lượt giữ khoản thu hộ COD (> 0)
        IF @ThuHoTienDon = 1
           AND EXISTS (
               SELECT 1
               FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
               WHERE MaDonGiat = @MaDonGiat AND SoTienThuHo > 0
           )
            THROW 50149, N'Đơn giặt này đã có một lượt giao nhận giữ khoản thu hộ COD. Không thể tạo thêm lượt thu hộ thứ hai.', 1;

        -- R03: Chặn phát sinh thêm lượt giao nhận sau khi đơn đã có lượt Giao trả thành công (tránh làm lệch COD đã thu)
        IF EXISTS (
            SELECT 1
            FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
            WHERE MaDonGiat = @MaDonGiat
              AND LoaiLuot = N'Giao trả tận nơi'
              AND TrangThaiGiaoNhan = N'Giao thành công'
        )
            THROW 50173, N'Đơn giặt đã có lượt giao trả hoàn tất, không thể tạo thêm phí giao nhận mới.', 1;

        -- R03: Mỗi đơn chỉ có tối đa 1 lượt Lấy đồ và 1 lượt Giao trả (nếu giao thất bại thì cập nhật lại chính bản ghi đó)
        IF EXISTS (
            SELECT 1
            FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
            WHERE MaDonGiat = @MaDonGiat AND LoaiLuot = @LoaiLuot
        )
            THROW 50172, N'Đơn giặt này đã có yêu cầu giao nhận cùng loại lượt. Vui lòng cập nhật lại lượt hiện có.', 1;

        DECLARE @PhiMacDinh DECIMAL(12, 0) = 20000;
        DECLARE @TrangThaiKhoiTao NVARCHAR(40) = IIF(@LoaiLuot = N'Lấy đồ tận nơi', N'Chờ lấy đồ', N'Chờ giao trả');

        -- Insert yêu cầu trước để phí ship 20.000đ được cộng vào tổng thanh toán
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

        -- R03: Đồng bộ lại COD cho chính lượt vừa tạo (nếu bật thu hộ) HOẶC lượt giao COD đang mở khác của cùng đơn
        -- (đảm bảo tạo lượt Giao trước rồi bổ sung lượt Lấy hay ngược lại đều cho cùng tổng tiền thu hộ)
        DECLARE @TongThanhToanMoi DECIMAL(14, 0) = dbo.fn_TinhTongThanhToan(@MaDonGiat);
        UPDATE dbo.YEUCAUGIAONHAN
        SET SoTienThuHo = @TongThanhToanMoi,
            ThoiDiemCapNhat = SYSDATETIME()
        WHERE MaDonGiat = @MaDonGiat
          AND LoaiLuot = N'Giao trả tận nơi'
          AND TrangThaiGiaoNhan <> N'Giao thành công'
          AND (
              (MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan AND @ThuHoTienDon = 1)
              OR SoTienThuHo > 0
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
-- 9. Chủ tiệm điều chỉnh Bảng giá dịch vụ (Phiên bản hóa DICHVU khi đổi giá sàn để bảo toàn tiền lịch sử - R01, R07)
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
            WHERE MaNhanVien = @MaChuTiem
              AND VaiTro = N'Chủ tiệm'
              AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50170, N'Chỉ Chủ tiệm đang làm việc mới có quyền điều chỉnh bảng giá niêm yết.', 1;

        IF @DonGiaMoi IS NULL OR @DonGiaMoi <= 0 OR @MucGiaToiThieuMoi IS NULL OR @MucGiaToiThieuMoi < 0
            THROW 50191, N'Đơn giá mới phải lớn hơn 0 và mức giá tối thiểu phải lớn hơn hoặc bằng 0.', 1;

        DECLARE @NhomDichVu NVARCHAR(30),
                @TenDichVu  NVARCHAR(100),
                @DonViTinh  NVARCHAR(20),
                @GiaCu      DECIMAL(12, 0),
                @GiaSanCu   DECIMAL(12, 0);

        SELECT
            @NhomDichVu = NhomDichVu,
            @TenDichVu  = TenDichVu,
            @DonViTinh  = DonViTinh,
            @GiaCu      = DonGiaNiemYet,
            @GiaSanCu   = MucGiaToiThieu
        FROM dbo.DICHVU WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDichVu = @MaDichVu;

        IF @GiaCu IS NULL
            THROW 50171, N'Không tìm thấy mã dịch vụ cần cập nhật.', 1;

        -- R07: Dịch vụ tính theo Chiếc bắt buộc MucGiaToiThieu = 0
        IF @DonViTinh = N'Chiếc' AND @MucGiaToiThieuMoi <> 0
            THROW 50191, N'Dịch vụ tính theo Chiếc (Là hơi) không áp dụng giá sàn tối thiểu (phải bằng 0).', 1;

        DECLARE @DaSuDungTrongDon BIT = CASE
            WHEN EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT WHERE MaDichVu = @MaDichVu) THEN 1
            ELSE 0
        END;

        -- R01: Nếu đổi giá sàn (MucGiaToiThieu) của dịch vụ đã có đơn lịch sử tham chiếu:
        -- Giữ nguyên bản ghi cũ (chuyển sang Ngừng áp dụng) và tạo phiên bản MaDichVu mới để không làm lệch tiền đơn cũ!
        IF @MucGiaToiThieuMoi <> @GiaSanCu AND @DaSuDungTrongDon = 1
        BEGIN
            DECLARE @BaseCode VARCHAR(20) = @MaDichVu;
            DECLARE @VerPos INT = PATINDEX('%[_]V[0-9]%', @BaseCode);
            IF @VerPos > 1 AND RIGHT(@BaseCode, LEN(@BaseCode) - @VerPos - 1) NOT LIKE '%[^0-9]%'
                SET @BaseCode = LEFT(@BaseCode, @VerPos - 1);

            DECLARE @VerNum INT = 2;
            DECLARE @MaDichVuMoi VARCHAR(20);
            WHILE 1 = 1
            BEGIN
                DECLARE @Suffix VARCHAR(6) = '_V' + CAST(@VerNum AS VARCHAR(4));
                SET @MaDichVuMoi = LEFT(@BaseCode, 20 - LEN(@Suffix)) + @Suffix;
                IF NOT EXISTS (SELECT 1 FROM dbo.DICHVU WHERE MaDichVu = @MaDichVuMoi)
                    BREAK;
                SET @VerNum += 1;
            END;

            UPDATE dbo.DICHVU
            SET TrangThaiApDung = N'Ngừng áp dụng'
            WHERE MaDichVu = @MaDichVu;

            INSERT INTO dbo.DICHVU (
                MaDichVu, NhomDichVu, TenDichVu, DonViTinh,
                DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung
            )
            VALUES (
                @MaDichVuMoi, @NhomDichVu, @TenDichVu, @DonViTinh,
                @DonGiaMoi, @MucGiaToiThieuMoi, CAST(SYSDATETIME() AS DATE), N'Đang áp dụng'
            );

            INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
            VALUES (
                N'Điều chỉnh bảng giá dịch vụ (tạo phiên bản mới)',
                CONCAT(N'DICHVU:', @MaDichVuMoi),
                CONCAT(
                    N'Lưu trữ bản cũ [', @MaDichVu, N'] và tạo bản mới [', @MaDichVuMoi,
                    N'] | Đơn giá: ', FORMAT(@GiaCu, 'N0'), N'đ -> ', FORMAT(@DonGiaMoi, 'N0'),
                    N'đ | Giá tối thiểu: ', FORMAT(@GiaSanCu, 'N0'), N'đ -> ', FORMAT(@MucGiaToiThieuMoi, 'N0'), N'đ'
                ),
                @MaChuTiem
            );

            COMMIT TRANSACTION;

            SELECT
                d.*,
                @MaDichVu AS MaDichVuCu,
                CAST(1 AS BIT) AS DaTaoPhienBanMoi
            FROM dbo.DICHVU d
            WHERE d.MaDichVu = @MaDichVuMoi;
            RETURN;
        END;

        -- Đổi đơn giá niêm yết (không đổi giá sàn) hoặc dịch vụ chưa có đơn nào: cập nhật tại chỗ; CHITIETDONGIAT cũ giữ DonGiaApDung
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

        SELECT
            d.*,
            @MaDichVu AS MaDichVuCu,
            CAST(0 AS BIT) AS DaTaoPhienBanMoi
        FROM dbo.DICHVU d
        WHERE d.MaDichVu = @MaDichVu;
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
-- 12. Cập nhật trạng thái yêu cầu giao nhận & phân công Shipper (Đồng bộ đơn & khóa chặt phạm vi shipper - R03, R06)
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

        DECLARE @MaDonGiat VARCHAR(20);
        SELECT @MaDonGiat = MaDonGiat
        FROM dbo.YEUCAUGIAONHAN
        WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;

        IF @MaDonGiat IS NULL
            THROW 50141, N'Không tìm thấy yêu cầu giao nhận cần cập nhật.', 1;

        -- Khóa theo thứ tự chuẩn DONGIATSAY -> YEUCAUGIAONHAN chống deadlock
        DECLARE @DonTrangThai NVARCHAR(30), @DonTrangThaiTT NVARCHAR(30);
        SELECT @DonTrangThai = TrangThaiDon, @DonTrangThaiTT = TrangThaiThanhToan
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        DECLARE @TrangThaiCu NVARCHAR(40),
                @LoaiLuotYC NVARCHAR(30),
                @MaShipperHienTai VARCHAR(20),
                @SoTienThuHoYC DECIMAL(14, 0);

        SELECT
            @TrangThaiCu = TrangThaiGiaoNhan,
            @LoaiLuotYC = LoaiLuot,
            @MaShipperHienTai = MaNhanVien,
            @SoTienThuHoYC = SoTienThuHo
        FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
        WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;

        IF @TrangThaiCu IS NULL
            THROW 50141, N'Không tìm thấy yêu cầu giao nhận cần cập nhật.', 1;

        IF @DonTrangThai = N'Đã hủy'
            THROW 50142, N'Đơn giặt đã bị hủy, không thể cập nhật trạng thái giao nhận.', 1;

        SET @MaNhanVienShipper = NULLIF(LTRIM(RTRIM(@MaNhanVienShipper)), '');

        DECLARE @VaiTroThucHien NVARCHAR(30);
        SELECT @VaiTroThucHien = VaiTro
        FROM dbo.NHANVIEN
        WHERE MaNhanVien = @MaNhanVienThucHien AND TrangThaiLamViec = N'Đang làm việc';

        IF @VaiTroThucHien IS NULL
            THROW 50155, N'Nhân viên không tồn tại hoặc đã nghỉ/khóa.', 1;

        -- R06: Shipper CHỈ được cập nhật lượt đã được quầy phân công đích danh cho mình (không tự nhận lượt chưa gán)
        IF @VaiTroThucHien = N'Nhân viên giao hàng'
        BEGIN
            IF @MaShipperHienTai IS NULL OR @MaShipperHienTai <> @MaNhanVienThucHien
                THROW 50138, N'Bạn không được phân công xử lý lượt giao nhận này.', 1;
            IF @MaNhanVienShipper IS NOT NULL AND @MaNhanVienShipper <> @MaNhanVienThucHien
                THROW 50138, N'Chỉ Quản lý hoặc Nhân viên tại quầy mới có quyền phân công cho shipper khác.', 1;
        END
        ELSE IF @MaNhanVienShipper IS NOT NULL
        BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM dbo.NHANVIEN
                WHERE MaNhanVien = @MaNhanVienShipper
                  AND VaiTro = N'Nhân viên giao hàng'
                  AND TrangThaiLamViec = N'Đang làm việc'
            )
                THROW 50174, N'Nhân viên giao hàng được phân công không tồn tại hoặc đã ngừng làm việc.', 1;
        END;

        -- Kiểm tra tính hợp lệ của chuyển trạng thái & loại lượt
        IF @TrangThaiMoi IS NULL
           OR @TrangThaiMoi NOT IN (
               N'Chờ lấy đồ', N'Đã lấy đồ', N'Đang xử lý',
               N'Chờ giao trả', N'Đang đi giao', N'Giao thành công', N'Giao thất bại/hẹn lại'
           )
            THROW 50139, N'Trạng thái giao nhận mới không hợp lệ.', 1;

        IF @TrangThaiCu = N'Giao thành công' AND @TrangThaiMoi <> N'Giao thành công'
            THROW 50139, N'Không thể chuyển ngược trạng thái của lượt giao đã Giao thành công.', 1;

        IF @LoaiLuotYC = N'Lấy đồ tận nơi'
           AND @TrangThaiMoi IN (N'Chờ giao trả', N'Đang đi giao', N'Giao thành công')
            THROW 50139, N'Trạng thái giao trả không áp dụng cho lượt Lấy đồ tận nơi.', 1;

        IF @LoaiLuotYC = N'Giao trả tận nơi'
           AND @TrangThaiMoi IN (N'Chờ lấy đồ', N'Đã lấy đồ')
            THROW 50139, N'Trạng thái lấy đồ không áp dụng cho lượt Giao trả tận nơi.', 1;

        -- R03: Với lượt Giao trả tận nơi, chỉ cho Đang đi giao / Giao thành công khi đơn đã cân đủ Kg và đang Chờ trả hàng
        IF @LoaiLuotYC = N'Giao trả tận nơi'
           AND @TrangThaiMoi IN (N'Đang đi giao', N'Giao thành công')
        BEGIN
            IF EXISTS (
                SELECT 1 FROM dbo.CHITIETDONGIAT
                WHERE MaDonGiat = @MaDonGiat AND SoLuong <= 0
            )
                THROW 50131, N'Chưa thể đi giao/hoàn tất giao trả vì đơn còn dịch vụ tính theo Kg chưa cân xong.', 1;

            IF @DonTrangThai NOT IN (N'Chờ trả hàng', N'Đã trả hàng')
                THROW 50136, N'Chỉ có thể đi giao hoặc xác nhận Giao thành công khi đơn đã ở trạng thái Chờ trả hàng.', 1;

            -- Không cho giao thành công đơn chưa thanh toán mà lại không có COD (chống thất thoát/ghi nợ)
            IF @TrangThaiMoi = N'Giao thành công'
               AND @DonTrangThaiTT = N'Chưa thanh toán'
               AND ISNULL(@SoTienThuHoYC, 0) <= 0
                THROW 50175, N'Đơn chưa thanh toán và không bật thu hộ COD — không thể xác nhận Giao thành công.', 1;
        END;

        UPDATE dbo.YEUCAUGIAONHAN
        SET TrangThaiGiaoNhan = @TrangThaiMoi,
            ThoiDiemCapNhat   = SYSDATETIME(),
            GhiChu            = COALESCE(@GhiChu, GhiChu),
            MaNhanVien        = COALESCE(@MaNhanVienShipper, MaNhanVien)
        WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;

        -- R03: Khi lượt Giao trả tận nơi hoàn tất cho đơn ĐÃ thanh toán trước -> tự động đánh dấu Đã trả hàng + ThoiDiemTraDo
        IF @LoaiLuotYC = N'Giao trả tận nơi'
           AND @TrangThaiMoi = N'Giao thành công'
           AND @DonTrangThaiTT = N'Đã thanh toán'
           AND @DonTrangThai <> N'Đã trả hàng'
        BEGIN
            UPDATE dbo.DONGIATSAY
            SET TrangThaiDon = N'Đã trả hàng',
                ThoiDiemTraDo = COALESCE(ThoiDiemTraDo, SYSDATETIME())
            WHERE MaDonGiat = @MaDonGiat;
        END;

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

        IF @ChiTietNhapJson IS NULL OR ISJSON(@ChiTietNhapJson) = 0
            THROW 50162, N'Danh sách chi tiết nhập vật tư không đúng định dạng JSON.', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNhaCungCap = @MaNhaCungCap)
            THROW 50163, N'Không tìm thấy mã nhà cung cấp.', 1;

        DECLARE @ParsedImportItems TABLE (
            MaVatTu     VARCHAR(20) NULL,
            SoLuongNhap DECIMAL(10, 2) NULL,
            DonGiaNhap  DECIMAL(12, 0) NULL
        );

        INSERT INTO @ParsedImportItems (MaVatTu, SoLuongNhap, DonGiaNhap)
        SELECT
            NULLIF(LTRIM(RTRIM(j.MaVatTu)), ''),
            j.SoLuongNhap,
            j.DonGiaNhap
        FROM OPENJSON(@ChiTietNhapJson)
        WITH (
            MaVatTu     VARCHAR(20)    '$.MaVatTu',
            SoLuongNhap DECIMAL(10, 2) '$.SoLuongNhap',
            DonGiaNhap  DECIMAL(12, 0) '$.DonGiaNhap'
        ) j;

        IF NOT EXISTS (SELECT 1 FROM @ParsedImportItems)
            THROW 50164, N'Phiếu nhập vật tư phải có ít nhất một mặt hàng hợp lệ.', 1;

        IF EXISTS (SELECT 1 FROM @ParsedImportItems WHERE MaVatTu IS NULL OR SoLuongNhap IS NULL OR SoLuongNhap <= 0 OR DonGiaNhap IS NULL OR DonGiaNhap < 0)
            THROW 50169, N'Chi tiết phiếu nhập có vật tư không hợp lệ (số lượng phải > 0 và đơn giá >= 0).', 1;

        IF EXISTS (SELECT MaVatTu FROM @ParsedImportItems GROUP BY MaVatTu HAVING COUNT(*) > 1)
            THROW 50169, N'Danh sách chi tiết phiếu nhập có mã vật tư bị trùng lặp.', 1;

        IF EXISTS (
            SELECT 1 FROM @ParsedImportItems p
            LEFT JOIN dbo.VATTU vt ON p.MaVatTu = vt.MaVatTu
            WHERE vt.MaVatTu IS NULL
        )
            THROW 50169, N'Có mã vật tư trong phiếu nhập không tồn tại trong danh mục kho.', 1;

        INSERT INTO dbo.PHIEUNHAPVATTU (MaPhieuNhap, ThoiDiemNhap, TrangThaiDuyet, MaNhaCungCap)
        VALUES (@MaPhieuNhap, SYSDATETIME(), N'Chờ duyệt', @MaNhaCungCap);

        INSERT INTO dbo.CHITIETPHIEUNHAP (MaVatTu, MaPhieuNhap, SoLuongNhap, DonGiaNhap)
        SELECT MaVatTu, @MaPhieuNhap, SoLuongNhap, DonGiaNhap
        FROM @ParsedImportItems;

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

        IF NOT EXISTS (
            SELECT 1 FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
            WHERE MaDonGiat = @MaDonGiat
        )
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

        DECLARE @MaDonSuCo VARCHAR(20);
        SELECT @MaDonSuCo = MaDonGiat FROM dbo.SUCOBOITHUONG WHERE MaSuCo = @MaSuCo;
        IF @MaDonSuCo IS NULL
            THROW 50183, N'Không tìm thấy hồ sơ sự cố đang Chờ duyệt.', 1;

        -- Khóa đơn giặt cha để tuần tự hóa kiểm tra trần bồi thường tích lũy 10x (R09)
        SELECT TOP (1) @MaDonSuCo = MaDonGiat
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonSuCo;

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

        SET @MucGiaToiThieu = ISNULL(@MucGiaToiThieu, 0);
        IF @DonGiaNiemYet IS NULL OR @DonGiaNiemYet <= 0 OR @MucGiaToiThieu < 0
            THROW 50191, N'Đơn giá niêm yết phải > 0 và mức giá tối thiểu phải >= 0.', 1;

        -- R07: Ràng buộc tương quan NhomDichVu <-> DonViTinh và giá sàn = 0 cho dịch vụ Chiếc
        IF NOT (
            (@NhomDichVu = N'Là hơi' AND @DonViTinh = N'Chiếc' AND @MucGiaToiThieu = 0)
            OR (@NhomDichVu IN (N'Áo quần', N'Chăn ga') AND @DonViTinh = N'Kg')
        )
            THROW 50191, N'Tương quan nhóm dịch vụ, đơn vị tính hoặc giá sàn không hợp lệ (Là hơi dùng Chiếc với giá sàn = 0; Áo quần/Chăn ga dùng Kg).', 1;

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

-- ============================================================================
-- PHẦN V2 — PHASE 1: XỬ LÝ ĐỒ TỒN QUÁ HẠN (LƯU KHO + LIÊN HỆ 3 LẦN + KỆ 2HAND)
-- ============================================================================

-- 22. Ghi nhận nhật ký bằng chứng liên hệ nhắc khách đồ tồn quá hạn
CREATE OR ALTER PROCEDURE dbo.sp_GhiNhanLienHeQuaHan
    @MaDonGiat          VARCHAR(20),
    @KenhLienHe         NVARCHAR(30),
    @KetQuaLienHe       NVARCHAR(50),
    @GhiChu             NVARCHAR(400) = NULL,
    @DuongDanBangChung  NVARCHAR(500) = NULL,
    @MaNhanVienThucHien VARCHAR(20),
    @ThoiDiemLienHe     DATETIME2(0)  = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaNhanVienThucHien
              AND TrangThaiLamViec = N'Đang làm việc'
              AND VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy')
        )
            THROW 50155, N'Nhân viên không tồn tại, không có quyền hoặc đã nghỉ/khóa.', 1;

        DECLARE @TrangThaiDon NVARCHAR(30), @ThoiDiemTra DATETIME2(0);
        SELECT @TrangThaiDon = TrangThaiDon, @ThoiDiemTra = ThoiDiemTraDo
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        IF @TrangThaiDon IS NULL
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        IF @ThoiDiemTra IS NOT NULL OR @TrangThaiDon IN (N'Đã trả hàng', N'Đã hủy')
            THROW 50284, N'Đơn giặt đã trả hàng hoặc đã hủy, không thể ghi nhận liên hệ đồ tồn.', 1;

        IF @KenhLienHe NOT IN (N'Gọi điện', N'Zalo', N'SMS', N'Email')
            THROW 50287, N'Kênh liên hệ không hợp lệ (chỉ chấp nhận Gọi điện, Zalo, SMS, Email).', 1;

        IF @KetQuaLienHe NOT IN (N'Khách hẹn lấy', N'Khách xin gia hạn', N'Không nghe máy', N'Thuê bao/Sai số', N'Khách xác nhận bỏ đồ')
            THROW 50287, N'Kết quả liên hệ không hợp lệ.', 1;

        DECLARE @LanThu INT;
        SELECT @LanThu = ISNULL(MAX(LanThu), 0) + 1
        FROM dbo.LICHSULIENHEQUAHAN WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        DECLARE @MaLienHe VARCHAR(20) = 'LH' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 4);
        DECLARE @EffectiveTime DATETIME2(0) = ISNULL(@ThoiDiemLienHe, SYSDATETIME());

        INSERT INTO dbo.LICHSULIENHEQUAHAN (
            MaLienHe, MaDonGiat, LanThu, KenhLienHe, ThoiDiemLienHe,
            KetQuaLienHe, GhiChu, DuongDanBangChung, MaNhanVien
        )
        VALUES (
            @MaLienHe, @MaDonGiat, @LanThu, @KenhLienHe, @EffectiveTime,
            @KetQuaLienHe, NULLIF(LTRIM(RTRIM(@GhiChu)), N''), NULLIF(LTRIM(RTRIM(@DuongDanBangChung)), N''), @MaNhanVienThucHien
        );

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Ghi nhận liên hệ đồ tồn quá hạn',
            CONCAT(N'DONGIATSAY:', @MaDonGiat),
            CONCAT(N'Lần ', @LanThu, N' qua ', @KenhLienHe, N' | Kết quả: ', @KetQuaLienHe),
            @MaNhanVienThucHien
        );

        COMMIT TRANSACTION;

        SELECT l.*, nv.HoTen AS TenNhanVienLienHe
        FROM dbo.LICHSULIENHEQUAHAN l
        INNER JOIN dbo.NHANVIEN nv ON l.MaNhanVien = nv.MaNhanVien
        WHERE l.MaLienHe = @MaLienHe;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 23. Gia hạn lưu kho & thu phí lưu kho (gắn ca làm việc đang mở khi có thu tiền)
CREATE OR ALTER PROCEDURE dbo.sp_GiaHanLuuKho
    @MaDonGiat          VARCHAR(20),
    @SoNgayGiaHan       INT,
    @PhiLuuKho          DECIMAL(12, 0) = NULL,
    @PhuongThucThanhToan NVARCHAR(30)  = N'Tiền mặt',
    @KenhYeuCau         NVARCHAR(30)   = N'Tại quầy',
    @MaCaLamViec        VARCHAR(20)    = NULL,
    @MaNhanVienThucHien VARCHAR(20),
    @GhiChu             NVARCHAR(300)  = NULL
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
        WHERE MaNhanVien = @MaNhanVienThucHien
          AND TrangThaiLamViec = N'Đang làm việc'
          AND VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy');

        IF @VaiTroNV IS NULL
            THROW 50155, N'Nhân viên không tồn tại, không có quyền hoặc đã nghỉ/khóa.', 1;

        IF @SoNgayGiaHan IS NULL OR @SoNgayGiaHan < 7 OR @SoNgayGiaHan > 365
            THROW 50287, N'Số ngày gia hạn lưu kho phải nằm trong khoảng từ 7 đến 365 ngày.', 1;

        DECLARE @TrangThaiDon NVARCHAR(30), @ThoiDiemTra DATETIME2(0);
        SELECT @TrangThaiDon = TrangThaiDon, @ThoiDiemTra = ThoiDiemTraDo
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        IF @TrangThaiDon IS NULL
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        IF @ThoiDiemTra IS NOT NULL OR @TrangThaiDon IN (N'Đã trả hàng', N'Đã hủy')
            THROW 50284, N'Đơn giặt đã trả hàng hoặc đã hủy, không thể gia hạn lưu kho.', 1;

        DECLARE @Today DATE = CAST(SYSDATETIME() AS DATE);
        DECLARE @MaxDenNgay DATE;
        SELECT @MaxDenNgay = MAX(DenNgay)
        FROM dbo.GIAHANLUUKHO
        WHERE MaDonGiat = @MaDonGiat
          AND TrangThaiThanhToan = N'Đã thanh toán';

        DECLARE @TuNgay DATE = CASE WHEN @MaxDenNgay IS NOT NULL AND @MaxDenNgay > @Today THEN @MaxDenNgay ELSE @Today END;
        DECLARE @DenNgay DATE = DATEADD(DAY, @SoNgayGiaHan, @TuNgay);
        DECLARE @SoTuan INT = CEILING(@SoNgayGiaHan / 7.0);
        DECLARE @PhiNoTruoc DECIMAL(12, 0) = dbo.fn_TinhPhiLuuKho(@MaDonGiat, @Today);
        DECLARE @FinalPhi DECIMAL(12, 0) = ISNULL(@PhiLuuKho, @PhiNoTruoc + CAST(@SoTuan * 5000 AS DECIMAL(12, 0)));

        IF @FinalPhi < 0
            THROW 50287, N'Phí lưu kho phải lớn hơn hoặc bằng 0.', 1;

        IF @FinalPhi > 0
        BEGIN
            IF @PhuongThucThanhToan NOT IN (N'Tiền mặt', N'Chuyển khoản')
                THROW 50135, N'Phương thức thanh toán không hợp lệ (chỉ chấp nhận Tiền mặt hoặc Chuyển khoản).', 1;

            DECLARE @CaNgay DATE, @CaTrangThai NVARCHAR(30), @CaNV VARCHAR(20);
            SELECT @CaNgay = NgayLamViec, @CaTrangThai = TrangThaiChotCa, @CaNV = MaNhanVien
            FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
            WHERE MaCaLamViec = @MaCaLamViec;

            IF @CaTrangThai IS NULL OR @CaTrangThai <> N'Đang mở ca' OR @CaNgay <> @Today
                THROW 50132, N'Ca làm việc không mở trong hôm nay hoặc đã chốt ca, không thể thu phí lưu kho vào ca này.', 1;

            IF @CaNV <> @MaNhanVienThucHien AND @VaiTroNV <> N'Chủ tiệm'
                THROW 50133, N'Chỉ nhân viên trực ca hoặc Chủ tiệm mới được ghi nhận thu tiền vào ca làm việc này.', 1;
        END
        ELSE
        BEGIN
            SET @PhuongThucThanhToan = NULL;
            SET @MaCaLamViec = NULL;
        END;

        DECLARE @MaGiaHan VARCHAR(20) = 'GH' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 4);

        INSERT INTO dbo.GIAHANLUUKHO (
            MaGiaHan, MaDonGiat, TuNgay, DenNgay, SoTuanTinhPhi, PhiLuuKho,
            PhuongThucThanhToan, TrangThaiThanhToan, KenhYeuCau, MaCaLamViec, MaNhanVien, GhiChu
        )
        VALUES (
            @MaGiaHan, @MaDonGiat, @TuNgay, @DenNgay, @SoTuan, @FinalPhi,
            @PhuongThucThanhToan, N'Đã thanh toán', ISNULL(NULLIF(LTRIM(RTRIM(@KenhYeuCau)), N''), N'Tại quầy'),
            @MaCaLamViec, @MaNhanVienThucHien, NULLIF(LTRIM(RTRIM(@GhiChu)), N'')
        );

        IF @FinalPhi > 0 AND @PhuongThucThanhToan = N'Tiền mặt'
        BEGIN
            UPDATE dbo.CALAMVIEC
            SET SoTienTheoSo = SoTienTheoSo + @FinalPhi
            WHERE MaCaLamViec = @MaCaLamViec;
        END;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Gia hạn lưu kho đồ tồn',
            CONCAT(N'DONGIATSAY:', @MaDonGiat),
            CONCAT(N'Gia hạn thêm ', @SoNgayGiaHan, N' ngày đến ', FORMAT(@DenNgay, 'dd/MM/yyyy'), N' | Phí: ', FORMAT(@FinalPhi, 'N0', 'vi-VN'), N'đ'),
            @MaNhanVienThucHien
        );

        COMMIT TRANSACTION;

        SELECT g.*, nv.HoTen AS TenNhanVienThucHien
        FROM dbo.GIAHANLUUKHO g
        LEFT JOIN dbo.NHANVIEN nv ON g.MaNhanVien = nv.MaNhanVien
        WHERE g.MaGiaHan = @MaGiaHan;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 24. Lập Đợt xử lý đồ tồn quá 1 năm (4 đầu ra: 2hand / Tái chế / Từ thiện / Tiêu hủy; khóa cứng >= 365 ngày & >= 3 ngày liên hệ)
CREATE OR ALTER PROCEDURE dbo.sp_TaoDotXuLyDoTon
    @MaDotXuLy          VARCHAR(20) = NULL,
    @ChiTietXuLyJson    NVARCHAR(MAX),
    @GhiChu             NVARCHAR(400) = NULL,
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
            WHERE MaNhanVien = @MaChuTiem
              AND VaiTro = N'Chủ tiệm'
              AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50280, N'Chỉ Chủ tiệm đang làm việc mới có quyền lập hoặc duyệt đợt xử lý đồ tồn quá hạn.', 1;

        IF @ChiTietXuLyJson IS NULL OR ISJSON(@ChiTietXuLyJson) = 0
            THROW 50287, N'Danh sách đồ tồn xử lý không đúng định dạng JSON.', 1;

        DECLARE @Items TABLE (
            RowId            INT IDENTITY(1, 1) PRIMARY KEY,
            MaDonGiat        VARCHAR(20) NULL,
            HinhThucXuLy     NVARCHAR(40) NULL,
            TenMoTaMonDo     NVARCHAR(200) NULL,
            PhanLoaiDo       NVARCHAR(50) NULL,
            HinhAnhUrl       NVARCHAR(500) NULL,
            GiaNiemYetTL     DECIMAL(12, 0) NULL,
            KhoiLuongKg      DECIMAL(10, 2) NULL,
            DonViNhanTuThien NVARCHAR(200) NULL
        );

        INSERT INTO @Items (
            MaDonGiat, HinhThucXuLy, TenMoTaMonDo, PhanLoaiDo,
            HinhAnhUrl, GiaNiemYetTL, KhoiLuongKg, DonViNhanTuThien
        )
        SELECT
            NULLIF(LTRIM(RTRIM(j.MaDonGiat)), ''),
            NULLIF(LTRIM(RTRIM(j.HinhThucXuLy)), N''),
            NULLIF(LTRIM(RTRIM(j.TenMoTaMonDo)), N''),
            ISNULL(NULLIF(LTRIM(RTRIM(j.PhanLoaiDo)), N''), N'Áo quần'),
            NULLIF(LTRIM(RTRIM(j.HinhAnhUrl)), N''),
            ISNULL(j.GiaNiemYetTL, 0),
            j.KhoiLuongKg,
            NULLIF(LTRIM(RTRIM(j.DonViNhanTuThien)), N'')
        FROM OPENJSON(@ChiTietXuLyJson)
        WITH (
            MaDonGiat        VARCHAR(20)    '$.MaDonGiat',
            HinhThucXuLy     NVARCHAR(40)   '$.HinhThucXuLy',
            TenMoTaMonDo     NVARCHAR(200)  '$.TenMoTaMonDo',
            PhanLoaiDo       NVARCHAR(50)   '$.PhanLoaiDo',
            HinhAnhUrl       NVARCHAR(500)  '$.HinhAnhUrl',
            GiaNiemYetTL     DECIMAL(12, 0) '$.GiaNiemYetTL',
            KhoiLuongKg      DECIMAL(10, 2) '$.KhoiLuongKg',
            DonViNhanTuThien NVARCHAR(200)  '$.DonViNhanTuThien'
        ) j;

        IF NOT EXISTS (SELECT 1 FROM @Items)
            THROW 50287, N'Đợt xử lý đồ tồn phải có ít nhất một hạng mục.', 1;

        IF EXISTS (SELECT 1 FROM @Items WHERE MaDonGiat IS NULL OR TenMoTaMonDo IS NULL)
            THROW 50287, N'Thiếu mã đơn giặt hoặc mô tả món đồ trong danh sách xử lý.', 1;

        IF EXISTS (
            SELECT 1 FROM @Items
            WHERE HinhThucXuLy NOT IN (N'Bán thanh lý 2hand', N'Bán tái chế vải', N'Từ thiện', N'Tiêu hủy')
        )
            THROW 50287, N'Hình thức xử lý không hợp lệ (chỉ chấp nhận Bán thanh lý 2hand, Bán tái chế vải, Từ thiện, Tiêu hủy).', 1;

        IF EXISTS (
            SELECT 1 FROM @Items
            WHERE HinhThucXuLy IN (N'Bán thanh lý 2hand', N'Bán tái chế vải') AND ISNULL(GiaNiemYetTL, 0) <= 0
        )
            THROW 50288, N'Món đưa lên Kệ 2hand hoặc Bán tái chế vải phải có giá niêm yết > 0.', 1;

        IF EXISTS (
            SELECT 1 FROM @Items
            WHERE HinhThucXuLy = N'Từ thiện' AND DonViNhanTuThien IS NULL
        )
            THROW 50289, N'Hình thức Từ thiện bắt buộc ghi rõ đơn vị hoặc chương trình tiếp nhận.', 1;

        -- Khóa các đơn giặt liên quan và kiểm tra từng điều kiện bắt buộc
        DECLARE @Today DATE = CAST(SYSDATETIME() AS DATE);

        IF EXISTS (
            SELECT 1 FROM @Items i
            LEFT JOIN dbo.DONGIATSAY dg WITH (UPDLOCK, HOLDLOCK) ON i.MaDonGiat = dg.MaDonGiat
            WHERE dg.MaDonGiat IS NULL OR dg.ThoiDiemTraDo IS NOT NULL OR dg.TrangThaiDon IN (N'Đã trả hàng', N'Đã hủy')
        )
            THROW 50284, N'Có đơn giặt không tồn tại, đã trả hàng hoặc đã hủy trong danh sách xử lý.', 1;

        IF EXISTS (
            SELECT 1
            FROM @Items i
            INNER JOIN dbo.DONGIATSAY dg ON i.MaDonGiat = dg.MaDonGiat
            WHERE EXISTS (
                SELECT 1 FROM dbo.GIAHANLUUKHO g
                WHERE g.MaDonGiat = dg.MaDonGiat
                  AND g.TrangThaiThanhToan = N'Đã thanh toán'
                  AND g.DenNgay >= @Today
            )
        )
            THROW 50282, N'Có đơn giặt vẫn đang trong thời hạn gia hạn lưu kho nên chưa được phép thanh lý/xử lý.', 1;

        IF EXISTS (
            SELECT 1
            FROM @Items i
            INNER JOIN dbo.DONGIATSAY dg ON i.MaDonGiat = dg.MaDonGiat
            OUTER APPLY (
                SELECT
                    COUNT(DISTINCT CAST(l.ThoiDiemLienHe AS DATE)) AS SoNgayLienHe,
                    MAX(CASE WHEN l.KetQuaLienHe = N'Khách xác nhận bỏ đồ' THEN 1 ELSE 0 END) AS DaXacNhanBoDo
                FROM dbo.LICHSULIENHEQUAHAN l
                WHERE l.MaDonGiat = dg.MaDonGiat
            ) lh
            WHERE DATEDIFF(DAY, dg.ThoiDiemTao, SYSDATETIME()) < 365
               OR (ISNULL(lh.SoNgayLienHe, 0) < 3 AND ISNULL(lh.DaXacNhanBoDo, 0) = 0)
        )
            THROW 50281, N'Chỉ được đưa đơn quá 365 ngày và đã có tối thiểu 3 lần liên hệ ở 3 ngày khác nhau (hoặc khách xác nhận bỏ đồ) vào đợt xử lý.', 1;

        IF EXISTS (
            SELECT 1
            FROM @Items i
            INNER JOIN dbo.SANPHAMTHANHLY s WITH (UPDLOCK, HOLDLOCK) ON i.MaDonGiat = s.MaDonGiat
            INNER JOIN dbo.DOTXULYDOTON d ON s.MaDotXuLy = d.MaDotXuLy
            WHERE d.TrangThaiDuyet <> N'Đã hủy'
              AND s.TrangThaiBan <> N'Đã hủy'
        )
            THROW 50283, N'Đơn giặt này đã nằm trong một đợt xử lý đồ tồn đang chờ duyệt hoặc đã duyệt trước đó.', 1;

        SET @MaDotXuLy = ISNULL(
            NULLIF(LTRIM(RTRIM(@MaDotXuLy)), ''),
            'DXL' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 3)
        );

        INSERT INTO dbo.DOTXULYDOTON (MaDotXuLy, MaNhanVienLap, TrangThaiDuyet, GhiChu)
        VALUES (@MaDotXuLy, @MaChuTiem, N'Chờ duyệt', NULLIF(LTRIM(RTRIM(@GhiChu)), N''));

        INSERT INTO dbo.SANPHAMTHANHLY (
            MaSanPhamTL, MaDotXuLy, MaDonGiat, HinhThucXuLy, TenMoTaMonDo,
            PhanLoaiDo, HinhAnhUrl, GiaNiemYetTL, KhoiLuongKg, TrangThaiBan, DonViNhanTuThien
        )
        SELECT
            'TL' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT('0' + CAST(i.RowId AS VARCHAR(2)), 2) + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 2),
            @MaDotXuLy,
            i.MaDonGiat,
            i.HinhThucXuLy,
            i.TenMoTaMonDo,
            i.PhanLoaiDo,
            i.HinhAnhUrl,
            CASE WHEN i.HinhThucXuLy IN (N'Bán thanh lý 2hand', N'Bán tái chế vải') THEN i.GiaNiemYetTL ELSE 0 END,
            i.KhoiLuongKg,
            N'Chờ duyệt',
            i.DonViNhanTuThien
        FROM @Items i;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Lập đợt xử lý đồ tồn quá hạn',
            CONCAT(N'DOTXULYDOTON:', @MaDotXuLy),
            CONCAT(N'Lập đợt xử lý gồm ', (SELECT COUNT(*) FROM @Items), N' hạng mục (Chờ duyệt)'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_KeThanhLy2Hand WHERE MaDotXuLy = @MaDotXuLy ORDER BY MaSanPhamTL;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 25. Duyệt hoặc Hủy Đợt xử lý đồ tồn (Chủ tiệm duyệt -> mở bán Kệ 2hand / chốt Từ thiện & Tiêu hủy)
CREATE OR ALTER PROCEDURE dbo.sp_DuyetDotXuLyDoTon
    @MaDotXuLy          VARCHAR(20),
    @TrangThaiMoi       NVARCHAR(30),
    @MaChuTiem          VARCHAR(20),
    @GhiChu             NVARCHAR(400) = NULL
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
            THROW 50280, N'Chỉ Chủ tiệm đang làm việc mới có quyền duyệt hoặc hủy đợt xử lý đồ tồn.', 1;

        IF @TrangThaiMoi NOT IN (N'Đã duyệt', N'Đã hủy')
            THROW 50291, N'Trạng thái duyệt đợt xử lý không hợp lệ (chỉ chấp nhận Đã duyệt hoặc Đã hủy).', 1;

        DECLARE @CurrentStatus NVARCHAR(30);
        SELECT @CurrentStatus = TrangThaiDuyet
        FROM dbo.DOTXULYDOTON WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDotXuLy = @MaDotXuLy;

        IF @CurrentStatus IS NULL
            THROW 50290, N'Không tìm thấy đợt xử lý đồ tồn.', 1;

        IF @CurrentStatus <> N'Chờ duyệt'
            THROW 50290, N'Đợt xử lý đồ tồn này đã được duyệt hoặc hủy trước đó.', 1;

        UPDATE dbo.DOTXULYDOTON
        SET TrangThaiDuyet = @TrangThaiMoi,
            MaChuTiemDuyet = @MaChuTiem,
            ThoiDiemDuyet = SYSDATETIME(),
            GhiChu = COALESCE(NULLIF(LTRIM(RTRIM(@GhiChu)), N''), GhiChu)
        WHERE MaDotXuLy = @MaDotXuLy;

        IF @TrangThaiMoi = N'Đã duyệt'
        BEGIN
            UPDATE dbo.SANPHAMTHANHLY
            SET TrangThaiBan = CASE
                    WHEN HinhThucXuLy IN (N'Bán thanh lý 2hand', N'Bán tái chế vải') THEN N'Đang bán'
                    ELSE N'Đã xử lý'
                END,
                ThoiDiemCapNhat = SYSDATETIME()
            WHERE MaDotXuLy = @MaDotXuLy;
        END
        ELSE
        BEGIN
            UPDATE dbo.SANPHAMTHANHLY
            SET TrangThaiBan = N'Đã hủy',
                ThoiDiemCapNhat = SYSDATETIME()
            WHERE MaDotXuLy = @MaDotXuLy;
        END;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Duyệt đợt xử lý đồ tồn',
            CONCAT(N'DOTXULYDOTON:', @MaDotXuLy),
            CONCAT(N'Chuyển trạng thái đợt xử lý sang: ', @TrangThaiMoi),
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_KeThanhLy2Hand WHERE MaDotXuLy = @MaDotXuLy ORDER BY MaSanPhamTL;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 26. Bán sản phẩm trên Kệ Thanh lý 2hand / Vải tái chế (khóa UPDLOCK chống bán trùng, tự đối trừ phí giặt cũ & cộng két ca)
CREATE OR ALTER PROCEDURE dbo.sp_BanSanPhamThanhLy
    @MaSanPhamTL        VARCHAR(20),
    @SoTienThu          DECIMAL(14, 0) = NULL,
    @PhuongThucThanhToan NVARCHAR(30),
    @TenKhachMua        NVARCHAR(100),
    @MaKhachMua         VARCHAR(20)    = NULL,
    @MaCaLamViec        VARCHAR(20),
    @MaNhanVienBan      VARCHAR(20),
    @GhiChu             NVARCHAR(300)  = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienBan;
        BEGIN TRANSACTION;

        DECLARE @VaiTroNV NVARCHAR(30);
        SELECT @VaiTroNV = VaiTro
        FROM dbo.NHANVIEN
        WHERE MaNhanVien = @MaNhanVienBan
          AND TrangThaiLamViec = N'Đang làm việc'
          AND VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy');

        IF @VaiTroNV IS NULL
            THROW 50285, N'Chỉ Chủ tiệm hoặc Nhân viên tại quầy đang làm việc mới có quyền bán hàng trên Kệ 2hand.', 1;

        IF @PhuongThucThanhToan NOT IN (N'Tiền mặt', N'Chuyển khoản')
            THROW 50135, N'Phương thức thanh toán không hợp lệ (chỉ chấp nhận Tiền mặt hoặc Chuyển khoản).', 1;

        SET @TenKhachMua = NULLIF(LTRIM(RTRIM(@TenKhachMua)), N'');
        IF @TenKhachMua IS NULL
            SET @TenKhachMua = N'Khách mua kệ 2hand';

        -- Khóa độc quyền dòng sản phẩm thanh lý để chống 2 giao dịch bán trùng cùng 1 món
        DECLARE @MaDonGiat VARCHAR(20), @TrangThaiBan NVARCHAR(30), @GiaNiemYet DECIMAL(12, 0), @HinhThuc NVARCHAR(40);
        SELECT
            @MaDonGiat = MaDonGiat,
            @TrangThaiBan = TrangThaiBan,
            @GiaNiemYet = GiaNiemYetTL,
            @HinhThuc = HinhThucXuLy
        FROM dbo.SANPHAMTHANHLY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaSanPhamTL = @MaSanPhamTL;

        IF @MaDonGiat IS NULL
            THROW 50292, N'Không tìm thấy sản phẩm thanh lý trên hệ thống.', 1;

        IF @TrangThaiBan <> N'Đang bán'
            THROW 50286, N'Sản phẩm thanh lý này đã được bán, đã xử lý hoặc chưa mở bán.', 1;

        DECLARE @FinalAmount DECIMAL(14, 0) = ISNULL(@SoTienThu, @GiaNiemYet);
        IF @FinalAmount IS NULL OR @FinalAmount <= 0
            THROW 50288, N'Số tiền thu bán thanh lý phải lớn hơn 0.', 1;

        DECLARE @Today DATE = CAST(SYSDATETIME() AS DATE);
        DECLARE @CaNgay DATE, @CaTrangThai NVARCHAR(30), @CaNV VARCHAR(20);
        SELECT @CaNgay = NgayLamViec, @CaTrangThai = TrangThaiChotCa, @CaNV = MaNhanVien
        FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE MaCaLamViec = @MaCaLamViec;

        IF @CaTrangThai IS NULL OR @CaTrangThai <> N'Đang mở ca' OR @CaNgay <> @Today
            THROW 50132, N'Ca làm việc không mở trong hôm nay hoặc đã chốt ca, không thể ghi nhận bán thanh lý vào ca này.', 1;

        IF @CaNV <> @MaNhanVienBan AND @VaiTroNV <> N'Chủ tiệm'
            THROW 50133, N'Chỉ nhân viên trực ca hoặc Chủ tiệm mới được ghi nhận thu tiền vào ca làm việc này.', 1;

        -- Tính phần công nợ đơn cũ chưa thu (tiền giặt chưa thanh toán + phí lưu kho tồn đọng) để đối trừ tự động
        DECLARE @TrangThaiTTDonCu NVARCHAR(30);
        SELECT @TrangThaiTTDonCu = TrangThaiThanhToan
        FROM dbo.DONGIATSAY
        WHERE MaDonGiat = @MaDonGiat;

        DECLARE @NoPhiGiatCu DECIMAL(14, 0) = CASE
            WHEN @TrangThaiTTDonCu = N'Chưa thanh toán' THEN dbo.fn_TinhTongThanhToan(@MaDonGiat)
            ELSE CAST(0 AS DECIMAL(14, 0))
        END;
        DECLARE @NoLuuKhoCu DECIMAL(14, 0) = dbo.fn_TinhPhiLuuKho(@MaDonGiat, @Today);
        DECLARE @DaBuTruoc DECIMAL(14, 0) = ISNULL((
            SELECT SUM(b.SoTienBuPhiGiatCu)
            FROM dbo.DONBANTHANHLY b
            INNER JOIN dbo.SANPHAMTHANHLY s2 ON b.MaSanPhamTL = s2.MaSanPhamTL
            WHERE s2.MaDonGiat = @MaDonGiat
        ), 0);

        DECLARE @ConNoCanBu DECIMAL(14, 0) = CASE
            WHEN (@NoPhiGiatCu + @NoLuuKhoCu - @DaBuTruoc) > 0 THEN (@NoPhiGiatCu + @NoLuuKhoCu - @DaBuTruoc)
            ELSE CAST(0 AS DECIMAL(14, 0))
        END;

        DECLARE @SoTienBuPhi DECIMAL(14, 0) = CASE WHEN @FinalAmount >= @ConNoCanBu THEN @ConNoCanBu ELSE @FinalAmount END;
        DECLARE @SoTienDTPhu DECIMAL(14, 0) = @FinalAmount - @SoTienBuPhi;

        DECLARE @MaDonTL VARCHAR(20) = 'BTL' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 3);

        INSERT INTO dbo.DONBANTHANHLY (
            MaDonTL, MaSanPhamTL, SoTienThu, PhuongThucThanhToan,
            MaKhachMua, TenKhachMua, SoTienBuPhiGiatCu, SoTienDoanhThuPhu,
            MaCaLamViec, MaNhanVienBan, GhiChu
        )
        VALUES (
            @MaDonTL, @MaSanPhamTL, @FinalAmount, @PhuongThucThanhToan,
            NULLIF(LTRIM(RTRIM(@MaKhachMua)), ''), @TenKhachMua, @SoTienBuPhi, @SoTienDTPhu,
            @MaCaLamViec, @MaNhanVienBan, NULLIF(LTRIM(RTRIM(@GhiChu)), N'')
        );

        UPDATE dbo.SANPHAMTHANHLY
        SET TrangThaiBan = N'Đã bán',
            ThoiDiemCapNhat = SYSDATETIME()
        WHERE MaSanPhamTL = @MaSanPhamTL;

        IF @PhuongThucThanhToan = N'Tiền mặt'
        BEGIN
            UPDATE dbo.CALAMVIEC
            SET SoTienTheoSo = SoTienTheoSo + @FinalAmount
            WHERE MaCaLamViec = @MaCaLamViec;
        END;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Bán sản phẩm thanh lý 2hand',
            CONCAT(N'SANPHAMTHANHLY:', @MaSanPhamTL),
            CONCAT(
                N'Hóa đơn ', @MaDonTL, N' (', @HinhThuc, N') | Thu: ', FORMAT(@FinalAmount, 'N0', 'vi-VN'),
                N'đ (', @PhuongThucThanhToan, N') | Bù phí đơn ', @MaDonGiat, N': ', FORMAT(@SoTienBuPhi, 'N0', 'vi-VN'),
                N'đ | DT phụ: ', FORMAT(@SoTienDTPhu, 'N0', 'vi-VN'), N'đ'
            ),
            @MaNhanVienBan
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_KeThanhLy2Hand WHERE MaSanPhamTL = @MaSanPhamTL;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ============================================================================
-- PHẦN V2 — PHASE 2: CỔNG KHÁCH HÀNG, THÀNH VIÊN, VÍ, GÓI THÁNG & KHUYẾN MÃI
-- ============================================================================

-- 27. Nạp tiền vào Ví thành viên (cộng két ca nếu Tiền mặt, ghi sổ cái bất biến GIAODICHVI)
CREATE OR ALTER PROCEDURE dbo.sp_NapViThanhVien
    @MaKhachHang         VARCHAR(20),
    @SoTienNap           DECIMAL(14, 0),
    @PhuongThucThanhToan NVARCHAR(30),
    @MaCaLamViec         VARCHAR(20),
    @MaNhanVienThucHien  VARCHAR(20),
    @GhiChu              NVARCHAR(300) = NULL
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
        WHERE MaNhanVien = @MaNhanVienThucHien
          AND TrangThaiLamViec = N'Đang làm việc'
          AND VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy');

        IF @VaiTroNV IS NULL
            THROW 50155, N'Nhân viên không tồn tại, không có quyền hoặc đã nghỉ/khóa.', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.KHACHHANG WHERE MaKhachHang = @MaKhachHang)
            THROW 50251, N'Không tìm thấy khách hàng để nạp ví.', 1;

        IF @SoTienNap IS NULL OR @SoTienNap <= 0
            THROW 50302, N'Số tiền nạp vào ví thành viên phải lớn hơn 0.', 1;

        IF @PhuongThucThanhToan NOT IN (N'Tiền mặt', N'Chuyển khoản')
            THROW 50135, N'Nạp ví chỉ chấp nhận Tiền mặt hoặc Chuyển khoản.', 1;

        DECLARE @Today DATE = CAST(SYSDATETIME() AS DATE);
        DECLARE @CaNgay DATE, @CaTrangThai NVARCHAR(30), @CaNV VARCHAR(20);
        SELECT @CaNgay = NgayLamViec, @CaTrangThai = TrangThaiChotCa, @CaNV = MaNhanVien
        FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE MaCaLamViec = @MaCaLamViec;

        IF @CaTrangThai IS NULL OR @CaTrangThai <> N'Đang mở ca' OR @CaNgay <> @Today
            THROW 50132, N'Ca làm việc không mở trong hôm nay hoặc đã chốt ca, không thể ghi nhận nạp ví vào ca này.', 1;

        IF @CaNV <> @MaNhanVienThucHien AND @VaiTroNV <> N'Chủ tiệm'
            THROW 50133, N'Chỉ nhân viên trực ca hoặc Chủ tiệm mới được ghi nhận thu tiền vào ca làm việc này.', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.TAIKHOANTHANHVIEN WITH (UPDLOCK, HOLDLOCK) WHERE MaKhachHang = @MaKhachHang)
        BEGIN
            INSERT INTO dbo.TAIKHOANTHANHVIEN (MaKhachHang, HangThanhVien, DiemTichLuy, SoDuVi)
            VALUES (@MaKhachHang, N'Đồng', 0, 0);
        END;

        DECLARE @SoDuMoi DECIMAL(14, 0);
        SELECT @SoDuMoi = SoDuVi + @SoTienNap
        FROM dbo.TAIKHOANTHANHVIEN WITH (UPDLOCK, HOLDLOCK)
        WHERE MaKhachHang = @MaKhachHang;

        UPDATE dbo.TAIKHOANTHANHVIEN
        SET SoDuVi = @SoDuMoi,
            NgayCapNhat = SYSDATETIME()
        WHERE MaKhachHang = @MaKhachHang;

        DECLARE @MaGD VARCHAR(20) = 'GDV' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 4);
        INSERT INTO dbo.GIAODICHVI (
            MaGiaoDich, MaKhachHang, LoaiGiaoDich, SoTien, SoDiemThayDoi, SoDuSauGiaoDich,
            PhuongThucThanhToan, MaCaLamViec, MaNhanVien, GhiChu
        )
        VALUES (
            @MaGD, @MaKhachHang, N'Nạp ví', @SoTienNap, 0, @SoDuMoi,
            @PhuongThucThanhToan, @MaCaLamViec, @MaNhanVienThucHien,
            ISNULL(NULLIF(LTRIM(RTRIM(@GhiChu)), N''), CONCAT(N'Nạp ví tại quầy (', @PhuongThucThanhToan, N')'))
        );

        IF @PhuongThucThanhToan = N'Tiền mặt'
        BEGIN
            UPDATE dbo.CALAMVIEC
            SET SoTienTheoSo = SoTienTheoSo + @SoTienNap
            WHERE MaCaLamViec = @MaCaLamViec;
        END;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Nạp ví thành viên',
            CONCAT(N'KHACHHANG:', @MaKhachHang),
            CONCAT(N'Nạp ', FORMAT(@SoTienNap, 'N0', 'vi-VN'), N'đ (', @PhuongThucThanhToan, N') | Số dư mới: ', FORMAT(@SoDuMoi, 'N0', 'vi-VN'), N'đ'),
            @MaNhanVienThucHien
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.vw_KhachHangThanhVien WHERE MaKhachHang = @MaKhachHang;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 28. Đăng ký Gói giặt theo tháng (Kg) cho khách hàng (Tiền mặt / Chuyển khoản / Ví thành viên)
CREATE OR ALTER PROCEDURE dbo.sp_DangKyGoiGiat
    @MaKhachHang         VARCHAR(20),
    @MaGoi               VARCHAR(20),
    @PhuongThucThanhToan NVARCHAR(30),
    @MaCaLamViec         VARCHAR(20) = NULL,
    @MaNhanVienThucHien  VARCHAR(20)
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
        WHERE MaNhanVien = @MaNhanVienThucHien
          AND TrangThaiLamViec = N'Đang làm việc'
          AND VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy');

        IF @VaiTroNV IS NULL
            THROW 50155, N'Nhân viên không tồn tại, không có quyền hoặc đã nghỉ/khóa.', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.KHACHHANG WHERE MaKhachHang = @MaKhachHang)
            THROW 50251, N'Không tìm thấy khách hàng đăng ký gói giặt.', 1;

        DECLARE @TenGoi NVARCHAR(120), @SoKg DECIMAL(10, 2), @SoNgay INT, @GiaBan DECIMAL(12, 0), @TrangThaiGoi NVARCHAR(30);
        SELECT
            @TenGoi = TenGoi,
            @SoKg = SoKgDinhMuc,
            @SoNgay = SoNgayHieuLuc,
            @GiaBan = GiaBan,
            @TrangThaiGoi = TrangThaiApDung
        FROM dbo.GOIDICHVU
        WHERE MaGoi = @MaGoi;

        IF @TenGoi IS NULL OR @TrangThaiGoi <> N'Đang áp dụng'
            THROW 50303, N'Gói giặt tháng không tồn tại hoặc đã ngừng áp dụng.', 1;

        IF @PhuongThucThanhToan NOT IN (N'Tiền mặt', N'Chuyển khoản', N'Ví thành viên')
            THROW 50135, N'Phương thức thanh toán gói tháng không hợp lệ.', 1;

        DECLARE @Today DATE = CAST(SYSDATETIME() AS DATE);
        IF @PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản')
        BEGIN
            DECLARE @CaNgay DATE, @CaTrangThai NVARCHAR(30), @CaNV VARCHAR(20);
            SELECT @CaNgay = NgayLamViec, @CaTrangThai = TrangThaiChotCa, @CaNV = MaNhanVien
            FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
            WHERE MaCaLamViec = @MaCaLamViec;

            IF @CaTrangThai IS NULL OR @CaTrangThai <> N'Đang mở ca' OR @CaNgay <> @Today
                THROW 50132, N'Ca làm việc không mở trong hôm nay hoặc đã chốt ca, không thể ghi nhận bán gói vào ca này.', 1;

            IF @CaNV <> @MaNhanVienThucHien AND @VaiTroNV <> N'Chủ tiệm'
                THROW 50133, N'Chỉ nhân viên trực ca hoặc Chủ tiệm mới được ghi nhận thu tiền vào ca làm việc này.', 1;
        END
        ELSE
        BEGIN
            DECLARE @SoDuHienTai DECIMAL(14, 0);
            SELECT @SoDuHienTai = SoDuVi
            FROM dbo.TAIKHOANTHANHVIEN WITH (UPDLOCK, HOLDLOCK)
            WHERE MaKhachHang = @MaKhachHang;

            IF @SoDuHienTai IS NULL OR @SoDuHienTai < @GiaBan
                THROW 50301, N'Số dư ví thành viên không đủ để mua gói giặt tháng này.', 1;

            DECLARE @SoDuMoi DECIMAL(14, 0) = @SoDuHienTai - @GiaBan;
            UPDATE dbo.TAIKHOANTHANHVIEN
            SET SoDuVi = @SoDuMoi,
                NgayCapNhat = SYSDATETIME()
            WHERE MaKhachHang = @MaKhachHang;

            INSERT INTO dbo.GIAODICHVI (
                MaGiaoDich, MaKhachHang, LoaiGiaoDich, SoTien, SoDiemThayDoi, SoDuSauGiaoDich,
                PhuongThucThanhToan, MaCaLamViec, MaNhanVien, GhiChu
            )
            VALUES (
                'GDV' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 4),
                @MaKhachHang, N'Mua gói tháng', -@GiaBan, 0, @SoDuMoi,
                N'Ví thành viên', @MaCaLamViec, @MaNhanVienThucHien,
                CONCAT(N'Mua gói ', @TenGoi, N' (', @SoKg, N'kg)')
            );
        END;

        DECLARE @MaDK VARCHAR(20) = 'DKG' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 3);
        DECLARE @NgayHetHan DATE = DATEADD(DAY, @SoNgay, @Today);

        INSERT INTO dbo.DANGKYGOIGIAT (
            MaDangKyGoi, MaKhachHang, MaGoi, NgayBatDau, NgayHetHan,
            SoKgBanDau, SoKgConLai, GiaMuaThucTe, PhuongThucThanhToan,
            TrangThai, MaCaLamViec, MaNhanVien
        )
        VALUES (
            @MaDK, @MaKhachHang, @MaGoi, @Today, @NgayHetHan,
            @SoKg, @SoKg, @GiaBan, @PhuongThucThanhToan,
            N'Đang hiệu lực', @MaCaLamViec, @MaNhanVienThucHien
        );

        IF @PhuongThucThanhToan = N'Tiền mặt'
        BEGIN
            UPDATE dbo.CALAMVIEC
            SET SoTienTheoSo = SoTienTheoSo + @GiaBan
            WHERE MaCaLamViec = @MaCaLamViec;
        END;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Đăng ký gói giặt tháng',
            CONCAT(N'DANGKYGOIGIAT:', @MaDK),
            CONCAT(N'Khách ', @MaKhachHang, N' mua ', @TenGoi, N' (', @SoKg, N'kg, ', FORMAT(@GiaBan, 'N0', 'vi-VN'), N'đ - ', @PhuongThucThanhToan, N')'),
            @MaNhanVienThucHien
        );

        COMMIT TRANSACTION;

        SELECT dk.*, g.TenGoi, g.MoTa
        FROM dbo.DANGKYGOIGIAT dk
        INNER JOIN dbo.GOIDICHVU g ON dk.MaGoi = g.MaGoi
        WHERE dk.MaDangKyGoi = @MaDK;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 29. Khấu trừ Kg từ Gói giặt tháng vào đơn giặt đã cân (khóa UPDLOCK chống trừ âm số kg)
CREATE OR ALTER PROCEDURE dbo.sp_KhauTruGoiGiatChoDon
    @MaDonGiat          VARCHAR(20),
    @MaDangKyGoi        VARCHAR(20) = NULL,
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaNhanVienThucHien
              AND TrangThaiLamViec = N'Đang làm việc'
              AND VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy')
        )
            THROW 50155, N'Nhân viên không tồn tại, không có quyền hoặc đã nghỉ/khóa.', 1;

        DECLARE @DonTrangThai NVARCHAR(30), @DonTT NVARCHAR(30), @MaKhachHang VARCHAR(20);
        SELECT @DonTrangThai = TrangThaiDon, @DonTT = TrangThaiThanhToan, @MaKhachHang = MaKhachHang
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        IF @DonTrangThai IS NULL
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        IF @DonTT = N'Đã thanh toán' OR @DonTrangThai IN (N'Đã hủy', N'Đã trả hàng')
            THROW 50304, N'Chỉ áp dụng khấu trừ gói tháng cho đơn chưa thanh toán và chưa hủy/trả.', 1;

        IF EXISTS (SELECT 1 FROM dbo.SUDUNGGOIGIAT WHERE MaDonGiat = @MaDonGiat)
            THROW 50305, N'Đơn giặt này đã được khấu trừ gói giặt tháng trước đó.', 1;

        IF EXISTS (
            SELECT 1 FROM dbo.CHITIETDONGIAT ct
            INNER JOIN dbo.DICHVU dv ON ct.MaDichVu = dv.MaDichVu
            WHERE ct.MaDonGiat = @MaDonGiat AND dv.DonViTinh = N'Kg' AND ct.SoLuong <= 0
        )
            THROW 50131, N'Vui lòng cập nhật cân nặng sau giặt trước khi khấu trừ gói tháng.', 1;

        DECLARE @TongKgDon DECIMAL(10, 2) = 0, @TongTienKgDon DECIMAL(14, 0) = 0;
        SELECT
            @TongKgDon = ISNULL(SUM(ct.SoLuong), 0),
            @TongTienKgDon = ISNULL(SUM(dbo.fn_TinhThanhTienDong(ct.SoLuong, ct.DonGiaApDung, dv.MucGiaToiThieu, dv.DonViTinh)), 0)
        FROM dbo.CHITIETDONGIAT ct
        INNER JOIN dbo.DICHVU dv ON ct.MaDichVu = dv.MaDichVu
        WHERE ct.MaDonGiat = @MaDonGiat
          AND dv.DonViTinh = N'Kg';

        IF @TongKgDon <= 0
            THROW 50306, N'Đơn giặt không có dịch vụ tính theo Kg để khấu trừ gói tháng.', 1;

        DECLARE @Today DATE = CAST(SYSDATETIME() AS DATE);
        DECLARE @SoKgConLai DECIMAL(10, 2);

        IF @MaDangKyGoi IS NULL
        BEGIN
            SELECT TOP (1) @MaDangKyGoi = MaDangKyGoi, @SoKgConLai = SoKgConLai
            FROM dbo.DANGKYGOIGIAT WITH (UPDLOCK, HOLDLOCK)
            WHERE MaKhachHang = @MaKhachHang
              AND TrangThai = N'Đang hiệu lực'
              AND NgayHetHan >= @Today
              AND SoKgConLai > 0
            ORDER BY NgayHetHan ASC, ThoiDiemDangKy ASC;
        END
        ELSE
        BEGIN
            SELECT @SoKgConLai = SoKgConLai
            FROM dbo.DANGKYGOIGIAT WITH (UPDLOCK, HOLDLOCK)
            WHERE MaDangKyGoi = @MaDangKyGoi
              AND MaKhachHang = @MaKhachHang
              AND TrangThai = N'Đang hiệu lực'
              AND NgayHetHan >= @Today
              AND SoKgConLai > 0;
        END;

        IF @MaDangKyGoi IS NULL OR @SoKgConLai IS NULL OR @SoKgConLai <= 0
            THROW 50307, N'Khách hàng không có gói giặt tháng còn hiệu lực và còn số Kg khả dụng.', 1;

        DECLARE @KgTru DECIMAL(10, 2) = CASE WHEN @SoKgConLai >= @TongKgDon THEN @TongKgDon ELSE @SoKgConLai END;
        DECLARE @TienGiam DECIMAL(14, 0) = CASE
            WHEN @KgTru >= @TongKgDon THEN @TongTienKgDon
            ELSE CAST(ROUND(@TongTienKgDon * (@KgTru / @TongKgDon), 0) AS DECIMAL(14, 0))
        END;

        DECLARE @KgMoi DECIMAL(10, 2) = @SoKgConLai - @KgTru;
        UPDATE dbo.DANGKYGOIGIAT
        SET SoKgConLai = @KgMoi,
            TrangThai = CASE WHEN @KgMoi <= 0 THEN N'Đã dùng hết' ELSE TrangThai END
        WHERE MaDangKyGoi = @MaDangKyGoi;

        DECLARE @MaSD VARCHAR(20) = 'SDG' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 3);
        INSERT INTO dbo.SUDUNGGOIGIAT (MaSuDungGoi, MaDangKyGoi, MaDonGiat, SoKgKhauTru, SoTienGiamTuGoi, MaNhanVien)
        VALUES (@MaSD, @MaDangKyGoi, @MaDonGiat, @KgTru, @TienGiam, @MaNhanVienThucHien);

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Khấu trừ gói giặt tháng',
            CONCAT(N'DONGIATSAY:', @MaDonGiat),
            CONCAT(N'Trừ ', @KgTru, N'kg từ gói ', @MaDangKyGoi, N' (giảm ', FORMAT(@TienGiam, 'N0', 'vi-VN'), N'đ, còn ', @KgMoi, N'kg)'),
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

-- 30. Áp dụng Mã khuyến mãi / Voucher giờ thấp điểm vào đơn giặt (khóa UPDLOCK chống vượt GioiHanLuot)
CREATE OR ALTER PROCEDURE dbo.sp_ApDungKhuyenMaiChoDon
    @MaDonGiat          VARCHAR(20),
    @MaCode             VARCHAR(30),
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaNhanVienThucHien
              AND TrangThaiLamViec = N'Đang làm việc'
              AND VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy')
        )
            THROW 50155, N'Nhân viên không tồn tại, không có quyền hoặc đã nghỉ/khóa.', 1;

        SET @MaCode = UPPER(NULLIF(LTRIM(RTRIM(@MaCode)), ''));
        IF @MaCode IS NULL
            THROW 50308, N'Vui lòng nhập mã khuyến mãi hợp lệ.', 1;

        DECLARE @DonTrangThai NVARCHAR(30), @DonTT NVARCHAR(30), @DonTao DATETIME2(0);
        SELECT @DonTrangThai = TrangThaiDon, @DonTT = TrangThaiThanhToan, @DonTao = ThoiDiemTao
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDonGiat = @MaDonGiat;

        IF @DonTrangThai IS NULL
            THROW 50120, N'Không tìm thấy đơn giặt sấy.', 1;

        IF @DonTT = N'Đã thanh toán' OR @DonTrangThai IN (N'Đã hủy', N'Đã trả hàng')
            THROW 50304, N'Chỉ áp dụng mã khuyến mãi cho đơn chưa thanh toán và chưa hủy/trả.', 1;

        IF EXISTS (SELECT 1 FROM dbo.APDUNGKHUYENMAI WHERE MaDonGiat = @MaDonGiat)
            THROW 50309, N'Đơn giặt này đã áp dụng một mã khuyến mãi trước đó.', 1;

        DECLARE @MaKM VARCHAR(20), @LoaiGiam NVARCHAR(20), @GiaTri DECIMAL(12, 0), @GiamToiDa DECIMAL(12, 0),
                @DonTTMin DECIMAL(12, 0), @GioBD TIME(0), @GioKT TIME(0), @NgayBD DATE, @NgayKT DATE,
                @GioiHan INT, @DaDung INT, @TrangThaiKM NVARCHAR(30);

        SELECT
            @MaKM = MaKhuyenMai,
            @LoaiGiam = LoaiGiam,
            @GiaTri = GiaTriGiam,
            @GiamToiDa = GiamToiDa,
            @DonTTMin = DonToiThieu,
            @GioBD = GioBatDauApDung,
            @GioKT = GioKetThucApDung,
            @NgayBD = NgayBatDau,
            @NgayKT = NgayKetThuc,
            @GioiHan = GioiHanLuot,
            @DaDung = DaSuDung,
            @TrangThaiKM = TrangThai
        FROM dbo.KHUYENMAI WITH (UPDLOCK, HOLDLOCK)
        WHERE UPPER(MaCode) = @MaCode;

        IF @MaKM IS NULL
            THROW 50308, N'Mã khuyến mãi không tồn tại trên hệ thống.', 1;

        DECLARE @Today DATE = CAST(SYSDATETIME() AS DATE);
        IF @TrangThaiKM <> N'Đang áp dụng' OR @Today < @NgayBD OR @Today > @NgayKT
            THROW 50310, N'Mã khuyến mãi đã hết hạn hoặc đang tạm ngừng áp dụng.', 1;

        IF @GioiHan IS NOT NULL AND @DaDung >= @GioiHan
            THROW 50311, N'Mã khuyến mãi đã hết lượt sử dụng.', 1;

        IF @GioBD IS NOT NULL AND @GioKT IS NOT NULL
        BEGIN
            DECLARE @GioDon TIME(0) = CAST(@DonTao AS TIME(0));
            IF @GioDon < @GioBD OR @GioDon > @GioKT
                THROW 50312, N'Đơn giặt không nằm trong khung giờ thấp điểm áp dụng của mã khuyến mãi này.', 1;
        END;

        DECLARE @TongTienDV DECIMAL(14, 0), @TongPhaiThuHienTai DECIMAL(14, 0);
        SELECT @TongTienDV = TongTienDichVu, @TongPhaiThuHienTai = TongTienThanhToan
        FROM dbo.fn_TinhTienDonGiat_ITVF(@MaDonGiat);

        IF @TongTienDV < @DonTTMin
            THROW 50313, N'Giá trị dịch vụ của đơn chưa đạt mức đơn tối thiểu để áp dụng mã khuyến mãi này.', 1;

        DECLARE @SoTienGiam DECIMAL(14, 0) = CASE
            WHEN @LoaiGiam = N'Phần trăm' THEN CAST(ROUND(@TongTienDV * @GiaTri / 100.0, 0) AS DECIMAL(14, 0))
            ELSE @GiaTri
        END;

        IF @GiamToiDa IS NOT NULL AND @SoTienGiam > @GiamToiDa
            SET @SoTienGiam = @GiamToiDa;

        IF @SoTienGiam > @TongPhaiThuHienTai
            SET @SoTienGiam = @TongPhaiThuHienTai;

        IF @SoTienGiam <= 0
            THROW 50313, N'Đơn giặt hiện không còn phần tiền cần giảm để áp dụng mã khuyến mãi.', 1;

        INSERT INTO dbo.APDUNGKHUYENMAI (MaDonGiat, MaKhuyenMai, SoTienGiam, MaNhanVien)
        VALUES (@MaDonGiat, @MaKM, @SoTienGiam, @MaNhanVienThucHien);

        UPDATE dbo.KHUYENMAI
        SET DaSuDung = DaSuDung + 1
        WHERE MaKhuyenMai = @MaKM;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Áp dụng mã khuyến mãi',
            CONCAT(N'DONGIATSAY:', @MaDonGiat),
            CONCAT(N'Áp mã ', @MaCode, N' giảm ', FORMAT(@SoTienGiam, 'N0', 'vi-VN'), N'đ'),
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

-- 31. Chủ tiệm tạo Gói giặt tháng mới
CREATE OR ALTER PROCEDURE dbo.sp_TaoGoiDichVu
    @MaGoi          VARCHAR(20) = NULL,
    @TenGoi         NVARCHAR(120),
    @MoTa           NVARCHAR(300) = NULL,
    @SoKgDinhMuc    DECIMAL(10, 2),
    @SoNgayHieuLuc  INT,
    @GiaBan         DECIMAL(12, 0),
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
            WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50314, N'Chỉ Chủ tiệm đang làm việc mới có quyền tạo gói giặt tháng hoặc khuyến mãi.', 1;

        SET @MaGoi = ISNULL(NULLIF(LTRIM(RTRIM(@MaGoi)), ''), 'GOI_' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss'));

        INSERT INTO dbo.GOIDICHVU (MaGoi, TenGoi, MoTa, SoKgDinhMuc, SoNgayHieuLuc, GiaBan, TrangThaiApDung)
        VALUES (@MaGoi, LTRIM(RTRIM(@TenGoi)), NULLIF(LTRIM(RTRIM(@MoTa)), N''), @SoKgDinhMuc, @SoNgayHieuLuc, @GiaBan, N'Đang áp dụng');

        COMMIT TRANSACTION;
        SELECT * FROM dbo.GOIDICHVU WHERE MaGoi = @MaGoi;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 32. Chủ tiệm tạo & bật/tắt Chương trình khuyến mãi (Voucher)
CREATE OR ALTER PROCEDURE dbo.sp_TaoKhuyenMai
    @MaCode          VARCHAR(30),
    @TenChuongTrinh  NVARCHAR(150),
    @LoaiGiam        NVARCHAR(20),
    @GiaTriGiam      DECIMAL(12, 0),
    @GiamToiDa       DECIMAL(12, 0) = NULL,
    @DonToiThieu     DECIMAL(12, 0) = 0,
    @GioBatDauApDung TIME(0) = NULL,
    @GioKetThucApDung TIME(0) = NULL,
    @NgayBatDau      DATE,
    @NgayKetThuc     DATE,
    @GioiHanLuot     INT = NULL,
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
            WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50314, N'Chỉ Chủ tiệm đang làm việc mới có quyền tạo gói giặt tháng hoặc khuyến mãi.', 1;

        DECLARE @CleanCode VARCHAR(30) = UPPER(LTRIM(RTRIM(@MaCode)));
        DECLARE @MaKM VARCHAR(20) = 'KM' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 3);

        INSERT INTO dbo.KHUYENMAI (
            MaKhuyenMai, MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa,
            DonToiThieu, GioBatDauApDung, GioKetThucApDung, NgayBatDau, NgayKetThuc, GioiHanLuot, TrangThai
        )
        VALUES (
            @MaKM, @CleanCode, LTRIM(RTRIM(@TenChuongTrinh)), @LoaiGiam, @GiaTriGiam, @GiamToiDa,
            ISNULL(@DonToiThieu, 0), @GioBatDauApDung, @GioKetThucApDung, @NgayBatDau, @NgayKetThuc, @GioiHanLuot, N'Đang áp dụng'
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.KHUYENMAI WHERE MaKhuyenMai = @MaKM;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_DoiTrangThaiKhuyenMai
    @MaKhuyenMai VARCHAR(20),
    @TrangThai   NVARCHAR(30),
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
            WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50314, N'Chỉ Chủ tiệm đang làm việc mới có quyền thay đổi trạng thái khuyến mãi.', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.KHUYENMAI WHERE MaKhuyenMai = @MaKhuyenMai)
            THROW 50308, N'Không tìm thấy chương trình khuyến mãi.', 1;

        UPDATE dbo.KHUYENMAI SET TrangThai = @TrangThai WHERE MaKhuyenMai = @MaKhuyenMai;

        COMMIT TRANSACTION;
        SELECT * FROM dbo.KHUYENMAI WHERE MaKhuyenMai = @MaKhuyenMai;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 33. Khách hàng đặt lịch lấy đồ online từ Cổng Khách hàng (/portal)
CREATE OR ALTER PROCEDURE dbo.sp_TaoDatLichOnline
    @HoTenKhach       NVARCHAR(100),
    @SoDienThoai      VARCHAR(15),
    @DiaChiLayDo      NVARCHAR(255),
    @ThoiGianHenLay   DATETIME2(0),
    @NhomDichVuDuKien NVARCHAR(100) = N'Giặt sấy áo quần',
    @GhiChu           NVARCHAR(400) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @MaDL VARCHAR(20) = 'DLO' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 3);

        INSERT INTO dbo.DATLICHONLINE (
            MaDatLich, HoTenKhach, SoDienThoai, DiaChiLayDo, ThoiGianHenLay,
            NhomDichVuDuKien, GhiChu, TrangThaiDatLich
        )
        VALUES (
            @MaDL, LTRIM(RTRIM(@HoTenKhach)), LTRIM(RTRIM(@SoDienThoai)), LTRIM(RTRIM(@DiaChiLayDo)),
            @ThoiGianHenLay, ISNULL(NULLIF(LTRIM(RTRIM(@NhomDichVuDuKien)), N''), N'Giặt sấy áo quần'),
            NULLIF(LTRIM(RTRIM(@GhiChu)), N''), N'Chờ xác nhận'
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.DATLICHONLINE WHERE MaDatLich = @MaDL;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 34. Quầy POS xác nhận hoặc hủy đặt lịch online (khi xác nhận sẽ tự tạo DONGIATSAY + YEUCAUGIAONHAN lấy đồ tận nơi)
CREATE OR ALTER PROCEDURE dbo.sp_XacNhanDatLichOnline
    @MaDatLich          VARCHAR(20),
    @HanhDong           NVARCHAR(20), -- N'Xác nhận' | N'Hủy'
    @MaDichVuMacDinh    VARCHAR(20) = 'DV_AQ_GS',
    @MaNhanVienShipper  VARCHAR(20) = NULL,
    @MaNhanVienXuLy     VARCHAR(20),
    @GhiChu             NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienXuLy;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaNhanVienXuLy
              AND TrangThaiLamViec = N'Đang làm việc'
              AND VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy')
        )
            THROW 50155, N'Nhân viên không tồn tại, không có quyền hoặc đã nghỉ/khóa.', 1;

        DECLARE @HoTen NVARCHAR(100), @SDT VARCHAR(15), @DiaChi NVARCHAR(255),
                @GioHen DATETIME2(0), @NhomDV NVARCHAR(100), @GhiChuCu NVARCHAR(400), @TrangThai NVARCHAR(30);

        SELECT
            @HoTen = HoTenKhach, @SDT = SoDienThoai, @DiaChi = DiaChiLayDo,
            @GioHen = ThoiGianHenLay, @NhomDV = NhomDichVuDuKien, @GhiChuCu = GhiChu, @TrangThai = TrangThaiDatLich
        FROM dbo.DATLICHONLINE WITH (UPDLOCK, HOLDLOCK)
        WHERE MaDatLich = @MaDatLich;

        IF @TrangThai IS NULL
            THROW 50315, N'Không tìm thấy yêu cầu đặt lịch online.', 1;

        IF @TrangThai <> N'Chờ xác nhận'
            THROW 50316, N'Yêu cầu đặt lịch online này đã được xử lý trước đó.', 1;

        IF @HanhDong = N'Hủy'
        BEGIN
            UPDATE dbo.DATLICHONLINE
            SET TrangThaiDatLich = N'Đã hủy',
                MaNhanVienXuLy = @MaNhanVienXuLy,
                GhiChu = COALESCE(NULLIF(LTRIM(RTRIM(@GhiChu)), N''), GhiChu),
                ThoiDiemCapNhat = SYSDATETIME()
            WHERE MaDatLich = @MaDatLich;

            COMMIT TRANSACTION;
            SELECT * FROM dbo.DATLICHONLINE WHERE MaDatLich = @MaDatLich;
            RETURN;
        END;

        -- Tìm hoặc tạo khách hàng
        DECLARE @MaKH VARCHAR(20);
        SELECT @MaKH = MaKhachHang FROM dbo.KHACHHANG WHERE SoDienThoai = @SDT;
        IF @MaKH IS NULL
        BEGIN
            SET @MaKH = 'KH' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 2);
            INSERT INTO dbo.KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi)
            VALUES (@MaKH, @HoTen, @SDT, @DiaChi);
        END;

        -- Đảm bảo dịch vụ mặc định đang áp dụng
        DECLARE @DVUse VARCHAR(20) = @MaDichVuMacDinh;
        DECLARE @DonGia DECIMAL(12, 0), @DVT NVARCHAR(20);
        SELECT @DonGia = DonGiaNiemYet, @DVT = DonViTinh
        FROM dbo.DICHVU
        WHERE MaDichVu = @DVUse AND TrangThaiApDung = N'Đang áp dụng';

        IF @DonGia IS NULL
        BEGIN
            SELECT TOP (1) @DVUse = MaDichVu, @DonGia = DonGiaNiemYet, @DVT = DonViTinh
            FROM dbo.DICHVU
            WHERE TrangThaiApDung = N'Đang áp dụng' AND DonViTinh = N'Kg'
            ORDER BY MaDichVu;
        END;

        DECLARE @MaDonMoi VARCHAR(20) = 'DG' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 4);
        DECLARE @MaTraCuuMoi VARCHAR(32) = UPPER(LEFT(REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', ''), 16));
        DECLARE @HenTra DATETIME2(0) = DATEADD(HOUR, 24, @GioHen);

        INSERT INTO dbo.DONGIATSAY (
            MaDonGiat, MaTraCuu, ThoiDiemTao, ThoiGianHenTra, TrangThaiDon,
            TrangThaiThanhToan, GhiChu, MaKhachHang, MaNhanVien
        )
        VALUES (
            @MaDonMoi, @MaTraCuuMoi, SYSDATETIME(), @HenTra, N'Nhận đồ', N'Chưa thanh toán',
            CONCAT(N'[Đặt lịch online ', @MaDatLich, N' - ', @NhomDV, N'] ', ISNULL(@GhiChuCu, N'')),
            @MaKH, @MaNhanVienXuLy
        );

        INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung)
        VALUES (@MaDonMoi, @DVUse, CASE WHEN @DVT = N'Chiếc' THEN 1 ELSE 0 END, @DonGia);

        DECLARE @MaYC VARCHAR(20) = 'YC' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 4);
        INSERT INTO dbo.YEUCAUGIAONHAN (
            MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan, ThoiGianHen,
            PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan, GhiChu, MaDonGiat, MaNhanVien
        )
        VALUES (
            @MaYC, N'Lấy đồ tận nơi', @DiaChi, @SDT, @GioHen,
            20000, 0, N'Chờ lấy đồ', CONCAT(N'Đặt lịch online ', @MaDatLich), @MaDonMoi, NULLIF(LTRIM(RTRIM(@MaNhanVienShipper)), '')
        );

        UPDATE dbo.DATLICHONLINE
        SET TrangThaiDatLich = N'Đã xác nhận',
            MaDonGiat = @MaDonMoi,
            MaNhanVienXuLy = @MaNhanVienXuLy,
            ThoiDiemCapNhat = SYSDATETIME()
        WHERE MaDatLich = @MaDatLich;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Xác nhận đặt lịch online',
            CONCAT(N'DATLICHONLINE:', @MaDatLich),
            CONCAT(N'Tạo đơn ', @MaDonMoi, N' + lượt lấy đồ ', @MaYC),
            @MaNhanVienXuLy
        );

        COMMIT TRANSACTION;

        SELECT d.*, dg.MaTraCuu
        FROM dbo.DATLICHONLINE d
        LEFT JOIN dbo.DONGIATSAY dg ON d.MaDonGiat = dg.MaDonGiat
        WHERE d.MaDatLich = @MaDatLich;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 35. Khách hàng gửi đánh giá dịch vụ 1–5 sao qua MaTraCuu trên Cổng Khách hàng
CREATE OR ALTER PROCEDURE dbo.sp_GuiDanhGiaDichVu
    @MaTraCuu   VARCHAR(32),
    @SoSao      TINYINT,
    @TheNhanXet NVARCHAR(250) = NULL,
    @NhanXet    NVARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        IF @SoSao IS NULL OR @SoSao < 1 OR @SoSao > 5
            THROW 50317, N'Số sao đánh giá phải nằm từ 1 đến 5.', 1;

        DECLARE @MaDonGiat VARCHAR(20), @MaKhachHang VARCHAR(20), @TrangThaiDon NVARCHAR(30);
        SELECT @MaDonGiat = MaDonGiat, @MaKhachHang = MaKhachHang, @TrangThaiDon = TrangThaiDon
        FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
        WHERE MaTraCuu = UPPER(LTRIM(RTRIM(@MaTraCuu)));

        IF @MaDonGiat IS NULL
            THROW 50318, N'Không tìm thấy đơn giặt tương ứng với mã tra cứu.', 1;

        IF @TrangThaiDon = N'Đã hủy'
            THROW 50319, N'Không thể đánh giá đơn giặt đã bị hủy.', 1;

        IF EXISTS (SELECT 1 FROM dbo.DANHGIADICHVU WHERE MaDonGiat = @MaDonGiat)
            THROW 50320, N'Đơn giặt này đã được gửi đánh giá trước đó.', 1;

        DECLARE @MaDG VARCHAR(20) = 'DGV' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 3);
        INSERT INTO dbo.DANHGIADICHVU (MaDanhGia, MaDonGiat, MaKhachHang, SoSao, TheNhanXet, NhanXet)
        VALUES (
            @MaDG, @MaDonGiat, @MaKhachHang, @SoSao,
            NULLIF(LTRIM(RTRIM(@TheNhanXet)), N''),
            NULLIF(LTRIM(RTRIM(@NhanXet)), N'')
        );

        COMMIT TRANSACTION;

        SELECT * FROM dbo.DANHGIADICHVU WHERE MaDanhGia = @MaDG;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ============================================================================
-- PHẦN V2 — PHASE 3: GIẶT HỢP ĐỒNG B2B (KHÁCH SẠN, HOMESTAY, SPA TẠI HUẾ)
-- ============================================================================

-- 36. Chủ tiệm tạo Hợp đồng B2B mới (tự động gắn hoặc tạo KHACHHANG doanh nghiệp)
CREATE OR ALTER PROCEDURE dbo.sp_TaoHopDongB2B
    @SoHopDong          VARCHAR(40),
    @TenDonVi           NVARCHAR(150),
    @LoaiDoiTac         NVARCHAR(40)  = N'Khách sạn',
    @NguoiDaiDien       NVARCHAR(100) = NULL,
    @SoDienThoaiLienHe  VARCHAR(15),
    @DiaChi             NVARCHAR(255) = NULL,
    @MaSoThue           VARCHAR(20)   = NULL,
    @Email              VARCHAR(120)  = NULL,
    @ChuKyDoiSoat       NVARCHAR(20)  = N'Tháng',
    @NgayChotSo         TINYINT       = 28,
    @HanMucCongNo       DECIMAL(14, 0) = 15000000,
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

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50330, N'Chỉ Chủ tiệm đang làm việc mới có quyền tạo/cập nhật hợp đồng, bảng giá hoặc chốt công nợ B2B.', 1;

        SET @SoHopDong = UPPER(NULLIF(LTRIM(RTRIM(@SoHopDong)), ''));
        SET @SoDienThoaiLienHe = NULLIF(LTRIM(RTRIM(@SoDienThoaiLienHe)), '');
        IF @SoHopDong IS NULL OR NULLIF(LTRIM(RTRIM(@TenDonVi)), N'') IS NULL OR @SoDienThoaiLienHe IS NULL
            THROW 50337, N'Vui lòng nhập đầy đủ số hợp đồng, tên đơn vị và số điện thoại liên hệ.', 1;

        DECLARE @MaKH VARCHAR(20);
        SELECT @MaKH = MaKhachHang FROM dbo.KHACHHANG WHERE SoDienThoai = @SoDienThoaiLienHe;
        IF @MaKH IS NULL
        BEGIN
            SET @MaKH = 'KHB2B_' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 2);
            INSERT INTO dbo.KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi, LoaiKhachHang, MaSoThue, Email)
            VALUES (
                @MaKH, LTRIM(RTRIM(@TenDonVi)), @SoDienThoaiLienHe,
                NULLIF(LTRIM(RTRIM(@DiaChi)), N''), N'Doanh nghiệp B2B',
                NULLIF(LTRIM(RTRIM(@MaSoThue)), ''), NULLIF(LTRIM(RTRIM(@Email)), '')
            );
        END
        ELSE
        BEGIN
            UPDATE dbo.KHACHHANG
            SET LoaiKhachHang = N'Doanh nghiệp B2B',
                MaSoThue = COALESCE(NULLIF(LTRIM(RTRIM(@MaSoThue)), ''), MaSoThue),
                Email = COALESCE(NULLIF(LTRIM(RTRIM(@Email)), ''), Email),
                DiaChi = COALESCE(NULLIF(LTRIM(RTRIM(@DiaChi)), N''), DiaChi)
            WHERE MaKhachHang = @MaKH;
        END;

        DECLARE @MaHD VARCHAR(20) = 'HDB' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 3);

        INSERT INTO dbo.HOPDONGB2B (
            MaHopDong, MaKhachHang, SoHopDong, TenDonVi, LoaiDoiTac, NguoiDaiDien,
            SoDienThoaiLienHe, ChuKyDoiSoat, NgayChotSo, HanMucCongNo,
            NgayBatDau, NgayKetThuc, TrangThaiHopDong, GhiChu
        )
        VALUES (
            @MaHD, @MaKH, @SoHopDong, LTRIM(RTRIM(@TenDonVi)), @LoaiDoiTac,
            NULLIF(LTRIM(RTRIM(@NguoiDaiDien)), N''), @SoDienThoaiLienHe,
            @ChuKyDoiSoat, ISNULL(@NgayChotSo, 28), ISNULL(@HanMucCongNo, 15000000),
            @NgayBatDau, @NgayKetThuc, N'Đang hiệu lực', NULLIF(LTRIM(RTRIM(@GhiChu)), N'')
        );

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Tạo hợp đồng B2B',
            CONCAT(N'HOPDONGB2B:', @MaHD),
            CONCAT(N'HĐ ', @SoHopDong, N' - ', LTRIM(RTRIM(@TenDonVi)), N' | Hạn mức: ', FORMAT(ISNULL(@HanMucCongNo, 0), 'N0', 'vi-VN'), N'đ'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_HopDongB2B_CongNo WHERE MaHopDong = @MaHD;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 37. Chủ tiệm cập nhật trạng thái / hạn mức hợp đồng B2B
CREATE OR ALTER PROCEDURE dbo.sp_CapNhatHopDongB2B
    @MaHopDong        VARCHAR(20),
    @HanMucCongNo     DECIMAL(14, 0) = NULL,
    @NgayKetThuc      DATE           = NULL,
    @TrangThaiHopDong NVARCHAR(30)   = NULL,
    @GhiChu           NVARCHAR(400)  = NULL,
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
            WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50330, N'Chỉ Chủ tiệm đang làm việc mới có quyền cập nhật hợp đồng B2B.', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.HOPDONGB2B WHERE MaHopDong = @MaHopDong)
            THROW 50331, N'Không tìm thấy hợp đồng B2B.', 1;

        UPDATE dbo.HOPDONGB2B
        SET HanMucCongNo     = ISNULL(@HanMucCongNo, HanMucCongNo),
            NgayKetThuc      = ISNULL(@NgayKetThuc, NgayKetThuc),
            TrangThaiHopDong = ISNULL(@TrangThaiHopDong, TrangThaiHopDong),
            GhiChu           = COALESCE(NULLIF(LTRIM(RTRIM(@GhiChu)), N''), GhiChu)
        WHERE MaHopDong = @MaHopDong;

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_HopDongB2B_CongNo WHERE MaHopDong = @MaHopDong;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 38. Chủ tiệm cấu hình Bảng giá riêng theo Hợp đồng B2B
CREATE OR ALTER PROCEDURE dbo.sp_CauHinhBangGiaB2B
    @MaHopDong             VARCHAR(20),
    @MaDichVu              VARCHAR(20),
    @DonGiaHopDong         DECIMAL(12, 0),
    @MucGiaToiThieuHopDong DECIMAL(12, 0) = 0,
    @MaChuTiem             VARCHAR(20)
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
            THROW 50330, N'Chỉ Chủ tiệm đang làm việc mới có quyền cấu hình bảng giá B2B.', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.HOPDONGB2B WHERE MaHopDong = @MaHopDong)
            THROW 50331, N'Không tìm thấy hợp đồng B2B.', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.DICHVU WHERE MaDichVu = @MaDichVu)
            THROW 50171, N'Không tìm thấy mã dịch vụ.', 1;

        IF @DonGiaHopDong IS NULL OR @DonGiaHopDong <= 0
            THROW 50337, N'Đơn giá hợp đồng B2B phải lớn hơn 0.', 1;

        IF EXISTS (SELECT 1 FROM dbo.BANGGIAB2B WHERE MaHopDong = @MaHopDong AND MaDichVu = @MaDichVu)
        BEGIN
            UPDATE dbo.BANGGIAB2B
            SET DonGiaHopDong = @DonGiaHopDong,
                MucGiaToiThieuHopDong = ISNULL(@MucGiaToiThieuHopDong, 0),
                NgayHieuLuc = CAST(SYSDATETIME() AS DATE)
            WHERE MaHopDong = @MaHopDong AND MaDichVu = @MaDichVu;
        END
        ELSE
        BEGIN
            INSERT INTO dbo.BANGGIAB2B (MaHopDong, MaDichVu, DonGiaHopDong, MucGiaToiThieuHopDong)
            VALUES (@MaHopDong, @MaDichVu, @DonGiaHopDong, ISNULL(@MucGiaToiThieuHopDong, 0));
        END;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Cấu hình bảng giá B2B',
            CONCAT(N'HOPDONGB2B:', @MaHopDong),
            CONCAT(N'Dịch vụ ', @MaDichVu, N' -> ', FORMAT(@DonGiaHopDong, 'N0', 'vi-VN'), N'đ'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT bg.*, dv.TenDichVu, dv.NhomDichVu, dv.DonViTinh, dv.DonGiaNiemYet
        FROM dbo.BANGGIAB2B bg
        INNER JOIN dbo.DICHVU dv ON bg.MaDichVu = dv.MaDichVu
        WHERE bg.MaHopDong = @MaHopDong
        ORDER BY dv.NhomDichVu, dv.TenDichVu;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 39. Lập Đơn giặt lô B2B (ưu tiên giá BANGGIAB2B, kiểm tra hạn mức công nợ, ghi nợ theo kỳ)
CREATE OR ALTER PROCEDURE dbo.sp_LapDonGiatB2B
    @MaHopDong          VARCHAR(20),
    @ThoiGianHenTra     DATETIME2(0),
    @GhiChuDon          NVARCHAR(500) = NULL,
    @ChiTietDichVuJson  NVARCHAR(MAX),
    @MaNhanVienLap      VARCHAR(20),
    @VuotHanMucChuTiem  BIT = 0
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
            THROW 50155, N'Nhân viên không tồn tại, không có quyền hoặc đã nghỉ/khóa.', 1;

        DECLARE @MaKH VARCHAR(20), @TrangThaiHD NVARCHAR(30), @NgayBD DATE, @NgayKT DATE, @HanMuc DECIMAL(14, 0), @TenDonVi NVARCHAR(150);
        SELECT
            @MaKH = MaKhachHang,
            @TrangThaiHD = TrangThaiHopDong,
            @NgayBD = NgayBatDau,
            @NgayKT = NgayKetThuc,
            @HanMuc = HanMucCongNo,
            @TenDonVi = TenDonVi
        FROM dbo.HOPDONGB2B WITH (UPDLOCK, HOLDLOCK)
        WHERE MaHopDong = @MaHopDong;

        DECLARE @Today DATE = CAST(SYSDATETIME() AS DATE);
        IF @MaKH IS NULL OR @TrangThaiHD <> N'Đang hiệu lực' OR @Today < @NgayBD OR @Today > @NgayKT
            THROW 50331, N'Hợp đồng B2B không tồn tại, đã hết hạn hoặc đang tạm ngưng.', 1;

        IF @ChiTietDichVuJson IS NULL OR ISJSON(@ChiTietDichVuJson) = 0
            THROW 50100, N'Danh sách dịch vụ gửi vào không đúng định dạng JSON.', 1;

        DECLARE @Items TABLE (
            MaDichVu VARCHAR(20) NOT NULL PRIMARY KEY,
            SoLuong  DECIMAL(10, 2) NOT NULL
        );

        INSERT INTO @Items (MaDichVu, SoLuong)
        SELECT
            NULLIF(LTRIM(RTRIM(j.MaDichVu)), ''),
            ISNULL(j.SoLuong, 0)
        FROM OPENJSON(@ChiTietDichVuJson)
        WITH (
            MaDichVu VARCHAR(20)    '$.MaDichVu',
            SoLuong  DECIMAL(10, 2) '$.SoLuong'
        ) j;

        IF NOT EXISTS (SELECT 1 FROM @Items)
            THROW 50102, N'Đơn giặt lô B2B phải có ít nhất một dịch vụ.', 1;

        IF EXISTS (SELECT 1 FROM @Items WHERE SoLuong < 0)
            THROW 50106, N'Số lượng dịch vụ phải >= 0.', 1;

        IF EXISTS (
            SELECT 1 FROM @Items i
            LEFT JOIN dbo.DICHVU dv ON i.MaDichVu = dv.MaDichVu
            WHERE dv.MaDichVu IS NULL OR dv.TrangThaiApDung <> N'Đang áp dụng'
        )
            THROW 50104, N'Có dịch vụ không tồn tại hoặc đã ngừng áp dụng trong đơn B2B.', 1;

        -- Tính giá trị ước tính đơn mới theo giá ưu tiên BANGGIAB2B -> DICHVU
        DECLARE @GiaTriDonMoi DECIMAL(14, 0) = 0;
        SELECT @GiaTriDonMoi = CAST(ISNULL(SUM(
            CASE
                WHEN i.SoLuong <= 0 THEN 0
                WHEN dv.DonViTinh = N'Kg' AND ROUND(i.SoLuong * COALESCE(bg.DonGiaHopDong, dv.DonGiaNiemYet), 0) < COALESCE(bg.MucGiaToiThieuHopDong, dv.MucGiaToiThieu)
                    THEN COALESCE(bg.MucGiaToiThieuHopDong, dv.MucGiaToiThieu)
                ELSE ROUND(i.SoLuong * COALESCE(bg.DonGiaHopDong, dv.DonGiaNiemYet), 0)
            END
        ), 0) AS DECIMAL(14, 0))
        FROM @Items i
        INNER JOIN dbo.DICHVU dv ON i.MaDichVu = dv.MaDichVu
        LEFT JOIN dbo.BANGGIAB2B bg ON bg.MaHopDong = @MaHopDong AND bg.MaDichVu = i.MaDichVu;

        DECLARE @CongNoHienTai DECIMAL(14, 0) = 0;
        SELECT @CongNoHienTai = ISNULL(TongCongNoHienTai, 0)
        FROM dbo.vw_HopDongB2B_CongNo
        WHERE MaHopDong = @MaHopDong;

        IF (@CongNoHienTai + @GiaTriDonMoi) > @HanMuc
           AND NOT (@VuotHanMucChuTiem = 1 AND @VaiTroNV = N'Chủ tiệm')
            THROW 50332, N'Tổng công nợ đối tác B2B sẽ vượt hạn mức hợp đồng cho phép. Vui lòng tất toán kỳ cũ hoặc nhờ Chủ tiệm phê duyệt vượt hạn mức.', 1;

        DECLARE @MaDonMoi VARCHAR(20) = 'B2B' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 3);
        DECLARE @MaTraCuuMoi VARCHAR(32) = UPPER(LEFT(REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', ''), 16));

        INSERT INTO dbo.DONGIATSAY (
            MaDonGiat, MaTraCuu, MaHopDong, ThoiDiemTao, ThoiGianHenTra,
            TrangThaiDon, TrangThaiThanhToan, GhiChu, MaKhachHang, MaNhanVien
        )
        VALUES (
            @MaDonMoi, @MaTraCuuMoi, @MaHopDong, SYSDATETIME(), @ThoiGianHenTra,
            N'Nhận đồ', N'Ghi nợ B2B', NULLIF(LTRIM(RTRIM(@GhiChuDon)), N''), @MaKH, @MaNhanVienLap
        );

        -- Sao chép đơn giá B2B (ưu tiên BANGGIAB2B) vào CHITIETDONGIAT để bảo toàn lịch sử
        INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung)
        SELECT
            @MaDonMoi,
            i.MaDichVu,
            i.SoLuong,
            COALESCE(bg.DonGiaHopDong, dv.DonGiaNiemYet)
        FROM @Items i
        INNER JOIN dbo.DICHVU dv ON i.MaDichVu = dv.MaDichVu
        LEFT JOIN dbo.BANGGIAB2B bg ON bg.MaHopDong = @MaHopDong AND bg.MaDichVu = i.MaDichVu;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Lập đơn giặt lô B2B',
            CONCAT(N'DONGIATSAY:', @MaDonMoi),
            CONCAT(N'Đối tác ', @TenDonVi, N' (', @MaHopDong, N') | Giá trị dự kiến: ', FORMAT(@GiaTriDonMoi, 'N0', 'vi-VN'), N'đ'),
            @MaNhanVienLap
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_DonGiatSay_TongHop WHERE MaDonGiat = @MaDonMoi;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 40. Chủ tiệm chốt Bảng kê Công nợ định kỳ B2B (khóa các đơn vào MaBangKe, chống đối soát trùng)
CREATE OR ALTER PROCEDURE dbo.sp_ChotBangKeCongNoB2B
    @MaHopDong      VARCHAR(20),
    @TuNgay         DATE,
    @DenNgay        DATE,
    @HanThanhToan   DATE = NULL,
    @GhiChu         NVARCHAR(400) = NULL,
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
            WHERE MaNhanVien = @MaChuTiem AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50330, N'Chỉ Chủ tiệm đang làm việc mới có quyền chốt bảng kê công nợ B2B.', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.HOPDONGB2B WITH (UPDLOCK, HOLDLOCK) WHERE MaHopDong = @MaHopDong)
            THROW 50331, N'Không tìm thấy hợp đồng B2B.', 1;

        DECLARE @EligibleOrders TABLE (
            MaDonGiat         VARCHAR(20) PRIMARY KEY,
            TongTienDichVu    DECIMAL(14, 0),
            TongPhiGiaoNhan   DECIMAL(14, 0),
            TongTienThanhToan DECIMAL(14, 0),
            ConChoCanKg       BIT
        );

        INSERT INTO @EligibleOrders (MaDonGiat, TongTienDichVu, TongPhiGiaoNhan, TongTienThanhToan, ConChoCanKg)
        SELECT
            dg.MaDonGiat,
            ISNULL(tt.TongTienDichVu, 0),
            ISNULL(tt.TongPhiGiaoNhan, 0),
            ISNULL(tt.TongTienThanhToan, 0),
            ISNULL(tt.ConChoCanKg, 0)
        FROM dbo.DONGIATSAY dg WITH (UPDLOCK, HOLDLOCK)
        OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(dg.MaDonGiat) tt
        WHERE dg.MaHopDong = @MaHopDong
          AND dg.MaBangKe IS NULL
          AND dg.TrangThaiThanhToan = N'Ghi nợ B2B'
          AND dg.TrangThaiDon <> N'Đã hủy'
          AND CAST(dg.ThoiDiemTao AS DATE) BETWEEN @TuNgay AND @DenNgay;

        IF NOT EXISTS (SELECT 1 FROM @EligibleOrders)
            THROW 50334, N'Không có đơn B2B chưa chốt kỳ nào trong khoảng ngày đã chọn.', 1;

        IF EXISTS (SELECT 1 FROM @EligibleOrders WHERE ConChoCanKg = 1)
            THROW 50333, N'Còn đơn B2B trong kỳ chưa nhập cân nặng sau giặt. Vui lòng cân đủ trước khi chốt bảng kê.', 1;

        DECLARE @SoDon INT, @TongDV DECIMAL(14, 0), @TongShip DECIMAL(14, 0), @TongThu DECIMAL(14, 0);
        SELECT
            @SoDon = COUNT(*),
            @TongDV = SUM(TongTienDichVu),
            @TongShip = SUM(TongPhiGiaoNhan),
            @TongThu = SUM(TongTienThanhToan)
        FROM @EligibleOrders;

        DECLARE @MaBK VARCHAR(20) = 'BKB' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 3);
        DECLARE @HanTT DATE = ISNULL(@HanThanhToan, DATEADD(DAY, 10, @DenNgay));

        INSERT INTO dbo.BANGKECONGNOB2B (
            MaBangKe, MaHopDong, TuNgay, DenNgay, SoDonTrongKy,
            TongTienDichVu, TongPhiGiaoNhan, TongPhaiThu, DaThanhToan,
            HanThanhToan, TrangThaiThanhToan, MaNhanVienChot, GhiChu
        )
        VALUES (
            @MaBK, @MaHopDong, @TuNgay, @DenNgay, @SoDon,
            @TongDV, @TongShip, @TongThu, 0,
            @HanTT, N'Chưa thanh toán', @MaChuTiem, NULLIF(LTRIM(RTRIM(@GhiChu)), N'')
        );

        UPDATE dg
        SET dg.MaBangKe = @MaBK
        FROM dbo.DONGIATSAY dg
        INNER JOIN @EligibleOrders e ON dg.MaDonGiat = e.MaDonGiat;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Chốt bảng kê công nợ B2B',
            CONCAT(N'BANGKECONGNOB2B:', @MaBK),
            CONCAT(N'HĐ ', @MaHopDong, N' | ', @SoDon, N' đơn | Tổng phải thu: ', FORMAT(@TongThu, 'N0', 'vi-VN'), N'đ'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT bk.*, hd.SoHopDong, hd.TenDonVi
        FROM dbo.BANGKECONGNOB2B bk
        INNER JOIN dbo.HOPDONGB2B hd ON bk.MaHopDong = hd.MaHopDong
        WHERE bk.MaBangKe = @MaBK;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 41. Thu tiền Bảng kê công nợ B2B (toàn phần hoặc từng phần, gắn ca mở & chống thu vượt)
CREATE OR ALTER PROCEDURE dbo.sp_ThanhToanBangKeB2B
    @MaBangKe            VARCHAR(20),
    @SoTienThanhToan     DECIMAL(14, 0),
    @PhuongThucThanhToan NVARCHAR(30),
    @MaCaLamViec         VARCHAR(20),
    @MaNhanVienThu       VARCHAR(20),
    @GhiChu              NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThu;
        BEGIN TRANSACTION;

        DECLARE @VaiTroNV NVARCHAR(30);
        SELECT @VaiTroNV = VaiTro
        FROM dbo.NHANVIEN
        WHERE MaNhanVien = @MaNhanVienThu
          AND TrangThaiLamViec = N'Đang làm việc'
          AND VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy');

        IF @VaiTroNV IS NULL
            THROW 50155, N'Nhân viên không tồn tại, không có quyền hoặc đã nghỉ/khóa.', 1;

        IF @PhuongThucThanhToan NOT IN (N'Tiền mặt', N'Chuyển khoản')
            THROW 50135, N'Thanh toán công nợ B2B chỉ chấp nhận Tiền mặt hoặc Chuyển khoản.', 1;

        DECLARE @Today DATE = CAST(SYSDATETIME() AS DATE);
        DECLARE @CaNgay DATE, @CaTrangThai NVARCHAR(30), @CaNV VARCHAR(20);
        SELECT @CaNgay = NgayLamViec, @CaTrangThai = TrangThaiChotCa, @CaNV = MaNhanVien
        FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
        WHERE MaCaLamViec = @MaCaLamViec;

        IF @CaTrangThai IS NULL OR @CaTrangThai <> N'Đang mở ca' OR @CaNgay <> @Today
            THROW 50132, N'Ca làm việc không mở trong hôm nay hoặc đã chốt ca, không thể ghi nhận thu công nợ B2B.', 1;

        IF @CaNV <> @MaNhanVienThu AND @VaiTroNV <> N'Chủ tiệm'
            THROW 50133, N'Chỉ nhân viên trực ca hoặc Chủ tiệm mới được ghi nhận thu tiền vào ca làm việc này.', 1;

        DECLARE @TongPhaiThu DECIMAL(14, 0), @DaTT DECIMAL(14, 0), @TrangThaiBK NVARCHAR(30);
        SELECT @TongPhaiThu = TongPhaiThu, @DaTT = DaThanhToan, @TrangThaiBK = TrangThaiThanhToan
        FROM dbo.BANGKECONGNOB2B WITH (UPDLOCK, HOLDLOCK)
        WHERE MaBangKe = @MaBangKe;

        IF @TrangThaiBK IS NULL
            THROW 50338, N'Không tìm thấy bảng kê công nợ B2B.', 1;

        IF @TrangThaiBK = N'Đã thanh toán'
            THROW 50336, N'Bảng kê công nợ B2B này đã được thanh toán đủ trước đó.', 1;

        DECLARE @ConNo DECIMAL(14, 0) = @TongPhaiThu - @DaTT;
        IF @SoTienThanhToan IS NULL OR @SoTienThanhToan <= 0 OR @SoTienThanhToan > @ConNo
            THROW 50335, N'Số tiền thu bảng kê phải lớn hơn 0 và không vượt quá số dư công nợ còn lại.', 1;

        DECLARE @MaTT VARCHAR(20) = 'TTB' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 3);
        INSERT INTO dbo.THANHTOANBANGKEB2B (
            MaThanhToanBK, MaBangKe, SoTienThanhToan, PhuongThucThanhToan,
            MaCaLamViec, MaNhanVienThu, GhiChu
        )
        VALUES (
            @MaTT, @MaBangKe, @SoTienThanhToan, @PhuongThucThanhToan,
            @MaCaLamViec, @MaNhanVienThu, NULLIF(LTRIM(RTRIM(@GhiChu)), N'')
        );

        DECLARE @DaTTMoi DECIMAL(14, 0) = @DaTT + @SoTienThanhToan;
        DECLARE @TrangThaiMoi NVARCHAR(30) = CASE
            WHEN @DaTTMoi >= @TongPhaiThu THEN N'Đã thanh toán'
            ELSE N'Thanh toán một phần'
        END;

        UPDATE dbo.BANGKECONGNOB2B
        SET DaThanhToan = @DaTTMoi,
            TrangThaiThanhToan = @TrangThaiMoi,
            PhuongThucThanhToan = @PhuongThucThanhToan,
            MaCaLamViec = @MaCaLamViec,
            ThoiDiemThanhToan = CASE WHEN @TrangThaiMoi = N'Đã thanh toán' THEN SYSDATETIME() ELSE ThoiDiemThanhToan END
        WHERE MaBangKe = @MaBangKe;

        -- Khi bảng kê tất toán đủ: đồng bộ trạng thái 'Đã thanh toán' cho toàn bộ đơn thuộc bảng kê
        IF @TrangThaiMoi = N'Đã thanh toán'
        BEGIN
            UPDATE dbo.DONGIATSAY
            SET TrangThaiThanhToan = N'Đã thanh toán',
                PhuongThucThanhToan = @PhuongThucThanhToan,
                ThoiDiemThanhToan = SYSDATETIME(),
                MaCaLamViec = @MaCaLamViec
            WHERE MaBangKe = @MaBangKe
              AND TrangThaiThanhToan = N'Ghi nợ B2B';
        END;

        IF @PhuongThucThanhToan = N'Tiền mặt'
        BEGIN
            UPDATE dbo.CALAMVIEC
            SET SoTienTheoSo = SoTienTheoSo + @SoTienThanhToan
            WHERE MaCaLamViec = @MaCaLamViec;
        END;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Thu tiền công nợ B2B',
            CONCAT(N'BANGKECONGNOB2B:', @MaBangKe),
            CONCAT(N'Thu ', FORMAT(@SoTienThanhToan, 'N0', 'vi-VN'), N'đ (', @PhuongThucThanhToan, N') | Trạng thái: ', @TrangThaiMoi),
            @MaNhanVienThu
        );

        COMMIT TRANSACTION;

        SELECT bk.*, hd.SoHopDong, hd.TenDonVi
        FROM dbo.BANGKECONGNOB2B bk
        INNER JOIN dbo.HOPDONGB2B hd ON bk.MaHopDong = hd.MaHopDong
        WHERE bk.MaBangKe = @MaBangKe;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- ============================================================================
-- PHẦN V2 — PHASE 4: TÀI CHÍNH P&L VẬN HÀNH, CHẤM CÔNG 3 CA & LƯƠNG/HOA HỒNG
-- ============================================================================

-- 42. Chủ tiệm ghi nhận khoản Chi phí vận hành (Mặt bằng, Điện, Nước, Bảo trì, Marketing, Khác)
CREATE OR ALTER PROCEDURE dbo.sp_GhiNhanChiPhiVanHanh
    @NhomChiPhi    NVARCHAR(40),
    @TenKhoanChi   NVARCHAR(200),
    @SoTien        DECIMAL(14, 0),
    @NgayChi       DATE,
    @PhuongThucChi NVARCHAR(30)  = N'Chuyển khoản',
    @SoChungTu     VARCHAR(50)   = NULL,
    @GhiChu        NVARCHAR(400) = NULL,
    @MaChuTiem     VARCHAR(20)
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
            THROW 50340, N'Chỉ Chủ tiệm đang làm việc mới có quyền quản lý chi phí vận hành, cấu hình lương và bảng lương.', 1;

        IF NULLIF(LTRIM(RTRIM(@TenKhoanChi)), N'') IS NULL OR @SoTien IS NULL OR @SoTien <= 0 OR @NgayChi IS NULL
            THROW 50347, N'Vui lòng nhập tên khoản chi, ngày chi và số tiền lớn hơn 0.', 1;

        DECLARE @MaCP VARCHAR(20) = 'CP' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 4);
        DECLARE @KyKeToan CHAR(7) = CONVERT(CHAR(7), @NgayChi, 120);

        INSERT INTO dbo.CHIPHIVANHANH (
            MaChiPhi, NhomChiPhi, TenKhoanChi, SoTien, NgayChi, KyKeToan,
            PhuongThucChi, SoChungTu, GhiChu, MaNhanVienGhiNhan
        )
        VALUES (
            @MaCP, @NhomChiPhi, LTRIM(RTRIM(@TenKhoanChi)), @SoTien, @NgayChi, @KyKeToan,
            ISNULL(NULLIF(LTRIM(RTRIM(@PhuongThucChi)), N''), N'Chuyển khoản'),
            NULLIF(LTRIM(RTRIM(@SoChungTu)), ''),
            NULLIF(LTRIM(RTRIM(@GhiChu)), N''),
            @MaChuTiem
        );

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Ghi nhận chi phí vận hành',
            CONCAT(N'CHIPHIVANHANH:', @MaCP),
            CONCAT(N'[', @NhomChiPhi, N'] ', LTRIM(RTRIM(@TenKhoanChi)), N' | ', FORMAT(@SoTien, 'N0', 'vi-VN'), N'đ (Kỳ ', @KyKeToan, N')'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT cp.*, nv.HoTen AS TenNhanVienGhiNhan
        FROM dbo.CHIPHIVANHANH cp
        INNER JOIN dbo.NHANVIEN nv ON cp.MaNhanVienGhiNhan = nv.MaNhanVien
        WHERE cp.MaChiPhi = @MaCP;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 43. Chủ tiệm xóa khoản chi phí vận hành nhập sai
CREATE OR ALTER PROCEDURE dbo.sp_XoaChiPhiVanHanh
    @MaChiPhi  VARCHAR(20),
    @MaChuTiem VARCHAR(20)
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
            THROW 50340, N'Chỉ Chủ tiệm đang làm việc mới có quyền xóa khoản chi phí vận hành.', 1;

        DECLARE @TenKhoanChi NVARCHAR(200), @SoTien DECIMAL(14, 0), @Ky CHAR(7);
        SELECT @TenKhoanChi = TenKhoanChi, @SoTien = SoTien, @Ky = KyKeToan
        FROM dbo.CHIPHIVANHANH WITH (UPDLOCK, HOLDLOCK)
        WHERE MaChiPhi = @MaChiPhi;

        IF @TenKhoanChi IS NULL
            THROW 50341, N'Không tìm thấy khoản chi phí vận hành cần xóa.', 1;

        DELETE FROM dbo.CHIPHIVANHANH WHERE MaChiPhi = @MaChiPhi;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Xóa chi phí vận hành',
            CONCAT(N'CHIPHIVANHANH:', @MaChiPhi),
            CONCAT(N'Đã xóa: ', @TenKhoanChi, N' | ', FORMAT(@SoTien, 'N0', 'vi-VN'), N'đ (Kỳ ', @Ky, N')'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;
        SELECT @MaChiPhi AS MaChiPhiDaXoa;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 44. Chủ tiệm cập nhật cấu hình lương & hoa hồng cho từng nhân viên
CREATE OR ALTER PROCEDURE dbo.sp_CapNhatCauHinhLuong
    @MaNhanVien         VARCHAR(20),
    @LuongCoBan         DECIMAL(14, 0),
    @DonGiaMoiCa        DECIMAL(12, 0),
    @TyLeHoaHongDon     DECIMAL(5, 2)  = 0,
    @HoaHongMoiLuotShip DECIMAL(12, 0) = 0,
    @GhiChu             NVARCHAR(300)  = NULL,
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
            THROW 50340, N'Chỉ Chủ tiệm đang làm việc mới có quyền cấu hình lương nhân viên.', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaNhanVien)
            THROW 50155, N'Nhân viên không tồn tại trên hệ thống.', 1;

        IF EXISTS (SELECT 1 FROM dbo.CAUHINHLUONG WHERE MaNhanVien = @MaNhanVien)
        BEGIN
            UPDATE dbo.CAUHINHLUONG
            SET LuongCoBan = @LuongCoBan,
                DonGiaMoiCa = @DonGiaMoiCa,
                TyLeHoaHongDon = ISNULL(@TyLeHoaHongDon, 0),
                HoaHongMoiLuotShip = ISNULL(@HoaHongMoiLuotShip, 0),
                NgayHieuLuc = CAST(SYSDATETIME() AS DATE),
                GhiChu = NULLIF(LTRIM(RTRIM(@GhiChu)), N'')
            WHERE MaNhanVien = @MaNhanVien;
        END
        ELSE
        BEGIN
            INSERT INTO dbo.CAUHINHLUONG (
                MaNhanVien, LuongCoBan, DonGiaMoiCa, TyLeHoaHongDon, HoaHongMoiLuotShip, GhiChu
            )
            VALUES (
                @MaNhanVien, @LuongCoBan, @DonGiaMoiCa, ISNULL(@TyLeHoaHongDon, 0),
                ISNULL(@HoaHongMoiLuotShip, 0), NULLIF(LTRIM(RTRIM(@GhiChu)), N'')
            );
        END;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Cập nhật cấu hình lương',
            CONCAT(N'CAUHINHLUONG:', @MaNhanVien),
            CONCAT(
                N'LCB: ', FORMAT(@LuongCoBan, 'N0', 'vi-VN'),
                N'đ | Ca: ', FORMAT(@DonGiaMoiCa, 'N0', 'vi-VN'),
                N'đ | Ship: ', FORMAT(ISNULL(@HoaHongMoiLuotShip, 0), 'N0', 'vi-VN'),
                N'đ | %Đơn: ', ISNULL(@TyLeHoaHongDon, 0), N'%'
            ),
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT nv.MaNhanVien, nv.HoTen, nv.VaiTro, nv.TrangThaiLamViec,
               c.LuongCoBan, c.DonGiaMoiCa, c.TyLeHoaHongDon, c.HoaHongMoiLuotShip, c.NgayHieuLuc, c.GhiChu
        FROM dbo.NHANVIEN nv
        INNER JOIN dbo.CAUHINHLUONG c ON nv.MaNhanVien = c.MaNhanVien
        WHERE nv.MaNhanVien = @MaNhanVien;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 45. Nhân viên chấm công Vào ca (tự động tính phút đi trễ so với khung giờ CA và liên kết CALAMVIEC nếu có)
CREATE OR ALTER PROCEDURE dbo.sp_ChamCongVaoCa
    @MaNhanVien  VARCHAR(20),
    @MaCa        VARCHAR(10),
    @NgayLamViec DATE          = NULL,
    @GioVao      DATETIME2(0)  = NULL,
    @MaCaLamViec VARCHAR(20)   = NULL,
    @GhiChu      NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien;
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.NHANVIEN
            WHERE MaNhanVien = @MaNhanVien AND TrangThaiLamViec = N'Đang làm việc'
        )
            THROW 50155, N'Nhân viên không tồn tại hoặc đã ngừng làm việc.', 1;

        DECLARE @GioBatDauCa TIME(0);
        SELECT @GioBatDauCa = GioBatDau FROM dbo.CA WHERE MaCa = @MaCa;
        IF @GioBatDauCa IS NULL
            THROW 50154, N'Mã ca làm việc tiêu chuẩn không tồn tại.', 1;

        DECLARE @Now DATETIME2(0) = ISNULL(@GioVao, SYSDATETIME());
        DECLARE @WorkDate DATE = ISNULL(@NgayLamViec, CAST(@Now AS DATE));

        IF EXISTS (
            SELECT 1 FROM dbo.CHAMCONGCA WITH (UPDLOCK, HOLDLOCK)
            WHERE MaNhanVien = @MaNhanVien AND NgayLamViec = @WorkDate AND MaCa = @MaCa
        )
            THROW 50342, N'Nhân viên đã chấm công vào ca này trong ngày hôm nay rồi.', 1;

        -- Tự động liên kết CALAMVIEC của nhân viên trong ngày/ca đó nếu chưa truyền vào
        IF @MaCaLamViec IS NULL
        BEGIN
            SELECT TOP (1) @MaCaLamViec = MaCaLamViec
            FROM dbo.CALAMVIEC
            WHERE MaNhanVien = @MaNhanVien AND NgayLamViec = @WorkDate AND MaCa = @MaCa
            ORDER BY MaCaLamViec DESC;
        END;

        DECLARE @MocBatDau DATETIME2(0) = DATETIME2FROMPARTS(
            YEAR(@WorkDate), MONTH(@WorkDate), DAY(@WorkDate),
            DATEPART(HOUR, @GioBatDauCa), DATEPART(MINUTE, @GioBatDauCa), 0, 0, 0
        );
        DECLARE @SoPhutTre INT = CASE
            WHEN DATEDIFF(MINUTE, @MocBatDau, @Now) > 0 THEN DATEDIFF(MINUTE, @MocBatDau, @Now)
            ELSE 0
        END;
        DECLARE @TrangThai NVARCHAR(30) = CASE WHEN @SoPhutTre > 10 THEN N'Đi trễ' ELSE N'Đúng giờ' END;

        DECLARE @MaCC VARCHAR(20) = 'CC' + FORMAT(SYSDATETIME(), 'yyMMddHHmmss') + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 4);

        INSERT INTO dbo.CHAMCONGCA (
            MaChamCong, MaNhanVien, MaCaLamViec, MaCa, NgayLamViec,
            GioVao, SoPhutDiTre, TrangThaiCong, GhiChu
        )
        VALUES (
            @MaCC, @MaNhanVien, @MaCaLamViec, @MaCa, @WorkDate,
            @Now, @SoPhutTre, @TrangThai, NULLIF(LTRIM(RTRIM(@GhiChu)), N'')
        );

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_ChamCong_ChiTiet WHERE MaChamCong = @MaCC;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 46. Nhân viên (hoặc Chủ tiệm) chấm công Ra ca
CREATE OR ALTER PROCEDURE dbo.sp_ChamCongRaCa
    @MaChamCong         VARCHAR(20),
    @MaNhanVienThucHien VARCHAR(20),
    @GioRa              DATETIME2(0)  = NULL,
    @GhiChu             NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
        BEGIN TRANSACTION;

        DECLARE @VaiTroNV NVARCHAR(30);
        SELECT @VaiTroNV = VaiTro FROM dbo.NHANVIEN
        WHERE MaNhanVien = @MaNhanVienThucHien AND TrangThaiLamViec = N'Đang làm việc';
        IF @VaiTroNV IS NULL
            THROW 50155, N'Nhân viên không tồn tại hoặc đã ngừng làm việc.', 1;

        DECLARE @OwnerNV VARCHAR(20), @GioVao DATETIME2(0), @CurrentGioRa DATETIME2(0), @WorkDate DATE, @MaCa VARCHAR(10), @TrangThaiHienTai NVARCHAR(30);
        SELECT
            @OwnerNV = MaNhanVien,
            @GioVao = GioVao,
            @CurrentGioRa = GioRa,
            @WorkDate = NgayLamViec,
            @MaCa = MaCa,
            @TrangThaiHienTai = TrangThaiCong
        FROM dbo.CHAMCONGCA WITH (UPDLOCK, HOLDLOCK)
        WHERE MaChamCong = @MaChamCong;

        IF @OwnerNV IS NULL
            THROW 50343, N'Không tìm thấy bản ghi chấm công ca cần ra ca.', 1;

        IF @OwnerNV <> @MaNhanVienThucHien AND @VaiTroNV <> N'Chủ tiệm'
            THROW 50340, N'Bạn không có quyền chấm công ra ca thay cho nhân viên khác.', 1;

        IF @CurrentGioRa IS NOT NULL
            THROW 50344, N'Bản ghi chấm công này đã hoàn tất giờ ra ca trước đó.', 1;

        DECLARE @OutTime DATETIME2(0) = ISNULL(@GioRa, SYSDATETIME());
        IF @OutTime < @GioVao
            SET @OutTime = @GioVao;

        DECLARE @GioKetThucCa TIME(0);
        SELECT @GioKetThucCa = GioKetThuc FROM dbo.CA WHERE MaCa = @MaCa;
        DECLARE @MocKetThuc DATETIME2(0) = DATETIME2FROMPARTS(
            YEAR(@WorkDate), MONTH(@WorkDate), DAY(@WorkDate),
            DATEPART(HOUR, @GioKetThucCa), DATEPART(MINUTE, @GioKetThucCa), 0, 0, 0
        );

        DECLARE @NextStatus NVARCHAR(30) = @TrangThaiHienTai;
        IF @TrangThaiHienTai = N'Đúng giờ' AND DATEDIFF(MINUTE, @OutTime, @MocKetThuc) > 15
            SET @NextStatus = N'Về sớm';

        UPDATE dbo.CHAMCONGCA
        SET GioRa = @OutTime,
            TrangThaiCong = @NextStatus,
            GhiChu = COALESCE(NULLIF(LTRIM(RTRIM(@GhiChu)), N''), GhiChu)
        WHERE MaChamCong = @MaChamCong;

        COMMIT TRANSACTION;
        SELECT * FROM dbo.vw_ChamCong_ChiTiet WHERE MaChamCong = @MaChamCong;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 47. Chủ tiệm tự động tính / đồng bộ Bảng lương tháng từ CALAMVIEC + CHAMCONGCA + YEUCAUGIAONHAN
CREATE OR ALTER PROCEDURE dbo.sp_TinhBangLuongThang
    @ThangNam    CHAR(7),
    @MaChuTiem   VARCHAR(20),
    @MaNhanVien  VARCHAR(20) = NULL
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
            THROW 50340, N'Chỉ Chủ tiệm đang làm việc mới có quyền tính bảng lương tháng.', 1;

        IF @ThangNam IS NULL OR @ThangNam NOT LIKE '[2][0][0-9][0-9]-[0-1][0-9]'
            THROW 50347, N'Định dạng tháng lương phải là YYYY-MM (VD: 2026-12).', 1;

        DECLARE @StartDate DATE = TRY_CONVERT(DATE, @ThangNam + '-01');
        IF @StartDate IS NULL
            THROW 50347, N'Tháng lương không hợp lệ.', 1;
        DECLARE @EndDate DATE = EOMONTH(@StartDate);

        -- Nếu tính riêng 1 nhân viên đã duyệt/thanh toán -> báo lỗi khóa sổ 50345
        IF @MaNhanVien IS NOT NULL AND EXISTS (
            SELECT 1 FROM dbo.BANGLUONGTHANG WITH (UPDLOCK, HOLDLOCK)
            WHERE ThangNam = @ThangNam AND MaNhanVien = @MaNhanVien
              AND TrangThaiDuyet IN (N'Đã duyệt', N'Đã thanh toán')
        )
            THROW 50345, N'Phiếu lương của nhân viên này đã được duyệt hoặc thanh toán, không thể tính đè.', 1;

        DECLARE @Targets TABLE (
            MaNhanVien         VARCHAR(20) PRIMARY KEY,
            VaiTro             NVARCHAR(30),
            LuongCoBan         DECIMAL(14, 0),
            DonGiaMoiCa        DECIMAL(12, 0),
            TyLeHoaHongDon     DECIMAL(5, 2),
            HoaHongMoiLuotShip DECIMAL(12, 0)
        );

        INSERT INTO @Targets (MaNhanVien, VaiTro, LuongCoBan, DonGiaMoiCa, TyLeHoaHongDon, HoaHongMoiLuotShip)
        SELECT
            nv.MaNhanVien,
            nv.VaiTro,
            ISNULL(c.LuongCoBan, CASE WHEN nv.VaiTro = N'Chủ tiệm' THEN 0 WHEN nv.VaiTro = N'Nhân viên tại quầy' THEN 1500000 ELSE 1000000 END),
            ISNULL(c.DonGiaMoiCa, CASE WHEN nv.VaiTro = N'Chủ tiệm' THEN 0 WHEN nv.VaiTro = N'Nhân viên tại quầy' THEN 150000 ELSE 100000 END),
            ISNULL(c.TyLeHoaHongDon, 0),
            ISNULL(c.HoaHongMoiLuotShip, CASE WHEN nv.VaiTro = N'Nhân viên giao hàng' THEN 8000 ELSE 0 END)
        FROM dbo.NHANVIEN nv
        LEFT JOIN dbo.CAUHINHLUONG c ON nv.MaNhanVien = c.MaNhanVien
        WHERE (@MaNhanVien IS NULL OR nv.MaNhanVien = @MaNhanVien)
          AND nv.VaiTro <> N'Chủ tiệm'
          AND (
              nv.TrangThaiLamViec = N'Đang làm việc'
              OR EXISTS (SELECT 1 FROM dbo.CALAMVIEC clv WHERE clv.MaNhanVien = nv.MaNhanVien AND clv.NgayLamViec BETWEEN @StartDate AND @EndDate)
              OR EXISTS (SELECT 1 FROM dbo.CHAMCONGCA cc WHERE cc.MaNhanVien = nv.MaNhanVien AND cc.NgayLamViec BETWEEN @StartDate AND @EndDate)
              OR EXISTS (SELECT 1 FROM dbo.YEUCAUGIAONHAN yc WHERE yc.MaNhanVien = nv.MaNhanVien AND CAST(yc.ThoiDiemCapNhat AS DATE) BETWEEN @StartDate AND @EndDate)
          );

        DECLARE @Calc TABLE (
            MaNhanVien          VARCHAR(20) PRIMARY KEY,
            SoCaLam             INT,
            SoLuotShipHoanThanh INT,
            LuongCoBan          DECIMAL(14, 0),
            LuongTheoCa         DECIMAL(14, 0),
            TienHoaHong         DECIMAL(14, 0),
            KhauTruChenhLechKet DECIMAL(14, 0)
        );

        INSERT INTO @Calc (MaNhanVien, SoCaLam, SoLuotShipHoanThanh, LuongCoBan, LuongTheoCa, TienHoaHong, KhauTruChenhLechKet)
        SELECT
            t.MaNhanVien,
            ISNULL(ca.SoCaLam, 0),
            ISNULL(sh.SoLuotShip, 0),
            t.LuongCoBan,
            CAST(ISNULL(ca.SoCaLam, 0) * t.DonGiaMoiCa AS DECIMAL(14, 0)),
            CAST(
                ISNULL(sh.SoLuotShip, 0) * t.HoaHongMoiLuotShip
                + CASE WHEN t.TyLeHoaHongDon > 0 THEN ROUND(ISNULL(ord.DoanhThuDonLap, 0) * t.TyLeHoaHongDon / 100.0, 0) ELSE 0 END
                AS DECIMAL(14, 0)
            ),
            ISNULL(ket.TongThieuKet, 0)
        FROM @Targets t
        OUTER APPLY (
            -- Đếm số ca duy nhất (NgayLamViec, MaCa) hợp nhất giữa CHAMCONGCA và CALAMVIEC (chống đếm trùng)
            SELECT COUNT(*) AS SoCaLam
            FROM (
                SELECT cc.NgayLamViec, cc.MaCa
                FROM dbo.CHAMCONGCA cc
                WHERE cc.MaNhanVien = t.MaNhanVien
                  AND cc.NgayLamViec BETWEEN @StartDate AND @EndDate
                  AND cc.TrangThaiCong NOT IN (N'Vắng mặt', N'Nghỉ có phép')
                UNION
                SELECT clv.NgayLamViec, clv.MaCa
                FROM dbo.CALAMVIEC clv
                WHERE clv.MaNhanVien = t.MaNhanVien
                  AND clv.NgayLamViec BETWEEN @StartDate AND @EndDate
                  AND clv.TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát')
            ) u
        ) ca
        OUTER APPLY (
            SELECT COUNT(*) AS SoLuotShip
            FROM dbo.YEUCAUGIAONHAN yc
            WHERE yc.MaNhanVien = t.MaNhanVien
              AND yc.TrangThaiGiaoNhan = N'Giao thành công'
              AND CAST(yc.ThoiDiemCapNhat AS DATE) BETWEEN @StartDate AND @EndDate
        ) sh
        OUTER APPLY (
            SELECT CAST(ISNULL(SUM(tt.TongTienDichVu), 0) AS DECIMAL(14, 0)) AS DoanhThuDonLap
            FROM dbo.DONGIATSAY dg
            OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(dg.MaDonGiat) tt
            WHERE dg.MaNhanVien = t.MaNhanVien
              AND dg.TrangThaiDon <> N'Đã hủy'
              AND dg.TrangThaiThanhToan = N'Đã thanh toán'
              AND dg.ThoiDiemThanhToan IS NOT NULL
              AND CAST(dg.ThoiDiemThanhToan AS DATE) BETWEEN @StartDate AND @EndDate
        ) ord
        OUTER APPLY (
            -- Tổng khoản thiếu két tiền mặt (SoTienThucNhan < SoTienTheoSo) trong các ca đã chốt/đối soát
            SELECT CAST(ISNULL(SUM(clv.SoTienTheoSo - clv.SoTienThucNhan), 0) AS DECIMAL(14, 0)) AS TongThieuKet
            FROM dbo.CALAMVIEC clv
            WHERE clv.MaNhanVien = t.MaNhanVien
              AND clv.NgayLamViec BETWEEN @StartDate AND @EndDate
              AND clv.TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát')
              AND clv.SoTienThucNhan IS NOT NULL
              AND clv.SoTienThucNhan < clv.SoTienTheoSo
        ) ket;

        -- Cập nhật các phiếu Nháp đã tồn tại (giữ nguyên phiếu Đã duyệt / Đã thanh toán)
        UPDATE bl
        SET bl.SoCaLam = c.SoCaLam,
            bl.SoLuotShipHoanThanh = c.SoLuotShipHoanThanh,
            bl.LuongCoBan = c.LuongCoBan,
            bl.LuongTheoCa = c.LuongTheoCa,
            bl.TienHoaHong = c.TienHoaHong,
            bl.KhauTruChenhLechKet = c.KhauTruChenhLechKet,
            bl.TongThucLinh = CASE
                WHEN (c.LuongCoBan + c.LuongTheoCa + c.TienHoaHong + bl.ThuongKhac - c.KhauTruChenhLechKet - bl.KhauTruKhac) > 0
                    THEN (c.LuongCoBan + c.LuongTheoCa + c.TienHoaHong + bl.ThuongKhac - c.KhauTruChenhLechKet - bl.KhauTruKhac)
                ELSE 0
            END,
            bl.MaNhanVienLap = @MaChuTiem,
            bl.ThoiDiemCapNhat = SYSDATETIME()
        FROM dbo.BANGLUONGTHANG bl
        INNER JOIN @Calc c ON bl.MaNhanVien = c.MaNhanVien
        WHERE bl.ThangNam = @ThangNam
          AND bl.TrangThaiDuyet = N'Nháp';

        -- Chèn mới phiếu lương cho nhân viên chưa có trong kỳ
        INSERT INTO dbo.BANGLUONGTHANG (
            MaBangLuong, ThangNam, MaNhanVien, SoCaLam, SoLuotShipHoanThanh,
            LuongCoBan, LuongTheoCa, TienHoaHong, ThuongKhac, KhauTruChenhLechKet,
            KhauTruKhac, TongThucLinh, TrangThaiDuyet, MaNhanVienLap
        )
        SELECT
            'BL' + REPLACE(@ThangNam, '-', '') + '_' + RIGHT(c.MaNhanVien, 6) + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 2),
            @ThangNam,
            c.MaNhanVien,
            c.SoCaLam,
            c.SoLuotShipHoanThanh,
            c.LuongCoBan,
            c.LuongTheoCa,
            c.TienHoaHong,
            0,
            c.KhauTruChenhLechKet,
            0,
            CASE
                WHEN (c.LuongCoBan + c.LuongTheoCa + c.TienHoaHong - c.KhauTruChenhLechKet) > 0
                    THEN (c.LuongCoBan + c.LuongTheoCa + c.TienHoaHong - c.KhauTruChenhLechKet)
                ELSE 0
            END,
            N'Nháp',
            @MaChuTiem
        FROM @Calc c
        WHERE NOT EXISTS (
            SELECT 1 FROM dbo.BANGLUONGTHANG bl
            WHERE bl.ThangNam = @ThangNam AND bl.MaNhanVien = c.MaNhanVien
        );

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Tính bảng lương tháng',
            CONCAT(N'BANGLUONGTHANG:', @ThangNam),
            CONCAT(N'Đồng bộ bảng lương kỳ ', @ThangNam, N' cho ', (SELECT COUNT(*) FROM @Calc), N' nhân sự'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT bl.*, nv.HoTen AS TenNhanVien, nv.VaiTro, nv.SoDienThoai
        FROM dbo.BANGLUONGTHANG bl
        INNER JOIN dbo.NHANVIEN nv ON bl.MaNhanVien = nv.MaNhanVien
        WHERE bl.ThangNam = @ThangNam
          AND (@MaNhanVien IS NULL OR bl.MaNhanVien = @MaNhanVien)
        ORDER BY nv.VaiTro, nv.HoTen;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 48. Chủ tiệm điều chỉnh thưởng/khấu trừ, duyệt hoặc chi trả Phiếu lương tháng
CREATE OR ALTER PROCEDURE dbo.sp_CapNhatVaDuyetBangLuong
    @MaBangLuong         VARCHAR(20),
    @ThuongKhac          DECIMAL(14, 0) = NULL,
    @KhauTruChenhLechKet DECIMAL(14, 0) = NULL,
    @KhauTruKhac         DECIMAL(14, 0) = NULL,
    @TrangThaiMoi        NVARCHAR(30)   = NULL,
    @PhuongThucThanhToan NVARCHAR(30)   = NULL,
    @GhiChu              NVARCHAR(400)  = NULL,
    @MaChuTiem           VARCHAR(20)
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
            THROW 50340, N'Chỉ Chủ tiệm đang làm việc mới có quyền duyệt hoặc thanh toán bảng lương.', 1;

        DECLARE @CurrentStatus NVARCHAR(30), @LCB DECIMAL(14, 0), @LTC DECIMAL(14, 0), @HH DECIMAL(14, 0);
        DECLARE @CurThuong DECIMAL(14, 0), @CurKTKet DECIMAL(14, 0), @CurKTKhac DECIMAL(14, 0);
        SELECT
            @CurrentStatus = TrangThaiDuyet,
            @LCB = LuongCoBan,
            @LTC = LuongTheoCa,
            @HH = TienHoaHong,
            @CurThuong = ThuongKhac,
            @CurKTKet = KhauTruChenhLechKet,
            @CurKTKhac = KhauTruKhac
        FROM dbo.BANGLUONGTHANG WITH (UPDLOCK, HOLDLOCK)
        WHERE MaBangLuong = @MaBangLuong;

        IF @CurrentStatus IS NULL
            THROW 50346, N'Không tìm thấy phiếu lương tháng cần cập nhật.', 1;

        IF @CurrentStatus = N'Đã thanh toán'
            THROW 50345, N'Phiếu lương này đã hoàn tất thanh toán, không thể chỉnh sửa thêm.', 1;

        DECLARE @NextThuong DECIMAL(14, 0) = ISNULL(@ThuongKhac, @CurThuong);
        DECLARE @NextKTKet DECIMAL(14, 0) = ISNULL(@KhauTruChenhLechKet, @CurKTKet);
        DECLARE @NextKTKhac DECIMAL(14, 0) = ISNULL(@KhauTruKhac, @CurKTKhac);
        DECLARE @NextStatus NVARCHAR(30) = ISNULL(@TrangThaiMoi, @CurrentStatus);

        IF @NextThuong < 0 OR @NextKTKet < 0 OR @NextKTKhac < 0
            THROW 50347, N'Thưởng và các khoản khấu trừ phải là số không âm.', 1;

        IF @NextStatus NOT IN (N'Nháp', N'Đã duyệt', N'Đã thanh toán')
            THROW 50347, N'Trạng thái phiếu lương không hợp lệ.', 1;

        DECLARE @NextTotal DECIMAL(14, 0) = CASE
            WHEN (@LCB + @LTC + @HH + @NextThuong - @NextKTKet - @NextKTKhac) > 0
                THEN (@LCB + @LTC + @HH + @NextThuong - @NextKTKet - @NextKTKhac)
            ELSE 0
        END;

        UPDATE dbo.BANGLUONGTHANG
        SET ThuongKhac = @NextThuong,
            KhauTruChenhLechKet = @NextKTKet,
            KhauTruKhac = @NextKTKhac,
            TongThucLinh = @NextTotal,
            TrangThaiDuyet = @NextStatus,
            PhuongThucThanhToan = CASE
                WHEN @NextStatus = N'Đã thanh toán'
                    THEN ISNULL(NULLIF(LTRIM(RTRIM(@PhuongThucThanhToan)), N''), N'Chuyển khoản')
                ELSE PhuongThucThanhToan
            END,
            ThoiDiemThanhToan = CASE
                WHEN @NextStatus = N'Đã thanh toán' THEN SYSDATETIME()
                ELSE ThoiDiemThanhToan
            END,
            GhiChu = COALESCE(NULLIF(LTRIM(RTRIM(@GhiChu)), N''), GhiChu),
            ThoiDiemCapNhat = SYSDATETIME()
        WHERE MaBangLuong = @MaBangLuong;

        INSERT INTO dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        VALUES (
            N'Cập nhật / duyệt bảng lương',
            CONCAT(N'BANGLUONGTHANG:', @MaBangLuong),
            CONCAT(N'Trạng thái: ', @NextStatus, N' | Thực lĩnh: ', FORMAT(@NextTotal, 'N0', 'vi-VN'), N'đ'),
            @MaChuTiem
        );

        COMMIT TRANSACTION;

        SELECT bl.*, nv.HoTen AS TenNhanVien, nv.VaiTro, nv.SoDienThoai
        FROM dbo.BANGLUONGTHANG bl
        INNER JOIN dbo.NHANVIEN nv ON bl.MaNhanVien = nv.MaNhanVien
        WHERE bl.MaBangLuong = @MaBangLuong;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

PRINT N'==> [05] Đã tạo thành công toàn bộ Stored Procedures (v1 + v2 Phase 1 + Phase 2 + Phase 3 B2B + Phase 4 P&L/HR).';
GO
