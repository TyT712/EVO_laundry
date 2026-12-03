# Báo cáo Đánh giá UI/UX — EVO Laundry

| Thông tin                  | Giá trị                                                                                                                                                                                                                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dự án**           | EVO Laundry — Hệ thống Quản lý Vận hành & POS                                                                                                                                                                                                                            |
| **Phạm vi**          | Toàn bộ `frontend/src` (24 file, ~10.900 dòng) + `design-system/evo-laundry/MASTER.md`                                                                                                                                                                                   |
| **Ngày đánh giá** | 03/12/2026                                                                                                                                                                                                                                                                      |
| **Phương pháp**    | Chạy thật Backend (Express + SQL Server 2025) và Vite; điều khiển Edge headless; chụp 13 màn hình tại 390 / 768 / 1024 / 1440px; quét axe-core WCAG 2.2 AA; đo DOM, overflow, tap target; kiểm thử bàn phím (Tab, Esc, ↑/↓), focus trap và các luồng modal |
| **Điểm tổng**      | **8.0 / 10** (bản review tĩnh trước: 7.5 — 15 mục đã được khắc phục, xem §7)                                                                                                                                                                                |

---

## 1. Tóm tắt điều hành

Giao diện đã đạt mức "sản phẩm thật", không còn là đồ án CRUD: nhận diện thị giác nhất quán, luồng POS có state machine, in phiếu K80 chuyên nghiệp, và nền tảng accessibility được kiểm chứng hoạt động đúng (focus trap, Esc đóng đúng 1 modal, tra cứu SĐT điều hướng được bằng bàn phím).

Điểm trừ hiện tại tập trung ở **ba nhóm**, khác hẳn bản review trước:

1. **Hiệu năng & khả năng tìm kiếm dữ liệu lớn** — danh sách khách hàng và kho render toàn bộ bản ghi (120 dòng / 47 phiếu), tạo trang dài 7.500–17.000px.
2. **Mobile chưa được "thiết kế lại" cho dữ liệu** — biểu đồ 580px trong khung 316px làm mất chính dữ liệu mới nhất; KPI bị cắt chữ; bảng 8 cột phải vuốt ngang.
3. **Design system chưa được tiêu thụ** — token đã có trong `@theme` nhưng code vẫn hardcode 725 giá trị hex, `bg-primary` xuất hiện 0 lần.

### Scorecard theo khu vực

| Khu vực                                      | Điểm | Nhận xét ngắn                                                           |
| --------------------------------------------- | -----: | -------------------------------------------------------------------------- |
| Kiến trúc thị giác & nhận diện          |    9.0 | Palette băng–cobalt–cyan, pill nav và floating header rất nhất quán |
| Luồng nghiệp vụ POS                        |    8.5 | Stepper trạng thái, sticky tổng tiền, MoneyInput đã hoạt động     |
| Responsive                                    |    7.0 | Không tràn ngang ở 390/768/1024/1280, nhưng chart và bảng còn yếu  |
| Accessibility                                 |    8.0 | Nền tảng tốt, còn 3 lỗi axe serious                                   |
| Trạng thái hệ thống (loading/empty/error) |    8.5 | ErrorBoundary, skeleton, empty state đã có                              |
| Design system & maintainability               |    6.5 | Token có nhưng gần như không được dùng                            |
| Microcopy tiếng Việt                        |    9.0 | Tự nhiên, đúng thuật ngữ nghiệp vụ, hướng dẫn rõ               |

---

## 2. Điểm mạnh nên giữ

- **Header là phần tốt nhất của sản phẩm:** pill kính mờ trên nền băng, switcher 3 phân hệ (Quản trị / Quầy POS / Giao nhận), tra cứu SĐT toàn cục, pill ca realtime có cảnh báo lệch ca và trạng thái "Chưa mở".
- **Modal chi tiết đơn là state machine thật:** stepper 4 bước, một CTA "Bước tiếp theo", các chuyển trạng thái phụ đưa vào "Thao tác khác", chặn trả đồ khi chưa thu tiền kèm tooltip giải thích.
- **Phiếu K80:** preview đúng khổ 80mm, `@media print` chỉ in `#k80-receipt-print`, thông tin dán giỏ đầy đủ (mã đơn, khách, SĐT, dịch vụ, giờ hẹn trả).
- **Accessibility nền tảng đã kiểm chứng:** skip-link, `:focus-visible` toàn cục, `prefers-reduced-motion`, focus trap trong modal, Esc đóng đúng modal trên cùng, click-outside và ↑/↓/Enter cho dropdown SĐT.
- **Không còn lỗi contrast:** axe-core không báo `color-contrast` ở bất kỳ trang nào trong 26 lượt quét.
- **Không tràn ngang:** `scrollWidth === clientWidth` tại 390 / 768 / 1024 / 1280 / 1440px.
- **Microcopy nghiệp vụ chính xác:** "Chờ cân Kg", "KHÔNG THU TIỀN HỘ (0đ)", "Sổ quỹ hiện tại… vui lòng tự đếm két", cảnh báo trần bồi thường 10×.

---

## 3. P0 — Lỗi cần sửa ngay

### P0-1. Danh sách khách hàng và kho render toàn bộ dữ liệu

- **Vị trí:** `pages/CustomersPage.jsx:61` (gọi `/api/customers` không phân trang), `:340` (`filteredCustomers.map`); `pages/owner/OwnerInventoryPage.jsx:395,555,641` (map toàn bộ phiếu nhập / vật tư / NCC).
- **Bằng chứng đo được:**

| Trang                                     |                  Dòng / khối | DOM node | Button | Chiều cao desktop | Chiều cao mobile |
| ----------------------------------------- | -----------------------------: | -------: | -----: | -----------------: | ----------------: |
| `/owner/customers` & `/pos/customers` |                      120 dòng |    3.451 |    248 |            7.498px |          16.987px |
| `/owner/inventory`                      | 47 phiếu + 7 vật tư + 3 NCC |    1.908 |      7 |           12.936px |          16.215px |

- **Ảnh hưởng:** cuộn rất lâu mới tới cuối, 248 button cùng tồn tại gây nhiễu screen reader và tốn bộ nhớ; trên mobile gần như không thể định vị khách hàng ở giữa danh sách.
- **Cách sửa:** tái dùng pattern đã có ở trang Đối soát ca / Đơn giặt — phân trang 20–30 dòng phía server (hoặc nút "Tải thêm"), với kho thì gom phiếu đã duyệt vào accordion thu gọn.

### P0-2. Link logo mất tên với screen reader ở mọi màn hình < 1280px

- **Vị trí:** `components/AppLayout.jsx:236-251` — text thương hiệu nằm trong `hidden xl:block` (`:243`), nên dưới 1280px link chỉ còn icon `Sparkles` có `aria-hidden`.
- **Bằng chứng:** axe-core báo `link-name` **serious** trên cả 13 trang ở viewport 390px; đo tại 768/1024 cũng không có accessible name.
- **Cách sửa:**

```jsx
<NavLink to={logoTarget} aria-label="EVO Laundry — Trang chủ" ...>
```

### P0-3. Biểu đồ mobile cắt mất dữ liệu mới nhất và lỗi nested-interactive

- **Vị trí:** `pages/owner/OwnerDashboardPage.jsx:131-150` (chart ngày), `:420-448` (chart tháng), `:218-229` / `:490-503` (`<g role="button">`).
- **Bằng chứng:**
  - SVG `min-w-[580px]` nằm trong khung cuộn rộng **316px** → phải vuốt ngang nhưng không có scrollbar/hint.
  - Mặc định `scrollLeft = 0`: chart ngày mở ở **04/11**, các ngày **01–03/12** nằm ngoài màn hình; chart tháng cắt mất **T12 — đúng tháng hiện tại**.
  - axe-core: `nested-interactive` **serious** (2 chart) do `<g role="button">` nằm trong `<svg aria-label>` (SVG mang ngữ nghĩa graphic).
- **Cách sửa:** thêm `role="group"` cho `<svg>`; trên mobile giảm số mốc / xoay nhãn / cuộn mặc định về cuối; thêm fade + chữ "vuốt để xem thêm".

### P0-4. KPI mobile bị cắt chữ — 4/4 thẻ

- **Vị trí:** `pages/owner/OwnerDashboardPage.jsx:1009` (`text-xs … truncate`).
- **Bằng chứng đo tại 390px:** dòng phụ cần 259px nhưng chỉ có 137px; cả 4 thẻ đều bị cắt:
  - "↓ 97% so với TB 30 ngày (2.170.903đ)" → mất đúng con số quan trọng.
  - "Tại quầy & đang giặt", "Mốc >= 10 ngày lưu tiệm", "Dưới hoặc bằng tồn tối thiểu" đều bị ellipsis.
- **Cách sửa:** cho phép 2 dòng (`line-clamp-2`) hoặc rút gọn copy ("↓97% vs TB 30 ngày").

### P0-5. Header dính để lộ nội dung phía sau

- **Vị trí:** `components/AppLayout.jsx:219-220` — wrapper `sticky top-0 pt-3` trong suốt, chỉ `<header>` bên trong có nền.
- **Bằng chứng:** khi cuộn trang Khách hàng, dòng bảng hiện rõ qua khe 12px phía trên header.
- **Cách sửa:** đặt `bg-[#EEF4FA]` cho wrapper, hoặc chuyển padding vào trong header.

---

## 4. P1 — Ma sát trong luồng nghiệp vụ

### P1-6. Tra cứu SĐT trả về quá nhiều kết quả

- **Vị trí:** `components/AppLayout.jsx:385-431` (render toàn bộ `searchResults`), backend `controllers/order.controller.js:205` (SP trả tất cả).
- **Bằng chứng:** gõ `091` → **307 đơn**, 307 `role="option"` trong dropdown cao tối đa 384px.
- **Ảnh hưởng:** panel che nội dung, người dùng bàn phím phải Tab/↓ qua hàng trăm mục.
- **Cách sửa:** cap ~8 kết quả, ưu tiên `Chờ trả hàng`, hiển thị "+299 đơn khác — xem trong Đơn giặt".

### P1-7. Ô ngày/giờ hiển thị theo locale trình duyệt

- **Vị trí:** `pages/pos/PosCreateOrderPage.jsx:800,953`, `pages/pos/PosShiftsPage.jsx` (`type="datetime-local"`).
- **Bằng chứng:** với Chromium EN, ô hẹn trả hiện `12/04/2026 02:41 PM` (MM/DD, 12h) dù `<html lang="vi">`; giá trị thật là `2026-12-04T14:41` (mặc định +24h).
- **Ảnh hưởng:** trên máy lab tiếng Anh, `12/04` dễ bị đọc thành 12 tháng 4 thay vì 4 tháng 12.
- **Cách sửa:** thêm hint `(dd/mm/yyyy)` cạnh label, hoặc dùng control ngày/giờ riêng thay vì phụ thuộc locale máy.

### P1-8. "Trả đồ ngay (Đã trả hàng)" mặc định được tick

- **Vị trí:** `pages/pos/PosOrdersPage.jsx:94` (`useState(true)`), `:1266-1274`.
- **Ảnh hưởng:** chỉ cần bấm "Xác nhận Thu" là đơn chuyển sang Đã trả hàng — thay đổi trạng thái không thể hoàn tác ngoài ý muốn.
- **Cách sửa:** mặc định `false`, hoặc yêu cầu xác nhận riêng khi tick.

### P1-9. Bảng dài thiếu header dính và chưa tối ưu mobile

- **Vị trí:** `pages/CustomersPage.jsx:319-331`.
- **Hiện trạng:** `min-w-[920px]` + `overflow-x-auto` (tốt, không bóp cột), nhưng:
  - `<thead>` không `sticky` → cuộn 7.500px là mất tên cột;
  - bảng ~990px trong khung 356px; cột "Họ tên" không `whitespace-nowrap` nên tên wrap 3 dòng, mỗi dòng cao ~145px.
- **Cách sửa:** `sticky top-0 z-10` cho `thead`; mobile chuyển sang card layout (như trang Đơn giặt) hoặc ẩn bớt cột phụ.

### P1-10. Tap target dưới 24px (WCAG 2.5.8)

- **Bằng chứng đo được:** link SĐT cao **20px**, nút "Thêm dòng" cao **16px**, điểm dữ liệu chart rộng **17px** trên mobile.
- **Cách sửa:** tăng `py` cho link/nút text; chart point dùng vùng chạm ẩn lớn hơn.

### P1-11. Typography nghiêng về mật độ hơn khả năng đọc

- **Thống kê toàn `frontend/src`:** `text-xs` **306**, `text-[11px]` **19**, `text-sm` **170**, `text-base` **34**, `text-lg` **2**.
- **Ảnh hưởng:** tên khách, số tiền, ghi chú đều 12px; trên tablet quầy cách 50–70cm rất khó đọc.
- **Đề xuất:** nội dung chính 14px, metadata 12px, số tiền quan trọng ≥16px + `font-data`.

### P1-12. POS Orders lệch cột kanban

- **Vị trí:** `pages/pos/PosOrdersPage.jsx:746` (`items-start` đã đúng).
- **Hiện trạng:** cột "Chờ nhập cân nặng" chỉ 1 thẻ, cột "Chờ khách lấy hàng" 8 thẻ → khoảng trắng lớn bên trái.
- **Đề xuất:** khi số thẻ ≤1, gom "Chờ cân" thành dải ngang phía trên kanban.

### P1-13. Empty state shipper quá sơ sài

- **Vị trí:** `pages/shipper/ShipperDashboardPage.jsx:96-99,150`.
- **Hiện trạng:** chỉ một câu text; nút "Tải lại" bị wrap 2 dòng trong nút 64px.
- **Đề xuất:** icon + giải thích + nút full-width; phân biệt "không có chuyến" với "đã hoàn thành hôm nay".

### P1-14. POS Inventory: quá nhiều CTA primary và vùng cuộn không focus được

- **Vị trí:** `pages/pos/PosInventoryPage.jsx:273` (mỗi dòng một nút primary "Ghi nhận dùng hết vật tư"), `:416,455` (`max-h-72 overflow-y-auto`).
- **Bằng chứng:** 7 nút primary cùng cấp; axe-core báo `scrollable-region-focusable` **serious** cho 2 vùng cuộn.
- **Đề xuất:** hạ nút xuống outline/icon, giữ 1 primary cho "Gửi phiếu nhập"; thêm `tabIndex={0}` + `role="region"` + `aria-label` cho vùng cuộn.

### P1-15. Drawer mobile không khoá scroll nền

- **Vị trí:** `components/AppLayout.jsx:56-73`.
- **Bằng chứng:** mở drawer → `getComputedStyle(document.body).overflow === 'visible'`; focus vào "Đóng menu" và Esc trả focus về hamburger đã đúng.
- **Đề xuất:** set `body { overflow: hidden }` khi mở, khôi phục khi đóng.

### P1-16. Sticky bar hiện "0đ" khi giỏ chỉ có dịch vụ Kg

- **Vị trí:** `pages/pos/PosCreateOrderPage.jsx:1015-1019`.
- **Bằng chứng:** thêm "Giặt áo quần" → bar hiện "Tổng tạm tính (1 dịch vụ) **0đ**" vì chờ cân.
- **Ảnh hưởng:** nhân viên tưởng thao tác thất bại.
- **Đề xuất:** hiển thị "Chờ cân Kg" hoặc "0đ (chờ cân)" thay vì 0đ trần.

### P1-17. Dữ liệu seed làm dashboard mất độ tin cậy

- **Bằng chứng:** "Khách thân thiết **119/120**" khiến bộ lọc phân khúc vô nghĩa; "Doanh thu hôm nay 55.000đ, ↓97%" lệch mạnh so với trung bình 30 ngày.
- **Đề xuất:** rà lại phân bố seed để các KPI/filter có ý nghĩa trình diễn (một nhóm khách vãng lai, nhóm quay lại, nhóm thân thiết rõ ràng).

---

## 5. P2 — Design system & Accessibility polish

### P2-18. Token có nhưng gần như không được dùng

- **Bằng chứng:** **725** giá trị hex hardcode trong JSX; `bg-primary` = **0** lần, `text-primary` = 1, `bg-canvas` = 2.
- `MASTER.md` đã khớp palette với `index.css` (tốt), nhưng code chưa consume token nên drift sẽ quay lại.
- **Đề xuất:** thay dần `bg-[#0369A1]` → `bg-primary`, `border-[#D8E4F0]` → `border-border-subtle`, `bg-[#EEF4FA]` → `bg-canvas` theo từng module.

### P2-19. Menu "Thao tác khác" thiếu ngữ nghĩa popup

- **Vị trí:** `pages/pos/PosOrdersPage.jsx:971`.
- **Hiện trạng:** có `aria-expanded` nhưng thiếu `aria-haspopup="menu"` và `aria-controls`.
- **Đề xuất:** bổ sung, và đóng menu bằng Esc/click-outside.

### P2-20. Console error 404 trên trang đăng nhập

- **Hiện trạng:** `/favicon.ico` không tồn tại → một lỗi 404 trong console.
- **Đề xuất:** thêm favicon hoặc `<link rel="icon" href="data:,">`.

---

## 6. Đối chiếu WCAG 2.2 Level AA

| Tiêu chí                       | Trạng thái | Ghi chú                                                                               |
| -------------------------------- | ------------ | -------------------------------------------------------------------------------------- |
| 1.1.1 Non-text Content           | ⚠️         | Link logo mất tên dưới 1280px                                                      |
| 1.3.1 Info and Relationships     | ✅           | `<th scope="col">`, `aria-pressed` cho tab, `aria-labelledby` cho modal          |
| 1.4.3 Contrast (Minimum)         | ✅           | axe-core không phát hiện vi phạm                                                   |
| 1.4.4 Resize Text                | ✅           | Dùng rem/utility                                                                      |
| 1.4.10 Reflow                    | ✅           | Không tràn ngang tại 390/768/1024/1280/1440                                         |
| 1.4.11 Non-text Contrast         | ✅           | Không còn cặp màu dưới 3:1                                                       |
| 2.1.1 Keyboard                   | ⚠️         | Chart có ↑/↓/Enter; vùng cuộn kho chưa focus được                             |
| 2.1.2 No Keyboard Trap           | ✅           | Modal trap đúng, Esc thoát được                                                  |
| 2.4.3 Focus Order                | ✅           | Drawer nhận focus và trả focus về hamburger                                        |
| 2.4.7 Focus Visible              | ✅           | `:focus-visible` + ring từng component                                              |
| 2.5.8 Target Size (Minimum 24px) | ❌           | Link SĐT 20px, "Thêm dòng" 16px, chart point 17px                                   |
| 3.3.1 Error Identification       | ⚠️         | Có `aria-invalid` ở form chốt ca/bồi thường; form lập đơn còn dùng banner |
| 3.3.2 Labels or Instructions     | ✅           | Label đầy đủ, `sr-only` đúng chỗ                                              |
| 4.1.2 Name, Role, Value          | ⚠️         | Logo thiếu tên; "Thao tác khác" thiếu `aria-haspopup`                           |
| 4.1.3 Status Messages            | ✅           | `role="alert"` / `aria-live` cho lỗi và số kết quả                            |

---

## 7. Đã khắc phục so với bản review tĩnh trước

| #     | Mục trước                               | Trạng thái | Bằng chứng                                                                              |
| ----- | ------------------------------------------ | ------------ | ----------------------------------------------------------------------------------------- |
| P0-1  | Tiêu đề tab mojibake                    | ✅           | `index.html` là UTF-8 hợp lệ: "EVO Laundry — Hệ thống Quản lý Giặt Sấy & POS" |
| P0-2  | Esc đóng 2 modal                         | ✅           | Mở chi tiết → In K80 → Esc: còn đúng 1 dialog                                      |
| P0-3  | Dropdown SĐT không đóng được        | ✅           | Esc, click-outside, ↑/↓, `aria-activedescendant` đều hoạt động                   |
| P0-4  | Drawer thiếu focus management             | ⚠️         | Focus + Esc đã đúng; **vẫn thiếu khoá scroll nền**                          |
| P0-5  | Nút xoá giỏ thiếu nhãn/contrast       | ✅           | `aria-label="Xóa dịch vụ … khỏi giỏ"`, 36×36px                                   |
| P0-6  | Prefill tiền chốt ca                     | ✅           | Ô trống + "Sổ quỹ hiện tại: 0đ – vui lòng tự đếm két"                        |
| P1-7  | 4 nút trạng thái ngang hàng            | ✅           | Stepper + "Bước tiếp theo" + "Thao tác khác"                                         |
| P1-8  | Nút giao thất bại quá nặng            | ✅           | Đã hạ xuống `evo-btn-secondary`                                                     |
| P1-9  | Không có tổng tiền dính đáy         | ✅           | Sticky bar 65px ở mobile khi giỏ có dịch vụ                                          |
| P1-10 | Ô tiền không format                     | ✅           | `MoneyInput` dùng ở chốt ca, nhập kho, bồi thường                                |
| P1-11 | Input 14px gây zoom iOS                   | ✅           | Đo được `font-size: 16px` trên mobile                                              |
| P1-12 | Bảng co cột                              | ✅           | `min-w-[920px]` + `overflow-x-auto`                                                   |
| P1-15 | Thiếu ErrorBoundary/PageLoader            | ✅           | `ErrorBoundary`, `PageLoader`, `EmptyState` đã có                                |
| P2-22 | Hai implementation modal                   | ✅           | `ReceiptPrintModal` dùng lại `Modal`                                                |
| P2-23 | `document.title` không đổi theo route | ✅           | `RouteTitleManager` trong `App.jsx`                                                   |

---

## 8. Ma trận responsive (đo trên app thật)

| Breakpoint | Khu vực           | Kết quả                                                             | Mức        |
| ---------- | ------------------ | --------------------------------------------------------------------- | ----------- |
| 390px      | Header             | Không tràn; brand text ẩn → **link logo mất tên**         | Cao         |
| 390px      | Dashboard          | KPI cắt 4/4 dòng phụ; chart cuộn ngang, mất dữ liệu mới nhất | Cao         |
| 390px      | Bảng khách hàng | 990px trong khung 356px, tên wrap 3 dòng, dòng cao ~145px          | Cao         |
| 390px      | Lập đơn         | Sticky tổng tiền hoạt động; hiện "0đ" với dịch vụ Kg        | Trung bình |
| 390px      | POS Orders         | Card 1 cột, dễ đọc                                                | Thấp       |
| 768px      | Header             | Vừa khít (720px), không tràn; nav ẩn → hamburger                | Thấp       |
| 1024px     | Header + nav       | Vừa khít (960px), nav hiển thị đủ 7 mục                        | Thấp       |
| 1280px     | Toàn hệ thống   | Brand text hiện, bố cục ổn                                        | Thấp       |
| 1440px     | Toàn hệ thống   | `max-w-[1440px]` căn giữa, ổn                                    | Thấp       |

---

## 9. Lộ trình đề xuất

### Đợt 1 — Quick wins (≈ 2–3 giờ)

- [ ] P0-2 `aria-label` cho link logo
- [ ] P0-4 cho KPI 2 dòng hoặc rút copy
- [ ] P0-5 nền cho sticky header
- [ ] P1-8 bỏ tick mặc định "Trả đồ ngay"
- [ ] P1-15 khoá scroll khi mở drawer
- [ ] P1-16 copy "Chờ cân Kg" cho sticky bar
- [ ] P2-20 favicon

### Đợt 2 — Dữ liệu & mobile (≈ 1 ngày)

- [ ] P0-1 phân trang khách hàng + kho
- [ ] P0-3 chart mobile + `role="group"`
- [ ] P1-6 cap kết quả tra cứu SĐT
- [ ] P1-9 `thead` sticky + card layout mobile
- [ ] P1-10 tăng tap target
- [ ] P1-13 empty state shipper
- [ ] P1-14 phân cấp CTA kho + vùng cuộn focus được

### Đợt 3 — Nền tảng (≈ 2–3 ngày)

- [ ] P1-7 control ngày/giờ có hint dd/mm/yyyy
- [ ] P1-11 nâng cỡ chữ nội dung chính
- [ ] P2-18 thay hex bằng token theo từng module
- [ ] P2-19 `aria-haspopup` cho menu
- [ ] P1-17 rà lại phân bố dữ liệu seed

---

## 10. Kịch bản kiểm thử sau khi sửa

**Visual (390 / 768 / 1024 / 1440):**

1. Header không tràn, không lộ nội dung qua khe phía trên khi cuộn.
2. Dashboard mobile: KPI đọc được đầy đủ; chart hiển thị mốc mới nhất.
3. Danh sách khách hàng/kho: phân trang hoạt động, cuộn tới cuối nhanh.
4. Bảng khách hàng mobile: không có dòng cao bất thường, tên không wrap 3 dòng.

**Keyboard-only:**

5. Tab từ đầu trang → skip-link xuất hiện.
6. Mở drawer → focus vào mục đầu; Esc đóng, trả focus về hamburger; nền không cuộn.
7. Dropdown SĐT: ↑/↓ chọn, Enter mở đơn, Esc đóng, click-outside đóng.
8. Modal chi tiết → In K80 → Esc chỉ đóng phiếu in.
9. Hai vùng cuộn ở trang Vật tư nhận focus bằng Tab.

**Screen reader (NVDA / VoiceOver):**

10. Logo đọc "EVO Laundry — Trang chủ" ở mọi breakpoint.
11. Nút xoá giỏ đọc "Xóa dịch vụ … khỏi giỏ".
12. Tab filter đọc trạng thái đã chọn.

**Nghiệp vụ:**

13. Thêm dịch vụ Kg → sticky bar không hiện "0đ" gây hiểu nhầm.
14. Thu tiền không tick "Trả đồ ngay" → đơn giữ trạng thái Chờ trả hàng.

---

## 11. Phụ lục

### A. Số liệu đo được

| Chỉ số                                                    |                                                                        Giá trị |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------: |
| File JSX/JS/CSS                                             |                                                                               24 |
| Tổng dòng                                                 |                                                                          ~10.900 |
| Màn hình × breakpoint đã chụp                         |                                                26 (13 × 2) + 3 kiểm tra header |
| Giá trị hex hardcode                                      |                                                                              725 |
| `text-xs` / `text-[11px]` / `text-sm` / `text-base` |                                                              306 / 19 / 170 / 34 |
| `<table>`                                                 |                                                                               10 |
| `<button>`                                                |                                                                              112 |
| Vi phạm axe serious                                        | 3 loại (`link-name`, `nested-interactive`, `scrollable-region-focusable`) |
| Vi phạm contrast                                           |                                                                                0 |
| Tràn ngang tại 390/768/1024/1280/1440                     |                                                                                0 |
| DOM node trang Khách hàng                                 |                                                                            3.451 |
| DOM node trang Kho                                          |                                                                            1.908 |
| Chiều cao trang Khách hàng (desktop / mobile)            |                                                               7.498px / 16.987px |
| Chiều cao trang Kho (desktop / mobile)                     |                                                              12.936px / 16.215px |

### B. File đã rà soát

`App.jsx`, `main.jsx`, `index.css`, `index.html`, `api/client.js`, `context/AuthContext.jsx`, `utils/format.js`, `components/AppLayout.jsx`, `components/Modal.jsx`, `components/ConfirmDialog.jsx`, `components/ReceiptPrintModal.jsx`, `components/PageState.jsx`, `components/ErrorBoundary.jsx`, `components/MoneyInput.jsx`, `pages/LoginPage.jsx`, `pages/CustomersPage.jsx`, `pages/pos/PosOrdersPage.jsx`, `pages/pos/PosCreateOrderPage.jsx`, `pages/pos/PosShiftsPage.jsx`, `pages/pos/PosInventoryPage.jsx`, `pages/owner/OwnerDashboardPage.jsx`, `pages/owner/OwnerInventoryPage.jsx`, `pages/owner/OwnerServicesPage.jsx`, `pages/owner/OwnerShiftsPage.jsx`, `pages/owner/OwnerStaffAuditPage.jsx`, `pages/owner/OwnerIncidentsOverduePage.jsx`, `pages/owner/OwnerRoutes.jsx`, `pages/shipper/ShipperDashboardPage.jsx`, `design-system/evo-laundry/MASTER.md`, `backend/src/controllers/order.controller.js`.

### C. Quy ước mức độ

| Mức         | Định nghĩa                                                                          |
| ------------ | -------------------------------------------------------------------------------------- |
| **P0** | Lỗi rõ ràng, tái hiện được, ảnh hưởng trực tiếp thao tác hoặc dữ liệu |
| **P1** | Ma sát làm chậm / dễ sai trong luồng chính                                       |
| **P2** | Nhất quán, maintainability, a11y polish                                              |

### D. Giới hạn

- Đánh giá trên dữ liệu seed hiện tại (120 khách hàng, 47 phiếu nhập).
- Chưa kiểm thử trên Safari/iOS thật; kết luận về zoom input dựa trên `font-size` đo được (16px).
- Chưa đo hiệu năng runtime (Lighthouse); nhận định hiệu năng dựa trên số DOM node và chiều cao trang.
