---
name: evo-business-rules
description: >-
  Provides the authoritative domain rules for EVO Laundry (29-table 100% BCNF
  schema): official price list, minimum charge & snapshot formulas, post-wash
  weighing, B2C points & vouchers, 2-way delivery & COD, 3-shift cash drawer &
  dynamic payroll, 3-layer overdue clearance & 2hand shelf, B2B contracts &
  representatives, monthly P&L, and 4-role permissions. Activate whenever
  implementing business logic, validating user flows, or checking domain rules.
---

# Quy Tắc Nghiệp Vụ Cốt Lõi — Cửa Hàng Giặt Sấy EVO Laundry

Mọi tính năng ở tầng CSDL (`29 bảng 100% BCNF`), Backend API và Frontend (3 không gian `staff`, `shipper`, `customer`) đều phải tuân thủ chính xác các quy tắc nghiệp vụ dưới đây.

## 1. Bảng Giá Chuẩn EVO Laundry (TP. Huế)

Phụ thuộc `NhomDichVu → DonViTinh` lưu tại `NHOMDICHVU`; đọc đầy đủ dịch vụ kèm đơn vị tính qua `dbo.vw_DichVu`.

### Nhóm 1: Dịch vụ Áo Quần (`NHOMDICHVU.DonViTinh = N'Kg'`)
| Mã dịch vụ | Tên dịch vụ | Đơn giá niêm yết | Mức giá tối thiểu |
| :--- | :--- | ---: | ---: |
| `DV_AQ_GIAT` | Giặt áo quần | 7.000đ / kg | 25.000đ |
| `DV_AQ_SAY` | Sấy áo quần | 12.000đ / kg | 30.000đ |
| `DV_AQ_GS` | Giặt và Sấy áo quần | 17.000đ / kg | 50.000đ |
| `DV_AQ_NHANH` | Giặt Sấy NHANH < 4H (Áo quần) | 25.000đ / kg | 60.000đ |

### Nhóm 2: Dịch vụ Chăn Ga (`NHOMDICHVU.DonViTinh = N'Kg'`)
| Mã dịch vụ | Tên dịch vụ | Đơn giá niêm yết | Mức giá tối thiểu |
| :--- | :--- | ---: | ---: |
| `DV_CG_GIAT` | Giặt chăn ga | 10.000đ / kg | 30.000đ |
| `DV_CG_SAY` | Sấy chăn ga | 15.000đ / kg | 35.000đ |
| `DV_CG_GS_MONG` | Giặt và Sấy chăn ga mỏng | 20.000đ / kg | 50.000đ |
| `DV_CG_GS_DAY` | Giặt và Sấy chăn ga dày/bông | 25.000đ / kg | 50.000đ |
| `DV_CG_NHANH` | Giặt Sấy NHANH < 4H (Chăn ga) | 30.000đ / kg | 60.000đ |

### Nhóm 3: Dịch vụ Là Hơi (`NHOMDICHVU.DonViTinh = N'Chiếc'`, `MucGiaToiThieu = 0`)
| Mã dịch vụ | Tên dịch vụ | Đơn giá niêm yết |
| :--- | :--- | ---: |
| `DV_LH_SOMI` | Là hơi Áo sơ mi | 15.000đ / chiếc |
| `DV_LH_PHONG` | Là hơi Áo phông | 15.000đ / chiếc |
| `DV_LH_VEST` | Là hơi Áo vest / Áo khoác | 30.000đ / chiếc |
| `DV_LH_QUAN` | Là hơi Quần vest / kaki / jeans | 25.000đ / chiếc |
| `DV_LH_SHORT` | Là hơi Quần short | 20.000đ / chiếc |

---

## 2. Công Thức Tính Tiền, Snapshot Lịch Sử & Cân Sau Giặt

1. **Tiếp nhận đơn (`Nhận đồ`):**
   - Mỗi khách bỏ giỏ riêng, giặt sấy riêng từng mẻ.
   - Dịch vụ `Là hơi` (`Chiếc`): nhập số nguyên dương `SoLuong >= 1` ngay lúc nhận đồ.
   - Dịch vụ `Áo quần` / `Chăn ga` (`Kg`): cho phép `SoLuong = 0` lúc mới nhận để **cân sau khi giặt xong**. Chỉ được chuyển sang `Chờ trả hàng` hoặc `Đã thanh toán` khi mọi dòng có `SoLuong > 0`.
   - **Bảo toàn giá lịch sử:** Lưu đồng thời cả `DonGiaApDung` và `MucGiaToiThieuApDung` vào `CHITIETDONGIAT` tại thời điểm lập đơn. Sửa bảng giá sau này không ảnh hưởng đơn cũ.
2. **Thành tiền dòng chi tiết (`fn_TinhThanhTienDong`):**
   - `SoLuong <= 0`: `0` *(Chờ cân sau giặt)*.
   - `DonViTinh = N'Kg'` và `SoLuong > 0`: `MAX(ROUND(SoLuong * DonGiaApDung, 0), MucGiaToiThieuApDung)`.
   - `DonViTinh = N'Chiếc'`: `ROUND(SoLuong * DonGiaApDung, 0)`.
3. **Tổng thanh toán đơn giặt (`fn_TinhTienDonGiat_ITVF` / `fn_TinhTongThanhToan`):**
   - `TongTienThanhToan = MAX(0, TongTienDichVu + TongPhiGiaoNhan - SoTienGiam - DiemSuDung * 10)`.
   - Với đơn B2B, chiết khấu hợp đồng theo `HOPDONGB2B.TyLeChietKhau` được tính vào `SoTienGiam`.

---

## 3. Vòng Đời Đơn Giặt, Khách Hàng, Ưu Đãi & Đối Tác B2B

### 3.1. Vòng đời Đơn giặt (`TrangThaiDon`) & Luật Thanh toán
- `Nhận đồ` → `Thực hiện dịch vụ` → `Chờ trả hàng` → `Đã trả hàng` (ghi `ThoiDiemTraDo`).
- **Khách lẻ B2C** (không thuộc `DONGIATB2B`): **tuyệt đối không ghi nợ** (`SQL_50122`); bắt buộc `TrangThaiThanhToan = N'Đã thanh toán'` (`Tiền mặt` hoặc `Chuyển khoản` gắn `MaCaLamViec` đang mở) trước khi chuyển `Đã trả hàng`.
- **Đối tác B2B** (`HOPDONGB2B`, liên kết đơn qua `DONGIATB2B`): được `Ghi nợ B2B` trong hạn mức `HanMucCongNo` (`SQL_50332`, Chủ tiệm có quyền duyệt vượt hạn mức) và đối soát định kỳ qua `BANGKECONGNOB2B` + `CHITIETBANGKEB2B`. Hỗ trợ nhiều đại diện theo dõi trên cùng hợp đồng qua `DAIDIENB2B` (chống IDOR).
- **Khách vãng lai:** `SoDienThoai IS NULL`, bắt buộc nhập `HoTen` (`SQL_50109`), mỗi lần lập đơn cấp `MaKhachHang` riêng, `DiemTichLuy = 0`, tuyệt đối không tích điểm hay đổi điểm (`SQL_50305`).
- Ngoại lệ `Đã hủy`: chỉ hủy khi đơn chưa thanh toán, chưa trả đồ, chưa giao thành công và chưa chốt vào `CHITIETBANGKEB2B`.

### 3.2. Điểm tích lũy, Khuyến mãi & Cổng Khách hàng
- **Điểm tích lũy (`KHACHHANG.DiemTichLuy`):** Chỉ áp dụng cho khách B2C có SĐT — tích `1.000đ = 1 điểm`, đổi theo bội số `100 điểm = 1.000đ` khi thanh toán đơn.
- **Mã khuyến mãi (`KHUYENMAI`):** Giảm theo `Phần trăm` (có trần `GiamToiDa`) hoặc `Số tiền cố định`, kiểm tra `DonToiThieu`, hiệu lực thời gian và giới hạn lượt dùng (`UPDLOCK, HOLDLOCK`).
- **Cổng Khách hàng (`customer`):** Tra cứu đơn công khai qua token `MaTraCuu` (QR trên phiếu K80), đặt lịch lấy đồ online (`DATLICHONLINE` + khách tự hủy an toàn qua OTP), xem bảng giá, xem Kệ 2hand công khai (Zero PII), gửi đánh giá 1–5 sao (`DANHGIADICHVU`), quản lý sổ địa chỉ (`SODIACHIKHACHHANG`) và tab Doanh nghiệp B2B (cho SĐT thuộc `DAIDIENB2B`).

### 3.3. Giao nhận 2 chiều & Timeline COD (`YEUCAUGIAONHAN`, `LICHSUGIAONHAN`)
- Đồng giá **20.000đ/lượt** (`Lấy đồ tận nơi` hoặc `Giao trả tận nơi`), tối đa 1 lượt lấy và 1 lượt giao cho mỗi đơn.
- Đơn đã thanh toán trước khi giao thì `SoTienThuHo = 0` (chống thu 2 lần).
- Mọi bước cập nhật trạng thái ghi vào `LICHSUGIAONHAN` (thất bại bắt buộc lý do & hẹn lại); Shipper nhận đơn qua `sp_NhanLuotGiaoNhan` có khóa nguyên tử; tiền COD Shipper giữ chỉ vào két ca khi quầy xác nhận `sp_QuyTienThuHoVaoCa` / `sp_QuyTienThuHoVaoCaTheoLo`.

### 3.4. Ca làm việc 3 ca, Chấm công, Đối soát Két & Lương động
- 3 ca cố định trong `CA`: **Ca sáng** (`07:00–12:00`), **Ca chiều** (`12:00–17:00`), **Ca tối** (`17:00–22:00`).
- `CALAMVIEC` hợp nhất cả chấm công (`GioVao`, `GioRa`, `TrangThaiCong`) và két tiền mặt ca (`SoTienTheoSo`, `SoTienThucNhan`, `TrangThaiChotCa`); `sp_MoCaLamViec` tự nâng cấp (promote) dòng chấm công đang mở của nhân viên quầy.
- `vw_DoiSoatCaLamViec` tổng hợp `SoTienTheoSo` từ **4 nguồn tiền mặt thực thu** trong ca: (1) Đơn B2C tiền mặt, (2) Phí gia hạn lưu kho tiền mặt, (3) Bán Kệ 2hand tiền mặt, (4) Thu bảng kê B2B tiền mặt. Không đếm trùng chuyển khoản hay đơn B2B ghi nợ.
- `vw_BangLuongThang` tính lương động từ số ca/giờ công, thưởng/phụ cấp, hoa hồng Shipper theo lượt giao thành công và khấu trừ đi trễ/thiếu két.

### 3.5. Đồ tồn quá hạn 3 lớp, Kệ 2hand & Bồi thường sự cố
- 6 mốc cảnh báo đồ chưa trả: **10 ngày, 1 tháng (30d), 3 tháng (90d), 5 tháng (150d), 6 tháng (180d), > 1 năm (>= 365d)** (`fn_PhanLoaiMocQuaHan`).
- **Lớp 1 — Phí lưu kho (`GIAHANLUUKHO`, `fn_TinhPhiLuuKho`):** Miễn phí 30 ngày đầu, sau đó `5.000đ/tuần`.
- **Lớp 2 — Khóa 3 ngày liên hệ:** Đơn `>= 365 ngày` chỉ đủ điều kiện xử lý khi hết gia hạn và có tối thiểu **3 lần liên hệ ở 3 ngày khác nhau** (hoặc khách xác nhận bỏ đồ — khóa cứng `SQL_50281` bởi SP + Trigger `trg_ThanhLyDoTon_KiemTraDieuKien3Lop`).
- **Lớp 3 — Xử lý 4 đầu ra & Kệ 2hand (`THANHLYDOTON`, `vw_Ke2HandCongKhai`):** `Bán thanh lý 2hand`, `Bán tái chế vải`, `Từ thiện`, `Tiêu hủy`. Bán Kệ 2hand khóa `UPDLOCK, HOLDLOCK` chống bán trùng và ẩn toàn bộ PII chủ cũ.
- **Sự cố bồi thường (`SUCOBOITHUONG`):** Tổng bồi thường tích lũy của đơn luôn `<= 10 * TongTienDichVu` (Trigger `trg_SuCoBoiThuong_GioiHan10Lan`).

### 3.6. Báo cáo Tài chính P&L Tháng (`vw_BaoCaoPnLThang`)
- **4 nguồn Doanh thu:** B2C + B2B thực thu + Phí lưu kho + Thanh lý 2hand.
- **4 nhóm Chi phí:** Nhập vật tư đã duyệt + Chi phí vận hành (`CHIPHIVANHANH`) + Bồi thường đã đền bù + Chi phí lương nhân viên → **Lãi ròng**.

---

## 4. Ma Trận Phân Quyền 4 Vai Trò

| Nghiệp vụ | Chủ tiệm | Nhân viên tại quầy | Shipper | Khách hàng (B2C / B2B) |
| :--- | :-: | :-: | :-: | :-: |
| Tiếp nhận đơn, cân nặng, thu tiền, mở/chốt ca | Có (+ Đối soát) | Có | Không | Đặt lịch online / Tra cứu |
| Giao nhận 2 chiều & COD | Quản lý | Tạo, Phân công & Quy COD | Nhận & Cập nhật lượt của mình | Theo dõi timeline |
| Kho vật tư (Nhập / Xuất dùng) | Lập & **Duyệt nhập** | Xuất dùng & Lập phiếu chờ duyệt | Không | Không |
| Sự cố bồi thường (trần 10×) | Lập & **Duyệt** | Lập hồ sơ chờ duyệt | Không | Xem kết quả |
| Đồ tồn quá hạn 3 lớp & Kệ 2hand | Liên hệ, **Duyệt xử lý**, Niêm yết & Bán | Liên hệ, Gia hạn, Bán 2hand | Không | Xem Kệ 2hand (Zero PII) |
| Khuyến mãi, Bảng giá, B2B, Chi phí, P&L, Lương, Nhân sự | **Chỉ Chủ tiệm** cấu hình & duyệt | Áp voucher, Lập đơn lô & Thu bảng kê B2B | Không | Đổi điểm, Xem hợp đồng B2B của mình |
| Chấm công 3 ca & Xem phiếu lương cá nhân | Quản lý & Chi trả toàn bộ | Có (của mình) | Có (của mình) | Không |
