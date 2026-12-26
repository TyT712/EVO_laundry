---
name: db-course-demo-and-grading
description: >-
  Provides SQL demonstration scripts, 100% BCNF normalization explanations
  (29 tables, 255 columns, 42 FKs), transaction/trigger test cases, and viva
  Q&A preparation for defending the EVO Laundry Database Systems course project.
  Activate when preparing reports, slides, demo scenarios, or testing database
  constraints for grading.
---

# Kỹ năng Chuẩn bị Vấn Đáp & Demo Đồ Án Hệ Cơ Sở Dữ Liệu — EVO Laundry

Sử dụng kỹ năng này khi chuẩn bị báo cáo đồ án, kịch bản demo trực tiếp trên SSMS / Web trước giảng viên, hoặc ôn tập câu hỏi vấn đáp môn **Hệ Cơ Sở Dữ Liệu**.

## 1. Điểm Nhấn Thiết Kế Chuẩn Hóa 100% BCNF (29 Bảng · 255 Cột · 42 FK)

1. **Khử hoàn toàn phụ thuộc bắc cầu & phụ thuộc bộ phận trên 29 bảng:**
   - *Tách `NHOMDICHVU (NhomDichVu PK → DonViTinh)` khỏi `DICHVU`:* Khử phụ thuộc bắc cầu `MaDichVu → NhomDichVu → DonViTinh`; đọc ghép qua `vw_DichVu`.
   - *Tách `DONGIATB2B` & `CHITIETBANGKEB2B` khỏi `DONGIATSAY`:* Loại bỏ cột nullable thưa trên đơn B2C và chuẩn hóa quan hệ đơn–hợp đồng–bảng kê; đọc ghép qua `vw_DonGiatSay_Nguon`.
   - *Tách `CA` khỏi `CALAMVIEC`:* Khử phụ thuộc `MaCaLamViec → MaCa → (TenCa, GioBatDau, GioKetThuc)`.
   - *Tách `LICHSUGIAONHAN`, `SODIACHIKHACHHANG`, `DAIDIENB2B`:* Chuẩn hóa lịch sử timeline giao nhận (1–N), sổ địa chỉ khách hàng (1–N) và nhiều người đại diện/hợp đồng B2B (anti-IDOR).
   - *Không lưu cột dẫn xuất trên bảng nguồn:* Mọi chỉ tiêu tổng hợp (thành tiền, tổng thanh toán, đối soát ca, phút đi trễ, bảng lương tháng, công nợ B2B, đồ tồn 3 lớp, P&L tháng) đọc qua **21 Views** & **7 Functions**.
2. **Giải thích học thuật về Snapshot chứng từ lịch sử (KHÔNG vi phạm BCNF):**
   - `CHITIETDONGIAT` lưu `DonGiaApDung` và `MucGiaToiThieuApDung`: đây là **giá tại thời điểm lập đơn $t$**, phụ thuộc hàm đầy đủ vào khóa chính `(MaDonGiat, MaDichVu)` chứ không phụ thuộc vào giá niêm yết hiện hành của `DICHVU` — nhờ vậy đổi bảng giá không bao giờ làm sai lệch doanh thu đơn cũ.
3. **Chống bẫy `UNKNOWN`/`NULL` trong `CHECK` & Filtered Unique Index:**
   - Giải thích cách `CHECK` xử lý tường minh `NULL` (VD: `CK_KHACHHANG_VangLaiKhongDiem` cấm khách `SoDienThoai IS NULL` có `DiemTichLuy > 0`) và Filtered Unique Index `WHERE SoDienThoai IS NOT NULL` cho phép nhiều khách vãng lai cùng `NULL` nhưng cấm trùng SĐT.

## 2. Sáu Kịch Bản Demo "Ăn Điểm Tuyệt Đối" Trước Giảng Viên

1. **Giá sàn tối thiểu & Bảo toàn đơn giá lịch sử:**
   - Lập đơn giặt áo quần `2.0 kg` (`7.000đ/kg`, sàn `25.000đ`) → chứng minh `fn_TinhThanhTienDong` tính **25.000đ** thay vì 14.000đ.
   - Đổi giá dịch vụ qua `sp_CapNhatBangGiaDichVu` → đơn cũ giữ nguyên snapshot `DonGiaApDung`/`MucGiaToiThieuApDung`, đơn mới áp giá mới.
2. **Trigger Kho vật tư tự động & Chặn xuất âm kho:**
   - Thử ghi nhận `SUDUNGVATTU` vượt `SoLuongTon` → Trigger `trg_SuDungVatTu_KhauTruTonKho` tự `ROLLBACK`.
   - Xuất xuống dưới `MucTonToiThieu` → hiện ngay trong `vw_CanhBaoTonKhoVatTu`; Chủ tiệm duyệt `PHIEUNHAPVATTU` → `trg_PhieuNhap_CapNhatTonKho` tự cộng tồn kho.
3. **Ràng buộc Trần bồi thường 10× Phí dịch vụ:**
   - Thử lập `SUCOBOITHUONG` vượt `10 * TongTienDichVu` → Trigger `trg_SuCoBoiThuong_GioiHan10Lan` chặn ngay.
4. **Cân sau giặt, Thanh toán, Điểm thưởng & Đối soát 4 nguồn tiền mặt Ca:**
   - Chặn thanh toán khi dòng `Kg` còn `SoLuong = 0`; chặn khách vãng lai đổi điểm (`SQL_50305`); chặn trả đồ B2C khi chưa thanh toán (`SQL_50122`).
   - Thanh toán tiền mặt → chốt ca qua `sp_ChotVaBanGiaoCa` → `vw_DoiSoatCaLamViec` tự khớp đúng 4 nguồn tiền mặt thực thu (B2C, lưu kho, 2hand, thu bảng kê B2B), không đếm trùng chuyển khoản hay ghi nợ B2B.
5. **Đồ tồn quá hạn 3 lớp (> 365 ngày) & Kệ 2hand Zero PII:**
   - Mở `vw_DonGiatQuaHan_3Lop`: thử thanh lý đơn `>= 365 ngày` khi chưa đủ 3 lần liên hệ ở 3 ngày khác nhau → SP + Trigger `trg_ThanhLyDoTon_KiemTraDieuKien3Lop` chặn cứng (`SQL_50281`).
   - Sau khi đủ điều kiện, niêm yết lên `vw_Ke2HandCongKhai` (chứng minh ẩn hoàn toàn SĐT/tên chủ cũ) và bán đồng thời có khóa `UPDLOCK, HOLDLOCK`.
6. **Hợp đồng B2B, Đại diện B2B, P&L 12 tháng & Phân quyền 3 Roles:**
   - Lập đơn lô B2B vượt `HanMucCongNo` bị chặn (`SQL_50332`); chứng minh chốt bảng kê & báo cáo `vw_BaoCaoPnLThang` không đếm trùng doanh thu.
   - Kiểm chứng `database/test_bcnf.sql` (29 bảng, 255 cột, 42 FK & quyền của `Role_ChuTiem`, `Role_NhanVienQuay`, `Role_NhanVienGiaoHang`) và `database/test_verification.sql` (11 nhóm giao dịch E2E).
