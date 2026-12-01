-- ============================================================================
-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY
-- FILE 07: DỮ LIỆU MẪU THỰC TẾ (SEED DATA CHUẨN BẢNG GIÁ 10/07/2025)
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Danh mục 3 Ca tiêu chuẩn (07:00 - 22:00)
INSERT INTO dbo.CA (MaCa, TenCa, GioBatDau, GioKetThuc) VALUES
('CA_SANG',  N'Ca sáng',  '07:00:00', '12:00:00'),
('CA_CHIEU', N'Ca chiều', '12:00:00', '17:00:00'),
('CA_TOI',   N'Ca tối',   '17:00:00', '22:00:00');

-- 2. Nhân sự mẫu đại diện đủ 3 vai trò (Mật khẩu mẫu: 123456)
INSERT INTO dbo.NHANVIEN (MaNhanVien, HoTen, SoDienThoai, SoCCCD, TenDangNhap, MatKhau, VaiTro, TrangThaiLamViec) VALUES
('NV001', N'Nguyễn Văn Thắng',     '0901000001', '001204000001', 'chutiem',   '123456', N'Chủ tiệm',            N'Đang làm việc'),
('NV002', N'Lê Khánh Linh',        '0901000002', '001204000002', 'nvquay01',  '123456', N'Nhân viên tại quầy',  N'Đang làm việc'),
('NV003', N'Trần Thị Cẩm Nhung',   '0901000003', '001204000003', 'nvquay02',  '123456', N'Nhân viên tại quầy',  N'Đang làm việc'),
('NV004', N'Nguyễn Thúy Anh',      '0901000004', '001204000004', 'shipper01', '123456', N'Nhân viên giao hàng', N'Đang làm việc'),
('NV005', N'Đặng Nguyễn Như Quỳnh','0901000005', '001204000005', 'nvquay03',  '123456', N'Nhân viên tại quầy',  N'Đang làm việc'),
('NV006', N'Phan Thị Thùy Linh',   '0901000006', '001204000006', 'shipper02', '123456', N'Nhân viên giao hàng', N'Đang làm việc');

-- 3. Danh mục Dịch vụ chuẩn Bảng giá EVO Laundry ngày 10/07/2025 (Câu 5 Khảo sát)
INSERT INTO dbo.DICHVU (MaDichVu, NhomDichVu, TenDichVu, DonViTinh, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung) VALUES
-- Áo quần (Kg)
('DV_AQ_GIAT',    N'Áo quần', N'Giặt áo quần',                    N'Kg',    7000,  25000, '2025-07-10', N'Đang áp dụng'),
('DV_AQ_SAY',     N'Áo quần', N'Sấy áo quần',                     N'Kg',    12000, 30000, '2025-07-10', N'Đang áp dụng'),
('DV_AQ_GS',      N'Áo quần', N'Giặt và Sấy áo quần',             N'Kg',    17000, 50000, '2025-07-10', N'Đang áp dụng'),
('DV_AQ_NHANH',   N'Áo quần', N'Giặt Sấy NHANH < 4H (Áo quần)',   N'Kg',    25000, 60000, '2025-07-10', N'Đang áp dụng'),
-- Chăn ga (Kg)
('DV_CG_GIAT',    N'Chăn ga', N'Giặt chăn ga',                    N'Kg',    10000, 30000, '2025-07-10', N'Đang áp dụng'),
('DV_CG_SAY',     N'Chăn ga', N'Sấy chăn ga',                     N'Kg',    15000, 35000, '2025-07-10', N'Đang áp dụng'),
('DV_CG_GS_MONG', N'Chăn ga', N'Giặt và Sấy chăn ga mỏng',        N'Kg',    20000, 50000, '2025-07-10', N'Đang áp dụng'),
('DV_CG_GS_DAY',  N'Chăn ga', N'Giặt và Sấy chăn ga dày/ruột bông',N'Kg',   25000, 50000, '2025-07-10', N'Đang áp dụng'),
('DV_CG_NHANH',   N'Chăn ga', N'Giặt Sấy NHANH < 4H (Chăn ga)',   N'Kg',    30000, 60000, '2025-07-10', N'Đang áp dụng'),
-- Là hơi (Chiếc)
('DV_LH_SOMI',    N'Là hơi',  N'Là hơi Áo sơ mi',                 N'Chiếc', 15000, 0,     '2025-07-10', N'Đang áp dụng'),
('DV_LH_PHONG',   N'Là hơi',  N'Là hơi Áo phông',                 N'Chiếc', 15000, 0,     '2025-07-10', N'Đang áp dụng'),
('DV_LH_VEST',    N'Là hơi',  N'Là hơi Áo vest / Áo khoác',       N'Chiếc', 30000, 0,     '2025-07-10', N'Đang áp dụng'),
('DV_LH_QUAN',    N'Là hơi',  N'Là hơi Quần vest / kaki / jeans', N'Chiếc', 25000, 0,     '2025-07-10', N'Đang áp dụng'),
('DV_LH_SHORT',   N'Là hơi',  N'Là hơi Quần short',               N'Chiếc', 20000, 0,     '2025-07-10', N'Đang áp dụng');

-- 4. Danh mục 7 Vật tư tiêu hao thiết yếu (Câu 13 Khảo sát)
INSERT INTO dbo.VATTU (MaVatTu, TenVatTu, DonViTinh, SoLuongTon, MucTonToiThieu) VALUES
('VT001', N'Nước giặt chuyên dụng',       N'Túi 3.6L',  8,  3),
('VT002', N'Nước xả vải hương hoa',       N'Túi 3.5L',  3,  3), -- Chạm ngưỡng cảnh báo
('VT003', N'Thuốc tẩy trắng quần áo',     N'Chai 1L',   5,  2),
('VT004', N'Túi nilon đựng đồ sau giặt',  N'Kg',        6,  2),
('VT005', N'Màng bọc PE cỡ lớn (chăn ga)',N'Cuộn',      1,  2), -- Dưới ngưỡng cảnh báo
('VT006', N'Găng tay cao su bảo hộ',      N'Đôi',       10, 3),
('VT007', N'Nước vệ sinh lồng giặt',      N'Chai 500ml',4,  2);

-- 5. Nhà cung cấp & Phiếu nhập vật tư mẫu
INSERT INTO dbo.NHACUNGCAP (MaNhaCungCap, TenNhaCungCap, SoDienThoai, DiaChi, GhiChu) VALUES
('NCC01', N'Đại lý Hóa phẩm Giặt là Minh Tâm', '0912345678', N'120 Hùng Vương, Phú Hội, TP. Huế',      N'Chuyên nước giặt, nước xả, tẩy'),
('NCC02', N'Xưởng Bao bì Nhựa Thành Công',     '0987654321', N'45 An Dương Vương, An Đông, TP. Huế', N'Chuyên túi nilon, màng PE cỡ lớn');

INSERT INTO dbo.PHIEUNHAPVATTU (MaPhieuNhap, ThoiDiemNhap, TrangThaiDuyet, MaNhaCungCap) VALUES
('PN001', DATEADD(HOUR, -3, SYSDATETIME()), N'Chờ duyệt', 'NCC01'),
('PN002', DATEADD(DAY,  -1, SYSDATETIME()), N'Chờ duyệt', 'NCC02');

INSERT INTO dbo.CHITIETPHIEUNHAP (MaVatTu, MaPhieuNhap, SoLuongNhap, DonGiaNhap) VALUES
('VT001', 'PN001', 10, 145000),
('VT002', 'PN001', 10, 135000),
('VT005', 'PN002', 5,  95000);

-- Chủ tiệm duyệt PN002 để Trigger cộng 5 cuộn Màng PE vào kho tự động
EXEC dbo.sp_DuyetPhieuNhapVatTu @MaPhieuNhap = 'PN002', @MaChuTiem = 'NV001';

-- 6. Khách hàng mẫu (bao gồm cả khách vãng lai không để lại SĐT - Câu 1)
INSERT INTO dbo.KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi, GhiChu) VALUES
('KH0001', N'Phạm Minh Tuấn',    '0988111222', N'Số 18 Kiệt 42 Nguyễn Huệ, Vĩnh Ninh, TP. Huế', N'Khách quen sinh viên'),
('KH0002', N'Hoàng Thu Trang',   '0977333444', N'P502 Chung cư Aranya, Xuân Phú, TP. Huế',       N'Hay đặt lấy giao tận nơi'),
('KH0003', N'Khách vãng lai #1', NULL,         NULL, N'Khách gửi tại quầy không dùng SĐT'),
('KH0004', N'Lê Hoàng Nam',      '0966555666', N'KTX Trường Bia, Trường An, TP. Huế',            N'Đồ tồn quá hạn 15 ngày'),
('KH0005', N'Vũ Thị Mai',        '0955777888', N'88 Bà Triệu, Xuân Phú, TP. Huế',                N'Đồ tồn quá hạn hơn 1 năm');

-- 7. Ca làm việc mẫu hôm nay (Ca sáng đã chốt, Ca chiều đang mở)
INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, SoTienTheoSo, TrangThaiChotCa, MaNhanVien, MaCa) VALUES
('CLV_HOMNAY_S', CAST(SYSDATETIME() AS DATE), 0, N'Đang mở ca', 'NV002', 'CA_SANG'),
('CLV_HOMNAY_C', CAST(SYSDATETIME() AS DATE), 0, N'Đang mở ca', 'NV003', 'CA_CHIEU');

-- 8. Tạo các Đơn giặt sấy mẫu đa dạng tình huống
EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = 'NV002';

-- Đơn 1: Giặt áo quần 2.0kg (áp giá sàn 25.000đ thay vì 14.000đ) + 2 Áo sơ mi là hơi (30.000đ) = 55.000đ, thanh toán Tiền mặt Ca sáng
INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, TrangThaiDon, TrangThaiThanhToan, MaKhachHang, MaNhanVien)
VALUES ('DG0001', DATEADD(HOUR, -6, SYSDATETIME()), DATEADD(HOUR, -1, SYSDATETIME()), N'Chờ trả hàng', N'Chưa thanh toán', 'KH0001', 'NV002');

INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung) VALUES
('DG0001', 'DV_AQ_GIAT', 2.0, 7000),  -- 2 * 7000 = 14000 < 25000 -> Thành tiền = 25,000đ
('DG0001', 'DV_LH_SOMI', 2.0, 15000); -- 2 * 15000 = 30,000đ -> Tổng dịch vụ = 55,000đ

EXEC dbo.sp_ThanhToanDonGiat
    @MaDonGiat = 'DG0001',
    @PhuongThucThanhToan = N'Tiền mặt',
    @MaCaLamViec = 'CLV_HOMNAY_S',
    @MaNhanVienThucHien = 'NV002',
    @TraDoNgay = 1;

-- Chốt ca sáng: tiền mặt theo sổ = 55.000đ, thực nhận = 55.000đ (khớp sổ 100%)
EXEC dbo.sp_ChotVaBanGiaoCa
    @MaCaLamViec = 'CLV_HOMNAY_S',
    @SoTienThucNhan = 55000,
    @MaNhanVienThucHien = 'NV002';

-- Đơn 2: Khách đặt lấy & giao tận nơi, đang giặt chưa cân Kg (SoLuong = 0)
INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, TrangThaiDon, TrangThaiThanhToan, GhiChu, MaKhachHang, MaNhanVien)
VALUES ('DG0002', DATEADD(HOUR, -2, SYSDATETIME()), DATEADD(HOUR, 4, SYSDATETIME()), N'Thực hiện dịch vụ', N'Chưa thanh toán', N'Chăn lông cừu giặt riêng túi lưới', 'KH0002', 'NV003');

INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung) VALUES
('DG0002', 'DV_CG_GS_DAY', 0, 25000); -- Chờ giặt xong mới cân

INSERT INTO dbo.YEUCAUGIAONHAN (MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan, ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan, MaDonGiat, MaNhanVien)
VALUES ('YC0001', N'Lấy đồ tận nơi', N'P502 Chung cư Aranya, Xuân Phú, TP. Huế', '0977333444', DATEADD(HOUR, -2, SYSDATETIME()), 20000, 0, N'Đã lấy đồ', 'DG0002', 'NV004');

-- Đơn 3: Đơn quá hạn 15 ngày chưa đến nhận (Mốc 10 ngày)
INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, TrangThaiDon, TrangThaiThanhToan, MaKhachHang, MaNhanVien)
VALUES ('DG0003', DATEADD(DAY, -15, SYSDATETIME()), DATEADD(DAY, -14, SYSDATETIME()), N'Chờ trả hàng', N'Chưa thanh toán', 'KH0004', 'NV002');
INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung) VALUES
('DG0003', 'DV_AQ_GS', 4.0, 17000); -- 68,000đ

-- Đơn 4: Đơn quá hạn 400 ngày không lấy (Mốc > 1 năm chuyển từ thiện)
INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, TrangThaiDon, TrangThaiThanhToan, MaKhachHang, MaNhanVien)
VALUES ('DG0004', DATEADD(DAY, -400, SYSDATETIME()), DATEADD(DAY, -399, SYSDATETIME()), N'Chờ trả hàng', N'Chưa thanh toán', 'KH0005', 'NV002');
INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung) VALUES
('DG0004', 'DV_AQ_GS', 3.0, 17000); -- 3*17000 = 51,000đ

-- ============================================================================
-- 9. DỮ LIỆU MÔ PHỎNG TOÀN BỘ HOẠT ĐỘNG CỬA HÀNG TRONG THÁNG 11/2026
--    (01/11/2026 - 30/11/2026: 15 Khách mới, 90 Ca làm việc, 60 Đơn giặt sấy,
--     18 Lượt giao nhận, 4 Đợt nhập kho, 20 Lần xuất vật tư, 3 Hồ sơ sự cố)
-- ============================================================================

-- 9.1. Bổ sung 15 Khách hàng phát sinh trong tháng 11/2026
INSERT INTO dbo.KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi, GhiChu) VALUES
('KH0006', N'Nguyễn Hải Đăng',     '0911223301', N'Số 12 Lê Lợi, Vĩnh Ninh, TP. Huế',                 N'Khách gửi đồ hàng tuần'),
('KH0007', N'Trần Minh Anh',       '0911223302', N'P304 Chung cư The Manor Crown, Xuân Phú, TP. Huế', N'Hay giặt chăn ga định kỳ'),
('KH0008', N'Lê Quang Huy',        '0911223303', N'KTX Đống Đa, Phú Nhuận, TP. Huế',                  N'Sinh viên'),
('KH0009', N'Phạm Thảo Vy',        '0911223304', N'45 Bến Nghé, Phú Hội, TP. Huế',                    N'Là hơi đồ công sở'),
('KH0010', N'Hoàng Đức Mạnh',      '0911223305', N'102 Phan Chu Trinh, Phước Vĩnh, TP. Huế',          N'Khách gói giặt nhanh < 4H'),
('KH0011', N'Vũ Ngọc Diệp',        '0911223306', N'Kiệt 15 Đống Đa, Phú Nhuận, TP. Huế',              N'Yêu cầu dùng ít nước xả'),
('KH0012', N'Đỗ Tuấn Kiệt',        '0911223307', N'Số 8 Chu Văn An, Phú Hội, TP. Huế',                N'Gửi áo vest thường xuyên'),
('KH0013', N'Bùi Khánh Huyền',     '0911223308', N'B12 Khu đô thị An Cựu City, TP. Huế',              N'Khách đặt giao nhận tận nơi'),
('KH0014', N'Ngô Bảo Châu',        '0911223309', N'77 Mai Thúc Loan, Thuận Thành, TP. Huế',           N'Khách quen chuyển khoản'),
('KH0015', N'Đinh Gia Bảo',        '0911223310', N'KTX Tây Lộc, Tây Lộc, TP. Huế',                    N'Sinh viên'),
('KH0016', N'Phan Quỳnh Chi',      '0911223311', N'210 Phan Bội Châu, Trường An, TP. Huế',            N'Giặt sấy chăn mỏng'),
('KH0017', N'Trịnh Công Sơn',      '0911223312', N'Số 5 Kiệt 105 Trần Hưng Đạo, Phú Hòa, TP. Huế',    N'Thanh toán tiền mặt'),
('KH0018', N'Dương Tú Anh',        '0911223313', N'33 Hai Bà Trưng, Vĩnh Ninh, TP. Huế',              N'Là hơi sơ mi & quần tây'),
('KH0019', N'Lý Thành Đạt',        '0911223314', N'KTX ĐH Khoa học Huế, Phú Nhuận, TP. Huế',          N'Gửi nhiều đồ cuối tuần'),
('KH0020', N'Khách vãng lai T11',  NULL,         NULL,                                                N'Khách lẻ không để lại SĐT');

-- 9.2. Tạo 90 Ca làm việc cho đủ 30 ngày tháng 11/2026 (01/11 -> 30/11)
DECLARE @Day INT = 1;
WHILE @Day <= 30
BEGIN
    DECLARE @Ngay DATE = DATEFROMPARTS(2026, 11, @Day);
    DECLARE @NgayStr VARCHAR(2) = RIGHT('0' + CAST(@Day AS VARCHAR(2)), 2);

    DECLARE @NvSang VARCHAR(20)  = CASE (@Day % 3) WHEN 1 THEN 'NV002' WHEN 2 THEN 'NV003' ELSE 'NV005' END;
    DECLARE @NvChieu VARCHAR(20) = CASE (@Day % 3) WHEN 1 THEN 'NV003' WHEN 2 THEN 'NV005' ELSE 'NV002' END;
    DECLARE @NvToi VARCHAR(20)   = CASE (@Day % 3) WHEN 1 THEN 'NV005' WHEN 2 THEN 'NV002' ELSE 'NV003' END;

    INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, MaNhanVien, MaCa)
    VALUES
    ('CLV11' + @NgayStr + '_S', @Ngay, 0, 0, DATEADD(HOUR, 12, CAST(@Ngay AS DATETIME2(0))), N'Đã đối soát', @NvSang,  'CA_SANG'),
    ('CLV11' + @NgayStr + '_C', @Ngay, 0, 0, DATEADD(HOUR, 17, CAST(@Ngay AS DATETIME2(0))), N'Đã đối soát', @NvChieu, 'CA_CHIEU'),
    ('CLV11' + @NgayStr + '_T', @Ngay, 0, 0, DATEADD(HOUR, 22, CAST(@Ngay AS DATETIME2(0))),
        CASE WHEN @Day = 30 THEN N'Đã chốt ca' ELSE N'Đã đối soát' END, @NvToi, 'CA_TOI');

    SET @Day = @Day + 1;
END;

-- 9.3. Nhập kho & Sử dụng vật tư trong tháng 11/2026 (cân bằng xuất = nhập để giữ nguyên tồn kho hiện tại)
INSERT INTO dbo.PHIEUNHAPVATTU (MaPhieuNhap, ThoiDiemNhap, TrangThaiDuyet, MaNhaCungCap) VALUES
('PN1101', '2026-11-02 09:30:00', N'Chờ duyệt', 'NCC01'),
('PN1102', '2026-11-10 14:15:00', N'Chờ duyệt', 'NCC02'),
('PN1103', '2026-11-18 10:00:00', N'Chờ duyệt', 'NCC01'),
('PN1104', '2026-11-26 15:45:00', N'Chờ duyệt', 'NCC02');

INSERT INTO dbo.CHITIETPHIEUNHAP (MaVatTu, MaPhieuNhap, SoLuongNhap, DonGiaNhap) VALUES
('VT001', 'PN1101', 12, 145000),
('VT002', 'PN1101', 8,  135000),
('VT003', 'PN1101', 4,  48000),
('VT007', 'PN1101', 3,  65000),
('VT004', 'PN1102', 10, 52000),
('VT005', 'PN1102', 4,  95000),
('VT006', 'PN1102', 6,  35000),
('VT001', 'PN1103', 10, 145000),
('VT002', 'PN1103', 6,  135000),
('VT003', 'PN1103', 3,  48000),
('VT004', 'PN1104', 8,  52000),
('VT005', 'PN1104', 4,  95000);

EXEC dbo.sp_DuyetPhieuNhapVatTu @MaPhieuNhap = 'PN1101', @MaChuTiem = 'NV001';
EXEC dbo.sp_DuyetPhieuNhapVatTu @MaPhieuNhap = 'PN1102', @MaChuTiem = 'NV001';
EXEC dbo.sp_DuyetPhieuNhapVatTu @MaPhieuNhap = 'PN1103', @MaChuTiem = 'NV001';
EXEC dbo.sp_DuyetPhieuNhapVatTu @MaPhieuNhap = 'PN1104', @MaChuTiem = 'NV001';

-- Ghi nhận xuất dùng vật tư rải đều trong tháng 11 (tổng xuất đúng bằng tổng nhập tháng 11)
INSERT INTO dbo.SUDUNGVATTU (MaLanSuDung, SoLuongXuatDung, ThoiDiemCapNhat, MaVatTu, MaNhanVien) VALUES
('SD1101', 5, '2026-11-04 11:00:00', 'VT001', 'NV002'),
('SD1102', 4, '2026-11-05 16:30:00', 'VT002', 'NV003'),
('SD1103', 4, '2026-11-07 19:00:00', 'VT004', 'NV005'),
('SD1104', 2, '2026-11-08 10:20:00', 'VT003', 'NV002'),
('SD1105', 2, '2026-11-09 20:10:00', 'VT007', 'NV005'),
('SD1106', 6, '2026-11-11 15:00:00', 'VT001', 'NV003'),
('SD1107', 4, '2026-11-12 18:40:00', 'VT002', 'NV002'),
('SD1108', 4, '2026-11-14 14:15:00', 'VT005', 'NV003'),
('SD1109', 6, '2026-11-15 21:00:00', 'VT004', 'NV005'),
('SD1110', 3, '2026-11-16 11:30:00', 'VT006', 'NV002'),
('SD1111', 2, '2026-11-17 16:00:00', 'VT003', 'NV003'),
('SD1112', 6, '2026-11-20 10:45:00', 'VT001', 'NV002'),
('SD1113', 3, '2026-11-21 19:20:00', 'VT002', 'NV005'),
('SD1114', 4, '2026-11-23 15:10:00', 'VT004', 'NV003'),
('SD1115', 3, '2026-11-24 11:50:00', 'VT006', 'NV002'),
('SD1116', 1, '2026-11-25 20:30:00', 'VT007', 'NV005'),
('SD1117', 5, '2026-11-27 14:00:00', 'VT001', 'NV003'),
('SD1118', 3, '2026-11-28 18:15:00', 'VT002', 'NV002'),
('SD1119', 3, '2026-11-29 10:00:00', 'VT003', 'NV005'),
('SD1120', 4, '2026-11-29 16:40:00', 'VT004', 'NV003'),
('SD1121', 4, '2026-11-30 15:20:00', 'VT005', 'NV002');

-- 9.4. Sinh 60 Đơn giặt sấy mô phỏng toàn bộ 30 ngày tháng 11/2026 (2 đơn/ngày)
EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = 'NV002';

DECLARE @D INT = 1;
WHILE @D <= 30
BEGIN
    DECLARE @NgayD DATE = DATEFROMPARTS(2026, 11, @D);
    DECLARE @DStr VARCHAR(2) = RIGHT('0' + CAST(@D AS VARCHAR(2)), 2);

    DECLARE @MaDonA VARCHAR(20) = 'DG11' + @DStr + 'A';
    DECLARE @MaDonB VARCHAR(20) = 'DG11' + @DStr + 'B';

    DECLARE @KhA VARCHAR(20) = 'KH00' + RIGHT('0' + CAST(((@D - 1) % 15) + 6 AS VARCHAR(2)), 2);
    DECLARE @KhB VARCHAR(20) = 'KH00' + RIGHT('0' + CAST(((@D + 4) % 15) + 6 AS VARCHAR(2)), 2);

    DECLARE @NvA VARCHAR(20) = CASE (@D % 3) WHEN 1 THEN 'NV002' WHEN 2 THEN 'NV003' ELSE 'NV005' END;
    DECLARE @NvB VARCHAR(20) = CASE (@D % 3) WHEN 1 THEN 'NV003' WHEN 2 THEN 'NV005' ELSE 'NV002' END;

    DECLARE @CaA VARCHAR(20) = 'CLV11' + @DStr + CASE WHEN @D % 2 = 1 THEN '_S' ELSE '_C' END;
    DECLARE @CaB VARCHAR(20) = 'CLV11' + @DStr + CASE WHEN @D % 2 = 1 THEN '_C' ELSE '_T' END;

    DECLARE @TaoA DATETIME2(0) = DATEADD(HOUR, 9,  CAST(@NgayD AS DATETIME2(0)));
    DECLARE @HenA DATETIME2(0) = DATEADD(HOUR, 16, CAST(@NgayD AS DATETIME2(0)));
    DECLARE @TraA DATETIME2(0) = DATEADD(HOUR, 11, CAST(@NgayD AS DATETIME2(0)));

    DECLARE @TaoB DATETIME2(0) = DATEADD(HOUR, 14, CAST(@NgayD AS DATETIME2(0)));
    DECLARE @HenB DATETIME2(0) = DATEADD(HOUR, 20, CAST(@NgayD AS DATETIME2(0)));
    DECLARE @TraB DATETIME2(0) = DATEADD(HOUR, 19, CAST(@NgayD AS DATETIME2(0)));

    -- Đơn A: Thanh toán Tiền mặt (riêng ngày 15 chưa nhận đồ để tạo đơn quá hạn 10 ngày)
    IF @D = 15
    BEGIN
        INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, GhiChu, MaKhachHang, MaNhanVien)
        VALUES (@MaDonA, @TaoA, @HenA, NULL, N'Chờ trả hàng', N'Chưa thanh toán', N'Khách báo bận chưa qua lấy', @KhA, @NvA);
    END
    ELSE
    BEGIN
        INSERT INTO dbo.DONGIATSAY (
            MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon,
            TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, MaKhachHang, MaNhanVien, MaCaLamViec
        )
        VALUES (
            @MaDonA, @TaoA, @HenA, @TraA, N'Đã trả hàng',
            N'Đã thanh toán', N'Tiền mặt', @TraA, @KhA, @NvA, @CaA
        );
    END;

    -- Chi tiết Đơn A: luân phiên dịch vụ Áo quần + Là hơi
    IF @D % 3 = 0
    BEGIN
        INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung) VALUES
        (@MaDonA, 'DV_AQ_GS',   3.5 + (@D % 3), 17000),
        (@MaDonA, 'DV_LH_SOMI', 2,              15000);
    END
    ELSE IF @D % 3 = 1
    BEGIN
        INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung) VALUES
        (@MaDonA, 'DV_AQ_GIAT', 2.0, 7000); -- Áp giá sàn 25.000đ
    END
    ELSE
    BEGIN
        INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung) VALUES
        (@MaDonA, 'DV_AQ_NHANH', 3.0, 25000),
        (@MaDonA, 'DV_LH_VEST',  1,   30000);
    END;

    -- Đơn B: Thanh toán Chuyển khoản hoặc Tiền mặt Ca tối (riêng ngày 30 có 1 đơn Chờ trả hàng chưa thanh toán)
    IF @D = 30
    BEGIN
        INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, GhiChu, MaKhachHang, MaNhanVien)
        VALUES (@MaDonB, @TaoB, @HenB, NULL, N'Chờ trả hàng', N'Chưa thanh toán', N'Chăn ga dày hẹn giao tối 30/11', @KhB, @NvB);
    END
    ELSE
    BEGIN
        DECLARE @PtttB NVARCHAR(30) = CASE WHEN @D % 2 = 0 THEN N'Chuyển khoản' ELSE N'Tiền mặt' END;
        INSERT INTO dbo.DONGIATSAY (
            MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon,
            TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, MaKhachHang, MaNhanVien, MaCaLamViec
        )
        VALUES (
            @MaDonB, @TaoB, @HenB, @TraB, N'Đã trả hàng',
            N'Đã thanh toán', @PtttB, @TraB, @KhB, @NvB, @CaB
        );
    END;

    -- Chi tiết Đơn B: Chăn ga hoặc Là hơi đồ công sở
    IF @D % 2 = 0
    BEGIN
        INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung) VALUES
        (@MaDonB, 'DV_CG_GS_DAY', 4.0 + (@D % 2), 25000);
    END
    ELSE
    BEGIN
        INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung) VALUES
        (@MaDonB, 'DV_CG_GS_MONG', 3.5, 20000),
        (@MaDonB, 'DV_LH_QUAN',    2,   25000);
    END;

    -- Bổ sung thêm 6 đơn/ngày (C, D, E, F, G, H) nâng quy mô lên 8 đơn/ngày (240 đơn tháng 11)
    -- giúp doanh thu tháng 11 đạt ~57-58 triệu và lợi nhuận thuần ~50 triệu VNĐ
    DECLARE @MaDonC VARCHAR(20) = 'DG11' + @DStr + 'C';
    DECLARE @MaDonD VARCHAR(20) = 'DG11' + @DStr + 'D';
    DECLARE @MaDonE VARCHAR(20) = 'DG11' + @DStr + 'E';
    DECLARE @MaDonF VARCHAR(20) = 'DG11' + @DStr + 'F';
    DECLARE @MaDonG VARCHAR(20) = 'DG11' + @DStr + 'G';
    DECLARE @MaDonH VARCHAR(20) = 'DG11' + @DStr + 'H';
    DECLARE @MaDonI VARCHAR(20) = 'DG11' + @DStr + 'I';

    DECLARE @CaSang  VARCHAR(20) = 'CLV11' + @DStr + '_S';
    DECLARE @CaChieu VARCHAR(20) = 'CLV11' + @DStr + '_C';
    DECLARE @CaToi   VARCHAR(20) = 'CLV11' + @DStr + '_T';

    INSERT INTO dbo.DONGIATSAY (
        MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon,
        TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, MaKhachHang, MaNhanVien, MaCaLamViec
    ) VALUES
    (@MaDonC, DATEADD(HOUR, 8,  CAST(@NgayD AS DATETIME2(0))), DATEADD(HOUR, 13, CAST(@NgayD AS DATETIME2(0))), DATEADD(HOUR, 11, CAST(@NgayD AS DATETIME2(0))), N'Đã trả hàng', N'Đã thanh toán', N'Tiền mặt',     DATEADD(HOUR, 11, CAST(@NgayD AS DATETIME2(0))), @KhA, 'NV002', @CaSang),
    (@MaDonD, DATEADD(HOUR, 10, CAST(@NgayD AS DATETIME2(0))), DATEADD(HOUR, 16, CAST(@NgayD AS DATETIME2(0))), DATEADD(HOUR, 11, CAST(@NgayD AS DATETIME2(0))), N'Đã trả hàng', N'Đã thanh toán', N'Chuyển khoản', DATEADD(HOUR, 11, CAST(@NgayD AS DATETIME2(0))), @KhB, 'NV002', @CaSang),
    (@MaDonE, DATEADD(HOUR, 13, CAST(@NgayD AS DATETIME2(0))), DATEADD(HOUR, 18, CAST(@NgayD AS DATETIME2(0))), DATEADD(HOUR, 16, CAST(@NgayD AS DATETIME2(0))), N'Đã trả hàng', N'Đã thanh toán', N'Tiền mặt',     DATEADD(HOUR, 16, CAST(@NgayD AS DATETIME2(0))), @KhA, 'NV003', @CaChieu),
    (@MaDonF, DATEADD(HOUR, 15, CAST(@NgayD AS DATETIME2(0))), DATEADD(HOUR, 20, CAST(@NgayD AS DATETIME2(0))), DATEADD(HOUR, 16, CAST(@NgayD AS DATETIME2(0))), N'Đã trả hàng', N'Đã thanh toán', N'Chuyển khoản', DATEADD(HOUR, 16, CAST(@NgayD AS DATETIME2(0))), @KhB, 'NV003', @CaChieu),
    (@MaDonG, DATEADD(HOUR, 18, CAST(@NgayD AS DATETIME2(0))), DATEADD(HOUR, 21, CAST(@NgayD AS DATETIME2(0))), DATEADD(HOUR, 20, CAST(@NgayD AS DATETIME2(0))), N'Đã trả hàng', N'Đã thanh toán', N'Tiền mặt',     DATEADD(HOUR, 20, CAST(@NgayD AS DATETIME2(0))), @KhA, 'NV005', @CaToi),
    (@MaDonH, DATEADD(HOUR, 19, CAST(@NgayD AS DATETIME2(0))), DATEADD(HOUR, 22, CAST(@NgayD AS DATETIME2(0))), DATEADD(HOUR, 21, CAST(@NgayD AS DATETIME2(0))), N'Đã trả hàng', N'Đã thanh toán', N'Chuyển khoản', DATEADD(HOUR, 21, CAST(@NgayD AS DATETIME2(0))), @KhB, 'NV005', @CaToi),
    (@MaDonI, DATEADD(HOUR, 11, CAST(@NgayD AS DATETIME2(0))), DATEADD(HOUR, 15, CAST(@NgayD AS DATETIME2(0))), DATEADD(HOUR, 15, CAST(@NgayD AS DATETIME2(0))), N'Đã trả hàng', N'Đã thanh toán', N'Chuyển khoản', DATEADD(HOUR, 15, CAST(@NgayD AS DATETIME2(0))), @KhA, 'NV003', @CaChieu);

    INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung) VALUES
    (@MaDonC, 'DV_AQ_GS',      8.0 + (@D % 4), 17000),
    (@MaDonC, 'DV_LH_SOMI',    3 + (@D % 3),   15000),
    (@MaDonD, 'DV_CG_GS_DAY',  6.0 + (@D % 3), 25000),
    (@MaDonD, 'DV_AQ_NHANH',   4.0,            25000),
    (@MaDonE, 'DV_CG_NHANH',   5.5 + (@D % 2), 30000),
    (@MaDonE, 'DV_LH_VEST',    2 + (@D % 2),   30000),
    (@MaDonF, 'DV_AQ_GS',      10.0 + (@D % 5),17000),
    (@MaDonF, 'DV_LH_QUAN',    3,              25000),
    (@MaDonG, 'DV_CG_GS_MONG', 7.0 + (@D % 3), 20000),
    (@MaDonG, 'DV_LH_PHONG',   4,              15000),
    (@MaDonH, 'DV_AQ_NHANH',   5.0 + (@D % 3), 25000),
    (@MaDonH, 'DV_CG_SAY',     4.0,            15000),
    (@MaDonH, 'DV_LH_VEST',    2,              30000),
    (@MaDonI, 'DV_CG_NHANH',   5.0,            30000),
    (@MaDonI, 'DV_LH_VEST',    3,              30000);

    SET @D = @D + 1;
END;

-- 9.5. Tạo 16 Lượt Giao nhận tận nơi trong tháng 11/2026 (20.000đ/lượt)
DECLARE @S INT = 2;
WHILE @S <= 30
BEGIN
    DECLARE @SStr VARCHAR(2) = RIGHT('0' + CAST(@S AS VARCHAR(2)), 2);
    DECLARE @MaDonShip VARCHAR(20) = 'DG11' + @SStr + 'B';
    DECLARE @MaYc VARCHAR(20) = 'YC11' + @SStr;
    DECLARE @Shipper VARCHAR(20) = CASE WHEN @S % 4 = 0 THEN 'NV006' ELSE 'NV004' END;
    DECLARE @NgayShip DATETIME2(0) = DATEADD(HOUR, 18, CAST(DATEFROMPARTS(2026, 11, @S) AS DATETIME2(0)));

    INSERT INTO dbo.YEUCAUGIAONHAN (
        MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan,
        ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan, ThoiDiemCapNhat, GhiChu, MaDonGiat, MaNhanVien
    )
    SELECT
        @MaYc,
        N'Giao trả tận nơi',
        ISNULL(kh.DiaChi, N'Phú Hội, TP. Huế'),
        ISNULL(kh.SoDienThoai, '0911223300'),
        @NgayShip,
        20000,
        CASE WHEN dg.TrangThaiThanhToan = N'Đã thanh toán' THEN 0 ELSE dbo.fn_TinhTongThanhToan(@MaDonShip) + 20000 END,
        CASE WHEN @S = 30 THEN N'Chờ giao trả' ELSE N'Giao thành công' END,
        @NgayShip,
        CASE WHEN @S = 30 THEN N'Giao trước 21h' ELSE N'Khách đã nhận đủ đồ' END,
        @MaDonShip,
        @Shipper
    FROM dbo.DONGIATSAY dg
    INNER JOIN dbo.KHACHHANG kh ON dg.MaKhachHang = kh.MaKhachHang
    WHERE dg.MaDonGiat = @MaDonShip;

    SET @S = @S + 2;
END;

-- 9.6. Cập nhật lại SoTienTheoSo & SoTienThucNhan cho 90 Ca làm việc tháng 11
;WITH TienMatCa AS (
    SELECT
        dg.MaCaLamViec,
        ISNULL(SUM(dbo.fn_TinhTongThanhToan(dg.MaDonGiat)), 0) AS TongTienMat
    FROM dbo.DONGIATSAY dg
    WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.PhuongThucThanhToan = N'Tiền mặt'
      AND dg.MaCaLamViec LIKE 'CLV11%'
    GROUP BY dg.MaCaLamViec
)
UPDATE clv
SET clv.SoTienTheoSo = ISNULL(tm.TongTienMat, 0),
    clv.SoTienThucNhan = CASE
        WHEN clv.MaCaLamViec = 'CLV1111_S' AND ISNULL(tm.TongTienMat, 0) >= 10000 THEN ISNULL(tm.TongTienMat, 0) - 10000 -- Thiếu 10k
        WHEN clv.MaCaLamViec = 'CLV1120_C' THEN ISNULL(tm.TongTienMat, 0) + 5000  -- Thừa 5k
        ELSE ISNULL(tm.TongTienMat, 0)
    END
FROM dbo.CALAMVIEC clv
LEFT JOIN TienMatCa tm ON clv.MaCaLamViec = tm.MaCaLamViec
WHERE clv.MaCaLamViec LIKE 'CLV11%';

-- 9.7. Tạo 3 Hồ sơ Sự cố bồi thường trong tháng 11/2026 (đều tuân thủ <= 10x phí dịch vụ)
INSERT INTO dbo.SUCOBOITHUONG (MaSuCo, HangMucHuHong, MoTaNguyenNhan, MucTienBoiThuong, ThoiDiemGhiNhan, TrangThaiXuLy, MaDonGiat) VALUES
('SC1101', N'Áo sơ mi trắng bị lem màu',     N'Giặt lẫn khuy kim loại phai màu nhẹ',    150000, '2026-11-08 15:20:00', N'Đã đền bù', 'DG1108A'),
('SC1102', N'Vỏ gối lụa bị xước chỉ',        N'Vướng khóa kéo chăn trong lồng sấy',     120000, '2026-11-19 17:10:00', N'Đã đền bù', 'DG1119B'),
('SC1103', N'Áo khoác gió rách nhẹ gấu áo',  N'Kẹt cửa lồng giặt khi vắt tốc độ cao',   200000, '2026-11-29 14:30:00', N'Chờ duyệt', 'DG1129A');

PRINT N'==> [07] Đã nạp thành công dữ liệu mẫu chuẩn EVO Laundry (bao gồm toàn bộ tháng 11/2026).';
GO
