# Đặc Tả Hệ Thống & Cơ Sở Dữ Liệu EVO Laundry (26 Bảng — Chuẩn BCNF)

> **Hệ thống:** Quản lý vận hành cửa hàng giặt sấy **EVO Laundry** tại **Thành phố Huế**.  
> **Quy mô cơ sở dữ liệu:** **26 bảng vật lý · 216 cột · 37 khóa ngoại · 100% chuẩn BCNF**.  
> **Kiến trúc kỹ thuật:** T-SQL-First trên Microsoft SQL Server (`.\SQLEXPRESS`), Backend `Node.js + Express + mssql` (không dùng ORM), Frontend `React 19 + Vite + TailwindCSS v4`.

---

## Mục Lục

1. [Tổng Quan Hệ Thống & Nhóm Người Dùng](#1-tổng-quan-hệ-thống--nhóm-người-dùng)
2. [Mô Tả Chi Tiết 10 Phân Hệ Chức Năng & Ma Trận Phân Quyền](#2-mô-tả-chi-tiết-10-phân-hệ-chức-năng--ma-trận-phân-quyền)
3. [Lược Đồ Quan Hệ (ERD) — Toàn Bộ 26 Bảng](#3-lược-đồ-quan-hệ-erd--toàn-bộ-26-bảng)
4. [Mô Tả Chi Tiết Từng Bảng & Từng Thuộc Tính (26/26 Bảng)](#4-mô-tả-chi-tiết-từng-bảng--từng-thuộc-tính-2626-bảng)
5. [Thiết Kế Chuẩn Hóa BCNF & Hệ Thống Views Dẫn Xuất](#5-thiết-kế-chuẩn-hóa-bcnf--hệ-thống-views-dẫn-xuất)

---

## 1. Tổng Quan Hệ Thống & Nhóm Người Dùng

**EVO Laundry** là hệ thống quản lý vận hành toàn diện cho tiệm giặt sấy phục vụ đồng thời **khách hàng cá nhân (B2C)** và **đối tác doanh nghiệp (B2B: khách sạn, homestay, spa, nhà hàng)** tại TP. Huế. Toàn bộ ràng buộc toàn vẹn dữ liệu, công thức tính tiền, kiểm soát đồng thời (`UPDLOCK, HOLDLOCK`), truy vết kiểm toán (`SESSION_CONTEXT`) và phân quyền đọc/ghi được thực thi trực tiếp ở tầng **SQL Server**.

### Bốn nhóm người dùng của hệ thống

1. **Chủ tiệm (`NHANVIEN.VaiTro = N'Chủ tiệm'`):** Quản trị toàn bộ hệ thống — cấu hình danh mục & bảng giá dịch vụ, quản lý nhân sự & mức lương, duyệt phiếu nhập kho, xử lý sự cố bồi thường, xử lý thanh lý đồ tồn quá 1 năm, quản lý mã khuyến mãi, ký kết hợp đồng & chốt bảng kê công nợ B2B, đối soát ca, ghi nhận chi phí vận hành/chi trả lương và theo dõi báo cáo P&L cùng nhật ký thao tác.
2. **Nhân viên tại quầy (`N'Nhân viên tại quầy'`):** Vận hành POS trực tiếp — mở và chốt ca két tiền mặt, tiếp nhận đơn giặt, cân khối lượng sau giặt, áp mã giảm giá & đổi điểm theo yêu cầu khách, thu tiền mặt/chuyển khoản, tạo & quy tiền COD giao nhận, lập phiếu nhập kho (chờ duyệt) & xuất vật tư, xác nhận đặt lịch online, ghi nhận liên hệ & gia hạn lưu kho, lập đơn B2B & thu tiền bảng kê B2B, xem phiếu lương của chính mình.
3. **Nhân viên giao hàng — Shipper (`N'Nhân viên giao hàng'`):** Xem lịch giao nhận được phân công (họ tên, SĐT, địa chỉ, tiền thu hộ COD), cập nhật trạng thái lấy/giao đồ, chấm công vào/ra 3 ca và xem phiếu lương của chính mình.
4. **Khách hàng (Cổng Khách hàng công khai `/portal`):** Quét mã QR trên phiếu dán giỏ (`MaTraCuu`) hoặc xác thực SĐT để theo dõi tiến độ đơn hàng theo thời gian thực, đặt lịch lấy đồ tận nhà online, gửi yêu cầu gia hạn lưu kho và gửi đánh giá 1–5 sao sau khi hoàn tất đơn.

---

## 2. Mô Tả Chi Tiết 10 Phân Hệ Chức Năng & Ma Trận Phân Quyền

### 2.1. Đặc tả chi tiết 10 phân hệ chức năng

#### Phân hệ 1: Quản lý Danh mục Nhóm dịch vụ & Bảng giá (`NHOMDICHVU`, `DICHVU`)
- Tổ chức dịch vụ theo nhóm kèm đơn vị tính chuẩn: `Áo quần` (`Kg`), `Chăn ga` (`Kg`), và `Là hơi` (`Chiếc`). Khi mở rộng nhóm dịch vụ mới, chỉ cần thêm dòng vào `NHOMDICHVU`.
- Mỗi dịch vụ quy định `DonGiaNiemYet`, `MucGiaToiThieu` (giá sàn tối thiểu cho nhóm `Kg`, VD: 15.000đ/kg với sàn 30.000đ/lượt), ngày hiệu lực và trạng thái kinh doanh (`Đang áp dụng` / `Ngừng áp dụng`).
- Chỉ **Chủ tiệm** được chỉnh sửa bảng giá hoặc ngừng dịch vụ. Mọi thay đổi giá chỉ áp dụng cho đơn lập mới, không làm thay đổi giá trị các đơn lịch sử nhờ snapshot giá trên `CHITIETDONGIAT`.

#### Phân hệ 2: Tiếp nhận đơn, Cân sau giặt, Tích/Đổi điểm, Mã giảm giá & Thanh toán POS (`KHACHHANG`, `DONGIATSAY`, `CHITIETDONGIAT`, `KHUYENMAI`)
- **Định danh khách hàng:** Tra cứu nhanh tại quầy bằng `SoDienThoai`; khách vãng lai không cung cấp SĐT vẫn được tạo hồ sơ (`SoDienThoai = NULL`) với mã `MaKhachHang` riêng.
- **Chống tạo đơn trùng:** Hỗ trợ khóa `MaIdempotency` duy nhất trên `DONGIATSAY` để chặn lặp đơn khi mạng chập chờn hoặc bấm đúp.
- **Cân khối lượng sau giặt & Giá sàn tối thiểu:**
  - Dịch vụ nhóm `Là hơi` (`Chiếc`): ghi nhận `SoLuong >= 1` ngay khi nhận đồ.
  - Dịch vụ nhóm `Áo quần`, `Chăn ga` (`Kg`): lúc tiếp nhận cho phép lưu `SoLuong = 0` (chờ cân sau khi giặt sấy xong). Chỉ được chuyển trạng thái sang `Chờ trả hàng`, `Đã trả hàng` hoặc `Đã thanh toán` khi toàn bộ dòng dịch vụ của đơn có `SoLuong > 0`.
  - Công thức tính thành tiền 1 dòng chi tiết:
    - Nếu `SoLuong = 0` → `0đ`.
    - Nếu `DonViTinh = N'Kg'` và `SoLuong > 0` → `MAX(ROUND(SoLuong × DonGiaApDung, 0), MucGiaToiThieuApDung)`.
    - Nếu `DonViTinh = N'Chiếc'` → `ROUND(SoLuong × DonGiaApDung, 0)`.
- **Hệ thống Mã giảm giá (`KHUYENMAI`):**
  - Mỗi đơn B2C được áp dụng **tối đa 1 mã giảm giá** (`DONGIATSAY.MaKhuyenMai` và `SoTienGiam`). Đơn B2B áp dụng tỷ lệ chiết khấu hợp đồng nên không sử dụng mã giảm giá lẻ.
  - Hỗ trợ giảm theo `Phần trăm` (tính trên `TongTienDichVu`, có trần `GiamToiDa`) hoặc `Số tiền cố định` (trừ thẳng VNĐ).
  - Khi áp mã (`UPDLOCK, HOLDLOCK`), hệ thống kiểm tra đủ 5 điều kiện: (1) đơn chưa thanh toán, chưa hủy/trả và chưa áp mã nào, (2) mã `Đang áp dụng` trong khoảng `[NgayBatDau, NgayKetThuc]`, (3) `DaSuDung < GioiHanLuot`, (4) giờ tạo đơn thuộc khung giờ thấp điểm `[GioBatDauApDung, GioKetThucApDung]` (nếu có cấu hình), (5) `TongTienDichVu >= DonToiThieu`.
- **Chế độ Tích điểm & Đổi điểm theo yêu cầu (Chỉ áp dụng cho khách cá nhân có SĐT):**
  - **Phân biệt khách thường & khách vãng lai tự động:** Mọi khách hàng (kể cả vãng lai) đều bắt buộc cung cấp `HoTen`. Hệ thống không cần đánh dấu cờ khách vãng lai: nếu khách cung cấp `SoDienThoai` thì tự hiểu là khách hàng bình thường (được tái sử dụng hồ sơ theo SĐT, tích điểm và đổi điểm); nếu không cung cấp (`SoDienThoai IS NULL`) thì hệ thống tự tạo hồ sơ riêng cho khách vãng lai và **không tích điểm, không đổi điểm** (khóa cứng bằng `CHECK (SoDienThoai IS NOT NULL OR DiemTichLuy = 0)`).
  - **Tích điểm:** Sau khi thanh toán đơn B2C của khách có SĐT, hệ thống tự động cộng `FLOOR(TongTienThanhToan / 1.000)` điểm (**`1.000đ = 1 điểm`**) vào `KHACHHANG.DiemTichLuy`.
  - **Đổi điểm:** Hệ thống không tự động trừ điểm. Khi khách hàng có SĐT chủ động yêu cầu đổi điểm, nhân viên nhập số điểm sử dụng là **bội số của `100`** (quy đổi **`100 điểm = 1.000đ`**, tức `10đ/điểm`, không vượt quá `DiemTichLuy` hiện có và không vượt quá số tiền phải thu còn lại). Hệ thống khóa dòng `KHACHHANG` (`UPDLOCK, HOLDLOCK`), trừ `DiemTichLuy` và lưu số điểm đã dùng vào `DONGIATSAY.DiemSuDung`.
- **Tổng tiền phải thu đơn B2C:**
  $$\text{Tổng phải thu} = \max\Big(0,\ \text{Tổng tiền dịch vụ} + \text{Tổng phí giao nhận} - \text{SoTienGiam} - \text{DiemSuDung} \times 10\Big)$$
- **Thanh toán & In phiếu:** Khách lẻ B2C không được ghi nợ, thanh toán bằng `Tiền mặt` hoặc `Chuyển khoản` gắn với `MaCaLamViec` đang mở. In phiếu dán giỏ K80 có mã QR dẫn tới `/portal/track/:maTraCuu`.

#### Phân hệ 3: Quản lý Ca làm việc, Chấm công 3 ca & Đối soát két (`CA`, `NHANVIEN`, `CALAMVIEC`)
- Cửa hàng hoạt động theo 3 khung ca cố định trong bảng `CA`: **Ca Sáng** (`07:00–12:00`), **Ca Chiều** (`12:00–17:00`), **Ca Tối** (`17:00–22:00`).
- Bảng `CALAMVIEC` ghi nhận đồng thời lịch trực/chấm công của từng nhân viên theo khóa duy nhất `(MaNhanVien, MaCa, NgayLamViec)` và hoạt động thu/bàn giao két tiền mặt:
  - **Nhân viên quầy:** Mở ca két với `TrangThaiChotCa = N'Đang mở'` (ghi đồng thời `GioVao`). Tại một thời điểm toàn tiệm chỉ cho phép tối đa 1 ca két ở trạng thái `Đang mở`. Khi chốt ca, hệ thống tính `SoTienTheoSo` từ toàn bộ nguồn thu **tiền mặt** trong ca (đơn B2C, phí lưu kho, bán thanh lý, thu bảng kê B2B), nhân viên nhập `SoTienThucNhan`, ghi `GioRa`, `ThoiGianBanGiao` và chuyển `Đã chốt ca` (Chủ tiệm kiểm tra chuyển `Đã đối soát`).
  - **Shipper:** Chấm công vào/ra ca trên `CALAMVIEC` với `TrangThaiChotCa = N'Không giữ két'`, `SoTienTheoSo = 0`, hoạt động độc lập và không khóa ca két của quầy.
- `SoPhutDiTre` được tính qua `vw_ChamCongCa` dựa trên chênh lệch giữa `GioVao` và `CA.GioBatDau` để theo dõi giờ giấc (hiển thị cảnh báo, không tự trừ tiền).

#### Phân hệ 4: Giao nhận tận nơi & Thu hộ COD (`YEUCAUGIAONHAN`)
- Quản lý riêng 2 loại lượt `Lấy đồ tận nơi` và `Giao trả tận nơi` với phí mặc định **20.000đ/lượt**, tách biệt hoàn toàn khỏi tiền dịch vụ giặt sấy.
- Khi đơn đã ở trạng thái `Đã thanh toán` trước lúc giao trả, hệ thống tự động đặt `SoTienThuHo = 0` cho các lượt giao chưa hoàn thành để ngăn thu tiền 2 lần.
- Shipper cập nhật trạng thái từng lượt (`Chờ điều phối` → `Đã nhận lượt` → `Đang thực hiện` → `Giao thành công` / `Giao thất bại` / `Đã hủy`). Tiền mặt COD Shipper thu hộ được nhân viên quầy xác nhận quy vào ca két đang mở.

#### Phân hệ 5: Quản lý Sự cố & Bồi thường (`SUCOBOITHUONG`)
- Ghi nhận sự cố phát sinh trong quá trình giặt sấy (rách, lem màu, mất đồ, hư hại do là hơi...) gắn với `MaDonGiat`.
- Áp ràng buộc cứng tại T-SQL: **tổng mức tiền bồi thường tích lũy của một đơn không được vượt quá 10 lần tổng tiền dịch vụ của đơn đó** (`SUM(MucTienBoiThuong) <= 10 × TongTienDichVu`).
- Nhân viên quầy lập hồ sơ (`Chờ duyệt`); chỉ **Chủ tiệm** duyệt/từ chối mức bồi thường. Các khoản đã duyệt tự động trừ vào lợi nhuận trong `vw_BaoCaoPnLThang`.

#### Phân hệ 6: Quản lý Kho vật tư tiêu hao & Nhà cung cấp (`VATTU`, `NHACUNGCAP`, `PHIEUNHAPVATTU`, `CHITIETPHIEUNHAP`, `SUDUNGVATTU`)
- Quản lý tồn kho thực tế và cảnh báo tồn tối thiểu (`SoLuongTon <= MucTonToiThieu` qua `vw_CanhBaoTonKhoVatTu`) đối với nước giặt, nước xả, giấy in K80, túi bọc, móc treo...
- **Nhập kho 2 bước:** Nhân viên quầy lập phiếu nhập (`Chờ duyệt`) kèm chi tiết số lượng và đơn giá nhập; chỉ khi **Chủ tiệm duyệt (`Đã duyệt`)** hệ thống mới cộng số lượng vào `VATTU.SoLuongTon` và tính vào chi phí nhập kho trong P&L.
- **Xuất dùng vật tư:** Ghi nhận vào `SUDUNGVATTU` và trừ tồn kho ngay lập tức; khóa cứng chống xuất âm tồn kho.

#### Phân hệ 7: Cổng Khách hàng công khai — Customer Portal (`DATLICHONLINE`, `DANHGIADICHVU`)
- **Tra cứu đơn hàng bảo mật:** Khách quét QR (`MaTraCuu` ngẫu nhiên) hoặc xác thực SĐT để xem trạng thái xử lý, khối lượng cân thực tế, tổng tiền, giảm giá và điểm tích lũy hiện có — không để lộ thông tin cá nhân từ mã đơn tuần tự.
- **Đặt lịch lấy đồ tận nhà (`DATLICHONLINE`):** Khách nhập địa chỉ tại TP. Huế, khung giờ hẹn lấy và nhóm dịch vụ dự kiến. Nhân viên quầy xác nhận (`Đã xác nhận`) → hệ thống tự tạo đơn mới vào `DONGIATSAY` (gắn `MaDonGiat`) và tạo lượt lấy đồ vào `YEUCAUGIAONHAN`.
- **Đánh giá dịch vụ (`DANHGIADICHVU`):** Sau khi hoàn tất đơn, khách hàng có thể đánh giá 1 lần (`1–5` sao, thẻ nhận xét nhanh và góp ý chi tiết).

#### Phân hệ 8: Quản lý Đồ tồn quá hạn 3 lớp, Gia hạn lưu kho & Thanh lý (`GIAHANLUUKHO`, `THANHLYDOTON`, `NHATKYTHAOTAC`)
- **Lớp 1 — Cảnh báo 6 mốc thời gian (`vw_CanhBaoDoTonQuaHan`):** Theo dõi tự động các đơn chưa trả (`ThoiDiemTraDo IS NULL`, chưa hủy) ở các mốc `10 ngày`, `1 tháng`, `3 tháng`, `5 tháng`, `6 tháng` và `>1 năm (365 ngày)`.
- **Lớp 2 — Gia hạn & Phí lưu kho (`GIAHANLUUKHO`):** Miễn phí 30 ngày đầu; sau 30 ngày áp phí lưu kho lũy tiến (`5.000đ/tuần`). Khách có thể gia hạn tại quầy hoặc qua Portal; số tuần tính phí đọc qua `vw_GiaHanLuuKho`.
- **Lớp 3 — Thanh lý đồ tồn (`THANHLYDOTON`):**
  - Điều kiện pháp lý bắt buộc: đơn đã lưu tiệm **> 365 ngày**, hết hạn mọi lần gia hạn, **và** có tối thiểu **3 bản ghi liên hệ ở 3 ngày khác nhau** trong `NHATKYTHAOTAC` (`HanhDong = N'LIEN_HE_QUA_HAN'`, `DoiTuongTacDong = MaDonGiat`) hoặc khách xác nhận bỏ đồ.
  - **Chủ tiệm trực tiếp lập & chốt xử lý trong 1 bước** với hình thức `Bán thanh lý`, `Từ thiện` hoặc `Tiêu hủy` cùng 1 mức tiền duy nhất `GiaThanhLy` (`> 0` nếu bán thanh lý; `= 0` nếu từ thiện/tiêu hủy). Tiền thu bán thanh lý cộng trực tiếp vào két ca (nếu thu tiền mặt) và doanh thu P&L.

#### Phân hệ 9: Khách hàng Doanh nghiệp B2B — Hợp đồng, Hạn mức & Công nợ (`HOPDONGB2B`, `DONGIATB2B`, `BANGKECONGNOB2B`, `CHITIETBANGKEB2B`)
- Phục vụ đối tác Khách sạn, Homestay, Spa, Nhà hàng tại TP. Huế (`KHACHHANG.LoaiKhachHang = N'Doanh nghiệp B2B'`).
- Hợp đồng (`HOPDONGB2B`) quy định `TyLeChietKhau` (`0%–50%`), chu kỳ đối soát (`Hàng tuần` / `Hàng tháng`), ngày chốt sổ và `HanMucCongNo`.
- Khi lập đơn B2B (`DONGIATB2B`):
  - Đơn giá áp dụng đóng băng vào `CHITIETDONGIAT.DonGiaApDung = ROUND(DonGiaNiemYet × (100 − TyLeChietKhau) / 100, 0)`, giữ nguyên `MucGiaToiThieuApDung`.
  - Cho phép thanh toán theo chế độ `Ghi nợ B2B` trong phạm vi `HanMucCongNo` (Chủ tiệm có quyền duyệt vượt hạn mức).
- **Chốt bảng kê định kỳ & Tất toán (`BANGKECONGNOB2B` + `CHITIETBANGKEB2B`):** Cuối kỳ, Chủ tiệm gom toàn bộ đơn B2B hoàn tất chưa lên bảng kê vào `BANGKECONGNOB2B` (đóng băng `SoDonTrongKy`, `TongTienDichVu`, `TongPhiGiaoNhan`), liên kết từng đơn qua `CHITIETBANGKEB2B` và xuất bảng kê đối soát A4. Đối tác thanh toán dứt điểm 1 lần (Tiền mặt gắn `MaCaLamViec` hoặc Chuyển khoản).

#### Phân hệ 10: Tài chính P&L, Chi phí vận hành, Tính lương động & Kiểm toán (`CHIPHIVANHANH`, `vw_BangLuongThang`, `vw_BaoCaoPnLThang`, `NHATKYTHAOTAC`)
- **Chi phí vận hành (`CHIPHIVANHANH`):** Chủ tiệm ghi nhận các khoản chi ngoài kho theo nhóm: `Mặt bằng`, `Điện`, `Nước`, `Bảo trì máy`, `Marketing`, `Lương nhân viên`, `Khác`.
- **Tính lương động 4 thành phần (`vw_BangLuongThang`):**
  $$\text{Tổng thực lĩnh} = \max\Big(0,\ \text{Lương cơ bản} + \text{Lương theo ca} + \text{Tiền hoa hồng} - \text{Khấu trừ thiếu két}\Big)$$

  | Thành phần | Nhân viên tại quầy | Shipper (Giao hàng) | Nguồn dữ liệu tính động |
  | :--- | :--- | :--- | :--- |
  | **Lương cơ bản** | `1.500.000đ` / tháng | `1.000.000đ` / tháng | `NHANVIEN.LuongCoBan` |
  | **Lương theo ca** | `SoCaLam × 150.000đ` (ca đã chốt/đối soát, trừ vắng/nghỉ) | `SoCaLam × 100.000đ` (ca `Không giữ két` đã ra ca) | `CALAMVIEC × NHANVIEN.DonGiaMoiCa` |
  | **Tiền hoa hồng** | `1%` tổng `TongTienDichVu` các đơn đã thanh toán do NV lập (không tính phí ship & đơn hủy) | `8.000đ` × số lượt `YEUCAUGIAONHAN` đạt `Giao thành công` trong tháng | Quầy: `DONGIATSAY` + `CHITIETDONGIAT`; Shipper: `YEUCAUGIAONHAN` |
  | **Khấu trừ thiếu két** | Tổng $\sum(\text{SoTienTheoSo} - \text{SoTienThucNhan})$ ở các ca bị thiếu két (dư két không cộng thêm) | `0đ` (không giữ két; tiền COD quy về ca quầy) | `CALAMVIEC` |

  - *Chi trả lương tháng & Thưởng/Phạt đột xuất:* Chủ tiệm không nằm trong bảng lương nhân sự (hệ số = `0`). Cuối tháng, Chủ tiệm chốt và chi trả lương qua thủ tục `sp_ChiTraLuongThang` (tự động đọc `vw_BangLuongThang`, cho phép cộng/trừ thưởng nóng hoặc phạt đột xuất kèm diễn giải tại `GhiChu` và ghi 1 phiếu chi vào `CHIPHIVANHANH` với `NhomChiPhi = N'Lương nhân viên'`, `SoChungTu = 'LUONG-YYYYMM-MaNV'` chống chi trùng 2 lần/tháng).
- **Báo cáo Lãi/Lỗ tháng (`vw_BaoCaoPnLThang`):**
  - **Doanh thu thực thu** = Doanh thu đơn B2C đã thanh toán + Bảng kê B2B đã thanh toán + Phí lưu kho đã thu + Doanh thu bán thanh lý (`THANHLYDOTON.GiaThanhLy`).
  - **Tổng chi phí** = Phiếu nhập vật tư đã duyệt + Bồi thường sự cố đã duyệt + Chi phí vận hành khác + Chi phí lương (`NhomChiPhi = N'Lương nhân viên'`).
  - Tổng hợp tự động `Lãi gộp`, `Lãi ròng` và `Biên lợi nhuận (%)`.
- **Nhật ký kiểm toán (`NHATKYTHAOTAC`):** Ghi nhận tự động mọi thao tác quan trọng (đổi giá, hủy đơn, mở lại ca, duyệt nhập kho, xử lý sự cố, liên hệ nhắc khách quá hạn, thanh lý, chốt công nợ B2B, ghi chi phí/lương) gắn `MaNhanVien` qua `SESSION_CONTEXT`.

---

### 2.2. Ma trận phân quyền chức năng

| Phân hệ / Chức năng | Chủ tiệm | Nhân viên tại quầy | Shipper | Khách hàng (`/portal`) |
| :--- | :---: | :---: | :---: | :---: |
| Quản lý nhóm dịch vụ & bảng giá | Toàn quyền | Chỉ xem | Không | Xem bảng giá công khai |
| Tiếp nhận đơn, cân sau giặt, thu tiền, đổi điểm, áp voucher | Toàn quyền | Toàn quyền | Không | Tra cứu qua QR/OTP |
| Mở / chốt ca két tiền mặt & quy tiền COD | Đối soát / Mở lại | Mở & Chốt ca | Không | Không |
| Chấm công vào / ra 3 ca | Xem toàn bộ | Tự động khi mở/chốt ca | Tự chấm công (`Không giữ két`) | Không |
| Giao nhận tận nơi & COD | Toàn quyền | Tạo lượt & Quy COD | Xem lượt được giao & Cập nhật | Đặt lịch lấy đồ online |
| Sự cố bồi thường | Lập & Duyệt | Lập hồ sơ (Chờ duyệt) | Không | Không |
| Kho vật tư (Nhập / Xuất) | Toàn quyền & Duyệt nhập | Lập nhập (Chờ duyệt) & Xuất | Không | Không |
| Đồ tồn quá hạn, Gia hạn & Thanh lý | Toàn quyền & Xử lý thanh lý | Ghi liên hệ & Gia hạn | Không | Yêu cầu gia hạn lưu kho |
| Hợp đồng B2B, Chốt bảng kê & Thu công nợ | Ký HĐ, Chốt BK, Vượt hạn mức | Lập đơn B2B & Thu tiền BK | Không | Không |
| Chi phí vận hành, P&L, Cấu hình & Chi trả lương | Toàn quyền | Xem phiếu lương của mình | Xem phiếu lương của mình | Không |
| Nhật ký thao tác (`NHATKYTHAOTAC`) | Xem toàn bộ | Không | Không | Không |

---

## 3. Lược Đồ Quan Hệ (ERD) — Toàn Bộ 26 Bảng

> **Quy ước ký hiệu Mermaid `erDiagram`:**
> - Đầu bảng cha: `||` = bắt buộc (`FK NOT NULL`), `|o` = tùy chọn (`FK NULL`).
> - Đầu bảng con: `o{` = nhiều bản ghi (`0..n`), `o|` = tối đa 1 bản ghi (`0..1`, khi tập cột FK là `PK` hoặc `UNIQUE`).
> - Toàn bộ **37 khóa ngoại** được biểu diễn ở sơ đồ tổng thể và chi tiết theo 4 miền nghiệp vụ.

### 3.1. Sơ đồ tổng thể 26 bảng (Toàn hệ thống)

```mermaid
erDiagram
    NHOMDICHVU ||--o{ DICHVU : "NhomDichVu"
    KHACHHANG ||--o{ DONGIATSAY : "MaKhachHang"
    NHANVIEN ||--o{ DONGIATSAY : "MaNhanVien"
    CA ||--o{ CALAMVIEC : "MaCa"
    NHANVIEN ||--o{ CALAMVIEC : "MaNhanVien"
    CALAMVIEC |o--o{ DONGIATSAY : "MaCaLamViec"
    KHUYENMAI |o--o{ DONGIATSAY : "MaKhuyenMai"

    DONGIATSAY ||--o{ CHITIETDONGIAT : "MaDonGiat"
    DICHVU ||--o{ CHITIETDONGIAT : "MaDichVu"
    DONGIATSAY ||--o{ YEUCAUGIAONHAN : "MaDonGiat"
    NHANVIEN |o--o{ YEUCAUGIAONHAN : "MaNhanVien"
    DONGIATSAY ||--o{ SUCOBOITHUONG : "MaDonGiat"

    DONGIATSAY |o--o| DATLICHONLINE : "MaDonGiat"
    NHANVIEN |o--o{ DATLICHONLINE : "MaNhanVienXuLy"
    DONGIATSAY ||--o| DANHGIADICHVU : "MaDonGiat"

    DONGIATSAY ||--o{ GIAHANLUUKHO : "MaDonGiat"
    CALAMVIEC |o--o{ GIAHANLUUKHO : "MaCaLamViec"
    NHANVIEN |o--o{ GIAHANLUUKHO : "MaNhanVien"
    DONGIATSAY ||--o| THANHLYDOTON : "MaDonGiat"
    NHANVIEN ||--o{ THANHLYDOTON : "MaChuTiem"
    CALAMVIEC |o--o{ THANHLYDOTON : "MaCaLamViec"

    KHACHHANG ||--o{ HOPDONGB2B : "MaKhachHang"
    DONGIATSAY ||--o| DONGIATB2B : "MaDonGiat"
    HOPDONGB2B ||--o{ DONGIATB2B : "MaHopDong"
    DONGIATB2B ||--o| CHITIETBANGKEB2B : "MaDonGiat"
    BANGKECONGNOB2B ||--o{ CHITIETBANGKEB2B : "MaBangKe"
    HOPDONGB2B ||--o{ BANGKECONGNOB2B : "MaHopDong"
    NHANVIEN ||--o{ BANGKECONGNOB2B : "MaNhanVienChot_Thu"
    CALAMVIEC |o--o{ BANGKECONGNOB2B : "MaCaLamViec"

    NHACUNGCAP ||--o{ PHIEUNHAPVATTU : "MaNhaCungCap"
    PHIEUNHAPVATTU ||--o{ CHITIETPHIEUNHAP : "MaPhieuNhap"
    VATTU ||--o{ CHITIETPHIEUNHAP : "MaVatTu"
    VATTU ||--o{ SUDUNGVATTU : "MaVatTu"
    NHANVIEN ||--o{ SUDUNGVATTU : "MaNhanVien"

    NHANVIEN ||--o{ CHIPHIVANHANH : "MaNhanVienGhiNhan"
    NHANVIEN ||--o{ NHATKYTHAOTAC : "MaNhanVien"
```

### 3.2. Chi tiết Miền 1 — POS, Dịch vụ, Khuyến mãi, Ca/Chấm công, Giao nhận & Sự cố (11 bảng)

```mermaid
erDiagram
    NHOMDICHVU {
        nvarchar NhomDichVu PK
        nvarchar DonViTinh
    }
    DICHVU {
        varchar MaDichVu PK
        nvarchar NhomDichVu FK
        nvarchar TenDichVu
        decimal DonGiaNiemYet
        decimal MucGiaToiThieu
        date NgayHieuLuc
        nvarchar TrangThaiApDung
    }
    KHACHHANG {
        varchar MaKhachHang PK
        nvarchar HoTen
        varchar SoDienThoai UK
        nvarchar LoaiKhachHang
        int DiemTichLuy
    }
    CA {
        varchar MaCa PK
        nvarchar TenCa
        time GioBatDau
        time GioKetThuc
    }
    NHANVIEN {
        varchar MaNhanVien PK
        nvarchar HoTen
        varchar TenDangNhap UK
        nvarchar VaiTro
        decimal LuongCoBan
        decimal DonGiaMoiCa
        decimal TyLeHoaHongDon
        decimal HoaHongMoiLuotShip
    }
    CALAMVIEC {
        varchar MaCaLamViec PK
        date NgayLamViec UK
        varchar MaCa FK, UK
        varchar MaNhanVien FK, UK
        datetime2 GioVao
        datetime2 GioRa
        nvarchar TrangThaiCong
        decimal SoTienTheoSo
        decimal SoTienThucNhan
        nvarchar TrangThaiChotCa
    }
    KHUYENMAI {
        varchar MaKhuyenMai PK
        varchar MaCode UK
        nvarchar LoaiGiam
        decimal GiaTriGiam
        decimal GiamToiDa
        decimal DonToiThieu
        int GioiHanLuot
        int DaSuDung
    }
    DONGIATSAY {
        varchar MaDonGiat PK
        varchar MaKhachHang FK
        varchar MaNhanVien FK
        varchar MaCaLamViec FK
        varchar MaKhuyenMai FK
        varchar MaTraCuu UK
        varchar MaIdempotency UK
        nvarchar TrangThaiDon
        nvarchar TrangThaiThanhToan
        decimal SoTienGiam
        int DiemSuDung
    }
    CHITIETDONGIAT {
        varchar MaDonGiat PK, FK
        varchar MaDichVu PK, FK
        decimal SoLuong
        decimal DonGiaApDung
        decimal MucGiaToiThieuApDung
    }
    YEUCAUGIAONHAN {
        varchar MaYeuCauGiaoNhan PK
        varchar MaDonGiat FK
        varchar MaNhanVien FK
        nvarchar LoaiLuot
        decimal PhiGiaoNhan
        decimal SoTienThuHo
        nvarchar TrangThaiGiaoNhan
    }
    SUCOBOITHUONG {
        varchar MaSuCo PK
        varchar MaDonGiat FK
        nvarchar HangMucHuHong
        decimal MucTienBoiThuong
        nvarchar TrangThaiXuLy
    }

    NHOMDICHVU ||--o{ DICHVU : "NhomDichVu"
    CA ||--o{ CALAMVIEC : "MaCa"
    NHANVIEN ||--o{ CALAMVIEC : "MaNhanVien"
    KHACHHANG ||--o{ DONGIATSAY : "MaKhachHang"
    NHANVIEN ||--o{ DONGIATSAY : "MaNhanVien"
    CALAMVIEC |o--o{ DONGIATSAY : "MaCaLamViec"
    KHUYENMAI |o--o{ DONGIATSAY : "MaKhuyenMai"
    DONGIATSAY ||--o{ CHITIETDONGIAT : "MaDonGiat"
    DICHVU ||--o{ CHITIETDONGIAT : "MaDichVu"
    DONGIATSAY ||--o{ YEUCAUGIAONHAN : "MaDonGiat"
    NHANVIEN |o--o{ YEUCAUGIAONHAN : "MaNhanVien"
    DONGIATSAY ||--o{ SUCOBOITHUONG : "MaDonGiat"
```

### 3.3. Chi tiết Miền 2 — Cổng Khách hàng, Gia hạn lưu kho & Thanh lý đồ tồn (4 bảng + bảng nối)

```mermaid
erDiagram
    DONGIATSAY {
        varchar MaDonGiat PK
        varchar MaTraCuu UK
    }
    NHANVIEN {
        varchar MaNhanVien PK
        nvarchar VaiTro
    }
    CALAMVIEC {
        varchar MaCaLamViec PK
    }
    DATLICHONLINE {
        varchar MaDatLich PK
        nvarchar HoTenKhach
        varchar SoDienThoai
        nvarchar DiaChiLayDo
        datetime2 ThoiGianHenLay
        nvarchar TrangThaiDatLich
        varchar MaDonGiat FK, UK
        varchar MaNhanVienXuLy FK
    }
    DANHGIADICHVU {
        varchar MaDanhGia PK
        varchar MaDonGiat FK, UK
        tinyint SoSao
        nvarchar TheNhanXet
        nvarchar NhanXet
        datetime2 ThoiDiemDanhGia
    }
    GIAHANLUUKHO {
        varchar MaGiaHan PK
        varchar MaDonGiat FK
        date TuNgay
        date DenNgay
        decimal PhiLuuKho
        nvarchar TrangThaiThanhToan
        varchar MaCaLamViec FK
        varchar MaNhanVien FK
    }
    THANHLYDOTON {
        varchar MaThanhLy PK
        varchar MaDonGiat FK, UK
        nvarchar HinhThucXuLy
        nvarchar MoTaDoTon
        decimal GiaThanhLy
        nvarchar PhuongThucThanhToan
        varchar MaChuTiem FK
        varchar MaCaLamViec FK
        datetime2 ThoiDiemXuLy
    }

    DONGIATSAY |o--o| DATLICHONLINE : "MaDonGiat"
    NHANVIEN |o--o{ DATLICHONLINE : "MaNhanVienXuLy"
    DONGIATSAY ||--o| DANHGIADICHVU : "MaDonGiat"
    DONGIATSAY ||--o{ GIAHANLUUKHO : "MaDonGiat"
    CALAMVIEC |o--o{ GIAHANLUUKHO : "MaCaLamViec"
    NHANVIEN |o--o{ GIAHANLUUKHO : "MaNhanVien"
    DONGIATSAY ||--o| THANHLYDOTON : "MaDonGiat"
    NHANVIEN ||--o{ THANHLYDOTON : "MaChuTiem"
    CALAMVIEC |o--o{ THANHLYDOTON : "MaCaLamViec"
```

### 3.4. Chi tiết Miền 3 — Khách hàng Doanh nghiệp B2B & Công nợ định kỳ (4 bảng + bảng nối)

```mermaid
erDiagram
    KHACHHANG {
        varchar MaKhachHang PK
        nvarchar LoaiKhachHang
    }
    DONGIATSAY {
        varchar MaDonGiat PK
        nvarchar TrangThaiThanhToan
    }
    NHANVIEN {
        varchar MaNhanVien PK
    }
    CALAMVIEC {
        varchar MaCaLamViec PK
    }
    HOPDONGB2B {
        varchar MaHopDong PK
        varchar MaKhachHang FK
        varchar SoHopDong UK
        nvarchar TenDonVi
        decimal TyLeChietKhau
        nvarchar ChuKyDoiSoat
        decimal HanMucCongNo
        nvarchar TrangThaiHopDong
    }
    DONGIATB2B {
        varchar MaDonGiat PK, FK
        varchar MaHopDong FK
    }
    BANGKECONGNOB2B {
        varchar MaBangKe PK
        varchar MaHopDong FK
        date TuNgay
        date DenNgay
        int SoDonTrongKy
        decimal TongTienDichVu
        decimal TongPhiGiaoNhan
        nvarchar TrangThaiThanhToan
        varchar MaNhanVienChot FK
        varchar MaCaLamViec FK
        varchar MaNhanVienThu FK
    }
    CHITIETBANGKEB2B {
        varchar MaDonGiat PK, FK
        varchar MaBangKe FK
    }

    KHACHHANG ||--o{ HOPDONGB2B : "MaKhachHang"
    DONGIATSAY ||--o| DONGIATB2B : "MaDonGiat"
    HOPDONGB2B ||--o{ DONGIATB2B : "MaHopDong"
    DONGIATB2B ||--o| CHITIETBANGKEB2B : "MaDonGiat"
    BANGKECONGNOB2B ||--o{ CHITIETBANGKEB2B : "MaBangKe"
    HOPDONGB2B ||--o{ BANGKECONGNOB2B : "MaHopDong"
    NHANVIEN ||--o{ BANGKECONGNOB2B : "MaNhanVienChot"
    NHANVIEN |o--o{ BANGKECONGNOB2B : "MaNhanVienThu"
    CALAMVIEC |o--o{ BANGKECONGNOB2B : "MaCaLamViec"
```

### 3.5. Chi tiết Miền 4 — Kho vật tư, Tài chính P&L & Nhật ký kiểm toán (7 bảng + bảng nối)

```mermaid
erDiagram
    NHANVIEN {
        varchar MaNhanVien PK
    }
    NHACUNGCAP {
        varchar MaNhaCungCap PK
        nvarchar TenNhaCungCap
        varchar SoDienThoai
    }
    VATTU {
        varchar MaVatTu PK
        nvarchar TenVatTu
        nvarchar DonViTinh
        decimal SoLuongTon
        decimal MucTonToiThieu
    }
    PHIEUNHAPVATTU {
        varchar MaPhieuNhap PK
        varchar MaNhaCungCap FK
        datetime2 ThoiDiemNhap
        nvarchar TrangThaiDuyet
    }
    CHITIETPHIEUNHAP {
        varchar MaVatTu PK, FK
        varchar MaPhieuNhap PK, FK
        decimal SoLuongNhap
        decimal DonGiaNhap
    }
    SUDUNGVATTU {
        varchar MaLanSuDung PK
        varchar MaVatTu FK
        varchar MaNhanVien FK
        decimal SoLuongXuatDung
        datetime2 ThoiDiemCapNhat
    }
    CHIPHIVANHANH {
        varchar MaChiPhi PK
        nvarchar NhomChiPhi
        nvarchar TenKhoanChi
        decimal SoTien
        date NgayChi
        varchar SoChungTu
        varchar MaNhanVienGhiNhan FK
    }
    NHATKYTHAOTAC {
        bigint MaNhatKy PK
        datetime2 ThoiDiemThaoTac
        nvarchar HanhDong
        nvarchar DoiTuongTacDong
        varchar MaNhanVien FK
    }

    NHACUNGCAP ||--o{ PHIEUNHAPVATTU : "MaNhaCungCap"
    PHIEUNHAPVATTU ||--o{ CHITIETPHIEUNHAP : "MaPhieuNhap"
    VATTU ||--o{ CHITIETPHIEUNHAP : "MaVatTu"
    VATTU ||--o{ SUDUNGVATTU : "MaVatTu"
    NHANVIEN ||--o{ SUDUNGVATTU : "MaNhanVien"
    NHANVIEN ||--o{ CHIPHIVANHANH : "MaNhanVienGhiNhan"
    NHANVIEN ||--o{ NHATKYTHAOTAC : "MaNhanVien"
```

---

## 4. Mô Tả Chi Tiết Từng Bảng & Từng Thuộc Tính (26/26 Bảng)

### Nhóm A — Core POS, Dịch vụ, Nhân sự & Ca/Chấm công (`10 bảng · 87 cột`)

---

#### Bảng 1: `NHOMDICHVU` — Danh mục nhóm dịch vụ & đơn vị tính (`2 cột`)
- **Mục đích:** Quản lý danh mục nhóm dịch vụ và đơn vị tính tương ứng (`Áo quần → Kg`, `Chăn ga → Kg`, `Là hơi → Chiếc`), cho phép mở rộng nhóm dịch vụ mới bằng dữ liệu mà vẫn đảm bảo chuẩn 3NF/BCNF.
- **Ràng buộc chính:** `PK (NhomDichVu)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `NhomDichVu` | `NVARCHAR(30)` | `PK, NOT NULL` | Tên nhóm dịch vụ duy nhất (`N'Áo quần'`, `N'Chăn ga'`, `N'Là hơi'`). |
| 2 | `DonViTinh` | `NVARCHAR(20)` | `NOT NULL` | Đơn vị tính chuẩn của cả nhóm (`N'Kg'` cho phép cân sau giặt và áp giá sàn; `N'Chiếc'` ghi nhận số lượng ngay khi nhận đồ). |

---

#### Bảng 2: `DICHVU` — Bảng giá dịch vụ giặt sấy niêm yết (`7 cột`)
- **Mục đích:** Lưu danh mục toàn bộ dịch vụ giặt, sấy, là hơi cùng giá niêm yết và giá sàn hiện hành để POS tra cứu khi lập đơn. Đọc kèm `DonViTinh` qua `vw_DichVu`.
- **Ràng buộc chính:** `PK (MaDichVu)`; `FK (NhomDichVu) → NHOMDICHVU`; `CHECK (DonGiaNiemYet > 0 AND MucGiaToiThieu >= 0)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaDichVu` | `VARCHAR(20)` | `PK, NOT NULL` | Mã định danh dịch vụ (VD: `DV01`, `DV02`...). |
| 2 | `NhomDichVu` | `NVARCHAR(30)` | `FK, NOT NULL` | Tham chiếu `NHOMDICHVU.NhomDichVu` để phân nhóm dịch vụ và xác định đơn vị tính. |
| 3 | `TenDichVu` | `NVARCHAR(100)` | `NOT NULL` | Tên dịch vụ hiển thị trên POS, hóa đơn K80 và Cổng Khách hàng (VD: `Giặt sấy áo quần thường`). |
| 4 | `DonGiaNiemYet` | `DECIMAL(12,0)` | `NOT NULL` | Đơn giá niêm yết hiện hành (VNĐ / Kg hoặc VNĐ / Chiếc). |
| 5 | `MucGiaToiThieu` | `DECIMAL(12,0)` | `NOT NULL` | Giá sàn tối thiểu cho nhóm tính theo `Kg` (VD: `30.000đ`/lượt dù cân thực tế ít hơn 2 kg); bằng `0` cho nhóm `Chiếc`. |
| 6 | `NgayHieuLuc` | `DATE` | `NOT NULL` | Ngày bảng giá hiện tại của dịch vụ bắt đầu có hiệu lực. |
| 7 | `TrangThaiApDung` | `NVARCHAR(30)` | `NOT NULL` | Trạng thái kinh doanh (`N'Đang áp dụng'` \| `N'Ngừng áp dụng'`); dịch vụ ngừng áp dụng vẫn được bảo toàn cho các đơn lịch sử. |

---

#### Bảng 3: `KHACHHANG` — Hồ sơ khách hàng B2C & B2B kèm điểm tích lũy (`9 cột`)
- **Mục đích:** Lưu thông tin nhận diện khách hàng cá nhân (B2C) và đối tác doanh nghiệp (B2B) tại TP. Huế cùng số dư điểm tích lũy hiện có. Đọc trực tiếp từ bảng `dbo.KHACHHANG`. Khách không cung cấp `SoDienThoai` được hệ thống tự hiểu là khách vãng lai (vẫn bắt buộc `HoTen`, không tích/đổi điểm).
- **Ràng buộc chính:** `PK (MaKhachHang)`; filtered `UNIQUE (SoDienThoai) WHERE SoDienThoai IS NOT NULL`; `CHECK (LEN(LTRIM(RTRIM(HoTen))) > 0)`; `CHECK (LoaiKhachHang IN (N'Cá nhân', N'Doanh nghiệp B2B'))`; `CHECK (DiemTichLuy >= 0)`; `CHECK (SoDienThoai IS NOT NULL OR DiemTichLuy = 0)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaKhachHang` | `VARCHAR(20)` | `PK, NOT NULL` | Mã định danh duy nhất của khách hàng (VD: `KH0001`). Tự cấp mới cho từng lượt khách vãng lai không cung cấp SĐT. |
| 2 | `HoTen` | `NVARCHAR(100)` | `NOT NULL` | Họ tên bắt buộc của khách hàng (kể cả khách vãng lai không có SĐT) hoặc tên người liên hệ chính của đơn vị B2B. |
| 3 | `SoDienThoai` | `VARCHAR(15)` | `UNIQUE (filtered), NULL` | Khóa tra cứu đơn hàng chủ yếu tại quầy POS; có SĐT là khách bình thường (được tích/đổi điểm), để `NULL` tự hiểu là khách vãng lai. |
| 4 | `DiaChi` | `NVARCHAR(255)` | `NULL` | Địa chỉ mặc định tại TP. Huế dùng điền nhanh khi tạo lượt giao nhận tận nơi. |
| 5 | `GhiChu` | `NVARCHAR(255)` | `NULL` | Lưu ý giặt sấy riêng của khách (VD: không dùng nước xả, đồ dễ ra màu, gọi trước khi giao). |
| 6 | `LoaiKhachHang` | `NVARCHAR(20)` | `NOT NULL, DEFAULT N'Cá nhân'` | Phân loại `N'Cá nhân'` (B2C — không ghi nợ, có tích/đổi điểm khi có SĐT) và `N'Doanh nghiệp B2B'` (được ký hợp đồng công nợ). |
| 7 | `MaSoThue` | `VARCHAR(20)` | `NULL` | Mã số thuế doanh nghiệp phục vụ in bảng kê đối soát B2B. |
| 8 | `Email` | `VARCHAR(120)` | `NULL` | Địa chỉ email nhận thông báo hoặc bản đối soát công nợ điện tử. |
| 9 | `DiemTichLuy` | `INT` | `NOT NULL, DEFAULT 0` | Số điểm tích lũy hiện có (`1.000đ = 1 điểm` cho khách cá nhân có SĐT); bắt buộc `= 0` với khách vãng lai (`SoDienThoai IS NULL`); chỉ trừ khi khách yêu cầu đổi điểm (`100 điểm = 1.000đ`). |

---

#### Bảng 4: `CA` — Danh mục 3 khung ca làm việc cố định (`4 cột`)
- **Mục đích:** Chuẩn hóa 3 khung giờ vận hành hằng ngày của cửa hàng dùng cho phân ca trực, chấm công và tính số phút đi trễ.
- **Ràng buộc chính:** `PK (MaCa)`; `CHECK (GioKetThuc > GioBatDau)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaCa` | `VARCHAR(10)` | `PK, NOT NULL` | Mã khung ca (`CA_SANG`, `CA_CHIEU`, `CA_TOI`). |
| 2 | `TenCa` | `NVARCHAR(50)` | `NOT NULL` | Tên hiển thị của ca (`N'Ca Sáng'`, `N'Ca Chiều'`, `N'Ca Tối'`). |
| 3 | `GioBatDau` | `TIME` | `NOT NULL` | Mốc giờ bắt đầu ca (`07:00`, `12:00`, `17:00`) làm chuẩn tính `SoPhutDiTre` trong `vw_ChamCongCa`. |
| 4 | `GioKetThuc` | `TIME` | `NOT NULL` | Mốc giờ kết thúc ca (`12:00`, `17:00`, `22:00`). |

---

#### Bảng 5: `NHANVIEN` — Hồ sơ nhân sự, tài khoản đăng nhập & cấu hình lương (`12 cột`)
- **Mục đích:** Quản lý nhân sự nội bộ theo 3 vai trò phân quyền RBAC, lưu thông tin đăng nhập (`bcrypt`) và 4 tham số tính lương áp dụng cho từng nhân viên.
- **Ràng buộc chính:** `PK (MaNhanVien)`; `UNIQUE (SoDienThoai)`, `UNIQUE (SoCCCD)`, `UNIQUE (TenDangNhap)`; `CHECK (VaiTro IN (N'Chủ tiệm', N'Nhân viên tại quầy', N'Nhân viên giao hàng'))`; `CHECK (LuongCoBan >= 0 AND DonGiaMoiCa >= 0 AND TyLeHoaHongDon BETWEEN 0 AND 100 AND HoaHongMoiLuotShip >= 0)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaNhanVien` | `VARCHAR(20)` | `PK, NOT NULL` | Mã định danh nhân sự (VD: `NV001` Chủ tiệm, `NV002` Quầy, `NV004` Shipper). |
| 2 | `HoTen` | `NVARCHAR(100)` | `NOT NULL` | Họ và tên đầy đủ của nhân viên. |
| 3 | `SoDienThoai` | `VARCHAR(15)` | `UNIQUE, NOT NULL` | SĐT liên hệ nội bộ và hiển thị cho khách khi Shipper đi giao nhận. |
| 4 | `SoCCCD` | `VARCHAR(20)` | `UNIQUE, NOT NULL` | Số căn cước công dân phục vụ quản lý nhân sự và trách nhiệm két tiền mặt. |
| 5 | `TenDangNhap` | `VARCHAR(50)` | `UNIQUE, NOT NULL` | Tên đăng nhập duy nhất vào hệ thống. |
| 6 | `MatKhau` | `VARCHAR(255)` | `NOT NULL` | Chuỗi mật khẩu đã băm bằng `bcrypt` phục vụ xác thực JWT. |
| 7 | `VaiTro` | `NVARCHAR(30)` | `NOT NULL` | Vai trò phân quyền (`Chủ tiệm` / `Nhân viên tại quầy` / `Nhân viên giao hàng`). |
| 8 | `TrangThaiLamViec` | `NVARCHAR(30)` | `NOT NULL` | Trạng thái làm việc (`N'Đang làm việc'` \| `N'Đã nghỉ việc'` \| `N'Tạm khóa'`); chặn đăng nhập khi không còn làm việc. |
| 9 | `LuongCoBan` | `DECIMAL(14,0)` | `NOT NULL, DEFAULT 0` | Mức lương cứng hàng tháng (VD: Quầy `1.500.000đ`, Shipper `1.000.000đ`, Chủ tiệm `0đ`). |
| 10 | `DonGiaMoiCa` | `DECIMAL(12,0)` | `NOT NULL, DEFAULT 0` | Tiền công cho mỗi ca làm việc hoàn thành (VD: Quầy `150.000đ/ca`, Shipper `100.000đ/ca`). |
| 11 | `TyLeHoaHongDon` | `DECIMAL(5,2)` | `NOT NULL, DEFAULT 0` | Tỷ lệ `%` hoa hồng trên doanh thu dịch vụ các đơn đã thanh toán do nhân viên lập (VD: Quầy `1.00%`). |
| 12 | `HoaHongMoiLuotShip` | `DECIMAL(12,0)` | `NOT NULL, DEFAULT 0` | Tiền hoa hồng trên mỗi lượt giao/lấy thành công của Shipper (VD: `8.000đ/lượt`). |

---

#### Bảng 6: `CALAMVIEC` — Ca làm việc, Chấm công 3 ca & Đối soát két tiền mặt (`12 cột`)
- **Mục đích:** Quản lý đồng thời phiên chấm công vào/ra 3 ca của toàn bộ nhân viên (Quầy + Shipper) và quá trình mở/chốt/đối soát két tiền mặt tại quầy. Là nguồn tính `SoCaLam` và `KhauTruChenhLechKet` trong `vw_BangLuongThang`.
- **Ràng buộc chính:** `PK (MaCaLamViec)`; `FK (MaCa) → CA`, `FK (MaNhanVien) → NHANVIEN`; `UNIQUE (MaNhanVien, MaCa, NgayLamViec)`; filtered `UNIQUE (TrangThaiChotCa) WHERE TrangThaiChotCa = N'Đang mở'` *(khóa toàn tiệm chỉ 1 ca két đang mở)*; `CHECK (TrangThaiChotCa IN (N'Đang mở', N'Đã chốt ca', N'Đã đối soát', N'Không giữ két'))`; `CHECK (GioRa IS NULL OR GioVao IS NULL OR GioRa >= GioVao)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaCaLamViec` | `VARCHAR(20)` | `PK, NOT NULL` | Mã định danh phiên ca làm việc (VD: `CLV20261217_S_NV002`). |
| 2 | `NgayLamViec` | `DATE` | `UK, NOT NULL` | Ngày làm việc phát sinh ca trực hoặc chấm công. |
| 3 | `MaCa` | `VARCHAR(10)` | `FK, UK, NOT NULL` | Khung ca (`CA_SANG`, `CA_CHIEU`, `CA_TOI`) tham chiếu `CA`. |
| 4 | `MaNhanVien` | `VARCHAR(20)` | `FK, UK, NOT NULL` | Nhân viên trực ca hoặc chấm công tham chiếu `NHANVIEN`. |
| 5 | `GioVao` | `DATETIME2` | `NULL` | Thời điểm bắt đầu ca / mở ca két — dùng tính `SoPhutDiTre` trong `vw_ChamCongCa`. |
| 6 | `GioRa` | `DATETIME2` | `NULL` | Thời điểm kết thúc ca / chốt ca; điều kiện ghi nhận ca hoàn thành của Shipper. |
| 7 | `TrangThaiCong` | `NVARCHAR(30)` | `NOT NULL, DEFAULT N'Đúng giờ'` | Trạng thái chấm công (`N'Đúng giờ'`, `N'Đi trễ'`, `N'Về sớm'`, `N'Vắng mặt'`, `N'Nghỉ có phép'`). |
| 8 | `SoTienTheoSo` | `DECIMAL(14,0)` | `NOT NULL, DEFAULT 0` | Tổng tiền mặt sổ sách chốt cuối ca từ 4 nguồn thu tiền mặt (đơn B2C, lưu kho, thanh lý, bảng kê B2B); bằng `0` đối với Shipper. |
| 9 | `SoTienThucNhan` | `DECIMAL(14,0)` | `NULL` | Số tiền mặt thực kiểm đếm trong két khi bàn giao; nếu `< SoTienTheoSo` thì phần thiếu sẽ khấu trừ vào lương tháng. |
| 10 | `ThoiGianBanGiao` | `DATETIME2` | `NULL` | Thời điểm nhân viên quầy xác nhận chốt ca và bàn giao tiền mặt. |
| 11 | `TrangThaiChotCa` | `NVARCHAR(30)` | `NOT NULL` | `N'Đang mở'` (két quầy đang hoạt động), `N'Đã chốt ca'`, `N'Đã đối soát'` (Chủ tiệm khóa sổ), hoặc `N'Không giữ két'` (Shipper). |
| 12 | `GhiChu` | `NVARCHAR(300)` | `NULL` | Giải trình chênh lệch két, ghi chú đi trễ hoặc bàn giao công việc giữa các ca. |

---

#### Bảng 7: `DONGIATSAY` — Đơn giặt sấy trung tâm (`17 cột`)
- **Mục đích:** Thực thể trung tâm quản lý trọn vòng đời một đơn giặt sấy từ tiếp nhận, xử lý, áp mã giảm giá / đổi điểm, thanh toán đến trả đồ và tra cứu công khai qua QR.
- **Ràng buộc chính:** `PK (MaDonGiat)`; `FK (MaKhachHang)`, `FK (MaNhanVien)`, `FK (MaCaLamViec)`, `FK (MaKhuyenMai)`; filtered `UNIQUE (MaTraCuu)`, filtered `UNIQUE (MaIdempotency)`; `CHECK (SoTienGiam >= 0 AND (MaKhuyenMai IS NOT NULL OR SoTienGiam = 0))`; `CHECK (DiemSuDung >= 0 AND DiemSuDung % 100 = 0)`; `CHECK (PhuongThucThanhToan IS NULL OR PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản', N'Ghi nợ B2B'))`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaDonGiat` | `VARCHAR(20)` | `PK, NOT NULL` | Mã định danh duy nhất của đơn giặt (VD: `DG20261217001`). |
| 2 | `ThoiDiemTao` | `DATETIME2` | `NOT NULL` | Thời điểm lập đơn — dùng kiểm tra khung giờ thấp điểm voucher và đếm số ngày lưu tiệm quá hạn. |
| 3 | `ThoiGianHenTra` | `DATETIME2` | `NOT NULL` | Thời điểm hẹn hoàn thành giặt sấy và trả đồ cho khách. |
| 4 | `ThoiDiemTraDo` | `DATETIME2` | `NULL` | Thời điểm khách thực nhận lại đồ; khi `IS NULL` (và đơn chưa hủy) sẽ được theo dõi cảnh báo quá hạn. |
| 5 | `TrangThaiDon` | `NVARCHAR(30)` | `NOT NULL` | Trạng thái xử lý: `Tiếp nhận` → `Đang giặt` → `Đang sấy/là` → `Chờ trả hàng` → `Đã trả hàng` (hoặc `Đã hủy`). |
| 6 | `TrangThaiThanhToan` | `NVARCHAR(30)` | `NOT NULL` | `Chưa thanh toán`, `Đã thanh toán`, hoặc `Ghi nợ B2B` (chỉ hợp lệ với đơn thuộc `DONGIATB2B`). |
| 7 | `PhuongThucThanhToan` | `NVARCHAR(30)` | `NULL` | Hình thức thanh toán: `Tiền mặt`, `Chuyển khoản`, hoặc `Ghi nợ B2B`. |
| 8 | `ThoiDiemThanhToan` | `DATETIME2` | `NULL` | Thời điểm hoàn tất thanh toán — căn cứ ghi nhận doanh thu và hoa hồng đơn của nhân viên. |
| 9 | `GhiChu` | `NVARCHAR(500)` | `NULL` | Ghi chú tình trạng đồ lúc nhận (vết bẩn, phai màu, phụ kiện kèm theo). |
| 10 | `MaKhachHang` | `VARCHAR(20)` | `FK, NOT NULL` | Chủ đơn hàng tham chiếu `KHACHHANG`. |
| 11 | `MaNhanVien` | `VARCHAR(20)` | `FK, NOT NULL` | Nhân viên lập đơn — căn cứ tính `1%` hoa hồng doanh thu dịch vụ trên `vw_BangLuongThang`. |
| 12 | `MaCaLamViec` | `VARCHAR(20)` | `FK, NULL` | Ca két tiền mặt ghi nhận khoản thu của đơn (bắt buộc gắn ca `Đang mở` khi thanh toán tại quầy). |
| 13 | `MaTraCuu` | `VARCHAR(32)` | `UNIQUE (filtered), NULL` | Token ngẫu nhiên in trong mã QR trên phiếu dán giỏ để khách tra tiến độ trên `/portal`. |
| 14 | `MaIdempotency` | `VARCHAR(64)` | `UNIQUE (filtered), NULL` | Khóa định danh request tạo đơn nhằm ngăn tạo trùng đơn khi gửi lặp hoặc lỗi mạng. |
| 15 | `MaKhuyenMai` | `VARCHAR(20)` | `FK, NULL` | Mã giảm giá áp dụng cho đơn (tối đa 1 mã/đơn B2C; `NULL` với đơn B2B hoặc không áp mã). |
| 16 | `SoTienGiam` | `DECIMAL(12,0)` | `NOT NULL, DEFAULT 0` | Snapshot số tiền giảm từ mã khuyến mãi chốt tại thời điểm áp mã. |
| 17 | `DiemSuDung` | `INT` | `NOT NULL, DEFAULT 0` | Số điểm khách **yêu cầu sử dụng** để giảm trừ trực tiếp vào đơn (bội số `100`, quy đổi `DiemSuDung × 10` VNĐ; mặc định `0`). |

---

#### Bảng 8: `CHITIETDONGIAT` — Chi tiết dòng dịch vụ của đơn (`5 cột`)
- **Mục đích:** Lưu danh sách dịch vụ thuộc từng đơn giặt kèm khối lượng/số lượng thực tế và snapshot đơn giá, giá sàn tại thời điểm lập đơn.
- **Ràng buộc chính:** `PK (MaDonGiat, MaDichVu)`; `FK (MaDonGiat) → DONGIATSAY`, `FK (MaDichVu) → DICHVU`; `CHECK (SoLuong >= 0 AND DonGiaApDung > 0 AND MucGiaToiThieuApDung >= 0)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaDonGiat` | `VARCHAR(20)` | `PK, FK, NOT NULL` | Mã đơn giặt chứa dòng dịch vụ này. |
| 2 | `MaDichVu` | `VARCHAR(20)` | `PK, FK, NOT NULL` | Mã dịch vụ trong đơn (mỗi dịch vụ xuất hiện tối đa 1 dòng trên 1 đơn). |
| 3 | `SoLuong` | `DECIMAL(10,2)` | `NOT NULL` | Số `Kg` (cho phép `0` lúc tiếp nhận để cân sau giặt) hoặc số `Chiếc` (`>= 1` ngay lúc nhận với `Là hơi`). |
| 4 | `DonGiaApDung` | `DECIMAL(12,0)` | `NOT NULL` | Snapshot đơn giá đóng băng lúc lập đơn (giá niêm yết với B2C, hoặc giá sau `TyLeChietKhau` với B2B). |
| 5 | `MucGiaToiThieuApDung` | `DECIMAL(12,0)` | `NOT NULL` | Snapshot giá sàn tối thiểu đóng băng lúc lập đơn — đảm bảo sửa bảng giá mới không ảnh hưởng hóa đơn cũ. |

---

#### Bảng 9: `YEUCAUGIAONHAN` — Lượt lấy đồ & giao trả tận nơi kèm COD (`12 cột`)
- **Mục đích:** Điều phối lượt đi lấy và giao trả đồ tận nơi cho Shipper, tách riêng phí giao nhận (`20.000đ/lượt`), quản lý tiền thu hộ COD và là nguồn tính hoa hồng `8.000đ/lượt` cho Shipper.
- **Ràng buộc chính:** `PK (MaYeuCauGiaoNhan)`; `FK (MaDonGiat) → DONGIATSAY`, `FK (MaNhanVien) → NHANVIEN`; `CHECK (LoaiLuot IN (N'Lấy đồ tận nơi', N'Giao trả tận nơi'))`; `CHECK (PhiGiaoNhan >= 0 AND SoTienThuHo >= 0)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaYeuCauGiaoNhan` | `VARCHAR(20)` | `PK, NOT NULL` | Mã định danh lượt giao nhận (VD: `GN20261217001`). |
| 2 | `LoaiLuot` | `NVARCHAR(30)` | `NOT NULL` | `N'Lấy đồ tận nơi'` (chiều đến tiệm) hoặc `N'Giao trả tận nơi'` (chiều trả khách). |
| 3 | `DiaChiLayGiao` | `NVARCHAR(255)` | `NOT NULL` | Địa chỉ chi tiết tại TP. Huế nơi Shipper tới nhận/giao đồ. |
| 4 | `SoDienThoaiNhan` | `VARCHAR(15)` | `NOT NULL` | SĐT người nhận/giao đồ để Shipper liên hệ trực tiếp. |
| 5 | `ThoiGianHen` | `DATETIME2` | `NOT NULL` | Thời điểm hẹn đến lấy hoặc giao đồ. |
| 6 | `PhiGiaoNhan` | `DECIMAL(12,0)` | `NOT NULL, DEFAULT 20000` | Phí giao nhận cho lượt này (mặc định `20.000đ`, có thể `0đ` nếu miễn phí). |
| 7 | `SoTienThuHo` | `DECIMAL(14,0)` | `NOT NULL, DEFAULT 0` | Số tiền COD Shipper cần thu; tự động bằng `0` khi đơn đã được thanh toán trước lúc giao. |
| 8 | `TrangThaiGiaoNhan` | `NVARCHAR(40)` | `NOT NULL` | `Chờ điều phối`, `Đã nhận lượt`, `Đang thực hiện`, `Giao thành công`, `Giao thất bại`, `Đã hủy`. |
| 9 | `ThoiDiemCapNhat` | `DATETIME2` | `NOT NULL` | Thời điểm cập nhật trạng thái gần nhất — dùng xác định tháng tính hoa hồng Shipper. |
| 10 | `GhiChu` | `NVARCHAR(255)` | `NULL` | Ghi chú chỉ dẫn đường đi hoặc lý do giao không thành công. |
| 11 | `MaDonGiat` | `VARCHAR(20)` | `FK, NOT NULL` | Đơn giặt tương ứng với lượt giao nhận. |
| 12 | `MaNhanVien` | `VARCHAR(20)` | `FK, NULL` | Shipper được phân công (`NULL` khi đang ở trạng thái `Chờ điều phối`). |

---

#### Bảng 10: `SUCOBOITHUONG` — Hồ sơ sự cố hư hỏng & bồi thường (`7 cột`)
- **Mục đích:** Quản lý khiếu nại sự cố đồ giặt, quy trình phê duyệt của Chủ tiệm và kiểm soát trần bồi thường tối đa `10 × TongTienDichVu`.
- **Ràng buộc chính:** `PK (MaSuCo)`; `FK (MaDonGiat) → DONGIATSAY`; `CHECK (MucTienBoiThuong >= 0)`; `CHECK (TrangThaiXuLy IN (N'Chờ duyệt', N'Đã duyệt', N'Đã bồi thường', N'Từ chối'))`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaSuCo` | `VARCHAR(20)` | `PK, NOT NULL` | Mã hồ sơ sự cố (VD: `SC20261201`). |
| 2 | `HangMucHuHong` | `NVARCHAR(200)` | `NOT NULL` | Mô tả món đồ và tình trạng hư hỏng/thất lạc. |
| 3 | `MoTaNguyenNhan` | `NVARCHAR(500)` | `NOT NULL` | Diễn giải nguyên nhân và đề xuất hướng xử lý/đền bù. |
| 4 | `MucTienBoiThuong` | `DECIMAL(14,0)` | `NOT NULL` | Số tiền bồi thường (VNĐ); tổng tích lũy theo đơn bị khóa cứng `<= 10 × TongTienDichVu`. |
| 5 | `ThoiDiemGhiNhan` | `DATETIME2` | `NOT NULL` | Thời điểm lập biên bản sự cố (căn cứ kỳ hạch toán P&L). |
| 6 | `TrangThaiXuLy` | `NVARCHAR(30)` | `NOT NULL` | `Chờ duyệt` (NV quầy lập) → `Đã duyệt` / `Đã bồi thường` / `Từ chối` (Chủ tiệm quyết định). |
| 7 | `MaDonGiat` | `VARCHAR(20)` | `FK, NOT NULL` | Đơn giặt xảy ra sự cố. |

---

### Nhóm B — Kho Vật Tư Tiêu Hao (`5 bảng · 23 cột`)

---

#### Bảng 11: `VATTU` — Danh mục vật tư tiêu hao & tồn kho (`5 cột`)
- **Mục đích:** Theo dõi số lượng tồn kho thực tế và mức cảnh báo tồn tối thiểu của hóa chất giặt sấy, bao bì, giấy in.
- **Ràng buộc chính:** `PK (MaVatTu)`; `CHECK (SoLuongTon >= 0 AND MucTonToiThieu >= 0)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaVatTu` | `VARCHAR(20)` | `PK, NOT NULL` | Mã định danh vật tư (VD: `VT01` Nước giặt công nghiệp). |
| 2 | `TenVatTu` | `NVARCHAR(100)` | `NOT NULL` | Tên vật tư hiển thị trong kho. |
| 3 | `DonViTinh` | `NVARCHAR(30)` | `NOT NULL` | Đơn vị đo lường tồn kho (`Lít`, `Can`, `Cuộn`, `Kg`, `Cái`). |
| 4 | `SoLuongTon` | `DECIMAL(10,2)` | `NOT NULL` | Số lượng tồn thực tế hiện có — tăng khi duyệt phiếu nhập, giảm khi xuất dùng. |
| 5 | `MucTonToiThieu` | `DECIMAL(10,2)` | `NOT NULL` | Ngưỡng tồn kho tối thiểu để `vw_CanhBaoTonKhoVatTu` báo cần nhập hàng. |

---

#### Bảng 12: `NHACUNGCAP` — Danh mục nhà cung cấp vật tư (`5 cột`)
- **Mục đích:** Lưu thông tin liên hệ và địa chỉ các nhà cung cấp hóa chất, bao bì, vật tư giặt sấy.
- **Ràng buộc chính:** `PK (MaNhaCungCap)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaNhaCungCap` | `VARCHAR(20)` | `PK, NOT NULL` | Mã định danh nhà cung cấp (VD: `NCC01`). |
| 2 | `TenNhaCungCap` | `NVARCHAR(150)` | `NOT NULL` | Tên đại lý hoặc công ty cung ứng vật tư. |
| 3 | `SoDienThoai` | `VARCHAR(15)` | `NOT NULL` | SĐT đặt hàng và trao đổi giao nhận vật tư. |
| 4 | `DiaChi` | `NVARCHAR(255)` | `NULL` | Địa chỉ kho/cửa hàng của nhà cung cấp. |
| 5 | `GhiChu` | `NVARCHAR(255)` | `NULL` | Thông tin thanh toán, chính sách chiết khấu hoặc lịch giao hàng. |

---

#### Bảng 13: `PHIEUNHAPVATTU` — Phiếu nhập kho vật tư (`4 cột`)
- **Mục đích:** Quản lý chứng từ nhập kho đầu vào theo quy trình 2 bước (`Chờ duyệt` → `Đã duyệt` do Chủ tiệm xác nhận).
- **Ràng buộc chính:** `PK (MaPhieuNhap)`; `FK (MaNhaCungCap) → NHACUNGCAP`; `CHECK (TrangThaiDuyet IN (N'Chờ duyệt', N'Đã duyệt', N'Đã hủy'))`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaPhieuNhap` | `VARCHAR(20)` | `PK, NOT NULL` | Mã chứng từ nhập kho (VD: `PN20261201`). |
| 2 | `ThoiDiemNhap` | `DATETIME2` | `NOT NULL` | Thời điểm nhập hàng — dùng phân kỳ chi phí nhập vật tư trong báo cáo P&L. |
| 3 | `TrangThaiDuyet` | `NVARCHAR(30)` | `NOT NULL` | `Chờ duyệt` (NV quầy lập) → `Đã duyệt` (Chủ tiệm duyệt, tự cộng tồn kho) hoặc `Đã hủy`. |
| 4 | `MaNhaCungCap` | `VARCHAR(20)` | `FK, NOT NULL` | Nhà cung cấp giao lô vật tư của phiếu nhập. |

---

#### Bảng 14: `CHITIETPHIEUNHAP` — Chi tiết dòng vật tư nhập kho (`4 cột`)
- **Mục đích:** Lưu chi tiết số lượng và đơn giá mua từng mặt hàng trong mỗi phiếu nhập kho.
- **Ràng buộc chính:** `PK (MaVatTu, MaPhieuNhap)`; `FK (MaVatTu) → VATTU`, `FK (MaPhieuNhap) → PHIEUNHAPVATTU`; `CHECK (SoLuongNhap > 0 AND DonGiaNhap >= 0)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaVatTu` | `VARCHAR(20)` | `PK, FK, NOT NULL` | Vật tư được nhập trong phiếu. |
| 2 | `MaPhieuNhap` | `VARCHAR(20)` | `PK, FK, NOT NULL` | Phiếu nhập chứa dòng chi tiết này. |
| 3 | `SoLuongNhap` | `DECIMAL(10,2)` | `NOT NULL` | Số lượng nhập kho (được cộng vào `VATTU.SoLuongTon` khi phiếu được duyệt). |
| 4 | `DonGiaNhap` | `DECIMAL(12,0)` | `NOT NULL` | Đơn giá nhập thực tế (VNĐ) tại thời điểm mua để tính giá trị phiếu nhập và chi phí P&L. |

---

#### Bảng 15: `SUDUNGVATTU` — Nhật ký xuất dùng vật tư tiêu hao (`5 cột`)
- **Mục đích:** Ghi nhận mỗi lần xuất vật tư ra sử dụng vận hành, tự động trừ tồn kho và truy vết nhân viên xuất kho.
- **Ràng buộc chính:** `PK (MaLanSuDung)`; `FK (MaVatTu) → VATTU`, `FK (MaNhanVien) → NHANVIEN`; `CHECK (SoLuongXuatDung > 0)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaLanSuDung` | `VARCHAR(20)` | `PK, NOT NULL` | Mã lần xuất dùng vật tư (VD: `SD2026121701`). |
| 2 | `SoLuongXuatDung` | `DECIMAL(10,2)` | `NOT NULL` | Số lượng vật tư xuất ra sử dụng (bị khóa không vượt quá `VATTU.SoLuongTon`). |
| 3 | `ThoiDiemCapNhat` | `DATETIME2` | `NOT NULL` | Thời điểm xuất vật tư khỏi kho. |
| 4 | `MaVatTu` | `VARCHAR(20)` | `FK, NOT NULL` | Vật tư được xuất dùng. |
| 5 | `MaNhanVien` | `VARCHAR(20)` | `FK, NOT NULL` | Nhân viên thực hiện xuất vật tư. |

---

### Nhóm C — Nhật Ký Kiểm Toán & Truy Vết (`1 bảng · 6 cột`)

---

#### Bảng 16: `NHATKYTHAOTAC` — Sổ nhật ký kiểm toán & bằng chứng liên hệ quá hạn (`6 cột`)
- **Mục đích:** Ghi nhận tự động mọi thao tác quan trọng trong hệ thống gắn người thực hiện (`SESSION_CONTEXT(N'MaNhanVien')`), đồng thời lưu bằng chứng các lần liên hệ nhắc khách có đồ tồn quá hạn (`HanhDong = N'LIEN_HE_QUA_HAN'`).
- **Ràng buộc chính:** `PK (MaNhatKy IDENTITY)`; `FK (MaNhanVien) → NHANVIEN`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaNhatKy` | `BIGINT IDENTITY` | `PK, NOT NULL` | Khóa tự tăng đảm bảo thứ tự thời gian tuyệt đối của từng dòng nhật ký. |
| 2 | `ThoiDiemThaoTac` | `DATETIME2` | `NOT NULL` | Thời điểm phát sinh thao tác — căn cứ kiểm tra điều kiện **3 ngày liên hệ khác nhau** cho đồ quá hạn. |
| 3 | `HanhDong` | `NVARCHAR(100)` | `NOT NULL` | Phân loại thao tác (VD: `Cập nhật bảng giá`, `Hủy đơn`, `LIEN_HE_QUA_HAN`, `Xử lý thanh lý đồ tồn`). |
| 4 | `DoiTuongTacDong` | `NVARCHAR(100)` | `NOT NULL` | Mã định danh đối tượng bị tác động (VD: `DONGIATSAY:DG20250101001` hoặc `MaDonGiat`). |
| 5 | `ChiTietThayDoi` | `NVARCHAR(1000)` | `NULL` | Diễn giải chi tiết nội dung thay đổi, kênh liên hệ nhắc khách (Gọi điện/Zalo/SMS) và phản hồi của khách. |
| 6 | `MaNhanVien` | `VARCHAR(20)` | `FK, NOT NULL` | Nhân viên chịu trách nhiệm thực hiện thao tác. |

---

### Nhóm D — Đồ Tồn Quá Hạn, Gia Hạn Lưu Kho & Thanh Lý (`2 bảng · 22 cột`)

---

#### Bảng 17: `GIAHANLUUKHO` — Giao dịch gia hạn giữ đồ & thu phí lưu kho (`12 cột`)
- **Mục đích:** Ghi nhận yêu cầu gia hạn thời gian gửi đồ sau mốc 30 ngày miễn phí và hạch toán phí lưu kho (`5.000đ/tuần`). Số tuần tính phí được đọc qua `vw_GiaHanLuuKho`.
- **Ràng buộc chính:** `PK (MaGiaHan)`; `FK (MaDonGiat) → DONGIATSAY`, `FK (MaCaLamViec) → CALAMVIEC`, `FK (MaNhanVien) → NHANVIEN`; `CHECK (DenNgay > TuNgay AND PhiLuuKho >= 0)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaGiaHan` | `VARCHAR(20)` | `PK, NOT NULL` | Mã phiếu gia hạn lưu kho (VD: `GH20261201`). |
| 2 | `MaDonGiat` | `VARCHAR(20)` | `FK, NOT NULL` | Đơn giặt được yêu cầu gia hạn lưu giữ. |
| 3 | `TuNgay` | `DATE` | `NOT NULL` | Ngày bắt đầu kỳ gia hạn lưu kho. |
| 4 | `DenNgay` | `DATE` | `NOT NULL` | Ngày hết hạn lưu giữ mới (dùng dời mốc miễn phí trong `fn_TinhPhiLuuKho` và ngăn thanh lý trong hạn). |
| 5 | `PhiLuuKho` | `DECIMAL(12,0)` | `NOT NULL` | Mức phí lưu kho chốt cho kỳ gia hạn (VNĐ). |
| 6 | `PhuongThucThanhToan` | `NVARCHAR(30)` | `NULL` | `Tiền mặt` hoặc `Chuyển khoản` (`NULL` khi khách gửi yêu cầu từ Portal chưa thanh toán). |
| 7 | `TrangThaiThanhToan` | `NVARCHAR(30)` | `NOT NULL` | `Chờ thanh toán` \| `Đã thanh toán` \| `Đã hủy`. |
| 8 | `KenhYeuCau` | `NVARCHAR(30)` | `NOT NULL` | Nguồn tạo yêu cầu (`N'Tại quầy'` \| `N'Cổng khách hàng'` \| `N'Điện thoại/Zalo'`). |
| 9 | `ThoiDiemTao` | `DATETIME2` | `NOT NULL` | Thời điểm tạo phiếu — căn cứ hạch toán doanh thu phí lưu kho theo tháng trên P&L. |
| 10 | `MaCaLamViec` | `VARCHAR(20)` | `FK, NULL` | Ca két tiền mặt nhận tiền phí (bắt buộc khi thanh toán `Tiền mặt`). |
| 11 | `MaNhanVien` | `VARCHAR(20)` | `FK, NULL` | Nhân viên xác nhận và thu phí (`NULL` nếu khách mới gửi từ Portal). |
| 12 | `GhiChu` | `NVARCHAR(300)` | `NULL` | Ghi chú lý do khách xin giữ đồ thêm. |

---

#### Bảng 18: `THANHLYDOTON` — Xử lý đồ tồn quá 1 năm (`10 cột`)
- **Mục đích:** Ghi nhận quyết định xử lý đồ tồn quá 365 ngày do Chủ tiệm thực hiện trực tiếp trong 1 bước (`Bán thanh lý`, `Từ thiện` hoặc `Tiêu hủy`) sau khi thỏa đủ điều kiện 3 ngày liên hệ nhắc khách trong `NHATKYTHAOTAC`. Đọc trực tiếp từ bảng gốc.
- **Ràng buộc chính:** `PK (MaThanhLy)`; `UNIQUE (MaDonGiat)`; `FK (MaDonGiat) → DONGIATSAY`, `FK (MaChuTiem) → NHANVIEN`, `FK (MaCaLamViec) → CALAMVIEC`; `CHECK (HinhThucXuLy IN (N'Bán thanh lý', N'Từ thiện', N'Tiêu hủy'))`; `CHECK ((HinhThucXuLy = N'Bán thanh lý' AND GiaThanhLy > 0 AND PhuongThucThanhToan IN (N'Tiền mặt', N'Chuyển khoản')) OR (HinhThucXuLy IN (N'Từ thiện', N'Tiêu hủy') AND GiaThanhLy = 0 AND PhuongThucThanhToan IS NULL))`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaThanhLy` | `VARCHAR(20)` | `PK, NOT NULL` | Mã biên bản xử lý đồ tồn (VD: `TL20261201`). |
| 2 | `MaDonGiat` | `VARCHAR(20)` | `FK, UK, NOT NULL` | Đơn giặt quá 365 ngày được xử lý (quan hệ 1–1, mỗi đơn chỉ xử lý tối đa 1 lần). |
| 3 | `HinhThucXuLy` | `NVARCHAR(30)` | `NOT NULL` | `N'Bán thanh lý'` (có thu tiền), `N'Từ thiện'` (tặng tổ chức từ thiện), hoặc `N'Tiêu hủy'` (đồ hỏng). |
| 4 | `MoTaDoTon` | `NVARCHAR(200)` | `NOT NULL` | Mô tả ngắn lô đồ được xử lý hoặc tên đơn vị tiếp nhận từ thiện. |
| 5 | `GiaThanhLy` | `DECIMAL(12,0)` | `NOT NULL, DEFAULT 0` | Số tiền thu thanh lý (VNĐ): `> 0` khi `Bán thanh lý` (cộng vào két ca nếu tiền mặt và doanh thu P&L); bắt buộc `= 0` khi `Từ thiện` hoặc `Tiêu hủy`. |
| 6 | `PhuongThucThanhToan` | `NVARCHAR(30)` | `NULL` | `N'Tiền mặt'` hoặc `N'Chuyển khoản'` khi `Bán thanh lý`; `NULL` khi không phát sinh thu tiền. |
| 7 | `MaChuTiem` | `VARCHAR(20)` | `FK, NOT NULL` | Chủ tiệm trực tiếp quyết định và chốt xử lý (SP kiểm tra bắt buộc `VaiTro = N'Chủ tiệm'`). |
| 8 | `MaCaLamViec` | `VARCHAR(20)` | `FK, NULL` | Ca két tiền mặt nhận tiền bán thanh lý (bắt buộc khi `PhuongThucThanhToan = N'Tiền mặt'`). |
| 9 | `ThoiDiemXuLy` | `DATETIME2` | `NOT NULL` | Thời điểm hoàn tất xử lý thanh lý/từ thiện — căn cứ ghi nhận kỳ doanh thu P&L. |
| 10 | `GhiChu` | `NVARCHAR(300)` | `NULL` | Ghi chú biên bản bàn giao từ thiện, người mua thanh lý hoặc lý do tiêu hủy. |

---

### Nhóm E — Cổng Khách Hàng & Khuyến Mãi (`3 bảng · 32 cột`)

---

#### Bảng 19: `KHUYENMAI` — Chương trình & mã giảm giá (`14 cột`)
- **Mục đích:** Quản lý danh mục mã giảm giá áp dụng cho khách lẻ B2C (giảm %, giảm tiền cố định, khung giờ thấp điểm, giới hạn lượt).
- **Ràng buộc chính:** `PK (MaKhuyenMai)`; `UNIQUE (MaCode)`; `CHECK (LoaiGiam IN (N'Phần trăm', N'Số tiền cố định'))`; `CHECK (NgayKetThuc >= NgayBatDau AND GiaTriGiam > 0 AND DonToiThieu >= 0 AND DaSuDung >= 0)`; `CHECK (GioiHanLuot IS NULL OR DaSuDung <= GioiHanLuot)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaKhuyenMai` | `VARCHAR(20)` | `PK, NOT NULL` | Mã định danh chương trình khuyến mãi (VD: `KM001`). |
| 2 | `MaCode` | `VARCHAR(30)` | `UNIQUE, NOT NULL` | Mã nhập khi áp ưu đãi (chuẩn hóa in hoa, VD: `THAPDIEM15`, `GIAM20K`). |
| 3 | `TenChuongTrinh` | `NVARCHAR(150)` | `NOT NULL` | Tên chương trình khuyến mãi hiển thị trên POS và báo cáo. |
| 4 | `LoaiGiam` | `NVARCHAR(20)` | `NOT NULL` | `N'Phần trăm'` (tính `%` trên `TongTienDichVu`) hoặc `N'Số tiền cố định'` (trừ thẳng VNĐ). |
| 5 | `GiaTriGiam` | `DECIMAL(12,0)` | `NOT NULL` | Giá trị ưu đãi (`1..100` nếu là `Phần trăm`, hoặc số tiền VNĐ nếu `Số tiền cố định`). |
| 6 | `GiamToiDa` | `DECIMAL(12,0)` | `NULL` | Trần số tiền giảm tối đa (VNĐ) khi áp mã theo `Phần trăm`. |
| 7 | `DonToiThieu` | `DECIMAL(12,0)` | `NOT NULL, DEFAULT 0` | Giá trị `TongTienDichVu` tối thiểu để đơn đủ điều kiện sử dụng mã. |
| 8 | `GioBatDauApDung` | `TIME` | `NULL` | Giờ bắt đầu khung giờ thấp điểm được áp mã (VD: `09:00`); `NULL` là áp dụng cả ngày. |
| 9 | `GioKetThucApDung` | `TIME` | `NULL` | Giờ kết thúc khung giờ thấp điểm (VD: `14:00`). |
| 10 | `NgayBatDau` | `DATE` | `NOT NULL` | Ngày bắt đầu hiệu lực mã giảm giá. |
| 11 | `NgayKetThuc` | `DATE` | `NOT NULL` | Ngày kết thúc hiệu lực mã giảm giá. |
| 12 | `GioiHanLuot` | `INT` | `NULL` | Tổng số lượt áp dụng tối đa (`NULL` là không giới hạn lượt). |
| 13 | `DaSuDung` | `INT` | `NOT NULL, DEFAULT 0` | Số lượt đã được sử dụng thành công; tự tăng `+1` có khóa đồng thời khi áp vào đơn. |
| 14 | `TrangThai` | `NVARCHAR(30)` | `NOT NULL` | `N'Đang áp dụng'` \| `N'Tạm ngừng'` \| `N'Đã kết thúc'`. |

---

#### Bảng 20: `DATLICHONLINE` — Yêu cầu đặt lịch lấy đồ qua Cổng Khách hàng (`12 cột`)
- **Mục đích:** Tiếp nhận yêu cầu hẹn lấy đồ tận nơi từ khách hàng trên `/portal` trước khi nhân viên quầy xác nhận và tạo đơn chính thức.
- **Ràng buộc chính:** `PK (MaDatLich)`; `FK (MaDonGiat) → DONGIATSAY`, `FK (MaNhanVienXuLy) → NHANVIEN`; filtered `UNIQUE (MaDonGiat) WHERE MaDonGiat IS NOT NULL`; `CHECK (TrangThaiDatLich IN (N'Chờ xác nhận', N'Đã xác nhận', N'Đã hủy'))`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaDatLich` | `VARCHAR(20)` | `PK, NOT NULL` | Mã yêu cầu đặt lịch online (VD: `DL2026121701`). |
| 2 | `HoTenKhach` | `NVARCHAR(100)` | `NOT NULL` | Họ tên khách hàng đăng ký trên form đặt lịch. |
| 3 | `SoDienThoai` | `VARCHAR(15)` | `NOT NULL` | SĐT khách dùng để nhân viên gọi xác nhận và liên kết/tạo hồ sơ `KHACHHANG`. |
| 4 | `DiaChiLayDo` | `NVARCHAR(255)` | `NOT NULL` | Địa chỉ đến lấy đồ tại TP. Huế. |
| 5 | `ThoiGianHenLay` | `DATETIME2` | `NOT NULL` | Thời điểm khách hẹn Shipper tới nhận đồ. |
| 6 | `NhomDichVuDuKien` | `NVARCHAR(100)` | `NOT NULL` | Mô tả nhóm dịch vụ khách dự kiến giặt (VD: `Áo quần + Chăn ga`) để quầy chuẩn bị. |
| 7 | `GhiChu` | `NVARCHAR(400)` | `NULL` | Yêu cầu bổ sung của khách (giặt riêng đồ trắng, gọi khi tới cổng...). |
| 8 | `TrangThaiDatLich` | `NVARCHAR(30)` | `NOT NULL` | `Chờ xác nhận` → `Đã xác nhận` (tạo đơn + lượt lấy đồ) hoặc `Đã hủy`. |
| 9 | `MaDonGiat` | `VARCHAR(20)` | `FK, UK (filtered), NULL` | Đơn giặt được tạo tương ứng khi nhân viên xác nhận lịch (`NULL` nếu chưa xác nhận/đã hủy). |
| 10 | `MaNhanVienXuLy` | `VARCHAR(20)` | `FK, NULL` | Nhân viên quầy xử lý xác nhận hoặc hủy lịch đặt. |
| 11 | `ThoiDiemTao` | `DATETIME2` | `NOT NULL` | Thời điểm khách gửi yêu cầu trên `/portal`. |
| 12 | `ThoiDiemCapNhat` | `DATETIME2` | `NOT NULL` | Thời điểm cập nhật trạng thái xử lý gần nhất. |

---

#### Bảng 21: `DANHGIADICHVU` — Đánh giá chất lượng dịch vụ sau đơn hàng (`6 cột`)
- **Mục đích:** Thu thập phản hồi 1–5 sao của khách hàng trên Portal sau khi đơn hoàn tất; thông tin khách hàng được liên kết qua `DONGIATSAY` trong `vw_DanhGiaDichVu`.
- **Ràng buộc chính:** `PK (MaDanhGia)`; `UNIQUE (MaDonGiat)`; `FK (MaDonGiat) → DONGIATSAY`; `CHECK (SoSao BETWEEN 1 AND 5)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaDanhGia` | `VARCHAR(20)` | `PK, NOT NULL` | Mã bản ghi đánh giá (VD: `DGIA20261201`). |
| 2 | `MaDonGiat` | `VARCHAR(20)` | `FK, UK, NOT NULL` | Đơn giặt được đánh giá (mỗi đơn hoàn tất được đánh giá tối đa 1 lần). |
| 3 | `SoSao` | `TINYINT` | `NOT NULL` | Mức độ hài lòng từ `1` đến `5` sao. |
| 4 | `TheNhanXet` | `NVARCHAR(250)` | `NULL` | Các thẻ đánh giá nhanh chọn sẵn (VD: `Thơm sạch, Giao đúng hẹn`). |
| 5 | `NhanXet` | `NVARCHAR(500)` | `NULL` | Nội dung góp ý chi tiết của khách hàng. |
| 6 | `ThoiDiemDanhGia` | `DATETIME2` | `NOT NULL` | Thời điểm khách gửi đánh giá trên Portal. |

---

### Nhóm F — Hợp Đồng & Công Nợ B2B (`4 bảng · 36 cột`)

---

#### Bảng 22: `HOPDONGB2B` — Hợp đồng giặt sấy doanh nghiệp B2B (`16 cột`)
- **Mục đích:** Quản lý hồ sơ hợp đồng đối tác doanh nghiệp (Khách sạn, Homestay, Spa, Nhà hàng tại TP. Huế), tỷ lệ chiết khấu chung, chu kỳ chốt công nợ và hạn mức công nợ tối đa.
- **Ràng buộc chính:** `PK (MaHopDong)`; `UNIQUE (SoHopDong)`; `FK (MaKhachHang) → KHACHHANG`; `CHECK (TyLeChietKhau BETWEEN 0 AND 50)`; `CHECK (HanMucCongNo >= 0 AND NgayChotSo BETWEEN 1 AND 28 AND NgayKetThuc >= NgayBatDau)`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaHopDong` | `VARCHAR(20)` | `PK, NOT NULL` | Mã định danh hợp đồng B2B (VD: `HD_B2B_01`). |
| 2 | `MaKhachHang` | `VARCHAR(20)` | `FK, NOT NULL` | Hồ sơ khách hàng doanh nghiệp (`KHACHHANG.LoaiKhachHang = N'Doanh nghiệp B2B'`). |
| 3 | `SoHopDong` | `VARCHAR(40)` | `UNIQUE, NOT NULL` | Số văn bản hợp đồng ký kết (VD: `HĐ-2026/EVO-HGR`). |
| 4 | `TenDonVi` | `NVARCHAR(150)` | `NOT NULL` | Tên đơn vị đối tác (VD: `Khách sạn Hương Giang Riverside`). |
| 5 | `LoaiDoiTac` | `NVARCHAR(40)` | `NOT NULL` | Ngành nghề đối tác (`Khách sạn`, `Homestay`, `Spa`, `Nhà hàng`, `Khác`). |
| 6 | `NguoiDaiDien` | `NVARCHAR(100)` | `NULL` | Người đại diện ký hợp đồng hoặc phụ trách đối soát công nợ. |
| 7 | `SoDienThoaiLienHe` | `VARCHAR(15)` | `NULL` | SĐT kế toán hoặc quản lý buồng phòng của đối tác. |
| 8 | `TyLeChietKhau` | `DECIMAL(5,2)` | `NOT NULL, DEFAULT 0` | Tỷ lệ `%` chiết khấu ưu đãi theo hợp đồng (`0–50%`); dùng tính `DonGiaApDung` lúc lập đơn B2B. |
| 9 | `ChuKyDoiSoat` | `NVARCHAR(20)` | `NOT NULL` | Tần suất chốt bảng kê công nợ (`N'Hàng tuần'` \| `N'Hàng tháng'`). |
| 10 | `NgayChotSo` | `TINYINT` | `NOT NULL` | Ngày cố định trong tháng chốt bảng kê (`1..28`, VD: ngày `25`). |
| 11 | `HanMucCongNo` | `DECIMAL(14,0)` | `NOT NULL` | Trần công nợ tối đa (VNĐ) được phép ghi nợ trước khi yêu cầu tất toán hoặc Chủ tiệm duyệt vượt hạn mức. |
| 12 | `NgayBatDau` | `DATE` | `NOT NULL` | Ngày hợp đồng bắt đầu có hiệu lực. |
| 13 | `NgayKetThuc` | `DATE` | `NOT NULL` | Ngày hết hạn hợp đồng. |
| 14 | `TrangThaiHopDong` | `NVARCHAR(30)` | `NOT NULL` | `N'Đang hiệu lực'` \| `N'Tạm ngưng'` \| `N'Hết hạn'` \| `N'Đã thanh lý'`. |
| 15 | `GhiChu` | `NVARCHAR(400)` | `NULL` | Điều khoản giao nhận đặc thù của hợp đồng (khung giờ giao nhận, quy cách đóng gói). |
| 16 | `ThoiDiemTao` | `DATETIME2` | `NOT NULL` | Thời điểm tạo hồ sơ hợp đồng trên hệ thống. |

---

#### Bảng 23: `BANGKECONGNOB2B` — Bảng kê đối soát & tất toán công nợ B2B (`16 cột`)
- **Mục đích:** Lưu chứng từ chốt công nợ theo kỳ của một hợp đồng B2B và ghi nhận thanh toán dứt điểm 1 lần. Tổng phải thu (`TongTienDichVu + TongPhiGiaoNhan`) được tính qua `vw_BangKeCongNoB2B`.
- **Ràng buộc chính:** `PK (MaBangKe)`; `FK (MaHopDong) → HOPDONGB2B`, `FK (MaNhanVienChot) → NHANVIEN`, `FK (MaCaLamViec) → CALAMVIEC`, `FK (MaNhanVienThu) → NHANVIEN`; `CHECK (DenNgay >= TuNgay AND SoDonTrongKy > 0 AND TongTienDichVu >= 0 AND TongPhiGiaoNhan >= 0)`; `CHECK (TrangThaiThanhToan IN (N'Chưa thanh toán', N'Đã thanh toán'))`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaBangKe` | `VARCHAR(20)` | `PK, NOT NULL` | Mã bảng kê đối soát công nợ (VD: `BK202611_HD01`). |
| 2 | `MaHopDong` | `VARCHAR(20)` | `FK, NOT NULL` | Hợp đồng B2B phát sinh bảng kê này. |
| 3 | `TuNgay` | `DATE` | `NOT NULL` | Ngày bắt đầu kỳ chốt công nợ. |
| 4 | `DenNgay` | `DATE` | `NOT NULL` | Ngày kết thúc kỳ chốt công nợ. |
| 5 | `SoDonTrongKy` | `INT` | `NOT NULL` | Snapshot tổng số đơn B2B được gom vào bảng kê. |
| 6 | `TongTienDichVu` | `DECIMAL(14,0)` | `NOT NULL` | Snapshot tổng tiền dịch vụ của toàn bộ đơn trong kỳ đã chốt. |
| 7 | `TongPhiGiaoNhan` | `DECIMAL(14,0)` | `NOT NULL` | Snapshot tổng phí giao nhận phát sinh trong kỳ đã chốt. |
| 8 | `HanThanhToan` | `DATE` | `NOT NULL` | Hạn chót đối tác phải thanh toán (căn cứ theo dõi quá hạn trên `vw_BangKeCongNoB2B`). |
| 9 | `ThoiDiemChot` | `DATETIME2` | `NOT NULL` | Thời điểm Chủ tiệm chốt phát hành bảng kê A4. |
| 10 | `MaNhanVienChot` | `VARCHAR(20)` | `FK, NOT NULL` | Nhân sự (Chủ tiệm) lập và chốt bảng kê. |
| 11 | `TrangThaiThanhToan` | `NVARCHAR(30)` | `NOT NULL, DEFAULT N'Chưa thanh toán'` | `N'Chưa thanh toán'` hoặc `N'Đã thanh toán'` (tất toán dứt điểm 1 lần). |
| 12 | `PhuongThucThanhToan` | `NVARCHAR(30)` | `NULL` | `N'Tiền mặt'` hoặc `N'Chuyển khoản'` khi đối tác thanh toán. |
| 13 | `ThoiDiemThanhToan` | `DATETIME2` | `NULL` | Thời điểm thu đủ tiền bảng kê — căn cứ hạch toán doanh thu B2B thực thu trong P&L. |
| 14 | `MaCaLamViec` | `VARCHAR(20)` | `FK, NULL` | Ca két tiền mặt ghi nhận khoản thu (bắt buộc khi `PhuongThucThanhToan = N'Tiền mặt'`). |
| 15 | `MaNhanVienThu` | `VARCHAR(20)` | `FK, NULL` | Nhân viên hoặc Chủ tiệm xác nhận thu tiền bảng kê. |
| 16 | `GhiChu` | `NVARCHAR(400)` | `NULL` | Số chứng từ chuyển khoản ngân hàng, số hóa đơn VAT hoặc ghi chú đối soát. |

---

#### Bảng 24: `DONGIATB2B` — Liên kết Đơn giặt với Hợp đồng B2B (`2 cột`)
- **Mục đích:** Xác định đơn giặt nào thuộc hợp đồng B2B nào theo quan hệ 0..1, giữ `DONGIATSAY` không chứa cột `NULL` trên đơn B2C và không phát sinh phụ thuộc bắc cầu `MaHopDong → MaKhachHang`.
- **Ràng buộc chính:** `PK (MaDonGiat)`; `FK (MaDonGiat) → DONGIATSAY`, `FK (MaHopDong) → HOPDONGB2B`. Trigger đảm bảo `DONGIATSAY.MaKhachHang = HOPDONGB2B.MaKhachHang`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaDonGiat` | `VARCHAR(20)` | `PK, FK, NOT NULL` | Đơn giặt thuộc luồng B2B (mỗi đơn tối đa thuộc 1 hợp đồng). |
| 2 | `MaHopDong` | `VARCHAR(20)` | `FK, NOT NULL` | Hợp đồng B2B quy định mức chiết khấu và hạn mức công nợ của đơn. |

---

#### Bảng 25: `CHITIETBANGKEB2B` — Liên kết Đơn B2B với Bảng kê công nợ (`2 cột`)
- **Mục đích:** Ghi nhận từng đơn B2B đã được chốt vào bảng kê nào, đảm bảo mỗi đơn B2B chỉ vào tối đa 1 bảng kê và không phát sinh phụ thuộc bắc cầu `MaBangKe → MaHopDong`.
- **Ràng buộc chính:** `PK (MaDonGiat)`; `FK (MaDonGiat) → DONGIATB2B`, `FK (MaBangKe) → BANGKECONGNOB2B`. Trigger đảm bảo `DONGIATB2B.MaHopDong = BANGKECONGNOB2B.MaHopDong`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaDonGiat` | `VARCHAR(20)` | `PK, FK, NOT NULL` | Đơn giặt B2B đã được đưa vào bảng kê kỳ. |
| 2 | `MaBangKe` | `VARCHAR(20)` | `FK, NOT NULL` | Bảng kê công nợ chứa đơn giặt này. |

---

### Nhóm G — Tài Chính P&L & Chi Phí Vận Hành (`1 bảng · 10 cột`)

---

#### Bảng 26: `CHIPHIVANHANH` — Sổ chi phí vận hành & chi trả lương tháng (`10 cột`)
- **Mục đích:** Ghi nhận toàn bộ chi phí vận hành ngoài kho vật tư (mặt bằng, điện, nước, bảo trì máy, marketing) và phiếu chi trả lương thực tế cuối tháng (`NhomChiPhi = N'Lương nhân viên'`). Kỳ kế toán `YYYY-MM` đọc qua `vw_ChiPhiVanHanh`.
- **Ràng buộc chính:** `PK (MaChiPhi)`; `FK (MaNhanVienGhiNhan) → NHANVIEN`; filtered `UNIQUE (SoChungTu) WHERE SoChungTu IS NOT NULL` *(chống lập trùng phiếu chi lương `LUONG-YYYYMM-MaNV`)*; `CHECK (SoTien > 0)`; `CHECK (NhomChiPhi IN (N'Mặt bằng', N'Điện', N'Nước', N'Bảo trì máy', N'Marketing', N'Lương nhân viên', N'Khác'))`.

| # | Tên thuộc tính | Kiểu dữ liệu | Khóa / Ràng buộc | Mục đích & Quy tắc nghiệp vụ |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `MaChiPhi` | `VARCHAR(20)` | `PK, NOT NULL` | Mã phiếu chi vận hành (VD: `CP202612001`). |
| 2 | `NhomChiPhi` | `NVARCHAR(40)` | `NOT NULL` | Phân nhóm khoản chi cho báo cáo P&L (`Mặt bằng`, `Điện`, `Nước`, `Bảo trì máy`, `Marketing`, `Lương nhân viên`, `Khác`). |
| 3 | `TenKhoanChi` | `NVARCHAR(200)` | `NOT NULL` | Diễn giải khoản chi (VD: `Tiền điện 3 pha tháng 12/2026`, `Chi lương tháng 12/2026 - NV002`). |
| 4 | `SoTien` | `DECIMAL(14,0)` | `NOT NULL` | Số tiền thực chi (VNĐ, luôn `> 0`). |
| 5 | `NgayChi` | `DATE` | `NOT NULL` | Ngày thực chi — căn cứ gom kỳ kế toán `YYYY-MM` trên báo cáo P&L. |
| 6 | `PhuongThucChi` | `NVARCHAR(30)` | `NOT NULL` | Hình thức chi trả (`N'Tiền mặt'` \| `N'Chuyển khoản'`). |
| 7 | `SoChungTu` | `VARCHAR(50)` | `UNIQUE (filtered), NULL` | Số hóa đơn điện/nước hoặc mã chuẩn `LUONG-YYYYMM-MaNV` nhằm chặn chi lương trùng 2 lần trong cùng tháng. |
| 8 | `GhiChu` | `NVARCHAR(400)` | `NULL` | Ghi chú chi tiết, bao gồm khoản thưởng nóng hoặc phạt đi trễ điều chỉnh khi chi lương. |
| 9 | `MaNhanVienGhiNhan` | `VARCHAR(20)` | `FK, NOT NULL` | Chủ tiệm thực hiện lập phiếu chi. |
| 10 | `ThoiDiemTao` | `DATETIME2` | `NOT NULL` | Thời điểm tạo bản ghi phiếu chi trên hệ thống. |

---

## 5. Thiết Kế Chuẩn Hóa BCNF & Hệ Thống Views Dẫn Xuất

### 5.1. Đảm bảo chuẩn BCNF cho toàn bộ 26 bảng

Mọi lược đồ quan hệ $R$ trong cả 26 bảng đều thỏa mãn **BCNF**: với mọi phụ thuộc hàm không tầm thường $X \to Y$, tập thuộc tính $X$ đều là **siêu khóa** của $R$:

1. **Không tồn tại phụ thuộc bộ phận và phụ thuộc bắc cầu:**
   - `NHOMDICHVU` tách riêng phụ thuộc `NhomDichVu → DonViTinh` khỏi `DICHVU`.
   - `DONGIATB2B` và `CHITIETBANGKEB2B` tách riêng hai quan hệ B2B có điều kiện, loại bỏ phụ thuộc `MaHopDong → MaKhachHang` trên `DONGIATSAY` và `MaBangKe → MaHopDong` trên `DONGIATB2B`.
   - `DANHGIADICHVU` chỉ tham chiếu `MaDonGiat`, lấy thông tin khách hàng qua `DONGIATSAY` nên không dư thừa `MaKhachHang`.
   - `KHACHHANG`, `NHANVIEN`, `CALAMVIEC`, `THANHLYDOTON` và `CHIPHIVANHANH` không chứa thuộc tính phụ thuộc vào thuộc tính không khóa.
   - Trên `DONGIATSAY`, `MaTraCuu` và `MaIdempotency` (khi khác `NULL`) là các khóa ứng viên; `SoTienGiam` là snapshot phụ thuộc vào cả tổng tiền đơn lẫn quy tắc mã tại thời điểm áp (không phụ thuộc thuần vào `MaKhuyenMai`); `DiemSuDung` lưu số điểm khách yêu cầu đổi, tiền giảm tương ứng (`DiemSuDung × 10`) được tính động qua View/Function.
2. **Phân tách rạch ròi giữa Snapshot chứng từ bất biến và Chỉ tiêu dẫn xuất:**
   - **Snapshot chứng từ lưu vật lý:** `CHITIETDONGIAT.DonGiaApDung`, `CHITIETDONGIAT.MucGiaToiThieuApDung`, `DONGIATSAY.SoTienGiam`, `DONGIATSAY.DiemSuDung`, `CALAMVIEC.SoTienTheoSo`, `GIAHANLUUKHO.PhiLuuKho`, `BANGKECONGNOB2B.TongTienDichVu`, `BANGKECONGNOB2B.TongPhiGiaoNhan`.
   - **Chỉ tiêu dẫn xuất (không lưu vật lý — đọc qua Views & Functions):** liệt kê tại mục 5.2.

### 5.2. Danh sách hệ thống Views đọc & tính toán dẫn xuất

| View | Bảng nguồn chính | Mục đích & chỉ tiêu tính toán |
| :--- | :--- | :--- |
| `vw_DichVu` | `DICHVU` + `NHOMDICHVU` | Ghép `DonViTinh` cho từng dịch vụ theo `NhomDichVu`. |
| `vw_DonGiatSay_Nguon` | `DONGIATSAY` + `DONGIATB2B` + `CHITIETBANGKEB2B` | Ghép `MaHopDong`, `MaBangKe`, tính `TongTienDichVu`, `TongPhiGiaoNhan`, `SoTienGiamTuDiem` (`DiemSuDung * 10`) và `TongTienThanhToan`. |
| `vw_DonGiatSay_TongHop` | `vw_DonGiatSay_Nguon` + `KHACHHANG` + `NHANVIEN` + `KHUYENMAI` | Cung cấp dữ liệu đầy đủ cho màn hình POS, hóa đơn in K80 và Cổng Khách hàng. |
| `vw_ChamCongCa` | `CALAMVIEC` + `CA` + `NHANVIEN` | Tính `SoPhutDiTre` dựa trên `GioVao` so với `CA.GioBatDau`, hiển thị trạng thái ca két quầy và ca chấm công shipper. |
| `vw_DoiSoatCaLamViec` | `CALAMVIEC` + 4 nguồn thu tiền mặt | Tính `DoanhThuTienMatTinhToan` và `ChenhLechKet` phục vụ chốt và đối soát ca. |
| `vw_BangLuongThang` | `NHANVIEN` + `CALAMVIEC` + `DONGIATSAY` + `YEUCAUGIAONHAN` | Tổng hợp động theo `(ThangNam, MaNhanVien)`: `SoCaLam`, `SoLuotShipHoanThanh`, `LuongCoBan`, `LuongTheoCa`, `TienHoaHong`, `KhauTruChenhLechKet`, `TongThucLinh`. |
| `vw_ChiPhiVanHanh` | `CHIPHIVANHANH` | Suy dẫn cột `KyKeToan` (`YYYY-MM`) từ `NgayChi`. |
| `vw_BaoCaoPnLThang` | 4 nguồn doanh thu + 4 nguồn chi phí | Tổng hợp báo cáo lãi/lỗ tháng: `DoanhThuB2C`, `DoanhThuB2B`, `DoanhThuLuuKho`, `DoanhThuThanhLy`, `ChiPhiNhapVatTu`, `ChiPhiBoiThuong`, `ChiPhiVanHanhKhac`, `ChiPhiLuong`, `LaiGop`, `LaiRong`, `BienLoiNhuan`. |
| `vw_GiaHanLuuKho` | `GIAHANLUUKHO` | Tính `SoTuanTinhPhi = CEILING(DATEDIFF(DAY, TuNgay, DenNgay) / 7.0)`. |
| `vw_CanhBaoDoTonQuaHan` | `DONGIATSAY` + `GIAHANLUUKHO` + `NHATKYTHAOTAC` + `THANHLYDOTON` | Tính số ngày lưu tiệm, mốc cảnh báo 6 cấp, số ngày liên hệ nhắc khách và điều kiện đủ thanh lý. |
| `vw_BangKeCongNoB2B` | `BANGKECONGNOB2B` + `HOPDONGB2B` | Tính `TongPhaiThu = TongTienDichVu + TongPhiGiaoNhan`, `DaThanhToan` và số ngày quá hạn thanh toán. |
| `vw_DanhGiaDichVu` | `DANHGIADICHVU` + `DONGIATSAY` + `KHACHHANG` | Ghép `MaKhachHang` và `HoTen` từ đơn giặt tương ứng. |
| `vw_LichGiaoNhanShipper` | `YEUCAUGIAONHAN` + `DONGIATSAY` + `KHACHHANG` | View phân quyền riêng cho Shipper (chỉ hiển thị thông tin giao nhận, địa chỉ, SĐT và COD). |
| `vw_CanhBaoTonKhoVatTu` | `VATTU` | Lọc danh sách vật tư có `SoLuongTon <= MucTonToiThieu`. |
