# Đặc Tả Thiết Kế Lại Luồng Nghiệp Vụ & Giao Diện Theo Vai Trò — EVO Laundry

> **Mục đích tài liệu:** Tài liệu đặc tả kiến trúc & luồng người dùng chi tiết (**Codex-ready implementation spec**) để tái thiết kế toàn diện **CSDL SQL Server + Backend API + Frontend React** cho **EVO Laundry (TP. Huế)** trên nền tảng chuẩn hóa **BCNF hiện hành (26 bảng → mở rộng có kiểm soát lên 28 bảng chuẩn BCNF)**.
>
> **Vấn đề cốt lõi được giải quyết:**
> 1. **Triệt tiêu 100% trùng lặp giữa `Chủ tiệm` và `Nhân viên tại quầy`:** Xóa bỏ hoàn toàn cơ chế chia đôi `/owner/*` vs `/pos/*` và nút chuyển phân hệ `Quản trị | Quầy POS` vốn đang lặp 6/10 màn hình (`Khách hàng`, `Ưu đãi & Đặt lịch`, `B2B`, `Kho/Vật tư`, `Đồ quá hạn`, `Ca làm việc`).
> 2. **Làm rõ & chuẩn hóa vai trò `Shipper`:** Tách quy trình 2 chiều (`Lấy đồ tận nơi` vs `Giao trả tận nơi`), bắt buộc lý do + đề xuất hẹn lại khi giao thất bại, minh bạch sổ theo dõi tiền COD đang giữ / đã nộp quầy, tổ chức lại App Mobile PWA thành 4 tab rõ ràng.
> 3. **Nâng tầm trải nghiệm `Khách hàng` (B2C + Đối tác B2B):** Tách trang giới thiệu khỏi các màn hình chức năng chuyên biệt, chấm dứt lặp hộp tra cứu 2 lần, bổ sung Trung tâm Thành viên OTP đầy đủ (Điểm tích lũy, Sổ địa chỉ mặc định, Lịch đặt Online có tự hủy, Đơn giặt của tôi, Đặt lại nhanh) và tab **Doanh nghiệp B2B** tự động kích hoạt cho SĐT thuộc hợp đồng B2B.
> 4. **Nâng cấp `Quản lý Đồ quá hạn`:** Chuyển từ bảng phẳng thành **Trung tâm Vòng đời Đồ tồn 3 Lớp** (Phễu 3 tầng + Vị trí kệ lưu kho + Cổng kiểm duyệt pháp lý 3 điều kiện + **Kệ Thanh lý 2hand công khai** liên thông giữa Chủ tiệm – Quầy – Khách hàng).

---

## 1. Kiến Trúc Tổng Thể: 3 Không Gian Ứng Dụng (App Shells)

Thay vì chia 4 build target (`owner`, `pos`, `shipper`, `customer`) gây tách rời giả tạo giữa Chủ tiệm và Quầy POS, toàn hệ thống được chuẩn hóa về **3 không gian ứng dụng độc lập** (vẫn giữ chế độ `VITE_APP_TARGET=all` khi chạy dev/demo gộp):

| App Target (`VITE_APP_TARGET`) | Tên không gian | Đối tượng sử dụng | Thiết bị ưu tiên | Route gốc (khi chạy `all`) |
| :--- | :--- | :--- | :--- | :--- |
| `staff` | **EVO Studio (Hệ thống Nội bộ)** | `Chủ tiệm` & `Nhân viên tại quầy` | Desktop / Tablet POS | `/app/*` |
| `shipper` | **EVO Shipper (Ứng dụng Giao nhận)** | `Nhân viên giao hàng` | Mobile-first PWA (`375px+`) | `/shipper/*` |
| `customer` | **EVO Customer (Cổng Khách hàng)** | Khách vãng lai, Thành viên OTP, Đối tác B2B | Responsive Web (Mobile + Desktop) | `/`, `/prices`, `/track`, `/book`, `/2hand`, `/account` |

### Quy tắc bất biến của miền EVO Laundry (KHÔNG ĐƯỢC VI PHẠM)
- **Kiến trúc T-SQL-First:** Toàn bộ logic toàn vẹn dữ liệu, công thức tính tiền, khóa đồng thời (`UPDLOCK, HOLDLOCK`) và audit (`SESSION_CONTEXT(N'MaNhanVien')`) nằm ở SQL Server. Không dùng ORM.
- **Khách hàng B2C & Tích điểm:** Đã loại bỏ hoàn toàn **Ví thành viên, Hạng thành viên, Gói giặt tháng**. Chỉ giữ **Điểm tích lũy** cho khách cá nhân có SĐT (`1.000đ = 1 điểm`, đổi bội số `100 điểm = 1.000đ`, khách vãng lai `SoDienThoai IS NULL` không tích/đổi điểm) + **Mã giảm giá (`KHUYENMAI`)**.
- **Cân sau giặt & Giá sàn:** Nhóm `Là hơi` (`Chiếc`) nhập `SoLuong >= 1` khi nhận; nhóm `Áo quần`/`Chăn ga` (`Kg`) cho phép `SoLuong = 0` khi nhận (chờ cân sau giặt), chỉ chuyển `Chờ trả hàng` / `Đã thanh toán` khi mọi dòng `SoLuong > 0`. Công thức dòng Kg: `MAX(ROUND(SoLuong * DonGiaApDung, 0), MucGiaToiThieuApDung)`.
- **Thanh toán & Ca 3 khung giờ:** Ca Sáng (`07:00–12:00`), Ca Chiều (`12:00–17:00`), Ca Tối (`17:00–22:00`). Khách B2C chỉ thanh toán `Tiền mặt` hoặc `Chuyển khoản` gắn `MaCaLamViec` đang mở (tuyệt đối không ghi nợ). Khách B2B được `Ghi nợ B2B` trong `HanMucCongNo` và đối soát qua `BANGKECONGNOB2B`.
- **Giao nhận & COD:** Phí mặc định `20.000đ/lượt`. Đơn đã thanh toán trước khi giao thì `SoTienThuHo = 0`. Tiền mặt COD Shipper thu hộ chỉ cộng vào két ca khi Nhân viên Quầy xác nhận thu hồi COD.
- **Đồ tồn quá hạn 3 lớp:** Miễn phí 30 ngày đầu; sau 30 ngày tính `5.000đ/tuần`. Chỉ đủ điều kiện xử lý thanh lý khi **> 365 ngày**, **hết hạn gia hạn**, và **có ≥ 3 lần liên hệ ở 3 ngày khác nhau** (hoặc khách xác nhận bỏ đồ).
- **Bối cảnh dữ liệu:** Toàn bộ dữ liệu mẫu, địa chỉ, bản đồ và kịch bản kiểm thử tại **Thành phố Huế**.

---

## 2. Không Gian 1: Hệ Thống Nội Bộ (`staff`) — Chủ Tiệm & Nhân Viên Quầy

### 2.1. Nguyên tắc xóa trùng lặp (Single Canonical Module + RBAC)
- **Bỏ hoàn toàn:**
  - Nút chuyển đổi `Quản trị | Quầy POS` trên Header.
  - Toàn bộ nhánh route lặp `/owner/*` và `/pos/*` (thay bằng một bộ canonical route `/app/*`; các URL cũ `/owner/*`, `/pos/*` redirect mềm về `/app/*` tương ứng trong giai đoạn chuyển đổi nếu cần).
- **Mỗi phân hệ chỉ có 1 URL, 1 trang chính, 1 nguồn sự thật:**
  - `Chủ tiệm` và `Nhân viên tại quầy` dùng chung 1 layout `StaffLayout` với thanh **Top Navigation ngang gồm 5 nhóm thả xuống (Dropdown)** để giữ toàn bộ chiều ngang màn hình cho POS.
  - RBAC ẩn/hiện ở 2 cấp:
    1. **Cấp menu/route:** Ẩn mục vượt quyền (VD: Nhân viên quầy không thấy `Tổng quan`, `Bảng giá`, `Tài chính P&L & Lương`, `Nhân sự & Nhật ký`; Chủ tiệm không thấy `Chấm công & Phiếu lương cá nhân`).
    2. **Cấp tác vụ trong trang:** Cùng 1 màn hình nhưng Chủ tiệm có thêm tab/nút cấu hình & phê duyệt (VD: Duyệt phiếu nhập, Duyệt sự cố, Đối soát ca & Két tiền, Tạo/sửa Hợp đồng B2B, Chốt bảng kê, Duyệt niêm yết/thanh lý đồ tồn).

### 2.2. Cấu trúc Header & Top Navigation (Dropdown theo nhóm)

#### Hàng 1 — Thanh tiện ích cố định (Utility Bar)
1. **Logo EVO Laundry** (Click về trang mặc định của role: Chủ tiệm → `/app/dashboard`, Nhân viên quầy → `/app/orders`).
2. **Thanh điều hướng chính (Top Nav — 5 mục gọn gàng):**
   - **[Link trực tiếp] `Tổng quan`** *(Chỉ Chủ tiệm)* → `/app/dashboard` (có tổng badge số việc cần duyệt).
   - **[Dropdown 1] `Vận hành`** *(Chủ tiệm & Quầy)*:
     - `Đơn giặt & Đặt lịch Online` → `/app/orders` *(kèm badge số lịch online `Chờ xác nhận`)*
     - `Giao nhận & Thu hồi COD` → `/app/deliveries` *(kèm badge số đơn COD Shipper đang giữ)*
     - `Ca làm việc & Két tiền` → `/app/shifts` *(Quầy: Mở/Chốt ca; Chủ tiệm: + Đối soát ca & Quản lý két)*
   - **[Dropdown 2] `Khách & B2B`** *(Chủ tiệm & Quầy)*:
     - `Khách hàng & Điểm tích lũy` → `/app/customers`
     - `Khuyến mãi & Đánh giá` → `/app/marketing` *(Voucher + Đánh giá 1–5 sao)*
     - `Hợp đồng & Công nợ B2B` → `/app/b2b`
   - **[Dropdown 3] `Kho & Ngoại lệ`** *(Chủ tiệm & Quầy)*:
     - `Kho vật tư & Nhà cung cấp` → `/app/inventory` *(kèm badge phiếu nhập chờ duyệt cho Chủ tiệm)*
     - `Đồ quá hạn & Kệ 2hand` → `/app/overdue` *(kèm badge đơn quá hạn / yêu cầu gia hạn chờ thu)*
     - `Sự cố & Bồi thường` → `/app/incidents` *(kèm badge sự cố chờ duyệt cho Chủ tiệm)*
   - **[Dropdown 4 — Theo vai trò]:**
     - *Nếu `Chủ tiệm`* → **`Quản trị & Tài chính`**:
       - `Bảng giá dịch vụ` → `/app/services`
       - `Tài chính P&L & Lương` → `/app/finance`
       - `Nhân sự & Nhật ký` → `/app/staff`
     - *Nếu `Nhân viên tại quầy`* → **[Link trực tiếp] `Chấm công & Lương`** → `/app/my-attendance`
3. **Nút hành động nhanh (Primary CTA):** `+ Lập đơn mới` (`/app/orders/new`) luôn hiển thị nổi bật bên phải.
4. **Ô Tra cứu SĐT toàn cục (`HeaderPhoneSearch`):** Gõ SĐT khách → nhảy thẳng tới lịch sử đơn/lập đơn nhanh.
5. **Pill trạng thái Ca & Chấm công:** Hiển thị trạng thái ca két hiện tại (`Ca Sáng • Đang mở` / `Chưa mở ca` / `Ca cũ chưa chốt` / `Lệch khung giờ`) + trạng thái check-in cá nhân của Nhân viên quầy.
6. **Tài khoản & Đăng xuất.**

#### Banner nhắc thông minh 1 chạm (Smart Shift & Attendance Bar)
- Xuất hiện gọn ngay dưới Header (có thể thu gọn sau khi hoàn tất) khi **Nhân viên tại quầy** đăng nhập:
  - Nếu chưa check-in chấm công ca hiện tại → hiện nút 1 chạm **`Chấm công vào [Ca hiện tại]`** (gọi thẳng `POST /api/finance/attendance/check-in`).
  - Nếu cửa hàng đang trong giờ mở cửa (`07:00–22:00`) và chưa có ca két nào đang mở → hiện nút 1 chạm **`Mở ca thu ngân ngay`** (dẫn tới modal/trang `/app/shifts`).
  - Nếu có ca cũ từ ngày trước chưa chốt → hiện cảnh báo đỏ bắt buộc **`Chốt ca cũ trước khi thu tiền`**.
  - *Nguyên tắc DB:* Chấm công nhân sự (`CALAMVIEC`) và Mở/Chốt két ca vẫn độc lập đúng bản chất nghiệp vụ (2 nhân viên cùng chấm công 1 ca, nhưng chỉ 1 ca két mở tại một thời điểm).

---

### 2.3. Ma Trận Phân Quyền & Chức Năng Chi Tiết Từng Màn Hình (`/app/*`)

| Route | Màn hình | Nhân viên tại quầy | Chủ tiệm |
| :--- | :--- | :--- | :--- |
| `/app/dashboard` | **Tổng quan điều hành** | *Ẩn (403 → redirect `/app/orders`)* | Xem KPI doanh thu/đơn/ca hôm nay; **Hàng đợi cần duyệt tập trung** (Phiếu nhập kho, Sự cố bồi thường, Ca lệch két chờ đối soát, Đơn quá 365 ngày đủ điều kiện thanh lý, Lịch đặt Online chờ xác nhận); link 1 chạm tới đúng tab xử lý. |
| `/app/orders` | **Đơn giặt & Đặt lịch Online** | **4 tab vận hành:** (1) `Đang xử lý / Chờ cân`, (2) `Đặt lịch Online` (có badge đếm chờ xác nhận → xác nhận, sinh đơn & gán shipper trong 1 modal), (3) `Chờ trả / Hoàn tất`, (4) `Tất cả`. Thao tác: cân sau giặt, áp/gỡ voucher, đổi điểm theo yêu cầu khách, thu tiền (Tiền mặt/CK), in phiếu K80+QR, tạo lượt giao trả, lập phiếu sự cố, gắn vị trí kệ lưu kho. | Toàn quyền như Quầy (khi cần trực tiếp đứng quầy xử lý thay nhân viên) + xem mọi đơn kể cả đơn hủy. |
| `/app/orders/new` | **Lập đơn mới** | Tạo đơn B2C (khách có SĐT / vãng lai) hoặc B2B; hỗ trợ chọn dịch vụ `Kg` (`SoLuong = 0` chờ cân) & `Chiếc` (`>= 1`); tính tạm tính + kiểm tra mã giảm giá + tùy chọn tạo lượt giao nhận kèm theo. | Như Quầy + được phép tick **Duyệt vượt hạn mức công nợ B2B**. |
| `/app/deliveries` | **Giao nhận & Thu hồi COD** | Tạo yêu cầu lấy/trả đồ, gán Shipper hoặc để `Chờ điều phối` (Shipper tự nhận), theo dõi timeline giao nhận 2 chiều (`Lấy đồ` / `Giao trả`), xử lý các lượt `Giao thất bại` (xem lý do & hẹn lại lượt mới), **Xác nhận thu hồi tiền COD Shipper nộp về két ca hiện tại**. | Như Quầy + xem báo cáo hiệu suất theo Shipper / tổng COD chưa thu hồi toàn tiệm. |
| `/app/shifts` | **Ca làm việc & Két tiền** | Tab 1: **Ca hiện tại** (Mở ca đếm tiền đầu ca, xem tổng hợp doanh thu tiền mặt theo từng nguồn: B2C, phí lưu kho, bán Kệ 2hand, thu B2B, COD đã thu hồi; Chốt ca nhập thực nhận & ghi chú). Tab 2: **Lịch sử ca gần đây** (chỉ xem). | Đủ Tab 1 & Tab 2 + **Tab 3: Đối soát ca & Quản lý Két tiền** (Duyệt đối soát ca `Đã chốt ca → Đã đối soát`, Mở lại ca khi cần, Nạp két / Rút két / Điều chỉnh số dư két & xem lịch sử két). |
| `/app/customers` | **Khách hàng & Điểm tích lũy** | Tra cứu, tạo mới, sửa hồ sơ khách hàng (`Cá nhân` / `Doanh nghiệp B2B`), xem điểm tích lũy & giá trị quy đổi (`100đ = 1.000đ`), lịch sử đơn hàng & lịch sử tích/đổi điểm. | Toàn quyền như Quầy. |
| `/app/marketing` | **Khuyến mãi & Đánh giá** | Tab 1: Xem danh sách mã khuyến mãi đang áp dụng & điều kiện (chỉ đọc). Tab 2: Xem đánh giá 1–5 sao từ khách hàng. | Tab 1: **Tạo mã khuyến mãi mới**, Bật/Tắt trạng thái mã. Tab 2: Xem toàn bộ đánh giá & thống kê sao trung bình / thẻ nhận xét phổ biến. |
| `/app/b2b` | **Hợp đồng & Công nợ B2B** | Tab 1: Xem hợp đồng hiệu lực & bấm **Lập đơn lô B2B**. Tab 2: Xem Bảng kê đối soát A4, in A4 & bấm **Thu tiền bảng kê** (Tiền mặt gắn ca / Chuyển khoản). | Tab 1: **Tạo / Sửa hợp đồng B2B** (chiết khấu, chu kỳ chốt sổ, hạn mức công nợ, khung giờ lấy/giao cố định, Shipper mặc định), Lập đơn lô (kèm duyệt vượt hạn mức), **Chốt bảng kê kỳ mới**. Tab 2: Xem/In/Thu tiền bảng kê. |
| `/app/inventory` | **Kho vật tư & NCC** | Tab 1: **Tồn kho & Xuất dùng** (xem tồn kho, cảnh báo sắp hết, ghi nhận xuất dùng vật tư). Tab 2: **Phiếu nhập kho** (lập phiếu nhập `Chờ duyệt`, xem trạng thái). | Đủ Tab 1 & Tab 2 + **Duyệt / Hủy phiếu nhập kho** (cộng tồn kho & ghi chi phí P&L) + **Thêm/Sửa danh mục vật tư** + **Tab 3: Nhà cung cấp (CRUD)**. |
| `/app/overdue` | **Đồ quá hạn & Kệ 2hand** | Xem **Phễu 3 tầng**; gắn/đổi **Vị trí kệ lưu kho** (`Kệ A1-02`); ghi nhận **Liên hệ nhắc khách** (copy mẫu tin nhắn 1 chạm); tạo & **thu phí phiếu gia hạn lưu kho** (kể cả phiếu khách gửi từ Portal); xem & **Chốt bán các món đã lên Kệ 2hand** (thu tiền vào ca két). | Đủ toàn bộ quyền Quầy + **Mở khóa Cổng pháp lý 3 điều kiện** (đơn > 365 ngày) để **Duyệt đưa lên Kệ 2hand** (đặt tiêu đề công khai, mô tả tình trạng ẩn PII, giá bán) hoặc **Chốt biên bản Từ thiện / Tiêu hủy** + in biên bản. |
| `/app/incidents` | **Sự cố & Bồi thường** | Xem danh sách sự cố & **Lập hồ sơ sự cố mới** (`Chờ duyệt`) cho đơn giặt gặp vấn đề (rách, lem màu, thất lạc...). | Toàn bộ quyền Quầy + **Duyệt / Từ chối mức bồi thường** (SQL khóa `SUM <= 10 × TongTienDichVu`, tự trừ vào P&L). |
| `/app/services` | **Bảng giá dịch vụ** | *Ẩn (403)* | Quản lý Nhóm dịch vụ (`NHOMDICHVU`) & Bảng giá dịch vụ (`DICHVU`: đơn giá, giá sàn tối thiểu, trạng thái áp dụng). |
| `/app/finance` | **Tài chính P&L & Lương** | *Ẩn (403)* | Báo cáo Lãi/Lỗ tháng (`vw_BaoCaoPnLThang`), Quản lý Chi phí vận hành (`CHIPHIVANHANH`), Chấm công toàn tiệm, Bảng lương 4 thành phần (`vw_BangLuongThang`) & Chi trả lương tháng (`sp_ChiTraLuongThang`). |
| `/app/staff` | **Nhân sự & Nhật ký** | *Ẩn (403)* | Quản lý tài khoản nhân viên 3 vai trò (tạo/khóa/sửa mức lương cơ bản & đơn giá ca) + Tra cứu Nhật ký thao tác kiểm toán (`NHATKYTHAOTAC`). |
| `/app/my-attendance` | **Chấm công & Phiếu lương** | Chấm công vào/ra 3 ca & xem chi tiết phiếu lương 4 thành phần theo tháng của chính mình. | *Ẩn (Chủ tiệm không chấm công/nhận lương nhân sự).* |

---

### 2.4. Luồng Tác Nghiệp Chuẩn Cho 2 Vai Trò Nội Bộ

#### Luồng A — Một ngày của `Chủ tiệm`
1. **Đăng nhập → `/app/dashboard`:** Thấy ngay 4 thẻ KPI (Doanh thu thực thu hôm nay, Đơn đang xử lý / Chờ cân, Tiền mặt trong két & COD Shipper đang giữ, Cảnh báo tồn kho/quá hạn) + **Khối "Việc cần duyệt ngay"** (số phiếu nhập kho, sự cố bồi thường, ca đã chốt chờ đối soát, đơn quá 365 ngày đủ điều kiện thanh lý, lịch online chờ quá 15 phút).
2. **Xử lý phê duyệt 1 chạm:** Bấm từng mục trong hàng đợi → mở thẳng màn hình tương ứng ở tab lọc sẵn `Chờ duyệt` → Duyệt/Từ chối → Badge tự cập nhật real-time.
3. **Hỗ trợ trực tiếp khi cao điểm:** Vì dùng chung 1 không gian không cần chuyển tab, Chủ tiệm bấm thẳng `+ Lập đơn mới` hoặc mở `/app/orders` để cân đồ, thu tiền hoặc duyệt vượt hạn mức B2B ngay lập tức.
4. **Định kỳ cuối tuần / cuối tháng:** Đối soát ca & rút/nạp két (`/app/shifts`), Chốt bảng kê đối soát A4 cho khách sạn/spa (`/app/b2b`), Duyệt niêm yết món đồ quá 365 ngày lên Góc 2hand (`/app/overdue`), Ghi nhận chi phí điện/nước/mặt bằng, Xem P&L & Chi trả lương nhân sự (`/app/finance`).

#### Luồng B — Một ca làm việc của `Nhân viên tại quầy`
1. **Đầu ca (`/app/orders`):** Thấy banner nhắc 1 chạm → Bấm **Chấm công vào ca** và **Mở ca thu ngân** (đếm tiền mặt đầu ca trong két, nhập lý do nếu lệch số dư két).
2. **Tiếp nhận 2 nguồn đơn:**
   - *Khách mang trực tiếp tại quầy:* Tra cứu SĐT nhanh trên Header → `+ Lập đơn mới` → chọn dịch vụ (`Kg` để `0` chờ cân, `Chiếc` nhập số lượng) → in phiếu K80 có QR dán giỏ.
   - *Khách đặt online từ Portal:* Badge đỏ xuất hiện ở tab `Đặt lịch Online` ngay trong `/app/orders` → bấm **Xác nhận & Điều phối** → kiểm tra dịch vụ/mã giảm giá khách chọn → chọn Shipper (hoặc để `Chờ điều phối`) → 1 bấm vừa tạo `DONGIATSAY` vừa tạo lượt `Lấy đồ tận nơi` trong `YEUCAUGIAONHAN`.
3. **Xử lý giặt – cân – trả – thu tiền:**
   - Khi Shipper mang đồ về quầy (đã bấm `Đã bàn giao về quầy`) → Quầy giặt sấy xong → mở đơn ở tab `Đang xử lý / Chờ cân` → nhập số Kg thực tế → hệ thống tự áp giá sàn & tính tổng.
   - Khách đến lấy hoặc hẹn giao trả: áp mã giảm giá / đổi điểm nếu khách yêu cầu → Thu tiền (Tiền mặt/Chuyển khoản) hoặc tạo lượt `Giao trả tận nơi` (tự động set `SoTienThuHo = 0` nếu đã thanh toán).
4. **Xử lý ngoại lệ & doanh thu phụ trong ca:**
   - Nhận tiền COD từ Shipper nộp về → vào `/app/deliveries` bấm **Thu hồi COD vào ca** (tiền mặt cộng ngay vào `SoTienTheoSo` của ca đang mở).
   - Bán món đồ trên Kệ 2hand cho khách ghé tiệm → vào `/app/overdue` tab `Kệ 2hand` → bấm **Chốt bán** → thu tiền vào ca két.
   - Xuất dùng nước giặt/giấy in K80 hoặc lập phiếu nhập chờ Chủ tiệm duyệt (`/app/inventory`).
   - Liên hệ khách có đơn tồn quá hạn & thu phí gia hạn lưu kho (`/app/overdue`).
5. **Cuối ca:** Vào `/app/shifts` kiểm đếm tiền mặt thực tế trong két → **Chốt ca thu ngân** (so sánh `SoTienTheoSo` vs `SoTienThucNhan`) → Bấm **Chấm công ra ca**.

---

## 3. Không Gian 2: Ứng Dụng Shipper (`shipper` — Mobile-First PWA)

### 3.1. Kiến trúc Giao diện Mobile-First (`ShipperMobileLayout`)
- **Top Header gọn:** Badge `EVO Shipper`, Họ tên, Trạng thái chấm công ca hiện tại (`Đang trong ca Sáng` / `Chưa chấm công` — bấm vào nhảy sang tab `Cá nhân` để check-in nhanh), nút `Cài app` (PWA), nút `Đăng xuất`.
- **Bottom Navigation cố định 4 tab (vùng chạm tối thiểu `56px`):**

| Tab | Route | Nhãn | Chức năng cốt lõi |
| :--- | :--- | :--- | :--- |
| 1 | `/shipper` | **Nhiệm vụ** | Hàng đợi giao nhận đang chạy, ưu tiên khung giờ B2B (±60p), lọc theo loại lượt & kho lượt tự nhận. |
| 2 | `/shipper/cod` | **Tiền COD** | Minh bạch tiền mặt COD đang giữ chưa nộp quầy theo từng đơn + lịch sử đã nộp quầy thành công. |
| 3 | `/shipper/history` | **Lịch sử** | Lượt đã hoàn thành & thất bại lọc theo ngày/tuần + thẻ thống kê nhanh số lượt thành công & hoa hồng tạm tính (`8.000đ/lượt`). |
| 4 | `/shipper/profile` | **Cá nhân** | Chấm công vào/ra 3 ca (`Không giữ két`) + Phiếu lương 4 thành phần theo tháng + Thông tin tài khoản. |

---

### 3.2. Luồng Trạng Thái Tách Biệt Theo 2 Loại Lượt

#### Luồng 1: Lượt `Lấy đồ tận nơi` (5 trạng thái — 1 chiều nhanh gọn)
```
[Chờ điều phối] ──(Nhận lượt / Tự nhận)──▶ [Đã nhận lượt]
      ──(Bắt đầu đi lấy)──▶ [Đang thực hiện]
      ──(Đã lấy đồ từ khách: nhập Số túi + Ghi chú tình trạng)──▶ [Đã lấy đồ]
      ──(Đã bàn giao về quầy — Shipper tự bấm hoàn tất)──▶ [Giao thành công]

Từ [Đang thực hiện] cũng có thể chuyển ──(Khách vắng/sai địa chỉ: bắt buộc chọn Lý do + Hẹn lại)──▶ [Giao thất bại]
```
- **Chi tiết từng bước trên UI Card / Detail Drawer:**
  1. **`Chờ điều phối`:** Hiển thị ở bộ lọc `Chờ nhận` (cả lượt được gán riêng cho Shipper này lẫn lượt chưa gán Shipper nào để ai rảnh tự nhận). Nút chính: **`Nhận lượt`**.
  2. **`Đã nhận lượt`:** Hiển thị tên khách / đơn vị B2B, địa chỉ, giờ hẹn, nút 1 chạm **`Gọi khách`** (`tel:`) và **`Chỉ đường`** (Google Maps TP. Huế). Nút chính: **`Bắt đầu đi lấy`**.
  3. **`Đang thực hiện` (Đang đi lấy):** Nút chính **`Đã lấy đồ từ khách`** → mở Bottom Sheet yêu cầu nhập:
     - `SoTuiNhan` (số túi/kiện đồ nhận từ khách, mặc định `1`, số nguyên `>= 1`).
     - `GhiChuBanGiao` (ghi chú nhanh bằng chip chọn nhanh + ô text, VD: `Có vết ố`, `Có đồ trắng riêng`, `Kèm chăn dày`).
     - Nút phụ **`Không lấy được`** → mở Bottom Sheet chọn `LyDoThatBai` bắt buộc (VD: `Khách không nghe máy`, `Khách vắng nhà`, `Sai địa chỉ`, `Khách đổi lịch`) + `ThoiGianHenLaiDeXuat` + ghi chú.
  4. **`Đã lấy đồ` (Đang mang về tiệm):** Thẻ đổi màu xanh dương đậm, hiển thị số túi đang mang trên xe (`2 túi`). Khi Shipper về đến cửa hàng và đặt giỏ tại quầy → bấm **`Đã bàn giao về quầy`** (xác nhận 1 chiều nhanh gọn) → chuyển trạng thái hoàn tất (`Giao thành công`), ghi `ThoiDiemBanGiaoQuay`, lưu lịch sử `LICHSUGIAONHAN` và tự động hiển thị trạng thái đã về quầy trên màn hình `Đơn giặt` của Quầy POS.

#### Luồng 2: Lượt `Giao trả tận nơi` (Kèm xác nhận COD & Lý do thất bại)
```
[Chờ điều phối] ──(Nhận lượt)──▶ [Đã nhận lượt]
      ──(Bắt đầu đi giao)──▶ [Đang thực hiện]
      ├──(Giao thành công: nếu COD > 0 hiện modal xác nhận thu đủ tiền mặt)──▶ [Giao thành công]
      └──(Giao thất bại: bắt buộc chọn Lý do + Đề xuất hẹn lại)──▶ [Giao thất bại]
```
- **Chi tiết nghiệp vụ COD trên Card & Modal:**
  - Nếu `SoTienThuHo = 0`: Badge xanh lá **`Đã thanh toán — Không thu tiền`**. Bấm **`Giao thành công`** xác nhận hoàn tất ngay.
  - Nếu `SoTienThuHo > 0`: Badge cam nổi bật **`Thu hộ COD: 145.000đ`**. Khi bấm **`Giao thành công`**, mở **Modal Xác nhận COD**: hiển thị to rõ số tiền phải thu (`145.000đ`), checkbox/nút xác nhận **`Tôi xác nhận đã thu đủ 145.000đ tiền mặt từ khách`** → hoàn tất lượt và cộng khoản này vào tab **`Tiền COD` (Đang giữ chưa nộp quầy)**.
  - Nếu bấm **`Giao thất bại`**: Bắt buộc mở Bottom Sheet chọn `LyDoThatBai` (`Khách không nghe máy`, `Khách vắng nhà`, `Khách hẹn giờ khác`, `Sai địa chỉ`, `Khách phản ánh chất lượng`) + `ThoiGianHenLaiDeXuat` + ghi chú → tự động đẩy cảnh báo về `/app/deliveries` để Quầy xử lý/hẹn lại lượt mới.

### 3.3. Quy trình Đối Soát Tiền COD (`/shipper/cod` ↔ `/app/deliveries`)
- **Phía Shipper (`/shipper/cod`):**
  - Thẻ tổng hợp đầu trang: **`Đang giữ chưa nộp quầy: 420.000đ (3 đơn)`**.
  - 2 sub-tab:
    - `Đang giữ`: Liệt kê từng đơn (Mã đơn, Tên khách, Giờ giao thành công, Số tiền COD). Kèm hướng dẫn: *"Mang tiền mặt nộp cho thu ngân quầy để xác nhận quyết toán vào ca"*.
    - `Đã nộp quầy`: Liệt kê từng đơn đã được quầy bấm thu hồi (Số tiền, Mã ca thu ngân tiếp nhận, Nhân viên quầy xác nhận, Thời điểm thu hồi).
- **Phía Quầy (`/app/deliveries`):**
  - Khi Shipper nộp tiền mặt tại quầy, Nhân viên Quầy chọn 1 đơn (hoặc chọn nhiều đơn của cùng 1 Shipper — hỗ trợ thu hồi gộp/từng đơn) và bấm **`Xác nhận thu hồi COD vào ca`**.
  - SQL ghi `TrangThaiThuHo = N'Đã nộp quầy'`, `MaCaThuHoiCOD`, `ThoiDiemThuHoiCOD`, cộng vào doanh thu tiền mặt két ca đang mở. Phía Shipper lập tức nhảy đơn sang `Đã nộp quầy`.

---

## 4. Không Gian 3: Cổng Khách Hàng (`customer` — Public Web + OTP Portal + B2B Tab + Góc 2hand)

### 4.1. Kiến trúc 6 Route Độc Lập (Xóa bỏ hoàn toàn lặp hộp tra cứu)

Header cố định thống nhất trên toàn bộ Cổng Khách hàng:
- Logo `EVO Laundry TP. Huế` → `/`
- Menu ngang (Desktop) / Drawer (Mobile): `Bảng giá` (`/prices`), `Tra cứu đơn` (`/track`), `Góc 2hand` (`/2hand`), `Đặt lịch` (`/book`)
- Góc phải: Nút **`Tài khoản OTP`** (`/account`) — nếu đã đăng nhập OTP sẽ hiển thị tên khách + chấm xanh + số điểm hiện tại (VD: `Nguyễn An · 320đ`). *(Ở mode `all`, giữ thêm link nhỏ `Cổng Nhân viên` → `/login`).*

| Route | Trang | Mô tả & Luồng tương tác |
| :--- | :--- | :--- |
| `/` | **Trang chủ Giới thiệu** | (1) **Hero:** Thông điệp giặt sấy Huế 3 ca (`07:00–22:00`), phí giao nhận `20.000đ/lượt`, điểm đánh giá trung bình, CTA `Đặt lịch lấy đồ ngay` → `/book` & `Xem bảng giá` → `/prices`. Bên cạnh là **Hộp Tra cứu nhanh** — khi nhập mã & bấm Tra cứu sẽ `navigate('/track/' + code)` (KHÔNG nhúng `CustomerPortalPage` ở cuối trang nữa).<br>(2) **Quy trình 4 bước** (Gửi đồ → Giặt sấy & cân sau giặt → Là hơi & đóng gói → Tra cứu QR & nhận đồ).<br>(3) **Teaser Ưu đãi & Góc 2hand** (hiển thị tối đa 3 voucher nổi bật + 3 món đồ đang rao bán trên Kệ 2hand với link xem thêm).<br>(4) **Đánh giá thực tế từ khách hàng Huế** (6 đánh giá mới nhất).<br>(5) **Footer** (Địa chỉ 42 Lê Lợi, khu vực phục vụ TP. Huế, hotline). |
| `/prices` | **Bảng giá & Ưu đãi** | (1) **3 nhóm dịch vụ** (`Áo quần - Kg`, `Chăn ga - Kg`, `Là hơi - Chiếc`) kèm chú thích giá sàn tối thiểu & nút **`Chọn đặt lịch`** (chuyển sang `/book` với dịch vụ đã tick sẵn).<br>(2) **Ưu đãi đang mở** (`KHUYENMAI`) kèm điều kiện khung giờ/đơn tối thiểu & nút **`Dùng mã này đặt lịch`** (chuyển sang `/book` và tự động validate sẵn mã). |
| `/track` & `/track/:maTraCuu` | **Tra cứu đơn bảo mật (QR)** | - Tra cứu theo `MaTraCuu` (ẩn PII: chỉ hiện tên viết tắt/che SĐT).<br>- **Timeline tiến độ trực quan 5 mốc:** `Đã tiếp nhận` → `Đang giặt sấy` → `Đã cân & tính tiền` → `Chờ trả / Đang giao` → `Hoàn tất` (nếu có lượt Shipper lấy/giao đồ, hiển thị kèm trạng thái Shipper hiện tại).<br>- **Bảng chi tiết dịch vụ:** Khối lượng cân thực tế, đơn giá, giá sàn, giảm giá voucher, đổi điểm, phí giao nhận, tổng phải thu & trạng thái thanh toán.<br>- **Cảnh báo lưu kho thông minh:** Nếu đơn chưa lấy quá 10 ngày/30 ngày → hiện banner đếm ngày lưu kho & phí phát sinh + 2 nút hành động: **`Yêu cầu gia hạn lưu kho`** và **`Đặt giao trả tận nơi (20.000đ)`**.<br>- **Đánh giá dịch vụ:** Khi đơn đã hoàn tất & chưa đánh giá → hiện khối **`Gửi đánh giá 1–5 sao`** (chọn sao, chọn thẻ nhận xét nhanh, nhập góp ý). |
| `/book` | **Đặt lịch lấy đồ tận nơi** | - **Tự động điền thông tin (OTP-aware):** Nếu khách đã đăng nhập OTP, tự điền sẵn `HoTen`, `SoDienThoai` và dropdown chọn nhanh từ **Sổ địa chỉ TP. Huế** (mặc định địa chỉ chính).<br>- **3 bước gọn trên 1 màn hình (kèm Tóm tắt bên phải):**<br>  1. Chọn dịch vụ (`Chiếc` chỉnh số lượng `>=1`, `Kg` ghi rõ *"Cân chính xác sau khi giặt sấy"*).<br>  2. Chọn hoặc nhập Mã khuyến mãi (validate trực tiếp qua `POST /api/portal/promos/validate`).<br>  3. Nhập/chọn Địa chỉ TP. Huế, Thời gian hẹn lấy & Ghi chú.<br>- Sau khi gửi thành công → hiển thị thẻ xác nhận Mã đặt lịch (`MaDatLich`) + nút **`Theo dõi lịch đặt`** (vào `/account?tab=bookings` nếu đã login OTP). |
| `/2hand` | **Góc Thanh lý 2hand** | - Trang công khai hiển thị danh sách món đồ tồn > 365 ngày đã qua **Cổng pháp lý 3 điều kiện** và được **Chủ tiệm duyệt niêm yết bán thanh lý**.<br>- **Bảo vệ quyền riêng tư tuyệt đối (Zero PII):** KHÔNG hiển thị tên, SĐT, địa chỉ hay mã đơn gốc của chủ đồ cũ. Chỉ hiển thị: `MaThanhLy` (Mã món 2hand), `TieuDeCongKhai` (VD: *"Áo khoác dạ dáng dài size M — Đã giặt hấp sạch thơm"*), `TinhTrangDo` (VD: *"Còn mới ~90%"*), `MoTaDoTon`, `GiaThanhLy` (giá bán thanh lý), `TrangThaiKe2Hand` (`Đang bán tại tiệm` / `Đã bán`), `NgayNiemYet`.<br>- Bộ lọc: `Đang bán` / `Đã bán` + tìm theo từ khóa.<br>- CTA trên từng món `Đang bán`: Thông báo *"Món đồ đã được giặt sấy sạch thơm & kiểm duyệt pháp lý lưu kho > 1 năm. Quý khách vui lòng ghé trực tiếp EVO Laundry (42 Lê Lợi, TP. Huế) hoặc gọi Hotline để kiểm tra & mua trực tiếp tại quầy."* (Nút 1 chạm `Gọi giữ món` `tel:0905123456`). |
| `/account` | **Trung tâm Thành viên (OTP)** | **Bước 1 — Đăng nhập OTP:** Nhập SĐT → Nhận OTP 6 số (5 phút, tối đa 5 lần sai; môi trường dev hiển thị demoOtp) → JWT `VaiTro: 'Khách hàng'`.<br>**Bước 2 — Không gian Thành viên gồm 3 tab (B2C) + 1 tab tự động (B2B):**<br>• **Tab 1 — Điểm & Sổ địa chỉ:** Thẻ tổng điểm tích lũy (`DiemTichLuy`, quy đổi `100 điểm = 1.000đ` — **KHÔNG có ví/hạng/gói tháng**), cập nhật Họ tên, quản lý **Sổ địa chỉ TP. Huế** (`SODIACHIKHACHHANG`: Thêm/Sửa/Xóa/Đặt mặc định).<br>• **Tab 2 — Lịch đặt Online của tôi:** Danh sách `DATLICHONLINE` theo SĐT của khách; hiển thị trạng thái (`Chờ xác nhận`, `Đã xác nhận` kèm link nhảy thẳng sang `/track/:maTraCuu` của đơn đã tạo, `Đã hủy`); cho phép khách bấm **`Hủy lịch đặt`** (kèm lý do) khi trạng thái còn là `Chờ xác nhận`.<br>• **Tab 3 — Đơn giặt của tôi:** Tách bộ lọc `Đang xử lý` vs `Hoàn tất / Đã hủy`; mỗi đơn có nút **`Xem tiến độ`** (`/track/:maTraCuu`), cảnh báo nếu đang tồn kho quá hạn, và nút **`Đặt lại nhanh (Re-book)`** (nhảy sang `/book` với đúng danh sách dịch vụ của đơn cũ).<br>• **Tab 4 — Doanh nghiệp B2B** *(Chỉ hiện tự động nếu khách là đối tác có hợp đồng `HOPDONGB2B`)*: Hiển thị thông tin hợp đồng (`SoHopDong`, `TenDonVi`, `TyLeChietKhau`, `ChuKyDoiSoat`, `KhungGioCoDinh`), thanh tiến độ **Dư nợ hiện tại / Hạn mức công nợ (`HanMucCongNo`)**, danh sách đơn lô B2B trong kỳ, và danh sách **Bảng kê đối soát công nợ** (`BANGKECONGNOB2B`) kèm nút **Xem chi tiết / In đối soát A4**. |

---

## 5. Thiết Kế Nâng Cấp: Trung Tâm Vòng Đời Đồ Tồn 3 Lớp & Kệ Thanh Lý 2hand

Phân hệ `/app/overdue` được nâng cấp từ bảng phẳng thành quy trình khép kín kết nối **Quầy ↔ Chủ tiệm ↔ Khách hàng**:

### 5.1. Phễu 3 Tầng Rủi Ro (3-Tier Overdue Funnel)
Đầu trang hiển thị 4 thẻ lọc phễu trực quan kèm bộ đếm thực tế:
1. **Tầng 1 — Nhắc nhận đồ (`10–30 ngày`, Miễn phí lưu kho):**
   - Mục tiêu: Trả đồ sớm, giải phóng kho.
   - Thao tác nhanh cho Quầy: Gán/sửa **`Vị trí kệ`** (`DONGIATSAY.ViTriKeLuuKho`, VD: `Kệ A2-04`) để tìm túi đồ trong 5 giây; nút **`Sao chép tin nhắn nhắc khách`** (sinh sẵn mẫu tin Zalo/SMS kèm tên khách, mã đơn, link `/track/:maTraCuu`, số ngày tồn); nút **`Ghi nhận liên hệ`** (gọi điện/Zalo/SMS).
2. **Tầng 2 — Lưu kho tính phí (`31–365 ngày`, `5.000đ/tuần`):**
   - Hiển thị đồng hồ số ngày tồn, phí lưu kho ước tính/đã thu, **Badge nổi bật nếu có yêu cầu Gia hạn từ Customer Portal đang `Chờ thanh toán`**.
   - Hiển thị **Thanh tiến độ pháp lý 3 ngày liên hệ:** `[●●○] 2/3 ngày liên hệ khác nhau` (tính `COUNT(DISTINCT CAST(ThoiDiem AS DATE))` trong `NHATKYTHAOTAC` cho `HanhDong = N'LIEN_HE_QUA_HAN'`).
   - Thao tác: Ghi nhận liên hệ (có lựa chọn `Khách xác nhận bỏ đồ`), Tạo phiếu gia hạn tại quầy, Xác nhận thu tiền phiếu gia hạn từ Portal (`Tiền mặt` gắn ca / `Chuyển khoản`).
3. **Tầng 3 — Cổng Pháp Lý Thanh Lý (`> 365 ngày`):**
   - Mỗi đơn hiển thị rõ **3 dấu kiểm tra pháp lý (Compliance Gate)** lấy trực tiếp từ View SQL:
     - `[✓ / ✗]` Lưu tiệm `> 365 ngày`
     - `[✓ / ✗]` Đã hết hạn mọi phiếu gia hạn lưu kho
     - `[✓ / ✗]` Đủ `≥ 3 ngày liên hệ khác nhau` (hoặc `Khách đã xác nhận bỏ đồ`)
   - Chỉ khi đạt đủ 3 điều kiện và người thao tác là **`Chủ tiệm`**, nút **`Xử lý thanh lý`** mới mở khóa:
     - Chọn **`Đưa lên Kệ 2hand (Bán thanh lý)`:** Nhập `TieuDeCongKhai` (không chứa thông tin chủ cũ), `TinhTrangDo`, `MoTaDoTon`, `GiaThanhLy` (`> 0`). Lưu vào `THANHLYDOTON` với `TrangThaiKe2Hand = N'Đang bán'` → lập tức hiển thị công khai trên `/2hand` và tab `Kệ 2hand` tại quầy! *(Chưa cộng tiền vào két/P&L cho đến khi bán thực tế).*
     - Chọn **`Từ thiện`** hoặc **`Tiêu hủy`:** `GiaThanhLy = 0`, `TrangThaiKe2Hand = N'Không bán'`, chốt biên bản & hỗ trợ **In biên bản thanh lý A4**.
4. **Tab 4 — Kệ Thanh lý 2hand & Sổ Biên bản:**
   - Quản lý các món `Đang bán` trên Kệ 2hand:
     - Quầy hoặc Chủ tiệm bấm **`Chốt bán cho khách`** → chọn `PhuongThucThanhToan` (`Tiền mặt` gắn `MaCaLamViec` đang mở hoặc `Chuyển khoản`), có thể điều chỉnh giá bán thực tế (nếu Chủ tiệm cho phép) → đổi `TrangThaiKe2Hand = N'Đã bán'`, ghi `ThoiDiemBan` → **lúc này mới cộng vào `SoTienTheoSo` của ca két (nếu tiền mặt) và Doanh thu bán thanh lý trong `vw_BaoCaoPnLThang`!**
     - Chủ tiệm có quyền **Gỡ khỏi Kệ / Chuyển sang Từ thiện hoặc Tiêu hủy** nếu món đồ rao lâu không bán được.
   - Sổ biên bản `Đã bán` / `Từ thiện` / `Tiêu hủy` kèm tổng tiền thu hồi & nút In biên bản.

---

## 6. Thiết Kế Mở Rộng CSDL SQL Server (26 Bảng → 28 Bảng Chuẩn BCNF)

> **Nguyên tắc:** Mọi thay đổi thực hiện qua script cập nhật/migration T-SQL có `TRANSACTION`, giữ **100% chuẩn BCNF**, không thêm cột dẫn xuất trên bảng nguồn, cập nhật đồng bộ `database/01`–`07`, `docs/SCHEMA_26_TABLES_REPORT.md` (nâng lên 28 bảng) và các test verification SQL.

### 6.1. Bổ sung 2 bảng vật lý mới (Đạt chuẩn BCNF)

#### Bảng 27: `LICHSUGIAONHAN` — Nhật ký chuyển trạng thái giao nhận
- **Mục đích:** Truy vết đầy đủ hành trình 2 chiều của Shipper (`Chờ điều phối → Đã nhận lượt → Đang thực hiện → Đã lấy đồ → Giao thành công` hoặc nhiều lần `Giao thất bại` kèm lý do từng lần) mà không phá 1NF/BCNF trên `YEUCAUGIAONHAN`.
- **Cấu trúc cột:**
  - `MaLichSuGiaoNhan BIGINT IDENTITY(1,1) PRIMARY KEY`
  - `MaYeuCauGiaoNhan VARCHAR(20) NOT NULL FOREIGN KEY REFERENCES dbo.YEUCAUGIAONHAN(MaYeuCauGiaoNhan)`
  - `TrangThaiTruoc NVARCHAR(30) NULL`
  - `TrangThaiSau NVARCHAR(30) NOT NULL`
  - `LyDo NVARCHAR(255) NULL` *(bắt buộc khi `TrangThaiSau = N'Giao thất bại'`)*
  - `GhiChu NVARCHAR(255) NULL`
  - `MaNhanVienThucHien VARCHAR(20) NOT NULL FOREIGN KEY REFERENCES dbo.NHANVIEN(MaNhanVien)`
  - `ThoiDiemCapNhat DATETIME2(0) NOT NULL DEFAULT SYSDATETIME()`
- **Index:** `IX_LICHSUGIAONHAN_YeuCau_ThoiDiem (MaYeuCauGiaoNhan, ThoiDiemCapNhat DESC)`.

#### Bảng 28: `SODIACHIKHACHHANG` — Sổ địa chỉ TP. Huế của khách hàng
- **Mục đích:** Cho phép khách đã xác thực OTP lưu nhiều địa chỉ giao nhận tại TP. Huế (Nhà riêng, KTX, Cơ quan...) và tự động điền khi đặt lịch `/book`.
- **Cấu trúc cột:**
  - `MaDiaChi VARCHAR(20) PRIMARY KEY`
  - `MaKhachHang VARCHAR(20) NOT NULL FOREIGN KEY REFERENCES dbo.KHACHHANG(MaKhachHang)`
  - `NhanDiaChi NVARCHAR(50) NOT NULL` *(VD: `N'Nhà riêng'`, `N'Cơ quan'`, `N'KTX'`)*
  - `DiaChiChiTiet NVARCHAR(255) NOT NULL`
  - `GhiChuDiaChi NVARCHAR(255) NULL`
  - `LaMacDinh BIT NOT NULL DEFAULT 0`
  - `NgayTao DATETIME2(0) NOT NULL DEFAULT SYSDATETIME()`
- **Filtered Unique Index (chống 2 địa chỉ mặc định cùng lúc):**
  - `CREATE UNIQUE INDEX UX_SODIACHI_MacDinh ON dbo.SODIACHIKHACHHANG(MaKhachHang) WHERE LaMacDinh = 1;`

### 6.2. Cập nhật cột & ràng buộc trên 4 bảng hiện có (Giữ nguyên chuẩn BCNF)

1. **`YEUCAUGIAONHAN`:**
   - Mở rộng `CHECK` của `TrangThaiGiaoNhan` thành: `(N'Chờ điều phối', N'Đã nhận lượt', N'Đang thực hiện', N'Đã lấy đồ', N'Giao thành công', N'Giao thất bại', N'Đã hủy')`.
   - Thêm ràng buộc: `CHECK (TrangThaiGiaoNhan <> N'Đã lấy đồ' OR LoaiLuot = N'Lấy đồ tận nơi')`.
   - Thêm các cột nghiệp vụ:
     - `SoTuiNhan INT NULL CHECK (SoTuiNhan IS NULL OR SoTuiNhan >= 1)` *(ghi nhận khi lấy đồ)*
     - `GhiChuBanGiao NVARCHAR(255) NULL` *(tình trạng túi đồ lúc lấy/giao)*
     - `LyDoThatBai NVARCHAR(255) NULL` *(bắt buộc khi `TrangThaiGiaoNhan = N'Giao thất bại'`)*
     - `ThoiGianHenLaiDeXuat DATETIME2(0) NULL`
     - `ThoiDiemLayDo DATETIME2(0) NULL`
     - `ThoiDiemBanGiaoQuay DATETIME2(0) NULL`
     - `MaCaThuHoiCOD VARCHAR(20) NULL FOREIGN KEY REFERENCES dbo.CALAMVIEC(MaCaLamViec)`
     - `ThoiDiemThuHoiCOD DATETIME2(0) NULL`
2. **`DONGIATSAY`:**
   - Thêm cột `ViTriKeLuuKho NVARCHAR(30) NULL` *(VD: `N'Kệ A2-04'`, dùng để định vị túi đồ tại cửa hàng & khu vực lưu kho quá hạn)*.
3. **`THANHLYDOTON`:**
   - Hỗ trợ vòng đời **Kệ Thanh lý 2hand công khai**:
     - `TieuDeCongKhai NVARCHAR(150) NULL` *(tiêu đề hiển thị trên `/2hand`, tuyệt đối không chứa PII chủ cũ)*
     - `TinhTrangDo NVARCHAR(100) NULL` *(VD: `N'Đã giặt hấp sạch, còn mới ~90%'`)*
     - `TrangThaiKe2Hand NVARCHAR(20) NOT NULL DEFAULT N'Không bán' CHECK (TrangThaiKe2Hand IN (N'Đang bán', N'Đã bán', N'Không bán'))`
     - `ThoiDiemBan DATETIME2(0) NULL`
     - Ràng buộc nhất quán:
       - Nếu `HinhThucXuLy <> N'Bán thanh lý'` → `TrangThaiKe2Hand = N'Không bán' AND GiaThanhLy = 0 AND MaCaLamViec IS NULL`.
       - Nếu `HinhThucXuLy = N'Bán thanh lý'` → `GiaThanhLy > 0 AND TrangThaiKe2Hand IN (N'Đang bán', N'Đã bán')`.
       - Chỉ gắn `PhuongThucThanhToan`, `MaCaLamViec` (nếu tiền mặt) và `ThoiDiemBan` khi `TrangThaiKe2Hand = N'Đã bán'`.
   - **Cập nhật View P&L & Ca thu ngân (`vw_BaoCaoPnLThang`, `fn_TinhTienMatTheoSoCa` / `sp_ChotCaLamViec`):**
     - Doanh thu bán thanh lý và tiền mặt két ca chỉ tính các bản ghi `THANHLYDOTON` có `TrangThaiKe2Hand = N'Đã bán'` (theo `ThoiDiemBan` / `MaCaLamViec`), tránh tính doanh thu ảo khi món mới chỉ đang niêm yết trên Kệ 2hand!
4. **`DATLICHONLINE`:**
   - Thêm cột `LyDoHuy NVARCHAR(255) NULL` và `NguoiHuy NVARCHAR(20) NULL CHECK (NguoiHuy IS NULL OR NguoiHuy IN (N'Khách hàng', N'Nhân viên'))` để phân biệt khách tự hủy trên `/account` với nhân viên hủy tại quầy.

### 6.3. Stored Procedures & Views mới / cần cập nhật
- `sp_CapNhatTrangThaiGiaoNhan` *(cập nhật)*: Hỗ trợ 2 nhánh luồng (`Lấy đồ tận nơi` qua bước `Đã lấy đồ` với `SoTuiNhan`, `GhiChuBanGiao`, tự chốt `ThoiDiemBanGiaoQuay`; `Giao trả tận nơi` xác nhận COD hoặc bắt buộc `LyDoThatBai` khi thất bại); tự động ghi 1 dòng vào `LICHSUGIAONHAN` và cho phép Shipper tự nhận lượt đang `Chờ điều phối` chưa gán ai (`UPDLOCK, HOLDLOCK` chống 2 Shipper nhận trùng 1 lượt!).
- `sp_ThuHoiCODShipper` *(cập nhật)*: Ghi `MaCaThuHoiCOD`, `ThoiDiemThuHoiCOD`, kiểm tra ca két đang mở, cộng vào sổ tiền mặt ca hiện tại.
- `sp_NiemYetThanhLyDoTon` *(cập nhật từ `sp_ThanhLyDoTon`)*: Kiểm tra đủ 3 điều kiện pháp lý; nếu `Bán thanh lý` thì tạo bản ghi với `TrangThaiKe2Hand = N'Đang bán'`, `TieuDeCongKhai`, `TinhTrangDo`; nếu `Từ thiện`/`Tiêu hủy` thì chốt `Không bán`.
- `sp_ChotBanKe2Hand` *(mới)*: Cho phép Quầy/Chủ tiệm chốt bán món đang ở `TrangThaiKe2Hand = N'Đang bán'` (`UPDLOCK, HOLDLOCK` chống bán trùng 2 lần), ghi `PhuongThucThanhToan`, `MaCaLamViec` (nếu tiền mặt), `ThoiDiemBan`, chuyển `Đã bán`.
- `sp_HuyDatLichOnlineKhachHang` *(mới)*: Kiểm tra quyền sở hữu `SoDienThoai` của JWT Khách hàng (anti-IDOR) và chỉ cho hủy khi `TrangThai = N'Chờ xác nhận'`.
- `vw_Ke2HandCongKhai` *(mới)*: Chỉ chọn các cột an toàn công khai (`MaThanhLy`, `TieuDeCongKhai`, `TinhTrangDo`, `MoTaDoTon`, `GiaThanhLy`, `TrangThaiKe2Hand`, `NgayXuLy`, `ThoiDiemBan`), **tuyệt đối không lộ `MaDonGiat`, `MaKhachHang`, `HoTen`, `SoDienThoai`**.
- `vw_DonGiatQuaHan_3Lop` *(cập nhật từ `vw_CanhBaoDoTonQuaHan`)*: Trả thêm `TangRuiRo` (`1`, `2`, `3`), `ViTriKeLuuKho`, `SoNgayLienHeKhacNhau`, `DaXacNhanBoDo`, `CoGiaHanChoThu`, `DuDieuKienThanhLy` (3 cờ boolean tách biệt cho UI Compliance Gate).
- `06_security_roles.sql`: Cập nhật quyền `SELECT`/`EXEC` tương ứng cho 3 database roles (`rl_ChuTiem`, `rl_NhanVienQuay`, `rl_Shipper`).

---

## 7. Thiết Kế Mở Rộng Backend API (`backend/src`)

### 7.1. Cụm Delivery & Shipper (`/api/deliveries`)
- `GET /api/deliveries`: Hỗ trợ thêm query `loaiLuot` (`Lấy đồ tận nơi` | `Giao trả tận nơi`), `scope` (`mine` | `pool` cho lượt `Chờ điều phối` chưa gán để Shipper tự nhận), `codStatus` (`pending` | `settled` cho tab Tiền COD), `fromDate`/`toDate` (cho tab Lịch sử & thống kê hoa hồng).
- `GET /api/deliveries/:maYeuCau/timeline` *(mới)*: Trả danh sách `LICHSUGIAONHAN` (RBAC: Chủ tiệm, Quầy, hoặc chính Shipper phụ trách).
- `POST /api/deliveries/:maYeuCau/claim` *(mới — Shipper)*: Shipper tự nhận lượt chưa gán (`Chờ điều phối` → `Đã nhận lượt`, xử lý tranh chấp đồng thời bằng `UPDLOCK, HOLDLOCK`).
- `PATCH /api/deliveries/:maYeuCau/status` *(cập nhật)*: Nhận thêm `soTuiNhan`, `ghiChuBanGiao`, `lyDoThatBai`, `thoiGianHenLaiDeXuat`, `xacNhanDaThuCOD`. Validate chặt:
  - Chuyển sang `Đã lấy đồ`: chỉ cho `Lấy đồ tận nơi`, `soTuiNhan >= 1`.
  - Chuyển sang `Giao thất bại`: bắt buộc `lyDoThatBai` không rỗng.
  - Chuyển sang `Giao thành công` cho lượt `Giao trả tận nơi` có `SoTienThuHo > 0`: bắt buộc `xacNhanDaThuCOD === true`.
- `POST /api/deliveries/:maYeuCau/settle-cod` *(cập nhật)* & `POST /api/deliveries/settle-cod-batch` *(mới — Quầy/Chủ tiệm)*: Thu hồi COD 1 đơn hoặc gộp nhiều đơn của cùng 1 Shipper vào ca két đang mở.

### 7.2. Cụm Overdue & Kệ 2hand (`/api/overdue` & `/api/portal/2hand`)
- `PATCH /api/orders/:maDonGiat/shelf` *(mới — Quầy/Chủ tiệm)*: Gán/cập nhật `ViTriKeLuuKho`.
- `POST /api/overdue/:maDonGiat/clear` *(cập nhật — Chỉ Chủ tiệm)*: Nhận thêm `tieuDeCongKhai`, `tinhTrangDo` khi `hinhThucXuLy === 'Bán thanh lý'` (tạo món `Đang bán` trên Kệ 2hand).
- `POST /api/overdue/clearances/:maThanhLy/sell` *(mới — Quầy/Chủ tiệm)*: Chốt bán món đang trên Kệ 2hand (gắn `phuongThucThanhToan`, `maCaLamViec`).
- `PATCH /api/overdue/clearances/:maThanhLy/withdraw` *(mới — Chỉ Chủ tiệm)*: Gỡ món khỏi Kệ 2hand để chuyển sang `Từ thiện` hoặc `Tiêu hủy`.
- `GET /api/portal/2hand` *(mới — Công khai, rate-limit)*: Đọc từ `vw_Ke2HandCongKhai`, hỗ trợ lọc `status=Đang bán|Đã bán` và `search`.

### 7.3. Cụm Customer Portal & B2B Partner (`/api/portal`)
- `GET /api/portal/me` *(cập nhật — JWT Khách hàng)*: Trả về đầy đủ trong 1 payload sạch:
  - `profile`: `MaKhachHang`, `HoTen`, `SoDienThoai`, `LoaiKhachHang`, `DiemTichLuy`, `GiaTriDoiToiDa`
  - `addresses`: danh sách `SODIACHIKHACHHANG`
  - `bookings`: danh sách `DATLICHONLINE` theo SĐT của khách (kèm `MaTraCuu` của đơn đã tạo nếu `Đã xác nhận`)
  - `orders`: danh sách đơn giặt của khách (kèm trạng thái quá hạn & danh sách dịch vụ để hỗ trợ `Re-book`)
  - `b2b`: `null` nếu là khách cá nhân; nếu SĐT khớp `HOPDONGB2B` thì trả về `{ contracts, currentDebt, statementsSummary }` (anti-IDOR chặt theo `MaKhachHang` / `SoDienThoai` từ JWT!).
- `PATCH /api/portal/me/profile` *(mới — JWT Khách hàng)*: Cập nhật `HoTen`.
- `GET/POST/PATCH/DELETE /api/portal/me/addresses` *(mới — JWT Khách hàng)*: CRUD Sổ địa chỉ TP. Huế & đặt mặc định.
- `POST /api/portal/me/bookings/:maDatLich/cancel` *(mới — JWT Khách hàng)*: Tự hủy lịch đặt khi còn `Chờ xác nhận` (anti-IDOR kiểm tra đúng SĐT).
- `POST /api/portal/track/:maTraCuu/request-delivery` *(mới — Công khai theo token `MaTraCuu`)*: Cho phép khách có đơn tồn/chờ trả bấm hẹn giao trả tận nơi (`20.000đ`) tạo yêu cầu `Giao trả tận nơi` chờ quầy điều phối.
- `GET /api/portal/me/b2b/statements/:maBangKe` *(mới — JWT Khách hàng B2B)*: Xem chi tiết bảng kê A4 của chính hợp đồng mình sở hữu (anti-IDOR bắt buộc).

---

## 8. Kế Hoạch Triển Khai Theo Phase (Dành Cho Codex)

Thực thi tuần tự, mỗi phase phải pass kiểm tra tự động trước khi chuyển phase kế tiếp:

### Phase 1 — Cơ Sở Dữ Liệu SQL Server (26 → 28 Bảng Chuẩn BCNF)
1. Cập nhật `database/01_create_database_and_tables.sql` (thêm `LICHSUGIAONHAN`, `SODIACHIKHACHHANG`, thêm cột & constraint mới trên `YEUCAUGIAONHAN`, `DONGIATSAY`, `THANHLYDOTON`, `DATLICHONLINE`).
2. Cập nhật `database/02_functions.sql`, `database/03_views.sql` (`vw_Ke2HandCongKhai`, `vw_DonGiatQuaHan_3Lop`, cập nhật `vw_BaoCaoPnLThang` chỉ tính `THANHLYDOTON.TrangThaiKe2Hand = N'Đã bán'`), `database/04_triggers.sql`, `database/05_stored_procedures.sql`, `database/06_security_roles.sql`.
3. Cập nhật `database/07_seed_data.sql` với dữ liệu mẫu TP. Huế cho: sổ địa chỉ khách, timeline giao nhận có cả đơn đang lấy/giao thất bại/COD chưa nộp, vị trí kệ lưu kho, và 4–5 món đồ trên Kệ 2hand (`Đang bán` & `Đã bán`).
4. Chạy `database/setup_db.ps1` + `database/test_bcnf.sql` + `database/test_verification.sql` (mở rộng test case cho Kệ 2hand, Shipper claim concurrency, và B2B Portal anti-IDOR).

### Phase 2 — Backend API (`backend/src`)
1. Cập nhật & thêm các controller/routes theo Mục 7 (`delivery`, `overdue`, `order`, `portal`, `portalAuth`).
2. Bảo đảm mọi mutation nội bộ đều set `SESSION_CONTEXT(N'MaNhanVien')`, mọi endpoint Customer Portal kiểm tra anti-IDOR nghiêm ngặt từ JWT `MaKhachHang` / `SoDienThoai`, và `GET /api/portal/2hand` không bao giờ trả PII.
3. Chạy test suite API (unit/integration) & kiểm tra mã lỗi HTTP chuẩn (`400`, `401`, `403`, `404`, `409`).

### Phase 3 — Frontend: Không Gian Nội Bộ Thống Nhất (`staff`)
1. Refactor `frontend/src/config/appTarget.js` sang 3 target chính (`staff`, `shipper`, `customer`, kèm `all`) và cấu hình build/env tương ứng.
2. Xây dựng `StaffLayout.jsx` thay cho `AppLayout.jsx` cũ:
   - Bỏ hoàn toàn switcher `Quản trị | Quầy POS`.
   - Top Nav ngang phân 5 nhóm dropdown có keyboard navigation & accessibility đầy đủ + Mobile Drawer đồng bộ.
   - Smart Banner 1 chạm nhắc Chấm công / Mở ca cho Nhân viên quầy.
3. Gộp & hợp nhất các màn hình từng bị lặp tại `/app/*`:
   - `/app/orders`: tích hợp tab `Đặt lịch Online` (badge chờ duyệt + modal xác nhận tạo đơn & gán shipper 1 bước) + gán vị trí kệ lưu kho.
   - `/app/deliveries`: hiển thị timeline `LICHSUGIAONHAN`, xử lý lượt `Giao thất bại` + thu hồi COD 1 đơn / nhiều đơn.
   - `/app/shifts`: gộp `PosShiftsPage` + `OwnerShiftsPage` theo tab RBAC.
   - `/app/inventory`: gộp `PosInventoryPage` + `OwnerInventoryPage` theo tab RBAC.
   - `/app/overdue`: xây mới **Trung tâm Vòng đời Đồ tồn 3 Lớp + Kệ 2hand** (Phễu 3 tầng, Compliance Gate 3 tick, Copy mẫu tin nhắc khách, Niêm yết & Chốt bán Kệ 2hand, In biên bản).
   - `/app/incidents`: tách thành màn hình riêng trong nhóm `Kho & Ngoại lệ`.
   - Xóa các file trang trùng lặp không còn dùng sau khi gộp.

### Phase 4 — Frontend: App Shipper PWA (`shipper`)
1. Nâng cấp `ShipperMobileLayout.jsx` lên **4 tab Bottom Navigation** (`Nhiệm vụ`, `Tiền COD`, `Lịch sử`, `Cá nhân`) + trạng thái chấm công trên Header.
2. Thiết kế lại `ShipperTasksPage.jsx`: bộ lọc `Tất cả` / `Lấy đồ` / `Giao trả` / `Chờ nhận`, tách luồng UI rõ ràng giữa `Lấy đồ tận nơi` (Bottom Sheet nhập số túi + tình trạng + nút bàn giao về quầy) và `Giao trả tận nơi` (Modal xác nhận thu đủ COD / Bottom Sheet lý do thất bại & hẹn lại).
3. Xây mới `ShipperCodPage.jsx` (`Đang giữ` vs `Đã nộp quầy`) và `ShipperHistoryPage.jsx` (lịch sử theo ngày + thống kê hoa hồng `8.000đ/lượt`).
4. Tái sử dụng & tinh gọn `StaffAttendancePage.jsx` cho tab `Cá nhân` mobile-friendly.

### Phase 5 — Frontend: Cổng Khách Hàng (`customer`)
1. Tách `CustomerLandingPage` + `CustomerPortalPage` thành `CustomerLayout.jsx` + 6 route sạch (`/`, `/prices`, `/track` & `/track/:maTraCuu`, `/book`, `/2hand`, `/account`).
2. Xây mới trang `/2hand` (Góc Thanh lý 2hand công khai, Zero PII).
3. Nâng cấp `/book` (tự động điền từ OTP + Sổ địa chỉ TP. Huế, nhận pre-selected service/promo từ `/prices` hoặc `Re-book` từ `/account`).
4. Nâng cấp `/track/:maTraCuu` (timeline 5 mốc, trạng thái Shipper, cảnh báo lưu kho + gia hạn + đặt giao trả, đánh giá 1–5 sao).
5. Nâng cấp `/account` thành 3 tab B2C (`Điểm & Sổ địa chỉ`, `Lịch đặt Online` có tự hủy, `Đơn giặt của tôi` có Re-book) + **Tab 4 `Doanh nghiệp B2B`** tự động hiển thị cho đối tác B2B (Hợp đồng, Hạn mức công nợ, Bảng kê đối soát A4).

### Phase 6 — Kiểm Chứng Toàn Hệ Thống (Verification & Acceptance Criteria)
- **Kiểm tra không trùng lặp:** Chủ tiệm đăng nhập `/app/dashboard` không còn thấy switcher `Quản trị | Quầy POS`; mọi phân hệ chỉ xuất hiện đúng 1 lần trên menu dropdown.
- **Kiểm tra RBAC:** Nhân viên quầy truy cập thẳng `/app/dashboard`, `/app/finance`, `/app/services`, `/app/staff` bị chặn và chuyển về `/app/orders`; API trả `403`.
- **Kiểm tra E2E Luồng Shipper 2 chiều & COD:**
  1. Khách đặt lịch trên `/book` → xuất hiện badge ở tab `Đặt lịch Online` trong `/app/orders`.
  2. Quầy xác nhận tạo đơn & để `Chờ điều phối` → Shipper tự nhận ở tab `Nhiệm vụ > Chờ nhận` → đi lấy → nhập `2 túi` → bấm `Đã bàn giao về quầy`.
  3. Quầy cân Kg, tạo lượt `Giao trả tận nơi` có COD → Shipper giao thành công (xác nhận COD) → khoản tiền hiện ở tab `Tiền COD > Đang giữ` → Quầy bấm `Thu hồi COD vào ca` → tiền cộng vào `SoTienTheoSo` két ca và bên Shipper chuyển sang `Đã nộp quầy`.
  4. Thử bấm `Giao thất bại` không nhập lý do → bị chặn cả FE lẫn BE/SQL.
- **Kiểm tra E2E Đồ quá hạn & Góc 2hand:**
  1. Đơn < 365 ngày hoặc < 3 ngày liên hệ khác nhau → Compliance Gate báo đỏ, nút Thanh lý bị khóa (cả UI & SQL).
  2. Đơn đạt đủ 3 điều kiện → Chủ tiệm duyệt đưa lên Kệ 2hand (`Đang bán`) → món xuất hiện trên `/2hand` không lộ bất kỳ PII chủ cũ nào; P&L tháng **chưa** cộng doanh thu.
  3. Quầy chốt bán món 2hand (Tiền mặt gắn ca) → `/2hand` đổi trạng thái `Đã bán`, tiền mặt cộng vào két ca và P&L tháng tăng tương ứng.
- **Kiểm tra Customer OTP & B2B Tab:**
  1. Khách B2C đăng nhập OTP → thấy 3 tab (không thấy tab B2B, không thấy ví/gói tháng), tự điền địa chỉ mặc định khi đặt `/book`, tự hủy được lịch đang `Chờ xác nhận`.
  2. SĐT đại diện đối tác B2B đăng nhập OTP → tự động hiện Tab 4 `Doanh nghiệp B2B`, xem đúng hợp đồng/công nợ/bảng kê của mình và không xem được bảng kê của đối tác khác (anti-IDOR).
- **Kiểm tra Responsive & Build:** `npm run build` thành công cho cả 4 mode (`all`, `staff`, `shipper`, `customer`), không lỗi console/network tại `375px` (Shipper & Customer Mobile) và `1280px` (Staff POS Desktop).

---

## Phụ Lục A — Quyết Định Chốt Sau Phản Biện Codex (Bắt Buộc Áp Dụng Khi Triển Khai)

Các điều chỉnh kỹ thuật dưới đây đã được chốt trực tiếp với chủ dự án sau khi đối chiếu mã nguồn thực tế và **có độ ưu tiên cao hơn** các điểm mô tả sơ bộ ở trên nếu có khác biệt:

1. **Không đếm đôi tiền mặt COD & Hỗ trợ thu hồi COD từng lượt + gộp theo Shipper:**
   - `sp_QuyTienThuHoVaoCa` tiếp tục là điểm duy nhất đánh dấu `DONGIATSAY` đã thanh toán và gắn `DONGIATSAY.MaCaLamViec` (được `vw_DoiSoatCaLamViec` cộng vào tiền mặt B2C).
   - Các cột `YEUCAUGIAONHAN.MaCaThuHoiCOD`, `ThoiDiemThuHoiCOD` chỉ là dấu vết đối soát hiển thị cho Shipper/Quầy, **tuyệt đối không cộng lặp lần 2** vào `SoTienTheoSo` của ca két.
   - Khi Shipper đã xác nhận thu đủ COD (`Giao thành công` với `SoTienThuHo > 0`), khóa không cho Quầy bấm thanh toán trực tiếp đơn đó (bắt buộc quy tiền qua `sp_QuyTienThuHoVaoCa`).
   - Hỗ trợ cả **thu hồi COD từng lượt** (`POST /api/deliveries/:maYeuCau/settle-cod`) và **thu hồi COD gộp nhiều lượt của cùng 1 Shipper trong 1 transaction** (`POST /api/deliveries/settle-cod-batch`).

2. **Chống va khóa `UQ_CALAMVIEC_NV_Ca_Ngay` khi Nhân viên quầy Chấm công rồi mới Mở két:**
   - Trong `sp_MoCaLamViec`: nếu nhân viên đã có dòng `CALAMVIEC` trạng thái `N'Không giữ két'` cho cùng `(MaNhanVien, MaCa, NgayLamViec)`, nâng cấp (**promote**) trực tiếp dòng đó thành `N'Đang mở'` và **giữ nguyên `GioVao` gốc** (đồng thời giữ ràng buộc toàn tiệm chỉ có tối đa 1 ca két `Đang mở`). Kiểm thử đủ cả 2 thứ tự: `Chấm công → Mở két` và `Mở két → Chốt ca`.

3. **Định danh B2B Portal chặt Anti-IDOR + Hỗ trợ Đại diện B2B có xác minh & thu hồi (29 bảng chuẩn BCNF):**
   - Ngoài 2 bảng `LICHSUGIAONHAN` và `SODIACHIKHACHHANG`, bổ sung bảng thứ 29 **`DAIDIENB2B`** (`MaDaiDien VARCHAR(20) PK`, `MaHopDong VARCHAR(20) FK`, `HoTen NVARCHAR(100)`, `SoDienThoai VARCHAR(15) NOT NULL`, `TrangThai NVARCHAR(20) CHECK IN (N'Đang hoạt động', N'Đã thu hồi')`, `NgayCapQuyen DATETIME2(0)` + filtered unique index trên `(MaHopDong, SoDienThoai) WHERE TrangThai = N'Đang hoạt động'`).
   - Chủ tiệm quản lý danh sách SĐT đại diện được phép xem B2B Portal ngay trong màn hình `/app/b2b`.
   - `portalAuth` cho phép cấp OTP cho SĐT thuộc `KHACHHANG` **hoặc** `DAIDIENB2B (Đang hoạt động)`; JWT khách hàng ghi rõ phạm vi được xác minh (mã khách hàng &/hoặc danh sách hợp đồng đại diện hợp lệ), tuyệt đối **không** mở quyền bằng điều kiện `OR HOPDONGB2B.SoDienThoaiLienHe` lỏng lẻo. Mỗi request `/api/portal/me/b2b/statements/:maBangKe` đều kiểm tra quyền sở hữu/đại diện còn hiệu lực.

4. **Shipper Pool ẩn PII trước khi Claim + Hoa hồng từ DB + Thống nhất `Giao thất bại`:**
   - API kho lượt `Chờ nhận` (chưa gán Shipper) trước khi claim chỉ trả về: `MaYeuCauGiaoNhan`, `LoaiLuot`, khu vực khái quát (không số nhà), `ThoiGianHen`, `LaUuTienKhungGioB2B`, `KhungGioCoDinh` — **ẩn hoàn toàn tên khách, SĐT, địa chỉ chi tiết**. Chỉ sau khi Shipper gọi `POST /api/deliveries/:maYeuCau/claim` thành công (`UPDLOCK, HOLDLOCK`) mới trả đầy đủ thông tin giao nhận.
   - Hoa hồng ước tính ở tab `Lịch sử` Shipper đọc động từ `NHANVIEN.HoaHongMoiLuotShip` (khớp `vw_BangLuongThang`).
   - Khi `Giao thất bại`: bắt buộc `LyDoThatBai`, `ThoiGianHenLaiDeXuat` là tùy chọn và lưu ở cả `YEUCAUGIAONHAN` lẫn `LICHSUGIAONHAN`.

5. **Kệ Thanh lý 2hand tách PII, tách Giá niêm yết vs Thực thu & Đồng nhất mốc `> 365 ngày`:**
   - Trên `THANHLYDOTON`: tách `MoTaCongKhai` (công khai trên `/2hand`) khỏi `MoTaDoTon` (nội bộ); tách `GiaNiemYet` (giá rao bán khi `Đang bán`) khỏi `GiaThanhLy` (giá thực thu khi `Đã bán`). Gọi rõ đơn vị hiển thị là **Lô thanh lý**.
   - Các `CHECK` trên `THANHLYDOTON` kiểm tra `IS NULL` / `IS NOT NULL` tường minh cho từng trạng thái (`Đang bán`, `Đã bán`, `Không bán`).
   - Doanh thu bán thanh lý trong `vw_BaoCaoPnLThang` và `vw_BaoCaoTaiChinhTheoNgay` chỉ tính khi `TrangThaiKe2Hand = N'Đã bán'` theo `ThoiDiemBan`.
   - Đồng nhất điều kiện `> 365 ngày` (không phải `>= 365`) giữa View `vw_DonGiatQuaHan_3Lop` và Trigger `trg_ThanhLyDoTon_KiemTraDieuKien3Lop`.

6. **Không có mã QR cũ & Chuẩn hóa Role SQL / Scripts:**
   - **Không tồn tại mã QR cũ ngoài thực tế:** Cập nhật thẳng `ReceiptPrintModal.jsx` in URL `/track/:maTraCuu`, không cần duy trì alias `/portal/track/:maTraCuu`.
   - Dùng đúng tên role SQL thực tế trong `database/06_security_roles.sql`: `Role_ChuTiem`, `Role_NhanVienQuay`, `Role_NhanVienGiaoHang`.
   - Cập nhật đồng bộ `database/test_bcnf.sql` (29 bảng chuẩn BCNF), `database/test_verification.sql`, `backend/tests/*`, `frontend/package.json` và `frontend/scripts/run-target.mjs` (`all`, `staff`, `shipper`, `customer`).

