---
name: backend-express-mssql
description: >-
  Guides building and maintaining the Node.js + Express REST API connected directly
  to Microsoft SQL Server via the mssql package (without ORMs). Activate whenever
  creating or editing files inside backend/, writing SQL connection pools, calling
  stored procedures/views, or implementing JWT authentication and 3-role RBAC.
---

# Kỹ năng Phát triển Backend Express + `mssql` — EVO Laundry

Sử dụng kỹ năng này khi xây dựng tầng REST API (`backend/`) kết nối với CSDL `EVO_Laundry` trên SQL Server.

## 1. Cấu Trúc Thư Mục Chuẩn (`backend/`)

```text
backend/
├── .env.example
├── package.json
└── src/
    ├── server.js                 # Khởi tạo Express app, CORS, error handler tập trung
    ├── config/
    │   └── db.js                 # Singleton mssql ConnectionPool kết nối .\SQLEXPRESS
    ├── middlewares/
    │   ├── auth.middleware.js    # Giải mã JWT -> gán req.user = { maNhanVien, vaiTro, hoTen }
    │   └── rbac.middleware.js    # authorize('Chủ tiệm', 'Nhân viên tại quầy', ...)
    ├── routes/
    │   ├── auth.routes.js
    │   ├── order.routes.js       # Đơn giặt, cân nặng sau giặt, thanh toán, tra cứu SĐT
    │   ├── delivery.routes.js    # Yêu cầu giao nhận & đối soát COD
    │   ├── shift.routes.js       # Mở ca, tạm tính két tiền, chốt & bàn giao ca
    │   ├── inventory.routes.js   # Vật tư, nhà cung cấp, phiếu nhập, xuất tiêu hao
    │   └── admin.routes.js       # Dịch vụ/bảng giá, sự cố bồi thường, báo cáo, nhật ký
    └── controllers/
        └── *.controller.js       # Chỉ gọi Stored Procedures & Views, không nhồi logic SQL rối
```

## 2. Cấu Hình Kết Nối SQL Server (`mssql` / `msnodesqlv8`)

- Hỗ trợ linh hoạt cả **SQL Server Authentication** (`DB_USER`, `DB_PASSWORD`) lẫn **Windows Integrated Authentication** (qua `msnodesqlv8` nếu kết nối trực tiếp `.\SQLEXPRESS` không mật khẩu `sa`, hoặc tạo tài khoản SQL Login `evo_app` trong môi trường dev).
- Luôn dùng **1 Connection Pool dùng chung** (`await getPool()`), không mở mới và đóng kết nối trên từng HTTP request.

## 3. Mẫu Gọi Stored Procedure Kèm `SESSION_CONTEXT` Chuẩn

Để Trigger trên SQL Server tự động biết nhân viên nào đang thao tác và ghi vào `NHATKYTHAOTAC`, mọi Stored Procedure thay đổi dữ liệu đều nhận `@MaNhanVienThucHien` (hoặc gọi helper gắn ngữ cảnh):

```javascript
import sql from 'mssql';
import { getPool } from '../config/db.js';

export async function capNhatKhoiLuong(req, res, next) {
  try {
    const { maDonGiat } = req.params;
    const { maDichVu, soLuong } = req.body;
    const pool = await getPool();

    const result = await pool.request()
      .input('MaDonGiat', sql.VarChar(20), maDonGiat)
      .input('MaDichVu', sql.VarChar(20), maDichVu)
      .input('SoLuong', sql.Decimal(10, 2), soLuong)
      .input('MaNhanVienThucHien', sql.VarChar(20), req.user.maNhanVien)
      .execute('dbo.sp_CapNhatKhoiLuongSauGiat');

    return res.json({
      success: true,
      data: result.recordset?.[0] ?? null,
    });
  } catch (err) {
    // Bắt thông báo lỗi nghiệp vụ từ THROW 50xxx trong T-SQL trả thẳng 400 rõ ràng cho UI
    if (err.number >= 50000) {
      return res.status(400).json({ success: false, message: err.message });
    }
    next(err);
  }
}
```

## 4. Quy Tắc Bảo Mật & Chống SQL Injection

1. **Tuyệt đối không nối chuỗi SQL** kiểu `` `SELECT * FROM KHACHHANG WHERE SoDienThoai = '${sdt}'` ``. Bắt buộc dùng `.input('SoDienThoai', sql.VarChar(15), sdt)`.
2. **Bảo mật thông tin nhạy cảm cho Shipper:** API dành cho vai trò `Nhân viên giao hàng` chỉ trả về các trường cần thiết (`MaYeuCauGiaoNhan`, `MaDonGiat`, `HoTen`, `SoDienThoaiNhan`, `DiaChiLayGiao`, `LoaiLuot`, `ThoiGianHen`, `PhiGiaoNhan`, `SoTienThuHo`, `TrangThaiGiaoNhan`, `GhiChu`), không trả báo cáo doanh thu hay `SoCCCD` của nhân sự khác.
3. **Băm mật khẩu:** Hỗ trợ `bcrypt` khi xác thực tài khoản `NHANVIEN`.

## 5. Kiểm Chứng API Sau Khi Viết
- Khởi động server và kiểm tra endpoint `/api/health` xác nhận kết nối `SELECT 1` tới `EVO_Laundry` thành công.
- Kiểm thử tối thiểu 1 ca thành công (HTTP 200) và 1 ca vi phạm ràng buộc T-SQL `THROW 50xxx` (HTTP 400 trả đúng thông điệp tiếng Việt từ SQL Server).
