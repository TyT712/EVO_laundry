# Từ Điển Lược Đồ Quan Hệ EVO Laundry (15 Bảng Chuẩn)

Tài liệu tham chiếu chi tiết kiểu dữ liệu, khóa và miền giá trị ràng buộc (`CHECK`) cho 15 bảng của CSDL `EVO_Laundry`.

---

## 1. `KHACHHANG`
- `MaKhachHang` `VARCHAR(20)` PK — Mã khách hàng (VD: `KH0001`).
- `HoTen` `NVARCHAR(100)` NOT NULL — Họ tên khách hàng.
- `SoDienThoai` `VARCHAR(15)` NULL — SĐT tra cứu đơn (Filtered Unique Index `WHERE SoDienThoai IS NOT NULL`).
- `DiaChi` `NVARCHAR(255)` NULL — Địa chỉ lấy/giao tận nơi.
- `GhiChu` `NVARCHAR(255)` NULL.

## 2. `CA`
- `MaCa` `VARCHAR(10)` PK — Mã ca tiêu chuẩn (`CA_SANG`, `CA_CHIEU`, `CA_TOI`).
- `TenCa` `NVARCHAR(50)` NOT NULL UNIQUE — `N'Ca sáng'`, `N'Ca chiều'`, `N'Ca tối'`.
- `GioBatDau` `TIME(0)` NOT NULL — `07:00`, `12:00`, `17:00`.
- `GioKetThuc` `TIME(0)` NOT NULL — `12:00`, `17:00`, `22:00`.

## 3. `NHANVIEN`
- `MaNhanVien` `VARCHAR(20)` PK — Mã nhân viên (VD: `NV001`).
- `HoTen` `NVARCHAR(100)` NOT NULL.
- `SoDienThoai` `VARCHAR(15)` NOT NULL UNIQUE.
- `SoCCCD` `VARCHAR(20)` NOT NULL UNIQUE.
- `TenDangNhap` `VARCHAR(50)` NOT NULL UNIQUE.
- `MatKhau` `VARCHAR(255)` NOT NULL — Chuỗi băm mật khẩu.
- `VaiTro` `NVARCHAR(30)` NOT NULL — `CHECK IN (N'Chủ tiệm', N'Nhân viên tại quầy', N'Nhân viên giao hàng')`.
- `TrangThaiLamViec` `NVARCHAR(30)` NOT NULL DEFAULT `N'Đang làm việc'` — `CHECK IN (N'Đang làm việc', N'Đã nghỉ/Khóa')`.

## 4. `CALAMVIEC`
- `MaCaLamViec` `VARCHAR(20)` PK — Mã phiếu trực/chốt ca (VD: `CLV20261126_S`).
- `NgayLamViec` `DATE` NOT NULL.
- `SoTienTheoSo` `DECIMAL(14,0)` NOT NULL DEFAULT `0` (`>= 0`).
- `SoTienThucNhan` `DECIMAL(14,0)` NULL (`>= 0`).
- `ThoiGianBanGiao` `DATETIME2(0)` NULL.
- `TrangThaiChotCa` `NVARCHAR(30)` NOT NULL DEFAULT `N'Đang mở ca'` — `CHECK IN (N'Đang mở ca', N'Đã chốt ca', N'Đã đối soát')`.
- `MaNhanVien` `VARCHAR(20)` NOT NULL FK -> `NHANVIEN(MaNhanVien)`.
- `MaCa` `VARCHAR(10)` NOT NULL FK -> `CA(MaCa)`.
- `UNIQUE (NgayLamViec, MaCa)` — Mỗi ca tiêu chuẩn trong một ngày có 1 phiên trực chính.

## 5. `DICHVU`
- `MaDichVu` `VARCHAR(20)` PK — Mã gói dịch vụ (VD: `DV_AQ_GS`).
- `NhomDichVu` `NVARCHAR(30)` NOT NULL — `CHECK IN (N'Áo quần', N'Chăn ga', N'Là hơi')`.
- `TenDichVu` `NVARCHAR(100)` NOT NULL.
- `DonViTinh` `NVARCHAR(20)` NOT NULL — `CHECK IN (N'Kg', N'Chiếc')`.
- `DonGiaNiemYet` `DECIMAL(12,0)` NOT NULL (`> 0`).
- `MucGiaToiThieu` `DECIMAL(12,0)` NOT NULL DEFAULT `0` (`>= 0`).
- `NgayHieuLuc` `DATE` NOT NULL DEFAULT `'2025-07-10'`.
- `TrangThaiApDung` `NVARCHAR(30)` NOT NULL DEFAULT `N'Đang áp dụng'` — `CHECK IN (N'Đang áp dụng', N'Ngừng áp dụng')`.

## 6. `DONGIATSAY`
- `MaDonGiat` `VARCHAR(20)` PK — Mã phiếu biên nhận/hóa đơn (VD: `DG20261126001`).
- `ThoiDiemTao` `DATETIME2(0)` NOT NULL DEFAULT `SYSDATETIME()`.
- `ThoiGianHenTra` `DATETIME2(0)` NOT NULL.
- `ThoiDiemTraDo` `DATETIME2(0)` NULL.
- `TrangThaiDon` `NVARCHAR(30)` NOT NULL DEFAULT `N'Nhận đồ'` — `CHECK IN (N'Nhận đồ', N'Thực hiện dịch vụ', N'Chờ trả hàng', N'Đã trả hàng', N'Đã hủy')`.
- `TrangThaiThanhToan` `NVARCHAR(30)` NOT NULL DEFAULT `N'Chưa thanh toán'` — `CHECK IN (N'Chưa thanh toán', N'Đã thanh toán')`.
- `PhuongThucThanhToan` `NVARCHAR(30)` NULL — `CHECK (PhuongThucThanhToan IS NULL OR PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản'))`.
- `ThoiDiemThanhToan` `DATETIME2(0)` NULL.
- `GhiChu` `NVARCHAR(500)` NULL.
- `MaKhachHang` `VARCHAR(20)` NOT NULL FK -> `KHACHHANG(MaKhachHang)`.
- `MaNhanVien` `VARCHAR(20)` NOT NULL FK -> `NHANVIEN(MaNhanVien)`.
- `MaCaLamViec` `VARCHAR(20)` NULL FK -> `CALAMVIEC(MaCaLamViec)`.
- Ràng buộc thanh toán đồng bộ: Khi `TrangThaiThanhToan = N'Đã thanh toán'` thì `PhuongThucThanhToan`, `ThoiDiemThanhToan`, `MaCaLamViec` đều phải `NOT NULL`; ngược lại đều `NULL`.

## 7. `CHITIETDONGIAT`
- `(MaDonGiat, MaDichVu)` PK, FK -> `DONGIATSAY`, `DICHVU`.
- `SoLuong` `DECIMAL(10,2)` NOT NULL DEFAULT `0` (`>= 0` — cho phép `0` khi mới nhận đồ tính Kg chờ giặt xong mới cân).
- `DonGiaApDung` `DECIMAL(12,0)` NOT NULL (`> 0` — bảo toàn đơn giá tại thời điểm lập đơn).

## 8. `YEUCAUGIAONHAN`
- `MaYeuCauGiaoNhan` `VARCHAR(20)` PK.
- `LoaiLuot` `NVARCHAR(30)` NOT NULL — `CHECK IN (N'Lấy đồ tận nơi', N'Giao trả tận nơi')`.
- `DiaChiLayGiao` `NVARCHAR(255)` NOT NULL.
- `SoDienThoaiNhan` `VARCHAR(15)` NOT NULL.
- `ThoiGianHen` `DATETIME2(0)` NOT NULL.
- `PhiGiaoNhan` `DECIMAL(12,0)` NOT NULL DEFAULT `20000` (`>= 0`).
- `SoTienThuHo` `DECIMAL(14,0)` NOT NULL DEFAULT `0` (`>= 0`).
- `TrangThaiGiaoNhan` `NVARCHAR(40)` NOT NULL — `CHECK IN (N'Chờ lấy đồ', N'Đã lấy đồ', N'Đang xử lý', N'Chờ giao trả', N'Đang đi giao', N'Giao thành công', N'Giao thất bại/hẹn lại')`.
- `ThoiDiemCapNhat` `DATETIME2(0)` NOT NULL DEFAULT `SYSDATETIME()`.
- `GhiChu` `NVARCHAR(255)` NULL.
- `MaDonGiat` `VARCHAR(20)` NOT NULL FK -> `DONGIATSAY(MaDonGiat)`.
- `MaNhanVien` `VARCHAR(20)` NULL FK -> `NHANVIEN(MaNhanVien)` (cho phép `NULL` khi mới tạo yêu cầu chưa phân Shipper).

## 9. `SUCOBOITHUONG`
- `MaSuCo` `VARCHAR(20)` PK.
- `HangMucHuHong` `NVARCHAR(200)` NOT NULL.
- `MoTaNguyenNhan` `NVARCHAR(500)` NOT NULL.
- `MucTienBoiThuong` `DECIMAL(14,0)` NOT NULL (`>= 0` và Trigger kiểm tra `<= 10 * TongTienDichVu`).
- `ThoiDiemGhiNhan` `DATETIME2(0)` NOT NULL DEFAULT `SYSDATETIME()`.
- `TrangThaiXuLy` `NVARCHAR(30)` NOT NULL DEFAULT `N'Chờ duyệt'` — `CHECK IN (N'Chờ duyệt', N'Đã đền bù', N'Từ chối')`.
- `MaDonGiat` `VARCHAR(20)` NOT NULL FK -> `DONGIATSAY(MaDonGiat)`.

## 10. `VATTU`
- `MaVatTu` `VARCHAR(20)` PK.
- `TenVatTu` `NVARCHAR(100)` NOT NULL UNIQUE.
- `DonViTinh` `NVARCHAR(30)` NOT NULL.
- `SoLuongTon` `DECIMAL(10,2)` NOT NULL DEFAULT `0` (`>= 0`).
- `MucTonToiThieu` `DECIMAL(10,2)` NOT NULL DEFAULT `1` (`>= 0`).

## 11. `NHACUNGCAP`
- `MaNhaCungCap` `VARCHAR(20)` PK.
- `TenNhaCungCap` `NVARCHAR(150)` NOT NULL.
- `SoDienThoai` `VARCHAR(15)` NOT NULL.
- `DiaChi` `NVARCHAR(255)` NULL.
- `GhiChu` `NVARCHAR(255)` NULL.

## 12. `PHIEUNHAPVATTU`
- `MaPhieuNhap` `VARCHAR(20)` PK.
- `ThoiDiemNhap` `DATETIME2(0)` NOT NULL DEFAULT `SYSDATETIME()`.
- `TrangThaiDuyet` `NVARCHAR(30)` NOT NULL DEFAULT `N'Chờ duyệt'` — `CHECK IN (N'Chờ duyệt', N'Đã duyệt', N'Đã hủy')`.
- `MaNhaCungCap` `VARCHAR(20)` NOT NULL FK -> `NHACUNGCAP(MaNhaCungCap)`.

## 13. `CHITIETPHIEUNHAP`
- `(MaVatTu, MaPhieuNhap)` PK, FK -> `VATTU`, `PHIEUNHAPVATTU`.
- `SoLuongNhap` `DECIMAL(10,2)` NOT NULL (`> 0`).
- `DonGiaNhap` `DECIMAL(12,0)` NOT NULL (`>= 0`).

## 14. `SUDUNGVATTU`
- `MaLanSuDung` `INT IDENTITY(1,1)` hoặc `VARCHAR(20)` PK (dùng `VARCHAR(20)` đồng bộ định dạng mã thực thể toàn hệ thống).
- `SoLuongXuatDung` `DECIMAL(10,2)` NOT NULL (`> 0`).
- `ThoiDiemCapNhat` `DATETIME2(0)` NOT NULL DEFAULT `SYSDATETIME()`.
- `MaVatTu` `VARCHAR(20)` NOT NULL FK -> `VATTU(MaVatTu)`.
- `MaNhanVien` `VARCHAR(20)` NOT NULL FK -> `NHANVIEN(MaNhanVien)`.

## 15. `NHATKYTHAOTAC`
- `MaNhatKy` `BIGINT IDENTITY(1,1)` PK (tự tăng để Trigger ghi nhật ký tự động không bị xung đột khóa).
- `ThoiDiemThaoTac` `DATETIME2(0)` NOT NULL DEFAULT `SYSDATETIME()`.
- `HanhDong` `NVARCHAR(100)` NOT NULL.
- `DoiTuongTacDong` `NVARCHAR(100)` NOT NULL.
- `ChiTietThayDoi` `NVARCHAR(1000)` NULL.
- `MaNhanVien` `VARCHAR(20)` NOT NULL FK -> `NHANVIEN(MaNhanVien)`.
