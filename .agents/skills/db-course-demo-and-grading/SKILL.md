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

1. **Giải thích chuẩn hóa trên schema 42 bảng sau V006:**
   - 39 bảng sau V005 cộng `NHOMDICHVU`, `DONGIATB2B`, `CHITIETBANGKEB2B`. 01 và V001–V005 là bootstrap lịch sử; V006 xác lập schema cuối. Không đóng băng tên/cột 15 bảng v1.
   - Tách `NhomDichVu → DonViTinh` và quan hệ đơn/hợp đồng/bảng kê. Không khẳng định cả 42 bảng đạt BCNF: `GIAODICHVI` còn phụ thuộc chủ sở hữu có điều kiện theo đơn; snapshot chứng từ cần giải thích theo ngữ nghĩa lịch sử.
   - Danh sách đầy đủ bảng/cột và giới hạn chuẩn hóa: [BCNF_SCHEMA.md](../../../docs/BCNF_SCHEMA.md).
   - *Tách `CA` và `CALAMVIEC`:* Khử phụ thuộc bắc cầu `MaCaLamViec -> MaCa -> (TenCa, GioBatDau, GioKetThuc)`.
   - *Gộp Tài khoản vào `NHANVIEN` và bỏ cột Vị trí trùng lắp:* Mỗi nhân viên có duy nhất 1 tài khoản và vị trí công việc ánh xạ 1–1 với `VaiTro`, khử phụ thuộc bắc cầu `MaNhanVien -> ViTri -> VaiTro`.
   - *Lưu `DonGiaApDung` trong `CHITIETDONGIAT`:* Đây **không phải** dư thừa dữ liệu vi phạm 3NF, vì `DonGiaNiemYet` trong `DICHVU` là giá hiện hành theo thời gian, còn `DonGiaApDung` phụ thuộc hàm đầy đủ vào khóa chính tổ hợp `(MaDonGiat, MaDichVu)` nhằm bảo toàn lịch sử tài chính.
   - Chỉ tiêu dẫn xuất chỉ đọc qua Views; Functions cung cấp công thức. Snapshot giá, giá sàn và chứng từ chốt vẫn lưu theo schema.
   - Snapshot `MucGiaToiThieuApDung` cùng `DonGiaApDung` bảo toàn điều kiện giao dịch. V006 chỉ backfill từ giá hợp đồng/dịch vụ hiện có; không khôi phục được lịch sử giá sàn B2B đã mất.
   - Preflight V006 từ chối dòng dẫn xuất/quan hệ không nhất quán để đối soát. Runner bỏ qua mọi migration đã áp dụng trước khi gửi SQL.

## 2. Năm Kịch Bản Demo "Ăn Điểm Tuyệt Đối" Trước Giảng Viên

Khi demo (trên Web hoặc trên SSMS), trình diễn lần lượt 5 tình huống sau:

1. **Demo Giá sàn tối thiểu & Bảo toàn đơn giá lịch sử:**
   - Tạo đơn giặt Áo quần chỉ nặng `2.0 kg` (đơn giá `7.000đ/kg`, tối thiểu `25.000đ`) $\rightarrow$ Chứng minh hàm `fn_TinhThanhTienDong` tự động tính **25.000đ** thay vì 14.000đ.
   - Đổi đơn giá `7.000đ` lên `9.000đ` và sàn `25.000đ` lên `30.000đ`: đơn cũ giữ snapshot `7.000đ/25.000đ`, đơn mới nhận `9.000đ/30.000đ`.
2. **Demo Trigger Tự động Kho vật tư & Chặn xuất âm kho:**
   - Xem `VATTU` (VD: Nước giặt còn `3 túi`). Thử xuất dùng `5 túi` vào `SUDUNGVATTU` $\rightarrow$ SQL Server Trigger tự động `ROLLBACK` và báo lỗi không đủ tồn kho.
   - Xuất dùng `2 túi` $\rightarrow$ Còn `1 túi` $\le$ `MucTonToiThieu` $\rightarrow$ Xuất hiện ngay trong `vw_CanhBaoTonKhoVatTu`.
   - Chủ tiệm duyệt 1 `PHIEUNHAPVATTU` nhập thêm `10 túi` $\rightarrow$ Trigger tự động cộng `SoLuongTon` lên `11 túi`, biến mất khỏi danh sách cảnh báo!
3. **Demo Ràng buộc Bồi thường Tối đa 10 lần Phí dịch vụ:**
   - Đơn giặt có tổng phí dịch vụ `50.000đ` $\rightarrow$ Thử lập hồ sơ `SUCOBOITHUONG` với mức đền bù `600.000đ` $\rightarrow$ Trigger chặn ngay vì vượt trần `500.000đ` ($10\times$).
4. **Demo Transaction Thanh toán & Đối soát Ca làm việc:**
   - Thử thanh toán một đơn giặt `Kg` chưa cập nhật cân nặng (`SoLuong = 0`) $\rightarrow$ Stored Procedure chặn giao dịch.
   - Cập nhật cân nặng $\rightarrow$ Thanh toán bằng `Tiền mặt` trong ca sáng $\rightarrow$ Gọi `sp_ChotVaBanGiaoCa` thấy `SoTienTheoSo` tự động khớp với tổng thu tiền mặt trong ca từ đơn giặt, nạp ví, bán gói, lưu kho, thanh lý và thu bảng kê B2B; không đếm lại thanh toán bằng ví.
5. **Demo Truy vết tự động `NHATKYTHAOTAC` & Xử lý Đồ tồn quá hạn 3 lớp (v2):**
   - Mở `NHATKYTHAOTAC` cho giảng viên thấy mọi thao tác đổi trạng thái đơn / thanh toán đều tự động lưu vết thời gian và mã nhân viên qua `SESSION_CONTEXT`.
   - Mở `vw_DoTonQuaHan_ChiTietV2` hiển thị các mốc quá hạn + phí lưu kho dự kiến (`fn_TinhPhiLuuKho`). Thử đưa đơn `>= 365 ngày` vào `sp_TaoDotXuLyDoTon` khi chưa đủ 3 lần liên hệ ở 3 ngày khác nhau → SP + Trigger chặn ngay (`SQL_50281`); sau khi đủ 3 ngày liên hệ thì mở khóa 4 đầu ra (`Bán thanh lý 2hand`, `Bán tái chế vải`, `Từ thiện`, `Tiêu hủy`) và bán 2hand đồng thời có khóa `UPDLOCK, HOLDLOCK` chống bán trùng (`SQL_50286`).
6. **Demo Chuẩn hóa V006 (42 bảng) — `NHOMDICHVU`, `DONGIATB2B` & Read Models:**
   - Giải thích tách `NhomDichVu → DonViTinh` sang `NHOMDICHVU` (đọc qua `vw_DichVu`) và tách quan hệ B2B thưa khỏi `DONGIATSAY` sang `DONGIATB2B` + `CHITIETBANGKEB2B` (đọc qua `vw_DonGiatSay_Nguon`).
   - Trình bày thẳng thắn giới hạn BCNF trên `GIAODICHVI` và ngữ nghĩa snapshot chứng từ ([BCNF_SCHEMA.md](../../../docs/BCNF_SCHEMA.md)) — đây là điểm cộng lớn về chiều sâu học thuật.
7. **Demo Hợp đồng B2B, Hạn mức Công nợ & P&L Tháng không đếm trùng:**
   - Lập đơn lô B2B áp giá riêng `BANGGIAB2B`, vượt `HanMucCongNo` bị chặn (`SQL_50332`); đơn B2C chưa trả tiền vẫn bị chặn trả hàng (`SQL_50122`).
   - Chốt bảng kê và thu tiền mặt 2 đợt → chứng minh `SoTienTheoSo` và `vw_DoiSoatCaLamViec` tăng đúng số thực thu (không đếm trùng), đồng thời mở `vw_BaoCaoPnLThang` thấy doanh thu B2C/Gói/B2B/Lưu kho/2hand trừ vật tư/vận hành/bồi thường/lương ra **Lãi ròng** thực tế.
