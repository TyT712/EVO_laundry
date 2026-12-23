# Triển khai 4 ứng dụng EVO Laundry với chi phí 0đ

Customer, Owner, POS và Shipper là bốn site tĩnh độc lập trên Cloudflare Pages hoặc Vercel. Cả bốn gọi cùng một địa chỉ HTTPS của Cloudflare Worker. Worker đọc địa chỉ Quick Tunnel từ KV và chuyển tiếp API tới Express trên laptop. Express dùng chung CSDL `EVO_Laundry` trên `.\SQLEXPRESS`. Laptop cần bật, có mạng và chạy launcher suốt buổi bảo vệ. Chi phí 0đ áp dụng khi dùng gói miễn phí trong hạn mức và tên miền do nền tảng cấp. [Hạn mức Workers KV](https://developers.cloudflare.com/kv/platform/limits/)

## 1. Tạo Cloudflare Worker và KV

Dùng tài khoản Cloudflare Free, tên miền `workers.dev` và KV Free. Luồng này không cần thẻ Visa. Tạo một token bí mật ngẫu nhiên đủ dài bằng trình quản lý mật khẩu để dùng cho `PROXY_ADMIN_SECRET`.

**Qua Wrangler** (PowerShell, từ thư mục gốc repo)

```powershell
Set-Location .\scripts\deploy\cloudflare-api-proxy
npx.cmd wrangler login
npx.cmd wrangler kv namespace create TUNNEL_KV
```

Bỏ dấu chú thích của khối `[[kv_namespaces]]` trong `wrangler.toml`, giữ `binding = "TUNNEL_KV"` và thay `id` bằng ID namespace vừa tạo. Sau đó chạy:

```powershell
npx.cmd wrangler deploy
npx.cmd wrangler secret put PROXY_ADMIN_SECRET
```

Nhập token khi Wrangler yêu cầu và ghi lại URL Worker được cấp. [Cấu hình Workers KV](https://developers.cloudflare.com/kv/get-started/)

**Qua Dashboard Cloudflare**

1. Trong **Storage & databases → KV**, tạo namespace, ví dụ `evo-laundry-tunnel`.
2. Trong **Workers & Pages**, tạo Worker `evo-laundry-api`. Mở **Edit code**, dán nội dung `cloudflare-api-proxy/worker.js` và deploy.
3. Trong **Bindings**, thêm KV namespace với tên biến `TUNNEL_KV`. Trong **Settings → Variables and Secrets**, thêm `PROXY_ADMIN_SECRET` kiểu **Secret**. Triển khai cấu hình rồi ghi lại URL `workers.dev`.

Mở `https://<worker>/__proxy-health` để kiểm tra `data.ok: true`. `data.hasOrigin` là `false` trước lần đăng ký tunnel đầu tiên.

## 2. Deploy 4 đầu ra frontend

Tạo bốn project Git độc lập từ cùng repo. Đặt **Root directory** là `frontend`, dùng cấu hình Vite và Node.js 24 cho cả bốn. Điền biến môi trường **Production** trước khi build.

- `WORKER` trong bảng là URL gốc HTTPS của Worker, ví dụ `https://evo-laundry-api.your-subdomain.workers.dev`. Frontend tự thêm `/api`.
- `CUSTOMER` và `POS` là URL gốc HTTPS sản xuất của hai site tương ứng, ví dụ `https://evo-customer.pages.dev` và `https://evo-pos.pages.dev`. Dùng URL thực tế, không có dấu `/` cuối. Nếu nền tảng cấp URL sau lần build đầu, cập nhật biến rồi redeploy.

| App | Build command | Output directory | `VITE_APP_TARGET` | `VITE_API_BASE_URL` | `VITE_CUSTOMER_URL` | `VITE_POS_URL` |
| --- | --- | --- | --- | --- | --- | --- |
| Customer | `npm run build:customer` | `dist/customer` | `customer` | `WORKER` | Để trống | Để trống |
| Owner | `npm run build:owner` | `dist/owner` | `owner` | `WORKER` | `CUSTOMER` | `POS` |
| POS | `npm run build:pos` | `dist/pos` | `pos` | `WORKER` | `CUSTOMER` | Để trống |
| Shipper | `npm run build:shipper` | `dist/shipper` | `shipper` | `WORKER` | `CUSTOMER` | Để trống |

Mở trực tiếp link QR `/track/<MaTraCuu>` trên Customer. Tải lại `/shifts` và `/deliveries` trên POS, rồi tải lại `/attendance` trên Shipper. Trên Shipper, kiểm tra `/shipper-manifest.webmanifest`, `/shipper-sw.js`, `/icons/shipper-192.png` và một file JS thực tế trong `/assets/` trả về đúng nội dung. Nếu Cloudflare Pages trả HTML cho các file tĩnh, bỏ `_redirects` khỏi **thư mục đầu ra deploy lên Pages** và dùng fallback SPA tích hợp của Pages. Giữ thư mục đầu ra không có `404.html` ở gốc. [Cloudflare Pages SPA fallback](https://developers.cloudflare.com/pages/configuration/serving-pages/), [Vite trên Vercel](https://vercel.com/docs/frameworks/frontend/vite)

## 3. Cấu hình backend trên laptop

Giữ cấu hình kết nối SQL Server và JWT trong `backend/.env`. Thêm hoặc thay hai dòng sau, dùng bốn URL sản xuất thực tế, phân cách bằng dấu phẩy:

```dotenv
CORS_ORIGINS=https://evo-customer.pages.dev,https://evo-owner.pages.dev,https://evo-pos.pages.dev,https://evo-shipper.pages.dev
TRUST_PROXY=1
```

Khởi động lại backend nếu đang chạy để nạp cấu hình mới. Kiểm tra dịch vụ SQL Server Express đang chạy, CSDL `EVO_Laundry` đã có dữ liệu demo và backend đã cài dependencies.

## 4. Khởi chạy trước giờ bảo vệ và cài EVO Shipper

Cài `cloudflared` một lần bằng `winget install --id Cloudflare.cloudflared -e`, rồi mở lại PowerShell. Từ thư mục gốc repo, sao chép mẫu cấu hình một lần:

```powershell
Copy-Item .\scripts\deploy\.env.deploy.example .\scripts\deploy\.env.deploy
```

Điền URL Worker và token đã cài trong Worker vào file `.env.deploy`, giữ file trên laptop. Ngày bảo vệ, chạy:

```powershell
.\scripts\deploy\start_demo_tunnel.ps1
```

Chờ Local Backend và Worker health báo HTTP 200. Giữ cửa sổ mở trong lúc demo, nhấn `Ctrl+C` khi kết thúc. Nếu tự vận hành backend, dùng `-SkipBackendStart` để kiểm tra và tái sử dụng tiến trình đang chạy.

- **Android (Chrome)** — Mở URL HTTPS của Shipper, chọn menu **⋮ → Cài đặt ứng dụng** hoặc **Thêm vào màn hình chính**, rồi xác nhận. [Trợ giúp Chrome](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid)
- **iPhone (Safari)** — Mở URL HTTPS của Shipper, chọn **Chia sẻ → Thêm vào MH chính**, bật **Mở dưới dạng ứng dụng web** nếu có tùy chọn, rồi chọn **Thêm**. [Hướng dẫn Safari](https://support.apple.com/guide/iphone/iphea86e5236/ios)

## 5. Trình diễn xuyên bốn ứng dụng

1. **POS** — Đăng nhập tài khoản quầy, mở ca, tạo đơn mẫu tại Huế và in phiếu K80 có QR.
2. **Customer** — Dùng điện thoại quét QR trên phiếu. Mở trực tiếp trang tra cứu và đối chiếu trạng thái của đơn vừa tạo.
3. **POS → Shipper** — Cập nhật tiến độ giặt, cân và thu tiền đơn tại quầy. Lập yêu cầu giao trả tận nơi, phân công nhân viên và kiểm tra COD theo trạng thái thanh toán. Mở EVO Shipper trên điện thoại, chấm công rồi cập nhật trạng thái giao nhận.
4. **Owner** — Sau khi POS chốt ca, mở Owner để đối chiếu số liệu ca. Làm mới trang Customer để kiểm tra trạng thái mới của cùng đơn. Kiểm tra `data.db` tại Worker `/api/health` là `EVO_Laundry`.

### Xử lý sự cố

| Triệu chứng | Cách xử lý |
| --- | --- |
| 403 CORS hoặc trình duyệt báo lỗi CORS | Đối chiếu `Origin` của site với `CORS_ORIGINS` (gồm `https://`, không có path hay dấu `/` cuối), rồi khởi động lại backend. Thêm origin preview nếu đang trình diễn trên URL preview. |
| 503 `TUNNEL_OFFLINE` | Kiểm tra `/__proxy-health`, binding `TUNNEL_KV` và hai biến Worker trong `.env.deploy`. Chạy launcher và kiểm tra lại `/api/health`. KV có thể mất khoảng một phút hoặc lâu hơn để cập nhật ở các điểm mạng khác nhau. [Độ trễ đồng bộ KV](https://developers.cloudflare.com/kv/concepts/how-kv-works/) |
| 502 `TUNNEL_UNREACHABLE` hoặc vừa đổi Wi‑Fi | Kiểm tra health cục bộ và log tunnel mà launcher in ra. Nếu tunnel không phục hồi, nhấn `Ctrl+C`, đợi mạng ổn định rồi chạy lại launcher để cập nhật URL tunnel mới. Bốn URL frontend và Worker vẫn dùng như cũ. |
