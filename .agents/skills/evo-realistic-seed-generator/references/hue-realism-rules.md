# Quy Tắc Mô Phỏng Thực Tế Tại Thành Phố Huế — EVO Laundry

Tài liệu tham chiếu cho kỹ năng `evo-realistic-seed-generator` nhằm đảm bảo dữ liệu sinh tự động mang đậm tính thực tiễn địa phương tại **TP. Huế** và phản ánh đúng hành vi khách hàng tiệm giặt sấy.

---

## 1. Không Gian Địa Lý Thành Phố Huế

- **Đặc trưng địa chỉ tại Huế:** Ngõ/hẻm tại Huế gọi là **Kiệt** (VD: `Số 14 Kiệt 42 Nguyễn Công Trứ`, `Kiệt 105 Trần Hưng Đạo`), bên cạnh nhà mặt tiền đường, khu quy hoạch (KQH Bàu Vá, KQH Kiểm Huệ, KQH Xuân Phú), chung cư (Aranya, The Manor Crown, Xuân Phú, Đống Đa, Vicoland) và ký túc xá sinh viên (KTX Trường Bia, KTX Đống Đa, KTX Tây Lộc, KTX ĐH Y Dược Huế, KTX ĐH Sư phạm Huế).
- **Tuyến đường & Phường phổ biến:**
  - *Bờ Nam (trung tâm hành chính, đại học, phố Tây, khu đô thị mới):* Lê Lợi, Hùng Vương, Nguyễn Huệ, Bà Triệu, Bến Nghé, Đống Đa, Hai Bà Trưng, Chu Văn An, Phạm Ngũ Lão, Võ Thị Sáu, Phan Chu Trinh, Điện Biên Phủ, Phan Bội Châu, Trường Chinh, An Dương Vương, Nguyễn Công Trứ, Nguyễn Khuyến, Duy Tân, Ngự Bình, Minh Mạng (thuộc các phường Vĩnh Ninh, Phú Hội, Phú Nhuận, Xuân Phú, Phước Vĩnh, Trường An, An Cựu, An Đông, Thủy Xuân).
  - *Khu vực Vỹ Dạ & Bờ Bắc (Kinh thành, dân cư lâu đời):* Nguyễn Sinh Cung, Hàn Mặc Tử, Phạm Văn Đồng (Vỹ Dạ); Trần Hưng Đạo, Mai Thúc Loan, Đinh Tiên Hoàng, Lê Duẩn, Nguyễn Trãi, Yết Kiêu, Phùng Hưng (Phú Hòa, Thuận Thành, Thuận Hòa, Tây Lộc); Kim Long.

---

## 2. Quy Tắc Đầu Số Điện Thoại & CCCD

- **Đầu số di động thực tế (10 chữ số):**
  - MobiFone (rất phổ biến tại miền Trung / Huế): `0905`, `0935`, `0702`, `0777`, `0796`, `0766`, `0906`, `0934`.
  - VinaPhone: `0914`, `0945`, `0834`, `0846`, `0855`, `0886`, `0913`.
  - Viettel: `0983`, `0974`, `0968`, `0356`, `0368`, `0389`, `0395`, `0868`.
- **CCCD 12 số chuẩn Thừa Thiên Huế:** `046` + `[0|1|2|3]` (thế kỷ 20/21 & giới tính) + `YY` (năm sinh) + `6 chữ số ngẫu nhiên không liên tiếp`.

---

## 3. Phân Phối Hành Vi Đặt Dịch Vụ Giặt Sấy (Mùa Mưa Tháng 11–12 Ở Huế)

1. **Nhịp điệu trong tuần:**
   - Thứ 2: `7–10 đơn` (khách gửi đồ công sở & đồ cuối tuần còn tồn).
   - Thứ 3 & Thứ 4: `4–7 đơn` (thấp điểm trong tuần).
   - Thứ 5 & Thứ 6: `7–12 đơn` (tăng dần về cuối tuần, nhiều áo vest/sơ mi là hơi).
   - Thứ 7 & Chủ nhật: `11–17 đơn` (cao điểm sinh viên, gia đình giặt chăn mền, homestay thay ga giường).
2. **Hiệu ứng đợt mưa dầm xứ Huế:**
   - Tháng 11–12 ở Huế thường có các đợt mưa kéo dài 2–4 ngày khiến quần áo phơi không khô, đẩy tỷ trọng gói `Sấy áo quần`, `Giặt và Sấy`, `Giặt Sấy NHANH < 4H` và `Chăn ga` tăng mạnh (+25% đến +45% lượng đơn so với ngày nắng).
3. **Phân bổ khách hàng theo quy luật Pareto:**
   - Nhóm `VIP / Khách quen cố định` (~20% danh sách khách): tiệm lưu trú nhỏ, gia đình bận rộn, sinh viên ở trọ gần tiệm — gửi trung bình 5–12 lần/tháng.
   - Nhóm `Khách định kỳ vừa` (~50% danh sách): gửi 1–4 lần/tháng.
   - Nhóm `Khách lẻ / Vãng lai` (~30% danh sách, gồm cả khách `SoDienThoai IS NULL`): gửi 0–1 lần/tháng.
