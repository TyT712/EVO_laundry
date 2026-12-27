-- ============================================================================
-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY (TP. HUẾ)
-- FILE 01: KHỞI TẠO CƠ SỞ DỮ LIỆU & 29 BẢNG CHUẨN HÓA 100% BCNF (216 CỘT, 37 FK)
-- DBMS: Microsoft SQL Server (.\SQLEXPRESS)
-- ============================================================================
USE [master];
GO

IF DB_ID(N'EVO_Laundry') IS NOT NULL
BEGIN
    ALTER DATABASE [EVO_Laundry] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE [EVO_Laundry];
END;
GO

CREATE DATABASE [EVO_Laundry]
COLLATE Vietnamese_100_CI_AS_SC_UTF8;
GO

ALTER DATABASE [EVO_Laundry] SET AUTO_CLOSE OFF;
GO

USE [EVO_Laundry];
GO

SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- ============================================================================
-- NHÓM A: LÕI VẬN HÀNH POS, NHÂN SỰ, CA/CHẤM CÔNG, GIAO NHẬN & SỰ CỐ (10 BẢNG)
-- ============================================================================

-- Bảng 1: NHOMDICHVU — Nhóm dịch vụ & Đơn vị tính chuẩn (2 cột)
CREATE TABLE dbo.NHOMDICHVU (
    NhomDichVu  NVARCHAR(30) NOT NULL,
    DonViTinh   NVARCHAR(20) NOT NULL,
    CONSTRAINT PK_NHOMDICHVU PRIMARY KEY (NhomDichVu),
    CONSTRAINT CK_NHOMDICHVU_DonViTinh CHECK (DonViTinh IN (N'Kg', N'Chiếc'))
);
GO

-- Bảng 2: DICHVU — Bảng giá dịch vụ giặt sấy niêm yết (7 cột)
CREATE TABLE dbo.DICHVU (
    MaDichVu        VARCHAR(20)     NOT NULL,
    NhomDichVu      NVARCHAR(30)    NOT NULL,
    TenDichVu       NVARCHAR(100)   NOT NULL,
    DonGiaNiemYet   DECIMAL(12, 0)  NOT NULL,
    MucGiaToiThieu  DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_DICHVU_MucGiaToiThieu DEFAULT (0),
    NgayHieuLuc     DATE            NOT NULL CONSTRAINT DF_DICHVU_NgayHieuLuc DEFAULT (CAST(SYSDATETIME() AS DATE)),
    TrangThaiApDung NVARCHAR(30)    NOT NULL CONSTRAINT DF_DICHVU_TrangThai DEFAULT (N'Đang áp dụng'),
    CONSTRAINT PK_DICHVU PRIMARY KEY (MaDichVu),
    CONSTRAINT FK_DICHVU_NHOMDICHVU FOREIGN KEY (NhomDichVu) REFERENCES dbo.NHOMDICHVU(NhomDichVu),
    CONSTRAINT CK_DICHVU_DonGia CHECK (DonGiaNiemYet > 0),
    CONSTRAINT CK_DICHVU_GiaSan CHECK (MucGiaToiThieu >= 0),
    CONSTRAINT CK_DICHVU_TrangThai CHECK (TrangThaiApDung IN (N'Đang áp dụng', N'Ngừng áp dụng'))
);
GO

-- Bảng 3: KHACHHANG — Hồ sơ khách hàng B2C & B2B kèm điểm tích lũy (9 cột)
-- Quy tắc khách vãng lai: bắt buộc HoTen, không có cột đánh dấu vãng lai;
-- SoDienThoai IS NULL tự hiểu là khách vãng lai và không được tích/đổi điểm.
CREATE TABLE dbo.KHACHHANG (
    MaKhachHang     VARCHAR(20)     NOT NULL,
    HoTen           NVARCHAR(100)   NOT NULL,
    SoDienThoai     VARCHAR(15)     NULL,
    DiaChi          NVARCHAR(255)   NULL,
    GhiChu          NVARCHAR(255)   NULL,
    LoaiKhachHang   NVARCHAR(20)    NOT NULL CONSTRAINT DF_KHACHHANG_Loai DEFAULT (N'Cá nhân'),
    MaSoThue        VARCHAR(20)     NULL,
    Email           VARCHAR(120)    NULL,
    DiemTichLuy     INT             NOT NULL CONSTRAINT DF_KHACHHANG_Diem DEFAULT (0),
    CONSTRAINT PK_KHACHHANG PRIMARY KEY (MaKhachHang),
    CONSTRAINT CK_KHACHHANG_HoTen CHECK (LEN(LTRIM(RTRIM(HoTen))) > 0),
    CONSTRAINT CK_KHACHHANG_Loai CHECK (LoaiKhachHang IN (N'Cá nhân', N'Doanh nghiệp B2B')),
    CONSTRAINT CK_KHACHHANG_Diem CHECK (DiemTichLuy >= 0),
    CONSTRAINT CK_KHACHHANG_VangLaiKhongDiem CHECK (SoDienThoai IS NOT NULL OR DiemTichLuy = 0)
);
GO

CREATE UNIQUE NONCLUSTERED INDEX UX_KHACHHANG_SoDienThoai
ON dbo.KHACHHANG (SoDienThoai)
WHERE SoDienThoai IS NOT NULL;
GO

-- Bảng 4: CA — Danh mục 3 khung ca làm việc cố định (4 cột)
CREATE TABLE dbo.CA (
    MaCa        VARCHAR(10)     NOT NULL,
    TenCa       NVARCHAR(50)    NOT NULL,
    GioBatDau   TIME(0)         NOT NULL,
    GioKetThuc  TIME(0)         NOT NULL,
    CONSTRAINT PK_CA PRIMARY KEY (MaCa),
    CONSTRAINT CK_CA_KhungGio CHECK (GioKetThuc > GioBatDau)
);
GO

-- Bảng 5: NHANVIEN — Hồ sơ nhân sự, tài khoản đăng nhập & cấu hình lương (12 cột)
CREATE TABLE dbo.NHANVIEN (
    MaNhanVien          VARCHAR(20)     NOT NULL,
    HoTen               NVARCHAR(100)   NOT NULL,
    SoDienThoai         VARCHAR(15)     NOT NULL,
    SoCCCD              VARCHAR(20)     NOT NULL,
    TenDangNhap         VARCHAR(50)     NOT NULL,
    MatKhau             VARCHAR(255)    NOT NULL,
    VaiTro              NVARCHAR(30)    NOT NULL,
    TrangThaiLamViec    NVARCHAR(30)    NOT NULL CONSTRAINT DF_NHANVIEN_TrangThai DEFAULT (N'Đang làm việc'),
    LuongCoBan          DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_NHANVIEN_LuongCoBan DEFAULT (0),
    DonGiaMoiCa         DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_NHANVIEN_DonGiaMoiCa DEFAULT (0),
    TyLeHoaHongDon      DECIMAL(5, 2)   NOT NULL CONSTRAINT DF_NHANVIEN_TyLeHoaHong DEFAULT (0),
    HoaHongMoiLuotShip  DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_NHANVIEN_HoaHongShip DEFAULT (0),
    CONSTRAINT PK_NHANVIEN PRIMARY KEY (MaNhanVien),
    CONSTRAINT UQ_NHANVIEN_SoDienThoai UNIQUE (SoDienThoai),
    CONSTRAINT UQ_NHANVIEN_SoCCCD UNIQUE (SoCCCD),
    CONSTRAINT UQ_NHANVIEN_TenDangNhap UNIQUE (TenDangNhap),
    CONSTRAINT CK_NHANVIEN_VaiTro CHECK (VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy', N'Nhân viên giao hàng')),
    CONSTRAINT CK_NHANVIEN_TrangThai CHECK (TrangThaiLamViec IN (N'Đang làm việc', N'Đã nghỉ việc', N'Tạm khóa')),
    CONSTRAINT CK_NHANVIEN_CauHinhLuong CHECK (
        LuongCoBan >= 0
        AND DonGiaMoiCa >= 0
        AND TyLeHoaHongDon BETWEEN 0 AND 100
        AND HoaHongMoiLuotShip >= 0
    )
);
GO

-- Bảng 6: CALAMVIEC — Ca làm việc, Chấm công 3 ca & Đối soát két tiền mặt (12 cột)
CREATE TABLE dbo.CALAMVIEC (
    MaCaLamViec     VARCHAR(20)     NOT NULL,
    NgayLamViec     DATE            NOT NULL,
    MaCa            VARCHAR(10)     NOT NULL,
    MaNhanVien      VARCHAR(20)     NOT NULL,
    GioVao          DATETIME2(0)    NULL,
    GioRa           DATETIME2(0)    NULL,
    TrangThaiCong   NVARCHAR(30)    NOT NULL CONSTRAINT DF_CALAMVIEC_TrangThaiCong DEFAULT (N'Đúng giờ'),
    SoTienTheoSo    DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_CALAMVIEC_SoTienTheoSo DEFAULT (0),
    SoTienThucNhan  DECIMAL(14, 0)  NULL,
    ThoiGianBanGiao DATETIME2(0)    NULL,
    TrangThaiChotCa NVARCHAR(30)    NOT NULL CONSTRAINT DF_CALAMVIEC_TrangThaiChotCa DEFAULT (N'Đang mở'),
    GhiChu          NVARCHAR(300)   NULL,
    CONSTRAINT PK_CALAMVIEC PRIMARY KEY (MaCaLamViec),
    CONSTRAINT FK_CALAMVIEC_CA FOREIGN KEY (MaCa) REFERENCES dbo.CA(MaCa),
    CONSTRAINT FK_CALAMVIEC_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN(MaNhanVien),
    CONSTRAINT UQ_CALAMVIEC_NV_Ca_Ngay UNIQUE (MaNhanVien, MaCa, NgayLamViec),
    CONSTRAINT CK_CALAMVIEC_TrangThaiCong CHECK (
        TrangThaiCong IN (N'Đúng giờ', N'Đi trễ', N'Về sớm', N'Vắng mặt', N'Nghỉ có phép')
    ),
    CONSTRAINT CK_CALAMVIEC_TrangThaiChotCa CHECK (
        TrangThaiChotCa IN (N'Đang mở', N'Đã chốt ca', N'Đã đối soát', N'Không giữ két')
    ),
    CONSTRAINT CK_CALAMVIEC_GioVaoRa CHECK (GioRa IS NULL OR GioVao IS NULL OR GioRa >= GioVao),
    CONSTRAINT CK_CALAMVIEC_SoTien CHECK (SoTienTheoSo >= 0 AND (SoTienThucNhan IS NULL OR SoTienThucNhan >= 0)),
    CONSTRAINT CK_CALAMVIEC_KhongGiuKet CHECK (
        TrangThaiChotCa <> N'Không giữ két'
        OR (SoTienTheoSo = 0 AND SoTienThucNhan IS NULL AND ThoiGianBanGiao IS NULL)
    )
);
GO

-- Khóa cứng toàn cửa hàng tại một thời điểm chỉ có tối đa 1 ca két ở trạng thái Đang mở
CREATE UNIQUE NONCLUSTERED INDEX UX_CALAMVIEC_ChiMotCaDangMo
ON dbo.CALAMVIEC (TrangThaiChotCa)
WHERE TrangThaiChotCa = N'Đang mở';
GO

-- ============================================================================
-- NHÓM E (Bảng 19 đặt trước DONGIATSAY để tham chiếu FK MaKhuyenMai)
-- ============================================================================

-- Bảng 19: KHUYENMAI — Chương trình & mã giảm giá (14 cột)
CREATE TABLE dbo.KHUYENMAI (
    MaKhuyenMai     VARCHAR(20)     NOT NULL,
    MaCode          VARCHAR(30)     NOT NULL,
    TenChuongTrinh  NVARCHAR(150)   NOT NULL,
    LoaiGiam        NVARCHAR(20)    NOT NULL,
    GiaTriGiam      DECIMAL(12, 0)  NOT NULL,
    GiamToiDa       DECIMAL(12, 0)  NULL,
    DonToiThieu     DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_KHUYENMAI_DonToiThieu DEFAULT (0),
    GioBatDauApDung TIME(0)         NULL,
    GioKetThucApDung TIME(0)        NULL,
    NgayBatDau      DATE            NOT NULL,
    NgayKetThuc     DATE            NOT NULL,
    GioiHanLuot     INT             NULL,
    DaSuDung        INT             NOT NULL CONSTRAINT DF_KHUYENMAI_DaSuDung DEFAULT (0),
    TrangThai       NVARCHAR(30)    NOT NULL CONSTRAINT DF_KHUYENMAI_TrangThai DEFAULT (N'Đang áp dụng'),
    CONSTRAINT PK_KHUYENMAI PRIMARY KEY (MaKhuyenMai),
    CONSTRAINT UQ_KHUYENMAI_MaCode UNIQUE (MaCode),
    CONSTRAINT CK_KHUYENMAI_LoaiGiam CHECK (LoaiGiam IN (N'Phần trăm', N'Số tiền cố định')),
    CONSTRAINT CK_KHUYENMAI_GiaTri CHECK (
        GiaTriGiam > 0
        AND (LoaiGiam <> N'Phần trăm' OR GiaTriGiam <= 100)
        AND (GiamToiDa IS NULL OR GiamToiDa > 0)
        AND DonToiThieu >= 0
    ),
    CONSTRAINT CK_KHUYENMAI_NgayGio CHECK (
        NgayKetThuc >= NgayBatDau
        AND (
            (GioBatDauApDung IS NULL AND GioKetThucApDung IS NULL)
            OR (GioBatDauApDung IS NOT NULL AND GioKetThucApDung IS NOT NULL AND GioKetThucApDung > GioBatDauApDung)
        )
    ),
    CONSTRAINT CK_KHUYENMAI_Luot CHECK (
        DaSuDung >= 0
        AND (GioiHanLuot IS NULL OR (GioiHanLuot > 0 AND DaSuDung <= GioiHanLuot))
    ),
    CONSTRAINT CK_KHUYENMAI_TrangThai CHECK (TrangThai IN (N'Đang áp dụng', N'Tạm ngừng', N'Đã kết thúc'))
);
GO

-- Bảng 7: DONGIATSAY — Đơn giặt sấy trung tâm (17 cột)
CREATE TABLE dbo.DONGIATSAY (
    ViTriKeLuuKho NVARCHAR(30) NULL,
    MaDonGiat           VARCHAR(20)     NOT NULL,
    ThoiDiemTao         DATETIME2(0)    NOT NULL CONSTRAINT DF_DONGIATSAY_ThoiDiemTao DEFAULT (SYSDATETIME()),
    ThoiGianHenTra      DATETIME2(0)    NOT NULL,
    ThoiDiemTraDo       DATETIME2(0)    NULL,
    TrangThaiDon        NVARCHAR(30)    NOT NULL CONSTRAINT DF_DONGIATSAY_TrangThaiDon DEFAULT (N'Tiếp nhận'),
    TrangThaiThanhToan  NVARCHAR(30)    NOT NULL CONSTRAINT DF_DONGIATSAY_TrangThaiTT DEFAULT (N'Chưa thanh toán'),
    PhuongThucThanhToan NVARCHAR(30)    NULL,
    ThoiDiemThanhToan   DATETIME2(0)    NULL,
    GhiChu              NVARCHAR(500)   NULL,
    MaKhachHang         VARCHAR(20)     NOT NULL,
    MaNhanVien          VARCHAR(20)     NOT NULL,
    MaCaLamViec         VARCHAR(20)     NULL,
    MaTraCuu            VARCHAR(32)     NULL,
    MaIdempotency       VARCHAR(64)     NULL,
    MaKhuyenMai         VARCHAR(20)     NULL,
    SoTienGiam          DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_DONGIATSAY_SoTienGiam DEFAULT (0),
    DiemSuDung          INT             NOT NULL CONSTRAINT DF_DONGIATSAY_DiemSuDung DEFAULT (0),
    CONSTRAINT PK_DONGIATSAY PRIMARY KEY (MaDonGiat),
    CONSTRAINT FK_DONGIATSAY_KHACHHANG FOREIGN KEY (MaKhachHang) REFERENCES dbo.KHACHHANG(MaKhachHang),
    CONSTRAINT FK_DONGIATSAY_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN(MaNhanVien),
    CONSTRAINT FK_DONGIATSAY_CALAMVIEC FOREIGN KEY (MaCaLamViec) REFERENCES dbo.CALAMVIEC(MaCaLamViec),
    CONSTRAINT FK_DONGIATSAY_KHUYENMAI FOREIGN KEY (MaKhuyenMai) REFERENCES dbo.KHUYENMAI(MaKhuyenMai),
    CONSTRAINT CK_DONGIATSAY_TrangThaiDon CHECK (
        TrangThaiDon IN (N'Tiếp nhận', N'Đang giặt', N'Đang sấy/là', N'Chờ trả hàng', N'Đã trả hàng', N'Đã hủy')
    ),
    CONSTRAINT CK_DONGIATSAY_TrangThaiTT CHECK (
        TrangThaiThanhToan IN (N'Chưa thanh toán', N'Đã thanh toán', N'Ghi nợ B2B')
    ),
    CONSTRAINT CK_DONGIATSAY_PhuongThucTT CHECK (
        PhuongThucThanhToan IS NULL
        OR PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản', N'Ghi nợ B2B')
    ),
    CONSTRAINT CK_DONGIATSAY_KhuyenMai CHECK (
        SoTienGiam >= 0 AND (MaKhuyenMai IS NOT NULL OR SoTienGiam = 0)
    ),
    CONSTRAINT CK_DONGIATSAY_DiemSuDung CHECK (
        DiemSuDung >= 0 AND DiemSuDung % 100 = 0
    ),
    CONSTRAINT CK_DONGIATSAY_ThoiGianHen CHECK (ThoiGianHenTra >= ThoiDiemTao)
);
GO

CREATE UNIQUE NONCLUSTERED INDEX UX_DONGIATSAY_MaTraCuu
ON dbo.DONGIATSAY (MaTraCuu)
WHERE MaTraCuu IS NOT NULL;
GO

CREATE UNIQUE NONCLUSTERED INDEX UX_DONGIATSAY_MaIdempotency
ON dbo.DONGIATSAY (MaIdempotency)
WHERE MaIdempotency IS NOT NULL;
GO

-- Bảng 8: CHITIETDONGIAT — Chi tiết dòng dịch vụ của đơn (5 cột)
CREATE TABLE dbo.CHITIETDONGIAT (
    MaDonGiat               VARCHAR(20)     NOT NULL,
    MaDichVu                VARCHAR(20)     NOT NULL,
    SoLuong                 DECIMAL(10, 2)  NOT NULL CONSTRAINT DF_CTDG_SoLuong DEFAULT (0),
    DonGiaApDung            DECIMAL(12, 0)  NOT NULL,
    MucGiaToiThieuApDung    DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_CTDG_GiaSan DEFAULT (0),
    CONSTRAINT PK_CHITIETDONGIAT PRIMARY KEY (MaDonGiat, MaDichVu),
    CONSTRAINT FK_CTDG_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY(MaDonGiat),
    CONSTRAINT FK_CTDG_DICHVU FOREIGN KEY (MaDichVu) REFERENCES dbo.DICHVU(MaDichVu),
    CONSTRAINT CK_CTDG_SoLuong CHECK (SoLuong >= 0),
    CONSTRAINT CK_CTDG_DonGia CHECK (DonGiaApDung > 0),
    CONSTRAINT CK_CTDG_GiaSan CHECK (MucGiaToiThieuApDung >= 0)
);
GO

-- Bảng 9: YEUCAUGIAONHAN — Lượt lấy đồ & giao trả tận nơi kèm COD (12 cột)
CREATE TABLE dbo.YEUCAUGIAONHAN (
    SoTuiNhan INT NULL CHECK (SoTuiNhan >= 1),
    GhiChuBanGiao NVARCHAR(255) NULL,
    LyDoThatBai NVARCHAR(255) NULL,
    ThoiGianHenLaiDeXuat DATETIME2(0) NULL,
    ThoiDiemLayDo DATETIME2(0) NULL,
    ThoiDiemBanGiaoQuay DATETIME2(0) NULL,
    MaCaThuHoiCOD VARCHAR(20) NULL,
    ThoiDiemThuHoiCOD DATETIME2(0) NULL,
    CONSTRAINT FK_YCGN_CaCOD FOREIGN KEY (MaCaThuHoiCOD) REFERENCES dbo.CALAMVIEC(MaCaLamViec),
    CONSTRAINT CK_YCGN_MocCOD CHECK (
        (MaCaThuHoiCOD IS NULL AND ThoiDiemThuHoiCOD IS NULL)
        OR (MaCaThuHoiCOD IS NOT NULL AND ThoiDiemThuHoiCOD IS NOT NULL
            AND SoTienThuHo > 0 AND TrangThaiGiaoNhan = N'Giao thành công')
    ),
    CONSTRAINT CK_YCGN_DaLay CHECK (TrangThaiGiaoNhan <> N'Đã lấy đồ' OR
        (LoaiLuot = N'Lấy đồ tận nơi' AND SoTuiNhan IS NOT NULL AND ThoiDiemLayDo IS NOT NULL)),
    CONSTRAINT CK_YCGN_ThatBai CHECK (TrangThaiGiaoNhan <> N'Giao thất bại' OR
        (LyDoThatBai IS NOT NULL AND LEN(TRIM(LyDoThatBai)) > 0)),

    MaYeuCauGiaoNhan    VARCHAR(20)     NOT NULL,
    LoaiLuot            NVARCHAR(30)    NOT NULL,
    DiaChiLayGiao       NVARCHAR(255)   NOT NULL,
    SoDienThoaiNhan     VARCHAR(15)     NOT NULL,
    ThoiGianHen         DATETIME2(0)    NOT NULL,
    PhiGiaoNhan         DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_YCGN_Phi DEFAULT (20000),
    SoTienThuHo         DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_YCGN_ThuHo DEFAULT (0),
    TrangThaiGiaoNhan   NVARCHAR(40)    NOT NULL CONSTRAINT DF_YCGN_TrangThai DEFAULT (N'Chờ điều phối'),
    ThoiDiemCapNhat     DATETIME2(0)    NOT NULL CONSTRAINT DF_YCGN_CapNhat DEFAULT (SYSDATETIME()),
    GhiChu              NVARCHAR(255)   NULL,
    MaDonGiat           VARCHAR(20)     NOT NULL,
    MaNhanVien          VARCHAR(20)     NULL,
    CONSTRAINT PK_YEUCAUGIAONHAN PRIMARY KEY (MaYeuCauGiaoNhan),
    CONSTRAINT FK_YCGN_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY(MaDonGiat),
    CONSTRAINT FK_YCGN_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN(MaNhanVien),
    CONSTRAINT CK_YCGN_LoaiLuot CHECK (LoaiLuot IN (N'Lấy đồ tận nơi', N'Giao trả tận nơi')),
    CONSTRAINT CK_YCGN_TrangThai CHECK (
        TrangThaiGiaoNhan IN (
            N'Chờ điều phối', N'Đã nhận lượt', N'Đang thực hiện', N'Đã lấy đồ',
            N'Giao thành công', N'Giao thất bại', N'Đã hủy'
        )
    ),
    CONSTRAINT CK_YCGN_Tien CHECK (PhiGiaoNhan >= 0 AND SoTienThuHo >= 0),
    CONSTRAINT CK_YCGN_CODChiGiaoTra CHECK (LoaiLuot = N'Giao trả tận nơi' OR SoTienThuHo = 0)
);
GO

-- Bảng 10: SUCOBOITHUONG — Hồ sơ sự cố hư hỏng & bồi thường (7 cột)
CREATE TABLE dbo.SUCOBOITHUONG (
    MaSuCo              VARCHAR(20)     NOT NULL,
    HangMucHuHong       NVARCHAR(200)   NOT NULL,
    MoTaNguyenNhan      NVARCHAR(500)   NOT NULL,
    MucTienBoiThuong    DECIMAL(14, 0)  NOT NULL,
    ThoiDiemGhiNhan     DATETIME2(0)    NOT NULL CONSTRAINT DF_SUCO_ThoiDiem DEFAULT (SYSDATETIME()),
    TrangThaiXuLy       NVARCHAR(30)    NOT NULL CONSTRAINT DF_SUCO_TrangThai DEFAULT (N'Chờ duyệt'),
    MaDonGiat           VARCHAR(20)     NOT NULL,
    CONSTRAINT PK_SUCOBOITHUONG PRIMARY KEY (MaSuCo),
    CONSTRAINT FK_SUCO_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY(MaDonGiat),
    CONSTRAINT CK_SUCO_MucTien CHECK (MucTienBoiThuong >= 0),
    CONSTRAINT CK_SUCO_TrangThai CHECK (TrangThaiXuLy IN (N'Chờ duyệt', N'Đã duyệt', N'Đã bồi thường', N'Từ chối'))
);
GO

-- ============================================================================
-- NHÓM B: KHO VẬT TƯ TIÊU HAO (5 BẢNG)
-- ============================================================================

-- Bảng 11: VATTU — Danh mục vật tư tiêu hao & tồn kho (5 cột)
CREATE TABLE dbo.VATTU (
    MaVatTu         VARCHAR(20)     NOT NULL,
    TenVatTu        NVARCHAR(100)   NOT NULL,
    DonViTinh       NVARCHAR(30)    NOT NULL,
    SoLuongTon      DECIMAL(10, 2)  NOT NULL CONSTRAINT DF_VATTU_Ton DEFAULT (0),
    MucTonToiThieu  DECIMAL(10, 2)  NOT NULL CONSTRAINT DF_VATTU_ToiThieu DEFAULT (0),
    CONSTRAINT PK_VATTU PRIMARY KEY (MaVatTu),
    CONSTRAINT CK_VATTU_SoLuong CHECK (SoLuongTon >= 0 AND MucTonToiThieu >= 0)
);
GO

-- Bảng 12: NHACUNGCAP — Danh mục nhà cung cấp vật tư (5 cột)
CREATE TABLE dbo.NHACUNGCAP (
    MaNhaCungCap    VARCHAR(20)     NOT NULL,
    TenNhaCungCap   NVARCHAR(150)   NOT NULL,
    SoDienThoai     VARCHAR(15)     NOT NULL,
    DiaChi          NVARCHAR(255)   NULL,
    GhiChu          NVARCHAR(255)   NULL,
    CONSTRAINT PK_NHACUNGCAP PRIMARY KEY (MaNhaCungCap)
);
GO

-- Bảng 13: PHIEUNHAPVATTU — Phiếu nhập kho vật tư (4 cột)
CREATE TABLE dbo.PHIEUNHAPVATTU (
    MaPhieuNhap     VARCHAR(20)     NOT NULL,
    ThoiDiemNhap    DATETIME2(0)    NOT NULL CONSTRAINT DF_PHIEUNHAP_ThoiDiem DEFAULT (SYSDATETIME()),
    TrangThaiDuyet  NVARCHAR(30)    NOT NULL CONSTRAINT DF_PHIEUNHAP_TrangThai DEFAULT (N'Chờ duyệt'),
    MaNhaCungCap    VARCHAR(20)     NOT NULL,
    CONSTRAINT PK_PHIEUNHAPVATTU PRIMARY KEY (MaPhieuNhap),
    CONSTRAINT FK_PHIEUNHAP_NCC FOREIGN KEY (MaNhaCungCap) REFERENCES dbo.NHACUNGCAP(MaNhaCungCap),
    CONSTRAINT CK_PHIEUNHAP_TrangThai CHECK (TrangThaiDuyet IN (N'Chờ duyệt', N'Đã duyệt', N'Đã hủy'))
);
GO

-- Bảng 14: CHITIETPHIEUNHAP — Chi tiết dòng vật tư nhập kho (4 cột)
CREATE TABLE dbo.CHITIETPHIEUNHAP (
    MaVatTu         VARCHAR(20)     NOT NULL,
    MaPhieuNhap     VARCHAR(20)     NOT NULL,
    SoLuongNhap     DECIMAL(10, 2)  NOT NULL,
    DonGiaNhap      DECIMAL(12, 0)  NOT NULL,
    CONSTRAINT PK_CHITIETPHIEUNHAP PRIMARY KEY (MaVatTu, MaPhieuNhap),
    CONSTRAINT FK_CTPN_VATTU FOREIGN KEY (MaVatTu) REFERENCES dbo.VATTU(MaVatTu),
    CONSTRAINT FK_CTPN_PHIEUNHAP FOREIGN KEY (MaPhieuNhap) REFERENCES dbo.PHIEUNHAPVATTU(MaPhieuNhap),
    CONSTRAINT CK_CTPN_SoLuongGia CHECK (SoLuongNhap > 0 AND DonGiaNhap >= 0)
);
GO

-- Bảng 15: SUDUNGVATTU — Nhật ký xuất dùng vật tư tiêu hao (5 cột)
CREATE TABLE dbo.SUDUNGVATTU (
    MaLanSuDung     VARCHAR(20)     NOT NULL,
    SoLuongXuatDung DECIMAL(10, 2)  NOT NULL,
    ThoiDiemCapNhat DATETIME2(0)    NOT NULL CONSTRAINT DF_SDVT_ThoiDiem DEFAULT (SYSDATETIME()),
    MaVatTu         VARCHAR(20)     NOT NULL,
    MaNhanVien      VARCHAR(20)     NOT NULL,
    CONSTRAINT PK_SUDUNGVATTU PRIMARY KEY (MaLanSuDung),
    CONSTRAINT FK_SDVT_VATTU FOREIGN KEY (MaVatTu) REFERENCES dbo.VATTU(MaVatTu),
    CONSTRAINT FK_SDVT_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN(MaNhanVien),
    CONSTRAINT CK_SDVT_SoLuong CHECK (SoLuongXuatDung > 0)
);
GO

-- ============================================================================
-- NHÓM C: NHẬT KÝ KIỂM TOÁN & TRUY VẾT (1 BẢNG)
-- ============================================================================

-- Bảng 16: NHATKYTHAOTAC — Sổ nhật ký kiểm toán & bằng chứng liên hệ quá hạn (6 cột)
CREATE TABLE dbo.NHATKYTHAOTAC (
    MaNhatKy        BIGINT IDENTITY(1, 1) NOT NULL,
    ThoiDiemThaoTac DATETIME2(0)    NOT NULL CONSTRAINT DF_NKTT_ThoiDiem DEFAULT (SYSDATETIME()),
    HanhDong        NVARCHAR(100)   NOT NULL,
    DoiTuongTacDong NVARCHAR(100)   NOT NULL,
    ChiTietThayDoi  NVARCHAR(1000)  NULL,
    MaNhanVien      VARCHAR(20)     NOT NULL,
    CONSTRAINT PK_NHATKYTHAOTAC PRIMARY KEY (MaNhatKy),
    CONSTRAINT FK_NKTT_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN(MaNhanVien)
);
GO

-- ============================================================================
-- NHÓM D: ĐỒ TỒN QUÁ HẠN, GIA HẠN LƯU KHO & THANH LÝ (2 BẢNG)
-- ============================================================================

-- Bảng 17: GIAHANLUUKHO — Giao dịch gia hạn giữ đồ & thu phí lưu kho (12 cột)
CREATE TABLE dbo.GIAHANLUUKHO (
    MaGiaHan            VARCHAR(20)     NOT NULL,
    MaDonGiat           VARCHAR(20)     NOT NULL,
    TuNgay              DATE            NOT NULL,
    DenNgay             DATE            NOT NULL,
    PhiLuuKho           DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_GHLK_Phi DEFAULT (0),
    PhuongThucThanhToan NVARCHAR(30)    NULL,
    TrangThaiThanhToan  NVARCHAR(30)    NOT NULL CONSTRAINT DF_GHLK_TrangThai DEFAULT (N'Chờ thanh toán'),
    KenhYeuCau          NVARCHAR(30)    NOT NULL CONSTRAINT DF_GHLK_Kenh DEFAULT (N'Tại quầy'),
    ThoiDiemTao         DATETIME2(0)    NOT NULL CONSTRAINT DF_GHLK_ThoiDiem DEFAULT (SYSDATETIME()),
    MaCaLamViec         VARCHAR(20)     NULL,
    MaNhanVien          VARCHAR(20)     NULL,
    GhiChu              NVARCHAR(300)   NULL,
    CONSTRAINT PK_GIAHANLUUKHO PRIMARY KEY (MaGiaHan),
    CONSTRAINT FK_GHLK_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY(MaDonGiat),
    CONSTRAINT FK_GHLK_CALAMVIEC FOREIGN KEY (MaCaLamViec) REFERENCES dbo.CALAMVIEC(MaCaLamViec),
    CONSTRAINT FK_GHLK_NHANVIEN FOREIGN KEY (MaNhanVien) REFERENCES dbo.NHANVIEN(MaNhanVien),
    CONSTRAINT CK_GHLK_NgayPhi CHECK (DenNgay > TuNgay AND PhiLuuKho >= 0),
    CONSTRAINT CK_GHLK_TrangThai CHECK (TrangThaiThanhToan IN (N'Chờ thanh toán', N'Đã thanh toán', N'Đã hủy')),
    CONSTRAINT CK_GHLK_PTTT CHECK (
        PhuongThucThanhToan IS NULL OR PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản')
    ),
    CONSTRAINT CK_GHLK_Kenh CHECK (KenhYeuCau IN (N'Tại quầy', N'Cổng khách hàng', N'Điện thoại/Zalo')),
    CONSTRAINT CK_GHLK_TienMatCa CHECK (
        PhuongThucThanhToan <> N'Tiền mặt' OR TrangThaiThanhToan <> N'Đã thanh toán' OR MaCaLamViec IS NOT NULL
    )
);
GO

-- Bảng 18: THANHLYDOTON — Xử lý đồ tồn quá 1 năm theo 1 bước bởi Chủ tiệm (10 cột)
CREATE TABLE dbo.THANHLYDOTON (
    TieuDeCongKhai NVARCHAR(150) NULL,
    MoTaCongKhai NVARCHAR(255) NULL,
    TinhTrangDo NVARCHAR(100) NULL,
    GiaNiemYet DECIMAL(12,0) NULL,
    TrangThaiKe2Hand NVARCHAR(20) NOT NULL CONSTRAINT DF_TLDT_Ke DEFAULT N'Không bán',
    ThoiDiemBan DATETIME2(0) NULL,
    MaThanhLy           VARCHAR(20)     NOT NULL,
    MaDonGiat           VARCHAR(20)     NOT NULL,
    HinhThucXuLy        NVARCHAR(30)    NOT NULL,
    MoTaDoTon           NVARCHAR(200)   NOT NULL,
    GiaThanhLy          DECIMAL(12, 0)  NOT NULL CONSTRAINT DF_TLDT_Gia DEFAULT (0),
    PhuongThucThanhToan NVARCHAR(30)    NULL,
    MaChuTiem           VARCHAR(20)     NOT NULL,
    MaCaLamViec         VARCHAR(20)     NULL,
    ThoiDiemXuLy        DATETIME2(0)    NOT NULL CONSTRAINT DF_TLDT_ThoiDiem DEFAULT (SYSDATETIME()),
    GhiChu              NVARCHAR(300)   NULL,
    CONSTRAINT PK_THANHLYDOTON PRIMARY KEY (MaThanhLy),
    CONSTRAINT UQ_THANHLYDOTON_MaDonGiat UNIQUE (MaDonGiat),
    CONSTRAINT FK_TLDT_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY(MaDonGiat),
    CONSTRAINT FK_TLDT_CHUTIEM FOREIGN KEY (MaChuTiem) REFERENCES dbo.NHANVIEN(MaNhanVien),
    CONSTRAINT FK_TLDT_CALAMVIEC FOREIGN KEY (MaCaLamViec) REFERENCES dbo.CALAMVIEC(MaCaLamViec),
    CONSTRAINT CK_TLDT_HinhThuc CHECK (HinhThucXuLy IN (N'Bán thanh lý', N'Từ thiện', N'Tiêu hủy')),
    CONSTRAINT CK_TLDT_NiemYet CHECK (
        (HinhThucXuLy = N'Bán thanh lý' AND TrangThaiKe2Hand IN (N'Đang bán', N'Đã bán')
            AND GiaNiemYet IS NOT NULL AND GiaNiemYet > 0
            AND TieuDeCongKhai IS NOT NULL AND LEN(TRIM(TieuDeCongKhai)) > 0
            AND TinhTrangDo IS NOT NULL AND LEN(TRIM(TinhTrangDo)) > 0)
        OR (HinhThucXuLy IN (N'Từ thiện', N'Tiêu hủy') AND TrangThaiKe2Hand = N'Không bán'
            AND GiaNiemYet IS NULL AND TieuDeCongKhai IS NULL AND TinhTrangDo IS NULL AND MoTaCongKhai IS NULL)
    ),
    CONSTRAINT CK_TLDT_ThucThu CHECK (
        (TrangThaiKe2Hand = N'Đã bán' AND GiaThanhLy > 0 AND ThoiDiemBan IS NOT NULL
            AND PhuongThucThanhToan IS NOT NULL
            AND ((PhuongThucThanhToan = N'Tiền mặt' AND MaCaLamViec IS NOT NULL)
                OR PhuongThucThanhToan = N'Chuyển khoản'))
        OR (TrangThaiKe2Hand IN (N'Đang bán', N'Không bán') AND GiaThanhLy = 0
            AND ThoiDiemBan IS NULL AND PhuongThucThanhToan IS NULL AND MaCaLamViec IS NULL)
    )
);
GO

-- ============================================================================
-- NHÓM E (Tiếp theo): CỔNG KHÁCH HÀNG — ĐẶT LỊCH & ĐÁNH GIÁ (2 BẢNG)
-- ============================================================================

-- Bảng 20: DATLICHONLINE — Yêu cầu đặt lịch lấy đồ qua Cổng Khách hàng (12 cột)
CREATE TABLE dbo.DATLICHONLINE (
    LyDoHuy NVARCHAR(255) NULL,
    NguoiHuy NVARCHAR(20) NULL CHECK (NguoiHuy IN (N'Khách hàng', N'Nhân viên')),
    MaDatLich           VARCHAR(20)     NOT NULL,
    HoTenKhach          NVARCHAR(100)   NOT NULL,
    SoDienThoai         VARCHAR(15)     NOT NULL,
    DiaChiLayDo         NVARCHAR(255)   NOT NULL,
    ThoiGianHenLay      DATETIME2(0)    NOT NULL,
    NhomDichVuDuKien    NVARCHAR(100)   NOT NULL,
    GhiChu              NVARCHAR(400)   NULL,
    TrangThaiDatLich    NVARCHAR(30)    NOT NULL CONSTRAINT DF_DLO_TrangThai DEFAULT (N'Chờ xác nhận'),
    MaDonGiat           VARCHAR(20)     NULL,
    MaNhanVienXuLy      VARCHAR(20)     NULL,
    ThoiDiemTao         DATETIME2(0)    NOT NULL CONSTRAINT DF_DLO_ThoiDiemTao DEFAULT (SYSDATETIME()),
    ThoiDiemCapNhat     DATETIME2(0)    NOT NULL CONSTRAINT DF_DLO_ThoiDiemCN DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_DATLICHONLINE PRIMARY KEY (MaDatLich),
    CONSTRAINT FK_DLO_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY(MaDonGiat),
    CONSTRAINT FK_DLO_NHANVIEN FOREIGN KEY (MaNhanVienXuLy) REFERENCES dbo.NHANVIEN(MaNhanVien),
    CONSTRAINT CK_DLO_TrangThai CHECK (TrangThaiDatLich IN (N'Chờ xác nhận', N'Đã xác nhận', N'Đã hủy'))
);
GO

CREATE UNIQUE NONCLUSTERED INDEX UX_DATLICHONLINE_MaDonGiat
ON dbo.DATLICHONLINE (MaDonGiat)
WHERE MaDonGiat IS NOT NULL;
GO

-- Bảng 21: DANHGIADICHVU — Đánh giá chất lượng dịch vụ sau đơn hàng (6 cột)
CREATE TABLE dbo.DANHGIADICHVU (
    MaDanhGia       VARCHAR(20)     NOT NULL,
    MaDonGiat       VARCHAR(20)     NOT NULL,
    SoSao           TINYINT         NOT NULL,
    TheNhanXet      NVARCHAR(250)   NULL,
    NhanXet         NVARCHAR(500)   NULL,
    ThoiDiemDanhGia DATETIME2(0)    NOT NULL CONSTRAINT DF_DGDV_ThoiDiem DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_DANHGIADICHVU PRIMARY KEY (MaDanhGia),
    CONSTRAINT UQ_DANHGIADICHVU_MaDonGiat UNIQUE (MaDonGiat),
    CONSTRAINT FK_DGDV_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY(MaDonGiat),
    CONSTRAINT CK_DGDV_SoSao CHECK (SoSao BETWEEN 1 AND 5)
);
GO

-- ============================================================================
-- NHÓM F: HỢP ĐỒNG & CÔNG NỢ DOANH NGHIỆP B2B (4 BẢNG — CHUẨN BCNF)
-- ============================================================================

-- Bảng 22: HOPDONGB2B — Hợp đồng giặt sấy doanh nghiệp B2B (16 cột)
CREATE TABLE dbo.HOPDONGB2B (
    MaHopDong           VARCHAR(20)     NOT NULL,
    MaKhachHang         VARCHAR(20)     NOT NULL,
    SoHopDong           VARCHAR(40)     NOT NULL,
    TenDonVi            NVARCHAR(150)   NOT NULL,
    LoaiDoiTac          NVARCHAR(40)    NOT NULL,
    NguoiDaiDien        NVARCHAR(100)   NULL,
    SoDienThoaiLienHe   VARCHAR(15)     NULL,
    TyLeChietKhau       DECIMAL(5, 2)   NOT NULL CONSTRAINT DF_HDB2B_ChietKhau DEFAULT (0),
    ChuKyDoiSoat        NVARCHAR(20)    NOT NULL CONSTRAINT DF_HDB2B_ChuKy DEFAULT (N'Hàng tháng'),
    NgayChotSo          TINYINT         NOT NULL CONSTRAINT DF_HDB2B_NgayChot DEFAULT (25),
    HanMucCongNo        DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_HDB2B_HanMuc DEFAULT (0),
    NgayBatDau          DATE            NOT NULL,
    NgayKetThuc         DATE            NOT NULL,
    TrangThaiHopDong    NVARCHAR(30)    NOT NULL CONSTRAINT DF_HDB2B_TrangThai DEFAULT (N'Đang hiệu lực'),
    GhiChu              NVARCHAR(400)   NULL,
    ThoiDiemTao         DATETIME2(0)    NOT NULL CONSTRAINT DF_HDB2B_ThoiDiem DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_HOPDONGB2B PRIMARY KEY (MaHopDong),
    CONSTRAINT UQ_HOPDONGB2B_SoHopDong UNIQUE (SoHopDong),
    CONSTRAINT FK_HDB2B_KHACHHANG FOREIGN KEY (MaKhachHang) REFERENCES dbo.KHACHHANG(MaKhachHang),
    CONSTRAINT CK_HDB2B_LoaiDoiTac CHECK (LoaiDoiTac IN (N'Khách sạn', N'Homestay', N'Spa', N'Nhà hàng', N'Khác')),
    CONSTRAINT CK_HDB2B_ChietKhau CHECK (TyLeChietKhau BETWEEN 0 AND 50),
    CONSTRAINT CK_HDB2B_ChuKy CHECK (ChuKyDoiSoat IN (N'Hàng tuần', N'Hàng tháng')),
    CONSTRAINT CK_HDB2B_NgayChot CHECK (NgayChotSo BETWEEN 1 AND 28),
    CONSTRAINT CK_HDB2B_HanMuc CHECK (HanMucCongNo >= 0),
    CONSTRAINT CK_HDB2B_NgayHieuLuc CHECK (NgayKetThuc >= NgayBatDau),
    CONSTRAINT CK_HDB2B_TrangThai CHECK (TrangThaiHopDong IN (N'Đang hiệu lực', N'Tạm ngưng', N'Hết hạn', N'Đã thanh lý'))
);
GO

-- Bảng 23: BANGKECONGNOB2B — Bảng kê đối soát & tất toán công nợ B2B (16 cột)
CREATE TABLE dbo.BANGKECONGNOB2B (
    MaBangKe            VARCHAR(20)     NOT NULL,
    MaHopDong           VARCHAR(20)     NOT NULL,
    TuNgay              DATE            NOT NULL,
    DenNgay             DATE            NOT NULL,
    SoDonTrongKy        INT             NOT NULL,
    TongTienDichVu      DECIMAL(14, 0)  NOT NULL,
    TongPhiGiaoNhan     DECIMAL(14, 0)  NOT NULL CONSTRAINT DF_BKB2B_PhiGN DEFAULT (0),
    HanThanhToan        DATE            NOT NULL,
    ThoiDiemChot        DATETIME2(0)    NOT NULL CONSTRAINT DF_BKB2B_ThoiDiemChot DEFAULT (SYSDATETIME()),
    MaNhanVienChot      VARCHAR(20)     NOT NULL,
    TrangThaiThanhToan  NVARCHAR(30)    NOT NULL CONSTRAINT DF_BKB2B_TrangThaiTT DEFAULT (N'Chưa thanh toán'),
    PhuongThucThanhToan NVARCHAR(30)    NULL,
    ThoiDiemThanhToan   DATETIME2(0)    NULL,
    MaCaLamViec         VARCHAR(20)     NULL,
    MaNhanVienThu       VARCHAR(20)     NULL,
    GhiChu              NVARCHAR(400)   NULL,
    CONSTRAINT PK_BANGKECONGNOB2B PRIMARY KEY (MaBangKe),
    CONSTRAINT FK_BKB2B_HOPDONG FOREIGN KEY (MaHopDong) REFERENCES dbo.HOPDONGB2B(MaHopDong),
    CONSTRAINT FK_BKB2B_NVCHOT FOREIGN KEY (MaNhanVienChot) REFERENCES dbo.NHANVIEN(MaNhanVien),
    CONSTRAINT FK_BKB2B_CALAMVIEC FOREIGN KEY (MaCaLamViec) REFERENCES dbo.CALAMVIEC(MaCaLamViec),
    CONSTRAINT FK_BKB2B_NVTHU FOREIGN KEY (MaNhanVienThu) REFERENCES dbo.NHANVIEN(MaNhanVien),
    CONSTRAINT CK_BKB2B_KyChot CHECK (DenNgay >= TuNgay AND SoDonTrongKy > 0),
    CONSTRAINT CK_BKB2B_TongTien CHECK (TongTienDichVu >= 0 AND TongPhiGiaoNhan >= 0),
    CONSTRAINT CK_BKB2B_TrangThaiTT CHECK (TrangThaiThanhToan IN (N'Chưa thanh toán', N'Đã thanh toán')),
    CONSTRAINT CK_BKB2B_PTTT CHECK (
        PhuongThucThanhToan IS NULL OR PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản')
    ),
    CONSTRAINT CK_BKB2B_TatToan CHECK (
        (TrangThaiThanhToan = N'Chưa thanh toán'
            AND PhuongThucThanhToan IS NULL
            AND ThoiDiemThanhToan IS NULL
            AND MaCaLamViec IS NULL
            AND MaNhanVienThu IS NULL)
        OR (TrangThaiThanhToan = N'Đã thanh toán'
            AND PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản')
            AND ThoiDiemThanhToan IS NOT NULL
            AND MaNhanVienThu IS NOT NULL
            AND (PhuongThucThanhToan <> N'Tiền mặt' OR MaCaLamViec IS NOT NULL))
    )
);
GO

-- Bảng 24: DONGIATB2B — Liên kết Đơn giặt với Hợp đồng B2B (2 cột, chuẩn BCNF)
CREATE TABLE dbo.DONGIATB2B (
    MaDonGiat   VARCHAR(20) NOT NULL,
    MaHopDong   VARCHAR(20) NOT NULL,
    CONSTRAINT PK_DONGIATB2B PRIMARY KEY (MaDonGiat),
    CONSTRAINT FK_DGB2B_DONGIATSAY FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY(MaDonGiat),
    CONSTRAINT FK_DGB2B_HOPDONG FOREIGN KEY (MaHopDong) REFERENCES dbo.HOPDONGB2B(MaHopDong)
);
GO

-- Bảng 25: CHITIETBANGKEB2B — Liên kết Đơn B2B với Bảng kê công nợ (2 cột, chuẩn BCNF)
CREATE TABLE dbo.CHITIETBANGKEB2B (
    MaDonGiat   VARCHAR(20) NOT NULL,
    MaBangKe    VARCHAR(20) NOT NULL,
    CONSTRAINT PK_CHITIETBANGKEB2B PRIMARY KEY (MaDonGiat),
    CONSTRAINT FK_CTBK_DONGIATB2B FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATB2B(MaDonGiat),
    CONSTRAINT FK_CTBK_BANGKE FOREIGN KEY (MaBangKe) REFERENCES dbo.BANGKECONGNOB2B(MaBangKe)
);
GO

-- ============================================================================
-- NHÓM G: TÀI CHÍNH P&L & CHI PHÍ VẬN HÀNH (1 BẢNG)
-- ============================================================================

-- Bảng 26: CHIPHIVANHANH — Sổ chi phí vận hành & chi trả lương tháng (10 cột)
CREATE TABLE dbo.CHIPHIVANHANH (
    MaChiPhi            VARCHAR(20)     NOT NULL,
    NhomChiPhi          NVARCHAR(40)    NOT NULL,
    TenKhoanChi         NVARCHAR(200)   NOT NULL,
    SoTien              DECIMAL(14, 0)  NOT NULL,
    NgayChi             DATE            NOT NULL,
    PhuongThucChi       NVARCHAR(30)    NOT NULL CONSTRAINT DF_CPVH_PTTT DEFAULT (N'Chuyển khoản'),
    SoChungTu           VARCHAR(50)     NULL,
    GhiChu              NVARCHAR(400)   NULL,
    MaNhanVienGhiNhan   VARCHAR(20)     NOT NULL,
    ThoiDiemTao         DATETIME2(0)    NOT NULL CONSTRAINT DF_CPVH_ThoiDiem DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_CHIPHIVANHANH PRIMARY KEY (MaChiPhi),
    CONSTRAINT FK_CPVH_NHANVIEN FOREIGN KEY (MaNhanVienGhiNhan) REFERENCES dbo.NHANVIEN(MaNhanVien),
    CONSTRAINT CK_CPVH_Nhom CHECK (
        NhomChiPhi IN (N'Mặt bằng', N'Điện', N'Nước', N'Bảo trì máy', N'Marketing', N'Lương nhân viên', N'Khác')
    ),
    CONSTRAINT CK_CPVH_SoTien CHECK (SoTien > 0),
    CONSTRAINT CK_CPVH_PTTT CHECK (PhuongThucChi IN (N'Tiền mặt', N'Chuyển khoản'))
);
GO

CREATE UNIQUE NONCLUSTERED INDEX UX_CHIPHIVANHANH_SoChungTu
ON dbo.CHIPHIVANHANH (SoChungTu)
WHERE SoChungTu IS NOT NULL;
GO

-- ============================================================================
-- CHỈ MỤC TỐI ƯU HIỆU NĂNG TRUY VẤN POS, CA, B2B, ĐỒ TỒN & P&L
-- ============================================================================
CREATE NONCLUSTERED INDEX IX_DONGIATSAY_KhachHang_Tao
ON dbo.DONGIATSAY (MaKhachHang, ThoiDiemTao DESC)
INCLUDE (TrangThaiDon, TrangThaiThanhToan, MaTraCuu);
GO

CREATE NONCLUSTERED INDEX IX_DONGIATSAY_Ca_ThanhToan
ON dbo.DONGIATSAY (MaCaLamViec, TrangThaiThanhToan, TrangThaiDon)
INCLUDE (PhuongThucThanhToan, ThoiDiemThanhToan, SoTienGiam, DiemSuDung);
GO

CREATE NONCLUSTERED INDEX IX_DONGIATSAY_QuaHan
ON dbo.DONGIATSAY (ThoiDiemTraDo, TrangThaiDon, ThoiDiemTao)
INCLUDE (MaKhachHang, TrangThaiThanhToan);
GO

CREATE NONCLUSTERED INDEX IX_CALAMVIEC_Ngay_TrangThai
ON dbo.CALAMVIEC (NgayLamViec, TrangThaiChotCa, MaNhanVien)
INCLUDE (MaCa, GioVao, GioRa, TrangThaiCong, SoTienTheoSo, SoTienThucNhan);
GO

CREATE NONCLUSTERED INDEX IX_YEUCAUGIAONHAN_Shipper_TrangThai
ON dbo.YEUCAUGIAONHAN (MaNhanVien, TrangThaiGiaoNhan, ThoiDiemCapNhat)
INCLUDE (MaDonGiat, LoaiLuot, PhiGiaoNhan, SoTienThuHo);
GO

CREATE NONCLUSTERED INDEX IX_YEUCAUGIAONHAN_Don
ON dbo.YEUCAUGIAONHAN (MaDonGiat, LoaiLuot)
INCLUDE (PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan);
GO

CREATE NONCLUSTERED INDEX IX_NHATKYTHAOTAC_LienHeQuaHan
ON dbo.NHATKYTHAOTAC (HanhDong, DoiTuongTacDong, ThoiDiemThaoTac)
INCLUDE (ChiTietThayDoi, MaNhanVien);
GO

CREATE NONCLUSTERED INDEX IX_GIAHANLUUKHO_Don
ON dbo.GIAHANLUUKHO (MaDonGiat, TrangThaiThanhToan, DenNgay)
INCLUDE (PhiLuuKho, PhuongThucThanhToan, MaCaLamViec, ThoiDiemTao);
GO

CREATE NONCLUSTERED INDEX IX_DONGIATB2B_HopDong
ON dbo.DONGIATB2B (MaHopDong, MaDonGiat);
GO

CREATE NONCLUSTERED INDEX IX_CHITIETBANGKEB2B_BangKe
ON dbo.CHITIETBANGKEB2B (MaBangKe, MaDonGiat);
GO

CREATE NONCLUSTERED INDEX IX_BANGKECONGNOB2B_HopDong_TT
ON dbo.BANGKECONGNOB2B (MaHopDong, TrangThaiThanhToan, ThoiDiemThanhToan)
INCLUDE (TongTienDichVu, TongPhiGiaoNhan, MaCaLamViec, PhuongThucThanhToan);
GO

CREATE NONCLUSTERED INDEX IX_CHIPHIVANHANH_Ngay_Nhom
ON dbo.CHIPHIVANHANH (NgayChi, NhomChiPhi)
INCLUDE (SoTien, SoChungTu);
GO

PRINT N'==> [01] Đã khởi tạo thành công CSDL [EVO_Laundry] với 29 bảng chuẩn 100% BCNF (255 cột, 42 khóa ngoại).';
GO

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
GO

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
GO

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
GO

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

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_YEUCAUGIAONHAN_Perf_HopLe_Phi' AND object_id = OBJECT_ID(N'dbo.YEUCAUGIAONHAN')
)
    CREATE NONCLUSTERED INDEX IX_YEUCAUGIAONHAN_Perf_HopLe_Phi
    ON dbo.YEUCAUGIAONHAN (MaDonGiat)
    INCLUDE (PhiGiaoNhan)
    WHERE TrangThaiGiaoNhan <> N'Đã hủy' AND TrangThaiGiaoNhan <> N'Giao thất bại';

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_PHIEUNHAPVATTU_Perf_DaDuyet' AND object_id = OBJECT_ID(N'dbo.PHIEUNHAPVATTU')
)
    CREATE NONCLUSTERED INDEX IX_PHIEUNHAPVATTU_Perf_DaDuyet
    ON dbo.PHIEUNHAPVATTU (MaPhieuNhap)
    INCLUDE (ThoiDiemNhap)
    WHERE TrangThaiDuyet = N'Đã duyệt';
GO
