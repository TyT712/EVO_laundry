import { withDbRoleContext } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { getOrLoadReadCache, makeReadCacheKey } from '../services/readCache.service.js';

function createReportHandler(cacheName, query, buildReport) {
  return async (req, res, next) => {
    try {
      const key = makeReadCacheKey(cacheName, req, { scoped: true });
      const data = await getOrLoadReadCache(key, req, 60_000, async () => {
        const { recordsets } = await withDbRoleContext(
          { role: req.user.VaiTro, maNhanVien: req.user.MaNhanVien },
          (db) => db.request().query(query),
        );
        return buildReport(recordsets);
      });
      return res.json({ success: true, data });
    } catch (err) {
      return handleControllerError(err, res, next);
    }
  };
}

export const getOperations = createReportHandler('analytics:operations', `
  SELECT * FROM dbo.vw_ThongKe_DichVuGiaSan ORDER BY TongDoanhThu DESC, MaDichVu;
  SELECT * FROM dbo.vw_ThongKe_HeatmapTiepNhan ORDER BY ThuTrongTuan,
    CASE KhungCa WHEN N'Ca Sáng' THEN 1 WHEN N'Ca Chiều' THEN 2 WHEN N'Ca Tối' THEN 3 ELSE 4 END;
  SELECT * FROM dbo.vw_ThongKe_HieuSuatCaKet ORDER BY MaCa;
  SELECT * FROM dbo.vw_ThongKe_SLAXuLyDon;
`, ([serviceMix, heatmap, shiftPerformance, [sla]]) => ({ serviceMix, heatmap, shiftPerformance, sla }));

export const getCustomers = createReportHandler('analytics:customers', `
  SELECT PhanKhucRFM, COUNT(*) AS SoKhach, SUM(TongChiTieu) AS TongChiTieu
  FROM dbo.vw_ThongKe_KhachHangRFM GROUP BY PhanKhucRFM ORDER BY PhanKhucRFM;
  SELECT TOP (20) * FROM dbo.vw_ThongKe_KhachHangRFM ORDER BY TongChiTieu DESC, MaKhachHang;
  SELECT * FROM dbo.vw_ThongKe_KhachVangLai;
  SELECT * FROM dbo.vw_ThongKe_CohortRetention ORDER BY ThangCohort, ThangThu;
  SELECT * FROM dbo.vw_ThongKe_PhanTichRoiBo ORDER BY RecencyNgay DESC, MaKhachHang;
  SELECT * FROM dbo.vw_ThongKe_HieuQuaKhuyenMai ORDER BY SoLuotDung DESC, MaCode;
  SELECT f.TrangThaiDatLich, f.SoLuong
  FROM dbo.vw_ThongKe_PheuDatLich p
  CROSS APPLY (VALUES
    (1, N'Chờ xác nhận', p.SoChoXacNhan), (2, N'Đã xác nhận', p.SoDaXacNhan),
    (3, N'Đã tạo đơn', p.SoDaTaoDon), (4, N'Đã hủy', p.SoDaHuy)
  ) f(ThuTu, TrangThaiDatLich, SoLuong)
  ORDER BY f.ThuTu;
  SELECT * FROM dbo.vw_ThongKe_ChatLuongVaSuCo ORDER BY ThangNam;
`, ([rfmSummary, rfmTop, [walkInStats], cohort, churnSignals, promos, bookingFunnel, quality]) => ({
  rfmSummary, rfmTop, walkInStats, cohort, churnSignals, promos, bookingFunnel, quality,
}));

export const getLogisticsInventory = createReportHandler('analytics:logistics-inventory', `
  SELECT * FROM dbo.vw_ThongKe_HieuSuatShipper
  ORDER BY CASE WHEN MaNhanVien IS NULL THEN 1 ELSE 0 END, TenShipper, MaNhanVien;
  SELECT * FROM dbo.vw_ThongKe_TuoiNoB2B ORDER BY TongCongNoHienTai DESC, MaHopDong;
  SELECT * FROM dbo.vw_ThongKe_DuBaoCanKho
  ORDER BY CASE WHEN SoNgayConLaiDuKien IS NULL THEN 1 ELSE 0 END, SoNgayConLaiDuKien, MaVatTu;
  SELECT * FROM dbo.vw_ThongKe_ChiPhiVatTuTrenKg;
  SELECT * FROM dbo.vw_ThongKe_DoTon6Moc ORDER BY SoNgayMoc;
  SELECT * FROM dbo.vw_ThongKe_ThuHoi2Hand ORDER BY HinhThucXuLy;
`, ([shippers, b2bAging, stockForecast, [materialCostPerKg], overdueTiers, clearanceSummary]) => ({
  shippers, b2bAging, stockForecast, materialCostPerKg, overdueTiers, clearanceSummary,
}));
