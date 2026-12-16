# AGENTS.md — Ngữ Cảnh & Quy Tắc Phát Triển Dự Án EVO Laundry

Tài liệu này cung cấp ngữ cảnh miền nghiệp vụ và các ràng buộc kỹ thuật bắt buộc cho mọi AI Agent làm việc trong dự án **EVO Laundry** (Đồ án môn Hệ Cơ Sở Dữ Liệu — Quản lý vận hành trực tiếp tại quầy bằng Microsoft SQL Server).

---

## 1. Mục Tiêu Học Thuật & Kiến Trúc T-SQL-First

1. **Bản chất dự án:** Đây là đồ án học phần **Hệ Cơ Sở Dữ Liệu**, không phải một dự án CRUD chỉ dùng ORM thông thường. Điểm đánh giá cốt lõi nằm ở thiết kế chuẩn hóa 3NF, toàn vẹn dữ liệu, Ràng buộc (`CHECK`, `UNIQUE`, `FK`), `FUNCTION`, `VIEW`, `TRIGGER`, `STORED PROCEDURE` (có `TRANSACTION`) và Phân quyền mức CSDL (`ROLE`) trên **SQL Server**.
2. **Nghiêm cấm dùng ORM sinh bảng tự động:** Không sử dụng Prisma Migrate, Sequelize Sync hay TypeORM Synchronize để tạo/sửa bảng. Toàn bộ cấu trúc CSDL nằm duy nhất trong thư mục `database/*.sql`.
3. **Backend mỏng, CSDL thông minh:** Backend (`Node.js + Express + mssql`) chỉ đảm nhiệm xác thực JWT, phân quyền API (RBAC), kiểm tra định dạng dữ liệu đầu vào, thiết lập `sp_set_session_context` và gọi trực tiếp **Stored Procedures (`sp_*`)** hoặc truy vấn **Views (`vw_*`)** bằng tham số hóa (`request.input(...)`).

---

## 2. Lược Đồ Hiện Hành Sau V006 (42 Bảng)

CSDL hiện hành có **42 bảng: 39 bảng sau V005 + `NHOMDICHVU`, `DONGIATB2B`, `CHITIETBANGKEB2B`**. Không áp dụng quy tắc bất biến tên/cột của 15 bảng báo cáo v1. Mọi thay đổi cấu trúc phải có migration T-SQL và cập nhật đối tượng phụ thuộc.

- **Nguồn chuẩn:** `database/01_create_database_and_tables.sql` và V001–V005 là bootstrap lịch sử; `database/migrations/V006__bcnf_normalization.sql` xác lập schema cuối. Khởi tạo mới chạy 01 → V001…V006 → 02…06 → seed. Nâng cấp bỏ qua phiên bản đã ghi trong `LICHSUMIGRATION` trước khi gửi SQL, tránh biên dịch tham chiếu cột đã bị xóa.
- **Đơn vị dịch vụ:** `NHOMDICHVU (NhomDichVu PK, DonViTinh)` chứa phụ thuộc `NhomDichVu → DonViTinh`. `DICHVU` giữ FK `NhomDichVu`, không còn `DonViTinh`; đọc đơn vị qua `vw_DichVu`.
- **Quan hệ B2B:** `DONGIATB2B (MaDonGiat PK/FK, MaHopDong FK)` và `CHITIETBANGKEB2B (MaDonGiat PK/FK, MaBangKe FK)` thay `DONGIATSAY.MaHopDong/MaBangKe`. Đọc mô hình ghép qua `vw_DonGiatSay_Nguon`.
- **Snapshot giá lịch sử:** `CHITIETDONGIAT` lưu cả `DonGiaApDung` và `MucGiaToiThieuApDung`. Đây là điều kiện giao dịch tại thời điểm lập đơn; thay đổi bảng giá không làm đổi tiền đơn cũ. V006 backfill giá sàn từ bảng giá hợp đồng nếu có, nếu không dùng giá dịch vụ.
- **Chỉ tiêu dẫn xuất chỉ đọc qua Views:** Không lưu thêm cột tổng tiền đơn, chênh lệch ca, cảnh báo tồn kho. Các trường đã bỏ ở V006 được cung cấp bởi `vw_TaiKhoanThanhVien` (hạng), `vw_GiaHanLuuKho` (số tuần), `vw_DonBanThanhLy` (doanh thu phụ), `vw_ChiPhiVanHanh` (kỳ kế toán), `vw_BangLuongThang` (thực lĩnh), `vw_BangKeCongNoB2B` (tổng thu/trạng thái/lần thu cuối), `vw_ChamCongCa` (ca làm việc/phút đi trễ). Functions dùng chung công thức phía dưới Views.
- **Snapshot chứng từ:** Tổng chốt bảng kê, thành phần lương, phí lưu kho thỏa thuận và số tiền theo sổ chốt ca vẫn được lưu theo schema; phân biệt với các trường tính lại đã chuyển sang Views.
- **Phân quyền đọc:** Chủ tiệm đọc toàn bộ; quầy đọc view nghiệp vụ, không đọc chi phí/lương hoặc nguồn chấm công mới; shipper giữ quyền trên view giao nhận/chấm công hiện hành, không được đọc chín view nguồn mới.
- **Mô hình vật lý đầy đủ:** [BCNF_SCHEMA.md](docs/BCNF_SCHEMA.md) liệt kê đủ 42 bảng và tất cả cột vật lý. Không khẳng định cả 42 bảng đạt BCNF: `GIAODICHVI` còn phụ thuộc chủ sở hữu có điều kiện khi gắn đơn; snapshot chứng từ cần giải thích theo ngữ nghĩa lịch sử.
- **Giới hạn nâng cấp:** V006 backfill giá sàn từ giá hợp đồng/dịch vụ hiện có, không khôi phục được lịch sử sàn B2B đã mất. Preflight từ chối các dòng dẫn xuất/quan hệ không nhất quán để đối soát trước khi nâng cấp.
- **Đặc tả v2:** Xem `docs/V2_EXPANSION_BLUEPRINT.md` và từ điển schema trong skill SQL. Bảo toàn dữ liệu bằng migration có transaction và đối soát, cập nhật API/SP/View theo schema hiện hành.

---

## 3. Quy Tắc Nghiệp Vụ Đặc Thù EVO Laundry (Bắt Buộc Tuân Thủ)

- **Định danh khách hàng:** Tra cứu đơn & trả đồ chủ yếu bằng `SoDienThoai` (không bắt buộc khách giữ phiếu giấy). Nếu khách vãng lai không cho SĐT, `SoDienThoai` để `NULL` và hệ thống vẫn tự cấp `MaKhachHang`.
- **Cân khối lượng sau giặt & Giá sàn tối thiểu:**
  - Dịch vụ tính theo `Chiếc` (`NhomDichVu = N'Là hơi'`): Ghi nhận số chiếc ngay lúc nhận đồ.
  - Dịch vụ tính theo `Kg` (`Áo quần`, `Chăn ga`): Lúc mới nhận đồ có thể lưu `SoLuong = 0` (chờ cân sau khi giặt xong). Chỉ được chuyển sang `Chờ trả hàng` hoặc `Đã thanh toán` khi mọi dòng chi tiết đều có `SoLuong > 0`.
  - Thành tiền dòng dịch vụ `Kg` (khi `SoLuong > 0`) = `MAX(ROUND(SoLuong * DonGiaApDung, 0), MucGiaToiThieuApDung)`; chưa cân thì bằng 0.
- **Bảo toàn giá lịch sử:** Snapshot đơn giá và giá sàn từ giá hợp đồng B2B hoặc giá dịch vụ vào `CHITIETDONGIAT.DonGiaApDung/MucGiaToiThieuApDung`. Đổi bảng giá không cập nhật hai snapshot của đơn cũ.
- **Thanh toán & Ca làm việc:** B2C không được ghi nợ; B2B được `Ghi nợ B2B` khi có hợp đồng hợp lệ qua `DONGIATB2B`. Thu tiền phải gắn `MaCaLamViec` đang mở; phương thức gồm `Tiền mặt`, `Chuyển khoản`, và `Ví thành viên` theo nghiệp vụ. Cửa hàng có 3 ca: sáng (`07:00–12:00`), chiều (`12:00–17:00`), tối (`17:00–22:00`). `SoTienTheoSo` tổng hợp mọi nguồn thu **tiền mặt** trong ca: đơn giặt, nạp ví, bán gói, phí lưu kho, bán thanh lý, thu bảng kê B2B; không đếm lại thanh toán bằng ví/gói.
- **Giao nhận tận nơi:** Phí mặc định **20.000đ/lượt** (`Lấy đồ tận nơi` hoặc `Giao trả tận nơi`), tách riêng khỏi tiền dịch vụ. Kiểm tra trạng thái thanh toán của đơn trước khi thu hộ COD để tránh thu tiền 2 lần.
- **Sự cố bồi thường:** Mức tiền bồi thường tối đa bằng **10 lần tổng phí dịch vụ** của đơn giặt đó (`MucTienBoiThuong <= 10 * TongTienDichVu`).
- **Cảnh báo đồ tồn quá hạn:** Dựa trên các đơn chưa trả đồ (`ThoiDiemTraDo IS NULL`), phân mốc nhắc khách ở **10 ngày, 1 tháng, 3 tháng, 5 tháng, 6 tháng**, và **quá 1 năm (365 ngày)** chuyển xử lý từ thiện.
- **Phân quyền 3 vai trò (`NHANVIEN.VaiTro`):**
  - `N'Chủ tiệm'`: Toàn quyền, sửa bảng giá, duyệt phiếu nhập vật tư, duyệt sự cố bồi thường, đối soát ca & xem báo cáo tài chính, xem nhật ký thao tác.
  - `N'Nhân viên tại quầy'`: Tiếp nhận & xử lý đơn giặt, cập nhật cân nặng, thu tiền, mở/chốt ca, tạo yêu cầu giao nhận, tạo phiếu nhập kho (chờ duyệt), ghi nhận sử dụng vật tư.
  - `N'Nhân viên giao hàng'`: Chỉ xem thông tin khách (Họ tên, SĐT, Địa chỉ), số tiền cần thu hộ và cập nhật trạng thái các lượt giao nhận được phân công.

---

## 4. Quy Ước Kỹ Thuật & Môi Trường Máy Trạm

- **SQL Server Instance mặc định:** `.\SQLEXPRESS` (Windows Authentication `-E`, TrustServerCertificate `-C`).
- **Địa chỉ mô phỏng:** Mọi dữ liệu mẫu, địa chỉ khách hàng, địa chỉ nhà cung cấp, kịch bản kiểm thử hoặc ví dụ minh họa dính tới địa chỉ trong dự án **bắt buộc lấy ví dụ tại Thành phố Huế** (VD: đường Lê Lợi, Hùng Vương, Nguyễn Huệ, Bà Triệu, Đống Đa, Phan Chu Trinh, KTX Trường Bia, An Cựu City, TP. Huế).
- **Chuỗi tiếng Việt trong T-SQL:** Luôn dùng kiểu `NVARCHAR` và đặt tiền tố **`N'...'`** trước mọi hằng chuỗi tiếng Việt. Khi chạy `sqlcmd`, bắt buộc truyền cờ **`-f 65001`** để đọc/ghi UTF-8 chính xác.
- **Truy vết người thao tác (`NHATKYTHAOTAC`):** Trước khi gọi SP thay đổi dữ liệu từ Backend, truyền `EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien;` để Trigger đọc được `CAST(SESSION_CONTEXT(N'MaNhanVien') AS VARCHAR(20))`.

---

## 5. Điều Phối AI Skills & Workspace MCP Cục Bộ Trong Dự Án

Dự án áp dụng chính sách cô lập công cụ cục bộ (**project-local skills & workspace MCP**) nhằm giữ cấu hình global tối giản. Toàn bộ công cụ đang kích hoạt cho `EVO_laundry` nằm trong `.agents/`:

### A. Project-Local Skills (`.agents/skills/` — 14 skills)

**1. Nhóm lõi nghiệp vụ & stack EVO Laundry (6 skills):**
- `sqlserver-schema-and-tsql`: Thiết kế/sửa file `.sql`, viết SP/Trigger/View/Function hoặc chạy `sqlcmd`.
- `evo-business-rules`: Công thức tính tiền, bảng giá chuẩn `10/07/2025`, trạng thái đơn/ship/ca và quyền hạn vai trò.
- `backend-express-mssql`: REST API Node.js + Express + `mssql`, Auth JWT, RBAC middleware.
- `frontend-pos-ui`: Giao diện React + TailwindCSS cho POS tại quầy, in phiếu dán giỏ, Dashboard Chủ tiệm, Shipper UI.
- `evo-realistic-seed-generator`: Tạo/cập nhật dữ liệu mẫu TP. Huế thực tế (100+ khách hàng, SĐT không liên tiếp, đơn biến thiên tự nhiên).
- `db-course-demo-and-grading`: Kịch bản kiểm thử CSDL, giải thích chuẩn hóa và bộ Q&A bảo vệ.

**2. Nhóm kỹ thuật, bảo mật, migration & kiểm thử (4 skills):**
- `vercel-react-best-practices`: Tối ưu hiệu năng, render và kiến trúc component cho React 19 / Vite.
- `express-api-security`: Bảo mật API Express + `mssql` cho cả POS nội bộ lẫn Cổng Khách hàng/B2B (anti-IDOR, rate-limit, OTP/JWT, idempotency, audit).
- `sqlserver-migrations-and-tuning`: Migration idempotent nâng cấp CSDL đang có dữ liệu an toàn, khóa đồng thời (`UPDLOCK, HOLDLOCK`) và tối ưu index cho POS/B2B/P&L.
- `e2e-testing-patterns`: Thiết kế và kiểm chứng E2E tự động xuyên suốt SQL – API – UI.

**3. Nhóm giao diện & tiêu chuẩn UI code (4 skills):**
- `ui-ux-pro-max`: Hệ thống trí tuệ thiết kế UI/UX, palette, typography và responsive layout.
- `ui-styling`: Thành phần giao diện accessible với TailwindCSS & design system nhất quán.
- `web-design-guidelines`: Rà soát giao diện theo chuẩn Web Interface Guidelines & accessibility.
- `design-system`: Quản trị design tokens và đặc tả component.

### B. Workspace MCP Plugin (`.agents/plugins/evo-laundry-mcp/`)

- `evo-laundry-mcp-chrome-devtools` (`stdio` — `npx -y chrome-devtools-mcp@latest`): Kiểm thử giao diện thực, đo responsive `375px` / `1280px`, rà lỗi console & network trên trình duyệt.
- `evo-laundry-mcp-context7` (`Streamable HTTP` — `https://mcp.context7.com/mcp`): Tra cứu tài liệu phiên bản mới nhất cho React 19, Vite, TailwindCSS v4, Express và `mssql`.
