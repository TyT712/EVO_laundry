---
name: sqlserver-migrations-and-tuning
description: >-
  Idempotent Microsoft SQL Server (T-SQL) migration patterns, live-DB upgrade
  safety (V001–V006), skip-applied runner discipline, concurrency locking, and
  query/index optimization for EVO Laundry on .\SQLEXPRESS. Activate whenever
  evolving the database schema, writing migration scripts, upgrading an existing
  database without losing data, adding indexes, or tuning P&L, B2B, and POS
  queries.
---

# SQL Server Migrations & Performance Tuning (EVO Laundry)

## 1. Golden Rule: Fresh Install and Live Upgrade Must Converge

Mọi thay đổi cấu trúc CSDL EVO Laundry phải hội tụ về cùng một lược đồ cuối (**42 bảng sau V006**) ở cả hai kịch bản:
1. **Fresh install:** Chạy `01_create_database_and_tables.sql` → `migrations/V001…V006` → `02_functions.sql` → `03_views.sql` → `04_triggers.sql` → `05_stored_procedures.sql` → `06_security_roles.sql` → `07_seed_data.sql`.
2. **In-place upgrade (`setup_db.ps1 -Migrate`):** Chạy tuần tự các file trong `database/migrations/V###__*.sql` chưa có trong `dbo.LICHSUMIGRATION` trên CSDL đang có dữ liệu thật — **không xóa bảng, không mất dữ liệu**, rồi tái áp dụng `02..06`.

> **Bắt buộc sau V006 (Skip-Before-Send):** Runner (`database/setup_db.ps1`) kiểm tra `dbo.LICHSUMIGRATION` **trước khi gửi file SQL** vào `sqlcmd` và bỏ qua mọi phiên bản đã áp dụng. Điều này tránh lỗi biên dịch T-SQL nếu một migration lịch sử (`V001`–`V005`) tham chiếu cột đã bị `V006` xóa bỏ (VD: `DICHVU.DonViTinh`, `DONGIATSAY.MaHopDong/MaBangKe`).

## 2. Idempotent T-SQL Migration Patterns

1. **Tạo bảng / cột có bảo vệ tồn tại:**
   - Bảng mới: `IF OBJECT_ID(N'dbo.BANG_MOI', N'U') IS NULL BEGIN CREATE TABLE ... END`
   - Cột mới: `IF COL_LENGTH(N'dbo.TEN_BANG', N'TenCot') IS NULL BEGIN ALTER TABLE ... ADD ... END`
2. **Backfill & Preflight TRƯỚC khi khóa `NOT NULL` / `UNIQUE` / xóa cột:**
   - Thêm cột nullable hoặc bảng đích → backfill dữ liệu cũ theo lô xác định → chạy **preflight kiểm tra bất nhất** (`IF EXISTS (...) THROW ...` từ chối nâng cấp nếu dữ liệu dẫn xuất/quan hệ lệch để đối soát trước, như mẫu `V006__bcnf_normalization.sql`) → áp `NOT NULL` / `UNIQUE` / `FK` → mới bỏ cột cũ.
3. **CHECK / FK / Index an toàn:**
   - Kiểm tra `sys.check_constraints`, `sys.foreign_keys`, `sys.indexes` theo tên trước khi tạo hoặc xóa.
4. **Theo dõi phiên bản (`dbo.LICHSUMIGRATION`):**
   - Cột thực tế: `(PhienBan, TenFile, ThoiDiemApDung)`. Mỗi migration tự ghi bản ghi `PhienBan` (`'V001'`…`'V006'`) ở cuối file nếu chưa tồn tại.
5. **Nâng cấp mật khẩu:** Không giả định dữ liệu cũ đã dùng `bcrypt`; dùng `backend/scripts/migrate_passwords.mjs` khi nâng cấp từ mật khẩu cũ.

## 3. Concurrency & Race-Condition Safety (Financial & Inventory)

Mọi Stored Procedure có giao dịch ghi dữ liệu phải mở bằng `SET NOCOUNT ON; SET XACT_ABORT ON;` và khóa dòng cha bằng `WITH (UPDLOCK, HOLDLOCK)` trước khi đọc-rồi-ghi:

- **Thanh toán vs Hủy đơn:** Khóa dòng `DONGIATSAY` trước khi kiểm tra ma trận trạng thái.
- **Xuất vật tư & Bán Kệ 2hand:** Khóa dòng `VATTU` (`SQL_50020`) hoặc `SANPHAMTHANHLY` (`SQL_50286`) để 2 giao dịch đồng thời không bán trùng 1 món hoặc xuất âm kho.
- **Ví thành viên & Gói giặt tháng:** Khóa `TAIKHOANTHANHVIEN` (`SQL_50301`) hoặc `DANGKYGOIGIAT` (`SQL_50307`) trước khi kiểm tra số dư/số Kg còn lại và khấu trừ.
- **Hạn mức B2B & Thanh toán bảng kê:** Khóa `HOPDONGB2B` (`SQL_50332`) khi lập đơn lô và khóa `BANGKECONGNOB2B` (`SQL_50335`/`50336`) khi ghi nhận thanh toán từng phần/toàn phần.
- **Idempotent tạo đơn:** Kiểm tra `MaYeuCauClient` + dấu vân tay `HASHBYTES('SHA2_256', ...)` trong `YEUCAULAPDON_IDEMPOTENCY`; trả lại đơn cũ nếu payload trùng khớp, ngược lại **`THROW 50108`** (`409 Conflict`).

## 4. Indexing Strategy for POS, Portal, B2B & P&L

Thiết kế nonclustered index có chọn lọc (kèm `INCLUDE` giảm key lookup):
1. **POS & Cổng Khách hàng:**
   - `KHACHHANG (SoDienThoai) WHERE SoDienThoai IS NOT NULL`
   - `DONGIATSAY (MaTraCuu) UNIQUE` (`UX_DONGIATSAY_MaTraCuu`)
   - `DONGIATSAY (TrangThaiDon, ThoiDiemTao DESC) INCLUDE (MaKhachHang, TrangThaiThanhToan, MaCaLamViec)`
2. **Hàng đợi Shipper (phân trang ổn định):**
   - `YEUCAUGIAONHAN (MaNhanVien, TrangThaiGiaoNhan, ThoiGianHen, ThoiDiemCapNhat, MaYeuCauGiaoNhan)`
3. **B2B, Đối soát ca & P&L tháng:**
   - `DONGIATB2B (MaHopDong)` và `CHITIETBANGKEB2B (MaBangKe)` (V006)
   - `THANHTOANBANGKEB2B (MaCaLamViec, PhuongThucThanhToan, ThoiDiemThu DESC) INCLUDE (SoTienThanhToan, MaBangKe)`
   - `CHIPHIVANHANH (NgayChi DESC, NhomChiPhi) INCLUDE (SoTien, TenKhoanChi, PhuongThucChi)`
4. **Đồ tồn quá hạn & Khóa 3 ngày liên hệ:**
   - `DONGIATSAY (ThoiDiemTao) WHERE ThoiDiemTraDo IS NULL`
   - `LICHSULIENHEQUAHAN (MaDonGiat, ThoiDiemLienHe)`

## 5. Verification Protocol (`sqlcmd` + UTF-8)

- Luôn chạy `sqlcmd` với `-S .\SQLEXPRESS -E -C -f 65001`.
- Kiểm thử trên CSDL cô lập (VD: `EVO_MigrationTest`) cả **cài mới** (`setup_db.ps1 -RunVerification`), **nâng cấp lặp lại** (`setup_db.ps1 -Migrate` chạy 2 lần liên tiếp không lỗi), kiểm chứng chuẩn hóa (`database/test_bcnf.sql`), và dọn sạch CSDL test sau khi xác nhận đạt 100%.
