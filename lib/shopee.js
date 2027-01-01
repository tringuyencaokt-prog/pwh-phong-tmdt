'use strict';
// ============================================================
//  KẾT NỐI SHOPEE OPEN PLATFORM (API v2)
//  Cần biến môi trường trên Render:
//    SHOPEE_PARTNER_ID, SHOPEE_PARTNER_KEY  (lấy ở App của bạn trên open.shopee.com)
//    SHOPEE_ENV = live | test               (mặc định live; test = sandbox)
//  Luồng: /shopee/connect -> Shopee -> /shopee/callback?code&shop_id -> đổi token
//  -> tự làm mới token (access 4 giờ, refresh 30 ngày) -> đồng bộ đơn, tồn kho, ads, tiền về.
// ============================================================
const crypto = require('crypto');
const store = require('./store');

const TZ = 7 * 3600;
const cfg = () => ({
  id: Number(String(process.env.SHOPEE_PARTNER_ID || '0').trim()),
  key: String(process.env.SHOPEE_PARTNER_KEY || '').trim(), // bỏ khoảng trắng/xuống dòng lỡ dán kèm
  env: String(process.env.SHOPEE_ENV || '').trim().toLowerCase() === 'test' ? 'test' : 'live',
  // Sandbox v2 của Shopee dùng máy chủ openplatform.sandbox.test-stable.shopee.sg (máy chủ test cũ báo error_sign với key mới)
  host: String(process.env.SHOPEE_HOST || '').trim().replace(/\/+$/, '') || (String(process.env.SHOPEE_ENV || '').trim().toLowerCase() === 'test' ? 'https://openplatform.sandbox.test-stable.shopee.sg' : 'https://partner.shopeemobile.com'),
});
const configured = () => { const c = cfg(); return !!(c.id && c.key); };
const now = () => Math.floor(Date.now() / 1000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sign = (base) => crypto.createHmac('sha256', cfg().key).update(base).digest('hex');

// ---------- nhật ký ----------
function log(shopId, msg, level = 'info') {
  const arr = store.get('shopee:log', []);
  arr.push({ ts: Date.now(), shop: shopId || null, level, msg: String(msg).slice(0, 300) });
  store.set('shopee:log', arr.slice(-150));
  if (level !== 'info') console.log(`[shopee] ${shopId || ''} ${msg}`);
}

// ---------- shop đã kết nối ----------
const shops = () => store.get('shopee:shops', {});
function saveShop(s) { const all = shops(); all[s.shop_id] = s; store.set('shopee:shops', all); bump(); }
function removeShop(id) {
  const all = shops(); delete all[id]; store.set('shopee:shops', all);
  store.keys(`shopee:orders:${id}:`).concat([`shopee:stock:${id}`, `shopee:ads:${id}`, `shopee:adsgmv:${id}`, `shopee:adsstat:${id}`, `shopee:adsbal:${id}`, `shopee:comments:${id}`, `shopee:escrow:${id}`]).forEach((k) => store.del(k));
  bump();
}
let VERSION = 1;
const bump = () => { VERSION++; };

// ---------- gọi API ----------
async function http(method, path, query, body) {
  const url = new URL(cfg().host + path);
  Object.entries(query).forEach(([k, v]) => { if (v !== undefined && v !== null) url.searchParams.set(k, Array.isArray(v) ? v.join(',') : String(v)); });
  const res = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let j; try { j = JSON.parse(text); } catch { throw new Error(`Shopee trả về không phải JSON (HTTP ${res.status})`); }
  if (j.error) { const e = new Error(`${j.error}: ${j.message || ''}`.trim()); e.code = j.error; throw e; }
  return j;
}
function publicQuery(path) { const c = cfg(); const ts = now(); return { partner_id: c.id, timestamp: ts, sign: sign(`${c.id}${path}${ts}`) }; }

function authUrl(redirect) {
  const path = '/api/v2/shop/auth_partner';
  const q = publicQuery(path);
  const u = new URL(cfg().host + path);
  Object.entries({ ...q, redirect }).forEach(([k, v]) => u.searchParams.set(k, v));
  return u.toString();
}

async function exchangeCode(code, shopId) {
  const path = '/api/v2/auth/token/get';
  const j = await http('POST', path, publicQuery(path), { code, shop_id: Number(shopId), partner_id: cfg().id });
  const s = shops()[shopId] || { shop_id: String(shopId), connected_at: Date.now(), backfill: { done: false, cursorDay: null } };
  Object.assign(s, { access_token: j.access_token, refresh_token: j.refresh_token, expire_at: Date.now() + (j.expire_in || 14400) * 1000, refresh_expire_at: Date.now() + 30 * 864e5, error: null, needReauth: false, env: cfg().env }); // kết nối lại thì bỏ cờ cần kết nối lại
  saveShop(s);
  try { const info = await call(s, 'GET', '/api/v2/shop/get_shop_info'); s.name = info.shop_name || info.response?.shop_name || s.name; s.region = info.region || info.response?.region; saveShop(s); } catch (e) { log(shopId, 'Không lấy được tên shop: ' + e.message, 'warn'); }
  log(shopId, `Đã kết nối shop ${s.name || shopId}`);
  return s;
}

async function refreshToken(s) {
  const path = '/api/v2/auth/access_token/get';
  const j = await http('POST', path, publicQuery(path), { refresh_token: s.refresh_token, shop_id: Number(s.shop_id), partner_id: cfg().id });
  Object.assign(s, { access_token: j.access_token, refresh_token: j.refresh_token || s.refresh_token, expire_at: Date.now() + (j.expire_in || 14400) * 1000, refresh_expire_at: Date.now() + 30 * 864e5, error: null });
  saveShop(s);
  log(s.shop_id, 'Đã làm mới token');
}
async function ensureToken(s) { if (!s.expire_at || s.expire_at - Date.now() < 30 * 60e3) await refreshToken(s); }

async function call(s, method, path, params = {}, body) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await ensureToken(s);
    const c = cfg(); const ts = now();
    const q = { partner_id: c.id, timestamp: ts, access_token: s.access_token, shop_id: Number(s.shop_id), sign: sign(`${c.id}${path}${ts}${s.access_token}${s.shop_id}`), ...(method === 'GET' ? params : {}) };
    try { return await http(method, path, q, method === 'GET' ? undefined : body || params); }
    catch (e) {
      if (/invalid_acce+ss_token|error_auth|invalid_access_token/i.test(e.code || '') && attempt === 0) { s.expire_at = 0; continue; }
      if (/error_busy|error_server|too_many/i.test(e.code || e.message) && attempt < 2) { await sleep(2000 * (attempt + 1)); continue; }
      throw e;
    }
  }
  throw new Error('Gọi Shopee thất bại sau 3 lần');
}

// ---------- chuẩn hóa dữ liệu ----------
const STATUS_MAP = { UNPAID: 'cho_xac_nhan', INVOICE_PENDING: 'cho_xac_nhan', READY_TO_SHIP: 'cho_lay_hang', PROCESSED: 'cho_lay_hang', RETRY_SHIP: 'dang_giao', SHIPPED: 'dang_giao', TO_CONFIRM_RECEIVE: 'dang_giao', COMPLETED: 'da_giao', IN_CANCEL: 'da_huy', CANCELLED: 'da_huy', TO_RETURN: 'tra_hang' };
const skuOf = (it) => String(it.model_sku || it.item_sku || `${it.item_id}-${it.model_id || 0}`).trim();
const vnDate = (sec) => new Date((sec + TZ) * 1000).toISOString();
function normOrder(o, shopId) {
  const ts = ((o.create_time || 0) + TZ) * 1000;
  const items = (o.item_list || []).map((it) => ({
    sku: skuOf(it), name: [it.item_name, it.model_name].filter(Boolean).join(' – '),
    qty: Number(it.model_quantity_purchased || 1), price: Math.round(Number(it.model_discounted_price ?? it.model_original_price ?? 0)),
  }));
  const revenue = items.reduce((a, i) => a + i.qty * i.price, 0) || Math.round(Number(o.total_amount || 0));
  // giá ảo (giá gốc trước khi shop giảm giá sản phẩm) = model_original_price
  const orig = (o.item_list || []).reduce((a, it) => a + Number(it.model_quantity_purchased || 1) * Math.round(Number(it.model_original_price ?? it.model_discounted_price ?? 0)), 0) || revenue;
  return {
    id: o.order_sn, shop: String(shopId), ts, date: vnDate(o.create_time).slice(0, 10), hour: new Date(ts).getUTCHours(), items, revenue,
    status: STATUS_MAP[o.order_status] || 'cho_xac_nhan', raw_status: o.order_status, buyer: o.buyer_username || (o.buyer_user_id ? `kh_${o.buyer_user_id}` : '—'),
    carrier: String(o.shipping_carrier || o.checkout_shipping_carrier || '').trim(), payment: String(o.payment_method || '').trim(), cod: !!o.cod,
    updated: o.update_time ? (o.update_time + TZ) * 1000 : ts, cancelReason: o.cancel_reason || '', orig: Math.max(orig, revenue),
  };
}
function upsertOrders(shopId, list) {
  const byMonth = {};
  for (const o of list) (byMonth[o.date.slice(0, 7)] = byMonth[o.date.slice(0, 7)] || []).push(o);
  for (const [m, arr] of Object.entries(byMonth)) {
    const k = `shopee:orders:${shopId}:${m}`; const cur = store.get(k, {});
    arr.forEach((o) => { cur[o.id] = o; }); store.set(k, cur);
  }
  if (list.length) bump();
}

// ---------- đồng bộ ----------
const DETAIL_FIELDS = 'buyer_user_id,buyer_username,item_list,total_amount,pay_time,order_status,shipping_carrier,payment_method,cod,cancel_reason';
// Đơn tải trước bản này chưa có vận chuyển / thanh toán → tải lại chi tiết theo từng đợt
async function enrichOrders(s, max = 4000) {
  const todo = [];
  for (const k of store.keys(`shopee:orders:${s.shop_id}:`)) for (const o of Object.values(store.get(k, {}))) if (o.carrier === undefined || o.orig === undefined) todo.push(o.id); // orig: giá ảo (bổ sung 31/12)
  if (!todo.length) return { done: true, n: 0 };
  let n = 0;
  for (let i = 0; i < Math.min(todo.length, max); i += 50) {
    const d = await call(s, 'GET', '/api/v2/order/get_order_detail', { order_sn_list: todo.slice(i, i + 50), response_optional_fields: DETAIL_FIELDS });
    const list = (d.response?.order_list || []).map((o) => normOrder(o, s.shop_id));
    upsertOrders(s.shop_id, list); n += list.length;
    // đơn Shopee không trả về (quá cũ) → đánh dấu để không lặp lại
    const got = new Set(list.map((o) => o.id));
    todo.slice(i, i + 50).filter((id) => !got.has(id)).forEach((id) => { for (const k of store.keys(`shopee:orders:${s.shop_id}:`)) { const m = store.get(k, {}); if (m[id]) { if (m[id].carrier === undefined) m[id].carrier = ''; if (m[id].orig === undefined) m[id].orig = null; store.set(k, m); break; } } });
    await sleep(120);
  }
  return { done: todo.length <= max, n, left: Math.max(0, todo.length - max) };
}
async function fetchOrders(s, field, from, to) {
  let total = 0;
  for (let a = from; a < to; a += 15 * 86400) {
    const b = Math.min(to, a + 15 * 86400 - 1);
    let cursor = '';
    do {
      const r = await call(s, 'GET', '/api/v2/order/get_order_list', { time_range_field: field, time_from: a, time_to: b, page_size: 100, cursor, response_optional_fields: 'order_status' });
      const resp = r.response || {};
      const sns = (resp.order_list || []).map((x) => x.order_sn);
      for (let i = 0; i < sns.length; i += 50) {
        const d = await call(s, 'GET', '/api/v2/order/get_order_detail', { order_sn_list: sns.slice(i, i + 50), response_optional_fields: DETAIL_FIELDS });
        const list = (d.response?.order_list || []).map((o) => normOrder(o, s.shop_id));
        upsertOrders(s.shop_id, list); total += list.length;
        await sleep(120);
      }
      cursor = resp.more ? resp.next_cursor : '';
    } while (cursor);
  }
  return total;
}

const stockOf = (x) => Number(x?.stock_info_v2?.summary_info?.total_available_stock ?? x?.stock_info?.[0]?.current_stock ?? x?.stock_info?.[0]?.normal_stock ?? 0);
const priceOf = (x) => Number(x?.price_info?.[0]?.current_price ?? x?.price_info?.[0]?.original_price ?? 0);
async function syncStock(s) {
  const items = []; let offset = 0;
  for (let guard = 0; guard < 200; guard++) {
    const r = await call(s, 'GET', '/api/v2/product/get_item_list', { offset, page_size: 100, item_status: 'NORMAL' });
    (r.response?.item || []).forEach((x) => items.push(x.item_id));
    if (!r.response?.has_next_page) break; offset = r.response.next_offset;
  }
  const stock = {};
  for (let i = 0; i < items.length; i += 50) {
    const r = await call(s, 'GET', '/api/v2/product/get_item_base_info', { item_id_list: items.slice(i, i + 50) });
    for (const it of r.response?.item_list || []) {
      if (it.has_model) {
        try {
          const m = await call(s, 'GET', '/api/v2/product/get_model_list', { item_id: it.item_id });
          for (const md of m.response?.model || []) {
            const sku = String(md.model_sku || `${it.item_id}-${md.model_id}`).trim();
            const tier = (md.tier_index || []).map((t, k) => m.response?.tier_variation?.[k]?.option_list?.[t]?.option).filter(Boolean).join(' / ');
            stock[sku] = { name: [it.item_name, tier].filter(Boolean).join(' – '), price: priceOf(md), stock: stockOf(md), item: it.item_id, model: md.model_id };
          }
        } catch (e) { log(s.shop_id, `Không lấy được phân loại của sản phẩm ${it.item_id}: ${e.message}`, 'warn'); }
        await sleep(80);
      } else {
        const sku = String(it.item_sku || `${it.item_id}-0`).trim();
        stock[sku] = { name: it.item_name, price: priceOf(it), stock: stockOf(it), item: it.item_id, model: 0 };
      }
    }
  }
  store.set(`shopee:stock:${s.shop_id}`, stock); store.set(`shopee:stockat:${s.shop_id}`, Date.now()); bump();
  return Object.keys(stock).length;
}

const ddmmyyyy = (d) => d.split('-').reverse().join('-');
const addStat = (st, x) => { st.expense += Number(x.expense || 0); st.orders += Number(x.broad_order ?? x.direct_order ?? 0); st.gmv += Number(x.broad_gmv ?? x.direct_gmv ?? 0); st.clicks += Number(x.clicks || 0); st.impression += Number(x.impression || 0); };
async function syncAds(s, dates, { quietStop = false } = {}) {
  const ads = store.get(`shopee:ads:${s.shop_id}`, {});
  const gmv = store.get(`shopee:adsgmv:${s.shop_id}`, {});
  const stat = store.get(`shopee:adsstat:${s.shop_id}`, {});
  let ok = 0;
  for (const d of dates) {
    try {
      const r = await call(s, 'GET', '/api/v2/ads/get_all_cpc_ads_hourly_performance', { performance_date: ddmmyyyy(d) });
      const list = Array.isArray(r.response) ? r.response : r.response?.hourly_performance_list || r.response?.list || [];
      const arr = new Array(24).fill(0), g = new Array(24).fill(0);
      const st = { expense: 0, orders: 0, gmv: 0, clicks: 0, impression: 0, hourly: true };
      list.forEach((h) => { const hr = Number(h.hour); if (hr >= 0 && hr < 24) { arr[hr] += Number(h.expense || 0); g[hr] += Number(h.broad_gmv ?? h.direct_gmv ?? 0); } addStat(st, h); });
      ads[d] = arr; gmv[d] = g; stat[d] = st; ok++;
    } catch (e) {
      if (quietStop) break; // lùi về quá khứ tới khi Shopee không cho nữa
      if (ok === 0) { log(s.shop_id, `Chưa lấy được dữ liệu quảng cáo (${e.message}). Có thể App chưa được cấp quyền Ads API.`, 'warn'); break; }
    }
    await sleep(100);
  }
  store.set(`shopee:ads:${s.shop_id}`, ads); store.set(`shopee:adsgmv:${s.shop_id}`, gmv); store.set(`shopee:adsstat:${s.shop_id}`, stat); bump();
  return ok;
}
async function syncAdsDaily(s, fromDate, toDate) {
  const ads = store.get(`shopee:ads:${s.shop_id}`, {});
  const gmv = store.get(`shopee:adsgmv:${s.shop_id}`, {});
  const stat = store.get(`shopee:adsstat:${s.shop_id}`, {});
  let d0 = new Date(fromDate + 'T00:00:00Z');
  const end = new Date(toDate + 'T00:00:00Z');
  while (d0 <= end) {
    // Shopee chỉ cho tối đa "1 tháng" mỗi lần (31 ngày bị từ chối) → lấy từng đợt 28 ngày
    const d1 = new Date(Math.min(end, d0.getTime() + 27 * 86400000));
    try {
      const r = await call(s, 'GET', '/api/v2/ads/get_all_cpc_ads_daily_performance', { start_date: ddmmyyyy(d0.toISOString().slice(0, 10)), end_date: ddmmyyyy(d1.toISOString().slice(0, 10)) });
      const list = Array.isArray(r.response) ? r.response : r.response?.daily_performance_list || r.response?.list || [];
      list.forEach((x) => {
        const d = String(x.date || '').split('-').reverse().join('-'); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
        if (!stat[d]?.hourly) { const st = { expense: 0, orders: 0, gmv: 0, clicks: 0, impression: 0, hourly: false }; addStat(st, x); stat[d] = st; }
        if (!ads[d]) { const arr = new Array(24).fill(0); arr[12] = Number(x.expense || 0); ads[d] = arr; const g = new Array(24).fill(0); g[12] = Number(x.broad_gmv ?? x.direct_gmv ?? 0); gmv[d] = g; }
      });
    } catch (e) { log(s.shop_id, `Chưa lấy được quảng cáo theo ngày (${e.message})`, 'warn'); break; }
    d0 = new Date(d1.getTime() + 86400000);
    await sleep(150);
  }
  store.set(`shopee:ads:${s.shop_id}`, ads); store.set(`shopee:adsgmv:${s.shop_id}`, gmv); store.set(`shopee:adsstat:${s.shop_id}`, stat); bump();
}

// tiền quảng cáo đã tiêu giữa 2 thời điểm (ms), theo dữ liệu Shopee Ads từng giờ
function adsSpendBetween(shopId, a, b) {
  const ads = store.get(`shopee:ads:${shopId}`, {}); let sum = 0;
  for (let t = Math.floor(a / 3600e3) * 3600e3; t < b; t += 3600e3) {
    const d = new Date(t + TZ * 1000); const v = (ads[d.toISOString().slice(0, 10)] || [])[d.getUTCHours()] || 0;
    sum += (v * (Math.min(b, t + 3600e3) - Math.max(a, t))) / 3600e3;
  }
  return sum;
}
async function syncAdsBalance(s) {
  const r = await call(s, 'GET', '/api/v2/ads/get_total_balance');
  const bal = Number(r.response?.total_balance ?? r.response?.balance ?? NaN);
  if (Number.isFinite(bal)) store.set(`shopee:adsbal:${s.shop_id}`, { balance: bal, at: Date.now() });
  return bal;
}

// ---------- đánh giá (đọc + trả lời) ----------
async function syncComments(s, { pages = 6 } = {}) {
  const cm = store.get(`shopee:comments:${s.shop_id}`, {});
  let cursor = '', n = 0;
  for (let p = 0; p < pages; p++) {
    const r = await call(s, 'GET', '/api/v2/product/get_comment', { cursor, page_size: 100 });
    const list = r.response?.item_comment_list || [];
    list.forEach((c) => {
      cm[c.comment_id] = {
        id: String(c.comment_id), shop: String(s.shop_id), item_id: c.item_id, model_id: c.model_id, order_sn: c.order_sn || '', buyer: c.buyer_username || '',
        stars: Number(c.rating_star || 0), text: c.comment || '', ts: (Number(c.create_time || 0) + TZ) * 1000,
        reply: c.comment_reply?.reply || '', replyTs: c.comment_reply?.create_time ? (c.comment_reply.create_time + TZ) * 1000 : null, editable: c.editable,
        media: (c.media?.image_url_list || c.image_url_list || []).slice(0, 4),
      };
      n++;
    });
    if (!r.response?.more || !r.response?.next_cursor) break;
    cursor = r.response.next_cursor;
    await sleep(120);
  }
  // giữ 1500 đánh giá mới nhất
  const keep = Object.values(cm).sort((a, b) => b.ts - a.ts).slice(0, 1500);
  store.set(`shopee:comments:${s.shop_id}`, Object.fromEntries(keep.map((c) => [c.id, c]))); bump();
  return n;
}
async function replyComment(shopId, commentId, text) {
  const s = shops()[shopId]; if (!s) throw new Error('Shop chưa kết nối');
  const r = await call(s, 'POST', '/api/v2/product/reply_comment', {}, { comment_list: [{ comment_id: Number(commentId), comment: String(text).slice(0, 500) }] });
  const res = (r.response?.result_list || [])[0] || {};
  if (res.fail_error) throw new Error(`${res.fail_error}: ${res.fail_message || ''}`);
  const cm = store.get(`shopee:comments:${shopId}`, {});
  if (cm[commentId]) { cm[commentId].reply = String(text); cm[commentId].replyTs = Date.now() + TZ * 1000; store.set(`shopee:comments:${shopId}`, cm); bump(); }
  log(shopId, `Đã trả lời đánh giá ${commentId}`);
  return true;
}

// ---------- sản phẩm khách hỏi trong chat (tên, giá, tồn, ảnh) — nhớ tạm 30 phút ----------
const ITEM_CACHE = new Map();
async function itemInfo(shopId, ids) {
  const s = shops()[shopId]; if (!s) return [];
  ids = [...new Set((ids || []).map(String).filter((x) => /^\d+$/.test(x)))].slice(0, 10);
  const key = (id) => shopId + ':' + id;
  const need = ids.filter((id) => { const c = ITEM_CACHE.get(key(id)); return !c || Date.now() - c.at > 30 * 60e3; });
  if (need.length) {
    try {
      const r = await call(s, 'GET', '/api/v2/product/get_item_base_info', { item_id_list: need });
      for (const it of r.response?.item_list || []) {
        const x = { id: String(it.item_id), name: it.item_name || '', sku: it.item_sku || '', image: it.image?.image_url_list?.[0] || '', url: `https://shopee.vn/product/${shopId}/${it.item_id}`, price: priceOf(it), priceMax: 0, stock: stockOf(it), models: 0, at: Date.now() };
        if (it.has_model) {
          try {
            const m = await call(s, 'GET', '/api/v2/product/get_model_list', { item_id: it.item_id });
            const ms = m.response?.model || []; const ps = ms.map(priceOf).filter(Boolean);
            x.models = ms.length; x.price = ps.length ? Math.min(...ps) : 0; x.priceMax = ps.length ? Math.max(...ps) : 0; x.stock = ms.reduce((a, md) => a + stockOf(md), 0);
            x.modelList = ms.slice(0, 80).map((md) => ({ id: String(md.model_id), name: (md.tier_index || []).map((ti, k) => m.response?.tier_variation?.[k]?.option_list?.[ti]?.option).filter(Boolean).join(' / '), stock: stockOf(md), price: priceOf(md) }));
          } catch (e) { /* giữ thông tin chính */ }
        }
        ITEM_CACHE.set(key(x.id), x);
      }
    } catch (e) { /* không lấy được thì thôi */ }
  }
  return ids.map((id) => ITEM_CACHE.get(key(id))).filter(Boolean);
}
// mã sản phẩm nằm trong tin (thẻ sản phẩm, "Inquired Products"…): tìm mọi khóa item_id / item_id_list
function itemIdsOf(c, out = new Set(), depth = 0) {
  if (!c || typeof c !== 'object' || depth > 5) return out;
  for (const [k, v] of Object.entries(c)) {
    if (/^item_?id$/i.test(k) && /^\d+$/.test(String(v))) out.add(String(v));
    else if (/^item_?ids?(_?list)?$/i.test(k) && Array.isArray(v)) v.forEach((x) => { if (/^\d+$/.test(String(x))) out.add(String(x)); else itemIdsOf(x, out, depth + 1); });
    else if (v && typeof v === 'object') itemIdsOf(v, out, depth + 1);
  }
  return out;
}
// chữ trong tin dạng rich_text / faq…: gom các trường text, question, title, content (chuỗi) bên trong
function textOf(c, out = [], depth = 0) {
  if (!c || typeof c !== 'object' || depth > 5 || out.length > 12) return out;
  for (const [k, v] of Object.entries(c)) {
    if (typeof v === 'string' && /^(text|content|question|title|answer_text|desc|description|label)$/i.test(k) && v.trim() && !/^https?:/i.test(v)) out.push(v.trim());
    else if (v && typeof v === 'object') textOf(v, out, depth + 1);
  }
  return out;
}
// phân loại khách đang xem trên thẻ sản phẩm (chat_product_infos: item_id, model_id, model_name)
function picksOf(c) {
  const out = [];
  for (const x of c?.chat_product_infos || []) if (x && x.item_id) out.push({ item: String(x.item_id), model: x.model_id ? String(x.model_id) : '', modelName: x.model_name || '' });
  return out;
}
// ghi lại KHUNG (chỉ tên khóa, không nội dung) của các loại tin lạ để làm cho đúng
const shapeOf = (o, d = 0) => (o && typeof o === 'object' && d < 4 ? (Array.isArray(o) ? [o.length ? shapeOf(o[0], d + 1) : null] : Object.fromEntries(Object.keys(o).slice(0, 25).map((k) => [k, shapeOf(o[k], d + 1)]))) : typeof o);

// ---------- tin nhắn (Shopee chat) — chỉ đọc khi mở trang, không lưu ----------
const CHAT = { allowed: null, reason: '', at: 0, shapes: {}, meta: { conv: {}, convKeys: [], msgKeys: {}, flags: {} } };
// Ghi nhận (không lấy nội dung tin): loại tin cuối × phía gửi, tên trường, và giá trị các cờ ngắn (source/option/status…) để nhận ra tin do AI Shopee gửi
const FLAG_RE = /source|option|status|flag|bot|faq|auto|ai_|_ai|robot|assist|scene|biz|channel|tag/i;
function metaMsg(m, side) {
  const M = CHAT.meta; const k = (m.message_type || '?') + '|' + side;
  const ks = k + '|' + (m.status || ''); const SH = M.msgShape || (M.msgShape = {}); if (!SH[ks]) SH[ks] = { content: JSON.stringify(shapeOf(m.content)).slice(0, 400), source_content: JSON.stringify(shapeOf(m.source_content)).slice(0, 300), quoted: m.quoted_msg ? JSON.stringify(shapeOf(m.quoted_msg)).slice(0, 200) : '' };
  if (!M.msgKeys[k]) M.msgKeys[k] = Object.keys(m).slice(0, 40);
  for (const [f, v] of Object.entries(m)) {
    if (f === 'content' || !FLAG_RE.test(f) || v == null || typeof v === 'object' || String(v).length > 40) continue;
    const key = k + '.' + f; const set = M.flags[key] || (M.flags[key] = {}); const vv = String(v);
    if (Object.keys(set).length < 10 || set[vv]) set[vv] = (set[vv] || 0) + 1;
  }
  if (m.content && typeof m.content === 'object') for (const [f, v] of Object.entries(m.content)) {
    if (!FLAG_RE.test(f) || v == null || typeof v === 'object' || String(v).length > 40) continue;
    const key = k + '.content.' + f; const set = M.flags[key] || (M.flags[key] = {}); const vv = String(v);
    if (Object.keys(set).length < 10 || set[vv]) set[vv] = (set[vv] || 0) + 1;
  }
}
function chatErr(e) {
  if (/permission|not_allow|no_permission|access|forbidden|error_auth|invalid_api|api_not_found|not_found/i.test(e.code || e.message)) { CHAT.allowed = false; CHAT.reason = e.message; CHAT.at = Date.now(); }
  throw e;
}
const SYS_MSG = new Set(['notification', 'voucher']);
async function chatList(shopId, { next = '', type = 'all' } = {}) {
  const s = shops()[shopId]; if (!s) throw new Error('Shop chưa kết nối');
  try {
    const q = { direction: 'older', type, page_size: 30 }; if (next) q.next_timestamp_nano = next;
    const r = await call(s, 'GET', '/api/v2/sellerchat/get_conversation_list', q);
    CHAT.allowed = true; CHAT.reason = '';
    const res = r.response || {};
    return {
      conversations: (res.conversations || []).map((c) => { const fromShop = c.latest_message_from_id != null ? String(c.latest_message_from_id) !== String(c.to_id) : false; const mk = (c.latest_message_type || '?') + '|' + (fromShop ? 'shop' : 'khach'); CHAT.meta.conv[mk] = (CHAT.meta.conv[mk] || 0) + 1; const cs = CHAT.meta.convShape || (CHAT.meta.convShape = {}); if (!cs[mk]) cs[mk] = { content: JSON.stringify(shapeOf(c.latest_message_content)).slice(0, 400), options: {} }; cs[mk].options[String(c.last_message_option)] = (cs[mk].options[String(c.last_message_option)] || 0) + 1; if (!CHAT.meta.convKeys.length) CHAT.meta.convKeys = Object.keys(c).slice(0, 40); // Trợ lý AI Shopee: rich_text = AI đã trả lời, faq_unsupported = AI không trả lời được, bundle_message = khách bấm "Chat với Người bán"; option 16512 = tin tự động ngoài giờ
      const lt = c.latest_message_type || ''; const ai = lt === 'rich_text' ? 'replied' : lt === 'faq_unsupported' ? 'cant' : lt === 'bundle_message' ? 'handover' : Number(c.last_message_option) === 16512 ? 'offwork' : '';
      return ({ lastType: lt, ai,
        id: String(c.conversation_id), to_id: String(c.to_id), name: c.to_name || '', avatar: c.to_avatar || '', unread: Number(c.unread_count || 0), pinned: !!c.pinned,
        ts: c.last_message_timestamp ? Math.round(Number(c.last_message_timestamp) / 1e6) + TZ * 1000 : null,
        last: ai === 'replied' ? '🤖 AI Shopee đã trả lời khách' : ai === 'cant' ? '⚠️ AI Shopee không trả lời được' : ai === 'handover' ? '🙋 Khách bấm Chat với Người bán' : c.latest_message_content?.text || (lt && lt !== 'text' ? `[${lt}]` : ''),
        // Shopee ghi người gửi bằng mã tài khoản (không phải mã shop): khác mã khách (to_id) nghĩa là shop gửi
        lastFromShop: ai === 'replied' ? true : ai === 'offwork' || ai === 'cant' || ai === 'handover' ? false : (SYS_MSG.has(lt) && Number(c.unread_count || 0) > 0) ? false : fromShop, // tin cuối là thông báo/voucher Shopee tự gửi mà khách còn tin chưa đọc → vẫn là chưa trả lời
      }); }),
      next: res.page_result?.next_cursor?.next_message_time_nano || '', more: !!res.page_result?.more,
    };
  } catch (e) { return chatErr(e); }
}
async function chatMessages(shopId, convId, buyerId, { markRead = true } = {}) {
  const s = shops()[shopId]; if (!s) throw new Error('Shop chưa kết nối');
  try {
    const r = await call(s, 'GET', '/api/v2/sellerchat/get_message', { conversation_id: convId, page_size: 50 });
    for (const m of r.response?.messages || []) if (m.message_type && m.message_type !== 'text' && Object.keys(CHAT.shapes).length < 20) CHAT.shapes[m.message_type] = JSON.stringify(shapeOf(m.content)).slice(0, 800);
    for (const m of r.response?.messages || []) metaMsg(m, (buyerId ? String(m.from_id) !== String(buyerId) : String(m.from_shop_id || '') === String(shopId)) ? 'shop' : 'khach');
    const msgs = (r.response?.messages || []).map((m) => ({
      id: String(m.message_id), fromShop: buyerId ? String(m.from_id) !== String(buyerId) : String(m.from_shop_id || '') === String(shopId), type: m.message_type,
      status: m.status || '', auto: /auto_?reply/.test(String(m.status || '')), // tin tự động (chào, ngoài giờ): không tính là khách nhắn, cũng không tính là shop đã trả lời
      sys: SYS_MSG.has(m.message_type), // tin hệ thống Shopee gửi kèm (thông báo đơn, voucher): không phải shop trả lời khách
      bundle: m.message_type === 'bundle_message' ? { botReplied: !!m.content?.shop_chat_bot_replied } : null,
      text: m.content?.text || (m.message_type === 'bundle_message' ? (m.content?.messages || []).filter((x) => typeof x === 'string').join('\n') : '') || (m.message_type && !['text', 'item', 'item_list', 'order', 'sticker', 'image', 'notification'].includes(m.message_type) ? [...new Set(textOf(m.content))].join(' · ').slice(0, 600) : '') || '', image: m.content?.url || m.content?.image_url || '', sticker: m.message_type === 'sticker',
      item: m.content?.item_id ? { id: m.content.item_id, name: m.content.name || '' } : null, order: m.content?.order_sn || '', items: [...itemIdsOf(m.content)], picks: picksOf(m.content),
      ts: m.created_timestamp ? Number(m.created_timestamp) * 1000 + TZ * 1000 : null,
    })).sort((a, b) => (a.ts || 0) - (b.ts || 0));
    const lastBuyer = [...msgs].reverse().find((m) => !m.fromShop && !m.auto && !m.sys);
    if (lastBuyer && markRead) call(s, 'POST', '/api/v2/sellerchat/read_conversation', {}, { conversation_id: Number(convId), last_read_message_id: lastBuyer.id }).catch(() => {});
    return { messages: msgs };
  } catch (e) { return chatErr(e); }
}
async function chatSend(shopId, toId, text) {
  const s = shops()[shopId]; if (!s) throw new Error('Shop chưa kết nối');
  const t = String(text || '').trim().slice(0, 1000); if (!t) throw new Error('Tin nhắn trống');
  try {
    const r = await call(s, 'POST', '/api/v2/sellerchat/send_message', {}, { to_id: Number(toId), message_type: 'text', content: { text: t } });
    log(shopId, 'Đã gửi tin nhắn cho khách');
    return { ok: true, message_id: String(r.response?.message_id || '') };
  } catch (e) { return chatErr(e); }
}

// ---------- vận chuyển: chuẩn bị hàng + phiếu giao hàng ----------
async function callRaw(s, path, body) {
  await ensureToken(s);
  const c = cfg(); const ts = now();
  const url = new URL(c.host + path);
  Object.entries({ partner_id: c.id, timestamp: ts, access_token: s.access_token, shop_id: Number(s.shop_id), sign: sign(`${c.id}${path}${ts}${s.access_token}${s.shop_id}`) }).forEach(([k, v]) => url.searchParams.set(k, String(v)));
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const type = res.headers.get('content-type') || '';
  const buf = Buffer.from(await res.arrayBuffer());
  if (/json/i.test(type) || buf.slice(0, 1).toString() === '{') {
    let j; try { j = JSON.parse(buf.toString('utf8')); } catch { throw new Error('Shopee trả về dữ liệu không đọc được'); }
    if (j.error) { const e = new Error(`${j.error}: ${j.message || ''}`.trim()); e.code = j.error; throw e; }
    throw new Error('Shopee không trả về file phiếu');
  }
  return { buf, type: type || 'application/pdf' };
}
const slotText = (t) => t.time_text || (t.date ? new Date((t.date + TZ) * 1000).toISOString().slice(0, 10).split('-').reverse().join('/') : String(t.pickup_time_id));
async function shipParams(shopId, orderSn) {
  const s = shops()[shopId]; if (!s) throw new Error('Shop chưa kết nối');
  const r = await call(s, 'GET', '/api/v2/logistics/get_shipping_parameter', { order_sn: orderSn });
  const res = r.response || {}; const info = res.info_needed || {};
  return {
    info,
    pickup: info.pickup ? (res.pickup?.address_list || []).map((a) => ({ id: a.address_id, text: [a.address, a.town, a.district, a.city, a.state].filter(Boolean).join(', '), flags: a.address_flag || [], slots: (a.time_slot_list || []).map((t) => ({ id: t.pickup_time_id, text: slotText(t), recommended: (t.flags || []).includes('recommended') })) })) : null,
    dropoff: info.dropoff ? { needBranch: (info.dropoff || []).includes('branch_id'), branches: (res.dropoff?.branch_list || []).length } : null,
    nonIntegrated: !!info.non_integrated,
  };
}
async function refreshOrders(list) {
  const by = {}; list.forEach((o) => { (by[o.shop] = by[o.shop] || []).push(o.id); });
  for (const [shopId, ids] of Object.entries(by)) {
    const s = shops()[shopId]; if (!s) continue;
    for (let i = 0; i < ids.length; i += 50) {
      try { const d = await call(s, 'GET', '/api/v2/order/get_order_detail', { order_sn_list: ids.slice(i, i + 50), response_optional_fields: DETAIL_FIELDS }); upsertOrders(shopId, (d.response?.order_list || []).map((o) => normOrder(o, shopId))); } catch (e) { /* lần đồng bộ sau sẽ cập nhật */ }
    }
  }
}
async function shipOrders(list, { method, address_id, pickup_time_id }) {
  const results = [];
  for (const it of list) {
    const s = shops()[it.shop];
    if (!s) { results.push({ id: it.id, ok: false, error: 'Shop chưa kết nối' }); continue; }
    try {
      const p = await call(s, 'GET', '/api/v2/logistics/get_shipping_parameter', { order_sn: it.id });
      const res = p.response || {}; const info = res.info_needed || {};
      const body = { order_sn: it.id };
      if (method === 'pickup') {
        if (!info.pickup) throw new Error('Đơn này không có lựa chọn lấy hàng tận nơi');
        const addrs = res.pickup?.address_list || [];
        const a = addrs.find((x) => String(x.address_id) === String(address_id)) || addrs.find((x) => (x.address_flag || []).includes('pickup_address')) || addrs[0];
        if (!a) throw new Error('Shopee không có địa chỉ lấy hàng cho đơn này');
        const slots = a.time_slot_list || [];
        const t = slots.find((x) => String(x.pickup_time_id) === String(pickup_time_id)) || slots.find((x) => (x.flags || []).includes('recommended')) || slots[0];
        body.pickup = { address_id: a.address_id }; if (t) body.pickup.pickup_time_id = t.pickup_time_id;
      } else if (method === 'dropoff') {
        if (!info.dropoff) throw new Error('Đơn này không có lựa chọn gửi tại bưu cục');
        if ((info.dropoff || []).includes('branch_id')) throw new Error('Đơn này cần chọn bưu cục cụ thể, hãy xử lý trên Kênh Người Bán');
        body.dropoff = {}; if ((info.dropoff || []).includes('sender_real_name')) body.dropoff.sender_real_name = require('../config/brand').name;
      } else throw new Error('Chưa chọn cách giao hàng');
      await call(s, 'POST', '/api/v2/logistics/ship_order', {}, body);
      results.push({ id: it.id, ok: true });
    } catch (e) { results.push({ id: it.id, ok: false, error: e.message }); }
    await sleep(150);
  }
  const ok = list.filter((x) => results.find((r) => r.id === x.id && r.ok));
  if (ok.length) { await refreshOrders(ok); log(ok[0].shop, `Đã chuẩn bị hàng ${ok.length} đơn (${method === 'pickup' ? 'lấy hàng tận nơi' : 'gửi tại bưu cục'})`); }
  return results;
}
// In phiếu giao hàng: kiểm tra trạng thái → mã vận đơn → loại phiếu → tạo phiếu theo từng đơn vị vận chuyển → chờ sẵn sàng → tải PDF → gộp 1 file
const NO_PRINT = { SHIPPED: 'shipped', TO_CONFIRM_RECEIVE: 'shipped', COMPLETED: 'shipped', RETRY_SHIP: 'shipped', TO_RETURN: 'shipped', CANCELLED: 'cancel', IN_CANCEL: 'cancel', UNPAID: 'unpaid', READY_TO_SHIP: 'ready' };
const NO_PRINT_MSG = {
  shipped: 'Đơn đã giao cho đơn vị vận chuyển, Shopee không cho in lại phiếu',
  cancel: 'Đơn đã hủy',
  unpaid: 'Đơn chưa thanh toán',
  ready: 'Đơn chưa chuẩn bị hàng: hãy bấm Chuẩn bị hàng trước',
};
function docErr(code, msg) {
  const m = String(msg || '');
  if (code === 'logistics.package_can_not_print' && /shipped/i.test(m)) return NO_PRINT_MSG.shipped;
  if (/can_not_download_together/.test(code || '')) return 'Shopee không cho tải chung các đơn này';
  return `${code}: ${m}`.trim();
}
async function mergePdfs(bufs) {
  if (bufs.length === 1) return bufs[0];
  const { PDFDocument } = require('pdf-lib');
  const out = await PDFDocument.create();
  for (const b of bufs) {
    const src = await PDFDocument.load(b, { ignoreEncryption: true });
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((pg) => out.addPage(pg));
  }
  return Buffer.from(await out.save());
}
async function shippingDocs(list) {
  const errors = [], parts = [], tracking = [];
  const by = {}; list.forEach((o) => { (by[o.shop] = by[o.shop] || []).push(o.id); });
  for (const [shopId, ids] of Object.entries(by)) {
    const s = shops()[shopId];
    if (!s) { ids.forEach((id) => errors.push({ id, error: 'Shop chưa kết nối' })); continue; }
    const p0 = parts.length;
    // 1) trạng thái + đơn vị vận chuyển mới nhất từ Shopee
    const info = {};
    for (let i = 0; i < ids.length; i += 50) {
      try {
        const d = await call(s, 'GET', '/api/v2/order/get_order_detail', { order_sn_list: ids.slice(i, i + 50), response_optional_fields: DETAIL_FIELDS });
        const L = d.response?.order_list || [];
        L.forEach((o) => { info[o.order_sn] = { status: o.order_status, carrier: String(o.shipping_carrier || '').trim() }; });
        upsertOrders(shopId, L.map((o) => normOrder(o, shopId)));
      } catch (e) { /* vẫn thử in, Shopee sẽ báo lỗi nếu có */ }
    }
    const ready = [];
    for (const id of ids) {
      const st = info[id]?.status; const why = NO_PRINT[st];
      if (why) { errors.push({ id, error: NO_PRINT_MSG[why] }); continue; }
      try {
        const t = await call(s, 'GET', '/api/v2/logistics/get_tracking_number', { order_sn: id });
        const tn = t.response?.tracking_number;
        if (!tn) errors.push({ id, error: 'Chưa có mã vận đơn: hãy bấm Chuẩn bị hàng trước (hoặc đợi Shopee cấp mã vài phút)' });
        else { ready.push({ order_sn: id, tracking_number: tn, carrier: info[id]?.carrier || '' }); tracking.push([id, tn]); }
      } catch (e) { errors.push({ id, error: e.message }); }
      await sleep(80);
    }
    // 2) loại phiếu Shopee gợi ý
    const types = {};
    for (let i = 0; i < ready.length; i += 50) {
      const chunk = ready.slice(i, i + 50);
      try {
        const pr = await call(s, 'POST', '/api/v2/logistics/get_shipping_document_parameter', {}, { order_list: chunk.map((x) => ({ order_sn: x.order_sn })) });
        (pr.response?.result_list || []).forEach((x) => { if (x.fail_error) errors.push({ id: x.order_sn, error: docErr(x.fail_error, x.fail_message) }); else types[x.order_sn] = x.suggest_shipping_document_type || (x.selectable_shipping_document_type || [])[0] || 'THERMAL_AIR_WAYBILL'; });
      } catch (e) { chunk.forEach((x) => errors.push({ id: x.order_sn, error: e.message })); }
    }
    // 3) nhóm theo đơn vị vận chuyển + loại phiếu (Shopee chỉ cho tải chung các đơn cùng kênh vận chuyển)
    const groups = {};
    ready.forEach((x) => { if (types[x.order_sn]) { const k = `${x.carrier}|${types[x.order_sn]}`; (groups[k] = groups[k] || []).push(x); } });
    for (const [key, all] of Object.entries(groups)) {
      const docType = key.split('|').pop();
      for (let i = 0; i < all.length; i += 50) {
        const arr = all.slice(i, i + 50);
        try {
          const cr = await call(s, 'POST', '/api/v2/logistics/create_shipping_document', {}, { order_list: arr.map((x) => ({ order_sn: x.order_sn, tracking_number: x.tracking_number, shipping_document_type: docType })) });
          const failed = new Set();
          (cr.response?.result_list || []).forEach((x) => { if (x.fail_error) { failed.add(x.order_sn); errors.push({ id: x.order_sn, error: docErr(x.fail_error, x.fail_message) }); } });
          let pending = arr.filter((x) => !failed.has(x.order_sn)); const done = [];
          for (let k = 0; k < 12 && pending.length; k++) {
            await sleep(k ? 1500 : 800);
            const rr = await call(s, 'POST', '/api/v2/logistics/get_shipping_document_result', {}, { order_list: pending.map((x) => ({ order_sn: x.order_sn, shipping_document_type: docType })) });
            const st = {}; (rr.response?.result_list || []).forEach((x) => { st[x.order_sn] = x; });
            pending = pending.filter((x) => {
              const r = st[x.order_sn];
              if (r?.status === 'READY') { done.push(x); return false; }
              if (r?.status === 'FAILED' || r?.fail_error) { errors.push({ id: x.order_sn, error: r.fail_error ? docErr(r.fail_error, r.fail_message) : 'Shopee tạo phiếu thất bại' }); return false; }
              return true;
            });
          }
          pending.forEach((x) => errors.push({ id: x.order_sn, error: 'Shopee tạo phiếu quá lâu, thử in lại sau ít phút' }));
          if (!done.length) continue;
          try {
            const f = await callRaw(s, '/api/v2/logistics/download_shipping_document', { shipping_document_type: docType, order_list: done.map((x) => ({ order_sn: x.order_sn })) });
            parts.push({ ...f, docType, orders: done.map((x) => x.order_sn) });
          } catch (e) {
            // tải chung bị từ chối → tải từng đơn rồi gộp lại
            for (const x of done) {
              try {
                const f = await callRaw(s, '/api/v2/logistics/download_shipping_document', { shipping_document_type: docType, order_list: [{ order_sn: x.order_sn }] });
                parts.push({ ...f, docType, orders: [x.order_sn] });
              } catch (e2) { const m = /^([\w.]+): (.*)$/.exec(e2.message); errors.push({ id: x.order_sn, error: m ? docErr(m[1], m[2]) : e2.message }); }
              await sleep(120);
            }
          }
        } catch (e) { arr.forEach((x) => errors.push({ id: x.order_sn, error: e.message })); }
      }
    }
    const n = parts.slice(p0).reduce((a, f) => a + f.orders.length, 0);
    if (n) log(shopId, `Đã tạo phiếu giao hàng ${n} đơn`);
  }
  // 4) gộp tất cả thành 1 file PDF để in một lần
  const pdfs = parts.filter((f) => /pdf/i.test(f.type || '') || (f.buf && f.buf.slice(0, 4).toString() === '%PDF'));
  const others = parts.filter((f) => !pdfs.includes(f));
  let files = parts;
  if (pdfs.length > 1) {
    try { files = [{ buf: await mergePdfs(pdfs.map((f) => f.buf)), type: 'application/pdf', docType: [...new Set(pdfs.map((f) => f.docType))].join(','), orders: pdfs.flatMap((f) => f.orders) }, ...others]; }
    catch (e) { files = parts; }
  }
  return { files, errors, tracking };
}

// Trả hàng / hoàn tiền (đơn đã giao rồi mới trả): lấy từ Returns API, lưu theo mã yêu cầu
async function syncReturns(s, fromSec, toSec) {
  const key = `shopee:returns:${s.shop_id}`; const R = store.get(key, {}); let n = 0;
  for (let a = fromSec; a < toSec; a += 14 * 86400) {
    const b = Math.min(toSec, a + 14 * 86400);
    for (let page = 0; page < 50; page++) {
      const r = await call(s, 'GET', '/api/v2/returns/get_return_list', { page_no: page, page_size: 100, create_time_from: a, create_time_to: b });
      const L = r.response?.return || r.response?.return_list || [];
      L.forEach((x) => { R[x.return_sn] = { order: x.order_sn, status: x.status, refund: Number(x.refund_amount || 0), at: Number(x.create_time || 0), upd: Number(x.update_time || 0), solution: x.return_solution ?? null, neg: x.negotiation?.negotiation_status || null, comp: x.seller_compensation ? { st: x.seller_compensation.seller_compensation_status ?? null, amt: Number(x.seller_compensation.compensation_amount || 0) } : null, dispute: x.dispute_reason ?? null, reason: x.reason || '', logi: x.logistics_status || null, goods: x.needs_logistics !== false, arrived: !!x.is_arrived_at_warehouse }; n++; });
      if (!r.response?.more || !L.length) break;
      await sleep(120);
    }
  }
  store.set(key, R); bump(); return n;
}
// Ví người bán: lấy các giao dịch gắn mã đơn KHÔNG phải tiền quyết toán thường — VD "Điều chỉnh đặt hàng" (trả hàng/hoàn tiền sau quyết toán)
const ESCROW_T = /^ESCROW_VERIFIED_(ADD|MINUS)$|^WITHDRAWAL/;
async function syncWallet(s, fromSec, toSec) {
  const key = `shopee:wadj:${s.shop_id}`; const W = store.get(key, {}); const types = store.get(`shopee:wtypes:${s.shop_id}`, {}); let n = 0;
  for (let a = fromSec; a < toSec; a += 14 * 86400) {
    const b = Math.min(toSec, a + 14 * 86400 - 1);
    for (let page = 0; page < 100; page++) {
      const r = await call(s, 'GET', '/api/v2/payment/get_wallet_transaction_list', { page_no: page, page_size: 100, create_time_from: a, create_time_to: b });
      const L = r.response?.transaction_list || [];
      for (const x of L) {
        const ty = String(x.transaction_type || ''); types[ty] = (types[ty] || 0) + 1;
        if (!x.order_sn || ESCROW_T.test(ty)) continue;
        const id = String(x.transaction_id || `${ty}-${x.create_time}-${x.amount}`);
        const arr = W[x.order_sn] || (W[x.order_sn] = []);
        if (!arr.some((y) => y.id === id)) { arr.push({ id, type: ty, amt: Number(x.amount || 0), at: Number(x.create_time || 0), desc: String(x.description || x.reason || '').slice(0, 120) }); n++; }
      }
      if (!r.response?.more || !L.length) break;
      await sleep(120);
    }
  }
  store.set(key, W); store.set(`shopee:wtypes:${s.shop_id}`, types); bump(); return n;
}
async function syncEscrow(s, fromSec, toSec) {
  const esc = store.get(`shopee:escrow:${s.shop_id}`, {});
  let n = 0;
  for (let a = fromSec; a < toSec; a += 14 * 86400) {
    const b = Math.min(toSec, a + 14 * 86400 - 1);
    for (let page = 1; page < 200; page++) {
      const r = await call(s, 'GET', '/api/v2/payment/get_escrow_list', { release_time_from: a, release_time_to: b, page_size: 100, page_no: page });
      const list = r.response?.escrow_list || [];
      list.forEach((x) => { esc[x.order_sn] = { ...esc[x.order_sn], payout: Number(x.payout_amount || 0), released: x.escrow_release_time || null }; n++; }); // giữ chi tiết phí đã lấy
      if (!r.response?.more) break;
      await sleep(100);
    }
  }
  store.set(`shopee:escrow:${s.shop_id}`, esc); bump();
  return n;
}

// Phí sàn thật từng đơn (get_escrow_detail): hoa hồng, phí dịch vụ, phí thanh toán, AMS, voucher shop, tiền về
// "Điều chỉnh đặt hàng" (order_adjustment) — VD trả hàng/hoàn tiền sau khi đã quyết toán: shop bị trừ lại tiền
// các khoản khác 0 trong order_income (để soát điều chỉnh / hoàn tiền), chỉ lưu cho đơn có trả hàng
function incKeys(det) { const o = {}; for (const [k, v] of Object.entries(det.order_income || {})) { if (typeof v === 'number' && v) o[k] = v; else if (Array.isArray(v) && v.length) o[k] = JSON.stringify(v).slice(0, 300); } return o; }
function adjOf(det) {
  const L = det?.order_adjustment || det?.order_income?.order_adjustment || det?.adjustment_list || [];
  if (!Array.isArray(L) || !L.length) return null;
  const list = L.map((x) => ({ amt: Number(x.amount ?? x.adjustment_amount ?? 0), reason: String(x.adjustment_reason || x.reason || ''), at: Number(x.date || x.create_time || 0) }));
  return { list, sum: list.reduce((a, x) => a + x.amt, 0) };
}
function feeOf(inc) {
  const a = (k) => Math.abs(Number(inc?.[k] || 0));
  return { com: a('commission_fee'), svc: a('service_fee'), txn: a('seller_transaction_fee') || a('credit_card_transaction_fee'), ams: a('order_ams_commission_fee'), camp: a('campaign_fee'), vs: a('voucher_from_seller'), esc: Number(inc?.escrow_amount || 0), ship: Number(inc?.final_shipping_fee || 0), rship: a('reverse_shipping_fee'), adsTop: a('ads_escrow_top_up_fee_or_technical_support_fee'), rr: a('seller_return_refund'), lost: a('seller_lost_compensation'), vsh: a('voucher_from_shopee'), vcode: (Array.isArray(inc?.seller_voucher_code) ? inc.seller_voucher_code : [inc?.seller_voucher_code]).filter(Boolean).join(',').slice(0, 80) };
}
async function syncFeeDetails(s, max = 6000) {
  const key = `shopee:escrow:${s.shop_id}`;
  const esc = store.get(key, {});
  const t = now();
  const RT = new Set(Object.values(store.get(`shopee:returns:${s.shop_id}`, {})).map((x) => x.order)); // đơn có trả hàng: lấy lại chi tiết để có số tiền hoàn thật (seller_return_refund)
  // đơn có trả hàng: lấy lại chi tiết (bản mới có điều chỉnh đặt hàng), và lấy lại mỗi 3 ngày trong 60 ngày sau quyết toán vì Shopee có thể trừ điều chỉnh muộn
  const again = (sn) => RT.has(sn) && esc[sn].f && (esc[sn].f.av !== 3 || (t - (esc[sn].f.at || 0) > 3 * 86400 && t - (esc[sn].released || 0) < 60 * 86400));
  const todo = Object.keys(esc).filter((sn) => esc[sn].released && (!esc[sn].f || again(sn) || esc[sn].f.vcode === undefined) && /* vcode: bản cũ chưa có mã voucher → lấy bổ sung */ !(esc[sn].ft && t - esc[sn].ft < 86400)).sort((a, b) => (esc[b].released || 0) - (esc[a].released || 0)).slice(0, max); // đơn mới quyết toán trước
  if (!todo.length) return 0;
  let n = 0, i = 0;
  while (i < todo.length) {
    if (s.sync.feeBatch !== false) {
      const chunk = todo.slice(i, i + 50);
      try {
        const r = await call(s, 'POST', '/api/v2/payment/get_escrow_detail_batch', {}, { order_sn_list: chunk });
        const raw = r.response;
        const L = Array.isArray(raw) ? raw : (raw?.order_income_list || raw?.escrow_detail_list || raw?.result_list || raw?.list || []);
        if (!L.length) throw Object.assign(new Error('empty'), { fallback: true });
        L.forEach((x) => { const det = x.escrow_detail || x; const sn = det.order_sn; if (sn && det.order_income && esc[sn]) { esc[sn].f = { ...feeOf(det.order_income), adj: adjOf(det), av: 3, at: t }; if (RT.has(sn)) esc[sn].fk = incKeys(det); n++; } });
        chunk.forEach((sn) => { if (!esc[sn].f) esc[sn].ft = t; });
        i += chunk.length;
        await sleep(150);
      } catch (e) {
        if (e.fallback || /not.?found|invalid|api|permission|param/i.test(e.message)) { s.sync.feeBatch = false; continue; }
        throw e;
      }
    } else {
      const sn = todo[i++];
      try { const r = await call(s, 'GET', '/api/v2/payment/get_escrow_detail', { order_sn: sn }); if (r.response?.order_income) { esc[sn].f = { ...feeOf(r.response.order_income), adj: adjOf(r.response), av: 3, at: t }; if (RT.has(sn)) esc[sn].fk = incKeys(r.response); n++; } else esc[sn].ft = t; }
      catch (e) { esc[sn].ft = t; if (/permission|auth|token/i.test(e.message)) throw e; }
      await sleep(60);
      if (i >= 1500) break;
    }
    if (i % 500 < 50) store.set(key, esc);
  }
  store.set(key, esc); bump();
  return n;
}

// ---------- lịch đồng bộ ----------
const RUN = { busy: false, lastTick: 0, current: null };
const yearStartSec = () => { const y = new Date(Date.now() + TZ * 1000).getUTCFullYear(); return Date.UTC(y, 0, 1) / 1000 - TZ; };
// mốc dữ liệu sớm nhất của shop (đầu năm lúc nối shop; lùi thêm khi đã tải năm trước) — không dùng "đầu năm hiện tại" để qua năm mới không bị hụt
const yStart = (y) => Date.UTC(y, 0, 1) / 1000 - TZ;
const dataFromSec = (s) => s.dataFrom || yStart(new Date((s.connected_at || Date.now()) + TZ * 1000).getUTCFullYear());
const vnToday = () => new Date(Date.now() + TZ * 1000).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

async function prevYear(s) {
  const to0 = dataFromSec(s); const y = new Date((to0 + 86400) * 1000 + TZ * 1000).getUTCFullYear() - 1; const from0 = yStart(y);
  const P = s.prev || (s.prev = { y, phase: 'orders', next: from0, loaded: 0 });
  try {
    if (P.phase === 'orders') {
      const a = P.next || from0; const b = Math.min(to0, a + 45 * 86400);
      log(s.shop_id, `Đang tải đơn năm ${P.y}: ${vnDate(a).slice(0, 10)} → ${vnDate(b).slice(0, 10)}…`);
      const n = await fetchOrders(s, 'create_time', a, b); P.loaded += n; P.next = b;
      if (b >= to0) { P.phase = 'money'; log(s.shop_id, `Đã tải ${P.loaded} đơn năm ${P.y}`); }
      saveShop(s); return 'more';
    }
    if (P.phase === 'money') {
      const n1 = await syncEscrow(s, from0, to0 + 20 * 86400);
      const n2 = await syncReturns(s, from0, to0);
      let n3 = 0; try { n3 = await syncWallet(s, from0, to0); } catch (e) { /* ví có thể không có dữ liệu cũ */ }
      log(s.shop_id, `Năm ${P.y}: tiền về ${n1} đơn · ${n2} yêu cầu trả hàng · ${n3} điều chỉnh ví`);
      P.phase = 'done'; P.done = true; s.prev = P; s.dataFrom = from0; s.enrich = { done: false, v: 2 }; // bổ sung chi tiết (giá ảo, vận chuyển) cho đơn năm trước
      saveShop(s); return 'more';
    }
  } catch (e) {
    // Shopee không cho lấy dữ liệu quá cũ: dừng lại, giữ phần đã tải
    log(s.shop_id, `Dừng tải năm ${P.y}: ${e.message}`, 'warn');
    P.err = e.message; P.fails = (P.fails || 0) + 1;
    if (P.fails >= 3 || /time|range|too old|error_param/i.test(e.message)) { if (P.phase === 'orders') P.phase = 'money'; else { P.phase = 'done'; P.done = true; if (P.loaded) s.dataFrom = from0; } }
    saveShop(s); return 'ok';
  }
  return 'ok';
}
async function syncShop(s, { force = false } = {}) {
  s.sync = s.sync || {};
  const t = now();
  RUN.current = s.shop_id;
  try {
    if (!s.backfill?.done) {
      // kéo đơn từ đầu năm, mỗi lần tối đa 45 ngày để không quá lâu
      const from = s.backfill?.next || yearStartSec();
      const to = Math.min(t, from + 45 * 86400);
      log(s.shop_id, `Đang tải đơn cũ ${vnDate(from).slice(0, 10)} → ${vnDate(to).slice(0, 10)}…`);
      const n = await fetchOrders(s, 'create_time', from, to);
      s.backfill = { done: to >= t, next: to, loaded: (s.backfill?.loaded || 0) + n };
      if (s.backfill.done) { s.sync.orders = t; log(s.shop_id, `Đã tải xong đơn từ đầu năm (${s.backfill.loaded} đơn)`); }
      saveShop(s);
      if (!s.backfill.done) return 'backfill';
    } else if (force || t - (s.sync.orders || 0) > 600) {
      const n = await fetchOrders(s, 'update_time', Math.max(dataFromSec(s), (s.sync.orders || t - 86400) - 1200), t);
      s.sync.orders = t; saveShop(s);
      if (n) log(s.shop_id, `Cập nhật ${n} đơn mới/thay đổi`);
    }
    if (s.enrich && s.enrich.v !== 2) s.enrich = { done: false, v: 2 }; // lấy lại chi tiết đơn để có giá ảo
    if (!s.enrich?.done) {
      try { const r = await enrichOrders(s); s.enrich = { done: r.done, v: 2 }; if (r.n) log(s.shop_id, r.done ? `Đã bổ sung vận chuyển / thanh toán cho ${r.n} đơn` : `Đang bổ sung vận chuyển / thanh toán (còn ${r.left} đơn)…`); saveShop(s); } catch (e) { log(s.shop_id, 'Bổ sung chi tiết đơn lỗi: ' + e.message, 'warn'); s.enrich = { done: true }; }
      if (!s.enrich.done) return 'backfill';
    }
    // tải thêm dữ liệu NĂM TRƯỚC (đơn, tiền về, trả hàng, ví) để xem / so sánh lãi lỗ các năm
    if (!s.prev?.done) { const r = await prevYear(s); if (r === 'more') return 'backfill'; }
    if (force || t - (s.sync.stock || 0) > 3600) {
      try { const n = await syncStock(s); s.sync.stock = t; log(s.shop_id, `Đồng bộ tồn kho ${n} mã`); } catch (e) { log(s.shop_id, 'Tồn kho lỗi: ' + e.message, 'warn'); s.sync.stock = t; }
    }
    if (force || t - (s.sync.ads || 0) > 3600 || !s.sync.adsBackfill2) {
      const today = vnToday();
      if (!s.sync.adsBackfill2) {
        // Shopee chỉ cho lấy quảng cáo trong 6 tháng gần nhất
        const from = [today.slice(0, 4) + '-01-01', addDays(today, -178)].sort().pop();
        await syncAdsDaily(s, from, addDays(today, -1));
        // theo giờ: lùi tối đa 60 ngày, dừng khi Shopee không cho nữa
        const back = []; for (let k = 3; k <= 60; k++) back.push(addDays(today, -k));
        const n = await syncAds(s, back, { quietStop: true });
        log(s.shop_id, `Đã tải quảng cáo theo giờ ${n} ngày gần nhất`);
        s.sync.adsBackfill2 = t;
      }
      await syncAds(s, [addDays(today, -2), addDays(today, -1), today]); s.sync.ads = t;
      try { await syncAdsBalance(s); } catch (e) { /* app có thể chưa có quyền */ }
    }
    if (force || t - (s.sync.escrow || 0) > 3600) {
      try { const n = await syncEscrow(s, s.sync.escrow ? s.sync.escrow - 3 * 86400 : dataFromSec(s), t); s.sync.escrow = t; if (n) log(s.shop_id, `Đồng bộ tiền về ${n} đơn`); } catch (e) { log(s.shop_id, 'Tiền về lỗi: ' + e.message, 'warn'); s.sync.escrow = t; }
    }
    if (force || t - (s.sync.returns || 0) > 3600 || s.sync.returnsV !== 2) {
      try { const full = !s.sync.returns || s.sync.returnsV !== 2; const n = await syncReturns(s, full ? dataFromSec(s) : s.sync.returns - 30 * 86400, t); s.sync.returnsV = 2; /* v2: lưu thêm khiếu nại, bồi thường */ if (!s.sync.returns) log(s.shop_id, `Đã tải ${n} yêu cầu trả hàng/hoàn tiền`); s.sync.returns = t; } catch (e) { log(s.shop_id, 'Trả hàng/hoàn tiền: ' + e.message, 'warn'); s.sync.returns = t; }
    }
    if (force || t - (s.sync.wallet || 0) > 3600) {
      try { const full = !s.sync.wallet; const n = await syncWallet(s, full ? dataFromSec(s) : s.sync.wallet - 20 * 86400, t); s.sync.wallet = t; if (n) log(s.shop_id, `Ví người bán: ${n} khoản điều chỉnh theo đơn`); } catch (e) { s.sync.wallet = t; log(s.shop_id, 'Ví người bán lỗi: ' + e.message, 'warn'); }
    }
    if (force || t - (s.sync.fees || 0) > 600) {
      try { const n = await syncFeeDetails(s); s.sync.fees = t; if (n) log(s.shop_id, `Phí sàn thật: cập nhật ${n} đơn`); } catch (e) { log(s.shop_id, 'Phí sàn từng đơn lỗi: ' + e.message, 'warn'); s.sync.fees = t; }
    }
    if (force || t - (s.sync.comments || 0) > 1800) {
      try { const n = await syncComments(s, { pages: s.sync.comments ? 2 : 6 }); s.sync.comments = t; if (!s.sync.commentsLogged) { log(s.shop_id, `Đã tải ${n} đánh giá`); s.sync.commentsLogged = 1; } } catch (e) { s.sync.comments = t; log(s.shop_id, 'Chưa lấy được đánh giá: ' + e.message, 'warn'); }
    }
    s.error = null; s.last_sync = Date.now(); saveShop(s);
    return 'ok';
  } catch (e) {
    s.error = e.message; saveShop(s);
    log(s.shop_id, 'Lỗi đồng bộ: ' + e.message, 'error');
    if (/refresh|invalid_refresh|error_auth/i.test(e.code || e.message)) s.needReauth = true;
    return 'error';
  } finally { RUN.current = null; }
}

async function tick({ force = false, shopId = null } = {}) {
  if (!configured() || RUN.busy) return;
  RUN.busy = true; RUN.lastTick = Date.now();
  try {
    for (const s of Object.values(shops())) {
      if (shopId && s.shop_id !== shopId) continue;
      let r = await syncShop(s, { force });
      for (let k = 0; r === 'backfill' && k < 20; k++) r = await syncShop(s, { force });
    }
  } finally { RUN.busy = false; }
}
// Kiểm tra nhanh đơn mới (chỉ chạy khi có người đang mở app): 1 lần gọi get_order_list, chỉ lấy chi tiết đơn chưa có
const QUICK = { at: 0 };
function quickOrders() {
  if (!configured() || RUN.busy || Date.now() - QUICK.at < 90e3) return;
  QUICK.at = Date.now(); RUN.busy = true;
  (async () => {
    for (const s of Object.values(shops())) {
      if (!s.backfill?.done || s.needReauth) continue;
      try {
        const t = now(); const from = t - 3 * 3600;
        const r = await call(s, 'GET', '/api/v2/order/get_order_list', { time_range_field: 'create_time', time_from: from, time_to: t, page_size: 100, response_optional_fields: 'order_status' });
        const known = {};
        [vnDate(from).slice(0, 7), vnDate(t).slice(0, 7)].forEach((m) => Object.assign(known, store.get(`shopee:orders:${s.shop_id}:${m}`, {})));
        const fresh = (r.response?.order_list || []).filter((x) => !known[x.order_sn] || known[x.order_sn].raw_status !== x.order_status).map((x) => x.order_sn);
        for (let i = 0; i < fresh.length; i += 50) {
          const d = await call(s, 'GET', '/api/v2/order/get_order_detail', { order_sn_list: fresh.slice(i, i + 50), response_optional_fields: DETAIL_FIELDS });
          upsertOrders(s.shop_id, (d.response?.order_list || []).map((o) => normOrder(o, s.shop_id)));
        }
      } catch (e) { /* lần sau thử lại */ }
    }
  })().finally(() => { RUN.busy = false; });
}
// Hội thoại chưa đọc (lưu tạm 25 giây để nhiều người mở app không gọi Shopee liên tục)
const PULSE = { at: 0, data: null, p: null };
async function unreadChats() {
  if (Date.now() - PULSE.at < 25e3 && PULSE.data) return PULSE.data;
  if (PULSE.p) return PULSE.p;
  PULSE.p = (async () => {
    const out = [];
    for (const id of Object.keys(shops())) {
      let r; try { r = await chatList(id, { type: 'unread' }); } catch (e) { continue; }
      if (r && r.conversations) r.conversations.filter((c) => c.unread > 0 && !c.lastFromShop).forEach((c) => out.push({ ...c, shop: id }));
    }
    PULSE.data = { allowed: CHAT.allowed !== false, list: out }; PULSE.at = Date.now();
    return PULSE.data;
  })().finally(() => { PULSE.p = null; });
  return PULSE.p;
}
// chỉ đồng bộ tồn kho (nút "Lấy tồn Shopee" ở trang Kho), chạy nền
const STOCKRUN = { busy: false, at: 0, err: '' };
function syncStockAll() {
  if (STOCKRUN.busy) return STOCKRUN;
  STOCKRUN.busy = true; STOCKRUN.err = '';
  (async () => {
    for (const s of Object.values(shops())) {
      if (s.needReauth) { STOCKRUN.err = `Shop ${s.name || s.shop_id} cần kết nối lại Shopee`; continue; }
      try { const n = await syncStock(s); const cur = shops()[s.shop_id]; if (cur) { cur.sync = cur.sync || {}; cur.sync.stock = Math.floor(Date.now() / 1000); saveShop(cur); } log(s.shop_id, `Đồng bộ tồn kho ${n} mã (bấm ở trang Kho)`); } catch (e) { STOCKRUN.err = e.message; log(s.shop_id, 'Tồn kho lỗi: ' + e.message, 'warn'); }
    }
  })().finally(() => { STOCKRUN.busy = false; STOCKRUN.at = Date.now(); });
  return STOCKRUN;
}
// ghi tồn kho lên Shopee (nút "Cập nhật tồn thực tế lên Shopee" ở phiếu kiểm kho). list = [{ sku, stock }]
// Chạy nền, mỗi sản phẩm 1 lần gọi update_stock (gộp các phân loại cùng sản phẩm). Thiếu mã sản phẩm/phân loại thì lấy lại tồn trước.
const PUSHRUN = { busy: false, total: 0, done: 0, ok: [], fail: [], at: 0, tag: '' };
function pushStock(list, tag, onDone) {
  if (PUSHRUN.busy) return { error: 'Đang cập nhật tồn lên Shopee, chờ xong lượt trước.' };
  const want = new Map(); (list || []).forEach((x) => { const v = Math.round(Number(x.stock)); if (x.sku && Number.isFinite(v) && v >= 0) want.set(String(x.sku), v); });
  if (!want.size) return { error: 'Không có mã nào để cập nhật.' };
  Object.assign(PUSHRUN, { busy: true, total: want.size, done: 0, ok: [], fail: [], at: 0, tag: tag || '' });
  (async () => {
    const all = Object.values(shops()).filter((s) => !s.needReauth);
    const where = () => { const W = {}; for (const s of all) { const st = store.get(`shopee:stock:${s.shop_id}`, {}); for (const sku of want.keys()) if (st[sku] && !W[sku]) W[sku] = { s, e: st[sku] }; } return W; };
    let W = where();
    if ([...want.keys()].some((k) => W[k] && W[k].e.item == null)) { for (const s of all) { try { await syncStock(s); } catch (e) { log(s.shop_id, 'Tồn kho lỗi: ' + e.message, 'warn'); } } W = where(); }
    const byItem = new Map();
    for (const [sku, v] of want) {
      const w = W[sku];
      if (!w || w.e.item == null) { PUSHRUN.fail.push({ sku, msg: 'Không có trên Shopee' }); PUSHRUN.done++; continue; }
      const k = `${w.s.shop_id}|${w.e.item}`; if (!byItem.has(k)) byItem.set(k, { s: w.s, item: w.e.item, rows: [] });
      byItem.get(k).rows.push({ sku, model: w.e.model || 0, stock: v });
    }
    for (const g of byItem.values()) {
      try {
        const r = await call(g.s, 'POST', '/api/v2/product/update_stock', {}, { item_id: Number(g.item), stock_list: g.rows.map((x) => ({ model_id: Number(x.model), seller_stock: [{ stock: x.stock }] })) });
        const okM = new Set((r.response?.success_list || []).map((x) => String(x.model_id)));
        const badM = Object.fromEntries((r.response?.failure_list || []).map((x) => [String(x.model_id), x.failed_reason || 'lỗi']));
        const st = store.get(`shopee:stock:${g.s.shop_id}`, {});
        for (const x of g.rows) {
          if (okM.has(String(x.model)) || (!badM[String(x.model)] && !r.response?.failure_list?.length && !r.response?.success_list)) { PUSHRUN.ok.push({ sku: x.sku, stock: x.stock }); if (st[x.sku]) st[x.sku].stock = x.stock; }
          else PUSHRUN.fail.push({ sku: x.sku, msg: badM[String(x.model)] || 'Shopee không xác nhận' });
        }
        store.set(`shopee:stock:${g.s.shop_id}`, st);
      } catch (e) { g.rows.forEach((x) => PUSHRUN.fail.push({ sku: x.sku, msg: e.message })); }
      PUSHRUN.done += g.rows.length; await sleep(120);
    }
    bump();
    for (const s of all) log(s.shop_id, `Cập nhật tồn lên Shopee${tag ? ' (' + tag + ')' : ''}: ${PUSHRUN.ok.length} mã thành công, ${PUSHRUN.fail.length} lỗi`);
  })().catch((e) => { PUSHRUN.fail.push({ sku: '*', msg: e.message }); }).finally(() => { PUSHRUN.busy = false; PUSHRUN.at = Date.now(); try { onDone && onDone({ ok: PUSHRUN.ok, fail: PUSHRUN.fail, at: PUSHRUN.at }); } catch (e) { /* bỏ qua */ } });
  return { ok: true, total: want.size };
}
const pushRun = () => ({ busy: PUSHRUN.busy, total: PUSHRUN.total, done: PUSHRUN.done, ok: PUSHRUN.ok.length, fail: PUSHRUN.fail.slice(0, 100), at: PUSHRUN.at, tag: PUSHRUN.tag });
const stockRun = () => ({ ...STOCKRUN, last: Math.max(0, ...Object.keys(shops()).map((id) => store.get(`shopee:stockat:${id}`, 0) || 0)) });
function kick() { if (Date.now() - RUN.lastTick > 10 * 60e3) tick().catch((e) => console.error('[shopee]', e.message)); }
function start() { setInterval(kick, 60e3); setTimeout(kick, 5000); }

// ---------- dữ liệu thật cho dashboard ----------
let SNAP = null;
function snapshot() {
  const all = Object.values(shops());
  if (!all.length) return null;
  if (SNAP && SNAP.version === VERSION) return SNAP;
  const COLORS = ['#6E61EF', '#E85E9C', '#F5B82E', '#3BB273', '#2FA4E7', '#FF8A3D'];
  const list = all.map((s, i) => ({ id: String(s.shop_id), name: `Shopee · ${s.name || s.shop_id}`, short: s.name || String(s.shop_id), color: COLORS[i % COLORS.length], weight: 1 }));
  const orders = []; const ads = {}; const adsGmv = {}; const stock = {}; const escrow = {}; const adsStat = {}; const adsBal = {}; const comments = []; const returns = {}; const wadj = {};
  for (const s of all) {
    for (const k of store.keys(`shopee:orders:${s.shop_id}:`)) orders.push(...Object.values(store.get(k, {})));
    ads[s.shop_id] = store.get(`shopee:ads:${s.shop_id}`, {});
    adsGmv[s.shop_id] = store.get(`shopee:adsgmv:${s.shop_id}`, {});
    adsStat[s.shop_id] = store.get(`shopee:adsstat:${s.shop_id}`, {});
    adsBal[s.shop_id] = store.get(`shopee:adsbal:${s.shop_id}`, null);
    comments.push(...Object.values(store.get(`shopee:comments:${s.shop_id}`, {})));
    Object.assign(stock, store.get(`shopee:stock:${s.shop_id}`, {}));
    Object.assign(escrow, store.get(`shopee:escrow:${s.shop_id}`, {}));
    Object.assign(wadj, store.get(`shopee:wadj:${s.shop_id}`, {}));
    for (const x of Object.values(store.get(`shopee:returns:${s.shop_id}`, {}))) { if (!x.order) continue; const cur = returns[x.order]; if (!cur || x.upd > cur.upd) returns[x.order] = x; }
  }
  SNAP = { version: VERSION, shops: list, orders, ads, adsGmv, adsStat, adsBal, comments, stock, escrow, returns, wadj, settings: settings() };
  return SNAP;
}
const settings = () => ({ costRatio: 0.65, costs: {}, ...store.get('shopee:settings', {}) });
function saveSettings(v) {
  const cur = settings();
  if (v.costRatio != null) { const r = Number(v.costRatio); if (r >= 0 && r < 1) cur.costRatio = r; }
  if (v.resetCosts) { cur.costs = {}; cur.costsAt = null; cur.costsFile = null; cur.costHist = {}; }
  if (v.costsFile) { cur.costsFile = String(v.costsFile).slice(0, 200); cur.costsAt = new Date().toISOString(); }
  // Giá vốn theo ngày hiệu lực: costHist[sku] = [{ from: 'YYYY-MM-DD', cost, at, file }]
  //  mode 'from' (mặc định): đơn từ ngày `costFrom` dùng giá mới, đơn trước đó giữ giá cũ · mode 'all': sửa giá cho cả năm (xóa lịch sử mã đó)
  if (v.costs && typeof v.costs === 'object') {
    const H = cur.costHist || (cur.costHist = {}); const BASE = '2000-01-01';
    const from = /^\d{4}-\d{2}-\d{2}$/.test(String(v.costFrom || '')) ? v.costFrom : new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    const mode = v.costMode === 'all' ? 'all' : 'from'; const at = new Date().toISOString(); const file = cur.costsFile || '';
    let changed = 0;
    for (const [k0, c] of Object.entries(v.costs)) {
      const k = String(k0).slice(0, 80); const n = Number(c);
      if (!(n >= 0)) { delete cur.costs[k]; delete H[k]; continue; }
      let h = H[k] || (cur.costs[k] != null ? [{ from: BASE, cost: Number(cur.costs[k]), at: cur.costsAt || at, file: '' }] : []);
      if (mode === 'all' || !h.length) h = [{ from: BASE, cost: n, at, file }];
      else {
        const prev = h.filter((x) => x.from < from).pop();
        h = h.filter((x) => x.from < from);
        if (!prev || prev.cost !== n) h.push({ from, cost: n, at, file });
        if (!h.length) h = [{ from: BASE, cost: n, at, file }];
      }
      if (JSON.stringify(h) !== JSON.stringify(H[k] || [])) changed++;
      H[k] = h.slice(-30); cur.costs[k] = h[h.length - 1].cost;
    }
    cur.costLast = { at, from: mode === 'all' ? null : from, mode, changed, file };
  }
  if (v.costHistDel && v.costHistDel.sku) { // bỏ 1 mốc trong lịch sử giá vốn (hoàn tác)
    const H = cur.costHist || {}; const k = String(v.costHistDel.sku); const h = (H[k] || []).filter((x) => x.from !== v.costHistDel.from);
    if (h.length) { if (h[0].from !== '2000-01-01') h[0] = { ...h[0], from: '2000-01-01' }; H[k] = h; cur.costs[k] = h[h.length - 1].cost; } else { delete H[k]; delete cur.costs[k]; }
    cur.costHist = H;
  }
  store.set('shopee:settings', cur); bump();
  return cur;
}

function status() {
  const c = cfg();
  return {
    configured: configured(), env: c.env, host: c.host, keyInfo: c.key ? { length: c.key.length, masked: /^\*+$/.test(c.key), hadSpaces: (process.env.SHOPEE_PARTNER_KEY || '') !== c.key } : null, partnerId: c.id ? String(c.id).replace(/^(\d{2})\d+(\d{2})$/, '$1•••$2') : null, storage: store.mode(),
    busy: RUN.busy, current: RUN.current, live: !!snapshot()?.orders.length,
    shops: Object.values(shops()).map((s) => ({
      shop_id: s.shop_id, name: s.name || null, region: s.region || null, connected_at: s.connected_at, last_sync: s.last_sync || null, error: s.error || null, needReauth: !!s.needReauth,
      token_expire_at: s.expire_at || null, refresh_expire_at: s.refresh_expire_at || null, backfill: s.backfill || null, prev: s.prev || null,
      orders: store.keys(`shopee:orders:${s.shop_id}:`).reduce((a, k) => a + Object.keys(store.get(k, {})).length, 0),
      skus: Object.keys(store.get(`shopee:stock:${s.shop_id}`, {})).length,
      adsDays: Object.keys(store.get(`shopee:ads:${s.shop_id}`, {})).length,
      escrow: Object.keys(store.get(`shopee:escrow:${s.shop_id}`, {})).length,
    })),
    log: store.get('shopee:log', []).slice(-40).reverse(),
    settings: settings(),
  };
}

// gọi API Shopee cho 1 shop đã kết nối (dùng cho các module khác, ví dụ Flash Sale)
async function callShop(shopId, method, path, params = {}, body) { const s = shops()[String(shopId)]; if (!s) throw new Error('Shop chưa kết nối'); return call(s, method, path, params, body); }
module.exports = { bump, syncStockAll, stockRun, pushStock, pushRun, callShop, itemInfo, quickOrders, unreadChats, shipParams, shipOrders, shippingDocs, configured, authUrl, exchangeCode, tick, kick, start, snapshot, status, removeShop, saveSettings, cfg, replyComment, chatList, chatMessages, chatSend, CHAT, syncComments, shops };
