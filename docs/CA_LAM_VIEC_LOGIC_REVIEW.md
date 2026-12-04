# Báo cáo đánh giá logic chức năng Ca làm việc

**Dự án:** EVO Laundry — Hệ thống quản lý cửa hàng giặt sấy
**Phạm vi:** Luồng mở ca → thu tiền → chốt ca → đối soát ca làm việc
**Ngày lập:** 04/12/2026
**Hình thức:** Rà soát mã nguồn tĩnh (database, backend, frontend, seed data, test)

---

## 1. Tóm tắt điều hành

Chức năng Ca làm việc được thiết kế theo mô hình trạng thái 3 bước rõ ràng:

```
Đang mở ca  →  Đã chốt ca  →  Đã đối soát
```

Luồng tổng thể **đúng hướng và phù hợp nghiệp vụ** của một đồ án Hệ Cơ Sở Dữ liệu: có ràng buộc toàn vẹn ở mức CSDL, stored procedure dùng transaction, phân quyền 2 lớp và nhật ký thao tác.

Tuy nhiên, phần xử lý ca còn **03 lỗi logic nghiêm trọng** có thể ảnh hưởng trực tiếp đến tiền mặt và kết quả đối soát:

1. Chốt ca **không kiểm tra trạng thái** → có thể chốt đè ca đã đối soát.
2. Thanh toán **không ràng buộc ca theo ngày và người trực** → tiền có thể vào ca cũ hoặc ca của người khác.
3. **Nhiều ca có thể mở đồng thời** nhưng API/UI chỉ lấy một cách mơ hồ → chọn sai ca mặc định.

Ngoài ra còn các vấn đề mức cao/trung bình: ô chọn ngày trên UI không có tác dụng, công thức tiền mặt bị cài đặt lặp ở hai nơi, thiếu khóa chống race condition, và bộ kiểm thử chưa phủ nghiệp vụ chốt ca.

**Ưu tiên sửa:** C1 → C2 → C3.

---

## 2. Phạm vi và tệp đã rà soát

| Lớp                  | Tệp                                             | Nội dung liên quan                                                                         |
| --------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| CSDL — bảng         | `database/01_create_database_and_tables.sql`   | `CA`, `CALAMVIEC`, `DONGIATSAY`, ràng buộc CHECK/FK/UNIQUE                           |
| CSDL — hàm          | `database/02_functions.sql`                    | `fn_TinhTongTienDichVu`, `fn_TinhTongPhiGiaoNhan`, `fn_TinhTongThanhToan`              |
| CSDL — view          | `database/03_views.sql`                        | `vw_DoiSoatCaLamViec`                                                                      |
| CSDL — trigger       | `database/04_triggers.sql`                     | `trg_DonGiatSay_NhatKyThaoTac`                                                             |
| CSDL — procedure     | `database/05_stored_procedures.sql`            | `sp_MoCaLamViec`, `sp_ThanhToanDonGiat`, `sp_ChotVaBanGiaoCa`, `sp_DoiSoatCaChuTiem` |
| CSDL — phân quyền  | `database/06_security_roles.sql`               | Grant/Deny theo 3 role                                                                       |
| Dữ liệu mẫu        | `database/07_seed_data.sql`                    | Ca hôm nay, đơn hôm nay, tính lại `SoTienTheoSo`                                     |
| Kiểm thử CSDL       | `database/test_verification.sql`               | Kịch bản kiểm thử mở ca / đối soát                                                   |
| Backend — route      | `backend/src/routes/shift.routes.js`           | RBAC route                                                                                   |
| Backend — controller | `backend/src/controllers/shift.controller.js`  | Mở/chốt/đối soát, danh sách, ca hiện tại                                             |
| Backend — đơn      | `backend/src/controllers/order.controller.js`  | `payOrder`                                                                                 |
| Backend — test       | `backend/tests/e2e_flow.test.js`               | Kịch bản E2E                                                                               |
| Frontend — POS       | `frontend/src/pages/pos/PosShiftsPage.jsx`     | Mở ca, chốt ca, xem chênh lệch                                                           |
| Frontend — POS đơn | `frontend/src/pages/pos/PosOrdersPage.jsx`     | Chọn ca khi thu tiền                                                                       |
| Frontend — Owner     | `frontend/src/pages/owner/OwnerShiftsPage.jsx` | Đối soát ca                                                                               |
| Frontend — layout    | `frontend/src/components/AppLayout.jsx`        | Cảnh báo ca hiện tại                                                                     |
| Tiện ích            | `frontend/src/utils/format.js`                 | `getRealtimeShift`                                                                         |

---

## 3. Luồng nghiệp vụ hiện tại

### 3.1. Sơ đồ luồng

```
┌──────────────┐
│  Mở ca       │  POST /api/shifts/open
│              │  → sp_MoCaLamViec
└──────┬───────┘
       │  CALAMVIEC.TrangThaiChotCa = 'Đang mở ca'
       │  SoTienTheoSo = 0
       ▼
┌──────────────┐
│  Thu tiền    │  POST /api/orders/:id/pay
│              │  → sp_ThanhToanDonGiat
└──────┬───────┘
       │  DONGIATSAY.MaCaLamViec = ca đang mở
       │  TrangThaiThanhToan = 'Đã thanh toán'
       ▼
┌──────────────┐
│  Xem tạm     │  vw_DoiSoatCaLamViec
│  đối soát    │  (doanh thu tiền mặt / chuyển khoản / chênh lệch)
└──────┬───────┘
       ▼
┌──────────────┐
│  Chốt ca     │  POST /api/shifts/:id/close
│              │  → sp_ChotVaBanGiaoCa
└──────┬───────┘
       │  Ghi SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao
       │  TrangThaiChotCa = 'Đã chốt ca'
       ▼
┌──────────────┐
│  Đối soát    │  POST /api/shifts/:id/reconcile  (Chủ tiệm)
│              │  → sp_DoiSoatCaChuTiem
└──────────────┘
       │  TrangThaiChotCa = 'Đã đối soát'
```

### 3.2. Chi tiết từng bước

#### Bước 1 — Mở ca

- Endpoint: `POST /api/shifts/open`
- Controller: `shift.controller.js:121-146`
- Procedure: `sp_MoCaLamViec` (`05_stored_procedures.sql:508-577`)

Xử lý:

1. Kiểm tra `CA` tồn tại (`MaCa` hợp lệ).
2. Kiểm tra nhân viên tồn tại và `TrangThaiLamViec = N'Đang làm việc'`.
3. Tìm ca cùng `NgayLamViec = hôm nay` và `MaCa`:
   - Nếu đang mở → trả về ca đó, không tạo mới.
   - Nếu đã chốt → throw `50151`.
4. Sinh mã ca tự động: `CLV<yyMMdd>_<mã ca không tiền tố>`.
5. `INSERT` với `SoTienTheoSo = 0`, `TrangThaiChotCa = N'Đang mở ca'`.
6. Ghi `NHATKYTHAOTAC`.

#### Bước 2 — Thu tiền và gắn ca

- Endpoint: `POST /api/orders/:maDonGiat/pay`
- Controller: `order.controller.js:490-521`
- Procedure: `sp_ThanhToanDonGiat` (`05_stored_procedures.sql:210-268`)

Xử lý:

1. Chặn thu lần hai nếu đơn đã `Đã thanh toán`.
2. Chặn thanh toán nếu còn dòng `CHITIETDONGIAT.SoLuong <= 0` (chưa cân sau giặt).
3. Kiểm tra ca tồn tại và `TrangThaiChotCa = N'Đang mở ca'`.
4. Cập nhật đơn: phương thức, thời điểm, `MaCaLamViec`, tùy chọn trả đồ ngay.
5. Đưa `SoTienThuHo = 0` cho mọi lượt giao chưa hoàn thành của đơn (chống shipper thu 2 lần).
6. Ghi nhật ký thanh toán qua trigger `trg_DonGiatSay_NhatKyThaoTac`.

#### Bước 3 — Xem đối soát tạm

- View: `vw_DoiSoatCaLamViec` (`03_views.sql:126-182`)

Trả về:

- `TongSoDonThuTien`
- `DoanhThuTienMatTinhToan` (chỉ đơn `Tiền mặt`)
- `DoanhThuChuyenKhoan`
- `SoTienTheoSo` (snapshot)
- `SoTienThucNhan`
- `ChenhLechTienMat = SoTienThucNhan - SoTienTheoSo`
- `TrangThaiChotCa`

Với ca đang mở, UI dùng `DoanhThuTienMatTinhToan` làm "tiền mặt theo sổ" tạm tính.

#### Bước 4 — Chốt ca

- Endpoint: `POST /api/shifts/:maCaLamViec/close`
- Controller: `shift.controller.js:148-175`
- Procedure: `sp_ChotVaBanGiaoCa` (`05_stored_procedures.sql:354-405`)

Xử lý:

1. Kiểm tra ca tồn tại.
2. Tính lại tổng tiền mặt của ca bằng `fn_TinhTongThanhToan` trên các đơn `Đã thanh toán` + `Tiền mặt`.
3. Ghi `SoTienTheoSo`, `SoTienThucNhan`, `ThoiGianBanGiao`, chuyển `Đã chốt ca`.
4. Ghi nhật ký kèm chênh lệch.

#### Bước 5 — Chủ tiệm đối soát

- Endpoint: `POST /api/shifts/:maCaLamViec/reconcile`
- Controller: `shift.controller.js:177-203`
- Procedure: `sp_DoiSoatCaChuTiem` (`05_stored_procedures.sql:582-627`)

Xử lý:

1. Kiểm tra người gọi là `Chủ tiệm` và đang làm việc (kiểm tra lại ở tầng CSDL).
2. Chỉ cập nhật khi `TrangThaiChotCa = N'Đã chốt ca'`.
3. Chuyển `Đã đối soát`, ghi nhật ký.

#### Bước 6 — Giao diện

- POS: `PosShiftsPage.jsx` — xem ca đang mở, nhập tiền thực đếm, xem chênh lệch, mở ca mới, xem lịch sử.
- POS đơn: `PosOrdersPage.jsx` — chọn ca khi thu tiền (mặc định lấy `/shifts/current`).
- Owner: `OwnerShiftsPage.jsx` — danh sách, thống kê, nút đối soát cho ca `Đã chốt ca`.
- Layout: `AppLayout.jsx:207-210` — cảnh báo khi ca đang mở khác khung giờ thực tế.

---

## 4. Điểm mạnh

1. **Mô hình trạng thái rõ ràng, có ràng buộc CSDL.**
   `CK_CALAMVIEC_TrangThai` chỉ cho phép 3 giá trị (`01_create_database_and_tables.sql:97`).
2. **Chống trùng ca trong ngày.**
   `UQ_CALAMVIEC_Ngay_Ca` trên `(NgayLamViec, MaCa)` (`01:93`).
3. **Ràng buộc đồng bộ thanh toán.**
   `CK_DONGIATSAY_DongBoThanhToan` buộc đơn `Đã thanh toán` phải có đủ phương thức, thời điểm và ca; đơn `Chưa thanh toán` phải để trống cả ba (`01:152-156`).
4. **Transaction + `XACT_ABORT ON`.**
   Các SP thay đổi dữ liệu đều bọc `BEGIN TRANSACTION` / `COMMIT` / `ROLLBACK` nhất quán.
5. **Chốt ca lưu snapshot.**
   `SoTienTheoSo` được ghi cố định tại thời điểm chốt, không tính lại về sau → lịch sử ổn định.
6. **Tách tiền mặt và chuyển khoản.**
   Chỉ cộng đơn `Tiền mặt` vào két; chuyển khoản hiển thị tham khảo → đúng nghiệp vụ.
7. **Phân quyền hai lớp.**
   Route chặn role (`shift.routes.js:15,22`) và SP kiểm tra lại vai trò Chủ tiệm khi đối soát.
8. **Audit.**
   Mở ca / chốt ca / đối soát ghi trực tiếp `NHATKYTHAOTAC`; thanh toán ghi qua trigger.
9. **SQL an toàn.**
   Tham số hóa đầy đủ, phân trang bằng `OFFSET/FETCH`, không nối chuỗi SQL.
10. **Chống thu tiền hai lần khi giao hàng.**
    `sp_ThanhToanDonGiat` đưa `SoTienThuHo = 0` cho các lượt giao chưa xong.

---

## 5. Danh sách phát hiện

### Bảng tổng hợp

| Mã | Mức độ         | Nội dung                                                                                    | Tệp / dòng                                                             |
| --- | ----------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| C1  | 🔴 Nghiêm trọng | Chốt ca không kiểm tra trạng thái, có thể chốt đè ca đã đối soát              | `05_stored_procedures.sql:367`                                         |
| C2  | 🔴 Nghiêm trọng | Thanh toán không kiểm tra ca thuộc ngày nào / của ai                                  | `05_stored_procedures.sql:237-241`                                     |
| C3  | 🔴 Nghiêm trọng | Nhiều ca mở đồng thời; "ca hiện tại" bị chọn sai                                    | `01:93`, `07_seed_data.sql:899-901`, `shift.controller.js:107-110` |
| H1  | 🟠 Cao            | UI gửi `ngayLamViec` nhưng backend bỏ qua                                               | `PosShiftsPage.jsx:97-100`, `shift.controller.js:121-137`            |
| H2  | 🟠 Cao            | Chốt ca không ràng buộc người chốt                                                    | `shift.routes.js:15`, `05:354-405`                                   |
| H3  | 🟠 Cao            | Hai nguồn tính tiền mặt song song                                                        | `PosShiftsPage.jsx:147-149`, `05:370-375`                            |
| H4  | 🟠 Cao            | Race condition giữa thanh toán và chốt ca                                                | `05:237-241`, `05:367-382`                                           |
| M1  | 🟡 Trung bình    | Không có cơ chế sửa khi nhập sai số tiền chốt / thiếu lý do chênh lệch          | `05:377-394`                                                           |
| M2  | 🟡 Trung bình    | Role quầy được DML trực tiếp `CALAMVIEC`, `DONGIATSAY` → bỏ qua SP và audit     | `06_security_roles.sql:27,37`                                          |
| M3  | 🟡 Trung bình    | Không kiểm tra khung giờ khi mở ca                                                       | `05:521-528`                                                           |
| M4  | 🟡 Trung bình    | Mở ca trả về ca đang mở mà không nêu người trực                                   | `05:539-544`                                                           |
| M5  | 🟡 Trung bình    | Test E2E mâu thuẫn nghiệp vụ và thiếu test chốt ca                                    | `e2e_flow.test.js:327-334`                                             |
| L1  | 🟢 Thấp          | `Number(null) = 0` có thể chốt ca với 0đ                                              | `shift.controller.js:151-158`                                          |
| L2  | 🟢 Thấp          | `FORMAT(..., 'N0')` phụ thuộc culture SQL Server                                         | `05:389-391`                                                           |
| L3  | 🟢 Thấp          | `stats.totalDiff` cộng dồn toàn bộ lịch sử                                           | `shift.controller.js:62-69`                                            |
| L4  | 🟢 Thấp          | Tham số `@MaCaLamViec` đầu vào của `sp_MoCaLamViec` bị bỏ qua khi đã có ca mở | `05:539-551`                                                           |

---

## 6. Phân tích chi tiết các phát hiện

### 🔴 C1 — Chốt ca không kiểm tra trạng thái

**Mã nguồn hiện tại** (`05_stored_procedures.sql:367`):

```sql
IF NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC WHERE MaCaLamViec = @MaCaLamViec)
    THROW 50150, N'Không tìm thấy mã ca làm việc cần chốt.', 1;
```

SP chỉ kiểm tra **tồn tại**, không kiểm tra `TrangThaiChotCa = N'Đang mở ca'`.

**Kịch bản lỗi:**

| Lần gọi | Trạng thái trước | Kết quả                                                                                 |
| --------- | -------------------- | ----------------------------------------------------------------------------------------- |
| 1         | `Đang mở ca`     | `Đã chốt ca` (đúng)                                                                |
| 2         | `Đã chốt ca`    | Ghi đè `SoTienThucNhan`, `ThoiGianBanGiao` (sai)                                    |
| 3         | `Đã đối soát` | **Hạ về `Đã chốt ca`**, mất xác nhận của Chủ tiệm (sai nghiêm trọng) |

**Hệ quả:**

- Phá vỡ tính bất biến của nghiệp vụ đối soát.
- Lịch sử tài chính bị sửa mà không có cơ chế phát hiện.
- Bất kỳ ai gọi được API đều có thể làm, không chỉ người giữ ca.

**Đề xuất sửa:**

```sql
DECLARE @TrangThai NVARCHAR(30);

SELECT @TrangThai = TrangThaiChotCa
FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
WHERE MaCaLamViec = @MaCaLamViec;

IF @TrangThai IS NULL
    THROW 50150, N'Không tìm thấy mã ca làm việc cần chốt.', 1;

IF @TrangThai <> N'Đang mở ca'
    THROW 50156, N'Ca đã được chốt hoặc đã đối soát, không thể chốt lại.', 1;
```

Sau khi khóa và kiểm tra mới tính tổng và `UPDATE`.

---

### 🔴 C2 — Thanh toán không kiểm tra ca theo ngày / người

**Mã nguồn hiện tại** (`05_stored_procedures.sql:237-241`):

```sql
IF NOT EXISTS (
    SELECT 1 FROM dbo.CALAMVIEC
    WHERE MaCaLamViec = @MaCaLamViec AND TrangThaiChotCa = N'Đang mở ca'
)
    THROW 50132, N'Ca làm việc không tồn tại hoặc đã chốt ca, ...', 1;
```

**Thiếu kiểm tra:**

- `NgayLamViec = CAST(SYSDATETIME() AS DATE)` → ca cũ quên chốt vẫn nhận tiền hôm nay.
- `MaNhanVien = @MaNhanVienThucHien` → nhân viên A ghi doanh thu vào ca của B.
- `@MaCa` có khớp khung giờ hiện tại không.

**Hệ quả:**

- Tiền mặt bị treo vào ca cũ, không ai đối soát.
- Ca hôm nay thiếu tiền, chênh lệch âm giả tạo.
- Không truy được trách nhiệm thu tiền.

**Đề xuất sửa:**

```sql
IF NOT EXISTS (
    SELECT 1
    FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
    WHERE MaCaLamViec = @MaCaLamViec
      AND TrangThaiChotCa = N'Đang mở ca'
      AND NgayLamViec = CAST(SYSDATETIME() AS DATE)
)
    THROW 50132, N'Ca không mở trong hôm nay hoặc đã chốt, không thể ghi nhận thanh toán.', 1;
```

Nếu muốn chặt hơn, thêm `AND MaNhanVien = @MaNhanVienThucHien` (trừ trường hợp Chủ tiệm thu hộ).

---

### 🔴 C3 — Nhiều ca mở đồng thời và "ca hiện tại" mơ hồ

**Hiện trạng:**

- Unique chỉ trên `(NgayLamViec, MaCa)` (`01:93`) → cả 3 ca trong ngày có thể cùng `Đang mở ca`.
- Seed data đang mở 2 ca cùng ngày: `CLV_HOMNAY_S` và `CLV_HOMNAY_C` (`07_seed_data.sql:899-901`).
- `/api/shifts/current` trả về **mảng**, sắp xếp `NgayLamViec DESC, GioBatDau DESC` (`shift.controller.js:107-110`).
- UI lấy phần tử `[0]`:
  - `PosShiftsPage.jsx:76`
  - `PosOrdersPage.jsx:242-246`
  - `AppLayout.jsx:115`
- Vì `GioBatDau DESC`, ca chiều/tối sẽ đứng trước ca sáng → buổi sáng hệ thống mặc định chọn **Ca chiều**.
- `isShiftMismatch` chỉ cảnh báo, không chặn thanh toán (`AppLayout.jsx:207-210`).

**Hệ quả:**

- Thu tiền vào sai ca.
- Trang POS chỉ hiển thị/chốt được ca đầu tiên; ca còn lại không có nút chốt.
- Không có khái niệm "ca đang trực" duy nhất.

**Đề xuất sửa:**

```sql
CREATE UNIQUE INDEX UX_CALAMVIEC_MotCaMoMoiNgay
ON dbo.CALAMVIEC (NgayLamViec)
WHERE TrangThaiChotCa = N'Đang mở ca';
```

Kèm theo:

- Sửa seed data để chỉ mở một ca/ngày.
- Trước khi mở ca mới, chặn nếu còn ca cũ chưa chốt (hoặc yêu cầu chốt ca cũ trước).
- `/shifts/current` trả về một ca theo khung giờ hiện tại, hoặc trả kèm cờ `LaCaHienTai`.

---

### 🟠 H1 — Ô chọn ngày trên UI không có tác dụng

**Mã nguồn:**

- UI gửi `ngayLamViec` (`PosShiftsPage.jsx:97-100`).
- Controller chỉ đọc `maCa` (`shift.controller.js:121-137`).
- SP luôn dùng `@HomNay` (`05:530`, `05:557`).

**Hệ quả:** Người dùng chọn ngày khác → hệ thống âm thầm mở ca hôm nay (hoặc trả ca hôm nay đã mở). Đây là dead input gây hiểu nhầm.

**Đề xuất:** Xóa ô ngày khỏi form, hoặc thêm `@NgayLamViec` xuyên suốt controller → SP và validate không cho ngày tương lai / ca đã chốt.

---

### 🟠 H2 — Chốt ca không ràng buộc người chốt

Route cho cả `Chủ tiệm` và `Nhân viên tại quầy` (`shift.routes.js:15`); SP không kiểm tra `@MaNhanVienThucHien` có phải người mở ca hay không.

**Hệ quả:** Nhân viên quầy bất kỳ có thể chốt ca của người khác.

**Đề xuất:** Nếu nghiệp vụ cho phép bàn giao chéo, ghi rõ trong tài liệu và thêm log "người chốt khác người mở". Nếu không, thêm điều kiện `MaNhanVien = @MaNhanVienThucHien` (trừ Chủ tiệm).

---

### 🟠 H3 — Hai nguồn tính tiền mặt song song

- UI xem trước dùng `DoanhThuTienMatTinhToan` từ view (`PosShiftsPage.jsx:147-149`).
- Lúc chốt, SP tính lại bằng `fn_TinhTongThanhToan` (`05:370-375`).

**Rủi ro:** Hai implementation độc lập. Nếu sửa một bên (cách tính giá sàn, phí ship, trạng thái đơn), số xem trước và số chốt sẽ lệch.

**Vấn đề phụ:** Nếu đơn đã thanh toán rồi mới tạo `YEUCAUGIAONHAN`, phí giao nhận vẫn được cộng vào sổ quỹ ca dù thực tế chưa thu → phồng "tiền mặt theo sổ".

**Đề xuất:** Chốt ca đọc trực tiếp từ view, hoặc tạo một hàm/SP preview dùng chung cho cả UI và lúc chốt. Cân nhắc chặn tạo yêu cầu giao nhận sau khi đơn đã thanh toán.

---

### 🟠 H4 — Race condition giữa thanh toán và chốt ca

**Kịch bản:**

1. Payment đọc ca `Đang mở ca` → qua bước kiểm tra.
2. Close tính tổng (chưa thấy payment chưa commit) → đóng ca → commit.
3. Payment commit → đơn gắn vào ca **đã chốt** nhưng không nằm trong `SoTienTheoSo`.

**Hệ quả:** Thất thoát tiền mặt trên sổ, chênh lệch không giải thích được.

**Đề xuất:** Dùng `WITH (UPDLOCK, HOLDLOCK)` khi đọc dòng `CALAMVIEC` ở cả `sp_ThanhToanDonGiat` và `sp_ChotVaBanGiaoCa`; kiểm tra lại trạng thái sau khi khóa.

---

### 🟡 M1 — Không có cơ chế sửa khi nhập sai số tiền chốt

Chốt ca là bất biến, chỉ đi tiếp sang đối soát. Nếu nhân viên đếm sai, không có reopen/điều chỉnh có audit.

**Đề xuất:**

- Cho phép Chủ tiệm mở lại ca `Đã chốt ca` (chưa đối soát) kèm log lý do, hoặc
- Bắt buộc nhập lý do khi chênh lệch ≠ 0 (ghi vào `NHATKYTHAOTAC`, không thêm cột mới).

---

### 🟡 M2 — Phân quyền CSDL cho phép bỏ qua SP

`Role_NhanVienQuay` được:

- `INSERT, UPDATE` trực tiếp `CALAMVIEC` (`06_security_roles.sql:37`)
- `INSERT, UPDATE` trực tiếp `DONGIATSAY` (`06:27`)

Trong khi không có trigger nào trên `CALAMVIEC`.

**Hệ quả:** Nhân viên có thể sửa trực tiếp trạng thái ca hoặc gán ca cho đơn mà không qua SP, không qua session context, không có audit. Trái với định hướng "backend mỏng, CSDL thông minh".

**Đề xuất:**

```sql
REVOKE INSERT, UPDATE ON dbo.CALAMVIEC FROM [Role_NhanVienQuay];
REVOKE INSERT, UPDATE, DELETE ON dbo.DONGIATSAY FROM [Role_NhanVienQuay];
```

Chỉ cấp `EXECUTE` trên các SP tương ứng; thêm trigger `AFTER INSERT, UPDATE` trên `CALAMVIEC` để audit và chặn chuyển trạng thái ngược.

---

### 🟡 M3 — Không kiểm tra khung giờ khi mở ca

Có thể mở `CA_SANG` lúc 22:30. Giao diện chỉ cảnh báo sau khi đã mở.

**Đề xuất:** Chặn ở SP nếu giờ hiện tại không nằm trong khung ca, hoặc tối thiểu trả về cảnh báo để UI yêu cầu xác nhận.

---

### 🟡 M4 — Mở ca trả về ca đang mở mà không nêu người trực

Nếu ca hôm nay đã mở bởi người khác, SP trả về im lặng (`05:539-544`). Nhân viên B tưởng mình vừa mở ca nhưng ca thuộc nhân viên A.

**Đề xuất:** Trả kèm thông tin người trực, hoặc chặn nếu người mở khác người đang trực.

---

### 🟡 M5 — Bộ kiểm thử chưa phủ nghiệp vụ chốt ca

- `backend/tests/e2e_flow.test.js:327-334` gọi reconcile `CLV_HOMNAY_S` khi seed đang để ca này `Đang mở ca` → theo SP phải throw `50153`.
- Không có test nào gọi `POST /api/shifts/:id/close`.
- `test_verification.sql` chỉ test mở ca + đối soát, không test `sp_ChotVaBanGiaoCa`.

**Hệ quả:** Lỗi C1 hoàn toàn có thể lọt qua kiểm thử.

**Đề xuất bổ sung test:**

1. Chốt ca đang mở → thành công.
2. Chốt lại ca đã chốt → phải throw.
3. Chốt ca đã đối soát → phải throw.
4. Thanh toán vào ca cũ → phải throw.
5. Thanh toán vào ca đã chốt → phải throw.
6. Mở ca thứ hai khi đang có ca mở → phải throw.
7. Chốt ca với chênh lệch → kiểm tra `ChenhLechTienMat` và log.

---

### 🟢 Các lỗi mức thấp

| Mã | Mô tả                                                                             | Đề xuất                                                                            |
| --- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| L1  | `Number(null) = 0` khi chốt ca                                                   | Kiểm tra `req.body.soTienThucNhan == null` trước khi `Number()`                |
| L2  | `FORMAT(..., 'N0')` phụ thuộc culture                                           | Dùng `CONVERT`/`FORMAT` với culture cố định hoặc format ở tầng ứng dụng |
| L3  | `stats.totalDiff` cộng dồn toàn bộ lịch sử                                  | Thêm bộ lọc ngày/tháng cho thống kê                                            |
| L4  | `@MaCaLamViec` đầu vào của `sp_MoCaLamViec` bị bỏ qua khi đã có ca mở | Kiểm tra khớp mã hoặc bỏ tham số nếu không dùng                              |

---

## 7. Đề xuất bản vá ưu tiên

### 7.1. Bản vá C1 — Chặn chốt đè

```sql
-- Trong sp_ChotVaBanGiaoCa, thay khối kiểm tra tồn tại bằng:
DECLARE @TrangThai NVARCHAR(30);

SELECT @TrangThai = TrangThaiChotCa
FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
WHERE MaCaLamViec = @MaCaLamViec;

IF @TrangThai IS NULL
    THROW 50150, N'Không tìm thấy mã ca làm việc cần chốt.', 1;

IF @TrangThai <> N'Đang mở ca'
    THROW 50156, N'Ca đã được chốt hoặc đã đối soát, không thể chốt lại.', 1;
```

### 7.2. Bản vá C2 — Ràng buộc ca khi thanh toán

```sql
-- Trong sp_ThanhToanDonGiat, thay khối kiểm tra ca bằng:
IF NOT EXISTS (
    SELECT 1
    FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
    WHERE MaCaLamViec = @MaCaLamViec
      AND TrangThaiChotCa = N'Đang mở ca'
      AND NgayLamViec = CAST(SYSDATETIME() AS DATE)
)
    THROW 50132, N'Ca không mở trong hôm nay hoặc đã chốt, không thể ghi nhận thanh toán.', 1;
```

### 7.3. Bản vá C3 — Một ca mở mỗi ngày

```sql
-- Chạy sau khi đã đóng các ca mở trùng trong dữ liệu hiện tại
CREATE UNIQUE INDEX UX_CALAMVIEC_MotCaMoMoiNgay
ON dbo.CALAMVIEC (NgayLamViec)
WHERE TrangThaiChotCa = N'Đang mở ca';
```

Đồng thời sửa `07_seed_data.sql:899-901` để chỉ mở một ca/ngày, và cập nhật `/shifts/current` trả về ca khớp khung giờ hiện tại.

### 7.4. Bản vá M2 — Siết phân quyền

```sql
REVOKE INSERT, UPDATE ON dbo.CALAMVIEC FROM [Role_NhanVienQuay];
REVOKE INSERT, UPDATE, DELETE ON dbo.DONGIATSAY FROM [Role_NhanVienQuay];
```

### 7.5. Bản vá H1 — Xử lý ngày mở ca

- Phương án nhanh: xóa ô `Ngày làm việc` khỏi `PosShiftsPage.jsx`.
- Phương án đầy đủ: thêm `@NgayLamViec DATE` vào `sp_MoCaLamViec`, controller và validate.

---

## 8. Đánh giá tổng hợp theo tiêu chí

| Tiêu chí             | Điểm           | Nhận xét                                                          |
| ---------------------- | ---------------- | ------------------------------------------------------------------- |
| Mô hình trạng thái | 8/10             | Đúng 3 bước, có CHECK; thiếu bảo vệ khi chốt lại          |
| Toàn vẹn dữ liệu   | 8/10             | Unique/FK/CHECK tốt; thiếu ràng buộc một ca mở/ngày          |
| Công thức tiền mặt | 7/10             | Đúng nghiệp vụ nhưng cài đặt lặp 2 nơi                    |
| Đồng thời / khóa   | 4/10             | Không có UPDLOCK/HOLDLOCK, có race condition                     |
| Phân quyền           | 6/10             | 2 lớp tốt nhưng role quầy được DML trực tiếp               |
| Audit                  | 7/10             | Có log SP; thiếu trigger trên `CALAMVIEC`, có đường bypass |
| UX luồng ca           | 5/10             | Ô ngày vô tác dụng, chọn ca hiện tại mơ hồ                |
| Kiểm thử             | 4/10             | Thiếu test chốt ca, E2E mâu thuẫn nghiệp vụ                   |
| **Tổng quan**   | **6.1/10** | Nền tảng tốt, cần siết 3 lỗi nghiêm trọng                   |

---

## 9. Kết luận

Chức năng Ca làm việc có **kiến trúc nền tảng tốt**: trạng thái rõ, ràng buộc CSDL chặt, transaction đầy đủ, phân quyền và audit được quan tâm. Đây là phần phù hợp với mục tiêu môn Hệ Cơ Sở Dữ liệu.

Tuy nhiên, phần xử lý nghiệp vụ còn 3 lỗ hổng logic có thể ảnh hưởng trực tiếp đến tiền mặt và tính đúng đắn của đối soát:

1. **C1** — Chốt ca không kiểm tra trạng thái.
2. **C2** — Thanh toán không ràng buộc ca theo ngày/người.
3. **C3** — Nhiều ca mở đồng thời và "ca hiện tại" mơ hồ.

Nếu chỉ được sửa 3 chỗ, nên sửa **C1, C2, C3** trước, sau đó bổ sung test cho nghiệp vụ chốt ca và siết phân quyền DML trực tiếp.

---

*Báo cáo được lập từ rà soát mã nguồn tĩnh; chưa bao gồm kết quả chạy thực tế trên SQL Server.*
