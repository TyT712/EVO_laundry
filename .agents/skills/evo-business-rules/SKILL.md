---
name: evo-business-rules
description: >-
  Provides the authoritative domain rules, official 10/07/2025 price list, minimum
  charge formulas (with V006 snapshots), post-wash weighing workflow, 3-shift cash
  reconciliation, 3-layer overdue clearance, Loyalty/Wallet/Packages/Vouchers,
  B2B contracts & credit limits, monthly P&L & 3-shift payroll, and 3-role
  permissions for EVO Laundry. Activate whenever implementing business logic,
  validating user flows, or checking domain requirements.
---

# Quy Tắc Nghiệp Vụ Cốt Lõi — Cửa Hàng Giặt Sấy EVO Laundry (v2 + V006)

Mọi tính năng ở tầng CSDL (`42 bảng sau V006`), Backend API và Giao diện Web đều phải tuân thủ chính xác các quy tắc nghiệp vụ dưới đây.

## 1. Bảng Giá Chuẩn EVO Laundry (Áp dụng từ 10/07/2025)

Sau **V006**, phụ thuộc `NhomDichVu → DonViTinh` nằm ở bảng `NHOMDICHVU`; đọc đầy đủ dịch vụ kèm đơn vị tính qua `dbo.vw_DichVu`.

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

1. **Khi tiếp nhận đơn (`Nhận đồ`):**
   - Mỗi khách bỏ giỏ riêng, giặt sấy riêng từng mẻ.
   - Dịch vụ `Là hơi` (`Chiếc`): nhập ngay số nguyên dương `SoLuong >= 1` lúc nhận đồ.
   - Dịch vụ `Áo quần` / `Chăn ga` (`Kg`): cho phép `SoLuong = 0` lúc mới nhận để **cân sau khi giặt xong**.
   - **Bảo toàn giá lịch sử (V006):** Sao chép **cả** `DonGiaApDung` và `MucGiaToiThieuApDung` vào `CHITIETDONGIAT` từ `BANGGIAB2B` (nếu đơn thuộc hợp đồng B2B) hoặc `DICHVU` (nếu đơn B2C). Đổi bảng giá sau này không làm đổi tiền đơn cũ.
2. **Công thức thành tiền dòng chi tiết (`fn_TinhThanhTienDong`):**
   - `SoLuong <= 0`: thành tiền = `0` (*Chờ cân sau giặt*).
   - `DonViTinh = N'Kg'` và `SoLuong > 0`: `MAX(ROUND(SoLuong * DonGiaApDung, 0), MucGiaToiThieuApDung)`.
   - `DonViTinh = N'Chiếc'`: `ROUND(SoLuong * DonGiaApDung, 0)`.
3. **Tổng thanh toán đơn giặt (`fn_TinhTienDonGiat_ITVF`):**
   - `TongTienThanhToan = MAX(0, TongTienDichVu + TongPhiGiaoNhan - SoTienGiamTuGoi - SoTienGiamKhuyenMai)`.

---

## 3. Quy Trình Trạng Thái, Thanh Toán, Thành Viên & B2B

### 3.1. Vòng đời Đơn giặt sấy (`TrangThaiDon`)
- `Nhận đồ` → `Thực hiện dịch vụ` → `Chờ trả hàng` (bắt buộc mọi dòng `Kg` có `SoLuong > 0`) → `Đã trả hàng` (cập nhật `ThoiDiemTraDo`).
- **Tách luật ghi nợ B2C vs B2B:**
  - **Đơn B2C** (không có bản ghi trong `DONGIATB2B`): **tuyệt đối không ghi nợ** — bắt buộc `TrangThaiThanhToan = N'Đã thanh toán'` trước khi chuyển `Đã trả hàng` (`SQL_50122`).
  - **Đơn B2B** (liên kết hợp đồng hiệu lực qua `DONGIATB2B`): cho phép `TrangThaiThanhToan = N'Ghi nợ B2B'` và được trả đồ trước, tất toán cuối kỳ qua `BANGKECONGNOB2B` + `CHITIETBANGKEB2B`. Kiểm tra `HanMucCongNo` khi lập đơn (`SQL_50332`; chỉ Chủ tiệm được bật `@VuotHanMucChuTiem = 1`).
- Ngoại lệ `Đã hủy`: chỉ được hủy khi đơn chưa thanh toán, chưa trả hàng, chưa giao thành công và chưa khóa vào bảng kê B2B (`CHITIETBANGKEB2B`).

### 3.2. Cổng Khách hàng, Thành viên, Ví, Gói Tháng & Khuyến Mãi (v2 Phase 2)
- Mỗi đơn giặt được cấp token `MaTraCuu` (16 ký tự hex, in mã QR trên phiếu K80) để khách tra cứu trạng thái, xem phí lưu kho dự kiến, và gửi đánh giá 1–5 sao trên `/portal` mà không lộ PII từ mã đơn tuần tự.
- **Ví thành viên (`TAIKHOANTHANHVIEN` + sổ cái `GIAODICHVI`)**: hỗ trợ thanh toán đơn bằng `N'Ví thành viên'` (khóa `UPDLOCK, HOLDLOCK` chống trừ âm số dư `SQL_50301`). Tích điểm tự động (`10.000đ = 1 điểm`); hạng thành viên (`Đồng` / `Bạc` / `Vàng`) dẫn xuất qua `vw_TaiKhoanThanhVien`.
- **Gói giặt tháng (`GOIDICHVU`, `DANGKYGOIGIAT`, `SUDUNGGOIGIAT`)**: trừ trực tiếp số Kg khả dụng vào tiền dịch vụ Kg của đơn (nếu vượt số Kg còn lại thì chỉ thu phần phụ trội).
- **Mã khuyến mãi (`KHUYENMAI`, `APDUNGKHUYENMAI`)**: hỗ trợ giảm phần trăm (có trần) hoặc số tiền cố định, giới hạn lượt dùng, giá trị đơn tối thiểu và khung giờ thấp điểm.

### 3.3. Giao nhận tận nơi (`YEUCAUGIAONHAN`)
- Đồng giá **20.000đ / 1 lượt** (`Lấy đồ tận nơi` hoặc `Giao trả tận nơi`), tối đa 1 lượt lấy và 1 lượt giao cho mỗi đơn.
- Đơn đã thanh toán trước → `SoTienThuHo = 0` để tránh thu tiền 2 lần. Đơn chưa thanh toán có COD → shipper giao thành công xong quầy phải dùng `sp_QuyTienThuHoVaoCa` để quy tiền về ca đang mở.

### 3.4. Ca làm việc & Đối soát Tiền mặt (`CA`, `CALAMVIEC`, `vw_DoiSoatCaLamViec`)
- 3 ca cố định: **Ca sáng** (`07:00–12:00`), **Ca chiều** (`12:00–17:00`), **Ca tối** (`17:00–22:00`). Tại một thời điểm chỉ có duy nhất 1 ca ở trạng thái `Đang mở ca`.
- `SoTienTheoSo` tổng hợp mọi khoản thu **tiền mặt** trong ca từ 6 nguồn:
  1. Đơn lẻ B2C thanh toán tiền mặt (`DONGIATSAY` không thuộc `DONGIATB2B`).
  2. Nạp tiền mặt vào Ví thành viên (`GIAODICHVI`).
  3. Bán Gói giặt tháng bằng tiền mặt (`DANGKYGOIGIAT`).
  4. Thu tiền mặt Phí gia hạn lưu kho (`GIAHANLUUKHO`).
  5. Bán hàng Kệ thanh lý 2hand bằng tiền mặt (`DONBANTHANHLY`).
  6. Thu tiền mặt Bảng kê công nợ B2B (`THANHTOANBANGKEB2B`).
- **Chống đếm trùng:** không cộng thanh toán bằng `Ví thành viên`/gói tháng vào tiền mặt két ca, và không cộng lại các đơn B2B khi bảng kê tất toán.
- `ChenhLech = SoTienThucNhan - SoTienTheoSo` (nếu khác `0` bắt buộc nhập lý do chênh lệch `SQL_50159`).

### 3.5. Đồ tồn quá hạn 3 lớp & Bồi thường sự cố (v2 Phase 1)
- Mốc cảnh báo đơn chưa trả (`ThoiDiemTraDo IS NULL`, chưa hủy): **10 ngày**, **1 tháng (30 ngày)**, **3 tháng (90 ngày)**, **5 tháng (150 ngày)**, **6 tháng (180 ngày)**, **Quá 1 năm (>= 365 ngày)**.
- **Lớp 1 — Phí lưu kho (`GIAHANLUUKHO`, `fn_TinhPhiLuuKho`)**: miễn phí 30 ngày đầu; sau đó tính lũy tiến theo tuần (`5.000đ/tuần`).
- **Lớp 2 — Khóa 3 lần liên hệ (`LICHSULIENHEQUAHAN`)**: đơn `>= 365 ngày` **chỉ được đưa vào đợt xử lý** khi không còn gia hạn lưu kho hiệu lực **và** có tối thiểu **3 lần liên hệ ở 3 ngày khác nhau** (hoặc bản ghi `Khách xác nhận bỏ đồ`) — vi phạm bị khóa cứng bằng SP + Trigger (`SQL_50281`).
- **Lớp 3 — Đợt xử lý 4 đầu ra (`DOTXULYDOTON`, `SANPHAMTHANHLY`, `DONBANTHANHLY`)**: `Bán thanh lý 2hand`, `Bán tái chế vải`, `Từ thiện` (bắt buộc đơn vị nhận `SQL_50289`), `Tiêu hủy`. Khi bán Kệ 2hand, khóa `UPDLOCK, HOLDLOCK` chống bán trùng (`SQL_50286`) và tự đối trừ nợ giặt/lưu kho cũ trước khi tính doanh thu phụ (`vw_DonBanThanhLy`).
- **Bồi thường sự cố (`SUCOBOITHUONG`)**: tổng mức bồi thường tích lũy của một đơn luôn `<= 10 * TongTienDichVu` (`SQL_50030`), không lập/duyệt khi đơn chưa cân đủ Kg (`SQL_50031`).

### 3.6. Tài chính P&L, Chấm công 3 ca & Lương/Hoa hồng (v2 Phase 4)
- **P&L tháng (`vw_BaoCaoPnLThang`)**: Tổng doanh thu (B2C + Gói tháng + B2B thực thu + Phí lưu kho + Kệ 2hand) trừ Tổng chi phí (Nhập vật tư đã duyệt + `CHIPHIVANHANH` + Bồi thường đã đền bù + `BANGLUONGTHANG` đã duyệt/thanh toán) → **Lãi gộp**, **Lãi ròng**, **Biên lợi nhuận (%)**.
- **Chấm công & Lương (`CHAMCONGCA`, `CAUHINHLUONG`, `BANGLUONGTHANG`)**: tự tính phút đi trễ (`vw_ChamCongCa`), chống chấm trùng `(MaNhanVien, NgayLamViec, MaCa)` (`SQL_50342`); `sp_TinhBangLuongThang` hợp nhất số ca duy nhất giữa `CHAMCONGCA` & `CALAMVIEC`, cộng hoa hồng shipper theo lượt `Giao thành công` và tự đối chiếu khoản thiếu két tiền mặt; phiếu đã thanh toán bị khóa sửa (`SQL_50345`).

---

## 4. Ma Trận Phân Quyền 3 Vai Trò

| Nghiệp vụ | Chủ tiệm | Nhân viên tại quầy | Nhân viên giao hàng |
| :--- | :-: | :-: | :-: |
| Tiếp nhận khách, tạo/sửa đơn, cân nặng, thu tiền, mở/chốt ca | Có (Đối soát ca) | Có (Thực hiện) | Không |
| Giao nhận tận nơi & cập nhật trạng thái / thu hộ COD | Có | Tạo, Phân công & Quy COD | Có (Lượt được phân công) |
| Báo tiêu hao vật tư / Lập & duyệt phiếu nhập vật tư | Lập & **Duyệt** | Xuất & Lập phiếu chờ duyệt | Không |
| Lập & duyệt sự cố bồi thường (trần 10x) | Lập & **Duyệt** | Lập hồ sơ chờ duyệt | Không |
| Liên hệ quá hạn, gia hạn lưu kho, bán Kệ 2hand / Duyệt đợt xử lý | Lập, **Duyệt** & Bán | Liên hệ, Gia hạn & Bán 2hand | Không |
| Nạp ví, bán gói tháng, áp voucher, duyệt đặt lịch / Tạo gói & voucher | Tạo gói/voucher & Thao tác | Nạp ví, Bán gói, Áp ưu đãi | Không |
| Hợp đồng B2B, bảng giá riêng, chốt bảng kê / Lập đơn lô & thu bảng kê | **Chỉ Chủ tiệm** tạo/giá/chốt | Lập đơn lô & Thu tiền bảng kê | Không |
| Sửa bảng giá, quản lý nhân sự, Chi phí vận hành, P&L & Duyệt lương | **Chỉ Chủ tiệm** | Không | Không |
| Chấm công 3 ca & Xem phiếu lương đã duyệt của chính mình | Quản lý toàn bộ | Có (của mình) | Có (của mình) |
