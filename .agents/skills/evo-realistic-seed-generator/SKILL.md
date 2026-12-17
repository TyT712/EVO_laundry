---
name: evo-realistic-seed-generator
description: >-
  Generates and appends realistic, non-repetitive sample operational data for the
  EVO Laundry SQL Server database in Hue City (100+ customers, non-sequential VN
  phone numbers, natural daily/shift order fluctuations, Pareto repeat customers,
  and daily incremental updates). Activate whenever creating seed data, simulating
  daily/monthly operations, increasing customer/order volume, or fixing artificial
  test patterns in database/07_seed_data.sql.
---

# Kỹ năng Sinh & Cập Nhật Dữ Liệu Mẫu Thực Tế — EVO Laundry (TP. Huế)

Sử dụng kỹ năng này mỗi khi người dùng yêu cầu tạo mới dữ liệu mẫu, bổ sung dữ liệu vận hành hàng ngày/hàng tháng, tăng số lượng khách hàng/đơn giặt, hoặc làm cho biểu đồ báo cáo tự nhiên như cửa hàng thật.

## 1. Sáu Nguyên Tắc Chống Dữ Liệu Giả Tạo (Bắt Buộc)

1. **Tuyệt đối cấm SĐT và CCCD liên tiếp / lặp số giả tạo:**
   - Cấm sinh SĐT kiểu `0901000001..06`, `0911223301..15`, `0988111222`.
   - Bắt buộc ghép từ đầu số thực của nhà mạng Việt Nam (`090, 093, 091, 094, 096, 097, 098, 032..039, 070, 076..079, 081..085`) + 7 chữ số ngẫu nhiên phân phối tự nhiên, kiểm tra không trùng lặp và không có 4 số cuối tiến cấp số cộng.
   - CCCD nhân sự dùng mã tỉnh **Thừa Thiên Huế (`046`)** + mã giới tính/thế kỷ + năm sinh + 6 số ngẫu nhiên không tuần tự.
2. **Tuyệt đối cấm lượng đơn hàng bằng nhau giữa các ngày:**
   - Lượng đơn mỗi ngày phải biến thiên theo **Thứ trong tuần** (Thứ 3–Thứ 4 vắng hơn: `4–7 đơn`; Thứ 2, Thứ 5, Thứ 6 vừa: `7–11 đơn`; Thứ 7, Chủ nhật cao điểm: `11–16 đơn`) kết hợp **nhiễu thời tiết mưa ẩm tại Huế** (những đợt mưa 2–4 ngày liên tiếp làm nhu cầu sấy khô & giặt chăn mền tăng vọt).
   - Giữa 3 ca trong ngày (`CA_SANG`, `CA_CHIEU`, `CA_TOI`), tỷ trọng đơn cũng phải xê dịch ngẫu nhiên (ca tối thường đông sinh viên và dân văn phòng hơn ca sáng).
3. **Quy mô ~100+ Khách hàng tại TP. Huế & Phân phối Pareto:**
   - Duy trì tệp từ **100 khách hàng trở lên** (`KH0001` → `KH0100+`), trong đó `~10–12%` là khách vãng lai (`SoDienThoai IS NULL`), `~20%` nhóm khách quen gửi lặp lại nhiều lần (chiếm `~55%` lượng đơn), còn lại là khách lẻ rải rác.
   - 100% địa chỉ khách hàng, giao nhận và nhà cung cấp lấy bối cảnh thực tế tại **Thành phố Huế** (dùng thuật ngữ *Kiệt* đặc trưng của Huế, tên đường & phường thật — xem [hue-realism-rules.md](./references/hue-realism-rules.md)).
4. **Ngẫu nhiên hóa vi mô trên từng đơn giặt:**
   - Giờ tạo đơn, hẹn trả, trả đồ và thanh toán lệch ngẫu nhiên đến từng phút, từng giây (`08:19:42`, `19:37:15`), không đặt tròn giờ `08:00:00`.
   - Khối lượng giặt (`Kg`) lẻ tự nhiên đến `0.1 kg` (`1.7 kg` kích hoạt giá sàn, `3.6 kg`, `6.8 kg`), mỗi đơn kết hợp `1–3` dịch vụ khác nhau.
   - Tỷ lệ thanh toán `Tiền mặt` (~42–48%) và `Chuyển khoản` (~52–58%) biến thiên tự nhiên.
5. **Toàn vẹn CSDL V006 (42 bảng) & Tương thích Bộ Kiểm Thử:**
   - Khi sinh lại `database/07_seed_data.sql` (`--mode full`), bắt buộc tuân thủ lược đồ sau **V006**:
     - `NHANVIEN.MatKhau` dùng sẵn mã băm `bcrypt` của `'123456'` (không dùng mật khẩu thuần).
     - `DICHVU` **không** chèn cột `DonViTinh` (đơn vị đã tách sang `NHOMDICHVU` bởi V006).
     - `CHITIETDONGIAT` điền đầy đủ cả `DonGiaApDung` lẫn snapshot `MucGiaToiThieuApDung`.
     - Bọc các lệnh `UPDATE dbo.CALAMVIEC` lịch sử bằng `EXEC sys.sp_set_session_context @key = N'AllowSeedBackfill', @value = 1;` ... `0;` để không bị Trigger bảo vệ ca đối soát chặn.
   - Luôn giữ nguyên các bản ghi neo kiểm thử của ngày hiện tại (`DG0001 = 55.000đ`, `DG0002..DG0005`, `CLV_HOMNAY_S` đã chốt, `CLV_HOMNAY_C` đang mở, `DG_TODAY_01..08`, `PN001` chờ duyệt `+10 VT001`, `VT001` có `SoLuongTon = 8`) để `test_verification.sql`, `test_bcnf.sql`, `bcnf_api.test.js` và `e2e_flow.test.js` luôn đạt **100% PASS**.
6. **Cân đối Kho & Đối soát Ca thực tế:**
   - Tổng xuất dùng vật tư lịch sử không vượt quá lượng nhập đã duyệt; `~92%` ca chốt khớp tiền mặt tuyệt đối (`ChenhLech = 0`), `~8%` ca có lệch tiền lẻ hợp lệ (`-10.000đ`, `-5.000đ`, `+5.000đ`) với `SoTienThucNhan >= 0`.

---

## 2. Công Cụ Thực Thi Tự Động (`generate-seed-data.mjs`)

Không viết tay hàng trăm câu `INSERT` lặp quy luật. Hãy chạy script sinh dữ liệu đã đóng gói sẵn trong skill này:

### Chế độ A: Sinh mới toàn bộ `database/07_seed_data.sql` (Full Seed — chuẩn cả năm 2026)
Dùng khi cần làm mới toàn bộ dữ liệu mẫu với ~120 khách hàng, lịch sử cả năm 2026 biến thiên tự nhiên và căn chỉnh lợi nhuận mục tiêu:

```powershell
# Sinh file database/07_seed_data.sql với 120 khách hàng (2026-01-01 -> 2026-12-16) và kiểm thử trên DB cô lập
node .\.agents\skills\evo-realistic-seed-generator\scripts\generate-seed-data.mjs --mode full --customers 120 --start-date 2026-01-01 --end-date 2026-12-16 --target-profit 600000000
```

Các tham số tùy chọn cho `--mode full`:
- `--customers <N>`: Tổng số khách hàng khởi tạo (mặc định `120`).
- `--start-date <YYYY-MM-DD>` / `--end-date <YYYY-MM-DD>`: Khoảng ngày lịch sử mô phỏng (mặc định `2026-01-01` đến `2026-12-16`).
- `--target-profit <VND>`: Mức lợi nhuận thuần kỳ vọng của giai đoạn mô phỏng (mặc định `600000000`).
- `--seed <number>`: Hạt giống PRNG (đổi số bất kỳ hoặc bỏ trống để sinh ngẫu nhiên mới hoàn toàn).
- `--apply`: Tự động chạy `.\database\setup_db.ps1` ngay sau khi ghi file SQL.

### Chế độ B: Cập nhật bổ sung dữ liệu hàng ngày (Daily Incremental Update)
Dùng khi cửa hàng sang ngày mới (hoặc muốn nạp thêm 1 hay nhiều ngày hoạt động mới vào CSDL đang chạy mà **không xóa dữ liệu cũ**):

```powershell
# Sinh dữ liệu hoạt động ngẫu nhiên cho một ngày cụ thể (VD: 2026-12-02) và chèn thẳng vào EVO_Laundry
node .\.agents\skills\evo-realistic-seed-generator\scripts\generate-seed-data.mjs --mode daily --date 2026-12-02 --apply

# Hoặc chỉ xuất ra file SQL riêng để xem trước trước khi chạy
node .\.agents\skills\evo-realistic-seed-generator\scripts\generate-seed-data.mjs --mode daily --date 2026-12-02 --out .\database\daily_2026_12_02.sql
```

---

## 3. Quy Trình Kiểm Chứng Bắt Buộc Sau Khi Sinh Dữ Liệu

Sau khi chạy `--mode full --apply`, kiểm tra nhanh 3 tiêu chí độ ngẫu nhiên và toàn vẹn bằng [run-sql.ps1](../sqlserver-schema-and-tsql/scripts/run-sql.ps1):

1. **Kiểm tra phân phối đơn theo ngày không trùng lặp đều nhau:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\.agents\skills\sqlserver-schema-and-tsql\scripts\run-sql.ps1 -Query "SELECT MIN(SoDonDaThanhToan) AS MinDonNgay, MAX(SoDonDaThanhToan) AS MaxDonNgay, COUNT(DISTINCT SoDonDaThanhToan) AS SoMucKhacNhau, SUM(LoiNhuanThuan) AS TongLoiNhuan FROM dbo.vw_BaoCaoTaiChinhTheoNgay WHERE NgayBaoCao BETWEEN '2026-11-01' AND '2026-11-30'"
   ```
   *(Yêu cầu: `MinDonNgay < MaxDonNgay`, `SoMucKhacNhau >= 8` mức số đơn/ngày khác nhau).*
2. **Kiểm tra tổng số khách hàng & SĐT không tuần tự:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\.agents\skills\sqlserver-schema-and-tsql\scripts\run-sql.ps1 -Query "SELECT COUNT(*) AS TongKhach, SUM(CASE WHEN SoDienThoai IS NULL THEN 1 ELSE 0 END) AS KhachVangLai FROM dbo.KHACHHANG"
   ```
3. **Chạy bộ kiểm thử toàn vẹn SQL & BCNF V006:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\.agents\skills\sqlserver-schema-and-tsql\scripts\run-sql.ps1 -File .\database\test_verification.sql
   powershell -ExecutionPolicy Bypass -File .\.agents\skills\sqlserver-schema-and-tsql\scripts\run-sql.ps1 -File .\database\test_bcnf.sql
   ```
