---
name: sqlserver-schema-and-tsql
description: >-
  Guides designing, writing, modifying, and testing Microsoft SQL Server (T-SQL)
  schemas, constraints, functions, views, triggers, stored procedures, and roles
  for the EVO Laundry 29-table 100% BCNF database. Activate whenever working on
  .sql files, querying .\SQLEXPRESS via sqlcmd, debugging SQL errors, or adding
  database logic.
---

# Kỹ năng Thiết kế & Lập trình SQL Server (T-SQL) — EVO Laundry

Sử dụng kỹ năng này mỗi khi viết hoặc chỉnh sửa mã T-SQL trong thư mục `database/` hoặc thực thi truy vấn kiểm thử trên SQL Server Express (`.\SQLEXPRESS`).

## 1. Lược Đồ Chuẩn Hiện Hành (29 Bảng · 255 Cột · 42 FK — 100% BCNF)

- Tra cứu đầy đủ 29 bảng và cột tại [schema-dictionary.md](./references/schema-dictionary.md).
- Quy mô đối tượng CSDL: **29 bảng · 255 cột · 42 FK · 73 CHECK · 8 UNIQUE · 8 Filtered Index (30 Non-PK Index) · 7 Functions · 21 Views · 15 Triggers · 59 Stored Procedures · 3 Database Roles (`Role_ChuTiem`, `Role_NhanVienQuay`, `Role_NhanVienGiaoHang`)**.
- Thứ tự khởi tạo chuẩn qua `database/setup_db.ps1`:
  `01_create_database_and_tables.sql` → `02_functions.sql` → `03_views.sql` → `04_triggers.sql` → `05_stored_procedures.sql` → `06_security_roles.sql` → `07_seed_data.sql`.
- **Chuẩn hóa BCNF & Snapshot chứng từ:**
  - `NHOMDICHVU (NhomDichVu PK, DonViTinh)` chứa đơn vị tính tách khỏi `DICHVU` (đọc ghép qua `vw_DichVu`).
  - `DONGIATB2B` và `CHITIETBANGKEB2B` tách quan hệ hợp đồng/bảng kê B2B khỏi `DONGIATSAY` (đọc ghép qua `vw_DonGiatSay_Nguon`).
  - `CHITIETDONGIAT` lưu snapshot giá lịch sử (`DonGiaApDung`, `MucGiaToiThieuApDung`); thay đổi bảng giá không làm đổi tiền đơn cũ.
  - Toàn bộ chỉ tiêu dẫn xuất (thành tiền, tổng thanh toán, đối soát ca, chấm công, bảng lương tháng, công nợ B2B, đồ tồn 3 lớp, P&L tháng) đọc qua **21 Views** & **7 Functions**, không lưu cột dư thừa trên bảng nguồn.

## 2. Quy Ước Viết T-SQL Chuẩn Đồ Án Hệ CSDL

### 2.1. Unicode Tiếng Việt & Kiểu Dữ Liệu
- Mọi cột văn bản tiếng Việt (`HoTen`, `TrangThaiDon`, `TenDichVu`, `GhiChu`...) dùng `NVARCHAR(...)`.
- **Bắt buộc** đặt tiền tố `N` trước mọi hằng chuỗi tiếng Việt trong `CHECK`, `DEFAULT`, `WHERE`, `INSERT`, `THROW` (ví dụ: `N'Chờ trả hàng'`, `N'Đã thanh toán'`).
- Tiền tệ VNĐ dùng `DECIMAL(14, 0)` hoặc `DECIMAL(12, 0)` (không dùng `FLOAT`). Khối lượng giặt (`SoLuong`) dùng `DECIMAL(10, 2)`. Mốc thời gian dùng `DATETIME2(0)`.

### 2.2. Mẫu Stored Procedure Giao Dịch An Toàn
Mọi Stored Procedure ghi dữ liệu nhiều bước phải bật `SET NOCOUNT ON; SET XACT_ABORT ON;`, khóa dòng cạnh tranh bằng `WITH (UPDLOCK, HOLDLOCK)` và bọc giao dịch chuẩn:

```sql
CREATE OR ALTER PROCEDURE dbo.sp_TenNghiepVu
    @MaDonGiat VARCHAR(20),
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;

        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1 FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
            WHERE MaDonGiat = @MaDonGiat
        )
            THROW 50120, N'Không tìm thấy mã đơn giặt sấy.', 1;

        -- Thực thi cập nhật dữ liệu...

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
```

### 2.3. Quy Tắc Viết Trigger An Toàn Tập Hợp (Set-Based)
- **Không giả định `inserted` / `deleted` chỉ có 1 dòng** — luôn xử lý tập hợp (`JOIN inserted i ON ...`).
- Trong Trigger ghi `NHATKYTHAOTAC`, lấy danh tính người thực hiện qua `COALESCE(TRY_CAST(SESSION_CONTEXT(N'MaNhanVien') AS VARCHAR(20)), i.MaNhanVien)`.

## 3. Thực Thi & Kiểm Chứng Bằng Script Hỗ Trợ

Luôn chạy `sqlcmd` với `-f 65001` (UTF-8) và `-I` (`QUOTED_IDENTIFIER ON` cho Filtered Index) thông qua script có sẵn:

```powershell
# Chạy một file .sql chuẩn UTF-8
powershell -ExecutionPolicy Bypass -File .\.agents\skills\sqlserver-schema-and-tsql\scripts\run-sql.ps1 -File .\database\03_views.sql

# Chạy truy vấn kiểm tra nhanh trên EVO_Laundry
powershell -ExecutionPolicy Bypass -File .\.agents\skills\sqlserver-schema-and-tsql\scripts\run-sql.ps1 -Query "SELECT * FROM dbo.vw_CanhBaoTonKhoVatTu"
```

## 4. Xác Minh Sau Khi Sửa SQL
1. Dùng `CREATE OR ALTER` cho Views, Functions, Triggers, Stored Procedures để đảm bảo chạy lại nhiều lần không lỗi.
2. Áp dụng lại đối tượng trên CSDL thử nghiệm cô lập kèm toàn bộ bộ kiểm thử SQL:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\database\setup_db.ps1 -DatabaseName EVO_Laundry_Test -RunVerification
   ```
3. Nếu thay đổi ảnh hưởng API/SP/View, chạy thêm bộ test Backend (`bcnf_contract.test.js`, `bcnf_api.test.js`, `e2e_flow.test.js`) với `$env:E2E_DB_NAME='EVO_Laundry_Test'`.
