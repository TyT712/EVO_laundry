---
name: frontend-pos-ui
description: >-
  Guides designing and building the React 19 + Vite + TailwindCSS v4 web interface
  for EVO Laundry across 3 independent app shells (staff /app/*, shipper
  /shipper/*, customer portal) plus K80 QR receipts and A4 B2B statements.
  Activate whenever creating or modifying UI components, pages, layouts, or
  styles inside frontend/.
---

# Kỹ năng Thiết kế Giao diện Web — EVO Laundry

Sử dụng kỹ năng này khi phát triển hoặc chỉnh sửa `frontend/` (**React 19 + Vite + TailwindCSS v4 + Lucide Icons + React Router v7**).

## 1. Hệ Thống Thiết Kế & Quy Ước Chung

- **Nguồn chuẩn Design Tokens:** Tuân thủ [MASTER.md](../../../design-system/evo-laundry/MASTER.md) (`bg-canvas`, `text-ink`, `bg-primary`, `border-border-subtle`, `tabular-nums` cho mọi số tiền/khối lượng, định dạng bằng `formatCurrency` trong `frontend/src/utils/format.js`).
- **Tái sử dụng helper & component chuẩn:**
  - Helpers (`frontend/src/utils/format.js`): `getOrderStatusBadge`, `getPaymentStatusBadge`, `getDeliveryStatusBadge`, `getShiftStatusBadge`, `calcLineAmount`, `formatDate`, `formatDateTime`.
  - Components: `Modal`, `ConfirmDialog`, `MoneyInput`, `StatusBanner`, `PageLoader`, `VnDateTimeInput`, `ReceiptPrintModal`, `OverdueClearanceWorkspace`.

## 2. Kiến Trúc 3 Không Gian Ứng Dụng (`VITE_APP_TARGET` trong `frontend/src/App.jsx`)

Toàn bộ giao diện tổ chức thành **3 App Shells độc lập** (chế độ `all` gộp cả 3 khi chạy dev cục bộ):

### 2.1. Không gian Nội bộ — `staff` (`/app/*`, layout `StaffLayout.jsx`)
Dùng chung **1 bộ route chuẩn hóa** cho `Chủ tiệm` và `Nhân viên tại quầy` với thanh Top Navigation dạng nhóm dropdown và phân quyền 2 cấp (ẩn menu vượt quyền + ẩn nút duyệt/cấu hình trong trang):
- `/app/dashboard` (`OwnerDashboardPage.jsx` — *Chỉ Chủ tiệm*): Tổng quan doanh thu B2C (Ngày / 12 tuần 2 dòng / 12 tháng) & B2B tháng, khung Việc cần duyệt ngang hàng biểu đồ doanh thu, biểu đồ lợi nhuận ròng 12 tháng và Donut cơ cấu chi phí chọn theo tháng.
- `/app/orders` (`staff/OrdersPage.jsx`) & `/app/orders/new` (`pos/PosCreateOrderPage.jsx`): Quản lý đơn giặt, xử lý đặt lịch online, cân khối lượng sau giặt, áp điểm/voucher, thu tiền (`Tiền mặt` / `Chuyển khoản`), in phiếu K80 + QR (`ReceiptPrintModal.jsx`).
- `/app/deliveries` (`pos/PosDeliveriesPage.jsx`): Điều phối giao nhận 2 chiều, xem timeline và thu hồi tiền COD từ Shipper (đơn lẻ hoặc theo lô).
- `/app/shifts` (`staff/ShiftsPage.jsx`): Mở/chốt ca, xem lịch sử ca & két tiền; Chủ tiệm có thêm quyền đối soát & mở lại ca.
- `/app/customers` (`CustomersPage.jsx`): Danh sách khách hàng, điểm tích lũy và sổ địa chỉ.
- `/app/marketing` (`staff/MarketingPage.jsx`): Quản lý mã khuyến mãi (`KHUYENMAI`, chỉ Chủ tiệm tạo/bật tắt) và đánh giá dịch vụ 1–5 sao.
- `/app/b2b` (`B2BManagementPage.jsx`): Hợp đồng B2B, quản lý nhiều đại diện (`B2BRepresentatives.jsx`), lập đơn lô, chốt & thu tiền bảng kê công nợ + **In bảng kê đối soát A4**.
- `/app/inventory` (`staff/InventoryPage.jsx`) & `/app/incidents` (`staff/IncidentsPage.jsx`): Kho vật tư (quầy xuất dùng & lập phiếu nhập; Chủ tiệm duyệt nhập) và sự cố bồi thường (trần 10×).
- `/app/overdue` (`staff/OverduePage.jsx`): Trung tâm đồ tồn quá hạn 3 lớp (vị trí kệ, liên hệ 3 ngày, gia hạn lưu kho, duyệt thanh lý & Kệ 2hand).
- `/app/services` (`owner/OwnerServicesPage.jsx` — *Chỉ Chủ tiệm*): Quản lý bảng giá theo `NHOMDICHVU` / `vw_DichVu`.
- `/app/finance` (`owner/OwnerFinanceHrPage.jsx` — *Chỉ Chủ tiệm*): Báo cáo P&L tháng, chi phí vận hành, chấm công 3 ca và bảng lương động.
- `/app/staff` (`owner/OwnerStaffAuditPage.jsx` — *Chỉ Chủ tiệm*): Quản lý nhân sự & nhật ký thao tác `NHATKYTHAOTAC`.
- `/app/my-attendance` (`StaffAttendancePage.jsx` — *Nhân viên tại quầy*): Chấm công 3 ca & xem phiếu lương cá nhân.

### 2.2. Không gian Giao nhận — `shipper` (`/shipper/*`, `ShipperMobileLayout.jsx`)
Ứng dụng Mobile-first PWA (`375px+`) với 4 tab cố định ở thanh dưới:
- `/shipper` (`ShipperTasksPage.jsx`): Hàng đợi lượt chờ nhận (claim nguyên tử) & lượt đang phụ trách (`Lấy đồ` / `Giao trả`), gọi điện nhanh `tel:...`, bắt buộc lý do + hẹn lại khi giao thất bại.
- `/shipper/cod` (`ShipperCodPage.jsx`): Sổ theo dõi tiền mặt COD đang giữ / đã nộp quầy.
- `/shipper/history` (`ShipperHistoryPage.jsx`): Lịch sử các lượt giao nhận đã hoàn tất.
- `/shipper/profile` (`ShipperProfilePage.jsx`): Chấm công vào/ra 3 ca & phiếu lương + hoa hồng cá nhân.

### 2.3. Không gian Khách hàng — `customer` (`CustomerLayout.jsx`)
- `/` (`CustomerHomePage.jsx`): Giới thiệu dịch vụ & điều hướng nhanh.
- `/prices` (`CustomerPricesPage.jsx`): Bảng giá công khai từ `vw_DichVu`.
- `/track/:maTraCuu?` (`CustomerTrackPage.jsx`): Tra cứu tiến độ đơn bằng QR/token `MaTraCuu` và gửi đánh giá.
- `/book` (`CustomerBookPage.jsx`): Đặt lịch lấy đồ tận nơi online tại TP. Huế.
- `/2hand` (`Customer2HandPage.jsx`): Kệ thanh lý 2hand công khai (Zero PII).
- `/account` (`CustomerAccountPage.jsx`): Trung tâm Thành viên OTP (Đơn của tôi, Điểm tích lũy, Sổ địa chỉ, Lịch đặt online có tự hủy, và tab **Doanh nghiệp B2B** tự động mở cho SĐT là đại diện trong `DAIDIENB2B`).

## 3. Lệnh Build & Kiểm Chứng Giao Diện

```powershell
cd frontend
npm run build:all        # Kiểm tra build độc lập cả 3 target: customer, staff, shipper
```
Kiểm tra responsive tại `375px` (Shipper/Customer mobile) và `1280px` (Staff desktop), rà Console/Network bằng MCP `evo-laundry-mcp-chrome-devtools` khi thay đổi UI lớn.
