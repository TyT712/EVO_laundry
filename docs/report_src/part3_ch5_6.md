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
