---
name: evo-business-rules
description: >-
  Provides the authoritative domain rules, official 10/07/2025 price list, minimum
  charge formulas, post-wash weighing workflow, 3-shift cash reconciliation rules,
  overdue laundry alert milestones, 10x compensation cap, and 3-role permissions
  for EVO Laundry. Activate whenever implementing business logic, validating user
  flows, or checking domain requirements.
---

# Quy Tắc Nghiệp Vụ Cốt Lõi — Cửa Hàng Giặt Sấy EVO Laundry

Mọi tính năng ở tầng CSDL, Backend API và Giao diện Web đều phải tuân thủ chính xác các kết quả khảo sát thực tế dưới đây.

## 1. Bảng Giá Chuẩn EVO Laundry (Áp dụng từ 10/07/2025)

### Nhóm 1: Dịch vụ Áo Quần (`DonViTinh = N'Kg'`)
| Mã gợi ý | Tên dịch vụ | Đơn giá niêm yết | Mức giá tối thiểu |
| :--- | :--- | ---: | ---: |
| `DV_AQ_GIAT` | Giặt áo quần | 7.000đ / kg | 25.000đ |
| `DV_AQ_SAY` | Sấy áo quần | 12.000đ / kg | 30.000đ |
| `DV_AQ_GS` | Giặt và Sấy áo quần | 17.000đ / kg | 50.000đ |
| `DV_AQ_NHANH` | Giặt Sấy NHANH < 4H (Áo quần) | 25.000đ / kg | 60.000đ |

### Nhóm 2: Dịch vụ Chăn Ga (`DonViTinh = N'Kg'`)
| Mã gợi ý | Tên dịch vụ | Đơn giá niêm yết | Mức giá tối thiểu |
| :--- | :--- | ---: | ---: |
| `DV_CG_GIAT` | Giặt chăn ga | 10.000đ / kg | 30.000đ |
| `DV_CG_SAY` | Sấy chăn ga | 15.000đ / kg | 35.000đ |
| `DV_CG_GS_MONG` | Giặt và Sấy chăn ga mỏng | 20.000đ / kg | 50.000đ |
| `DV_CG_GS_DAY` | Giặt và Sấy chăn ga dày/bông | 25.000đ / kg | 50.000đ |
| `DV_CG_NHANH` | Giặt Sấy NHANH < 4H (Chăn ga) | 30.000đ / kg | 60.000đ |

### Nhóm 3: Dịch vụ Là Hơi (`DonViTinh = N'Chiếc'`, `MucGiaToiThieu = 0`)
| Mã gợi ý | Tên dịch vụ | Đơn giá niêm yết |
| :--- | :--- | ---: |
| `DV_LH_SOMI` | Là hơi Áo sơ mi | 15.000đ / chiếc |
| `DV_LH_PHONG` | Là hơi Áo phông | 15.000đ / chiếc |
| `DV_LH_VEST` | Là hơi Áo vest / Áo khoác | 30.000đ / chiếc |
| `DV_LH_QUAN` | Là hơi Quần vest / kaki / jeans | 25.000đ / chiếc |
| `DV_LH_SHORT` | Là hơi Quần short | 20.000đ / chiếc |

---

## 2. Công Thức Tính Tiền & Quy Trình Cân Sau Giặt

1. **Khi tiếp nhận đơn (`Nhận đồ`):**
   - Mỗi khách được bỏ vào giỏ riêng, giặt sấy riêng từng mẻ (không giặt chung đồ nhiều khách).
   - Với dịch vụ `Là hơi` (`Chiếc`): Nhập ngay số lượng chiếc lúc nhận đồ (`SoLuong >= 1`).
   - Với dịch vụ `Áo quần` / `Chăn ga` (`Kg`): Cho phép lưu `SoLuong = 0` lúc tạo đơn vì cửa hàng **cân khối lượng 1 lần sau khi giặt xong**.
   - Sao chép `DICHVU.DonGiaNiemYet` vào `CHITIETDONGIAT.DonGiaApDung` ngay khi thêm dịch vụ vào đơn.
2. **Công thức thành tiền từng dòng chi tiết:**
   - Nếu `SoLuong = 0`: Thành tiền tạm tính = `0` (hiển thị trạng thái *"Chờ cân sau giặt"* trên UI).
   - Nếu `DonViTinh = N'Kg'` và `SoLuong > 0`:
     `ThanhTien = MAX(ROUND(SoLuong * DonGiaApDung, 0), MucGiaToiThieu)`
   - Nếu `DonViTinh = N'Chiếc'`:
     `ThanhTien = SoLuong * DonGiaApDung`
3. **Tổng thanh toán đơn giặt:**
   - `TongThanhToan = TongTienDichVu + TongPhiGiaoNhan` (phí giao nhận tách riêng khỏi tiền dịch vụ).
   - Không áp dụng tích điểm thành viên, không cho khách ghi nợ.

---

## 3. Quy Trình Trạng Thái & Đối Soát

### 3.1. Vòng đời Đơn giặt sấy (`TrangThaiDon`)
`Nhận đồ` $\rightarrow$ `Thực hiện dịch vụ` $\rightarrow$ `Chờ trả hàng` (bắt buộc mọi dịch vụ `Kg` đã cập nhật `SoLuong > 0`) $\rightarrow$ `Đã trả hàng` (bắt buộc `TrangThaiThanhToan = N'Đã thanh toán'` và cập nhật `ThoiDiemTraDo`). Ngoại lệ: `Đã hủy` (chỉ khi đơn chưa trả hàng và chưa thanh toán).

### 3.2. Giao nhận tận nơi (`YEUCAUGIAONHAN`)
- Đồng giá **20.000đ / 1 lượt** (`Lấy đồ tận nơi` hoặc `Giao trả tận nơi`). Một đơn có cả lấy lẫn giao sẽ có 2 bản ghi `YEUCAUGIAONHAN` (tổng phí ship = 40.000đ).
- Nếu đơn **đã thanh toán** (tiền mặt tại quầy hoặc chuyển khoản qua loa thông báo), `SoTienThuHo` của lượt giao trả bắt buộc bằng **`0`** để tránh Shipper thu tiền lần hai.

### 3.3. Ca làm việc & Chốt tiền mặt (`CA` & `CALAMVIEC`)
- 3 ca cố định: **Ca sáng** (`07:00–12:00`), **Ca chiều** (`12:00–17:00`), **Ca tối** (`17:00–22:00`).
- `SoTienTheoSo` của một `MaCaLamViec` = Tổng `TongThanhToan` của các đơn có `MaCaLamViec` đó **VÀ** `PhuongThucThanhToan = N'Tiền mặt'`. (Đơn `Chuyển khoản` về thẳng tài khoản Chủ tiệm nên thống kê riêng, không cộng vào két tiền mặt bàn giao tại quầy).
- `ChenhLech = SoTienThucNhan - SoTienTheoSo` (`< 0`: thiếu tiền mặt; `> 0`: thừa tiền mặt; `= 0`: khớp sổ).

### 3.4. Cảnh báo đồ quá hạn & Bồi thường sự cố
- Đơn chưa trả (`ThoiDiemTraDo IS NULL` và `TrangThaiDon <> N'Đã hủy'`) được phân mốc cảnh báo theo số ngày lưu tiệm: **10 ngày**, **1 tháng (30 ngày)**, **3 tháng (90 ngày)**, **5 tháng (150 ngày)**, **6 tháng (180 ngày)**, và **Quá 1 năm (>= 365 ngày — Chuyển từ thiện)**.
- Bồi thường sự cố do lỗi tiệm: `MucTienBoiThuong <= 10 * TongTienDichVu`. Không nhận đồ giá trị cao/dễ hỏng đặc biệt; món đồ hư hỏng được giữ lại tiệm xử lý khi đã đền bù.

---

## 4. Ma Trận Phân Quyền 3 Vai Trò

| Nghiệp vụ | Chủ tiệm | Nhân viên tại quầy | Nhân viên giao hàng |
| :--- | :-: | :-: | :-: |
| Tiếp nhận khách, tạo/sửa đơn, cập nhật cân nặng, thu tiền | Có | Có | Không |
| Mở ca, chốt ca & bàn giao tiền mặt | Có (Đối soát) | Có (Thực hiện) | Không |
| Xem thông tin khách, địa chỉ, COD & cập nhật trạng thái giao nhận | Có | Tạo & Phân công | Có (Đơn được giao) |
| Báo tiêu hao hết 1 đơn vị vật tư (`SUDUNGVATTU`) | Có | Có | Không |
| Lập phiếu nhập vật tư / Duyệt phiếu nhập kho | Lập & **Duyệt** | Chỉ lập chờ duyệt | Không |
| Lập hồ sơ sự cố / Duyệt mức tiền bồi thường | Lập & **Duyệt** | Chỉ lập chờ duyệt | Không |
| Sửa bảng giá dịch vụ, quản lý nhân sự, xem Báo cáo tài chính & Nhật ký | **Chỉ Chủ tiệm** | Không | Không |
