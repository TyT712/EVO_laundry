# AGENTS.md — Ngữ Cảnh & Quy Tắc Phát Triển Dự Án EVO Laundry

Tài liệu này quy định ngữ cảnh miền nghiệp vụ và các ràng buộc kỹ thuật bắt buộc cho mọi AI Agent làm việc trong dự án **EVO Laundry** (Đồ án môn Hệ Cơ Sở Dữ Liệu — Quản lý vận hành tiệm giặt sấy tại TP. Huế bằng Microsoft SQL Server).

---

## 1. Mục Tiêu Học Thuật & Kiến Trúc T-SQL-First

1. **Bản chất dự án:** Đây là đồ án học phần **Hệ Cơ Sở Dữ Liệu**, không phải ứng dụng CRUD dùng ORM. Trọng tâm đánh giá nằm ở thiết kế chuẩn hóa **100% BCNF**, toàn vẹn dữ liệu (`CHECK`, `UNIQUE`, Filtered Index, `FK`), `FUNCTION`, `VIEW`, `TRIGGER`, `STORED PROCEDURE` (có `TRANSACTION` & khóa đồng thời `UPDLOCK, HOLDLOCK`) và phân quyền mức CSDL (`ROLE` + `SESSION_CONTEXT`) trên **Microsoft SQL Server**.
2. **Nghiêm cấm dùng ORM sinh bảng tự động:** Không dùng Prisma Migrate, Sequelize Sync hay TypeORM Synchronize. Toàn bộ cấu trúc CSDL nằm duy nhất trong thư mục `database/`.
3. **Backend mỏng, CSDL thông minh:** Backend (`Node.js + Express + mssql`) chỉ đảm nhiệm xác thực JWT/OTP, phân quyền API (`authorize(...)`), rate-limit, kiểm tra đầu vào, thiết lập `sp_set_session_context` và gọi **Stored Procedures (`sp_*`)** hoặc truy vấn **Views (`vw_*`)** bằng tham số hóa (`request.input(...)`).

---

## 2. Lược Đồ Cơ Sở Dữ Liệu Hiện Hành (29 Bảng · 255 Cột · 42 FK — 100% BCNF)

CSDL `EVO_Laundry` gồm **29 bảng · 255 cột · 42 khóa ngoại · 73 `CHECK` · 8 `UNIQUE` · 8 Filtered Index (30 Non-PK Index) · 7 Functions · 21 Views · 15 Triggers · 59 Stored Procedures · 4 Database Roles**:

- **Thứ tự khởi tạo chuẩn (`database/setup_db.ps1`):** `01_create_database_and_tables.sql` → `02_functions.sql` → `03_views.sql` → `04_triggers.sql` → `05_stored_procedures.sql` → `06_security_roles.sql` → `07_seed_data.sql`. Cập nhật đối tượng T-SQL không mất dữ liệu dùng `-ApplyObjectsOnly`.
- **6 cụm bảng vật lý:**
  1. *Danh mục, Nhân sự, Ca & Nhật ký (6):* `NHOMDICHVU`, `DICHVU`, `NHANVIEN`, `CA`, `CALAMVIEC`, `NHATKYTHAOTAC`.
  2. *Khách hàng, Sổ địa chỉ, Ưu đãi & Đơn POS (5):* `KHACHHANG`, `SODIACHIKHACHHANG`, `KHUYENMAI`, `DONGIATSAY`, `CHITIETDONGIAT`.
  3. *Giao nhận 2 chiều & Timeline (2):* `YEUCAUGIAONHAN`, `LICHSUGIAONHAN`.
  4. *Kho vật tư, Nhà cung cấp & Sự cố (6):* `NHACUNGCAP`, `VATTU`, `PHIEUNHAPVATTU`, `CHITIETPHIEUNHAP`, `SUDUNGVATTU`, `SUCOBOITHUONG`.
  5. *Đồ tồn 3 lớp, Kệ 2hand & Cổng Khách hàng (4):* `GIAHANLUUKHO`, `THANHLYDOTON`, `DATLICHONLINE`, `DANHGIADICHVU`.
  6. *Đối tác B2B, Đại diện, Công nợ & Chi phí (6):* `HOPDONGB2B`, `DAIDIENB2B`, `DONGIATB2B`, `BANGKECONGNOB2B`, `CHITIETBANGKEB2B`, `CHIPHIVANHANH`.
- **Chuẩn hóa BCNF & Snapshot chứng từ:**
  - `NHOMDICHVU (NhomDichVu PK, DonViTinh)` tách đơn vị tính khỏi `DICHVU` (đọc ghép qua `vw_DichVu`).
  - `DONGIATB2B` và `CHITIETBANGKEB2B` tách quan hệ hợp đồng/bảng kê B2B khỏi `DONGIATSAY` (đọc ghép qua `vw_DonGiatSay_Nguon`).
  - `CHITIETDONGIAT` lưu snapshot giá lịch sử (`DonGiaApDung`, `MucGiaToiThieuApDung`); thay đổi bảng giá không ảnh hưởng đơn cũ.
  - Mọi chỉ tiêu dẫn xuất (thành tiền, tổng thanh toán, đối soát ca, phút đi trễ, bảng lương tháng, công nợ B2B, đồ tồn 3 lớp, P&L tháng) đọc qua **21 Views** & **7 Functions**, không lưu cột dư thừa trên bảng nguồn.
- **4 Database Roles (`06_security_roles.sql`):** `Role_ChuTiem`, `Role_NhanVienQuay`, `Role_NhanVienGiaoHang`, `Role_KhachHang`. Vận hành tuân thủ nguyên tắc *No Direct Table Write* (ghi qua `sp_*`, đọc qua `vw_*`, cổng khách hàng Zero-PII & chặn toàn bộ bảng gốc) và cô lập dữ liệu dòng bằng `SESSION_CONTEXT`.

---

## 3. Quy Tắc Nghiệp Vụ Đặc Thù EVO Laundry (Bắt Buộc Tuân Thủ)

- **Định danh khách hàng & Cổng tra cứu:** Tra cứu đơn & trả đồ tại quầy chủ yếu bằng `SoDienThoai`; khách vãng lai không cung cấp SĐT lưu `SoDienThoai = NULL` (bắt buộc nhập `HoTen`, `DiemTichLuy = 0`, không tích/đổi điểm) và cấp `MaKhachHang` riêng. Cổng Khách hàng công khai tra cứu đơn bằng token `MaTraCuu` (QR in trên phiếu) hoặc phiên OTP; đại diện B2B xác thực qua `DAIDIENB2B` (anti-IDOR).
- **Cân khối lượng sau giặt & Giá sàn tối thiểu:**
  - Dịch vụ `Là hơi` (`DonViTinh = N'Chiếc'`): nhập `SoLuong >= 1` ngay lúc nhận đồ.
  - Dịch vụ `Áo quần`, `Chăn ga` (`DonViTinh = N'Kg'`): cho phép `SoLuong = 0` khi mới nhận (chờ cân sau giặt); chỉ chuyển `Chờ trả hàng` hoặc `Đã thanh toán` khi mọi dòng có `SoLuong > 0`.
  - Thành tiền dòng `Kg` (khi `SoLuong > 0`) = `MAX(ROUND(SoLuong * DonGiaApDung, 0), MucGiaToiThieuApDung)`; chưa cân bằng `0`.
- **Thanh toán, Điểm thưởng, Khuyến mãi, B2B & 3 Ca làm việc:**
  - Khách lẻ B2C **tuyệt đối không ghi nợ** (`SQL_50122`); thanh toán bằng `Tiền mặt` hoặc `Chuyển khoản` gắn `MaCaLamViec` đang mở. Chương trình ưu đãi B2C gồm **Điểm tích lũy** (`1.000đ = 1 điểm`, đổi bội số `100 điểm = 1.000đ` cho khách có SĐT) và **Mã khuyến mãi** (`KHUYENMAI`).
  - Đối tác B2B có hợp đồng hiệu lực (`HOPDONGB2B`, liên kết đơn qua `DONGIATB2B`) được `Ghi nợ B2B` trong `HanMucCongNo` (`SQL_50332`, Chủ tiệm được phép duyệt vượt hạn mức) và chốt đối soát định kỳ qua `BANGKECONGNOB2B`.
  - 3 ca chuẩn trong bảng `CA`: Sáng (`07:00–12:00`), Chiều (`12:00–17:00`), Tối (`17:00–22:00`). `vw_DoiSoatCaLamViec` tổng hợp tiền mặt theo sổ từ 4 nguồn thu thực trong ca (đơn B2C tiền mặt, phí gia hạn lưu kho, bán Kệ 2hand, thu bảng kê B2B) và không đếm trùng chuyển khoản hay đơn B2B ghi nợ.
- **Giao nhận 2 chiều & COD:** Phí mặc định **20.000đ/lượt** (`Lấy đồ tận nơi` hoặc `Giao trả tận nơi`). Đơn đã thanh toán trước khi giao có `SoTienThuHo = 0` (chống thu 2 lần). Mọi chuyển trạng thái ghi vết vào `LICHSUGIAONHAN`; nhận lượt giao dùng khóa nguyên tử chống 2 Shipper nhận trùng.
- **Sự cố bồi thường:** Tổng mức bồi thường tích lũy của một đơn tối đa bằng **10 lần tổng tiền dịch vụ** (`MucTienBoiThuong <= 10 * TongTienDichVu`).
- **Đồ tồn quá hạn 3 lớp & Kệ 2hand:** Cảnh báo 6 mốc (**10 ngày, 1 tháng, 3 tháng, 5 tháng, 6 tháng, > 1 năm**), phí lưu kho `5.000đ/tuần` sau 30 ngày (`GIAHANLUUKHO`). Đơn `> 365 ngày` chỉ được đưa vào `THANHLYDOTON` khi hết gia hạn **và** có tối thiểu **3 lần liên hệ ở 3 ngày khác nhau** (hoặc khách xác nhận bỏ đồ — khóa cứng `SQL_50281`). Kệ 2hand công khai (`vw_Ke2HandCongKhai`) đảm bảo **Zero PII** (ẩn hoàn toàn thông tin chủ cũ).
- **3 Không gian Frontend (`VITE_APP_TARGET`) & 4 vai trò:**
  - `staff` (`/app/*`): Dùng chung 1 bộ route chuẩn hóa cho `Chủ tiệm` và `Nhân viên tại quầy` với phân quyền 2 cấp (ẩn mục vượt quyền và nút duyệt/cấu hình).
  - `shipper` (`/shipper/*`): Mobile PWA 4 tab (`ShipperTasksPage`, `ShipperCodPage`, `ShipperHistoryPage`, `ShipperProfilePage`) cho `Nhân viên giao hàng`.
  - `customer` (`/`, `/prices`, `/track`, `/book`, `/2hand`, `/account`): Cổng khách hàng B2C (vãng lai & OTP) và Đại diện B2B.

---

## 4. Quy Ước Kỹ Thuật & Môi Trường Máy Trạm

- **SQL Server Instance mặc định:** `.\SQLEXPRESS` (Windows Authentication `-E`, TrustServerCertificate `-C`, Quoted Identifier `-I`).
- **Địa chỉ mô phỏng:** Toàn bộ dữ liệu mẫu, khách hàng, đối tác B2B, nhà cung cấp và kịch bản kiểm thử lấy bối cảnh **Thành phố Huế** (VD: đường Lê Lợi, Hùng Vương, Nguyễn Huệ, Bà Triệu, Đống Đa, Phan Chu Trinh, KTX Trường Bia, An Cựu City, TP. Huế).
- **Chuỗi tiếng Việt trong T-SQL:** Luôn dùng kiểu `NVARCHAR` và tiền tố **`N'...'`** trước mọi hằng chuỗi tiếng Việt. Khi chạy `sqlcmd`, bắt buộc truyền **`-f 65001`** và **`-I`**.
- **Truy vết người thao tác & RLS (`SESSION_CONTEXT`):** Trước khi gọi SP hoặc truy vấn view phân quyền dòng, thiết lập `EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien;` (hoặc khóa ngữ cảnh khách hàng / đại diện B2B tương ứng).

---

## 5. Điều Phối AI Skills & Workspace MCP Cục Bộ

Toàn bộ công cụ kích hoạt riêng cho `EVO_laundry` nằm trong `.agents/`:

### A. Project-Local Skills (`.agents/skills/` — 16 skills)

1. **Nhóm lõi nghiệp vụ & stack EVO Laundry (6 skills):**
   - `sqlserver-schema-and-tsql`: Thiết kế/sửa `.sql`, viết SP/Trigger/View/Function theo lược đồ 29 bảng 100% BCNF và chạy `sqlcmd`.
   - `evo-business-rules`: Quy tắc nghiệp vụ đầy đủ của EVO Laundry (bảng giá, cân sau giặt, điểm & voucher, giao nhận 2 chiều, 3 ca & đối soát két, đồ tồn 3 lớp & 2hand, B2B, P&L & lương động, phân quyền 4 vai trò).
   - `backend-express-mssql`: REST API Node.js + Express + `mssql` (14 cụm routes), Auth JWT/OTP, RBAC `authorize(...)`, `handleControllerError`.
   - `frontend-pos-ui`: Giao diện React 19 + Vite + TailwindCSS v4 cho 3 không gian `staff` (`/app/*`), `shipper` (`/shipper/*`) và `customer` (kèm in K80/QR & bảng kê A4).
   - `evo-realistic-seed-generator`: Sinh/cập nhật dữ liệu mô phỏng thực tế TP. Huế (500 khách hàng, 12 tháng vận hành, bcrypt, phân phối tự nhiên) tương thích 29 bảng.
   - `db-course-demo-and-grading`: Giải thích chuẩn hóa 29 bảng 100% BCNF, kịch bản demo trước giảng viên và Q&A vấn đáp đồ án Hệ CSDL.
2. **Nhóm kỹ thuật, bảo mật, migration & kiểm thử (4 skills):**
   - `vercel-react-best-practices`: Tối ưu hiệu năng, render và kiến trúc component cho React 19 / Vite.
   - `express-api-security`: Bảo mật API Express + `mssql` (JWT/OTP, RBAC, anti-IDOR Shipper/Khách hàng/B2B, rate-limit, Zero-PII, audit).
   - `sqlserver-migrations-and-tuning`: Viết migration T-SQL idempotent, khóa đồng thời (`UPDLOCK, HOLDLOCK`) và tối ưu index trên `.\SQLEXPRESS`.
   - `e2e-testing-patterns`: Thiết kế và kiểm chứng E2E tự động xuyên suốt SQL – API – UI.
3. **Nhóm giao diện, đánh giá & tiêu chuẩn UI code (6 skills):**
   - `ui-ux-pro-max`, `ui-styling`, `web-design-guidelines`, `design-system` (`design-system/evo-laundry/MASTER.md`), `impeccable` (critique/audit/polish/harden), `break-ui` (stress-test worst-case data & UI edge cases).

### B. Workspace MCP Plugin (`.agents/plugins/evo-laundry-mcp/`)

- `evo-laundry-mcp-chrome-devtools` (`stdio` — `npx -y chrome-devtools-mcp@latest`): Kiểm thử giao diện thực, responsive `375px` / `1280px`, console & network.
- `evo-laundry-mcp-context7` (`Streamable HTTP` — `https://mcp.context7.com/mcp`): Tra cứu tài liệu mới nhất cho React 19, Vite, TailwindCSS v4, Express và `mssql`.
