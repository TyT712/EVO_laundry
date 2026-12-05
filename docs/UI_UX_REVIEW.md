# Báo cáo Đánh giá UI/UX — EVO Laundry

| Thông tin | Giá trị |
| --------- | ------- |
| **Dự án** | EVO Laundry — Hệ thống Quản lý Vận hành & POS |
| **Phạm vi** | Toàn bộ `frontend/src` (27 file, 12.868 dòng) + `design-system/evo-laundry/MASTER.md` |
| **Ngày đánh giá** | 05/12/2026 (bản trước: 04/12/2026) |
| **Phương pháp** | Rà soát toàn bộ mã nguồn, đối chiếu từng mục của bản 04/12 và chạy `npm run build` (Vite 8.3.8). Không chạy lại axe-core / chụp ảnh live; các kết luận a11y dựa trên mã nguồn và các phép đo live ngày 03/12. Số dòng trong báo cáo tính theo bản mã ngày 05/12. |
| **Trạng thái build** | ✅ Pass — 2.184 module; JS 575,88 kB (148,94 kB gzip), CSS 65,06 kB (11,18 kB gzip), 1,91 s. Vite cảnh báo chunk > 500 kB. |
| **Điểm tổng** | **8,4 / 10** (bản 04/12: 8,6 — P1-3 đã khắc phục, nhưng typography đo được xấu đi và 4 vấn đề P1 vẫn mở) |

---

## 1. Tóm tắt điều hành

Bản 05/12 ghi nhận một cải thiện thực chất: **form lập đơn đã chuyển sang validate tùy biến** với lỗi theo từng trường, `noValidate`, `aria-invalid`, `aria-describedby` và focus vào trường lỗi đầu tiên (`PosCreateOrderPage.jsx:212-251`, `:669-670`, `:720-916`). Đây là mục P1-3 của bản trước và đã được xử lý đúng cách.

Tuy vậy, sau khi đối chiếu lại toàn bộ mã nguồn, các điểm còn mở vẫn tập trung vào **năm nhóm**:

1. **Phản hồi sau khi tạo đơn vẫn nằm ngoài tầm mắt.** Banner thành công ở đầu trang (`PosCreateOrderPage.jsx:354-385`) xuất hiện trong khi người dùng vừa bấm nút ở cuối form (`:1036-1042`); không có `scrollIntoView`, không focus, không `role="status"`. Đây vừa là lỗi a11y vừa là lỗi vận hành: nhân viên có thể bỏ qua bước in phiếu K80.
2. **Typography ngày càng nhỏ.** `text-xs` tăng từ **331 → 348**, `text-[11px]` từ **13 → 17**; nhiều nhãn form và metadata bảng vẫn 12px. Một số ô nhập tiền trên desktop còn bị đặt `text-xs` (`PosInventoryPage.jsx:391`).
3. **Trạng thái điều khiển chưa được đọc lên.** Bộ chọn chu kỳ biểu đồ Ngày/Tuần/Tháng (`OwnerDashboardPage.jsx:1069-1080`) nằm trong `role="group"` nhưng không có `aria-pressed`, nên screen reader không biết chu kỳ nào đang chọn.
4. **Design system chưa được đóng gói.** Vẫn còn 4–5 biến thể nút primary, 5 cỡ nút icon khác nhau, 25 giá trị hex nằm rải trong `OwnerDashboardPage.jsx`, và token bị khai báo trùng ở cả `@theme` lẫn `:root`.
5. **Vài chi tiết dễ vỡ khi mở rộng.** `zIndexClass` vẫn được truyền vào `Modal` dù component không nhận prop này; `py-0.2` vẫn còn 3 chỗ; thanh submit mobile chưa có safe-area inset; `aria-controls` trỏ tới listbox/drawer không tồn tại khi đang đóng.

Không có lỗi nào khiến giao diện không dùng được. Đây là bản review của một sản phẩm đã ổn định, tập trung vào **độ bền vận hành tại quầy** và **chất lượng cảm nhận**.

### 5 việc nên làm ngay

1. `role="status"` + `scrollIntoView` + focus cho banner tạo đơn thành công.
2. Nâng sàn chữ nội dung chính lên 13–14px; bỏ `text-[10px]` khỏi UI tương tác.
3. Thêm `aria-pressed` cho bộ chọn chu kỳ biểu đồ dashboard.
4. Chuẩn hoá `.evo-icon-btn` 40/44px và thay các nút 28–36px ở thao tác chính.
5. Thêm sticky header cho 10 bảng còn lại hoặc chuyển sang toast gần vị trí thao tác.

### Scorecard theo khu vực

| Khu vực | Điểm | Nhận xét ngắn |
| ------- | ---: | ------------- |
| Kiến trúc thị giác & nhận diện | 9,0 | Palette băng–cobalt–cyan, pill nav và floating header rất nhất quán |
| Luồng nghiệp vụ POS | 8,8 | Validate theo trường đã tốt; phản hồi sau tạo đơn vẫn đứt mạch |
| Responsive | 8,3 | Bảng lớn cuộn ngang có kiểm soát; header 360px chật nhưng không tràn; phiếu in có thể tràn ở ≤ 340px |
| Accessibility | 8,2 | Nền tảng tốt; còn status message, `aria-pressed` dashboard và focus sau điều hướng |
| Trạng thái hệ thống (loading/empty/error) | 8,7 | Skeleton/empty state đồng nhất; shipper vẫn dùng text loading trần |
| Design system & maintainability | 8,2 | Token dùng nhiều nhưng còn 5 biến thể nút, chart hardcode màu, token trùng lặp |
| Microcopy tiếng Việt | 9,0 | Tự nhiên, đúng thuật ngữ nghiệp vụ, hướng dẫn rõ |

---

## 2. Điểm mạnh nên giữ

- **Phân trang phía server đã phủ rộng:** khách hàng `limit=25` (`CustomersPage.jsx:82`), đơn giặt `limit=24` (`PosOrdersPage.jsx:201`), ca POS `limit=25` (`PosShiftsPage.jsx:58`), phiếu nhập chủ tiệm `limit=10` (`OwnerInventoryPage.jsx:20,106`), ca chủ tiệm (`OwnerShiftsPage.jsx:76`). Tất cả đều có nút "Xem thêm" và trạng thái `hasMore`.
- **Validate form lập đơn đã đúng hướng:** `noValidate` (`PosCreateOrderPage.jsx:669`), lỗi theo trường (`:722-734`, `:750-762`, `:809-828`, `:902-916`), focus trường lỗi đầu tiên (`:246-249`).
- **Biểu đồ mobile tự cuộn về mốc mới nhất:** `OwnerDashboardPage.jsx:31` và `:328`; cả hai `<svg>` có `role="group"` và mô tả (`:157`, `:466`).
- **Tra cứu SĐT có biên:** `AppLayout.jsx:141-146` gọi `limit=8` và `.slice(0, 8)` phòng thủ; kết quả có `role="listbox"`, `aria-activedescendant` và điều hướng ↑/↓/Enter/Esc (`:308-348`).
- **Drawer mobile khoá scroll nền:** `AppLayout.jsx:56-76` lưu/khôi phục `document.body.style.overflow` đúng cách.
- **Modal là native `<dialog>`:** `Modal.jsx:82-102` — top-layer thật, `::backdrop`, `onCancel`, lưu và trả focus (`:27`, `:50-61`).
- **Mọi vùng bảng cuộn ngang đều truy cập được bằng bàn phím:** 11 bảng + các vùng cuộn danh sách đều có `role="region"` + `tabIndex={0}` + `aria-label` (ví dụ `CustomersPage.jsx:446-451`, `OwnerInventoryPage.jsx:559-561`, `PosInventoryPage.jsx:416-420`).
- **MoneyInput đúng chuẩn POS:** `MoneyInput.jsx:24-28` — hiển thị dấu phân cách khi blur, trả về chuỗi số khi focus.
- **Phiếu K80:** `@media print` chỉ in `#k80-receipt-print`, khổ 80mm, đủ mã đơn / khách / SĐT / dịch vụ / giờ hẹn (`index.css:168-209`, `ReceiptPrintModal.jsx`).
- **Microcopy nghiệp vụ chính xác:** "Chờ cân Kg", "KHÔNG THU TIỀN HỘ (0đ)", "Sổ quỹ hiện tại… vui lòng tự đếm két", cảnh báo trần bồi thường 10×.
- **"Trả đồ ngay" không còn tick mặc định:** `PosOrdersPage.jsx:105` dùng `useState(false)`.
- **Truy vấn lịch sử đã có biên:** audit log `TOP 100` (`backend/src/controllers/admin.controller.js:120`), lượt dùng vật tư `TOP 50` (`backend/src/controllers/inventory.controller.js:61`).

---

## 3. Ưu tiên cao (P1)

### P1-1. Xác nhận tạo đơn thành công không được nhìn thấy và không được đọc lên

- **Vị trí:** `pages/pos/PosCreateOrderPage.jsx:354-385` (banner), `:1036-1042` (nút submit), `:1048-1081` (thanh dính mobile).
- **Hiện trạng:** banner "Đã tạo thành công đơn…" là `<div>` thường, không có `role="status"` / `aria-live`, không được focus và không được cuộn tới. Sau khi submit, form reset giỏ và người dùng vẫn đứng ở cuối trang; banner và nút "In phiếu dán giỏ K80" nằm ngoài viewport.
- **Ảnh hưởng:** đây là thông báo quan trọng nhất của toàn bộ luồng nghiệp vụ. Người dùng screen reader không nhận phản hồi; người dùng thường có thể bỏ qua bước in phiếu dán giỏ — lỗi vận hành trực tiếp tại quầy.
- **Cách sửa:**

```jsx
// 1. Thêm ref cho banner
const createdBannerRef = useRef(null);

// 2. Sau khi setCreatedOrderDetail(fullDetail)
requestAnimationFrame(() => {
  createdBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  createdBannerRef.current?.focus({ preventScroll: true });
});
```

```jsx
<div
  ref={createdBannerRef}
  role="status"
  aria-live="polite"
  tabIndex={-1}
  className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 ..."
>
```

- **Ưu tiên:** P1 — vừa a11y (4.1.3) vừa nghiệp vụ.

### P1-2. Typography nghiêng về mật độ hơn khả năng đọc

- **Thống kê toàn `frontend/src` (05/12):** `text-xs` **348** (04/12: 331), `text-[11px]` **17** (13), `text-[10px]` **6** (6), `text-sm` **195**, `text-base` **49**.
- **Vị trí đáng chú ý:**
  - Nhãn form và metadata bảng vẫn 12px, ví dụ `PosInventoryPage.jsx:381` (nhãn "Đơn giá dự kiến").
  - Ô nhập tiền trên desktop bị đặt `text-base sm:text-xs` — tức chỉ **12px** khi màn hình ≥ 640px (`PosInventoryPage.jsx:391`).
  - Nhãn biểu đồ còn `text-[10px]` (`OwnerDashboardPage.jsx:298-299`) và gợi ý mobile `text-[11px]` (`:312`, `:583`).
  - Stepper trạng thái đơn dùng số thứ tự `text-[10px]` (`PosOrdersPage.jsx:1251`).
- **Ảnh hưởng:** tại quầy cách 50–70 cm, 12px là ngưỡng rất khó đọc liên tục trong ca 5 tiếng; 10px gần như chỉ dùng để trang trí.
- **Đề xuất thang chữ tối thiểu:**
  - Nội dung chính (tên khách, tên dịch vụ, ghi chú): **14px**.
  - Nhãn form và nhãn cột: **13px**, `font-semibold`.
  - Metadata phụ (mã đơn, timestamp): **12px** là sàn.
  - Số tiền quan trọng: **≥16px** + `font-data`.
  - Loại bỏ `text-[10px]` khỏi UI tương tác; chỉ giữ trong phiếu in K80 nếu cần.
  - Không dùng `sm:text-xs` cho ô nhập tiền.

### P1-3. Kích thước vùng chạm và nút icon chưa đồng nhất

- **Bằng chứng:** vùng chạm tồn tại với nhiều công thức:
  - 28px: `PosCreateOrderPage.jsx:489,623,650`, `PosInventoryPage.jsx:355`, `PosOrdersPage.jsx:690,829,1768,1778`.
  - 32px: `OwnerInventoryPage.jsx:940,984`, `OwnerServicesPage.jsx:337`, `OwnerShiftsPage.jsx:424,433`, `PageState.jsx:61`.
  - 34–36px: `Modal.jsx:126`, `OwnerShiftsPage.jsx:462`, `PosShiftsPage.jsx:525,539`, `OwnerIncidentsOverduePage.jsx:405`.
  - `p-2` / `p-2.5`: `AppLayout.jsx:247`, `PosCreateOrderPage.jsx:557`.
- **Đánh giá WCAG:** ngưỡng AA 2.5.8 là **24×24px** — các nút 28–36px **đều đạt AA**. Tuy nhiên tại quầy giặt (tay ướt, có thể đeo găng) khuyến nghị **40–44px**.
- **Đề xuất:** tạo `.evo-icon-btn` = `min-h-[40px] min-w-[40px]` desktop, `44px` cho vùng cảm ứng; thay toàn bộ nút icon rời rạc. Với các nút chữ nhỏ trong menu, giữ `min-h-[36px]` tối thiểu.

### P1-4. Bộ chọn chu kỳ biểu đồ dashboard không có trạng thái chọn

- **Vị trí:** `OwnerDashboardPage.jsx:1059-1082`.
- **Hiện trạng:** nhóm nút Ngày/Tuần/Tháng nằm trong `role="group"` có `aria-label="Chọn chu kỳ biểu đồ doanh thu"`, nhưng từng `<button>` không có `aria-pressed`. Screen reader chỉ đọc "Ngày, nút" và không biết nút nào đang được chọn.
- **Đề xuất:**

```jsx
<button
  type="button"
  aria-pressed={revenueMode === m.id}
  onClick={() => handleChangeRevenueMode(m.id)}
  ...
>
```

- **Ghi chú:** các bộ lọc khác đã làm đúng (`aria-pressed` ở `PosOrdersPage.jsx:764`, `ShipperDashboardPage.jsx:113`, `OwnerInventoryPage.jsx:371`), nên đây là chỗ thiếu sót cục bộ.

---

## 4. Ma sát trung bình (P2)

### P2-5. Bốn–năm kiểu "nút primary" cùng tồn tại

- `.evo-btn-primary` (`index.css:76`) · gradient `from-primary to-cyan-ink` (`LoginPage.jsx:143`, `PosOrdersPage.jsx:734`, `PosCreateOrderPage.jsx:1039`) · emerald (`PosCreateOrderPage.jsx:372`, `OwnerInventoryPage.jsx:616`, `PosOrdersPage.jsx:633`) · sky outline (`CustomersPage.jsx:434`) · amber (`PosOrdersPage.jsx:616`).
- **Ảnh hưởng:** người dùng khó phân biệt đâu là hành động chính; mỗi màn hình mới lại sinh thêm biến thể.
- **Đề xuất:** thêm `.evo-btn-gradient`, `.evo-btn-success`, `.evo-btn-sky` vào `index.css`; chỉ giữ một primary rõ ràng cho mỗi vùng.

### P2-6. Thông báo thành công hiển thị ngoài tầm mắt

- **Vị trí:** `PosInventoryPage.jsx:189-194`, `PosShiftsPage.jsx:234-239`, `OwnerServicesPage.jsx:229`, `OwnerInventoryPage.jsx:358,751`, `OwnerShiftsPage.jsx:195`, `OwnerStaffAuditPage.jsx:191`, `OwnerIncidentsOverduePage.jsx:189`.
- **Hiện trạng:** khối `role="status"` nằm đầu trang, trong khi thao tác xảy ra ở cuối trang dài. Thông điệp được đọc nhưng người dùng không nhìn thấy.
- **Đề xuất:** toast gần vị trí thao tác, hoặc `scrollIntoView()` + focus banner sau khi thành công. Với lỗi cấp form (giỏ trống, lỗi server) cũng cần cuộn tới banner; hiện chỉ lỗi theo trường mới được focus.

### P2-7. Header bảng chỉ dính ở một trang

- **Hiện trạng:** `CustomersPage.jsx:453` đã có `sticky top-0 z-10`; **10 bảng còn lại chưa có**: `PosShiftsPage.jsx:564`, `OwnerShiftsPage.jsx:315`, `OwnerServicesPage.jsx:272`, `OwnerInventoryPage.jsx:565,681,766,854`, `OwnerStaffAuditPage.jsx:255,382`, `OwnerIncidentsOverduePage.jsx:424`.
- **Ảnh hưởng:** khi cuộn danh sách dài, người dùng mất tên cột.
- **Đề xuất:** áp dụng cùng pattern `sticky top-0 z-10 bg-surface-subtle`; nếu bảng nằm trong trang có header dính, dùng offset phù hợp (hoặc đặt bảng trong container `max-h` + `overflow-auto`).

### P2-8. Điều hướng SPA đổi tiêu đề nhưng không đổi focus

- **Vị trí:** `App.jsx:33-42` chỉ cập nhật `document.title`; `AppLayout.jsx:733` đặt `id="main-content"` nhưng `<main>` không có `tabIndex={-1}`.
- **Hiện trạng:** khi chuyển trang bằng pill nav, focus vẫn nằm trên link vừa bấm; screen reader có thể không thông báo nội dung mới. Skip link (`AppLayout.jsx:227-232`) cũng không chắc chắn chuyển focus vào `<main>`.
- **Đề xuất:** thêm `tabIndex={-1}` cho `<main>`, và trong `RouteTitleManager` gọi `document.getElementById('main-content')?.focus()` sau mỗi lần đổi `pathname` (hoặc dùng live region thông báo tiêu đề trang).

### P2-9. Hai nguồn trạng thái chồng chéo cho bộ lọc "chờ cân"

- **Vị trí:** `PosOrdersPage.jsx:30-37` (không có `'Chờ cân Kg'` trong `STATUS_TABS`) nhưng `:56` (`matchesStatusTab`), `:65` (`initialWaitingWeight`), `:174` (xóa `tab`), `:199` (gửi lên API) đều dùng chuỗi này; URL còn dùng `choCan=1`.
- **Hiện trạng:** chưa gây lỗi hiển thị, nhưng tồn tại **nhánh chết**: `next.get('tab') === 'Chờ cân Kg'` không bao giờ đúng vì `handleSelectTab` không set giá trị này. Hai cơ chế (`tab` và `choCan`) cùng mô tả một bộ lọc.
- **Đề xuất:** chọn một nguồn sự thật — giữ `choCan=1` cho toggle và bỏ nhánh `'Chờ cân Kg'`, hoặc biến nó thành tab thật trong `STATUS_TABS`.

### P2-10. Màu biểu đồ hardcode và token bị khai báo trùng

- **Hiện trạng:** `index.css:3-18` khai báo token trong `@theme`, rồi `:root` (`:20-37`) khai báo lại cùng tên. 25 giá trị hex nằm rải trong `OwnerDashboardPage.jsx` (`:162-276`, `:476`, `:541-549`, `:881-912`) thay vì dùng token.
- **Ảnh hưởng:** đổi nhận diện màu phải sửa nhiều nơi; token có nguy cơ lệch giữa Tailwind và CSS thuần.
- **Đề xuất:** giữ một nguồn token duy nhất; thêm token chart (`--color-chart-line`, `--color-chart-grid`, `--color-chart-negative`) và dùng biến CSS trong SVG.

### P2-11. Bundle một chunk, không code-splitting

- **Hiện trạng:** `App.jsx` import tĩnh toàn bộ trang owner, POS, shipper; build sinh một JS 575,88 kB (148,94 kB gzip) và Vite cảnh báo chunk > 500 kB.
- **Ảnh hưởng:** nhân viên quầy phải tải cả `OwnerDashboardPage` (1.220 dòng) và các trang quản trị dù không dùng.
- **Đề xuất:** `React.lazy` cho nhánh `/owner` (đặc biệt dashboard), giữ POS/shipper trong bundle chính; thêm `Suspense` với skeleton đồng bộ `PageState`.

### P2-12. Trạng thái tải của shipper chưa đồng nhất

- **Vị trí:** `ShipperDashboardPage.jsx:144-147` dùng `<div>` text "Đang tải chuyến giao nhận…" thay vì skeleton/`PageLoader` như các trang khác.
- **Đề xuất:** dùng `PageLoader` hoặc skeleton card để đồng bộ; thêm `aria-busy="true"`.

---

## 5. Polish (P3)

| # | Vấn đề | Vị trí | Cách sửa |
| - | ------ | ------ | -------- |
| P3-13 | Prop `zIndexClass="z-40"` không tồn tại trong `Modal` nên bị bỏ qua | `PosOrdersPage.jsx:1039`; props `Modal.jsx:4-15` | Xoá prop (dialog đã ở top-layer) |
| P3-14 | Badge đếm dùng `py-0.2` ≈ 0,8px, trông bị cắt theo chiều dọc | `PosOrdersPage.jsx:773,798`, `AppLayout.jsx:522` | Đổi sang `py-0.5` |
| P3-15 | Thanh submit dính mobile thiếu safe-area inset | `PosCreateOrderPage.jsx:1048-1049` | Thêm `padding-bottom: env(safe-area-inset-bottom)` |
| P3-16 | Nhãn biểu đồ `text-[10px]` dưới ngưỡng đọc | `OwnerDashboardPage.jsx:298-299`; stepper `PosOrdersPage.jsx:1251` | Nâng lên 11–12px |
| P3-17 | Preview phiếu K80 có thể tràn ngang ở màn ≤ 340px | `ReceiptPrintModal.jsx:38-41` (`w-[80mm]` + padding) | Bọc preview trong `overflow-x-auto` hoặc scale nhỏ hơn ở mobile |
| P3-18 | `aria-controls` trỏ tới phần tử không tồn tại khi đóng | `AppLayout.jsx:246` (drawer), `:310` (search listbox) | Chỉ set `aria-controls` khi vùng đích đang render |
| P3-19 | Hai mục nav owner dùng cùng icon `Users` | `AppLayout.jsx:165,170` | Dùng `UserRound` cho khách hàng, `IdCard`/`ShieldCheck` cho nhân sự |
| P3-20 | Khi tra cứu SĐT không có kết quả, không có CTA tạo đơn | `AppLayout.jsx:392-396` | Thêm nút "Tạo đơn mới cho SĐT này" điều hướng `/pos/new` |
| P3-21 | Ô mật khẩu không có nút hiện/ẩn | `LoginPage.jsx:124-136` | Thêm toggle `Eye/EyeOff` (nhất là khi nhập tại quầy) |
| P3-22 | Nút trong menu/chi tiết dùng `text-[11px]` | `PosOrdersPage.jsx:1768,1778` | Nâng lên `text-xs` (12px) tối thiểu |
| P3-23 | Bảng không có `<caption>` | 11 bảng | Thêm `sr-only` caption hoặc giữ `aria-label` ở vùng cuộn (hiện đã có) |

---

## 6. Đối chiếu WCAG 2.2 Level AA

| Tiêu chí | Trạng thái | Ghi chú |
| -------- | ---------- | ------- |
| 1.1.1 Non-text Content | ✅ | Link logo đã có `aria-label` ở mọi breakpoint (`AppLayout.jsx:254`) |
| 1.3.1 Info and Relationships | ✅ | `<th scope="col">`, `aria-pressed` cho phần lớn tab, `aria-labelledby` cho modal |
| 1.4.3 Contrast (Minimum) | ⚠️ | `text-slate-500` trên `bg-canvas` ≈ 4,3:1; chỉ còn 3 chỗ dùng làm chữ, phần lớn là icon/placeholder |
| 1.4.4 Resize Text | ✅ | Dùng rem/utility |
| 1.4.10 Reflow | ✅ | Không tràn ngang tại 390/768/1024/1440; riêng preview K80 có nguy cơ tràn ≤ 340px |
| 1.4.11 Non-text Contrast | ✅ | Không còn cặp màu dưới 3:1 |
| 2.1.1 Keyboard | ✅ | Chart có ↑/↓/Enter; mọi vùng cuộn ngang đã focus được |
| 2.1.2 No Keyboard Trap | ✅ | Modal trap đúng, Esc thoát được |
| 2.4.3 Focus Order | ⚠️ | Drawer trả focus đúng; điều hướng route chưa đưa focus vào nội dung mới (P2-8) |
| 2.4.7 Focus Visible | ✅ | `:focus-visible` + ring từng component |
| 2.5.8 Target Size (Minimum 24px) | ✅ | Nhỏ nhất hiện tại 28px — đạt AA; khuyến nghị 40–44px cho ngữ cảnh quầy |
| 3.3.1 Error Identification | ✅/⚠️ | Lỗi theo trường đã có `aria-invalid` + focus; lỗi cấp form (giỏ trống/lỗi server) vẫn nằm đầu trang |
| 3.3.2 Labels or Instructions | ✅ | Label đầy đủ, `sr-only` đúng chỗ |
| 4.1.2 Name, Role, Value | ⚠️ | Bộ chọn chu kỳ biểu đồ thiếu `aria-pressed` (P1-4) |
| 4.1.3 Status Messages | ⚠️ | Banner tạo đơn chưa có `role="status"` (P1-1); các banner khác đã có |

---

## 7. Nhật ký khắc phục (04/12 → 05/12)

| # (bản trước) | Mục trước | Trạng thái | Bằng chứng hiện tại |
| ------------- | --------- | ---------- | ------------------- |
| P0-1 | Danh sách khách hàng & kho render toàn bộ | ✅ | `CustomersPage.jsx:82` (25); `OwnerInventoryPage.jsx:106` (10); `PosOrdersPage.jsx:201` (24) |
| P0-2 | Link logo mất tên dưới 1280px | ✅ | `AppLayout.jsx:254` |
| P0-3 | Chart mobile cắt mất dữ liệu mới nhất | ✅ | `OwnerDashboardPage.jsx:31,328`; `role="group"` ở `:157,466` |
| P0-4 | KPI mobile bị cắt chữ | ✅ | `OwnerDashboardPage.jsx:1031` — `line-clamp-2` |
| P0-5 | Header dính để lộ nội dung phía sau | ✅ | `AppLayout.jsx:235` — wrapper `bg-canvas` |
| P1-1 | Xác nhận tạo đơn chưa được đọc lên | ❌ | Banner vẫn là `<div>` thường, không scroll/focus (`PosCreateOrderPage.jsx:354-385`) |
| P1-2 | Typography quá nhỏ | ❌ | `text-xs` tăng **331 → 348**; `text-[11px]` **13 → 17** |
| P1-3 | Thanh submit không giải thích vì sao bị chặn | ✅ | `noValidate` + `fieldErrors` + focus (`PosCreateOrderPage.jsx:212-251,669`) |
| P1-4 | Tap target chưa đồng nhất | ◐ | Đã có `min-h` ở nhiều nơi, nhưng vẫn còn 28–36px (xem P1-3, Mục 3) |
| P1-6 | Tra cứu SĐT trả quá nhiều kết quả | ✅ | `AppLayout.jsx:141-146` — `limit=8` + `.slice(0, 8)` |
| P1-7 | Ô ngày/giờ theo locale trình duyệt | ✅ | Hint `dd/mm/yyyy hh:mm` vẫn còn (`PosCreateOrderPage.jsx:29-30`) |
| P1-8 | "Trả đồ ngay" mặc định được tick | ✅ | `PosOrdersPage.jsx:105` — `useState(false)` |
| P1-9 | Bảng dài thiếu header dính | ◐ | Mới có `CustomersPage.jsx:453`; 10 bảng còn lại chưa (P2-7) |
| P1-10 | Tap target dưới 24px | ◐ | Link SĐT đã `min-h-[32px]` (`CustomersPage.jsx:485`); nút icon vẫn 28–32px |
| P1-11 | Typography quá nhỏ | ◐ | Vẫn còn 348 `text-xs`, 17 `text-[11px]` (P1-2) |
| P1-12 | Kanban lệch cột | ◐ | Có nhánh xếp tầng (`PosOrdersPage.jsx:866-890`); chưa kiểm chứng trực quan lại |
| P1-13 | Empty state shipper quá sơ sài | ✅ | `ShipperDashboardPage.jsx:148-183` |
| P1-14 | Kho: quá nhiều CTA primary, vùng cuộn không focus được | ✅ | `PosInventoryPage.jsx:402` còn 1 primary; `:416-420` có `role`/`tabIndex` |
| P1-15 | Drawer không khoá scroll nền | ✅ | `AppLayout.jsx:56-76` |
| P1-16 | Sticky bar hiện "0đ" với dịch vụ Kg | ✅ | `PosCreateOrderPage.jsx:1064-1068` — hiển thị "Chờ cân Kg" |
| P2-18 | Token có nhưng không được dùng | ◐ | 59 hex: 34 trong `index.css` (định nghĩa token) + 25 trong chart dashboard |
| P2-19 | Menu "Thao tác khác" thiếu `aria-haspopup` | ✅ | `PosOrdersPage.jsx:1173` |
| P2-20 | Lỗi 404 favicon | ✅ | `index.html:7-11` — favicon SVG dạng `data:` URI |

Chú thích: ✅ đã xử lý · ◐ xử lý một phần / còn mục con mở · ❌ chưa xử lý. Mã số trong bảng này giữ theo bản 04/12 để đối chiếu; các mục P1-1…P1-4 ở Mục 3 là cách đánh số của bản 05/12 nên có thể khác nghĩa với mã cũ cùng số.

---

## 8. Ma trận responsive

> Bản 05/12 là rà soát mã nguồn; các dòng đánh dấu * kế thừa phép đo live ngày 03/12.

| Breakpoint | Khu vực | Kết quả | Mức |
| ---------- | ------- | ------- | --- |
| 360px | Header | Không tràn; brand text và user ẩn, chỉ còn hamburger + logo + ô tìm kiếm 160px. Placeholder bị cắt, nên thu gọn thành nút icon dưới `sm` (P2-8 cũ) | Trung bình |
| 390px | Dashboard | KPI đủ 2 dòng, chart tự cuộn tới mốc mới nhất* | Thấp |
| 390px | Bảng khách hàng | Card trên mobile; bảng desktop `min-w-[920px]` có vùng cuộn focus được | Thấp |
| 390px | Lập đơn | Sticky tổng tiền hoạt động; hiển thị đúng "Chờ cân Kg" | Thấp |
| 390px | POS Orders | Kanban 1–2 cột, thẻ dễ đọc | Thấp |
| 320–340px | Preview phiếu K80 | Khổ 80mm + padding có thể tràn ngang (P3-17) | Trung bình |
| 768px | Header | Vừa khít; nav ẩn → hamburger | Thấp |
| 1024px | Header + nav | Nav ngang hiển thị đủ mục | Thấp |
| 1280px | Toàn hệ thống | Brand text hiện, bố cục ổn | Thấp |
| 1440px | Toàn hệ thống | `max-w-[1440px]` căn giữa, ổn | Thấp |

---

## 9. Lộ trình đề xuất

### Đợt 1 — Quick wins (≈ 1–2 giờ)

- [ ] P1-1 `role="status"` + `scrollIntoView` + focus banner tạo đơn
- [ ] P1-4 thêm `aria-pressed` cho bộ chọn chu kỳ biểu đồ
- [ ] P2-8 thêm `tabIndex={-1}` cho `<main>` và focus sau đổi route
- [ ] P3-13 xoá prop `zIndexClass`
- [ ] P3-14 `py-0.2` → `py-0.5`
- [ ] P3-15 safe-area inset cho thanh dính mobile

### Đợt 2 — Nhất quán design system (≈ 4–6 giờ)

- [ ] P1-3 thêm `.evo-icon-btn` (40/44px), thay các nút 28–36px
- [ ] P2-5 thêm `.evo-btn-gradient`, `.evo-btn-success`, `.evo-btn-sky`
- [ ] P2-7 `thead` sticky cho 10 bảng còn lại
- [ ] P2-6 toast/scroll-into-view cho success banner
- [ ] P2-10 gom token chart, bỏ khai báo trùng `@theme`/`:root`

### Đợt 3 — Đọc & nhập liệu tại quầy (≈ 1 ngày)

- [ ] P1-2 nâng thang chữ nội dung chính lên 13–14px; bỏ `text-[10px]` khỏi UI
- [ ] P2-9 thống nhất một nguồn trạng thái cho bộ lọc "chờ cân"
- [ ] P2-6 xử lý lỗi cấp form (giỏ trống/lỗi server) bằng cuộn + focus
- [ ] P3-17 chống tràn preview K80 trên mobile nhỏ
- [ ] P3-20 CTA "Tạo đơn mới" khi tra cứu SĐT không có kết quả

### Đợt 4 — Hiệu năng (≈ 2–3 giờ)

- [ ] P2-11 `React.lazy` cho nhánh `/owner`, tách chunk dashboard
- [ ] P3-16 nâng cỡ nhãn biểu đồ
- [ ] P2-12 skeleton cho shipper
- [ ] P3-21 thêm toggle hiện/ẩn mật khẩu

---

## 10. Kịch bản kiểm thử sau khi sửa

**Visual (360 / 390 / 768 / 1024 / 1440):**

1. Header không tràn ở 360px, không lộ nội dung qua khe phía trên khi cuộn.
2. Dashboard mobile: KPI đọc đủ 2 dòng; chart mở ở mốc mới nhất.
3. Khách hàng/kho: "Tải thêm" hoạt động, không render toàn bộ.
4. Nhãn form, metadata bảng và ô nhập tiền đọc được ở khoảng cách 60–70 cm.
5. Preview phiếu K80 không tràn ngang ở 320–360px.

**Keyboard-only:**

6. Tab từ đầu trang → skip-link xuất hiện và đưa focus vào `<main>`.
7. Chuyển route bằng pill nav → focus vào nội dung mới, screen reader đọc tiêu đề.
8. Mở drawer → focus vào mục đầu; Esc đóng, trả focus về hamburger; nền không cuộn.
9. Dropdown SĐT: ↑/↓ chọn, Enter mở đơn, Esc đóng, click-outside đóng, tối đa 8 kết quả.
10. Modal chi tiết → In K80 → Esc chỉ đóng phiếu in.
11. Mọi vùng cuộn ngang nhận focus bằng Tab và cuộn được bằng phím mũi tên.
12. Dashboard: Tab tới nhóm Ngày/Tuần/Tháng, screen reader đọc đúng nút đang chọn.

**Screen reader (NVDA / VoiceOver):**

13. Tạo đơn thành công → thông báo "Đã tạo thành công đơn …" được đọc tự động và focus nằm ở banner.
14. Tab filter đọc trạng thái đã chọn (`aria-pressed`).
15. Nút xoá giỏ đọc "Xóa dịch vụ … khỏi giỏ".
16. Lỗi form lập đơn: đọc được lỗi từng trường và focus đúng ô đầu tiên.

**Nghiệp vụ:**

17. Thêm dịch vụ Kg → sticky bar hiện "Chờ cân Kg", không hiện "0đ" trần.
18. Thu tiền không tick "Trả đồ ngay" → đơn giữ trạng thái Chờ trả hàng.
19. Submit thiếu trường → focus đúng ô; submit giỏ trống → banner lỗi được cuộn tới.
20. Sau tạo đơn, nút "In phiếu dán giỏ K80" nằm trong viewport.

---

## 11. Phụ lục

### A. Số liệu hiện tại (đo 05/12 trên mã nguồn)

| Chỉ số | Giá trị |
| ------ | ------: |
| File `.jsx/.js/.css` trong `frontend/src` | 27 |
| Tổng dòng | 12.868 |
| Giá trị hex hardcode | 59 (34 trong `index.css`, 25 trong `OwnerDashboardPage.jsx`) |
| `bg-primary` | 28 |
| `text-xs` / `text-[11px]` / `text-[10px]` | 348 / 17 / 6 |
| `text-sm` / `text-base` | 195 / 49 |
| `<table>` / `<button>` | 11 / 135 |
| `role="status"` / `aria-live` | 12 / 15 |
| Bundle JS | 575,88 kB (148,94 kB gzip) |
| Bundle CSS | 65,06 kB (11,18 kB gzip) |
| Thời gian build | 1,91 s |
| Cảnh báo build | 1 chunk > 500 kB |

### B. File đã rà soát

`App.jsx`, `main.jsx`, `index.css`, `index.html`, `api/client.js`, `context/AuthContext.jsx`, `utils/format.js`, `components/AppLayout.jsx`, `components/Modal.jsx`, `components/ConfirmDialog.jsx`, `components/ReceiptPrintModal.jsx`, `components/PageState.jsx`, `components/ErrorBoundary.jsx`, `components/MoneyInput.jsx`, `pages/LoginPage.jsx`, `pages/CustomersPage.jsx`, `pages/pos/PosOrdersPage.jsx`, `pages/pos/PosCreateOrderPage.jsx`, `pages/pos/PosShiftsPage.jsx`, `pages/pos/PosInventoryPage.jsx`, `pages/owner/OwnerDashboardPage.jsx`, `pages/owner/OwnerInventoryPage.jsx`, `pages/owner/OwnerServicesPage.jsx`, `pages/owner/OwnerShiftsPage.jsx`, `pages/owner/OwnerStaffAuditPage.jsx`, `pages/owner/OwnerIncidentsOverduePage.jsx`, `pages/owner/OwnerRoutes.jsx`, `pages/shipper/ShipperDashboardPage.jsx`, `design-system/evo-laundry/MASTER.md`.

### C. Quy ước mức độ

| Mức | Định nghĩa |
| --- | ---------- |
| **P1** | Lỗi accessibility hoặc ma sát đọc/nhập liệu ảnh hưởng trực tiếp luồng chính |
| **P2** | Nhất quán, phản hồi trạng thái, khả năng bảo trì |
| **P3** | Polish thị giác, hiệu năng, chi tiết dễ vỡ khi mở rộng |

### D. Giới hạn của bản cập nhật

- Bản 05/12 là **rà soát mã nguồn + build**, không chạy lại axe-core và không chụp ảnh live mới; các kết luận a11y dựa trên đọc mã và phép đo live ngày 03/12.
- Con số `text-xs` tăng có thể do nội dung mới, không hoàn toàn là hồi quy; nhưng mật độ chữ 12px trong UI tương tác vẫn là vấn đề cần xử lý.
- Chưa kiểm thử trên Safari/iOS thật; kết luận về zoom input dựa trên `font-size` đo được (16px ở mobile).
- Chưa đo hiệu năng runtime (Lighthouse); nhận định bundle dựa trên kết quả `vite build`.
