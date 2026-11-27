---
name: frontend-pos-ui
description: >-
  Guides designing and building the React + Vite + TailwindCSS web interface for
  EVO Laundry across all 3 internal user roles (Counter POS Staff, Store Owner,
  and Delivery Shipper), including basket receipt printing. Activate whenever
  creating or modifying UI components, pages, layouts, or styles inside frontend/.
---

# Kỹ năng Thiết kế Giao diện Web POS & Quản trị — EVO Laundry

Sử dụng kỹ năng này khi phát triển giao diện `frontend/` (React + Vite + TailwindCSS + Lucide Icons) phục vụ vận hành trực tiếp tại quầy giặt sấy.

## 1. Triết Lý Thiết Kế Giao Diện Thực Chiến Tại Tiệm Giặt

Nhân viên tại quầy thường vừa nhận đồ, phân loại giỏ, cân quần áo vừa thao tác máy tính nên giao diện phải **nhanh, chữ rõ, ít bước nhấp chuột, phản hồi lỗi tức thì**:
- **Bảng màu thương hiệu EVO Laundry:** Tông Xanh Dương Sạch Sẽ (`sky-600` / `blue-700`) kết hợp nền sáng (`slate-50`), nhãn trạng thái phân màu rõ rệt:
  - `Nhận đồ`: `bg-amber-100 text-amber-800`
  - `Thực hiện dịch vụ`: `bg-blue-100 text-blue-800`
  - `Chờ trả hàng`: `bg-emerald-100 text-emerald-800`
  - `Đã trả hàng`: `bg-slate-100 text-slate-700`
  - Cảnh báo *"Chờ cân Kg"* hoặc *"Tồn kho thấp"*: `bg-rose-100 text-rose-700`

## 2. Thiết Kế Đặc Thù Cho Từng Phân Hệ Vai Trò

### 2.1. Phân hệ Nhân viên tại quầy (POS Counter)
1. **Thanh tra cứu SĐT tức thì (Global Quick Search):** Luôn cố định ở đầu trang để khi khách đến lấy đồ (không mang phiếu giấy), chỉ cần gõ 4–10 số điện thoại là hiện ngay các đơn `Chờ trả hàng` kèm số tiền cần thu.
2. **Màn hình Lập đơn mới (2 cột):**
   - *Cột trái:* Chọn nhanh dịch vụ theo 3 Tab (`Áo quần (Kg)`, `Chăn ga (Kg)`, `Là hơi (Chiếc)`), hiển thị rõ `DonGiaNiemYet` và nhãn `Tối thiểu: 25.000đ / 50.000đ`.
   - *Cột phải:* Thông tin khách (tích chọn *"Khách vãng lai không SĐT"* nếu khách không đọc số), tùy chọn bật *"Yêu cầu lấy/giao tận nơi (+20.000đ/lượt)"*, ghi chú tình trạng đồ, chọn giờ hẹn trả (tự động cộng +4 tiếng nếu có gói `NHANH < 4H`).
3. ** Luồng "Cập nhật cân nặng sau giặt":** Các đơn có dòng dịch vụ `Kg` đang `SoLuong = 0` phải có nút nổi bật **"Nhập số Kg sau giặt"** ngay trên thẻ đơn; khi gõ số Kg, hiển thị trực tiếp thành tiền áp mức giá sàn tối thiểu.
4. **Mẫu In Phiếu Dán Giỏ & Biên Nhận (`@media print`):** Thiết kế component khổ K80 (80mm) hiển thị chữ to **Mã Đơn Giặt**, Tên khách, SĐT, Danh sách dịch vụ, Giờ hẹn trả để dán thẳng lên giỏ nhựa riêng của khách.
5. **Modal Chốt & Bàn giao ca:** Hiển thị ca hiện tại, `SoTienTheoSo` hệ thống tự tính, ô nhập `SoTienThucNhan` đếm tại két và tự động báo màu xanh/đỏ khoản `ChenhLech`.

### 2.2. Phân hệ Nhân viên giao hàng (Mobile-First Shipper View)
- Bố cục 1 cột tối ưu màn hình dọc `375px – 430px` trên điện thoại:
  - Nút gọi nhanh `<a href="tel:...">`, địa chỉ rõ ràng, nhãn phân biệt `Lấy đồ tận nơi` và `Giao trả tận nơi`.
  - Hộp hiển thị thật lớn **Số tiền cần thu hộ (`SoTienThuHo`)**; nếu đơn đã chuyển khoản/thanh toán trước thì hiện nhãn xanh **"ĐÃ THANH TOÁN - KHÔNG THU TIỀN (0đ)"**.
  - Nút bấm lớn chuyển trạng thái (`Đã lấy đồ`, `Đang đi giao`, `Giao thành công`, `Giao thất bại/hẹn lại` kèm ô nhập lý do).

### 2.3. Phân hệ Chủ tiệm (Owner Dashboard)
- **4 Thẻ KPI đầu trang:** Doanh thu hôm nay (Tiền mặt / Chuyển khoản), Số đơn đang xử lý, Số vật tư chạm mức cảnh báo tồn tối thiểu, Số đơn quá hạn cần nhắc khách.
- **Khu vực Phê duyệt nhanh:** Duyệt `PHIEUNHAPVATTU` (nhấn duyệt xong tồn kho tăng ngay nhờ Trigger) và Duyệt `SUCOBOITHUONG`.
- **Bảng Cảnh báo Đồ tồn quá hạn:** Lọc theo các mốc `10 ngày`, `1 tháng`, `3 tháng`, `5 tháng`, `6 tháng`, `> 1 năm (Từ thiện)`.
- **Quản lý Bảng giá & Nhật ký thao tác (`NHATKYTHAOTAC`):** Có cảnh báo rõ *"Giá mới chỉ áp dụng cho đơn lập từ thời điểm này, các đơn cũ vẫn giữ nguyên đơn giá lịch sử"*.

## 3. Bước Kiểm Chứng Giao Diện
1. Chạy `npm run build` đảm bảo không lỗi cú pháp JSX/Tailwind.
2. Kiểm tra hiển thị tiền tệ luôn định dạng chuẩn `new Intl.NumberFormat('vi-VN').format(soTien) + 'đ'`.
