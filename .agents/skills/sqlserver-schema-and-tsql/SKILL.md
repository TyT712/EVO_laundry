---
name: sqlserver-schema-and-tsql
description: >-
  Guides designing, writing, modifying, and testing Microsoft SQL Server (T-SQL)
  schemas, constraints, functions, views, triggers, stored procedures, and roles
  for the EVO Laundry database. Activate whenever working on .sql files, querying
  .\SQLEXPRESS via sqlcmd, debugging SQL errors, or adding database logic.
---

# Kỹ năng Thiết kế & Lập trình SQL Server (T-SQL) — EVO Laundry

Sử dụng kỹ năng này mỗi khi viết hoặc chỉnh sửa mã T-SQL trong thư mục `database/` hoặc thực thi truy vấn kiểm thử trên SQL Server Express (`.\SQLEXPRESS`).

## 1. Nguồn Tham Chiếu Lược Đồ Chuẩn

- Tra cứu [schema-dictionary.md](./references/schema-dictionary.md) và [đủ 42 bảng/cột vật lý](../../../docs/BCNF_SCHEMA.md): 39 bảng sau V005 cộng NHOMDICHVU, DONGIATB2B, CHITIETBANGKEB2B. Không đóng băng tên/cột 15 bảng v1.
- 01 và V001–V005 là bootstrap lịch sử; V006 xác lập schema cuối. Runner bỏ qua mọi migration đã áp dụng trước khi gửi SQL để tránh tham chiếu cột đã xóa.
- Chỉ tiêu dẫn xuất chỉ đọc qua Views; Functions cung cấp công thức. Không ghi cột chỉ có trong view vào bảng nguồn. Giữ snapshot chứng từ và cả DonGiaApDung/MucGiaToiThieuApDung trên CHITIETDONGIAT.
- V006 backfill giá sàn từ giá hợp đồng/dịch vụ hiện có, không khôi phục lịch sử sàn B2B đã mất. Preflight từ chối dòng dẫn xuất/quan hệ không nhất quán để đối soát trước khi nâng cấp.
- Không khẳng định toàn bộ 42 bảng đạt BCNF: GIAODICHVI còn phụ thuộc chủ sở hữu có điều kiện theo đơn và snapshot chứng từ có ngữ nghĩa lịch sử riêng.

## 2. Quy Ước Viết T-SQL Chuẩn Đồ Án Hệ CSDL

### 2.1. Unicode Tiếng Việt & Kiểu Dữ Liệu
- Mọi cột văn bản chứa tiếng Việt (`HoTen`, `TrangThaiDon`, `TenDichVu`, `GhiChu`...) dùng `NVARCHAR(...)`.
- **Bắt buộc** có tiền tố `N` trước mọi chuỗi hằng tiếng Việt trong `CHECK`, `DEFAULT`, `WHERE`, `INSERT`, `RAISERROR`/`THROW` (ví dụ: `N'Chờ trả hàng'`, `N'Đã thanh toán'`).
- Tiền tệ VNĐ dùng `DECIMAL(14, 0)` hoặc `DECIMAL(12, 0)` (không dùng `FLOAT` để tránh sai số làm tròn khi đối soát tiền mặt ca). Khối lượng giặt (`SoLuong`) dùng `DECIMAL(10, 2)`.

### 2.2. Mẫu Stored Procedure Giao Dịch An Toàn
Mọi Stored Procedure có ghi dữ liệu (`INSERT` / `UPDATE` / `DELETE`) từ 2 bước trở lên phải bật `SET NOCOUNT ON; SET XACT_ABORT ON;` và bọc giao dịch chuẩn:

```sql
CREATE OR ALTER PROCEDURE dbo.sp_TenNghiepVu
    @MaDonGiat VARCHAR(20),
    @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        -- Gắn ngữ cảnh nhân viên để Trigger NHATKYTHAOTAC tự động nhận diện
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;

        BEGIN TRANSACTION;

        -- 1. Kiểm tra điều kiện nghiệp vụ (Validation)
        IF NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY WHERE MaDonGiat = @MaDonGiat)
            THROW 50001, N'Không tìm thấy mã đơn giặt sấy.', 1;

        -- 2. Thực thi cập nhật dữ liệu
        -- ...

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
- **Không bao giờ giả định `inserted` hoặc `deleted` chỉ có 1 dòng** (tuyệt đối không viết `SELECT @Id = MaVatTu FROM inserted`).
- Luôn viết Trigger xử lý theo tập hợp (`JOIN inserted i ON ...`) để hoạt động đúng cả khi cập nhật hàng loạt nhiều dòng cùng lúc.
- Trong Trigger ghi `NHATKYTHAOTAC`, lấy mã người thực hiện theo thứ tự ưu tiên:
  `COALESCE(TRY_CAST(SESSION_CONTEXT(N'MaNhanVien') AS VARCHAR(20)), i.MaNhanVien)` (chỉ ghi nhật ký nếu xác định được `MaNhanVien` hợp lệ trong bảng `NHANVIEN`).

## 3. Thực Thi & Kiểm Chứng Bằng Script Hỗ Trợ

Không gõ tay lệnh `sqlcmd` thiếu cờ UTF-8 (sẽ làm hỏng dấu tiếng Việt trong CSDL). Hãy dùng script có sẵn:

```powershell
# Chạy một file .sql với bảng mã UTF-8 (-f 65001)
powershell -ExecutionPolicy Bypass -File .\.agents\skills\sqlserver-schema-and-tsql\scripts\run-sql.ps1 -File .\database\03_views.sql

# Chạy nhanh một câu truy vấn kiểm tra trên database EVO_Laundry
powershell -ExecutionPolicy Bypass -File .\.agents\skills\sqlserver-schema-and-tsql\scripts\run-sql.ps1 -Query "SELECT * FROM dbo.vw_CanhBaoTonKhoVatTu"
```

## 4. Các Bước Xác Minh Sau Khi Sửa SQL
1. Đảm bảo file `.sql` dùng cú pháp `CREATE OR ALTER` (với View, Function, Procedure, Trigger) để có thể chạy lại nhiều lần (idempotent) không báo lỗi trùng tên.
2. Thực thi lại file vừa sửa qua [run-sql.ps1](./scripts/run-sql.ps1) (hoặc `.\database\setup_db.ps1 -DatabaseName <TestDB> -Migrate`) và kiểm tra mã thoát bằng `0`.
3. Chạy đầy đủ bộ kiểm chứng trên CSDL test cô lập:
   - `.\database\test_verification.sql` (toàn vẹn nghiệp vụ & hồi quy R01–R09)
   - `.\database\test_bcnf.sql` (chuẩn hóa V006, 42 bảng, read models & phân quyền 9 view mới)
   - `node backend/tests/bcnf_contract.test.js`, `$env:E2E_DB_NAME='<TestDB>'; node backend/tests/bcnf_api.test.js` và `node backend/tests/e2e_flow.test.js` (nếu có thay đổi ảnh hưởng API/SP/View).
