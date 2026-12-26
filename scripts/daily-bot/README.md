# EVO Laundry — Daily Ops Bot & Windows Task Scheduler

Bộ script tự động chạy ngầm bot `scripts/daily-bot/daily-ops-bot.mjs` trên Windows Task Scheduler, **nạp dữ liệu vận hành theo đúng 3 khung ca làm việc mỗi ngày**.

## Cơ chế chạy tự động theo ca

Task `EVO_Laundry_Daily_Ops_Bot` có **7 trigger** (tách rõ mốc chốt tròn giờ và mở ca mới sau 2 phút bàn giao):

| Trigger | Giờ | Phạm vi xử lý |
|---|---|---|
| Daily 1 | `07:02` | Mở sẵn **Ca Sáng** (`07:00–12:00`) với số dư két đầu ngày (`500.000đ`) |
| Daily 2 | `12:00` | Nạp & chốt **Ca Sáng** (`ThoiGianBanGiao = 12:00:00`), chừa 2 phút bàn giao |
| Daily 3 | `12:02` | Mở sẵn **Ca Chiều** (`12:00–17:00`) nhận đúng số dư két bàn giao từ Ca Sáng |
| Daily 4 | `17:00` | Nạp & chốt **Ca Chiều** (`ThoiGianBanGiao = 17:00:00`), chừa 2 phút bàn giao |
| Daily 5 | `17:02` | Mở sẵn **Ca Tối** (`17:00–22:00`) nhận đúng số dư két bàn giao từ Ca Chiều |
| Daily 6 | `22:00` | Nạp & chốt **Ca Tối** (`22:00:00`) + rút két cuối ngày về `500.000đ` (đóng cửa đêm) |
| AtLogOn | Sau đăng nhập + 2 phút | Tự nạp bù các ca **đã kết thúc** và mở sẵn **ca hiện tại** nếu đang trong khung `07:02–21:59` |

- **Mở sẵn ca hiện tại, không nạp trước đơn mô phỏng**: trong khung `07:02–21:59` (chừa đúng 2 phút bàn giao `07:00–07:01`, `12:00–12:01`, `17:00–17:01`), bot tự mở sẵn đúng ca hiện tại với số dư két đầu ca khớp chính xác mốc két bàn giao/rút két gần nhất (xoay vòng nhân viên quầy `NV002`/`NV003`/`NV005` để bảng lương chia đều; Chủ tiệm luôn thu tiền/chốt ca được, nhân viên quầy thu tiền đúng ca mình đứng tên theo quy tắc `SQL_50133`). Các đơn mô phỏng của ca đó chỉ được nạp & cộng gộp đúng lúc hết ca (`12:00` / `17:00` / `22:00`), giữ nguyên mọi đơn thật nhân viên đã tạo trong ca.
- **Tôn trọng thao tác tay & ngoài giờ hoạt động**: nếu nhân viên đã tự mở ca tay hoặc đã chốt ca đó sớm, bot tự bỏ qua không mở trùng. Ngoài khung `07:00–22:00` (`22:00–07:00`), bot giữ cửa hàng đóng ca (dùng `--open-current` nếu muốn mở trước `CA_SANG` để test ban đêm).
- **Tự nạp bù khi mở máy**: Trigger AtLogOn (trễ 2 phút, cho user hiện tại) chạy bot sau khi đăng nhập; bot tự tính toán và nạp bù mọi ca đã kết thúc tính đến giờ hiện tại. Bot có tính idempotent nên phần đã nạp rồi sẽ tự bỏ qua.
- **Tự dừng**: Cả 4 trigger đều có `EndBoundary` là `2027-01-05T23:59:59` (tức hết ngày `04/01/2027`), sau mốc này task không còn kích hoạt.
- **Không cần quyền Administrator**: Task đăng ký cho user hiện tại với `LogonType Interactive`, `RunLevel Limited`.
- **Chạy ngầm**: PowerShell chạy với `-WindowStyle Hidden`, không mở cửa sổ popup.

## Chạy tay

Chạy trực tiếp bằng Node (từ thư mục repo):

```powershell
# Xem trước, không ghi dữ liệu
node scripts/daily-bot/daily-ops-bot.mjs --dry-run

# Mở sẵn ca hiện tại ngay cả khi đang ngoài giờ 07:00–22:00 (ví dụ test đêm mở trước CA_SANG)
node scripts/daily-bot/daily-ops-bot.mjs --open-current
node scripts/daily-bot/daily-ops-bot.mjs --dry-run --open-current

# Chạy cho một ngày cụ thể
node scripts/daily-bot/daily-ops-bot.mjs --date 2026-12-20

# Chạy cho một ngày và đúng một ca cụ thể (CA_SANG | CA_CHIEU | CA_TOI)
node scripts/daily-bot/daily-ops-bot.mjs --date 2026-12-20 --shift CA_SANG

# Chạy bù tính cả hôm nay
node scripts/daily-bot/daily-ops-bot.mjs --include-today

# Chạy bù đến hết ngày 04/01/2027
node scripts/daily-bot/daily-ops-bot.mjs --until 2027-01-04
```

Hoặc chạy qua wrapper (ghi log vào `scripts/daily-bot/logs/scheduler.log`):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/daily-bot/run-bot.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/daily-bot/run-bot.ps1 -BotArgs '--dry-run'
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/daily-bot/run-bot.ps1 -BotArgs '--date','2026-12-20'
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/daily-bot/run-bot.ps1 -BotArgs '--date','2026-12-20','--shift','CA_SANG'
```

## Cài đặt / Kiểm tra / Gỡ Task Scheduler

```powershell
# Cài đặt (hoặc cập nhật) task với 6 mốc ca 07:02 / 12:00 / 12:02 / 17:00 / 17:02 / 22:00 + AtLogOn
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/daily-bot/install-scheduler.ps1

# Tùy chọn: đổi danh sách mốc giờ ca hoặc ngày hết hạn
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/daily-bot/install-scheduler.ps1 -ShiftTimes '07:02','12:00','12:02','17:00','17:02','22:00' -EndDate '2027-01-05'

# Kiểm tra trạng thái task
Get-ScheduledTask -TaskName EVO_Laundry_Daily_Ops_Bot | Format-List TaskName,State
Get-ScheduledTaskInfo -TaskName EVO_Laundry_Daily_Ops_Bot | Format-List LastRunTime,LastTaskResult,NextRunTime
Get-ScheduledTask -TaskName EVO_Laundry_Daily_Ops_Bot | Select-Object -ExpandProperty Triggers

# Gỡ task
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/daily-bot/uninstall-scheduler.ps1
```

## Vị trí file log & SQL backup

- **Log chạy scheduler/bot**: `scripts/daily-bot/logs/scheduler.log` (và `scripts/daily-bot/logs/bot.log`)
- **SQL backup**: `scripts/daily-bot/sql/` (file `.bak` do bot tạo)
- **Trạng thái bot**: `scripts/daily-bot/state.json`

Các thư mục/file runtime trên đã được khai báo trong `.gitignore`, không commit lên Git.
