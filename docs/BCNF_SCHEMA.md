# EVO Laundry — Schema V006 và giới hạn chuẩn hóa

Schema vật lý có **42 bảng ứng dụng = 39 sau V005 + NHOMDICHVU, DONGIATB2B, CHITIETBANGKEB2B**. Danh sách đối chiếu metadata clone nâng cấp V006; không tính bảng công cụ SSMS `sysdiagrams`. Chỉ liệt kê cột vật lý.

01 và V001–V005 là bootstrap lịch sử; V006 xác lập schema cuối. Khởi tạo mới chạy 01 → V001…V006 → 02…06 → seed. Runner bỏ qua migration đã ghi trong LICHSUMIGRATION trước khi gửi SQL.

## Đủ 42 bảng và cột vật lý

1. `APDUNGKHUYENMAI (MaDonGiat, MaKhuyenMai, SoTienGiam, ThoiDiemApDung, MaNhanVien)`
2. `BANGGIAB2B (MaHopDong, MaDichVu, DonGiaHopDong, MucGiaToiThieuHopDong, NgayHieuLuc)`
3. `BANGKECONGNOB2B (MaBangKe, MaHopDong, TuNgay, DenNgay, SoDonTrongKy, TongTienDichVu, TongPhiGiaoNhan, TongPhaiThu, HanThanhToan, ThoiDiemChot, MaNhanVienChot, GhiChu)`
4. `BANGLUONGTHANG (MaBangLuong, ThangNam, MaNhanVien, SoCaLam, SoLuotShipHoanThanh, LuongCoBan, LuongTheoCa, TienHoaHong, ThuongKhac, KhauTruChenhLechKet, KhauTruKhac, TrangThaiDuyet, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaNhanVienLap, ThoiDiemCapNhat)`
5. `CA (MaCa, TenCa, GioBatDau, GioKetThuc)`
6. `CALAMVIEC (MaCaLamViec, NgayLamViec, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, MaNhanVien, MaCa)`
7. `CAUHINHLUONG (MaNhanVien, LuongCoBan, DonGiaMoiCa, TyLeHoaHongDon, HoaHongMoiLuotShip, NgayHieuLuc, GhiChu)`
8. `CHAMCONGCA (MaChamCong, MaNhanVien, MaCa, NgayLamViec, GioVao, GioRa, TrangThaiCong, GhiChu)`
9. `CHIPHIVANHANH (MaChiPhi, NhomChiPhi, TenKhoanChi, SoTien, NgayChi, PhuongThucChi, SoChungTu, GhiChu, MaNhanVienGhiNhan, ThoiDiemTao)`
10. `CHITIETBANGKEB2B (MaDonGiat, MaBangKe)`
11. `CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung)`
12. `CHITIETPHIEUNHAP (MaVatTu, MaPhieuNhap, SoLuongNhap, DonGiaNhap)`
13. `DANGKYGOIGIAT (MaDangKyGoi, MaKhachHang, MaGoi, NgayBatDau, NgayHetHan, SoKgBanDau, SoKgConLai, GiaMuaThucTe, PhuongThucThanhToan, TrangThai, MaCaLamViec, MaNhanVien, ThoiDiemDangKy)`
14. `DANHGIADICHVU (MaDanhGia, MaDonGiat, MaKhachHang, SoSao, TheNhanXet, NhanXet, ThoiDiemDanhGia)`
15. `DATLICHONLINE (MaDatLich, HoTenKhach, SoDienThoai, DiaChiLayDo, ThoiGianHenLay, NhomDichVuDuKien, GhiChu, TrangThaiDatLich, MaDonGiat, MaNhanVienXuLy, ThoiDiemTao, ThoiDiemCapNhat)`
16. `DICHVU (MaDichVu, NhomDichVu, TenDichVu, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung)`
17. `DONBANTHANHLY (MaDonTL, MaSanPhamTL, SoTienThu, PhuongThucThanhToan, ThoiDiemBan, MaKhachMua, TenKhachMua, SoTienBuPhiGiatCu, MaCaLamViec, MaNhanVienBan, GhiChu)`
18. `DONGIATB2B (MaDonGiat, MaHopDong)`
19. `DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec, MaTraCuu)`
20. `DOTXULYDOTON (MaDotXuLy, NgayLap, MaNhanVienLap, MaChuTiemDuyet, ThoiDiemDuyet, TrangThaiDuyet, GhiChu)`
21. `GIAHANLUUKHO (MaGiaHan, MaDonGiat, TuNgay, DenNgay, PhiLuuKho, PhuongThucThanhToan, TrangThaiThanhToan, KenhYeuCau, ThoiDiemTao, MaCaLamViec, MaNhanVien, GhiChu)`
22. `GIAODICHVI (MaGiaoDich, MaKhachHang, LoaiGiaoDich, SoTien, SoDiemThayDoi, SoDuSauGiaoDich, PhuongThucThanhToan, MaDonGiat, MaCaLamViec, MaNhanVien, ThoiDiem, GhiChu)`
23. `GOIDICHVU (MaGoi, TenGoi, MoTa, SoKgDinhMuc, SoNgayHieuLuc, GiaBan, TrangThaiApDung)`
24. `HOPDONGB2B (MaHopDong, MaKhachHang, SoHopDong, TenDonVi, LoaiDoiTac, NguoiDaiDien, SoDienThoaiLienHe, ChuKyDoiSoat, NgayChotSo, HanMucCongNo, NgayBatDau, NgayKetThuc, TrangThaiHopDong, GhiChu, ThoiDiemTao)`
25. `KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi, GhiChu, LoaiKhachHang, MaSoThue, Email)`
26. `KHUYENMAI (MaKhuyenMai, MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa, DonToiThieu, GioBatDauApDung, GioKetThucApDung, NgayBatDau, NgayKetThuc, GioiHanLuot, DaSuDung, TrangThai)`
27. `LICHSULIENHEQUAHAN (MaLienHe, MaDonGiat, LanThu, KenhLienHe, ThoiDiemLienHe, KetQuaLienHe, GhiChu, DuongDanBangChung, MaNhanVien)`
28. `LICHSUMIGRATION (PhienBan, TenFile, ThoiDiemApDung)`
29. `NHACUNGCAP (MaNhaCungCap, TenNhaCungCap, SoDienThoai, DiaChi, GhiChu)`
30. `NHANVIEN (MaNhanVien, HoTen, SoDienThoai, SoCCCD, TenDangNhap, MatKhau, VaiTro, TrangThaiLamViec)`
31. `NHATKYTHAOTAC (MaNhatKy, ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)`
32. `NHOMDICHVU (NhomDichVu, DonViTinh)`
33. `PHIEUNHAPVATTU (MaPhieuNhap, ThoiDiemNhap, TrangThaiDuyet, MaNhaCungCap)`
34. `SANPHAMTHANHLY (MaSanPhamTL, MaDotXuLy, MaDonGiat, HinhThucXuLy, TenMoTaMonDo, PhanLoaiDo, HinhAnhUrl, GiaNiemYetTL, KhoiLuongKg, TrangThaiBan, DonViNhanTuThien, ThoiDiemCapNhat)`
35. `SUCOBOITHUONG (MaSuCo, HangMucHuHong, MoTaNguyenNhan, MucTienBoiThuong, ThoiDiemGhiNhan, TrangThaiXuLy, MaDonGiat)`
36. `SUDUNGGOIGIAT (MaSuDungGoi, MaDangKyGoi, MaDonGiat, SoKgKhauTru, SoTienGiamTuGoi, ThoiDiemKhauTru, MaNhanVien)`
37. `SUDUNGVATTU (MaLanSuDung, SoLuongXuatDung, ThoiDiemCapNhat, MaVatTu, MaNhanVien)`
38. `TAIKHOANTHANHVIEN (MaKhachHang, DiemTichLuy, SoDuVi, NgayCapNhat)`
39. `THANHTOANBANGKEB2B (MaThanhToanBK, MaBangKe, SoTienThanhToan, PhuongThucThanhToan, MaCaLamViec, MaNhanVienThu, ThoiDiemThu, GhiChu)`
40. `VATTU (MaVatTu, TenVatTu, DonViTinh, SoLuongTon, MucTonToiThieu)`
41. `YEUCAUGIAONHAN (MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan, ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan, ThoiDiemCapNhat, GhiChu, MaDonGiat, MaNhanVien)`
42. `YEUCAULAPDON_IDEMPOTENCY (MaDonGiat, MaNhanVien, HashYeuCau, ThoiDiemTao)`

## Snapshot và giới hạn chuẩn hóa

V006 tách phụ thuộc `NhomDichVu → DonViTinh` và quan hệ đơn/hợp đồng/bảng kê, chuyển trường tính lại sang Views. Không khẳng định mọi bảng đạt BCNF: `GIAODICHVI` còn phụ thuộc chủ sở hữu có điều kiện khi `MaDonGiat` khác NULL (đơn xác định khách hàng). Snapshot chứng từ và số dư sau giao dịch có ngữ nghĩa lịch sử riêng; cần nêu giả định phụ thuộc hàm khi bảo vệ.

`CHITIETDONGIAT.DonGiaApDung/MucGiaToiThieuApDung` là snapshot lúc lập đơn. Dòng Kg có lượng > 0 tính `MAX(ROUND(SoLuong * DonGiaApDung, 0), MucGiaToiThieuApDung)`; chưa cân tính 0. Đổi giá hiện hành không đổi snapshot cũ. Backfill V006 chỉ dùng giá sàn hợp đồng/dịch vụ hiện có; không thể khôi phục lịch sử giá sàn B2B đã mất.

Preflight V006 từ chối dữ liệu không nhất quán trước chuyển đổi: ngày/ca chấm công; khách/hợp đồng/bảng kê B2B; tổng thu so với sổ thanh toán; kỳ kế toán so với ngày chi; số tuần lưu kho; hạng so với điểm; thực lĩnh so với thành phần lương. Đối soát trước khi chạy lại, không tự ghi đè sai lệch.

## Mô hình đọc

Chỉ tiêu dẫn xuất chỉ đọc qua Views; Functions cung cấp công thức. Tổng chốt bảng kê, thành phần lương, phí lưu kho thỏa thuận và số tiền theo sổ chốt ca vẫn là dữ liệu chứng từ/snapshot được lưu theo schema.

| View | Trường ghép hoặc tính lại |
| --- | --- |
| `vw_DichVu` | DonViTinh từ NHOMDICHVU |
| `vw_DonGiatSay_Nguon` | MaHopDong, MaBangKe từ hai bảng quan hệ B2B |
| `vw_TaiKhoanThanhVien` | HangThanhVien: Vàng từ 150 điểm, Bạc từ 50, còn lại Đồng |
| `vw_GiaHanLuuKho` | SoTuanTinhPhi = CEILING(DATEDIFF(DAY, TuNgay, DenNgay) / 7.0) |
| `vw_DonBanThanhLy` | SoTienDoanhThuPhu = SoTienThu - SoTienBuPhiGiatCu |
| `vw_ChiPhiVanHanh` | KyKeToan từ tháng NgayChi |
| `vw_BangLuongThang` | TongThucLinh = MAX(0, LuongCoBan + LuongTheoCa + TienHoaHong + ThuongKhac - KhauTruChenhLechKet - KhauTruKhac) |
| `vw_BangKeCongNoB2B` | DaThanhToan tổng từ THANHTOANBANGKEB2B; trạng thái theo tổng thu/phải thu; phương thức/ca lần thu cuối; thời điểm thanh toán chỉ khi thu đủ |
| `vw_ChamCongCa` | MaCaLamViec ghép theo nhân viên/ngày/ca; SoPhutDiTre từ giờ vào và giờ bắt đầu ca |

Chủ tiệm có SELECT trên schema dbo. Quầy đọc các view nghiệp vụ dịch vụ, đơn giặt, thành viên, lưu kho, thanh lý và bảng kê B2B; không đọc view nguồn chấm công mới, chi phí/lương. Shipper không đọc chín view nguồn mới, tiếp tục dùng các quyền view hiện hành. 06 khai báo SELECT riêng vì quyền bảng nguồn không tự cấp SELECT lên view.

