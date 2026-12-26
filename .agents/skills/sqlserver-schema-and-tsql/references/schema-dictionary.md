# Từ Điển Lược Đồ Quan Hệ EVO Laundry (29 Bảng · 255 Cột · 42 FK — 100% BCNF)

Lược đồ hiện hành gồm **29 bảng · 255 cột · 42 khóa ngoại · 73 CHECK · 8 UNIQUE · 8 Filtered Index (30 Non-PK Index) · 7 Functions · 21 Views · 15 Triggers · 59 Stored Procedures · 3 Database Roles**.

- **7 Functions:** `fn_PhanLoaiMocQuaHan`, `fn_TinhPhiLuuKho`, `fn_TinhTienDonGiat_ITVF`, `fn_TinhTongPhiGiaoNhan`, `fn_TinhTongTienDichVu`, `fn_TinhTongThanhToan`, `fn_TinhThanhTienDong`
- **21 Views:** `vw_BangKeCongNoB2B`, `vw_BangLuongThang`, `vw_BaoCaoPnLThang`, `vw_BaoCaoTaiChinhTheoNgay`, `vw_CanhBaoDoTonQuaHan`, `vw_CanhBaoTonKhoVatTu`, `vw_ChamCongCa`, `vw_ChiPhiVanHanh`, `vw_ChiTietDonGiat_ThanhTien`, `vw_DanhGiaDichVu`, `vw_DichVu`, `vw_DoiSoatCaLamViec`, `vw_DonGiatQuaHan_3Lop`, `vw_DonGiatSay_Nguon`, `vw_DonGiatSay_TongHop`, `vw_GiaHanLuuKho`, `vw_HopDongB2B_CongNo`, `vw_Ke2HandCongKhai`, `vw_LichGiaoNhanShipper`, `vw_LichSuGiaoNhan`, `vw_LuotGiaoNhanChoNhan`
- **15 Triggers:** `trg_BangKeB2B_BaoVeHopDong`, `trg_CaLamViec_BaoVeTrangThai`, `trg_ChiTietBangKeB2B_ToanVen`, `trg_ChiTietDonGiat_BaoVeGiaLichSu`, `trg_ChiTietPhieuNhap_BaoVePhieuDaXuLy`, `trg_DichVu_BaoVeNhomLichSu`, `trg_DonGiatB2B_ToanVen`, `trg_DonGiat_ToanVenNghiepVu`, `trg_DonGiatSay_NhatKyThaoTac`, `trg_HopDongB2B_BaoVeKhachHang`, `trg_PhieuNhap_CapNhatTonKho`, `trg_SuCoBoiThuong_GioiHan10Lan`, `trg_SuDungVatTu_KhauTruTonKho`, `trg_ThanhLyDoTon_KiemTraDieuKien3Lop`, `trg_YeuCauGiaoNhan_Timeline`
- **3 Database Roles:** `Role_ChuTiem`, `Role_NhanVienQuay`, `Role_NhanVienGiaoHang`

---

## Cụm 1. Danh mục Dịch vụ, Nhân sự, Ca làm việc & Nhật ký (6 bảng)

### 1. `NHOMDICHVU` (2 cột)
- `NhomDichVu` `NVARCHAR(30)` — PK, NOT NULL
- `DonViTinh` `NVARCHAR(20)` — NOT NULL
- *CHECK (1):* `CK_NHOMDICHVU_DonViTinh`

### 2. `DICHVU` (7 cột)
- `MaDichVu` `VARCHAR(20)` — PK, NOT NULL
- `NhomDichVu` `NVARCHAR(30)` — FK -> NHOMDICHVU(NhomDichVu), NOT NULL
- `TenDichVu` `NVARCHAR(100)` — NOT NULL
- `DonGiaNiemYet` `DECIMAL(12,0)` — NOT NULL
- `MucGiaToiThieu` `DECIMAL(12,0)` — NOT NULL, DEFAULT ((0))
- `NgayHieuLuc` `DATE` — NOT NULL, DEFAULT (CONVERT([date],sysdatetime()))
- `TrangThaiApDung` `NVARCHAR(30)` — NOT NULL, DEFAULT (N'Đang áp dụng')
- *CHECK (3):* `CK_DICHVU_DonGia`, `CK_DICHVU_GiaSan`, `CK_DICHVU_TrangThai`

### 3. `NHANVIEN` (12 cột)
- `MaNhanVien` `VARCHAR(20)` — PK, NOT NULL
- `HoTen` `NVARCHAR(100)` — NOT NULL
- `SoDienThoai` `VARCHAR(15)` — NOT NULL
- `SoCCCD` `VARCHAR(20)` — NOT NULL
- `TenDangNhap` `VARCHAR(50)` — NOT NULL
- `MatKhau` `VARCHAR(255)` — NOT NULL
- `VaiTro` `NVARCHAR(30)` — NOT NULL
- `TrangThaiLamViec` `NVARCHAR(30)` — NOT NULL, DEFAULT (N'Đang làm việc')
- `LuongCoBan` `DECIMAL(14,0)` — NOT NULL, DEFAULT ((0))
- `DonGiaMoiCa` `DECIMAL(12,0)` — NOT NULL, DEFAULT ((0))
- `TyLeHoaHongDon` `DECIMAL(5,2)` — NOT NULL, DEFAULT ((0))
- `HoaHongMoiLuotShip` `DECIMAL(12,0)` — NOT NULL, DEFAULT ((0))
- *CHECK (3):* `CK_NHANVIEN_CauHinhLuong`, `CK_NHANVIEN_TrangThai`, `CK_NHANVIEN_VaiTro`

### 4. `CA` (4 cột)
- `MaCa` `VARCHAR(10)` — PK, NOT NULL
- `TenCa` `NVARCHAR(50)` — NOT NULL
- `GioBatDau` `TIME` — NOT NULL
- `GioKetThuc` `TIME` — NOT NULL
- *CHECK (1):* `CK_CA_KhungGio`

### 5. `CALAMVIEC` (12 cột)
- `MaCaLamViec` `VARCHAR(20)` — PK, NOT NULL
- `NgayLamViec` `DATE` — NOT NULL
- `MaCa` `VARCHAR(10)` — FK -> CA(MaCa), NOT NULL
- `MaNhanVien` `VARCHAR(20)` — FK -> NHANVIEN(MaNhanVien), NOT NULL
- `GioVao` `DATETIME2(0)` — NULL
- `GioRa` `DATETIME2(0)` — NULL
- `TrangThaiCong` `NVARCHAR(30)` — NOT NULL, DEFAULT (N'Đúng giờ')
- `SoTienTheoSo` `DECIMAL(14,0)` — NOT NULL, DEFAULT ((0))
- `SoTienThucNhan` `DECIMAL(14,0)` — NULL
- `ThoiGianBanGiao` `DATETIME2(0)` — NULL
- `TrangThaiChotCa` `NVARCHAR(30)` — NOT NULL, DEFAULT (N'Đang mở')
- `GhiChu` `NVARCHAR(300)` — NULL
- *CHECK (5):* `CK_CALAMVIEC_GioVaoRa`, `CK_CALAMVIEC_KhongGiuKet`, `CK_CALAMVIEC_SoTien`, `CK_CALAMVIEC_TrangThaiCong`, `CK_CALAMVIEC_TrangThaiChotCa`

### 6. `NHATKYTHAOTAC` (6 cột)
- `MaNhatKy` `BIGINT` — PK, NOT NULL
- `ThoiDiemThaoTac` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- `HanhDong` `NVARCHAR(100)` — NOT NULL
- `DoiTuongTacDong` `NVARCHAR(100)` — NOT NULL
- `ChiTietThayDoi` `NVARCHAR(1000)` — NULL
- `MaNhanVien` `VARCHAR(20)` — FK -> NHANVIEN(MaNhanVien), NOT NULL

## Cụm 2. Khách hàng, Sổ địa chỉ, Khuyến mãi & Đơn giặt POS (5 bảng)

### 7. `KHACHHANG` (9 cột)
- `MaKhachHang` `VARCHAR(20)` — PK, NOT NULL
- `HoTen` `NVARCHAR(100)` — NOT NULL
- `SoDienThoai` `VARCHAR(15)` — NULL
- `DiaChi` `NVARCHAR(255)` — NULL
- `GhiChu` `NVARCHAR(255)` — NULL
- `LoaiKhachHang` `NVARCHAR(20)` — NOT NULL, DEFAULT (N'Cá nhân')
- `MaSoThue` `VARCHAR(20)` — NULL
- `Email` `VARCHAR(120)` — NULL
- `DiemTichLuy` `INT` — NOT NULL, DEFAULT ((0))
- *CHECK (4):* `CK_KHACHHANG_Diem`, `CK_KHACHHANG_HoTen`, `CK_KHACHHANG_Loai`, `CK_KHACHHANG_VangLaiKhongDiem`

### 8. `SODIACHIKHACHHANG` (7 cột)
- `MaDiaChi` `VARCHAR(20)` — PK, NOT NULL
- `MaKhachHang` `VARCHAR(20)` — FK -> KHACHHANG(MaKhachHang), NOT NULL
- `NhanDiaChi` `NVARCHAR(50)` — NOT NULL
- `DiaChiChiTiet` `NVARCHAR(255)` — NOT NULL
- `GhiChuDiaChi` `NVARCHAR(255)` — NULL
- `LaMacDinh` `BIT` — NOT NULL, DEFAULT ((0))
- `NgayTao` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())

### 9. `KHUYENMAI` (14 cột)
- `MaKhuyenMai` `VARCHAR(20)` — PK, NOT NULL
- `MaCode` `VARCHAR(30)` — NOT NULL
- `TenChuongTrinh` `NVARCHAR(150)` — NOT NULL
- `LoaiGiam` `NVARCHAR(20)` — NOT NULL
- `GiaTriGiam` `DECIMAL(12,0)` — NOT NULL
- `GiamToiDa` `DECIMAL(12,0)` — NULL
- `DonToiThieu` `DECIMAL(12,0)` — NOT NULL, DEFAULT ((0))
- `GioBatDauApDung` `TIME` — NULL
- `GioKetThucApDung` `TIME` — NULL
- `NgayBatDau` `DATE` — NOT NULL
- `NgayKetThuc` `DATE` — NOT NULL
- `GioiHanLuot` `INT` — NULL
- `DaSuDung` `INT` — NOT NULL, DEFAULT ((0))
- `TrangThai` `NVARCHAR(30)` — NOT NULL, DEFAULT (N'Đang áp dụng')
- *CHECK (5):* `CK_KHUYENMAI_GiaTri`, `CK_KHUYENMAI_LoaiGiam`, `CK_KHUYENMAI_Luot`, `CK_KHUYENMAI_NgayGio`, `CK_KHUYENMAI_TrangThai`

### 10. `DONGIATSAY` (18 cột)
- `ViTriKeLuuKho` `NVARCHAR(30)` — NULL
- `MaDonGiat` `VARCHAR(20)` — PK, NOT NULL
- `ThoiDiemTao` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- `ThoiGianHenTra` `DATETIME2(0)` — NOT NULL
- `ThoiDiemTraDo` `DATETIME2(0)` — NULL
- `TrangThaiDon` `NVARCHAR(30)` — NOT NULL, DEFAULT (N'Tiếp nhận')
- `TrangThaiThanhToan` `NVARCHAR(30)` — NOT NULL, DEFAULT (N'Chưa thanh toán')
- `PhuongThucThanhToan` `NVARCHAR(30)` — NULL
- `ThoiDiemThanhToan` `DATETIME2(0)` — NULL
- `GhiChu` `NVARCHAR(500)` — NULL
- `MaKhachHang` `VARCHAR(20)` — FK -> KHACHHANG(MaKhachHang), NOT NULL
- `MaNhanVien` `VARCHAR(20)` — FK -> NHANVIEN(MaNhanVien), NOT NULL
- `MaCaLamViec` `VARCHAR(20)` — FK -> CALAMVIEC(MaCaLamViec), NULL
- `MaTraCuu` `VARCHAR(32)` — NULL
- `MaIdempotency` `VARCHAR(64)` — NULL
- `MaKhuyenMai` `VARCHAR(20)` — FK -> KHUYENMAI(MaKhuyenMai), NULL
- `SoTienGiam` `DECIMAL(12,0)` — NOT NULL, DEFAULT ((0))
- `DiemSuDung` `INT` — NOT NULL, DEFAULT ((0))
- *CHECK (6):* `CK_DONGIATSAY_DiemSuDung`, `CK_DONGIATSAY_KhuyenMai`, `CK_DONGIATSAY_PhuongThucTT`, `CK_DONGIATSAY_ThoiGianHen`, `CK_DONGIATSAY_TrangThaiDon`, `CK_DONGIATSAY_TrangThaiTT`

### 11. `CHITIETDONGIAT` (5 cột)
- `MaDonGiat` `VARCHAR(20)` — PK, FK -> DONGIATSAY(MaDonGiat), NOT NULL
- `MaDichVu` `VARCHAR(20)` — PK, FK -> DICHVU(MaDichVu), NOT NULL
- `SoLuong` `DECIMAL(10,2)` — NOT NULL, DEFAULT ((0))
- `DonGiaApDung` `DECIMAL(12,0)` — NOT NULL
- `MucGiaToiThieuApDung` `DECIMAL(12,0)` — NOT NULL, DEFAULT ((0))
- *CHECK (3):* `CK_CTDG_DonGia`, `CK_CTDG_GiaSan`, `CK_CTDG_SoLuong`

## Cụm 3. Giao nhận 2 chiều & Timeline Shipper (2 bảng)

### 12. `YEUCAUGIAONHAN` (20 cột)
- `SoTuiNhan` `INT` — NULL
- `GhiChuBanGiao` `NVARCHAR(255)` — NULL
- `LyDoThatBai` `NVARCHAR(255)` — NULL
- `ThoiGianHenLaiDeXuat` `DATETIME2(0)` — NULL
- `ThoiDiemLayDo` `DATETIME2(0)` — NULL
- `ThoiDiemBanGiaoQuay` `DATETIME2(0)` — NULL
- `MaCaThuHoiCOD` `VARCHAR(20)` — FK -> CALAMVIEC(MaCaLamViec), NULL
- `ThoiDiemThuHoiCOD` `DATETIME2(0)` — NULL
- `MaYeuCauGiaoNhan` `VARCHAR(20)` — PK, NOT NULL
- `LoaiLuot` `NVARCHAR(30)` — NOT NULL
- `DiaChiLayGiao` `NVARCHAR(255)` — NOT NULL
- `SoDienThoaiNhan` `VARCHAR(15)` — NOT NULL
- `ThoiGianHen` `DATETIME2(0)` — NOT NULL
- `PhiGiaoNhan` `DECIMAL(12,0)` — NOT NULL, DEFAULT ((20000))
- `SoTienThuHo` `DECIMAL(14,0)` — NOT NULL, DEFAULT ((0))
- `TrangThaiGiaoNhan` `NVARCHAR(40)` — NOT NULL, DEFAULT (N'Chờ điều phối')
- `ThoiDiemCapNhat` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- `GhiChu` `NVARCHAR(255)` — NULL
- `MaDonGiat` `VARCHAR(20)` — FK -> DONGIATSAY(MaDonGiat), NOT NULL
- `MaNhanVien` `VARCHAR(20)` — FK -> NHANVIEN(MaNhanVien), NULL
- *CHECK (8):* `CK__YEUCAUGIA__SoTui__1CBC4616`, `CK_YCGN_CODChiGiaoTra`, `CK_YCGN_DaLay`, `CK_YCGN_LoaiLuot`, `CK_YCGN_MocCOD`, `CK_YCGN_Tien`, `CK_YCGN_ThatBai`, `CK_YCGN_TrangThai`

### 13. `LICHSUGIAONHAN` (9 cột)
- `MaLichSuGiaoNhan` `BIGINT` — PK, NOT NULL
- `MaYeuCauGiaoNhan` `VARCHAR(20)` — FK -> YEUCAUGIAONHAN(MaYeuCauGiaoNhan), NOT NULL
- `TrangThaiTruoc` `NVARCHAR(40)` — NULL
- `TrangThaiSau` `NVARCHAR(40)` — NOT NULL
- `LyDo` `NVARCHAR(255)` — NULL
- `ThoiGianHenLaiDeXuat` `DATETIME2(0)` — NULL
- `GhiChu` `NVARCHAR(255)` — NULL
- `MaNhanVienThucHien` `VARCHAR(20)` — FK -> NHANVIEN(MaNhanVien), NOT NULL
- `ThoiDiemCapNhat` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- *CHECK (1):* `CK_LSGN_LyDo`

## Cụm 4. Kho vật tư, Nhà cung cấp & Sự cố bồi thường (6 bảng)

### 14. `NHACUNGCAP` (5 cột)
- `MaNhaCungCap` `VARCHAR(20)` — PK, NOT NULL
- `TenNhaCungCap` `NVARCHAR(150)` — NOT NULL
- `SoDienThoai` `VARCHAR(15)` — NOT NULL
- `DiaChi` `NVARCHAR(255)` — NULL
- `GhiChu` `NVARCHAR(255)` — NULL

### 15. `VATTU` (5 cột)
- `MaVatTu` `VARCHAR(20)` — PK, NOT NULL
- `TenVatTu` `NVARCHAR(100)` — NOT NULL
- `DonViTinh` `NVARCHAR(30)` — NOT NULL
- `SoLuongTon` `DECIMAL(10,2)` — NOT NULL, DEFAULT ((0))
- `MucTonToiThieu` `DECIMAL(10,2)` — NOT NULL, DEFAULT ((0))
- *CHECK (1):* `CK_VATTU_SoLuong`

### 16. `PHIEUNHAPVATTU` (4 cột)
- `MaPhieuNhap` `VARCHAR(20)` — PK, NOT NULL
- `ThoiDiemNhap` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- `TrangThaiDuyet` `NVARCHAR(30)` — NOT NULL, DEFAULT (N'Chờ duyệt')
- `MaNhaCungCap` `VARCHAR(20)` — FK -> NHACUNGCAP(MaNhaCungCap), NOT NULL
- *CHECK (1):* `CK_PHIEUNHAP_TrangThai`

### 17. `CHITIETPHIEUNHAP` (4 cột)
- `MaVatTu` `VARCHAR(20)` — PK, FK -> VATTU(MaVatTu), NOT NULL
- `MaPhieuNhap` `VARCHAR(20)` — PK, FK -> PHIEUNHAPVATTU(MaPhieuNhap), NOT NULL
- `SoLuongNhap` `DECIMAL(10,2)` — NOT NULL
- `DonGiaNhap` `DECIMAL(12,0)` — NOT NULL
- *CHECK (1):* `CK_CTPN_SoLuongGia`

### 18. `SUDUNGVATTU` (5 cột)
- `MaLanSuDung` `VARCHAR(20)` — PK, NOT NULL
- `SoLuongXuatDung` `DECIMAL(10,2)` — NOT NULL
- `ThoiDiemCapNhat` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- `MaVatTu` `VARCHAR(20)` — FK -> VATTU(MaVatTu), NOT NULL
- `MaNhanVien` `VARCHAR(20)` — FK -> NHANVIEN(MaNhanVien), NOT NULL
- *CHECK (1):* `CK_SDVT_SoLuong`

### 19. `SUCOBOITHUONG` (7 cột)
- `MaSuCo` `VARCHAR(20)` — PK, NOT NULL
- `HangMucHuHong` `NVARCHAR(200)` — NOT NULL
- `MoTaNguyenNhan` `NVARCHAR(500)` — NOT NULL
- `MucTienBoiThuong` `DECIMAL(14,0)` — NOT NULL
- `ThoiDiemGhiNhan` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- `TrangThaiXuLy` `NVARCHAR(30)` — NOT NULL, DEFAULT (N'Chờ duyệt')
- `MaDonGiat` `VARCHAR(20)` — FK -> DONGIATSAY(MaDonGiat), NOT NULL
- *CHECK (2):* `CK_SUCO_MucTien`, `CK_SUCO_TrangThai`

## Cụm 5. Đồ tồn 3 lớp, Kệ 2hand & Cổng Khách hàng (4 bảng)

### 20. `GIAHANLUUKHO` (12 cột)
- `MaGiaHan` `VARCHAR(20)` — PK, NOT NULL
- `MaDonGiat` `VARCHAR(20)` — FK -> DONGIATSAY(MaDonGiat), NOT NULL
- `TuNgay` `DATE` — NOT NULL
- `DenNgay` `DATE` — NOT NULL
- `PhiLuuKho` `DECIMAL(12,0)` — NOT NULL, DEFAULT ((0))
- `PhuongThucThanhToan` `NVARCHAR(30)` — NULL
- `TrangThaiThanhToan` `NVARCHAR(30)` — NOT NULL, DEFAULT (N'Chờ thanh toán')
- `KenhYeuCau` `NVARCHAR(30)` — NOT NULL, DEFAULT (N'Tại quầy')
- `ThoiDiemTao` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- `MaCaLamViec` `VARCHAR(20)` — FK -> CALAMVIEC(MaCaLamViec), NULL
- `MaNhanVien` `VARCHAR(20)` — FK -> NHANVIEN(MaNhanVien), NULL
- `GhiChu` `NVARCHAR(300)` — NULL
- *CHECK (5):* `CK_GHLK_Kenh`, `CK_GHLK_NgayPhi`, `CK_GHLK_PTTT`, `CK_GHLK_TienMatCa`, `CK_GHLK_TrangThai`

### 21. `THANHLYDOTON` (16 cột)
- `TieuDeCongKhai` `NVARCHAR(150)` — NULL
- `MoTaCongKhai` `NVARCHAR(255)` — NULL
- `TinhTrangDo` `NVARCHAR(100)` — NULL
- `GiaNiemYet` `DECIMAL(12,0)` — NULL
- `TrangThaiKe2Hand` `NVARCHAR(20)` — NOT NULL, DEFAULT (N'Không bán')
- `ThoiDiemBan` `DATETIME2(0)` — NULL
- `MaThanhLy` `VARCHAR(20)` — PK, NOT NULL
- `MaDonGiat` `VARCHAR(20)` — FK -> DONGIATSAY(MaDonGiat), NOT NULL
- `HinhThucXuLy` `NVARCHAR(30)` — NOT NULL
- `MoTaDoTon` `NVARCHAR(200)` — NOT NULL
- `GiaThanhLy` `DECIMAL(12,0)` — NOT NULL, DEFAULT ((0))
- `PhuongThucThanhToan` `NVARCHAR(30)` — NULL
- `MaChuTiem` `VARCHAR(20)` — FK -> NHANVIEN(MaNhanVien), NOT NULL
- `MaCaLamViec` `VARCHAR(20)` — FK -> CALAMVIEC(MaCaLamViec), NULL
- `ThoiDiemXuLy` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- `GhiChu` `NVARCHAR(300)` — NULL
- *CHECK (3):* `CK_TLDT_HinhThuc`, `CK_TLDT_NiemYet`, `CK_TLDT_ThucThu`

### 22. `DATLICHONLINE` (14 cột)
- `LyDoHuy` `NVARCHAR(255)` — NULL
- `NguoiHuy` `NVARCHAR(20)` — NULL
- `MaDatLich` `VARCHAR(20)` — PK, NOT NULL
- `HoTenKhach` `NVARCHAR(100)` — NOT NULL
- `SoDienThoai` `VARCHAR(15)` — NOT NULL
- `DiaChiLayDo` `NVARCHAR(255)` — NOT NULL
- `ThoiGianHenLay` `DATETIME2(0)` — NOT NULL
- `NhomDichVuDuKien` `NVARCHAR(100)` — NOT NULL
- `GhiChu` `NVARCHAR(400)` — NULL
- `TrangThaiDatLich` `NVARCHAR(30)` — NOT NULL, DEFAULT (N'Chờ xác nhận')
- `MaDonGiat` `VARCHAR(20)` — FK -> DONGIATSAY(MaDonGiat), NULL
- `MaNhanVienXuLy` `VARCHAR(20)` — FK -> NHANVIEN(MaNhanVien), NULL
- `ThoiDiemTao` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- `ThoiDiemCapNhat` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- *CHECK (2):* `CK__DATLICHON__Nguoi__671F4F74`, `CK_DLO_TrangThai`

### 23. `DANHGIADICHVU` (6 cột)
- `MaDanhGia` `VARCHAR(20)` — PK, NOT NULL
- `MaDonGiat` `VARCHAR(20)` — FK -> DONGIATSAY(MaDonGiat), NOT NULL
- `SoSao` `TINYINT` — NOT NULL
- `TheNhanXet` `NVARCHAR(250)` — NULL
- `NhanXet` `NVARCHAR(500)` — NULL
- `ThoiDiemDanhGia` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- *CHECK (1):* `CK_DGDV_SoSao`

## Cụm 6. Đối tác B2B, Đại diện, Công nợ & Chi phí vận hành (6 bảng)

### 24. `HOPDONGB2B` (16 cột)
- `MaHopDong` `VARCHAR(20)` — PK, NOT NULL
- `MaKhachHang` `VARCHAR(20)` — FK -> KHACHHANG(MaKhachHang), NOT NULL
- `SoHopDong` `VARCHAR(40)` — NOT NULL
- `TenDonVi` `NVARCHAR(150)` — NOT NULL
- `LoaiDoiTac` `NVARCHAR(40)` — NOT NULL
- `NguoiDaiDien` `NVARCHAR(100)` — NULL
- `SoDienThoaiLienHe` `VARCHAR(15)` — NULL
- `TyLeChietKhau` `DECIMAL(5,2)` — NOT NULL, DEFAULT ((0))
- `ChuKyDoiSoat` `NVARCHAR(20)` — NOT NULL, DEFAULT (N'Hàng tháng')
- `NgayChotSo` `TINYINT` — NOT NULL, DEFAULT ((25))
- `HanMucCongNo` `DECIMAL(14,0)` — NOT NULL, DEFAULT ((0))
- `NgayBatDau` `DATE` — NOT NULL
- `NgayKetThuc` `DATE` — NOT NULL
- `TrangThaiHopDong` `NVARCHAR(30)` — NOT NULL, DEFAULT (N'Đang hiệu lực')
- `GhiChu` `NVARCHAR(400)` — NULL
- `ThoiDiemTao` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- *CHECK (7):* `CK_HDB2B_ChietKhau`, `CK_HDB2B_ChuKy`, `CK_HDB2B_HanMuc`, `CK_HDB2B_LoaiDoiTac`, `CK_HDB2B_NgayChot`, `CK_HDB2B_NgayHieuLuc`, `CK_HDB2B_TrangThai`

### 25. `DAIDIENB2B` (6 cột)
- `MaDaiDien` `VARCHAR(20)` — PK, NOT NULL
- `MaHopDong` `VARCHAR(20)` — FK -> HOPDONGB2B(MaHopDong), NOT NULL
- `HoTen` `NVARCHAR(100)` — NOT NULL
- `SoDienThoai` `VARCHAR(15)` — NOT NULL
- `TrangThai` `NVARCHAR(20)` — NOT NULL, DEFAULT (N'Đang hoạt động')
- `NgayCapQuyen` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- *CHECK (1):* `CK__DAIDIENB2__Trang__2EA5EC27`

### 26. `DONGIATB2B` (2 cột)
- `MaDonGiat` `VARCHAR(20)` — PK, FK -> DONGIATSAY(MaDonGiat), NOT NULL
- `MaHopDong` `VARCHAR(20)` — FK -> HOPDONGB2B(MaHopDong), NOT NULL

### 27. `BANGKECONGNOB2B` (16 cột)
- `MaBangKe` `VARCHAR(20)` — PK, NOT NULL
- `MaHopDong` `VARCHAR(20)` — FK -> HOPDONGB2B(MaHopDong), NOT NULL
- `TuNgay` `DATE` — NOT NULL
- `DenNgay` `DATE` — NOT NULL
- `SoDonTrongKy` `INT` — NOT NULL
- `TongTienDichVu` `DECIMAL(14,0)` — NOT NULL
- `TongPhiGiaoNhan` `DECIMAL(14,0)` — NOT NULL, DEFAULT ((0))
- `HanThanhToan` `DATE` — NOT NULL
- `ThoiDiemChot` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- `MaNhanVienChot` `VARCHAR(20)` — FK -> NHANVIEN(MaNhanVien), NOT NULL
- `TrangThaiThanhToan` `NVARCHAR(30)` — NOT NULL, DEFAULT (N'Chưa thanh toán')
- `PhuongThucThanhToan` `NVARCHAR(30)` — NULL
- `ThoiDiemThanhToan` `DATETIME2(0)` — NULL
- `MaCaLamViec` `VARCHAR(20)` — FK -> CALAMVIEC(MaCaLamViec), NULL
- `MaNhanVienThu` `VARCHAR(20)` — FK -> NHANVIEN(MaNhanVien), NULL
- `GhiChu` `NVARCHAR(400)` — NULL
- *CHECK (5):* `CK_BKB2B_KyChot`, `CK_BKB2B_PTTT`, `CK_BKB2B_TatToan`, `CK_BKB2B_TongTien`, `CK_BKB2B_TrangThaiTT`

### 28. `CHITIETBANGKEB2B` (2 cột)
- `MaDonGiat` `VARCHAR(20)` — PK, FK -> DONGIATB2B(MaDonGiat), NOT NULL
- `MaBangKe` `VARCHAR(20)` — FK -> BANGKECONGNOB2B(MaBangKe), NOT NULL

### 29. `CHIPHIVANHANH` (10 cột)
- `MaChiPhi` `VARCHAR(20)` — PK, NOT NULL
- `NhomChiPhi` `NVARCHAR(40)` — NOT NULL
- `TenKhoanChi` `NVARCHAR(200)` — NOT NULL
- `SoTien` `DECIMAL(14,0)` — NOT NULL
- `NgayChi` `DATE` — NOT NULL
- `PhuongThucChi` `NVARCHAR(30)` — NOT NULL, DEFAULT (N'Chuyển khoản')
- `SoChungTu` `VARCHAR(50)` — NULL
- `GhiChu` `NVARCHAR(400)` — NULL
- `MaNhanVienGhiNhan` `VARCHAR(20)` — FK -> NHANVIEN(MaNhanVien), NOT NULL
- `ThoiDiemTao` `DATETIME2(0)` — NOT NULL, DEFAULT (sysdatetime())
- *CHECK (3):* `CK_CPVH_Nhom`, `CK_CPVH_PTTT`, `CK_CPVH_SoTien`

