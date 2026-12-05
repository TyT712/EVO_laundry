# Báo cáo đánh giá logic chức năng Ca làm việc (v4 — sau commit `8e4e279`)

**Dự án:** EVO Laundry — Hệ thống quản lý cửa hàng giặt sấy
**Phạm vi:** Luồng mở ca → thu tiền → quy tiền thu hộ COD → chốt ca → mở lại ca → đối soát ca làm việc
**Ngày lập:** 05/12/2026 (thay thế bản v3 đã commit trong `8e4e279`)
**Hình thức:** Rà soát mã nguồn tĩnh (database, backend, frontend, seed data, test); **chưa chạy thực tế trên SQL Server**
**Kết luận nhanh:** Commit `8e4e279` đã xử lý **toàn bộ N1–N7** — nhóm phát hiện tồn đọng của bản v3. Không còn lỗi mức 🔴/🟠. Chỉ còn **N9** là giới hạn thiết kế cần ghi nhận, cùng ba quan sát mức 🟢 về kiểm thử và vệ sinh mã (N10–N12). Điểm tổng hợp tăng từ **9.1/10 (v3)** lên **9.6/10**.

> Quy ước tham chiếu dòng: `01`–`07` = `database/01_create_database_and_tables.sql` … `database/07_seed_data.sql`; `BE` = `backend/src`; `FE` = `frontend/src`. Số dòng đã cập nhật theo trạng thái mã nguồn tại `8e4e279`.

---

## 1. Tóm tắt điều hành

### 1.1. Kết quả xử lý N1–N7

| Mã | Nội dung v3 | Trạng thái v4 | Bằng chứng chính |
| --- | --- | --- | --- |
| N1 | Thu tiền tại quầy “đi tắt” luồng quy COD, làm khoản shipper đang giữ biến mất khỏi sổ ca | ✅ Đã sửa | `05:289-297` chặn bằng `50148` khi có lượt `Giao thành công` + `SoTienThuHo > 0`; UI thay form thu tiền bằng khối “Đơn đã được Shipper thu hộ COD — Cần quy vào ca” (`FE/pages/pos/PosOrdersPage.jsx:1409-1457`) |
| N2 | Nhiều lượt giao nhận cùng đơn đều mang toàn bộ số COD → thu trùng | ✅ Đã sửa (hai lớp) | Filtered unique index `UX_YEUCAUGIAONHAN_MotLuotCOD` (`01:382-386`); chặn `50149` trong `05:383-390`; UI tự tắt checkbox COD khi đơn đã có lượt giữ tiền (`FE/pages/pos/PosOrdersPage.jsx:1682-1705`) |
| N3 | Quy COD ép đơn sang `Đã trả hàng` mà không kiểm tra trạng thái đơn/loại lượt | ✅ Đã sửa | `05:1018-1020` (`50136` — chỉ `Chờ trả hàng`/`Đã trả hàng`); `05:1036-1038` (`50137` — chỉ `Giao trả tận nơi`); sau guard mới ép `Đã trả hàng` (`05:1051-1058`) |
| N4 | `error.middleware.js` thiếu mã lỗi mới, còn mã mồ côi `50143` | ✅ Đã sửa phần chính | Map bổ sung `50043`, `50123`, `50124`, `50135`–`50139`, `50142`, `50144`–`50149`, `50264`; đã xóa `50143`; còn `50157`/`50260` dùng thông điệp động (xem N11) |
| N5 | `fn_TinhTongThanhToan` scalar cài đặt song song với ITVF | ✅ Đã sửa | Ba scalar function `02:72-112` nay đều đọc từ `fn_TinhTienDonGiat_ITVF`; chỉ còn một công thức gốc (`02:35-69`) |
| N6 | Cập nhật trạng thái giao nhận không kiểm tra phân công/transition | ✅ Đã sửa | `05:880-922`: khóa dòng, kiểm tra nhân viên active (`50155`), shipper chỉ sửa lượt của mình (`50138`), chặn transition sai (`50139`), tự gán shipper nếu lượt chưa có |
| N7 | Đảo thứ tự khóa giữa quy COD và thanh toán/chốt ca → nguy cơ deadlock | ✅ Đã sửa | `sp_ThanhToanDonGiat` và `sp_QuyTienThuHoVaoCa` cùng theo thứ tự `CALAMVIEC → DONGIATSAY → YEUCAUGIAONHAN` (`05:245-297`, `05:970-1034`); `sp_CapNhatKhoiLuongSauGiat` khóa `DONGIATSAY` trước (`05:124-148`) |
| N9 | Chặn thêm giao nhận sau thanh toán cũng chặn kịch bản trả phí ship riêng | 🟢 Giữ nguyên có chủ đích | `05:379-381` (`50144`); cần ghi nhận là giới hạn thiết kế của đồ án |

### 1.2. Còn lại

| Ưu tiên | Mã | Mức | Nội dung ngắn |
| --- | --- | --- | --- |
| 1 | N9 | 🟢 Thấp | Giới hạn thiết kế: đơn đã thanh toán không thể phát sinh phí giao nhận mới |
| 2 | N10 | 🟢 Thấp | Khoảng trống kiểm thử: `50137` chưa được chạy thật, N7 chưa có test song song, `50138` chưa có trong E2E |
| 3 | N11 | 🟢 Thấp | `50157`/`50260` dùng thông điệp động nên không nằm trong bảng map; key `50000` là mã dự phòng không dùng |
| 4 | N12 | 🟢 Thấp | `sp_QuyTienThuHoVaoCa` đọc `YEUCAUGIAONHAN` không khóa để lấy `MaDonGiat` trước khi khóa ca; nên gộp vào lần đọc có khóa |

**Ưu tiên xử lý:** không còn việc bắt buộc. Nếu có thời gian trước khi nộp/demo: bổ sung test N10, ghi chú N9 vào báo cáo, dọn N11/N12.

---

## 2. Phạm vi và tệp đã rà soát

| Lớp | Tệp | Nội dung liên quan |
| --- | --- | --- |
| CSDL — bảng | `01` | `CA`, `CALAMVIEC`, `DONGIATSAY`, `YEUCAUGIAONHAN`, CHECK/FK, filtered index ca mở, filtered unique index COD |
| CSDL — hàm | `02` | `fn_TinhTienDonGiat_ITVF` (nguồn duy nhất), ba scalar function đọc lại ITVF, hàm cảnh báo tồn kho/quá hạn |
| CSDL — view | `03` | `vw_DoiSoatCaLamViec`, `vw_DonGiatSay_TongHop`, `vw_LichGiaoNhanShipper`, `vw_BaoCaoTaiChinhTheoNgay` |
| CSDL — trigger | `04` | `trg_CaLamViec_BaoVeTrangThai`, `trg_DonGiatSay_NhatKyThaoTac` |
| CSDL — procedure | `05` | `sp_MoCaLamViec`, `sp_ThanhToanDonGiat`, `sp_TaoYeuCauGiaoNhan`, `sp_ChotVaBanGiaoCa`, `sp_DoiSoatCaChuTiem`, `sp_MoLaiCaChuTiem`, `sp_CapNhatTrangThaiGiaoNhan`, `sp_QuyTienThuHoVaoCa`, `sp_ChuyenTrangThaiDon`, `sp_CapNhatKhoiLuongSauGiat` |
| CSDL — phân quyền | `06` | Grant/Deny/Revoke theo 3 role |
| Dữ liệu mẫu | `07` | Ca hôm nay, `DG0001`, `DG_TODAY_*`, backfill `SoTienTheoSo`/`SoTienThucNhan` |
| Kiểm thử CSDL | `test_verification.sql` | Mở ca, thanh toán sai ca/ngày, chốt ca, mở lại, đối soát, R2/R5/R6/R8/R10/R12 và N1/N2/N3/N5/N6 |
| Backend — ca | `BE/controllers/shift.controller.js` | Mở/chốt/đối soát/mở lại, danh sách, ca hiện tại |
| Backend — đơn | `BE/controllers/order.controller.js` | `payOrder` (N1), tạo đơn kèm giao nhận |
| Backend — giao nhận | `BE/controllers/delivery.controller.js` | `pendingCod`, `settleDeliveryCod`, cập nhật trạng thái |
| Backend — route | `BE/routes/shift.routes.js`, `BE/routes/delivery.routes.js` | RBAC route |
| Backend — lỗi | `BE/middlewares/error.middleware.js` | Ánh xạ mã `THROW` sang HTTP 400 |
| Backend — test | `BE/tests/e2e_flow.test.js` | E2E ca, COD, N1/N2/N3 |
| Frontend — POS ca | `FE/pages/pos/PosShiftsPage.jsx` | Mở ca, chốt ca, quy COD, chênh lệch |
| Frontend — POS đơn | `FE/pages/pos/PosOrdersPage.jsx` | Thu tiền, chặn COD trùng, quy COD, khóa phí ship |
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

- **Duy nhất một ca `Đang mở ca` trên toàn hệ thống**, thực thi bởi cả `sp_MoCaLamViec` và trigger `50043` (`04:182-193`).
- `Đã đối soát` là trạng thái cuối; trigger chặn đổi ngược và chặn sửa tiền (`04:199-241`).
- Chỉ ca `Đang mở ca` **của hôm nay** mới nhận thanh toán/quy COD.
- Người ghi nhận tiền phải là **nhân viên trực ca** hoặc **Chủ tiệm đang làm việc**.
- Đơn đã thanh toán: không được hủy (`50124`), không được phát sinh thêm phí giao nhận (`50144`), không được sửa khối lượng (`50111`).
- **Mỗi đơn tối đa một lượt giao nhận đang giữ COD** (`UX_YEUCAUGIAONHAN_MotLuotCOD`).
- **Không thu tiền tại quầy khi shipper đã giao thành công và còn giữ COD** (`50148`).
- COD chỉ được quy vào ca khi: lượt là `Giao trả tận nơi`, đã `Giao thành công`, đơn ở `Chờ trả hàng`/`Đã trả hàng`, và số tiền khớp tổng thanh toán hiện tại.

### 3.2. Chi tiết từng bước

#### Bước 1 — Mở ca

- Endpoint: `POST /api/shifts/open` (`BE/routes/shift.routes.js:21`).
- Controller: `BE/controllers/shift.controller.js:162-191`.
- Procedure: `sp_MoCaLamViec` (`05:613-723`).

Xử lý hiện tại:

1. Validate `MaCa` tồn tại trong `CA` (`05:632`, mã `50154`).
2. Validate nhân viên đang làm việc (`05:638`, mã `50155`).
3. **R12:** khóa và tìm ca đang mở trước (`05:649-676`):
   - Có ca mở nhưng khác ngày hoặc khác ca → `50157`.
   - Cùng ngày/cùng ca nhưng `@MaCaLamViec` đầu vào không khớp → `50261`.
   - Cùng ngày/cùng ca nhưng khác nhân viên → `50260` kèm tên người trực.
   - Cùng ngày/cùng ca/cùng nhân viên → trả lại ca đó (idempotent), kể cả ngoài khung giờ.
4. Nếu ca hôm nay của `MaCa` đã chốt trước đó → `50151` (`05:685`).
5. Kiểm tra khung giờ sau cùng; nếu ngoài giờ và chưa xác nhận → `50262` (`05:690`).
6. Sinh mã `CLV<yyMMdd>_<mã ca bỏ tiền tố CA_>`, `INSERT` với `SoTienTheoSo = 0`, `TrangThaiChotCa = N'Đang mở ca'`.
7. Ghi `NHATKYTHAOTAC`.

Trigger `trg_CaLamViec_BaoVeTrangThai` là chốt chặn cuối: nếu bất kỳ đường ghi nào tạo ca mở thứ hai (kể cả 2 ngày khác nhau), trigger rollback và ném `50043` (`04:182-193`).

#### Bước 2 — Thu tiền tại quầy và gắn ca

- Endpoint: `POST /api/orders/:maDonGiat/pay`.
- Controller: `BE/controllers/order.controller.js` (`payOrder:490-521`, `MaNhanVienThucHien` lấy từ JWT tại `510`).
- Procedure: `sp_ThanhToanDonGiat` (`05:230-327`).

Xử lý hiện tại:

1. **N7:** khóa ca trước tiên bằng `UPDLOCK, HOLDLOCK`, kiểm tra ca tồn tại + `Đang mở ca` + `NgayLamViec = hôm nay` (`05:245-257`, mã `50132`).
2. Kiểm tra người thu là nhân viên trực ca hoặc Chủ tiệm (`05:259-267`, mã `50133`).
3. Khóa đơn (`05:269-272`); chặn thu lần hai (`50130`), đơn hủy (`50134`), còn dòng `SoLuong <= 0` (`50131`) — `05:274-287`.
4. **N1:** chặn thu tại quầy nếu tồn tại lượt `Giao thành công` + `SoTienThuHo > 0` (`05:289-297`, mã `50148`).
5. Cập nhật đơn: phương thức, thời điểm, `MaCaLamViec`, tùy chọn trả đồ ngay (`05:299-306`).
6. Đưa `SoTienThuHo = 0` cho các lượt giao **chưa** `Giao thành công` (`05:308-315`) — chống shipper thu lần hai sau khi khách đã trả tại quầy.
7. Ghi nhật ký thanh toán qua trigger `trg_DonGiatSay_NhatKyThaoTac`.

> Sau N1, nhánh “thu tại quầy” và nhánh “quy COD” loại trừ nhau: nếu shipper đã giao và đang giữ tiền thì quầy buộc phải dùng `sp_QuyTienThuHoVaoCa`.

#### Bước 3 — Quy tiền thu hộ COD vào ca

- Endpoint: `POST /api/deliveries/:maYeuCau/settle-cod` (`BE/routes/delivery.routes.js:28-32`).
- Controller: `settleDeliveryCod` (`BE/controllers/delivery.controller.js:145-175`, `MaNhanVienThucHien` lấy từ JWT tại `165`).
- Procedure: `sp_QuyTienThuHoVaoCa` (`05:953-1108`).

Xử lý hiện tại:

1. Validate phương thức `Tiền mặt`/`Chuyển khoản` (`50135`, `05:967-968`).
2. **N7:** khóa ca **trước** (`05:970-977`), yêu cầu ca đang mở hôm nay (`50132`) và người thực hiện là nhân viên trực ca/Chủ tiệm (`50133`) — `05:979-992`.
3. Lấy `MaDonGiat` của yêu cầu giao nhận (`05:1000-1005`, `50141` nếu không tồn tại).
4. Khóa đơn (`05:1007-1010`); chặn đơn đã thanh toán (`50130`), đơn hủy (`50134`), còn dòng chưa cân (`50131`) — `05:1012-1026`.
5. **N3:** chặn nếu đơn không ở `Chờ trả hàng`/`Đã trả hàng` (`50136`, `05:1018-1020`).
6. Khóa yêu cầu giao nhận (`05:1028-1034`); **N3:** chặn nếu không phải `Giao trả tận nơi` (`50137`, `05:1036-1038`); chặn nếu chưa `Giao thành công` (`50145`) hoặc không còn tiền thu hộ (`50146`).
7. So khớp `SoTienThuHo` với `fn_TinhTongThanhToan` hiện tại (`50147`, `05:1046-1048`).
8. Gắn đơn vào ca, đặt `Đã thanh toán`, `Đã trả hàng`, `ThoiDiemTraDo` (`05:1050-1058`).
9. Đưa `SoTienThuHo` của lượt hiện tại và mọi lượt khác cùng đơn về 0 (`05:1060-1083`).
10. Ghi `NHATKYTHAOTAC` với shipper, số tiền, phương thức, ca (`05:1085-1097`).

> Việc ép `TrangThaiDon = N'Đã trả hàng'` ở bước 8 là **có chủ đích** sau khi guard `50136` đã bảo đảm đơn đang `Chờ trả hàng` hoặc đã `Đã trả hàng`; quy COD nghĩa là khách đã nhận đồ và trả tiền, nên đơn phải khép về `Đã trả hàng`.

#### Bước 4 — Xem đối soát tạm

- View: `vw_DoiSoatCaLamViec` (`03:106-143`), tính tiền qua `fn_TinhTienDonGiat_ITVF` (`03:62`, `03:139`).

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
- Procedure: `sp_ChotVaBanGiaoCa` (`05:428-513`).

Xử lý hiện tại:

1. Khóa ca `UPDLOCK, HOLDLOCK` (`05:446`), kiểm tra tồn tại (`50150`) và đang `Đang mở ca` (`50156`) — `05:449-453`.
2. Chỉ nhân viên trực ca hoặc Chủ tiệm được chốt (`50158`, `05:455-463`); Chủ tiệm chốt hộ được ghi cờ trong nhật ký.
3. Tính lại tiền mặt theo sổ **từ chính view**.
4. Nếu thực nhận khác sổ mà không có lý do → `50159` (`05:465-472`).
5. Ghi `SoTienTheoSo`, `SoTienThucNhan`, `ThoiGianBanGiao`, chuyển `Đã chốt ca`.
6. Ghi nhật ký kèm số sổ / thực nhận / chênh lệch / lý do / cờ chốt hộ.

#### Bước 6 — Chủ tiệm đối soát

- Endpoint: `POST /api/shifts/:maCaLamViec/reconcile` (`shift.routes.js:23`).
- Procedure: `sp_DoiSoatCaChuTiem` (`05:725-781`).

Xử lý:

1. Chỉ `Chủ tiệm` đang làm việc (`50152`, `05:743`).
2. **R7:** khóa dòng ca bằng `UPDLOCK, HOLDLOCK` (`05:745-748`).
3. Chỉ đối soát ca `Đã chốt ca` (`50153`, `05:751-755`), chuyển `Đã đối soát`, ghi nhật ký.

#### Bước 7 — Chủ tiệm mở lại ca đã chốt

- Endpoint: `POST /api/shifts/:maCaLamViec/reopen` (`shift.routes.js:24`).
- Procedure: `sp_MoLaiCaChuTiem` (`05:783-863`).

Xử lý:

1. Chỉ Chủ tiệm đang làm việc (`50152`, `05:802`), bắt buộc lý do (`50263`, `05:806`).
2. Khóa dòng (`05:813`), chỉ cho mở lại ca `Đã chốt ca` (`50153`, `05:820`).
3. **R6:** chặn mở lại ca đã chốt quá 7 ngày (`50264`, `05:824`).
4. Chặn nếu đang có ca khác mở (`50157`, `05:827`).
5. Bật `SESSION_CONTEXT('AllowReopenShift') = 1`, đưa ca về `Đang mở ca`, xóa `SoTienThucNhan`/`ThoiGianBanGiao`, ghi nhật ký, tắt context.

#### Bước 8 — Cập nhật trạng thái giao nhận (N6)

- Endpoint: `PATCH /api/deliveries/:maYeuCau/status`.
- Procedure: `sp_CapNhatTrangThaiGiaoNhan` (`05:865-948`).

Xử lý:

1. Khóa yêu cầu giao nhận (`05:880-889`, `50141` nếu không tồn tại).
2. Kiểm tra nhân viên thực hiện còn làm việc (`50155`, `05:893-899`).
3. Nếu là shipper: chỉ được sửa lượt của mình hoặc lượt chưa gán; không được gán cho shipper khác (`50138`, `05:901-910`). Lượt chưa gán thì tự gán cho chính shipper.
4. Chặn chuyển ngược từ `Giao thành công` (`50139`, `05:912-914`).
5. Chặn transition sai loại lượt: `Lấy đồ tận nơi` không được mang trạng thái giao trả và ngược lại (`50139`, `05:916-922`).
6. Cập nhật trạng thái + ghi nhật ký (`05:924-937`).

#### Bước 9 — Giao diện

- POS `PosShiftsPage.jsx`:
  - Hiển thị “Hôm nay” theo giờ máy chủ; tự chọn ca theo giờ thực (`getRealtimeShift`).
  - Bắt xác nhận khi mở ngoài khung giờ (`96-108`).
  - Chặn mở ca mới khi còn ca mở (`101-104`).
  - Chốt ca: bắt nhập số thực nhận, bắt lý do khi lệch (`128-205`).
  - Khối “Tiền thu hộ COD Shipper chờ quy vào ca”, chọn Tiền mặt/Chuyển khoản, cảnh báo nếu ca quá ngày (`166-189`, `479-545`).
- POS `PosOrdersPage.jsx`:
  - **N1:** khi đơn có lượt `Giao thành công` + `SoTienCanThuHo > 0`, form thu tiền được thay bằng khối cảnh báo + nút quy COD (`1409-1457`); form thu tiền thường nằm ở `1458-1561`.
  - **N2:** checkbox COD bị tắt khi đơn đã có lượt giữ COD hoặc đã thanh toán (`1682-1705`).
  - Khóa tạo phí ship khi đơn đã thanh toán/hủy (`1591-1593`).
  - Nút quy COD cho từng lượt đã `Giao thành công` (`1756-1784`).
- Owner `OwnerShiftsPage.jsx`: lọc trạng thái/tháng, thống kê, mở lại ca, xác nhận đối soát.
- `AppLayout.jsx`: cảnh báo ca cũ chưa chốt / mở khác khung giờ.

---

## 4. Đối chiếu các phát hiện của những bản trước

### 4.1. R1–R12 (bản v2)

| Mã | Nội dung v2 | Trạng thái v4 | Bằng chứng |
| --- | --- | --- | --- |
| R1 | Seed `DG0001` thanh toán vào ca đã chốt / sai người trực | ✅ Đã sửa | `07:1963-1981` INSERT trực tiếp đã thanh toán `NV003`/`CLV_HOMNAY_S`; `07:11923-11951` tính lại `SoTienTheoSo`/`SoTienThucNhan` cho ca hôm nay |
| R2 | Thêm phí giao nhận sau khi đơn đã thanh toán | ✅ Đã sửa | `05:379-381` (`50144`); UI khóa `FE/pages/pos/PosOrdersPage.jsx:1591-1593`; test `test_verification.sql:223-242`, `e2e_flow.test.js:234-254` |
| R3 | Role quầy sửa trực tiếp `CHITIETDONGIAT`, `YEUCAUGIAONHAN` | ✅ Đã sửa | `06:28-29` chỉ còn `SELECT`; `06:39-40` revoke DML; grant execute các SP tương ứng `06:49-58` |
| R4 | COD chưa có luồng quy vào ca | ✅ Đã sửa trọn vẹn | `05:953-1108`; `BE/controllers/delivery.controller.js:145-175`; `BE/routes/delivery.routes.js:28-32`; `FE/pages/pos/PosShiftsPage.jsx:479-545`; E2E `e2e_flow.test.js:315-404` |
| R5 | Unique index chỉ chặn 1 ca mở mỗi ngày | ✅ Đã sửa | Trigger `04:182-193` chặn toàn hệ thống (`50043`); test `test_verification.sql:255-265` |
| R6 | Mở lại ca lịch sử bất kỳ ngày nào | ✅ Đã sửa | `05:824` giới hạn 7 ngày (`50264`); test `test_verification.sql:267-280` |
| R7 | Đối soát không khóa dòng | ✅ Đã sửa | `05:745-748` `UPDLOCK, HOLDLOCK` |
| R8 | Backfill sửa tiền ca đã đối soát khi thiếu `SESSION_CONTEXT` | ✅ Đã sửa | `04:226-241` bắt buộc `AllowSeedBackfill = 1`; seed bật/tắt tường minh `07:11812`, `07:11829`, `07:11923`, `07:11951`; test `test_verification.sql:282-291` |
| R9 | View và hàm tính tiền cài đặt song song | ✅ Đã sửa trọn vẹn | ITVF là nguồn duy nhất (`02:35-69`); cả ba scalar function đọc lại ITVF (`02:72-112`) |
| R10 | Hủy đơn đã thanh toán vẫn tính doanh thu ca | ✅ Đã sửa | `05:197-199` chặn `50124`; `03:142` loại `Đã hủy`; `05:375-377` chặn tạo giao nhận cho đơn hủy (`50142`); test `test_verification.sql:244-253`, `e2e_flow.test.js:248-253` |
| R11 | `/shifts/current` trả mảng, UI lấy `[0]` | 🟢 Chấp nhận có chủ đích | `BE/controllers/shift.controller.js:131-160` dùng `SELECT TOP (1)` nhưng vẫn trả mảng 0/1 phần tử để tương thích client |
| R12 | Kiểm tra ngoài khung giờ trước kiểm tra ca đang mở | ✅ Đã sửa | `05:649-690` kiểm tra ca mở trước; test `test_verification.sql:204-205` |

**Tổng kết:** **12/12 mục đã xử lý trọn vẹn**; R11 được giữ có chủ đích và đã được làm rõ bằng `TOP (1)`.

### 4.2. 16 phát hiện của bản v1

| Nhóm | Kết quả v4 |
| --- | --- |
| C1, C2, C3 (nghiêm trọng) | ✅ Đã sửa: chốt ca kiểm tra trạng thái + khóa; thanh toán kiểm tra ngày/người; 1 ca mở toàn hệ thống |
| H1–H4 (cao) | ✅ Đã sửa: bỏ ô ngày vô dụng; ràng buộc người chốt; một nguồn tính tiền mặt; khóa chống race |
| M1–M5 (trung bình) | ✅ Đã sửa: mở lại ca + bắt lý do; revoke DML; kiểm tra khung giờ; thông báo người trực; test chốt ca |
| L1–L4 (thấp) | ✅ Đã sửa/giảm thiểu: validate `soTienThucNhan`; `FORMAT` dùng `vi-VN`; thống kê theo tháng; kiểm tra `@MaCaLamViec` đầu vào |

**Tổng kết v1:** 16/16 phát hiện đã được xử lý.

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
5. **Một nguồn tính tiền mặt duy nhất.**
   `fn_TinhTienDonGiat_ITVF` được view, SP chốt ca và cả ba scalar function dùng chung — hết nguy cơ phân kỳ công thức.
6. **COD có vòng đời khép kín, chống thất lạc tiền.**
   Shipper xác nhận giao → POS thấy danh sách chờ quy → quy vào ca → đơn đã thanh toán + `SoTienThuHo = 0` + audit. Quầy không thể “đi tắt” (N1), mỗi đơn chỉ một điểm thu COD (N2).
7. **Chống phát sinh tiền sau khi đã thu.**
   `50144`, `50124`, `50111`, khóa UI phí ship, view loại đơn hủy.
8. **Transaction + `XACT_ABORT ON` nhất quán.**
   Mọi SP thay đổi dữ liệu đều bọc `BEGIN TRANSACTION` / `COMMIT` / `ROLLBACK`.
9. **Khóa chống race condition, thứ tự khóa thống nhất.**
   Thanh toán, chốt ca, đối soát, quy COD, mở lại, cập nhật khối lượng đều khóa dòng liên quan bằng `UPDLOCK, HOLDLOCK`; ba bảng tiền theo đúng thứ tự `CALAMVIEC → DONGIATSAY → YEUCAUGIAONHAN`.
10. **Phân quyền hai lớp.**
    Route chặn role; SP kiểm tra lại vai trò; DB role quầy đã bị thu hồi DML các bảng tiền; shipper chỉ sửa lượt được giao.
11. **Audit đầy đủ.**
    Mở ca / chốt ca / mở lại / đối soát / quy COD / cập nhật giao nhận ghi trực tiếp `NHATKYTHAOTAC`; thanh toán ghi qua trigger; chốt hộ và COD đều có chi tiết.
12. **Kiểm thử đã phủ toàn bộ luồng chính và hầu hết nhánh lỗi mới.**
    Có test SQL cho R2/R5/R6/R8/R10/R12 và N1/N2/N3/N5/N6; E2E cho R2/R4/R10, N1/N2 và toàn bộ vòng đời ca.

---

## 6. Phát hiện còn lại

### 6.1. Bảng tổng hợp

| Mã | Mức | Nội dung | Tệp / dòng |
| --- | --- | --- | --- |
| N9 | 🟢 Thấp | Chặn thêm giao nhận sau thanh toán cũng chặn kịch bản khách trả phí ship riêng; cần ghi nhận là giới hạn thiết kế | `05:379-381` |
| N10 | 🟢 Thấp | `50137` mới chỉ được mô tả trong comment, chưa chạy thật; N7 chưa có test song song; `50138` chưa có trong E2E | `test_verification.sql:396-397`, `test_verification.sql:418`, `e2e_flow.test.js:315-404` |
| N11 | 🟢 Thấp | `50157`/`50260` dùng thông điệp động nên không nằm trong bảng map; key `50000` là mã dự phòng không dùng | `05:662`, `05:676`; `BE/middlewares/error.middleware.js:1-79` |
| N12 | 🟢 Thấp | Đọc `YEUCAUGIAONHAN` không khóa để lấy `MaDonGiat` trước khi khóa ca, phá vỡ nhẹ thứ tự khóa chuẩn | `05:1000-1005` |

---

### 🟢 N9 — Giới hạn thiết kế: không thể thêm giao nhận cho đơn đã thanh toán

Việc chặn `50144` (`05:379-381`) là đúng cho rủi ro R2, nhưng cũng chặn kịch bản hợp lệ: khách thanh toán tiền dịch vụ tại quầy, sau đó muốn đặt giao tận nơi và trả 20.000đ phí ship riêng.

**Khuyến nghị:** ghi nhận đây là giới hạn của đồ án (đơn đã thanh toán thì lập đơn mới hoặc thu phí ship bằng phiếu thu riêng). Nếu muốn hỗ trợ, cần tách “phí giao nhận phát sinh sau thanh toán” thành khoản thu độc lập có audit, thay vì cộng vào tổng đơn đã thanh toán. Không cần sửa mã trước khi nộp.

---

### 🟢 N10 — Ba khoảng trống kiểm thử nhỏ

1. **`50137` chưa được chạy thật.** `test_verification.sql:396-397` có comment “Lượt Lấy đồ tận nơi không thể quy COD -> 50137” nhưng đoạn mã ngay sau đó lại chuyển đơn sang `Chờ trả hàng` và quy COD thành công trên lượt `Giao trả tận nơi`; không có `BEGIN TRY/CATCH` nào bắt `50137`. Nên thêm một lượt `Lấy đồ tận nơi` đã `Giao thành công` (hoặc dựng dữ liệu test) rồi xác nhận nhận đúng `50137`.
2. **N7 chưa có test song song.** `test_verification.sql:418` in “PASS … N7” nhưng không có hai phiên chạy đồng thời. Thứ tự khóa đã được chuẩn hóa tĩnh; muốn chứng minh hết deadlock cần một harness 2 kết nối (xem Mục 12).
3. **`50138` chưa có trong E2E.** Đã có test SQL (`test_verification.sql:345-354`) nhưng E2E chỉ kiểm tra N1/N2/N3. Nếu demo bằng API, nên thêm một bước shipper khác cố cập nhật lượt không thuộc mình.

**Khuyến nghị:** bổ sung ba test trên nếu còn thời gian; đây là cải thiện độ tin cậy, không phải lỗi nghiệp vụ.

---

### 🟢 N11 — Hai mã lỗi động chưa vào bảng map

`TSQL_ERROR_MESSAGES` đã phủ gần đủ các mã `THROW` và đã xóa `50143`. Còn:

- `50157` và `50260` được ném với **biến thông điệp** (`@MsgCaMo`, `@MsgKhacNV` — `05:662`, `05:676`) nên không thể đưa vào map tĩnh; middleware sẽ trả nguyên văn thông điệp SQL Server. Nội dung vẫn là tiếng Việt và có ngữ cảnh (tên ca/người trực), nên chấp nhận được.
- Key `50000` trong map không tương ứng mã `THROW` nào; chỉ là giá trị dự phòng vô hại.

**Khuyến nghị:** giữ nguyên; nếu muốn sạch tuyệt đối, thêm comment giải thích `50157`/`50260` là thông điệp động và xóa key `50000`.

---

### 🟢 N12 — Một lần đọc `YEUCAUGIAONHAN` không khóa trước khi khóa ca

Trong `sp_QuyTienThuHoVaoCa`, `05:1000-1005` đọc `MaDonGiat` từ `YEUCAUGIAONHAN` **không kèm hint khóa**, trước khi khóa `CALAMVIEC` (`05:976`). Sau đó SP khóa lại yêu cầu giao nhận ở `05:1028-1034` và đọc đầy đủ `LoaiLuot`/`TrangThaiGiaoNhan`/`SoTienThuHo`, nên **không có lỗi logic**: mọi điều kiện nghiệp vụ vẫn được kiểm tra trên bản ghi đã khóa.

Tuy vậy, về mặt thứ tự khóa, đây là một lần chạm `YEUCAUGIAONHAN` trước `CALAMVIEC` — trái với quy ước chung. Rủi ro thực tế gần như bằng 0 vì đây là `SELECT` ngắn dưới READ COMMITTED (khóa chia sẻ được nhả ngay), nhưng để tuyệt đối nhất quán có thể:

- chuyển lần đọc `MaDonGiat` xuống sau khi đã khóa ca, hoặc
- gộp vào lần đọc có khóa ở `05:1028-1034` (đọc `MaDonGiat` cùng lúc).

**Khuyến nghị:** tùy chọn, chỉ nên làm nếu có dịp sửa SP này.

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
| Quy COD ↔ Thanh toán/Chốt ca | Cùng thứ tự `CALAMVIEC → DONGIATSAY → YEUCAUGIAONHAN` | ✅ **N7 đã xử lý**; không còn chu trình khóa giữa hai luồng |
| Quy COD ↔ Cập nhật khối lượng | `DONGIATSAY → YEUCAUGIAONHAN` ở cả hai | ✅ Thứ tự nhất quán |
| Thanh toán ↔ Tạo giao nhận | Thanh toán khóa `CALAMVIEC → DONGIATSAY → YEUCAUGIAONHAN`; tạo giao nhận khóa `DONGIATSAY → YEUCAUGIAONHAN` | ✅ Không đảo chiều; tạo giao nhận chờ thanh toán nhả `DONGIATSAY` |
| Quy COD ↔ Cập nhật trạng thái giao nhận | Cập nhật trạng thái chỉ khóa `YEUCAUGIAONHAN`; quy COD khóa `YEUCAUGIAONHAN` cuối cùng | ✅ Không tạo chu trình; thao tác ngắn |
| N1 (thu quầy) ↔ Quy COD | Hai nhánh loại trừ nhau bằng `50148` + `50145` | ✅ Không thể ghi nhận tiền hai lần cho cùng đơn |

**Kết luận:** các đường race quan trọng đã được xử lý; thứ tự khóa ba bảng tiền đã đồng nhất. Tồn dư chỉ còn N12 (một lần đọc không khóa, không tạo chu trình thực tế).

---

## 8. Phân quyền và audit

### 8.1. Phân quyền

- **Route:** `shift.routes.js:16` chỉ cho `Chủ tiệm` + `Nhân viên tại quầy`; `reconcile`/`reopen` thêm `authorize('Chủ tiệm')` (`23-24`). `delivery.routes.js:28-32` cho quy COD bởi `Chủ tiệm` + quầy.
- **SP:** kiểm tra lại vai trò Chủ tiệm cho đối soát/mở lại; kiểm tra nhân viên trực ca cho thanh toán/chốt ca/quy COD; kiểm tra shipper được phân công khi cập nhật giao nhận (`50138`).
- **DB role:** role quầy chỉ còn `SELECT` trên `CALAMVIEC`, `DONGIATSAY`, `CHITIETDONGIAT`, `YEUCAUGIAONHAN`; DML đã revoke (`06:28-29`, `06:37-41`). Quyền execute được cấp cho các SP nghiệp vụ (`06:49-64`), các SP quản trị bị deny (`06:66-78`).
- **Shipper:** chỉ `SELECT` view lịch giao nhận và `UPDATE` 3 cột trạng thái; bị deny quy COD (`06:82-94`).
- **Backend:** `MaNhanVienThucHien` luôn lấy từ JWT (`BE/controllers/delivery.controller.js:165`, `BE/controllers/order.controller.js:510`), không nhận từ body — shipper không thể giả danh người thu tiền.
- **Lưu ý đồ án:** backend vẫn dùng một login tin cậy chung (`BE/config/db.js`), nên 3 role CSDL chủ yếu mang tính minh họa/đúng yêu cầu môn học. Việc siết role vẫn có giá trị thể hiện đúng “phân quyền mức CSDL”.

### 8.2. Audit

- Mở ca, chốt ca, mở lại ca, đối soát, quy COD, cập nhật trạng thái giao nhận: ghi trực tiếp `NHATKYTHAOTAC`.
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
| **R5:** 2 ca mở khác ngày | `test_verification.sql:255-265` | `50043` |
| **R6:** mở lại ca quá 7 ngày | `test_verification.sql:267-280` | `50264` |
| **R8:** sửa tiền ca đã đối soát khi không bật context | `test_verification.sql:282-291` | `50042` |
| **R4 + N2 + N6 + N3 + N1 + N5:** quy COD, chặn COD thứ hai, chặn shipper khác, chặn quy khi chưa `Chờ trả hàng`, chặn thu quầy khi COD đã giao, so khớp scalar ↔ ITVF | `test_verification.sql:293-416` | `50149`, `50138`, `50139`, `50136`, `50148`; quy 45.000đ vào ca; `SoTienThuHo = 0`; sổ ca tăng đúng |
| E2E: null cash, thiếu lý do, chốt, chốt đè, mở lại, chốt lại, đối soát, chốt đè ca đối soát | `e2e_flow.test.js:412-472` | 400/200 đúng |
| E2E: R2 + R10 | `e2e_flow.test.js:234-254` | 400 đúng |
| E2E: COD flow + **N2** + **N3** + **N1** | `e2e_flow.test.js:315-404` | Lượt COD thứ hai 400; chuyển `Chờ trả hàng`; thu quầy khi COD đã giao 400; `pendingCod` thấy 71.000đ; quy COD thành công, `SoTienCanThuHo = 0` |

### 9.2. Khoảng trống kiểm thử

1. **N10.1 — `50137`:** comment có nhưng chưa có test thực thi (xem N10).
2. **N10.2 — N7:** chưa có test chạy song song quy COD và thanh toán/chốt ca để xác nhận không còn `1205`.
3. **N10.3 — `50138` trong E2E:** mới có ở test SQL, chưa có ở luồng API.
4. **R3:** chưa có test chứng minh role quầy bị từ chối `INSERT/UPDATE` trực tiếp `CHITIETDONGIAT`/`YEUCAUGIAONHAN`.
5. **Seed:** chưa có test tự động nạp lại seed trên CSDL sạch để xác nhận không lỗi `50132/50133/50144/50043` và index `UX_YEUCAUGIAONHAN_MotLuotCOD` không vướng dữ liệu cũ.
6. **Error mapping:** chưa có test đối chiếu mã `THROW` trong `database/*.sql` với `TSQL_ERROR_MESSAGES`.

**Đề xuất:** ưu tiên N10.1–N10.3; sau đó thêm test seed idempotent và test mapping lỗi.

### 9.3. Kiểm chứng tĩnh đã thực hiện trong lần rà này

- `git show --stat 8e4e279` xác nhận phạm vi thay đổi: 01, 02, 05, test SQL, error middleware, E2E, POS orders page, tài liệu.
- Đối chiếu toàn bộ mã `THROW 50xxx` trong `database/*.sql` với `TSQL_ERROR_MESSAGES`: chỉ còn `50157`, `50260` (động) và key dư `50000`.
- So khớp ba scalar function với `fn_TinhTienDonGiat_ITVF`: cùng đọc một nguồn (`02:72-112`).
- Kiểm tra seed: cả 16 block `INSERT INTO dbo.YEUCAUGIAONHAN` đều đặt `SoTienThuHo = 0`, nên filtered unique index `UX_YEUCAUGIAONHAN_MotLuotCOD` không thể làm `01` fail trên dữ liệu mẫu hiện tại; `DG0001` (44.000đ) khớp ca `CLV_HOMNAY_S` nhờ block backfill `07:11923-11951`.
- `node --check` các file backend thay đổi và `npm run build` frontend: đều qua.

---

## 10. Đánh giá tổng hợp theo tiêu chí

| Tiêu chí | v1 | v2 | v3 | v4 | Nhận xét |
| --- | --- | --- | --- | --- | --- |
| Mô hình trạng thái | 8.0 | 9.5 | 9.5 | 9.7 | 3 trạng thái + mở lại có kiểm soát, giới hạn 7 ngày, trigger bảo vệ; thêm transition giao nhận hợp lệ |
| Toàn vẹn dữ liệu | 8.0 | 9.0 | 9.5 | 9.8 | Singleton ca mở ở tầng bảng; chặn hủy/sửa tiền sau chốt; unique index “một lượt COD/đơn” |
| Công thức tiền mặt | 7.0 | 8.5 | 9.0 | 9.7 | ITVF là nguồn duy nhất cho view, chốt ca và cả ba scalar function |
| Đồng thời / khóa | 4.0 | 9.0 | 9.0 | 9.5 | Thứ tự khóa ba bảng tiền đã đồng nhất; còn N12 ở mức lý thuyết |
| Phân quyền | 6.0 | 8.5 | 9.5 | 9.7 | Revoke DML bảng tiền; shipper bị deny quy COD; SP chặn sửa lượt người khác |
| Audit | 7.0 | 8.5 | 9.0 | 9.2 | Đầy đủ thao tác ca + COD + giao nhận; backfill đã tường minh |
| UX luồng ca | 5.0 | 8.5 | 9.0 | 9.6 | Khối quy COD thay form thu tiền, khóa COD trùng, khóa phí ship, cảnh báo ca cũ/ngoài giờ |
| Kiểm thử | 4.0 | 8.0 | 8.5 | 9.3 | Phủ N1–N6 và R1–R12; còn N10.1–N10.3 |
| Dữ liệu mẫu | 6.0 | 7.0 | 9.0 | 9.5 | `DG0001`/`DG_TODAY_*` khớp ca/người trực; backfill tính lại số sổ; seed tương thích index COD |
| **Tổng quan** | **6.1** | **8.5** | **9.1** | **9.6** | Không còn 🔴/🟠; chỉ còn giới hạn thiết kế và khoảng trống kiểm thử nhỏ |

---

## 11. Kết luận và ưu tiên

Chức năng Ca làm việc hiện đã **vượt qua toàn bộ 12 tồn đọng R1–R12, 16 phát hiện của bản v1 và 7 phát hiện N1–N7 của bản v3**:

- Không thể chốt đè ca đã chốt/đã đối soát.
- Không thể thu tiền vào ca cũ hoặc ca của người khác.
- Không thể mở nhiều ca cùng lúc — kể cả gọi SQL trực tiếp.
- Tiền mặt theo sổ và số chốt dùng chung một nguồn tính duy nhất.
- Có cơ chế mở lại ca trong 7 ngày và bắt buộc lý do chênh lệch.
- Phân quyền và audit được siết đáng kể.
- COD có vòng đời đầy đủ từ shipper đến két ca, **không thể thu trùng và không thể “đi tắt” qua quầy**.
- Thứ tự khóa ba bảng tiền đã thống nhất, loại bỏ nguy cơ deadlock đã phát hiện.

**Việc còn lại (không bắt buộc trước khi nộp):**

1. **N9 (🟢)** — Ghi rõ trong báo cáo/khóa luận rằng đơn đã thanh toán không nhận thêm phí giao nhận; muốn thu phí ship riêng thì lập phiếu thu độc lập.
2. **N10 (🟢)** — Bổ sung test `50137`, test song song N7 và bước E2E `50138` để khớp với tuyên bố “đã kiểm thử”.
3. **N11, N12 (🟢)** — Dọn map lỗi (comment cho `50157`/`50260`, bỏ key `50000`) và gộp lần đọc `YEUCAUGIAONHAN` trong `sp_QuyTienThuHoVaoCa` nếu có dịp.

**Đánh giá cuối:** sẵn sàng demo và nộp. Nếu chỉ được làm thêm một việc, hãy bổ sung test `50137` + test song song N7 để phần “kiểm thử” của đồ án khớp hoàn toàn với phần “thiết kế”.

---

## 12. Phụ lục — Kịch bản kiểm thử đề xuất bổ sung

### 12.1. Test `50137` — lượt `Lấy đồ tận nơi` không được quy COD

```sql
-- Dùng một đơn đã có lượt Lấy đồ tận nơi được đánh dấu Giao thành công
-- (dựng bằng sp_TaoYeuCauGiaoNhan với @LoaiLuot = N'Lấy đồ tận nơi', @ThuHoTienDon = 0,
--  sau đó sp_CapNhatTrangThaiGiaoNhan chuyển dần sang N'Giao thành công').
-- Lưu ý: đơn phải ở Chờ trả hàng/Đã trả hàng để vượt qua guard 50136 trước.
DECLARE @BiChanSaiLoaiLuot BIT = 0;
BEGIN TRY
    EXEC dbo.sp_QuyTienThuHoVaoCa
        @MaYeuCauGiaoNhan   = @MaYeuCauLayDo,
        @MaCaLamViec        = 'CLV_HOMNAY_C',
        @PhuongThucThanhToan = N'Tiền mặt',
        @MaNhanVienThucHien = 'NV002';
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 50137 SET @BiChanSaiLoaiLuot = 1;
END CATCH;
IF @BiChanSaiLoaiLuot = 0
    THROW 59048, N'LỖI: sp_QuyTienThuHoVaoCa không chặn quy COD cho lượt Lấy đồ tận nơi (N3/N10)!', 1;
```

### 12.2. Test song song N7 — quy COD ↔ thu tiền/chốt ca

Chạy hai kết nối riêng (ví dụ hai cửa sổ `sqlcmd`), cùng một đơn/ca:

```text
Phiên 1: BEGIN TRAN; EXEC dbo.sp_QuyTienThuHoVaoCa ...; WAITFOR DELAY '00:00:03'; COMMIT;
Phiên 2: (sau 1 giây) EXEC dbo.sp_ThanhToanDonGiat ...;   -- hoặc sp_ChotVaBanGiaoCa
Kỳ vọng: không có lỗi 1205; phiên 2 chờ phiên 1 rồi trả lỗi nghiệp vụ đúng (50130/50148/50156),
         không có deadlock victim.
```

### 12.3. Lệnh chạy lại kiểm chứng

```powershell
# Nạp lại CSDL + seed trên .\SQLEXPRESS (UTF-8)
sqlcmd -S .\SQLEXPRESS -E -C -f 65001 -i database\01_create_database_and_tables.sql
sqlcmd -S .\SQLEXPRESS -E -C -f 65001 -i database\02_functions.sql
# ... 03 → 07 theo thứ tự
sqlcmd -S .\SQLEXPRESS -E -C -f 65001 -i database\test_verification.sql

# E2E API (backend đang trỏ tới CSDL đã nạp)
cd backend
node tests/e2e_flow.test.js
```

---

*Báo cáo được lập từ rà soát mã nguồn tĩnh tại commit `8e4e279` (05/12/2026), chưa bao gồm kết quả chạy thực tế trên SQL Server. Số dòng tham chiếu theo trạng thái mã nguồn hiện tại; nếu mã nguồn thay đổi, cần cập nhật lại báo cáo.*
