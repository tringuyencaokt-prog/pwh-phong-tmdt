/* Chuyển ngôn ngữ Tiếng Việt ⇄ English
   - Lưu lựa chọn trong cookie "lang" (server cũng đọc để trả dữ liệu & AI đúng ngôn ngữ)
   - Ở chế độ EN: tự dịch mọi chữ trên giao diện (kể cả phần mới hiện ra) */
(function () {
  const m = document.cookie.match(/(?:^|;\s*)lang=(en|vi)/);
  const LANG = m ? m[1] : 'vi';
  window.LANG = LANG;
  window.LOC = LANG === 'en' ? 'en-US' : 'vi-VN';
  window.DEC = LANG === 'en' ? '.' : ',';
  document.documentElement.lang = LANG;

  // khớp nguyên cả đoạn chữ
  const EXACT = {
    " · máy chủ ": " · host ",
    "⚠️ Key đang là dấu *, hãy bấm biểu tượng con mắt trên Shopee rồi chép lại": "⚠️ The key is just asterisks, click the eye icon on Shopee and copy it again",
    "ký tự": "characters",
    "Mất kết nối tới máy chủ, thử lại nhé.": "Lost connection to the server, please try again.",
    "Chưa có nội dung để dịch.": "Nothing to translate yet.",
    "Tài khoản Claude API đã hết tiền, nạp thêm tại platform.claude.com để dịch tiếp.": "The Claude API account is out of credit, top up at platform.claude.com to keep translating.",
    "Đang dịch hơi nhiều, đợi một chút rồi thử lại nhé.": "Too many translations at once, wait a moment and try again.",
    "Ảnh hoặc văn bản quá lớn.": "The image or text is too large.",
    "Dịch chữ trong ảnh": "Translate text in an image",
    "Chiều dịch": "Translation direction",
    "🌐 Dịch": "🌐 Translate",
    "Dịch": "Translate",
    "Dịch thuật": "Translator",
    "Dịch nhanh cho Sen: gõ, nói hoặc dán ảnh nhãn sản phẩm · dùng API của app, không cần tài khoản Claude": "Quick translator: type, speak or paste a product-label photo · uses the app's API, no Claude account needed",
    "Tự nhận diện": "Auto-detect",
    "Mọi tiếng → Tiếng Việt": "Any language → Vietnamese",
    "Tiếng Việt → Tiếng Anh": "Vietnamese → English",
    "Tiếng Việt → Tiếng Trung": "Vietnamese → Chinese",
    "Văn bản gốc": "Source text",
    "Bản dịch": "Translation",
    "Mọi ngôn ngữ": "Any language",
    "Tiếng Việt": "Vietnamese",
    "Tiếng Anh": "English",
    "Tiếng Trung": "Chinese",
    "Nhập hoặc dán chữ cần dịch… (dán được cả ảnh)": "Type or paste text to translate… (images can be pasted too)",
    "Ảnh": "Image",
    "Nói": "Speak",
    "Đang nghe… bấm để dừng": "Listening… click to stop",
    "Đang dịch…": "Translating…",
    "Dịch tiếp": "Continue",
    "Sao chép": "Copy",
    "Đã chép": "Copied",
    "Dịch ngược": "Reverse",
    "Xoá nội dung": "Clear",
    "Bỏ ảnh": "Remove image",
    "Ngôn ngữ nói": "Speech language",
    "Dịch gần đây": "Recent translations",
    "Xoá lịch sử": "Clear history",
    "Chưa có lượt dịch nào. Lịch sử chỉ lưu trên trình duyệt này.": "No translations yet. History is stored in this browser only.",
    "Bản dịch sẽ hiện ở đây": "The translation will appear here",
    "Mẹo: bấm \"Nói\" rồi nói, ngừng khoảng 1 giây là bản dịch tự hiện (micro vẫn nghe tiếp, bấm lần nữa để tắt). Ctrl + Enter để dịch nhanh. Văn bản dài (tối đa 50.000 ký tự) được chia nhỏ và dịch lần lượt. Tên thương hiệu, số liệu và đơn vị được giữ nguyên.": "Tip: click \"Speak\" and talk; pause for about 1 second and the translation appears (the mic keeps listening, click again to turn it off). Ctrl + Enter to translate. Long text (up to 50,000 characters) is split and translated part by part. Brand names, numbers and units are kept as-is.",
    "Trình duyệt này không hỗ trợ nhận giọng nói. Dùng Chrome hoặc Edge để nói, hoặc gõ chữ.": "This browser does not support speech recognition. Use Chrome or Edge to speak, or type instead.",
    "Bạn đã chặn micro cho trang này. Bấm biểu tượng ổ khoá trên thanh địa chỉ để cho phép lại.": "Microphone is blocked for this page. Click the lock icon in the address bar to allow it.",
    "Một phần bản dịch bị cắt bớt, hãy kiểm tra lại đoạn cuối.": "Part of the translation was trimmed, check the end.",
    "Ảnh quá lớn hoặc không đọc được.": "The image is too large or unreadable.",
    "(ảnh)": "(image)",
    'Kết nối': 'Connect', 'Đối soát': 'Reconcile', 'Văn phòng': 'Office', 'Đơn hàng': 'Orders', 'Ads theo giờ': 'Hourly Ads', 'Thị trường': 'Market', 'Kho': 'Warehouse', 'CSKH': 'Care', 'Lợi nhuận': 'Profit',
    'đăng nhập': 'disabled', '🔓 Chưa bật': '🔓 Login', '🔓 Chưa bật đăng nhập': '🔓 Login disabled', 'Đăng xuất': 'Log out', 'Từ': 'From', 'đến': 'to', 'Gửi': 'Send', 'Tất cả': 'All', 'Ngày': 'Date', 'Shop': 'Shop',
    'Chờ': 'Waiting', 'Loại': 'Type', 'Sao': 'Stars', 'Biên': 'Margin', 'Thiếu': 'Short', 'Ổn': 'OK', 'Đạt': 'On target', 'Chưa': 'Not yet', 'Chi phí': 'Spend', 'Doanh thu': 'Revenue',
    'Doanh số': 'Revenue', 'Quảng cáo': 'Ads', 'Phản hồi': 'Reply', 'Nhận xét': 'Verdict', 'Sản phẩm': 'Product', 'Trạng thái': 'Status', 'Thời gian': 'Time', 'Hạng': 'Rank', 'Số đơn': 'Orders',
    'Kết quả': 'Result', 'Tài khoản': 'Account', 'Tin nhắn': 'Message', 'Nội dung': 'Review', 'Dự kiến': 'Expected', 'Thực nhận': 'Received', 'Mã đơn': 'Order ID', 'Giá vốn': 'COGS',
    'Phí sàn': 'Platform fees', 'Đóng gói': 'Packaging', 'Chiến dịch': 'Campaigns', 'Tồn kho': 'In stock', 'Đang về': 'Incoming', 'Sắp hết': 'Running low', 'đang bật': 'on', 'CHƯA BẬT': 'NOT ENABLED',
    'Hôm nay': 'Today', 'Hôm qua': 'Yesterday', 'Tháng này': 'This month', 'Tháng trước': 'Last month', '7 ngày': '7 days', '30 ngày': '30 days', 'tắt': 'off', 'bật': 'on',
  };
  // thay cụm từ bên trong chữ (cụm dài thay trước)
  const PHRASE = {
    "Tổng quan · 7 nhân viên AI làm việc cho Pet's Warehouse": "Overview · 7 AI staff working for Pet's Warehouse",
    '30 ngày gần nhất · tất cả shop Shopee': 'Last 30 days · all Shopee shops',
    'Quảng cáo theo giờ': 'Hourly advertising', 'Shopee Ads · chi phí, doanh thu và ROAS': 'Shopee Ads · spend, revenue and ROAS',
    'Nghiên cứu thị trường': 'Market research', 'So giá với Paddy, Petmart, Pet Choice': 'Price check vs Paddy, Petmart, Pet Choice',
    'Tồn kho, số ngày bán còn lại, lệch tồn với Shopee': 'Stock, days of cover and Shopee stock mismatches',
    'Lợi nhuận & đối soát': 'Profit & reconciliation', 'Doanh thu − giá vốn − phí sàn − quảng cáo': 'Revenue − COGS − platform fees − ads',
    'Chăm sóc khách hàng': 'Customer care', 'Shopee chat & đánh giá · CSKH 🐶 soạn sẵn câu trả lời': 'Shopee chat & reviews · Customer Care 🐶 drafts the replies',
    '🧪 Dữ liệu mẫu': '🧪 Sample data', 'Số liệu giả lập để dựng giao diện. Nối Shopee Open Platform để có số thật.': 'Simulated numbers for the demo. Connect Shopee Open Platform for real data.',
    'AI: chế độ demo': 'AI: demo mode', 'Chưa có ANTHROPIC_API_KEY trên Render, nhân viên AI trả báo cáo tính sẵn.': 'No ANTHROPIC_API_KEY on Render yet, the AI staff return pre-computed reports.',
    '🔓 App đang': '🔓 The app has', 'chưa đặt mật khẩu': 'no password set', ', ai có link cũng xem được. Vào Render → Environment, thêm': ', anyone with the link can see it. In Render → Environment, add', 'để bật đăng nhập.': 'to enable login.',
    "🐾 Phòng TMĐT · Pet's Warehouse – Boss cần gì, Sen đều có": "🐾 E-commerce Office · Pet's Warehouse – Whatever the boss needs, we've got it",
    "Phòng TMĐT · Pet's Warehouse": "E-commerce Office · Pet's Warehouse",
    'bấm để giao việc': 'click to assign', '↺ Góc nhìn': '↺ Reset view', '⬒ Nhìn từ trên': '⬒ Top view', '⇄ Dây chuyền: bật': '⇄ Pipelines: on', '⇄ Dây chuyền: tắt': '⇄ Pipelines: off', '⇄ Dây chuyền:': '⇄ Pipelines:', 'Doanh số hôm nay': "Today's revenue",
    '🐾 Đang mở cửa văn phòng…': '🐾 Opening the office…', 'Kéo để xoay · bấm vào cảnh rồi lăn chuột để phóng to · rê chuột vào bé thú cưng để xem tên, bấm để giao việc · bấm bảng Shopee trên tường để xem to': 'Drag to rotate · click the scene then scroll to zoom · hover a pet to see its name, click to assign a task · click the Shopee board on the wall to view it large', '📺 Bảng Shopee': '📺 Shopee board',
    'Giao việc: gõ @ để chọn nhân viên (mặc định Trợ lý Tổng hợp)…': 'Assign a task: type @ to pick a staff member (default: Chief Assistant)…',
    'Gửi ➤': 'Send ➤', '📋 Báo cáo cho chủ shop': '📋 Report for the shop owner', 'Báo cáo cho chủ shop': 'Report for the shop owner', 'Trợ lý Tổng hợp gom cảnh báo của cả phòng': 'The Chief Assistant gathers alerts from the whole team',
    '↻ Làm mới': '↻ Refresh', 'Đang soạn báo cáo…': 'Writing the report…', 'Trợ lý đang tổng hợp…': 'The assistant is compiling…', 'Cập nhật vừa xong': 'Updated just now', 'Cập nhật ': 'Updated ',
    'chưa chạy': 'not run yet', 'vừa xong': 'just now', '⏳ Đang làm…': '⏳ Working…', 'Đang làm…': 'Working…', '⚠️ Lỗi lần chạy gần nhất': '⚠️ Last run failed', 'Lỗi lần chạy gần nhất: ': 'Last run failed: ',
    '▶ Chạy nhiệm vụ hằng ngày': '▶ Run daily tasks', 'Chạy nhiệm vụ hằng ngày': 'Run daily tasks', '▶ Chạy': '▶ Run', 'Xóa hội thoại': 'Clear chat', 'Nhiệm vụ của tôi': 'My tasks', ' · AI: chế độ demo': ' · AI: demo mode',
    'Doanh số (cách tính của Shopee): giá sau giảm × số lượng, mọi đơn đã xác nhận (kể cả đơn hủy sau xác nhận), theo ngày đặt đơn. Bấm vào cột để xem từng ngày của tháng đó.': 'Revenue (Shopee method): discounted price × quantity for every confirmed order (including orders cancelled after confirmation), by order date. Click a bar to see that month day by day.',
    'Doanh số (như Shopee)': 'Revenue (Shopee method)', 'Doanh số thực (trừ đơn hủy)': 'Net revenue (excl. cancelled)', '← Theo tháng': '← By month',
    ' đơn đã xác nhận': ' confirmed orders', ' đơn (không tính hủy)': ' orders (excl. cancelled)', 'Giá trị TB/đơn: ': 'Avg order value: ', '✓ Cập nhật mỗi giờ': '✓ Updated hourly',
    'Hiệu quả bán hàng': 'Sales performance', 'Tất cả shop': 'All shops', 'Đã chọn ': 'Selected ', '/2 chỉ số, bấm vào ô để bật/tắt. Nét liền là kỳ này, nét đứt là kỳ trước.': '/2 metrics, click a tile to toggle. Solid line = this period, dashed = previous period.',
    'Doanh số (chưa trừ hủy)': 'Revenue (incl. cancelled)', 'Doanh số đơn hủy': 'Cancelled revenue', 'Doanh số đã trừ hủy': 'Net revenue', 'Giá trị TB/đơn (AOV)': 'Avg order value (AOV)', 'Chi phí quảng cáo': 'Ad spend',
    ' so với kỳ trước': ' vs previous period', 'chưa có kỳ trước': 'no previous period', '🏆 Top 10 sản phẩm bán chạy': '🏆 Top 10 best sellers', '% doanh số': '% of revenue', 'SL bán': 'Units', 'Lượt truy cập': 'Visits', 'Tỉ lệ chuyển đổi': 'Conversion',
    'Đang ads': 'Advertised', 'Chưa có đơn trong kỳ này 🐾': 'No orders in this period 🐾', 'Không có ai': 'No one',
    'Tìm mã đơn, SKU, tên sản phẩm…': 'Search order ID, SKU, product…', '📦 Nhờ Sales Admin lập danh sách đóng gói': '📦 Ask Sales Admin for a packing list', 'Tiền hàng': 'Amount', 'Không có đơn nào 🐾': 'No orders 🐾',
    'Doanh thu từ ads': 'Ad revenue', 'Lượt click · CPC TB': 'Clicks · avg CPC', '📣 Chi phí và doanh thu ads theo giờ': '📣 Hourly ad spend and revenue', 'Cột là chi phí từng shop, đường là doanh thu từ quảng cáo': 'Bars = spend per shop, line = revenue from ads',
    '🦜 Hỏi Tối ưu quảng cáo': '🦜 Ask Ads Optimization', 'ROAS = doanh thu ads ÷ chi phí. Đỏ là dưới mục tiêu.': 'ROAS = ad revenue ÷ spend. Red = below target.', 'ROAS / mục tiêu': 'ROAS / target',
    'Chưa chạy': 'Not running', 'Nên tăng ngân sách': 'Increase budget', 'Dưới mục tiêu': 'Below target', 'Chi phí · ': 'Spend · ', 'Doanh thu ads': 'Ad revenue',
    'Mã đang theo dõi': 'SKUs tracked', 'Đắt hơn đối thủ >3%': '>3% pricier than rivals', 'Rẻ hơn đối thủ >3%': '>3% cheaper than rivals', 'Khuyến mãi đối thủ': 'Competitor promos', '🔎 So giá với đối thủ hôm nay': "🔎 Today's competitor price check",
    'Chênh lệch tính với giá rẻ nhất trong 3 đối thủ': 'Gap vs the cheapest of 3 competitors', '🦉 Nhờ Nghiên cứu thị trường đề xuất giá': '🦉 Ask Market Research for prices', 'Giá PWH': 'PWH price', 'Chênh lệch': 'Gap',
    'Gần hết (< 3 ngày)': 'Almost out (< 3 days)', 'Sắp hết (3–7 ngày)': 'Running low (3–7 days)', 'Lệch tồn với Shopee': 'Shopee stock mismatch', 'Giá trị tồn (giá vốn)': 'Stock value (cost)', '🏷️ Tồn kho & số ngày bán còn lại': '🏷️ Stock & days of cover',
    'Tốc độ bán tính theo 14 ngày gần nhất. "Giữ cho đơn" là hàng của đơn chờ lấy/chờ xác nhận.': 'Sales speed = last 14 days. "Reserved" = items in orders waiting to ship or be confirmed.', '🐹 Nhờ Kho lập đơn nhập': '🐹 Ask Warehouse for a reorder',
    'Tồn Shopee': 'Shopee stock', 'Giữ cho đơn': 'Reserved', 'Bán/ngày': 'Sold/day', 'Còn bán được': 'Days of cover', 'Nhập gấp': 'Reorder now',
    '💰 Lãi lỗ theo shop': '💰 Profit & loss by shop', ' · không tính đơn hủy/hoàn': ' · excl. cancelled/returned', '🐰 Hỏi Kế toán': '🐰 Ask Accounting',
    '🧾 Đối soát tiền về (30 ngày)': '🧾 Payout reconciliation (30 days)', 'Đơn đã giao thành công so với tiền Shopee chuyển về (sau 7 ngày). Phí sàn giả định: cố định 4%, dịch vụ 3%, thanh toán 4,9%.': 'Delivered orders vs money paid out by Shopee (after 7 days). Assumed fees: fixed 4%, service 3%, payment 4.9%.',
    'Đơn đã giao': 'Delivered orders', 'Dự kiến về': 'Expected', 'Đã về': 'Received', 'Còn chờ': 'Pending', 'Đơn lệch': 'Mismatches', '⚠️ Đơn về thiếu tiền': '⚠️ Orders paid short', 'Lý do (theo báo cáo sàn)': 'Reason (per platform report)',
    'Tin chưa trả lời': 'Unanswered chats', 'Tỉ lệ trả lời · phản hồi TB': 'Reply rate · avg response', 'Đánh giá TB (7 ngày)': 'Avg rating (7 days)', 'Yêu cầu đổi trả': 'Exchange requests',
    '💬 Tin nhắn Shopee chat (2 ngày)': '💬 Shopee chat (2 days)', 'Bấm "Soạn trả lời" để CSKH 🐶 viết câu trả lời theo tồn kho và trạng thái đơn': 'Click "Draft reply" and Customer Care 🐶 writes an answer based on stock and order status',
    'Chưa trả lời': 'Unanswered', '🐶 Nhờ CSKH xử lý hết': '🐶 Ask Customer Care to handle all', 'Shop · Khách': 'Shop · Customer', 'Hỏi tồn kho': 'Stock question', 'Hỏi giao hàng': 'Delivery question', 'Hỏa tốc': 'Instant delivery',
    'Tư vấn': 'Advice', 'Đổi trả': 'Exchange', 'Mua sỉ': 'Wholesale', '🐶 Soạn trả lời': '🐶 Draft reply', 'Đã trả lời hết khách rồi 🎉': 'All customers answered 🎉', 'Đã trả lời': 'Answered',
    '⭐ Đánh giá 7 ngày': '⭐ Reviews (7 days)', 'Đánh giá 1–2 sao cần phản hồi trong ngày để giữ điểm shop': '1–2 star reviews need a reply the same day to protect the shop score', 'Đã phản hồi': 'Replied', 'Cần xử lý gấp': 'Urgent',
    'Sói Bảo vệ': 'Wolf Guard', 'Canh cổng văn phòng · ghi lại mọi lượt đăng nhập': 'Guards the office gate · logs every sign-in', 'Tình hình an ninh': 'Security status', 'Đăng nhập sai trong 24 giờ: ': 'Failed logins in 24h: ', 'Đăng nhập: ': 'Login: ',
    ' – ai có link cũng vào được': ' – anyone with the link can get in', ' ⚠️ nhiều bất thường, nên đổi mật khẩu': ' ⚠️ unusual, consider changing the password', 'Sai 10 lần liên tiếp sẽ bị khóa 15 phút': '10 failed attempts in a row = 15-minute lock',
    'Ca trực bắt đầu: ': 'Shift started: ', ' (nhật ký lưu tạm, mất khi app khởi động lại)': ' (temporary log, cleared when the app restarts)', 'Chưa có lượt ra vào nào trong ca trực này 🐺': 'No sign-ins during this shift yet 🐺',
    '🦁 Boss đang đi kiểm tra từng bàn. Đây là báo cáo Boss đọc mỗi ngày 👇': '🦁 The Boss is checking every desk. This is the report the Boss reads daily 👇',
    'Sếp Sư Tử Vàng': 'Golden Lion Boss', ' · đang xem ': ' · checking ', '🐺 Bảo vệ Sói': '🐺 Wolf Guard', 'Bảo vệ Sói': 'Wolf Guard', ' · đang làm…': ' · working…', ' · ⚠️ lỗi': ' · ⚠️ error',
    'Lập danh sách đóng gói các đơn chờ lấy hàng theo SKU và chỉ ra đơn sắp quá hạn.': 'Build the packing list by SKU for orders ready to ship and flag orders close to the deadline.',
    'Phân tích quảng cáo hôm nay: chiến dịch nào lỗ, nên tăng/giảm ngân sách ra sao, khung giờ nào hiệu quả?': 'Analyse today’s ads: which campaigns lose money, how to change budgets, and which hours work best?',
    'Đề xuất điều chỉnh giá cho các mã đang đắt hơn đối thủ, nhưng vẫn giữ lãi tối thiểu 18%.': 'Suggest new prices for SKUs that are pricier than competitors while keeping at least an 18% margin.',
    'Lập đề xuất nhập hàng cho các mã sắp hết, đủ bán 21 ngày, và liệt kê mã lệch tồn với Shopee.': 'Draft a 21-day reorder for SKUs running low and list SKUs whose Shopee stock is mismatched.',
    'Báo cáo lợi nhuận tháng này và các đơn bị trừ tiền bất thường.': 'Report this month’s profit and orders with unusual deductions.',
    'Soạn câu trả lời cho tất cả tin nhắn chưa trả lời và đánh giá 1–2 sao.': 'Draft replies to all unanswered chats and 1–2 star reviews.',
    'Chạy nhiệm vụ hằng ngày và báo cáo kết quả.': 'Run the daily tasks and report the results.',
    'Lợi nhuận ': 'Profit ', '(đơn sàn + giá vốn + phiếu thu chi)': '(marketplace orders + COGS + receipts/expenses)', '✓ Tính lúc ': '✓ Computed at ', 'Lãi lỗ theo tháng': 'Monthly P&L',
    'Doanh thu thuần ': 'Net revenue ', 'Doanh thu thuần': 'Net revenue', 'Lãi gộp': 'Gross profit', 'Biên lãi gộp ': 'Gross margin ', 'Biên lãi gộp': 'Gross margin', ' doanh thu thuần': ' of net revenue', ' doanh thu · ROAS ': ' of revenue · ROAS ',
    'Chi phí vận hành': 'Operating costs', 'Đóng gói ': 'Packaging ', ' + phiếu chi ': ' + expenses ', 'Lãi ròng ước tính': 'Estimated net profit', 'Biên lãi ròng ': 'Net margin ', 'Biên lãi ròng': 'Net margin',
    'Tiền sàn đã chuyển': 'Paid out by Shopee', 'Còn chờ về ': 'Still pending ', 'Tiền còn chờ về': 'Still pending', ' đơn · AOV ': ' orders · AOV ', 'Chỉ số': 'Metric',
    'ĐƠN HÀNG': 'ORDERS', 'DOANH THU': 'REVENUE', 'GIÁ VỐN': 'COST OF GOODS', 'PHÍ SÀN': 'PLATFORM FEES', 'QUẢNG CÁO': 'ADVERTISING', 'CHI PHÍ VẬN HÀNH': 'OPERATING COSTS', 'LÃI RÒNG': 'NET PROFIT', 'DÒNG TIỀN': 'CASH FLOW',
    'Đơn đã xác nhận': 'Confirmed orders', 'Đơn hủy': 'Cancelled orders', 'Đơn thành công': 'Successful orders', 'Đơn hoàn/trả hàng': 'Returned orders', 'Doanh thu trước hủy': 'Revenue before cancellations',
    '− Đơn hủy': '− Cancelled', '− Hàng hoàn về kho': '− Returned goods', '+ Bán lẻ': '+ Retail', 'Giá vốn hàng bán': 'Cost of goods sold', 'Phí cố định (4%)': 'Fixed fee (4%)', 'Phí dịch vụ (3%)': 'Service fee (3%)',
    'Phí thanh toán (4,9%)': 'Payment fee (4.9%)', 'Tổng phí sàn': 'Total platform fees', 'ROAS ước tính': 'Estimated ROAS', 'Đóng gói (3.500đ/đơn)': 'Packaging (3,500₫/order)', 'Phiếu chi khác': 'Other expenses', 'Tổng chi phí vận hành': 'Total operating costs',
    '* Tháng hiện tại chưa trọn tháng. Phí sàn giả định: cố định 4%, dịch vụ 3%, thanh toán 4,9%. Đóng gói 3.500đ/đơn thành công.': '* Current month is not complete. Assumed fees: fixed 4%, service 3%, payment 4.9%. Packaging 3,500₫ per successful order.',
    'Tất cả shop (': 'All shops (',
    'Đối soát Shopee': 'Shopee reconciliation', 'Đối chiếu doanh thu thực tế với tiền sàn trả · đơn lệch được bôi đỏ': 'Actual revenue vs Shopee payout · mismatched orders highlighted in red',
    '🧾 Đối soát Shopee': '🧾 Shopee reconciliation', 'Đang mở file…': 'Opening file…', '📥 Tải file đối soát (.xlsx)': '📥 Upload reconciliation file (.xlsx)', 'Xóa file này khỏi trình duyệt': 'Remove this file from the browser',
    '📂 Kéo thả file Excel đối soát Shopee vào đây (file xuất từ Shopee: ': '📂 Drag & drop the Shopee reconciliation Excel here (exported from Shopee: ', '). File chỉ đọc trong trình duyệt của bạn, không gửi đi đâu.': '). The file is read only in your browser and is not uploaded anywhere.',
    'Chi tiết đơn': 'Order details', ' Dòng bôi đỏ: ': ' Red rows: ', ' khác ': ' differs from ', ', cần kiểm tra. Đơn lệch luôn được đưa lên đầu bảng.': ', please check. Mismatched orders are always pinned to the top.',
    'Tìm mã đơn, mã vận đơn…': 'Search order ID, tracking number…', ' Hiện cột phí toàn 0': ' Show all-zero fee columns', '⬇️ Xuất Excel dòng lệch': '⬇️ Export mismatches to Excel', 'Tất cả đơn vị vận chuyển': 'All carriers',
    'Chưa đối soát': 'Not reconciled', 'Đã đối soát': 'Reconciled', 'ĐÃ ĐỐI SOÁT': 'RECONCILED', 'CHƯA ĐỐI SOÁT': 'NOT RECONCILED', 'Lệch': 'Mismatch', '(Sàn trả − Thực tế)': '(Payout − Actual)',
    'Tổng đơn': 'Total orders', ' đã đối soát · ': ' reconciled · ', ' chưa': ' pending', 'Tổng giá trị': 'Total value', 'Theo cột "Tổng giá trị"': 'From the "Total value" column', 'Phí và thuế': 'Fees & taxes', ' tổng giá trị': ' of total value',
    'Doanh thu thực tế': 'Actual revenue', 'Ước tính ': 'Estimated ', 'Sàn trả': 'Shopee payout', 'Tiền Shopee đã trả': 'Money paid by Shopee', 'Chênh lệch': 'Difference', 'Sàn trả − Doanh thu thực tế': 'Payout − Actual revenue', 'Đơn lệch': 'Mismatched orders',
    'Bấm để xem các đơn lệch': 'Click to see mismatched orders', 'Khớp hết 🎉': 'All matched 🎉', 'Không có đơn nào khớp bộ lọc 🐾': 'No orders match the filter 🐾', 'Chưa có dữ liệu 🐾': 'No data yet 🐾', 'Chưa có file': 'No file',
    'Chưa có file đối soát. Tải file Excel xuất từ Shopee lên để bắt đầu.': 'No reconciliation file yet. Upload the Excel exported from Shopee to start.', '✅ Không có đơn lệch để xuất': '✅ No mismatched orders to export',
    'Mã đơn hàng': 'Order ID', 'Trạng thái': 'Status', 'Cửa hàng': 'Store', 'Ngày tạo': 'Created', 'Ngày bàn giao': 'Handed over', 'Ngày thanh toán': 'Paid on', 'Mã giao dịch': 'Transaction ID', 'Đơn vị vận chuyển': 'Carrier', 'Mã vận đơn': 'Tracking no.',
    'Phí hoa hồng': 'Commission', 'Phí dịch vụ': 'Service fee', 'Phí giao dịch người bán': 'Seller transaction fee', 'Hoàn xu người bán': 'Seller coin refund', 'Thuế khấu trừ': 'Withholding tax', 'Phí hoàn/trả': 'Return fee', 'Phí tiếp thị liên kết': 'Affiliate fee',
    'Phí PiShip': 'PiShip fee', 'Nạp Ví Quảng Cáo': 'Ads wallet top-up', 'Voucher cửa hàng': 'Shop voucher', 'Chênh lệch phí vận chuyển': 'Shipping fee difference', 'Doanh thu ước tính': 'Estimated revenue', 'Ghi chú': 'Note',
    'Điểm nhận hàng': 'Pickup point', 'Hàng Cồng Kềnh': 'Bulky', 'Hỏa Tốc - Ưu Tiên': 'Express - Priority', 'Giao Hàng Nhanh': 'Giao Hang Nhanh', ' đơn · ngày tạo ': ' orders · created ', 'nhập lúc ': 'imported ', ' đơn · ': ' orders · ',
    '⚠️ Trình duyệt hết chỗ lưu, file chỉ xem được đến khi tải lại trang.': '⚠️ Browser storage is full; the file is only kept until you reload.', 'Không tải được thư viện đọc Excel': 'Could not load the Excel reader',
    'API chưa nạp tiền · đang demo': 'API has no credit · demo mode', 'API key lỗi · đang demo': 'API key error · demo mode',
    'Tài khoản API Claude chưa có tiền. Nạp tại platform.claude.com/settings/billing, app sẽ tự dùng Claude.': 'The Claude API account has no credit. Buy credits at platform.claude.com/settings/billing and the app will switch to Claude automatically.',
    'API key trên Render không dùng được. Tạo key mới và cập nhật ANTHROPIC_API_KEY.': 'The API key on Render does not work. Create a new key and update ANTHROPIC_API_KEY.',
    'Kết nối Shopee': 'Shopee connection', 'Lấy dữ liệu thật từ Shopee Open Platform': 'Pull real data from Shopee Open Platform', '🔗 Kết nối Shopee Open Platform': '🔗 Shopee Open Platform connection',
    ' · môi trường ': ' · environment ', 'LIVE (thật)': 'LIVE', 'SANDBOX (thử)': 'SANDBOX (test)', 'Chưa có Partner ID / Partner Key trên Render': 'No Partner ID / Partner Key on Render yet', ' · lưu trữ: ': ' · storage: ', 'Postgres (bền)': 'Postgres (persistent)', 'file tạm': 'temporary file',
    '➕ Kết nối shop Shopee': '➕ Connect a Shopee shop', '⏳ Đang đồng bộ…': '⏳ Syncing…', '🔄 Đồng bộ ngay': '🔄 Sync now', '⚠️ Đang lưu token và đơn hàng vào ': '⚠️ Tokens and orders are stored in a ',
    '. Trên Render gói Free, dữ liệu này mất khi app khởi động lại và phải bấm kết nối lại. Nên tạo ': '. On the Render Free plan this data is lost when the app restarts and you must reconnect. Create a ', ' rồi thêm biến ': ' and add the variable ',
    '📝 Các bước để kết nối': '📝 Steps to connect', 'Làm một lần. Sau đó app tự đồng bộ đơn mỗi 10 phút, tồn kho, quảng cáo và tiền về mỗi giờ.': 'Do this once. The app then syncs orders every 10 minutes and stock, ads and payouts every hour.', '📝 Các bước (để tham khảo)': '📝 Steps (for reference)',
    'Vào ': 'Go to ', ' → đăng ký tài khoản nhà phát triển (loại ': ' → register a developer account (type ', 'App List → Create App': 'App List → Create App', ', loại ': ', type ', ', API ': ', API ', 'Điền ': 'Enter ', 'Chép': 'Copy',
    ' (nếu Shopee yêu cầu): lấy IP ở Render → service ': ' (if Shopee asks): get the IPs in Render → service ', 'Shopee duyệt xong → lấy ': 'Once Shopee approves → copy the ', ' và ': ' and ', ' trong trang App.': ' from the App page.',
    'Render → ': 'Render → ', ': thêm ': ': add ', ' (dùng key sandbox thì thêm ': ' (for sandbox keys also add ', 'Quay lại trang này, bấm ': 'Come back here, click ', ', đăng nhập tài khoản từng shop và đồng ý.': ', sign in with each shop account and approve.',
    '🛍️ Shop đã kết nối': '🛍️ Connected shops', 'Đơn đã tải': 'Orders loaded', 'Mã SKU': 'SKUs', 'Ngày có ads': 'Days with ads', 'Đơn có tiền về': 'Orders paid out', 'Đồng bộ lần cuối': 'Last sync', 'Token hết hạn': 'Token expires',
    'Cần kết nối lại': 'Reconnect needed', '⏳ Đang tải đơn cũ (': '⏳ Loading past orders (', '⏳ Đang đồng bộ': '⏳ Syncing', '✓ Đang chạy': '✓ Running', 'Ngắt': 'Disconnect', 'Ngắt kết nối và xóa dữ liệu đã tải của shop này': 'Disconnect and delete the data loaded for this shop',
    'Chưa có shop nào. ': 'No shops yet. ', 'Bấm ': 'Click ', ' ở trên.': ' above.', 'Làm theo các bước ở trên để lấy Partner ID / Key.': 'Follow the steps above to get the Partner ID / Key.',
    '💰 Giá vốn': '💰 Cost of goods', 'Shopee không có giá vốn. Lãi gộp và lãi ròng được tính bằng tỉ lệ giá vốn mặc định dưới đây, cho tới khi có giá vốn từng mã.': 'Shopee has no cost data. Gross and net profit use the default cost ratio below until per-SKU costs are added.',
    'Giá vốn mặc định = ': 'Default cost = ', ' % giá bán': ' % of selling price', 'Lưu': 'Save', ' mã đã có giá vốn riêng': ' SKUs have their own cost', '📜 Nhật ký đồng bộ': '📜 Sync log', 'Chưa có hoạt động 🐾': 'No activity yet 🐾',
    '🔗 Dữ liệu thật Shopee': '🔗 Live Shopee data', 'Đơn hàng, tồn kho, quảng cáo, tiền về lấy từ Shopee. Trang Thị trường và CSKH vẫn là dữ liệu mẫu.': 'Orders, stock, ads and payouts come from Shopee. Market and Customer care pages are still sample data.',
    '🧪 Trang này vẫn dùng ': '🧪 This page still uses ', 'dữ liệu mẫu': 'sample data', ' (Shopee chưa có API cho phần này hoặc chưa được nối). Các trang đơn hàng, quảng cáo, kho, lợi nhuận đã dùng số thật.': ' (no Shopee API for this part yet, or not connected). Orders, ads, warehouse and profit pages use real numbers.',
    'Chưa có tồn': 'No stock data', 'Tất cả chiến dịch (Shopee Ads)': 'All campaigns (Shopee Ads)', '⚠️ Chưa có SHOPEE_PARTNER_ID / SHOPEE_PARTNER_KEY trên Render.': '⚠️ SHOPEE_PARTNER_ID / SHOPEE_PARTNER_KEY are not set on Render.', '⚠️ Nhập từ 0 đến 99': '⚠️ Enter 0 to 99',
    'Ngắt kết nối và xóa dữ liệu đã tải của shop này?': 'Disconnect and delete the data loaded for this shop?', '🔄 Đang đồng bộ…': '🔄 Syncing…',
    ' (kỳ trước)': ' (previous)', 'Đang tải…': 'Loading…', 'Tổng quan': 'Overview', '⚠️ Lỗi: ': '⚠️ Error: ', 'Tổng': 'Total',
  };
  const RX = [
    [/^✅ Đã kết nối shop (\S+)\. Đang tải đơn từ đầu năm…$/, '✅ Shop $1 connected. Loading orders since January…'], [/^✅ Đã lưu giá vốn mặc định (\d+)%$/, '✅ Default cost saved: $1%'], [/^🔄 Đang đồng bộ shop (\S+)$/, '🔄 Syncing shop $1'], [/^📋 Đã chép (.+)$/, '📋 Copied $1'],
    [/^✅ Đã đọc (\d+) đơn từ (.+)$/, '✅ Read $1 orders from $2'],
    [/^Không thấy cột "Mã đơn hàng". Hãy dùng file đối soát xuất từ Shopee.$/, 'Column "Mã đơn hàng" (Order ID) not found. Please use the reconciliation file exported from Shopee.'],
    [/^(\d+) shop$/, '$1 shops'],
    [/^Soạn câu trả lời cho khách (\S+) \((.+), chờ (\d+) phút\): "(.*)" \(SKU (\S+), đơn (\S+)\)$/, 'Draft a reply for customer $1 ($2, waiting $3 min): "$4" (SKU $5, order $6)'],
    [/^Phòng ban · (\d+)$/, 'Departments · $1'],
    [/Doanh số (\d{4}) theo tháng/, 'Revenue $1 by month'],
    [/Doanh số tháng (\d+)\/(\d{4}) theo ngày/, 'Revenue for $1/$2 by day'],
    [/Tổng cả năm (\d{4}): /, 'Total for $1: '],
    [/(\d+) phút trước/, '$1 min ago'], [/(\d+) giờ trước/, '$1 h ago'],
    [/ · (\d+) đơn hủy/, ' · $1 cancelled'], [/([\d.,]+%) doanh số/, '$1 of revenue'],
    [/^Giao việc cho (.+)… \(Ctrl\+Enter để gửi\)$/, 'Assign a task to $1… (Ctrl+Enter to send)'],
    [/([\d.,]+) đơn · trang (\d+)\/(\d+)/, '$1 orders · page $2/$3'],
  ];
  const RX_POST = [[/([\d.,∞]+) ngày/g, '$1 days'], [/([\d.,]+) phút/g, '$1 min']];
  const PKEYS = Object.keys(PHRASE).sort((a, b) => b.length - a.length);
  const VN = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđĐÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂƠƯẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴỶỸ]/;

  function T(s) {
    if (LANG !== 'en' || typeof s !== 'string') return s;
    const mm = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (EXACT[mm[2]]) return mm[1] + EXACT[mm[2]] + mm[3];
    if (!VN.test(s)) return s;
    let out = s;
    for (const [re, rep] of RX) out = out.replace(re, rep);
    for (const k of PKEYS) if (out.includes(k)) out = out.split(k).join(PHRASE[k]);
    for (const [re, rep] of RX_POST) out = out.replace(re, rep);
    return out;
  }
  window.T = T;

  // ---- dịch DOM ----
  function fix(node) {
    if (node.nodeType === 3) {
      const p = node.parentNode; if (!p || p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE' || (p.closest && p.closest('[data-no-i18n]'))) return;
      const t = T(node.data); if (t !== node.data) node.data = t;
    } else if (node.nodeType === 1) {
      if (node.closest && node.closest('[data-no-i18n]')) return;
      for (const a of ['placeholder', 'title', 'aria-label']) { const v = node.getAttribute(a); if (v) { const t = T(v); if (t !== v) node.setAttribute(a, t); } }
      if (node.nodeName === 'SCRIPT' || node.nodeName === 'STYLE' || node.nodeName === 'CANVAS') return;
      for (const c of node.childNodes) fix(c);
    }
  }
  if (LANG === 'en') {
    const start = () => {
      document.title = T(document.title);
      fix(document.body);
      new MutationObserver((list) => {
        for (const r of list) {
          if (r.type === 'characterData') fix(r.target);
          else if (r.type === 'attributes') fix(r.target);
          else r.addedNodes.forEach(fix);
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title'] });
    };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  }

  // ---- nút chuyển ngôn ngữ ----
  window.setLang = (l) => { document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`; location.reload(); };
  function addButton() {
    const host = document.getElementById('langSlot');
    if (!host) return;
    const b = document.createElement('button');
    b.className = 'pill langbtn'; b.type = 'button';
    b.innerHTML = LANG === 'en' ? '🇻🇳 Tiếng Việt' : '🇬🇧 English';
    b.title = LANG === 'en' ? 'Chuyển sang tiếng Việt' : 'Switch to English';
    b.onclick = () => window.setLang(LANG === 'en' ? 'vi' : 'en');
    host.replaceWith(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButton); else addButton();
})();
