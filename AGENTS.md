# AGENTS.md — Ngữ Cảnh & Quy Tắc Phát Triển Dự Án EVO Laundry

Tài liệu này cung cấp ngữ cảnh miền nghiệp vụ và các ràng buộc kỹ thuật bắt buộc cho mọi AI Agent làm việc trong dự án **EVO Laundry** (Đồ án môn Hệ Cơ Sở Dữ Liệu — Quản lý vận hành trực tiếp tại quầy bằng Microsoft SQL Server).

---

## 1. Mục Tiêu Học Thuật & Kiến Trúc T-SQL-First

1. **Bản chất dự án:** Đây là đồ án học phần **Hệ Cơ Sở Dữ Liệu**, không phải một dự án CRUD chỉ dùng ORM thông thường. Điểm đánh giá cốt lõi nằm ở thiết kế chuẩn hóa 3NF, toàn vẹn dữ liệu, Ràng buộc (`CHECK`, `UNIQUE`, `FK`), `FUNCTION`, `VIEW`, `TRIGGER`, `STORED PROCEDURE` (có `TRANSACTION`) và Phân quyền mức CSDL (`ROLE`) trên **SQL Server**.
2. **Nghiêm cấm dùng ORM sinh bảng tự động:** Không sử dụng Prisma Migrate, Sequelize Sync hay TypeORM Synchronize để tạo/sửa bảng. Toàn bộ cấu trúc CSDL nằm duy nhất trong thư mục `database/*.sql`.
3. **Backend mỏng, CSDL thông minh:** Backend (`Node.js + Express + mssql`) chỉ đảm nhiệm xác thực JWT, phân quyền API (RBAC), kiểm tra định dạng dữ liệu đầu vào, thiết lập `sp_set_session_context` và gọi trực tiếp **Stored Procedures (`sp_*`)** hoặc truy vấn **Views (`vw_*`)** bằng tham số hóa (`request.input(...)`).

---

## 2. Quy Tắc Bất Biến Về Lược Đồ CSDL (15 Bảng Chuẩn Báo Cáo)

Giữ nguyên **chính xác tên 15 bảng và tên các cột** đã chốt trong Mục IV.4 Báo cáo khảo sát để khớp 100% với tài liệu nộp giảng viên:

1. `KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi, GhiChu)`
2. `DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec)`
3. `DICHVU (MaDichVu, NhomDichVu, TenDichVu, DonViTinh, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung)`
4. `YEUCAUGIAONHAN (MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan, ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan, ThoiDiemCapNhat, GhiChu, MaDonGiat, MaNhanVien)`
5. `SUCOBOITHUONG (MaSuCo, HangMucHuHong, MoTaNguyenNhan, MucTienBoiThuong, ThoiDiemGhiNhan, TrangThaiXuLy, MaDonGiat)`
6. `VATTU (MaVatTu, TenVatTu, DonViTinh, SoLuongTon, MucTonToiThieu)`
7. `NHACUNGCAP (MaNhaCungCap, TenNhaCungCap, SoDienThoai, DiaChi, GhiChu)`
8. `PHIEUNHAPVATTU (MaPhieuNhap, ThoiDiemNhap, TrangThaiDuyet, MaNhaCungCap)`
9. `SUDUNGVATTU (MaLanSuDung, SoLuongXuatDung, ThoiDiemCapNhat, MaVatTu, MaNhanVien)`
10. `NHANVIEN (MaNhanVien, HoTen, SoDienThoai, SoCCCD, TenDangNhap, MatKhau, VaiTro, TrangThaiLamViec)`
11. `NHATKYTHAOTAC (MaNhatKy, ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)`
12. `CA (MaCa, TenCa, GioBatDau, GioKetThuc)`
13. `CALAMVIEC (MaCaLamViec, NgayLamViec, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, MaNhanVien, MaCa)`
14. `CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung)`
15. `CHITIETPHIEUNHAP (MaVatTu, MaPhieuNhap, SoLuongNhap, DonGiaNhap)`

- **Không thêm cột dư thừa vào bảng gốc** đối với các chỉ tiêu dẫn xuất: Tổng tiền dịch vụ, Tổng phí giao nhận, Tổng thanh toán của đơn giặt, Khoản chênh lệch tiền mặt chốt ca (`SoTienThucNhan - SoTienTheoSo`), và Trạng thái cảnh báo tồn kho thấp bắt buộc phải tính qua **Function / View**.
- **Ngoài phạm vi lưu trữ:** Danh mục máy giặt/máy sấy/máy hấp và nhật ký chạy máy đã được xác định nằm ngoài phạm vi lưu trữ của CSDL theo khảo sát thực tế — không tự ý tạo thêm bảng máy móc trừ khi người dùng yêu cầu rõ.

---

## 3. Quy Tắc Nghiệp Vụ Đặc Thù EVO Laundry (Bắt Buộc Tuân Thủ)

- **Định danh khách hàng:** Tra cứu đơn & trả đồ chủ yếu bằng `SoDienThoai` (không bắt buộc khách giữ phiếu giấy). Nếu khách vãng lai không cho SĐT, `SoDienThoai` để `NULL` và hệ thống vẫn tự cấp `MaKhachHang`.
- **Cân khối lượng sau giặt & Giá sàn tối thiểu:**
  - Dịch vụ tính theo `Chiếc` (`NhomDichVu = N'Là hơi'`): Ghi nhận số chiếc ngay lúc nhận đồ.
  - Dịch vụ tính theo `Kg` (`Áo quần`, `Chăn ga`): Lúc mới nhận đồ có thể lưu `SoLuong = 0` (chờ cân sau khi giặt xong). Chỉ được chuyển sang `Chờ trả hàng` hoặc `Đã thanh toán` khi mọi dòng chi tiết đều có `SoLuong > 0`.
  - Thành tiền dòng dịch vụ `Kg` (khi `SoLuong > 0`) = `MAX(SoLuong * DonGiaApDung, MucGiaToiThieu)`.
- **Bảo toàn đơn giá lịch sử:** Khi lập đơn, sao chép `DICHVU.DonGiaNiemYet` vào `CHITIETDONGIAT.DonGiaApDung`. Khi Chủ tiệm đổi bảng giá, tuyệt đối không cập nhật ngược lại `DonGiaApDung` của các đơn cũ.
- **Thanh toán & Ca làm việc:** Không cho khách ghi nợ (`Chưa thanh toán` hoặc `Đã thanh toán`). Khi thanh toán (`Tiền mặt` hoặc `Chuyển khoản`), bắt buộc gắn `MaCaLamViec` đang mở. Cửa hàng có 3 ca cố định: Ca sáng (`07:00–12:00`), Ca chiều (`12:00–17:00`), Ca tối (`17:00–22:00`). `SoTienTheoSo` khi chốt ca chỉ cộng các đơn thanh toán bằng **`Tiền mặt`** trong ca đó.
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

## 5. Điều Phối AI Skills Trong Dự Án

Trước khi thực hiện tác vụ chuyên sâu, hãy đọc file `SKILL.md` tương ứng trong `.agents/skills/`:

- Thiết kế/sửa file `.sql`, viết SP/Trigger/View/Function hoặc chạy `sqlcmd`: đọc `.agents/skills/sqlserver-schema-and-tsql/SKILL.md`.
- Kiểm tra công thức tính tiền, bảng giá chuẩn `10/07/2025`, trạng thái đơn/ship/ca hoặc quyền hạn vai trò: đọc `.agents/skills/evo-business-rules/SKILL.md`.
- Viết API Node.js + Express + `mssql`, Auth JWT, RBAC middleware: đọc `.agents/skills/backend-express-mssql/SKILL.md`.
- Xây dựng giao diện React + TailwindCSS (POS tại quầy, in phiếu dán giỏ, Dashboard, Shipper UI): đọc `.agents/skills/frontend-pos-ui/SKILL.md`.
- Tạo mới hoặc cập nhật dữ liệu mẫu hàng ngày/hàng tháng (~100+ khách hàng TP. Huế, SĐT ngẫu nhiên không liên tiếp, đơn biến thiên tự nhiên): đọc `.agents/skills/evo-realistic-seed-generator/SKILL.md`.
- Chuẩn bị kịch bản kiểm thử CSDL, câu hỏi vấn đáp hoặc slide/demo bảo vệ đồ án: đọc `.agents/skills/db-course-demo-and-grading/SKILL.md`.
