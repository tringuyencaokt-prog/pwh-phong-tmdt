'use strict';
// ============================================================
//  DỮ LIỆU MẪU cho Phòng TMĐT – Pet's Warehouse
//  Toàn bộ số liệu ở đây là GIẢ LẬP (cố định theo ngày) để
//  dựng giao diện. Khi nối Shopee Open Platform, thay hàm build()
//  bằng dữ liệu thật, giữ nguyên các hàm truy vấn bên dưới.
// ============================================================

const TZ = 7 * 3600e3; // giờ Việt Nam (UTC+7)

const SHOPS = [
  { id: 'pwh-official', name: "Shopee · Pet's Warehouse Official", short: 'PWH Official', color: '#6E61EF', weight: 1.0 },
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

const STATUS = {
  cho_xac_nhan: 'Chờ xác nhận',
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

function buildLive(live, key) {
  const now = vnNow();
  replaceArr(SHOPS, live.shops);
  const prod = {};
  for (const [sku, v] of Object.entries(live.stock || {})) prod[sku] = { sku, name: v.name || sku, price: Math.round(v.price || 0), cat: 'all', pop: 1 };
  for (const o of live.orders) for (const it of o.items) if (!prod[it.sku]) prod[it.sku] = { sku: it.sku, name: it.name || it.sku, price: it.price, cat: 'all', pop: 1 };
  const st = live.settings || { costRatio: 0.65, costs: {} };
  Object.values(prod).forEach((p) => { p.cost = st.costs?.[p.sku] != null ? Number(st.costs[p.sku]) : Math.round(p.price * (st.costRatio ?? 0.65)); });
  replaceArr(PRODUCTS, Object.values(prod)); replaceObj(PBYSKU, prod);
  const orders = [...live.orders].sort((a, b) => b.ts - a.ts);
  const byDate = {}; for (const o of orders) (byDate[o.date] = byDate[o.date] || []).push(o);
  const ads = {}; SHOPS.forEach((sh) => { ads[sh.id] = live.ads?.[sh.id] || {}; });
  CACHE = { key, today: ymd(now), now, year: now.getUTCFullYear(), orders, byDate, ads, adsGmv: live.adsGmv || {}, stock: live.stock || {}, escrow: live.escrow || {}, builtAt: Date.now(), live: true, liveVersion: live.version };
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
  for (const o of d.orders) {
    if (metric === 'net' && o.status === 'da_huy') continue;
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

function ordersList({ status, shop, q, page = 1, size = 50 }) {
  const d = db();
  const from = addDays(d.today, -29);
  let list = ordersIn(from, d.today, shop);
  const counts = Object.fromEntries(Object.keys(STATUS).map((k) => [k, 0]));
  list.forEach((o) => counts[o.status]++);
  if (status && status !== 'all') list = list.filter((o) => o.status === status);
  if (q) { const s = q.toLowerCase(); list = list.filter((o) => o.id.toLowerCase().includes(s) || o.items.some((i) => i.sku.toLowerCase().includes(s) || String(PBYSKU[i.sku]?.name || i.name || '').toLowerCase().includes(s))); }
  list.sort((a, b) => b.ts - a.ts);
  const rows = list.slice((page - 1) * size, page * size).map((o) => ({
    ...o, statusLabel: STATUS[o.status], shopName: SHOPS.find((s) => s.id === o.shop).short,
    time: new Date(o.ts).toISOString().replace('T', ' ').slice(0, 16),
    itemsText: o.items.map((i) => `${i.qty}× ${PBYSKU[i.sku]?.name || i.name || i.sku}`).join('; '),
  }));
  return { total: list.length, page, size, counts, statusLabels: STATUS, rows };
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

function inventory() {
  const d = db();
  const last14 = ordersIn(addDays(d.today, -13), d.today);
  const pending = ordersIn(addDays(d.today, -2), d.today).filter((o) => o.status === 'cho_lay_hang' || o.status === 'cho_xac_nhan');
  return PRODUCTS.map((p) => {
    const rr = rngFor('stock|' + p.sku + '|' + d.today.slice(0, 7));
    let sold = 0; last14.forEach((o) => o.items.forEach((i) => { if (i.sku === p.sku && o.status !== 'da_huy') sold += i.qty; }));
    let hold = 0; pending.forEach((o) => o.items.forEach((i) => { if (i.sku === p.sku) hold += i.qty; }));
    const avg = sold / 14;
    if (d.live) {
      const real = d.stock[p.sku];
      const stock = real ? Number(real.stock) : null;
      const cover = stock == null ? null : avg ? stock / avg : 999;
      return { sku: p.sku, name: p.name, stock, shopeeStock: stock, pending: hold, incoming: 0, avgDaily: +avg.toFixed(1), daysCover: cover == null ? null : Math.max(0, +cover.toFixed(1)), status: cover == null ? 'unknown' : cover < 3 ? 'het' : cover < 7 ? 'sap_het' : 'ok', price: p.price, cost: p.cost };
    }
    const stock = Math.round(avg * (rr() < 0.25 ? 1 + rr() * 5 : 8 + rr() * 35));
    const incoming = rr() < 0.3 ? Math.round(avg * 20) : 0;
    const cover = avg ? (stock - hold) / avg : 999;
    const sysStock = rr() < 0.15 ? stock + Math.round(1 + rr() * 6) : stock; // lệch tồn web/sàn
    return { sku: p.sku, name: p.name, stock, shopeeStock: sysStock, pending: hold, incoming, avgDaily: +avg.toFixed(1), daysCover: Math.max(0, +cover.toFixed(1)), status: cover < 3 ? 'het' : cover < 7 ? 'sap_het' : 'ok', price: p.price, cost: p.cost };
  }).filter((x) => !d.live || x.stock != null || x.avgDaily > 0).sort((a, b) => (a.daysCover ?? 1e9) - (b.daysCover ?? 1e9));
}

function market() {
  const d = db();
  const comps = ['Paddy', 'Petmart', 'Pet Choice'];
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
function finance({ range = '30d', from, to }) {
  const d = db();
  const r = resolveRange(range, from, to);
  const list = ordersIn(r.from, r.to);
  if (d.live) {
    const rate = 1 - FEES.fixed - FEES.service - FEES.payment;
    return SHOPS.map((s) => {
      const delivered = list.filter((o) => o.shop === s.id && o.status === 'da_giao');
      const gross = delivered.reduce((a, o) => a + o.revenue, 0);
      const received = delivered.reduce((a, o) => a + (d.escrow[o.id]?.payout || 0), 0);
      const expected = Math.round(delivered.reduce((a, o) => a + (d.escrow[o.id] ? d.escrow[o.id].payout : o.revenue * rate), 0));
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
    const cogs = l.reduce((a, o) => a + o.items.reduce((b, i) => b + (PBYSKU[i.sku]?.cost || 0) * i.qty, 0), 0);
    const fees = Math.round(revenue * (FEES.fixed + FEES.service + FEES.payment));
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
function pnl({ year, shops }) {
  const d = db();
  const y = +year || d.year;
  const sel = String(shops || '').split(',').filter((x) => SHOPS.some((s) => s.id === x));
  const use = sel.length ? sel : SHOPS.map((s) => s.id);
  const lastMonth = y === d.year ? +d.today.slice(5, 7) : 12;
  const blank = () => ({ confirmed: 0, cancelled: 0, returned: 0, gross: 0, cancelRev: 0, returnRev: 0, retail: 0, cogs: 0, ads: 0, received: 0 });
  const M = Array.from({ length: 12 }, blank);
  if (y === d.year) {
    for (const o of d.orders) {
      if (!use.includes(o.shop)) continue;
      const m = M[+o.date.slice(5, 7) - 1];
      m.confirmed++; m.gross += o.revenue;
      if (o.status === 'da_huy') { m.cancelled++; m.cancelRev += o.revenue; continue; }
      if (o.status === 'tra_hang') { m.returned++; m.returnRev += o.revenue; continue; }
      m.cogs += o.items.reduce((a, i) => a + (PBYSKU[i.sku]?.cost || 0) * i.qty, 0);
      if (d.live) { if (d.escrow[o.id]) m.received += d.escrow[o.id].payout; }
      else if (o.status === 'da_giao' && daysBetween(o.date, d.today) >= 7) m.received += o.revenue * (1 - FEES.fixed - FEES.service - FEES.payment);
    }
    for (const id of use) for (const [date, arr] of Object.entries(d.ads[id] || {})) M[+date.slice(5, 7) - 1].ads += arr.reduce((a, b) => a + b, 0);
  }
  const months = M.map((m, i) => {
    const net = m.gross - m.cancelRev - m.returnRev + m.retail;
    const success = m.confirmed - m.cancelled;
    const fixed = Math.round(net * FEES.fixed), service = Math.round(net * FEES.service), payment = Math.round(net * FEES.payment);
    const fees = fixed + service + payment;
    const packaging = success * PACK_FEE, otherOpex = 0;
    const grossProfit = net - m.cogs;
    const netProfit = grossProfit - fees - Math.round(m.ads) - packaging - otherOpex;
    const received = Math.round(m.received);
    return {
      month: i + 1, label: `T${String(i + 1).padStart(2, '0')}/${y}`, partial: y === d.year && i + 1 === lastMonth, future: i + 1 > lastMonth,
      confirmed: m.confirmed, cancelled: m.cancelled, cancelPct: m.confirmed ? m.cancelled / m.confirmed : 0, success, returned: m.returned,
      aov: success - m.returned > 0 ? Math.round(net / (success - m.returned)) : 0,
      gross: m.gross, cancelRev: m.cancelRev, returnRev: m.returnRev, retail: m.retail, net,
      cogs: Math.round(m.cogs), grossProfit: Math.round(grossProfit), grossMargin: net ? grossProfit / net : 0,
      feeFixed: fixed, feeService: service, feePayment: payment, fees, feePct: net ? fees / net : 0,
      ads: Math.round(m.ads), adsPct: net ? m.ads / net : 0, roas: m.ads ? (net * 0.62) / m.ads : 0,
      packaging, otherOpex, opex: packaging + otherOpex,
      netProfit: Math.round(netProfit), netMargin: net ? netProfit / net : 0,
      received, pending: Math.max(0, Math.round(net - fees - received)),
    };
  }).filter((m) => !m.future);
  const sum = (k) => months.reduce((a, m) => a + (m[k] || 0), 0);
  const T = {}; ['confirmed', 'cancelled', 'success', 'returned', 'gross', 'cancelRev', 'returnRev', 'retail', 'net', 'cogs', 'grossProfit', 'feeFixed', 'feeService', 'feePayment', 'fees', 'ads', 'packaging', 'otherOpex', 'opex', 'netProfit', 'received', 'pending'].forEach((k) => { T[k] = sum(k); });
  T.label = `Cả năm ${y}`; T.cancelPct = T.confirmed ? T.cancelled / T.confirmed : 0; T.aov = T.success - T.returned ? Math.round(T.net / (T.success - T.returned)) : 0;
  T.grossMargin = T.net ? T.grossProfit / T.net : 0; T.feePct = T.net ? T.fees / T.net : 0; T.adsPct = T.net ? T.ads / T.net : 0; T.roas = T.ads ? (T.net * 0.62) / T.ads : 0; T.netMargin = T.net ? T.netProfit / T.net : 0;
  return { year: y, years: [d.year], shops: use, allShops: SHOPS.map((s) => ({ id: s.id, name: s.name, short: s.short, color: s.color })), months, total: T, fees: FEES, packFee: PACK_FEE, computedAt: d.now.toISOString() };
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
    chats, reviews,
    stats: {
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

module.exports = {
  SHOPS, PRODUCTS, STATUS, FEES, db, perf, wallboard, monthly, dailyOfMonth, topProducts, ordersList, adsView,
  inventory, market, finance, profit, pnl, resolveRange, ordersIn, addDays, customerCare, setLiveProvider, isLive,
};
