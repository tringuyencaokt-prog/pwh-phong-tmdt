'use strict';
// 📚 Hỏi đáp CSKH do shop tự điền: AI soạn câu trả lời dựa theo các câu mẫu này.
//  - Nhân viên thêm / sửa / xóa, nhập từ Excel.
//  - Câu đã sửa tay rồi gửi cho khách (Telegram / web) được đưa vào "Đề xuất" để duyệt → học dần.
const crypto = require('crypto');
const store = require('./store');

const KEY = 'cskh:kb';
const all = () => store.get(KEY, []);
const save = (list) => store.set(KEY, list.slice(0, 2000));

// ---- so khớp câu hỏi (không dấu, theo từ + cặp từ) ----
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = new Set('a ah ak ạ da dạ shop oi ơi ban bạn minh mình cho toi tôi em anh chi chị la là co có khong không ko k vay vậy nhe nhé nha voi với cua của thi thì va và nay này do đó the thế nao nào gi gì duoc được'.split(' ').map(norm));
function toks(s) {
  const w = norm(s).split(' ').filter((x) => x && !STOP.has(x));
  const bi = []; for (let i = 0; i < w.length - 1; i++) bi.push(w[i] + '_' + w[i + 1]);
  return new Set([...w, ...bi]);
}
function score(a, b) {
  const wa = [...a].filter((x) => !x.includes('_')), wb = new Set([...b].filter((x) => !x.includes('_')));
  if (!wa.length || !wb.size) return 0;
  const iw = wa.filter((x) => wb.has(x)).length;
  let ib = 0; for (const x of a) if (x.includes('_') && b.has(x)) ib++;
  return Math.min(1, iw / Math.sqrt(wa.length * wb.size) + 0.12 * ib);
}
function match(text, { top = 3, min = 0.4 } = {}) {
  const q = toks(text); if (!q.size) return [];
  return all().filter((x) => x.status !== 'suggest')
    .map((x) => ({ ...x, score: Math.max(score(q, toks(x.q)), 0.85 * score(q, toks(x.q + ' ' + (x.tags || '')))) }))
    .filter((x) => x.score >= min).sort((a, b) => b.score - a.score).slice(0, top);
}
function used(ids) {
  if (!ids.length) return;
  const list = all(); let ch = false;
  list.forEach((x) => { if (ids.includes(x.id)) { x.uses = (x.uses || 0) + 1; x.lastUsed = Date.now(); ch = true; } });
  if (ch) save(list);
}

// ---- thêm / sửa / xóa ----
const clean = (s, n) => String(s || '').replace(/\r/g, '').trim().slice(0, n);
function upsert({ id, q, a, tags = '', status }, by = '') {
  q = clean(q, 500); a = clean(a, 1500); tags = clean(tags, 120);
  if (!q || !a) throw new Error('Cần nhập cả câu hỏi và câu trả lời');
  const list = all(); const now = Date.now();
  const cur = id && list.find((x) => x.id === id);
  if (cur) Object.assign(cur, { q, a, tags, status: status || (cur.status === 'suggest' ? 'on' : cur.status || 'on'), by: by || cur.by, at: now });
  else list.unshift({ id: crypto.randomBytes(5).toString('hex'), q, a, tags, status: status || 'on', by, at: now, uses: 0 });
  save(list);
  return { ok: true, list: all() };
}
function remove(id) { save(all().filter((x) => x.id !== id)); return { ok: true, list: all() }; }
function importRows(rows, by = '') {
  const list = all(); const seen = new Set(list.map((x) => norm(x.q)));
  let n = 0, dup = 0;
  for (const r of (rows || []).slice(0, 2000)) {
    const q = clean(r.q, 500), a = clean(r.a, 1500); if (!q || !a) continue;
    if (seen.has(norm(q))) { dup++; continue; }
    seen.add(norm(q)); list.push({ id: crypto.randomBytes(5).toString('hex'), q, a, tags: clean(r.tags, 120), status: 'on', by, at: Date.now(), uses: 0 }); n++;
  }
  save(list);
  return { ok: true, added: n, dup, list: all() };
}
// câu nhân viên sửa tay rồi gửi → đề xuất học (không trùng câu đã có)
function suggest(q, a, by = '') {
  q = clean(q, 500); a = clean(a, 1500);
  if (!q || !a || q.length < 4 || /^\[.*\]$/.test(q)) return null;
  const list = all();
  if (list.some((x) => norm(x.q) === norm(q) && norm(x.a) === norm(a))) return null;
  const best = match(q, { top: 1, min: 0.9 })[0];
  if (best && norm(best.a) === norm(a)) return null;
  const x = { id: crypto.randomBytes(5).toString('hex'), q, a, tags: '', status: 'suggest', by, at: Date.now(), uses: 0 };
  list.unshift(x);
  // giữ tối đa 200 đề xuất
  let s = 0; save(list.filter((y) => y.status !== 'suggest' || ++s <= 200));
  return x;
}
function list() {
  const L = all();
  return { list: L, total: L.filter((x) => x.status !== 'suggest').length, suggest: L.filter((x) => x.status === 'suggest').length };
}
// đưa vào lời nhắc cho AI
function promptBlock(text) {
  const m = match(text, { top: 4 });
  if (!m.length) return { block: '', ids: [], best: null, matches: [] };
  return {
    block: `\n\nCÂU HỎI – TRẢ LỜI MẪU DO SHOP SOẠN (ưu tiên dùng đúng thông tin, chính sách trong đây; diễn đạt lại cho hợp câu khách hỏi, không bịa thêm):\n${m.map((x, i) => `${i + 1}. Hỏi: ${x.q}\n   Đáp: ${x.a}`).join('\n')}`,
    ids: m.map((x) => x.id), best: m[0], matches: m,
  };
}
module.exports = { list, upsert, remove, importRows, suggest, match, used, promptBlock };
