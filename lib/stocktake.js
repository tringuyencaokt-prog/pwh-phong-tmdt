'use strict';
// 🧮 Kiểm kho: so tồn thực tế (đếm tay) với tồn Shopee + hàng đang giữ cho đơn chưa giao.
// Chỉ kiểm SKU lẻ (hàng thật trên kệ). Combo không có hàng riêng: đơn combo đang chờ được quy ra SKU lẻ bên trong.
// Tồn sổ sách = Tồn Shopee + Giữ hàng. Giữ hàng = đơn Chờ xác nhận + Mới (Shopee đã trừ tồn nhưng hàng còn trên kệ).
// Đơn đã bấm Đóng gói trở đi thì hàng đã rời kệ, không cộng lại.
// Lệch = Thực tế − Tồn sổ sách. Tồn thực tế không được âm.
const crypto = require('crypto');
const store = require('./store');
const D = require('./data');
const WH = require('./warehouse');

const IDX = 'kho:stk:index';
const KEY = (id) => `kho:stk:${id}`;


// hàng đang giữ cho đơn chưa giao, quy combo ra SKU lẻ
function holds() {
  const d = D.db(); const C = store.get('kho:combos', {}); const H = {}; const META = store.get('orders:meta', {});
  const add = (sku, q) => { H[sku] = (H[sku] || 0) + q; };
  const since = Date.now() + 7 * 3600e3 - 30 * 864e5;
  for (const o of d.orders || []) {
    if (o.ts < since) continue;
    if (!D.HOLD_STAGES.has(D.stageOf(o, META[o.id] || {}, d))) continue; // Chờ xác nhận + Mới = còn giữ hàng
    for (const it of o.items || []) {
      const q = Number(it.qty) || 1; let c = C[it.sku];
      if (!c) { const p = String(it.sku).split('-'); if (p.length >= 3) c = C[p.slice(0, 2).join('-')]; }
      if (c) c.parts.forEach((p) => add(p.sku, p.qty * q)); else add(it.sku, q);
    }
  }
  return H;
}

// danh sách SKU lẻ để kiểm: mã, tên, giá nhập, tồn Shopee, giữ hàng
function sheet() {
  const L = WH.list(); const H = holds();
  return L.le.map((x) => ({ sku: x.sku, name: x.name || '', cost: x.cost ?? null, shopee: x.shopee ?? null, hold: H[x.sku] || 0, inCombos: x.inCombos || 0 }))
    .sort((a, b) => a.sku.localeCompare(b.sku));
}

const index = () => store.get(IDX, []);
function saveIndex(list) { store.set(IDX, list.sort((a, b) => b.at - a.at)); }
const head = (s) => ({ id: s.id, code: s.code, status: s.status, note: s.note || '', at: s.at, doneAt: s.doneAt || null, by: s.by || '', n: s.items.length, real: s.sum.real, up: s.sum.up, down: s.sum.down, upQty: s.sum.upQty, downQty: s.sum.downQty, value: s.sum.value, kho: !!s.kho });

// items: [{ sku, real }] (real = tồn thực tế đếm được). Mã không có trong danh sách SKU lẻ vẫn nhận (tồn sổ sách = 0).
function build(items) {
  const S = Object.fromEntries(sheet().map((x) => [x.sku, x]));
  const errors = []; const out = []; const seen = new Set();
  for (const [i, it] of (items || []).entries()) {
    const sku = String(it.sku || '').trim(); if (!sku) continue;
    if (it.real === '' || it.real == null) continue; // để trống = chưa kiểm mã này
    const real = Number(String(it.real).replace(/[^\d.-]/g, ''));
    if (!Number.isFinite(real)) { errors.push({ row: it.row || i + 2, sku, msg: 'Tồn thực tế không phải số' }); continue; }
    if (real < 0) { errors.push({ row: it.row || i + 2, sku, msg: 'Tồn thực tế không được dưới 0' }); continue; }
    if (!Number.isInteger(real)) { errors.push({ row: it.row || i + 2, sku, msg: 'Tồn thực tế phải là số nguyên' }); continue; }
    if (seen.has(sku)) { errors.push({ row: it.row || i + 2, sku, msg: 'Mã bị trùng trong file' }); continue; }
    seen.add(sku);
    const s = S[sku] || { sku, name: it.name || '', cost: null, shopee: null, hold: 0 };
    const book = (s.shopee || 0) + (s.hold || 0);
    out.push({ sku, name: s.name || it.name || '', cost: s.cost, shopee: s.shopee, hold: s.hold, book, real, diff: real - book, known: !!S[sku] });
  }
  return { items: out, errors };
}
function sums(items) {
  const s = { real: 0, up: 0, down: 0, upQty: 0, downQty: 0, value: 0 };
  items.forEach((x) => { s.real += x.real; if (x.diff > 0) { s.up++; s.upQty += x.diff; } else if (x.diff < 0) { s.down++; s.downQty += -x.diff; } s.value += x.diff * (x.cost || 0); });
  return s;
}
function newCode() { const t = new Date(Date.now() + 7 * 3600e3); const p = (n) => String(n).padStart(2, '0'); return `KK${String(t.getUTCFullYear()).slice(2)}${p(t.getUTCMonth() + 1)}${p(t.getUTCDate())}-${p(t.getUTCHours())}${p(t.getUTCMinutes())}`; }

// lưu phiếu: status 'draft' (nháp) | 'done' (hoàn thành). kho=true → ghi tồn thực tế vào Kho tổng làm tồn gốc
function save({ id, items, note, status, kho }, by) {
  const b = build(items);
  if (b.errors.length) return { error: `Có ${b.errors.length} dòng lỗi, sửa rồi lưu lại.`, errors: b.errors.slice(0, 200) };
  if (!b.items.length) return { error: 'Chưa có mã nào được nhập tồn thực tế.' };
  const old = id ? store.get(KEY(id)) : null;
  if (old && old.status === 'done') return { error: 'Phiếu đã hoàn thành, không sửa được.' };
  const s = old || { id: crypto.randomBytes(6).toString('hex'), code: newCode(), at: Date.now(), by: by || '' };
  Object.assign(s, { items: b.items, note: String(note || '').slice(0, 500), status: status === 'done' ? 'done' : 'draft', sum: sums(b.items), updatedAt: Date.now() });
  if (s.status === 'done') {
    s.doneAt = Date.now(); s.kho = !!kho;
    if (kho) { // tồn thực tế thành tồn gốc của Kho tổng; đơn bán sau thời điểm này sẽ tự trừ tiếp
      const I = store.get('kho:items', {}); const at = Date.now() + 7 * 3600e3;
      b.items.forEach((x) => { I[x.sku] = { ...(I[x.sku] || { sku: x.sku, name: x.name }), stock: x.real, stockAt: at, stockSrc: `Kiểm kho ${s.code}` }; });
      store.set('kho:items', I);
      try { require('./shopee').bump(); } catch (e) { /* bỏ qua */ }
    }
  }
  store.set(KEY(s.id), s);
  saveIndex(index().filter((x) => x.id !== s.id).concat(head(s)));
  return { ok: true, id: s.id, code: s.code, status: s.status, sum: s.sum };
}
function get(id) { const s = store.get(KEY(id)); return s || { error: 'Không tìm thấy phiếu' }; }
function remove(id) {
  const s = store.get(KEY(id)); if (!s) return { error: 'Không tìm thấy phiếu' };
  if (s.status === 'done') return { error: 'Phiếu đã hoàn thành, không xóa được.' };
  store.del(KEY(id)); saveIndex(index().filter((x) => x.id !== id)); return { ok: true };
}
// ---------- đẩy tồn thực tế lên Shopee ----------
// Tồn Shopee mới = Thực tế − Giữ hàng lúc kiểm − SL đã bán từ lúc kiểm (đơn mới, combo quy ra SKU lẻ), không dưới 0.
// Tùy chọn combo: combo chứa các SKU này = số combo làm được = min(⌊tồn SKU lẻ ÷ SL trong combo⌋).
function soldSince(t) {
  const d = D.db(); const C = store.get('kho:combos', {}); const S = {};
  for (const o of d.orders || []) {
    if (o.ts < t || o.status === 'da_huy') continue;
    for (const it of o.items || []) {
      const q = Number(it.qty) || 1; let c = C[it.sku];
      if (!c) { const p = String(it.sku).split('-'); if (p.length >= 3) c = C[p.slice(0, 2).join('-')]; }
      if (c) c.parts.forEach((p) => { S[p.sku] = (S[p.sku] || 0) + p.qty * q; }); else S[it.sku] = (S[it.sku] || 0) + q;
    }
  }
  return S;
}
function plan(id, { combo } = {}) {
  const s = store.get(KEY(id)); if (!s) return { error: 'Không tìm thấy phiếu' };
  if (s.status !== 'done') return { error: 'Chỉ cập nhật được phiếu đã hoàn thành.' };
  const d = D.db(); const SS = (d.live && d.stock) || {};
  const since = soldSince((s.doneAt || s.at) + 7 * 3600e3);
  const NEW = {}; const rows = [];
  for (const x of s.items) {
    const sold = since[x.sku] || 0; const v = Math.max(0, x.real - (x.hold || 0) - sold); NEW[x.sku] = v;
    const cur = SS[x.sku] ? Number(SS[x.sku].stock) : null;
    rows.push({ sku: x.sku, name: SS[x.sku]?.name || x.name, kind: 'le', real: x.real, hold: x.hold || 0, sold, cur, next: v, onShopee: cur != null });
  }
  const combos = [];
  if (combo) {
    const C = store.get('kho:combos', {});
    for (const c of Object.values(C)) {
      if (!c.parts.some((p) => NEW[p.sku] != null) || !SS[c.sku]) continue;
      let can = Infinity, ok = true;
      for (const p of c.parts) { const av = NEW[p.sku] != null ? NEW[p.sku] : SS[p.sku] ? Number(SS[p.sku].stock) : null; if (av == null) { ok = false; break; } can = Math.min(can, Math.floor(av / p.qty)); }
      if (!ok || !Number.isFinite(can)) continue;
      combos.push({ sku: c.sku, name: SS[c.sku].name, kind: 'combo', cur: Number(SS[c.sku].stock), next: Math.max(0, can), onShopee: true, parts: c.parts.map((p) => `${p.sku}×${p.qty}`).join(', ') });
    }
  }
  const all = rows.concat(combos);
  const change = all.filter((x) => x.onShopee && x.next !== x.cur);
  return { code: s.code, rows: all, change: change.length, notOnShopee: rows.filter((x) => !x.onShopee).length, same: all.filter((x) => x.onShopee && x.next === x.cur).length, push: s.push || null };
}
function push(id, opts, by) {
  const p = plan(id, opts); if (p.error) return p;
  const list = p.rows.filter((x) => x.onShopee && x.next !== x.cur).map((x) => ({ sku: x.sku, stock: x.next }));
  if (!list.length) return { error: 'Tồn Shopee đã khớp, không có mã nào cần cập nhật.' };
  const SP = require('./shopee');
  return SP.pushStock(list, `Kiểm kho ${p.code}`, (r) => {
    const s = store.get(KEY(id)); if (!s) return;
    s.push = { at: r.at, by: by || '', ok: r.ok.length, fail: r.fail.length, combo: !!opts?.combo, failList: r.fail.slice(0, 200) };
    store.set(KEY(id), s); saveIndex(index().filter((x) => x.id !== id).concat({ ...head(s), pushed: s.push.at }));
  });
}
module.exports = { sheet, build, save, get, remove, list: index, holds, plan, push };
