'use strict';
// Shopee Open Platform GIẢ LẬP để thử app khi chưa có Partner ID thật.
// Chạy:  node tools/mock-shopee.js   (cổng 4500, partner_id 1001, key "testkey")
// App:   SHOPEE_HOST=http://localhost:4500 SHOPEE_PARTNER_ID=1001 SHOPEE_PARTNER_KEY=testkey node server.js
const http = require('http');
const crypto = require('crypto');
const PID = 1001, KEY = 'testkey', SHOP = 123456;
const SHIPPED = new Set();
const EXTRA = [];
// Flash Sale giả lập: khung giờ trong ngày (giờ VN) + vài Flash Sale đã chạy / đã đăng ký
const FS_BANDS = [[0, 9], [9, 12], [12, 15], [15, 17], [17, 19], [19, 21], [21, 24]];
const FSALES = (() => { const L = []; const n = Math.floor(Date.now() / 1000); const d0 = Math.floor((n + 7 * 3600) / 86400);
  for (let k = -24; k <= 1; k++) { if (k !== 1 && (k + 30) % 3 !== 0) continue; [3, 5, 6].forEach((b, j) => { if (k < 0 && j > (Math.abs(k) % 3)) return; if (k === 1 && b !== 6) return; const d = (d0 + k) * 86400 - 7 * 3600; const [h1, h2] = FS_BANDS[b]; L.push({ id: 6000 + L.length, slot: (d0 + k) * 10 + b, status: 1, start: d + h1 * 3600, end: d + h2 * 3600, items: [{ item_id: 9003, status: 1, purchase_limit: 2, price: 33000, stock: 20, name: 'Súp thưởng Ciao Churu', orig: 39000 }], rem: 10 + (Math.abs(k * 7 + b) % 40), clk: 80 + (Math.abs(k * 13 + b * 5) % 200) }); }); }
  return L; })(); const EXTRA_CASE = [];
const EXTRA_CHAT = []; const MOCK_START = Date.now();
const TOK = { access: 'AT-' + Date.now(), refresh: 'RT-' + Date.now() };
const sign = (b) => crypto.createHmac('sha256', KEY).update(b).digest('hex');
const ITEMS = [
  { item_id: 9001, item_name: 'Hạt Royal Canin Indoor cho mèo 2kg', has_model: false, item_sku: 'RC-IN-2', price: 455000, stock: 37 },
  { item_id: 9002, item_name: 'Cát đậu nành Cature', has_model: true, models: [{ model_id: 1, model_sku: 'CT-6L-TRA', name: 'Trà xanh 6L', price: 115000, stock: 120 }, { model_id: 2, model_sku: 'CT-6L-SUA', name: 'Sữa 6L', price: 115000, stock: 4 }] },
  { item_id: 9003, item_name: 'Súp thưởng Ciao Churu', has_model: false, item_sku: 'CIAO-4', price: 39000, stock: 260 },
];
const STATUSES = ['COMPLETED', 'COMPLETED', 'COMPLETED', 'SHIPPED', 'CANCELLED', 'READY_TO_SHIP'];
const TZ = 7 * 3600;
function orders() {
  const out = []; const nowS = Math.floor(Date.now() / 1000);
  const y = new Date(Date.now() + TZ * 1000).getUTCFullYear();
  for (let t = Date.UTC(y, 0, 1) / 1000 - TZ; t < nowS; t += 86400) {
    for (let k = 0; k < 4; k++) {
      const ct = t + 9 * 3600 + k * 3 * 3600 + 600;
      if (ct > nowS) continue;
      const day = Math.floor((t - (Date.UTC(y, 0, 1) / 1000 - TZ)) / 86400);
      const age = (nowS - ct) / 86400;
      let st = age < 1 ? 'READY_TO_SHIP' : age < 3 ? 'SHIPPED' : STATUSES[(day + k) % STATUSES.length];
      if (st === 'READY_TO_SHIP' && age > 3) st = 'COMPLETED';
      const it = ITEMS[(day + k) % 3];
      const md = it.has_model ? it.models[(day + k) % 2] : null;
      out.push({ order_sn: `MOCK${String(day).padStart(3, '0')}${k}`, order_status: st, create_time: ct, update_time: ct + 3600, buyer_username: `buyer${(day * 7 + k) % 90}`, total_amount: (md || it).price, shipping_carrier: ['SPX Express', 'Giao Hàng Nhanh', 'J&T Express'][(day + k) % 3], payment_method: (day + k) % 3 === 0 ? 'Cash on Delivery' : 'ShopeePay', cod: (day + k) % 3 === 0,
        item_list: [{ item_id: it.item_id, item_name: it.item_name, item_sku: it.item_sku || '', model_id: md ? md.model_id : 0, model_name: md ? md.name : '', model_sku: md ? md.model_sku : '', model_quantity_purchased: 1 + ((day + k) % 2), model_original_price: (md || it).price, model_discounted_price: Math.round((md || it).price * 0.95) }] });
    }
  }
  return out.concat(EXTRA);
}
const send = (res, code, obj, headers = {}) => { res.writeHead(code, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(obj)); };
const CHANNELS = [ // kênh vận chuyển giả lập
  { logistics_channel_id: 50021, logistics_channel_name: 'Hỏa Tốc', enabled: true, cod_enabled: true, preferred: true },
  { logistics_channel_id: 50022, logistics_channel_name: 'Hỏa Tốc - 4 Giờ', enabled: false, cod_enabled: true },
  { logistics_channel_id: 50018, logistics_channel_name: 'SPX Express', enabled: true, cod_enabled: true },
  { logistics_channel_id: 50011, logistics_channel_name: 'Giao Hàng Nhanh', enabled: true, cod_enabled: true },
];
const err = (res, e, m) => send(res, 200, { error: e, message: m, request_id: 'mock' });
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); const q = Object.fromEntries(u.searchParams); const p = u.pathname;
  let body = ''; for await (const c of req) body += c; body = body ? JSON.parse(body) : {};
  if (p === '/mock/push') {
    const nowS = Math.floor(Date.now() / 1000);
    if (q.kind === 'case') { // giả lập các trường hợp Trợ lý AI Shopee: replied | cant | handover | offwork | direct | greet
      const n = EXTRA_CASE.length; const c = String(q.c || 'direct'); const buyer = 980 + n;
      const LT = { replied: ['rich_text', buyer, 2688, null], cant: ['faq_unsupported', buyer, 2688, null], handover: ['text', buyer, 4, { text: 'Shop tư vấn giúp em với' }], offwork: ['text', 88001, 16512, { text: 'Shop đang ngoài giờ làm việc, sẽ trả lời bạn sớm ạ' }], direct: ['sticker', buyer, 4, null], greet: ['text', buyer, 129, { text: 'Chào mừng bạn đến với shop' }], notif: ['notification', 88001, 0, null], voucher: ['voucher', 88001, 0, null] }[c] || ['text', buyer, 4, { text: 'Shop ơi' }];
      EXTRA_CASE.unshift({ c, conv: { conversation_id: 9800 + n, to_id: buyer, to_name: 'khach_' + c, to_avatar: '', unread_count: 1, last_message_timestamp: Date.now() * 1e6, latest_message_type: LT[0], latest_message_content: LT[3], latest_message_from_id: LT[1], last_message_option: LT[2] } });
    }
    if (q.kind === 'chat') EXTRA_CHAT.unshift({ conversation_id: 9900 + EXTRA_CHAT.length, to_id: 990 + EXTRA_CHAT.length, to_name: 'khach_moi_' + EXTRA_CHAT.length, to_avatar: '', unread_count: 1, last_message_timestamp: Date.now() * 1e6, latest_message_type: 'text', latest_message_content: { text: 'Shop ơi pate này mix vị được không ạ?' }, latest_message_from_id: 990 + EXTRA_CHAT.length });
    else EXTRA.push({ order_sn: 'NEW' + nowS, order_status: 'READY_TO_SHIP', create_time: nowS - 5, update_time: nowS, buyer_username: 'khach_moi', total_amount: 146020, shipping_carrier: 'SPX Express', payment_method: 'ShopeePay', cod: false, item_list: [{ item_id: 1, item_name: 'Pate Snappy Tom', item_sku: 'PATE-01', model_id: 0, model_name: '', model_sku: '', model_quantity_purchased: 2, model_original_price: 73010, model_discounted_price: 73010 }] });
    return send(res, 200, { ok: true, orders: EXTRA.length, chats: EXTRA_CHAT.length });
  }
  if (Number(q.partner_id) !== PID) return err(res, 'error_param', 'partner_id sai');
  if (Math.abs(Date.now() / 1000 - Number(q.timestamp)) > 300) return err(res, 'error_param', 'timestamp hết hạn');
  const isPublic = p.startsWith('/api/v2/shop/auth_partner') || p.startsWith('/api/v2/auth/');
  const base = isPublic ? `${PID}${p}${q.timestamp}` : `${PID}${p}${q.timestamp}${q.access_token}${q.shop_id}`;
  if (q.sign !== sign(base)) return err(res, 'error_sign', 'Wrong sign.');
  if (p === '/api/v2/shop/auth_partner') { res.writeHead(302, { location: `${q.redirect}?code=CODE-OK&shop_id=${SHOP}` }); return res.end(); }
  if (p === '/api/v2/auth/token/get') { if (body.code !== 'CODE-OK') return err(res, 'error_auth', 'code sai'); return send(res, 200, { access_token: TOK.access, refresh_token: TOK.refresh, expire_in: 14400 }); }
  if (p === '/api/v2/auth/access_token/get') { if (body.refresh_token !== TOK.refresh) return err(res, 'error_auth', 'refresh sai'); TOK.access = 'AT-' + Date.now(); TOK.refresh = 'RT-' + Date.now(); return send(res, 200, { access_token: TOK.access, refresh_token: TOK.refresh, expire_in: 14400 }); }
  if (q.access_token !== TOK.access || Number(q.shop_id) !== SHOP) return err(res, 'invalid_acceess_token', 'Invalid access_token.');
  if (p === '/api/v2/shop/get_shop_info') return send(res, 200, { shop_name: 'PWH Test Shop', region: 'VN', status: 'NORMAL' });
  if (p === '/api/v2/order/get_order_list') {
    const f = q.time_range_field; const a = Number(q.time_from), b = Number(q.time_to);
    if (b - a > 15 * 86400) return err(res, 'error_param', 'time range > 15 days');
    const all = orders().filter((o) => o[f] >= a && o[f] <= b);
    const start = Number(q.cursor || 0), size = Number(q.page_size || 20);
    const page = all.slice(start, start + size);
    return send(res, 200, { response: { order_list: page.map((o) => ({ order_sn: o.order_sn, order_status: o.order_status })), more: start + size < all.length, next_cursor: String(start + size) } });
  }
  if (p === '/api/v2/order/get_order_detail') { const sns = q.order_sn_list.split(','); if (sns.length > 50) return err(res, 'error_param', '>50'); const m = Object.fromEntries(orders().map((o) => [o.order_sn, SHIPPED.has(o.order_sn) && o.order_status === 'READY_TO_SHIP' ? { ...o, order_status: 'PROCESSED' } : o])); return send(res, 200, { response: { order_list: sns.map((s) => m[s]).filter(Boolean) } }); }
  if (p === '/api/v2/returns/get_return_list') return send(res, 200, { response: { more: false, return: Number(q.page_no) ? [] : [{ return_sn: 'R1', order_sn: orders()[0]?.order_sn, status: 'ACCEPTED', refund_amount: 50000, create_time: Math.floor(Date.now() / 1000) - 86400, update_time: Math.floor(Date.now() / 1000), needs_logistics: true }] } });
  // ⚡ Shop Flash Sale
  if (p.startsWith('/api/v2/shop_flash_sale/')) {
    const fn = p.split('/').pop(); const nowS = Math.floor(Date.now() / 1000);
    const typeOf = (f) => (f.end < nowS ? 3 : f.start <= nowS ? 2 : 1);
    const pub = (f) => ({ flash_sale_id: f.id, timeslot_id: f.slot, status: f.status, start_time: f.start, end_time: f.end, enabled_item_count: f.items.filter((x) => x.status === 1).length, item_count: f.items.length, type: typeOf(f), remindme_count: f.rem || 0, click_count: f.clk || 0 });
    if (fn === 'get_time_slot_id') {
      const a = Number(q.start_time), b = Number(q.end_time); const out = [];
      for (let d = Math.floor((a + 7 * 3600) / 86400) * 86400 - 7 * 3600; d < b; d += 86400) FS_BANDS.forEach(([h1, h2], k) => { const st = d + h1 * 3600; if (st > nowS && st >= a && st < b) out.push({ timeslot_id: Math.floor((d + 7 * 3600) / 86400) * 10 + k, start_time: st, end_time: d + h2 * 3600 }); });
      return send(res, 200, { response: out });
    }
    if (fn === 'create_shop_flash_sale') {
      const slot = Number(body.timeslot_id); if (FSALES.some((f) => f.slot === slot && f.status !== 0)) return err(res, 'shop_flash_sale_already_exist', 'exist');
      const day = Math.floor(slot / 10) * 86400 - 7 * 3600; const [h1, h2] = FS_BANDS[slot % 10];
      const f = { id: 7000 + FSALES.length, slot, status: 1, start: day + h1 * 3600, end: day + h2 * 3600, items: [] }; FSALES.push(f);
      return send(res, 200, { response: { flash_sale_id: f.id, status: 1 } });
    }
    const f = FSALES.find((x) => x.id === Number(body.flash_sale_id || q.flash_sale_id));
    if (fn === 'add_shop_flash_sale_items') {
      if (!f) return err(res, 'error_param', 'no fs'); const failed = [];
      for (const it of body.items || []) {
        const src = ITEMS.find((i) => i.item_id === it.item_id); if (!src) { failed.push({ item_id: it.item_id, err_msg: 'item not found' }); continue; }
        if (it.models) { const ok = []; for (const m of it.models) { const sm = src.models.find((x) => x.model_id === m.model_id); if (!sm || m.input_promo_price >= sm.price || m.stock > sm.stock) failed.push({ item_id: it.item_id, model_id: m.model_id, err_msg: !sm ? 'model not found' : m.stock > sm.stock ? 'stock exceeds' : 'price must be lower than current price' }); else ok.push({ ...m, name: sm.name, orig: sm.price }); } if (ok.length) f.items.push({ item_id: it.item_id, status: 1, purchase_limit: it.purchase_limit, models: ok, name: src.item_name }); }
        else if (it.item_input_promo_price >= src.price) failed.push({ item_id: it.item_id, err_msg: 'price must be lower than current price' });
        else f.items.push({ item_id: it.item_id, status: 1, purchase_limit: it.purchase_limit, price: it.item_input_promo_price, stock: it.item_stock, name: src.item_name, orig: src.price });
      }
      return send(res, 200, { response: { failed_items: failed } });
    }
    if (fn === 'get_shop_flash_sale_list') {
      let L = FSALES.filter((x) => x.status !== 0); const t = Number(q.type || 0); if (t) L = L.filter((x) => typeOf(x) === t);
      if (q.start_time) L = L.filter((x) => x.start >= Number(q.start_time)); if (q.end_time) L = L.filter((x) => x.start <= Number(q.end_time));
      const off = Number(q.offset || 0), lim = Number(q.limit || 100);
      return send(res, 200, { response: { total_count: L.length, flash_sale_list: L.slice(off, off + lim).map(pub) } });
    }
    if (fn === 'get_shop_flash_sale_items') {
      if (!f) return err(res, 'error_param', 'no fs');
      return send(res, 200, { response: { total_count: f.items.length, item_info: f.items.map((x) => ({ item_id: x.item_id, item_name: x.name, image: `https://cf.shopee.vn/file/mock-${x.item_id}`, status: x.status, purchase_limit: x.purchase_limit, input_promotion_price: x.price, original_price: x.orig, campaign_stock: x.stock })), models: f.items.flatMap((x) => (x.models || []).map((m) => ({ item_id: x.item_id, model_id: m.model_id, model_name: m.name, status: 1, input_promotion_price: m.input_promo_price, original_price: m.orig, campaign_stock: m.stock }))) } });
    }
    if (fn === 'update_shop_flash_sale') { if (!f) return err(res, 'error_param', 'no fs'); if (typeOf(f) !== 1 && body.status === 1 && f.status === 2) {} f.status = Number(body.status); return send(res, 200, { response: { flash_sale_id: f.id, status: f.status } }); }
    if (fn === 'delete_shop_flash_sale') { if (!f) return err(res, 'error_param', 'no fs'); if (typeOf(f) !== 1) return err(res, 'shop_flash_sale_is_not_enabled_or_upcoming', 'only upcoming'); f.status = 0; return send(res, 200, { response: { flash_sale_id: f.id, status: 0 } }); }
    if (fn === 'get_item_criteria') return send(res, 200, { response: { criteria: [{ criteria_id: 1, min_discount: 5, max_discount: 90, min_promo_stock: 1, max_promo_stock: 10000, need_lowest_price: true }] } });
    return err(res, 'error_not_found', fn);
  }
  if (p === '/api/v2/product/update_stock') { // cập nhật tồn kho (giả lập)
    const it = ITEMS.find((i) => i.item_id === Number(body.item_id)); if (!it) return err(res, 'product.error_item_not_found', 'item not found');
    const ok = [], bad = [];
    for (const s of body.stock_list || []) { const v = Number(s.seller_stock?.[0]?.stock); const m = it.has_model ? it.models.find((x) => x.model_id === Number(s.model_id)) : (Number(s.model_id) === 0 ? it : null); if (!m) { bad.push({ model_id: s.model_id, failed_reason: 'model not found' }); continue; } if (!Number.isInteger(v) || v < 0) { bad.push({ model_id: s.model_id, failed_reason: 'invalid stock' }); continue; } m.stock = v; ok.push({ model_id: s.model_id, location_id: 'VNZ', stock: v }); }
    return send(res, 200, { response: { success_list: ok, failure_list: bad } });
  }
  if (p === '/api/v2/product/get_item_list') return send(res, 200, { response: { item: ITEMS.map((i) => ({ item_id: i.item_id, item_status: 'NORMAL' })), has_next_page: false, total_count: ITEMS.length } });
  if (p === '/api/v2/product/get_item_base_info') return send(res, 200, { response: { item_list: q.item_id_list.split(',').map(Number).map((id) => ITEMS.find((i) => i.item_id === id)).filter(Boolean).map((i) => ({ item_id: i.item_id, item_name: i.item_name, item_sku: i.item_sku || '', image: { image_url_list: [`https://cf.shopee.vn/file/mock-${i.item_id}`] }, has_model: i.has_model, price_info: i.has_model ? undefined : [{ current_price: i.price, original_price: Math.round(i.price * 1.15 / 1000) * 1000 }], stock_info_v2: i.has_model ? undefined : { summary_info: { total_available_stock: i.stock } } })) } });
  if (p === '/api/v2/product/get_model_list') { const it = ITEMS.find((i) => i.item_id === Number(q.item_id)); return send(res, 200, { response: { tier_variation: [{ name: 'Loại', option_list: it.models.map((m) => ({ option: m.name })) }], model: it.models.map((m, k) => ({ model_id: m.model_id, model_sku: m.model_sku, tier_index: [k], price_info: [{ current_price: m.price, original_price: Math.round(m.price * 1.15 / 1000) * 1000 }], stock_info_v2: { summary_info: { total_available_stock: m.stock } } })) } }); }
  if (p === '/api/v2/ads/get_all_cpc_ads_hourly_performance') {
    const [dd, mm, yy] = q.performance_date.split('-').map(Number); if (Date.now() - Date.UTC(yy, mm - 1, dd) > 31 * 864e5) return err(res, 'ads.performance.error_date_too_old', 'hourly chỉ 30 ngày');
    return send(res, 200, { response: Array.from({ length: 24 }, (_, h) => ({ hour: h, date: q.performance_date, expense: h >= 8 && h <= 22 ? 3000 + h * 200 + (dd % 5) * 300 : 0, broad_gmv: h >= 8 && h <= 22 ? 20000 + h * 1500 : 0, broad_order: h >= 8 && h <= 22 ? (h % 3 === 0 ? 1 : 0) : 0, clicks: 12, impression: 300 })) });
  }
  if (p === '/api/v2/ads/get_total_balance') return send(res, 200, { response: { data_timestamp: Math.floor(Date.now() / 1000), total_balance: 85000 } });
  if (p === '/api/v2/product/get_comment') {
    const all = Array.from({ length: 140 }, (_, i) => ({ comment_id: 9000 + i, comment: i % 9 === 0 ? 'Giao chậm, hộp bị móp' : i % 4 === 0 ? '' : 'Hàng tốt, Boss thích lắm', buyer_username: 'buyer' + (i % 90), order_sn: `MOCK${String(300 - i).padStart(3, '0')}0`, item_id: 1001 + (i % 3), model_id: 0, rating_star: i % 9 === 0 ? 1 : i % 7 === 0 ? 3 : 5, create_time: Math.floor(Date.now() / 1000) - i * 7200, comment_reply: i % 3 === 0 && i % 9 ? { reply: 'Cảm ơn bạn ạ', create_time: Math.floor(Date.now() / 1000) - i * 7000 } : undefined, editable: 'EDITABLE' }));
    const start = Number(q.cursor || 0), size = Number(q.page_size || 50);
    return send(res, 200, { response: { item_comment_list: all.slice(start, start + size), more: start + size < all.length, next_cursor: String(start + size) } });
  }
  if (p === '/api/v2/product/reply_comment') return send(res, 200, { response: { result_list: body.comment_list.map((c) => ({ comment_id: c.comment_id })) } });
  if (p === '/api/v2/sellerchat/get_conversation_list') {
    if (process.env.MOCK_NO_CHAT) return err(res, 'error_permission', 'No permission to call this api.');
    { const base = EXTRA_CASE.map((x) => x.conv).concat(EXTRA_CHAT).concat(Array.from({ length: 8 }, (_, i) => ({ conversation_id: 7700 + i, to_id: 500 + i, to_name: 'khach_' + i, to_avatar: '', unread_count: i % 3 === 0 ? 2 : 0, last_message_timestamp: (MOCK_START - i * 3600e3) * 1e6, latest_message_type: 'text', latest_message_content: { text: i % 2 ? 'Shop ơi còn hàng không ạ?' : 'Cảm ơn shop' }, latest_message_from_id: i % 2 ? 500 + i : 88001 }))); return send(res, 200, { response: { conversations: q.type === 'unread' ? base.filter((c) => c.unread_count > 0) : base, page_result: { more: false } } }); }
  }
  if (p === '/api/v2/sellerchat/get_message' && Number(q.conversation_id) >= 9800 && Number(q.conversation_id) < 9900) {
    const x = EXTRA_CASE.find((y) => y.conv.conversation_id === Number(q.conversation_id)); const buyer = x.conv.to_id; const t = Math.floor(Date.now() / 1000);
    const M = (id, from, type, content, extra = {}) => ({ message_id: id, from_id: from, to_id: from === buyer ? 88001 : buyer, message_type: type, content, created_timestamp: t - 600 + Number(id.slice(1)) * 10, status: from === buyer ? 'user_chat' : 'normal', message_option: 0, source: from === buyer ? 'android' : 'openapi', ...extra });
    const msgs = [M('c1', 88001, 'text', { text: 'Dạ shop chào bạn ạ' })];
    if (x.c === 'replied') msgs.push(M('c2', buyer, 'text', { text: 'Shop có giao hỏa tốc không' }));
    if (x.c === 'handover') msgs.push(M('c2', buyer, 'bundle_message', { messages: ['Cát Cature mùi nào ít bụi nhất?', 'Giao trong ngày được không?'], type: 1, shop_chat_bot_replied: false }, { status: 'normal', message_option: 2688, source: 'server' }), M('c3', buyer, 'text', { text: 'Shop tư vấn giúp em với' }));
    if (x.c === 'offwork') msgs.push(M('c2', buyer, 'text', { text: 'Còn hàng túi 10L không shop?' }), M('c3', 88001, 'text', { text: 'Shop đang ngoài giờ làm việc, sẽ trả lời bạn sớm ạ' }, { status: 'offwork_autoreply', message_option: 16512, source: 'server' }));
    if (x.c === 'direct') msgs.push(M('c2', buyer, 'sticker', { sticker_id: '1', sticker_package_id: '1', image_url: '' }));
    if (x.c === 'notif' || x.c === 'voucher') msgs.push(M('c2', buyer, 'text', { text: 'Shop ơi đơn em bao giờ giao vậy?' }), M('c3', 88001, x.c === 'notif' ? 'notification' : 'voucher', x.c === 'notif' ? { text: 'Đơn hàng đã được xác nhận' } : { voucher_id: 1 }, { source: 'server' }));
    if (x.c === 'greet') msgs.push(M('c2', buyer, 'text', { text: 'Chào mừng bạn đến với shop' }, { status: 'auto_reply', message_option: 129, source: 'server' }));
    return send(res, 200, { response: { messages: msgs, page_result: {} } });
  }
  if (p === '/api/v2/sellerchat/get_message' && Number(q.conversation_id) >= 9900) {
    const buyer = 990 + (Number(q.conversation_id) - 9900); const t = Math.floor(Date.now() / 1000);
    if ((Number(q.conversation_id) - 9900) % 2 === 0) { // khách chỉ gửi thẻ sản phẩm (đang xem 1 phân loại), không nhắn chữ
      const it = ITEMS.find((i) => i.has_model) || ITEMS[0]; const md = (it.models || [])[1] || (it.models || [])[0];
      return send(res, 200, { response: { messages: [
        { message_id: 'b1', from_id: 88001, to_id: buyer, message_type: 'text', content: { text: 'Dạ shop chào bạn ạ' }, created_timestamp: t - 7200 },
        { message_id: 'b2', from_id: buyer, to_id: 88001, message_type: 'item_list', content: { shop_id: SHOP, item_label: '', chat_product_infos: [{ item_id: it.item_id, shop_id: SHOP, name: it.item_name, model_id: md ? md.model_id : 0, model_name: md ? md.name : '', quantity: 1 }] }, created_timestamp: t - 30 },
      ], page_result: {} } });
    }
    return send(res, 200, { response: { messages: [
      { message_id: 'a1', from_id: 88001, to_id: buyer, message_type: 'text', content: { text: 'Dạ shop chào bạn ạ' }, created_timestamp: t - 7200 },
      { message_id: 'a2', from_id: buyer, to_id: 88001, message_type: 'text', content: { text: 'So sánh giúp tôi các sản phẩm này.' }, created_timestamp: t - 60 },
      { message_id: 'a3', from_id: buyer, to_id: 88001, message_type: 'item_list', content: { item_list: ITEMS.slice(0, 2).map((i) => ({ item_id: i.item_id, shop_id: SHOP })) }, created_timestamp: t - 59 },
    ], page_result: {} } });
  }
  if (p === '/api/v2/sellerchat/get_message') return send(res, 200, { response: { messages: [{ message_id: 'm1', from_id: Number(q.conversation_id) - 7700 + 500, from_shop_id: SHOP, to_id: 88001, message_type: 'text', content: { text: 'Shop ơi đơn của mình bao giờ giao?' }, created_timestamp: Math.floor(Date.now() / 1000) - 3600 }, { message_id: 'm2', from_id: 88001, from_shop_id: SHOP, to_id: 777, message_type: 'text', content: { text: 'Dạ shop gửi rồi ạ' }, created_timestamp: Math.floor(Date.now() / 1000) - 3000 }], page_result: {} } });
  if (p === '/api/v2/sellerchat/send_message') { if (!body.content?.text) return err(res, 'error_param', 'trống'); return send(res, 200, { response: { message_id: 'new' + Date.now(), to_id: body.to_id } }); }
  // ---- vận chuyển ----
  if (p === '/api/v2/logistics/get_channel_list') return send(res, 200, { response: { logistics_channel_list: CHANNELS } });
  if (p === '/api/v2/logistics/update_channel') { const c = CHANNELS.find((x) => x.logistics_channel_id === Number(body.logistics_channel_id)); if (!c) return err(res, 'logistics.channel_not_found', 'channel not found'); if (!body.enabled && c.preferred && body.preferred !== false) return err(res, 'common.unknown_error', 'Unknown error, detail: error_key:CHANNEL_ENABLE_PREFERRED.'); if (body.preferred != null) c.preferred = !!body.preferred; c.enabled = !!body.enabled; if (body.cod_enabled != null) c.cod_enabled = !!body.cod_enabled; return send(res, 200, { response: { logistics_channel_id: c.logistics_channel_id, enabled: c.enabled } }); }
  if (p === '/api/v2/logistics/get_shipping_parameter') return send(res, 200, { response: { info_needed: { pickup: ['address_id', 'pickup_time_id'], dropoff: [] }, pickup: { address_list: [{ address_id: 501, address: '126c Phạm Hùng', district: 'Nhà Bè', city: 'TP. Hồ Chí Minh', address_flag: ['default_address', 'pickup_address'], time_slot_list: [{ date: Math.floor(Date.now() / 1000) + 86400, time_text: 'Sáng mai 8:00–12:00', pickup_time_id: 'slotA', flags: ['recommended'] }, { date: Math.floor(Date.now() / 1000) + 2 * 86400, time_text: 'Ngày kia 13:00–17:00', pickup_time_id: 'slotB' }] }] }, dropoff: { branch_list: [] } } });
  if (p === '/api/v2/logistics/ship_order') { SHIPPED.add(body.order_sn); if (!body.pickup && !body.dropoff) return err(res, 'logistics.error_param', 'thiếu pickup/dropoff'); return send(res, 200, { response: {} }); }
  if (p === '/api/v2/logistics/get_tracking_number') return send(res, 200, { response: { tracking_number: SHIPPED.has(q.order_sn) ? 'SPXVN' + q.order_sn.slice(-6) : '' } });
  if (p === '/api/v2/logistics/get_shipping_document_parameter') return send(res, 200, { response: { result_list: body.order_list.map((o) => ({ order_sn: o.order_sn, suggest_shipping_document_type: 'THERMAL_AIR_WAYBILL', selectable_shipping_document_type: ['THERMAL_AIR_WAYBILL', 'NORMAL_AIR_WAYBILL'] })) } });
  if (p === '/api/v2/logistics/create_shipping_document') return send(res, 200, { response: { result_list: body.order_list.map((o) => ({ order_sn: o.order_sn })) } });
  if (p === '/api/v2/logistics/get_shipping_document_result') return send(res, 200, { response: { result_list: body.order_list.map((o) => ({ order_sn: o.order_sn, status: 'READY' })) } });
  if (p === '/api/v2/logistics/download_shipping_document') {
    const m = Object.fromEntries(orders().map((o) => [o.order_sn, o])); const sns = body.order_list.map((o) => o.order_sn);
    if ((process.env.MOCK_NO_TOGETHER && sns.length > 1) || new Set(sns.map((sn) => m[sn]?.shipping_carrier)).size > 1) return err(res, 'logistics.packages_can_not_download_together', `Packages can not download together. Detail: The first one can not download with ${sns[1]}`);
    const { PDFDocument, StandardFonts } = require('pdf-lib');
    return (async () => { const d = await PDFDocument.create(); const f = await d.embedFont(StandardFonts.Helvetica); sns.forEach((sn) => { const pg = d.addPage([298, 420]); pg.drawText('SHOPEE LABEL ' + sn, { x: 20, y: 380, size: 14, font: f }); }); res.writeHead(200, { 'content-type': 'application/pdf' }); res.end(Buffer.from(await d.save())); })();
  }
  if (p === '/api/v2/sellerchat/read_conversation') return send(res, 200, { response: {} });
  if (p === '/api/v2/ads/get_all_cpc_ads_daily_performance') {
    const [d1, m1, y1] = q.start_date.split('-').map(Number), [d2, m2, y2] = q.end_date.split('-').map(Number);
    if (Date.now() - Date.UTC(y1, m1 - 1, d1) > 182 * 864e5) return err(res, 'ads.performance.error_date_too_old', "The date can't be earlier than 6 months ago.");
    if (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1) > 30 * 864e5) return err(res, 'ads.performance.error_date_range_too_long', 'too long');
    const list = []; for (let t = Date.UTC(y1, m1 - 1, d1); t <= Date.UTC(y2, m2 - 1, d2); t += 864e5) { const d = new Date(t).toISOString().slice(0, 10).split('-').reverse().join('-'); list.push({ date: d, expense: 52000, broad_gmv: 380000, broad_order: 3, clicks: 200, impression: 5000 }); }
    return send(res, 200, { response: list });
  }
  const incomeOf = (o) => { const g = o.item_list.reduce((a, i) => a + i.model_discounted_price * i.model_quantity_purchased, 0); const vs = (o.order_sn.charCodeAt(o.order_sn.length - 1) % 3) * 5000; const com = Math.round((g - vs) * 0.06), svc = Math.round((g - vs) * 0.05), txn = Math.round((g - vs) * 0.049); return { escrow_amount: g - vs - com - svc - txn - 1500, commission_fee: com, service_fee: svc, seller_transaction_fee: txn, voucher_from_seller: vs, order_ams_commission_fee: 0, final_shipping_fee: -1500 }; };
  if (p === '/api/v2/payment/get_escrow_detail_batch') { if (process.env.MOCK_NO_BATCH) return err(res, 'error_not_found', 'api not found'); const m = Object.fromEntries(orders().map((o) => [o.order_sn, o])); return send(res, 200, { response: (body.order_sn_list || []).filter((sn) => m[sn]).map((sn) => ({ escrow_detail: { order_sn: sn, order_income: incomeOf(m[sn]) } })) }); }
  if (p === '/api/v2/payment/get_escrow_detail') { const o = orders().find((x) => x.order_sn === q.order_sn); return o ? send(res, 200, { response: { order_sn: o.order_sn, order_income: incomeOf(o) } }) : err(res, 'error_not_found', 'order not found'); }
  if (p === '/api/v2/payment/get_escrow_list') {
    const a = Number(q.release_time_from), b = Number(q.release_time_to);
    const list = orders().filter((o) => o.order_status === 'COMPLETED').map((o) => ({ order_sn: o.order_sn, payout_amount: incomeOf(o).escrow_amount - (o.order_sn.endsWith('3') ? 5000 : 0), escrow_release_time: o.create_time + 5 * 86400 })).filter((x) => x.escrow_release_time >= a && x.escrow_release_time <= b);
    const page = Number(q.page_no || 1), size = Number(q.page_size || 40);
    return send(res, 200, { response: { escrow_list: list.slice((page - 1) * size, page * size), more: page * size < list.length } });
  }
  return err(res, 'error_not_found', 'mock chưa có ' + p);
}).listen(4500, () => console.log('🧪 Shopee giả lập ở http://localhost:4500 (partner_id 1001, key testkey)'));
