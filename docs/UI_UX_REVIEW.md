# Báo cáo Đánh giá UI/UX — EVO Laundry

| Thông tin                  | Giá trị                                                                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Dự án**                  | EVO Laundry — Hệ thống Quản lý Vận hành & POS                                                                                                                                              |
| **Phạm vi**                | Toàn bộ `frontend/src` (27 file, 11.761 dòng) + `design-system/evo-laundry/MASTER.md`                                                                                                      |
| **Ngày đánh giá**          | 04/12/2026 — bản cập nhật (bản gốc: 03/12/2026)                                                                                                                                            |
| **Phương pháp**            | Rà soát toàn bộ mã nguồn + chạy `npm run build` (Vite 8.3.8); kế thừa các phép đo live, ảnh chụp 390/768/1024/1440px và lượt quét axe-core WCAG 2.2 AA của bản 03/12                             |
| **Trạng thái build**       | ✅ Pass — 2.184 module, JS 563,21 kB (146,52 kB gzip), CSS 64,31 kB (11,05 kB gzip), 3,56 s                                                                                                 |
| **Điểm tổng**              | **8,6 / 10** (bản 03/12: 8,0 — 14 mục đã khắc phục hoàn toàn, 5 mục còn một phần, xem §7)                                                                                                 |

---

## 1. Tóm tắt điều hành

Chỉ trong một ngày kể từ bản đánh giá trước, phần lớn vấn đề P0/P1 đã được xử lý thật trong mã nguồn, không chỉ ghi nhận: phân trang phía server đã có ở khách hàng / kho / ca / đơn; biểu đồ mobile đã tự cuộn về mốc mới nhất; tra cứu SĐT đã giới hạn 8 kết quả; drawer đã khoá scroll nền; token màu đã được tiêu thụ thực sự.

Sau khi đối chiếu lại từng dòng mã, các điểm còn mở tập trung vào **bốn nhóm**:

1. **Thông điệp trạng thái chưa được đọc lên** — xác nhận tạo đơn thành công là thông báo quan trọng nhất của toàn ứng dụng nhưng vẫn là `<div>` trần, không có `role="status"`.
2. **Khả năng đọc ở khoảng cách quầy** — 331 lần `text-xs`, 13 lần `text-[11px]`, 6 lần `text-[10px]`; nhãn form và metadata bảng vẫn 10–12px.
3. **Design system chưa được "đóng gói"** — token đã dùng nhiều, nhưng vẫn còn 4 kiểu nút "primary" khác nhau và 5 cỡ nút icon khác nhau.
4. **Chi tiết dễ vỡ khi mở rộng** — logic tab `'Chờ cân Kg'` có nhánh chết, prop `zIndexClass` không tồn tại, badge `py-0.2` gần như không có padding dọc.

Không có lỗi nào khiến giao diện không dùng được. Đây là bản review của một sản phẩm đã ổn định, tập trung vào độ bền và chất lượng cảm nhận.

### Scorecard theo khu vực

| Khu vực                                      | Điểm | Nhận xét ngắn                                                                 |
| -------------------------------------------- | ---: | ----------------------------------------------------------------------------- |
| Kiến trúc thị giác & nhận diện               |  9,0 | Palette băng–cobalt–cyan, pill nav và floating header rất nhất quán           |
| Luồng nghiệp vụ POS                          |  9,0 | Stepper trạng thái, sticky tổng tiền, MoneyInput, chặn trả đồ khi chưa thu tiền |
| Responsive                                   |  8,0 | Phân trang và chart mobile đã sửa; bảng dữ liệu lớn trên mobile vẫn cần cải thiện |
| Accessibility                                |  8,5 | Nền tảng tốt, đã xử lý nguyên nhân các lỗi axe của bản trước; còn status message và tap target |
| Trạng thái hệ thống (loading/empty/error)    |  9,0 | ErrorBoundary, skeleton, empty state, "Tải thêm" đồng nhất                    |
| Design system & maintainability              |  8,5 | Hex hardcode giảm từ 725 → 59; `bg-primary` từ 0 → 28 lần                     |
| Microcopy tiếng Việt                         |  9,0 | Tự nhiên, đúng thuật ngữ nghiệp vụ, hướng dẫn rõ                             |

---

## 2. Điểm mạnh nên giữ

- **Phân trang phía server đã phủ rộng:** `CustomersPage.jsx:82` (`limit=25`), `OwnerInventoryPage.jsx:106` (phiếu nhập), `PosShiftsPage.jsx:55`, `OwnerShiftsPage.jsx:66`, `PosOrdersPage.jsx:200` (`limit=24`) — tất cả đều có nút "Tải thêm" và `hasMore`. Đây là thay đổi có tác động lớn nhất so với bản trước.
- **Biểu đồ mobile đã đúng:** `OwnerDashboardPage.jsx:28-32` tự đặt `scrollLeft` về cuối sau mỗi lần đổi dữ liệu/chế độ, và cả hai `<svg>` đã có `role="group"` (`:157`, `:466`) — hết lỗi `nested-interactive`.
- **Tra cứu SĐT có biên:** `AppLayout.jsx:141-146` gọi `limit=8` và `.slice(0, 8)` phòng thủ — không còn 307 `role="option"`.
- **Drawer mobile khoá scroll nền:** `AppLayout.jsx:59-65` lưu/khôi phục `document.body.style.overflow` đúng cách.
- **Modal là native `<dialog>`:** `Modal.jsx:83-102` — top-layer thật, `::backdrop`, `onCancel`, lưu và trả focus (`:27`, `:55-61`).
- **Mọi vùng bảng cuộn ngang đều truy cập được bằng bàn phím:** 11 bảng + 2 vùng cuộn danh sách + 1 biểu đồ đều có `role="region"` + `tabIndex={0}` + `aria-label` (ví dụ `CustomersPage.jsx:446-451`, `PosShiftsPage.jsx:393-398`, `PosInventoryPage.jsx:417,461`).
- **MoneyInput đúng chuẩn POS:** `MoneyInput.jsx:19-28` — hiển thị có dấu phân cách khi blur, trả về chuỗi số khi focus.
- **Phiếu K80:** `@media print` chỉ in `#k80-receipt-print`, khổ 80mm, đầy đủ mã đơn / khách / SĐT / dịch vụ / giờ hẹn (`index.css:167-208`, `ReceiptPrintModal.jsx`).
- **Microcopy nghiệp vụ chính xác:** "Chờ cân Kg", "KHÔNG THU TIỀN HỘ (0đ)", "Sổ quỹ hiện tại… vui lòng tự đếm két", cảnh báo trần bồi thường 10×.
- **Đã bỏ tick mặc định "Trả đồ ngay":** `PosOrdersPage.jsx:105` dùng `useState(false)` — không còn nguy cơ đổi trạng thái ngoài ý muốn.

---

## 3. Ưu tiên cao (P1)

### P1-1. Xác nhận tạo đơn thành công không được đọc lên

- **Vị trí:** `pages/pos/PosCreateOrderPage.jsx:355`.
- **Hiện trạng:** khối "Đã tạo thành công đơn {MaDonGiat}…" là `<div>` thường, không có `role="status"` / `aria-live`. Đây là thông báo quan trọng nhất trong toàn bộ luồng nghiệp vụ.
- **Ảnh hưởng:** người dùng screen reader bấm "Xác nhận Lập Đơn Giặt" và không nhận được bất kỳ phản hồi nào; phải tự dò lại trang.
- **Cách sửa:**

```jsx
<div
  role="status"
  aria-live="polite"
  tabIndex={-1}
  ref={createdBannerRef}
  className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 ..."
>
```

Sau khi submit thành công, gọi `createdBannerRef.current?.focus()` để vừa đọc vừa đưa tiêu điểm về đúng chỗ.

### P1-2. Typography nghiêng về mật độ hơn khả năng đọc

- **Thống kê toàn `frontend/src` (04/12):** `text-xs` **331**, `text-[11px]` **13**, `text-[10px]` **6**, `text-sm` **191**, `text-base` **47**.
- **Ảnh hưởng:** nhãn form, tên khách, ghi chú và metadata bảng đều 12px. Trên tablet quầy cách 50–70 cm, đây là ngưỡng rất khó đọc liên tục trong ca 5 tiếng.
- **Đề xuất thang chữ tối thiểu:**
  - Nội dung chính (tên khách, tên dịch vụ, ghi chú): **14px**.
  - Nhãn form và nhãn cột: **13px**, `font-semibold`.
  - Metadata phụ (mã đơn, timestamp): **12px** là sàn.
  - Số tiền quan trọng: **≥16px** + `font-data`.
  - Loại bỏ `text-[10px]` khỏi UI tương tác (chỉ giữ trong phiếu in K80 nếu cần).

### P1-3. Thanh submit dính không giải thích được vì sao bị chặn

- **Vị trí:** `pages/pos/PosCreateOrderPage.jsx:1036-1081` (nút submit + sticky bar mobile).
- **Hiện trạng:** chỉ dựa vào `required` và `min="0.1"` của trình duyệt. Khi thiếu trường, trình duyệt tự nhảy tới ô lỗi (có thể nằm ngoài màn hình), thanh dính không hiển thị lý do.
- **Đề xuất:** thêm một khối tóm tắt lỗi nhỏ ngay trên thanh dính, có `aria-live="polite"`, liệt kê các trường còn thiếu và focus vào trường lỗi đầu tiên khi submit thất bại. Giữ nguyên validate native làm lớp dự phòng.

### P1-4. Kích thước vùng chạm và nút icon chưa đồng nhất

- **Bằng chứng:** nút icon và vùng chạm tồn tại với 5 công thức khác nhau — 28px (`PosCreateOrderPage.jsx:623,644`), 32px (`PosInventoryPage.jsx:355`, link SĐT `CustomersPage.jsx:485`), 36px (`Modal.jsx:126`), `p-2` (`AppLayout.jsx:244,630`), `p-2.5` (`PosCreateOrderPage.jsx:557`).
- **Đánh giá WCAG:** ngưỡng AA 2.5.8 là **24×24px** — các nút 28–36px **đều đạt AA**. Tuy nhiên tại quầy giặt (tay ướt, có thể đeo găng) khuyến nghị **44px**.
- **Đề xuất:** tạo `.evo-icon-btn` = `min-h-[40px] min-w-[40px]` desktop, `44px` cho vùng cảm ứng; thay toàn bộ nút icon rời rạc.

---

## 4. Ma sát trung bình (P2)

### P2-5. Bốn kiểu "nút primary" cùng tồn tại

- `.evo-btn-primary` (`index.css:76`) · gradient `from-primary to-cyan-ink` (`PosOrdersPage.jsx:714`, `PosCreateOrderPage.jsx:1039`) · emerald (`PosCreateOrderPage.jsx:372`) · sky outline (`CustomersPage.jsx:434`).
- **Ảnh hưởng:** mỗi lần thêm màn hình mới sẽ sinh thêm một biến thể; người dùng khó phân biệt đâu là hành động chính.
- **Đề xuất:** thêm `.evo-btn-gradient` và `.evo-btn-sky` vào `index.css`, sau đó thay các chỗ hardcode.

### P2-6. Thông báo thành công hiển thị ngoài tầm mắt

- **Vị trí:** `PosInventoryPage.jsx:190`, `PosShiftsPage.jsx:185`, `OwnerServicesPage.jsx:229`, `OwnerInventoryPage.jsx:356`.
- **Hiện trạng:** khối `role="status"` nằm đầu trang, trong khi thao tác xảy ra ở cuối trang dài — thông điệp được đọc nhưng người dùng không nhìn thấy.
- **Đề xuất:** toast gần vị trí thao tác, hoặc `scrollIntoView()` + focus banner sau khi thành công.

### P2-7. Header bảng chỉ dính ở một trang

- **Hiện trạng:** `CustomersPage.jsx:453` đã có `sticky top-0 z-10`; 10 bảng còn lại (`PosShiftsPage.jsx:400`, `OwnerShiftsPage.jsx`, `OwnerServicesPage.jsx`, `OwnerInventoryPage.jsx` ×4, `OwnerStaffAuditPage.jsx` ×2, `OwnerIncidentsOverduePage.jsx`) chưa có.
- **Ảnh hưởng:** khi cuộn danh sách dài, người dùng mất tên cột.
- **Đề xuất:** áp dụng cùng pattern `sticky top-0 z-10 bg-surface-subtle` cho toàn bộ `<thead>`.

### P2-8. Header chật ở màn 360px

- **Vị trí:** `AppLayout.jsx:235-292`.
- **Hiện trạng:** hamburger + logo + ô tìm kiếm `w-40` + pill ca cùng tranh chỗ. Ở 360px gần như không còn khoảng thở.
- **Đề xuất:** dưới `sm`, thu gọn ô tìm kiếm thành nút icon mở popover; ẩn phần giờ của pill ca (đã ẩn ở `<xl`, cần ẩn thêm phần chữ ở `<sm`).

### P2-9. `text-slate-500` trên nền canvas thiếu dư địa tương phản

- **Số liệu:** `#64748B` trên trắng ≈ **4,75:1** (đạt AA, không dư địa); trên `#EEF4FA` ≈ **4,3:1** — **trượt** ngưỡng 4,5:1 cho chữ thường.
- **Đề xuất:** với chữ đặt trực tiếp trên `bg-canvas`, dùng `text-slate-600` trở lên; giữ `slate-500` chỉ cho icon hoặc chữ trên nền trắng.

### P2-10. Hai nguồn trạng thái chồng chéo cho bộ lọc "chờ cân"

- **Vị trí:** `PosOrdersPage.jsx:30-37` (không có `'Chờ cân Kg'` trong `STATUS_TABS`) nhưng `:56` (`matchesStatusTab`), `:65` (`initialWaitingWeight`), `:173` (xóa `tab`), `:198` (gửi lên API) đều dùng chuỗi này; đồng thời URL còn dùng `choCan=1`.
- **Hiện trạng:** chưa gây lỗi hiển thị, nhưng tồn tại **nhánh chết**: `next.get('tab') === 'Chờ cân Kg'` không bao giờ đúng vì `handleSelectTab` không set giá trị này. Hai cơ chế (`tab` và `choCan`) cùng mô tả một bộ lọc.
- **Đề xuất:** chọn một nguồn sự thật — giữ `choCan=1` cho toggle và bỏ nhánh `'Chờ cân Kg'`, hoặc biến nó thành tab thật trong `STATUS_TABS`.

---

## 5. Polish (P3)

| # | Vấn đề | Vị trí | Cách sửa |
| - | ------ | ------ | -------- |
| P3-11 | Prop `zIndexClass="z-40"` không tồn tại trong `Modal` nên bị bỏ qua | `PosOrdersPage.jsx:1023` | Xoá prop (dialog đã ở top-layer) |
| P3-12 | Badge đếm dùng `py-0.2` ≈ 0,8px, trông bị cắt theo chiều dọc | `PosOrdersPage.jsx:754,781`, `AppLayout.jsx:512` | Đổi sang `py-0.5` |
| P3-13 | Thanh submit dính mobile thiếu safe-area inset | `PosCreateOrderPage.jsx:1049` | Thêm `padding-bottom: env(safe-area-inset-bottom)` |
| P3-14 | Bundle 1 chunk 563 kB, không code-splitting | `dist/assets/index-*.js` | `React.lazy` cho nhánh `/owner` (phần chart nặng nhất) |
| P3-15 | Nhãn biểu đồ `text-[10px]` dưới ngưỡng đọc | `OwnerDashboardPage.jsx:298`, `ReceiptPrintModal.jsx` (chỉ UI) | Nâng lên 11–12px |

---

## 6. Đối chiếu WCAG 2.2 Level AA

| Tiêu chí                         | Trạng thái | Ghi chú                                                                                     |
| -------------------------------- | ---------- | ------------------------------------------------------------------------------------------- |
| 1.1.1 Non-text Content           | ✅         | Link logo đã có `aria-label` ở mọi breakpoint (`AppLayout.jsx:251`)                          |
| 1.3.1 Info and Relationships     | ✅         | `<th scope="col">`, `aria-pressed` cho tab, `aria-labelledby` cho modal                      |
| 1.4.3 Contrast (Minimum)         | ⚠️         | Chưa quét lại axe; rà `text-slate-500` trên `bg-canvas` (~4,3:1)                            |
| 1.4.4 Resize Text                | ✅         | Dùng rem/utility                                                                             |
| 1.4.10 Reflow                    | ✅         | Không tràn ngang tại 390/768/1024/1280/1440                                                  |
| 1.4.11 Non-text Contrast         | ✅         | Không còn cặp màu dưới 3:1                                                                   |
| 2.1.1 Keyboard                   | ✅         | Chart có ↑/↓/Enter; mọi vùng cuộn ngang đã focus được                                        |
| 2.1.2 No Keyboard Trap           | ✅         | Modal trap đúng, Esc thoát được                                                              |
| 2.4.3 Focus Order                | ✅         | Drawer nhận focus và trả focus về hamburger                                                  |
| 2.4.7 Focus Visible              | ✅         | `:focus-visible` + ring từng component                                                       |
| 2.5.8 Target Size (Minimum 24px) | ✅         | Nhỏ nhất hiện tại 28px — đạt AA; khuyến nghị 44px cho ngữ cảnh quầy                          |
| 3.3.1 Error Identification       | ⚠️         | Có `aria-invalid` ở form chốt ca/bồi thường; form lập đơn chưa có tóm tắt lỗi (P1-3)         |
| 3.3.2 Labels or Instructions     | ✅         | Label đầy đủ, `sr-only` đúng chỗ                                                             |
| 4.1.2 Name, Role, Value          | ✅         | Logo có tên; menu "Thao tác khác" đã có `aria-haspopup="menu"` (`PosOrdersPage.jsx:1150`)     |
| 4.1.3 Status Messages            | ⚠️         | Xác nhận tạo đơn chưa có `role="status"` (P1-1)                                              |

---

## 7. Nhật ký khắc phục (03/12 → 04/12)

| # (bản trước) | Mục trước                                            | Trạng thái | Bằng chứng hiện tại                                                                 |
| ------------- | ---------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------- |
| P0-1          | Danh sách khách hàng & kho render toàn bộ            | ✅         | `CustomersPage.jsx:82` phân trang 25; `OwnerInventoryPage.jsx:106`; `PosOrdersPage.jsx:200` |
| P0-2          | Link logo mất tên dưới 1280px                         | ✅         | `AppLayout.jsx:251` — `aria-label="EVO Laundry — Trang chủ"`                          |
| P0-3          | Chart mobile cắt mất dữ liệu mới nhất                 | ✅         | `OwnerDashboardPage.jsx:28-32` cuộn về cuối; `role="group"` ở `:157`, `:466`          |
| P0-4          | KPI mobile bị cắt chữ (4/4 thẻ)                       | ✅         | `OwnerDashboardPage.jsx:1031` — `line-clamp-2`                                        |
| P0-5          | Header dính để lộ nội dung phía sau                    | ✅         | `AppLayout.jsx:232` — wrapper đã có `bg-canvas`                                       |
| P1-6          | Tra cứu SĐT trả về quá nhiều kết quả                   | ✅         | `AppLayout.jsx:141-146` — `limit=8` + `.slice(0, 8)`                                  |
| P1-7          | Ô ngày/giờ theo locale trình duyệt                     | ✅         | `PosCreateOrderPage.jsx:971-977` — hint `dd/mm/yyyy hh:mm`                            |
| P1-8          | "Trả đồ ngay" mặc định được tick                       | ✅         | `PosOrdersPage.jsx:105` — `useState(false)`                                           |
| P1-9          | Bảng dài thiếu header dính                             | ◐         | Đã sửa ở `CustomersPage.jsx:453`; 10 bảng còn lại chưa (xem P2-7)                     |
| P1-10         | Tap target dưới 24px                                  | ◐         | Link SĐT đã lên `min-h-[32px]` (`CustomersPage.jsx:485`); nút icon vẫn 28–32px (P1-4) |
| P1-11         | Typography quá nhỏ                                     | ◐         | Vẫn còn 331 `text-xs` (P1-2)                                                          |
| P1-12         | Kanban lệch cột                                        | ◐         | `PosOrdersPage.jsx:831` có nhánh xếp tầng khi cột "chờ cân" ít thẻ; chưa kiểm chứng trực quan |
| P1-13         | Empty state shipper quá sơ sài                         | ✅         | `ShipperDashboardPage.jsx:150-173` — icon + tiêu đề + giải thích + nút tải lại        |
| P1-14         | Kho: quá nhiều CTA primary, vùng cuộn không focus được | ✅         | `PosInventoryPage.jsx:402` còn 1 primary; `:417,461` đã có `tabIndex={0}` + `role`    |
| P1-15         | Drawer không khoá scroll nền                           | ✅         | `AppLayout.jsx:59-65`                                                                 |
| P1-16         | Sticky bar hiện "0đ" với dịch vụ Kg                    | ✅         | `PosCreateOrderPage.jsx:1064-1068` — hiển thị "Chờ cân Kg"                            |
| P2-18         | Token có nhưng không được dùng                         | ◐         | Hex hardcode giảm **725 → 59**; `bg-primary` **0 → 28** lần                           |
| P2-19         | Menu "Thao tác khác" thiếu `aria-haspopup`             | ✅         | `PosOrdersPage.jsx:1150`                                                              |
| P2-20         | Lỗi 404 favicon                                        | ✅         | `index.html:7-11` — favicon SVG dạng `data:` URI                                      |

Chú thích: ✅ đã xử lý · ◐ xử lý một phần / còn mục con mở.

---

## 8. Ma trận responsive

| Breakpoint | Khu vực           | Kết quả                                                                    | Mức        |
| ---------- | ----------------- | -------------------------------------------------------------------------- | ---------- |
| 360–390px  | Header            | Không tràn, nhưng hamburger + search + pill ca chen chật (P2-8)            | Trung bình |
| 390px      | Dashboard         | KPI hiển thị đủ 2 dòng; chart tự cuộn tới mốc mới nhất (đã sửa)            | Thấp       |
| 390px      | Bảng khách hàng   | Đã phân trang 25 dòng; bảng `min-w-[920px]`, có vùng cuộn focus được       | Trung bình |
| 390px      | Lập đơn           | Sticky tổng tiền hoạt động; hiển thị đúng "Chờ cân Kg"                     | Thấp       |
| 390px      | POS Orders        | Card 1 cột, dễ đọc                                                         | Thấp       |
| 390px      | Kho               | Phiếu nhập "Tải thêm"; 2 vùng cuộn nhận focus bằng Tab                     | Thấp       |
| 768px      | Header            | Vừa khít, nav ẩn → hamburger                                                | Thấp       |
| 1024px     | Header + nav      | Nav hiển thị đủ mục                                                         | Thấp       |
| 1280px     | Toàn hệ thống     | Brand text hiện, bố cục ổn                                                 | Thấp       |
| 1440px     | Toàn hệ thống     | `max-w-[1440px]` căn giữa, ổn                                              | Thấp       |

---

## 9. Lộ trình đề xuất

### Đợt 1 — Quick wins (≈ 1–2 giờ)

- [ ] P1-1 `role="status"` + focus cho banner tạo đơn thành công
- [ ] P3-11 xoá prop `zIndexClass` không tồn tại
- [ ] P3-12 `py-0.2` → `py-0.5`
- [ ] P3-13 safe-area inset cho thanh dính mobile
- [ ] P2-9 rà `text-slate-500` trên nền canvas

### Đợt 2 — Nhất quán design system (≈ 4–6 giờ)

- [ ] P2-5 thêm `.evo-btn-gradient`, `.evo-btn-sky`, thay 4 biến thể
- [ ] P1-4 thêm `.evo-icon-btn` (40/44px), thay 5 cỡ nút icon
- [ ] P2-7 `thead` sticky cho 10 bảng còn lại
- [ ] P2-6 chuyển success banner thành toast / scroll-into-view

### Đợt 3 — Đọc & nhập liệu tại quầy (≈ 1 ngày)

- [ ] P1-2 nâng thang chữ nội dung chính lên 13–14px
- [ ] P1-3 tóm tắt lỗi validate + focus trường lỗi đầu tiên
- [ ] P2-8 thu gọn ô tìm kiếm dưới `sm`
- [ ] P2-10 thống nhất một nguồn trạng thái cho bộ lọc "chờ cân"

### Đợt 4 — Hiệu năng (≈ 2–3 giờ)

- [ ] P3-14 `React.lazy` cho nhánh `/owner`, tách chunk chart
- [ ] P3-15 nâng cỡ nhãn biểu đồ

---

## 10. Kịch bản kiểm thử sau khi sửa

**Visual (360 / 390 / 768 / 1024 / 1440):**

1. Header không tràn ở 360px, không lộ nội dung qua khe phía trên khi cuộn.
2. Dashboard mobile: KPI đọc đủ 2 dòng; chart mở ở mốc mới nhất.
3. Khách hàng/kho: "Tải thêm" hoạt động, không render toàn bộ.
4. Nhãn form và metadata bảng đọc được ở khoảng cách 60–70 cm.

**Keyboard-only:**

5. Tab từ đầu trang → skip-link xuất hiện.
6. Mở drawer → focus vào mục đầu; Esc đóng, trả focus về hamburger; nền không cuộn.
7. Dropdown SĐT: ↑/↓ chọn, Enter mở đơn, Esc đóng, click-outside đóng, tối đa 8 kết quả.
8. Modal chi tiết → In K80 → Esc chỉ đóng phiếu in.
9. Mọi vùng cuộn ngang nhận focus bằng Tab và cuộn được bằng phím mũi tên.

**Screen reader (NVDA / VoiceOver):**

10. Logo đọc "EVO Laundry — Trang chủ" ở mọi breakpoint.
11. Tạo đơn thành công → thông báo "Đã tạo thành công đơn …" được đọc tự động.
12. Tab filter đọc trạng thái đã chọn (`aria-pressed`).
13. Nút xoá giỏ đọc "Xóa dịch vụ … khỏi giỏ".

**Nghiệp vụ:**

14. Thêm dịch vụ Kg → sticky bar hiện "Chờ cân Kg", không hiện "0đ" trần.
15. Thu tiền không tick "Trả đồ ngay" → đơn giữ trạng thái Chờ trả hàng.
16. Submit thiếu trường → thấy tóm tắt lỗi ngay trên thanh dính và focus đúng ô.

---

## 11. Phụ lục

### A. Số liệu hiện tại (đo 04/12 trên mã nguồn)

| Chỉ số                                                    |     Giá trị |
| --------------------------------------------------------- | ----------: |
| File `.jsx/.js/.css` trong `frontend/src`                  |          27 |
| Tổng dòng                                                  |      11.761 |
| Giá trị hex hardcode                                       |          59 |
| `bg-primary`                                               |          28 |
| `text-xs` / `text-[11px]` / `text-[10px]`                  | 331 / 13 / 6 |
| `text-sm` / `text-base`                                    |     191 / 47 |
| `<table>` / `<button>`                                     |      11 / 126 |
| Bundle JS (gzip)                                           | 563,21 kB (146,52 kB) |
| Thời gian build                                            |      3,56 s |

### B. File đã rà soát

`App.jsx`, `main.jsx`, `index.css`, `index.html`, `api/client.js`, `context/AuthContext.jsx`, `utils/format.js`, `components/AppLayout.jsx`, `components/Modal.jsx`, `components/ConfirmDialog.jsx`, `components/ReceiptPrintModal.jsx`, `components/PageState.jsx`, `components/ErrorBoundary.jsx`, `components/MoneyInput.jsx`, `pages/LoginPage.jsx`, `pages/CustomersPage.jsx`, `pages/pos/PosOrdersPage.jsx`, `pages/pos/PosCreateOrderPage.jsx`, `pages/pos/PosShiftsPage.jsx`, `pages/pos/PosInventoryPage.jsx`, `pages/owner/OwnerDashboardPage.jsx`, `pages/owner/OwnerInventoryPage.jsx`, `pages/owner/OwnerServicesPage.jsx`, `pages/owner/OwnerShiftsPage.jsx`, `pages/owner/OwnerStaffAuditPage.jsx`, `pages/owner/OwnerIncidentsOverduePage.jsx`, `pages/owner/OwnerRoutes.jsx`, `pages/shipper/ShipperDashboardPage.jsx`, `design-system/evo-laundry/MASTER.md`.

### C. Quy ước mức độ

| Mức     | Định nghĩa                                                                        |
| ------- | --------------------------------------------------------------------------------- |
| **P1**  | Lỗi accessibility hoặc ma sát đọc/ nhập liệu ảnh hưởng trực tiếp luồng chính       |
| **P2**  | Nhất quán, phản hồi trạng thái, khả năng bảo trì                                   |
| **P3**  | Polish thị giác, hiệu năng, chi tiết dễ vỡ khi mở rộng                             |

### D. Giới hạn của bản cập nhật

- Bản 04/12 là **rà soát mã nguồn + build**, không chạy lại axe-core; các kết luận a11y dựa trên đọc mã và các phép đo live ngày 03/12.
- Số liệu DOM node / chiều cao trang của bản 03/12 **không còn hiệu lực** sau khi phân trang, nên đã được lược bỏ.
- Chưa kiểm thử trên Safari/iOS thật; kết luận về zoom input dựa trên `font-size` đo được (16px).
- Chưa đo hiệu năng runtime (Lighthouse); nhận định bundle dựa trên kết quả `vite build`.
