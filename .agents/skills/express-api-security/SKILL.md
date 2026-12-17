---
name: express-api-security
description: >-
  Security, authentication, authorization, rate-limiting, and input-validation
  standards for EVO Laundry's Node.js + Express + mssql backend, covering
  internal 3-role RBAC plus public Customer Portal, Loyalty/Wallet, B2B,
  Finance/Payroll, and 2hand Clearance endpoints. Activate whenever adding or
  auditing API routes, authentication flows, public lookup endpoints,
  payment/wallet mutations, or file uploads in backend/.
---

# Express API Security & Auth (EVO Laundry)

## 1. Threat Model for EVO Laundry v1 & v2

EVO Laundry kết hợp **vận hành nội bộ** (Chủ tiệm, Nhân viên quầy, Shipper) với **bề mặt công khai `/api/portal/*`** (tra cứu QR, OTP khách hàng, đặt lịch lấy đồ online, gia hạn lưu kho, xem Kệ 2hand, gửi đánh giá). Mọi route phải áp dụng phòng thủ nhiều lớp giữa Express middleware và SQL Server Stored Procedures + Database Roles.

## 2. Authentication & Session Hygiene

1. **JWT Secret Enforcement (`backend/src/config/env.js`):**
   - Fail-fast khi khởi động nếu thiếu `JWT_SECRET` hợp lệ; ký token với thuật toán tường minh (`HS256`) và thời hạn ngắn (`8h` cho ca nội bộ; phiên ngắn hạn cho OTP Cổng Khách hàng).
2. **Live Account Revocation Check (`backend/src/middlewares/auth.middleware.js`):**
   - Mọi request nội bộ đã xác thực đều đối chiếu trực tiếp `NHANVIEN.TrangThaiLamViec = N'Đang làm việc'` để thu hồi JWT tức thì khi Chủ tiệm khóa tài khoản nhân viên.
   - Mật khẩu lưu hoàn toàn bằng `bcryptjs` (`>= 10` rounds); tuyệt đối không trả cột `MatKhau` trong bất kỳ query/response nào.
   - `req.user` dùng quy ước **PascalCase** khớp cột SQL: `{ MaNhanVien, HoTen, TenDangNhap, VaiTro }`.
3. **Public Customer Portal Auth (`/api/portal/*`):**
   - **Tra cứu đơn bằng QR (`MaTraCuu`):** Không bao giờ cho phép tra cứu PII từ mã đơn tuần tự (`DG2026...`); chỉ tra qua token `MaTraCuu` (16 ký tự hex ngẫu nhiên) và che bớt SĐT/địa chỉ nhạy cảm.
   - **Hành động của khách (xem lịch sử đơn, số dư ví, gói tháng):** Bắt buộc xác thực phiên OTP qua `/api/portal/otp/*` gắn với `MaKhachHang` tương ứng.

## 3. Authorization & Anti-IDOR Rules

1. **Explicit RBAC Middleware (`authorize(...)` trong `rbac.middleware.js`):**
   - 3 vai trò nội bộ hiện hành: `N'Chủ tiệm'`, `N'Nhân viên tại quầy'`, `N'Nhân viên giao hàng'`.
   - *(Mục tiêu mở rộng tương lai: nếu tách cổng đăng nhập riêng cho `Đối tác B2B`, phải bổ sung kiểm tra sở hữu theo `MaHopDong` / `MaKhachHang` tương tự khách hàng OTP).*
2. **Object-Level Ownership Checks (Anti-IDOR):**
   - **Shipper:** Chỉ được đọc/cập nhật `YEUCAUGIAONHAN` thuộc `req.user.MaNhanVien` (cô lập thêm bằng `SESSION_CONTEXT(N'MaNhanVien')` trong `vw_LichGiaoNhanShipper`), chỉ xem lịch sử chấm công & phiếu lương đã duyệt của chính mình.
   - **Khách hàng Portal:** Chỉ đọc đơn, ví, gói tháng thuộc `MaKhachHang` của phiên OTP.
   - **Truy vết người thao tác:** Truyền `MaNhanVien` vào SP để SP gọi `EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien;` trước khi ghi dữ liệu.

## 4. Public Endpoint Hardening & Input Validation

1. **Rate Limiting (`backend/src/middlewares/rateLimit.middleware.js`):**
   - Áp giới hạn tần suất theo IP trên `/api/auth/login`, `/api/portal/otp/*`, `/api/portal/track/*` và `/api/portal/bookings`.
   - Thông báo lỗi đăng nhập / tra cứu thống nhất, tránh dò tìm sự tồn tại của tài khoản hoặc SĐT.
2. **Input Validation & Parameterization:**
   - Tuyệt đối không nối chuỗi SQL; luôn dùng `request.input('Param', sql.Type, value)`.
   - Chuẩn hóa đầu vào bằng `parseStrictNumber`, `parseStrictSqlDate`, `parseBoolean`, `toNullableString` trong `backend/src/utils/helpers.js` trước khi gọi SQL.
   - Bảo vệ idempotency tạo đơn bằng `MaYeuCauClient` + payload hash SHA-256 (`SQL_50108` → `409 Conflict`).
3. **CORS, Error Sanitization & Hardening Targets:**
   - Giới hạn CORS theo `CORS_ORIGINS` trong `.env` (không mở `*` kèm credentials).
   - Mọi lỗi T-SQL (`>= 50000`, `547`, `2627`, `2601`) đi qua `handleControllerError` / `errorHandler` trong `error.middleware.js`; không rò rỉ stack trace hay thông báo kỹ thuật nội bộ với lỗi 5xx.
   - *Chuẩn hardening khuyến nghị khi triển khai production (chưa bắt buộc trong môi trường dev cục bộ):* bật `app.disable('x-powered-by')` và các HTTP security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`).

## 5. Financial & Audit Integrity Checklist

Trước khi chốt bất kỳ route nào đụng tới tiền, kho, ví, gói tháng, B2B, lương hoặc thanh lý đồ tồn:
- [ ] Mọi thay đổi nhiều bảng chạy trong 1 `STORED PROCEDURE` có `SET XACT_ABORT ON` và `BEGIN TRANSACTION`.
- [ ] Các thao tác cạnh tranh (thanh toán vs hủy đơn, trừ ví/gói, bán Kệ 2hand, thu bảng kê B2B) khóa dòng mục tiêu bằng `WITH (UPDLOCK, HOLDLOCK)`.
- [ ] Thao tác nhạy cảm ghi nhận đầy đủ vào `NHATKYTHAOTAC`.
- [ ] Không hiển thị thông tin đăng nhập demo khi `NODE_ENV=production`.
