# Báo cáo Đánh giá UI/UX — EVO Laundry

| Thông tin                  | Giá trị                                                                                                       |
| --------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Dự án**           | EVO Laundry — Hệ thống Quản lý Vận hành & POS                                                            |
| **Phạm vi**          | Toàn bộ `frontend/src` (24 file, ~10.900 dòng) + `design-system/evo-laundry/MASTER.md`                   |
| **Ngày đánh giá** | 03/12/2026                                                                                                      |
| **Phương pháp**    | Code review tĩnh, đối chiếu WCAG 2.2 AA, đo contrast bằng công thức WCAG, kiểm tra token/design system |
| **Giới hạn**        | Chưa chạy browser thật. Các mục đánh dấu ⚠️ cần xác nhận trực quan ở breakpoint tương ứng     |
| **Điểm tổng**      | **7.5 / 10**                                                                                              |

---

## 1. Tóm tắt điều hành

Giao diện đã vượt xa mặt bằng chung của đồ án môn học: có skip-link, focus ring toàn cục, tôn trọng `prefers-reduced-motion`, skeleton loading, biểu đồ SVG điều hướng được bằng bàn phím, CSS in phiếu K80 riêng và bộ badge trạng thái tập trung.

Điểm trừ tập trung ở ba nhóm:

1. **Lỗi tương tác cụ thể** (Esc đóng 2 modal, dropdown không đóng được, drawer không khoá scroll, nút xoá thiếu nhãn).
2. **Ma sát trong luồng nghiệp vụ POS** (máy trạng thái phơi ra thành 4 nút ngang hàng, không có tổng tiền dính đáy, ô tiền không format, prefill tiền chốt ca làm sai lệch đối soát).
3. **Design system bị phân mảnh** (759 giá trị màu hardcode, token CSS gần như không dùng, `MASTER.md` mâu thuẫn với code).

### Scorecard theo khu vực

| Khu vực                                      | Điểm | Nhận xét ngắn                                                     |
| --------------------------------------------- | -----: | -------------------------------------------------------------------- |
| Kiến trúc thị giác & nhận diện          |    8.5 | Palette xanh băng + cyan nhất quán, bo góc và shadow đồng bộ |
| Luồng nghiệp vụ POS                        |    7.0 | Đúng nghiệp vụ, nhưng state machine và thanh toán còn thô   |
| Responsive                                    |    7.0 | Mobile-first ở shipper tốt; header và bảng còn điểm nghẽn    |
| Accessibility                                 |    7.0 | Nền tảng tốt, thiếu ngữ nghĩa form và vài target quá nhỏ   |
| Trạng thái hệ thống (loading/empty/error) |    6.5 | Chỉ trang Đơn giặt có skeleton; không có ErrorBoundary        |
| Design system & maintainability               |    6.0 | Ba nguồn sự thật mâu thuẫn, hex hardcode khắp nơi             |
| Microcopy tiếng Việt                        |    9.0 | Tự nhiên, đúng thuật ngữ nghiệp vụ, hướng dẫn rõ         |

---

## 2. Điểm mạnh nên giữ

- **Accessibility nền tảng:** skip-link `Chuyển đến nội dung chính` (`AppLayout.jsx:166-171`), `:focus-visible` toàn cục (`index.css:36-39`), `aria-hidden` cho hầu hết icon trang trí, `aria-label` cho 22 nút icon.
- **Tôn trọng người dùng:** `prefers-reduced-motion` tắt animation (`index.css:76-87`), `motion-reduce:animate-none` trên spinner.
- **Trạng thái tải tốt nhất hệ thống:** skeleton 2 cột đúng hình dạng kanban (`PosOrdersPage.jsx:706-723`).
- **Biểu đồ truy cập được:** `<g role="button">` + điều hướng ↑/↓/Home/End + `aria-label` có số liệu (`OwnerDashboardPage.jsx:95-107, 219-236`).
- **In ấn chuyên nghiệp:** `@media print` chỉ hiện `#k80-receipt-print`, khổ 80mm, đơn vị mm thay vì px (`index.css:89-120`).
- **Ngữ nghĩa nghiệp vụ trong UI:** cảnh báo ca lệch giờ realtime, hộp "KHÔNG THU TIỀN HỘ (0đ)" chống thu 2 lần, giới hạn bồi thường 10× hiển thị ngay trong form.
- **Microcopy:** hướng dẫn đúng ngữ cảnh ("Chạm vào dịch vụ phía trên để thêm vào giỏ", "Cân sau khi giặt xong (lưu 0 Kg)").

---

## 3. P0 — Lỗi cần sửa ngay

### P0-1. Tiêu đề tab bị lỗi encoding

- **Vị trí:** `frontend/index.html:17`
- **Hiện trạng:** bytes thực tế là `3F` (`?`), trình duyệt hiển thị:
  `EVO Laundry ??? H??? th???ng Qu???n l? Gi???t S???y & POS`
- **Ảnh hưởng:** tab trình duyệt, lịch sử, bookmark, tiêu đề khi in — đều sai.
- **Cách sửa:**

```html
<title>EVO Laundry — Hệ thống Quản lý Giặt Sấy & POS</title>
```

> Lưu ý: file đã mất byte gốc, cần gõ lại nội dung chứ không thể "convert".

---

### P0-2. Nhấn Esc đóng đồng thời 2 modal

- **Vị trí:** `components/Modal.jsx:39-44`, `components/ReceiptPrintModal.jsx:8-13`
- **Nguyên nhân:** cả hai component đăng ký `keydown` trên `window`. `e.stopPropagation()` **không** ngăn listener khác trên cùng một target (phải dùng `stopImmediatePropagation()`, và vẫn phụ thuộc thứ tự đăng ký).
- **Tái hiện:** Mở chi tiết đơn → bấm "In K80" → nhấn Esc → cả phiếu in **và** modal chi tiết cùng đóng; trạng thái form thanh toán bị mất.
- **Cách sửa:** cho `ReceiptPrintModal` dùng lại `Modal` (ưu tiên), hoặc kiểm tra `open` của modal trên cùng trong một handler duy nhất ở cấp trang.

---

### P0-3. Dropdown tra cứu SĐT không thể đóng

- **Vị trí:** `AppLayout.jsx:269-332`
- **Hiện trạng:** chỉ đóng khi bấm nút "Đóng" hoặc xoá nội dung ô search. Không có:
  - click-outside,
  - phím Esc,
  - điều hướng kết quả bằng ↑/↓,
  - `role="listbox"` / `aria-activedescendant` / thông báo số kết quả cho screen reader (chỉ có `aria-live` cho text đếm).
- **Ảnh hưởng:** khách đứng chờ ở quầy, nhân viên bấm ra ngoài nhưng panel 384px vẫn che nội dung; người dùng bàn phím phải Tab qua toàn bộ kết quả.
- **Cách sửa tối thiểu:**

```jsx
useEffect(() => {
  if (!searchOpen) return undefined;
  const onDocClick = (e) => {
    if (!searchRef.current?.contains(e.target)) setSearchOpen(false);
  };
  const onKey = (e) => { if (e.key === 'Escape') setSearchOpen(false); };
  document.addEventListener('mousedown', onDocClick);
  document.addEventListener('keydown', onKey);
  return () => {
    document.removeEventListener('mousedown', onDocClick);
    document.removeEventListener('keydown', onKey);
  };
}, [searchOpen]);
```

---

### P0-4. Mobile drawer thiếu khoá scroll và quản lý focus

- **Vị trí:** `AppLayout.jsx:179-186` (nút mở), `AppLayout.jsx:444-557` (drawer)
- **Hiện trạng:** có `role="dialog"`, `aria-modal`, đóng bằng Esc và overlay — tốt. Nhưng:
  - `body` vẫn scroll phía sau drawer (trên iOS nền sẽ trượt theo thao tác vuốt),
  - focus không được chuyển vào drawer khi mở, không trap, không trả về nút mở khi đóng,
  - nút hamburger thiếu `aria-expanded` và `aria-controls`.
- **Cách sửa:** copy logic scroll-lock + focus trap từ `Modal.jsx` sang drawer, thêm `aria-expanded={mobileMenuOpen}`.

---

### P0-5. Nút xoá dòng trong giỏ: icon-only, thiếu nhãn, contrast thấp

- **Vị trí:** `PosCreateOrderPage.jsx:509-515`
- **Hiện trạng:**

```jsx
<button type="button" onClick={() => removeCartItem(item.MaDichVu)}
  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-100 hover:text-rose-600 cursor-pointer">
  <Trash2 className="h-4 w-4" />
</button>
```

- **Vấn đề:** không có `aria-label` (screen reader đọc "button"); icon `#94A3B8` trên trắng = **2.56:1** (yêu cầu 3:1 cho UI component); vùng chạm ~28×28px.
- **Cách sửa:**

```jsx
<button type="button" onClick={() => removeCartItem(item.MaDichVu)}
  aria-label={`Xoá dịch vụ ${item.TenDichVu} khỏi giỏ`}
  className="rounded-lg p-2.5 text-slate-500 hover:bg-rose-100 hover:text-rose-600 cursor-pointer">
```

---

### P0-6. Chốt ca đã điền sẵn số tiền thực đếm

- **Vị trí:** `PosShiftsPage.jsx:78-81`
- **Hiện trạng:**

```js
const expected = activeCur.DoanhThuTienMatTinhToan ?? activeCur.SoTienTheoSo ?? 0;
setSoTienThucNhan(String(expected));
```

- **Ảnh hưởng:** về mặt kỹ thuật "đúng", nhưng về mặt kiểm soát nội bộ thì **vô hiệu hoá đối soát**: nhân viên chỉ cần bấm "Chốt ca" là luôn khớp sổ, không ai phải đếm két. Đây là rủi ro nghiệp vụ/tài chính, không chỉ là UX.
- **Cách sửa:** để trống, hiển thị "Sổ quỹ: {expectedCash}" dưới input; chỉ cho chốt khi đã nhập tay.

---

## 4. P1 — Ma sát trong luồng nghiệp vụ

### P1-7. Máy trạng thái bị phơi ra thành 4 nút ngang hàng

- **Vị trí:** `PosOrdersPage.jsx:884-924`
- **Hiện trạng:** "Chuyển: Thực hiện dịch vụ / Chờ trả hàng / Đã trả hàng / Đã hủy" cùng kích thước, cùng cấp bậc, không gate theo trạng thái hiện tại.
- **Hệ quả:** nhân viên có thể nhảy cóc sang "Chờ trả hàng" khi còn dòng Kg = 0 hoặc sang "Đã trả hàng" khi chưa thu tiền → chỉ nhận lỗi từ backend. UX kiểu "error-driven".
- **Đề xuất:** hiển thị **một CTA "Bước tiếp theo"** theo state machine (Nhận đồ → Thực hiện dịch vụ → Chờ trả hàng → Thu tiền & Trả đồ), các chuyển không phải bước kế tiếp đưa vào menu "Thao tác khác". Vô hiệu hoá bước tiếp theo khi `ConChoCanKg = true` kèm tooltip giải thích.

### P1-8. Nút huỷ chuyến giao quá nặng ký, không xác nhận

- **Vị trí:** `ShipperDashboardPage.jsx:286-301`
- **Hiện trạng:** "Giao thất bại / hẹn lại" là `evo-btn-danger` full-width, ngang hàng "Giao thành công", không có bước xác nhận.
- **Ảnh hưởng:** trên điện thoại, một lần chạm nhầm là chuyến bị đánh dấu thất bại, ảnh hưởng KPI và lịch hẹn lại.
- **Đề xuất:** đổi sang `evo-btn-secondary` (outline) + `ConfirmDialog` trước khi gọi API; giữ nguyên form nhập lý do.

### P1-9. Không có tổng tiền dính đáy khi lập đơn

- **Vị trí:** `PosCreateOrderPage.jsx:882-909`
- **Hiện trạng:** khối "Tổng tạm tính" và nút "Xác nhận Lập Đơn Giặt" nằm cuối cột phải; trên mobile là cuối toàn trang, sau phần chọn dịch vụ + giỏ + thông tin khách + giao nhận.
- **Đề xuất:** sticky bar ở mobile hiển thị `Tổng tạm tính` + nút xác nhận, cập nhật realtime khi thêm/bớt dịch vụ; ẩn khi đã ở cuối trang.

### P1-10. Ô nhập tiền không format nghìn

- **Vị trí:** `PosShiftsPage.jsx:255-267` (tiền mặt chốt ca), `PosInventoryPage.jsx:383-395` (đơn giá nhập), `PosOrdersPage.jsx:1395-1405` (mức bồi thường)
- **Hiện trạng:** `type="number"` thô, hiển thị `1250000`.
- **Ảnh hưởng:** dễ thiếu/thừa số 0 — lỗi tốn kém nhất trong POS.
- **Đề xuất:** `inputMode="numeric"`, hiển thị `1.250.000` khi blur/không focus, giữ giá trị thô khi gửi API. Có thể tách component `MoneyInput`.

### P1-11. Input 14px gây auto-zoom trên iOS ⚠️

- **Vị trí:** `index.css:55-57` (`.evo-input` dùng `text-sm`)
- **Hiện trạng:** Safari iOS tự zoom trang khi focus input có font-size < 16px.
- **Ảnh hưởng:** shipper thao tác trên điện thoại bị nhảy layout sau mỗi lần chạm ô nhập.
- **Đề xuất:** `text-base sm:text-sm` cho input, hoặc thêm rule `@media (max-width: 640px) { .evo-input { font-size: 16px; } }`.

### P1-12. Bảng co cột thay vì cuộn ngang

- **Vị trí:** `CustomersPage.jsx:299-390` và 9 bảng khác (`PosShiftsPage`, `OwnerStaffAuditPage`, `OwnerShiftsPage`, `OwnerServicesPage`, `OwnerInventoryPage` ×3, `OwnerIncidentsOverduePage`)
- **Hiện trạng:** có `overflow-x-auto` nhưng `table w-full` khiến cột bị bóp, địa chỉ/ghi chú nhồi thành nhiều dòng trên mobile.
- **Đề xuất:** `className="w-full min-w-[880px] text-left text-sm"` (giá trị tuỳ số cột), thêm `whitespace-nowrap` cho cột số/tiền.

### P1-13. Bảng đơn không tự cập nhật

- **Vị trí:** `PosOrdersPage.jsx:151-192`
- **Hiện trạng:** chỉ có nút "Làm mới"; dữ liệu có thể cũ vài phút mà nhân viên không biết.
- **Đề xuất:** polling 30s (dừng khi `document.hidden`) hoặc hiển thị "Cập nhật cách đây x phút" cạnh nút Làm mới.

### P1-14. Header quá chật ở 640–820px ⚠️

- **Vị trí:** `AppLayout.jsx:177-402`
- **Hiện trạng:** từ `sm` (640px) hiển thị đồng thời brand + search 224px + pill ca + pill tài khoản trong hàng cao 60px. Cộng sơ bộ ≈ 700px nội dung tại breakpoint 640–760px.
- **Đề xuất:** test 768px; nếu tràn thì gate search/tài khoản ở `lg:`, hoặc ẩn text brand ở `md`.

### P1-15. Trạng thái tải/trống/lỗi không đồng nhất

- **Vị trí:** `App.jsx:16-21` (loading dùng `bg-slate-50` lệch tông, chỉ text), `App.jsx:37` (`HomeRedirect` trả `null` → nháy trắng), các trang khác dùng "Đang tải…" dạng text.
- **Thiếu:** `ErrorBoundary` — một lỗi runtime là trắng trang, không có đường phục hồi.
- **Đề xuất:** tách `PageLoader`, `EmptyState`, `ErrorState` dùng chung; bọc `<ErrorBoundary>` quanh `<Routes>`.

### P1-16. Tài khoản demo lộ mật khẩu trên UI

- **Vị trí:** `LoginPage.jsx:6-25, 144-169`
- **Hiện trạng:** hiển thị `chutiem / 123456` cho cả 3 vai trò.
- **Đề xuất:** giữ cho buổi bảo vệ nhưng gate bằng `import.meta.env.DEV` để không lọt vào bản build production.

---

## 5. P2 — Design system & Accessibility

### P2-17. Ba nguồn sự thật mâu thuẫn

| Hạng mục  | `MASTER.md`     | `index.css`     | Code thực tế                  |
| ----------- | ----------------- | ----------------- | ------------------------------- |
| Primary     | `#1E40AF`       | `#0369A1`       | `#0369A1` (hardcode)          |
| Background  | `#F8FAFC`       | `#EEF4FA`       | `#EEF4FA` (hardcode)          |
| Body font   | Fira Sans         | Plus Jakarta Sans | Plus Jakarta Sans               |
| Nút chính | Amber `#D97706` | Xanh `#0369A1`  | Gradient `#0369A1 → #0E7490` |

Ngoài ra: token `--color-*` chỉ được dùng cho `body` và `:focus-visible`; toàn bộ component **hardcode 759 giá trị hex**.

**Đề xuất:** chuyển sang Tailwind v4 `@theme`:

```css
@theme {
  --color-primary: #0369A1;
  --color-primary-soft: #E0F2FE;
  --color-surface: #FFFFFF;
  --color-canvas: #EEF4FA;
  --color-border: #D8E4F0;
  --color-ink: #0F172A;
}
```

rồi thay dần `bg-[#0369A1]` → `bg-primary`, `border-[#D8E4F0]` → `border-border`. Cập nhật `MASTER.md` theo palette đang dùng (hoặc ngược lại, nhưng phải chọn một).

### P2-18. Typography nghiêng về mật độ hơn khả năng đọc

- Thống kê: `text-xs` **294**, `text-sm` **169**, `text-base` **30**, `text-lg` **2**.
- 12px chiếm đa số cho cả nội dung chính (tên khách, trạng thái, phí). POS đặt xa 50–70cm trên tablet 1366×768 → khó đọc.
- **Đề xuất:** nội dung chính 14px (`text-sm`), metadata 12px, số tiền quan trọng ≥ 16px và dùng `font-data`.

### P2-19. Trường bắt buộc chỉ có dấu `*` thị giác

- **Vị trí:** `PosCreateOrderPage.jsx:660, 676, 710`; `CustomersPage.jsx:436, 454`
- **Hiện trạng:** 80 field nhưng **0** lần dùng `aria-required` / `aria-invalid` / `aria-describedby`.
- **Hệ quả:** screen reader không biết field bắt buộc; lỗi validate chỉ hiện ở banner đầu trang, không gắn với field gây lỗi.
- **Đề xuất:** thêm `required`, `aria-invalid`, `aria-describedby` trỏ tới thông báo lỗi của field; focus field lỗi đầu tiên khi submit thất bại.

### P2-20. Trạng thái filter không được công bố

Các pill tab (`PosOrdersPage.jsx:654`, `ShipperDashboardPage.jsx:107`, `CustomersPage.jsx:266`, `PosCreateOrderPage.jsx:360`) chỉ đổi màu. Thêm `aria-pressed={active}` hoặc dùng `role="tablist"/"tab"` + `aria-selected` nếu muốn ngữ nghĩa tab thật.

### P2-21. Contrast chưa đạt ở một số cặp màu

Đo bằng công thức WCAG 2.x:

| Foreground              | Background  |        Tỷ lệ | Ngưỡng | Kết luận                  |
| ----------------------- | ----------- | -------------: | -------: | --------------------------- |
| `#94A3B8` (slate-400) | `#FFFFFF` | **2.56** | 3.0 (UI) | ❌ icon xoá giỏ           |
| `#64748B` (slate-500) | `#EEF4FA` | **4.30** |      4.5 | ❌ text phụ trên nền app |
| `#64748B` (slate-500) | `#F5F9FD` |           4.50 |      4.5 | ⚠️ sát ngưỡng          |
| `#64748B` (slate-500) | `#FFFFFF` |           4.76 |      4.5 | ✅                          |
| `#B45309` (amber)     | `#FFFBEB` |           4.84 |      4.5 | ✅                          |
| `#0E7490` (cyan)      | `#ECFEFF` |           5.15 |      4.5 | ✅                          |
| `#FFFFFF`             | `#0369A1` |           5.93 |      4.5 | ✅                          |
| `#FFFFFF`             | `#047857` |           5.48 |      4.5 | ✅                          |
| `#FFFFFF`             | `#BE123C` |           6.29 |      4.5 | ✅                          |

**Đề xuất:** dùng `slate-600` thay `slate-500` cho text phụ trên nền màu; icon phụ dùng `slate-500` trở lên.

### P2-22. Hai implementation modal khác nhau

`Modal` có scroll-lock, focus trap, restore focus, click-outside. `ReceiptPrintModal` tự viết lại và thiếu toàn bộ. Nên refactor `ReceiptPrintModal` dùng `Modal` với `maxWidth` và footer chứa nút In.

### P2-23. Chi tiết nhỏ khác

- H1 không đồng nhất: `text-2xl` (Owner, Customers), `text-2xl → 3xl` (POS Orders), `text-xl` (Shipper).
- Không cập nhật `document.title` theo route.
- `Modal` thiếu `aria-describedby`, background không `inert` (screen reader còn đọc được nội dung phía sau).
- Kết quả tra cứu SĐT của Chủ tiệm điều hướng sang `/pos` — đổi phân hệ mà không báo trước.
- `ConfirmDialog` khi `loading` vẫn hiện nút X nhưng `onClose` là `undefined` → bấm không có phản hồi.

---

## 6. Đối chiếu WCAG 2.2 Level AA

| Tiêu chí                       | Trạng thái | Ghi chú                                                                       |
| -------------------------------- | ------------ | ------------------------------------------------------------------------------ |
| 1.1.1 Non-text Content           | ⚠️         | Nút xoá giỏ thiếu nhãn; 21/22 nút icon còn lại đạt                   |
| 1.3.1 Info and Relationships     | ⚠️         | `<th scope="col">` tốt; filter pill thiếu trạng thái                     |
| 1.4.3 Contrast (Minimum)         | ❌           | slate-400 icon 2.56; slate-500 trên nền app 4.30                             |
| 1.4.4 Resize Text                | ✅           | Dùng rem/utility                                                              |
| 1.4.10 Reflow                    | ⚠️         | Bảng co cột thay vì scroll ngang                                            |
| 1.4.11 Non-text Contrast         | ❌           | Icon xoá giỏ dưới 3:1                                                      |
| 2.1.1 Keyboard                   | ⚠️         | Dropdown SĐT không có ↑/↓; phần còn lại tốt                           |
| 2.1.2 No Keyboard Trap           | ✅           | Modal trap đúng, Esc thoát được                                          |
| 2.4.3 Focus Order                | ❌           | Drawer mobile không đưa focus vào                                          |
| 2.4.7 Focus Visible              | ✅           | `:focus-visible` toàn cục + ring từng component                           |
| 2.5.8 Target Size (Minimum 24px) | ❌           | Pill `px-2 py-0.5 text-xs` ≈ 20px cao (nút "+4h/+24h/+48h", nút "Đóng") |
| 3.3.1 Error Identification       | ⚠️         | Lỗi ở banner, không gắn field                                              |
| 3.3.2 Labels or Instructions     | ✅           | `sr-only` label dùng đúng chỗ                                            |
| 4.1.2 Name, Role, Value          | ⚠️         | Pill tab thiếu `aria-pressed`                                               |
| 4.1.3 Status Messages            | ✅           | `role="alert"` / `role="status"` + `aria-live`                           |

---

## 7. Ma trận responsive

| Breakpoint | Khu vực                  | Rủi ro                                                                                  | Mức            |
| ---------- | ------------------------- | ---------------------------------------------------------------------------------------- | --------------- |
| 375px      | Header                    | Search 160px + hamburger + logo icon — chật nhưng dùng được; ẩn ca & tài khoản | Thấp           |
| 375px      | Bảng khách hàng 8 cột | Co cột, chữ nhồi dòng                                                                | Cao             |
| 375px      | Lập đơn                | Phải cuộn qua 4 khối mới thấy tổng tiền                                           | Cao             |
| 375px      | Chi tiết đơn           | Modal `max-h-92vh`, thanh trạng thái 4 nút wrap thành 2 hàng                      | Trung bình     |
| 768px ⚠️ | Header                    | Brand + search + pill ca + pill user ≈ 700px trong 1 hàng 60px                         | Cao (cần test) |
| 768px      | Điều hướng chính     | Nav ngang chỉ hiện từ `lg` (1024px) → iPad phải dùng hamburger                   | Trung bình     |
| 1024px     | POS Orders                | Kanban 2 cột + card 1 cột trong mỗi cột (xl mới 2) — hơi thoáng                  | Thấp           |
| 1440px     | Toàn hệ thống          | `max-w-[1440px]` căn giữa, ổn                                                       | Thấp           |

---

## 8. Lộ trình đề xuất

### Đợt 1 — Quick wins (≈ 2–3 giờ)

- [ ] P0-1 sửa `<title>` mojibake
- [ ] P0-2 chặn Esc đóng 2 modal
- [ ] P0-3 click-outside + Esc cho dropdown SĐT
- [ ] P0-4 scroll-lock + focus cho drawer
- [ ] P0-5 `aria-label` + tăng vùng chạm nút xoá giỏ
- [ ] P0-6 bỏ prefill tiền chốt ca
- [ ] P2-23 thay `slate-500` bằng `slate-600` ở text phụ trên nền màu

### Đợt 2 — Luồng POS (≈ 1 ngày)

- [ ] P1-7 stepper trạng thái đơn
- [ ] P1-8 hạ cấp + xác nhận nút giao thất bại
- [ ] P1-9 sticky tổng tiền mobile
- [ ] P1-10 `MoneyInput` có format nghìn
- [ ] P1-12 `min-w` cho 10 bảng
- [ ] P1-15 `PageLoader` / `EmptyState` / `ErrorBoundary`

### Đợt 3 — Nền tảng (≈ 2–3 ngày)

- [ ] P2-17 gom token vào `@theme`, thay hex theo từng module
- [ ] P2-18 nâng cỡ chữ nội dung chính
- [ ] P2-19 ngữ nghĩa form (`required`, `aria-invalid`, focus lỗi đầu tiên)
- [ ] P2-20 `aria-pressed` cho filter
- [ ] P2-22 gộp 2 modal
- [ ] P2-23 đồng nhất H1 + `document.title` theo route

---

## 9. Kịch bản kiểm thử sau khi sửa

**Visual (375 / 768 / 1024 / 1440):**

1. Header không tràn ngang, không che nội dung khi scroll.
2. Bảng khách hàng cuộn ngang được, không bóp cột.
3. Lập đơn trên mobile: tổng tiền luôn thấy khi thêm dịch vụ.
4. Chi tiết đơn: 4 nút trạng thái không vỡ layout.

**Keyboard-only:**

5. Tab từ đầu trang → skip-link xuất hiện.
6. Mở drawer → focus vào mục đầu tiên; Tab không thoát ra ngoài; Esc đóng và trả focus về hamburger.
7. Dropdown SĐT: ↑/↓ chọn kết quả, Enter mở đơn, Esc đóng.
8. Modal chi tiết → Tab quẩn trong modal; Esc đóng đúng 1 modal.

**Screen reader (NVDA / VoiceOver):**

9. Nút xoá giỏ đọc "Xoá dịch vụ … khỏi giỏ".
10. Field bắt buộc đọc "bắt buộc"; submit thiếu dữ liệu đọc được lỗi gắn với field.
11. Pill filter đọc trạng thái đã chọn.

**iOS Safari:**

12. Focus ô nhập không làm trang zoom.
13. Drawer không làm nền trượt.

---

## 10. Phụ lục

### A. Số liệu đo được

| Chỉ số                                                           |                                    Giá trị |
| ------------------------------------------------------------------ | -------------------------------------------: |
| File JSX/JS/CSS                                                    |                                           24 |
| Tổng dòng                                                        |                                      ~10.900 |
| Giá trị màu hex hardcode                                        |                                          759 |
| Lần dùng `text-xs` / `text-sm` / `text-base` / `text-lg` |                           294 / 169 / 30 / 2 |
| `<table>`                                                        |                                           10 |
| `<button>`                                                       |                                          112 |
| Field nhập liệu                                                  |                                           80 |
| `aria-label`                                                     |                                           22 |
| `aria-required` / `aria-invalid` / `aria-describedby`        |                                            0 |
| `dark:` variant                                                  |                                            0 |
| Dialog implementation                                              | 3 (`Modal`, `ReceiptPrintModal`, drawer) |

### B. File đã rà soát

`App.jsx`, `main.jsx`, `index.css`, `index.html`, `api/client.js`, `context/AuthContext.jsx`, `utils/format.js`, `components/AppLayout.jsx`, `components/Modal.jsx`, `components/ConfirmDialog.jsx`, `components/ReceiptPrintModal.jsx`, `pages/LoginPage.jsx`, `pages/CustomersPage.jsx`, `pages/pos/PosOrdersPage.jsx`, `pages/pos/PosCreateOrderPage.jsx`, `pages/pos/PosShiftsPage.jsx`, `pages/pos/PosInventoryPage.jsx`, `pages/owner/OwnerDashboardPage.jsx`, `pages/owner/OwnerInventoryPage.jsx`, `pages/owner/OwnerServicesPage.jsx`, `pages/owner/OwnerShiftsPage.jsx`, `pages/owner/OwnerStaffAuditPage.jsx`, `pages/owner/OwnerIncidentsOverduePage.jsx`, `pages/owner/OwnerRoutes.jsx`, `pages/shipper/ShipperDashboardPage.jsx`, `design-system/evo-laundry/MASTER.md`.

### C. Quy ước mức độ

| Mức         | Định nghĩa                                                                          |
| ------------ | -------------------------------------------------------------------------------------- |
| **P0** | Lỗi rõ ràng, tái hiện được, ảnh hưởng trực tiếp thao tác hoặc dữ liệu |
| **P1** | Ma sát làm chậm/ dễ sai trong luồng chính                                        |
| **P2** | Nhất quán, maintainability, a11y polish                                              |
