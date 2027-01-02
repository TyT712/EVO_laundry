# EVO Laundry — Hệ Thống Quản Lý Vận Hành Cửa Hàng Giặt Sấy

> **Đồ án Học phần: Hệ Cơ Sở Dữ Liệu**  
> **Đề tài:** Thiết kế và xây dựng hệ thống quản lý vận hành toàn diện cho tiệm giặt sấy **EVO Laundry** tại TP. Huế trên nền tảng **Microsoft SQL Server**  
> **Giảng viên hướng dẫn:** ThS. Nguyễn Thị Hương Giang

---

## 1. Giới thiệu Dự án

**EVO Laundry** là hệ thống Web kết hợp **Hệ quản trị Cơ sở dữ liệu Microsoft SQL Server** phục vụ vận hành thực tế của tiệm giặt sấy chuyên nghiệp tại **Thành phố Huế** (mở cửa **07:00 – 22:00**, chia thành **3 ca làm việc/ngày**).

Hệ thống bao phủ trọn vẹn các nghiệp vụ cốt lõi:
- **Tiếp nhận POS, Cân sau giặt & Bảo toàn giá lịch sử:** Định danh khách nhanh theo SĐT (hỗ trợ khách vãng lai không cần SĐT), dán phiếu riêng từng giỏ, cho phép ghi nhận khối lượng `Kg` sau khi giặt xong, tự động áp giá sàn tối thiểu và lưu snapshot `DonGiaApDung` + `MucGiaToiThieuApDung` trên từng chi tiết đơn.
- **Điểm tích lũy & Mã khuyến mãi:** Tự động tích điểm cho khách cá nhân có SĐT (`1.000đ = 1 điểm`), đổi điểm theo bội số `100 điểm = 1.000đ`, kết hợp chương trình mã giảm giá `KHUYENMAI` theo phần trăm (có trần) hoặc số tiền cố định.
- **Giao nhận 2 chiều & Đối soát COD:** Tách rõ lượt `Lấy đồ tận nơi` và `Giao trả tận nơi` đồng giá **20.000đ/lượt**, ghi nhận timeline từng bước giao nhận (`LICHSUGIAONHAN`), khóa nhận đơn nguyên tử cho Shipper và theo dõi minh bạch tiền mặt COD đang giữ / đã nộp quầy (chống thu tiền 2 lần).
- **Quản lý 3 ca làm việc, Chấm công & Đối soát két tiền mặt:** Tự động tổng hợp tiền mặt theo sổ trong ca từ 4 nguồn thu thực (đơn B2C, phí lưu kho, bán Kệ 2hand, thu bảng kê B2B), hỗ trợ chấm công 3 ca, tính lương động theo tháng và đối soát chênh lệch két.
- **Kho vật tư & Sự cố bồi thường:** Quản lý tồn kho phụ liệu theo đơn vị nhỏ nhất, tự động cộng tồn khi Chủ tiệm duyệt phiếu nhập, tự động khấu trừ khi xuất dùng, cảnh báo dưới định mức và khóa cứng trần bồi thường sự cố tối đa **10 lần** tiền dịch vụ của đơn.
- **Đồ tồn quá hạn 3 lớp & Kệ 2hand công khai:** Cảnh báo đồ quá hạn theo 6 mốc (10 ngày → > 1 năm), tính phí lưu kho `5.000đ/tuần` sau 30 ngày, chỉ cho phép thanh lý/xử lý khi đơn `> 365 ngày`, hết gia hạn và đã liên hệ tối thiểu 3 lần ở 3 ngày khác nhau (hoặc khách xác nhận bỏ đồ), liên thông trực tiếp với Kệ 2hand công khai (Zero PII).
- **Đối tác Doanh nghiệp B2B & Báo cáo P&L:** Quản lý hợp đồng B2B, nhiều đại diện theo dõi trên cùng hợp đồng (`DAIDIENB2B`), ghi nợ theo hạn mức `HanMucCongNo`, chốt bảng kê công nợ định kỳ và báo cáo Lãi/Lỗ (P&L) hàng tháng.
- **Cổng Khách hàng công khai:** Tra cứu trạng thái đơn bằng mã QR/token `MaTraCuu`, đặt lịch lấy đồ online, xem bảng giá, xem Kệ 2hand và Trung tâm Thành viên OTP (lịch sử đơn, điểm tích lũy, sổ địa chỉ `SODIACHIKHACHHANG`, tab Doanh nghiệp B2B cho đại diện hợp đồng).

---

## 2. Kiến trúc Công nghệ (T-SQL-First)

Dự án áp dụng kiến trúc **T-SQL-First** — không dùng ORM sinh bảng; toàn bộ chuẩn hóa dữ liệu, toàn vẹn nghiệp vụ, khóa đồng thời và phân quyền thực thi trực tiếp tại tầng SQL Server:

- **Cơ sở dữ liệu:** Microsoft SQL Server (`.\SQLEXPRESS`)
  - **29 bảng · 255 cột · 42 khóa ngoại (FK)** đạt chuẩn **100% BCNF**.
  - **73 ràng buộc `CHECK` · 8 ràng buộc `UNIQUE` · 8 Filtered Index** (tổng **30 Non-PK Index**).
  - **8 Functions (`02_functions.sql`)** tính thành tiền dòng có giá sàn, tổng tiền dịch vụ/giao nhận/thanh toán (`ITVF`), phí lưu kho và phân loại 6 mốc quá hạn.
  - **40 Views (`02_functions.sql`, `03_views.sql`)** cung cấp chỉ tiêu vận hành và 18 khung nhìn phân tích Wave 3 dành cho Chủ tiệm.
  - **15 Triggers (`04_triggers.sql`):** Bảo vệ snapshot giá lịch sử, tự động cập nhật tồn kho vật tư, khóa trần bồi thường 10×, kiểm soát 3 lớp thanh lý đồ tồn, ghi timeline giao nhận và nhật ký thao tác `NHATKYTHAOTAC` qua `SESSION_CONTEXT`.
  - **66 Stored Procedures (`05_stored_procedures.sql`)** phục vụ báo cáo và giao dịch nghiệp vụ. Các giao dịch ghi dùng `SET XACT_ABORT ON`, `BEGIN TRAN ... COMMIT/ROLLBACK` và khóa đồng thời `WITH (UPDLOCK, HOLDLOCK)` khi cần.
  - **4 Database Roles (`06_security_roles.sql`)** gồm `Role_ChuTiem`, `Role_NhanVienQuay`, `Role_NhanVienGiaoHang` và `Role_KhachHang`, kết hợp kiểm soát quyền đọc theo dòng qua `SESSION_CONTEXT`.
  - Các luồng cảnh báo, phân tích và kiểm tra nội dung Kệ 2hand của Chủ tiệm dùng `withDbRoleContext` để thiết lập và dọn ngữ cảnh trên cùng kết nối SQL. Đặt `DB_ENFORCE_SQL_ROLE=true` để chạy callback dưới database user `App_*` tương ứng với vai trò. Tài khoản kết nối của backend cần quyền `IMPERSONATE` trên các user được sử dụng. Script `06_security_roles.sql` tạo các user này và gán vào vai trò tương ứng.
  - Wave 3 ưu tiên nhóm RFM nguy cơ rời bỏ cho khách có từ hai đơn hợp lệ và trên 60 ngày chưa quay lại. Nhóm VIP cần từ năm đơn và 500.000đ đã thanh toán. Chi phí vật tư/kg là ước tính 30 ngày dựa trên giá nhập bình quân gia quyền của phiếu đã duyệt và khối lượng của các đơn đã trả.
- **Backend API (`backend/`)** dùng Node.js, Express và `mssql` với 15 cụm REST routes, xác thực JWT và OTP, phân quyền `authorize(...)`, giới hạn tần suất và ánh xạ lỗi SQL `50xxx`.
- **Frontend Web (`frontend/`):** React 19 + Vite + TailwindCSS v4 tổ chức thành **3 không gian ứng dụng độc lập** (`VITE_APP_TARGET`):
  - `staff` (`/app/*`): Hệ thống nội bộ dùng chung cho `Chủ tiệm` và `Nhân viên tại quầy` với phân quyền 2 cấp (menu & tác vụ).
  - `shipper` (`/shipper/*`): Ứng dụng Mobile-first PWA 4 tab cho `Nhân viên giao hàng` (Lượt giao nhận, Sổ COD, Lịch sử, Chấm công & Phiếu lương).
  - `customer` (`/`, `/prices`, `/track`, `/book`, `/2hand`, `/account`): Cổng Khách hàng B2C & Đại diện B2B.

---

## 3. Tổng quan 29 Bảng (6 Cụm Nghiệp vụ — 100% BCNF)

| Cụm nghiệp vụ | Số bảng | Danh sách bảng vật lý |
| :--- | :-: | :--- |
| **1. Danh mục, Nhân sự, Ca & Nhật ký** | 6 | `NHOMDICHVU`, `DICHVU`, `NHANVIEN`, `CA`, `CALAMVIEC`, `NHATKYTHAOTAC` |
| **2. Khách hàng, Sổ địa chỉ, Ưu đãi & Đơn POS** | 5 | `KHACHHANG`, `SODIACHIKHACHHANG`, `KHUYENMAI`, `DONGIATSAY`, `CHITIETDONGIAT` |
| **3. Giao nhận 2 chiều & Timeline Shipper** | 2 | `YEUCAUGIAONHAN`, `LICHSUGIAONHAN` |
| **4. Kho vật tư, Nhà cung cấp & Sự cố** | 6 | `NHACUNGCAP`, `VATTU`, `PHIEUNHAPVATTU`, `CHITIETPHIEUNHAP`, `SUDUNGVATTU`, `SUCOBOITHUONG` |
| **5. Đồ tồn 3 lớp, Kệ 2hand & Cổng Khách hàng** | 4 | `GIAHANLUUKHO`, `THANHLYDOTON`, `DATLICHONLINE`, `DANHGIADICHVU` |
| **6. Đối tác B2B, Đại diện, Công nợ & Chi phí** | 6 | `HOPDONGB2B`, `DAIDIENB2B`, `DONGIATB2B`, `BANGKECONGNOB2B`, `CHITIETBANGKEB2B`, `CHIPHIVANHANH` |

```mermaid
erDiagram
    NHOMDICHVU ||--o{ DICHVU : "NhomDichVu"
    CA ||--o{ CALAMVIEC : "MaCa"
    NHANVIEN ||--o{ CALAMVIEC : "MaNhanVien"
    NHANVIEN ||--o{ NHATKYTHAOTAC : "MaNhanVien"
    KHACHHANG ||--o{ SODIACHIKHACHHANG : "MaKhachHang"
    KHACHHANG ||--o{ DONGIATSAY : "MaKhachHang"
    KHUYENMAI ||--o{ DONGIATSAY : "MaKhuyenMai"
    DONGIATSAY ||--|{ CHITIETDONGIAT : "MaDonGiat"
    DICHVU ||--o{ CHITIETDONGIAT : "MaDichVu"
    DONGIATSAY ||--o{ YEUCAUGIAONHAN : "MaDonGiat"
    YEUCAUGIAONHAN ||--o{ LICHSUGIAONHAN : "MaYeuCauGiaoNhan"
    DONGIATSAY ||--o{ SUCOBOITHUONG : "MaDonGiat"
    DONGIATSAY ||--o{ GIAHANLUUKHO : "MaDonGiat"
    DONGIATSAY ||--o| THANHLYDOTON : "MaDonGiat"
    DONGIATSAY ||--o| DANHGIADICHVU : "MaDonGiat"
    DONGIATSAY ||--o| DONGIATB2B : "MaDonGiat"
    HOPDONGB2B ||--o{ DAIDIENB2B : "MaHopDong"
    HOPDONGB2B ||--o{ DONGIATB2B : "MaHopDong"
    HOPDONGB2B ||--o{ BANGKECONGNOB2B : "MaHopDong"
    BANGKECONGNOB2B ||--o{ CHITIETBANGKEB2B : "MaBangKe"
    NHACUNGCAP ||--o{ PHIEUNHAPVATTU : "MaNhaCungCap"
    PHIEUNHAPVATTU ||--|{ CHITIETPHIEUNHAP : "MaPhieuNhap"
    VATTU ||--o{ CHITIETPHIEUNHAP : "MaVatTu"
    VATTU ||--o{ SUDUNGVATTU : "MaVatTu"
```

---

## 4. Cấu trúc Thư mục Dự án

```text
EVO_laundry/
├── AGENTS.md                         # Quy tắc kỹ thuật & bản đồ Skills/MCP cục bộ
├── README.md                         # Tài liệu tổng quan & hướng dẫn cài đặt
├── start_dev.ps1                     # Khởi chạy đồng thời Backend (5000) & Frontend (5173)
├── .agents/
│   ├── plugins/evo-laundry-mcp/      # Workspace MCP cục bộ (Chrome DevTools + Context7)
│   └── skills/                       # 14 AI Skills cục bộ cho CSDL, Backend, Frontend & QA
├── database/                         # Toàn bộ mã nguồn SQL Server (29 bảng 100% BCNF)
│   ├── 01_create_database_and_tables.sql
│   ├── 02_functions.sql
│   ├── 03_views.sql
│   ├── 04_triggers.sql
│   ├── 05_stored_procedures.sql
│   ├── 06_security_roles.sql
│   ├── 07_seed_data.sql              # Dữ liệu mô phỏng thực tế TP. Huế (500 KH, 12 tháng 2026)
│   ├── test_bcnf.sql                 # Kiểm thử cấu trúc 29 bảng, 255 cột, 42 FK & RBAC
│   ├── test_verification.sql         # 11 nhóm kiểm thử giao dịch nghiệp vụ E2E
│   └── setup_db.ps1                  # Script PowerShell khởi tạo / cập nhật đối tượng CSDL
├── backend/                          # REST API Node.js + Express + mssql (15 cụm routes)
│   ├── src/
│   └── tests/                        # bcnf_contract.test.js, bcnf_api.test.js, e2e_flow.test.js
├── frontend/                         # React 19 + Vite + TailwindCSS v4 (3 không gian staff/shipper/customer)
├── design-system/                    # Hệ thống Design Tokens (MASTER.md)
├── docs/                             # Báo cáo đặc tả hệ CSDL 29 bảng
└── scripts/                          # Script hỗ trợ triển khai & vận hành
```

---

## 5. Hướng dẫn Cài đặt & Khởi chạy

### Yêu cầu môi trường
- **Microsoft SQL Server Express** (mặc định `.\SQLEXPRESS`, Windows Authentication) và công cụ dòng lệnh **`sqlcmd`**.
- **Node.js** (>= 18.x) & **npm**.
- **PowerShell** trên Windows.

### Bước 1: Khởi tạo Cơ sở dữ liệu (`EVO_Laundry`)
Lệnh khởi tạo mới (xóa và tạo lại CSDL chính `EVO_Laundry` kèm dữ liệu mô phỏng TP. Huế):

```powershell
powershell -ExecutionPolicy Bypass -File .\database\setup_db.ps1 -Force
```

Các chế độ hữu ích khác của `setup_db.ps1`:
```powershell
# Chỉ cập nhật lại Functions, Views, Triggers, Stored Procedures và Roles (giữ nguyên dữ liệu)
powershell -ExecutionPolicy Bypass -File .\database\setup_db.ps1 -ApplyObjectsOnly

# Tạo CSDL thử nghiệm cô lập kèm chạy toàn bộ kiểm thử SQL
powershell -ExecutionPolicy Bypass -File .\database\setup_db.ps1 -DatabaseName EVO_Laundry_Test -RunVerification
```

### Bước 2: Chạy Kiểm thử CSDL & Backend API
```powershell
# 1. Kiểm thử tầng SQL Server trên CSDL cô lập
powershell -ExecutionPolicy Bypass -File .\database\setup_db.ps1 -DatabaseName EVO_Laundry_Test -RunVerification

# 2. Kiểm thử hợp đồng, API & luồng E2E Backend
$env:E2E_DB_NAME = 'EVO_Laundry_Test'
node --test backend/tests/bcnf_contract.test.js
node backend/tests/bcnf_api.test.js
node backend/tests/e2e_flow.test.js
```

### Bước 3: Khởi chạy Ứng dụng (Local Dev)
Khởi chạy đồng thời Backend (cổng `5000`) và Frontend chế độ tổng hợp (cổng `5173`):

```powershell
powershell -ExecutionPolicy Bypass -File .\start_dev.ps1 -OpenBrowser
```

Hoặc chạy riêng từng không gian Frontend trong `frontend/`:
```powershell
npm run dev:all        # Đủ cả 3 không gian trên cùng 1 server dev
npm run dev:staff      # Chỉ không gian Nội bộ (Chủ tiệm + Quầy POS)
npm run dev:shipper    # Chỉ ứng dụng Mobile Shipper
npm run dev:customer   # Chỉ Cổng Khách hàng công khai
```

---

## 6. Tài khoản Đăng nhập Mẫu (Seed Data)

Mật khẩu mặc định của tất cả tài khoản nhân sự mẫu là **`123456`** (lưu dạng băm `bcrypt` trong bảng `NHANVIEN`):

| Vai trò | Tên đăng nhập | Họ tên mẫu | Không gian truy cập |
| :--- | :--- | :--- | :--- |
| **Chủ tiệm** | `chutiem` | Nguyễn Văn Thắng | Nội bộ `/app/*` (Tổng quan P&L, Duyệt nhập/sự cố/thanh lý, Bảng giá, B2B, Tài chính & Lương, Nhân sự & Nhật ký) |
| **Nhân viên tại quầy** | `nvquay01`, `nvquay02`, `nvquay03` | Lê Khánh Linh, Trần Thị Cẩm Nhung, Đặng Nguyễn Như Quỳnh | Nội bộ `/app/*` (POS đơn giặt, Cân & Thu tiền, Giao nhận & COD, Mở/Chốt ca, Khách hàng, Khuyến mãi, Kho xuất dùng, Đồ tồn & 2hand, Chấm công cá nhân) |
| **Nhân viên giao hàng** | `shipper01`, `shipper02` | Nguyễn Thúy Anh, Phan Thị Thùy Linh | Mobile PWA `/shipper/*` (Nhận/cập nhật lượt lấy & giao, Sổ COD, Lịch sử giao nhận, Chấm công & Phiếu lương cá nhân) |
