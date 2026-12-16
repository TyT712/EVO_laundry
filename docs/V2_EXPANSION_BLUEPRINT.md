# EVO Laundry v2 — Bản Thiết Kế Mở Rộng Chức Năng & Kiến Trúc Sản Phẩm

> **Mục tiêu:** EVO Laundry v2 vận hành trên schema hiện hành **42 bảng sau V006** tại TP. Huế, giữ triết lý **T-SQL-First** (`SQL Server .\SQLEXPRESS` + `Node.js/Express/mssql` + `React/Vite/TailwindCSS`). Các cấu trúc dưới đây phản ánh V006; lộ trình nghiệp vụ vẫn chia 5 trụ cột.

---

## 1. Tổng Quan Định Hướng Mở Rộng (v1 → v2)

Ở phiên bản **v1**, hệ thống đã giải quyết chắc chắn nghiệp vụ lõi tại quầy: lập đơn, cân sau giặt + giá sàn, bảo toàn giá lịch sử, in phiếu dán giỏ, giao nhận COD, kho vật tư tiêu hao, đối soát 3 ca làm việc, sự cố bồi thường (trần $10\times$) và cảnh báo đồ tồn 6 mốc.

Phiên bản **v2** mở rộng theo **5 trụ cột nghiệp vụ liên kết chặt chẽ** với nhau:

| # | Trụ cột v2 | Giá trị thực tế mang lại | Kết nối với lõi v1 |
| :-: | :--- | :--- | :--- |
| **1** | **Cổng Khách hàng (Customer Portal)** | Khách tự quét QR/nhập SĐT tra tiến độ realtime, đặt lịch lấy đồ online, gia hạn lưu kho, đánh giá dịch vụ & mua đồ ở Góc 2hand | Đọc từ `DONGIATSAY`, `KHACHHANG`; tạo lượt lấy vào `YEUCAUGIAONHAN` |
| **2** | **Thành viên, Gói giặt tháng & Khuyến mãi** | Tăng tỷ lệ khách quay lại (đặc biệt sinh viên & hộ gia đình tại Huế), thu dòng tiền trước qua gói kg/tháng & ví trả trước | Khấu trừ trực tiếp lúc chốt cân/thanh toán `DONGIATSAY` |
| **3** | **Giặt hợp đồng B2B (Khách sạn, Homestay, Spa)** | Mở rộng doanh thu theo chu kỳ, bảng giá đối tác, giao nhận theo lô & bảng kê cuối tháng | Liên kết qua `DONGIATB2B` và `CHITIETBANGKEB2B`, tách luật ghi nợ B2B/B2C |
| **4** | **Tài chính P&L, Chấm công & Lương/Hoa hồng** | Chủ tiệm biết **lãi ròng thực** sau khi trừ mặt bằng/điện/nước/lương; tự động hóa chấm công & thưởng/phạt chênh lệch két theo 3 ca | Nối trực tiếp với `CALAMVIEC`, `YEUCAUGIAONHAN`, `PHIEUNHAPVATTU`, `SUCOBOITHUONG` |
| **5** | **Xử lý đồ tồn quá hạn chuyên nghiệp (ngoài Từ thiện)** | Giảm tỷ lệ bỏ đồ bằng **Phí lưu kho + Gia hạn online**, bảo vệ pháp lý bằng **Nhật ký liên hệ 3 lần bắt buộc**, thu hồi vốn qua **Góc Thanh lý / Kệ 2hand** | Nâng cấp từ `vw_CanhBaoDoQuaHan` và nối doanh thu thanh lý vào **P&L** |

---

## 2. Sơ Đồ Mở Rộng Lược Đồ CSDL (T-SQL-First)

Schema có **42 bảng = 39 bảng sau V005 + `NHOMDICHVU`, `DONGIATB2B`, `CHITIETBANGKEB2B`**. Không đóng băng 15 bảng/cột v1. `01_create_database_and_tables.sql` và V001–V005 là bootstrap lịch sử; V006 là schema cuối. Khởi tạo mới chạy 01 → V001…V006 → 02…06 → seed. Nâng cấp bỏ qua mọi migration đã có trong `LICHSUMIGRATION` trước khi gửi SQL để tránh tham chiếu cột đã xóa. Danh sách đủ cột vật lý của 42 bảng nằm trong [BCNF_SCHEMA.md](BCNF_SCHEMA.md); [từ điển schema](../.agents/skills/sqlserver-schema-and-tsql/references/schema-dictionary.md) giải thích các thay đổi chính.

Chỉ tiêu dẫn xuất chỉ đọc qua Views; Functions cung cấp công thức dùng chung. Snapshot giá/sàn trên chi tiết đơn và số liệu chứng từ đã chốt vẫn được lưu. Không ghi trực tiếp các cột chỉ có trong view vào bảng nguồn.

```mermaid
erDiagram
    NHOMDICHVU ||--o{ DICHVU : "don vi theo nhom"
    KHACHHANG ||--o| TAIKHOANTHANHVIEN : "tich diem & vi"
    TAIKHOANTHANHVIEN ||--o{ GIAODICHVI : "so cai vi"
    KHACHHANG ||--o{ DANGKYGOIGIAT : "mua goi thang"
    GOIDICHVU ||--o{ DANGKYGOIGIAT : "loai goi"
    KHACHHANG ||--o{ HOPDONGB2B : "doi tac B2B"
    HOPDONGB2B ||--o{ BANGGIAB2B : "gia rieng"
    DICHVU ||--o{ BANGGIAB2B : "dich vu ap dung"
    DONGIATSAY ||--o| DONGIATB2B : "don lo B2B"
    HOPDONGB2B ||--o{ DONGIATB2B : "hop dong"
    DONGIATB2B ||--o| CHITIETBANGKEB2B : "don da vao bang ke"
    BANGKECONGNOB2B ||--o{ CHITIETBANGKEB2B : "chi tiet"
    HOPDONGB2B ||--o{ BANGKECONGNOB2B : "chot cong no ky"

    DONGIATSAY ||--o| DANHGIADICHVU : "danh gia 1-5 sao"
    DONGIATSAY ||--o{ APDUNGKHUYENMAI : "ma giam gia"
    KHUYENMAI ||--o{ APDUNGKHUYENMAI : "voucher"
    DONGIATSAY ||--o{ GIAHANLUUKHO : "phi luu kho"
    DONGIATSAY ||--o{ LICHSULIENHEQUAHAN : "bang chung 3 lan"
    DONGIATSAY ||--o{ SANPHAMTHANHLY : "hang thanh ly"

    DOTXULYDOTON ||--o{ SANPHAMTHANHLY : "dot xu ly"
    SANPHAMTHANHLY ||--o| DONBANTHANHLY : "ban ke 2hand"

    NHANVIEN ||--o| CAUHINHLUONG : "muc luong & hoa hong"
    NHANVIEN ||--o{ CHAMCONGCA : "cham cong"
    CA ||--o{ CHAMCONGCA : "MaCa; ca truc ghep qua view"
    NHANVIEN ||--o{ BANGLUONGTHANG : "chot luong thang"
```

### Cấu trúc và mô hình đọc sau V006
1. `DONGIATSAY`:
   - `MaTraCuu VARCHAR(32) NULL` (unique filtered index — token ngẫu nhiên in trong QR phiếu dán giỏ).
   - Không còn `MaHopDong`, `MaBangKe`: quan hệ nằm trong `DONGIATB2B`, `CHITIETBANGKEB2B`; `vw_DonGiatSay_Nguon` ghép lại để đọc.
   - Gói tháng liên kết qua `SUDUNGGOIGIAT`; hash chống retry nằm trong `YEUCAULAPDON_IDEMPOTENCY`, không phải cột đơn giặt.
   - `N'Ghi nợ B2B'` chỉ áp dụng cho đơn có quan hệ hợp đồng hợp lệ, kiểm tra qua SP/Trigger; khách B2C vẫn không ghi nợ.
2. `KHACHHANG`:
   - `LoaiKhachHang NVARCHAR(20) NOT NULL DEFAULT N'Cá nhân'` (`Cá nhân` | `Doanh nghiệp B2B`).
   - `MaSoThue VARCHAR(20) NULL`, `Email VARCHAR(120) NULL`.
3. `dbo.LICHSUMIGRATION`:
   - Bảng hạ tầng theo dõi phiên bản migration (`PhienBan`, `TenFile`, `ThoiDiemApDung`) để chạy nâng cấp CSDL đang có dữ liệu lặp lại an toàn.
4. `DICHVU` không còn `DonViTinh`; FK `NhomDichVu` tham chiếu `NHOMDICHVU (NhomDichVu PK, DonViTinh)`. Đọc qua `vw_DichVu`.
5. `CHITIETDONGIAT` lưu snapshot `DonGiaApDung`, `MucGiaToiThieuApDung`. Dòng Kg có lượng > 0 tính `MAX(ROUND(SoLuong * DonGiaApDung, 0), MucGiaToiThieuApDung)`; lượng 0 tính 0. Đổi giá niêm yết/hợp đồng không đổi hai snapshot cũ. V006 backfill giá sàn từ hợp đồng nếu có, nếu không lấy giá dịch vụ hiện có; không thể khôi phục lịch sử giá sàn B2B đã mất.
6. Các trường dẫn xuất được chuyển sang `vw_TaiKhoanThanhVien`, `vw_GiaHanLuuKho`, `vw_DonBanThanhLy`, `vw_ChiPhiVanHanh`, `vw_BangLuongThang`, `vw_BangKeCongNoB2B`, `vw_ChamCongCa`; xem bảng ánh xạ trong từ điển schema.

---

## 3. Đặc Tả Chi Tiết 5 Trụ Cột Chức Năng

### Trụ cột 1: Cổng Khách hàng (Customer Portal)
- **Đường dẫn công khai:** `/portal` (Mobile-first, không cần cài app).
- **Tính năng cốt lõi:**
  1. **Tra cứu tiến độ đơn realtime:** Quét QR trên phiếu dán giỏ (`/portal/track/:maTraCuu`) hoặc nhập SĐT + OTP 6 số / 4 số cuối để xem trạng thái từng bước (`Tiếp nhận` → `Đang giặt` → `Đang sấy/là` → `Chờ trả hàng` → `Đã trả`), khối lượng cân thực tế sau giặt, giá sàn áp dụng, phí ship, phí lưu kho (nếu có).
  2. **Đặt lịch lấy đồ tại nhà online:** Khách chọn khung giờ hẹn lấy, địa chỉ tại TP. Huế, nhóm dịch vụ dự kiến → tạo yêu cầu chờ quầy xác nhận & điều phối Shipper vào `YEUCAUGIAONHAN`.
  3. **Lịch sử giặt & Đánh giá dịch vụ (`DANHGIADICHVU`):** Chấm 1–5 sao, chọn thẻ nhận xét nhanh (Thơm sạch / Giao đúng hẹn / Nhân viên thân thiện / Cần cải thiện) sau khi hoàn tất đơn.
  4. **Gia hạn lưu kho & Góc 2hand:** Xem cảnh báo đơn sắp tính phí lưu kho, bấm gửi yêu cầu gia hạn giữ đồ; duyệt danh mục đồ sạch đang bán thanh lý tại **Góc Thanh lý 2hand**.
- **Bảo mật bắt buộc:** Không bao giờ tra ra SĐT/Địa chỉ đầy đủ chỉ từ mã đơn tuần tự `DG...`; bắt buộc dùng `MaTraCuu` ngẫu nhiên hoặc phiên OTP; áp dụng rate-limit cho endpoint tra cứu và đặt lịch.

### Trụ cột 2: Thành viên, Gói giặt tháng & Khuyến mãi (CRM / Loyalty)
- **Bảng dữ liệu mới:**
  - `TAIKHOANTHANHVIEN (MaKhachHang PK/FK, DiemTichLuy, SoDuVi, NgayCapNhat)`
  - `GIAODICHVI (MaGiaoDich PK, MaKhachHang FK, LoaiGiaoDich, SoTien, SoDiemThayDoi, MaDonGiat FK NULL, ThoiDiem, MaCaLamViec FK NULL, GhiChu)` — sổ cái bất biến (append-only).
  - `GOIDICHVU (MaGoi PK, TenGoi, SoKgDinhMuc, SoNgayHieuLuc, GiaBan, TrangThaiApDung)` — VD: *Gói Sinh viên 25kg / 30 ngày — 320.000đ*, *Gói Gia đình 50kg / 45 ngày — 590.000đ*.
  - `DANGKYGOIGIAT (MaDangKyGoi PK, MaKhachHang FK, MaGoi FK, NgayBatDau, NgayHetHan, SoKgBanDau, SoKgConLai, TrangThai, MaCaLamViec FK)`
  - `KHUYENMAI (MaKhuyenMai PK, MaCode UNIQUE, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa, DonToiThieu, KhungGioApDung, NgayBatDau, NgayKetThuc, GioiHanLuot, DaSuDung, TrangThai)`
  - `APDUNGKHUYENMAI (MaDonGiat FK, MaKhuyenMai FK, SoTienGiam)`
- **Quy tắc T-SQL:**
  - Khi thanh toán bằng **Gói giặt tháng** hoặc **Ví trả trước**, SP khóa dòng `WITH (UPDLOCK, HOLDLOCK)` để chống trừ âm số kg / số dư khi bấm đúp.
  - Nếu khách dùng gói kg nhưng khối lượng đơn vượt `SoKgConLai`, hệ thống trừ hết phần gói còn lại và chỉ thu tiền phần kg phụ trội.
  - Tích điểm tự động theo quy đổi cấu hình (VD: `10.000đ = 1 điểm`), nâng hạng tự động (`Đồng` → `Bạc` → `Vàng`).

### Trụ cột 3: Giặt hợp đồng B2B (Khách sạn, Homestay, Spa tại Huế)
- **Bảng dữ liệu mới:**
  - `HOPDONGB2B (MaHopDong PK, MaKhachHang FK, SoHopDong UNIQUE, TenDonVi, ChuKyDoiSoat, NgayChotSo, HanMucCongNo, NgayBatDau, NgayKetThuc, TrangThaiHopDong, GhiChu)`
  - `BANGGIAB2B (MaHopDong FK, MaDichVu FK, DonGiaHopDong, MucGiaToiThieuHopDong, NgayHieuLuc)`
  - `BANGKECONGNOB2B (MaBangKe PK, MaHopDong FK, TuNgay, DenNgay, TongTienDichVu, TongPhiGiaoNhan, TongPhaiThu, HanThanhToan, ThoiDiemChot, MaNhanVienChot FK)`
- **Quy tắc T-SQL:**
  - Khi lập đơn chọn đối tác B2B, `sp_LapDonGiatB2B` ưu tiên tra `BANGGIAB2B.DonGiaHopDong` trước `DICHVU.DonGiaNiemYet` rồi sao chép vào `CHITIETDONGIAT.DonGiaApDung` cùng `MucGiaToiThieuApDung` (snapshot giá và sàn).
  - Kiểm tra **Hạn mức công nợ (`HanMucCongNo`)** qua SP trước khi cho tạo thêm đơn ghi nợ mới; nếu vượt hạn mức thì cảnh báo Chủ tiệm duyệt hoặc yêu cầu tất toán kỳ cũ.
  - Cuối kỳ (tuần/tháng), `sp_ChotBangKeCongNoB2B` gom toàn bộ đơn B2B hoàn tất trong kỳ vào `BANGKECONGNOB2B` và hỗ trợ xuất **Bảng kê đối soát in/PDF** giao kế toán khách sạn/homestay.

### Trụ cột 4: Tài chính P&L, Chấm công & Lương/Hoa hồng (Finance & HR)
- **Bảng dữ liệu mới:**
  - `CHIPHIVANHANH (MaChiPhi PK, NhomChiPhi, TenKhoanChi, SoTien, NgayChi, PhuongThucChi, SoChungTu, GhiChu, MaNhanVienGhiNhan FK)` — nhóm chi: `Mặt bằng`, `Điện`, `Nước`, `Bảo trì máy`, `Marketing`, `Khác`.
  - `CAUHINHLUONG (MaNhanVien PK/FK, LuongCoBan, DonGiaMoiCa, TyLeHoaHongDon, HoaHongMoiLuotShip, NgayHieuLuc)`
  - `CHAMCONGCA (MaChamCong PK, MaNhanVien FK, MaCa FK, NgayLamViec, GioVao, GioRa, TrangThaiCong, GhiChu)`
  - `BANGLUONGTHANG (MaBangLuong PK, ThangNam, MaNhanVien FK, SoCaLam, LuongTheoCa, TienHoaHong, ThuongKhac, KhauTruChenhLechKet, KhauTruKhac, TrangThaiDuyet, ThoiDiemThanhToan)`
- **Views & SP trọng tâm:**
  - `vw_BaoCaoPnLThang`: Tổng hợp doanh thu theo kỳ (Đơn B2C đã thanh toán + Gói tháng đã bán + Công nợ B2B đã thu/phát sinh + Phí lưu kho + Doanh thu Kệ 2hand) **trừ** (Phiếu nhập vật tư đã duyệt + `CHIPHIVANHANH` + `SUCOBOITHUONG` đã duyệt + `BANGLUONGTHANG`) → ra **Lãi gộp**, **Lãi ròng** và **Biên lợi nhuận (%)**.
  - `sp_TinhBangLuongThang`: Tự động đếm số ca làm việc từ `CALAMVIEC` + `CHAMCONGCA`, cộng hoa hồng shipper theo lượt `YEUCAUGIAONHAN` hoàn thành, tự đối chiếu tổng chênh lệch âm của két tiền mặt trong `CALAMVIEC` để Chủ tiệm xem xét khấu trừ minh bạch.

### Trụ cột 5: Xử lý đồ tồn quá hạn chuyên nghiệp (ngoài Từ thiện)
Giải quyết triệt để bài toán tồn kho quần áo bỏ quên theo **3 lớp bảo vệ liên hoàn**:

#### Lớp 1 — Phí lưu kho & Gia hạn giữ đồ (`GIAHANLUUKHO`)
- `GIAHANLUUKHO (MaGiaHan PK, MaDonGiat FK, TuNgay, DenNgay, PhiLuuKho, TrangThaiThanhToan, KenhYeuCau, ThoiDiemTao, MaCaLamViec FK NULL)`
- **Hàm `fn_TinhPhiLuuKho(@MaDonGiat, @NgayTinh)`:**
  - Miễn phí **30 ngày đầu** kể từ thời điểm đơn chuyển sang `Chờ trả hàng`.
  - Sau 30 ngày đến trước khi trả/xử lý: tính lũy tiến theo tuần (mặc định `5.000đ/tuần`, tối đa không vượt quá trần cấu hình hoặc chuyển sang gia hạn theo gói 30/60/90 ngày).
  - Hiển thị công khai số tiền lưu kho dự kiến ngay trên **Cổng Khách hàng** và cho phép khách đóng phí gia hạn giữ đồ online để không bị đưa vào diện thanh lý.

#### Lớp 2 — Nhật ký bằng chứng liên hệ khách chống tranh chấp (`LICHSULIENHEQUAHAN`)
- `LICHSULIENHEQUAHAN (MaLienHe PK, MaDonGiat FK, LanThu, KenhLienHe, ThoiDiemLienHe, KetQuaLienHe, GhiChu, DuongDanBangChung, MaNhanVien FK)`
- `KenhLienHe`: `Gọi điện`, `Zalo`, `SMS`, `Email`.
- `KetQuaLienHe`: `Khách hẹn lấy`, `Khách xin gia hạn`, `Không nghe máy`, `Thuê bao/Sai số`, `Khách xác nhận bỏ đồ`.
- **Cơ chế khóa cứng tại SQL Server (Trigger / SP Gate):**
  - Trước khi cho phép đưa bất kỳ đơn tồn quá **365 ngày** nào vào `DOTXULYDOTON` / `SANPHAMTHANHLY`, `sp_TaoDotXuLyDoTon` kiểm tra bắt buộc:
    1. `DATEDIFF(DAY, ThoiDiemTao, GETDATE()) >= 365` (và `ThoiDiemTraDo IS NULL`, không còn gia hạn lưu kho hiệu lực).
    2. Có **ít nhất 3 bản ghi** trong `LICHSULIENHEQUAHAN` thuộc ít nhất **3 ngày khác nhau** (hoặc có bản ghi `Khách xác nhận bỏ đồ` kèm bằng chứng).
  - Nếu chưa đủ 3 lần liên hệ → SQL Server `THROW 50081` chặn thao tác và báo rõ số lần liên hệ còn thiếu!

#### Lớp 3 — Đợt xử lý đa đầu ra & Góc Thanh lý / Kệ 2hand
- `DOTXULYDOTON (MaDotXuLy PK, NgayLap, MaNhanVienLap FK, MaChuTiemDuyet FK NULL, TrangThaiDuyet, GhiChu)`
- `SANPHAMTHANHLY (MaSanPhamTL PK, MaDotXuLy FK, MaDonGiat FK, HinhThucXuLy, TenMoTaMonDo, PhanLoaiDo, HinhAnhUrl, GiaNiemYetTL, KhoiLuongKg NULL, TrangThaiBan, DonViNhanTuThien NULL, ThoiDiemCapNhat)`
  - `HinhThucXuLy` gồm 4 đầu ra minh bạch:
    1. `N'Bán thanh lý 2hand'` — Đồ sạch, còn mới: niêm yết đồng giá (VD: `20.000đ`, `35.000đ`, `50.000đ`), hiển thị trên **Góc Thanh lý 2hand** tại Cổng Khách hàng và tại quầy POS.
    2. `N'Bán tái chế vải'` — Đồ cũ sờn: gom bán theo kg cho cơ sở tái chế/giẻ lau công nghiệp.
    3. `N'Từ thiện'` — Trao tặng tổ chức/chuyến thiện nguyện tại Huế (lưu tên đơn vị nhận).
    4. `N'Tiêu hủy'` — Đồ rách nát, ẩm mốc không thể sử dụng (chỉ khóa sổ sau khi Chủ tiệm duyệt biên bản).
- `DONBANTHANHLY (MaDonTL PK, MaSanPhamTL FK UNIQUE, SoTienThu, PhuongThucThanhToan, ThoiDiemBan, MaKhachMua FK NULL, TenKhachMua, SoTienBuPhiGiatCu, MaCaLamViec FK, MaNhanVienBan FK)`
  - **Đối trừ tài chính tự động trong `sp_BanSanPhamThanhLy`:**
    - Khóa dòng `SANPHAMTHANHLY WITH (UPDLOCK, HOLDLOCK)` để chống bán trùng 1 món cho 2 khách.
    - Tự tính khoản phí giặt + lưu kho chưa thu của `MaDonGiat` gốc: ưu tiên hạch toán `SoTienBuPhiGiatCu` để tất toán công nợ đơn tồn, phần dư đọc thành `vw_DonBanThanhLy.SoTienDoanhThuPhu` và tự động chảy vào `vw_BaoCaoPnLThang` + `CALAMVIEC.SoTienTheoSo` (nếu khách mua bằng tiền mặt tại quầy).

---

## 4. Lộ Trình Triển Khai Chia Phase (Phased Roadmap)

| Phase | Phạm vi triển khai | Kết quả bàn giao (Deliverables) | Tiêu chí nghiệm thu (DoD) |
| :---: | :--- | :--- | :--- |
| **Phase 0** | **Nền tảng Migration & Sửa P1 v1** (từ `PROJECT_REVIEW.md`) | `database/migrations/` + `LICHSUMIGRATION`, `setup_db.ps1 -Migrate`, payload-hash chống retry trùng mã, sửa các lỗi P2 UI/Shipper | Nâng cấp bản sao CSDL v1 chạy lặp 2 lần không lỗi; 100% E2E pass |
| **Phase 1** | **Trụ cột 5 (Đồ tồn quá hạn + Lưu kho + Liên hệ 3 lần + Kệ 2hand)** | Tables + `fn_TinhPhiLuuKho` + Trigger/SP chặn < 3 lần liên hệ + UI Chủ tiệm/POS duyệt đợt xử lý & bán kệ 2hand | Test SQL chặn thanh lý khi mới liên hệ 2 lần; bán 2hand đồng thời chỉ 1 giao dịch thành công |
| **Phase 2** | **Trụ cột 1 (Cổng Khách hàng) + Trụ cột 2 (Thành viên, Gói tháng & Voucher)** | Public Portal `/portal` (QR tracking, đặt lịch, gia hạn lưu kho, đánh giá, Kệ 2hand) + Ví/Điểm/Gói kg/Voucher + Rate-limit & OTP | Quét QR không lộ PII thừa; mua gói & trừ kg khi cân hoạt động atomic; responsive 375px đạt chuẩn |
| **Phase 3** | **Trụ cột 3 (Giặt hợp đồng B2B)** | Hợp đồng KS/Homestay/Spa, bảng giá riêng, hạn mức công nợ, chốt bảng kê định kỳ & in/xuất PDF | Đơn B2B lấy đúng giá hợp đồng, chặn vượt hạn mức nợ, khách B2C vẫn bị khóa ghi nợ |
| **Phase 4** | **Trụ cột 4 (Tài chính P&L, Chấm công & Lương/Hoa hồng)** | Chi phí vận hành, `vw_BaoCaoPnLThang`, chấm công 3 ca nối `CALAMVIEC`, tính lương + hoa hồng + chênh lệch két | Dashboard Chủ tiệm hiển thị Lãi ròng thực khớp 100% sổ cái; bảng lương tháng đối soát đúng từng ca |

---

## 5. Yêu Cầu Kiểm Thử & Bảo Mật Khi Triển Khai v2

- **SQL Server:** Mọi thay đổi v2 đi qua script migration idempotent trong `database/migrations/` tuân thủ `.agents/skills/sqlserver-migrations-and-tuning/SKILL.md`.
- **Backend API:** Mọi endpoint public (`/api/portal/*`) và đối tác (`/api/b2b/*`) áp dụng nghiêm ngặt `.agents/skills/express-api-security/SKILL.md` (rate-limit, anti-IDOR, không lộ PII qua mã tuần tự).
- **Frontend & QA:** Kiểm thử E2E luồng SQL–API–UI theo `.agents/skills/e2e-testing-patterns/SKILL.md` và đo responsive 375px / 1280px bằng workspace MCP `evo-laundry-mcp-chrome-devtools`.

## Giới hạn chuẩn hóa và nâng cấp

Không khẳng định cả 42 bảng đều đạt BCNF: `GIAODICHVI` còn phụ thuộc chủ sở hữu có điều kiện khi gắn đơn, và các snapshot chứng từ có ngữ nghĩa lịch sử riêng. V006 preflight từ chối quan hệ B2B/chấm công hoặc các dòng dẫn xuất không nhất quán (thu bảng kê, kỳ kế toán, số tuần, hạng thành viên, thực lĩnh); cần đối soát trước khi nâng cấp.

Tiền mặt theo sổ bao gồm các nguồn thu v2: đơn giặt, nạp ví, bán gói, lưu kho, bán thanh lý và thu bảng kê B2B, gắn đúng ca mở; không đếm lại lần thanh toán bằng ví/gói.
