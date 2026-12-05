# Báo cáo đánh giá logic chức năng Ca làm việc (v2 — rà soát lại)

**Dự án:** EVO Laundry — Hệ thống quản lý cửa hàng giặt sấy
**Phạm vi:** Luồng mở ca → thu tiền → chốt ca → mở lại ca → đối soát ca làm việc
**Ngày lập:** 05/12/2026 (thay thế bản v1 ngày 04/12/2026)
**Hình thức:** Rà soát mã nguồn tĩnh (database, backend, frontend, seed data, test)
**Kết luận nhanh:** 3 lỗi nghiêm trọng của v1 (C1, C2, C3) **đã được sửa**. Không còn phát hiện mức 🔴. Còn 1 lỗi 🟠 (R2 — phí giao nhận sau thanh toán) có thể làm lệch két tiền mặt, 3 lỗi 🟡 (R1 seed, R3 quyền ghi bảng chi tiết/giao nhận, R4 tiền COD chưa quy ca); phần còn lại là các tồn dư mức 🟢.

---

## 1. Tóm tắt điều hành

Chức năng Ca làm việc hiện đã được gia cố đáng kể so với bản rà soát trước:

- **Chốt ca** khóa dòng `CALAMVIEC` bằng `UPDLOCK, HOLDLOCK`, kiểm tra đúng trạng thái `Đang mở ca` trước khi ghi → không còn chốt đè ca `Đã chốt ca`/`Đã đối soát`.
- **Thanh toán** bắt buộc ca thuộc **hôm nay**, đang mở, và **đúng nhân viên trực ca** (hoặc Chủ tiệm thu hộ).
- **Chỉ một ca mở tại một thời điểm**: `sp_MoCaLamViec` chặn mở ca mới khi còn ca chưa chốt, chặn mở ca của người khác, chặn mở trùng ca trong ngày; seed chỉ để 1 ca mở.
- **Tiền mặt theo sổ** lúc chốt đọc từ chính `vw_DoiSoatCaLamViec` mà UI đang dùng → một nguồn tính duy nhất.
- **Có cơ chế mở lại ca** (`sp_MoLaiCaChuTiem`) kèm lý do + nhật ký cho Chủ tiệm, và **bắt buộc lý do khi chênh lệch** lúc chốt.
- **Phân quyền CSDL** đã thu hồi quyền DML trực tiếp `CALAMVIEC`/`DONGIATSAY` khỏi role quầy.
- **Trigger bảo vệ ca** chặn sửa trạng thái ca đã đối soát và chặn mở lại ca trực tiếp không qua SP.
- **Kiểm thử** đã bổ sung kịch bản chốt ca, chốt đè, chốt hộ, thanh toán sai ca, mở lại, đối soát.

Các tồn dư cần xử lý tiếp:

1. **R2 (🟠)** — Phí giao nhận thêm vào đơn **sau khi đã thanh toán** (trong ca còn mở) làm "tiền mặt theo sổ" tăng trong khi thực tế chưa thu đủ → nhân viên bị báo thiếu tiền ảo.
2. **R1 (🟡)** — Đoạn seed thanh toán `DG0001` vào ca `CLV_HOMNAY_S` đã chốt và do `NV003` trực, nhưng lại gọi bằng `NV002` → chắc chắn bị chặn `50132/50133`, khiến bước seed lỗi.
3. **R3 (🟡)** — Role quầy vẫn được `INSERT/UPDATE` trực tiếp `CHITIETDONGIAT` và `YEUCAUGIAONHAN`, có thể sửa tiền dòng/ thêm phí sau thanh toán mà không qua SP, không audit.
4. **R4 (🟡)** — Tiền thu hộ COD của shipper chưa có luồng quy vào ca để đối soát.

**Ưu tiên xử lý:** R2 → R1 → R3 → R4 → các mục 🟢.

---

## 2. Phạm vi và tệp đã rà soát

| Lớp                  | Tệp                                             | Nội dung liên quan                                                                                             |
| --------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| CSDL — bảng          | `database/01_create_database_and_tables.sql`   | `CA`, `CALAMVIEC`, `DONGIATSAY`, ràng buộc CHECK/FK/UNIQUE, filtered index `UX_CALAMVIEC_MotCaMoMoiNgay` |
| CSDL — hàm           | `database/02_functions.sql`                    | `fn_TinhTongTienDichVu`, `fn_TinhTongPhiGiaoNhan`, `fn_TinhTongThanhToan`                                |
| CSDL — view          | `database/03_views.sql`                        | `vw_DoiSoatCaLamViec`, `vw_DonGiatSay_TongHop`, `vw_LichGiaoNhanShipper`                                  |
| CSDL — trigger       | `database/04_triggers.sql`                     | `trg_CaLamViec_BaoVeTrangThai`, `trg_DonGiatSay_NhatKyThaoTac`                                             |
| CSDL — procedure     | `database/05_stored_procedures.sql`            | `sp_MoCaLamViec`, `sp_ThanhToanDonGiat`, `sp_ChotVaBanGiaoCa`, `sp_DoiSoatCaChuTiem`, `sp_MoLaiCaChuTiem` |
| CSDL — phân quyền    | `database/06_security_roles.sql`               | Grant/Deny theo 3 role                                                                                           |
| Dữ liệu mẫu          | `database/07_seed_data.sql`                    | Ca hôm nay, đơn hôm nay, backfill `SoTienTheoSo`                                                             |
| Kiểm thử CSDL         | `database/test_verification.sql`               | Kịch bản mở ca / thanh toán sai ca / chốt ca / mở lại / đối soát                                          |
| Backend — route       | `backend/src/routes/shift.routes.js`           | RBAC route                                                                                                       |
| Backend — controller  | `backend/src/controllers/shift.controller.js`  | Mở/chốt/đối soát/mở lại, danh sách, ca hiện tại                                                              |
| Backend — đơn       | `backend/src/controllers/order.controller.js`  | `payOrder`                                                                                                       |
| Backend — lỗi        | `backend/src/middlewares/error.middleware.js`  | Ánh xạ mã `THROW` sang HTTP 400                                                                               |
| Backend — test        | `backend/tests/e2e_flow.test.js`               | Kịch bản E2E chốt/mở lại/đối soát                                                                             |
| Frontend — POS        | `frontend/src/pages/pos/PosShiftsPage.jsx`     | Mở ca, chốt ca, xem chênh lệch                                                                                 |
| Frontend — POS đơn   | `frontend/src/pages/pos/PosOrdersPage.jsx`     | Chọn ca khi thu tiền                                                                                             |
| Frontend — Owner      | `frontend/src/pages/owner/OwnerShiftsPage.jsx` | Đối soát, mở lại ca                                                                                              |
| Frontend — layout     | `frontend/src/components/AppLayout.jsx`        | Cảnh báo ca hiện tại / ca cũ chưa chốt                                                                        |
| Tiện ích              | `frontend/src/utils/format.js`                 | `getRealtimeShift`                                                                                               |

---

## 3. Luồng nghiệp vụ hiện tại

### 3.1. Sơ đồ trạng thái

```
Đang mở ca  ──chốt ca──▶  Đã chốt ca  ──đối soát──▶  Đã đối soát
     ▲                         │
     └──── Chủ tiệm mở lại ────┘
           (bắt buộc lý do, ghi NHATKYTHAOTAC)
```

Ràng buộc bất biến:

- Chỉ **một** ca `Đang mở ca` tại một thời điểm (thực thi bởi `sp_MoCaLamViec` + filtered index).
- `Đã đối soát` là trạng thái cuối, trigger chặn đổi ngược.
- Chỉ ca `Đang mở ca` mới nhận thanh toán, và chỉ khi `NgayLamViec = hôm nay`.
- Chỉ ca `Đã chốt ca` mới được đối soát hoặc mở lại.

### 3.2. Chi tiết từng bước

#### Bước 1 — Mở ca

- Endpoint: `POST /api/shifts/open`
- Controller: `shift.controller.js:160-189`
- Procedure: `sp_MoCaLamViec` (`05_stored_procedures.sql:571-677`)

Xử lý hiện tại:

1. Validate `MaCa` tồn tại trong `CA` (`589-590`).
2. Validate nhân viên đang làm việc (`592-596`).
3. Chặn mở ngoài khung giờ nếu chưa xác nhận (`598-601`, mã `50262`).
4. Khóa và tìm ca đang mở bất kỳ ngày nào (`603-613`):
   - Nếu có ca mở nhưng **khác ngày hoặc khác ca** → chặn `50157`.
   - Nếu cùng ngày/cùng ca nhưng **khác nhân viên** → chặn `50260`.
   - Nếu cùng ngày/cùng ca/cùng nhân viên → trả lại ca đó (idempotent).
5. Nếu ca hôm nay đã chốt trước đó → chặn `50151`.
6. Sinh mã `CLV<yyMMdd>_<mã ca bỏ tiền tố CA_>`, `INSERT` với `SoTienTheoSo = 0`, `TrangThaiChotCa = N'Đang mở ca'`.
7. Ghi `NHATKYTHAOTAC`.

#### Bước 2 — Thu tiền và gắn ca

- Endpoint: `POST /api/orders/:maDonGiat/pay`
- Controller: `order.controller.js:490-521`
- Procedure: `sp_ThanhToanDonGiat` (`05_stored_procedures.sql:210-291`)

Xử lý hiện tại:

1. Chặn thu lần hai nếu đã `Đã thanh toán` (`225-229`, mã `50130`).
2. Chặn đơn `Đã hủy` (`231-235`, mã `50134`).
3. Chặn nếu còn dòng `SoLuong <= 0` chưa cân (`237-241`, mã `50131`).
4. Khóa ca bằng `UPDLOCK, HOLDLOCK` và kiểm tra đồng thời (`243-254`):
   - Ca tồn tại, `TrangThaiChotCa = N'Đang mở ca'`, `NgayLamViec = hôm nay`.
   - Sai một trong các điều kiện → `50132`.
5. Kiểm tra người thu: phải là nhân viên trực ca hoặc Chủ tiệm đang làm việc (`256-264`, mã `50133`).
6. Cập nhật đơn: phương thức, thời điểm, `MaCaLamViec`, tùy chọn trả đồ ngay.
7. Đưa `SoTienThuHo = 0` cho mọi lượt giao chưa hoàn thành (chống shipper thu 2 lần).
8. Ghi nhật ký thanh toán qua trigger `trg_DonGiatSay_NhatKyThaoTac`.

#### Bước 3 — Xem đối soát tạm

- View: `vw_DoiSoatCaLamViec` (`03_views.sql:126-181`)

Trả về:

- `TongSoDonThuTien`
- `DoanhThuTienMatTinhToan` (chỉ đơn `Tiền mặt`, gồm tiền dịch vụ + phí giao nhận)
- `DoanhThuChuyenKhoan`
- `SoTienTheoSo` (snapshot)
- `SoTienThucNhan`
- `ChenhLechTienMat = SoTienThucNhan - SoTienTheoSo`
- `TrangThaiChotCa`

Với ca đang mở, UI dùng `DoanhThuTienMatTinhToan` làm "tiền mặt theo sổ" tạm tính.

#### Bước 4 — Chốt ca

- Endpoint: `POST /api/shifts/:maCaLamViec/close`
- Controller: `shift.controller.js:191-232`
- Procedure: `sp_ChotVaBanGiaoCa` (`05_stored_procedures.sql:386-468`)

Xử lý hiện tại:

1. Controller validate `soTienThucNhan` không null/rỗng/âm (`196-209`, sửa lỗi L1 cũ).
2. SP khóa ca bằng `UPDLOCK, HOLDLOCK` và đọc trạng thái (`400-405`):
   - Không tồn tại → `50150`.
   - Không phải `Đang mở ca` → `50156`.
3. Chỉ nhân viên trực ca hoặc Chủ tiệm được chốt (`413-421`, mã `50158`); Chủ tiệm chốt hộ được ghi chú trong nhật ký (`445-446`).
4. Tính lại tiền mặt theo sổ **từ chính view** `vw_DoiSoatCaLamViec` (`423-426`).
5. Nếu thực nhận khác sổ mà **không có lý do** → chặn `50159` (`428-430`).
6. Ghi `SoTienTheoSo`, `SoTienThucNhan`, `ThoiGianBanGiao`, chuyển `Đã chốt ca`.
7. Ghi nhật ký kèm số sổ / thực nhận / chênh lệch / lý do / cờ chốt hộ.

#### Bước 5 — Chủ tiệm đối soát

- Endpoint: `POST /api/shifts/:maCaLamViec/reconcile`
- Controller: `shift.controller.js:234-260`
- Procedure: `sp_DoiSoatCaChuTiem` (`05_stored_procedures.sql:682-727`)

Xử lý:

1. Kiểm tra người gọi là `Chủ tiệm` đang làm việc (`694-700`, mã `50152`).
2. Chỉ cập nhật khi `TrangThaiChotCa = N'Đã chốt ca'` (`702-708`, mã `50153`).
3. Chuyển `Đã đối soát`, ghi nhật ký.

#### Bước 6 — Chủ tiệm mở lại ca đã chốt

- Endpoint: `POST /api/shifts/:maCaLamViec/reopen`
- Controller: `shift.controller.js:262-289`
- Procedure: `sp_MoLaiCaChuTiem` (`05_stored_procedures.sql:732-804`)

Xử lý:

1. Chỉ Chủ tiệm đang làm việc (`745-751`).
2. Bắt buộc lý do (`753-755`, mã `50263`).
3. Khóa dòng, chỉ cho mở lại ca `Đã chốt ca` (`757-768`, mã `50153`).
4. Chặn nếu đang có ca khác mở (`770-771`, mã `50157`).
5. Bật `SESSION_CONTEXT('AllowReopenShift') = 1` để trigger cho phép, đưa ca về `Đang mở ca`, xóa `SoTienThucNhan`/`ThoiGianBanGiao`, ghi nhật ký.

#### Bước 7 — Giao diện

- POS `PosShiftsPage.jsx`:
  - Bỏ ô chọn ngày (sửa H1 cũ), hiển thị "Hôm nay" theo giờ máy chủ (`410-414`).
  - Tự chọn ca theo giờ thực (`getRealtimeShift`) và bắt xác nhận nếu mở ngoài khung giờ (`92-104`, `420-436`).
  - Chặn mở ca mới khi còn ca mở (`97-100`, `416-419`).
  - Chốt ca: bắt nhập số thực nhận, hiển thị chênh lệch, bắt lý do khi lệch (`124-176`, `317-334`).
- POS `PosOrdersPage.jsx`: lấy ca hiện tại, ưu tiên ca không quá ngày (`230-245`), cảnh báo ca quá ngày (`1443-1447`).
- Owner `OwnerShiftsPage.jsx`: lọc trạng thái/tháng, thống kê, nút "Mở lại ca" + "Xác nhận Đối soát" (`126-153`, `413-440`).
- `AppLayout.jsx`: cảnh báo ca cũ chưa chốt / mở khác khung giờ (`207-213`, `473-521`).

---

## 4. Đối chiếu 16 phát hiện của bản v1

| Mã v1 | Nội dung v1 | Trạng thái hiện tại | Bằng chứng |
| ----- | ----------- | ------------------- | ---------- |
| C1 | Chốt ca không kiểm tra trạng thái | ✅ Đã sửa | `05:400-411` (khóa + `50156`), `04:187-198` (trigger chặn ca đã đối soát) |
| C2 | Thanh toán không kiểm tra ngày/người | ✅ Đã sửa | `05:243-264` (kiểm tra ngày + người trực, `50132/50133`) |
| C3 | Nhiều ca mở đồng thời, "ca hiện tại" mơ hồ | ✅ Đã sửa (mức ứng dụng) | `05:603-644` (chặn mọi ca mở khác), `01:377-380` (filtered unique index), `07:899-903` (seed chỉ 1 ca mở) |
| H1 | Ô chọn ngày UI vô tác dụng | ✅ Đã sửa | `PosShiftsPage.jsx:410-414` (bỏ input ngày), `05:603` (luôn dùng `@HomNay`) |
| H2 | Chốt ca không ràng buộc người chốt | ✅ Đã sửa | `05:413-421` (`50158`), nhật ký chốt hộ `05:445-446` |
| H3 | Hai nguồn tính tiền mặt song song | ✅ Sửa phần chính, còn tồn dư R2 | `05:423-426` đọc từ `vw_DoiSoatCaLamViec`; UI cũng đọc view (`PosShiftsPage.jsx:124-126`) |
| H4 | Race condition thanh toán ↔ chốt ca | ✅ Đã sửa | `05:248` và `05:404` dùng `UPDLOCK, HOLDLOCK` trên cùng dòng ca |
| M1 | Không có cơ chế sửa khi nhập sai / thiếu lý do lệch | ✅ Đã sửa | `05:428-430` (bắt lý do), `05:732-804` (mở lại ca + audit) |
| M2 | Role quầy DML trực tiếp `CALAMVIEC`, `DONGIATSAY` | ✅ Đã sửa | `06:37-39` (chỉ `SELECT CALAMVIEC`, revoke DML), thêm trigger `04:180-232` |
| M3 | Không kiểm tra khung giờ khi mở ca | ✅ Đã sửa | `05:598-601` (`50262`), UI bắt xác nhận `PosShiftsPage.jsx:420-436` |
| M4 | Mở ca trả về ca mở mà không nêu người trực | ✅ Đã sửa | `05:631-639` (`50260` kèm tên nhân viên) |
| M5 | Test thiếu nghiệp vụ chốt ca / E2E mâu thuẫn | ✅ Đã sửa | `test_verification.sql:108-203`, `e2e_flow.test.js:330-390` |
| L1 | `Number(null) = 0` có thể chốt 0đ | ✅ Đã sửa | `shift.controller.js:196-209` |
| L2 | `FORMAT('N0')` phụ thuộc culture | ✅ Đã sửa | `05:440-442`, `05:788-789` dùng `'vi-VN'` |
| L3 | `stats.totalDiff` cộng dồn toàn lịch sử | 🟢 Cải thiện | `shift.controller.js:28-42` (lọc theo tháng khi chọn tháng) |
| L4 | `@MaCaLamViec` đầu vào bị bỏ qua | ✅ Đã sửa | `05:627-629` (`50261` nếu không khớp ca mở) |

**Tổng kết đối chiếu:** 15/16 phát hiện v1 đã xử lý trọn vẹn; H3 đã xử lý phần chính nhưng còn biến thể tồn dư **R2** (phí giao nhận thêm sau thanh toán).

---

## 5. Điểm mạnh hiện tại

1. **Mô hình trạng thái chặt, có đường lùi hợp lý.**
   Ba trạng thái chính + thao tác "mở lại ca" chỉ dành cho Chủ tiệm, bắt buộc lý do và ghi nhật ký.
2. **Chống chốt đè hai lớp.**
   SP kiểm tra trạng thái sau khi khóa dòng; trigger `trg_CaLamViec_BaoVeTrangThai` tiếp tục chặn ở tầng bảng.
3. **Một ca mở tại một thời điểm.**
   `sp_MoCaLamViec` chặn ca mở khác ngày/khác ca/khác người; filtered unique index hỗ trợ ở tầng ngày.
4. **Thanh toán gắn đúng ca, đúng ngày, đúng người.**
   Ba điều kiện `đang mở` + `hôm nay` + `đúng nhân viên trực` loại bỏ tiền treo vào ca cũ/ca người khác.
5. **Một nguồn tính tiền mặt.**
   UI xem trước và SP chốt cùng đọc `vw_DoiSoatCaLamViec`, giảm rủi ro lệch công thức.
6. **Transaction + `XACT_ABORT ON` nhất quán.**
   Mọi SP thay đổi dữ liệu đều bọc `BEGIN TRANSACTION` / `COMMIT` / `ROLLBACK`.
7. **Khóa chống race condition.**
   `sp_ThanhToanDonGiat` và `sp_ChotVaBanGiaoCa` cùng khóa dòng `CALAMVIEC` bằng `UPDLOCK, HOLDLOCK`.
8. **Phân quyền hai lớp.**
   Route chặn role; SP kiểm tra lại vai trò Chủ tiệm/nhân viên trực ca; DB role đã bị thu hồi DML `CALAMVIEC`/`DONGIATSAY`.
9. **Audit đầy đủ.**
   Mở ca / chốt ca / mở lại / đối soát ghi trực tiếp `NHATKYTHAOTAC`; thanh toán ghi qua trigger; chốt hộ có cờ riêng.
10. **SQL an toàn.**
    Tham số hóa đầy đủ, phân trang `OFFSET/FETCH`, không nối chuỗi SQL; lỗi `THROW` được ánh xạ HTTP 400 có thông điệp tiếng Việt.
11. **UI xử lý ca cũ / ngoài giờ rõ ràng.**
    Cảnh báo ca quá ngày, ca khác khung giờ, bắt xác nhận mở ngoài giờ, bắt lý do chênh lệch.
12. **Kiểm thử đã phủ nghiệp vụ chính.**
    Có test mở trùng ca, thanh toán sai ca, chốt hộ, chốt lệch không lý do, chốt đè, mở lại, đối soát.

---

## 6. Phát hiện mới / tồn dư

### Bảng tổng hợp

| Mã | Mức độ | Nội dung | Tệp / dòng |
| -- | ------ | -------- | ---------- |
| R1 | 🟡 Trung bình | Seed thanh toán `DG0001` vào ca `CLV_HOMNAY_S` đã chốt và do `NV003` trực, nhưng gọi bằng `NV002` → bị chặn `50132/50133`; bước seed lỗi | `07_seed_data.sql:899-903`, `07_seed_data.sql:1968-1969` |
| R2 | 🟠 Cao | Phí giao nhận thêm sau khi đơn đã thanh toán (trong ca còn mở) làm "tiền mặt theo sổ" tăng, nhưng thực tế chưa thu đủ | `03_views.sql:151-181`, `05:342-348`, `05:423-426` |
| R3 | 🟡 Trung bình | Role quầy còn `INSERT/UPDATE` trực tiếp `CHITIETDONGIAT` và `YEUCAUGIAONHAN` → sửa tiền dòng đã thanh toán / thêm phí sau thanh toán mà không audit | `06_security_roles.sql:28-29` |
| R4 | 🟡 Trung bình | Tiền thu hộ COD của shipper chưa có luồng quy vào ca để đối soát | `04:1-235`, `05:809-858` |
| R5 | 🟢 Thấp | Unique index chỉ bảo đảm 1 ca mở **mỗi ngày**, không phải toàn hệ thống; bất biến toàn cục dựa vào SP | `01:377-380`, `05:603-613` |
| R6 | 🟢 Thấp | Có thể mở lại ca lịch sử bất kỳ ngày nào; ca đó chặn mở ca hôm nay nhưng không nhận được thanh toán (do check ngày) | `05:732-781`, `05:251-254` |
| R7 | 🟢 Thấp | `sp_DoiSoatCaChuTiem` không khóa dòng; race với mở lại có thể trả `50040` thay vì `50153` (vẫn bị chặn) | `05:702-708`, `04:187-198` |
| R8 | 🟢 Thấp | Trigger cho phép "backfill" sửa tiền ca đã đối soát khi `SoTienTheoSo` cũ = 0 và không có `SESSION_CONTEXT` | `04:214-230` |
| R9 | 🟢 Thấp | View và `fn_TinhTongThanhToan` là hai cài đặt song song của cùng công thức (view dùng để chốt, hàm dùng để ghi audit) | `03:151-181`, `02:36-80` |
| R10 | 🟢 Thấp | Hủy đơn đã thanh toán vẫn được tính vào doanh thu ca (view chỉ lọc `Đã thanh toán`), không có hoàn tiền | `03:179-180`, `05:160-204` |
| R11 | 🟢 Thấp | `/shifts/current` trả mảng; UI lấy `[0]` và dựa vào bất biến 1 ca mở | `shift.controller.js:131-158`, `AppLayout.jsx:115` |
| R12 | 🟢 Thấp | Kiểm tra ngoài khung giờ chạy trước kiểm tra ca đang mở, nên gọi lại ca đang mở ngoài giờ có thể nhận `50262` thay vì trả ca hiện tại | `05:598-613` |

---

### 🟠 R2 — Phí giao nhận thêm sau thanh toán làm phồng "tiền mặt theo sổ"

**Mã nguồn liên quan:**

- `vw_DoiSoatCaLamViec` cộng **toàn bộ** `PhiGiaoNhan` của đơn đã thanh toán trong ca, tại thời điểm truy vấn (`03_views.sql:151-181`).
- `sp_ChotVaBanGiaoCa` lấy đúng con số này từ view (`05:423-426`).
- `sp_TaoYeuCauGiaoNhan` chỉ chặn thêm phí khi ca của đơn **đã chốt**; nếu ca còn mở thì vẫn cho thêm (`05:342-348`).

**Kịch bản lỗi:**

| Bước | Thao tác | Kết quả |
| ---- | -------- | ------- |
| 1 | Đơn dịch vụ 50.000đ, khách trả **tiền mặt** vào ca C (đang mở) | View ghi nhận 50.000đ |
| 2 | Nhân viên tạo thêm lượt `Giao trả tận nơi` 20.000đ cho đơn đã thanh toán, ca C vẫn mở | SP cho phép vì ca chưa chốt |
| 3 | Mở màn chốt ca | "Tiền mặt theo sổ" hiển thị **70.000đ** |
| 4 | Nhân viên đếm két chỉ có 50.000đ | Hệ thống báo **thiếu 20.000đ** dù thực tế không thất thoát |

**Hệ quả:**

- Chênh lệch âm giả tạo, mất niềm tin vào đối soát.
- Tổng thanh toán của đơn (và phiếu in nếu in lại) thay đổi hồi tố sau khi đã thu tiền.
- Audit có ghi số tiền tại thời điểm thanh toán, nhưng sổ ca dùng số live → hai số không khớp.

**Đề xuất sửa (chọn một):**

1. **Chặn thêm giao nhận sau khi đơn đã thanh toán** — đơn giản và an toàn nhất:

```sql
-- Trong sp_TaoYeuCauGiaoNhan, sau khi đọc @TrangThaiTT
IF @TrangThaiTT = N'Đã thanh toán'
    THROW 50144, N'Đơn đã thanh toán, không thể phát sinh thêm phí giao nhận. Vui lòng lập đơn mới hoặc xử lý hoàn tiền có kiểm soát.', 1;
```

2. Hoặc tách phí giao nhận phát sinh sau thanh toán thành khoản thu riêng (không cộng vào sổ ca của đơn), và chỉ cộng khi thực thu.

Khuyến nghị phương án 1 cho đồ án vì ít thay đổi cấu trúc và khớp nghiệp vụ "thu đúng số trên hóa đơn".

---

### 🟡 R1 — Seed data thanh toán vào ca đã chốt / sai người trực

**Mã nguồn hiện tại:**

```sql
-- 07_seed_data.sql:899-903
('CLV_HOMNAY_S', CAST(SYSDATETIME() AS DATE), 0, 0, ..., N'Đã chốt ca', 'NV003', 'CA_SANG');
('CLV_HOMNAY_C', CAST(SYSDATETIME() AS DATE), 0, N'Đang mở ca', 'NV002', 'CA_CHIEU');

-- 07_seed_data.sql:1968-1969
EXEC dbo.sp_ThanhToanDonGiat @MaDonGiat = 'DG0001', ..., @MaCaLamViec = 'CLV_HOMNAY_S', @MaNhanVienThucHien = 'NV002', @TraDoNgay = 1;
EXEC dbo.sp_ChotVaBanGiaoCa @MaCaLamViec = 'CLV_HOMNAY_S', @SoTienThucNhan = 55000, @MaNhanVienThucHien = 'NV002';
```

**Vấn đề:**

- `CLV_HOMNAY_S` đã ở trạng thái `Đã chốt ca` → `sp_ThanhToanDonGiat` ném `50132`.
- Ca `CLV_HOMNAY_S` thuộc `NV003`, nhưng seed gọi bằng `NV002` → dù ca có mở cũng ném `50133`.
- Do đó hai câu `EXEC` này **không thể chạy thành công**; `sqlcmd` mặc định vẫn đi tiếp nên lỗi bị che, nhưng `DG0001` không được thanh toán và ca `CLV_HOMNAY_S` không được chốt lại như kịch bản mong muốn.
- Điều này cũng mâu thuẫn với `test_verification.sql:190` — test giả định `CLV_HOMNAY_S` đang `Đã chốt ca` để đối soát.

**Hệ quả:** Dữ liệu demo không đúng như chú thích; khi bảo vệ có thể thấy log lỗi `50132/50133` trong lúc nạp seed.

**Đề xuất:**

- Sửa `NV002` → `NV003` **và** đảm bảo `CLV_HOMNAY_S` đang mở tại thời điểm thanh toán, hoặc
- Bỏ hẳn hai câu `EXEC` này và tạo `DG0001` đã thanh toán bằng `INSERT` trực tiếp (giống nhóm `DG_TODAY_*`), hoặc
- Đổi thứ tự seed: mở `CLV_HOMNAY_S` → thanh toán `DG0001` → chốt `CLV_HOMNAY_S` → mở `CLV_HOMNAY_C` (khi đó phải đảm bảo filtered unique index không bị vi phạm).

---

### 🟡 R3 — Role quầy vẫn sửa trực tiếp bảng ảnh hưởng tiền ca

**Mã nguồn:**

```sql
-- 06_security_roles.sql:28-29
GRANT SELECT, INSERT, UPDATE ON dbo.CHITIETDONGIAT TO [Role_NhanVienQuay];
GRANT SELECT, INSERT, UPDATE ON dbo.YEUCAUGIAONHAN TO [Role_NhanVienQuay];
```

**Hệ quả:**

- Có thể sửa `DonGiaApDung`/`SoLuong` của dòng dịch vụ thuộc đơn **đã thanh toán** → thay đổi `DoanhThuTienMatTinhToan` của ca sau khi tiền đã thu.
- Có thể thêm `YEUCAUGIAONHAN`/`PhiGiaoNhan` cho đơn đã thanh toán → kích hoạt đúng lỗi R2 mà không qua SP, không audit.

**Đề xuất:**

```sql
REVOKE INSERT, UPDATE ON dbo.CHITIETDONGIAT FROM [Role_NhanVienQuay];
REVOKE INSERT, UPDATE ON dbo.YEUCAUGIAONHAN FROM [Role_NhanVienQuay];
```

Chỉ giữ `SELECT`; mọi thao tác ghi đã có SP tương ứng (`sp_TiepNhanDonGiat`, `sp_TaoYeuCauGiaoNhan`, `sp_CapNhatTrangThaiGiaoNhan`) và chỉ cấp `EXECUTE`.

---

### 🟡 R4 — Tiền thu hộ COD chưa quy vào ca

`vw_LichGiaoNhanShipper` hiển thị `SoTienCanThuHo`, nhưng `sp_CapNhatTrangThaiGiaoNhan` chỉ cập nhật `YEUCAUGIAONHAN`, **không** đánh dấu đơn đã thanh toán và **không** gắn `MaCaLamViec`. Vì vậy tiền shipper thu ngoài ca không xuất hiện trong bất kỳ sổ ca nào.

**Đề xuất:** thêm SP `sp_QuyTienThuHoVaoCa` (hoặc mở rộng `sp_ThanhToanDonGiat`) để:

- Xác nhận shipper đã thu đủ `SoTienThuHo`.
- Gắn đơn vào ca đang mở của quầy khi shipper nộp tiền.
- Ghi audit và đưa `SoTienThuHo` về 0.

---

### Các tồn dư mức thấp (R5–R12)

| Mã | Mô tả | Đề xuất |
| -- | ----- | ------- |
| R5 | Filtered unique index `(NgayLamViec)` chỉ chặn 2 ca mở cùng ngày; 2 ca mở khác ngày vẫn lọt nếu gọi SQL trực tiếp | Thêm `AFTER INSERT, UPDATE` kiểm tra `COUNT(*) WHERE TrangThaiChotCa = N'Đang mở ca' > 1` trong trigger ca |
| R6 | Mở lại ca lịch sử bất kỳ ngày nào tạo trạng thái "mở nhưng không nhận được thanh toán" | Giới hạn mở lại trong N ngày gần nhất, hoặc thêm trạng thái/thông báo rõ |
| R7 | `sp_DoiSoatCaChuTiem` không `UPDLOCK`; race với mở lại có thể trả `50040` thay vì `50153` | Thêm `WITH (UPDLOCK, HOLDLOCK)` khi đọc ca trước khi update |
| R8 | Trigger cho phép backfill sửa tiền ca đã đối soát khi `SoTienTheoSo` cũ = 0 và không có `SESSION_CONTEXT` | Thay bằng `SESSION_CONTEXT('AllowSeedBackfill')` tường minh, tắt sau khi seed |
| R9 | View và `fn_TinhTongThanhToan` cài đặt song song | Tạo inline TVF dùng chung cho view và SP chốt |
| R10 | Hủy đơn đã thanh toán vẫn tính vào doanh thu ca | Chặn hủy đơn đã thanh toán, hoặc ghi nhận hoàn tiền có audit |
| R11 | `/shifts/current` trả mảng, UI lấy `[0]` | Trả object đơn hoặc giữ mảng kèm tài liệu bất biến |
| R12 | Check ngoài khung giờ trước check ca đang mở | Đảo thứ tự: trả ca đang mở (nếu cùng ca/cùng người) trước, rồi mới check giờ |

---

## 7. Phân tích đồng thời và khóa

| Cặp thao tác | Cơ chế hiện tại | Kết quả |
| ------------ | ---------------- | ------- |
| Thanh toán ↔ Chốt ca | Cùng khóa dòng `CALAMVIEC` bằng `UPDLOCK, HOLDLOCK` | ✅ Tuần tự hóa; thanh toán không lọt vào ca đã chốt |
| Chốt ca ↔ Chốt ca | Khóa dòng + kiểm tra `Đang mở ca` | ✅ Lần thứ hai nhận `50156` |
| Mở ca ↔ Mở ca | `UPDLOCK, HOLDLOCK` trên ca đang mở + filtered index | ✅ Chỉ một ca mở (mức ứng dụng) |
| Đối soát ↔ Mở lại | Trigger chặn đổi trạng thái từ `Đã đối soát` | ✅ Bị chặn, dù mã lỗi có thể là `50040` thay vì `50153` |
| Thanh toán ↔ Mở lại | Mở lại chỉ khi không có ca mở; thanh toán cần ca đang mở hôm nay | ✅ Không chồng lấn |
| Đối soát ↔ Đối soát | `UPDATE ... WHERE TrangThaiChotCa = N'Đã chốt ca'` | ✅ Lần thứ hai `@@ROWCOUNT = 0` → `50153` |

**Kết luận:** Các đường race condition quan trọng đã được xử lý. Chỉ còn khe hở nhỏ R7 (mã lỗi) và R5/R12 (mức thấp).

---

## 8. Phân quyền và audit

### 8.1. Phân quyền

- **Route:** `shift.routes.js:16` chỉ cho `Chủ tiệm` + `Nhân viên tại quầy`; `reconcile`/`reopen` thêm `authorize('Chủ tiệm')` (`23-24`).
- **SP:** kiểm tra lại vai trò Chủ tiệm cho đối soát/mở lại; kiểm tra nhân viên trực ca cho thanh toán/chốt ca.
- **DB role:** `Role_NhanVienQuay` chỉ còn `SELECT` trên `CALAMVIEC` và `DONGIATSAY`; DML đã revoke (`06:37-39`).
- **Tồn dư:** role quầy vẫn ghi trực tiếp `CHITIETDONGIAT` và `YEUCAUGIAONHAN` (R3).
- **Lưu ý đồ án:** backend đang dùng một login tin cậy chung (`db.js:38-41`), nên 3 role CSDL chủ yếu mang tính minh họa/đúng yêu cầu môn học; việc siết role vẫn nên làm để thể hiện đúng "phân quyền mức CSDL".

### 8.2. Audit

- Mở ca, chốt ca, mở lại ca, đối soát: ghi trực tiếp `NHATKYTHAOTAC`.
- Thanh toán: ghi qua trigger `trg_DonGiatSay_NhatKyThaoTac`.
- Chốt hộ: có cờ `[Chốt hộ ca của ...]` trong chi tiết nhật ký.
- Chênh lệch: lưu số sổ / thực nhận / chênh lệch / lý do.
- **Tồn dư:** backfill escape hatch `04:214-230` (R8) và DML trực tiếp `CHITIETDONGIAT`/`YEUCAUGIAONHAN` (R3) có thể tạo thay đổi không audit.

---

## 9. Kiểm thử

### 9.1. Đã có

| Kịch bản | Nơi kiểm thử | Kết quả mong đợi |
| -------- | ------------- | ----------------- |
| Mở trùng/mở lại ca đã chốt | `test_verification.sql:109-118` | `50151/50157/50260` |
| Đối soát ca đang mở | `test_verification.sql:120-129` | `50153` |
| Thanh toán bởi người không trực ca | `test_verification.sql:131-145` | `50133` |
| Chốt ca bởi người không trực ca | `test_verification.sql:147-157` | `50158` |
| Chốt ca lệch tiền không lý do | `test_verification.sql:159-168` | `50159` |
| Chốt ca hợp lệ rồi chốt đè | `test_verification.sql:170-182` | `50156` |
| Mở lại ca đã chốt | `test_verification.sql:184-187` | Về `Đang mở ca` |
| Chốt đè ca đã đối soát | `test_verification.sql:189-202` | `50156` |
| E2E: null cash, thiếu lý do, chốt, chốt đè, mở lại, chốt lại, đối soát, chốt đè ca đối soát | `e2e_flow.test.js:330-390` | 400/200 đúng |

### 9.2. Khoảng trống kiểm thử

1. **Seed chưa được kiểm chứng end-to-end**: R1 khiến bước `1968-1969` lỗi mà không có test phát hiện.
2. Chưa có test cho **thanh toán vào ca cũ** (`50132` do khác ngày) — hiện chỉ test sai người (`50133`).
3. Chưa có test cho **thêm phí giao nhận sau thanh toán** (R2).
4. Chưa có test cho **thu hộ COD → quy ca** (R4).
5. Chưa có test **hủy đơn đã thanh toán** và ảnh hưởng doanh thu ca (R10).

**Đề xuất bổ sung:**

- `sp_ThanhToanDonGiat` với ca của ngày hôm qua → `50132`.
- Thanh toán → tạo `YEUCAUGIAONHAN` → mở chốt ca: kỳ vọng bị chặn hoặc sổ không đổi (sau khi sửa R2).
- Seed chạy lại trên CSDL sạch, không có lỗi `50132/50133`.
- Hủy đơn đã thanh toán → kiểm tra `SoTienTheoSo`/doanh thu ca.

---

## 10. Đánh giá tổng hợp theo tiêu chí

| Tiêu chí | Điểm v2 | So với v1 | Nhận xét |
| -------- | ------- | --------- | -------- |
| Mô hình trạng thái | 9.5/10 | 8/10 | Đủ 3 trạng thái + mở lại có kiểm soát, trigger bảo vệ |
| Toàn vẹn dữ liệu | 9/10 | 8/10 | Khóa, CHECK, filtered index tốt; singleton toàn cục dựa vào SP |
| Công thức tiền mặt | 8.5/10 | 7/10 | Một nguồn tính; còn R2 (phí giao nhận sau thanh toán) |
| Đồng thời / khóa | 9/10 | 4/10 | `UPDLOCK, HOLDLOCK` ở thanh toán và chốt ca; còn R7 nhỏ |
| Phân quyền | 8.5/10 | 6/10 | Đã revoke DML ca/đơn; còn R3 trên bảng chi tiết/giao nhận |
| Audit | 8.5/10 | 7/10 | Đầy đủ thao tác ca; còn backfill hatch và DML trực tiếp |
| UX luồng ca | 8.5/10 | 5/10 | Bỏ ô ngày, tự chọn ca, cảnh báo ca cũ/ngoài giờ, bắt lý do lệch |
| Kiểm thử | 8/10 | 4/10 | Phủ tốt nghiệp vụ chốt/mở lại/đối soát; còn khoảng trống seed + R2/R4 |
| Dữ liệu mẫu | 7/10 | 6/10 | Chỉ 1 ca mở, nhưng còn lỗi seed `DG0001` (R1) |
| **Tổng quan** | **8.5/10** | **6.1/10** | Không còn lỗi 🔴; cần xử lý R2, R1, R3 |

---

## 11. Kết luận và ưu tiên

Chức năng Ca làm việc hiện đã **vượt qua các lỗ hổng nghiêm trọng** của bản v1:

- Không thể chốt đè ca đã chốt/đã đối soát.
- Không thể thu tiền vào ca cũ hoặc ca của người khác.
- Không thể mở nhiều ca cùng lúc (ở mức ứng dụng).
- Tiền mặt theo sổ và số chốt dùng chung một nguồn.
- Có cơ chế mở lại ca và bắt buộc lý do chênh lệch.
- Phân quyền và audit được siết đáng kể.

**Việc cần làm tiếp, theo thứ tự:**

1. **R2 (🟠)** — Chặn phát sinh phí giao nhận sau khi đơn đã thanh toán (hoặc tách khoản thu riêng). Đây là lỗi duy nhất còn có thể làm sai két tiền mặt trong vận hành bình thường.
2. **R1 (🟡)** — Sửa seed `DG0001`/`CLV_HOMNAY_S` để seed chạy sạch, tránh lỗi khi demo/bảo vệ.
3. **R3 (🟡)** — Revoke DML trực tiếp `CHITIETDONGIAT`, `YEUCAUGIAONHAN` khỏi role quầy.
4. **R4 (🟡)** — Bổ sung luồng quy tiền COD vào ca.
5. Các mục 🟢 R5–R12: xử lý khi có thời gian, ưu tiên R5 (singleton toàn cục), R7 (khóa đối soát), R8 (bỏ backfill hatch).

Nếu chỉ được sửa một việc trước khi nộp, hãy sửa **R2**; nếu chuẩn bị bảo vệ/demo, sửa thêm **R1** để seed không phát sinh lỗi.

---

## 12. Phụ lục — Kịch bản kiểm thử đề xuất bổ sung

```sql
-- A. Thanh toán vào ca của ngày hôm qua phải bị chặn 50132
BEGIN TRY
    EXEC dbo.sp_ThanhToanDonGiat
        @MaDonGiat = 'DG0003',
        @PhuongThucThanhToan = N'Tiền mặt',
        @MaCaLamViec = 'CLV1202_S', -- ca ngày cũ
        @MaNhanVienThucHien = 'NV003',
        @TraDoNgay = 0;
    THROW 59030, N'LỖI: không chặn thanh toán vào ca ngày cũ!', 1;
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() <> 50132 THROW;
END CATCH;

-- B. Sau khi sửa R2: thêm giao nhận cho đơn đã thanh toán phải bị chặn 50144
BEGIN TRY
    EXEC dbo.sp_TaoYeuCauGiaoNhan
        @MaYeuCauGiaoNhan = 'YC_TEST_PAID',
        @MaDonGiat = 'DG_TODAY_03', -- đã thanh toán
        @LoaiLuot = N'Giao trả tận nơi',
        @DiaChiLayGiao = N'Số 1 Lê Lợi, TP. Huế',
        @SoDienThoaiNhan = '0905000111',
        @ThoiGianHen = '2026-12-05T18:00:00',
        @MaNhanVienThucHien = 'NV002';
    THROW 59031, N'LỖI: vẫn cho thêm phí giao nhận sau thanh toán!', 1;
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() <> 50144 THROW;
END CATCH;
```

---

*Báo cáo được lập từ rà soát mã nguồn tĩnh; chưa bao gồm kết quả chạy thực tế trên SQL Server. Các số dòng tham chiếu theo trạng thái mã nguồn ngày 05/12/2026.*
