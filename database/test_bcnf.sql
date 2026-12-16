USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET XACT_ABORT ON;

IF @@TRANCOUNT <> 0
    THROW 59600, N'BCNF: cần session không có transaction đang mở.', 1;

DECLARE @OldActor SQL_VARIANT = SESSION_CONTEXT(N'MaNhanVien');
DECLARE @OldReopen SQL_VARIANT = SESSION_CONTEXT(N'AllowReopenShift');
DECLARE @Today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @Start DATE = DATEADD(DAY, -1, @Today), @End DATE = DATEADD(YEAR, 1, @Today);
DECLARE @Due DATETIME2(0) = DATEADD(DAY, 1, SYSDATETIME());
DECLARE @Token VARCHAR(32) = REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', '');
DECLARE @SoHD VARCHAR(40) = 'BCNF-' + @Token;
DECLARE @KH VARCHAR(20), @OtherKH VARCHAR(20), @Phone VARCHAR(15), @DV VARCHAR(20);
DECLARE @HD VARCHAR(20), @Don VARCHAR(20), @DonMoi VARCHAR(20), @BK VARCHAR(20);
DECLARE @Json NVARCHAR(MAX), @Tag NVARCHAR(500) = N'BCNF ' + @Token;
DECLARE @CashBefore DECIMAL(14,0), @ExpectedError INT, @ActualError INT, @Case INT = 1;

BEGIN TRY
    IF NOT EXISTS (SELECT 1 FROM dbo.LICHSUMIGRATION WHERE PhienBan = 'V006')
        THROW 59601, N'BCNF: chưa áp dụng V006.', 1;
    IF (SELECT COUNT(*) FROM sys.tables WHERE is_ms_shipped = 0 AND name <> N'sysdiagrams') <> 42
        THROW 59602, N'BCNF: cần đúng 42 bảng nghiệp vụ và hạ tầng.', 1;
    IF OBJECT_ID(N'dbo.NHOMDICHVU', N'U') IS NULL
       OR OBJECT_ID(N'dbo.DONGIATB2B', N'U') IS NULL
       OR OBJECT_ID(N'dbo.CHITIETBANGKEB2B', N'U') IS NULL
        THROW 59603, N'BCNF: thiếu bảng tách phụ thuộc hàm.', 1;
    IF EXISTS (
        SELECT 1 FROM (VALUES
            (N'DICHVU', N'DonViTinh'), (N'DONGIATSAY', N'MaHopDong'),
            (N'DONGIATSAY', N'MaBangKe'), (N'CHAMCONGCA', N'MaCaLamViec'),
            (N'CHAMCONGCA', N'SoPhutDiTre'), (N'CHIPHIVANHANH', N'KyKeToan'),
            (N'TAIKHOANTHANHVIEN', N'HangThanhVien'), (N'GIAHANLUUKHO', N'SoTuanTinhPhi'),
            (N'DONBANTHANHLY', N'SoTienDoanhThuPhu'), (N'BANGLUONGTHANG', N'TongThucLinh'),
            (N'BANGKECONGNOB2B', N'DaThanhToan'), (N'BANGKECONGNOB2B', N'TrangThaiThanhToan'),
            (N'BANGKECONGNOB2B', N'PhuongThucThanhToan'), (N'BANGKECONGNOB2B', N'MaCaLamViec'),
            (N'BANGKECONGNOB2B', N'ThoiDiemThanhToan')
        ) removed(TableName, ColumnName)
        JOIN sys.columns c ON c.object_id = OBJECT_ID(N'dbo.' + removed.TableName)
            AND c.name = removed.ColumnName
    ) THROW 59604, N'BCNF: vẫn còn cột dẫn xuất hoặc khóa ngoại đã chuyển bảng.', 1;
    IF NOT EXISTS (SELECT 1 FROM sys.columns
        WHERE object_id = OBJECT_ID(N'dbo.CHITIETDONGIAT')
          AND name = N'MucGiaToiThieuApDung' AND is_nullable = 0)
        THROW 59605, N'BCNF: thiếu snapshot giá sàn NOT NULL.', 1;
    IF (SELECT COUNT(*) FROM dbo.NHOMDICHVU) <> 3
       OR EXISTS (SELECT 1 FROM dbo.vw_DichVu
           WHERE (NhomDichVu = N'Là hơi' AND DonViTinh <> N'Chiếc')
              OR (NhomDichVu IN (N'Áo quần', N'Chăn ga') AND DonViTinh <> N'Kg'))
        THROW 59606, N'BCNF: đơn vị nhóm dịch vụ không đúng.', 1;

    SELECT TOP (1) @KH = MaKhachHang, @Phone = SoDienThoai
    FROM dbo.KHACHHANG WHERE SoDienThoai IS NOT NULL ORDER BY MaKhachHang;
    SELECT TOP (1) @OtherKH = MaKhachHang FROM dbo.KHACHHANG
    WHERE MaKhachHang <> @KH ORDER BY MaKhachHang;
    SELECT TOP (1) @DV = MaDichVu FROM dbo.vw_DichVu
    WHERE DonViTinh = N'Kg' AND TrangThaiApDung = N'Đang áp dụng' ORDER BY MaDichVu;
    IF @KH IS NULL OR @OtherKH IS NULL OR @DV IS NULL
        THROW 59607, N'BCNF: cần seed khách hàng và dịch vụ Kg đang áp dụng.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = 'NV001'
        AND VaiTro = N'Chủ tiệm' AND TrangThaiLamViec = N'Đang làm việc')
       OR NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = 'NV002'
        AND VaiTro = N'Nhân viên tại quầy' AND TrangThaiLamViec = N'Đang làm việc')
       OR NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC WHERE MaCaLamViec = 'CLV_HOMNAY_C')
        THROW 59608, N'BCNF: cần NV001, NV002 và ca seed CLV_HOMNAY_C.', 1;

    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC WHERE MaCaLamViec = 'CLV_HOMNAY_C'
        AND NgayLamViec = @Today AND MaNhanVien = 'NV002' AND TrangThaiChotCa = N'Đang mở ca')
    BEGIN
        UPDATE dbo.CALAMVIEC SET TrangThaiChotCa = N'Đã chốt ca'
        WHERE TrangThaiChotCa = N'Đang mở ca' AND MaCaLamViec <> 'CLV_HOMNAY_C';
        EXEC sys.sp_set_session_context @key = N'AllowReopenShift', @value = 1;
        UPDATE dbo.CALAMVIEC SET NgayLamViec = @Today, MaNhanVien = 'NV002', TrangThaiChotCa = N'Đang mở ca'
        WHERE MaCaLamViec = 'CLV_HOMNAY_C';
        EXEC sys.sp_set_session_context @key = N'AllowReopenShift', @value = @OldReopen;
    END;
    EXEC dbo.sp_TaoHopDongB2B @SoHopDong = @SoHD, @TenDonVi = N'Homestay hồi quy Huế',
        @LoaiDoiTac = N'Homestay', @SoDienThoaiLienHe = @Phone,
        @DiaChi = N'12 Lê Lợi, TP. Huế', @NgayBatDau = @Start, @NgayKetThuc = @End,
        @MaChuTiem = 'NV001';
    SELECT @HD = MaHopDong FROM dbo.HOPDONGB2B WHERE SoHopDong = @SoHD AND MaKhachHang = @KH;
    IF @HD IS NULL THROW 59610, N'BCNF: SP tạo hợp đồng không tái sử dụng khách hàng hiện có.', 1;
    EXEC dbo.sp_CauHinhBangGiaB2B @MaHopDong = @HD, @MaDichVu = @DV,
        @DonGiaHopDong = 7000, @MucGiaToiThieuHopDong = 30000, @MaChuTiem = 'NV001';
    SET @Json = (SELECT @DV AS MaDichVu, CAST(2 AS DECIMAL(10,2)) AS SoLuong FOR JSON PATH);
    EXEC dbo.sp_LapDonGiatB2B @MaHopDong = @HD, @ThoiGianHenTra = @Due,
        @GhiChuDon = @Tag, @ChiTietDichVuJson = @Json, @MaNhanVienLap = 'NV002';
    SELECT @Don = MaDonGiat FROM dbo.vw_DonGiatSay_Nguon WHERE MaHopDong = @HD AND GhiChu = @Tag;
    IF @Don IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT
        WHERE MaDonGiat = @Don AND MaDichVu = @DV AND SoLuong = 2
          AND DonGiaApDung = 7000 AND MucGiaToiThieuApDung = 30000)
       OR dbo.fn_TinhTongThanhToan(@Don) <> 30000
        THROW 59611, N'BCNF: đơn 2kg phải chụp giá hợp đồng và áp sàn 30.000đ.', 1;

    EXEC dbo.sp_CauHinhBangGiaB2B @MaHopDong = @HD, @MaDichVu = @DV,
        @DonGiaHopDong = 7000, @MucGiaToiThieuHopDong = 50000, @MaChuTiem = 'NV001';
    UPDATE dbo.DICHVU SET DonGiaNiemYet = 19000, MucGiaToiThieu = 90000 WHERE MaDichVu = @DV;
    IF dbo.fn_TinhTongThanhToan(@Don) <> 30000
       OR NOT EXISTS (SELECT 1 FROM dbo.vw_ChiTietDonGiat_ThanhTien
           WHERE MaDonGiat = @Don AND MaDichVu = @DV AND ThanhTien = 30000
             AND MucGiaToiThieu = 30000 AND DonGiaApDung = 7000
             AND ThanhTien = dbo.fn_TinhThanhTienDong(SoLuong, DonGiaApDung, MucGiaToiThieu, DonViTinh))
        THROW 59612, N'BCNF: đổi bảng giá làm thay đổi đơn cũ hoặc View lệch Function.', 1;
    UPDATE dbo.CHITIETDONGIAT SET SoLuong = 0 WHERE MaDonGiat = @Don;
    IF NOT EXISTS (SELECT 1 FROM dbo.fn_TinhTienDonGiat_ITVF(@Don)
        WHERE TongTienDichVu = 0 AND ConChoCanKg = 1)
        THROW 59613, N'BCNF: đơn chưa cân phải có tiền 0 và cờ chờ cân.', 1;
    UPDATE dbo.CHITIETDONGIAT SET SoLuong = 5 WHERE MaDonGiat = @Don;
    IF dbo.fn_TinhTongTienDichVu(@Don) <> 35000
        THROW 59614, N'BCNF: dòng vượt sàn phải tính 5 x 7.000đ.', 1;
    UPDATE dbo.CHITIETDONGIAT SET SoLuong = 2 WHERE MaDonGiat = @Don;
    SET @Tag = N'BCNF mới ' + @Token;
    EXEC dbo.sp_LapDonGiatB2B @MaHopDong = @HD, @ThoiGianHenTra = @Due,
        @GhiChuDon = @Tag, @ChiTietDichVuJson = @Json, @MaNhanVienLap = 'NV002';
    SELECT @DonMoi = MaDonGiat FROM dbo.vw_DonGiatSay_Nguon WHERE MaHopDong = @HD AND GhiChu = @Tag;
    IF @DonMoi IS NULL OR dbo.fn_TinhTongThanhToan(@DonMoi) <> 50000
       OR dbo.fn_TinhTongThanhToan(@Don) <> 30000
        THROW 59615, N'BCNF: chỉ đơn mới được áp sàn hợp đồng 50.000đ.', 1;

    EXEC dbo.sp_ChotBangKeCongNoB2B @MaHopDong = @HD, @TuNgay = @Today,
        @DenNgay = @Today, @MaChuTiem = 'NV001';
    SELECT @BK = MaBangKe FROM dbo.BANGKECONGNOB2B WHERE MaHopDong = @HD;
    IF @BK IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.vw_BangKeCongNoB2B
        WHERE MaBangKe = @BK AND TongPhaiThu = 80000 AND SoDonTrongKy = 2
          AND DaThanhToan = 0 AND TrangThaiThanhToan = N'Chưa thanh toán')
       OR (SELECT COUNT(*) FROM dbo.CHITIETBANGKEB2B WHERE MaBangKe = @BK) <> 2
        THROW 59616, N'BCNF: bảng kê phải ghép hai đơn và chốt 80.000đ.', 1;
    SELECT @CashBefore = SoTienTheoSo FROM dbo.CALAMVIEC WHERE MaCaLamViec = 'CLV_HOMNAY_C';
    EXEC dbo.sp_ThanhToanBangKeB2B @MaBangKe = @BK, @SoTienThanhToan = 10000,
        @PhuongThucThanhToan = N'Tiền mặt', @MaCaLamViec = 'CLV_HOMNAY_C', @MaNhanVienThu = 'NV002';
    IF NOT EXISTS (SELECT 1 FROM dbo.vw_BangKeCongNoB2B WHERE MaBangKe = @BK
        AND DaThanhToan = 10000 AND TrangThaiThanhToan = N'Thanh toán một phần' AND ThoiDiemThanhToan IS NULL)
        THROW 59617, N'BCNF: lần thu đầu chưa dẫn xuất đúng trạng thái một phần.', 1;
    EXEC dbo.sp_ThanhToanBangKeB2B @MaBangKe = @BK, @SoTienThanhToan = 20000,
        @PhuongThucThanhToan = N'Chuyển khoản', @MaCaLamViec = 'CLV_HOMNAY_C', @MaNhanVienThu = 'NV002';
    IF NOT EXISTS (SELECT 1 FROM dbo.vw_BangKeCongNoB2B WHERE MaBangKe = @BK
        AND DaThanhToan = 30000 AND TrangThaiThanhToan = N'Thanh toán một phần' AND ThoiDiemThanhToan IS NULL)
       OR EXISTS (SELECT 1 FROM dbo.DONGIATSAY WHERE MaDonGiat IN (@Don, @DonMoi)
           AND TrangThaiThanhToan <> N'Ghi nợ B2B')
        THROW 59618, N'BCNF: nhiều lần thu phải cộng sổ, chưa tất toán đơn.', 1;
    EXEC dbo.sp_ThanhToanBangKeB2B @MaBangKe = @BK, @SoTienThanhToan = 50000,
        @PhuongThucThanhToan = N'Chuyển khoản', @MaCaLamViec = 'CLV_HOMNAY_C', @MaNhanVienThu = 'NV002';
    IF NOT EXISTS (SELECT 1 FROM dbo.vw_BangKeCongNoB2B v WHERE MaBangKe = @BK
        AND DaThanhToan = 80000 AND TrangThaiThanhToan = N'Đã thanh toán' AND ThoiDiemThanhToan IS NOT NULL
        AND DaThanhToan = (SELECT SUM(SoTienThanhToan) FROM dbo.THANHTOANBANGKEB2B WHERE MaBangKe = @BK))
       OR (SELECT COUNT(*) FROM dbo.THANHTOANBANGKEB2B WHERE MaBangKe = @BK) <> 3
       OR EXISTS (SELECT 1 FROM dbo.DONGIATSAY WHERE MaDonGiat IN (@Don, @DonMoi)
           AND (TrangThaiThanhToan <> N'Đã thanh toán' OR MaCaLamViec <> 'CLV_HOMNAY_C'))
       OR NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC WHERE MaCaLamViec = 'CLV_HOMNAY_C'
           AND SoTienTheoSo = @CashBefore + 10000)
        THROW 59619, N'BCNF: tất toán/sổ thu/tiền mặt của ca không khớp.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.vw_BangKeCongNoB2B v
        CROSS APPLY (SELECT TOP (1) * FROM dbo.THANHTOANBANGKEB2B t
            WHERE t.MaBangKe = v.MaBangKe ORDER BY ThoiDiemThu DESC, MaThanhToanBK DESC) lastReceipt
        WHERE v.MaBangKe = @BK AND v.ThoiDiemThanhToan = lastReceipt.ThoiDiemThu
          AND v.PhuongThucThanhToan = lastReceipt.PhuongThucThanhToan AND v.MaCaLamViec = lastReceipt.MaCaLamViec)
        THROW 59620, N'BCNF: thông tin lần thu cuối không khớp sổ thu.', 1;

    IF NOT EXISTS (SELECT 1 FROM dbo.TAIKHOANTHANHVIEN WHERE MaKhachHang = @KH)
        INSERT dbo.TAIKHOANTHANHVIEN (MaKhachHang) VALUES (@KH);
    DECLARE @Points INT = 49;
    WHILE @Points <= 150
    BEGIN
        UPDATE dbo.TAIKHOANTHANHVIEN SET DiemTichLuy = @Points WHERE MaKhachHang = @KH;
        IF NOT EXISTS (SELECT 1 FROM dbo.vw_TaiKhoanThanhVien WHERE MaKhachHang = @KH
            AND HangThanhVien = CASE WHEN @Points >= 150 THEN N'Vàng' WHEN @Points >= 50 THEN N'Bạc' ELSE N'Đồng' END)
            THROW 59621, N'BCNF: hạng thành viên không theo ngưỡng điểm.', 1;
        SET @Points = CASE @Points WHEN 49 THEN 50 WHEN 50 THEN 149 WHEN 149 THEN 150 ELSE 151 END;
    END;
    INSERT dbo.CHIPHIVANHANH (MaChiPhi, NhomChiPhi, TenKhoanChi, SoTien, NgayChi, MaNhanVienGhiNhan)
    VALUES ('BCNF_CP', N'Khác', N'Chi phí hồi quy Huế', 12345, '20260131', 'NV001');
    IF NOT EXISTS (SELECT 1 FROM dbo.vw_ChiPhiVanHanh WHERE MaChiPhi = 'BCNF_CP' AND KyKeToan = '2026-01')
        THROW 59622, N'BCNF: kỳ kế toán không theo ngày chi.', 1;
    UPDATE dbo.CHIPHIVANHANH SET NgayChi = '20260201' WHERE MaChiPhi = 'BCNF_CP';
    IF NOT EXISTS (SELECT 1 FROM dbo.vw_ChiPhiVanHanh WHERE MaChiPhi = 'BCNF_CP' AND KyKeToan = '2026-02')
        THROW 59623, N'BCNF: kỳ kế toán không cập nhật khi đổi tháng.', 1;
    INSERT dbo.GIAHANLUUKHO (MaGiaHan, MaDonGiat, TuNgay, DenNgay, PhiLuuKho, TrangThaiThanhToan)
    VALUES ('BCNF_GH', @Don, '20260101', '20260108', 12345, N'Chờ thanh toán');
    IF NOT EXISTS (SELECT 1 FROM dbo.vw_GiaHanLuuKho WHERE MaGiaHan = 'BCNF_GH' AND SoTuanTinhPhi = 1 AND PhiLuuKho = 12345)
        THROW 59624, N'BCNF: 7 ngày lưu kho phải là một tuần.', 1;
    UPDATE dbo.GIAHANLUUKHO SET DenNgay = '20260109' WHERE MaGiaHan = 'BCNF_GH';
    IF NOT EXISTS (SELECT 1 FROM dbo.vw_GiaHanLuuKho WHERE MaGiaHan = 'BCNF_GH' AND SoTuanTinhPhi = 2 AND PhiLuuKho = 12345)
        THROW 59625, N'BCNF: 8 ngày phải làm tròn hai tuần, giữ phí thỏa thuận.', 1;
    DECLARE @PayrollMonth CHAR(7);
    SELECT TOP (1) @PayrollMonth = CONVERT(CHAR(7), DATEADD(MONTH, n, CAST('20900101' AS DATE)), 120)
    FROM (VALUES (0),(1),(2),(3),(4),(5),(6),(7),(8),(9),(10),(11)) months(n)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.BANGLUONGTHANG
        WHERE MaNhanVien = 'NV002' AND ThangNam = CONVERT(CHAR(7), DATEADD(MONTH, n, CAST('20900101' AS DATE)), 120))
    ORDER BY n;
    IF @PayrollMonth IS NULL THROW 59626, N'BCNF: không có tháng lương trống cho fixture.', 1;
    INSERT dbo.BANGLUONGTHANG (MaBangLuong, ThangNam, MaNhanVien, LuongCoBan, LuongTheoCa,
        TienHoaHong, ThuongKhac, KhauTruChenhLechKet, KhauTruKhac, MaNhanVienLap)
    VALUES ('BCNF_BL', @PayrollMonth, 'NV002', 1000000, 200000, 30000, 40000, 50000, 60000, 'NV001');
    IF NOT EXISTS (SELECT 1 FROM dbo.vw_BangLuongThang WHERE MaBangLuong = 'BCNF_BL' AND TongThucLinh = 1160000)
        THROW 59627, N'BCNF: tổng thực lĩnh không cộng/trừ đủ thành phần.', 1;
    UPDATE dbo.BANGLUONGTHANG SET KhauTruKhac = 2000000 WHERE MaBangLuong = 'BCNF_BL';
    IF NOT EXISTS (SELECT 1 FROM dbo.vw_BangLuongThang WHERE MaBangLuong = 'BCNF_BL' AND TongThucLinh = 0)
        THROW 59628, N'BCNF: tổng thực lĩnh phải chặn dưới bằng 0.', 1;
    ROLLBACK TRANSACTION;
    IF EXISTS (SELECT 1 FROM dbo.HOPDONGB2B WHERE SoHopDong = @SoHD)
       OR EXISTS (SELECT 1 FROM dbo.DONGIATSAY WHERE MaDonGiat IN (@Don, @DonMoi))
       OR EXISTS (SELECT 1 FROM dbo.THANHTOANBANGKEB2B WHERE MaBangKe = @BK)
        THROW 59629, N'BCNF: fixture tích hợp chưa được rollback.', 1;
    PRINT N'PASS BCNF: schema, snapshot giá, SP B2B, thu nhiều lần và các trường dẫn xuất.';

    WHILE @Case <= 8
    BEGIN
        SET XACT_ABORT OFF;
        SET @ActualError = NULL;
        SET @ExpectedError = CASE @Case WHEN 1 THEN 50971 WHEN 2 THEN 50973
            WHEN 6 THEN 50977 WHEN 7 THEN 50972 WHEN 8 THEN 50976 ELSE 50970 END;
        BEGIN TRANSACTION;
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = 'NV001';
        INSERT dbo.HOPDONGB2B (MaHopDong, MaKhachHang, SoHopDong, TenDonVi, NgayBatDau, NgayKetThuc)
        VALUES ('BCNF_HD_A', @KH, 'NEG-A-' + @Token, N'Hồi quy Huế A', @Start, @End),
               ('BCNF_HD_B', @KH, 'NEG-B-' + @Token, N'Hồi quy Huế B', @Start, @End);
        INSERT dbo.DONGIATSAY (MaDonGiat, ThoiGianHenTra, MaKhachHang, MaNhanVien)
        VALUES ('BCNF_DON_A', @Due, @KH, 'NV002'), ('BCNF_DON_B', @Due, @KH, 'NV002');
        INSERT dbo.DONGIATB2B (MaDonGiat, MaHopDong) VALUES ('BCNF_DON_A', 'BCNF_HD_A');
        UPDATE dbo.DONGIATSAY SET TrangThaiThanhToan = N'Ghi nợ B2B' WHERE MaDonGiat = 'BCNF_DON_A';
        INSERT dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung)
        VALUES ('BCNF_DON_A', @DV, 2, 7000);
        INSERT dbo.BANGKECONGNOB2B (MaBangKe, MaHopDong, TuNgay, DenNgay, TongPhaiThu, HanThanhToan, MaNhanVienChot)
        VALUES ('BCNF_BK_B', 'BCNF_HD_B', @Today, @Today, 30000, @End, 'NV001');
        IF @Case = 7
            INSERT dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung)
            VALUES ('BCNF_DON_B', @DV, 2, 7000);
        IF @Case = 8
            INSERT dbo.THANHTOANBANGKEB2B (MaThanhToanBK, MaBangKe, SoTienThanhToan,
                PhuongThucThanhToan, MaCaLamViec, MaNhanVienThu)
            VALUES ('BCNF_TT', 'BCNF_BK_B', 10000, N'Tiền mặt', 'CLV_HOMNAY_C', 'NV002');
        BEGIN TRY
            IF @Case = 1
                UPDATE dbo.DONGIATSAY SET MaKhachHang = @OtherKH WHERE MaDonGiat = 'BCNF_DON_A';
            ELSE IF @Case = 2
                INSERT dbo.CHITIETBANGKEB2B (MaDonGiat, MaBangKe) VALUES ('BCNF_DON_A', 'BCNF_BK_B');
            ELSE IF @Case = 3
                UPDATE dbo.CHITIETDONGIAT SET DonGiaApDung = DonGiaApDung + 1 WHERE MaDonGiat = 'BCNF_DON_A';
            ELSE IF @Case = 4
                UPDATE dbo.CHITIETDONGIAT SET MucGiaToiThieuApDung = MucGiaToiThieuApDung + 1 WHERE MaDonGiat = 'BCNF_DON_A';
            ELSE IF @Case = 5
                UPDATE dbo.CHITIETDONGIAT SET MaDonGiat = 'BCNF_DON_B' WHERE MaDonGiat = 'BCNF_DON_A';
            ELSE IF @Case = 6
                UPDATE dbo.DICHVU SET NhomDichVu = CASE WHEN NhomDichVu = N'Áo quần' THEN N'Chăn ga' ELSE N'Áo quần' END
                WHERE MaDichVu = @DV;
            ELSE IF @Case = 7
                INSERT dbo.DONGIATB2B (MaDonGiat, MaHopDong) VALUES ('BCNF_DON_B', 'BCNF_HD_B');
            ELSE IF @Case = 8
                UPDATE dbo.BANGKECONGNOB2B SET TongPhaiThu = 9999 WHERE MaBangKe = 'BCNF_BK_B';
        END TRY
        BEGIN CATCH
            SET @ActualError = ERROR_NUMBER();
            IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
            IF @ActualError <> @ExpectedError THROW;
        END CATCH;
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        IF @ActualError IS NULL
            THROW 59630, N'BCNF: thao tác không hợp lệ đã được chấp nhận; trigger phải từ chối.', 1;
        IF @@TRANCOUNT <> 0 OR EXISTS (SELECT 1 FROM dbo.HOPDONGB2B WHERE MaHopDong IN ('BCNF_HD_A', 'BCNF_HD_B'))
            THROW 59631, N'BCNF: ca âm chưa rollback toàn bộ fixture.', 1;
        PRINT CONCAT(N'PASS BCNF negative ', @Case, N': đúng mã lỗi ', @ActualError, N', fixture đã rollback.');
        SET @Case += 1;
    END;
    EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @OldActor;
    EXEC sys.sp_set_session_context @key = N'AllowReopenShift', @value = @OldReopen;
    SET XACT_ABORT ON;
    PRINT N'PASS: tất cả kiểm thử hồi quy BCNF V006; không lưu thay đổi fixture.';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @OldActor;
    EXEC sys.sp_set_session_context @key = N'AllowReopenShift', @value = @OldReopen;
    SET XACT_ABORT ON;
    THROW;
END CATCH;
GO
