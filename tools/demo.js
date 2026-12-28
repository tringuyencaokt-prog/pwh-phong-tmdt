#!/usr/bin/env node
'use strict';
// Chạy thử toàn bộ app trên máy với Shopee GIẢ LẬP (không cần tài khoản Shopee):
//   npm run demo   → mở http://localhost:3000
// Shopee giả lập chạy ở cổng 4500, dữ liệu lưu tạm trong data/runtime-demo (xóa đi là làm lại từ đầu).
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const PORT = process.env.PORT || 3000;
const env = { ...process.env, PORT, SHOPEE_PARTNER_ID: '1001', SHOPEE_PARTNER_KEY: 'testkey', SHOPEE_HOST: 'http://localhost:4500', DATA_DIR: path.join(ROOT, 'data', 'runtime-demo'), DATABASE_URL: '' };
const kids = [];
const run = (file, e) => { const p = spawn(process.execPath, [file], { cwd: ROOT, env: e, stdio: 'inherit' }); kids.push(p); return p; };
const stop = () => { kids.forEach((k) => k.kill()); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);

run('tools/mock-shopee.js', { ...process.env });
setTimeout(() => {
  run('server.js', env);
  // tự bấm "Kết nối shop" với Shopee giả lập (đi theo các bước chuyển hướng OAuth)
  const follow = (url, n = 0) => new Promise((ok) => {
    if (n > 6) return ok();
    http.get(url, (res) => { res.resume(); const loc = res.headers.location; if (res.statusCode >= 300 && res.statusCode < 400 && loc) follow(new URL(loc, url).toString(), n + 1).then(ok); else ok(); }).on('error', () => ok());
  });
  setTimeout(async () => {
    await follow(`http://localhost:${PORT}/shopee/connect`);
    console.log(`\n🐾 Demo sẵn sàng: http://localhost:${PORT}  (đang tải đơn giả lập, đợi ~20 giây rồi tải lại trang)\n`);
  }, 1500);
}, 700);
