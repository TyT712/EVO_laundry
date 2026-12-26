-- Cover frequent reads without changing the logical schema.
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_DONGIATSAY_Perf_ThanhToan' AND object_id = OBJECT_ID(N'dbo.DONGIATSAY')
)
    CREATE NONCLUSTERED INDEX IX_DONGIATSAY_Perf_ThanhToan
    ON dbo.DONGIATSAY (TrangThaiThanhToan, TrangThaiDon, ThoiDiemThanhToan)
    INCLUDE (MaKhachHang, MaNhanVien, MaCaLamViec, SoTienGiam, DiemSuDung);

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_DONGIATSAY_Perf_TaoDesc' AND object_id = OBJECT_ID(N'dbo.DONGIATSAY')
)
    CREATE NONCLUSTERED INDEX IX_DONGIATSAY_Perf_TaoDesc
    ON dbo.DONGIATSAY (ThoiDiemTao DESC, MaDonGiat DESC)
    INCLUDE (TrangThaiDon, TrangThaiThanhToan, MaKhachHang);

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_DONGIATSAY_Perf_Khach' AND object_id = OBJECT_ID(N'dbo.DONGIATSAY')
)
    CREATE NONCLUSTERED INDEX IX_DONGIATSAY_Perf_Khach
    ON dbo.DONGIATSAY (MaKhachHang, ThoiDiemTao DESC)
    INCLUDE (TrangThaiDon, TrangThaiThanhToan, DiemSuDung);

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_CHITIETDONGIAT_Perf_DonSL' AND object_id = OBJECT_ID(N'dbo.CHITIETDONGIAT')
)
    CREATE NONCLUSTERED INDEX IX_CHITIETDONGIAT_Perf_DonSL
    ON dbo.CHITIETDONGIAT (MaDonGiat, SoLuong)
    INCLUDE (MaDichVu, DonGiaApDung, MucGiaToiThieuApDung);

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_YEUCAUGIAONHAN_Perf_DonTT' AND object_id = OBJECT_ID(N'dbo.YEUCAUGIAONHAN')
)
    CREATE NONCLUSTERED INDEX IX_YEUCAUGIAONHAN_Perf_DonTT
    ON dbo.YEUCAUGIAONHAN (MaDonGiat, TrangThaiGiaoNhan)
    INCLUDE (PhiGiaoNhan, LoaiLuot, SoTienThuHo, MaNhanVien);

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_CALAMVIEC_Perf_NgayTT' AND object_id = OBJECT_ID(N'dbo.CALAMVIEC')
)
    CREATE NONCLUSTERED INDEX IX_CALAMVIEC_Perf_NgayTT
    ON dbo.CALAMVIEC (NgayLamViec DESC, TrangThaiChotCa)
    INCLUDE (MaCa, MaNhanVien, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao);

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_SUDUNGVATTU_Perf_ThoiDiem' AND object_id = OBJECT_ID(N'dbo.SUDUNGVATTU')
)
    CREATE NONCLUSTERED INDEX IX_SUDUNGVATTU_Perf_ThoiDiem
    ON dbo.SUDUNGVATTU (ThoiDiemCapNhat DESC)
    INCLUDE (MaVatTu, MaNhanVien, SoLuongXuatDung);

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_DATLICHONLINE_Perf_TT_Tao' AND object_id = OBJECT_ID(N'dbo.DATLICHONLINE')
)
    CREATE NONCLUSTERED INDEX IX_DATLICHONLINE_Perf_TT_Tao
    ON dbo.DATLICHONLINE (TrangThaiDatLich, ThoiDiemTao DESC);
GO
