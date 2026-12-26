---
name: express-api-security
description: >-
  Security, authentication, authorization, rate-limiting, and input-validation
  standards for EVO Laundry's Node.js + Express + mssql backend, covering
  internal 3-role RBAC plus public Customer Portal, OTP/Points, B2B
  representatives, Finance/Payroll, and Zero-PII 2hand endpoints. Activate
  whenever adding or auditing API routes, authentication flows, public lookup
  endpoints, or financial mutations in backend/.
---

# Express API Security & Auth (EVO Laundry)

## 1. Mô Hình Bề Mặt Tấn Công (Threat Model)

EVO Laundry kết hợp **vận hành nội bộ** (`Chủ tiệm`, `Nhân viên tại quầy`, `Nhân viên giao hàng`) với **Cổng Khách hàng công khai `/api/portal/*`** (tra cứu QR `MaTraCuu`, OTP khách hàng & đại diện B2B, đặt lịch online, xem Kệ 2hand, gửi đánh giá). Mọi route áp dụng phòng thủ nhiều lớp giữa Express middleware và SQL Server Stored Procedures + Database Roles.

## 2. Authentication & Session Hygiene

1. **JWT Secret Enforcement (`backend/src/config/env.js`):**
   - Fail-fast khi khởi động nếu thiếu `JWT_SECRET` hợp lệ; ký token thuật toán tường minh (`HS256`), thời hạn ngắn (`8h` cho ca nội bộ; phiên ngắn hạn cho OTP khách hàng).
2. **Live Account Revocation (`backend/src/middlewares/auth.middleware.js`):**
   - Mọi request nội bộ đối chiếu trực tiếp `NHANVIEN.TrangThaiLamViec = N'Đang làm việc'` để thu hồi JWT tức thì khi Chủ tiệm khóa tài khoản.
   - Mật khẩu lưu bằng `bcryptjs` (`>= 10` rounds); tuyệt đối không trả cột `MatKhau` trong bất kỳ query/response nào.
   - `req.user` dùng **PascalCase** khớp SQL: `{ MaNhanVien, HoTen, TenDangNhap, VaiTro }`.
3. **Public Customer Portal Auth (`/api/portal/*`):**
   - **Tra cứu bằng QR (`MaTraCuu`):** Không cho phép dò PII từ mã đơn tuần tự (`DG...`); chỉ tra qua token `MaTraCuu` không đoán được và che bớt dữ liệu nhạy cảm.
   - **Hành động cá nhân hóa:** Bắt buộc xác thực phiên OTP (`/api/portal/otp/*`) gắn với `MaKhachHang` (và danh sách hợp đồng tương ứng trong `DAIDIENB2B` nếu là đại diện doanh nghiệp).

## 3. Authorization, Anti-IDOR & Zero PII

1. **RBAC Middleware (`authorize(...)` trong `rbac.middleware.js`):**
   - 3 vai trò nội bộ: `N'Chủ tiệm'`, `N'Nhân viên tại quầy'`, `N'Nhân viên giao hàng'`.
2. **Object-Level Ownership (Anti-IDOR):**
   - **Shipper:** Chỉ đọc/cập nhật `YEUCAUGIAONHAN` thuộc `req.user.MaNhanVien` (cô lập bằng `SESSION_CONTEXT(N'MaNhanVien')` trong `vw_LichGiaoNhanShipper`), nhận đơn qua `sp_NhanLuotGiaoNhan` có khóa nguyên tử, và chỉ xem chấm công/phiếu lương cá nhân.
   - **Khách hàng OTP:** Chỉ xem đơn, điểm, sổ địa chỉ (`SODIACHIKHACHHANG`) và hủy đặt lịch online (`sp_HuyDatLichOnlineKhachHang`) thuộc chính `MaKhachHang` của phiên OTP.
   - **Đại diện B2B (`DAIDIENB2B`):** Chỉ xem hợp đồng, đơn lô và bảng kê của đúng `MaHopDong` mà SĐT đại diện được gán hiệu lực.
   - **Zero PII trên Kệ 2hand (`vw_Ke2HandCongKhai`):** Tuyệt đối không lộ họ tên, SĐT hay địa chỉ của chủ đồ cũ trên `/2hand`.
   - **Audit Trail:** Truyền `MaNhanVien` vào SP để thiết lập `sp_set_session_context @key = N'MaNhanVien'` trước khi ghi dữ liệu.

## 4. Public Endpoint Hardening & Input Validation

1. **Rate Limiting (`rateLimit.middleware.js`):** Áp giới hạn tần suất theo IP trên `/api/auth/login`, `/api/portal/otp/*`, `/api/portal/track/*` và `/api/portal/bookings`; trả thông báo lỗi đồng nhất tránh lộ sự tồn tại SĐT/tài khoản.
2. **Input Validation & Parameterization:**
   - Tuyệt đối dùng `request.input('Param', sql.Type, value)`, không nối chuỗi SQL.
   - Chuẩn hóa đầu vào bằng `parseStrictNumber`, `parseStrictSqlDate`, `parseBoolean`, `toNullableString` trong `backend/src/utils/helpers.js`.
   - Bảo vệ idempotency tạo đơn bằng `DONGIATSAY.MaIdempotency` (Filtered Unique Index) để chống tạo trùng đơn khi mạng chậm.
3. **CORS & Error Sanitization:**
   - Giới hạn CORS theo `CORS_ORIGINS` trong `.env`.
   - Mọi lỗi T-SQL đi qua `handleControllerError` / `errorHandler` trong `error.middleware.js`; không rò rỉ stack trace ở lỗi 5xx.

## 5. Financial & Concurrency Checklist

Trước khi chốt route liên quan tiền mặt, điểm, voucher, kho, B2B, lương hoặc Kệ 2hand:
- [ ] Ghi nhiều bảng nằm trong 1 Stored Procedure có `SET XACT_ABORT ON` và `BEGIN TRANSACTION`.
- [ ] Thao tác cạnh tranh (thanh toán/hủy đơn, tiêu điểm/voucher, xuất kho, claim lượt giao, bán Kệ 2hand, thu bảng kê B2B) khóa dòng mục tiêu bằng `WITH (UPDLOCK, HOLDLOCK)`.
- [ ] Thao tác nhạy cảm ghi nhận đầy đủ vào `NHATKYTHAOTAC`.
- [ ] Không hiển thị thông tin đăng nhập mẫu khi `NODE_ENV=production`.
