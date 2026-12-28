/* =====================================================================
   VĂN PHÒNG 3D · PET'S WAREHOUSE
   6 nhân viên AI là 6 bé thú cưng, có "dây chuyền" dữ liệu nối các bàn.
   🐕 Husky gõ máy (Trợ lý Tổng hợp) · 🦉 Cú bay tuần tra giá (Thị trường)
   🦜 Vẹt cầm loa (Ads) · 🐈 Mèo đóng hộp trên băng chuyền (Admin Sàn)
   🐹 Hamster chạy vòng quay ở kho (Kho) · 🐰 Thỏ đếm xu (Kế toán)
   ===================================================================== */
import * as THREE from 'three';
const BRANDNAME = String((window.BRAND && window.BRAND.name) || "Pet's Warehouse").toUpperCase();
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

// ---------- bảng màu (mặc định Pet's Warehouse, đổi theo config/brand.js) ----------
const K = {
  purple: 0x6e61ef, purpleD: 0x4f43c9, purpleL: 0xd9d4ff, lav: 0xf4f1ff, yellow: 0xffc93c, yellowD: 0xf0a81c,
  pink: 0xe85e9c, pinkL: 0xffb6d3, white: 0xffffff, cream: 0xfff3dc, ink: 0x1f1b3a, shopee: 0xee4d2d,
  corgi: 0xf0a24a, grey: 0x9a98ad, owl: 0x9a6a45, owlD: 0x6f4a2f, green: 0x3bb273, red: 0xe5484d, blue: 0x2fa4e7,
  tan: 0xe9b47c, wood: 0xd9a066, leaf: 0x58b368, pot: 0xe85e9c,
};
// màu thương hiệu (config/brand.js) thay cho tím / vàng / hồng mặc định
(() => {
  const c = (window.BRAND && window.BRAND.colors) || {}; const hex = (v) => parseInt(String(v || '').replace('#', ''), 16);
  const shade = (n, t) => { const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; const f = (v) => Math.max(0, Math.min(255, Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t))); return (f(r) << 16) | (f(g) << 8) | f(b); };
  if (c.primary && /^#?[0-9a-f]{6}$/i.test(c.primary)) { const p = hex(c.primary); K.purple = p; K.purpleD = shade(p, -0.25); K.purpleL = shade(p, 0.75); K.lav = shade(p, 0.92); }
  if (c.accent && /^#?[0-9a-f]{6}$/i.test(c.accent)) { const a = hex(c.accent); K.yellow = a; K.yellowD = shade(a, -0.1); }
  if (c.pink && /^#?[0-9a-f]{6}$/i.test(c.pink)) { K.pink = hex(c.pink); K.pot = K.pink; K.pinkL = shade(K.pink, 0.55); }
})();

// ---------- tiện ích tạo khối ----------
const MATS = new Map();
function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!MATS.has(key)) MATS.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0, ...o }));
  return MATS.get(key);
}
function mesh(geo, color, o) { const m = new THREE.Mesh(geo, mat(color, o)); m.castShadow = true; m.receiveShadow = true; return m; }
const Sph = (r, c, o) => mesh(new THREE.SphereGeometry(r, 28, 18), c, o);
const Box = (w, h, d, c, o) => mesh(new THREE.BoxGeometry(w, h, d), c, o);
const Cyl = (rt, rb, h, c, o, seg = 24) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), c, o);
const Cone = (r, h, c, o) => mesh(new THREE.ConeGeometry(r, h, 20), c, o);
const Tor = (r, t, c, o) => mesh(new THREE.TorusGeometry(r, t, 12, 40), c, o);
const Cap = (r, l, c, o) => mesh(new THREE.CapsuleGeometry(r, l, 6, 14), c, o);
function at(o, x = 0, y = 0, z = 0) { o.position.set(x, y, z); return o; }
function sc(o, x, y = x, z = x) { o.scale.set(x, y, z); return o; }
function rot(o, x = 0, y = 0, z = 0) { o.rotation.set(x, y, z); return o; }
function grp(...kids) { const g = new THREE.Group(); kids.forEach((k) => k && g.add(k)); return g; }
function eye(r = 0.06, iris = K.ink) {
  return grp(Sph(r, iris, { roughness: 0.3 }), at(Sph(r * 0.32, K.white, { roughness: 0.2 }), r * 0.35, r * 0.35, r * 0.75));
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.userData = { canvas: c, ctx }; return t;
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function pawPath(ctx, x, y, s) {
  ctx.beginPath(); ctx.ellipse(x, y + s * 0.25, s * 0.5, s * 0.42, 0, 0, Math.PI * 2); ctx.fill();
  [[-0.55, -0.35], [-0.2, -0.7], [0.2, -0.7], [0.55, -0.35]].forEach(([dx, dy]) => { ctx.beginPath(); ctx.ellipse(x + dx * s, y + dy * s, s * 0.2, s * 0.25, 0, 0, Math.PI * 2); ctx.fill(); });
}

// ---------- đồ nội thất ----------
function desk(w = 2, d = 1, top = K.white) {
  const g = grp(at(Box(w, 0.1, d, top), 0, 0.85, 0));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => g.add(at(Cyl(0.04, 0.04, 0.82, K.purpleL), sx * (w / 2 - 0.1), 0.41, sz * (d / 2 - 0.1))));
  return g;
}
function laptop(screenColor = K.purple) {
  const g = grp(at(Box(0.72, 0.04, 0.48, 0xdedbee), 0, 0.02, 0));
  const lid = grp(at(Box(0.72, 0.46, 0.03, K.purpleD), 0, 0.23, 0));
  const screen = at(new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.38), new THREE.MeshBasicMaterial({ color: screenColor })), 0, 0.23, -0.017);
  screen.rotation.y = Math.PI; lid.add(screen);
  const logo = at(new THREE.Mesh(new THREE.CircleGeometry(0.07, 20), new THREE.MeshBasicMaterial({ color: K.yellow })), 0, 0.25, 0.017); lid.add(logo);
  lid.position.set(0, 0.04, 0.23); lid.rotation.x = 0.28; g.add(lid);
  g.userData.screen = screen; return g;
}
function stool(color = K.pink) { return grp(at(Cyl(0.32, 0.32, 0.1, color), 0, 0.55, 0), at(Cyl(0.05, 0.05, 0.5, K.purpleL), 0, 0.27, 0), at(Cyl(0.25, 0.25, 0.04, K.purpleL), 0, 0.02, 0)); }
function plant(s = 1) {
  const g = grp(at(Cyl(0.28, 0.22, 0.45, K.pot), 0, 0.22, 0), at(Cyl(0.27, 0.27, 0.04, 0x8b5e3c), 0, 0.44, 0));
  [[0, 0.75, 0, 0.3], [0.16, 0.62, 0.08, 0.22], [-0.15, 0.65, -0.05, 0.24], [0.02, 0.98, 0.02, 0.2]].forEach(([x, y, z, r]) => g.add(at(Sph(r, K.leaf), x, y, z)));
  return sc(g, s);
}

// ================== NHÂN VẬT ==================
// 🐕 Husky – Trợ lý Tổng hợp (gõ máy, vẫy đuôi cong, đội vương miện)
function husky() {
  const GR = 0x6b7486, WH = 0xf8fafc;
  const g = new THREE.Group();
  const body = grp(sc(Sph(0.42, GR), 1, 1.05, 0.9), at(sc(Sph(0.31, WH), 1, 1.12, 0.62), 0, -0.02, 0.2),
    at(rot(Tor(0.3, 0.045, K.pink), Math.PI / 2 - 0.15, 0, 0), 0, 0.36, 0.02), at(Sph(0.055, K.yellow, { metalness: 0.5 }), 0, 0.3, 0.3));
  g.add(body);
  const head = grp(Sph(0.33, GR), at(sc(Sph(0.27, WH), 1.12, 0.92, 0.85), 0, -0.05, 0.1),
    at(rot(Cone(0.075, 0.24, GR), Math.PI, 0, 0), 0, 0.15, 0.28),
    at(sc(Sph(0.15, WH), 1.15, 0.85, 1.15), 0, -0.1, 0.27), at(Sph(0.055, K.ink, { roughness: 0.3 }), 0, -0.05, 0.43),
    at(eye(0.055, 0x3b9cff), -0.13, 0.05, 0.28), at(eye(0.055, 0x3b9cff), 0.13, 0.05, 0.28),
    at(Sph(0.03, WH), -0.13, 0.16, 0.28), at(Sph(0.03, WH), 0.13, 0.16, 0.28),
    at(rot(Box(0.08, 0.02, 0.02, 0xd24b7e), 0.3, 0, 0), 0, -0.21, 0.33));
  for (const sx of [-1, 1]) head.add(at(rot(Cone(0.12, 0.32, GR), 0, 0, -sx * 0.18), sx * 0.18, 0.33, -0.02), at(rot(Cone(0.07, 0.2, WH), 0, 0, -sx * 0.18), sx * 0.18, 0.31, 0.03));
  at(head, 0, 0.64, 0.02); g.add(head);
  const pawL = at(Sph(0.1, WH), -0.2, -0.27, 0.45), pawR = at(Sph(0.1, WH), 0.2, -0.27, 0.45);
  g.add(pawL, pawR);
  const tail = new THREE.Group(); tail.position.set(0, -0.05, -0.36); g.add(tail);
  const curl = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.075, 10, 20, Math.PI * 1.35), mat(GR)); curl.rotation.set(0, Math.PI / 2, 0.6); curl.position.set(0, 0.17, -0.06); curl.castShadow = true; tail.add(curl);
  tail.add(at(Sph(0.08, WH), 0, 0.28, 0.08));
  const crown = new THREE.Group(); crown.add(Cyl(0.17, 0.19, 0.12, K.yellow, { metalness: 0.4, roughness: 0.35 }, 20));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; crown.add(at(Cone(0.045, 0.12, K.yellow, { metalness: 0.4, roughness: 0.35 }), Math.cos(a) * 0.15, 0.11, Math.sin(a) * 0.15)); }
  crown.add(at(Sph(0.035, K.pink), 0, 0.02, 0.19)); at(crown, 0, 1.15, 0); g.add(crown);
  g.userData.tick = (t, sp) => {
    const s2 = 9 * sp;
    pawL.position.y = -0.27 + Math.max(0, Math.sin(t * s2)) * 0.07;
    pawR.position.y = -0.27 + Math.max(0, Math.sin(t * s2 + Math.PI)) * 0.07;
    tail.rotation.z = Math.sin(t * 8) * 0.35;
    head.rotation.z = Math.sin(t * 1.3) * 0.06; head.rotation.x = 0.12 + Math.sin(t * 2.6) * 0.03;
    crown.rotation.y = t * 0.8; crown.position.y = 1.15 + Math.sin(t * 2) * 0.03;
  };
  return g;
}

// 🦉 Cú mèo – Nghiên cứu Thị trường (bay vòng, vỗ cánh, cầm kính lúp)
function owl() {
  const g = new THREE.Group();
  g.add(sc(Sph(0.32, K.owl), 1, 1.15, 0.95), at(sc(Sph(0.24, K.cream), 1, 1.1, 0.6), 0, -0.06, 0.15));
  for (const sx of [-1, 1]) {
    g.add(at(rot(Cyl(0.13, 0.13, 0.04, K.cream), Math.PI / 2, 0, 0), sx * 0.12, 0.14, 0.26));
    g.add(at(Sph(0.075, K.yellow, { roughness: 0.3 }), sx * 0.12, 0.14, 0.29), at(Sph(0.045, K.ink, { roughness: 0.2 }), sx * 0.12, 0.14, 0.35), at(Sph(0.015, K.white), sx * 0.12 + 0.02, 0.16, 0.39));
    g.add(at(rot(Cone(0.06, 0.2, K.owlD), 0, 0, -sx * 0.45), sx * 0.2, 0.4, 0));
  }
  g.add(at(rot(Cone(0.045, 0.11, K.yellowD), Math.PI, 0, 0), 0, 0.03, 0.31));
  const wings = [-1, 1].map((sx) => { const p = new THREE.Group(); p.position.set(sx * 0.28, 0.08, -0.02); p.add(at(sc(Sph(0.22, K.owlD), 1.4, 0.4, 0.8), sx * 0.2, 0, 0)); g.add(p); return p; });
  g.add(at(Sph(0.05, K.yellowD), -0.1, -0.38, 0.05), at(Sph(0.05, K.yellowD), 0.1, -0.38, 0.05));
  const lens = grp(Tor(0.11, 0.022, K.ink), at(new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), new THREE.MeshStandardMaterial({ color: 0xbfe7ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide })), 0, 0, 0), at(Cyl(0.02, 0.02, 0.2, K.wood), 0, -0.2, 0));
  at(lens, 0.05, -0.55, 0.12); lens.rotation.z = 0.3; g.add(lens);
  g.userData.tick = (t, sp) => {
    const f = Math.sin(t * 11 * sp);
    wings[0].rotation.z = f * 0.9 + 0.15; wings[1].rotation.z = -f * 0.9 - 0.15;
    lens.rotation.z = 0.3 + Math.sin(t * 2) * 0.2;
  };
  return g;
}

// 🦜 Vẹt – NV Ads (cầm loa, sóng quảng cáo lan ra)
function parrot() {
  const g = new THREE.Group();
  const body = grp(sc(Sph(0.25, K.green), 1, 1.3, 0.9), at(sc(Sph(0.16, 0x8fe0a8), 1, 1.2, 0.5), 0, -0.05, 0.14));
  g.add(body);
  const head = grp(Sph(0.2, K.red), at(rot(Cone(0.07, 0.16, K.yellow), Math.PI * 0.62, 0, 0), 0, -0.03, 0.2),
    at(sc(Sph(0.07, K.white), 1, 1, 0.5), -0.1, 0.05, 0.14), at(sc(Sph(0.07, K.white), 1, 1, 0.5), 0.1, 0.05, 0.14),
    at(eye(0.035), -0.1, 0.05, 0.17), at(eye(0.035), 0.1, 0.05, 0.17), at(rot(Cone(0.05, 0.16, K.yellow), 0, 0, 0), 0, 0.22, -0.02));
  at(head, 0, 0.42, 0.04); g.add(head);
  const wingL = at(sc(Sph(0.15, K.blue), 0.4, 1, 0.85), -0.22, 0, -0.02); const wingR = at(sc(Sph(0.15, K.blue), 0.4, 1, 0.85), 0.22, 0, -0.02);
  g.add(wingL, wingR, at(rot(Cone(0.09, 0.55, K.blue), Math.PI - 0.35, 0, 0), 0, -0.42, -0.14), at(rot(Cone(0.06, 0.45, K.red), Math.PI - 0.5, 0, 0.2), 0.05, -0.4, -0.12));
  g.add(at(Sph(0.045, K.ink), -0.07, -0.33, 0.05), at(Sph(0.045, K.ink), 0.07, -0.33, 0.05));
  const mega = grp(rot(Cone(0.17, 0.42, K.pink, { side: THREE.DoubleSide }), 0, 0, Math.PI / 2), at(rot(Cyl(0.04, 0.04, 0.16, K.ink), 0, 0, Math.PI / 2), -0.25, 0, 0));
  at(mega, 0.42, 0.08, 0.12); mega.rotation.y = -0.35; g.add(mega);
  const rings = [0, 1, 2].map(() => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 8, 32), new THREE.MeshBasicMaterial({ color: K.pink, transparent: true })); r.rotation.y = Math.PI / 2 - 0.35; g.add(r); return r; });
  g.userData.tick = (t, sp) => {
    body.position.y = Math.abs(Math.sin(t * 3.2 * sp)) * 0.05;
    head.position.y = 0.42 + body.position.y; head.rotation.z = Math.sin(t * 1.7) * 0.18; head.rotation.x = Math.sin(t * 6 * sp) * 0.06;
    wingR.rotation.z = -0.3 - Math.abs(Math.sin(t * 3.2 * sp)) * 0.3;
    rings.forEach((r, i) => {
      const u = (t * 0.6 * sp + i / 3) % 1;
      const d = 0.62 + u * 1.3;
      r.position.set(Math.cos(-0.35) * d, 0.08, 0.12 + Math.sin(0.35) * d * 0.95);
      r.scale.setScalar(1 + u * 2.4); r.material.opacity = (1 - u) * 0.85;
    });
  };
  return g;
}

// 🐈 Mèo – NV Admin Sàn (đóng dấu hộp trên băng chuyền)
function cat() {
  const g = new THREE.Group();
  g.add(sc(Sph(0.35, K.grey), 1, 1.05, 0.9), at(sc(Sph(0.24, K.white), 1, 1.1, 0.6), 0, -0.04, 0.18));
  const head = grp(Sph(0.28, K.grey), at(sc(Sph(0.13, K.white), 1.3, 0.8, 0.8), 0, -0.08, 0.2), at(Sph(0.035, K.pink), 0, -0.04, 0.29),
    at(eye(0.05, 0x2f9e6a), -0.11, 0.04, 0.23), at(eye(0.05, 0x2f9e6a), 0.11, 0.04, 0.23));
  for (const sx of [-1, 1]) {
    head.add(at(rot(Cone(0.1, 0.22, K.grey), 0, 0, -sx * 0.25), sx * 0.15, 0.27, 0), at(rot(Cone(0.055, 0.13, K.pinkL), 0, 0, -sx * 0.25), sx * 0.15, 0.25, 0.05));
    for (const k of [-1, 0, 1]) head.add(at(rot(Box(0.22, 0.006, 0.006, K.white), 0, 0, k * 0.15 * sx), sx * 0.24, -0.07 + k * 0.025, 0.2));
    head.add(at(rot(Box(0.06, 0.02, 0.01, 0x7c7a90), 0, 0, sx * 0.4), sx * 0.08, 0.2, 0.22));
  }
  at(head, 0, 0.52, 0.03); g.add(head);
  const tail = new THREE.Group(); tail.position.set(0.1, -0.2, -0.3); g.add(tail);
  const seg = []; for (let i = 0; i < 7; i++) { const s = Sph(0.065 - i * 0.004, i === 6 ? K.white : K.grey); tail.add(s); seg.push(s); }
  const paw = new THREE.Group(); paw.position.set(0.22, 0.05, 0.2); paw.add(at(Sph(0.09, K.white), 0, 0, 0.22)); g.add(paw);
  const stamp = at(Box(0.12, 0.08, 0.12, K.purple), 0, -0.07, 0.28); paw.add(stamp);
  g.userData.tick = (t, sp) => {
    seg.forEach((s, i) => s.position.set(Math.sin(t * 2 + i * 0.5) * 0.05 * i, i * 0.09, -Math.sin(i * 0.35) * 0.12));
    const cyc = (t * 1.1 * sp) % 1;
    paw.rotation.x = cyc < 0.15 ? 0.9 * (cyc / 0.15) : cyc < 0.3 ? 0.9 * (1 - (cyc - 0.15) / 0.15) : 0;
    head.rotation.y = Math.sin(t * 0.9) * 0.25; head.rotation.z = Math.sin(t * 1.4) * 0.06;
  };
  return g;
}

// 🐹 Hamster – NV Kho (chạy trong vòng quay)
function hamster() {
  const g = new THREE.Group();
  const body = grp(sc(Sph(0.22, K.tan), 1.25, 0.95, 1), at(sc(Sph(0.15, K.white), 1.1, 0.9, 0.8), 0.12, -0.05, 0),
    at(Sph(0.15, K.tan), 0.24, 0.06, 0), at(sc(Sph(0.08, K.white), 1, 0.9, 1), 0.31, 0.01, 0.08), at(sc(Sph(0.08, K.white), 1, 0.9, 1), 0.31, 0.01, -0.08),
    at(Sph(0.03, K.pink), 0.4, 0.06, 0), at(eye(0.032), 0.33, 0.12, 0.09), at(eye(0.032), 0.33, 0.12, -0.09),
    at(Sph(0.05, K.pinkL), 0.18, 0.2, 0.1), at(Sph(0.05, K.pinkL), 0.18, 0.2, -0.1));
  g.add(body);
  const legs = [[0.12, 0.09], [0.12, -0.09], [-0.14, 0.09], [-0.14, -0.09]].map(([x, z]) => { const l = at(Sph(0.045, K.pinkL), x, -0.2, z); g.add(l); return { l, x }; });
  g.userData.tick = (t, sp) => {
    const s = 16 * sp;
    body.position.y = Math.abs(Math.sin(t * s)) * 0.04;
    legs.forEach(({ l, x }, i) => { const ph = t * s + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0); l.position.x = x + Math.sin(ph) * 0.06; l.position.y = -0.2 + Math.max(0, Math.cos(ph)) * 0.04; });
  };
  return g;
}
function wheel() {
  const g = new THREE.Group();
  const spin = new THREE.Group(); spin.position.y = 1.05; g.add(spin);
  for (const z of [-0.28, 0.28]) {
    spin.add(at(Tor(0.8, 0.045, K.purple), 0, 0, z));
    for (let i = 0; i < 6; i++) { const s = Box(1.58, 0.025, 0.025, K.purpleL); s.rotation.z = (i / 6) * Math.PI; s.position.z = z; spin.add(s); }
  }
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; spin.add(at(rot(Cyl(0.018, 0.018, 0.56, K.yellow), Math.PI / 2, 0, 0), Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0)); }
  spin.add(rot(Cyl(0.06, 0.06, 0.62, K.yellowD), Math.PI / 2, 0, 0));
  for (const z of [-0.36, 0.36]) {
    g.add(at(rot(Cyl(0.04, 0.04, 1.2, K.purpleD), 0, 0, 0.45), -0.27, 0.5, z), at(rot(Cyl(0.04, 0.04, 1.2, K.purpleD), 0, 0, -0.45), 0.27, 0.5, z));
  }
  g.add(at(Box(1.6, 0.06, 1, K.purpleL), 0, 0.03, 0));
  g.userData.spin = spin; return g;
}

// 🐰 Thỏ – NV Kế toán (bấm máy tính, xu bật lên)
function bunny() {
  const g = new THREE.Group();
  g.add(sc(Sph(0.3, 0xf7f5ff), 1, 1.1, 0.9), at(Sph(0.1, K.white), 0, -0.1, -0.3));
  const head = grp(Sph(0.25, 0xf7f5ff), at(eye(0.05), -0.1, 0.04, 0.2), at(eye(0.05), 0.1, 0.04, 0.2), at(Sph(0.035, K.pink), 0, -0.04, 0.24),
    at(Box(0.06, 0.05, 0.02, K.white), 0, -0.1, 0.22), at(sc(Sph(0.045, K.pinkL), 1, 0.6, 0.4), -0.16, -0.05, 0.19), at(sc(Sph(0.045, K.pinkL), 1, 0.6, 0.4), 0.16, -0.05, 0.19));
  const ears = [-1, 1].map((sx) => { const p = new THREE.Group(); p.position.set(sx * 0.1, 0.2, 0); p.add(at(Cap(0.065, 0.42, 0xf7f5ff), 0, 0.28, 0), at(sc(Cap(0.035, 0.36, K.pinkL), 1, 1, 0.5), 0, 0.28, 0.04)); head.add(p); return p; });
  head.add(at(rot(Cyl(0.06, 0.06, 0.01, K.ink), Math.PI / 2, 0, 0), -0.1, 0.04, 0.245), at(rot(Cyl(0.06, 0.06, 0.01, K.ink), Math.PI / 2, 0, 0), 0.1, 0.04, 0.245), at(Box(0.08, 0.01, 0.01, K.ink), 0, 0.04, 0.25));
  at(head, 0, 0.47, 0.02); g.add(head);
  const pawL = at(Sph(0.08, 0xf7f5ff), -0.16, -0.12, 0.32), pawR = at(Sph(0.08, 0xf7f5ff), 0.16, -0.12, 0.32); g.add(pawL, pawR);
  g.userData.tick = (t, sp) => {
    ears[0].rotation.z = 0.15 + Math.sin(t * 2.2) * 0.12; ears[1].rotation.z = -0.15 - Math.max(0, Math.sin(t * 3.1)) * 0.3;
    pawR.position.y = -0.12 + Math.max(0, Math.sin(t * 8 * sp)) * 0.06; pawL.position.y = -0.12 + Math.max(0, Math.sin(t * 8 * sp + 2)) * 0.05;
    head.rotation.x = 0.15 + Math.sin(t * 1.5) * 0.04;
  };
  return g;
}

// 🐶 Pug – CSKH: ngồi trong ổ, đeo tai nghe, cầm điện thoại trả lời khách
function pugCare() {
  const FA = 0xe3c08f, FL = 0xf3dcb4, BK = 0x2a2420;
  const g = grp(at(rot(Tor(0.6, 0.21, K.pink), Math.PI / 2, 0, 0), 0, 0.17, 0), at(Cyl(0.6, 0.6, 0.1, K.pinkL), 0, 0.06, 0));
  const k = new THREE.Group(); at(k, 0, 0.12, 0); g.add(k);
  k.add(at(sc(Sph(0.31, FA), 1.05, 1.0, 0.92), 0, 0.42, 0), at(sc(Sph(0.2, FL), 1, 1.1, 0.6), 0, 0.38, 0.17));
  k.add(at(rot(Tor(0.24, 0.035, 0x14b8a6), Math.PI / 2 - 0.2, 0, 0), 0, 0.64, 0.03));
  const head = grp(sc(Sph(0.27, FA), 1.08, 0.95, 0.95),
    at(sc(Sph(0.16, BK), 1.3, 0.9, 0.75), 0, -0.07, 0.19), at(sc(Sph(0.06, 0x000000, { roughness: 0.3 }), 1.3, 0.8, 1), 0, -0.02, 0.3),
    at(eye(0.065), -0.12, 0.05, 0.2), at(eye(0.065), 0.12, 0.05, 0.2),
    at(rot(Box(0.16, 0.018, 0.02, 0xb08a5a), 0, 0, 0.12), -0.02, 0.16, 0.23), at(rot(Box(0.12, 0.018, 0.02, 0xb08a5a), 0, 0, -0.15), 0.03, 0.2, 0.21),
    at(sc(Box(0.07, 0.03, 0.06, 0xf27aa6), 1, 1, 1), 0, -0.17, 0.27));
  for (const sx of [-1, 1]) {
    head.add(at(rot(sc(Sph(0.085, BK), 1, 0.55, 1.2), 0.3, 0, sx * 0.6), sx * 0.21, 0.17, 0.04));
    head.add(at(rot(Cyl(0.08, 0.08, 0.06, K.ink), 0, 0, Math.PI / 2), sx * 0.29, 0.0, 0));
  }
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 8, 24, Math.PI), mat(K.ink)); head.add(band);
  head.add(at(rot(Cyl(0.012, 0.012, 0.22, K.ink), 0.3, 0, 1.1), 0.2, -0.1, 0.1), at(Sph(0.035, 0x14b8a6), 0.1, -0.16, 0.22));
  at(head, 0, 0.84, 0.02); k.add(head);
  const phone = grp(Box(0.14, 0.24, 0.025, K.ink), at(new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.2), new THREE.MeshBasicMaterial({ color: 0x5eead4 })), 0, 0, -0.014));
  phone.children[1].rotation.y = Math.PI;
  const pawL = at(Sph(0.07, FA), -0.09, 0.42, 0.3), pawR = at(Sph(0.07, FA), 0.09, 0.42, 0.3);
  at(phone, 0, 0.5, 0.33); phone.rotation.x = -0.5; k.add(phone, pawL, pawR);
  const tail = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.04, 8, 16, Math.PI * 1.6), mat(FA)); tail.position.set(0, 0.5, -0.3); tail.rotation.y = Math.PI / 2; k.add(tail);
  g.userData.tick = (t, sp) => {
    pawR.position.y = 0.42 + Math.max(0, Math.sin(t * 9 * sp)) * 0.05; pawL.position.y = 0.42 + Math.max(0, Math.sin(t * 9 * sp + 1.7)) * 0.04;
    head.rotation.z = Math.sin(t * 1.2) * 0.12; head.rotation.x = 0.22 + Math.sin(t * 2.4) * 0.05;
    tail.rotation.x = Math.sin(t * 9) * 0.4;
  };
  return g;
}

// 🦁 Boss – Sư Tử Vàng: vương miện, áo choàng vua, cà vạt tím, chống gậy đi kiểm tra
function lion() {
  const GO = 0xf2b33d, CR = 0xfde7b0, MA = 0xc8641c, MD = 0xa94f12;
  const g = new THREE.Group();
  const legs = [-1, 1].map((sx) => { const p = new THREE.Group(); p.position.set(sx * 0.16, 0.62, 0); p.add(at(Cap(0.13, 0.3, GO), 0, -0.3, 0), at(sc(Sph(0.13, GO), 1, 0.6, 1.3), 0, -0.58, 0.05)); g.add(p); return p; });
  const torso = new THREE.Group(); g.add(torso);
  torso.add(at(sc(Sph(0.42, GO), 1, 1.12, 0.85), 0, 1.0, 0), at(sc(Sph(0.3, CR), 1, 1.1, 0.55), 0, 0.97, 0.17));
  torso.add(at(Sph(0.065, K.purpleD), 0, 1.32, 0.33), at(rot(Cone(0.085, 0.38, K.purple), Math.PI, 0, 0), 0, 1.09, 0.35), at(Box(0.04, 0.12, 0.02, K.yellow), 0, 1.06, 0.41));
  const head = new THREE.Group();
  const mane = grp(at(Sph(0.44, MA), 0, 0.02, -0.12));
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; mane.add(at(Sph(0.15, i % 2 ? MA : MD), Math.cos(a) * 0.38, Math.sin(a) * 0.38 + 0.02, 0.02)); }
  head.add(mane);
  head.add(Sph(0.3, GO), at(sc(Sph(0.16, CR), 1.4, 0.85, 1), 0, -0.1, 0.22), at(rot(sc(Cone(0.06, 0.07, 0x5b2a12), 1.4, 1, 0.8), Math.PI, 0, 0), 0, -0.02, 0.34),
    at(eye(0.05, 0x7a3e12), -0.12, 0.07, 0.25), at(eye(0.05, 0x7a3e12), 0.12, 0.07, 0.25),
    at(rot(Box(0.12, 0.028, 0.02, MD), 0, 0, -0.2), -0.12, 0.16, 0.27), at(rot(Box(0.12, 0.028, 0.02, MD), 0, 0, 0.2), 0.12, 0.16, 0.27),
    at(Box(0.1, 0.012, 0.01, 0x5b2a12), 0, -0.17, 0.3));
  for (const sx of [-1, 1]) head.add(at(Sph(0.09, GO), sx * 0.26, 0.3, 0.02), at(sc(Sph(0.055, 0xf5c7a0), 1, 1, 0.5), sx * 0.26, 0.3, 0.07));
  // 👑 vương miện vua
  const crown = new THREE.Group();
  const GOLD = { metalness: 0.65, roughness: 0.28 };
  crown.add(Cyl(0.21, 0.23, 0.17, K.yellow, GOLD, 24), at(Tor(0.225, 0.03, K.yellowD, GOLD), 0, -0.08, 0));
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; crown.add(at(Cone(0.055, 0.17, K.yellow, GOLD), Math.cos(a) * 0.19, 0.16, Math.sin(a) * 0.19), at(Sph(0.028, K.white, { roughness: 0.2 }), Math.cos(a) * 0.19, 0.26, Math.sin(a) * 0.19)); }
  [[0, 0xe5484d], [Math.PI / 2, 0x2fa4e7], [Math.PI, 0x22a565], [-Math.PI / 2, 0x6e61ef]].forEach(([a, c]) => crown.add(at(Sph(0.04, c, { roughness: 0.15, metalness: 0.2 }), Math.sin(a) * 0.225, 0.01, Math.cos(a) * 0.225)));
  crown.add(at(Sph(0.05, 0xe5484d, { roughness: 0.15 }), 0, 0.2, 0), at(Cyl(0.19, 0.19, 0.12, 0xb91c3c), 0, 0.08, 0));
  at(crown, 0, 0.56, 0.02); crown.scale.setScalar(1.2); crown.rotation.z = -0.08; head.add(crown);
  at(head, 0, 1.74, 0.02); g.add(head);
  // áo choàng vua: nhung đỏ, viền lông trắng chấm đen
  const cape = new THREE.Group(); cape.position.set(0, 1.5, -0.05); g.add(cape);
  const CL = Math.PI * 1.15;
  const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.66, 1.42, 28, 1, true, Math.PI - CL / 2, CL), new THREE.MeshStandardMaterial({ color: 0xb91c3c, roughness: 0.6, side: THREE.DoubleSide }));
  cloth.position.y = -0.68; cloth.castShadow = true; cape.add(cloth);
  const lining = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.65, 1.4, 28, 1, true, Math.PI - CL / 2, CL), new THREE.MeshStandardMaterial({ color: K.yellow, roughness: 0.5, side: THREE.BackSide }));
  lining.position.y = -0.68; cape.add(lining);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.085, 10, 28), mat(0xffffff)); collar.rotation.x = Math.PI / 2; collar.scale.set(1, 0.8, 1); cape.add(collar);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; cape.add(at(sc(Sph(0.022, K.ink), 1, 1.6, 1), Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.32)); }
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.05, 8, 40, CL), mat(0xffffff)); hem.rotation.set(Math.PI / 2, 0, Math.PI / 2 - CL / 2 + Math.PI); hem.position.y = -1.38; cape.add(hem);
  cape.add(at(Sph(0.06, K.yellow, GOLD), 0, -0.02, 0.36));
  const armL = new THREE.Group(); armL.position.set(-0.4, 1.28, -0.05); armL.add(at(Cap(0.09, 0.28, GO), 0, -0.22, 0)); armL.rotation.set(0.6, 0, -0.25); g.add(armL);
  const armR = new THREE.Group(); armR.position.set(0.4, 1.28, 0); armR.add(at(Cap(0.09, 0.28, GO), 0, -0.22, 0), at(Sph(0.1, GO), 0, -0.42, 0)); g.add(armR);
  const cane = grp(at(Cyl(0.028, 0.028, 1.05, 0x4a2a14), 0, -0.52, 0), at(new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.03, 8, 16, Math.PI), mat(K.yellow, { metalness: 0.5, roughness: 0.3 })), -0.09, 0.0, 0), at(Sph(0.035, K.yellow, { metalness: 0.5 }), 0, -1.05, 0));
  cane.position.set(0, -0.42, 0.05); armR.add(cane);
  const tail = new THREE.Group(); tail.position.set(0, 0.8, -0.32); g.add(tail);
  const tseg = []; for (let i = 0; i < 8; i++) { const m = Sph(i === 7 ? 0.11 : 0.05, i === 7 ? MD : GO); tail.add(m); tseg.push(m); }
  g.userData.tick = (t, walking, tapping) => {
    const w = walking ? Math.sin(t * 7) : 0;
    legs[0].rotation.x = w * 0.5; legs[1].rotation.x = -w * 0.5;
    torso.position.y = walking ? Math.abs(Math.sin(t * 7)) * 0.04 : 0; head.position.y = 1.74 + torso.position.y;
    armR.rotation.x = walking ? -w * 0.35 : tapping ? -0.3 + Math.max(0, Math.sin(t * 6)) * -0.25 : -0.2;
    head.rotation.x = tapping ? 0.15 + Math.sin(t * 3) * 0.12 : 0; head.rotation.y = tapping ? Math.sin(t * 1.3) * 0.2 : 0;
    mane.rotation.z = Math.sin(t * 2) * 0.05;
    cape.rotation.x = walking ? -0.12 - Math.abs(Math.sin(t * 7)) * 0.08 : -0.03 + Math.sin(t * 1.5) * 0.02;
    crown.position.y = 0.56 + torso.position.y * 0.3;
    tseg.forEach((m, i) => m.position.set(Math.sin(t * 2 + i * 0.5) * 0.04 * i, 0.06 * i * (i > 4 ? 1.4 : 0.6), -0.09 * i));
  };
  return g;
}

// 🐺 Sói bảo vệ – mũ bảo vệ, đèn pin
function wolf() {
  const F = 0x7d8aa3, L = 0xe4e8f0, N = 0x24305e;
  const g = new THREE.Group();
  const legs = [-1, 1].map((sx) => { const p = new THREE.Group(); p.position.set(sx * 0.15, 0.6, 0); p.add(at(Cap(0.12, 0.3, N), 0, -0.28, 0), at(sc(Sph(0.12, K.ink), 1, 0.6, 1.35), 0, -0.56, 0.05)); g.add(p); return p; });
  const torso = grp(at(sc(Sph(0.38, N), 1, 1.15, 0.85), 0, 1.0, 0), at(sc(Sph(0.2, L), 1, 1.1, 0.5), 0, 1.12, 0.25), at(new THREE.Mesh(new THREE.OctahedronGeometry(0.07), mat(K.yellow, { metalness: 0.6, roughness: 0.3 })), 0.17, 1.18, 0.32), at(Box(0.62, 0.06, 0.55, K.ink), 0, 0.8, 0));
  g.add(torso);
  const head = grp(Sph(0.3, F), at(rot(sc(Cap(0.11, 0.22, L), 1, 1, 1), Math.PI / 2, 0, 0), 0, -0.07, 0.3), at(Sph(0.055, K.ink, { roughness: 0.3 }), 0, -0.03, 0.52),
    at(eye(0.045, 0xf59e0b), -0.11, 0.06, 0.24), at(eye(0.045, 0xf59e0b), 0.11, 0.06, 0.24),
    at(rot(Box(0.1, 0.022, 0.02, K.ink), 0, 0, 0.3), -0.11, 0.13, 0.26), at(rot(Box(0.1, 0.022, 0.02, K.ink), 0, 0, -0.3), 0.11, 0.13, 0.26),
    at(sc(Sph(0.12, L), 1, 1.2, 0.8), -0.18, -0.1, 0.12), at(sc(Sph(0.12, L), 1, 1.2, 0.8), 0.18, -0.1, 0.12));
  for (const sx of [-1, 1]) head.add(at(rot(Cone(0.09, 0.26, F), -0.15, 0, -sx * 0.2), sx * 0.17, 0.33, -0.04), at(rot(Cone(0.05, 0.15, K.pinkL), -0.15, 0, -sx * 0.2), sx * 0.17, 0.31, 0.0));
  const cap = grp(at(Cyl(0.27, 0.3, 0.16, N), 0, 0.24, 0), at(Cyl(0.29, 0.29, 0.03, K.yellow), 0, 0.17, 0), at(sc(Cyl(0.24, 0.24, 0.025, K.ink), 1, 1, 0.6), 0, 0.17, 0.22), at(new THREE.Mesh(new THREE.OctahedronGeometry(0.05), mat(K.yellow, { metalness: 0.6 })), 0, 0.26, 0.27));
  head.add(cap);
  at(head, 0, 1.62, 0.02); g.add(head);
  const armL = new THREE.Group(); armL.position.set(-0.38, 1.25, 0); armL.add(at(Cap(0.085, 0.26, N), 0, -0.2, 0), at(Sph(0.09, F), 0, -0.4, 0)); armL.rotation.z = -0.15; g.add(armL);
  const armR = new THREE.Group(); armR.position.set(0.38, 1.25, 0.05); armR.add(at(Cap(0.085, 0.26, N), 0, -0.2, 0), at(Sph(0.09, F), 0, -0.4, 0)); armR.rotation.x = -1.0; g.add(armR);
  const torch = grp(rot(Cyl(0.04, 0.05, 0.26, K.ink), Math.PI / 2, 0, 0), at(rot(Cyl(0.06, 0.06, 0.03, 0xfff3b0), Math.PI / 2, 0, 0), 0, 0, 0.14));
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.8, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
  beam.rotation.x = -Math.PI / 2; beam.position.z = 1.05; torch.add(beam);
  torch.position.set(0, -0.42, 0.08); torch.rotation.x = 1.0 - 0.35; armR.add(torch);
  const tail = grp(at(rot(sc(Sph(0.15, F), 0.8, 0.8, 2.2), 0.6, 0, 0), 0, 0, -0.18), at(sc(Sph(0.09, L), 0.8, 0.8, 1), 0, -0.18, -0.45)); tail.position.set(0, 0.78, -0.3); g.add(tail);
  g.userData.tick = (t, walking, scan) => {
    const w = walking ? Math.sin(t * 6.5) : 0;
    legs[0].rotation.x = w * 0.5; legs[1].rotation.x = -w * 0.5; armL.rotation.x = -w * 0.4;
    torso.position.y = walking ? Math.abs(w) * 0.03 : 0; head.position.y = 1.62 + torso.position.y;
    head.rotation.y = scan ? Math.sin(t * 1.4) * 0.6 : Math.sin(t * 0.7) * 0.1;
    armR.rotation.y = scan ? Math.sin(t * 1.4) * 0.5 : 0;
    tail.rotation.y = Math.sin(t * 4) * 0.4;
  };
  return g;
}

// ================== CẢNH ==================
export function mount(container, opts = {}) {
  const { agents = [], onPick = () => {}, kpi = null } = opts;
  const EN = opts.lang === 'en'; const L = (vi, en) => (EN ? en : vi);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { return null; }
  if (!renderer.getContext()) return null;

  const W = () => container.clientWidth || 800, H = () => container.clientHeight || 520;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(W(), H());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.display = 'block';

  const labels = new CSS2DRenderer();
  labels.setSize(W(), H());
  Object.assign(labels.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
  container.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, W() / H(), 0.1, 200);
  const HOME = { pos: new THREE.Vector3(-10.8, 21.5, 29.6), target: new THREE.Vector3(1.0, 0, 1.0) };
  const TOP = { pos: new THREE.Vector3(0, 40, 0.8), target: new THREE.Vector3(0, 0, 0.3) };
  const BASE_HOME = HOME.pos.clone(), BASE_TOP = TOP.pos.clone();
  const fitDist = () => { const k = Math.min(1.75, Math.max(1, 1.62 / (W() / H()))); HOME.pos.copy(BASE_HOME).sub(HOME.target).multiplyScalar(k).add(HOME.target); TOP.pos.copy(BASE_TOP).multiplyScalar(Math.min(1.9, Math.max(1, 1.45 / (W() / H())))); };
  fitDist();
  camera.position.copy(HOME.pos);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(HOME.target);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = 6; controls.maxDistance = 62; controls.maxPolarAngle = 1.38;
  controls.enableZoom = false; // bấm vào cảnh rồi mới cho lăn chuột zoom, tránh kẹt cuộn trang
  controls.update();

  // ánh sáng
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc8ff, 1.55));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7);
  sun.position.set(-6, 18, 10); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 15, bottom: -15, near: 1, far: 60 });
  sun.shadow.bias = -0.0008; sun.shadow.radius = 3;
  scene.add(sun);

  // ---- sàn & tường ----
  const FW = 29, FD = 19.5, WH = 4.6; // phòng rộng hơn
  const SX = FW / 22, SZ = FD / 15; // giãn vị trí các bàn theo phòng mới
  scene.add(at(Box(FW + 0.5, 0.45, FD + 0.5, K.purple), 0, -0.23, 0));
  const floorTex = canvasTex(1450, 975, (ctx, w, h) => {
    ctx.fillStyle = '#f7f5ff'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#dcd6fb'; ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y <= h; y += 50) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.fillStyle = 'rgba(110,97,239,.13)';
    [[180, 640, -0.4], [250, 600, -0.3], [330, 575, -0.15], [410, 565, 0], [490, 570, 0.1], [570, 590, 0.15], [650, 615, 0.2], [730, 640, 0.25]].forEach(([x, y], i) => pawPath(ctx, x, y + (i % 2 ? -18 : 18), 16));
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(FW, FD), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.005; floor.receiveShadow = true; scene.add(floor);

  const wallTex = canvasTex(1024, 256, (ctx, w, h) => {
    const gr = ctx.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#7d71f3'); gr.addColorStop(1, '#6155e0'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.08)'; for (let x = 40; x < w; x += 120) for (let y = 40; y < h; y += 110) pawPath(ctx, x + ((y / 110) % 2) * 60, y, 18);
  });
  wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85 });
  wallTex.repeat.set(2.9, 1.4);
  const back = new THREE.Mesh(new THREE.BoxGeometry(FW + 0.5, WH, 0.3), wallMat); back.position.set(0, WH / 2, -FD / 2 - 0.1); back.receiveShadow = true; scene.add(back);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.3, WH, FD + 0.5), wallMat); left.position.set(-FW / 2 - 0.1, WH / 2, 0); left.receiveShadow = true; scene.add(left);
  const right = new THREE.Mesh(new THREE.BoxGeometry(0.3, WH, FD + 0.5), wallMat); right.position.set(FW / 2 + 0.1, WH / 2, 0); right.receiveShadow = true; scene.add(right);
  scene.add(at(Box(FW + 0.8, 0.16, 0.42, K.yellow), 0, WH + 0.05, -FD / 2 - 0.1), at(Box(0.42, 0.16, FD + 0.6, K.yellow), -FW / 2 - 0.1, WH + 0.05, 0), at(Box(0.42, 0.16, FD + 0.6, K.yellow), FW / 2 + 0.1, WH + 0.05, 0));
  scene.add(at(Box(FW + 0.6, 0.45, 0.42, K.purple), 0, -0.23, FD / 2 + 0.1));

  // bảng thông tin Shopee — treo tường phải, to, dễ đọc
  const BW = 12.6, BH = 4.1, BY = 2.35;
  const screenTex = canvasTex(2048, 666, () => {});
  screenTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const short = (n) => { n = n || 0; const neg = n < 0; n = Math.abs(n); let r; if (n >= 1e9) r = (n / 1e9).toFixed(2).replace('.', L(',', '.')) + L(' tỷ', 'B'); else if (n >= 1e6) r = (n / 1e6).toFixed(1).replace('.', L(',', '.')) + L(' tr', 'M'); else if (n >= 1e3) r = Math.round(n / 1e3) + 'k'; else r = String(Math.round(n)); return (neg ? '-' : '') + r; };
  const delta = (a, b) => { if (!b) return null; return (a - b) / b; };
  const drawScreen = (k) => {
    const { ctx, canvas } = screenTex.userData; const w = canvas.width, h = canvas.height;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const gr = ctx.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#1d1938'); gr.addColorStop(1, '#2c2468'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ee4d2d'; ctx.fillRect(0, 0, w, 12);
    // tiêu đề
    ctx.fillStyle = '#ee4d2d'; roundRect(ctx, 40, 34, 74, 74, 18); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '800 50px Roboto, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('S', 77, 90); ctx.textAlign = 'left';
    ctx.fillStyle = '#fff'; ctx.font = '800 58px "Baloo 2", Roboto, sans-serif'; ctx.fillText(L('SHOPEE · HÔM NAY', 'SHOPEE · TODAY'), 134, 92);
    const now = new Date().toLocaleString(L('vi-VN', 'en-GB'), { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
    ctx.textAlign = 'right';
    const tag = k && k.live ? L('🔗 Dữ liệu thật', '🔗 Live data') : L('🧪 Dữ liệu mẫu', '🧪 Sample data');
    ctx.font = '700 30px Roboto, sans-serif'; const tw = ctx.measureText(tag).width + 40;
    ctx.fillStyle = k && k.live ? '#22a565' : '#5b4fd6'; roundRect(ctx, w - 40 - tw, 44, tw, 54, 27); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(tag, w - 60, 82);
    ctx.fillStyle = '#b9b2ff'; ctx.font = '500 30px Roboto, sans-serif'; ctx.fillText(L('cập nhật ', 'updated ') + now, w - 70 - tw, 82);
    ctx.textAlign = 'left';
    // 5 ô chỉ số
    const p = k?.prev || {};
    const pend = k?.todo ? (k.todo.cho_xac_nhan || 0) + (k.todo.cho_lay_hang || 0) : null;
    const roas = k && k.ads ? (k.revenue / k.ads).toFixed(1).replace('.', L(',', '.')) : '–';
    const tiles = [
      [L('Doanh số', 'Revenue'), k ? short(k.revenue) : '…', '#ffc93c', k ? delta(k.revenue, p.revenue) : null, null],
      [L('Đơn hàng', 'Orders'), k ? String(k.orders) : '…', '#ff8ab8', k ? delta(k.orders, p.orders) : null, k ? L(`${k.cancelled || 0} đơn hủy`, `${k.cancelled || 0} cancelled`) : ''],
      [L('Giá trị TB/đơn', 'Avg order value'), k ? short(k.aov) : '…', '#7ee2a8', k ? delta(k.aov, p.aov) : null, null],
      [L('Chi phí quảng cáo', 'Ad spend'), k ? short(k.ads) : '…', '#8fd0ff', null, `ROAS ${roas}`],
      [L('Đơn cần xử lý', 'Orders to process'), pend == null ? '…' : String(pend), '#ff9f5a', null, k?.todo ? L(`${k.todo.cho_xac_nhan} chờ xác nhận · ${k.todo.cho_lay_hang} chờ lấy`, `${k.todo.cho_xac_nhan} to confirm · ${k.todo.cho_lay_hang} to pick up`) : ''],
    ];
    const tW = (w - 80 - 4 * 22) / 5;
    tiles.forEach(([t, v, c, d, sub], i) => {
      const x = 40 + i * (tW + 22), y = 136, th = 236;
      ctx.fillStyle = 'rgba(255,255,255,.08)'; roundRect(ctx, x, y, tW, th, 26); ctx.fill();
      ctx.fillStyle = c; roundRect(ctx, x, y, 10, th, 5); ctx.fill();
      ctx.fillStyle = '#d6d1ff'; ctx.font = '600 32px Roboto, sans-serif'; ctx.fillText(t, x + 32, y + 56);
      ctx.fillStyle = c; ctx.font = '800 88px "Baloo 2", Roboto, sans-serif'; ctx.fillText(v, x + 30, y + 152);
      if (d != null) {
        const up = d >= 0; ctx.fillStyle = up ? '#4ade80' : '#ff6b6b'; ctx.font = '700 30px Roboto, sans-serif';
        ctx.fillText(`${up ? '▲' : '▼'} ${Math.abs(d * 100).toFixed(0)}% ` + L('so với hôm qua', 'vs yesterday'), x + 32, y + 208);
      } else if (sub) { ctx.fillStyle = '#b9b2ff'; ctx.font = '600 28px Roboto, sans-serif'; ctx.fillText(sub, x + 32, y + 208); }
    });
    // doanh số theo shop
    const py = 400, ph = 236, lw = 780;
    ctx.fillStyle = 'rgba(255,255,255,.06)'; roundRect(ctx, 40, py, lw, ph, 26); ctx.fill();
    ctx.fillStyle = '#d6d1ff'; ctx.font = '700 30px Roboto, sans-serif'; ctx.fillText(L('Doanh số theo shop', 'Revenue by shop'), 70, py + 48);
    const shops = (k?.shops || []).slice(0, 3); const smax = Math.max(1, ...shops.map((x) => x.revenue));
    const SC = ['#8b7ff5', '#ff8ab8', '#ffc93c'];
    shops.forEach((sh, i) => {
      const y = py + 88 + i * 42;
      ctx.fillStyle = '#fff'; ctx.font = '600 28px Roboto, sans-serif'; ctx.fillText(String(sh.name).slice(0, 14), 70, y + 10);
      const bx = 300, bw = 300; ctx.fillStyle = 'rgba(255,255,255,.1)'; roundRect(ctx, bx, y - 14, bw, 28, 14); ctx.fill();
      ctx.fillStyle = SC[i]; roundRect(ctx, bx, y - 14, Math.max(28, (sh.revenue / smax) * bw), 28, 14); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '700 28px Roboto, sans-serif'; ctx.fillText(`${short(sh.revenue)} · ${sh.orders}` + L(' đơn', ''), bx + bw + 18, y + 10);
    });
    if (k?.todo) { ctx.fillStyle = '#ffb27a'; ctx.font = '600 26px Roboto, sans-serif'; ctx.fillText(L(`⚠️ ${k.lowStock || 0} mã sắp hết hàng  ·  🚚 ${k.todo.dang_giao} đơn đang giao`, `⚠️ ${k.lowStock || 0} SKUs low on stock  ·  🚚 ${k.todo.dang_giao} in transit`), 70, py + ph - 18); }
    // doanh số theo giờ
    const rx = 40 + lw + 22, rw = w - 40 - rx;
    ctx.fillStyle = 'rgba(255,255,255,.06)'; roundRect(ctx, rx, py, rw, ph, 26); ctx.fill();
    ctx.fillStyle = '#d6d1ff'; ctx.font = '700 30px Roboto, sans-serif'; ctx.fillText(L('Doanh số theo giờ', 'Revenue by hour'), rx + 30, py + 48);
    const bars = k?.hourly || []; const max = Math.max(1, ...bars);
    const hourNow = +new Date().toLocaleString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', hour12: false });
    const step = (rw - 60) / 24, base = py + ph - 44;
    for (let i = 0; i < 24; i++) {
      const v = bars[i] || 0; const bh = (v / max) * 120;
      ctx.fillStyle = i === hourNow ? '#ffc93c' : i < hourNow ? '#8b7ff5' : 'rgba(255,255,255,.12)';
      roundRect(ctx, rx + 30 + i * step + step * 0.15, base - Math.max(6, bh), step * 0.7, Math.max(6, bh), 7); ctx.fill();
      if (i % 3 === 0) { ctx.fillStyle = '#9d96d8'; ctx.font = '500 24px Roboto, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(i + 'h', rx + 30 + i * step + step / 2, base + 32); ctx.textAlign = 'left'; }
    }
    screenTex.needsUpdate = true;
  };
  drawScreen(kpi);
  const board = grp(at(Box(0.18, BH + 0.4, BW + 0.4, K.ink), 0, 0, 0), at(Box(0.2, BH + 0.5, 0.12, K.yellow), 0, 0, BW / 2 + 0.26), at(Box(0.2, BH + 0.5, 0.12, K.yellow), 0, 0, -BW / 2 - 0.26));
  const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  boardFace.rotation.y = -Math.PI / 2; boardFace.position.x = -0.1; board.add(boardFace);
  at(board, FW / 2 - 0.12, BY, 0); scene.add(board);
  const BOARD_VIEW = { pos: new THREE.Vector3(FW / 2 - 13.4, BY + 3.9, 0), target: new THREE.Vector3(FW / 2, BY - 0.1, 0) };

  // biển tên trên tường sau
  const banTex = canvasTex(1400, 200, (ctx, w, h) => {
    ctx.fillStyle = '#1f1b3a'; roundRect(ctx, 0, 0, w, h, 40); ctx.fill();
    ctx.fillStyle = '#ffc93c'; ctx.textAlign = 'center'; let fs = 92; do { ctx.font = `800 ${fs}px "Baloo 2", Roboto, sans-serif`; fs -= 4; } while (ctx.measureText(L(`🐾 PHÒNG TMĐT · ${BRANDNAME}`, `🐾 E-COMMERCE OFFICE · ${BRANDNAME}`)).width > w - 80 && fs > 40); ctx.fillText(L(`🐾 PHÒNG TMĐT · ${BRANDNAME}`, `🐾 E-COMMERCE OFFICE · ${BRANDNAME}`), w / 2, 132);
  });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(7, 1), new THREE.MeshBasicMaterial({ map: banTex, transparent: true }));
  banner.position.set(0, WH - 0.95, -FD / 2 + 0.07); scene.add(banner);

  // đồng hồ tường (giờ Việt Nam)
  const clock = grp(rot(Cyl(0.55, 0.55, 0.08, K.white), Math.PI / 2, 0, 0), at(rot(Tor(0.55, 0.06, K.yellow), 0, 0, 0), 0, 0, 0.02));
  const hHand = at(Box(0.05, 0.28, 0.02, K.ink), 0, 0.14, 0.06), mHand = at(Box(0.035, 0.42, 0.02, K.purple), 0, 0.21, 0.07);
  const hPiv = grp(hHand), mPiv = grp(mHand); clock.add(hPiv, mPiv, at(Sph(0.05, K.pink), 0, 0, 0.08));
  at(clock, 7.4, WH - 1.4, -FD / 2 + 0.1); clock.scale.setScalar(1.25); scene.add(clock);

  // poster tường trái
  const posterTex = canvasTex(600, 400, (ctx, w, h) => {
    ctx.fillStyle = '#ffc93c'; roundRect(ctx, 0, 0, w, h, 30); ctx.fill();
    ctx.fillStyle = '#6e61ef'; pawPath(ctx, 300, 150, 60);
    ctx.fillStyle = '#1f1b3a'; ctx.font = '800 50px "Baloo 2", Roboto, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(L('Boss cần gì', 'Whatever pets'), 300, 290); ctx.fillText(L('Sen đều có!', 'need, we have!'), 300, 350);
  });
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.45), new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.8 }));
  poster.position.set(-FW / 2 + 0.07, 2.3, -3.3); poster.scale.setScalar(1.3); poster.rotation.y = Math.PI / 2; scene.add(poster);

  // ---- vị trí các phòng ----
  const Z = {
    'tong-hop': { x: 0, z: -4.4, color: 0xf5b82e },
    'thi-truong': { x: -6.6, z: -4, color: 0x3bb273 },
    'ke-toan': { x: 6.6, z: -4, color: 0x2fa4e7 },
    'ads': { x: -6.8, z: 1.3, color: 0xe85e9c },
    'admin-san': { x: -0.6, z: 1, color: 0x6e61ef },
    'kho': { x: 6.2, z: 1.3, color: 0xff8a3d },
    'cskh': { x: 9, z: 4.9, color: 0x14b8a6 },
  };
  const REPORT = { x: 2.4, z: 5.2 };
  const SHOPS = [{ x: -9.4, z: 4.4 }, { x: -8.4, z: 6.3 }, { x: -6.2, z: 6.6 }];
  [...Object.values(Z), REPORT, ...SHOPS].forEach((p) => { p.x *= SX; p.z *= SZ; });
  for (const [, p] of Object.entries(Z)) {
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1.95, 48), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.12 }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(p.x, 0.012, p.z); scene.add(rug);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.9, 1.98, 64), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.55 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, 0.014, p.z); scene.add(ring);
  }

  const ticks = []; // [fn(t, dt)]
  const pickables = [];
  const HOVER = {}; // id → nhãn chỉ hiện khi rê chuột
  const speed = Object.fromEntries(Object.keys(Z).map((k) => [k, 1]));
  const baseSpeed = Object.fromEntries(Object.keys(Z).map((k) => [k, 1]));
  function tag(obj, id) { obj.traverse((o) => { o.userData.agent = id; }); pickables.push(obj); }

  // 🐕 Trợ lý Tổng hợp
  {
    const p = Z['tong-hop'];
    const d = desk(2.4, 1.1); const lap = laptop(); at(lap, 0, 0.9, 0.08); d.add(lap);
    d.add(at(Cyl(0.12, 0.1, 0.22, K.pink), 0.85, 1.01, 0.1), at(Cyl(0.09, 0.09, 0.02, 0x8b5e3c), 0.85, 1.12, 0.1));
    d.add(at(rot(Cyl(0.06, 0.06, 0.35, K.white), 0, 0, Math.PI / 2), -0.8, 0.96, 0.15), at(Sph(0.08, K.white), -0.98, 0.98, 0.12), at(Sph(0.08, K.white), -0.98, 0.98, 0.2), at(Sph(0.08, K.white), -0.62, 0.98, 0.12), at(Sph(0.08, K.white), -0.62, 0.98, 0.2));
    const st = stool(K.yellow); at(st, 0, 0, -0.62); d.add(st);
    const c = husky(); at(c, 0, 1.12, -0.6); d.add(c);
    at(d, p.x, 0, p.z); scene.add(d); tag(d, 'tong-hop');
    ticks.push((t) => { c.userData.tick(t, speed['tong-hop']); lap.userData.screen.material.color.setHSL(0.68, 0.75, 0.6 + Math.sin(t * 4) * 0.05); });
  }
  // 🦉 Nghiên cứu Thị trường: bảng so giá + cú bay
  {
    const p = Z['thi-truong'];
    const g = new THREE.Group();
    const board = grp(at(Box(1.9, 1.25, 0.1, K.white), 0, 1.45, 0), at(Cyl(0.05, 0.05, 0.9, K.purpleD), -0.75, 0.45, 0), at(Cyl(0.05, 0.05, 0.9, K.purpleD), 0.75, 0.45, 0));
    const bars = [K.purple, K.green, K.pink, K.yellow].map((c, i) => { const b = Box(0.26, 1, 0.06, c); b.position.set(-0.6 + i * 0.4, 1.0, 0.07); board.add(b); return b; });
    const sign = canvasTex(400, 90, (ctx) => { ctx.fillStyle = '#1f1b3a'; ctx.font = '700 46px Roboto'; ctx.fillText(`${(window.BRAND || {}).short || 'PWH'} · ${((window.BRAND || {}).competitors || ['Paddy', 'Petmart']).slice(0, 2).join(' · ')}`, 6, 62); });
    const signM = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.36), new THREE.MeshBasicMaterial({ map: sign, transparent: true })); signM.position.set(0, 1.86, 0.06); board.add(signM);
    at(board, 0, 0, -0.9); g.add(board);
    const perch = grp(at(Cyl(0.05, 0.05, 1.6, K.wood), 0.9, 0.8, 0.4), at(rot(Cyl(0.04, 0.04, 0.7, K.wood), 0, 0, Math.PI / 2), 0.9, 1.6, 0.4), at(Cyl(0.3, 0.3, 0.06, K.purpleL), 0.9, 0.03, 0.4));
    g.add(perch);
    const o = owl(); g.add(o);
    at(g, p.x, 0, p.z); scene.add(g); tag(g, 'thi-truong');
    ticks.push((t) => {
      const sp = speed['thi-truong'];
      const a = t * 0.55 * sp;
      const r = 1.55;
      o.position.set(Math.cos(a) * r, 2.55 + Math.sin(t * 2.2) * 0.18, Math.sin(a) * r * 0.85 + 0.2);
      o.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a) * 0.85);
      o.rotation.z = -0.18;
      o.userData.tick(t, sp);
      bars.forEach((b, i) => { const v = 0.55 + 0.4 * (0.5 + 0.5 * Math.sin(t * 0.8 + i * 1.7)); b.scale.y = v; b.position.y = 0.55 + v / 2 - 0.05; });
    });
  }
  // 🦜 NV Ads: vẹt trên giá + biển quảng cáo
  {
    const p = Z['ads'];
    const g = new THREE.Group();
    const bb = canvasTex(512, 300, (ctx, w, h) => {
      const gr = ctx.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#e85e9c'); gr.addColorStop(1, '#6e61ef'); ctx.fillStyle = gr; roundRect(ctx, 0, 0, w, h, 26); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '800 76px "Baloo 2", Roboto'; ctx.fillText('SALE 12.12', 40, 120);
      ctx.fillStyle = '#ffc93c'; ctx.font = '800 52px "Baloo 2", Roboto'; ctx.fillText('Shopee Ads 📣', 40, 210);
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '500 30px Roboto'; ctx.fillText(L('ROAS mục tiêu ≥ 5', 'Target ROAS ≥ 5'), 40, 268);
    });
    const board = grp(at(new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.12, 0.08), [mat(K.purpleD), mat(K.purpleD), mat(K.purpleD), mat(K.purpleD), new THREE.MeshBasicMaterial({ map: bb }), mat(K.purpleD)]), 0, 1.55, 0),
      at(Cyl(0.05, 0.05, 1.0, K.ink), -0.7, 0.5, 0), at(Cyl(0.05, 0.05, 1.0, K.ink), 0.7, 0.5, 0));
    at(board, -0.2, 0, -0.95); g.add(board);
    const perch = grp(at(Cyl(0.05, 0.05, 1.25, K.wood), 0, 0.62, 0), at(rot(Cyl(0.045, 0.045, 0.8, K.wood), 0, 0, Math.PI / 2), 0, 1.25, 0), at(Cyl(0.32, 0.32, 0.06, K.purpleL), 0, 0.03, 0),
      at(Cyl(0.12, 0.1, 0.1, K.yellow), 0.32, 1.3, 0));
    at(perch, 0.2, 0, 0.3); g.add(perch);
    const pr = parrot(); at(pr, 0.15, 1.62, 0.32); pr.rotation.y = 0.35; g.add(pr);
    at(g, p.x, 0, p.z); scene.add(g); tag(g, 'ads');
    ticks.push((t) => pr.userData.tick(t, speed['ads']));
  }
  // 🐈 Admin Sàn: mèo + băng chuyền hộp hàng
  {
    const p = Z['admin-san'];
    const g = new THREE.Group();
    const belt = grp(at(Box(2.8, 0.14, 0.62, K.purpleD), 0, 0.55, 0), at(Box(2.8, 0.03, 0.58, 0x2b2466), 0, 0.635, 0));
    for (let i = 0; i < 8; i++) belt.add(at(rot(Cyl(0.06, 0.06, 0.66, K.yellow), Math.PI / 2, 0, 0), -1.3 + i * 0.37, 0.55, 0));
    [[-1.25, -0.22], [-1.25, 0.22], [1.25, -0.22], [1.25, 0.22]].forEach(([x, z]) => belt.add(at(Cyl(0.04, 0.04, 0.5, K.purpleL), x, 0.25, z)));
    at(belt, 0, 0, 0.35); g.add(belt);
    const boxes = [0, 1, 2, 3].map(() => { const b = grp(Box(0.36, 0.28, 0.32, K.wood), at(Box(0.37, 0.03, 0.07, 0xf5e6c8), 0, 0.14, 0)); const paw = new THREE.Mesh(new THREE.CircleGeometry(0.06, 12), new THREE.MeshBasicMaterial({ color: K.purple })); paw.rotation.x = -Math.PI / 2; paw.position.set(0.08, 0.146, 0.05); paw.visible = false; b.add(paw); b.userData.paw = paw; g.add(b); return b; });
    const stack = grp(at(Box(0.4, 0.3, 0.35, K.wood), 0, 0.15, 0), at(Box(0.4, 0.3, 0.35, K.wood), 0.05, 0.45, 0.02), at(rot(Box(0.38, 0.28, 0.33, K.wood), 0, 0.3, 0), 0.6, 0.14, -0.1));
    at(stack, 1.7, 0, -0.25); g.add(stack);
    const st = stool(K.purpleL); at(st, -0.05, 0, -0.42); g.add(st);
    const c = cat(); at(c, -0.05, 0.98, -0.42); g.add(c);
    at(g, p.x, 0, p.z); scene.add(g); tag(g, 'admin-san');
    ticks.push((t) => {
      const sp = speed['admin-san'];
      boxes.forEach((b, i) => { const u = (t * 0.16 * sp + i / 4) % 1; b.position.set(-1.25 + u * 2.5, 0.8, 0.35); b.userData.paw.visible = b.position.x > 0.1; });
      c.userData.tick(t, sp);
    });
  }
  // 🐹 Kho: kệ hàng + vòng quay hamster
  {
    const p = Z['kho'];
    const g = new THREE.Group();
    const rack = new THREE.Group();
    [-0.85, 0.85].forEach((x) => rack.add(at(Box(0.08, 2.1, 0.6, K.purpleD), x, 1.05, 0)));
    [0.35, 1.05, 1.75].forEach((y) => rack.add(at(Box(1.8, 0.06, 0.62, K.purpleL), 0, y, 0)));
    const goods = [K.yellow, K.pink, K.purple, K.green, K.blue, K.wood];
    [0.35, 1.05, 1.75].forEach((y, r) => { for (let i = 0; i < 4; i++) { const h = 0.3 + ((i + r) % 3) * 0.08; rack.add(at(Box(0.32, h, 0.4, goods[(i + r * 2) % goods.length]), -0.58 + i * 0.39, y + 0.03 + h / 2, 0)); } });
    at(rack, 0.6, 0, -1.05); g.add(rack);
    const wh = wheel(); at(wh, -0.6, 0, 0.35); wh.rotation.y = 0.35; g.add(wh);
    const hm = hamster(); hm.position.set(0, 0.47, 0); wh.add(hm);
    g.add(at(Cyl(0.18, 0.15, 0.12, K.pink), 0.75, 0.06, 0.75), at(sc(Sph(0.12, K.yellow), 1, 0.4, 1), 0.75, 0.13, 0.75));
    at(g, p.x, 0, p.z); scene.add(g); tag(g, 'kho');
    ticks.push((t, dt) => { const sp = speed['kho']; wh.userData.spin.rotation.z -= dt * 3.2 * sp; hm.userData.tick(t, sp); });
  }
  // 🐰 Kế toán: thỏ + máy tính + xu
  {
    const p = Z['ke-toan'];
    const d = desk(2.2, 1.05);
    const calc = grp(Box(0.42, 0.05, 0.5, K.ink), at(Box(0.34, 0.012, 0.12, 0x9be7b8), 0, 0.03, -0.15));
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) calc.add(at(Box(0.06, 0.02, 0.06, c === 3 ? K.pink : K.white), -0.12 + c * 0.08, 0.035, -0.01 + r * 0.08));
    at(calc, 0, 0.93, 0.05); d.add(calc);
    const stacks = [[0.7, 5], [0.88, 3], [0.62, 2]].map(([x, n], k) => { const s = new THREE.Group(); for (let i = 0; i < n; i++) s.add(at(Cyl(0.1, 0.1, 0.035, K.yellow, { metalness: 0.55, roughness: 0.3 }), 0, 0.92 + i * 0.037, 0)); s.position.set(x, 0, -0.1 + k * 0.22); d.add(s); return s; });
    const coin = at(Cyl(0.1, 0.1, 0.035, K.yellow, { metalness: 0.55, roughness: 0.3 }), -0.7, 1, 0.1); d.add(coin);
    d.add(at(Box(0.5, 0.02, 0.36, K.white), -0.65, 0.91, -0.1), at(Box(0.48, 0.022, 0.34, 0xeeeaff), -0.62, 0.93, -0.08));
    const st = stool(K.blue); at(st, 0, 0, -0.62); d.add(st);
    const b = bunny(); at(b, 0, 1.02, -0.6); d.add(b);
    at(d, p.x, 0, p.z); scene.add(d); tag(d, 'ke-toan');
    ticks.push((t) => {
      const sp = speed['ke-toan']; const u = (t * 0.5 * sp) % 1;
      coin.position.set(-0.35 + u * 1.05, 1 + Math.sin(u * Math.PI) * 0.9, 0.1 - u * 0.2); coin.rotation.x = u * Math.PI * 4;
      b.userData.tick(t, sp);
    });
  }
  // 📋 Bục báo cáo
  {
    const g = grp(at(Cyl(0.95, 1.05, 0.3, K.white), 0, 0.15, 0), at(Cyl(0.8, 0.8, 0.02, K.purpleL), 0, 0.31, 0));
    const glow = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.05, 10, 64), new THREE.MeshBasicMaterial({ color: K.purple, transparent: true, opacity: 0.6 }));
    glow.rotation.x = Math.PI / 2; glow.position.y = 0.05; g.add(glow);
    const clip = grp(Box(0.62, 0.82, 0.05, K.wood), at(Box(0.52, 0.68, 0.012, K.white), 0, -0.03, 0.03), at(Box(0.22, 0.08, 0.06, K.ink), 0, 0.4, 0.01));
    for (let i = 0; i < 5; i++) clip.add(at(Box(0.36 - (i % 2) * 0.1, 0.025, 0.005, i === 0 ? K.purple : 0xb9b4d6), -0.04 + (i % 2) * -0.05, 0.2 - i * 0.11, 0.04));
    clip.add(at(Box(0.08, 0.15, 0.005, K.green), 0.12, -0.2, 0.04), at(Box(0.08, 0.25, 0.005, K.yellow), 0.02, -0.15, 0.04));
    at(clip, 0, 1.35, 0); g.add(clip);
    at(g, REPORT.x, 0, REPORT.z); scene.add(g); tag(g, 'report');
    ticks.push((t) => { glow.scale.setScalar(1 + Math.sin(t * 2) * 0.05); glow.material.opacity = 0.45 + Math.sin(t * 2) * 0.2; clip.rotation.y = Math.sin(t * 0.7) * 0.6; clip.position.y = 1.35 + Math.sin(t * 1.4) * 0.08; });
  }
  // 🛍️ Quầy shop Shopee
  SHOPS.forEach((s, i) => {
    const g = grp(at(Box(1.2, 0.75, 0.8, K.white), 0, 0.375, 0), at(Box(1.26, 0.06, 0.86, K.shopee), 0, 0.78, 0), at(Box(0.08, 0.9, 0.08, K.shopee), -0.55, 1.2, -0.35), at(Box(0.08, 0.9, 0.08, K.shopee), 0.55, 1.2, -0.35));
    for (let k = 0; k < 5; k++) g.add(at(rot(Box(0.25, 0.05, 0.62, k % 2 ? K.white : K.shopee), 0.35, 0, 0), -0.5 + k * 0.25, 1.62, -0.12));
    const bag = grp(Box(0.36, 0.38, 0.2, K.shopee), at(Tor(0.09, 0.02, K.shopee), 0, 0.22, 0)); at(bag, 0, 0.98, 0.05); g.add(bag);
    g.rotation.y = 0.5 - i * 0.18;
    at(g, s.x, 0, s.z); scene.add(g); tag(g, 'shop' + i);
    ticks.push((t) => { bag.position.y = 0.98 + Math.abs(Math.sin(t * 2 + i)) * 0.08; });
  });
  // trang trí
  // 🐶 CSKH: Pug trong ổ + bong bóng chat
  {
    const p = Z['cskh'];
    const g = new THREE.Group();
    const kc = pugCare(); g.add(kc);
    const sign = canvasTex(360, 120, (ctx, w, h) => { ctx.fillStyle = '#14b8a6'; roundRect(ctx, 0, 0, w, h, 26); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '800 52px "Baloo 2", Roboto'; ctx.fillText('💬 Shopee chat', 22, 80); });
    const board = grp(at(new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.4), new THREE.MeshBasicMaterial({ map: sign, transparent: true })), 0, 1.45, 0), at(Cyl(0.03, 0.03, 1.25, K.ink), 0, 0.62, -0.02));
    at(board, -0.25, 0, -1.1); g.add(board);
    at(g, p.x, 0, p.z); g.rotation.y = -0.35; scene.add(g); tag(g, 'cskh');
    const icons = ['💬', '❤️', '⭐', '✅', '📦', '🐾'];
    const bubbles = [0, 1, 2].map(() => { const d = document.createElement('div'); d.className = 'o3-bubble'; const o = new CSS2DObject(d); scene.add(o); return { o, d, last: -1 }; });
    ticks.push((t) => {
      kc.userData.tick(t, speed['cskh']);
      bubbles.forEach((b, i) => {
        const u = (t * 0.28 * speed['cskh'] + i / 3) % 1; const cyc = Math.floor(t * 0.28 * speed['cskh'] + i / 3);
        if (cyc !== b.last) { b.last = cyc; b.d.textContent = icons[(cyc * 3 + i) % icons.length]; }
        b.o.position.set(p.x + 0.15 + Math.sin(u * 6 + i) * 0.25, 1.3 + u * 1.3, p.z + 0.2); b.d.style.opacity = String(u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85);
      });
    });
  }
  // 🐺 Chốt bảo vệ + thanh chắn + sói tuần tra
  {
    const BX = -4.15 * SX, BZ = 6.45 * SZ;
    const signTex = canvasTex(320, 100, (ctx, w, h) => { ctx.fillStyle = '#24305e'; roundRect(ctx, 0, 0, w, h, 20); ctx.fill(); ctx.fillStyle = '#ffc93c'; ctx.font = '800 54px "Baloo 2", Roboto'; ctx.fillText(L('🐺 BẢO VỆ', '🐺 SECURITY'), 18, 72); });
    const booth = grp(at(Box(1.05, 1.45, 1.0, K.white), 0, 0.73, 0), at(Box(1.25, 0.1, 1.2, K.purple), 0, 1.5, 0), at(Box(1.27, 0.05, 1.22, K.yellow), 0, 1.43, 0),
      at(new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45), new THREE.MeshStandardMaterial({ color: 0xbfe7ff, roughness: 0.2 })), 0, 0.95, 0.505),
      at(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.28), new THREE.MeshBasicMaterial({ map: signTex, transparent: true })), 0, 1.72, 0.12),
      at(Box(1.1, 0.08, 0.3, K.purpleL), 0, 0.62, 0.62));
    booth.children[4].rotation.x = -0.1;
    at(booth, BX, 0, BZ); scene.add(booth);
    const post = grp(at(Cyl(0.08, 0.1, 0.85, K.ink), 0, 0.42, 0), at(Box(0.25, 0.25, 0.25, K.yellow), 0, 0.85, 0));
    at(post, BX + 0.75, 0, BZ + 0.45); scene.add(post);
    const arm = new THREE.Group(); arm.position.set(BX + 0.75, 0.87, BZ + 0.45);
    for (let i = 0; i < 6; i++) arm.add(at(Box(0.3, 0.08, 0.08, i % 2 ? K.ink : K.yellow), 0.2 + i * 0.3, 0, 0));
    arm.add(at(Sph(0.06, K.red), 1.95, 0.02, 0)); scene.add(arm);
    const wf = wolf(); wf.scale.setScalar(0.72); scene.add(wf); tag(wf, 'guard');
    const wLbl = document.createElement('div'); wLbl.className = 'o3-label guard hov'; wLbl.innerHTML = '<i class="d" style="background:#3ddc84"></i><span>🐺 Security Guard</span>';
    wLbl.addEventListener('click', (e) => { e.stopPropagation(); onPick('guard'); });
    const wl = new CSS2DObject(wLbl); wl.position.set(0, 2.6, 0); wf.add(wl); HOVER.guard = wLbl;
    const A1 = new THREE.Vector3(-2.9 * SX, 0, 6.05 * SZ), A2 = new THREE.Vector3(-0.3 * SX, 0, 6.15 * SZ);
    ticks.push((t) => {
      const cyc = 16, u = (t % cyc) / cyc;
      let pos, walking = true, scan = false, dir = 1;
      if (u < 0.3) pos = A1.clone().lerp(A2, u / 0.3);
      else if (u < 0.5) { pos = A2.clone(); walking = false; scan = true; }
      else if (u < 0.8) { pos = A2.clone().lerp(A1, (u - 0.5) / 0.3); dir = -1; }
      else { pos = A1.clone(); walking = false; scan = true; dir = -1; }
      wf.position.copy(pos);
      const face = walking ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : 0.15;
      wf.rotation.y += (face - wf.rotation.y) * 0.08;
      wf.userData.tick(t, walking, scan);
      const g2 = (t % 9) / 9; arm.rotation.z = g2 < 0.1 ? (g2 / 0.1) * 1.25 : g2 < 0.35 ? 1.25 : g2 < 0.45 ? 1.25 * (1 - (g2 - 0.35) / 0.1) : 0;
    });
  }
  // 🦁 Sếp Sư Tử Vàng đi kiểm tra từng bàn
  const boss = lion(); scene.add(boss); tag(boss, 'boss');
  const bLbl = document.createElement('div'); bLbl.className = 'o3-label boss'; bLbl.innerHTML = '<span>🦁 Boss</span><em></em>';
  bLbl.addEventListener('click', (e) => { e.stopPropagation(); onPick('boss'); });
  const bl = new CSS2DObject(bLbl); bl.position.set(0, 3.0, 0); boss.add(bl);
  const TOUR = [['tong-hop', 0, -2.55], ['ke-toan', 5.2, -2.25], ['kho', 4.3, 2.95], ['cskh', 7.35, 3.35], ['admin-san', -0.6, 2.95], ['ads', -4.9, 2.95], ['thi-truong', -5.1, -2.2]]
    .map(([id, x, z]) => ({ id, p: new THREE.Vector3(x * SX, 0, z * SZ) }));
  const NAMES = Object.fromEntries(agents.map((a) => [a.id, a.name]));
  const tour = { i: 0, phase: 'walk', from: TOUR[TOUR.length - 1].p.clone(), u: 0, wait: 0 };
  boss.position.copy(tour.from);
  const bossNear = {};
  ticks.push((t, dt) => {
    const tgt = TOUR[tour.i];
    let walking = false, tapping = false;
    if (tour.phase === 'walk') {
      const len = tour.from.distanceTo(tgt.p) || 1;
      tour.u = Math.min(1, tour.u + (dt * 1.25) / len);
      boss.position.lerpVectors(tour.from, tgt.p, tour.u);
      const dx = tgt.p.x - tour.from.x, dz = tgt.p.z - tour.from.z;
      const want = Math.atan2(dx, dz); let dr = want - boss.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); boss.rotation.y += dr * Math.min(1, dt * 6);
      walking = true;
      if (tour.u >= 1) { tour.phase = 'inspect'; tour.wait = 2.6; bLbl.querySelector('em').textContent = ' · đang xem ' + (NAMES[tgt.id] || ''); }
    } else {
      const z = Z[tgt.id]; const want = Math.atan2(z.x - boss.position.x, z.z - boss.position.z);
      let dr = want - boss.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); boss.rotation.y += dr * Math.min(1, dt * 5);
      tapping = true; tour.wait -= dt;
      if (tour.wait <= 0) { tour.phase = 'walk'; tour.from = tgt.p.clone(); tour.u = 0; tour.i = (tour.i + 1) % TOUR.length; bLbl.querySelector('em').textContent = ''; }
    }
    boss.userData.tick(t, walking, tapping);
    for (const id of Object.keys(Z)) { const z = Z[id]; bossNear[id] = Math.hypot(boss.position.x - z.x, boss.position.z - z.z) < 3.3; speed[id] = (baseSpeed[id] || 1) * (bossNear[id] ? 1.8 : 1); }
  });
  [[-10.3, -6.7, 1.3], [10.3, -6.7, 1.2], [10.45, 7.05, 1], [-10.4, -1.2, 0.9], [-4.6, -6.7, 0.9], [4.6, -6.7, 0.9]].forEach(([x, z, s]) => scene.add(at(plant(s), x * SX, 0, z * SZ)));
  const ball = Sph(0.18, K.pink); scene.add(ball);
  const stripe = at(Tor(0.18, 0.03, K.yellow), 0, 0, 0); ball.add(stripe);
  ticks.push((t) => { const a = t * 0.5; ball.position.set(5.0 * SX + Math.cos(a) * 1.1, 0.18 + Math.abs(Math.sin(t * 3)) * 0.18, 5.75 * SZ + Math.sin(a) * 0.6); ball.rotation.z -= 0.08; ball.rotation.x += 0.05; });
  { const bone = grp(at(rot(Cap(0.05, 0.35, K.white), 0, 0, Math.PI / 2), 0, 0.06, 0), at(Sph(0.08, K.white), -0.25, 0.06, -0.05), at(Sph(0.08, K.white), -0.25, 0.06, 0.07), at(Sph(0.08, K.white), 0.25, 0.06, -0.05), at(Sph(0.08, K.white), 0.25, 0.06, 0.07)); scene.add(at(bone, 6.7 * SX, 0, 6.9 * SZ)); }
  scene.add(at(Cyl(0.3, 0.22, 0.16, K.purple), 10.2 * SX, 0.08, 2.4 * SZ), at(sc(Sph(0.24, 0x8b5e3c), 1, 0.25, 1), 10.2 * SX, 0.16, 2.4 * SZ));

  // ---- dây chuyền dữ liệu ----
  const flows = new THREE.Group(); flows.visible = false; scene.add(flows); // mặc định ẩn dây chuyền
  const A = (id) => (id === 'report' ? new THREE.Vector3(REPORT.x, 1.1, REPORT.z) : id.startsWith('shop') ? new THREE.Vector3(SHOPS[+id.slice(4)].x, 1.1, SHOPS[+id.slice(4)].z) : new THREE.Vector3(Z[id].x, 1.35, Z[id].z));
  const FLOWS = [
    ['shop0', 'admin-san', K.shopee], ['shop1', 'admin-san', K.shopee], ['shop2', 'admin-san', K.shopee],
    ['admin-san', 'kho', 0x6e61ef], ['admin-san', 'ke-toan', 0x6e61ef], ['thi-truong', 'ads', 0x3bb273],
    ['thi-truong', 'tong-hop', 0x3bb273], ['ads', 'tong-hop', 0xe85e9c], ['admin-san', 'tong-hop', 0x6e61ef],
    ['kho', 'tong-hop', 0xff8a3d], ['ke-toan', 'tong-hop', 0x2fa4e7], ['tong-hop', 'report', 0xf5b82e],
    ['shop2', 'cskh', K.shopee], ['cskh', 'admin-san', 0x14b8a6], ['cskh', 'tong-hop', 0x14b8a6],
  ];
  const flowObjs = FLOWS.map(([a, b, color], i) => {
    const p0 = A(a), p2 = A(b); const mid = p0.clone().lerp(p2, 0.5); mid.y += 1.4 + p0.distanceTo(p2) * 0.12;
    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.028, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45 }));
    flows.add(tube);
    const dots = [0, 1, 2].map(() => { const d = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), new THREE.MeshBasicMaterial({ color })); flows.add(d); return d; });
    const halo = dots.map(() => { const h = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25 })); flows.add(h); return h; });
    return { curve, dots, halo, from: a, off: i * 0.13 };
  });
  ticks.push((t) => {
    if (!flows.visible) return;
    flowObjs.forEach((f) => {
      const sp = speed[f.from] || 1;
      f.dots.forEach((d, k) => { const u = (t * 0.22 * sp + f.off + k / 3) % 1; f.curve.getPoint(u, d.position); f.halo[k].position.copy(d.position); f.halo[k].scale.setScalar(0.8 + Math.sin(t * 6 + k) * 0.2); });
    });
  });

  // ---- nhãn ----
  const labelEls = {};
  function makeLabel(html, cls, pos, onClick) {
    const el = document.createElement('div'); el.className = cls; el.innerHTML = html;
    if (onClick) el.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    const o = new CSS2DObject(el); o.position.copy(pos); scene.add(o); return el;
  }
  const LABEL_Y = { 'tong-hop': 3.25, 'thi-truong': 3.55, 'ke-toan': 2.75, 'ads': 2.75, 'admin-san': 2.45, 'kho': 2.75, 'cskh': 2.35 };
  const EMO = { 'tong-hop': '🐕', 'thi-truong': '🦉', 'ke-toan': '🐰', 'ads': '🦜', 'admin-san': '🐈', 'kho': '🐹', 'cskh': '🐶' };
  agents.forEach((a) => {
    if (!Z[a.id]) return;
    labelEls[a.id] = makeLabel(`<i class="d"></i><span>${EMO[a.id]} ${esc(a.name)}${a.lead ? ' 👑' : ''}</span><em></em>`, 'o3-label hov' + (a.lead ? ' lead' : ''), new THREE.Vector3(Z[a.id].x, LABEL_Y[a.id], Z[a.id].z), () => onPick(a.id));
  });
  Object.assign(HOVER, labelEls);
  HOVER.report = makeLabel('📋 Báo cáo cho chủ shop', 'o3-label podium hov', new THREE.Vector3(REPORT.x, 2.35, REPORT.z), () => onPick('report'));
  (opts.shops || []).slice(0, 3).forEach((s, i) => { HOVER['shop' + i] = makeLabel(esc(s.name), 'o3-shop hov', new THREE.Vector3(SHOPS[i].x, 2.25, SHOPS[i].z), null); });
  tag(board, 'board');
  let hovId = null;
  function setHover(id) {
    if (id === hovId) return;
    if (hovId && HOVER[hovId]) HOVER[hovId].classList.remove('show');
    hovId = id; if (id && HOVER[id]) HOVER[id].classList.add('show');
  }

  function update(list) {
    list.forEach((a) => {
      const el = labelEls[a.id]; if (!el) return;
      el.classList.remove('st-ok', 'st-error', 'st-running', 'st-idle'); el.classList.add('st-' + a.status);
      el.querySelector('em').textContent = a.status === 'running' ? ' · đang làm…' : a.status === 'error' ? ' · ⚠️ lỗi' : '';
      el.title = a.status === 'error' ? 'Lỗi lần chạy gần nhất: ' + (a.lastError || '') : a.role;
      baseSpeed[a.id] = a.status === 'running' ? 2.6 : 1;
    });
  }
  update(agents);

  // ---- chọn bằng chuột ----
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); let down = null;
  function hit(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(pickables, true)[0];
    return h ? h.object.userData.agent : null;
  }
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; controls.enableZoom = true; container.classList.add('active'); });
  el.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) { const id = hit(e); if (id === 'board') flyTo(BOARD_VIEW); else if (id && !id.startsWith('shop')) onPick(id); } down = null; });
  let hoverT = 0;
  el.addEventListener('pointermove', (e) => { const now = performance.now(); if (now - hoverT < 50) return; hoverT = now; const id = hit(e); setHover(id); el.style.cursor = id && !id.startsWith('shop') ? 'pointer' : 'grab'; });
  const onLeave = () => { controls.enableZoom = false; container.classList.remove('active'); setHover(null); };
  container.addEventListener('pointerleave', onLeave);

  // ---- camera ----
  let fly = null;
  function flyTo(view) { fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: view.pos.clone(), t1: view.target.clone(), s: performance.now() }; }

  // ---- vòng lặp ----
  const timer = new THREE.Timer(); let raf = 0, visible = true, alive = true;
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; }, { threshold: 0.01 }); io.observe(container);
  function frame(ts) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (!visible || document.hidden) return;
    timer.update(ts);
    const dt = Math.min(timer.getDelta(), 0.05), t = timer.getElapsed();
    if (fly) {
      const u = Math.min(1, (performance.now() - fly.s) / 900); const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.t0, fly.t1, e); if (u >= 1) fly = null;
    }
    const d = new Date(Date.now() + 7 * 3600e3); const hh = d.getUTCHours() % 12, mm = d.getUTCMinutes();
    hPiv.rotation.z = -((hh + mm / 60) / 12) * Math.PI * 2; mPiv.rotation.z = -(mm / 60) * Math.PI * 2;
    ticks.forEach((f) => f(t, dt));
    controls.update();
    renderer.render(scene, camera);
    labels.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  let lastK = W() / H();
  const ro = new ResizeObserver(() => { const w = W(), h = H(); camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h); labels.setSize(w, h); if (Math.abs(w / h - lastK) > 0.05) { lastK = w / h; fitDist(); if (!fly) flyTo(HOME); } });
  ro.observe(container);

  return {
    update,
    setKpi: (k) => drawScreen(k),
    resetView: () => flyTo(HOME),
    topView: () => flyTo(TOP),
    boardView: () => flyTo(BOARD_VIEW),
    setFlows: (on) => { flows.visible = on; },
    focusAt: (x, z) => flyTo({ pos: new THREE.Vector3(x + 3, 4.2, z + 4.8), target: new THREE.Vector3(x, 1, z) }),
    focusBoss: () => { const fx = Math.sin(boss.rotation.y), fz = Math.cos(boss.rotation.y); flyTo({ pos: new THREE.Vector3(boss.position.x + fx * 3.6 + fz * 1.2, 3.2, boss.position.z + fz * 3.6 - fx * 1.2), target: new THREE.Vector3(boss.position.x, 1.5, boss.position.z) }); },
    focus: (id) => { const p = Z[id]; if (p) flyTo({ pos: new THREE.Vector3(p.x + 3.2, 4.6, p.z + 5.2), target: new THREE.Vector3(p.x, 1.1, p.z) }); },
    dispose() {
      alive = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); controls.dispose();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && !Array.isArray(o.material) && !MATS_HAS(o.material)) { o.material.map?.dispose(); o.material.dispose(); } });
      renderer.dispose(); renderer.forceContextLoss?.(); container.innerHTML = '';
    },
  };
}
const MATS_HAS = (m) => { for (const v of MATS.values()) if (v === m) return true; return false; };
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
