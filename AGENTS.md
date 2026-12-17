# AGENTS.md — Ngữ Cảnh & Quy Tắc Phát Triển Dự Án EVO Laundry

Tài liệu này cung cấp ngữ cảnh miền nghiệp vụ và các ràng buộc kỹ thuật bắt buộc cho mọi AI Agent làm việc trong dự án **EVO Laundry** (Đồ án môn Hệ Cơ Sở Dữ Liệu — Quản lý vận hành tiệm giặt sấy tại TP. Huế bằng Microsoft SQL Server).

---

## 1. Mục Tiêu Học Thuật & Kiến Trúc T-SQL-First

1. **Bản chất dự án:** Đây là đồ án học phần **Hệ Cơ Sở Dữ Liệu**, không phải ứng dụng CRUD dùng ORM. Trọng tâm đánh giá nằm ở thiết kế chuẩn hóa **3NF/BCNF** (giải thích minh bạch giới hạn chuẩn hóa ở `docs/BCNF_SCHEMA.md`), toàn vẹn dữ liệu, ràng buộc (`CHECK`, `UNIQUE`, `FK`), `FUNCTION`, `VIEW`, `TRIGGER`, `STORED PROCEDURE` (có `TRANSACTION` & khóa đồng thời `UPDLOCK, HOLDLOCK`) và phân quyền mức CSDL (`ROLE`) trên **SQL Server**.
2. **Nghiêm cấm dùng ORM sinh bảng tự động:** Không dùng Prisma Migrate, Sequelize Sync hay TypeORM Synchronize. Toàn bộ cấu trúc CSDL nằm duy nhất trong thư mục `database/`.
3. **Backend mỏng, CSDL thông minh:** Backend (`Node.js + Express + mssql`) chỉ đảm nhiệm xác thực JWT/OTP, phân quyền API (`authorize(...)`), rate-limit, kiểm tra đầu vào, thiết lập `sp_set_session_context` và gọi **Stored Procedures (`sp_*`)** hoặc truy vấn **Views (`vw_*`)** bằng tham số hóa (`request.input(...)`).

---

## 2. Lược Đồ Hiện Hành Sau V006 (42 Bảng)

CSDL hiện hành có **42 bảng: 39 bảng sau V005 + `NHOMDICHVU`, `DONGIATB2B`, `CHITIETBANGKEB2B`**. Không áp dụng quy tắc đóng băng 15 bảng báo cáo v1; mọi thay đổi cấu trúc phải đi qua migration T-SQL có transaction và cập nhật đối tượng phụ thuộc.

- **Nguồn chuẩn & Thứ tự chạy:** `database/01_create_database_and_tables.sql` và `V001`–`V005` là bootstrap lịch sử; `database/migrations/V006__bcnf_normalization.sql` xác lập schema cuối. Khởi tạo mới chạy `01 → V001…V006 → 02…06 → 07_seed_data.sql`. Nâng cấp (`-Migrate`) bắt buộc bỏ qua phiên bản đã ghi trong `LICHSUMIGRATION` trước khi gửi SQL để tránh biên dịch tham chiếu cột đã xóa.
- **Đơn vị dịch vụ & Quan hệ B2B:** `NHOMDICHVU (NhomDichVu PK, DonViTinh)` chứa phụ thuộc `NhomDichVu → DonViTinh`; `DICHVU` không còn `DonViTinh` (đọc qua `vw_DichVu`). `DONGIATB2B` và `CHITIETBANGKEB2B` thay `DONGIATSAY.MaHopDong/MaBangKe` (đọc mô hình ghép qua `vw_DonGiatSay_Nguon`).
- **Snapshot giá lịch sử & chứng từ:** `CHITIETDONGIAT` lưu cả `DonGiaApDung` và `MucGiaToiThieuApDung` (V006 backfill giá sàn từ hợp đồng/dịch vụ hiện có, không phục hồi được sàn B2B lịch sử đã mất); sửa bảng giá không đổi tiền đơn cũ. Tổng chốt bảng kê, thành phần lương, phí lưu kho thỏa thuận và `SoTienTheoSo` chốt ca vẫn lưu theo ngữ nghĩa chứng từ lịch sử.
- **Chỉ tiêu dẫn xuất chỉ đọc qua Views:** Không lưu cột dẫn xuất trên bảng nguồn. Các trường đã bỏ ở V006 đọc qua `vw_TaiKhoanThanhVien` (hạng), `vw_GiaHanLuuKho` (số tuần), `vw_DonBanThanhLy` (doanh thu phụ), `vw_ChiPhiVanHanh` (kỳ kế toán), `vw_BangLuongThang` (thực lĩnh), `vw_BangKeCongNoB2B` (tổng thu/trạng thái/lần thu cuối), `vw_ChamCongCa` (ca/phút đi trễ); Functions dùng chung công thức phía dưới Views.
- **Phân quyền đọc V006 & Tài liệu tham chiếu:** Chủ tiệm đọc toàn bộ; quầy đọc view nghiệp vụ, không đọc chi phí/lương/P&L hoặc nguồn chấm công mới; shipper giữ quyền trên view giao nhận/chấm công hiện hành, không đọc 9 view nguồn mới. Danh sách đủ 42 bảng, giới hạn BCNF (`GIAODICHVI`, snapshot chứng từ) và đặc tả v2 xem tại `docs/BCNF_SCHEMA.md`, `docs/V2_EXPANSION_BLUEPRINT.md` và skill `sqlserver-schema-and-tsql`.

---

## 3. Quy Tắc Nghiệp Vụ Đặc Thù EVO Laundry (Bắt Buộc Tuân Thủ)

- **Định danh khách hàng & Cổng tra cứu:** Tra cứu đơn & trả đồ tại quầy chủ yếu bằng `SoDienThoai`; khách vãng lai không cho SĐT thì `SoDienThoai` để `NULL` và hệ thống tự cấp `MaKhachHang`. Cổng Khách hàng công khai (`/portal`) chỉ tra cứu đơn qua token không đoán được `MaTraCuu` (QR in trên phiếu) hoặc phiên OTP, không lộ PII từ mã đơn tuần tự.
- **Cân khối lượng sau giặt & Giá sàn tối thiểu:**
  - Dịch vụ tính theo `Chiếc` (`NhomDichVu = N'Là hơi'`): Ghi nhận số chiếc ngay lúc nhận đồ (`SoLuong >= 1`).
  - Dịch vụ tính theo `Kg` (`Áo quần`, `Chăn ga`): Lúc mới nhận có thể lưu `SoLuong = 0` (chờ cân sau giặt). Chỉ được chuyển sang `Chờ trả hàng` hoặc `Đã thanh toán` khi mọi dòng đều có `SoLuong > 0`.
  - Thành tiền dòng `Kg` (khi `SoLuong > 0`) = `MAX(ROUND(SoLuong * DonGiaApDung, 0), MucGiaToiThieuApDung)`; chưa cân thì bằng `0`.
- **Thanh toán, Thành viên, B2B & Ca làm việc:**
  - Khách lẻ B2C **tuyệt đối không ghi nợ** (`SQL_50122`); đối tác B2B có hợp đồng hiệu lực qua `DONGIATB2B` được `Ghi nợ B2B` trong hạn mức `HanMucCongNo` (`SQL_50332`, Chủ tiệm được duyệt vượt hạn mức) và chốt đối soát định kỳ qua `BANGKECONGNOB2B`.
  - Thu tiền phải gắn `MaCaLamViec` đang mở; phương thức gồm `Tiền mặt`, `Chuyển khoản`, và `Ví thành viên` (kèm tích điểm, gói giặt tháng Kg và mã khuyến mãi).
  - Cửa hàng có 3 ca: sáng (`07:00–12:00`), chiều (`12:00–17:00`), tối (`17:00–22:00`). `SoTienTheoSo` tổng hợp mọi nguồn thu **tiền mặt** trong ca: đơn giặt B2C, nạp ví, bán gói tháng, phí lưu kho, bán Kệ 2hand, thu bảng kê B2B; **không đếm lại** thanh toán bằng ví/gói hay đơn B2B khi đã thu qua bảng kê.
- **Giao nhận tận nơi:** Phí mặc định **20.000đ/lượt** (`Lấy đồ tận nơi` hoặc `Giao trả tận nơi`), tách riêng khỏi tiền dịch vụ. Kiểm tra trạng thái thanh toán của đơn trước khi thu hộ COD để tránh thu tiền 2 lần.
- **Sự cố bồi thường:** Mức bồi thường tích lũy tối đa bằng **10 lần tổng phí dịch vụ** của đơn (`MucTienBoiThuong <= 10 * TongTienDichVu`).
- **Đồ tồn quá hạn 3 lớp bảo vệ:** Đơn chưa trả (`ThoiDiemTraDo IS NULL`, chưa hủy) cảnh báo ở mốc **10 ngày, 1 tháng, 3 tháng, 5 tháng, 6 tháng, >1 năm (365 ngày)**; tính phí lưu kho lũy tiến sau 30 ngày (`GIAHANLUUKHO`). Đơn quá 365 ngày **chỉ được đưa vào đợt xử lý** (`Bán thanh lý 2hand`, `Bán tái chế vải`, `Từ thiện`, `Tiêu hủy`) khi hết hạn gia hạn **và** có tối thiểu **3 lần liên hệ ở 3 ngày khác nhau** (`LICHSULIENHEQUAHAN`, hoặc khách xác nhận bỏ đồ — khóa cứng `SQL_50281`).
- **Phân quyền 3 vai trò (`NHANVIEN.VaiTro`):**
  - `N'Chủ tiệm'`: Toàn quyền quản trị — sửa bảng giá, duyệt phiếu nhập vật tư, duyệt sự cố bồi thường, duyệt đợt xử lý đồ tồn, tạo gói tháng/voucher, tạo/cấu hình/chốt bảng kê B2B, đối soát ca, quản lý chi phí vận hành/P&L, cấu hình & duyệt bảng lương, xem nhật ký thao tác.
  - `N'Nhân viên tại quầy'`: Tiếp nhận & xử lý đơn giặt, cân nặng, thu tiền, mở/chốt ca, tạo giao nhận & quy COD, lập phiếu nhập (chờ duyệt) & xuất vật tư, ghi nhận liên hệ/gia hạn lưu kho & bán Kệ 2hand, nạp ví/bán gói/áp voucher/xác nhận đặt lịch online, lập đơn lô & thu tiền bảng kê B2B, chấm công 3 ca & xem phiếu lương đã duyệt của mình.
  - `N'Nhân viên giao hàng'`: Chỉ xem thông tin giao nhận được phân công (Họ tên, SĐT, Địa chỉ, COD), cập nhật trạng thái giao nhận, chấm công 3 ca và xem phiếu lương đã duyệt của chính mình.

---

## 4. Quy Ước Kỹ Thuật & Môi Trường Máy Trạm

- **SQL Server Instance mặc định:** `.\SQLEXPRESS` (Windows Authentication `-E`, TrustServerCertificate `-C`).
- **Địa chỉ mô phỏng:** Mọi dữ liệu mẫu, địa chỉ khách hàng, đối tác B2B, nhà cung cấp và kịch bản kiểm thử **bắt buộc lấy bối cảnh Thành phố Huế** (VD: đường Lê Lợi, Hùng Vương, Nguyễn Huệ, Bà Triệu, Đống Đa, Phan Chu Trinh, KTX Trường Bia, An Cựu City, TP. Huế).
- **Chuỗi tiếng Việt trong T-SQL:** Luôn dùng kiểu `NVARCHAR` và đặt tiền tố **`N'...'`** trước mọi hằng chuỗi tiếng Việt. Khi chạy `sqlcmd`, bắt buộc truyền cờ **`-f 65001`** để đọc/ghi UTF-8 chính xác.
- **Truy vết người thao tác (`NHATKYTHAOTAC`):** Trước khi gọi SP thay đổi dữ liệu từ Backend, truyền `EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien;` để Trigger đọc được `CAST(SESSION_CONTEXT(N'MaNhanVien') AS VARCHAR(20))`.

---

## 5. Điều Phối AI Skills & Workspace MCP Cục Bộ Trong Dự Án

Dự án áp dụng chính sách cô lập công cụ cục bộ (**project-local skills & workspace MCP**) nhằm giữ cấu hình global tối giản. Toàn bộ công cụ đang kích hoạt cho `EVO_laundry` nằm trong `.agents/`:

### A. Project-Local Skills (`.agents/skills/` — 14 skills)

**1. Nhóm lõi nghiệp vụ & stack EVO Laundry (6 skills):**
- `sqlserver-schema-and-tsql`: Thiết kế/sửa file `.sql`, viết SP/Trigger/View/Function theo schema 42 bảng V006 và chạy `sqlcmd`.
- `evo-business-rules`: Quy tắc nghiệp vụ đầy đủ v1 + v2 + V006 (bảng giá `10/07/2025`, cân sau giặt, ca làm việc, đồ tồn 3 lớp, Loyalty/Portal, B2B, P&L/Lương và phân quyền 3 vai trò).
- `backend-express-mssql`: REST API Node.js + Express + `mssql` (14 cụm routes), Auth JWT/OTP, RBAC `authorize(...)`, `handleControllerError`.
- `frontend-pos-ui`: Giao diện React 19 + Vite + TailwindCSS v4 cho POS, Chủ tiệm, Shipper và Cổng Khách hàng `/portal` (kèm in K80/QR & A4 đối soát).
- `evo-realistic-seed-generator`: Sinh/cập nhật dữ liệu mẫu TP. Huế tương thích V006 (120+ khách hàng, bcrypt, đơn biến thiên tự nhiên).
- `db-course-demo-and-grading`: Giải thích chuẩn hóa 42 bảng V006, kịch bản demo v1/v2/BCNF và Q&A bảo vệ đồ án.

**2. Nhóm kỹ thuật, bảo mật, migration & kiểm thử (4 skills):**
- `vercel-react-best-practices`: Tối ưu hiệu năng, render và kiến trúc component cho React 19 / Vite.
- `express-api-security`: Bảo mật API Express + `mssql` cho POS nội bộ, Cổng Khách hàng/OTP, Ví/Gói và B2B (anti-IDOR, rate-limit, idempotency, audit).
- `sqlserver-migrations-and-tuning`: Migration idempotent (`V001`–`V006`, bỏ qua phiên bản đã chạy), khóa đồng thời (`UPDLOCK, HOLDLOCK`) và tối ưu index.
- `e2e-testing-patterns`: Thiết kế và kiểm chứng E2E tự động xuyên suốt SQL – API – UI.

**3. Nhóm giao diện & tiêu chuẩn UI code (4 skills):**
- `ui-ux-pro-max`: Hệ thống trí tuệ thiết kế UI/UX, palette, typography và responsive layout.
- `ui-styling`: Thành phần giao diện accessible với TailwindCSS & design system nhất quán.
- `web-design-guidelines`: Rà soát giao diện theo chuẩn Web Interface Guidelines & accessibility.
- `design-system`: Quản trị design tokens (`design-system/evo-laundry/MASTER.md`) và đặc tả component.

### B. Workspace MCP Plugin (`.agents/plugins/evo-laundry-mcp/`)

- `evo-laundry-mcp-chrome-devtools` (`stdio` — `npx -y chrome-devtools-mcp@latest`): Kiểm thử giao diện thực, đo responsive `375px` / `1280px`, rà lỗi console & network trên trình duyệt.
- `evo-laundry-mcp-context7` (`Streamable HTTP` — `https://mcp.context7.com/mcp`): Tra cứu tài liệu phiên bản mới nhất cho React 19, Vite, TailwindCSS v4, Express và `mssql`.
