USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.LICHSUMIGRATION WHERE PhienBan = 'V006')
BEGIN
    BEGIN TRY
        BEGIN TRANSACTION;

        EXEC sys.sp_executesql N'
            IF EXISTS (
                SELECT 1 FROM dbo.CHAMCONGCA cc
                JOIN dbo.CALAMVIEC clv ON cc.MaCaLamViec = clv.MaCaLamViec
                WHERE cc.NgayLamViec <> clv.NgayLamViec OR cc.MaCa <> clv.MaCa OR cc.MaNhanVien <> clv.MaNhanVien
            ) THROW 50960, N''[V006] Chấm công có nhân viên/ngày/ca không khớp CALAMVIEC.'', 1;
            IF EXISTS (
                SELECT 1 FROM dbo.DONGIATSAY dg
                LEFT JOIN dbo.HOPDONGB2B hd ON dg.MaHopDong = hd.MaHopDong
                LEFT JOIN dbo.BANGKECONGNOB2B bk ON dg.MaBangKe = bk.MaBangKe
                WHERE (dg.MaHopDong IS NOT NULL AND hd.MaKhachHang <> dg.MaKhachHang)
                   OR (dg.MaBangKe IS NOT NULL AND (dg.MaHopDong IS NULL OR bk.MaHopDong <> dg.MaHopDong))
                   OR (dg.TrangThaiThanhToan = N''Ghi nợ B2B'' AND dg.MaHopDong IS NULL)
            ) THROW 50961, N''[V006] Đơn B2B có khách hàng/hợp đồng/bảng kê không khớp.'', 1;
            IF EXISTS (
                SELECT 1 FROM dbo.BANGKECONGNOB2B bk
                OUTER APPLY (
                    SELECT SUM(tt.SoTienThanhToan) AS TongDaThu
                    FROM dbo.THANHTOANBANGKEB2B tt WHERE tt.MaBangKe = bk.MaBangKe
                ) thu
                WHERE bk.DaThanhToan <> ISNULL(thu.TongDaThu, 0)
            ) THROW 50962, N''[V006] Cần đối soát số tiền đã thu với sổ THANHTOANBANGKEB2B trước khi nâng cấp.'', 1;
            IF EXISTS (
                SELECT 1 FROM dbo.CHIPHIVANHANH WHERE KyKeToan <> CONVERT(CHAR(7), NgayChi, 120)
            ) THROW 50963, N''[V006] Có kỳ kế toán khác tháng ngày chi; cần xác nhận chính sách hạch toán.'', 1;
            IF EXISTS (
                SELECT 1 FROM dbo.GIAHANLUUKHO
                WHERE SoTuanTinhPhi <> CEILING(DATEDIFF(DAY, TuNgay, DenNgay) / 7.0)
            ) THROW 50964, N''[V006] Số tuần lưu kho không khớp khoảng ngày.'', 1;
            IF EXISTS (
                SELECT 1 FROM dbo.TAIKHOANTHANHVIEN
                WHERE HangThanhVien <> CASE WHEN DiemTichLuy >= 150 THEN N''Vàng'' WHEN DiemTichLuy >= 50 THEN N''Bạc'' ELSE N''Đồng'' END
            ) THROW 50965, N''[V006] Hạng thành viên không khớp điểm tích lũy.'', 1;
            IF EXISTS (
                SELECT 1 FROM dbo.BANGLUONGTHANG
                WHERE TongThucLinh <> CASE
                    WHEN LuongCoBan + LuongTheoCa + TienHoaHong + ThuongKhac - KhauTruChenhLechKet - KhauTruKhac > 0
                    THEN LuongCoBan + LuongTheoCa + TienHoaHong + ThuongKhac - KhauTruChenhLechKet - KhauTruKhac ELSE 0 END
            ) THROW 50966, N''[V006] Tổng thực lĩnh không khớp các khoản lương; cần đối soát trước khi nâng cấp.'', 1;
        ';

        CREATE TABLE dbo.NHOMDICHVU (
            NhomDichVu NVARCHAR(30) NOT NULL,
            DonViTinh NVARCHAR(20) NOT NULL,
            CONSTRAINT PK_NHOMDICHVU PRIMARY KEY (NhomDichVu),
            CONSTRAINT CK_NHOMDICHVU_QuyTac CHECK (
                (NhomDichVu = N'Là hơi' AND DonViTinh = N'Chiếc')
                OR (NhomDichVu IN (N'Áo quần', N'Chăn ga') AND DonViTinh = N'Kg')
            )
        );

        INSERT INTO dbo.NHOMDICHVU (NhomDichVu, DonViTinh)
        VALUES (N'Áo quần', N'Kg'), (N'Chăn ga', N'Kg'), (N'Là hơi', N'Chiếc');

        CREATE TABLE dbo.DONGIATB2B (
            MaDonGiat VARCHAR(20) NOT NULL,
            MaHopDong VARCHAR(20) NOT NULL,
            CONSTRAINT PK_DONGIATB2B PRIMARY KEY (MaDonGiat),
            CONSTRAINT FK_DGB2B_DON FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATSAY (MaDonGiat),
            CONSTRAINT FK_DGB2B_HOPDONG FOREIGN KEY (MaHopDong) REFERENCES dbo.HOPDONGB2B (MaHopDong)
        );

        CREATE INDEX IX_DONGIATB2B_HopDong ON dbo.DONGIATB2B (MaHopDong, MaDonGiat);

        CREATE TABLE dbo.CHITIETBANGKEB2B (
            MaDonGiat VARCHAR(20) NOT NULL,
            MaBangKe VARCHAR(20) NOT NULL,
            CONSTRAINT PK_CHITIETBANGKEB2B PRIMARY KEY (MaDonGiat),
            CONSTRAINT FK_CTBKB2B_DON FOREIGN KEY (MaDonGiat) REFERENCES dbo.DONGIATB2B (MaDonGiat),
            CONSTRAINT FK_CTBKB2B_BANGKE FOREIGN KEY (MaBangKe) REFERENCES dbo.BANGKECONGNOB2B (MaBangKe)
        );

        CREATE INDEX IX_CHITIETBANGKEB2B_BangKe ON dbo.CHITIETBANGKEB2B (MaBangKe, MaDonGiat);

        CREATE INDEX IX_THANHTOANBANGKEB2B_BangKe ON dbo.THANHTOANBANGKEB2B (MaBangKe, ThoiDiemThu DESC, MaThanhToanBK)
            INCLUDE (SoTienThanhToan, PhuongThucThanhToan, MaCaLamViec);

        EXEC sys.sp_executesql N'
            INSERT INTO dbo.DONGIATB2B (MaDonGiat, MaHopDong)
            SELECT MaDonGiat, MaHopDong FROM dbo.DONGIATSAY WHERE MaHopDong IS NOT NULL;
            INSERT INTO dbo.CHITIETBANGKEB2B (MaDonGiat, MaBangKe)
            SELECT MaDonGiat, MaBangKe FROM dbo.DONGIATSAY WHERE MaBangKe IS NOT NULL;
        ';

        ALTER TABLE dbo.CHITIETDONGIAT ADD MucGiaToiThieuApDung DECIMAL(12, 0) NOT NULL
            CONSTRAINT DF_CTDG_GiaSanApDung DEFAULT (0);

        EXEC sys.sp_executesql N'
            UPDATE ct SET MucGiaToiThieuApDung = COALESCE(bg.MucGiaToiThieuHopDong, dv.MucGiaToiThieu)
            FROM dbo.CHITIETDONGIAT ct
            JOIN dbo.DICHVU dv ON dv.MaDichVu = ct.MaDichVu
            LEFT JOIN dbo.DONGIATB2B b2b ON b2b.MaDonGiat = ct.MaDonGiat
            LEFT JOIN dbo.BANGGIAB2B bg ON bg.MaHopDong = b2b.MaHopDong AND bg.MaDichVu = ct.MaDichVu;
        ';

        EXEC sys.sp_executesql N'ALTER TABLE dbo.CHITIETDONGIAT ADD CONSTRAINT CK_CTDG_GiaSanApDung CHECK (MucGiaToiThieuApDung >= 0);';

        ALTER TABLE dbo.DICHVU DROP CONSTRAINT CK_DICHVU_Nhom_DVT_GiaSan, CK_DICHVU_DVT;
        ALTER TABLE dbo.DICHVU DROP COLUMN DonViTinh;
        ALTER TABLE dbo.DICHVU ADD CONSTRAINT FK_DICHVU_NHOM FOREIGN KEY (NhomDichVu) REFERENCES dbo.NHOMDICHVU (NhomDichVu);
        ALTER TABLE dbo.DICHVU ADD CONSTRAINT CK_DICHVU_GiaSanNhom CHECK (NhomDichVu <> N'Là hơi' OR MucGiaToiThieu = 0);

        DROP INDEX IX_DONGIATSAY_HopDong_BangKe ON dbo.DONGIATSAY;
        ALTER TABLE dbo.DONGIATSAY DROP CONSTRAINT FK_DONGIATSAY_HOPDONGB2B, FK_DONGIATSAY_BANGKEB2B,
            CK_DONGIATSAY_TrangThaiTT, CK_DONGIATSAY_DongBoTraDo;
        ALTER TABLE dbo.DONGIATSAY DROP COLUMN MaHopDong, MaBangKe;
        ALTER TABLE dbo.DONGIATSAY ADD CONSTRAINT CK_DONGIATSAY_TrangThaiTT CHECK (
            TrangThaiThanhToan IN (N'Chưa thanh toán', N'Đã thanh toán', N'Ghi nợ B2B')
        );
        ALTER TABLE dbo.DONGIATSAY ADD CONSTRAINT CK_DONGIATSAY_DongBoTraDo CHECK (
            (TrangThaiDon <> N'Đã trả hàng' AND ThoiDiemTraDo IS NULL)
            OR (TrangThaiDon = N'Đã trả hàng' AND ThoiDiemTraDo IS NOT NULL
                AND TrangThaiThanhToan IN (N'Đã thanh toán', N'Ghi nợ B2B'))
        );

        DROP INDEX IX_CHAMCONGCA_Ngay_NV ON dbo.CHAMCONGCA;
        ALTER TABLE dbo.CHAMCONGCA DROP CONSTRAINT FK_CC_CALAMVIEC, CK_CC_DiTre, DF_CC_DiTre;
        ALTER TABLE dbo.CHAMCONGCA DROP COLUMN MaCaLamViec, SoPhutDiTre;
        CREATE INDEX IX_CHAMCONGCA_Ngay_NV ON dbo.CHAMCONGCA (NgayLamViec DESC, MaNhanVien)
            INCLUDE (MaCa, GioVao, GioRa, TrangThaiCong);

        DROP INDEX IX_CHIPHIVANHANH_Ky_Nhom ON dbo.CHIPHIVANHANH;
        ALTER TABLE dbo.CHIPHIVANHANH DROP CONSTRAINT CK_CPVH_KyKeToan;
        ALTER TABLE dbo.CHIPHIVANHANH DROP COLUMN KyKeToan;
        CREATE INDEX IX_CHIPHIVANHANH_Ngay_Nhom ON dbo.CHIPHIVANHANH (NgayChi, NhomChiPhi)
            INCLUDE (SoTien, TenKhoanChi, PhuongThucChi);

        ALTER TABLE dbo.TAIKHOANTHANHVIEN DROP CONSTRAINT CK_TKTV_Hang, DF_TKTV_Hang;
        ALTER TABLE dbo.TAIKHOANTHANHVIEN DROP COLUMN HangThanhVien;

        ALTER TABLE dbo.GIAHANLUUKHO DROP CONSTRAINT CK_GHLK_SoTuanPhi, DF_GHLK_SoTuan;
        ALTER TABLE dbo.GIAHANLUUKHO DROP COLUMN SoTuanTinhPhi;
        ALTER TABLE dbo.GIAHANLUUKHO ADD CONSTRAINT CK_GHLK_Phi CHECK (PhiLuuKho >= 0);

        DROP INDEX IX_DONBANTHANHLY_Ca_ThoiDiem ON dbo.DONBANTHANHLY;
        ALTER TABLE dbo.DONBANTHANHLY DROP CONSTRAINT CK_DBTL_SoTien, DF_DBTL_DTPhu;
        ALTER TABLE dbo.DONBANTHANHLY DROP COLUMN SoTienDoanhThuPhu;
        ALTER TABLE dbo.DONBANTHANHLY ADD CONSTRAINT CK_DBTL_SoTien CHECK (
            SoTienThu > 0 AND SoTienBuPhiGiatCu >= 0 AND SoTienBuPhiGiatCu <= SoTienThu
        );
        CREATE INDEX IX_DONBANTHANHLY_Ca_ThoiDiem ON dbo.DONBANTHANHLY (MaCaLamViec, PhuongThucThanhToan, ThoiDiemBan DESC)
            INCLUDE (SoTienThu, SoTienBuPhiGiatCu);

        DROP INDEX IX_BANGLUONGTHANG_Thang ON dbo.BANGLUONGTHANG;
        ALTER TABLE dbo.BANGLUONGTHANG DROP CONSTRAINT CK_BL_SoTien, DF_BL_ThucLinh;
        ALTER TABLE dbo.BANGLUONGTHANG DROP COLUMN TongThucLinh;
        ALTER TABLE dbo.BANGLUONGTHANG ADD CONSTRAINT CK_BL_SoTien CHECK (
            SoCaLam >= 0 AND SoLuotShipHoanThanh >= 0 AND LuongCoBan >= 0 AND LuongTheoCa >= 0
            AND TienHoaHong >= 0 AND ThuongKhac >= 0 AND KhauTruChenhLechKet >= 0 AND KhauTruKhac >= 0
        );
        CREATE INDEX IX_BANGLUONGTHANG_Thang ON dbo.BANGLUONGTHANG (ThangNam DESC, TrangThaiDuyet)
            INCLUDE (MaNhanVien);

        ALTER TABLE dbo.BANGKECONGNOB2B DROP CONSTRAINT CK_BKB2B_SoTien, CK_BKB2B_TTTT, CK_BKB2B_PTTT,
            FK_BKB2B_CA, DF_BKB2B_DaTT, DF_BKB2B_TTTT;
        ALTER TABLE dbo.BANGKECONGNOB2B DROP COLUMN DaThanhToan, TrangThaiThanhToan,
            PhuongThucThanhToan, MaCaLamViec, ThoiDiemThanhToan;
        ALTER TABLE dbo.BANGKECONGNOB2B ADD CONSTRAINT CK_BKB2B_SoTien CHECK (
            TongPhaiThu >= 0 AND TongTienDichVu >= 0 AND TongPhiGiaoNhan >= 0 AND SoDonTrongKy >= 0
        );

        INSERT INTO dbo.LICHSUMIGRATION (PhienBan, TenFile)
        VALUES ('V006', N'V006__bcnf_normalization.sql');

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO
