'use strict';
const BRAND = require('../config/brand');
// CSKH: tin nhắn Shopee chat và trả lời đánh giá.
// Đã nối Shopee → gọi API thật (lib/shopee.js). Chưa nối → mô phỏng bằng dữ liệu mẫu, không gửi đi đâu cả.
const D = require('./data');
const SP = require('./shopee');

const SAMPLE = { convs: null, day: '' };
function sampleConvs() {
  const today = D.db().today;
  if (SAMPLE.convs && SAMPLE.day === today) return SAMPLE.convs;
  const cc = D.customerCare();
  const by = {};
  for (const c of cc.chats) {
    const k = c.shop + '|' + c.buyer;
    const cv = by[k] || (by[k] = { id: 'demo-' + Object.keys(by).length, shop: c.shop, to_id: c.buyer, name: c.buyer, avatar: '', unread: 0, pinned: false, messages: [] });
    cv.messages.push({ id: c.id, fromShop: false, type: 'text', text: c.text, ts: c.ts, order: c.orderId });
    if (c.replied) cv.messages.push({ id: c.id + '-r', fromShop: true, type: 'text', text: 'Dạ shop đã nhận được tin nhắn, shop kiểm tra và phản hồi mình ngay ạ 🐾', ts: c.ts + c.waitMin * 60e3 });
    else cv.unread++;
  }
  const list = Object.values(by).map((cv) => { cv.messages.sort((a, b) => a.ts - b.ts); const last = cv.messages[cv.messages.length - 1]; cv.ts = last.ts; cv.last = last.text; cv.lastFromShop = last.fromShop; return cv; });
  list.sort((a, b) => b.ts - a.ts);
  SAMPLE.convs = list; SAMPLE.day = today;
  return list;
}
const strip = (cv) => ({ id: cv.id, shop: cv.shop, to_id: cv.to_id, name: cv.name, avatar: cv.avatar, unread: cv.unread, pinned: cv.pinned, ts: cv.ts, last: cv.last, lastFromShop: cv.lastFromShop });

async function chats({ shop = 'all', next = '' } = {}) {
  if (!D.isLive()) {
    const list = sampleConvs().filter((c) => shop === 'all' || c.shop === shop).map(strip);
    return { live: false, allowed: true, conversations: list, more: false };
  }
  const shops = Object.keys(SP.shops()).filter((id) => shop === 'all' || id === shop);
  const out = []; let err = null; let more = false; let nextOut = '';
  for (const id of shops) {
    try {
      const r = await SP.chatList(id, { next: shops.length === 1 ? next : '' });
      r.conversations.forEach((c) => out.push({ ...c, shop: id }));
      if (shops.length === 1) { more = r.more; nextOut = r.next; }
    } catch (e) { err = e; }
  }
  out.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  if (!out.length && err) return { live: true, allowed: SP.CHAT.allowed !== false ? null : false, error: err.message, conversations: [] };
  return { live: true, allowed: true, conversations: out, more, next: nextOut };
}
async function messages({ shop, id, to_id }) {
  if (!D.isLive()) { const cv = sampleConvs().find((c) => c.id === id); if (cv) cv.unread = 0; return { live: false, messages: cv ? cv.messages : [] }; }
  const r = await SP.chatMessages(String(shop), String(id), to_id ? String(to_id) : '');
  // khách gửi thẻ sản phẩm → kèm tên, giá, tồn, ảnh để hiện ngay trong khung chat
  const ids = [...new Set((r.messages || []).flatMap((m) => m.items || []))];
  if (ids.length) {
    const info = Object.fromEntries((await SP.itemInfo(String(shop), ids)).map((x) => [x.id, x]));
    r.messages.forEach((m) => { if (m.items?.length) m.products = m.items.map((i) => info[i]).filter(Boolean); });
  }
  return { live: true, ...r };
}
async function send({ shop, id, to_id, text }) {
  const t = String(text || '').trim();
  if (!t) throw new Error('Tin nhắn trống');
  if (!D.isLive()) {
    const cv = sampleConvs().find((c) => c.id === id);
    if (cv) { const m = { id: 'local-' + Date.now(), fromShop: true, type: 'text', text: t, ts: Date.now() + 7 * 3600e3 }; cv.messages.push(m); cv.last = t; cv.lastFromShop = true; cv.ts = m.ts; cv.unread = 0; }
    return { ok: true, demo: true };
  }
  return SP.chatSend(String(shop), String(to_id), t);
}
async function replyReview({ shop, id, text }) {
  const t = String(text || '').trim();
  if (!t) throw new Error('Nội dung trả lời trống');
  if (!D.isLive()) return { ok: true, demo: true };
  await SP.replyComment(String(shop), String(id), t);
  return { ok: true };
}
async function refreshReviews() {
  if (!D.isLive()) return { ok: true, demo: true };
  let n = 0;
  for (const s of Object.values(SP.shops())) { try { n += await SP.syncComments(s, { pages: 3 }); } catch (e) { return { ok: false, error: e.message }; } }
  return { ok: true, n };
}

// Nhờ Claude soạn câu trả lời theo giọng CSKH của Pet's Warehouse
const vnd = (n) => (Number(n) || 0).toLocaleString('vi-VN') + 'đ';
const prodLine = (p) => `${p.name}${p.sku ? ` (SKU ${p.sku})` : ''} — giá ${p.priceMax && p.priceMax !== p.price ? `${vnd(p.price)} – ${vnd(p.priceMax)}` : vnd(p.price)}${p.models ? `, ${p.models} phân loại` : ''}, còn ${p.stock} sản phẩm`;
async function draft({ kind = 'chat', text = '', stars, product = '', history = [], products = [], lang = 'vi' }) {
  const ctx = kind === 'review'
    ? `Khách để lại đánh giá ${stars || '?'} sao cho sản phẩm "${product}": "${text}"`
    : `Hội thoại Shopee chat gần nhất (cũ → mới):\n${(history || []).slice(-12).map((m) => `${m.fromShop ? 'Shop' : 'Khách'}: ${m.text || (m.items?.length ? '[gửi thẻ sản phẩm]' : m.image ? '[gửi ảnh]' : m.type ? `[${m.type}]` : '')}`).join('\n')}\n\nTin cuối của khách: "${text}"${(products || []).length ? `\n\nSản phẩm khách đang hỏi (thông tin thật của shop, dùng để trả lời, so sánh nếu khách hỏi):\n${products.map((p, i) => `${i + 1}. ${prodLine(p)}`).join('\n')}` : ''}`;
  const fallback = kind === 'review'
    ? (Number(stars) <= 2 ? 'Dạ Pet\'s Warehouse thành thật xin lỗi vì trải nghiệm chưa tốt của bạn ạ 🙏 Shop đã ghi nhận và nhờ bạn nhắn tin trực tiếp cho shop để được hỗ trợ đổi/hoàn sớm nhất nhé. Cảm ơn bạn đã góp ý để shop phục vụ Boss tốt hơn 🐾' : 'Dạ Pet\'s Warehouse cảm ơn bạn đã tin tưởng ủng hộ shop ạ 🥰 Chúc Boss nhà mình luôn khỏe mạnh, ăn ngon. Hẹn gặp lại bạn ở đơn sau nha 🐾')
    : 'Dạ Pet\'s Warehouse chào bạn ạ 🐾 Shop đã nhận được tin nhắn, shop kiểm tra và phản hồi bạn ngay nhé!';
  if (!process.env.ANTHROPIC_API_KEY) return { text: fallback, ai: false };
  const system = `Bạn là nhân viên chăm sóc khách hàng của ${BRAND.name} (${BRAND.website}), ${BRAND.industry} bán trên Shopee. Viết MỘT câu trả lời để gửi thẳng cho khách, ${lang === 'en' ? 'bằng tiếng Anh' : 'bằng tiếng Việt'}.
Giọng: thân thiện, lễ phép, xưng "shop", gọi khách là "bạn", có thể dùng 1–2 emoji thú cưng (🐾🐶🐱). Ngắn gọn (tối đa 3–4 câu), không hứa điều shop chưa chắc làm được (hoàn tiền, tặng quà), không bịa số liệu tồn kho hay ngày giao cụ thể (nếu có mục "Sản phẩm khách đang hỏi" thì được dùng đúng giá, tồn, phân loại ở đó; khách nhờ so sánh thì so ngắn gọn theo giá, quy cách, phù hợp cho Boss nào).
Đánh giá xấu: xin lỗi chân thành, nhận trách nhiệm, mời khách nhắn tin cho shop để xử lý. Đánh giá tốt: cảm ơn, chúc Boss khỏe. Câu hỏi về đơn/giao hàng: trấn an và nói shop sẽ kiểm tra.
Chỉ trả về nội dung tin nhắn, không ghi chú, không dấu ngoặc kép.`;
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5', max_tokens: 400, system, messages: [{ role: 'user', content: ctx }] }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return { text: fallback, ai: false, note: j.error?.message || `lỗi ${res.status}` };
    const out = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim().replace(/^"|"$/g, '');
    return { text: out || fallback, ai: !!out };
  } catch (e) { return { text: fallback, ai: false, note: e.message }; }
}

module.exports = { chats, messages, send, replyReview, refreshReviews, draft, chatState: () => SP.CHAT, shapes: () => SP.CHAT.shapes || {} };
