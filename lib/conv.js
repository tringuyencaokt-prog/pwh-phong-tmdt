'use strict';
// 💬 Hội thoại song ngữ dùng chung nhiều thiết bị: lưu trên máy chủ theo "phòng", mỗi máy tự tải câu mới
const store = require('./store');
const TR = require('./translate');
const EN = { 'vi-VN': 'Vietnamese', 'en-US': 'English', 'zh-CN': 'Chinese (Simplified)', 'ja-JP': 'Japanese', 'ko-KR': 'Korean', 'th-TH': 'Thai', 'hi-IN': 'Hindi', 'en-IN': 'English' };
const roomId = (r) => String(r || 'chung').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24) || 'chung';
const K = (r) => `conv:room:${roomId(r)}`;
const blank = (id) => ({ id, set: { nameA: 'Tôi', nameB: 'Sếp', langA: 'vi-VN', langB: 'en-US' }, turns: [], v: 0 });
const get = (r) => store.get(K(r), null) || blank(roomId(r));
const save = (x) => { x.v = Date.now(); store.set(K(x.id), x); return x; };
const pub = (x, since = 0) => ({ room: x.id, name: x.name || x.id, set: x.set, v: x.v, turns: since ? x.turns.filter((t) => (t.u || t.t) > since) : x.turns.slice(-120), total: x.turns.length });

function load({ room, since }) { const ex = !!store.get(K(room), null); return { ...pub(get(room), Number(since) || 0), exists: ex, fresh: !ex }; }
// danh sách phòng: tên, số câu, lần nói gần nhất
function rooms() {
  return { list: store.keys('conv:room:').map((k) => store.get(k, null)).filter(Boolean).map((x) => ({ id: x.id, name: x.name || x.id, n: x.turns.length, last: x.turns.length ? x.turns[x.turns.length - 1].t : (x.created || x.v || 0), created: x.created || 0, set: x.set }))
    .sort((a, b) => b.last - a.last) };
}
function create({ name, nameA, nameB, langA, langB }) {
  const nm = String(name || '').trim().slice(0, 40); if (!nm) return { error: 'Nhập tên phòng.' };
  let id = roomId(nm.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').replace(/\s+/g, '-'));
  if (store.get(K(id), null)) id = (id.slice(0, 18) + '-' + Math.random().toString(36).slice(2, 6));
  const x = blank(id); x.name = nm; x.created = Date.now();
  if (EN[langA]) x.set.langA = langA; if (EN[langB]) x.set.langB = langB; if (nameA) x.set.nameA = String(nameA).slice(0, 20); if (nameB) x.set.nameB = String(nameB).slice(0, 20);
  save(x); return { room: id, ...rooms() };
}
function remove({ room }) { store.del(K(room)); return rooms(); }
function settings({ room, ...s }) {
  if (!store.get(K(room), null)) return { error: 'Phòng này không còn, hãy chọn hoặc tạo phòng.' };
  const x = get(room); const nm = (v, d) => String(v ?? d).trim().slice(0, 20) || d;
  x.set = { nameA: nm(s.nameA, x.set.nameA), nameB: nm(s.nameB, x.set.nameB), langA: EN[s.langA] ? s.langA : x.set.langA, langB: EN[s.langB] ? s.langB : x.set.langB };
  return pub(save(x));
}
function clear({ room }) { if (!store.get(K(room), null)) return { error: 'Phòng không còn.' }; const x = get(room); x.turns = []; return pub(save(x)); }
// who: 'a' | 'b' | '' (tự nhận theo kết quả dịch)
async function say({ room, who, text, device }) {
  text = String(text || '').trim().slice(0, 2000); if (!text) return { error: 'Chưa có nội dung.' };
  if (!store.get(K(room), null)) return { error: 'Phòng này đã bị xóa, hãy chọn hoặc tạo phòng khác.' };
  let x = get(room); const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const turn = { id, who: who === 'b' ? 'b' : 'a', guess: !who, src: text, out: '', t: Date.now(), u: Date.now(), dev: String(device || '').slice(0, 20) };
  x.turns.push(turn); x.turns = x.turns.slice(-300); save(x);
  const s = x.set; const ctx = x.turns.filter((y) => y.out && y.id !== id).slice(-6).map((y) => ({ who: y.who, text: y.src }));
  const r = await TR.translate({ text, ui: 'en', pair: { a: { name: s.nameA, lang: EN[s.langA] }, b: { name: s.nameB, lang: EN[s.langB] } }, speaker: who === 'a' || who === 'b' ? who : '', context: ctx }).catch((e) => ({ error: e.message }));
  x = get(room); const t = x.turns.find((y) => y.id === id); if (!t) return { error: 'Cuộc hội thoại đã bị xóa.' };
  if (r.error) t.err = r.error;
  else {
    t.out = r.text; t.err = '';
    if (t.guess && r.from) { const f = r.from.toLowerCase(); const k = (c) => EN[c].toLowerCase().split(' ')[0]; t.who = f.includes(k(s.langB)) && !f.includes(k(s.langA)) ? 'b' : 'a'; }
    t.guess = false;
  }
  t.u = Date.now(); save(x);
  return { turn: t };
}
async function retry({ room, id }) {
  const x = get(room); const t = x.turns.find((y) => y.id === id); if (!t) return { error: 'Không thấy câu này.' };
  x.turns = x.turns.filter((y) => y.id !== id); save(x);
  return say({ room, who: t.guess ? '' : t.who, text: t.src, device: t.dev });
}
module.exports = { load, settings, clear, say, retry, roomId, rooms, create, remove };
