# BÁO CÁO ĐẶC TẢ & PHÂN TÍCH HỆ CƠ SỞ DỮ LIỆU EVO LAUNDRY
## Phiên bản 29 Bảng — Chuẩn hóa 100% BCNF trên Microsoft SQL Server

- **Trường:** [Điền tên Trường Đại học / Học viện]
- **Khoa / Bộ môn:** [Điền tên Khoa / Bộ môn]
- **Học phần:** Hệ Cơ Sở Dữ Liệu
- **Giảng viên hướng dẫn:** [Điền học hàm, học vị & họ tên GVHD]
- **Sinh viên thực hiện:** [Điền họ tên sinh viên & MSSV]
- **Quy mô đối tượng CSDL:** 29 Bảng · 255 Cột · 42 Khóa ngoại · 73 CHECK · 8 UNIQUE · 8 Filtered Index (30 Non-PK Index) · 7 Functions · 21 Views · 15 Triggers · 59 Stored Procedures · 3 Database Roles · 121 Mã lỗi `50xxx`

---

## Chương 1: Cơ sở lý luận, bối cảnh và kiến trúc hệ thống EVO Laundry

### 1.1 Bối cảnh vận hành tiệm giặt sấy tại TP. Huế

EVO Laundry là đồ án xây dựng hệ thống quản lý vận hành cho một tiệm giặt sấy quy mô vừa tại TP. Huế, phục vụ đồng thời khách lẻ (B2C), khách vãng lai và các đối tác doanh nghiệp (B2B) như khách sạn, homestay, spa, nhà hàng. Đặc thù địa bàn TP. Huế thể hiện rõ trong dữ liệu mô phỏng của dự án: mạng lưới khách hàng tập trung quanh các khu dân cư và ký túc xá sinh viên như KTX Trường Bia, KTX Đống Đa, khu An Cựu City, Vĩ Dạ, Phú Hội, Xuân Phú, cùng các tuyến đường Lê Lợi, Hùng Vương, Nguyễn Huệ, Bà Triệu, Phan Chu Trinh. Đây là khu vực có nhu cầu giặt sấy theo mùa, nhu cầu gửi đồ dài ngày của sinh viên và người đi công tác, đồng thời có nhiều cơ sở lưu trú nhỏ cần thuê ngoài giặt chăn ga với khối lượng lớn và thanh toán theo kỳ.

Mô hình vận hành của tiệm gồm ba khung ca cố định trong ngày: Ca Sáng từ 07:00 đến 12:00, Ca Chiều từ 12:00 đến 17:00 và Ca Tối từ 17:00 đến 22:00. Mỗi ca có nhân viên trực quầy giữ két tiền mặt, nhân viên giao hàng thực hiện các lượt lấy đồ và trả đồ tận nơi, còn Chủ tiệm chịu trách nhiệm cấu hình giá, duyệt phiếu nhập vật tư, chốt công nợ B2B, xử lý đồ tồn quá hạn và chi trả lương. Dữ liệu mẫu hiện hành mô phỏng 500 khách hàng, gồm 490 khách B2C (trong đó có khách vãng lai không cung cấp số điện thoại) và 10 khách doanh nghiệp B2B, trải dài qua 12 tháng vận hành năm 2026. Bảng giá chuẩn gồm 3 nhóm dịch vụ và 14 dịch vụ đang áp dụng từ ngày 10/07/2025.

Các nghiệp vụ phát sinh tại tiệm tạo ra nhiều ràng buộc liên bảng và bài toán nhất quán dữ liệu khó xử lý bằng thao tác thủ công:

- Khối lượng dịch vụ tính theo `Kg` (áo quần, chăn ga) chỉ có thể cân chính xác sau khi giặt, nên lúc tiếp nhận phải cho phép `SoLuong = 0` để chờ cân; trong khi dịch vụ `Là hơi` tính theo `Chiếc` bắt buộc nhập số nguyên dương ngay khi nhận đồ. Đơn chỉ được chuyển sang `Chờ trả hàng` hoặc thanh toán khi mọi dòng đã có khối lượng dương, và mỗi dòng `Kg` phải chịu mức giá sàn tối thiểu.
- Khách lẻ B2C tuyệt đối không được ghi nợ; mọi đơn B2C phải thanh toán bằng tiền mặt hoặc chuyển khoản và gắn với ca làm việc đang mở. Trong khi đó, đối tác B2B có hợp đồng đang hiệu lực được ghi nợ trong hạn mức công nợ và chốt đối soát định kỳ bằng bảng kê công nợ.
- Giá bán, mức giá sàn, tỷ lệ chiết khấu B2B và giá trị khuyến mãi thay đổi theo thời gian, nhưng hóa đơn và bảng kê đã phát sinh phải giữ nguyên giá trị lịch sử để bảo đảm khả năng đối soát và không làm sai lệch báo cáo tài chính.
- Tiền mặt trong két của mỗi ca đến từ nhiều nguồn: đơn B2C thanh toán tiền mặt, phí gia hạn lưu kho, tiền bán đồ thanh lý trên Kệ 2hand và tiền thu bảng kê B2B. Việc đối soát phải tránh đếm trùng các khoản chuyển khoản hoặc đơn ghi nợ, đồng thời tách biệt ca có giữ két với ca chỉ chấm công không giữ két.
- Đồ tồn quá hạn được phân thành nhiều mốc cảnh báo từ 10 ngày đến hơn 1 năm. Việc thanh lý đồ quá 365 ngày chỉ hợp lệ khi hết hạn gia hạn và đã có tối thiểu 3 lần liên hệ ở 3 ngày khác nhau hoặc khách xác nhận bỏ đồ; khu vực Kệ 2hand công khai phải ẩn hoàn toàn thông tin cá nhân của chủ đồ cũ.

Thực tiễn vận hành này đòi hỏi một lược đồ cơ sở dữ liệu chuẩn hóa chặt chẽ, đồng thời một lớp xử lý nghiệp vụ tập trung ở hệ quản trị cơ sở dữ liệu để bảo đảm mọi thao tác ghi đều tuân thủ quy tắc toàn vẹn, phân quyền theo vai trò và chống tranh chấp đồng thời.

### 1.2 Kiến trúc T-SQL-First và nguyên tắc thiết kế cơ sở dữ liệu

Dự án EVO Laundry được thiết kế theo kiến trúc **T-SQL-First** trên Microsoft SQL Server, với cơ sở dữ liệu `EVO_Laundry` là trung tâm của hệ thống. Toàn bộ cấu trúc lược đồ, ràng buộc toàn vẹn, logic tính toán, quy tắc chuyển trạng thái, kiểm soát đồng thời và phân quyền mức cơ sở dữ liệu đều được định nghĩa bằng T-SQL trong thư mục `database/`. Backend viết bằng Node.js, Express và gói `mssql` chỉ đóng vai trò mỏng: xác thực JWT/OTP, kiểm tra dữ liệu đầu vào, thiết lập `SESSION_CONTEXT`, gọi stored procedure hoặc đọc view, rồi trả kết quả về giao diện. Nguyên tắc này khác với cách tiếp cận dùng ORM tự động sinh bảng hoặc đặt toàn bộ logic nghiệp vụ trong tầng ứng dụng.

Quy trình khởi tạo cơ sở dữ liệu tuân thủ thứ tự cố định thông qua `database/setup_db.ps1`: `01_create_database_and_tables.sql` tạo cơ sở dữ liệu, bảng, khóa, ràng buộc và index; `02_functions.sql` định nghĩa các hàm tính toán; `03_views.sql` tạo các view tổng hợp và báo cáo; `04_triggers.sql` cài đặt các trigger bảo vệ toàn vẹn; `05_stored_procedures.sql` chứa các thủ tục xử lý nghiệp vụ; `06_security_roles.sql` tạo database role và phân quyền; cuối cùng `07_seed_data.sql` nạp dữ liệu mẫu. Khi cập nhật đối tượng T-SQL mà không muốn mất dữ liệu hiện có, quy trình hỗ trợ chế độ `-ApplyObjectsOnly`.

Các nguyên tắc kiến trúc chính gồm:

- **Ghi qua stored procedure:** mọi thao tác làm thay đổi dữ liệu nghiệp vụ đều đi qua thủ tục `sp_*` có transaction, kiểm tra điều kiện tiên quyết và khóa đồng thời cần thiết như `UPDLOCK`, `HOLDLOCK`. Stored procedure trả lỗi bằng mã `50xxx` và thông điệp tiếng Việt rõ ràng để backend ánh xạ thành phản hồi HTTP phù hợp.
- **Đọc qua view:** các chỉ tiêu tổng hợp như thành tiền đơn, công nợ B2B, đối soát ca, chấm công, bảng lương tháng, lãi lỗ và Kệ 2hand công khai được tính qua system function hoặc view `vw_*`, hạn chế lưu trữ cột dẫn xuất trên bảng nguồn.
- **Toàn vẹn dữ liệu nhiều tầng:** ràng buộc khóa chính, khóa ngoại, `UNIQUE`, `CHECK`, filtered unique index, trigger và kiểm tra trong stored procedure phối hợp bảo vệ dữ liệu. Các cột tiếng Việt dùng kiểu `NVARCHAR`; khi chạy `sqlcmd` phải truyền `-f 65001` và `-I`.
- **Phân quyền Least Privilege:** ba database role nội bộ giới hạn quyền đọc bảng và quyền gọi thủ tục theo từng nhóm công việc. Các thao tác nhạy cảm như duyệt vượt hạn mức công nợ, thanh lý đồ quá hạn, chốt bảng kê hoặc chi trả lương chỉ Chủ tiệm được thực hiện.
- **Truy vết và cô lập dữ liệu dòng:** trước khi gọi thủ tục hoặc đọc view có lọc theo người thao tác, hệ thống thiết lập `sys.sp_set_session_context` với các khóa như `MaNhanVien`, `MaKhachHang`, `MaDaiDienB2B` hoặc `SoDienThoai`. View và thủ tục sử dụng các giá trị này để giới hạn phạm vi dữ liệu mà nhân viên, shipper hoặc khách hàng được phép nhìn thấy.
- **Chống ghi trùng và xử lý đồng thời:** các khóa và index có điều kiện như `UX_CALAMVIEC_ChiMotCaDangMo`, `UX_DONGIATSAY_MaIdempotency`, `UX_DONGIATSAY_MaTraCuu` giúp bảo đảm toàn cửa hàng chỉ có tối đa một ca két đang mở, đồng thời chống tạo trùng đơn theo mã idempotency hoặc mã tra cứu.

Nhờ kiến trúc trên, cùng một quy tắc nghiệp vụ chỉ được cài đặt ở một nơi có thẩm quyền, backend không thể vô tình bỏ qua ràng buộc, còn việc kiểm thử có thể thực hiện trực tiếp bằng T-SQL trước khi kiểm thử tích hợp API và giao diện.

### 1.3 Bốn vai trò người dùng, ba không gian giao diện và phân quyền

Hệ thống phục vụ bốn nhóm vai trò nghiệp vụ: Chủ tiệm, Nhân viên tại quầy, Nhân viên giao hàng và Khách hàng (bao gồm khách B2C và đại diện đối tác B2B). Ở tầng cơ sở dữ liệu, ba vai trò nội bộ tương ứng với ba database role: `Role_ChuTiem`, `Role_NhanVienQuay` và `Role_NhanVienGiaoHang`. Khách hàng không phải là database role nội bộ mà truy cập qua Cổng Khách hàng công khai, được xác thực bằng mã tra cứu `MaTraCuu`, phiên OTP hoặc thông tin đại diện B2B đã đăng ký.

| Vai trò nghiệp vụ | Không gian giao diện | Database role / cơ chế | Phạm vi chính |
| --- | --- | --- | --- |
| Chủ tiệm | `/app/*` (dùng chung giao diện vận hành) | `Role_ChuTiem` | Toàn quyền đọc/ghi theo mô hình ghi qua `sp_*`, đọc qua `vw_*`; cấu hình giá, duyệt vật tư, chốt công nợ B2B, thanh lý đồ quá hạn, chi trả lương và xem báo cáo lãi lỗ |
| Nhân viên tại quầy | `/app/*` (ẩn các mục vượt quyền) | `Role_NhanVienQuay` | Tiếp nhận đơn, cập nhật khối lượng sau giặt, áp khuyến mãi, thu tiền B2C, mở/chốt ca, chấm công, gia hạn lưu kho và bán Kệ 2hand theo quyền được cấp |
| Nhân viên giao hàng | `/shipper/*` (PWA di động 4 tab) | `Role_NhanVienGiaoHang` | Xem lượt giao được phân công, nhận lượt bằng khóa nguyên tử, cập nhật trạng thái giao nhận và thu hộ COD vào ca đang mở |
| Khách hàng B2C và đại diện B2B | `/`, `/prices`, `/track`, `/book`, `/2hand`, `/account` | Cổng Khách hàng, token `MaTraCuu` / OTP / `DAIDIENB2B` | Xem bảng giá, tra cứu tiến trình đơn, đặt lịch online, xem Kệ 2hand không có dữ liệu cá nhân và tra cứu thông tin đại diện B2B trong phạm vi hợp đồng |

Không gian `staff` (`/app/*`) dùng chung một bộ route chuẩn hóa cho Chủ tiệm và Nhân viên tại quầy, nhưng phân quyền hai cấp: backend kiểm tra vai trò và quyền thao tác, còn giao diện ẩn các mục cấu hình, duyệt hoặc báo cáo tài chính đối với nhân viên quầy. Không gian `shipper` (`/shipper/*`) là ứng dụng mobile PWA với bốn tab chính: `ShipperTasksPage` (nhiệm vụ giao nhận), `ShipperCodPage` (thu hộ COD), `ShipperHistoryPage` (lịch sử) và `ShipperProfilePage` (tài khoản). Không gian `customer` gồm các trang công khai dành cho khách B2C và đại diện B2B; dữ liệu nhạy cảm được giới hạn theo phiên xác thực và mã tham chiếu của từng đơn.

Về phân quyền cơ sở dữ liệu, `Role_ChuTiem` được cấp quyền đọc, thêm, sửa, xóa và thực thi trên lược đồ để phục vụ quản trị toàn bộ hệ thống. `Role_NhanVienQuay` được cấp quyền thực thi 29 stored procedure phù hợp nghiệp vụ quầy, đồng thời bị từ chối 22 thủ tục quản trị; role này được đọc 23 bảng và bị từ chối 35 bảng, được đọc 18 view và bị từ chối 3 view. `Role_NhanVienGiaoHang` chỉ được thực thi 4 thủ tục phục vụ nhận việc, giao nhận và thu COD, bị từ chối 8 thủ tục khác; role này bị từ chối 80 quyền thao tác bảng (20 bảng nhân 4 thao tác) và chỉ được đọc 5 view liên quan, bị từ chối 10 view còn lại. Ngoài ra, các view có lọc theo `SESSION_CONTEXT` bảo đảm shipper chỉ thấy lượt giao của chính mình, nhân viên quầy chỉ thấy dữ liệu trong ca hoặc phạm vi được phân công, còn khách hàng chỉ thấy đơn thuộc mã tra cứu hoặc mã đại diện hợp lệ.

### 1.4 Thống kê tổng quan lược đồ cơ sở dữ liệu 29 bảng

Lược đồ hiện hành của `EVO_Laundry` gồm **29 bảng, 255 cột, 42 khóa ngoại, 73 ràng buộc `CHECK`, 8 ràng buộc `UNIQUE`, 8 filtered unique index** (tổng cộng 30 index phi khóa chính), **7 hàm hệ thống, 21 view, 15 trigger, 59 stored procedure, 121 mã lỗi `50xxx` và 3 database role**. Các bảng được tổ chức thành 6 cụm miền nghiệp vụ, vừa thuận lợi cho việc đọc hiểu và bảo trì, vừa phản ánh ranh giới giao dịch giữa bán lẻ B2C, giao nhận, kho vật tư, đồ tồn và hợp đồng B2B.

Bảng 1.1 thống kê chi tiết từng bảng theo thứ tự nhóm nghiệp vụ. Cột “FK ra / vào” lần lượt là số khóa ngoại do bảng sở hữu trỏ sang bảng khác và số khóa ngoại từ bảng khác trỏ tới bảng này. Cột “UNIQUE / Index lọc” ghi nhận cả ràng buộc `UNIQUE` thường (`UQ`) và filtered unique index (`UX`); các index thường không unique phục vụ truy vấn được tính trong tổng 30 index phi khóa chính nhưng không liệt kê riêng ở cột này.

| STT | Bảng | Số cột | Khóa chính | FK ra / vào | CHECK | UNIQUE / Index lọc | Nhóm nghiệp vụ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `NHOMDICHVU` | 2 | `NhomDichVu` | 0 / 1 | 1 | — | Danh mục, Nhân sự, Ca & Nhật ký |
| 2 | `DICHVU` | 7 | `MaDichVu` | 1 / 1 | 3 | — | Danh mục, Nhân sự, Ca & Nhật ký |
| 3 | `NHANVIEN` | 12 | `MaNhanVien` | 0 / 12 | 3 | `UQ_NHANVIEN_SoCCCD`; `UQ_NHANVIEN_SoDienThoai`; `UQ_NHANVIEN_TenDangNhap` | Danh mục, Nhân sự, Ca & Nhật ký |
| 4 | `CA` | 4 | `MaCa` | 0 / 1 | 1 | — | Danh mục, Nhân sự, Ca & Nhật ký |
| 5 | `CALAMVIEC` | 12 | `MaCaLamViec` | 2 / 5 | 5 | `UQ_CALAMVIEC_NV_Ca_Ngay`; `UX_CALAMVIEC_ChiMotCaDangMo` | Danh mục, Nhân sự, Ca & Nhật ký |
| 6 | `NHATKYTHAOTAC` | 6 | `MaNhatKy` | 1 / 0 | 0 | — | Danh mục, Nhân sự, Ca & Nhật ký |
| 7 | `KHACHHANG` | 9 | `MaKhachHang` | 0 / 3 | 4 | `UX_KHACHHANG_SoDienThoai` | Khách hàng, Sổ địa chỉ, Ưu đãi & Đơn POS |
| 8 | `SODIACHIKHACHHANG` | 7 | `MaDiaChi` | 1 / 0 | 0 | `UX_SODIACHI_MacDinh` | Khách hàng, Sổ địa chỉ, Ưu đãi & Đơn POS |
| 9 | `KHUYENMAI` | 14 | `MaKhuyenMai` | 0 / 1 | 5 | `UQ_KHUYENMAI_MaCode` | Khách hàng, Sổ địa chỉ, Ưu đãi & Đơn POS |
| 10 | `DONGIATSAY` | 18 | `MaDonGiat` | 4 / 8 | 6 | `UX_DONGIATSAY_MaIdempotency`; `UX_DONGIATSAY_MaTraCuu` | Khách hàng, Sổ địa chỉ, Ưu đãi & Đơn POS |
| 11 | `CHITIETDONGIAT` | 5 | `MaDonGiat` + `MaDichVu` | 2 / 0 | 3 | — | Khách hàng, Sổ địa chỉ, Ưu đãi & Đơn POS |
| 12 | `YEUCAUGIAONHAN` | 20 | `MaYeuCauGiaoNhan` | 3 / 1 | 8 | — | Giao nhận 2 chiều & Timeline |
| 13 | `LICHSUGIAONHAN` | 9 | `MaLichSuGiaoNhan` | 2 / 0 | 1 | — | Giao nhận 2 chiều & Timeline |
| 14 | `NHACUNGCAP` | 5 | `MaNhaCungCap` | 0 / 1 | 0 | — | Kho vật tư, Nhà cung cấp & Sự cố |
| 15 | `VATTU` | 5 | `MaVatTu` | 0 / 2 | 1 | — | Kho vật tư, Nhà cung cấp & Sự cố |
| 16 | `PHIEUNHAPVATTU` | 4 | `MaPhieuNhap` | 1 / 1 | 1 | — | Kho vật tư, Nhà cung cấp & Sự cố |
| 17 | `CHITIETPHIEUNHAP` | 4 | `MaVatTu` + `MaPhieuNhap` | 2 / 0 | 1 | — | Kho vật tư, Nhà cung cấp & Sự cố |
| 18 | `SUDUNGVATTU` | 5 | `MaLanSuDung` | 2 / 0 | 1 | — | Kho vật tư, Nhà cung cấp & Sự cố |
| 19 | `SUCOBOITHUONG` | 7 | `MaSuCo` | 1 / 0 | 2 | — | Kho vật tư, Nhà cung cấp & Sự cố |
| 20 | `GIAHANLUUKHO` | 12 | `MaGiaHan` | 3 / 0 | 5 | — | Đồ tồn 3 lớp, Kệ 2hand & Cổng Khách hàng |
| 21 | `THANHLYDOTON` | 16 | `MaThanhLy` | 3 / 0 | 3 | `UQ_THANHLYDOTON_MaDonGiat` | Đồ tồn 3 lớp, Kệ 2hand & Cổng Khách hàng |
| 22 | `DATLICHONLINE` | 14 | `MaDatLich` | 2 / 0 | 2 | `UX_DATLICHONLINE_MaDonGiat` | Đồ tồn 3 lớp, Kệ 2hand & Cổng Khách hàng |
| 23 | `DANHGIADICHVU` | 6 | `MaDanhGia` | 1 / 0 | 1 | `UQ_DANHGIADICHVU_MaDonGiat` | Đồ tồn 3 lớp, Kệ 2hand & Cổng Khách hàng |
| 24 | `HOPDONGB2B` | 16 | `MaHopDong` | 1 / 3 | 7 | `UQ_HOPDONGB2B_SoHopDong` | Đối tác B2B, Đại diện, Công nợ & Chi phí |
| 25 | `DAIDIENB2B` | 6 | `MaDaiDien` | 1 / 0 | 1 | `UX_DAIDIENB2B_HoatDong` | Đối tác B2B, Đại diện, Công nợ & Chi phí |
| 26 | `DONGIATB2B` | 2 | `MaDonGiat` | 2 / 1 | 0 | — | Đối tác B2B, Đại diện, Công nợ & Chi phí |
| 27 | `BANGKECONGNOB2B` | 16 | `MaBangKe` | 4 / 1 | 5 | — | Đối tác B2B, Đại diện, Công nợ & Chi phí |
| 28 | `CHITIETBANGKEB2B` | 2 | `MaDonGiat` | 2 / 0 | 0 | — | Đối tác B2B, Đại diện, Công nợ & Chi phí |
| 29 | `CHIPHIVANHANH` | 10 | `MaChiPhi` | 1 / 0 | 3 | `UX_CHIPHIVANHANH_SoChungTu` | Đối tác B2B, Đại diện, Công nợ & Chi phí |
|  | **Tổng cộng** | **255** | **29 khóa chính** | **42 FK** | **73** | **8 UNIQUE + 8 filtered unique index** | **29 bảng** |

Một số đặc điểm nổi bật của lược đồ cần lưu ý khi đọc báo cáo:

- Các bảng danh mục và nhân sự có khóa chính đơn, trong đó `NHANVIEN` không có khóa ngoại ra ngoài nhưng được 12 khóa ngoại từ các bảng nghiệp vụ tham chiếu, phản ánh vai trò trung tâm của nhân viên trong mọi giao dịch.
- `CALAMVIEC` là bảng có mật độ ràng buộc cao với 5 khóa ngoại vào, 2 khóa ngoại ra, 5 ràng buộc `CHECK` và hai index duy nhất, trong đó `UX_CALAMVIEC_ChiMotCaDangMo` bảo đảm toàn cửa hàng tại một thời điểm chỉ có tối đa một ca két ở trạng thái `Đang mở`.
- Các bảng chi tiết như `CHITIETDONGIAT`, `CHITIETPHIEUNHAP` dùng khóa chính ghép để mô hình hóa quan hệ nhiều-nhiều có thuộc tính riêng; `CHITIETBANGKEB2B` và `DONGIATB2B` dùng khóa chính là `MaDonGiat` để bảo đảm mỗi đơn B2B chỉ có tối đa một dòng giá hợp đồng và một liên kết bảng kê.
- Nhóm bảng giao nhận và đồ tồn sở hữu nhiều khóa ngoại và ràng buộc `CHECK` phức tạp, đồng thời là nơi tập trung các trigger bảo vệ trạng thái và điều kiện thanh lý.
- Nhóm B2B gồm 6 bảng liên kết chặt chẽ từ hợp đồng, đại diện, giá riêng đến bảng kê công nợ; `BANGKECONGNOB2B` có 4 khóa ngoại ra gồm hợp đồng, ca làm việc và hai vai trò nhân viên (người chốt, người thu).
- Chỉ có 8 ràng buộc `UNIQUE` truyền thống nhưng có thêm 8 filtered unique index cho các quy tắc “duy nhất trong phạm vi điều kiện”: số điện thoại khách hàng khi không rỗng, một địa chỉ mặc định trên mỗi khách, một ca két đang mở trên toàn cửa hàng, một mã idempotency/mã tra cứu khi có giá trị, một đại diện B2B đang hoạt động theo hợp đồng và số điện thoại, một đơn đã gắn đặt lịch, một chứng từ chi phí khi có số chứng từ.
- Toàn bộ 59 stored procedure và 15 trigger đều được xây dựng trên nền 29 bảng này; không có bảng tạm vĩnh viễn hay bảng dư thừa ngoài lược đồ chuẩn hóa.

## Chương 2: Nghiệp vụ và công thức tính toán cốt lõi

### 2.1 Bảng giá dịch vụ và cơ chế snapshot giá lịch sử

Giá dịch vụ hiện hành được lưu trong bảng `DICHVU` với hai thuộc tính quyết định trực tiếp đến số tiền trên đơn: `DonGiaNiemYet` (đơn giá niêm yết) và `MucGiaToiThieu` (mức giá sàn tối thiểu cho một dòng dịch vụ tính theo `Kg`). Đơn vị tính không nằm trực tiếp trên `DICHVU` mà được tách sang bảng `NHOMDICHVU(NhomDichVu, DonViTinh)` theo nguyên tắc chuẩn hóa BCNF. Ba nhóm dịch vụ hiện hành gồm `Áo quần` có đơn vị `Kg`, `Chăn ga` có đơn vị `Kg` và `Là hơi` có đơn vị `Chiếc`. Bảng 2.1 liệt kê đầy đủ 14 dịch vụ đang áp dụng từ ngày 10/07/2025.

| Mã dịch vụ | Tên dịch vụ | Nhóm dịch vụ | Đơn vị | Đơn giá niêm yết (VNĐ) | Mức giá tối thiểu (VNĐ) |
| --- | --- | --- | --- | ---: | ---: |
| `DV_AQ_GIAT` | Áo quần — Giặt thường | `Áo quần` | `Kg` | 7.000 | 25.000 |
| `DV_AQ_SAY` | Áo quần — Sấy thường | `Áo quần` | `Kg` | 12.000 | 30.000 |
| `DV_AQ_GS` | Áo quần — Giặt sấy thường | `Áo quần` | `Kg` | 17.000 | 50.000 |
| `DV_AQ_NHANH` | Áo quần — Giặt sấy nhanh | `Áo quần` | `Kg` | 25.000 | 60.000 |
| `DV_CG_GIAT` | Chăn ga — Giặt thường | `Chăn ga` | `Kg` | 10.000 | 30.000 |
| `DV_CG_SAY` | Chăn ga — Sấy thường | `Chăn ga` | `Kg` | 15.000 | 35.000 |
| `DV_CG_GS_MONG` | Chăn ga — Giặt sấy chăn mỏng | `Chăn ga` | `Kg` | 20.000 | 50.000 |
| `DV_CG_GS_DAY` | Chăn ga — Giặt sấy chăn dày | `Chăn ga` | `Kg` | 25.000 | 50.000 |
| `DV_CG_NHANH` | Chăn ga — Giặt sấy nhanh | `Chăn ga` | `Kg` | 30.000 | 60.000 |
| `DV_LH_SOMI` | Là hơi — Sơ mi | `Là hơi` | `Chiếc` | 15.000 | 0 (không áp dụng) |
| `DV_LH_PHONG` | Là hơi — Áo phông | `Là hơi` | `Chiếc` | 15.000 | 0 (không áp dụng) |
| `DV_LH_VEST` | Là hơi — Vest | `Là hơi` | `Chiếc` | 30.000 | 0 (không áp dụng) |
| `DV_LH_QUAN` | Là hơi — Quần tây | `Là hơi` | `Chiếc` | 25.000 | 0 (không áp dụng) |
| `DV_LH_SHORT` | Là hơi — Quần short | `Là hơi` | `Chiếc` | 20.000 | 0 (không áp dụng) |

Khi một đơn giặt được tiếp nhận, giá niêm yết và giá sàn **không được sao chép một lần rồi dùng mãi**, mà được chụp ảnh (snapshot) vào từng dòng chi tiết đơn trong `CHITIETDONGIAT(DonGiaApDung, MucGiaToiThieuApDung)`. Nhờ vậy, nếu Chủ tiệm điều chỉnh `DICHVU.DonGiaNiemYet` hoặc `DICHVU.MucGiaToiThieu` trong tương lai, các đơn đã lập vẫn giữ đúng giá tại thời điểm bán. Trigger `trg_ChiTietDonGiat_BaoVeGiaLichSu` ngăn mọi thay đổi `DonGiaApDung` hoặc `MucGiaToiThieuApDung` trên đơn đã phát sinh, ném lỗi `50970`; đồng thời `trg_DonGiat_ToanVenNghiepVu`, `trg_BangKeB2B_BaoVeHopDong`, `trg_ChiTietBangKeB2B_ToanVen` và `trg_DonGiatB2B_ToanVen` bảo vệ các liên kết bảng kê B2B khỏi sửa đổi trái phép (`50971`–`50975`, `50977`, `50978`).

Đối với khách B2B, hợp đồng `HOPDONGB2B` quy định `TyLeChietKhau` theo phần trăm và `HanMucCongNo`. Khi lập đơn B2B bằng `sp_LapDonGiatB2B`, hệ thống kiểm tra hợp đồng còn hiệu lực, ghi liên kết vào `DONGIATB2B` và tính giá áp dụng cho từng dòng là `ROUND(DonGiaNiemYet * (100 - TyLeChietKhau) / 100, 0)`, đồng thời vẫn giữ `MucGiaToiThieu` của dịch vụ làm giá sàn. Bảng giá B2B do đó không tách thành một bảng giá độc lập dễ sai lệch mà được suy ra từ giá niêm yết và điều khoản chiết khấu của hợp đồng, rồi được sao chép (snapshot) vào `CHITIETDONGIAT` như đơn B2C.

Các chương trình ưu đãi B2C được quản lý tập trung trong `KHUYENMAI` với các trường `LoaiGiam` (`Phần trăm` hoặc `Số tiền cố định`), `GiaTriGiam`, `GiamToiDa`, `DonToiThieu`, khung ngày `NgayBatDau`–`NgayKetThuc`, khung giờ `GioBatDauApDung`–`GioKetThucApDung`, giới hạn lượt `GioiHanLuot` và bộ đếm `DaSuDung`. Dữ liệu mẫu có 5 chương trình tiêu biểu: `THAPDIEM15` (giảm 15%, tối đa 30.000đ, đơn tối thiểu 50.000đ, áp dụng 09:00–15:00), `GIAM20K` (giảm cố định 20.000đ, đơn tối thiểu 100.000đ), `MUAMUAHUE10` (giảm 10%, tối đa 25.000đ, đơn tối thiểu 60.000đ), `SINHVIENHUE` (giảm 12%, tối đa 20.000đ, đơn tối thiểu 50.000đ) và `TET2026HET` (giảm 20%, tối đa 40.000đ, đơn tối thiểu 120.000đ, đã hết hạn ngày 25/02/2026). Giá trị giảm thực tế được tính và lưu tại `DONGIATSAY.SoTienGiam` khi áp dụng khuyến mãi; không có cột lưu giá trị giảm dự kiến trên bảng `KHUYENMAI`.

### 2.2 Mô tả mười phân hệ nghiệp vụ

Hệ thống được chia thành mười phân hệ nghiệp vụ có liên hệ chặt chẽ với nhau qua khóa ngoại và thủ tục giao dịch. Cách phân chia này phản ánh đúng luồng công việc tại tiệm từ tiếp nhận đồ đến báo cáo tài chính.

#### 2.2.1 Tiếp nhận đơn giặt sấy và kiểm soát khối lượng sau giặt

Phân hệ này xoay quanh `DONGIATSAY` (đầu đơn), `CHITIETDONGIAT` (các dòng dịch vụ) và `KHACHHANG` (thông tin khách lẻ, khách vãng lai). Thủ tục `sp_TiepNhanDonGiat` tạo đơn theo cơ chế idempotency qua `MaIdempotency`, cho phép truyền danh sách dịch vụ dưới dạng JSON, kiểm tra nhân viên còn làm việc, kiểm tra dịch vụ `Chiếc` phải có số lượng nguyên dương (`50101`), còn dịch vụ `Kg` được phép `SoLuong = 0` để chờ cân sau giặt. Mỗi dòng lưu snapshot đơn giá và mức giá sàn tại thời điểm lập. Thủ tục `sp_CapNhatKhoiLuongSauGiat` cập nhật khối lượng thực tế sau khi cân, còn `sp_ChuyenTrangThaiDon` chỉ cho chuyển sang `Chờ trả hàng` hoặc `Đã thanh toán` khi mọi dòng đã có `SoLuong > 0`; nếu còn dòng chưa cân, hệ thống từ chối và ghi rõ điều kiện còn thiếu. Khách vãng lai không có số điện thoại vẫn được tạo hồ sơ `KHACHHANG` riêng với `SoDienThoai = NULL`, `DiemTichLuy = 0`, không được tích hay đổi điểm.

#### 2.2.2 Giao nhận hai chiều và thu hộ COD

Phân hệ giao nhận gồm `YEUCAUGIAONHAN` (yêu cầu giao hoặc lấy đồ) và `LICHSUGIAONHAN` (dòng thời gian chuyển trạng thái). Mỗi đơn có thể có hai lượt: `Lấy đồ tận nơi` và `Giao trả tận nơi`; phí mặc định 20.000đ/lượt. Thủ tục `sp_TaoYeuCauGiaoNhan` kiểm tra loại lượt, chỉ cho phép đặt `@ThuHoTienDon = 1` đối với lượt giao trả, đồng thời tự động tính `SoTienThuHo` theo `fn_TinhTongThanhToan` nếu đơn chưa thanh toán; đơn đã thanh toán trước hoặc đã hủy có `SoTienThuHo = 0` để chống thu hai lần. Nhân viên giao hàng nhận lượt thông qua thao tác có khóa đồng thời, tránh hai shipper cùng nhận một yêu cầu. Mọi thay đổi trạng thái như `Đã lấy đồ`, `Đang giao`, `Giao thành công`, `Giao thất bại` hay `Đã hủy` đều được ghi vào `LICHSUGIAONHAN` kèm nhân viên thực hiện và thời điểm cập nhật. View `vw_LichGiaoNhanShipper` và `vw_LuotGiaoNhanChoNhan` phục vụ màn hình shipper, trong đó `SoTienCanThuHo` tự động bằng 0 nếu đơn đã thanh toán hoặc đã hủy.

#### 2.2.3 Thanh toán B2C, tích lũy/đổi điểm và mã khuyến mãi

Phân hệ thanh toán B2C chịu trách nhiệm tính tổng tiền, áp khuyến mãi, trừ điểm và ghi nhận thanh toán. Khách lẻ B2C tuyệt đối không được ghi nợ; nếu cố tình ghi nợ, hệ thống ném lỗi `SQL_50122`. Thủ tục `sp_ApDungKhuyenMaiChoDon` kiểm tra đơn chưa thanh toán và chưa hủy (`50320`), không phải đơn B2B (`50306`), không còn dòng `Kg` chưa cân (`50321`), sau đó xác thực mã khuyến mãi còn hiệu lực theo trạng thái, ngày, giờ, số lượt và giá trị đơn tối thiểu (`50322`–`50327`). Nếu là giảm phần trăm, số tiền giảm là `ROUND(TongTienDichVu * GiaTriGiam / 100.0, 0)` nhưng không vượt quá `GiamToiDa`; nếu là giảm cố định, số tiền giảm là `GiaTriGiam`; cuối cùng số tiền giảm luôn bị chặn trên bởi `TongTienDichVu` để đơn không âm.

Thủ tục `sp_ThanhToanDonGiat` là điểm ghi nhận thanh toán cuối cùng: kiểm tra điểm sử dụng là bội số không âm của 100 (`50304`), phương thức thanh toán thuộc `Tiền mặt` hoặc `Chuyển khoản`, ca làm việc đang mở và nhân viên đang làm việc, chặn đơn B2B (`50335`), chặn thanh toán khi còn dòng `Kg` chưa cân (`50131`), chặn thanh toán khi tiền COD đã được thu trước đó (`50148`). Điểm tích lũy và điểm sử dụng gắn với khách có số điện thoại thuộc loại `Cá nhân`: khách có thể dùng điểm để giảm tiền với quy đổi `1 điểm = 10đ`, nhưng chỉ được dùng tối đa bằng số điểm hiện có và không vượt quá số tiền còn phải trả trước khi trừ điểm; sau khi thanh toán, điểm mới được cộng là `FLOOR(TongThucThu / 1.000)`. Hệ thống cập nhật số dư điểm theo công thức `DiemTichLuy = DiemCu - DiemSuDung + DiemCong`.

#### 2.2.4 Quản lý ca làm việc, chấm công và đối soát két

Phân hệ ca làm việc gồm danh mục `CA`, các phiên làm việc `CALAMVIEC` và nhật ký thao tác `NHATKYTHAOTAC`. Ba ca chuẩn là `CA_SANG` (07:00–12:00), `CA_CHIEU` (12:00–17:00) và `CA_TOI` (17:00–22:00). Thủ tục `sp_ChamCongVaoCa` tạo phiên làm việc, ghi `GioVao`, xác định `TrangThaiCong` là `Đi trễ` khi thời điểm vào ca trễ hơn giờ bắt đầu ca quá 5 phút theo phép so sánh `> 5` phút (tức từ 6 phút trở lên mới bị đánh dấu trễ; đúng 5 phút vẫn được xem là đúng giờ), đồng thời khởi tạo trạng thái chốt ca `Không giữ két` với `SoTienTheoSo = 0`. Thủ tục `sp_ChamCongRaCa` chỉ áp dụng cho ca `Không giữ két`, ghi `GioRa`, có thể đánh dấu `Về sớm` nếu nhân viên rời ca sớm hơn 15 phút so với giờ kết thúc; các lỗi trùng chấm công được bảo vệ bằng mã `50360`, `50363`.

Với nhân viên quầy giữ két, thủ tục `sp_MoCaLamViec` mở ca tiền mặt với số tiền đầu ca, `sp_CapNhatKetTienMat` cập nhật tiền mặt thực tế, `sp_ChotVaBanGiaoCa` chốt ca và bàn giao, còn `sp_DoiSoatCaChuTiem` cho phép Chủ tiệm đối soát hoặc mở lại ca theo quyền. Ràng buộc `UX_CALAMVIEC_ChiMotCaDangMo` bảo đảm toàn cửa hàng tại một thời điểm chỉ có tối đa một ca két ở trạng thái `Đang mở`. View `vw_DoiSoatCaLamViec` tổng hợp tiền mặt theo sổ từ bốn nguồn thu thực tế trong ca (đơn B2C tiền mặt, phí gia hạn lưu kho, tiền bán Kệ 2hand, tiền thu bảng kê B2B), tách riêng tiền mặt và chuyển khoản, loại trừ ca `Không giữ két`, từ đó tính `ChenhLechKet = SoTienThucNhan - SoTienTheoSo`.

#### 2.2.5 Đồ tồn quá hạn ba lớp, phí lưu kho, gia hạn và Kệ 2hand

Phân hệ đồ tồn quản lý vòng đời đồ khách bỏ lại sau khi hết hạn trả. Hàm `fn_PhanLoaiMocQuaHan` phân loại số ngày lưu đồ thành các mốc: trên 365 ngày là `Quá 1 năm (>365 ngày) - Đủ mốc xử lý thanh lý`; từ 180 ngày là mốc 6 tháng; từ 150 ngày là mốc 5 tháng; từ 90 ngày là mốc 3 tháng; từ 30 ngày là mốc 1 tháng và bắt đầu tính phí lưu kho; từ 10 ngày là mốc nhắc liên hệ; dưới 10 ngày là `Trong hạn lưu đồ`. Hàm `fn_TinhPhiLuuKho` tính phí 5.000đ/tuần sau 30 ngày kể từ ngày tạo đơn, có xét đến các kỳ gia hạn đã thanh toán trong `GIAHANLUUKHO`; miễn phí nếu đơn đã trả đồ, đã hủy hoặc đã được thanh lý. View `vw_DonGiatQuaHan_3Lop` và `vw_CanhBaoDoTonQuaHan` tổng hợp cảnh báo ba lớp rủi ro, còn `vw_GiaHanLuuKho` tính số tuần tính phí cho từng lần gia hạn.

Thủ tục `sp_GiaHanLuuKho` tạo kỳ gia hạn mới cho đơn chưa trả, chưa hủy và chưa thanh lý, yêu cầu `DenNgay > TuNgay` và tính phí theo cùng công thức tuần làm tròn lên. Thủ tục `sp_XuLyThanhLyDoTon` chỉ cho phép Chủ tiệm tạo bản ghi `THANHLYDOTON`; nhân viên khác bị từ chối bằng lỗi `SQL_50280`, và trigger `trg_ThanhLyDoTon_KiemTraDieuKien3Lop` kiểm tra lại vai trò này ở mức bảng. Đối với đơn quá 365 ngày, trigger khóa cứng thêm điều kiện kỳ gia hạn đã hết hạn **và** có tối thiểu 3 lần liên hệ ở 3 ngày khác nhau hoặc khách đã xác nhận bỏ đồ; nếu không thỏa mãn, giao dịch bị hủy và ném lỗi `SQL_50281`. Kệ 2hand công khai được đọc qua view `vw_Ke2HandCongKhai`, chỉ công bố các cột `MaThanhLy`, `TieuDeCongKhai`, `MoTaCongKhai`, `TinhTrangDo`, `GiaNiemYet`, `TrangThaiKe2Hand`, `ThoiDiemXuLy`, `ThoiDiemBan` và tuyệt đối không chứa thông tin cá nhân của chủ đồ cũ.

#### 2.2.6 Hợp đồng B2B, đại diện đối tác, công nợ và bảng kê định kỳ

Phân hệ B2B gồm sáu bảng `HOPDONGB2B`, `DAIDIENB2B`, `DONGIATB2B`, `BANGKECONGNOB2B`, `CHITIETBANGKEB2B` và `CHIPHIVANHANH` (phần chi phí vận hành liên quan báo cáo). Mỗi hợp đồng gắn với một khách hàng doanh nghiệp trong `KHACHHANG`, quy định `TyLeChietKhau`, `ChuKyDoiSoat`, `NgayChotSo`, `HanMucCongNo`, `NgayBatDau`, `NgayKetThuc` và `TrangThaiHopDong`. Thủ tục `sp_TaoHopDongB2B` và `sp_CapNhatHopDongB2B` quản lý vòng đời hợp đồng; `sp_LuuDaiDienB2B` đăng ký đại diện đang hoạt động. Ràng buộc `UX_DAIDIENB2B_HoatDong` bảo đảm trong cùng một hợp đồng không có hai đại diện đang hoạt động trùng số điện thoại, đồng thời là cơ sở chống giả mạo đại diện khi khách truy cập cổng B2B.

Thủ tục `sp_LapDonGiatB2B` lập đơn ghi nợ cho hợp đồng đang hiệu lực và còn trong thời hạn (`50333`), ghi vào `DONGIATB2B`, đồng thời kiểm tra hạn mức công nợ sau khi cộng đơn mới. Nếu tổng công nợ vượt `HanMucCongNo`, hệ thống ném lỗi `50332`; chỉ Chủ tiệm được duyệt vượt hạn mức bằng tham số `@DuyetVuotHanMuc = 1`, còn nhân viên khác bị từ chối với mã `50160`. View `vw_HopDongB2B_CongNo` tính công nợ chưa chốt kỳ từ các đơn `Ghi nợ B2B` chưa hủy và chưa thuộc bảng kê, cộng công nợ trên bảng kê chưa thanh toán, từ đó suy ra `TongCongNoHienTai` và `HanMucConLai`. Định kỳ, `sp_ChotBangKeCongNoB2B` (chỉ Chủ tiệm) tập hợp các đơn đủ điều kiện đã cân xong (`ConChoCanKg = 0`) trong khoảng `TuNgay`–`DenNgay` vào `BANGKECONGNOB2B` và `CHITIETBANGKEB2B`, tính `TongTienDichVu`, `TongPhiGiaoNhan`, `HanThanhToan`, `SoNgayQuaHan` qua view `vw_BangKeCongNoB2B`. Thủ tục `sp_ThanhToanBangKeB2B` ghi nhận thanh toán bảng kê bằng tiền mặt hoặc chuyển khoản, cập nhật trạng thái `Đã thanh toán` và gắn ca thu tiền để đối soát.

#### 2.2.7 Quản lý nhà cung cấp, nhập kho và sử dụng vật tư

Phân hệ kho vật tư gồm `NHACUNGCAP`, `VATTU`, `PHIEUNHAPVATTU`, `CHITIETPHIEUNHAP` và `SUDUNGVATTU`. Thủ tục `sp_ThemNhaCungCap`, `sp_ThemVatTuMoi` tạo danh mục; `sp_TaoPhieuNhapVatTu` tạo phiếu nhập ở trạng thái chờ duyệt kèm chi tiết số lượng và đơn giá nhập; `sp_DuyetPhieuNhapVatTu` chỉ cho Chủ tiệm duyệt phiếu, sau đó phiếu trở thành chứng từ đã ghi nhận chi phí. Các trigger bảo vệ chứng từ đã duyệt: không cho hoàn tác hoặc để phiếu đã duyệt ở trạng thái rỗng (`50010`, `50011`), khóa chi tiết phiếu đã duyệt (`50012`). Thủ tục `sp_HuyPhieuNhapVatTu` chỉ cho hủy phiếu chưa duyệt; thủ tục `sp_GhiNhanSuDungVatTu` ghi nhận lượt sử dụng vật tư theo nhân viên, ngày và số lượng, đồng thời kiểm soát không để tồn kho bị trừ vượt quá khả dụng (`50020`). Trigger `trg_ChiTietPhieuNhap_BaoVePhieuDaXuLy`, `trg_PhieuNhap_CapNhatTonKho` và `trg_SuDungVatTu_KhauTruTonKho` hiện thực các kiểm tra này ở mức cơ sở dữ liệu.

#### 2.2.8 Ghi nhận và xử lý sự cố bồi thường

Khi đồ khách bị hư hỏng hoặc mất trong quá trình giặt sấy, nhân viên lập hồ sơ trong `SUCOBOITHUONG` gồm `HangMucHuHong`, `MoTaNguyenNhan`, `MucTienBoiThuong`, `ThoiDiemGhiNhan`, `TrangThaiXuLy` và liên kết bắt buộc tới đơn `DONGIATSAY`. Thủ tục `sp_LapHoSoSuCoBoiThuong` tạo hồ sơ, còn `sp_XuLySuCoBoiThuong` cập nhật trạng thái xử lý và xác nhận bồi thường. Ràng buộc nghiệp vụ quan trọng là tổng mức bồi thường tích lũy của một đơn không được vượt quá **10 lần tổng tiền dịch vụ** của đơn: `MucTienBoiThuong <= 10 * TongTienDichVu`. Trigger kiểm tra điều kiện này và điều kiện đơn đã có khối lượng hợp lệ, ném lỗi `50030` hoặc `50031` khi vi phạm; chi phí bồi thường đã duyệt hoặc đã chi được đưa vào báo cáo lãi lỗ tháng.

#### 2.2.9 Đặt lịch online, đánh giá dịch vụ và cổng tra cứu khách hàng

Phân hệ cổng khách hàng cho phép khách đặt lịch lấy đồ trước khi đến tiệm. Bảng `DATLICHONLINE` lưu thông tin liên hệ tại thời điểm đặt (`HoTenKhach`, `SoDienThoai`, `DiaChiLayDo`, `ThoiGianHenLay`, `NhomDichVuDuKien`), trạng thái đặt lịch và liên kết tùy chọn tới đơn thực tế `MaDonGiat`; filtered unique index `UX_DATLICHONLINE_MaDonGiat` bảo đảm một đơn không bị gắn với hai lịch đặt. Thủ tục `sp_TaoDatLichOnline` tiếp nhận đặt lịch, `sp_XacNhanDatLichOnline` xác nhận và liên kết đơn, còn `sp_HuyDatLichOnlineKhachHang` cho phép khách hủy lịch theo mã xác thực. Bảng `DANHGIADICHVU` lưu đánh giá sao và nhận xét cho một đơn đã hoàn tất; ràng buộc `UQ_DANHGIADICHVU_MaDonGiat` bảo đảm mỗi đơn chỉ được đánh giá một lần, thủ tục `sp_GuiDanhGiaDichVu` kiểm tra điều kiện đơn đã trả hàng.

Cổng tra cứu công khai không cho phép quét toàn bộ bảng đơn hàng. Khách tra cứu bằng `MaTraCuu` in trên phiếu hoặc bằng số điện thoại kèm phiên OTP; thủ tục `sp_TraCuuDonTheoMaTraCuu` và `sp_TraCuuDonTheoSDT` chỉ trả dữ liệu của đúng đơn, đúng khách trong phạm vi xác thực. Đại diện B2B truy cập thông tin hợp đồng và công nợ thông qua `DAIDIENB2B` đang hoạt động, không thể xem hợp đồng của doanh nghiệp khác. View `vw_Ke2HandCongKhai` chỉ công bố thông tin mô tả đồ thanh lý đã ẩn danh, không có họ tên, số điện thoại, địa chỉ hay mã khách hàng.

#### 2.2.10 Nhân sự, cấu hình lương, chi trả lương và báo cáo tài chính

Phân hệ nhân sự và tài chính quản lý `NHANVIEN`, `CALAMVIEC`, `CHIPHIVANHANH`, `NHATKYTHAOTAC` cùng các view tổng hợp `vw_ChamCongCa`, `vw_BangLuongThang`, `vw_BaoCaoPnLThang`. Mỗi nhân viên có `LuongCoBan`, `DonGiaMoiCa`, `TyLeHoaHongDon` (phần trăm hoa hồng doanh thu đơn hàng cho nhân viên quầy) và `HoaHongMoiLuotShip` (định mức mỗi lượt giao thành công cho shipper). Thủ tục `sp_ThemNhanVien`, `sp_DoiTrangThaiNhanVien` và `sp_CapNhatCauHinhLuong` do Chủ tiệm quản lý; mật khẩu được lưu dưới dạng băm bcrypt, không lưu văn bản thuần.

View `vw_BangLuongThang` tổng hợp ca làm việc đủ điều kiện, doanh thu tính hoa hồng, số lượt giao thành công, khấu trừ chênh lệch két và tổng thực lĩnh theo từng tháng/nhân viên. Thủ tục `sp_ChiTraLuongThang` chỉ Chủ tiệm được gọi, tạo chứng từ chi lương trong `CHIPHIVANHANH` với `NhomChiPhi = N'Lương nhân viên'` và số chứng từ duy nhất `LUONG-YYYYMM-MaNV`; nếu đã chi trả cùng kỳ sẽ báo lỗi `50372`, còn nếu số tiền thực chi không dương sẽ báo lỗi `50374`. Các khoản chi khác như điện, nước, thuê mặt bằng, marketing được ghi qua `sp_GhiNhanChiPhiVanHanh` và xóa khi còn phép qua `sp_XoaChiPhiVanHanh`; index `UX_CHIPHIVANHANH_SoChungTu` ngăn trùng số chứng từ. View `vw_BaoCaoPnLThang` tổng hợp doanh thu B2C, B2B, phí lưu kho, thanh lý đồ, chi phí vật tư, bồi thường, lương và chi phí vận hành khác để tính lợi nhuận gộp, lợi nhuận ròng và biên lợi nhuận theo tháng.

### 2.3 Mười hai khối công thức nghiệp vụ tiêu biểu

Các công thức dưới đây là xương sống tính toán của hệ thống. Chúng được cài đặt tập trung trong các function, view và stored procedure T-SQL, không lặp lại rải rác ở backend hay giao diện. Mỗi khối nêu rõ biểu thức, nơi hiện thực và ví dụ số cụ thể bằng Việt Nam Đồng.

> **Công thức 1 — Thành tiền một dòng dịch vụ và giá sàn (`fn_TinhThanhTienDong`):** Hàm nhận `DonViTinh`, `SoLuong`, `DonGiaApDung`, `MucGiaToiThieuApDung`. Nếu `SoLuong` là `NULL` hoặc `<= 0` thì thành tiền bằng `0`. Ngược lại, tạm tính `ThanhTien = ROUND(SoLuong * DonGiaApDung, 0)`; nếu dòng thuộc đơn vị `Kg` và `ThanhTien < MucGiaToiThieuApDung` thì trả về `MucGiaToiThieuApDung`, còn không thì trả về `ThanhTien`.
> - Biến: `DonViTinh` (`Kg` hoặc `Chiếc`), `SoLuong`, `DonGiaApDung`, `MucGiaToiThieuApDung`; hàm được dùng trong `CHITIETDONGIAT`, `fn_TinhTienDonGiat_ITVF` và các view tổng hợp.
> - Công thức: `ThanhTien = CASE WHEN DonViTinh = N'Kg' THEN MAX(ROUND(SoLuong * DonGiaApDung, 0), MucGiaToiThieuApDung) ELSE ROUND(SoLuong * DonGiaApDung, 0) END` khi `SoLuong > 0`, ngược lại bằng `0`.
> - Ví dụ: dòng `DV_AQ_GIAT` có `DonGiaApDung = 7.000`, `MucGiaToiThieuApDung = 25.000`. Với `2,2 Kg`, tạm tính `ROUND(2,2 * 7.000, 0) = 15.400` nhỏ hơn sàn nên thành tiền là `25.000đ`; với `4 Kg`, tạm tính `28.000đ` lớn hơn sàn nên thành tiền là `28.000đ`.

> **Công thức 2 — Tổng tiền dịch vụ và cờ chờ cân (`fn_TinhTongTienDichVu`, `fn_TinhTienDonGiat_ITVF`):** Hàm bảng `fn_TinhTienDonGiat_ITVF` duyệt toàn bộ dòng của một đơn, cộng thành tiền từng dòng theo Công thức 1 và bật cờ `ConChoCanKg = 1` nếu còn ít nhất một dòng đơn vị `Kg` có `SoLuong = 0` (hoặc `<= 0`). Hàm vô hướng `fn_TinhTongTienDichVu(MaDonGiat)` trả về tổng tiền dịch vụ của đơn.
> - Biến: `TongTienDichVu = SUM(ThanhTienDong)`; `ConChoCanKg = MAX(CASE WHEN DonViTinh = N'Kg' AND SoLuong <= 0 THEN 1 ELSE 0 END)`.
> - Điều kiện: dịch vụ `Chiếc` bắt buộc `SoLuong` nguyên dương ngay khi nhận (`50101`); dòng `Kg` chưa cân chỉ được phép tồn tại ở trạng thái tiếp nhận và chặn chuyển sang `Chờ trả hàng` hoặc thanh toán.
> - Ví dụ: một đơn gồm `4 Kg` áo quần giặt thường (`28.000đ`), `2` sơ mi là hơi (`2 * 15.000 = 30.000đ`) và `1` vest là hơi (`30.000đ`) có `TongTienDichVu = 28.000 + 30.000 + 30.000 = 88.000đ` và `ConChoCanKg = 0`.

> **Công thức 3 — Tổng phí giao nhận (`fn_TinhTongPhiGiaoNhan`):** Tổng phí giao nhận của một đơn bằng tổng `PhiGiaoNhan` của các lượt giao nhận thuộc đơn đó, loại trừ các lượt đã hủy hoặc giao thất bại. Mỗi lượt hợp lệ mặc định có phí `20.000đ`; đơn đã thanh toán trước thì không phát sinh thu hộ khi giao.
> - Biến: `PhiGiaoNhan` của từng bản ghi `YEUCAUGIAONHAN`; điều kiện lọc `TrangThaiGiaoNhan NOT IN (N'Đã hủy', N'Giao thất bại')`.
> - Công thức: `TongPhiGiaoNhan = SUM(PhiGiaoNhan)` trên các lượt hợp lệ của đơn.
> - Ví dụ: đơn có 1 lượt lấy đồ thành công `20.000đ`, 1 lượt giao trả thành công `20.000đ` và 1 lượt giao thất bại bị loại khỏi tổng thì `TongPhiGiaoNhan = 20.000 + 20.000 = 40.000đ`.

> **Công thức 4 — Giảm giá từ mã khuyến mãi (`KHUYENMAI`, `sp_ApDungKhuyenMaiChoDon`):** Với khuyến mãi loại phần trăm, mức giảm là `ROUND(TongTienDichVu * GiaTriGiam / 100.0, 0)` nhưng không vượt quá `GiamToiDa`; với loại số tiền cố định, mức giảm là `GiaTriGiam`. Sau cùng mức giảm luôn bị chặn trên bởi `TongTienDichVu` để không làm tổng tiền âm. Điều kiện áp dụng gồm đơn chưa thanh toán, chưa hủy, không phải đơn B2B, không còn dòng `Kg` chưa cân, đủ `DonToiThieu`, còn trong khung ngày/giờ, còn lượt và khuyến mãi đang hoạt động.
> - Biến: `TongTienDichVu`, `LoaiGiam`, `GiaTriGiam`, `GiamToiDa`, `DonToiThieu`, `SoTienGiam`.
> - Công thức: `SoTienGiam = MIN(TongTienDichVu, CASE WHEN LoaiGiam = N'Phần trăm' THEN MIN(ROUND(TongTienDichVu * GiaTriGiam / 100.0, 0), GiamToiDa) ELSE GiaTriGiam END)`.
> - Ví dụ: đơn `88.000đ` áp dụng `THAPDIEM15` (giảm 15%, tối đa `30.000đ`, đơn tối thiểu `50.000đ`) có mức giảm `ROUND(88.000 * 15 / 100, 0) = 13.200đ`, nhỏ hơn cả `30.000đ` và `88.000đ` nên `SoTienGiam = 13.200đ`.

> **Công thức 5 — Tích lũy và quy đổi điểm (`DONGIATSAY.DiemSuDung`, `KHACHHANG.DiemTichLuy`):** Khách lẻ có số điện thoại thuộc loại `Cá nhân` được tích điểm theo số tiền thực thu sau giảm giá và đổi điểm theo bội số `100 điểm`. Khi thanh toán, `DiemSuDung` phải là bội số không âm của `100`, không vượt quá số dư hiện có và giá trị quy đổi `DiemSuDung * 10` không vượt quá số tiền còn phải trả trước khi trừ điểm. Điểm mới được cộng là `FLOOR(TongThucThu / 1.000)`; khách vãng lai không có số điện thoại có số dư điểm luôn bằng `0` và không được tích hoặc đổi điểm.
> - Biến: `DiemCu`, `DiemSuDung`, `DiemCong`, `TongThucThu`; quy đổi `1 điểm = 10đ`.
> - Công thức: `TienGiamTuDiem = DiemSuDung * 10`; `TongThucThu = MAX(0, TongTienPhaiTra - DiemSuDung * 10)`; `DiemCong = FLOOR(TongThucThu / 1.000)`; `DiemTichLuy = DiemCu - DiemSuDung + DiemCong`.
> - Ví dụ: khách có `350 điểm`, dùng `200 điểm` tương đương `2.000đ`; sau khi áp khuyến mãi số tiền còn phải trả là `114.800đ`, thực thu `112.800đ`, điểm cộng thêm `FLOOR(112.800 / 1.000) = 112 điểm`, số dư mới `350 - 200 + 112 = 262 điểm`.

> **Công thức 6 — Tổng tiền thanh toán và tiền thu hộ COD (`fn_TinhTongThanhToan`, `YEUCAUGIAONHAN.SoTienThuHo`):** Trước khi thanh toán, tổng phải trả của đơn là tổng tiền dịch vụ cộng tổng phí giao nhận trừ số tiền giảm khuyến mãi và giá trị quy đổi điểm, không bao giờ âm. Khi tạo lượt giao trả tận nơi cho đơn chưa thanh toán, `SoTienThuHo` được chụp bằng tổng phải trả tại thời điểm đó; nếu đơn đã thanh toán hoặc đã hủy thì `SoTienThuHo = 0`. View `vw_LichGiaoNhanShipper` tính `SoTienCanThuHo = 0` nếu đơn đã thanh toán hoặc đã hủy, ngược lại bằng `SoTienThuHo`, nhằm chống thu tiền hai lần. Chỉ lượt `Giao trả tận nơi` mới được phép bật cờ thu hộ.
> - Biến: `TongTienDichVu`, `TongPhiGiaoNhan`, `SoTienGiamKhuyenMai`, `DiemSuDung`; điều kiện COD `TrangThaiThanhToan = N'Chưa thanh toán'` và đơn không bị hủy.
> - Công thức: `TongTienThanhToan = MAX(0, TongTienDichVu + TongPhiGiaoNhan - SoTienGiamKhuyenMai - DiemSuDung * 10)`; `SoTienThuHo = TongTienThanhToan` khi đủ điều kiện COD, ngược lại bằng `0`.
> - Ví dụ: đơn có tiền dịch vụ `88.000đ`, phí giao nhận `40.000đ`, giảm khuyến mãi `13.200đ` và dùng `200 điểm` tương đương `2.000đ` thì tổng phải trả là `88.000 + 40.000 - 13.200 - 2.000 = 112.800đ`. Nếu khách chọn trả khi nhận đồ, `SoTienThuHo = 112.800đ`; nếu khách đã chuyển khoản trước thì `SoTienThuHo = 0` và shipper không được thu thêm.

> **Công thức 7 — Chiết khấu B2B và công nợ hợp đồng (`vw_HopDongB2B_CongNo`, `vw_BangKeCongNoB2B`):** Đơn giá áp dụng cho đối tác B2B bằng giá niêm yết nhân với hệ số chiết khấu hợp đồng, làm tròn về đồng; mức giá sàn của dịch vụ vẫn được giữ nguyên trong snapshot. Công nợ hiện tại của hợp đồng gồm công nợ chưa chốt kỳ của các đơn `Ghi nợ B2B` chưa hủy và chưa vào bảng kê, cộng công nợ của các bảng kê chưa thanh toán. Hạn mức còn lại là hạn mức hợp đồng trừ tổng công nợ hiện tại. Trên từng bảng kê, `TongPhaiThu = TongTienDichVu + TongPhiGiaoNhan`; nếu đã thanh toán thì `ConNo = 0`, ngược lại `ConNo = TongPhaiThu`; số ngày quá hạn bằng `0` khi đã thanh toán, còn lại là `MAX(0, DATEDIFF(DAY, HanThanhToan, ngày hiện tại))`.
> - Biến: `DonGiaNiemYet`, `TyLeChietKhau`, `HanMucCongNo`, `CongNoChuaChotKy`, `CongNoBangKeChuaThu`, `TongTienDichVu`, `TongPhiGiaoNhan`.
> - Công thức: `DonGiaApDung = ROUND(DonGiaNiemYet * (100 - TyLeChietKhau) / 100.0, 0)`; `TongCongNoHienTai = CongNoChuaChotKy + CongNoBangKeChuaThu`; `HanMucConLai = HanMucCongNo - TongCongNoHienTai`; `TongPhaiThu = TongTienDichVu + TongPhiGiaoNhan`.
> - Ví dụ: dịch vụ `DV_AQ_GS` có giá niêm yết `17.000đ`, hợp đồng chiết khấu `15%` thì `DonGiaApDung = ROUND(17.000 * 85 / 100, 0) = 14.450đ` và mức sàn `50.000đ` vẫn được lưu. Nếu hợp đồng có hạn mức `30.000.000đ`, công nợ chưa chốt kỳ `12.000.000đ` và bảng kê chưa thu `5.000.000đ` thì tổng công nợ là `17.000.000đ`, hạn mức còn lại `13.000.000đ`. Bảng kê `TongTienDichVu = 4.000.000đ`, phí giao nhận `200.000đ` có `TongPhaiThu = 4.200.000đ`; quá hạn 5 ngày so với `HanThanhToan` thì `SoNgayQuaHan = 5`.

> **Công thức 8 — Phí lưu kho, gia hạn và phân mốc quá hạn (`fn_TinhPhiLuuKho`, `fn_PhanLoaiMocQuaHan`, `vw_GiaHanLuuKho`):** Phí lưu kho chỉ tính từ sau 30 ngày kể từ ngày tạo đơn, trừ các ngày đã được gia hạn thanh toán (lấy mốc `DenNgay` xa nhất trong `GIAHANLUUKHO`). Số ngày tính phí là `DATEDIFF(DAY, MocBatDauTinhPhi, NgayTinh)`; nếu `<= 0` thì phí bằng `0`, ngược lại mỗi tuần `5.000đ` và số tuần làm tròn lên bằng `CEILING(SoNgay / 7.0)`. Với từng kỳ gia hạn, số tuần tính phí là `CEILING(DATEDIFF(DAY, TuNgay, DenNgay) / 7.0)`. Đơn đã trả đồ, đã hủy hoặc đã thanh lý được miễn phí lưu kho. Hàm phân mốc quá hạn trả về nhãn tương ứng: trên 365 ngày, từ 180 ngày, từ 150 ngày, từ 90 ngày, từ 30 ngày, từ 10 ngày, còn lại là trong hạn.
> - Biến: `ThoiDiemTao`, `ThoiDiemTraDo`, `TrangThaiDon`, `NgayTinh`, `MocBatDauTinhPhi = DATEADD(DAY, 30, CAST(ThoiDiemTao AS DATE))` (mở rộng theo `DenNgay` đã thanh toán nếu lớn hơn), `SoNgay`.
> - Công thức: `PhiLuuKho = CASE WHEN DonDaTraHoacHuy OR DaThanhLy OR SoNgay <= 0 THEN 0 ELSE CEILING(SoNgay / 7.0) * 5.000 END`; phân mốc: `> 365` → quá 1 năm; `>= 180` → 6 tháng; `>= 150` → 5 tháng; `>= 90` → 3 tháng; `>= 30` → 1 tháng; `>= 10` → 10 ngày; còn lại → trong hạn lưu đồ.
> - Ví dụ: đơn tạo ngày `01/01/2026`, mốc bắt đầu tính phí là `31/01/2026`. Nếu kiểm tra ngày `20/02/2026` thì `SoNgay = 20`, `SoTuan = CEILING(20 / 7.0) = 3`, phí lưu kho là `3 * 5.000 = 15.000đ`. Nếu ngày kiểm tra là `20/03/2026`, số ngày là `48`, phí là `CEILING(48 / 7.0) * 5.000 = 7 * 5.000 = 35.000đ`.

> **Công thức 9 — Đối soát két tiền mặt theo ca (`vw_DoiSoatCaLamViec`, `sp_ChotVaBanGiaoCa`):** Khi kết ca, số tiền mặt theo sổ được tính bằng tiền mặt đầu ca cộng doanh thu tiền mặt tính toán của ca. Doanh thu tiền mặt chỉ gồm bốn nguồn thực thu bằng tiền mặt: đơn B2C đã thanh toán, không hủy và không thuộc hợp đồng B2B; phí gia hạn lưu kho đã thanh toán; tiền bán đồ thanh lý trạng thái `Đã bán`; tiền thu bảng kê B2B đã thanh toán. Các khoản chuyển khoản được tách riêng, đơn B2B ghi nợ chưa thu không được tính. View `vw_DoiSoatCaLamViec` loại trừ ca `Không giữ két` và tính `ChenhLechKet = SoTienThucNhan - SoTienTheoSo` (bằng `NULL` nếu chưa nhập tiền thực nhận). Cột `TongSoDonThuTien` chỉ đếm số đơn B2C đã thu tiền.
> - Biến: `TienDauCa`, `DoanhThuTienMatTinhToan = TienMatB2C + TienMatGiaHan + TienMatThanhLy + TienMatB2B`, `SoTienTheoSo`, `SoTienThucNhan`.
> - Công thức: `SoTienTheoSo = TienDauCa + DoanhThuTienMatTinhToan`; `ChenhLechKet = SoTienThucNhan - SoTienTheoSo`; toàn bộ phép cộng doanh thu chỉ lấy các bản ghi có phương thức `Tiền mặt` và trạng thái thanh toán/bán hợp lệ.
> - Ví dụ: ca có tiền đầu ca `100.000đ`, đơn B2C tiền mặt `1.250.000đ`, phí gia hạn tiền mặt `15.000đ` và bảng kê B2B tiền mặt `500.000đ` thì `SoTienTheoSo = 100.000 + 1.250.000 + 15.000 + 500.000 = 1.865.000đ`. Nếu kiểm két thực tế chỉ có `1.860.000đ` thì `ChenhLechKet = 1.860.000 - 1.865.000 = -5.000đ` (thiếu két), khoản này được ghi nhận vào khấu trừ lương của nhân viên quầy khi chốt ca.

> **Công thức 10 — Phút đi trễ và trạng thái chấm công (`vw_ChamCongCa`, `sp_ChamCongVaoCa`):** Mốc bắt đầu ca được ghép từ ngày làm việc và giờ bắt đầu của mã ca tương ứng bằng `DATETIME2FROMPARTS`. View `vw_ChamCongCa` tính số phút đi trễ bằng `DATEDIFF(MINUTE, MocBatDauCa, GioVao)` nếu `GioVao` không rỗng và lớn hơn mốc bắt đầu, ngược lại bằng `0`. Khi chấm công vào, thủ tục `sp_ChamCongVaoCa` đánh dấu `Đi trễ` nếu số phút chênh lệch lớn hơn `5` (so sánh nghiêm ngặt `> 5`), còn lại là `Đúng giờ`; khi chấm công ra, nếu trạng thái công trước đó là `Đúng giờ` và nhân viên rời ca sớm hơn giờ kết thúc quá `15` phút thì chuyển thành `Về sớm`.
> - Biến: `NgayLamViec`, `GioBatDau`, `GioKetThuc`, `GioVao`, `GioRa`, `SoPhutDiTre`.
> - Công thức: `SoPhutDiTre = CASE WHEN GioVao IS NULL THEN 0 WHEN DATEDIFF(MINUTE, MocBatDauCa, GioVao) > 0 THEN DATEDIFF(MINUTE, MocBatDauCa, GioVao) ELSE 0 END`; `TrangThaiCongVao = CASE WHEN DATEDIFF(MINUTE, MocBatDauCa, GioVao) > 5 THEN N'Đi trễ' ELSE N'Đúng giờ' END`.
> - Ví dụ: ca Sáng bắt đầu lúc `07:00`. Nhân viên vào lúc `07:08` có `SoPhutDiTre = 8` và bị đánh dấu `Đi trễ`. Nhân viên vào lúc `07:05` có `SoPhutDiTre = 5` nhưng vẫn là `Đúng giờ` vì điều kiện là `> 5`; vào lúc `07:06` có `SoPhutDiTre = 6` và bị đánh dấu `Đi trễ`.

> **Công thức 11 — Bảng lương tháng và chứng từ chi trả lương (`vw_BangLuongThang`, `sp_ChiTraLuongThang`):** Với mỗi nhân viên không phải Chủ tiệm, lương theo ca bằng số ca hợp lệ nhân đơn giá mỗi ca. Nhân viên tại quầy chỉ tính ca có trạng thái công không thuộc `Vắng mặt`, `Nghỉ có phép` và ca đã chốt/đã đối soát hoặc ca `Không giữ két` đã có `GioRa`; shipper chỉ tính ca `Không giữ két` đã có `GioRa` và trạng thái công hợp lệ. Hoa hồng của nhân viên quầy bằng `ROUND(DoanhThuTinhHoaHong * TyLeHoaHongDon / 100.0, 0)`, trong đó doanh thu là tổng `TongTienDichVu` của các đơn B2C đã thanh toán, không hủy, do nhân viên lập trong tháng thanh toán. Hoa hồng shipper bằng số lượt `Giao thành công` trong tháng nhân `HoaHongMoiLuotShip`. Khấu trừ chênh lệch két là tổng phần `SoTienTheoSo - SoTienThucNhan` dương trên các ca đã chốt/đã đối soát của nhân viên quầy. Tổng thực lĩnh không âm; số thực chi khi tạo chứng từ lương bằng tổng thực lĩnh cộng thưởng thêm trừ phạt thêm và phải dương. Chứng từ lương có `NhomChiPhi = N'Lương nhân viên'` và số chứng từ duy nhất `LUONG-YYYYMM-MaNV`.
> - Biến: `SoCaLam`, `DonGiaMoiCa`, `DoanhThuTinhHoaHong`, `TyLeHoaHongDon`, `SoLuotShipHoanThanh`, `HoaHongMoiLuotShip`, `KhauTruChenhLechKet`, `LuongCoBan`, `ThuongThem`, `PhatThem`.
> - Công thức: `LuongTheoCa = SoCaLam * DonGiaMoiCa`; `TienHoaHong = CASE WHEN VaiTro = N'Nhân viên tại quầy' THEN ROUND(DoanhThuTinhHoaHong * TyLeHoaHongDon / 100.0, 0) WHEN VaiTro = N'Nhân viên giao hàng' THEN SoLuotShipHoanThanh * HoaHongMoiLuotShip ELSE 0 END`; `TongThucLinh = MAX(0, LuongCoBan + LuongTheoCa + TienHoaHong - KhauTruChenhLechKet)`; `SoTienThucChi = TongThucLinh + ThuongThem - PhatThem`.
> - Ví dụ: nhân viên quầy có lương cơ bản `1.500.000đ`, làm `26 ca` với đơn giá `150.000đ/ca` (lương ca `3.900.000đ`), doanh thu tính hoa hồng `30.000.000đ`, tỷ lệ `1%` (hoa hồng `300.000đ`), bị khấu trừ thiếu két `5.000đ` thì `TongThucLinh = 1.500.000 + 3.900.000 + 300.000 - 5.000 = 5.695.000đ`. Shipper có lương cơ bản `1.000.000đ`, `26 ca * 100.000đ = 2.600.000đ`, `120 lượt * 8.000đ = 960.000đ` thì `TongThucLinh = 1.000.000 + 2.600.000 + 960.000 = 4.560.000đ`.

> **Công thức 12 — Báo cáo lãi lỗ tháng (`vw_BaoCaoPnLThang`):** Doanh thu tháng gồm doanh thu B2C thực thu sau giảm giá và đổi điểm của đơn B2C không hủy đã thanh toán, doanh thu bảng kê B2B đã thanh toán, phí lưu kho đã thanh toán có giá trị dương và doanh thu thanh lý đồ đã bán. Chi phí tháng gồm chi phí nhập vật tư của phiếu đã duyệt, chi phí bồi thường sự cố đã duyệt hoặc đã bồi thường, chi phí vận hành khác (không gồm lương) và chi phí lương thực chi. Lợi nhuận gộp bằng doanh thu trừ chi phí vật tư và bồi thường; lợi nhuận ròng bằng doanh thu trừ toàn bộ chi phí; biên lợi nhuận là tỷ lệ phần trăm lợi nhuận ròng trên doanh thu, làm tròn 2 chữ số thập phân và bằng `0` nếu doanh thu bằng `0`.
> - Biến: `DoanhThuB2C`, `DoanhThuB2B`, `DoanhThuLuuKho`, `DoanhThuThanhLy`, `ChiPhiNhapVatTu`, `ChiPhiBoiThuong`, `ChiPhiVanHanhKhac`, `ChiPhiLuong`.
> - Công thức: `TongDoanhThu = DoanhThuB2C + DoanhThuB2B + DoanhThuLuuKho + DoanhThuThanhLy`; `TongChiPhi = ChiPhiNhapVatTu + ChiPhiBoiThuong + ChiPhiVanHanhKhac + ChiPhiLuong`; `LaiGop = TongDoanhThu - ChiPhiNhapVatTu - ChiPhiBoiThuong`; `LaiRong = TongDoanhThu - TongChiPhi`; `BienLoiNhuan = CASE WHEN TongDoanhThu > 0 THEN ROUND((TongDoanhThu - TongChiPhi) * 100.0 / TongDoanhThu, 2) ELSE 0 END`.
> - Ví dụ: tháng `2026-01` có `DoanhThuB2C = 101.404.220đ`, `DoanhThuB2B = 0đ`, `DoanhThuLuuKho = 25.000đ`, `DoanhThuThanhLy = 0đ`, suy ra `TongDoanhThu = 101.429.220đ`. Chi phí gồm nhập vật tư `11.779.000đ`, bồi thường `170.000đ`, vận hành khác `16.930.000đ`, lương `30.424.791đ`, tổng `59.303.791đ`. Khi đó `LaiGop = 101.429.220 - 11.779.000 - 170.000 = 89.480.220đ`; `LaiRong = 101.429.220 - 59.303.791 = 42.125.429đ`; `BienLoiNhuan = ROUND(42.125.429 * 100.0 / 101.429.220, 2) = 41,53%`.

## Chương 3: Chuẩn hóa dữ liệu và thiết kế lược đồ quan hệ

### 3.1 Quá trình chuẩn hóa từ 1NF đến BCNF và tiến hóa 15 → 26 → 29 bảng

Quá trình thiết kế lược đồ `EVO_Laundry` trải qua bốn mức chuẩn hóa và ba giai đoạn mở rộng quy mô bảng. Mục tiêu xuyên suốt là loại bỏ dư thừa dữ liệu, ngăn các bất thường khi thêm/sửa/xóa và bảo đảm mọi phụ thuộc hàm không tầm thường đều xuất phát từ khóa siêu.

#### 3.1.1 Các dạng chuẩn 1NF, 2NF, 3NF và BCNF

- **Dạng chuẩn 1 (1NF):** mỗi ô của quan hệ chỉ chứa một giá trị nguyên tố, không chứa nhóm lặp hay danh sách nhiều giá trị. Trong lược đồ hiện hành, danh sách dịch vụ của một đơn không lưu gộp thành chuỗi trong `DONGIATSAY` mà được tách thành nhiều dòng trong `CHITIETDONGIAT`; sổ địa chỉ khách không lưu nhiều địa chỉ trong một cột mà tách sang `SODIACHIKHACHHANG`; nhiều đại diện B2B được tách sang `DAIDIENB2B`; danh sách vật tư nhập kho được tách sang `CHITIETPHIEUNHAP`. Các tham số giao dịch phụ như danh sách dịch vụ truyền vào stored procedure dưới dạng JSON chỉ là tham số đầu vào, không phải cấu trúc lưu trữ.
- **Dạng chuẩn 2 (2NF):** quan hệ đã đạt 1NF và mọi thuộc tính không khóa đều phụ thuộc đầy đủ vào toàn bộ khóa chính. Với các bảng có khóa chính ghép như `CHITIETDONGIAT(MaDonGiat, MaDichVu)`, các thuộc tính `SoLuong`, `DonGiaApDung`, `MucGiaToiThieuApDung` phụ thuộc vào cả hai cột khóa, không phụ thuộc vào riêng `MaDonGiat` hay riêng `MaDichVu`. Tương tự, `CHITIETPHIEUNHAP(MaVatTu, MaPhieuNhap)` có `SoLuongNhap`, `DonGiaNhap` phụ thuộc đầy đủ vào cặp khóa. Các thông tin như tên dịch vụ, tên vật tư hay đơn vị tính đã được tách sang bảng danh mục tương ứng.
- **Dạng chuẩn 3 (3NF):** quan hệ đã đạt 2NF và không có phụ thuộc bắc cầu từ khóa sang thuộc tính không khóa qua một thuộc tính không khóa khác. `DICHVU` không lưu `DonViTinh` vì `DonViTinh` phụ thuộc vào `NhomDichVu`, tạo phụ thuộc bắc cầu `MaDichVu → NhomDichVu → DonViTinh`; thay vào đó `DonViTinh` nằm duy nhất trong `NHOMDICHVU`. `CALAMVIEC` không lưu giờ bắt đầu, giờ kết thúc hay tên ca vì các thuộc tính này phụ thuộc vào `MaCa`; chúng được đọc qua `CA`. `LICHSUGIAONHAN` tách khỏi `YEUCAUGIAONHAN` để trạng thái lịch sử không phụ thuộc bắc cầu qua trạng thái hiện tại. Các chỉ tiêu tính được như thành tiền dòng, tổng tiền đơn, công nợ, chênh lệch két, phút đi trễ, lương tháng, lãi lỗ đều được loại khỏi bảng nguồn và tính bằng function/view.
- **Dạng chuẩn Boyce-Codd (BCNF):** với mọi phụ thuộc hàm không tầm thường `X → Y` trong quan hệ, `X` đều là khóa siêu. Đây là dạng chuẩn chặt hơn 3NF, loại bỏ cả trường hợp thuộc tính không khóa xác định một phần khóa hay xác định thuộc tính khác trong quan hệ có nhiều khóa dự tuyển. Toàn bộ 29 quan hệ của lược đồ đạt BCNF: các bảng có khóa chính đơn thì mọi phụ thuộc hàm đều xuất phát từ khóa chính hoặc từ khóa dự tuyển tương đương; các bảng có khóa ghép chỉ có các phụ thuộc hàm đầy đủ vào cặp khóa; các thuộc tính snapshot giá và tổng chốt kỳ phụ thuộc trực tiếp vào khóa của chứng từ chứ không qua bảng khác.

#### 3.1.2 Tiến hóa lược đồ từ 15 bảng lên 26 bảng và 29 bảng

Lược đồ EVO Laundry không được thiết kế một lần rồi cố định, mà tiến hóa qua ba mốc gắn với sự mở rộng nghiệp vụ thực tế của tiệm:

| Mốc | Quy mô | Nội dung tiến hóa chính | Ý nghĩa thiết kế |
| --- | --- | --- | --- |
| Phiên bản đầu | 15 bảng | Tập trung các thực thể lõi: khách hàng, nhóm/dịch vụ, đơn giặt và chi tiết, nhân viên, giao nhận, nhà cung cấp và vật tư | Chứng minh luồng bán hàng cơ bản và kiểm soát khối lượng sau giặt; chưa tách vòng đời ca, đồ tồn, ưu đãi và công nợ B2B |
| Mở rộng 26 bảng | 26 bảng | Bổ sung các phân hệ ca làm việc và đối soát két, nhập/sử dụng vật tư, sự cố bồi thường, khuyến mãi, đồ tồn quá hạn và thanh lý, đặt lịch online, đánh giá dịch vụ, hợp đồng và bảng kê công nợ B2B, chi phí vận hành | Tách các quan hệ nhiều-nhiều, loại bỏ cột dẫn xuất và đưa logic nghiệp vụ vào stored procedure/view/trigger |
| Phiên bản hiện hành | 29 bảng | Migration `role_flows_26_to_29.sql` bổ sung ba bảng `LICHSUGIAONHAN`, `SODIACHIKHACHHANG`, `DAIDIENB2B`; bổ sung cột và ràng buộc cho `DONGIATSAY`, `DATLICHONLINE`, `THANHLYDOTON`, `YEUCAUGIAONHAN` | Đáp ứng trọn vẹn dòng thời gian giao nhận, sổ địa chỉ nhiều địa chỉ, nhiều đại diện B2B, Kệ 2hand công khai ẩn danh và thu hộ COD theo ca |

Migration 26 → 29 được thiết kế theo nguyên tắc **giữ dữ liệu và số tiền chứng từ cũ**: trước khi thêm ràng buộc mới, migration thêm cột tạm cho phép `NULL`, backfill dữ liệu lịch sử từ các bảng hiện có (ví dụ lấy `GiaThanhLy` điền `GiaNiemYet` cho đồ đã bán thanh lý, lấy `MaLichSuGiaoNhan` sinh từ yêu cầu giao nhận cũ, lấy ca thanh toán điền `MaCaThuHoiCOD` cho lượt giao đã thu tiền mặt), sau đó mới thêm `CHECK`, khóa ngoại và filtered index. Ba bảng mới đều đạt BCNF:

- `LICHSUGIAONHAN` lưu từng sự kiện chuyển trạng thái của một yêu cầu giao nhận, có khóa chính kỹ thuật `MaLichSuGiaoNhan` và hai khóa ngoại tới `YEUCAUGIAONHAN`, `NHANVIEN`; nhờ đó một yêu cầu có thể có nhiều dòng lịch sử mà không lặp nhóm trong bảng yêu cầu.
- `SODIACHIKHACHHANG` tách danh sách địa chỉ của khách thành quan hệ con 1-n với `KHACHHANG`, có filtered unique index `UX_SODIACHI_MacDinh` bảo đảm mỗi khách có tối đa một địa chỉ mặc định (`LaMacDinh = 1`).
- `DAIDIENB2B` tách nhiều đại diện của một hợp đồng B2B, có filtered unique index `UX_DAIDIENB2B_HoatDong` bảo đảm trong cùng hợp đồng không trùng số điện thoại của hai đại diện đang hoạt động, đồng thời lưu lịch sử thu hồi quyền đại diện.

Sau khi hoàn tất migration, lược đồ đạt 29 bảng, 255 cột và 42 khóa ngoại. Việc bổ sung cột vào bảng hiện có cũng tuân thủ chuẩn hóa: `YEUCAUGIAONHAN` thêm các cột nghiệp vụ giao nhận và COD đều phụ thuộc trực tiếp vào `MaYeuCauGiaoNhan`; `THANHLYDOTON` thêm thông tin niêm yết Kệ 2hand và trạng thái bán đều phụ thuộc trực tiếp vào `MaThanhLy`; `DATLICHONLINE` thêm `LyDoHuy`, `NguoiHuy` phụ thuộc vào lịch đặt; `DONGIATSAY` thêm `ViTriKeLuuKho` phụ thuộc vào đơn.

### 3.2 Bảng phụ thuộc hàm và bảy tình huống phân rã chuẩn hóa

Với mỗi quan hệ `R`, phụ thuộc hàm `X → Y` nghĩa là hai bộ dữ liệu có cùng giá trị trên tập thuộc tính `X` thì bắt buộc có cùng giá trị trên `Y`. Khóa chính (hoặc khóa dự tuyển) luôn xác định mọi thuộc tính còn lại. Bảng 3.1 tóm tắt khóa chính, các phụ thuộc hàm tiêu biểu và kết luận dạng chuẩn cho cả 29 quan hệ; các khóa ngoại không tạo phụ thuộc hàm trong nội bộ quan hệ mà chỉ tham chiếu sang quan hệ khác.

| Quan hệ | Khóa chính / khóa dự tuyển | Phụ thuộc hàm tiêu biểu | Dạng chuẩn |
| --- | --- | --- | --- |
| `NHOMDICHVU` | `NhomDichVu` | `NhomDichVu → DonViTinh` | BCNF |
| `DICHVU` | `MaDichVu` | `MaDichVu → NhomDichVu, TenDichVu, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung` | BCNF |
| `NHANVIEN` | `MaNhanVien`; dự tuyển `SoCCCD`, `SoDienThoai`, `TenDangNhap` | Mỗi khóa dự tuyển xác định toàn bộ thuộc tính còn lại | BCNF |
| `CA` | `MaCa` | `MaCa → TenCa, GioBatDau, GioKetThuc` | BCNF |
| `CALAMVIEC` | `MaCaLamViec`; dự tuyển `(MaNhanVien, MaCa, NgayLamViec)` | `MaCaLamViec → toàn bộ thuộc tính`; `(MaNhanVien, MaCa, NgayLamViec) → GioVao, GioRa, TrangThaiCong, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, GhiChu` | BCNF |
| `NHATKYTHAOTAC` | `MaNhatKy` | `MaNhatKy → ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien` | BCNF |
| `KHACHHANG` | `MaKhachHang`; `SoDienThoai` duy nhất khi khác rỗng | `MaKhachHang → HoTen, SoDienThoai, DiaChi, GhiChu, LoaiKhachHang, MaSoThue, Email, DiemTichLuy` | BCNF |
| `SODIACHIKHACHHANG` | `MaDiaChi` | `MaDiaChi → MaKhachHang, NhanDiaChi, DiaChiChiTiet, GhiChuDiaChi, LaMacDinh, NgayTao` | BCNF |
| `KHUYENMAI` | `MaKhuyenMai`; dự tuyển `MaCode` | `MaKhuyenMai → toàn bộ thuộc tính`; `MaCode → toàn bộ thuộc tính` | BCNF |
| `DONGIATSAY` | `MaDonGiat`; `MaTraCuu`, `MaIdempotency` duy nhất khi khác rỗng | `MaDonGiat → toàn bộ thuộc tính` | BCNF |
| `CHITIETDONGIAT` | `(MaDonGiat, MaDichVu)` | `(MaDonGiat, MaDichVu) → SoLuong, DonGiaApDung, MucGiaToiThieuApDung` | BCNF |
| `YEUCAUGIAONHAN` | `MaYeuCauGiaoNhan` | `MaYeuCauGiaoNhan → toàn bộ thuộc tính` | BCNF |
| `LICHSUGIAONHAN` | `MaLichSuGiaoNhan` | `MaLichSuGiaoNhan → MaYeuCauGiaoNhan, TrangThaiTruoc, TrangThaiSau, LyDo, ThoiGianHenLaiDeXuat, GhiChu, MaNhanVienThucHien, ThoiDiemCapNhat` | BCNF |
| `NHACUNGCAP` | `MaNhaCungCap` | `MaNhaCungCap → TenNhaCungCap, SoDienThoai, DiaChi, GhiChu` | BCNF |
| `VATTU` | `MaVatTu` | `MaVatTu → TenVatTu, DonViTinh, SoLuongTon, MucTonToiThieu` | BCNF |
| `PHIEUNHAPVATTU` | `MaPhieuNhap` | `MaPhieuNhap → ThoiDiemNhap, TrangThaiDuyet, MaNhaCungCap` | BCNF |
| `CHITIETPHIEUNHAP` | `(MaVatTu, MaPhieuNhap)` | `(MaVatTu, MaPhieuNhap) → SoLuongNhap, DonGiaNhap` | BCNF |
| `SUDUNGVATTU` | `MaLanSuDung` | `MaLanSuDung → MaVatTu, MaNhanVien, SoLuongXuatDung, ThoiDiemCapNhat` | BCNF |
| `SUCOBOITHUONG` | `MaSuCo` | `MaSuCo → MaDonGiat, HangMucHuHong, MoTaNguyenNhan, MucTienBoiThuong, ThoiDiemGhiNhan, TrangThaiXuLy` | BCNF |
| `GIAHANLUUKHO` | `MaGiaHan` | `MaGiaHan → MaDonGiat, TuNgay, DenNgay, PhiLuuKho, PhuongThucThanhToan, TrangThaiThanhToan, KenhYeuCau, ThoiDiemTao, MaCaLamViec, MaNhanVien, GhiChu` | BCNF |
| `THANHLYDOTON` | `MaThanhLy`; dự tuyển `MaDonGiat` | `MaThanhLy → toàn bộ thuộc tính`; `MaDonGiat → toàn bộ thuộc tính` | BCNF |
| `DATLICHONLINE` | `MaDatLich`; `MaDonGiat` duy nhất khi khác rỗng | `MaDatLich → toàn bộ thuộc tính` | BCNF |
| `DANHGIADICHVU` | `MaDanhGia`; dự tuyển `MaDonGiat` | `MaDanhGia → toàn bộ thuộc tính`; `MaDonGiat → toàn bộ thuộc tính` | BCNF |
| `HOPDONGB2B` | `MaHopDong`; dự tuyển `SoHopDong` | `MaHopDong → toàn bộ thuộc tính`; `SoHopDong → toàn bộ thuộc tính` | BCNF |
| `DAIDIENB2B` | `MaDaiDien` | `MaDaiDien → MaHopDong, HoTen, SoDienThoai, TrangThai, NgayCapQuyen` | BCNF |
| `DONGIATB2B` | `MaDonGiat` | `MaDonGiat → MaHopDong` | BCNF |
| `BANGKECONGNOB2B` | `MaBangKe` | `MaBangKe → MaHopDong, TuNgay, DenNgay, SoDonTrongKy, TongTienDichVu, TongPhiGiaoNhan, HanThanhToan, ThoiDiemChot, MaNhanVienChot, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, MaCaLamViec, MaNhanVienThu, GhiChu` | BCNF |
| `CHITIETBANGKEB2B` | `MaDonGiat` | `MaDonGiat → MaBangKe` | BCNF |
| `CHIPHIVANHANH` | `MaChiPhi`; `SoChungTu` duy nhất khi khác rỗng | `MaChiPhi → NhomChiPhi, TenKhoanChi, SoTien, NgayChi, PhuongThucChi, SoChungTu, GhiChu, MaNhanVienGhiNhan, ThoiDiemTao` | BCNF |

#### 3.2.1 Tách `NHOMDICHVU` khỏi `DICHVU` để loại phụ thuộc bắc cầu

Trước khi chuẩn hóa, bảng dịch vụ có thể lưu đồng thời `MaDichVu`, `TenDichVu`, `NhomDichVu`, `DonViTinh`, `DonGiaNiemYet`, `MucGiaToiThieu`, `NgayHieuLuc`, `TrangThaiApDung`. Khi đó tồn tại chuỗi phụ thuộc hàm `MaDichVu → NhomDichVu → DonViTinh`: `DonViTinh` không phụ thuộc trực tiếp vào khóa `MaDichVu` mà phụ thuộc bắc cầu qua `NhomDichVu`. Hệ quả là nếu muốn đổi đơn vị của nhóm `Là hơi` từ `Chiếc` sang đơn vị khác, phải sửa toàn bộ các dòng dịch vụ thuộc nhóm; nếu cập nhật thiếu sẽ xảy ra dữ liệu không nhất quán giữa cùng một nhóm (dị giá theo đơn vị). Lược đồ hiện hành phân rã thành `NHOMDICHVU(NhomDichVu, DonViTinh)` và `DICHVU(MaDichVu, NhomDichVu, TenDichVu, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung)`. Phép phân rã bảo toàn thông tin vì `NhomDichVu` là khóa của `NHOMDICHVU`; mọi truy vấn đọc lại đơn vị tính thực hiện qua view `vw_DichVu` nối hai bảng. Ràng buộc `CK_NHOMDICHVU_DonViTinh` giới hạn đơn vị chỉ là `N'Kg'` hoặc `N'Chiếc'`, còn `DICHVU` chỉ còn khóa ngoại `NhomDichVu` tham chiếu `NHOMDICHVU`; mọi phụ thuộc không tầm thường trong hai quan hệ đều xuất phát từ khóa chính nên đạt BCNF.

#### 3.2.2 Tách `DONGIATB2B` và `CHITIETBANGKEB2B` khỏi đơn và bảng kê

Nếu gộp quan hệ hợp đồng B2B, đơn giặt B2B và bảng kê công nợ vào cùng một bảng hoặc lưu danh sách mã đơn trong một cột của bảng kê, dữ liệu sẽ vi phạm 1NF (danh sách nhiều giá trị) hoặc lặp lại thông tin hợp đồng, hạn mức, kỳ chốt cho từng đơn. Lược đồ tách thành hai quan hệ độc lập có khóa chính là `MaDonGiat`: `DONGIATB2B(MaDonGiat, MaHopDong)` lưu quan hệ 0..1 giữa đơn và hợp đồng B2B, còn `CHITIETBANGKEB2B(MaDonGiat, MaBangKe)` lưu quan hệ 0..1 giữa đơn và bảng kê đã chốt. Cả hai bảng đều có `MaDonGiat` vừa là khóa chính vừa là khóa ngoại tham chiếu `DONGIATSAY`, đồng thời có khóa ngoại tham chiếu `HOPDONGB2B` hoặc `BANGKECONGNOB2B`. Cách tách này bảo đảm mỗi đơn chỉ thuộc tối đa một hợp đồng và tối đa một bảng kê, không cần cột danh sách, không lặp thông tin bảng kê; phép nối lại không mất dữ liệu nhờ phép nối theo khóa `MaDonGiat`. View `vw_DonGiatSay_Nguon` tổng hợp thông tin B2B khi cần đọc.

#### 3.2.3 Tách danh mục `CA` khỏi `CALAMVIEC`

Trước khi tách, mỗi phiên làm việc có thể lưu `MaCaLamViec`, `TenCa`, `GioBatDau`, `GioKetThuc` cùng `MaNhanVien`, `NgayLamViec`. Khi đó `TenCa`, `GioBatDau`, `GioKetThuc` phụ thuộc bắc cầu vào khóa phiên thông qua `MaCa`: `MaCaLamViec → MaCa → TenCa, GioBatDau, GioKetThuc`. Nếu đổi giờ của Ca Tối, phải sửa tất cả các phiên làm việc đã có; nếu sửa sót sẽ có hai phiên cùng mã ca nhưng khác giờ, làm sai lệch tính phút đi trễ và đối soát. Lược đồ tách thành `CA(MaCa, TenCa, GioBatDau, GioKetThuc)` và `CALAMVIEC(MaCaLamViec, NgayLamViec, MaCa, MaNhanVien, GioVao, GioRa, TrangThaiCong, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, GhiChu)`. Phép phân rã bảo toàn vì `MaCa` là khóa của `CA`; view `vw_ChamCongCa` nối lại để tính `SoPhutDiTre` bằng `DATETIME2FROMPARTS` từ ngày làm việc và giờ bắt đầu ca. Ba giờ ca chuẩn trong dữ liệu mẫu là `07:00–12:00`, `12:00–17:00` và `17:00–22:00`.

#### 3.2.4 Loại bỏ các cột dẫn xuất khỏi bảng nguồn

Nguyên tắc của lược đồ là không lưu các cột có thể suy ra ổn định từ dữ liệu nguồn khác qua công thức, vì chúng tạo phụ thuộc hàm ngoài khóa và dễ lệch khi dữ liệu nguồn thay đổi. Cụ thể, `CHITIETDONGIAT` không lưu `ThanhTien` mà tính bằng `fn_TinhThanhTienDong`; `DONGIATSAY` không lưu `TongTienDichVu`, `TongPhiGiaoNhan`, `TongTienThanhToan`, `ConChoCanKg` mà tính bằng `fn_TinhTongTienDichVu`, `fn_TinhTongPhiGiaoNhan`, `fn_TinhTongThanhToan` và `fn_TinhTienDonGiat_ITVF`; `HOPDONGB2B` không lưu công nợ hiện tại hay hạn mức còn lại mà đọc từ `vw_HopDongB2B_CongNo`; `BANGKECONGNOB2B` không lưu `ConNo`, `SoNgayQuaHan` mà đọc từ `vw_BangKeCongNoB2B`; `CALAMVIEC` không lưu `SoPhutDiTre` mà đọc từ `vw_ChamCongCa`; `NHANVIEN` không lưu các cột lương tháng mà đọc từ `vw_BangLuongThang`; báo cáo doanh thu và lợi nhuận không nằm trên bảng nguồn mà đọc từ `vw_BaoCaoPnLThang` và `vw_DoiSoatCaLamViec`.

Có hai nhóm giá trị được phép lưu như **snapshot chứng từ** chứ không coi là cột dẫn xuất thừa: (a) `DonGiaApDung`, `MucGiaToiThieuApDung` trong `CHITIETDONGIAT` và `DiemSuDung`, `SoTienGiam` trong `DONGIATSAY` – là dữ liệu lịch sử tại thời điểm bán, không thể tính lại bằng bảng giá hiện hành; (b) `SoDonTrongKy`, `TongTienDichVu`, `TongPhiGiaoNhan` trong `BANGKECONGNOB2B` – là tổng chốt của một chứng từ kế toán đã phát hành, phải đóng băng để đối chiếu với bản gửi khách và không được thay đổi khi đơn bị sửa trạng thái sau đó. Nhờ vậy lược đồ đạt BCNF mà vẫn bảo toàn khả năng tái lập chứng từ lịch sử.

#### 3.2.5 Tách `LICHSUGIAONHAN` khỏi `YEUCAUGIAONHAN`

`YEUCAUGIAONHAN` chỉ lưu trạng thái hiện tại của một lượt giao nhận (`TrangThaiGiaoNhan`), trong khi nghiệp vụ cần ghi vết mọi lần chuyển trạng thái như `Đã nhận lượt`, `Đang thực hiện`, `Đã lấy đồ`, `Giao thành công`, `Giao thất bại`, `Đã hủy` kèm lý do, nhân viên thực hiện và thời điểm. Nếu lưu lịch sử bằng nhiều cột lặp lại trên cùng dòng yêu cầu hoặc gộp danh sách trạng thái vào một cột thì vi phạm 1NF và gây dư thừa. Migration 26 → 29 tách sang `LICHSUGIAONHAN(MaLichSuGiaoNhan, MaYeuCauGiaoNhan, TrangThaiTruoc, TrangThaiSau, LyDo, ThoiGianHenLaiDeXuat, GhiChu, MaNhanVienThucHien, ThoiDiemCapNhat)`. Bảng mới có khóa chính kỹ thuật tăng tự động `MaLichSuGiaoNhan` (bigint identity), hai khóa ngoại tới `YEUCAUGIAONHAN` và `NHANVIEN`, ràng buộc `CK_LSGN_LyDo` yêu cầu khi `TrangThaiSau = N'Giao thất bại'` thì phải có `LyDo`, và index `IX_LICHSUGIAONHAN_YeuCau_ThoiDiem` phục vụ truy vết theo thời gian. Mỗi quan hệ chỉ chứa thuộc tính phụ thuộc đầy đủ vào khóa của mình nên đạt BCNF; tổ tiên của mỗi yêu cầu vẫn được tái dựng bằng phép nối qua `MaYeuCauGiaoNhan`.

#### 3.2.6 Tách `SODIACHIKHACHHANG` khỏi `KHACHHANG`

Trước khi mở rộng, thông tin địa chỉ giao nhận của khách chủ yếu nằm trong một cột `DiaChi` trên `KHACHHANG`; mỗi khách chỉ có một địa chỉ nên không đáp ứng được nhu cầu lưu nhiều địa chỉ (nhà riêng, chỗ làm, ký túc xá, địa chỉ nhận đồ của người thân) hoặc dùng lại địa chỉ cũ. Nếu lặp nhiều dòng khách cho cùng số điện thoại thì vi phạm khóa duy nhất và tạo dư thừa thông tin khách. Lược đồ bổ sung `SODIACHIKHACHHANG(MaDiaChi, MaKhachHang, NhanDiaChi, DiaChiChiTiet, GhiChuDiaChi, LaMacDinh, NgayTao)` với khóa ngoại `MaKhachHang → KHACHHANG`. Quan hệ đạt BCNF vì khóa chính đơn `MaDiaChi` xác định toàn bộ thuộc tính; filtered index `UX_SODIACHI_MacDinh` với điều kiện `LaMacDinh = 1` bảo đảm mỗi khách có tối đa một địa chỉ mặc định. Cột `KHACHHANG.DiaChi` được giữ như thông tin địa chỉ liên hệ trên hồ sơ khách, còn nghiệp vụ giao nhận và đặt lịch có thể chọn địa chỉ chi tiết từ sổ địa chỉ qua `sp_LuuSoDiaChiKhachHang`; không lưu danh sách địa chỉ dạng chuỗi trong một cột.

#### 3.2.7 Tách `DAIDIENB2B` khỏi `HOPDONGB2B`

Trên văn bản hợp đồng, `HOPDONGB2B` có các trường `NguoiDaiDien` và `SoDienThoaiLienHe` để ghi người ký hoặc người liên hệ chính. Tuy nhiên một doanh nghiệp có thể cử nhiều đại diện được phép truy cập cổng tra cứu công nợ, một người có thể bị thu hồi quyền và người khác thay thế theo thời gian. Nếu gộp danh sách đại diện vào bảng hợp đồng dưới dạng nhiều cột hoặc chuỗi thì vi phạm 1NF, không thể truy vấn theo số điện thoại của đại diện và không lưu được lịch sử thu hồi quyền. Lược đồ tách `DAIDIENB2B(MaDaiDien, MaHopDong, HoTen, SoDienThoai, TrangThai, NgayCapQuyen)` với khóa ngoại `MaHopDong → HOPDONGB2B`. Quan hệ đạt BCNF vì `MaDaiDien` xác định toàn bộ thuộc tính; filtered unique index `UX_DAIDIENB2B_HoatDong` trên `(MaHopDong, SoDienThoai)` với điều kiện `TrangThai = N'Đang hoạt động'` chặn hai đại diện đang hoạt động trùng số điện thoại trong cùng một hợp đồng, còn index `IX_DAIDIENB2B_SoDienThoai` hỗ trợ tra cứu khi xác thực đại diện. Hai trường người đại diện trên `HOPDONGB2B` được hiểu là thông tin pháp lý trên hợp đồng, còn quyền truy cập hệ thống được kiểm soát duy nhất qua `DAIDIENB2B` đang hoạt động, qua đó chống IDOR giữa các doanh nghiệp.

### 3.3 Vì sao các cột snapshot lịch sử không vi phạm BCNF

Trong cơ sở dữ liệu giao dịch, có sự khác biệt căn bản giữa **giá hiện hành** và **giá đã áp dụng cho một giao dịch lịch sử**. Giá hiện hành nằm ở `DICHVU.DonGiaNiemYet` và `DICHVU.MucGiaToiThieu`, phụ thuộc vào khóa `MaDichVu`; còn giá đã áp dụng nằm ở `CHITIETDONGIAT.DonGiaApDung` và `MucGiaToiThieuApDung`, phụ thuộc vào khóa dòng chi tiết `(MaDonGiat, MaDichVu)`. Điều này có nghĩa là trên toàn quan hệ `CHITIETDONGIAT`, thuộc tính `DonGiaApDung` **không** phụ thuộc hàm vào riêng `MaDichVu`: cùng một dịch vụ `DV_AQ_GIAT` có thể có giá `7.000đ` trong đơn năm 2025 và giá khác trong đơn năm 2026 nếu bảng giá thay đổi. Vì vậy, các phụ thuộc hàm không tầm thường của quan hệ chỉ xuất phát từ khóa ghép `(MaDonGiat, MaDichVu)`, thỏa mãn điều kiện BCNF. Nếu đưa `DonGiaNiemYet` hiện tại từ `DICHVU` vào `CHITIETDONGIAT` thay cho snapshot, mới chính là tạo ra thuộc tính phụ thuộc bắc cầu và làm sai lệch lịch sử.

Lập luận tương tự áp dụng cho các cột snapshot khác trong lược đồ:

| Cột snapshot | Quan hệ và khóa xác định | Phụ thuộc hàm đúng | Ý nghĩa lịch sử |
| --- | --- | --- | --- |
| `DonGiaApDung`, `MucGiaToiThieuApDung` | `CHITIETDONGIAT`, khóa `(MaDonGiat, MaDichVu)` | `(MaDonGiat, MaDichVu) → SoLuong, DonGiaApDung, MucGiaToiThieuApDung` | Giá và sàn tại thời điểm lập đơn; không phụ thuộc bảng giá hiện hành |
| `SoTienGiam`, `DiemSuDung`, `MaKhuyenMai` | `DONGIATSAY`, khóa `MaDonGiat` | `MaDonGiat → MaKhuyenMai, SoTienGiam, DiemSuDung, ...` | Khuyến mãi và điểm đã quyết toán cho đơn; không tính lại theo số dư điểm hay chương trình hiện tại |
| `SoTienThuHo` | `YEUCAUGIAONHAN`, khóa `MaYeuCauGiaoNhan` | `MaYeuCauGiaoNhan → SoTienThuHo, PhiGiaoNhan, ...` | Số tiền COD ấn định khi tạo lượt giao; không bị đổi thành 0 sau khi đơn được thanh toán |
| `SoDonTrongKy`, `TongTienDichVu`, `TongPhiGiaoNhan` | `BANGKECONGNOB2B`, khóa `MaBangKe` | `MaBangKe → MaHopDong, TuNgay, DenNgay, SoDonTrongKy, TongTienDichVu, TongPhiGiaoNhan, ...` | Tổng chốt kỳ của bảng kê đã phát hành; phải bất biến để đối chiếu công nợ |
| `GiaNiemYet`, `GiaThanhLy` | `THANHLYDOTON`, khóa `MaThanhLy` | `MaThanhLy → MaDonGiat, GiaNiemYet, GiaThanhLy, PhuongThucThanhToan, ...` | Giá niêm yết và giá bán thực tế của đồ thanh lý tại thời điểm xử lý |
| `PhiLuuKho` | `GIAHANLUUKHO`, khóa `MaGiaHan` | `MaGiaHan → MaDonGiat, TuNgay, DenNgay, PhiLuuKho, ...` | Phí của từng kỳ gia hạn đã tạo; không thay đổi khi số ngày lưu thực tế tăng thêm |

Có thể thấy các snapshot không tạo phụ thuộc hàm bắc cầu ra ngoài khóa vì chúng không được suy ra từ một thuộc tính không khóa khác bên trong cùng quan hệ, mà là **thuộc tính sự kiện** (event attribute) của chính giao dịch hoặc chứng từ. Chúng chỉ trở nên dư thừa nếu bị hiểu nhầm là bản sao của dữ liệu hiện hành ở bảng khác. Trong mô hình này, `DICHVU` và `CHITIETDONGIAT` mô tả hai không gian thời gian khác nhau: danh mục hiện hành và chứng từ lịch sử; view `vw_DonGiatSay_Nguon`, `vw_ChiTietDonGiat_ThanhTien` và `vw_HopDongB2B_CongNo` kết hợp đúng loại dữ liệu cần thiết cho từng nghiệp vụ. Trigger bảo vệ bất biến snapshot (`50970`, `50974`, `50975`, `50978`) bảo đảm các thuộc tính này không bị sửa sau khi chứng từ đã phát hành, nhờ đó vừa giữ được BCNF vừa bảo toàn tính kiểm toán của dữ liệu.

### 3.4 Sáu cụm ERD và giải thích khóa ngoại

Để sơ đồ ERD của 29 bảng đủ rõ khi in ấn, lược đồ được chia thành 6 cụm theo miền nghiệp vụ. Mỗi cụm gồm các bảng ruột (internal) và một số bảng tham chiếu ngoài (external) cần thiết để đọc khóa ngoại. Tổng số khóa ngoại được phân bổ theo cụm là 4 + 7 + 5 + 6 + 9 + 11 = 42, khớp với toàn bộ 42 khóa ngoại của lược đồ. Các quan hệ 1-n được hiểu theo chiều từ bảng cha (khóa được tham chiếu) sang bảng con (chứa khóa ngoại); ký hiệu `0..1` biểu thị khóa ngoại cho phép `NULL`. Một số khóa ngoại trỏ tới bảng ngoài phạm vi vẽ của cụm (như `NHANVIEN` hay `CALAMVIEC`) được giải thích trong phần chữ và ghi chú dưới hình.

#### 3.4.1 Cụm 1 — Danh mục dịch vụ, nhân sự, ca làm việc và nhật ký

Cụm 1 gồm 6 bảng `NHOMDICHVU`, `DICHVU`, `NHANVIEN`, `CA`, `CALAMVIEC` và `NHATKYTHAOTAC`. Đây là cụm danh mục nền, chứa 4 khóa ngoại nội cụm: `DICHVU.NhomDichVu → NHOMDICHVU.NhomDichVu` (một nhóm có nhiều dịch vụ), `CALAMVIEC.MaCa → CA.MaCa` (một ca chuẩn có nhiều phiên làm việc), `CALAMVIEC.MaNhanVien → NHANVIEN.MaNhanVien` (một nhân viên có nhiều phiên làm việc) và `NHATKYTHAOTAC.MaNhanVien → NHANVIEN.MaNhanVien` (một nhân viên ghi nhiều dòng nhật ký). Quan hệ `NHANVIEN` còn được 12 khóa ngoại từ các cụm khác tham chiếu tới nhưng không vẽ lặp trong cụm này. Bảng `NHOMDICHVU` chỉ có 2 cột `(NhomDichVu, DonViTinh)` thể hiện bước tách chuẩn hóa 3NF; `CALAMVIEC` mang filtered unique index `UX_CALAMVIEC_ChiMotCaDangMo` bảo đảm toàn cửa hàng có tối đa một ca két đang mở.

<!-- ERD_CLUSTER_1 -->

#### 3.4.2 Cụm 2 — Khách hàng, sổ địa chỉ, khuyến mãi và đơn giặt POS

Cụm 2 gồm 5 bảng `KHACHHANG`, `SODIACHIKHACHHANG`, `KHUYENMAI`, `DONGIATSAY`, `CHITIETDONGIAT` và 3 bảng tham chiếu ngoài `DICHVU`, `NHANVIEN`, `CALAMVIEC`. Các khóa ngoại của cụm gồm: `SODIACHIKHACHHANG.MaKhachHang → KHACHHANG.MaKhachHang` (một khách có nhiều địa chỉ, tối đa một địa chỉ mặc định); `DONGIATSAY.MaKhachHang → KHACHHANG.MaKhachHang` (một khách có nhiều đơn); `DONGIATSAY.MaKhuyenMai → KHUYENMAI.MaKhuyenMai` (0..1 khuyến mãi trên mỗi đơn); `DONGIATSAY.MaNhanVien → NHANVIEN.MaNhanVien` (nhân viên lập đơn); `DONGIATSAY.MaCaLamViec → CALAMVIEC.MaCaLamViec` (phiên làm việc ghi nhận thanh toán); `CHITIETDONGIAT.MaDonGiat → DONGIATSAY.MaDonGiat` và `CHITIETDONGIAT.MaDichVu → DICHVU.MaDichVu` (mỗi đơn có nhiều dòng dịch vụ, mỗi dòng trỏ một dịch vụ). Bảng `DONGIATSAY` là đầu đơn, lưu snapshot khuyến mãi `SoTienGiam`, `DiemSuDung`; `CHITIETDONGIAT` dùng khóa ghép `(MaDonGiat, MaDichVu)` và là nơi duy nhất lưu `DonGiaApDung`, `MucGiaToiThieuApDung`.

<!-- ERD_CLUSTER_2 -->

#### 3.4.3 Cụm 3 — Giao nhận hai chiều và dòng thời gian shipper

Cụm 3 gồm 2 bảng ruột `YEUCAUGIAONHAN`, `LICHSUGIAONHAN` và 3 bảng tham chiếu ngoài `DONGIATSAY`, `NHANVIEN`, `CALAMVIEC`. Các khóa ngoại gồm: `YEUCAUGIAONHAN.MaDonGiat → DONGIATSAY.MaDonGiat` (một đơn có thể có nhiều lượt giao nhận; mỗi lượt thuộc đúng một đơn); `YEUCAUGIAONHAN.MaNhanVien → NHANVIEN.MaNhanVien` (0..1 shipper được phân công); `YEUCAUGIAONHAN.MaCaThuHoiCOD → CALAMVIEC.MaCaLamViec` (0..1 ca thu hộ COD, bắt buộc có giá trị khi đã thu COD theo ràng buộc `CK_YCGN_MocCOD`); `LICHSUGIAONHAN.MaYeuCauGiaoNhan → YEUCAUGIAONHAN.MaYeuCauGiaoNhan` (một yêu cầu có nhiều sự kiện lịch sử) và `LICHSUGIAONHAN.MaNhanVienThucHien → NHANVIEN.MaNhanVien` (nhân viên thực hiện sự kiện). Quan hệ 1-n giữa yêu cầu và lịch sử cho phép tái dựng toàn bộ hành trình giao nhận mà không lặp trạng thái trên bảng yêu cầu; `LICHSUGIAONHAN` có khóa chính `MaLichSuGiaoNhan` kiểu `BIGINT IDENTITY`.

<!-- ERD_CLUSTER_3 -->

#### 3.4.4 Cụm 4 — Kho vật tư, nhà cung cấp và sự cố bồi thường

Cụm 4 gồm 6 bảng ruột `NHACUNGCAP`, `VATTU`, `PHIEUNHAPVATTU`, `CHITIETPHIEUNHAP`, `SUDUNGVATTU`, `SUCOBOITHUONG` và 2 bảng tham chiếu ngoài `NHANVIEN`, `DONGIATSAY`. Các khóa ngoại gồm: `PHIEUNHAPVATTU.MaNhaCungCap → NHACUNGCAP.MaNhaCungCap` (một nhà cung cấp có nhiều phiếu nhập); `CHITIETPHIEUNHAP.MaPhieuNhap → PHIEUNHAPVATTU.MaPhieuNhap` và `CHITIETPHIEUNHAP.MaVatTu → VATTU.MaVatTu` (quan hệ nhiều-nhiều giữa phiếu nhập và vật tư, có thuộc tính `SoLuongNhap`, `DonGiaNhap`); `SUDUNGVATTU.MaVatTu → VATTU.MaVatTu` (một vật tư được sử dụng nhiều lần); `SUDUNGVATTU.MaNhanVien → NHANVIEN.MaNhanVien` (nhân viên ghi nhận sử dụng); `SUCOBOITHUONG.MaDonGiat → DONGIATSAY.MaDonGiat` (một đơn có thể phát sinh nhiều hồ sơ sự cố, tổng bồi thường bị khống chế ở 10 lần tổng tiền dịch vụ). Lưu ý `NHANVIEN` chỉ tham gia cụm qua `SUDUNGVATTU`; bảng `SUCOBOITHUONG` không có khóa ngoại trực tiếp tới nhân viên. Các ràng buộc và trigger khóa phiếu nhập đã duyệt (`50010`, `50011`, `50012`) cùng kiểm soát tồn kho (`50020`) bảo vệ tính toàn vẹn của chứng từ kho.

<!-- ERD_CLUSTER_4 -->

#### 3.4.5 Cụm 5 — Đồ tồn quá hạn ba lớp, Kệ 2hand và cổng khách hàng

Cụm 5 gồm 4 bảng ruột `GIAHANLUUKHO`, `THANHLYDOTON`, `DATLICHONLINE`, `DANHGIADICHVU` và 2 bảng tham chiếu ngoài `DONGIATSAY`, `KHACHHANG`. Các khóa ngoại trực tiếp gồm: `GIAHANLUUKHO.MaDonGiat → DONGIATSAY.MaDonGiat`, `THANHLYDOTON.MaDonGiat → DONGIATSAY.MaDonGiat`, `DATLICHONLINE.MaDonGiat → DONGIATSAY.MaDonGiat` (tất cả đều 0..1 hoặc 1..n tùy nghiệp vụ: một đơn có nhiều kỳ gia hạn, tối đa một bản ghi thanh lý và tối đa một lịch đặt gắn với đơn), và `DANHGIADICHVU.MaDonGiat → DONGIATSAY.MaDonGiat` với ràng buộc `UQ_DANHGIADICHVU_MaDonGiat` nên mỗi đơn chỉ có tối đa một đánh giá. Ngoài ra còn các khóa ngoại tới bảng ngoài phạm vi vẽ: `GIAHANLUUKHO.MaCaLamViec → CALAMVIEC`, `GIAHANLUUKHO.MaNhanVien → NHANVIEN`, `THANHLYDOTON.MaChuTiem → NHANVIEN`, `THANHLYDOTON.MaCaLamViec → CALAMVIEC`, `DATLICHONLINE.MaNhanVienXuLy → NHANVIEN`; các khóa ngoại này được ghi chú dưới sơ đồ. `KHACHHANG` được đưa vào như thực thể tham chiếu gián tiếp qua `DONGIATSAY.MaKhachHang` (một khách có nhiều đơn, từ đó có nhiều gia hạn, thanh lý, đánh giá); `DATLICHONLINE` không có khóa ngoại trực tiếp tới `KHACHHANG` vì lưu thông tin người đặt lịch tự do tại thời điểm đặt. View `vw_Ke2HandCongKhai` chỉ đọc các cột đã ẩn danh của `THANHLYDOTON` để bảo đảm Zero PII.

<!-- ERD_CLUSTER_5 -->

#### 3.4.6 Cụm 6 — Đối tác B2B, đại diện, công nợ và chi phí vận hành

Cụm 6 gồm 6 bảng ruột `HOPDONGB2B`, `DAIDIENB2B`, `DONGIATB2B`, `BANGKECONGNOB2B`, `CHITIETBANGKEB2B`, `CHIPHIVANHANH` và 2 bảng tham chiếu ngoài `KHACHHANG`, `DONGIATSAY`. Các khóa ngoại trong phạm vi hình gồm: `HOPDONGB2B.MaKhachHang → KHACHHANG.MaKhachHang` (một khách doanh nghiệp có thể có nhiều hợp đồng B2B); `DAIDIENB2B.MaHopDong → HOPDONGB2B.MaHopDong` (một hợp đồng có nhiều đại diện, filtered index `UX_DAIDIENB2B_HoatDong` chặn trùng số điện thoại đang hoạt động); `DONGIATB2B.MaDonGiat → DONGIATSAY.MaDonGiat` và `DONGIATB2B.MaHopDong → HOPDONGB2B.MaHopDong` (quan hệ 1-0..1 giữa đơn và hợp đồng B2B); `BANGKECONGNOB2B.MaHopDong → HOPDONGB2B.MaHopDong` (một hợp đồng có nhiều bảng kê kỳ); `CHITIETBANGKEB2B.MaBangKe → BANGKECONGNOB2B.MaBangKe` và `CHITIETBANGKEB2B.MaDonGiat → DONGIATB2B.MaDonGiat` (mỗi bảng kê gồm nhiều đơn, mỗi đơn thuộc tối đa một bảng kê). Các khóa ngoại tới bảng ngoài phạm vi vẽ gồm `BANGKECONGNOB2B.MaNhanVienChot → NHANVIEN`, `BANGKECONGNOB2B.MaNhanVienThu → NHANVIEN`, `BANGKECONGNOB2B.MaCaLamViec → CALAMVIEC` và `CHIPHIVANHANH.MaNhanVienGhiNhan → NHANVIEN`; `CHIPHIVANHANH` được đặt trong cụm này để phục vụ báo cáo chi phí, lương và P&L chung với dữ liệu B2B. Toàn bộ cụm hiện thực luồng hợp đồng → đơn ghi nợ → chốt bảng kê → thu tiền, đồng thời bảo vệ chứng từ bằng trigger `50971`–`50975`, `50977`, `50978`.

<!-- ERD_CLUSTER_6 -->

---

## Chương 4: Từ Điển Dữ Liệu Chi Tiết (29 Bảng · 255 Cột)

Chương này trình bày từ điển dữ liệu chi tiết cho toàn bộ **29 bảng · 255 cột** của CSDL `EVO_Laundry`, được nhóm thành 6 cụm nghiệp vụ tương ứng với sơ đồ ERD và thứ tự khởi tạo trong `database/01_create_database_and_tables.sql` (hợp nhất các nâng cấp ở `database/migrations/`). Với mỗi bảng, báo cáo nêu vai trò nghiệp vụ, khóa chính và quan hệ tham chiếu chính, sau đó liệt kê từng cột theo đúng thứ tự `ORDINAL_POSITION` trong SQL Server kèm kiểu dữ liệu, ràng buộc toàn vẹn (PK/FK/UQ/CK, chỉ mục lọc) và ý nghĩa nghiệp vụ. Số dòng dữ liệu được thống kê từ bộ dữ liệu mô phỏng TP. Huế phục vụ demo đồ án.

### 4.1 Cụm 1: Danh mục Dịch vụ, Nhân sự, Ca làm việc & Nhật ký (6 bảng)

#### 4.1.1 Bảng NHOMDICHVU (2 cột · 3 dòng dữ liệu)

`NHOMDICHVU` là bảng danh mục gốc tách thuộc tính đơn vị tính (`DonViTinh`) ra khỏi bảng `DICHVU` nhằm chuẩn hóa 3NF/BCNF, tránh lặp đơn vị tính cho từng dịch vụ. Mỗi nhóm dịch vụ được xác định bằng khóa chính `NhomDichVu` và quyết định duy nhất đơn vị tính áp dụng cho cả nhóm (`Kg` hoặc `Chiếc`). Bảng được tham chiếu bởi khóa ngoại `DICHVU.NhomDichVu` và là nền tảng cho quy tắc tính giá sàn tối thiểu theo đơn vị tính trong hàm `fn_TinhThanhTienDong`.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| NhomDichVu | NVARCHAR(30) | NOT NULL | PK | Tên nhóm dịch vụ giặt sấy (ví dụ: Áo quần, Chăn ga, Là hơi), đồng thời là khóa chính định danh nhóm và là đích tham chiếu của `DICHVU.NhomDichVu`. |
| DonViTinh | NVARCHAR(20) | NOT NULL | CK_NHOMDICHVU_DonViTinh: ∈ {N'Chiếc', N'Kg'} | Đơn vị tính chuẩn của nhóm dịch vụ: `Chiếc` áp dụng cho dịch vụ đếm số lượng ngay khi nhận (như Là hơi), `Kg` áp dụng cho dịch vụ cân khối lượng sau giặt và có mức giá sàn tối thiểu. |

#### 4.1.2 Bảng DICHVU (7 cột · 14 dòng dữ liệu)

`DICHVU` là danh mục dịch vụ giặt sấy, lưu giá niêm yết, mức giá sàn tối thiểu, ngày hiệu lực và trạng thái áp dụng của từng dịch vụ. Khóa chính `MaDichVu` định danh dịch vụ, còn khóa ngoại `NhomDichVu` tham chiếu `NHOMDICHVU` để kế thừa đơn vị tính. Bảng được tham chiếu từ `CHITIETDONGIAT.MaDichVu`; khi lập đơn, đơn giá và mức giá sàn được chép thành snapshot vào chi tiết đơn nên thay đổi giá ở đây không làm sai lệch chứng từ cũ.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaDichVu | VARCHAR(20) | NOT NULL | PK | Mã dịch vụ duy nhất (ví dụ: DV_GiatAo, DV_Laho). |
| NhomDichVu | NVARCHAR(30) | NOT NULL | FK → NHOMDICHVU.NhomDichVu (FK_DICHVU_NHOMDICHVU) | Nhóm dịch vụ mà dịch vụ thuộc về, quyết định đơn vị tính `Kg` hay `Chiếc` khi tính thành tiền. |
| TenDichVu | NVARCHAR(100) | NOT NULL | — | Tên hiển thị của dịch vụ trên bảng giá, hóa đơn và phiếu nhận đồ (ví dụ: Giặt áo quần, Chăn ga, Là hơi). |
| DonGiaNiemYet | DECIMAL(12,0) | NOT NULL | CK_DICHVU_DonGia: > 0 | Đơn giá niêm yết tính theo đơn vị tính của nhóm, dùng làm đơn giá mặc định khi lập đơn giặt sấy. |
| MucGiaToiThieu | DECIMAL(12,0) | NOT NULL · Mặc định: 0 | CK_DICHVU_GiaSan: ≥ 0 | Mức giá sàn tối thiểu cho một dòng dịch vụ; với nhóm tính theo `Kg`, thành tiền bằng `MAX(ROUND(SoLuong × Đơn giá, 0), MucGiaToiThieu)`. |
| NgayHieuLuc | DATE | NOT NULL · Mặc định: `CONVERT(date, sysdatetime())` | — | Ngày dịch vụ bắt đầu được áp dụng bảng giá và quy tắc tính tiền hiện hành. |
| TrangThaiApDung | NVARCHAR(30) | NOT NULL · Mặc định: N'Đang áp dụng' | CK_DICHVU_TrangThai: ∈ {N'Đang áp dụng', N'Ngừng áp dụng'} | Trạng thái cho phép đưa dịch vụ vào đơn mới hay không; dịch vụ `Ngừng áp dụng` vẫn được giữ để bảo toàn lịch sử chứng từ. |

#### 4.1.3 Bảng NHANVIEN (12 cột · 6 dòng dữ liệu)

`NHANVIEN` quản lý hồ sơ, tài khoản đăng nhập, vai trò và cơ chế trả lương/hưởng hoa hồng cho toàn bộ nhân sự của tiệm. Khóa chính `MaNhanVien` được tham chiếu rộng khắp bởi các bảng nghiệp vụ (đơn giặt, ca làm việc, phiếu nhập, sự cố, bảng kê B2B, chi phí, nhật ký). Ba ràng buộc `UNIQUE` trên `TenDangNhap`, `SoDienThoai` và `SoCCCD` đảm bảo định danh duy nhất cho đăng nhập và hồ sơ pháp lý của từng nhân viên.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaNhanVien | VARCHAR(20) | NOT NULL | PK | Mã nhân viên duy nhất (ví dụ: NV001). |
| HoTen | NVARCHAR(100) | NOT NULL | — | Họ và tên đầy đủ của nhân viên, hiển thị trên phiếu ca, bảng lương và chứng từ. |
| SoDienThoai | VARCHAR(15) | NOT NULL | UQ_NHANVIEN_SoDienThoai | Số điện thoại liên hệ duy nhất của nhân viên, cũng dùng để định danh khi phân công giao nhận. |
| SoCCCD | VARCHAR(20) | NOT NULL | UQ_NHANVIEN_SoCCCD | Số căn cước công dân duy nhất của nhân viên, phục vụ hồ sơ nhân sự và chứng từ lương. |
| TenDangNhap | VARCHAR(50) | NOT NULL | UQ_NHANVIEN_TenDangNhap | Tên tài khoản đăng nhập vào hệ thống (staff/shipper), duy nhất và không trùng lặp. |
| MatKhau | VARCHAR(255) | NOT NULL | — | Mật khẩu đã băm bằng bcrypt (không lưu mật khẩu thô), dùng xác thực khi đăng nhập. |
| VaiTro | NVARCHAR(30) | NOT NULL | CK_NHANVIEN_VaiTro: ∈ {N'Chủ tiệm', N'Nhân viên tại quầy', N'Nhân viên giao hàng'} | Vai trò nghiệp vụ quyết định phân quyền chức năng và không gian giao diện đăng nhập (staff/shipper). |
| TrangThaiLamViec | NVARCHAR(30) | NOT NULL · Mặc định: N'Đang làm việc' | CK_NHANVIEN_TrangThai: ∈ {N'Đang làm việc', N'Tạm khóa', N'Đã nghỉ việc'} | Trạng thái làm việc hiện tại; chỉ nhân viên `Đang làm việc` mới được mở ca và thực hiện giao dịch. |
| LuongCoBan | DECIMAL(14,0) | NOT NULL · Mặc định: 0 | CK_NHANVIEN_CauHinhLuong: ≥ 0 | Lương cứng hàng tháng, dùng làm thành phần cố định trong công thức tính bảng lương động `vw_BangLuongThang`. |
| DonGiaMoiCa | DECIMAL(12,0) | NOT NULL · Mặc định: 0 | CK_NHANVIEN_CauHinhLuong: ≥ 0 | Đơn giá trả cho mỗi ca làm việc thực tế, nhân với số ca làm để tính phần lương theo ca. |
| TyLeHoaHongDon | DECIMAL(5,2) | NOT NULL · Mặc định: 0 | CK_NHANVIEN_CauHinhLuong: 0–100 | Tỷ lệ phần trăm hoa hồng trên doanh thu đơn giặt do nhân viên lập và thu tiền, dùng tính tiền hoa hồng. |
| HoaHongMoiLuotShip | DECIMAL(12,0) | NOT NULL · Mặc định: 0 | CK_NHANVIEN_CauHinhLuong: ≥ 0 | Khoản hoa hồng trả cho mỗi lượt giao nhận hoàn thành của nhân viên giao hàng. |

#### 4.1.4 Bảng CA (4 cột · 3 dòng dữ liệu)

`CA` là danh mục 3 khung ca làm việc chuẩn của tiệm: Sáng (`07:00–12:00`), Chiều (`12:00–17:00`), Tối (`17:00–22:00`). Khóa chính `MaCa` được tham chiếu bởi `CALAMVIEC.MaCa`; kiểu dữ liệu `TIME(0)` chuẩn hóa giờ bắt đầu/kết thúc và ràng buộc `GioKetThuc > GioBatDau` bảo đảm mọi khung ca đều hợp lệ. Đây là bảng tham chiếu cho chấm công và đối soát két tiền mặt theo ca.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaCa | VARCHAR(10) | NOT NULL | PK | Mã ca làm việc (ví dụ: SANG, CHIEU, TOI), dùng định danh khung ca trong chấm công và đối soát. |
| TenCa | NVARCHAR(50) | NOT NULL | — | Tên gọi hiển thị của ca (Sáng, Chiều, Tối) trên giao diện và báo cáo chấm công. |
| GioBatDau | TIME(0) | NOT NULL | CK_CA_KhungGio: GioKetThuc > GioBatDau | Giờ bắt đầu khung ca làm việc chuẩn, làm mốc tính đi trễ khi chấm công vào ca. |
| GioKetThuc | TIME(0) | NOT NULL | CK_CA_KhungGio: GioKetThuc > GioBatDau | Giờ kết thúc khung ca làm việc chuẩn, làm mốc tính về sớm khi chấm công ra ca. |

#### 4.1.5 Bảng CALAMVIEC (12 cột · 1.785 dòng dữ liệu)

`CALAMVIEC` ghi nhận từng phiên trực ca của một nhân viên trong một ngày: giờ chấm công vào/ra, trạng thái đi trễ/về sớm và toàn bộ dữ liệu đối soát két tiền mặt của ca. Khóa chính `MaCaLamViec` được tham chiếu bởi `DONGIATSAY`, `YEUCAUGIAONHAN`, `GIAHANLUUKHO`, `THANHLYDOTON`, `BANGKECONGNOB2B`. Ràng buộc `UQ_CALAMVIEC_NV_Ca_Ngay` chống phân công trùng và chỉ mục lọc duy nhất `UX_CALAMVIEC_ChiMotCaDangMo` bảo đảm tại mọi thời điểm chỉ có đúng một ca đang mở két trên toàn tiệm.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaCaLamViec | VARCHAR(20) | NOT NULL | PK | Mã phiên ca làm việc duy nhất (ví dụ: CLV_2026_001), là khóa liên kết mọi giao dịch thuộc ca. |
| NgayLamViec | DATE | NOT NULL | UQ_CALAMVIEC_NV_Ca_Ngay (MaNhanVien, MaCa, NgayLamViec) | Ngày làm việc của phiên ca, kết hợp với mã ca và nhân viên để chống phân công trùng. |
| MaCa | VARCHAR(10) | NOT NULL | FK → CA.MaCa (FK_CALAMVIEC_CA); UQ_CALAMVIEC_NV_Ca_Ngay | Mã ca chuẩn (Sáng/Chiều/Tối) mà phiên làm việc này thuộc về. |
| MaNhanVien | VARCHAR(20) | NOT NULL | FK → NHANVIEN.MaNhanVien (FK_CALAMVIEC_NHANVIEN); UQ_CALAMVIEC_NV_Ca_Ngay | Nhân viên chịu trách nhiệm phiên ca, là người được ghi nhận doanh thu và đối soát két của ca đó. |
| GioVao | DATETIME2(0) | NULL | — | Thời điểm chấm công vào ca thực tế; được so với giờ bắt đầu ca chuẩn để tính số phút đi trễ. |
| GioRa | DATETIME2(0) | NULL | CK_CALAMVIEC_GioVaoRa: nếu có cả hai thì GioRa ≥ GioVao | Thời điểm chấm công ra ca thực tế, kết thúc phiên trực ca. |
| TrangThaiCong | NVARCHAR(30) | NOT NULL · Mặc định: N'Đúng giờ' | CK_CALAMVIEC_TrangThaiCong: ∈ {N'Đúng giờ', N'Đi trễ', N'Về sớm', N'Nghỉ có phép', N'Vắng mặt'} | Phân loại chấm công của phiên ca, làm cơ sở tính khấu trừ đi muộn/về sớm trong bảng lương tháng. |
| SoTienTheoSo | DECIMAL(14,0) | NOT NULL · Mặc định: 0 | CK_CALAMVIEC_SoTien: ≥ 0 | Tổng tiền mặt theo sổ (hệ thống tính từ các nguồn thu trong ca) dùng làm số kỳ vọng khi bàn giao két. |
| SoTienThucNhan | DECIMAL(14,0) | NULL | CK_CALAMVIEC_SoTien: nếu có thì ≥ 0 | Số tiền mặt thực tế đếm được khi bàn giao/chốt ca; chênh lệch so với sổ được dùng khấu trừ lương nhân viên. |
| ThoiGianBanGiao | DATETIME2(0) | NULL | CK_CALAMVIEC_KhongGiuKet: phải NULL khi TrangThaiChotCa = N'Không giữ két' | Thời điểm bàn giao két tiền mặt giữa ca kết thúc và ca/người kế tiếp. |
| TrangThaiChotCa | NVARCHAR(30) | NOT NULL · Mặc định: N'Đang mở' | CK_CALAMVIEC_TrangThaiChotCa: ∈ {N'Đang mở', N'Đã chốt ca', N'Đã đối soát', N'Không giữ két'}; UX_CALAMVIEC_ChiMotCaDangMo (lọc duy nhất trên trạng thái Đang mở) | Trạng thái vòng đời của két ca; chỉ mục lọc duy nhất bảo đảm không thể có hai ca cùng `Đang mở` đồng thời. |
| GhiChu | NVARCHAR(300) | NULL | — | Ghi chú phát sinh trong ca (lý do chênh lệch két, bàn giao muộn, sự cố vận hành). |

#### 4.1.6 Bảng NHATKYTHAOTAC (6 cột · 156 dòng dữ liệu)

`NHATKYTHAOTAC` là nhật ký kiểm toán (audit log) ghi lại các thao tác nghiệp vụ quan trọng được thực hiện bởi nhân viên, phục vụ truy vết khiếu nại và đối chiếu trách nhiệm. Khóa chính `MaNhatKy` là `BIGINT IDENTITY` tự tăng để nhận log liên tục mà không cần cấp phát mã thủ công. Cột `MaNhanVien` là khóa ngoại bắt buộc tới `NHANVIEN`; các trigger như `trg_DonGiatSay_NhatKyThaoTac` và thủ tục ghi nhận liên hệ quá hạn tự động chèn bản ghi vào bảng này.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaNhatKy | BIGINT | NOT NULL · IDENTITY | PK | Số thứ tự nhật ký tự tăng, định danh duy nhất mỗi bản ghi thao tác. |
| ThoiDiemThaoTac | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | — | Thời điểm xảy ra thao tác cần truy vết. |
| HanhDong | NVARCHAR(100) | NOT NULL | IX_NHATKYTHAOTAC_LienHeQuaHan (HanhDong, DoiTuongTacDong, ThoiDiemThaoTac) | Tên hành động được thực hiện (ví dụ: Lập đơn, Thanh toán, Duyệt phiếu nhập, Liên hệ quá hạn). |
| DoiTuongTacDong | NVARCHAR(100) | NOT NULL | IX_NHATKYTHAOTAC_LienHeQuaHan | Đối tượng bị tác động dưới dạng khóa nghiệp vụ (mã đơn, mã phiếu, mã nhân viên). |
| ChiTietThayDoi | NVARCHAR(1000) | NULL | — | Mô tả chi tiết nội dung trước/sau hoặc tham số thay đổi để phục vụ hậu kiểm. |
| MaNhanVien | VARCHAR(20) | NOT NULL | FK → NHANVIEN.MaNhanVien (FK_NKTT_NHANVIEN) | Nhân viên thực hiện thao tác, xác định trách nhiệm cá nhân đối với bản ghi. |

### 4.2 Cụm 2: Khách hàng, Sổ địa chỉ, Khuyến mãi & Đơn giặt POS (5 bảng)

#### 4.2.1 Bảng KHACHHANG (9 cột · 500 dòng dữ liệu)

`KHACHHANG` lưu hồ sơ khách hàng B2C (cá nhân) và đầu mối pháp lý của khách hàng B2B, phục vụ tra cứu đơn theo số điện thoại, tích điểm và xuất hóa đơn. Khóa chính `MaKhachHang` được tham chiếu bởi `DONGIATSAY`, `SODIACHIKHACHHANG` và `HOPDONGB2B`. Khách vãng lai không cung cấp số điện thoại được lưu `SoDienThoai = NULL` với `DiemTichLuy = 0`; ràng buộc `CK_KHACHHANG_VangLaiKhongDiem` và chỉ mục lọc duy nhất `UX_KHACHHANG_SoDienThoai` bảo đảm mỗi số điện thoại định danh một khách duy nhất còn khách vãng lai không tích điểm.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaKhachHang | VARCHAR(20) | NOT NULL | PK | Mã khách hàng duy nhất (ví dụ: KH001), dùng làm khóa ngoại trong đơn giặt, sổ địa chỉ và hợp đồng B2B. |
| HoTen | NVARCHAR(100) | NOT NULL | CK_KHACHHANG_HoTen: độ dài sau khi cắt khoảng trắng > 0 | Họ tên khách hàng hoặc tên đơn vị; bắt buộc nhập kể cả với khách vãng lai để in phiếu nhận đồ. |
| SoDienThoai | VARCHAR(15) | NULL | UX_KHACHHANG_SoDienThoai (unique lọc, chỉ áp dụng khi khác NULL) | Số điện thoại định danh khách hàng; `NULL` biểu thị khách vãng lai không để lại số, duy nhất khi có giá trị. |
| DiaChi | NVARCHAR(255) | NULL | — | Địa chỉ liên hệ của khách hàng tại TP. Huế, dùng khi chưa tách địa chỉ vào `SODIACHIKHACHHANG` hoặc cho khách vãng lai. |
| GhiChu | NVARCHAR(255) | NULL | — | Ghi chú nội bộ về khách hàng (yêu cầu đặc biệt, kênh liên hệ, lưu ý giao nhận). |
| LoaiKhachHang | NVARCHAR(20) | NOT NULL · Mặc định: N'Cá nhân' | CK_KHACHHANG_Loai: ∈ {N'Cá nhân', N'Doanh nghiệp B2B'} | Phân loại khách hàng cá nhân (B2C) hay doanh nghiệp có hợp đồng công nợ (B2B), quyết định luồng thanh toán. |
| MaSoThue | VARCHAR(20) | NULL | — | Mã số thuế của khách hàng doanh nghiệp B2B, phục vụ xuất hóa đơn và hồ sơ hợp đồng. |
| Email | VARCHAR(120) | NULL | — | Địa chỉ email nhận hóa đơn, phiếu đối soát công nợ B2B hoặc thông báo trạng thái đơn. |
| DiemTichLuy | INT | NOT NULL · Mặc định: 0 | CK_KHACHHANG_Diem: ≥ 0; CK_KHACHHANG_VangLaiKhongDiem: nếu SoDienThoai NULL thì phải = 0 | Điểm tích lũy hiện có của khách (1.000đ chi tiêu = 1 điểm, đổi theo bội số 100 điểm = 1.000đ); khách vãng lai luôn bằng 0. |

#### 4.2.2 Bảng SODIACHIKHACHHANG (7 cột · 281 dòng dữ liệu)

`SODIACHIKHACHHANG` là sổ nhiều địa chỉ của mỗi khách hàng, phục vụ luồng lấy đồ và giao trả tận nơi cho cả B2C lẫn B2B. Khóa chính `MaDiaChi` định danh từng địa chỉ, còn `MaKhachHang` là khóa ngoại tới `KHACHHANG`. Chỉ mục lọc duy nhất `UX_SODIACHI_MacDinh` bảo đảm mỗi khách hàng có tối đa một địa chỉ mặc định (`LaMacDinh = 1`).

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaDiaChi | VARCHAR(20) | NOT NULL | PK | Mã địa chỉ duy nhất trong sổ địa chỉ khách hàng. |
| MaKhachHang | VARCHAR(20) | NOT NULL | FK → KHACHHANG.MaKhachHang | Khách hàng sở hữu địa chỉ; phân tách dữ liệu theo từng khách (tránh IDOR khi khách tự quản lý sổ địa chỉ). |
| NhanDiaChi | NVARCHAR(50) | NOT NULL | — | Nhãn phân biệt địa chỉ (ví dụ: Nhà riêng, Công ty, Ký túc xá). |
| DiaChiChiTiet | NVARCHAR(255) | NOT NULL | — | Địa chỉ đầy đủ (số nhà, đường, phường, TP. Huế) dùng làm điểm lấy/giao đồ mặc định khi chọn địa chỉ này. |
| GhiChuDiaChi | NVARCHAR(255) | NULL | — | Hướng dẫn giao nhận kèm theo (ví dụ: gọi trước khi đến, gửi bảo vệ, giờ mở cửa). |
| LaMacDinh | BIT | NOT NULL · Mặc định: 0 | UX_SODIACHI_MacDinh (unique lọc, cột LaMacDinh khi = 1) | Đánh dấu địa chỉ được chọn sẵn khi lập đơn/giao nhận; chỉ một địa chỉ mặc định cho mỗi khách hàng. |
| NgayTao | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | — | Thời điểm địa chỉ được thêm vào sổ, dùng sắp xếp và kiểm soát lịch sử thay đổi. |

#### 4.2.3 Bảng KHUYENMAI (14 cột · 5 dòng dữ liệu)

`KHUYENMAI` quản lý các chương trình ưu đãi B2C theo mã giảm giá (phần trăm hoặc số tiền cố định), kèm giới hạn thời gian, giá trị đơn tối thiểu và số lượt sử dụng. Khóa chính `MaKhuyenMai` được tham chiếu từ `DONGIATSAY.MaKhuyenMai`, còn `MaCode` có ràng buộc duy nhất `UQ_KHUYENMAI_MaCode` để khách nhập mã trên quầy hoặc cổng khách hàng. Ràng buộc `CK_KHUYENMAI_Luot` và quy trình `sp_ApDungKhuyenMaiChoDon` khống chế số lượt đã dùng không vượt `GioiHanLuot`.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaKhuyenMai | VARCHAR(20) | NOT NULL | PK | Mã nội bộ chương trình khuyến mãi, dùng liên kết với đơn giặt. |
| MaCode | VARCHAR(30) | NOT NULL | UQ_KHUYENMAI_MaCode | Mã giảm giá khách nhập (ví dụ: HUEGIAT15), duy nhất trên toàn hệ thống. |
| TenChuongTrinh | NVARCHAR(150) | NOT NULL | — | Tên chương trình khuyến mãi hiển thị trên màn hình lập đơn và báo cáo. |
| LoaiGiam | NVARCHAR(20) | NOT NULL | CK_KHUYENMAI_LoaiGiam: ∈ {N'Phần trăm', N'Số tiền cố định'} | Hình thức giảm: theo tỷ lệ phần trăm đơn hàng hay trừ số tiền cố định. |
| GiaTriGiam | DECIMAL(12,0) | NOT NULL | CK_KHUYENMAI_GiaTri: > 0; nếu loại Phần trăm thì ≤ 100 | Giá trị giảm áp dụng (phần trăm nếu loại Phần trăm, đồng nếu loại Số tiền cố định). |
| GiamToiDa | DECIMAL(12,0) | NULL | CK_KHUYENMAI_GiaTri: nếu có thì > 0 | Mức giảm tối đa (đồng) cho chương trình phần trăm, tránh giảm quá sâu trên đơn lớn. |
| DonToiThieu | DECIMAL(12,0) | NOT NULL · Mặc định: 0 | CK_KHUYENMAI_GiaTri: ≥ 0 | Giá trị đơn hàng tối thiểu (đồng) để được áp dụng mã khuyến mãi. |
| GioBatDauApDung | TIME(0) | NULL | CK_KHUYENMAI_NgayGio: phải đi cặp với GioKetThucApDung | Giờ trong ngày bắt đầu cho phép áp dụng mã; `NULL` nghĩa là áp dụng cả ngày. |
| GioKetThucApDung | TIME(0) | NULL | CK_KHUYENMAI_NgayGio: phải đi cặp và > GioBatDauApDung | Giờ trong ngày kết thúc hiệu lực áp dụng mã; phối hợp với `GioBatDauApDung` tạo khung giờ khuyến mãi. |
| NgayBatDau | DATE | NOT NULL | CK_KHUYENMAI_NgayGio: NgayKetThuc ≥ NgayBatDau | Ngày bắt đầu hiệu lực của chương trình. |
| NgayKetThuc | DATE | NOT NULL | CK_KHUYENMAI_NgayGio: NgayKetThuc ≥ NgayBatDau | Ngày kết thúc hiệu lực của chương trình. |
| GioiHanLuot | INT | NULL | CK_KHUYENMAI_Luot: nếu có thì > 0 và DaSuDung ≤ GioiHanLuot | Tổng số lượt sử dụng tối đa của mã trên toàn hệ thống; `NULL` nghĩa là không giới hạn. |
| DaSuDung | INT | NOT NULL · Mặc định: 0 | CK_KHUYENMAI_Luot: ≥ 0 | Số lượt đã sử dụng (bộ đếm được cập nhật khi áp dụng mã; hoàn trả nếu đơn hủy). |
| TrangThai | NVARCHAR(30) | NOT NULL · Mặc định: N'Đang áp dụng' | CK_KHUYENMAI_TrangThai: ∈ {N'Đang áp dụng', N'Tạm ngừng', N'Đã kết thúc'} | Trạng thái vận hành của chương trình, kiểm soát việc có được áp dụng mã hay không. |

#### 4.2.4 Bảng DONGIATSAY (18 cột · 9.085 dòng dữ liệu)

`DONGIATSAY` là bảng trung tâm của hệ thống, lưu mỗi đơn giặt sấy cùng vòng đời trạng thái giặt, trạng thái thanh toán, thông tin khách hàng, nhân viên lập, ca thu tiền và mã tra cứu. Khóa chính `MaDonGiat` được tham chiếu bởi hầu hết các bảng nghiệp vụ (chi tiết dịch vụ, giao nhận, sự cố, gia hạn, thanh lý, đánh giá, đặt lịch, B2B). Các chỉ mục lọc duy nhất `UX_DONGIATSAY_MaTraCuu` và `UX_DONGIATSAY_MaIdempotency` bảo vệ cổng tra cứu và chống tạo trùng đơn khi client gửi lại yêu cầu; các trigger `trg_DonGiat_ToanVenNghiepVu`, `trg_DonGiatSay_NhatKyThaoTac` kiểm soát chuyển trạng thái và ghi audit.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| ViTriKeLuuKho | NVARCHAR(30) | NULL | — | Vị trí kệ/kho lưu túi đồ đang giặt hoặc chờ trả (ví dụ: Kệ A-03), giúp nhân viên tìm đồ khi trả khách. |
| MaDonGiat | VARCHAR(20) | NOT NULL | PK | Mã đơn giặt duy nhất (ví dụ: DG20260101001), đồng thời là mã khóa ngoại chính của luồng nghiệp vụ. |
| ThoiDiemTao | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | CK_DONGIATSAY_ThoiGianHen: ThoiGianHenTra ≥ ThoiDiemTao | Thời điểm tiếp nhận/lập đơn; cũng là mốc bắt đầu tính thời gian lưu tiệm và điều kiện hẹn trả. |
| ThoiGianHenTra | DATETIME2(0) | NOT NULL | CK_DONGIATSAY_ThoiGianHen: ≥ ThoiDiemTao | Thời hạn hẹn trả đồ cho khách, làm mốc điều kiện lưu tiệm quá hạn khi trễ hẹn. |
| ThoiDiemTraDo | DATETIME2(0) | NULL | IX_DONGIATSAY_QuaHan (ThoiDiemTraDo, TrangThaiDon, ThoiDiemTao) | Thời điểm thực tế khách nhận lại đồ; `NULL` nghĩa là đồ còn lưu tại tiệm và tham gia tính quá hạn. |
| TrangThaiDon | NVARCHAR(30) | NOT NULL · Mặc định: N'Tiếp nhận' | CK_DONGIATSAY_TrangThaiDon: ∈ {N'Tiếp nhận', N'Đang giặt', N'Đang sấy/là', N'Chờ trả hàng', N'Đã trả hàng', N'Đã hủy'} | Trạng thái vận hành của đơn theo quy trình giặt sấy; điều kiện `SoLuong > 0` mới cho chuyển sang Chờ trả hàng do trigger kiểm soát. |
| TrangThaiThanhToan | NVARCHAR(30) | NOT NULL · Mặc định: N'Chưa thanh toán' | CK_DONGIATSAY_TrangThaiTT: ∈ {N'Chưa thanh toán', N'Đã thanh toán', N'Ghi nợ B2B'} | Trạng thái thanh toán của đơn: thu tiền B2C xong chuyển `Đã thanh toán`, đơn B2B hợp đồng chuyển `Ghi nợ B2B`. |
| PhuongThucThanhToan | NVARCHAR(30) | NULL | CK_DONGIATSAY_PhuongThucTT: ∈ {N'Tiền mặt', N'Chuyển khoản', N'Ghi nợ B2B'} hoặc NULL | Hình thức thanh toán khi đơn được tất toán; đơn chưa thanh toán để `NULL`; B2C không được ghi nợ. |
| ThoiDiemThanhToan | DATETIME2(0) | NULL | — | Thời điểm xác nhận thanh toán đơn (hoặc ghi nợ B2B), dùng phân bổ doanh thu theo ngày và theo ca. |
| GhiChu | NVARCHAR(500) | NULL | — | Ghi chú của nhân viên/quầy về yêu cầu giặt sấy đặc biệt hoặc tình trạng đồ của khách. |
| MaKhachHang | VARCHAR(20) | NOT NULL | FK → KHACHHANG.MaKhachHang (FK_DONGIATSAY_KHACHHANG); IX_DONGIATSAY_KhachHang_Tao | Khách hàng của đơn (kể cả khách vãng lai được cấp mã riêng), quyết định điểm tích lũy và địa chỉ giao nhận. |
| MaNhanVien | VARCHAR(20) | NOT NULL | FK → NHANVIEN.MaNhanVien (FK_DONGIATSAY_NHANVIEN) | Nhân viên tiếp nhận/lập đơn, làm cơ sở tính hoa hồng theo đơn khi đơn được thanh toán. |
| MaCaLamViec | VARCHAR(20) | NULL | FK → CALAMVIEC.MaCaLamViec (FK_DONGIATSAY_CALAMVIEC); IX_DONGIATSAY_Ca_ThanhToan (MaCaLamViec, TrangThaiThanhToan, TrangThaiDon) | Phiên ca ghi nhận thanh toán của đơn (nếu có), dùng đối soát tiền mặt theo ca; `NULL` khi chưa thu tiền. |
| MaTraCuu | VARCHAR(32) | NULL | UX_DONGIATSAY_MaTraCuu (unique lọc khi khác NULL) | Mã token tra cứu đơn trên cổng khách hàng (in QR trên phiếu), không đoán được và duy nhất. |
| MaIdempotency | VARCHAR(64) | NULL | UX_DONGIATSAY_MaIdempotency (unique lọc khi khác NULL) | Khóa chống tạo trùng đơn khi quầy/client retry yêu cầu `sp_TiepNhanDonGiat`, bảo đảm tính bất biến của giao dịch. |
| MaKhuyenMai | VARCHAR(20) | NULL | FK → KHUYENMAI.MaKhuyenMai (FK_DONGIATSAY_KHUYENMAI); CK_DONGIATSAY_KhuyenMai | Mã chương trình khuyến mãi đã áp dụng cho đơn; `NULL` nếu không dùng khuyến mãi. |
| SoTienGiam | DECIMAL(12,0) | NOT NULL · Mặc định: 0 | CK_DONGIATSAY_KhuyenMai: ≥ 0 và nếu MaKhuyenMai NULL thì phải = 0 | Số tiền được giảm từ khuyến mãi (đã chốt tại thời điểm áp dụng, không phụ thuộc thay đổi chương trình sau này). |
| DiemSuDung | INT | NOT NULL · Mặc định: 0 | CK_DONGIATSAY_DiemSuDung: ≥ 0 và chia hết cho 100 | Số điểm tích lũy khách dùng để đổi giảm giá (bội số 100 điểm = 1.000đ), chỉ áp dụng cho khách có số điện thoại. |

#### 4.2.5 Bảng CHITIETDONGIAT (5 cột · 13.388 dòng dữ liệu)

`CHITIETDONGIAT` là bảng chi tiết các dòng dịch vụ trong một đơn giặt, đồng thời lưu snapshot đơn giá và mức giá sàn tại thời điểm lập đơn để chứng từ cũ không bị ảnh hưởng khi bảng giá thay đổi. Khóa chính phức hợp gồm `(MaDonGiat, MaDichVu)`, với hai khóa ngoại lần lượt tới `DONGIATSAY` và `DICHVU`. Trigger `trg_ChiTietDonGiat_BaoVeGiaLichSu` ngăn sửa snapshot sau khi đơn đã phát sinh giao dịch.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaDonGiat | VARCHAR(20) | NOT NULL | PK (thành phần 1); FK → DONGIATSAY.MaDonGiat (FK_CTDG_DONGIATSAY) | Đơn giặt sấy chứa dòng dịch vụ này. |
| MaDichVu | VARCHAR(20) | NOT NULL | PK (thành phần 2); FK → DICHVU.MaDichVu (FK_CTDG_DICHVU) | Dịch vụ được khách chọn trong đơn; một đơn có thể có nhiều dịch vụ khác nhau. |
| SoLuong | DECIMAL(10,2) | NOT NULL · Mặc định: 0 | CK_CTDG_SoLuong: ≥ 0 | Số lượng (Chiếc) hoặc khối lượng kg (Kg); với dịch vụ tính Kg được phép nhập 0 lúc nhận và cập nhật sau khi cân sau giặt. |
| DonGiaApDung | DECIMAL(12,0) | NOT NULL | CK_CTDG_DonGia: > 0 | Đơn giá snapshot tại thời điểm lập đơn, lấy từ `DICHVU.DonGiaNiemYet`, dùng tính thành tiền dòng. |
| MucGiaToiThieuApDung | DECIMAL(12,0) | NOT NULL · Mặc định: 0 | CK_CTDG_GiaSan: ≥ 0 | Mức giá sàn tối thiểu snapshot tại thời điểm lập đơn; với dòng Kg, thành tiền = MAX(ROUND(SoLuong × DonGiaApDung, 0), giá sàn). |

### 4.3 Cụm 3: Giao nhận 2 chiều & Timeline Shipper (2 bảng)

#### 4.3.1 Bảng YEUCAUGIAONHAN (20 cột · 3.551 dòng dữ liệu)

`YEUCAUGIAONHAN` quản lý từng lượt giao nhận hai chiều tận nơi (`Lấy đồ tận nơi` hoặc `Giao trả tận nơi`) gắn với một đơn giặt sấy, bao gồm thông tin liên hệ, phí giao nhận, số tiền thu hộ COD và các mốc thời gian thực hiện. Khóa chính `MaYeuCauGiaoNhan` liên kết tới `DONGIATSAY`, `NHANVIEN` (shipper) và `CALAMVIEC` (ca thu hồi COD); mỗi thay đổi trạng thái được trigger `trg_YeuCauGiaoNhan_Timeline` ghi vết sang `LICHSUGIAONHAN`. Các ràng buộc `CK_YCGN_*` bảo đảm chỉ lượt `Giao trả tận nơi` mới thu tiền, lượt `Đã lấy đồ` phải có số túi và thời điểm lấy, còn COD chỉ được ghi nhận khi giao thành công và có ca thu hồi.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| SoTuiNhan | INT | NULL | CK__YEUCAUGIA__SoTui__1CBC4616: ≥ 1; CK_YCGN_DaLay: bắt buộc khi TrangThaiGiaoNhan = N'Đã lấy đồ' | Số túi đồ shipper đã nhận từ khách khi hoàn tất lượt lấy đồ, dùng đối chiếu khi bàn giao lại quầy. |
| GhiChuBanGiao | NVARCHAR(255) | NULL | — | Ghi chú khi shipper bàn giao đồ/túi hàng về quầy (tình trạng túi, số lượng, lưu ý). |
| LyDoThatBai | NVARCHAR(255) | NULL | CK_YCGN_ThatBai: bắt buộc nhập khi TrangThaiGiaoNhan = N'Giao thất bại' | Lý do cụ thể lượt giao nhận thất bại (khách vắng nhà, sai địa chỉ, khách từ chối nhận). |
| ThoiGianHenLaiDeXuat | DATETIME2(0) | NULL | — | Thời gian hẹn lại do shipper đề xuất với khách sau lượt thất bại, chuyển sang điều phối lại. |
| ThoiDiemLayDo | DATETIME2(0) | NULL | CK_YCGN_DaLay: bắt buộc khi TrangThaiGiaoNhan = N'Đã lấy đồ' | Thời điểm shipper thực tế lấy đồ từ khách tại địa chỉ hẹn. |
| ThoiDiemBanGiaoQuay | DATETIME2(0) | NULL | — | Thời điểm shipper bàn giao túi đồ đã lấy về lại quầy cho lượt `Lấy đồ tận nơi` thành công. |
| MaCaThuHoiCOD | VARCHAR(20) | NULL | FK → CALAMVIEC.MaCaLamViec (FK_YCGN_CaCOD); CK_YCGN_MocCOD | Mã phiên ca thu hồi tiền COD do shipper nộp về quầy; phải đi cặp với `ThoiDiemThuHoiCOD`, chỉ ghi nhận khi giao thành công và có thu tiền. |
| ThoiDiemThuHoiCOD | DATETIME2(0) | NULL | CK_YCGN_MocCOD: phải có cùng lúc với MaCaThuHoiCOD | Thời điểm shipper nộp tiền COD về ca thu hồi, phục vụ đối soát két và doanh thu COD. |
| MaYeuCauGiaoNhan | VARCHAR(20) | NOT NULL | PK | Mã yêu cầu/lượt giao nhận duy nhất (ví dụ: YCGN001), dùng để gán cho shipper và ghi lịch sử timeline. |
| LoaiLuot | NVARCHAR(30) | NOT NULL | CK_YCGN_LoaiLuot: ∈ {N'Lấy đồ tận nơi', N'Giao trả tận nơi'} | Chiều nghiệp vụ của lượt giao nhận: lấy đồ từ khách đem về tiệm hay giao trả đồ đã giặt về khách. |
| DiaChiLayGiao | NVARCHAR(255) | NOT NULL | — | Địa chỉ cụ thể shipper cần đến để lấy hoặc giao trả đồ. |
| SoDienThoaiNhan | VARCHAR(15) | NOT NULL | — | Số điện thoại liên hệ tại điểm nhận/giao đồ (thường là khách hàng hoặc người đại diện). |
| ThoiGianHen | DATETIME2(0) | NOT NULL | — | Thời gian hẹn lấy/giao đồ mà khách và tiệm đã thống nhất, dùng điều phối và đo hiệu quả giao nhận. |
| PhiGiaoNhan | DECIMAL(12,0) | NOT NULL · Mặc định: 20000 | CK_YCGN_Tien: ≥ 0 | Phí giao nhận thu cho lượt này, mặc định 20.000đ/lượt theo quy tắc nghiệp vụ. |
| SoTienThuHo | DECIMAL(14,0) | NOT NULL · Mặc định: 0 | CK_YCGN_Tien: ≥ 0; CK_YCGN_CODChiGiaoTra: = 0 với lượt Lấy đồ; CK_YCGN_MocCOD: phải > 0 nếu có thu COD | Số tiền shipper thu hộ khách khi giao trả đồ; bằng 0 với lượt lấy đồ hoặc đơn đã thanh toán trước, tránh thu hai lần. |
| TrangThaiGiaoNhan | NVARCHAR(40) | NOT NULL · Mặc định: N'Chờ điều phối' | CK_YCGN_TrangThai: ∈ {N'Chờ điều phối', N'Đã nhận lượt', N'Đang thực hiện', N'Đã lấy đồ', N'Giao thành công', N'Giao thất bại', N'Đã hủy'} | Trạng thái hiện tại của lượt giao nhận trên luồng điều phối shipper; mọi chuyển trạng thái được ghi lại trong `LICHSUGIAONHAN`. |
| ThoiDiemCapNhat | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | IX_YEUCAUGIAONHAN_Shipper_TrangThai (MaNhanVien, TrangThaiGiaoNhan, ThoiDiemCapNhat) | Thời điểm cập nhật trạng thái gần nhất của lượt giao nhận. |
| GhiChu | NVARCHAR(255) | NULL | — | Ghi chú chung của điều phối hoặc shipper về lượt giao nhận (chỉ dẫn đường đi, liên hệ khó). |
| MaDonGiat | VARCHAR(20) | NOT NULL | FK → DONGIATSAY.MaDonGiat (FK_YCGN_DONGIATSAY); IX_YEUCAUGIAONHAN_Don (MaDonGiat, LoaiLuot) | Đơn giặt sấy mà lượt giao nhận phục vụ; một đơn có thể có cả lượt lấy đồ và lượt giao trả. |
| MaNhanVien | VARCHAR(20) | NULL | FK → NHANVIEN.MaNhanVien (FK_YCGN_NHANVIEN) | Mã nhân viên giao hàng (shipper) được gán hoặc đã nhận lượt; `NULL` khi còn chờ điều phối. |

#### 4.3.2 Bảng LICHSUGIAONHAN (9 cột · 13.144 dòng dữ liệu)

`LICHSUGIAONHAN` là timeline bất biến ghi lại từng lần chuyển trạng thái của một yêu cầu giao nhận, phục vụ tra soát hành trình và tranh chấp giao hàng. Khóa chính `MaLichSuGiaoNhan` là `BIGINT IDENTITY` tự tăng; hai khóa ngoại `MaYeuCauGiaoNhan` và `MaNhanVienThucHien` tham chiếu lần lượt `YEUCAUGIAONHAN` và `NHANVIEN`. Ràng buộc `CK_LSGN_LyDo` buộc phải ghi lý do khi trạng thái chuyển sang `Giao thất bại`, còn trigger `trg_YeuCauGiaoNhan_Timeline` tự động sinh bản ghi lịch sử mỗi khi trạng thái giao nhận thay đổi.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaLichSuGiaoNhan | BIGINT | NOT NULL · IDENTITY | PK | Số thứ tự bản ghi lịch sử tự tăng, định danh duy nhất mỗi mốc thay đổi trạng thái. |
| MaYeuCauGiaoNhan | VARCHAR(20) | NOT NULL | FK → YEUCAUGIAONHAN.MaYeuCauGiaoNhan; IX_LICHSUGIAONHAN_YeuCau_ThoiDiem (MaYeuCauGiaoNhan, ThoiDiemCapNhat, MaLichSuGiaoNhan) | Yêu cầu giao nhận mà mốc lịch sử này thuộc về; một yêu cầu có nhiều bản ghi nối tiếp. |
| TrangThaiTruoc | NVARCHAR(40) | NULL | — | Trạng thái của lượt giao nhận ngay trước lần cập nhật (NULL với bản ghi tạo mới). |
| TrangThaiSau | NVARCHAR(40) | NOT NULL | — | Trạng thái mới sau lần cập nhật; là bằng chứng kiểm toán cho toàn bộ vòng đời giao nhận. |
| LyDo | NVARCHAR(255) | NULL | CK_LSGN_LyDo: bắt buộc khi TrangThaiSau = N'Giao thất bại' | Lý do thay đổi trạng thái (đặc biệt bắt buộc khi giao thất bại hoặc hủy lượt). |
| ThoiGianHenLaiDeXuat | DATETIME2(0) | NULL | — | Thời gian hẹn lại đề xuất tại thời điểm thay đổi trạng thái, dùng hiển thị cho điều phối và khách. |
| GhiChu | NVARCHAR(255) | NULL | — | Ghi chú tự do kèm theo lần cập nhật trạng thái của shipper/nhân viên. |
| MaNhanVienThucHien | VARCHAR(20) | NOT NULL | FK → NHANVIEN.MaNhanVien | Nhân viên (shipper hoặc điều phối) thực hiện thao tác cập nhật trạng thái, xác định trách nhiệm cá nhân. |
| ThoiDiemCapNhat | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | IX_LICHSUGIAONHAN_YeuCau_ThoiDiem (MaYeuCauGiaoNhan, ThoiDiemCapNhat, MaLichSuGiaoNhan) | Thời điểm ghi nhận thay đổi trạng thái; sắp xếp các bản ghi để dựng lại hành trình theo thời gian. |

### 4.4 Cụm 4: Kho vật tư, Nhà cung cấp & Sự cố bồi thường (6 bảng)

#### 4.4.1 Bảng NHACUNGCAP (5 cột · 3 dòng dữ liệu)

`NHACUNGCAP` lưu danh bạ các nhà cung cấp vật tư giặt sấy (nước giặt, nước xả, túi nilon, hóa chất...). Khóa chính `MaNhaCungCap` được tham chiếu bởi `PHIEUNHAPVATTU.MaNhaCungCap` để truy xuất nguồn nhập khi lập phiếu và đối chiếu chi phí vật tư. Bảng là dữ liệu gốc phục vụ kiểm soát nguồn cung và lịch sử nhập hàng.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaNhaCungCap | VARCHAR(20) | NOT NULL | PK | Mã nhà cung cấp duy nhất (ví dụ: NCC001). |
| TenNhaCungCap | NVARCHAR(150) | NOT NULL | — | Tên nhà cung cấp hoặc đại lý cung cấp vật tư cho tiệm. |
| SoDienThoai | VARCHAR(15) | NOT NULL | — | Số điện thoại liên hệ đặt hàng/giao nhận hàng hóa. |
| DiaChi | NVARCHAR(255) | NULL | — | Địa chỉ kho/cửa hàng của nhà cung cấp tại TP. Huế. |
| GhiChu | NVARCHAR(255) | NULL | — | Ghi chú về điều khoản cung cấp, công nợ hoặc ưu đãi của nhà cung cấp. |

#### 4.4.2 Bảng VATTU (5 cột · 7 dòng dữ liệu)

`VATTU` là danh mục vật tư tiêu hao dùng trong quá trình giặt sấy và theo dõi tồn kho hiện tại. Khóa chính `MaVatTu` được tham chiếu bởi `CHITIETPHIEUNHAP` và `SUDUNGVATTU`; `SoLuongTon` được tự động cộng khi duyệt phiếu nhập và trừ khi ghi nhận sử dụng. Ràng buộc `CK_VATTU_SoLuong` ngăn tồn kho hoặc định mức tối thiểu âm; `vw_CanhBaoTonKhoVatTu` so sánh tồn với `MucTonToiThieu` để cảnh báo nhập hàng.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaVatTu | VARCHAR(20) | NOT NULL | PK | Mã vật tư duy nhất (ví dụ: VT001). |
| TenVatTu | NVARCHAR(100) | NOT NULL | — | Tên vật tư (nước giặt, nước xả, túi nilon, hóa chất tẩy...). |
| DonViTinh | NVARCHAR(30) | NOT NULL | — | Đơn vị tính của vật tư (chai, lít, kg, cuộn, túi...). |
| SoLuongTon | DECIMAL(10,2) | NOT NULL · Mặc định: 0 | CK_VATTU_SoLuong: ≥ 0 | Số lượng tồn kho hiện tại, biến động theo phiếu nhập đã duyệt (cộng) và lần sử dụng (trừ). |
| MucTonToiThieu | DECIMAL(10,2) | NOT NULL · Mặc định: 0 | CK_VATTU_SoLuong: ≥ 0 | Ngưỡng tồn kho tối thiểu; khi `SoLuongTon ≤ MucTonToiThieu` hệ thống cảnh báo cần đặt thêm hàng. |

#### 4.4.3 Bảng PHIEUNHAPVATTU (4 cột · 38 dòng dữ liệu)

`PHIEUNHAPVATTU` lưu đầu phiếu nhập vật tư theo từng nhà cung cấp với vòng đời duyệt ba trạng thái. Khóa chính `MaPhieuNhap` được tham chiếu bởi `CHITIETPHIEUNHAP`; khóa ngoại `MaNhaCungCap` tham chiếu `NHACUNGCAP`. Trigger `trg_PhieuNhap_CapNhatTonKho` chỉ cộng tồn kho khi phiếu được duyệt và chặn hoàn tác/hủy phiếu đã duyệt nhằm giữ toàn vẹn chứng từ kho.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaPhieuNhap | VARCHAR(20) | NOT NULL | PK | Mã phiếu nhập vật tư duy nhất (ví dụ: PNK001). |
| ThoiDiemNhap | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | — | Thời điểm lập/ghi nhận phiếu nhập kho, dùng tính chi phí vật tư theo kỳ báo cáo. |
| TrangThaiDuyet | NVARCHAR(30) | NOT NULL · Mặc định: N'Chờ duyệt' | CK_PHIEUNHAP_TrangThai: ∈ {N'Chờ duyệt', N'Đã duyệt', N'Đã hủy'} | Trạng thái phê duyệt phiếu: chỉ `Đã duyệt` mới làm tăng tồn kho; phiếu đã duyệt không được hủy/hoàn tác. |
| MaNhaCungCap | VARCHAR(20) | NOT NULL | FK → NHACUNGCAP.MaNhaCungCap (FK_PHIEUNHAP_NCC) | Nhà cung cấp xuất bán lô vật tư này. |

#### 4.4.4 Bảng CHITIETPHIEUNHAP (4 cột · 88 dòng dữ liệu)

`CHITIETPHIEUNHAP` chứa các dòng vật tư của mỗi phiếu nhập, với khóa chính phức hợp `(MaVatTu, MaPhieuNhap)` và hai khóa ngoại tới `VATTU`, `PHIEUNHAPVATTU`. Ràng buộc `CK_CTPN_SoLuongGia` yêu cầu số lượng nhập dương và đơn giá không âm. Trigger `trg_ChiTietPhieuNhap_BaoVePhieuDaXuLy` khóa không cho thêm/sửa/xóa dòng thuộc phiếu đã duyệt hoặc đã hủy.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaVatTu | VARCHAR(20) | NOT NULL | PK (thành phần 1); FK → VATTU.MaVatTu (FK_CTPN_VATTU) | Vật tư được nhập trong phiếu. |
| MaPhieuNhap | VARCHAR(20) | NOT NULL | PK (thành phần 2); FK → PHIEUNHAPVATTU.MaPhieuNhap (FK_CTPN_PHIEUNHAP) | Phiếu nhập vật tư chứa dòng chi tiết. |
| SoLuongNhap | DECIMAL(10,2) | NOT NULL | CK_CTPN_SoLuongGia: > 0 | Số lượng vật tư nhập theo đơn vị tính của vật tư; khi phiếu được duyệt sẽ cộng vào `VATTU.SoLuongTon`. |
| DonGiaNhap | DECIMAL(12,0) | NOT NULL | CK_CTPN_SoLuongGia: ≥ 0 | Đơn giá nhập của vật tư tại thời điểm mua, dùng tính tổng chi phí nhập vật tư cho báo cáo P&L. |

#### 4.4.5 Bảng SUDUNGVATTU (5 cột · 985 dòng dữ liệu)

`SUDUNGVATTU` ghi nhận từng lần xuất dùng vật tư trong ca với khóa chính `MaLanSuDung`, liên kết `VATTU` và `NHANVIEN`. Ràng buộc `CK_SDVT_SoLuong` yêu cầu số lượng xuất dùng dương. Trigger `trg_SuDungVatTu_KhauTruTonKho` tự động trừ tồn kho tương ứng, giúp theo dõi hao hụt vật tư theo thời gian và theo nhân viên.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaLanSuDung | VARCHAR(20) | NOT NULL | PK | Mã lần xuất dùng vật tư duy nhất (ví dụ: SDVT001). |
| SoLuongXuatDung | DECIMAL(10,2) | NOT NULL | CK_SDVT_SoLuong: > 0 | Số lượng vật tư lấy ra sử dụng trong lần ghi nhận; trigger sẽ khấu trừ tương ứng khỏi `VATTU.SoLuongTon`. |
| ThoiDiemCapNhat | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | — | Thời điểm ghi nhận sử dụng vật tư, dùng đối chiếu theo ca/ngày. |
| MaVatTu | VARCHAR(20) | NOT NULL | FK → VATTU.MaVatTu (FK_SDVT_VATTU) | Vật tư được xuất dùng. |
| MaNhanVien | VARCHAR(20) | NOT NULL | FK → NHANVIEN.MaNhanVien (FK_SDVT_NHANVIEN) | Nhân viên chịu trách nhiệm ghi nhận/trực tiếp sử dụng vật tư đó. |

#### 4.4.6 Bảng SUCOBOITHUONG (7 cột · 13 dòng dữ liệu)

`SUCOBOITHUONG` quản lý hồ sơ sự cố làm hư hỏng/mất đồ của khách và mức tiền bồi thường tương ứng, gắn với một đơn giặt sấy qua khóa ngoại `MaDonGiat`. Khóa chính `MaSuCo` định danh hồ sơ, còn ràng buộc `CK_SUCO_TrangThai` kiểm soát vòng đời phê duyệt (`Chờ duyệt → Đã duyệt/Từ chối → Đã bồi thường`). Trigger `trg_SuCoBoiThuong_GioiHan10Lan` khống chế tổng bồi thường tích lũy của một đơn không vượt quá 10 lần tổng tiền dịch vụ của đơn.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaSuCo | VARCHAR(20) | NOT NULL | PK | Mã hồ sơ sự cố duy nhất (ví dụ: SC001). |
| HangMucHuHong | NVARCHAR(200) | NOT NULL | — | Hạng mục đồ bị hư hỏng hoặc mất (ví dụ: Áo sơ mi trắng, Chăn lông vũ). |
| MoTaNguyenNhan | NVARCHAR(500) | NOT NULL | — | Mô tả nguyên nhân và diễn biến sự cố do nhân viên/quản lý ghi nhận. |
| MucTienBoiThuong | DECIMAL(14,0) | NOT NULL | CK_SUCO_MucTien: ≥ 0; trigger trg_SuCoBoiThuong_GioiHan10Lan: tổng tích lũy theo đơn ≤ 10 × tổng tiền dịch vụ của đơn | Số tiền đề xuất/quyết định bồi thường cho khách cho hạng mục sự cố này. |
| ThoiDiemGhiNhan | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | — | Thời điểm ghi nhận sự cố vào hệ thống. |
| TrangThaiXuLy | NVARCHAR(30) | NOT NULL · Mặc định: N'Chờ duyệt' | CK_SUCO_TrangThai: ∈ {N'Chờ duyệt', N'Đã duyệt', N'Từ chối', N'Đã bồi thường'} | Trạng thái xử lý hồ sơ sự cố; tiền bồi thường chỉ tính vào chi phí khi được duyệt/đã chi trả. |
| MaDonGiat | VARCHAR(20) | NOT NULL | FK → DONGIATSAY.MaDonGiat (FK_SUCO_DONGIATSAY) | Đơn giặt phát sinh sự cố, là căn cứ tính giới hạn bồi thường 10 lần tiền dịch vụ. |

### 4.5 Cụm 5: Đồ tồn quá hạn 3 lớp, Kệ 2hand & Cổng khách hàng (4 bảng)

#### 4.5.1 Bảng GIAHANLUUKHO (12 cột · 5 dòng dữ liệu)

`GIAHANLUUKHO` ghi nhận từng lần khách gia hạn thời gian lưu đồ quá hạn (phí 5.000đ/tuần sau 30 ngày) và tình trạng thu phí tương ứng. Khóa chính `MaGiaHan` liên kết đơn `MaDonGiat`, ca thu tiền `MaCaLamViec` và nhân viên xử lý `MaNhanVien`. Ràng buộc `CK_GHLK_NgayPhi` kiểm tra kỳ gia hạn hợp lệ và phí không âm; `CK_GHLK_TienMatCa` buộc giao dịch thu tiền mặt đã thanh toán phải gắn với ca làm việc để đối soát két.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaGiaHan | VARCHAR(20) | NOT NULL | PK | Mã phiếu gia hạn lưu kho duy nhất. |
| MaDonGiat | VARCHAR(20) | NOT NULL | FK → DONGIATSAY.MaDonGiat (FK_GHLK_DONGIATSAY); IX_GIAHANLUUKHO_Don (MaDonGiat, TrangThaiThanhToan, DenNgay) | Đơn giặt sấy được gia hạn lưu đồ thêm thời gian. |
| TuNgay | DATE | NOT NULL | CK_GHLK_NgayPhi: DenNgay > TuNgay | Ngày bắt đầu kỳ gia hạn lưu kho. |
| DenNgay | DATE | NOT NULL | CK_GHLK_NgayPhi: > TuNgay | Ngày kết thúc kỳ gia hạn; đây là mốc hết hạn mới dùng xét điều kiện `DaHetHanGiaHan` cho thanh lý đồ tồn. |
| PhiLuuKho | DECIMAL(12,0) | NOT NULL · Mặc định: 0 | CK_GHLK_NgayPhi: ≥ 0 | Phí lưu kho phải thu cho kỳ gia hạn (tính theo số tuần gia hạn × 5.000đ). |
| PhuongThucThanhToan | NVARCHAR(30) | NULL | CK_GHLK_PTTT: ∈ {N'Tiền mặt', N'Chuyển khoản'} hoặc NULL | Hình thức khách thanh toán phí gia hạn; `NULL` khi chưa thanh toán. |
| TrangThaiThanhToan | NVARCHAR(30) | NOT NULL · Mặc định: N'Chờ thanh toán' | CK_GHLK_TrangThai: ∈ {N'Chờ thanh toán', N'Đã thanh toán', N'Đã hủy'} | Trạng thái thanh toán phí lưu kho của kỳ gia hạn. |
| KenhYeuCau | NVARCHAR(30) | NOT NULL · Mặc định: N'Tại quầy' | CK_GHLK_Kenh: ∈ {N'Tại quầy', N'Điện thoại/Zalo', N'Cổng khách hàng'} | Kênh khách hàng gửi yêu cầu gia hạn lưu kho. |
| ThoiDiemTao | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | — | Thời điểm tạo phiếu gia hạn lưu kho. |
| MaCaLamViec | VARCHAR(20) | NULL | FK → CALAMVIEC.MaCaLamViec (FK_GHLK_CALAMVIEC); CK_GHLK_TienMatCa: bắt buộc khi thu Tiền mặt và Đã thanh toán | Phiên ca thu phí gia hạn (bắt buộc với giao dịch tiền mặt đã thanh toán) để đưa vào đối soát két. |
| MaNhanVien | VARCHAR(20) | NULL | FK → NHANVIEN.MaNhanVien (FK_GHLK_NHANVIEN) | Nhân viên tiếp nhận/xác nhận phiếu gia hạn lưu kho. |
| GhiChu | NVARCHAR(300) | NULL | — | Ghi chú về thỏa thuận gia hạn hoặc cam kết đến lấy đồ của khách. |

#### 4.5.2 Bảng THANHLYDOTON (16 cột · 6 dòng dữ liệu)

`THANHLYDOTON` quản lý việc xử lý đồ tồn quá hạn trên 365 ngày sau khi khách đã được liên hệ tối thiểu 3 lần trên 3 ngày khác nhau (hoặc xác nhận bỏ đồ), đồng thời là nguồn dữ liệu cho **Kệ 2hand công khai** với Zero PII. Khóa chính `MaThanhLy` gắn duy nhất một đơn qua `UQ_THANHLYDOTON_MaDonGiat` và tham chiếu `DONGIATSAY`, `NHANVIEN` (Chủ tiệm duyệt), `CALAMVIEC` (ca thu tiền bán thanh lý). Trigger `trg_ThanhLyDoTon_KiemTraDieuKien3Lop` bảo vệ điều kiện 3 lớp trước khi chấp nhận bản ghi; các ràng buộc `CK_TLDT_NiemYet`, `CK_TLDT_ThucThu` buộc thông tin công khai và dòng tiền bán khớp với trạng thái kệ 2hand.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| TieuDeCongKhai | NVARCHAR(150) | NULL | CK_TLDT_NiemYet: bắt buộc khi HinhThucXuLy = N'Bán thanh lý'; phải NULL với Tiêu hủy/Từ thiện | Tiêu đề tin đăng bán đồ trên Kệ 2hand công khai, không chứa thông tin cá nhân của chủ đồ cũ. |
| MoTaCongKhai | NVARCHAR(255) | NULL | CK_TLDT_NiemYet | Mô tả công khai tình trạng món đồ cho người mua xem trên Kệ 2hand. |
| TinhTrangDo | NVARCHAR(100) | NULL | CK_TLDT_NiemYet: bắt buộc khi bán thanh lý | Mô tả tình trạng còn mới/cũ của đồ thanh lý tại thời điểm đăng bán. |
| GiaNiemYet | DECIMAL(12,0) | NULL | CK_TLDT_NiemYet: > 0 khi bán thanh lý; NULL khi tiêu hủy/từ thiện | Giá bán niêm yết công khai cho món đồ trên Kệ 2hand. |
| TrangThaiKe2Hand | NVARCHAR(20) | NOT NULL · Mặc định: N'Không bán' | CK_TLDT_NiemYet và CK_TLDT_ThucThu: ∈ {N'Không bán', N'Đang bán', N'Đã bán'} | Trạng thái đăng bán trên kệ 2hand: `Không bán` áp dụng cho tiêu hủy/từ thiện, `Đang bán`/`Đã bán` cho bán thanh lý. |
| ThoiDiemBan | DATETIME2(0) | NULL | CK_TLDT_ThucThu: NOT NULL khi TrangThaiKe2Hand = N'Đã bán', nếu không phải NULL | Thời điểm món đồ được bán thành công trên kệ 2hand. |
| MaThanhLy | VARCHAR(20) | NOT NULL | PK | Mã hồ sơ thanh lý đồ tồn duy nhất (ví dụ: TL001). |
| MaDonGiat | VARCHAR(20) | NOT NULL | FK → DONGIATSAY.MaDonGiat (FK_TLDT_DONGIATSAY); UQ_THANHLYDOTON_MaDonGiat | Đơn tồn quá hạn được đưa ra xử lý thanh lý; mỗi đơn chỉ có tối đa một hồ sơ thanh lý. |
| HinhThucXuLy | NVARCHAR(30) | NOT NULL | CK_TLDT_HinhThuc: ∈ {N'Bán thanh lý', N'Từ thiện', N'Tiêu hủy'} | Phương án xử lý đồ tồn do Chủ tiệm quyết định sau quy trình liên hệ 3 lớp. |
| MoTaDoTon | NVARCHAR(200) | NOT NULL | — | Mô tả nội bộ về số lượng và tình trạng túi đồ tồn tại thời điểm xử lý. |
| GiaThanhLy | DECIMAL(12,0) | NOT NULL · Mặc định: 0 | CK_TLDT_ThucThu: > 0 nếu Đã bán; = 0 nếu Không bán/Đang bán | Số tiền thực thu được khi bán thanh lý đồ tồn (ghi nhận doanh thu thanh lý vào P&L). |
| PhuongThucThanhToan | NVARCHAR(30) | NULL | CK_TLDT_ThucThu: bắt buộc ∈ {N'Tiền mặt', N'Chuyển khoản'} khi Đã bán; nếu không phải NULL | Hình thức thu tiền bán đồ thanh lý từ người mua. |
| MaChuTiem | VARCHAR(20) | NOT NULL | FK → NHANVIEN.MaNhanVien (FK_TLDT_CHUTIEM) | Chủ tiệm duyệt và chịu trách nhiệm quyết định xử lý đồ tồn quá hạn. |
| MaCaLamViec | VARCHAR(20) | NULL | FK → CALAMVIEC.MaCaLamViec (FK_TLDT_CALAMVIEC); CK_TLDT_ThucThu: bắt buộc khi thu Tiền mặt đã bán | Phiên ca thu tiền bán thanh lý bằng tiền mặt, phục vụ đối soát két của ca. |
| ThoiDiemXuLy | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | — | Thời điểm Chủ tiệm tạo/quyết định xử lý hồ sơ thanh lý; dùng sắp xếp mới nhất trên kệ 2hand. |
| GhiChu | NVARCHAR(300) | NULL | — | Ghi chú nội bộ về quyết định xử lý đồ tồn. |

#### 4.5.3 Bảng DATLICHONLINE (14 cột · 226 dòng dữ liệu)

`DATLICHONLINE` lưu các yêu cầu đặt lịch lấy đồ trực tuyến từ cổng khách hàng trước khi chuyển thành đơn giặt chính thức. Khóa chính `MaDatLich` định danh yêu cầu; khóa ngoại `MaNhanVienXuLy` ghi nhân viên xác nhận/hủy, còn liên kết tùy chọn `MaDonGiat` (ràng buộc duy nhất lọc `UX_DATLICHONLINE_MaDonGiat`) nối lịch đã xác nhận với đơn giặt tương ứng. Ràng buộc trạng thái gồm ba giá trị `Chờ xác nhận → Đã xác nhận/Đã hủy`, kèm `NguoiHuy` phân biệt khách hay nhân viên hủy.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| LyDoHuy | NVARCHAR(255) | NULL | — | Lý do hủy lịch đặt lấy đồ (nhập khi TrangThaiDatLich = N'Đã hủy'). |
| NguoiHuy | NVARCHAR(20) | NULL | CK__DATLICHON__Nguoi__671F4F74: ∈ {N'Khách hàng', N'Nhân viên'} hoặc NULL | Bên chủ động hủy lịch, dùng phân tích chất lượng phục vụ và kiểm soát tranh chấp. |
| MaDatLich | VARCHAR(20) | NOT NULL | PK | Mã lịch đặt lấy đồ trực tuyến duy nhất. |
| HoTenKhach | NVARCHAR(100) | NOT NULL | — | Tên khách hàng để lại khi đặt lịch, dùng liên hệ xác nhận và đối chiếu khi lập đơn. |
| SoDienThoai | VARCHAR(15) | NOT NULL | — | Số điện thoại khách hàng dùng để liên hệ xác nhận lịch và tìm hồ sơ khách khi chuyển thành đơn. |
| DiaChiLayDo | NVARCHAR(255) | NOT NULL | — | Địa chỉ khách muốn shipper đến lấy đồ theo lịch hẹn. |
| ThoiGianHenLay | DATETIME2(0) | NOT NULL | — | Khung thời gian khách hẹn lấy đồ tại nhà/công ty. |
| NhomDichVuDuKien | NVARCHAR(100) | NOT NULL | — | Nhóm dịch vụ khách dự kiến (Áo quần, Chăn ga, Là hơi...) để nhân viên chuẩn bị tiếp nhận. |
| GhiChu | NVARCHAR(400) | NULL | — | Ghi chú bổ sung của khách (số lượng túi, cổng vào, giờ phù hợp...). |
| TrangThaiDatLich | NVARCHAR(30) | NOT NULL · Mặc định: N'Chờ xác nhận' | CK_DLO_TrangThai: ∈ {N'Chờ xác nhận', N'Đã xác nhận', N'Đã hủy'} | Trạng thái xử lý lịch đặt online; khi xác nhận sẽ được gắn với đơn giặt được lập. |
| MaDonGiat | VARCHAR(20) | NULL | FK → DONGIATSAY.MaDonGiat (FK_DLO_DONGIATSAY); UX_DATLICHONLINE_MaDonGiat (unique lọc khi khác NULL) | Đơn giặt phát sinh từ lịch này (nếu đã xác nhận); một đơn chỉ gắn tối đa một lịch trực tuyến. |
| MaNhanVienXuLy | VARCHAR(20) | NULL | FK → NHANVIEN.MaNhanVien (FK_DLO_NHANVIEN) | Nhân viên tiếp nhận xác nhận hoặc hủy lịch đặt. |
| ThoiDiemTao | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | — | Thời điểm khách gửi yêu cầu đặt lịch trên cổng trực tuyến. |
| ThoiDiemCapNhat | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | — | Thời điểm cập nhật trạng thái lịch gần nhất (xác nhận/hủy). |

#### 4.5.4 Bảng DANHGIADICHVU (6 cột · 193 dòng dữ liệu)

`DANHGIADICHVU` lưu phản hồi đánh giá (1–5 sao) của khách hàng sau khi hoàn tất đơn giặt sấy, phục vụ đo lường chất lượng dịch vụ. Khóa chính `MaDanhGia` định danh đánh giá, và ràng buộc duy nhất `UQ_DANHGIADICHVU_MaDonGiat` đảm bảo mỗi đơn chỉ được đánh giá một lần. Khóa ngoại `MaDonGiat` tham chiếu `DONGIATSAY`; ràng buộc `CK_DGDV_SoSao` giới hạn thang điểm từ 1 đến 5.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaDanhGia | VARCHAR(20) | NOT NULL | PK | Mã đánh giá duy nhất (ví dụ: DG001). |
| MaDonGiat | VARCHAR(20) | NOT NULL | FK → DONGIATSAY.MaDonGiat (FK_DGDV_DONGIATSAY); UQ_DANHGIADICHVU_MaDonGiat | Đơn giặt được khách đánh giá; mỗi đơn chỉ được đánh giá tối đa một lần. |
| SoSao | TINYINT | NOT NULL | CK_DGDV_SoSao: 1 ≤ SoSao ≤ 5 | Số sao khách chấm (thang 1–5 sao), dùng thống kê mức độ hài lòng. |
| TheNhanXet | NVARCHAR(250) | NULL | — | Tiêu đề ngắn gọn của bài nhận xét (ví dụ: "Rất hài lòng", "Giao đúng hẹn"). |
| NhanXet | NVARCHAR(500) | NULL | — | Nội dung nhận xét chi tiết của khách về chất lượng giặt sấy/phục vụ. |
| ThoiDiemDanhGia | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | — | Thời điểm khách gửi đánh giá. |

### 4.6 Cụm 6: Đối tác B2B, Đại diện, Bảng kê công nợ & Chi phí vận hành (6 bảng)

#### 4.6.1 Bảng HOPDONGB2B (16 cột · 10 dòng dữ liệu)

`HOPDONGB2B` quản lý hợp đồng dịch vụ giặt sấy dành cho đối tác doanh nghiệp (khách sạn, homestay, spa, nhà hàng...) đi kèm tỷ lệ chiết khấu, kỳ đối soát và hạn mức công nợ. Khóa chính `MaHopDong` liên kết với `KHACHHANG.MaKhachHang` (đầu mối pháp lý doanh nghiệp), còn `SoHopDong` có ràng buộc duy nhất `UQ_HOPDONGB2B_SoHopDong`. Hợp đồng được tham chiếu bởi `DAIDIENB2B`, `DONGIATB2B` và `BANGKECONGNOB2B` để gắn đơn B2B, đại diện được ủy quyền và bảng kê công nợ; trigger `trg_HopDongB2B_BaoVeKhachHang` ngăn thay đổi khách hàng sau khi hợp đồng đã phát sinh giao dịch.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaHopDong | VARCHAR(20) | NOT NULL | PK | Mã hợp đồng B2B duy nhất (ví dụ: HD001), dùng liên kết đơn hàng, đại diện và bảng kê. |
| MaKhachHang | VARCHAR(20) | NOT NULL | FK → KHACHHANG.MaKhachHang (FK_HDB2B_KHACHHANG); trg_HopDongB2B_BaoVeKhachHang | Khách hàng doanh nghiệp ký hợp đồng (bản ghi `KHACHHANG` loại `Doanh nghiệp B2B`). |
| SoHopDong | VARCHAR(40) | NOT NULL | UQ_HOPDONGB2B_SoHopDong | Số hợp đồng pháp lý in trên hợp đồng giấy/PDF, duy nhất trên toàn hệ thống. |
| TenDonVi | NVARCHAR(150) | NOT NULL | — | Tên đơn vị/doanh nghiệp đối tác B2B hiển thị trên bảng kê và chứng từ. |
| LoaiDoiTac | NVARCHAR(40) | NOT NULL | CK_HDB2B_LoaiDoiTac: ∈ {N'Khách sạn', N'Homestay', N'Spa', N'Nhà hàng', N'Khác'} | Lĩnh vực kinh doanh của đối tác, dùng phân loại khách hàng B2B và báo cáo doanh thu. |
| NguoiDaiDien | NVARCHAR(100) | NULL | — | Họ tên người đại diện ký kết hợp đồng theo hồ sơ pháp lý ban đầu. |
| SoDienThoaiLienHe | VARCHAR(15) | NULL | — | Số điện thoại liên hệ công việc của đối tác B2B (không dùng để xác thực đại diện cổng khách hàng). |
| TyLeChietKhau | DECIMAL(5,2) | NOT NULL · Mặc định: 0 | CK_HDB2B_ChietKhau: 0–50 (%) | Tỷ lệ chiết khấu ưu đãi cho đối tác B2B, áp dụng khi tính giá/đối soát theo hợp đồng. |
| ChuKyDoiSoat | NVARCHAR(20) | NOT NULL · Mặc định: N'Hàng tháng' | CK_HDB2B_ChuKy: ∈ {N'Hàng tuần', N'Hàng tháng'} | Chu kỳ chốt bảng kê công nợ và đối soát thanh toán với đối tác. |
| NgayChotSo | TINYINT | NOT NULL · Mặc định: 25 | CK_HDB2B_NgayChot: 1 ≤ NgayChotSo ≤ 28 | Ngày trong tháng chốt kỳ công nợ, giới hạn tới 28 để hợp lệ cho mọi tháng. |
| HanMucCongNo | DECIMAL(14,0) | NOT NULL · Mặc định: 0 | CK_HDB2B_HanMuc: ≥ 0 | Hạn mức công nợ tối đa được phép ghi nợ khi lập đơn B2B; vượt hạn mức cần Chủ tiệm phê duyệt. |
| NgayBatDau | DATE | NOT NULL | CK_HDB2B_NgayHieuLuc: NgayKetThuc ≥ NgayBatDau | Ngày hợp đồng bắt đầu có hiệu lực. |
| NgayKetThuc | DATE | NOT NULL | CK_HDB2B_NgayHieuLuc: NgayKetThuc ≥ NgayBatDau | Ngày hợp đồng hết hiệu lực; dùng xác định hợp đồng còn hiệu lực để cho phép ghi nợ B2B. |
| TrangThaiHopDong | NVARCHAR(30) | NOT NULL · Mặc định: N'Đang hiệu lực' | CK_HDB2B_TrangThai: ∈ {N'Đang hiệu lực', N'Tạm ngưng', N'Hết hạn', N'Đã thanh lý'} | Trạng thái pháp lý/vận hành của hợp đồng B2B. |
| GhiChu | NVARCHAR(400) | NULL | — | Ghi chú điều khoản đặc biệt, lịch thanh toán hoặc thông tin bổ sung của hợp đồng. |
| ThoiDiemTao | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | — | Thời điểm nhập hợp đồng vào hệ thống. |

#### 4.6.2 Bảng DAIDIENB2B (6 cột · 11 dòng dữ liệu)

`DAIDIENB2B` quản lý danh sách người đại diện được doanh nghiệp B2B ủy quyền tra cứu đơn, công nợ và xác nhận dịch vụ trên cổng khách hàng. Khóa chính `MaDaiDien` liên kết hợp đồng `MaHopDong` tới `HOPDONGB2B`; mỗi đại diện được định danh khi xác thực bằng số điện thoại thuộc hợp đồng đang hoạt động (chống IDOR). Chỉ mục lọc duy nhất `UX_DAIDIENB2B_HoatDong` bảo đảm trong cùng một hợp đồng không có hai đại diện đang hoạt động trùng số điện thoại; trạng thái `Đã thu hồi` vô hiệu hóa quyền truy cập mà vẫn lưu vết lịch sử.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaDaiDien | VARCHAR(20) | NOT NULL | PK | Mã người đại diện B2B duy nhất. |
| MaHopDong | VARCHAR(20) | NOT NULL | FK → HOPDONGB2B.MaHopDong | Hợp đồng B2B mà đại diện này thuộc quyền ủy thác. |
| HoTen | NVARCHAR(100) | NOT NULL | — | Họ tên người đại diện được doanh nghiệp cấp quyền. |
| SoDienThoai | VARCHAR(15) | NOT NULL | UX_DAIDIENB2B_HoatDong (unique lọc theo MaHopDong, SoDienThoai khi TrangThai = N'Đang hoạt động'); IX_DAIDIENB2B_SoDienThoai | Số điện thoại dùng xác thực OTP và nhận diện đại diện trên cổng khách hàng B2B; không trùng trong cùng hợp đồng khi đang hoạt động. |
| TrangThai | NVARCHAR(20) | NOT NULL · Mặc định: N'Đang hoạt động' | CK (TrangThai ∈ {N'Đang hoạt động', N'Đã thu hồi'}) | Trạng thái cấp quyền của đại diện; `Đã thu hồi` sẽ bị chặn truy cập tra cứu/công nợ. |
| NgayCapQuyen | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | — | Thời điểm doanh nghiệp/tiệm cấp quyền đại diện cho người này. |

#### 4.6.3 Bảng DONGIATB2B (2 cột · 527 dòng dữ liệu)

`DONGIATB2B` là bảng nối chuẩn hóa giữa đơn giặt sấy (`DONGIATSAY`) và hợp đồng B2B (`HOPDONGB2B`), tách quan hệ hợp đồng ra khỏi bảng đơn để tránh dư thừa dữ liệu hợp đồng/đơn. Khóa chính `MaDonGiat` bảo đảm một đơn chỉ gắn tối đa một hợp đồng B2B (quan hệ 1-nhiều từ hợp đồng tới đơn), còn `MaHopDong` là khóa ngoại chỉ mục `IX_DONGIATB2B_HopDong`. Trigger `trg_DonGiatB2B_ToanVen` kiểm tra tính hợp lệ của liên kết (hợp đồng còn hiệu lực, đúng khách hàng doanh nghiệp) và chặn xóa/ sửa sai lệch.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaDonGiat | VARCHAR(20) | NOT NULL | PK; FK → DONGIATSAY.MaDonGiat (FK_DGB2B_DONGIATSAY) | Đơn giặt sấy được lập cho đối tác B2B. |
| MaHopDong | VARCHAR(20) | NOT NULL | FK → HOPDONGB2B.MaHopDong (FK_DGB2B_HOPDONG); IX_DONGIATB2B_HopDong (MaHopDong, MaDonGiat) | Hợp đồng B2B điều chỉnh đơn hàng này, quyết định điều kiện ghi nợ, chiết khấu và kỳ chốt công nợ. |

#### 4.6.4 Bảng BANGKECONGNOB2B (16 cột · 89 dòng dữ liệu)

`BANGKECONGNOB2B` là chứng từ chốt công nợ định kỳ (tuần/tháng) cho từng hợp đồng B2B, ghi nhận số đơn, tổng tiền dịch vụ, tổng phí giao nhận và trạng thái thanh toán của kỳ. Khóa chính `MaBangKe` liên kết hợp đồng `MaHopDong`, nhân viên chốt `MaNhanVienChot` và (khi thanh toán) nhân viên thu/ca thu `MaNhanVienThu`, `MaCaLamViec`; các đơn thuộc kỳ được nối qua `CHITIETBANGKEB2B`. Ràng buộc `CK_BKB2B_TatToan` siết chặt quan hệ giữa trạng thái thanh toán với phương thức, thời điểm thanh toán và ca thu tiền; trigger `trg_BangKeB2B_BaoVeHopDong` khóa không cho chuyển bảng kê sang hợp đồng khác sau khi đã chốt.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaBangKe | VARCHAR(20) | NOT NULL | PK | Mã bảng kê công nợ B2B duy nhất (ví dụ: BK001). |
| MaHopDong | VARCHAR(20) | NOT NULL | FK → HOPDONGB2B.MaHopDong (FK_BKB2B_HOPDONG); IX_BANGKECONGNOB2B_HopDong_TT (MaHopDong, TrangThaiThanhToan, ThoiDiemThanhToan) | Hợp đồng B2B được lập bảng kê công nợ cho kỳ này. |
| TuNgay | DATE | NOT NULL | CK_BKB2B_KyChot: DenNgay ≥ TuNgay | Ngày bắt đầu kỳ đối soát (từ ngày). |
| DenNgay | DATE | NOT NULL | CK_BKB2B_KyChot: ≥ TuNgay | Ngày kết thúc kỳ đối soát (đến ngày), giới hạn các đơn được đưa vào kỳ. |
| SoDonTrongKy | INT | NOT NULL | CK_BKB2B_KyChot: > 0 | Tổng số đơn B2B được chốt trong kỳ bảng kê (bắt buộc dương). |
| TongTienDichVu | DECIMAL(14,0) | NOT NULL | CK_BKB2B_TongTien: ≥ 0 | Tổng tiền dịch vụ phát sinh của các đơn trong kỳ (chưa gồm phí giao nhận). |
| TongPhiGiaoNhan | DECIMAL(14,0) | NOT NULL · Mặc định: 0 | CK_BKB2B_TongTien: ≥ 0 | Tổng phí giao nhận của các đơn trong kỳ được lập kèm bảng kê. |
| HanThanhToan | DATE | NOT NULL | — | Ngày hạn cuối đối tác B2B phải thanh toán bảng kê; dùng tính công nợ quá hạn (`SoNgayQuaHan`). |
| ThoiDiemChot | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | — | Thời điểm hệ thống/nhân viên chốt bảng kê, đóng băng danh sách đơn trong kỳ. |
| MaNhanVienChot | VARCHAR(20) | NOT NULL | FK → NHANVIEN.MaNhanVien (FK_BKB2B_NVCHOT) | Nhân viên (thường là Chủ tiệm/kế toán quầy) thực hiện chốt bảng kê công nợ. |
| TrangThaiThanhToan | NVARCHAR(30) | NOT NULL · Mặc định: N'Chưa thanh toán' | CK_BKB2B_TrangThaiTT: ∈ {N'Chưa thanh toán', N'Đã thanh toán'} | Trạng thái tất toán của bảng kê; kết hợp CK_BKB2B_TatToan để ràng buộc đồng bộ với các cột thanh toán. |
| PhuongThucThanhToan | NVARCHAR(30) | NULL | CK_BKB2B_PTTT: ∈ {N'Tiền mặt', N'Chuyển khoản'}; CK_BKB2B_TatToan: NOT NULL khi Đã thanh toán | Hình thức đối tác thanh toán bảng kê; `NULL` khi chưa thanh toán. |
| ThoiDiemThanhToan | DATETIME2(0) | NULL | CK_BKB2B_TatToan: NOT NULL khi Đã thanh toán, NULL khi Chưa thanh toán | Thời điểm ghi nhận thu tiền bảng kê công nợ B2B. |
| MaCaLamViec | VARCHAR(20) | NULL | FK → CALAMVIEC.MaCaLamViec (FK_BKB2B_CALAMVIEC); CK_BKB2B_TatToan: bắt buộc khi thanh toán bằng Tiền mặt | Phiên ca thu tiền mặt của bảng kê B2B, dùng tổng hợp vào đối soát két của ca. |
| MaNhanVienThu | VARCHAR(20) | NULL | FK → NHANVIEN.MaNhanVien (FK_BKB2B_NVTHU); CK_BKB2B_TatToan: NOT NULL khi Đã thanh toán | Nhân viên thu tiền bảng kê; `NULL` khi chưa thanh toán. |
| GhiChu | NVARCHAR(400) | NULL | — | Ghi chú về thanh toán, điều chỉnh hoặc thỏa thuận gia hạn công nợ. |

#### 4.6.5 Bảng CHITIETBANGKEB2B (2 cột · 473 dòng dữ liệu)

`CHITIETBANGKEB2B` là bảng nối phức hợp thể hiện các đơn B2B đã được đưa vào một bảng kê công nợ cụ thể, với khóa chính `(MaDonGiat, MaBangKe)` và hai khóa ngoại tới `DONGIATB2B`, `BANGKECONGNOB2B`. Mỗi đơn B2B chỉ thuộc tối đa một bảng kê do `MaDonGiat` là khóa chính thành phần, ngăn tính trùng doanh thu/công nợ giữa các kỳ. Trigger `trg_ChiTietBangKeB2B_ToanVen` kiểm tra các đơn được chốt phải thuộc đúng hợp đồng của bảng kê và không trùng lặp.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaDonGiat | VARCHAR(20) | NOT NULL | PK (thành phần 1); FK → DONGIATB2B.MaDonGiat (FK_CTBK_DONGIATB2B) | Đơn giặt B2B được đưa vào kỳ đối soát. |
| MaBangKe | VARCHAR(20) | NOT NULL | PK (thành phần 2); FK → BANGKECONGNOB2B.MaBangKe (FK_CTBK_BANGKE); IX_CHITIETBANGKEB2B_BangKe (MaBangKe, MaDonGiat) | Bảng kê công nợ chứa đơn hàng này. |

#### 4.6.6 Bảng CHIPHIVANHANH (10 cột · 125 dòng dữ liệu)

`CHIPHIVANHANH` ghi nhận các khoản chi phí vận hành hàng ngày của tiệm (mặt bằng, điện, nước, bảo trì máy, marketing, lương nhân viên, khác) làm dữ liệu đầu vào cho báo cáo P&L tháng `vw_BaoCaoPnLThang`. Khóa chính `MaChiPhi` định danh phiếu chi; khóa ngoại `MaNhanVienGhiNhan` xác định Chủ tiệm là người ghi nhận chi phí. Ràng buộc `CK_CPVH_SoTien` yêu cầu số tiền dương; chỉ mục lọc duy nhất `UX_CHIPHIVANHANH_SoChungTu` chống nhập trùng chứng từ chi khi có số chứng từ, còn `IX_CHIPHIVANHANH_Ngay_Nhom` hỗ trợ tổng hợp chi phí theo ngày và nhóm.

| Tên cột | Kiểu dữ liệu | Null / Mặc định | Ràng buộc (PK/FK/UQ/CK) | Ý nghĩa nghiệp vụ |
|---|---|---|---|---|
| MaChiPhi | VARCHAR(20) | NOT NULL | PK | Mã khoản chi phí vận hành duy nhất (ví dụ: CP001). |
| NhomChiPhi | NVARCHAR(40) | NOT NULL | CK_CPVH_Nhom: ∈ {N'Mặt bằng', N'Điện', N'Nước', N'Bảo trì máy', N'Marketing', N'Lương nhân viên', N'Khác'} | Nhóm chi phí phục vụ phân tích cơ cấu chi phí và báo cáo P&L tháng. |
| TenKhoanChi | NVARCHAR(200) | NOT NULL | — | Diễn giải cụ thể khoản chi (ví dụ: Tiền điện tháng 03, Sửa máy sấy #2). |
| SoTien | DECIMAL(14,0) | NOT NULL | CK_CPVH_SoTien: > 0 | Số tiền chi (đồng), bắt buộc dương. |
| NgayChi | DATE | NOT NULL | IX_CHIPHIVANHANH_Ngay_Nhom (NgayChi, NhomChiPhi) | Ngày phát sinh khoản chi, dùng phân bổ chi phí vào kỳ kế toán/P&L theo tháng. |
| PhuongThucChi | NVARCHAR(30) | NOT NULL · Mặc định: N'Chuyển khoản' | CK_CPVH_PTTT: ∈ {N'Tiền mặt', N'Chuyển khoản'} | Hình thức chi trả khoản chi (tiền mặt hoặc chuyển khoản ngân hàng). |
| SoChungTu | VARCHAR(50) | NULL | UX_CHIPHIVANHANH_SoChungTu (unique lọc khi khác NULL) | Số hóa đơn/chứng từ gốc của khoản chi; nếu có thì không được trùng để tránh ghi nhận chi phí hai lần. |
| GhiChu | NVARCHAR(400) | NULL | — | Ghi chú đính kèm về hợp đồng, người nhận hoặc nội dung chi. |
| MaNhanVienGhiNhan | VARCHAR(20) | NOT NULL | FK → NHANVIEN.MaNhanVien (FK_CPVH_NHANVIEN) | Nhân viên (Chủ tiệm) ghi nhận khoản chi phí, chịu trách nhiệm về chứng từ. |
| ThoiDiemTao | DATETIME2(0) | NOT NULL · Mặc định: `sysdatetime()` | — | Thời điểm bản ghi chi phí được tạo trong hệ thống. |

---

## Chương 5: Ràng Buộc Toàn Vẹn, Chỉ Mục Tối Ưu & Kiến Trúc Mã Lỗi

Nếu Chương 4 mô tả *cấu trúc tĩnh* của 29 bảng, Chương 5 phân tích **lớp phòng thủ chủ động** giúp CSDL `EVO_Laundry` tự bảo vệ tính đúng đắn ngay cả khi tầng ứng dụng hoặc một câu lệnh ad-hoc vô tình vi phạm nghiệp vụ. Đây là điểm khác biệt căn bản giữa một đồ án Hệ Cơ sở dữ liệu đúng nghĩa và một ứng dụng CRUD: toàn bộ quy tắc sống còn được thực thi bằng đối tượng T-SQL gốc — **42 khóa ngoại theo chiến lược `NO ACTION`**, **73 ràng buộc `CHECK`** (đặc biệt là các biểu thức chống bẫy `NULL`/`UNKNOWN`), **30 chỉ mục ngoài khóa chính** (gồm 8 ràng buộc `UNIQUE`, 8 chỉ mục lọc `UNIQUE` và 14 chỉ mục tối ưu hiệu năng) và **121 mã lỗi nghiệp vụ** được phát sinh bằng `THROW 5xxxx, N'...', 1` từ trigger và stored procedure. Các số liệu dưới đây được đối chiếu trực tiếp từ `database/01_create_database_and_tables.sql`, `04_triggers.sql`, `05_stored_procedures.sql` và xác minh từ metadata SQL Server của CSDL `EVO_Laundry`.

### 5.1 Chiến Lược Khóa Ngoại `NO ACTION` & Sơ Đồ Tham Chiếu 42 Quan Hệ

Toàn bộ 42 quan hệ tham chiếu trong lược đồ đều dùng hành vi mặc định của SQL Server là **`ON DELETE NO ACTION` / `ON UPDATE NO ACTION`** (thường được viết gọn là `NO ACTION`). Nói cách khác, dự án **chủ động không sử dụng `CASCADE` hay `SET NULL`**. Đây là quyết định thiết kế có chủ đích xuất phát từ bốn đặc thù của EVO Laundry:

1. **Bảo toàn chứng từ tài chính và nhật ký kiểm toán.** `DONGIATSAY` là đầu mối của `CHITIETDONGIAT`, `YEUCAUGIAONHAN`, `LICHSUGIAONHAN`, `GIAHANLUUKHO`, `SUCOBOITHUONG`, `THANHLYDOTON`, `CHITIETBANGKEB2B`... Nếu xóa một đơn giặt theo cơ chế `CASCADE`, toàn bộ dòng tiền, lịch sử giao nhận và liên kết bảng kê B2B sẽ bị xóa theo, phá vỡ đối soát doanh thu và P&L tháng. Thay vì xóa vật lý, nghiệp vụ chuyển trạng thái mềm (`TrangThaiDon = N'Đã hủy'`, `NHANVIEN.TrangThaiLamViec = N'Đã nghỉ việc'`, `HOPDONGB2B.TrangThaiHopDong = N'Đã thanh lý'`).
2. **Ngăn chặn thao tác xóa nhầm dây chuyền.** `NO ACTION` chặn ngay câu lệnh `DELETE` hoặc cập nhật khóa cha nếu còn ít nhất một dòng con tham chiếu. Ứng dụng buộc phải xử lý nghiệp vụ tường minh (hủy đơn, ngừng hợp đồng, ngừng nhân viên) thay vì để CSDL tự động "dọn dẹp" theo ý người viết câu lệnh.
3. **Tôn trọng tính bất biến của lịch sử.** Các bảng như `LICHSUGIAONHAN`, `NHATKYTHAOTAC`, `BANGKECONGNOB2B`, `CHIPHIVANHANH` là sổ cái nghiệp vụ. Chúng được bảo vệ tới hai lớp: khóa ngoại `NO ACTION` ở tầng quan hệ và trigger bảo vệ trạng thái đã chốt/đã thanh toán (ví dụ `trg_BangKeB2B_BaoVeHopDong`, `trg_CaLamViec_BaoVeTrangThai`).
4. **Kiểm soát được các khóa ngoại nullable.** Nhiều cột tham chiếu được phép `NULL` đúng theo vòng đời nghiệp vụ: đơn chưa thanh toán thì `DONGIATSAY.MaCaLamViec` và `MaKhuyenMai` để `NULL`; phiếu gia hạn chưa thu tiền mặt thì `GIAHANLUUKHO.MaCaLamViec` để `NULL`; đơn chưa gắn hợp đồng B2B thì không có dòng `DONGIATB2B`. Với `NO ACTION`, FK chỉ kiểm tra khi cột con khác `NULL`, còn các ràng buộc `CHECK` ở mục 5.2 mới là nơi ép buộc quan hệ giữa "có giá trị hay để trống" với phương thức thanh toán (ví dụ hễ thu tiền mặt thì bắt buộc phải có ca làm việc).

Một chi tiết đáng chú ý là khóa ngoại `FK_CTBK_DONGIATB2B` buộc `CHITIETBANGKEB2B.MaDonGiat` tham chiếu tới `DONGIATB2B.MaDonGiat` (chứ không phải thẳng `DONGIATSAY.MaDonGiat`). Nhờ vậy, **chỉ đơn đã được gắn hợp đồng B2B mới có thể vào bảng kê công nợ**, hiện thực hóa quy tắc BCNF và chống ghi nhận công nợ B2B cho đơn lẻ. Tương tự, `CHITIETBANGKEB2B.MaBangKe` tham chiếu `BANGKECONGNOB2B`, còn `BANGKECONGNOB2B.MaHopDong` tham chiếu `HOPDONGB2B`; cặp này kết hợp với `FK_CTBK_DONGIATB2B` để trigger `trg_ChiTietBangKeB2B_ToanVen` kiểm tra đơn và bảng kê thuộc cùng một hợp đồng.

Bốn khóa ngoại mang tên tự sinh của SQL Server (`FK__DAIDIENB2__MaHop__2CBDA3B5`, `FK__LICHSUGIA__MaNha__2334397B`, `FK__LICHSUGIA__MaYeu__22401542`, `FK__SODIACHIK__MaKha__27F8EE98`) xuất phát từ khai báo `REFERENCES` mức cột trong `01_create_database_and_tables.sql`. Báo cáo giữ nguyên tên vật lý này để bảo đảm khả năng truy vết chính xác tới `sys.foreign_keys` của CSDL đang chạy; không đổi tên vì việc đổi tên sẽ làm lệch catalog và các script kiểm thử hiện hành.

**Bảng 5.1. Danh mục đầy đủ 42 khóa ngoại trong CSDL `EVO_Laundry`**

| STT | Tên khóa ngoại | Bảng con (cột) | Bảng cha (cột) | Ý nghĩa nghiệp vụ |
|---:|---|---|---|---|
| 1 | `FK_BKB2B_CALAMVIEC` | BANGKECONGNOB2B.MaCaLamViec | CALAMVIEC.MaCaLamViec | Ca làm việc đã thu tiền tất toán bảng kê (bắt buộc khi thu tiền mặt; để NULL nếu chưa tất toán hoặc chuyển khoản). |
| 2 | `FK_BKB2B_HOPDONG` | BANGKECONGNOB2B.MaHopDong | HOPDONGB2B.MaHopDong | Bảng kê đối soát công nợ thuộc về một hợp đồng B2B cụ thể. |
| 3 | `FK_BKB2B_NVCHOT` | BANGKECONGNOB2B.MaNhanVienChot | NHANVIEN.MaNhanVien | Nhân viên lập và chốt bảng kê công nợ trong kỳ đối soát. |
| 4 | `FK_BKB2B_NVTHU` | BANGKECONGNOB2B.MaNhanVienThu | NHANVIEN.MaNhanVien | Nhân viên thu tiền tất toán bảng kê (bắt buộc khi bảng kê đã thanh toán). |
| 5 | `FK_CALAMVIEC_CA` | CALAMVIEC.MaCa | CA.MaCa | Phiên trực ca thuộc một trong ba khung ca chuẩn Sáng/Chiều/Tối trong bảng CA. |
| 6 | `FK_CALAMVIEC_NHANVIEN` | CALAMVIEC.MaNhanVien | NHANVIEN.MaNhanVien | Nhân viên đảm nhiệm phiên ca và chịu trách nhiệm đối soát két tiền mặt của ca. |
| 7 | `FK_CPVH_NHANVIEN` | CHIPHIVANHANH.MaNhanVienGhiNhan | NHANVIEN.MaNhanVien | Nhân viên (thường là Chủ tiệm) ghi nhận khoản chi phí vận hành hoặc chi trả lương. |
| 8 | `FK_CTBK_BANGKE` | CHITIETBANGKEB2B.MaBangKe | BANGKECONGNOB2B.MaBangKe | Đơn giặt B2B được gom vào bảng kê công nợ kỳ đối soát nào. |
| 9 | `FK_CTBK_DONGIATB2B` | CHITIETBANGKEB2B.MaDonGiat | DONGIATB2B.MaDonGiat | Chỉ đơn giặt đã gắn hợp đồng B2B (DONGIATB2B) mới được đưa vào bảng kê công nợ (ràng buộc toàn vẹn BCNF). |
| 10 | `FK_CTDG_DICHVU` | CHITIETDONGIAT.MaDichVu | DICHVU.MaDichVu | Dòng chi tiết đơn giặt sử dụng dịch vụ nào trong bảng giá niêm yết. |
| 11 | `FK_CTDG_DONGIATSAY` | CHITIETDONGIAT.MaDonGiat | DONGIATSAY.MaDonGiat | Dòng chi tiết dịch vụ trực thuộc đơn giặt sấy nào (quan hệ cha – con của tờ phiếu). |
| 12 | `FK_CTPN_PHIEUNHAP` | CHITIETPHIEUNHAP.MaPhieuNhap | PHIEUNHAPVATTU.MaPhieuNhap | Dòng vật tư nhập kho thuộc phiếu nhập vật tư nào. |
| 13 | `FK_CTPN_VATTU` | CHITIETPHIEUNHAP.MaVatTu | VATTU.MaVatTu | Loại vật tư tiêu hao được nhập trong dòng chi tiết phiếu nhập. |
| 14 | `FK__DAIDIENB2__MaHop__2CBDA3B5` | DAIDIENB2B.MaHopDong | HOPDONGB2B.MaHopDong | Tài khoản đại diện B2B được cấp quyền theo một hợp đồng cụ thể (chống IDOR xuyên hợp đồng). |
| 15 | `FK_DGDV_DONGIATSAY` | DANHGIADICHVU.MaDonGiat | DONGIATSAY.MaDonGiat | Phiếu đánh giá chất lượng gắn với đơn giặt đã hoàn tất (tối đa 1 đánh giá/đơn). |
| 16 | `FK_DLO_DONGIATSAY` | DATLICHONLINE.MaDonGiat | DONGIATSAY.MaDonGiat | Yêu cầu đặt lịch online đã xác nhận được nối với đơn giặt thực tế phát sinh tại quầy. |
| 17 | `FK_DLO_NHANVIEN` | DATLICHONLINE.MaNhanVienXuLy | NHANVIEN.MaNhanVien | Nhân viên xác nhận hoặc hủy yêu cầu đặt lịch online. |
| 18 | `FK_DICHVU_NHOMDICHVU` | DICHVU.NhomDichVu | NHOMDICHVU.NhomDichVu | Dịch vụ thuộc nhóm dịch vụ nào, qua đó kế thừa đơn vị tính chuẩn Kg/Chiếc. |
| 19 | `FK_DGB2B_DONGIATSAY` | DONGIATB2B.MaDonGiat | DONGIATSAY.MaDonGiat | Đơn giặt sấy được gắn với hợp đồng B2B (mỗi đơn tối đa một hợp đồng). |
| 20 | `FK_DGB2B_HOPDONG` | DONGIATB2B.MaHopDong | HOPDONGB2B.MaHopDong | Hợp đồng B2B quy định chiết khấu, hạn mức và kỳ đối soát áp dụng cho đơn. |
| 21 | `FK_DONGIATSAY_CALAMVIEC` | DONGIATSAY.MaCaLamViec | CALAMVIEC.MaCaLamViec | Ca thu tiền tại quầy đã tiếp nhận và thanh toán cho đơn giặt. |
| 22 | `FK_DONGIATSAY_KHACHHANG` | DONGIATSAY.MaKhachHang | KHACHHANG.MaKhachHang | Khách hàng chủ sở hữu đơn giặt (bao gồm cả khách vãng lai có SĐT NULL). |
| 23 | `FK_DONGIATSAY_KHUYENMAI` | DONGIATSAY.MaKhuyenMai | KHUYENMAI.MaKhuyenMai | Mã khuyến mãi đã áp dụng cho đơn; NULL nếu đơn không dùng khuyến mãi. |
| 24 | `FK_DONGIATSAY_NHANVIEN` | DONGIATSAY.MaNhanVien | NHANVIEN.MaNhanVien | Nhân viên tiếp nhận/lập đơn giặt và là người tính hoa hồng doanh thu. |
| 25 | `FK_GHLK_CALAMVIEC` | GIAHANLUUKHO.MaCaLamViec | CALAMVIEC.MaCaLamViec | Ca làm việc đã thu phí gia hạn lưu kho (bắt buộc khi thanh toán tiền mặt). |
| 26 | `FK_GHLK_DONGIATSAY` | GIAHANLUUKHO.MaDonGiat | DONGIATSAY.MaDonGiat | Giao dịch gia hạn lưu kho thuộc về đơn hàng tồn quá hạn nào. |
| 27 | `FK_GHLK_NHANVIEN` | GIAHANLUUKHO.MaNhanVien | NHANVIEN.MaNhanVien | Nhân viên lập hoặc xác nhận giao dịch gia hạn lưu kho. |
| 28 | `FK_HDB2B_KHACHHANG` | HOPDONGB2B.MaKhachHang | KHACHHANG.MaKhachHang | Doanh nghiệp/B2B giữ vai trò chủ thể pháp lý của hợp đồng giặt sấy. |
| 29 | `FK__LICHSUGIA__MaNha__2334397B` | LICHSUGIAONHAN.MaNhanVienThucHien | NHANVIEN.MaNhanVien | Nhân viên/quầy hoặc shipper thực hiện lần chuyển trạng thái giao nhận được ghi vết. |
| 30 | `FK__LICHSUGIA__MaYeu__22401542` | LICHSUGIAONHAN.MaYeuCauGiaoNhan | YEUCAUGIAONHAN.MaYeuCauGiaoNhan | Dòng nhật ký chuyển trạng thái thuộc về lượt yêu cầu giao nhận nào. |
| 31 | `FK_NKTT_NHANVIEN` | NHATKYTHAOTAC.MaNhanVien | NHANVIEN.MaNhanVien | Nhân viên thực hiện thao tác nghiệp vụ được ghi vào sổ nhật ký kiểm toán. |
| 32 | `FK_PHIEUNHAP_NCC` | PHIEUNHAPVATTU.MaNhaCungCap | NHACUNGCAP.MaNhaCungCap | Nhà cung cấp cung cấp vật tư cho phiếu nhập kho. |
| 33 | `FK__SODIACHIK__MaKha__27F8EE98` | SODIACHIKHACHHANG.MaKhachHang | KHACHHANG.MaKhachHang | Địa chỉ giao nhận nằm trong sổ địa chỉ của khách hàng nào (chống IDOR sổ địa chỉ). |
| 34 | `FK_SUCO_DONGIATSAY` | SUCOBOITHUONG.MaDonGiat | DONGIATSAY.MaDonGiat | Hồ sơ sự cố hư hỏng gắn với đơn giặt bị ảnh hưởng để khống chế trần bồi thường. |
| 35 | `FK_SDVT_NHANVIEN` | SUDUNGVATTU.MaNhanVien | NHANVIEN.MaNhanVien | Nhân viên thực hiện ghi nhận xuất dùng vật tư tiêu hao. |
| 36 | `FK_SDVT_VATTU` | SUDUNGVATTU.MaVatTu | VATTU.MaVatTu | Loại vật tư tiêu hao được khấu trừ khỏi tồn kho. |
| 37 | `FK_TLDT_CALAMVIEC` | THANHLYDOTON.MaCaLamViec | CALAMVIEC.MaCaLamViec | Ca thu tiền bán thanh lý đồ tồn trên Kệ 2hand (bắt buộc nếu thu tiền mặt). |
| 38 | `FK_TLDT_CHUTIEM` | THANHLYDOTON.MaChuTiem | NHANVIEN.MaNhanVien | Chủ tiệm là người duy nhất có quyền lập và chốt thanh lý đồ tồn. |
| 39 | `FK_TLDT_DONGIATSAY` | THANHLYDOTON.MaDonGiat | DONGIATSAY.MaDonGiat | Đơn tồn quá hạn được xử lý thanh lý (quan hệ 1:1 nhờ ràng buộc UNIQUE). |
| 40 | `FK_YCGN_CaCOD` | YEUCAUGIAONHAN.MaCaThuHoiCOD | CALAMVIEC.MaCaLamViec | Ca làm việc đã quy tiền thu hộ COD từ shipper về két quầy. |
| 41 | `FK_YCGN_DONGIATSAY` | YEUCAUGIAONHAN.MaDonGiat | DONGIATSAY.MaDonGiat | Lượt lấy đồ hoặc giao trả tận nơi gắn với một đơn giặt sấy. |
| 42 | `FK_YCGN_NHANVIEN` | YEUCAUGIAONHAN.MaNhanVien | NHANVIEN.MaNhanVien | Shipper/nhân viên được phân công nhận và thực hiện lượt giao nhận. |

Nhìn vào phân bố có thể thấy `DONGIATSAY` là nút trung tâm của đồ thị tham chiếu (được tham chiếu bởi `CHITIETDONGIAT`, `DONGIATB2B`, `YEUCAUGIAONHAN`, `GIAHANLUUKHO`, `SUCOBOITHUONG`, `THANHLYDOTON`, `DATLICHONLINE`, `DANHGIADICHVU`), còn `NHANVIEN` là chủ thể của mọi dấu vết thao tác: người lập đơn, người mở ca, người chốt bảng kê, người ghi chi phí, shipper thực hiện, chủ tiệm thanh lý. Cấu trúc này khiến bất kỳ thao tác xóa cứng một nhân viên hay một đơn giặt đều bị chặn lại, đúng với yêu cầu bảo toàn dữ liệu kế toán — kiểm toán của dự án.

### 5.2 Ràng Buộc `CHECK` & Bẫy Logic Ba Giá Trị (`NULL` / `UNKNOWN`)

#### 5.2.1 Nguyên lý ba giá trị trong SQL và lý do phải đặt cặp điều kiện `IS NULL` / `IS NOT NULL`

Ràng buộc `CHECK` trong SQL Server **chỉ từ chối mệnh đề cho kết quả `FALSE`**. Khi mệnh đề trả về `TRUE` hoặc `UNKNOWN` (do có `NULL`), dòng dữ liệu vẫn được chấp nhận. Đây chính là "bẫy" khiến nhiều lược đồ viết `CHECK (A <> 0)` hay `CHECK (A IS NULL AND B = 0) OR ...` mà tưởng là đã kiểm tra chặt nhưng thực tế `NULL` có thể lọt qua. Trong SQL Server:

- `NULL = 0`, `NULL <> 0`, `NULL > 0` đều cho `UNKNOWN`.
- `TRUE OR UNKNOWN` = `TRUE`; `FALSE OR UNKNOWN` = `UNKNOWN`; `UNKNOWN AND TRUE` = `UNKNOWN`.
- Vì `CHECK` bỏ qua `UNKNOWN`, một biểu thức như `(A IS NULL AND B = 0) OR (A IS NOT NULL)` có thể bị lọt trạng thái `A IS NULL` và `B IS NULL` nếu cột `B` cho phép `NULL`: nhánh đầu thành `TRUE AND UNKNOWN = UNKNOWN`, nhánh sau `FALSE`, kết quả `UNKNOWN OR FALSE = UNKNOWN`, và CSDL chấp nhận dòng sai! Do đó, biểu thức này **chỉ an toàn tuyệt đối khi `B` được khai báo `NOT NULL`** (có giá trị mặc định nếu cần). Trong lược đồ EVO Laundry, mọi cột tham gia kiểu bẫy ấy đều được thiết kế `NOT NULL` kèm `DEFAULT`, điển hình:
  - `KHACHHANG.DiemTichLuy INT NOT NULL DEFAULT (0)` cùng `CK_KHACHHANG_VangLaiKhongDiem CHECK (SoDienThoai IS NOT NULL OR DiemTichLuy = 0)`. Nếu `SoDienThoai` khác `NULL` thì nhánh đầu `TRUE` nên điểm không bị ràng buộc; nếu `SoDienThoai IS NULL` (khách vãng lai) thì nhánh đầu `FALSE`, buộc nhánh hai `DiemTichLuy = 0` phải `TRUE`, mà `DiemTichLuy` `NOT NULL` nên không thể rơi vào `UNKNOWN`. Quy tắc khách vãng lai không tích/không đổi điểm được khóa chặt ở mức bảng.
  - `DONGIATSAY.SoTienGiam DECIMAL(12,0) NOT NULL DEFAULT (0)` cùng `CK_DONGIATSAY_KhuyenMai CHECK (SoTienGiam >= 0 AND (MaKhuyenMai IS NOT NULL OR SoTienGiam = 0))`. Khi không gắn mã khuyến mãi (`MaKhuyenMai IS NULL`) thì bắt buộc `SoTienGiam = 0`; còn khi có mã thì `SoTienGiam >= 0` và được phép giảm giá. Cột `SoTienGiam` khai báo `NOT NULL` đã loại bỏ khả năng `SoTienGiam = 0` trả về `UNKNOWN` rồi lọt qua `CHECK`.
  - `CALAMVIEC.TrangThaiChotCa NVARCHAR(30) NOT NULL` cùng `CK_CALAMVIEC_KhongGiuKet CHECK (TrangThaiChotCa <> N'Không giữ két' OR (SoTienTheoSo = 0 AND SoTienThucNhan IS NULL AND ThoiGianBanGiao IS NULL))`. Với ca giữ két, nhánh đầu đúng nên không áp đặt; với ca `Không giữ két`, nhánh đầu sai, buộc cả ba điều kiện sau cùng đúng. Việc dùng `IS NULL` sinh giá trị boolean `TRUE`/`FALSE` thay vì `= NULL` sinh `UNKNOWN`, nên biểu thức không bao giờ bị vô hiệu bởi bẫy ba giá trị. Tương tự là `CK_GHLK_TienMatCa`, `CK_BKB2B_TatToan`, `CK_TLDT_ThucThu` khi ràng buộc chéo giữa phương thức thanh toán, trạng thái và mã ca.

#### 5.2.2 Các mẫu ràng buộc chính trong 73 `CHECK`

73 ràng buộc `CHECK` được tổ chức thành bốn nhóm mục đích rõ ràng: **(i) miền giá trị chuẩn** cho các cột trạng thái/phân loại (ví dụ `CK_DONGIATSAY_TrangThaiDon`, `CK_CALAMVIEC_TrangThaiChotCa`, `CK_NHANVIEN_VaiTro`); **(ii) biên số học và thời gian** (ví dụ `CK_CTDG_SoLuong`, `CK_DICHVU_DonGia`, `CK_DONGIATSAY_DiemSuDung` buộc điểm là bội số 100, `CK_CA_KhungGio`, `CK_HDB2B_NgayChot` 1–28 để an toàn với mọi tháng); **(iii) bất biến cặp `NULL`/`NOT NULL`** (ví dụ `CK_YCGN_MocCOD` buộc `MaCaThuHoiCOD` và `ThoiDiemThuHoiCOD` cùng `NULL` hoặc cùng khác `NULL` kèm `SoTienThuHo > 0` và trạng thái `N'Giao thành công'`; `CK_KHUYENMAI_NgayGio` buộc khung giờ áp dụng cùng `NULL` hoặc cùng có giá trị và giờ kết thúc lớn hơn giờ bắt đầu); **(iv) bất biến chéo trạng thái — tiền — ca** như `CK_TLDT_ThucThu`, `CK_BKB2B_TatToan`, `CK_GHLK_TienMatCa`. Những biểu thức này là lưới an toàn cuối cùng kể cả khi một stored procedure bị gọi sai tham số hoặc bị bỏ qua tầng kiểm tra ứng dụng; trigger và stored procedure ở Chương 7 sẽ bổ sung các quy tắc phức tạp cần đọc nhiều bảng mà `CHECK` không thể diễn đạt.

**Bảng 5.2. Danh mục đầy đủ 73 ràng buộc `CHECK` trong CSDL `EVO_Laundry`**

| STT | Bảng | Tên ràng buộc | Định nghĩa T-SQL | Ý nghĩa nghiệp vụ |
|---:|---|---|---|---|
| 1 | BANGKECONGNOB2B | `CK_BKB2B_KyChot` | `([DenNgay]>=[TuNgay] AND [SoDonTrongKy]>(0))` | Kỳ đối soát phải có Đến ngày ≥ Từ ngày và bảng kê phải gom tối thiểu 1 đơn trong kỳ. |
| 2 | BANGKECONGNOB2B | `CK_BKB2B_PTTT` | `([PhuongThucThanhToan] IS NULL OR ([PhuongThucThanhToan]=N'Chuyển khoản' OR [PhuongThucThanhToan]=N'Tiền mặt'))` | Phương thức thanh toán bảng kê chỉ được NULL (chưa tất toán) hoặc thuộc {Tiền mặt, Chuyển khoản}. |
| 3 | BANGKECONGNOB2B | `CK_BKB2B_TatToan` | `([TrangThaiThanhToan]=N'Chưa thanh toán' AND [PhuongThucThanhToan] IS NULL AND [ThoiDiemThanhToan] IS NULL AND [MaCaLamViec] IS NULL AND [MaNhanVienThu] IS NULL OR [TrangThaiThanhToan]=N'Đã thanh toán' AND ([PhuongThucThanhToan]=N'Chuyển khoản' OR [PhuongThucThanhToan]=N'Tiền mặt') AND [ThoiDiemThanhToan] IS NOT NULL AND [MaNhanVienThu] IS NOT NULL AND ([PhuongThucThanhToan]<>N'Tiền mặt' OR [MaCaLamViec] IS NOT NULL))` | Khóa cứng hai trạng thái tất toán: chưa thanh toán thì mọi trường tiền/ca/nhân viên thu phải NULL; đã thanh toán thì phải đủ phương thức, thời điểm, nhân viên thu và ca nếu thu tiền mặt. |
| 4 | BANGKECONGNOB2B | `CK_BKB2B_TongTien` | `([TongTienDichVu]>=(0) AND [TongPhiGiaoNhan]>=(0))` | Tổng tiền dịch vụ và tổng phí giao nhận trên bảng kê không được âm. |
| 5 | BANGKECONGNOB2B | `CK_BKB2B_TrangThaiTT` | `([TrangThaiThanhToan]=N'Đã thanh toán' OR [TrangThaiThanhToan]=N'Chưa thanh toán')` | Trạng thái thanh toán bảng kê chỉ nhận 'Chưa thanh toán' hoặc 'Đã thanh toán'. |
| 6 | CA | `CK_CA_KhungGio` | `([GioKetThuc]>[GioBatDau])` | Giờ kết thúc ca phải lớn hơn giờ bắt đầu ca (khung ca hợp lệ). |
| 7 | CALAMVIEC | `CK_CALAMVIEC_GioVaoRa` | `([GioRa] IS NULL OR [GioVao] IS NULL OR [GioRa]>=[GioVao])` | Không cho phép chấm công ra ca trước thời điểm vào ca (bỏ qua nếu một trong hai mốc còn trống). |
| 8 | CALAMVIEC | `CK_CALAMVIEC_KhongGiuKet` | `([TrangThaiChotCa]<>N'Không giữ két' OR [SoTienTheoSo]=(0) AND [SoTienThucNhan] IS NULL AND [ThoiGianBanGiao] IS NULL)` | Ca ở trạng thái 'Không giữ két' phải có tiền theo sổ = 0, tiền thực nhận NULL và thời điểm bàn giao NULL (không để dữ liệu két mâu thuẫn). |
| 9 | CALAMVIEC | `CK_CALAMVIEC_SoTien` | `([SoTienTheoSo]>=(0) AND ([SoTienThucNhan] IS NULL OR [SoTienThucNhan]>=(0)))` | Tiền mặt theo sổ và tiền thực nhận (nếu có) không được âm. |
| 10 | CALAMVIEC | `CK_CALAMVIEC_TrangThaiCong` | `([TrangThaiCong]=N'Nghỉ có phép' OR [TrangThaiCong]=N'Vắng mặt' OR [TrangThaiCong]=N'Về sớm' OR [TrangThaiCong]=N'Đi trễ' OR [TrangThaiCong]=N'Đúng giờ')` | Trạng thái chấm công chỉ thuộc 5 nhãn chuẩn: Đúng giờ, Đi trễ, Về sớm, Vắng mặt, Nghỉ có phép. |
| 11 | CALAMVIEC | `CK_CALAMVIEC_TrangThaiChotCa` | `([TrangThaiChotCa]=N'Không giữ két' OR [TrangThaiChotCa]=N'Đã đối soát' OR [TrangThaiChotCa]=N'Đã chốt ca' OR [TrangThaiChotCa]=N'Đang mở')` | Trạng thái chốt ca chỉ thuộc 4 nhãn: Đang mở, Đã chốt ca, Đã đối soát, Không giữ két. |
| 12 | CHIPHIVANHANH | `CK_CPVH_Nhom` | `([NhomChiPhi]=N'Khác' OR [NhomChiPhi]=N'Lương nhân viên' OR [NhomChiPhi]=N'Marketing' OR [NhomChiPhi]=N'Bảo trì máy' OR [NhomChiPhi]=N'Nước' OR [NhomChiPhi]=N'Điện' OR [NhomChiPhi]=N'Mặt bằng')` | Nhóm chi phí vận hành chỉ thuộc 7 nhóm chuẩn phục vụ bóc tách P&L (Mặt bằng, Điện, Nước, Bảo trì máy, Marketing, Lương nhân viên, Khác). |
| 13 | CHIPHIVANHANH | `CK_CPVH_PTTT` | `([PhuongThucChi]=N'Chuyển khoản' OR [PhuongThucChi]=N'Tiền mặt')` | Phương thức chi chỉ chấp nhận Tiền mặt hoặc Chuyển khoản. |
| 14 | CHIPHIVANHANH | `CK_CPVH_SoTien` | `([SoTien]>(0))` | Mọi khoản chi phí ghi nhận vào sổ phải có số tiền dương (> 0). |
| 15 | CHITIETDONGIAT | `CK_CTDG_DonGia` | `([DonGiaApDung]>(0))` | Đơn giá snapshot tại thời điểm lập đơn phải là số dương. |
| 16 | CHITIETDONGIAT | `CK_CTDG_GiaSan` | `([MucGiaToiThieuApDung]>=(0))` | Mức giá sàn tối thiểu snapshot không được âm. |
| 17 | CHITIETDONGIAT | `CK_CTDG_SoLuong` | `([SoLuong]>=(0))` | Số lượng dòng dịch vụ ≥ 0: cho phép bằng 0 với dịch vụ Kg chờ cân sau giặt, cấm số âm. |
| 18 | CHITIETPHIEUNHAP | `CK_CTPN_SoLuongGia` | `([SoLuongNhap]>(0) AND [DonGiaNhap]>=(0))` | Dòng nhập kho phải có số lượng nhập dương và đơn giá nhập không âm. |
| 19 | DAIDIENB2B | `CK__DAIDIENB2__Trang__2EA5EC27` | `([TrangThai]=N'Đã thu hồi' OR [TrangThai]=N'Đang hoạt động')` | Tài khoản đại diện B2B chỉ ở trạng thái 'Đang hoạt động' hoặc 'Đã thu hồi'. |
| 20 | DANHGIADICHVU | `CK_DGDV_SoSao` | `([SoSao]>=(1) AND [SoSao]<=(5))` | Số sao đánh giá dịch vụ phải nằm trong thang điểm 1–5. |
| 21 | DATLICHONLINE | `CK__DATLICHON__Nguoi__671F4F74` | `([NguoiHuy]=N'Nhân viên' OR [NguoiHuy]=N'Khách hàng')` | Người hủy lịch online (nếu có) chỉ là 'Khách hàng' hoặc 'Nhân viên'. |
| 22 | DATLICHONLINE | `CK_DLO_TrangThai` | `([TrangThaiDatLich]=N'Đã hủy' OR [TrangThaiDatLich]=N'Đã xác nhận' OR [TrangThaiDatLich]=N'Chờ xác nhận')` | Trạng thái đặt lịch online chỉ thuộc 3 nhãn: Chờ xác nhận, Đã xác nhận, Đã hủy. |
| 23 | DICHVU | `CK_DICHVU_DonGia` | `([DonGiaNiemYet]>(0))` | Đơn giá niêm yết của dịch vụ phải dương (> 0). |
| 24 | DICHVU | `CK_DICHVU_GiaSan` | `([MucGiaToiThieu]>=(0))` | Mức giá sàn tối thiểu của dịch vụ không được âm. |
| 25 | DICHVU | `CK_DICHVU_TrangThai` | `([TrangThaiApDung]=N'Ngừng áp dụng' OR [TrangThaiApDung]=N'Đang áp dụng')` | Trạng thái áp dụng dịch vụ chỉ là 'Đang áp dụng' hoặc 'Ngừng áp dụng'. |
| 26 | DONGIATSAY | `CK_DONGIATSAY_DiemSuDung` | `([DiemSuDung]>=(0) AND [DiemSuDung]%(100)=(0))` | Điểm sử dụng không âm và phải là bội số của 100 (quy tắc 100 điểm = 1.000đ). |
| 27 | DONGIATSAY | `CK_DONGIATSAY_KhuyenMai` | `([SoTienGiam]>=(0) AND ([MaKhuyenMai] IS NOT NULL OR [SoTienGiam]=(0)))` | Số tiền giảm không âm; nếu không gắn mã khuyến mãi thì số tiền giảm phải bằng 0 (chặn giảm giá mồ côi). |
| 28 | DONGIATSAY | `CK_DONGIATSAY_PhuongThucTT` | `([PhuongThucThanhToan] IS NULL OR ([PhuongThucThanhToan]=N'Ghi nợ B2B' OR [PhuongThucThanhToan]=N'Chuyển khoản' OR [PhuongThucThanhToan]=N'Tiền mặt'))` | Phương thức thanh toán đơn để NULL (chưa thanh toán) hoặc thuộc {Tiền mặt, Chuyển khoản, Ghi nợ B2B}. |
| 29 | DONGIATSAY | `CK_DONGIATSAY_ThoiGianHen` | `([ThoiGianHenTra]>=[ThoiDiemTao])` | Thời gian hẹn trả đồ phải lớn hơn hoặc bằng thời điểm tạo đơn. |
| 30 | DONGIATSAY | `CK_DONGIATSAY_TrangThaiDon` | `([TrangThaiDon]=N'Đã hủy' OR [TrangThaiDon]=N'Đã trả hàng' OR [TrangThaiDon]=N'Chờ trả hàng' OR [TrangThaiDon]=N'Đang sấy/là' OR [TrangThaiDon]=N'Đang giặt' OR [TrangThaiDon]=N'Tiếp nhận')` | Trạng thái đơn giặt chỉ thuộc luồng 6 bước hợp lệ: Tiếp nhận → Đang giặt → Đang sấy/là → Chờ trả hàng → Đã trả hàng/Đã hủy. |
| 31 | DONGIATSAY | `CK_DONGIATSAY_TrangThaiTT` | `([TrangThaiThanhToan]=N'Ghi nợ B2B' OR [TrangThaiThanhToan]=N'Đã thanh toán' OR [TrangThaiThanhToan]=N'Chưa thanh toán')` | Trạng thái thanh toán đơn chỉ thuộc {Chưa thanh toán, Đã thanh toán, Ghi nợ B2B} (khách lẻ B2C bị chặn ghi nợ ở tầng SP/trigger). |
| 32 | GIAHANLUUKHO | `CK_GHLK_Kenh` | `([KenhYeuCau]=N'Điện thoại/Zalo' OR [KenhYeuCau]=N'Cổng khách hàng' OR [KenhYeuCau]=N'Tại quầy')` | Kênh yêu cầu gia hạn lưu kho chỉ thuộc {Tại quầy, Cổng khách hàng, Điện thoại/Zalo}. |
| 33 | GIAHANLUUKHO | `CK_GHLK_NgayPhi` | `([DenNgay]>[TuNgay] AND [PhiLuuKho]>=(0))` | Kỳ gia hạn phải có Đến ngày > Từ ngày và phí lưu kho không âm. |
| 34 | GIAHANLUUKHO | `CK_GHLK_PTTT` | `([PhuongThucThanhToan] IS NULL OR ([PhuongThucThanhToan]=N'Chuyển khoản' OR [PhuongThucThanhToan]=N'Tiền mặt'))` | Phương thức thanh toán gia hạn lưu kho để NULL hoặc thuộc {Tiền mặt, Chuyển khoản}. |
| 35 | GIAHANLUUKHO | `CK_GHLK_TienMatCa` | `([PhuongThucThanhToan]<>N'Tiền mặt' OR [TrangThaiThanhToan]<>N'Đã thanh toán' OR [MaCaLamViec] IS NOT NULL)` | Nếu phiếu gia hạn đã thanh toán bằng tiền mặt thì bắt buộc phải gắn mã ca làm việc (mọi đồng tiền mặt phải vào két ca). |
| 36 | GIAHANLUUKHO | `CK_GHLK_TrangThai` | `([TrangThaiThanhToan]=N'Đã hủy' OR [TrangThaiThanhToan]=N'Đã thanh toán' OR [TrangThaiThanhToan]=N'Chờ thanh toán')` | Trạng thái thanh toán phí gia hạn chỉ là Chờ thanh toán, Đã thanh toán hoặc Đã hủy. |
| 37 | HOPDONGB2B | `CK_HDB2B_ChietKhau` | `([TyLeChietKhau]>=(0) AND [TyLeChietKhau]<=(50))` | Tỷ lệ chiết khấu hợp đồng B2B nằm trong khoảng 0–50%. |
| 38 | HOPDONGB2B | `CK_HDB2B_ChuKy` | `([ChuKyDoiSoat]=N'Hàng tháng' OR [ChuKyDoiSoat]=N'Hàng tuần')` | Chu kỳ đối soát hợp đồng chỉ là 'Hàng tuần' hoặc 'Hàng tháng'. |
| 39 | HOPDONGB2B | `CK_HDB2B_HanMuc` | `([HanMucCongNo]>=(0))` | Hạn mức công nợ B2B không được âm. |
| 40 | HOPDONGB2B | `CK_HDB2B_LoaiDoiTac` | `([LoaiDoiTac]=N'Khác' OR [LoaiDoiTac]=N'Nhà hàng' OR [LoaiDoiTac]=N'Spa' OR [LoaiDoiTac]=N'Homestay' OR [LoaiDoiTac]=N'Khách sạn')` | Loại đối tác B2B thuộc {Khách sạn, Homestay, Spa, Nhà hàng, Khác}. |
| 41 | HOPDONGB2B | `CK_HDB2B_NgayChot` | `([NgayChotSo]>=(1) AND [NgayChotSo]<=(28))` | Ngày chốt sao kê nằm trong 1–28 để hợp lệ với mọi tháng (kể cả tháng Hai). |
| 42 | HOPDONGB2B | `CK_HDB2B_NgayHieuLuc` | `([NgayKetThuc]>=[NgayBatDau])` | Ngày kết thúc hợp đồng phải lớn hơn hoặc bằng ngày bắt đầu. |
| 43 | HOPDONGB2B | `CK_HDB2B_TrangThai` | `([TrangThaiHopDong]=N'Đã thanh lý' OR [TrangThaiHopDong]=N'Hết hạn' OR [TrangThaiHopDong]=N'Tạm ngưng' OR [TrangThaiHopDong]=N'Đang hiệu lực')` | Trạng thái hợp đồng B2B thuộc {Đang hiệu lực, Tạm ngưng, Hết hạn, Đã thanh lý}. |
| 44 | KHACHHANG | `CK_KHACHHANG_Diem` | `([DiemTichLuy]>=(0))` | Điểm tích lũy của khách hàng không được âm. |
| 45 | KHACHHANG | `CK_KHACHHANG_HoTen` | `(len(ltrim(rtrim([HoTen])))>(0))` | Họ tên sau khi cắt khoảng trắng phải khác rỗng — bắt buộc kể cả với khách vãng lai không có SĐT. |
| 46 | KHACHHANG | `CK_KHACHHANG_Loai` | `([LoaiKhachHang]=N'Doanh nghiệp B2B' OR [LoaiKhachHang]=N'Cá nhân')` | Loại khách hàng chỉ là 'Cá nhân' hoặc 'Doanh nghiệp B2B'. |
| 47 | KHACHHANG | `CK_KHACHHANG_VangLaiKhongDiem` | `([SoDienThoai] IS NOT NULL OR [DiemTichLuy]=(0))` | Khách vãng lai (SoDienThoai IS NULL) bắt buộc DiemTichLuy = 0; ngược lại khách có SĐT mới được tích điểm — đồng thời là mẫu cặp điều kiện chống bẫy UNKNOWN/NULL. |
| 48 | KHUYENMAI | `CK_KHUYENMAI_GiaTri` | `([GiaTriGiam]>(0) AND ([LoaiGiam]<>N'Phần trăm' OR [GiaTriGiam]<=(100)) AND ([GiamToiDa] IS NULL OR [GiamToiDa]>(0)) AND [DonToiThieu]>=(0))` | Giá trị giảm dương; nếu giảm theo phần trăm thì ≤ 100%; giảm tối đa nếu có phải dương; đơn tối thiểu không âm. |
| 49 | KHUYENMAI | `CK_KHUYENMAI_LoaiGiam` | `([LoaiGiam]=N'Số tiền cố định' OR [LoaiGiam]=N'Phần trăm')` | Loại giảm giá chỉ là 'Phần trăm' hoặc 'Số tiền cố định'. |
| 50 | KHUYENMAI | `CK_KHUYENMAI_Luot` | `([DaSuDung]>=(0) AND ([GioiHanLuot] IS NULL OR [GioiHanLuot]>(0) AND [DaSuDung]<=[GioiHanLuot]))` | Số lượt đã dùng không âm; nếu có giới hạn lượt thì giới hạn dương và không được vượt quá giới hạn. |
| 51 | KHUYENMAI | `CK_KHUYENMAI_NgayGio` | `([NgayKetThuc]>=[NgayBatDau] AND ([GioBatDauApDung] IS NULL AND [GioKetThucApDung] IS NULL OR [GioBatDauApDung] IS NOT NULL AND [GioKetThucApDung] IS NOT NULL AND [GioKetThucApDung]>[GioBatDauApDung]))` | Ngày kết thúc ≥ ngày bắt đầu; khung giờ áp dụng phải cùng NULL hoặc cùng có giá trị với giờ kết thúc > giờ bắt đầu (chặn trạng thái nửa NULL). |
| 52 | KHUYENMAI | `CK_KHUYENMAI_TrangThai` | `([TrangThai]=N'Đã kết thúc' OR [TrangThai]=N'Tạm ngừng' OR [TrangThai]=N'Đang áp dụng')` | Trạng thái chương trình khuyến mãi chỉ thuộc {Đang áp dụng, Tạm ngừng, Đã kết thúc}. |
| 53 | LICHSUGIAONHAN | `CK_LSGN_LyDo` | `([TrangThaiSau]<>N'Giao thất bại' OR [LyDo] IS NOT NULL AND len(Trim([LyDo]))>(0))` | Nếu chuyển trạng thái giao nhận sang 'Giao thất bại' thì bắt buộc phải ghi lý do không rỗng. |
| 54 | NHANVIEN | `CK_NHANVIEN_CauHinhLuong` | `([LuongCoBan]>=(0) AND [DonGiaMoiCa]>=(0) AND ([TyLeHoaHongDon]>=(0) AND [TyLeHoaHongDon]<=(100)) AND [HoaHongMoiLuotShip]>=(0))` | Lương cơ bản, đơn giá mỗi ca, hoa hồng mỗi lượt ship không âm; tỷ lệ hoa hồng đơn trong khoảng 0–100%. |
| 55 | NHANVIEN | `CK_NHANVIEN_TrangThai` | `([TrangThaiLamViec]=N'Tạm khóa' OR [TrangThaiLamViec]=N'Đã nghỉ việc' OR [TrangThaiLamViec]=N'Đang làm việc')` | Trạng thái làm việc chỉ thuộc {Đang làm việc, Tạm khóa, Đã nghỉ việc}. |
| 56 | NHANVIEN | `CK_NHANVIEN_VaiTro` | `([VaiTro]=N'Nhân viên giao hàng' OR [VaiTro]=N'Nhân viên tại quầy' OR [VaiTro]=N'Chủ tiệm')` | Vai trò nhân sự chỉ thuộc {Chủ tiệm, Nhân viên tại quầy, Nhân viên giao hàng}. |
| 57 | NHOMDICHVU | `CK_NHOMDICHVU_DonViTinh` | `([DonViTinh]=N'Chiếc' OR [DonViTinh]=N'Kg')` | Đơn vị tính chuẩn của nhóm dịch vụ chỉ là 'Kg' hoặc 'Chiếc'. |
| 58 | PHIEUNHAPVATTU | `CK_PHIEUNHAP_TrangThai` | `([TrangThaiDuyet]=N'Đã hủy' OR [TrangThaiDuyet]=N'Đã duyệt' OR [TrangThaiDuyet]=N'Chờ duyệt')` | Trạng thái phiếu nhập vật tư chỉ thuộc {Chờ duyệt, Đã duyệt, Đã hủy}. |
| 59 | SUCOBOITHUONG | `CK_SUCO_MucTien` | `([MucTienBoiThuong]>=(0))` | Mức tiền bồi thường sự cố không được âm. |
| 60 | SUCOBOITHUONG | `CK_SUCO_TrangThai` | `([TrangThaiXuLy]=N'Từ chối' OR [TrangThaiXuLy]=N'Đã bồi thường' OR [TrangThaiXuLy]=N'Đã duyệt' OR [TrangThaiXuLy]=N'Chờ duyệt')` | Trạng thái xử lý sự cố chỉ thuộc {Chờ duyệt, Đã duyệt, Đã bồi thường, Từ chối}. |
| 61 | SUDUNGVATTU | `CK_SDVT_SoLuong` | `([SoLuongXuatDung]>(0))` | Mỗi lần xuất dùng vật tư phải có số lượng dương (> 0). |
| 62 | THANHLYDOTON | `CK_TLDT_HinhThuc` | `([HinhThucXuLy]=N'Tiêu hủy' OR [HinhThucXuLy]=N'Từ thiện' OR [HinhThucXuLy]=N'Bán thanh lý')` | Hình thức xử lý đồ tồn chỉ là 'Bán thanh lý', 'Từ thiện' hoặc 'Tiêu hủy'. |
| 63 | THANHLYDOTON | `CK_TLDT_NiemYet` | `([HinhThucXuLy]=N'Bán thanh lý' AND ([TrangThaiKe2Hand]=N'Đã bán' OR [TrangThaiKe2Hand]=N'Đang bán') AND [GiaNiemYet] IS NOT NULL AND [GiaNiemYet]>(0) AND [TieuDeCongKhai] IS NOT NULL AND len(Trim([TieuDeCongKhai]))>(0) AND [TinhTrangDo] IS NOT NULL AND len(Trim([TinhTrangDo]))>(0) OR ([HinhThucXuLy]=N'Tiêu hủy' OR [HinhThucXuLy]=N'Từ thiện') AND [TrangThaiKe2Hand]=N'Không bán' AND [GiaNiemYet] IS NULL AND [TieuDeCongKhai] IS NULL AND [TinhTrangDo] IS NULL AND [MoTaCongKhai] IS NULL)` | Nếu bán thanh lý thì bắt buộc có giá niêm yết dương, tiêu đề và tình trạng đồ không rỗng; nếu từ thiện/tiêu hủy thì các trường niêm yết công khai phải NULL (khóa chặt dữ liệu Kệ 2hand). |
| 64 | THANHLYDOTON | `CK_TLDT_ThucThu` | `([TrangThaiKe2Hand]=N'Đã bán' AND [GiaThanhLy]>(0) AND [ThoiDiemBan] IS NOT NULL AND [PhuongThucThanhToan] IS NOT NULL AND ([PhuongThucThanhToan]=N'Tiền mặt' AND [MaCaLamViec] IS NOT NULL OR [PhuongThucThanhToan]=N'Chuyển khoản') OR ([TrangThaiKe2Hand]=N'Không bán' OR [TrangThaiKe2Hand]=N'Đang bán') AND [GiaThanhLy]=(0) AND [ThoiDiemBan] IS NULL AND [PhuongThucThanhToan] IS NULL AND [MaCaLamViec] IS NULL)` | Nếu đã bán thì phải có giá thực thu dương, thời điểm bán, phương thức thanh toán và ca nếu thu tiền mặt; nếu chưa bán thì mọi trường doanh thu phải bằng 0/NULL (chống doanh thu ảo). |
| 65 | VATTU | `CK_VATTU_SoLuong` | `([SoLuongTon]>=(0) AND [MucTonToiThieu]>=(0))` | Số lượng tồn kho và mức tồn tối thiểu của vật tư không được âm. |
| 66 | YEUCAUGIAONHAN | `CK__YEUCAUGIA__SoTui__1CBC4616` | `([SoTuiNhan]>=(1))` | Số túi nhận đồ (khi có nhập) phải tối thiểu là 1 túi. |
| 67 | YEUCAUGIAONHAN | `CK_YCGN_CODChiGiaoTra` | `([LoaiLuot]=N'Giao trả tận nơi' OR [SoTienThuHo]=(0))` | Chỉ lượt 'Giao trả tận nơi' mới được bật thu hộ COD (SoTienThuHo > 0); lượt lấy đồ bắt buộc SoTienThuHo = 0. |
| 68 | YEUCAUGIAONHAN | `CK_YCGN_DaLay` | `([TrangThaiGiaoNhan]<>N'Đã lấy đồ' OR [LoaiLuot]=N'Lấy đồ tận nơi' AND [SoTuiNhan] IS NOT NULL AND [ThoiDiemLayDo] IS NOT NULL)` | Trạng thái 'Đã lấy đồ' chỉ hợp lệ với lượt 'Lấy đồ tận nơi', đồng thời bắt buộc đã có số túi nhận và thời điểm lấy đồ. |
| 69 | YEUCAUGIAONHAN | `CK_YCGN_LoaiLuot` | `([LoaiLuot]=N'Giao trả tận nơi' OR [LoaiLuot]=N'Lấy đồ tận nơi')` | Loại lượt giao nhận chỉ là 'Lấy đồ tận nơi' hoặc 'Giao trả tận nơi'. |
| 70 | YEUCAUGIAONHAN | `CK_YCGN_MocCOD` | `([MaCaThuHoiCOD] IS NULL AND [ThoiDiemThuHoiCOD] IS NULL OR [MaCaThuHoiCOD] IS NOT NULL AND [ThoiDiemThuHoiCOD] IS NOT NULL AND [SoTienThuHo]>(0) AND [TrangThaiGiaoNhan]=N'Giao thành công')` | Cặp Mã ca thu hồi COD và thời điểm thu hồi COD phải cùng NULL hoặc cùng có giá trị, kèm điều kiện SoTienThuHo > 0 và trạng thái 'Giao thành công' (chặn quy COD nửa vời). |
| 71 | YEUCAUGIAONHAN | `CK_YCGN_Tien` | `([PhiGiaoNhan]>=(0) AND [SoTienThuHo]>=(0))` | Phí giao nhận và số tiền thu hộ COD không được âm. |
| 72 | YEUCAUGIAONHAN | `CK_YCGN_ThatBai` | `([TrangThaiGiaoNhan]<>N'Giao thất bại' OR [LyDoThatBai] IS NOT NULL AND len(Trim([LyDoThatBai]))>(0))` | Nếu trạng thái giao nhận là 'Giao thất bại' thì bắt buộc phải có lý do thất bại không rỗng. |
| 73 | YEUCAUGIAONHAN | `CK_YCGN_TrangThai` | `([TrangThaiGiaoNhan]=N'Đã hủy' OR [TrangThaiGiaoNhan]=N'Giao thất bại' OR [TrangThaiGiaoNhan]=N'Giao thành công' OR [TrangThaiGiaoNhan]=N'Đã lấy đồ' OR [TrangThaiGiaoNhan]=N'Đang thực hiện' OR [TrangThaiGiaoNhan]=N'Đã nhận lượt' OR [TrangThaiGiaoNhan]=N'Chờ điều phối')` | Trạng thái giao nhận chỉ thuộc 7 trạng thái của luồng 2 chiều: Chờ điều phối → Đã nhận lượt → Đang thực hiện → Đã lấy đồ/Giao thành công/Giao thất bại/Đã hủy. |

### 5.3 Hệ Thống Chỉ Mục: `UNIQUE` Constraint, Filtered Unique Index & Chỉ Mục Tối Ưu

#### 5.3.1 Phân biệt ba loại chỉ mục ngoài khóa chính

Ngoài 29 khóa chính (mỗi bảng một PK, mặc định là clustered index), CSDL có đúng **30 chỉ mục ngoài khóa chính**, chia làm ba loại:

- **8 ràng buộc `UNIQUE` (`UQ_*`)** được khai báo ngay trong `CREATE TABLE`: đây là ràng buộc logic mức lược đồ, SQL Server tự tạo unique index để thực thi. Chúng bảo vệ các định danh nghiệp vụ cốt lõi như `NHANVIEN.TenDangNhap`, `NHANVIEN.SoDienThoai`, `NHANVIEN.SoCCCD`, `HOPDONGB2B.SoHopDong`, `KHUYENMAI.MaCode`, `CALAMVIEC(MaNhanVien, MaCa, NgayLamViec)` (một nhân viên không trùng khung ca trong ngày), `DANHGIADICHVU.MaDonGiat` (tối đa một đánh giá/đơn) và `THANHLYDOTON.MaDonGiat` (quan hệ 1:1 đơn tồn — lô thanh lý).
- **8 chỉ mục lọc duy nhất (`UX_* ... WHERE ...`)**: SQL Server **không cho phép khai báo filtered index bên trong `CREATE TABLE` như một table constraint**, nên các quy tắc này buộc phải viết bằng `CREATE UNIQUE NONCLUSTERED INDEX ... WHERE <vị từ>` trong `01_create_database_and_tables.sql`. Chúng giải quyết hai bài toán rất đặc thù của nghiệp vụ:
  - *Tính duy nhất có điều kiện cho cột tùy chọn*: một `UNIQUE` thường chỉ cho phép tối đa một `NULL`, nên không thể áp dụng cho `KHACHHANG.SoDienThoai` (có rất nhiều khách vãng lai `NULL`), `DONGIATSAY.MaTraCuu` / `MaIdempotency` (đơn chưa cấp mã để `NULL`), `CHIPHIVANHANH.SoChungTu` (khoản chi không có chứng từ để `NULL`), `DATLICHONLINE.MaDonGiat` (yêu cầu đặt lịch chưa xác nhận để `NULL`). Chỉ mục lọc `WHERE <cột> IS NOT NULL` chỉ lập chỉ mục cho các dòng có giá trị, vừa bảo đảm duy nhất khi có mã, vừa cho phép vô số dòng `NULL`.
  - *Tính duy nhất theo trạng thái*: `UX_CALAMVIEC_ChiMotCaDangMo` lập chỉ mục duy nhất trên `TrangThaiChotCa` với `WHERE TrangThaiChotCa = N'Đang mở'`. Tập được lập chỉ mục chỉ chứa duy nhất một giá trị `N'Đang mở'`, nên unique index cho phép tối đa một dòng trong tập đó — tức toàn cửa hàng chỉ có tối đa một ca đang mở két tại một thời điểm, đúng bất biến nghiệp vụ. Tương tự, `UX_DAIDIENB2B_HoatDong` trên `(MaHopDong, SoDienThoai)` với `WHERE TrangThai = N'Đang hoạt động'` bảo đảm một số điện thoại chỉ là đại diện đang hoạt động của một hợp đồng; đại diện đã thu hồi (TrangThai = N'Đã thu hồi') được phép cấp lại mà không vướng chỉ mục. `UX_SODIACHI_MacDinh` trên `MaKhachHang` với `WHERE LaMacDinh = 1` bảo đảm mỗi khách hàng chỉ có một địa chỉ mặc định.
- **14 chỉ mục tối ưu hiệu năng (`IX_*`) không duy nhất**: phục vụ các truy vấn nóng của POS, đối soát ca, đồ tồn quá hạn, công nợ B2B, lịch sử giao nhận và bảng lương; chúng không tạo ràng buộc nghiệp vụ mà giảm quét bảng cho các join/filter tương ứng với 21 view và 59 stored procedure. Ví dụ `IX_DONGIATSAY_QuaHan(ThoiDiemTraDo, TrangThaiDon, ThoiDiemTao)` hỗ trợ `vw_DonGiatQuaHan_3Lop`; `IX_NHATKYTHAOTAC_LienHeQuaHan(HanhDong, DoiTuongTacDong, ThoiDiemThaoTac)` giúp đếm số ngày liên hệ khác nhau; `IX_LICHSUGIAONHAN_YeuCau_ThoiDiem(MaYeuCauGiaoNhan, ThoiDiemCapNhat DESC, MaLichSuGiaoNhan DESC)` phục vụ đọc timeline mới nhất trước; `IX_DONGIATSAY_Ca_ThanhToan(MaCaLamViec, TrangThaiThanhToan, TrangThaiDon)` phục vụ đối soát ca.

Cần lưu ý rằng filtered unique index vẫn là **ràng buộc thực sự**: mọi `INSERT`/`UPDATE` chạm vùng lọc đều bị SQL Server kiểm tra và ném lỗi 2601/2627 nếu trùng. Ứng dụng còn được tăng cường bởi `UPDLOCK, HOLDLOCK` trong các SP tạo đơn/đặt lịch/mở ca để tránh hai transaction đồng thời vượt qua kiểm tra ứng dụng trước khi tới chỉ mục (mô tả chi tiết ở Chương 7).

**Bảng 5.3. Danh mục đầy đủ 30 chỉ mục ngoài khóa chính (8 `UNIQUE` constraint · 8 filtered unique index · 14 `IX_*`)**

| STT | Bảng | Tên chỉ mục | Loại | Cột lập chỉ mục | Bộ lọc (WHERE) | Mục đích sử dụng |
|---:|---|---|---|---|---|---|
| 1 | BANGKECONGNOB2B | `IX_BANGKECONGNOB2B_HopDong_TT` | Non-unique index (IX) | MaHopDong, TrangThaiThanhToan, ThoiDiemThanhToan | — | Phục vụ truy vấn công nợ, tuổi nợ và thu hồi bảng kê theo từng hợp đồng B2B (vw_HopDongB2B_CongNo, sp_ThanhToanBangKeB2B). |
| 2 | CALAMVIEC | `IX_CALAMVIEC_Ngay_TrangThai` | Non-unique index (IX) | NgayLamViec, TrangThaiChotCa, MaNhanVien | — | Lọc phiên ca theo ngày làm việc, trạng thái chốt ca và nhân viên cho màn hình chấm công, đối soát ca và bảng lương tháng. |
| 3 | CALAMVIEC | `UQ_CALAMVIEC_NV_Ca_Ngay` | UNIQUE constraint | MaNhanVien, MaCa, NgayLamViec | — | Ràng buộc UNIQUE: mỗi nhân viên chỉ có tối đa một phiên ca cho một khung ca trong một ngày làm việc. |
| 4 | CALAMVIEC | `UX_CALAMVIEC_ChiMotCaDangMo` | Filtered UNIQUE index | TrangThaiChotCa | `([TrangThaiChotCa]=N'Đang mở')` | Chỉ mục lọc UNIQUE trên TrangThaiChotCa WHERE TrangThaiChotCa = N'Đang mở': toàn cửa hàng chỉ được có tối đa một ca đang mở két tại một thời điểm. |
| 5 | CHIPHIVANHANH | `IX_CHIPHIVANHANH_Ngay_Nhom` | Non-unique index (IX) | NgayChi, NhomChiPhi | — | Tăng tốc tổng hợp chi phí vận hành theo ngày và nhóm chi phí cho P&L tháng (vw_BaoCaoPnLThang). |
| 6 | CHIPHIVANHANH | `UX_CHIPHIVANHANH_SoChungTu` | Filtered UNIQUE index | SoChungTu | `([SoChungTu] IS NOT NULL)` | Chỉ mục lọc UNIQUE trên SoChungTu WHERE SoChungTu IS NOT NULL: chống trùng chứng từ chi phí, đặc biệt chặn chi lương hai lần theo mã LUONG-YYYYMM-MaNV. |
| 7 | CHITIETBANGKEB2B | `IX_CHITIETBANGKEB2B_BangKe` | Non-unique index (IX) | MaBangKe, MaDonGiat | — | Tra cứu nhanh các dòng đơn trong một bảng kê công nợ B2B và kiểm tra một đơn đã được gom vào kỳ nào. |
| 8 | DAIDIENB2B | `IX_DAIDIENB2B_SoDienThoai` | Non-unique index (IX) | SoDienThoai, TrangThai | — | Tra cứu đại diện B2B theo số điện thoại và trạng thái hoạt động để xác thực cổng B2B hoặc thu hồi quyền. |
| 9 | DAIDIENB2B | `UX_DAIDIENB2B_HoatDong` | Filtered UNIQUE index | MaHopDong, SoDienThoai | `([TrangThai]=N'Đang hoạt động')` | Chỉ mục lọc UNIQUE trên (MaHopDong, SoDienThoai) WHERE TrangThai = N'Đang hoạt động': một số điện thoại không thể là đại diện đang hoạt động của hai hợp đồng; đại diện đã thu hồi có thể cấp lại. |
| 10 | DANHGIADICHVU | `UQ_DANHGIADICHVU_MaDonGiat` | UNIQUE constraint | MaDonGiat | — | Ràng buộc UNIQUE: mỗi đơn giặt chỉ được đánh giá chất lượng tối đa một lần. |
| 11 | DATLICHONLINE | `UX_DATLICHONLINE_MaDonGiat` | Filtered UNIQUE index | MaDonGiat | `([MaDonGiat] IS NOT NULL)` | Chỉ mục lọc UNIQUE trên MaDonGiat WHERE MaDonGiat IS NOT NULL: một yêu cầu đặt lịch online đã xác nhận chỉ nối với tối đa một đơn giặt thực tế; các yêu cầu chưa xác nhận được để NULL. |
| 12 | DONGIATB2B | `IX_DONGIATB2B_HopDong` | Non-unique index (IX) | MaHopDong, MaDonGiat | — | Tra cứu các đơn đã gắn hợp đồng B2B theo hợp đồng và mã đơn, phục vụ chốt bảng kê công nợ. |
| 13 | DONGIATSAY | `IX_DONGIATSAY_Ca_ThanhToan` | Non-unique index (IX) | MaCaLamViec, TrangThaiThanhToan, TrangThaiDon | — | Phục vụ đối soát ca: lọc đơn đã thanh toán theo ca làm việc và trạng thái thanh toán/trạng thái đơn (vw_DoiSoatCaLamViec). |
| 14 | DONGIATSAY | `IX_DONGIATSAY_KhachHang_Tao` | Non-unique index (IX) | MaKhachHang, ThoiDiemTao | — | Tìm lịch sử đơn của một khách hàng theo thời điểm tạo (tra cứu theo SĐT, cổng khách hàng, báo cáo chăm sóc). |
| 15 | DONGIATSAY | `IX_DONGIATSAY_QuaHan` | Non-unique index (IX) | ThoiDiemTraDo, TrangThaiDon, ThoiDiemTao | — | Truy vấn đồ tồn chưa trả theo thời điểm trả đồ, trạng thái đơn và tuổi đơn, phục vụ cảnh báo quá hạn 3 lớp. |
| 16 | DONGIATSAY | `UX_DONGIATSAY_MaIdempotency` | Filtered UNIQUE index | MaIdempotency | `([MaIdempotency] IS NOT NULL)` | Chỉ mục lọc UNIQUE trên MaIdempotency WHERE MaIdempotency IS NOT NULL: bảo đảm tính idempotent khi POS gửi lại yêu cầu tạo đơn, không sinh đơn trùng. |
| 17 | DONGIATSAY | `UX_DONGIATSAY_MaTraCuu` | Filtered UNIQUE index | MaTraCuu | `([MaTraCuu] IS NOT NULL)` | Chỉ mục lọc UNIQUE trên MaTraCuu WHERE MaTraCuu IS NOT NULL: mã token tra cứu công khai trên K80/QR là duy nhất; đơn chưa cấp mã được phép NULL. |
| 18 | GIAHANLUUKHO | `IX_GIAHANLUUKHO_Don` | Non-unique index (IX) | MaDonGiat, TrangThaiThanhToan, DenNgay | — | Lấy nhanh các phiếu gia hạn của một đơn theo trạng thái thanh toán và ngày hết hạn (tính mốc gia hạn và phí lưu kho). |
| 19 | HOPDONGB2B | `UQ_HOPDONGB2B_SoHopDong` | UNIQUE constraint | SoHopDong | — | Ràng buộc UNIQUE: số hợp đồng B2B không trùng lặp giữa các doanh nghiệp. |
| 20 | KHACHHANG | `UX_KHACHHANG_SoDienThoai` | Filtered UNIQUE index | SoDienThoai | `([SoDienThoai] IS NOT NULL)` | Chỉ mục lọc UNIQUE trên SoDienThoai WHERE SoDienThoai IS NOT NULL: mỗi số điện thoại xác thực tương ứng một khách hàng; cho phép nhiều khách vãng lai có SoDienThoai NULL. |
| 21 | KHUYENMAI | `UQ_KHUYENMAI_MaCode` | UNIQUE constraint | MaCode | — | Ràng buộc UNIQUE: mã khuyến mãi nhập tại quầy là duy nhất. |
| 22 | LICHSUGIAONHAN | `IX_LICHSUGIAONHAN_YeuCau_ThoiDiem` | Non-unique index (IX) | MaYeuCauGiaoNhan, ThoiDiemCapNhat, MaLichSuGiaoNhan | — | Đọc lịch sử chuyển trạng thái giao nhận mới nhất trước (ThoiDiemCapNhat DESC, MaLichSuGiaoNhan DESC) cho một lượt yêu cầu, phục vụ timeline và đối soát. |
| 23 | NHANVIEN | `UQ_NHANVIEN_SoCCCD` | UNIQUE constraint | SoCCCD | — | Ràng buộc UNIQUE: số căn cước công dân của nhân viên không trùng. |
| 24 | NHANVIEN | `UQ_NHANVIEN_SoDienThoai` | UNIQUE constraint | SoDienThoai | — | Ràng buộc UNIQUE: số điện thoại liên hệ của nhân viên không trùng. |
| 25 | NHANVIEN | `UQ_NHANVIEN_TenDangNhap` | UNIQUE constraint | TenDangNhap | — | Ràng buộc UNIQUE: tên đăng nhập nhân viên không trùng, phục vụ xác thực JWT. |
| 26 | NHATKYTHAOTAC | `IX_NHATKYTHAOTAC_LienHeQuaHan` | Non-unique index (IX) | HanhDong, DoiTuongTacDong, ThoiDiemThaoTac | — | Tăng tốc tra cứu nhật ký LIEN_HE_QUA_HAN theo đối tượng đơn và thời điểm, phục vụ đếm số ngày liên hệ khác nhau của vw_DonGiatQuaHan_3Lop. |
| 27 | SODIACHIKHACHHANG | `UX_SODIACHI_MacDinh` | Filtered UNIQUE index | MaKhachHang | `([LaMacDinh]=(1))` | Chỉ mục lọc UNIQUE trên MaKhachHang WHERE LaMacDinh = 1: mỗi khách hàng chỉ có tối đa một địa chỉ giao nhận mặc định. |
| 28 | THANHLYDOTON | `UQ_THANHLYDOTON_MaDonGiat` | UNIQUE constraint | MaDonGiat | — | Ràng buộc UNIQUE: quan hệ 1:1 giữa đơn tồn quá hạn và lô thanh lý, một đơn chỉ được xử lý thanh lý một lần. |
| 29 | YEUCAUGIAONHAN | `IX_YEUCAUGIAONHAN_Don` | Non-unique index (IX) | MaDonGiat, LoaiLuot | — | Tra cứu lượt giao nhận theo đơn và loại lượt, hỗ trợ kiểm tra ràng buộc tối đa 1 lượt lấy đồ và 1 lượt giao trả trên mỗi đơn. |
| 30 | YEUCAUGIAONHAN | `IX_YEUCAUGIAONHAN_Shipper_TrangThai` | Non-unique index (IX) | MaNhanVien, TrangThaiGiaoNhan, ThoiDiemCapNhat | — | Phục vụ danh sách công việc và lịch sử của shipper theo trạng thái giao nhận và thời điểm cập nhật. |

### 5.4 Kiến Trúc Gom Nhóm Mã Lỗi & Bảng Tra Cứu 121 Mã Lỗi

#### 5.4.1 Quy ước `THROW 5xxxx, N'Thông điệp tiếng Việt', 1`

Toàn bộ lỗi nghiệp vụ trong `04_triggers.sql` và `05_stored_procedures.sql` được phát sinh bằng cú pháp `THROW <mã lỗi>, N'<thông điệp tiếng Việt>', 1;`. SQL Server yêu cầu mã lỗi do người dùng tự định nghĩa phải nằm trong khoảng `50000–59999`; dự án chọn dải **`50010–50978`** (5 chữ số, luôn bắt đầu bằng `50`) để tách hoàn toàn khỏi mã lỗi hệ thống (`< 50000`). Cơ chế này mang lại bốn lợi ích:

- **Hợp đồng ổn định giữa CSDL và backend:** mã lỗi và thông điệp nằm ngay trong T-SQL, không phụ thuộc chuỗi so khớp mơ hồ ở tầng Node.js. `handleControllerError` của Express bắt `err.number`/`err.message` từ `mssql`, ánh xạ mã `5xxxx` thành HTTP 4xx kèm `code` và `message` nguyên văn tiếng Việt để UI hiển thị nhất quán.
- **Phân tầng trách nhiệm rõ ràng:** lỗi trong **trigger** (tiền tố quy ước của bảng/nhóm) bảo vệ bất biến xuyên dòng/xuyên câu lệnh như trần bồi thường 10 lần (`50030`), tồn kho không âm (`50020`), bảo vệ giá snapshot (`50970`), liên kết B2B (`50971–50978`); lỗi trong **stored procedure** bảo vệ điều kiện tiên quyết của luồng nghiệp vụ (ca phải đang mở, đơn phải đủ cân, điểm phải là bội số 100, mã khuyến mãi còn hiệu lực...).
- **Gom nhóm theo miền để tra cứu và bảo trì:** các mã được cấp theo dải chục/nghìn, dải sau dành chỗ dự phòng cho nghiệp vụ cùng nhóm mở rộng mà không phải đánh số lại các mã đã công bố. Một số dải có khoảng trống có chủ đích (ví dụ `50141, 50143, 50148`; `50180–50181` rồi `50185–50187`; `50310–50313` rồi `50315–50316`) phản ánh các kịch bản đã được lược bớt hoặc gộp trong quá trình hoàn thiện, không phải mã bị thất lạc.
- **An toàn giao dịch:** mọi SP/trigger được đặt trong `SET XACT_ABORT ON` và các SP dùng `TRY...CATCH` để `ROLLBACK`/`THROW` lại; khi `THROW` xảy ra, transaction hiện tại bị hủy hoàn toàn, không để lại dữ liệu dở dang (ví dụ đã trừ điểm nhưng chưa ghi nhận thanh toán).

#### 5.4.2 Bản đồ gom nhóm 28 dải mã lỗi (121 mã)

**Bảng 5.4. Cấu trúc 28 dải mã lỗi nghiệp vụ và số lượng mã trong mỗi dải**

| STT | Dải mã lỗi | Số lượng | Lĩnh vực nghiệp vụ được bảo vệ |
|---:|---|---:|---|
| 1 | 50010–50012 | 3 | Phiếu nhập vật tư: chặn hủy/hoàn tác phiếu đã duyệt, duyệt phiếu rỗng, sửa chi tiết phiếu đã xử lý |
| 2 | 50020 | 1 | Khấu trừ tồn kho vật tư khi xuất sử dụng không đủ số lượng |
| 3 | 50030–50031 | 2 | Trần bồi thường 10 lần phí dịch vụ và điều kiện phải cân đủ khối lượng trước khi bồi thường |
| 4 | 50040–50043 | 4 | Bảo vệ trạng thái ca làm việc/két: ca đã đối soát, mở lại ca, chỉnh tiền ca đã đối soát, chặn mở trùng ca |
| 5 | 50100–50107 | 8 | Tiếp nhận đơn giặt: mã đơn, dịch vụ bắt buộc, trùng dịch vụ, số lượng, định dạng JSON giao nhận |
| 6 | 50109–50116 | 8 | Cân khối lượng sau giặt: khối lượng > 0, chặn sửa đơn đã thanh toán/hủy/đã giao COD, bảo vệ trần bồi thường |
| 7 | 50120–50127 | 8 | Chuyển trạng thái đơn: chặn trả đồ khi chưa cân đủ, cấm khách lẻ ghi nợ, chặn hủy đơn đã thanh toán/đã trả |
| 8 | 50130–50135 | 6 | Thanh toán đơn lẻ: chống thu hai lần, kiểm tra ca đang mở, đúng người trực ca, phương thức hợp lệ |
| 9 | 50141 | 1 | Chặn tạo yêu cầu giao nhận cho đơn đã hủy |
| 10 | 50143 | 1 | Chỉ bật thu hộ COD cho lượt Giao trả tận nơi |
| 11 | 50148 | 1 | Chặn thu tiền trực tiếp khi shipper đã thu hộ COD (phải quy tiền vào ca) |
| 12 | 50155–50156 | 2 | Xác thực nhân viên thao tác còn hiệu lực và chặn Chủ tiệm tự khóa tài khoản đang thao tác |
| 13 | 50160–50175 | 16 | Phân quyền Chủ tiệm, vận hành ca/két, điều phối giao nhận, quy tiền COD và kiểm tra cấu phần giao nhận |
| 14 | 50180–50181 | 2 | Xử lý sự cố bồi thường: trạng thái xử lý và tìm hồ sơ sự cố |
| 15 | 50185–50187 | 3 | Phiếu nhập vật tư: JSON chi tiết, tìm phiếu, chỉ duyệt phiếu đang Chờ duyệt |
| 16 | 50190–50191 | 2 | Quản lý khách hàng: trùng số điện thoại và không tìm thấy khách cần cập nhật |
| 17 | 50270–50274 | 5 | Đồ tồn quá hạn: ghi nhận liên hệ, lập phiếu gia hạn lưu kho, xác nhận thanh toán gia hạn |
| 18 | 50280–50282 | 3 | Thanh lý đồ tồn 3 lớp: quyền Chủ tiệm, điều kiện >365 ngày + hết hạn + 3 lần liên hệ, trạng thái kệ 2hand |
| 19 | 50302–50306 | 5 | Điểm tích lũy & khuyến mãi: số dư điểm, bội số 100, giới hạn khách có SĐT và quy tắc không cộng dồn B2B |
| 20 | 50310–50313 | 4 | Đặt lịch online: yêu cầu tồn tại, đã xử lý, trạng thái xác nhận, bắt buộc mã đơn khi xác nhận |
| 21 | 50315–50316 | 2 | Đánh giá dịch vụ: chỉ đánh giá đơn đã thanh toán/đã trả hàng, mỗi đơn tối đa một lần |
| 22 | 50320–50327 | 8 | Áp dụng/gỡ mã khuyến mãi: thời gian hiệu lực, khung giờ, lượt dùng, mức tối thiểu, đơn đã thanh toán/hủy |
| 23 | 50330–50337 | 8 | Hợp đồng B2B, hạn mức công nợ, chốt bảng kê, chặn thu lẻ đơn B2B và tất toán bảng kê |
| 24 | 50350 | 1 | Xóa khoản chi phí vận hành không tồn tại |
| 25 | 50360–50363 | 4 | Chấm công vào/ra ca: trùng ca trong ngày, ca giữ két phải chốt bàn giao, quyền chấm công ra |
| 26 | 50370–50374 | 5 | Chi trả lương tháng: kỳ lương, thưởng/phạt, chống chi trùng chứng từ LUONG-YYYYMM-MaNV, số tiền thực chi |
| 27 | 50970–50975 | 6 | Bất biến lịch sử do trigger: khóa đơn giá snapshot và liên kết đơn/bảng kê B2B |
| 28 | 50977–50978 | 2 | Bất biến danh mục & đơn B2B: chặn đổi nhóm/đơn vị tính dịch vụ đã có lịch sử, chặn thêm chi tiết đơn đã chốt bảng kê |

Tổng kiểm tra: `3 + 1 + 2 + 4 + 8 + 8 + 8 + 6 + 1 + 1 + 1 + 2 + 16 + 2 + 3 + 2 + 5 + 3 + 5 + 4 + 2 + 8 + 8 + 1 + 4 + 5 + 6 + 2 = 121` mã, khớp chính xác với metadata `errorCodes` trích xuất từ CSDL. Có thể thấy nhóm `50160–50175` chiếm tới 16 mã vì tập trung các thông điệp phân quyền Chủ tiệm, vận hành ca/két và điều phối giao nhận cho hơn 20 stored procedure quản trị; nhóm `50100–50107`, `50109–50116` và `50120–50127` phản ánh luồng đơn giặt — nơi phát sinh nhiều nhất các tình huống biên (nhập thiếu dịch vụ, cân khối lượng sau giặt, cấm khách lẻ ghi nợ, không thể hủy đơn đã thu tiền...).

#### 5.4.3 Bảng tra cứu đầy đủ 121 mã lỗi

**Bảng 5.5. Danh mục đầy đủ 121 mã lỗi nghiệp vụ (mã · thông điệp · đối tượng phát sinh · tệp nguồn)**

| STT | Mã lỗi | Thông điệp tiếng Việt | Đối tượng phát sinh | Tệp nguồn |
|---:|---:|---|---|---|
| 1 | 50010 | Không thể hủy hoặc hoàn tác phiếu nhập vật tư đã được duyệt nhập kho. | trg_PhieuNhap_CapNhatTonKho | `04_triggers.sql` |
| 2 | 50011 | Không thể duyệt phiếu nhập vật tư chưa có chi tiết mặt hàng. | trg_PhieuNhap_CapNhatTonKho, sp_TaoPhieuNhapVatTu | `04_triggers.sql` |
| 3 | 50012 | Không thể thêm, sửa hoặc xóa chi tiết của phiếu nhập vật tư đã duyệt hoặc đã hủy. | trg_ChiTietPhieuNhap_BaoVePhieuDaXuLy | `04_triggers.sql` |
| 4 | 50020 | Số lượng tồn kho vật tư hiện tại không đủ để khấu trừ sử dụng. | trg_SuDungVatTu_KhauTruTonKho | `04_triggers.sql` |
| 5 | 50030 | Tổng mức tiền bồi thường tích lũy của đơn vượt quá quy định tối đa 10 lần tổng phí dịch vụ. | trg_SuCoBoiThuong_GioiHan10Lan | `04_triggers.sql` |
| 6 | 50031 | Đơn giặt chưa cân đủ khối lượng dịch vụ nên chưa thể lập hoặc duyệt bồi thường. | trg_SuCoBoiThuong_GioiHan10Lan | `04_triggers.sql` |
| 7 | 50040 | Không thể thay đổi trạng thái ca làm việc đã đối soát. | trg_CaLamViec_BaoVeTrangThai | `04_triggers.sql` |
| 8 | 50041 | Không thể mở lại ca đã chốt trực tiếp. Vui lòng sử dụng chức năng Mở lại ca của Chủ tiệm. | trg_CaLamViec_BaoVeTrangThai | `04_triggers.sql` |
| 9 | 50042 | Không thể chỉnh sửa số tiền của ca làm việc đã đối soát. | trg_CaLamViec_BaoVeTrangThai | `04_triggers.sql` |
| 10 | 50043 | Đang có một ca làm việc khác ở trạng thái Đang mở. Vui lòng chốt ca cũ trước khi mở ca mới. | sp_MoCaLamViec, sp_MoLaiCaChuTiem | `05_stored_procedures.sql` |
| 11 | 50100 | Mã đơn giặt sấy không hợp lệ. | sp_TiepNhanDonGiat, sp_LapDonGiatB2B | `05_stored_procedures.sql` |
| 12 | 50101 | Dịch vụ tính theo Chiếc (Là hơi) bắt buộc nhập số nguyên dương >= 1 ngay khi nhận đồ. | sp_TiepNhanDonGiat | `05_stored_procedures.sql` |
| 13 | 50102 | Đơn giặt sấy phải có ít nhất một dịch vụ đang áp dụng. | sp_TiepNhanDonGiat, sp_LapDonGiatB2B | `05_stored_procedures.sql` |
| 14 | 50103 | Danh sách dịch vụ chứa mã dịch vụ bị trùng lặp trong cùng một đơn. | sp_TiepNhanDonGiat | `05_stored_procedures.sql` |
| 15 | 50104 | Có dòng dịch vụ bị thiếu mã dịch vụ. | sp_TiepNhanDonGiat, sp_CapNhatBangGiaDichVu, sp_DoiTrangThaiDichVu | `05_stored_procedures.sql` |
| 16 | 50105 | Mã đơn giặt sấy đã tồn tại trên hệ thống. | sp_TiepNhanDonGiat | `05_stored_procedures.sql` |
| 17 | 50106 | Số lượng dịch vụ phải lớn hơn hoặc bằng 0. | sp_TiepNhanDonGiat | `05_stored_procedures.sql` |
| 18 | 50107 | Danh sách yêu cầu giao nhận không đúng định dạng JSON. | sp_TiepNhanDonGiat, sp_TaoYeuCauGiaoNhan, sp_CapNhatTrangThaiGiaoNhan, sp_QuyTienThuHoVaoCaTheoLo, sp_ChotBanKe2Hand, sp_GoNiemYetKe2Hand | `05_stored_procedures.sql` |
| 19 | 50109 | Họ tên khách hàng là bắt buộc (kể cả khách vãng lai không cung cấp SĐT). | sp_TiepNhanDonGiat, sp_ThemKhachHang, sp_CapNhatKhachHang | `05_stored_procedures.sql` |
| 20 | 50110 | Khối lượng cân sau giặt phải lớn hơn 0. | sp_CapNhatKhoiLuongSauGiat | `05_stored_procedures.sql` |
| 21 | 50111 | Không thể sửa khối lượng của đơn giặt đã thanh toán. | sp_CapNhatKhoiLuongSauGiat | `05_stored_procedures.sql` |
| 22 | 50112 | Không tìm thấy dòng dịch vụ tương ứng trong đơn giặt. | sp_CapNhatKhoiLuongSauGiat | `05_stored_procedures.sql` |
| 23 | 50113 | Không thể sửa khối lượng của đơn giặt đã hủy hoặc đã trả hàng. | sp_CapNhatKhoiLuongSauGiat | `05_stored_procedures.sql` |
| 24 | 50114 | Đơn đã được shipper giao thành công, không thể sửa cân nặng làm lệch khoản COD. | sp_CapNhatKhoiLuongSauGiat | `05_stored_procedures.sql` |
| 25 | 50115 | Chức năng cập nhật cân nặng sau giặt chỉ áp dụng cho dịch vụ tính theo Kg. | sp_CapNhatKhoiLuongSauGiat | `05_stored_procedures.sql` |
| 26 | 50116 | Không thể giảm khối lượng vì sẽ làm tổng tiền bồi thường vượt quá trần 10 lần phí dịch vụ. | sp_CapNhatKhoiLuongSauGiat | `05_stored_procedures.sql` |
| 27 | 50120 | Không tìm thấy đơn giặt sấy. | sp_CapNhatKhoiLuongSauGiat, sp_ChuyenTrangThaiDon, sp_ApDungKhuyenMaiChoDon, sp_ThanhToanDonGiat, sp_TaoYeuCauGiaoNhan, sp_XuLyThanhLyDoTon, sp_GuiDanhGiaDichVu, sp_CapNhatViTriKe, sp_YeuCauGiaoTraPortal, sp_LuuSoDiaChiKhachHang | `05_stored_procedures.sql` |
| 28 | 50121 | Vui lòng cập nhật đầy đủ khối lượng cân sau giặt cho tất cả dịch vụ trước khi chờ trả hoặc trả đồ. | sp_ChuyenTrangThaiDon | `05_stored_procedures.sql` |
| 29 | 50122 | Cửa hàng không áp dụng ghi nợ với khách lẻ. Vui lòng thu tiền trước khi trả đồ. | sp_ChuyenTrangThaiDon | `05_stored_procedures.sql` |
| 30 | 50123 | Đơn giặt đã hủy, không thể chuyển sang trạng thái khác. | sp_ChuyenTrangThaiDon | `05_stored_procedures.sql` |
| 31 | 50124 | Không thể hủy đơn giặt đã thanh toán, đã chốt bảng kê B2B hoặc đã trả hàng. | sp_ChuyenTrangThaiDon | `05_stored_procedures.sql` |
| 32 | 50125 | Trạng thái đơn giặt mới không hợp lệ. | sp_ChuyenTrangThaiDon | `05_stored_procedures.sql` |
| 33 | 50126 | Không thể hủy đơn giặt đã được shipper giao thành công. | sp_ChuyenTrangThaiDon | `05_stored_procedures.sql` |
| 34 | 50127 | Đơn giặt này đã được xử lý thanh lý đồ tồn, không thể thay đổi trạng thái. | sp_ChuyenTrangThaiDon, sp_ThanhToanDonGiat, sp_GiaHanLuuKho | `05_stored_procedures.sql` |
| 35 | 50130 | Đơn giặt này đã được thanh toán trước đó. | sp_ThanhToanDonGiat, sp_QuyTienThuHoVaoCa | `05_stored_procedures.sql` |
| 36 | 50131 | Chưa thể thanh toán vì còn dòng dịch vụ Kg chưa cân khối lượng sau giặt. | sp_ThanhToanDonGiat | `05_stored_procedures.sql` |
| 37 | 50132 | Ca làm việc không tồn tại hoặc không ở trạng thái Đang mở. | sp_ThanhToanDonGiat, sp_QuyTienThuHoVaoCa, sp_GiaHanLuuKho, sp_XacNhanThanhToanGiaHanLuuKho, sp_ThanhToanBangKeB2B, sp_QuyTienThuHoVaoCaTheoLo, sp_ChotBanKe2Hand | `05_stored_procedures.sql` |
| 38 | 50133 | Chỉ nhân viên đang trực ca hoặc Chủ tiệm mới được thu tiền vào ca này. | sp_ThanhToanDonGiat, sp_ChotVaBanGiaoCa, sp_QuyTienThuHoVaoCa, sp_GiaHanLuuKho, sp_XacNhanThanhToanGiaHanLuuKho, sp_ThanhToanBangKeB2B | `05_stored_procedures.sql` |
| 39 | 50134 | Không thể thanh toán đơn giặt đã bị hủy. | sp_ThanhToanDonGiat | `05_stored_procedures.sql` |
| 40 | 50135 | Phương thức thanh toán đơn lẻ chỉ chấp nhận Tiền mặt hoặc Chuyển khoản. | sp_ThanhToanDonGiat, sp_XacNhanThanhToanGiaHanLuuKho, sp_ThanhToanBangKeB2B | `05_stored_procedures.sql` |
| 41 | 50141 | Không thể tạo yêu cầu giao nhận cho đơn đã hủy. | sp_TaoYeuCauGiaoNhan | `05_stored_procedures.sql` |
| 42 | 50143 | Chỉ được bật thu hộ COD cho lượt Giao trả tận nơi. | sp_TiepNhanDonGiat, sp_TaoYeuCauGiaoNhan | `05_stored_procedures.sql` |
| 43 | 50148 | Đơn đã được shipper thu hộ COD. Vui lòng dùng chức năng Quy tiền thu hộ vào ca. | sp_ThanhToanDonGiat | `05_stored_procedures.sql` |
| 44 | 50155 | Nhân viên lập đơn không tồn tại, không có quyền hoặc đã ngừng làm việc. | sp_TiepNhanDonGiat, sp_MoCaLamViec, sp_ChamCongVaoCa, sp_CapNhatTrangThaiGiaoNhan, sp_DoiTrangThaiNhanVien, sp_LapDonGiatB2B, sp_CapNhatCauHinhLuong, sp_ChotBanKe2Hand, sp_LuuDaiDienB2B | `05_stored_procedures.sql` |
| 45 | 50156 | Không thể tự khóa hoặc cho nghỉ tài khoản Chủ tiệm đang thao tác. | sp_DoiTrangThaiNhanVien | `05_stored_procedures.sql` |
| 46 | 50160 | Chỉ Chủ tiệm mới có quyền tạo chương trình khuyến mãi. | sp_TaoKhuyenMai, sp_DoiTrangThaiKhuyenMai, sp_DoiSoatCaChuTiem, sp_MoLaiCaChuTiem, sp_CapNhatKetTienMat, sp_XuLySuCoBoiThuong, sp_DuyetPhieuNhapVatTu, sp_HuyPhieuNhapVatTu, sp_ThemVatTuMoi, sp_ThemDichVuMoi, sp_CapNhatBangGiaDichVu, sp_DoiTrangThaiDichVu, sp_ThemNhanVien, sp_DoiTrangThaiNhanVien, sp_TaoHopDongB2B, sp_CapNhatHopDongB2B, sp_LapDonGiatB2B, sp_ChotBangKeCongNoB2B, sp_GhiNhanChiPhiVanHanh, sp_XoaChiPhiVanHanh, sp_CapNhatCauHinhLuong, sp_ChiTraLuongThang | `05_stored_procedures.sql` |
| 47 | 50161 | Không tìm thấy ca làm việc. | sp_ChotVaBanGiaoCa, sp_DoiSoatCaChuTiem, sp_ChamCongRaCa | `05_stored_procedures.sql` |
| 48 | 50162 | Số tiền thực kiểm đếm trong két phải lớn hơn hoặc bằng 0. | sp_ChotVaBanGiaoCa | `05_stored_procedures.sql` |
| 49 | 50163 | Chỉ có thể chốt ca đang ở trạng thái Đang mở. | sp_ChotVaBanGiaoCa | `05_stored_procedures.sql` |
| 50 | 50164 | Chỉ có thể đối soát ca đang ở trạng thái Đã chốt ca. | sp_DoiSoatCaChuTiem, sp_MoLaiCaChuTiem | `05_stored_procedures.sql` |
| 51 | 50165 | Mã khung ca làm việc không tồn tại. | sp_MoCaLamViec, sp_ChamCongVaoCa | `05_stored_procedures.sql` |
| 52 | 50166 | Số tiền mặt đầu ca phải lớn hơn hoặc bằng 0. | sp_MoCaLamViec | `05_stored_procedures.sql` |
| 53 | 50167 | Loại thao tác két tiền mặt không hợp lệ. | sp_CapNhatKetTienMat | `05_stored_procedures.sql` |
| 54 | 50168 | Số tiền và số dư két tiền mặt phải lớn hơn hoặc bằng 0. | sp_CapNhatKetTienMat | `05_stored_procedures.sql` |
| 55 | 50169 | Vui lòng nhập lý do cập nhật két tiền mặt. | sp_CapNhatKetTienMat | `05_stored_procedures.sql` |
| 56 | 50170 | Không tìm thấy yêu cầu giao nhận. | sp_CapNhatTrangThaiGiaoNhan, sp_QuyTienThuHoVaoCa | `05_stored_procedures.sql` |
| 57 | 50171 | Shipper chỉ được cập nhật trạng thái cho lượt giao nhận được phân công cho chính mình. | sp_CapNhatTrangThaiGiaoNhan, sp_NhanLuotGiaoNhan | `05_stored_procedures.sql` |
| 58 | 50172 | Mỗi đơn giặt chỉ được có tối đa 1 lượt Lấy đồ tận nơi và 1 lượt Giao trả tận nơi. | sp_TiepNhanDonGiat, sp_TaoYeuCauGiaoNhan, sp_NhanLuotGiaoNhan | `05_stored_procedures.sql` |
| 59 | 50173 | Chuyển trạng thái giao nhận không hợp lệ. | sp_CapNhatTrangThaiGiaoNhan | `05_stored_procedures.sql` |
| 60 | 50174 | Shipper được phân công không tồn tại hoặc đã ngừng làm việc. | sp_TiepNhanDonGiat, sp_TaoYeuCauGiaoNhan, sp_CapNhatTrangThaiGiaoNhan | `05_stored_procedures.sql` |
| 61 | 50175 | Chỉ quy tiền thu hộ cho lượt đã Giao thành công và có số tiền COD > 0. | sp_QuyTienThuHoVaoCa, sp_QuyTienThuHoVaoCaTheoLo | `05_stored_procedures.sql` |
| 62 | 50180 | Trạng thái xử lý sự cố không hợp lệ. | sp_XuLySuCoBoiThuong | `05_stored_procedures.sql` |
| 63 | 50181 | Không tìm thấy hồ sơ sự cố bồi thường. | sp_XuLySuCoBoiThuong | `05_stored_procedures.sql` |
| 64 | 50185 | Danh sách chi tiết nhập vật tư không đúng định dạng JSON. | sp_TaoPhieuNhapVatTu | `05_stored_procedures.sql` |
| 65 | 50186 | Không tìm thấy phiếu nhập vật tư. | sp_DuyetPhieuNhapVatTu | `05_stored_procedures.sql` |
| 66 | 50187 | Chỉ có thể duyệt phiếu nhập đang ở trạng thái Chờ duyệt. | sp_DuyetPhieuNhapVatTu, sp_HuyPhieuNhapVatTu | `05_stored_procedures.sql` |
| 67 | 50190 | Số điện thoại khách hàng đã tồn tại trên hệ thống. | sp_ThemKhachHang, sp_CapNhatKhachHang | `05_stored_procedures.sql` |
| 68 | 50191 | Không tìm thấy khách hàng cần cập nhật. | sp_CapNhatKhachHang | `05_stored_procedures.sql` |
| 69 | 50270 | Chỉ ghi nhận liên hệ quá hạn cho đơn tồn chưa trả hàng và chưa hủy. | sp_GhiNhanLienHeQuaHan | `05_stored_procedures.sql` |
| 70 | 50271 | Chỉ gia hạn lưu kho cho đơn tồn chưa trả hàng. | sp_GiaHanLuuKho | `05_stored_procedures.sql` |
| 71 | 50272 | Ngày hết hạn gia hạn (DenNgay) phải lớn hơn ngày bắt đầu (TuNgay). | sp_GiaHanLuuKho | `05_stored_procedures.sql` |
| 72 | 50273 | Không tìm thấy phiếu gia hạn lưu kho. | sp_XacNhanThanhToanGiaHanLuuKho | `05_stored_procedures.sql` |
| 73 | 50274 | Phiếu gia hạn lưu kho này không còn ở trạng thái Chờ thanh toán. | sp_XacNhanThanhToanGiaHanLuuKho | `05_stored_procedures.sql` |
| 74 | 50280 | Chỉ Chủ tiệm mới có quyền lập và chốt xử lý thanh lý đồ tồn. | trg_ThanhLyDoTon_KiemTraDieuKien3Lop, sp_XuLyThanhLyDoTon, sp_GoNiemYetKe2Hand | `04_triggers.sql` |
| 75 | 50281 | Chỉ được xử lý đồ tồn khi đơn đã quá 365 ngày, hết hạn gia hạn lưu kho và có tối thiểu 3 lần liên hệ ở 3 ngày khác nhau trong NHATKYTHAOTAC (hoặc khách xác nhận bỏ đồ). | trg_ThanhLyDoTon_KiemTraDieuKien3Lop | `04_triggers.sql` |
| 76 | 50282 | Lô thanh lý không còn đang bán. | sp_ChotBanKe2Hand, sp_GoNiemYetKe2Hand | `05_stored_procedures.sql` |
| 77 | 50302 | Số điểm tích lũy hiện có của khách hàng không đủ để sử dụng. | sp_ThanhToanDonGiat | `05_stored_procedures.sql` |
| 78 | 50303 | Số tiền quy đổi từ điểm vượt quá giá trị cần thanh toán của đơn giặt. | sp_ThanhToanDonGiat | `05_stored_procedures.sql` |
| 79 | 50304 | Số điểm sử dụng phải là bội số không âm của 100 (100 điểm = 1.000đ). | sp_ThanhToanDonGiat | `05_stored_procedures.sql` |
| 80 | 50305 | Chỉ khách hàng cá nhân có số điện thoại mới được sử dụng điểm tích lũy. | trg_DonGiat_ToanVenNghiepVu, sp_ThanhToanDonGiat | `04_triggers.sql` |
| 81 | 50306 | Đơn doanh nghiệp B2B áp dụng chiết khấu theo hợp đồng, không cộng dồn mã giảm giá lẻ hoặc điểm tích lũy. | trg_DonGiat_ToanVenNghiepVu, trg_DonGiatB2B_ToanVen, sp_ApDungKhuyenMaiChoDon | `04_triggers.sql` |
| 82 | 50310 | Không tìm thấy yêu cầu đặt lịch online. | sp_XacNhanDatLichOnline, sp_HuyDatLichOnlineKhachHang | `05_stored_procedures.sql` |
| 83 | 50311 | Yêu cầu đặt lịch này đã được xử lý trước đó. | sp_XacNhanDatLichOnline, sp_HuyDatLichOnlineKhachHang | `05_stored_procedures.sql` |
| 84 | 50312 | Trạng thái xác nhận đặt lịch chỉ nhận Đã xác nhận hoặc Đã hủy. | sp_XacNhanDatLichOnline | `05_stored_procedures.sql` |
| 85 | 50313 | Khi xác nhận đặt lịch cần truyền mã đơn mới và danh sách dịch vụ khởi tạo. | sp_XacNhanDatLichOnline | `05_stored_procedures.sql` |
| 86 | 50315 | Chỉ có thể đánh giá đơn giặt đã thanh toán hoặc đã trả hàng. | sp_GuiDanhGiaDichVu | `05_stored_procedures.sql` |
| 87 | 50316 | Đơn giặt này đã được đánh giá trước đó. | sp_GuiDanhGiaDichVu | `05_stored_procedures.sql` |
| 88 | 50320 | Không thể áp dụng hoặc gỡ mã khuyến mãi cho đơn đã thanh toán hoặc đã hủy. | sp_ApDungKhuyenMaiChoDon | `05_stored_procedures.sql` |
| 89 | 50321 | Vui lòng cân đầy đủ khối lượng các dòng dịch vụ trước khi áp mã khuyến mãi. | sp_ApDungKhuyenMaiChoDon | `05_stored_procedures.sql` |
| 90 | 50322 | Mã khuyến mãi không tồn tại. | sp_ApDungKhuyenMaiChoDon, sp_DoiTrangThaiKhuyenMai | `05_stored_procedures.sql` |
| 91 | 50323 | Chương trình khuyến mãi này hiện không còn áp dụng. | sp_ApDungKhuyenMaiChoDon | `05_stored_procedures.sql` |
| 92 | 50324 | Mã khuyến mãi không nằm trong thời gian hiệu lực. | sp_ApDungKhuyenMaiChoDon | `05_stored_procedures.sql` |
| 93 | 50325 | Đơn giặt không nằm trong khung giờ thấp điểm áp dụng mã khuyến mãi. | sp_ApDungKhuyenMaiChoDon | `05_stored_procedures.sql` |
| 94 | 50326 | Mã khuyến mãi đã hết lượt sử dụng. | sp_ApDungKhuyenMaiChoDon | `05_stored_procedures.sql` |
| 95 | 50327 | Tổng tiền dịch vụ của đơn chưa đạt mức tối thiểu để áp dụng mã khuyến mãi. | sp_ApDungKhuyenMaiChoDon | `05_stored_procedures.sql` |
| 96 | 50330 | Hợp đồng B2B chỉ được ký với khách hàng có phân loại Doanh nghiệp B2B. | trg_HopDongB2B_BaoVeKhachHang | `04_triggers.sql` |
| 97 | 50331 | Không tìm thấy hợp đồng B2B. | sp_CapNhatHopDongB2B, sp_LapDonGiatB2B, sp_ChotBangKeCongNoB2B, sp_LuuDaiDienB2B | `05_stored_procedures.sql` |
| 98 | 50332 | Tổng công nợ của đối tác B2B vượt quá hạn mức cho phép. Cần thanh toán bảng kê cũ hoặc Chủ tiệm duyệt vượt hạn mức. | sp_LapDonGiatB2B | `05_stored_procedures.sql` |
| 99 | 50333 | Hợp đồng B2B không còn hiệu lực để lập đơn mới. | sp_LapDonGiatB2B | `05_stored_procedures.sql` |
| 100 | 50334 | Không có đơn giặt B2B đủ điều kiện (đã cân đủ Kg, chưa lên bảng kê) trong kỳ đối soát này. | sp_ChotBangKeCongNoB2B | `05_stored_procedures.sql` |
| 101 | 50335 | Đơn thuộc hợp đồng B2B được tất toán qua Bảng kê công nợ B2B, không thu lẻ tại quầy. | sp_ThanhToanDonGiat | `05_stored_procedures.sql` |
| 102 | 50336 | Không tìm thấy bảng kê công nợ B2B. | sp_ThanhToanBangKeB2B | `05_stored_procedures.sql` |
| 103 | 50337 | Bảng kê công nợ B2B này đã được tất toán trước đó. | sp_ThanhToanBangKeB2B | `05_stored_procedures.sql` |
| 104 | 50350 | Không tìm thấy khoản chi phí vận hành cần xóa. | sp_XoaChiPhiVanHanh | `05_stored_procedures.sql` |
| 105 | 50360 | Nhân viên đã chấm công hoặc mở ca cho khung ca này trong ngày hôm nay rồi. | sp_ChamCongVaoCa | `05_stored_procedures.sql` |
| 106 | 50361 | Ca giữ két tiền mặt cần được kết thúc bằng chức năng Chốt và bàn giao ca. | sp_ChamCongRaCa | `05_stored_procedures.sql` |
| 107 | 50362 | Chỉ chính nhân viên hoặc Chủ tiệm mới được chấm công ra ca. | sp_ChamCongRaCa | `05_stored_procedures.sql` |
| 108 | 50363 | Ca làm việc này đã được chấm công ra ca trước đó. | sp_ChamCongRaCa | `05_stored_procedures.sql` |
| 109 | 50370 | Tháng hoặc năm kỳ lương không hợp lệ. | sp_ChiTraLuongThang | `05_stored_procedures.sql` |
| 110 | 50371 | Khoản thưởng thêm và phạt thêm phải là số không âm. | sp_ChiTraLuongThang | `05_stored_procedures.sql` |
| 111 | 50372 | Nhân viên này đã được chi trả lương cho tháng đã chọn (trùng mã chứng từ LUONG-YYYYMM-MaNV). | sp_ChiTraLuongThang | `05_stored_procedures.sql` |
| 112 | 50373 | Không tìm thấy dữ liệu lương của nhân viên trong tháng này (hoặc nhân sự là Chủ tiệm). | sp_ChiTraLuongThang | `05_stored_procedures.sql` |
| 113 | 50374 | Số tiền thực chi lương phải lớn hơn 0. | sp_ChiTraLuongThang | `05_stored_procedures.sql` |
| 114 | 50970 | Không được sửa đơn giá hoặc giá sàn lịch sử của dòng đơn giặt. | trg_ChiTietDonGiat_BaoVeGiaLichSu | `04_triggers.sql` |
| 115 | 50971 | Khách hàng hoặc trạng thái ghi nợ không khớp hợp đồng B2B. | trg_DonGiat_ToanVenNghiepVu, trg_DonGiatB2B_ToanVen, trg_HopDongB2B_BaoVeKhachHang | `04_triggers.sql` |
| 116 | 50972 | Phải gắn hợp đồng B2B trước khi lập chi tiết đơn giặt. | trg_DonGiatB2B_ToanVen | `04_triggers.sql` |
| 117 | 50973 | Đơn giặt và bảng kê công nợ phải thuộc cùng một hợp đồng B2B. | trg_ChiTietBangKeB2B_ToanVen, trg_BangKeB2B_BaoVeHopDong | `04_triggers.sql` |
| 118 | 50974 | Không được sửa hoặc xóa liên kết đơn đã chốt vào bảng kê công nợ B2B. | trg_ChiTietBangKeB2B_ToanVen | `04_triggers.sql` |
| 119 | 50975 | Không được hoàn tác hoặc thay đổi số tiền của bảng kê công nợ B2B đã thanh toán. | trg_BangKeB2B_BaoVeHopDong | `04_triggers.sql` |
| 120 | 50977 | Không được đổi nhóm hoặc đơn vị tính của dịch vụ đã có đơn lịch sử. | trg_DichVu_BaoVeNhomLichSu | `04_triggers.sql` |
| 121 | 50978 | Không được thêm chi tiết vào đơn đã chốt bảng kê B2B. | trg_ChiTietDonGiat_BaoVeGiaLichSu, sp_CapNhatKhoiLuongSauGiat | `04_triggers.sql` |

Bảng tra cứu trên là nguồn tham chiếu duy nhất khi lập tài liệu API và thông báo lỗi UI: mã `5xxxx` giữ nguyên trong log, còn thông điệp tiếng Việt có thể được frontend hiển thị trực tiếp cho nhân viên hoặc khách hàng. Nhờ 121 mã được định nghĩa tập trung trong trigger/SP và được kiểm thử tự động bằng các kịch bản tại `database/test_verification.sql`, mọi thay đổi quy tắc nghiệp vụ đều kéo theo cập nhật mã lỗi tương ứng, tránh tình trạng "lỗi mồ côi" hoặc thông điệp chung chung khó chẩn đoán.

## Chương 6: Tầng Tính Toán Nghiệp Vụ — Functions & Views

Nếu Chương 5 là "hàng rào" bảo vệ dữ liệu, Chương 6 phân tích "bộ não tính toán" của CSDL `EVO_Laundry`: **7 hàm nghiệp vụ** (`CREATE OR ALTER FUNCTION`, gồm 1 Inline Table-Valued Function và 6 scalar function) và **21 khung nhìn tổng hợp** (`CREATE OR ALTER VIEW`). Đây là cách dự án hiện thực triết lý *BCNF-first*: không lưu trữ dư thừa các chỉ tiêu dẫn xuất như thành tiền từng dòng, tổng tiền đơn, phí lưu kho, mốc quá hạn, số tuần tính phí, số phút đi trễ, doanh thu 4 nguồn, công nợ B2B, bảng lương tháng hay lãi/lỗ P&L; thay vào đó, mọi chỉ tiêu được tính động từ nguồn chuẩn tại thời điểm đọc. Các hàm và view vừa phục vụ trực tiếp stored procedure/trigger, vừa là nguồn sự thật duy nhất cho POS, cổng khách hàng, shipper, báo cáo tài chính và kiểm thử. Một số view còn tích hợp **Row-Level Security (RLS) mềm** qua `IS_ROLEMEMBER` kết hợp `SESSION_CONTEXT(N'MaNhanVien')`, song song với hệ thống `GRANT`/`DENY` của 3 Database Role trong `06_security_roles.sql`.

### 6.1 Phân Tích 7 Hàm Nghiệp Vụ (Functions)

#### 6.1.1 Bức tranh tổng thể 7 Functions

Bảy hàm được khai báo trong `database/02_functions.sql` (theo đúng thứ tự khởi tạo của `setup_db.ps1`). Chúng có thể chia thành ba nhóm chức năng: **(a) tính tiền đơn giặt** gồm `fn_TinhThanhTienDong`, Inline TVF `fn_TinhTienDonGiat_ITVF` và ba scalar wrapper `fn_TinhTongTienDichVu`, `fn_TinhTongPhiGiaoNhan`, `fn_TinhTongThanhToan`; **(b) phân loại cảnh báo đồ tồn quá hạn** gồm `fn_PhanLoaiMocQuaHan`; **(c) tính phí lưu kho lũy tiến** gồm `fn_TinhPhiLuuKho`.

**Bảng 6.1. Danh mục tổng quan 7 hàm nghiệp vụ trong CSDL `EVO_Laundry`**

| STT | Tên hàm | Loại hàm | Tham số | Kiểu trả về | Nơi sử dụng chính |
|---:|---|---|---|---|---|
| 1 | `fn_TinhThanhTienDong` | Scalar function, `WITH SCHEMABINDING` | `@SoLuong DECIMAL(10,2)`, `@DonGiaApDung DECIMAL(12,0)`, `@MucGiaToiThieu DECIMAL(12,0)`, `@DonViTinh NVARCHAR(20)` | `DECIMAL(14,0)` | `vw_ChiTietDonGiat_ThanhTien`; logic tương đương được nhúng trong `fn_TinhTienDonGiat_ITVF` |
| 2 | `fn_TinhTienDonGiat_ITVF` | **Inline Table-Valued Function** (`RETURNS TABLE`) | `@MaDonGiat VARCHAR(20)` | Bảng 7 cột: `TongTienDichVu`, `TongPhiGiaoNhan`, `SoTienGiamKhuyenMai`, `DiemSuDung`, `SoTienGiamTuDiem`, `TongTienThanhToan`, `ConChoCanKg` | `vw_DonGiatSay_Nguon`; 3 scalar wrapper; trigger `trg_SuCoBoiThuong_GioiHan10Lan`; `trg_DonGiatSay_NhatKyThaoTac` |
| 3 | `fn_TinhTongTienDichVu` | Scalar wrapper | `@MaDonGiat VARCHAR(20)` | `DECIMAL(14,0)` | `sp_CapNhatKhoiLuongSauGiat` (kiểm tra trần bồi thường 10 lần), `sp_ApDungKhuyenMaiChoDon`, `sp_ThanhToanDonGiat` |
| 4 | `fn_TinhTongPhiGiaoNhan` | Scalar wrapper | `@MaDonGiat VARCHAR(20)` | `DECIMAL(14,0)` | `sp_ThanhToanDonGiat` (đối chiếu tổng phí giao nhận khi áp/hoàn tác ưu đãi) |
| 5 | `fn_TinhTongThanhToan` | Scalar wrapper | `@MaDonGiat VARCHAR(20)` | `DECIMAL(14,0)` | `sp_TiepNhanDonGiat`, `sp_CapNhatKhoiLuongSauGiat`, `sp_ApDungKhuyenMaiChoDon`, `sp_TaoYeuCauGiaoNhan`, `sp_QuyTienThuHoVaoCa`; `trg_DonGiatSay_NhatKyThaoTac` |
| 6 | `fn_PhanLoaiMocQuaHan` | Scalar function, `WITH SCHEMABINDING` | `@SoNgayLuuTiem INT` | `NVARCHAR(60)` | `vw_DonGiatQuaHan_3Lop` (cột `MocCanhBao`) |
| 7 | `fn_TinhPhiLuuKho` | Scalar function (đọc nhiều bảng) | `@MaDonGiat VARCHAR(20)`, `@NgayTinh DATE = NULL` | `DECIMAL(12,0)` | `vw_DonGiatQuaHan_3Lop` (cột `PhiLuuKhoDuKien`), `sp_TraCuuDonTheoMaTraCuu` |

#### 6.1.2 `fn_TinhThanhTienDong` — Thành tiền một dòng chi tiết và quy tắc giá sàn `Kg`

- **Loại hàm:** Scalar function, xác định (deterministic), có `WITH SCHEMABINDING`, không truy cập bảng — chỉ tính toán trên tham số đầu vào.
- **Tham số:** `@SoLuong DECIMAL(10,2)` (khối lượng hoặc số lượng), `@DonGiaApDung DECIMAL(12,0)` (đơn giá snapshot tại thời điểm lập đơn), `@MucGiaToiThieu DECIMAL(12,0)` (giá sàn snapshot), `@DonViTinh NVARCHAR(20)` (`N'Kg'` hoặc `N'Chiếc'`, lấy từ `vw_DichVu`).
- **Công thức/Logic:**
  1. Nếu `@SoLuong IS NULL` hoặc `@SoLuong <= 0` → trả về `0` (dòng dịch vụ tính theo `Kg` chưa cân sau giặt, `SoLuong = 0`, sinh thành tiền bằng 0).
  2. Ngược lại tính `@TienTheoLuong = ROUND(@SoLuong * @DonGiaApDung, 0)` (làm tròn 0 chữ số thập phân về đồng Việt Nam).
  3. Nếu `@DonViTinh = N'Kg'` **và** `@TienTheoLuong < @MucGiaToiThieu` → trả về `@MucGiaToiThieu` (áp giá sàn); ngược lại trả về `@TienTheoLuong`.
  - Dịch vụ `Chiếc` (`Là hơi`) không áp giá sàn vì điều kiện `@DonViTinh = N'Kg'` không thỏa; đơn giá `Số lượng × Đơn giá` là thành tiền cuối cùng.
- **Nơi sử dụng:** Trực tiếp duy nhất trong `vw_ChiTietDonGiat_ThanhTien` cho cột `ThanhTien` và gián tiếp trong `GhiChuTinhGia` (cùng logic `ROUND(SoLuong * DonGiaApDung, 0) < MucGiaToiThieuApDung`). Trong `fn_TinhTienDonGiat_ITVF`, cùng công thức được viết lại dạng `CASE` theo tập (set-based) để cộng gộp nhiều dòng trong một lần quét; thiết kế này bảo đảm quy tắc giá sàn chỉ có một định nghĩa nghiệp vụ.
- **Ví dụ gọi:**
  - `SELECT dbo.fn_TinhThanhTienDong(1.20, 17000, 50000, N'Kg');` → `50000` (vì `1.20 × 17.000 = 20.400 < 50.000` giá sàn của `DV_AQ_GS`).
  - `SELECT dbo.fn_TinhThanhTienDong(4.00, 17000, 50000, N'Kg');` → `68000` (lớn hơn giá sàn nên lấy theo khối lượng).
  - `SELECT dbo.fn_TinhThanhTienDong(2, 15000, 0, N'Chiếc');` → `30000` (2 áo sơ mi là hơi, `DV_LH_SOMI`, 15.000đ/chiếc).
  - `SELECT dbo.fn_TinhThanhTienDong(0, 17000, 50000, N'Kg');` → `0` (chờ cân sau giặt).

**Trích đoạn 6.1. Định nghĩa nguyên văn `fn_TinhThanhTienDong` trong `database/02_functions.sql`**

```sql
CREATE OR ALTER FUNCTION dbo.fn_TinhThanhTienDong (
    @SoLuong        DECIMAL(10, 2),
    @DonGiaApDung   DECIMAL(12, 0),
    @MucGiaToiThieu DECIMAL(12, 0),
    @DonViTinh      NVARCHAR(20)
)
RETURNS DECIMAL(14, 0)
WITH SCHEMABINDING
AS
BEGIN
    IF @SoLuong IS NULL OR @SoLuong <= 0
        RETURN CAST(0 AS DECIMAL(14, 0));

    DECLARE @TienTheoLuong DECIMAL(14, 0) = ROUND(@SoLuong * @DonGiaApDung, 0);

    IF @DonViTinh = N'Kg' AND @TienTheoLuong < @MucGiaToiThieu
        RETURN CAST(@MucGiaToiThieu AS DECIMAL(14, 0));

    RETURN @TienTheoLuong;
END;
```

#### 6.1.3 `fn_TinhTienDonGiat_ITVF` — Inline Table-Valued Function làm nguồn tính tiền duy nhất

- **Loại hàm:** **Inline Table-Valued Function (ITVF)** — `RETURNS TABLE AS RETURN (SELECT ...)`, không có `BEGIN/END`, không khai báo cấu trúc bảng trả về; kết quả của câu `SELECT` trực tiếp trở thành bảng kết quả. SQL Server có thể **nhúng (inline) biểu thức vào truy vấn gọi** như một derived table, cho phép Query Optimizer đẩy dự đoán lọc xuống các bảng nền, dùng thống kê và tránh chi phí duyệt bảng tạm — khác hẳn Multi-Statement TVF (khai báo `@Bang TABLE (...)`, phải duyệt toàn bộ bảng tạm).
- **Tham số:** `@MaDonGiat VARCHAR(20)`.
- **Cấu trúc 7 cột trả về:**
  1. `TongTienDichVu DECIMAL(14,0)` — tổng thành tiền dịch vụ của đơn, tính bằng `SUM(CASE ...)` trên `CHITIETDONGIAT` ghép `vw_DichVu`; dòng có `SoLuong <= 0` góp `0`; dòng `Kg` có `ROUND(SoLuong * DonGiaApDung, 0) < MucGiaToiThieuApDung` góp `MucGiaToiThieuApDung`; còn lại góp `ROUND(SoLuong * DonGiaApDung, 0)`.
  2. `TongPhiGiaoNhan DECIMAL(14,0)` — tổng `PhiGiaoNhan` của các `YEUCAUGIAONHAN` thuộc đơn **loại trừ** trạng thái `N'Đã hủy'` và `N'Giao thất bại'`.
  3. `SoTienGiamKhuyenMai DECIMAL(12,0)` — `ISNULL(dg.SoTienGiam, 0)`.
  4. `DiemSuDung INT` — `ISNULL(dg.DiemSuDung, 0)`.
  5. `SoTienGiamTuDiem DECIMAL(14,0)` — `CAST(ISNULL(dg.DiemSuDung, 0) * 10 AS DECIMAL(14,0))`, hiện thực quy tắc `100 điểm = 1.000đ` (1 điểm = 10đ).
  6. `TongTienThanhToan DECIMAL(14,0)` — `MAX(0, TongTienDichVu + TongPhiGiaoNhan - SoTienGiam - DiemSuDung * 10)`, dùng `CASE WHEN (...)>0 THEN ... ELSE 0 END` để không bao giờ âm.
  7. `ConChoCanKg BIT` — `MAX(CASE WHEN d.DonViTinh = N'Kg' AND ct.SoLuong = 0 THEN 1 ELSE 0 END)`, cờ báo còn dòng `Kg` chờ cân sau giặt.
- **Bên trong hàm:** `FROM dbo.DONGIATSAY dg` + hai `OUTER APPLY` độc lập: một `OUTER APPLY` gom chi tiết dịch vụ (`CHITIETDONGIAT INNER JOIN vw_DichVu`), một `OUTER APPLY` gom phí giao nhận (`YEUCAUGIAONHAN` lọc trạng thái); `WHERE dg.MaDonGiat = @MaDonGiat`. Nếu đơn tồn tại nhưng chưa có dòng chi tiết, `OUTER APPLY` vẫn giữ dòng đơn và `ISNULL` biến tổng thành 0; nếu mã đơn không tồn tại, hàm trả về 0 dòng.
- **Giải thích kỹ thuật Inline TVF + `CROSS APPLY` / `OUTER APPLY`:**
  - `APPLY` cho phép "join" một dòng ngoài với một bảng/biểu thức phụ thuộc chính giá trị của dòng ngoài đó (tương quan theo từng dòng), điều mà `JOIN` thông thường không làm được với subquery tương quan trả về nhiều dòng. `CROSS APPLY` giống `INNER JOIN`: nếu phía phải không trả về dòng nào thì dòng ngoài bị loại; `OUTER APPLY` giống `LEFT JOIN`: dòng ngoài luôn được giữ, các cột phía phải nhận `NULL` khi không có dòng khớp.
  - Trong `vw_DonGiatSay_Nguon`, hàm được gọi bằng `OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(dg.MaDonGiat) tt`; mỗi đơn trong `DONGIATSAY` được truyền mã vào ITVF, và nhờ tính inline, SQL Server tối ưu cả truy vấn view như thể viết phẳng các subquery. Hai trigger `trg_SuCoBoiThuong_GioiHan10Lan` và `trg_DonGiatSay_NhatKyThaoTac` cũng dùng `OUTER APPLY` hàm này để lấy tổng tiền/kiểm tra trần.
  - `CROSS APPLY` được dùng điển hình trong `vw_ChamCongCa`: `CROSS APPLY (SELECT DATETIME2FROMPARTS(YEAR(NgayLamViec), MONTH(NgayLamViec), DAY(NgayLamViec), DATEPART(HOUR, ca.GioBatDau), DATEPART(MINUTE, ca.GioBatDau), 0, 0, 0) AS MocBatDau) moc` — biểu thức luôn trả đúng 1 dòng nên `CROSS APPLY` tương đương phép chiếu bên phải có tương quan, dùng để tái sử dụng `moc.MocBatDau` ở cột `SoPhutDiTre`. Các view B2B (`vw_HopDongB2B_CongNo`, `vw_BangKeCongNoB2B`, `vw_DonGiatQuaHan_3Lop`) cũng dùng `OUTER APPLY` để gom công nợ/nhật ký liên hệ theo từng hợp đồng/đơn mà không làm mất dòng cha khi chưa có dữ liệu con.
- **Ví dụ gọi (dữ liệu mẫu `DG_TODAY_06` trong `07_seed_data.sql`):**

```sql
SELECT TongTienDichVu, TongPhiGiaoNhan, SoTienGiamKhuyenMai,
       DiemSuDung, SoTienGiamTuDiem, TongTienThanhToan, ConChoCanKg
FROM dbo.fn_TinhTienDonGiat_ITVF('DG_TODAY_06');
-- Trước khi cân sau giặt: dòng DV_AQ_GS có SoLuong = 0.00;
--   TongTienDichVu = 30000 (2 áo sơ mi × 15000), ConChoCanKg = 1.
-- Sau khi cập nhật khối lượng DV_AQ_GS = 1.20 kg:
--   1.20 × 17000 = 20400 < giá sàn 50000 -> TongTienDichVu = 50000 + 30000 = 80000;
--   ConChoCanKg = 0. TongTienThanhToan = 80000 + phí giao nhận hợp lệ - giảm giá - điểm × 10.
```

Ghi chú: khi đơn có áp dụng ví dụ minh họa phí giao nhận `20.000đ`, mã giảm `10.000đ` và `200` điểm (`2.000đ`), công thức cho `TongTienThanhToan = 80.000 + 20.000 - 10.000 - 2.000 = 88.000đ`. Các wrapper ở mục 6.1.4 trả về từng thành phần của cùng một phép tính.

#### 6.1.4 `fn_TinhTongTienDichVu` — Scalar wrapper của ITVF

- **Loại hàm:** Scalar function bọc (wrapper) `fn_TinhTienDonGiat_ITVF`.
- **Tham số:** `@MaDonGiat VARCHAR(20)`. **Kiểu trả về:** `DECIMAL(14,0)`.
- **Logic:** `DECLARE @KetQua DECIMAL(14,0); SELECT @KetQua = TongTienDichVu FROM dbo.fn_TinhTienDonGiat_ITVF(@MaDonGiat); RETURN ISNULL(@KetQua, 0);` — nếu đơn không tồn tại (ITVF trả 0 dòng), biến `@KetQua` giữ `NULL` và được chuyển thành `0`.
- **Nơi sử dụng:** `sp_CapNhatKhoiLuongSauGiat` (so `@TongBT > 10 * fn_TinhTongTienDichVu(@MaDonGiat)` để bảo vệ trần bồi thường khi giảm khối lượng), `sp_ApDungKhuyenMaiChoDon` (kiểm tra mức tối thiểu của khuyến mãi), `sp_ThanhToanDonGiat` (tính tổng tiền dịch vụ trước khi thu tiền/trừ điểm/áp khuyến mãi); ngoài ra được dùng trong kịch bản kiểm thử `test_verification.sql`.
- **Ví dụ gọi:** `SELECT dbo.fn_TinhTongTienDichVu('DG_TODAY_06');` → `80000` sau khi cân 1,20 kg; trước khi cân trả `30000`. `SELECT dbo.fn_TinhTongTienDichVu('DG_KHONG_TON_TAI');` → `0`.

#### 6.1.5 `fn_TinhTongPhiGiaoNhan` — Scalar wrapper tổng phí giao nhận

- **Loại hàm:** Scalar wrapper.
- **Tham số:** `@MaDonGiat VARCHAR(20)`. **Kiểu trả về:** `DECIMAL(14,0)`.
- **Logic:** Lấy `TongPhiGiaoNhan` từ `fn_TinhTienDonGiat_ITVF(@MaDonGiat)`, bọc `ISNULL(..., 0)`; chỉ cộng các lượt giao nhận có trạng thái không thuộc `N'Đã hủy'` và `N'Giao thất bại'` (logic lọc nằm trong ITVF).
- **Nơi sử dụng:** `sp_ThanhToanDonGiat` (tính tổng tiền đơn khi áp dụng khuyến mãi/thanh toán); đây là thành phần trong các biểu thức đối chiếu của SP và kiểm thử.
- **Ví dụ gọi:** `SELECT dbo.fn_TinhTongPhiGiaoNhan('DG_TODAY_06');` → trả tổng `PhiGiaoNhan` của các lượt giao nhận còn hiệu lực của đơn; nếu đơn chưa tạo lượt giao nhận hoặc mọi lượt đã hủy/thất bại thì trả `0`.

#### 6.1.6 `fn_TinhTongThanhToan` — Scalar wrapper tổng thanh toán cuối cùng

- **Loại hàm:** Scalar wrapper.
- **Tham số:** `@MaDonGiat VARCHAR(20)`. **Kiểu trả về:** `DECIMAL(14,0)`.
- **Logic:** Lấy `TongTienThanhToan` từ `fn_TinhTienDonGiat_ITVF(@MaDonGiat)` — tức `MAX(0, Tổng dịch vụ + Tổng phí giao nhận - Giảm khuyến mãi - Điểm sử dụng × 10)` — và `ISNULL` về 0 khi đơn không tồn tại.
- **Nơi sử dụng:** `sp_TiepNhanDonGiat` (gán `SoTienThuHo` cho lượt COD), `sp_CapNhatKhoiLuongSauGiat` (cập nhật lại tiền COD sau khi cân), `sp_ApDungKhuyenMaiChoDon` (cập nhật COD sau khi áp mã), `sp_TaoYeuCauGiaoNhan` (tính số tiền shipper cần thu), `sp_QuyTienThuHoVaoCa` (đối chiếu số tiền COD quy về ca), và trigger audit `trg_DonGiatSay_NhatKyThaoTac` (ghi log giá trị thanh toán).
- **Ví dụ gọi:** `SELECT dbo.fn_TinhTongThanhToan('DG_TODAY_06');` → `80000` khi chưa có phí giao nhận/giảm giá/điểm; nếu đơn có phí giao `20000`, giảm mã `10000`, dùng `200` điểm thì trả `88000`. Một đơn có tổng giảm vượt tổng phải thu sẽ trả `0` nhờ chốt `MAX(0, ...)` — đây là bất biến quan trọng để tránh số tiền thu/hoàn âm.

#### 6.1.7 `fn_PhanLoaiMocQuaHan` — Phân loại 6 mốc cảnh báo đồ tồn quá hạn

- **Loại hàm:** Scalar function, `WITH SCHEMABINDING`; chỉ xử lý tham số nguyên nên rất nhẹ, dùng được trong view mà không gây quét bảng.
- **Tham số:** `@SoNgayLuuTiem INT` (số ngày lưu đồ, thường tính bằng `DATEDIFF(DAY, ThoiDiemTao, SYSDATETIME())`). **Kiểu trả về:** `NVARCHAR(60)`.
- **Logic:** Dùng `CASE` xét **từ mốc lớn nhất xuống nhỏ nhất** để bảo đảm mỗi khoảng ngày rơi đúng một nhãn:
  - `@SoNgayLuuTiem > 365` → `N'Quá 1 năm (>365 ngày) - Đủ mốc xử lý thanh lý'`;
  - `>= 180` → `N'Mốc 6 tháng (>=180 ngày) - Nhắc lần cuối'`;
  - `>= 150` → `N'Mốc 5 tháng (>=150 ngày)'`;
  - `>= 90` → `N'Mốc 3 tháng (>=90 ngày)'`;
  - `>= 30` → `N'Mốc 1 tháng (>=30 ngày) - Bắt đầu tính phí lưu kho'`;
  - `>= 10` → `N'Mốc 10 ngày (>=10 ngày) - Cần liên hệ nhắc khách'`;
  - còn lại (`< 10`) → `N'Trong hạn lưu đồ'`.
  - Lưu ý biên: ngày thứ 365 chưa > 365 nên rơi vào mốc 6 tháng; ngày thứ 180 rơi vào mốc 6 tháng; ngày thứ 30 rơi vào mốc 1 tháng; ngày thứ 10 rơi vào mốc 10 ngày. Nếu đầu vào `NULL`, mọi phép so sánh cho `UNKNOWN` và `CASE` rơi vào `ELSE` — trong hệ thống, tham số luôn được cấp từ cột `ThoiDiemTao NOT NULL` nên không xảy ra.
- **Nơi sử dụng:** `vw_DonGiatQuaHan_3Lop` (cột `MocCanhBao`), từ đó `vw_CanhBaoDoTonQuaHan` kế thừa cho màn hình cảnh báo 3 lớp.
- **Ví dụ gọi:** `SELECT dbo.fn_PhanLoaiMocQuaHan(5);` → `Trong hạn lưu đồ`; `(10)` → `Mốc 10 ngày...`; `(45)` → `Mốc 1 tháng...`; `(100)` → `Mốc 3 tháng...`; `(160)` → `Mốc 5 tháng...`; `(200)` → `Mốc 6 tháng...`; `(366)` → `Quá 1 năm...`.

#### 6.1.8 `fn_TinhPhiLuuKho` — Phí lưu kho sau 30 ngày miễn phí (`5.000đ/tuần`)

- **Loại hàm:** Scalar function nhiều câu lệnh (multi-statement), có đọc các bảng `DONGIATSAY`, `GIAHANLUUKHO`, `THANHLYDOTON`; do phụ thuộc dữ liệu và ngày hiện tại nên không phải hàm deterministic.
- **Tham số:** `@MaDonGiat VARCHAR(20)`, `@NgayTinh DATE = NULL` (tham số tùy chọn; nếu truyền `NULL` hoặc bỏ qua, hàm dùng `CAST(SYSDATETIME() AS DATE)`). **Kiểu trả về:** `DECIMAL(12,0)`.
- **Công thức/Logic chính xác theo từng bước:**
  1. `@MocTinh = ISNULL(@NgayTinh, CAST(SYSDATETIME() AS DATE))`.
  2. Đọc `NgayTao = CAST(ThoiDiemTao AS DATE)`, `ThoiDiemTraDo`, `TrangThaiDon` của đơn. Nếu không tìm thấy đơn (`@NgayTao IS NULL`), hoặc đơn đã có `ThoiDiemTraDo`, hoặc `TrangThaiDon IN (N'Đã trả hàng', N'Đã hủy')`, hoặc đã tồn tại bản ghi `THANHLYDOTON` cho đơn → trả về `0`.
  3. Mốc miễn phí ban đầu `@MocMienPhi = DATEADD(DAY, 30, @NgayTao)` (30 ngày đầu không thu phí lưu kho).
  4. Tìm ngày hết hạn gia hạn lớn nhất `@GiaHanDenNgay = MAX(DenNgay)` trong `GIAHANLUUKHO` của đơn với `TrangThaiThanhToan = N'Đã thanh toán'`; nếu `@GiaHanDenNgay > @MocMienPhi` thì dời mốc miễn phí lên `@GiaHanDenNgay` (các phiếu `Chờ thanh toán`/`Đã hủy` không có hiệu lực dời mốc).
  5. `@SoNgayTinhPhi = DATEDIFF(DAY, @MocMienPhi, @MocTinh)`. Nếu `<= 0` → trả `0`.
  6. `@SoTuan = CEILING(@SoNgayTinhPhi / 7.0)` — **mọi phần lẻ của tuần đều tính trọn 1 tuần**; trả về `@SoTuan * 5000` (định dạng `DECIMAL(12,0)`).
- **Ví dụ gọi:** Đơn mẫu `DG_QH_10N` trong `07_seed_data.sql` được tạo ngày `2026-12-09`, chưa trả và chưa có gia hạn đã thanh toán:
  - `SELECT dbo.fn_TinhPhiLuuKho('DG_QH_10N', '2027-01-08');` → `0` (đúng 30 ngày miễn phí, `DATEDIFF = 0`).
  - `SELECT dbo.fn_TinhPhiLuuKho('DG_QH_10N', '2027-01-23');` → `15000` (từ `2027-01-08` tới `2027-01-23` là 15 ngày; `CEILING(15/7.0) = 3` tuần × 5.000đ).
  - Nếu đơn có phiếu gia hạn đã thanh toán đến `2026-02-15` thì tại ngày `2026-02-15` phí dự kiến trở về `0`; nếu đơn đã trả, đã hủy hoặc đã thanh lý thì hàm luôn trả `0` bất kể ngày tính.
- **Nơi sử dụng:** `vw_DonGiatQuaHan_3Lop` (cột `PhiLuuKhoDuKien` với `@NgayTinh = CAST(SYSDATETIME() AS DATE)`) và `sp_TraCuuDonTheoMaTraCuu` (cùng công thức cho cổng tra cứu khách hàng). Lưu ý hàm tính **phí phát sinh đến ngày tính** dựa trên mốc miễn phí/gia hạn; khoản đã thu thực tế được lưu trong `GIAHANLUUKHO.PhiLuuKho` và tổng hợp bởi `vw_GiaHanLuuKho`/`vw_DoiSoatCaLamViec`, không lưu lại trong hàm.

**Trích đoạn 6.2. Định nghĩa nguyên văn `fn_TinhPhiLuuKho` trong `database/02_functions.sql`**

```sql
CREATE OR ALTER FUNCTION dbo.fn_TinhPhiLuuKho (
    @MaDonGiat VARCHAR(20),
    @NgayTinh  DATE = NULL
)
RETURNS DECIMAL(12, 0)
AS
BEGIN
    DECLARE @MocTinh DATE = ISNULL(@NgayTinh, CAST(SYSDATETIME() AS DATE));
    DECLARE @NgayTao DATE, @ThoiDiemTra DATETIME2(0), @TrangThaiDon NVARCHAR(30);

    SELECT
        @NgayTao = CAST(ThoiDiemTao AS DATE),
        @ThoiDiemTra = ThoiDiemTraDo,
        @TrangThaiDon = TrangThaiDon
    FROM dbo.DONGIATSAY
    WHERE MaDonGiat = @MaDonGiat;

    IF @NgayTao IS NULL
       OR @ThoiDiemTra IS NOT NULL
       OR @TrangThaiDon IN (N'Đã trả hàng', N'Đã hủy')
       OR EXISTS (SELECT 1 FROM dbo.THANHLYDOTON WHERE MaDonGiat = @MaDonGiat)
        RETURN CAST(0 AS DECIMAL(12, 0));

    DECLARE @MocMienPhi DATE = DATEADD(DAY, 30, @NgayTao);
    DECLARE @GiaHanDenNgay DATE;

    SELECT @GiaHanDenNgay = MAX(DenNgay)
    FROM dbo.GIAHANLUUKHO
    WHERE MaDonGiat = @MaDonGiat
      AND TrangThaiThanhToan = N'Đã thanh toán';

    IF @GiaHanDenNgay IS NOT NULL AND @GiaHanDenNgay > @MocMienPhi
        SET @MocMienPhi = @GiaHanDenNgay;

    DECLARE @SoNgayTinhPhi INT = DATEDIFF(DAY, @MocMienPhi, @MocTinh);
    IF @SoNgayTinhPhi <= 0
        RETURN CAST(0 AS DECIMAL(12, 0));

    DECLARE @SoTuan INT = CEILING(@SoNgayTinhPhi / 7.0);
    RETURN CAST(@SoTuan * 5000 AS DECIMAL(12, 0));
END;
```

#### 6.1.9 Bảng tổng hợp ví dụ gọi 7 Functions

| Hàm | Câu gọi mẫu | Kết quả / Ý nghĩa |
|---|---|---|
| `fn_TinhThanhTienDong` | `SELECT dbo.fn_TinhThanhTienDong(1.20, 17000, 50000, N'Kg');` | `50000` — áp giá sàn |
| `fn_TinhTienDonGiat_ITVF` | `SELECT * FROM dbo.fn_TinhTienDonGiat_ITVF('DG_TODAY_06');` | 1 dòng 7 cột; sau cân 1,20 kg: `TongTienDichVu = 80000`, `ConChoCanKg = 0` |
| `fn_TinhTongTienDichVu` | `SELECT dbo.fn_TinhTongTienDichVu('DG_TODAY_06');` | `80000` |
| `fn_TinhTongPhiGiaoNhan` | `SELECT dbo.fn_TinhTongPhiGiaoNhan('DG_TODAY_06');` | Tổng phí giao nhận còn hiệu lực; mặc định 0 nếu chưa có lượt hợp lệ |
| `fn_TinhTongThanhToan` | `SELECT dbo.fn_TinhTongThanhToan('DG_TODAY_06');` | `80000` (chưa phí/giảm giá/điểm) |
| `fn_PhanLoaiMocQuaHan` | `SELECT dbo.fn_PhanLoaiMocQuaHan(200);` | `Mốc 6 tháng (>=180 ngày) - Nhắc lần cuối` |
| `fn_TinhPhiLuuKho` | `SELECT dbo.fn_TinhPhiLuuKho('DG_QH_10N', '2027-01-23');` | `15000` (3 tuần × 5.000đ sau 30 ngày miễn phí từ ngày tạo 2026-12-09) |

### 6.2 Phân Tích 21 View Tổng Hợp Theo Nhóm Nghiệp Vụ

Hai mươi mốt view không phải bản sao dữ liệu vật lý mà là các "ống kính" tính toán trên bảng nguồn: mỗi view chỉ lưu định nghĩa truy vấn, dữ liệu được sinh lại tại thời điểm `SELECT`. Nhờ đó, khi một đơn được cân lại, một bảng kê được tất toán hay một ca được chốt, mọi báo cáo liên quan lập tức phản ánh trạng thái mới mà không cần job đồng bộ hay cột tổng hợp lưu sẵn. Toàn bộ 21 view được chia thành 6 nhóm nghiệp vụ dưới đây; mỗi bảng nêu đủ **tên view, bảng/hàm nguồn, cột dẫn xuất quan trọng, logic/bộ lọc và Role được cấp `SELECT`**.

**Quy ước viết tắt vai trò trong cột "Role SELECT":** `ChuTiem` = `Role_ChuTiem`; `NVQuay` = `Role_NhanVienQuay`; `Shipper` = `Role_NhanVienGiaoHang`. `ChuTiem` có quyền `SELECT` trên toàn bộ schema `dbo` theo câu lệnh `GRANT SELECT, INSERT, UPDATE, DELETE ON SCHEMA::dbo TO [Role_ChuTiem]` nên đọc được cả 21 view. `NVQuay` được `GRANT SELECT` tường minh trên **18 view** và bị `DENY SELECT` trên 3 view tài chính (`vw_ChiPhiVanHanh`, `vw_BaoCaoTaiChinhTheoNgay`, `vw_BaoCaoPnLThang`). `Shipper` chỉ được `GRANT SELECT` trên **5 view** (`vw_ChamCongCa`, `vw_BangLuongThang`, `vw_LichGiaoNhanShipper`, `vw_LuotGiaoNhanChoNhan`, `vw_LichSuGiaoNhan`), bị `DENY` tường minh 10 view nhạy cảm và không được cấp quyền trên 6 view còn lại. Các view có RLS sẽ tự lọc thêm theo `SESSION_CONTEXT(N'MaNhanVien')` dù role đã được cấp `SELECT`.

#### 6.2.1 Nhóm 1 — Danh mục và các View nguồn chuẩn BCNF

**Bảng 6.2.1. Danh mục 3 view thuộc nhóm nghiệp vụ "Danh mục và các View nguồn chuẩn BCNF"**

| STT | Tên View | Bảng / hàm nguồn | Cột dẫn xuất quan trọng | Logic / bộ lọc | Role được SELECT |
|---:|---|---|---|---|---|
| 1 | `vw_ChiPhiVanHanh` | CHIPHIVANHANH | KyKeToan = CONVERT(CHAR(7), NgayChi, 120) dạng YYYY-MM | Chuẩn hóa kỳ kế toán tháng cho mọi khoản chi để vw_BaoCaoPnLThang gom nhóm theo tháng mà không cần hàm CONVERT lặp lại; không lọc. | ChuTiem: GRANT (schema); NVQuay: DENY; Shipper: DENY |
| 2 | `vw_DichVu` | DICHVU INNER JOIN NHOMDICHVU theo NhomDichVu | DonViTinh (kế thừa từ NHOMDICHVU); toàn bộ 8 cột danh mục dịch vụ: DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung... | Không lọc; ghép đơn vị tính chuẩn Kg/Chiếc từ bảng nhóm dịch vụ để các view và hàm phía sau không phải lặp lại cột DonViTinh trên DICHVU (BCNF). | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: DENY |
| 3 | `vw_GiaHanLuuKho` | GIAHANLUUKHO | SoTuanTinhPhi = CAST(CEILING(DATEDIFF(DAY, TuNgay, DenNgay) / 7.0) AS INT) | Giữ đủ cột phiếu gia hạn; tính số tuần tính phí cho khoảng [TuNgay, DenNgay] bằng CEILING để làm tròn lên tuần đầy đủ, không lọc. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: Không cấp |

#### 6.2.2 Nhóm 2 — Đơn giặt, tính tiền và Cổng khách hàng

**Bảng 6.2.2. Danh mục 4 view thuộc nhóm nghiệp vụ "Đơn giặt, tính tiền và Cổng khách hàng"**

| STT | Tên View | Bảng / hàm nguồn | Cột dẫn xuất quan trọng | Logic / bộ lọc | Role được SELECT |
|---:|---|---|---|---|---|
| 4 | `vw_ChiTietDonGiat_ThanhTien` | CHITIETDONGIAT ct INNER JOIN vw_DichVu dv | ThanhTien = fn_TinhThanhTienDong(SoLuong, DonGiaApDung, MucGiaToiThieuApDung, DonViTinh); GhiChuTinhGia = Chờ cân sau giặt / Áp mức giá sàn tối thiểu / Tính theo khối lượng hoặc số lượng | Áp giá sàn tối thiểu cho dòng Kg ngay ở tầng view; dòng có SoLuong = 0 hiển thị chờ cân sau giặt; không lọc. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: Không cấp |
| 5 | `vw_DanhGiaDichVu` | DANHGIADICHVU dgv INNER JOIN DONGIATSAY dg INNER JOIN KHACHHANG kh | MaKhachHang, TenKhachHang, SoDienThoai được suy ra qua đơn giặt (không lưu trong DANHGIADICHVU); SoSao, TheNhanXet, NhanXet, ThoiDiemDanhGia | Ghép đánh giá với khách hàng thông qua DONGIATSAY để giữ BCNF; không lọc, phục vụ màn hình quản trị đánh giá. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: Không cấp |
| 6 | `vw_DonGiatSay_Nguon` | DONGIATSAY dg LEFT JOIN DONGIATB2B b2b, LEFT JOIN CHITIETBANGKEB2B ct, OUTER APPLY fn_TinhTienDonGiat_ITVF(dg.MaDonGiat) tt | MaHopDong, MaBangKe (liên kết B2B); TongTienDichVu, TongPhiGiaoNhan, SoTienGiamTuDiem, TongTienThanhToan, ConChoCanKg | Là View nguồn trung tâm: giữ toàn bộ cột DONGIATSAY, ghép hợp đồng/bảng kê B2B và gọi Inline TVF để tính tiền hàng loạt mà không lưu cột dư thừa; không lọc. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: DENY |
| 7 | `vw_DonGiatSay_TongHop` | vw_DonGiatSay_Nguon dg INNER JOIN KHACHHANG kh, INNER JOIN NHANVIEN nv, LEFT JOIN KHUYENMAI km, LEFT JOIN HOPDONGB2B hd | TenKhachHang, SoDienThoaiKhach, DiaChiKhach, LoaiKhachHang, DiemTichLuyHienTai, LaKhachVangLai = BIT(CASE WHEN SoDienThoai IS NULL THEN 1 ELSE 0 END); TenNhanVienLap; MaCodeKhuyenMai, TenChuongTrinhKhuyenMai; TenDonViB2B; các cột tiền từ vw_DonGiatSay_Nguon | Ghép thông tin khách hàng, nhân viên, khuyến mãi và B2B để phục vụ POS, in hóa đơn K80/QR và Cổng khách hàng; không lọc thêm, các INNER JOIN bảo đảm đơn luôn có khách hàng và nhân viên hợp lệ. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: DENY |

#### 6.2.3 Nhóm 3 — Kho vật tư, đồ tồn quá hạn và Kệ 2hand

**Bảng 6.2.3. Danh mục 4 view thuộc nhóm nghiệp vụ "Kho vật tư, đồ tồn quá hạn và Kệ 2hand"**

| STT | Tên View | Bảng / hàm nguồn | Cột dẫn xuất quan trọng | Logic / bộ lọc | Role được SELECT |
|---:|---|---|---|---|---|
| 8 | `vw_CanhBaoDoTonQuaHan` | vw_DonGiatQuaHan_3Lop q | Toàn bộ 33 cột của view cơ sở cộng thêm cột đổi tên DuDieuKienXuLy = q.DuDieuKienThanhLy | View bao bọc (wrapper) giữ nguyên bộ lọc 3 lớp và bổ sung tên cột nghiệp vụ DuDieuKienXuLy cho màn hình xử lý đồ tồn; không thay đổi dữ liệu nguồn. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: DENY |
| 9 | `vw_CanhBaoTonKhoVatTu` | VATTU | LuongDuAnToan = SoLuongTon - MucTonToiThieu; TrangThaiTonKho = Hết hàng - Cần nhập gấp (SoLuongTon = 0) / Sắp hết - Cần nhập bổ sung (SoLuongTon <= MucTonToiThieu) / Đủ dùng | Tính trạng thái tồn kho động cho mọi vật tư; không lọc để màn hình kho hiển thị cả ba nhóm trạng thái. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: Không cấp |
| 10 | `vw_DonGiatQuaHan_3Lop` | vw_DonGiatSay_Nguon dg INNER JOIN KHACHHANG kh; LEFT JOIN THANHLYDOTON tl; OUTER APPLY tổng hợp GIAHANLUUKHO đã thanh toán; OUTER APPLY tổng hợp NHATKYTHAOTAC HanhDong = N'LIEN_HE_QUA_HAN' | SoNgayLuuTiem = DATEDIFF(DAY, ThoiDiemTao, SYSDATETIME()); MocCanhBao = fn_PhanLoaiMocQuaHan(SoNgayLuuTiem); PhiLuuKhoDuKien = fn_TinhPhiLuuKho(MaDonGiat, ngày hiện tại); GiaHanDenNgay, TongPhiGiaHanDaThu; SoLanLienHe, SoNgayLienHeKhacNhau, LanLienHeGanNhat, DaXacNhanBoDo; TangRuiRo = 3 nếu > 365 ngày, 2 nếu > 30 ngày, còn lại 1; CoGiaHanChoThu; DuDieuKienThanhLy; các cờ Qua365Ngay, DaHetHanGiaHan, DuDieuKienLienHe | Chỉ lấy đơn chưa trả (ThoiDiemTraDo IS NULL), chưa hủy/không ở Đã trả hàng và đã tồn từ 10 ngày trở lên. Điều kiện thanh lý DuDieuKienThanhLy = chưa có lô thanh lý VÀ > 365 ngày VÀ hết hạn gia hạn VÀ (có tối thiểu 3 ngày liên hệ khác nhau HOẶC khách đã xác nhận bỏ đồ). | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: Không cấp |
| 11 | `vw_Ke2HandCongKhai` | THANHLYDOTON | Chỉ 8 cột công khai: MaThanhLy, TieuDeCongKhai, MoTaCongKhai, TinhTrangDo, GiaNiemYet, TrangThaiKe2Hand, ThoiDiemXuLy, ThoiDiemBan | Lọc WHERE TrangThaiKe2Hand IN (N'Đang bán', N'Đã bán'); cố tình không chọn MaDonGiat, MaKhachHang, SĐT hay địa chỉ để bảo đảm Zero PII trên Kệ 2hand công khai. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: Không cấp |

#### 6.2.4 Nhóm 4 — Ca làm việc, chấm công và giao nhận

**Bảng 6.2.4. Danh mục 5 view thuộc nhóm nghiệp vụ "Ca làm việc, chấm công và giao nhận"**

| STT | Tên View | Bảng / hàm nguồn | Cột dẫn xuất quan trọng | Logic / bộ lọc | Role được SELECT |
|---:|---|---|---|---|---|
| 12 | `vw_ChamCongCa` | CALAMVIEC clv INNER JOIN CA ca, INNER JOIN NHANVIEN nv; CROSS APPLY tạo mốc DATETIME2FROMPARTS từ NgayLamViec + GioBatDau của CA | TenCa, GioBatDau, GioKetThuc, TenNhanVien, VaiTro; SoPhutDiTre = 0 nếu GioVao NULL; nếu DATEDIFF(MINUTE, MocBatDau, GioVao) > 0 thì lấy số phút đó, ngược lại 0 | Tính phút đi trễ động từ giờ vào thực tế và giờ bắt đầu ca ghép ngày làm việc; có RLS cấp dòng: WHERE ChuTiem = 1 OR (không thuộc NVQuay và không thuộc Shipper) OR MaNhanVien = SESSION_CONTEXT(N'MaNhanVien'), nên nhân viên quầy/shipper chỉ thấy chấm công của chính mình. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: GRANT |
| 13 | `vw_DoiSoatCaLamViec` | CALAMVIEC clv INNER JOIN CA, INNER JOIN NHANVIEN; 4 OUTER APPLY: đơn B2C đã thanh toán trong ca (vw_DonGiatSay_Nguon), GIAHANLUUKHO đã thanh toán, THANHLYDOTON Đã bán, BANGKECONGNOB2B đã thanh toán | TongSoDonThuTien; DoanhThuTienMatTinhToan = tổng tiền mặt từ 4 nguồn (B2C + gia hạn + thanh lý + B2B); DoanhThuChuyenKhoan = tổng chuyển khoản từ 4 nguồn; ChenhLechKet = NULL nếu chưa kiểm đếm, ngược lại SoTienThucNhan - SoTienTheoSo | Loại ca TrangThaiChotCa = N'Không giữ két'; chỉ cộng đơn B2C đã thanh toán, chưa hủy, MaHopDong IS NULL; đơn B2B ghi nợ không được tính là doanh thu tiền mặt/chuyển khoản; chuyển khoản không đưa vào tiền mặt theo sổ. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: DENY |
| 14 | `vw_LichGiaoNhanShipper` | YEUCAUGIAONHAN yc INNER JOIN DONGIATSAY dg, INNER JOIN KHACHHANG kh; LEFT JOIN NHANVIEN nv, DONGIATB2B b2b, HOPDONGB2B hd | SoTienCanThuHo = 0 nếu đơn đã thanh toán hoặc đã hủy, ngược lại bằng SoTienThuHo (chống thu hai lần); LaDonB2B = BIT; TenKhachHang, SoDienThoaiNhan, DiaChiLayGiao, phi giao nhận, trạng thái đơn/giao nhận, thông tin shipper và B2B | Cô lập theo role: cho ChuTiem/NVQuay xem toàn bộ; với Shipper chỉ trả các lượt có MaNhanVien = SESSION_CONTEXT(N'MaNhanVien') và đơn không bị hủy. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: GRANT |
| 15 | `vw_LichSuGiaoNhan` | LICHSUGIAONHAN ls INNER JOIN YEUCAUGIAONHAN yc | Toàn bộ cột nhật ký chuyển trạng thái: MaLichSuGiaoNhan, TrangThaiTruoc, TrangThaiSau, LyDo, ThoiGianHenLaiDeXuat, GhiChu, MaNhanVienThucHien, ThoiDiemCapNhat | Shipper chỉ thấy lịch sử của các lượt giao nhận do mình phụ trách (yc.MaNhanVien = SESSION_CONTEXT); các role khác thấy toàn bộ lịch sử. Role NVQuay/Shipper bị DENY đọc trực tiếp bảng LICHSUGIAONHAN nên chỉ đọc qua view. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: GRANT |
| 16 | `vw_LuotGiaoNhanChoNhan` | YEUCAUGIAONHAN yc JOIN DONGIATSAY dg; LEFT JOIN DONGIATB2B b, HOPDONGB2B hd; các OUTER APPLY tách chuỗi [LICH_B2B:...LAY=HH:MM / GIAO=HH:MM] trong hd.GhiChu | KhuVuc = N'TP. Huế'; LaDonB2B; KhungGioCoDinh = HH:MM được giải mã từ thẻ lịch B2B theo LoaiLuot (LAY= hoặc GIAO=) bằng CHARINDEX/SUBSTRING và TRY_CONVERT(TIME(0), ..., 108) | Chỉ trả các lượt đang chờ điều phối: MaNhanVien IS NULL, TrangThaiGiaoNhan = N'Chờ điều phối', đơn không hủy và chưa có lô THANHLYDOTON; ẩn PII khách hàng để shipper nhận lượt theo hàng đợi. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: GRANT |

#### 6.2.5 Nhóm 5 — Đối tác B2B và công nợ

**Bảng 6.2.5. Danh mục 2 view thuộc nhóm nghiệp vụ "Đối tác B2B và công nợ"**

| STT | Tên View | Bảng / hàm nguồn | Cột dẫn xuất quan trọng | Logic / bộ lọc | Role được SELECT |
|---:|---|---|---|---|---|
| 17 | `vw_BangKeCongNoB2B` | BANGKECONGNOB2B bk INNER JOIN HOPDONGB2B hd | MaKhachHang, TenDonVi, SoHopDong; TongPhaiThu = TongTienDichVu + TongPhiGiaoNhan; DaThanhToan = TongPhaiThu nếu Đã thanh toán, ngược lại 0; ConNo = 0 nếu Đã thanh toán, ngược lại TongPhaiThu; SoNgayQuaHan = 0 nếu đã thanh toán hoặc chưa quá hạn, ngược lại DATEDIFF(DAY, HanThanhToan, ngày hiện tại) | Tổng hợp công nợ từng bảng kê theo kỳ đối soát và hợp đồng; phục vụ màn hình công nợ, thu bảng kê và vw_HopDongB2B_CongNo. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: DENY |
| 18 | `vw_HopDongB2B_CongNo` | HOPDONGB2B hd INNER JOIN KHACHHANG kh; OUTER APPLY đơn B2B chưa chốt kỳ (vw_DonGiatSay_Nguon); OUTER APPLY bảng kê chưa tất toán (vw_BangKeCongNoB2B) | SoDienThoaiLienHe = ISNULL(hd.SoDienThoaiLienHe, kh.SoDienThoai); SoDonChuaChotKy, CongNoChuaChotKy; SoBangKeChuaTatToan, CongNoBangKeChuaThu; TongCongNoHienTai = CongNoChuaChotKy + CongNoBangKeChuaThu; HanMucConLai = HanMucCongNo - TongCongNoHienTai | Đơn tính vào CongNoChuaChotKy khi đã gắn hợp đồng, chưa vào bảng kê (MaBangKe IS NULL), TrangThaiThanhToan = N'Ghi nợ B2B' và chưa hủy; bảng kê tính công nợ khi TrangThaiThanhToan <> N'Đã thanh toán'. Dùng để kiểm tra hạn mức trước khi lập đơn B2B mới. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: DENY |

#### 6.2.6 Nhóm 6 — Bảng lương động và báo cáo tài chính

**Bảng 6.2.6. Danh mục 3 view thuộc nhóm nghiệp vụ "Bảng lương động và báo cáo tài chính"**

| STT | Tên View | Bảng / hàm nguồn | Cột dẫn xuất quan trọng | Logic / bộ lọc | Role được SELECT |
|---:|---|---|---|---|---|
| 19 | `vw_BangLuongThang` | 4 CTE: CacThangPhatSinh (CALAMVIEC, DONGIATSAY, YEUCAUGIAONHAN, tháng hiện tại), KhungLuong (NHANVIEN × tháng), ChiTietLuong; OUTER APPLY CALAMVIEC, vw_DonGiatSay_Nguon, YEUCAUGIAONHAN; LEFT JOIN CHIPHIVANHANH theo SoChungTu = LUONG-YYYYMM-MaNV | SoCaLam, SoCaDiTre, SoDonLapThanhToan, DoanhThuTinhHoaHong, SoLuotShipHoanThanh; LuongTheoCa = SoCaLam * DonGiaMoiCa; TienHoaHong = ROUND(DoanhThu * TyLeHoaHongDon / 100, 0) với quầy, SoLuotShip * HoaHongMoiLuotShip với shipper; KhauTruChenhLechKet; TongThucLinh = MAX(0, LuongCoBan + LuongTheoCa + TienHoaHong - KhauTru); TrangThaiChiTra = Đã chi trả / Chưa chi trả | Loại nhân sự VaiTro = N'Chủ tiệm'; chỉ sinh dòng cho tháng có phát sinh ca/đơn/lượt ship hoặc nhân viên đang làm trong tháng hiện tại. Có RLS: ChuTiem thấy tất cả, nhân viên quầy/shipper chỉ thấy dòng của chính mình qua SESSION_CONTEXT. | ChuTiem: GRANT (schema); NVQuay: GRANT; Shipper: GRANT |
| 20 | `vw_BaoCaoPnLThang` | CTE DongPnL gồm 8 nhánh UNION ALL: 4 nguồn thu (B2C, B2B, lưu kho, thanh lý) + 4 nguồn chi (nhập vật tư, bồi thường, vận hành khác, lương nhân viên từ vw_ChiPhiVanHanh); CTE TongHop | Theo ThangNam: 4 cột doanh thu, TongDoanhThu; ChiPhiNhapVatTu, ChiPhiBoiThuong, ChiPhiVanHanhKhac, ChiPhiLuong, TongChiPhi; LaiGop = TongDoanhThu - ChiPhiNhapVatTu - ChiPhiBoiThuong; LaiRong = TongDoanhThu - TongChiPhi; BienLoiNhuan (%) = ROUND((TongDoanhThu - TongChiPhi) * 100.0 / TongDoanhThu, 2), 0 nếu doanh thu <= 0 | Chuẩn hóa kỳ kế toán bằng CONVERT(CHAR(7), ..., 120) hoặc KyKeToan từ vw_ChiPhiVanHanh; tách NhomChiPhi = N'Lương nhân viên' thành cột ChiPhiLuong riêng; các nhánh chi phí còn lại vào ChiPhiVanHanhKhac; bỏ tháng NULL. | ChuTiem: GRANT (schema); NVQuay: DENY; Shipper: DENY |
| 21 | `vw_BaoCaoTaiChinhTheoNgay` | CTE DongTaiChinh gồm 6 nhánh UNION ALL: đơn B2C đã thanh toán, bảng kê B2B đã thanh toán, GIAHANLUUKHO đã thu, THANHLYDOTON Đã bán, PHIEUNHAPVATTU + CHITIETPHIEUNHAP đã duyệt, SUCOBOITHUONG đã duyệt/đã bồi thường | Theo NgayBaoCao: SoDonDaThanhToan, DoanhThuDichVu, DoanhThuGiaoNhan, TongGiamGia, DoanhThuB2C, DoanhThuB2B, DoanhThuLuuKho, DoanhThuThanhLy, TongDoanhThu (4 nguồn thu), ChiPhiNhapVatTu, ChiPhiBoiThuong, LoiNhuanThuan = TongDoanhThu - hai chi phí trên | Gom doanh thu/chi phí theo ngày giao dịch thực tế (ThoiDiemThanhToan, ThoiDiemBan, ThoiDiemNhap...); bỏ dòng có ngày NULL; chưa trừ chi phí vận hành khác và lương (báo cáo ngày là lợi nhuận thuần trực tiếp). | ChuTiem: GRANT (schema); NVQuay: DENY; Shipper: DENY |

#### 6.2.7 Phân Tích Chuyên Sâu Ba View Then Chốt

Ba view dưới đây gánh các nghiệp vụ phức tạp nhất của cửa hàng: **đối soát két tiền mặt theo ca**, **tính lương động theo tháng** và **báo cáo lãi/lỗ P&L tháng**. Cả ba đều là view chỉ đọc, không lưu trạng thái, nhưng được thiết kế để trở thành nguồn số liệu chuẩn cho UI, báo cáo xuất trình giảng viên và kiểm thử tự động.

##### a) `vw_DoiSoatCaLamViec` — Đối soát 4 nguồn thu theo ca

`vw_DoiSoatCaLamViec` lấy nền từ `CALAMVIEC` ghép `CA` và `NHANVIEN`, sau đó dùng **bốn `OUTER APPLY`** độc lập để gom 4 nguồn thu thực tế trong ca:

1. **Đơn B2C tại quầy (`tk`):** lọc `vw_DonGiatSay_Nguon` theo `MaCaLamViec` của ca, `TrangThaiThanhToan = N'Đã thanh toán'`, `TrangThaiDon <> N'Đã hủy'` và `MaHopDong IS NULL`; tính `TongSoDonThuTien`, `TienMatB2C`, `ChuyenKhoanB2C` theo `PhuongThucThanhToan`.
2. **Phí gia hạn lưu kho (`gh`):** `GIAHANLUUKHO` của ca có `TrangThaiThanhToan = N'Đã thanh toán'`, tách `TienMatGiaHan` và `ChuyenKhoanGiaHan`.
3. **Bán thanh lý đồ tồn (`tl`):** `THANHLYDOTON` của ca có `TrangThaiKe2Hand = N'Đã bán'`, tách tiền mặt/chuyển khoản theo `GiaThanhLy`.
4. **Thu bảng kê B2B (`b2b`):** `BANGKECONGNOB2B` của ca có `TrangThaiThanhToan = N'Đã thanh toán'`, tính `TongTienDichVu + TongPhiGiaoNhan`, tách tiền mặt/chuyển khoản.

Hai cột tiền dẫn xuất quan trọng là `DoanhThuTienMatTinhToan` (tổng tiền mặt cả 4 nguồn — chính là số tiền két **theo sổ**) và `DoanhThuChuyểnKhoản` (tổng chuyển khoản cả 4 nguồn). View loại `WHERE clv.TrangThaiChotCa <> N'Không giữ két'` vì ca phục vụ/shipper không giữ két. Cột `ChenhLechKet` để `NULL` nếu `SoTienThucNhan IS NULL` (chưa kiểm đếm), ngược lại bằng `SoTienThucNhan - SoTienTheoSo` để hiển thị thừa/thiếu quỹ. Điểm thiết kế cốt lõi: đơn **B2B ghi nợ** không xuất hiện cho đến khi bảng kê được tất toán; đơn **chuyển khoản** không bao giờ bị cộng vào tiền mặt; đơn đã thanh toán trước rồi mới giao không bị đếm hai lần vì chỉ nguồn `tk` tính đơn và nguồn khác chỉ tính phiếu thu tương ứng. Logic được giữ nguyên trong trích đoạn dưới đây.

**Trích đoạn 6.3. Định nghĩa `vw_DoiSoatCaLamViec` trong `database/03_views.sql`**

```sql
CREATE OR ALTER VIEW dbo.vw_DoiSoatCaLamViec
AS
SELECT
    clv.MaCaLamViec,
    clv.NgayLamViec,
    c.MaCa,
    c.TenCa,
    c.GioBatDau,
    c.GioKetThuc,
    nv.MaNhanVien,
    nv.HoTen AS TenNhanVienTrucCa,
    clv.GioVao,
    clv.GioRa,
    clv.TrangThaiCong,
    ISNULL(tk.TongSoDonThuTien, 0) AS TongSoDonThuTien,
    CAST(
        ISNULL(tk.TienMatB2C, 0)
        + ISNULL(gh.TienMatGiaHan, 0)
        + ISNULL(tl.TienMatThanhLy, 0)
        + ISNULL(b2b.TienMatB2B, 0)
        AS DECIMAL(14, 0)
    ) AS DoanhThuTienMatTinhToan,
    CAST(
        ISNULL(tk.ChuyenKhoanB2C, 0)
        + ISNULL(gh.ChuyenKhoanGiaHan, 0)
        + ISNULL(tl.ChuyenKhoanThanhLy, 0)
        + ISNULL(b2b.ChuyenKhoanB2B, 0)
        AS DECIMAL(14, 0)
    ) AS DoanhThuChuyenKhoan,
    clv.SoTienTheoSo,
    clv.SoTienThucNhan,
    CASE
        WHEN clv.SoTienThucNhan IS NULL THEN NULL
        ELSE CAST(clv.SoTienThucNhan - clv.SoTienTheoSo AS DECIMAL(14, 0))
    END AS ChenhLechKet,
    clv.ThoiGianBanGiao,
    clv.TrangThaiChotCa,
    clv.GhiChu
FROM dbo.CALAMVIEC clv
INNER JOIN dbo.CA c ON clv.MaCa = c.MaCa
INNER JOIN dbo.NHANVIEN nv ON clv.MaNhanVien = nv.MaNhanVien
OUTER APPLY (
    SELECT
        COUNT(*) AS TongSoDonThuTien,
        CAST(ISNULL(SUM(CASE WHEN dg.PhuongThucThanhToan = N'Tiền mặt' THEN dg.TongTienThanhToan ELSE 0 END), 0) AS DECIMAL(14, 0)) AS TienMatB2C,
        CAST(ISNULL(SUM(CASE WHEN dg.PhuongThucThanhToan = N'Chuyển khoản' THEN dg.TongTienThanhToan ELSE 0 END), 0) AS DECIMAL(14, 0)) AS ChuyenKhoanB2C
    FROM dbo.vw_DonGiatSay_Nguon dg
    WHERE dg.MaCaLamViec = clv.MaCaLamViec
      AND dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.TrangThaiDon <> N'Đã hủy'
      AND dg.MaHopDong IS NULL
) tk
OUTER APPLY (
    SELECT
        CAST(ISNULL(SUM(CASE WHEN g.PhuongThucThanhToan = N'Tiền mặt' THEN g.PhiLuuKho ELSE 0 END), 0) AS DECIMAL(14, 0)) AS TienMatGiaHan,
        CAST(ISNULL(SUM(CASE WHEN g.PhuongThucThanhToan = N'Chuyển khoản' THEN g.PhiLuuKho ELSE 0 END), 0) AS DECIMAL(14, 0)) AS ChuyenKhoanGiaHan
    FROM dbo.GIAHANLUUKHO g
    WHERE g.MaCaLamViec = clv.MaCaLamViec
      AND g.TrangThaiThanhToan = N'Đã thanh toán'
) gh
OUTER APPLY (
    SELECT
        CAST(ISNULL(SUM(CASE WHEN t.PhuongThucThanhToan = N'Tiền mặt' THEN t.GiaThanhLy ELSE 0 END), 0) AS DECIMAL(14, 0)) AS TienMatThanhLy,
        CAST(ISNULL(SUM(CASE WHEN t.PhuongThucThanhToan = N'Chuyển khoản' THEN t.GiaThanhLy ELSE 0 END), 0) AS DECIMAL(14, 0)) AS ChuyenKhoanThanhLy
    FROM dbo.THANHLYDOTON t
    WHERE t.MaCaLamViec = clv.MaCaLamViec
      AND t.TrangThaiKe2Hand = N'Đã bán'
) tl
OUTER APPLY (
    SELECT
        CAST(ISNULL(SUM(CASE WHEN bk.PhuongThucThanhToan = N'Tiền mặt' THEN bk.TongTienDichVu + bk.TongPhiGiaoNhan ELSE 0 END), 0) AS DECIMAL(14, 0)) AS TienMatB2B,
        CAST(ISNULL(SUM(CASE WHEN bk.PhuongThucThanhToan = N'Chuyển khoản' THEN bk.TongTienDichVu + bk.TongPhiGiaoNhan ELSE 0 END), 0) AS DECIMAL(14, 0)) AS ChuyenKhoanB2B
    FROM dbo.BANGKECONGNOB2B bk
    WHERE bk.MaCaLamViec = clv.MaCaLamViec
      AND bk.TrangThaiThanhToan = N'Đã thanh toán'
) b2b
WHERE clv.TrangThaiChotCa <> N'Không giữ két';
```

##### b) `vw_BangLuongThang` — Bảng lương động 4 thành phần

`vw_BangLuongThang` dùng 3 CTE nối tiếp để biến dữ liệu vận hành rời rạc thành bảng lương tháng không lưu trữ:

- **`CacThangPhatSinh`:** hợp (`UNION`) các tháng `YYYY-MM` phát sinh từ `CALAMVIEC.NgayLamViec`, `DONGIATSAY.ThoiDiemThanhToan`, `YEUCAUGIAONHAN.ThoiDiemCapNhat` (lượt `Giao thành công`) và tháng hiện tại `SYSDATETIME()`. Nhờ đó, mọi tháng có hoạt động đều có dòng, kể cả khi tháng mới chưa đủ kỳ.
- **`KhungLuong`:** `CROSS JOIN` tháng × `NHANVIEN`, **loại `VaiTro = N'Chủ tiệm'`**, tính cho từng nhân viên: `SoCaLam` (quầy: ca không vắng/miễn và `TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát')` hoặc `Không giữ két` đã có `GioRa`; shipper: ca `Không giữ két` đã có `GioRa`), `SoCaDiTre`, `KhauTruThieuKet` (chỉ với nhân viên quầy: tổng `SoTienTheoSo - SoTienThucNhan` của các ca đã chốt/đối soát mà thực nhận nhỏ hơn sổ), `SoDonLapThanhToan`, `DoanhThuTinhHoaHong` (tổng `TongTienDichVu` các đơn do nhân viên lập, đã thanh toán, không hủy, phát sinh trong tháng) và `SoLuotShipHoanThanh` (lượt `Giao thành công` của shipper trong tháng). Mỗi thành phần được tính trong `OUTER APPLY` riêng nên nhân viên không có hoạt động vẫn nhận `0`, không bị mất dòng.
- **`ChiTietLuong`:** `LuongTheoCa = SoCaLam * DonGiaMoiCa`; `TienHoaHong` = `ROUND(DoanhThuTinhHoaHong * TyLeHoaHongDon / 100.0, 0)` với quầy, `SoLuotShipHoanThanh * HoaHongMoiLuotShip` với shipper, các vai trò khác `0`; sinh mã chứng từ dự kiến `LUONG-YYYYMM-MaNV`.
- **Truy vấn cuối:** `TongThucLinh = CASE WHEN (LuongCoBan + LuongTheoCa + TienHoaHong - KhauTruChenhLechKet) > 0 THEN ... ELSE 0 END`, chặn lương âm. Bảng `CHIPHIVANHANH` được `LEFT JOIN` theo `NhomChiPhi = N'Lương nhân viên'` và `SoChungTu = MaChungTuLuongDuKien`, nhờ đó view vừa hiển thị `TrangThaiChiTra` (`Đã chi trả`/`Chưa chi trả`), `MaChiPhiLuong`, `SoTienDaChiTra`, `NgayChiTra`, `GhiChuChiTra` mà không cần bảng lương vật lý. Unique filtered index `UX_CHIPHIVANHANH_SoChungTu` là chốt chặn CSDL bảo đảm một chứng từ `LUONG-YYYYMM-MaNV` không thể bị chi hai lần. Cuối cùng, mệnh đề `WHERE` thực thi RLS: `ChuTiem` thấy tất cả, còn nhân viên quầy/shipper chỉ thấy dòng có `MaNhanVien = SESSION_CONTEXT(N'MaNhanVien')`.

**Trích đoạn 6.4. Định nghĩa `vw_BangLuongThang` trong `database/03_views.sql`**

```sql
CREATE OR ALTER VIEW dbo.vw_BangLuongThang
AS
WITH CacThangPhatSinh AS (
    SELECT DISTINCT CONVERT(CHAR(7), NgayLamViec, 120) AS ThangNam FROM dbo.CALAMVIEC
    UNION
    SELECT DISTINCT CONVERT(CHAR(7), ThoiDiemThanhToan, 120) FROM dbo.DONGIATSAY WHERE ThoiDiemThanhToan IS NOT NULL
    UNION
    SELECT DISTINCT CONVERT(CHAR(7), ThoiDiemCapNhat, 120) FROM dbo.YEUCAUGIAONHAN WHERE TrangThaiGiaoNhan = N'Giao thành công'
    UNION
    SELECT CONVERT(CHAR(7), SYSDATETIME(), 120)
),
KhungLuong AS (
    SELECT
        t.ThangNam,
        nv.MaNhanVien,
        nv.HoTen,
        nv.VaiTro,
        nv.TrangThaiLamViec,
        nv.LuongCoBan,
        nv.DonGiaMoiCa,
        nv.TyLeHoaHongDon,
        nv.HoaHongMoiLuotShip,
        ISNULL(
            CASE
                WHEN nv.VaiTro = N'Nhân viên giao hàng' THEN ca.SoCaLamShipper
                ELSE ca.SoCaLamQuay
            END, 0
        ) AS SoCaLam,
        ISNULL(ca.SoCaDiTre, 0) AS SoCaDiTre,
        CAST(
            CASE
                WHEN nv.VaiTro = N'Nhân viên tại quầy' THEN ISNULL(ca.KhauTruThieuKet, 0)
                ELSE 0
            END AS DECIMAL(14, 0)
        ) AS KhauTruChenhLechKet,
        ISNULL(don.SoDonLapThanhToan, 0) AS SoDonLapThanhToan,
        ISNULL(don.DoanhThuTinhHoaHong, CAST(0 AS DECIMAL(14, 0))) AS DoanhThuTinhHoaHong,
        ISNULL(ship.SoLuotShipHoanThanh, 0) AS SoLuotShipHoanThanh
    FROM CacThangPhatSinh t
    CROSS JOIN dbo.NHANVIEN nv
    OUTER APPLY (
        SELECT
            SUM(
                CASE
                    WHEN clv.TrangThaiCong NOT IN (N'Vắng mặt', N'Nghỉ có phép')
                         AND clv.TrangThaiChotCa = N'Không giữ két'
                         AND clv.GioRa IS NOT NULL THEN 1
                    ELSE 0
                END
            ) AS SoCaLamShipper,
            SUM(
                CASE
                    WHEN clv.TrangThaiCong NOT IN (N'Vắng mặt', N'Nghỉ có phép')
                         AND (
                             clv.TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát')
                             OR (clv.TrangThaiChotCa = N'Không giữ két' AND clv.GioRa IS NOT NULL)
                         ) THEN 1
                    ELSE 0
                END
            ) AS SoCaLamQuay,
            SUM(CASE WHEN clv.TrangThaiCong = N'Đi trễ' THEN 1 ELSE 0 END) AS SoCaDiTre,
            CAST(ISNULL(SUM(
                CASE
                    WHEN clv.TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát')
                         AND clv.SoTienThucNhan IS NOT NULL
                         AND clv.SoTienThucNhan < clv.SoTienTheoSo
                    THEN clv.SoTienTheoSo - clv.SoTienThucNhan
                    ELSE 0
                END
            ), 0) AS DECIMAL(14, 0)) AS KhauTruThieuKet
        FROM dbo.CALAMVIEC clv
        WHERE clv.MaNhanVien = nv.MaNhanVien
          AND CONVERT(CHAR(7), clv.NgayLamViec, 120) = t.ThangNam
    ) ca
    OUTER APPLY (
        SELECT
            COUNT(*) AS SoDonLapThanhToan,
            CAST(ISNULL(SUM(dg.TongTienDichVu), 0) AS DECIMAL(14, 0)) AS DoanhThuTinhHoaHong
        FROM dbo.vw_DonGiatSay_Nguon dg
        WHERE nv.VaiTro = N'Nhân viên tại quầy'
          AND dg.MaNhanVien = nv.MaNhanVien
          AND dg.TrangThaiThanhToan = N'Đã thanh toán'
          AND dg.TrangThaiDon <> N'Đã hủy'
          AND dg.ThoiDiemThanhToan IS NOT NULL
          AND CONVERT(CHAR(7), dg.ThoiDiemThanhToan, 120) = t.ThangNam
    ) don
    OUTER APPLY (
        SELECT COUNT(*) AS SoLuotShipHoanThanh
        FROM dbo.YEUCAUGIAONHAN yc
        WHERE nv.VaiTro = N'Nhân viên giao hàng'
          AND yc.MaNhanVien = nv.MaNhanVien
          AND yc.TrangThaiGiaoNhan = N'Giao thành công'
          AND CONVERT(CHAR(7), yc.ThoiDiemCapNhat, 120) = t.ThangNam
    ) ship
    WHERE nv.VaiTro <> N'Chủ tiệm'
      AND (
          ISNULL(CASE WHEN nv.VaiTro = N'Nhân viên giao hàng' THEN ca.SoCaLamShipper ELSE ca.SoCaLamQuay END, 0) > 0
          OR ISNULL(don.SoDonLapThanhToan, 0) > 0
          OR ISNULL(ship.SoLuotShipHoanThanh, 0) > 0
          OR (nv.TrangThaiLamViec = N'Đang làm việc' AND t.ThangNam = CONVERT(CHAR(7), SYSDATETIME(), 120))
      )
),
ChiTietLuong AS (
    SELECT
        k.*,
        CAST(k.SoCaLam * k.DonGiaMoiCa AS DECIMAL(14, 0)) AS LuongTheoCa,
        CAST(
            CASE
                WHEN k.VaiTro = N'Nhân viên tại quầy'
                    THEN ROUND(k.DoanhThuTinhHoaHong * k.TyLeHoaHongDon / 100.0, 0)
                WHEN k.VaiTro = N'Nhân viên giao hàng'
                    THEN k.SoLuotShipHoanThanh * k.HoaHongMoiLuotShip
                ELSE 0
            END AS DECIMAL(14, 0)
        ) AS TienHoaHong,
        CONCAT('LUONG-', REPLACE(k.ThangNam, '-', ''), '-', k.MaNhanVien) AS MaChungTuLuongDuKien
    FROM KhungLuong k
)
SELECT
    c.ThangNam,
    c.MaNhanVien,
    c.HoTen,
    c.VaiTro,
    c.SoCaLam,
    c.SoCaDiTre,
    c.SoDonLapThanhToan,
    c.DoanhThuTinhHoaHong,
    c.SoLuotShipHoanThanh,
    c.LuongCoBan,
    c.LuongTheoCa,
    c.TienHoaHong,
    c.KhauTruChenhLechKet,
    CAST(
        CASE
            WHEN (c.LuongCoBan + c.LuongTheoCa + c.TienHoaHong - c.KhauTruChenhLechKet) > 0
                THEN (c.LuongCoBan + c.LuongTheoCa + c.TienHoaHong - c.KhauTruChenhLechKet)
            ELSE 0
        END AS DECIMAL(14, 0)
    ) AS TongThucLinh,
    c.MaChungTuLuongDuKien,
    CASE WHEN cp.MaChiPhi IS NOT NULL THEN N'Đã chi trả' ELSE N'Chưa chi trả' END AS TrangThaiChiTra,
    cp.MaChiPhi AS MaChiPhiLuong,
    cp.SoTien AS SoTienDaChiTra,
    cp.NgayChi AS NgayChiTra,
    cp.GhiChu AS GhiChuChiTra
FROM ChiTietLuong c
LEFT JOIN dbo.CHIPHIVANHANH cp
    ON cp.NhomChiPhi = N'Lương nhân viên'
   AND cp.SoChungTu = c.MaChungTuLuongDuKien
WHERE (
    IS_ROLEMEMBER(N'Role_ChuTiem') = 1
    OR (
        IS_ROLEMEMBER(N'Role_NhanVienQuay') <> 1
        AND IS_ROLEMEMBER(N'Role_NhanVienGiaoHang') <> 1
    )
    OR c.MaNhanVien = TRY_CAST(SESSION_CONTEXT(N'MaNhanVien') AS VARCHAR(20))
);
```

##### c) `vw_BaoCaoPnLThang` — Báo cáo lãi/lỗ tháng từ 4 nguồn thu và 4 nguồn chi

`vw_BaoCaoPnLThang` là view tài chính quan trọng nhất, chỉ `Role_ChuTiem` được đọc. View dùng CTE `DongPnL` gồm **8 nhánh `UNION ALL`**, mỗi nhánh đắp vào đúng một cột chỉ tiêu và để `0` ở các cột còn lại:

- **Bốn nguồn thu:** (1) **B2C thực thu** — `vw_DonGiatSay_Nguon` có `TrangThaiThanhToan = N'Đã thanh toán'`, không hủy, `MaHopDong IS NULL`, `ThoiDiemThanhToan IS NOT NULL`; ghi nhận `TongTienThanhToan` (đã trừ mã khuyến mãi và điểm đổi); (2) **B2B** — `BANGKECONGNOB2B` đã thanh toán, ghi nhận `TongTienDichVu + TongPhiGiaoNhan`; (3) **phí lưu kho** — `GIAHANLUUKHO` đã thanh toán và `PhiLuuKho > 0`; (4) **thanh lý đồ tồn** — `THANHLYDOTON` ở trạng thái `Đã bán`, `GiaThanhLy > 0`.
- **Bốn nguồn chi:** (5) **nhập vật tư** — `PHIEUNHAPVATTU` đã duyệt ghép `CHITIETPHIEUNHAP`, chi phí `ROUND(SoLuongNhap * DonGiaNhap, 0)`; (6) **bồi thường sự cố** — `SUCOBOITHUONG` trạng thái `Đã duyệt`/`Đã bồi thường`; (7) **chi phí vận hành khác** — `vw_ChiPhiVanHanh` với `NhomChiPhi <> N'Lương nhân viên'`; (8) **lương nhân viên** — `vw_ChiPhiVanHanh` với `NhomChiPhi = N'Lương nhân viên'`, tách riêng để nhà quản trị thấy rõ quỹ lương.

CTE `TongHop` gom theo `ThangNam` (bỏ tháng NULL), cộng từng cột rồi tính: `TongDoanhThu` (tổng 4 nguồn thu), `TongChiPhi` (tổng 4 nguồn chi), **`LaiGop`** = `TongDoanhThu - ChiPhiNhapVatTu - ChiPhiBoiThuong` (lãi gộp trước chi phí vận hành và lương), **`LaiRong`** = `TongDoanhThu - TongChiPhi`, **`BienLoiNhuan`** = `ROUND((TongDoanhThu - TongChiPhi) * 100.0 / TongDoanhThu, 2)`, bằng `0` nếu doanh thu không dương. Vì chi phí lương và vận hành lấy từ `CHIPHIVANHANH` — nơi ghi nhận **thực chi** qua SP `sp_ChiTraLuongThang`/`sp_GhiNhanChiPhiVanHanh` — nên cột `ChiPhiLuong` trong P&L phản ánh số đã trả, không phải lương dự kiến từ `vw_BangLuongThang`; kế toán cần đối chiếu hai view để kiểm soát công nợ lương.

Kiểm chứng với dữ liệu mẫu tháng `2026-01` (trích từ `pnl2026` của catalog): `DoanhThuB2C = 101.404.220`, `DoanhThuB2B = 0`, `DoanhThuLuuKho = 25.000`, `DoanhThuThanhLy = 0`, `TongDoanhThu = 101.429.220`; `ChiPhiNhapVatTu = 11.779.000`, `ChiPhiBoiThuong = 170.000`, `ChiPhiVanHanhKhac = 16.930.000`, `ChiPhiLuong = 30.424.791`, `TongChiPhi = 59.303.791`; do đó `LaiGop = 101.429.220 - 11.779.000 - 170.000 = 89.480.220`, `LaiRong = 42.125.429` và `BienLoiNhuan = 41,53%`. Các con số khớp tuyệt đối với phép tính tay, chứng minh view vận hành đúng trên 12 tháng dữ liệu mô phỏng TP. Huế.

**Trích đoạn 6.5. Định nghĩa `vw_BaoCaoPnLThang` trong `database/03_views.sql`**

```sql
CREATE OR ALTER VIEW dbo.vw_BaoCaoPnLThang
AS
WITH DongPnL AS (
    -- 1. Doanh thu B2C thực thu (sau giảm mã khuyến mãi & đổi điểm)
    SELECT
        CONVERT(CHAR(7), dg.ThoiDiemThanhToan, 120) AS ThangNam,
        dg.TongTienThanhToan AS DoanhThuB2C,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuB2B,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
        CAST(0 AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiBoiThuong,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiVanHanhKhac,
        CAST(0 AS DECIMAL(14, 0)) AS ChiPhiLuong
    FROM dbo.vw_DonGiatSay_Nguon dg
    WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.TrangThaiDon <> N'Đã hủy'
      AND dg.MaHopDong IS NULL
      AND dg.ThoiDiemThanhToan IS NOT NULL
    UNION ALL
    -- 2. Doanh thu Bảng kê B2B đã thanh toán
    SELECT
        CONVERT(CHAR(7), bk.ThoiDiemThanhToan, 120),
        0, CAST(bk.TongTienDichVu + bk.TongPhiGiaoNhan AS DECIMAL(14, 0)), 0, 0, 0, 0, 0, 0
    FROM dbo.BANGKECONGNOB2B bk
    WHERE bk.TrangThaiThanhToan = N'Đã thanh toán'
      AND bk.ThoiDiemThanhToan IS NOT NULL
    UNION ALL
    -- 3. Doanh thu Phí lưu kho gia hạn
    SELECT
        CONVERT(CHAR(7), gh.ThoiDiemTao, 120),
        0, 0, CAST(gh.PhiLuuKho AS DECIMAL(14, 0)), 0, 0, 0, 0, 0
    FROM dbo.GIAHANLUUKHO gh
    WHERE gh.TrangThaiThanhToan = N'Đã thanh toán'
      AND gh.PhiLuuKho > 0
    UNION ALL
    -- 4. Doanh thu Bán thanh lý đồ tồn
    SELECT
        CONVERT(CHAR(7), tl.ThoiDiemBan, 120),
        0, 0, 0, CAST(tl.GiaThanhLy AS DECIMAL(14, 0)), 0, 0, 0, 0
    FROM dbo.THANHLYDOTON tl
    WHERE tl.TrangThaiKe2Hand = N'Đã bán'
      AND tl.GiaThanhLy > 0
    UNION ALL
    -- 5. Chi phí nhập vật tư đã duyệt
    SELECT
        CONVERT(CHAR(7), pn.ThoiDiemNhap, 120),
        0, 0, 0, 0, CAST(ROUND(ct.SoLuongNhap * ct.DonGiaNhap, 0) AS DECIMAL(14, 0)), 0, 0, 0
    FROM dbo.PHIEUNHAPVATTU pn
    INNER JOIN dbo.CHITIETPHIEUNHAP ct ON pn.MaPhieuNhap = ct.MaPhieuNhap
    WHERE pn.TrangThaiDuyet = N'Đã duyệt'
    UNION ALL
    -- 6. Chi phí bồi thường sự cố đã duyệt / đã bồi thường
    SELECT
        CONVERT(CHAR(7), sc.ThoiDiemGhiNhan, 120),
        0, 0, 0, 0, 0, CAST(sc.MucTienBoiThuong AS DECIMAL(14, 0)), 0, 0
    FROM dbo.SUCOBOITHUONG sc
    WHERE sc.TrangThaiXuLy IN (N'Đã duyệt', N'Đã bồi thường')
    UNION ALL
    -- 7. Chi phí vận hành khác (Mặt bằng, Điện, Nước, Bảo trì, Marketing, Khác)
    SELECT
        cp.KyKeToan,
        0, 0, 0, 0, 0, 0, CAST(cp.SoTien AS DECIMAL(14, 0)), 0
    FROM dbo.vw_ChiPhiVanHanh cp
    WHERE cp.NhomChiPhi <> N'Lương nhân viên'
    UNION ALL
    -- 8. Chi phí lương thực chi (NhomChiPhi = N'Lương nhân viên')
    SELECT
        cp.KyKeToan,
        0, 0, 0, 0, 0, 0, 0, CAST(cp.SoTien AS DECIMAL(14, 0))
    FROM dbo.vw_ChiPhiVanHanh cp
    WHERE cp.NhomChiPhi = N'Lương nhân viên'
),
TongHop AS (
    SELECT
        ThangNam,
        CAST(SUM(DoanhThuB2C) AS DECIMAL(14, 0)) AS DoanhThuB2C,
        CAST(SUM(DoanhThuB2B) AS DECIMAL(14, 0)) AS DoanhThuB2B,
        CAST(SUM(DoanhThuLuuKho) AS DECIMAL(14, 0)) AS DoanhThuLuuKho,
        CAST(SUM(DoanhThuThanhLy) AS DECIMAL(14, 0)) AS DoanhThuThanhLy,
        CAST(SUM(DoanhThuB2C + DoanhThuB2B + DoanhThuLuuKho + DoanhThuThanhLy) AS DECIMAL(14, 0)) AS TongDoanhThu,
        CAST(SUM(ChiPhiNhapVatTu) AS DECIMAL(14, 0)) AS ChiPhiNhapVatTu,
        CAST(SUM(ChiPhiBoiThuong) AS DECIMAL(14, 0)) AS ChiPhiBoiThuong,
        CAST(SUM(ChiPhiVanHanhKhac) AS DECIMAL(14, 0)) AS ChiPhiVanHanhKhac,
        CAST(SUM(ChiPhiLuong) AS DECIMAL(14, 0)) AS ChiPhiLuong,
        CAST(SUM(ChiPhiNhapVatTu + ChiPhiBoiThuong + ChiPhiVanHanhKhac + ChiPhiLuong) AS DECIMAL(14, 0)) AS TongChiPhi
    FROM DongPnL
    WHERE ThangNam IS NOT NULL
    GROUP BY ThangNam
)
SELECT
    ThangNam,
    DoanhThuB2C,
    DoanhThuB2B,
    DoanhThuLuuKho,
    DoanhThuThanhLy,
    TongDoanhThu,
    ChiPhiNhapVatTu,
    ChiPhiBoiThuong,
    ChiPhiVanHanhKhac,
    ChiPhiLuong,
    TongChiPhi,
    CAST(TongDoanhThu - ChiPhiNhapVatTu - ChiPhiBoiThuong AS DECIMAL(14, 0)) AS LaiGop,
    CAST(TongDoanhThu - TongChiPhi AS DECIMAL(14, 0)) AS LaiRong,
    CAST(
        CASE
            WHEN TongDoanhThu > 0 THEN ROUND((TongDoanhThu - TongChiPhi) * 100.0 / TongDoanhThu, 2)
            ELSE 0
        END AS DECIMAL(7, 2)
    ) AS BienLoiNhuan
FROM TongHop;
```

#### 6.2.8 Tổng Kết Bảo Mật, RLS và Hiệu Năng Của Hệ Thống View

- **Phân quyền theo vai trò:** Trong 21 view, `ChuTiem` đọc được cả 21 nhờ `GRANT ... ON SCHEMA::dbo`; `NVQuay` đọc được 18 view phục vụ quầy/kho/đồ tồn/B2B/chấm công/lương cá nhân và bị chặn tuyệt đối 3 view tài chính — `vw_ChiPhiVanHanh`, `vw_BaoCaoTaiChinhTheoNgay`, `vw_BaoCaoPnLThang`; `Shipper` chỉ đọc được 5 view phục vụ công việc giao nhận và lương/chấm công cá nhân (`vw_ChamCongCa`, `vw_BangLuongThang`, `vw_LichGiaoNhanShipper`, `vw_LuotGiaoNhanChoNhan`, `vw_LichSuGiaoNhan`). Việc `DENY SELECT` trên các bảng gốc `NHATKYTHAOTAC`, `CHIPHIVANHANH`, `LICHSUGIAONHAN`, `SODIACHIKHACHHANG`, `DAIDIENB2B` buộc `NVQuay`/`Shipper` chỉ tương tác qua view/SP được kiểm soát — nguyên tắc *No Direct Table Write/Read* cho dữ liệu nhạy cảm.
- **Row-Level Security (RLS) mềm:** Bốn view `vw_ChamCongCa`, `vw_BangLuongThang`, `vw_LichGiaoNhanShipper`, `vw_LichSuGiaoNhan` dùng `IS_ROLEMEMBER(...)` kết hợp `SESSION_CONTEXT(N'MaNhanVien')` để cô lập dòng ở mức nhân viên. Đây là RLS ở tầng view, hoạt động cùng với việc backend thiết lập `EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien` sau khi xác thực JWT, tạo lớp phòng thủ theo chiều sâu (defense-in-depth) chống IDOR.
- **Hiệu năng nhờ chỉ mục phù hợp:** Vì view không lưu dữ liệu, chi phí tính toán phụ thuộc trực tiếp vào chất lượng chỉ mục ở Chương 5. Các chỉ mục `IX_DONGIATSAY_Ca_ThanhToan`, `IX_DONGIATSAY_QuaHan`, `IX_NHATKYTHAOTAC_LienHeQuaHan`, `IX_BANGKECONGNOB2B_HopDong_TT`, `IX_GIAHANLUUKHO_Don`, `IX_LICHSUGIAONHAN_YeuCau_ThoiDiem`, `IX_CALAMVIEC_Ngay_TrangThai` được thiết kế để bám sát đúng các điều kiện `JOIN`/`WHERE` của `vw_DoiSoatCaLamViec`, `vw_DonGiatQuaHan_3Lop`, `vw_HopDongB2B_CongNo`, `vw_BangLuongThang` và `vw_LichSuGiaoNhan`. Bên cạnh đó, việc đóng gói `fn_TinhTienDonGiat_ITVF` dưới dạng Inline TVF giúp SQL Server tối ưu truy vấn tính tiền như câu SQL phẳng, không phát sinh bảng tạm khi áp dụng cho hàng nghìn đơn — yếu tố then chốt để các view báo cáo trên 29 bảng dữ liệu mẫu vẫn phản hồi nhanh trong demo.
- **Một nguồn sự thật duy nhất:** Cùng một khái niệm nghiệp vụ chỉ được định nghĩa một lần: giá sàn dòng `Kg` nằm trong `fn_TinhThanhTienDong`/ITVF; tổng thanh toán nằm trong ITVF; phí lưu kho nằm trong `fn_TinhPhiLuuKho`; mốc quá hạn nằm trong `fn_PhanLoaiMocQuaHan`; công nợ B2B nằm trong `vw_BangKeCongNoB2B`/`vw_HopDongB2B_CongNo`; lương, đối soát và P&L nằm trong 3 view tổng hợp tương ứng. Khi quy tắc nghiệp vụ thay đổi, chỉ cần sửa một đối tượng T-SQL (`CREATE OR ALTER FUNCTION/VIEW`) và toàn bộ POS, cổng khách hàng, shipper, báo cáo, SP, trigger đồng loạt cập nhật theo — đúng tinh thần *database-first* của đồ án Hệ Cơ sở dữ liệu.

---

## Chương 7: Hệ Thống 15 Triggers Bảo Vệ Toàn Vẹn Nghiệp Vụ & Audit Trail

Chương 5 đã trình bày lớp phòng thủ tĩnh gồm 42 khóa ngoại `NO ACTION`, 73 ràng buộc `CHECK`, 8 ràng buộc `UNIQUE` và 30 chỉ mục ngoài khóa chính; Chương 6 đã trình bày 7 hàm, 21 view và 59 stored procedure. Tuy nhiên, vẫn còn một nhóm bất biến nghiệp vụ mà cả khóa ngoại lẫn ràng buộc `CHECK` đều **không thể diễn đạt**: những quy tắc cần **đọc nhiều bảng cùng lúc**, cần **nhìn vào lịch sử phát sinh**, hoặc phải **tự động sinh hệ quả** (cộng/trừ tồn kho, ghi timeline giao nhận, ghi sổ nhật ký kiểm toán). Đó là địa hạt của **trigger** — và trong CSDL `EVO_Laundry`, toàn bộ 15 trigger trong `database/04_triggers.sql` đều là `AFTER` trigger (không có `INSTEAD OF`, tương ứng `is_instead_of_trigger = 0` trong catalog), đặt trực tiếp trên bảng vật lý.

Điểm mấu chốt của thiết kế này là **bất biến nghiệp vụ không nằm ở tầng ứng dụng**. Cho dù nhân viên thao tác qua giao diện React, gọi REST API, hay một người quản trị chạy trực tiếp câu lệnh `UPDATE` trong SSMS, trigger vẫn kích hoạt và ném mã lỗi `50xxx`. Nói cách khác, 15 trigger là "lớp bảo vệ cuối cùng" (last line of defense) nằm ngay trong lõi CSDL, biến những quy tắc như *"tổng bồi thường không vượt quá 10 lần tiền dịch vụ"*, *"không sửa giá snapshot của đơn cũ"*, *"không mở lại ca đã đối soát"* hay *"chỉ thanh lý đồ tồn khi đủ 3 điều kiện"* thành những sự thật được SQL Server cưỡng chế thay vì những lời khuyên trên giấy.

### 7.1 Triết Lý Thiết Kế Trigger Trong EVO Laundry

#### 7.1.1 Vì sao cần Trigger ngoài `CHECK` và khóa ngoại `FK`

Một ràng buộc `CHECK` chỉ nhìn thấy **dữ liệu của chính dòng đang ghi** trong **một bảng duy nhất**; một khóa ngoại chỉ trả lời câu hỏi "khóa cha có tồn tại không", chứ không trả lời "ý nghĩa của khóa cha có khớp với dữ liệu đang ghi không". Bảng dưới đây tóm tắt năm lớp bất biến mà EVO Laundry buộc phải đẩy xuống trigger:

| Lớp bất biến không thể làm bằng `CHECK`/`FK` | Vì sao `CHECK`/`FK` không đủ | Trigger hiện thực trong dự án |
|---|---|---|
| **Bất biến liên bảng / tổng hợp** (aggregate) | Phải cộng nhiều dòng `SUCOBOITHUONG` rồi so với kết quả hàm tính tiền đơn; hoặc so `VATTU.SoLuongTon` với tổng lượng xuất trong nhiều dòng `SUDUNGVATTU` | `trg_SuCoBoiThuong_GioiHan10Lan`, `trg_SuDungVatTu_KhauTruTonKho`, `trg_PhieuNhap_CapNhatTonKho` |
| **Bảo vệ snapshot lịch sử** | `CHECK` không biết dòng cũ trước khi `UPDATE`; không ngăn được việc sửa `DonGiaApDung` của đơn cũ hay thêm dòng vào đơn đã chốt bảng kê | `trg_ChiTietDonGiat_BaoVeGiaLichSu`, `trg_BangKeB2B_BaoVeHopDong`, `trg_ChiTietBangKeB2B_ToanVen` |
| **Bảo vệ chuyển trạng thái & bất biến hành trình** | Cần đọc trạng thái cũ (`deleted`) và trạng thái mới (`inserted`) theo yếu tố thời gian, quyền/hạn mức, hoặc theo điều kiện 3 lớp >365 ngày | `trg_CaLamViec_BaoVeTrangThai`, `trg_PhieuNhap_CapNhatTonKho`, `trg_ThanhLyDoTon_KiemTraDieuKien3Lop`, `trg_DonGiatB2B_ToanVen` |
| **Hệ quả tự động (side effect)** | Một câu `UPDATE` cần tự sinh cộng/trừ tồn kho hoặc tự ghi một dòng lịch sử con mỗi khi trạng thái đổi | `trg_PhieuNhap_CapNhatTonKho`, `trg_SuDungVatTu_KhauTruTonKho`, `trg_YeuCauGiaoNhan_Timeline` |
| **Audit trail không thể xóa/tắt** | Nhật ký thao tác phải được ghi ở tầng CSDL để không phụ thuộc code API nào gọi hay quên gọi | `trg_DonGiatSay_NhatKyThaoTac` |

Có thể hình dung sự phân công giữa ba lớp như sau: **`CHECK`/`FK`/`UNIQUE`** là "luật hình học của từng dòng và quan hệ cha–con"; **trigger** là "luật nghiệp vụ động theo tình huống, nhìn được nhiều dòng, nhiều bảng, và quá khứ"; **stored procedure** là "quy trình nghiệp vụ đóng gói" vừa gọi CSDL vừa thiết lập `SESSION_CONTEXT` để trigger nhận diện người thao tác. Chính vì vậy nhiều quy tắc trong EVO Laundry được bảo vệ **hai lớp**: SP chặn từ đầu với thông điệp thân thiện, còn trigger chặn lần nữa nếu ai đó đi vòng qua SP.

#### 7.1.2 Bốn nguyên tắc bắt buộc khi viết Trigger trong dự án

**Nguyên tắc 1 — Tập hợp (set-based), không giả định một dòng.** SQL Server kích hoạt trigger **một lần cho mỗi câu lệnh**, không phải một lần cho mỗi dòng. Hai bảng ảo `inserted` và `deleted` chứa toàn bộ các dòng bị tác động bởi câu lệnh đó. Nếu trigger viết kiểu `DECLARE @x = (SELECT ... FROM inserted)` hay so sánh một biến đơn lẻ, một câu `UPDATE` nhiều dòng (duyệt nhiều phiếu nhập cùng lúc, ghi nhiều dòng xuất vật tư, cập nhật nhiều đơn) sẽ chỉ xử lý đúng một dòng, các dòng còn lại lọt lưới. Vì vậy cả 15 trigger đều dùng `IF EXISTS(...)`, `GROUP BY`, `SUM`, bảng biến (`@TongXuat`, `@DonBiTacDong`) và phép nối trên toàn bộ `inserted`/`deleted`. Ví dụ điển hình: `trg_PhieuNhap_CapNhatTonKho` dùng CTE `LuongNhapMoiDuyet` gom `SUM(SoLuongNhap)` theo `MaVatTu` cho mọi phiếu chuyển trạng thái trong cùng câu lệnh; `trg_SuDungVatTu_KhauTruTonKho` gom tổng lượng xuất theo `MaVatTu` trước khi kiểm tra tồn.

**Nguyên tắc 2 — `SET NOCOUNT ON` ở đầu mọi trigger.** Mặc định mỗi câu lệnh `INSERT/UPDATE` trong trigger phát sinh thông điệp `(n rows affected)` trả về client, làm nhiễu kết quả trả về của stored procedure (ví dụ `sp_DuyetPhieuNhapVatTu` đang chờ `SELECT * FROM PHIEUNHAPVATTU`). Đặt `SET NOCOUNT ON` ngay sau `AS BEGIN` giúp chặn các thông điệp đếm dòng phụ, đồng thời tránh ảnh hưởng đến biến `@@ROWCOUNT` mà thủ tục gọi trigger có thể đang dựa vào.

**Nguyên tắc 3 — Đọc danh tính người thao tác từ `SESSION_CONTEXT`, không tin tham số rời.** Các trigger cần biết "ai đang làm việc này" dùng `SESSION_CONTEXT(N'MaNhanVien')`, được stored procedure thiết lập ngay đầu giao dịch bằng `EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien;`. Trigger chuyển giá trị đó về kiểu phù hợp bằng `TRY_CAST` (an toàn, trả `NULL` thay vì lỗi nếu ngữ cảnh chứa chuỗi bất thường), rồi dùng `COALESCE` để có phương án dự phòng từ chính dòng dữ liệu (`i.MaNhanVien`, `dg.MaNhanVien`). Riêng thao tác nhạy cảm "mở lại ca đã chốt", trigger đọc thêm cờ `SESSION_CONTEXT(N'AllowReopenShift')` và **kết hợp kiểm tra vai trò CSDL** (`IS_ROLEMEMBER(N'Role_ChuTiem')`, `IS_MEMBER(N'db_owner')`) để một nhân viên quầy dù tự đặt cờ cũng không mở được ca.

**Nguyên tắc 4 — Phát mã lỗi nghiệp vụ chuẩn `THROW 50xxx` và chủ động hủy giao dịch.** Trước khi `THROW`, mọi trigger đều chạy `IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;` để hủy trọn giao dịch hiện hành (kể cả các dòng đã ghi trước đó trong cùng câu lệnh/thủ tục), tránh để lại trạng thái dở dang kiểu "phiếu đã chuyển trạng thái nhưng tồn kho chưa cập nhật". Mã lỗi được chia theo nhóm chức năng (xem mục 7.5): `50010–50012` cho phiếu nhập, `50020` cho vật tư, `50030–50031` cho bồi thường, `50040–50042` cho ca làm việc, `50280–50281` cho thanh lý đồ tồn, `50305–50330` cho ưu đãi/B2B, `50970–50978` cho bất biến lịch sử và liên kết B2B. Vì `THROW` phát ra với mức độ nghiêm trọng 16, câu lệnh bị hủy và mọi dòng thay đổi của bảng gốc cũng như của các bảng phụ bị cuộn lại — đây chính là cơ chế **nguyên tử** cho các kiểm tra phức hợp.

#### 7.1.3 Một số đặc điểm kỹ thuật chung cần lưu ý

- **Toàn bộ là `AFTER` trigger.** Bảng gốc đã nhận thay đổi (trong phạm vi giao dịch) rồi trigger mới kiểm tra; nếu vi phạm, `ROLLBACK` xóa sạch thay đổi đó. Cách này cho phép đọc lại chính dòng mới qua `inserted`, đồng thời giữ nguyên ngữ nghĩa thông thường của các ràng buộc `CHECK`/`FK` (chúng được kiểm tra trước khi trigger chạy).
- **Nhiều trigger trên cùng một bảng:** `DONGIATSAY` có hai trigger `AFTER INSERT, UPDATE` (`trg_DonGiat_ToanVenNghiepVu` và `trg_DonGiatSay_NhatKyThaoTac`). SQL Server không bảo đảm thứ tự giữa các `AFTER` trigger cùng bảng nếu không đặt `sp_settriggerorder`; tuy nhiên cả hai nằm trong cùng giao dịch, nên nếu một trigger vi phạm và `ROLLBACK`, các dòng audit mà trigger kia vừa ghi cũng bị hoàn nguyên. Đây là hành vi đúng: không được ghi nhật ký cho một thao tác cuối cùng bị từ chối.
- **Trigger và stored procedure không thay thế nhau:** SP tối ưu trải nghiệm lỗi sớm (ví dụ `sp_DuyetPhieuNhapVatTu` kiểm tra `UPDLOCK, HOLDLOCK` phiếu phải ở `Chờ duyệt` trước khi `UPDATE`). Trigger bảo đảm nếu ai đó bỏ qua SP hoặc SP sai, CSDL vẫn giữ đúng luật.
- **Ranh giới rõ ràng của trigger:** Trigger chỉ chạy đúng trên các sự kiện được khai báo. Ví dụ `trg_SuDungVatTu_KhauTruTonKho` chỉ khai báo `AFTER INSERT`, nên nó không tự hoàn tồn khi một dòng `SUDUNGVATTU` bị sửa/xóa; `trg_PhieuNhap_CapNhatTonKho` chỉ khai báo `AFTER UPDATE`, nên nó giả định mọi phiếu được tạo ở trạng thái `Chờ duyệt` rồi mới chuyển sang `Đã duyệt` (đúng với `DEFAULT N'Chờ duyệt'` của bảng và với `sp_LapPhieuNhapVatTu`). Những giả định này cần được ghi nhớ khi bảo trì để không vô tình tạo đường vòng.

### 7.2 Bảng Tổng Hợp 15/15 Triggers

Bảng dưới đây liệt kê đầy đủ 15 trigger theo đúng thứ tự phân tích ở mục 7.3, đối chiếu đồng thời từ `docs/report_src/_catalog.json` (mục `triggers[]`) và `database/04_triggers.sql`. Tất cả đều có `IsInsteadOf = false` và sự kiện khớp đúng khai báo `AFTER ...` trên bảng.

| STT | Tên Trigger | Bảng gắn | Sự kiện (INSERT/UPDATE/DELETE) | Vai trò cốt lõi |
|---:|---|---|---|---|
| 1 | `trg_DichVu_BaoVeNhomLichSu` | `DICHVU` | `AFTER UPDATE` | Cấm đổi `NhomDichVu` của dịch vụ đã có dòng trong `CHITIETDONGIAT` (bảo vệ đơn vị tính lịch sử) |
| 2 | `trg_ChiTietDonGiat_BaoVeGiaLichSu` | `CHITIETDONGIAT` | `AFTER INSERT, UPDATE, DELETE` | Đóng băng `DonGiaApDung`/`MucGiaToiThieuApDung`; cấm thêm/sửa/xóa dòng của đơn đã chốt bảng kê B2B |
| 3 | `trg_DonGiat_ToanVenNghiepVu` | `DONGIATSAY` | `AFTER INSERT, UPDATE` | Buộc ghi nợ B2B phải khớp hợp đồng & khách hàng; chặn vãng lai/B2B dùng điểm, khuyến mãi lẻ |
| 4 | `trg_DonGiatSay_NhatKyThaoTac` | `DONGIATSAY` | `AFTER INSERT, UPDATE` | Tự ghi `NHATKYTHAOTAC`: tạo mới, chuyển trạng thái/hủy, xác nhận thanh toán (audit trail) |
| 5 | `trg_CaLamViec_BaoVeTrangThai` | `CALAMVIEC` | `AFTER UPDATE` | Khóa ca đã đối soát; chặn mở lại ca đã chốt nếu thiếu cờ + vai trò Chủ tiệm; cấm sửa tiền ca đã đối soát |
| 6 | `trg_YeuCauGiaoNhan_Timeline` | `YEUCAUGIAONHAN` | `AFTER INSERT, UPDATE` | Tự ghi `LICHSUGIAONHAN` mỗi khi tạo lượt hoặc chuyển `TrangThaiGiaoNhan` |
| 7 | `trg_HopDongB2B_BaoVeKhachHang` | `HOPDONGB2B` | `AFTER INSERT, UPDATE` | Hợp đồng B2B chỉ ký với khách `Doanh nghiệp B2B`; cấm đổi khách gây lệch đơn đã phát sinh |
| 8 | `trg_DonGiatB2B_ToanVen` | `DONGIATB2B` | `AFTER INSERT, UPDATE, DELETE` | Đơn–hợp đồng cùng khách; đơn B2B không áp KM lẻ/điểm; phải gắn HĐ trước khi lập chi tiết; cấm gỡ HĐ khi đã có chi tiết/nợ |
| 9 | `trg_BangKeB2B_BaoVeHopDong` | `BANGKECONGNOB2B` | `AFTER UPDATE` | Cấm đổi hợp đồng của bảng kê đã chứa đơn; cấm hoàn tác/đổi tiền của bảng kê đã thanh toán |
| 10 | `trg_ChiTietBangKeB2B_ToanVen` | `CHITIETBANGKEB2B` | `AFTER INSERT, UPDATE, DELETE` | Đơn trong bảng kê phải cùng hợp đồng với bảng kê; bảng kê chi tiết là bất biến (cấm sửa/xóa) |
| 11 | `trg_ChiTietPhieuNhap_BaoVePhieuDaXuLy` | `CHITIETPHIEUNHAP` | `AFTER INSERT, UPDATE, DELETE` | Cấm thêm/sửa/xóa chi tiết của phiếu nhập đã duyệt hoặc đã hủy |
| 12 | `trg_PhieuNhap_CapNhatTonKho` | `PHIEUNHAPVATTU` | `AFTER UPDATE` | Khi duyệt phiếu phải có chi tiết; tự cộng tồn kho; cấm hủy/hoàn tác phiếu đã duyệt |
| 13 | `trg_SuDungVatTu_KhauTruTonKho` | `SUDUNGVATTU` | `AFTER INSERT` | Kiểm tra đủ tồn (khóa `UPDLOCK, HOLDLOCK`) rồi tự trừ tồn kho vật tư theo từng `MaVatTu` |
| 14 | `trg_SuCoBoiThuong_GioiHan10Lan` | `SUCOBOITHUONG` | `AFTER INSERT, UPDATE` | Chặn lập/duyệt bồi thường khi đơn chưa cân đủ hoặc khi tổng bồi thường tích lũy vượt 10× tổng tiền dịch vụ |
| 15 | `trg_ThanhLyDoTon_KiemTraDieuKien3Lop` | `THANHLYDOTON` | `AFTER INSERT` | Chỉ Chủ tiệm; chỉ thanh lý khi đơn >365 ngày, đã hết gia hạn và có ≥3 ngày liên hệ (hoặc khách xác nhận bỏ đồ) |

Phân bố theo sự kiện cho thấy trigger được gắn đúng vào thời điểm dữ liệu có thể bị thay đổi theo từng loại bất biến:

| Nhóm sự kiện | Số lượng | Danh sách trigger |
|---|---:|---|
| Chỉ `UPDATE` | 4 | `trg_DichVu_BaoVeNhomLichSu`, `trg_CaLamViec_BaoVeTrangThai`, `trg_PhieuNhap_CapNhatTonKho`, `trg_BangKeB2B_BaoVeHopDong` |
| Chỉ `INSERT` | 2 | `trg_SuDungVatTu_KhauTruTonKho`, `trg_ThanhLyDoTon_KiemTraDieuKien3Lop` |
| `INSERT, UPDATE` | 5 | `trg_DonGiat_ToanVenNghiepVu`, `trg_DonGiatSay_NhatKyThaoTac`, `trg_YeuCauGiaoNhan_Timeline`, `trg_HopDongB2B_BaoVeKhachHang`, `trg_SuCoBoiThuong_GioiHan10Lan` |
| `INSERT, UPDATE, DELETE` | 4 | `trg_ChiTietDonGiat_BaoVeGiaLichSu`, `trg_DonGiatB2B_ToanVen`, `trg_ChiTietBangKeB2B_ToanVen`, `trg_ChiTietPhieuNhap_BaoVePhieuDaXuLy` |
| **Tổng** | **15** | Toàn bộ `04_triggers.sql` |

Hai trigger `trg_DonGiatSay_NhatKyThaoTac` và `trg_YeuCauGiaoNhan_Timeline` **chỉ ghi dữ liệu phái sinh** (audit/timeline) mà không ném lỗi `50xxx`; 13 trigger còn lại đóng vai trò **gác cổng bất biến** và ném tổng cộng **22 mã lỗi** khác nhau (chi tiết tại mục 7.5).

### 7.3 Phân Tích Chuyên Sâu Từng Trigger (Đủ 15/15)

Mỗi trigger dưới đây được trình bày theo một khung thống nhất: **(a)** sự kiện & bảng tác động, **(b)** điều kiện kích hoạt, **(c)** luồng logic từng bước trên `inserted`/`deleted`, **(d)** mã lỗi `50xxx` và thông điệp, **(e)** tình huống thực tế mà trigger ngăn chặn. Trích dẫn mã nguồn đầy đủ của bốn trigger tiêu biểu nằm ở mục 7.4.

#### 7.3.1 Nhóm Bảo Vệ Đơn Giặt, Bảng Giá & Nhật Ký Thao Tác (4 Triggers)

Bốn trigger này bảo vệ hai tài sản dễ bị tổn thương nhất của hệ thống: **giá lịch sử** (một khi đơn đã in ra thì con số không được xê dịch) và **dấu vết thao tác** (ai làm gì, khi nào, trạng thái từ đâu sang đâu).

##### 7.3.1.1 `trg_DichVu_BaoVeNhomLichSu` — Bảo vệ nhóm dịch vụ của danh mục đã có lịch sử

| Thuộc tính | Giá trị |
|---|---|
| Bảng gắn | `DICHVU` |
| Sự kiện | `AFTER UPDATE` |
| Vị trí | `04_triggers.sql`, dòng 439–457 |
| Mã lỗi phát ra | `50977` |

**Sự kiện & bảng tác động.** Trigger chạy mỗi khi có câu lệnh `UPDATE` trên bảng danh mục `DICHVU`. Nó so sánh dòng cũ trong `deleted` và dòng mới trong `inserted` theo khóa chính `MaDichVu`, sau đó đối chiếu chéo sang bảng chi tiết đơn `CHITIETDONGIAT`.

**Điều kiện kích hoạt.** Chỉ ném lỗi khi đồng thời thỏa hai vế trong `EXISTS`:
1. `moi.NhomDichVu <> cu.NhomDichVu` — câu lệnh thực sự đổi nhóm dịch vụ của ít nhất một dịch vụ; và
2. `EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT ct WHERE ct.MaDichVu = moi.MaDichVu)` — dịch vụ đó đã từng xuất hiện trong ít nhất một dòng đơn giặt.

**Luồng logic trên `inserted`/`deleted`.** Trigger nối `inserted` với `deleted` bằng `MaDichVu`, lọc các dòng có `NhomDichVu` khác nhau, rồi tra `CHITIETDONGIAT`. Nếu bất kỳ dòng nào thỏa cả hai, nó hủy giao dịch và `THROW 50977`. Nếu `NhomDichVu` giữ nguyên (ví dụ chỉ sửa `TenDichVu` hay `DonGiaNiemYet`), trigger không làm gì. Nếu đổi nhóm cho một dịch vụ **chưa từng** có trong đơn nào, trigger cũng cho phép — danh mục mới được sắp xếp lại thoải mái trước khi phát sinh giao dịch đầu tiên.

**Mã lỗi & thông điệp.** `50977`: `N'Không được đổi nhóm hoặc đơn vị tính của dịch vụ đã có đơn lịch sử.'`

**Tình huống thực tế ngăn chặn.** Đơn vị tính của dịch vụ không nằm trực tiếp trong `DICHVU` mà kế thừa qua khóa ngoại `DICHVU.NhomDichVu → NHOMDICHVU.DonViTinh`. Vì vậy, đổi `NhomDichVu` của một dịch vụ `Kg` sang nhóm `Chiếc` sẽ làm đổi đơn vị tính suy diễn cho toàn bộ đơn cũ: các dòng đã lưu `SoLuong = 3.5` (kg) đột nhiên bị đọc như "3.5 chiếc", làm sai cách tính thành tiền qua `fn_TinhTienDonGiat_ITVF` và làm hỏng các báo cáo đối soát. Trigger chặn thao tác đó ở gốc, buộc nghiệp vụ phải tạo dịch vụ mới thay vì sửa lịch sử. Lưu ý ngôn từ thông điệp có nhắc "hoặc đơn vị tính" dù điều kiện mã kiểm tra `NhomDichVu`; đơn vị tính được bảo vệ gián tiếp qua chính nhóm này.

##### 7.3.1.2 `trg_ChiTietDonGiat_BaoVeGiaLichSu` — Đóng băng đơn giá snapshot và dòng của đơn đã chốt bảng kê B2B

| Thuộc tính | Giá trị |
|---|---|
| Bảng gắn | `CHITIETDONGIAT` |
| Sự kiện | `AFTER INSERT, UPDATE, DELETE` |
| Vị trí | `04_triggers.sql`, dòng 336–387 |
| Mã lỗi phát ra | `50978`, `50970` |

**Sự kiện & bảng tác động.** Đây là trigger ba sự kiện trên bảng dòng đơn giặt. Nó hiện thực hai tầng bảo vệ: (i) **snapshot giá** tại thời điểm lập đơn (`DonGiaApDung`, `MucGiaToiThieuApDung` chỉ đọc, không sửa), và (ii) **tính bất biến của dòng đơn** sau khi đơn đã được đưa vào bảng kê công nợ B2B (`CHITIETBANGKEB2B`).

**Điều kiện kích hoạt (ba khối kiểm tra độc lập).**
- *Khối chèn mới vào đơn đã chốt:* lấy `inserted moi` nối `CHITIETBANGKEB2B bk` theo `MaDonGiat`; nếu **không tồn tại** dòng tương ứng trong `deleted` cùng `(MaDonGiat, MaDichVu)` thì đây là dòng mới thêm vào đơn đã chốt → lỗi `50978`.
- *Khối sửa snapshot giá:* khi cả `deleted` và `inserted` đều có dữ liệu, nếu bất kỳ cặp dòng nào đổi `DonGiaApDung` hoặc `MucGiaToiThieuApDung` → lỗi `50970`.
- *Khối sửa/xóa dòng của đơn B2B:* lấy `deleted cu` nối `CHITIETBANGKEB2B bk` theo `MaDonGiat`, rồi `LEFT JOIN inserted` theo `(MaDonGiat, MaDichVu)`; nếu không còn dòng mới (`moi.MaDonGiat IS NULL`, tức đã xóa) hoặc `SoLuong` bị đổi → lỗi `50978`.

**Luồng logic trên `inserted`/`deleted`.** Với `INSERT` thuần, chỉ `inserted` có dữ liệu: hai khối đầu và cuối tự bỏ qua, khối một kiểm tra xem đơn đích có nằm trong bảng kê B2B hay không. Với `DELETE` thuần, chỉ `deleted` có dữ liệu: khối một và khối hai bỏ qua, khối ba chặn nếu đơn thuộc bảng kê. Với `UPDATE`, cả hai bảng đều có dữ liệu: khối một không coi đây là dòng mới (đã có `deleted` cùng khóa), khối hai khóa cứng giá snapshot, khối ba khóa cứng số lượng của dòng thuộc đơn B2B. Mọi thao tác trên dòng đơn B2B kể cả đổi khóa `MaDichVu` cũng bị bắt vì dòng cũ sẽ không tìm thấy bản ghi mới tương ứng.

**Mã lỗi & thông điệp.**
- `50978`: `N'Không được thêm chi tiết vào đơn đã chốt bảng kê B2B.'` (khi chèn mới)
- `50978`: `N'Không được thay đổi chi tiết đơn đã chốt bảng kê B2B.'` (khi sửa/xóa)
- `50970`: `N'Không được sửa đơn giá hoặc giá sàn lịch sử của dòng đơn giặt.'`

**Tình huống thực tế ngăn chặn.** Chủ tiệm điều chỉnh bảng giá niêm yết `DICHVU.DonGiaNiemYet` từ 25.000đ lên 30.000đ. Nếu không có trigger, một câu `UPDATE CHITIETDONGIAT SET DonGiaApDung = ...` (hoặc thao tác "tính lại đơn") có thể vô tình viết đè giá mới lên các đơn đã lập tháng trước, phá vỡ nguyên tắc *snapshot giá lịch sử* và làm lệch doanh thu đã đối soát. Tương tự, khi bảng kê B2B đã chốt, việc thêm một dòng `CHITIETDONGIAT` mới vào đơn cũ sẽ làm tổng tiền đơn khác với con số đã gửi đối tác; trigger chặn cả hai hành vi. Điểm đáng chú ý về phạm vi: ngoài đơn B2B, trigger không cấm sửa `SoLuong` (vì nghiệp vụ cân lại khối lượng sau giặt hợp lệ), nhưng giá và giá sàn thì bất biến trên **mọi** đơn.

##### 7.3.1.3 `trg_DonGiat_ToanVenNghiepVu` — Bảo vệ quan hệ B2B, điểm tích lũy và khuyến mãi trên đơn

| Thuộc tính | Giá trị |
|---|---|
| Bảng gắn | `DONGIATSAY` |
| Sự kiện | `AFTER INSERT, UPDATE` |
| Vị trí | `04_triggers.sql`, dòng 390–436 |
| Mã lỗi phát ra | `50971`, `50305`, `50306` |

**Sự kiện & bảng tác động.** Trigger chạy sau mỗi lần tạo hoặc cập nhật đơn giặt, kiểm tra ba nhóm quy tắc liên bảng giữa `DONGIATSAY`, `DONGIATB2B`, `HOPDONGB2B` và `KHACHHANG`.

**Điều kiện kích hoạt & luồng logic.** Trigger thực hiện tuần tự ba `IF EXISTS`, mỗi khối đều `ROLLBACK` + `THROW` ngay khi vi phạm:
1. **Ghi nợ B2B phải có hợp đồng đúng khách hàng (`50971`).** Nối `inserted moi` → `LEFT JOIN DONGIATB2B b2b` → `LEFT JOIN HOPDONGB2B hd`. Vi phạm khi:
   - `moi.TrangThaiThanhToan = N'Ghi nợ B2B'` nhưng không có dòng `DONGIATB2B` (`b2b.MaDonGiat IS NULL`), hoặc
   - đơn có dòng `DONGIATB2B` nhưng `hd.MaKhachHang <> moi.MaKhachHang` (hợp đồng thuộc khách hàng khác).
2. **Chỉ khách cá nhân có số điện thoại mới được dùng điểm (`50305`).** Với mọi đơn có `DiemSuDung > 0`, khách hàng liên kết phải có `SoDienThoai IS NOT NULL` **và** `LoaiKhachHang = N'Cá nhân'`; nếu khách vãng lai (`SoDienThoai` NULL) hoặc khách doanh nghiệp B2B dùng điểm → chặn.
3. **Đơn B2B không cộng dồn khuyến mãi lẻ/điểm (`50306`).** Nếu đơn có dòng `DONGIATB2B` mà `MaKhuyenMai IS NOT NULL` hoặc `SoTienGiam > 0` hoặc `DiemSuDung > 0` → chặn, vì đơn doanh nghiệp hưởng chiết khấu theo hợp đồng (`TyLeChietKhau`) chứ không hưởng ưu đãi bán lẻ.

**Mã lỗi & thông điệp.**
- `50971`: `N'Khách hàng hoặc trạng thái ghi nợ không khớp hợp đồng B2B.'`
- `50305`: `N'Chỉ khách hàng cá nhân có số điện thoại mới được sử dụng điểm tích lũy.'`
- `50306`: `N'Đơn doanh nghiệp B2B áp dụng chiết khấu theo hợp đồng, không cộng dồn mã giảm giá lẻ hoặc điểm tích lũy.'`

**Tình huống thực tế ngăn chặn.** Một đơn của khách lẻ bị thu ngân đánh dấu `Ghi nợ B2B` để "cho khất tiền" — trái quy tắc khách lẻ tuyệt đối không ghi nợ — sẽ bị `50971` chặn ngay vì không có `DONGIATB2B`. Một đơn của doanh nghiệp A nhưng lại gắn `DONGIATB2B` trỏ tới hợp đồng của doanh nghiệp B cũng bị chặn, ngăn công nợ bị treo nhầm chủ. Tương tự, khách vãng lai (không có SĐT) không thể được "cộng/trừ điểm" dù nhân viên cố tình nhập `DiemSuDung`; và một đơn B2B không thể vừa nhận chiết khấu hợp đồng vừa áp mã giảm giá bán lẻ — chống thất thoát doanh thu kép.

##### 7.3.1.4 `trg_DonGiatSay_NhatKyThaoTac` — Audit trail tự động cho vòng đời đơn giặt

| Thuộc tính | Giá trị |
|---|---|
| Bảng gắn | `DONGIATSAY` |
| Sự kiện | `AFTER INSERT, UPDATE` |
| Vị trí | `04_triggers.sql`, dòng 177–227 |
| Mã lỗi phát ra | Không ném lỗi `50xxx` (trigger ghi nhật ký) |

**Sự kiện & bảng tác động.** Trigger ghi vào sổ nhật ký kiểm toán `NHATKYTHAOTAC` mỗi khi đơn giặt được tạo mới, đổi trạng thái đơn, hoặc chuyển sang trạng thái thanh toán `Đã thanh toán`. Đây là trigger duy nhất trong nhóm thực hiện thuần **ghi phụ trợ** (side-effect), không từ chối giao dịch.

**Điều kiện kích hoạt & luồng logic.**
- Đầu tiên, trigger đọc danh tính người thao tác từ ngữ cảnh phiên: `@MaNVContext = TRY_CAST(SESSION_CONTEXT(N'MaNhanVien') AS VARCHAR(20))`.
- **Nhánh `INSERT`:** nếu `NOT EXISTS (SELECT 1 FROM deleted)` thì đây là lệnh chèn mới. Trigger ghi một dòng `HanhDong = N'Tạo đơn giặt sấy'`, `DoiTuongTacDong = N'DONGIATSAY:' + MaDonGiat`, `ChiTietThayDoi = N'Tạo mới đơn giặt trạng thái [<TrangThaiDon>], khách hàng: <MaKhachHang>'`, `MaNhanVien = COALESCE(@MaNVContext, i.MaNhanVien)`, rồi `RETURN` ngay (không chạy hai nhánh dưới).
- **Nhánh đổi trạng thái đơn:** nối `inserted`–`deleted` theo `MaDonGiat`, lọc `i.TrangThaiDon <> d.TrangThaiDon`. Nếu trạng thái mới là `N'Đã hủy'` thì `HanhDong = N'Hủy đơn giặt sấy'`, ngược lại là `N'Chuyển trạng thái đơn'`; phần chi tiết ghi `[Trạng thái cũ] -> [Trạng thái mới]`.
- **Nhánh xác nhận thanh toán:** lọc điều kiện `d.TrangThaiThanhToan <> N'Đã thanh toán' AND i.TrangThaiThanhToan = N'Đã thanh toán'`. Dòng nhật ký mang `HanhDong = N'Thanh toán đơn giặt'`, ghi phương thức thanh toán, ca làm việc, số điểm đã đổi và tổng tiền thu do `dbo.fn_TinhTongThanhToan(i.MaDonGiat)` tính (định dạng `FORMAT(..., 'N0')`).
- Cả ba câu `INSERT` đều chọn từ `inserted` theo tập hợp, nên một câu lệnh cập nhật nhiều đơn sẽ sinh đủ số dòng nhật ký tương ứng. Nếu một câu `UPDATE` đồng thời đổi trạng thái đơn **và** chuyển trạng thái thanh toán, hai nhánh dưới sẽ ghi **hai dòng nhật ký** cho cùng một đơn — phản ánh đúng hai sự kiện nghiệp vụ khác nhau.

**Mã lỗi & thông điệp.** Không phát sinh mã lỗi; ngoại lệ duy nhất có thể xảy ra là lỗi khóa ngoại `FK_NKTT_NHANVIEN` nếu `MaNhanVien` không tồn tại (không xảy ra với dữ liệu hợp lệ).

**Tình huống thực tế ngăn chặn / giá trị mang lại.** Khi khách hàng khiếu nại "đơn của tôi đã thanh toán rồi mà sao vẫn báo chưa thanh toán", sổ `NHATKYTHAOTAC` cho phép truy vết chính xác thời điểm, nhân viên và ca làm việc đã xác nhận thanh toán, kèm tổng tiền tại thời điểm đó. Nhánh `INSERT` cũng ghi nhận người tạo đơn kể cả khi gọi SQL trực tiếp không qua API (khi đó lấy `i.MaNhanVien`). Lưu ý một hệ quả có chủ đích: nếu đơn được tạo mới ngay ở trạng thái `Đã thanh toán`, nhánh `INSERT` ghi "Tạo đơn" rồi `RETURN`, nên không sinh thêm dòng "Thanh toán" — vì thanh toán gắn với chuyển trạng thái của một đơn đã tồn tại. Và vì là `AFTER` trigger cùng giao dịch với `trg_DonGiat_ToanVenNghiepVu`, nếu thao tác đơn vi phạm quy tắc B2B (bị rollback), các dòng nhật ký vừa ghi cũng bị hủy theo — nhật ký không bao giờ ghi nhận một thao tác thất bại.

#### 7.3.2 Nhóm Bảo Vệ Ca Làm Việc, Giao Nhận & Đối Tác B2B (6 Triggers)

Nhóm này gồm sáu trigger, được chia thành hai tiểu mục: (7.3.2.1) hai trigger bảo vệ **vòng đời ca làm việc và hành trình giao nhận**; (7.3.2.2) bốn trigger bảo vệ **toàn vẹn hợp đồng – đơn – bảng kê công nợ B2B**.

##### 7.3.2.1 Ca làm việc & Hành trình giao nhận (2 Triggers)

###### 7.3.2.1.1 `trg_CaLamViec_BaoVeTrangThai` — Khóa sổ ca, bảo vệ tiền két và cổng mở lại ca có kiểm soát

| Thuộc tính | Giá trị |
|---|---|
| Bảng gắn | `CALAMVIEC` |
| Sự kiện | `AFTER UPDATE` |
| Vị trí | `04_triggers.sql`, dòng 230–280 |
| Mã lỗi phát ra | `50040`, `50041`, `50042` |

**Sự kiện & bảng tác động.** Trigger chạy mỗi khi `CALAMVIEC` bị cập nhật (mở ca, nhập tiền thực nhận, chốt ca, đối soát, mở lại...). Nó bảo vệ ba bất biến: ca đã đối soát không được đổi trạng thái; ca đã chốt chỉ được mở lại bởi Chủ tiệm theo cơ chế kiểm soát; tiền của ca đã đối soát không được chỉnh sửa.

**Điều kiện kích hoạt & luồng logic.** Trigger đọc thêm cờ `@AllowReopen = TRY_CAST(SESSION_CONTEXT(N'AllowReopenShift') AS INT)` rồi kiểm tra tuần tự:
1. **Khóa ca đã đối soát (`50040`):** nếu `d.TrangThaiChotCa = N'Đã đối soát'` và `i.TrangThaiChotCa <> N'Đã đối soát'` → chặn mọi nỗ lực mở lại/hạ cấp trạng thái sau khi đã đối soát.
2. **Cổng mở lại ca đã chốt (`50041`):** khi `d.TrangThaiChotCa = N'Đã chốt ca'` và `i.TrangThaiChotCa = N'Đang mở'`, chỉ cho phép nếu **đồng thời**:
   - `ISNULL(@AllowReopen, 0) = 1` (cờ phiên đang bật, do `sp_MoLaiCaChuTiem` bật ngay trước giao dịch và tắt lại sau khi xong/catch); **và**
   - `ISNULL(IS_ROLEMEMBER(N'Role_ChuTiem'), 0) = 1 OR ISNULL(IS_MEMBER(N'db_owner'), 0) = 1` (phiên thuộc vai trò Chủ tiệm hoặc chủ CSDL).
   Nếu thiếu bất kỳ điều kiện nào → `THROW 50041`.
3. **Đóng băng số tiền của ca đã đối soát (`50042`):** nếu dòng cũ `TrangThaiChotCa = N'Đã đối soát'` mà `SoTienTheoSo` hoặc `SoTienThucNhan` bị thay đổi → chặn. Biểu thức dùng `ISNULL(d.SoTienThucNhan, -1) <> ISNULL(i.SoTienThucNhan, -1)` với giá trị canh `-1` để phát hiện cả trường hợp chuyển `NULL` ↔ có số (vì `NULL <> NULL` cho `UNKNOWN`, `ISNULL` đưa về so sánh xác định).

**Mã lỗi & thông điệp.**
- `50040`: `N'Không thể thay đổi trạng thái ca làm việc đã đối soát.'`
- `50041`: `N'Không thể mở lại ca đã chốt trực tiếp. Vui lòng sử dụng chức năng Mở lại ca của Chủ tiệm.'`
- `50042`: `N'Không thể chỉnh sửa số tiền của ca làm việc đã đối soát.'`

**Tình huống thực tế ngăn chặn.** Sau khi Chủ tiệm đã "chốt sổ" và xác nhận đối soát doanh thu ca Sáng, nhân viên quầy không thể tự sửa `TrangThaiChotCa` về `Đang mở` để thu thêm tiền hoặc nhập lại `SoTienThucNhan` nhằm che thiếu hụt két — cả hai hành vi đều bị chặn. Cơ chế hai khóa (cờ phiên + vai trò) chống cả kịch bản nhân viên gọi `sp_set_session_context` tự bật `AllowReopenShift` rồi `UPDATE` trực tiếp: `IS_ROLEMEMBER('Role_ChuTiem')` vẫn trả 1 chỉ với phiên Chủ tiệm. Một chi tiết tinh tế: thông điệp gợi ý dùng chức năng của Chủ tiệm, và đúng là `sp_MoLaiCaChuTiem` bật `AllowReopenShift = 1`, kiểm tra không còn ca nào đang mở, rồi mới `UPDATE` về `Đang mở`; trigger là chốt chặn cuối để không ai đi đường tắt. Phạm vi chính xác: với trạng thái `Đã chốt ca` (chưa đối soát), số tiền vẫn có thể được sửa khi chưa mở lại; nhưng mọi thay đổi trạng thái/tiền của ca `Đã đối soát` thì bị khóa vĩnh viễn.

###### 7.3.2.1.2 `trg_YeuCauGiaoNhan_Timeline` — Tự động ghi lịch sử giao nhận 2 chiều

| Thuộc tính | Giá trị |
|---|---|
| Bảng gắn | `YEUCAUGIAONHAN` |
| Sự kiện | `AFTER INSERT, UPDATE` |
| Vị trí | `04_triggers.sql`, dòng 620–640 |
| Mã lỗi phát ra | Không ném lỗi `50xxx` (trigger ghi lịch sử) |

**Sự kiện & bảng tác động.** Trigger ghi vào append-only log `LICHSUGIAONHAN` mỗi khi một yêu cầu giao nhận (lượt lấy đồ hoặc giao trả tận nơi) được tạo mới, hoặc khi trạng thái giao nhận của nó thay đổi.

**Điều kiện kích hoạt & luồng logic.**
- Truy vấn chính lấy `inserted i`, `LEFT JOIN deleted d` theo `MaYeuCauGiaoNhan`, `JOIN DONGIATSAY dg` theo `MaDonGiat`, `LEFT JOIN NHANVIEN actor` với `actor.MaNhanVien = TRY_CONVERT(VARCHAR(20), SESSION_CONTEXT(N'MaNhanVien'))`.
- Mệnh đề `WHERE d.MaYeuCauGiaoNhan IS NULL OR d.TrangThaiGiaoNhan <> i.TrangThaiGiaoNhan` lọc đúng hai loại sự kiện: dòng mới được chèn (`d` NULL) hoặc trạng thái thực sự đổi. Một `UPDATE` chỉ sửa ghi chú/giờ hẹn mà không đổi trạng thái sẽ không sinh dòng lịch sử trùng lặp.
- Các cột được ghi:
  - `TrangThaiTruoc` = `d.TrangThaiGiaoNhan` (NULL khi mới tạo), `TrangThaiSau` = `i.TrangThaiGiaoNhan`;
  - `LyDo` = `i.LyDoThatBai`; `ThoiGianHenLaiDeXuat` = `i.ThoiGianHenLaiDeXuat`;
  - `GhiChu` = nếu `GhiChuBanGiao` thay đổi giữa cũ/mới (`ISNULL(...) <> ISNULL(...)`) thì lấy `i.GhiChuBanGiao`, ngược lại lấy `i.GhiChu` — ưu tiên ghi chú bàn giao khi đó là thông tin thay đổi;
  - `MaNhanVienThucHien` = `COALESCE(actor.MaNhanVien, i.MaNhanVien, dg.MaNhanVien)`: ưu tiên nhân viên trong `SESSION_CONTEXT` (shipper đang thực hiện), nếu không có thì shipper được phân công trên yêu cầu, cuối cùng là nhân viên lập đơn;
  - `ThoiDiemCapNhat` = `i.ThoiDiemCapNhat` (thời điểm nghiệp vụ do ứng dụng/đơn ghi, không phải `SYSDATETIME()` của trigger), giữ đúng trình tự thời gian của hành trình.

**Mã lỗi & thông điệp.** Không có mã lỗi nghiệp vụ; hai khóa ngoại `FK__LICHSUGIA__MaYeu__22401542` (trỏ `YEUCAUGIAONHAN`) và `FK__LICHSUGIA__MaNha__2334397B` (trỏ `NHANVIEN`) bảo đảm dữ liệu lịch sử luôn trỏ tới yêu cầu và nhân viên hợp lệ.

**Tình huống thực tế ngăn chặn / giá trị mang lại.** Khi xảy ra tranh chấp "shipper đến muộn" hay "khách hẹn lại 2 lần", bảng `LICHSUGIAONHAN` cho phép dựng lại toàn bộ vòng đời của lượt giao nhận mà không phụ thuộc vào việc ứng dụng có ghi log hay không: trạng thái đầu tiên (`Chờ lấy đồ`, `TrangThaiTruoc = NULL`), từng lần đổi trạng thái kèm lý do thất bại (`Không gặp khách`, `Khách hẹn lại`...), giờ hẹn lại đề xuất và người thực hiện. Việc ghi vào bảng lịch sử bằng chính trigger khiến quy tắc *"mọi chuyển trạng thái giao nhận đều phải để lại vết"* không thể bị bỏ sót bởi một API quên log. Đây cũng là dữ liệu đầu vào để đối soát COD và đánh giá hiệu suất shipper ở các view.

##### 7.3.2.2 Đối Tác B2B & Công Nợ (4 Triggers)

Bốn trigger dưới đây tạo thành một "khóa liên động" bảo vệ chuỗi `HOPDONGB2B → DONGIATB2B → BANGKECONGNOB2B → CHITIETBANGKEB2B`: hợp đồng chỉ ký với doanh nghiệp B2B; đơn phải cùng khách hàng với hợp đồng; bảng kê chỉ chứa đơn thuộc hợp đồng; và liên kết đã chốt vào bảng kê là bất biến. Đây chính là các bất biến BCNF không thể diễn đạt bằng `FK` đơn thuần.

###### 7.3.2.2.1 `trg_HopDongB2B_BaoVeKhachHang` — Hợp đồng B2B phải ký đúng chủ thể doanh nghiệp

| Thuộc tính | Giá trị |
|---|---|
| Bảng gắn | `HOPDONGB2B` |
| Sự kiện | `AFTER INSERT, UPDATE` |
| Vị trí | `04_triggers.sql`, dòng 548–578 |
| Mã lỗi phát ra | `50330`, `50971` |

**Sự kiện & bảng tác động.** Trigger kiểm tra mỗi lần tạo hoặc cập nhật hợp đồng B2B (`HOPDONGB2B`), đối chiếu với phân loại khách hàng (`KHACHHANG`) và các đơn đã gắn hợp đồng (`DONGIATB2B` → `DONGIATSAY`).

**Điều kiện kích hoạt & luồng logic.**
1. **Điều kiện phân loại (`50330`):** với mọi dòng trong `inserted`, join `KHACHHANG` theo `MaKhachHang`; nếu `kh.LoaiKhachHang <> N'Doanh nghiệp B2B'` → chặn. Khách lẻ (`Cá nhân`) không thể trở thành chủ thể hợp đồng B2B.
2. **Chống lệch chủ hợp đồng khi đã phát sinh đơn (`50971`):** join `inserted moi → DONGIATB2B don → DONGIATSAY dg` theo `MaHopDong` / `MaDonGiat`; nếu có bất kỳ đơn nào của hợp đồng mà `dg.MaKhachHang <> moi.MaKhachHang` → chặn. Vì `inserted` khi `INSERT` là hợp đồng mới chưa thể có `DONGIATB2B` (FK chặn điều này), nhánh này thực chất bảo vệ thao tác `UPDATE` đổi `MaKhachHang` của hợp đồng đã có đơn.

**Mã lỗi & thông điệp.**
- `50330`: `N'Hợp đồng B2B chỉ được ký với khách hàng có phân loại Doanh nghiệp B2B.'`
- `50971`: `N'Không được đổi khách hàng chủ hợp đồng làm lệch đơn giặt B2B đã phát sinh.'`

**Tình huống thực tế ngăn chặn.** Khách hàng cá nhân (hộ gia đình) muốn "mượn" hợp đồng doanh nghiệp để được ghi nợ — nhân viên không thể tạo hợp đồng B2B trên hồ sơ khách lẻ. Ngược lại, khi doanh nghiệp A yêu cầu chuyển hợp đồng sang doanh nghiệp B sau khi đã có nhiều đơn ghi nợ, thao tác sửa `HOPDONGB2B.MaKhachHang` sẽ bị chặn vì các đơn cũ vẫn thuộc khách A; nghiệp vụ đúng là thanh lý hợp đồng A và ký hợp đồng mới cho B. Ranh giới cần biết: trigger chỉ bảo vệ chiều từ hợp đồng; nếu ai đó sửa trực tiếp `KHACHHANG.LoaiKhachHang` từ `Doanh nghiệp B2B` sang `Cá nhân` sau khi đã có hợp đồng, trigger này không kích hoạt — vì vậy tầng API/SP (và phân quyền) phải kiểm soát thay đổi phân loại khách hàng.

###### 7.3.2.2.2 `trg_DonGiatB2B_ToanVen` — Bốn lá chắn trên bảng liên kết đơn – hợp đồng B2B

| Thuộc tính | Giá trị |
|---|---|
| Bảng gắn | `DONGIATB2B` |
| Sự kiện | `AFTER INSERT, UPDATE, DELETE` |
| Vị trí | `04_triggers.sql`, dòng 460–517 |
| Mã lỗi phát ra | `50971`, `50306`, `50972` |

**Sự kiện & bảng tác động.** `DONGIATB2B` là bảng liên kết (mỗi đơn tối đa một hợp đồng). Trigger chạy cho cả ba sự kiện và kiểm tra bốn quy tắc, gồm cả chiều xóa/gỡ liên kết.

**Điều kiện kích hoạt & luồng logic.**
1. **Cùng khách hàng (`50971`):** `inserted moi → DONGIATSAY dg → HOPDONGB2B hd`; nếu `dg.MaKhachHang <> hd.MaKhachHang` → chặn việc gắn đơn của khách A vào hợp đồng của khách B. Khi `DELETE`, `inserted` rỗng nên bước này bỏ qua.
2. **Đơn B2B không áp khuyến mãi lẻ / điểm (`50306`):** từng dòng trong `inserted`, nối `DONGIATSAY dg`; nếu `dg.MaKhuyenMai IS NOT NULL OR dg.SoTienGiam > 0 OR dg.DiemSuDung > 0` → chặn. Đây là kiểm tra bổ trợ cùng luật với `trg_DonGiat_ToanVenNghiepVu`, bảo vệ cả trường hợp đơn đã có ưu đãi lẻ rồi mới gắn hợp đồng.
3. **Phải gắn hợp đồng trước khi lập chi tiết (`50972`):** với `inserted moi` mà **không tồn tại** dòng cũ tương ứng trong `deleted` (tức là gắn mới hoặc chuyển đơn sang hợp đồng), nếu đơn đã có dòng trong `CHITIETDONGIAT` → chặn. Quy tắc thứ tự nghiệp vụ: chọn hợp đồng B2B (để lấy bảng giá/chiết khấu) rồi mới nhập dịch vụ; không được nhập giá lẻ xong mới gắn hợp đồng.
4. **Cấm gỡ hoặc đổi hợp đồng của đơn đã chốt nội dung (`50972`):** lấy `deleted cu LEFT JOIN inserted moi` theo `MaDonGiat`; nếu `moi.MaDonGiat IS NULL` (đã xóa liên kết) **hoặc** `moi.MaHopDong <> cu.MaHopDong` (đổi hợp đồng), **và** đơn đó đang `TrangThaiThanhToan = N'Ghi nợ B2B'` **hoặc** đã có `CHITIETDONGIAT` → chặn. Nhờ vậy, một liên kết B2B "dùng nhầm" chỉ có thể sửa/xóa khi đơn chưa có chi tiết và chưa ghi nợ; sau khi đơn đã vào sổ công nợ thì liên kết bất biến.

**Mã lỗi & thông điệp.**
- `50971`: `N'Khách hàng của đơn giặt không khớp với khách hàng trên hợp đồng B2B.'`
- `50306`: `N'Đơn B2B không được gắn mã khuyến mãi lẻ hoặc điểm tích lũy.'`
- `50972`: `N'Phải gắn hợp đồng B2B trước khi lập chi tiết đơn giặt.'`
- `50972`: `N'Không được thay đổi hoặc gỡ hợp đồng của đơn đã có chi tiết hoặc đang ghi nợ B2B.'`

**Tình huống thực tế ngăn chặn.** Một đơn khách lẻ đã nhập 3 dòng dịch vụ (giá bán lẻ) rồi nhân viên cố gắn hợp đồng B2B để "giảm giá thêm" → bị chặn bởi `50972`, buộc phải xóa chi tiết và lập lại theo giá hợp đồng. Một đơn B2B đang ghi nợ mà sau đó bị gỡ hợp đồng để treo sang khách khác → bị chặn vì đã có chi tiết/đang nợ. Việc bảo vệ cả sự kiện `DELETE` là điểm mạnh: nếu trigger chỉ gắn `INSERT, UPDATE`, kẻ gian có thể xóa liên kết B2B để đơn nợ biến mất khỏi báo cáo công nợ.

###### 7.3.2.2.3 `trg_BangKeB2B_BaoVeHopDong` — Khóa hợp đồng và tiền của bảng kê công nợ

| Thuộc tính | Giá trị |
|---|---|
| Bảng gắn | `BANGKECONGNOB2B` |
| Sự kiện | `AFTER UPDATE` |
| Vị trí | `04_triggers.sql`, dòng 580–615 |
| Mã lỗi phát ra | `50973`, `50975` |

**Sự kiện & bảng tác động.** Trigger bảo vệ bảng kê công nợ B2B sau mỗi lần cập nhật. Bảng kê là chứng từ chốt kỳ đối soát với doanh nghiệp; hai yếu tố không được xê dịch là **hợp đồng áp dụng** và **trạng thái/tiền của kỳ đã thanh toán**.

**Điều kiện kích hoạt & luồng logic.**
1. **Không đổi hợp đồng khi bảng kê đã chứa đơn (`50973`):** từ `inserted moi`, join `CHITIETBANGKEB2B ct` theo `MaBangKe`, join `DONGIATB2B don` theo `MaDonGiat`; nếu `don.MaHopDong <> moi.MaHopDong` → chặn. Khi bảng kê chưa có đơn nào, việc sửa `MaHopDong` vẫn được phép (sửa lỗi chọn nhầm hợp đồng trước khi gom đơn).
2. **Không hoàn tác hoặc sửa tiền bảng kê đã thanh toán (`50975`):** nối `deleted cu` – `inserted moi` theo `MaBangKe`; nếu `cu.TrangThaiThanhToan = N'Đã thanh toán'` và (`moi.TrangThaiThanhToan <> N'Đã thanh toán'` hoặc `moi.TongTienDichVu <> cu.TongTienDichVu` hoặc `moi.TongPhiGiaoNhan <> cu.TongPhiGiaoNhan`) → chặn. Nguyên tắc: sau khi doanh nghiệp đã tất toán bảng kê, không thể lùi trạng thái về chưa thanh toán hay chỉnh tổng tiền dịch vụ/phí giao nhận.

**Mã lỗi & thông điệp.**
- `50973`: `N'Không được đổi hợp đồng của bảng kê đã chứa đơn giặt.'`
- `50975`: `N'Không được hoàn tác hoặc thay đổi số tiền của bảng kê công nợ B2B đã thanh toán.'`

**Tình huống thực tế ngăn chặn.** Kế toán phát hiện bảng kê tháng 11 của doanh nghiệp A gắn nhầm hợp đồng A' (cùng chủ thể nhưng khác điều khoản chiết khấu) và cố sửa `MaHopDong` sau khi đã gom 20 đơn → bị chặn; cách xử lý đúng là hủy bảng kê khi chưa thanh toán hoặc lập bảng kê điều chỉnh theo quy trình. Tương tự, sau khi doanh nghiệp đã chuyển khoản tất toán bảng kê, không ai có thể sửa `TongTienDichVu`/`TongPhiGiaoNhan` để làm khớp số tiền đã thu — bảo vệ toàn vẹn sổ công nợ và đối soát. Phạm vi cần lưu ý: trigger không chặn thay đổi các cột mô tả (như `GhiChu`) và không kiểm tra sự kiện `INSERT`/`DELETE`; `DELETE` nếu có còn bị khóa ngoại `NO ACTION` chặn khi bảng kê đã có dòng chi tiết.

###### 7.3.2.2.4 `trg_ChiTietBangKeB2B_ToanVen` — Liên kết đơn vào bảng kê là bất biến

| Thuộc tính | Giá trị |
|---|---|
| Bảng gắn | `CHITIETBANGKEB2B` |
| Sự kiện | `AFTER INSERT, UPDATE, DELETE` |
| Vị trí | `04_triggers.sql`, dòng 520–545 |
| Mã lỗi phát ra | `50973`, `50974` |

**Sự kiện & bảng tác động.** Đây là bảng nối thuần túy (`MaDonGiat`, `MaBangKe`) giữa đơn B2B và bảng kê công nợ. Trigger kiểm tra tính cùng hợp đồng khi ghi và **cấm tuyệt đối mọi thao tác sửa/xóa** sau khi liên kết tồn tại.

**Điều kiện kích hoạt & luồng logic.**
1. **Cùng một hợp đồng (`50973`):** với mọi dòng trong `inserted`, join `DONGIATB2B don` theo `MaDonGiat` và `BANGKECONGNOB2B bk` theo `MaBangKe`; nếu `don.MaHopDong <> bk.MaHopDong` → chặn. Điều này bổ sung cho `FK_CTBK_DONGIATB2B` (đơn phải là đơn B2B) một lớp ngữ nghĩa nữa: đơn phải thuộc **đúng hợp đồng** của bảng kê, không phải hợp đồng khác của cùng doanh nghiệp.
2. **Append-only (`50974`):** chỉ cần `EXISTS (SELECT 1 FROM deleted)` là đủ để chặn. Do bảng chỉ có hai cột khóa, mọi câu `UPDATE` đều sinh dòng trong `deleted` (kể cả cập nhật không đổi giá trị), nên trigger biến bảng thành chỉ ghi thêm: chỉ `INSERT` mới được phép, `DELETE` và `UPDATE` đều bị từ chối. Muốn sửa bảng kê phải thao tác ở cấp chứng từ (hủy/lập lại bảng kê theo quy trình), không được tháo đơn khỏi bảng kê đã chốt.

**Mã lỗi & thông điệp.**
- `50973`: `N'Đơn giặt và bảng kê công nợ phải thuộc cùng một hợp đồng B2B.'`
- `50974`: `N'Không được sửa hoặc xóa liên kết đơn đã chốt vào bảng kê công nợ B2B.'`

**Tình huống thực tế ngăn chặn.** Bảng kê tháng của doanh nghiệp A chỉ được gom đơn thuộc hợp đồng A; nếu gom nhầm một đơn của hợp đồng A2 (cùng khách hàng nhưng khác kỳ hạn/chiết khấu), trigger chặn ngay khi chèn dòng. Sau khi bảng kê đã phát hành cho đối tác, không thể lén xóa một đơn khỏi bảng kê để giảm công nợ phải thu hôm sau. Nhờ tính append-only, `CHITIETBANGKEB2B` trở thành bằng chứng kiểm toán đáng tin cậy cho từng kỳ đối soát B2B.

#### 7.3.3 Nhóm Kho Vật Tư & Giới Hạn Bồi Thường Sự Cố (4 Triggers)

Nhóm này bảo vệ hai dòng tài nguyên vật chất của tiệm: **số dư tồn kho vật tư tiêu hao** (`VATTU.SoLuongTon`) và **trần bồi thường thiệt hại cho khách** (không quá 10 lần tổng tiền dịch vụ của đơn). Cả hai đều là bất biến "tổng hợp theo thời gian", buộc phải tính lại trên toàn bộ dữ liệu liên quan tại thời điểm ghi.

##### 7.3.3.1 `trg_ChiTietPhieuNhap_BaoVePhieuDaXuLy` — Đóng băng chi tiết phiếu nhập đã duyệt/hủy

| Thuộc tính | Giá trị |
|---|---|
| Bảng gắn | `CHITIETPHIEUNHAP` |
| Sự kiện | `AFTER INSERT, UPDATE, DELETE` |
| Vị trí | `04_triggers.sql`, dòng 67–89 |
| Mã lỗi phát ra | `50012` |

**Sự kiện & bảng tác động.** Trigger chặn mọi thay đổi (thêm dòng, sửa số lượng/đơn giá, xóa dòng) trên bảng dòng chi tiết phiếu nhập vật tư khi phiếu cha không còn ở trạng thái `Chờ duyệt`.

**Điều kiện kích hoạt & luồng logic.** Trigger dùng một tập hợp các khóa phiếu bị tác động bằng cách `UNION` hai nguồn: `SELECT MaPhieuNhap FROM inserted` và `SELECT MaPhieuNhap FROM deleted` (dùng `UNION` thay vì `UNION ALL` nên tự khử trùng lặp khi `UPDATE` có cùng `MaPhieuNhap` ở cả hai bảng). Tập khóa này được nối với `PHIEUNHAPVATTU pn`; nếu tồn tại bất kỳ phiếu nào có `pn.TrangThaiDuyet <> N'Chờ duyệt'` (tức `Đã duyệt` hoặc `Đã hủy`) → `ROLLBACK` và `THROW 50012`. Thiết kế này bao quát cả ba sự kiện bằng một điều kiện duy nhất, không cần tách nhánh `INSERT`/`UPDATE`/`DELETE`, và xử lý đúng khi một câu lệnh chạm nhiều phiếu.

**Mã lỗi & thông điệp.** `50012`: `N'Không thể thêm, sửa hoặc xóa chi tiết của phiếu nhập vật tư đã duyệt hoặc đã hủy.'`

**Tình huống thực tế ngăn chặn.** Sau khi Chủ tiệm duyệt phiếu nhập (hàng đã nhập kho và tồn kho đã cộng theo trigger `trg_PhieuNhap_CapNhatTonKho`), một nhân viên phát hiện ghi sai số lượng và sửa trực tiếp dòng `CHITIETPHIEUNHAP` từ 10 xuống 5. Nếu không có trigger, tồn kho đã cộng 10 nhưng chứng từ chỉ còn 5, gây lệch sổ kho vĩnh viễn; trigger chặn mọi chỉnh sửa sau khi phiếu đã duyệt hoặc đã hủy. Chỉ khi phiếu còn `Chờ duyệt` (chưa ảnh hưởng tồn kho) mới được phép lập/sửa/xóa chi tiết. Đây là nửa thứ nhất của "hợp đồng đóng băng" phiếu nhập; nửa còn lại là `trg_PhieuNhap_CapNhatTonKho` ở mục kế tiếp.

##### 7.3.3.2 `trg_PhieuNhap_CapNhatTonKho` — Tự động cộng tồn kho khi duyệt & niêm phong phiếu đã duyệt

| Thuộc tính | Giá trị |
|---|---|
| Bảng gắn | `PHIEUNHAPVATTU` |
| Sự kiện | `AFTER UPDATE` |
| Vị trí | `04_triggers.sql`, dòng 14–64 |
| Mã lỗi phát ra | `50010`, `50011` |

**Sự kiện & bảng tác động.** Trigger chạy sau mỗi `UPDATE` trên bảng đầu phiếu `PHIEUNHAPVATTU`. Đây vừa là trigger **kiểm soát chuyển trạng thái**, vừa là trigger **tự động cập nhật số dư kho** trên `VATTU` (một hiệu ứng lan truyền đa bảng mà `CHECK` không làm được).

**Điều kiện kích hoạt & luồng logic.**
1. **Tối ưu hóa theo cột:** `IF NOT UPDATE(TrangThaiDuyet) RETURN;` — nếu câu lệnh không đặt giá trị cho cột `TrangThaiDuyet` (ví dụ chỉ sửa `MaNhaCungCap` hay `ThoiDiemNhap`), trigger dừng ngay, không quét dữ liệu vô ích. Hàm `UPDATE(col)` trả true khi cột xuất hiện trong vế trái `SET`, kể cả nếu gán lại giá trị cũ; khi đó các điều kiện chuyển trạng thái bên dưới vẫn quyết định.
2. **Cấm hủy/hoàn tác phiếu đã duyệt (`50010`):** nối `deleted d`–`inserted i` theo `MaPhieuNhap`; nếu `d.TrangThaiDuyet = N'Đã duyệt'` và `i.TrangThaiDuyet <> N'Đã duyệt'` → chặn. Nghĩa là phiếu đã cộng kho thì không thể quay về `Chờ duyệt` hay chuyển sang `Đã hủy`; muốn điều chỉnh nhập kho phải lập phiếu điều chỉnh khác.
3. **Cấm duyệt phiếu rỗng (`50011`):** với cặp `d = Chờ duyệt → i = Đã duyệt`, nếu `NOT EXISTS` bất kỳ dòng chi tiết nào trong `CHITIETPHIEUNHAP` cho phiếu đó → chặn. Nhờ vậy không thể duyệt một phiếu không có mặt hàng để "niêm phong" suông.
4. **Cộng tồn kho theo tập hợp:** CTE `LuongNhapMoiDuyet` lấy tất cả phiếu chuyển `Chờ duyệt → Đã duyệt` trong câu lệnh, join `CHITIETPHIEUNHAP`, `GROUP BY ct.MaVatTu` và tính `SUM(ct.SoLuongNhap) AS TongLuongCongThem`. Cuối cùng `UPDATE vt SET vt.SoLuongTon = vt.SoLuongTon + ln.TongLuongCongThem FROM dbo.VATTU vt INNER JOIN LuongNhapMoiDuyet ln`. Công thức cộng dồn (`SoLuongTon + tổng`) là phép cộng tương đối, an toàn với nhiều lần duyệt liên tiếp và nhiều phiếu cùng mặt hàng trong một câu lệnh.

**Mã lỗi & thông điệp.**
- `50010`: `N'Không thể hủy hoặc hoàn tác phiếu nhập vật tư đã được duyệt nhập kho.'`
- `50011`: `N'Không thể duyệt phiếu nhập vật tư chưa có chi tiết mặt hàng.'`

**Tình huống thực tế ngăn chặn.** Chủ tiệm duyệt 3 phiếu nhập cùng lúc (một câu `UPDATE` nhiều dòng) gồm bột giặt, nước xả, bao lì xì; CTE gom đủ ba mặt hàng và cộng đúng tồn cho từng `MaVatTu`, kể cả khi một phiếu có nhiều dòng cùng mặt hàng. Nếu ai đó cố chuyển phiếu `Đã duyệt` sang `Đã hủy` sau khi đã nhập kho, `50010` chặn ngay — tránh tình trạng "tồn kho đã tăng nhưng chứng từ bị hủy". Cũng như các trigger khác, tính nguyên tử được bảo đảm: nếu một trong các phiếu trong câu lệnh vi phạm, toàn bộ câu lệnh bị rollback, không phiếu nào bị cộng kho nửa vời. Điều kiện kỹ thuật cần lưu ý: vì trigger gắn `AFTER UPDATE`, nó dựa vào quy ước mọi phiếu được tạo ở `Chờ duyệt` (đúng với `DEFAULT` của bảng và `sp_LapPhieuNhapVatTu`); một câu `INSERT` trực tiếp với `TrangThaiDuyet = N'Đã duyệt'` sẽ không đi qua nhánh cộng kho này — giả định đã được ghi rõ để người bảo trì không tạo đường vòng.

##### 7.3.3.3 `trg_SuDungVatTu_KhauTruTonKho` — Kiểm tra đủ tồn và tự trừ kho có khóa đồng thời

| Thuộc tính | Giá trị |
|---|---|
| Bảng gắn | `SUDUNGVATTU` |
| Sự kiện | `AFTER INSERT` |
| Vị trí | `04_triggers.sql`, dòng 92–126 |
| Mã lỗi phát ra | `50020` |

**Sự kiện & bảng tác động.** Mỗi lần ghi nhận một (hoặc nhiều) lượt xuất dùng vật tư tiêu hao vào nhật ký `SUDUNGVATTU`, trigger kiểm tra tồn kho hiện tại của từng `MaVatTu` trên bảng `VATTU` và khấu trừ tương ứng. Đây là cơ chế duy nhất lấy `VATTU.SoLuongTon` ra khỏi vùng nguy hiểm khi nhiều quầy/nhân viên xuất vật tư cùng thời điểm.

**Điều kiện kích hoạt & luồng logic.**
1. **Gom nhu cầu theo vật tư:** khai báo bảng biến `@TongXuat (MaVatTu PRIMARY KEY, TongLuongXuat DECIMAL(10,2))`, rồi `INSERT ... SELECT MaVatTu, SUM(SoLuongXuatDung) FROM inserted GROUP BY MaVatTu`. Nhờ gom trước, nếu một câu lệnh chèn nhiều dòng cùng một `MaVatTu` (ví dụ 2 dòng xuất nước giặt cho 2 máy), tổng cần trừ được tính đúng một lần; mỗi vật tư chỉ có đúng một dòng trong `@TongXuat` (khóa chính bảng biến) nên bước cập nhật sau không bao giờ trừ trùng.
2. **Kiểm tra tồn với khóa đồng thời:** câu `IF EXISTS` nối `dbo.VATTU vt WITH (UPDLOCK, HOLDLOCK)` với `@TongXuat tx` theo `MaVatTu`, lọc `WHERE vt.SoLuongTon < tx.TongLuongXuat`. Gợi ý khóa `UPDLOCK, HOLDLOCK` yêu cầu SQL Server giữ khóa cập nhật (update lock) và khóa phạm vi/khóa bảng thích hợp tới cuối giao dịch trên các dòng `VATTU` được đọc — ngăn hai giao dịch đồng thời cùng đọc `SoLuongTon = 10`, mỗi bên định trừ 8 và cùng tưởng là đủ. Nếu phát hiện thiếu → `ROLLBACK` và `THROW 50020`.
3. **Khấu trừ:** `UPDATE vt SET vt.SoLuongTon = vt.SoLuongTon - tx.TongLuongXuat FROM dbo.VATTU vt INNER JOIN @TongXuat tx ON vt.MaVatTu = tx.MaVatTu`. Toàn bộ câu lệnh `INSERT` gốc và bước trừ kho nằm trong cùng giao dịch; nếu bước trừ gặp lỗi (ví dụ ràng buộc `CK_VATTU_SoLuong CHECK (SoLuongTon >= 0)`), tất cả cuộn lại.

**Mã lỗi & thông điệp.** `50020`: `N'Số lượng tồn kho vật tư hiện tại không đủ để khấu trừ sử dụng.'`

**Tình huống thực tế ngăn chặn.** Hai nhân viên cùng lúc ghi nhận xuất 6 kg hóa chất giặt khi kho chỉ còn 10 kg. Nếu không có khóa và trigger, cả hai giao dịch đều đọc tồn 10, cùng trừ 6 và kết quả cuối là 4 (sai) thay vì một giao dịch thành công (4) và một giao dịch bị từ chối `50020`. Trigger cũng chặn trường hợp một câu lệnh chèn nhiều dòng: dòng 1 xuất 7 kg, dòng 2 xuất 5 kg trên tồn 10 kg — vì đã gom `SUM = 12`, toàn bộ câu lệnh bị từ chối thay vì trừ dòng 1 còn 3 rồi dòng 2 âm kho. Ràng buộc `CHECK` trên `VATTU` là lớp chặn cuối chống tồn âm, còn trigger đem lại thông điệp nghiệp vụ rõ ràng và cơ chế khóa đúng. Vì trigger gắn `AFTER INSERT`, nhật ký `SUDUNGVATTU` được thiết kế như bút toán một chiều: muốn điều chỉnh cần quy trình riêng, không sửa/xóa dòng lịch sử để tự động hoàn tồn.

##### 7.3.3.4 `trg_SuCoBoiThuong_GioiHan10Lan` — Chặn trần bồi thường 10 lần tổng tiền dịch vụ

| Thuộc tính | Giá trị |
|---|---|
| Bảng gắn | `SUCOBOITHUONG` |
| Sự kiện | `AFTER INSERT, UPDATE` |
| Vị trí | `04_triggers.sql`, dòng 128–175 |
| Mã lỗi phát ra | `50031`, `50030` |

**Sự kiện & bảng tác động.** Mỗi khi một hồ sơ sự cố hư hỏng được lập hoặc cập nhật, trigger kiểm tra hai điều kiện trên đơn giặt liên quan (`DONGIATSAY`) và toàn bộ các sự cố khác của đơn: (i) đơn đã cân đủ khối lượng và có tiền dịch vụ; (ii) tổng bồi thường tích lũy không vượt quá 10 lần tổng tiền dịch vụ.

**Điều kiện kích hoạt & luồng logic.**
1. **Tập đơn bị tác động:** bảng biến `@DonBiTacDong (MaDonGiat PRIMARY KEY)` nhận `DISTINCT MaDonGiat` từ `inserted` với điều kiện `TrangThaiXuLy <> N'Từ chối'`. Các sự cố bị từ chối bị loại khỏi mọi tính toán — đúng ngữ nghĩa "không được duyệt bồi thường". Nếu tập rỗng (ví dụ chỉ cập nhật một sự cố sang `Từ chối`) → `RETURN`.
2. **Đơn phải sẵn sàng về khối lượng và tiền (`50031`):** với từng đơn trong `@DonBiTacDong`, gọi hàm bảng nội tuyến `OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(d.MaDonGiat) tt`. Nếu `ISNULL(tt.ConChoCanKg, 0) = 1` (đơn còn dòng dịch vụ tính theo Kg chưa cân, `SoLuong = 0`) **hoặc** `ISNULL(tt.TongTienDichVu, 0) <= 0` (đơn không có tiền dịch vụ) → chặn, vì chưa xác định được mốc giới hạn 10 lần.
3. **Tổng bồi thường tích lũy (`50030`):** tính `SUM(sc.MucTienBoiThuong)` trên **toàn bộ** `SUCOBOITHUONG sc` của các đơn trong `@DonBiTacDong`, với `WITH (UPDLOCK, HOLDLOCK)` và lọc `sc.TrangThaiXuLy <> N'Từ chối'`; gom theo `MaDonGiat`. Join với `@DonBiTacDong` và `OUTER APPLY` lại hàm tính tiền, rồi so `agg.TongBoiThuongDon > (10 * ISNULL(tt.TongTienDichVu, 0))` → chặn. Lưu ý: phép cộng gồm cả sự cố vừa chèn/cập nhật lẫn các sự cố cũ chưa bị từ chối; chỉ cần **vượt** giới hạn mới lỗi, bằng đúng `10 lần` vẫn hợp lệ (khớp câu chữ "tối đa"). Khóa `UPDLOCK, HOLDLOCK` trên bảng sự cố ngăn hai giao dịch đồng thời cùng chèn hai hồ sơ làm tổng vượt trần mà không bên nào thấy bên kia.

**Mã lỗi & thông điệp.**
- `50031`: `N'Đơn giặt chưa cân đủ khối lượng dịch vụ nên chưa thể lập hoặc duyệt bồi thường.'`
- `50030`: `N'Tổng mức tiền bồi thường tích lũy của đơn vượt quá quy định tối đa 10 lần tổng phí dịch vụ.'`

**Tình huống thực tế ngăn chặn.** Đơn giặt áo khoác có tổng tiền dịch vụ 50.000đ, trần bồi thường là 500.000đ. Nếu khách yêu cầu bồi thường và nhân viên lập sự cố 400.000đ, sau đó tiếp tục lập thêm sự cố 150.000đ (tổng 550.000đ) — dù từng hồ sơ riêng lẻ đều "hợp lý", hồ sơ thứ hai sẽ bị `50030` từ chối vì tổng vượt trần. Nếu sự cố đầu tiên đã 600.000đ ngay từ đầu, trigger chặn ngay khi `INSERT`. Với đơn còn dòng Kg chưa cân (sau giặt mới cân), trigger cũng từ chối lập bồi thường bằng `50031` vì tiền dịch vụ chưa chốt. Việc cập nhật trạng thái từ `Từ chối` sang `Chờ duyệt`/`Đã duyệt` sẽ kích hoạt lại kiểm tra (do `inserted` lúc này không còn là `Từ chối`), còn cập nhật sang `Từ chối` thì được phép vì tổng giảm — biểu hiện đúng tinh thần bất biến "trần chỉ chặn chiều tăng".

#### 7.3.4 Nhóm Bảo Vệ Đồ Tồn Quá Hạn 3 Lớp (1 Trigger)

##### 7.3.4.1 `trg_ThanhLyDoTon_KiemTraDieuKien3Lop` — "Ba lớp khóa" trước khi thanh lý đồ tồn quá 1 năm

| Thuộc tính | Giá trị |
|---|---|
| Bảng gắn | `THANHLYDOTON` |
| Sự kiện | `AFTER INSERT` |
| Vị trí | `04_triggers.sql`, dòng 283–333 |
| Mã lỗi phát ra | `50280`, `50281` |

**Sự kiện & bảng tác động.** Trigger chạy khi một bản ghi xử lý đồ tồn (`THANHLYDOTON`) được chèn — tức thời điểm Chủ tiệm chốt phương án bán thanh lý / từ thiện / tiêu hủy cho một đơn đã tồn quá lâu. Nó đọc ba bảng khác: `NHANVIEN` (vai trò người xử lý), `DONGIATSAY` (tuổi đơn, lịch sử trả đồ/hủy), `GIAHANLUUKHO` (hạn gia hạn còn hiệu lực), và `NHATKYTHAOTAC` (bằng chứng liên hệ khách).

**Điều kiện kích hoạt & luồng logic.**
1. **Lớp quyền (`50280`):** nối `inserted i → NHANVIEN nv` theo `MaChuTiem`; nếu `nv.VaiTro <> N'Chủ tiệm'` → chặn. Một nhân viên quầy hay shipper dù gọi SQL trực tiếp cũng không thể tự lập phiếu thanh lý.
2. **Lớp 1 — thời gian tồn thực tế (`50281`):** đơn phải chưa được trả (`dg.ThoiDiemTraDo IS NOT NULL` → chặn), chưa ở trạng thái `Đã trả hàng`/`Đã hủy`, và phải đủ tuổi: điều kiện chặn là `DATEDIFF(DAY, dg.ThoiDiemTao, i.ThoiDiemXuLy) <= 365`, nên hợp lệ phải **từ 366 ngày trở lên** tính theo mốc ngày giữa thời điểm tạo đơn và thời điểm xử lý (`i.ThoiDiemXuLy`, không phải `SYSDATETIME()` của trigger — cho phép nghiệp vụ chốt theo thời điểm xử lý thực tế).
3. **Lớp 2 — đã hết hạn gia hạn lưu kho (`50281`):** `OUTER APPLY` lấy `MAX(g.DenNgay)` trên các dòng `GIAHANLUUKHO` của đơn có `TrangThaiThanhToan = N'Đã thanh toán'`. Nếu `GiaHanDenNgay IS NOT NULL` và `GiaHanDenNgay >= CAST(i.ThoiDiemXuLy AS DATE)` (tức khách còn hạn lưu kho tính đến hết ngày xử lý) → chặn. Chỉ khi mọi kỳ gia hạn đã thanh toán đều hết hạn trước ngày xử lý mới được thanh lý.
4. **Lớp 3 — bằng chứng liên hệ đủ 3 ngày khác nhau (`50281`):** `OUTER APPLY` đếm trên `NHATKYTHAOTAC` với `HanhDong = N'LIEN_HE_QUA_HAN'`, `DoiTuongTacDong = dg.MaDonGiat`, và `ThoiDiemThaoTac <= i.ThoiDiemXuLy`:
   - `COUNT(DISTINCT CAST(nk.ThoiDiemThaoTac AS DATE)) AS SoNgayLienHe` — đếm **số ngày khác nhau** có liên hệ (3 cuộc gọi cùng một ngày chỉ tính 1);
   - `MAX(CASE WHEN nk.ChiTietThayDoi LIKE N'%Khách xác nhận bỏ đồ%' THEN 1 ELSE 0 END) AS DaXacNhanBoDo` — phát hiện ghi nhận khách đã xác nhận bỏ đồ.
   Điều kiện chặn: `(ISNULL(lh.SoNgayLienHe, 0) < 3 AND ISNULL(lh.DaXacNhanBoDo, 0) = 0)`. Nghĩa là hoặc có **≥ 3 ngày liên hệ khác nhau**, hoặc có **xác nhận bỏ đồ của khách** (khi đó chỉ cần 1 lần liên hệ có ghi nhận); thiếu cả hai thì chặn.

**Mã lỗi & thông điệp.**
- `50280`: `N'Chỉ Chủ tiệm mới có quyền lập và chốt xử lý thanh lý đồ tồn.'`
- `50281`: `N'Chỉ được xử lý đồ tồn khi đơn đã quá 365 ngày, hết hạn gia hạn lưu kho và có tối thiểu 3 lần liên hệ ở 3 ngày khác nhau trong NHATKYTHAOTAC (hoặc khách xác nhận bỏ đồ).'`
(Đây chính là mã `SQL_50281` được nhắc trong quy tắc nghiệp vụ "khóa cứng" của dự án.)

**Tình huống thực tế ngăn chặn.** Đơn chăn ga tồn 420 ngày nhưng khách vẫn còn 1 kỳ gia hạn lưu kho đã thanh toán đến tuần sau — nhân viên không thể "bán thanh lý" sớm hơn hạn khách đã trả phí. Một đơn đủ 500 ngày, hết gia hạn, nhưng nhân viên mới gọi khách 2 lần trong cùng một ngày và ghi 2 dòng `LIEN_HE_QUA_HAN` — `COUNT(DISTINCT CAST(... AS DATE))` chỉ ra 1, nên bị chặn; phải có 3 ngày liên hệ khác nhau hoặc ghi nhận khách xác nhận bỏ đồ. Một đơn đã `Đã trả hàng` hoặc đã có `ThoiDiemTraDo` cũng không thể bị thanh lý. Nhờ xét `ThoiDiemThaoTac <= i.ThoiDiemXuLy`, kẻ gian không thể "chèn trước" các dòng liên hệ có ngày tương lai để hợp thức hóa phiếu. Trigger cũng là chốt chặn cuối cho `sp_XuLyThanhLyDoTon` (thủ tục đã kiểm tra vai trò và khóa đơn `UPDLOCK, HOLDLOCK`, rồi trigger kiểm tra lại toàn bộ 3 lớp trên dữ liệu thật). Phạm vi: các ràng buộc về niêm yết Kệ 2hand, giá bán, tiền mặt phải có ca (`CK_TLDT_NiemYet`, `CK_TLDT_ThucThu`) do `CHECK` đảm nhiệm; trigger này chuyên trách điều kiện "đủ điều kiện thanh lý hay chưa".

### 7.4 Trích Đoạn T-SQL Tiêu Biểu Minh Họa Kỹ Thuật Trigger Nâng Cao

Bốn trích đoạn dưới đây được sao nguyên văn từ `database/04_triggers.sql` (không chỉnh sửa, chỉ lược phần chú thích ngoài cùng nếu có) kèm giải thích từng khối lệnh.

#### 7.4.1 `trg_ThanhLyDoTon_KiemTraDieuKien3Lop` — Kiểm soát 3 lớp bảo vệ đồ tồn > 365 ngày

```sql
CREATE OR ALTER TRIGGER dbo.trg_ThanhLyDoTon_KiemTraDieuKien3Lop
ON dbo.THANHLYDOTON
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    -- Bắt buộc người xử lý là Chủ tiệm
    IF EXISTS (
        SELECT 1
        FROM inserted i
        INNER JOIN dbo.NHANVIEN nv ON nv.MaNhanVien = i.MaChuTiem
        WHERE nv.VaiTro <> N'Chủ tiệm'
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50280, N'Chỉ Chủ tiệm mới có quyền lập và chốt xử lý thanh lý đồ tồn.', 1;
    END;

    -- Kiểm tra điều kiện 3 lớp tính tại thời điểm xử lý (ThoiDiemXuLy)
    IF EXISTS (
        SELECT 1
        FROM inserted i
        INNER JOIN dbo.DONGIATSAY dg ON i.MaDonGiat = dg.MaDonGiat
        OUTER APPLY (
            SELECT
                COUNT(DISTINCT CAST(nk.ThoiDiemThaoTac AS DATE)) AS SoNgayLienHe,
                MAX(CASE WHEN nk.ChiTietThayDoi LIKE N'%Khách xác nhận bỏ đồ%' THEN 1 ELSE 0 END) AS DaXacNhanBoDo
            FROM dbo.NHATKYTHAOTAC nk
            WHERE nk.HanhDong = N'LIEN_HE_QUA_HAN'
              AND nk.DoiTuongTacDong = dg.MaDonGiat
              AND nk.ThoiDiemThaoTac <= i.ThoiDiemXuLy
        ) lh
        OUTER APPLY (
            SELECT MAX(g.DenNgay) AS GiaHanDenNgay
            FROM dbo.GIAHANLUUKHO g
            WHERE g.MaDonGiat = dg.MaDonGiat
              AND g.TrangThaiThanhToan = N'Đã thanh toán'
        ) gh
        WHERE dg.ThoiDiemTraDo IS NOT NULL
           OR dg.TrangThaiDon IN (N'Đã trả hàng', N'Đã hủy')
           OR DATEDIFF(DAY, dg.ThoiDiemTao, i.ThoiDiemXuLy) <= 365
           OR (gh.GiaHanDenNgay IS NOT NULL AND gh.GiaHanDenNgay >= CAST(i.ThoiDiemXuLy AS DATE))
           OR (ISNULL(lh.SoNgayLienHe, 0) < 3 AND ISNULL(lh.DaXacNhanBoDo, 0) = 0)
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50281, N'Chỉ được xử lý đồ tồn khi đơn đã quá 365 ngày, hết hạn gia hạn lưu kho và có tối thiểu 3 lần liên hệ ở 3 ngày khác nhau trong NHATKYTHAOTAC (hoặc khách xác nhận bỏ đồ).', 1;
    END;
END;
GO
```

**Giải thích từng khối:**

| Khối lệnh | Vai trò kỹ thuật & nghiệp vụ |
|---|---|
| `AFTER INSERT`, `SET NOCOUNT ON` | Chỉ can thiệp đúng thời điểm phiếu thanh lý được chèn; tắt thông báo đếm dòng để không làm nhiễu kết quả trả về của thủ tục gọi. |
| `IF EXISTS (... inserted i JOIN NHANVIEN nv ... WHERE nv.VaiTro <> N'Chủ tiệm')` | Kiểm tra quyền ở tầng dữ liệu: đọc từ chính dòng được chèn (`inserted`) chứ không tin tham số ứng dụng. Nếu `MaChuTiem` trỏ tới nhân viên không phải Chủ tiệm → `ROLLBACK` + `THROW 50280`. Phép nối `INNER JOIN` giả định `MaChuTiem` tồn tại; khóa ngoại `FK_TLDT_CHUTIEM` bảo đảm điều đó trước khi trigger chạy. |
| `OUTER APPLY (...) lh` | Với **từng** đơn trong `inserted`, tính hai chỉ tiêu liên hệ trên `NHATKYTHAOTAC`: `COUNT(DISTINCT CAST(ThoiDiemThaoTac AS DATE))` đếm số ngày khác nhau có `HanhDong = N'LIEN_HE_QUA_HAN'`; `MAX(CASE ... LIKE N'%Khách xác nhận bỏ đồ%')` cờ xác nhận bỏ đồ. Điều kiện `ThoiDiemThaoTac <= i.ThoiDiemXuLy` chỉ tính các liên hệ đã xảy ra trước/đúng thời điểm xử lý. `OUTER APPLY` (không phải `CROSS APPLY`) giúp đơn chưa từng liên hệ vẫn xuất hiện với `lh` NULL thay vì bị bỏ qua khỏi kiểm tra! |
| `OUTER APPLY (...) gh` | Lấy `MAX(g.DenNgay)` trong các kỳ `GIAHANLUUKHO` **đã thanh toán** của đơn. Chỉ kỳ đã thanh toán mới có giá trị pháp lý; kỳ chờ thanh toán/đã hủy không kéo dài thời hạn. `OUTER APPLY` cho `GiaHanDenNgay = NULL` nếu chưa từng gia hạn. |
| `WHERE ...` gồm 5 vế `OR` | Đây là **phép phủ định của điều kiện hợp lệ**: chỉ cần một vế đúng là chặn. (1) đơn đã có `ThoiDiemTraDo` → không còn tồn; (2) trạng thái `Đã trả hàng`/`Đã hủy` → không còn tồn; (3) `DATEDIFF(DAY, dg.ThoiDiemTao, i.ThoiDiemXuLy) <= 365` → chưa quá 1 năm; (4) còn kỳ gia hạn đã thanh toán có `DenNgay >= ngày xử lý` → chưa hết hạn; (5) ít hơn 3 ngày liên hệ **và** chưa có xác nhận bỏ đồ → chưa đủ bằng chứng. Vế (4) dùng `>=` nên gia hạn hết hạn từ ngày hôm sau mới được xử lý; vế (5) dùng `AND` nên xác nhận bỏ đồ "miễn" điều kiện 3 ngày nhưng không miễn các điều kiện (1)–(4). |
| `THROW 50281, N'...', 1` | Thông điệp tổng hợp cả ba lớp, giúp người dùng hiểu ngay vì sao bị từ chối; `1` là số thứ tự trạng thái trong batch. Toàn bộ thao tác `INSERT` (và mọi việc khác trong giao dịch) bị hủy trước đó bởi `ROLLBACK`. |

#### 7.4.2 `trg_SuCoBoiThuong_GioiHan10Lan` — Chặn tổng bồi thường tích lũy vượt 10 lần tiền dịch vụ

```sql
CREATE OR ALTER TRIGGER dbo.trg_SuCoBoiThuong_GioiHan10Lan
ON dbo.SUCOBOITHUONG
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DonBiTacDong TABLE (MaDonGiat VARCHAR(20) PRIMARY KEY);
    INSERT INTO @DonBiTacDong (MaDonGiat)
    SELECT DISTINCT MaDonGiat
    FROM inserted
    WHERE TrangThaiXuLy <> N'Từ chối';

    IF NOT EXISTS (SELECT 1 FROM @DonBiTacDong)
        RETURN;

    IF EXISTS (
        SELECT 1
        FROM @DonBiTacDong d
        OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(d.MaDonGiat) tt
        WHERE ISNULL(tt.ConChoCanKg, 0) = 1
           OR ISNULL(tt.TongTienDichVu, 0) <= 0
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50031, N'Đơn giặt chưa cân đủ khối lượng dịch vụ nên chưa thể lập hoặc duyệt bồi thường.', 1;
    END;

    IF EXISTS (
        SELECT 1
        FROM @DonBiTacDong d
        INNER JOIN (
            SELECT sc.MaDonGiat, SUM(sc.MucTienBoiThuong) AS TongBoiThuongDon
            FROM dbo.SUCOBOITHUONG sc WITH (UPDLOCK, HOLDLOCK)
            WHERE sc.TrangThaiXuLy <> N'Từ chối'
              AND sc.MaDonGiat IN (SELECT MaDonGiat FROM @DonBiTacDong)
            GROUP BY sc.MaDonGiat
        ) agg ON d.MaDonGiat = agg.MaDonGiat
        OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(d.MaDonGiat) tt
        WHERE agg.TongBoiThuongDon > (10 * ISNULL(tt.TongTienDichVu, 0))
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50030, N'Tổng mức tiền bồi thường tích lũy của đơn vượt quá quy định tối đa 10 lần tổng phí dịch vụ.', 1;
    END;
END;
GO
```

**Giải thích từng khối:**

| Khối lệnh | Vai trò kỹ thuật & nghiệp vụ |
|---|---|
| `DECLARE @DonBiTacDong TABLE (MaDonGiat VARCHAR(20) PRIMARY KEY)` | Bảng biến hoạt động như một tập hợp tạm, có khóa chính để bảo đảm mỗi đơn chỉ xuất hiện một lần dù câu lệnh chèn nhiều sự cố cho cùng đơn. Đây là kỹ thuật set-based thay cho việc lặp từng dòng. |
| `INSERT ... SELECT DISTINCT MaDonGiat FROM inserted WHERE TrangThaiXuLy <> N'Từ chối'` | Chỉ quan tâm các sự cố **chưa bị từ chối**. Nếu câu lệnh chỉ cập nhật sự cố sang `Từ chối` (hoặc sự cố bị từ chối ngay khi lập), tập này rỗng và `RETURN` ngay — tránh kiểm tra vô ích và tránh chặn nhầm thao tác làm giảm tổng bồi thường. |
| `IF NOT EXISTS (...) RETURN` | Lối thoát nhanh cho trường hợp không có đơn nào cần kiểm tra; trigger kết thúc mà không `ROLLBACK`. |
| `OUTER APPLY dbo.fn_TinhTienDonGiat_ITVF(d.MaDonGiat) tt ... WHERE ConChoCanKg = 1 OR TongTienDichVu <= 0` | Gọi hàm nội tuyến (inline TVF) để lấy hai chỉ tiêu đã tính sẵn: cờ `ConChoCanKg` (còn dòng Kg `SoLuong = 0`) và `TongTienDichVu`. Nếu đơn chưa cân xong hoặc tổng tiền dịch vụ ≤ 0 thì **không có cơ sở xác định trần 10 lần**, nên trigger chặn bằng `50031`. `ISNULL` bảo đảm so sánh không rơi vào `UNKNOWN`. |
| Subquery `agg`: `SUM(sc.MucTienBoiThuong) ... WITH (UPDLOCK, HOLDLOCK) ... WHERE sc.TrangThaiXuLy <> N'Từ chối' AND sc.MaDonGiat IN (...)` | Tính **tổng tích lũy trên toàn bộ** sự cố của các đơn bị tác động, không chỉ dòng vừa chèn: đây là điểm mấu chốt để chặn hiện tượng "chia nhỏ bồi thường" thành nhiều hồ sơ mỗi cái dưới trần. `IN (SELECT MaDonGiat FROM @DonBiTacDong)` thu hẹp phạm vi quét. Gợi ý `UPDLOCK, HOLDLOCK` giữ khóa trên các dòng sự cố đến hết giao dịch, ngăn hai phiên đồng thời mỗi bên chèn một hồ sơ mới mà bên kia chưa thấy. |
| `INNER JOIN ... ON d.MaDonGiat = agg.MaDonGiat` và `OUTER APPLY ... tt` | Chỉ những đơn thực sự có tổng bồi thường > 0 mới xuất hiện trong `agg`; với mỗi đơn đó lấy lại `TongTienDichVu` để so. |
| `WHERE agg.TongBoiThuongDon > (10 * ISNULL(tt.TongTienDichVu, 0))` | So sánh trần: dùng dấu **`>`** nên tổng bằng đúng `10 lần` được chấp nhận ("tối đa 10 lần"); chỉ vượt mới chặn bằng `50030`. |
| `IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION; THROW ...` | Hủy toàn bộ giao dịch chứa câu lệnh chèn/cập nhật sự cố (để hồ sơ sự cố không tồn tại khi bị từ chối), rồi phát thông điệp nghiệp vụ rõ ràng. |

#### 7.4.3 `trg_PhieuNhap_CapNhatTonKho` — Tự động cộng kho khi duyệt & chặn hoàn nguyên phiếu đã duyệt

```sql
CREATE OR ALTER TRIGGER dbo.trg_PhieuNhap_CapNhatTonKho
ON dbo.PHIEUNHAPVATTU
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT UPDATE(TrangThaiDuyet)
        RETURN;

    IF EXISTS (
        SELECT 1
        FROM deleted d
        INNER JOIN inserted i ON d.MaPhieuNhap = i.MaPhieuNhap
        WHERE d.TrangThaiDuyet = N'Đã duyệt' AND i.TrangThaiDuyet <> N'Đã duyệt'
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50010, N'Không thể hủy hoặc hoàn tác phiếu nhập vật tư đã được duyệt nhập kho.', 1;
    END;

    IF EXISTS (
        SELECT 1
        FROM inserted i
        INNER JOIN deleted d ON i.MaPhieuNhap = d.MaPhieuNhap
        WHERE d.TrangThaiDuyet = N'Chờ duyệt'
          AND i.TrangThaiDuyet = N'Đã duyệt'
          AND NOT EXISTS (SELECT 1 FROM dbo.CHITIETPHIEUNHAP ct WHERE ct.MaPhieuNhap = i.MaPhieuNhap)
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 50011, N'Không thể duyệt phiếu nhập vật tư chưa có chi tiết mặt hàng.', 1;
    END;

    ;WITH LuongNhapMoiDuyet AS (
        SELECT
            ct.MaVatTu,
            SUM(ct.SoLuongNhap) AS TongLuongCongThem
        FROM inserted i
        INNER JOIN deleted d ON i.MaPhieuNhap = d.MaPhieuNhap
        INNER JOIN dbo.CHITIETPHIEUNHAP ct ON i.MaPhieuNhap = ct.MaPhieuNhap
        WHERE d.TrangThaiDuyet = N'Chờ duyệt'
          AND i.TrangThaiDuyet = N'Đã duyệt'
        GROUP BY ct.MaVatTu
    )
    UPDATE vt
    SET vt.SoLuongTon = vt.SoLuongTon + ln.TongLuongCongThem
    FROM dbo.VATTU vt
    INNER JOIN LuongNhapMoiDuyet ln ON vt.MaVatTu = ln.MaVatTu;
END;
GO
```

**Giải thích từng khối:**

| Khối lệnh | Vai trò kỹ thuật & nghiệp vụ |
|---|---|
| `IF NOT UPDATE(TrangThaiDuyet) RETURN;` | Cổng lọc theo cột: nếu câu `UPDATE` không động tới cột `TrangThaiDuyet` (chỉ sửa nhà cung cấp, thời điểm nhập...) thì thoát ngay, tiết kiệm chi phí quét các bảng lớn. Đây là kỹ thuật `COLUMNS_UPDATED`/`UPDATE()` gắn với phạm vi cột. |
| Khối `deleted d ... WHERE d.TrangThaiDuyet = N'Đã duyệt' AND i.TrangThaiDuyet <> N'Đã duyệt'` | Bảo vệ bất biến "đã cộng kho thì không hoàn tác": mọi chuyển `Đã duyệt → Chờ duyệt/Đã hủy` bị chặn bằng `50010`. Dùng `<>` thay vì liệt kê từng trạng thái đích nên bảo vệ cả khi sau này bảng có thêm trạng thái mới. |
| Khối `i.TrangThaiDuyet = N'Đã duyệt' ... NOT EXISTS CHITIETPHIEUNHAP` | Chặn duyệt phiếu rỗng: chỉ kiểm tra đúng bước chuyển `Chờ duyệt → Đã duyệt`; nếu không có dòng chi tiết nào thì lỗi `50011`. Kết hợp với `trg_ChiTietPhieuNhap_BaoVePhieuDaXuLy`, quy trình trở thành: lập chi tiết khi còn chờ duyệt → duyệt và cộng kho → đóng băng vĩnh viễn. |
| CTE `LuongNhapMoiDuyet` (`SUM(ct.SoLuongNhap) ... GROUP BY ct.MaVatTu`) | Gom nhu cầu cộng kho cho **mọi** phiếu trong câu lệnh (và mọi dòng chi tiết của từng phiếu) thành một dòng cho mỗi `MaVatTu`. Nếu câu lệnh duyệt 2 phiếu cùng nhập "Bột giặt" 5 kg và 3 kg, kết quả CTE là một dòng `TongLuongCongThem = 8`. `SUM` không bị trùng vì `inserted`/`deleted` mỗi phiếu một dòng còn chi tiết mỗi phiếu nhập 1 lần. |
| `UPDATE vt SET vt.SoLuongTon = vt.SoLuongTon + ln.TongLuongCongThem ... INNER JOIN LuongNhapMoiDuyet` | Cộng dồn tương đối vào tồn hiện tại (không ghi đè), nên an toàn với nhiều phiếu nối tiếp và với dữ liệu tồn đang có. Câu lệnh `UPDATE` lấy khóa ghi (X lock) trên các dòng `VATTU`, tự động nối tiếp tuần tự hóa các lần duyệt đồng thời trên cùng mặt hàng. |
| `END; GO` | Kết thúc thân trigger; toàn bộ khối chạy trong giao dịch của câu `UPDATE PHIEUNHAPVATTU` — nếu một trong các `THROW` xảy ra, cả trạng thái phiếu lẫn tồn kho đều quay về ban đầu. |

#### 7.4.4 `trg_DonGiatSay_NhatKyThaoTac` — Audit trail đọc danh tính từ `SESSION_CONTEXT(N'MaNhanVien')`

```sql
CREATE OR ALTER TRIGGER dbo.trg_DonGiatSay_NhatKyThaoTac
ON dbo.DONGIATSAY
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @MaNVContext VARCHAR(20) = TRY_CAST(SESSION_CONTEXT(N'MaNhanVien') AS VARCHAR(20));

    IF NOT EXISTS (SELECT 1 FROM deleted)
    BEGIN
        INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
        SELECT
            SYSDATETIME(),
            N'Tạo đơn giặt sấy',
            CONCAT(N'DONGIATSAY:', i.MaDonGiat),
            CONCAT(N'Tạo mới đơn giặt trạng thái [', i.TrangThaiDon, N'], khách hàng: ', i.MaKhachHang),
            COALESCE(@MaNVContext, i.MaNhanVien)
        FROM inserted i;
        RETURN;
    END;

    INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
    SELECT
        SYSDATETIME(),
        CASE WHEN i.TrangThaiDon = N'Đã hủy' THEN N'Hủy đơn giặt sấy' ELSE N'Chuyển trạng thái đơn' END,
        CONCAT(N'DONGIATSAY:', i.MaDonGiat),
        CONCAT(N'Trạng thái đơn: [', d.TrangThaiDon, N'] -> [', i.TrangThaiDon, N']'),
        COALESCE(@MaNVContext, i.MaNhanVien)
    FROM inserted i
    INNER JOIN deleted d ON i.MaDonGiat = d.MaDonGiat
    WHERE i.TrangThaiDon <> d.TrangThaiDon;

    INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
    SELECT
        SYSDATETIME(),
        N'Thanh toán đơn giặt',
        CONCAT(N'DONGIATSAY:', i.MaDonGiat),
        CONCAT(
            N'Thanh toán [', ISNULL(i.PhuongThucThanhToan, N'N/A'),
            N'], ca [', ISNULL(i.MaCaLamViec, N'N/A'),
            N'], điểm đổi: ', i.DiemSuDung,
            N', tổng thu: ', FORMAT(dbo.fn_TinhTongThanhToan(i.MaDonGiat), 'N0'), N'đ'
        ),
        COALESCE(@MaNVContext, i.MaNhanVien)
    FROM inserted i
    INNER JOIN deleted d ON i.MaDonGiat = d.MaDonGiat
    WHERE d.TrangThaiThanhToan <> N'Đã thanh toán'
      AND i.TrangThaiThanhToan = N'Đã thanh toán';
END;
GO
```

**Giải thích từng khối:**

| Khối lệnh | Vai trò kỹ thuật & nghiệp vụ |
|---|---|
| `DECLARE @MaNVContext VARCHAR(20) = TRY_CAST(SESSION_CONTEXT(N'MaNhanVien') AS VARCHAR(20));` | Đọc danh tính người thao tác do tầng thủ tục/API đặt bằng `sp_set_session_context` tại đầu giao dịch. `SESSION_CONTEXT` trả về kiểu `sql_variant`, nên cần `TRY_CAST` sang `VARCHAR(20)`: nếu ngữ cảnh chưa được đặt, rỗng, hay chứa chuỗi lạ thì biến nhận `NULL` an toàn thay vì lỗi chuyển kiểu. `COALESCE(@MaNVContext, i.MaNhanVien)` phía dưới bảo đảm cột `MaNhanVien` (NOT NULL, FK `FK_NKTT_NHANVIEN`) luôn có giá trị hợp lệ, rơi về nhân viên ghi trên đơn khi chạy SQL trực tiếp không qua ngữ cảnh. |
| `IF NOT EXISTS (SELECT 1 FROM deleted) BEGIN ... END; RETURN;` | Phân biệt `INSERT` với `UPDATE`: khi `INSERT`, `deleted` rỗng nên vào nhánh ghi "Tạo đơn giặt sấy" rồi `RETURN` ngay, không thực thi hai câu `INSERT` nhật ký phía dưới. Nhờ `SELECT ... FROM inserted` không lọc theo một khóa cụ thể, câu lệnh chèn nhiều đơn tạo đủ bấy nhiêu dòng audit. Chuỗi `DoiTuongTacDong` có tiền tố `N'DONGIATSAY:'` để thống nhất định dạng đối tượng giữa các loại chứng từ (phiếu nhập, ca làm việc, thanh lý...). |
| Khối ghi "chuyển trạng thái đơn": `INNER JOIN deleted d ... WHERE i.TrangThaiDon <> d.TrangThaiDon` | So sánh cột `TrangThaiDon` giữa dòng cũ và dòng mới. Nếu câu `UPDATE` chỉ sửa ghi chú/giờ hẹn trả thì điều kiện `WHERE` loại hết, không sinh dòng nhật ký rác. Nếu có chuyển trạng thái, `HanhDong` được phân loại động bằng `CASE`: trạng thái đích `Đã hủy` ghi "Hủy đơn giặt sấy", còn lại ghi "Chuyển trạng thái đơn"; `ChiTietThayDoi` ghép `[cũ] -> [mới]` để người đọc nhật ký thấy ngay đường đi trạng thái. Một `UPDATE` đổi trạng thái nhiều đơn (gán lại hàng loạt) tạo nhiều dòng audit tương ứng. |
| Khối ghi "thanh toán đơn giặt": `WHERE d.TrangThaiThanhToan <> N'Đã thanh toán' AND i.TrangThaiThanhToan = N'Đã thanh toán'` | Chỉ ghi nhật ký tại đúng thời điểm chuyển sang trạng thái đã thanh toán; các lần cập nhật khác (ví dụ đổi phương thức khi chưa thu tiền) không tạo dòng trùng. Phần chi tiết dùng `ISNULL(..., N'N/A')` cho các cột có thể `NULL` (`PhuongThucThanhToan`, `MaCaLamViec`), số điểm đổi `DiemSuDung`, và tổng thu được tính lại tại thời điểm chuyển trạng thái bằng scalar function `dbo.fn_TinhTongThanhToan(i.MaDonGiat)`, định dạng `FORMAT(..., 'N0')` để sổ nhật ký đọc được như sao kê ("50,000đ"). Việc gọi hàm thay vì tin cột lưu trữ giúp con số trong nhật ký khớp với công thức nghiệp vụ tại đúng thời điểm đó. |
| `SYSDATETIME()` cho `ThoiDiemThaoTac` | Thời điểm audit lấy theo đồng hồ máy chủ tại lúc trigger chạy, khác với `ThoiDiemCapNhat` trong trigger giao nhận (lấy theo nghiệp vụ). Sự khác biệt này có chủ đích: nhật ký thao tác là bằng chứng "hệ thống đã ghi khi nào", nên không thể bị ứng dụng làm giả thời gian. |
| Ba câu `INSERT` tách theo sự kiện + `END; GO` | Tách từng sự kiện thành câu `INSERT ... SELECT` độc lập giúp câu lệnh gọn, tránh `CASE` lồng phức tạp, và cho phép một `UPDATE` phát sinh nhiều dòng nhật ký (vừa đổi trạng thái vừa thanh toán thì có 2 dòng). Toàn bộ nằm trong giao dịch với câu `UPDATE DONGIATSAY`; nếu trigger kiểm soát khác (ví dụ `trg_DonGiat_ToanVenNghiepVu`) ném lỗi và rollback, các dòng audit này cũng bị hủy — nhật ký chỉ ghi các thao tác đã thành công. |

### 7.5 Bản Đồ 22 Mã Lỗi Trigger & Tổng Kết Chương

22 mã lỗi dưới đây là toàn bộ các mã được phát ra từ `database/04_triggers.sql` (đối chiếu chéo với danh mục 121 mã lỗi nghiệp vụ của toàn hệ thống ở Chương 5). Mỗi mã gắn với ít nhất một trigger; một số mã dùng chung cho nhiều trigger khi cùng một loại vi phạm có thể xảy ra ở nhiều cửa vào:

| Mã lỗi | Trigger ném mã | Thông điệp chuẩn |
|---:|---|---|
| `50010` | `trg_PhieuNhap_CapNhatTonKho` | Không thể hủy hoặc hoàn tác phiếu nhập vật tư đã được duyệt nhập kho. |
| `50011` | `trg_PhieuNhap_CapNhatTonKho` | Không thể duyệt phiếu nhập vật tư chưa có chi tiết mặt hàng. |
| `50012` | `trg_ChiTietPhieuNhap_BaoVePhieuDaXuLy` | Không thể thêm, sửa hoặc xóa chi tiết của phiếu nhập vật tư đã duyệt hoặc đã hủy. |
| `50020` | `trg_SuDungVatTu_KhauTruTonKho` | Số lượng tồn kho vật tư hiện tại không đủ để khấu trừ sử dụng. |
| `50030` | `trg_SuCoBoiThuong_GioiHan10Lan` | Tổng mức tiền bồi thường tích lũy của đơn vượt quá quy định tối đa 10 lần tổng phí dịch vụ. |
| `50031` | `trg_SuCoBoiThuong_GioiHan10Lan` | Đơn giặt chưa cân đủ khối lượng dịch vụ nên chưa thể lập hoặc duyệt bồi thường. |
| `50040` | `trg_CaLamViec_BaoVeTrangThai` | Không thể thay đổi trạng thái ca làm việc đã đối soát. |
| `50041` | `trg_CaLamViec_BaoVeTrangThai` | Không thể mở lại ca đã chốt trực tiếp. Vui lòng sử dụng chức năng Mở lại ca của Chủ tiệm. |
| `50042` | `trg_CaLamViec_BaoVeTrangThai` | Không thể chỉnh sửa số tiền của ca làm việc đã đối soát. |
| `50280` | `trg_ThanhLyDoTon_KiemTraDieuKien3Lop` | Chỉ Chủ tiệm mới có quyền lập và chốt xử lý thanh lý đồ tồn. |
| `50281` | `trg_ThanhLyDoTon_KiemTraDieuKien3Lop` | Chỉ được xử lý đồ tồn khi đơn đã quá 365 ngày, hết hạn gia hạn lưu kho và có tối thiểu 3 lần liên hệ ở 3 ngày khác nhau trong NHATKYTHAOTAC (hoặc khách xác nhận bỏ đồ). |
| `50305` | `trg_DonGiat_ToanVenNghiepVu` | Chỉ khách hàng cá nhân có số điện thoại mới được sử dụng điểm tích lũy. |
| `50306` | `trg_DonGiat_ToanVenNghiepVu`, `trg_DonGiatB2B_ToanVen` | Đơn doanh nghiệp B2B áp dụng chiết khấu theo hợp đồng, không cộng dồn mã giảm giá lẻ hoặc điểm tích lũy. |
| `50330` | `trg_HopDongB2B_BaoVeKhachHang` | Hợp đồng B2B chỉ được ký với khách hàng có phân loại Doanh nghiệp B2B. |
| `50970` | `trg_ChiTietDonGiat_BaoVeGiaLichSu` | Không được sửa đơn giá hoặc giá sàn lịch sử của dòng đơn giặt. |
| `50971` | `trg_DonGiat_ToanVenNghiepVu`, `trg_DonGiatB2B_ToanVen`, `trg_HopDongB2B_BaoVeKhachHang` | Khách hàng hoặc trạng thái ghi nợ/khách hàng đơn không khớp hợp đồng B2B (mỗi ngữ cảnh có câu thông điệp riêng). |
| `50972` | `trg_DonGiatB2B_ToanVen` | Phải gắn hợp đồng B2B trước khi lập chi tiết đơn giặt / Không được thay đổi hoặc gỡ hợp đồng của đơn đã có chi tiết hoặc đang ghi nợ B2B. |
| `50973` | `trg_ChiTietBangKeB2B_ToanVen`, `trg_BangKeB2B_BaoVeHopDong` | Đơn giặt và bảng kê công nợ phải thuộc cùng một hợp đồng B2B / Không được đổi hợp đồng của bảng kê đã chứa đơn giặt. |
| `50974` | `trg_ChiTietBangKeB2B_ToanVen` | Không được sửa hoặc xóa liên kết đơn đã chốt vào bảng kê công nợ B2B. |
| `50975` | `trg_BangKeB2B_BaoVeHopDong` | Không được hoàn tác hoặc thay đổi số tiền của bảng kê công nợ B2B đã thanh toán. |
| `50977` | `trg_DichVu_BaoVeNhomLichSu` | Không được đổi nhóm hoặc đơn vị tính của dịch vụ đã có đơn lịch sử. |
| `50978` | `trg_ChiTietDonGiat_BaoVeGiaLichSu` | Không được thêm chi tiết vào đơn đã chốt bảng kê B2B / Không được thay đổi chi tiết đơn đã chốt bảng kê B2B. |

**Tổng kết chương.** Mười lăm trigger trong `04_triggers.sql` hợp thành một mạng lưới gồm bốn cụm bảo vệ liên kết với nhau: (i) **cụm chứng từ & giá lịch sử** giữ cho con số trên đơn cũ bất biến; (ii) **cụm ca làm việc & B2B** khóa sổ tiền, khóa hợp đồng, khóa bảng kê công nợ; (iii) **cụm kho & bồi thường** tự động cập nhật tồn kho và chặn trần 10 lần; (iv) **cụm đồ tồn 3 lớp** kiểm soát quyền Chủ tiệm và bằng chứng liên hệ trước khi thanh lý. Bốn nguyên tắc kỹ thuật — xử lý theo tập hợp trên `inserted`/`deleted`, `SET NOCOUNT ON`, đọc người thao tác từ `SESSION_CONTEXT`, và `THROW 50xxx` sau `ROLLBACK` — được áp dụng nhất quán ở cả 15 trigger, bảo đảm hệ thống còn đứng vững ngay cả khi một ai đó chạy SQL trực tiếp vào CSDL.

---

## Chương 8: Hệ Thống 59 Stored Procedures & Cơ Chế Giao Dịch Đồng Thời

### 8.1 Kiến trúc giao dịch an toàn & Kiểm soát đồng thời trong T-SQL

Trong kiến trúc **T-SQL-First** của EVO Laundry, toàn bộ 59 Stored Procedures (`database/05_stored_procedures.sql`) đóng vai trò là **cổng ghi duy nhất (Single Write Gateway)** thay cho thao tác `INSERT/UPDATE/DELETE` trực tiếp từ tầng ứng dụng. Nhờ tập trung toàn bộ quy trình ghi vào tầng CSDL, mọi giao dịch nghiệp vụ (lập đơn, cân sau giặt, áp voucher, đổi điểm, thu tiền, mở/chốt ca, nhận lượt ship, quy tiền COD, duyệt kho, chốt bảng kê B2B, thanh lý 3 lớp, chi trả lương) đều đạt trọn vẹn 4 tính chất **ACID** và chống chịu tranh chấp đồng thời (concurrency race conditions).

Mọi thủ tục ghi dữ liệu trong `05_stored_procedures.sql` tuân thủ nhất quán 6 nguyên tắc thiết kế chuẩn mực:

1. **Khung xử lý giao dịch nguyên tử (`SET XACT_ABORT ON` + `TRY...CATCH`):** Luôn khai báo `SET NOCOUNT ON; SET XACT_ABORT ON;` ở đầu thủ tục để đảm bảo khi phát sinh bất kỳ lỗi hệ thống hoặc lỗi nghiệp vụ `THROW 50xxx` nào, SQL Server lập tức đánh dấu giao dịch không thể commit và rơi vào nhánh `CATCH` thực thi `IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION; THROW;` — tuyệt đối không để lại dữ liệu ghi dở dang hoặc giao dịch treo (dangling transaction).
2. **Truy vết danh tính người thao tác qua `SESSION_CONTEXT`:** Trước khi chạy lệnh ghi làm kích hoạt trigger audit hoặc lọc view RLS, thủ tục gọi `EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;`. Nhờ đó, trigger `trg_DonGiatSay_NhatKyThaoTac` và `trg_YeuCauGiaoNhan_Timeline` luôn ghi chính xác ai là người thực hiện mà không cần truyền thêm cột dư thừa trên mọi bảng.
3. **Khóa bi quan theo thứ tự cố định (`WITH (UPDLOCK, HOLDLOCK)`):** Các thủ tục có rủi ro tranh chấp đồng thời (thu tiền, trừ điểm, dùng mã khuyến mãi, mở ca két, nhận lượt giao nhận, chốt bảng kê B2B, xuất/nhập kho) đều đặt khóa cập nhật phạm vi (`UPDLOCK, HOLDLOCK`) theo **thứ tự khóa chuẩn** (`CALAMVIEC → DONGIATSAY → KHACHHANG → YEUCAUGIAONHAN`) nhằm ngăn chặn đồng thời hai hiểm họa:
   - *Lost Update / Double-Spend:* hai yêu cầu thanh toán đồng thời cùng trừ một số dư điểm hoặc dùng vượt giới hạn lượt mã khuyến mãi.
   - *Deadlock:* các giao dịch song song luôn chiếm khóa theo cùng một thứ tự bảng xác định trước.
4. **Chống tạo trùng theo khóa Idempotency & Chống thu tiền hai lần:** `sp_TiepNhanDonGiat` hỗ trợ `@MaIdempotency` kết hợp `UX_DONGIATSAY_MaIdempotency` để mạng chập chờn gửi lại request cũng không tạo trùng đơn. `sp_ThanhToanDonGiat` khóa và xóa ngay `SoTienThuHo = 0` trên mọi lượt giao chưa hoàn tất để loại trừ hoàn toàn rủi ro thu tiền hai lần (tại quầy và qua COD).
5. **Xử lý đầu vào đa dòng bằng `OPENJSON`:** Các nghiệp vụ gồm nhiều dòng chi tiết (`sp_TiepNhanDonGiat`, `sp_LapDonGiatB2B`, `sp_TaoPhieuNhapVatTu`, `sp_QuyTienThuHoVaoCaTheoLo`) nhận mảng JSON tường minh, giải nén bằng `OPENJSON(...) WITH (...)` và kiểm chứng toàn bộ trong cùng một transaction duy nhất — loại bỏ hoàn toàn tình trạng tạo được phần đầu (header) nhưng thiếu chi tiết (detail).
6. **Mã lỗi nghiệp vụ chuẩn hóa (`THROW 50xxx`):** Thay vì trả về mã lỗi chung chung, 59 thủ tục phát ra hệ thống mã lỗi `50100–50374` có ngữ nghĩa tiếng Việt rõ ràng để tầng Express Backend ánh xạ trực tiếp sang HTTP `400 / 403 / 404 / 409`.

---

### 8.2 Danh mục chi tiết 59/59 Stored Procedures theo 9 nhóm nghiệp vụ

Toàn bộ 59 Stored Procedures trong lược đồ `EVO_Laundry` được chia thành **9 nhóm nghiệp vụ** dưới đây (phủ kín 100% đối tượng từ `_catalog.json`, không bỏ sót bất kỳ thủ tục nào). Ký hiệu cột *Cơ chế*: `TX` = Transaction tường minh, `LOCK` = `UPDLOCK/HOLDLOCK`, `JSON` = `OPENJSON`, `CTX` = `SESSION_CONTEXT`.

#### 8.2.1 Nhóm 1 — Tiếp nhận, xử lý đơn giặt POS & Quản lý khách hàng (8 thủ tục)

Nhóm này quản lý toàn bộ vòng đời đơn giặt lẻ B2C từ lúc tiếp nhận tại quầy (hỗ trợ cả khách có SĐT và khách vãng lai không SĐT), cập nhật vị trí kệ, cân khối lượng sau giặt cho các dòng `Kg`, chuyển trạng thái theo quy trình chặt chẽ, tra cứu theo SĐT/mã QR `MaTraCuu` và quản lý hồ sơ khách hàng.

| STT | Tên Stored Procedure | Tham số chính | Bảng tác động / đọc | Cơ chế & Quy tắc xử lý cốt lõi | Mã lỗi chính | Quyền EXEC |
| :-: | --- | --- | --- | --- | --- | --- |
| 1 | `sp_TiepNhanDonGiat` | `@MaDonGiat`, `@HoTenKhach`, `@SoDienThoaiKhach`, `@DiaChiKhach`, `@ThoiGianHenTra`, `@MaNhanVienLap`, `@ChiTietDichVuJson`, `@YeuCauGiaoNhanJson?`, `@MaIdempotency?` | `NHANVIEN`, `KHACHHANG`, `DONGIATSAY`, `CHITIETDONGIAT`, `YEUCAUGIAONHAN` | `TX, LOCK, JSON, CTX`. Chống lặp theo `@MaIdempotency`; khách có SĐT tự tìm/tạo hồ sơ, khách vãng lai (`SĐT IS NULL`) bắt buộc có tên và tạo `MaKhachHang` riêng (`DiemTichLuy = 0`); snapshot `DonGiaApDung` & `MucGiaToiThieuApDung`; tự sinh token `MaTraCuu` và tùy chọn tạo lượt giao nhận đính kèm. | `50100–50109`, `50143`, `50155`, `50172`, `50174` | Chủ tiệm, NV Quầy (Shipper bị DENY) |
| 2 | `sp_CapNhatKhoiLuongSauGiat` | `@MaDonGiat`, `@MaDichVu`, `@SoLuong`, `@MaNhanVienThucHien` | `DONGIATSAY`, `CHITIETDONGIAT`, `CHITIETBANGKEB2B`, `YEUCAUGIAONHAN`, `SUCOBOITHUONG`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Khóa đơn, chặn sửa nếu đã thanh toán, đã hủy, đã chốt bảng kê B2B hoặc đã lập bồi thường; cập nhật `SoLuong > 0` sau khi cân đồ giặt sấy xong và đồng bộ lại `SoTienThuHo` nếu có lượt giao trả COD chưa hoàn thành. | `50110–50116`, `50120`, `50978` | Chủ tiệm, NV Quầy |
| 3 | `sp_ChuyenTrangThaiDon` | `@MaDonGiat`, `@TrangThaiMoi`, `@MaNhanVienThucHien` | `DONGIATSAY`, `CHITIETDONGIAT`, `THANHLYDOTON`, `DONGIATB2B`, `CHITIETBANGKEB2B`, `YEUCAUGIAONHAN`, `KHUYENMAI` | `TX, LOCK, CTX`. Kiểm tra đồ thị chuyển trạng thái hợp lệ; khóa chuyển `Chờ trả hàng` nếu còn dòng `Kg = 0` (`50121`); cấm trả đồ chưa thanh toán cho khách lẻ B2C (`50122`); khi hủy đơn tự hoàn lượt mã khuyến mãi `SoLuotDaDung`. | `50120–50127` | Chủ tiệm, NV Quầy |
| 4 | `sp_CapNhatViTriKe` | `@MaDonGiat`, `@ViTri`, `@MaNhanVien` | `DONGIATSAY` | `CTX`. Cập nhật vị trí kệ/móc treo (`ViTriLuuTru`, VD: `Kệ A2 - Móc 14`) để nhân viên quầy tìm nhanh khi khách tới lấy đồ. | `50120` | Chủ tiệm, NV Quầy |
| 5 | `sp_TraCuuDonTheoSDT` | `@SoDienThoai` | `vw_DonGiatSay_TongHop` | Truy vấn nhanh toàn bộ đơn giặt thuộc một SĐT khách hàng (phục vụ màn hình POS trả đồ & tra cứu lịch sử tại quầy). | — | Chủ tiệm, NV Quầy |
| 6 | `sp_TraCuuDonTheoMaTraCuu` | `@MaTraCuu` | `DONGIATSAY`, `CHITIETDONGIAT`, `GIAHANLUUKHO`, `DANHGIADICHVU`, `YEUCAUGIAONHAN` | Trả về nhiều tập kết quả (header đơn, dòng dịch vụ, timeline giao nhận, gia hạn lưu kho, đánh giá) từ mã tra cứu QR in trên phiếu K80 (chống đoán tuần tự `MaDonGiat`). | — | Chủ tiệm, NV Quầy |
| 7 | `sp_ThemKhachHang` | `@MaKhachHang`, `@HoTen`, `@SoDienThoai?`, `@DiaChi?`, `@GhiChu?`, `@LoaiKhachHang?`, `@MaSoThue?`, `@Email?`, `@MaNhanVienThucHien` | `KHACHHANG` | `TX, CTX`. Tạo mới hồ sơ khách Cá nhân hoặc Doanh nghiệp, kiểm tra tên không rỗng (`50109`) và không trùng SĐT (`50190`). | `50109`, `50190` | Chủ tiệm, NV Quầy |
| 8 | `sp_CapNhatKhachHang` | `@MaKhachHang`, `@HoTen`, `@SoDienThoai?`, `@DiaChi?`, `@GhiChu?`, `@MaSoThue?`, `@Email?`, `@MaNhanVienThucHien` | `KHACHHANG` | `TX, CTX`. Cập nhật thông tin liên hệ/thuế khách hàng, giữ ràng buộc không trùng SĐT với hồ sơ khác (`50190`). | `50109`, `50190`, `50191` | Chủ tiệm, NV Quầy |

#### 8.2.2 Nhóm 2 — Thanh toán B2C, Điểm thưởng & Quản lý Khuyến mãi (4 thủ tục)

Nhóm này kiểm soát chặt luồng tài chính bán lẻ B2C: áp dụng mã khuyến mãi có giới hạn lượt & khung giờ, đổi điểm thưởng theo yêu cầu (tuyệt đối không tự động trừ), cộng điểm mới sau thanh toán, gắn `MaCaLamViec` đang mở và xóa COD chờ để tránh thu trùng.

| STT | Tên Stored Procedure | Tham số chính | Bảng tác động / đọc | Cơ chế & Quy tắc xử lý cốt lõi | Mã lỗi chính | Quyền EXEC |
| :-: | --- | --- | --- | --- | --- | --- |
| 9 | `sp_ApDungKhuyenMaiChoDon` | `@MaDonGiat`, `@MaCode`, `@MaNhanVienThucHien`, `@ChiApKhiChuaCoMa?` | `DONGIATSAY`, `DONGIATB2B`, `KHUYENMAI`, `CHITIETDONGIAT`, `YEUCAUGIAONHAN`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Khóa đơn và khóa `KHUYENMAI`; chặn áp mã cho đơn B2B (`50306`), kiểm tra hiệu lực ngày/giờ vàng/số lượt/`DonToiThieu`; tính mức giảm theo phần trăm (chặn trần `GiamToiDa`) hoặc số tiền cố định; tăng `SoLuotDaDung` nguyên tử và đồng bộ lại COD. | `50120`, `50306`, `50320–50327` | Chủ tiệm, NV Quầy |
| 10 | `sp_ThanhToanDonGiat` | `@MaDonGiat`, `@PhuongThucThanhToan`, `@MaCaLamViec`, `@MaNhanVienThucHien`, `@DiemSuDung=0`, `@TraDoNgay=0` | `CALAMVIEC`, `NHANVIEN`, `DONGIATSAY`, `DONGIATB2B`, `THANHLYDOTON`, `CHITIETDONGIAT`, `YEUCAUGIAONHAN`, `KHACHHANG` | `TX, LOCK, CTX`. Khóa theo thứ tự chuẩn `CALAMVIEC → DONGIATSAY → KHACHHANG → YEUCAUGIAONHAN`; chỉ nhận `Tiền mặt`/`Chuyển khoản` vào ca `Đang mở`; chặn đơn B2B (`50335`), đơn chưa cân (`50131`), đơn đã thu COD (`50148`); đổi bội số 100 điểm (`50304`, cấm vãng lai `50305`); tích điểm `FLOOR(TongThucThu/1000)` cho khách cá nhân có SĐT; tự đặt `SoTienThuHo = 0` trên lượt giao chưa hoàn tất. | `50120`, `50127`, `50130–50135`, `50148`, `50302–50305`, `50335` | Chủ tiệm, NV Quầy (Shipper bị DENY) |
| 11 | `sp_TaoKhuyenMai` | `@MaKhuyenMai`, `@MaCode`, `@TenChuongTrinh`, `@LoaiGiam`, `@GiaTriGiam`, `@GiamToiDa?`, `@DonToiThieu`, `@GioBatDauApDung?`, `@GioKetThucApDung?`, `@NgayBatDau`, `@NgayKetThuc`, `@GioiHanLuot?`, `@MaChuTiem` | `NHANVIEN`, `KHUYENMAI`, `NHATKYTHAOTAC` | `TX, CTX`. Chỉ Chủ tiệm được tạo chương trình khuyến mãi mới (`50160`), ghi vết nhật ký thao tác. | `50160` | Chỉ Chủ tiệm (NV Quầy bị DENY) |
| 12 | `sp_DoiTrangThaiKhuyenMai` | `@MaKhuyenMai`, `@TrangThaiMoi`, `@MaChuTiem` | `NHANVIEN`, `KHUYENMAI`, `NHATKYTHAOTAC` | `TX, CTX`. Chủ tiệm bật/tạm dừng/kết thúc chương trình khuyến mãi (`Đang áp dụng`, `Tạm dừng`, `Hết hạn`). | `50160`, `50322` | Chỉ Chủ tiệm (NV Quầy bị DENY) |

#### 8.2.3 Nhóm 3 — Ca làm việc, Chấm công 3 ca & Đối soát két tiền mặt (7 thủ tục)

Nhóm này quản lý 3 ca chuẩn (`CA_SANG`, `CA_CHIEU`, `CA_TOI`), cơ chế **promote chấm công → mở két** để không tạo 2 bản ghi trùng ngày/ca, chốt bàn giao ca tự tổng hợp 4 nguồn thu tiền mặt, đối soát hoặc mở lại ca bởi Chủ tiệm và ghi vết nạp/rút két tiền mặt.

| STT | Tên Stored Procedure | Tham số chính | Bảng tác động / đọc | Cơ chế & Quy tắc xử lý cốt lõi | Mã lỗi chính | Quyền EXEC |
| :-: | --- | --- | --- | --- | --- | --- |
| 13 | `sp_MoCaLamViec` | `@MaCaLamViec`, `@MaCa`, `@MaNhanVien`, `@NgayLamViec?`, `@GhiChu?`, `@SoTienDauCa?`, `@SoTienKetKyVong?`, `@ChenhLechDauCa?` | `NHANVIEN`, `CA`, `CALAMVIEC`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Khóa kiểm tra toàn tiệm không có ca nào `Đang mở` (`50043`); nếu nhân viên đã chấm công (`Không giữ két`) trong cùng ngày & ca thì **promote** chính dòng đó sang `Đang mở` (bảo toàn `GioVao` gốc), ngược lại chèn mới và tự chấm công `Đúng giờ`/`Đi trễ` (ngưỡng 5 phút). | `50043`, `50155`, `50165`, `50166` | Chủ tiệm, NV Quầy |
| 14 | `sp_ChotVaBanGiaoCa` | `@MaCaLamViec`, `@SoTienThucNhan`, `@MaNhanVienThucHien`, `@GhiChu?`, `@SoTienDauCa?` | `CALAMVIEC`, `NHANVIEN`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Khóa ca đang mở, chốt snapshot `SoTienTheoSo` từ `vw_DoiSoatCaLamViec` (đủ 4 nguồn tiền mặt), lưu `SoTienThucNhan` kiểm đếm thực tế, tự động ghi `GioRa = SYSDATETIME()` và chuyển trạng thái `Đã chốt ca`. | `50133`, `50161–50163` | Chủ tiệm, NV Quầy |
| 15 | `sp_DoiSoatCaChuTiem` | `@MaCaLamViec`, `@MaChuTiem`, `@GhiChu?` | `NHANVIEN`, `CALAMVIEC`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Chủ tiệm xác nhận đã kiểm đếm & khớp sổ ca (`Đã đối soát`), khóa vĩnh viễn ca khỏi sửa đổi thông thường. | `50160`, `50161`, `50164` | Chỉ Chủ tiệm (NV Quầy bị DENY) |
| 16 | `sp_MoLaiCaChuTiem` | `@MaCaLamViec`, `@MaChuTiem`, `@LyDo` | `NHANVIEN`, `CALAMVIEC`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Chỉ Chủ tiệm được mở lại ca đã chốt khi chưa có ca khác đang mở (`50043`), bắt buộc ghi lý do vào `NHATKYTHAOTAC`. | `50043`, `50160`, `50164` | Chỉ Chủ tiệm (NV Quầy bị DENY) |
| 17 | `sp_CapNhatKetTienMat` | `@LoaiThaoTac`, `@SoTien`, `@SoDuTruoc`, `@SoDuSau`, `@LyDo`, `@MaChuTiem` | `NHANVIEN`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Chủ tiệm ghi nhận nghiệp vụ điều chỉnh/rút quỹ/bổ sung tiền lẻ két tiền mặt vào sổ kiểm toán có kiểm tra số dư hợp lệ. | `50160`, `50167–50169` | Chỉ Chủ tiệm (NV Quầy bị DENY) |
| 18 | `sp_ChamCongVaoCa` | `@MaCaLamViec`, `@MaCa`, `@MaNhanVien`, `@NgayLamViec?`, `@GhiChu?` | `NHANVIEN`, `CA`, `CALAMVIEC` | `TX, LOCK, CTX`. Nhân viên quầy hoặc Shipper chấm công vào ca (`TrangThaiChotCa = N'Không giữ két'`), tự so sánh với `CA.GioBatDau` (trễ > 5 phút ghi `Đi trễ`), chặn chấm công trùng ca trong ngày (`50360`). | `50155`, `50165`, `50360` | Chủ tiệm, NV Quầy, Shipper |
| 19 | `sp_ChamCongRaCa` | `@MaCaLamViec`, `@MaNhanVienThucHien`, `@GhiChu?` | `CALAMVIEC`, `NHANVIEN`, `CA` | `TX, LOCK, CTX`. Ghi nhận `GioRa = SYSDATETIME()` cho chính nhân viên (hoặc Chủ tiệm), chặn ra ca trước giờ vào hoặc ra ca 2 lần (`50361–50363`). | `50161`, `50361–50363` | Chủ tiệm, NV Quầy, Shipper |

#### 8.2.4 Nhóm 4 — Giao nhận 2 chiều, Điều phối Shipper & Quy tiền thu hộ COD (5 thủ tục)

Nhóm này vận hành hai chiều `Lấy đồ tận nơi` và `Giao trả tận nơi`, kết hợp khóa nguyên tử khi Shipper tự nhận lượt trên pool `vw_LuotGiaoNhanChoNhan`, kiểm soát trạng thái giao nhận kèm lý do thất bại/hẹn lại, và quy tiền COD theo từng lượt hoặc theo lô vào két ca đang mở.

| STT | Tên Stored Procedure | Tham số chính | Bảng tác động / đọc | Cơ chế & Quy tắc xử lý cốt lõi | Mã lỗi chính | Quyền EXEC |
| :-: | --- | --- | --- | --- | --- | --- |
| 20 | `sp_TaoYeuCauGiaoNhan` | `@MaYeuCauGiaoNhan`, `@MaDonGiat`, `@LoaiLuot`, `@DiaChiLayGiao`, `@SoDienThoaiNhan`, `@ThoiGianHen`, `@PhiGiaoNhan=20000`, `@MaNhanVienShipper?`, `@ThuHoTienDon=0`, `@GhiChu?`, `@MaNhanVienThucHien`, `@TraKetQua=1` | `DONGIATSAY`, `THANHLYDOTON`, `YEUCAUGIAONHAN`, `NHANVIEN` | `TX, LOCK, CTX`. Kiểm tra đơn hợp lệ, chưa hủy/thanh lý; mặc định phí `20.000đ/lượt`; nếu đơn đã thanh toán tự đặt `SoTienThuHo = 0` (chống thu 2 lần); tự gán trạng thái `Đã điều phối` nếu chỉ định Shipper hoặc `Chờ điều phối` vào pool chung. | `50107`, `50120`, `50141`, `50143`, `50172`, `50174` | Chủ tiệm, NV Quầy |
| 21 | `sp_NhanLuotGiaoNhan` | `@MaYeuCauGiaoNhan`, `@MaNhanVienThucHien` | `NHANVIEN`, `YEUCAUGIAONHAN`, `DONGIATSAY`, `THANHLYDOTON` | `TX, LOCK, CTX`. **Claim nguyên tử**: Shipper đang làm việc khóa đơn và thực thi `UPDATE ... WHERE MaNhanVien IS NULL AND TrangThaiGiaoNhan = N'Chờ điều phối'`; nếu `@@ROWCOUNT = 0` ném `50172` chống 2 Shipper giành cùng 1 lượt. | `50171`, `50172` | Chủ tiệm, Shipper |
| 22 | `sp_CapNhatTrangThaiGiaoNhan` | `@MaYeuCauGiaoNhan`, `@TrangThaiMoi`, `@MaNhanVienThucHien`, `@MaShipperPhanCong?`, `@GhiChu?`, `@SoTuiNhan?`, `@GhiChuBanGiao?`, `@LyDoThatBai?`, `@ThoiGianHenLaiDeXuat?`, `@XacNhanDaThuCOD=0` | `NHANVIEN`, `YEUCAUGIAONHAN`, `DONGIATSAY`, `THANHLYDOTON` | `TX, LOCK, CTX`. Chống IDOR: Shipper chỉ được cập nhật lượt đang phân công cho chính mình (`50171`); kích hoạt trigger `trg_YeuCauGiaoNhan_Timeline` ghi lịch sử vào `LICHSUGIAONHAN`; khi giao trả thành công tự cập nhật đơn sang `Đã trả hàng` (nếu đã thanh toán hoặc đã xác nhận thu COD). | `50107`, `50155`, `50170–50174` | Chủ tiệm, NV Quầy, Shipper |
| 23 | `sp_QuyTienThuHoVaoCa` | `@MaYeuCauGiaoNhan`, `@MaCaLamViec`, `@MaNhanVienThucHien`, `@TraKetQua=1` | `CALAMVIEC`, `NHANVIEN`, `YEUCAUGIAONHAN`, `DONGIATSAY`, `KHACHHANG`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Nhân viên quầy/Chủ tiệm xác nhận nhận tiền mặt COD từ Shipper vào ca `Đang mở`; đánh dấu `MaCaThuHoiCOD`, `ThoiDiemThuHoiCOD`, cập nhật đơn thành `Đã thanh toán` (`Tiền mặt`), cộng điểm tích lũy khách có SĐT; đảm bảo COD chỉ cộng đúng 1 lần vào két. | `50130`, `50132`, `50133`, `50170`, `50175` | Chủ tiệm, NV Quầy (Shipper bị DENY) |
| 24 | `sp_QuyTienThuHoVaoCaTheoLo` | `@DanhSach` (JSON array), `@MaCaLamViec`, `@MaNhanVienThucHien` | `CALAMVIEC`, `YEUCAUGIAONHAN` (gọi nội bộ `sp_QuyTienThuHoVaoCa`) | `TX, LOCK, JSON`. Cho phép quầy tất toán nhiều lượt COD của Shipper trong cùng một giao dịch nguyên tử (all-or-nothing): chỉ cần 1 lượt lỗi toàn bộ lô sẽ rollback sạch. | `50107`, `50132`, `50175` | Chủ tiệm, NV Quầy (Shipper bị DENY) |

#### 8.2.5 Nhóm 5 — Kho vật tư, Nhà cung cấp & Sự cố bồi thường (8 thủ tục)

Nhóm này triển khai quy trình kiểm soát kép (Dual Control): nhân viên quầy được lập phiếu nhập nháp, xuất vật tư sử dụng hàng ngày và lập hồ sơ sự cố ban đầu; nhưng chỉ **Chủ tiệm** mới được duyệt nhập kho (cộng tồn thực tế), hủy phiếu nhập, thêm danh mục vật tư mới và duyệt mức bồi thường sự cố.

| STT | Tên Stored Procedure | Tham số chính | Bảng tác động / đọc | Cơ chế & Quy tắc xử lý cốt lõi | Mã lỗi chính | Quyền EXEC |
| :-: | --- | --- | --- | --- | --- | --- |
| 25 | `sp_TaoPhieuNhapVatTu` | `@MaPhieuNhap`, `@MaNhaCungCap`, `@ChiTietNhapJson`, `@MaNhanVienThucHien` | `PHIEUNHAPVATTU`, `CHITIETPHIEUNHAP`, `NHATKYTHAOTAC` | `TX, JSON, CTX`. Lập phiếu nhập ở trạng thái `Chờ duyệt` kèm danh sách vật tư JSON (tối thiểu 1 dòng hợp lệ, `50011`), chưa cộng tồn kho cho đến khi Chủ tiệm duyệt. | `50011`, `50185` | Chủ tiệm, NV Quầy |
| 26 | `sp_DuyetPhieuNhapVatTu` | `@MaPhieuNhap`, `@MaChuTiem` | `NHANVIEN`, `PHIEUNHAPVATTU`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Chỉ Chủ tiệm được duyệt (`50160`); chuyển trạng thái `Chờ duyệt → Đã nhập kho`, kích hoạt trigger `trg_PhieuNhap_CapNhatTonKho` tự động cộng `SoLuongTon` trong `VATTU`. | `50160`, `50186`, `50187` | Chỉ Chủ tiệm (NV Quầy & Shipper bị DENY) |
| 27 | `sp_HuyPhieuNhapVatTu` | `@MaPhieuNhap`, `@MaChuTiem` | `NHANVIEN`, `PHIEUNHAPVATTU`, `NHATKYTHAOTAC` | `TX, CTX`. Chỉ Chủ tiệm được hủy phiếu nhập đang `Chờ duyệt` (phiếu `Đã nhập kho` bị trigger khóa cứng `50010`). | `50160`, `50187` | Chỉ Chủ tiệm (NV Quầy bị DENY) |
| 28 | `sp_GhiNhanSuDungVatTu` | `@MaLanSuDung`, `@MaVatTu`, `@SoLuongXuatDung`, `@MaNhanVienThucHien` | `SUDUNGVATTU` | `TX, CTX`. Ghi nhận xuất dùng nước giặt/xả/túi bọc; trigger `trg_SuDungVatTu_KhauTruTonKho` tự trừ tồn và chặn âm kho (`50020`). | `50020` (từ trigger) | Chủ tiệm, NV Quầy |
| 29 | `sp_ThemVatTuMoi` | `@MaVatTu`, `@TenVatTu`, `@DonViTinh`, `@SoLuongTon`, `@MucTonToiThieu`, `@MaChuTiem` | `NHANVIEN`, `VATTU` | `TX, CTX`. Chủ tiệm khai báo mã vật tư mới và ngưỡng cảnh báo tồn kho tối thiểu. | `50160` | Chỉ Chủ tiệm (NV Quầy bị DENY) |
| 30 | `sp_ThemNhaCungCap` | `@MaNhaCungCap`, `@TenNhaCungCap`, `@SoDienThoai`, `@DiaChi`, `@GhiChu?`, `@MaNhanVienThucHien` | `NHACUNGCAP` | `TX, CTX`. Thêm nhà cung cấp vật tư mới (nhà phân phối hóa chất, bao bì tại Huế). | — | Chủ tiệm, NV Quầy |
| 31 | `sp_LapHoSoSuCoBoiThuong` | `@MaSuCo`, `@MaDonGiat`, `@HangMucHuHong`, `@MoTaNguyenNhan`, `@MucTienBoiThuong`, `@MaNhanVienThucHien` | `SUCOBOITHUONG`, `NHATKYTHAOTAC` | `TX, CTX`. Lập biên bản sự cố rách/lem màu/thất lạc ở trạng thái `Chờ xử lý`; trigger `trg_SuCoBoiThuong_GioiHan10Lan` lập tức chặn nếu tổng bồi thường vượt 10× tiền dịch vụ (`50030`) hoặc đơn chưa cân (`50031`). | `50030`, `50031` (từ trigger) | Chủ tiệm, NV Quầy |
| 32 | `sp_XuLySuCoBoiThuong` | `@MaSuCo`, `@TrangThaiMoi`, `@MucTienDieuChinh?`, `@MaChuTiem` | `NHANVIEN`, `SUCOBOITHUONG`, `NHATKYTHAOTAC` | `TX, CTX`. Chỉ Chủ tiệm phê duyệt (`Đã bồi thường` / `Từ chối`) và điều chỉnh mức bồi thường cuối cùng (vẫn chịu trần 10× từ trigger). | `50160`, `50180`, `50181` | Chỉ Chủ tiệm (NV Quầy bị DENY) |

#### 8.2.6 Nhóm 6 — Đồ tồn quá hạn 3 lớp, Gia hạn lưu kho & Kệ 2hand (6 thủ tục)

Nhóm này bảo vệ tài sản khách hàng theo cơ chế 3 lớp (ghi nhận liên hệ đa ngày → gia hạn lưu kho có thu phí `5.000đ/tuần` → thanh lý sau 365 ngày) và tách bạch rạch ròi thời điểm *niêm yết Kệ 2hand* (chưa ghi doanh thu) với thời điểm *chốt bán thực thu* (ghi nhận doanh thu két & P&L).

| STT | Tên Stored Procedure | Tham số chính | Bảng tác động / đọc | Cơ chế & Quy tắc xử lý cốt lõi | Mã lỗi chính | Quyền EXEC |
| :-: | --- | --- | --- | --- | --- | --- |
| 33 | `sp_GhiNhanLienHeQuaHan` | `@MaDonGiat`, `@KenhLienHe`, `@KetQuaLienHe`, `@GhiChu?`, `@MaNhanVienThucHien`, `@ThoiDiemLienHe?` | `DONGIATSAY`, `NHATKYTHAOTAC` | `TX, CTX`. Lưu vết mỗi lần gọi điện/Zalo/SMS nhắc khách lấy đồ quá hạn vào `NHATKYTHAOTAC` (cơ sở dữ liệu bằng chứng cho quy tắc đủ 3 ngày liên hệ khác nhau của lớp 3). | `50270` | Chủ tiệm, NV Quầy |
| 34 | `sp_GiaHanLuuKho` | `@MaGiaHan`, `@MaDonGiat`, `@TuNgay`, `@DenNgay`, `@PhiLuuKho?`, `@PhuongThucThanhToan?`, `@TrangThaiThanhToan?`, `@KenhYeuCau?`, `@MaCaLamViec?`, `@MaNhanVienThucHien`, `@GhiChu?` | `CALAMVIEC`, `NHANVIEN`, `DONGIATSAY`, `THANHLYDOTON`, `GIAHANLUUKHO`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Tạo kỳ gia hạn cho đơn chưa trả/chưa thanh lý; nếu không truyền `@PhiLuuKho` tự tính bằng `fn_TinhPhiLuuKho`; nếu thu ngay phải gắn ca đang mở. | `50127`, `50132`, `50133`, `50271`, `50272` | Chủ tiệm, NV Quầy |
| 35 | `sp_XacNhanThanhToanGiaHanLuuKho` | `@MaGiaHan`, `@PhuongThucThanhToan`, `@MaNhanVienThucHien`, `@MaCaLamViec`, `@GhiChu?` | `CALAMVIEC`, `NHANVIEN`, `GIAHANLUUKHO`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Xác nhận thu tiền phí lưu kho (tiền mặt hoặc chuyển khoản) vào ca đang mở, cập nhật trạng thái `Đã thanh toán` và đưa vào `vw_DoiSoatCaLamViec`. | `50132`, `50133`, `50135`, `50273`, `50274` | Chủ tiệm, NV Quầy (Shipper bị DENY) |
| 36 | `sp_XuLyThanhLyDoTon` | `@MaThanhLy`, `@MaDonGiat`, `@HinhThucXuLy`, `@MoTaDoTon`, `@GiaNiemYet?`, `@TieuDeCongKhai?`, `@MoTaCongKhai?`, `@TinhTrangDo?`, `@MaChuTiem`, `@GhiChu?` | `NHANVIEN`, `DONGIATSAY`, `THANHLYDOTON`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Chỉ Chủ tiệm được thực hiện (`50280`); trigger `trg_ThanhLyDoTon_KiemTraDieuKien3Lop` khóa cứng điều kiện > 365 ngày + hết gia hạn + đủ 3 ngày liên hệ khác nhau hoặc khách bỏ đồ (`50281`). Niêm yết Kệ 2hand chưa cộng doanh thu. | `50120`, `50280`, `50281` | Chỉ Chủ tiệm (NV Quầy & Shipper bị DENY) |
| 37 | `sp_ChotBanKe2Hand` | `@MaThanhLy`, `@MaNhanVien`, `@PhuongThucThanhToan`, `@MaCaLamViec`, `@GiaThanhLy?` | `NHANVIEN`, `CALAMVIEC`, `THANHLYDOTON` | `TX, LOCK, CTX`. Nhân viên quầy/Chủ tiệm chốt bán món hàng đang `Đang mở bán` trên Kệ 2hand; lưu `GiaThanhLy`, `ThoiDiemBan`, gắn ca đang mở để tự động cộng vào đối soát két & P&L tháng bán. | `50107`, `50132`, `50155`, `50282` | Chủ tiệm, NV Quầy |
| 38 | `sp_GoNiemYetKe2Hand` | `@MaThanhLy`, `@MaNhanVien`, `@HinhThucXuLy` | `NHANVIEN`, `THANHLYDOTON` | `TX, LOCK, CTX`. Chỉ Chủ tiệm được gỡ món hàng chưa bán khỏi Kệ 2hand công khai (VD: chuyển `Quyên góp` hoặc `Hủy bỏ`). | `50107`, `50280`, `50282` | Chỉ Chủ tiệm |

#### 8.2.7 Nhóm 7 — Hợp đồng B2B, Đại diện đối tác & Bảng kê công nợ (6 thủ tục)

Nhóm này phục vụ 10 khách hàng doanh nghiệp tại TP. Huế (khách sạn, spa, homestay, nhà hàng): quản lý hợp đồng chiết khấu & hạn mức công nợ, phân quyền danh sách đại diện B2B chống IDOR, lập đơn ghi nợ B2B có khóa hạn mức (Chủ tiệm được duyệt vượt hạn mức), chốt bảng kê định kỳ và tất toán dứt điểm 1 lần.

| STT | Tên Stored Procedure | Tham số chính | Bảng tác động / đọc | Cơ chế & Quy tắc xử lý cốt lõi | Mã lỗi chính | Quyền EXEC |
| :-: | --- | --- | --- | --- | --- | --- |
| 39 | `sp_TaoHopDongB2B` | `@MaHopDong`, `@MaKhachHang`, `@SoHopDong`, `@TenDonVi`, `@LoaiDoiTac`, `@NguoiDaiDien`, `@SoDienThoaiLienHe`, `@TyLeChietKhau`, `@ChuKyDoiSoat`, `@NgayChotSo`, `@HanMucCongNo`, `@NgayBatDau`, `@NgayKetThuc`, `@GhiChu?`, `@MaChuTiem` | `NHANVIEN`, `HOPDONGB2B`, `NHATKYTHAOTAC` | `TX, CTX`. Chỉ Chủ tiệm ký mới hợp đồng B2B cho khách loại `Doanh nghiệp`, quy định tỷ lệ chiết khấu và hạn mức công nợ tối đa. | `50160` | Chỉ Chủ tiệm (NV Quầy bị DENY) |
| 40 | `sp_CapNhatHopDongB2B` | `@MaHopDong`, `@TyLeChietKhau?`, `@HanMucCongNo?`, `@NgayKetThuc?`, `@TrangThaiHopDong?`, `@GhiChu?`, `@MaChuTiem` | `NHANVIEN`, `HOPDONGB2B`, `NHATKYTHAOTAC` | `TX, CTX`. Chủ tiệm điều chỉnh chiết khấu, gia hạn ngày kết thúc, tăng/giảm hạn mức hoặc tạm ngưng hợp đồng B2B. | `50160`, `50331` | Chỉ Chủ tiệm (NV Quầy bị DENY) |
| 41 | `sp_LuuDaiDienB2B` | `@MaHopDong`, `@MaDaiDien`, `@MaNhanVien`, `@ThaoTac` (`I`/`U`/`D`), `@HoTen?`, `@SoDienThoai?` | `NHANVIEN`, `HOPDONGB2B`, `DAIDIENB2B`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Chủ tiệm cấp mới (`I`), sửa (`U`) hoặc thu hồi (`D` → `Đã thu hồi`) tài khoản đại diện đối tác B2B, làm nguồn sự thật xác thực chống IDOR trên Cổng khách hàng. | `50155`, `50331` | Chỉ Chủ tiệm |
| 42 | `sp_LapDonGiatB2B` | `@MaDonGiat`, `@MaHopDong`, `@ThoiGianHenTra`, `@GhiChuDon?`, `@MaNhanVienLap`, `@ChiTietDichVuJson`, `@YeuCauGiaoNhanJson?`, `@DuyetVuotHanMuc=0` | `NHANVIEN`, `HOPDONGB2B`, `DONGIATSAY`, `DONGIATB2B`, `CHITIETDONGIAT`, `YEUCAUGIAONHAN` | `TX, LOCK, JSON, CTX`. Khóa hợp đồng B2B; kiểm tra hợp đồng `Đang hiệu lực` (`50333`); tự động áp chiết khấu vào snapshot `DonGiaApDung = ROUND(DonGiaNiemYet * (1 - TyLeChietKhau/100), 0)`; kiểm tra công nợ dự kiến so với `HanMucCongNo` (`50332`, chỉ Chủ tiệm được truyền `@DuyetVuotHanMuc = 1`); liên kết đơn vào `DONGIATB2B` ở trạng thái `Ghi nợ B2B`. | `50100`, `50102`, `50155`, `50160`, `50331–50333` | Chủ tiệm, NV Quầy |
| 43 | `sp_ChotBangKeCongNoB2B` | `@MaBangKe`, `@MaHopDong`, `@TuNgay`, `@DenNgay`, `@HanThanhToan`, `@MaChuTiem`, `@GhiChu?` | `NHANVIEN`, `HOPDONGB2B`, `BANGKECONGNOB2B`, `CHITIETBANGKEB2B`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Chủ tiệm gom toàn bộ đơn B2B đã cân đủ khối lượng trong kỳ `[TuNgay, DenNgay]` chưa thuộc bảng kê nào (`50334` nếu kỳ không có đơn), tính snapshot `SoDonTrongKy`, `TongTienDichVu`, `TongPhiGiaoNhan` và liên kết vào `CHITIETBANGKEB2B`. | `50160`, `50331`, `50334` | Chỉ Chủ tiệm (NV Quầy bị DENY) |
| 44 | `sp_ThanhToanBangKeB2B` | `@MaBangKe`, `@PhuongThucThanhToan`, `@MaNhanVienThu`, `@MaCaLamViec?`, `@GhiChu?` | `CALAMVIEC`, `NHANVIEN`, `BANGKECONGNOB2B`, `DONGIATSAY`, `CHITIETBANGKEB2B`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Tất toán dứt điểm 1 lần toàn bộ bảng kê B2B (`Tiền mặt` bắt buộc gắn ca mở, hoặc `Chuyển khoản`); đồng bộ toàn bộ đơn thuộc `CHITIETBANGKEB2B` sang `Đã thanh toán` và ghi nhận doanh thu B2B trên P&L tháng thanh toán. | `50132`, `50133`, `50135`, `50336`, `50337` | Chủ tiệm, NV Quầy |

#### 8.2.8 Nhóm 8 — Tài chính, Chi phí vận hành, Cấu hình & Chi trả lương động (4 thủ tục)

Nhóm này thuộc quyền quản trị độc quyền của Chủ tiệm nhằm kiểm soát chi phí điện/nước/mặt bằng/bảo trì và chi trả lương động hàng tháng (kết nối thẳng từ `vw_BangLuongThang` sang `CHIPHIVANHANH` để phản ánh trung thực lên `vw_BaoCaoPnLThang`).

| STT | Tên Stored Procedure | Tham số chính | Bảng tác động / đọc | Cơ chế & Quy tắc xử lý cốt lõi | Mã lỗi chính | Quyền EXEC |
| :-: | --- | --- | --- | --- | --- | --- |
| 45 | `sp_GhiNhanChiPhiVanHanh` | `@MaChiPhi`, `@NhomChiPhi`, `@TenKhoanChi`, `@SoTien`, `@NgayChi`, `@PhuongThucChi`, `@SoChungTu?`, `@GhiChu?`, `@MaChuTiem` | `NHANVIEN`, `CHIPHIVANHANH`, `NHATKYTHAOTAC` | `TX, CTX`. Chủ tiệm hạch toán khoản chi vận hành (Điện, Nước, Mặt bằng, Bảo trì, Marketing, Khác) kèm số chứng từ và audit log. | `50160` | Chỉ Chủ tiệm (NV Quầy bị DENY) |
| 46 | `sp_XoaChiPhiVanHanh` | `@MaChiPhi`, `@MaChuTiem` | `NHANVIEN`, `CHIPHIVANHANH`, `NHATKYTHAOTAC` | `TX, CTX`. Chủ tiệm xóa khoản chi nhập nhầm (`50350` nếu không tồn tại) và ghi vết đầy đủ chi tiết khoản đã xóa. | `50160`, `50350` | Chỉ Chủ tiệm (NV Quầy bị DENY) |
| 47 | `sp_CapNhatCauHinhLuong` | `@MaNhanVien`, `@LuongCoBan`, `@DonGiaMoiCa`, `@TyLeHoaHongDon`, `@HoaHongMoiLuotShip`, `@MaChuTiem` | `NHANVIEN`, `NHATKYTHAOTAC` | `TX, CTX`. Chủ tiệm cập nhật bộ 4 tham số tính lương động cho nhân viên; thay đổi áp dụng ngay vào công thức tính `vw_BangLuongThang`. | `50155`, `50160` | Chỉ Chủ tiệm (NV Quầy bị DENY) |
| 48 | `sp_ChiTraLuongThang` | `@Nam`, `@Thang`, `@MaNhanVien`, `@MaChuTiem`, `@PhuongThucChi?`, `@ThuongThem=0`, `@PhatThem=0`, `@NgayChi?`, `@GhiChu?` | `NHANVIEN`, `CHIPHIVANHANH`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Khóa kiểm tra chống chi lương trùng 2 lần cho cùng `(MaNhanVien, Thang, Nam)` bằng khóa chứng từ `LUONG_YYYYMM_<MaNV>` (`50372`); đọc lương tính động từ `vw_BangLuongThang`, cộng `@ThuongThem`, trừ `@PhatThem` và tạo phiếu chi `NhomChiPhi = N'Lương nhân viên'` vào `CHIPHIVANHANH`. | `50160`, `50370–50374` | Chỉ Chủ tiệm (NV Quầy & Shipper bị DENY) |

#### 8.2.9 Nhóm 9 — Cổng Khách hàng `/portal`, Đặt lịch online, Đánh giá & Danh mục quản trị (11 thủ tục)

Nhóm này tập hợp các thủ tục phục vụ trải nghiệm tự phục vụ của khách hàng trên không gian `customer` (đặt lịch lấy đồ, tự hủy lịch chống IDOR, yêu cầu giao trả từ mã QR `MaTraCuu`, quản lý sổ địa chỉ 1-N, gửi đánh giá sao) cùng 5 thủ tục quản trị danh mục dịch vụ và nhân sự của Chủ tiệm.

| STT | Tên Stored Procedure | Tham số chính | Bảng tác động / đọc | Cơ chế & Quy tắc xử lý cốt lõi | Mã lỗi chính | Quyền EXEC |
| :-: | --- | --- | --- | --- | --- | --- |
| 49 | `sp_TaoDatLichOnline` | `@MaDatLich`, `@HoTenKhach`, `@SoDienThoai`, `@DiaChiLayDo`, `@ThoiGianHenLay`, `@NhomDichVuDuKien?`, `@GhiChu?` | `DATLICHONLINE` | `TX`. Ghi nhận yêu cầu đặt lịch lấy đồ từ trang `/book` ở trạng thái `Chờ xác nhận`. | — | Cổng khách hàng / Chủ tiệm |
| 50 | `sp_XacNhanDatLichOnline` | `@MaDatLich`, `@TrangThaiMoi`, `@MaNhanVienXuLy`, `@MaDonGiatMoi?`, `@ChiTietDichVuJson?`, `@ThoiGianHenTra?`, `@MaShipperLayDo?`, `@GhiChu?` | `DATLICHONLINE` (có thể gọi nội bộ `sp_TiepNhanDonGiat`) | `TX, LOCK, CTX`. Nhân viên quầy xác nhận hoặc từ chối lịch đặt online; khi chuyển thành đơn chính thức sẽ tạo đồng thời đơn giặt và lượt lấy đồ tận nơi liên kết qua `DATLICHONLINE.MaDonGiat`. | `50310–50313` | Chủ tiệm, NV Quầy |
| 51 | `sp_HuyDatLichOnlineKhachHang` | `@MaDatLich`, `@SoDienThoai`, `@MaKhachHang`, `@LyDoHuy?` | `DATLICHONLINE`, `KHACHHANG` | `TX, LOCK`. **Chống IDOR**: chỉ cho phép hủy khi lịch đặt khớp đồng thời `@MaDatLich`, `@SoDienThoai` và tồn tại hồ sơ `KHACHHANG(@MaKhachHang, @SoDienThoai)`, đồng thời đang ở trạng thái `Chờ xác nhận` (`50311`). | `50310`, `50311` | Cổng khách hàng (OTP) / Chủ tiệm |
| 52 | `sp_YeuCauGiaoTraPortal` | `@MaTraCuu`, `@MaYeuCau`, `@DiaChi`, `@SoDienThoai`, `@ThoiGianHen` | `DONGIATSAY`, `THANHLYDOTON`, `DONGIATB2B`, `YEUCAUGIAONHAN` | `TX, LOCK`. Khách hàng từ trang tra cứu `/track` dùng mã QR `MaTraCuu` yêu cầu tạo lượt `Giao trả tận nơi` cho đơn đã sẵn sàng trả (tự gọi quy tắc tính phí & COD). | `50120` | Cổng khách hàng / Chủ tiệm |
| 53 | `sp_LuuSoDiaChiKhachHang` | `@MaKhachHang`, `@SoDienThoai`, `@MaDiaChi`, `@ThaoTac` (`I`/`U`/`D`), `@Nhan?`, `@DiaChi?`, `@GhiChu?`, `@CoGhiChu?`, `@MacDinh?` | `KHACHHANG`, `SODIACHIKHACHHANG` | `TX, LOCK`. Quản lý CRUD sổ địa chỉ giao nhận cá nhân (chống IDOR bằng cặp `MaKhachHang + SoDienThoai`); khi bật `@MacDinh = 1` tự hạ cờ mặc định các địa chỉ khác nhằm thỏa mãn `UX_SODIACHI_MacDinh`. | `50120` | Cổng khách hàng (OTP) / Chủ tiệm |
| 54 | `sp_GuiDanhGiaDichVu` | `@MaDanhGia`, `@MaDonGiat`, `@SoSao`, `@TheNhanXet?`, `@NhanXet?` | `DONGIATSAY`, `DANHGIADICHVU` | `TX, LOCK`. Chỉ cho phép đánh giá 1 lần duy nhất (`UQ_DANHGIA_MaDonGiat`, lỗi `50316`) đối với đơn đã hoàn tất (`50315`). | `50120`, `50315`, `50316` | Cổng khách hàng / Chủ tiệm |
| 55 | `sp_ThemDichVuMoi` | `@MaDichVu`, `@NhomDichVu`, `@TenDichVu`, `@DonGiaNiemYet`, `@MucGiaToiThieu`, `@MaChuTiem` | `NHANVIEN`, `DICHVU`, `NHATKYTHAOTAC` | `TX, CTX`. Chủ tiệm thêm dịch vụ vào một trong 3 `NHOMDICHVU` chuẩn (`Áo quần`, `Chăn ga`, `Là hơi`). | `50160` | Chỉ Chủ tiệm (NV Quầy bị DENY) |
| 56 | `sp_CapNhatBangGiaDichVu` | `@MaDichVu`, `@DonGiaNiemYetMoi`, `@MucGiaToiThieuMoi`, `@MaChuTiem` | `NHANVIEN`, `DICHVU`, `NHATKYTHAOTAC` | `TX, LOCK, CTX`. Chủ tiệm điều chỉnh giá niêm yết & giá sàn mới; các đơn cũ hoàn toàn không bị ảnh hưởng nhờ snapshot trong `CHITIETDONGIAT`. | `50104`, `50160` | Chỉ Chủ tiệm (NV Quầy & Shipper bị DENY) |
| 57 | `sp_DoiTrangThaiDichVu` | `@MaDichVu`, `@TrangThaiMoi`, `@MaChuTiem` | `NHANVIEN`, `DICHVU`, `NHATKYTHAOTAC` | `TX, CTX`. Chủ tiệm bật/ngưng cung cấp dịch vụ (`Đang cung cấp` / `Ngưng cung cấp`) thay vì xóa vật lý để bảo toàn FK lịch sử. | `50104`, `50160` | Chỉ Chủ tiệm (NV Quầy bị DENY) |
| 58 | `sp_ThemNhanVien` | `@MaNhanVien`, `@HoTen`, `@SoDienThoai`, `@SoCCCD`, `@TenDangNhap`, `@MatKhau`, `@VaiTro`, `@LuongCoBan`, `@DonGiaMoiCa`, `@TyLeHoaHongDon`, `@HoaHongMoiLuotShip`, `@MaChuTiem` | `NHANVIEN`, `NHATKYTHAOTAC` | `TX, CTX`. Chủ tiệm tạo tài khoản nhân sự kèm mật khẩu đã băm (`bcrypt`) và cấu hình lương động ban đầu. | `50160` | Chỉ Chủ tiệm (NV Quầy bị DENY) |
| 59 | `sp_DoiTrangThaiNhanVien` | `@MaNhanVien`, `@TrangThaiMoi`, `@MaChuTiem` | `NHANVIEN`, `NHATKYTHAOTAC` | `TX, CTX`. Chủ tiệm kích hoạt/ngừng làm việc nhân viên; tự chặn việc khóa tài khoản Chủ tiệm duy nhất còn lại (`50156`). | `50155`, `50156`, `50160` | Chỉ Chủ tiệm (NV Quầy bị DENY) |

---

### 8.3 Trích đoạn T-SQL tiêu biểu minh họa 4 cơ chế kỹ thuật cốt lõi

#### 8.3.1 Khóa bi quan theo thứ tự chuẩn, đổi/tích điểm & chống thu COD 2 lần (`sp_ThanhToanDonGiat`)

Đoạn mã trích từ `database/05_stored_procedures.sql` cho thấy cách EVO Laundry khóa 4 bảng theo thứ tự cố định, ngăn khách vãng lai đổi điểm và tự động triệt tiêu `SoTienThuHo` để không bao giờ xảy ra thu tiền hai lần:

```sql
-- Thứ tự khóa chuẩn: CALAMVIEC -> DONGIATSAY -> KHACHHANG -> YEUCAUGIAONHAN
SELECT @CaNgay = NgayLamViec, @CaTrangThai = TrangThaiChotCa, @CaMaNhanVien = MaNhanVien
FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
WHERE MaCaLamViec = @MaCaLamViec;
IF @CaTrangThai IS NULL OR @CaTrangThai <> N'Đang mở'
    THROW 50132, N'Ca làm việc không tồn tại hoặc không ở trạng thái Đang mở.', 1;

SELECT @DonTrangThai = TrangThaiDon, @DonTrangThaiTT = TrangThaiThanhToan,
       @DonMaKhach = MaKhachHang, @SoTienGiam = SoTienGiam
FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK)
WHERE MaDonGiat = @MaDonGiat;

IF EXISTS (SELECT 1 FROM dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
           WHERE MaDonGiat = @MaDonGiat AND TrangThaiGiaoNhan = N'Giao thành công' AND SoTienThuHo > 0)
    THROW 50148, N'Đơn đã được shipper thu hộ COD. Vui lòng dùng chức năng Quy tiền thu hộ vào ca.', 1;

-- Khóa hồ sơ khách hàng, kiểm tra đổi điểm (bội số 100) và tích điểm 1.000đ = 1 điểm
SELECT @KhSDT = SoDienThoai, @KhLoai = LoaiKhachHang, @KhDiemHienTai = DiemTichLuy
FROM dbo.KHACHHANG WITH (UPDLOCK, HOLDLOCK)
WHERE MaKhachHang = @DonMaKhach;

IF @DiemSuDung > 0 AND (@KhSDT IS NULL OR @KhLoai <> N'Cá nhân')
    THROW 50305, N'Khách vãng lai (không có SĐT) hoặc khách B2B không được đổi điểm tích lũy.', 1;

DECLARE @DiemCongThem INT = IIF(@KhSDT IS NOT NULL AND @KhLoai = N'Cá nhân',
                                CAST(FLOOR(@TongThucThu / 1000.0) AS INT), 0);
UPDATE dbo.KHACHHANG
SET DiemTichLuy = DiemTichLuy - @DiemSuDung + @DiemCongThem
WHERE MaKhachHang = @DonMaKhach;

-- Ngăn thu tiền 2 lần: xóa COD trên các lượt giao chưa hoàn thành
UPDATE dbo.YEUCAUGIAONHAN
SET SoTienThuHo = 0, ThoiDiemCapNhat = @Now
WHERE MaDonGiat = @MaDonGiat
  AND TrangThaiGiaoNhan NOT IN (N'Giao thành công', N'Đã hủy')
  AND SoTienThuHo > 0;
```

#### 8.3.2 Cơ chế nâng cấp (Promote) Chấm công → Mở két ca (`sp_MoCaLamViec`)

Vì bảng `CALAMVIEC` có ràng buộc duy nhất `UQ_CALAMVIEC_NV_Ca_Ngay (MaNhanVien, MaCa, NgayLamViec)` nhằm đảm bảo một nhân viên không bị tính công 2 lần trong cùng một khung ca, `sp_MoCaLamViec` kiểm tra xem nhân viên đã chấm công (`Không giữ két`) trước đó chưa. Nếu có, thủ tục **nâng cấp trực tiếp dòng chấm công đó thành ca két `Đang mở`** và giữ nguyên `GioVao` gốc:

```sql
IF EXISTS (SELECT 1 FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK) WHERE TrangThaiChotCa = N'Đang mở')
    THROW 50043, N'Đang có một ca làm việc khác ở trạng thái Đang mở. Vui lòng chốt ca cũ trước khi mở ca mới.', 1;

DECLARE @MaChamCong VARCHAR(20);
SELECT @MaChamCong = MaCaLamViec, @TrangThaiCong = TrangThaiCong
FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
WHERE MaNhanVien = @MaNhanVien AND MaCa = @MaCa AND NgayLamViec = @Ngay
  AND TrangThaiChotCa = N'Không giữ két';

IF @MaChamCong IS NOT NULL
BEGIN
    SET @MaCaLamViec = @MaChamCong;
    UPDATE dbo.CALAMVIEC
    SET TrangThaiChotCa = N'Đang mở',
        GhiChu = COALESCE(@GhiChu, GhiChu),
        GioRa = NULL
    WHERE MaCaLamViec = @MaCaLamViec;
END
ELSE
BEGIN
    INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, MaCa, MaNhanVien,
        GioVao, GioRa, TrangThaiCong, SoTienTheoSo, TrangThaiChotCa, GhiChu)
    VALUES (@MaCaLamViec, @Ngay, @MaCa, @MaNhanVien,
        @Now, NULL, @TrangThaiCong, 0, N'Đang mở', @GhiChu);
END;
```

#### 8.3.3 Nhận lượt giao nhận nguyên tử chống 2 Shipper giành đơn (`sp_NhanLuotGiaoNhan`)

Khi nhiều Shipper cùng mở màn hình pool việc (`vw_LuotGiaoNhanChoNhan`) và bấm nhận cùng một lượt tại cùng thời điểm mili-giây, câu lệnh `UPDATE ... WITH (UPDLOCK, HOLDLOCK)` kiểm tra điều kiện `MaNhanVien IS NULL AND TrangThaiGiaoNhan = N'Chờ điều phối'` rồi xét `@@ROWCOUNT` đảm bảo chỉ **duy nhất một Shipper** thắng giao dịch:

```sql
CREATE OR ALTER PROCEDURE dbo.sp_NhanLuotGiaoNhan
    @MaYeuCauGiaoNhan VARCHAR(20), @MaNhanVienThucHien VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVienThucHien;
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM dbo.NHANVIEN WHERE MaNhanVien = @MaNhanVienThucHien
        AND VaiTro = N'Nhân viên giao hàng' AND TrangThaiLamViec = N'Đang làm việc')
        THROW 50171, N'Chỉ Shipper đang làm việc mới được nhận lượt.', 1;

    DECLARE @MaDonGiat VARCHAR(20), @TrangThaiDon NVARCHAR(30);
    SELECT @MaDonGiat = MaDonGiat FROM dbo.YEUCAUGIAONHAN WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;
    SELECT @TrangThaiDon = TrangThaiDon FROM dbo.DONGIATSAY WITH (UPDLOCK, HOLDLOCK) WHERE MaDonGiat = @MaDonGiat;
    IF @TrangThaiDon IS NULL OR @TrangThaiDon = N'Đã hủy'
       OR EXISTS (SELECT 1 FROM dbo.THANHLYDOTON WHERE MaDonGiat = @MaDonGiat)
        THROW 50172, N'Lượt giao nhận không còn khả dụng.', 1;

    UPDATE dbo.YEUCAUGIAONHAN WITH (UPDLOCK, HOLDLOCK)
    SET MaNhanVien = @MaNhanVienThucHien, TrangThaiGiaoNhan = N'Đã nhận lượt', ThoiDiemCapNhat = SYSDATETIME()
    WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan AND MaNhanVien IS NULL AND TrangThaiGiaoNhan = N'Chờ điều phối';
    IF @@ROWCOUNT = 0 THROW 50172, N'Lượt giao nhận đã được nhận hoặc không còn khả dụng.', 1;

    SELECT * FROM dbo.vw_LichGiaoNhanShipper WHERE MaYeuCauGiaoNhan = @MaYeuCauGiaoNhan;
    COMMIT;
END;
```

#### 8.3.4 Kiểm soát chống IDOR ở tầng CSDL (`sp_HuyDatLichOnlineKhachHang` & `sp_LuuDaiDienB2B`)

Ngay cả khi tham số `@MaDatLich` bị suy đoán, `sp_HuyDatLichOnlineKhachHang` đối chiếu chéo đồng thời 3 yếu tố (`MaDatLich`, `SoDienThoai`, và sự tồn tại của cặp `MaKhachHang + SoDienThoai` trong `KHACHHANG`) ngay trong mệnh đề `WHERE` có khóa:

```sql
SELECT @TrangThai = TrangThaiDatLich
FROM dbo.DATLICHONLINE WITH (UPDLOCK, HOLDLOCK)
WHERE MaDatLich = @MaDatLich
  AND SoDienThoai = @SoDienThoai
  AND EXISTS (
      SELECT 1 FROM dbo.KHACHHANG
      WHERE MaKhachHang = @MaKhachHang AND SoDienThoai = @SoDienThoai
  );
IF @TrangThai IS NULL THROW 50310, N'Không tìm thấy lịch đặt.', 1;
IF @TrangThai <> N'Chờ xác nhận' THROW 50311, N'Lịch đặt đã được xử lý.', 1;
```

---

## Chương 9: Bảo Mật Mức Cơ Sở Dữ Liệu — 3 Database Roles & Row-Level Security

### 9.1 Kiến trúc phòng thủ theo chiều sâu (Defense-in-Depth) & Nguyên tắc No Direct Table Write

Một điểm khác biệt học thuật quan trọng của EVO Laundry so với các ứng dụng CRUD thông thường là việc **phân quyền được cưỡng chế song song ở cả hai tầng**: tầng API (`JWT/OTP + authorize(...)`) và tầng Microsoft SQL Server (`database/06_security_roles.sql`). Ngay cả trong kịch bản xấu nhất khi một route API bị cấu hình sai quyền hoặc tài khoản kết nối bị lợi dụng, cơ chế `GRANT / DENY` kết hợp `SESSION_CONTEXT` ở tầng CSDL vẫn ngăn chặn triệt để rò rỉ dữ liệu tài chính và thao tác trái phép.

Hệ thống áp dụng 3 nguyên tắc bảo mật lõi:

1. **Tối thiểu hóa đặc quyền (Principle of Least Privilege):** Mỗi Database Role chỉ nhận đúng tập đối tượng tối thiểu phục vụ công việc hàng ngày; mọi đối tượng nhạy cảm đều bị đặt lệnh **`DENY` tường minh** (trong SQL Server, `DENY` luôn có độ ưu tiên cao hơn `GRANT`).
2. **Không ghi trực tiếp bảng gốc (No Direct Table Write):** `Role_NhanVienQuay` bị `DENY INSERT, UPDATE, DELETE` trên các bảng lõi (`DONGIATSAY`, `CHITIETDONGIAT`, `KHACHHANG`, `CALAMVIEC`, `DICHVU`, `NHOMDICHVU`, `THANHLYDOTON`) và chỉ được ghi gián tiếp qua Stored Procedures (*Ownership Chaining* trong cùng schema `dbo`). `Role_NhanVienGiaoHang` thậm chí bị `DENY SELECT, INSERT, UPDATE, DELETE` trên toàn bộ **20 bảng gốc**, chỉ đọc đúng 5 View đã cô lập dòng!
3. **Cô lập dữ liệu mức dòng (Row-Level Security) bằng `SESSION_CONTEXT`:** Thay vì tạo nhiều bản sao view cho từng cá nhân, các view dùng chung (`vw_LichGiaoNhanShipper`, `vw_ChamCongCa`, `vw_BangLuongThang`, `vw_LichSuGiaoNhan`) đọc `SESSION_CONTEXT(N'MaNhanVien')` để tự lọc bản ghi thuộc chính nhân viên đó nếu người gọi không phải Chủ tiệm.

---

### 9.2 Ma trận phân quyền chi tiết 3 Database Roles (`06_security_roles.sql`)

Bảng 9.1 thống kê chính xác **242 bản ghi phân quyền tường minh** trong `sys.database_permissions` của cơ sở dữ liệu `EVO_Laundry` (trích trực tiếp từ `_catalog.json`):

| Database Role | Tổng số chỉ thị quyền | Số lệnh `GRANT` | Số lệnh `DENY` | Đặc điểm phạm vi truy cập |
| --- | :-: | :-: | :-: | --- |
| `Role_ChuTiem` | 5 | 5 | 0 | Toàn quyền `SELECT, INSERT, UPDATE, DELETE, EXECUTE ON SCHEMA::dbo` phục vụ quản trị, cấu hình giá, duyệt kho, B2B, thanh lý 3 lớp, lương và P&L. |
| `Role_NhanVienQuay` | 130 | 70 | 60 | Đọc 23 bảng nghiệp vụ & 18 Views; `EXECUTE` 29 SP quầy; bị **DENY** ghi trực tiếp bảng gốc, đọc P&L/Chi phí/Audit log và 22 SP quản trị của Chủ tiệm. |
| `Role_NhanVienGiaoHang` | 107 | 9 | 98 | Chỉ đọc **5 Views** (`vw_LichGiaoNhanShipper`, `vw_LuotGiaoNhanChoNhan`, `vw_LichSuGiaoNhan`, `vw_ChamCongCa`, `vw_BangLuongThang`) và `EXECUTE` **4 SP** (`sp_NhanLuotGiaoNhan`, `sp_CapNhatTrangThaiGiaoNhan`, `sp_ChamCongVaoCa`, `sp_ChamCongRaCa`); bị **DENY** 80 quyền trên 20 bảng gốc, 10 Views nhạy cảm và 8 SP tài chính/quản trị. |

Bảng 9.2 trình bày ranh giới **Cấp phép (`GRANT`) vs Chặn tuyệt đối (`DENY`)** theo từng nhóm chức năng nhạy cảm:

| Phân hệ / Nhóm đối tượng | `Role_ChuTiem` | `Role_NhanVienQuay` | `Role_NhanVienGiaoHang` |
| --- | --- | --- | --- |
| Đơn POS, Khách hàng, Khuyến mãi áp đơn | Toàn quyền | `GRANT` đọc bảng/view POS + `EXEC` SP lập/cân/thu tiền; `DENY` ghi trực tiếp bảng & tạo/sửa KM | `DENY` toàn bộ bảng gốc, view đơn và SP lập/thu tiền đơn |
| Bảng giá dịch vụ (`DICHVU`, `sp_CapNhatBangGiaDichVu`) | Toàn quyền | Chỉ `SELECT`; `DENY` thêm/đổi giá/đổi trạng thái dịch vụ | `DENY` cả đọc lẫn thực thi |
| Két tiền mặt & Chấm công (`CALAMVIEC`, `vw_DoiSoatCaLamViec`) | Toàn quyền | Mở/chốt ca, chấm công; `DENY` đối soát chủ tiệm, mở lại ca, điều chỉnh két | Chỉ chấm công vào/ra ca & xem `vw_ChamCongCa` của chính mình; `DENY` sổ két |
| Giao nhận & COD (`YEUCAUGIAONHAN`, `sp_NhanLuotGiaoNhan`) | Toàn quyền | Điều phối lượt & quy tiền COD (đơn lẻ/theo lô) vào ca | Chỉ xem pool chờ nhận + lịch của mình, tự nhận lượt & cập nhật giao; `DENY` quy tiền COD |
| Kho vật tư & Sự cố (`PHIEUNHAPVATTU`, `SUCOBOITHUONG`) | Toàn quyền (duyệt/hủy nhập kho, duyệt bồi thường) | Lập phiếu nhập nháp, xuất dùng, lập biên bản sự cố; `DENY` duyệt/hủy nhập kho & duyệt bồi thường | `DENY` toàn bộ kho & sự cố |
| Đồ tồn 3 lớp & Kệ 2hand (`THANHLYDOTON`, `vw_Ke2HandCongKhai`) | Toàn quyền (duyệt thanh lý 3 lớp, gỡ niêm yết) | Ghi liên hệ, gia hạn lưu kho, chốt bán Kệ 2hand; `DENY` thanh lý 3 lớp & gỡ niêm yết | `DENY` toàn bộ bảng & view đồ tồn |
| Hợp đồng B2B & Công nợ (`HOPDONGB2B`, `BANGKECONGNOB2B`) | Toàn quyền (ký HĐ, quản lý `DAIDIENB2B`, chốt bảng kê) | Lập đơn B2B (trong hạn mức), thu tiền bảng kê; `DENY` ký/sửa HĐ, chốt bảng kê, truy cập `DAIDIENB2B` | `DENY` toàn bộ phân hệ B2B |
| Tài chính, Chi phí, Lương & Nhật ký (`vw_BaoCaoPnLThang`, `CHIPHIVANHANH`, `NHATKYTHAOTAC`) | Toàn quyền xem P&L, chi phí, cấu hình & chi trả lương, audit log | `DENY` đọc `NHATKYTHAOTAC`, `CHIPHIVANHANH`, `vw_BaoCaoPnLThang`, `vw_BaoCaoTaiChinhTheoNgay`; chỉ thấy **phiếu lương của chính mình** qua `vw_BangLuongThang` | `DENY` toàn bộ tài chính/P&L; chỉ thấy **phiếu lương của chính mình** qua `vw_BangLuongThang` |

---

### 9.3 Cơ chế Row-Level Security (`SESSION_CONTEXT`), Anti-IDOR B2B & Zero-PII Kệ 2hand

1. **Cô lập dữ liệu mức dòng cho Nhân viên & Shipper:** Trước mỗi truy vấn trên kết nối SQL Server, Backend chạy `EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNV;`. Trong định nghĩa của `vw_BangLuongThang`, `vw_ChamCongCa` và `vw_LichGiaoNhanShipper`, mệnh đề `WHERE` kiểm tra:
   - Nếu `SESSION_CONTEXT(N'MaNhanVien')` là `Chủ tiệm` (hoặc phiên quản trị không giới hạn): trả toàn bộ nhân sự.
   - Nếu là `Nhân viên tại quầy` hoặc `Nhân viên giao hàng`: chỉ trả đúng các dòng có `MaNhanVien = CAST(SESSION_CONTEXT(N'MaNhanVien') AS VARCHAR(20))`. Cơ chế này đã được kiểm chứng tự động bằng lệnh `EXECUTE AS USER` trong Bài test số 7 của `database/test_bcnf.sql`.
2. **Chống IDOR cho Khách hàng B2C & Đại diện B2B (`DAIDIENB2B`):**
   - Khách vãng lai chỉ tra cứu được đúng 1 đơn duy nhất khi sở hữu mã token ngẫu nhiên `MaTraCuu` in trên mã QR hóa đơn K80 — không thể dò `DG0001`, `DG0002` để xem đơn người khác.
   - Khách cá nhân đăng nhập OTP chỉ được hủy lịch (`sp_HuyDatLichOnlineKhachHang`) và sửa sổ địa chỉ (`sp_LuuSoDiaChiKhachHang`) khi cặp `(MaKhachHang, SoDienThoai)` khớp chính xác hồ sơ trong `KHACHHANG`.
   - Đại diện doanh nghiệp B2B phải tồn tại trong bảng `DAIDIENB2B` với `TrangThai = N'Đang hoạt động'` và khớp `MaHopDong`; khi nhân sự đối tác nghỉ việc, Chủ tiệm chỉ cần thu hồi (`sp_LuuDaiDienB2B @ThaoTac = 'D'`) để cắt quyền truy cập ngay lập tức mà không ảnh hưởng lịch sử hợp đồng.
3. **Bảo vệ quyền riêng tư tuyệt đối (Zero-PII) trên Kệ 2hand công khai:** View `vw_Ke2HandCongKhai` chỉ xuất 8 cột mô tả hàng hóa công khai (`MaThanhLy`, `TieuDeCongKhai`, `MoTaCongKhai`, `TinhTrangDo`, `GiaNiemYet`, `TrangThaiKe2Hand`, `ThoiDiemXuLy`, `ThoiDiemBan`) và lọc cứng `TrangThaiKe2Hand = N'Đang mở bán'`, loại bỏ hoàn toàn `MaDonGiat`, `MaKhachHang`, `HoTen`, `SoDienThoai` và `DiaChi` của chủ đồ cũ.

---

## Chương 10: Kiểm Thử Toàn Vẹn & Số Liệu Vận Hành Thực Tế Năm 2026

### 10.1 Bộ kiểm thử tự động tầng Cơ sở dữ liệu (18 kịch bản T-SQL độc lập)

Toàn bộ thiết kế 29 bảng và logic nghiệp vụ T-SQL được kiểm chứng tự động bằng hai kịch bản độc lập chạy trực tiếp trên `.\SQLEXPRESS` mà không cần phụ thuộc giao diện:

#### 10.1.1 Kết quả 7 bài kiểm thử cấu trúc BCNF & RBAC (`database/test_bcnf.sql`)

| STT | Kịch bản kiểm thử trong `test_bcnf.sql` | Cơ chế / Đối tượng xác minh | Kết quả |
| :-: | --- | --- | :-: |
| 1 | Đối chiếu đếm chính xác lược đồ hệ thống | `sys.tables = 29`, `sys.columns = 255`, `sys.foreign_keys = 42` | **PASS** |
| 2 | Phủ kín dữ liệu mẫu trên mọi bảng | Không có bất kỳ bảng nào rỗng (`SUM(rows) > 0` trên cả 29/29 bảng) | **PASS** |
| 3 | Xác nhận loại bỏ 100% cột dư thừa & phụ thuộc bắc cầu BCNF | Không còn `DICHVU.DonViTinh`, `KHACHHANG.LaKhachVangLai`, `DANHGIADICHVU.MaKhachHang`, `DONGIATSAY.MaHopDong/MaBangKe` | **PASS** |
| 4 | Chặn khách vãng lai (`SoDienThoai IS NULL`) có điểm > 0 | Ràng buộc `CK_KHACHHANG_VangLaiKhongDiem` chặn `INSERT` vi phạm | **PASS** |
| 5 | Bảo toàn snapshot giá & giá sàn lịch sử | Đổi giá trên `DICHVU` không đổi tổng tiền đơn `DG_TODAY_01`; sửa `CHITIETDONGIAT.DonGiaApDung` bị trigger chặn bằng mã `50970` | **PASS** |
| 6 | Khóa cứng tối đa 1 ca két `Đang mở` toàn cửa hàng | Filtered Unique Index `UX_CALAMVIEC_ChiMotCaDangMo` chặn mở 2 ca cùng lúc nhưng vẫn cho Shipper chấm công `Không giữ két` | **PASS** |
| 7 | Mô phỏng thực tế 3 Database Roles (`EXECUTE AS USER`) | `u_test_quay` bị chặn `vw_BaoCaoPnLThang`, chỉ thấy phiếu lương `NV002`; `u_test_shipper` bị chặn `KHACHHANG` & `DAIDIENB2B`, chỉ thấy lượt giao & lương `NV006`; `u_test_owner` có đủ quyền `sp_LuuDaiDienB2B` & `sp_GoNiemYetKe2Hand` | **PASS** |

#### 10.1.2 Kết quả 11 nhóm kiểm thử giao dịch E2E (`database/test_verification.sql`)

| Mã Test | Nghiệp vụ kiểm chứng đầu-cuối (E2E T-SQL) | Mã lỗi / Chỉ tiêu kiểm tra | Kết quả |
| :-: | --- | --- | :-: |
| **T01** | Khách vãng lai: chặn tên rỗng (`50109`), 2 khách trùng tên không SĐT sinh 2 `MaKhachHang` độc lập, cấm đổi điểm (`50305`), tích `0` điểm | `50109`, `50305`, `DiemTichLuy = 0` | **PASS** |
| **T02** | Cân sau giặt & Giá sàn tối thiểu: chặn chuyển `Chờ trả hàng` khi còn dòng `Kg = 0` (`50121`); cân `1.2 kg` áp đúng sàn `50.000đ` (tổng đơn `80.000đ`) | `50121`, `fn_TinhTongTienDichVu = 80.000đ` | **PASS** |
| **T03** | Áp mã `GIAM20K` + đổi `300 điểm` (`3.000đ`) + tích `78 điểm` mới trên phần thực thu `78.400đ` | `fn_TinhTongThanhToan = 78.400đ`, số dư điểm khớp | **PASS** |
| **T04** | Chặn tuyệt đối trả đồ chưa thanh toán (ghi nợ) đối với khách lẻ B2C | Ném chính xác `SQL_50122` | **PASS** |
| **T05** | Shipper giao thành công + quy tiền COD theo lô (`sp_QuyTienThuHoVaoCaTheoLo`) & đơn lẻ vào ca đang mở | Cộng đúng 1 lần vào `vw_DoiSoatCaLamViec` (`+84.600 + 84.600 + 89.700`), lưu `MaCaThuHoiCOD` | **PASS** |
| **T06** | Kho vật tư 2 bước: xuất âm kho bị trigger chặn (`50020`); Chủ tiệm duyệt `PN_CHO_DUYET_01` tự động cộng `+10` tồn kho `VT001` | `50020`, `SoLuongTon = @TonTruoc + 10` | **PASS** |
| **T07** | Trần bồi thường sự cố tích lũy tối đa 10 lần tổng tiền dịch vụ | Trigger `trg_SuCoBoiThuong_GioiHan10Lan` ném `50030` | **PASS** |
| **T08** | Đồ tồn 3 lớp (`50281` khi chưa đủ 3 ngày liên hệ), niêm yết Kệ 2hand không tạo doanh thu ảo, chốt bán `150.000đ` cộng thẳng vào két ca & P&L tháng bán | `50281`, `DoanhThuThanhLy +150.000đ`, két ca `+150.000đ` | **PASS** |
| **T09** | B2B: lập đơn chiết khấu 18% (`20.000đ → 16.400đ`), chốt bảng kê `BK_TEST_12` và tất toán dứt điểm 1 lần | `DonGiaApDung = 16.400đ`, `TrangThaiThanhToan = Đã thanh toán` | **PASS** |
| **T10** | Bảng lương động 4 thành phần, chặn chi lương trùng 2 lần cùng tháng (`50372`), chi lương T12 cập nhật `vw_BangLuongThang`, P&L đủ 12 tháng 2026 | `50372`, 12/12 tháng P&L | **PASS** |
| **T11** | Quy trình Chấm công vào ca → Mở két (promote giữ nguyên `GioVao` gốc) → Chốt bàn giao ca | Bảo toàn `GioVao = 12:04:23`, chuyển `Đang mở → Đã chốt ca` | **PASS** |

---

### 10.2 Bức tranh dữ liệu vận hành mô phỏng thực tế TP. Huế năm 2026

Dữ liệu mô phỏng trong `database/07_seed_data.sql` được sinh theo phân phối vận hành thực tế của một cửa hàng giặt sấy chuyên nghiệp tại TP. Huế xuyên suốt **12 tháng năm 2026** với tổng cộng **44.720 bản ghi** phủ kín toàn bộ **29/29 bảng** (không có bảng rỗng). Tập khách hàng gồm **500 hồ sơ** (490 khách lẻ B2C — trong đó có 54 khách vãng lai không SĐT — tuân theo phân phối Pareto khách quen quay lại tự nhiên, cùng **10 đối tác doanh nghiệp B2B** khách sạn/spa/homestay tại Huế).

#### 10.2.1 Thống kê quy mô dữ liệu thực tế trên 29/29 bảng (`_catalog.json`)

| Cụm | Tên bảng | Số dòng | Cụm | Tên bảng | Số dòng |
| :-: | --- | --: | :-: | --- | --: |
| 1 | `NHOMDICHVU` | 3 | 4 | `PHIEUNHAPVATTU` | 38 |
| 1 | `DICHVU` | 14 | 4 | `CHITIETPHIEUNHAP` | 88 |
| 1 | `NHANVIEN` | 6 | 4 | `SUDUNGVATTU` | 985 |
| 1 | `CA` | 3 | 4 | `SUCOBOITHUONG` | 13 |
| 1 | `CALAMVIEC` | 1.785 | 5 | `GIAHANLUUKHO` | 5 |
| 1 | `NHATKYTHAOTAC` | 156 | 5 | `THANHLYDOTON` | 6 |
| 2 | `KHACHHANG` | 500 | 5 | `DATLICHONLINE` | 226 |
| 2 | `SODIACHIKHACHHANG` | 281 | 5 | `DANHGIADICHVU` | 193 |
| 2 | `KHUYENMAI` | 5 | 6 | `HOPDONGB2B` | 10 |
| 2 | `DONGIATSAY` | 9.085 | 6 | `DAIDIENB2B` | 11 |
| 2 | `CHITIETDONGIAT` | 13.388 | 6 | `DONGIATB2B` | 527 |
| 3 | `YEUCAUGIAONHAN` | 3.551 | 6 | `BANGKECONGNOB2B` | 89 |
| 3 | `LICHSUGIAONHAN` | 13.144 | 6 | `CHITIETBANGKEB2B` | 473 |
| 4 | `NHACUNGCAP` | 3 | 6 | `CHIPHIVANHANH` | 125 |
| 4 | `VATTU` | 7 | — | **TỔNG CỘNG (29 BẢNG)** | **44.720** |

#### 10.2.2 Báo cáo Kết quả Kinh doanh (P&L) 12 tháng năm 2026 (`vw_BaoCaoPnLThang`)

Bảng 10.3 trích xuất nguyên trạng toàn bộ 12 tháng năm 2026 từ view `dbo.vw_BaoCaoPnLThang` (đơn vị tính: **VNĐ**):

| Tháng | DT B2C | DT B2B | DT Lưu kho & 2hand | Tổng Doanh thu | Chi Vật tư | Chi Bồi thường | Chi Vận hành | Chi Lương | Tổng Chi phí | Lãi ròng |
| :-: | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: |
| 2026-01 | 101.404.220 | 0 | 25.000 | 101.429.220 | 11.779.000 | 170.000 | 16.930.000 | 30.424.791 | 59.303.791 | **42.125.429** |
| 2026-02 | 76.177.023 | 23.889.540 | 0 | 100.066.563 | 9.474.000 | 70.000 | 16.450.000 | 26.640.417 | 52.634.417 | **47.432.146** |
| 2026-03 | 75.208.039 | 26.196.430 | 0 | 101.404.469 | 10.320.000 | 70.000 | 14.950.000 | 29.863.439 | 55.203.439 | **46.201.030** |
| 2026-04 | 74.654.585 | 32.238.205 | 0 | 106.892.790 | 11.869.000 | 80.000 | 16.650.000 | 29.335.687 | 57.934.687 | **48.958.103** |
| 2026-05 | 75.590.771 | 35.000.638 | 0 | 110.591.409 | 12.423.000 | 60.000 | 15.800.000 | 30.132.717 | 58.415.717 | **52.175.692** |
| 2026-06 | 78.878.580 | 37.571.403 | 0 | 116.449.983 | 14.736.000 | 80.000 | 17.000.000 | 29.404.041 | 61.220.041 | **55.229.942** |
| 2026-07 | 63.555.536 | 47.331.002 | 0 | 110.886.538 | 16.102.000 | 75.000 | 16.200.000 | 29.767.451 | 62.144.451 | **48.742.087** |
| 2026-08 | 64.581.978 | 47.294.955 | 0 | 111.876.933 | 15.000.000 | 90.000 | 16.450.000 | 29.703.033 | 61.243.033 | **50.633.900** |
| 2026-09 | 82.734.231 | 33.383.395 | 0 | 116.117.626 | 14.423.000 | 64.400 | 17.500.000 | 29.777.087 | 61.764.487 | **54.353.139** |
| 2026-10 | 80.758.870 | 37.907.787 | 200.000 | 118.866.657 | 16.619.000 | 110.000 | 17.950.000 | 30.122.690 | 64.801.690 | **54.064.967** |
| 2026-11 | 80.893.701 | 40.894.010 | 315.000 | 122.102.711 | 18.355.000 | 140.000 | 18.650.000 | 29.495.106 | 66.640.106 | **55.462.605** |
| 2026-12* | 69.052.086 | 39.454.974 | 0 | 108.507.060 | 18.109.000 | 0 | 18.750.000 | 0 | 36.859.000 | **71.648.060** |
| **Cả năm** | **923.489.620** | **401.162.339** | **540.000** | **1.325.191.959** | **169.209.000** | **1.009.400** | **203.280.000** | **324.666.459** | **698.164.859** | **627.027.100** |

*\*Ghi chú: Doanh thu Lưu kho & 2hand cả năm gồm `120.000đ` phí gia hạn lưu kho và `420.000đ` chốt bán Kệ 2hand. Tháng 2026-12 là kỳ đang vận hành dở dang (chưa đến ngày chốt chi trả lương cuối tháng nên `ChiPhiLuong = 0`, giữ sẵn kịch bản để demo `sp_ChiTraLuongThang`).*

**Phân tích đặc trưng mùa vụ kinh doanh tại TP. Huế qua số liệu thực:**

- **Tháng 01 (cao điểm cận Tết):** Doanh thu B2C đạt đỉnh `101,4 triệu đ` nhờ nhu cầu giặt chăn ga/màn cửa đón Tết; doanh thu B2B bằng `0` do các bảng kê tháng 01 được đối soát và thanh toán đầu tháng 02 (phản ánh chính xác nguyên tắc thực thu *cash-basis* của `vw_BaoCaoPnLThang`).
- **Tháng 06–08 (cao điểm du lịch hè & sinh viên nghỉ hè):** Doanh thu B2C giảm nhẹ xuống `63,5–64,6 triệu đ` do sinh viên các KTX Trường Bia/Đống Đa nghỉ hè, nhưng doanh thu B2B từ khách sạn & homestay tăng vọt lên `47,3 triệu đ/tháng` giúp tổng doanh thu vẫn duy trì ổn định trên `110 triệu đ/tháng`.
- **Tháng 09–11 (mùa tựu trường & mùa mưa dài ngày đặc trưng của Huế):** Cả nhu cầu sấy khô áo quần B2C (`80,8–82,7 triệu đ`) lẫn B2B (`33,4–40,9 triệu đ`) đều tăng mạnh, đưa lãi ròng đạt đỉnh vận hành ổn định `54,1–55,5 triệu đ/tháng` (biên lợi nhuận ròng cả năm đạt **47,3%**).

---

### 10.3 Kết luận & Định hướng phát triển

Hệ cơ sở dữ liệu **EVO Laundry (29 bảng · 255 cột · 42 khóa ngoại)** chứng minh rõ hiệu quả của tư duy thiết kế **100% BCNF kết hợp kiến trúc T-SQL-First** trên Microsoft SQL Server:

- **Vững chắc về lý thuyết cơ sở dữ liệu:** Loại bỏ triệt để phụ thuộc hàm từng phần, phụ thuộc bắc cầu và dị thường cập nhật; phân định rạch ròi giữa dữ liệu dẫn xuất (tính động qua 7 Functions & 21 Views) và snapshot chứng từ lịch sử (bất biến qua Trigger).
- **An toàn về giao dịch và bảo mật:** 73 ràng buộc `CHECK`, 30 chỉ mục phi khóa chính (8 `UNIQUE`, 8 Filtered Index), 15 Triggers, 59 Stored Procedures có khóa `UPDLOCK/HOLDLOCK` và 3 Database Roles kèm Row-Level Security qua `SESSION_CONTEXT` tạo nên hàng rào toàn vẹn nhiều tầng không thể bị qua mặt.
- **Sẵn sàng mở rộng trong thực tế:** Lược đồ 29 bảng đã được thiết kế mở cho các bước phát triển tiếp theo như chuỗi nhiều chi nhánh (bổ sung thực thể `CHINHANH`), tích hợp cổng thanh toán QR tự động (webhook đối soát giao dịch ngân hàng), hoặc kho dữ liệu phân tích dự báo công suất máy giặt theo mùa mưa Huế mà không phá vỡ chuẩn BCNF cốt lõi.
