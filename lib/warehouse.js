'use strict';
// 📦 Kho tổng: SKU lẻ (có tồn thật) + SKU combo (gồm các SKU con, KHÔNG có tồn riêng).
// Nhập/xuất theo mẫu phần mềm kho: file SKU lẻ (MÃ SẢN PHẨM … TỒN KHO …) và file combo (MÃ COMBO | … | MÃ SP CON TRONG COMBO | … | SỐ LƯỢNG SP CON TRONG COMBO).
// Trừ tồn: mỗi đơn Shopee (không tính đơn hủy) tạo sau lần nhập tồn → SKU combo trừ vào từng SKU con × số lượng; SKU lẻ trừ chính nó.
const store = require('./store');
const D = require('./data');

const KI = 'kho:items', KC = 'kho:combos', KM = 'kho:meta';
const TZ_MS = 7 * 3600e3; // giờ trong đơn hàng là giờ VN (lệch +7h), mốc nhập tồn cũng tính theo giờ VN
const nowVN = () => Date.now() + TZ_MS;
const norm = (v) => String(v ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
const sk = (v) => String(v ?? '').trim();
const num = (v) => { if (v == null || v === '') return null; const n = Number(String(v).replace(/[^\d.-]/g, '')); return Number.isFinite(n) ? n : null; };

const items = () => store.get(KI, {});
const combos = () => store.get(KC, {});
const meta = () => store.get(KM, {});
// SKU theo lô/hạn dùng (VD: ABC-GVC-SXD) dùng SKU gốc (ABC-GVC) nếu không có mã đầy đủ
function resolve(sku, I, C) {
  if (C[sku]) return { combo: C[sku] }; if (I[sku]) return { item: I[sku] };
  const parts = String(sku).split('-'); if (parts.length >= 3) { const b = parts.slice(0, 2).join('-'); if (C[b]) return { combo: C[b] }; if (I[b]) return { item: I[b] }; }
  return null;
}

// ---------- nhập file ----------
const COL_LE = { sku: /^ma san pham|^ma sp$|^sku/, name: /^ten san pham|^ten sp/, unit: /don vi/, vat: /thue/, cost: /gia nhap|gia von/, wholesale: /gia ban buon|gia si/, retail: /gia ban le|^gia ban$/, barcode: /barcode|ma vach/, stock: /^ton kho|^ton$|so luong ton/, image: /link anh|hinh/, desc: /^mo ta/, invoiceName: /xuat hd|hoa don/ };
const COL_CB = { sku: /^ma combo/, name: /^ten combo/, child: /ma sp con|sp con trong|^ma sp$|thanh phan/, wholesale: /gia ban buon|gia si/, retail: /gia ban le/, qty: /so luong sp con|so luong/, cost: /gia nhap|gia von/ };
function mapCols(head, spec) { const h = head.map(norm); const out = {}; for (const [k, re] of Object.entries(spec)) out[k] = h.findIndex((x) => re.test(x)); return out; }

function importLe(aoa, file, by) {
  const ci = mapCols(aoa[0] || [], COL_LE); if (ci.sku < 0) return { error: 'Không thấy cột "MÃ SẢN PHẨM" ở dòng đầu file.' };
  const I = items(); const at = nowVN(); let add = 0, upd = 0, stockSet = 0;
  for (const r of aoa.slice(1)) {
    const sku = sk(r[ci.sku]); if (!sku) continue;
    const g = (k) => (ci[k] >= 0 ? r[ci[k]] : undefined); const old = I[sku];
    const x = { ...(old || {}), sku };
    for (const k of ['name', 'unit', 'barcode', 'image', 'desc', 'invoiceName']) { const v = g(k); if (v != null && String(v).trim() !== '') x[k] = String(v).trim(); }
    for (const k of ['vat', 'cost', 'wholesale', 'retail']) { const v = num(g(k)); if (v != null) x[k] = v; }
    const st = num(g('stock')); if (st != null) { x.stock = st; x.stockAt = at; stockSet++; } // nhập tồn mới → tính trừ tồn lại từ lúc này
    I[sku] = x; if (old) upd++; else add++;
  }
  store.set(KI, I); const m = meta(); m.itemsAt = Date.now(); m.itemsFile = file || ''; m.itemsBy = by || ''; store.set(KM, m);
  return { ok: true, add, upd, stockSet, total: Object.keys(I).length };
}
function importCombo(aoa, file, by, replace) {
  const ci = mapCols(aoa[0] || [], COL_CB); if (ci.sku < 0 || ci.child < 0) return { error: 'Không thấy cột "MÃ COMBO" và "MÃ SP CON TRONG COMBO" ở dòng đầu file.' };
  const C = replace ? {} : combos(); const seen = {}; let cur = null, add = 0, upd = 0, parts = 0;
  for (const r of aoa.slice(1)) {
    const code = sk(r[ci.sku]); const child = sk(r[ci.child]);
    if (code && !(cur && cur.sku === code)) { // dòng đầu của 1 combo (dòng lặp lại cùng mã combo = thêm SKU con)
      const old = C[code]; cur = { ...(old || {}), sku: code, parts: [] };
      const nm = ci.name >= 0 ? sk(r[ci.name]) : ''; if (nm) cur.name = nm;
      for (const k of ['wholesale', 'retail', 'cost']) { const v = ci[k] >= 0 ? num(r[ci[k]]) : null; if (v != null) cur[k] = v; }
      C[code] = cur; if (!seen[code]) { seen[code] = 1; if (old) upd++; else add++; }
    }
    if (!cur || !child) continue; // dòng trống: bỏ qua, vẫn giữ combo đang đọc
    const q = Math.max(1, num(ci.qty >= 0 ? r[ci.qty] : 1) || 1);
    const ex = cur.parts.find((p) => p.sku === child); if (ex) ex.qty += q; else cur.parts.push({ sku: child, qty: q }); parts++;
  }
  Object.keys(C).forEach((k) => { if (!C[k].parts || !C[k].parts.length) delete C[k]; });
  store.set(KC, C); const m = meta(); m.combosAt = Date.now(); m.combosFile = file || ''; m.combosBy = by || ''; store.set(KM, m);
  return { ok: true, add, upd, parts, total: Object.keys(C).length };
}
function importFile({ type, rows, file, replace }, by) {
  if (!Array.isArray(rows) || rows.length < 2) return { error: 'File không có dữ liệu.' };
  if (rows.length > 20000) return { error: 'File quá lớn (tối đa 20.000 dòng).' };
  return type === 'combo' ? importCombo(rows, file, by, !!replace) : importLe(rows, file, by);
}

// ---------- tính tồn: trừ theo đơn từ lúc nhập tồn ----------
function compute() {
  const I = items(), C = combos(); const d = D.db();
  const minAt = Math.min(...Object.values(I).filter((x) => x.stock != null).map((x) => x.stockAt || Infinity), Infinity);
  const out = {}; Object.keys(I).forEach((k) => { out[k] = { direct: 0, combo: 0 }; });
  const unknown = {}; const hold = {}; let orders = 0;
  const META = store.get('orders:meta', {});
  // Trừ tồn khi đơn sang Đang đóng gói (hoặc muộn hơn); đơn Chờ xác nhận / Mới chỉ tính là Giữ hàng
  if (Number.isFinite(minAt)) {
    for (const o of d.orders || []) {
      const m = META[o.id] || {}; const g = D.stageOf(o, m, d);
      const held = D.HOLD_STAGES.has(g); if (!held && !D.OUT_STAGES.has(g)) continue;
      const t = m.packAt ? m.packAt + TZ_MS : (o.updated || o.ts); // mốc rời kệ (giờ VN)
      if (!held && t < minAt) continue;
      if (!held) orders++;
      for (const it of o.items || []) {
        const q = Number(it.qty) || 1; const r = resolve(it.sku, I, C);
        const addOut = (sku, n, k) => { const c = I[sku]; if (!c || c.stock == null) return; if (held) { hold[sku] = (hold[sku] || 0) + n; return; } if (t >= (c.stockAt || 0)) out[sku][k] += n; };
        if (r && r.combo) r.combo.parts.forEach((p) => addOut(p.sku, p.qty * q, 'combo'));
        else if (r && r.item) addOut(r.item.sku, q, 'direct');
        else if (!held) { const u = unknown[it.sku] || (unknown[it.sku] = { sku: it.sku, name: it.name || '', qty: 0 }); u.qty += q; }
      }
    }
  }
  return { I, C, out, unknown, orders, hold };
}
function list() {
  const { I, C, out, unknown, orders, hold } = compute();
  const d = D.db(); const SS = (d.live && d.stock) || {};
  let INV = []; try { INV = D.inventory(); } catch (e) { INV = []; }
  const IV = Object.fromEntries(INV.map((x) => [x.sku, x]));
  const usedIn = {}; Object.values(C).forEach((c) => c.parts.forEach((p) => { (usedIn[p.sku] = usedIn[p.sku] || []).push(c.sku); }));
  const shopeeOf = (sku) => (SS[sku] ? Number(SS[sku].stock) : IV[sku] && IV[sku].stock != null ? IV[sku].stock : null);
  // SKU lẻ = mã trong file kho + mọi mã lẻ trên Shopee (không phải combo) + mọi SKU con của combo có trên Shopee
  // mã trong file kho: có cột TỒN KHO → tồn file trừ đơn; không có tồn → lấy tồn Shopee (nếu mã có bán lẻ trên Shopee)
  const le = Object.values(I).map((x) => {
    const o = out[x.sku] || { direct: 0, combo: 0 }; const sh = shopeeOf(x.sku); const name = SS[x.sku]?.name || x.name || '';
    if (x.stock != null) { const cur = x.stock - o.direct - o.combo; const h = hold[x.sku] || 0; return { ...x, name, src: 'file', shopee: sh, soldDirect: o.direct, soldCombo: o.combo, onShelf: cur, hold: h, cur: cur - h, inCombos: (usedIn[x.sku] || []).length }; }
    return { ...x, name, src: sh != null ? 'shopee' : 'nostock', shopee: sh, soldDirect: 0, soldCombo: 0, cur: sh, retail: x.retail ?? SS[x.sku]?.price ?? null, inCombos: (usedIn[x.sku] || []).length };
  });
  const seen = new Set(le.map((x) => x.sku));
  const addShopee = (sku) => {
    if (seen.has(sku) || C[sku]) return; const st = shopeeOf(sku); if (st == null) return; seen.add(sku);
    const iv = IV[sku] || {}; le.push({ sku, name: SS[sku]?.name || iv.name || '', src: 'shopee', stock: st, shopee: st, cur: st, cost: iv.costSrc === 'file' ? iv.cost : null, retail: SS[sku]?.price || iv.price || null, soldDirect: 0, soldCombo: 0, inCombos: (usedIn[sku] || []).length, sold14: iv.sold14 || 0 });
  };
  INV.forEach((x) => { if (x.kind !== 'combo') addShopee(x.sku); });
  Object.keys(usedIn).forEach(addShopee);
  const LE = Object.fromEntries(le.map((x) => [x.sku, x]));
  const cb = Object.values(C).map((c) => {
    const parts = c.parts.map((p) => { const x = LE[p.sku]; return { ...p, name: x?.name || '', cur: x ? x.cur : null, src: x ? x.src : null, cost: x?.cost ?? null }; });
    const cname = c.name || SS[c.sku]?.name || IV[c.sku]?.name || ''; const tot = parts.reduce((a, p) => a + p.qty, 0);
    let pk = 0; try { pk = D.skuKind(SS[c.sku]?.name || IV[c.sku]?.name || cname).pack || 0; } catch (e) { pk = 0; }
    const missing = parts.filter((p) => p.cur == null).length;
    const can = missing ? null : Math.max(0, Math.min(...parts.map((p) => Math.floor(p.cur / p.qty))));
    const cost = c.cost ?? (missing || parts.some((p) => p.cost == null) ? (IV[c.sku]?.costSrc === 'file' ? IV[c.sku].cost : null) : parts.reduce((a, p) => a + p.cost * p.qty, 0));
    const sh = shopeeOf(c.sku);
    return { sku: c.sku, name: SS[c.sku]?.name || IV[c.sku]?.name || cname, qtyWarn: pk > 1 && tot !== pk ? pk : 0, costOwn: c.cost ?? null, wholesale: c.wholesale ?? null, retail: c.retail ?? SS[c.sku]?.price ?? null, cost, parts, missing, canSell: can, shopee: sh, onShopee: sh != null, over: sh != null && can != null && sh > can };
  });
  // combo đang bán trên Shopee nhưng chưa có thành phần
  const noParts = INV.filter((x) => x.kind === 'combo' && !C[x.sku] && !x.parts).map((x) => ({ sku: x.sku, name: x.name, shopee: x.stock, pack: x.pack || null, sold14: x.sold14 || 0 }));
  const unk = Object.values(unknown).filter((u) => !LE[u.sku]).sort((a, b) => b.qty - a.qty).slice(0, 100);
  let run = {}; try { run = require('./shopee').stockRun(); } catch (e) { run = {}; }
  return { meta: meta(), le, combo: cb, noParts, unknown: unk, unknownN: unk.length, orders, live: !!d.live, stockSync: run };
}
function clear({ type }) { if (type === 'combo') store.set(KC, {}); else if (type === 'le') store.set(KI, {}); return { ok: true }; }
// giá vốn từ kho tổng (dùng khi file giá vốn không có mã đó): SKU lẻ = giá nhập, combo = giá nhập combo hoặc tổng giá nhập SKU con
function costMap() {
  const I = items(), C = combos(); const m = {};
  Object.values(I).forEach((x) => { if (x.cost > 0) m[x.sku] = x.cost; });
  Object.values(C).forEach((c) => { if (c.cost > 0) { m[c.sku] = c.cost; return; } let s = 0; for (const p of c.parts) { if (!(I[p.sku]?.cost > 0)) return; s += I[p.sku].cost * p.qty; } m[c.sku] = s; });
  return m;
}
module.exports = { importFile, list, clear, costMap };
