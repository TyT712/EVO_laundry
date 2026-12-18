# Lược đồ quan hệ EVO Laundry · V006

Đối chiếu metadata SQL Server của `EVO_Laundry` với schema cài mới và schema nâng cấp V006. Phạm vi gồm **42 bảng, 328 cột và 68 khóa ngoại** trong `dbo`. `LICHSUMIGRATION` theo dõi phiên bản triển khai. Bảng công cụ `sysdiagrams` nằm ngoài phạm vi.

[Mở sơ đồ tương tác và tra cứu cột](ERD_V006.html) · [Tham chiếu chuẩn hóa](BCNF_SCHEMA.md)

Trong sơ đồ Mermaid, đầu phía bảng cha là `1` hoặc `0..1` theo khả năng nhận `NULL` của FK. Đầu phía bảng con là `0..1` nếu chính tập cột FK có PK hoặc UNIQUE không lọc, các trường hợp khác là `0..n`. Bảng tham chiếu ngoài nhóm có thể xuất hiện ở nhiều sơ đồ. Mỗi FK được vẽ một lần, trong nhóm của bảng chứa FK.

## Đơn giặt, dịch vụ và giao nhận

```mermaid
erDiagram
    KHACHHANG {
        varchar MaKhachHang PK
    }
    NHANVIEN {
        varchar MaNhanVien PK
    }
    CA {
        varchar MaCa PK
    }
    CALAMVIEC {
        varchar MaCaLamViec PK
        varchar MaNhanVien FK
        varchar MaCa FK
    }
    NHOMDICHVU {
        nvarchar NhomDichVu PK
    }
    DICHVU {
        varchar MaDichVu PK
        nvarchar NhomDichVu FK
    }
    DONGIATSAY {
        varchar MaDonGiat PK
        varchar MaKhachHang FK
        varchar MaNhanVien FK
        varchar MaCaLamViec FK
    }
    CHITIETDONGIAT {
        varchar MaDonGiat PK, FK
        varchar MaDichVu PK, FK
    }
    YEUCAUGIAONHAN {
        varchar MaYeuCauGiaoNhan PK
        varchar MaDonGiat FK
        varchar MaNhanVien FK
    }
    SUCOBOITHUONG {
        varchar MaSuCo PK
        varchar MaDonGiat FK
    }
    YEUCAULAPDON_IDEMPOTENCY {
        varchar MaDonGiat PK, FK
    }
    CA ||..o{ CALAMVIEC : "MaCa"
    NHANVIEN ||..o{ CALAMVIEC : "MaNhanVien"
    DICHVU ||--o{ CHITIETDONGIAT : "MaDichVu"
    DONGIATSAY ||--o{ CHITIETDONGIAT : "MaDonGiat"
    NHOMDICHVU ||..o{ DICHVU : "NhomDichVu"
    CALAMVIEC |o..o{ DONGIATSAY : "MaCaLamViec"
    KHACHHANG ||..o{ DONGIATSAY : "MaKhachHang"
    NHANVIEN ||..o{ DONGIATSAY : "MaNhanVien"
    DONGIATSAY ||--o| YEUCAULAPDON_IDEMPOTENCY : "MaDonGiat"
    DONGIATSAY ||..o{ SUCOBOITHUONG : "MaDonGiat"
    DONGIATSAY ||..o{ YEUCAUGIAONHAN : "MaDonGiat"
    NHANVIEN |o..o{ YEUCAUGIAONHAN : "MaNhanVien"
```

## Thành viên, đặt lịch và ưu đãi

```mermaid
erDiagram
    TAIKHOANTHANHVIEN {
        varchar MaKhachHang PK, FK
    }
    DATLICHONLINE {
        varchar MaDatLich PK
        varchar MaDonGiat FK
        varchar MaNhanVienXuLy FK
    }
    DANHGIADICHVU {
        varchar MaDanhGia PK
        varchar MaDonGiat FK
        varchar MaKhachHang FK
    }
    GIAODICHVI {
        varchar MaGiaoDich PK
        varchar MaKhachHang FK
        varchar MaDonGiat FK
        varchar MaCaLamViec FK
        varchar MaNhanVien FK
    }
    GOIDICHVU {
        varchar MaGoi PK
    }
    DANGKYGOIGIAT {
        varchar MaDangKyGoi PK
        varchar MaKhachHang FK
        varchar MaGoi FK
        varchar MaCaLamViec FK
        varchar MaNhanVien FK
    }
    SUDUNGGOIGIAT {
        varchar MaSuDungGoi PK
        varchar MaDangKyGoi FK
        varchar MaDonGiat FK
        varchar MaNhanVien FK
    }
    KHUYENMAI {
        varchar MaKhuyenMai PK
    }
    APDUNGKHUYENMAI {
        varchar MaDonGiat PK, FK
        varchar MaKhuyenMai FK
        varchar MaNhanVien FK
    }
    DONGIATSAY {
        varchar MaDonGiat PK
    }
    NHANVIEN {
        varchar MaNhanVien PK
    }
    KHACHHANG {
        varchar MaKhachHang PK
    }
    CALAMVIEC {
        varchar MaCaLamViec PK
    }
    DONGIATSAY ||--o| APDUNGKHUYENMAI : "MaDonGiat"
    KHUYENMAI ||..o{ APDUNGKHUYENMAI : "MaKhuyenMai"
    NHANVIEN |o..o{ APDUNGKHUYENMAI : "MaNhanVien"
    DONGIATSAY ||..o| DANHGIADICHVU : "MaDonGiat"
    KHACHHANG ||..o{ DANHGIADICHVU : "MaKhachHang"
    CALAMVIEC |o..o{ DANGKYGOIGIAT : "MaCaLamViec"
    GOIDICHVU ||..o{ DANGKYGOIGIAT : "MaGoi"
    KHACHHANG ||..o{ DANGKYGOIGIAT : "MaKhachHang"
    NHANVIEN ||..o{ DANGKYGOIGIAT : "MaNhanVien"
    DONGIATSAY |o..o{ DATLICHONLINE : "MaDonGiat"
    NHANVIEN |o..o{ DATLICHONLINE : "MaNhanVienXuLy"
    CALAMVIEC |o..o{ GIAODICHVI : "MaCaLamViec"
    DONGIATSAY |o..o{ GIAODICHVI : "MaDonGiat"
    KHACHHANG ||..o{ GIAODICHVI : "MaKhachHang"
    NHANVIEN |o..o{ GIAODICHVI : "MaNhanVien"
    DANGKYGOIGIAT ||..o{ SUDUNGGOIGIAT : "MaDangKyGoi"
    DONGIATSAY ||..o| SUDUNGGOIGIAT : "MaDonGiat"
    NHANVIEN ||..o{ SUDUNGGOIGIAT : "MaNhanVien"
    KHACHHANG ||--o| TAIKHOANTHANHVIEN : "MaKhachHang"
```

## Lưu kho, quá hạn và thanh lý

```mermaid
erDiagram
    LICHSULIENHEQUAHAN {
        varchar MaLienHe PK
        varchar MaDonGiat FK
        varchar MaNhanVien FK
    }
    GIAHANLUUKHO {
        varchar MaGiaHan PK
        varchar MaDonGiat FK
        varchar MaCaLamViec FK
        varchar MaNhanVien FK
    }
    DOTXULYDOTON {
        varchar MaDotXuLy PK
        varchar MaNhanVienLap FK
        varchar MaChuTiemDuyet FK
    }
    SANPHAMTHANHLY {
        varchar MaSanPhamTL PK
        varchar MaDotXuLy FK
        varchar MaDonGiat FK
    }
    DONBANTHANHLY {
        varchar MaDonTL PK
        varchar MaSanPhamTL FK
        varchar MaKhachMua FK
        varchar MaCaLamViec FK
        varchar MaNhanVienBan FK
    }
    CALAMVIEC {
        varchar MaCaLamViec PK
    }
    KHACHHANG {
        varchar MaKhachHang PK
    }
    NHANVIEN {
        varchar MaNhanVien PK
    }
    DONGIATSAY {
        varchar MaDonGiat PK
    }
    CALAMVIEC ||..o{ DONBANTHANHLY : "MaCaLamViec"
    KHACHHANG |o..o{ DONBANTHANHLY : "MaKhachMua"
    NHANVIEN ||..o{ DONBANTHANHLY : "MaNhanVienBan"
    SANPHAMTHANHLY ||..o| DONBANTHANHLY : "MaSanPhamTL"
    NHANVIEN |o..o{ DOTXULYDOTON : "MaChuTiemDuyet"
    NHANVIEN ||..o{ DOTXULYDOTON : "MaNhanVienLap"
    CALAMVIEC |o..o{ GIAHANLUUKHO : "MaCaLamViec"
    DONGIATSAY ||..o{ GIAHANLUUKHO : "MaDonGiat"
    NHANVIEN |o..o{ GIAHANLUUKHO : "MaNhanVien"
    DONGIATSAY ||..o{ LICHSULIENHEQUAHAN : "MaDonGiat"
    NHANVIEN ||..o{ LICHSULIENHEQUAHAN : "MaNhanVien"
    DONGIATSAY ||..o{ SANPHAMTHANHLY : "MaDonGiat"
    DOTXULYDOTON ||..o{ SANPHAMTHANHLY : "MaDotXuLy"
```

## Hợp đồng và công nợ B2B

```mermaid
erDiagram
    HOPDONGB2B {
        varchar MaHopDong PK
        varchar MaKhachHang FK
    }
    BANGGIAB2B {
        varchar MaHopDong PK, FK
        varchar MaDichVu PK, FK
    }
    DONGIATB2B {
        varchar MaDonGiat PK, FK
        varchar MaHopDong FK
    }
    BANGKECONGNOB2B {
        varchar MaBangKe PK
        varchar MaHopDong FK
        varchar MaNhanVienChot FK
    }
    CHITIETBANGKEB2B {
        varchar MaDonGiat PK, FK
        varchar MaBangKe FK
    }
    THANHTOANBANGKEB2B {
        varchar MaThanhToanBK PK
        varchar MaBangKe FK
        varchar MaCaLamViec FK
        varchar MaNhanVienThu FK
    }
    DICHVU {
        varchar MaDichVu PK
    }
    NHANVIEN {
        varchar MaNhanVien PK
    }
    DONGIATSAY {
        varchar MaDonGiat PK
    }
    KHACHHANG {
        varchar MaKhachHang PK
    }
    CALAMVIEC {
        varchar MaCaLamViec PK
    }
    DICHVU ||--o{ BANGGIAB2B : "MaDichVu"
    HOPDONGB2B ||--o{ BANGGIAB2B : "MaHopDong"
    HOPDONGB2B ||..o{ BANGKECONGNOB2B : "MaHopDong"
    NHANVIEN ||..o{ BANGKECONGNOB2B : "MaNhanVienChot"
    BANGKECONGNOB2B ||..o{ CHITIETBANGKEB2B : "MaBangKe"
    DONGIATB2B ||--o| CHITIETBANGKEB2B : "MaDonGiat"
    DONGIATSAY ||--o| DONGIATB2B : "MaDonGiat"
    HOPDONGB2B ||..o{ DONGIATB2B : "MaHopDong"
    KHACHHANG ||..o{ HOPDONGB2B : "MaKhachHang"
    BANGKECONGNOB2B ||..o{ THANHTOANBANGKEB2B : "MaBangKe"
    CALAMVIEC ||..o{ THANHTOANBANGKEB2B : "MaCaLamViec"
    NHANVIEN ||..o{ THANHTOANBANGKEB2B : "MaNhanVienThu"
```

## Kho, nhân sự và vận hành

```mermaid
erDiagram
    NHACUNGCAP {
        varchar MaNhaCungCap PK
    }
    VATTU {
        varchar MaVatTu PK
    }
    PHIEUNHAPVATTU {
        varchar MaPhieuNhap PK
        varchar MaNhaCungCap FK
    }
    CHITIETPHIEUNHAP {
        varchar MaVatTu PK, FK
        varchar MaPhieuNhap PK, FK
    }
    SUDUNGVATTU {
        varchar MaLanSuDung PK
        varchar MaVatTu FK
        varchar MaNhanVien FK
    }
    CHAMCONGCA {
        varchar MaChamCong PK
        varchar MaNhanVien FK
        varchar MaCa FK
    }
    CAUHINHLUONG {
        varchar MaNhanVien PK, FK
    }
    BANGLUONGTHANG {
        varchar MaBangLuong PK
        varchar MaNhanVien FK
        varchar MaNhanVienLap FK
    }
    CHIPHIVANHANH {
        varchar MaChiPhi PK
        varchar MaNhanVienGhiNhan FK
    }
    NHATKYTHAOTAC {
        bigint MaNhatKy PK
        varchar MaNhanVien FK
    }
    LICHSUMIGRATION {
        varchar PhienBan PK
    }
    NHANVIEN {
        varchar MaNhanVien PK
    }
    CA {
        varchar MaCa PK
    }
    NHANVIEN ||..o{ BANGLUONGTHANG : "MaNhanVien"
    NHANVIEN ||..o{ BANGLUONGTHANG : "MaNhanVienLap"
    CA ||..o{ CHAMCONGCA : "MaCa"
    NHANVIEN ||..o{ CHAMCONGCA : "MaNhanVien"
    PHIEUNHAPVATTU ||--o{ CHITIETPHIEUNHAP : "MaPhieuNhap"
    VATTU ||--o{ CHITIETPHIEUNHAP : "MaVatTu"
    NHANVIEN ||--o| CAUHINHLUONG : "MaNhanVien"
    NHANVIEN ||..o{ CHIPHIVANHANH : "MaNhanVienGhiNhan"
    NHANVIEN ||..o{ NHATKYTHAOTAC : "MaNhanVien"
    NHACUNGCAP ||..o{ PHIEUNHAPVATTU : "MaNhaCungCap"
    NHANVIEN ||..o{ SUDUNGVATTU : "MaNhanVien"
    VATTU ||..o{ SUDUNGVATTU : "MaVatTu"
```

## Danh mục khóa ngoại

| Từ cột bảng con | Đến cột bảng cha | Số bản ghi cha trên mỗi con | Số bản ghi con trên mỗi cha | Khi xóa cha |
| --- | --- | --- | --- | --- |
| `APDUNGKHUYENMAI(MaDonGiat)` | `DONGIATSAY(MaDonGiat)` | 1 | 0..1 | NO ACTION |
| `APDUNGKHUYENMAI(MaKhuyenMai)` | `KHUYENMAI(MaKhuyenMai)` | 1 | 0..n | NO ACTION |
| `APDUNGKHUYENMAI(MaNhanVien)` | `NHANVIEN(MaNhanVien)` | 0..1 | 0..n | NO ACTION |
| `BANGGIAB2B(MaDichVu)` | `DICHVU(MaDichVu)` | 1 | 0..n | NO ACTION |
| `BANGGIAB2B(MaHopDong)` | `HOPDONGB2B(MaHopDong)` | 1 | 0..n | CASCADE |
| `BANGKECONGNOB2B(MaHopDong)` | `HOPDONGB2B(MaHopDong)` | 1 | 0..n | NO ACTION |
| `BANGKECONGNOB2B(MaNhanVienChot)` | `NHANVIEN(MaNhanVien)` | 1 | 0..n | NO ACTION |
| `BANGLUONGTHANG(MaNhanVien)` | `NHANVIEN(MaNhanVien)` | 1 | 0..n | NO ACTION |
| `BANGLUONGTHANG(MaNhanVienLap)` | `NHANVIEN(MaNhanVien)` | 1 | 0..n | NO ACTION |
| `CALAMVIEC(MaCa)` | `CA(MaCa)` | 1 | 0..n | NO ACTION |
| `CALAMVIEC(MaNhanVien)` | `NHANVIEN(MaNhanVien)` | 1 | 0..n | NO ACTION |
| `CAUHINHLUONG(MaNhanVien)` | `NHANVIEN(MaNhanVien)` | 1 | 0..1 | NO ACTION |
| `CHAMCONGCA(MaCa)` | `CA(MaCa)` | 1 | 0..n | NO ACTION |
| `CHAMCONGCA(MaNhanVien)` | `NHANVIEN(MaNhanVien)` | 1 | 0..n | NO ACTION |
| `CHIPHIVANHANH(MaNhanVienGhiNhan)` | `NHANVIEN(MaNhanVien)` | 1 | 0..n | NO ACTION |
| `CHITIETBANGKEB2B(MaBangKe)` | `BANGKECONGNOB2B(MaBangKe)` | 1 | 0..n | NO ACTION |
| `CHITIETBANGKEB2B(MaDonGiat)` | `DONGIATB2B(MaDonGiat)` | 1 | 0..1 | NO ACTION |
| `CHITIETDONGIAT(MaDichVu)` | `DICHVU(MaDichVu)` | 1 | 0..n | NO ACTION |
| `CHITIETDONGIAT(MaDonGiat)` | `DONGIATSAY(MaDonGiat)` | 1 | 0..n | CASCADE |
| `CHITIETPHIEUNHAP(MaPhieuNhap)` | `PHIEUNHAPVATTU(MaPhieuNhap)` | 1 | 0..n | CASCADE |
| `CHITIETPHIEUNHAP(MaVatTu)` | `VATTU(MaVatTu)` | 1 | 0..n | NO ACTION |
| `DANGKYGOIGIAT(MaCaLamViec)` | `CALAMVIEC(MaCaLamViec)` | 0..1 | 0..n | NO ACTION |
| `DANGKYGOIGIAT(MaGoi)` | `GOIDICHVU(MaGoi)` | 1 | 0..n | NO ACTION |
| `DANGKYGOIGIAT(MaKhachHang)` | `KHACHHANG(MaKhachHang)` | 1 | 0..n | NO ACTION |
| `DANGKYGOIGIAT(MaNhanVien)` | `NHANVIEN(MaNhanVien)` | 1 | 0..n | NO ACTION |
| `DANHGIADICHVU(MaDonGiat)` | `DONGIATSAY(MaDonGiat)` | 1 | 0..1 | NO ACTION |
| `DANHGIADICHVU(MaKhachHang)` | `KHACHHANG(MaKhachHang)` | 1 | 0..n | NO ACTION |
| `DATLICHONLINE(MaDonGiat)` | `DONGIATSAY(MaDonGiat)` | 0..1 | 0..n | NO ACTION |
| `DATLICHONLINE(MaNhanVienXuLy)` | `NHANVIEN(MaNhanVien)` | 0..1 | 0..n | NO ACTION |
| `DICHVU(NhomDichVu)` | `NHOMDICHVU(NhomDichVu)` | 1 | 0..n | NO ACTION |
| `DONBANTHANHLY(MaCaLamViec)` | `CALAMVIEC(MaCaLamViec)` | 1 | 0..n | NO ACTION |
| `DONBANTHANHLY(MaKhachMua)` | `KHACHHANG(MaKhachHang)` | 0..1 | 0..n | NO ACTION |
| `DONBANTHANHLY(MaNhanVienBan)` | `NHANVIEN(MaNhanVien)` | 1 | 0..n | NO ACTION |
| `DONBANTHANHLY(MaSanPhamTL)` | `SANPHAMTHANHLY(MaSanPhamTL)` | 1 | 0..1 | NO ACTION |
| `DONGIATB2B(MaDonGiat)` | `DONGIATSAY(MaDonGiat)` | 1 | 0..1 | NO ACTION |
| `DONGIATB2B(MaHopDong)` | `HOPDONGB2B(MaHopDong)` | 1 | 0..n | NO ACTION |
| `DONGIATSAY(MaCaLamViec)` | `CALAMVIEC(MaCaLamViec)` | 0..1 | 0..n | NO ACTION |
| `DONGIATSAY(MaKhachHang)` | `KHACHHANG(MaKhachHang)` | 1 | 0..n | NO ACTION |
| `DONGIATSAY(MaNhanVien)` | `NHANVIEN(MaNhanVien)` | 1 | 0..n | NO ACTION |
| `DOTXULYDOTON(MaChuTiemDuyet)` | `NHANVIEN(MaNhanVien)` | 0..1 | 0..n | NO ACTION |
| `DOTXULYDOTON(MaNhanVienLap)` | `NHANVIEN(MaNhanVien)` | 1 | 0..n | NO ACTION |
| `GIAHANLUUKHO(MaCaLamViec)` | `CALAMVIEC(MaCaLamViec)` | 0..1 | 0..n | NO ACTION |
| `GIAHANLUUKHO(MaDonGiat)` | `DONGIATSAY(MaDonGiat)` | 1 | 0..n | NO ACTION |
| `GIAHANLUUKHO(MaNhanVien)` | `NHANVIEN(MaNhanVien)` | 0..1 | 0..n | NO ACTION |
| `GIAODICHVI(MaCaLamViec)` | `CALAMVIEC(MaCaLamViec)` | 0..1 | 0..n | NO ACTION |
| `GIAODICHVI(MaDonGiat)` | `DONGIATSAY(MaDonGiat)` | 0..1 | 0..n | NO ACTION |
| `GIAODICHVI(MaKhachHang)` | `KHACHHANG(MaKhachHang)` | 1 | 0..n | NO ACTION |
| `GIAODICHVI(MaNhanVien)` | `NHANVIEN(MaNhanVien)` | 0..1 | 0..n | NO ACTION |
| `HOPDONGB2B(MaKhachHang)` | `KHACHHANG(MaKhachHang)` | 1 | 0..n | NO ACTION |
| `LICHSULIENHEQUAHAN(MaDonGiat)` | `DONGIATSAY(MaDonGiat)` | 1 | 0..n | NO ACTION |
| `LICHSULIENHEQUAHAN(MaNhanVien)` | `NHANVIEN(MaNhanVien)` | 1 | 0..n | NO ACTION |
| `NHATKYTHAOTAC(MaNhanVien)` | `NHANVIEN(MaNhanVien)` | 1 | 0..n | NO ACTION |
| `PHIEUNHAPVATTU(MaNhaCungCap)` | `NHACUNGCAP(MaNhaCungCap)` | 1 | 0..n | NO ACTION |
| `SANPHAMTHANHLY(MaDonGiat)` | `DONGIATSAY(MaDonGiat)` | 1 | 0..n | NO ACTION |
| `SANPHAMTHANHLY(MaDotXuLy)` | `DOTXULYDOTON(MaDotXuLy)` | 1 | 0..n | CASCADE |
| `SUCOBOITHUONG(MaDonGiat)` | `DONGIATSAY(MaDonGiat)` | 1 | 0..n | NO ACTION |
| `SUDUNGGOIGIAT(MaDangKyGoi)` | `DANGKYGOIGIAT(MaDangKyGoi)` | 1 | 0..n | NO ACTION |
| `SUDUNGGOIGIAT(MaDonGiat)` | `DONGIATSAY(MaDonGiat)` | 1 | 0..1 | NO ACTION |
| `SUDUNGGOIGIAT(MaNhanVien)` | `NHANVIEN(MaNhanVien)` | 1 | 0..n | NO ACTION |
| `SUDUNGVATTU(MaNhanVien)` | `NHANVIEN(MaNhanVien)` | 1 | 0..n | NO ACTION |
| `SUDUNGVATTU(MaVatTu)` | `VATTU(MaVatTu)` | 1 | 0..n | NO ACTION |
| `TAIKHOANTHANHVIEN(MaKhachHang)` | `KHACHHANG(MaKhachHang)` | 1 | 0..1 | NO ACTION |
| `THANHTOANBANGKEB2B(MaBangKe)` | `BANGKECONGNOB2B(MaBangKe)` | 1 | 0..n | NO ACTION |
| `THANHTOANBANGKEB2B(MaCaLamViec)` | `CALAMVIEC(MaCaLamViec)` | 1 | 0..n | NO ACTION |
| `THANHTOANBANGKEB2B(MaNhanVienThu)` | `NHANVIEN(MaNhanVien)` | 1 | 0..n | NO ACTION |
| `YEUCAUGIAONHAN(MaDonGiat)` | `DONGIATSAY(MaDonGiat)` | 1 | 0..n | NO ACTION |
| `YEUCAUGIAONHAN(MaNhanVien)` | `NHANVIEN(MaNhanVien)` | 0..1 | 0..n | NO ACTION |
| `YEUCAULAPDON_IDEMPOTENCY(MaDonGiat)` | `DONGIATSAY(MaDonGiat)` | 1 | 0..1 | CASCADE |
