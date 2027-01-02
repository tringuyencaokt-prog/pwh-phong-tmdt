'use strict';
// ⚡ Hỏa tốc: bật / tắt kênh vận chuyển Hỏa tốc của shop (v2.logistics.update_channel), tự động theo khung giờ.
// express:cfg   = { auto, sel: { "<shop>": [channel id…] }, slots: [{ id, days: [1..7] (1 = T2 … 7 = CN), from: "HH:MM", to: "HH:MM" }], holdUntil }
// express:state = { "<shop>": { at, list: [{ id, name, enabled, cod, express }] } }
// express:log   = [{ at, shop, id, name, enabled, by, ok, msg }]
const crypto = require('crypto');
const store = require('./store');
const SP = require('./shopee');
const D = require('./data');

const TZ = 7 * 3600e3;
const EXP_RE = /h[oỏ]a\s*t[oốô]c|instant|si[eê]u\s*t[oố]c|\b[24]\s*gi[oờ]/i; // Hỏa tốc (giao trong vài giờ)
const SAME_RE = /trong\s*ng[aà]y|same\s*day/i; // Trong ngày
const cfg = () => ({ auto: false, sel: {}, slots: [], holdUntil: 0, ...store.get('express:cfg', {}) });
const logs = () => store.get('express:log', []);
function addLog(x) { const L = logs(); L.unshift({ at: Date.now(), ...x }); store.set('express:log', L.slice(0, 300)); }

// ---- dữ liệu mẫu khi chưa nối Shopee ----
const DEMO_ID = 'demo';
function demoList() {
  return store.get('express:demo', [
    { id: 50021, name: 'Hỏa Tốc', enabled: true, cod: true },
    { id: 50022, name: 'Hỏa Tốc - 4 Giờ', enabled: false, cod: true },
    { id: 50018, name: 'SPX Express', enabled: true, cod: true },
    { id: 50011, name: 'Giao Hàng Nhanh', enabled: true, cod: true },
    { id: 50012, name: 'Giao Hàng Tiết Kiệm', enabled: false, cod: true },
  ]);
}
const shopList = () => (D.isLive() ? Object.values(SP.shops()).filter((s) => !s.needReauth).map((s) => ({ id: String(s.shop_id), name: s.name || String(s.shop_id) })) : [{ id: DEMO_ID, name: 'Shop mẫu (chưa nối Shopee)' }]);

async function fetchChannels(shopId) {
  let list;
  if (shopId === DEMO_ID) list = demoList();
  else {
    const r = await SP.callShop(shopId, 'GET', '/api/v2/logistics/get_channel_list', {});
    list = (r.response?.logistics_channel_list || []).map((c) => ({ id: Number(c.logistics_channel_id), name: String(c.logistics_channel_name || c.logistics_channel_id), enabled: !!c.enabled, cod: !!c.cod_enabled, preferred: !!c.preferred, force: !!c.force_enable, desc: String(c.logistics_description || '').slice(0, 160) }));
  }
  list = list.map((c) => ({ ...c, express: EXP_RE.test(c.name), sameday: !EXP_RE.test(c.name) && SAME_RE.test(c.name) }));
  const S = store.get('express:state', {}); S[shopId] = { at: Date.now(), list }; store.set('express:state', S);
  // nhớ kênh nào đang là kênh ưu tiên (preferred) để khi bật lại thì đặt lại ưu tiên
  { const P = store.get('express:pref', {}); let ch = false; for (const c of list) if (c.enabled && c.preferred && !P[`${shopId}|${c.id}`]) { P[`${shopId}|${c.id}`] = true; ch = true; } if (ch) store.set('express:pref', P); }
  return list;
}
async function setChannel(shopId, id, enabled, by) {
  const S = store.get('express:state', {}); const ch = (S[shopId]?.list || []).find((c) => c.id === Number(id));
  const name = ch?.name || String(id);
  try {
    if (shopId === DEMO_ID) { const L = demoList(); const c = L.find((x) => x.id === Number(id)); if (!c) throw new Error('Không có kênh'); c.enabled = !!enabled; store.set('express:demo', L); }
    else {
      const P = store.get('express:pref', {}); const pk = `${shopId}|${id}`;
      const body = { logistics_channel_id: Number(id), enabled: !!enabled };
      if (ch && ch.cod != null) body.cod_enabled = ch.cod; // giữ nguyên COD
      // Shopee không cho TẮT kênh đang đặt làm "ưu tiên" (CHANNEL_ENABLE_PREFERRED) → tắt thì bỏ ưu tiên; bật lại thì trả ưu tiên như cũ
      if (!enabled && (ch?.preferred || P[pk])) body.preferred = false;
      if (enabled && P[pk]) body.preferred = true;
      let r = await SP.callShop(shopId, 'POST', '/api/v2/logistics/update_channel', {}, body);
      if (r.error && /ENABLE_PREFERRED|preferred/i.test(`${r.message} ${r.error}`) && body.preferred === undefined) {
        // chưa biết kênh này là ưu tiên → thử lại kèm bỏ ưu tiên
        body.preferred = !!enabled && !!P[pk]; if (!enabled) { P[pk] = true; store.set('express:pref', P); }
        r = await SP.callShop(shopId, 'POST', '/api/v2/logistics/update_channel', {}, body);
      }
      if (r.error && body.preferred === true) { delete body.preferred; r = await SP.callShop(shopId, 'POST', '/api/v2/logistics/update_channel', {}, body); } // bật lại không kèm ưu tiên
      if (r.error) { const m = `${r.message || r.error}`; throw new Error(/ENABLE_PREFERRED/.test(m) && !enabled ? `Shopee không cho tắt kênh này qua API (đã thử bỏ ưu tiên). Tắt thẳng trong Kênh Người Bán → Vận chuyển → Cài đặt vận chuyển · ${m}` : m); }
    }
    if (ch) { ch.enabled = !!enabled; store.set('express:state', S); }
    { const B = store.get('express:blocked', {}); if (B[`${shopId}|${id}`]) { delete B[`${shopId}|${id}`]; store.set('express:blocked', B); } }
    addLog({ shop: shopId, id: Number(id), name, enabled: !!enabled, by, ok: true });
    return { ok: true };
  } catch (e) {
    addLog({ shop: shopId, id: Number(id), name, enabled: !!enabled, by, ok: false, msg: e.message });
    if (shopId !== DEMO_ID) fetchChannels(shopId).catch(() => {}); // lấy lại trạng thái thật trên Shopee (có thể kênh đã ở đúng trạng thái)
    // Shopee không cho đổi kênh này (shop chưa đủ điều kiện / chưa đăng ký đối tác): ghi nhớ để tự động bỏ qua, khỏi thử lại liên tục
    if (/can.?t be enabled|cannot be enabled|not (be )?allowed|not eligible|not support|ENABLE_PREFERRED/i.test(e.message)) { const B = store.get('express:blocked', {}); B[`${shopId}|${id}`] = { at: Date.now(), want: !!enabled }; store.set('express:blocked', B); }
    return { error: `${name}: ${e.message}` };
  }
}

// ---- khung giờ ----
const vn = (t) => new Date(t + TZ);
const mins = (s) => { const [h, m] = String(s || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const dow = (d) => (d.getUTCDay() || 7); // 1 = T2 … 7 = CN
function inWindow(slots, t = Date.now()) {
  const d = vn(t); const m = d.getUTCHours() * 60 + d.getUTCMinutes(); const day = dow(d); const prev = day === 1 ? 7 : day - 1;
  return (slots || []).some((s) => {
    const a = mins(s.from), b = mins(s.to); const days = s.days?.length ? s.days : [1, 2, 3, 4, 5, 6, 7];
    if (a === b) return days.includes(day); // cả ngày
    if (a < b) return days.includes(day) && m >= a && m < b;
    return (days.includes(day) && m >= a) || (days.includes(prev) && m < b); // qua đêm
  });
}
function nextChange(slots, t = Date.now()) {
  if (!slots?.length) return null;
  const cur = inWindow(slots, t); let x = Math.floor(t / 60000) * 60000;
  for (let i = 1; i <= 8 * 1440; i++) { x += 60000; if (inWindow(slots, x) !== cur) return { at: x, on: !cur }; }
  return null;
}

// ---- tự động ----
let BUSY = false;
async function tick() {
  if (BUSY) return; BUSY = true;
  try {
    const C = cfg(); if (!C.auto || !C.slots.length) return;
    if (C.holdUntil && Date.now() < C.holdUntil) return; // vừa bật/tắt tay: giữ tới mốc giờ kế tiếp
    const want = inWindow(C.slots);
    const S = store.get('express:state', {});
    for (const sh of shopList()) {
      const ids = (C.sel[sh.id] || []).map(Number); if (!ids.length) continue;
      let list = S[sh.id]?.list;
      if (!list || Date.now() - (S[sh.id].at || 0) > 10 * 60e3) { try { list = await fetchChannels(sh.id); } catch (e) { addLog({ shop: sh.id, id: 0, name: 'Lấy danh sách kênh', enabled: want, by: 'Tự động', ok: false, msg: e.message }); continue; } }
      for (const id of ids) {
        const c = list.find((x) => x.id === id); if (!c || c.enabled === want) continue;
        const bl = store.get('express:blocked', {})[`${sh.id}|${id}`]; if (bl && bl.want === want && Date.now() - bl.at < 7 * 864e5) continue; // Shopee đã từ chối kênh này
        const fail = logs().find((l) => l.shop === sh.id && l.id === id && !l.ok && Date.now() - l.at < 10 * 60e3);
        if (fail) continue; // vừa lỗi, 10 phút sau thử lại
        await setChannel(sh.id, id, want, 'Tự động theo khung giờ');
      }
    }
  } finally { BUSY = false; }
}
function start() { setTimeout(() => tick().catch(() => {}), 20e3); setInterval(() => tick().catch(() => {}), 60e3); }

// ---- API ----
async function view({ refresh } = {}) {
  const C = cfg(); const S = store.get('express:state', {}); const out = [];
  for (const sh of shopList()) {
    let list = S[sh.id]?.list; let error = null;
    if (refresh || !list || Date.now() - (S[sh.id]?.at || 0) > 5 * 60e3) { try { list = await fetchChannels(sh.id); } catch (e) { error = e.message; list = list || []; } }
    const sel = new Set((C.sel[sh.id] || (list || []).filter((c) => c.express && c.enabled).map((c) => c.id)).map(Number)); // mặc định: các kênh Hỏa tốc đang bật
    const B = store.get('express:blocked', {});
    for (const l of logs()) if (!l.ok && l.shop === sh.id && /can.?t be enabled|cannot be enabled|not (be )?allowed|not eligible|not support/i.test(l.msg || '') && !B[`${sh.id}|${l.id}`]) B[`${sh.id}|${l.id}`] = { at: l.at, want: l.enabled };
    out.push({ ...sh, at: store.get('express:state', {})[sh.id]?.at || null, error, channels: list.map((c) => { const b = B[`${sh.id}|${c.id}`]; return { ...c, sel: sel.has(c.id), blocked: b && b.want !== c.enabled && Date.now() - b.at < 7 * 864e5 ? b : null }; }) });
  }
  const t = Date.now();
  return { cfg: C, shops: out, now: { at: t, inWindow: inWindow(C.slots, t), next: nextChange(C.slots, t) }, log: logs().slice(0, 60), live: D.isLive() };
}
function saveCfg(body) {
  const C = cfg();
  if (body.auto != null) C.auto = !!body.auto;
  if (body.sel && typeof body.sel === 'object') { C.sel = {}; for (const [k, v] of Object.entries(body.sel)) C.sel[k] = (v || []).map(Number).filter(Boolean).slice(0, 20); }
  if (Array.isArray(body.slots)) {
    const ok = (x) => /^([01]\d|2[0-3]):[0-5]\d$/.test(x);
    C.slots = body.slots.filter((s) => ok(s.from) && ok(s.to)).slice(0, 30).map((s) => ({ id: s.id || crypto.randomBytes(3).toString('hex'), days: [...new Set((s.days || []).map(Number).filter((d) => d >= 1 && d <= 7))].sort(), from: s.from, to: s.to, note: String(s.note || '').slice(0, 40) }));
  }
  if (body.auto != null || Array.isArray(body.slots)) C.holdUntil = 0;
  store.set('express:cfg', C);
  if (C.auto) setTimeout(() => tick().catch(() => {}), 500);
  return { ok: true, cfg: C };
}
async function toggle({ shop, id, enabled }, by) {
  const r = await setChannel(String(shop), Number(id), !!enabled, by || 'Bật/tắt tay');
  const C = cfg(); if (r.ok && C.auto && C.slots.length && (C.sel[String(shop)] || []).map(Number).includes(Number(id))) { const n = nextChange(C.slots); C.holdUntil = n ? n.at : 0; store.set('express:cfg', C); r.holdUntil = C.holdUntil; }
  return r;
}
// bật / tắt TẤT CẢ kênh Hỏa tốc của mọi shop một lần
async function toggleAll({ enabled }, by) {
  const on = !!enabled; let ok = 0, fail = 0, skip = 0; const errors = [];
  const B = store.get('express:blocked', {});
  for (const sh of shopList()) {
    let list; try { list = await fetchChannels(sh.id); } catch (e) { errors.push(`${sh.name}: ${e.message}`); fail++; continue; }
    for (const c of list.filter((x) => x.express)) {
      if (c.enabled === on) continue;
      const bl = B[`${sh.id}|${c.id}`]; if (on && bl && bl.want === true && Date.now() - bl.at < 7 * 864e5) { skip++; continue; } // Shopee không cho bật kênh này
      const r = await setChannel(sh.id, c.id, on, by || (on ? 'Bật tất cả Hỏa tốc' : 'Tắt tất cả Hỏa tốc'));
      if (r.ok) ok++; else { fail++; errors.push(r.error); }
    }
  }
  const C = cfg(); if (C.auto && C.slots.length) { const n = nextChange(C.slots); C.holdUntil = n ? n.at : 0; store.set('express:cfg', C); }
  return { ok: true, changed: ok, failed: fail, skipped: skip, errors, holdUntil: C.auto ? C.holdUntil : 0 };
}
module.exports = { view, saveCfg, toggle, toggleAll, tick, start, inWindow, nextChange };
