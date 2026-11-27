---
name: db-course-demo-and-grading
description: >-
  Provides SQL demonstration scripts, database normalization explanations (1NF to
  3NF/BCNF), transaction/trigger test cases, and viva Q&A preparation for defending
  the EVO Laundry Database Systems course project. Activate when preparing reports,
  slides, demo scenarios, or testing database constraints for grading.
---

# Kỹ năng Chuẩn bị Vấn Đáp & Demo Đồ Án Hệ Cơ Sở Dữ Liệu

Sử dụng kỹ năng này khi nhóm cần tổng hợp báo cáo giai đoạn cài đặt CSDL, chuẩn bị kịch bản demo trực tiếp trên SSMS / Web trước giảng viên, hoặc ôn tập câu hỏi vấn đáp môn **Hệ Cơ Sở Dữ Liệu**.

## 1. Điểm Nhấn Thiết Kế Chuẩn Hóa (Giải Thích Khi Vấn Đáp)

1. **Đạt chuẩn 3NF / BCNF trên toàn bộ 15 lược đồ:**
   - *Tách `CA` và `CALAMVIEC`:* Khử phụ thuộc bắc cầu `MaCaLamViec -> MaCa -> (TenCa, GioBatDau, GioKetThuc)`.
   - *Gộp Tài khoản vào `NHANVIEN` và bỏ cột Vị trí trùng lắp:* Mỗi nhân viên có duy nhất 1 tài khoản và vị trí công việc ánh xạ 1–1 với `VaiTro`, khử phụ thuộc bắc cầu `MaNhanVien -> ViTri -> VaiTro`.
   - *Lưu `DonGiaApDung` trong `CHITIETDONGIAT`:* Đây **không phải** dư thừa dữ liệu vi phạm 3NF, vì `DonGiaNiemYet` trong `DICHVU` là giá hiện hành theo thời gian, còn `DonGiaApDung` phụ thuộc hàm đầy đủ vào khóa chính tổ hợp `(MaDonGiat, MaDichVu)` nhằm bảo toàn lịch sử tài chính.
   - *Không lưu cột Tổng tiền đơn giặt hay Chênh lệch chốt ca:* Loại bỏ hoàn toàn dị thường cập nhật (Update Anomaly) bằng cách tính động qua `Function` và `View`.

## 2. Năm Kịch Bản Demo "Ăn Điểm Tuyệt Đối" Trước Giảng Viên

Khi demo (trên Web hoặc trên SSMS), trình diễn lần lượt 5 tình huống sau:

1. **Demo Giá sàn tối thiểu & Bảo toàn đơn giá lịch sử:**
   - Tạo đơn giặt Áo quần chỉ nặng `2.0 kg` (đơn giá `7.000đ/kg`, tối thiểu `25.000đ`) $\rightarrow$ Chứng minh hàm `fn_TinhThanhTienDong` tự động tính **25.000đ** thay vì 14.000đ.
   - Đăng nhập Chủ tiệm đổi giá `Giặt áo quần` từ `7.000đ` lên `9.000đ` $\rightarrow$ Mở lại đơn cũ chứng minh đơn giá vẫn giữ nguyên `7.000đ`, đơn mới lập sau đó mới nhận `9.000đ`.
2. **Demo Trigger Tự động Kho vật tư & Chặn xuất âm kho:**
   - Xem `VATTU` (VD: Nước giặt còn `3 túi`). Thử xuất dùng `5 túi` vào `SUDUNGVATTU` $\rightarrow$ SQL Server Trigger tự động `ROLLBACK` và báo lỗi không đủ tồn kho.
   - Xuất dùng `2 túi` $\rightarrow$ Còn `1 túi` $\le$ `MucTonToiThieu` $\rightarrow$ Xuất hiện ngay trong `vw_CanhBaoTonKhoVatTu`.
   - Chủ tiệm duyệt 1 `PHIEUNHAPVATTU` nhập thêm `10 túi` $\rightarrow$ Trigger tự động cộng `SoLuongTon` lên `11 túi`, biến mất khỏi danh sách cảnh báo!
3. **Demo Ràng buộc Bồi thường Tối đa 10 lần Phí dịch vụ:**
   - Đơn giặt có tổng phí dịch vụ `50.000đ` $\rightarrow$ Thử lập hồ sơ `SUCOBOITHUONG` với mức đền bù `600.000đ` $\rightarrow$ Trigger chặn ngay vì vượt trần `500.000đ` ($10\times$).
4. **Demo Transaction Thanh toán & Đối soát Ca làm việc:**
   - Thử thanh toán một đơn giặt `Kg` chưa cập nhật cân nặng (`SoLuong = 0`) $\rightarrow$ Stored Procedure chặn giao dịch.
   - Cập nhật cân nặng $\rightarrow$ Thanh toán bằng `Tiền mặt` trong ca sáng $\rightarrow$ Gọi `sp_ChotVaBanGiaoCa` thấy `SoTienTheoSo` tự động khớp với tổng các đơn tiền mặt trong ca, tách biệt hoàn toàn với đơn `Chuyển khoản`.
5. **Demo Truy vết tự động `NHATKYTHAOTAC` & Cảnh báo đồ quá hạn:**
   - Mở `NHATKYTHAOTAC` cho giảng viên thấy mọi thao tác đổi trạng thái đơn / thanh toán đều tự động lưu vết thời gian và mã nhân viên.
   - Mở `vw_CanhBaoDoTonQuaHan` hiển thị các đơn mẫu quá hạn 15 ngày, 2 tháng và >1 năm (đề xuất chuyển từ thiện).
