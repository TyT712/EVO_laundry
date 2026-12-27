# BÁO CÁO KỸ THUẬT: TỐI ƯU HÓA TỐC ĐỘ ĐỌC DỮ LIỆU TỪ TẦNG CƠ SỞ DỮ LIỆU MICROSOFT SQL SERVER

**Hệ thống:** Quản lý vận hành cửa hàng giặt sấy EVO Laundry (TP. Huế)  
**Học phần:** Hệ Cơ Sở Dữ Liệu — Kiến trúc T-SQL-First (29 bảng · 255 cột · 42 khóa ngoại · 100% BCNF)  
**Môi trường kiểm thử:** Microsoft SQL Server Express (`.\SQLEXPRESS`, CSDL `EVO_Laundry`), Cloudflare Tunnel & Production (`https://evo-laundry-owner.pages.dev`)  
**Địa danh, thời gian:** Thành phố Huế, ngày 27 tháng 12 năm 2026

---

## 1. Đặt vấn đề và bối cảnh hệ thống

Cơ sở dữ liệu `EVO_Laundry` được thiết kế theo nguyên tắc chuẩn hóa tuyệt đối **100% Boyce–Codd Normal Form (BCNF)** gồm **29 bảng vật lý, 255 cột và 42 khóa ngoại**. Nhằm bảo đảm tính toàn vẹn dữ liệu và loại bỏ dị thường cập nhật, hệ thống không lưu các cột dẫn xuất (như tổng tiền dịch vụ, tổng phí giao nhận, tổng tiền thanh toán của đơn giặt hay bảng tổng hợp doanh thu tĩnh) trực tiếp trên bảng nguồn. Toàn bộ các chỉ tiêu tài chính đều được tính toán động tại tầng Microsoft SQL Server thông qua hệ thống **7 Functions** và **21 Views**.

Khi dữ liệu vận hành mô phỏng đủ 12 tháng tại TP. Huế với quy mô thực tế gồm **9.119 đơn giặt sấy** (`DONGIATSAY`), **13.461 dòng chi tiết dịch vụ** (`CHITIETDONGIAT`), **3.575 lượt giao nhận hai chiều** (`YEUCAUGIAONHAN`) và **269 bản ghi nhật ký thao tác** (`NHATKYTHAOTAC`), màn hình **Tổng quan vận hành** (`OwnerDashboardPage`) bộc lộ hiện tượng tải chậm rõ rệt mỗi khi phải đọc lại dữ liệu tươi từ CSDL (sau khi đăng nhập, sau thao tác ghi hoặc khi nhấn nút **Làm mới**):

- Trình duyệt truy cập trực tiếp `https://evo-laundry-owner.pages.dev` mất **10,64 giây** (`10.636 ms`) từ lúc đăng nhập đến khi hiển thị đủ các biểu đồ doanh thu B2C/B2B và P&L.
- Khi người dùng nhấn nút **Làm mới** (ép bỏ qua bộ đệm), thời gian hoàn tất tải lại lên tới **12,89 giây** (`12.890 ms`).
- Đo riêng 5 API đọc tươi (`?refresh=1`, không dùng cache) chạy song song qua Cloudflare Tunnel (`https://evo-laundry-api.pages.dev`), tổng thời gian phản hồi mất **11,21 giây** (`11.211 ms`), trong đó riêng API báo cáo lãi/lỗ tháng (`GET /api/finance/pnl?refresh=1`) chiếm **11,205 giây**.

Mục tiêu của đợt tối ưu là giải quyết triệt để nút thắt đọc lạnh trực tiếp tại tầng **SQL Server** mà vẫn giữ nguyên tuyệt đối **100% lược đồ 29 bảng BCNF**, không thêm bảng tổng hợp vật lý, không lưu cột dư thừa và không làm sai lệch bất kỳ một đồng nào trong số liệu tài chính.

---

## 2. Phân tích nguyên nhân gốc bằng `SET STATISTICS IO, TIME ON`

### 2.1. Kết quả đo thực tế trước tối ưu trên `.\SQLEXPRESS`

Tiến hành chạy đo độc lập các truy vấn lõi của màn hình Tổng quan bằng `SET STATISTICS IO ON` và `SET STATISTICS TIME ON` trên CSDL thật `EVO_Laundry`:

| STT | Truy vấn / Khung nhìn (View) | Thời gian đơn luồng | Tổng Logical Reads | Nhận xét kỹ thuật |
| :-: | :--- | :---: | :---: | :--- |
| 1 | KPI `DoanhThuHomNay` (`/admin/dashboard`) | `2 ms` | Thấp | Chỉ lọc ngày hiện tại, đã đạt tốc độ tốt |
| 2 | KPI `SoDonQuaHan` (`vw_CanhBaoDoTonQuaHan`) | `0 ms` | Thấp | Tập đơn tồn quá hạn nhỏ, phản hồi tức thì |
| 3 | `dbo.vw_BaoCaoTaiChinhTheoNgay` | `1.141 ms` | `~165.000` | Quét lặp hàng chục nghìn lần theo từng đơn |
| 4 | `dbo.vw_BaoCaoPnLThang` | `884 ms` | `165.126` | Nút thắt chính gây nghẽn CPU khi chạy song song |

Chi tiết `STATISTICS IO` của `dbo.vw_BaoCaoPnLThang` trước khi tối ưu cho thấy mức khuếch đại I/O rất nghiêm trọng:

| STT | Bảng nguồn | Quy mô thực tế | Số lần Scan (Trước) | Logical Reads (Trước) | Nguyên nhân khuếch đại I/O |
| :-: | :--- | :---: | :---: | :---: | :--- |
| 1 | `YEUCAUGIAONHAN` | 3.575 dòng | `45.570` | `92.390` | `OUTER APPLY` lặp 9.114 đơn × điều kiện `NOT IN` tách thành nhiều range scan |
| 2 | `DICHVU` | 14 dòng | `0` (Lookup) | `26.900` | Bị đọc lại lặp đi lặp lại trong vòng lặp lồng cho từng dòng chi tiết |
| 3 | `NHOMDICHVU` | 3 dòng | `0` (Lookup) | `26.900` | Bảng chỉ 3 dòng nhưng bị seek 26.900 trang logic qua `vw_DichVu` |
| 4 | `CHITIETDONGIAT` | 13.461 dòng | `9.114` | `18.383` | Thực hiện 9.114 lần quét riêng lẻ theo từng `MaDonGiat` |
| 5 | `DONGIATSAY` | 9.119 dòng | `2` | `548` | Bị tự nối (self-join) thêm 1 lần bên trong `fn_TinhTienDonGiat_ITVF` |
| 6 | Các bảng phụ khác (`PHIEUNHAPVATTU`, `CHIPHIVANHANH`, ...) | — | — | `199` | Mức đọc bình thường |
| | **Tổng cộng (`vw_BaoCaoPnLThang`)** | — | — | **`165.126`** | **CPU đơn luồng `812 ms`, bão hòa khi 2 view chạy song song** |

### 2.2. Bốn nguyên nhân kỹ thuật cốt lõi

1. **Hiệu ứng Nested Loop do `OUTER APPLY` lồng trong `vw_DonGiatSay_Nguon`:** Cả `vw_BaoCaoTaiChinhTheoNgay` và `vw_BaoCaoPnLThang` đều đọc từ `dbo.vw_DonGiatSay_Nguon`. Khung nhìn này gọi `OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(dg.MaDonGiat)` khiến bộ tối ưu truy vấn chọn kế hoạch **Nested Loops** theo từng dòng cho toàn bộ 9.119 đơn của cả năm.
2. **Tự nối dư thừa (Redundant Self-Join) vào `DONGIATSAY`:** Bên trong hàm `fn_TinhTienDonGiat_ITVF(@MaDonGiat)` lại truy vấn ngược vào `dbo.DONGIATSAY` theo `MaDonGiat`, trong khi `vw_DonGiatSay_Nguon` đã có sẵn dòng `dg` cùng các cột `SoTienGiam` và `DiemSuDung`.
3. **Biểu thức `NOT IN` không tối ưu cho Filtered Index và nối thừa cột không dùng:** Điều kiện `TrangThaiGiaoNhan NOT IN (N'Đã hủy', N'Giao thất bại')` khiến SQL Server chia thành nhiều dải tìm kiếm trên chỉ mục; đồng thời hai báo cáo tài chính phải gánh thêm phép nối `LEFT JOIN CHITIETBANGKEB2B` và tính cờ `ConChoCanKg` từ `vw_DonGiatSay_Nguon` dù hoàn toàn không sử dụng.
4. **Hiệu ứng tranh chấp CPU song song & xóa bộ đệm oan khi đăng nhập:** Khi trang Tổng quan mở lên, 5 API chạy đồng thời khiến `vw_BaoCaoTaiChinhTheoNgay` và `vw_BaoCaoPnLThang` tạo ra tổng cộng hơn **330.000 logical reads** cùng lúc trên SQL Server Express, làm kéo chậm lây sang cả `/admin/dashboard` (`3,64s`) và `/incidents` (`3,83s`). Ngoài ra, middleware trong `backend/src/server.js` trước đây xóa sạch bộ đệm đọc sau mọi phương thức `POST` thành công — bao gồm cả `POST /api/auth/login` — khiến mỗi lần đăng nhập lại đều bị ép đọc lạnh 100%.

---

## 3. Giải pháp tối ưu hóa từ tầng SQL Server

Toàn bộ giải pháp tuân thủ nghiêm ngặt ràng buộc học thuật: **giữ nguyên 100% lược đồ 29 bảng · 255 cột · 42 khóa ngoại chuẩn BCNF**, triển khai bằng script nâng cấp không làm mất dữ liệu (idempotent migration) và đồng bộ về bộ script khởi tạo chuẩn (`01`, `02`, `03`).

### 3.1. Hệ thống 10 Covering & Filtered Nonclustered Indexes

Bổ sung hoàn chỉnh 10 chỉ mục phi cụm (8 chỉ mục bao phủ cho truy vấn vận hành nóng và 2 chỉ mục có lọc dành riêng cho tổng hợp tài chính), tất cả đều kiểm tra tồn tại qua `sys.indexes` và bật `SET QUOTED_IDENTIFIER ON`:

| STT | Tên chỉ mục | Bảng đích | Khóa chỉ mục (`KEY`) | Cột bao phủ (`INCLUDE`) / Điều kiện lọc (`WHERE`) | Tác dụng chính |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | `IX_DONGIATSAY_Perf_ThanhToan` | `DONGIATSAY` | `(TrangThaiThanhToan, TrangThaiDon, ThoiDiemThanhToan)` | `INCLUDE (MaKhachHang, MaNhanVien, MaCaLamViec, SoTienGiam, DiemSuDung)` | Bao phủ toàn bộ đơn B2C đã thanh toán, loại bỏ Key Lookup |
| 2 | `IX_DONGIATSAY_Perf_TaoDesc` | `DONGIATSAY` | `(ThoiDiemTao DESC, MaDonGiat DESC)` | `INCLUDE (TrangThaiDon, TrangThaiThanhToan, MaKhachHang)` | Tăng tốc phân trang danh sách đơn POS |
| 3 | `IX_DONGIATSAY_Perf_Khach` | `DONGIATSAY` | `(MaKhachHang, ThoiDiemTao DESC)` | `INCLUDE (TrangThaiDon, TrangThaiThanhToan, DiemSuDung)` | Tăng tốc tra cứu lịch sử đơn theo khách hàng |
| 4 | `IX_CHITIETDONGIAT_Perf_DonSL` | `CHITIETDONGIAT` | `(MaDonGiat, SoLuong)` | `INCLUDE (MaDichVu, DonGiaApDung, MucGiaToiThieuApDung)` | Index-Only Scan khi gom tổng tiền dịch vụ 13.461 dòng |
| 5 | `IX_YEUCAUGIAONHAN_Perf_DonTT` | `YEUCAUGIAONHAN` | `(MaDonGiat, TrangThaiGiaoNhan)` | `INCLUDE (PhiGiaoNhan, LoaiLuot, SoTienThuHo, MaNhanVien)` | Tăng tốc tra cứu lượt giao nhận và đối soát COD |
| 6 | `IX_YEUCAUGIAONHAN_Perf_HopLe_Phi` | `YEUCAUGIAONHAN` | `(MaDonGiat)` | `INCLUDE (PhiGiaoNhan)` · `WHERE TrangThaiGiaoNhan <> N'Đã hủy' AND TrangThaiGiaoNhan <> N'Giao thất bại'` | **Filtered Covering Index**: thu gọn chỉ mục chỉ gồm các lượt có tính phí, giảm từ 45.570 scan xuống 1 scan |
| 7 | `IX_PHIEUNHAPVATTU_Perf_DaDuyet` | `PHIEUNHAPVATTU` | `(MaPhieuNhap)` | `INCLUDE (ThoiDiemNhap)` · `WHERE TrangThaiDuyet = N'Đã duyệt'` | **Filtered Covering Index**: gom chi phí nhập vật tư đã duyệt |
| 8 | `IX_CALAMVIEC_Perf_NgayTT` | `CALAMVIEC` | `(NgayLamViec DESC, TrangThaiChotCa)` | `INCLUDE (MaCa, MaNhanVien, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao)` | Tăng tốc lịch sử ca làm việc & bảng lương tháng |
| 9 | `IX_SUDUNGVATTU_Perf_ThoiDiem` | `SUDUNGVATTU` | `(ThoiDiemCapNhat DESC)` | `INCLUDE (MaVatTu, MaNhanVien, SoLuongXuatDung)` | Tăng tốc tab lịch sử xuất dùng vật tư |
| 10 | `IX_DATLICHONLINE_Perf_TT_Tao` | `DATLICHONLINE` | `(TrangThaiDatLich, ThoiDiemTao DESC)` | — | Tăng tốc hàng đợi đặt lịch online tại quầy |

### 3.2. Tinh gọn `dbo.fn_TinhTienDonGiat_ITVF` và `dbo.vw_DonGiatSay_Nguon`

Tại tệp `database/02_functions.sql`, thực hiện hai cải tiến trực tiếp mà vẫn giữ nguyên chữ ký đầu ra cho mọi màn hình POS, Shipper, B2B và Đồ tồn:

- Trong `dbo.fn_TinhTienDonGiat_ITVF`: đổi mệnh đề `yc.TrangThaiGiaoNhan NOT IN (N'Đã hủy', N'Giao thất bại')` thành `yc.TrangThaiGiaoNhan <> N'Đã hủy' AND yc.TrangThaiGiaoNhan <> N'Giao thất bại'` để bộ tối ưu SQL Server khớp chính xác với Filtered Index `IX_YEUCAUGIAONHAN_Perf_HopLe_Phi`.
- Trong `dbo.vw_DonGiatSay_Nguon`: loại bỏ hoàn toàn bước gọi `OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(dg.MaDonGiat)` (vốn tự join lặp lại bảng `DONGIATSAY`), thay bằng hai nhánh tính toán trực tiếp trên `CHITIETDONGIAT` và `YEUCAUGIAONHAN` kết hợp biểu thức `CASE` tính `TongTienThanhToan` ngay trên dòng `dg` đang có sẵn.

### 3.3. Viết lại hai View tài chính theo lối Set-based Pre-Aggregation

Thay vì để SQL Server chạy vòng lặp `OUTER APPLY` cho từng trong 9.119 đơn hàng, hai khung nhìn `dbo.vw_BaoCaoTaiChinhTheoNgay` và `dbo.vw_BaoCaoPnLThang` trong `database/03_views.sql` được tái cấu trúc theo tư duy **xử lý theo tập hợp (Set-based Pre-Aggregation)** gồm ba bước:

1. **CTE `DichVuTheoDon`:** Quét bảng chỉ mục `IX_CHITIETDONGIAT_Perf_DonSL` đúng **1 lần**, nối với hai bảng danh mục nhỏ `DICHVU` (14 dòng) và `NHOMDICHVU` (3 dòng), rồi gom `GROUP BY ct.MaDonGiat` để ra `TongTienDichVu` áp sẵn giá sàn tối thiểu cho nhóm `Kg`.
2. **CTE `GiaoNhanTheoDon`:** Quét Filtered Index `IX_YEUCAUGIAONHAN_Perf_HopLe_Phi` đúng **1 lần** và gom `GROUP BY yc.MaDonGiat` để ra `TongPhiGiaoNhan`.
3. **Nhánh doanh thu B2C thực thu:** Quét `IX_DONGIATSAY_Perf_ThanhToan` đúng **1 lần**, loại trừ đơn hợp đồng B2B bằng `NOT EXISTS (SELECT 1 FROM dbo.DONGIATB2B b2b WHERE b2b.MaDonGiat = dg.MaDonGiat)` (tránh nối thừa `CHITIETBANGKEB2B`), rồi thực hiện `LEFT JOIN` theo cơ chế **Hash/Merge Join** với hai CTE trên để tính chính xác `MAX(0, TongTienDichVu + TongPhiGiaoNhan - SoTienGiam - DiemSuDung * 10)`.

Trích đoạn cốt lõi của cấu trúc Set-based CTE áp dụng chung cho `vw_BaoCaoTaiChinhTheoNgay` và `vw_BaoCaoPnLThang`:

```sql
WITH DichVuTheoDon AS (
    SELECT
        ct.MaDonGiat,
        CAST(ISNULL(SUM(
            CASE
                WHEN ct.SoLuong IS NULL OR ct.SoLuong <= 0 THEN 0
                WHEN nhom.DonViTinh = N'Kg'
                     AND ROUND(ct.SoLuong * ct.DonGiaApDung, 0) < ct.MucGiaToiThieuApDung
                    THEN ct.MucGiaToiThieuApDung
                ELSE ROUND(ct.SoLuong * ct.DonGiaApDung, 0)
            END
        ), 0) AS DECIMAL(14, 0)) AS TongTienDichVu
    FROM dbo.CHITIETDONGIAT ct
    INNER JOIN dbo.DICHVU dv ON dv.MaDichVu = ct.MaDichVu
    INNER JOIN dbo.NHOMDICHVU nhom ON nhom.NhomDichVu = dv.NhomDichVu
    GROUP BY ct.MaDonGiat
),
GiaoNhanTheoDon AS (
    SELECT
        yc.MaDonGiat,
        CAST(ISNULL(SUM(yc.PhiGiaoNhan), 0) AS DECIMAL(14, 0)) AS TongPhiGiaoNhan
    FROM dbo.YEUCAUGIAONHAN yc
    WHERE yc.TrangThaiGiaoNhan <> N'Đã hủy'
      AND yc.TrangThaiGiaoNhan <> N'Giao thất bại'
    GROUP BY yc.MaDonGiat
)
-- Nối 1 lượt bằng Hash/Merge Join với DONGIATSAY đã lọc đơn B2C thanh toán
SELECT ...
FROM dbo.DONGIATSAY dg
LEFT JOIN DichVuTheoDon dv ON dv.MaDonGiat = dg.MaDonGiat
LEFT JOIN GiaoNhanTheoDon gn ON gn.MaDonGiat = dg.MaDonGiat
WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
  AND dg.TrangThaiDon <> N'Đã hủy'
  AND dg.ThoiDiemThanhToan IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM dbo.DONGIATB2B b2b WHERE b2b.MaDonGiat = dg.MaDonGiat);
```

### 3.4. Lý do lựa chọn Set-based View thay cho Bảng tổng hợp vật lý hoặc Indexed View

- **Bảo toàn chuẩn hóa 100% BCNF:** Không phát sinh bảng tổng hợp phụ ngoài 29 bảng chuẩn, không cần viết thêm trigger đồng bộ hóa số liệu tổng hợp (tránh rủi ro deadlock hoặc lệch sổ khi hủy đơn/chỉnh sửa chi tiết).
- **Tương thích hoàn toàn với SQL Server Express Edition:** SQL Server Express không tự động ánh xạ truy vấn vào Indexed View nếu câu lệnh không gắn hint `WITH (NOEXPAND)`, đồng thời Indexed View cấm sử dụng `LEFT JOIN`, `UNION ALL` và gây thêm chi phí cập nhật chỉ mục mỗi khi lập đơn tại quầy POS. Phương án Set-based View đạt hiệu năng gần tương đương (`< 250 ms`) nhưng **không phát sinh overhead khi ghi**.

### 3.5. Hiệu chỉnh bổ trợ chống xóa cache oan khi đăng nhập

Tại `backend/src/server.js`, bổ sung biểu thức ngoại lệ `NON_MUTATION_POST_RE` cho 4 endpoint `POST` chỉ xác thực hoặc kiểm tra mà không ghi thay đổi dữ liệu tài chính: `/api/auth/login`, `/api/portal/otp/request`, `/api/portal/otp/verify` và `/api/portal/promos/validate`. Nhờ đó, thao tác đăng nhập của nhân viên hoặc chủ tiệm không còn xóa oan bộ đệm báo cáo đang ấm.

---

## 4. Kiểm chứng toàn vẹn dữ liệu và kết quả thực đo

### 4.1. Kiểm chứng đối chiếu chính xác tuyệt đối 100% số liệu

Trước khi áp dụng thay đổi lên `.\SQLEXPRESS`, hệ thống tiến hành xuất toàn bộ kết quả hiện hành của hai khung nhìn ra tệp chuẩn đối chiếu (`baseline_daily.txt` gồm **359 ngày** và `baseline_pnl.txt` gồm **12 tháng**). Sau khi chạy tuần tự `20261227_dashboard_setbased_views.sql`, `02_functions.sql` và `03_views.sql` bằng `sqlcmd -S .\SQLEXPRESS -d EVO_Laundry -E -C -I -f 65001 -b`, hệ thống xuất lại kết quả mới và chạy so sánh từng dòng từng cột bằng `Compare-Object`:

- **Đối chiếu `dbo.vw_BaoCaoTaiChinhTheoNgay` (359 ngày × 13 cột):** `DAILY_DIFF_COUNT = 0` (**khớp 100% tới từng đồng**).
- **Đối chiếu `dbo.vw_BaoCaoPnLThang` (12 tháng × 14 cột):** `PNL_DIFF_COUNT = 0` (**khớp 100% tới từng đồng**).
- **Kiểm thử tự động Backend (`node --test`):** `11 / 11` bài kiểm thử hợp đồng BCNF, bộ đệm đọc và tổng hợp COD đạt **PASS**.

### 4.2. Kết quả đối chứng `SET STATISTICS IO, TIME ON` trên `.\SQLEXPRESS`

So sánh trực tiếp chỉ số I/O của `dbo.vw_BaoCaoPnLThang` trên cùng tập dữ liệu thật 9.119 đơn:

| STT | Hạng mục đo (`dbo.vw_BaoCaoPnLThang`) | Trước tối ưu | Sau tối ưu | Mức cải thiện |
| :-: | :--- | :---: | :---: | :---: |
| 1 | `YEUCAUGIAONHAN` (Scan / Logical Reads) | `45.570` / `92.390` | `1` / `57` | Giảm **1.620 lần** |
| 2 | `CHITIETDONGIAT` (Scan / Logical Reads) | `9.114` / `18.383` | `1` / `103` | Giảm **178 lần** |
| 3 | `DICHVU` (Logical Reads) | `26.900` | `2` | Giảm **13.450 lần** |
| 4 | `NHOMDICHVU` (Logical Reads) | `26.900` | `28` | Giảm **960 lần** |
| 5 | `DONGIATSAY` (Logical Reads) | `548` | `155` | Giảm **3,5 lần** |
| 6 | **Tổng Logical Reads toàn View** | **`165.126`** | **`544`** | **Giảm 303 lần** |
| 7 | Thời gian CPU / Thực thi đơn luồng (`elapsed`) | `812 ms` / `884 ms` | `234 ms` / `227 ms` | Nhanh hơn **3,9 lần** |

Tương tự, khung nhìn `dbo.vw_BaoCaoTaiChinhTheoNgay` giảm từ `~165.000 logical reads` (`1.141 ms`) xuống còn **`536 logical reads`** (`453 ms` đã bao gồm xuất 359 dòng ra terminal `sqlcmd`).

### 4.3. Kết quả thực đo trực tiếp trên môi trường Production (`*.pages.dev`)

Kịch bản đo lặp lại hoàn toàn tương đồng trước và sau khi áp dụng bản tối ưu SQL trực tiếp trên hai tên miền thật `https://evo-laundry-api.pages.dev` và `https://evo-laundry-owner.pages.dev`:

| STT | Kịch bản đo trực tiếp trên Production Live | Trước (`Before`) | Sau (`After`) | Mức cải thiện |
| :-: | :--- | :---: | :---: | :---: |
| 1 | **5 API Tổng quan chạy song song (`?refresh=1`, 0% cache)** | **`11.211 ms`** (`11,21s`) | **`824 ms`** (`0,82s`) | **Nhanh hơn 13,6 lần** |
| 2 | `GET /api/finance/pnl?refresh=1` | `11.205 ms` | `796 ms` | Nhanh hơn **14,1 lần** |
| 3 | `GET /api/admin/reports/daily?refresh=1` | `4.583 ms` | `822 ms` | Nhanh hơn **5,6 lần** |
| 4 | `GET /api/admin/dashboard?refresh=1` | `3.640 ms` | `379 ms` | Nhanh hơn **9,6 lần** |
| 5 | `GET /api/incidents?refresh=1` | `3.834 ms` | `536 ms` | Nhanh hơn **7,2 lần** |
| 6 | `GET /api/inventory/imports?refresh=1` | `1.614 ms` | `416 ms` | Nhanh hơn **3,9 lần** |
| 7 | **Chrome thật (`evo-laundry-owner.pages.dev`): Đăng nhập → mở full Dashboard** | **`10.636 ms`** (`10,64s`) | **`4.240 ms`** (`4,24s`) | **Giảm 6,4 giây (2,5×)** |
| 8 | **Chrome thật (`evo-laundry-owner.pages.dev`): Nhấn nút "Làm mới"** | **`12.890 ms`** (`12,89s`) | **`4.349 ms`** (`4,35s`) | **Giảm 8,5 giây (3,0×)** |

Kết quả cho thấy việc giải phóng hơn **300 lần** lượng đọc trang logic tại SQL Server không chỉ rút ngắn thời gian tính P&L gấp **14,1 lần**, mà còn xóa bỏ tình trạng tranh chấp CPU, giúp các truy vấn khác chạy cùng thời điểm (`/admin/dashboard`, `/incidents`, `/inventory/imports`) tăng tốc theo từ **3,9 đến 9,6 lần**.

---

## 5. Kết luận và danh mục tệp triển khai

Phương án tối ưu từ tầng SQL Server bằng **Set-based Pre-Aggregation kết hợp Filtered Covering Index** đã chứng minh hiệu quả vượt trội trên dữ liệu thực tế gần 10.000 đơn của EVO Laundry:

- Giảm tổng thời gian tải lại dữ liệu tươi 5 luồng song song trên production từ **11,21 giây xuống còn 0,82 giây** (nhanh hơn **13,6 lần**), giảm thời gian bấm **Làm mới** trên trình duyệt từ **12,89 giây xuống còn 4,35 giây**.
- Giảm I/O logic của báo cáo P&L **303 lần** (`165.126` xuống `544 logical reads`) mà vẫn giữ trọn vẹn **100% chuẩn BCNF (29 bảng · 255 cột · 42 khóa ngoại)** và khớp chính xác **100% từng đồng** trên 359 ngày và 12 tháng.
- Hội tụ hoàn toàn giữa kịch bản cài mới từ đầu (`database/setup_db.ps1 -Force`) và nâng cấp trực tiếp không mất dữ liệu (`-Migrate` / `-ApplyObjectsOnly`).

### Danh mục tệp mã nguồn chính thức đã cập nhật

| STT | Tệp trong kho mã nguồn | Vai trò cập nhật |
| :-: | :--- | :--- |
| 1 | `database/migrations/20261227_read_perf_indexes.sql` | 8 Covering Indexes idempotent cho truy vấn nóng |
| 2 | `database/migrations/20261227_dashboard_setbased_views.sql` | 2 Filtered Covering Indexes (`IX_YEUCAUGIAONHAN_Perf_HopLe_Phi`, `IX_PHIEUNHAPVATTU_Perf_DaDuyet`) |
| 3 | `database/01_create_database_and_tables.sql` | Đồng bộ đầy đủ 10 chỉ mục hiệu năng cho kịch bản cài mới |
| 4 | `database/02_functions.sql` | Tinh gọn `fn_TinhTienDonGiat_ITVF` & loại bỏ self-join trong `vw_DonGiatSay_Nguon` |
| 5 | `database/03_views.sql` | Viết lại `vw_BaoCaoTaiChinhTheoNgay` & `vw_BaoCaoPnLThang` theo Set-based CTE |
| 6 | `backend/src/server.js` | Ngoại lệ không xóa cache đọc đối với 4 route `POST` xác thực/tra cứu |
