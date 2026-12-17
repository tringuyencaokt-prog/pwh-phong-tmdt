# 🐾 Phòng TMĐT – Pet's Warehouse

Dashboard Shopee cho PWH.vn, kèm **7 nhân viên AI** làm việc như một phòng thương mại điện tử.
Bản hiện tại chạy bằng **dữ liệu mẫu** (giả lập, cố định theo ngày) để dựng giao diện và quy trình.

## Gồm những gì

| Nhân viên AI | Việc làm |
|---|---|
| 🐺 👑 Trợ lý Tổng hợp (Husky) | Báo cáo chủ shop mỗi ngày, gom cảnh báo, đề xuất 3 việc ưu tiên, nhận việc và chuyển đúng người |
| 🐈 Sales Admin | Tổng hợp đơn theo trạng thái, danh sách đóng gói theo SKU, đơn sắp quá hạn, đơn hoàn |
| 🦜 Tối ưu quảng cáo | Chi phí và ROAS theo giờ, cảnh báo chiến dịch dưới mục tiêu, gợi ý tăng/giảm ngân sách |
| 🦉 Nghiên cứu thị trường | So giá với Paddy, Petmart, Pet Choice, theo dõi khuyến mãi đối thủ, gợi ý giá giữ lãi ≥ 18% |
| 🐹 Kho | Số ngày bán còn lại, đề xuất nhập hàng 21 ngày, lệch tồn kho với Shopee |
| 🐰 Kế toán | Đối soát tiền Shopee chuyển về, đơn bị trừ tiền bất thường, lãi lỗ theo shop |
| 🐶 CSKH (Pug) | Soạn trả lời Shopee chat, theo dõi đánh giá 1–2 sao, chuyển yêu cầu đổi trả |

Ngoài ra trong văn phòng 3D: 🦁 **Boss** (sư tử vàng đội vương miện, áo choàng vua) đi kiểm tra từng bàn (bấm vào để xem báo cáo) và 🐺 **Security Guard** (sói) canh cổng (bấm vào để xem nhật ký đăng nhập).

Các trang: **🧾 Đối soát** (tải file Excel đối soát xuất từ Shopee, bôi đỏ đơn có *Doanh thu thực tế* khác *Sàn trả*, lọc Lệch/Chưa đối soát, xuất Excel các đơn lệch; file đọc ngay trong trình duyệt và lưu ở trình duyệt đó), **Văn phòng** (bàn làm việc của AI, giao việc bằng @, báo cáo chủ shop, doanh số theo tháng/ngày, hiệu quả bán hàng, Top 10), **Đơn hàng**, **Ads theo giờ**, **Thị trường**, **Kho**, **Lợi nhuận & đối soát**.

## Biến môi trường (Render → Environment)

| Biến | Bắt buộc | Ý nghĩa |
|---|---|---|
| `APP_PASSWORD` | Nên có | Mật khẩu đăng nhập. **Chưa đặt thì ai có link cũng xem được.** |
| `APP_USER` | Không | Tên đăng nhập, mặc định `pwh` |
| `SESSION_SECRET` | Tự tạo | Render tự sinh, không cần đụng |
| `ANTHROPIC_API_KEY` | Không | Có key thì AI chạy thật bằng Claude. Không có thì chạy **chế độ demo** (báo cáo tính sẵn) |
| `ANTHROPIC_MODEL` | Không | Mặc định `claude-haiku-5-5` (rẻ, nhanh). Có thể đổi sang `claude-sonnet-5-5` cho thông minh hơn |
| `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY` | Khi nối Shopee | Lấy ở App trên open.shopee.com |
| `SHOPEE_ENV` | Không | `live` (mặc định) hoặc `test` cho key sandbox |
| `DATABASE_URL` | Nên có | Render Postgres, để lưu bền token và đơn hàng |

## Lấy API key Claude (bạn tự làm, ~3 phút)

1. Vào **console.anthropic.com** → đăng nhập/đăng ký.
2. **Billing** → nạp tiền (tối thiểu $5; Haiku rất rẻ, mỗi lần nhân viên chạy chỉ vài chục đồng).
3. **API Keys** → **Create Key** → đặt tên `pwh-phong-tmdt` → copy key (bắt đầu bằng `sk-ant-`). Key chỉ hiện **một lần**.
4. Vào Render → service `pwh-phong-tmdt` → **Environment** → **Add Environment Variable**:
   `ANTHROPIC_API_KEY` = key vừa copy → **Save, rebuild and deploy**.
5. Mở app, góc trên sẽ đổi từ "AI: chế độ demo" sang "AI: Claude".

> Không gửi key qua Zalo/chat. Ai có key đều tiêu được tiền trong tài khoản.

## Nếu app dừng / lỗi thì làm gì

- **Mở link thấy chờ lâu ~50 giây**: gói Free của Render "ngủ" sau 15 phút không ai vào, lần mở đầu sẽ tự thức dậy. Muốn luôn thức: nâng gói **Starter ($7/tháng)**.
- **App sập hẳn**: Render → service → **Manual Deploy → Deploy latest commit**. Xem lỗi ở tab **Logs**.
- **Nhân viên báo "⚠️ Lỗi lần chạy gần nhất"**: mở nhân viên đó, dòng đỏ ghi lý do. Hay gặp nhất: key sai/hết tiền (`invalid x-api-key`, `credit balance`) → kiểm tra Billing và biến `ANTHROPIC_API_KEY`.
- **Lịch sử chat mất sau khi deploy lại**: bình thường, bản hiện tại lưu trong bộ nhớ. Khi nối dữ liệu thật sẽ thêm database.
- Bạn **tự bật lại được** vì Render và GitHub đều đứng tên bạn.

## Kết nối Shopee thật (đã có sẵn trong app, trang 🔗 Kết nối)

1. Đăng ký **open.shopee.com** (tài khoản nhà phát triển loại Seller) → **App List → Create App**, loại **Seller In House System**, API **v2**.
2. **Redirect URL Domain**: `https://pwh-phong-tmdt.onrender.com`. **IP Whitelist** (nếu Shopee hỏi): Render → service → **Connect → Outbound**.
3. Shopee duyệt → lấy **Partner ID**, **Partner Key** → Render **Environment** thêm `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY` (key sandbox thì thêm `SHOPEE_ENV=test`).
4. Trong app: **🔗 Kết nối → ➕ Kết nối shop Shopee** → đăng nhập từng shop → đồng ý.

App tự: đổi token, làm mới token (access 4 giờ, refresh 30 ngày), tải đơn từ đầu năm, đồng bộ đơn mỗi 10 phút, tồn kho / quảng cáo / tiền về mỗi giờ.
Khi có đơn thật, mọi trang (Văn phòng, Đơn hàng, Ads, Kho, Lợi nhuận, nhân viên AI) dùng số thật; Thị trường và CSKH vẫn là dữ liệu mẫu.

**Nên có thêm:**
- **Render Postgres** → thêm biến `DATABASE_URL` (Internal Database URL). Không có thì token và đơn lưu file tạm, mất khi app khởi động lại.
- **Gói Render Starter** để app không "ngủ" và đồng bộ liên tục.
- **Giá vốn**: đặt % giá vốn mặc định ở trang Kết nối (Shopee không có giá vốn).

**Thử không cần Shopee thật:** `node tools/mock-shopee.js` rồi chạy app với
`SHOPEE_HOST=http://localhost:4500 SHOPEE_PARTNER_ID=1001 SHOPEE_PARTNER_KEY=testkey npm start`.

## Chạy thử trên máy (không bắt buộc)

Cần Node 18+: `npm start` → mở http://localhost:3000
