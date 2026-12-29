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
const pub = (x, since = 0) => ({ room: x.id, set: x.set, v: x.v, turns: since ? x.turns.filter((t) => (t.u || t.t) > since) : x.turns.slice(-120), total: x.turns.length });

function load({ room, since }) { return { ...pub(get(room), Number(since) || 0), fresh: !store.get(K(room), null) }; }
function settings({ room, ...s }) {
  const x = get(room); const nm = (v, d) => String(v ?? d).trim().slice(0, 20) || d;
  x.set = { nameA: nm(s.nameA, x.set.nameA), nameB: nm(s.nameB, x.set.nameB), langA: EN[s.langA] ? s.langA : x.set.langA, langB: EN[s.langB] ? s.langB : x.set.langB };
  return pub(save(x));
}
function clear({ room }) { const x = get(room); x.turns = []; return pub(save(x)); }
// who: 'a' | 'b' | '' (tự nhận theo kết quả dịch)
async function say({ room, who, text, device }) {
  text = String(text || '').trim().slice(0, 2000); if (!text) return { error: 'Chưa có nội dung.' };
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
module.exports = { load, settings, clear, say, retry, roomId };
