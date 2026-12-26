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

