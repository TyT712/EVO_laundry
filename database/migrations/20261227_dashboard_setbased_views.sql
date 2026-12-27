-- ============================================================================
-- MIGRATION: 20261227_dashboard_setbased_views.sql
-- Mục đích: Bổ sung Filtered Covering Indexes (idempotent, 100% BCNF-safe)
--           phục vụ Set-based Aggregation cho báo cáo tài chính & P&L.
-- Chạy kèm cập nhật 02_functions.sql và 03_views.sql (-ApplyObjectsOnly).
-- ============================================================================
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_YEUCAUGIAONHAN_Perf_HopLe_Phi' AND object_id = OBJECT_ID(N'dbo.YEUCAUGIAONHAN')
)
    CREATE NONCLUSTERED INDEX IX_YEUCAUGIAONHAN_Perf_HopLe_Phi
    ON dbo.YEUCAUGIAONHAN (MaDonGiat)
    INCLUDE (PhiGiaoNhan)
    WHERE TrangThaiGiaoNhan <> N'Đã hủy' AND TrangThaiGiaoNhan <> N'Giao thất bại';
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_PHIEUNHAPVATTU_Perf_DaDuyet' AND object_id = OBJECT_ID(N'dbo.PHIEUNHAPVATTU')
)
    CREATE NONCLUSTERED INDEX IX_PHIEUNHAPVATTU_Perf_DaDuyet
    ON dbo.PHIEUNHAPVATTU (MaPhieuNhap)
    INCLUDE (ThoiDiemNhap)
    WHERE TrangThaiDuyet = N'Đã duyệt';
GO
