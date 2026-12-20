# EVO Laundry — Daily Ops Bot & Windows Task Scheduler

Bộ script tự động chạy ngầm bot `scripts/daily-bot/daily-ops-bot.mjs` trên Windows Task Scheduler, **nạp dữ liệu vận hành theo đúng 3 khung ca làm việc mỗi ngày**.

## Cơ chế chạy tự động theo ca

Task `EVO_Laundry_Daily_Ops_Bot` có **4 trigger**:

| Trigger | Giờ | Phạm vi xử lý |
|---|---|---|
| Daily 1 | `12:05` | Nạp & chốt **Ca Sáng** (`07:00–12:00`) |
| Daily 2 | `17:05` | Nạp & chốt **Ca Chiều** (`12:00–17:00`) |
| Daily 3 | `22:05` | Nạp & chốt **Ca Tối** (`17:00–22:00`) + rút két cuối ngày |
| AtLogOn | Sau đăng nhập + 2 phút | Tự nạp bù các ca **đã kết thúc** tính đến thời điểm hiện tại nếu máy tắt/ngủ bỏ lỡ |

- **Không bao giờ nạp trước ca đang diễn ra**: bot chỉ sinh & chốt dữ liệu cho các ca đã kết thúc (Sáng kết thúc `12:00` → nạp lúc `12:05`; Chiều kết thúc `17:00` → nạp lúc `17:05`; Tối kết thúc `22:00` → nạp lúc `22:05`). Nhờ vậy khi mở app đúng khung ca hiện tại (Sáng `07:00–12:00`, Chiều `12:00–17:00`, Tối `17:00–22:00`), dữ liệu của ca đang chạy luôn để trống/sẵn sàng cho nhân viên thao tác thật, không bị dữ liệu mô phỏng ghi đè.
- **Tự nạp bù khi mở máy**: Trigger AtLogOn (trễ 2 phút, cho user hiện tại) chạy bot sau khi đăng nhập; bot tự tính toán và nạp bù mọi ca đã kết thúc tính đến giờ hiện tại. Bot có tính idempotent nên phần đã nạp rồi sẽ tự bỏ qua.
- **Tự dừng**: Cả 4 trigger đều có `EndBoundary` là `2027-01-05T23:59:59` (tức hết ngày `04/01/2027`), sau mốc này task không còn kích hoạt.
- **Không cần quyền Administrator**: Task đăng ký cho user hiện tại với `LogonType Interactive`, `RunLevel Limited`.
- **Chạy ngầm**: PowerShell chạy với `-WindowStyle Hidden`, không mở cửa sổ popup.

## Chạy tay

Chạy trực tiếp bằng Node (từ thư mục repo):

```powershell
# Xem trước, không ghi dữ liệu
node scripts/daily-bot/daily-ops-bot.mjs --dry-run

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
# Cài đặt (hoặc cập nhật) task với 3 mốc ca 12:05 / 17:05 / 22:05 + AtLogOn
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/daily-bot/install-scheduler.ps1

# Tùy chọn: đổi danh sách mốc giờ ca hoặc ngày hết hạn
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/daily-bot/install-scheduler.ps1 -ShiftTimes '12:05','17:05','22:05' -EndDate '2027-01-05'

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
