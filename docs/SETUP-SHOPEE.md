# Dựng bản cho shop của bạn: Render + Database + Shopee + Claude

Làm lần lượt. Mọi mật khẩu và key **bạn tự dán** vào Render → Environment, không ghi vào code, không commit lên GitHub.

## 1. Lấy code về
- Bấm **Use this template** (hoặc Fork) trên GitHub để có repo của riêng bạn.
- Đổi thương hiệu theo [CUSTOMIZE.md](CUSTOMIZE.md). Thử trên máy: `npm install && npm run demo`.

## 2. Render (web chạy 24/7)
1. render.com → **New → Blueprint** → chọn repo (Render đọc sẵn `render.yaml`), hoặc **New → Web Service**: Node, region Singapore, build `npm install`, start `npm start`.
2. Điền các biến (xem `.env.example`): `APP_USER`, `APP_PASSWORD`, `ANTHROPIC_API_KEY`, các `BRAND_*` nếu không sửa `config/brand.js`.
3. Gói Free ngủ sau ~15 phút không ai vào (mở lại mất ~1 phút, đồng bộ Shopee cũng dừng lúc ngủ). Muốn chạy liên tục: gói Starter, hoặc dùng dịch vụ ping 5 phút/lần (VD UptimeRobot) vào `/healthz`.

## 3. Database (để không mất dữ liệu khi Render khởi động lại)
- Tạo Postgres miễn phí ở neon.tech (region Singapore), copy chuỗi **pooled connection** → biến `DATABASE_URL`.
- Không có `DATABASE_URL` thì app lưu file tạm `data/runtime/` – mất mỗi lần deploy.

## 4. Nhân viên AI (Claude)
- console.anthropic.com → API Keys → tạo key → `ANTHROPIC_API_KEY`. Nạp ít credit là chạy được; `ANTHROPIC_MODEL=claude-haiku-5-5` cho rẻ.
- Không có key: các nhân viên vẫn đưa báo cáo dựng sẵn từ số liệu (chế độ demo).

## 5. Shopee Open Platform
1. open.shopee.com → đăng ký **Seller** (tài khoản của chủ shop) → **App List → Create App**, loại **Seller In House System**, API v2.
2. **Redirect URL Domain** = link Render của bạn (VD `https://ten-app.onrender.com`).
3. Có **Test Partner ID / Key** trước: điền `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY`, `SHOPEE_ENV=test` để thử với shop sandbox.
4. **Go-Live**: Product URL + Redirect = link Render; IP whitelist dải IP outbound của Render (Render → service → Connect → Outbound); nên **tắt PII** nếu không cần thông tin người mua. Shopee duyệt xong cho **Live Partner ID / Key** → xóa `SHOPEE_ENV`, dán key Live.
5. Mở app → **Kết nối** → **Kết nối shop Shopee** → chủ shop đăng nhập và bấm đồng ý. App tự tải đơn từ đầu năm, kho, quảng cáo, tiền về, phí từng đơn, đánh giá.
6. Muốn CSKH trả lời tin nhắn ngay trên web: xin thêm quyền **Seller Chat** cho app trên Open Platform.

## 6. CSKH qua Telegram (tùy chọn)
1. Telegram → **@BotFather** → `/newbot` → nhận **token**.
2. Render → Environment: `TELEGRAM_BOT_TOKEN` = token → deploy. App tự đăng ký webhook (Render có `RENDER_EXTERNAL_URL`).
3. Tạo nhóm Telegram, thêm bot vào nhóm. Trong app: **Kết nối → CSKH qua Telegram → Lấy mã kết nối**, dán lệnh `/ketnoi@tenbot 123456` vào nhóm.
4. Tin nhắn / đánh giá mới được báo vào nhóm kèm câu trả lời AI soạn sẵn: ✅ Gửi · ✏️ Sửa (Reply nội dung mới) · 🔄 Viết lại · ⏭ Bỏ qua. Chỉ gửi cho khách khi có người bấm ✅ Gửi.
5. Thử trên máy không cần bot thật: `npm run mock:telegram` rồi chạy app với `TELEGRAM_BOT_TOKEN=test TELEGRAM_API=http://localhost:4700`.

## 7. Sau khi nối
- **Kho → Nhập giá vốn (Excel)**: file có cột SKU và giá vốn → lãi lỗ tính đúng giá vốn từng mã.
- **Lợi nhuận → Phiếu thu / phiếu chi**: nhập tiền quảng cáo, chi phí vận hành mỗi tháng.
- **Đối soát**: chọn "Shopee · thời gian thực" hoặc kéo file Excel đối soát xuất từ Kênh Người Bán.

## Lỗi hay gặp
| Triệu chứng | Cách sửa |
|---|---|
| `error_sign` khi kết nối | Partner Key dính khoảng trắng, hoặc đang dùng key Test mà thiếu `SHOPEE_ENV=test` (và ngược lại) |
| `error_param` redirect | Redirect URL Domain trên Open Platform phải đúng link Render |
| Quảng cáo báo "date too old" | Shopee chỉ cho xem ~6 tháng gần nhất |
| `package_can_not_print` | Đơn đã giao cho đơn vị vận chuyển, Shopee không cho in lại |
| Không kêu âm báo | Trình duyệt cần bạn bấm vào trang 1 lần |
| Dữ liệu mất sau deploy | Chưa có `DATABASE_URL` |
