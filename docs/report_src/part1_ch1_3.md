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
