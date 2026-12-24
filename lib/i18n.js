'use strict';
// Dịch dữ liệu server sang tiếng Anh (cụm từ dài thay trước, rồi tới cụm ngắn).
const PHRASES = {
  'Dạ shop đã nhận được tin nhắn, shop kiểm tra và phản hồi mình ngay ạ 🐾': 'Hi, the shop got your message and will check and get back to you right away 🐾',
  // sản phẩm
  'Hạt Royal Canin Mini Adult cho chó nhỏ 2kg': 'Royal Canin Mini Adult dry dog food 2kg',
  'Hạt Royal Canin Kitten cho mèo con 2kg': 'Royal Canin Kitten dry food 2kg',
  'Súp thưởng Ciao Churu vị cá ngừ (4 thanh)': 'Ciao Churu tuna lickable treats (4 sticks)',
  'Cát đậu nành Cature hương trà xanh 6L': 'Cature tofu cat litter, green tea 6L',
  'Cát bentonite Me-O hương chanh 10L': 'Me-O bentonite cat litter, lemon 10L',
  'Hạt Me-O Adult vị cá ngừ 1.2kg': 'Me-O Adult cat food, tuna 1.2kg',
  'Hạt Ganador Puppy vị sữa và DHA 3kg': 'Ganador Puppy food, milk & DHA 3kg',
  'Sữa tắm Bio-Groom Protein Lanolin 355ml': 'Bio-Groom Protein Lanolin shampoo 355ml',
  'Bánh thưởng Jerhigh vị gà 70g': 'Jerhigh chicken treats 70g',
  'Cần câu mèo lông vũ có chuông': 'Feather cat teaser wand with bell',
  'Bát ăn inox đế cao su chống trượt': 'Non-slip stainless steel pet bowl',
  'Nệm ổ ngủ tròn lông mềm size M': 'Round plush pet bed, size M',
  'Pate Whiskas cá biển túi 80g (lốc 12)': 'Whiskas ocean fish pouch 80g (pack of 12)',
  'Hạt SmartHeart Gold cho chó trưởng thành 3kg': 'SmartHeart Gold adult dog food 3kg',
  'Xương gặm sạch răng Pedigree Dentastix (7 que)': 'Pedigree Dentastix dental chews (7 sticks)',
  'Trụ cào móng cho mèo 3 tầng': '3-level cat scratching tower',
  'Túi vận chuyển thú cưng có lưới thoáng': 'Ventilated pet carrier bag',
  'Khay vệ sinh thành cao cho mèo': 'High-sided cat litter box',
  'Hạt Nutrience Original cho chó 2.5kg': 'Nutrience Original dog food 2.5kg',
  'Lược chải lông rụng có nút nhả lông': 'Self-cleaning deshedding brush',
  // trạng thái
  'Chờ xác nhận': 'Unconfirmed', 'Chờ lấy hàng': 'Ready to ship', 'Đang giao': 'Shipping', 'Đã giao': 'Delivered', 'Đã hủy': 'Cancelled', 'Trả hàng/Hoàn': 'Returned',
  // quảng cáo
  'Tìm kiếm – Hạt cho chó': 'Search – Dog food', 'Tìm kiếm – Cát vệ sinh': 'Search – Cat litter', 'Khám phá – Pate & súp thưởng': 'Discovery – Wet food & treats', 'GMV Max – Toàn shop': 'GMV Max – Whole shop',
  'Giảm 10%': '10% off', 'Mua 2 tặng 1': 'Buy 2 get 1', 'Freeship 0đ': 'Free shipping', 'Voucher 20k': '20k voucher',
  // kế toán
  'Phí vận chuyển trả hàng': 'Return shipping fee', 'Trừ phí Voucher Xtra': 'Voucher Xtra fee deducted', 'Chưa hoàn phí cố định': 'Fixed fee not refunded',
  // chat khách
  'Bé nhà em kén ăn quá, shop tư vấn loại hạt nào dễ ăn ạ?': 'My pet is a picky eater, which food would you recommend?',
  'Shop có giao hỏa tốc nội thành HCM không ạ?': 'Do you offer same-day delivery in HCMC?',
  'Shop có freeship cho đơn này không ạ?': 'Is there free shipping for this order?',
  'Mèo/chó nhà em 3 tháng tuổi dùng ': 'Can my 3-month-old cat/dog have ', ' được không shop?': '?',
  ' bị móp hộp, shop hỗ trợ đổi giúp em với 😢': ' arrived with a dented box, can you exchange it? 😢', 'Em nhận đơn ': 'My order ',
  'Em lấy sỉ ': 'If I buy 20 units of ', ' 20 cái thì shop có giá tốt không?': ', can I get a wholesale price?',
  ' của em bao giờ giao vậy shop?': ': when will it be delivered?', 'Đơn ': 'Order ',
  'Shop ơi ': 'Hi shop, is ', ' còn hàng không ạ?': ' in stock?',
  // đánh giá
  'Hàng chuẩn, giao nhanh, bé nhà em mê luôn ❤️': 'Genuine product, fast delivery, my pet loves it ❤️',
  'Đóng gói cẩn thận, shop tư vấn nhiệt tình': 'Carefully packed, very helpful shop',
  'Mua lần 3 rồi, vẫn ưng như lần đầu': 'Third purchase, still as happy as the first time',
  'Hàng ok, giao hơi chậm 1 ngày': 'Good product, delivery 1 day late',
  'Sản phẩm tốt, hộp hơi móp nhẹ': 'Good product, box slightly dented',
  'Tạm được, date hơi gần': 'Okay, expiry date a bit close',
  'Giao thiếu quà tặng kèm': 'Free gift was missing',
  'Hộp bị móp, hạt rơi ra ngoài': 'Box dented, food spilled out',
  'Nhắn shop 2 ngày chưa thấy trả lời': 'Messaged the shop 2 days ago, no reply yet',
  'Giao sai vị, mèo không ăn': 'Wrong flavour delivered, my cat won’t eat it',
  'Hàng bị ẩm, yêu cầu shop đổi trả': 'Product was damp, requesting a return',
  // kết nối Shopee
  'Đã chuẩn bị hàng ': 'Arranged shipment for ', ' (lấy hàng tận nơi)': ' (carrier pickup)', ' (gửi tại bưu cục)': ' (branch drop-off)', 'Đã tạo phiếu giao hàng ': 'Created shipping labels for ', 'Đã tải quảng cáo theo giờ ': 'Loaded hourly ads for the last ', ' ngày gần nhất': ' days', 'Đã tải ': 'Loaded ', ' đánh giá': ' reviews', 'Đã trả lời đánh giá ': 'Replied to review ', 'Chưa lấy được đánh giá: ': 'Could not load reviews: ',
  'Đang tải đơn cũ ': 'Loading past orders ', 'Đã tải xong đơn từ đầu năm (': 'Finished loading orders since January (', ' đơn)': ' orders)', 'Đã kết nối shop ': 'Connected shop ', 'Đã làm mới token': 'Token refreshed', 'Đồng bộ tồn kho ': 'Stock synced: ', ' mã': ' SKUs', 'Đồng bộ tiền về ': 'Payouts synced: ', ' đơn': ' orders', 'Cập nhật ': 'Updated ', ' đơn mới/thay đổi': ' new/changed orders', 'Lỗi đồng bộ: ': 'Sync error: ',
  // bảo vệ
  'Đăng nhập thành công': 'Signed in', 'Sai tên đăng nhập hoặc mật khẩu': 'Wrong username or password', 'Bị khóa tạm 15 phút (sai quá nhiều lần)': 'Locked for 15 minutes (too many attempts)',
  // khoảng thời gian
  ' (cùng giờ)': ' (same hour)', 'so với ': 'vs ', 'Ngày ': '',
  'Tất cả chiến dịch (Shopee Ads)': 'All campaigns (Shopee Ads)', 'Cả năm ': 'Full year ', 'Tổng': 'Total',
};
const KEYS = Object.keys(PHRASES).sort((a, b) => b.length - a.length);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function enStr(s) {
  if (typeof s !== 'string' || !s) return s;
  const mm = s.match(/^T(\d{2})\/(\d{4})$/);
  if (mm && +mm[1] >= 1 && +mm[1] <= 12) return `${MONTHS[+mm[1] - 1]} ${mm[2]}`;
  const m = s.match(/^T(\d{1,2})$/);
  if (m && +m[1] >= 1 && +m[1] <= 12) return MONTHS[+m[1] - 1];
  if (!/[^\x00-\x7F]/.test(s)) return s;
  let out = s;
  for (const k of KEYS) if (out.includes(k)) out = out.split(k).join(PHRASES[k]);
  return out;
}
function localize(obj, lang) {
  if (lang !== 'en') return obj;
  if (typeof obj === 'string') return enStr(obj);
  if (Array.isArray(obj)) return obj.map((x) => localize(x, lang));
  if (obj && typeof obj === 'object') { const o = {}; for (const [k, v] of Object.entries(obj)) o[k] = localize(v, lang); return o; }
  return obj;
}
module.exports = { localize, enStr };
