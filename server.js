'use strict';
// Phòng TMĐT · server không cần thư viện ngoài (Node 18+) – thương hiệu ở config/brand.js
// đọc file .env (nếu có) – không cần thư viện; biến đã có trong môi trường được giữ nguyên
try {
  for (const line of require('fs').readFileSync(require('path').join(__dirname, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*(#.*)?$/); if (!m || process.env[m[1]] != null) continue;
    const v = m[2].replace(/^(['"])(.*)\1$/, '$2'); if (v !== '') process.env[m[1]] = v;
  }
} catch { /* không có .env */ }

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const D = require('./lib/data');
const A = require('./lib/agents');
const TR = require('./lib/translate');
const CS = require('./lib/cskh');
const OP = require('./lib/orderops');
const NT = require('./lib/notify');
const LG = require('./lib/ledger');
const FSL = require('./lib/flashsale');
const { localize } = require('./lib/i18n');
const store = require('./lib/store');
const SP = require('./lib/shopee');
const TG = require('./lib/telegram');

const PORT = process.env.PORT || 3000;
const APP_USER = process.env.APP_USER || 'admin';
const APP_PASSWORD = process.env.APP_PASSWORD || '';
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.gif': 'image/gif', '.ico': 'image/x-icon', '.json': 'application/json', '.mp3': 'audio/mpeg' };

const sign = (v) => crypto.createHmac('sha256', SECRET).update(v).digest('hex');
function makeToken(user) { const exp = Date.now() + 14 * 864e5; const v = `${user}|${exp}`; return Buffer.from(`${v}|${sign(v)}`).toString('base64url'); }
function readToken(t) {
  try {
    const [user, exp, sig] = Buffer.from(t, 'base64url').toString().split('|');
    const good = sign(`${user}|${exp}`);
    if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good)) || +exp < Date.now()) return null;
    return user;
  } catch { return null; }
}
const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=').map(decodeURIComponent)).filter((x) => x[0]));
function currentUser(req) { if (!APP_PASSWORD) return 'demo'; const t = cookies(req).pwh_session; return t ? readToken(t) : null; }
function safeEq(a, b) { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); }

function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req, max = 1e5) {
  return new Promise((ok, fail) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > max) { fail(new Error('Body quá lớn')); req.destroy(); } });
    req.on('end', () => ok(s));
  });
}
const BRAND = require('./config/brand');
// trang HTML: thay {{BRAND_*}} và tiêm màu + window.BRAND
function serveHtml(res, file) {
  const p = path.join(PUB, file);
  const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let html = fs.readFileSync(p, 'utf8')
    .replace(/\{\{BRAND_NAME\}\}/g, esc(BRAND.name)).replace(/\{\{BRAND_SHORT\}\}/g, esc(BRAND.short))
    .replace(/\{\{BRAND_LOGO\}\}/g, esc(BRAND.logo)).replace(/\{\{BRAND_SLOGAN\}\}/g, esc(BRAND.slogan));
  html = html.replace('</head>', `<style>${BRAND.css()}</style><script>window.BRAND=${JSON.stringify(BRAND.public()).replace(/</g, '\\u003c')}</script>\n</head>`);
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
  res.end(html);
}
function serveFile(res, file, req) {
  if (file.endsWith('.html')) return serveHtml(res, file);
  const p = path.join(PUB, file);
  if (!p.startsWith(PUB + path.sep) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) return send(res, 404, { error: 'Không tìm thấy' });
  const ext = path.extname(p);
  const headers = { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': file.startsWith('vendor/') || file === 'chart.umd.js' ? 'public, max-age=604800' : 'no-cache' };
  const gzipOk = req && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && ['.js', '.css', '.html', '.svg', '.json'].includes(ext);
  if (gzipOk) { headers['content-encoding'] = 'gzip'; headers.vary = 'Accept-Encoding'; res.writeHead(200, headers); return fs.createReadStream(p).pipe(zlib.createGzip({ level: 6 })).pipe(res); }
  res.writeHead(200, headers);
  fs.createReadStream(p).pipe(res);
}

const loginAttempts = new Map();
const SEC = []; // nhật ký ra vào (lưu trong bộ nhớ)
const UP_SINCE = Date.now();
const maskIp = (ip) => String(ip || '').replace(/^::ffff:/, '').replace(/(\d+)\.(\d+)$/, 'x.x').replace(/:[0-9a-f]*:[0-9a-f]*$/i, ':x:x');
function logSec(ev) { SEC.push({ ts: Date.now(), ...ev }); if (SEC.length > 200) SEC.shift(); }

const API = {
  'GET /api/me': (q, u) => ({ user: u, authRequired: !!APP_PASSWORD, aiMode: A.aiMode(), aiHealth: A.aiHealth(), model: A.model(), shops: D.SHOPS, today: D.db().today, sample: !D.isLive(), shopee: { configured: SP.configured(), shops: SP.status().shops.length, live: D.isLive() } }),
  'GET /api/shopee/status': () => SP.status(),
  'GET /api/monthly': (q) => D.monthly(q),
  'GET /api/daily': (q) => D.dailyOfMonth(q),
  'GET /api/perf': (q) => D.perf(q),
  'GET /api/wallboard': () => D.wallboard(),
  'GET /api/top': (q) => D.topProducts(q),
  'GET /api/orders': (q) => D.ordersList({ ...q, page: +q.page || 1 }),
  'GET /api/ads': (q) => D.adsView(q),
  'GET /api/notify': (q) => NT.pulse(q),
  'GET /api/fees': (q) => D.feesList(q),
  'GET /api/recon/live': (q) => D.reconLive(q),
  'GET /api/ledger': (q) => LG.list(q),
  'GET /api/ads/hourly': (q) => D.adsHourly(q),
  'GET /api/inventory': () => D.inventory(),
  'GET /api/costinfo': () => D.COSTINFO,
  'GET /api/market': () => D.market(),
  'GET /api/finance': (q) => D.finance(q),
  'GET /api/profit': (q) => D.profit(q),
  'GET /api/pnl': (q) => D.pnl(q),
  'GET /api/costs/hist': (q) => D.costHistory(q),
  'GET /api/express': (q) => require('./lib/express').view({ refresh: q.refresh === '1' }),
  'GET /api/pnl/detail': (q) => D.pnlDetail(q),
  'GET /api/pnl/daily': (q) => D.pnlDaily(q),
  'GET /api/agents': (q, u, lang) => A.list(lang),
  'GET /api/cskh': () => D.customerCare(),
  'GET /api/security': () => ({ events: SEC.slice(-40).reverse(), authRequired: !!APP_PASSWORD, upSince: UP_SINCE, failed24h: SEC.filter((e) => !e.ok && Date.now() - e.ts < 864e5).length }),
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const q = Object.fromEntries(url.searchParams);
    const p = url.pathname;

    if (p === '/healthz') return send(res, 200, { ok: true });
    // Telegram gọi vào đây (không cần đăng nhập, kiểm tra bằng mã bí mật trong header)
    if (p === '/telegram/hook' && req.method === 'POST') { const code = await TG.webhook(req, await readBody(req, 1e6)); return send(res, code, { ok: code === 200 }); }
    if (p === '/login' && req.method === 'GET') return serveFile(res, 'login.html', req);
    if (p === '/login' && req.method === 'POST') {
      const ip = req.headers['x-forwarded-for']?.split(',')[0] || req.socket.remoteAddress;
      const a = loginAttempts.get(ip) || { n: 0, t: Date.now() };
      if (Date.now() - a.t > 15 * 60e3) { a.n = 0; a.t = Date.now(); }
      if (a.n >= 10) { logSec({ ok: false, user: '—', ip: maskIp(ip), note: 'Bị khóa tạm 15 phút (sai quá nhiều lần)' }); return send(res, 302, '', 'text/plain', { location: '/login?e=2' }); }
      const f = new URLSearchParams(await readBody(req));
      if (APP_PASSWORD && safeEq(f.get('user') || '', APP_USER) && safeEq(f.get('password') || '', APP_PASSWORD)) {
        loginAttempts.delete(ip);
        logSec({ ok: true, user: APP_USER, ip: maskIp(ip), note: 'Đăng nhập thành công' });
        return send(res, 302, '', 'text/plain', { location: '/', 'set-cookie': `pwh_session=${makeToken(APP_USER)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${14 * 86400}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}` });
      }
      a.n++; loginAttempts.set(ip, a);
      logSec({ ok: false, user: String(f.get('user') || '').slice(0, 30), ip: maskIp(ip), note: 'Sai tên đăng nhập hoặc mật khẩu' });
      return send(res, 302, '', 'text/plain', { location: '/login?e=1' });
    }
    if (p === '/logout') return send(res, 302, '', 'text/plain', { location: '/login', 'set-cookie': 'pwh_session=; Path=/; Max-Age=0' });
    if (['/login.css', '/favicon.svg', '/pwh-logo.gif'].includes(p) || p.startsWith('/brand/')) return serveFile(res, p.slice(1), req);

    const lang = cookies(req).lang === 'en' ? 'en' : 'vi';
    const user = currentUser(req);
    if (!user) {
      if (p.startsWith('/api/')) return send(res, 401, { error: 'Chưa đăng nhập' });
      return send(res, 302, '', 'text/plain', { location: '/login' });
    }

    // ---------- Kết nối Shopee ----------
    const origin = process.env.PUBLIC_URL || `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}`;
    if (p === '/shopee/connect') {
      if (!SP.configured()) return send(res, 302, '', 'text/plain', { location: '/#/connect?e=noconfig' });
      return send(res, 302, '', 'text/plain', { location: SP.authUrl(`${origin}/shopee/callback`) });
    }
    if (p === '/shopee/callback') {
      if (!q.code || !q.shop_id) return send(res, 302, '', 'text/plain', { location: '/#/connect?e=' + encodeURIComponent(q.main_account_id ? 'Bạn đang ủy quyền bằng tài khoản chính (main account). Hãy đăng nhập bằng tài khoản của từng shop.' : 'Shopee không trả về mã ủy quyền') });
      try {
        await SP.exchangeCode(q.code, q.shop_id);
        SP.tick({ force: true, shopId: String(q.shop_id) }).catch((e) => console.error('[shopee]', e.message));
        return send(res, 302, '', 'text/plain', { location: '/#/connect?ok=' + encodeURIComponent(q.shop_id) });
      } catch (e) { return send(res, 302, '', 'text/plain', { location: '/#/connect?e=' + encodeURIComponent(e.message) }); }
    }
    if (p.startsWith('/api/shopee/') && req.method === 'POST') {
      let body = {}; try { body = JSON.parse((await readBody(req, 3e6)) || '{}'); } catch { /* bỏ qua */ }
      if (p === '/api/shopee/sync') { SP.tick({ force: true, shopId: body.shopId ? String(body.shopId) : null }).catch((e) => console.error('[shopee]', e.message)); return send(res, 200, { ok: true }); }
      if (p === '/api/shopee/disconnect' && body.shopId) { SP.removeShop(String(body.shopId)); return send(res, 200, { ok: true }); }
      if (p === '/api/shopee/settings') return send(res, 200, SP.saveSettings(body));
    }
    // thao tác đơn hàng: chuẩn bị hàng, in phiếu, thẻ / bỏ qua / người xử lý
    if (p.startsWith('/api/orders/file/') && req.method === 'GET') {
      const f = OP.getFile(p.slice('/api/orders/file/'.length));
      if (!f) return send(res, 404, { error: 'File đã hết hạn, hãy bấm in lại' });
      res.writeHead(200, { 'content-type': f.type, 'content-disposition': 'inline; filename="phieu-giao-hang.pdf"', 'cache-control': 'no-store' });
      return res.end(f.buf);
    }
    if (p.startsWith('/api/orders/') && req.method === 'POST') {
      let body = {}; try { body = JSON.parse((await readBody(req, 2e6)) || '{}'); } catch { /* bỏ qua */ }
      try {
        if (p === '/api/orders/meta') return send(res, 200, OP.setMeta((body.ids || []).map(String).slice(0, 500), { ...body, by: user }));
        if (p === '/api/orders/ship-params') return send(res, 200, await OP.shipParams(body));
        if (p === '/api/orders/ship') return send(res, 200, await OP.ship(body));
        if (p === '/api/orders/labels') return send(res, 200, await OP.labels(body));
      } catch (e) { return send(res, 200, { error: e.message }); }
      return send(res, 404, { error: 'Không có' });
    }
    if (p.startsWith('/api/cskh/')) {
      try {
        // tin nhắn thật của khách giữ nguyên chữ; tin mẫu thì dịch theo ngôn ngữ đang chọn
        if (req.method === 'GET' && p === '/api/cskh/chats') { const out = await CS.chats({ shop: q.shop || 'all', next: q.next || '' }); return send(res, 200, out.live ? out : localize(out, lang)); }
        if (req.method === 'GET' && p === '/api/cskh/meta') return send(res, 200, await CS.meta({ scan: q.scan === '1' }));
        if (req.method === 'GET' && p === '/api/cskh/shapes') return send(res, 200, CS.shapes());
        if (req.method === 'GET' && p === '/api/cskh/kb') return send(res, 200, CS.KB.list());
        if (req.method === 'GET' && p === '/api/cskh/tags') return send(res, 200, require('./lib/cskhtags').all());
        if (req.method === 'GET' && p === '/api/cskh/messages') { const out = await CS.messages({ shop: q.shop, id: q.id, to_id: q.to_id }); return send(res, 200, out.live ? out : localize(out, lang)); }
        if (req.method === 'POST') {
          let body = {}; try { body = JSON.parse((await readBody(req, 3e6)) || '{}'); } catch { /* bỏ qua */ }
          if (p.startsWith('/api/cskh/tags/')) { const TG = require('./lib/cskhtags'); const fn = { set: TG.set, def: TG.saveDef, 'def-delete': TG.removeDef, reorder: TG.reorder }[p.slice('/api/cskh/tags/'.length)]; return send(res, 200, fn ? fn(body) : { error: 'Không có' }); }
          if (p === '/api/cskh/send') return send(res, 200, await CS.send(body));
          if (p === '/api/cskh/review-reply') return send(res, 200, await CS.replyReview(body));
          if (p === '/api/cskh/review-refresh') return send(res, 200, await CS.refreshReviews());
          if (p === '/api/cskh/draft') return send(res, 200, await CS.draft({ ...body, lang }));
          if (p === '/api/cskh/kb/save') return send(res, 200, CS.KB.upsert(body, user));
          if (p === '/api/cskh/kb/delete') return send(res, 200, CS.KB.remove(String(body.id || '')));
          if (p === '/api/cskh/kb/import') return send(res, 200, CS.KB.importRows(body.rows, user));
          if (p === '/api/cskh/kb/test') return send(res, 200, { matches: CS.KB.match(String(body.text || ''), { top: 5, min: 0.25 }).map((x) => ({ id: x.id, q: x.q, a: x.a, score: Math.round(x.score * 100) })) });
        }
        return send(res, 404, { error: 'Không có' });
      } catch (e) { return send(res, 200, { error: e.message, code: e.code || null }); }
    }
    if (p.startsWith('/api/telegram')) {
      try {
        if (req.method === 'GET' && p === '/api/telegram') return send(res, 200, TG.status());
        if (req.method === 'POST') {
          let body = {}; try { body = JSON.parse((await readBody(req)) || '{}'); } catch { /* bỏ qua */ }
          if (p === '/api/telegram/code') return send(res, 200, TG.newCode());
          if (p === '/api/telegram/settings') return send(res, 200, TG.settings(body));
          if (p === '/api/telegram/test') return send(res, 200, await TG.test());
          if (p === '/api/telegram/unlink') return send(res, 200, await TG.unlink());
        }
        return send(res, 404, { error: 'Không có' });
      } catch (e) { return send(res, 200, { error: e.message }); }
    }
    // 📦 Kho tổng: SKU lẻ + combo (nhập/xuất file, trừ tồn SKU con)
    // ⚡ Hỏa tốc: bật/tắt kênh, khung giờ tự động
    if (req.method === 'POST' && p.startsWith('/api/express/')) {
      try {
        const EX = require('./lib/express'); let body = {}; try { body = JSON.parse((await readBody(req, 2e5)) || '{}'); } catch { body = {}; }
        if (p === '/api/express/cfg') return send(res, 200, EX.saveCfg(body));
        if (p === '/api/express/toggle') return send(res, 200, await EX.toggle(body, user));
        if (p === '/api/express/all') return send(res, 200, await EX.toggleAll(body, user));
        return send(res, 404, { error: 'Không có' });
      } catch (e) { return send(res, 200, { error: e.message }); }
    }
    if (p.startsWith('/api/kho')) {
      try {
        const WH = require('./lib/warehouse');
        if (req.method === 'GET' && p === '/api/kho') return send(res, 200, WH.list());
        const STK = require('./lib/stocktake');
        if (req.method === 'GET' && p === '/api/kho/stk') return send(res, 200, STK.list());
        if (req.method === 'GET' && p === '/api/kho/stk/sheet') return send(res, 200, STK.sheet());
        if (req.method === 'GET' && p === '/api/kho/stk/get') return send(res, 200, STK.get(String(q.id || '')));
        if (req.method === 'GET' && p === '/api/kho/stk/plan') return send(res, 200, STK.plan(String(q.id || ''), { combo: q.combo === '1' }));
        if (req.method === 'GET' && p === '/api/kho/stk/push') return send(res, 200, SP.pushRun());
        if (req.method === 'GET' && p === '/api/kho/sync-shopee') return send(res, 200, SP.stockRun());
        if (req.method === 'POST') {
          let body = {}; try { body = JSON.parse((await readBody(req, 8e6)) || '{}'); } catch { return send(res, 200, { error: 'File quá lớn hoặc lỗi dữ liệu.' }); }
          if (p === '/api/kho/import') { const r = WH.importFile(body, user); if (!r.error) { try { require('./lib/shopee').bump(); } catch (e) { /* bỏ qua */ } } return send(res, 200, r); }
          if (p === '/api/kho/clear') return send(res, 200, WH.clear(body));
          if (p === '/api/kho/stk/check') return send(res, 200, STK.build(body.items));
          if (p === '/api/kho/stk/save') return send(res, 200, STK.save(body, user));
          if (p === '/api/kho/stk/delete') return send(res, 200, STK.remove(String(body.id || '')));
          if (p === '/api/kho/stk/push') return send(res, 200, D.isLive() ? STK.push(String(body.id || ''), { combo: !!body.combo }, user) : { error: 'Chưa nối Shopee.' });
          if (p === '/api/kho/sync-shopee') return send(res, 200, D.isLive() ? SP.syncStockAll() : { error: 'Chưa nối Shopee.' });
        }
        return send(res, 404, { error: 'Không có' });
      } catch (e) { return send(res, 200, { error: e.message }); }
    }
    // ⚡ Flash Sale của shop
    if (p.startsWith('/api/fs/')) {
      try {
        if (req.method === 'GET') {
          if (p === '/api/fs/calendar') return send(res, 200, await FSL.calendar({ shop: q.shop, month: q.month }));
          if (p === '/api/fs/products') return send(res, 200, FSL.products(String(q.shop || ''), { refresh: q.refresh === '1' }));
          if (p === '/api/fs/slots') return send(res, 200, { list: await FSL.slots(String(q.shop || ''), q.from, q.to || q.from) });
          if (p === '/api/fs/list') { const out = []; for (const id of Object.keys(SP.shops()).filter((x) => !q.shop || q.shop === 'all' || x === q.shop)) out.push(...await FSL.listAll(id, { type: Number(q.type) || 0 })); return send(res, 200, { list: out.filter((f) => f.status !== 0) }); }
          if (p === '/api/fs/items') return send(res, 200, { list: await FSL.items(String(q.shop || ''), q.id) });
          if (p === '/api/fs/advice') return send(res, 200, await FSL.advice(String(q.shop || '')));
          if (p === '/api/fs/tpl') return send(res, 200, { list: FSL.tpls() });
          if (p === '/api/fs/analysis') return send(res, 200, await FSL.analysis({ shop: q.shop, days: q.days }));
          if (p === '/api/fs/criteria') return send(res, 200, await FSL.criteria(String(q.shop || '')));
        } else if (req.method === 'POST') {
          let body = {}; try { body = JSON.parse((await readBody(req, 3e6)) || '{}'); } catch { /* bỏ qua */ }
          if (p === '/api/fs/create') return send(res, 200, await FSL.create(body, user));
          if (p === '/api/fs/status') return send(res, 200, await FSL.setStatus(body));
          if (p === '/api/fs/delete') return send(res, 200, await FSL.remove(body));
          if (p === '/api/fs/tpl/save') return send(res, 200, FSL.saveTpl(body, user));
          if (p === '/api/fs/tpl/delete') return send(res, 200, FSL.delTpl(String(body.id || '')));
        }
        return send(res, 404, { error: 'Không có' });
      } catch (e) { return send(res, 200, { error: FSL.msg(e) }); }
    }
    if (p.startsWith('/api/ledger/') && req.method === 'POST') {
      let body = {}; try { body = JSON.parse((await readBody(req, 5e6)) || '{}'); } catch { /* bỏ qua */ }
      try {
        if (p === '/api/ledger/save') return send(res, 200, LG.save(body, user));
        if (p === '/api/ledger/delete') return send(res, 200, LG.remove(String(body.id || '')));
        if (p === '/api/ledger/import') return send(res, 200, LG.importRows(body.rows, user));
      } catch (e) { return send(res, 200, { error: e.message }); }
      return send(res, 404, { error: 'Không có' });
    }
    // nhật ký lỗi micro từ trình duyệt (chỉ mã lỗi + loại trình duyệt, không có nội dung) để biết điện thoại nào nói không được
    if (p === '/api/mic-log') {
      const L = store.get('mic:log', []); // lưu lại để không mất khi Render khởi động lại
      if (req.method === 'POST') { let b = {}; try { b = JSON.parse((await readBody(req, 4e3)) || '{}'); } catch (e) { /* bỏ qua */ } L.unshift({ at: new Date().toISOString(), error: String(b.error || '').slice(0, 40), gum: String(b.gum || '').slice(0, 200), browser: String(b.browser || '').slice(0, 40), ua: String(req.headers['user-agent'] || '').slice(0, 220) }); L.length = Math.min(L.length, 30); store.set('mic:log', L); return send(res, 200, { ok: true }); }
      return send(res, 200, { list: L });
    }
    // 💬 hội thoại song ngữ dùng chung nhiều thiết bị
    if (p.startsWith('/api/conv')) {
      try {
        const CV = require('./lib/conv');
        if (req.method === 'GET' && p === '/api/conv') return send(res, 200, CV.load({ ...q, key: req.headers['x-room-key'] ? decodeURIComponent(String(req.headers['x-room-key'])) : '' }));
        if (req.method === 'GET' && p === '/api/conv/rooms') return send(res, 200, CV.rooms());
        if (req.method === 'POST') {
          let body = {}; try { body = JSON.parse((await readBody(req, 2e4)) || '{}'); } catch { /* bỏ qua */ }
          if (p === '/api/conv/say') return send(res, 200, await CV.say(body));
          if (p === '/api/conv/retry') return send(res, 200, await CV.retry(body));
          if (p === '/api/conv/settings') return send(res, 200, CV.settings(body));
          if (p === '/api/conv/clear') return send(res, 200, CV.clear(body));
          if (p === '/api/conv/rooms/create') return send(res, 200, CV.create(body));
          if (p === '/api/conv/rooms/delete') return send(res, 200, CV.remove(body));
          if (p === '/api/conv/rooms/password') return send(res, 200, CV.password(body));
        }
        return send(res, 404, { error: 'Không có' });
      } catch (e) { return send(res, 200, { error: e.message }); }
    }
    if (p === '/api/translate' && req.method === 'POST') {
      let body = {}; try { body = JSON.parse((await readBody(req, 8e6)) || '{}'); } catch (e) { return send(res, 413, { error: 'Ảnh hoặc văn bản quá lớn.' }); }
      return send(res, 200, await TR.translate(body));
    }
    if (p.startsWith('/api/')) SP.kick();
    if (p === '/api/reconcile/sample') {
      const f = path.join(__dirname, 'data', 'doi-soat-shopee-01-12-2026.xlsx');
      if (!fs.existsSync(f)) return send(res, 404, { error: 'Không có file mẫu' });
      res.writeHead(200, { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'cache-control': 'no-store' });
      return fs.createReadStream(f).pipe(res);
    }
    if (p.startsWith('/api/')) {
      const key = `${req.method} ${p}`;
      // đánh giá thật của khách giữ nguyên chữ, không tự dịch
      if (API[key]) { const out = await API[key](q, user, lang); return send(res, 200, (key === 'GET /api/cskh' && out.live) || key === 'GET /api/notify' || key === 'GET /api/ledger' || key === 'GET /api/recon/live' ? out : localize(out, lang)); }
      const m = p.match(/^\/api\/agents\/([\w-]+)(?:\/(chat|run|clear))?$/);
      if (m) {
        const [, id, action] = m;
        if (!action && req.method === 'GET') { const a = A.get(id, lang); return a ? send(res, 200, a) : send(res, 404, { error: 'Không có nhân viên này' }); }
        if (req.method === 'POST' && action === 'clear') { A.clear(id); return send(res, 200, { ok: true }); }
        if (req.method === 'POST' && (action === 'chat' || action === 'run')) {
          let body = {};
          try { body = JSON.parse((await readBody(req)) || '{}'); } catch { /* bỏ qua */ }
          const msg = action === 'run' ? '' : String(body.message || '').slice(0, 4000);
          return send(res, 200, await A.ask(id, msg, { isRun: action === 'run', lang }));
        }
      }
      return send(res, 404, { error: 'API không tồn tại' });
    }
    if (p === '/' || !path.extname(p)) return serveFile(res, 'index.html', req);
    return serveFile(res, decodeURIComponent(p.slice(1)), req);
  } catch (e) {
    console.error(e);
    send(res, 500, { error: e.message });
  }
});

store.init().then(() => {
  D.setLiveProvider(() => SP.snapshot());
  SP.start(); require('./lib/express').start();
  TG.start();
  server.listen(PORT, () => {
  D.db();
  console.log(`🐾 Phòng TMĐT ${BRAND.short} chạy ở cổng ${PORT} · AI: ${A.aiMode()} (${A.model()}) · đăng nhập: ${APP_PASSWORD ? 'bật' : 'TẮT (chưa đặt APP_PASSWORD)'} · Shopee: ${SP.configured() ? 'đã có Partner ID' : 'chưa cấu hình'}`);
  });
});
process.on('SIGTERM', () => { store.flush().finally(() => process.exit(0)); });
