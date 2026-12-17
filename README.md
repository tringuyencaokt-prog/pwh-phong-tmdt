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

## Bước tiếp theo: nối Shopee thật

1. Đăng ký **Shopee Open Platform** (open.shopee.com) → tạo App loại *Seller In-house System* → chờ duyệt → nhận `Partner ID` + `Partner Key`.
2. Ủy quyền từng shop PWH cho app.
3. Thay hàm `build()` trong `lib/data.js` bằng dữ liệu từ API Shopee (`get_order_list`, `get_order_detail`, `get_escrow_detail`, Ads API…). Các hàm truy vấn và giao diện giữ nguyên.
4. Thêm database (Render Postgres) để lưu đơn, lịch sử nhân viên.

## Chạy thử trên máy (không bắt buộc)

Cần Node 18+: `npm start` → mở http://localhost:3000
