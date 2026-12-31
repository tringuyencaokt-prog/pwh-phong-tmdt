'use strict';
// 📨 CSKH qua Telegram
//  - Tin nhắn Shopee mới / đánh giá mới → báo vào NHÓM Telegram (chủ nhóm tự thêm người khác vào nhóm).
//  - Mỗi tin có câu trả lời do AI soạn sẵn + nút: ✅ Gửi · ✏️ Sửa · 🔄 Viết lại · ⏭ Bỏ qua.
//  - Không tự gửi cho khách: chỉ gửi khi có người bấm ✅ Gửi.
// Cấu hình: TELEGRAM_BOT_TOKEN (lấy từ @BotFather). Trên Render dùng webhook (đánh thức app khi bấm nút),
// chạy trên máy thì tự hỏi Telegram (long polling). TELEGRAM_API chỉ dùng khi thử với Telegram giả lập.
const crypto = require('crypto');
const https = require('https');
const http = require('http');
// Render hay bị treo khi đi IPv6 tới Telegram (ETIMEDOUT) → ưu tiên IPv4
try { require('dns').setDefaultResultOrder('ipv4first'); } catch (e) { /* Node cũ */ }
const store = require('./store');
const SP = require('./shopee');
const D = require('./data');
const BRAND = require('../config/brand');

const TZ = 7 * 3600e3;
const API = () => String(process.env.TELEGRAM_API || 'https://api.telegram.org').replace(/\/+$/, '');
const TOKEN = () => String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
const configured = () => !!TOKEN();
const PUBLIC = () => String(process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, '');
const SECRET = () => crypto.createHash('sha256').update(TOKEN() + '|' + (process.env.SESSION_SECRET || 'pwh')).digest('hex').slice(0, 40);
const ST = { me: null, mode: '', err: '', errAt: 0, offset: 0, started: false, scanning: false, lastScan: 0, sent: 0 };
const LOCK = new Set();
const EDITING = new Map(); // người vừa bấm ✏️ Sửa → việc đang sửa (10 phút)
const UPD = ['message', 'callback_query'];

// ---------- lưu trữ ----------
const S = () => ({ chats: true, reviews: 'all', remindMin: 30, autoMin: 50, autoSend: true, autoReviews: false, sendOnEdit: true, ...store.get('telegram:settings', {}) });
const saveS = (patch) => store.set('telegram:settings', { ...S(), ...patch });
const TK = () => store.get('telegram:tickets', {});
function saveT(t) {
  const all = TK(); all[t.id] = t;
  const ids = Object.keys(all);
  if (ids.length > 400) ids.sort((a, b) => (all[a].ts || 0) - (all[b].ts || 0)).slice(0, ids.length - 400).forEach((id) => delete all[id]);
  store.set('telegram:tickets', all);
}
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cut = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const hhmm = (ms) => new Date(ms + TZ).toISOString().slice(11, 16);
const who = (u) => [u?.first_name, u?.last_name].filter(Boolean).join(' ') || (u?.username ? '@' + u.username : 'ai đó');
const shopName = (id) => { const s = SP.shops()[id]; return s?.name || String(id || ''); };
const CS = () => require('./cskh'); // nạp muộn để tránh vòng lặp require

// ---------- gọi Telegram ----------
// gọi HTTP bằng IPv4, có hạn giờ (fetch của Node không ép được IPv4)
function postJson(url, body, timeout) {
  return new Promise((ok, fail) => {
    const u = new URL(url); const data = Buffer.from(JSON.stringify(body || {}));
    const req = (u.protocol === 'https:' ? https : http).request({ hostname: u.hostname, port: u.port || undefined, path: u.pathname + u.search, method: 'POST', family: 4, headers: { 'content-type': 'application/json', 'content-length': data.length } }, (res) => {
      let buf = ''; res.setEncoding('utf8'); res.on('data', (c) => { buf += c; });
      res.on('end', () => { let json = {}; try { json = JSON.parse(buf || '{}'); } catch (e) { /* bỏ qua */ } ok({ status: res.statusCode, json }); });
    });
    req.setTimeout(timeout, () => req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
    req.on('error', (e) => fail(Object.assign(new Error(e.message), { cause: { code: e.code } })));
    req.end(data);
  });
}
async function tg(method, body = {}, tries = 3) {
  for (let i = 1; ; i++) {
    let r, j;
    try {
      r = await postJson(`${API()}/bot${TOKEN()}/${method}`, body, method === 'getUpdates' ? 40e3 : 15e3);
      j = r.json;
    } catch (e) {
      // lỗi mạng (Render ↔ Telegram chập chờn): thử lại, chờ lâu dần
      const why = e.cause?.code || e.cause?.message || e.name || '';
      if (i < tries) { await new Promise((ok) => setTimeout(ok, 1200 * i)); continue; }
      const err = new Error(`Không gọi được Telegram (${method}${why ? ': ' + why : ''})`); err.net = true; throw err;
    }
    if (j.ok) return j.result;
    // nhóm thường được Telegram nâng lên siêu nhóm → đổi mã nhóm, cập nhật rồi gửi lại
    const mig = j.parameters?.migrate_to_chat_id;
    if (mig && body.chat_id != null && String(body.chat_id) === String(S().chatId)) { saveS({ chatId: String(mig) }); body = { ...body, chat_id: String(mig) }; continue; }
    if (j.error_code === 429 && i < tries) { await new Promise((ok) => setTimeout(ok, ((j.parameters?.retry_after || 2) + 0.5) * 1000)); continue; }
    const e = new Error(`${method}: ${j.description || `Telegram lỗi ${r.status}`}`); e.code = j.error_code; throw e;
  }
}
const note = (e) => { ST.err = e.message || String(e); ST.errAt = Date.now(); ST.errs = [{ at: Date.now(), msg: ST.err }, ...(ST.errs || [])].slice(0, 10); console.error('[telegram]', ST.err); };
const say = (text, extra = {}) => tg('sendMessage', { chat_id: S().chatId, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });

// ---------- hiển thị 1 việc (ticket) ----------
function view(t) {
  const head = t.kind === 'review'
    ? `${'⭐'.repeat(Math.max(1, Math.min(5, t.stars || 0)))} <b>Đánh giá ${t.stars} sao</b> · ${esc(shopName(t.shop))}`
    : t.case === 'ai_cant' ? `⚠️ <b>AI Shopee không trả lời được</b> · ${esc(shopName(t.shop))}` : t.case === 'handover' ? `🙋 <b>Khách bấm "Chat với Người bán"</b> · ${esc(shopName(t.shop))}` : `💬 <b>Tin nhắn mới</b> · ${esc(shopName(t.shop))}`;
  const lines = [head, `👤 <b>${esc(t.name || 'Khách')}</b>${t.order ? ` · đơn <code>${esc(t.order)}</code>` : ''} · ${hhmm(t.msgTs || t.ts)}`];
  if (t.kind === 'chat' && CASES[t.case]) lines.push(`📋 <i>${CASES[t.case]}</i>`);
  if (t.lines && t.lines.length > 1) lines.push('🗨 <b>Khách nhắn:</b>', ...t.lines.map((x) => `• <i>${esc(cut(x, 300))}</i>`));
  else lines.push(`🗨 <i>${esc(cut(t.text || (t.lines || [])[0] || (t.kind === 'review' ? '(không viết nhận xét)' : '(tin nhắn không phải chữ)'), 900))}</i>`);
  if (t.products?.length) {
    lines.push(`🛍 <b>Khách hỏi ${t.products.length > 1 ? t.products.length + ' sản phẩm' : 'sản phẩm'}:</b>`);
    t.products.forEach((p) => lines.push(`• <a href="${esc(p.url)}">${esc(cut(p.name, 140))}</a> — <b>${p.priceMax && p.priceMax !== p.price ? `${fmtVnd(p.price)} – ${fmtVnd(p.priceMax)}` : fmtVnd(p.price)}</b> · tồn ${Number(p.stock || 0).toLocaleString('vi-VN')}${p.models ? ` · ${p.models} phân loại` : ''}${p.sku ? ` · <code>${esc(p.sku)}</code>` : ''}${p.pick?.name ? `\n   ↳ khách chọn: <b>${esc(p.pick.name)}</b>${p.pick.stock != null ? ` · tồn ${Number(p.pick.stock).toLocaleString('vi-VN')}` : ''}${p.pick.price ? ` · ${fmtVnd(p.pick.price)}` : ''}` : ''}`));
  }
  lines.push('');
  if (t.status === 'sent') lines.push(`✅ <b>${t.auto ? 'Đã tự gửi' : 'Đã gửi'}</b> · ${esc(t.by)} · ${hhmm(t.at)}`, esc(cut(t.draft, 1500)));
  else if (t.status === 'skipped') lines.push(`⏭ <b>Bỏ qua</b> · ${esc(t.by)} · ${hhmm(t.at)}`);
  else if (t.status === 'elsewhere') lines.push('✔ <b>Đã được trả lời</b> trên Shopee / web');
  else if (t.status === 'aidone') lines.push('🤖 <b>AI Shopee đã tự trả lời khách</b> · không cần phản hồi riêng');
  else if (t.status === 'merged') lines.push('↪ Khách nhắn thêm, xem tin mới bên dưới');
  else {
    lines.push(`🐶 <b>${t.edited ? `Nội dung đã sửa (${esc(t.editedBy)})` : t.ai ? 'AI soạn sẵn' : t.tpl === 'stock' ? 'Mẫu báo còn hàng' : 'Câu trả lời mẫu'}:</b>`, esc(cut(t.draft, 1500)));
    if (t.kb?.length) lines.push(`<i>📚 Theo hỏi đáp mẫu: ${t.kb.map((k) => esc(cut(k.q, 60))).join(' · ')}</i>`);
    if (t.status === 'open' && autoOf(t)) lines.push(`<i>🤖 Tự gửi lúc ${hhmm(autoAt(t))} nếu chưa ai xử lý</i>`);
    else if (t.case === 'ai_cant' && t.status === 'open') lines.push('<i>⏸ Không tự gửi: cần người xem trên Shopee trước</i>');
    else if (t.noAuto) lines.push(`<i>⏸ Không tự gửi (${esc(t.noAutoBy || '')})</i>`);
    if (t.rewrites) lines.push(`<i>🔄 Viết lại lần ${t.rewrites} · ${hhmm(t.rewrittenAt)}</i>`);
    if (t.aiNote) lines.push(`⚠️ ${esc(t.aiNote)}`);
    if (t.err) lines.push('', `⚠️ Gửi chưa được: ${esc(cut(t.err, 200))}`);
    lines.push('', `<i>Bấm ✅ Gửi để gửi câu này, ✏️ Sửa${S().sendOnEdit !== false ? ' (sửa xong tự gửi)' : ' rồi gửi'}, hoặc ⏭ Bỏ qua nếu không cần trả lời.</i>`);
  }
  const open = !['sent', 'skipped', 'elsewhere', 'merged', 'aidone'].includes(t.status);
  const kb = open ? { inline_keyboard: [[{ text: '✅ Gửi', callback_data: 's:' + t.id }, { text: '✏️ Sửa', callback_data: 'e:' + t.id }], [{ text: '🔄 Viết lại', callback_data: 'r:' + t.id }, { text: '⏭ Bỏ qua', callback_data: 'x:' + t.id }]] } : { inline_keyboard: [] };
  return { text: lines.join('\n'), reply_markup: kb };
}
async function post(t) {
  const v = view(t);
  const m = await say(v.text, { reply_markup: v.reply_markup });
  t.msgId = m.message_id; saveT(t);
}
async function redraw(t) {
  if (!t.msgId) return post(t);
  const v = view(t);
  try { await tg('editMessageText', { chat_id: S().chatId, message_id: t.msgId, text: v.text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: v.reply_markup }); }
  catch (e) { if (!/not modified/i.test(e.message)) throw e; }
}

// ---------- soạn câu trả lời ----------
async function draftFor(t, history = [], { rewrite = false } = {}) {
  // chữ khách thật sự nhắn (bỏ các dòng [gửi sản phẩm], [gửi ảnh]… — tin cũ chưa có custText)
  const said = t.custText != null ? t.custText : String(t.text || '').split('\n').filter((l) => !/^\[.*\]$/.test(l.trim())).join('\n');
  const before = t.draft;
  try {
    const d = await CS().draft(t.kind === 'review'
      ? { kind: 'review', text: t.text, stars: t.stars, product: t.product || '' }
      : { kind: 'chat', text: said || (rewrite && t.products?.length ? 'Khách chỉ gửi thẻ sản phẩm, chưa nhắn gì thêm. Hãy báo còn hàng / hết hàng theo thông tin bên dưới và hỏi khách có cần tư vấn không, viết khác câu mẫu.' : ''), history, products: rewrite ? (t.products || []).map((p) => ({ ...p })) : (t.products || []), forceAi: rewrite });
    t.draft = d.text; t.ai = !!d.ai; t.tpl = d.template || ''; t.kb = (d.kb || []).slice(0, 2);
    t.aiNote = rewrite && !d.ai ? `AI chưa soạn lại được${d.note ? ` (${cut(d.note, 80)})` : ''}, đang dùng câu mẫu` : '';
    if (d.note) note(new Error('AI: ' + d.note));
  } catch (e) { t.draft = `Dạ ${BRAND.name} chào bạn ạ 🐾 Shop đã nhận được tin nhắn, shop kiểm tra và phản hồi bạn ngay nhé!`; t.ai = false; t.aiNote = rewrite ? 'AI chưa soạn lại được, đang dùng câu mẫu' : ''; note(e); }
  if (rewrite) { t.rewrites = (t.rewrites || 0) + 1; t.rewrittenAt = Date.now(); if (t.draft === before && !t.aiNote) t.aiNote = 'AI soạn lại giống câu cũ'; }
}
const newId = () => crypto.randomBytes(5).toString('hex');
// Cách xử lý theo trường hợp (bảng của Pet's Warehouse)
const CASES = {
  direct: 'Khách nhắn tin / gửi sticker trực tiếp → cần phản hồi',
  handover: 'Khách bấm "Chat với Người bán" và gửi yêu cầu → cần phản hồi',
  ai_cant: 'AI Shopee báo không trả lời được, khách chưa nhắn tiếp → mở Shopee kiểm tra trạng thái "Chờ phản hồi"; còn chờ thì trả lời',
};

const fmtVnd = (n) => (Number(n) || 0).toLocaleString('vi-VN') + 'đ';
async function chatTicket(shopId, c) {
  const t = { id: newId(), kind: 'chat', shop: shopId, conv: c.id, to_id: c.to_id, name: c.name, text: c.last, msgTs: (c.ts || Date.now() + TZ) - TZ, ts: Date.now(), status: 'open' };
  let hist = [];
  try { hist = (await SP.chatMessages(shopId, c.id, c.to_id, { markRead: false })).messages || []; } catch (e) { note(new Error('Đọc hội thoại lỗi: ' + e.message)); }
  // các tin khách gửi liên tiếp từ lần shop trả lời gần nhất (tối đa 6)
  // bỏ qua tin tự động (chào khách, ngoài giờ): không phải khách nhắn, cũng không phải shop đã trả lời
  const burst = []; for (let k = hist.length - 1; k >= 0; k--) { const m = hist[k]; if (m.auto || m.sys) continue; if (m.fromShop) break; burst.unshift(m); } // bỏ qua tin tự động + tin hệ thống (thông báo đơn, voucher)
  const last = burst.slice(-6);
  // phân loại theo bảng xử lý của shop
  t.case = c.ai === 'cant' ? 'ai_cant' : (c.ai === 'handover' || last.some((m) => m.bundle)) ? 'handover' : 'direct';
  if (t.case === 'ai_cant' && !last.length) t.text = '(Câu khách hỏi Trợ lý AI nằm trong Shopee, mở Shopee Chat để xem)';
  if (t.case === 'direct' && hist.length && !last.length) return null; // chỉ có tin tự động, khách chưa thật sự nhắn gì
  if (last.length) {
    t.lines = last.flatMap((m) => m.bundle ? String(m.text || '').split('\n').filter(Boolean).map((x) => '(đã hỏi AI Shopee) ' + x) : [m.text || (m.sticker ? '[sticker]' : m.items?.length ? '[gửi sản phẩm]' : m.image ? '[gửi ảnh]' : m.order ? `[đơn ${m.order}]` : m.type ? `[${m.type}]` : '')]).filter(Boolean);
    t.custText = last.map((m) => m.text).filter(Boolean).join('\n');
    t.text = t.custText || t.lines.join('\n') || c.last;
    t.order = (last.find((m) => m.order) || {}).order || '';
    t.custImages = last.map((m) => m.image).filter(Boolean).slice(0, 3);
    const ids = [...new Set(last.flatMap((m) => m.items || []))];
    const picks = last.flatMap((m) => m.picks || []);
    if (ids.length) t.products = (await SP.itemInfo(shopId, ids)).slice(0, 4).map(({ id, name, sku, image, url, price, priceMax, stock, models, modelList }) => {
      const pk = picks.find((x) => x.item === id && (x.model || x.modelName));
      const md = pk && (modelList || []).find((m) => (pk.model && m.id === pk.model) || (pk.modelName && m.name === pk.modelName));
      return { id, name, sku, image, url, price, priceMax, stock, models, pick: pk ? { name: (md && md.name) || pk.modelName, stock: md ? md.stock : null, price: md ? md.price : null } : null };
    });
  }
  await draftFor(t, hist);
  await post(t);
  sendPhotos(t).catch(note);
  return t;
}
// ảnh sản phẩm khách hỏi + ảnh khách gửi, trả lời ngay dưới tin báo
async function sendPhotos(t) {
  const media = [];
  (t.products || []).forEach((p) => { if (p.image) media.push({ type: 'photo', media: p.image, caption: `🛍 ${cut(p.name, 120)} — ${fmtVnd(p.price)}` }); });
  (t.custImages || []).forEach((u) => media.push({ type: 'photo', media: u, caption: `📷 Ảnh khách gửi · ${cut(t.name, 40)}` }));
  if (!media.length || !t.msgId) return;
  const extra = { chat_id: S().chatId, reply_to_message_id: t.msgId, allow_sending_without_reply: true };
  if (media.length === 1) await tg('sendPhoto', { ...extra, photo: media[0].media, caption: media[0].caption }, 2);
  else await tg('sendMediaGroup', { ...extra, media: media.slice(0, 10) }, 2);
}
async function reviewTicket(c) {
  const t = { id: newId(), kind: 'review', shop: c.shop, review: c.id, name: c.buyer, text: c.text, stars: c.stars, order: c.order_sn, msgTs: c.ts - TZ, ts: Date.now(), status: 'open' };
  await draftFor(t);
  await post(t);
  return t;
}

// ---------- quét tin mới (chạy nền) ----------
const SYS_LAST = new Set(['notification', 'voucher']); // tin Shopee tự gửi trong khung chat
async function scanChats() {
  const seenRaw = store.get('telegram:seen', null);
  const first = !seenRaw; const seen = seenRaw || {};
  const open = Object.values(TK()).filter((t) => t.kind === 'chat' && t.status === 'open');
  let made = 0; let okAny = false; let checks = 0; const c0 = { ...seen }; // mốc trước lượt này
  for (const shopId of Object.keys(SP.shops())) {
    let r; try { r = await SP.chatList(shopId, { type: 'all' }); okAny = true; } catch (e) { continue; }
    for (const c of r.conversations || []) {
      const key = shopId + ':' + c.id; const ts = c.ts || 0;
      const mine = open.find((t) => t.shop === shopId && t.conv === c.id);
      if (c.ai === 'replied') { // AI Shopee đã tự trả lời → không cần phản hồi riêng
        if (mine) { mine.status = 'aidone'; mine.at = Date.now(); saveT(mine); await redraw(mine).catch(note); }
        seen[key] = Math.max(seen[key] || 0, ts); continue;
      }
      // tin cuối là thông báo / voucher do Shopee tự gửi, hoặc khách còn tin chưa đọc → xem khách có nhắn mà shop chưa trả lời không
      if (c.lastFromShop && !first && ts > (seen[key] || 0) && (SYS_LAST.has(c.lastType) || c.unread > 0) && checks < 10) {
        checks++;
        let hist = []; try { hist = (await SP.chatMessages(shopId, c.id, c.to_id, { markRead: false })).messages || []; } catch (e) { hist = []; }
        const lb = [...hist].reverse().find((m) => !m.fromShop && !m.auto && !m.sys);
        const ls = [...hist].reverse().find((m) => m.fromShop && !m.auto && !m.sys);
        if (lb && (!ls || (lb.ts || 0) > (ls.ts || 0))) {
          const bts = lb.ts || ts; seen[key] = ts;
          if (mine) continue; // đã có thẻ đang chờ cho khách này
          if (bts <= (c0[key] || 0) || made >= 8) continue;
          try { if (await chatTicket(shopId, { ...c, ts: bts, last: lb.text || c.last, lastFromShop: false })) made++; } catch (e) { note(e); seen[key] = 0; }
          continue;
        }
      }
      if (c.lastFromShop) {
        if (mine && ts > (mine.sentAt || 0) + 1000 && !SYS_LAST.has(c.lastType)) { mine.status = 'elsewhere'; saveT(mine); await redraw(mine).catch(note); }
        seen[key] = Math.max(seen[key] || 0, ts); continue;
      }
      if (first || ts <= (seen[key] || 0)) { seen[key] = Math.max(seen[key] || 0, ts); continue; }
      seen[key] = ts;
      if (made >= 8) continue; // mỗi lượt tối đa 8 tin, lượt sau báo tiếp
      if (mine) { mine.status = 'merged'; saveT(mine); await redraw(mine).catch(note); }
      try { if (await chatTicket(shopId, c)) made++; } catch (e) { note(e); seen[key] = 0; }
    }
  }
  if (okAny || !first) store.set('telegram:seen', seen); // lần đầu mà chưa đọc được danh sách chat: chưa lấy mốc
  return made;
}
async function scanReviews({ backlog = 0 } = {}) {
  const mode = S().reviews || 'all';
  if (mode === 'off' && !backlog) return 0;
  const rs = store.get('telegram:rseen', null); const first = !rs; const seen = new Set(rs || []);
  const all = [];
  for (const id of Object.keys(SP.shops())) all.push(...Object.values(store.get(`shopee:comments:${id}`, {})));
  all.sort((a, b) => b.ts - a.ts);
  if (first && !backlog && !all.length) return 0; // chưa tải đánh giá xong: chưa lấy mốc, tránh báo dồn sau đó
  const want = (c) => !c.reply && (mode !== 'bad' || c.stars <= 3);
  let made = 0;
  for (const c of all) {
    if (backlog) {
      if (made >= backlog) break;
      const has = Object.values(TK()).some((t) => t.kind === 'review' && t.review === c.id && ['open', 'sent'].includes(t.status));
      if (has || !want(c)) continue;
    } else {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      if (first || !want(c) || made >= 8) continue;
    }
    seen.add(c.id);
    try { await reviewTicket(c); made++; } catch (e) { note(e); }
  }
  store.set('telegram:rseen', [...seen].slice(-3000));
  return made;
}
// ⏰ nhắc lại sau X phút chưa ai trả lời · 🤖 tự gửi câu soạn sẵn sau Y phút
const MIN = () => Number(process.env.TELEGRAM_MINUTE_MS) || 60e3; // chỉ đổi khi thử nghiệm
const autoOf = (t) => { const s = S(); return t.case !== 'ai_cant' && s.autoSend !== false && Number(s.autoMin) > 0 && !t.noAuto && (t.kind === 'chat' || s.autoReviews) && (t.autoFail || 0) < 3; };
const autoAt = (t) => (t.msgTs || t.ts) + Number(S().autoMin) * MIN();
async function timers() {
  const s = S(); const now = Date.now(); const remind = Number(s.remindMin) || 0; const auto = Number(s.autoMin) || 0;
  for (const t of Object.values(TK())) {
    if (t.status !== 'open') continue;
    const age = now - (t.msgTs || t.ts);
    if (age > 24 * 3600e3) continue; // tin quá 1 ngày: không tự xử lý nữa
    if (autoOf(t) && age >= auto * MIN()) {
      if (LOCK.has(t.id)) continue; LOCK.add(t.id);
      try {
        await doSend(t, { first_name: '🤖 Tự động' }); t.auto = true; saveT(t); await redraw(t).catch(note);
        await say(`🤖 <b>Đã tự gửi tin</b> cho <b>${esc(t.name || 'khách')}</b> vì ${auto} phút chưa ai xử lý · ${hhmm(t.at)}\n<i>${esc(cut(t.draft, 160))}</i>`, { reply_to_message_id: t.msgId, allow_sending_without_reply: true }).catch(note);
      } catch (e) { t.err = 'Tự gửi lỗi: ' + e.message; t.autoFail = (t.autoFail || 0) + 1; saveT(t); await redraw(t).catch(note); note(e); }
      finally { LOCK.delete(t.id); }
      continue;
    }
    if (remind > 0 && age >= remind * MIN() && !t.reminded) {
      t.reminded = now; saveT(t);
      const left = Math.max(1, Math.round((autoAt(t) - now) / MIN()));
      await say(`⏰ <b>${esc(t.name || 'Khách')}</b> đã chờ ${Math.round(age / MIN())} phút chưa được trả lời.${autoOf(t) ? ` Nếu vẫn chưa ai xử lý, bot <b>tự gửi</b> câu soạn sẵn sau ${left} phút.` : ''}`,
        { reply_to_message_id: t.msgId, allow_sending_without_reply: true, reply_markup: autoOf(t) ? { inline_keyboard: [[{ text: '⏸ Không tự gửi tin này', callback_data: 'n:' + t.id }]] } : undefined }).catch(note);
    }
  }
}
async function scan() {
  if (!configured() || !S().chatId || !D.isLive() || ST.scanning) return;
  ST.scanning = true;
  try {
    if (S().chats !== false && SP.CHAT.allowed !== false) await scanChats();
    await scanReviews();
    await timers();
    ST.lastScan = Date.now();
  } catch (e) { note(e); } finally { ST.scanning = false; }
}

// ---------- xử lý bấm nút / tin trong nhóm ----------
async function doSend(t, from) {
  if (t.kind === 'review') await CS().replyReview({ shop: t.shop, id: t.review, text: t.draft });
  else await CS().send({ shop: t.shop, id: t.conv, to_id: t.to_id, text: t.draft });
  t.status = 'sent'; t.by = who(from); t.at = Date.now(); t.sentAt = Date.now() + TZ; delete t.err; saveT(t); ST.sent++;
}
// báo trong nhóm là đã gửi (giữ lại làm nhật ký)
const sentNote = (t, extra = '') => say(`✅ <b>Đã gửi tin</b> cho <b>${esc(t.name || 'khách')}</b> · ${esc(t.by || '')} · ${hhmm(t.at || Date.now())}${extra}\n<i>${esc(cut(t.draft, 160))}</i>`, { reply_to_message_id: t.msgId, allow_sending_without_reply: true, disable_notification: true }).catch(note);
const skipNote = (t) => { const said = String(t.custText || t.text || '').replace(/^\[.*\]$/gm, '').trim(); return say(`⏭ <b>Đã bỏ qua tin</b> của <b>${esc(t.name || 'khách')}</b> · ${esc(t.by || '')} · ${hhmm(t.at || Date.now())}\n<i>Không gửi trả lời, bot không nhắc và không tự gửi tin này nữa.</i>${said ? `\n🗨 <i>${esc(cut(said, 160))}</i>` : ''}`, { reply_to_message_id: t.msgId, allow_sending_without_reply: true, disable_notification: true }).catch(note); };
async function onCallback(cq) {
  const ans = (text, alert = false) => tg('answerCallbackQuery', { callback_query_id: cq.id, text, show_alert: alert }).catch(() => {});
  if (String(cq.message?.chat?.id) !== String(S().chatId)) return ans('Nhóm này chưa được kết nối với Phòng TMĐT', true);
  const [act, id] = String(cq.data || '').split(':');
  const t = TK()[id];
  if (!t) return ans('Tin này đã cũ, không còn xử lý được');
  if (t.status === 'sent') return ans(`Đã gửi rồi (${t.by})`);
  if (['skipped', 'elsewhere', 'merged', 'aidone'].includes(t.status)) return ans('Tin này đã xong');
  if (act === 's') {
    if (LOCK.has(id)) return ans('Đang gửi…');
    LOCK.add(id);
    try { await doSend(t, cq.from); await redraw(t).catch(note); sentNote(t); return ans('✅ Đã gửi cho khách'); }
    catch (e) { t.err = e.message; saveT(t); await redraw(t).catch(note); return ans('Gửi lỗi: ' + cut(e.message, 150), true); }
    finally { LOCK.delete(id); }
  }
  if (act === 'e') {
    const p = await tg('sendMessage', { chat_id: S().chatId, reply_to_message_id: t.msgId, text: `✏️ ${who(cq.from)}: trả lời (Reply) tin này bằng nội dung muốn gửi cho ${t.name || 'khách'}.${S().sendOnEdit !== false ? ' Gửi xong là bot gửi luôn cho khách.' : ''}`, reply_markup: { force_reply: true, input_field_placeholder: 'Nội dung gửi khách…' } });
    t.promptId = p.message_id; saveT(t); EDITING.set(String(cq.from?.id), { id: t.id, at: Date.now() });
    return ans('Nhập nội dung mới bằng cách trả lời tin vừa hiện');
  }
  if (act === 'r') {
    await ans('🔄 Đang soạn lại…');
    let hist = [];
    if (t.kind === 'chat') { try { hist = (await SP.chatMessages(t.shop, t.conv, t.to_id, { markRead: false })).messages || []; } catch (e) { /* bỏ qua */ } }
    await draftFor(t, hist, { rewrite: true }); t.edited = false; delete t.err; saveT(t); await redraw(t).catch(note);
    return;
  }
  if (act === 'n') {
    t.noAuto = true; t.noAutoBy = who(cq.from); saveT(t); await redraw(t).catch(note);
    tg('editMessageReplyMarkup', { chat_id: S().chatId, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});
    return ans('Đã tắt tự gửi cho tin này');
  }
  if (act === 'x') { t.status = 'skipped'; t.by = who(cq.from); t.at = Date.now(); saveT(t); await redraw(t).catch(note); skipNote(t); return ans('⏭ Đã bỏ qua tin này'); }
  return ans('');
}
function helpText() {
  const u = ST.me?.username ? '@' + ST.me.username : 'bot';
  return [`🐱 <b>Phòng TMĐT · ${esc(BRAND.name)}</b>`, '', 'Khi khách nhắn tin hoặc đánh giá trên Shopee, mình báo vào nhóm kèm câu trả lời soạn sẵn:',
    '✅ <b>Gửi</b> – gửi ngay cho khách', S().sendOnEdit !== false ? '✏️ <b>Sửa</b> – trả lời (Reply) tin hiện ra bằng nội dung mới, bot gửi luôn cho khách' : '✏️ <b>Sửa</b> – trả lời (Reply) tin hiện ra bằng nội dung mới, rồi bấm ✅ Gửi', '🔄 <b>Viết lại</b> – AI soạn câu khác', '⏭ <b>Bỏ qua</b> – tin không cần trả lời (khách chào, cảm ơn…), bot không nhắc và không tự gửi nữa', '', `⏰ Sau ${S().remindMin} phút chưa ai trả lời: bot nhắc lại.${S().autoSend !== false ? ` Sau ${S().autoMin} phút: bot tự gửi câu soạn sẵn cho khách (bấm ⏸ ở tin nhắc để tắt cho từng tin).` : ''}`, '',
    '📋 <b>Cách xử lý theo trường hợp:</b>', '• AI Shopee tự gửi câu trả lời → không cần phản hồi riêng (bot không báo)', '• AI Shopee báo không trả lời được, khách chưa nhắn tiếp → kiểm tra trạng thái "Chờ phản hồi" (bot báo ⚠️, không tự gửi)', '• Khách bấm "Chat với Người bán" và gửi yêu cầu → cần phản hồi (bot báo 🙋)', '• Khách gửi tin nhắn hoặc sticker trực tiếp → cần phản hồi (bot báo 💬)', '',
    'Lệnh:', `/trangthai – số tin đang chờ`, `/danhgia – đưa 10 đánh giá chưa trả lời cũ vào nhóm`, `/huongdan – xem lại hướng dẫn`, '',
    `Chủ nhóm thêm người vào nhóm là người đó cùng xử lý được. Bot: ${esc(u)}`].join('\n');
}
async function onMessage(m) {
  const chatId = String(m.chat?.id || ''); const text = String(m.text || '').trim();
  const linked = String(S().chatId || '');
  if (m.migrate_to_chat_id && chatId === linked) { saveS({ chatId: String(m.migrate_to_chat_id) }); return; }
  if (m.migrate_from_chat_id && String(m.migrate_from_chat_id) === linked) { saveS({ chatId }); return; }
  const cmd = text.match(/^\/([a-z_]+)(?:@(\w+))?\s*([\s\S]*)$/i);
  if (cmd && cmd[2] && ST.me?.username && cmd[2].toLowerCase() !== ST.me.username.toLowerCase()) return;
  const c = cmd ? cmd[1].toLowerCase() : '';
  if (c === 'ketnoi' || c === 'start') {
    const code = (cmd[3] || '').trim(); const s = S();
    if (!code) { if (c === 'ketnoi') await tg('sendMessage', { chat_id: chatId, text: 'Gõ /ketnoi kèm mã 6 số lấy trong trang Kết nối của Phòng TMĐT.' }).catch(() => {}); return; }
    if (!s.code || code !== s.code || Date.now() - (s.codeAt || 0) > 30 * 60e3) { await tg('sendMessage', { chat_id: chatId, text: '❌ Mã kết nối sai hoặc đã hết hạn (30 phút). Lấy mã mới trong trang Kết nối.' }).catch(() => {}); return; }
    if (m.chat.type === 'private') { await tg('sendMessage', { chat_id: chatId, text: 'Hãy thêm bot vào một NHÓM rồi gõ lệnh này trong nhóm, để cả team cùng xử lý.' }).catch(() => {}); return; }
    saveS({ chatId, title: m.chat.title || '', linkedAt: Date.now(), linkedBy: who(m.from), code: '', codeAt: 0 });
    store.del('telegram:seen'); store.del('telegram:rseen');
    await say('✅ <b>Đã kết nối nhóm với Phòng TMĐT</b>\n\n' + helpText()).catch(note);
    scan().catch(note);
    return;
  }
  if (chatId !== String(S().chatId)) {
    // tin từ nhóm lạ: có thể nhóm đã kết nối vừa được nâng lên siêu nhóm (đổi mã) → hỏi Telegram
    if (!cmd || !linked) return;
    try { await tg('sendChatAction', { chat_id: linked, action: 'typing' }, 1); } catch (e) { /* bỏ qua */ } // nếu nhóm đã đổi mã, tg() tự cập nhật
    if (chatId !== String(S().chatId)) return;
  }
  if (c === 'huongdan' || c === 'help') return say(helpText()).catch(note);
  if (c === 'trangthai') {
    const open = Object.values(TK()).filter((t) => t.status === 'open');
    const today = Object.values(TK()).filter((t) => t.status === 'sent' && Date.now() - t.at < 864e5).length;
    return say(`📊 Đang chờ xử lý: <b>${open.length}</b> (${open.filter((t) => t.kind === 'chat').length} tin nhắn, ${open.filter((t) => t.kind === 'review').length} đánh giá)\nĐã gửi trong 24 giờ: <b>${today}</b>`).catch(note);
  }
  if (c === 'danhgia') { const n = await scanReviews({ backlog: 10 }); if (!n) await say('Không còn đánh giá nào chưa trả lời 🎉').catch(note); return; }
  // trả lời (Reply) tin "✏️ Sửa" hoặc chính tin báo → đổi nội dung
  const rt = m.reply_to_message?.message_id;
  const ed = EDITING.get(String(m.from?.id)); const edOk = ed && Date.now() - ed.at < 10 * 60e3;
  if (text && !cmd && (rt || edOk)) {
    const t = (rt && Object.values(TK()).find((x) => x.promptId === rt || x.msgId === rt)) || (edOk ? TK()[ed.id] : null);
    if (!t || !['open'].includes(t.status)) return;
    EDITING.delete(String(m.from?.id));
    t.draft = text.slice(0, 1000); t.edited = true; t.editedBy = who(m.from); delete t.err;
    const pid = t.promptId; delete t.promptId; saveT(t);
    if (pid) tg('deleteMessage', { chat_id: chatId, message_id: pid }).catch(() => {});
    const bye = (x) => setTimeout(() => tg('deleteMessage', { chat_id: chatId, message_id: x.message_id }).catch(() => {}), 60e3);
    if (S().sendOnEdit !== false) {
      // sửa xong là gửi luôn cho khách
      if (LOCK.has(t.id)) return; LOCK.add(t.id);
      try {
        await doSend(t, m.from); await redraw(t).catch(note);
        tg('setMessageReaction', { chat_id: chatId, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '👍' }] }).catch(() => {});
        sentNote(t, ' (nội dung đã sửa)');
        // học: câu khách hỏi + câu nhân viên sửa → đề xuất vào Hỏi đáp mẫu (duyệt ở trang CSKH)
        if (t.kind === 'chat') { try { if (CS().KB.suggest(t.custText != null ? t.custText : t.text, t.draft, who(m.from))) say('📚 Đã lưu câu này vào <b>Đề xuất</b> của Hỏi đáp mẫu (CSKH → 📚 Hỏi đáp). Duyệt là AI dùng cho lần sau.', { reply_to_message_id: t.msgId, allow_sending_without_reply: true, disable_notification: true }).catch(note); } catch (e) { note(e); } }
      } catch (e) {
        t.err = e.message; saveT(t); await redraw(t).catch(note);
        say(`⚠️ Gửi cho <b>${esc(t.name || 'khách')}</b> chưa được: ${esc(cut(e.message, 200))}. Bấm ✅ Gửi ở tin gốc để thử lại.`, { reply_to_message_id: t.msgId, allow_sending_without_reply: true }).catch(note);
      } finally { LOCK.delete(t.id); }
      return;
    }
    await redraw(t).catch(note);
    tg('setMessageReaction', { chat_id: chatId, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '👌' }] }).catch(() => {});
    say(`✏️ Đã cập nhật nội dung trả lời ${esc(t.name || 'khách')}. Bấm ✅ <b>Gửi</b> ở tin gốc để gửi.`, { reply_to_message_id: t.msgId, allow_sending_without_reply: true }).then(bye).catch(note);
  }
}
async function handle(u) {
  try {
    if (u.callback_query) await onCallback(u.callback_query);
    else if (u.message) await onMessage(u.message);
  } catch (e) { note(e); }
}

// ---------- nhận tin từ Telegram ----------
async function poll() {
  while (ST.mode === 'polling' && configured()) {
    try {
      const ups = await tg('getUpdates', { offset: ST.offset, timeout: 25, allowed_updates: UPD });
      for (const u of ups) { ST.offset = u.update_id + 1; await handle(u); }
    } catch (e) { note(e); await new Promise((r) => setTimeout(r, 5000)); }
  }
}
async function setup() {
  if (!configured()) { ST.mode = ''; return; }
  try {
    ST.me = await tg('getMe');
    const base = PUBLIC();
    if (/^https:\/\//.test(base)) {
      await tg('setWebhook', { url: base + '/telegram/hook', secret_token: SECRET(), allowed_updates: UPD, max_connections: 10 });
      ST.mode = 'webhook';
    } else {
      await tg('deleteWebhook', {}).catch(() => {});
      if (ST.mode !== 'polling') { ST.mode = 'polling'; poll(); }
    }
    tg('setMyCommands', { commands: [{ command: 'trangthai', description: 'Số tin nhắn, đánh giá đang chờ' }, { command: 'danhgia', description: 'Đưa đánh giá chưa trả lời vào nhóm' }, { command: 'huongdan', description: 'Hướng dẫn dùng bot' }, { command: 'ketnoi', description: 'Kết nối nhóm với Phòng TMĐT (kèm mã)' }] }).catch(() => {});
    ST.err = '';
  } catch (e) { note(e); }
}
function start() {
  if (ST.started) return; ST.started = true;
  if (!configured()) return;
  setup();
  setInterval(() => { if (!ST.me) setup(); scan(); }, Number(process.env.TELEGRAM_SCAN_MS) || 45e3);
  setTimeout(scan, 8000);
}
// webhook: Telegram gọi vào /telegram/hook, kiểm tra mã bí mật trong header
async function webhook(req, body) {
  if (!configured()) return 404;
  const h = String(req.headers['x-telegram-bot-api-secret-token'] || '');
  const a = Buffer.from(h); const b = Buffer.from(SECRET());
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return 403;
  let u; try { u = JSON.parse(body || '{}'); } catch (e) { return 400; }
  handle(u); // trả lời Telegram ngay, xử lý sau
  return 200;
}

// ---------- API cho trang web ----------
function status() {
  const s = S(); const open = Object.values(TK()).filter((t) => t.status === 'open');
  return {
    configured: configured(), bot: ST.me ? { username: ST.me.username, name: ST.me.first_name } : null, mode: ST.mode,
    linked: s.chatId ? { title: s.title, at: s.linkedAt, by: s.linkedBy } : null,
    code: s.code && Date.now() - (s.codeAt || 0) < 30 * 60e3 ? s.code : '', codeLeft: s.code ? Math.max(0, 30 * 60e3 - (Date.now() - (s.codeAt || 0))) : 0,
    settings: { chats: s.chats !== false, reviews: s.reviews || 'all', remindMin: Number(s.remindMin) || 0, autoMin: Number(s.autoMin) || 50, autoSend: s.autoSend !== false, autoReviews: !!s.autoReviews, sendOnEdit: s.sendOnEdit !== false },
    open: open.length, sent24: Object.values(TK()).filter((t) => t.status === 'sent' && Date.now() - t.at < 864e5).length,
    lastScan: ST.lastScan, error: ST.err && Date.now() - ST.errAt < 3600e3 ? ST.err : '', errors: (ST.errs || []).map((x) => ({ at: x.at, msg: x.msg })), live: D.isLive(), chatAllowed: SP.CHAT.allowed !== false,
  };
}
function newCode() { const code = String(crypto.randomInt(100000, 1000000)); saveS({ code, codeAt: Date.now() }); return status(); }
function settings(b = {}) {
  const p = {};
  if (b.chats != null) p.chats = !!b.chats;
  if (['all', 'bad', 'off'].includes(b.reviews)) p.reviews = b.reviews;
  if (b.remindMin != null) p.remindMin = Math.max(0, Math.min(1440, Math.round(Number(b.remindMin) || 0)));
  if (b.autoMin != null) p.autoMin = Math.max(5, Math.min(1440, Math.round(Number(b.autoMin) || 50)));
  if (b.autoSend != null) p.autoSend = !!b.autoSend;
  if (b.autoReviews != null) p.autoReviews = !!b.autoReviews;
  if (b.sendOnEdit != null) p.sendOnEdit = !!b.sendOnEdit;
  saveS(p); return status();
}
async function test() {
  if (!S().chatId) throw new Error('Chưa kết nối nhóm Telegram');
  await say(`🐱 <b>Thử thông báo</b> từ Phòng TMĐT · ${esc(BRAND.name)}\nNhóm đã sẵn sàng nhận tin nhắn và đánh giá mới của khách.`);
  return { ok: true };
}
async function unlink() {
  const s = S();
  if (s.chatId) await tg('sendMessage', { chat_id: s.chatId, text: '🔌 Đã ngắt kết nối nhóm này với Phòng TMĐT.' }).catch(() => {});
  saveS({ chatId: '', title: '', linkedAt: 0 });
  return status();
}
module.exports = { start, webhook, status, newCode, settings, test, unlink, scan, configured, _view: view };
