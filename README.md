# 🐾 Phòng TMĐT – Dashboard Shopee + 7 nhân viên AI

Bảng điều khiển bán hàng Shopee cho một (hoặc nhiều) shop, có **văn phòng 3D** với 7 nhân viên AI (chạy bằng Claude) tự đọc số liệu và báo cáo. Bản đang chạy: **Pet's Warehouse (PWH.vn)**, đã nối Shopee Open Platform (Live). Đổi thương hiệu chỉ cần sửa **một file** – xem [Tùy biến](#-tùy-biến-thành-bản-của-bạn).

![Văn phòng 3D](docs/media/office.gif)

🎬 **Video đi một vòng các trang (1 phút):** [docs/media/demo.mp4](docs/media/demo.mp4)

> Ảnh và video dùng **dữ liệu mẫu** (khách, mã đơn đều là giả).

## Ảnh chụp

| | |
|---|---|
| **Văn phòng** – 7 nhân viên AI, bảng Shopee trên tường ![](docs/screens/office.png) | **Đơn hàng** – lọc, chọn nhiều đơn, chuẩn bị hàng, in phiếu A6 ![](docs/screens/orders.png) |
| **Ads theo giờ** – heatmap ngày × giờ, chọn ngày dạng lịch ![](docs/screens/ads.png) | **Kho** – giá vốn, ngày bán còn lại, lọc SKU lẻ / combo ![](docs/screens/stock.png) |
| **CSKH** – trả lời tin nhắn, đánh giá ngay trên web ![](docs/screens/cskh.png) | **Lợi nhuận** – lãi lỗ theo tháng, nhiều shop, phiếu thu/chi ![](docs/screens/profit.png) |
| **Đối soát** – thời gian thực hoặc file Excel, bôi đỏ đơn lệch ![](docs/screens/recon.png) | **Thị trường** – so giá với đối thủ ![](docs/screens/market.png) |
| **Dịch** – nói / gõ, tự dịch khi ngừng nói ![](docs/screens/translate.png) | **Kết nối Shopee** – OAuth shop, nhật ký đồng bộ ![](docs/screens/connect.png) |

Nút **English** chuyển toàn bộ giao diện sang tiếng Anh: ![](docs/screens/profit-en.png)

## Tính năng (12/2026)

**Nhân viên AI** (Claude, có báo cáo dự phòng khi chưa có API key)
| Nhân vật 3D | Vai trò |
|---|---|
| 🐕 Husky | Trợ lý Tổng hợp – báo cáo cho chủ shop mỗi ngày |
| 🐈 Mèo | Sales Admin – đơn sàn, danh sách đóng gói, đơn hoàn |
| 🦜 Vẹt | Tối ưu quảng cáo – Shopee Ads theo giờ, ROAS |
| 🦉 Cú | Nghiên cứu thị trường – giá, khuyến mãi đối thủ |
| 🐹 Chuột hamster | Kho – sắp hết hàng, lệch tồn với Shopee |
| 🐰 Thỏ | Kế toán – tiền về, phí sàn, lợi nhuận |
| 🐶 Pug | CSKH – tin nhắn, đánh giá xấu, đổi trả |

Cùng Sếp Sư Tử Vàng đi tuần và Sói bảo vệ. Rê chuột vào nhân vật để xem tên, bấm để chat.

**Shopee (dữ liệu thật qua Open Platform API v2)**
- Đơn hàng: đồng bộ 10 phút/lần, kiểm tra nhanh đơn mới 90 giây khi có người mở app; bộ lọc thời gian, vận chuyển, thanh toán, số lượng, thẻ, người xử lý.
- Chọn nhiều đơn → **Chuẩn bị hàng**, **in phiếu giao hàng hàng loạt** (tự nhóm theo đơn vị vận chuyển, gộp PDF), phiếu nhặt hàng.
- **Âm báo "meow meow"** khi có đơn mới hoặc tin nhắn mới.
- Kho: tồn Shopee, giá vốn nhập từ Excel (SKU), lọc SKU lẻ / combo.
- Ads theo giờ: chi phí, đơn, CPS từng giờ; tự đánh dấu ngày đột biến; chọn ngày dạng tick lịch.
- CSKH: đọc / trả lời chat Shopee (cần quyền Seller Chat), trả lời đánh giá, AI gợi ý câu trả lời.
- **Phí sàn thật từng đơn** (cố định, dịch vụ, thanh toán, khác) từ escrow – thu gọn, bấm mới mở chi tiết.
- **Đối soát thời gian thực**: tiền sàn trả so với doanh thu thực tế từng đơn; lệch hoặc sàn trả 0 hiện ✗ đỏ. Vẫn nhận file Excel đối soát của Shopee.
- **Lợi nhuận**: chọn nhiều shop, lãi lỗ 12 tháng = doanh thu thuần − giá vốn − phí sàn − quảng cáo − chi phí vận hành; **phiếu thu / phiếu chi** nhập tay.

**Khác:** đăng nhập 1 tài khoản, song ngữ Việt / Anh, menu Dịch, lưu trữ Postgres (Neon) hoặc file.

## 🚀 Chạy thử trên máy (2 phút, không cần tài khoản gì)

```bash
git clone <repo của bạn> && cd pwh-phong-tmdt
npm install
npm run demo        # Shopee giả lập + app → http://localhost:3000
```
`npm run demo` chạy một **Shopee giả lập** (cổng 4500) và tự nối shop, nên mọi trang đều có số liệu: đơn, kho, ads, chat, phí từng đơn. Chỉ muốn xem dữ liệu mẫu tĩnh: `npm start`.

Cần Node 18 trở lên. Biến môi trường: chép `.env.example` thành `.env`.

## 🎨 Tùy biến thành bản của bạn

1. Bấm **Use this template** (hoặc Fork) để có repo riêng.
2. Sửa `config/brand.js` (hoặc tạo `config/brand.json` theo `config/brand.example.json`, hoặc đặt biến `BRAND_*`):
   ```js
   name: 'Shop Mỹ Phẩm Hoa', short: 'HOA', slogan: 'Đẹp mỗi ngày',
   logo: '/brand/logo.png',                       // đặt file vào public/brand/
   competitors: ['Guardian', 'Hasaki', 'Watsons'],
   colors: { primary: '#0f766e', accent: '#fbbf24', pink: '#f472b6' },
   ```
   → tiêu đề, logo, màu giao diện **và** văn phòng 3D, biển tên, phiếu in, prompt AI, trang Thị trường đổi theo.
3. Muốn sâu hơn (đổi nhân vật 3D, tên / vai trò nhân viên AI, dữ liệu mẫu): xem **[docs/CUSTOMIZE.md](docs/CUSTOMIZE.md)**.
4. Đưa lên mạng + nối Shopee + Claude: **[docs/SETUP-SHOPEE.md](docs/SETUP-SHOPEE.md)**.

## ☁️ Deploy (Render)

`render.yaml` đã sẵn: Web Service Node, Singapore, `npm install` / `npm start`, health check `/healthz`. Render → **New → Blueprint** → chọn repo → điền biến:

| Biến | Bắt buộc | Ghi chú |
|---|---|---|
| `APP_USER`, `APP_PASSWORD` | ✔ | tài khoản đăng nhập web |
| `SESSION_SECRET` | ✔ | Render tự sinh |
| `ANTHROPIC_API_KEY` | | không có → AI chạy chế độ demo |
| `ANTHROPIC_MODEL` | | mặc định `claude-haiku-5-5` |
| `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY` | | từ Shopee Open Platform; `SHOPEE_ENV=test` khi dùng key sandbox |
| `DATABASE_URL` | nên có | Postgres (VD Neon) – không có thì mất dữ liệu khi khởi động lại |
| `BRAND_*` | | thay cho sửa `config/brand.js` |

Mọi key bạn tự dán trên Render, **không commit vào repo**.

## 📁 Cấu trúc

```
server.js            server HTTP (không framework), đăng nhập, API, tiêm thương hiệu vào HTML
config/brand.js      ★ thương hiệu: tên, logo, slogan, đối thủ, màu
lib/shopee.js        client Shopee v2 (ký HMAC), OAuth, đồng bộ, vận chuyển, chat, phí từng đơn
lib/data.js          dữ liệu mẫu / thật, mọi truy vấn cho các trang (lãi lỗ, đối soát, ads…)
lib/agents*.js       7 nhân viên AI (Việt / Anh)
lib/store.js         lưu trữ Postgres hoặc file
public/app.js        giao diện (router theo #/trang)
public/office3d.js   văn phòng 3D (Three.js tự host)
public/i18n.js       dịch giao diện sang tiếng Anh
tools/mock-shopee.js Shopee giả lập để thử
tools/demo.js        npm run demo
docs/                tài liệu, ảnh, video
```
Chi tiết công thức, khóa lưu trữ, API: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

## 📌 Tình hình & việc tiếp theo

- ✅ Đang chạy thật cho Pet's Warehouse: đơn, kho, ads, tiền về, phí từng đơn, đối soát (30 ngày gần nhất: 805 đơn, 0 đơn lệch), giá vốn ~2.450 SKU.
- ⏳ Phân quyền nhiều tài khoản (4 vai trò) – đang chờ chốt.
- 💡 Thị trường: lấy giá thật của shop + giá đối thủ từ website / nhập tay. Nền tối cho trang Ads.

## Bảo mật
- Dữ liệu shop nằm trong database của **bạn**; người lấy code (template) không thấy dữ liệu của shop khác.
- `.env`, `config/brand.json`, `data/runtime*/` đã nằm trong `.gitignore`.
- File `data/doi-soat-shopee-01-12-2026.xlsx` là file đối soát mẫu đã ẩn danh (mã đơn, mã vận đơn, mã giao dịch là giả).
