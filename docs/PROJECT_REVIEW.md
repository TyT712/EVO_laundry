# Rà soát tổng thể dự án EVO Laundry

**Ngày đánh giá** 06/12/2026 · **Mốc mã nguồn** `60764eb` · **Phạm vi** React/Vite, Express, SQL Server và luồng nghiệp vụ của ba vai trò.

## Tóm tắt

EVO Laundry đã xây dựng được trục nghiệp vụ phù hợp với đồ án Hệ Cơ Sở Dữ Liệu. Ứng dụng có 15 bảng và dùng stored procedure, trigger, function, view để xử lý các nghiệp vụ trọng tâm. Kiểm tra thực tế xác nhận frontend build thành công, backend kết nối được SQL Server và các yêu cầu thiếu thông tin xác thực trả về mã HTTP dự kiến.

Ba nhóm cần ưu tiên trước khi dùng với dữ liệu thật là **giữ nguyên số tiền lịch sử khi đổi giá sàn**, **lưu đơn và các lượt giao nhận nhất quán khi gặp lỗi giữa chừng**, và **siết điều kiện giao thành công, quy COD và phạm vi dữ liệu của shipper**. Một phần các tình huống này có thể phát sinh khi API được gọi qua giao diện bình thường.

| Mức | Hạng mục | Phát hiện |
| --- | --- | --- |
| P1 | Tiền và đối soát | R01 Giá sàn lịch sử, R03 Vòng đời giao nhận/COD, R04 Cạnh tranh cập nhật đơn |
| P1 | Toàn vẹn giao dịch | R02 Đơn hoặc lượt giao nhận lưu một phần |
| P1 | Phân quyền | R05 Phiên đăng nhập sau khóa tài khoản, R06 Phạm vi dữ liệu và thao tác SQL của shipper |
| P2 | Vận hành | R07 Kiểm tra chi tiết dịch vụ, R08 Phản hồi UI khi tải lỗi, R09 Kho và bồi thường |
| P2 | Báo cáo và API | R10 Kỳ báo cáo, R11 Múi giờ, R12 Hợp đồng lỗi và truy vấn |
| P2–P3 | Giao diện và bảo trì | R13 Thao tác tại quầy, R14 Mobile và trợ năng, R15 Thiết lập và kiểm thử |

**P1** có thể dẫn đến sai số tiền, nghiệp vụ mắc kẹt, ghi dữ liệu trùng hoặc sai quyền. **P2** ảnh hưởng chất lượng vận hành hoặc độ tin cậy trong điều kiện cụ thể. **P3** là cải tiến bảo trì. Các đường dẫn và số dòng trỏ tới mã nguồn tại mốc rà soát.

## 1. Kiến trúc và các luồng đang có

| Phân hệ | Luồng hiện tại | Phần nên giữ | Điểm cần đối chiếu |
| --- | --- | --- | --- |
| Tiếp nhận và khách hàng | Tra SĐT, tái dùng hồ sơ hoặc cấp mã khách, lập đơn và in phiếu dán giỏ | SĐT nullable cho khách vãng lai. Danh mục 14 dịch vụ seed khớp đơn giá và giá sàn theo bảng 10/07/2025. | R02, R07, R13 |
| Xử lý đơn | Nhận đồ, xử lý, cân Kg, chờ trả, thu tiền và trả đồ | SQL giữ `DonGiaApDung`, chặn thu tiền/đánh dấu chờ trả với dòng chưa cân và chặn thu tiền lần hai. | R01, R04, R07 |
| Giao nhận | Tạo lượt lấy hoặc trả, chọn shipper, cập nhật trạng thái, bàn giao COD vào ca | Phí mặc định 20.000đ/lượt. Khi thu tại quầy, các lượt chưa giao xong được đưa COD về 0. Khi bàn giao COD thành công, SQL ghi thanh toán và ca trong một transaction. | R02, R03, R06 |
| Ca làm việc | Mở ca, thu tiền, chốt két, chủ tiệm đối soát hoặc mở lại theo điều kiện | Ca sáng 07:00–12:00, chiều 12:00–17:00, tối 17:00–22:00. Chốt tiền mặt tách chuyển khoản, yêu cầu lý do khi lệch và lưu số theo sổ. | R01, R08, R11 |
| Kho | Ghi nhận tiêu hao, lập phiếu chờ duyệt, chủ duyệt và cộng tồn | Trigger cộng/trừ tồn theo tập hợp, có ràng buộc tồn không âm và view cảnh báo tồn thấp. | R09 |
| Sự cố và đồ tồn | Lập hồ sơ, chủ xử lý, xem các mốc nhắc khách/từ thiện | Trigger giới hạn từng hồ sơ ở 10 lần phí dịch vụ. View loại đơn đã trả/hủy và phân các mốc 10/30/90/150/180/365 ngày theo ngày tạo. | R09, R10 |
| Quản trị | Dashboard, bảng giá, nhân sự, nhật ký | Các route quản trị yêu cầu vai trò Chủ tiệm. Các thao tác nghiệp vụ chính ghi nhật ký bằng stored procedure hoặc trigger có `SESSION_CONTEXT`. | R01, R05, R10, R12 |

Lược đồ kiểm tra được có 15 bảng, 7 view, 27 procedure, 6 function và 5 trigger. Hai bảng chi tiết có khóa ghép, các thực thể chính liên kết bằng khóa ngoại, tổng tiền đơn và chênh lệch ca được dẫn xuất. Tầng API dùng pool dùng chung, tham số hóa truy vấn nghiệp vụ và gọi stored procedure cho các thao tác ghi. Kiến trúc này phù hợp để trình bày 3NF, toàn vẹn tham chiếu và giao dịch trong buổi bảo vệ. Phân quyền ứng dụng và phân quyền đăng nhập SQL cần được trình bày thành hai lớp, vì API sử dụng một principal kết nối dùng chung. [Lược đồ](../database/01_create_database_and_tables.sql) · [Quyền SQL](../database/06_security_roles.sql) · [Pool](../backend/src/config/db.js#L57)

## 2. Logic nghiệp vụ và toàn vẹn dữ liệu

### R01 · P1 · Đổi giá sàn có thể đổi tiền của đơn đã thanh toán

- `CHITIETDONGIAT` giữ đơn giá đã áp dụng. Function tổng tiền, view chi tiết và view tài chính vẫn đọc `DICHVU.MucGiaToiThieu` hiện hành. Khi chủ tiệm sửa sàn tại chỗ, cả đơn cũ đã thu tiền cũng được tính lại. Ví dụ, 2 Kg × 7.000đ có sàn 25.000đ lúc thu tiền. Khi sàn tăng lên 30.000đ, tổng phí dịch vụ được tính lại thành 30.000đ. CSDL hiện có **274 dòng Kg đã thanh toán** đang áp giá sàn. Số này cho thấy mức độ tiếp xúc với điều kiện, chưa xác nhận đã có khoản thu lịch sử sai.
- Luồng bị ảnh hưởng gồm phiếu in lại, doanh thu ngày, doanh thu tiền mặt tính lại và điều kiện khớp COD. Số `SoTienTheoSo` đã chốt được lưu riêng, nên số đã chốt và số tính lại có thể khác nhau.
- Giữ nguyên 15 bảng và các cột bằng cách cân nhắc **phiên bản hóa bản ghi `DICHVU` theo mã dịch vụ mới** khi đổi giá sàn. Giữ bản ghi cũ để các đơn đã lập tiếp tục tham chiếu, ngừng áp dụng bản cũ cho đơn mới, và thống nhất cách nhóm dịch vụ trên báo cáo. Đặt bước đối chiếu dữ liệu riêng cho các đơn đã tạo trước khi có phiên bản giá.
- Nghiệm thu bằng hai đơn giống nhau tạo trước và sau đổi giá sàn. Kiểm tra chi tiết, tiền COD, phiếu in lại, báo cáo doanh thu và ca đã chốt.

Nguồn: [Function tiền đơn](../database/02_functions.sql#L49) · [View tài chính](../database/03_views.sql#L191) · [Procedure sửa giá](../database/05_stored_procedures.sql#L556) · [Thông báo trên UI](../frontend/src/pages/owner/OwnerServicesPage.jsx#L209)

### R02 · P1 · Lưu một phần khi lập đơn kèm giao nhận

- Màn nhận đơn gọi API tạo đơn, gọi API riêng cho từng lượt rồi tải lại chi tiết để in. Nếu lượt thứ hai hoặc lần tải chi tiết lỗi, khối `catch` báo thất bại trong khi đơn và lượt đã gửi thành công vẫn tồn tại. Giỏ chưa reset nên thao tác gửi lại có thể sinh thêm đơn. API cũng có dạng nhận `yeuCauGiaoNhan` trong request tạo đơn nhưng kiểm tra và ghi lượt sau khi procedure tạo đơn đã commit.
- Dùng một nghiệp vụ tạo đơn nhận danh sách lượt và lưu trong một transaction SQL. Tách lỗi in/tải chi tiết khỏi kết quả tạo đơn. Dùng mã yêu cầu ổn định để xác định kết quả khi mất phản hồi và người dùng gửi lại.
- Nghiệm thu với hai lượt, dữ liệu lượt thứ hai lỗi và mất kết nối sau khi máy chủ đã commit. Người dùng cần thấy mã đơn đã lưu hoặc trạng thái cần thử lại, và mỗi lượt đã chọn chỉ được ghi một lần.

Nguồn: [POS lập đơn](../frontend/src/pages/pos/PosCreateOrderPage.jsx#L294) · [API tạo đơn](../backend/src/controllers/order.controller.js#L358) · [Sinh mã](../backend/src/utils/helpers.js#L1)

### R03 · P1 · Trạng thái giao nhận, đã trả đồ và COD có thể lệch nhau

| Tình huống | Hành vi suy ra từ mã | Điều kiện nghiệm thu |
| --- | --- | --- |
| Giao trả khi đơn chưa sẵn sàng hoặc đã hủy | Procedure cập nhật lượt kiểm tra loại lượt và trạng thái giao trước đó. Nó chưa kiểm tra tình trạng của đơn, trong khi quy COD đòi đơn phải chờ trả. View lịch cũng chưa loại đơn hủy. | Chỉ cho giao thành công khi đơn đủ điều kiện. Đơn hủy biến mất khỏi việc đang chờ hoặc hiển thị ở trạng thái kết thúc rõ ràng. |
| Giao thành công với đơn đã thanh toán trước | Cập nhật chỉ ghi vào lượt giao. Nhánh quy COD cập nhật `ThoiDiemTraDo` nhưng yêu cầu khoản thu hộ dương. Đơn đã trả tiền có thể vẫn cần thêm bước xác nhận tại quầy; E2E hiện có kiểm tra trạng thái lượt ở nhánh này. | Chốt quy tắc trả đồ cho giao trả thành công có và không có COD. Đơn thanh toán trước phải ra khỏi hàng đợi trả và cảnh báo tồn khi đã giao. |
| Tạo lượt giao COD trước rồi bổ sung lượt lấy | Tạo lượt mới chỉ tính COD cho chính lượt vừa tạo nếu lượt đó bật thu hộ. Khoản COD cũ có thể thiếu 20.000đ sau khi thêm lượt lấy. Quy ca từ chối khi COD lệch tổng. | Tính lại COD đang mở khi tổng thay đổi, hoặc chặn điều chỉnh sau khi đã bàn giao đồ. Tạo hai lượt theo hai thứ tự phải cho cùng số tiền phải thu. |
| Bật thu hộ trên lượt lấy hoặc tạo lặp lượt cùng loại | Procedure tạo lượt chỉ giới hạn số lượt giữ COD dương, còn procedure quy COD yêu cầu lượt giao trả. Tổng phí cộng mọi dòng giao nhận. | Chỉ bật COD trên lượt giao trả. Nếu nghiệp vụ giới hạn một lượt mỗi loại trên một đơn, thực thi giới hạn ở SQL và tái dùng cùng bản ghi khi hẹn lại. |
| Chỉnh cân sau khi shipper báo giao xong, trước khi bàn giao tiền | Procedure sửa cân chỉ chặn đơn đã thanh toán. Nó giữ nguyên COD của lượt đã giao thành công. Quy ca có thể mắc ở điều kiện khớp tổng. | Cố định số tiền sau khi ghi nhận đã giao/thu hộ, đồng thời quy định quy trình xử lý sai lệch có audit. |

Chốt các điều kiện trên trong stored procedure rồi dùng cùng ma trận để ẩn hoặc vô hiệu hóa thao tác trên UI. Cân nhắc trạng thái hiển thị riêng **“Đã giao · Chờ bàn giao COD”** dựa trên dữ liệu hiện có. Kiểm tra snapshot chỉ đọc thấy **0** đơn thanh toán trước đã giao nhưng chưa ghi trả, **0** đơn hủy còn lượt hoạt động và **0** lượt COD lệch tổng theo các bộ lọc đã nêu. Những dữ liệu đó chưa đi qua các kịch bản lỗi trong bảng.

Nguồn: [Tạo lượt](../database/05_stored_procedures.sql#L369) · [Cập nhật lượt](../database/05_stored_procedures.sql#L880) · [Quy COD](../database/05_stored_procedures.sql#L1015) · [Sửa cân](../database/05_stored_procedures.sql#L124) · [View lịch](../database/03_views.sql#L147) · [Kiểm tra E2E hiện có](../backend/tests/e2e_flow.test.js#L284)

### R04 · P1 · Chuyển trạng thái đơn chưa đồng bộ với giao dịch thu tiền

`sp_ChuyenTrangThaiDon` đọc trạng thái rồi cập nhật theo mã đơn, trong khi các procedure thu tiền và quy COD dùng khóa cập nhật. Có khả năng hủy và thu tiền đồng thời đều vượt kiểm tra ở những thời điểm khác nhau. Procedure cũng cho phép nhảy qua bước xử lý nếu đủ số lượng và việc xác nhận trả lần nữa có thể ghi đè giờ trả. Hộp tùy chọn trên POS cho phép chọn thêm trạng thái ngoài nút bước tiếp theo. Vì vậy, quy tắc ở SQL cần rõ cho cả thao tác nghiệp vụ bình thường.

Thống nhất ma trận trạng thái, các bước được phép làm tắt và hành vi khi gửi lại. Khóa dòng đơn khi đọc và cập nhật theo trạng thái kỳ vọng. Xử lý lệnh lặp cuối vòng đời theo hướng giữ nguyên mốc đã ghi. Test hai phiên song song cho cặp hủy/thu tiền và hủy/quy COD, kiểm tra chỉ tồn tại một kết quả hợp lệ.

Nguồn: [Chuyển trạng thái](../database/05_stored_procedures.sql#L173) · [Khóa khi thu tiền](../database/05_stored_procedures.sql#L245) · [Các bước trên POS](../frontend/src/pages/pos/PosOrdersPage.jsx#L1089)

### R07 · P2 · Dòng dịch vụ có thể mất hoặc sai đơn vị

Procedure tạo đơn lọc danh mục bằng `INNER JOIN` và trạng thái đang áp dụng, rồi chỉ kiểm tra có ít nhất một dòng được insert. Giỏ có một dịch vụ hợp lệ và một dịch vụ vừa bị ngừng áp dụng có thể trả thành công với giỏ thiếu dòng. Số lượng `Chiếc` được kiểm tra lớn hơn 0 ở SQL, vẫn có thể là số lẻ. Procedure cập nhật sau giặt sửa được dòng bất kỳ, kể cả dòng tính theo chiếc hoặc đơn hủy còn chưa thanh toán. API ép kiểu số trước khi kiểm tra đầy đủ, khiến giá trị không hợp lệ có thể đi vào nhánh mặc định chờ cân.

Kiểm tra toàn bộ danh sách trước insert và trả mã hoặc tên dòng lỗi. Bắt buộc chiếc là số nguyên dương. Quy định riêng quyền sửa số chiếc và quyền nhập cân Kg. Kiểm tra thêm tương quan `NhomDichVu`–`DonViTinh` và sàn bằng 0 cho loại tính theo chiếc khi quản trị danh mục. Các điều kiện này có thể thực thi bằng procedure hoặc ràng buộc phù hợp trong lược đồ 15 bảng.

Nguồn: [Tiếp nhận](../database/05_stored_procedures.sql#L65) · [Sửa khối lượng](../database/05_stored_procedures.sql#L121) · [CHECK danh mục và số lượng](../database/01_create_database_and_tables.sql#L116) · [Chuẩn hóa đầu vào](../backend/src/controllers/order.controller.js#L334)

### R09 · P2 · Trạng thái kho và giới hạn bồi thường

- **Kho.** Luồng API duyệt phiếu đúng hướng. Tầng SQL vẫn cấp INSERT trực tiếp vào phiếu và chi tiết cho role tại quầy. Trigger nhập kho chỉ chạy sau UPDATE chuyển từ Chờ duyệt sang Đã duyệt. Do đó quyền ghi bảng trực tiếp không thực thi cùng bất biến với procedure, kể cả khả năng thay đổi chi tiết sau khi duyệt bằng thao tác thêm dòng. Gỡ quyền DML của role vận hành ở các bảng này, chuyển sang EXECUTE procedure, rồi kiểm tra ca 2 phiên xuất cùng vật tư. Trigger xuất đang tách bước kiểm tra và trừ tồn, nên cần xác nhận khi tranh chấp lỗi nghiệp vụ ổn định và số tồn không âm.
- **Bồi thường.** Trigger áp trần từng hồ sơ tại lúc ghi. Chốt với nghiệp vụ trần 10 lần tính cho từng hồ sơ hay tổng khoản đã đền của một đơn, vì lược đồ cho phép nhiều hồ sơ cùng đơn. Nếu trần tính theo đơn, kiểm tra tổng các khoản được duyệt trong transaction. Thử thêm trường hợp đơn chưa cân, hoặc phí dịch vụ giảm sau khi duyệt.

Nguồn: [Quyền ghi bảng](../database/06_security_roles.sql#L23) · [Trigger kho](../database/04_triggers.sql#L13) · [Trigger bồi thường](../database/04_triggers.sql#L106) · [Xử lý hồ sơ](../database/05_stored_procedures.sql#L1335)

## 3. Backend, phân quyền và báo cáo

### R05 · P1 · Cấu hình JWT và trạng thái tài khoản

Ứng dụng có khóa JWT dự phòng cố định trong mã. Middleware tin vai trò và trạng thái từ token đã cấp, với TTL mặc định 12 giờ. Sau khi chủ khóa tài khoản, login mới bị chặn nhưng token cũ vẫn có thể đi qua các route chỉ kiểm tra token. Một số procedure có kiểm tra lại nhân viên đang hoạt động, nên tác động phụ thuộc endpoint. Login cũng còn nhánh đối chiếu mật khẩu dạng rõ cho bản ghi cũ.

Yêu cầu khóa ký từ cấu hình khi khởi động, bỏ giá trị dự phòng, kiểm tra nhân viên còn hoạt động và quyền hiện hành ở các route bảo vệ, rồi di trú mật khẩu cũ sang bcrypt. Giảm trường dữ liệu cá nhân trong token và đánh giá cách lưu phiên vì frontend hiện dùng `localStorage`. Kiểm thử khóa tài khoản đang đăng nhập trong một phiên khác, sau đó kiểm tra API đọc và ghi đều trả kết quả phù hợp.

Nguồn: [Đăng nhập](../backend/src/controllers/auth.controller.js#L49) · [Xác minh token](../backend/src/middlewares/auth.middleware.js#L20) · [Lưu phiên phía trình duyệt](../frontend/src/api/client.js#L34)

### R06 · P1 · Shipper được cấp rộng hơn phạm vi việc đã phân công

API trả lượt của chính shipper và các lượt chưa gán. Procedure cũng cho phép shipper tiếp nhận lượt chưa gán. Quy tắc dự án giới hạn theo lượt được phân công. Ở SQL, view được cấp quyền đọc thiếu bộ lọc theo principal, và role shipper có quyền UPDATE trực tiếp các cột trạng thái, giờ cập nhật và ghi chú. Kiểm tra thêm quyền ở bảng giá API, vì GET services chỉ yêu cầu đăng nhập nên shipper đã đăng nhập cũng qua được route này.

Chốt nghiệp vụ quầy phân công trước khi shipper thấy việc. Nếu cần luồng nhận việc chung trong tương lai, thiết kế hành động nhận việc rõ ràng và chỉ mở chi tiết liên hệ theo đúng phạm vi. Gỡ UPDATE trực tiếp của role shipper, chỉ cho đổi trạng thái qua procedure có kiểm tra danh tính người thao tác và lượt được gán. Kiểm thử theo cả API và SQL với hai tài khoản shipper và một lượt chưa phân công. Snapshot hiện có 0 lượt chưa gán đang hoạt động.

Nguồn: [Lọc lịch API](../backend/src/controllers/delivery.controller.js#L5) · [Phân công và cập nhật SQL](../database/05_stored_procedures.sql#L891) · [Quyền shipper](../database/06_security_roles.sql#L81) · [Route dịch vụ](../backend/src/routes/service.routes.js#L13)

### R10 · P2 · Ý nghĩa ngày chi phí và phạm vi chỉ tiêu lợi nhuận

View ghi doanh thu theo ngày thanh toán, chi phí kho theo ngày lập phiếu đã duyệt và chi phí bồi thường theo ngày ghi nhận hồ sơ đã đền. Duyệt hoặc đền ở tháng sau có thể thay đổi báo cáo tháng trước. Biểu thức `LoiNhuanThuan` hiện lấy doanh thu trừ tiền phiếu nhập và tiền bồi thường. Đây là chỉ tiêu theo các khoản được lưu trong 15 bảng. Cần ghi rõ cách tính trên dashboard và thống nhất báo cáo muốn theo ngày phát sinh, ngày duyệt hay ngày chi tiền. Nếu nghiệp vụ chọn ngày duyệt/xử lý, ưu tiên nguồn nhật ký đáng tin cậy và có quy tắc cho dữ liệu cũ trước khi thay đổi lược đồ.

Nguồn: [View báo cáo tài chính](../database/03_views.sql#L175) · [Dashboard](../frontend/src/pages/owner/OwnerDashboardPage.jsx#L602)

### R11 · P2 · Quy ước múi giờ còn phân tán

SQL dùng `SYSDATETIME()`, UI chọn ca theo đồng hồ trình duyệt, lịch nhập qua `datetime-local` và API gọi `new Date(value)` rồi gửi `DateTime2`. Kết quả phụ thuộc cả timezone của backend, SQL Server, trình duyệt và cấu hình driver. Xác lập một hợp đồng cho giờ cửa hàng tại Huế và thời điểm có múi giờ. Kiểm tra thời gian hẹn hiển thị giống trên hai thiết bị và các biên 07:00/12:00/17:00/22:00, đặc biệt vào lúc đổi ngày. Mốc đồ tồn hiện dùng số lần qua ranh giới ngày của `DATEDIFF(DAY)`, nên xác nhận đây là cách tính cửa hàng muốn dùng.

Nguồn: [Chuyển kiểu ngày](../backend/src/utils/helpers.js#L14) · [Giờ hẹn API](../backend/src/controllers/order.controller.js#L329) · [Hiển thị giờ và ca UI](../frontend/src/utils/format.js#L7) · [View đồ tồn](../database/03_views.sql#L84)

### R12 · P2 · Hợp đồng lỗi, phân trang và hiệu năng

- Các controller chấp nhận nhiều bí danh trường và ép kiểu rải rác. Ví dụ, chuỗi `"false"` thành true khi gọi `Boolean`, còn ngày hẹn sai có thể tự chuyển sang ngày mai. Chuẩn hóa payload ở đầu route, giữ alias đang có người dùng trong giai đoạn chuyển tiếp và trả lỗi gắn với trường tương ứng.
- Middleware dùng HTTP 400 cho hầu hết lỗi nghiệp vụ, còn lỗi bất ngờ có thể trả trực tiếp `err.message`. Phân biệt đầu vào sai, thiếu quyền, không tìm thấy, xung đột nghiệp vụ và lỗi hệ thống. Trả mã lỗi ổn định để UI xử lý các nhánh như đổi ca hoặc đơn đã thanh toán. Ở môi trường dùng thật, đặt CORS theo origin phục vụ ứng dụng và giới hạn thử đăng nhập.
- Danh sách đơn/khách/ca đã có một số nhánh phân trang. Giao nhận, sự cố, đồ tồn và báo cáo ngày vẫn có đường trả toàn bộ. Đo payload và execution plan trên dữ liệu tăng dần; thêm giới hạn hoặc bộ lọc theo ngày/trạng thái nơi có tải lớn. Đồng nhất công thức tiền giữa view chi tiết, function và báo cáo sau khi xử lý R01.
- Nén JSON đang dùng `gzipSync` ở luồng gửi phản hồi. Đo ảnh hưởng với báo cáo lớn trước khi chọn middleware nén chuẩn hoặc nén ở reverse proxy. Đảm bảo phản hồi gzip xử lý đúng `Accept-Encoding` và giữ các giá trị `Vary` khác.

Nguồn: [Validate đơn](../backend/src/controllers/order.controller.js#L323) · [Validate giao nhận](../backend/src/controllers/delivery.controller.js#L64) · [Middleware lỗi](../backend/src/middlewares/error.middleware.js#L116) · [Express](../backend/src/server.js#L23) · [Báo cáo ngày](../backend/src/controllers/admin.controller.js#L145)

## 4. UI/UX theo vai trò

Những điểm có thể xác nhận trên mã gồm tìm SĐT toàn cục cho quầy, các trạng thái đơn có nhãn, modal HTML có quản lý focus và cuộn trong nội dung, phiếu in riêng, và lịch shipper có nút gọi nhanh. Đơn được tải theo route với các chunk riêng trong build. Chất lượng trải nghiệm tại kích thước màn hình thực tế và trợ năng cần được kiểm chứng qua thao tác.

| Vai trò hoặc màn hình | Phát hiện và hướng xử lý | Tiêu chí kiểm tra |
| --- | --- | --- |
| Quầy · Mở/chốt ca, kho | **R08 P2.** Lỗi tải ca hiện tại/COD bị đổi thành `null` hoặc `[]`. Một số danh sách kho cũng đổi lỗi thành mảng rỗng. Người thao tác có thể hiểu rằng không còn việc tồn. Hiển thị lỗi theo từng phần, giữ dữ liệu lần tải thành công và cho tải lại. Ở bước đối soát, thể hiện rõ số liệu nào vừa được xác nhận. | Làm lỗi riêng API COD trong khi trang vẫn tải. Hàng đợi cần hiển thị lỗi và hành động tải lại, không hiện như danh sách rỗng. |
| Quầy · Nhận đơn và in phiếu | **R13 P2.** Có kiểm tra trường bắt buộc và focus vào trường lỗi. Giỏ đơn và thông tin đã nhập chưa có bảo vệ khi rời trang. Kết quả lưu phụ thuộc request tải chi tiết phục vụ in. Cần giữ mã đơn sau khi commit, cho in lại và cảnh báo rời trang khi giỏ đang nhập. | Lập đơn khách vãng lai, thêm hai lượt giao nhận, thử rời trang khi đang nhập và in lại từ chi tiết đơn. Kiểm tra bản K80 thực tế. |
| Quầy · Chi tiết đơn | **R13 P2.** Màn lớn gom cân, trạng thái, thu tiền, lượt giao và sự cố. Banner trong modal có thông báo ARIA nhưng có thể nằm ngoài phần đang cuộn khi người dùng thao tác ở cuối. Ưu tiên một hành động tiếp theo và đặt phản hồi cạnh hành động hoặc điều hướng focus đến phản hồi. | Mở modal, cuộn đến phần thanh toán, gây lỗi và xác nhận phản hồi xuất hiện ở phần nhìn thấy. Tab và Escape hoạt động đúng, focus quay về nút mở. |
| Shipper · Điện thoại | **R14 P2.** Có số COD nổi bật, gọi qua `tel:` và bước xác nhận giao thất bại. Nút hoàn tất giao nằm gần các thao tác khác và chuyển trạng thái ngay khi bấm. Nên xác nhận số tiền đã thu trong cùng thao tác hoặc yêu cầu xác nhận ở lượt COD. Mở rộng vùng chạm của các thao tác thường dùng và thể hiện đang gửi/đã gửi. | 375/430 px, xoay ngang, bấm liên tiếp, mạng chậm và giao thất bại. Kiểm tra chỉ ghi một lần và nút gọi vẫn thao tác được dễ dàng. |
| Chủ tiệm · Dashboard và tác vụ duyệt | **R14 P2.** Dashboard, kho, ca và sự cố đã có lối vào riêng. Cho biết khoảng ngày, quy ước ngày hạch toán và đơn vị trên các KPI/biểu đồ tài chính. Giữ tác vụ chờ duyệt thành đường dẫn có ngữ cảnh để quay lại danh sách cần xử lý. | Lọc tháng, duyệt một khoản, quay về dashboard và đối chiếu số liệu với view. Dùng bàn phím đọc KPI/điểm dữ liệu. |
| Toàn ứng dụng | **R14 P2–P3.** Skip link, focus ring và native dialog là nền tảng tốt. Kiểm tra tiếp trạng thái tải bất đồng bộ, menu bàn phím trong modal chi tiết, tương phản chữ/badge, cỡ chữ khi zoom và phần tử sticky. Kích thước 44px là mục tiêu thao tác cảm ứng cho các nút chính. | Tab/Shift+Tab, Escape, đọc màn hình, zoom 200%, reduced motion và responsive 375/768/1280 px. Xác nhận chỉ tiêu trợ năng bằng trình duyệt và thiết bị thực. |

Nguồn: [Ca POS](../frontend/src/pages/pos/PosShiftsPage.jsx#L57) · [Kho POS](../frontend/src/pages/pos/PosInventoryPage.jsx#L41) · [Nhận đơn](../frontend/src/pages/pos/PosCreateOrderPage.jsx#L294) · [Chi tiết đơn](../frontend/src/pages/pos/PosOrdersPage.jsx#L1065) · [Shipper](../frontend/src/pages/shipper/ShipperDashboardPage.jsx#L275) · [Modal dùng chung](../frontend/src/components/Modal.jsx#L24) · [Hệ thiết kế](../design-system/evo-laundry/MASTER.md) · [Đánh giá UI/UX chuyên sâu](UI_UX_REVIEW.md)

## 5. Vận hành và kiểm thử

### R15 · P2 · Thiết lập CSDL và test đang phụ thuộc dữ liệu ban đầu

Script khởi tạo xóa rồi tạo lại `EVO_Laundry`. Bộ SQL test gọi trực tiếp các thao tác ghi như đổi giá, xuất vật tư và chốt ca. E2E dựa vào fixture cụ thể, ví dụ số tồn VT001 và phiếu PN001, rồi ghi trạng thái mới. Tách khởi tạo mới, chạy kiểm tra và cập nhật môi trường hiện hữu. Chuẩn bị một instance/CSDL test cô lập cho kịch bản có ghi, cấu hình tên đích xuyên suốt các script rồi nạp lại fixture trước mỗi lượt chạy. Bộ hiện tại có giá trị cho demo nhưng cần bổ sung các bất biến theo phiên bản giá, xử lý lưu một phần, sau khóa tài khoản và tranh chấp đồng thời.

Nguồn: [Script thiết lập](../database/setup_db.ps1) · [Tạo lại CSDL](../database/01_create_database_and_tables.sql#L5) · [SQL verification](../database/test_verification.sql#L23) · [Fixture E2E](../backend/tests/e2e_flow.test.js#L259) · [Rà soát ca chuyên sâu](CA_LAM_VIEC_LOGIC_REVIEW.md)

### Đã chạy trong lần rà soát này

| Kiểm tra | Kết quả |
| --- | --- |
| `npm.cmd --prefix frontend run build` | Thành công, Vite build 2.185 module. Chunk chính khoảng 289 kB trước gzip. |
| `node --check` | 24 tệp backend trong `src` và tệp E2E qua kiểm tra cú pháp. |
| SQL Server Express qua Windows Authentication | Truy vấn chỉ đọc thành công. Đếm được 15 bảng, 7 view, 27 procedure, 6 function, 5 trigger. |
| SQL kiểm tra dữ liệu hiện có | 274 dòng Kg đã thanh toán có thành tiền theo lượng thấp hơn giá sàn đang áp dụng. Các bộ lọc đơn đã giao nhưng thiếu mốc trả của đơn trả trước, đơn hủy còn lượt hoạt động, lượt đang hoạt động chưa gán và khoản COD dương lệch tổng đều trả 0. |
| Smoke test API qua backend tạm trên loopback | `GET /api/health` → 200, `GET /api/orders` thiếu token → 401, `POST /api/auth/login` với body rỗng → 400. |

Rà soát UI/UX dựa trên JSX/CSS và tài liệu thiết kế. Các kịch bản trình duyệt, in K80, trợ năng và cạnh tranh transaction còn cần chạy trên môi trường kiểm thử. Bộ SQL verification và E2E đầy đủ có thao tác ghi vào dữ liệu fixture nên được dành cho CSDL cô lập. Các tình huống lỗi trong báo cáo dựa trên đường thực thi trong mã, trừ những quan sát được ghi rõ trong bảng kiểm tra.

## 6. Thứ tự xử lý đề xuất

| Đợt | Công việc | Điều kiện hoàn thành |
| --- | --- | --- |
| 1 | R01 giá lịch sử, R02 transaction tạo đơn, R03 giao nhận/COD, R04 chuyển trạng thái | Đơn cũ giữ tổng tiền, tạo đơn hai lượt an toàn khi lỗi, ca khớp tiền, hủy và thanh toán song song chỉ cho một kết quả hợp lệ. |
| 2 | R05 thu hồi quyền, R06 giao việc đúng phạm vi, R07 kiểm tra mọi dòng, R09 bảo vệ luồng kho/sự cố | Các vai trò qua ma trận quyền ở API và SQL. Kiểm thử quyền, giỏ hỗn hợp và cập nhật kho đồng thời có kết quả ổn định. |
| 3 | R08 và R10–R15, kèm đo tại quầy và trên điện thoại | Trang hiển thị lỗi tải rõ ràng, có thể lập đơn và in lại an toàn, báo cáo giải thích đúng kỳ và công thức, chạy lại test được trên môi trường cô lập. |
