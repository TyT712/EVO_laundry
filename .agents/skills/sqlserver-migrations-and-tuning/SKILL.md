---
name: sqlserver-migrations-and-tuning
description: Idempotent Microsoft SQL Server (T-SQL) migration patterns, live-DB upgrade safety, concurrency locking, and query/index optimization for EVO Laundry on .\SQLEXPRESS. Activate whenever evolving the database schema (v1 to v2), writing migration scripts, upgrading an existing database without losing data, adding indexes, or tuning P&L, B2B, and POS queries.
---

# SQL Server Migrations & Performance Tuning (EVO Laundry)

## 1. Golden Rule: Fresh Install and Live Upgrade Must Converge

Every schema change in EVO Laundry must work identically in two scenarios:
1. **Fresh install:** Running `database/01..07` on a brand-new database.
2. **In-place upgrade (`ApplyObjectsOnly` / migrations):** Running numbered migration scripts (`database/migrations/V###__description.sql`) against an existing database containing real historical orders, customers, and shifts — **without dropping tables or losing data**.

## 2. Idempotent T-SQL Migration Patterns

Always guard DDL so every migration script can be re-run safely (`re-runnable / idempotent`):

- **Add table:**
  ```sql
  IF OBJECT_ID(N'dbo.BANG_MOI', N'U') IS NULL
  BEGIN
      CREATE TABLE dbo.BANG_MOI (...);
  END
  GO
  ```
- **Add column:**
  ```sql
  IF COL_LENGTH(N'dbo.DONGIATSAY', N'MaTraCuu') IS NULL
  BEGIN
      ALTER TABLE dbo.DONGIATSAY ADD MaTraCuu VARCHAR(32) NULL;
  END
  GO
  ```
- **Backfill BEFORE enforcing `NOT NULL` or `UNIQUE`:**
  1. Add nullable column.
  2. Backfill existing rows deterministically in batches.
  3. Verify zero `NULL` / duplicate conflicts (`IF EXISTS (...) THROW 50099, ...`).
  4. Apply `ALTER COLUMN ... NOT NULL` and `CREATE UNIQUE INDEX ...`.
- **Add CHECK / FK / Index safely:**
  - Check `sys.check_constraints`, `sys.foreign_keys`, and `sys.indexes` by name before creating.
  - Use `WITH CHECK CHECK CONSTRAINT` only after pre-validating legacy rows; report offending rows clearly if legacy data violates a new rule.
- **Schema version tracking:**
  - Record applied migrations in `dbo.LICHSUMIGRATION (PhienBan, TenFile, ThoiDiemApDung, Checksum)` so `setup_db.ps1` applies pending migrations in strict numeric order and skips already-applied versions.
- **Password / auth upgrades:**
  - Never assume legacy rows already have bcrypt hashes. Provide an explicit migration/reset script or flag (`CanDoiMatKhau`) when hardening credential storage.

## 3. Concurrency & Race-Condition Safety (Financial & Inventory)

EVO Laundry has concurrent POS counters, shippers, and v2 Customer Portal requests. Guard all critical transitions in Stored Procedures:

- Always open procedures with:
  ```sql
  SET NOCOUNT ON;
  SET XACT_ABORT ON;
  ```
- Lock parent rows with `WITH (UPDLOCK, HOLDLOCK)` before reading-then-mutating:
  - **Order payment vs cancel:** Lock `DONGIATSAY` row before verifying state matrix.
  - **Consumables / 2hand item purchase:** Lock `VATTU` or `SANPHAMTHANHLY` row so two buyers cannot purchase the last item simultaneously.
  - **Loyalty wallet / Monthly kg package deduction:** Lock `VIDIENTU` / `GOIGIATKHACHHANG` row before checking remaining balance/kg and deducting.
  - **Idempotent order creation:** Check `MaYeuCauClient` + payload fingerprint (`HASHBYTES('SHA2_256', ...)`); return existing order only on identical fingerprint, otherwise `THROW 50049` (`409 Conflict`).

## 4. Indexing Strategy for POS, Portal, B2B & P&L

Design targeted nonclustered indexes (with `INCLUDE` columns to avoid key lookups) for high-frequency queries:

1. **POS Lookup & Filtering:**
   - `KHACHHANG (SoDienThoai)` filtered `WHERE SoDienThoai IS NOT NULL`
   - `DONGIATSAY (TrangThaiDon, ThoiDiemTao DESC) INCLUDE (MaKhachHang, TrangThaiThanhToan, ThoiGianHenTra)`
   - `DONGIATSAY (MaKhachHang, ThoiDiemTao DESC)` for Customer Portal history
2. **Shipper Queue (Pending vs History):**
   - `YEUCAUGIAONHAN (MaNhanVien, TrangThaiGiaoNhan, ThoiGianHen, ThoiDiemCapNhat, MaYeuCauGiaoNhan)` — guarantees deterministic pagination with tie-breaker PK!
3. **Shift Reconciliation & Financial P&L:**
   - `DONGIATSAY (MaCaLamViec, PhuongThucThanhToan, TrangThaiThanhToan) WHERE MaCaLamViec IS NOT NULL`
   - `DONGIATSAY (ThoiDiemThanhToan) INCLUDE (TrangThaiThanhToan, PhuongThucThanhToan)` for daily/monthly revenue rollups
   - Date-indexed columns on `CHIPHIVANHANH (NgayChi)`, `PHIEUNHAPVATTU (ThoiDiemNhap)`, `SUCOBOITHUONG (ThoiDiemGhiNhan)`
4. **Overdue Laundry & 3-Contact Gate:**
   - Filtered index `DONGIATSAY (ThoiDiemTao) WHERE ThoiDiemTraDo IS NULL`
   - `LICHSULIENHEQUAHAN (MaDonGiat, ThoiDiemLienHe)`

## 5. Verification Protocol (`sqlcmd` + UTF-8)

- Always run `sqlcmd` with `-E -C -f 65001` on `.\SQLEXPRESS`.
- Test **both** fresh install AND upgrade-from-backup on an isolated database (e.g., `EVO_MigrationTest`), then verify re-running the same migration a second time produces zero errors and identical row counts.
- Inspect execution plans / `SET STATISTICS IO, TIME ON` for heavy reporting views (P&L, B2B monthly statement, overdue dashboard) to avoid full table scans on large datasets.
