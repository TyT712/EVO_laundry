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
