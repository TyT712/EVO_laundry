# EVO Laundry — Review commit d6b740c

**07/12/2026 · So với 72fdace · 26/26 bước E2E đạt · Frontend build thành công.**

Commit này khắc phục ba vấn đề vận hành đã nêu ở kỳ trước. Shipper nhìn thấy chuyến cũ đang chờ dù đã có hàng trăm chuyến mới hơn, POS bảo vệ cả bản nháp chỉ nhập địa chỉ khi chuyển trang, và màn đăng nhập mặc định đã ẩn tài khoản mẫu. **Hai P1 còn mở** là nâng cấp CSDL hiện hữu và việc trả nhầm đơn khi hai yêu cầu khác nội dung trùng mã. Bộ E2E xanh trên seed mới chưa bao phủ hai trường hợp đó.

**Kết quả trên Edge ở chiều rộng 375 px.** Thẻ đơn đầu tiên đã dịch từ khoảng y=770 lên y=496, đưa nút nhập cân vào ngay màn hình đầu. Điểm còn gây nhầm là bộ lọc báo 317 đơn chờ trả trong khi danh sách mới tải 23 đơn. Nhãn “Đang hiển thị 23/317” sẽ giúp nhân viên hiểu cả hai con số. [Ảnh POS thực tế](review-d6b740c/nvquay01-375.jpg)

## Những việc còn cần xử lý

| Ưu tiên | Bằng chứng và ảnh hưởng | Cách sửa và điều kiện nghiệm thu |
| --- | --- | --- |
| P1 · Nâng cấp CSDL | Commit này không sửa SQL hay xác thực. Chế độ ApplyObjectsOnly chạy 02–06, trong khi các ràng buộc mới nằm trong 01, tài khoản bcrypt được nạp từ 07. Cài mới và nâng cấp một CSDL có dữ liệu có thể cho hai kết quả khác nhau. | Thêm migration chạy lặp an toàn cho CHECK/index và quy trình chuyển đổi hoặc đặt lại mật khẩu. Nâng cấp một bản sao CSDL cũ rồi kiểm tra đăng nhập, ràng buộc, dữ liệu lịch sử và khả năng chạy migration lần hai. [Setup](../database/setup_db.ps1#L28) · [DDL](../database/01_create_database_and_tables.sql#L397) |
| P1 · Retry nhận nhầm đơn | Procedure gặp cùng mã và cùng nhân viên sẽ trả ngay đơn cũ. UI sinh mã bằng thời gian tới giây và hai chữ số ngẫu nhiên. Hai tab có thể trùng mã, hoặc người dùng sửa giỏ sau khi mất phản hồi rồi gửi lại. | Dùng mã yêu cầu đủ duy nhất và so sánh nội dung khi gặp lại mã. Cùng mã, cùng nội dung trả kết quả trước. Cùng mã, khác dịch vụ hoặc khách phải báo xung đột. [Procedure](../database/05_stored_procedures.sql#L49) · [Sinh mã](../frontend/src/utils/format.js#L61) |
| P2 · Số đơn chờ tại quầy dễ bị hiểu sai | Trong cùng màn hình, bộ lọc “Chờ trả hàng” hiện **317**, tiêu đề “Chờ khách lấy hàng” hiện **23**. Bộ lọc dùng tổng từ API, tiêu đề dùng độ dài danh sách đã tải. Đây là khác biệt phạm vi đếm trên dữ liệu phân trang. | Ghi “Đang hiển thị 23/317” hoặc dùng tổng nhất quán. Sau khi tải thêm hoặc tìm theo SĐT, nhãn phải nêu rõ số hiển thị và tổng tương ứng. [POS](../frontend/src/pages/pos/PosOrdersPage.jsx#L974) |
| P2 · Đổi tab shipper khi mạng chậm | Mỗi phản hồi tải lịch đều ghi vào danh sách và bộ đếm. Khi người dùng đổi tab nhanh, phản hồi của tab trước có thể về cuối và ghi đè nội dung tab mới. Đây là phát hiện từ mã. | Hủy request cũ hoặc chỉ nhận phản hồi đúng phiên tải hiện tại. Test trì hoãn riêng tab lịch sử rồi đổi sang việc chờ. Tab đã chọn phải giữ đúng danh sách kể cả khi phản hồi cũ vừa về. [Shipper](../frontend/src/pages/shipper/ShipperDashboardPage.jsx#L47) |
| P2 · Cảnh báo nháp sai sau khi lập đơn từ tra cứu SĐT | Điều kiện nháp so SĐT hiện tại với SĐT đầu vào từ URL. Sau khi lập thành công, form xóa SĐT về chuỗi rỗng. Nếu trang ban đầu có SĐT điền sẵn, hai giá trị vẫn khác dù nhân viên vừa lưu xong. Đây là nhánh suy ra từ mã. | Đặt lại mốc so sánh khi tạo giỏ kế tiếp. Thử mở từ tra cứu SĐT, lưu đơn rồi chuyển sang Khách hàng. Trang chỉ nên hỏi khi có thay đổi mới. [Nhận diện nháp](../frontend/src/pages/pos/PosCreateOrderPage.jsx#L96) · [Reset form](../frontend/src/pages/pos/PosCreateOrderPage.jsx#L432) |
| P3 · Thứ tự phân trang việc chờ | API sắp nhóm pending theo giờ hẹn và giờ cập nhật. Hai lượt có thể trùng cả hai giá trị, nhất là dữ liệu có độ chính xác đến giây. Thứ tự giữa các trang khi đó chưa xác định. | Thêm mã lượt làm khóa sắp cuối. Dùng nhiều lượt cùng hai mốc thời gian để kiểm tra hai trang liên tiếp không lặp hoặc sót. [API giao nhận](../backend/src/controllers/delivery.controller.js#L65) |

## Đánh giá giao diện trực tiếp bằng Edge DevTools

Đã mở năm màn hình thật, đo kích thước nút qua DOM và chụp ảnh qua DevTools Protocol. Màn hình di động dùng viewport **375 × 850**, màn hình quầy và chủ tiệm dùng **1280 × 850** trên Edge Windows. Ba vai trò đăng nhập thành công qua API thật với dữ liệu seed trên CSDL review. Các màn đã đo không tràn ngang. Trong phiên quan sát, không ghi nhận phản hồi HTTP từ 400 trở lên hoặc exception JavaScript.

| Màn hình | Quan sát trực tiếp | Đánh giá |
| --- | --- | --- |
| Đăng nhập · 375 px | Form có hai trường được gắn nhãn và một nút đăng nhập chính. Danh sách tài khoản nhanh đã ẩn ở cấu hình mặc định. | Dễ nhận biết thao tác đầu tiên. Việc bật demo hiện yêu cầu cả chế độ dev và cờ cấu hình. Quy tắc này xử lý hiển thị trên UI, việc quản lý tài khoản seed khi triển khai vẫn thuộc quy trình vận hành. [Ảnh đăng nhập](review-d6b740c/login-375.jpg) |
| Danh sách POS · 375 px | Thẻ đơn đầu tiên bắt đầu khoảng **y=496**, so với khoảng **y=770** ở ảnh kỳ trước, và nút “Nhập cân nặng” đã nằm trọn trong màn đầu. Ô tra cứu trên thanh đầu đọc được đầy đủ. Bộ lọc chính cao **40 px**, nút nhập cân cao **36 px**. | Cải thiện rõ ở thao tác tiếp theo của nhân viên. Nên ưu tiên tăng vùng bấm nhập cân và giải thích hai số 23/317 trước khi chỉnh tiếp màu hoặc khoảng cách. [Ảnh mới](review-d6b740c/nvquay01-375.jpg) · [Ảnh trước](review-72fdace/nvquay01-375.jpg) |
| Lập đơn · 1280 px | Ngày hẹn dùng dd/mm/yyyy, giờ dùng 24h. Hai ô nhập khớp dòng xác nhận bên dưới. Nút nhóm dịch vụ tăng từ **28 lên 40 px**, thẻ dịch vụ cao **82 px**. Khi chỉ nhập địa chỉ rồi bấm Khách hàng trên menu, hộp thoại giữ/bỏ nháp xuất hiện. | Hai lỗi chính ở màn này đã cải thiện. Nên thử thêm bàn phím số trên điện thoại vì các ô dùng inputMode numeric nhưng người nhập cần dấu / và : để tạo giá trị hợp lệ. [Ảnh lập đơn](review-d6b740c/nvquay01-1280.jpg) · [Ô ngày giờ](../frontend/src/components/VnDateTimeInput.jsx#L18) |
| Shipper · 375 px | Tab hiện **1 cần xử lý, 619 đã xong, 620 tất cả**. Màn đầu hiển thị đúng chuyến chờ cũ cùng số tiền **35.000đ**, phí đã gồm **20.000đ**. Ba nút trạng thái cao **46 px**, tab cao **44 px**. Bấm Đã xong hiện nút xem thêm chuyến cũ. | Số tiền và bước xác nhận giao đọc được ngay trong thẻ. Trạng thái dữ liệu có giờ cập nhật. Giờ hẹn của chuyến thử đã qua nhiều tháng nhưng chỉ hiện như giờ hẹn thường. Nhãn quá hẹn sẽ giúp shipper phân biệt chuyến cần gọi lại. [Ảnh shipper](review-d6b740c/shipper02-375.jpg) |
| Dashboard · 1280 px | Bộ chọn Ngày/Tuần/Tháng tăng từ **24 lên 40 px**. Nút làm mới cao **40 px**. Quy ước hạch toán và giờ Huế nằm ngay dưới tiêu đề biểu đồ. | Dễ chọn kỳ và hiểu căn cứ doanh thu hơn bản trước. Khi xem hình tổng thể, chữ trên trục thời gian vẫn nhỏ hơn rõ rệt so với KPI. Nên kiểm tra khả năng đọc ở khoảng cách thực tế của máy quầy. [Ảnh dashboard](review-d6b740c/chutiem-1280.jpg) |

## Kiểm chứng nghiệp vụ và giới hạn

- Đã khởi tạo riêng **EVO_Review_fb55d31395** bằng script 01–07 trên SQL Server Express. Bộ E2E đã chạy hoàn tất **26/26**, bao gồm giá sàn lịch sử, rollback đơn hai lượt, cân và thanh toán, tranh chấp hủy/thu tiền, COD, khóa token sau khi khóa nhân viên, xuất kho đồng thời, chốt ca và nhật ký. [Bộ kiểm thử](../backend/tests/e2e_flow.test.js)
- Bước mới 4.7 tạo một chuyến chờ cũ cạnh 305 chuyến hoàn thành mới hơn. API vẫn trả chuyến chờ, bộ đếm đúng điều kiện kiểm thử và hai trang lịch sử không trùng mã. Ảnh giao diện chụp **sau** khi chạy bộ này, vì vậy số đơn, doanh thu và giá dịch vụ trong ảnh là dữ liệu kiểm thử. [Kịch bản phân trang](../backend/tests/e2e_flow.test.js#L862)
- Build production frontend thành công. Kiểm tra UI dùng bản Vite dev với backend thật và dữ liệu cô lập. Chưa kiểm tra in nhiệt K80, trình đọc màn hình, bàn phím cảm ứng thật hoặc nâng cấp trên bản sao CSDL cũ.

<details>
<summary>Báo cáo kỳ trước tại 72fdace và đối chiếu R01–R15</summary>

# EVO Laundry — Rà soát sau commit 72fdace

**Ngày đánh giá 07/12/2026.** So sánh mã ứng dụng với `60764eb`, chạy lại 25 bước E2E qua Express và SQL Server, kiểm tra giao diện thực trong Microsoft Edge qua Chrome DevTools Protocol. Bản đánh giá ngày 06/12 vẫn có trong lịch sử Git của tệp này tại commit `72fdace`.

## Kết luận

**25/25 bước E2E đạt trên CSDL khởi tạo mới.** Ba lỗi ưu tiên của lần trước đã có sửa và có kiểm thử chạy thành công cho các tình huống chính: giữ giá sàn lịch sử, tạo đơn hai lượt nguyên tử và quy COD vào ca. Bản này đủ cơ sở để demo các luồng đó với dữ liệu seed mới. Việc nâng cấp CSDL đang sử dụng và nhận diện chính xác một yêu cầu gửi lại vẫn cần xử lý.

## Các phát hiện còn ảnh hưởng vận hành

| Ưu tiên | Phát hiện và hệ quả | Cách sửa và nghiệm thu |
| --- | --- | --- |
| P1 · Nâng cấp | Backend chỉ nhận mật khẩu bcrypt. Chế độ cập nhật đối tượng SQL chỉ chạy các tệp 02–06, trong khi seed bcrypt ở 07 và hai CHECK cùng unique index mới ở 01. CSDL nâng cấp theo đường này có thể thiếu ràng buộc và tài khoản cũ có thể mất khả năng đăng nhập. Trên dịch vụ sẵn có tại cổng 5173, thông tin demo của cả ba vai trò trả 401. Cùng các tài khoản này trả 200 trên seed mới. Chưa xác định nguyên nhân 401 của dịch vụ cũ. | Bổ sung migration chạy lặp an toàn cho dữ liệu hiện hữu, rà bản ghi xung đột trước khi tạo index, cung cấp luồng đặt lại hoặc chuyển đổi mật khẩu. Kiểm tra trên bản sao CSDL cũ với đơn lịch sử và cả ba tài khoản. [Setup](../database/setup_db.ps1#L29) · [DDL](../database/01_create_database_and_tables.sql#L397) · [Login](../backend/src/controllers/auth.controller.js#L65) |
| P1 · Nhận nhầm đơn khi retry | Procedure coi cùng mã đơn và cùng nhân viên là yêu cầu cũ rồi trả ngay đơn đã lưu. Mã phía UI chỉ có 100 hậu tố mỗi giây. Hai tab của cùng nhân viên có thể trùng mã. Sau lần gửi mất phản hồi, sửa giỏ rồi gửi lại cũng có thể nhận biên nhận của nội dung trước. E2E thử gửi lại cùng payload. | Tăng độ duy nhất của mã yêu cầu. Khi gặp mã cũ, so sánh nội dung nghiệp vụ và báo xung đột nếu khác. Test hai payload khác nhau cùng mã và cùng nhân viên. [Nhánh trả đơn cũ](../database/05_stored_procedures.sql#L49) · [Sinh mã](../frontend/src/utils/format.js#L61) · [E2E](../backend/tests/e2e_flow.test.js#L683) |
| P2 · Chuyến cũ chưa xong có thể bị ẩn | API lấy 300 lượt mới nhất theo mặc định. UI shipper chia tab sau khi tải. Một lượt đang chờ có thể bị đẩy khỏi tập kết quả bởi các lượt hoàn thành mới hơn, khiến màn hình báo hoàn thành hết. | Lọc nhóm trạng thái trên server trước khi phân trang, lấy số việc tồn độc lập và cho tải tiếp lịch sử. Test một chuyến cũ chưa xong bên cạnh hơn 300 lượt mới. [API](../backend/src/controllers/delivery.controller.js#L18) · [UI](../frontend/src/pages/shipper/ShipperDashboardPage.jsx#L41) |
| P2 · Rời trang lập đơn | Có cảnh báo khi đóng/tải lại tab và khi bấm nút danh sách trong trang. Các liên kết điều hướng chung của ứng dụng chưa đi qua cùng cơ chế. Điều kiện bản nháp cũng bỏ qua trường hợp chỉ nhập địa chỉ hoặc chỉnh thông tin giao nhận. | Dùng cùng một điều kiện có thay đổi và cơ chế chặn điều hướng cho menu, Back và tải lại. Nghiệm thu với bản nháp chỉ có địa chỉ và bản nháp có dịch vụ. [Điều kiện](../frontend/src/pages/pos/PosCreateOrderPage.jsx#L95) · [Nút danh sách](../frontend/src/pages/pos/PosCreateOrderPage.jsx#L448) |
| P2 · Thông tin đăng nhập demo | Màn login hiển thị tên đăng nhập và mật khẩu mẫu, kể cả Chủ tiệm. Bộ seed mới tạo được tài khoản hoạt động với thông tin này. | Chỉ hiện lựa chọn đăng nhập nhanh trong môi trường demo. Kiểm tra cấu hình và tài khoản trước khi triển khai dữ liệu vận hành. [Màn đăng nhập](../frontend/src/pages/LoginPage.jsx) |

## Đánh giá trực tiếp giao diện

Đã chạy frontend Vite của commit mới, API Express và SQL Server với dữ liệu mẫu TP. Huế trên môi trường riêng. Edge headless tải các route thật. Phiên DevTools đo kích thước qua DOM, theo dõi phản hồi mạng và exception JavaScript, đồng thời chụp ảnh viewport. Phiên có xác thực không ghi nhận HTTP từ 400 trở lên hoặc exception JavaScript trong các lần tải đã lấy mẫu. Số đo dưới đây là pixel CSS, chiều cao viewport 850 px.

### Quầy trên điện thoại · 375 px

Nút lập đơn nổi bật, cảnh báo chờ cân và chờ lấy có chữ lẫn số lượng. Trang không tràn ngang. Tuy nhiên, phần đầu lặp lại số đơn chờ ở thẻ tóm tắt và bộ lọc. Trong ảnh, thẻ đơn đầu tiên bắt đầu gần y=770, nhân viên phải cuộn để xem trọn đơn. Các nút lọc cao khoảng 34 px, hai nút cảnh báo cao 36 px. Trường tìm trên thanh đầu bị cắt chữ gợi ý. **Ưu tiên** giữ một hàng tóm tắt, đưa các trạng thái ít dùng vào bộ lọc mở rộng và dành thêm chiều rộng cho tra cứu SĐT. Kiểm tra lại bằng số thao tác từ lúc mở trang tới lúc tìm và mở đúng đơn.

![Quầy ở chiều rộng 375 px](review-72fdace/nvquay01-375.jpg)

### Lập đơn trên máy quầy · 1280 px

Bố cục hai cột cho phép nhìn đồng thời dịch vụ, giá sàn và thông tin khách. Thẻ dịch vụ cao 82 px, đơn giá và mức tối thiểu dễ phân biệt. Ba nút nhóm dịch vụ chỉ cao 28 px. Ngày hẹn trong trường native hiển thị theo locale của Edge là “12/08/2026 12:08 AM”, trong khi dòng tiếng Việt ngay dưới ghi “08/12/2026 00:08”. Hai cách viết có thể khiến nhân viên đọc nhầm ngày và tháng. Nên cấu hình locale máy quầy hoặc dùng cách nhập nhất quán với phần xem lại. Tiêu đề bảng giá gắn cố định ngày 10/07/2025 cũng dễ gây nhầm sau khi chủ đã cập nhật giá. Nên lấy ngày hiệu lực từ dữ liệu hoặc bỏ ngày cố định khỏi tiêu đề.

![Màn lập đơn ở chiều rộng 1280 px](review-72fdace/nvquay01-1280.jpg)

### Shipper trên điện thoại · 375 px

Ba tab và nút tải lại đầu trang đạt chiều cao 44 px, chữ dễ đọc, không tràn ngang. Trạng thái rỗng có biểu tượng và lời hướng dẫn. Hai nút tải lại cùng xuất hiện trên một màn hình ngắn. Câu “Đã hoàn thành hết chuyến cần xử lý hôm nay!” khẳng định nhiều hơn dữ liệu trả về khi danh sách bị giới hạn hoặc chưa có chuyến được phân công. Nên dùng “Hiện chưa có chuyến cần xử lý”, giữ một nút tải lại và hiển thị lần cập nhật gần nhất. Trong phiên chụp, tài khoản chưa có chuyến cần xử lý. Luồng COD có dữ liệu được kiểm tra ở tầng E2E.

![Lịch shipper ở chiều rộng 375 px](review-72fdace/shipper01-375.jpg)

### Chủ tiệm trên máy tính · 1280 px

Bốn KPI nằm cùng hàng, có đơn vị, nhãn cảnh báo và đường dẫn chi tiết. Biểu đồ doanh thu cho biết đồng tiền và kỳ xem, phần chi phí phân biệt khoản ước tính. Bố cục tận dụng tốt chiều rộng. Nút Ngày/Tuần/Tháng chỉ cao 24 px, nút Làm mới cao 34 px. Chữ chú thích biểu đồ nhỏ và chú giải quy ước hạch toán nằm sát đáy viewport. Nên tăng vùng bấm của bộ chọn kỳ, rút gọn quy ước quan trọng cạnh tiêu đề và giữ diễn giải đầy đủ ở phần chi tiết.

![Dashboard chủ tiệm ở chiều rộng 1280 px](review-72fdace/chutiem-1280.jpg)

## Đối chiếu toàn bộ phát hiện kỳ trước

| Mục | Kết quả ở commit mới và bằng chứng |
| --- | --- |
| R01 · Giá sàn | SQL tạo phiên bản dịch vụ khi đổi sàn đã có đơn tham chiếu. E2E 4.1 xác nhận tổng tiền đơn lịch sử giữ nguyên. |
| R02 · Tạo đơn | Đơn và hai lượt được xử lý trong một transaction. E2E 4.2 đạt cho rollback và gửi lại cùng nội dung. Còn trường hợp cùng mã khác nội dung nêu trên. |
| R03 · Giao nhận | Đơn trả trước chuyển sang đã trả khi giao thành công. E2E 2.3 và 2.5 đạt cho trả trước và COD. Unique index giới hạn một lượt mỗi loại ở bản cài mới. |
| R04 · Đồng thời | Có ma trận trạng thái và khóa dòng đơn. E2E 4.3 xác nhận hủy và thu tiền song song chỉ có một bên thành công. |
| R05 · JWT | Bắt buộc secret cấu hình và kiểm tra nhân viên hiện hành. E2E 4.4 xác nhận khóa tài khoản có hiệu lực với token đã cấp. Còn đường nâng cấp tài khoản cũ. |
| R06 · Phân quyền | E2E 2.4 xác nhận shipper bị chặn ở quản trị, dịch vụ và lượt chưa phân công. Script SQL siết quyền cập nhật trực tiếp. Kiểm thử API chưa thay cho kiểm thử bằng principal SQL riêng của từng role. |
| R07 · Chi tiết | Procedure kiểm tra toàn bộ dòng và đơn vị. E2E 4.2 đã qua kiểm tra đầu vào và giao dịch. Ràng buộc mới cần được áp dụng cho CSDL cũ. |
| R08 · Lỗi tải | Ca, kho và lập đơn có trạng thái lỗi theo phần và thao tác tải lại. Chưa mô phỏng mất riêng từng API trên trình duyệt. |
| R09 · Kho và sự cố | Trigger bảo vệ chi tiết phiếu sau duyệt, khóa khi xuất tồn và kiểm tra trần bồi thường tích lũy. E2E 4.5 xác nhận xuất vật tư đồng thời. |
| R10 · Kỳ tài chính | Dashboard đã hiển thị quy ước ghi nhận theo ngày thanh toán, ngày lập phiếu và ngày ghi hồ sơ. Kiểm tra ảnh dashboard cho thấy chú thích xuất hiện dưới biểu đồ. |
| R11 · Giờ Huế | UI dùng Asia/Ho_Chi_Minh và E2E 4.6 đạt phần tuần tự hóa +07:00. Locale của trường ngày native còn phụ thuộc trình duyệt. |
| R12 · API | Có mã lỗi ổn định hơn, kiểm tra boolean và ngày, giới hạn danh sách, gzip bất đồng bộ và CORS. E2E 4.2, 4.6 đạt. Giới hạn danh sách shipper còn ảnh hưởng luồng nghiệp vụ. |
| R13 · POS | Phản hồi ghi đơn tách khỏi tải phiếu in, có bảo vệ một số đường rời trang. Còn nhánh điều hướng chung và bản nháp chưa có dịch vụ. |
| R14 · Giao diện | Nút chính shipper đã đạt 44 px trong viewport thử. Còn mật độ bộ lọc POS và vùng chạm nhỏ trên dashboard. |
| R15 · Môi trường | Đã tạo thành công CSDL tên riêng từ script 01–07 và chạy E2E trên CSDL đó. Chế độ cập nhật tại chỗ cần bao gồm migration ràng buộc và dữ liệu tương thích. |

[Stored procedures](../database/05_stored_procedures.sql) · [Triggers](../database/04_triggers.sql) · [Quyền SQL](../database/06_security_roles.sql) · [Bộ E2E đã chạy](../backend/tests/e2e_flow.test.js) · [Chi tiết review UI kỳ trước](UI_UX_REVIEW.md)

## Phạm vi kiểm chứng

CSDL demo dùng cho review là `EVO_Review_de2df14e21`. Bộ E2E có ghi dữ liệu vào CSDL này. Kết quả 25/25 áp dụng cho luồng SQL–API với seed mới. Ảnh và phép đo UI lấy trước khi chạy E2E. Đánh giá responsive sử dụng viewport Edge trên Windows. Chưa kiểm tra máy in nhiệt K80, thiết bị cảm ứng vật lý, trình đọc màn hình hoặc toàn bộ biểu mẫu bằng bàn phím.
</details>
