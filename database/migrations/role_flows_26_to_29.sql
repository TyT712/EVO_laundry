-- Nâng cấp lược đồ 26 bảng, giữ dữ liệu và số tiền chứng từ cũ.
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;

IF OBJECT_ID(N'dbo.DAIDIENB2B', N'U') IS NOT NULL RETURN;
IF (SELECT COUNT(*) FROM sys.tables WHERE is_ms_shipped = 0) <> 26
    THROW 59001, N'Migration yêu cầu lược đồ EVO Laundry 26 bảng.', 1;

BEGIN TRANSACTION;
ALTER TABLE dbo.DONGIATSAY ADD
ViTriKeLuuKho NVARCHAR(30) NULL;
ALTER TABLE dbo.DATLICHONLINE ADD
LyDoHuy NVARCHAR(255) NULL,
    NguoiHuy NVARCHAR(20) NULL CHECK (NguoiHuy IN (N'Khách hàng', N'Nhân viên'));
ALTER TABLE dbo.THANHLYDOTON ADD
TieuDeCongKhai NVARCHAR(150) NULL,
    MoTaCongKhai NVARCHAR(255) NULL,
    TinhTrangDo NVARCHAR(100) NULL,
    GiaNiemYet DECIMAL(12,0) NULL,
    TrangThaiKe2Hand NVARCHAR(20) NOT NULL CONSTRAINT DF_TLDT_Ke DEFAULT N'Không bán',
    ThoiDiemBan DATETIME2(0) NULL;
ALTER TABLE dbo.YEUCAUGIAONHAN ADD
SoTuiNhan INT NULL CHECK (SoTuiNhan >= 1),
    GhiChuBanGiao NVARCHAR(255) NULL,
    LyDoThatBai NVARCHAR(255) NULL,
    ThoiGianHenLaiDeXuat DATETIME2(0) NULL,
    ThoiDiemLayDo DATETIME2(0) NULL,
    ThoiDiemBanGiaoQuay DATETIME2(0) NULL,
    MaCaThuHoiCOD VARCHAR(20) NULL,
    ThoiDiemThuHoiCOD DATETIME2(0) NULL;
ALTER TABLE dbo.YEUCAUGIAONHAN DROP CONSTRAINT CK_YCGN_TrangThai;
ALTER TABLE dbo.THANHLYDOTON DROP CONSTRAINT CK_TLDT_GiaVaPTTT, CK_TLDT_TienMatCa;

-- Cột mới cần biên dịch sau khi ALTER TABLE hoàn tất.
EXEC sys.sp_executesql N'UPDATE dbo.THANHLYDOTON
SET GiaNiemYet = GiaThanhLy, TieuDeCongKhai = N''Lô thanh lý'',
    TinhTrangDo = N''Không có thông tin tình trạng'', TrangThaiKe2Hand = N''Đã bán'',
    ThoiDiemBan = ThoiDiemXuLy
WHERE HinhThucXuLy = N''Bán thanh lý'';
UPDATE dbo.YEUCAUGIAONHAN
SET LyDoThatBai = N''Không có lý do trong dữ liệu cũ''
WHERE TrangThaiGiaoNhan = N''Giao thất bại'';
UPDATE yc SET MaCaThuHoiCOD = d.MaCaLamViec, ThoiDiemThuHoiCOD = d.ThoiDiemThanhToan
FROM dbo.YEUCAUGIAONHAN yc JOIN dbo.DONGIATSAY d ON d.MaDonGiat = yc.MaDonGiat
WHERE yc.TrangThaiGiaoNhan = N''Giao thành công'' AND yc.SoTienThuHo > 0
  AND d.TrangThaiThanhToan = N''Đã thanh toán'' AND d.PhuongThucThanhToan = N''Tiền mặt''
  AND d.MaCaLamViec IS NOT NULL AND d.ThoiDiemThanhToan >= yc.ThoiDiemCapNhat;
';
EXEC sys.sp_executesql N'ALTER TABLE dbo.YEUCAUGIAONHAN WITH CHECK ADD CONSTRAINT FK_YCGN_CaCOD FOREIGN KEY (MaCaThuHoiCOD) REFERENCES dbo.CALAMVIEC(MaCaLamViec),
    CONSTRAINT CK_YCGN_MocCOD CHECK (
        (MaCaThuHoiCOD IS NULL AND ThoiDiemThuHoiCOD IS NULL)
        OR (MaCaThuHoiCOD IS NOT NULL AND ThoiDiemThuHoiCOD IS NOT NULL
            AND SoTienThuHo > 0 AND TrangThaiGiaoNhan = N''Giao thành công'')
    ),
    CONSTRAINT CK_YCGN_DaLay CHECK (TrangThaiGiaoNhan <> N''Đã lấy đồ'' OR
        (LoaiLuot = N''Lấy đồ tận nơi'' AND SoTuiNhan IS NOT NULL AND ThoiDiemLayDo IS NOT NULL)),
    CONSTRAINT CK_YCGN_ThatBai CHECK (TrangThaiGiaoNhan <> N''Giao thất bại'' OR
        (LyDoThatBai IS NOT NULL AND LEN(TRIM(LyDoThatBai)) > 0)),
CONSTRAINT CK_YCGN_TrangThai CHECK (
        TrangThaiGiaoNhan IN (
            N''Chờ điều phối'', N''Đã nhận lượt'', N''Đang thực hiện'', N''Đã lấy đồ'',
            N''Giao thành công'', N''Giao thất bại'', N''Đã hủy''
        )
    );
ALTER TABLE dbo.THANHLYDOTON WITH CHECK ADD     CONSTRAINT CK_TLDT_NiemYet CHECK (
        (HinhThucXuLy = N''Bán thanh lý'' AND TrangThaiKe2Hand IN (N''Đang bán'', N''Đã bán'')
            AND GiaNiemYet IS NOT NULL AND GiaNiemYet > 0
            AND TieuDeCongKhai IS NOT NULL AND LEN(TRIM(TieuDeCongKhai)) > 0
            AND TinhTrangDo IS NOT NULL AND LEN(TRIM(TinhTrangDo)) > 0)
        OR (HinhThucXuLy IN (N''Từ thiện'', N''Tiêu hủy'') AND TrangThaiKe2Hand = N''Không bán''
            AND GiaNiemYet IS NULL AND TieuDeCongKhai IS NULL AND TinhTrangDo IS NULL AND MoTaCongKhai IS NULL)
    ),
    CONSTRAINT CK_TLDT_ThucThu CHECK (
        (TrangThaiKe2Hand = N''Đã bán'' AND GiaThanhLy > 0 AND ThoiDiemBan IS NOT NULL
            AND PhuongThucThanhToan IS NOT NULL
            AND ((PhuongThucThanhToan = N''Tiền mặt'' AND MaCaLamViec IS NOT NULL)
                OR PhuongThucThanhToan = N''Chuyển khoản''))
        OR (TrangThaiKe2Hand IN (N''Đang bán'', N''Không bán'') AND GiaThanhLy = 0
            AND ThoiDiemBan IS NULL AND PhuongThucThanhToan IS NULL AND MaCaLamViec IS NULL)
    );';
CREATE TABLE dbo.LICHSUGIAONHAN (
    MaLichSuGiaoNhan BIGINT IDENTITY PRIMARY KEY,
    MaYeuCauGiaoNhan VARCHAR(20) NOT NULL REFERENCES dbo.YEUCAUGIAONHAN(MaYeuCauGiaoNhan),
    TrangThaiTruoc NVARCHAR(40) NULL,
    TrangThaiSau NVARCHAR(40) NOT NULL,
    LyDo NVARCHAR(255) NULL,
    ThoiGianHenLaiDeXuat DATETIME2(0) NULL,
    GhiChu NVARCHAR(255) NULL,
    MaNhanVienThucHien VARCHAR(20) NOT NULL REFERENCES dbo.NHANVIEN(MaNhanVien),
    ThoiDiemCapNhat DATETIME2(0) NOT NULL DEFAULT SYSDATETIME(),
    CONSTRAINT CK_LSGN_LyDo CHECK (TrangThaiSau <> N'Giao thất bại' OR (LyDo IS NOT NULL AND LEN(TRIM(LyDo)) > 0))
);
CREATE INDEX IX_LICHSUGIAONHAN_YeuCau_ThoiDiem
ON dbo.LICHSUGIAONHAN(MaYeuCauGiaoNhan, ThoiDiemCapNhat DESC, MaLichSuGiaoNhan DESC);

CREATE TABLE dbo.SODIACHIKHACHHANG (
    MaDiaChi VARCHAR(20) PRIMARY KEY,
    MaKhachHang VARCHAR(20) NOT NULL REFERENCES dbo.KHACHHANG(MaKhachHang),
    NhanDiaChi NVARCHAR(50) NOT NULL,
    DiaChiChiTiet NVARCHAR(255) NOT NULL,
    GhiChuDiaChi NVARCHAR(255) NULL,
    LaMacDinh BIT NOT NULL DEFAULT 0,
    NgayTao DATETIME2(0) NOT NULL DEFAULT SYSDATETIME()
);
CREATE UNIQUE INDEX UX_SODIACHI_MacDinh ON dbo.SODIACHIKHACHHANG(MaKhachHang) WHERE LaMacDinh = 1;

CREATE TABLE dbo.DAIDIENB2B (
    MaDaiDien VARCHAR(20) PRIMARY KEY,
    MaHopDong VARCHAR(20) NOT NULL REFERENCES dbo.HOPDONGB2B(MaHopDong),
    HoTen NVARCHAR(100) NOT NULL,
    SoDienThoai VARCHAR(15) NOT NULL,
    TrangThai NVARCHAR(20) NOT NULL DEFAULT N'Đang hoạt động'
        CHECK (TrangThai IN (N'Đang hoạt động', N'Đã thu hồi')),
    NgayCapQuyen DATETIME2(0) NOT NULL DEFAULT SYSDATETIME()
);
CREATE UNIQUE INDEX UX_DAIDIENB2B_HoatDong ON dbo.DAIDIENB2B(MaHopDong, SoDienThoai)
WHERE TrangThai = N'Đang hoạt động';
CREATE INDEX IX_DAIDIENB2B_SoDienThoai ON dbo.DAIDIENB2B(SoDienThoai, TrangThai);
EXEC sys.sp_executesql N'INSERT dbo.LICHSUGIAONHAN (MaYeuCauGiaoNhan, TrangThaiSau, LyDo, GhiChu, MaNhanVienThucHien, ThoiDiemCapNhat)
SELECT y.MaYeuCauGiaoNhan, y.TrangThaiGiaoNhan, y.LyDoThatBai, y.GhiChu,
       COALESCE(y.MaNhanVien, d.MaNhanVien), y.ThoiDiemCapNhat
FROM dbo.YEUCAUGIAONHAN y JOIN dbo.DONGIATSAY d ON d.MaDonGiat = y.MaDonGiat;';

COMMIT;
GO
