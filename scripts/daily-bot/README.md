# EVO Laundry — Daily Ops Bot & Windows Task Scheduler

Bộ script tự động chạy ngầm bot `scripts/daily-bot/daily-ops-bot.mjs` trên Windows Task Scheduler.

## Cơ chế chạy tự động

- **Hằng ngày lúc 22:15**: Task `EVO_Laundry_Daily_Ops_Bot` được kích hoạt bởi trigger Daily.
- **Tự nạp bù khi mở máy**: Trigger AtLogOn (trễ 2 phút, cho user hiện tại) tự chạy bot sau khi đăng nhập. Nếu tối hôm trước máy tắt/ngủ, bot sẽ tự xử lý bù các ngày bị lỡ; bot có tính idempotent nên nếu đã nạp rồi sẽ tự bỏ qua trong khoảng 1 giây.
- **Tự dừng**: Cả 2 trigger đều có `EndBoundary` là `2027-01-05T23:59:59`, sau ngày 04/01/2027 task không còn kích hoạt nữa.
- **Không cần quyền Administrator**: Task đăng ký cho user hiện tại với `LogonType Interactive`, `RunLevel Limited`.
- **Chạy ngầm**: PowerShell chạy với `-WindowStyle Hidden`, không mở cửa sổ popup.

## Chạy tay

Chạy trực tiếp bằng Node (từ thư mục repo):

```powershell
# Xem trước, không ghi dữ liệu
node scripts/daily-bot/daily-ops-bot.mjs --dry-run

# Chạy cho một ngày cụ thể
node scripts/daily-bot/daily-ops-bot.mjs --date 2026-12-20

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
```

## Cài đặt / Kiểm tra / Gỡ Task Scheduler

```powershell
# Cài đặt (hoặc cập nhật) task
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/daily-bot/install-scheduler.ps1

# Tùy chọn: đổi giờ chạy hoặc ngày hết hạn
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/daily-bot/install-scheduler.ps1 -RunTime '22:15' -EndDate '2027-01-05'

# Kiểm tra trạng thái task
Get-ScheduledTask -TaskName EVO_Laundry_Daily_Ops_Bot | Format-List TaskName,State
Get-ScheduledTaskInfo -TaskName EVO_Laundry_Daily_Ops_Bot | Format-List LastRunTime,LastTaskResult,NextRunTime
Get-ScheduledTask -TaskName EVO_Laundry_Daily_Ops_Bot | Select-Object -ExpandProperty Triggers

# Gỡ task
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/daily-bot/uninstall-scheduler.ps1
```

## Vị trí file log & SQL backup

- **Log chạy scheduler/bot**: `scripts/daily-bot/logs/scheduler.log`
- **SQL backup**: `scripts/daily-bot/sql/` (file `.bak` do bot tạo)
- **Trạng thái bot**: `scripts/daily-bot/state.json`

Các thư mục/file runtime trên đã được khai báo trong `.gitignore`, không commit lên Git.
