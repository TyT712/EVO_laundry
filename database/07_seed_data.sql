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
('NCC01', N'Đại lý Hóa phẩm Giặt là Minh Tâm', '0912345678', N'120 Giải Phóng, Hà Nội', N'Chuyên nước giặt, nước xả, tẩy'),
('NCC02', N'Xưởng Bao bì Nhựa Thành Công',     '0987654321', N'45 Tân Mai, Hà Nội',     N'Chuyên túi nilon, màng PE cỡ lớn');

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
('KH0001', N'Phạm Minh Tuấn',    '0988111222', N'Số 18 Ngõ 42 Tạ Quang Bửu', N'Khách quen sinh viên'),
('KH0002', N'Hoàng Thu Trang',   '0977333444', N'P502 Chung cư Mini Trần Đại Nghĩa', N'Hay đặt lấy giao tận nơi'),
('KH0003', N'Khách vãng lai #1', NULL,         NULL, N'Khách gửi tại quầy không dùng SĐT'),
('KH0004', N'Lê Hoàng Nam',      '0966555666', N'KTX Bách Khoa B9', N'Đồ tồn quá hạn 15 ngày'),
('KH0005', N'Vũ Thị Mai',        '0955777888', N'88 Lê Thanh Nghị', N'Đồ tồn quá hạn hơn 1 năm');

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
VALUES ('YC0001', N'Lấy đồ tận nơi', N'P502 Chung cư Mini Trần Đại Nghĩa', '0977333444', DATEADD(HOUR, -2, SYSDATETIME()), 20000, 0, N'Đã lấy đồ', 'DG0002', 'NV004');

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

PRINT N'==> [07] Đã nạp thành công dữ liệu mẫu chuẩn EVO Laundry.';
GO
