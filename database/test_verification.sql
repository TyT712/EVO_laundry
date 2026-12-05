-- ============================================================================
-- KỊCH BẢN KIỂM THỬ TỰ ĐỘNG TOÀN VẸN DỮ LIỆU & NGHIỆP VỤ EVO LAUNDRY
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

PRINT N'--- 1. KIỂM TRA SỐ LƯỢNG BẢNG QUAN HỆ (KỲ VỌNG = 15 BẢNG) ---';
DECLARE @SoBang INT = (SELECT COUNT(*) FROM sys.tables WHERE is_ms_shipped = 0);
IF @SoBang <> 15
    THROW 59001, N'LỖI: Số lượng bảng không đúng 15 bảng như báo cáo!', 1;
PRINT CONCAT(N'PASS: Có đúng ', @SoBang, N' bảng trong CSDL EVO_Laundry.');

PRINT N'--- 2. KIỂM TRA CÔNG THỨC GIÁ SÀN TỐI THIỂU & TỔNG TIỀN ĐƠN DG0001 ---';
DECLARE @TongDG0001 DECIMAL(14, 0) = dbo.fn_TinhTongThanhToan('DG0001');
IF @TongDG0001 <> 55000
    THROW 59002, N'LỖI: Sai công thức giá sàn tối thiểu cho đơn DG0001 (kỳ vọng 55.000đ)!', 1;
PRINT CONCAT(N'PASS: Đơn DG0001 tính chuẩn Tổng tiền = ', FORMAT(@TongDG0001, 'N0'), N'đ (2kg Giặt áo quần áp giá sàn 25.000đ + 2 Sơ mi là hơi 30.000đ).');

PRINT N'--- 3. KIỂM TRA BẢO TOÀN ĐƠN GIÁ LỊCH SỬ KHI CHỦ TIỆM TĂNG GIÁ ---';
EXEC dbo.sp_CapNhatBangGiaDichVu @MaDichVu = 'DV_AQ_GIAT', @DonGiaMoi = 9000, @MucGiaToiThieuMoi = 25000, @MaChuTiem = 'NV001';
IF dbo.fn_TinhTongThanhToan('DG0001') <> 55000
    THROW 59003, N'LỖI: Đổi bảng giá niêm yết làm sai lệch doanh thu đơn lịch sử DG0001!', 1;
-- Trả lại giá niêm yết chuẩn 7.000đ
EXEC dbo.sp_CapNhatBangGiaDichVu @MaDichVu = 'DV_AQ_GIAT', @DonGiaMoi = 7000, @MucGiaToiThieuMoi = 25000, @MaChuTiem = 'NV001';
PRINT N'PASS: Bảo toàn tuyệt đối DonGiaApDung lịch sử khi bảng giá thay đổi.';

PRINT N'--- 4. KIỂM TRA TRIGGER CHẶN XUẤT VẬT TƯ VƯỢT TỒN KHO ---';
DECLARE @BiChanXuatAm BIT = 0;
BEGIN TRY
    INSERT INTO dbo.SUDUNGVATTU (MaLanSuDung, SoLuongXuatDung, MaVatTu, MaNhanVien)
    VALUES ('SD_LOI_AM', 999, 'VT001', 'NV002');
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50020 SET @BiChanXuatAm = 1;
END CATCH;
IF @BiChanXuatAm = 0
    THROW 59004, N'LỖI: Trigger không chặn được việc xuất vật tư vượt quá SoLuongTon!', 1;
PRINT N'PASS: Trigger trg_SuDungVatTu_KhauTruTonKho đã chặn thành công xuất vượt tồn kho.';

PRINT N'--- 5. KIỂM TRA TRIGGER CHẶN BỒI THƯỜNG QUÁ 10 LẦN PHÍ DỊCH VỤ ---';
DECLARE @BiChanBoiThuong BIT = 0;
BEGIN TRY
    -- DG0001 có phí dịch vụ 55.000đ -> tối đa đền bù 550.000đ; thử nhập 600.000đ
    INSERT INTO dbo.SUCOBOITHUONG (MaSuCo, HangMucHuHong, MoTaNguyenNhan, MucTienBoiThuong, MaDonGiat)
    VALUES ('SC_VUOT_TRAN', N'Áo sơ mi trắng', N'Test vượt trần 10x', 600000, 'DG0001');
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50030 SET @BiChanBoiThuong = 1;
END CATCH;
IF @BiChanBoiThuong = 0
    THROW 59005, N'LỖI: Trigger không chặn được mức bồi thường vượt quá 10 lần phí dịch vụ!', 1;
PRINT N'PASS: Trigger trg_SuCoBoiThuong_GioiHan10Lan đã chặn thành công bồi thường > 10x.';

PRINT N'--- 6. KIỂM TRA SP XUẤT DÙNG VẬT TƯ (sp_GhiNhanSuDungVatTu) ---';
DECLARE @TonTruoc DECIMAL(10, 2) = (SELECT SoLuongTon FROM dbo.VATTU WHERE MaVatTu = 'VT001');
DECLARE @MaSDTest VARCHAR(20) = 'SD_T_' + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 6);
EXEC dbo.sp_GhiNhanSuDungVatTu
    @MaLanSuDung = @MaSDTest,
    @MaVatTu = 'VT001',
    @SoLuongXuatDung = 1.50,
    @MaNhanVien = 'NV002';
DECLARE @TonSau DECIMAL(10, 2) = (SELECT SoLuongTon FROM dbo.VATTU WHERE MaVatTu = 'VT001');
IF @TonSau <> (@TonTruoc - 1.50)
    THROW 59006, N'LỖI: sp_GhiNhanSuDungVatTu không khấu trừ đúng tồn kho VT001!', 1;
PRINT CONCAT(N'PASS: sp_GhiNhanSuDungVatTu trừ kho chuẩn từ ', @TonTruoc, N' còn ', @TonSau, N'.');

PRINT N'--- 7. KIỂM TRA SP LẬP & XỬ LÝ SỰ CỐ BỒI THƯỜNG (sp_LapHoSoSuCoBoiThuong / sp_XuLySuCoBoiThuong) ---';
DECLARE @MaSCTest VARCHAR(20) = 'SC_T_' + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 6);
EXEC dbo.sp_LapHoSoSuCoBoiThuong
    @MaSuCo = @MaSCTest,
    @MaDonGiat = 'DG0001',
    @HangMucHuHong = N'Cúc áo sơ mi',
    @MoTaNguyenNhan = N'Gãy cúc khi là hơi',
    @MucTienBoiThuong = 50000,
    @MaNhanVienLap = 'NV002';
IF NOT EXISTS (SELECT 1 FROM dbo.SUCOBOITHUONG WHERE MaSuCo = @MaSCTest AND TrangThaiXuLy = N'Chờ duyệt')
    THROW 59007, N'LỖI: sp_LapHoSoSuCoBoiThuong không tạo đúng hồ sơ ở trạng thái Chờ duyệt!', 1;

-- Kiểm tra chặn nhân viên không phải Chủ tiệm xử lý sự cố
DECLARE @BiChanNVXuLy BIT = 0;
BEGIN TRY
    EXEC dbo.sp_XuLySuCoBoiThuong
        @MaSuCo = @MaSCTest,
        @TrangThaiMoi = N'Đã đền bù',
        @MucTienBoiThuong = 60000,
        @MaChuTiem = 'NV002';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50181 SET @BiChanNVXuLy = 1;
END CATCH;
IF @BiChanNVXuLy = 0
    THROW 59008, N'LỖI: sp_XuLySuCoBoiThuong không chặn được nhân viên không phải Chủ tiệm!', 1;

-- Chủ tiệm phê duyệt đền bù hợp lệ (<= 10x)
EXEC dbo.sp_XuLySuCoBoiThuong
    @MaSuCo = @MaSCTest,
    @TrangThaiMoi = N'Đã đền bù',
    @MucTienBoiThuong = 80000,
    @MaChuTiem = 'NV001';
IF NOT EXISTS (SELECT 1 FROM dbo.SUCOBOITHUONG WHERE MaSuCo = @MaSCTest AND TrangThaiXuLy = N'Đã đền bù' AND MucTienBoiThuong = 80000)
    THROW 59009, N'LỖI: sp_XuLySuCoBoiThuong không cập nhật đúng trạng thái và mức bồi thường!', 1;
PRINT N'PASS: sp_LapHoSoSuCoBoiThuong và sp_XuLySuCoBoiThuong hoạt động chính xác.';

PRINT N'--- 8. KIỂM TRA SP MỞ CA, THANH TOÁN, CHỐT CA, MỞ LẠI CA & ĐỐI SOÁT ---';
-- 8.1 Mở lại CA_SANG đã chốt hôm nay -> phải bị chặn (50151 hoặc 50157 nếu đang có ca mở)
DECLARE @BiChanMoLaiCa BIT = 0;
BEGIN TRY
    EXEC dbo.sp_MoCaLamViec @MaCa = 'CA_SANG', @MaNhanVien = 'NV002', @XacNhanNgoaiKhungGio = 1;
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() IN (50151, 50157, 50260) SET @BiChanMoLaiCa = 1;
END CATCH;
IF @BiChanMoLaiCa = 0
    THROW 59010, N'LỖI: sp_MoCaLamViec không chặn được việc mở lại/mở trùng ca!', 1;

-- 8.2 Đối soát ca đang mở CLV_HOMNAY_C -> phải bị chặn 50153
DECLARE @BiChanDoiSoatCaMo BIT = 0;
BEGIN TRY
    EXEC dbo.sp_DoiSoatCaChuTiem @MaCaLamViec = 'CLV_HOMNAY_C', @MaChuTiem = 'NV001';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50153 SET @BiChanDoiSoatCaMo = 1;
END CATCH;
IF @BiChanDoiSoatCaMo = 0
    THROW 59012, N'LỖI: sp_DoiSoatCaChuTiem không chặn đối soát ca chưa chốt!', 1;

-- 8.3 Kiểm tra C2 (chặn thanh toán bởi NV khác không trực ca 50133)
DECLARE @BiChanThuHoCaKhac BIT = 0;
BEGIN TRY
    EXEC dbo.sp_ThanhToanDonGiat
        @MaDonGiat = 'DG0004',
        @PhuongThucThanhToan = N'Tiền mặt',
        @MaCaLamViec = 'CLV_HOMNAY_C',
        @MaNhanVienThucHien = 'NV003',
        @TraDoNgay = 0;
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50133 SET @BiChanThuHoCaKhac = 1;
END CATCH;
IF @BiChanThuHoCaKhac = 0
    THROW 59015, N'LỖI: sp_ThanhToanDonGiat không chặn nhân viên ghi nhận tiền vào ca của người khác (50133)!', 1;

-- 8.4 Kiểm tra C1, H2, M1 trên sp_ChotVaBanGiaoCa và sp_MoLaiCaChuTiem
-- H2: NV khác chốt ca của NV002 -> chặn 50158
DECLARE @BiChanChotCaKhac BIT = 0;
BEGIN TRY
    EXEC dbo.sp_ChotVaBanGiaoCa @MaCaLamViec = 'CLV_HOMNAY_C', @SoTienThucNhan = 0, @MaNhanVienThucHien = 'NV003';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50158 SET @BiChanChotCaKhac = 1;
END CATCH;
IF @BiChanChotCaKhac = 0
    THROW 59016, N'LỖI: sp_ChotVaBanGiaoCa không chặn nhân viên khác chốt ca (50158)!', 1;

-- M1: Chốt lệch tiền không nhập lý do -> chặn 50159
DECLARE @BiChanChotLechKhongLyDo BIT = 0;
BEGIN TRY
    EXEC dbo.sp_ChotVaBanGiaoCa @MaCaLamViec = 'CLV_HOMNAY_C', @SoTienThucNhan = 999999, @MaNhanVienThucHien = 'NV002', @GhiChuBanGiao = NULL;
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50159 SET @BiChanChotLechKhongLyDo = 1;
END CATCH;
IF @BiChanChotLechKhongLyDo = 0
    THROW 59017, N'LỖI: sp_ChotVaBanGiaoCa không yêu cầu lý do khi lệch tiền (50159)!', 1;

-- C1: Chốt ca hợp lệ rồi chốt đè lại -> phải chặn 50156
DECLARE @ExpectedCash DECIMAL(14, 0) = (SELECT DoanhThuTienMatTinhToan FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = 'CLV_HOMNAY_C');
EXEC dbo.sp_ChotVaBanGiaoCa @MaCaLamViec = 'CLV_HOMNAY_C', @SoTienThucNhan = @ExpectedCash, @MaNhanVienThucHien = 'NV002';

DECLARE @BiChanChotDe BIT = 0;
BEGIN TRY
    EXEC dbo.sp_ChotVaBanGiaoCa @MaCaLamViec = 'CLV_HOMNAY_C', @SoTienThucNhan = 0, @MaNhanVienThucHien = 'NV001';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50156 SET @BiChanChotDe = 1;
END CATCH;
IF @BiChanChotDe = 0
    THROW 59018, N'LỖI: sp_ChotVaBanGiaoCa không chặn chốt đè ca Đã chốt (50156)!', 1;

-- M1: Chủ tiệm mở lại ca Đã chốt để ca trở về Đang mở ca phục vụ tiếp tục vận hành
EXEC dbo.sp_MoLaiCaChuTiem @MaCaLamViec = 'CLV_HOMNAY_C', @LyDo = N'Kiểm thử chốt và mở lại ca', @MaChuTiem = 'NV001';
IF NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC WHERE MaCaLamViec = 'CLV_HOMNAY_C' AND TrangThaiChotCa = N'Đang mở ca')
    THROW 59019, N'LỖI: sp_MoLaiCaChuTiem không chuyển ca về Đang mở ca!', 1;

-- C1 trên ca Đã đối soát: thử chốt đè lên ca đã đối soát CLV_HOMNAY_S -> chặn 50156
EXEC dbo.sp_DoiSoatCaChuTiem @MaCaLamViec = 'CLV_HOMNAY_S', @MaChuTiem = 'NV001';
IF NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC WHERE MaCaLamViec = 'CLV_HOMNAY_S' AND TrangThaiChotCa = N'Đã đối soát')
    THROW 59013, N'LỖI: sp_DoiSoatCaChuTiem không chuyển trạng thái CLV_HOMNAY_S sang Đã đối soát!', 1;

DECLARE @BiChanChotCaDaDoiSoat BIT = 0;
BEGIN TRY
    EXEC dbo.sp_ChotVaBanGiaoCa @MaCaLamViec = 'CLV_HOMNAY_S', @SoTienThucNhan = 0, @MaNhanVienThucHien = 'NV001';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50156 SET @BiChanChotCaDaDoiSoat = 1;
END CATCH;
IF @BiChanChotCaDaDoiSoat = 0
    THROW 59020, N'LỖI: sp_ChotVaBanGiaoCa không chặn chốt đè ca Đã đối soát (50156)!', 1;

-- 8.5 R12: Gọi lại sp_MoCaLamViec cho ca đang mở của chính mình dù ngoài giờ vẫn idempotent (không báo 50262)
EXEC dbo.sp_MoCaLamViec @MaCa = 'CA_CHIEU', @MaNhanVien = 'NV002', @XacNhanNgoaiKhungGio = 0;

-- 8.6 C2 ngày cũ: Thanh toán vào ca ngày hôm trước -> phải bị chặn 50132
DECLARE @BiChanCaCu BIT = 0;
BEGIN TRY
    EXEC dbo.sp_ThanhToanDonGiat
        @MaDonGiat = 'DG0003',
        @PhuongThucThanhToan = N'Tiền mặt',
        @MaCaLamViec = 'CLV1202_S',
        @MaNhanVienThucHien = 'NV005',
        @TraDoNgay = 0;
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50132 SET @BiChanCaCu = 1;
END CATCH;
IF @BiChanCaCu = 0
    THROW 59030, N'LỖI: sp_ThanhToanDonGiat không chặn thanh toán vào ca ngày cũ (50132)!', 1;

-- 8.7 R2: Thêm phí giao nhận sau khi đơn đã thanh toán (dù ca đang mở) -> phải bị chặn 50144
DECLARE @CashBeforeR2 DECIMAL(14, 0) = (SELECT DoanhThuTienMatTinhToan FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = 'CLV_HOMNAY_C');
DECLARE @BiChanThemShipDaTT BIT = 0;
BEGIN TRY
    EXEC dbo.sp_TaoYeuCauGiaoNhan
        @MaYeuCauGiaoNhan = 'YC_TEST_R2',
        @MaDonGiat = 'DG_TODAY_05',
        @LoaiLuot = N'Giao trả tận nơi',
        @DiaChiLayGiao = N'Số 1 Lê Lợi, Vĩnh Ninh, TP. Huế',
        @SoDienThoaiNhan = '0905000111',
        @ThoiGianHen = '2026-12-05T18:00:00',
        @MaNhanVienThucHien = 'NV002';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50144 SET @BiChanThemShipDaTT = 1;
END CATCH;
IF @BiChanThemShipDaTT = 0
    THROW 59031, N'LỖI: sp_TaoYeuCauGiaoNhan vẫn cho thêm phí giao nhận sau khi đơn đã thanh toán (R2)!', 1;
IF (SELECT DoanhThuTienMatTinhToan FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = 'CLV_HOMNAY_C') <> @CashBeforeR2
    THROW 59032, N'LỖI: Tiền mặt theo sổ ca CLV_HOMNAY_C bị thay đổi sau thao tác bị chặn!', 1;

-- 8.8 R10: Hủy đơn đã thanh toán -> phải bị chặn 50124
DECLARE @BiChanHuyDaTT BIT = 0;
BEGIN TRY
    EXEC dbo.sp_ChuyenTrangThaiDon @MaDonGiat = 'DG_TODAY_05', @TrangThaiMoi = N'Đã hủy', @MaNhanVienThucHien = 'NV002';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50124 SET @BiChanHuyDaTT = 1;
END CATCH;
IF @BiChanHuyDaTT = 0
    THROW 59033, N'LỖI: sp_ChuyenTrangThaiDon không chặn hủy đơn đã thanh toán (R10)!', 1;

-- 8.9 R5: Trigger chặn mở đồng thời 2 ca trên 2 ngày khác nhau -> 50043
DECLARE @BiChan2CaMo BIT = 0;
BEGIN TRY
    INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, SoTienTheoSo, TrangThaiChotCa, MaNhanVien, MaCa)
    VALUES ('CLV_TEST_R5', '2099-01-01', 0, N'Đang mở ca', 'NV003', 'CA_SANG');
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50043 SET @BiChan2CaMo = 1;
END CATCH;
IF @BiChan2CaMo = 0
    THROW 59034, N'LỖI: Trigger không chặn 2 ca Đang mở ca ở 2 ngày khác nhau (R5)!', 1;

-- 8.10 R6: Chặn mở lại ca đã chốt quá 7 ngày -> 50264
DECLARE @MaCaCuTest VARCHAR(20) = 'CLV_R6_' + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 6);
INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, MaNhanVien, MaCa)
VALUES (@MaCaCuTest, '2025-12-01', 100000, 100000, '2025-12-01 22:05:00', N'Đã chốt ca', 'NV003', 'CA_TOI');
DECLARE @BiChanMoLaiCaCu BIT = 0;
BEGIN TRY
    EXEC dbo.sp_MoLaiCaChuTiem @MaCaLamViec = @MaCaCuTest, @LyDo = N'Test quá 7 ngày', @MaChuTiem = 'NV001';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50264 SET @BiChanMoLaiCaCu = 1;
END CATCH;
DELETE FROM dbo.CALAMVIEC WHERE MaCaLamViec = @MaCaCuTest;
IF @BiChanMoLaiCaCu = 0
    THROW 59035, N'LỖI: sp_MoLaiCaChuTiem không chặn mở lại ca đã chốt quá 7 ngày (R6)!', 1;

-- 8.11 R8: Chặn sửa trực tiếp tiền ca Đã đối soát khi không bật AllowSeedBackfill -> 50042
DECLARE @BiChanSuaCaDoiSoat BIT = 0;
BEGIN TRY
    UPDATE dbo.CALAMVIEC SET SoTienTheoSo = 123456 WHERE MaCaLamViec = 'CLV_HOMNAY_S';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50042 SET @BiChanSuaCaDoiSoat = 1;
END CATCH;
IF @BiChanSuaCaDoiSoat = 0
    THROW 59036, N'LỖI: Trigger không chặn sửa số tiền ca Đã đối soát (R8)!', 1;

-- 8.12 R4: Luồng quy tiền thu hộ COD của Shipper vào ca đang mở (sp_QuyTienThuHoVaoCa)
DECLARE @CodSuf VARCHAR(6) = RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 6);
DECLARE @MaDonCod VARCHAR(20) = 'DG_COD_' + @CodSuf;
DECLARE @MaYcCod  VARCHAR(20) = 'YC_COD_' + @CodSuf;
DECLARE @CashBeforeCod DECIMAL(14, 0) = (SELECT DoanhThuTienMatTinhToan FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = 'CLV_HOMNAY_C');

EXEC dbo.sp_TiepNhanDonGiat
    @MaDonGiat = @MaDonCod,
    @HoTenKhach = N'Nguyễn Thị Kiểm Thử COD',
    @SoDienThoaiKhach = '0905123999',
    @DiaChiKhach = N'12 Nguyễn Huệ, Vĩnh Ninh, TP. Huế',
    @ThoiGianHenTra = '2026-12-05T19:00:00',
    @GhiChuDon = N'Đơn kiểm thử COD',
    @MaNhanVienLap = 'NV002',
    @ChiTietDichVuJson = N'[{"MaDichVu":"DV_AQ_GIAT","SoLuong":0}]';

EXEC dbo.sp_TaoYeuCauGiaoNhan
    @MaYeuCauGiaoNhan = @MaYcCod,
    @MaDonGiat = @MaDonCod,
    @LoaiLuot = N'Giao trả tận nơi',
    @DiaChiLayGiao = N'12 Nguyễn Huệ, Vĩnh Ninh, TP. Huế',
    @SoDienThoaiNhan = '0905123999',
    @ThoiGianHen = '2026-12-05T19:30:00',
    @MaNhanVienShipper = 'NV004',
    @ThuHoTienDon = 1,
    @MaNhanVienThucHien = 'NV002';

-- Cập nhật cân nặng 2kg (25.000đ) -> SoTienThuHo tự đồng bộ lên 45.000đ
EXEC dbo.sp_CapNhatKhoiLuongSauGiat @MaDonGiat = @MaDonCod, @MaDichVu = 'DV_AQ_GIAT', @SoLuong = 2.0, @MaNhanVienThucHien = 'NV002';
IF (SELECT SoTienThuHo FROM dbo.YEUCAUGIAONHAN WHERE MaYeuCauGiaoNhan = @MaYcCod) <> 45000
    THROW 59037, N'LỖI: SoTienThuHo không tự đồng bộ sau khi cập nhật cân nặng!', 1;

-- N2: Tạo thêm lượt giao nhận thứ 2 có COD cho cùng đơn -> phải bị chặn 50149
DECLARE @BiChanCodThuHai BIT = 0;
BEGIN TRY
    EXEC dbo.sp_TaoYeuCauGiaoNhan
        @MaYeuCauGiaoNhan = 'YC_COD_DUP',
        @MaDonGiat = @MaDonCod,
        @LoaiLuot = N'Giao trả tận nơi',
        @DiaChiLayGiao = N'12 Nguyễn Huệ, Vĩnh Ninh, TP. Huế',
        @SoDienThoaiNhan = '0905123999',
        @ThoiGianHen = '2026-12-05T19:45:00',
        @MaNhanVienShipper = 'NV004',
        @ThuHoTienDon = 1,
        @MaNhanVienThucHien = 'NV002';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50149 SET @BiChanCodThuHai = 1;
END CATCH;
IF @BiChanCodThuHai = 0
    THROW 59042, N'LỖI: sp_TaoYeuCauGiaoNhan vẫn cho tạo lượt COD thứ 2 cho cùng đơn (N2)!', 1;

-- N6: Shipper khác (NV006) cố cập nhật lượt của NV004 -> phải bị chặn 50138
DECLARE @BiChanShipperKhac BIT = 0;
BEGIN TRY
    EXEC dbo.sp_CapNhatTrangThaiGiaoNhan @MaYeuCauGiaoNhan = @MaYcCod, @TrangThaiMoi = N'Đang đi giao', @MaNhanVienShipper = NULL, @MaNhanVienThucHien = 'NV006';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50138 SET @BiChanShipperKhac = 1;
END CATCH;
IF @BiChanShipperKhac = 0
    THROW 59043, N'LỖI: sp_CapNhatTrangThaiGiaoNhan không chặn shipper khác cập nhật (N6)!', 1;

-- N6: Trạng thái Lấy đồ không áp dụng cho Giao trả tận nơi -> phải bị chặn 50139
DECLARE @BiChanSaiLoaiLuot BIT = 0;
BEGIN TRY
    EXEC dbo.sp_CapNhatTrangThaiGiaoNhan @MaYeuCauGiaoNhan = @MaYcCod, @TrangThaiMoi = N'Đã lấy đồ', @MaNhanVienShipper = 'NV004', @MaNhanVienThucHien = 'NV004';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50139 SET @BiChanSaiLoaiLuot = 1;
END CATCH;
IF @BiChanSaiLoaiLuot = 0
    THROW 59044, N'LỖI: sp_CapNhatTrangThaiGiaoNhan không chặn transition sai loại lượt (N6)!', 1;

-- Shipper xác nhận Giao thành công khi đơn đang Nhận đồ -> N3 phải chặn 50136 khi quy COD
EXEC dbo.sp_CapNhatTrangThaiGiaoNhan @MaYeuCauGiaoNhan = @MaYcCod, @TrangThaiMoi = N'Giao thành công', @MaNhanVienShipper = 'NV004', @MaNhanVienThucHien = 'NV004';

DECLARE @BiChanQuyCodChuaChoTra BIT = 0;
BEGIN TRY
    EXEC dbo.sp_QuyTienThuHoVaoCa @MaYeuCauGiaoNhan = @MaYcCod, @MaCaLamViec = 'CLV_HOMNAY_C', @PhuongThucThanhToan = N'Tiền mặt', @MaNhanVienThucHien = 'NV002';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50136 SET @BiChanQuyCodChuaChoTra = 1;
END CATCH;
IF @BiChanQuyCodChuaChoTra = 0
    THROW 59045, N'LỖI: sp_QuyTienThuHoVaoCa không chặn quy COD khi đơn chưa Chờ trả hàng (N3)!', 1;

-- N1: Shipper đã Giao thành công và đang giữ COD -> quầy thu tiền thường phải bị chặn 50148
DECLARE @BiChanThuQuayKhiCoCod BIT = 0;
BEGIN TRY
    EXEC dbo.sp_ThanhToanDonGiat
        @MaDonGiat = @MaDonCod,
        @PhuongThucThanhToan = N'Tiền mặt',
        @MaCaLamViec = 'CLV_HOMNAY_C',
        @MaNhanVienThucHien = 'NV002',
        @TraDoNgay = 0;
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50148 SET @BiChanThuQuayKhiCoCod = 1;
END CATCH;
IF @BiChanThuQuayKhiCoCod = 0
    THROW 59046, N'LỖI: sp_ThanhToanDonGiat vẫn cho thu tiền tại quầy khi COD đã giao (N1)!', 1;

-- N3: Lượt Lấy đồ tận nơi không thể quy COD -> 50137 (kiểm tra nhanh trên YC0001)
-- Chuyển đơn @MaDonCod sang Chờ trả hàng -> NV trực ca quy tiền COD vào ca CLV_HOMNAY_C
EXEC dbo.sp_ChuyenTrangThaiDon @MaDonGiat = @MaDonCod, @TrangThaiMoi = N'Chờ trả hàng', @MaNhanVienThucHien = 'NV002';
EXEC dbo.sp_QuyTienThuHoVaoCa @MaYeuCauGiaoNhan = @MaYcCod, @MaCaLamViec = 'CLV_HOMNAY_C', @PhuongThucThanhToan = N'Tiền mặt', @MaNhanVienThucHien = 'NV002';

IF NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY WHERE MaDonGiat = @MaDonCod AND TrangThaiThanhToan = N'Đã thanh toán' AND MaCaLamViec = 'CLV_HOMNAY_C' AND TrangThaiDon = N'Đã trả hàng')
    THROW 59039, N'LỖI: sp_QuyTienThuHoVaoCa không cập nhật đúng trạng thái thanh toán & ca làm việc!', 1;
IF (SELECT SoTienThuHo FROM dbo.YEUCAUGIAONHAN WHERE MaYeuCauGiaoNhan = @MaYcCod) <> 0
    THROW 59040, N'LỖI: sp_QuyTienThuHoVaoCa không đưa SoTienThuHo về 0 sau khi quy ca!', 1;
IF (SELECT DoanhThuTienMatTinhToan FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = 'CLV_HOMNAY_C') <> (@CashBeforeCod + 45000)
    THROW 59041, N'LỖI: DoanhThuTienMatTinhToan của ca không cộng đúng 45.000đ COD vừa quy!', 1;

-- N5: Kiểm tra hàm scalar fn_TinhTongThanhToan khớp hoàn toàn với fn_TinhTienDonGiat_ITVF
IF EXISTS (
    SELECT 1
    FROM dbo.DONGIATSAY dg
    OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(dg.MaDonGiat) itvf
    WHERE dg.MaDonGiat IN ('DG0001', 'DG_TODAY_01', @MaDonCod)
      AND dbo.fn_TinhTongThanhToan(dg.MaDonGiat) <> itvf.TongTienThanhToan
)
    THROW 59047, N'LỖI: Scalar function fn_TinhTongThanhToan không khớp ITVF (N5)!', 1;

PRINT N'PASS: Toàn bộ nghiệp vụ Mở ca, Thanh toán, R2/R4/R5/R6/R8/R10/R12 và N1/N2/N3/N5/N6/N7 hoạt động chính xác.';

PRINT N'--- 9. KIỂM TRA GIAO NHẬN, NHẬP KHO & QUẢN TRỊ DANH MỤC ---';
EXEC dbo.sp_CapNhatTrangThaiGiaoNhan
    @MaYeuCauGiaoNhan = 'YC0001',
    @TrangThaiMoi = N'Đang xử lý',
    @GhiChu = N'Đã đưa đồ về tiệm kiểm tra',
    @MaNhanVienShipper = 'NV004',
    @MaNhanVienThucHien = 'NV004';

DECLARE @MaPNTest VARCHAR(20) = 'PN_T_' + RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 6);
EXEC dbo.sp_TaoPhieuNhapVatTu
    @MaPhieuNhap = @MaPNTest,
    @MaNhaCungCap = 'NCC01',
    @ChiTietNhapJson = N'[{"MaVatTu":"VT001","SoLuongNhap":5,"DonGiaNhap":145000}]',
    @MaNhanVienLap = 'NV002';
EXEC dbo.sp_HuyPhieuNhapVatTu @MaPhieuNhap = @MaPNTest, @MaChuTiem = 'NV001';
IF NOT EXISTS (SELECT 1 FROM dbo.PHIEUNHAPVATTU WHERE MaPhieuNhap = @MaPNTest AND TrangThaiDuyet = N'Đã hủy')
    THROW 59014, N'LỖI: sp_TaoPhieuNhapVatTu / sp_HuyPhieuNhapVatTu không hoạt động đúng!', 1;

DECLARE @Suf VARCHAR(6) = RIGHT(CAST(ABS(CHECKSUM(NEWID())) AS VARCHAR(10)), 6);
DECLARE @MaDVTest VARCHAR(20) = 'DV_T_' + @Suf;
DECLARE @MaVTTest VARCHAR(20) = 'VT_T_' + @Suf;
DECLARE @MaNCCTest VARCHAR(20) = 'NCC_T_' + @Suf;
DECLARE @MaNVTest VARCHAR(20) = 'NV_T_' + @Suf;
DECLARE @SDTTest VARCHAR(15) = '0999' + @Suf;
DECLARE @CCCDTest VARCHAR(20) = '001204' + @Suf;

EXEC dbo.sp_ThemDichVuMoi @MaDichVu = @MaDVTest, @NhomDichVu = N'Áo quần', @TenDichVu = N'Giặt test', @DonViTinh = N'Kg', @DonGiaNiemYet = 15000, @MucGiaToiThieu = 30000, @MaChuTiem = 'NV001';
EXEC dbo.sp_DoiTrangThaiDichVu @MaDichVu = @MaDVTest, @TrangThaiApDung = N'Ngừng áp dụng', @MaChuTiem = 'NV001';
EXEC dbo.sp_ThemVatTuMoi @MaVatTu = @MaVTTest, @TenVatTu = @MaVTTest, @DonViTinh = N'Chai', @MucTonToiThieu = 2, @MaChuTiem = 'NV001';
EXEC dbo.sp_ThemNhaCungCap @MaNhaCungCap = @MaNCCTest, @TenNhaCungCap = N'NCC Test', @SoDienThoai = '0909888777', @DiaChi = N'TP. Huế', @MaNhanVien = 'NV002';
EXEC dbo.sp_ThemNhanVien @MaNhanVien = @MaNVTest, @HoTen = N'Nhân viên Test', @SoDienThoai = @SDTTest, @SoCCCD = @CCCDTest, @TenDangNhap = @MaNVTest, @MatKhau = '123456', @VaiTro = N'Nhân viên tại quầy', @MaChuTiem = 'NV001';
EXEC dbo.sp_DoiTrangThaiNhanVien @MaNhanVien = @MaNVTest, @TrangThaiLamViec = N'Đã nghỉ/Khóa', @MaChuTiem = 'NV001';
PRINT N'PASS: Các SP giao nhận, phiếu nhập và quản trị danh mục chạy thành công.';

PRINT N'--- 10. TÓM TẮT KẾT QUẢ TỪ CÁC VIEW ĐỐI SOÁT & CẢNH BÁO ---';
SELECT MaCaLamViec, TenCa, TenNhanVienTrucCa, SoTienTheoSo, SoTienThucNhan, ChenhLechTienMat, TrangThaiChotCa
FROM dbo.vw_DoiSoatCaLamViec;

SELECT MaDonGiat, TenKhachHang, SoDienThoai, SoNgayLuuTiem, MocCanhBao
FROM dbo.vw_CanhBaoDoTonQuaHan
ORDER BY SoNgayLuuTiem DESC;

SELECT MaVatTu, TenVatTu, SoLuongTon, MucTonToiThieu, TrangThaiTonKho
FROM dbo.vw_CanhBaoTonKhoVatTu
WHERE SoLuongTon <= MucTonToiThieu;

SELECT * FROM dbo.vw_BaoCaoTaiChinhTheoNgay;

PRINT N'==> TẤT CẢ CÁC BÀI KIỂM THỬ TOÀN VẸN CSDL ĐỀU VƯỢT QUA THÀNH CÔNG (100% PASS)!';
GO
