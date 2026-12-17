---
name: backend-express-mssql
description: >-
  Guides building and maintaining the Node.js + Express REST API connected directly
  to Microsoft SQL Server via the mssql package (without ORMs). Activate whenever
  creating or editing files inside backend/, writing SQL connection pools, calling
  stored procedures/views, or implementing JWT authentication and 3-role RBAC.
---

# Kỹ năng Phát triển Backend Express + `mssql` — EVO Laundry

Sử dụng kỹ năng này khi phát triển hoặc bảo trì tầng REST API (`backend/`) kết nối trực tiếp tới CSDL `EVO_Laundry` (42 bảng sau V006) trên SQL Server.

## 1. Cấu Trúc Thư Mục Hiện Hành (`backend/`)

```text
backend/
├── .env.example
├── package.json
├── scripts/
│   └── migrate_passwords.mjs          # Nâng cấp mật khẩu legacy sang bcrypt
├── tests/
│   ├── bcnf_contract.test.js          # Kiểm chứng hợp đồng mã nguồn & schema V006
│   ├── bcnf_api.test.js               # Kiểm thử API đọc/ghi theo mô hình V006
│   └── e2e_flow.test.js               # 30+ bước E2E xuyên suốt v1 + v2 Phase 1–4 + V006
└── src/
    ├── server.js                      # Express app, CORS, gzip async, JSON +07:00, errorHandler
    ├── config/
    │   ├── db.js                      # Singleton ConnectionPool (getPool, sql, closePool)
    │   └── env.js                     # Fail-fast JWT_SECRET & CORS_ORIGINS
    ├── utils/
    │   └── helpers.js                 # parseStrictNumber, parseStrictSqlDate, parseBoolean, toNullableString
    ├── middlewares/
    │   ├── auth.middleware.js         # JWT + kiểm tra live TrangThaiLamViec -> req.user (PascalCase!)
    │   ├── rbac.middleware.js         # authorize('Chủ tiệm', 'Nhân viên tại quầy', ...)
    │   ├── rateLimit.middleware.js    # Rate limit cho /api/auth/login và /api/portal/*
    │   └── error.middleware.js        # handleControllerError + map SQL_50xxx -> 400/403/404/409
    ├── routes/                        # 14 cụm REST API
    │   ├── auth.routes.js             # /api/auth
    │   ├── service.routes.js          # /api/services (đọc qua vw_DichVu + nhóm dịch vụ)
    │   ├── order.routes.js            # /api/orders
    │   ├── delivery.routes.js         # /api/deliveries
    │   ├── shift.routes.js            # /api/shifts
    │   ├── inventory.routes.js        # /api/inventory
    │   ├── incident.routes.js         # /api/incidents
    │   ├── overdue.routes.js          # /api/overdue (Phase 1: lưu kho, liên hệ 3 ngày, Kệ 2hand)
    │   ├── loyalty.routes.js          # /api/loyalty (Phase 2: ví, gói tháng, voucher, đặt lịch, đánh giá)
    │   ├── portal.routes.js           # /api/portal (Phase 2: public QR/OTP tracking, booking, 2hand)
    │   ├── b2b.routes.js              # /api/b2b (Phase 3: hợp đồng, giá riêng, đơn lô, bảng kê)
    │   ├── finance.routes.js          # /api/finance (Phase 4: P&L, chi phí vận hành, chấm công, lương)
    │   ├── customer.routes.js         # /api/customers
    │   └── admin.routes.js            # /api/admin (dashboard, tài chính, nhân sự, nhật ký)
    └── controllers/
        └── *.controller.js            # Gọi Stored Procedures & Views, không viết ORM
```

## 2. Quy Ước Code Chuẩn Trong Dự Án

1. **Import `sql` & `getPool` từ `../config/db.js`:** Luôn dùng `import { getPool, sql } from '../config/db.js';` (tự chọn driver `msnodesqlv8` cho Windows Auth trên `.\SQLEXPRESS` hoặc `tedious` cho SQL Login). Dùng 1 pool dùng chung, không đóng pool sau từng request.
2. **Thuộc tính `req.user` dùng PascalCase:** `auth.middleware.js` gán `req.user = { MaNhanVien, HoTen, TenDangNhap, VaiTro }` (từ bảng `NHANVIEN`). **Không** viết `req.user.maNhanVien`.
3. **Đọc dữ liệu theo Read Models V006:** Không truy vấn các cột đã bỏ ở V006 trên bảng nguồn (`DICHVU.DonViTinh`, `DONGIATSAY.MaHopDong/MaBangKe`, `CHIPHIVANHANH.KyKeToan`, `BANGLUONGTHANG.TongThucLinh`, v.v.). Hãy truy vấn qua `vw_DichVu`, `vw_DonGiatSay_Nguon`, `vw_ChiPhiVanHanh`, `vw_BangLuongThang`, `vw_BangKeCongNoB2B`, `vw_ChamCongCa`, `vw_TaiKhoanThanhVien`, `vw_GiaHanLuuKho`, `vw_DonBanThanhLy` và các view tổng hợp.
4. **Chuẩn hóa ngày giờ TP. Huế (`UTC+7`):** Luôn parse đầu vào ngày/giờ bằng `parseStrictSqlDate(...)` từ `../utils/helpers.js`; `server.js` đã cấu hình `storeDateJsonReplacer` để trả ISO-8601 `+07:00`.
5. **Bắt lỗi tập trung qua `handleControllerError(err, res, next)`:** Không tự viết `if (err.number >= 50000) res.status(400)...` trong controller. Khi thêm `THROW 50xxx` mới ở SQL, bắt buộc đăng ký thông điệp & HTTP status (`400`/`403`/`404`/`409`) trong `backend/src/middlewares/error.middleware.js`.

## 3. Mẫu Controller Chuẩn

```javascript
import { getPool, sql } from '../config/db.js';
import { handleControllerError } from '../middlewares/error.middleware.js';
import { parseStrictNumber } from '../utils/helpers.js';

export async function updateOrderWeight(req, res, next) {
  try {
    const maDonGiat = String(req.params.maDonGiat || '').trim();
    const maDichVu = String(req.body.maDichVu ?? req.body.MaDichVu ?? '').trim();
    const qtyParsed = parseStrictNumber(req.body.soLuong ?? req.body.SoLuong);

    if (!maDonGiat || !maDichVu || !qtyParsed.valid || qtyParsed.value <= 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Khối lượng cập nhật phải là số dương hợp lệ.',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('MaDichVu', sql.VarChar(20), maDichVu)
      .input('SoLuong', sql.Decimal(10, 2), qtyParsed.value)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.MaNhanVien)
      .execute('dbo.sp_CapNhatKhoiLuongSauGiat');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
```

## 4. Quy Tắc Bảo Mật & Kiểm Chứng

1. **Chống SQL Injection:** Tuyệt đối dùng `.input(...)`, không nối biến người dùng vào chuỗi SQL.
2. **RBAC & Cô lập Shipper:** Mọi route nội bộ dùng `authenticate` + `authorize(...)`; API Shipper chỉ trả các trường giao nhận cần thiết và truyền `SESSION_CONTEXT(N'MaNhanVien')` khi đọc `vw_LichGiaoNhanShipper`.
3. **Kiểm chứng sau khi sửa `backend/`:**
   - Kiểm tra cú pháp: `node --check backend/src/...`
   - Chạy kiểm thử hợp đồng & API trên DB test: `node backend/tests/bcnf_contract.test.js`, `$env:E2E_DB_NAME='<TestDB>'; node backend/tests/bcnf_api.test.js` và `node backend/tests/e2e_flow.test.js`.
