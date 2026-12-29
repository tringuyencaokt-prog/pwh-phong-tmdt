#!/usr/bin/env node
'use strict';
// Telegram giả lập để thử tính năng CSKH qua Telegram mà không cần bot thật.
//   node tools/mock-telegram.js        (cổng 4700)
//   app: TELEGRAM_BOT_TOKEN=test TELEGRAM_API=http://localhost:4700
// Giả lập người trong nhóm:
//   /mock/say?text=/ketnoi%20123456          gõ tin trong nhóm
//   /mock/say?text=...&reply_to=<message_id> trả lời (Reply) một tin
//   /mock/press?msg=<message_id>&data=s:abc  bấm nút
//   /mock/msgs                               xem các tin bot đã gửi
const http = require('http');
const PORT = Number(process.env.MOCK_TG_PORT || 4700);
const CHAT = { id: -1001234567, type: 'supergroup', title: 'CSKH Pet\'s Warehouse (thử)' };
const USER = { id: 4242, first_name: 'Boss', last_name: 'Thử', username: 'boss_thu' };
let FLAKY = 0; let MIGRATED = null; // thử lỗi mạng / nâng siêu nhóm
const MSGS = new Map(); let mid = 100; let uid = 1; const Q = []; let waiters = [];
const push = (u) => { u.update_id = uid++; Q.push(u); waiters.forEach((w) => w()); waiters = []; };
const send = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
const ok = (res, result) => send(res, 200, { ok: true, result });

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); const q = Object.fromEntries(u.searchParams);
  let body = ''; for await (const c of req) body += c; body = body ? JSON.parse(body) : {};
  if (u.pathname === '/mock/say') {
    const m = { message_id: ++mid, from: USER, chat: CHAT, date: Math.floor(Date.now() / 1000), text: q.text || '' };
    if (q.reply_to && MSGS.get(Number(q.reply_to))) m.reply_to_message = MSGS.get(Number(q.reply_to));
    push({ message: m }); return ok(res, m);
  }
  if (u.pathname === '/mock/press') {
    const m = MSGS.get(Number(q.msg)); if (!m) return send(res, 404, { ok: false, description: 'không có tin' });
    push({ callback_query: { id: 'cq' + Date.now(), from: USER, message: m, data: q.data } }); return ok(res, true);
  }
  if (u.pathname === '/mock/flaky') { FLAKY = Number(q.n || 1); return ok(res, FLAKY); }
  if (u.pathname === '/mock/migrate') { MIGRATED = { from: CHAT.id }; CHAT.id = -1009999999; return ok(res, CHAT.id); }
  if (u.pathname === '/mock/msgs') return ok(res, [...MSGS.values()].map((m) => ({ id: m.message_id, text: m.text, buttons: (m.reply_markup?.inline_keyboard || []).flat().map((b) => b.callback_data), deleted: !!m.deleted })));
  const mm = u.pathname.match(/^\/bot([^/]+)\/(\w+)$/);
  if (!mm) return send(res, 404, { ok: false, description: 'Not Found' });
  if (mm[1] !== (process.env.MOCK_TG_TOKEN || 'test')) return send(res, 401, { ok: false, error_code: 401, description: 'Unauthorized' });
  const method = mm[2];
  if (FLAKY > 0 && method !== 'getUpdates') { FLAKY--; req.socket.destroy(); return; }
  if (MIGRATED && body.chat_id != null && String(body.chat_id) === String(MIGRATED.from)) return send(res, 400, { ok: false, error_code: 400, description: 'Bad Request: group chat was upgraded to a supergroup chat', parameters: { migrate_to_chat_id: CHAT.id } });
  switch (method) {
    case 'getMe': return ok(res, { id: 777, is_bot: true, first_name: 'PWH CSKH', username: 'pwh_cskh_test_bot' });
    case 'getUpdates': {
      const off = Number(body.offset || 0);
      const take = () => Q.filter((x) => x.update_id >= off);
      if (!take().length) await new Promise((r) => { waiters.push(r); setTimeout(r, Math.min(Number(body.timeout || 0), 3) * 1000); });
      return ok(res, take());
    }
    case 'sendMessage': {
      if (String(body.chat_id) !== String(CHAT.id)) return send(res, 400, { ok: false, error_code: 400, description: 'Bad Request: chat not found' });
      const m = { message_id: ++mid, from: { id: 777, is_bot: true }, chat: CHAT, date: Math.floor(Date.now() / 1000), text: String(body.text || '').replace(/<[^>]+>/g, ''), reply_markup: body.reply_markup };
      MSGS.set(m.message_id, m); return ok(res, m);
    }
    case 'editMessageText': {
      const m = MSGS.get(Number(body.message_id)); if (!m) return send(res, 400, { ok: false, description: 'Bad Request: message to edit not found' });
      const t = String(body.text || '').replace(/<[^>]+>/g, '');
      if (t === m.text && JSON.stringify(body.reply_markup) === JSON.stringify(m.reply_markup)) return send(res, 400, { ok: false, description: 'Bad Request: message is not modified' });
      m.text = t; m.reply_markup = body.reply_markup; return ok(res, m);
    }
    case 'deleteMessage': { const m = MSGS.get(Number(body.message_id)); if (m) m.deleted = true; return ok(res, true); }
    default: return ok(res, true); // setWebhook, deleteWebhook, setMyCommands, answerCallbackQuery, setMessageReaction…
  }
}).listen(PORT, () => console.log(`📨 Telegram giả lập: http://localhost:${PORT}  (token "${process.env.MOCK_TG_TOKEN || 'test'}")`));
