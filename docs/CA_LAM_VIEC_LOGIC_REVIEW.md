# Báo cáo đánh giá logic chức năng Ca làm việc (v3 — sau commit `4a3ca8b`)

**Dự án:** EVO Laundry — Hệ thống quản lý cửa hàng giặt sấy
**Phạm vi:** Luồng mở ca → thu tiền → quy tiền thu hộ COD → chốt ca → mở lại ca → đối soát ca làm việc
**Ngày lập:** 05/12/2026 (thay thế bản v2 cùng ngày, vốn đã lỗi thời sau commit `4a3ca8b`)
**Hình thức:** Rà soát mã nguồn tĩnh (database, backend, frontend, seed data, test); **chưa chạy thực tế trên SQL Server**
**Kết luận nhanh:** Toàn bộ **R1–R12 đã được xử lý** (R9 còn một phần dư nhỏ, R11 được chấp nhận có chủ đích). Không còn lỗi mức 🔴. Phát hiện mới đáng chú ý nhất là **N1 — thu tiền tại quầy có thể “đi tắt” luồng quy COD**, và **N2 — nhiều lượt giao nhận của cùng một đơn đều mang cùng số tiền thu hộ**. Điểm tổng hợp tăng từ **8.5/10 (v2)** lên **9.1/10**.

> Quy ước tham chiếu dòng: `01`–`07` = `database/01_create_database_and_tables.sql` … `database/07_seed_data.sql`; `BE` = `backend/src`; `FE` = `frontend/src`.

---

## 1. Tóm tắt điều hành

Commit `4a3ca8b` đã đóng đúng 12 điểm tồn đọng của bản v2:

- **R1 — Seed `DG0001`:** không còn gọi `sp_ThanhToanDonGiat` vào ca đã chốt/sai người trực; `DG0001` được `INSERT` trực tiếp ở trạng thái đã thanh toán tiền mặt thuộc `CLV_HOMNAY_S`, sau đó seed tính lại `SoTienTheoSo`/`SoTienThucNhan` cho ca hôm nay.
- **R2 — Phí giao nhận sau thanh toán:** `sp_TaoYeuCauGiaoNhan` chặn mọi đơn đã thanh toán bằng `50144`; UI POS khóa nút thêm phí ship khi đơn đã thanh toán/hủy.
- **R3 — DML trực tiếp bảng tiền:** role quầy chỉ còn `SELECT` trên `CHITIETDONGIAT`/`YEUCAUGIAONHAN`; mọi ghi đi qua SP.
- **R4 — COD chưa quy ca:** có `sp_QuyTienThuHoVaoCa`, endpoint `POST /api/deliveries/:maYeuCau/settle-cod`, danh sách `pendingCod=1`, UI quy COD vào ca kèm chọn Tiền mặt/Chuyển khoản.
- **R5 — Nhiều ca mở:** trigger `trg_CaLamViec_BaoVeTrangThai` chặn toàn hệ thống bằng `50043`, không chỉ dựa vào filtered index theo ngày.
- **R6 — Mở lại ca lịch sử:** giới hạn 7 ngày bằng `50264`.
- **R7 — Race đối soát ↔ mở lại:** `sp_DoiSoatCaChuTiem` khóa dòng ca bằng `UPDLOCK, HOLDLOCK`.
- **R8 — Backfill sửa tiền ca đã đối soát:** chỉ cho phép khi bật tường minh `SESSION_CONTEXT('AllowSeedBackfill') = 1`.
- **R9 — Hai nguồn công thức:** view và SP chốt ca dùng chung `fn_TinhTienDonGiat_ITVF`; còn một phần dư ở scalar function (xem N5).
- **R10 — Hủy đơn đã thanh toán:** chặn `50124`; view đối soát loại `Đã hủy`; không thể tạo giao nhận cho đơn hủy (`50142`).
- **R11 — `/shifts/current` trả mảng:** giữ nguyên định dạng mảng để tương thích ngược nhưng đã dùng `SELECT TOP (1)`, phản ánh đúng bất biến 1 ca mở.
- **R12 — Thứ tự kiểm tra khi mở ca:** kiểm tra ca đang mở trước, khung giờ sau; gọi lại ca đang mở ngoài giờ vẫn idempotent.

**Còn lại cần xử lý (chi tiết ở Mục 6):**

| Ưu tiên | Mã | Mức | Nội dung ngắn |
| --- | --- | --- | --- |
| 1 | N1 | 🟠 Cao | Thu tiền tại quầy có thể bỏ qua bước quy COD, làm “biến mất” khoản tiền shipper đang giữ |
| 2 | N2 | 🟠 Cao | Nhiều lượt giao nhận cùng đơn đều mang toàn bộ số COD → nguy cơ shipper thu 2 lần |
| 3 | N7 | 🟡 Trung bình | Thứ tự khóa giữa quy COD và thanh toán/chốt ca bị đảo → có thể deadlock |
| 4 | N3 | 🟡 Trung bình | `sp_QuyTienThuHoVaoCa` luôn ép đơn sang `Đã trả hàng` mà không kiểm tra trạng thái đơn/lượt giao |
| 5 | N4 | 🟢 Thấp | `error.middleware.js` thiếu mã lỗi mới (`50043`, `50123/50124`, `50142`, `50144`–`50147`, `50157`, `50260`, `50264`), còn mã cũ `50143` |
| 6 | N5 | 🟢 Thấp | `fn_TinhTongThanhToan` (scalar) vẫn cài đặt song song với ITVF |
| 7 | N6 | 🟢 Thấp | SP cập nhật trạng thái giao nhận không kiểm tra người được phân công/transition |
| 8 | N9 | 🟢 Thấp | Chặn thêm giao nhận sau thanh toán cũng chặn luôn kịch bản khách trả phí ship riêng — cần ghi nhận là giới hạn thiết kế |

**Ưu tiên xử lý:** N1 → N2 → N7 → N3 → N4/N6/N5/N9.

---

## 2. Phạm vi và tệp đã rà soát

| Lớp | Tệp | Nội dung liên quan |
| --- | --- | --- |
| CSDL — bảng | `01` | `CA`, `CALAMVIEC`, `DONGIATSAY`, `YEUCAUGIAONHAN`, CHECK/FK, filtered index ca mở |
| CSDL — hàm | `02` | `fn_TinhThanhTienDong`, `fn_TinhTongTienDichVu`, `fn_TinhTongPhiGiaoNhan`, `fn_TinhTongThanhToan`, `fn_TinhTienDonGiat_ITVF` |
| CSDL — view | `03` | `vw_DoiSoatCaLamViec`, `vw_DonGiatSay_TongHop`, `vw_LichGiaoNhanShipper`, `vw_BaoCaoTaiChinhTheoNgay` |
| CSDL — trigger | `04` | `trg_CaLamViec_BaoVeTrangThai`, `trg_DonGiatSay_NhatKyThaoTac` |
| CSDL — procedure | `05` | `sp_MoCaLamViec`, `sp_ThanhToanDonGiat`, `sp_ChotVaBanGiaoCa`, `sp_DoiSoatCaChuTiem`, `sp_MoLaiCaChuTiem`, `sp_TaoYeuCauGiaoNhan`, `sp_CapNhatTrangThaiGiaoNhan`, `sp_QuyTienThuHoVaoCa`, `sp_ChuyenTrangThaiDon`, `sp_CapNhatKhoiLuongSauGiat` |
| CSDL — phân quyền | `06` | Grant/Deny/Revoke theo 3 role |
| Dữ liệu mẫu | `07` | Ca hôm nay, `DG0001`, `DG_TODAY_*`, backfill `SoTienTheoSo` |
| Kiểm thử CSDL | `test_verification.sql` | Mở ca, thanh toán sai ca/ngày, chốt ca, mở lại, đối soát, R2/R5/R6/R8/R10/R12 |
| Backend — ca | `BE/controllers/shift.controller.js` | Mở/chốt/đối soát/mở lại, danh sách, ca hiện tại |
| Backend — đơn | `BE/controllers/order.controller.js` | `payOrder`, tạo đơn kèm giao nhận |
| Backend — giao nhận | `BE/controllers/delivery.controller.js` | `pendingCod`, `settleDeliveryCod`, cập nhật trạng thái |
| Backend — route | `BE/routes/shift.routes.js`, `BE/routes/delivery.routes.js` | RBAC route |
| Backend — lỗi | `BE/middlewares/error.middleware.js` | Ánh xạ mã `THROW` sang HTTP 400 |
| Backend — test | `BE/tests/e2e_flow.test.js` | E2E ca, COD, R2, R10 |
| Frontend — POS ca | `FE/pages/pos/PosShiftsPage.jsx` | Mở ca, chốt ca, quy COD, chênh lệch |
| Frontend — POS đơn | `FE/pages/pos/PosOrdersPage.jsx` | Thu tiền, khóa phí ship, quy COD |
| Frontend — Owner | `FE/pages/owner/OwnerShiftsPage.jsx` | Đối soát, mở lại ca |
| Frontend — layout | `FE/components/AppLayout.jsx` | Cảnh báo ca hiện tại / ca cũ chưa chốt |
| Tiện ích | `FE/utils/format.js` | `getRealtimeShift` |

---

## 3. Luồng nghiệp vụ hiện tại

### 3.1. Sơ đồ trạng thái

```
Đang mở ca  ──chốt ca──▶  Đã chốt ca  ──đối soát──▶  Đã đối soát
     ▲                         │
     └── Chủ tiệm mở lại ──────┘
         (bắt buộc lý do, ≤ 7 ngày, ghi NHATKYTHAOTAC)
```

Ràng buộc bất biến:

- **Duy nhất một ca `Đang mở ca` trên toàn hệ thống**, thực thi bởi cả `sp_MoCaLamViec` và trigger `50043` (`04:187-193`).
- `Đã đối soát` là trạng thái cuối; trigger chặn đổi ngược và chặn sửa tiền (`04:199-241`).
- Chỉ ca `Đang mở ca` **của hôm nay** mới nhận thanh toán/quy COD.
- Người ghi nhận tiền phải là **nhân viên trực ca** hoặc **Chủ tiệm đang làm việc**.
- Đơn đã thanh toán: không được hủy (`50124`), không được phát sinh thêm phí giao nhận (`50144`), không được sửa khối lượng (`50111`).
- COD chỉ được quy vào ca khi lượt giao đã `Giao thành công` và số tiền khớp tổng thanh toán hiện tại.

### 3.2. Chi tiết từng bước

#### Bước 1 — Mở ca

- Endpoint: `POST /api/shifts/open` (`BE/routes/shift.routes.js:21`).
- Controller: `BE/controllers/shift.controller.js:162-191`.
- Procedure: `sp_MoCaLamViec` (`05:585-691`).

Xử lý hiện tại:

1. Validate `MaCa` tồn tại trong `CA` (`05:599-604`, mã `50154`).
2. Validate nhân viên đang làm việc (`05:606-610`, mã `50155`).
3. **R12:** khóa và tìm ca đang mở trước (`05:612-623`):
   - Có ca mở nhưng khác ngày hoặc khác ca → `50157`.
   - Cùng ngày/cùng ca nhưng `@MaCaLamViec` đầu vào không khớp → `50261`.
   - Cùng ngày/cùng ca nhưng khác nhân viên → `50260` kèm tên người trực.
   - Cùng ngày/cùng ca/cùng nhân viên → trả lại ca đó (idempotent), kể cả ngoài khung giờ.
4. Nếu ca hôm nay của `MaCa` đã chốt trước đó → `50151` (`05:656-657`).
5. Kiểm tra khung giờ sau cùng; nếu ngoài giờ và chưa xác nhận → `50262` (`05:659-662`).
6. Sinh mã `CLV<yyMMdd>_<mã ca bỏ tiền tố CA_>`, `INSERT` với `SoTienTheoSo = 0`, `TrangThaiChotCa = N'Đang mở ca'` (`05:664-673`).
7. Ghi `NHATKYTHAOTAC` (`05:675-681`).

Trigger `trg_CaLamViec_BaoVeTrangThai` là chốt chặn cuối: nếu bất kỳ đường ghi nào tạo ca mở thứ hai (kể cả 2 ngày khác nhau), trigger rollback và ném `50043` (`04:182-193`).

#### Bước 2 — Thu tiền tại quầy và gắn ca

- Endpoint: `POST /api/orders/:maDonGiat/pay`.
- Controller: `BE/controllers/order.controller.js` (`payOrder`).
- Procedure: `sp_ThanhToanDonGiat` (`05:225-305`).

Xử lý hiện tại:

1. Chặn thu lần hai (`50130`), đơn hủy (`50134`), còn dòng `SoLuong <= 0` (`50131`) — `05:240-256`.
2. Khóa ca bằng `UPDLOCK, HOLDLOCK`, kiểm tra ca tồn tại + `Đang mở ca` + `NgayLamViec = hôm nay` (`05:258-269`, mã `50132`).
3. Kiểm tra người thu là nhân viên trực ca hoặc Chủ tiệm (`05:271-279`, mã `50133`).
4. Cập nhật đơn: phương thức, thời điểm, `MaCaLamViec`, tùy chọn trả đồ ngay (`05:281-288`).
5. Đưa `SoTienThuHo = 0` cho các lượt giao **chưa** `Giao thành công` (`05:290-295`).
6. Ghi nhật ký thanh toán qua trigger `trg_DonGiatSay_NhatKyThaoTac`.

#### Bước 3 — Quy tiền thu hộ COD vào ca (mới từ `4a3ca8b`)

- Endpoint: `POST /api/deliveries/:maYeuCau/settle-cod` (`BE/routes/delivery.routes.js:28-32`).
- Controller: `settleDeliveryCod` (`BE/controllers/delivery.controller.js:145-175`).
- Procedure: `sp_QuyTienThuHoVaoCa` (`05:891-1031`).

Xử lý hiện tại:

1. Validate phương thức `Tiền mặt`/`Chuyển khoản` (`50135`).
2. Khóa yêu cầu giao nhận (`UPDLOCK, HOLDLOCK`), kiểm tra tồn tại (`50141`), trạng thái `Giao thành công` (`50145`), có tiền thu hộ (`50146`).
3. Khóa đơn, chặn đơn đã thanh toán (`50130`), đơn hủy (`50134`), còn dòng chưa cân (`50131`).
4. So khớp `SoTienThuHo` với `fn_TinhTongThanhToan` hiện tại (`50147`).
5. Khóa ca, yêu cầu ca **đang mở hôm nay** (`50132`) và người thực hiện là nhân viên trực ca/Chủ tiệm (`50133`).
6. Gắn đơn vào ca, đặt `Đã thanh toán`, `Đã trả hàng`, `ThoiDiemTraDo` (`05:974-982`).
7. Đưa `SoTienThuHo` của lượt hiện tại và mọi lượt khác cùng đơn về 0 (`05:984-1007`).
8. Ghi `NHATKYTHAOTAC` với shipper, số tiền, phương thức, ca (`05:1009-1021`).

#### Bước 4 — Xem đối soát tạm

- View: `vw_DoiSoatCaLamViec` (`03:106-143`), tính tiền qua `fn_TinhTienDonGiat_ITVF` (`02:84-118`).

Trả về:

- `TongSoDonThuTien`
- `DoanhThuTienMatTinhToan` (chỉ đơn `Tiền mặt`, gồm tiền dịch vụ + phí giao nhận)
- `DoanhThuChuyenKhoan`
- `SoTienTheoSo` (snapshot lúc chốt)
- `SoTienThucNhan`
- `ChenhLechTienMat = SoTienThucNhan - SoTienTheoSo`
- `TrangThaiChotCa`

View loại đơn `Đã hủy` (`03:142`), nên R10 không còn làm phồng doanh thu ca.

#### Bước 5 — Chốt ca

- Endpoint: `POST /api/shifts/:maCaLamViec/close`.
- Controller: `shift.controller.js:193-234` (validate `soTienThucNhan` null/rỗng/âm).
- Procedure: `sp_ChotVaBanGiaoCa` (`05:400-481`).

Xử lý hiện tại:

1. Khóa ca `UPDLOCK, HOLDLOCK`, kiểm tra tồn tại (`50150`) và đang `Đang mở ca` (`50156`) — `05:414-425`.
2. Chỉ nhân viên trực ca hoặc Chủ tiệm được chốt (`50158`); Chủ tiệm chốt hộ được ghi cờ trong nhật ký (`05:427-435`, `05:459-460`).
3. Tính lại tiền mặt theo sổ **từ chính view** (`05:437-440`).
4. Nếu thực nhận khác sổ mà không có lý do → `50159` (`05:442-444`).
5. Ghi `SoTienTheoSo`, `SoTienThucNhan`, `ThoiGianBanGiao`, chuyển `Đã chốt ca` (`05:446-451`).
6. Ghi nhật ký kèm số sổ / thực nhận / chênh lệch / lý do / cờ chốt hộ (`05:453-471`).

#### Bước 6 — Chủ tiệm đối soát

- Endpoint: `POST /api/shifts/:maCaLamViec/reconcile` (`shift.routes.js:23`).
- Procedure: `sp_DoiSoatCaChuTiem` (`05:697-749`).

Xử lý:

1. Chỉ `Chủ tiệm` đang làm việc (`50152`).
2. **R7:** khóa dòng ca bằng `UPDLOCK, HOLDLOCK` (`05:717-721`).
3. Chỉ đối soát ca `Đã chốt ca` (`50153`), chuyển `Đã đối soát`, ghi nhật ký.

#### Bước 7 — Chủ tiệm mở lại ca đã chốt

- Endpoint: `POST /api/shifts/:maCaLamViec/reopen` (`shift.routes.js:24`).
- Procedure: `sp_MoLaiCaChuTiem` (`05:755-831`).

Xử lý:

1. Chỉ Chủ tiệm đang làm việc (`50152`), bắt buộc lý do (`50263`).
2. Khóa dòng, chỉ cho mở lại ca `Đã chốt ca` (`50153`).
3. **R6:** chặn mở lại ca đã chốt quá 7 ngày (`50264`) — `05:794-796`.
4. Chặn nếu đang có ca khác mở (`50157`).
5. Bật `SESSION_CONTEXT('AllowReopenShift') = 1`, đưa ca về `Đang mở ca`, xóa `SoTienThucNhan`/`ThoiGianBanGiao`, ghi nhật ký, tắt context (`05:801-820`).

#### Bước 8 — Giao diện

- POS `PosShiftsPage.jsx`:
  - Hiển thị “Hôm nay” theo giờ máy chủ; tự chọn ca theo giờ thực (`getRealtimeShift`).
  - Bắt xác nhận khi mở ngoài khung giờ (`96-108`).
  - Chặn mở ca mới khi còn ca mở (`101-104`).
  - Chốt ca: bắt nhập số thực nhận, bắt lý do khi lệch (`128-205`).
  - **Mới:** khối “Tiền thu hộ COD Shipper chờ quy vào ca”, chọn Tiền mặt/Chuyển khoản, cảnh báo nếu ca quá ngày (`166-189`, `479-545`).
- POS `PosOrdersPage.jsx`:
  - Thu tiền tại quầy (`384-440`).
  - Khóa tạo phí ship khi đơn đã thanh toán/hủy (`1525-1530`, `1639-1649`).
  - Nút quy COD cho lượt đã `Giao thành công` (`469-490`, `1701-1725`).
- Owner `OwnerShiftsPage.jsx`: lọc trạng thái/tháng, thống kê, mở lại ca, xác nhận đối soát.
- `AppLayout.jsx`: cảnh báo ca cũ chưa chốt / mở khác khung giờ.

---

## 4. Đối chiếu 12 phát hiện R1–R12 của bản v2

| Mã | Nội dung v2 | Trạng thái v3 | Bằng chứng |
| --- | --- | --- | --- |
| R1 | Seed `DG0001` thanh toán vào ca đã chốt / sai người trực | ✅ Đã sửa | `07:1963-1981` INSERT trực tiếp đã thanh toán `NV003`/`CLV_HOMNAY_S`; `07:11923-11951` tính lại `SoTienTheoSo`/`SoTienThucNhan` cho ca hôm nay |
| R2 | Thêm phí giao nhận sau khi đơn đã thanh toán | ✅ Đã sửa | `05:360-362` (`50144`); UI khóa `FE/pages/pos/PosOrdersPage.jsx:1525-1530`, `1639-1649`; test `test_verification.sql:223-242`, `e2e_flow.test.js:234-254` |
| R3 | Role quầy sửa trực tiếp `CHITIETDONGIAT`, `YEUCAUGIAONHAN` | ✅ Đã sửa | `06:28-29` chỉ còn `SELECT`; `06:39-40` revoke DML; grant execute các SP tương ứng `06:49-58` |
| R4 | COD chưa có luồng quy vào ca | ✅ Đã sửa (còn N1/N2) | `05:891-1031`; `BE/controllers/delivery.controller.js:145-175`; `BE/routes/delivery.routes.js:28-32`; `FE/pages/pos/PosShiftsPage.jsx:479-545`; E2E `e2e_flow.test.js:315-371` |
| R5 | Unique index chỉ chặn 1 ca mở mỗi ngày | ✅ Đã sửa | Trigger `04:182-193` chặn toàn hệ thống (`50043`); test `test_verification.sql:255-265` |
| R6 | Mở lại ca lịch sử bất kỳ ngày nào | ✅ Đã sửa | `05:794-796` giới hạn 7 ngày (`50264`); test `test_verification.sql:267-280` |
| R7 | Đối soát không khóa dòng | ✅ Đã sửa | `05:717-721` `UPDLOCK, HOLDLOCK` |
| R8 | Backfill sửa tiền ca đã đối soát khi thiếu `SESSION_CONTEXT` | ✅ Đã sửa | `04:226-241` bắt buộc `AllowSeedBackfill = 1`; seed bật/tắt tường minh `07:11812`, `07:11829`, `07:11923`, `07:11951`; test `test_verification.sql:282-291` |
| R9 | View và hàm tính tiền cài đặt song song | 🟡 Sửa phần chính | `03:62`, `03:139` dùng `fn_TinhTienDonGiat_ITVF`; `fn_TinhTongThanhToan` vẫn là bản scalar song song (`02:73-80`) → còn N5 |
| R10 | Hủy đơn đã thanh toán vẫn tính doanh thu ca | ✅ Đã sửa | `05:192-194` chặn `50124`; `03:142` loại `Đã hủy`; `05:357-358` chặn tạo giao nhận cho đơn hủy (`50142`); test `test_verification.sql:244-253`, `e2e_flow.test.js:248-253` |
| R11 | `/shifts/current` trả mảng, UI lấy `[0]` | 🟢 Chấp nhận có chủ đích | `BE/controllers/shift.controller.js:131-160` dùng `SELECT TOP (1)` nhưng vẫn trả mảng 0/1 phần tử để tương thích client |
| R12 | Kiểm tra ngoài khung giờ trước kiểm tra ca đang mở | ✅ Đã sửa | `05:612-654` kiểm tra ca mở trước; test `test_verification.sql:204-205` |

**Tổng kết:** 10/12 mục đã xử lý trọn vẹn; R9 còn phần dư nhỏ; R11 được giữ có chủ đích và đã được làm rõ bằng `TOP (1)`.

### 4.1. Đối chiếu nhanh 16 phát hiện của bản v1

| Nhóm | Kết quả v3 |
| --- | --- |
| C1, C2, C3 (nghiêm trọng) | ✅ Đã sửa: chốt ca kiểm tra trạng thái + khóa; thanh toán kiểm tra ngày/người; 1 ca mở toàn hệ thống |
| H1–H4 (cao) | ✅ Đã sửa: bỏ ô ngày vô dụng; ràng buộc người chốt; một nguồn tính tiền mặt; khóa chống race |
| M1–M5 (trung bình) | ✅ Đã sửa: mở lại ca + bắt lý do; revoke DML; kiểm tra khung giờ; thông báo người trực; test chốt ca |
| L1–L4 (thấp) | ✅ Đã sửa/giảm thiểu: validate `soTienThucNhan`; `FORMAT` dùng `vi-VN`; thống kê theo tháng; kiểm tra `@MaCaLamViec` đầu vào |

**Tổng kết v1:** 16/16 phát hiện đã được xử lý; H3 (hai nguồn tính tiền mặt) nay đã kín hơn nhờ `50144` và ITVF dùng chung.

---

## 5. Điểm mạnh hiện tại

1. **Mô hình trạng thái chặt, có đường lùi hợp lý.**
   Ba trạng thái chính + mở lại ca chỉ dành cho Chủ tiệm, bắt buộc lý do, giới hạn 7 ngày, ghi nhật ký.
2. **Chống chốt đè hai lớp.**
   SP kiểm tra trạng thái sau khi khóa dòng; trigger tiếp tục chặn ở tầng bảng.
3. **Bất biến “một ca mở” được thực thi ở tầng CSDL.**
   Trigger `50043` không phụ thuộc vào việc ứng dụng có gọi đúng SP hay không.
4. **Thanh toán gắn đúng ca, đúng ngày, đúng người.**
   Ba điều kiện `đang mở` + `hôm nay` + `đúng nhân viên trực` loại bỏ tiền treo vào ca cũ/ca người khác.
5. **Một nguồn tính tiền mặt cho view và chốt ca.**
   `fn_TinhTienDonGiat_ITVF` dùng chung, giảm rủi ro lệch công thức.
6. **COD có vòng đời rõ ràng.**
   Shipper xác nhận giao → POS thấy danh sách chờ quy → quy vào ca → đơn đã thanh toán + `SoTienThuHo = 0` + audit.
7. **Chống phát sinh tiền sau khi đã thu.**
   `50144`, `50124`, `50111`, khóa UI phí ship, view loại đơn hủy.
8. **Transaction + `XACT_ABORT ON` nhất quán.**
   Mọi SP thay đổi dữ liệu đều bọc `BEGIN TRANSACTION` / `COMMIT` / `ROLLBACK`.
9. **Khóa chống race condition.**
   Thanh toán, chốt ca, đối soát, quy COD, mở lại đều khóa dòng liên quan bằng `UPDLOCK, HOLDLOCK`.
10. **Phân quyền hai lớp.**
    Route chặn role; SP kiểm tra lại vai trò; DB role quầy đã bị thu hồi DML các bảng tiền.
11. **Audit đầy đủ.**
    Mở ca / chốt ca / mở lại / đối soát / quy COD ghi trực tiếp `NHATKYTHAOTAC`; thanh toán ghi qua trigger; chốt hộ và COD đều có chi tiết.
12. **Kiểm thử đã phủ gần đủ R1–R12.**
    Có test SQL cho R2/R5/R6/R8/R10/R12; E2E cho R2/R4/R10 và toàn bộ vòng đời ca.

---

## 6. Phát hiện còn lại / phát hiện mới

### 6.1. Bảng tổng hợp

| Mã | Mức | Nội dung | Tệp / dòng |
| --- | --- | --- | --- |
| N1 | 🟠 Cao | Thu tiền tại quầy không kiểm tra COD đã giao; có thể đánh dấu đã thanh toán trong khi shipper đang giữ tiền, làm khoản COD biến mất khỏi danh sách chờ quy | `05:240-305`, `03:158-161`, `BE/controllers/delivery.controller.js:16-20`, `FE/pages/pos/PosOrdersPage.jsx:384-440` |
| N2 | 🟠 Cao | Mỗi lượt giao nhận của cùng đơn đều được gán `SoTienThuHo = toàn bộ tổng đơn`; nhiều shipper có thể thu trùng | `05:379-384`, `05:137-143`, `03:158-161`, `05:1001-1007` |
| N7 | 🟡 Trung bình | Thứ tự khóa của quy COD (`YEUCAUGIAONHAN → DONGIATSAY → CALAMVIEC`) ngược với thanh toán/chốt ca (`CALAMVIEC → DONGIATSAY → YEUCAUGIAONHAN`) → nguy cơ deadlock 1205 | `05:918`, `05:932`, `05:956`; `05:263`, `05:281`, `05:291`; `05:418` |
| N3 | 🟡 Trung bình | Quy COD luôn ép `TrangThaiDon = N'Đã trả hàng'` mà không kiểm tra đơn đang `Chờ trả hàng`/`Đã trả hàng`, không kiểm tra `LoaiLuot = Giao trả tận nơi`, không kiểm tra shipper được phân công | `05:974-982` |
| N4 | 🟢 Thấp | Thiếu ánh xạ mã lỗi mới; còn mã cũ `50143` không còn dùng | `BE/middlewares/error.middleware.js:1-64` |
| N5 | 🟢 Thấp | `fn_TinhTongThanhToan` scalar vẫn cài đặt song song với ITVF; có thể phân kỳ nếu sửa một bên | `02:36-80`, `02:84-118` |
| N6 | 🟢 Thấp | `sp_CapNhatTrangThaiGiaoNhan` không kiểm tra người cập nhật có phải shipper được phân công, không kiểm tra transition hợp lệ | `05:838-886` |
| N9 | 🟢 Thấp | Chặn thêm giao nhận sau thanh toán cũng chặn kịch bản khách trả phí ship riêng; cần ghi nhận là giới hạn thiết kế | `05:360-362` |

---

### 🟠 N1 — Thu tiền tại quầy có thể bỏ qua luồng quy COD

**Mã nguồn liên quan:**

- `sp_ThanhToanDonGiat` chỉ kiểm tra đơn đã thanh toán/hủy/chưa cân, **không** kiểm tra còn lượt giao nhận nào đã `Giao thành công` mà `SoTienThuHo > 0` (`05:240-305`).
- Khi đơn chuyển `Đã thanh toán`, view `vw_LichGiaoNhanShipper` trả `SoTienCanThuHo = 0` (`03:158-161`), nên bộ lọc `pendingCod` không còn thấy lượt đó (`BE/controllers/delivery.controller.js:16-20`).
- UI POS vẫn hiển thị form “Thu tiền & Xác nhận trả đồ” cho mọi đơn chưa thanh toán (`FE/pages/pos/PosOrdersPage.jsx:1409-1442`), không cảnh báo COD đang chờ.

**Kịch bản lỗi:**

| Bước | Thao tác | Kết quả |
| --- | --- | --- |
| 1 | Đơn 500.000đ, tạo lượt `Giao trả tận nơi` có thu hộ COD | Shipper thấy cần thu 500.000đ |
| 2 | Shipper giao thành công, thu 500.000đ | Lượt giao `Giao thành công`, `SoTienThuHo = 500.000`, đơn vẫn `Chưa thanh toán` |
| 3 | Thay vì bấm “Quy COD”, nhân viên quầy dùng form thu tiền thường, chọn Tiền mặt | `sp_ThanhToanDonGiat` đánh dấu đơn `Đã thanh toán`, gắn vào ca |
| 4 | Mở danh sách COD chờ quy / chốt ca | Lượt giao biến mất khỏi danh sách chờ (view trả 0); sổ ca ghi nhận 500.000đ tiền mặt |
| 5 | Kiểm két | Thiếu 500.000đ vì tiền đang ở shipper; không còn màn hình nào nhắc shipper nộp |

**Hệ quả:**

- Sổ ca ghi doanh thu tiền mặt trong khi két chưa có tiền → chênh lệch âm khi chốt.
- Khoản shipper đang giữ không còn “việc cần làm” trên UI; dễ thất lạc hoặc thu lại lần hai.
- Audit không phân biệt được “thu tại quầy” và “shipper đã thu hộ”.

**Đề xuất (chọn một):**

1. **Chặn thu tiền tại quầy khi còn COD đã giao** — an toàn nhất, ít thay đổi:

```sql
-- Trong sp_ThanhToanDonGiat, trước khi UPDATE DONGIATSAY
IF EXISTS (
    SELECT 1
    FROM dbo.YEUCAUGIAONHAN
    WHERE MaDonGiat = @MaDonGiat
      AND TrangThaiGiaoNhan = N'Giao thành công'
      AND SoTienThuHo > 0
)
    THROW 50148, N'Đơn đã được shipper thu hộ COD. Vui lòng dùng chức năng Quy tiền thu hộ vào ca thay vì thu tiền tại quầy.', 1;
```

2. Hoặc coi thao tác thu tiền tại quầy là quy COD: nếu phát hiện COD đã giao, tự động dùng `MaCaLamViec` hiện tại, đưa `SoTienThuHo` về 0 và ghi chú “Thu hộ qua quầy”. Cách này linh hoạt hơn nhưng cần audit rõ.

**Khuyến nghị:** phương án 1 cho đồ án; đồng thời disable form thu tiền ở UI khi `deliveries` có lượt `Giao thành công` + `SoTienCanThuHo > 0`, và hiển thị nút “Quy COD” thay thế.

---

### 🟠 N2 — Nhiều lượt giao nhận cùng đơn đều mang toàn bộ số COD

**Mã nguồn liên quan:**

- `sp_TaoYeuCauGiaoNhan` gán `SoTienThuHo = fn_TinhTongThanhToan(@MaDonGiat)` cho **từng** lượt có `@ThuHoTienDon = 1` (`05:379-384`).
- `sp_CapNhatKhoiLuongSauGiat` đồng bộ lại **tất cả** lượt chưa `Giao thành công` có `SoTienThuHo > 0` thành cùng một tổng (`05:137-143`).
- Không có ràng buộc duy nhất “mỗi đơn chỉ một lượt đang giữ COD”.
- `sp_QuyTienThuHoVaoCa` chỉ đưa các lượt khác về 0 **sau khi** một lượt đã được quy (`05:1001-1007`).

**Kịch bản lỗi:**

| Bước | Thao tác | Kết quả |
| --- | --- | --- |
| 1 | Đơn 300.000đ, tạo lượt `Lấy đồ tận nơi` có COD | Lượt 1 ghi thu hộ 300.000đ |
| 2 | Vẫn đơn đó, tạo tiếp lượt `Giao trả tận nơi` có COD | Lượt 2 cũng ghi thu hộ 300.000đ |
| 3 | Hai shipper khác nhau nhận hai lượt | Cả hai đều thấy “cần thu 300.000đ” |
| 4 | Cả hai thu tiền trước khi quầy kịp quy | Khách bị thu 600.000đ; một lượt bị đưa về 0 sau đó, không còn dấu vết khoản đã thu |

**Hệ quả:**

- Thu trùng tiền của khách.
- Khi quy một lượt, lượt còn lại bị zero mà không kiểm tra shipper kia đã thu hay chưa.
- Sổ ca chỉ ghi nhận một lần 300.000đ, trong khi thực tế có thể đã thu 600.000đ.

**Đề xuất:**

1. **Ràng buộc CSDL:** mỗi đơn tối đa một lượt đang giữ COD:

```sql
CREATE UNIQUE INDEX UX_YEUCAUGIAONHAN_MotLuotCOD
ON dbo.YEUCAUGIAONHAN (MaDonGiat)
WHERE SoTienThuHo > 0;
```

2. **Ràng buộc SP:** trong `sp_TaoYeuCauGiaoNhan`, nếu `@ThuHoTienDon = 1` và đã tồn tại lượt khác có `SoTienThuHo > 0` thì chặn bằng mã mới (ví dụ `50149`), hoặc chỉ cho lượt `Giao trả tận nơi` cuối cùng mang COD.
3. Nếu nghiệp vụ cần chia COD cho nhiều lượt, phải lưu **số tiền từng lượt** và kiểm tra tổng các lượt = tổng đơn, thay vì gán toàn bộ cho mỗi lượt.

**Khuyến nghị:** filtered unique index + kiểm tra SP; đây là cách rẻ nhất để bảo đảm “một đơn chỉ một điểm thu COD”.

---

### 🟡 N7 — Đảo thứ tự khóa giữa quy COD và thanh toán/chốt ca

**Mã nguồn liên quan:**

- `sp_QuyTienThuHoVaoCa`: khóa `YEUCAUGIAONHAN` (`05:918`) → khóa `DONGIATSAY` (`05:932`) → khóa `CALAMVIEC` (`05:956`).
- `sp_ThanhToanDonGiat`: khóa `CALAMVIEC` (`05:263`) → cập nhật `DONGIATSAY` (`05:281`) → cập nhật `YEUCAUGIAONHAN` (`05:291`).
- `sp_ChotVaBanGiaoCa`: khóa `CALAMVIEC` (`05:418`) → đọc view (đọc `DONGIATSAY`/`YEUCAUGIAONHAN`).

**Kịch bản:**

| Thời điểm | Giao dịch A (quy COD) | Giao dịch B (thu tiền/chốt ca cùng đơn/ca) |
| --- | --- | --- |
| t1 | Giữ khóa `YEUCAUGIAONHAN` | — |
| t2 | — | Giữ khóa `CALAMVIEC` |
| t3 | Chờ khóa `CALAMVIEC` | Chờ khóa `YEUCAUGIAONHAN`/`DONGIATSAY` |
| t4 | Deadlock; SQL Server chọn một bên làm victim (lỗi 1205) | Giao dịch còn lại rollback |

**Hệ quả:** hiếm nhưng có thể xảy ra khi quầy vừa thu tiền/chốt ca vừa quy COD cho cùng đơn; API trả 500 vì `1205` không được ánh xạ.

**Đề xuất:** chuẩn hóa thứ tự khóa thành `CALAMVIEC → DONGIATSAY → YEUCAUGIAONHAN` ở mọi SP. Cụ thể, trong `sp_QuyTienThuHoVaoCa`, chuyển bước đọc/khóa ca lên trước bước đọc yêu cầu giao nhận và đơn. Có thể giữ kiểm tra nghiệp vụ sau, nhưng **khóa ca trước** để đồng nhất. Bổ sung test chạy song song 2 phiên.

---

### 🟡 N3 — Quy COD ép đơn sang `Đã trả hàng` quá sớm

**Mã nguồn:** `05:974-982`.

`sp_QuyTienThuHoVaoCa` đặt thẳng:

```sql
TrangThaiDon = N'Đã trả hàng',
ThoiDiemTraDo = COALESCE(ThoiDiemTraDo, SYSDATETIME())
```

nhưng chỉ kiểm tra:

- lượt giao `Giao thành công`,
- đơn chưa thanh toán/chưa hủy,
- mọi dòng đã có `SoLuong > 0`.

Nó **không** kiểm tra:

- đơn đang `Chờ trả hàng` hay đã `Đã trả hàng`,
- lượt giao là `Giao trả tận nơi` (không phải `Lấy đồ tận nơi`),
- shipper được phân công có đúng là người xác nhận `Giao thành công`.

Vì `sp_CapNhatTrangThaiGiaoNhan` không kiểm tra transition/assignment (N6), một lượt giao bị đánh dấu `Giao thành công` sai có thể khiến quy COD chốt luôn đơn là `Đã trả hàng` dù quy trình giặt/chờ trả chưa hoàn tất.

**Đề xuất:**

```sql
-- Bổ sung @LoaiLuot vào SELECT đọc YEUCAUGIAONHAN ở đầu SP,
-- sau đó kiểm tra sau khi đọc @TrangThaiDon:
IF @TrangThaiDon NOT IN (N'Chờ trả hàng', N'Đã trả hàng')
    THROW 50136, N'Chỉ quy COD cho đơn đã ở trạng thái Chờ trả hàng/Đã trả hàng.', 1;

IF @LoaiLuot <> N'Giao trả tận nơi'
    THROW 50137, N'Chỉ quy COD cho lượt Giao trả tận nơi đã giao thành công.', 1;
```

(Mã `50148` để dành cho N1, `50149` cho N2; `50136`/`50137` hiện chưa được dùng.)

---

### 🟢 N4 — Thiếu ánh xạ mã lỗi mới trong middleware

`BE/middlewares/error.middleware.js` hiện có `50143` nhưng **không** có các mã mới đang được dùng:

`50043`, `50123`, `50124`, `50135`, `50142`, `50144`, `50145`, `50146`, `50147`, `50157`, `50260`, `50264`.

Do `handleControllerError` vẫn trả message gốc của SQL Server khi mã `>= 50000` không có trong map, người dùng vẫn thấy câu tiếng Việt từ `THROW`; tuy nhiên:

- thông điệp không được chuẩn hóa/thống nhất,
- mã `50143` trong map là mã “mồ côi” (không còn SP nào ném),
- các thông điệp động như `50157`/`50260` sẽ lộ chi tiết kỹ thuật thay vì câu thân thiện.

**Đề xuất:** bổ sung đủ mã mới, xóa/đổi `50143`, và thêm test kiểm tra map phủ toàn bộ `THROW` trong `database/*.sql`.

---

### 🟢 N5 — R9 còn phần dư: scalar function và ITVF song song

- `vw_DonGiatSay_TongHop` và `vw_DoiSoatCaLamViec` đã dùng `fn_TinhTienDonGiat_ITVF` (`03:62`, `03:139`).
- Nhưng `fn_TinhTongThanhToan` vẫn gọi `fn_TinhTongTienDichVu + fn_TinhTongPhiGiaoNhan` (`02:73-80`), trong khi ITVF tự tính lại công thức (`02:84-118`). `sp_QuyTienThuHoVaoCa` và seed vẫn dùng scalar function.

**Đề xuất:** cho scalar function gọi lại ITVF:

```sql
CREATE OR ALTER FUNCTION dbo.fn_TinhTongThanhToan (@MaDonGiat VARCHAR(20))
RETURNS DECIMAL(14, 0)
AS
BEGIN
    DECLARE @Tong DECIMAL(14, 0);
    SELECT @Tong = TongTienThanhToan
    FROM dbo.fn_TinhTienDonGiat_ITVF(@MaDonGiat);
    RETURN ISNULL(@Tong, 0);
END;
```

Sau đó có thể để `fn_TinhTongTienDichVu`/`fn_TinhTongPhiGiaoNhan` gọi ITVF hoặc giữ cho mục đích báo cáo, nhưng chỉ còn một công thức gốc.

---

### 🟢 N6 — Cập nhật trạng thái giao nhận thiếu kiểm tra phân công/transition

`sp_CapNhatTrangThaiGiaoNhan` (`05:838-886`):

- không kiểm tra `@MaNhanVienThucHien` có phải shipper được phân công (`YEUCAUGIAONHAN.MaNhanVien`) hay không,
- không kiểm tra transition hợp lệ (ví dụ `Chờ giao trả → Giao thành công` có được phép bỏ qua `Đang đi giao`?),
- nhận `@MaNhanVienShipper` từ body và có thể gán lại người giao.

Route backend cho cả 3 role gọi (`BE/routes/delivery.routes.js:23-27`), nên bất kỳ shipper nào cũng có thể cập nhật lượt của người khác nếu gọi API trực tiếp. Điều này ảnh hưởng đến độ tin cậy của xác nhận `Giao thành công` — cơ sở để quy COD (N3).

**Đề xuất:** thêm kiểm tra trong SP:

- nếu người thực hiện là `Nhân viên giao hàng` thì phải trùng `MaNhanVien` của yêu cầu (hoặc yêu cầu chưa gán),
- chỉ Chủ tiệm/quầy được phép gán lại shipper,
- validate transition theo bảng trạng thái.

---

### 🟢 N9 — Giới hạn thiết kế: không thể thêm giao nhận cho đơn đã thanh toán

Việc chặn `50144` là đúng cho rủi ro R2, nhưng cũng chặn kịch bản hợp lệ: khách thanh toán tiền dịch vụ tại quầy, sau đó muốn đặt giao tận nơi và trả 20.000đ phí ship riêng.

**Đề xuất:** ghi nhận đây là giới hạn của đồ án (đơn đã thanh toán thì lập đơn mới hoặc thu phí ship bằng phiếu thu riêng). Nếu muốn hỗ trợ, cần tách “phí giao nhận phát sinh sau thanh toán” thành khoản thu độc lập có audit, thay vì cộng vào tổng đơn đã thanh toán.

---

## 7. Phân tích đồng thời và khóa

| Cặp thao tác | Cơ chế hiện tại | Kết quả |
| --- | --- | --- |
| Thanh toán ↔ Chốt ca | Cùng khóa dòng `CALAMVIEC` bằng `UPDLOCK, HOLDLOCK` | ✅ Tuần tự hóa; thanh toán không lọt vào ca đã chốt |
| Chốt ca ↔ Chốt ca | Khóa dòng + kiểm tra `Đang mở ca` | ✅ Lần thứ hai nhận `50156` |
| Mở ca ↔ Mở ca | `UPDLOCK, HOLDLOCK` + trigger `50043` | ✅ Chỉ một ca mở toàn hệ thống |
| Đối soát ↔ Mở lại | `UPDLOCK, HOLDLOCK` ở cả hai + trigger chặn `Đã đối soát` | ✅ Bị chặn đúng mã `50153`/`50040` |
| Thanh toán ↔ Mở lại | Mở lại chỉ khi không có ca mở; thanh toán cần ca đang mở hôm nay | ✅ Không chồng lấn |
| Đối soát ↔ Đối soát | `UPDATE ... WHERE TrangThaiChotCa = N'Đã chốt ca'` + khóa dòng | ✅ Lần thứ hai `50153` |
| Quy COD ↔ Thanh toán/Chốt ca | Khóa `YEUCAUGIAONHAN → DONGIATSAY → CALAMVIEC` vs `CALAMVIEC → DONGIATSAY → YEUCAUGIAONHAN` | ⚠️ **N7:** nguy cơ deadlock do đảo thứ tự khóa |
| Quy COD ↔ Cập nhật khối lượng | Cùng cập nhật `YEUCAUGIAONHAN`/`DONGIATSAY` | ⚠️ Cũng nên chuẩn hóa thứ tự khóa `DONGIATSAY → YEUCAUGIAONHAN` |

**Kết luận:** các đường race quan trọng đã được xử lý; tồn dư chính là **thứ tự khóa chưa đồng nhất** (N7), có thể gây deadlock hiếm nhưng khó tái hiện.

---

## 8. Phân quyền và audit

### 8.1. Phân quyền

- **Route:** `shift.routes.js:16` chỉ cho `Chủ tiệm` + `Nhân viên tại quầy`; `reconcile`/`reopen` thêm `authorize('Chủ tiệm')` (`23-24`). `delivery.routes.js:28-32` cho quy COD bởi `Chủ tiệm` + quầy.
- **SP:** kiểm tra lại vai trò Chủ tiệm cho đối soát/mở lại; kiểm tra nhân viên trực ca cho thanh toán/chốt ca/quy COD.
- **DB role:** role quầy chỉ còn `SELECT` trên `CALAMVIEC`, `DONGIATSAY`, `CHITIETDONGIAT`, `YEUCAUGIAONHAN`; DML đã revoke (`06:28-29`, `06:37-41`). Quyền execute được cấp cho các SP nghiệp vụ (`06:49-64`), các SP quản trị bị deny (`06:66-78`).
- **Shipper:** chỉ `SELECT` view lịch giao nhận và `UPDATE` 3 cột trạng thái; bị deny quy COD (`06:82-94`).
- **Lưu ý đồ án:** backend vẫn dùng một login tin cậy chung (`BE/config/db.js`), nên 3 role CSDL chủ yếu mang tính minh họa/đúng yêu cầu môn học. Việc siết role vẫn có giá trị thể hiện đúng “phân quyền mức CSDL”.

### 8.2. Audit

- Mở ca, chốt ca, mở lại ca, đối soát, quy COD: ghi trực tiếp `NHATKYTHAOTAC`.
- Thanh toán: ghi qua trigger `trg_DonGiatSay_NhatKyThaoTac`.
- Chốt hộ: có cờ `[Chốt hộ ca của ...]`.
- Chênh lệch: lưu số sổ / thực nhận / chênh lệch / lý do.
- COD: lưu shipper, số tiền, phương thức, ca nhận tiền, đơn liên quan.
- **Tồn dư:** backfill escape hatch nay đã tường minh (`AllowSeedBackfill`), nhưng vẫn là một “cửa sau” nếu ai đó có quyền ghi `CALAMVIEC` và tự bật context. Với role quầy đã bị revoke DML, rủi ro chỉ còn ở Chủ tiệm (vốn có toàn quyền).

---

## 9. Kiểm thử

### 9.1. Đã có

| Kịch bản | Nơi kiểm thử | Kết quả mong đợi |
| --- | --- | --- |
| Mở trùng/mở lại ca đã chốt | `test_verification.sql:109-118` | `50151/50157/50260` |
| Đối soát ca đang mở | `test_verification.sql:120-129` | `50153` |
| Thanh toán bởi người không trực ca | `test_verification.sql:131-145` | `50133` |
| Chốt ca bởi người không trực ca | `test_verification.sql:147-157` | `50158` |
| Chốt ca lệch tiền không lý do | `test_verification.sql:159-168` | `50159` |
| Chốt ca hợp lệ rồi chốt đè | `test_verification.sql:170-182` | `50156` |
| Mở lại ca đã chốt | `test_verification.sql:184-187` | Về `Đang mở ca` |
| Đối soát ca đã chốt rồi chốt đè | `test_verification.sql:189-202` | `50156` |
| **R12:** gọi lại ca đang mở ngoài giờ | `test_verification.sql:204-205` | Idempotent, không `50262` |
| **C2:** thanh toán vào ca ngày cũ | `test_verification.sql:207-221` | `50132` |
| **R2:** thêm phí giao nhận sau thanh toán | `test_verification.sql:223-242` | `50144`, sổ ca không đổi |
| **R10:** hủy đơn đã thanh toán | `test_verification.sql:244-253` | `50124` |
| **R4:** quy COD vào ca | `test_verification.sql:293-345` | Đồng bộ COD sau cân, chặn `50145` khi chưa giao, quy 45.000đ vào ca, `SoTienThuHo = 0`, sổ ca tăng đúng |
| **R5:** 2 ca mở khác ngày | `test_verification.sql:255-265` | `50043` |
| **R6:** mở lại ca quá 7 ngày | `test_verification.sql:267-280` | `50264` |
| **R8:** sửa tiền ca đã đối soát khi không bật context | `test_verification.sql:282-291` | `50042` |
| E2E: null cash, thiếu lý do, chốt, chốt đè, mở lại, chốt lại, đối soát, chốt đè ca đối soát | `e2e_flow.test.js:412-472` | 400/200 đúng |
| E2E: R2 + R10 | `e2e_flow.test.js:234-254` | 400 đúng |
| E2E: COD flow | `e2e_flow.test.js:315-371` | 71.000đ được quy vào ca, `SoTienCanThuHo = 0`, đơn đã thanh toán |

### 9.2. Khoảng trống kiểm thử

1. **N1:** chưa có test “shipper đã giao COD → quầy thu tiền thường” phải bị chặn (hoặc phải quy COD).
2. **N2:** chưa có test hai lượt giao nhận cùng đơn đều mang COD.
3. **N7:** chưa có test chạy song song quy COD và thanh toán/chốt ca để phát hiện deadlock 1205.
4. **R3:** chưa có test chứng minh role quầy bị từ chối `INSERT/UPDATE` trực tiếp `CHITIETDONGIAT`/`YEUCAUGIAONHAN`.
5. **R9:** chưa có test so khớp kết quả scalar function và ITVF trên cùng bộ dữ liệu.
6. **Seed:** chưa có test tự động nạp lại seed trên CSDL sạch để xác nhận không còn lỗi `50132/50133/50144/50043`.
7. **Error mapping:** chưa có test đối chiếu mã `THROW` trong `database/*.sql` với `TSQL_ERROR_MESSAGES`.

**Đề xuất bổ sung:** ưu tiên test N1/N2/N7; thêm test seed idempotent; thêm test mapping lỗi.

---

## 10. Đánh giá tổng hợp theo tiêu chí

| Tiêu chí | v1 | v2 | v3 | Nhận xét |
| --- | --- | --- | --- | --- |
| Mô hình trạng thái | 8.0 | 9.5 | 9.5 | 3 trạng thái + mở lại có kiểm soát, giới hạn 7 ngày, trigger bảo vệ |
| Toàn vẹn dữ liệu | 8.0 | 9.0 | 9.5 | Singleton toàn cục ở tầng bảng; chặn hủy/xóa/sửa tiền sau chốt |
| Công thức tiền mặt | 7.0 | 8.5 | 9.0 | ITVF dùng chung cho view/chốt ca; còn N5 ở scalar function |
| Đồng thời / khóa | 4.0 | 9.0 | 9.0 | Đã khóa đủ chỗ; còn N7 đảo thứ tự khóa |
| Phân quyền | 6.0 | 8.5 | 9.5 | Đã revoke DML bảng tiền; role shipper bị deny quy COD |
| Audit | 7.0 | 8.5 | 9.0 | Đầy đủ thao tác ca + COD; backfill đã tường minh |
| UX luồng ca | 5.0 | 8.5 | 9.0 | Có khối COD chờ quy, khóa phí ship, cảnh báo ca cũ/ngoài giờ |
| Kiểm thử | 4.0 | 8.0 | 8.5 | Phủ R1–R12 gần đủ; còn N1/N2/N7 và seed idempotent |
| Dữ liệu mẫu | 6.0 | 7.0 | 9.0 | `DG0001` và `DG_TODAY_*` khớp ca/người trực; backfill tính lại số sổ |
| **Tổng quan** | **6.1** | **8.5** | **9.1** | Không còn 🔴; cần xử lý N1, N2, N7 |

---

## 11. Kết luận và ưu tiên

Chức năng Ca làm việc hiện đã **vượt qua toàn bộ 12 tồn đọng R1–R12** của bản v2 và 16 phát hiện của bản v1:

- Không thể chốt đè ca đã chốt/đã đối soát.
- Không thể thu tiền vào ca cũ hoặc ca của người khác.
- Không thể mở nhiều ca cùng lúc — kể cả gọi SQL trực tiếp.
- Tiền mặt theo sổ và số chốt dùng chung một nguồn tính.
- Có cơ chế mở lại ca trong 7 ngày và bắt buộc lý do chênh lệch.
- Phân quyền và audit được siết đáng kể.
- COD đã có vòng đời đầy đủ từ shipper đến két ca.

**Việc cần làm tiếp, theo thứ tự:**

1. **N1 (🟠)** — Chặn thu tiền tại quầy khi còn COD đã giao chưa quy; UI chuyển sang nút “Quy COD”. Đây là lỗi còn có thể làm sai két tiền mặt trong vận hành bình thường.
2. **N2 (🟠)** — Bảo đảm mỗi đơn chỉ một lượt đang giữ COD (filtered unique index + kiểm tra SP), tránh thu trùng.
3. **N7 (🟡)** — Chuẩn hóa thứ tự khóa `CALAMVIEC → DONGIATSAY → YEUCAUGIAONHAN` trong `sp_QuyTienThuHoVaoCa`.
4. **N3 (🟡)** — Validate trạng thái đơn/loại lượt trước khi quy COD.
5. **N4, N6, N5, N9 (🟢)** — Bổ sung map lỗi, kiểm tra phân công/transition giao nhận, hợp nhất công thức, ghi nhận giới hạn thiết kế.

Nếu chỉ được sửa một việc trước khi nộp, hãy sửa **N1**; nếu chuẩn bị demo COD, sửa thêm **N2** để tránh tình huống thu trùng tiền.

---

## 12. Phụ lục — Kịch bản kiểm thử đề xuất bổ sung

```sql
-- A. N1: shipper đã giao COD, quầy thu tiền thường phải bị chặn (hoặc phải quy COD)
BEGIN TRY
    EXEC dbo.sp_ThanhToanDonGiat
        @MaDonGiat = 'DG_COD_DELIVERED',
        @PhuongThucThanhToan = N'Tiền mặt',
        @MaCaLamViec = 'CLV_HOMNAY_C',
        @MaNhanVienThucHien = 'NV002',
        @TraDoNgay = 0;
    THROW 59040, N'LỖI: vẫn cho thu tiền tại quầy khi COD đã giao!', 1;
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() <> 50148 THROW;
END CATCH;

-- B. N2: tạo lượt giao nhận thứ hai có COD cho cùng đơn phải bị chặn
BEGIN TRY
    EXEC dbo.sp_TaoYeuCauGiaoNhan
        @MaYeuCauGiaoNhan = 'YC_TEST_COD_2',
        @MaDonGiat = 'DG_COD_1',       -- đã có lượt COD > 0
        @LoaiLuot = N'Giao trả tận nơi',
        @DiaChiLayGiao = N'Số 12 Lê Lợi, Phú Hội, TP. Huế',
        @SoDienThoaiNhan = '0905123456',
        @ThoiGianHen = '2026-12-05T18:00:00',
        @ThuHoTienDon = 1,
        @MaNhanVienThucHien = 'NV002';
    THROW 59041, N'LỖI: vẫn cho tạo lượt COD thứ hai cho cùng đơn!', 1;
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() <> 50149 THROW;
END CATCH;

-- C. N7: chạy song song 2 phiên (mô tả, cần chạy tay)
--   Phiên 1: EXEC dbo.sp_QuyTienThuHoVaoCa ...
--   Phiên 2: EXEC dbo.sp_ThanhToanDonGiat ... cùng đơn/ca
--   Kỳ vọng: không có lỗi 1205; một phiên chờ phiên kia hoàn tất.
```

---

*Báo cáo được lập từ rà soát mã nguồn tĩnh tại commit `4a3ca8b` (05/12/2026), chưa bao gồm kết quả chạy thực tế trên SQL Server. Số dòng tham chiếu theo trạng thái mã nguồn hiện tại; nếu mã nguồn thay đổi, cần cập nhật lại báo cáo.*
