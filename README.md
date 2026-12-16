# EVO Laundry — Hệ Thống Quản Lý Vận Hành Cửa Hàng Giặt Sấy

> **Đồ án Học phần: Hệ Cơ Sở Dữ Liệu**  
> **Đề tài:** Xây dựng hệ thống quản lý cho cửa hàng giặt sấy EVO Laundry (Mô hình CSDL Quản lý Vận hành Trực tiếp tại Quầy)  
> **Giảng viên hướng dẫn:** ThS. Nguyễn Thị Hương Giang

---

## 1. Giới thiệu Dự án

**EVO Laundry** là hệ thống Web kết hợp **Hệ quản trị Cơ sở dữ liệu Microsoft SQL Server** nhằm tin học hóa toàn diện quy trình vận hành thực tế tại cửa hàng giặt sấy dân sinh & chuyên nghiệp (hoạt động từ **07:00 – 22:00**, chia làm **3 ca làm việc/ngày**).

Hệ thống giải quyết triệt để các bất cập của phương thức ghi sổ giấy truyền thống:
- **Tiếp nhận & Theo dõi tiến độ đơn giặt:** Định danh khách nhanh qua SĐT (hoặc cấp mã tự động cho khách vãng lai), dán phiếu riêng từng giỏ (giặt riêng từng khách), hỗ trợ quy trình **cân khối lượng thực tế sau khi giặt xong**, tự động áp **mức giá sàn tối thiểu** và **bảo toàn đơn giá lịch sử** khi cửa hàng thay đổi bảng giá.
- **Giao nhận tận nơi & Đối soát COD:** Quản lý lượt lấy đồ / giao trả tận nơi đồng giá **20.000đ/lượt** (tách riêng tiền dịch vụ), theo dõi tiền Shipper thu hộ và chống thu tiền hai lần.
- **Kiểm soát Vật tư tiêu hao:** Theo dõi tồn kho 7 loại phụ liệu thiết yếu theo đơn vị nhỏ nhất, tự động cộng kho khi Chủ tiệm duyệt phiếu nhập, tự động khấu trừ khi nhân viên báo dùng hết đơn vị vật tư và cảnh báo khi chạm ngưỡng tồn tối thiểu.
- **Bàn giao ca & Đối soát tài chính minh bạch:** Tự động tổng hợp tiền mặt theo sổ trong từng ca (`SoTienTheoSo`), đối chiếu tiền thực nhận khi bàn giao ca, cảnh báo đồ quá hạn theo 6 mốc (10 ngày → 1 năm) và xử lý hồ sơ sự cố bồi thường (tối đa $10\times$ phí dịch vụ).

---

## 2. Kiến trúc Công nghệ (Tech Stack)

Dự án áp dụng kiến trúc **T-SQL-First** nhằm phát huy tối đa sức mạnh xử lý dữ liệu và đảm bảo tính toàn vẹn trực tiếp tại tầng Hệ quản trị CSDL SQL Server:

- **Hệ Quản trị CSDL:** Microsoft SQL Server (`.\SQLEXPRESS` — SQL Server Express 64-bit)
  - **42 bảng sau V006:** 39 bảng sau V005 cộng `NHOMDICHVU`, `DONGIATB2B`, `CHITIETBANGKEB2B`; chuẩn hóa phụ thuộc nhóm dịch vụ và quan hệ B2B.
  - **Functions:** Tính tiền theo snapshot `DonGiaApDung` và `MucGiaToiThieuApDung` trên chi tiết đơn, tổng tiền dịch vụ, tổng phí giao nhận.
  - **Views:** Tổng hợp thông tin đơn giặt, đối soát chênh lệch ca làm việc, cảnh báo tồn kho vật tư, cảnh báo đồ quá hạn 6 mốc, báo cáo doanh thu – chi phí theo ngày/tháng.
  - **Triggers:** Tự động cộng/trừ `SoLuongTon` vật tư, kiểm tra trần bồi thường $\le 10\times$ phí dịch vụ, tự động ghi vết `NHATKYTHAOTAC`.
  - **Stored Procedures:** Xử lý nghiệp vụ đa bảng an toàn với `BEGIN TRAN ... COMMIT / ROLLBACK` và `XACT_ABORT ON`.
  - **Security Roles:** `Role_ChuTiem`, `Role_NhanVienQuay`, `Role_NhanVienGiaoHang`.
- **Backend API:** Node.js + Express + driver `mssql` thuần (Connection Pool, gọi trực tiếp Stored Procedures & Views, xác thực JWT + phân quyền RBAC 3 vai trò).
- **Frontend Web:** React + Vite + TailwindCSS (Giao diện POS tại quầy hỗ trợ in phiếu dán giỏ, Dashboard Chủ tiệm, Giao diện Mobile-first cho Nhân viên giao hàng).

---

## 3. Sơ đồ Quan hệ Chính Sau V006 (trích từ 42 bảng)

`01_create_database_and_tables.sql` cùng V001–V005 là bootstrap lịch sử; V006 xác lập schema cuối. `DICHVU` không còn `DonViTinh`, đơn giặt không còn `MaHopDong/MaBangKe`: đọc qua `vw_DichVu` và `vw_DonGiatSay_Nguon`. Các chỉ tiêu dẫn xuất chỉ đọc qua Views (Functions cung cấp công thức), không ghi lại vào bảng. Snapshot giá/sàn, tổng chốt bảng kê và các thành phần chứng từ vẫn được lưu theo schema. Xem [từ điển schema](.agents/skills/sqlserver-schema-and-tsql/references/schema-dictionary.md) để biết danh sách đầy đủ và các cột đã chuyển sang view.

```mermaid
erDiagram
    NHOMDICHVU ||--o{ DICHVU : "NhomDichVu"
    DONGIATSAY ||--o| DONGIATB2B : "MaDonGiat"
    HOPDONGB2B ||--o{ DONGIATB2B : "MaHopDong"
    DONGIATB2B ||--o| CHITIETBANGKEB2B : "MaDonGiat"
    BANGKECONGNOB2B ||--o{ CHITIETBANGKEB2B : "MaBangKe"
    KHACHHANG ||--o{ DONGIATSAY : "MaKhachHang"
    NHANVIEN ||--o{ DONGIATSAY : "MaNhanVien (Lập)"
    CALAMVIEC ||--o{ DONGIATSAY : "MaCaLamViec (Thu tiền)"
    CA ||--o{ CALAMVIEC : "MaCa"
    NHANVIEN ||--o{ CALAMVIEC : "MaNhanVien (Trực ca)"
    DONGIATSAY ||--|{ CHITIETDONGIAT : "MaDonGiat"
    DICHVU ||--o{ CHITIETDONGIAT : "MaDichVu"
    DONGIATSAY ||--o{ YEUCAUGIAONHAN : "MaDonGiat"
    NHANVIEN ||--o{ YEUCAUGIAONHAN : "MaNhanVien (Shipper)"
    DONGIATSAY ||--o{ SUCOBOITHUONG : "MaDonGiat"
    NHACUNGCAP ||--o{ PHIEUNHAPVATTU : "MaNhaCungCap"
    PHIEUNHAPVATTU ||--|{ CHITIETPHIEUNHAP : "MaPhieuNhap"
    VATTU ||--o{ CHITIETPHIEUNHAP : "MaVatTu"
    VATTU ||--o{ SUDUNGVATTU : "MaVatTu"
    NHANVIEN ||--o{ SUDUNGVATTU : "MaNhanVien"
    NHANVIEN ||--o{ NHATKYTHAOTAC : "MaNhanVien"
```

---

## 4. Cấu trúc Thư mục Dự án

```text
EVO_laundry/
├── AGENTS.md                         # Ngữ cảnh, quy tắc CSDL & danh sách Skills/MCP cục bộ
├── README.md                         # Tài liệu tổng quan & hướng dẫn cài đặt dự án
├── .agents/
│   ├── plugins/
│   │   └── evo-laundry-mcp/          # Workspace MCP plugin cục bộ (Chrome DevTools + Context7)
│   └── skills/                       # 14 AI Skills cục bộ (6 EVO core + 4 Eng/Security/QA + 4 UI)
├── docs/
│   └── V2_EXPANSION_BLUEPRINT.md     # Bản thiết kế mở rộng sản phẩm EVO Laundry v2 (5 trụ cột)
├── database/                         # Toàn bộ mã nguồn SQL Server (DDL, Migrations, Function, View, Trigger, SP, Seed)
│   ├── 01_create_database_and_tables.sql
│   ├── 02_functions.sql
│   ├── 03_views.sql
│   ├── 04_triggers.sql
│   ├── 05_stored_procedures.sql
│   ├── 06_security_roles.sql
│   ├── 07_seed_data.sql
│   ├── test_verification.sql         # Bộ kịch bản kiểm thử toàn vẹn dữ liệu & nghiệp vụ
│   └── setup_db.ps1                  # Script PowerShell khởi tạo tự động toàn bộ CSDL
├── backend/                          # REST API Node.js + Express + mssql (Windows Auth)
├── frontend/                         # Giao diện Web React + Vite + TailwindCSS (3 phân hệ)
└── start_dev.ps1                     # Script khởi chạy đồng thời Backend & Frontend
```

---

## 5. Hướng dẫn Cài đặt & Khởi chạy Nhanh

### Yêu cầu môi trường
- **SQL Server Express** (mặc định instance `.\SQLEXPRESS`) và công cụ dòng lệnh **`sqlcmd`**.
- **Node.js** (>= 18.x) & **npm**.
- **PowerShell** trên Windows.

### Bước 1: Khởi tạo Cơ sở dữ liệu SQL Server (`EVO_Laundry`)
Khởi tạo mới chạy 01 → V001…V006 → 02…06 → seed, tạo 42 bảng cùng Functions, Views, Triggers, Stored Procedures và Roles. Seed giữ bảng giá `10/07/2025`; đơn vị dịch vụ lấy từ `NHOMDICHVU` do V006 tạo. Lệnh sau xóa/tạo lại CSDL chính nên cần `-Force`:

```powershell
powershell -ExecutionPolicy Bypass -File .\database\setup_db.ps1 -Force
```

> Nếu máy bạn dùng tên SQL Server instance khác (ví dụ `localhost` hoặc `.\MSSQLSERVER`), truyền thêm tham số `-ServerInstance`:
> ```powershell
> powershell -ExecutionPolicy Bypass -File .\database\setup_db.ps1 -ServerInstance "localhost" -Force
> ```

Nâng cấp CSDL đang có dữ liệu dùng `-Migrate`; cập nhật đối tượng dùng `-ApplyObjectsOnly`. Cả hai chế độ chạy migration chưa áp dụng rồi nạp lại 02…06, không nạp seed. Runner kiểm tra `LICHSUMIGRATION` và bỏ qua mọi phiên bản đã áp dụng **trước khi gửi file SQL**, đặc biệt V001–V005 có tham chiếu cột bị V006 xóa.

```powershell
powershell -ExecutionPolicy Bypass -File .\database\setup_db.ps1 -Migrate
```

### Bước 2: Chạy Kiểm thử Nghiệp vụ CSDL

`setup_db.ps1 -RunVerification` chạy `test_verification.sql` rồi `test_bcnf.sql`. Có thể kết hợp với `-Migrate -DatabaseName <clone>` để kiểm chứng trên clone. Bộ kiểm thử API nhắm riêng V006 dùng cấu hình CSDL clone của bộ test backend tương ứng; xem hướng dẫn/script trong backend để chọn biến môi trường và lệnh chạy.

API `GET /api/services/groups` cung cấp nhóm và đơn vị từ `NHOMDICHVU`; khi tạo dịch vụ chỉ cần gửi nhóm, backend lấy đơn vị tương ứng. Chi tiết đơn trả `MucGiaToiThieuApDung` là giá sàn lịch sử. Đơn đã chốt bảng kê khóa sửa cân nặng/phát sinh phí; đơn B2B thu tiền qua bảng kê thay vì thu riêng hoặc COD.

Kiểm thử ứng dụng trên CSDL thử nghiệm có dữ liệu seed mới (chọn tên riêng; không dùng CSDL chính):

```powershell
$env:E2E_DB_NAME = 'EVO_BCNF_App_Test'
powershell -ExecutionPolicy Bypass -File .\database\setup_db.ps1 -DatabaseName $env:E2E_DB_NAME
node backend/tests/e2e_flow.test.js
node backend/tests/bcnf_api.test.js
node --test backend/tests/bcnf_contract.test.js
```

```powershell
powershell -ExecutionPolicy Bypass -File .\.agents\skills\sqlserver-schema-and-tsql\scripts\run-sql.ps1 -File .\database\test_verification.sql
```

### Bước 3: Khởi chạy Backend & Frontend
Khởi chạy đồng thời cả Backend (cổng `5000`) và Frontend (cổng `5173`) bằng 1 lệnh duy nhất:
```powershell
powershell -ExecutionPolicy Bypass -File .\start_dev.ps1 -OpenBrowser
```

Hoặc chạy riêng trên 2 cửa sổ Terminal:
```powershell
# Terminal 1 — Chạy Backend API (cổng 5000)
cd backend
npm install
npm run dev

# Terminal 2 — Chạy Frontend Web (cổng 5173)
cd frontend
npm install
npm run dev
```

---

## 6. Tài khoản Đăng nhập Mẫu (Seed Data)

| Vai trò | Tên đăng nhập | Mật khẩu mẫu | Quyền hạn chính |
| :--- | :--- | :--- | :--- |
| **Chủ tiệm** | `chutiem` | `123456` | Toàn quyền hệ thống, cập nhật bảng giá, duyệt phiếu nhập vật tư, duyệt đền bù sự cố, đối soát báo cáo tài chính & nhật ký |
| **Nhân viên tại quầy** | `nvquay01` | `123456` | Tiếp nhận khách & lập đơn, nhập cân nặng sau giặt, đổi trạng thái đơn, thu tiền, báo tiêu hao vật tư, mở/chốt ca làm việc |
| **Nhân viên giao hàng** | `shipper01` | `123456` | Xem danh sách lượt lấy/giao tận nơi được phân công, xem SĐT/địa chỉ/tiền thu hộ COD, cập nhật trạng thái giao nhận |
