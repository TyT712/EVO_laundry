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

PRINT N'--- 8. KIỂM TRA SP MỞ CA & CHỦ TIỆM ĐỐI SOÁT CA (sp_MoCaLamViec / sp_DoiSoatCaChuTiem) ---';
-- Thử mở lại CA_SANG đã chốt hôm nay -> phải bị chặn 50151
DECLARE @BiChanMoLaiCa BIT = 0;
BEGIN TRY
    EXEC dbo.sp_MoCaLamViec @MaCa = 'CA_SANG', @MaNhanVien = 'NV002';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50151 SET @BiChanMoLaiCa = 1;
END CATCH;
IF @BiChanMoLaiCa = 0
    THROW 59010, N'LỖI: sp_MoCaLamViec không chặn việc mở lại ca đã chốt trong ngày!', 1;

-- Mở CA_TOI hôm nay (hoặc trả về nếu đã mở)
EXEC dbo.sp_MoCaLamViec @MaCa = 'CA_TOI', @MaNhanVien = 'NV005';
IF NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC WHERE NgayLamViec = CAST(SYSDATETIME() AS DATE) AND MaCa = 'CA_TOI' AND TrangThaiChotCa = N'Đang mở ca')
    THROW 59011, N'LỖI: sp_MoCaLamViec không mở được CA_TOI!', 1;

-- Đối soát ca đang mở CLV_HOMNAY_C -> phải bị chặn 50153
DECLARE @BiChanDoiSoatCaMo BIT = 0;
BEGIN TRY
    EXEC dbo.sp_DoiSoatCaChuTiem @MaCaLamViec = 'CLV_HOMNAY_C', @MaChuTiem = 'NV001';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50153 SET @BiChanDoiSoatCaMo = 1;
END CATCH;
IF @BiChanDoiSoatCaMo = 0
    THROW 59012, N'LỖI: sp_DoiSoatCaChuTiem không chặn đối soát ca chưa chốt!', 1;

-- Chủ tiệm đối soát CLV_HOMNAY_S đã chốt
EXEC dbo.sp_DoiSoatCaChuTiem @MaCaLamViec = 'CLV_HOMNAY_S', @MaChuTiem = 'NV001';
IF NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC WHERE MaCaLamViec = 'CLV_HOMNAY_S' AND TrangThaiChotCa = N'Đã đối soát')
    THROW 59013, N'LỖI: sp_DoiSoatCaChuTiem không chuyển trạng thái CLV_HOMNAY_S sang Đã đối soát!', 1;
PRINT N'PASS: sp_MoCaLamViec và sp_DoiSoatCaChuTiem hoạt động chính xác.';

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
