-- ============================================================================
-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY (TP. HUẾ)
-- FILE 06: PHÂN QUYỀN 4 VAI TRÒ MỨC CƠ SỞ DỮ LIỆU (DATABASE ROLES - RBAC)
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
IF DATABASE_PRINCIPAL_ID(N'Role_KhachHang') IS NULL
    CREATE ROLE [Role_KhachHang];
GO

-- ============================================================================
-- 1. Role_ChuTiem: Toàn quyền quản trị, duyệt kho, sửa giá, thanh lý, B2B, P&L & lương
-- ============================================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON SCHEMA::dbo TO [Role_ChuTiem];
GRANT EXECUTE ON SCHEMA::dbo TO [Role_ChuTiem];
GO

-- ============================================================================
-- 2. Role_NhanVienQuay: Ghi dữ liệu qua Stored Procedures (SP-only writes);
--    Đọc nghiệp vụ POS/Kho/B2B/Đồ tồn + phiếu lương & chấm công của chính mình;
--    KHÔNG đọc P&L, chi phí vận hành, nhật ký kiểm toán hay đổi giá/duyệt kho/thanh lý
-- ============================================================================
GRANT SELECT ON dbo.NHOMDICHVU TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.DICHVU TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.KHACHHANG TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.CA TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.CALAMVIEC TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.DONGIATSAY TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.CHITIETDONGIAT TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.YEUCAUGIAONHAN TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.SUCOBOITHUONG TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.VATTU TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.NHACUNGCAP TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.PHIEUNHAPVATTU TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.CHITIETPHIEUNHAP TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.SUDUNGVATTU TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.GIAHANLUUKHO TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.THANHLYDOTON TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.KHUYENMAI TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.DATLICHONLINE TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.DANHGIADICHVU TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.HOPDONGB2B TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.BANGKECONGNOB2B TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.DONGIATB2B TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.CHITIETBANGKEB2B TO [Role_NhanVienQuay];

-- Views được phép đọc (vw_ChamCongCa & vw_BangLuongThang tự cô lập chỉ trả bản ghi của chính nhân viên qua SESSION_CONTEXT)
GRANT SELECT ON dbo.vw_DichVu TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_DonGiatSay_Nguon TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_DonGiatSay_TongHop TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_DonGiat_SLAUuTien TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.fn_ChuanHoaKhongDau TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_ChiTietDonGiat_ThanhTien TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_CanhBaoTonKhoVatTu TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_CanhBaoDoTonQuaHan TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_GiaHanLuuKho TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_DoiSoatCaLamViec TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_LichGiaoNhanShipper TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_HopDongB2B_CongNo TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_BangKeCongNoB2B TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_DanhGiaDichVu TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_ChamCongCa TO [Role_NhanVienQuay];
GRANT SELECT ON dbo.vw_BangLuongThang TO [Role_NhanVienQuay];

-- Stored Procedures nghiệp vụ quầy
GRANT EXECUTE ON dbo.sp_TiepNhanDonGiat TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_CapNhatKhoiLuongSauGiat TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ChuyenTrangThaiDon TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_TimKiemToanCucPOS TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ApDungKhuyenMaiChoDon TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ThanhToanDonGiat TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_TraCuuDonTheoSDT TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_TraCuuDonTheoMaTraCuu TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ThemKhachHang TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_CapNhatKhachHang TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_MoCaLamViec TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ChotVaBanGiaoCa TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ChamCongVaoCa TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ChamCongRaCa TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_TaoYeuCauGiaoNhan TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_CapNhatTrangThaiGiaoNhan TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_QuyTienThuHoVaoCa TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_LapHoSoSuCoBoiThuong TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_TaoPhieuNhapVatTu TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_GhiNhanSuDungVatTu TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ThemNhaCungCap TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_GhiNhanLienHeQuaHan TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_GiaHanLuuKho TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_XacNhanThanhToanGiaHanLuuKho TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_XacNhanDatLichOnline TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_LapDonGiatB2B TO [Role_NhanVienQuay];
GRANT EXECUTE ON dbo.sp_ThanhToanBangKeB2B TO [Role_NhanVienQuay];

-- Cấm ghi trực tiếp & cấm các bảng/View/SP quản trị của Chủ tiệm
DENY INSERT, UPDATE, DELETE ON dbo.NHOMDICHVU TO [Role_NhanVienQuay];
DENY INSERT, UPDATE, DELETE ON dbo.DICHVU TO [Role_NhanVienQuay];
DENY INSERT, UPDATE, DELETE ON dbo.KHACHHANG TO [Role_NhanVienQuay];
DENY INSERT, UPDATE, DELETE ON dbo.DONGIATSAY TO [Role_NhanVienQuay];
DENY INSERT, UPDATE, DELETE ON dbo.CHITIETDONGIAT TO [Role_NhanVienQuay];
DENY INSERT, UPDATE, DELETE ON dbo.CALAMVIEC TO [Role_NhanVienQuay];
DENY INSERT, UPDATE, DELETE ON dbo.THANHLYDOTON TO [Role_NhanVienQuay];
DENY SELECT ON dbo.NHATKYTHAOTAC TO [Role_NhanVienQuay];
DENY SELECT ON dbo.CHIPHIVANHANH TO [Role_NhanVienQuay];
DENY SELECT ON dbo.vw_ChiPhiVanHanh TO [Role_NhanVienQuay];
DENY SELECT ON dbo.vw_BaoCaoTaiChinhTheoNgay TO [Role_NhanVienQuay];
DENY SELECT ON dbo.vw_BaoCaoPnLThang TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_ThemDichVuMoi TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_CapNhatBangGiaDichVu TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_DoiTrangThaiDichVu TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_DuyetPhieuNhapVatTu TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_HuyPhieuNhapVatTu TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_ThemVatTuMoi TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_DoiSoatCaChuTiem TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_MoLaiCaChuTiem TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_CapNhatKetTienMat TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_XuLySuCoBoiThuong TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_ThemNhanVien TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_DoiTrangThaiNhanVien TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_XuLyThanhLyDoTon TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_TaoKhuyenMai TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_DoiTrangThaiKhuyenMai TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_TaoHopDongB2B TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_CapNhatHopDongB2B TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_ChotBangKeCongNoB2B TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_GhiNhanChiPhiVanHanh TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_XoaChiPhiVanHanh TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_CapNhatCauHinhLuong TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_ChiTraLuongThang TO [Role_NhanVienQuay];
GO

-- ============================================================================
-- 3. Role_NhanVienGiaoHang: Chỉ xem lịch giao nhận, chấm công & phiếu lương của chính mình
--    (cô lập qua SESSION_CONTEXT) và cập nhật giao nhận / chấm công qua SP
-- ============================================================================
GRANT SELECT ON dbo.vw_LichGiaoNhanShipper TO [Role_NhanVienGiaoHang];
GRANT SELECT ON dbo.vw_ChamCongCa TO [Role_NhanVienGiaoHang];
GRANT SELECT ON dbo.vw_BangLuongThang TO [Role_NhanVienGiaoHang];

GRANT EXECUTE ON dbo.sp_CapNhatTrangThaiGiaoNhan TO [Role_NhanVienGiaoHang];
GRANT EXECUTE ON dbo.sp_ChamCongVaoCa TO [Role_NhanVienGiaoHang];
GRANT EXECUTE ON dbo.sp_ChamCongRaCa TO [Role_NhanVienGiaoHang];

-- Chặn toàn bộ bảng gốc & Views nhạy cảm đối với Shipper
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.NHOMDICHVU TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.DICHVU TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.KHACHHANG TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.NHANVIEN TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.CALAMVIEC TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.DONGIATSAY TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.CHITIETDONGIAT TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.YEUCAUGIAONHAN TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.SUCOBOITHUONG TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.VATTU TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.NHATKYTHAOTAC TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.GIAHANLUUKHO TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.THANHLYDOTON TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.KHUYENMAI TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.HOPDONGB2B TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.BANGKECONGNOB2B TO [Role_NhanVienGiaoHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.CHIPHIVANHANH TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_DichVu TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_DonGiatSay_Nguon TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_DonGiatSay_TongHop TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_DonGiat_SLAUuTien TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_TimKiemToanCucPOS TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_DoiSoatCaLamViec TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_CanhBaoDoTonQuaHan TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_HopDongB2B_CongNo TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_BangKeCongNoB2B TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_ChiPhiVanHanh TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_BaoCaoTaiChinhTheoNgay TO [Role_NhanVienGiaoHang];
DENY SELECT ON dbo.vw_BaoCaoPnLThang TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_TiepNhanDonGiat TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_ThanhToanDonGiat TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_QuyTienThuHoVaoCa TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_CapNhatBangGiaDichVu TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_DuyetPhieuNhapVatTu TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_XuLyThanhLyDoTon TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_XacNhanThanhToanGiaHanLuuKho TO [Role_NhanVienGiaoHang];
DENY EXECUTE ON dbo.sp_ChiTraLuongThang TO [Role_NhanVienGiaoHang];
GO

GRANT SELECT ON dbo.vw_Ke2HandCongKhai TO Role_NhanVienQuay;
GRANT SELECT ON dbo.vw_LichSuGiaoNhan TO Role_NhanVienQuay, Role_NhanVienGiaoHang;
GRANT EXECUTE ON dbo.sp_NhanLuotGiaoNhan TO Role_NhanVienGiaoHang;
GRANT EXECUTE ON dbo.sp_QuyTienThuHoVaoCaTheoLo TO Role_NhanVienQuay;
GRANT EXECUTE ON dbo.sp_ChotBanKe2Hand TO Role_NhanVienQuay;
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.LICHSUGIAONHAN TO Role_NhanVienQuay, Role_NhanVienGiaoHang;
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.SODIACHIKHACHHANG TO Role_NhanVienQuay, Role_NhanVienGiaoHang;
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.DAIDIENB2B TO Role_NhanVienQuay, Role_NhanVienGiaoHang;
GO

GRANT EXECUTE ON dbo.sp_CapNhatViTriKe TO Role_NhanVienQuay;
GO
GRANT SELECT ON dbo.vw_LuotGiaoNhanChoNhan TO Role_NhanVienQuay, Role_NhanVienGiaoHang;
GRANT SELECT ON dbo.vw_DonGiatQuaHan_3Lop TO Role_NhanVienQuay;
GO

-- ============================================================================
-- 4. Role_KhachHang: Phân quyền tối thiểu cho Cổng Khách hàng (B2C & Đại diện B2B)
--    Chỉ đọc View công khai Zero-PII và thực thi các SP tác vụ cổng khách hàng;
--    Cấm tuyệt đối đọc/ghi trực tiếp mọi bảng gốc và các View/SP nội bộ nhạy cảm.
-- ============================================================================
GRANT SELECT ON dbo.vw_DichVu TO [Role_KhachHang];
GRANT SELECT ON dbo.vw_DanhGiaDichVu TO [Role_KhachHang];
GRANT SELECT ON dbo.vw_Ke2HandCongKhai TO [Role_KhachHang];

GRANT EXECUTE ON dbo.sp_TraCuuDonTheoMaTraCuu TO [Role_KhachHang];
GRANT EXECUTE ON dbo.sp_TaoDatLichOnline TO [Role_KhachHang];
GRANT EXECUTE ON dbo.sp_HuyDatLichOnlineKhachHang TO [Role_KhachHang];
GRANT EXECUTE ON dbo.sp_GuiDanhGiaDichVu TO [Role_KhachHang];
GRANT EXECUTE ON dbo.sp_GiaHanLuuKho TO [Role_KhachHang];
GRANT EXECUTE ON dbo.sp_YeuCauGiaoTraPortal TO [Role_KhachHang];
GRANT EXECUTE ON dbo.sp_LuuSoDiaChiKhachHang TO [Role_KhachHang];

-- Chặn đọc/ghi trực tiếp toàn bộ 29 bảng gốc (No Direct Table Read/Write)
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.NHOMDICHVU TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.DICHVU TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.KHACHHANG TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.CA TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.NHANVIEN TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.CALAMVIEC TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.KHUYENMAI TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.DONGIATSAY TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.CHITIETDONGIAT TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.YEUCAUGIAONHAN TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.LICHSUGIAONHAN TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.SUCOBOITHUONG TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.VATTU TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.NHACUNGCAP TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.PHIEUNHAPVATTU TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.CHITIETPHIEUNHAP TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.SUDUNGVATTU TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.NHATKYTHAOTAC TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.GIAHANLUUKHO TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.THANHLYDOTON TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.DATLICHONLINE TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.DANHGIADICHVU TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.SODIACHIKHACHHANG TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.HOPDONGB2B TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.DAIDIENB2B TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.DONGIATB2B TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.BANGKECONGNOB2B TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.CHITIETBANGKEB2B TO [Role_KhachHang];
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.CHIPHIVANHANH TO [Role_KhachHang];

-- Chặn toàn bộ Views & SPs nội bộ/quản trị đối với Role_KhachHang
DENY SELECT ON dbo.vw_DonGiatSay_Nguon TO [Role_KhachHang];
DENY SELECT ON dbo.vw_DonGiatSay_TongHop TO [Role_KhachHang];
DENY SELECT ON dbo.vw_DonGiat_SLAUuTien TO [Role_KhachHang];
DENY EXECUTE ON dbo.sp_TimKiemToanCucPOS TO [Role_KhachHang];
DENY SELECT ON dbo.vw_DoiSoatCaLamViec TO [Role_KhachHang];
DENY SELECT ON dbo.vw_CanhBaoTonKhoVatTu TO [Role_KhachHang];
DENY SELECT ON dbo.vw_CanhBaoDoTonQuaHan TO [Role_KhachHang];
DENY SELECT ON dbo.vw_DonGiatQuaHan_3Lop TO [Role_KhachHang];
DENY SELECT ON dbo.vw_LichGiaoNhanShipper TO [Role_KhachHang];
DENY SELECT ON dbo.vw_ChamCongCa TO [Role_KhachHang];
DENY SELECT ON dbo.vw_BangLuongThang TO [Role_KhachHang];
DENY SELECT ON dbo.vw_ChiPhiVanHanh TO [Role_KhachHang];
DENY SELECT ON dbo.vw_BaoCaoTaiChinhTheoNgay TO [Role_KhachHang];
DENY SELECT ON dbo.vw_BaoCaoPnLThang TO [Role_KhachHang];
DENY SELECT ON dbo.vw_HopDongB2B_CongNo TO [Role_KhachHang];
DENY SELECT ON dbo.vw_BangKeCongNoB2B TO [Role_KhachHang];

DENY EXECUTE ON dbo.sp_TiepNhanDonGiat TO [Role_KhachHang];
DENY EXECUTE ON dbo.sp_ThanhToanDonGiat TO [Role_KhachHang];
DENY EXECUTE ON dbo.sp_CapNhatBangGiaDichVu TO [Role_KhachHang];
DENY EXECUTE ON dbo.sp_DuyetPhieuNhapVatTu TO [Role_KhachHang];
DENY EXECUTE ON dbo.sp_XuLyThanhLyDoTon TO [Role_KhachHang];
DENY EXECUTE ON dbo.sp_ChotBangKeCongNoB2B TO [Role_KhachHang];
DENY EXECUTE ON dbo.sp_ChiTraLuongThang TO [Role_KhachHang];
DENY EXECUTE ON dbo.sp_ThemNhanVien TO [Role_KhachHang];
GO

GRANT EXECUTE ON dbo.sp_XuatChiTietBangKeB2B TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_XuatChiTietBangKeB2B TO [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY EXECUTE ON dbo.sp_XemTruocChotBangKeB2B TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY EXECUTE ON dbo.sp_BangDoChuyenKhoanB2C TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY EXECUTE ON dbo.sp_SoPhatSinhVatTu TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY EXECUTE ON dbo.sp_RaPhieuNhapNghiTrung TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
GO

GRANT EXECUTE ON dbo.sp_XuatChiTietBangKeB2B TO [Role_NhanVienQuay];
DENY EXECUTE ON dbo.sp_XuatChiTietBangKeB2B TO [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY EXECUTE ON dbo.sp_XemTruocChotBangKeB2B TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY EXECUTE ON dbo.sp_BangDoChuyenKhoanB2C TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY EXECUTE ON dbo.sp_SoPhatSinhVatTu TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY EXECUTE ON dbo.sp_RaPhieuNhapNghiTrung TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
GO

PRINT N'==> [06] Đã cấu hình phân quyền 4 Database Roles (Chủ tiệm, Nhân viên quầy, Nhân viên giao hàng, Khách hàng) cho lược đồ 29 bảng.';
GO

-- Wave 3: Báo cáo và cảnh báo dành riêng cho Chủ tiệm
DENY SELECT ON dbo.vw_ThongKe_DichVuGiaSan TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_HeatmapTiepNhan TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_HieuSuatCaKet TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_SLAXuLyDon TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_DonB2C TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_KhachHangRFM TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_CohortRetention TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_PhanTichRoiBo TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_HieuQuaKhuyenMai TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_ChatLuongVaSuCo TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_KhachVangLai TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_PheuDatLich TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_HieuSuatShipper TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_TuoiNoB2B TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_DuBaoCanKho TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_ChiPhiVatTuTrenKg TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_DoTon6Moc TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY SELECT ON dbo.vw_ThongKe_ThuHoi2Hand TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
DENY EXECUTE ON dbo.sp_TrungTamCanhBaoChuTiem TO [Role_NhanVienQuay], [Role_NhanVienGiaoHang], [Role_KhachHang];
GO

-- Database users dành cho EXECUTE AS USER của API (không có login riêng).
IF DATABASE_PRINCIPAL_ID(N'App_ChuTiem') IS NULL
    CREATE USER [App_ChuTiem] WITHOUT LOGIN;
IF ISNULL(IS_ROLEMEMBER(N'Role_ChuTiem', N'App_ChuTiem'), 0) <> 1
    ALTER ROLE [Role_ChuTiem] ADD MEMBER [App_ChuTiem];
IF DATABASE_PRINCIPAL_ID(N'App_NhanVienQuay') IS NULL
    CREATE USER [App_NhanVienQuay] WITHOUT LOGIN;
IF ISNULL(IS_ROLEMEMBER(N'Role_NhanVienQuay', N'App_NhanVienQuay'), 0) <> 1
    ALTER ROLE [Role_NhanVienQuay] ADD MEMBER [App_NhanVienQuay];
IF DATABASE_PRINCIPAL_ID(N'App_NhanVienGiaoHang') IS NULL
    CREATE USER [App_NhanVienGiaoHang] WITHOUT LOGIN;
IF ISNULL(IS_ROLEMEMBER(N'Role_NhanVienGiaoHang', N'App_NhanVienGiaoHang'), 0) <> 1
    ALTER ROLE [Role_NhanVienGiaoHang] ADD MEMBER [App_NhanVienGiaoHang];
IF DATABASE_PRINCIPAL_ID(N'App_KhachHang') IS NULL
    CREATE USER [App_KhachHang] WITHOUT LOGIN;
IF ISNULL(IS_ROLEMEMBER(N'Role_KhachHang', N'App_KhachHang'), 0) <> 1
    ALTER ROLE [Role_KhachHang] ADD MEMBER [App_KhachHang];
GO
