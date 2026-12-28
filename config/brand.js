'use strict';
// ============================================================
//  THƯƠNG HIỆU – đổi ở đây (hoặc biến môi trường BRAND_*) để làm bản cho shop của bạn.
//  Thứ tự ưu tiên: biến môi trường > config/brand.json (nếu có) > giá trị mặc định bên dưới.
// ============================================================
const fs = require('fs');
const path = require('path');

const DEFAULT = {
  name: "Pet's Warehouse",          // tên thương hiệu hiện trên web, phiếu in, prompt AI
  short: 'PWH',                     // tên ngắn (cột "Giá PWH", biển trong văn phòng 3D)
  website: 'pwh.vn',
  industry: 'chuỗi siêu thị thú cưng tại TP.HCM', // mô tả ngắn cho AI hiểu shop bán gì
  slogan: 'Boss cần gì, Sen đều có',
  logo: '/pwh-logo.gif',            // đặt file logo vào public/brand/ rồi ghi '/brand/logo.png'
  competitors: ['Paddy', 'Petmart', 'Pet Choice'], // 3 đối thủ để so giá (trang Thị trường)
  colors: { primary: '#6e61ef', accent: '#ffc93c', pink: '#e85e9c' },
};

let file = {};
try { file = JSON.parse(fs.readFileSync(path.join(__dirname, 'brand.json'), 'utf8')); } catch { /* không có file thì dùng mặc định */ }
const env = process.env;
const pick = (k, d) => (env[k] != null && env[k] !== '' ? env[k] : d);
const B = { ...DEFAULT, ...file, colors: { ...DEFAULT.colors, ...(file.colors || {}) } };
B.name = pick('BRAND_NAME', B.name);
B.short = pick('BRAND_SHORT', B.short);
B.website = pick('BRAND_WEBSITE', B.website);
B.industry = pick('BRAND_INDUSTRY', B.industry);
B.slogan = pick('BRAND_SLOGAN', B.slogan);
B.logo = pick('BRAND_LOGO', B.logo);
if (env.BRAND_COMPETITORS) B.competitors = env.BRAND_COMPETITORS.split(',').map((x) => x.trim()).filter(Boolean);
while (B.competitors.length < 3) B.competitors.push(`Đối thủ ${B.competitors.length + 1}`);
B.colors.primary = pick('BRAND_PRIMARY', B.colors.primary);
B.colors.accent = pick('BRAND_ACCENT', B.colors.accent);
B.colors.pink = pick('BRAND_PINK', B.colors.pink);

// màu đậm / nhạt tự tính từ màu chính
function mix(hex, to, t) {
  const h = String(hex).replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v + (to[i] - v) * t));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}
B.css = () => {
  const p = B.colors.primary, a = B.colors.accent, k = B.colors.pink;
  return `:root{--purple:${p};--purple-d:${mix(p, [0, 0, 0], 0.13)};--purple-dd:${mix(p, [0, 0, 0], 0.4)};--purple-l:${mix(p, [255, 255, 255], 0.88)};--purple-ll:${mix(p, [255, 255, 255], 0.94)};--yellow:${a};--yellow-d:${mix(a, [0, 0, 0], 0.05)};--yellow-l:${mix(a, [255, 255, 255], 0.82)};--pink:${k};--pink-l:${mix(k, [255, 255, 255], 0.88)}}`;
};
B.public = () => ({ name: B.name, short: B.short, website: B.website, slogan: B.slogan, logo: B.logo, competitors: B.competitors.slice(0, 3), colors: B.colors });
module.exports = B;
