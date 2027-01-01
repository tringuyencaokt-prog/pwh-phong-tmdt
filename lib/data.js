'use strict';
const STORE = require('./store');
// ============================================================
//  DỮ LIỆU MẪU cho Phòng TMĐT – Pet's Warehouse
//  Toàn bộ số liệu ở đây là GIẢ LẬP (cố định theo ngày) để
//  dựng giao diện. Khi nối Shopee Open Platform, thay hàm build()
//  bằng dữ liệu thật, giữ nguyên các hàm truy vấn bên dưới.
// ============================================================

const TZ = 7 * 3600e3; // giờ Việt Nam (UTC+7)

const SHOPS = [
  { id: 'pwh-official', name: `Shopee · ${require('../config/brand').name} Official`, short: 'PWH Official', color: '#6E61EF', weight: 1.0 },
  { id: 'pwh-mall', name: 'Shopee · PWH Mall', short: 'PWH Mall', color: '#E85E9C', weight: 0.7 },
  { id: 'pwh-cat', name: 'Shopee · PWH Cat Corner', short: 'Cat Corner', color: '#F5B82E', weight: 0.45 },
];

// sku, tên, giá bán, giá vốn, nhóm (dog/cat/all), độ phổ biến
const PRODUCTS = [
  ['PWH-RC01', 'Hạt Royal Canin Mini Adult cho chó nhỏ 2kg', 389000, 301000, 'dog', 9],
  ['PWH-RC02', 'Hạt Royal Canin Kitten cho mèo con 2kg', 465000, 362000, 'cat', 8],
  ['PWH-CH01', 'Súp thưởng Ciao Churu vị cá ngừ (4 thanh)', 39000, 24000, 'cat', 14],
  ['PWH-CT01', 'Cát đậu nành Cature hương trà xanh 6L', 115000, 76000, 'cat', 12],
  ['PWH-ME01', 'Cát bentonite Me-O hương chanh 10L', 129000, 88000, 'cat', 9],
  ['PWH-ME02', 'Hạt Me-O Adult vị cá ngừ 1.2kg', 135000, 96000, 'cat', 10],
  ['PWH-GA01', 'Hạt Ganador Puppy vị sữa và DHA 3kg', 245000, 178000, 'dog', 6],
  ['PWH-BG01', 'Sữa tắm Bio-Groom Protein Lanolin 355ml', 215000, 139000, 'all', 4],
  ['PWH-JH01', 'Bánh thưởng Jerhigh vị gà 70g', 45000, 28000, 'dog', 11],
  ['PWH-TO01', 'Cần câu mèo lông vũ có chuông', 35000, 14000, 'cat', 7],
  ['PWH-BA01', 'Bát ăn inox đế cao su chống trượt', 59000, 31000, 'all', 5],
  ['PWH-NE01', 'Nệm ổ ngủ tròn lông mềm size M', 199000, 112000, 'all', 4],
  ['PWH-WK01', 'Pate Whiskas cá biển túi 80g (lốc 12)', 168000, 121000, 'cat', 8],
  ['PWH-SH01', 'Hạt SmartHeart Gold cho chó trưởng thành 3kg', 365000, 270000, 'dog', 5],
  ['PWH-PD01', 'Xương gặm sạch răng Pedigree Dentastix (7 que)', 98000, 66000, 'dog', 7],
  ['PWH-CA01', 'Trụ cào móng cho mèo 3 tầng', 690000, 420000, 'cat', 2],
  ['PWH-TV01', 'Túi vận chuyển thú cưng có lưới thoáng', 289000, 165000, 'all', 3],
  ['PWH-KV01', 'Khay vệ sinh thành cao cho mèo', 155000, 92000, 'cat', 4],
  ['PWH-NU01', 'Hạt Nutrience Original cho chó 2.5kg', 520000, 398000, 'dog', 3],
  ['PWH-LU01', 'Lược chải lông rụng có nút nhả lông', 89000, 41000, 'all', 6],
].map(([sku, name, price, cost, cat, pop]) => ({ sku, name, price, cost: Math.round((cost * 0.9) / 1000) * 1000, cat, pop }));
const PBYSKU = Object.fromEntries(PRODUCTS.map((p) => [p.sku, p]));
const SAMPLE_SHOPS = SHOPS.map((x) => ({ ...x }));
const SAMPLE_PRODUCTS = PRODUCTS.map((x) => ({ ...x }));
let LIVE_FN = null; // hàm trả về dữ liệu thật từ Shopee (lib/shopee.js) hoặc null
function setLiveProvider(fn) { LIVE_FN = fn; CACHE = null; }
function replaceArr(arr, items) { arr.length = 0; items.forEach((x) => arr.push(x)); }
function replaceObj(obj, src) { Object.keys(obj).forEach((k) => delete obj[k]); Object.assign(obj, src); }

// Trạng thái hiển thị (tab Đơn hàng). "Mới" và "Đang đóng gói" tách từ Shopee READY_TO_SHIP theo thao tác Đóng gói trong app:
//  Chờ xác nhận / Mới = còn giữ hàng (hàng vẫn trên kệ) · Đang đóng gói trở đi = đã trừ tồn Kho tổng
const STATUS = {
  cho_xac_nhan: 'Chờ xác nhận',
  moi: 'Mới',
  dong_goi: 'Đang đóng gói',
  cho_lay_hang: 'Chờ lấy hàng',
  dang_giao: 'Đang giao',
  da_giao: 'Đã giao',
  da_huy: 'Đã hủy',
  tra_hang: 'Trả hàng/Hoàn',
};

// trọng số đơn theo giờ (0h..23h)
const HOUR_W = [2, 1, 0.6, 0.4, 0.4, 0.6, 1.2, 2, 3, 3.6, 4, 4.8, 5.2, 4.6, 3.8, 3.4, 3.4, 3.6, 4, 4.8, 5.8, 6.2, 5.2, 3.4];
const HOURS = HOUR_W.map((w, h) => ({ w, h }));

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const rngFor = (key) => mulberry32(hash(key));
function pickW(rng, items, wf) {
  const tot = items.reduce((s, x) => s + wf(x), 0);
  let r = rng() * tot;
  for (const x of items) { r -= wf(x); if (r <= 0) return x; }
  return items[items.length - 1];
}

const vnNow = () => new Date(Date.now() + TZ); // đọc bằng getUTC*
const ymd = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => ymd(new Date(Date.parse(s + 'T00:00:00Z') + n * 864e5));
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

function dayFactor(date) {
  const d = new Date(date + 'T00:00:00Z');
  const m = d.getUTCMonth() + 1, day = d.getUTCDate(), wd = d.getUTCDay();
  let f = [0.9, 0.75, 0.95, 0.95, 1, 1, 1.02, 1.05, 1.08, 1.1, 1.2, 1.25][m - 1];
  if (day === m) f *= m >= 9 ? 3.6 : 2.6; // ngày đôi 9/9, 10/10, 11/11, 12/12
  if (day === 15) f *= 1.5; // sale giữa tháng
  if (day === 25) f *= 1.4; // ngày lương
  if (wd === 0 || wd === 6) f *= 1.12;
  return f;
}

let CACHE = null;

function build() {
  const now = vnNow();
  const today = ymd(now);
  const nowMs = now.getTime();
  const year = now.getUTCFullYear();
  const orders = [];
  const ads = {}; // ads[shop][date] = [24]
  let start = `${year}-01-01`;
  for (let date = start; date <= today; date = addDays(date, 1)) {
    const age = daysBetween(date, today);
    const df = dayFactor(date);
    for (const shop of SHOPS) {
      const rng = rngFor(`${date}|${shop.id}`);
      const n = Math.max(3, Math.round(42 * shop.weight * df * (0.82 + rng() * 0.36)));
      const hourRev = new Array(24).fill(0);
      for (let i = 0; i < n; i++) {
        const hour = pickW(rng, HOURS, (x) => x.w).h;
        const minute = Math.floor(rng() * 60);
        const ts = Date.parse(date + 'T00:00:00Z') + hour * 3600e3 + minute * 60e3;
        const nItems = rng() < 0.7 ? 1 : rng() < 0.75 ? 2 : 3;
        const items = [];
        for (let k = 0; k < nItems; k++) {
          const p = pickW(rng, PRODUCTS, (x) => x.pop * (shop.id === 'pwh-cat' ? (x.cat === 'cat' ? 2.5 : x.cat === 'dog' ? 0.15 : 1) : 1));
          const qty = rng() < 0.82 ? 1 : 2;
          const price = Math.round((p.price * (1 - rng() * 0.12)) / 1000) * 1000;
          items.push({ sku: p.sku, qty, price });
        }
        const revenue = items.reduce((s, it) => s + it.qty * it.price, 0);
        let status;
        const r = rng();
        if (r < 0.075) status = 'da_huy';
        else if (age >= 4 && r < 0.1) status = 'tra_hang';
        else if (age === 0) status = rng() < 0.72 ? 'cho_lay_hang' : 'cho_xac_nhan';
        else if (age === 1) status = rng() < 0.3 ? 'cho_lay_hang' : 'dang_giao';
        else if (age <= 4) status = rng() < (age - 1) * 0.3 ? 'da_giao' : 'dang_giao';
        else status = 'da_giao';
        const id = `${date.slice(2).replace(/-/g, '')}${shop.id.slice(4, 6).toUpperCase()}${String(i).padStart(4, '0')}`;
        if (ts > nowMs) continue; // đơn hôm nay chưa tới giờ
        orders.push({ id, shop: shop.id, ts, date, hour, items, revenue, status, buyer: `kh_${hash(id) % 99999}` });
        hourRev[hour] += revenue;
      }
      ads[shop.id] = ads[shop.id] || {};
      ads[shop.id][date] = hourRev.map((v, h) => {
        if (date === today && h > now.getUTCHours()) return 0;
        return Math.round(v * (0.06 + rng() * 0.05) + 4000 * shop.weight * HOUR_W[h] * rng());
      });
    }
  }
  orders.sort((a, b) => b.ts - a.ts);
  const byDate = {};
  for (const o of orders) (byDate[o.date] = byDate[o.date] || []).push(o);
  CACHE = { key: `${today}T${now.getUTCHours()}`, today, now, year, orders, byDate, ads, builtAt: Date.now() };
  return CACHE;
}

const COSTINFO = { ratio: 0.65, file: null, at: null, n: 0, last: null };
const COSTHIST = {}; // sku → [{ from, cost }] giá vốn theo ngày hiệu lực
// giá vốn của 1 SKU cho đơn đặt ngày `date` (YYYY-MM-DD): mốc gần nhất có from ≤ date; đơn trước mốc đầu tiên dùng mốc đầu tiên
function itemCost(sku, date) {
  let h = COSTHIST[sku];
  if (!h) { const parts = String(sku).split('-'); if (parts.length >= 3) h = COSTHIST[parts.slice(0, 2).join('-')]; }
  if (!h || !h.length || !date) return PBYSKU[sku]?.cost || 0;
  let c = h[0].cost; for (const x of h) { if (x.from <= date) c = x.cost; else break; }
  return c;
}
function buildLive(live, key) {
  const now = vnNow();
  replaceArr(SHOPS, live.shops);
  const prod = {};
  for (const [sku, v] of Object.entries(live.stock || {})) prod[sku] = { sku, name: v.name || sku, price: Math.round(v.price || 0), cat: 'all', pop: 1 };
  for (const o of live.orders) for (const it of o.items) if (!prod[it.sku]) prod[it.sku] = { sku: it.sku, name: it.name || it.sku, price: it.price, cat: 'all', pop: 1 };
  const st = live.settings || { costRatio: 0.65, costs: {} };
  // SKU theo lô/hạn dùng (VD: GEMDDF04003K-GVC-SXD) lấy giá vốn của SKU gốc (GEMDDF04003K-GVC)
  let KHO = {}; try { KHO = require('./warehouse').costMap(); } catch (e) { KHO = {}; } // giá nhập từ Kho tổng (SKU lẻ / combo)
  const costOf = (sku) => { const C = st.costs || {}; if (C[sku] != null) return [Number(C[sku]), 'file']; if (KHO[sku] != null) return [Number(KHO[sku]), 'file']; const parts = String(sku).split('-'); if (parts.length >= 3) { const base = parts.slice(0, 2).join('-'); if (C[base] != null) return [Number(C[base]), 'file']; } return null; };
  Object.values(prod).forEach((p) => { const c = costOf(p.sku); p.cost = c ? c[0] : Math.round(p.price * (st.costRatio ?? 0.65)); p.costSrc = c ? 'file' : 'est'; });
  COSTINFO.ratio = st.costRatio ?? 0.65; COSTINFO.file = st.costsFile || null; COSTINFO.at = st.costsAt || null; COSTINFO.n = Object.keys(st.costs || {}).length; COSTINFO.last = st.costLast || null; COSTINFO.hist = Object.values(st.costHist || {}).filter((h) => h.length > 1).length;
  replaceObj(COSTHIST, Object.fromEntries(Object.entries(st.costHist || {}).filter(([, h]) => h.length > 1).map(([k, h]) => [k, [...h].sort((a, b) => (a.from < b.from ? -1 : 1))])));
  replaceArr(PRODUCTS, Object.values(prod)); replaceObj(PBYSKU, prod);
  const orders = [...live.orders].sort((a, b) => b.ts - a.ts);
  const byDate = {}; for (const o of orders) (byDate[o.date] = byDate[o.date] || []).push(o);
  const ads = {}; SHOPS.forEach((sh) => { ads[sh.id] = live.ads?.[sh.id] || {}; });
  CACHE = { key, today: ymd(now), now, year: now.getUTCFullYear(), orders, byDate, ads, adsGmv: live.adsGmv || {}, adsStat: live.adsStat || {}, adsBal: live.adsBal || {}, returns: live.returns || {}, wadj: live.wadj || {}, comments: live.comments || [], stock: live.stock || {}, escrow: live.escrow || {}, builtAt: Date.now(), live: true, liveVersion: live.version };
  return CACHE;
}

function db() {
  const now = vnNow();
  const key = `${ymd(now)}T${now.getUTCHours()}`;
  const live = LIVE_FN ? LIVE_FN() : null;
  if (live && live.orders && live.orders.length) {
    if (!CACHE || !CACHE.live || CACHE.liveVersion !== live.version || CACHE.key !== key) buildLive(live, key);
    return CACHE;
  }
  if (CACHE && CACHE.live) { replaceArr(SHOPS, SAMPLE_SHOPS.map((x) => ({ ...x }))); replaceArr(PRODUCTS, SAMPLE_PRODUCTS.map((x) => ({ ...x }))); replaceObj(PBYSKU, Object.fromEntries(PRODUCTS.map((p) => [p.sku, p]))); CACHE = null; }
  if (!CACHE || CACHE.key !== key || Date.now() - CACHE.builtAt > 10 * 60e3) build();
  return CACHE;
}
const isLive = () => !!db().live;

// ---------- tiện ích ----------
function ordersIn(from, to, shop) {
  const d = db();
  const out = [];
  for (let x = from; x <= to; x = addDays(x, 1)) {
    for (const o of d.byDate[x] || []) if (!shop || shop === 'all' || o.shop === shop) out.push(o);
  }
  return out;
}
function adsIn(from, to, shop, maxHour) {
  const d = db();
  let s = 0;
  for (const sh of SHOPS) {
    if (shop && shop !== 'all' && sh.id !== shop) continue;
    for (let x = from; x <= to; x = addDays(x, 1)) {
      const arr = d.ads[sh.id][x];
      if (!arr) continue;
      arr.forEach((v, h) => { if (maxHour == null || h <= maxHour) s += v; });
    }
  }
  return s;
}
function kpi(list, adsCost) {
  const revenue = list.reduce((s, o) => s + o.revenue, 0);
  const cancelledList = list.filter((o) => o.status === 'da_huy');
  const cancelRevenue = cancelledList.reduce((s, o) => s + o.revenue, 0);
  return {
    revenue, cancelRevenue, net: revenue - cancelRevenue,
    orders: list.length, cancelled: cancelledList.length,
    aov: list.length ? Math.round(revenue / list.length) : 0, ads: adsCost,
  };
}

function resolveRange(range = 'today', from, to) {
  const d = db();
  const t = d.today;
  const hour = d.now.getUTCHours();
  const m0 = t.slice(0, 8) + '01';
  const fmt = (s) => s.split('-').reverse().join('/');
  let r;
  switch (range) {
    case 'yesterday': r = { from: addDays(t, -1), to: addDays(t, -1), pfrom: addDays(t, -2), pto: addDays(t, -2) }; break;
    case '7d': r = { from: addDays(t, -6), to: t, pfrom: addDays(t, -13), pto: addDays(t, -7) }; break;
    case '30d': r = { from: addDays(t, -29), to: t, pfrom: addDays(t, -59), pto: addDays(t, -30) }; break;
    case 'thisMonth': {
      const pm = ymd(new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 2, 1)));
      r = { from: m0, to: t, pfrom: pm, pto: addDays(pm, daysBetween(m0, t)) }; break;
    }
    case 'lastMonth': {
      const pm = ymd(new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 2, 1)));
      const ppm = ymd(new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 3, 1)));
      r = { from: pm, to: addDays(m0, -1), pfrom: ppm, pto: addDays(pm, -1) }; break;
    }
    case 'custom': {
      const f = from || t, e = to && to <= t ? to : t;
      const len = daysBetween(f, e);
      r = { from: f, to: e, pfrom: addDays(f, -len - 1), pto: addDays(f, -1) }; break;
    }
    default: r = { from: t, to: t, pfrom: addDays(t, -1), pto: addDays(t, -1), sameHour: hour };
  }
  r.range = range;
  r.label = r.from === r.to ? `Ngày ${fmt(r.from)}` : `${fmt(r.from)} – ${fmt(r.to)}`;
  r.compareLabel = r.sameHour != null ? `so với ${fmt(r.pfrom)} (cùng giờ)` : `so với ${fmt(r.pfrom)} – ${fmt(r.pto)}`;
  if (r.pfrom === r.pto && r.sameHour == null) r.compareLabel = `so với ${fmt(r.pfrom)}`;
  return r;
}

// ---------- truy vấn cho dashboard ----------
function perf({ range, shop, from, to }) {
  const r = resolveRange(range, from, to);
  const cur = ordersIn(r.from, r.to, shop);
  let prev = ordersIn(r.pfrom, r.pto, shop);
  if (r.sameHour != null) prev = prev.filter((o) => o.hour <= r.sameHour);
  const k = kpi(cur, adsIn(r.from, r.to, shop));
  const pk = kpi(prev, adsIn(r.pfrom, r.pto, shop, r.sameHour));
  let series;
  if (r.from === r.to) {
    const labels = [...Array(24).keys()].map((h) => `${String(h).padStart(2, '0')}:00`);
    const hours = (list, date, maxH) => labels.map((_, h) => {
      const l = list.filter((o) => o.hour === h);
      const rev = l.reduce((s, o) => s + o.revenue, 0);
      const ad = SHOPS.filter((s) => !shop || shop === 'all' || s.id === shop).reduce((s, sh) => s + ((db().ads[sh.id][date] || [])[h] || 0), 0);
      const cr = l.filter((o) => o.status === 'da_huy').reduce((s, o) => s + o.revenue, 0);
      return maxH != null && h > maxH ? null : { revenue: rev, cancelRevenue: cr, net: rev - cr, orders: l.length, aov: l.length ? Math.round(rev / l.length) : 0, ads: ad };
    });
    const isToday = r.from === db().today;
    series = { labels, cur: hours(cur, r.from, isToday ? db().now.getUTCHours() : null), prev: hours(prev, r.pfrom, r.sameHour) };
  } else {
    const n = daysBetween(r.from, r.to) + 1;
    const labels = [...Array(n).keys()].map((i) => addDays(r.from, i).slice(5).split('-').reverse().join('/'));
    const days = (list, f) => labels.map((_, i) => {
      const dt = addDays(f, i);
      const l = list.filter((o) => o.date === dt);
      const rev = l.reduce((s, o) => s + o.revenue, 0);
      const cr = l.filter((o) => o.status === 'da_huy').reduce((s, o) => s + o.revenue, 0);
      return { revenue: rev, cancelRevenue: cr, net: rev - cr, orders: l.length, aov: l.length ? Math.round(rev / l.length) : 0, ads: adsIn(dt, dt, shop) };
    });
    series = { labels, cur: days(cur, r.from), prev: days(prev, r.pfrom) };
  }
  return { ...r, kpi: k, prevKpi: pk, series };
}

function monthly({ metric = 'revenue' }) {
  const d = db();
  const months = [...Array(12).keys()].map((i) => `T${i + 1}`);
  const datasets = SHOPS.map((s) => ({ shop: s.id, name: s.name, color: s.color, values: new Array(12).fill(0) }));
  let total = 0, count = 0;
  const yy = String(d.year);
  for (const o of d.orders) {
    if (metric === 'net' && o.status === 'da_huy') continue;
    if (!o.date.startsWith(yy)) continue; // chỉ năm hiện tại
    const m = +o.date.slice(5, 7) - 1;
    datasets.find((x) => x.shop === o.shop).values[m] += o.revenue;
    total += o.revenue; count++;
  }
  return { year: d.year, months, datasets, total, orders: count, aov: count ? Math.round(total / count) : 0, currentMonth: +d.today.slice(5, 7), updatedAt: d.now.toISOString() };
}

function dailyOfMonth({ month, metric = 'revenue' }) {
  const d = db();
  const m = String(month).padStart(2, '0');
  const first = `${d.year}-${m}-01`;
  const last = ymd(new Date(Date.UTC(d.year, +month, 0)));
  const n = daysBetween(first, last) + 1;
  const labels = [...Array(n).keys()].map((i) => String(i + 1));
  const datasets = SHOPS.map((s) => ({ shop: s.id, name: s.name, color: s.color, values: new Array(n).fill(0) }));
  for (const o of ordersIn(first, last > d.today ? d.today : last)) {
    if (metric === 'net' && o.status === 'da_huy') continue;
    datasets.find((x) => x.shop === o.shop).values[+o.date.slice(8) - 1] += o.revenue;
  }
  return { month: +month, labels, datasets };
}

function topProducts({ range, shop, from, to, limit = 10 }) {
  const r = resolveRange(range, from, to);
  const list = ordersIn(r.from, r.to, shop);
  const total = list.reduce((s, o) => s + o.revenue, 0);
  const map = {};
  for (const o of list) for (const it of o.items) {
    const key = it.sku;
    const x = (map[key] = map[key] || { sku: it.sku, name: PBYSKU[it.sku]?.name || it.name || it.sku, revenue: 0, orders: new Set(), qty: 0 });
    x.revenue += it.qty * it.price; x.orders.add(o.id); x.qty += it.qty;
  }
  const rows = Object.values(map).map((x) => {
    const visits = Math.round(x.orders.size * (18 + (hash(x.sku + r.from) % 22)));
    return { sku: x.sku, name: x.name, revenue: x.revenue, share: total ? x.revenue / total : 0, orders: x.orders.size, qty: x.qty, visits, conversion: visits ? x.orders.size / visits : 0, ads: hash(x.sku) % 3 !== 0 };
  }).sort((a, b) => b.revenue - a.revenue).slice(0, limit);
  return { label: r.label, rows };
}

const SAMPLE_CARRIERS = ['SPX Express', 'Giao Hàng Nhanh', 'J&T Express', 'Ninja Van', 'Ahamove'];
const NO_CARRIER = '(Chưa có)';
function orderView(o, d) {
  const carrier = o.carrier !== undefined ? o.carrier || '' : d.live ? '' : SAMPLE_CARRIERS[hash(o.id) % SAMPLE_CARRIERS.length];
  const cod = o.cod !== undefined ? !!o.cod : !d.live && hash(o.id + 'cod') % 3 === 0;
  const esc = d.live ? d.escrow?.[o.id] : null;
  const paid = d.live ? !!esc : o.status === 'da_giao' && daysBetween(o.date, d.today) > 3;
  return { carrier, cod, paid, payout: esc ? esc.payout : null };
}
const QTY_CMP = { eq: (a, n) => a === n, gt: (a, n) => a > n, lt: (a, n) => a < n, gte: (a, n) => a >= n, lte: (a, n) => a <= n };
// Bộ lọc đơn hàng: thời gian (ngày tạo / cập nhật), shop, vận chuyển, đối soát, thanh toán, số lượng sản phẩm, khung giờ, tìm kiếm
// Chuẩn bị hàng: READY_TO_SHIP = chưa chuẩn bị, PROCESSED = đã chuẩn bị (có mã vận đơn, chờ lấy)
function shipState(o, m, d) {
  if (o.status !== 'cho_lay_hang') return null;
  if (d.live) return o.raw_status === 'PROCESSED' ? 'processed' : o.raw_status === 'READY_TO_SHIP' ? 'ready' : null;
  return m.demoShipped ? 'processed' : 'ready';
}
// giai đoạn của đơn theo luồng kho: cho_xac_nhan → moi → dong_goi → cho_lay_hang → dang_giao → da_giao (da_huy, tra_hang)
function stageOf(o, m = {}, d = db()) {
  if (o.status !== 'cho_lay_hang') return o.status;
  if (shipState(o, m, d) === 'processed') return 'cho_lay_hang';
  if (d.live && o.raw_status && o.raw_status !== 'READY_TO_SHIP') return 'cho_lay_hang';
  return m.packAt ? 'dong_goi' : 'moi';
}
const HOLD_STAGES = new Set(['cho_xac_nhan', 'moi']); // còn giữ hàng
const OUT_STAGES = new Set(['dong_goi', 'cho_lay_hang', 'dang_giao', 'da_giao', 'tra_hang']); // đã trừ tồn
function ordersList({ status, shop, q, page = 1, size = 50, from, to, field = 'create', carrier, recon, payment, qtyMode = 'qty', qtyOp, qty, hourFrom, hourTo, sort = 'new', tag, skip, assignee, ship }) {
  const d = db();
  size = Math.max(1, Math.min(500, Number(size) || 50)); page = Math.max(1, Number(page) || 1);
  const META = STORE.get('orders:meta', {});
  const M = (o) => META[o.id] || {};
  const isD = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x || '');
  let f = isD(from) ? from : addDays(d.today, -29), e = isD(to) ? to : d.today;
  if (e < f) [f, e] = [e, f];
  if (daysBetween(f, e) > 400) f = addDays(e, -400);
  let list;
  if (field === 'update') {
    const a = Date.parse(f + 'T00:00:00Z'), b = Date.parse(e + 'T00:00:00Z') + 864e5;
    list = d.orders.filter((o) => { const u = o.updated || o.ts; return u >= a && u < b && (!shop || shop === 'all' || o.shop === shop); });
  } else list = ordersIn(f, e, shop);
  const V = new Map(); const view = (o) => { let v = V.get(o); if (!v) { v = orderView(o, d); V.set(o, v); } return v; };
  const carriers = {}; list.forEach((o) => { const c = view(o).carrier || NO_CARRIER; carriers[c] = (carriers[c] || 0) + 1; });
  const active = [];
  if (carrier) { const set = new Set(String(carrier).split('|').filter(Boolean)); if (set.size) { list = list.filter((o) => set.has(view(o).carrier || NO_CARRIER)); active.push('carrier'); } }
  if (recon === 'paid' || recon === 'unpaid') { list = list.filter((o) => (recon === 'paid') === view(o).paid); active.push('recon'); }
  if (payment === 'cod' || payment === 'online') { list = list.filter((o) => (payment === 'cod') === view(o).cod); active.push('payment'); }
  const cmp = QTY_CMP[qtyOp]; const n = Number(qty);
  if (cmp && qty !== '' && qty != null && Number.isFinite(n)) {
    const cnt = (o) => (qtyMode === 'lines' ? o.items.length : o.items.reduce((a, i) => a + i.qty, 0));
    list = list.filter((o) => cmp(cnt(o), n)); active.push('qty');
  }
  const hasH = (x) => x !== '' && x != null && Number.isFinite(+x);
  if (hasH(hourFrom) || hasH(hourTo)) {
    const a = hasH(hourFrom) ? +hourFrom : 0, b = hasH(hourTo) ? +hourTo : 23;
    list = list.filter((o) => (a <= b ? o.hour >= a && o.hour <= b : o.hour >= a || o.hour <= b)); active.push('hour');
  }
  const tags = {}, people = {};
  list.forEach((o) => { const m = M(o); (m.tags || []).forEach((t) => { tags[t] = (tags[t] || 0) + 1; }); if (m.assignee) people[m.assignee] = (people[m.assignee] || 0) + 1; });
  if (tag) { const set = new Set(String(tag).split('|').filter(Boolean)); if (set.size) { list = list.filter((o) => (M(o).tags || []).some((t) => set.has(t))); active.push('tag'); } }
  if (skip === 'hide') { list = list.filter((o) => !M(o).skip); } else if (skip === 'only') { list = list.filter((o) => M(o).skip); active.push('skip'); }
  if (assignee) { list = assignee === '__none' ? list.filter((o) => !M(o).assignee) : list.filter((o) => M(o).assignee === assignee); active.push('assignee'); }
  if (ship === 'ready' || ship === 'processed') { list = list.filter((o) => shipState(o, M(o), d) === ship); active.push('ship'); }
  if (q) { const t = String(q).toLowerCase().trim(); list = list.filter((o) => o.id.toLowerCase().includes(t) || String(M(o).tracking || '').toLowerCase().includes(t) || String(o.buyer || '').toLowerCase().includes(t) || o.items.some((i) => i.sku.toLowerCase().includes(t) || String(PBYSKU[i.sku]?.name || i.name || '').toLowerCase().includes(t))); }
  const counts = Object.fromEntries(Object.keys(STATUS).map((k) => [k, 0]));
  const SG = new Map(list.map((o) => [o, stageOf(o, M(o), d)]));
  list.forEach((o) => { const g = SG.get(o); counts[g] = (counts[g] || 0) + 1; });
  if (status && status !== 'all') { const want = new Set(String(status).split('|')); list = list.filter((o) => want.has(SG.get(o))); }
  const SORT = { new: (a, b) => b.ts - a.ts, old: (a, b) => a.ts - b.ts, value_desc: (a, b) => b.revenue - a.revenue, value_asc: (a, b) => a.revenue - b.revenue };
  list.sort(SORT[sort] || SORT.new);
  const totalValue = list.reduce((a, o) => a + o.revenue, 0);
  const rows = list.slice((page - 1) * size, page * size).map((o) => {
    const v = view(o);
    const m = M(o);
    return {
      ...o, ...v, status: SG.get(o), rawStage: o.status, statusLabel: STATUS[SG.get(o)], packAt: m.packAt || null, packBy: m.packBy || '', tags: m.tags || [], skip: !!m.skip, assignee: m.assignee || '', tracking: m.tracking || '', printed: m.printed || null, ship: shipState(o, m, d), shopName: SHOPS.find((x) => x.id === o.shop)?.short || o.shop,
      time: new Date(o.ts).toISOString().replace('T', ' ').slice(0, 16), qtyTotal: o.items.reduce((a, i) => a + i.qty, 0),
      itemsText: o.items.map((i) => `${i.qty}× ${PBYSKU[i.sku]?.name || i.name || i.sku}`).join('; '),
      itemsView: o.items.map((i) => ({ sku: i.sku, name: PBYSKU[i.sku]?.name || i.name || i.sku, qty: i.qty, price: i.price })),
    };
  });
  return { total: list.length, totalValue, page, size, counts, statusLabels: STATUS, rows, from: f, to: e, field, carriers: Object.entries(carriers).sort((a, b) => b[1] - a[1]), tags: Object.entries(tags).sort((a, b) => b[1] - a[1]), people: Object.entries(people).sort((a, b) => b[1] - a[1]), active, live: !!d.live };
}

function campaignsFor(shop) {
  if (CACHE && CACHE.live) return [{ id: `${shop.id}-all`, shop: shop.id, shopName: shop.short, name: 'Tất cả chiến dịch (Shopee Ads)', share: 1, roasTarget: 5 }];
  const names = ['Tìm kiếm – Hạt cho chó', 'Tìm kiếm – Cát vệ sinh', 'Khám phá – Pate & súp thưởng', 'GMV Max – Toàn shop'];
  return names.map((n, i) => ({ id: `${shop.id}-c${i + 1}`, shop: shop.id, shopName: shop.short, name: n, share: [0.32, 0.24, 0.18, 0.26][i], roasTarget: [5, 6, 4, 5.5][i] }));
}

function adsView({ date }) {
  const d = db();
  const dt = date || d.today;
  const list = ordersIn(dt, dt);
  const shops = SHOPS.map((s) => {
    const spend = d.ads[s.id][dt] || new Array(24).fill(0);
    const rev = new Array(24).fill(0);
    const gmv = d.live ? d.adsGmv?.[s.id]?.[dt] : null;
    if (gmv) gmv.forEach((v, h) => { rev[h] = v; });
    else list.filter((o) => o.shop === s.id && o.status !== 'da_huy').forEach((o) => { rev[o.hour] += o.revenue * 0.62; });
    return { shop: s.id, name: s.short, color: s.color, spend, revenue: rev.map(Math.round) };
  });
  const campaigns = SHOPS.flatMap((s) => {
    const sp = shops.find((x) => x.shop === s.id);
    const totSpend = sp.spend.reduce((a, b) => a + b, 0);
    const totRev = sp.revenue.reduce((a, b) => a + b, 0);
    return campaignsFor(s).map((c) => {
      const rr = rngFor(c.id + dt);
      const spend = Math.round(totSpend * c.share);
      const revenue = d.live ? Math.round(totRev * c.share) : Math.round(totRev * c.share * (0.7 + rr() * 0.6));
      const clicks = d.live ? 0 : Math.round(spend / (1200 + rr() * 900));
      return { ...c, spend, revenue, roas: spend ? revenue / spend : 0, clicks, impressions: clicks * Math.round(28 + rr() * 30), cpc: clicks ? Math.round(spend / clicks) : 0 };
    });
  });
  return { date: dt, hours: [...Array(24).keys()].map((h) => `${h}h`), shops, campaigns };
}

function median(a) { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }
// Ads theo giờ: đơn (mọi nguồn) × chi phí ads theo giờ → CPS (chi phí / đơn), đánh giá giờ rẻ / đắt, heatmap ngày × giờ
function adsHourly({ shop, days = 7, today: incToday = '0', spike = 'auto', dates: pick = '' } = {}) {
  const d = db();
  const minDate = addDays(d.today, -179);
  // chọn từng ngày (tick trên lịch) hoặc N ngày gần nhất
  let dates = [...new Set(String(pick || '').split(',').filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x) && x >= minDate && x <= d.today))].sort().slice(-120);
  if (!dates.length) {
    const n0 = Math.max(1, Math.min(120, Number(days) || 7));
    const e0 = incToday === '1' ? d.today : addDays(d.today, -1);
    for (let x = addDays(e0, -(n0 - 1)); x <= e0; x = addDays(x, 1)) dates.push(x);
  }
  const N = dates.length, start = dates[0], end = dates[N - 1];
  const sel = shop && shop !== 'all' ? SHOPS.filter((x) => x.id === shop) : SHOPS;
  const heat = {}; dates.forEach((x) => { heat[x] = new Array(24).fill(0); });
  for (const o of ordersIn(start, end, shop)) if (o.status !== 'da_huy' && heat[o.date]) heat[o.date][o.hour]++;
  const spend = {}, hourly = {}, stat = {};
  for (const x of dates) {
    const arr = new Array(24).fill(0); let ok = true; const st = { expense: 0, orders: 0, gmv: 0 };
    for (const sh of sel) {
      const a = d.ads[sh.id]?.[x]; if (a) a.forEach((v, h) => { arr[h] += v; });
      if (d.live) {
        const ss = d.adsStat?.[sh.id]?.[x];
        if (ss) { st.expense += ss.expense; st.orders += ss.orders; st.gmv += ss.gmv; if (ss.hourly === false && ss.expense > 0) ok = false; }
        else if (a) st.expense += a.reduce((p, q) => p + q, 0);
      } else if (a) {
        const e = a.reduce((p, q) => p + q, 0); const rr = rngFor('adsord|' + sh.id + x);
        st.expense += e; const ord = heat[x].reduce((p, q) => p + q, 0) * (sh.weight / SHOPS.reduce((p, q) => p + q.weight, 0));
        st.orders += Math.round(ord * (0.48 + rr() * 0.15)); st.gmv += Math.round(e * (4.2 + rr() * 2.5));
      }
    }
    spend[x] = arr; hourly[x] = ok; stat[x] = st;
  }
  const dayOrders = Object.fromEntries(dates.map((x) => [x, heat[x].reduce((a, b) => a + b, 0)]));
  // ngày đột biến (sale 12.12, 11.11…): đơn > 2 lần trung vị
  let spikes = [];
  if (spike === 'auto') { const m = median(dates.map((x) => dayOrders[x])); spikes = dates.filter((x) => m > 0 && dayOrders[x] > 2 * m && dayOrders[x] >= 20); }
  else if (/^\d{4}-\d{2}-\d{2}$/.test(spike) && dates.includes(spike)) spikes = [spike];
  const isSpike = new Set(spikes);
  const okDays = dates.filter((x) => hourly[x]);
  const H = [...Array(24).keys()].map((h) => {
    let o = 0, c = 0, o2 = 0, c2 = 0;
    for (const x of okDays) { o += heat[x][h]; c += spend[x][h]; if (!isSpike.has(x)) { o2 += heat[x][h]; c2 += spend[x][h]; } }
    return { hour: h, orders: o, spend: Math.round(c), cps: o ? Math.round(c / o) : null, ordersEx: o2, spendEx: Math.round(c2), cpsEx: o2 ? Math.round(c2 / o2) : null };
  });
  const TO = H.reduce((a, r) => a + r.orders, 0), TC = H.reduce((a, r) => a + r.spend, 0);
  const TOx = H.reduce((a, r) => a + r.ordersEx, 0), TCx = H.reduce((a, r) => a + r.spendEx, 0);
  const avg = TO ? TC / TO : 0, avgEx = spikes.length ? (TOx ? TCx / TOx : 0) : avg;
  const fewLimit = Math.max(10, Math.round(30 * N / 14));
  H.forEach((r) => {
    r.pctOrders = TO ? r.orders / TO : 0; r.pctSpend = TC ? r.spend / TC : 0;
    const base = spikes.length ? r.cpsEx : r.cps;
    const sp0 = spikes.length ? r.spendEx : r.spend;
    r.rating = base == null ? (sp0 > 0 ? 'dat' : 'none') : base <= avgEx * 0.9 ? 're' : base >= avgEx * 1.2 ? 'dat' : 'tb';
    r.few = (spikes.length ? r.ordersEx : r.orders) < fewLimit;
  });
  const daily = dates.map((x) => {
    const top = heat[x].map((v, h) => [h, v]).filter((z) => z[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const cost = Math.round(stat[x].expense || spend[x].reduce((a, b) => a + b, 0));
    return { date: x, orders: dayOrders[x], spend: cost, cps: dayOrders[x] ? Math.round(cost / dayOrders[x]) : null, top, spike: isSpike.has(x), hourly: hourly[x] };
  });
  const totalOrders = daily.reduce((a, r) => a + r.orders, 0), totalSpend = daily.reduce((a, r) => a + r.spend, 0);
  let balance = null, balanceAt = null;
  if (d.live) { for (const sh of sel) { const b = d.adsBal?.[sh.id]; if (b && Number.isFinite(b.balance)) { balance = (balance || 0) + b.balance; balanceAt = Math.max(balanceAt || 0, b.at); } } }
  else { const rr = rngFor('bal|' + d.today + (shop || '')); balance = Math.round(rr() * 3) === 0 ? 0 : Math.round((200 + rr() * 2800) * 1000); balanceAt = Date.now(); }
  return {
    from: start, to: end, days: N, dates, today: d.today, minDate, hourlyFrom: addDays(d.today, -58), picked: !!pick, shop: shop || 'all', shopName: sel.length === 1 ? sel[0].short : `${sel.length} shop`, live: !!d.live,
    summary: { orders: totalOrders, spend: totalSpend, cps: totalOrders ? Math.round(totalSpend / totalOrders) : 0, adsOrders: dates.reduce((a, x) => a + stat[x].orders, 0), adsGmv: dates.reduce((a, x) => a + stat[x].gmv, 0), balance, balanceAt, lowBalance: balance != null && balance < Math.max(100000, (totalSpend / N) * 1.5) },
    hours: H, avgCps: Math.round(avg), avgCpsEx: Math.round(avgEx), thresholds: { re: Math.round(avgEx * 0.9), dat: Math.round(avgEx * 1.2) }, fewLimit,
    spikes, heat: dates.map((x) => ({ date: x, counts: heat[x], spike: isSpike.has(x) })), daily, missingHourly: dates.filter((x) => !hourly[x]),
  };
}

// Phân loại SKU lẻ / combo theo tên phân loại (phần sau dấu " – "): x3, 70gx4, "Combo 3 gói", "12 gói", "4 Tuýp", "Gà + Cá"…
function skuKind(name) {
  const n = String(name || '');
  const i = n.lastIndexOf(' – ');
  const t = (i >= 0 ? n.slice(i + 3) : n).toLowerCase();
  const U = '(?:gói|goi|hộp|lon|túi|tuýp|tuyp|chai|bịch|cuộn|thanh|hũ|bao|lọ|vỉ|hủ)';
  let m;
  if (new RegExp(`(^|[\\s(])x\\s?1\\b|\\/\\s*1\\s*${U}`).test(t)) return { kind: 'le', pack: 1 };
  if ((m = /(?:^|[^a-z0-9.,])x\s?(\d{1,3})\b/.exec(t)) || (m = /[a-zà-ỹđ0-9)]x(\d{1,3})\b/.exec(t)) || (m = /\b(\d{1,3})\s?x\b(?!\s?\d)/.exec(t))) { const k = +m[1]; if (k >= 2) return { kind: 'combo', pack: k }; }
  if ((m = new RegExp(`(?:^|[\\s(/:-])(\\d{1,3})\\s?${U}(?![a-zà-ỹđ])`).exec(t)) && +m[1] >= 2 && +m[1] <= 48) return { kind: 'combo', pack: +m[1] };
  if ((m = /^(\d{1,2})\s+(?!(?:kg|g|gr|ml|l|tháng|ngày|cm|mm|in|size|miếng|viên|tờ)(?![a-zà-ỹđ]))[a-zà-ỹđ]/.exec(t)) && +m[1] >= 2) return { kind: 'combo', pack: +m[1] };
  if (/(^|[^a-zà-ỹđ])(combo|set|bộ|thùng|lốc)([^a-zà-ỹđ]|$)|\+/.test(t)) return { kind: 'combo', pack: 0 };
  return { kind: 'le', pack: 1 };
}

function inventory() {
  const d = db();
  const last14 = ordersIn(addDays(d.today, -13), d.today);
  const pending = ordersIn(addDays(d.today, -2), d.today).filter((o) => o.status === 'cho_lay_hang' || o.status === 'cho_xac_nhan');
  const SOLD = {}, HOLD = {};
  last14.forEach((o) => { if (o.status !== 'da_huy') o.items.forEach((i) => { SOLD[i.sku] = (SOLD[i.sku] || 0) + i.qty; }); });
  pending.forEach((o) => o.items.forEach((i) => { HOLD[i.sku] = (HOLD[i.sku] || 0) + i.qty; }));
  return withKho(PRODUCTS.map((p) => {
    const rr = rngFor('stock|' + p.sku + '|' + d.today.slice(0, 7));
    const sold = SOLD[p.sku] || 0, hold = HOLD[p.sku] || 0;
    const avg = sold / 14;
    if (d.live) {
      const real = d.stock[p.sku];
      const stock = real ? Number(real.stock) : null;
      const cover = stock == null ? null : avg ? stock / avg : 999;
      return { sku: p.sku, name: p.name, stock, shopeeStock: stock, pending: hold, incoming: 0, sold14: sold, avgDaily: +avg.toFixed(1), daysCover: cover == null ? null : Math.max(0, +cover.toFixed(1)), status: cover == null ? 'unknown' : cover < 3 ? 'het' : cover < 7 ? 'sap_het' : 'ok', price: p.price, cost: p.cost, costSrc: p.costSrc || 'est', ...skuKind(p.name) };
    }
    const stock = Math.round(avg * (rr() < 0.25 ? 1 + rr() * 5 : 8 + rr() * 35));
    const incoming = rr() < 0.3 ? Math.round(avg * 20) : 0;
    const cover = avg ? (stock - hold) / avg : 999;
    const sysStock = rr() < 0.15 ? stock + Math.round(1 + rr() * 6) : stock; // lệch tồn web/sàn
    return { sku: p.sku, name: p.name, stock, shopeeStock: sysStock, pending: hold, incoming, sold14: sold, avgDaily: +avg.toFixed(1), daysCover: Math.max(0, +cover.toFixed(1)), status: cover < 3 ? 'het' : cover < 7 ? 'sap_het' : 'ok', price: p.price, cost: p.cost, costSrc: p.costSrc || 'est', ...skuKind(p.name) };
  }).filter((x) => !d.live || x.stock != null || x.avgDaily > 0).sort((a, b) => (a.daysCover ?? 1e9) - (b.daysCover ?? 1e9)), d);
}
// gắn thành phần combo từ Kho tổng (file combo): kind = combo + các SKU lẻ bên trong kèm tồn Shopee của SKU lẻ đó
function withKho(list, d) {
  let C; try { C = STORE.get('kho:combos', {}); } catch (e) { return list; }
  if (!C || !Object.keys(C).length) return list;
  const BY = Object.fromEntries(list.map((x) => [x.sku, x]));
  const stockOf = (sku) => { if (BY[sku]) return BY[sku].stock; if (d.live && d.stock && d.stock[sku]) return Number(d.stock[sku].stock); return null; };
  const nameOf = (sku) => BY[sku]?.name || (d.live && d.stock?.[sku]?.name) || PBYSKU[sku]?.name || '';
  const findC = (sku) => C[sku] || (String(sku).split('-').length >= 3 ? C[String(sku).split('-').slice(0, 2).join('-')] : null);
  return list.map((x) => {
    const c = findC(x.sku); if (!c) return x;
    const parts = c.parts.map((p) => ({ sku: p.sku, qty: p.qty, name: nameOf(p.sku), stock: stockOf(p.sku) }));
    const known = parts.filter((p) => p.stock != null);
    const canSell = known.length === parts.length ? Math.max(0, Math.min(...parts.map((p) => Math.floor(p.stock / p.qty)))) : null;
    return { ...x, kind: 'combo', pack: parts.reduce((a, p) => a + p.qty, 0), parts, canSell };
  });
}

function market() {
  const d = db();
  const comps = require('../config/brand').competitors.slice(0, 3);
  return SAMPLE_PRODUCTS.map((p) => {
    const rr = rngFor('mkt|' + p.sku + '|' + d.today);
    const our = Math.round((p.price * (1 - rr() * 0.06)) / 1000) * 1000;
    const prices = comps.map((c) => {
      const v = Math.round((our * (0.96 + rr() * 0.2)) / 1000) * 1000;
      const promo = rr() < 0.25 ? ['Giảm 10%', 'Mua 2 tặng 1', 'Freeship 0đ', 'Flash Sale', 'Voucher 20k'][Math.floor(rr() * 5)] : '';
      return { name: c, price: v, promo, sold30: Math.round(50 + rr() * 900) };
    });
    const min = Math.min(...prices.map((x) => x.price));
    return { sku: p.sku, name: p.name, our, competitors: prices, cheapest: min, gap: (our - min) / min };
  }).sort((a, b) => b.gap - a.gap);
}

const FEES = { fixed: 0.04, service: 0.03, payment: 0.049 };
const LEDGER = require('./ledger');
// Phí sàn từng đơn: dùng số thật từ Shopee (escrow detail) nếu đã có, chưa có thì ước tính theo tỷ lệ thật trung bình của shop
const RATE_MEMO = new Map();
function feeRates(d, shopId) {
  const k = `${d.builtAt}|${shopId || "all"}`;
  if (RATE_MEMO.has(k)) return RATE_MEMO.get(k);
  let base = 0, com = 0, svc = 0, txn = 0, oth = 0, n = 0;
  if (d.live) for (const o of d.orders) {
    if (shopId && o.shop !== shopId) continue;
    if (o.status === 'da_huy' || o.status === 'tra_hang') continue;
    const f = d.escrow[o.id]?.f; if (!f) continue;
    const b = o.revenue - f.vs; if (b <= 0) continue;
    const other = b - f.esc - f.com - f.svc - f.txn; if (Math.abs(other) > b) continue;
    base += b; com += f.com; svc += f.svc; txn += f.txn; oth += other; n++;
  }
  const r = n >= 30 ? { com: com / base, svc: svc / base, txn: txn / base, other: oth / base, n, real: true } : { com: FEES.fixed, svc: FEES.service, txn: FEES.payment, other: 0, n, real: false };
  if (RATE_MEMO.size > 50) RATE_MEMO.clear();
  RATE_MEMO.set(k, r);
  return r;
}
// Số tiền hoàn cho khách của đơn đã giao rồi trả hàng / hoàn tiền.
// Ưu tiên số Shopee trừ thật trong quyết toán (seller_return_refund); chưa có thì lấy từ yêu cầu trả hàng đã chấp nhận.
// Khiếu nại thành công (yêu cầu bị đóng/hủy, Shopee vẫn trả tiền cho shop) → không tính là trả hàng.
const RT_DONE = /^(ACCEPTED|REFUND_PAID|COMPLETED|CLOSED_REFUND)$/;
// "Điều chỉnh đặt hàng" theo ví người bán (giao dịch gắn mã đơn, không phải tiền quyết toán)
const adjSum = (o, d) => (d.wadj?.[o.id] || []).reduce((a, x) => a + x.amt, 0) + (d.escrow?.[o.id]?.f?.adj?.sum || 0);
const adjL = (o, d) => (d.wadj?.[o.id] || []).concat(d.escrow?.[o.id]?.f?.adj?.list || []);
const adjNegOf = (o, d) => adjL(o, d).reduce((a, x) => a + (x.amt < 0 ? -x.amt : 0), 0); // shop bị trừ (VD ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED)
const adjPosOf = (o, d) => adjL(o, d).reduce((a, x) => a + (x.amt > 0 ? x.amt : 0), 0); // Shopee bồi thường / bù cho shop (RETURN_COMPENSATION_SERVICE_ADD, SELLER_COMPENSATE_ADD…)
function refundOf(o, d) {
  const e = d.escrow?.[o.id]; const f = e?.f; const rt = d.returns?.[o.id];
  const known = (f && f.rr != null ? f.rr : 0) + adjNegOf(o, d) || (f && f.rr != null ? 0 : null); // số Shopee đã trừ thật: hoàn trong quyết toán + điều chỉnh sau quyết toán
  if (known > 0) return Math.min(o.revenue, known);
  if (!rt || !RT_DONE.test(rt.status)) return 0; // không có yêu cầu / khiếu nại thắng / khách hủy / đang xử lý
  // yêu cầu đã chấp nhận nhưng chưa thấy số trừ (Shopee thường trừ qua "Điều chỉnh đặt hàng" vài ngày sau) → tính theo số hoàn của yêu cầu
  if (rt.refund > 0) return Math.min(o.revenue, rt.refund);
  const pay = e?.payout;
  if (pay != null && pay <= 0) return o.revenue; // tiền về ≤ 0: khách được hoàn hết
  if (pay != null && f) return Math.max(0, Math.min(o.revenue, o.revenue - f.vs - f.com - f.svc - f.txn - (f.adsTop || 0) - pay));
  return o.revenue;
}
function orderFee(o, d) {
  const f = d.live ? d.escrow?.[o.id]?.f : null;
  if (f) {
    const base = o.revenue - f.vs;
    // tiền hoàn khách đã trừ ngay trong quyết toán (seller_return_refund) tính ở dòng Trả hàng, không cộng vào phí; điều chỉnh sau quyết toán nằm ngoài escrow
    const inEsc = f.rr != null ? f.rr : ((d.escrow?.[o.id]?.payout ?? 1) <= 0 ? refundOf(o, d) : 0);
    let other = base - f.esc - f.com - f.svc - f.txn - (f.adsTop || 0) - inEsc + (f.lost || 0);
    if (Math.abs(other) > Math.max(base, 1)) other = f.ams + f.camp;
    return { real: true, vs: f.vs, base, com: f.com, svc: f.svc, txn: f.txn, ams: f.ams, other: Math.round(other), adsTop: f.adsTop || 0, payout: f.esc };
  }
  const r = feeRates(d, o.shop);
  const base = o.revenue;
  const com = Math.round(base * r.com), svc = Math.round(base * r.svc), txn = Math.round(base * r.txn), other = Math.round(base * r.other);
  return { real: false, vs: 0, base, com, svc, txn, ams: 0, other, payout: base - com - svc - txn - other };
}
// Đối soát theo thời gian thật: dựng bảng giống file đối soát Shopee từ dữ liệu API (phí từng đơn + tiền về ví)
function reconLive({ from = '', to = '', field = 'create', shop = 'all' } = {}) {
  const d = db();
  const ok = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x);
  const t0 = ok(to) ? to : d.today, f0 = ok(from) ? from : addDays(t0, -29);
  const vnDay = (sec) => new Date((sec + 7 * 3600) * 1000).toISOString().slice(0, 10);
  const meta = STORE.get('orders:meta', {});
  const L = [];
  for (const o of d.orders) {
    if (shop && shop !== 'all' && o.shop !== shop) continue;
    const e = d.live ? d.escrow?.[o.id] : null;
    const paidDay = e?.released ? vnDay(e.released) : null;
    const day = field === 'paid' ? paidDay : o.date;
    if (!day || day < f0 || day > t0) continue;
    if ((o.status === 'da_huy' || o.status === 'tra_hang') && !e) continue;
    L.push({ o, e, paidDay });
    if (L.length >= 6000) break;
  }
  L.sort((a, b) => (b.o.ts || 0) - (a.o.ts || 0));
  const columns = [['Mã đơn hàng'], ['Trạng thái'], ['Cửa hàng'], ['Trạng thái đơn'], ['Ngày tạo'], ['Ngày tiền về'], ['Đơn vị vận chuyển'], ['Mã vận đơn'], ['Thanh toán'], ['Tổng giá trị'], ['Voucher shop'],
    ['Phí cố định', 'Phí và thuế'], ['Phí dịch vụ', 'Phí và thuế'], ['Phí thanh toán', 'Phí và thuế'], ['Phí khác (PiShip, vận chuyển…)', 'Phí và thuế'],
    ['Doanh thu ước tính'], ['Doanh thu thực tế'], ['Sàn trả']].map(([name, group]) => ({ name, group: group || null }));
  const fmt = (x) => (x ? x.split('-').reverse().join('/') : null);
  const rows = L.map(({ o, e, paidDay }) => {
    const f = orderFee(o, d);
    const released = !!(e && e.released);
    const est = Math.round(f.payout);
    return [o.id, released ? 'ĐÃ ĐỐI SOÁT' : 'CHƯA ĐỐI SOÁT', SHOPS.find((x) => x.id === o.shop)?.short || o.shop, STATUS[o.status] || o.status, fmt(o.date), fmt(paidDay),
      o.carrier || null, meta[o.id]?.tracking || null, o.cod ? 'COD' : 'Online', o.revenue, f.vs ? -f.vs : 0,
      -f.com, -f.svc, -f.txn, -f.other,
      est, f.real ? est : (released ? Math.round(e.payout) : est), released ? Math.round(e.payout) : 0];
  });
  return { name: '🔄 Shopee · thời gian thực', live: true, importedAt: Date.now(), from: f0, to: t0, field, columns, rows, real: L.filter(({ o }) => orderFee(o, d).real).length, connected: !!d.live };
}

function feesList({ month = '', shop = 'all', q = '', sort = 'pct', only = '', page = 1 } = {}) {
  const d = db();
  const m = /^\d{4}-\d{2}$/.test(month) ? month : d.today.slice(0, 7);
  let L = d.orders.filter((o) => o.date.startsWith(m) && o.status !== 'da_huy' && o.status !== 'tra_hang' && (shop === 'all' || !shop || o.shop === shop));
  if (q) { const s = q.toLowerCase(); L = L.filter((o) => o.id.toLowerCase().includes(s)); }
  let rows = L.map((o) => {
    const f = orderFee(o, d); const fee = f.com + f.svc + f.txn + f.other;
    // tiền thật đã chuyển vào ví (danh sách tiền về) so với doanh thu đơn hàng theo báo cáo phí
    const e = d.live ? d.escrow?.[o.id] : null;
    const wallet = e && e.released ? Math.round(e.payout) : null;
    const released = e && e.released ? new Date((e.released + 7 * 3600) * 1000).toISOString().slice(0, 10) : null;
    const diff = wallet != null && f.real ? wallet - Math.round(f.payout) : null;
    return { id: o.id, date: o.date, shop: SHOPS.find((x) => x.id === o.shop)?.short || o.shop, revenue: o.revenue, ...f, fee, pct: f.base ? fee / f.base : 0, wallet, released, diff };
  });
  const real = rows.filter((r) => r.real);
  const sum = (A, k) => A.reduce((a, r) => a + (r[k] || 0), 0);
  const summary = { orders: rows.length, real: real.length, revenue: sum(rows, 'revenue'), vs: sum(rows, 'vs'), com: sum(rows, 'com'), svc: sum(rows, 'svc'), txn: sum(rows, 'txn'), other: sum(rows, 'other'), fee: sum(rows, 'fee'), payout: sum(rows, 'payout') };
  summary.pct = summary.revenue - summary.vs ? summary.fee / (summary.revenue - summary.vs) : 0;
  const paid = rows.filter((r) => r.wallet != null);
  summary.walletN = paid.length; summary.wallet = sum(paid, 'wallet'); summary.walletPayout = Math.round(sum(paid, 'payout'));
  summary.diffN = rows.filter((r) => r.diff != null && Math.abs(r.diff) >= 1).length; summary.diffSum = rows.reduce((a, r) => a + (r.diff || 0), 0);
  const rr = feeRates(d, shop === 'all' ? '' : shop);
  // đơn có phí cao bất thường: > trung bình + 5 điểm %
  const avg = real.length ? sum(real, 'fee') / Math.max(1, sum(real, 'base')) : rr.com + rr.svc + rr.txn + rr.other;
  rows.forEach((r) => { r.high = r.real && r.pct > avg + 0.05; });
  if (only === 'real') rows = rows.filter((r) => r.real); else if (only === 'est') rows = rows.filter((r) => !r.real); else if (only === 'high') rows = rows.filter((r) => r.high);
  else if (only === 'diff') rows = rows.filter((r) => r.diff != null && Math.abs(r.diff) >= 1); else if (only === 'unpaid') rows = rows.filter((r) => r.wallet == null);
  const S = { diff: (a, b) => Math.abs(b.diff || 0) - Math.abs(a.diff || 0), pct: (a, b) => b.pct - a.pct, fee: (a, b) => b.fee - a.fee, date: (a, b) => b.date.localeCompare(a.date), revenue: (a, b) => b.revenue - a.revenue };
  rows.sort(S[sort] || S.pct);
  const size = 100, total = rows.length, pg = Math.max(1, Math.min(Math.ceil(total / size) || 1, +page || 1));
  return { month: m, summary, avgPct: avg, rates: rr, total, page: pg, size, rows: rows.slice((pg - 1) * size, pg * size), live: !!d.live };
}
function finance({ range = '30d', from, to }) {
  const d = db();
  const r = resolveRange(range, from, to);
  const list = ordersIn(r.from, r.to);
  if (d.live) {
    return SHOPS.map((s) => {
      const delivered = list.filter((o) => o.shop === s.id && o.status === 'da_giao');
      const gross = delivered.reduce((a, o) => a + o.revenue, 0);
      const received = delivered.reduce((a, o) => a + (d.escrow[o.id]?.payout || 0), 0);
      const expected = Math.round(delivered.reduce((a, o) => a + (d.escrow[o.id] ? d.escrow[o.id].payout : orderFee(o, d).payout), 0));
      return { shop: s.id, name: s.short, color: s.color, delivered: delivered.length, gross, fees: gross - expected, expected, received: Math.round(received), pending: Math.max(0, expected - Math.round(received)), mismatches: [] };
    });
  }
  return SHOPS.map((s) => {
    const l = list.filter((o) => o.shop === s.id);
    const delivered = l.filter((o) => o.status === 'da_giao');
    const gross = delivered.reduce((a, o) => a + o.revenue, 0);
    const fees = Math.round(gross * (FEES.fixed + FEES.service + FEES.payment));
    const expected = gross - fees;
    const settledList = delivered.filter((o) => daysBetween(o.date, d.today) >= 7);
    const settledExpected = settledList.reduce((a, o) => a + o.revenue, 0) * (1 - FEES.fixed - FEES.service - FEES.payment);
    const rr = rngFor('fin|' + s.id + r.from);
    const mismatches = settledList.filter(() => rr() < 0.004).slice(0, 4).map((o) => ({ id: o.id, expected: Math.round(o.revenue * 0.879), received: Math.round(o.revenue * 0.879) - 1000 * Math.round(5 + rr() * 30), reason: ['Phí vận chuyển trả hàng', 'Trừ phí Voucher Xtra', 'Chưa hoàn phí cố định'][Math.floor(rr() * 3)] }));
    const received = Math.round(settledExpected - mismatches.reduce((a, m) => a + (m.expected - m.received), 0));
    return { shop: s.id, name: s.short, color: s.color, delivered: delivered.length, gross, fees, expected, received, pending: Math.round(expected - received), mismatches };
  });
}

function profit({ range = 'thisMonth', from, to }) {
  const r = resolveRange(range, from, to);
  const list = ordersIn(r.from, r.to).filter((o) => o.status !== 'da_huy' && o.status !== 'tra_hang');
  const shops = SHOPS.map((s) => {
    const l = list.filter((o) => o.shop === s.id);
    const revenue = l.reduce((a, o) => a + o.revenue, 0);
    const cogs = l.reduce((a, o) => a + o.items.reduce((b, i) => b + itemCost(i.sku, o.date) * i.qty, 0), 0);
    const fees = Math.round(l.reduce((a, o) => { const f = orderFee(o, db()); return a + f.com + f.svc + f.txn + f.other; }, 0));
    const ads = adsIn(r.from, r.to, s.id);
    const packaging = l.length * 3500;
    const profit = revenue - cogs - fees - ads - packaging;
    return { shop: s.id, name: s.short, color: s.color, orders: l.length, revenue, cogs, fees, ads, packaging, profit, margin: revenue ? profit / revenue : 0 };
  });
  const sum = (k) => shops.reduce((a, s) => a + s[k], 0);
  const total = { name: 'Tổng', orders: sum('orders'), revenue: sum('revenue'), cogs: sum('cogs'), fees: sum('fees'), ads: sum('ads'), packaging: sum('packaging'), profit: sum('profit') };
  total.margin = total.revenue ? total.profit / total.revenue : 0;
  return { label: r.label, shops, total, fees: FEES };
}

// ---------- Lãi lỗ theo tháng (lọc theo shop + năm) ----------
const PACK_FEE = 3500; // chi phí đóng gói / đơn
const blank = () => ({ confirmed: 0, cancelled: 0, failed: 0, returned: 0, gross: 0, cancelRev: 0, failedRev: 0, returnRev: 0, retail: 0, cogs: 0, ads: 0, adsTop: 0, received: 0, vs: 0, com: 0, svc: 0, txn: 0, other: 0, realN: 0, estN: 0, pend: 0, pendN: 0, orig: 0, origN: 0 });
const FAILED = /failed delivery|giao (h[aà]ng )?(th[aấ]t b[aạ]i|kh[oô]ng th[aà]nh c[oô]ng)|3pl pickup fail/i;
// gom đơn vào các ô (tháng hoặc ngày): idx(ngày đơn) → số thứ tự ô, -1 = bỏ qua
function pnlCollect(d, use, n, idx) {
  const M = Array.from({ length: n }, blank);
    for (const o of d.orders) {
      if (!use.includes(o.shop)) continue;
      const bi = idx(o.date); if (bi < 0) continue; const m = M[bi];
      m.confirmed++; m.gross += o.revenue; if (o.orig != null) { m.orig += Math.max(o.orig, o.revenue); m.origN++; } else m.orig += o.revenue;
      if (o.status === 'da_huy') { m.cancelled++; if (FAILED.test(o.cancelReason || '')) { m.failed++; m.failedRev += o.revenue; } else m.cancelRev += o.revenue; continue; }
      if (o.status === 'tra_hang') { m.returned++; m.returnRev += o.revenue; continue; }
      const cost = o.items.reduce((a, i) => a + itemCost(i.sku, o.date) * i.qty, 0);
      // đơn đã giao rồi mới trả hàng / hoàn tiền (Returns API): trừ số tiền hoàn, hàng về kho thì bớt giá vốn tương ứng
      const rt = d.returns?.[o.id]; const refund = d.live ? refundOf(o, d) : 0;
      if (refund > 0) {
        const part = Math.min(1, refund / Math.max(1, o.revenue)); const comp = (rt?.comp?.amt || 0) + (d.escrow?.[o.id]?.f?.lost || 0) + adjPosOf(o, d); // Shopee bồi thường cho shop
        m.returned++; m.returnRev += Math.max(0, refund - comp); m.cogs += rt && rt.goods === false ? cost : cost * (1 - part); // hoàn tiền + trả hàng về kho thì bớt giá vốn
      } else m.cogs += cost;
      const f = orderFee(o, d); m.adsTop += f.adsTop || 0;
      m.vs += f.vs; m.com += f.com; m.svc += f.svc; m.txn += f.txn; m.other += f.other; if (f.real) m.realN++; else m.estN++;
      if (d.live) { if (d.escrow[o.id]) m.received += d.escrow[o.id].payout + adjSum(o, d); else { m.pend += f.payout; m.pendN++; } }
      else if (o.status === 'da_giao' && daysBetween(o.date, d.today) >= 7) m.received += o.revenue * (1 - FEES.fixed - FEES.service - FEES.payment);
      else { m.pend += f.payout; m.pendN++; }
    }
    for (const id of use) for (const [date, arr] of Object.entries(d.ads[id] || {})) { const bi = idx(date); if (bi >= 0) M[bi].ads += arr.reduce((a, b) => a + b, 0); }
  return M;
}
function pnlRow(m, L) {
    const net = m.gross - m.cancelRev - m.failedRev - m.returnRev - m.vs + m.retail;
    const success = m.confirmed - m.cancelled;
    const fixed = Math.round(m.com), service = Math.round(m.svc), payment = Math.round(m.txn), feeOther = Math.round(m.other);
    const fees = fixed + service + payment + feeOther;
    // quảng cáo theo tiền nạp (phiếu chi nhóm Quảng cáo + khoản nạp trừ vào tiền đơn); tháng chưa có phiếu nạp → tạm tính tiền Shopee Ads đã tiêu
    // quảng cáo = phiếu chi nhóm "Quảng cáo" (bạn nhập tay hoặc tải file lên ở Phiếu thu / phiếu chi)
    const adsRef = Math.round(m.ads); const adsEst = false; const ads = L.ads;
    const packaging = 0, otherOpex = L.chi, pack = L.pack || 0;
    const grossProfit = net - m.cogs;
    const netProfit = grossProfit - fees - ads - pack - packaging - otherOpex;
    const received = Math.round(m.received); const ledgerIn = L.thu;
    return {
      confirmed: m.confirmed, cancelled: m.cancelled, cancelPct: m.confirmed ? m.cancelled / m.confirmed : 0, success, returned: m.returned,
      aov: success - m.returned > 0 ? Math.round(net / (success - m.returned)) : 0,
      orig: Math.round(m.orig), listDisc: Math.round(m.orig - m.gross), listDiscPct: m.orig ? (m.orig - m.gross) / m.orig : 0, origPct: m.origN / Math.max(1, m.confirmed), gross: m.gross, cancelRev: m.cancelRev, failed: m.failed, failedRev: m.failedRev, returnRev: m.returnRev, retail: m.retail, net,
      cogs: Math.round(m.cogs), grossProfit: Math.round(grossProfit), grossMargin: net ? grossProfit / net : 0,
      sellerVoucher: Math.round(m.vs), feeFixed: fixed, feeService: service, feePayment: payment, feeOther, fees, feePct: net ? fees / net : 0, feeReal: m.realN, feeEst: m.estN, feeRealPct: m.realN + m.estN ? m.realN / (m.realN + m.estN) : 0,
      ads, adsRef, adsEst, adsPct: net ? ads / net : 0, roas: ads ? net / ads : 0,
      packaging, pack, otherOpex, opex: ads + pack + packaging + otherOpex,
      netProfit: Math.round(netProfit), netMargin: net ? netProfit / net : 0,
      received, ledgerIn, realIn: received + ledgerIn, pending: Math.round(m.pend), pendingN: m.pendN,
    };
}
function pnlTotal(rows, label) {
  const PCT = (o) => { o.vsPct = o.net ? o.sellerVoucher / o.net : 0; o.cogsPct = o.net ? o.cogs / o.net : 0; o.opexPct = o.net ? o.opex / o.net : 0; }; // % so với doanh thu thuần
  rows.forEach(PCT);
  const sum = (k) => rows.reduce((a, m) => a + (m[k] || 0), 0);
  const T = {}; ['orig', 'listDisc', 'confirmed', 'cancelled', 'success', 'returned', 'gross', 'cancelRev', 'failed', 'failedRev', 'returnRev', 'sellerVoucher', 'retail', 'net', 'cogs', 'grossProfit', 'feeFixed', 'feeService', 'feePayment', 'feeOther', 'fees', 'feeReal', 'feeEst', 'ads', 'adsRef', 'packaging', 'pack', 'otherOpex', 'opex', 'netProfit', 'received', 'ledgerIn', 'realIn', 'pending', 'pendingN'].forEach((k) => { T[k] = sum(k); });
  T.adsEst = rows.some((m) => m.adsEst); T.label = label; T.cancelPct = T.confirmed ? T.cancelled / T.confirmed : 0; T.aov = T.success - T.returned ? Math.round(T.net / (T.success - T.returned)) : 0;
  T.listDiscPct = T.orig ? T.listDisc / T.orig : 0; T.grossMargin = T.net ? T.grossProfit / T.net : 0; T.feePct = T.net ? T.fees / T.net : 0; T.adsPct = T.net ? T.ads / T.net : 0; T.roas = T.ads ? T.net / T.ads : 0; T.feeRealPct = T.feeReal + T.feeEst ? T.feeReal / (T.feeReal + T.feeEst) : 0; T.netMargin = T.net ? T.netProfit / T.net : 0; PCT(T);
  return T;
}
// năm có dữ liệu đơn (để chọn xem / so sánh)
function pnlYears(d) { const Y = new Set([d.year]); for (const o of d.orders) Y.add(+o.date.slice(0, 4)); return [...Y].sort((a, b) => b - a); }
function pnl({ year, shops }) {
  const d = db();
  const y = +year || d.year;
  const sel = String(shops || '').split(',').filter((x) => SHOPS.some((s) => s.id === x));
  const use = sel.length ? sel : SHOPS.map((s) => s.id);
  const lastMonth = y === d.year ? +d.today.slice(5, 7) : y > d.year ? 0 : 12;
  const M = pnlCollect(d, use, 12, (date) => (+date.slice(0, 4) === y ? +date.slice(5, 7) - 1 : -1));
  const LM = LEDGER.monthly(y, sel.length ? use : null);
  const months = M.map((m, i) => ({ month: i + 1, label: `T${String(i + 1).padStart(2, '0')}/${y}`, partial: y === d.year && i + 1 === lastMonth, future: i + 1 > lastMonth, ...pnlRow(m, LM[i]) })).filter((m) => !m.future);
  const T = pnlTotal(months, `Cả năm ${y}`);
  return { year: y, years: pnlYears(d), shops: use, allShops: SHOPS.map((s) => ({ id: s.id, name: s.name, short: s.short, color: s.color })), months, total: T, fees: FEES, feeRates: feeRates(d, sel.length === 1 ? sel[0] : ''), packFee: PACK_FEE, computedAt: d.now.toISOString() };
}
// lãi lỗ theo ngày trong 1 tháng
function pnlDaily({ year, month, shops }) {
  const d = db();
  const y = +year || d.year; const mo = Math.min(12, Math.max(1, +month || +d.today.slice(5, 7)));
  const sel = String(shops || '').split(',').filter((x) => SHOPS.some((s) => s.id === x));
  const use = sel.length ? sel : SHOPS.map((s) => s.id);
  const pre = `${y}-${String(mo).padStart(2, '0')}-`;
  const nDays = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const M = pnlCollect(d, use, nDays, (date) => (date.startsWith(pre) ? +date.slice(8, 10) - 1 : -1));
  const LD = LEDGER.daily(y, mo, sel.length ? use : null);
  const days = M.map((m, i) => { const date = pre + String(i + 1).padStart(2, '0'); return { day: i + 1, date, label: `${String(i + 1).padStart(2, '0')}/${String(mo).padStart(2, '0')}`, dow: new Date(date + 'T00:00:00Z').getUTCDay(), today: date === d.today, future: date > d.today, ...pnlRow(m, LD[i]) }; }).filter((x) => !x.future);
  const T = pnlTotal(days, `Cả tháng ${String(mo).padStart(2, '0')}/${y}`);
  return { year: y, month: mo, years: pnlYears(d), shops: use, allShops: SHOPS.map((s) => ({ id: s.id, name: s.name, short: s.short, color: s.color })), days, total: T, fees: FEES, feeRates: feeRates(d, sel.length === 1 ? sel[0] : ''), packFee: PACK_FEE, computedAt: d.now.toISOString() };
}

// ---------- Chăm sóc khách hàng (tin nhắn Shopee chat + đánh giá) ----------
const CHAT_TPL = [
  ['ton_kho', (p) => `Shop ơi ${p.name} còn hàng không ạ?`],
  ['giao_hang', (p, o) => `Đơn ${o.id} của em bao giờ giao vậy shop?`],
  ['tu_van', (p) => `Mèo/chó nhà em 3 tháng tuổi dùng ${p.name} được không shop?`],
  ['freeship', () => 'Shop có freeship cho đơn này không ạ?'],
  ['doi_tra', (p, o) => `Em nhận đơn ${o.id} bị móp hộp, shop hỗ trợ đổi giúp em với 😢`],
  ['si', (p) => `Em lấy sỉ ${p.name} 20 cái thì shop có giá tốt không?`],
  ['tu_van', () => 'Bé nhà em kén ăn quá, shop tư vấn loại hạt nào dễ ăn ạ?'],
  ['hoa_toc', () => 'Shop có giao hỏa tốc nội thành HCM không ạ?'],
];
const REVIEW_TPL = {
  5: ['Hàng chuẩn, giao nhanh, bé nhà em mê luôn ❤️', 'Đóng gói cẩn thận, shop tư vấn nhiệt tình', 'Mua lần 3 rồi, vẫn ưng như lần đầu'],
  4: ['Hàng ok, giao hơi chậm 1 ngày', 'Sản phẩm tốt, hộp hơi móp nhẹ'],
  3: ['Tạm được, date hơi gần', 'Giao thiếu quà tặng kèm'],
  2: ['Hộp bị móp, hạt rơi ra ngoài', 'Nhắn shop 2 ngày chưa thấy trả lời'],
  1: ['Giao sai vị, mèo không ăn', 'Hàng bị ẩm, yêu cầu shop đổi trả'],
};
function customerCare() {
  const d = db();
  if (d.live) {
    const byOrder = {}; d.orders.forEach((o) => { byOrder[o.id] = o; });
    const reviews = (d.comments || []).map((c) => {
      const o = byOrder[c.order_sn]; const it = o?.items?.find((i) => String(i.sku).startsWith(String(c.item_id))) || o?.items?.[0];
      const sh = SHOPS.find((x) => x.id === c.shop);
      return { id: c.id, shop: c.shop, shopName: sh?.short || c.shop, date: new Date(c.ts).toISOString().slice(0, 10), time: new Date(c.ts).toISOString().slice(0, 16).replace('T', ' '), stars: c.stars, text: c.text, buyer: c.buyer, orderId: c.order_sn, product: it ? PBYSKU[it.sku]?.name || it.name || it.sku : `#${c.item_id}`, sku: it?.sku || '', answered: !!c.reply, reply: c.reply, media: c.media || [], live: true };
    }).sort((a, b) => b.time.localeCompare(a.time));
    const last7 = reviews.filter((r) => r.date >= addDays(d.today, -6));
    return { live: true, chats: [], reviews, stats: { avgStars: last7.length ? last7.reduce((a, r) => a + r.stars, 0) / last7.length : reviews.length ? reviews.reduce((a, r) => a + r.stars, 0) / reviews.length : 5, badReviews: reviews.filter((r) => r.stars <= 2 && !r.answered).length, unansweredReviews: reviews.filter((r) => !r.answered).length, reviews7: last7.length } };
  }
  const recent = ordersIn(addDays(d.today, -6), d.today);
  const nowMs = d.now.getTime();
  const chats = [];
  for (let day = 0; day < 2; day++) {
    const date = addDays(d.today, -day);
    for (const shop of SHOPS) {
      const rr = rngFor(`chat|${date}|${shop.id}`);
      const n = Math.round(10 * shop.weight + rr() * 6);
      for (let i = 0; i < n; i++) {
        const ts = Date.parse(date + 'T00:00:00Z') + Math.floor(7 * 3600e3 + rr() * 15.5 * 3600e3);
        if (ts > nowMs) continue;
        const [type, fn] = CHAT_TPL[Math.floor(rr() * CHAT_TPL.length)];
        const p = pickW(rr, SAMPLE_PRODUCTS, (x) => x.pop);
        const o = recent[Math.floor(rr() * recent.length)] || { id: '—' };
        const ageMin = Math.round((nowMs - ts) / 60e3);
        const replied = ageMin > 90 ? rr() < 0.93 : ageMin > 20 ? rr() < 0.55 : rr() < 0.2;
        chats.push({ id: `${shop.id}-${date}-${i}`, shop: shop.id, shopName: shop.short, buyer: `kh_${hash(shop.id + date + i) % 99999}`, ts, time: new Date(ts).toISOString().slice(5, 16).replace('T', ' ').replace(/(\d\d)-(\d\d)/, '$2/$1'), type, text: fn(p, o), sku: p.sku, orderId: o.id, replied, waitMin: replied ? Math.round(3 + rr() * 25) : ageMin });
      }
    }
  }
  chats.sort((a, b) => b.ts - a.ts);
  const reviews = [];
  for (let day = 0; day < 7; day++) {
    const date = addDays(d.today, -day);
    const rr = rngFor(`rev|${date}`);
    const n = 6 + Math.floor(rr() * 6);
    for (let i = 0; i < n; i++) {
      const r = rr();
      const stars = r < 0.68 ? 5 : r < 0.84 ? 4 : r < 0.92 ? 3 : r < 0.97 ? 2 : 1;
      const p = pickW(rr, SAMPLE_PRODUCTS, (x) => x.pop);
      const shop = SHOPS[Math.floor(rr() * SHOPS.length)];
      const tpl = REVIEW_TPL[stars];
      reviews.push({ id: `rv-${date}-${i}`, date, shop: shop.id, shopName: shop.short, sku: p.sku, product: p.name, stars, text: tpl[Math.floor(rr() * tpl.length)], answered: stars >= 4 ? rr() < 0.6 : rr() < 0.3 });
    }
  }
  const replied = chats.filter((c) => c.replied);
  return {
    live: false, chats, reviews,
    stats: {
      unansweredReviews: reviews.filter((r) => !r.answered).length, reviews7: reviews.length,
      total: chats.length, unreplied: chats.length - replied.length,
      replyRate: chats.length ? replied.length / chats.length : 1,
      avgReplyMin: replied.length ? Math.round(replied.reduce((a, c) => a + c.waitMin, 0) / replied.length) : 0,
      avgStars: reviews.length ? reviews.reduce((a, r) => a + r.stars, 0) / reviews.length : 5,
      badReviews: reviews.filter((r) => r.stars <= 2).length,
      returnRequests: chats.filter((c) => c.type === 'doi_tra').length,
    },
  };
}

// ---------- bảng Shopee treo tường văn phòng ----------
function wallboard() {
  const d = db();
  const all = perf({ range: 'today' });
  const shops = SHOPS.map((s) => { const p = perf({ range: 'today', shop: s.id }); return { id: s.id, name: s.short || s.name, revenue: p.kpi.revenue, orders: p.kpi.orders }; });
  const todo = { cho_xac_nhan: 0, cho_lay_hang: 0, dang_giao: 0 };
  ordersIn(addDays(d.today, -6), d.today).forEach((o) => { if (o.status in todo) todo[o.status]++; });
  let lowStock = 0; try { lowStock = inventory().filter((i) => i.status === 'het' || i.status === 'sap_het').length; } catch (e) { /* bỏ qua */ }
  const hourly = (all.series.cur || []).slice(0, 24).map((x) => (x ? x.revenue : 0));
  return { live: !!d.live, ...all.kpi, prev: all.prevKpi, hourly, shops, todo, lowStock };
}

// dữ liệu cho gợi ý giá Flash Sale: giá vốn theo SKU, tỷ lệ phí sàn thực tế, số lượng bán 30 ngày
function priceBasis(shop) {
  const d = db(); const r = feeRates(d, shop && shop !== 'all' ? shop : '');
  const costs = {}; PRODUCTS.forEach((p) => { costs[p.sku] = [p.cost, p.costSrc || 'est']; });
  const sold = {}; const from = addDays(d.today, -30);
  for (const o of ordersIn(from, addDays(d.today, -1), shop && shop !== 'all' ? shop : 'all')) { if (o.status === 'da_huy' || o.status === 'tra_hang') continue; for (const it of o.items) sold[it.sku] = (sold[it.sku] || 0) + (it.qty || 1); }
  return { fee: r.com + r.svc + r.txn + Math.max(0, r.other || 0), feeReal: !!r.real, feeN: r.n || 0, pack: PACK_FEE, costRatio: COSTINFO.ratio, costFile: COSTINFO.n, costs, sold, live: !!d.live };
}
// chi tiết đơn của 1 tháng ở bảng Lợi nhuận: hủy / giao thất bại / trả hàng (để soát lại số)
function pnlDetail({ year, month, shop, shops } = {}) {
  const d = db(); const y = Number(year) || d.year; const mm = String(Number(month) || 1).padStart(2, '0');
  const FAILED = /failed delivery|giao (h[aà]ng )?(th[aấ]t b[aạ]i|kh[oô]ng th[aà]nh c[oô]ng)|3pl pickup fail/i;
  const sel = String(shops || shop || '').split(',').filter((x) => x && x !== 'all');
  const L = d.orders.filter((o) => o.date.startsWith(`${y}-${mm}`) && (!sel.length || sel.includes(o.shop)));
  const reasons = {}, raw = {}, rtStatus = {};
  const rows = [];
  for (const o of L) {
    const rt = d.returns?.[o.id];
    if (o.status === 'da_huy') { reasons[o.cancelReason || '(trống)'] = (reasons[o.cancelReason || '(trống)'] || 0) + 1; raw[o.raw_status] = (raw[o.raw_status] || 0) + 1; }
    if (rt) { const k = `${rt.status}${rt.refund > 0 ? '' : ' (hoàn 0đ)'} · đơn ${o.status}`; rtStatus[k] = (rtStatus[k] || 0) + 1; }
    const refund = o.status === 'da_huy' ? 0 : o.status === 'tra_hang' ? o.revenue : d.live ? refundOf(o, d) : 0;
    const f = d.escrow?.[o.id]?.f;
    if (f && o.status !== 'da_huy' && (f.vs > 0 || f.vcode)) rows.push({ id: o.id, date: o.date, kind: 'voucher', buyer: o.buyer || '', items: o.items.map((i) => `${i.qty}× ${PBYSKU[i.sku]?.name || i.name || i.sku}`).join('; '), status: o.status, revenue: o.revenue, vs: f.vs || 0, vsh: f.vsh ?? null, vcode: f.vcode ?? null });
    const kind = o.status === 'da_huy' ? (FAILED.test(o.cancelReason || '') ? 'failed' : 'cancel') : o.status === 'tra_hang' ? 'return' : rt ? (refund > 0 ? 'return' : 'return_no') : null;
    if (kind) rows.push({ id: o.id, date: o.date, kind, refund, buyer: o.buyer || '', items: o.items.map((i) => `${i.qty}× ${PBYSKU[i.sku]?.name || i.name || i.sku}`).join('; '), status: o.status, raw: o.raw_status, reason: o.cancelReason || '', revenue: o.revenue, rt: rt ? { status: rt.status, refund: rt.refund, goods: rt.goods, arrived: rt.arrived, solution: rt.solution, neg: rt.neg, comp: rt.comp, dispute: rt.dispute, reason: rt.reason } : null, paid: d.escrow?.[o.id]?.payout ?? null, adj: (d.wadj?.[o.id] || []).length ? { sum: adjSum(o, d), list: d.wadj[o.id] } : (d.escrow?.[o.id]?.f?.adj || null), fk: d.escrow?.[o.id]?.fk || null, av: d.escrow?.[o.id]?.f?.av ?? null, rr: d.escrow?.[o.id]?.f?.rr ?? null });
  }
  return { year: y, month: Number(mm), orders: L.length, cancelReasons: reasons, cancelRaw: raw, returnStatus: rtStatus, rows };
}
// lịch sử giá vốn: 1 SKU hoặc các thay đổi gần đây
function costHistory({ sku } = {}) {
  const live = LIVE_FN ? LIVE_FN() : null; const H = live?.settings?.costHist || {};
  if (sku) return { sku, name: PBYSKU[sku]?.name || '', hist: H[sku] || [], current: PBYSKU[sku]?.cost ?? null };
  const rows = [];
  for (const [k, h] of Object.entries(H)) for (let i = 1; i < h.length; i++) rows.push({ sku: k, name: PBYSKU[k]?.name || '', from: h[i].from, cost: h[i].cost, prev: h[i - 1].cost, at: h[i].at, file: h[i].file });
  rows.sort((a, b) => (a.at < b.at ? 1 : -1) || (a.sku < b.sku ? -1 : 1));
  return { rows: rows.slice(0, 1000), total: rows.length, last: live?.settings?.costLast || null };
}
module.exports = { costHistory, itemCost, pnlDetail, stageOf, HOLD_STAGES, OUT_STAGES, priceBasis, COSTINFO, reconLive, feesList, skuKind,
  SHOPS, PRODUCTS, STATUS, FEES, db, perf, pnlDaily, wallboard, adsHourly, touch: () => {}, monthly, dailyOfMonth, topProducts, ordersList, adsView,
  inventory, market, finance, profit, pnl, resolveRange, ordersIn, addDays, customerCare, setLiveProvider, isLive,
};
