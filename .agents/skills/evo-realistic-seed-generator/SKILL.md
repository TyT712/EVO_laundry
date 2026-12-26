---
name: evo-realistic-seed-generator
description: >-
  Generates and appends realistic, non-repetitive sample operational data for the
  EVO Laundry 29-table 100% BCNF SQL Server database in Hue City (500 customers,
  non-sequential VN phone numbers, natural daily/shift order fluctuations, Pareto
  repeat customers, and profitable 12-month Hue operations). Activate whenever
  creating seed data, simulating daily/monthly operations, increasing volume, or
  fixing artificial test patterns in database/07_seed_data.sql.
---

# Kỹ năng Sinh & Cập Nhật Dữ Liệu Mẫu Thực Tế — EVO Laundry (TP. Huế)

Sử dụng kỹ năng này khi cần sinh mới hoặc mở rộng dữ liệu vận hành cho CSDL **29 bảng 100% BCNF** (`database/07_seed_data.sql`) sao cho biểu đồ, dòng tiền và số liệu kinh doanh tự nhiên như cửa hàng thật tại TP. Huế.

## 1. Sáu Nguyên Tắc Chống Dữ Liệu Giả Tạo (Bắt Buộc)

1. **Tuyệt đối cấm SĐT và CCCD liên tiếp / lặp số giả tạo:**
   - Ghép đầu số nhà mạng Việt Nam thực (`090, 093, 091, 094, 096, 097, 098, 032..039, 070, 076..079, 081..085`) + 7 chữ số ngẫu nhiên không trùng lặp, không tiến cấp số cộng.
   - CCCD nhân sự dùng mã tỉnh **Thừa Thiên Huế (`046`)** + mã giới tính/thế kỷ + năm sinh + 6 chữ số ngẫu nhiên.
2. **Biến thiên tự nhiên theo Thứ trong tuần, Ca & Mùa vụ TP. Huế:**
   - Thứ 3–Thứ 4 vắng hơn cuối tuần; Ca tối đông sinh viên/dân văn phòng hơn ca sáng.
   - Mùa hè du lịch (T06–T08) doanh thu B2B khách sạn/homestay tăng; mùa mưa Huế (T09–T11) nhu cầu giặt sấy B2C & chăn ga tăng mạnh.
3. **Quy mô 500 Khách hàng tại TP. Huế & Phân phối Pareto:**
   - Bộ dữ liệu chuẩn duy trì **500 khách hàng** (gồm ~490 khách B2C trong đó ~10–11% khách vãng lai `SoDienThoai IS NULL` + 10 đối tác hợp đồng B2B tại Huế kèm đại diện trong `DAIDIENB2B` và sổ địa chỉ `SODIACHIKHACHHANG`).
   - 100% địa chỉ dùng tên đường, phường và *Kiệt* thực tại **Thành phố Huế** (xem [hue-realism-rules.md](./references/hue-realism-rules.md)).
4. **Ngẫu nhiên hóa vi mô trên từng giao dịch:**
   - Giờ tạo đơn, hẹn trả, trả đồ, thanh toán, timeline giao nhận lệch ngẫu nhiên đến từng phút/giây.
   - Khối lượng `Kg` lẻ tự nhiên đến `0.1 kg`, kích hoạt đầy đủ cả nhánh giá sàn tối thiểu lẫn tính theo Kg thực tế; tỷ lệ `Tiền mặt` / `Chuyển khoản` biến thiên tự nhiên.
5. **Phủ kín 29/29 bảng (100% BCNF) & Tương thích Bộ Kiểm Thử:**
   - Mọi 29 bảng vật lý đều phải có dữ liệu mẫu hợp lệ (`> 0` dòng mỗi bảng — điều kiện bắt buộc của `database/test_bcnf.sql`).
   - `NHANVIEN.MatKhau` lưu sẵn hash `bcrypt` của `'123456'`.
   - `DICHVU` không có cột `DonViTinh` (dùng `NHOMDICHVU`); `CHITIETDONGIAT` điền đầy đủ cả `DonGiaApDung` và `MucGiaToiThieuApDung`.
   - Giữ các bản ghi neo kiểm thử cần thiết để `database/test_bcnf.sql`, `database/test_verification.sql`, `bcnf_api.test.js` và `e2e_flow.test.js` luôn đạt **100% PASS**.
6. **Cân đối Kho, Đối soát Ca & Lợi nhuận P&L dương cả 12 tháng:**
   - Xuất vật tư không vượt lượng nhập đã duyệt; đa số ca chốt khớp tiền mặt (`ChenhLech = 0`), một tỷ lệ nhỏ có lệch tiền lẻ kèm ghi chú.
   - Cả 12 tháng 2026 duy trì lãi ròng lành mạnh trên `vw_BaoCaoPnLThang` (42–55 triệu VNĐ/tháng cho T01–T11).

## 2. Công Cụ & Quy Trình Kiểm Chứng Sau Khi Cập Nhật Seed

```powershell
# 1. Nạp lại CSDL trên DB cô lập và chạy toàn bộ kiểm thử SQL
powershell -ExecutionPolicy Bypass -File .\database\setup_db.ps1 -DatabaseName EVO_Seed_Test -RunVerification

# 2. Kiểm tra phủ kín 29 bảng & P&L 12 tháng 2026
powershell -ExecutionPolicy Bypass -File .\.agents\skills\sqlserver-schema-and-tsql\scripts\run-sql.ps1 -Query "SELECT ThangNam, TongDoanhThu, TongChiPhi, LaiRong FROM dbo.vw_BaoCaoPnLThang WHERE ThangNam LIKE '2026-%' ORDER BY ThangNam"

# 3. Kiểm tra phân bổ khách hàng & vãng lai
powershell -ExecutionPolicy Bypass -File .\.agents\skills\sqlserver-schema-and-tsql\scripts\run-sql.ps1 -Query "SELECT COUNT(*) AS TongKhach, SUM(CASE WHEN SoDienThoai IS NULL THEN 1 ELSE 0 END) AS KhachVangLai FROM dbo.KHACHHANG"
```
