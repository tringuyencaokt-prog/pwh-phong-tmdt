#!/usr/bin/env node
'use strict';
// npm run check – kiểm tra cú pháp mọi file .js (chạy được cả Windows lẫn Mac/Linux)
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const files = ['server.js', ...['lib', 'config', 'tools'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.js')).map((f) => path.join(d, f)))];
let bad = 0;
for (const f of files) {
  try { execFileSync(process.execPath, ['--check', path.join(ROOT, f)], { stdio: 'pipe' }); }
  catch (e) { bad++; console.error('✗', f, '\n', String(e.stderr || e.message)); }
}
console.log(bad ? `${bad} file lỗi` : `✓ ${files.length} file không lỗi cú pháp`);
process.exit(bad ? 1 : 0);
