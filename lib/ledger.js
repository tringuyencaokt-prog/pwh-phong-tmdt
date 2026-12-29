'use strict';
// Phiếu thu / phiếu chi: phiếu chi → Chi phí vận hành (nhóm "Quảng cáo" = tiền nạp quảng cáo, nhóm "Mua gói" = gói dịch vụ), phiếu thu → Tiền thực nhận
const store = require('./store');
const KEY = 'ledger:entries';
const GROUPS = {
  chi: ['Quảng cáo', 'Mua gói', 'Lương nhân viên', 'Mặt bằng', 'Đóng gói', 'Vận chuyển', 'Điện nước, internet', 'Phần mềm', 'Văn phòng phẩm', 'Khác'],
  thu: ['Bán lẻ tại cửa hàng', 'Bán sỉ', 'Hoàn tiền', 'Thu khác'],
};
const all = () => store.get(KEY, []);
const isPack = (g) => /mua\s*g[oó]i|^g[oó]i\b|freeship\s*xtra|voucher\s*xtra|g[oó]i\s*(d[iị]ch\s*v[uụ]|hi[eể]n\s*th[iị]|qu[aả]ng\s*b[aá])/i.test(String(g || ''));
const isAds = (g) => /qu[aả]ng\s*c[aá]o|\bads?\b|marketing|facebook|tiktok/i.test(String(g || ''));
const clean = (v, n = 300) => String(v ?? '').trim().slice(0, n);

function normalize(x, user) {
  const type = x.type === 'thu' ? 'thu' : 'chi';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(x.date) ? x.date : null;
  const amount = Math.round(Math.abs(Number(String(x.amount ?? '').replace(/[^\d.-]/g, '')) || 0));
  if (!date) throw new Error('Ngày không hợp lệ');
  if (!amount) throw new Error('Số tiền phải lớn hơn 0');
  return { type, date, amount, shop: clean(x.shop, 40), group: clean(x.group, 80), content: clean(x.content, 300), payer: clean(x.payer, 120), payee: clean(x.payee, 120), voucher: clean(x.voucher, 60), note: clean(x.note, 300), by: user || '' };
}
function list({ month = '', type = '', shop = '', q = '' } = {}) {
  let L = all();
  if (/^\d{4}-\d{2}$/.test(month)) L = L.filter((x) => x.date.startsWith(month));
  if (type === 'thu' || type === 'chi') L = L.filter((x) => x.type === type);
  if (shop) L = L.filter((x) => x.shop === shop || (shop === '__common' && !x.shop));
  if (q) { const s = q.toLowerCase(); L = L.filter((x) => [x.content, x.group, x.payer, x.payee, x.voucher, x.note].some((v) => String(v).toLowerCase().includes(s))); }
  L = [...L].sort((a, b) => (b.date + b.created).localeCompare(a.date + a.created));
  const thu = L.filter((x) => x.type === 'thu').reduce((a, x) => a + x.amount, 0);
  const chi = L.filter((x) => x.type === 'chi').reduce((a, x) => a + x.amount, 0);
  const groups = { ...GROUPS };
  all().forEach((x) => { if (x.group && !groups[x.type].includes(x.group)) groups[x.type] = [...groups[x.type], x.group]; });
  return { rows: L, thu, chi, diff: thu - chi, groups };
}
function save(x, user) {
  const L = all();
  const e = normalize(x, user);
  if (x.id) {
    const i = L.findIndex((r) => r.id === x.id);
    if (i < 0) throw new Error('Không tìm thấy phiếu');
    L[i] = { ...L[i], ...e, updated: new Date().toISOString() };
  } else L.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...e, created: new Date().toISOString() });
  store.set(KEY, L);
  return { ok: true };
}
function remove(id) { store.set(KEY, all().filter((x) => x.id !== id)); return { ok: true }; }
function importRows(rows, user) {
  const L = all(); let ok = 0, dup = 0; const errors = [];
  const sig = (x) => [x.type, x.date, x.amount, x.shop, x.group, x.content, x.voucher].join('|');
  const seen = new Set(L.map(sig));
  (rows || []).slice(0, 5000).forEach((r, i) => {
    try {
      const e = normalize(r, user);
      if (seen.has(sig(e))) { dup++; return; } // bỏ dòng trùng phiếu đã có (nhập lại cùng file)
      seen.add(sig(e));
      L.push({ id: Date.now().toString(36) + i.toString(36) + Math.random().toString(36).slice(2, 5), ...e, created: new Date().toISOString() }); ok++;
    } catch (e) { errors.push(`Dòng ${i + 2}: ${e.message}`); }
  });
  store.set(KEY, L);
  return { ok, dup, errors: errors.slice(0, 30) };
}
// cộng theo tháng cho bảng lãi lỗ: phiếu của các shop đang chọn + khoản chung
function monthly(year, shops) {
  const M = Array.from({ length: 12 }, () => ({ thu: 0, chi: 0, ads: 0, pack: 0 }));
  for (const x of all()) {
    if (!x.date.startsWith(String(year))) continue;
    if (x.shop && shops && !shops.includes(x.shop)) continue;
    const m = M[+x.date.slice(5, 7) - 1];
    if (x.type === 'thu') m.thu += x.amount;
    else if (isPack(x.group)) m.pack += x.amount;
    else if (isAds(x.group)) m.ads += x.amount;
    else m.chi += x.amount;
  }
  return M;
}
// tiền nạp quảng cáo tự nhận từ số dư Shopee Ads → phiếu chi nhóm "Quảng cáo" (bỏ qua nếu đã có phiếu gần giống)
function addAutoTopup({ shop, date, amount }) {
  const L = all(); amount = Math.round(amount);
  if (L.some((x) => x.type === 'chi' && x.shop === shop && isAds(x.group) && Math.abs(Date.parse(x.date) - Date.parse(date)) <= 864e5 && Math.abs(x.amount - amount) <= Math.max(1000, amount * 0.02))) return false;
  L.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...normalize({ type: 'chi', date, amount, shop, group: 'Quảng cáo', content: 'Nạp tiền quảng cáo Shopee (tự nhận từ số dư Shopee Ads)', payee: 'Shopee Ads' }, 'tự động'), created: new Date().toISOString() });
  store.set(KEY, L); return true;
}
module.exports = { list, save, remove, importRows, monthly, GROUPS, isAds, isPack, addAutoTopup };
