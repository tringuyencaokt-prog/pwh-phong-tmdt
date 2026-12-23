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
  store.keys(`shopee:orders:${id}:`).concat([`shopee:stock:${id}`, `shopee:ads:${id}`, `shopee:adsgmv:${id}`, `shopee:escrow:${id}`]).forEach((k) => store.del(k));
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
  Object.assign(s, { access_token: j.access_token, refresh_token: j.refresh_token, expire_at: Date.now() + (j.expire_in || 14400) * 1000, refresh_expire_at: Date.now() + 30 * 864e5, error: null, env: cfg().env });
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
  return { id: o.order_sn, shop: String(shopId), ts, date: vnDate(o.create_time).slice(0, 10), hour: new Date(ts).getUTCHours(), items, revenue, status: STATUS_MAP[o.order_status] || 'cho_xac_nhan', raw_status: o.order_status, buyer: o.buyer_username || (o.buyer_user_id ? `kh_${o.buyer_user_id}` : '—') };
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
        const d = await call(s, 'GET', '/api/v2/order/get_order_detail', { order_sn_list: sns.slice(i, i + 50), response_optional_fields: 'buyer_user_id,buyer_username,item_list,total_amount,pay_time,order_status' });
        const list = (d.response?.order_list || []).map((o) => normOrder(o, s.shop_id));
        upsertOrders(s.shop_id, list); total += list.length;
        await sleep(120);
      }
      cursor = resp.more ? resp.next_cursor : '';
    } while (cursor);
  }
  return total;
}

async function syncStock(s) {
  const items = []; let offset = 0;
  for (let guard = 0; guard < 200; guard++) {
    const r = await call(s, 'GET', '/api/v2/product/get_item_list', { offset, page_size: 100, item_status: 'NORMAL' });
    (r.response?.item || []).forEach((x) => items.push(x.item_id));
    if (!r.response?.has_next_page) break; offset = r.response.next_offset;
  }
  const stock = {};
  const stockOf = (x) => Number(x?.stock_info_v2?.summary_info?.total_available_stock ?? x?.stock_info?.[0]?.current_stock ?? x?.stock_info?.[0]?.normal_stock ?? 0);
  const priceOf = (x) => Number(x?.price_info?.[0]?.current_price ?? x?.price_info?.[0]?.original_price ?? 0);
  for (let i = 0; i < items.length; i += 50) {
    const r = await call(s, 'GET', '/api/v2/product/get_item_base_info', { item_id_list: items.slice(i, i + 50) });
    for (const it of r.response?.item_list || []) {
      if (it.has_model) {
        try {
          const m = await call(s, 'GET', '/api/v2/product/get_model_list', { item_id: it.item_id });
          for (const md of m.response?.model || []) {
            const sku = String(md.model_sku || `${it.item_id}-${md.model_id}`).trim();
            const tier = (md.tier_index || []).map((t, k) => m.response?.tier_variation?.[k]?.option_list?.[t]?.option).filter(Boolean).join(' / ');
            stock[sku] = { name: [it.item_name, tier].filter(Boolean).join(' – '), price: priceOf(md), stock: stockOf(md) };
          }
        } catch (e) { log(s.shop_id, `Không lấy được phân loại của sản phẩm ${it.item_id}: ${e.message}`, 'warn'); }
        await sleep(80);
      } else {
        const sku = String(it.item_sku || `${it.item_id}-0`).trim();
        stock[sku] = { name: it.item_name, price: priceOf(it), stock: stockOf(it) };
      }
    }
  }
  store.set(`shopee:stock:${s.shop_id}`, stock); bump();
  return Object.keys(stock).length;
}

const ddmmyyyy = (d) => d.split('-').reverse().join('-');
async function syncAds(s, dates) {
  const ads = store.get(`shopee:ads:${s.shop_id}`, {});
  const gmv = store.get(`shopee:adsgmv:${s.shop_id}`, {});
  let ok = 0;
  for (const d of dates) {
    try {
      const r = await call(s, 'GET', '/api/v2/ads/get_all_cpc_ads_hourly_performance', { performance_date: ddmmyyyy(d) });
      const list = Array.isArray(r.response) ? r.response : r.response?.hourly_performance_list || r.response?.list || [];
      const arr = new Array(24).fill(0), g = new Array(24).fill(0);
      list.forEach((h) => { const hr = Number(h.hour); if (hr >= 0 && hr < 24) { arr[hr] += Number(h.expense || 0); g[hr] += Number(h.broad_gmv ?? h.direct_gmv ?? 0); } });
      ads[d] = arr; gmv[d] = g; ok++;
    } catch (e) { if (ok === 0) { log(s.shop_id, `Chưa lấy được dữ liệu quảng cáo (${e.message}). Có thể App chưa được cấp quyền Ads API.`, 'warn'); break; } }
    await sleep(100);
  }
  store.set(`shopee:ads:${s.shop_id}`, ads); store.set(`shopee:adsgmv:${s.shop_id}`, gmv); bump();
  return ok;
}
async function syncAdsDaily(s, fromDate, toDate) {
  const ads = store.get(`shopee:ads:${s.shop_id}`, {});
  const gmv = store.get(`shopee:adsgmv:${s.shop_id}`, {});
  let d0 = new Date(fromDate + 'T00:00:00Z');
  const end = new Date(toDate + 'T00:00:00Z');
  while (d0 <= end) {
    // Shopee chỉ cho tối đa "1 tháng" mỗi lần (31 ngày bị từ chối) → lấy từng đợt 28 ngày
    const d1 = new Date(Math.min(end, d0.getTime() + 27 * 86400000));
    try {
      const r = await call(s, 'GET', '/api/v2/ads/get_all_cpc_ads_daily_performance', { start_date: ddmmyyyy(d0.toISOString().slice(0, 10)), end_date: ddmmyyyy(d1.toISOString().slice(0, 10)) });
      const list = Array.isArray(r.response) ? r.response : r.response?.daily_performance_list || r.response?.list || [];
      list.forEach((x) => { const d = String(x.date || '').split('-').reverse().join('-'); if (/^\d{4}-\d{2}-\d{2}$/.test(d) && !ads[d]) { const arr = new Array(24).fill(0); arr[12] = Number(x.expense || 0); ads[d] = arr; const g = new Array(24).fill(0); g[12] = Number(x.broad_gmv ?? x.direct_gmv ?? 0); gmv[d] = g; } });
    } catch (e) { log(s.shop_id, `Chưa lấy được quảng cáo theo ngày (${e.message})`, 'warn'); break; }
    d0 = new Date(d1.getTime() + 86400000);
    await sleep(150);
  }
  store.set(`shopee:ads:${s.shop_id}`, ads); store.set(`shopee:adsgmv:${s.shop_id}`, gmv); bump();
}

async function syncEscrow(s, fromSec, toSec) {
  const esc = store.get(`shopee:escrow:${s.shop_id}`, {});
  let n = 0;
  for (let a = fromSec; a < toSec; a += 14 * 86400) {
    const b = Math.min(toSec, a + 14 * 86400 - 1);
    for (let page = 1; page < 200; page++) {
      const r = await call(s, 'GET', '/api/v2/payment/get_escrow_list', { release_time_from: a, release_time_to: b, page_size: 100, page_no: page });
      const list = r.response?.escrow_list || [];
      list.forEach((x) => { esc[x.order_sn] = { payout: Number(x.payout_amount || 0), released: x.escrow_release_time || null }; n++; });
      if (!r.response?.more) break;
      await sleep(100);
    }
  }
  store.set(`shopee:escrow:${s.shop_id}`, esc); bump();
  return n;
}

// ---------- lịch đồng bộ ----------
const RUN = { busy: false, lastTick: 0, current: null };
const yearStartSec = () => { const y = new Date(Date.now() + TZ * 1000).getUTCFullYear(); return Date.UTC(y, 0, 1) / 1000 - TZ; };
const vnToday = () => new Date(Date.now() + TZ * 1000).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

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
      const n = await fetchOrders(s, 'update_time', Math.max(yearStartSec(), (s.sync.orders || t - 86400) - 1200), t);
      s.sync.orders = t; saveShop(s);
      if (n) log(s.shop_id, `Cập nhật ${n} đơn mới/thay đổi`);
    }
    if (force || t - (s.sync.stock || 0) > 3600) {
      try { const n = await syncStock(s); s.sync.stock = t; log(s.shop_id, `Đồng bộ tồn kho ${n} mã`); } catch (e) { log(s.shop_id, 'Tồn kho lỗi: ' + e.message, 'warn'); s.sync.stock = t; }
    }
    if (force || t - (s.sync.ads || 0) > 3600) {
      const today = vnToday();
      if (!s.sync.adsBackfill) { await syncAdsDaily(s, today.slice(0, 4) + '-01-01', addDays(today, -3)); s.sync.adsBackfill = t; }
      await syncAds(s, [addDays(today, -2), addDays(today, -1), today]); s.sync.ads = t;
    }
    if (force || t - (s.sync.escrow || 0) > 3600) {
      try { const n = await syncEscrow(s, s.sync.escrow ? s.sync.escrow - 3 * 86400 : yearStartSec(), t); s.sync.escrow = t; if (n) log(s.shop_id, `Đồng bộ tiền về ${n} đơn`); } catch (e) { log(s.shop_id, 'Tiền về lỗi: ' + e.message, 'warn'); s.sync.escrow = t; }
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
  const orders = []; const ads = {}; const adsGmv = {}; const stock = {}; const escrow = {};
  for (const s of all) {
    for (const k of store.keys(`shopee:orders:${s.shop_id}:`)) orders.push(...Object.values(store.get(k, {})));
    ads[s.shop_id] = store.get(`shopee:ads:${s.shop_id}`, {});
    adsGmv[s.shop_id] = store.get(`shopee:adsgmv:${s.shop_id}`, {});
    Object.assign(stock, store.get(`shopee:stock:${s.shop_id}`, {}));
    Object.assign(escrow, store.get(`shopee:escrow:${s.shop_id}`, {}));
  }
  SNAP = { version: VERSION, shops: list, orders, ads, adsGmv, stock, escrow, settings: settings() };
  return SNAP;
}
const settings = () => ({ costRatio: 0.65, costs: {}, ...store.get('shopee:settings', {}) });
function saveSettings(v) {
  const cur = settings();
  if (v.costRatio != null) { const r = Number(v.costRatio); if (r >= 0 && r < 1) cur.costRatio = r; }
  if (v.costs && typeof v.costs === 'object') for (const [k, c] of Object.entries(v.costs)) { const n = Number(c); if (n >= 0) cur.costs[String(k).slice(0, 80)] = n; else delete cur.costs[k]; }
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
      token_expire_at: s.expire_at || null, refresh_expire_at: s.refresh_expire_at || null, backfill: s.backfill || null,
      orders: store.keys(`shopee:orders:${s.shop_id}:`).reduce((a, k) => a + Object.keys(store.get(k, {})).length, 0),
      skus: Object.keys(store.get(`shopee:stock:${s.shop_id}`, {})).length,
      adsDays: Object.keys(store.get(`shopee:ads:${s.shop_id}`, {})).length,
      escrow: Object.keys(store.get(`shopee:escrow:${s.shop_id}`, {})).length,
    })),
    log: store.get('shopee:log', []).slice(-40).reverse(),
    settings: settings(),
  };
}

module.exports = { configured, authUrl, exchangeCode, tick, kick, start, snapshot, status, removeShop, saveSettings, cfg };
