'use strict';
const BRAND = require('../config/brand');
// CSKH: tin nhắn Shopee chat và trả lời đánh giá.
// Đã nối Shopee → gọi API thật (lib/shopee.js). Chưa nối → mô phỏng bằng dữ liệu mẫu, không gửi đi đâu cả.
const D = require('./data');
const SP = require('./shopee');
const KB = require('./kb');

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
const strip = (cv) => ({ id: cv.id, shop: cv.shop, to_id: cv.to_id, name: cv.name, avatar: cv.avatar, unread: cv.unread, pinned: cv.pinned, ts: cv.ts, last: cv.last, lastFromShop: cv.lastFromShop, ai: cv.ai || '' });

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
const prodLine = (p) => `${p.name}${p.pick?.name ? ` [khách đang xem phân loại: ${p.pick.name}, còn ${p.pick.stock}]` : ''}${p.sku ? ` (SKU ${p.sku})` : ''} — giá ${p.priceMax && p.priceMax !== p.price ? `${vnd(p.price)} – ${vnd(p.priceMax)}` : vnd(p.price)}${p.models ? `, ${p.models} phân loại` : ''}, còn ${p.stock} sản phẩm`;
// khách chỉ gửi sản phẩm (không kèm chữ) → báo còn hàng + hỏi có cần tư vấn không
const shortName = (n) => String(n || '').split('|')[0].split(',')[0].replace(/\s+/g, ' ').trim().slice(0, 80);
function productOnlyReply(products) {
  const P = products.slice(0, 4).map((p) => {
    const st = p.pick && p.pick.stock != null ? p.pick.stock : p.stock;
    return { name: shortName(p.name) + (p.pick?.name ? ` (${p.pick.name})` : ''), ok: Number(st) > 0 };
  });
  const hi = `Dạ ${BRAND.name} chào bạn ạ 🐾`;
  if (P.length === 1) {
    const x = P[0];
    return x.ok
      ? `${hi} Sản phẩm ${x.name} shop vẫn còn hàng ạ. Bạn cần shop tư vấn thêm về sản phẩm (cách dùng, phân loại phù hợp cho Boss) không ạ?`
      : `${hi} Sản phẩm ${x.name} hiện shop đang tạm hết hàng ạ 🙏 Bạn muốn shop báo ngay khi có hàng lại, hay gợi ý sản phẩm tương tự cho Boss không ạ?`;
  }
  const ok = P.filter((x) => x.ok), no = P.filter((x) => !x.ok);
  return `${hi} ${ok.length ? `Shop vẫn còn hàng: ${ok.map((x) => x.name).join('; ')}.` : ''}${no.length ? ` Tạm hết hàng: ${no.map((x) => x.name).join('; ')}.` : ''} Bạn cần shop tư vấn hoặc so sánh giúp sản phẩm nào không ạ?`.replace(/\s+/g, ' ');
}
async function draft({ kind = 'chat', text = '', stars, product = '', history = [], products = [], lang = 'vi', forceAi = false }) {
  if (!forceAi && kind === 'chat' && (products || []).length && !String(text || '').trim()) return { text: productOnlyReply(products), ai: false, template: 'stock' };
  const ctx = kind === 'review'
    ? `Khách để lại đánh giá ${stars || '?'} sao cho sản phẩm "${product}": "${text}"`
    : `Hội thoại Shopee chat gần nhất (cũ → mới):\n${(history || []).slice(-12).map((m) => `${m.auto ? 'Tin tự động' : m.fromShop ? 'Shop' : m.bundle ? 'Khách (bấm Chat với Người bán, gửi các câu đã hỏi AI Shopee)' : 'Khách'}: ${m.text || (m.items?.length ? '[gửi thẻ sản phẩm]' : m.image ? '[gửi ảnh]' : m.type ? `[tin dạng ${m.type}, không đọc được chữ]` : '')}`).join('\n')}\n\nTin cuối của khách: "${text}"${(products || []).length ? `\n\nSản phẩm khách đang hỏi (thông tin thật của shop, dùng để trả lời, so sánh nếu khách hỏi):\n${products.map((p, i) => `${i + 1}. ${prodLine(p)}`).join('\n')}` : ''}`;
  // 📚 câu hỏi – trả lời mẫu shop tự điền
  const kq = KB.promptBlock(kind === 'review' ? `${text} ${product}` : [text, ...(products || []).map((p) => p.name)].join(' '));
  const kbInfo = kq.ids.length ? { kb: kq.matches.map((x) => ({ id: x.id, q: x.q, score: Math.round(x.score * 100) / 100 })) } : {};
  const kbFallback = kq.best && kq.best.score >= 0.85 ? kq.best.a : '';
  const fallback = kbFallback || (kind === 'review'
    ? (Number(stars) <= 2 ? 'Dạ Pet\'s Warehouse thành thật xin lỗi vì trải nghiệm chưa tốt của bạn ạ 🙏 Shop đã ghi nhận và nhờ bạn nhắn tin trực tiếp cho shop để được hỗ trợ đổi/hoàn sớm nhất nhé. Cảm ơn bạn đã góp ý để shop phục vụ Boss tốt hơn 🐾' : 'Dạ Pet\'s Warehouse cảm ơn bạn đã tin tưởng ủng hộ shop ạ 🥰 Chúc Boss nhà mình luôn khỏe mạnh, ăn ngon. Hẹn gặp lại bạn ở đơn sau nha 🐾')
    : (products || []).length ? productOnlyReply(products) : 'Dạ Pet\'s Warehouse chào bạn ạ 🐾 Shop đã nhận được tin nhắn, shop kiểm tra và phản hồi bạn ngay nhé!');
  KB.used(kq.ids);
  if (!process.env.ANTHROPIC_API_KEY) return { text: fallback, ai: false, ...kbInfo, kbUsed: !!kbFallback };
  const system = `Bạn là nhân viên chăm sóc khách hàng của ${BRAND.name} (${BRAND.website}), ${BRAND.industry} bán trên Shopee. Viết MỘT câu trả lời để gửi thẳng cho khách, ${lang === 'en' ? 'bằng tiếng Anh' : 'bằng tiếng Việt'}.
Giọng: thân thiện, lễ phép, xưng "shop", gọi khách là "bạn", có thể dùng 1–2 emoji thú cưng (🐾🐶🐱). Ngắn gọn (tối đa 3–4 câu), không hứa điều shop chưa chắc làm được (hoàn tiền, tặng quà), không bịa số liệu tồn kho hay ngày giao cụ thể (nếu có mục "Sản phẩm khách đang hỏi" thì được dùng đúng giá, tồn, phân loại ở đó; khách nhờ so sánh thì so ngắn gọn theo giá, quy cách, phù hợp cho Boss nào).
Đánh giá xấu: xin lỗi chân thành, nhận trách nhiệm, mời khách nhắn tin cho shop để xử lý. Đánh giá tốt: cảm ơn, chúc Boss khỏe. Câu hỏi về đơn/giao hàng: trấn an và nói shop sẽ kiểm tra.
Chỉ trả về nội dung tin nhắn, không ghi chú, không dấu ngoặc kép.${kq.block}`;
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      signal: AbortSignal.timeout(30e3),
      method: 'POST', headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5', max_tokens: 400, system, messages: [{ role: 'user', content: ctx }] }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return { text: fallback, ai: false, note: j.error?.message || `lỗi ${res.status}`, ...kbInfo, kbUsed: !!kbFallback };
    const out = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim().replace(/^"|"$/g, '');
    return { text: out || fallback, ai: !!out, ...kbInfo };
  } catch (e) { return { text: fallback, ai: false, note: e.message, ...kbInfo, kbUsed: !!kbFallback }; }
}

// Kiểm tra loại tin (chỉ loại tin + phía gửi + cờ, không lấy nội dung, không đánh dấu đã đọc)
async function meta({ scan = false } = {}) {
  const seqs = [];
  if (scan) for (const shopId of Object.keys(SP.shops())) {
    let next = ''; const convs = [];
    for (let i = 0; i < 3; i++) { const r = await SP.chatList(shopId, { next }).catch(() => null); if (!r) break; convs.push(...(r.conversations || [])); if (!r.more || !r.next) break; next = r.next; }
    const COMMON = ['text', 'item', 'item_list', 'sticker', 'image', 'order', 'video'];
    const pick = [...convs.filter((c) => !COMMON.includes(c.lastType)), ...convs.filter((c) => COMMON.includes(c.lastType))].slice(0, 25);
    for (const c of pick) {
      const r = await SP.chatMessages(shopId, c.id, c.to_id, { markRead: false }).catch(() => null);
      if (r?.messages) seqs.push(r.messages.slice(-8).map((m) => (m.type || '?') + (m.fromShop ? '«shop' : '«khach')).join(' → '));
    }
  }
  return { ...SP.CHAT.meta, seqs };
}
module.exports = { KB, chats, messages, send, replyReview, refreshReviews, draft, chatState: () => SP.CHAT, shapes: () => SP.CHAT.shapes || {}, meta };
