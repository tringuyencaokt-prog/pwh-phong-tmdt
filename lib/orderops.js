'use strict';
// Thao tác đơn hàng: chuẩn bị hàng (Shopee ship_order), in phiếu giao hàng Shopee (PDF),
// và ghi chú nội bộ cho đơn (thẻ, bỏ qua, người xử lý) lưu trong database của app.
const crypto = require('crypto');
const store = require('./store');
const SP = require('./shopee');
const D = require('./data');

const META_KEY = 'orders:meta';
const meta = () => store.get(META_KEY, {});
function setMeta(ids, patch) {
  const m = meta();
  for (const id of ids) {
    const cur = m[id] || {};
    const next = { ...cur };
    if (patch.addTags) next.tags = [...new Set([...(cur.tags || []), ...patch.addTags.map((t) => String(t).trim().slice(0, 30)).filter(Boolean)])].slice(0, 12);
    if (patch.removeTags) next.tags = (next.tags || cur.tags || []).filter((t) => !patch.removeTags.includes(t));
    if (patch.skip != null) next.skip = !!patch.skip;
    if (patch.assignee != null) next.assignee = String(patch.assignee).trim().slice(0, 40);
    if (patch.tracking) next.tracking = patch.tracking;
    if (patch.demoShipped) next.demoShipped = true;
    if (patch.printed) next.printed = Date.now();
    // 📦 Đóng gói: trừ tồn Kho tổng từ lúc này (Mới → Đang đóng gói); bỏ đóng gói thì trả về Mới
    if (patch.pack === true || (patch.pack === 'ifmissing' && !cur.packAt)) { next.packAt = Date.now(); next.packBy = String(patch.by || '').slice(0, 40); }
    else if (patch.pack === false) { delete next.packAt; delete next.packBy; }
    if (!next.tags?.length) delete next.tags;
    if (!next.skip) delete next.skip;
    if (!next.assignee) delete next.assignee;
    if (Object.keys(next).length) m[id] = next; else delete m[id];
  }
  store.set(META_KEY, m);
  D.touch();
  return { ok: true, n: ids.length };
}

// ---------- chuẩn bị hàng ----------
async function shipParams({ shop, id }) {
  if (!D.isLive()) return { demo: true, pickup: [{ id: 'demo', text: "Kho số 7, 126c Phạm Hùng, Nhà Bè, TP.HCM (địa chỉ mẫu)", slots: [{ id: 'demo1', text: 'Sáng mai 8h–12h', recommended: true }] }], dropoff: true };
  return SP.shipParams(String(shop), String(id));
}
async function ship({ orders = [], method, address_id, pickup_time_id }) {
  const list = orders.slice(0, 100).map((o) => ({ shop: String(o.shop), id: String(o.id) }));
  if (!D.isLive()) { setMeta(list.map((o) => o.id), { demoShipped: true, pack: 'ifmissing' }); return { demo: true, results: list.map((o) => ({ id: o.id, ok: true })) }; }
  const results = await SP.shipOrders(list, { method, address_id, pickup_time_id });
  const okIds = results.filter((r) => r.ok).map((r) => String(r.id)); if (okIds.length) setMeta(okIds, { pack: 'ifmissing' }); // chuẩn bị hàng thẳng từ Mới = coi như đã đóng gói
  return { results };
}

// ---------- in phiếu giao hàng Shopee ----------
const FILES = new Map(); // token -> { buf, type, at }
function keepFile(buf, type) {
  const token = crypto.randomBytes(12).toString('hex');
  FILES.set(token, { buf, type, at: Date.now() });
  for (const [k, v] of FILES) if (Date.now() - v.at > 30 * 60e3) FILES.delete(k);
  return token;
}
const getFile = (token) => FILES.get(String(token || '').replace(/\.pdf$/, ''));
async function labels({ orders = [] }) {
  if (!D.isLive()) return { error: 'Phiếu giao hàng chỉ in được khi đã nối shop Shopee thật.' };
  const list = orders.slice(0, 100).map((o) => ({ shop: String(o.shop), id: String(o.id) }));
  const r = await SP.shippingDocs(list);
  const files = r.files.map((f) => ({ url: `/api/orders/file/${keepFile(f.buf, f.type)}.pdf`, count: f.orders.length, docType: f.docType, orders: f.orders }));
  const printed = new Set(r.files.flatMap((f) => f.orders));
  r.tracking.forEach(([id, tn]) => setMeta([id], printed.has(id) ? { tracking: tn, printed: true } : { tracking: tn }));
  return { files, errors: r.errors };
}

module.exports = { meta, setMeta, shipParams, ship, labels, getFile };
