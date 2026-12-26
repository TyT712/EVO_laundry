---
name: sqlserver-migrations-and-tuning
description: >-
  Idempotent Microsoft SQL Server (T-SQL) migration patterns, live-DB upgrade
  safety, concurrency locking (UPDLOCK/HOLDLOCK), and query/index optimization
  for EVO Laundry (29-table 100% BCNF schema) on .\SQLEXPRESS. Activate whenever
  evolving the database schema, writing migration scripts, upgrading an existing
  database without losing data, adding indexes, or tuning P&L, B2B, and POS
  queries.
---

# SQL Server Migrations & Performance Tuning (EVO Laundry)

## 1. Quy Tắc Vàng: Cài Mới và Nâng Cấp In-Place Phải Hội Tụ

Mọi thay đổi cấu trúc CSDL EVO Laundry (**29 bảng · 255 cột · 42 FK — 100% BCNF**) phải hội tụ về cùng một lược đồ ở cả hai kịch bản:
1. **Fresh install (`setup_db.ps1 -Force`):** Chạy `01_create_database_and_tables.sql` → `02_functions.sql` → `03_views.sql` → `04_triggers.sql` → `05_stored_procedures.sql` → `06_security_roles.sql` → `07_seed_data.sql`.
2. **Cập nhật đối tượng không mất dữ liệu (`setup_db.ps1 -ApplyObjectsOnly`):** Nạp lại `02..06` trực tiếp trên CSDL đang chạy.
3. **Nâng cấp cấu trúc (`setup_db.ps1 -Migrate`):** Chạy script migration idempotent trong `database/migrations/` (bảo toàn toàn bộ dữ liệu thật), sau đó tái áp dụng `02..06`.

## 2. Mẫu Viết Migration T-SQL Idempotent

1. **Bảo vệ tồn tại khi tạo bảng / cột:**
   - Bảng mới: `IF OBJECT_ID(N'dbo.BANG_MOI', N'U') IS NULL BEGIN CREATE TABLE ... END`
   - Cột mới: `IF COL_LENGTH(N'dbo.TEN_BANG', N'TenCot') IS NULL BEGIN ALTER TABLE ... ADD ... END`
2. **Backfill & Preflight trước khi siết ràng buộc:**
   - Thêm cột nullable / bảng đích → backfill dữ liệu cũ → chạy kiểm tra bất nhất (`IF EXISTS (...) THROW ...`) → áp `NOT NULL` / `UNIQUE` / `FK` → mới bỏ cột cũ.
3. **CHECK / FK / Index an toàn:** Luôn kiểm tra `sys.check_constraints`, `sys.foreign_keys`, `sys.indexes` theo tên trước khi thêm/xóa.
4. **Cờ `QUOTED_IDENTIFIER ON`:** Mọi script có tạo hoặc thao tác bảng chứa Filtered Index bắt buộc bật `SET QUOTED_IDENTIFIER ON;` và chạy `sqlcmd` với cờ `-I`.

## 3. Khóa Đồng Thời & Chống Race Condition (`UPDLOCK, HOLDLOCK`)

Mọi Stored Procedure ghi dữ liệu nhiều bước phải mở bằng `SET NOCOUNT ON; SET XACT_ABORT ON;` và khóa dòng cha bằng `WITH (UPDLOCK, HOLDLOCK)` trước khi đọc-rồi-ghi:

- **Thanh toán vs Hủy đơn / Đổi điểm / Áp Voucher:** Khóa `DONGIATSAY`, `KHACHHANG`, `KHUYENMAI` trước khi trừ điểm hoặc tăng số lượt dùng voucher.
- **Claim lượt giao nhận Shipper:** Khóa `YEUCAUGIAONHAN` trong `sp_NhanLuotGiaoNhan` chống 2 Shipper cùng nhận 1 lượt.
- **Xuất vật tư & Bán Kệ 2hand:** Khóa `VATTU` hoặc `THANHLYDOTON` chống xuất âm kho hoặc bán trùng món 2hand.
- **Hạn mức B2B & Thu bảng kê:** Khóa `HOPDONGB2B` (`SQL_50332`) khi lập đơn lô và khóa `BANGKECONGNOB2B` khi thu tiền từng phần/toàn phần.
- **Idempotency tạo đơn:** Dùng Filtered Unique Index trên `DONGIATSAY(MaIdempotency) WHERE MaIdempotency IS NOT NULL`.

## 4. Chiến Lược Chỉ Mục (30 Non-PK Indexes: 8 UNIQUE · 8 Filtered · 14 Non-Unique)

1. **Filtered Unique Indexes tiêu biểu:**
   - `KHACHHANG (SoDienThoai) WHERE SoDienThoai IS NOT NULL` (cho phép nhiều khách vãng lai `NULL`, cấm trùng SĐT).
   - `DONGIATSAY (MaIdempotency) WHERE MaIdempotency IS NOT NULL` và `DONGIATSAY (MaTraCuu) UNIQUE`.
   - `SODIACHIKHACHHANG (MaKhachHang) WHERE LaMacDinh = 1` (tối đa 1 địa chỉ mặc định/khách).
   - `CALAMVIEC` / `YEUCAUGIAONHAN` filtered indexes đảm bảo ràng buộc trạng thái hoạt động duy nhất.
2. **Performance Indexes cho POS, Shipper, B2B & P&L:**
   - `DONGIATSAY` theo `(TrangThaiDon, ThoiDiemTao DESC)` và `(ThoiDiemTao) WHERE ThoiDiemTraDo IS NULL` cho đồ tồn quá hạn.
   - `YEUCAUGIAONHAN` theo `(MaNhanVien, TrangThaiGiaoNhan, ThoiGianHen)` và `LICHSUGIAONHAN (MaYeuCauGiaoNhan, ThoiDiemCapNhat)`.
   - `DONGIATB2B (MaHopDong)`, `CHITIETBANGKEB2B (MaBangKe)`, `DAIDIENB2B (SoDienThoai)` và `CHIPHIVANHANH (NgayChi DESC, NhomChiPhi)`.

## 5. Quy Trình Kiểm Chứng (`sqlcmd` + UTF-8)

- Luôn truyền `-S .\SQLEXPRESS -E -C -I -f 65001`.
- Kiểm thử trên CSDL cô lập trước khi áp dụng lên `EVO_Laundry`:
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\database\setup_db.ps1 -DatabaseName EVO_MigrationTest -RunVerification
  ```
