---
name: express-api-security
description: Security, authentication, authorization, rate-limiting, and input-validation standards for EVO Laundry's Node.js + Express + mssql backend, covering internal 3-role RBAC plus public Customer Portal, Loyalty/Wallet, B2B Partner, and 2hand Clearance endpoints. Activate whenever adding or auditing API routes, authentication flows, public lookup endpoints, payment/wallet mutations, or file uploads in backend/.
---

# Express API Security & Auth (EVO Laundry)

## 1. Threat Model for EVO Laundry v1 & v2

EVO Laundry combines **internal POS/Owner/Shipper operations** with **v2 public-facing surfaces** (Customer Portal QR/phone order lookup, online pickup requests, storage extension, 2hand clearance browsing, B2B partner statements). Every route must follow **defense-in-depth** across Express middleware AND SQL Server stored procedures.

## 2. Authentication & Session Hygiene

1. **JWT Secret Enforcement:**
   - Never fall back to hardcoded JWT secrets. Fail fast on boot if `JWT_SECRET` is missing or `< 32` chars.
   - Sign short-lived access tokens (`8h` max for internal shifts; `30m–2h` for customer OTP sessions) with explicit `algorithms: ['HS256']`.
2. **Live Account Revocation Check:**
   - On every authenticated internal request, verify `NHANVIEN.TrangThaiLamViec = N'Đang làm việc'` (already enforced by `auth.middleware.js` — never bypass).
   - Store password hashes exclusively with `bcryptjs` (`>= 10` rounds). Never return `MatKhau` in any query or response.
3. **Customer Portal Auth (v2):**
   - **QR Lookup (`MaDonGiat` + unguessable `MaTraCuu` token or masked phone verification):** Never expose full customer address/phone from a sequential order ID alone (`DG2026...` is enumerable!). Require either a signed/random lookup token printed in the basket QR code or OTP/last-4-digits verification before returning PII.
   - **Customer Actions** (booking pickup, redeeming points, extending storage, buying 2hand): Require OTP-verified customer session token (`role: 'KHACHHANG'`) bound to `MaKhachHang`.

## 3. Authorization & Anti-IDOR Rules

1. **Explicit RBAC Middleware (`requireRole(...)`)** on every non-public route:
   - Internal roles: `N'Chủ tiệm'`, `N'Nhân viên tại quầy'`, `N'Nhân viên giao hàng'`.
   - v2 external roles: `N'Khách hàng'`, `N'Đối tác B2B'`.
2. **Object-Level Ownership Checks (Anti-IDOR):**
   - **Shipper:** Can only read/update `YEUCAUGIAONHAN` where `MaNhanVien = req.user.maNhanVien`.
   - **Customer:** Can only read/extend/book orders where `MaKhachHang = req.user.maKhachHang`.
   - **B2B Partner:** Can only read contracts, batch deliveries, and monthly statements where `MaHopDong` / `MaKhachHang` belongs to their partner account.
   - Pass actor identity into SQL Server via `EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @ActorId;` (or `@key = N'MaKhachHang'`) before invoking any mutating SP.

## 4. Public Endpoint Hardening

1. **Rate Limiting & Brute-Force Protection:**
   - Strict per-IP + per-account rate limits on `/api/auth/login`, `/api/portal/otp`, `/api/portal/lookup`, and `/api/portal/bookings`.
   - Return uniform error messages on login/lookup failures (do not leak whether a phone number or username exists).
2. **Input Validation & Parameterization:**
   - Never interpolate request input into SQL strings. Always use `request.input('Param', sql.Type, value)`.
   - Reject negative quantities/prices, invalid date ranges, overlong strings, and unexpected fields before hitting SQL Server.
   - Enforce `Idempotency-Key` / unique client request token with **payload-hash verification** on order creation, wallet debit/top-up, B2B invoicing, and 2hand checkout (reject `409 Conflict` if the same request key is reused with different payload!).
3. **CORS, Security Headers & Error Sanitization:**
   - Restrict CORS to explicit allowed origins from `.env` (`CORS_ORIGINS`), never `*` with credentials.
   - Set security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, hide `X-Powered-By`).
   - Map SQL Server custom error numbers (`>= 50000`) cleanly to `400`/`403`/`409` JSON responses without leaking stack traces, table names, or raw SQL errors in production.

## 5. Financial & Audit Integrity Checklist

Before merging any route that touches money, inventory, loyalty wallets, B2B credit, payroll, or overdue disposal:
- [ ] All multi-table state changes execute inside a single SQL Server `STORED PROCEDURE` with `SET XACT_ABORT ON` and `BEGIN TRAN`.
- [ ] Concurrent mutations (e.g., paying vs canceling an order, redeeming wallet balance, buying a 2hand item) lock target rows with `WITH (UPDLOCK, HOLDLOCK)`.
- [ ] Sensitive actions write an immutable audit entry to `NHATKYTHAOTAC` (actor, timestamp, action, target ID, before/after summary).
- [ ] No demo/seed credentials are displayed in production mode (`NODE_ENV=production`).
