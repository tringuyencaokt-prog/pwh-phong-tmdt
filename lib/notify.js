'use strict';
// 🐱 Báo đơn mới / tin nhắn mới cho trình duyệt (trình duyệt hỏi mỗi 30 giây)
const D = require('./data');
const SP = require('./shopee');

async function pulse({ o = 0, c = 0 } = {}) {
  o = Number(o) || 0; c = Number(c) || 0;
  const out = { live: D.isLive(), orders: { cursor: 0, items: [], total: 0 }, chats: { cursor: 0, items: [], unread: 0, allowed: true } };
  if (!out.live) return out;
  SP.quickOrders(); // chạy nền, kết quả có ở lần hỏi sau
  const snap = SP.snapshot();
  const names = Object.fromEntries((snap?.shops || []).map((s) => [s.id, s.short]));
  let max = 0; const fresh = [];
  for (const x of snap?.orders || []) {
    if (x.ts > max) max = x.ts;
    if (o && x.ts > o) fresh.push(x);
  }
  out.orders.cursor = max;
  out.orders.total = fresh.length;
  out.orders.items = fresh.sort((a, b) => b.ts - a.ts).slice(0, 5).map((x) => ({ id: x.id, shop: names[x.shop] || x.shop, revenue: x.revenue, buyer: x.buyer, qty: (x.items || []).reduce((a, i) => a + i.qty, 0) }));
  try {
    const r = await SP.unreadChats();
    out.chats.allowed = r.allowed;
    out.chats.unread = r.list.length;
    out.chats.cursor = r.list.reduce((m, x) => Math.max(m, x.ts || 0), 0);
    out.chats.items = r.list.filter((x) => c && (x.ts || 0) > c).sort((a, b) => b.ts - a.ts).slice(0, 5).map((x) => ({ id: x.id, name: x.name, last: String(x.last || '').slice(0, 90), shop: names[x.shop] || x.shop, unread: x.unread }));
  } catch (e) { out.chats.allowed = false; }
  return out;
}
module.exports = { pulse };
