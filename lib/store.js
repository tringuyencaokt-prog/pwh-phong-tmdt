'use strict';
// ============================================================
//  Lưu trữ khóa–giá trị cho dữ liệu thật (token Shopee, đơn hàng…)
//  - Có DATABASE_URL (Render Postgres)  -> lưu bền trong Postgres
//  - Không có                           -> lưu file JSON ở data/runtime
//    (trên Render gói Free, file sẽ mất khi app khởi động lại)
// ============================================================
const fs = require('fs');
const path = require('path');

const DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data', 'runtime');
const MEM = new Map();
let pool = null;
let mode = 'file';
const dirty = new Set();

async function init() {
  // Chấp nhận cả khi dán kèm dấu nháy, "psql '...'", "DATABASE_URL=..." hay xuống dòng: chỉ lấy phần postgresql://...
  const raw = String(process.env.DATABASE_URL || '').trim();
  const DB_URL = (raw.match(/postgres(?:ql)?:\/\/[^\s'"`]+/) || [])[0] || '';
  if (raw && !DB_URL) console.error('⚠️ DATABASE_URL không chứa địa chỉ dạng postgresql://… (đã dán đúng chuỗi kết nối chưa?)');
  if (DB_URL) {
    try {
      const { Pool } = require('pg');
      const url = new URL(DB_URL);
      const internal = !url.hostname.includes('.');
      if (DB_URL !== raw) console.log('ℹ️  DATABASE_URL có ký tự thừa, đã tự lọc lấy địa chỉ postgresql://');
      pool = new Pool({ connectionString: DB_URL, ssl: internal || process.env.PGSSL === 'off' ? false : { rejectUnauthorized: false }, max: 3, connectionTimeoutMillis: 15000, query_timeout: 20000 });
      console.log(`🗄️  Đang nối Postgres ở ${url.hostname}…`);
      await pool.query('CREATE TABLE IF NOT EXISTS pwh_kv (k TEXT PRIMARY KEY, v JSONB NOT NULL, updated_at TIMESTAMPTZ DEFAULT now())');
      const r = await pool.query('SELECT k, v FROM pwh_kv');
      r.rows.forEach((row) => MEM.set(row.k, row.v));
      mode = 'postgres';
      console.log(`🗄️  Lưu trữ: Postgres (${r.rows.length} khóa)`);
      return;
    } catch (e) {
      console.error('⚠️ Không kết nối được Postgres, dùng file tạm:', e.message);
      pool = null;
    }
  }
  try {
    fs.mkdirSync(DIR, { recursive: true });
    for (const f of fs.readdirSync(DIR)) if (f.endsWith('.json')) MEM.set(decodeURIComponent(f.slice(0, -5)), JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')));
  } catch (e) { console.error('⚠️ Không đọc được data/runtime:', e.message); }
  mode = 'file';
  console.log(`🗄️  Lưu trữ: file tạm data/runtime (${MEM.size} khóa)`);
}

const get = (k, def = null) => (MEM.has(k) ? MEM.get(k) : def);
function set(k, v) { MEM.set(k, v); dirty.add(k); scheduleFlush(); }
function del(k) { MEM.delete(k); dirty.add(k); scheduleFlush(); }
const keys = (prefix = '') => [...MEM.keys()].filter((k) => k.startsWith(prefix));

let timer = null;
function scheduleFlush() { if (!timer) timer = setTimeout(() => { timer = null; flush().catch((e) => console.error('⚠️ Lưu dữ liệu lỗi:', e.message)); }, 1500); }
async function flush() {
  const ks = [...dirty]; dirty.clear();
  for (const k of ks) {
    if (pool) {
      if (MEM.has(k)) await pool.query('INSERT INTO pwh_kv (k, v, updated_at) VALUES ($1, $2, now()) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v, updated_at = now()', [k, JSON.stringify(MEM.get(k))]);
      else await pool.query('DELETE FROM pwh_kv WHERE k = $1', [k]);
    } else {
      const f = path.join(DIR, encodeURIComponent(k) + '.json');
      if (MEM.has(k)) fs.writeFileSync(f, JSON.stringify(MEM.get(k))); else if (fs.existsSync(f)) fs.unlinkSync(f);
    }
  }
}

module.exports = { init, get, set, del, keys, flush, mode: () => mode };
