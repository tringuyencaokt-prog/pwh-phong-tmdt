'use strict';
// 🏷 Thẻ (name tag) cho cuộc trò chuyện CSKH — giống "Gắn thẻ" của Salework Chat.
// cskh:tagdefs = [{ id, name, color }], cskh:convtags = { "<shop>|<conv id>": [tag id…] }
const crypto = require('crypto');
const store = require('./store');

const COLORS = ['#a855f7', '#ef4444', '#f97316', '#e11d48', '#2563eb', '#ea580c', '#15803d', '#dc2626', '#0891b2', '#16a34a', '#db2777', '#4f46e5', '#ca8a04', '#64748b'];
const DEFAULTS = [
  ['ĐỔI SP', '#a855f7'], ['Xuất HĐ VAT', '#ef4444'], ['KHÁCH SỈ', '#f97316'], ['GIAO THIẾU', '#e11d48'], ['Vấn đề giao hàng', '#2563eb'], ['Tặng thiếu quà', '#ea580c'],
  ['CHỜ HÀNG AW', '#15803d'], ['SP lỗi', '#dc2626'], ['KH chờ Sỉ Colab', '#2563eb'], ['FBS', '#ef4444'], ['CHỜ HÀNG', '#0891b2'], ['cung cấp thông tin', '#2563eb'],
  ['ĐÁNH GIÁ XẤU', '#f97316'], ['HẾT HÀNG', '#2563eb'], ['KOL', '#db2777'], ['DONE', '#0891b2'], ['Chưa trả lời', '#dc2626'], ['ĐẶT ĐƠN ĐỔI HÀNG', '#16a34a'],
  ['push thanh toán', '#db2777'], ['NV mới', '#dc2626'], ['giao bù lần sau', '#dc2626'], ['Sai giá', '#dc2626'],
];
const defs = () => {
  let d = store.get('cskh:tagdefs');
  if (!d) { d = DEFAULTS.map(([name, color], i) => ({ id: 't' + (i + 1), name, color })); store.set('cskh:tagdefs', d); }
  return d;
};
const conv = () => store.get('cskh:convtags', {});
const all = () => ({ defs: defs(), conv: conv(), colors: COLORS });

function set({ shop, id, tags }) {
  if (!id) return { error: 'Thiếu cuộc trò chuyện' };
  const ok = new Set(defs().map((x) => x.id)); const k = `${shop || ''}|${id}`; const M = conv();
  const T = [...new Set((tags || []).map(String))].filter((x) => ok.has(x));
  if (T.length) M[k] = T; else delete M[k];
  store.set('cskh:convtags', M); return { ok: true, key: k, tags: T };
}
function saveDef({ id, name, color }) {
  name = String(name || '').trim().slice(0, 40); if (!name) return { error: 'Nhập tên thẻ' };
  color = /^#[0-9a-f]{6}$/i.test(String(color || '')) ? color : COLORS[0];
  const D = defs();
  if (D.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) return { error: 'Đã có thẻ cùng tên' };
  if (id) { const x = D.find((y) => y.id === id); if (!x) return { error: 'Không tìm thấy thẻ' }; x.name = name; x.color = color; }
  else D.push({ id: 't' + crypto.randomBytes(4).toString('hex'), name, color });
  store.set('cskh:tagdefs', D); return all();
}
function removeDef({ id }) {
  const D = defs().filter((x) => x.id !== id); store.set('cskh:tagdefs', D);
  const M = conv(); for (const k of Object.keys(M)) { M[k] = M[k].filter((t) => t !== id); if (!M[k].length) delete M[k]; } store.set('cskh:convtags', M);
  return all();
}
function reorder({ ids }) {
  const D = defs(); const pos = new Map((ids || []).map((x, i) => [x, i]));
  D.sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9)); store.set('cskh:tagdefs', D); return all();
}
module.exports = { all, set, saveDef, removeDef, reorder };
