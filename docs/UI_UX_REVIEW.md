# Báo cáo Đánh giá UI/UX — EVO Laundry

> **Bản đánh giá mới hơn cho commit `d6b740c`** có kết quả kiểm tra trực tiếp bằng Edge DevTools, ảnh của 5 màn hình và kết quả 26/26 bước E2E. [Mở báo cáo cập nhật](PROJECT_REVIEW.md)

| Thông tin | Giá trị |
| --------- | ------- |
| **Dự án** | EVO Laundry — Hệ thống Quản lý Vận hành & POS |
| **Phạm vi** | Toàn bộ `frontend/src` (28 file: 27 `.jsx/.js` + 1 `.css`, 13.106 dòng) |
| **Ngày đánh giá** | 05/12/2026 — cập nhật sau commit `60764eb` |
| **Phương pháp** | Rà soát toàn bộ mã nguồn, đối chiếu từng mục của bản 05/12 trước đó, đo chỉ số tĩnh và chạy `npm run build` (Vite 8.3.8). Không chạy axe-core/Lighthouse và không chụp ảnh live mới. |
| **Trạng thái build** | ✅ Pass — 2.185 module; JS chính 289,20 kB (91,52 kB gzip), CSS 70,76 kB (11,58 kB gzip), 1,99 s; **không còn cảnh báo chunk > 500 kB** |
| **Điểm tổng** | **8,9 / 10** (bản 05/12 trước: 8,4 — 19 mục đã đóng, 3 mục còn một phần, 1 mục còn mở) |

---

## 1. Tóm tắt điều hành

Commit `60764eb` (*“perf(owner): optimize admin load latency and apply UI/UX review fixes”*) đã xử lý gần như toàn bộ danh sách P1/P2/P3 của bản trước. Kiểm chứng lại trên mã nguồn hiện tại:

- **Phản hồi sau tạo đơn đã đúng:** banner thành công có `role="status"`, `aria-live`, `tabIndex={-1}`, tự cuộn tới và nhận focus; lỗi giỏ trống cũng cuộn tới banner (`PosCreateOrderPage.jsx:216-229`, `:236-241`, `:381-418`).
- **Điều hướng SPA đã đổi focus:** `RouteTitleManager` cập nhật `document.title`, phát live region và focus `#main-content` (`App.jsx:47-77`; `<main tabIndex={-1}>` ở `AppLayout.jsx:750-754`).
- **Bảng đã đồng nhất:** 11/11 bảng có `<caption>`, `thead` sticky và vùng cuộn `role="region"` + `tabIndex={0}`.
- **Code-splitting hoàn tất:** mọi trang nghiệp vụ dùng `React.lazy` + `Suspense`; build tách 28 tệp JS, không còn cảnh báo kích thước.
- **Design token đã gom:** toàn bộ hex (25 lần, 23 giá trị) nằm trong `index.css`; dashboard dùng `var(--color-chart-*)`.
- **Icon button đã chuẩn hoá:** `.evo-icon-btn` 40px, 44px khi `pointer: coarse` (`index.css:99-113`), dùng ở 10 vị trí.
- **Trạng thái chọn đã được đọc:** 21 `aria-pressed` phủ tab lọc, toggle biểu đồ, chip trạng thái, nút hiện mật khẩu.

Điểm còn mở không còn là lỗi chặn luồng. Nội dung còn lại tập trung vào **bốn nhóm**:

1. **Typography vẫn là nợ kỹ thuật lớn nhất.** Toàn bộ `frontend/src` có **348 lần `text-xs` (12px)**, trong đó nhiều nút hành động và nhãn form là chữ 12px. Đây là vấn đề đọc tại quầy cách 50–70 cm, không phải lỗi WCAG.
2. **Phản hồi trong modal chi tiết đơn chưa được cuộn tới.** Banner `actionSuccess` / `actionError` nằm đầu nội dung modal cuộn, còn thao tác nằm cuối modal (`PosOrdersPage.jsx:1066-1084`).
3. **Trạng thái tải chưa đồng nhất.** `PageLoader` có `role="status"` nhưng nhiều bảng/khối vẫn dùng text trần, không `aria-busy`, không live region.
4. **Vài chi tiết ARIA còn lệch chuẩn:** `aria-controls` của menu “Thao tác khác” luôn trỏ tới phần tử chỉ render khi mở; menu `role="menu"` chưa có điều hướng phím mũi tên; lỗi đăng nhập gắn `aria-invalid` cho cả hai trường.

Không có mục nào khiến giao diện không dùng được. Đây là bản review của một sản phẩm đã ổn định, chuyển từ “sửa lỗi” sang **tinh chỉnh khả năng đọc và độ nhất quán vận hành**.

### 5 việc nên làm ngay

1. Nâng sàn chữ nội dung chính lên **13–14px**; chỉ giữ 12px cho metadata và badge.
2. Đưa phản hồi thành công/lỗi trong modal chi tiết đơn vào tầm mắt (cuộn tới hoặc toast).
3. Dùng chung `PageLoader`/`TableSkeleton` có `aria-busy` + live region cho mọi trạng thái tải.
4. Nâng vùng chạm hành động chính tại quầy lên **44px** (hiện còn 31 chỗ `min-h-[36px]`).
5. Sửa `aria-controls` của menu “Thao tác khác” và bổ sung điều hướng phím cho `role="menu"`.

### Scorecard theo khu vực

| Khu vực | Điểm | Nhận xét ngắn |
| ------- | ---: | ------------- |
| Kiến trúc thị giác & nhận diện | 9,2 | Palette băng–cobalt–cyan, pill nav và floating header nhất quán |
| Luồng nghiệp vụ POS | 9,0 | Validate theo trường, banner tạo đơn đã cuộn/focus; còn phản hồi trong modal |
| Responsive | 8,8 | Bảng cuộn ngang có kiểm soát; preview K80 đã chống tràn; header 360px vẫn chật |
| Accessibility | 8,8 | Nền tảng tốt; còn menu, login và loading là các điểm nhỏ |
| Trạng thái hệ thống (loading/empty/error) | 8,6 | `PageLoader`/`EmptyState` tốt nhưng chưa phủ hết bảng và modal |
| Design system & maintainability | 8,9 | Token gom một nguồn, nút biến thể có class; còn file route chết |
| Microcopy tiếng Việt | 9,2 | Tự nhiên, đúng thuật ngữ nghiệp vụ, hướng dẫn rõ |

---

## 2. Điểm mạnh nên giữ

- **Một component phản hồi duy nhất:** `StatusBanner` (`StatusBanner.jsx:13-44`) tự cuộn, tự focus, tôn trọng `prefers-reduced-motion`, dùng `role="alert"` cho lỗi và `role="status"` cho thành công. Được dùng ở hầu hết trang owner/POS/shipper; hai màn POS quan trọng dùng banner tùy biến nhưng cùng pattern.
- **Tạo đơn có phản hồi đúng:** banner thành công nằm trong tầm mắt và nhận focus (`PosCreateOrderPage.jsx:216-229`, `:381-418`); lỗi giỏ trống cũng cuộn tới (`:236-241`).
- **Điều hướng có thông báo:** đổi route cập nhật tiêu đề, phát live region và focus `<main>` (`App.jsx:47-77`, `AppLayout.jsx:750-754`).
- **Skip link hoạt động:** hiện khi focus, nhảy tới `#main-content` (`AppLayout.jsx:228-233`).
- **Bảng đạt chuẩn đọc:** 11/11 bảng có `<caption class="sr-only">`, `thead sticky top-0 z-10`, vùng cuộn `role="region"` + `tabIndex={0}` + `aria-label`.
- **Code-splitting:** 12 trang lazy (`App.jsx:9-28`), build tách 28 tệp JS theo trang và component dùng chung; trang nặng nhất `PosOrdersPage` 49,58 kB (11,26 kB gzip), không còn chunk > 500 kB.
- **Token màu tập trung:** 25 hex, 23 giá trị khác nhau, **tất cả trong `index.css`**; chart dùng `var(--color-chart-*)` (`index.css:18-24`).
- **Icon button chuẩn hoá:** `.evo-icon-btn` 40px desktop / 44px coarse pointer (`index.css:99-113`), dùng ở 10 vị trí.
- **Combobox tra cứu SĐT đúng ARIA:** `role="combobox"`, `aria-expanded`, `aria-controls` có điều kiện, `aria-activedescendant`, ↑/↓/Enter/Esc (`AppLayout.jsx:303-351`).
- **Modal native `<dialog>`:** top-layer thật, `showModal()`, `onCancel`, lưu/trả focus, click-outside không đóng khi đang xử lý (`Modal.jsx:82-141`).
- **Phiếu K80:** `@media print` chỉ in `#k80-receipt-print`, khổ 80mm, preview có `overflow-x-auto` + `max-w-full` (`index.css:190-230`, `ReceiptPrintModal.jsx:38-41`).
- **Form lập đơn:** `noValidate`, lỗi theo trường, `aria-invalid`, `aria-describedby`, focus trường lỗi đầu tiên (`PosCreateOrderPage.jsx:236-340`, `:760-950`).
- **Biểu đồ có bàn phím và trạng thái chọn:** bar `role="button"` + `aria-pressed` (`OwnerDashboardPage.jsx:515-528`), toggle Ngày/Tuần/Tháng có `aria-pressed` (`:1107-1119`).
- **Safe-area:** `scroll-padding-bottom` và thanh submit mobile dùng `env(safe-area-inset-bottom)` (`index.css:36`, `PosCreateOrderPage.jsx:1088`).
- **Giảm chuyển động:** CSS tắt animation khi `prefers-reduced-motion` (`index.css:115-126`), `StatusBanner` đổi sang `behavior: 'auto'`.

---

## 3. Ưu tiên cao (P1)

### P1-1. Typography vẫn nghiêng về mật độ hơn khả năng đọc

- **Thống kê toàn `frontend/src` (05/12/2026):**

  | Lớp | Số lần | Ghi chú |
  | --- | ---: | ------- |
  | `text-xs` (12px) | **348** | Không đổi so với bản trước; vẫn là lớp phổ biến nhất |
  | `text-[11px]` | 8 | **Chỉ còn trong phiếu in K80** (`ReceiptPrintModal.jsx:47-160`) |
  | `text-[10px]` | 3 | **Chỉ còn trong phiếu in K80** (`ReceiptPrintModal.jsx:54,97,160`) |
  | `text-[13px]` | 10 | Nhãn form lập đơn và phiếu nhập (`PosCreateOrderPage.jsx:749-977`, `PosInventoryPage.jsx:355,373`) |
  | `text-sm` (14px) | 178 | Nội dung chính |
  | `text-base` (16px) | 50 | Tiêu đề, số tiền, input mobile |

- **Phân bố `text-xs` theo file (cao nhất):** `PosOrdersPage.jsx` 73, `CustomersPage.jsx` 34, `OwnerInventoryPage.jsx` 31, `PosCreateOrderPage.jsx` 30, `OwnerDashboardPage.jsx` 29, `PosShiftsPage.jsx` 27.
- **Vị trí tương tác đáng chú ý:**
  - Nút chuyển trạng thái đơn và “Thao tác khác”: `PosOrdersPage.jsx:1160`, `:1174` — `text-xs`.
  - Nút Sửa/Xóa khách hàng trên mobile: `CustomersPage.jsx:434` — `text-xs`; nút “Xem thêm” `:553` — `text-xs sm:text-sm`.
  - Nút “Xuất dùng” và “Thêm dòng” kho vật tư: `PosInventoryPage.jsx:260`, `:311` — `text-xs`.
  - CTA trên banner tạo đơn: `PosCreateOrderPage.jsx:405`, `:412` — `text-xs`.
  - Toggle chu kỳ biểu đồ: `OwnerDashboardPage.jsx:1112` — `text-xs`.
  - Link chuyển phân hệ trên header: `AppLayout.jsx:282`; chip lọc shipper: `ShipperDashboardPage.jsx:117`.
  - Chip lọc mốc quá hạn: `OwnerIncidentsOverduePage.jsx:391` — `text-xs sm:text-sm`.
- **Ảnh hưởng:** tại quầy giặt, khoảng cách mắt–màn hình 50–70 cm, chữ 12px liên tục trong ca 5 tiếng gây mỏi mắt và tăng thao tác nhầm. Đây là ma sát đọc/nhập liệu trực tiếp trên luồng chính, không phải lỗi WCAG (WCAG không quy định cỡ chữ tối thiểu).
- **Đề xuất thang chữ tối thiểu:**

  | Vai trò | Cỡ | Ghi chú |
  | ------- | --- | ------- |
  | Nội dung chính (tên khách, tên dịch vụ, ghi chú) | **14px** | `text-sm` |
  | Nhãn form, nhãn cột, nút hành động | **13px** | `text-[13px]` hoặc token `text-label` |
  | Metadata phụ (mã đơn, timestamp, badge) | **12px** | Sàn tuyệt đối |
  | Số tiền quan trọng | **≥16px** | `text-base` + `font-data` |
  | Phiếu in K80 | 10–12px | Ngoại lệ hợp lý cho giấy nhiệt 80mm |

- **Cách làm gọn:** thêm token `--text-label: 0.8125rem` (13px) vào `@theme`, thay dần các `text-xs` ở nút/nhãn; giữ `text-xs` cho badge và metadata. Không dùng `sm:text-xs` cho ô nhập tiền.
- **Ưu tiên:** P1 — ma sát đọc tại quầy.

---

## 4. Ma sát trung bình (P2)

### P2-1. Trạng thái tải chưa đồng nhất và thiếu thông báo cho screen reader

- **Đã tốt:** `PageLoader` có `role="status"` + `aria-live` (`PageState.jsx:8-22`), được dùng cho Suspense và shipper (`ShipperDashboardPage.jsx:131-134`); skeleton POS có `aria-busy="true"` (`PosOrdersPage.jsx:847`); dashboard có `aria-busy` (`OwnerDashboardPage.jsx:1125`, `:1170`, `:1231`).
- **Còn text trần, không `aria-busy`, không live region:**
  - Danh sách khách hàng mobile: `CustomersPage.jsx:372-373`.
  - Bảng khách hàng desktop: `CustomersPage.jsx:470`.
  - Lịch sử đơn trong modal khách hàng: `CustomersPage.jsx:753`.
  - Bảng giá dịch vụ khi lập đơn: `PosCreateOrderPage.jsx:459-462`.
  - Chi tiết đơn trong modal POS: `PosOrdersPage.jsx:1059-1062`.
- **Ảnh hưởng:** người dùng screen reader không biết nội dung đang tải; người dùng thường thấy khoảng trắng hoặc dòng chữ nhỏ, dễ tưởng ứng dụng treo.
- **Đề xuất:** tạo `TableSkeleton` / `InlineLoader` dùng chung, đặt `aria-busy="true"` trên vùng chứa và thêm `<span className="sr-only" role="status">Đang tải…</span>`. Với bảng, giữ nguyên header và chỉ thay `<tbody>`.

### P2-2. Phản hồi trong modal chi tiết đơn không được cuộn tới

- **Vị trí:** banner `actionError` / `actionSuccess` ở đầu nội dung modal (`PosOrdersPage.jsx:1066-1084`); các thao tác nằm cuối modal — nhập cân nặng (`:1327-1365`), thu tiền/trả đồ (`:1523-1560`), gửi hồ sơ sự cố (`:1858-1864`).
- **Hiện trạng:** thân modal cuộn độc lập (`Modal.jsx:133`). Sau khi lưu cân nặng hoặc thu tiền ở cuối, banner thành công/lỗi xuất hiện ở đầu nhưng viewport modal vẫn ở cuối — người dùng không thấy. Banner vẫn được đọc lên nhờ `role`, nhưng phản hồi thị giác bị mất.
- **Đề xuất:** dùng lại `StatusBanner` với `autoScroll` + `autoFocus`, hoặc đặt toast cố định trong modal, hoặc cuộn `dialog` body về đầu khi `actionSuccess`/`actionError` đổi. Tránh cuộn khi người dùng đang nhập dở ô khác.

### P2-3. Vùng chạm hành động chính vẫn phổ biến ở 36px

- **Bằng chứng:** `min-h-[36px]` xuất hiện **31 lần**, `min-h-[32px]` **8 lần**, `min-h-[40px]` 1 lần; `.evo-icon-btn` 40/44px chỉ dùng 10 lần.
- **Đánh giá WCAG 2.2 AA:** ngưỡng 2.5.8 là **24×24px** — toàn bộ hiện tại đạt AA. Tuy nhiên 36px vẫn dưới khuyến nghị 44px cho ngữ cảnh quầy (tay ướt, có thể đeo găng, thao tác nhanh).
- **Vị trí tiêu biểu:** CTA banner tạo đơn `PosCreateOrderPage.jsx:405,412`; nút “Xuất dùng” `PosInventoryPage.jsx:260`; chip lọc `PosOrdersPage.jsx:688`, `:788`; nút “Thử lại” `PageState.jsx:61`.
- **Đề xuất:** nâng hành động chính trong luồng POS lên `min-h-[44px]`; giữ 36px cho nút phụ/metadata. Có thể thêm utility `.evo-touch` để tránh lặp.

---

## 5. Polish (P3)

| # | Vấn đề | Vị trí | Cách sửa |
| - | ------ | ------ | -------- |
| P3-1 | `aria-controls` của menu “Thao tác khác” luôn trỏ tới `id` chỉ render khi mở; `role="menu"` chưa có điều hướng phím mũi tên hay focus vào mục đầu | `PosOrdersPage.jsx:1170-1190` | Chỉ set `aria-controls` khi `otherActionsOpen`; focus mục đầu khi mở; xử lý ↑/↓/Home/End/Esc và trả focus về trigger; hoặc bỏ `role="menu"` nếu chỉ là popover nút |
| P3-2 | Lỗi đăng nhập gắn `aria-invalid` cho cả hai trường với mọi lỗi (kể cả lỗi mạng/mật khẩu sai), không có `aria-describedby` tới thông báo; `role="alert"` đi kèm `aria-live="polite"` gây nhiễu | `LoginPage.jsx:80-88`, `:105`, `:131` | Gắn lỗi theo trường nếu xác định được; nếu lỗi chung, đặt `id` cho banner và `aria-describedby` trên form/2 input; bỏ `aria-live` thừa |
| P3-3 | `OwnerRoutes.jsx` là file route chết, trùng logic lazy với `App.jsx` | `pages/owner/OwnerRoutes.jsx:1-27` | Xoá file hoặc dùng nó làm nguồn route duy nhất để tránh lệch cấu hình |
| P3-4 | Phiếu K80 dùng 10–11px cho nhãn phụ và footer | `ReceiptPrintModal.jsx:47,54,58,97,160` | Chấp nhận được cho giấy nhiệt; nếu in thực tế khó đọc, nâng footer lên 11px và kiểm tra trên máy in 80mm |
| P3-5 | Ba lối vào cùng bộ lọc “chờ cân”: chip hero, toggle thanh lọc và banner “Bỏ lọc” | `PosOrdersPage.jsx:684-699`, `:784-801`, `:818-830` | Giữ chip hero + banner trạng thái, bỏ toggle trùng; hoặc ngược lại |
| P3-6 | Ô tra cứu SĐT cố định 160px dưới `sm`, placeholder bị cắt | `AppLayout.jsx:298` (`w-40 sm:w-52 …`) | Dưới 400px thu gọn thành nút icon mở overlay tìm kiếm |
| P3-7 | `aria-live` dư trên các khối `role="alert"` | `CustomersPage.jsx:578`, `PosOrdersPage.jsx:1069`, `LoginPage.jsx:83` | `role="alert"` đã ngầm định assertive; bỏ `aria-live="polite"` để tránh cấu hình mâu thuẫn |

---

## 6. Đối chiếu WCAG 2.2 Level AA

| Tiêu chí | Trạng thái | Ghi chú |
| -------- | ---------- | ------- |
| 1.1.1 Non-text Content | ✅ | Logo có `aria-label`; icon trang trí `aria-hidden` |
| 1.3.1 Info and Relationships | ✅ | `<th scope="col">`, `<caption>`, `aria-labelledby` modal, `aria-pressed` cho toggle |
| 1.4.3 Contrast (Minimum) | ✅ | `slate-500/white` 4,76:1; `amber-ink/amber-50` 4,84:1; `emerald-ink` 5,21:1; `danger-ink` 5,72:1; `primary/white` 5,93:1. `slate-500` trên `bg-canvas` chỉ 4,30:1 nhưng hiện dùng cho icon/placeholder, không dùng làm chữ nội dung |
| 1.4.4 Resize Text | ✅ | Dùng rem/utility; không khoá `font-size` toàn cục |
| 1.4.10 Reflow | ✅ | Không tràn ngang 390/768/1024/1440; preview K80 đã có `overflow-x-auto` + `max-w-full` |
| 1.4.11 Non-text Contrast | ✅ | Viền input, focus ring và badge đạt ≥3:1 |
| 1.4.12 Text Spacing | ✅ | Không đặt chiều cao cố định cho đoạn văn; badge dùng padding |
| 2.1.1 Keyboard | ✅ | Combobox ↑/↓/Enter/Esc; chart ↑/↓/Enter; vùng cuộn nhận Tab |
| 2.1.2 No Keyboard Trap | ✅ | `<dialog>` native, Esc đóng, trả focus |
| 2.4.1 Bypass Blocks | ✅ | Skip link `AppLayout.jsx:228-233` |
| 2.4.3 Focus Order | ✅ | Route đổi → focus `#main-content` (`App.jsx:67-70`); modal lưu/trả focus |
| 2.4.7 Focus Visible | ✅ | `:focus-visible` toàn cục + ring từng component (`index.css:48-51`) |
| 2.4.11 Focus Not Obscured | ✅ | `scroll-padding-top: 8rem` bù header dính (`index.css:35`) |
| 2.5.8 Target Size (Minimum) | ✅ | Nhỏ nhất ~24px (nút xóa tìm kiếm), đa số 32–36px — đạt AA; khuyến nghị 44px cho quầy (P2-3) |
| 3.3.1 Error Identification | ✅/⚠️ | Lỗi theo trường có `aria-invalid` + focus; lỗi đăng nhập chưa gắn `aria-describedby` (P3-2) |
| 3.3.2 Labels or Instructions | ✅ | Label đầy đủ; `sr-only` đúng chỗ; placeholder không thay label |
| 3.3.7 Redundant Entry | ✅ | SĐT được giữ trong URL/form khi tạo đơn từ tra cứu |
| 3.3.8 Accessible Authentication | ✅ | `autocomplete="username/current-password"`, có toggle hiện mật khẩu, không yêu cầu nhập lại thông tin nhận thức |
| 4.1.2 Name, Role, Value | ✅/⚠️ | Tab/toggle/chart đã có `aria-pressed`; menu “Thao tác khác” chưa đủ mẫu ARIA (P3-1) |
| 4.1.3 Status Messages | ✅/⚠️ | Banner có `role`/`aria-live`; phản hồi trong modal không được cuộn tới (P2-2); loading text trần chưa thông báo (P2-1) |

---

## 7. Nhật ký khắc phục (bản 05/12 trước → bản hiện tại)

| Mục trước | Nội dung | Trạng thái | Bằng chứng hiện tại |
| --------- | -------- | ---------- | ------------------- |
| P1-1 | Banner tạo đơn không được đọc/cuộn tới | ✅ | `StatusBanner.jsx:13-44`; `PosCreateOrderPage.jsx:216-229`, `:381-418` |
| P1-2 | Typography quá nhỏ | ❌ | Vẫn 348 `text-xs`; 8 `text-[11px]` + 3 `text-[10px]` chỉ còn trong phiếu in |
| P1-3 | Vùng chạm/nút icon chưa đồng nhất | ◐ | `.evo-icon-btn` 40/44px (`index.css:99-113`) dùng 10 chỗ; còn 31 `min-h-[36px]` |
| P1-4 | Toggle biểu đồ thiếu trạng thái chọn | ✅ | `OwnerDashboardPage.jsx:1110`; bar tháng `:517` |
| P2-5 | Nhiều biến thể nút primary | ✅ | `.evo-btn-gradient`/`success`/`sky` (`index.css:87-97`) |
| P2-6 | Success banner ngoài tầm mắt | ✅ | `StatusBanner` autoScroll mặc định; dùng ở hầu hết trang owner/POS/shipper |
| P2-7 | Chỉ 1 bảng có header dính | ✅ | 11/11 `thead sticky top-0 z-10`; 11 `<caption>` |
| P2-8 | Đổi route không đổi focus | ✅ | `App.jsx:47-77`; `AppLayout.jsx:750-754` |
| P2-9 | Hai nguồn trạng thái “chờ cân” | ◐ | Nhánh chết `'Chờ cân Kg'` đã bỏ; vẫn còn tab + `choCan` nhưng phối hợp đúng (`PosOrdersPage.jsx:149-181`) |
| P2-10 | Màu chart hardcode, token trùng | ✅ | 25 hex, 23 giá trị, tất cả trong `index.css`; chart dùng `var(--color-chart-*)` |
| P2-11 | Bundle một chunk | ✅ | `App.jsx:9-28` lazy; build tách 28 tệp JS, không cảnh báo |
| P2-12 | Loading shipper là text trần | ✅ | `ShipperDashboardPage.jsx:131-134` dùng `PageLoader` + `aria-busy` |
| P3-13 | Prop `zIndexClass` không tồn tại | ✅ | Không còn trong mã nguồn |
| P3-14 | `py-0.2` | ✅ | Không còn |
| P3-15 | Thiếu safe-area inset | ✅ | `index.css:36`; `PosCreateOrderPage.jsx:1088` |
| P3-16 | Nhãn biểu đồ 10px | ✅ | Không còn `text-[10px]` ngoài phiếu in |
| P3-17 | Preview K80 tràn ngang | ✅ | `ReceiptPrintModal.jsx:38-41` — `overflow-x-auto` + `max-w-full` |
| P3-18 | `aria-controls` trỏ phần tử không tồn tại | ◐ | Drawer và search đã có điều kiện (`AppLayout.jsx:247`, `:311-313`); menu POS còn (`PosOrdersPage.jsx:1172`) |
| P3-19 | Hai mục nav dùng cùng icon | ✅ | `UserRound` / `ShieldCheck` (`AppLayout.jsx:166,171`) |
| P3-20 | Không có CTA khi tra cứu SĐT rỗng | ✅ | `AppLayout.jsx:395-412` |
| P3-21 | Không có toggle hiện/ẩn mật khẩu | ✅ | `LoginPage.jsx:138-150` |
| P3-22 | Nút dùng `text-[11px]` | ✅ | Không còn `text-[11px]` ngoài phiếu in |
| P3-23 | Bảng thiếu `<caption>` | ✅ | 11/11 bảng có caption `sr-only` |

Chú thích: ✅ đã xử lý · ◐ xử lý một phần · ❌ chưa xử lý. Mã số giữ theo bản trước để đối chiếu; các mục P1/P2/P3 ở Mục 3–5 là cách đánh số mới của bản này.

---

## 8. Ma trận responsive

> Bản này là rà soát mã nguồn; các dòng đánh dấu * kế thừa phép đo live ngày 03/12.

| Breakpoint | Khu vực | Kết quả | Mức |
| ---------- | ------- | ------- | --- |
| 360px | Header | Không tràn; brand/user ẩn, còn hamburger + logo + ô tìm kiếm 160px. Placeholder bị cắt — nên thu gọn icon dưới 400px (P3-6) | Thấp–Trung bình |
| 390px | Dashboard | KPI đủ 2 dòng; chart mở ở mốc mới nhất* | Thấp |
| 390px | Bảng khách hàng | Card trên mobile; bảng desktop `min-w-[920px]` có vùng cuộn focus được | Thấp |
| 390px | Lập đơn | Thanh tổng tiền dính đáy hoạt động; hiển thị “Chờ cân Kg”; safe-area đã xử lý | Thấp |
| 390px | POS Orders | Kanban 1–2 cột; thẻ dễ đọc; chip lọc 36px | Thấp |
| 320–340px | Preview phiếu K80 | Đã có `overflow-x-auto` + `max-w-full`; không còn tràn khung | Thấp |
| 768px | Header | Vừa khít; nav ẩn → hamburger | Thấp |
| 1024px | Header + nav | Nav ngang hiển thị đủ mục | Thấp |
| 1280px | Toàn hệ thống | Brand text hiện, bố cục ổn | Thấp |
| 1440px | Toàn hệ thống | `max-w-[1440px]` căn giữa, ổn | Thấp |

---

## 9. Lộ trình đề xuất

### Đợt 1 — Khả năng đọc & phản hồi (≈ 3–4 giờ)

- [ ] P1-1 thêm token 13px, thay `text-xs` ở nút/nhãn form; giữ 12px cho metadata
- [ ] P2-2 cuộn/focus phản hồi trong modal chi tiết đơn
- [ ] P2-1 dùng chung `TableSkeleton` + `aria-busy` + live region cho 5 vị trí còn text trần

### Đợt 2 — ARIA & vùng chạm (≈ 2–3 giờ)

- [ ] P3-1 sửa `aria-controls` menu + điều hướng phím
- [ ] P3-2 gắn lỗi đăng nhập với trường/banner đúng cách
- [ ] P2-3 nâng hành động chính lên 44px; giữ 36px cho nút phụ
- [ ] P3-7 bỏ `aria-live` dư trên `role="alert"`

### Đợt 3 — Dọn dẹp & tinh chỉnh (≈ 1–2 giờ)

- [ ] P3-3 xoá `OwnerRoutes.jsx` hoặc hợp nhất với `App.jsx`
- [ ] P3-4 kiểm tra phiếu K80 trên máy in thật; nâng footer nếu cần
- [ ] P3-5 giảm số lối vào bộ lọc “chờ cân”
- [ ] P3-6 thu gọn ô tra cứu SĐT dưới 400px

### Đợt 4 — Kiểm chứng lại (≈ 1 giờ)

- [ ] Chạy axe-core/Lighthouse trên 5 màn chính (Dashboard, POS Orders, Lập đơn, Kho, Login)
- [ ] Đo lại `text-xs` và `min-h` sau khi thay token
- [ ] Kiểm tra build vẫn không có chunk > 500 kB

---

## 10. Kịch bản kiểm thử sau khi sửa

**Visual (360 / 390 / 768 / 1024 / 1440):**

1. Header không tràn ở 360px; ô tìm kiếm không đè lên nút tài khoản.
2. Dashboard mobile: KPI đủ 2 dòng; chart mở ở mốc mới nhất.
3. Bảng khách hàng/kho: “Xem thêm” hoạt động; header dính khi cuộn.
4. Nhãn form, metadata bảng và số tiền đọc được ở khoảng cách 60–70 cm.
5. Preview phiếu K80 không tràn ở 320–360px.

**Keyboard-only:**

6. Tab từ đầu trang → skip link hiện và đưa focus vào `<main>`.
7. Chuyển route bằng pill nav → focus vào nội dung mới; screen reader đọc tiêu đề.
8. Mở drawer → focus vào nút đóng/mục đầu; Esc đóng, trả focus về hamburger; nền không cuộn.
9. Combobox SĐT: ↑/↓ chọn, Enter mở đơn, Esc đóng, click ngoài đóng, tối đa 8 kết quả.
10. Modal chi tiết → “Thao tác khác”: mở bằng Enter, điều hướng bằng ↑/↓, Esc đóng và trả focus.
11. Mọi vùng cuộn ngang nhận focus bằng Tab và cuộn được bằng phím mũi tên.
12. Dashboard: Tab tới nhóm Ngày/Tuần/Tháng, screen reader đọc đúng nút đang chọn.

**Screen reader (NVDA / VoiceOver):**

13. Tạo đơn thành công → thông báo “Đã tạo thành công đơn …” được đọc và focus nằm ở banner.
14. Lưu cân nặng/thu tiền trong modal → thông báo được đọc và người dùng thấy phản hồi.
15. Tab filter đọc trạng thái đã chọn (`aria-pressed`).
16. Lỗi form lập đơn: đọc được lỗi từng trường và focus đúng ô đầu tiên.
17. Đăng nhập sai: chỉ trường liên quan được đánh dấu, thông báo được đọc một lần.
18. Bảng đang tải: nghe “Đang tải danh sách…” thay vì im lặng.

**Nghiệp vụ:**

19. Thêm dịch vụ Kg → thanh dính hiện “Chờ cân Kg”, không hiện “0đ” trần.
20. Thu tiền không tick “Trả đồ ngay” → đơn giữ trạng thái Chờ trả hàng.
21. Submit thiếu trường → focus đúng ô; submit giỏ trống → banner lỗi được cuộn tới.
22. Sau tạo đơn, nút “In phiếu dán giỏ K80” nằm trong viewport.

---

## 11. Phụ lục

### A. Số liệu hiện tại (đo 05/12/2026 trên mã nguồn)

| Chỉ số | Giá trị |
| ------ | ------: |
| File `.jsx/.js/.css` trong `frontend/src` | 28 (27 JS/JSX + 1 CSS) |
| Tổng dòng | 13.106 |
| Giá trị hex hardcode | 25 lần / 23 giá trị khác nhau, **tất cả trong `index.css`** |
| `bg-primary` | 26 |
| `text-xs` / `text-[11px]` / `text-[10px]` | 348 / 8 / 3 |
| `text-[13px]` / `text-sm` / `text-base` | 10 / 178 / 50 |
| `<table>` / `<caption>` / `<button>` | 11 / 11 / 137 |
| `aria-pressed` / `aria-live` / `role="status"` | 21 / 15 / 6 |
| `.evo-icon-btn` / `min-h-[36px]` / `min-h-[44px]` | 10 / 31 / 0 |
| `sticky top-0` / `aria-controls` | 12 / 3 |
| Bundle JS chính | 289,20 kB (91,52 kB gzip) |
| Bundle CSS | 70,76 kB (11,58 kB gzip) |
| Số tệp JS đầu ra | 28 (trang nặng nhất `PosOrdersPage` 49,58 kB / 11,26 kB gzip) |
| Thời gian build | 1,99 s |
| Cảnh báo build | Không còn chunk > 500 kB |

### B. File đã rà soát

`App.jsx`, `main.jsx`, `index.css`, `index.html`, `api/client.js`, `context/AuthContext.jsx`, `utils/format.js`, `components/AppLayout.jsx`, `components/Modal.jsx`, `components/ConfirmDialog.jsx`, `components/ReceiptPrintModal.jsx`, `components/PageState.jsx`, `components/StatusBanner.jsx`, `components/ErrorBoundary.jsx`, `components/MoneyInput.jsx`, `pages/LoginPage.jsx`, `pages/CustomersPage.jsx`, `pages/pos/PosOrdersPage.jsx`, `pages/pos/PosCreateOrderPage.jsx`, `pages/pos/PosShiftsPage.jsx`, `pages/pos/PosInventoryPage.jsx`, `pages/owner/OwnerDashboardPage.jsx`, `pages/owner/OwnerInventoryPage.jsx`, `pages/owner/OwnerServicesPage.jsx`, `pages/owner/OwnerShiftsPage.jsx`, `pages/owner/OwnerStaffAuditPage.jsx`, `pages/owner/OwnerIncidentsOverduePage.jsx`, `pages/owner/OwnerRoutes.jsx`, `pages/shipper/ShipperDashboardPage.jsx`, `design-system/evo-laundry/MASTER.md`.

### C. Quy ước mức độ

| Mức | Định nghĩa |
| --- | ---------- |
| **P1** | Ma sát đọc/nhập liệu hoặc lỗi accessibility ảnh hưởng trực tiếp luồng chính |
| **P2** | Nhất quán, phản hồi trạng thái, khả năng bảo trì |
| **P3** | Polish thị giác, ARIA chi tiết, hiệu năng, chi tiết dễ vỡ khi mở rộng |

### D. Giới hạn của bản cập nhật

- Bản này là **rà soát mã nguồn + build**, không chạy axe-core/Lighthouse và không chụp ảnh live mới.
- Kết luận tương phản dựa trên tính toán WCAG từ mã màu token, không đo bằng màn hình hiệu chỉnh.
- Chưa kiểm thử trên Safari/iOS thật; kết luận zoom input dựa trên `font-size` 16px ở mobile.
- Số dòng và số lần xuất hiện class được đo tự động trên toàn `frontend/src` tại commit `60764eb`.
- Việc phân loại P1 cho typography là theo tiêu chí ma sát vận hành của báo cáo này, không phải kết luận vi phạm WCAG.
