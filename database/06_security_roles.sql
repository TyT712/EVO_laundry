-- ============================================================================
-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY
-- FILE 06: PHÂN QUYỀN NGƯỜI DÙNG MỨC CƠ SỞ DỮ LIỆU (DATABASE ROLES - CÂU 19)
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
GO

IF DATABASE_PRINCIPAL_ID(N'Role_ChuTiem') IS NULL
    CREATE ROLE [Role_ChuTiem];
IF DATABASE_PRINCIPAL_ID(N'Role_NhanVienQuay') IS NULL
    CREATE ROLE [Role_NhanVienQuay];
IF DATABASE_PRINCIPAL_ID(N'Role_NhanVienGiaoHang') IS NULL
    CREATE ROLE [Role_NhanVienGiaoHang];
GO

-- 1. Role_ChuTiem: Toàn quyền quản trị, duyệt kho, sửa bảng giá, xem báo cáo tài chính & nhật ký
GRANT SELECT, INSERT, UPDATE, DELETE ON SCHEMA::dbo TO [Role_ChuTiem];
GRANT EXECUTE ON SCHEMA::dbo TO [Role_ChuTiem];
GO

-- 2. Role_NhanVienQuay: Thao tác đơn giặt, khách hàng, ca làm việc, kho & sự cố hoàn toàn qua Stored Procedures (SP-only writes - R09)
GRANT SELECT ON dbo.KHACHHANG TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.DICHVU TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.NHOMDICHVU TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.DONGIATSAY TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.CHITIETDONGIAT TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.YEUCAUGIAONHAN TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.SUCOBOITHUONG TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.VATTU TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.SUDUNGVATTU TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.NHACUNGCAP TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.PHIEUNHAPVATTU TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.CHITIETPHIEUNHAP TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.CA TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.CALAMVIEC TO [Role_NhanVienQuay];
REVOKE INSERT, UPDATE, DELETE ON dbo.KHACHHANG FROM [Role_NhanVienQuay];
REVOKE INSERT, UPDATE, DELETE ON dbo.DONGIATSAY FROM [Role_NhanVienQuay];
REVOKE INSERT, UPDATE, DELETE ON dbo.CHITIETDONGIAT FROM [Role_NhanVienQuay];
REVOKE INSERT, UPDATE, DELETE ON dbo.YEUCAUGIAONHAN FROM [Role_NhanVienQuay];
REVOKE INSERT, UPDATE, DELETE ON dbo.CALAMVIEC FROM [Role_NhanVienQuay];
REVOKE INSERT, UPDATE, DELETE ON dbo.SUCOBOITHUONG FROM [Role_NhanVienQuay];
REVOKE INSERT, UPDATE, DELETE ON dbo.SUDUNGVATTU FROM [Role_NhanVienQuay];
REVOKE INSERT, UPDATE, DELETE ON dbo.NHACUNGCAP FROM [Role_NhanVienQuay];
REVOKE INSERT, UPDATE, DELETE ON dbo.PHIEUNHAPVATTU FROM [Role_NhanVienQuay];
REVOKE INSERT, UPDATE, DELETE ON dbo.CHITIETPHIEUNHAP FROM [Role_NhanVienQuay];

GRANT SELECT ON dbo.vw_DonGiatSay_TongHop TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_DichVu TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_DonGiatSay_Nguon TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_TaiKhoanThanhVien TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_GiaHanLuuKho TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_DonBanThanhLy TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_BangKeCongNoB2B TO [Role_NhanVienQuay];
DENY SELECT ON dbo.vw_ChamCongCa TO [Role_NhanVienQuay];
DENY SELECT ON dbo.vw_ChiPhiVanHanh TO [Role_NhanVienQuay];
DENY SELECT ON dbo.vw_BangLuongThang TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_ChiTietDonGiat_ThanhTien TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_CanhBaoTonKhoVatTu TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_LichGiaoNhanShipper TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_DoiSoatCaLamViec TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_DoTonQuaHan_ChiTietV2 TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_KeThanhLy2Hand TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_KhachHangThanhVien TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_HopDongB2B_CongNo TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.HOPDONGB2B TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.BANGGIAB2B TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.BANGKECONGNOB2B TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.THANHTOANBANGKEB2B TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.GIAHANLUUKHO TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.LICHSULIENHEQUAHAN TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.DOTXULYDOTON TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.SANPHAMTHANHLY TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.DONBANTHANHLY TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.TAIKHOANTHANHVIEN TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.GIAODICHVI TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.GOIDICHVU TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.DANGKYGOIGIAT TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.SUDUNGGOIGIAT TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.KHUYENMAI TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.APDUNGKHUYENMAI TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.DANHGIADICHVU TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.DATLICHONLINE TO [Role_NhanVienQuay];

GRANT EXECUTE ON dbo.sp_TiepNhanDonGiat TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_CapNhatKhoiLuongSauGiat TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ChuyenTrangThaiDon TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ThanhToanDonGiat TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_TraCuuDonTheoSDT TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_TaoYeuCauGiaoNhan TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ChotVaBanGiaoCa TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_MoCaLamViec TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_CapNhatTrangThaiGiaoNhan TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_QuyTienThuHoVaoCa TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_TaoPhieuNhapVatTu TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_GhiNhanSuDungVatTu TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_LapHoSoSuCoBoiThuong TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ThemNhaCungCap TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ThemKhachHang TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_CapNhatKhachHang TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_GhiNhanLienHeQuaHan TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_GiaHanLuuKho TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_BanSanPhamThanhLy TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_NapViThanhVien TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_DangKyGoiGiat TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_KhauTruGoiGiatChoDon TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ApDungKhuyenMaiChoDon TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_XacNhanDatLichOnline TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_LapDonGiatB2B TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ThanhToanBangKeB2B TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_ChamCong_ChiTiet TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ChamCongVaoCa TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ChamCongRaCa TO [Role_NhanVienQuay];

DENY UPDATE, INSERT, DELETE ON dbo.DICHVU TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_CapNhatBangGiaDichVu TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_DuyetPhieuNhapVatTu TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_HuyPhieuNhapVatTu TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_DoiSoatCaChuTiem TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_MoLaiCaChuTiem TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_XuLySuCoBoiThuong TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_ThemDichVuMoi TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_DoiTrangThaiDichVu TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_ThemVatTuMoi TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_ThemNhanVien TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_DoiTrangThaiNhanVien TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_TaoDotXuLyDoTon TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_DuyetDotXuLyDoTon TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_TaoGoiDichVu TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_TaoKhuyenMai TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_DoiTrangThaiKhuyenMai TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_TaoHopDongB2B TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_CapNhatHopDongB2B TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_CauHinhBangGiaB2B TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_ChotBangKeCongNoB2B TO [Role_NhanVienQuay];
DENY SELECT ON dbo.vw_BaoCaoTaiChinhTheoNgay TO [Role_NhanVienQuay];
DENY SELECT ON dbo.vw_BaoCaoPnLThang TO [Role_NhanVienQuay];
DENY SELECT ON dbo.CHIPHIVANHANH TO [Role_NhanVienQuay];
DENY SELECT ON dbo.CAUHINHLUONG TO [Role_NhanVienQuay];
DENY SELECT ON dbo.BANGLUONGTHANG TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_GhiNhanChiPhiVanHanh TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_XoaChiPhiVanHanh TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_CapNhatCauHinhLuong TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_TinhBangLuongThang TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_CapNhatVaDuyetBangLuong TO [Role_NhanVienQuay];
GO

-- 3. Role_NhanVienGiaoHang: Chỉ xem View lịch giao nhận của chính mình (cô lập qua SESSION_CONTEXT) và cập nhật trạng thái duy nhất qua Stored Procedure (R06)
DENY SELECT ON dbo.vw_DichVu TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_DonGiatSay_Nguon TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_TaiKhoanThanhVien TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_GiaHanLuuKho TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_DonBanThanhLy TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_BangKeCongNoB2B TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_ChamCongCa TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_ChiPhiVanHanh TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_BangLuongThang TO [Role_NhanVienGiaoHang];
GRANT SELECT ON dbo.vw_LichGiaoNhanShipper TO [Role_NhanVienGiaoHang];
GRANT SELECT ON dbo.vw_ChamCong_ChiTiet TO [Role_NhanVienGiaoHang];
REVOKE SELECT, INSERT, UPDATE, DELETE ON dbo.YEUCAUGIAONHAN FROM [Role_NhanVienGiaoHang];
DENY INSERT, UPDATE, DELETE ON dbo.YEUCAUGIAONHAN TO [Role_NhanVienGiaoHang];
GRANT EXECUTE ON dbo.sp_CapNhatTrangThaiGiaoNhan TO [Role_NhanVienGiaoHang];
GRANT EXECUTE ON dbo.sp_ChamCongVaoCa TO [Role_NhanVienGiaoHang];
GRANT EXECUTE ON dbo.sp_ChamCongRaCa TO [Role_NhanVienGiaoHang];

DENY SELECT ON dbo.DICHVU TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.DONGIATSAY TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.KHACHHANG TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.VATTU TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.CALAMVIEC TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.SUCOBOITHUONG TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.NHANVIEN TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_BaoCaoTaiChinhTheoNgay TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.NHATKYTHAOTAC TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_CapNhatBangGiaDichVu TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_DuyetPhieuNhapVatTu TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_HuyPhieuNhapVatTu TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_DoiSoatCaChuTiem TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_MoLaiCaChuTiem TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_QuyTienThuHoVaoCa TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_XuLySuCoBoiThuong TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_ThemDichVuMoi TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_DoiTrangThaiDichVu TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_ThemVatTuMoi TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_ThemNhanVien TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_DoiTrangThaiNhanVien TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_GhiNhanLienHeQuaHan TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_GiaHanLuuKho TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_TaoDotXuLyDoTon TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_DuyetDotXuLyDoTon TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_BanSanPhamThanhLy TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_DoTonQuaHan_ChiTietV2 TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_KeThanhLy2Hand TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_KhachHangThanhVien TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_NapViThanhVien TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_DangKyGoiGiat TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_KhauTruGoiGiatChoDon TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_ApDungKhuyenMaiChoDon TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_TaoGoiDichVu TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_TaoKhuyenMai TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_DoiTrangThaiKhuyenMai TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_XacNhanDatLichOnline TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_HopDongB2B_CongNo TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_TaoHopDongB2B TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_CapNhatHopDongB2B TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_CauHinhBangGiaB2B TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_LapDonGiatB2B TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_ChotBangKeCongNoB2B TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_ThanhToanBangKeB2B TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_BaoCaoPnLThang TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.CHIPHIVANHANH TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.CAUHINHLUONG TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.BANGLUONGTHANG TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_GhiNhanChiPhiVanHanh TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_XoaChiPhiVanHanh TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_CapNhatCauHinhLuong TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_TinhBangLuongThang TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_CapNhatVaDuyetBangLuong TO [Role_NhanVienGiaoHang];
GO

PRINT N'==> [06] Đã cấu hình phân quyền 3 Database Roles (Chủ tiệm, Nhân viên quầy, Nhân viên giao hàng).';
GO
