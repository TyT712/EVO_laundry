---
name: backend-express-mssql
description: >-
  Guides building and maintaining the Node.js + Express REST API connected directly
  to Microsoft SQL Server (29-table 100% BCNF schema) via the mssql package
  without ORMs. Activate whenever creating or editing files inside backend/,
  writing SQL connection pools, calling stored procedures/views, or implementing
  JWT/OTP auth and RBAC.
---

# Kỹ năng Phát triển Backend Express + `mssql` — EVO Laundry

Sử dụng kỹ năng này khi phát triển hoặc bảo trì tầng REST API (`backend/`) kết nối trực tiếp tới CSDL `EVO_Laundry` (**29 bảng · 100% BCNF**) trên Microsoft SQL Server.

## 1. Cấu Trúc Thư Mục Hiện Hành (`backend/`)

```text
backend/
├── .env.example
├── package.json
├── scripts/
│   └── migrate_passwords.mjs          # Tiện ích chuẩn hóa mật khẩu sang bcrypt
├── tests/
│   ├── bcnf_contract.test.js          # Kiểm chứng sinh mã, map mã lỗi 50xxx & cấm bảng cũ
│   ├── bcnf_api.test.js               # Kiểm thử API đọc/ghi chuẩn 29 bảng BCNF
│   └── e2e_flow.test.js               # Kiểm thử E2E xuyên suốt các phân hệ nghiệp vụ
└── src/
    ├── server.js                      # Express app, CORS, gzip, JSON +07:00, errorHandler
    ├── config/
    │   ├── db.js                      # Singleton ConnectionPool (getPool, sql, closePool)
    │   └── env.js                     # Fail-fast JWT_SECRET & CORS_ORIGINS
    ├── utils/
    │   └── helpers.js                 # parseStrictNumber, parseStrictSqlDate, parseBoolean, generateCode
    ├── middlewares/
    │   ├── auth.middleware.js         # JWT + kiểm tra live TrangThaiLamViec -> req.user (PascalCase!)
    │   ├── rbac.middleware.js         # authorize('Chủ tiệm', 'Nhân viên tại quầy', ...)
    │   ├── rateLimit.middleware.js    # Rate limit cho /api/auth/login và /api/portal/*
    │   └── error.middleware.js        # handleControllerError + map 121 mã lỗi SQL_50xxx
    ├── routes/                        # 14 cụm REST API
    │   ├── auth.routes.js             # /api/auth
    │   ├── service.routes.js          # /api/services (đọc qua vw_DichVu + NHOMDICHVU)
    │   ├── order.routes.js            # /api/orders
    │   ├── delivery.routes.js         # /api/deliveries (2 chiều, timeline, claim, COD)
    │   ├── shift.routes.js            # /api/shifts (mở/chốt/đối soát ca, chấm công)
    │   ├── inventory.routes.js        # /api/inventory
    │   ├── incident.routes.js         # /api/incidents
    │   ├── overdue.routes.js          # /api/overdue (lưu kho, liên hệ 3 ngày, thanh lý & Kệ 2hand)
    │   ├── loyalty.routes.js          # /api/loyalty (điểm tích lũy, voucher, đặt lịch, đánh giá)
    │   ├── portal.routes.js           # /api/portal (công khai QR, OTP khách & đại diện B2B, 2hand)
    │   ├── b2b.routes.js              # /api/b2b (hợp đồng, DAIDIENB2B, đơn lô, bảng kê)
    │   ├── finance.routes.js          # /api/finance (P&L tháng, chi phí vận hành, lương)
    │   ├── customer.routes.js         # /api/customers (khách hàng & SODIACHIKHACHHANG)
    │   └── admin.routes.js            # /api/admin (dashboard, tài chính, nhân sự, nhật ký)
    └── controllers/
        └── *.controller.js            # Gọi trực tiếp 59 Stored Procedures & 21 Views
```

## 2. Quy Ước Code Chuẩn Trong Dự Án

1. **Import `sql` & `getPool` từ `../config/db.js`:** Luôn dùng `import { getPool, sql } from '../config/db.js';` (tự chọn `msnodesqlv8` cho Windows Auth trên `.\SQLEXPRESS` hoặc `tedious` cho SQL Login). Dùng chung 1 pool, không đóng sau mỗi request.
2. **Thuộc tính `req.user` dùng PascalCase:** `auth.middleware.js` gán `req.user = { MaNhanVien, HoTen, TenDangNhap, VaiTro }`. **Không** viết `req.user.maNhanVien`.
3. **Đọc chỉ tiêu dẫn xuất qua 21 Views:** Luôn đọc dữ liệu tổng hợp/dẫn xuất qua `vw_DichVu`, `vw_DonGiatSay_Nguon`, `vw_DonGiatSay_TongHop`, `vw_DoiSoatCaLamViec`, `vw_ChamCongCa`, `vw_BangLuongThang`, `vw_ChiPhiVanHanh`, `vw_BangKeCongNoB2B`, `vw_HopDongB2B_CongNo`, `vw_DonGiatQuaHan_3Lop`, `vw_Ke2HandCongKhai`, `vw_LichGiaoNhanShipper`, `vw_LichSuGiaoNhan`, `vw_LuotGiaoNhanChoNhan`, `vw_BaoCaoPnLThang`, v.v.
4. **Chuẩn hóa ngày giờ TP. Huế (`UTC+7`):** Parse đầu vào ngày/giờ bằng `parseStrictSqlDate(...)`; `server.js` định dạng JSON ISO-8601 `+07:00`.
5. **Bắt lỗi tập trung qua `handleControllerError(err, res, next)`:** Mọi mã lỗi T-SQL `50xxx` phải đăng ký thông điệp & HTTP status (`400`/`403`/`404`/`409`) tại `backend/src/middlewares/error.middleware.js`.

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

    return res.json({ success: true, data: result.recordset?.[0] ?? null });
  } catch (err) {
    return handleControllerError(err, res, next);
  }
}
```

## 4. Quy Tắc Bảo Mật & Kiểm Chứng

1. **Chống SQL Injection:** Luôn dùng `.input(...)`, tuyệt đối không nối chuỗi biến người dùng vào SQL.
2. **RBAC & Cô lập dòng:** Mọi route nội bộ dùng `authenticate` + `authorize(...)`; truyền `SESSION_CONTEXT(N'MaNhanVien')` khi đọc `vw_LichGiaoNhanShipper` và kiểm tra quyền sở hữu với OTP khách hàng / `DAIDIENB2B`.
3. **Kiểm chứng sau khi sửa `backend/`:**
   - `node --check backend/src/...`
   - `node --test backend/tests/bcnf_contract.test.js`
   - `$env:E2E_DB_NAME='EVO_Laundry_Test'; node backend/tests/bcnf_api.test.js; node backend/tests/e2e_flow.test.js`
