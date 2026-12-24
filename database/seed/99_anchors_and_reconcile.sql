-- ============================================================================
-- MODULE 99: BẢN GHI NEO KIỂM THỬ (NGÀY 2026-12-24), ĐỒ TỒN 3 LỚP, KỆ 2HAND
--            VÀ ĐỒNG BỘ TỔNG HỢP ĐIỂM / KÉT CA / TỒN KHO / LƯƠNG T1..T11
-- ============================================================================

-- A. Ca làm việc ngày hiện tại (2026-12-24): Ca Sáng đã chốt, Ca Chiều đang mở
INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, MaCa, MaNhanVien, GioVao, GioRa, TrangThaiCong, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, GhiChu) VALUES
('CLV_HOMNAY_S', '2026-12-24', 'CA_SANG', 'NV002', '2026-12-24 06:58:12', '2026-12-24 12:04:30', N'Đúng giờ', 114500, 114500, '2026-12-24 12:04:30', N'Đã chốt ca', N'Bàn giao ca sáng 24/12 đầy đủ tiền mặt'),
('CLV_HOMNAY_C', '2026-12-24', 'CA_CHIEU', 'NV003', '2026-12-24 12:02:18', NULL, N'Đúng giờ', 75000, NULL, NULL, N'Đang mở', N'Ca chiều 24/12 đang trực tại quầy'),
('CLV_HOMNAY_SH1', '2026-12-24', 'CA_SANG', 'NV004', '2026-12-24 07:03:10', '2026-12-24 12:01:40', N'Đúng giờ', 0, NULL, NULL, N'Không giữ két', NULL),
('CLV_HOMNAY_SH2', '2026-12-24', 'CA_CHIEU', 'NV006', '2026-12-24 12:04:05', NULL, N'Đúng giờ', 0, NULL, NULL, N'Không giữ két', N'Đang đi giao lượt chiều 24/12');
GO

-- B. Đồ tồn quá hạn 6 mốc + 5 đơn quá 1 năm phục vụ Kệ 2hand công khai & Từ thiện
INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec, MaTraCuu, MaIdempotency, MaKhuyenMai, SoTienGiam, DiemSuDung, ViTriKeLuuKho) VALUES
('DG_QH_10N', '2026-12-09 10:15:00', '2026-12-10 17:00:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Khách sinh viên chưa ghé lấy - mốc 10 ngày', 'KH0004', 'NV002', NULL, 'EVOEZM3XCU6PPF', NULL, NULL, 0, 0, N'Kệ A1-03'),
('DG_QH_1TH', '2026-11-10 10:15:00', '2026-11-11 17:00:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Đồ tồn mốc 1 tháng - bắt đầu tính phí lưu kho', 'KH0006', 'NV002', NULL, 'EVOMSKNJ8JX6LP', NULL, NULL, 0, 0, N'Kệ A2-04'),
('DG_QH_3TH', '2026-09-07 10:15:00', '2026-09-08 17:00:00', NULL, N'Chờ trả hàng', N'Đã thanh toán', N'Chuyển khoản', '2026-09-07 11:00:00', N'Khách đã gia hạn lưu kho qua quầy', 'KH0007', 'NV002', NULL, 'EVOGHLVQK38FPN', NULL, NULL, 0, 0, N'Kệ B1-02'),
('DG_QH_5TH', '2026-07-19 10:15:00', '2026-07-20 17:00:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Đồ tồn mốc 5 tháng', 'KH0008', 'NV002', NULL, 'EVORKUBBL8TYCJ', NULL, NULL, 0, 0, N'Kệ B2-05'),
('DG_QH_6TH', '2026-06-11 10:15:00', '2026-06-12 17:00:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Mốc 6 tháng - đã gọi nhắc 2 lần', 'KH0005', 'NV002', NULL, 'EVOEMK5BDTCPEP', NULL, NULL, 0, 0, N'Kệ B3-01'),
('DG_QH_1NAM_SAN1', '2025-11-21 10:15:00', '2025-11-22 17:00:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Quá 1 năm, đủ 3 ngày liên hệ - Sẵn sàng thanh lý', 'KH0009', 'NV002', NULL, 'EVO4DXKQ47YBP8', NULL, NULL, 0, 0, N'Kệ A2-04'),
('DG_QH_1NAM_SAN2', '2025-11-08 10:15:00', '2025-11-09 17:00:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Quá 1 năm, khách xác nhận bỏ đồ - Đang niêm yết Kệ 2hand', 'KH0010', 'NV002', NULL, 'EVO769BRMLXH58', NULL, NULL, 0, 0, N'Kệ C1-01'),
('DG_QH_1NAM_CHUADU', '2025-12-05 10:15:00', '2025-12-06 17:00:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Quá 1 năm nhưng mới liên hệ 1 lần - Bị khóa 3 lớp', 'KH0011', 'NV002', NULL, 'EVOVBTVLT2SDQF', NULL, NULL, 0, 0, N'Kệ C1-04'),
('DG_QH_DATL_01', '2025-09-29 10:15:00', '2025-09-30 17:00:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Đồ tồn 2025 đã bán thanh lý tiền mặt', 'KH0012', 'NV002', NULL, 'EVOX8JUEFHWDYA', NULL, NULL, 0, 0, NULL),
('DG_QH_DATL_02', '2025-10-14 10:15:00', '2025-10-15 17:00:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Đồ tồn 2025 đã bán thanh lý chuyển khoản', 'KH0013', 'NV002', NULL, 'EVOD6MJNET2DNU', NULL, NULL, 0, 0, NULL),
('DG_QH_DATL_03', '2025-10-24 10:15:00', '2025-10-25 17:00:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Đồ tồn 2025 đã chuyển từ thiện', 'KH0014', 'NV002', NULL, 'EVOQ2B9EFV52LA', NULL, NULL, 0, 0, NULL),
('DG_QH_2HAND_02', '2025-10-29 10:15:00', '2025-10-30 17:00:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Lô áo khoác đông quá 1 năm - Đang rao Kệ 2hand', 'KH0018', 'NV002', NULL, 'EVO2HND77KX92P', NULL, NULL, 0, 0, N'Kệ C2-02'),
('DG_QH_2HAND_03', '2025-11-03 10:15:00', '2025-11-04 17:00:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Lô ga gối cotton khách bỏ đồ - Đang rao Kệ 2hand', 'KH0019', 'NV002', NULL, 'EVO2HND88MN34Q', NULL, NULL, 0, 0, N'Kệ C2-03');
GO

-- C. Các đơn ngày hiện tại (2026-12-24) — Neo cho test_verification.sql & e2e_flow.test.js
INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec, MaTraCuu, MaIdempotency, MaKhuyenMai, SoTienGiam, DiemSuDung, ViTriKeLuuKho) VALUES
('DG_TODAY_01', '2026-12-24 07:35:10', '2026-12-24 11:30:00', '2026-12-24 11:15:20', N'Đã trả hàng', N'Đã thanh toán', N'Tiền mặt', '2026-12-24 11:15:20', N'Áo quần thường - khách quen sáng Noel', 'KH0001', 'NV002', 'CLV_HOMNAY_S', 'EVOU9MDGR9F2E6', 'IDEM_DG_TODAY_01', NULL, 0, 0, NULL),
('DG_TODAY_02', '2026-12-24 08:20:45', '2026-12-24 12:00:00', '2026-12-24 11:40:12', N'Đã trả hàng', N'Đã thanh toán', N'Tiền mặt', '2026-12-24 11:40:12', N'Khách vãng lai không SĐT - không tích điểm', 'KH0003', 'NV002', 'CLV_HOMNAY_S', 'EVO9W9S6JCBGXN', 'IDEM_DG_TODAY_02', NULL, 0, 0, NULL),
('DG_TODAY_03', '2026-12-24 09:45:00', '2026-12-24 13:30:00', '2026-12-24 11:50:00', N'Đã trả hàng', N'Đã thanh toán', N'Chuyển khoản', '2026-12-24 11:50:00', N'Áp mã THAPDIEM15 + khách yêu cầu đổi 200 điểm', 'KH0002', 'NV002', 'CLV_HOMNAY_S', 'EVORLE7FAJ3B8L', 'IDEM_DG_TODAY_03', 'KM001', 15000, 200, NULL),
('DG_TODAY_04', '2026-12-24 12:25:18', '2026-12-24 16:00:00', '2026-12-24 15:20:05', N'Đã trả hàng', N'Đã thanh toán', N'Tiền mặt', '2026-12-24 15:20:05', N'Giặt nhanh lấy trong chiều', 'KH0015', 'NV003', 'CLV_HOMNAY_C', 'EVOB8QSLKPBFA4', 'IDEM_DG_TODAY_04', NULL, 0, 0, NULL),
('DG_TODAY_05', '2026-12-24 13:10:00', '2026-12-24 18:00:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Đã cân đủ Kg, chờ khách tới lấy & thanh toán', 'KH0001', 'NV003', NULL, 'EVOE6PJ7MBXHDV', 'IDEM_DG_TODAY_05', NULL, 0, 0, N'Kệ A1-01'),
('DG_TODAY_06', '2026-12-24 14:40:22', '2026-12-24 19:30:00', NULL, N'Tiếp nhận', N'Chưa thanh toán', NULL, NULL, N'Áo quần chờ cân sau giặt; là hơi 2 sơ mi', 'KH0002', 'NV003', NULL, 'EVORQP9PSQP8FX', 'IDEM_DG_TODAY_06', NULL, 0, 0, NULL),
('DG_TODAY_07', '2026-12-24 15:05:11', '2026-12-24 20:00:00', NULL, N'Đang giặt', N'Chưa thanh toán', NULL, NULL, N'Chăn dày 2 lớp đang giặt lồng số 3', 'KH0016', 'NV003', NULL, 'EVO7TFZ55R2WE7', 'IDEM_DG_TODAY_07', NULL, 0, 0, NULL),
('DG_TODAY_08', '2026-12-24 13:50:00', '2026-12-24 18:30:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Giao tận nơi chiều nay thu hộ COD', 'KH0017', 'NV003', NULL, 'EVOVAKFWFMLXV6', 'IDEM_DG_TODAY_08', NULL, 0, 0, NULL),
('DG_COD_HUE_01', '2026-12-24 09:17:00', '2026-12-24 16:20:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Đơn COD chờ nộp quầy 01', 'KH0017', 'NV003', NULL, 'EVOCODHUE00001', NULL, NULL, 0, 0, NULL),
('DG_COD_HUE_02', '2026-12-24 09:44:00', '2026-12-24 17:10:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Đơn COD chờ nộp quầy 02', 'KH0017', 'NV003', NULL, 'EVOCODHUE00002', NULL, NULL, 0, 0, NULL),
('DG_COD_HUE_03', '2026-12-24 10:02:00', '2026-12-24 16:40:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Đơn COD đã nộp quầy', 'KH0017', 'NV003', NULL, 'EVOCODHUE00003', NULL, NULL, 0, 0, NULL),
('DG_POOL_HUE_01', '2026-12-24 10:41:00', '2026-12-25 12:00:00', NULL, N'Chờ trả hàng', N'Chưa thanh toán', NULL, NULL, N'Lượt pool chưa gán shipper', 'KH0017', 'NV003', NULL, 'EVOPOOLHUE0001', NULL, NULL, 0, 0, NULL);
GO

INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) VALUES
('DG_QH_10N', 'DV_AQ_GS', 3.20, 17000, 50000),
('DG_QH_1TH', 'DV_CG_GS_MONG', 2.80, 20000, 50000),
('DG_QH_3TH', 'DV_CG_GS_DAY', 4.50, 25000, 50000),
('DG_QH_5TH', 'DV_AQ_GS', 5.00, 17000, 50000),
('DG_QH_6TH', 'DV_CG_GS_DAY', 3.60, 25000, 50000),
('DG_QH_1NAM_SAN1', 'DV_AQ_GS', 4.00, 17000, 50000),
('DG_QH_1NAM_SAN2', 'DV_CG_GS_DAY', 3.40, 25000, 50000),
('DG_QH_1NAM_CHUADU', 'DV_AQ_GS', 2.50, 17000, 50000),
('DG_QH_DATL_01', 'DV_CG_GS_DAY', 4.20, 25000, 50000),
('DG_QH_DATL_02', 'DV_AQ_GS', 5.50, 17000, 50000),
('DG_QH_DATL_03', 'DV_CG_GS_MONG', 3.00, 20000, 50000),
('DG_QH_2HAND_02', 'DV_AQ_GS', 4.80, 17000, 50000),
('DG_QH_2HAND_03', 'DV_CG_GS_MONG', 3.60, 20000, 50000),
('DG_TODAY_01', 'DV_AQ_GS', 3.50, 17000, 50000),
('DG_TODAY_02', 'DV_AQ_GIAT', 2.20, 7000, 25000),
('DG_TODAY_02', 'DV_LH_SOMI', 2.00, 15000, 0),
('DG_TODAY_03', 'DV_CG_GS_DAY', 4.00, 25000, 50000),
('DG_TODAY_04', 'DV_AQ_NHANH', 3.00, 25000, 60000),
('DG_TODAY_05', 'DV_AQ_GS', 4.20, 17000, 50000),
('DG_TODAY_05', 'DV_LH_VEST', 1.00, 30000, 0),
('DG_TODAY_06', 'DV_AQ_GS', 0.00, 17000, 50000),
('DG_TODAY_06', 'DV_LH_SOMI', 2.00, 15000, 0),
('DG_TODAY_07', 'DV_CG_GS_DAY', 0.00, 25000, 50000),
('DG_TODAY_08', 'DV_AQ_GS', 3.80, 17000, 50000),
('DG_COD_HUE_01', 'DV_AQ_GS', 3.80, 17000, 50000),
('DG_COD_HUE_02', 'DV_AQ_GS', 4.10, 17000, 50000),
('DG_COD_HUE_03', 'DV_AQ_GS', 3.60, 17000, 50000),
('DG_POOL_HUE_01', 'DV_AQ_GS', 3.90, 17000, 50000);
GO

INSERT INTO dbo.YEUCAUGIAONHAN (MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan, ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan, ThoiDiemCapNhat, GhiChu, MaDonGiat, MaNhanVien) VALUES
('GN_TODAY_01', N'Giao trả tận nơi', N'Số 32 Kiệt 150 Nguyễn Huệ, Vĩnh Ninh, TP. Huế', '0968707567', '2026-12-24 18:30:00', 20000, 84600, N'Đang thực hiện', '2026-12-24 16:40:00', N'Gọi trước khi tới cổng', 'DG_TODAY_08', 'NV006'),
('GN_COD_HUE_01', N'Giao trả tận nơi', N'Số 32 Kiệt 150 Nguyễn Huệ, Vĩnh Ninh, TP. Huế', '0968707567', '2026-12-24 16:20:00', 20000, 84600, N'Giao thành công', '2026-12-24 16:24:00', NULL, 'DG_COD_HUE_01', 'NV006'),
('GN_COD_HUE_02', N'Giao trả tận nơi', N'Số 32 Kiệt 150 Nguyễn Huệ, Vĩnh Ninh, TP. Huế', '0968707567', '2026-12-24 17:10:00', 20000, 89700, N'Giao thành công', '2026-12-24 17:16:00', NULL, 'DG_COD_HUE_02', 'NV006'),
('GN_COD_HUE_03', N'Giao trả tận nơi', N'Số 32 Kiệt 150 Nguyễn Huệ, Vĩnh Ninh, TP. Huế', '0968707567', '2026-12-24 16:40:00', 20000, 81200, N'Giao thành công', '2026-12-24 16:45:00', NULL, 'DG_COD_HUE_03', 'NV006'),
('GN_POOL_HUE_01', N'Lấy đồ tận nơi', N'Số 32 Kiệt 150 Nguyễn Huệ, Vĩnh Ninh, TP. Huế', '0968707567', '2026-12-24 16:50:00', 20000, 0, N'Chờ điều phối', '2026-12-24 16:30:00', N'Lượt chưa gán shipper để demo tự nhận', 'DG_POOL_HUE_01', NULL);
GO

INSERT INTO dbo.LICHSUGIAONHAN (MaYeuCauGiaoNhan, TrangThaiTruoc, TrangThaiSau, GhiChu, MaNhanVienThucHien, ThoiDiemCapNhat) VALUES
('GN_TODAY_01', N'Chờ điều phối', N'Đang thực hiện', N'NV006 đã nhận lượt đi giao chiều 24/12', 'NV006', '2026-12-24 16:40:00'),
('GN_COD_HUE_01', N'Đang thực hiện', N'Giao thành công', N'Đã thu đủ 84.600đ COD tiền mặt', 'NV006', '2026-12-24 16:24:00'),
('GN_COD_HUE_02', N'Đang thực hiện', N'Giao thành công', N'Đã thu đủ 89.700đ COD tiền mặt', 'NV006', '2026-12-24 17:16:00'),
('GN_COD_HUE_03', N'Đang thực hiện', N'Giao thành công', N'Đã thu đủ 81.200đ COD tiền mặt', 'NV006', '2026-12-24 16:45:00');
GO

EXEC dbo.sp_QuyTienThuHoVaoCa 'GN_COD_HUE_03', 'CLV_HOMNAY_C', 'NV003', 0;
GO

-- D. Sự cố chờ duyệt ngày 24/12 (anchor SC20261201 cho e2e_flow.test.js)
INSERT INTO dbo.SUCOBOITHUONG (MaSuCo, HangMucHuHong, MoTaNguyenNhan, MucTienBoiThuong, ThoiDiemGhiNhan, TrangThaiXuLy, MaDonGiat) VALUES
('SC20261201', N'Khuy áo khoác bị nứt nhẹ sau khi sấy', N'Khuy nhựa giòn gặp nhiệt, chờ Chủ tiệm duyệt đền bù', 60000, '2026-12-24 11:30:00', N'Chờ duyệt', 'DG_TODAY_01');
GO

-- E. Phiếu nhập kho Chờ duyệt ngày 24/12 (+10 VT001, anchor PN_CHO_DUYET_01)
INSERT INTO dbo.PHIEUNHAPVATTU (MaPhieuNhap, ThoiDiemNhap, TrangThaiDuyet, MaNhaCungCap) VALUES
('PN_CHO_DUYET_01', '2026-12-24 10:15:00', N'Chờ duyệt', 'NCC01');
INSERT INTO dbo.CHITIETPHIEUNHAP (MaVatTu, MaPhieuNhap, SoLuongNhap, DonGiaNhap) VALUES
('VT001', 'PN_CHO_DUYET_01', 10.00, 145000),
('VT002', 'PN_CHO_DUYET_01', 8.00, 135000);
GO

-- F. Bằng chứng liên hệ 3 lớp, Gia hạn lưu kho & Lô Thanh lý Kệ 2hand
INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien) VALUES
('2026-10-12 10:15:00', N'LIEN_HE_QUA_HAN', N'DG_QH_6TH', N'Kênh: Gọi điện | Kết quả: Không nghe máy | Nhắc mốc 4 tháng', 'NV002'),
('2026-12-05 15:30:00', N'LIEN_HE_QUA_HAN', N'DG_QH_6TH', N'Kênh: Zalo | Kết quả: Đã xem chưa phản hồi | Nhắc lần cuối mốc 6 tháng', 'NV003'),
('2026-11-25 09:30:00', N'LIEN_HE_QUA_HAN', N'DG_QH_1NAM_SAN1', N'Kênh: Gọi điện | Kết quả: Thuê bao không liên lạc được | Lần 1', 'NV002'),
('2026-12-03 14:20:00', N'LIEN_HE_QUA_HAN', N'DG_QH_1NAM_SAN1', N'Kênh: SMS | Kết quả: Đã gửi thông báo quá 1 năm | Lần 2', 'NV003'),
('2026-12-12 16:45:00', N'LIEN_HE_QUA_HAN', N'DG_QH_1NAM_SAN1', N'Kênh: Zalo | Kết quả: Không phản hồi sau 3 ngày | Lần 3', 'NV005'),
('2026-12-10 11:05:00', N'LIEN_HE_QUA_HAN', N'DG_QH_1NAM_SAN2', N'Kênh: Gọi điện | Kết quả: Khách xác nhận bỏ đồ | Khách đã chuyển vào TP.HCM không lấy nữa', 'NV002'),
('2026-12-14 09:45:00', N'LIEN_HE_QUA_HAN', N'DG_QH_1NAM_CHUADU', N'Kênh: Gọi điện | Kết quả: Không nghe máy | Mới liên hệ lần 1', 'NV002'),
('2026-10-05 09:10:00', N'LIEN_HE_QUA_HAN', N'DG_QH_DATL_01', N'Kênh: Gọi điện | Kết quả: Không nghe máy | Lần 1', 'NV002'),
('2026-10-12 14:15:00', N'LIEN_HE_QUA_HAN', N'DG_QH_DATL_01', N'Kênh: SMS | Kết quả: Đã gửi thông báo | Lần 2', 'NV003'),
('2026-10-19 16:00:00', N'LIEN_HE_QUA_HAN', N'DG_QH_DATL_01', N'Kênh: Zalo | Kết quả: Không phản hồi | Lần 3', 'NV002'),
('2026-11-02 10:00:00', N'LIEN_HE_QUA_HAN', N'DG_QH_DATL_02', N'Kênh: Gọi điện | Kết quả: Thuê bao khóa máy | Lần 1', 'NV003'),
('2026-11-08 15:20:00', N'LIEN_HE_QUA_HAN', N'DG_QH_DATL_02', N'Kênh: SMS | Kết quả: Đã gửi thông báo | Lần 2', 'NV005'),
('2026-11-15 11:30:00', N'LIEN_HE_QUA_HAN', N'DG_QH_DATL_02', N'Kênh: Zalo | Kết quả: Không phản hồi | Lần 3', 'NV002'),
('2026-11-28 09:40:00', N'LIEN_HE_QUA_HAN', N'DG_QH_DATL_03', N'Kênh: Gọi điện | Kết quả: Khách xác nhận bỏ đồ | Đồng ý tặng từ thiện', 'NV002'),
('2026-11-20 09:20:00', N'LIEN_HE_QUA_HAN', N'DG_QH_2HAND_02', N'Kênh: Gọi điện | Kết quả: Không nghe máy | Lần 1', 'NV002'),
('2026-11-29 14:30:00', N'LIEN_HE_QUA_HAN', N'DG_QH_2HAND_02', N'Kênh: SMS | Kết quả: Không phản hồi | Lần 2', 'NV003'),
('2026-12-08 16:15:00', N'LIEN_HE_QUA_HAN', N'DG_QH_2HAND_02', N'Kênh: Zalo | Kết quả: Không phản hồi | Lần 3', 'NV005'),
('2026-12-04 10:30:00', N'LIEN_HE_QUA_HAN', N'DG_QH_2HAND_03', N'Kênh: Gọi điện | Kết quả: Khách xác nhận bỏ đồ | Khách ra nước ngoài sinh sống', 'NV003'),
('2026-01-02 08:05:00', N'Khởi tạo hệ thống', N'EVO_LAUNDRY', N'Áp dụng bảng giá chuẩn 10/07/2025 và cấu hình 3 ca làm việc', 'NV001');
GO

INSERT INTO dbo.GIAHANLUUKHO (MaGiaHan, MaDonGiat, TuNgay, DenNgay, PhiLuuKho, PhuongThucThanhToan, TrangThaiThanhToan, KenhYeuCau, ThoiDiemTao, MaCaLamViec, MaNhanVien, GhiChu) VALUES
('GH20261001', 'DG_QH_3TH', '2026-10-05', '2026-11-02', 20000, N'Tiền mặt', N'Đã thanh toán', N'Tại quầy', '2026-10-15 09:20:00', 'CLV261015_S', 'NV005', N'Gia hạn 4 tuần - khách đi công tác Đà Nẵng'),
('GH20261101', 'DG_QH_3TH', '2026-11-03', '2026-12-30', 45000, N'Chuyển khoản', N'Đã thanh toán', N'Điện thoại/Zalo', '2026-11-05 15:10:00', NULL, 'NV003', N'Gia hạn tiếp tới cuối tháng 12'),
('GH20261102', 'DG_QH_5TH', '2026-11-01', '2026-12-10', 30000, N'Tiền mặt', N'Đã thanh toán', N'Tại quầy', '2026-11-20 14:35:00', 'CLV261120_C', 'NV002', N'Người nhà tới đóng phí giữ đồ'),
('GH20261201', 'DG_QH_1TH', '2026-12-24', '2027-01-14', 15000, NULL, N'Chờ thanh toán', N'Cổng khách hàng', '2026-12-24 08:40:00', NULL, NULL, N'Khách gửi yêu cầu gia hạn 3 tuần qua Portal'),
('GH20251201', 'DG_QH_1NAM_SAN1', '2026-01-10', '2026-02-10', 25000, N'Chuyển khoản', N'Đã thanh toán', N'Điện thoại/Zalo', '2026-01-12 10:00:00', NULL, 'NV002', N'Kỳ gia hạn cũ đã hết hạn từ tháng 2/2026');
GO

INSERT INTO dbo.THANHLYDOTON (MaThanhLy, MaDonGiat, HinhThucXuLy, MoTaDoTon, GiaThanhLy, PhuongThucThanhToan, MaChuTiem, MaCaLamViec, ThoiDiemXuLy, GhiChu, GiaNiemYet, TieuDeCongKhai, MoTaCongKhai, TinhTrangDo, TrangThaiKe2Hand, ThoiDiemBan) VALUES
('TL20261001', 'DG_QH_DATL_01', N'Bán thanh lý', N'Lô chăn bông + ga giường nội bộ (4.2kg)', 180000, N'Tiền mặt', 'NV001', 'CLV261025_C', '2026-10-25 15:10:00', N'Bán thanh lý tại quầy cho sinh viên Huế', 180000, N'Lô chăn bông & ga giường 1m6', N'Đã giặt sấy sạch thơm, đóng túi hút chân không.', N'Còn mới ~90%', N'Đã bán', '2026-10-25 15:10:00'),
('TL20261101', 'DG_QH_DATL_02', N'Bán thanh lý', N'Lô áo khoác gió + quần áo đông nội bộ (5.5kg)', 240000, N'Chuyển khoản', 'NV001', NULL, '2026-11-22 10:45:00', N'Khách mua sỉ đồ 2hand chuyển khoản QR', 250000, N'Lô áo khoác gió & áo nỉ mùa đông', N'Đã giặt hấp khử khuẩn, nhiều size M-L.', N'Đã giặt sạch', N'Đã bán', '2026-11-22 10:45:00'),
('TL20261201', 'DG_QH_DATL_03', N'Từ thiện', N'Mền mỏng & quần áo thường gửi Mái ấm Đức Sơn (TP. Huế)', 0, NULL, 'NV001', NULL, '2026-12-05 16:00:00', N'Có biên bản bàn giao từ thiện tại Thủy Xuân, TP. Huế', NULL, NULL, NULL, NULL, N'Không bán', NULL),
('TL_KE_HUE_01', 'DG_QH_1NAM_SAN2', N'Bán thanh lý', N'Lô chăn dày quá 1 năm khách xác nhận bỏ', 0, NULL, 'NV001', NULL, '2026-12-18 16:20:00', NULL, 125000, N'Lô chăn dày mùa đông 3.4kg', N'Chăn dày ấm, còn nguyên đường may, nhận trực tiếp tại 42 Lê Lợi TP. Huế.', N'Đã giặt sạch', N'Đang bán', NULL),
('TL_KE_HUE_02', 'DG_QH_2HAND_02', N'Bán thanh lý', N'Lô áo khoác dạ & hoodie quá 1 năm', 0, NULL, 'NV001', NULL, '2026-12-20 14:15:00', NULL, 165000, N'Lô áo khoác dạ & hoodie nữ (4.8kg)', N'Áo khoác giữ ấm mùa mưa Huế, đã sấy khử mùi sạch thơm.', N'Còn mới ~85%', N'Đang bán', NULL),
('TL_KE_HUE_03', 'DG_QH_2HAND_03', N'Bán thanh lý', N'Lô ga gối cotton 1m8 quá 1 năm', 0, NULL, 'NV001', NULL, '2026-12-22 11:00:00', NULL, 110000, N'Lô bộ ga gối cotton mềm mại (3.6kg)', N'Tông màu trung tính, phù hợp phòng trọ/sinh viên Huế.', N'Đã giặt sạch', N'Đang bán', NULL);
GO

-- G. Đặt lịch online đang Chờ xác nhận ngày 2026-12-24
INSERT INTO dbo.DATLICHONLINE (MaDatLich, HoTenKhach, SoDienThoai, DiaChiLayDo, ThoiGianHenLay, NhomDichVuDuKien, GhiChu, TrangThaiDatLich, MaDonGiat, MaNhanVienXuLy, ThoiDiemTao, ThoiDiemCapNhat) VALUES
('DL20261291', N'Hồ Ngọc Bích', '0914728391', N'P804 Chung cư The Manor Crown, Xuân Phú, TP. Huế', '2026-12-24 18:30:00', N'Áo quần + Là hơi sơ mi', N'Gọi trước khi tới sảnh B', N'Chờ xác nhận', NULL, NULL, '2026-12-24 15:20:00', '2026-12-24 15:20:00'),
('DL20261292', N'Nguyễn Đình Quân', '0983519462', N'Số 14 Kiệt 68 Đống Đa, Phú Nhuận, TP. Huế', '2026-12-25 08:30:00', N'Chăn ga dày (2 cái)', N'Sấy thật khô giúp mình nhé', N'Chờ xác nhận', NULL, NULL, '2026-12-24 16:05:00', '2026-12-24 16:05:00'),
('DL20261293', N'Lê Thảo Vy', '0779462813', N'Phòng 305 KTX ĐH Y Dược Huế, Vĩnh Ninh, TP. Huế', '2026-12-25 14:00:00', N'Áo quần sinh viên (~5kg)', N'Nhờ shipper gọi trước 10 phút', N'Chờ xác nhận', NULL, NULL, '2026-12-24 16:45:00', '2026-12-24 16:45:00');
GO

-- H. Cân chỉnh tồn kho mục tiêu cuối kỳ (VT001=8, VT002=3 cảnh báo, VT007=2 cảnh báo)
UPDATE dbo.VATTU SET SoLuongTon = CASE MaVatTu
    WHEN 'VT001' THEN 8.00
    WHEN 'VT002' THEN 3.00
    WHEN 'VT003' THEN 7.00
    WHEN 'VT004' THEN 9.00
    WHEN 'VT005' THEN 5.00
    WHEN 'VT006' THEN 8.00
    WHEN 'VT007' THEN 2.00
    ELSE SoLuongTon
END;
GO

-- I. Đồng bộ DaSuDung thực tế trên KHUYENMAI
UPDATE km
SET km.DaSuDung = ISNULL(cnt.UsedCount, 0)
FROM dbo.KHUYENMAI km
LEFT JOIN (
    SELECT MaKhuyenMai, COUNT(*) AS UsedCount
    FROM dbo.DONGIATSAY
    WHERE MaKhuyenMai IS NOT NULL AND TrangThaiDon <> N'Đã hủy'
    GROUP BY MaKhuyenMai
) cnt ON cnt.MaKhuyenMai = km.MaKhuyenMai;
GO

-- J. Đồng bộ chính xác DiemTichLuy cho khách hàng cá nhân có SĐT (vãng lai luôn = 0)
;WITH DiemTongHop AS (
    SELECT
        dg.MaKhachHang,
        SUM(CAST(FLOOR(dg.TongTienThanhToan / 1000.0) AS INT)) - SUM(dg.DiemSuDung) AS SoDuDiem
    FROM dbo.vw_DonGiatSay_Nguon dg
    WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.TrangThaiDon <> N'Đã hủy'
      AND dg.MaHopDong IS NULL
    GROUP BY dg.MaKhachHang
)
UPDATE kh
SET kh.DiemTichLuy = CASE WHEN ISNULL(d.SoDuDiem, 0) > 0 THEN d.SoDuDiem ELSE 0 END
FROM dbo.KHACHHANG kh
LEFT JOIN DiemTongHop d ON d.MaKhachHang = kh.MaKhachHang
WHERE kh.LoaiKhachHang = N'Cá nhân'
  AND kh.SoDienThoai IS NOT NULL;
GO

-- K. Đồng bộ chính xác SoTienTheoSo & SoTienThucNhan các ca đã chốt/đối soát theo vw_DoiSoatCaLamViec
DISABLE TRIGGER dbo.trg_CaLamViec_BaoVeTrangThai ON dbo.CALAMVIEC;
UPDATE clv
SET clv.SoTienTheoSo = ds.DoanhThuTienMatTinhToan,
    clv.SoTienThucNhan = CASE
        WHEN clv.SoTienThucNhan IS NOT NULL AND clv.SoTienThucNhan < clv.SoTienTheoSo
            THEN CASE WHEN ds.DoanhThuTienMatTinhToan - (clv.SoTienTheoSo - clv.SoTienThucNhan) >= 0
                      THEN ds.DoanhThuTienMatTinhToan - (clv.SoTienTheoSo - clv.SoTienThucNhan)
                      ELSE ds.DoanhThuTienMatTinhToan END
        ELSE ds.DoanhThuTienMatTinhToan
    END
FROM dbo.CALAMVIEC clv
INNER JOIN dbo.vw_DoiSoatCaLamViec ds ON ds.MaCaLamViec = clv.MaCaLamViec
WHERE clv.TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát');
ENABLE TRIGGER dbo.trg_CaLamViec_BaoVeTrangThai ON dbo.CALAMVIEC;
GO

-- L. Đổ tự động phiếu chi trả lương động T01..T11/2026 từ vw_BangLuongThang (để T12 chưa chi trả)
INSERT INTO dbo.CHIPHIVANHANH (
    MaChiPhi, NhomChiPhi, TenKhoanChi, SoTien, NgayChi,
    PhuongThucChi, SoChungTu, GhiChu, MaNhanVienGhiNhan, ThoiDiemTao
)
SELECT
    CONCAT('CPL_', REPLACE(bl.ThangNam, '-', ''), '_', bl.MaNhanVien),
    N'Lương nhân viên',
    CONCAT(N'Chi lương tháng ', RIGHT(bl.ThangNam, 2), N'/', LEFT(bl.ThangNam, 4), N' - ', bl.HoTen, N' (', bl.MaNhanVien, N')'),
    bl.TongThucLinh,
    EOMONTH(CAST(CONCAT(bl.ThangNam, '-01') AS DATE)),
    N'Chuyển khoản',
    bl.MaChungTuLuongDuKien,
    CONCAT(N'Lương tính động (', bl.SoCaLam, N' ca, HH: ', FORMAT(bl.TienHoaHong, 'N0'), N'đ, Khấu trừ két: ', FORMAT(bl.KhauTruChenhLechKet, 'N0'), N'đ)'),
    'NV001',
    DATEADD(HOUR, 17, CAST(EOMONTH(CAST(CONCAT(bl.ThangNam, '-01') AS DATE)) AS DATETIME2(0)))
FROM dbo.vw_BangLuongThang bl
WHERE bl.ThangNam BETWEEN '2026-01' AND '2026-11'
  AND bl.TongThucLinh > 0;
GO
