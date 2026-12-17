---
name: frontend-pos-ui
description: >-
  Guides designing and building the React 19 + Vite + TailwindCSS v4 web interface
  for EVO Laundry across all 3 internal user roles (Counter POS Staff, Store Owner,
  and Delivery Shipper) plus the public Customer Portal, K80 QR receipts, and A4
  B2B statements. Activate whenever creating or modifying UI components, pages,
  layouts, or styles inside frontend/.
---

# Kỹ năng Thiết kế Giao diện Web POS, Quản trị & Cổng Khách hàng — EVO Laundry

Sử dụng kỹ năng này khi phát triển hoặc chỉnh sửa giao diện `frontend/` (**React 19 + Vite + TailwindCSS v4 + Lucide Icons + Data Router**) cho EVO Laundry.

## 1. Hệ Thống Thiết Kế & Triết Lý Thực Chiến

- **Nguồn chuẩn Design Tokens:** Luôn tuân thủ [MASTER.md](../../../design-system/evo-laundry/MASTER.md) (`bg-canvas`, `text-ink`, `bg-primary`, `border-border-subtle`, `tabular-nums` cho mọi số tiền/khối lượng, định dạng tiền tệ qua `formatCurrency` trong `frontend/src/utils/format.js`).
- **Tác vụ tại quầy phải nhanh, rõ, ít bước nhấp chuột:**
  - Dùng các helper chuẩn từ `frontend/src/utils/format.js`: `getOrderStatusBadge`, `getPaymentStatusBadge` (hỗ trợ cả `Đã thanh toán`, `Chưa thanh toán`, `Ghi nợ B2B`), `getDeliveryStatusBadge`, `getShiftStatusBadge`, `calcLineAmount`, `formatDate`, `formatDateTime`.
  - Dùng lại các component dùng chung: `Modal`, `ConfirmDialog`, `MoneyInput`, `StatusBanner`, `PageLoader`, `VnDateTimeInput`, `ReceiptPrintModal`, `OverdueClearanceWorkspace`.

## 2. Bản Đồ Phân Hệ & Routes Hiện Hành (`frontend/src/App.jsx`)

### 2.1. Phân hệ Quầy POS (`/pos/*` — Chủ tiệm & Nhân viên tại quầy)
1. **Global Quick Search SĐT (`AppLayout.jsx`):** Cố định trên thanh tiêu đề để tra nhanh đơn bằng 4–10 số điện thoại và hiển thị trạng thái ca đang mở theo giờ Huế (`getRealtimeShift`).
2. **Quản lý Đơn giặt (`/pos` — `PosOrdersPage.jsx`):** Cập nhật cân nặng sau giặt cho dòng `Kg` đang `SoLuong = 0`, áp gói giặt tháng / voucher, thu tiền (`Tiền mặt`, `Chuyển khoản`, `Ví thành viên`), quy tiền COD shipper, in phiếu K80 + mã QR tra cứu (`ReceiptPrintModal.jsx`).
3. **Lập đơn mới (`/pos/new` — `PosCreateOrderPage.jsx`):** Chọn dịch vụ theo 3 nhóm (`Áo quần`, `Chăn ga`, `Là hơi`) kèm giá niêm yết & giá sàn tối thiểu, hỗ trợ khách vãng lai (`SoDienThoai = NULL`), tùy chọn giao nhận `+20.000đ/lượt` và tự sinh mã idempotent (`generateClientOrderCode`).
4. **Mở & Chốt ca (`/pos/shifts`), Khách hàng (`/pos/customers`), Vật tư (`/pos/inventory`).**
5. **Kệ 2hand & Đồ tồn quá hạn (`/pos/clearance` — `PosClearancePage.jsx`):** Ghi nhận liên hệ quá hạn, gia hạn lưu kho và bán sản phẩm trên Kệ 2hand.
6. **Gói tháng, Ví & Đặt lịch Online (`/pos/loyalty` — `LoyaltyManagementPage.jsx`):** Nạp ví thành viên, đăng ký gói tháng Kg, xử lý yêu cầu đặt lịch lấy đồ từ `/portal` và xem đánh giá khách.
7. **Đơn lô & Công nợ B2B (`/pos/b2b` — `B2BManagementPage.jsx`):** Lập đơn giặt lô áp bảng giá hợp đồng B2B và thu tiền bảng kê vào ca đang mở.
8. **Chấm công & Phiếu lương cá nhân (`/pos/attendance` — `StaffAttendancePage.jsx`):** Tự chấm công vào/ra 3 ca và xem phiếu lương đã duyệt.

### 2.2. Phân hệ Chủ tiệm (`/owner/*` — Chỉ `Chủ tiệm`)
- `/owner` (`OwnerDashboardPage.jsx`): 4 thẻ KPI, phê duyệt nhanh phiếu nhập kho & sự cố bồi thường, tổng quan doanh thu.
- `/owner/services` (`OwnerServicesPage.jsx`): Quản lý bảng giá theo `NHOMDICHVU` / `vw_DichVu` (kèm cảnh báo bảo toàn snapshot giá & giá sàn lịch sử của đơn cũ).
- `/owner/inventory`, `/owner/customers`, `/owner/shifts`, `/owner/staff`.
- `/owner/incidents` (`OwnerIncidentsOverduePage.jsx`): 3 tab — Sự cố bồi thường (trần 10x), Đồ tồn quá hạn & Khóa 3 ngày liên hệ, Duyệt đợt xử lý 4 đầu ra & Kệ 2hand (`OverdueClearanceWorkspace.jsx`).
- `/owner/loyalty` (`LoyaltyManagementPage.jsx`): Toàn quyền tạo gói giặt tháng & mã khuyến mãi/voucher.
- `/owner/b2b` (`B2BManagementPage.jsx`): Tạo/sửa hợp đồng B2B, cấu hình bảng giá riêng, chốt bảng kê định kỳ và **In Bảng kê Đối soát A4** (`@media print`).
- `/owner/finance` (`OwnerFinanceHrPage.jsx`): 4 tab — **Báo cáo P&L tháng** (cơ cấu 5 nguồn thu vs 4 nhóm chi), **Chi phí vận hành**, **Chấm công 3 ca**, **Bảng lương & Hoa hồng** (tính lương tự động, cấu hình lương, duyệt/chi trả & In phiếu lương).

### 2.3. Phân hệ Nhân viên giao hàng (`/shipper/*` — Mobile-First `375px–430px`)
- `/shipper` (`ShipperDashboardPage.jsx`): Bố cục 1 cột tối ưu điện thoại, phân trang tách nhóm chờ giao vs lịch sử, nút `<a href="tel:...">`, hộp COD nổi bật (`0đ` xanh lá khi đã thanh toán trước).
- `/shipper/attendance` (`StaffAttendancePage.jsx`): Chấm công vào/ra 3 ca và xem phiếu lương + hoa hồng đã duyệt.

### 2.4. Cổng Khách hàng Công khai (`/portal` & `/portal/track/:maTraCuu`)
- `CustomerPortalPage.jsx`: Không yêu cầu đăng nhập nhân viên — hỗ trợ tra cứu tiến độ đơn qua `MaTraCuu` (QR), xác thực OTP xem lịch sử/ví/gói tháng, đặt lịch lấy đồ online tại TP. Huế, xem Góc Thanh lý 2hand và gửi đánh giá 1–5 sao.

## 3. Bước Kiểm Chứng Giao Diện

1. Chạy `npm run build` trong `frontend/` (đảm bảo không lỗi JSX/Tailwind; xóa thư mục `frontend/dist/` sau khi kiểm tra để giữ sạch repo).
2. Kiểm tra responsive tại `375px` (mobile/Shipper/Portal) và `1280px` (desktop POS/Owner), đồng thời rà lỗi Console/Network bằng MCP `evo-laundry-mcp-chrome-devtools` khi thay đổi UI lớn.
