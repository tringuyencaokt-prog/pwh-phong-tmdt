'use strict';
// ⚡ Shopee Shop Flash Sale (Flash Sale của shop): lịch khung giờ, tạo hàng loạt, bật/tắt, xóa, lưu mẫu, phân tích khung giờ.
// API: /api/v2/shop_flash_sale/* (get_time_slot_id, create_shop_flash_sale, add_shop_flash_sale_items, get_shop_flash_sale_list,
// get_shop_flash_sale, get_shop_flash_sale_items, update_shop_flash_sale, delete_shop_flash_sale, get_item_criteria)
const SP = require('./shopee');
const store = require('./store');
const D = require('./data');

const TZ = 7 * 3600; // giờ VN
const nowS = () => Math.floor(Date.now() / 1000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dayOf = (sec) => new Date((sec + TZ) * 1000).toISOString().slice(0, 10);
const hhmm = (sec) => new Date((sec + TZ) * 1000).toISOString().slice(11, 16);
const dayStart = (ymd) => Math.floor(Date.parse(ymd + 'T00:00:00Z') / 1000) - TZ;
const FS = '/api/v2/shop_flash_sale/';
const msg = (e) => {
  const c = String(e.code || e.message || '');
  if (/no_permission|permission|not.*authori/i.test(c)) return 'App Shopee chưa được cấp quyền Flash Sale (Shop Flash Sale / Marketing). Vào Shopee Open Platform → App → bật quyền rồi ủy quyền shop lại.';
  if (/already_exist/i.test(c)) return 'Khung giờ này shop đã có Flash Sale.';
  if (/not_meet_shop_criteria/i.test(c)) return 'Shop chưa đạt điều kiện tham gia Flash Sale của Shopee.';
  if (/exceed_max_item/i.test(c)) return 'Mỗi Flash Sale tối đa 50 sản phẩm đang bật.';
  if (/holiday/i.test(c)) return 'Shop đang bật chế độ tạm nghỉ.';
  if (/not_enabled_or_upcoming/i.test(c)) return 'Flash Sale đã/đang diễn ra nên không sửa được.';
  return e.message || c;
};
const shopIds = (shop) => Object.keys(SP.shops()).filter((id) => !shop || shop === 'all' || id === String(shop));

// ---------- sản phẩm (giá gốc, giá đang bán, tồn theo phân loại) ----------
const JOB = {};
const priceInfo = (x) => { const p = x?.price_info?.[0] || {}; const cur = Number(p.current_price ?? p.original_price ?? 0); return { orig: Number(p.original_price ?? cur), price: cur }; };
const stockOf = (x) => Number(x?.stock_info_v2?.summary_info?.total_available_stock ?? x?.stock_info?.[0]?.current_stock ?? x?.stock_info?.[0]?.normal_stock ?? 0);
async function loadProducts(shopId) {
  const j = JOB[shopId] = { running: true, done: 0, total: 0, error: '', at: Date.now() };
  try {
    const ids = [];
    for (let offset = 0, g = 0; g < 200; g++) {
      const r = await SP.callShop(shopId, 'GET', '/api/v2/product/get_item_list', { offset, page_size: 100, item_status: 'NORMAL' });
      (r.response?.item || []).forEach((x) => ids.push(x.item_id));
      if (!r.response?.has_next_page) break; offset = r.response.next_offset;
    }
    j.total = ids.length; const list = [];
    for (let i = 0; i < ids.length; i += 50) {
      const r = await SP.callShop(shopId, 'GET', '/api/v2/product/get_item_base_info', { item_id_list: ids.slice(i, i + 50).join(',') });
      for (const it of r.response?.item_list || []) {
        const p = { id: it.item_id, name: it.item_name, sku: it.item_sku || '', image: it.image?.image_url_list?.[0] || '', models: null, ...priceInfo(it), stock: stockOf(it) };
        if (it.has_model) {
          try {
            const m = await SP.callShop(shopId, 'GET', '/api/v2/product/get_model_list', { item_id: it.item_id });
            const tv = m.response?.tier_variation || [];
            p.models = (m.response?.model || []).map((md) => ({ id: md.model_id, sku: md.model_sku || '', name: (md.tier_index || []).map((t, k) => tv[k]?.option_list?.[t]?.option).filter(Boolean).join(' / ') || md.model_name || String(md.model_id), ...priceInfo(md), stock: stockOf(md) }));
          } catch (e) { p.models = []; p.err = msg(e); }
          await sleep(60);
        }
        list.push(p); j.done++;
      }
    }
    store.set(`fs:products:${shopId}`, { at: Date.now(), list });
    j.running = false; return list;
  } catch (e) { j.running = false; j.error = msg(e); throw e; }
}
function products(shopId, { refresh = false } = {}) {
  const cached = store.get(`fs:products:${shopId}`, null);
  const j = JOB[shopId];
  if ((refresh || !cached) && !(j && j.running)) loadProducts(shopId).catch(() => {});
  const jj = JOB[shopId] || {};
  return { at: cached?.at || 0, list: cached?.list || [], loading: !!jj.running, done: jj.done || 0, total: jj.total || 0, error: jj.error || '' };
}

// ---------- khung giờ & danh sách ----------
async function slots(shopId, from, to) {
  const out = []; const t0 = Math.max(nowS() + 60, dayStart(from)); const t1 = dayStart(to) + 86400 - 1;
  for (let a = t0; a < t1; a = Math.min(t1, a + 7 * 86400)) { // hỏi từng đợt tối đa 7 ngày
    const b = Math.min(t1, a + 7 * 86400);
    const r = await SP.callShop(shopId, 'GET', FS + 'get_time_slot_id', { start_time: a, end_time: b });
    const arr = Array.isArray(r.response) ? r.response : r.response?.time_slot_list || r.response?.list || [];
    arr.forEach((x) => out.push({ id: Number(x.timeslot_id), start: Number(x.start_time), end: Number(x.end_time) }));
    if (b >= t1) break;
  }
  const seen = new Set();
  return out.filter((x) => !seen.has(x.id) && seen.add(x.id)).sort((a, b) => a.start - b.start).map((x) => ({ ...x, day: dayOf(x.start), label: `${hhmm(x.start)}–${hhmm(x.end) === '00:00' ? '00:00' : hhmm(x.end)}` }));
}
const TYPE = { 1: 'upcoming', 2: 'ongoing', 3: 'expired' };
async function listAll(shopId, { type = 0, from, to } = {}) {
  const out = [];
  for (let offset = 0; offset <= 1000; offset += 100) {
    const q = { type, offset, limit: 100 }; if (from) q.start_time = dayStart(from); if (to) q.end_time = dayStart(to) + 86400 - 1;
    const r = await SP.callShop(shopId, 'GET', FS + 'get_shop_flash_sale_list', q);
    const L = r.response?.flash_sale_list || [];
    L.forEach((f) => out.push({ shop: shopId, id: Number(f.flash_sale_id), slot: Number(f.timeslot_id || 0), status: Number(f.status), type: Number(f.type), kind: TYPE[f.type] || '', start: Number(f.start_time), end: Number(f.end_time), items: Number(f.item_count || 0), enabled: Number(f.enabled_item_count || 0), clicks: Number(f.click_count || 0), reminders: Number(f.remindme_count || 0), day: dayOf(Number(f.start_time)), label: `${hhmm(Number(f.start_time))}–${hhmm(Number(f.end_time))}` }));
    if (L.length < 100 || out.length >= Number(r.response?.total_count || 0)) break;
  }
  return out.sort((a, b) => a.start - b.start);
}
// lịch 1 tháng: Flash Sale đã đăng ký theo ngày + các ngày sắp tới còn khung trống
async function calendar({ shop, month }) {
  const ids = shopIds(shop); if (!ids.length) return { error: 'Chưa kết nối shop Shopee nào.' };
  const m = /^\d{4}-\d{2}$/.test(month || '') ? month : dayOf(nowS()).slice(0, 7);
  const from = m + '-01'; const last = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10);
  const days = {}; const errors = []; const sales = [];
  for (const id of ids) {
    try { (await listAll(id, { type: 0, from, to: last })).filter((f) => f.status !== 0).forEach((f) => sales.push(f)); } catch (e) { errors.push(msg(e)); }
  }
  sales.forEach((f) => { const d = days[f.day] || (days[f.day] = { reg: 0, items: 0, open: 0 }); d.reg++; d.items += f.type === 3 ? f.items : f.enabled; });
  // khung Shopee đang mở trong 7 ngày tới
  const today = dayOf(nowS()); const open = [];
  if (last >= today) {
    const end = D.addDays(today, 6) < last ? D.addDays(today, 6) : last;
    for (const id of ids) { try { (await slots(id, today > from ? today : from, end)).forEach((s) => open.push({ ...s, shop: id })); } catch (e) { errors.push(msg(e)); } }
  }
  const regSlot = new Set(sales.map((f) => f.shop + ':' + f.slot)); const regTime = new Set(sales.map((f) => f.shop + ':' + f.start));
  open.forEach((s) => { s.registered = regSlot.has(s.shop + ':' + s.id) || regTime.has(s.shop + ':' + s.start); if (!s.registered) { const d = days[s.day] || (days[s.day] = { reg: 0, items: 0, open: 0 }); d.open++; } });
  const counts = { upcoming: sales.filter((f) => f.type === 1).length, ongoing: sales.filter((f) => f.type === 2).length, expired: sales.filter((f) => f.type === 3).length };
  return { month: m, today, days, sales, open, counts, errors: [...new Set(errors)] };
}
async function items(shopId, fsId) {
  const r = await SP.callShop(shopId, 'GET', FS + 'get_shop_flash_sale_items', { flash_sale_id: Number(fsId), offset: 0, limit: 100 });
  const info = r.response?.item_info || []; const models = r.response?.models || [];
  const num = (m, ...k) => { for (const x of k) if (m[x] != null) return Number(m[x]); return 0; };
  const mm = (m) => ({ id: Number(m.model_id || 0), name: m.model_name || '', status: m.status, price: num(m, 'input_promotion_price', 'input_promo_price', 'promotion_price_with_tax'), orig: num(m, 'original_price'), stock: num(m, 'campaign_stock', 'stock'), limit: num(m, 'purchase_limit'), reject: m.reject_reason || '' });
  return info.map((it) => {
    const ms = models.filter((m) => String(m.item_id) === String(it.item_id)).map(mm);
    const solo = !ms.length || (ms.length === 1 && !ms[0].id);
    const base = solo ? (ms[0] || mm(it)) : null;
    return { id: Number(it.item_id), name: it.item_name || '', image: it.image || '', status: it.status, limit: solo ? (base.limit || num(it, 'purchase_limit')) : Math.max(0, ...ms.map((m) => m.limit)),
      price: solo ? base.price : 0, orig: solo ? base.orig : 0, stock: solo ? base.stock : 0, models: solo ? [] : ms };
  });
}
// Flash Sale cũ của từng phân loại: giá gần nhất (để gợi ý & sao chép); quét tối đa 12 FS gần nhất, nhớ 1 giờ
const HIST = {};
async function history(shopId) {
  const h = HIST[shopId]; if (h && Date.now() - h.at < 3600e3) return h.map;
  const map = {};
  const L = (await listAll(shopId, { type: 0 }).catch(() => [])).filter((f) => f.status !== 0 && f.items > 0).sort((a, b) => b.start - a.start).slice(0, 12);
  for (const f of L) {
    try {
      for (const it of await items(shopId, f.id)) {
        const rows = it.models.length ? it.models.map((m) => ({ k: `${it.id}:${m.id}`, p: m.price, q: m.stock })) : [{ k: `${it.id}:0`, p: it.price, q: it.stock }];
        rows.forEach((x) => { if (!x.p) return; const e = map[x.k] || (map[x.k] = { last: x.p, lastDay: f.day, min: x.p, n: 0, qty: x.q }); e.min = Math.min(e.min, x.p); e.n++; });
      }
    } catch (e) { /* bỏ qua FS lỗi */ }
    await sleep(80);
  }
  HIST[shopId] = { at: Date.now(), map }; return map;
}
async function advice(shopId) {
  const basis = D.priceBasis(shopId);
  let crit = null; try { const c = await criteria(shopId); const L = (c.criteria || []).filter((x) => x && x.min_discount != null); if (L.length) crit = { min_discount: Math.min(...L.map((x) => Number(x.min_discount)).filter((v) => v >= 0)), max_discount: Math.max(...L.map((x) => Number(x.max_discount ?? -1))), need_lowest_price: L.some((x) => x.need_lowest_price) }; } catch (e) { /* không có quyền / lỗi: bỏ qua */ }
  const hist = await history(shopId).catch(() => ({}));
  return { ...basis, criteria: crit ? { minDiscount: Number(crit.min_discount ?? -1), maxDiscount: Number(crit.max_discount ?? -1), needLowest: !!crit.need_lowest_price } : null, hist };
}

// ---------- tạo hàng loạt ----------
// body: { shop, slots:[timeslot_id], items:[{ item_id, purchase_limit, price?, stock?, models:[{ model_id, price, stock }] }] }
async function create(body, by) {
  const shopId = String(body.shop || ''); if (!SP.shops()[shopId]) return { error: 'Chọn 1 shop cụ thể để tạo Flash Sale.' };
  const slotIds = [...new Set((body.slots || []).map(Number).filter(Boolean))].slice(0, 60);
  const its = (body.items || []).filter((x) => x && x.item_id).map((x) => {
    const base = { item_id: Number(x.item_id), purchase_limit: Math.max(0, Number(x.purchase_limit) || 0) };
    if (Array.isArray(x.models) && x.models.length) return { ...base, models: x.models.map((m) => ({ model_id: Number(m.model_id), input_promo_price: Math.round(Number(m.price)), stock: Math.max(1, Math.round(Number(m.stock) || 1)) })) };
    return { ...base, item_input_promo_price: Math.round(Number(x.price)), item_stock: Math.max(1, Math.round(Number(x.stock) || 1)) };
  });
  if (!slotIds.length) return { error: 'Chưa chọn khung giờ nào.' };
  if (!its.length) return { error: 'Chưa kích hoạt sản phẩm nào.' };
  if (its.length > 50) return { error: `Đang chọn ${its.length} sản phẩm, Shopee chỉ cho tối đa 50 sản phẩm mỗi Flash Sale.` };
  let existing = null; const results = [];
  for (const slot of slotIds) {
    const res = { slot, ok: false };
    try {
      let fsId = null;
      try { const r = await SP.callShop(shopId, 'POST', FS + 'create_shop_flash_sale', {}, { timeslot_id: slot }); fsId = Number(r.response?.flash_sale_id); }
      catch (e) {
        if (!/already_exist/i.test(String(e.code || e.message))) throw e;
        existing = existing || await listAll(shopId, { type: 1 }).catch(() => []);
        const f = existing.find((x) => x.slot === slot); if (!f) throw e; fsId = f.id; res.reused = true;
      }
      res.fsId = fsId;
      const r2 = await SP.callShop(shopId, 'POST', FS + 'add_shop_flash_sale_items', {}, { flash_sale_id: fsId, items: its });
      const failed = r2.response?.failed_items || [];
      res.failed = failed.map((f) => ({ item: f.item_id, model: f.model_id, reason: f.err_msg || f.unqualified_reason || f.error || '' }));
      res.added = its.length - new Set(failed.map((f) => f.item_id)).size; res.ok = true;
    } catch (e) { res.error = msg(e); }
    results.push(res); await sleep(150);
  }
  const L = store.get('fs:log', []); L.unshift({ at: Date.now(), by: by || '', shop: shopId, slots: slotIds.length, items: its.length, ok: results.filter((r) => r.ok).length }); store.set('fs:log', L.slice(0, 100));
  return { results };
}
async function setStatus({ shop, id, status }) {
  await SP.callShop(String(shop), 'POST', FS + 'update_shop_flash_sale', {}, { flash_sale_id: Number(id), status: Number(status) === 1 ? 1 : 2 });
  return { ok: true };
}
async function remove({ shop, id }) { await SP.callShop(String(shop), 'POST', FS + 'delete_shop_flash_sale', {}, { flash_sale_id: Number(id) }); return { ok: true }; }
async function criteria(shopId) {
  const c = store.get('fs:criteria', null); if (c && Date.now() - c.at < 86400e3) return c.data;
  const r = await SP.callShop(shopId, 'GET', FS + 'get_item_criteria', {});
  const data = r.response || {}; store.set('fs:criteria', { at: Date.now(), data }); return data;
}

// ---------- mẫu đã lưu ----------
const tpls = () => store.get('fs:tpl', []);
function saveTpl(t, by) {
  const L = tpls(); const id = t.id || Math.random().toString(36).slice(2, 10);
  const row = { id, name: String(t.name || 'Mẫu Flash Sale').slice(0, 60), shop: String(t.shop || ''), settings: t.settings || {}, items: (t.items || []).slice(0, 200), by: by || '', at: Date.now() };
  const i = L.findIndex((x) => x.id === id); if (i >= 0) L[i] = row; else L.unshift(row);
  store.set('fs:tpl', L.slice(0, 50)); return { list: tpls() };
}
function delTpl(id) { store.set('fs:tpl', tpls().filter((x) => x.id !== id)); return { list: tpls() }; }

// ---------- phân tích khung giờ: đơn & doanh thu theo khung giờ Flash Sale (30 ngày) + hiệu quả các Flash Sale đã chạy ----------
const BANDS = [[0, 9], [9, 12], [12, 15], [15, 17], [17, 19], [19, 21], [21, 24]];
async function analysis({ shop, days = 30 }) {
  const today = dayOf(nowS()); const from = D.addDays(today, -(Math.max(7, Math.min(90, Number(days) || 30))));
  const to = D.addDays(today, -1);
  const orders = D.ordersIn(from, to, shop && shop !== 'all' ? shop : 'all').filter((o) => o.status !== 'da_huy');
  const nDays = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1);
  const bands = BANDS.map(([a, b]) => { const l = orders.filter((o) => o.hour >= a && o.hour < b); const rev = l.reduce((s, o) => s + (o.revenue || 0), 0); return { label: `${String(a).padStart(2, '0')}:00–${b === 24 ? '00' : String(b).padStart(2, '0')}:00`, a, b, orders: l.length, revenue: rev, perHour: l.length / nDays / (b - a), perDay: l.length / nDays }; });
  // Flash Sale đã kết thúc: lượt click, nhắc, so với đơn trong khung giờ đó
  const past = []; const errors = [];
  for (const id of shopIds(shop)) { try { (await listAll(id, { type: 3, from, to: today })).forEach((f) => past.push(f)); } catch (e) { errors.push(msg(e)); } }
  const byBand = {};
  for (const f of past) {
    const h = Number(hhmm(f.start).slice(0, 2)); const k = BANDS.findIndex(([a, b]) => h >= a && h < b); if (k < 0) continue;
    const l = D.ordersIn(f.day, f.day, f.shop).filter((o) => o.status !== 'da_huy' && o.hour >= Number(hhmm(f.start).slice(0, 2)) && (f.end - f.start >= 86400 || o.hour < (Number(hhmm(f.end).slice(0, 2)) || 24)));
    const x = byBand[k] || (byBand[k] = { runs: 0, clicks: 0, reminders: 0, orders: 0, revenue: 0 });
    x.runs++; x.clicks += f.clicks; x.reminders += f.reminders; x.orders += l.length; x.revenue += l.reduce((s, o) => s + (o.revenue || 0), 0);
  }
  bands.forEach((b, i) => { b.fs = byBand[i] || null; });
  const best = [...bands].sort((a, b) => b.perHour - a.perHour).slice(0, 3).map((b) => b.label);
  return { from, to, days: nDays, bands, best, pastCount: past.length, errors: [...new Set(errors)], live: D.isLive() };
}

module.exports = { advice, history, products, slots, calendar, listAll, items, create, setStatus, remove, criteria, tpls, saveTpl, delTpl, analysis, msg };
