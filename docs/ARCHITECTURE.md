# Kiến trúc – Phòng TMĐT

## Sơ đồ file

```
server.js            http server tự viết: đăng nhập cookie (APP_USER/APP_PASSWORD, SESSION_SECRET),
                     bảng API (GET API{...} + các nhánh POST), file tĩnh public/, PDF phiếu giao hàng
lib/store.js         lưu khóa–giá trị: Postgres nếu có DATABASE_URL (tự lọc chuỗi postgresql://,
                     connectionTimeoutMillis 15000), không thì file data/runtime (mất khi Render khởi động lại)
lib/shopee.js        client Shopee v2 (ký HMAC-SHA256), OAuth shop, đồng bộ, logistics, chat, đánh giá,
                     phí từng đơn, kiểm tra nhanh đơn mới, settings (giá vốn)
lib/data.js          dựng dữ liệu (mẫu hoặc thật – buildLive), mọi truy vấn cho trang:
                     ordersList, inventory, adsHourly, pnl, finance, feesList, reconLive, skuKind, orderFee…
lib/agents.js/_en.js 7 nhân viên AI (prompt + số liệu đưa vào), gọi Claude, có báo cáo dự phòng khi không có key
lib/cskh.js          tin nhắn / đánh giá / gợi ý trả lời (Claude) – có hội thoại mẫu khi chưa nối Shopee
lib/orderops.js      thẻ, người xử lý, bỏ qua đơn (orders:meta), chuẩn bị hàng, in phiếu (file PDF tạm 30 phút)
lib/ledger.js        phiếu thu / phiếu chi (ledger:entries), cộng theo tháng cho lãi lỗ
lib/notify.js        /api/notify cho âm báo mèo (đơn mới + chat chưa đọc)
lib/translate.js     /api/translate cho menu Dịch
lib/i18n.js          dịch phía server (PHRASES + localize) – chỉ cho dữ liệu mẫu / chữ hệ thống
public/index.html    khung trang + thanh trên (logo GIF giữa), nạp app.js, i18n.js, chart.umd.js
public/app.js        toàn bộ giao diện (router theo #/trang), các trang, hộp thoại, lịch tick ngày,
                     in phiếu A6 (mã vạch Code128 tự vẽ), phiếu nhặt hàng, nhập Excel (SheetJS)
public/i18n.js       dịch giao diện: EXACT (thêm mục mới ở đầu `const EXACT = {`), PHRASE, RX, RX_POST;
                     T(); MutationObserver bỏ qua [data-no-i18n]; ngôn ngữ theo cookie `lang`
public/office3d.js   văn phòng 3D (Three.js r187 tự host ở public/vendor/three)
public/style.css     toàn bộ CSS (biến màu --purple/--yellow/--pink do config/brand.js tính; font Roboto + Baloo 2)
config/brand.js      thương hiệu: tên, logo, slogan, đối thủ, màu (env BRAND_* > config/brand.json > mặc định)
tools/demo.js        npm run demo: chạy Shopee giả lập + server + tự nối shop
tools/mock-shopee.js Shopee giả lập cổng 4500 (đơn, kho, ads, escrow, phí từng đơn, logistics, chat,
                     đánh giá). Biến: MOCK_NO_CHAT, MOCK_NO_BATCH, MOCK_NO_TOGETHER. /mock/push?kind=order|chat
```
Phụ thuộc: `pg`, `pdf-lib`. Node ≥ 18 (Render dùng NODE_VERSION 22).

## Biến môi trường (Render)
NODE_VERSION, SESSION_SECRET, APP_USER, APP_PASSWORD, ANTHROPIC_API_KEY, ANTHROPIC_MODEL, SHOPEE_PARTNER_ID, SHOPEE_PARTNER_KEY, (SHOPEE_ENV=test cho sandbox; bỏ khi Live), SHOPEE_HOST (chỉ dùng cho giả lập), DATABASE_URL, PGSSL, PUBLIC_URL, PORT.

## Khóa lưu trữ
| Khóa | Nội dung |
|---|---|
| `shopee:shops` | shop đã nối, token, `sync` (mốc thời gian từng loại đồng bộ, backfill, feeBatch) |
| `shopee:orders:{shop}:{YYYY-MM}` | đơn theo tháng (normOrder: id, ts, date, status, raw_status, items, revenue, carrier, payment, cod, buyer…) |
| `shopee:stock:{shop}` | tồn kho + giá theo SKU |
| `shopee:ads:{shop}`, `adsgmv`, `adsstat`, `adsbal` | quảng cáo theo ngày/giờ, GMV, chỉ số, số dư ví |
| `shopee:escrow:{shop}` | tiền về theo đơn `{payout, released, f:{com,svc,txn,ams,camp,vs,esc,ship,rship}}` |
| `shopee:comments:{shop}` | đánh giá (giữ 1500) |
| `shopee:settings` | `costRatio` (0.65), `costs{sku:giá vốn}`, `costsFile`, `costsAt` |
| `shopee:log` | nhật ký đồng bộ (trang Kết nối) |
| `orders:meta` | thẻ, người xử lý, bỏ qua, mã vận đơn, đã in |
| `ledger:entries` | phiếu thu / chi |

## Lịch đồng bộ (tick mỗi phút, chỉ chạy khi không bận)
Đơn mới/thay đổi 10 phút · tồn kho 1 giờ · quảng cáo 1 giờ (daily đợt 28 ngày, tối đa ~6 tháng; hourly lùi tới 58 ngày) · tiền về 1 giờ · phí từng đơn 10 phút (6000 đơn/lượt, đơn mới quyết toán trước; batch `get_escrow_detail_batch`, dự phòng `get_escrow_detail`) · đánh giá 30 phút · bổ sung vận chuyển cho đơn cũ 4000/lượt. Khi có người mở app: kiểm tra nhanh đơn mới mỗi 90 giây (đơn tạo trong 3 giờ qua), chat chưa đọc lưu tạm 25 giây.

## API Shopee đang gọi
auth_partner / token get & refresh · order get_order_list, get_order_detail · product get_item_list, get_item_base_info, get_model_list, get_comment, reply_comment · ads get_all_cpc_ads_daily_performance / hourly, get_total_balance · payment get_escrow_list, get_escrow_detail(_batch) · logistics get_shipping_parameter, ship_order, get_tracking_number, get_shipping_document_parameter, create_shipping_document, get_shipping_document_result, download_shipping_document · sellerchat get_conversation_list, get_message, send_message, read_conversation.
Lưu ý: người gửi tin xác định bằng so `from_id` với `to_id` của khách. Giờ VN = UTC+7 (ts lưu dạng "giờ VN như UTC").

## API của app
GET: me, daily, monthly, top, perf, wallboard, orders (bộ lọc: status, shop, q, from/to, field, carrier, recon, payment, qty…, ship, tag, skip, assignee, size≤500), inventory, costinfo, ads, ads/hourly (shop, days|dates, today, spike), market, cskh, profit, pnl (shops, year), finance, fees (month, only, sort, q), recon/live (from, to, field=create|paid), ledger (month, type, q), notify (o, c), agents, security, shopee/status.
POST: login, translate, agents/run, cskh/{chats,messages,send,review-reply,review-refresh,draft}, orders/{meta,ship-params,ship,labels}, GET orders/file/<token>.pdf, ledger/{save,delete,import}, shopee/{sync,disconnect,settings}, reconcile/sample.
Không `localize` các API trả dữ liệu thật của khách: cskh (live), notify, ledger, recon/live.

## Công thức
- **Phí từng đơn (thật)**: base = revenue − voucher_shop; com = commission_fee; svc = service_fee; txn = seller_transaction_fee (hoặc credit_card_transaction_fee); other = base − escrow_amount − com − svc − txn (gồm PiShip, vận chuyển shop chịu, AMS, điều chỉnh); payout = escrow_amount. Đã đối chiếu đúng với "Doanh Thu Đơn Hàng" trên Kênh Người Bán.
- **Đơn chưa quyết toán**: ước tính theo tỷ lệ thật trung bình của shop (≥30 đơn thật), không thì mặc định 4% / 3% / 4,9%. Số thật của một shop thú cưng (12/2026): cố định ~13%, dịch vụ ~5%, thanh toán ~4,95%, khác ~1%.
- **Lãi lỗ tháng**: doanh thu thuần = gross − hủy − hoàn − voucher shop (+ bán lẻ); giá vốn = Σ cost(SKU)×SL (cost từ settings.costs, SKU lô "A-B-XXX" dùng "A-B", còn lại 65% giá bán); lãi gộp = thuần − giá vốn; lãi ròng = lãi gộp − phí sàn − quảng cáo (phiếu chi nhóm Quảng cáo) − chi phí vận hành (phiếu chi khác). Tiền thực nhận = tiền sàn đã chuyển + phiếu thu. Phiếu theo shop đang chọn + "Khoản chung".
- **Đối soát thời gian thật**: ĐÃ ĐỐI SOÁT khi có tiền về ví (escrow released); Lệch = Sàn trả − Doanh thu thực tế, chỉ xét đơn đã về ví; sàn trả 0 hiện ✗ "sàn chưa trả".
- **SKU combo**: theo tên phân loại sau " – " (x3, 70gx4, "Combo 3 gói", "12 gói", "Gà + Cá"…; "/ 1 gói", khối lượng, "Size L (50 Miếng)" là lẻ).
- **Ads theo giờ**: ngày đột biến tự nhận khi đơn > 2× trung vị và ≥ 20; Rẻ ≤ 90% CPS TB, Đắt ≥ 120%.
