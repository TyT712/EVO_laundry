-- ============================================================================
-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY
-- FILE 01: KHỞI TẠO CSDL & 15 LƯỢC ĐỒ QUAN HỆ CHUẨN HÓA (3NF)
-- ============================================================================
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF DB_ID(N'EVO_Laundry') IS NOT NULL
BEGIN
    ALTER DATABASE [EVO_Laundry] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE [EVO_Laundry];
END;
GO

CREATE DATABASE [EVO_Laundry];
GO

ALTER DATABASE [EVO_Laundry] SET AUTO_CLOSE OFF;
GO

USE [EVO_Laundry];
GO

-- ----------------------------------------------------------------------------
-- 1. KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi, GhiChu)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.KHACHHANG (
    MaKhachHang     VARCHAR(20)     NOT NULL,
    HoTen           NVARCHAR(100)   NOT NULL,
    SoDienThoai     VARCHAR(15)     NULL, -- Cho phép NULL với khách vãng lai không cung cấp SĐT
    DiaChi          NVARCHAR(255)   NULL,
    GhiChu          NVARCHAR(255)   NULL,
    CONSTRAINT PK_KHACHHANG PRIMARY KEY (MaKhachHang),
    CONSTRAINT CK_KHACHHANG_SDT CHECK (
        SoDienThoai IS NULL OR (LEN(SoDienThoai) BETWEEN 9 AND 15 AND SoDienThoai NOT LIKE '%[^0-9+]%')
    )
);
GO

-- Chống trùng SĐT thật nhưng vẫn cho phép nhiều khách vãng lai có SoDienThoai IS NULL
CREATE UNIQUE NONCLUSTERED INDEX UX_KHACHHANG_SoDienThoai
ON dbo.KHACHHANG (SoDienThoai)
WHERE SoDienThoai IS NOT NULL;
GO

-- ----------------------------------------------------------------------------
-- 2. CA (MaCa, TenCa, GioBatDau, GioKetThuc)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.CA (
    MaCa            VARCHAR(10)     NOT NULL,
    TenCa           NVARCHAR(50)    NOT NULL,
    GioBatDau       TIME(0)         NOT NULL,
    GioKetThuc      TIME(0)         NOT NULL,
    CONSTRAINT PK_CA PRIMARY KEY (MaCa),
    CONSTRAINT UQ_CA_TenCa UNIQUE (TenCa),
    CONSTRAINT CK_CA_KhungGio CHECK (GioKetThuc > GioBatDau)
);
GO

-- ----------------------------------------------------------------------------
-- 3. NHANVIEN (MaNhanVien, HoTen, SoDienThoai, SoCCCD, TenDangNhap, MatKhau, VaiTro, TrangThaiLamViec)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.NHANVIEN (
    MaNhanVien          VARCHAR(20)     NOT NULL,
    HoTen               NVARCHAR(100)   NOT NULL,
    SoDienThoai         VARCHAR(15)     NOT NULL,
    SoCCCD              VARCHAR(20)     NOT NULL,
    TenDangNhap         VARCHAR(50)     NOT NULL,
    MatKhau             VARCHAR(255)    NOT NULL,
    VaiTro              NVARCHAR(30)    NOT NULL,
    TrangThaiLamViec    NVARCHAR(30)    NOT NULL CONSTRAINT DF_NHANVIEN_TrangThai DEFAULT (N'Đang làm việc'),
    CONSTRAINT PK_NHANVIEN PRIMARY KEY (MaNhanVien),
    CONSTRAINT UQ_NHANVIEN_SDT UNIQUE (SoDienThoai),
    CONSTRAINT UQ_NHANVIEN_CCCD UNIQUE (SoCCCD),
    CONSTRAINT UQ_NHANVIEN_TenDangNhap UNIQUE (TenDangNhap),
    CONSTRAINT CK_NHANVIEN_VaiTro CHECK (VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy', N'Nhân viên giao hàng')),
    CONSTRAINT CK_NHANVIEN_TrangThai CHECK (TrangThaiLamViec IN (N'Đang làm việc', N'Đã nghỉ/Khóa'))
);
GO

-- ----------------------------------------------------------------------------
-- 4. CALAMVIEC (MaCaLamViec, NgayLamViec, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, MaNhanVien, MaCa)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.CALAMVIEC (
    MaCaLamViec     VARCHAR(20)     NOT NULL,
    NgayLamViec     DATE            NOT NULL CONSTRAINT DF_CALAMVIEC_Ngay DEFAULT (CAST(SYSDATETIME() AS DATE)),
    SoTienTheoSo    DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_CALAMVIEC_TheoSo DEFAULT (0),
    SoTienThucNhan  DECIMAL(14, 0)  NULL,
    ThoiGianBanGiao DATETIME2(0)    NULL,
    TrangThaiChotCa NVARCHAR(30)    NOT NULL CONSTRAINT DF_CALAMVIEC_TrangThai DEFAULT (N'Đang mở ca'),
    MaNhanVien      VARCHAR(20)     NOT NULL,
    MaCa            VARCHAR(10)     NOT NULL,
    CONSTRAINT PK_CALAMVIEC PRIMARY KEY (MaCaLamViec),
    CONSTRAINT UQ_CALAMVIEC_Ngay_Ca UNIQUE (NgayLamViec, MaCa),
    CONSTRAINT FK_CALAMVIEC_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN (MaNhanVien),
    CONSTRAINT FK_CALAMVIEC_CA FOREIGN KEY (MaCa) REFERENCES dbo.CA (MaCa),
    CONSTRAINT CK_CALAMVIEC_Tien CHECK (SoTienTheoSo >= 0 AND (SoTienThucNhan IS NULL OR SoTienThucNhan >= 0)),
    CONSTRAINT CK_CALAMVIEC_TrangThai CHECK (TrangThaiChotCa IN (N'Đang mở ca', N'Đã chốt ca', N'Đã đối soát'))
);
GO

-- ----------------------------------------------------------------------------
-- 5. DICHVU (MaDichVu, NhomDichVu, TenDichVu, DonViTinh, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.DICHVU (
    MaDichVu            VARCHAR(20)     NOT NULL,
    NhomDichVu          NVARCHAR(30)    NOT NULL,
    TenDichVu           NVARCHAR(100)   NOT NULL,
    DonViTinh           NVARCHAR(20)    NOT NULL,
    DonGiaNiemYet       DECIMAL(12, 0)  NOT NULL,
    MucGiaToiThieu      DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_DICHVU_GiaSan DEFAULT (0),
    NgayHieuLuc         DATE            NOT NULL CONSTRAINT DF_DICHVU_NgayHL DEFAULT ('2025-07-10'),
    TrangThaiApDung     NVARCHAR(30)    NOT NULL CONSTRAINT DF_DICHVU_TrangThai DEFAULT (N'Đang áp dụng'),
    CONSTRAINT PK_DICHVU PRIMARY KEY (MaDichVu),
    CONSTRAINT CK_DICHVU_Nhom CHECK (NhomDichVu IN (N'Áo quần', N'Chăn ga', N'Là hơi')),
    CONSTRAINT CK_DICHVU_DVT CHECK (DonViTinh IN (N'Kg', N'Chiếc')),
    CONSTRAINT CK_DICHVU_Gia CHECK (DonGiaNiemYet > 0 AND MucGiaToiThieu >= 0),
    CONSTRAINT CK_DICHVU_Nhom_DVT_GiaSan CHECK (
        (NhomDichVu = N'Là hơi' AND DonViTinh = N'Chiếc' AND MucGiaToiThieu = 0)
        OR
        (NhomDichVu IN (N'Áo quần', N'Chăn ga') AND DonViTinh = N'Kg')
    ),
    CONSTRAINT CK_DICHVU_TrangThai CHECK (TrangThaiApDung IN (N'Đang áp dụng', N'Ngừng áp dụng'))
);
GO

-- ----------------------------------------------------------------------------
-- 6. DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon,
--                TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu,
--                MaKhachHang, MaNhanVien, MaCaLamViec)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.DONGIATSAY (
    MaDonGiat           VARCHAR(20)     NOT NULL,
    ThoiDiemTao         DATETIME2(0)    NOT NULL CONSTRAINT DF_DONGIATSAY_Tao DEFAULT (SYSDATETIME()),
    ThoiGianHenTra      DATETIME2(0)    NOT NULL,
    ThoiDiemTraDo       DATETIME2(0)    NULL,
    TrangThaiDon        NVARCHAR(30)    NOT NULL CONSTRAINT DF_DONGIATSAY_TTDon DEFAULT (N'Nhận đồ'),
    TrangThaiThanhToan  NVARCHAR(30)    NOT NULL CONSTRAINT DF_DONGIATSAY_TTTT DEFAULT (N'Chưa thanh toán'),
    PhuongThucThanhToan NVARCHAR(30)    NULL,
    ThoiDiemThanhToan   DATETIME2(0)    NULL,
    GhiChu              NVARCHAR(500)   NULL,
    MaKhachHang         VARCHAR(20)     NOT NULL,
    MaNhanVien          VARCHAR(20)     NOT NULL,
    MaCaLamViec         VARCHAR(20)     NULL,
    CONSTRAINT PK_DONGIATSAY PRIMARY KEY (MaDonGiat),
    CONSTRAINT FK_DONGIATSAY_KHACHHANG FOREIGN KEY (MaKhachHang) REFERENCES dbo.KHACHHANG (MaKhachHang),
    CONSTRAINT FK_DONGIATSAY_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN (MaNhanVien),
    CONSTRAINT FK_DONGIATSAY_CALAMVIEC FOREIGN KEY (MaCaLamViec) REFERENCES dbo.CALAMVIEC (MaCaLamViec),
    CONSTRAINT CK_DONGIATSAY_TrangThaiDon CHECK (
        TrangThaiDon IN (N'Nhận đồ', N'Thực hiện dịch vụ', N'Chờ trả hàng', N'Đã trả hàng', N'Đã hủy')
    ),
    CONSTRAINT CK_DONGIATSAY_TrangThaiTT CHECK (
        TrangThaiThanhToan IN (N'Chưa thanh toán', N'Đã thanh toán')
    ),
    CONSTRAINT CK_DONGIATSAY_PhuongThucTT CHECK (
        PhuongThucThanhToan IS NULL OR PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản')
    ),
    CONSTRAINT CK_DONGIATSAY_DongBoThanhToan CHECK (
        (TrangThaiThanhToan = N'Chưa thanh toán' AND PhuongThucThanhToan IS NULL AND ThoiDiemThanhToan IS NULL AND MaCaLamViec IS NULL)
        OR
        (TrangThaiThanhToan = N'Đã thanh toán' AND PhuongThucThanhToan IS NOT NULL AND ThoiDiemThanhToan IS NOT NULL AND MaCaLamViec IS NOT NULL)
    ),
    CONSTRAINT CK_DONGIATSAY_DongBoTraDo CHECK (
        (TrangThaiDon <> N'Đã trả hàng' AND ThoiDiemTraDo IS NULL)
        OR
        (TrangThaiDon = N'Đã trả hàng' AND ThoiDiemTraDo IS NOT NULL AND TrangThaiThanhToan = N'Đã thanh toán')
    )
);
GO

CREATE NONCLUSTERED INDEX IX_DONGIATSAY_TrangThai_Tao
ON dbo.DONGIATSAY (TrangThaiDon, ThoiDiemTao DESC)
INCLUDE (MaKhachHang, TrangThaiThanhToan, MaCaLamViec);
GO

-- ----------------------------------------------------------------------------
-- 7. CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.CHITIETDONGIAT (
    MaDonGiat       VARCHAR(20)     NOT NULL,
    MaDichVu        VARCHAR(20)     NOT NULL,
    SoLuong         DECIMAL(10, 2)  NOT NULL CONSTRAINT DF_CHITIETDONGIAT_SL DEFAULT (0),
    DonGiaApDung    DECIMAL(12, 0)  NOT NULL,
    CONSTRAINT PK_CHITIETDONGIAT PRIMARY KEY (MaDonGiat, MaDichVu),
    CONSTRAINT FK_CHITIETDONGIAT_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY (MaDonGiat) ON DELETE CASCADE,
    CONSTRAINT FK_CHITIETDONGIAT_DICHVU FOREIGN KEY (MaDichVu) REFERENCES dbo.DICHVU (MaDichVu),
    -- Cho phép SoLuong = 0 lúc mới nhận đồ tính theo Kg (sẽ cân sau khi giặt xong)
    CONSTRAINT CK_CHITIETDONGIAT_SoLuong CHECK (SoLuong >= 0),
    CONSTRAINT CK_CHITIETDONGIAT_DonGia CHECK (DonGiaApDung > 0)
);
GO

-- ----------------------------------------------------------------------------
-- 8. YEUCAUGIAONHAN (MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan,
--                    ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan,
--                    ThoiDiemCapNhat, GhiChu, MaDonGiat, MaNhanVien)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.YEUCAUGIAONHAN (
    MaYeuCauGiaoNhan    VARCHAR(20)     NOT NULL,
    LoaiLuot            NVARCHAR(30)    NOT NULL,
    DiaChiLayGiao       NVARCHAR(255)   NOT NULL,
    SoDienThoaiNhan     VARCHAR(15)     NOT NULL,
    ThoiGianHen         DATETIME2(0)    NOT NULL,
    PhiGiaoNhan         DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_YCGN_Phi DEFAULT (20000),
    SoTienThuHo         DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_YCGN_ThuHo DEFAULT (0),
    TrangThaiGiaoNhan   NVARCHAR(40)    NOT NULL,
    ThoiDiemCapNhat     DATETIME2(0)    NOT NULL CONSTRAINT DF_YCGN_CapNhat DEFAULT (SYSDATETIME()),
    GhiChu              NVARCHAR(255)   NULL,
    MaDonGiat           VARCHAR(20)     NOT NULL,
    MaNhanVien          VARCHAR(20)     NULL, -- Có thể NULL khi mới tạo yêu cầu chưa phân công Shipper
    CONSTRAINT PK_YEUCAUGIAONHAN PRIMARY KEY (MaYeuCauGiaoNhan),
    CONSTRAINT FK_YEUCAUGIAONHAN_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY (MaDonGiat),
    CONSTRAINT FK_YEUCAUGIAONHAN_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN (MaNhanVien),
    CONSTRAINT CK_YEUCAUGIAONHAN_LoaiLuot CHECK (LoaiLuot IN (N'Lấy đồ tận nơi', N'Giao trả tận nơi')),
    CONSTRAINT CK_YEUCAUGIAONHAN_Phi CHECK (PhiGiaoNhan >= 0 AND SoTienThuHo >= 0),
    CONSTRAINT CK_YEUCAUGIAONHAN_COD_LoaiLuot CHECK (LoaiLuot = N'Giao trả tận nơi' OR SoTienThuHo = 0),
    CONSTRAINT CK_YEUCAUGIAONHAN_TrangThai CHECK (
        TrangThaiGiaoNhan IN (
            N'Chờ lấy đồ', N'Đã lấy đồ', N'Đang xử lý',
            N'Chờ giao trả', N'Đang đi giao', N'Giao thành công', N'Giao thất bại/hẹn lại'
        )
    )
);
GO

-- ----------------------------------------------------------------------------
-- 9. SUCOBOITHUONG (MaSuCo, HangMucHuHong, MoTaNguyenNhan, MucTienBoiThuong,
--                   ThoiDiemGhiNhan, TrangThaiXuLy, MaDonGiat)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.SUCOBOITHUONG (
    MaSuCo              VARCHAR(20)     NOT NULL,
    HangMucHuHong       NVARCHAR(200)   NOT NULL,
    MoTaNguyenNhan      NVARCHAR(500)   NOT NULL,
    MucTienBoiThuong    DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_SUCO_Tien DEFAULT (0),
    ThoiDiemGhiNhan     DATETIME2(0)    NOT NULL CONSTRAINT DF_SUCO_ThoiDiem DEFAULT (SYSDATETIME()),
    TrangThaiXuLy       NVARCHAR(30)    NOT NULL CONSTRAINT DF_SUCO_TrangThai DEFAULT (N'Chờ duyệt'),
    MaDonGiat           VARCHAR(20)     NOT NULL,
    CONSTRAINT PK_SUCOBOITHUONG PRIMARY KEY (MaSuCo),
    CONSTRAINT FK_SUCOBOITHUONG_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY (MaDonGiat),
    CONSTRAINT CK_SUCOBOITHUONG_Tien CHECK (MucTienBoiThuong >= 0),
    CONSTRAINT CK_SUCOBOITHUONG_TrangThai CHECK (TrangThaiXuLy IN (N'Chờ duyệt', N'Đã đền bù', N'Từ chối'))
);
GO

-- ----------------------------------------------------------------------------
-- 10. VATTU (MaVatTu, TenVatTu, DonViTinh, SoLuongTon, MucTonToiThieu)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.VATTU (
    MaVatTu         VARCHAR(20)     NOT NULL,
    TenVatTu        NVARCHAR(100)   NOT NULL,
    DonViTinh       NVARCHAR(30)    NOT NULL,
    SoLuongTon      DECIMAL(10, 2)  NOT NULL CONSTRAINT DF_VATTU_Ton DEFAULT (0),
    MucTonToiThieu  DECIMAL(10, 2)  NOT NULL CONSTRAINT DF_VATTU_ToiThieu DEFAULT (1),
    CONSTRAINT PK_VATTU PRIMARY KEY (MaVatTu),
    CONSTRAINT UQ_VATTU_Ten UNIQUE (TenVatTu),
    CONSTRAINT CK_VATTU_SoLuong CHECK (SoLuongTon >= 0 AND MucTonToiThieu >= 0)
);
GO

-- ----------------------------------------------------------------------------
-- 11. NHACUNGCAP (MaNhaCungCap, TenNhaCungCap, SoDienThoai, DiaChi, GhiChu)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.NHACUNGCAP (
    MaNhaCungCap    VARCHAR(20)     NOT NULL,
    TenNhaCungCap   NVARCHAR(150)   NOT NULL,
    SoDienThoai     VARCHAR(15)     NOT NULL,
    DiaChi          NVARCHAR(255)   NULL,
    GhiChu          NVARCHAR(255)   NULL,
    CONSTRAINT PK_NHACUNGCAP PRIMARY KEY (MaNhaCungCap)
);
GO

-- ----------------------------------------------------------------------------
-- 12. PHIEUNHAPVATTU (MaPhieuNhap, ThoiDiemNhap, TrangThaiDuyet, MaNhaCungCap)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.PHIEUNHAPVATTU (
    MaPhieuNhap     VARCHAR(20)     NOT NULL,
    ThoiDiemNhap    DATETIME2(0)    NOT NULL CONSTRAINT DF_PHIEUNHAP_ThoiDiem DEFAULT (SYSDATETIME()),
    TrangThaiDuyet  NVARCHAR(30)    NOT NULL CONSTRAINT DF_PHIEUNHAP_TrangThai DEFAULT (N'Chờ duyệt'),
    MaNhaCungCap    VARCHAR(20)     NOT NULL,
    CONSTRAINT PK_PHIEUNHAPVATTU PRIMARY KEY (MaPhieuNhap),
    CONSTRAINT FK_PHIEUNHAPVATTU_NHACUNGCAP FOREIGN KEY (MaNhaCungCap) REFERENCES dbo.NHACUNGCAP (MaNhaCungCap),
    CONSTRAINT CK_PHIEUNHAPVATTU_TrangThai CHECK (TrangThaiDuyet IN (N'Chờ duyệt', N'Đã duyệt', N'Đã hủy'))
);
GO

-- ----------------------------------------------------------------------------
-- 13. CHITIETPHIEUNHAP (MaVatTu, MaPhieuNhap, SoLuongNhap, DonGiaNhap)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.CHITIETPHIEUNHAP (
    MaVatTu         VARCHAR(20)     NOT NULL,
    MaPhieuNhap     VARCHAR(20)     NOT NULL,
    SoLuongNhap     DECIMAL(10, 2)  NOT NULL,
    DonGiaNhap      DECIMAL(12, 0)  NOT NULL,
    CONSTRAINT PK_CHITIETPHIEUNHAP PRIMARY KEY (MaVatTu, MaPhieuNhap),
    CONSTRAINT FK_CHITIETPHIEUNHAP_VATTU FOREIGN KEY (MaVatTu) REFERENCES dbo.VATTU (MaVatTu),
    CONSTRAINT FK_CHITIETPHIEUNHAP_PHIEUNHAP FOREIGN KEY (MaPhieuNhap) REFERENCES dbo.PHIEUNHAPVATTU (MaPhieuNhap) ON DELETE CASCADE,
    CONSTRAINT CK_CHITIETPHIEUNHAP_SL_Gia CHECK (SoLuongNhap > 0 AND DonGiaNhap >= 0)
);
GO

-- ----------------------------------------------------------------------------
-- 14. SUDUNGVATTU (MaLanSuDung, SoLuongXuatDung, ThoiDiemCapNhat, MaVatTu, MaNhanVien)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.SUDUNGVATTU (
    MaLanSuDung     VARCHAR(20)     NOT NULL,
    SoLuongXuatDung DECIMAL(10, 2)  NOT NULL,
    ThoiDiemCapNhat DATETIME2(0)    NOT NULL CONSTRAINT DF_SUDUNGVATTU_ThoiDiem DEFAULT (SYSDATETIME()),
    MaVatTu         VARCHAR(20)     NOT NULL,
    MaNhanVien      VARCHAR(20)     NOT NULL,
    CONSTRAINT PK_SUDUNGVATTU PRIMARY KEY (MaLanSuDung),
    CONSTRAINT FK_SUDUNGVATTU_VATTU FOREIGN KEY (MaVatTu) REFERENCES dbo.VATTU (MaVatTu),
    CONSTRAINT FK_SUDUNGVATTU_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN (MaNhanVien),
    CONSTRAINT CK_SUDUNGVATTU_SoLuong CHECK (SoLuongXuatDung > 0)
);
GO

-- ----------------------------------------------------------------------------
-- 15. NHATKYTHAOTAC (MaNhatKy, ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
-- ----------------------------------------------------------------------------
CREATE TABLE dbo.NHATKYTHAOTAC (
    MaNhatKy        BIGINT IDENTITY(1, 1) NOT NULL,
    ThoiDiemThaoTac DATETIME2(0)          NOT NULL CONSTRAINT DF_NHATKY_ThoiDiem DEFAULT (SYSDATETIME()),
    HanhDong        NVARCHAR(100)         NOT NULL,
    DoiTuongTacDong NVARCHAR(100)         NOT NULL,
    ChiTietThayDoi  NVARCHAR(1000)        NULL,
    MaNhanVien      VARCHAR(20)           NOT NULL,
    CONSTRAINT PK_NHATKYTHAOTAC PRIMARY KEY (MaNhatKy),
    CONSTRAINT FK_NHATKYTHAOTAC_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN (MaNhanVien)
);
GO

-- ----------------------------------------------------------------------------
-- BỔ SUNG CHỈ MỤC PHỤ (NONCLUSTERED INDEXES) TỐI ƯU TRUY VẤN & GIẢM MEMORY GRANT
-- ----------------------------------------------------------------------------
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

CREATE NONCLUSTERED INDEX IX_DONGIATSAY_ThoiDiemTao
ON dbo.DONGIATSAY (ThoiDiemTao DESC)
INCLUDE (MaKhachHang, MaNhanVien, TrangThaiDon, TrangThaiThanhToan, MaCaLamViec);
GO

CREATE NONCLUSTERED INDEX IX_DONGIATSAY_ThanhToan
ON dbo.DONGIATSAY (TrangThaiThanhToan, ThoiDiemThanhToan)
INCLUDE (MaKhachHang, MaCaLamViec, PhuongThucThanhToan);
GO

CREATE NONCLUSTERED INDEX IX_DONGIATSAY_MaKhachHang
ON dbo.DONGIATSAY (MaKhachHang)
INCLUDE (ThoiDiemTao, TrangThaiThanhToan);
GO

CREATE NONCLUSTERED INDEX IX_DONGIATSAY_MaCaLamViec
ON dbo.DONGIATSAY (MaCaLamViec)
INCLUDE (TrangThaiThanhToan, PhuongThucThanhToan);
GO

CREATE NONCLUSTERED INDEX IX_CHITIETDONGIAT_ChoCan
ON dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu)
WHERE SoLuong = 0;
GO

CREATE NONCLUSTERED INDEX IX_YEUCAUGIAONHAN_MaDonGiat
ON dbo.YEUCAUGIAONHAN (MaDonGiat)
INCLUDE (PhiGiaoNhan);
GO

CREATE NONCLUSTERED INDEX IX_CHITIETPHIEUNHAP_MaPhieuNhap
ON dbo.CHITIETPHIEUNHAP (MaPhieuNhap)
INCLUDE (SoLuongNhap, DonGiaNhap);
GO

CREATE NONCLUSTERED INDEX IX_PHIEUNHAPVATTU_Duyet_ThoiDiem
ON dbo.PHIEUNHAPVATTU (TrangThaiDuyet, ThoiDiemNhap);
GO

CREATE NONCLUSTERED INDEX IX_SUCOBOITHUONG_TrangThai_ThoiDiem
ON dbo.SUCOBOITHUONG (TrangThaiXuLy, ThoiDiemGhiNhan)
INCLUDE (MucTienBoiThuong);
GO

CREATE UNIQUE NONCLUSTERED INDEX UX_CALAMVIEC_MotCaMoMoiNgay
ON dbo.CALAMVIEC (NgayLamViec)
WHERE TrangThaiChotCa = N'Đang mở ca';
GO

-- N2: Mỗi đơn giặt chỉ được có tối đa 1 lượt giao nhận đang giữ khoản thu hộ COD (> 0)
CREATE UNIQUE NONCLUSTERED INDEX UX_YEUCAUGIAONHAN_MotLuotCOD
ON dbo.YEUCAUGIAONHAN (MaDonGiat)
WHERE SoTienThuHo > 0;
GO

-- R03: Mỗi đơn giặt chỉ có tối đa 1 lượt Lấy đồ tận nơi và 1 lượt Giao trả tận nơi (hẹn lại tái dùng cùng bản ghi)
CREATE UNIQUE NONCLUSTERED INDEX UX_YEUCAUGIAONHAN_MotLuotMoiLoai
ON dbo.YEUCAUGIAONHAN (MaDonGiat, LoaiLuot);
GO

CREATE NONCLUSTERED INDEX IX_YEUCAUGIAONHAN_Shipper_Queue
ON dbo.YEUCAUGIAONHAN (MaNhanVien, TrangThaiGiaoNhan, ThoiGianHen, ThoiDiemCapNhat, MaYeuCauGiaoNhan);
GO

-- Bảng hạ tầng theo dõi phiên bản migration & chống retry nhận nhầm đơn khác nội dung (Phase 0)
CREATE TABLE dbo.LICHSUMIGRATION (
    PhienBan        VARCHAR(30)     NOT NULL,
    TenFile         NVARCHAR(200)   NOT NULL,
    ThoiDiemApDung  DATETIME2(0)    NOT NULL CONSTRAINT DF_LICHSUMIGRATION_ThoiDiem DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_LICHSUMIGRATION PRIMARY KEY (PhienBan)
);
GO

CREATE TABLE dbo.YEUCAULAPDON_IDEMPOTENCY (
    MaDonGiat       VARCHAR(20)     NOT NULL,
    MaNhanVien      VARCHAR(20)     NOT NULL,
    HashYeuCau      CHAR(64)        NOT NULL,
    ThoiDiemTao     DATETIME2(0)    NOT NULL CONSTRAINT DF_IDEMP_ThoiDiem DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_YEUCAULAPDON_IDEMPOTENCY PRIMARY KEY (MaDonGiat),
    CONSTRAINT FK_IDEMP_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY (MaDonGiat) ON DELETE CASCADE
);
GO

INSERT INTO dbo.LICHSUMIGRATION (PhienBan, TenFile)
VALUES ('V001', N'V001__baseline_constraints_and_idempotency.sql');
GO

PRINT N'==> [01] Đã khởi tạo thành công CSDL EVO_Laundry và 15 bảng chuẩn hóa.';
GO
