-- ============================================================================
-- DỰ ÁN: EVO LAUNDRY — KIỂM THỬ TOÀN VẸN NGHIỆP VỤ GIAO DỊCH 29 BẢNG (E2E T-SQL)
-- Lưu ý SQL Server: SP có ROLLBACK nội bộ nên test âm tính chạy ngoài transaction cha,
-- test dương tính chạy trong BEGIN TRANSACTION ... ROLLBACK TRANSACTION độc lập.
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

PRINT N'=== [TEST_VERIFICATION] BẮT ĐẦU 11 NHÓM KIỂM THỬ NGHIỆP VỤ 29 BẢNG ===';

DECLARE @Hen DATETIME2(0) = DATEADD(HOUR, 6, SYSDATETIME());

-- ============================================================================
-- T01: Khách vãng lai (bắt buộc tên, không có SĐT -> tạo mới riêng, 0 điểm, cấm đổi điểm)
-- ============================================================================
-- 1a. Chặn khách vãng lai thiếu tên (50109) — âm tính ngoài transaction
DECLARE @ErrBlankName INT = 0;
BEGIN TRY
    EXEC dbo.sp_TiepNhanDonGiat
        @MaDonGiat = 'DG_T01_ERR', @HoTenKhach = N'   ', @SoDienThoaiKhach = NULL,
        @ThoiGianHenTra = @Hen, @MaNhanVienLap = 'NV003',
        @ChiTietDichVuJson = N'[{"MaDichVu":"DV_AQ_GS","SoLuong":2.0}]';
END TRY
BEGIN CATCH
    SET @ErrBlankName = ERROR_NUMBER();
END CATCH;
IF @ErrBlankName <> 50109 THROW 59101, N'FAIL T01a: Phải chặn khách vãng lai không nhập tên (50109).', 1;

-- Dọn trước nếu còn sót từ lần chạy gián đoạn trước đó
DELETE FROM dbo.NHATKYTHAOTAC WHERE DoiTuongTacDong IN (N'DONGIATSAY:DG_T01_VL1', N'DONGIATSAY:DG_T01_VL2');
DELETE FROM dbo.CHITIETDONGIAT WHERE MaDonGiat IN ('DG_T01_VL1', 'DG_T01_VL2');
DELETE FROM dbo.DONGIATSAY WHERE MaDonGiat IN ('DG_T01_VL1', 'DG_T01_VL2');

-- 1b + 1c + 1d: Tạo 2 khách vãng lai trùng tên -> 2 MaKhachHang khác nhau; chặn đổi điểm; tích 0 điểm
EXEC dbo.sp_TiepNhanDonGiat
    @MaDonGiat = 'DG_T01_VL1', @HoTenKhach = N'Trần Anh Dũng', @SoDienThoaiKhach = NULL,
    @ThoiGianHenTra = @Hen, @MaNhanVienLap = 'NV003',
    @ChiTietDichVuJson = N'[{"MaDichVu":"DV_AQ_GS","SoLuong":3.0}]';
EXEC dbo.sp_TiepNhanDonGiat
    @MaDonGiat = 'DG_T01_VL2', @HoTenKhach = N'Trần Anh Dũng', @SoDienThoaiKhach = NULL,
    @ThoiGianHenTra = @Hen, @MaNhanVienLap = 'NV003',
    @ChiTietDichVuJson = N'[{"MaDichVu":"DV_AQ_GS","SoLuong":2.5}]';

DECLARE @Kh1 VARCHAR(20) = (SELECT MaKhachHang FROM dbo.DONGIATSAY WHERE MaDonGiat = 'DG_T01_VL1');
DECLARE @Kh2 VARCHAR(20) = (SELECT MaKhachHang FROM dbo.DONGIATSAY WHERE MaDonGiat = 'DG_T01_VL2');
IF @Kh1 = @Kh2 THROW 59102, N'FAIL T01b: Hai khách vãng lai không SĐT bị gộp trùng MaKhachHang.', 1;

DECLARE @ErrVlRedeem INT = 0;
BEGIN TRY
    EXEC dbo.sp_ThanhToanDonGiat
        @MaDonGiat = 'DG_T01_VL1', @PhuongThucThanhToan = N'Tiền mặt',
        @MaCaLamViec = 'CLV_HOMNAY_C', @MaNhanVienThucHien = 'NV003', @DiemSuDung = 100;
END TRY
BEGIN CATCH
    SET @ErrVlRedeem = ERROR_NUMBER();
END CATCH;
IF @ErrVlRedeem <> 50305 THROW 59103, N'FAIL T01c: Phải chặn khách vãng lai đổi điểm (50305).', 1;

EXEC dbo.sp_ThanhToanDonGiat
    @MaDonGiat = 'DG_T01_VL1', @PhuongThucThanhToan = N'Tiền mặt',
    @MaCaLamViec = 'CLV_HOMNAY_C', @MaNhanVienThucHien = 'NV003', @DiemSuDung = 0, @TraDoNgay = 1;

IF (SELECT DiemTichLuy FROM dbo.KHACHHANG WHERE MaKhachHang = @Kh1) <> 0
    THROW 59104, N'FAIL T01d: Khách vãng lai (SoDienThoai IS NULL) không được cộng điểm tích lũy.', 1;

-- Dọn sạch dữ liệu test T01
DELETE FROM dbo.NHATKYTHAOTAC WHERE DoiTuongTacDong IN (N'DONGIATSAY:DG_T01_VL1', N'DONGIATSAY:DG_T01_VL2');
DELETE FROM dbo.CHITIETDONGIAT WHERE MaDonGiat IN ('DG_T01_VL1', 'DG_T01_VL2');
DELETE FROM dbo.DONGIATSAY WHERE MaDonGiat IN ('DG_T01_VL1', 'DG_T01_VL2');
DELETE FROM dbo.KHACHHANG WHERE MaKhachHang IN (@Kh1, @Kh2);
PRINT N'[PASS] T01: Quy tắc khách vãng lai (bắt buộc tên, tách hồ sơ khi không SĐT, không tích/đổi điểm).';

-- ============================================================================
-- T02: Cân sau giặt & Giá sàn tối thiểu (Kg = 0 bị khóa chờ trả/thanh toán; 1.2kg áp sàn 50.000đ)
-- ============================================================================
DECLARE @ErrUnweighed INT = 0;
BEGIN TRY
    EXEC dbo.sp_ChuyenTrangThaiDon @MaDonGiat = 'DG_TODAY_06', @TrangThaiMoi = N'Chờ trả hàng', @MaNhanVienThucHien = 'NV003';
END TRY
BEGIN CATCH
    SET @ErrUnweighed = ERROR_NUMBER();
END CATCH;
IF @ErrUnweighed <> 50121 THROW 59105, N'FAIL T02a: Phải chặn chuyển Chờ trả hàng khi còn dòng Kg = 0 (50121).', 1;

BEGIN TRANSACTION;
EXEC dbo.sp_CapNhatKhoiLuongSauGiat @MaDonGiat = 'DG_TODAY_06', @MaDichVu = 'DV_AQ_GS', @SoLuong = 1.2, @MaNhanVienThucHien = 'NV003';
IF dbo.fn_TinhTongTienDichVu('DG_TODAY_06') <> 80000
    THROW 59106, N'FAIL T02b: Tính giá sàn tối thiểu sai (kỳ vọng 80.000đ).', 1;
ROLLBACK TRANSACTION;
PRINT N'[PASS] T02: Quy trình cân khối lượng sau giặt & công thức giá sàn tối thiểu.';

-- ============================================================================
-- T03: Áp mã khuyến mãi + Đổi điểm theo yêu cầu (KHÔNG tự động trừ) + Tích điểm
-- ============================================================================
BEGIN TRANSACTION;
DECLARE @PtsBefore INT = (SELECT DiemTichLuy FROM dbo.KHACHHANG WHERE MaKhachHang = 'KH0001');
IF @PtsBefore < 300 THROW 59107, N'FAIL T03: Khách KH0001 cần có sẵn >= 300 điểm trong seed.', 1;

-- DG_TODAY_05: 4.2kg * 17.000 = 71.400 + 1 vest 30.000 = 101.400đ (>= 100k đủ điều kiện GIAM20K)
EXEC dbo.sp_ApDungKhuyenMaiChoDon @MaDonGiat = 'DG_TODAY_05', @MaCode = 'GIAM20K', @MaNhanVienThucHien = 'NV003';
EXEC dbo.sp_ThanhToanDonGiat
    @MaDonGiat = 'DG_TODAY_05', @PhuongThucThanhToan = N'Chuyển khoản',
    @MaCaLamViec = 'CLV_HOMNAY_C', @MaNhanVienThucHien = 'NV003', @DiemSuDung = 300, @TraDoNgay = 1;

DECLARE @FinalBill DECIMAL(14, 0) = dbo.fn_TinhTongThanhToan('DG_TODAY_05');
DECLARE @PtsAfter  INT = (SELECT DiemTichLuy FROM dbo.KHACHHANG WHERE MaKhachHang = 'KH0001');
IF @FinalBill <> 78400 THROW 59108, N'FAIL T03a: Tổng tiền sau mã KM & đổi điểm sai (kỳ vọng 78.400đ).', 1;
IF @PtsAfter <> (@PtsBefore - 300 + 78) THROW 59109, N'FAIL T03b: Số dư điểm sau đổi & tích điểm không khớp.', 1;
ROLLBACK TRANSACTION;
PRINT N'[PASS] T03: Áp mã khuyến mãi, đổi điểm theo yêu cầu (100đ = 1.000đ) & tích điểm 1.000đ = 1 điểm.';

-- ============================================================================
-- T04: Khách lẻ B2C tuyệt đối không ghi nợ (50122)
-- ============================================================================
DECLARE @ErrDebt INT = 0;
BEGIN TRY
    EXEC dbo.sp_ChuyenTrangThaiDon @MaDonGiat = 'DG_TODAY_05', @TrangThaiMoi = N'Đã trả hàng', @MaNhanVienThucHien = 'NV003';
END TRY
BEGIN CATCH
    SET @ErrDebt = ERROR_NUMBER();
END CATCH;
IF @ErrDebt <> 50122 THROW 59110, N'FAIL T04: Phải chặn trả đồ chưa thanh toán cho khách lẻ (50122).', 1;
PRINT N'[PASS] T04: Chặn tuyệt đối ghi nợ đối với khách lẻ B2C (50122).';

-- ============================================================================
-- T05: Shipper giao thành công & Quy tiền thu hộ COD vào ca đang mở
-- ============================================================================
BEGIN TRANSACTION;
EXEC dbo.sp_CapNhatTrangThaiGiaoNhan @MaYeuCauGiaoNhan = 'GN_TODAY_01', @TrangThaiMoi = N'Giao thành công', @MaNhanVienThucHien = 'NV006', @XacNhanDaThuCOD = 1;
DECLARE @CODCashBefore DECIMAL(14,0) = (SELECT DoanhThuTienMatTinhToan FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = 'CLV_HOMNAY_C');
EXEC dbo.sp_QuyTienThuHoVaoCaTheoLo N'["GN_COD_HUE_01","GN_COD_HUE_02"]', 'CLV_HOMNAY_C', 'NV003';
EXEC dbo.sp_QuyTienThuHoVaoCa @MaYeuCauGiaoNhan = 'GN_TODAY_01', @MaCaLamViec = 'CLV_HOMNAY_C', @MaNhanVienThucHien = 'NV003';
IF (SELECT TrangThaiThanhToan FROM dbo.DONGIATSAY WHERE MaDonGiat = 'DG_TODAY_08') <> N'Đã thanh toán'
    THROW 59111, N'FAIL T05: Quy tiền COD vào ca không cập nhật trạng thái thanh toán đơn.', 1;
IF (SELECT DoanhThuTienMatTinhToan FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = 'CLV_HOMNAY_C')
    <> @CODCashBefore + 84600 + 84600 + 89700
    THROW 59111, N'FAIL T05: COD phải cộng đúng một lần vào ca.', 1;
IF NOT EXISTS (SELECT 1 FROM dbo.YEUCAUGIAONHAN WHERE MaYeuCauGiaoNhan = 'GN_TODAY_01'
    AND MaCaThuHoiCOD = 'CLV_HOMNAY_C' AND ThoiDiemThuHoiCOD IS NOT NULL)
    THROW 59111, N'FAIL T05: Thiếu thông tin thu hồi COD.', 1;
ROLLBACK TRANSACTION;
PRINT N'[PASS] T05: Luồng Shipper giao hàng & quy tiền mặt COD vào ca đang mở.';

-- ============================================================================
-- T06: Kho vật tư — Duyệt nhập cộng tồn & Xuất dùng chặn tồn âm (50020)
-- ============================================================================
DECLARE @ErrNegStock INT = 0;
BEGIN TRY
    EXEC dbo.sp_GhiNhanSuDungVatTu @MaLanSuDung = 'SD_TEST_OVER', @MaVatTu = 'VT007', @SoLuongXuatDung = 999, @MaNhanVienThucHien = 'NV003';
END TRY
BEGIN CATCH
    SET @ErrNegStock = ERROR_NUMBER();
END CATCH;
IF @ErrNegStock <> 50020 THROW 59113, N'FAIL T06b: Trigger không chặn xuất âm tồn kho (50020).', 1;

BEGIN TRANSACTION;
DECLARE @TonTruoc DECIMAL(10, 2) = (SELECT SoLuongTon FROM dbo.VATTU WHERE MaVatTu = 'VT001');
EXEC dbo.sp_DuyetPhieuNhapVatTu @MaPhieuNhap = 'PN_CHO_DUYET_01', @MaChuTiem = 'NV001';
DECLARE @TonSau DECIMAL(10, 2) = (SELECT SoLuongTon FROM dbo.VATTU WHERE MaVatTu = 'VT001');
IF @TonSau <> @TonTruoc + 10 THROW 59112, N'FAIL T06a: Duyệt phiếu nhập không cộng đúng tồn kho VT001.', 1;
ROLLBACK TRANSACTION;
PRINT N'[PASS] T06: Duyệt nhập kho 2 bước & khóa chống xuất âm tồn kho.';

-- ============================================================================
-- T07: Trần bồi thường sự cố tối đa 10 lần tổng tiền dịch vụ (50030)
-- ============================================================================
DECLARE @Err10x INT = 0;
BEGIN TRY
    EXEC dbo.sp_LapHoSoSuCoBoiThuong
        @MaSuCo = 'SC_TEST_10X', @MaDonGiat = 'DG_TODAY_01',
        @HangMucHuHong = N'Thử vượt trần 10x', @MoTaNguyenNhan = N'Test trigger',
        @MucTienBoiThuong = 9999999, @MaNhanVienThucHien = 'NV003';
END TRY
BEGIN CATCH
    SET @Err10x = ERROR_NUMBER();
END CATCH;
IF @Err10x <> 50030 THROW 59114, N'FAIL T07: Trigger không chặn bồi thường vượt trần 10x (50030).', 1;
PRINT N'[PASS] T07: Trigger khóa cứng trần bồi thường 10 lần phí dịch vụ.';

-- ============================================================================
-- T08: Đồ tồn 3 lớp bảo vệ (50281) & Niêm yết và chốt bán bởi Chủ tiệm (THANHLYDOTON)
-- ============================================================================
DECLARE @ErrClearBlock INT = 0;
BEGIN TRY
    EXEC dbo.sp_XuLyThanhLyDoTon
        @MaThanhLy = 'TL_TEST_BLK', @MaDonGiat = 'DG_QH_1NAM_CHUADU',
        @HinhThucXuLy = N'Bán thanh lý', @MoTaDoTon = N'Test chặn chưa đủ 3 ngày liên hệ',
        @GiaNiemYet = 100000, @TieuDeCongKhai = N'Lô chăn', @TinhTrangDo = N'Sạch', @MaChuTiem = 'NV001';
END TRY
BEGIN CATCH
    SET @ErrClearBlock = ERROR_NUMBER();
END CATCH;
IF @ErrClearBlock <> 50281 THROW 59115, N'FAIL T08a: Trigger không chặn thanh lý đơn chưa đủ 3 ngày liên hệ (50281).', 1;

BEGIN TRANSACTION;
DECLARE @ThangBan CHAR(7) = CONVERT(CHAR(7), SYSDATETIME(), 120);
DECLARE @PnLBefore DECIMAL(14,0) = ISNULL((SELECT DoanhThuThanhLy FROM dbo.vw_BaoCaoPnLThang WHERE ThangNam = @ThangBan), 0);
DECLARE @CashBefore DECIMAL(14, 0) = (SELECT DoanhThuTienMatTinhToan FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = 'CLV_HOMNAY_C');
EXEC dbo.sp_XuLyThanhLyDoTon
    @MaThanhLy = 'TL_TEST_OK', @MaDonGiat = 'DG_QH_1NAM_SAN1',
    @HinhThucXuLy = N'Bán thanh lý', @MoTaDoTon = N'Áo quần chốt bán',
    @GiaNiemYet = 155000, @TieuDeCongKhai = N'Lô áo', @TinhTrangDo = N'Sạch', @MaChuTiem = 'NV001';
IF (SELECT DoanhThuTienMatTinhToan FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = 'CLV_HOMNAY_C') <> @CashBefore
    THROW 59116, N'FAIL T08b: Niêm yết không phải doanh thu.', 1;
IF ISNULL((SELECT DoanhThuThanhLy FROM dbo.vw_BaoCaoPnLThang WHERE ThangNam = @ThangBan), 0) <> @PnLBefore
    THROW 59116, N'FAIL T08b: Niêm yết không được ghi vào P&L.', 1;
EXEC dbo.sp_ChotBanKe2Hand 'TL_TEST_OK', 'NV003', N'Tiền mặt', 'CLV_HOMNAY_C', 150000;
IF (SELECT DoanhThuThanhLy FROM dbo.vw_BaoCaoPnLThang WHERE ThangNam = @ThangBan) <> @PnLBefore + 150000
    THROW 59116, N'FAIL T08b: P&L phải ghi nhận thực thu theo tháng bán.', 1;
DECLARE @CashAfter DECIMAL(14, 0) = (SELECT DoanhThuTienMatTinhToan FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = 'CLV_HOMNAY_C');
IF @CashAfter <> @CashBefore + 150000
    THROW 59116, N'FAIL T08b: Tiền mặt bán thanh lý không tự động cộng vào két ca đang mở.', 1;
ROLLBACK TRANSACTION;
PRINT N'[PASS] T08: Khóa cứng 3 lớp đồ tồn (50281) & chốt bán cộng thẳng vào két ca.';

-- ============================================================================
-- T09: B2B — Chiết khấu hợp đồng, chốt bảng kê & tất toán 1 lần
-- ============================================================================
BEGIN TRANSACTION;
DECLARE @HenB2B DATETIME2(0) = DATEADD(HOUR, 8, SYSDATETIME());
EXEC dbo.sp_LapDonGiatB2B
    @MaDonGiat = 'B2B_TEST_01', @MaHopDong = 'HD_B2B_01',
    @ThoiGianHenTra = @HenB2B, @MaNhanVienLap = 'NV003',
    @ChiTietDichVuJson = N'[{"MaDichVu":"DV_CG_GS_MONG","SoLuong":20.0}]';

DECLARE @DiscPrice DECIMAL(12, 0) = (SELECT DonGiaApDung FROM dbo.CHITIETDONGIAT WHERE MaDonGiat = 'B2B_TEST_01' AND MaDichVu = 'DV_CG_GS_MONG');
IF @DiscPrice <> 16400 THROW 59117, N'FAIL T09a: Đơn giá B2B chiết khấu 18% sai (kỳ vọng 16.400đ).', 1;

EXEC dbo.sp_ChotBangKeCongNoB2B
    @MaBangKe = 'BK_TEST_12', @MaHopDong = 'HD_B2B_01',
    @TuNgay = '2026-12-01', @DenNgay = '2026-12-31', @HanThanhToan = '2027-01-10', @MaChuTiem = 'NV001';
EXEC dbo.sp_ThanhToanBangKeB2B
    @MaBangKe = 'BK_TEST_12', @PhuongThucThanhToan = N'Tiền mặt',
    @MaNhanVienThu = 'NV003', @MaCaLamViec = 'CLV_HOMNAY_C';

IF (SELECT TrangThaiThanhToan FROM dbo.BANGKECONGNOB2B WHERE MaBangKe = 'BK_TEST_12') <> N'Đã thanh toán'
    THROW 59118, N'FAIL T09b: Tất toán bảng kê B2B thất bại.', 1;
ROLLBACK TRANSACTION;
PRINT N'[PASS] T09: Chiết khấu B2B (TyLeChietKhau), chốt bảng kê & tất toán dứt điểm 1 lần.';

-- ============================================================================
-- T10: Bảng lương động (vw_BangLuongThang), Chi trả lương (sp_ChiTraLuongThang) & P&L 12 tháng
-- ============================================================================
DECLARE @MonthsPnL INT = (SELECT COUNT(*) FROM dbo.vw_BaoCaoPnLThang WHERE ThangNam LIKE '2026-%');
IF @MonthsPnL <> 12 THROW 59119, N'FAIL T10a: Báo cáo P&L phải đủ 12 tháng năm 2026.', 1;

-- Kiểm tra chống chi lương trùng (T11 đã chi trả trong seed -> gọi lại phải ném 50372)
DECLARE @ErrDupPay INT = 0;
BEGIN TRY
    EXEC dbo.sp_ChiTraLuongThang @Nam = 2026, @Thang = 11, @MaNhanVien = 'NV002', @MaChuTiem = 'NV001';
END TRY
BEGIN CATCH
    SET @ErrDupPay = ERROR_NUMBER();
END CATCH;
IF @ErrDupPay <> 50372 THROW 59120, N'FAIL T10b: Không chặn chi trả lương trùng 2 lần cùng tháng (50372).', 1;

-- Chi lương T12/2026 (đang Chưa chi trả) trong transaction rồi rollback
BEGIN TRANSACTION;
EXEC dbo.sp_ChiTraLuongThang
    @Nam = 2026, @Thang = 12, @MaNhanVien = 'NV002', @MaChuTiem = 'NV001',
    @ThuongThem = 200000, @PhatThem = 0, @GhiChu = N'Thưởng chuyên cần tháng 12';
IF (SELECT TrangThaiChiTra FROM dbo.vw_BangLuongThang WHERE ThangNam = '2026-12' AND MaNhanVien = 'NV002') <> N'Đã chi trả'
    THROW 59121, N'FAIL T10c: Chi lương T12 không cập nhật TrangThaiChiTra trên vw_BangLuongThang.', 1;
ROLLBACK TRANSACTION;

PRINT N'[PASS] T10: Bảng lương động 4 thành phần, chống chi lương trùng & báo cáo P&L 12 tháng.';
BEGIN TRANSACTION;
EXEC dbo.sp_ChotVaBanGiaoCa 'CLV_HOMNAY_C', 0, 'NV003';
EXEC dbo.sp_ChamCongVaoCa 'CC_TEST_PROMOTE', 'CA_CHIEU', 'NV003', '2025-04-13';
UPDATE dbo.CALAMVIEC SET GioVao = '2025-04-13T12:04:23' WHERE MaCaLamViec = 'CC_TEST_PROMOTE';
EXEC dbo.sp_MoCaLamViec 'CLV_TEST_PROMOTE', 'CA_CHIEU', 'NV003', '2025-04-13';
IF NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC WHERE MaCaLamViec = 'CC_TEST_PROMOTE'
    AND GioVao = '2025-04-13T12:04:23' AND TrangThaiChotCa = N'Đang mở')
    THROW 59125, N'FAIL T11: Mở két phải dùng dòng chấm công và giữ giờ vào.', 1;
EXEC dbo.sp_ChotVaBanGiaoCa 'CC_TEST_PROMOTE', 0, 'NV003';
IF NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC WHERE MaCaLamViec = 'CC_TEST_PROMOTE' AND TrangThaiChotCa = N'Đã chốt ca')
    THROW 59125, N'FAIL T11: Không chốt được ca đã promote.', 1;
ROLLBACK TRANSACTION;
PRINT N'[PASS] T11: Chấm công → mở két → chốt ca giữ giờ vào.';
PRINT N'=== [TEST_VERIFICATION] 11/11 NHÓM KIỂM THỬ 100% PASS ===';
GO
