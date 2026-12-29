-- ============================================================================
-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY (TP. HUẾ)
-- FILE 08: BỘ 37 CÂU TRUY VẤN KHAI THÁC DỮ LIỆU THUẦN ĐỌC (READ-ONLY)
-- Phục vụ trích dẫn báo cáo, minh họa Đại số quan hệ & SQL chuẩn (Phần I, Chương 4).
-- Lưu ý:
--   - File độc lập, KHÔNG chạy mặc định trong database/setup_db.ps1.
--   - 100% chỉ đọc (SELECT, bảng tạm #... tự hủy, cấu trúc điều khiển IF/WHILE);
--     không chứa lệnh ghi (INSERT/UPDATE/DELETE) và không tác động bảng/trigger.
--   - Các câu tính tiền dịch vụ (Câu 16, 32, 33) áp dụng đúng quy tắc giá sàn
--     tối thiểu nhóm Kg (MucGiaToiThieuApDung) và quy đổi điểm (DiemSuDung * 10)
--     khớp với dbo.fn_TinhTienDonGiat_ITVF của CSDL EVO_Laundry hiện hành.
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- ============================================================================
-- NHÓM 1. LỌC, CHIẾU VÀ SẮP XẾP (Phần I, 4.4.1)
-- ============================================================================

PRINT N'Câu 01. Địa chỉ khách ở TP. Huế';
-- ĐSQH: π[MaKhachHang, HoTen, DiaChi](σ[DiaChi LIKE '%TP. Huế%'](KHACHHANG)).
SELECT MaKhachHang, HoTen, DiaChi
FROM dbo.KHACHHANG
WHERE DiaChi LIKE N'%TP. Huế%'
ORDER BY DiaChi, MaKhachHang;
GO

PRINT N'Câu 02. Trạng thái đơn đang xử lý';
SELECT DISTINCT TrangThaiDon
FROM dbo.DONGIATSAY
WHERE TrangThaiDon IN (N'Tiếp nhận', N'Đang giặt', N'Đang sấy/là', N'Chờ trả hàng')
ORDER BY TrangThaiDon;
GO

PRINT N'Câu 03. Ba dịch vụ có giá cao nhất';
SELECT TOP 3 MaDichVu, TenDichVu, DonGiaNiemYet
FROM dbo.DICHVU
ORDER BY DonGiaNiemYet DESC, MaDichVu;
GO

PRINT N'Câu 04. Dịch vụ giặt hoặc sấy theo mẫu mã và khoảng giá';
-- [_] là dấu gạch dưới ký tự. _ sau [AC] đại diện cho một ký tự (AQ, CG).
SELECT MaDichVu, TenDichVu, DonGiaNiemYet
FROM dbo.DICHVU
WHERE MaDichVu LIKE 'DV[_][AC]_[_]%'
  AND DonGiaNiemYet BETWEEN 7000 AND 20000
ORDER BY DonGiaNiemYet, MaDichVu;
GO

PRINT N'Câu 05. Khách vãng lai chưa để lại điện thoại';
SELECT MaKhachHang, HoTen
FROM dbo.KHACHHANG
WHERE SoDienThoai IS NULL;
GO

PRINT N'Câu 06. Phân loại đơn chưa cân và đồ chờ trả quá 365 ngày';
DECLARE @Moc DATE;
SET @Moc = '20261231';
SELECT d.MaDonGiat, d.TrangThaiDon,
       CASE
           WHEN EXISTS (
               SELECT 1
               FROM dbo.CHITIETDONGIAT c
               WHERE c.MaDonGiat = d.MaDonGiat AND c.SoLuong = 0
           )
               THEN N'Chưa cân đủ'
           WHEN d.TrangThaiDon = N'Chờ trả hàng'
                AND d.ThoiGianHenTra < DATEADD(DAY, -365, @Moc)
               THEN N'Quá hạn trên 365 ngày'
           ELSE N'Theo dõi thông thường'
       END AS PhanLoai
FROM dbo.DONGIATSAY d
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.THANHLYDOTON t WHERE t.MaDonGiat = d.MaDonGiat
)
ORDER BY d.MaDonGiat;
GO

-- ============================================================================
-- NHÓM 2. KẾT NỐI NHIỀU BẢNG THEO CÚ PHÁP GIÁO TRÌNH (Phần I, 4.4.1)
-- ============================================================================

PRINT N'Câu 07. POS: các dòng dịch vụ trên đơn';
-- ĐSQH: π[mã đơn, họ tên, tên dịch vụ, số lượng]((KH ⋈ DONGIATSAY) ⋈ CHITIETDONGIAT ⋈ DICHVU).
SELECT d.MaDonGiat, k.HoTen, v.TenDichVu, c.SoLuong
FROM dbo.DONGIATSAY d, dbo.KHACHHANG k, dbo.CHITIETDONGIAT c, dbo.DICHVU v
WHERE k.MaKhachHang = d.MaKhachHang
  AND d.MaDonGiat = c.MaDonGiat
  AND c.MaDichVu = v.MaDichVu
ORDER BY d.MaDonGiat, v.MaDichVu;
GO

PRINT N'Câu 08. Giao nhận: bảng giao trả và nhân viên phụ trách';
SELECT d.MaDonGiat, g.DiaChiLayGiao, n.HoTen AS NguoiGiao, g.SoTienThuHo
FROM dbo.DONGIATSAY d, dbo.YEUCAUGIAONHAN g, dbo.NHANVIEN n
WHERE g.MaDonGiat = d.MaDonGiat
  AND g.MaNhanVien = n.MaNhanVien
  AND g.LoaiLuot = N'Giao trả tận nơi';
GO

PRINT N'Câu 09. Kho: vật tư trên các phiếu nhập đã duyệt';
SELECT p.MaPhieuNhap, n.TenNhaCungCap, v.TenVatTu, c.SoLuongNhap
FROM dbo.PHIEUNHAPVATTU p, dbo.CHITIETPHIEUNHAP c, dbo.VATTU v, dbo.NHACUNGCAP n
WHERE p.MaPhieuNhap = c.MaPhieuNhap
  AND c.MaVatTu = v.MaVatTu
  AND p.MaNhaCungCap = n.MaNhaCungCap
  AND p.TrangThaiDuyet = N'Đã duyệt';
GO

PRINT N'Câu 10. B2B: các đơn trong từng bảng kê';
SELECT h.TenDonVi, b.MaBangKe, c.MaDonGiat, b.TongTienDichVu
FROM dbo.HOPDONGB2B h, dbo.BANGKECONGNOB2B b, dbo.CHITIETBANGKEB2B c, dbo.DONGIATB2B d
WHERE h.MaHopDong = b.MaHopDong
  AND b.MaBangKe = c.MaBangKe
  AND d.MaDonGiat = c.MaDonGiat
  AND d.MaHopDong = h.MaHopDong;
GO

PRINT N'Câu 11. Đánh giá: phản hồi của khách sau khi nhận đồ';
SELECT k.HoTen, d.MaDonGiat, g.SoSao, g.NhanXet
FROM dbo.KHACHHANG k, dbo.DONGIATSAY d, dbo.DANHGIADICHVU g
WHERE k.MaKhachHang = d.MaKhachHang
  AND d.MaDonGiat = g.MaDonGiat
  AND d.TrangThaiDon = N'Đã trả hàng';
GO

PRINT N'Câu 12. Đồ tồn: khách đã gia hạn lưu kho';
SELECT k.HoTen, d.MaDonGiat, g.TuNgay, g.DenNgay, g.PhiLuuKho
FROM dbo.GIAHANLUUKHO g, dbo.DONGIATSAY d, dbo.KHACHHANG k
WHERE g.MaDonGiat = d.MaDonGiat
  AND d.MaKhachHang = k.MaKhachHang
ORDER BY d.MaDonGiat, g.DenNgay;
GO

-- ============================================================================
-- NHÓM 3. GOM NHÓM VÀ TỔNG PHỤ (Phần I, 4.4.1)
-- ============================================================================

PRINT N'Câu 13. Số đơn theo trạng thái';
-- ĐSQH mở rộng: γ[TrangThaiDon; COUNT(*) → SoDon](DONGIATSAY).
SELECT TrangThaiDon, COUNT(*) AS SoDon
FROM dbo.DONGIATSAY
GROUP BY TrangThaiDon;
GO

PRINT N'Câu 14. Nhân viên lập ít nhất hai đơn';
SELECT n.MaNhanVien, n.HoTen, COUNT(*) AS SoDon
FROM dbo.NHANVIEN n, dbo.DONGIATSAY d
WHERE n.MaNhanVien = d.MaNhanVien
GROUP BY n.MaNhanVien, n.HoTen
HAVING COUNT(*) >= 2
ORDER BY SoDon DESC, n.MaNhanVien;
GO

PRINT N'Câu 15. Số loại dịch vụ thực dùng của mỗi khách';
SELECT d.MaKhachHang, COUNT(DISTINCT c.MaDichVu) AS SoLoaiDichVu
FROM dbo.DONGIATSAY d, dbo.CHITIETDONGIAT c
WHERE d.MaDonGiat = c.MaDonGiat
  AND c.SoLuong > 0
GROUP BY d.MaKhachHang;
GO

PRINT N'Câu 16. Tổng giá trị dịch vụ trước giảm theo đơn đã thanh toán (áp giá sàn tối thiểu)';
-- Khớp quy tắc EVO Laundry: dòng nhóm Kg áp giá sàn MucGiaToiThieuApDung khi SoLuong > 0.
SELECT d.MaDonGiat,
       CAST(SUM(
           CASE
               WHEN c.SoLuong <= 0 THEN CAST(0 AS DECIMAL(14, 0))
               WHEN nd.DonViTinh = N'Kg'
                    AND ROUND(c.SoLuong * c.DonGiaApDung, 0) < c.MucGiaToiThieuApDung
                   THEN CAST(c.MucGiaToiThieuApDung AS DECIMAL(14, 0))
               ELSE CAST(ROUND(c.SoLuong * c.DonGiaApDung, 0) AS DECIMAL(14, 0))
           END
       ) AS DECIMAL(14, 0)) AS TienDichVuTruocGiam
FROM dbo.DONGIATSAY d, dbo.CHITIETDONGIAT c, dbo.DICHVU v, dbo.NHOMDICHVU nd
WHERE d.MaDonGiat = c.MaDonGiat
  AND c.MaDichVu = v.MaDichVu
  AND v.NhomDichVu = nd.NhomDichVu
  AND d.TrangThaiThanhToan = N'Đã thanh toán'
  AND d.TrangThaiDon <> N'Đã hủy'
GROUP BY d.MaDonGiat;
GO

PRINT N'Câu 17. Điểm đánh giá từ thấp đến cao và trung bình';
SELECT MIN(SoSao) AS ThapNhat,
       MAX(SoSao) AS CaoNhat,
       CAST(AVG(CAST(SoSao AS DECIMAL(5, 2))) AS DECIMAL(5, 2)) AS TrungBinh
FROM dbo.DANHGIADICHVU;
GO

PRINT N'Câu 18. Vật tư cần bổ sung và mức thiếu';
SELECT MaVatTu, TenVatTu, SUM(MucTonToiThieu - SoLuongTon) AS LuongThieu
FROM dbo.VATTU
GROUP BY MaVatTu, TenVatTu
HAVING SUM(MucTonToiThieu - SoLuongTon) > 0;
GO

PRINT N'Câu 19. Đếm đơn theo trạng thái với tổng phụ thanh toán';
-- Cú pháp cũ tr. 131: COMPUTE COUNT(MaDonGiat) BY TrangThaiThanhToan.
-- SQL Server bỏ COMPUTE ... BY từ bản 2012. ROLLUP trả các mức tổng trong cùng kết quả.
SELECT COALESCE(TrangThaiThanhToan, N'Tổng cửa hàng') AS ThanhToan,
       CASE
           WHEN GROUPING(TrangThaiThanhToan) = 1 THEN N'Tất cả trạng thái'
           WHEN GROUPING(TrangThaiDon) = 1 THEN N'Tổng theo thanh toán'
           ELSE TrangThaiDon
       END AS TienDo,
       COUNT(*) AS SoDon,
       GROUPING_ID(TrangThaiThanhToan, TrangThaiDon) AS MucTong
FROM dbo.DONGIATSAY
GROUP BY ROLLUP (TrangThaiThanhToan, TrangThaiDon)
ORDER BY MucTong, ThanhToan, TienDo;
GO

PRINT N'Câu 20. Tổng tiền COD theo nhân viên giao hàng và toàn tiệm';
-- Tr. 131: COMPUTE SUM(SoTienThuHo) BY MaNhanVien. Từ SQL Server 2012 dùng ROLLUP.
SELECT COALESCE(n.HoTen, N'Tổng cửa hàng') AS NguoiGiao,
       SUM(g.SoTienThuHo) AS TongCOD
FROM dbo.YEUCAUGIAONHAN g, dbo.NHANVIEN n
WHERE g.MaNhanVien = n.MaNhanVien
  AND g.TrangThaiGiaoNhan = N'Giao thành công'
GROUP BY ROLLUP ((n.MaNhanVien, n.HoTen))
ORDER BY GROUPING(n.HoTen), NguoiGiao;
GO

-- ============================================================================
-- NHÓM 4. TRUY VẤN CON (Phần I, 4.4.2)
-- ============================================================================

PRINT N'Câu 21. Dịch vụ đồng hạng giá cao nhất';
SELECT MaDichVu, TenDichVu, DonGiaNiemYet
FROM dbo.DICHVU
WHERE DonGiaNiemYet = (SELECT MAX(DonGiaNiemYet) FROM dbo.DICHVU);
GO

PRINT N'Câu 22. Phiếu có dòng giá nhập cao nhất kể cả đồng hạng';
SELECT MaPhieuNhap, MaVatTu, DonGiaNhap
FROM dbo.CHITIETPHIEUNHAP
WHERE DonGiaNhap >= ALL (SELECT DonGiaNhap FROM dbo.CHITIETPHIEUNHAP);
GO

PRINT N'Câu 23. Khách có đơn được đánh giá năm sao';
SELECT MaKhachHang, HoTen
FROM dbo.KHACHHANG
WHERE MaKhachHang = ANY (
    SELECT d.MaKhachHang
    FROM dbo.DONGIATSAY d, dbo.DANHGIADICHVU g
    WHERE d.MaDonGiat = g.MaDonGiat AND g.SoSao = 5
);
GO

PRINT N'Câu 24. Đơn có ghi nhận sự cố';
SELECT MaDonGiat, TrangThaiDon
FROM dbo.DONGIATSAY
WHERE MaDonGiat IN (SELECT MaDonGiat FROM dbo.SUCOBOITHUONG);
GO

PRINT N'Câu 25. Nhân viên chưa được phân công giao nhận';
SELECT MaNhanVien, HoTen
FROM dbo.NHANVIEN
WHERE MaNhanVien NOT IN (
    SELECT MaNhanVien FROM dbo.YEUCAUGIAONHAN WHERE MaNhanVien IS NOT NULL
);
GO

PRINT N'Câu 26. Khách có ít nhất một đơn áp khuyến mãi';
SELECT k.MaKhachHang, k.HoTen
FROM dbo.KHACHHANG k
WHERE EXISTS (
    SELECT 1
    FROM dbo.DONGIATSAY d
    WHERE d.MaKhachHang = k.MaKhachHang AND d.MaKhuyenMai IS NOT NULL
);
GO

PRINT N'Câu 27. Dịch vụ chưa từng đặt';
-- ĐSQH: DICHVU − (DICHVU ⋉[MaDichVu] CHITIETDONGIAT).
SELECT v.MaDichVu, v.TenDichVu
FROM dbo.DICHVU v
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.CHITIETDONGIAT c WHERE c.MaDichVu = v.MaDichVu
);
GO

PRINT N'Câu 28. Các đối tượng chưa phát sinh đơn hoặc xuất kho';
SELECT N'Khách chưa có đơn' AS Loai, k.MaKhachHang AS Ma, k.HoTen AS Ten
FROM dbo.KHACHHANG k
WHERE NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY d WHERE d.MaKhachHang = k.MaKhachHang)
UNION ALL
SELECT N'Vật tư chưa xuất', v.MaVatTu, v.TenVatTu
FROM dbo.VATTU v
WHERE NOT EXISTS (SELECT 1 FROM dbo.SUDUNGVATTU s WHERE s.MaVatTu = v.MaVatTu)
UNION ALL
SELECT N'Nhân viên chưa lập đơn', n.MaNhanVien, n.HoTen
FROM dbo.NHANVIEN n
WHERE NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY d WHERE d.MaNhanVien = n.MaNhanVien);
GO

-- ============================================================================
-- NHÓM 5. PHÉP CHIA (Phần I, 3.4.1e)
-- ============================================================================

PRINT N'Câu 29. Khách dùng đủ dịch vụ Là hơi bằng phủ định kép';
-- A = π[MaKhachHang,MaDichVu](σ[SoLuong>0](DONGIATSAY ⋈ CHITIETDONGIAT)).
-- B = π[MaDichVu](σ[NhomDichVu='Là hơi'](DICHVU)). ĐSQH: KHACHHANG ⋉ (A ÷ B).
-- Điều kiện EXISTS đầu áp dụng quy ước nghiệp vụ rằng tập yêu cầu phải có dịch vụ.
SELECT k.MaKhachHang, k.HoTen
FROM dbo.KHACHHANG k
WHERE EXISTS (SELECT 1 FROM dbo.DICHVU WHERE NhomDichVu = N'Là hơi')
  AND NOT EXISTS (
      SELECT 1
      FROM dbo.DICHVU v
      WHERE v.NhomDichVu = N'Là hơi'
        AND NOT EXISTS (
            SELECT 1
            FROM dbo.DONGIATSAY d, dbo.CHITIETDONGIAT c
            WHERE d.MaDonGiat = c.MaDonGiat
              AND d.MaKhachHang = k.MaKhachHang
              AND c.MaDichVu = v.MaDichVu
              AND c.SoLuong > 0
        )
  );
GO

PRINT N'Câu 30. Khách dùng đủ dịch vụ Là hơi bằng đếm mã phân biệt';
SELECT k.MaKhachHang, k.HoTen
FROM dbo.KHACHHANG k, dbo.DONGIATSAY d, dbo.CHITIETDONGIAT c, dbo.DICHVU v
WHERE k.MaKhachHang = d.MaKhachHang
  AND d.MaDonGiat = c.MaDonGiat
  AND c.MaDichVu = v.MaDichVu
  AND v.NhomDichVu = N'Là hơi'
  AND c.SoLuong > 0
GROUP BY k.MaKhachHang, k.HoTen
HAVING COUNT(DISTINCT c.MaDichVu) = (
    SELECT COUNT(*) FROM dbo.DICHVU WHERE NhomDichVu = N'Là hơi'
);
GO

PRINT N'Câu 31. Nhà cung cấp đã nhập đủ mọi vật tư của phiếu PN260101';
-- ĐSQH: π[MaNhaCungCap,MaVatTu](σ[Đã duyệt](PHIEUNHAPVATTU ⋈ CHITIETPHIEUNHAP)) ÷ π[MaVatTu](σ[PN260101](CHITIETPHIEUNHAP)).
SELECT n.MaNhaCungCap, n.TenNhaCungCap
FROM dbo.NHACUNGCAP n
WHERE EXISTS (SELECT 1 FROM dbo.CHITIETPHIEUNHAP WHERE MaPhieuNhap = 'PN260101')
  AND NOT EXISTS (
      SELECT 1
      FROM dbo.CHITIETPHIEUNHAP m
      WHERE m.MaPhieuNhap = 'PN260101'
        AND NOT EXISTS (
            SELECT 1
            FROM dbo.PHIEUNHAPVATTU p, dbo.CHITIETPHIEUNHAP c
            WHERE p.MaPhieuNhap = c.MaPhieuNhap
              AND p.MaNhaCungCap = n.MaNhaCungCap
              AND c.MaVatTu = m.MaVatTu
              AND p.TrangThaiDuyet = N'Đã duyệt'
        )
  );
GO

-- ============================================================================
-- NHÓM 6. TÁCH KẾT QUẢ VÀO BẢNG TẠM (Phần I, tr. 157–158)
-- ============================================================================

PRINT N'Câu 32. Nhân viên có doanh thu dịch vụ thuần cao nhất';
-- INTO DBF TG là cú pháp Visual FoxPro trong sách. T-SQL dùng SELECT ... INTO #BangTam.
-- Tính tiền từng đơn áp giá sàn tối thiểu (Kg), trừ khuyến mãi và điểm đổi (DiemSuDung * 10), chặn dưới 0.
SELECT d.MaDonGiat,
       d.MaNhanVien,
       d.MaKhachHang,
       CASE
           WHEN SUM(
               CASE
                   WHEN c.SoLuong <= 0 THEN CAST(0 AS DECIMAL(14, 0))
                   WHEN nd.DonViTinh = N'Kg'
                        AND ROUND(c.SoLuong * c.DonGiaApDung, 0) < c.MucGiaToiThieuApDung
                       THEN CAST(c.MucGiaToiThieuApDung AS DECIMAL(14, 0))
                   ELSE CAST(ROUND(c.SoLuong * c.DonGiaApDung, 0) AS DECIMAL(14, 0))
               END
           ) - d.SoTienGiam - CAST(d.DiemSuDung * 10 AS DECIMAL(14, 0)) > 0
           THEN SUM(
               CASE
                   WHEN c.SoLuong <= 0 THEN CAST(0 AS DECIMAL(14, 0))
                   WHEN nd.DonViTinh = N'Kg'
                        AND ROUND(c.SoLuong * c.DonGiaApDung, 0) < c.MucGiaToiThieuApDung
                       THEN CAST(c.MucGiaToiThieuApDung AS DECIMAL(14, 0))
                   ELSE CAST(ROUND(c.SoLuong * c.DonGiaApDung, 0) AS DECIMAL(14, 0))
               END
           ) - d.SoTienGiam - CAST(d.DiemSuDung * 10 AS DECIMAL(14, 0))
           ELSE CAST(0 AS DECIMAL(14, 0))
       END AS TienThuan
INTO #TienDon
FROM dbo.DONGIATSAY d, dbo.CHITIETDONGIAT c, dbo.DICHVU v, dbo.NHOMDICHVU nd
WHERE d.MaDonGiat = c.MaDonGiat
  AND c.MaDichVu = v.MaDichVu
  AND v.NhomDichVu = nd.NhomDichVu
  AND d.TrangThaiThanhToan = N'Đã thanh toán'
  AND d.TrangThaiDon <> N'Đã hủy'
GROUP BY d.MaDonGiat, d.MaNhanVien, d.MaKhachHang, d.SoTienGiam, d.DiemSuDung;

SELECT MaNhanVien, SUM(TienThuan) AS Tong
INTO #TongNV
FROM #TienDon
GROUP BY MaNhanVien;

SELECT n.HoTen, t.Tong
FROM #TongNV t, dbo.NHANVIEN n
WHERE n.MaNhanVien = t.MaNhanVien
  AND t.Tong = (SELECT MAX(Tong) FROM #TongNV);

DROP TABLE #TongNV, #TienDon;
GO

PRINT N'Câu 33. Khách chi nhiều nhất cho dịch vụ đã thanh toán';
SELECT d.MaDonGiat,
       d.MaKhachHang,
       CASE
           WHEN SUM(
               CASE
                   WHEN c.SoLuong <= 0 THEN CAST(0 AS DECIMAL(14, 0))
                   WHEN nd.DonViTinh = N'Kg'
                        AND ROUND(c.SoLuong * c.DonGiaApDung, 0) < c.MucGiaToiThieuApDung
                       THEN CAST(c.MucGiaToiThieuApDung AS DECIMAL(14, 0))
                   ELSE CAST(ROUND(c.SoLuong * c.DonGiaApDung, 0) AS DECIMAL(14, 0))
               END
           ) - d.SoTienGiam - CAST(d.DiemSuDung * 10 AS DECIMAL(14, 0)) > 0
           THEN SUM(
               CASE
                   WHEN c.SoLuong <= 0 THEN CAST(0 AS DECIMAL(14, 0))
                   WHEN nd.DonViTinh = N'Kg'
                        AND ROUND(c.SoLuong * c.DonGiaApDung, 0) < c.MucGiaToiThieuApDung
                       THEN CAST(c.MucGiaToiThieuApDung AS DECIMAL(14, 0))
                   ELSE CAST(ROUND(c.SoLuong * c.DonGiaApDung, 0) AS DECIMAL(14, 0))
               END
           ) - d.SoTienGiam - CAST(d.DiemSuDung * 10 AS DECIMAL(14, 0))
           ELSE CAST(0 AS DECIMAL(14, 0))
       END AS TienThuan
INTO #TienDon
FROM dbo.DONGIATSAY d, dbo.CHITIETDONGIAT c, dbo.DICHVU v, dbo.NHOMDICHVU nd
WHERE d.MaDonGiat = c.MaDonGiat
  AND c.MaDichVu = v.MaDichVu
  AND v.NhomDichVu = nd.NhomDichVu
  AND d.TrangThaiThanhToan = N'Đã thanh toán'
  AND d.TrangThaiDon <> N'Đã hủy'
GROUP BY d.MaDonGiat, d.MaKhachHang, d.SoTienGiam, d.DiemSuDung;

SELECT MaKhachHang, SUM(TienThuan) AS Tong
INTO #TongKhach
FROM #TienDon
GROUP BY MaKhachHang;

SELECT k.HoTen, t.Tong
FROM #TongKhach t, dbo.KHACHHANG k
WHERE k.MaKhachHang = t.MaKhachHang
  AND t.Tong = (SELECT MAX(Tong) FROM #TongKhach);

DROP TABLE #TongKhach;
DROP TABLE #TienDon;
GO

PRINT N'Câu 34. Nhóm chi phí vận hành có tổng lớn nhất';
SELECT NhomChiPhi, SUM(SoTien) AS Tong
INTO #TongChi
FROM dbo.CHIPHIVANHANH
GROUP BY NhomChiPhi;

SELECT NhomChiPhi, Tong
FROM #TongChi
WHERE Tong = (SELECT MAX(Tong) FROM #TongChi);

DROP TABLE #TongChi;
GO

-- ============================================================================
-- NHÓM 7. CẤU TRÚC ĐIỀU KHIỂN THUẦN ĐỌC (Phần I, 4.4.3)
-- ============================================================================

PRINT N'Câu 35. Cảnh báo khi có vật tư dưới mức tối thiểu';
DECLARE @SoVatTuThieu INT;
SET @SoVatTuThieu = (SELECT COUNT(*) FROM dbo.VATTU WHERE SoLuongTon < MucTonToiThieu);
IF @SoVatTuThieu > 0
BEGIN
    SELECT @SoVatTuThieu AS SoVatTu, N'Cần lên kế hoạch nhập' AS KetLuan;
END
ELSE
BEGIN
    SELECT @SoVatTuThieu AS SoVatTu, N'Đủ tồn kho' AS KetLuan;
END;
GO

PRINT N'Câu 36. Đếm đơn theo từng tháng của quý I năm 2026';
DECLARE @Thang DATE;
SET @Thang = '20260101';
WHILE @Thang < '20260401'
BEGIN
    SELECT @Thang AS Thang, COUNT(*) AS SoDon
    FROM dbo.DONGIATSAY
    WHERE ThoiDiemTao >= @Thang AND ThoiDiemTao < DATEADD(MONTH, 1, @Thang);
    SET @Thang = DATEADD(MONTH, 1, @Thang);
END;
GO

PRINT N'Câu 37. Tìm kỳ đầu tiên có bảng kê công nợ trong quý IV';
DECLARE @Ky DATE;
SET @Ky = '20261001';
WHILE @Ky < '20270101'
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM dbo.BANGKECONGNOB2B
        WHERE TuNgay >= @Ky AND TuNgay < DATEADD(MONTH, 1, @Ky)
    )
    BEGIN
        SET @Ky = DATEADD(MONTH, 1, @Ky);
        CONTINUE;
    END;
    SELECT @Ky AS KyDauTien,
           COUNT(*) AS SoBangKe,
           SUM(TongTienDichVu + TongPhiGiaoNhan) AS TongCongNo
    FROM dbo.BANGKECONGNOB2B
    WHERE TuNgay >= @Ky AND TuNgay < DATEADD(MONTH, 1, @Ky);
    BREAK;
END;
GO

PRINT N'==> [08] Hoàn tất thực thi 37 câu truy vấn khai thác dữ liệu thuần đọc trên [EVO_Laundry].';
GO
