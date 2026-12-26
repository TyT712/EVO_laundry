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


