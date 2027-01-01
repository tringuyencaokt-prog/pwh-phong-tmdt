/* Phòng TMĐT – giao diện (thương hiệu lấy từ window.BRAND, cấu hình ở config/brand.js) */
const BRAND = window.BRAND || { name: "Pet's Warehouse", short: 'PWH', competitors: ['Paddy', 'Petmart', 'Pet Choice'] };
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EN = window.LANG === 'en';
const vnd = (n) => Math.round(n || 0).toLocaleString(LOC) + (EN ? ' ₫' : 'đ');
const nf = (n) => Math.round(n || 0).toLocaleString(LOC);
const short = (n) => { n = n || 0; const a = Math.abs(n); if (a >= 1e9) return (n / 1e9).toFixed(2).replace('.', DEC) + (EN ? 'B' : ' tỷ'); if (a >= 1e6) return (n / 1e6).toFixed(1).replace('.', DEC) + (EN ? 'M' : ' tr'); if (a >= 1e3) return Math.round(n / 1e3) + 'k'; return nf(n); };
const pct = (x, d = 1) => ((x || 0) * 100).toFixed(d).replace('.', DEC) + '%';
const delta = (a, b, invert = false) => {
  if (!b) return '<span class="d">chưa có kỳ trước</span>';
  const c = (a - b) / b; const up = c >= 0;
  const cls = up ? (invert ? 'up bad' : 'up') : (invert ? 'down good' : 'down');
  return `<span class="${cls}">${up ? '▲' : '▼'} ${pct(Math.abs(c))}</span>`;
};
async function api(path, opt) {
  const r = await fetch(path, opt);
  if (r.status === 401) { location.href = '/login'; throw new Error('401'); }
  return r.json();
}
const post = (path, body) => api(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });

function md(text) {
  const lines = esc(text).split('\n');
  let html = '', list = null;
  const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)_(.+?)_(?=\s|$)/g, '$1<em>$2</em>').replace(/`(.+?)`/g, '<code>$1</code>');
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  for (const raw of lines) {
    let m;
    if ((m = raw.match(/^\s{2,}[•\-*]\s+(.*)/))) { if (!list) { html += '<ul>'; list = 'ul'; } html += `<li class="sub">${inline(m[1])}</li>`; }
    else if ((m = raw.match(/^[-*•]\s+(.*)/))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = raw.match(/^\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = raw.match(/^#{1,4}\s+(.*)/))) { close(); html += `<p><b>${inline(m[1])}</b></p>`; }
    else if (raw.trim() === '') { close(); }
    else { close(); html += `<p>${inline(raw)}</p>`; }
  }
  close();
  return `<div class="md">${html}</div>`;
}

const S = { me: null, agents: [], charts: {}, perf: { range: 'today', shop: 'all', metrics: ['revenue', 'orders'] }, monthly: { metric: 'revenue', compare: 'year', month: null }, orders: { status: 'all', shop: 'all', q: '', page: 1 }, drawer: null };
const METRICS = {
  revenue: { label: T('Doanh số (chưa trừ hủy)'), color: '#6E61EF', money: true },
  cancelRevenue: { label: T('Doanh số đơn hủy'), color: '#E5484D', money: true, invert: true },
  net: { label: T('Doanh số đã trừ hủy'), color: '#22A565', money: true },
  orders: { label: T('Đơn hàng'), color: '#F5B82E' },
  aov: { label: T('Giá trị TB/đơn (AOV)'), color: '#2FA4E7', money: true },
  ads: { label: T('Chi phí quảng cáo'), color: '#E85E9C', money: true, invert: true },
};

function chart(id, cfg) {
  if (S.charts[id]) S.charts[id].destroy();
  const el = document.getElementById(id);
  if (!el || !window.Chart) return;
  Chart.defaults.font.family = 'Roboto, system-ui, sans-serif';
  Chart.defaults.color = '#6b6890';
  S.charts[id] = new Chart(el, cfg);
  return S.charts[id];
}
const gridOpts = { grid: { color: '#efedf8' }, border: { display: false } };

// ================= khung =================
function renderAiPill() {
  const ai = $('#aiPill');
  const h = S.me.aiHealth || {};
  if (S.me.aiMode === 'claude' && h.ok === false) {
    ai.className = 'pill demo'; ai.innerHTML = `<span class="dot"></span> AI: ${h.kind === 'no_credit' ? 'API chưa nạp tiền · đang demo' : 'API key lỗi · đang demo'}`;
    ai.title = h.kind === 'no_credit' ? 'Tài khoản API Claude chưa có tiền. Nạp tại platform.claude.com/settings/billing, app sẽ tự dùng Claude.' : 'API key trên Render không dùng được. Tạo key mới và cập nhật ANTHROPIC_API_KEY.';
  } else if (S.me.aiMode === 'claude') { ai.className = 'pill live'; ai.innerHTML = `<span class="dot"></span> AI: Claude (${esc(S.me.model)})`; }
  else { ai.className = 'pill demo'; ai.innerHTML = `<span class="dot"></span> AI: chế độ demo`; ai.title = 'Chưa có ANTHROPIC_API_KEY trên Render, nhân viên AI trả báo cáo tính sẵn.'; }
}
async function refreshAiPill() { try { S.me = { ...S.me, ...(await api('/api/me')) }; renderAiPill(); } catch { /* bỏ qua */ } }

async function boot() {
  S.me = await api('/api/me');
  renderAiPill();
  const dp = $('#dataPill');
  if (dp && !S.me.sample) { dp.className = 'pill live'; dp.innerHTML = '🔗 Dữ liệu thật Shopee'; dp.title = 'Đơn hàng, tồn kho, quảng cáo, tiền về lấy từ Shopee. Trang Thị trường và CSKH vẫn là dữ liệu mẫu.'; }
  $('#me').innerHTML = S.me.authRequired ? `👤 ${esc(S.me.user)} · <a href="/logout">Đăng xuất</a>` : '🔓 Chưa bật đăng nhập';
  if (!S.me.authRequired) $('#banner').innerHTML = `<div class="banner">🔓 App đang <b>chưa đặt mật khẩu</b>, ai có link cũng xem được. Vào Render → Environment, thêm <code>APP_PASSWORD</code> để bật đăng nhập.</div>`;
  const tick = () => { $('#clock').textContent = '🕒 ' + new Date().toLocaleString(LOC, { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }); };
  tick(); setInterval(tick, 30e3);
  await loadAgents();
  window.addEventListener('hashchange', route);
  route();
  startDuck();
  setInterval(loadAgents, 20e3);
}
async function loadAgents() {
  S.agents = await api('/api/agents');
  const desks = $('#desks');
  if (desks) desks.innerHTML = renderDesks();
  const dl = $('#deptList');
  if (dl) dl.innerHTML = renderDept();
  if (S.o3d) S.o3d.update(S.agents);
}
const PAGES = {
  office: ['Văn phòng', `Tổng quan · 7 nhân viên AI làm việc cho ${BRAND.name}`, pageOffice],
  orders: ['Đơn hàng', 'Đơn Shopee · lọc theo thời gian, vận chuyển, đối soát, số lượng, khung giờ · bật/tắt Hỏa tốc', pageOrders],
  ads: ['Quảng cáo theo giờ', 'Shopee Ads · chi phí mỗi đơn (CPS) theo từng giờ, giờ rẻ / giờ đắt', pageAds],
  market: ['Nghiên cứu thị trường', `So giá với ${BRAND.competitors.join(', ')}`, pageMarket],
  stock: ['Kho', 'Tồn kho, số ngày bán còn lại, lệch tồn với Shopee, kiểm kho', pageStock],
  profit: ['Lợi nhuận & đối soát', 'Doanh thu − giá vốn − phí sàn − quảng cáo', pageProfit],
  connect: ['Kết nối Shopee', 'Lấy dữ liệu thật từ Shopee Open Platform', pageConnect],
  recon: ['Đối soát Shopee', 'Đối chiếu doanh thu thực tế với tiền sàn trả · đơn lệch được bôi đỏ', pageRecon],
  cskh: ['Chăm sóc khách hàng', 'Trả lời tin nhắn và đánh giá Shopee ngay trên web · CSKH 🐶 gợi ý câu trả lời', pageCskh],
  translate: ['Dịch thuật', 'Dịch nhanh cho Sen: gõ, nói hoặc dán ảnh nhãn sản phẩm · dùng API của app, không cần tài khoản Claude', pageTranslate],
};
function route() {
  let p = (location.hash.match(/#\/(\w+)/) || [])[1] || 'office'; if (p === 'express') p = 'orders'; // Hỏa tốc nằm trong Đơn hàng
  const [t, sub, fn] = PAGES[p] || PAGES.office;
  document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.p === p));
  $('#title').textContent = t; $('#subtitle').textContent = sub;
  Object.values(S.charts).forEach((c) => c.destroy()); S.charts = {};
  if (S.o3d) { S.o3d.dispose(); S.o3d = null; }
  fn($('#page'));
}

// ================= VĂN PHÒNG =================
function ago(ts) { if (!ts) return 'chưa chạy'; const m = Math.round((Date.now() - ts) / 60e3); return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : `${Math.round(m / 60)} giờ trước`; }
function renderDesks() {
  const ordered = [...S.agents].sort((a, b) => (b.lead ? 1 : 0) - (a.lead ? 1 : 0));
  return ordered.map((a) => `
    <div class="desk ${a.lead ? 'lead' : ''} st-${a.status}" data-agent="${a.id}">
      <div class="who">
        <div class="ava" style="background:${a.color}22">${a.avatar}<span class="st"></span></div>
        <div><div class="nm">${a.lead ? '👑 ' : ''}${esc(a.name)}</div><div class="rl">${esc(a.role)}</div></div>
      </div>
      <div class="meta">
        ${a.status === 'error' ? '<span class="err">⚠️ Lỗi lần chạy gần nhất</span>' : a.status === 'running' ? '<span>⏳ Đang làm…</span>' : `<span>${a.status === 'ok' ? '✅' : '💤'} ${ago(a.lastRun)}</span>`}
        <button class="btn y sm" data-run="${a.id}">▶ Chạy</button>
      </div>
    </div>`).join('');
}

function renderDept() {
  const ordered = [...S.agents].sort((a, b) => (a.lead ? 1 : 0) - (b.lead ? 1 : 0));
  const EMO = { 'tong-hop': '🐕', 'thi-truong': '🦉', 'ke-toan': '🐰', 'ads': '🦜', 'admin-san': '🐈', 'kho': '🐹', 'cskh': '🐶' };
  return ordered.map((a) => `
    <div class="dept-item st-${a.status} ${S.drawer === a.id ? 'on' : ''}" data-agent="${a.id}">
      <i class="d"></i>
      <div class="tx"><div class="nm">${a.lead ? '👑 ' : ''}${EMO[a.id] || ''} ${esc(a.name)}</div>
        <div class="rl">${a.status === 'error' ? '<span class="err">⚠️ Lỗi lần chạy gần nhất</span>' : a.status === 'running' ? '⏳ Đang làm…' : esc(a.role)}</div></div>
      <button class="run" data-run="${a.id}" title="Chạy nhiệm vụ hằng ngày">▶</button>
    </div>`).join('');
}

async function loadTodayKpi() {
  const wb = await api('/api/wallboard');
  const t = $('#todayRev'); if (t) t.textContent = vnd(wb.revenue);
  S.todayKpi = wb;
  if (S.o3d) S.o3d.setKpi(S.todayKpi);
}

async function mountOffice3d(deskClick) {
  const box = $('#stage3d');
  const fallback = () => { box.classList.add('flat'); box.innerHTML = `<div class="desks" id="desks">${renderDesks()}</div>`; $('#desks').addEventListener('click', deskClick); };
  let mod;
  try { mod = await import('/office3d.js'); } catch (e) { console.warn('3D không tải được', e); return fallback(); }
  if (!document.body.contains(box)) return;
  box.innerHTML = '';
  const o = mod.mount(box, {
    agents: S.agents, shops: S.me.shops, kpi: S.todayKpi, lang: window.LANG,
    onPick: (id) => {
      if (id === 'report') { $('#reportCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      if (id === 'boss') { toast('🦁 Boss đang đi kiểm tra từng bàn. Đây là báo cáo Boss đọc mỗi ngày 👇'); $('#reportCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      if (id === 'guard') { openSecurity(); return; }
      S.o3d?.focus(id); openDrawer(id);
    },
  });
  if (!o) return fallback();
  S.o3d = o;
  if (S.todayKpi) o.setKpi(S.todayKpi);
  let flowsOn = false;
  $('#vHome').onclick = () => o.resetView();
  $('#vTop').onclick = () => o.topView();
  $('#vBoard').onclick = () => o.boardView();
  $('#vFlow').onclick = (e) => { flowsOn = !flowsOn; o.setFlows(flowsOn); e.target.textContent = `⇄ Dây chuyền: ${flowsOn ? 'bật' : 'tắt'}`; e.target.classList.toggle('on', flowsOn); };
}

async function pageOffice(el) {
  el.innerHTML = `
  <div class="hq">
    <aside class="dept">
      <div class="dept-h">Phòng ban · ${S.agents.length}<span>bấm để giao việc</span></div>
      <div id="deptList">${renderDept()}</div>
    </aside>
    <section class="stage">
      <div class="stage-top">
        <button class="tbtn" id="vHome">↺ Góc nhìn</button>
        <button class="tbtn" id="vTop">⬒ Nhìn từ trên</button>
        <button class="tbtn" id="vBoard">📺 Bảng Shopee</button>
        <button class="tbtn" id="vFlow">⇄ Dây chuyền: tắt</button>
        <span class="grow"></span>
        <div class="today-chip"><small>Doanh số hôm nay</small><b id="todayRev">…</b></div>
      </div>
      <div class="stage-3d" id="stage3d"><div class="loading">🐾 Đang mở cửa văn phòng…</div></div>
      <div class="stage-hint">Kéo để xoay · bấm vào cảnh rồi lăn chuột để phóng to · rê chuột vào bé thú cưng để xem tên, bấm để giao việc · bấm bảng Shopee trên tường để xem to</div>
      <div class="assign">
        <div class="mentions" id="mentions"></div>
        <input id="assignInput" placeholder="Giao việc: gõ @ để chọn nhân viên (mặc định Trợ lý Tổng hợp)…" autocomplete="off" />
        <button class="btn y" id="assignBtn">Gửi ➤</button>
      </div>
    </section>
  </div>

  <section class="card report" id="reportCard">
    <div class="card-head"><div class="grow"><h2>📋 Báo cáo cho chủ shop</h2><p class="hint" style="margin:0">Trợ lý Tổng hợp gom cảnh báo của cả phòng</p></div><button class="btn sm" id="reportRun">↻ Làm mới</button></div>
    <div class="body" id="reportBody"><div class="loading">Đang soạn báo cáo…</div></div>
  </section>

  <section class="card">
    <div class="card-head">
      <div class="grow"><h2 id="mTitle">Doanh số theo tháng</h2>
        <p class="hint" style="margin:0">Doanh số (cách tính của Shopee): giá sau giảm × số lượng, mọi đơn đã xác nhận (kể cả đơn hủy sau xác nhận), theo ngày đặt đơn. Bấm vào cột để xem từng ngày của tháng đó.</p></div>
      <div class="row">
        <select id="mMetric"><option value="revenue">Doanh số (như Shopee)</option><option value="net">Doanh số thực (trừ đơn hủy)</option></select>
        <button class="btn ghost sm" id="mBack" style="display:none">← Theo tháng</button>
      </div>
    </div>
    <div class="totals" id="mTotals"></div>
    <div class="legend" id="mLegend"></div>
    <div class="chart-box"><canvas id="cMonthly"></canvas></div>
  </section>

  <section class="card">
    <div class="card-head">
      <div class="grow"><h2>Hiệu quả bán hàng</h2><p class="hint" style="margin:0" id="pLabel"></p></div>
      <div class="row">
        <select id="pShop"><option value="all">Tất cả shop</option>${S.me.shops.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>
      </div>
    </div>
    <div class="row">
      <div class="tabs" id="pRange">
        ${[['today', 'Hôm nay'], ['yesterday', 'Hôm qua'], ['7d', '7 ngày'], ['30d', '30 ngày'], ['thisMonth', 'Tháng này'], ['lastMonth', 'Tháng trước']].map(([k, l]) => `<button data-r="${k}">${l}</button>`).join('')}
      </div>
      <span style="color:var(--muted);font-size:12.5px;margin-left:6px">Từ</span><input type="date" id="pFrom" /><span style="color:var(--muted);font-size:12.5px">đến</span><input type="date" id="pTo" />
    </div>
    <div class="kpis" id="kpis"></div>
    <p class="hint">Đã chọn <b id="mCount">2</b>/2 chỉ số, bấm vào ô để bật/tắt. Nét liền là kỳ này, nét đứt là kỳ trước.</p>
    <div class="chart-box"><canvas id="cPerf"></canvas></div>
  </section>

  <section class="card">
    <div class="card-head"><div class="grow"><h2>🏆 Top 10 sản phẩm bán chạy</h2><p class="hint" style="margin:0" id="topLabel"></p></div></div>
    <div class="tbl-wrap" id="topTbl"><div class="loading">Đang tải…</div></div>
  </section>`;

  // giao việc
  const inp = $('#assignInput'), mbox = $('#mentions');
  const showMentions = () => {
    const m = inp.value.match(/@([^\s@]*)$/);
    if (!m) { mbox.classList.remove('on'); return; }
    const q = m[1].toLowerCase();
    const hits = S.agents.filter((a) => a.name.toLowerCase().includes(q) || a.id.includes(q));
    mbox.innerHTML = hits.map((a) => `<div data-id="${a.id}">${a.avatar} ${esc(a.name)}</div>`).join('') || '<div>Không có ai</div>';
    mbox.classList.add('on');
  };
  inp.addEventListener('input', showMentions);
  mbox.addEventListener('click', (e) => {
    const d = e.target.closest('[data-id]'); if (!d) return;
    const a = S.agents.find((x) => x.id === d.dataset.id);
    inp.value = inp.value.replace(/@([^\s@]*)$/, `@${a.name} `); mbox.classList.remove('on'); inp.focus();
  });
  const send = () => {
    let v = inp.value.trim(); if (!v) return;
    let target = S.agents.find((a) => a.lead);
    for (const a of S.agents) if (v.includes('@' + a.name)) { target = a; v = v.replace('@' + a.name, '').trim(); }
    inp.value = ''; mbox.classList.remove('on');
    openDrawer(target.id, v || 'Chạy nhiệm vụ hằng ngày và báo cáo kết quả.');
  };
  $('#assignBtn').onclick = send;
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
  const deskClick = (e) => {
    const run = e.target.closest('[data-run]');
    if (run) { e.stopPropagation(); runAgent(run.dataset.run); return; }
    const d = e.target.closest('[data-agent]'); if (d) openDrawer(d.dataset.agent);
  };
  $('#deptList').addEventListener('click', deskClick);
  mountOffice3d(deskClick);

  // báo cáo
  const loadReport = async (fresh) => {
    const lead = S.agents.find((a) => a.lead);
    const info = await api(`/api/agents/${lead.id}`);
    const last = [...info.history].reverse().find((h) => h.role === 'assistant' && (h.lang || 'vi') === window.LANG);
    if (last && !fresh) { $('#reportBody').innerHTML = md(last.content) + `<div class="sku">Cập nhật ${ago(last.ts)}</div>`; return; }
    $('#reportBody').innerHTML = '<div class="loading"><span class="typing"><i></i><i></i><i></i></span> Trợ lý đang tổng hợp…</div>';
    const r = await post(`/api/agents/${lead.id}/run`);
    $('#reportBody').innerHTML = md(r.reply) + `<div class="sku">Cập nhật vừa xong</div>`;
    loadAgents(); refreshAiPill();
  };
  $('#reportRun').onclick = () => loadReport(true);
  loadReport(false);

  // biểu đồ tháng
  $('#mMetric').value = S.monthly.metric;
  $('#mMetric').onchange = (e) => { S.monthly.metric = e.target.value; drawMonthly(); };
  $('#mBack').onclick = () => { S.monthly.month = null; drawMonthly(); };
  drawMonthly();

  // hiệu quả bán hàng
  $('#pShop').value = S.perf.shop;
  $('#pShop').onchange = (e) => { S.perf.shop = e.target.value; drawPerf(); };
  $('#pRange').onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b) return; S.perf.range = b.dataset.r; S.perf.from = S.perf.to = null; $('#pFrom').value = $('#pTo').value = ''; drawPerf(); };
  const custom = () => { if ($('#pFrom').value && $('#pTo').value) { S.perf.range = 'custom'; S.perf.from = $('#pFrom').value; S.perf.to = $('#pTo').value; drawPerf(); } };
  $('#pFrom').onchange = custom; $('#pTo').onchange = custom;
  $('#pFrom').max = $('#pTo').max = S.me.today;
  $('#kpis').onclick = (e) => {
    const k = e.target.closest('[data-k]'); if (!k) return;
    const m = S.perf.metrics, key = k.dataset.k;
    if (m.includes(key)) { if (m.length > 1) m.splice(m.indexOf(key), 1); } else { m.push(key); if (m.length > 2) m.shift(); }
    drawPerf(true);
  };
  drawPerf();

  loadTodayKpi();
  clearInterval(S.wbTimer); S.wbTimer = setInterval(() => { if (document.getElementById('stage3d')) loadTodayKpi().catch(() => {}); else clearInterval(S.wbTimer); }, 60000);
}

async function drawMonthly() {
  const metric = S.monthly.metric;
  const daily = S.monthly.month != null;
  const d = daily ? await api(`/api/daily?month=${S.monthly.month}&metric=${metric}`) : await api(`/api/monthly?metric=${metric}`);
  if (!daily) S.monthly.data = d;
  const m = S.monthly.data;
  $('#mTitle').textContent = daily ? `Doanh số tháng ${S.monthly.month}/${m.year} theo ngày` : `Doanh số ${m.year} theo tháng`;
  $('#mBack').style.display = daily ? '' : 'none';
  $('#mTotals').innerHTML = `<span>Tổng cả năm ${m.year}: <b>${vnd(m.total)}</b></span><span><b>${nf(m.orders)}</b> đơn${metric === 'net' ? ' (không tính hủy)' : ' đã xác nhận'}</span><span>Giá trị TB/đơn: <b>${vnd(m.aov)}</b></span><span>✓ Cập nhật mỗi giờ</span>`;
  $('#mLegend').innerHTML = d.datasets.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('');
  const labels = daily ? d.labels : d.months;
  const totals = labels.map((_, i) => d.datasets.reduce((a, s) => a + s.values[i], 0));
  chart('cMonthly', {
    type: 'bar',
    data: { labels, datasets: d.datasets.map((s) => ({ label: s.name, data: s.values, backgroundColor: s.color, borderRadius: 6, borderSkipped: false, stack: 'a', maxBarThickness: daily ? 22 : 46 })) },
    options: {
      maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${vnd(c.raw)}`, footer: (items) => `${T('Tổng')}: ${vnd(totals[items[0].dataIndex])}` } } },
      scales: { x: { ...gridOpts, stacked: true, grid: { display: false } }, y: { ...gridOpts, stacked: true, ticks: { callback: (v) => short(v) } } },
      onClick: (e, els) => { if (!daily && els.length) { S.monthly.month = els[0].index + 1; drawMonthly(); } },
      onHover: (e, els) => { e.native.target.style.cursor = !daily && els.length ? 'pointer' : 'default'; },
    },
    plugins: [{ id: 'tot', afterDatasetsDraw(c) { const ctx = c.ctx; const meta = c.getDatasetMeta(c.data.datasets.length - 1); ctx.save(); ctx.font = '600 11px Roboto'; ctx.fillStyle = '#3d3399'; ctx.textAlign = 'center'; meta.data.forEach((bar, i) => { if (totals[i] && (!daily || labels.length < 32)) { const top = Math.min(...c.data.datasets.map((_, k) => c.getDatasetMeta(k).data[i].y)); if (!daily) ctx.fillText(short(totals[i]), bar.x, top - 6); } }); ctx.restore(); } }],
  });
}

async function drawPerf(onlyChart) {
  const P = S.perf;
  document.querySelectorAll('#pRange button').forEach((b) => b.classList.toggle('on', b.dataset.r === P.range));
  if (!onlyChart || !P.data) {
    const qs = new URLSearchParams({ range: P.range, shop: P.shop, ...(P.from ? { from: P.from, to: P.to } : {}) });
    P.data = await api('/api/perf?' + qs);
    const t = await api('/api/top?' + qs);
    $('#topLabel').textContent = t.label;
    $('#topTbl').innerHTML = t.rows.length ? `<table class="t"><thead><tr><th>Hạng</th><th>Sản phẩm</th><th class="r">Doanh số</th><th class="r">% doanh số</th><th class="r">Số đơn</th><th class="r">SL bán</th><th class="r">Lượt truy cập</th><th class="r">Tỉ lệ chuyển đổi</th><th>Ads</th></tr></thead><tbody>
      ${t.rows.map((r, i) => `<tr><td><span class="rank ${i < 3 ? 'g' + (i + 1) : ''}">${i + 1}</span></td><td class="pn">${esc(r.name)}<div class="sku">SKU: ${r.sku}</div></td><td class="r num"><b>${vnd(r.revenue)}</b></td><td class="r num">${pct(r.share)}</td><td class="r num">${r.orders}</td><td class="r num">${r.qty}</td><td class="r num">${nf(r.visits)}</td><td class="r num">${pct(r.conversion, 2)}</td><td>${r.ads ? '<span class="tag k">Đang ads</span>' : '<span class="tag n">–</span>'}</td></tr>`).join('')}
      </tbody></table>` : '<div class="empty">Chưa có đơn trong kỳ này 🐾</div>';
  }
  const d = P.data;
  $('#pLabel').textContent = `${d.label} · ${d.compareLabel}`;
  $('#mCount').textContent = P.metrics.length;
  $('#kpis').innerHTML = Object.entries(METRICS).map(([k, m]) => {
    const v = d.kpi[k], pv = d.prevKpi[k];
    let extra = '';
    if (k === 'cancelRevenue') extra = ` · ${pct(d.kpi.revenue ? v / d.kpi.revenue : 0)} doanh số`;
    if (k === 'orders') extra = ` · ${d.kpi.cancelled} đơn hủy`;
    return `<div class="kpi ${P.metrics.includes(k) ? 'on' : ''}" data-k="${k}" style="--kc:${m.color}"><div class="t">${m.label}</div><div class="v num">${m.money ? vnd(v) : nf(v)}</div><div class="d">${delta(v, pv, m.invert)} so với kỳ trước${extra}</div></div>`;
  }).join('');
  const sets = [];
  P.metrics.forEach((k, i) => {
    const m = METRICS[k]; const axis = i === 0 ? 'y' : 'y1';
    const pick = (arr) => arr.map((x) => (x ? x[k] : null));
    sets.push({ label: m.label, data: pick(d.series.cur), borderColor: m.color, backgroundColor: m.color + '22', fill: i === 0, tension: .35, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2.5, yAxisID: axis });
    sets.push({ label: m.label + T(' (kỳ trước)'), data: pick(d.series.prev), borderColor: m.color + '88', borderDash: [5, 4], tension: .35, pointRadius: 0, borderWidth: 1.6, yAxisID: axis });
  });
  chart('cPerf', {
    type: 'line', data: { labels: d.series.labels, datasets: sets },
    options: {
      maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, spanGaps: false,
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, usePointStyle: true } }, tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${METRICS[P.metrics[Math.floor(c.datasetIndex / 2)]].money ? vnd(c.raw) : nf(c.raw)}` } } },
      scales: { x: { ...gridOpts, grid: { display: false } }, y: { ...gridOpts, ticks: { callback: (v) => short(v) } }, y1: { display: P.metrics.length > 1, position: 'right', grid: { display: false }, border: { display: false }, ticks: { callback: (v) => short(v) } } },
    },
  });
}

// ================= NGĂN NHÂN VIÊN =================
async function openDrawer(id, autoMessage) {
  S.drawer = id;
  autoMessage = T(autoMessage);
  $('#drawer').classList.add('on'); $('#drawerBg').classList.add('on');
  const a = await api(`/api/agents/${id}`);
  $('#drawer').innerHTML = `
    <div class="dr-head">
      <div class="ava st-${a.status}" style="background:${a.color}22">${a.avatar}<span class="st"></span></div>
      <div><div class="nm">${a.lead ? '👑 ' : ''}${esc(a.name)}</div><div class="rl">${esc(a.role)} · AI: ${S.me.aiMode === 'claude' ? esc(S.me.model) : 'chế độ demo'}</div></div>
      <button class="x" id="drClose" aria-label="Đóng">×</button>
    </div>
    <div class="dr-tools">
      <button class="btn y sm" id="drRun">▶ Chạy nhiệm vụ hằng ngày</button>
      <button class="btn ghost sm" id="drClear">Xóa hội thoại</button>
      ${a.status === 'error' ? `<span class="tag r" title="${esc(a.lastError)}">⚠️ Lỗi: ${esc((a.lastError || '').slice(0, 60))}</span>` : ''}
    </div>
    <div class="dr-body" id="drBody">
      <div class="tasks-box"><b>Nhiệm vụ của tôi</b><ul>${a.tasks.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
      ${a.history.map(msgHtml).join('')}
    </div>
    <div class="dr-foot"><textarea id="drInput" placeholder="Giao việc cho ${esc(a.name)}… (Ctrl+Enter để gửi)"></textarea><button class="btn" id="drSend">Gửi</button></div>`;
  $('#drClose').onclick = closeDrawer;
  $('#drRun').onclick = () => chatSend(id, null);
  $('#drClear').onclick = async () => { await post(`/api/agents/${id}/clear`); openDrawer(id); };
  $('#drSend').onclick = () => { const v = $('#drInput').value.trim(); if (v) { $('#drInput').value = ''; chatSend(id, v); } };
  $('#drInput').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#drSend').click(); });
  scrollDrawer();
  if (autoMessage) chatSend(id, autoMessage);
}
function msgHtml(h) {
  const t = h.ts ? new Date(h.ts).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }) : '';
  return h.role === 'user' ? `<div class="msg user">${esc(h.content)}<div class="tm">${t}</div></div>` : `<div class="msg assistant ${h.error ? 'error' : ''}">${md(h.content)}<div class="tm">${t}</div></div>`;
}
const scrollDrawer = () => { const b = $('#drBody'); if (b) b.scrollTop = b.scrollHeight; };
async function chatSend(id, message) {
  const body = $('#drBody');
  body.insertAdjacentHTML('beforeend', msgHtml({ role: 'user', content: message || T('▶ Chạy nhiệm vụ hằng ngày'), ts: Date.now() }));
  body.insertAdjacentHTML('beforeend', '<div class="msg assistant" id="typing"><span class="typing"><i></i><i></i><i></i></span></div>');
  scrollDrawer();
  $('#drRun').disabled = $('#drSend').disabled = true;
  const r = message ? await post(`/api/agents/${id}/chat`, { message }) : await post(`/api/agents/${id}/run`);
  $('#typing')?.remove();
  if (S.drawer !== id) return;
  body.insertAdjacentHTML('beforeend', msgHtml({ role: 'assistant', content: r.reply, ts: Date.now(), error: r.error }));
  $('#drRun').disabled = $('#drSend').disabled = false;
  scrollDrawer();
  loadAgents(); refreshAiPill();
}
async function runAgent(id) {
  const a = S.agents.find((x) => x.id === id); if (a) a.status = 'running';
  const d = $('#desks'); if (d) d.innerHTML = renderDesks();
  const dl = $('#deptList'); if (dl) dl.innerHTML = renderDept();
  if (S.o3d) S.o3d.update(S.agents);
  await post(`/api/agents/${id}/run`);
  loadAgents(); refreshAiPill();
}
function closeDrawer() { if (S.drawer && S.o3d) S.o3d.resetView(); S.drawer = null; $('#drawer').classList.remove('on'); $('#drawerBg').classList.remove('on'); }
$('#drawerBg').onclick = closeDrawer;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });

// ================= ĐƠN HÀNG =================
const STATUS_HINT = { cho_xac_nhan: 'Khách chưa thanh toán / chờ Shopee xác nhận · còn giữ hàng (hàng vẫn trên kệ)', moi: 'Đơn mới cần xử lý · còn giữ hàng (hàng vẫn trên kệ)', dong_goi: 'Đã bấm Đóng gói · trừ tồn Kho tổng ngay khi chuyển trạng thái', cho_lay_hang: 'Đã chuẩn bị hàng trên Shopee, chờ shipper lấy' };
const STATUS_TAG = { moi: 'b', dong_goi: 't', cho_xac_nhan: 'y', cho_lay_hang: 'o', dang_giao: 'p', da_giao: 'g', da_huy: 'r', tra_hang: 'k' };
// ================= NGĂN BỘ LỌC (dùng chung Đơn hàng / Kho) =================
const OPS = [['eq', 'Bằng'], ['gt', 'Lớn hơn'], ['lt', 'Nhỏ hơn'], ['gte', 'Từ … trở lên'], ['lte', 'Tối đa']];
const opSel = (id, v) => `<select id="${id}">${OPS.map(([k, l]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
const fdSec = (title, body, open = true, count = 0) => `<details class="fd-sec" ${open ? 'open' : ''}><summary><span>${title}</span>${count ? `<b class="fd-n">${count}</b>` : ''}</summary><div class="fd-body">${body}</div></details>`;
// Mở ngăn bộ lọc trượt từ phải. render(): HTML các ô; read(root): đọc giá trị; count(v): số bộ lọc đang chọn
function filterDrawer({ title = 'Bộ lọc', render, read, count, onApply, onReset }) {
  document.querySelector('.fd-bg')?.remove();
  const bg = document.createElement('div'); bg.className = 'fd-bg';
  bg.innerHTML = `<aside class="fd" role="dialog" aria-label="${T(title)}"><header><span>☰ ${title}</span><button class="fd-x" aria-label="Đóng">✕</button></header><div class="fd-main">${render()}</div>
    <footer><div class="fd-foot"><span id="fdCount"></span><button class="fd-clear" type="button">🗑 Xóa tất cả</button></div><div class="fd-btns"><button class="btn ghost" data-a="cancel">Bỏ qua</button><button class="btn" data-a="apply">Áp dụng</button></div></footer></aside>`;
  document.body.appendChild(bg);
  const root = bg.querySelector('.fd');
  const upd = () => { const n = count(read(root)); bg.querySelector('#fdCount').textContent = (EN ? 'Selected: ' : 'Đang chọn: ') + n + (EN ? ' filters' : ' bộ lọc'); };
  root.addEventListener('input', upd); root.addEventListener('change', upd); upd();
  const close = () => { bg.classList.remove('on'); setTimeout(() => bg.remove(), 200); };
  requestAnimationFrame(() => bg.classList.add('on'));
  bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
  root.querySelector('.fd-x').onclick = close;
  root.querySelector('[data-a=cancel]').onclick = close;
  root.querySelector('[data-a=apply]').onclick = () => { onApply(read(root)); close(); };
  root.querySelector('.fd-clear').onclick = () => { onReset(); close(); };
  return root;
}
const fmtD = (x) => (x ? x.split('-').reverse().join('/') : '');
function rangePreset(key, today) {
  const t = new Date(today + 'T00:00:00Z'); const iso = (d) => d.toISOString().slice(0, 10); const add = (n) => iso(new Date(t.getTime() + n * 864e5));
  if (key === 'today') return [today, today];
  if (key === 'yesterday') return [add(-1), add(-1)];
  if (key === '7d') return [add(-6), today];
  if (key === '30d') return [add(-29), today];
  if (key === '90d') return [add(-89), today];
  if (key === 'month') return [today.slice(0, 8) + '01', today];
  if (key === 'lastMonth') { const f = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 1, 1)); const l = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 0)); return [iso(f), iso(l)]; }
  if (key === 'year') return [today.slice(0, 4) + '-01-01', today];
  return null;
}
const PRESETS = [['today', 'Hôm nay'], ['yesterday', 'Hôm qua'], ['7d', '7 ngày qua'], ['30d', '30 ngày qua'], ['month', 'Tháng này'], ['lastMonth', 'Tháng trước'], ['90d', '90 ngày qua'], ['year', 'Từ đầu năm'], ['custom', 'Tùy chọn']];

// ---------- Lịch tick chọn ngày ----------
const isoD = (d) => d.toISOString().slice(0, 10);
const addD = (x, n) => isoD(new Date(Date.parse(x + 'T00:00:00Z') + n * 864e5));
function dayPicker({ title, today, min, softMin, selected, max = 120, incToday = false, onApply }) {
  const sel = new Set(selected);
  let anchor = null, preset = null;
  let view = today.slice(0, 7); // tháng bên phải
  const WD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const monthAdd = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return isoD(d).slice(0, 7); };
  const daysOf = (ym) => { const [y, m] = ym.split('-').map(Number); const n = new Date(Date.UTC(y, m, 0)).getUTCDate(); return [...Array(n).keys()].map((i) => `${ym}-${String(i + 1).padStart(2, '0')}`); };
  const ok = (x) => x >= min && x <= today;
  function month(ym) {
    const ds = daysOf(ym); const lead = (new Date(ds[0] + 'T00:00:00Z').getUTCDay() + 6) % 7;
    const valid = ds.filter(ok); const allOn = valid.length && valid.every((x) => sel.has(x));
    return `<div class="dp-m"><button type="button" class="dp-mt ${allOn ? 'on' : ''}" data-month="${ym}" ${valid.length ? '' : 'disabled'} title="${T('Tick / bỏ tick cả tháng')}">${T('Tháng')} ${+ym.slice(5)}/${ym.slice(0, 4)}</button>
      <div class="dp-g">${WD.map((w, i) => `<button type="button" class="dp-wd" data-wd="${i}" data-ym="${ym}" title="${T('Tick / bỏ tick thứ này trong tháng')}">${w}</button>`).join('')}${'<span></span>'.repeat(lead)}${ds.map((x) => `<button type="button" class="dp-d ${sel.has(x) ? 'on' : ''} ${x === today ? 'td' : ''} ${softMin && x < softMin ? 'soft' : ''}" data-d="${x}" ${ok(x) ? '' : 'disabled'}>${+x.slice(8)}</button>`).join('')}</div></div>`;
  }
  const PR = [['7', '7 ngày qua'], ['14', '14 ngày qua'], ['30', '30 ngày qua'], ['60', '60 ngày qua'], ['month', 'Tháng này'], ['lastMonth', 'Tháng trước'], ['weekend', 'T7 & CN (30 ngày)'], ['weekday', 'T2–T6 (30 ngày)']];
  const m = openModal({ title: title || T('Chọn ngày'), wide: true, body: `<div class="dp"><div class="dp-pr">${PR.map(([k, l]) => `<button type="button" class="btn ghost sm" data-pr="${k}">${T(l)}</button>`).join('')}<label class="chk" style="margin-top:6px"><input type="checkbox" id="dpToday"> ${T('Gồm hôm nay')}</label></div>
    <div class="dp-main"><div class="dp-nav"><button type="button" class="btn ghost sm" data-nav="-1" aria-label="${T('Tháng trước')}">‹</button><button type="button" class="btn ghost sm" data-nav="1" aria-label="${T('Tháng sau')}">›</button></div><div class="dp-ms"></div>
    <p class="hint dp-hint">${T('Bấm từng ngày để tick / bỏ tick. Giữ Shift rồi bấm để tick cả khoảng. Bấm tên tháng hoặc thứ để tick nhanh.')}${softMin ? ` ${T('Ngày mờ: Shopee chỉ trả chi phí theo ngày, không có theo giờ.')}` : ''}</p></div></div>`,
  actions: [{ label: T('Bỏ chọn hết'), cls: 'ghost', onClick: () => { sel.clear(); preset = null; draw(); } }, { label: T('Áp dụng'), onClick: (el, close) => { if (!sel.size) { toast(T('Chưa tick ngày nào')); return; } if (sel.size > max) { toast(`${T('Tối đa')} ${max} ${T('ngày')}`); return; } onApply([...sel].sort(), preset, el.querySelector('#dpToday').checked); close(); } }] });
  const el = m.el;
  const foot = el.querySelector('footer'); const cnt = document.createElement('span'); cnt.className = 'dp-cnt'; foot.prepend(cnt);
  function draw() {
    el.querySelector('.dp-ms').innerHTML = month(monthAdd(view, -1)) + month(view);
    el.querySelector('[data-nav="1"]').disabled = view >= today.slice(0, 7);
    el.querySelector('[data-nav="-1"]').disabled = monthAdd(view, -1) <= min.slice(0, 7);
    cnt.innerHTML = `${T('Đã chọn')} <b>${sel.size}</b> ${T('ngày')}${sel.size > max ? ` · <span class="neg">${T('tối đa')} ${max}</span>` : ''}`;
  }
  const inc = () => el.querySelector('#dpToday').checked;
  const range = (a, b) => { const out = []; for (let x = a; x <= b; x = addD(x, 1)) if (ok(x)) out.push(x); return out; };
  el.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t || t.disabled) return;
    if (t.dataset.d || t.dataset.month || t.dataset.wd) preset = null;
    if (t.dataset.d) {
      const x = t.dataset.d;
      if (e.shiftKey && anchor) { const [a, b] = [anchor, x].sort(); const on = !sel.has(x) || sel.has(anchor); range(a, b).forEach((y) => (on ? sel.add(y) : sel.delete(y))); }
      else if (sel.has(x)) sel.delete(x); else sel.add(x);
      anchor = x; draw(); return;
    }
    if (t.dataset.month) { const v = daysOf(t.dataset.month).filter(ok); const all = v.every((x) => sel.has(x)); v.forEach((x) => (all ? sel.delete(x) : sel.add(x))); draw(); return; }
    if (t.dataset.wd) { const v = daysOf(t.dataset.ym).filter((x) => ok(x) && (new Date(x + 'T00:00:00Z').getUTCDay() + 6) % 7 === +t.dataset.wd); const all = v.every((x) => sel.has(x)); v.forEach((x) => (all ? sel.delete(x) : sel.add(x))); draw(); return; }
    if (t.dataset.nav) { view = monthAdd(view, +t.dataset.nav); draw(); return; }
    if (t.dataset.pr) {
      const k = t.dataset.pr, end = inc() ? today : addD(today, -1); sel.clear();
      let L = [];
      if (/^\d+$/.test(k)) L = range(addD(end, -(+k - 1)), end);
      else if (k === 'month') L = range(today.slice(0, 8) + '01', end);
      else if (k === 'lastMonth') { const ym = monthAdd(today.slice(0, 7), -1); L = daysOf(ym).filter(ok); }
      else { L = range(addD(end, -29), end).filter((x) => { const w = new Date(x + 'T00:00:00Z').getUTCDay(); return k === 'weekend' ? w === 0 || w === 6 : w > 0 && w < 6; }); }
      preset = k; L.forEach((x) => sel.add(x)); view = (L[L.length - 1] || today).slice(0, 7); draw();
    }
  });
  el.querySelector('#dpToday').checked = incToday;
  draw();
}
// ================= ĐƠN HÀNG =================
// ================= HỘP THOẠI + IN ẤN =================
function openModal({ title, body, actions = [], wide = false }) {
  document.querySelector('.md-bg')?.remove();
  const bg = document.createElement('div'); bg.className = 'md-bg';
  bg.innerHTML = `<div class="md ${wide ? 'wide' : ''}" role="dialog" aria-label="${esc(T(title))}"><header><b>${title}</b><button class="fd-x" aria-label="Đóng">✕</button></header><div class="md-body">${body}</div>${actions.length ? `<footer>${actions.map((a, i) => `<button class="btn ${a.cls || ''}" data-i="${i}">${a.label}</button>`).join('')}</footer>` : ''}</div>`;
  document.body.appendChild(bg);
  const close = () => bg.remove();
  bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
  bg.querySelector('.fd-x').onclick = close;
  bg.querySelectorAll('footer [data-i]').forEach((b) => { b.onclick = () => actions[+b.dataset.i].onClick?.(bg.querySelector('.md'), close, b); });
  return { el: bg.querySelector('.md'), close };
}
// Mã vạch Code 128 (bộ B) vẽ bằng SVG, không cần thư viện ngoài
const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
function code128(text, h = 44) {
  const vals = [104]; for (const ch of String(text)) { const v = ch.charCodeAt(0) - 32; if (v >= 0 && v < 95) vals.push(v); }
  let sum = 104; vals.slice(1).forEach((v, i) => { sum += v * (i + 1); }); vals.push(sum % 103, 106);
  let x = 10, rects = '';
  for (const v of vals) { const pat = C128[v]; for (let i = 0; i < pat.length; i++) { const w = +pat[i]; if (i % 2 === 0) rects += `<rect x="${x}" y="0" width="${w}" height="${h}"/>`; x += w; } }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x + 10} ${h}" preserveAspectRatio="none" style="width:100%;height:${h}px" fill="#000">${rects}</svg>`;
}
function printHtml(title, css, html) {
  const w = window.open('', '_blank');
  if (!w) { toast(T('Trình duyệt chặn cửa sổ in, hãy cho phép cửa sổ bật lên (pop-up) cho trang này.')); return; }
  w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(title)}</title><style>*{box-sizing:border-box}body{font-family:Roboto,Arial,sans-serif;color:#111;margin:0}${css}@media print{.noprint{display:none}}</style></head><body><div class="noprint" style="padding:10px;background:#f3f1ff;text-align:center;font-size:14px">${esc(T('Bấm Ctrl + P (hoặc ⌘ + P) để in'))} · <button onclick="print()">🖨 ${esc(T('In ngay'))}</button></div>${html}<script>setTimeout(()=>print(),400)<\/script></body></html>`);
  w.document.close();
}
function printSlips(rows) {
  const css = '@page{size:105mm 148mm;margin:4mm}.slip{page-break-after:always;padding:2mm 1mm;font-size:11px}.slip:last-child{page-break-after:auto}.top{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #000;padding-bottom:4px}.top b{font-size:15px}.id{font-size:16px;font-weight:800;text-align:center;letter-spacing:1px;margin:2px 0 6px}table{width:100%;border-collapse:collapse;margin-top:4px}th,td{border-bottom:1px dashed #999;padding:3px 2px;text-align:left;vertical-align:top}td.q,th.q{text-align:center;width:28px;font-weight:700;font-size:13px}.meta{display:flex;flex-wrap:wrap;gap:4px 12px;margin:4px 0;font-size:10.5px}.tot{text-align:right;font-weight:700;margin-top:4px}.ck{display:inline-block;width:12px;height:12px;border:1.5px solid #000;vertical-align:middle}td.c{width:20px;text-align:center}@media screen{.slip{max-width:105mm;margin:10px auto;border:1px dashed #bbb;padding:4mm}}';
  const html = rows.map((o) => `<div class="slip"><div class="top"><b>🐾 ${esc(BRAND.name)}</b><span>${esc(o.shopName)}</span></div>${code128(o.id)}<div class="id">${esc(o.id)}</div>
    <div class="meta"><span>${esc(T('Ngày đặt'))}: <b>${esc(o.time)}</b></span><span>${esc(T('Người mua'))}: <b>${esc(o.buyer)}</b></span>${o.carrier ? `<span>${esc(T('Vận chuyển'))}: <b>${esc(o.carrier)}</b></span>` : ''}${o.tracking ? `<span>${esc(T('Mã vận đơn'))}: <b>${esc(o.tracking)}</b></span>` : ''}<span>${o.cod ? 'COD' : esc(T('Đã thanh toán online'))}</span>${o.assignee ? `<span>👤 ${esc(o.assignee)}</span>` : ''}${o.tags?.length ? `<span>🏷 ${esc(o.tags.join(', '))}</span>` : ''}</div>
    <table><thead><tr><th class="q">${esc(T('SL'))}</th><th>${esc(T('Sản phẩm'))}</th><th></th></tr></thead><tbody>${o.itemsView.map((i) => `<tr><td class="q">${i.qty}</td><td>${esc(i.name)}<div style="color:#555">SKU: ${esc(i.sku)}</div></td><td class="c"><span class="ck"></span></td></tr>`).join('')}</tbody></table>
    <div class="tot">${esc(T('Tổng SL'))}: ${o.qtyTotal} · ${esc(T('Tiền hàng'))}: ${vnd(o.revenue)}</div></div>`).join('');
  printHtml(T('Thông tin đơn hàng'), css, html);
}
function printPicklist(rows) {
  const by = {};
  rows.forEach((o) => o.itemsView.forEach((i) => { const k = i.sku; (by[k] = by[k] || { sku: i.sku, name: i.name, qty: 0, orders: new Set() }); by[k].qty += i.qty; by[k].orders.add(o.id); }));
  const L = Object.values(by).sort((a, b) => String(a.sku).localeCompare(String(b.sku)));
  const now = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  const css = '@page{size:A4;margin:12mm}body{font-size:12px}h1{font-size:18px;margin:0 0 4px}.sub{color:#555;margin-bottom:10px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #bbb;padding:5px 6px;text-align:left;vertical-align:top}th{background:#f0f0f0}td.n{text-align:center;font-weight:700;font-size:14px;width:60px}td.c{width:34px;text-align:center}.ords{color:#555;font-size:10.5px}h2{font-size:14px;margin:18px 0 6px}';
  const html = `<div style="padding:4mm"><h1>🐾 ${esc(T('Phiếu nhặt hàng'))} · ${esc(BRAND.name)}</h1><div class="sub">${esc(now)} · ${rows.length} ${esc(T('đơn'))} · ${L.length} ${esc(T('mã'))} · ${esc(T('tổng'))} ${L.reduce((a, x) => a + x.qty, 0)} ${esc(T('sản phẩm'))}</div>
    <table><thead><tr><th>#</th><th>SKU</th><th>${esc(T('Sản phẩm'))}</th><th>${esc(T('SL'))}</th><th>${esc(T('Đơn'))}</th><th>✓</th></tr></thead><tbody>${L.map((x, i) => `<tr><td class="c">${i + 1}</td><td><b>${esc(x.sku)}</b></td><td>${esc(x.name)}</td><td class="n">${x.qty}</td><td class="ords">${x.orders.size} ${esc(T('đơn'))}: ${esc([...x.orders].join(', '))}</td><td class="c">☐</td></tr>`).join('')}</tbody></table>
    <h2>${esc(T('Danh sách đơn'))}</h2><table><thead><tr><th>${esc(T('Mã đơn'))}</th><th>${esc(T('Vận chuyển'))}</th><th>${esc(T('Sản phẩm'))}</th><th>✓</th></tr></thead><tbody>${rows.map((o) => `<tr><td><b>${esc(o.id)}</b>${o.tracking ? `<div class="ords">${esc(o.tracking)}</div>` : ''}</td><td>${esc(o.carrier || '–')}</td><td>${esc(o.itemsText)}</td><td class="c">☐</td></tr>`).join('')}</tbody></table></div>`;
  printHtml(T('Phiếu nhặt hàng'), css, html);
}

const ORD_DEF = () => ({ status: 'all', shop: 'all', q: '', page: 1, sort: 'new', field: 'create', preset: '30d', from: '', to: '', carrier: [], recon: '', payment: '', qtyMode: 'qty', qtyOp: 'gte', qty: '', hour: '', hourFrom: '', hourTo: '', ship: '', tag: [], skip: '', assignee: '' });
const HOUR_PRESETS = [['', 'Cả ngày'], ['0-5', '0h – 6h (đêm)'], ['6-11', '6h – 12h (sáng)'], ['12-17', '12h – 18h (chiều)'], ['18-23', '18h – 24h (tối)'], ['custom', 'Tùy chọn']];
function ordFilterCount(O) { return (O.ship ? 1 : 0) + ((O.tag || []).length ? 1 : 0) + (O.skip ? 1 : 0) + (O.assignee ? 1 : 0) + (O.carrier.length ? 1 : 0) + (O.recon ? 1 : 0) + (O.payment ? 1 : 0) + (O.qty !== '' ? 1 : 0) + (O.hour ? 1 : 0) + (O.field !== 'create' ? 1 : 0) + (O.preset !== '30d' ? 1 : 0) + (O.shop !== 'all' ? 1 : 0); }
// Đơn hàng: 2 mục — Đơn hàng | Hỏa tốc
async function pageOrders(el) {
  let v = 'list'; try { v = localStorage.getItem('pwh_orders_view') || 'list'; } catch (e) { /* bỏ qua */ }
  if (location.hash.includes('express')) v = 'express';
  el.innerHTML = `<div class="seg kho-views" id="ordViews" role="tablist"><button type="button" data-v="list">📦 ${T('Đơn hàng')}</button><button type="button" data-v="express">⚡ ${T('Hỏa tốc')}</button></div><div id="ordView"></div>`;
  const go = (k) => { v = k; try { localStorage.setItem('pwh_orders_view', k); } catch (e) { /* bỏ qua */ } [...$('#ordViews').children].forEach((b) => b.classList.toggle('on', b.dataset.v === k)); const box = $('#ordView'); box.innerHTML = ''; (k === 'express' ? pageExpress(box) : pageOrdersList(box)).catch((e) => { box.innerHTML = `<div class="empty">⚠️ ${esc(e.message)}</div>`; }); };
  $('#ordViews').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b && b.dataset.v !== v) go(b.dataset.v); };
  go(v);
}
async function pageOrdersList(el) {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('pwh_ord_f') || '{}'); } catch (e) { /* bỏ qua */ }
  const O = S.orders = { ...ORD_DEF(), ...saved, page: 1, q: '' };
  const save = () => { try { const { page, q, ...rest } = O; localStorage.setItem('pwh_ord_f', JSON.stringify(rest)); } catch (e) { /* bỏ qua */ } };
  el.innerHTML = `<section class="card">
    <div class="row" style="margin-bottom:12px"><div class="tabs" id="oTabs"></div></div>
    <div class="row" style="margin-bottom:10px;gap:8px">
      <select id="oShop"><option value="all">Tất cả shop</option>${S.me.shops.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>
      <button class="btn ghost sm fd-open" id="oDate" type="button"></button>
      <input type="search" id="oQ" placeholder="Tìm mã đơn, người mua, SKU, tên sản phẩm…" style="min-width:280px" />
      <button class="btn ghost sm fd-open" id="oFilter" type="button"></button>
      <select id="oSort" title="Sắp xếp"><option value="new">Mới nhất</option><option value="old">Cũ nhất</option><option value="value_desc">Tiền hàng cao → thấp</option><option value="value_asc">Tiền hàng thấp → cao</option></select>
      <span class="spacer" style="flex:1"></span>
      <button class="btn y sm" id="oPack">📦 Nhờ Sales Admin lập danh sách đóng gói</button>
    </div>
    <div class="fd-chips" id="oChips"></div>
    <div class="ob" id="oBar" hidden>
      <div class="ob-sel"><b id="oSelN">0</b> <span>đơn đã chọn</span> <button class="ob-x" id="oSelAll" type="button" hidden></button> <button class="ob-x" id="oSelClear" type="button">Bỏ chọn</button></div>
      <div class="ob-grp"><span class="ob-l">Kho:</span><button class="ob-b" data-act="pack" type="button" title="Mới → Đang đóng gói · trừ tồn Kho tổng ngay">📦 Đóng gói</button><button class="ob-b" data-act="unpack" type="button" title="Đang đóng gói → Mới · trả lại giữ hàng">↩ Bỏ đóng gói</button></div>
      <div class="ob-grp"><span class="ob-l">Đơn Shopee:</span><button class="ob-b teal" data-act="ship" type="button">➤ Chuẩn bị hàng</button></div>
      <div class="ob-grp"><span class="ob-l">In:</span><button class="ob-b" data-act="label" type="button">🖨 Phiếu giao hàng</button><button class="ob-b" data-act="slip" type="button">🖨 Thông tin đơn hàng</button><button class="ob-b" data-act="pick" type="button">🖨 Phiếu nhặt hàng</button></div>
      <div class="ob-grp"><span class="ob-l">Hành động:</span><button class="ob-b" data-act="tag" type="button">🏷 Gắn thẻ</button><button class="ob-b" data-act="assign" type="button">👥 Phân công xử lý</button><button class="ob-b" data-act="skip" type="button">✓ Bỏ qua đơn</button></div>
    </div>
    <div class="tbl-wrap" id="oTbl"><div class="loading">Đang tải…</div></div>
    <div class="pager" id="oPager"></div></section>`;
  let last = null;
  const SEL = new Map(); // id → dòng đơn
  const onNew = () => { if (!document.getElementById('oTbl')) { window.removeEventListener('pwh:neworders', onNew); return; } if (!SEL.size) load(); };
  window.addEventListener('pwh:neworders', onNew);
  $('#oShop').value = O.shop; $('#oSort').value = O.sort;
  $('#oShop').onchange = (e) => { O.shop = e.target.value; O.page = 1; save(); load(); };
  $('#oSort').onchange = (e) => { O.sort = e.target.value; O.page = 1; save(); load(); };
  let t; $('#oQ').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { O.q = e.target.value; O.page = 1; load(); }, 300); };
  $('#oPack').onclick = () => openDrawer('admin-san', 'Lập danh sách đóng gói các đơn chờ lấy hàng theo SKU và chỉ ra đơn sắp quá hạn.');
  $('#oTabs').onclick = (e) => { const b = e.target.closest('[data-s]'); if (b) { O.status = b.dataset.s; O.page = 1; load(); } };
  $('#oPager').onclick = (e) => { const b = e.target.closest('[data-pg]'); if (b) { O.page = +b.dataset.pg; load(); window.scrollTo({ top: 0, behavior: 'smooth' }); } };
  $('#oFilter').onclick = $('#oDate').onclick = () => openFilter();
  $('#oChips').onclick = (e) => {
    const b = e.target.closest('[data-rm]'); if (!b) return;
    const k = b.dataset.rm; const D0 = ORD_DEF();
    if (k === 'time') { O.preset = D0.preset; O.from = ''; O.to = ''; O.field = 'create'; } else if (k === 'qty') { O.qty = ''; } else if (k === 'hour') { O.hour = ''; O.hourFrom = ''; O.hourTo = ''; } else O[k] = D0[k];
    if (k === 'shop') $('#oShop').value = 'all';
    O.page = 1; save(); load();
  };
  const range = () => (O.preset === 'custom' ? [O.from || S.me.today, O.to || S.me.today] : rangePreset(O.preset, S.me.today));
  function openFilter() {
    const carriers = last?.carriers || [];
    filterDrawer({
      render: () => {
        const [f, to] = range();
        return fdSec('Thời gian', `<div class="fd-grid"><select id="fField"><option value="create" ${O.field === 'create' ? 'selected' : ''}>Ngày tạo đơn</option><option value="update" ${O.field === 'update' ? 'selected' : ''}>Ngày cập nhật đơn</option></select>
            <select id="fPreset">${PRESETS.map(([k, l]) => `<option value="${k}" ${O.preset === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
            <div class="fd-grid fd-dates" ${O.preset === 'custom' ? '' : 'hidden'}><label>Từ<input type="date" id="fFrom" value="${f}" max="${S.me.today}"></label><label>Đến<input type="date" id="fTo" value="${to}" max="${S.me.today}"></label></div>`)
          + `<div class="fd-grid fd-pad"><label class="fd-lbl">Shop<select id="fShop"><option value="all">Tất cả shop</option>${S.me.shops.map((s) => `<option value="${s.id}" ${O.shop === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
            <label class="fd-lbl">Thanh toán<select id="fPay"><option value="">Tất cả</option><option value="cod" ${O.payment === 'cod' ? 'selected' : ''}>Thanh toán khi nhận (COD)</option><option value="online" ${O.payment === 'online' ? 'selected' : ''}>Đã thanh toán online</option></select></label></div>`
          + fdSec('Xử lý đơn', `<div class="fd-grid"><label class="fd-lbl">Chuẩn bị hàng<select id="fShip"><option value="">Tất cả</option><option value="ready" ${O.ship === 'ready' ? 'selected' : ''}>Chờ chuẩn bị hàng</option><option value="processed" ${O.ship === 'processed' ? 'selected' : ''}>Đã chuẩn bị, chờ lấy</option></select></label>
            <label class="fd-lbl">Người xử lý<select id="fAsg"><option value="">Tất cả</option><option value="__none" ${O.assignee === '__none' ? 'selected' : ''}>Chưa phân công</option>${(last?.people || []).map(([p, n]) => `<option value="${esc(p)}" ${O.assignee === p ? 'selected' : ''}>${esc(p)} (${n})</option>`).join('')}</select></label>
            <label class="fd-lbl">Đơn đã bỏ qua<select id="fSkip"><option value="">Hiện tất cả</option><option value="hide" ${O.skip === 'hide' ? 'selected' : ''}>Ẩn đơn đã bỏ qua</option><option value="only" ${O.skip === 'only' ? 'selected' : ''}>Chỉ đơn đã bỏ qua</option></select></label></div>`, !!(O.ship || O.assignee || O.skip), (O.ship ? 1 : 0) + (O.assignee ? 1 : 0) + (O.skip ? 1 : 0))
          + fdSec('Lọc theo thẻ', (last?.tags || []).length ? `<div class="fd-checks">${last.tags.map(([t, n]) => `<label><input type="checkbox" name="fTag" value="${esc(t)}" ${(O.tag || []).includes(t) ? 'checked' : ''}> <span data-no-i18n>🏷 ${esc(t)}</span> <small>${nf(n)}</small></label>`).join('')}</div>` : '<p class="hint">Chưa có thẻ nào. Chọn đơn rồi bấm 🏷 Gắn thẻ để tạo.</p>', !!(O.tag || []).length, (O.tag || []).length ? 1 : 0)
          + fdSec('Vận chuyển', carriers.length ? `<div class="fd-checks">${carriers.map(([c, n]) => `<label><input type="checkbox" name="fCar" value="${esc(c)}" ${O.carrier.includes(c) ? 'checked' : ''}> <span>${esc(c)}</span> <small>${nf(n)}</small></label>`).join('')}</div>` : '<p class="hint">Chưa có dữ liệu đơn vị vận chuyển.</p>', true, O.carrier.length)
          + fdSec('Lọc theo số lượng sản phẩm', `<div class="fd-grid"><select id="fQMode" class="fd-full"><option value="qty" ${O.qtyMode === 'qty' ? 'selected' : ''}>Tổng số sản phẩm trong đơn</option><option value="lines" ${O.qtyMode === 'lines' ? 'selected' : ''}>Số loại sản phẩm (SKU) trong đơn</option></select>${opSel('fQOp', O.qtyOp)}<input type="number" min="0" id="fQty" placeholder="Tất cả" value="${esc(O.qty)}"></div>`, true, O.qty !== '' ? 1 : 0)
          + fdSec('Đơn hàng theo khung giờ', `<div class="fd-grid"><select id="fHour" class="fd-full">${HOUR_PRESETS.map(([k, l]) => `<option value="${k}" ${O.hour === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
            <div class="fd-grid fd-hours" ${O.hour === 'custom' ? '' : 'hidden'}><label>Từ giờ<select id="fHF">${[...Array(24).keys()].map((h) => `<option ${String(O.hourFrom) === String(h) ? 'selected' : ''}>${h}</option>`).join('')}</select></label><label>Đến hết giờ<select id="fHT">${[...Array(24).keys()].map((h) => `<option ${String(O.hourTo === '' ? 23 : O.hourTo) === String(h) ? 'selected' : ''}>${h}</option>`).join('')}</select></label></div>`, !!O.hour, O.hour ? 1 : 0)
          + fdSec('Trạng thái đối soát', `<div class="fd-checks">${[['', 'Tất cả'], ['paid', 'Đã đối soát (Shopee đã trả tiền)'], ['unpaid', 'Chưa đối soát']].map(([k, l]) => `<label><input type="radio" name="fRecon" value="${k}" ${O.recon === k ? 'checked' : ''}> <span>${l}</span></label>`).join('')}</div>`, !!O.recon, O.recon ? 1 : 0);
      },
      read: (r) => {
        const hour = r.querySelector('#fHour').value;
        r.querySelector('.fd-dates').hidden = r.querySelector('#fPreset').value !== 'custom';
        r.querySelector('.fd-hours').hidden = hour !== 'custom';
        return {
          field: r.querySelector('#fField').value, preset: r.querySelector('#fPreset').value, from: r.querySelector('#fFrom').value, to: r.querySelector('#fTo').value,
          shop: r.querySelector('#fShop').value, payment: r.querySelector('#fPay').value, carrier: [...r.querySelectorAll('[name=fCar]:checked')].map((i) => i.value),
          qtyMode: r.querySelector('#fQMode').value, qtyOp: r.querySelector('#fQOp').value, qty: r.querySelector('#fQty').value,
          hour, hourFrom: r.querySelector('#fHF').value, hourTo: r.querySelector('#fHT').value, recon: r.querySelector('[name=fRecon]:checked')?.value || '',
          ship: r.querySelector('#fShip').value, assignee: r.querySelector('#fAsg').value, skip: r.querySelector('#fSkip').value, tag: [...r.querySelectorAll('[name=fTag]:checked')].map((i) => i.value),
        };
      },
      count: (v) => ordFilterCount({ ...O, ...v }),
      onApply: (v) => { Object.assign(O, v, { page: 1 }); $('#oShop').value = O.shop; save(); load(); },
      onReset: () => { Object.assign(O, ORD_DEF(), { q: O.q, sort: O.sort }); $('#oShop').value = 'all'; save(); load(); },
    });
  }
  function chips(d) {
    const out = [];
    const pl = PRESETS.find((p) => p[0] === O.preset)?.[1] || '';
    if (O.preset !== '30d' || O.field !== 'create') out.push(['time', `${O.field === 'update' ? T('Ngày cập nhật') : T('Ngày tạo')}: ${O.preset === 'custom' ? `${fmtD(d.from)} – ${fmtD(d.to)}` : T(pl)}`]);
    if (O.shop !== 'all') out.push(['shop', S.me.shops.find((s) => s.id === O.shop)?.name || O.shop]);
    if (O.carrier.length) out.push(['carrier', `${T('Vận chuyển')}: ${O.carrier.join(', ')}`]);
    if (O.payment) out.push(['payment', O.payment === 'cod' ? 'COD' : T('Thanh toán online')]);
    if (O.qty !== '') out.push(['qty', `${O.qtyMode === 'lines' ? T('Số loại SP') : T('Số SP')} ${{ eq: '=', gt: '>', lt: '<', gte: '≥', lte: '≤' }[O.qtyOp]} ${O.qty}`]);
    if (O.hour) { const [a, b] = O.hour === 'custom' ? [O.hourFrom || 0, O.hourTo === '' ? 23 : O.hourTo] : O.hour.split('-'); out.push(['hour', `${T('Khung giờ')} ${a}h – ${+b + 1}h`]); }
    if (O.recon) out.push(['recon', O.recon === 'paid' ? T('Đã đối soát') : T('Chưa đối soát')]);
    if (O.ship) out.push(['ship', O.ship === 'ready' ? T('Chờ chuẩn bị hàng') : T('Đã chuẩn bị, chờ lấy')]);
    if ((O.tag || []).length) out.push(['tag', `🏷 ${O.tag.join(', ')}`]);
    if (O.assignee) out.push(['assignee', `👤 ${O.assignee === '__none' ? T('Chưa phân công') : O.assignee}`]);
    if (O.skip) out.push(['skip', O.skip === 'hide' ? T('Ẩn đơn đã bỏ qua') : T('Chỉ đơn đã bỏ qua')]);
    return out.map(([k, l]) => `<span class="fd-chip">${esc(l)}<button data-rm="${k}" title="Bỏ lọc" aria-label="Bỏ lọc">✕</button></span>`).join('');
  }
  async function load() {
    const [f, to] = range();
    const [hf, ht] = O.hour === 'custom' ? [O.hourFrom, O.hourTo] : O.hour ? O.hour.split('-') : ['', ''];
    const d = last = await api('/api/orders?' + new URLSearchParams({ status: O.status, shop: O.shop, q: O.q, page: O.page, sort: O.sort, field: O.field, from: f, to, carrier: O.carrier.join('|'), recon: O.recon, payment: O.payment, qtyMode: O.qtyMode, qtyOp: O.qtyOp, qty: O.qty, hourFrom: hf ?? '', hourTo: ht ?? '', ship: O.ship, tag: (O.tag || []).join('|'), skip: O.skip, assignee: O.assignee }));
    const n = ordFilterCount(O);
    $('#oFilter').innerHTML = `☰ ${T('Bộ lọc')}${n ? ` <b class="fd-n">${n}</b>` : ''}`;
    $('#oDate').innerHTML = `📅 ${fmtD(d.from)} – ${fmtD(d.to)}`;
    $('#oChips').innerHTML = chips(d);
    const all = Object.values(d.counts).reduce((a, b) => a + b, 0);
    $('#oTabs').innerHTML = `<button data-s="all" class="${O.status === 'all' ? 'on' : ''}">Tất cả<span class="c">${nf(all)}</span></button>` + Object.entries(d.statusLabels).map(([k, l]) => `<button data-s="${k}" class="${O.status === k ? 'on' : ''}" title="${STATUS_HINT[k] ? esc(T(STATUS_HINT[k])) : ''}">${l}<span class="c">${nf(d.counts[k])}</span></button>`).join('');
    $('#oTbl').innerHTML = d.rows.length ? `<table class="t ot"><thead><tr><th class="ck"><input type="checkbox" id="oAll" aria-label="Chọn tất cả đơn trên trang"></th><th>Mã đơn</th><th>Thời gian</th><th>Shop</th><th>Sản phẩm</th><th class="r">SL</th><th>Vận chuyển</th><th class="r">Tiền hàng</th><th>Đối soát</th><th>Trạng thái</th></tr></thead><tbody>
      ${d.rows.map((o) => `<tr class="${SEL.has(o.id) ? 'sel' : ''} ${o.skip ? 'skip' : ''}" data-id="${esc(o.id)}"><td class="ck"><input type="checkbox" data-ck="${esc(o.id)}" ${SEL.has(o.id) ? 'checked' : ''} aria-label="Chọn đơn"></td><td><b>${o.id}</b> <button class="cp" data-cp="${esc(o.id)}" title="Chép mã đơn" aria-label="Chép mã đơn">⧉</button><div class="sku" data-no-i18n>${esc(o.buyer)}</div>${o.tags.length ? `<div class="otags">${o.tags.map((t) => `<span data-no-i18n>🏷 ${esc(t)}</span>`).join('')}</div>` : ''}</td><td class="num">${o.time}</td><td>${esc(o.shopName)}</td><td class="pn" style="font-weight:400" data-no-i18n>${esc(o.itemsText)}</td><td class="r num">${o.qtyTotal}</td>
        <td>${o.carrier ? `<span class="carrier">${esc(o.carrier)}</span>` : '<span class="muted">–</span>'}<div class="sku">${o.cod ? 'COD' : T('Online')}</div></td>
        <td class="r num"><b>${vnd(o.revenue)}</b></td><td>${o.paid ? `<span class="tag g" title="${o.payout != null ? T('Sàn trả') + ' ' + vnd(o.payout) : ''}">${T('Đã nhận tiền')}</span>` : o.status === 'da_huy' ? '<span class="muted">–</span>' : `<span class="tag n">${T('Chưa')}</span>`}</td>
        <td><span class="tag ${STATUS_TAG[o.status]}">${o.statusLabel}</span>${o.status === 'cho_xac_nhan' || o.status === 'moi' ? `<div class="osub">🔒 ${T('Giữ hàng')}</div>` : ''}${o.packAt ? `<div class="sku">📦 ${T('Đóng gói')} ${new Date(o.packAt).toLocaleString(LOC, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}${o.packBy && o.packBy !== 'demo' ? ` · <span data-no-i18n>${esc(o.packBy)}</span>` : ''}</div>` : ''}${o.ship === 'ready' ? `<div class="osub w">${T('Chờ chuẩn bị')}</div>` : o.ship === 'processed' ? `<div class="osub ok">${T('Đã chuẩn bị')}</div>` : ''}${o.tracking ? `<div class="sku">🚚 ${esc(o.tracking)}</div>` : ''}${o.printed ? `<div class="sku">🖨 ${T('Đã in phiếu')}</div>` : ''}${o.assignee ? `<div class="sku" data-no-i18n>👤 ${esc(o.assignee)}</div>` : ''}${o.skip ? `<div class="sku">⏭ ${T('Đã bỏ qua')}</div>` : ''}</td></tr>`).join('')}
      </tbody></table>` : `<div class="empty">${T('Không có đơn nào khớp bộ lọc')} 🐾</div>`;
    d.rows.forEach((o) => { if (SEL.has(o.id)) SEL.set(o.id, o); });
    syncSel();
    const pages = Math.ceil(d.total / d.size);
    $('#oPager').innerHTML = `${nf(d.total)} ${T('đơn')} · ${T('tổng tiền hàng')} <b>${vnd(d.totalValue)}</b> · ${T('trang')} ${d.page}/${Math.max(1, pages)} ${d.page > 1 ? `<button class="btn ghost sm" data-pg="${d.page - 1}">←</button>` : ''}${d.page < pages ? `<button class="btn ghost sm" data-pg="${d.page + 1}">→</button>` : ''}`;
  }
  // ---------- chọn đơn ----------
  function syncSel() {
    const bar = $('#oBar'); bar.hidden = !SEL.size;
    $('#oSelN').textContent = nf(SEL.size);
    const boxes = [...document.querySelectorAll('#oTbl [data-ck]')];
    const all = $('#oAll'); if (all) { const n = boxes.filter((b) => b.checked).length; all.checked = boxes.length && n === boxes.length; all.indeterminate = n > 0 && n < boxes.length; }
    const sa = $('#oSelAll');
    sa.hidden = !(last && all?.checked && last.total > SEL.size);
    if (!sa.hidden) sa.textContent = (EN ? `Select all ${nf(Math.min(last.total, 500))} matching orders` : `Chọn tất cả ${nf(Math.min(last.total, 500))} đơn khớp bộ lọc`);
    const allSkip = SEL.size && [...SEL.values()].every((o) => o.skip);
    bar.querySelector('[data-act=skip]').textContent = allSkip ? T('↺ Bỏ đánh dấu bỏ qua') : T('✓ Bỏ qua đơn');
  }
  $('#oTbl').addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'oAll') { document.querySelectorAll('#oTbl [data-ck]').forEach((b) => { b.checked = t.checked; const o = last.rows.find((r) => r.id === b.dataset.ck); if (t.checked) SEL.set(o.id, o); else SEL.delete(o.id); b.closest('tr').classList.toggle('sel', t.checked); }); syncSel(); return; }
    if (t.dataset.ck) { const o = last.rows.find((r) => r.id === t.dataset.ck); if (t.checked) SEL.set(o.id, o); else SEL.delete(o.id); t.closest('tr').classList.toggle('sel', t.checked); syncSel(); }
  });
  $('#oTbl').addEventListener('click', (e) => {
    const cp = e.target.closest('[data-cp]'); if (cp) { navigator.clipboard?.writeText(cp.dataset.cp).then(() => toast(`📋 ${T('Đã chép')} ${cp.dataset.cp}`)); return; }
    const tr = e.target.closest('tr[data-id]'); if (!tr || e.target.closest('input,button,a')) return;
    const b = tr.querySelector('[data-ck]'); b.checked = !b.checked; b.dispatchEvent(new Event('change', { bubbles: true }));
  });
  $('#oSelClear').onclick = () => { SEL.clear(); document.querySelectorAll('#oTbl [data-ck]').forEach((b) => { b.checked = false; b.closest('tr').classList.remove('sel'); }); syncSel(); };
  $('#oSelAll').onclick = async () => {
    const [f, to] = range(); const [hf, ht] = O.hour === 'custom' ? [O.hourFrom, O.hourTo] : O.hour ? O.hour.split('-') : ['', ''];
    const d = await api('/api/orders?' + new URLSearchParams({ status: O.status, shop: O.shop, q: O.q, page: 1, size: 500, sort: O.sort, field: O.field, from: f, to, carrier: O.carrier.join('|'), recon: O.recon, payment: O.payment, qtyMode: O.qtyMode, qtyOp: O.qtyOp, qty: O.qty, hourFrom: hf ?? '', hourTo: ht ?? '', ship: O.ship, tag: (O.tag || []).join('|'), skip: O.skip, assignee: O.assignee }));
    d.rows.forEach((o) => SEL.set(o.id, o)); syncSel();
  };
  const selRows = () => [...SEL.values()];
  const refId = (o) => ({ shop: o.shop, id: o.id });
  function resultList(results) {
    const bad = results.filter((r) => !r.ok && r.error);
    if (!bad.length) return '';
    const by = new Map(); bad.forEach((r) => { if (!by.has(r.error)) by.set(r.error, []); by.get(r.error).push(r.id); });
    return `<div class="md-err"><b>${nf(bad.length)} ${T('đơn chưa xử lý được')}:</b><ul>${[...by].slice(0, 12).map(([msg, ids]) => `<li><span>${esc(T(msg))}</span><div class="md-ids" data-no-i18n>${nf(ids.length)} · ${esc(ids.slice(0, 8).join(', '))}${ids.length > 8 ? ' …' : ''}</div></li>`).join('')}</ul></div>`;
  }
  const ACT = {
    async ship() {
      const all = selRows(); const ok = all.filter((o) => o.ship === 'ready');
      if (!ok.length) { toast(T('Không có đơn nào đang "Chờ chuẩn bị hàng" trong các đơn đã chọn')); return; }
      const m = openModal({ title: T('Chuẩn bị hàng trên Shopee'), body: `<div class="loading">${T('Đang hỏi Shopee cách giao cho đơn này…')}</div>` });
      const p = await api('/api/orders/ship-params', { method: 'POST', body: JSON.stringify(refId(ok[0])) }).catch((e) => ({ error: e.message }));
      if (p.error) { m.el.querySelector('.md-body').innerHTML = `<div class="md-err">⚠️ <span data-no-i18n>${esc(p.error)}</span></div>`; return; }
      m.close();
      const addr = p.pickup || [];
      const body = `<p>${T('Sẽ chuẩn bị hàng cho')} <b>${nf(ok.length)}</b> ${T('đơn')}${all.length > ok.length ? ` (${T('bỏ qua')} ${nf(all.length - ok.length)} ${T('đơn không ở trạng thái chờ chuẩn bị')})` : ''}.</p>
        <div class="md-opts">${addr.length ? `<label class="md-opt"><input type="radio" name="mShip" value="pickup" checked> <b>🚚 ${T('Đơn vị vận chuyển đến lấy hàng')}</b></label>
          <div class="md-sub" id="mPick"><label class="fd-lbl">${T('Địa chỉ lấy hàng')}<select id="mAddr">${addr.map((a) => `<option value="${esc(a.id)}" ${(a.flags || []).includes('pickup_address') ? 'selected' : ''} data-no-i18n>${esc(a.text)}</option>`).join('')}</select></label><label class="fd-lbl">${T('Thời gian lấy hàng')}<select id="mSlot"></select></label></div>` : ''}
          ${p.dropoff ? `<label class="md-opt"><input type="radio" name="mShip" value="dropoff" ${addr.length ? '' : 'checked'}> <b>🏤 ${T('Tự mang hàng ra bưu cục')}</b></label>` : ''}
          ${!addr.length && !p.dropoff ? `<div class="md-err">${T('Shopee chưa cho chọn cách giao cho đơn này. Hãy xử lý trên Kênh Người Bán.')}</div>` : ''}</div>
        <p class="hint">${T('Các đơn khác dùng cùng địa chỉ và khung giờ gợi ý gần nhất của từng đơn vị vận chuyển. Sau khi xác nhận, Shopee cấp mã vận đơn và bạn có thể in phiếu giao hàng. Thao tác này gửi thẳng lên Shopee.')}</p>`;
      const mm = openModal({ title: T('Chuẩn bị hàng trên Shopee'), body, actions: [{ label: T('Hủy'), cls: 'ghost', onClick: (_, c) => c() }, { label: `➤ ${T('Xác nhận chuẩn bị hàng')}`, onClick: async (el, close, btn) => {
        const method = el.querySelector('[name=mShip]:checked')?.value; if (!method) return;
        btn.disabled = true; btn.textContent = T('Đang gửi lên Shopee…');
        const r = await api('/api/orders/ship', { method: 'POST', body: JSON.stringify({ orders: ok.map(refId), method, address_id: el.querySelector('#mAddr')?.value, pickup_time_id: el.querySelector('#mSlot')?.value }) }).catch((e) => ({ error: e.message }));
        close();
        if (r.error) { openModal({ title: T('Chuẩn bị hàng'), body: `<div class="md-err">⚠️ <span data-no-i18n>${esc(r.error)}</span></div>` }); return; }
        const good = r.results.filter((x) => x.ok);
        openModal({ title: T('Chuẩn bị hàng'), body: `<p>✅ ${T('Đã chuẩn bị hàng')} <b>${nf(good.length)}</b> / ${nf(r.results.length)} ${T('đơn')}${r.demo ? ` <span class="tag y">${T('dữ liệu mẫu')}</span>` : ''}.</p>${resultList(r.results)}${good.length && !r.demo ? `<p class="hint">${T('Shopee cần vài giây đến vài phút để cấp mã vận đơn. Sau đó chọn các đơn và bấm 🖨 Phiếu giao hàng.')}</p>` : ''}`, actions: [{ label: T('Đóng'), cls: 'ghost', onClick: (_, c) => c() }] });
        SEL.clear(); load();
      } }] });
      const fillSlots = () => { const a = addr.find((x) => String(x.id) === mm.el.querySelector('#mAddr').value) || addr[0]; mm.el.querySelector('#mSlot').innerHTML = (a?.slots || []).map((s) => `<option value="${esc(s.id)}" ${s.recommended ? 'selected' : ''} data-no-i18n>${esc(s.text)}${s.recommended ? ' ⭐' : ''}</option>`).join('') || `<option value="">${T('Shopee tự chọn')}</option>`; };
      if (addr.length) { fillSlots(); mm.el.querySelector('#mAddr').onchange = fillSlots; mm.el.addEventListener('change', (e) => { if (e.target.name === 'mShip') mm.el.querySelector('#mPick').hidden = e.target.value !== 'pickup'; }); }
    },
    async label() {
      const all = selRows(); const ok = all.filter((o) => o.ship === 'processed');
      if (!ok.length) { toast(T('Chỉ in được phiếu cho đơn "Đã chuẩn bị" (chưa giao cho đơn vị vận chuyển)')); return; }
      if (ok.length > 100) { toast(T('Mỗi lần in tối đa 100 đơn')); return; }
      const m = openModal({ title: T('In phiếu giao hàng Shopee'), body: `<div class="loading">${T('Shopee đang tạo phiếu cho')} ${nf(ok.length)} ${T('đơn… (có thể mất vài chục giây)')}</div>` });
      const r = await api('/api/orders/labels', { method: 'POST', body: JSON.stringify({ orders: ok.map(refId) }) }).catch((e) => ({ error: e.message }));
      if (r.error) { m.el.querySelector('.md-body').innerHTML = `<div class="md-err">⚠️ <span data-no-i18n>${esc(r.error)}</span></div>`; return; }
      m.el.querySelector('.md-body').innerHTML = `${r.files.length ? `<p>✅ ${T('Phiếu đã sẵn sàng, bấm để mở và in')}:</p><div class="md-files">${r.files.map((f, i) => `<a class="btn" href="${f.url}" target="_blank" rel="noopener">🖨 ${T('Mở phiếu')} ${r.files.length > 1 ? `${i + 1} ` : ''}(${nf(f.count)} ${T('đơn')})</a>`).join('')}</div>${all.length > ok.length ? `<p class="hint">${T('Bỏ qua')} ${nf(all.length - ok.length)} ${T('đơn không ở trạng thái "Đã chuẩn bị" (chưa chuẩn bị, đã giao cho đơn vị vận chuyển hoặc đã hủy).')}</p>` : ''}` : ''}${resultList((r.errors || []).map((x) => ({ ...x, ok: false })))}`;
      if (r.files[0]) window.open(r.files[0].url, '_blank');
      load();
    },
    slip() { const rows = selRows(); if (rows.length > 300) { toast(T('Mỗi lần in tối đa 300 đơn')); return; } printSlips(rows); },
    pick() { printPicklist(selRows()); },
    tag() {
      const existing = (last?.tags || []).map((x) => x[0]);
      const m = openModal({ title: `🏷 ${T('Gắn thẻ')} · ${nf(SEL.size)} ${T('đơn')}`, body: `<label class="fd-lbl">${T('Tên thẻ (cách nhau bằng dấu phẩy)')}<input id="mTag" data-no-i18n placeholder="${T('VD: Giao gấp, Khách sỉ, Hàng dễ vỡ')}"></label>${existing.length ? `<div class="md-chips">${existing.map((t) => `<button type="button" data-t="${esc(t)}" data-no-i18n>🏷 ${esc(t)}</button>`).join('')}</div>` : ''}`,
        actions: [{ label: T('Gỡ thẻ này'), cls: 'ghost', onClick: (el, c) => save(el, c, 'removeTags') }, { label: T('Gắn thẻ'), onClick: (el, c) => save(el, c, 'addTags') }] });
      m.el.querySelector('.md-chips')?.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; const i = m.el.querySelector('#mTag'); const cur = i.value.split(',').map((x) => x.trim()).filter(Boolean); if (!cur.includes(b.dataset.t)) cur.push(b.dataset.t); i.value = cur.join(', '); });
      setTimeout(() => m.el.querySelector('#mTag').focus(), 50);
      async function save(el, close, key) { const tags = el.querySelector('#mTag').value.split(',').map((x) => x.trim()).filter(Boolean); if (!tags.length) return; await api('/api/orders/meta', { method: 'POST', body: JSON.stringify({ ids: [...SEL.keys()], [key]: tags }) }); close(); toast(key === 'addTags' ? T('Đã gắn thẻ') : T('Đã gỡ thẻ')); load(); }
    },
    assign() {
      const people = (last?.people || []).map((x) => x[0]);
      openModal({ title: `👥 ${T('Phân công xử lý')} · ${nf(SEL.size)} ${T('đơn')}`, body: `<label class="fd-lbl">${T('Người xử lý')}<input id="mAsg" list="mAsgL" data-no-i18n placeholder="${T('VD: Trí, Lan, Ca sáng')}"></label><datalist id="mAsgL">${people.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>`,
        actions: [{ label: T('Bỏ phân công'), cls: 'ghost', onClick: async (el, c) => { await api('/api/orders/meta', { method: 'POST', body: JSON.stringify({ ids: [...SEL.keys()], assignee: '' }) }); c(); load(); } }, { label: T('Lưu'), onClick: async (el, c) => { const v = el.querySelector('#mAsg').value.trim(); if (!v) return; await api('/api/orders/meta', { method: 'POST', body: JSON.stringify({ ids: [...SEL.keys()], assignee: v }) }); c(); toast(T('Đã phân công')); load(); } }] });
    },
    async pack() {
      const all = selRows(); const ok = all.filter((o) => o.status === 'moi');
      if (!ok.length) { toast(T('Chỉ đóng gói được đơn ở trạng thái "Mới"')); return; }
      const qty = ok.reduce((a, o) => a + o.items.reduce((b, i) => b + i.qty, 0), 0);
      openModal({ title: `📦 ${T('Đóng gói')} · ${nf(ok.length)} ${T('đơn')}`, body: `<p>${T('Chuyển')} <b>${nf(ok.length)}</b> ${T('đơn từ')} <b>${T('Mới')}</b> ${T('sang')} <b>${T('Đang đóng gói')}</b> (${nf(qty)} ${T('sản phẩm')}).${all.length > ok.length ? ` ${T('Bỏ qua')} ${nf(all.length - ok.length)} ${T('đơn không ở trạng thái Mới')}.` : ''}</p><p class="hint">${T('Tồn Kho tổng bị trừ ngay khi chuyển trạng thái (combo trừ đúng SKU lẻ bên trong). Hàng không còn tính là "giữ hàng" trong Kiểm kho. Chỉ ghi trong app, không gửi lên Shopee.')}</p>`,
        actions: [{ label: T('Hủy'), cls: 'ghost', onClick: (_, c) => c() }, { label: `📦 ${T('Xác nhận đóng gói')}`, onClick: async (el, close) => { const r = await post('/api/orders/meta', { ids: ok.map((o) => o.id), pack: true }); close(); if (r.error) return toast('⚠️ ' + r.error); toast(`📦 ${T('Đã chuyển')} ${nf(ok.length)} ${T('đơn sang Đang đóng gói')}`); SEL.clear(); load(); } }] });
    },
    async unpack() {
      const ok = selRows().filter((o) => o.status === 'dong_goi');
      if (!ok.length) { toast(T('Chỉ bỏ đóng gói được đơn ở trạng thái "Đang đóng gói"')); return; }
      if (!confirm(`${T('Trả')} ${nf(ok.length)} ${T('đơn về trạng thái Mới? Tồn Kho tổng được cộng lại, hàng tính là giữ hàng.')}`)) return;
      const r = await post('/api/orders/meta', { ids: ok.map((o) => o.id), pack: false }); if (r.error) return toast('⚠️ ' + r.error);
      toast(`↩ ${T('Đã trả')} ${nf(ok.length)} ${T('đơn về Mới')}`); SEL.clear(); load();
    },
    async skip() {
      const allSkip = selRows().every((o) => o.skip);
      await api('/api/orders/meta', { method: 'POST', body: JSON.stringify({ ids: [...SEL.keys()], skip: !allSkip }) });
      toast(allSkip ? T('Đã bỏ đánh dấu bỏ qua') : T('Đã đánh dấu bỏ qua')); SEL.clear(); load();
    },
  };
  $('#oBar').onclick = (e) => { const b = e.target.closest('[data-act]'); if (b && SEL.size) ACT[b.dataset.act](); };
  load();
}

// ================= QUẢNG CÁO =================
// ================= ADS THEO GIỜ =================
// menu Ads: 2 phần — Quảng cáo theo giờ | ⚡ Flash Sale
async function pageAds(el) {
  const sub = { hourly: ['Quảng cáo theo giờ', 'Shopee Ads · chi phí mỗi đơn (CPS) theo từng giờ, giờ rẻ / giờ đắt'], fs: ['Flash Sale', 'Shopee Flash Sale của shop · lịch khung giờ, tạo hàng loạt, phân tích khung giờ'] };
  el.innerHTML = `<div class="tr-top ads-top"><button type="button" data-v="hourly">⏰ Quảng cáo theo giờ</button><button type="button" data-v="fs">⚡ Flash Sale</button></div><div id="adsBody"></div>`;
  const go = (v) => {
    try { localStorage.setItem('pwh_ads_tab', v); } catch (e) { /* bỏ qua */ }
    el.querySelectorAll('.ads-top button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
    $('#title').textContent = T(sub[v][0]); $('#subtitle').textContent = T(sub[v][1]);
    Object.values(S.charts).forEach((c) => c.destroy()); S.charts = {};
    const body = el.querySelector('#adsBody'); body.innerHTML = '';
    (v === 'fs' ? pageFlash : pageAdsHourly)(body);
  };
  el.querySelector('.ads-top').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) go(b.dataset.v); };
  go(location.hash.includes('flash') || localStorage.getItem('pwh_ads_tab') === 'fs' ? 'fs' : 'hourly');
}
async function pageAdsHourly(el) {
  let st = {}; try { st = JSON.parse(localStorage.getItem('pwh_ads_f') || '{}'); } catch (e) { /* bỏ qua */ }
  const A = { shop: 'all', days: '14', today: '0', spike: 'auto', ...st };
  if (A.shop !== 'all' && !S.me.shops.some((s) => s.id === A.shop)) A.shop = 'all';
  const save = () => { try { localStorage.setItem('pwh_ads_f', JSON.stringify(A)); } catch (e) { /* bỏ qua */ } };
  el.innerHTML = `<section class="card ah-top">
      <div class="ah-head"><div class="grow"><h2>⏰ Quảng cáo theo giờ</h2><p class="hint" id="ahSub" style="margin:2px 0 0"></p></div>
        <div class="row" style="gap:8px">
          <select id="ahShop"><option value="all">Tất cả shop</option>${S.me.shops.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>
          <button class="btn ghost sm fd-open" id="ahDate" type="button">📅</button>
          <select id="ahSpike"></select>
          <button class="btn y sm" id="ahAsk">🦜 Hỏi Tối ưu quảng cáo</button>
        </div></div>
      <div class="ah-sum" id="ahSum"></div></section>
    <div class="ah-grid">
      <section class="card"><h2>Bảng tổng hợp theo giờ <span class="muted" style="font-weight:500;font-size:13px">(cộng dồn)</span></h2><div class="tbl-wrap" id="ahHours"><div class="loading">Đang tải…</div></div><p class="hint" id="ahNote" style="margin:10px 0 0"></p></section>
      <div>
        <section class="card"><h2>Phân bố đơn theo ngày và giờ</h2><div class="tbl-wrap" id="ahHeat"></div><p class="hint" style="margin:8px 0 0">Số đơn đã xác nhận theo ngày × giờ đặt (giờ VN). ★ = ngày đột biến được tính riêng.</p></section>
        <section class="card"><h2>Tổng theo ngày</h2><div class="tbl-wrap" id="ahDaily"></div></section>
      </div>
    </div>`;
  $('#ahShop').value = A.shop;
  let last = null;
  $('#ahDate').onclick = () => { if (!last) return; dayPicker({ title: T('Chọn ngày xem quảng cáo'), today: last.today, min: last.minDate, softMin: last.hourlyFrom, selected: last.dates, incToday: A.today === '1', onApply: (ds, pr, inc) => { if (pr && /^\d+$/.test(pr)) { A.dates = ''; A.days = pr; A.today = inc ? '1' : '0'; } else A.dates = ds.join(','); save(); load(); } }); };
  $('#ahShop').onchange = (e) => { A.shop = e.target.value; save(); load(); };
  $('#ahSpike').onchange = (e) => { A.spike = e.target.value; save(); load(); };
  $('#ahAsk').onclick = () => openDrawer('ads', `Phân tích quảng cáo theo giờ ${last ? `${last.days} ngày (${fmtD(last.from)} – ${fmtD(last.to)})` : 'gần đây'}: khung giờ nào CPS rẻ nên dồn ngân sách, khung giờ nào đắt nên giảm, có cần nạp ví ads không?`);
  const dm = (x) => x.slice(8, 10) + '/' + x.slice(5, 7);
  const RATE = { re: ['Rẻ', 'g'], tb: ['TB', ''], dat: ['Đắt', 'r'], none: ['–', ''] };
  async function load() {
    const d = await api('/api/ads/hourly?' + new URLSearchParams(A)); last = d;
    // gọn: liên tục thì ghi khoảng, rời rạc thì ghi số ngày
    const contiguous = d.dates.every((x, i) => !i || addD(d.dates[i - 1], 1) === x);
    $('#ahDate').innerHTML = `📅 ${contiguous ? `${dm(d.from)} – ${dm(d.to)} <small class="muted">(${d.days} ${T('ngày')})</small>` : `${d.days} ${T('ngày đã tick')} <small class="muted">${dm(d.from)} – ${dm(d.to)}</small>`}`;
    const sp = d.spikes;
    $('#ahSpike').innerHTML = `<option value="auto">${T('Tự nhận ngày đột biến')}</option><option value="none">${T('Không tách ngày đột biến')}</option>${d.daily.map((r) => `<option value="${r.date}">★ ${dm(r.date)}</option>`).join('')}`;
    $('#ahSpike').value = d.daily.some((r) => r.date === A.spike) || A.spike === 'none' ? A.spike : 'auto';
    $('#ahSub').textContent = `${fmtD(d.from)} → ${fmtD(d.to)}${d.dates.length !== (Date.parse(d.to) - Date.parse(d.from)) / 864e5 + 1 ? ` · ${d.days} ${T('ngày đã tick')}` : ''} · ${d.shopName}`;
    const s = d.summary;
    const bal = s.balance == null ? `<span class="ah-bal n">💳 ${T('Số dư ví ads')}: ${T('chưa có quyền xem')}</span>` : `<span class="ah-bal ${s.lowBalance ? 'low' : ''}">${s.lowBalance ? '🔥' : '💳'} ${T('Số dư ví ads')}: <b>${vnd(s.balance)}</b>${s.lowBalance ? ` · ${T('sắp hết, nạp thêm')}` : ''}</span>`;
    $('#ahSum').innerHTML = `${bal}<span>${T('Tổng')}: <b>${nf(s.orders)}</b> ${T('đơn')}</span><span>${T('Chi phí ads')}: <b>${vnd(s.spend)}</b></span><span>${T('CPS trung bình')}: <b>${vnd(s.cps)}</b></span><span>${T('Đơn từ ads')}: <b>${nf(s.adsOrders)}</b></span><span>${T('Doanh thu ads')}: <b>${vnd(s.adsGmv)}</b>${s.spend ? ` <small class="muted">(ROAS ${(s.adsGmv / s.spend).toFixed(1).replace('.', DEC)})</small>` : ''}</span>`;
    const exLbl = sp.length ? `${T('CPS bỏ')} ${sp.map(dm).join(', ')}` : '';
    $('#ahHours').innerHTML = `<table class="t ah-t"><thead><tr><th>${T('Giờ')}</th><th class="r">${T('Đơn')}</th><th class="r">${T('% đơn')}</th><th class="r">${T('Chi phí (đ)')}</th><th class="r">${T('% chi phí')}</th><th class="r">CPS (đ)</th>${sp.length ? `<th class="r">${exLbl}</th>` : ''}<th>${T('Đánh giá')}</th></tr></thead><tbody>
      ${d.hours.map((r) => `<tr class="rt-${r.rating}"><td><b>${String(r.hour).padStart(2, '0')}h</b></td><td class="r num">${nf(r.orders)}</td><td class="r num">${pct(r.pctOrders)}</td><td class="r num">${nf(r.spend)}</td><td class="r num">${pct(r.pctSpend)}</td><td class="r num">${r.cps == null ? '–' : nf(r.cps)}</td>${sp.length ? `<td class="r num">${r.cpsEx == null ? '–' : nf(r.cpsEx)}</td>` : ''}<td><span class="rt ${RATE[r.rating][1]}">${T(RATE[r.rating][0])}${r.few && r.rating !== 'none' ? ` <small>(${T('ít đơn')})</small>` : ''}</span></td></tr>`).join('')}
      </tbody></table>`;
    $('#ahNote').innerHTML = `${T('Rẻ')}: CPS ≤ 90% ${T('mức trung bình')} (${vnd(d.thresholds.re)}). ${T('Đắt')}: CPS ≥ 120% (${vnd(d.thresholds.dat)}). "${T('Ít đơn')}": ${T('dưới')} ${d.fewLimit} ${T('đơn trong khung giờ đó nên kết luận chưa chắc chắn')}. ${T('Đơn = đơn đã xác nhận của shop (mọi nguồn, không chỉ từ ads) theo giờ đặt; chi phí = ads Shopee CPC; CPS = chi phí / đơn. Đánh giá so với CPS trung bình cả kỳ')}${sp.length ? ` (${T('đã bỏ ngày đột biến')})` : ''}.${d.missingHourly.length ? ` <br>⚠️ ${d.missingHourly.length} ${T('ngày chỉ có chi phí theo ngày (Shopee không trả theo giờ) nên không tính vào bảng giờ')}: ${d.missingHourly.map(dm).join(', ')}.` : ''}`;
    const max = Math.max(1, ...d.heat.flatMap((r) => r.counts));
    $('#ahHeat').innerHTML = `<table class="ah-heat"><thead><tr><th></th>${[...Array(24).keys()].map((h) => `<th>${h}h</th>`).join('')}</tr></thead><tbody>
      ${d.heat.map((r) => `<tr><th class="${r.spike ? 'sp' : ''}">${dm(r.date)}${r.spike ? ' ★' : ''}</th>${r.counts.map((v) => `<td style="${v ? `background:rgba(110,97,239,${(0.12 + 0.88 * Math.sqrt(v / max)).toFixed(2)});color:${v / max > 0.45 ? '#fff' : 'var(--ink)'}` : ''}">${v || ''}</td>`).join('')}</tr>`).join('')}
      </tbody></table>`;
    const tot = d.daily.reduce((a, r) => ({ o: a.o + r.orders, c: a.c + r.spend }), { o: 0, c: 0 });
    $('#ahDaily').innerHTML = `<table class="t"><thead><tr><th>${T('Ngày')}</th><th class="r">${T('Đơn')}</th><th class="r">${T('Chi phí (đ)')}</th><th class="r">CPS (đ)</th><th>${T('Giờ nhiều đơn nhất')}</th></tr></thead><tbody>
      ${[...d.daily].reverse().map((r) => `<tr${r.spike ? ' class="sp"' : ''}><td><b>${dm(r.date)}</b>${r.spike ? ' ★' : ''}</td><td class="r num">${nf(r.orders)}</td><td class="r num">${nf(r.spend)}</td><td class="r num">${r.cps == null ? '–' : nf(r.cps)}</td><td class="muted">${r.top.map(([h, n]) => `${h}h (${n})`).join(', ') || '–'}</td></tr>`).join('')}
      </tbody><tfoot><tr><td>${T('Tổng')}</td><td class="r num">${nf(tot.o)}</td><td class="r num">${nf(tot.c)}</td><td class="r num">${tot.o ? nf(tot.c / tot.o) : '–'}</td><td></td></tr></tfoot></table>`;
  }
  load();
}

async function pageMarket(el) {
  el.innerHTML = sampleNote() + `<div class="stats" id="kStats"></div><section class="card"><div class="card-head"><div class="grow"><h2>🔎 So giá với đối thủ hôm nay</h2><p class="hint" style="margin:0">Chênh lệch tính với giá rẻ nhất trong 3 đối thủ</p></div><button class="btn y sm" id="kAsk">🦉 Nhờ Nghiên cứu thị trường đề xuất giá</button></div><div class="tbl-wrap" id="kTbl"><div class="loading">Đang tải…</div></div></section>`;
  $('#kAsk').onclick = () => openDrawer('thi-truong', 'Đề xuất điều chỉnh giá cho các mã đang đắt hơn đối thủ, nhưng vẫn giữ lãi tối thiểu 18%.');
  const d = await api('/api/market');
  const hi = d.filter((x) => x.gap > 0.03).length, lo = d.filter((x) => x.gap < -0.03).length, promos = d.reduce((a, x) => a + x.competitors.filter((c) => c.promo).length, 0);
  $('#kStats').innerHTML = [['📊', 'Mã đang theo dõi', d.length, 'var(--purple-l)'], ['🔺', 'Đắt hơn đối thủ >3%', hi, 'var(--red-l)'], ['🔻', 'Rẻ hơn đối thủ >3%', lo, 'var(--green-l)'], ['🏷️', 'Khuyến mãi đối thủ', promos, 'var(--yellow-l)']]
    .map(([i, t, v, bg]) => `<div class="stat"><div class="ic" style="background:${bg}">${i}</div><div><div class="t">${t}</div><div class="v num">${v}</div></div></div>`).join('');
  const names = d[0].competitors.map((c) => c.name);
  $('#kTbl').innerHTML = `<table class="t"><thead><tr><th>Sản phẩm</th><th class="r">${T('Giá')} ${esc(BRAND.short)}</th>${names.map((n) => `<th class="r">${n}</th>`).join('')}<th class="r">Chênh lệch</th></tr></thead><tbody>
    ${d.map((x) => `<tr><td class="pn">${esc(x.name)}<div class="sku">${x.sku}</div></td><td class="r num"><b>${vnd(x.our)}</b></td>${x.competitors.map((c) => `<td class="r num" ${c.price === x.cheapest ? 'style="background:#f3fbf6"' : ''}>${vnd(c.price)}${c.promo ? `<div><span class="tag y">${esc(c.promo)}</span></div>` : ''}</td>`).join('')}<td class="r"><span class="tag ${x.gap > 0.03 ? 'r' : x.gap < -0.03 ? 'g' : 'n'}">${x.gap > 0 ? '+' : ''}${pct(x.gap)}</span></td></tr>`).join('')}
    </tbody></table>`;
}

// ================= KHO =================
// ================= KHO =================
const STK_DEF = () => ({ kind: '', costSrc: '', status: [], stockOp: 'lte', stock: '', coverOp: 'lte', cover: '', avgOp: 'gte', avg: '', sold: '', priceMin: '', priceMax: '', q: '', sort: 'cover', page: 1 });
const STK_STATUS = [['het', 'Nhập gấp (< 3 ngày)'], ['sap_het', 'Sắp hết (3–7 ngày)'], ['ok', 'Ổn'], ['unknown', 'Chưa có tồn']];
const stkCount = (F) => (F.kind ? 1 : 0) + (F.costSrc ? 1 : 0) + (F.status.length ? 1 : 0) + (F.stock !== '' ? 1 : 0) + (F.cover !== '' ? 1 : 0) + (F.avg !== '' ? 1 : 0) + (F.sold ? 1 : 0) + (F.priceMin !== '' || F.priceMax !== '' ? 1 : 0);
// Kho: 2 mục — Tồn kho | Kiểm kho
async function pageStock(el) {
  let v = 'ton'; try { v = localStorage.getItem('pwh_kho_view') || 'ton'; } catch (e) { /* bỏ qua */ }
  el.innerHTML = `<div class="seg kho-views" id="khoViews" role="tablist"><button type="button" data-v="ton">📦 ${T('Tồn kho')}</button><button type="button" data-v="kk">🧮 ${T('Kiểm kho')}</button></div><div id="khoView"></div>`;
  const go = (k) => { v = k; try { localStorage.setItem('pwh_kho_view', k); } catch (e) { /* bỏ qua */ } [...$('#khoViews').children].forEach((b) => b.classList.toggle('on', b.dataset.v === k)); const box = $('#khoView'); box.innerHTML = ''; (k === 'kk' ? pageStockCheck(box) : pageStockInv(box)).catch((e) => { box.innerHTML = `<div class="empty">⚠️ ${esc(e.message)}</div>`; }); };
  $('#khoViews').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b && b.dataset.v !== v) go(b.dataset.v); };
  go(v);
}
async function pageStockInv(el) {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('pwh_stk_f') || '{}'); } catch (e) { /* bỏ qua */ }
  const F = { ...STK_DEF(), ...saved, page: 1, q: '' };
  const save = () => { try { const { page, q, ...rest } = F; localStorage.setItem('pwh_stk_f', JSON.stringify(rest)); } catch (e) { /* bỏ qua */ } };
  el.innerHTML = `<div class="stats" id="sStats"></div><section class="card" id="khoCard"></section><section class="card"><div class="card-head"><div class="grow"><h2>🏷️ Tồn kho & số ngày bán còn lại</h2><p class="hint" style="margin:0">Tốc độ bán tính theo 14 ngày gần nhất. "Giữ cho đơn" là hàng của đơn chờ lấy/chờ xác nhận.</p></div><button class="btn ghost sm" id="sCostImp" type="button">⬆ Nhập giá vốn (Excel)</button><input type="file" id="sCostFile" accept=".xlsx,.xls" hidden> <button class="btn ghost sm" id="sCostHist" type="button">🕘 ${T('Lịch sử giá vốn')}</button> <button class="btn y sm" id="sAsk">🐹 Nhờ Kho lập đơn nhập</button></div>
    <div class="row" style="margin-bottom:10px;gap:8px"><input type="search" id="sQ" placeholder="Tìm SKU, tên sản phẩm…" style="min-width:280px" /><button class="btn ghost sm fd-open" id="sFilter" type="button"></button>
      <div class="seg" id="sKind" role="group" aria-label="Loại SKU"><button type="button" data-k="">Tất cả</button><button type="button" data-k="le">SKU lẻ</button><button type="button" data-k="combo">SKU combo</button></div>
      <select id="sSort" title="Sắp xếp"><option value="cover">Còn ít ngày bán nhất</option><option value="sold">Bán chạy nhất</option><option value="stock_desc">Tồn nhiều nhất</option><option value="stock_asc">Tồn ít nhất</option><option value="value">Giá trị tồn cao nhất</option><option value="margin">Lãi gộp thấp nhất</option><option value="name">Tên A → Z</option></select></div>
    <p class="hint" id="sCostInfo" style="margin:0 0 8px"></p>
    <div class="fd-chips" id="sChips"></div>
    <div class="tbl-wrap" id="sTbl"><div class="loading">Đang tải…</div></div><div class="pager" id="sPager"></div></section>`;
  khoTong($('#khoCard')).catch((e) => { $('#khoCard').innerHTML = `<div class="empty">⚠️ ${esc(e.message)}</div>`; });
  $('#sAsk').onclick = () => openDrawer('kho', 'Lập đề xuất nhập hàng cho các mã sắp hết, đủ bán 21 ngày, và liệt kê mã lệch tồn với Shopee.');
  const [d, ci] = await Promise.all([api('/api/inventory'), api('/api/costinfo').catch(() => ({}))]);
  const nFile = d.filter((x) => x.costSrc === 'file').length;
  $('#sCostInfo').innerHTML = `💰 ${T('Giá vốn')}: ${nFile ? `<b>${nf(nFile)}</b> ${T('mã theo file')}${ci.file ? ` <span class="muted" data-no-i18n>${esc(ci.file)}</span>` : ''}${ci.at ? ` (${new Date(ci.at).toLocaleDateString(LOC)})` : ''} · ` : ''}<b>${nf(d.length - nFile)}</b> ${T('mã đang ước tính')} ${pct(ci.ratio ?? 0.65)} ${T('giá bán')}. ${T('Lợi nhuận tính theo giá vốn này.')}`;
  $('#sCostImp').onclick = () => $('#sCostFile').click();
  $('#sCostHist').onclick = () => costHistModal();
  $('#sTbl').addEventListener('click', (e) => { const c = e.target.closest('[data-costsku]'); if (c) costHistModal(c.dataset.costsku); });
  $('#sCostFile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importCosts(f, d).catch((err) => toast('⚠️ ' + err.message)); };
  const het = d.filter((x) => x.status === 'het').length, sap = d.filter((x) => x.status === 'sap_het').length, lech = d.filter((x) => x.shopeeStock !== x.stock).length;
  const value = d.reduce((a, x) => a + (x.stock || 0) * x.cost, 0);
  $('#sStats').innerHTML = [['🔴', 'Gần hết (< 3 ngày)', het, 'var(--red-l)'], ['🟡', 'Sắp hết (3–7 ngày)', sap, 'var(--yellow-l)'], ['⚖️', 'Lệch tồn với Shopee', lech, 'var(--pink-l)'], ['💼', 'Giá trị tồn (giá vốn)', short(value), 'var(--purple-l)']]
    .map(([i, t, v, bg]) => `<div class="stat"><div class="ic" style="background:${bg}">${i}</div><div><div class="t">${t}</div><div class="v num">${v}</div></div></div>`).join('');
  $('#sKind').onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; F.kind = b.dataset.k; F.page = 1; save(); draw(); };
  $('#sSort').value = F.sort;
  $('#sSort').onchange = (e) => { F.sort = e.target.value; F.page = 1; save(); draw(); };
  let t; $('#sQ').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value; F.page = 1; draw(); }, 200); };
  $('#sPager').onclick = (e) => { const b = e.target.closest('[data-pg]'); if (b) { F.page = +b.dataset.pg; draw(); } };
  $('#sChips').onclick = (e) => { const b = e.target.closest('[data-rm]'); if (!b) return; const k = b.dataset.rm, D0 = STK_DEF(); if (k === 'price') { F.priceMin = ''; F.priceMax = ''; } else F[k] = D0[k]; F.page = 1; save(); draw(); };
  const CMP = { eq: (a, n) => a === n, gt: (a, n) => a > n, lt: (a, n) => a < n, gte: (a, n) => a >= n, lte: (a, n) => a <= n };
  const num = (v) => (v === '' || v == null ? null : Number(v));
  function filtered() {
    let L = d;
    if (F.kind) L = L.filter((x) => x.kind === F.kind);
    if (F.costSrc) L = L.filter((x) => (x.costSrc || 'est') === F.costSrc);
    if (F.status.length) L = L.filter((x) => F.status.includes(x.status));
    if (num(F.stock) != null) L = L.filter((x) => x.stock != null && CMP[F.stockOp](x.stock, +F.stock));
    if (num(F.cover) != null) L = L.filter((x) => x.daysCover != null && CMP[F.coverOp](x.daysCover, +F.cover));
    if (num(F.avg) != null) L = L.filter((x) => CMP[F.avgOp](x.avgDaily, +F.avg));
    if (F.sold === 'yes') L = L.filter((x) => x.sold14 > 0); else if (F.sold === 'no') L = L.filter((x) => !x.sold14);
    if (num(F.priceMin) != null) L = L.filter((x) => x.price >= +F.priceMin);
    if (num(F.priceMax) != null) L = L.filter((x) => x.price <= +F.priceMax);
    if (F.q) { const s = F.q.toLowerCase(); L = L.filter((x) => x.sku.toLowerCase().includes(s) || String(x.name).toLowerCase().includes(s) || (x.parts || []).some((q) => q.sku.toLowerCase().includes(s))); }
    const SORT = { margin: (a, b) => (a.price ? (a.price - a.cost) / a.price : 9) - (b.price ? (b.price - b.cost) / b.price : 9), cover: (a, b) => (a.daysCover ?? 1e9) - (b.daysCover ?? 1e9), sold: (a, b) => b.sold14 - a.sold14, stock_desc: (a, b) => (b.stock ?? -1) - (a.stock ?? -1), stock_asc: (a, b) => (a.stock ?? 1e12) - (b.stock ?? 1e12), value: (a, b) => (b.stock || 0) * b.cost - (a.stock || 0) * a.cost, name: (a, b) => String(a.name).localeCompare(String(b.name), 'vi') };
    return [...L].sort(SORT[F.sort] || SORT.cover);
  }
  const SYM = { eq: '=', gt: '>', lt: '<', gte: '≥', lte: '≤' };
  function chips() {
    const out = [];
    if (F.kind) out.push(['kind', F.kind === 'combo' ? T('SKU combo') : T('SKU lẻ')]);
    if (F.costSrc) out.push(['costSrc', F.costSrc === 'file' ? T('Có giá vốn') : T('Giá vốn ước tính')]);
    if (F.status.length) out.push(['status', F.status.map((s) => T(STK_STATUS.find((x) => x[0] === s)[1])).join(', ')]);
    if (F.stock !== '') out.push(['stock', `${T('Tồn kho')} ${SYM[F.stockOp]} ${F.stock}`]);
    if (F.cover !== '') out.push(['cover', `${T('Còn bán')} ${SYM[F.coverOp]} ${F.cover} ${T('ngày')}`]);
    if (F.avg !== '') out.push(['avg', `${T('Bán/ngày')} ${SYM[F.avgOp]} ${F.avg}`]);
    if (F.sold) out.push(['sold', F.sold === 'yes' ? T('Có bán trong 14 ngày') : T('Không bán 14 ngày (tồn đọng)')]);
    if (F.priceMin !== '' || F.priceMax !== '') out.push(['price', `${T('Giá')} ${F.priceMin !== '' ? vnd(F.priceMin) : '0'} – ${F.priceMax !== '' ? vnd(F.priceMax) : '∞'}`]);
    return out.map(([k, l]) => `<span class="fd-chip">${esc(l)}<button data-rm="${k}" title="Bỏ lọc" aria-label="Bỏ lọc">✕</button></span>`).join('');
  }
  $('#sFilter').onclick = () => filterDrawer({
    render: () => fdSec('Giá vốn', `<div class="fd-checks">${[['', 'Tất cả', d.length], ['file', 'Đã có giá vốn (theo file)', d.filter((x) => x.costSrc === 'file').length], ['est', 'Đang ước tính (chưa có trong file)', d.filter((x) => x.costSrc !== 'file').length]].map(([k, l, n]) => `<label><input type="radio" name="fCost" value="${k}" ${F.costSrc === k ? 'checked' : ''}> <span>${l}</span> <small>${nf(n)}</small></label>`).join('')}</div>`, !!F.costSrc, F.costSrc ? 1 : 0)
      + fdSec('Loại SKU', `<div class="fd-checks">${[['', 'Tất cả', d.length], ['le', 'SKU lẻ (bán từng cái)', d.filter((x) => x.kind === 'le').length], ['combo', 'SKU combo (x2, x3, 12 gói, Gà + Cá…)', d.filter((x) => x.kind === 'combo').length]].map(([k, l, n]) => `<label><input type="radio" name="fKind" value="${k}" ${F.kind === k ? 'checked' : ''}> <span>${l}</span> <small>${nf(n)}</small></label>`).join('')}</div><p class="hint" style="margin:8px 0 0">Tự nhận theo tên phân loại trên Shopee.</p>`, true, F.kind ? 1 : 0)
      + fdSec('Trạng thái tồn', `<div class="fd-checks">${STK_STATUS.map(([k, l]) => `<label><input type="checkbox" name="fSt" value="${k}" ${F.status.includes(k) ? 'checked' : ''}> <span>${l}</span> <small>${nf(d.filter((x) => x.status === k).length)}</small></label>`).join('')}</div>`, true, F.status.length ? 1 : 0)
      + fdSec('Số lượng tồn kho', `<div class="fd-grid">${opSel('fSOp', F.stockOp)}<input type="number" min="0" id="fS" placeholder="Tất cả" value="${esc(F.stock)}"></div>`, true, F.stock !== '' ? 1 : 0)
      + fdSec('Số ngày bán còn lại', `<div class="fd-grid">${opSel('fCOp', F.coverOp)}<input type="number" min="0" step="0.5" id="fC" placeholder="Tất cả" value="${esc(F.cover)}"></div>`, true, F.cover !== '' ? 1 : 0)
      + fdSec('Tốc độ bán (sản phẩm / ngày)', `<div class="fd-grid">${opSel('fAOp', F.avgOp)}<input type="number" min="0" step="0.1" id="fA" placeholder="Tất cả" value="${esc(F.avg)}"></div>
        <div class="fd-checks" style="margin-top:8px">${[['', 'Tất cả'], ['yes', 'Có bán trong 14 ngày'], ['no', 'Không bán 14 ngày (tồn đọng)']].map(([k, l]) => `<label><input type="radio" name="fSold" value="${k}" ${F.sold === k ? 'checked' : ''}> <span>${l}</span></label>`).join('')}</div>`, !!(F.avg !== '' || F.sold), (F.avg !== '' ? 1 : 0) + (F.sold ? 1 : 0))
      + fdSec('Giá bán', `<div class="fd-grid"><input type="number" min="0" id="fPMin" placeholder="Từ (đ)" value="${esc(F.priceMin)}"><input type="number" min="0" id="fPMax" placeholder="Đến (đ)" value="${esc(F.priceMax)}"></div>`, F.priceMin !== '' || F.priceMax !== '', F.priceMin !== '' || F.priceMax !== '' ? 1 : 0),
    read: (r) => ({ costSrc: r.querySelector('[name=fCost]:checked')?.value || '', kind: r.querySelector('[name=fKind]:checked')?.value || '', status: [...r.querySelectorAll('[name=fSt]:checked')].map((i) => i.value), stockOp: r.querySelector('#fSOp').value, stock: r.querySelector('#fS').value, coverOp: r.querySelector('#fCOp').value, cover: r.querySelector('#fC').value, avgOp: r.querySelector('#fAOp').value, avg: r.querySelector('#fA').value, sold: r.querySelector('[name=fSold]:checked')?.value || '', priceMin: r.querySelector('#fPMin').value, priceMax: r.querySelector('#fPMax').value }),
    count: (v) => stkCount({ ...F, ...v }),
    onApply: (v) => { Object.assign(F, v, { page: 1 }); save(); draw(); },
    onReset: () => { Object.assign(F, STK_DEF(), { q: F.q, sort: F.sort }); save(); draw(); },
  });
  const SIZE = 100;
  function draw() {
    const L = filtered(); const n = stkCount(F);
    $('#sFilter').innerHTML = `☰ ${T('Bộ lọc')}${n ? ` <b class="fd-n">${n}</b>` : ''}`;
    $('#sChips').innerHTML = chips();
    $('#sKind').querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('on', b.dataset.k === F.kind));
    const pages = Math.max(1, Math.ceil(L.length / SIZE)); if (F.page > pages) F.page = pages;
    const rows = L.slice((F.page - 1) * SIZE, F.page * SIZE);
    $('#sTbl').innerHTML = rows.length ? `<table class="t"><thead><tr><th>Sản phẩm</th><th class="r">Giá vốn</th><th class="r">Tồn kho</th><th class="r">Tồn Shopee</th><th class="r">Giữ cho đơn</th><th class="r">Đang về</th><th class="r">Bán 14 ngày</th><th class="r">Bán/ngày</th><th>Còn bán được</th><th>Trạng thái</th></tr></thead><tbody>
    ${rows.map((x) => { const c = Math.min(x.daysCover ?? 0, 30); const col = x.status === 'het' ? 'var(--red)' : x.status === 'sap_het' ? 'var(--yellow-d)' : 'var(--green)'; return `<tr><td class="pn"><span data-no-i18n>${esc(x.name)}</span><div class="sku">${x.kind === 'combo' ? `<span class="kbadge">${T('Combo')}${x.parts ? ` · ${x.parts.length} ${T('thành phần')}` : x.pack > 1 ? ` ×${x.pack}` : ''}</span> ` : ''}<span class="kcode">${esc(x.sku)}</span> · ${vnd(x.price)}</div>${x.parts ? `<div class="kparts">${x.parts.map((q) => `<div><span class="kp-arrow">↳</span> <b class="kcode">${esc(q.sku)}</b> ×${nf(q.qty)}${q.name ? ` <span class="muted" data-no-i18n>${esc(q.name.length > 46 ? q.name.slice(0, 45) + '…' : q.name)}</span>` : ''} · ${T('tồn')} ${q.stock == null ? '–' : `<b class="${q.stock < q.qty ? 'down' : ''}">${nf(q.stock)}</b>`}</div>`).join('')}${x.canSell != null ? `<div class="kp-can">${T('Đủ SKU lẻ để làm')} <b>${nf(x.canSell)}</b> ${T('combo')}</div>` : ''}</div>` : ''}</td><td class="r num cost-cell" data-costsku="${esc(x.sku)}" title="${T('Bấm để xem lịch sử giá vốn')}">${vnd(x.cost)}<div class="sku">${x.costSrc === 'file' ? (x.price ? `<span class="${x.price - x.cost < 0 ? 'down' : ''}">${T('lãi gộp')} ${pct((x.price - x.cost) / x.price)}</span>` : '') : `<span class="src y">${T('ước tính')}</span>`}</div></td><td class="r num"><b>${x.stock == null ? '–' : nf(x.stock)}</b></td><td class="r num">${x.shopeeStock == null ? '–' : x.shopeeStock !== x.stock ? `<span class="tag k">${nf(x.shopeeStock)}</span>` : nf(x.shopeeStock)}</td><td class="r num">${nf(x.pending)}</td><td class="r num">${x.incoming ? nf(x.incoming) : '–'}</td><td class="r num">${nf(x.sold14)}</td><td class="r num">${String(x.avgDaily).replace('.', DEC)}</td><td><div class="row" style="gap:8px;flex-wrap:nowrap"><div class="bar" style="flex:1"><i style="width:${(c / 30) * 100}%;background:${col}"></i></div><span class="num" style="min-width:58px">${x.daysCover == null ? '–' : x.daysCover >= 999 ? '∞' : String(x.daysCover).replace('.', DEC) + ' ' + T('ngày')}</span></div></td><td>${x.status === 'het' ? '<span class="tag r">Nhập gấp</span>' : x.status === 'sap_het' ? '<span class="tag y">Sắp hết</span>' : x.status === 'unknown' ? '<span class="tag n">Chưa có tồn</span>' : '<span class="tag g">Ổn</span>'}</td></tr>`; }).join('')}
    </tbody></table>` : `<div class="empty">${T('Không có mã nào khớp bộ lọc')} 🐾</div>`;
    $('#sPager').innerHTML = `${nf(L.length)} / ${nf(d.length)} ${T('mã')} · ${T('trang')} ${F.page}/${pages} ${F.page > 1 ? `<button class="btn ghost sm" data-pg="${F.page - 1}">←</button>` : ''}${F.page < pages ? `<button class="btn ghost sm" data-pg="${F.page + 1}">→</button>` : ''}`;
  }
  draw();
}

// ---------- Nhập giá vốn từ file Excel (cột SKU Shopee + Net price / giá vốn) ----------
// 🕘 Lịch sử giá vốn: 1 SKU (bấm ô giá vốn) hoặc các lần đổi giá gần đây
async function costHistModal(sku) {
  const m = openModal({ title: sku ? `🕘 ${T('Lịch sử giá vốn')} · ${sku}` : `🕘 ${T('Lịch sử giá vốn')}`, wide: true, body: `<div class="loading">${T('Đang tải…')}</div>` });
  const dd = (x) => (x === '2000-01-01' ? T('từ đầu') : x.split('-').reverse().join('/'));
  const draw = async () => {
    const d = await api('/api/costs/hist' + (sku ? '?sku=' + encodeURIComponent(sku) : ''));
    const B = m.el.querySelector('.md-body');
    if (sku) {
      const h = d.hist || [];
      B.innerHTML = `<p data-no-i18n><b>${esc(d.name || '')}</b></p>${h.length ? `<table class="t"><thead><tr><th>${T('Áp dụng cho đơn')}</th><th class="r">${T('Giá vốn')}</th><th>${T('Nhập lúc')}</th><th>${T('File')}</th><th></th></tr></thead><tbody>${h.map((x, i) => `<tr><td>${i === 0 ? T('Từ đầu') : `${T('Từ')} ${dd(x.from)}`}${h[i + 1] ? ` → ${dd(h[i + 1].from)}` : ` → ${T('nay')}`}</td><td class="r num"><b>${vnd(x.cost)}</b>${i ? ` <small class="${x.cost > h[i - 1].cost ? 'down' : 'up'}">${x.cost > h[i - 1].cost ? '▲' : '▼'} ${vnd(Math.abs(x.cost - h[i - 1].cost))}</small>` : ''}</td><td>${x.at ? new Date(x.at).toLocaleString(LOC, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '–'}</td><td class="muted" data-no-i18n>${esc(x.file || '')}</td><td>${h.length > 1 ? `<button class="btn ghost sm" data-del="${esc(x.from)}" title="${T('Bỏ mốc này: đơn trong khoảng thời gian đó dùng giá của mốc liền trước')}">🗑</button>` : ''}</td></tr>`).join('')}</tbody></table>` : `<div class="empty">${d.current != null ? `${T('Chưa có lịch sử. Giá vốn hiện tại')}: ${vnd(d.current)} ${T('áp dụng cho mọi đơn.')}` : T('Chưa có giá vốn')}</div>`}
        <p class="hint">${T('Lợi nhuận dùng giá vốn đúng theo ngày đặt của từng đơn. Nhập file giá vốn mới và chọn "Đơn đặt từ ngày…" để thêm mốc.')}</p>`;
    } else {
      B.innerHTML = `${d.last ? `<p class="hint">${T('Lần nhập gần nhất')}: ${new Date(d.last.at).toLocaleString(LOC)} · ${d.last.mode === 'all' ? T('áp dụng cả năm') : `${T('đơn từ')} ${dd(d.last.from)}`} · ${nf(d.last.changed || 0)} ${T('mã đổi giá')}</p>` : ''}
        ${d.rows.length ? `<input type="search" id="chQ" placeholder="${T('Tìm mã, tên…')}" style="min-width:260px;margin-bottom:8px"><div class="tbl-wrap" style="max-height:60vh;overflow:auto"><table class="t"><thead><tr><th>${T('Sản phẩm')}</th><th>${T('Áp dụng từ')}</th><th class="r">${T('Giá cũ')}</th><th class="r">${T('Giá mới')}</th><th>${T('Nhập lúc')}</th></tr></thead><tbody id="chBody"></tbody></table></div><p class="hint">${nf(d.total)} ${T('lần đổi giá')} · ${T('bấm 1 dòng để xem lịch sử của mã đó')}</p>` : `<div class="empty">${T('Chưa có lần đổi giá vốn nào theo ngày. Khi nhập file giá vốn mới, chọn "Đơn đặt từ ngày…" để lưu lịch sử.')}</div>`}`;
      const body = (q) => { const L = d.rows.filter((r) => !q || (r.sku + ' ' + r.name).toLowerCase().includes(q)); B.querySelector('#chBody').innerHTML = L.slice(0, 500).map((r) => `<tr data-sku="${esc(r.sku)}" style="cursor:pointer"><td class="pn"><span data-no-i18n>${esc(r.name)}</span><div class="sku">${esc(r.sku)}</div></td><td>${dd(r.from)}</td><td class="r num">${vnd(r.prev)}</td><td class="r num"><b>${vnd(r.cost)}</b> <small class="${r.cost > r.prev ? 'down' : 'up'}">${r.cost > r.prev ? '▲' : '▼'}</small></td><td>${new Date(r.at).toLocaleDateString(LOC)}</td></tr>`).join(''); };
      if (d.rows.length) { body(''); B.querySelector('#chQ').oninput = (e) => body(e.target.value.trim().toLowerCase()); B.querySelector('#chBody').onclick = (e) => { const tr = e.target.closest('[data-sku]'); if (tr) { m.close(); costHistModal(tr.dataset.sku); } }; }
    }
  };
  m.el.querySelector('.md-body').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    if (!confirm(T('Bỏ mốc giá vốn này? Đơn trong khoảng thời gian đó sẽ dùng giá của mốc liền trước.'))) return;
    await api('/api/shopee/settings', { method: 'POST', body: JSON.stringify({ costHistDel: { sku, from: b.dataset.del } }) }); toast(T('Đã bỏ mốc giá vốn')); draw();
  });
  await draw();
}
async function importCosts(file, inv) {
  const XLSX = await loadSheetJS();
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const invSku = new Map(inv.map((x) => [x.sku, x]));
  const norm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const sheets = [];
  wb.SheetNames.forEach((name, si) => {
    const A = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: false }).slice(0, 8000);
    for (let h = 0; h < Math.min(12, A.length); h++) {
      const H = (A[h] || []).map(norm);
      let sc = H.findIndex((x) => /^shopee sku/.test(x));
      if (sc < 0) sc = H.findIndex((x) => /^(sku code|mã sku|sku)$/.test(x));
      const costCols = H.map((x, i) => (/net price|giá vốn|gia von|net buy|giá nhập/.test(x) ? i : -1)).filter((i) => i >= 0);
      if (sc < 0 || !costCols.length) continue;
      const qc = H.findIndex((x) => /^sl sku|số lượng sku/.test(x));
      const body = A.slice(h + 1);
      const isNum = (v) => typeof v === 'number' && v > 0;
      const cc = costCols.map((i) => [i, body.filter((r) => r && isNum(r[i])).length]).sort((a, b) => b[1] - a[1])[0][0];
      const map = new Map();
      body.forEach((r) => { if (!r) return; const sku = String(r[sc] ?? '').trim(); const v = r[cc]; if (!sku || !isNum(v)) return; if (!map.has(sku)) map.set(sku, []); map.get(sku).push({ cost: Math.round(v), qty: qc >= 0 && isNum(r[qc]) ? r[qc] : null }); });
      const match = [...map.keys()].filter((k) => invSku.has(k)).length;
      sheets.push({ name, si, header: A[h][cc], map, match });
      break;
    }
  });
  if (!sheets.length) throw new Error(T('Không tìm thấy sheet nào có cột "SHOPEE SKU" / "SKU Code" và cột "NET PRICE" / giá vốn.'));
  sheets.sort((a, b) => b.match - a.match || b.si - a.si);
  const resolve = (S) => {
    const costs = {}; let conflicts = 0;
    for (const [sku, L] of S.map) {
      const vals = [...new Set(L.map((x) => x.cost))];
      if (vals.length === 1) { costs[sku] = vals[0]; continue; }
      conflicts++;
      const pack = invSku.get(sku)?.pack || 0;
      const hit = L.find((x) => x.qty && x.qty === pack);
      costs[sku] = hit ? hit.cost : L[0].cost;
    }
    return { costs, conflicts };
  };
  const body = () => { const S = sheets[+(m.el.querySelector('[name=cs]:checked')?.value || 0)]; const r = resolve(S); const miss = inv.filter((x) => r.costs[x.sku] == null).length;
    m.el.querySelector('#csSum').innerHTML = `${T('Cột giá vốn')}: <b data-no-i18n>${esc(String(S.header || ''))}</b> · ${nf(S.map.size)} ${T('SKU trong sheet')} · <b>${nf(S.match)}</b> ${T('khớp với kho')} · ${nf(miss)} ${T('mã trong kho không có trong file (giữ ước tính)')}${r.conflicts ? ` · ${nf(r.conflicts)} ${T('SKU có nhiều giá (chọn theo số lượng combo)')}` : ''}`; return r; };
  const m = openModal({ title: `💰 ${T('Nhập giá vốn')}`, wide: true, body: `<p class="hint" data-no-i18n>${esc(file.name)}</p><p>${T('Chọn sheet giá vốn (đã chọn sẵn sheet khớp nhiều SKU nhất):')}</p>
    <div class="md-opts">${sheets.map((S, i) => `<label class="md-opt"><input type="radio" name="cs" value="${i}" ${i ? '' : 'checked'}> <span data-no-i18n>${esc(S.name)}</span> <small class="muted">· ${nf(S.match)} ${T('SKU khớp')}</small></label>`).join('')}</div>
    <p id="csSum" class="hint"></p>
    <div class="cs-eff"><b>${T('Áp dụng giá vốn mới cho')}</b>
      <label class="md-opt"><input type="radio" name="csMode" value="from" checked> ${T('Đơn đặt từ ngày')} <input type="date" id="csFrom" value="${new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)}"> ${T('trở đi')} <small class="muted">· ${T('đơn trước ngày này giữ giá vốn cũ, lợi nhuận các tháng trước không đổi')}</small></label>
      <label class="md-opt"><input type="radio" name="csMode" value="all"> ${T('Cả năm (sửa giá nhập bị sai)')} <small class="muted">· ${T('tính lại toàn bộ đơn theo giá mới, xóa lịch sử của các mã trong file')}</small></label></div>
    <label class="chk"><input type="checkbox" id="csReset"> ${T('Xóa giá vốn đã nhập trước đó (mã không có trong file quay về ước tính)')}</label>`,
  actions: [{ label: T('Hủy'), cls: 'ghost', onClick: (_, c) => c() }, { label: T('Nhập giá vốn'), onClick: async (el, close, btn) => {
    const r = body(); btn.disabled = true; btn.textContent = T('Đang lưu…');
    const mode = el.querySelector('[name=csMode]:checked')?.value || 'from'; const from = el.querySelector('#csFrom').value;
    const res = await api('/api/shopee/settings', { method: 'POST', body: JSON.stringify({ costs: r.costs, costsFile: `${file.name} · ${sheets[+(el.querySelector('[name=cs]:checked')?.value || 0)].name}`, resetCosts: el.querySelector('#csReset').checked, costMode: mode, costFrom: from }) });
    const ch = res?.costLast?.changed;
    close(); toast(`✅ ${T('Đã nhập giá vốn')} ${nf(Object.keys(r.costs).length)} SKU${ch != null ? ` · ${nf(ch)} ${T('mã đổi giá')}` : ''}${mode === 'all' ? ` · ${T('áp dụng cả năm')}` : ` · ${T('từ')} ${from.split('-').reverse().join('/')}`}`); route();
  } }] });
  m.el.addEventListener('change', (e) => { if (e.target.name === 'cs') body(); });
  body();
}

// ================= LỢI NHUẬN =================
const shopLabel = (n) => n.replace(/^Shopee · /, '');
function shopPicker(host, shops, selected, onChange) {
  const sel = new Set(selected.length ? selected : shops.map((s) => s.id));
  host.innerHTML = `<div class="spick"><button type="button" class="spick-btn"><span class="lbl"></span><span class="car">▾</span></button>
    <div class="spick-pop">
      <label class="spick-all"><input type="checkbox" data-all /> <b>Tất cả shop (${shops.length})</b></label>
      ${shops.map((s) => `<label class="spick-it"><input type="checkbox" value="${s.id}" /><span class="badge-sp">Shopee</span><span>${esc(shopLabel(s.name))}</span></label>`).join('')}
    </div></div>`;
  const root = host.querySelector('.spick'), lbl = root.querySelector('.lbl');
  const sync = () => {
    root.querySelectorAll('input[value]').forEach((i) => { i.checked = sel.has(i.value); });
    const all = root.querySelector('[data-all]'); all.checked = sel.size === shops.length; all.indeterminate = sel.size > 0 && sel.size < shops.length;
    lbl.textContent = sel.size === shops.length ? `Tất cả shop (${shops.length})` : sel.size === 1 ? shopLabel(shops.find((s) => sel.has(s.id)).name) : `${sel.size} shop`;
  };
  let t;
  const changed = () => { sync(); clearTimeout(t); t = setTimeout(() => onChange([...sel]), 250); };
  root.querySelector('.spick-btn').onclick = (e) => { e.stopPropagation(); root.classList.toggle('open'); };
  root.querySelector('.spick-pop').addEventListener('click', (e) => e.stopPropagation());
  root.querySelector('[data-all]').onchange = (e) => { sel.clear(); if (e.target.checked) shops.forEach((s) => sel.add(s.id)); else sel.add(shops[0].id); changed(); };
  root.querySelectorAll('input[value]').forEach((i) => { i.onchange = () => { if (i.checked) sel.add(i.value); else if (sel.size > 1) sel.delete(i.value); else i.checked = true; changed(); }; });
  document.addEventListener('click', () => root.classList.remove('open'));
  sync();
}

const PNL_ROWS = [
  ['ĐƠN HÀNG', [
    ['Đơn đã xác nhận', 'confirmed', 'n'],
    ['Đơn hủy', 'cancelled', 'npct', 1, 'cancelPct'],
    ['Trong đó giao thất bại (hoàn về kho)', 'failed', 'n', 1],
    ['Đơn thành công', 'success', 'n', 1],
    ['Đơn hoàn/trả hàng', 'returned', 'n', 1],
    ['Giá trị TB/đơn (AOV)', 'aov', 'm', 1],
  ]],
  ['DOANH THU', [
    ['Doanh thu theo giá ảo (giá gốc)', 'orig', 'm', 0, null, 'pnl-orig'],
    ['− Giảm giá sản phẩm của shop (giảm %)', 'listDisc', 'negpct', 1, 'listDiscPct'],
    ['Doanh thu trước hủy', 'gross', 'm'],
    ['− Đơn hủy', 'cancelRev', 'neg', 1],
    ['− Hàng hoàn về kho (giao thất bại)', 'failedRev', 'neg', 1],
    ['− Trả hàng / Hoàn tiền', 'returnRev', 'neg', 1],
    ['− Voucher của shop (% doanh thu thuần)', 'sellerVoucher', 'negpct', 1, 'vsPct'],
    ['Doanh thu thuần', 'net', 'm', 0, null, 'strong'],
  ]],
  ['GIÁ VỐN', [
    ['Giá vốn hàng bán (% doanh thu thuần)', 'cogs', 'negpct', 0, 'cogsPct'],
    ['Lãi gộp', 'grossProfit', 'm', 0, null, 'strong'],
    ['Biên lãi gộp', 'grossMargin', 'pct', 1],
  ]],
  ['PHÍ SÀN', [
    ['Phí cố định (hoa hồng)', 'feeFixed', 'neg', 1],
    ['Phí dịch vụ', 'feeService', 'neg', 1],
    ['Phí thanh toán', 'feePayment', 'neg', 1],
    ['Phí khác (vận chuyển, AMS, điều chỉnh)', 'feeOther', 'neg', 1],
    ['Tổng phí sàn', 'fees', 'negpct', 0, 'feePct', 'strong'],
    ['Đơn tính theo phí thật', 'feeRealPct', 'pct', 1],
  ]],
  ['CHI PHÍ VẬN HÀNH', [
    ['Quảng cáo (theo số tiền nạp của shop)', 'ads', 'negpct', 0, 'adsPct'],
    ['Mua gói', 'pack', 'neg', 1],
    ['Phiếu chi khác', 'otherOpex', 'neg', 1],
    ['Tổng chi phí vận hành (% doanh thu thuần)', 'opex', 'negpct', 0, 'opexPct', 'strong'],
  ]],
  ['LÃI RÒNG', [
    ['Lãi ròng ước tính', 'netProfit', 'profit', 0, null, 'total'],
    ['Biên lãi ròng', 'netMargin', 'pct', 1],
  ]],
  ['DÒNG TIỀN', [
    ['Tiền sàn đã chuyển', 'received', 'm', 1],
    ['+ Phiếu thu', 'ledgerIn', 'm', 1],
    ['Tiền thực nhận', 'realIn', 'm', 0, null, 'strong'],
    ['Tiền sàn còn chờ về (đơn chưa quyết toán)', 'pending', 'm', 1],
  ]],
];
// bấm số ở các dòng này để xem danh sách đơn của tháng
const PNL_DRILL = { sellerVoucher: 'voucher', cancelled: 'cancel_all', failed: 'failed', returned: 'return', cancelRev: 'cancel', failedRev: 'failed', returnRev: 'return' };
async function pnlDrill(year, month, kind, shops) {
  const TT = { voucher: 'Voucher của shop', cancel_all: 'Tất cả đơn hủy (gồm giao thất bại)', cancel: 'Đơn hủy (không tính giao thất bại)', failed: 'Giao thất bại · hàng hoàn về kho', return: 'Đơn hoàn / trả hàng (đã hoàn tiền cho khách)' };
  const m = openModal({ title: `${T(TT[kind])} · T${String(month).padStart(2, '0')}/${year}`, wide: true, body: `<div class="loading">${T('Đang tải…')}</div>` });
  const d = await api('/api/pnl/detail?' + new URLSearchParams({ year, month, shops: shops.join(',') }));
  if (kind === 'voucher') {
    const V = d.rows.filter((r) => r.kind === 'voucher'); const G = {};
    V.forEach((r) => { const k = r.vcode || T('(không có mã)'); const g = G[k] || (G[k] = { n: 0, vs: 0, vsh: 0, rev: 0 }); g.n++; g.vs += r.vs; g.vsh += r.vsh || 0; g.rev += r.revenue; });
    const GL = Object.entries(G).sort((a, b) => b[1].vs - a[1].vs || b[1].n - a[1].n);
    const shopPay = V.reduce((a, r) => a + r.vs, 0), shopeePay = V.reduce((a, r) => a + (r.vsh || 0), 0);
    m.el.querySelector('.md-body').innerHTML = `<p class="hint" style="margin:0 0 8px">${T('Dòng "Voucher của shop" chỉ trừ phần shop thật sự trả (voucher_from_seller trong quyết toán Shopee). Nhiều mã do shop tạo nhưng chạy trong chương trình của Shopee (Voucher Xtra, Live, Video…) thì Shopee trả tiền giảm giá, shop không bị trừ vào tiền đơn.')}</p>
      <p><b>${nf(V.length)}</b> ${T('đơn có dùng mã của shop')} · ${T('shop trả')} <b class="down">${vnd(shopPay)}</b> · ${T('Shopee trả')} <b class="up">${vnd(shopeePay)}</b>${V.some((r) => r.vsh == null) ? ` <span class="hint">(${T('một số đơn đang lấy bổ sung chi tiết từ Shopee')})</span>` : ''}</p>
      ${GL.length ? `<div class="tbl-wrap" style="max-height:28vh;overflow:auto;margin-bottom:10px"><table class="t"><thead><tr><th>${T('Mã voucher')}</th><th class="r">${T('Số đơn')}</th><th class="r">${T('Shop trả')}</th><th class="r">${T('Shopee trả')}</th></tr></thead><tbody>${GL.map(([k, g]) => `<tr><td><b class="kcode" data-no-i18n>${esc(k)}</b></td><td class="r num">${nf(g.n)}</td><td class="r num">${g.vs ? `<span class="down">${vnd(g.vs)}</span>` : '0'}</td><td class="r num">${g.vsh ? vnd(g.vsh) : '0'}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${T('Không có đơn nào dùng mã của shop')}</div>`}
      ${V.length ? `<details><summary>${T('Danh sách đơn')} (${nf(V.length)})</summary><div class="tbl-wrap" style="max-height:34vh;overflow:auto"><table class="t"><thead><tr><th>${T('Mã đơn')}</th><th>${T('Ngày')}</th><th>${T('Mã voucher')}</th><th class="r">${T('Tiền hàng')}</th><th class="r">${T('Shop trả')}</th><th class="r">${T('Shopee trả')}</th></tr></thead><tbody>${V.map((r) => `<tr><td><b class="kcode">${esc(r.id)}</b><div class="sku" data-no-i18n>${esc(r.buyer)}</div></td><td>${r.date.split('-').reverse().join('/')}</td><td data-no-i18n>${esc(r.vcode || '–')}</td><td class="r num">${vnd(r.revenue)}</td><td class="r num">${r.vs ? `<span class="down">${vnd(r.vs)}</span>` : '0'}</td><td class="r num">${r.vsh == null ? '…' : vnd(r.vsh)}</td></tr>`).join('')}</tbody></table></div></details>` : ''}`;
    return;
  }
  const L = d.rows.filter((r) => r.kind === kind || (kind === 'cancel_all' && (r.kind === 'cancel' || r.kind === 'failed')));
  const no = kind === 'return' ? d.rows.filter((r) => r.kind === 'return_no') : [];
  const sum = (a, f) => a.reduce((x, r) => x + f(r), 0);
  const RTS = { ACCEPTED: 'Đã chấp nhận', CLOSED: 'Đã đóng', CANCELLED: 'Khách hủy yêu cầu', PROCESSING: 'Đang xử lý', REQUESTED: 'Mới yêu cầu', JUDGING: 'Shopee đang xem xét', SELLER_DISPUTE: 'Shop đang khiếu nại' };
  const tbl = (rows, money) => `<div class="tbl-wrap" style="max-height:52vh;overflow:auto"><table class="t"><thead><tr><th>${T('Mã đơn')}</th><th>${T('Ngày')}</th><th>${T('Sản phẩm')}</th><th class="r">${T('Tiền hàng')}</th>${kind === 'return' ? `<th>${T('Yêu cầu trả hàng')}</th><th class="r">${T('Tiền hoàn khách')}</th><th class="r">${T('Tiền sàn về')}</th>` : `<th>${T('Lý do hủy')}</th>`}</tr></thead><tbody>${rows.map((r) => `<tr><td><b class="kcode">${esc(r.id)}</b><div class="sku" data-no-i18n>${esc(r.buyer)}</div></td><td>${r.date.split('-').reverse().join('/')}</td><td style="white-space:normal;min-width:240px" data-no-i18n>${esc(r.items)}</td><td class="r num">${vnd(r.revenue)}</td>${kind === 'return' ? `<td>${r.rt ? `${T(RTS[r.rt.status] || r.rt.status)}${r.rt.status === 'CLOSED' && r.paid > 0 ? ` <span class="tag g">${T('khiếu nại thắng / không hoàn')}</span>` : ''}` : r.status === 'tra_hang' ? T('Đơn đang trả hàng') : '–'}</td><td class="r num">${money ? `<b class="down">${vnd(r.refund)}</b>${(r.adj?.list || []).some((x) => x.amt > 0) ? `<div class="sku up">${T('Shopee bù')} +${vnd((r.adj.list).reduce((t, x) => t + (x.amt > 0 ? x.amt : 0), 0))}</div>` : ''}` : '–'}</td><td class="r num">${r.paid == null ? '–' : vnd(r.paid + (r.adj?.sum || 0))}${r.adj?.sum ? `<div class="sku">${T('quyết toán')} ${vnd(r.paid)} · ${T('điều chỉnh')} <span class="down">${vnd(r.adj.sum)}</span></div>` : ''}</td>` : `<td data-no-i18n>${esc(r.reason || '–')}</td>`}</tr>`).join('')}</tbody></table></div>`;
  m.el.querySelector('.md-body').innerHTML = (L.length ? `<p><b>${nf(L.length)}</b> ${T('đơn')} · ${T('tiền hàng')} <b>${vnd(sum(L, (r) => r.revenue))}</b>${kind === 'return' ? ` · ${T('tiền hoàn khách')} <b class="down">${vnd(sum(L, (r) => r.refund))}</b>` : ''}</p>${tbl(L, true)}` : `<div class="empty">${T('Không có đơn nào')}</div>`)
    + (no.length ? `<h4 style="margin:14px 0 6px">${T('Không tính là trả hàng')} (${nf(no.length)})</h4><p class="hint" style="margin:0 0 6px">${T('Khách mở yêu cầu nhưng shop chưa / không bị trừ tiền: khiếu nại Shopee thành công, khách tự hủy yêu cầu, hoặc yêu cầu còn đang xử lý (khi Shopee chấp nhận và trừ qua Điều chỉnh đặt hàng sẽ tự chuyển lên danh sách trên).')}</p>${tbl(no, false)}` : '');
}
function pnlCell(v, kind, extra) {
  if (kind === 'n') return v ? nf(v) : '–';
  if (kind === 'npct') return v ? `${nf(v)} <span class="muted">(${pct(extra)})</span>` : '–';
  if (kind === 'm') return v ? vnd(v) : '–';
  if (kind === 'neg') return v ? `<span class="neg">-${vnd(v)}</span>` : '–';
  if (kind === 'negpct') return v ? `<span class="neg">-${vnd(v)}</span> <span class="muted">(${pct(extra)})</span>` : '–';
  if (kind === 'pct') return pct(v);
  if (kind === 'ref') return v ? `<span class="muted">${vnd(v)}</span>` : '–';
  if (kind === 'x') return v ? v.toFixed(2).replace('.', DEC) + '×' : '–';
  if (kind === 'profit') return `<b class="${v >= 0 ? 'up' : 'down'}">${vnd(v)}</b>`;
  return v;
}

async function pageProfit(el) {
  let saved = []; try { saved = JSON.parse(localStorage.getItem('pwh_pnl_shops') || '[]'); } catch { /* trình duyệt chặn lưu */ }
  const st = { shops: saved, year: null, mode: 'month', month: null };
  try { st.mode = localStorage.getItem('pwh_pnl_mode') === 'day' ? 'day' : 'month'; } catch (e) { /* bỏ qua */ }
  let feeOpen = false; try { feeOpen = localStorage.getItem('pwh_pnl_fee') === '1'; } catch (e) { /* bỏ qua */ }
  el.innerHTML = `
    <section class="card pnl-head">
      <div class="grow"><h2>Lợi nhuận <span class="h-sub">(đơn sàn + giá vốn + phiếu thu chi)</span></h2><p class="hint" style="margin:0" id="pAt"></p></div>
      <div class="row"><div id="pShops"></div><select id="pYear"></select><button class="btn y sm" id="pAsk">🐰 Hỏi Kế toán</button></div>
    </section>
    <section class="card">
      <div class="card-head" style="margin-bottom:8px"><h2 class="grow" style="margin:0" id="pTitle">Lãi lỗ theo tháng</h2>
        <div class="seg" id="pMode"><button type="button" data-m="month">📅 ${T('Theo tháng')}</button><button type="button" data-m="day">🗓 ${T('Theo ngày')}</button></div>
        <select id="pMonth" hidden></select></div>
      <div class="ptiles" id="pTiles"><div class="loading">Đang tải…</div></div>
      <div class="chart-box sm" style="height:220px;margin:6px 0 14px"><canvas id="cPnl"></canvas></div>
      <div class="pnl-wrap" id="pTbl"></div>
      <p class="hint" style="margin:10px 0 0" id="pNote"></p>
    </section>
    <section class="card"><h2>🧾 Đối soát tiền về (30 ngày)</h2><p class="hint">Đơn đã giao thành công so với tiền Shopee chuyển về. Đơn đã có số liệu sàn thì dùng số thật, chưa có thì ước tính theo tỷ lệ phí thật trung bình.</p><div class="tbl-wrap" id="fFin"></div></section>
    <section class="card" id="ledCard"></section>`;
  $('#pAsk').onclick = () => openDrawer('ke-toan', 'Báo cáo lợi nhuận tháng này và các đơn bị trừ tiền bất thường.');
  let finData = null;
  const drawFin = () => {
    const f = finData.filter((s) => !st.shops.length || st.shops.includes(s.shop));
    const mm = f.flatMap((s) => s.mismatches.map((m) => ({ ...m, shop: s.name })));
    $('#fFin').innerHTML = `<table class="t"><thead><tr><th>Shop</th><th class="r">Đơn đã giao</th><th class="r">Tiền hàng</th><th class="r">Phí sàn</th><th class="r">Dự kiến về</th><th class="r">Đã về</th><th class="r">Còn chờ</th><th class="r">Đơn lệch</th></tr></thead><tbody>
      ${f.map((s) => `<tr><td><span class="badge-sp">Shopee</span> ${esc(s.name)}</td><td class="r num">${nf(s.delivered)}</td><td class="r num">${vnd(s.gross)}</td><td class="r num">${vnd(s.fees)}</td><td class="r num">${vnd(s.expected)}</td><td class="r num">${vnd(s.received)}</td><td class="r num"><b>${vnd(s.pending)}</b></td><td class="r">${s.mismatches.length ? `<span class="tag r">${s.mismatches.length}</span>` : '<span class="tag g">0</span>'}</td></tr>`).join('')}
      </tbody></table>
      ${mm.length ? `<h2 style="font-size:16px;margin:16px 0 8px">⚠️ Đơn về thiếu tiền</h2><table class="t"><thead><tr><th>Shop</th><th>Mã đơn</th><th class="r">Dự kiến</th><th class="r">Thực nhận</th><th class="r">Thiếu</th><th>Lý do (theo báo cáo sàn)</th></tr></thead><tbody>${mm.map((m) => `<tr><td>${esc(m.shop)}</td><td><b>${m.id}</b></td><td class="r num">${vnd(m.expected)}</td><td class="r num">${vnd(m.received)}</td><td class="r num"><b class="down">${vnd(m.expected - m.received)}</b></td><td>${esc(m.reason)}</td></tr>`).join('')}</tbody></table>` : ''}`;
  };
  const drawMode = () => { el.querySelectorAll('#pMode [data-m]').forEach((b) => b.classList.toggle('on', b.dataset.m === st.mode)); $('#pMonth').hidden = st.mode !== 'day'; };
  el.querySelectorAll('#pMode [data-m]').forEach((b) => { b.onclick = () => { st.mode = b.dataset.m; try { localStorage.setItem('pwh_pnl_mode', st.mode); } catch (e) { /* bỏ qua */ } drawMode(); load(); }; });
  $('#pMonth').onchange = (e) => { st.month = +e.target.value; load(); };
  drawMode();
  let seq = 0;
  async function load() {
    const my = ++seq; const day = st.mode === 'day';
    const nowVN = new Date(Date.now() + 7 * 36e5); const curY = nowVN.getUTCFullYear(), curM = nowVN.getUTCMonth() + 1;
    const yy = +(st.year || curY);
    if (day) { const maxM = yy === curY ? curM : 12; if (!st.month || st.month > maxM) st.month = maxM; $('#pMonth').innerHTML = Array.from({ length: maxM }, (_, i) => maxM - i).map((m) => `<option value="${m}" ${m === st.month ? 'selected' : ''}>${T('Tháng')} ${String(m).padStart(2, '0')}/${yy}</option>`).join(''); }
    const d = day ? await api('/api/pnl/daily?' + new URLSearchParams({ shops: st.shops.join(','), year: st.year || '', month: st.month }))
      : await api('/api/pnl?' + new URLSearchParams({ shops: st.shops.join(','), year: st.year || '' }));
    if (!$('#pTbl') || my !== seq) return;
    d.months = day ? d.days : d.months;
    $('#pTitle').textContent = day ? `${T('Lãi lỗ theo ngày')} · ${T('tháng')} ${String(d.month).padStart(2, '0')}/${d.year}` : T('Lãi lỗ theo tháng');
    { const Y = d.years || []; const cur = String(st.year || d.year); if ($('#pYear').dataset.ys !== Y.join(',')) { $('#pYear').dataset.ys = Y.join(','); $('#pYear').innerHTML = Y.map((y) => `<option value="${y}" ${String(y) === cur ? 'selected' : ''}>${y}</option>`).join(''); $('#pYear').onchange = (e) => { st.year = e.target.value; st.month = null; load(); }; } }
    if (!$('#pShops').firstChild) shopPicker($('#pShops'), d.allShops, st.shops, (ids) => { st.shops = ids.length === d.allShops.length ? [] : ids; try { localStorage.setItem('pwh_pnl_shops', JSON.stringify(st.shops)); } catch { /* bỏ qua */ } load(); if (finData) drawFin(); });
    $('#pAt').textContent = '✓ Tính lúc ' + new Date(d.computedAt).toLocaleString(LOC, { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
    const TT = d.total;
    const tiles = [
      [day ? `${T('Doanh thu thuần')} ${T('tháng')} ${String(d.month).padStart(2, '0')}/${d.year}` : `Doanh thu thuần ${d.year}`, vnd(TT.net), `${nf(TT.success)} đơn · AOV ${vnd(TT.aov)}`, ''],
      ['Lãi gộp', vnd(TT.grossProfit), `Biên lãi gộp ${pct(TT.grossMargin)}`, ''],
      ['Phí sàn', vnd(TT.fees), `${pct(TT.feePct)} doanh thu · ${pct(TT.feeRealPct)} ${T('đơn theo phí thật')}`, ''],
      ['Chi phí vận hành', vnd(TT.opex), TT.opex ? `${T('Quảng cáo (tiền nạp)')} ${vnd(TT.ads)} · ${T('mua gói')} ${vnd(TT.pack)} · ${T('khác')} ${vnd(TT.otherOpex)}` : T('Chưa nhập phiếu chi'), TT.opex ? '' : 'warn'],
      ['Lãi ròng ước tính', vnd(TT.netProfit), `Biên lãi ròng ${pct(TT.netMargin)}`, TT.netProfit >= 0 ? 'good' : 'bad'],
      ['Tiền thực nhận', vnd(TT.realIn), `${T('Sàn chuyển')} ${vnd(TT.received)} + ${T('phiếu thu')} ${vnd(TT.ledgerIn)}`, ''],
    ];
    const fr = d.feeRates;
    $('#pNote').innerHTML = `${day ? `🗓 ${T('Theo ngày: đơn tính theo ngày đặt; quảng cáo, mua gói, phiếu chi tính theo ngày ghi trên phiếu (ngày nạp tiền), nên lãi ròng từng ngày có thể lên xuống mạnh; xem cả tháng ở cột cuối.')} ` : ''}* ${T('Tháng hiện tại chưa trọn tháng.')} ${T('Phí sàn lấy thật trên từng đơn từ Shopee (hoa hồng, phí dịch vụ, phí thanh toán, voucher shop, tiền về); đơn chưa được Shopee quyết toán thì ước tính theo tỷ lệ thật trung bình')}: ${T('cố định')} ${pct(fr.com)}, ${T('dịch vụ')} ${pct(fr.svc)}, ${T('thanh toán')} ${pct(fr.txn)}, ${T('khác')} ${pct(fr.other)}${fr.real ? ` (${nf(fr.n)} ${T('đơn thật')})` : ` (${T('chưa đủ đơn thật, đang dùng mức mặc định')})`}. ${T('Chi phí vận hành lấy từ phiếu chi ở cuối trang (thêm tay hoặc nhập file Excel): nhóm "Quảng cáo" là tiền nạp quảng cáo, nhóm "Mua gói" là các gói dịch vụ đã mua.')} ${T('Hàng hoàn về kho = đơn hủy do giao thất bại; Trả hàng / Hoàn tiền = số tiền Shopee hoàn cho khách sau khi đã giao (yêu cầu được chấp nhận).')}`;
    $('#pTiles').innerHTML = tiles.map(([t, v, sub, cls]) => `<div class="ptile ${cls}"><div class="t">${t}</div><div class="v num">${v}</div><div class="d">${sub}</div></div>`).join('');
    const cols = [...d.months, { ...TT, label: TT.label, isTotal: true }];
    $('#pTbl').innerHTML = `<table class="pnl"><thead><tr><th class="sticky">Chỉ số</th>${cols.map((c) => `<th class="r ${c.isTotal ? 'tot' : ''}${c.today ? ' pnl-today' : ''}">${c.label}${c.partial ? '*' : ''}${day && !c.isTotal ? `<div class="pnl-dow">${['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][c.dow]}${c.today ? ' · ' + T('hôm nay') : ''}</div>` : ''}</th>`).join('')}</tr></thead><tbody>
      ${PNL_ROWS.map(([sec, rows]) => `<tr class="sec"><td class="sticky">${sec}</td><td colspan="${cols.length}"></td></tr>` + rows.map(([name, k, kind, indent, extraKey, cls]) => (k === 'fees' ? `<tr class="${cls || ''} fee-tot" title="${T('Bấm để xem / ẩn chi tiết phí sàn')}"><td class="sticky"><span class="fee-car">${feeOpen ? '▾' : '▸'}</span> ${name}</td>` : `<tr class="${cls || ''}${sec === 'PHÍ SÀN' && indent ? ' fee-d' : ''}" ${sec === 'PHÍ SÀN' && indent && !feeOpen ? 'hidden' : ''}><td class="sticky ${indent ? 'ind' : ''}">${name}</td>`) + `${cols.map((c) => `<td class="r num ${c.isTotal ? 'tot' : ''}${PNL_DRILL[k] && !day && !c.isTotal && c[k] ? ' pnl-dr' : ''}" ${PNL_DRILL[k] && !day && !c.isTotal ? `data-dm="${c.month}" data-dk="${PNL_DRILL[k]}" title="${T('Bấm để xem danh sách đơn')}"` : ''}>${pnlCell(c[k], kind, extraKey ? c[extraKey] : null)}${k === 'ads' && c.adsEst ? ` <i class="pnl-est" title="${T('Chưa có phiếu nạp quảng cáo tháng này: tạm tính bằng tiền Shopee Ads đã tiêu. Thêm phiếu chi nhóm Quảng cáo để tính theo tiền nạp.')}">~</i>` : ''}</td>`).join('')}</tr>`).join('')).join('')}
      </tbody></table>`;
    $('#pTbl').onclick = (e) => { const td = e.target.closest('[data-dk]'); if (td) pnlDrill(d.year, +td.dataset.dm, td.dataset.dk, st.shops); };
    $('#pTbl').querySelector('.fee-tot').onclick = () => { feeOpen = !feeOpen; try { localStorage.setItem('pwh_pnl_fee', feeOpen ? '1' : '0'); } catch (e) { /* bỏ qua */ } $('#pTbl').querySelectorAll('.fee-d').forEach((r) => { r.hidden = !feeOpen; }); $('#pTbl').querySelector('.fee-car').textContent = feeOpen ? '▾' : '▸'; };
    chart('cPnl', {
      data: { labels: d.months.map((m) => (day ? m.label.slice(0, 2) : m.label.slice(0, 3))), datasets: [
        { type: 'bar', label: T('Doanh thu thuần'), data: d.months.map((m) => m.net), backgroundColor: '#c9c4f5', borderRadius: 6, yAxisID: 'y', order: 2 },
        { type: 'bar', label: T('Lãi ròng ước tính'), data: d.months.map((m) => m.netProfit), backgroundColor: '#22A565', borderRadius: 6, yAxisID: 'y', order: 1 },
        { type: 'line', label: T('Biên lãi ròng'), data: d.months.map((m) => +(m.netMargin * 100).toFixed(1)), borderColor: '#F5B82E', backgroundColor: '#F5B82E', tension: 0.35, pointRadius: 3, yAxisID: 'y1', order: 0 },
      ] },
      options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } }, tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${c.dataset.yAxisID === 'y1' ? c.raw + '%' : vnd(c.raw)}` } } },
        scales: { x: { grid: { display: false } }, y: { ...gridOpts, ticks: { callback: (v) => short(v) } }, y1: { position: 'right', grid: { display: false }, ticks: { callback: (v) => v + '%' } } } },
    });
  }
  load();
  ledgerSection($('#ledCard'), () => load());
  finData = await api('/api/finance?range=30d');
  if ($('#fFin')) drawFin();
}

// ---------- 🔍 Phí sàn từng đơn ----------
function feeSection(host, getShops) {
  const F = { month: new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 7), only: '', sort: 'pct', q: '', page: 1 };
  let open = true; try { open = localStorage.getItem('pwh_fee_open2') !== '0'; } catch (e) { /* bỏ qua */ }
  host.innerHTML = `<div class="card-head"><div class="grow"><h2>🔍 Phí sàn & tiền về từng đơn (Shopee)</h2><p class="hint" style="margin:0">${T('Lấy tự động từ Shopee: phí sàn trên từng đơn và số tiền đã chuyển vào ví. Dòng đỏ = tiền về ví khác doanh thu đơn hàng theo báo cáo phí.')}</p></div><input type="month" id="feM"><button class="btn ghost sm" id="feTog" type="button"></button></div>
    <div class="fee-sum" id="feSum"></div>
    <div id="feBody"><div class="row" style="gap:8px;margin-bottom:10px"><div class="seg" id="feOnly"><button type="button" data-o="">Tất cả</button><button type="button" data-o="real">Phí thật</button><button type="button" data-o="est">Ước tính</button><button type="button" data-o="high">Phí cao bất thường</button><button type="button" data-o="diff">Lệch tiền về</button><button type="button" data-o="unpaid">Chưa về ví</button></div><input type="search" id="feQ" placeholder="Tìm mã đơn" style="width:160px"><select id="feS"><option value="pct">% phí cao nhất</option><option value="diff">Lệch tiền về nhiều nhất</option><option value="fee">Phí nhiều nhất</option><option value="date">Mới nhất</option><option value="revenue">Tiền hàng cao nhất</option></select></div>
    <div class="tbl-wrap" id="feTbl"><div class="loading">Đang tải…</div></div><div class="pager" id="fePg"></div></div>`;
  const tog = () => { host.querySelector('#feBody').hidden = !open; host.querySelector('#feTog').textContent = open ? T('▴ Thu gọn') : T('▾ Xem từng đơn'); };
  host.querySelector('#feTog').onclick = () => { open = !open; try { localStorage.setItem('pwh_fee_open2', open ? '1' : '0'); } catch (e) { /* bỏ qua */ } tog(); };
  tog();
  host.querySelector('#feM').value = F.month;
  host.querySelector('#feM').onchange = (e) => { F.month = e.target.value; F.page = 1; load(); };
  host.querySelector('#feS').onchange = (e) => { F.sort = e.target.value; F.page = 1; load(); };
  host.querySelector('#feOnly').onclick = (e) => { const b = e.target.closest('[data-o]'); if (!b) return; F.only = b.dataset.o; F.page = 1; load(); };
  let t; host.querySelector('#feQ').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value.trim(); F.page = 1; load(); }, 250); };
  host.querySelector('#fePg').onclick = (e) => { const b = e.target.closest('[data-pg]'); if (b) { F.page = +b.dataset.pg; load(); } };
  async function load() {
    const shops = getShops();
    const d = await api('/api/fees?' + new URLSearchParams({ month: F.month, shop: shops.length === 1 ? shops[0] : 'all', only: F.only, sort: F.sort, q: F.q, page: F.page }));
    host.querySelectorAll('#feOnly [data-o]').forEach((b) => b.classList.toggle('on', b.dataset.o === F.only));
    const s = d.summary;
    host.querySelector('#feSum').innerHTML = `<span>${nf(s.orders)} ${T('đơn')} · <b>${nf(s.real)}</b> ${T('phí thật')} (${s.orders ? pct(s.real / s.orders) : '0%'})</span><span>${T('Tiền hàng')} <b>${vnd(s.revenue)}</b></span><span>${T('Voucher shop')} <b>${vnd(s.vs)}</b></span><span>${T('Cố định')} <b>${vnd(s.com)}</b></span><span>${T('Dịch vụ')} <b>${vnd(s.svc)}</b></span><span>${T('Thanh toán')} <b>${vnd(s.txn)}</b></span><span>${T('Khác')} <b>${vnd(s.other)}</b></span><span>${T('Tổng phí')} <b class="down">${vnd(s.fee)}</b> (${pct(s.pct)})</span><span>${T('Doanh thu đơn hàng')} <b>${vnd(s.payout)}</b></span><span>${T('Đã về ví')} <b>${vnd(s.wallet)}</b> (${nf(s.walletN)} ${T('đơn')}, ${T('doanh thu các đơn này')} ${vnd(s.walletPayout)})</span><span>${T('Lệch')} ${s.diffN ? `<b class="down">${nf(s.diffN)} ${T('đơn')} · ${vnd(s.diffSum)}</b>` : `<b class="up">0</b>`}</span>`;
    host.querySelector('#feTbl').innerHTML = d.rows.length ? `<table class="t"><thead><tr><th>Mã đơn</th><th>Ngày</th><th class="r">Tiền hàng</th><th class="r">Voucher shop</th><th class="r">Cố định</th><th class="r">Dịch vụ</th><th class="r">Thanh toán</th><th class="r">Khác</th><th class="r">Tổng phí</th><th class="r">% phí</th><th class="r">Doanh thu đơn hàng</th><th class="r">Đã về ví</th><th class="r">Lệch</th></tr></thead><tbody>
      ${d.rows.map((r) => `<tr class="${r.diff ? 'fee-diff' : r.high ? 'fee-hi' : ''}"><td><b>${esc(r.id)}</b><div class="sku">${esc(r.shop)} · ${r.real ? `<span class="src g">${T('phí thật')}</span>` : `<span class="src y">${T('ước tính')}</span>`}</div></td><td>${fmtD(r.date)}</td><td class="r num">${nf(r.revenue)}</td><td class="r num">${r.vs ? nf(r.vs) : '–'}</td><td class="r num">${nf(r.com)}</td><td class="r num">${nf(r.svc)}</td><td class="r num">${nf(r.txn)}</td><td class="r num">${r.other ? nf(r.other) : '–'}</td><td class="r num"><b>${nf(r.fee)}</b></td><td class="r num"><span class="tag ${r.high ? 'r' : 'n'}">${pct(r.pct)}</span></td><td class="r num">${nf(r.payout)}</td><td class="r num">${r.wallet == null ? `<span class="muted">${T('chưa về')}</span>` : `${nf(r.wallet)}<div class="sku">${fmtD(r.released)}</div>`}</td><td class="r num">${r.diff == null ? '–' : Math.abs(r.diff) < 1 ? '<span class="up">✓</span>' : `<b class="down">${r.diff > 0 ? '+' : ''}${nf(r.diff)}</b>`}</td></tr>`).join('')}
      </tbody></table>` : `<div class="empty">${T('Không có đơn nào')} 🐾</div>`;
    const pages = Math.max(1, Math.ceil(d.total / d.size));
    host.querySelector('#fePg').innerHTML = `${nf(d.total)} ${T('đơn')} · ${T('trang')} ${d.page}/${pages} ${d.page > 1 ? `<button class="btn ghost sm" data-pg="${d.page - 1}">←</button>` : ''}${d.page < pages ? `<button class="btn ghost sm" data-pg="${d.page + 1}">→</button>` : ''} <span class="muted">· ${T('Doanh thu đơn hàng = tiền hàng − voucher shop − các phí (giống "Doanh Thu Đơn Hàng" trên Kênh Người Bán). "Khác" gồm phí dịch vụ PiShip, phí vận chuyển shop chịu, hoa hồng tiếp thị liên kết (AMS), hoàn một phần, điều chỉnh. Phí cao bất thường = cao hơn mức trung bình')} ${pct(d.avgPct)} ${T('quá 5 điểm %')}.</span>`;
  }
  load();
}

// ---------- 🧾 Phiếu thu / phiếu chi ----------
function ledgerSection(host, onChange) {
  const shops = S.me.shops || [];
  const shopName = (id) => (id ? (shops.find((s) => s.id === id)?.name || id) : T('Khoản chung'));
  const F = { type: '', month: new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 7), q: '' };
  let last = null, editing = null;
  host.innerHTML = `<div class="card-head led-head"><div class="grow"><h2>🧾 Phiếu thu / phiếu chi</h2></div><span class="led-tot" id="lgTot"></span>
      <button class="btn sm" id="lgThu">+ Phiếu thu</button><button class="btn sm" id="lgChi">+ Phiếu chi</button><button class="btn ghost sm" id="lgXThu">⬇ Excel thu</button><button class="btn ghost sm" id="lgXChi">⬇ Excel chi</button><button class="btn ghost sm" id="lgTpl">⬇ File mẫu</button><button class="btn ghost sm" id="lgImp">⬆ Nhập Excel</button><input type="file" id="lgFile" accept=".xlsx,.xls,.csv" hidden></div>
    <p class="hint">Phiếu chi tính vào <b>Chi phí vận hành</b> của bảng lãi lỗ: nhóm <b>"Quảng cáo"</b> = tiền nạp quảng cáo, nhóm <b>"Mua gói"</b> = gói dịch vụ, còn lại vào Phiếu chi khác. Chỉ tính các phiếu bạn thêm tay hoặc <b>⬆ Nhập Excel</b> (bấm <b>⬇ File mẫu</b> để lấy file có sẵn cột). Phiếu thu tính vào <b>Tiền thực nhận</b> của bảng lãi lỗ (theo tháng của ngày ghi). Chọn shop để tính riêng cho shop đó; để "Khoản chung" thì tính vào mọi lần xem.</p>
    <form class="led-form" id="lgForm" hidden autocomplete="off">
      <label>Loại<select name="type"><option value="thu">Phiếu thu</option><option value="chi">Phiếu chi</option></select></label>
      <label>Shop<select name="shop"><option value="">Khoản chung</option>${shops.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select></label>
      <label>Ngày<input type="date" name="date" required></label>
      <label>Nhóm<input name="group" list="lgGroups" placeholder="VD: Quảng cáo, Lương…"></label><datalist id="lgGroups"></datalist>
      <label class="w2">Nội dung<input name="content" placeholder="VD: Nạp ví Shopee Ads tháng 12"></label>
      <label>Số tiền<input name="amount" inputmode="numeric" placeholder="0" required></label>
      <label>Người trả / nguồn<input name="payer"></label>
      <label>Người chi / người nhận<input name="payee"></label>
      <label>Mã chứng từ<input name="voucher"></label>
      <label class="w2">Ghi chú<input name="note"></label>
      <div class="led-actions"><button class="btn" type="submit">Lưu</button><button class="btn ghost" type="button" id="lgCancel">Hủy</button></div>
    </form>
    <div class="row" style="gap:8px;margin:10px 0"><div class="seg" id="lgType"><button type="button" data-t="">Tất cả</button><button type="button" data-t="thu">Phiếu thu</button><button type="button" data-t="chi">Phiếu chi</button></div>
      <label class="muted" style="font-size:13px">Tháng <input type="month" id="lgMonth"></label><input type="search" id="lgQ" placeholder="Tìm nội dung, nhóm, người nhận…" style="min-width:220px"></div>
    <div class="tbl-wrap" id="lgTbl"><div class="loading">Đang tải…</div></div>`;
  const form = host.querySelector('#lgForm');
  const fmtMoney = (v) => { const n = String(v).replace(/[^\d]/g, ''); return n ? Number(n).toLocaleString('vi-VN') : ''; };
  form.amount.oninput = (e) => { const pos = e.target.value.length; e.target.value = fmtMoney(e.target.value); };
  function openForm(type, row) {
    editing = row ? row.id : null; form.hidden = false;
    form.type.value = row ? row.type : type; form.shop.value = row ? row.shop : '';
    form.date.value = row ? row.date : new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
    ['group', 'content', 'payer', 'payee', 'voucher', 'note'].forEach((k) => { form[k].value = row ? row[k] || '' : ''; });
    form.amount.value = row ? fmtMoney(row.amount) : '';
    fillGroups(); form.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => (row ? form.amount : form.group).focus(), 200);
  }
  const fillGroups = () => { const g = last?.groups?.[form.type.value] || []; host.querySelector('#lgGroups').innerHTML = g.map((x) => `<option value="${esc(x)}">`).join(''); };
  form.type.onchange = fillGroups;
  host.querySelector('#lgThu').onclick = () => openForm('thu');
  host.querySelector('#lgChi').onclick = () => openForm('chi');
  host.querySelector('#lgCancel').onclick = () => { form.hidden = true; editing = null; };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(form)); body.amount = String(body.amount).replace(/[^\d]/g, ''); if (editing) body.id = editing;
    const r = await api('/api/ledger/save', { method: 'POST', body: JSON.stringify(body) });
    if (r.error) { toast('⚠️ ' + T(r.error)); return; }
    toast(editing ? T('Đã lưu phiếu') : T('Đã thêm phiếu')); form.hidden = true; editing = null;
    if (body.date && !body.date.startsWith(F.month)) { F.month = body.date.slice(0, 7); host.querySelector('#lgMonth').value = F.month; }
    load(); onChange();
  };
  host.querySelector('#lgMonth').value = F.month;
  host.querySelector('#lgMonth').onchange = (e) => { F.month = e.target.value; load(); };
  host.querySelector('#lgType').onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; F.type = b.dataset.t; load(); };
  let t; host.querySelector('#lgQ').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value.trim(); load(); }, 250); };
  host.querySelector('#lgTbl').onclick = async (e) => {
    const ed = e.target.closest('[data-ed]'), del = e.target.closest('[data-del]');
    if (ed) openForm(null, last.rows.find((x) => x.id === ed.dataset.ed));
    if (del) { const row = last.rows.find((x) => x.id === del.dataset.del); if (!confirmDel(row)) return; await api('/api/ledger/delete', { method: 'POST', body: JSON.stringify({ id: row.id }) }); toast(T('Đã xóa phiếu')); load(); onChange(); }
  };
  const confirmDel = (row) => window.confirm(`${T('Xóa phiếu')} ${row.type === 'thu' ? T('thu') : T('chi')} ${vnd(row.amount)} (${fmtD(row.date)})?`);
  const COLS = [['Loại', (r) => (r.type === 'thu' ? 'Phiếu thu' : 'Phiếu chi')], ['Shop', (r) => shopName(r.shop)], ['Ngày', (r) => fmtD(r.date)], ['Nhóm', (r) => r.group], ['Nội dung', (r) => r.content], ['Số tiền', (r) => r.amount], ['Người trả / nguồn', (r) => r.payer], ['Người chi / người nhận', (r) => r.payee], ['Mã chứng từ', (r) => r.voucher], ['Ghi chú', (r) => r.note]];
  async function exportX(type) {
    const XLSX = await loadSheetJS();
    const d = await api('/api/ledger?' + new URLSearchParams({ type, month: F.month }));
    const aoa = [COLS.map((c) => c[0]), ...d.rows.map((r) => COLS.map((c) => c[1](r)))];
    if (!d.rows.length) aoa.push(['', '', '', '', T('(chưa có phiếu — dùng file này làm mẫu để nhập)')]);
    const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [10, 22, 12, 18, 40, 14, 20, 22, 14, 30].map((w) => ({ wch: w }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, type === 'thu' ? 'Phieu thu' : 'Phieu chi');
    XLSX.writeFile(wb, `${type === 'thu' ? 'phieu-thu' : 'phieu-chi'}-${F.month}.xlsx`);
  }
  host.querySelector('#lgXThu').onclick = () => exportX('thu').catch((e) => toast('⚠️ ' + e.message));
  host.querySelector('#lgXChi').onclick = () => exportX('chi').catch((e) => toast('⚠️ ' + e.message));
  host.querySelector('#lgTpl').onclick = async () => {
    const XLSX = await loadSheetJS(); const today = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10).split('-').reverse().join('/');
    const aoa = [COLS.map((c) => c[0]),
      ['Phiếu chi', 'Khoản chung', today, 'Quảng cáo', 'Nạp tiền quảng cáo Shopee', 2000000, '', 'Shopee Ads', '', ''],
      ['Phiếu chi', 'Khoản chung', today, 'Mua gói', 'Gói Freeship Xtra / Voucher Xtra', 500000, '', 'Shopee', '', ''],
      ['Phiếu chi', 'Khoản chung', today, 'Lương nhân viên', 'Lương tháng', 8000000, '', '', '', ''],
      ['Phiếu thu', 'Khoản chung', today, 'Bán lẻ tại cửa hàng', 'Thu bán lẻ', 1500000, '', '', '', '']];
    const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [10, 22, 12, 18, 40, 14, 20, 22, 14, 30].map((w) => ({ wch: w }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Phieu thu chi'); XLSX.writeFile(wb, 'mau-phieu-thu-chi.xlsx');
  };
  host.querySelector('#lgImp').onclick = () => host.querySelector('#lgFile').click();
  host.querySelector('#lgFile').onchange = async (e) => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    try {
      const XLSX = await loadSheetJS();
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      const A = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
      const head = (A[0] || []).map((h) => String(h).toLowerCase().trim());
      const col = (...names) => head.findIndex((h) => names.some((n) => h.startsWith(n)));
      const ix = { type: col('loại', 'loai', 'type'), shop: col('shop'), date: col('ngày', 'ngay', 'date'), group: col('nhóm', 'nhom', 'group'), content: col('nội dung', 'noi dung', 'content'), amount: col('số tiền', 'so tien', 'amount'), payer: col('người trả', 'nguoi tra', 'nguồn'), payee: col('người chi', 'người nhận', 'nguoi chi', 'nguoi nhan'), voucher: col('mã chứng từ', 'ma chung tu', 'chứng từ'), note: col('ghi chú', 'ghi chu', 'note') };
      if (ix.date < 0 || ix.amount < 0) throw new Error(T('File cần có cột "Ngày" và "Số tiền" (tải "Excel thu" để lấy file mẫu)'));
      const toISO = (v) => { if (v instanceof Date) return new Date(v.getTime() - v.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); if (typeof v === 'number') return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10); const m = String(v).trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return String(v).trim().slice(0, 10); };
      const shopId = (v) => { const x = String(v || '').trim().toLowerCase(); if (!x || x.startsWith('khoản chung') || x.startsWith('khoan chung')) return ''; return (shops.find((s) => s.name.toLowerCase() === x || s.name.toLowerCase().includes(x) || s.id === x) || {}).id || ''; };
      const rows = A.slice(1).filter((r) => r.some((c) => String(c).trim())).map((r) => ({ type: /thu/i.test(String(r[ix.type] ?? '')) ? 'thu' : /chi/i.test(String(r[ix.type] ?? '')) ? 'chi' : (Number(String(r[ix.amount]).replace(/[^\d-]/g, '')) < 0 ? 'chi' : 'thu'), shop: ix.shop >= 0 ? shopId(r[ix.shop]) : '', date: toISO(r[ix.date]), group: ix.group >= 0 ? r[ix.group] : '', content: ix.content >= 0 ? r[ix.content] : '', amount: String(r[ix.amount]).replace(/[^\d]/g, ''), payer: ix.payer >= 0 ? r[ix.payer] : '', payee: ix.payee >= 0 ? r[ix.payee] : '', voucher: ix.voucher >= 0 ? r[ix.voucher] : '', note: ix.note >= 0 ? r[ix.note] : '' }));
      if (!rows.length) throw new Error(T('File không có dòng nào'));
      const r = await api('/api/ledger/import', { method: 'POST', body: JSON.stringify({ rows }) });
      openModal({ title: T('Nhập Excel phiếu thu / chi'), body: `<p>✅ ${T('Đã nhập')} <b>${nf(r.ok)}</b> / ${nf(rows.length)} ${T('phiếu')}.</p>${r.dup ? `<p class="hint">${T('Bỏ qua')} ${nf(r.dup)} ${T('dòng trùng với phiếu đã có.')}</p>` : ''}${r.errors?.length ? `<div class="md-err"><ul>${r.errors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}`, actions: [{ label: T('Đóng'), cls: 'ghost', onClick: (_, c) => c() }] });
      load(); onChange();
    } catch (err) { toast('⚠️ ' + err.message); }
  };
  async function load() {
    const d = await api('/api/ledger?' + new URLSearchParams(F)); last = d; fillGroups();
    host.querySelectorAll('#lgType [data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === F.type));
    host.querySelector('#lgTot').innerHTML = `${T('Thu')} <b>${vnd(d.thu)}</b> · ${T('Chi')} <b>${vnd(d.chi)}</b> · ${T('Chênh lệch')} <b class="${d.diff >= 0 ? 'up' : 'down'}">${vnd(d.diff)}</b>`;
    host.querySelector('#lgTbl').innerHTML = d.rows.length ? `<table class="t"><thead><tr><th>Ngày</th><th>Loại</th><th>Shop</th><th>Nhóm</th><th>Nội dung</th><th class="r">Số tiền</th><th>Người trả / nhận</th><th>Mã CT</th><th>Ghi chú</th><th></th></tr></thead><tbody>
      ${d.rows.map((r) => `<tr><td>${fmtD(r.date)}</td><td><span class="tag ${r.type === 'thu' ? 'g' : 'r'}">${r.type === 'thu' ? T('Thu') : T('Chi')}</span></td><td data-no-i18n>${esc(shopName(r.shop))}</td><td data-no-i18n>${esc(r.group)}${r.type === 'chi' && /qu[aả]ng\s*c[aá]o|\bads?\b|marketing|facebook|tiktok/i.test(r.group) ? ` <span class="kbadge">${T('QC')}</span>` : ''}</td><td data-no-i18n>${esc(r.content)}</td><td class="r num"><b class="${r.type === 'thu' ? 'up' : 'down'}">${r.type === 'thu' ? '+' : '−'}${vnd(r.amount)}</b></td><td data-no-i18n>${esc(r.type === 'thu' ? r.payer : r.payee || r.payer)}</td><td data-no-i18n>${esc(r.voucher)}</td><td data-no-i18n class="muted">${esc(r.note)}</td><td class="nowrap"><button class="btn ghost sm" data-ed="${r.id}" title="${T('Sửa')}">✏️</button> <button class="btn ghost sm" data-del="${r.id}" title="${T('Xóa')}">🗑</button></td></tr>`).join('')}
      </tbody></table>` : `<div class="empty">${T('Chưa có phiếu nào trong tháng này. Bấm "+ Phiếu thu" hoặc "+ Phiếu chi" để thêm.')}</div>`;
  }
  load();
}

// ================= ĐỐI SOÁT SHOPEE (đọc file Excel) =================
// File đối soát Shopee: 2 dòng tiêu đề ("Phí và thuế" có 10 cột con). Đọc trong trình duyệt,
// lưu các file đã nhập ở localStorage của trình duyệt này.
function loadSheetJS() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  return new Promise((ok, fail) => { const sc = document.createElement('script'); sc.src = '/vendor/sheetjs/xlsx.full.min.js'; sc.onload = () => ok(window.XLSX); sc.onerror = () => fail(new Error('Không tải được thư viện đọc Excel')); document.head.appendChild(sc); });
}
const RECON_KEY = 'pwh_recon_files';
const reconStore = {
  list() { try { return JSON.parse(localStorage.getItem(RECON_KEY) || '[]'); } catch { return S.reconMem || []; } },
  save(arr) { S.reconMem = arr; try { localStorage.setItem(RECON_KEY, JSON.stringify(arr)); return true; } catch { return false; } },
};
function parseRecon(XLSX, buf, fileName) {
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  // Giữ đủ chữ số cho số rất dài (mã giao dịch 18 số) – đọc thẳng giá trị gốc trong file
  try {
    const cfb = XLSX.CFB.read(new Uint8Array(buf), { type: 'array' });
    const k = cfb.FullPaths.findIndex((fp) => /xl\/worksheets\/sheet1\.xml$/.test(fp));
    const ent = k >= 0 ? cfb.FileIndex[k] : null;
    if (ent) {
      const xml = new TextDecoder().decode(ent.content);
      for (const m of xml.matchAll(/<c r="([A-Z]+\d+)"[^>]*?>(?:<f[^>]*>[^<]*<\/f>)?<v>(-?\d{16,})<\/v>/g)) if (ws[m[1]]) ws[m[1]] = { t: 's', v: m[2], w: m[2] };
    }
  } catch { /* không đọc được thì dùng giá trị thường */ }
  const A = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false });
  const hi = A.findIndex((r) => r && r.some((v) => String(v ?? '').trim() === 'Mã đơn hàng'));
  if (hi < 0) throw new Error('Không thấy cột "Mã đơn hàng". Hãy dùng file đối soát xuất từ Shopee.');
  const h1 = A[hi] || [], h2 = A[hi + 1] || [];
  const hasSub = !h2[0] && h2.some((v) => typeof v === 'string' && v.trim());
  const body = A.slice(hi + (hasSub ? 2 : 1)).filter((r) => r && r[h1.indexOf('Mã đơn hàng')] != null && String(r[h1.indexOf('Mã đơn hàng')]).trim());
  const width = Math.max(h1.length, h2.length, ...body.map((r) => r.length));
  const columns = []; let group = null;
  for (let i = 0; i < width; i++) {
    const top = h1[i] != null ? String(h1[i]).trim() : '', sub = hasSub && h2[i] != null ? String(h2[i]).trim() : '';
    if (top && sub) { group = top; columns.push({ i, name: sub, group }); }
    else if (!top && sub && group) columns.push({ i, name: sub, group });
    else if (top) { group = null; columns.push({ i, name: top, group: null }); }
    else if (body.some((r) => r[i] != null && r[i] !== '')) { group = null; columns.push({ i, name: 'Ghi chú', group: null }); }
  }
  const idx = (n) => columns.find((c) => c.name === n)?.i;
  if (idx('Doanh thu thực tế') == null || idx('Sàn trả') == null) throw new Error('File thiếu cột "Doanh thu thực tế" hoặc "Sàn trả".');
  const rows = body.map((r) => columns.map((c) => (r[c.i] === undefined ? null : r[c.i])));
  return { name: fileName, importedAt: Date.now(), columns: columns.map(({ name, group }) => ({ name, group })), rows };
}

async function pageRecon(el) {
  el.innerHTML = `
    <section class="card pnl-head">
      <div class="grow"><h2>🧾 Đối soát Shopee</h2><p class="hint" style="margin:0" id="rInfo">Đang tải…</p></div>
      <div class="row">
        <select id="rFile" style="max-width:340px"></select>
        <span class="row" id="rLive" style="gap:6px"><select id="rRange"><option value="7">7 ngày qua</option><option value="30">30 ngày qua</option><option value="90">90 ngày qua</option><option value="month">Tháng này</option><option value="lastMonth">Tháng trước</option><option value="custom">Tùy chọn</option></select>
          <input type="date" id="rFrom" hidden><input type="date" id="rTo" hidden>
          <select id="rField"><option value="create">theo ngày tạo đơn</option><option value="paid">theo ngày tiền về</option></select>
          <button class="btn ghost sm" id="rRefresh" type="button" title="Cập nhật ngay">↻</button></span>
        <label class="btn y sm upl">📥 Tải file đối soát (.xlsx)<input type="file" id="rUp" accept=".xlsx,.xls" hidden /></label>
        <button class="btn ghost sm" id="rDel" title="Xóa file này khỏi trình duyệt">🗑</button>
      </div>
    </section>
    <div class="drop" id="rDrop">📂 Kéo thả file Excel đối soát Shopee vào đây (file xuất từ Shopee: <b>Doi_soat_Shopee_…xlsx</b>). File chỉ đọc trong trình duyệt của bạn, không gửi đi đâu.</div>
    <div class="ptiles" id="rTiles"></div>
    <section class="card">
      <div class="card-head">
        <div class="grow"><h2>Chi tiết đơn</h2><p class="hint" style="margin:0"><span class="legend-bad"></span> Dòng bôi đỏ: <b>Doanh thu thực tế</b> khác <b>Sàn trả</b>, cần kiểm tra. Đơn lệch luôn được đưa lên đầu bảng.</p></div>
      </div>
      <div class="row" style="margin-bottom:10px">
        <div class="tabs" id="rTabs"></div>
        <select id="rCarrier"></select>
        <input type="search" id="rQ" placeholder="Tìm mã đơn, mã vận đơn…" style="min-width:220px" />
        <label class="chk"><input type="checkbox" id="rZero" /> Hiện cột phí toàn 0</label>
        <span style="flex:1"></span>
        <button class="btn sm" id="rExport">⬇️ Xuất Excel dòng lệch</button>
      </div>
      <div class="pnl-wrap rec-wrap" id="rTbl"><div class="loading">Đang tải…</div></div>
    </section>`;
  let XLSX;
  try { XLSX = await loadSheetJS(); } catch (e) { $('#rInfo').textContent = '⚠️ ' + e.message; return; }
  let lsv = {}; try { lsv = JSON.parse(localStorage.getItem('pwh_recon_live') || '{}'); } catch (e) { /* bỏ qua */ }
  const st = { files: reconStore.list(), cur: 'live', tab: 'all', carrier: '', q: '', zero: false, range: lsv.range || '30', from: lsv.from || '', to: lsv.to || '', field: lsv.field || 'create', live: null };
  if (!st.files.length) {
    try {
      const buf = await fetch('/api/reconcile/sample').then((r) => { if (!r.ok) throw new Error(); return r.arrayBuffer(); });
      st.files = [parseRecon(XLSX, buf, 'Doi_soat_Shopee_01_12_2026-01_12_2026.xlsx')];
      reconStore.save(st.files);
    } catch { /* không có file mẫu */ }
  }
  const addFile = async (file) => {
    try {
      const f = parseRecon(XLSX, await file.arrayBuffer(), file.name);
      st.files = [f, ...st.files.filter((x) => x.name !== f.name)];
      st.cur = 0; st.tab = 'all';
      if (!reconStore.save(st.files)) toast('⚠️ Trình duyệt hết chỗ lưu, file chỉ xem được đến khi tải lại trang.');
      else toast(`✅ Đã đọc ${f.rows.length} đơn từ ${f.name}`);
      render();
    } catch (e) { toast('⚠️ ' + e.message); }
  };
  $('#rUp').onchange = (e) => { if (e.target.files[0]) addFile(e.target.files[0]); e.target.value = ''; };
  const drop = $('#rDrop');
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('on'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('on'); }));
  drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) addFile(f); });
  $('#rFile').onchange = (e) => { st.cur = e.target.value === 'live' ? 'live' : +e.target.value; st.tab = 'all'; st.carrier = ''; if (st.cur === 'live') loadLive(); else render(); };
  $('#rDel').onclick = () => { if (st.cur === 'live' || !st.files.length) return; st.files.splice(st.cur, 1); st.cur = 'live'; reconStore.save(st.files); loadLive(); };
  // ---- dữ liệu thời gian thật từ Shopee ----
  const saveLive = () => { try { localStorage.setItem('pwh_recon_live', JSON.stringify({ range: st.range, from: st.from, to: st.to, field: st.field })); } catch (e) { /* bỏ qua */ } };
  function liveRange() {
    const today = S.me.today || new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
    if (st.range === 'custom') return [st.from || addD(today, -29), st.to || today];
    if (st.range === 'month') return [today.slice(0, 8) + '01', today];
    if (st.range === 'lastMonth') { const r = rangePreset('lastMonth', today); return r; }
    return [addD(today, -(+st.range - 1)), today];
  }
  let liveBusy = false;
  async function loadLive(quiet) {
    if (liveBusy) return; liveBusy = true;
    try {
      const [f, t] = liveRange();
      if (!quiet) $('#rTbl').innerHTML = '<div class="loading">Đang lấy dữ liệu Shopee…</div>';
      st.live = await api('/api/recon/live?' + new URLSearchParams({ from: f, to: t, field: st.field }));
      if (st.cur === 'live') render();
    } catch (e) { toast('⚠️ ' + e.message); } finally { liveBusy = false; }
  }
  $('#rRange').value = st.range; $('#rField').value = st.field; $('#rFrom').value = st.from; $('#rTo').value = st.to;
  const showCustom = () => { const c = st.range === 'custom'; $('#rFrom').hidden = !c; $('#rTo').hidden = !c; };
  showCustom();
  $('#rRange').onchange = (e) => { st.range = e.target.value; if (st.range === 'custom') { const [f, t] = liveRange(); st.from = st.from || f; st.to = st.to || t; $('#rFrom').value = st.from; $('#rTo').value = st.to; } showCustom(); saveLive(); loadLive(); };
  $('#rFrom').onchange = (e) => { st.from = e.target.value; saveLive(); loadLive(); };
  $('#rTo').onchange = (e) => { st.to = e.target.value; saveLive(); loadLive(); };
  $('#rField').onchange = (e) => { st.field = e.target.value; saveLive(); loadLive(); };
  $('#rRefresh').onclick = () => loadLive();
  // tự cập nhật mỗi 2 phút khi đang xem dữ liệu Shopee
  const liveTimer = setInterval(() => { if (!document.getElementById('rTbl')) { clearInterval(liveTimer); return; } if (st.cur === 'live' && !document.hidden) loadLive(true); }, 120e3);
  $('#rTabs').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) { st.tab = b.dataset.t; draw(); } };
  $('#rCarrier').onchange = (e) => { st.carrier = e.target.value; draw(); };
  let tq; $('#rQ').oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { st.q = e.target.value.trim().toLowerCase(); draw(); }, 200); };
  $('#rZero').onchange = (e) => { st.zero = e.target.checked; draw(); };

  let F, C, K, rowsAll;
  const num = (v) => (typeof v === 'number' ? v : v == null || v === '' ? 0 : Number(String(v).replace(/[^\d.-]/g, '')) || 0);
  // file Excel: lệch khi thực tế ≠ sàn trả; dữ liệu Shopee: chỉ xét đơn đã về ví (đơn chưa về là đang chờ, không phải lệch)
  const isBad = (r) => (F && F.live ? String(r[K.status]).toUpperCase() === 'ĐÃ ĐỐI SOÁT' && Math.abs(num(r[K.actual]) - num(r[K.paid])) >= 1 : num(r[K.actual]) !== num(r[K.paid]));
  function render() {
    $('#rFile').innerHTML = `<option value="live">🔄 Shopee · thời gian thực</option>` + (st.files.length ? `<optgroup label="${T('File Excel đã tải')}">${st.files.map((f, i) => `<option value="${i}">📄 ${esc(f.name)}</option>`).join('')}</optgroup>` : '');
    $('#rFile').value = String(st.cur);
    $('#rLive').hidden = st.cur !== 'live'; $('#rDel').hidden = st.cur === 'live';
    if (st.cur === 'live' && !st.live) { loadLive(); return; }
    if (st.cur !== 'live' && !st.files[st.cur]) { st.cur = 'live'; render(); return; }
    F = st.cur === 'live' ? st.live : st.files[st.cur]; C = F.columns;
    const ix = (n) => C.findIndex((c) => c.name === n);
    K = { order: ix('Mã đơn hàng'), status: ix('Trạng thái'), carrier: ix('Đơn vị vận chuyển'), track: ix('Mã vận đơn'), total: ix('Tổng giá trị'), est: ix('Doanh thu ước tính'), actual: ix('Doanh thu thực tế'), paid: ix('Sàn trả'), tx: ix('Mã giao dịch') };
    rowsAll = F.rows;
    const created = K.order >= 0 ? [...new Set(rowsAll.map((r) => r[ix('Ngày tạo')]).filter(Boolean))] : [];
    const at = new Date(F.importedAt).toLocaleString(LOC, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
    $('#rInfo').innerHTML = F.live
      ? `${nf(rowsAll.length)} ${T('đơn')} · ${F.field === 'paid' ? T('tiền về') : T('tạo')} ${fmtD(F.from)} – ${fmtD(F.to)} · ${nf(F.real)} ${T('đơn có phí thật')} · ${F.connected ? `${T('cập nhật lúc')} ${at} (${T('tự làm mới 2 phút/lần')})` : T('dữ liệu mẫu, chưa nối Shopee')}`
      : `${rowsAll.length} đơn · ${created.length ? 'ngày tạo ' + esc(created.slice(0, 3).join(', ')) + (created.length > 3 ? '…' : '') + ' · ' : ''}nhập lúc ${at}`;
    const carriers = [...new Set(rowsAll.map((r) => r[K.carrier]).filter(Boolean))].sort();
    $('#rCarrier').innerHTML = `<option value="">Tất cả đơn vị vận chuyển</option>${carriers.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}`;
    $('#rCarrier').value = st.carrier;
    const sum = (k) => rowsAll.reduce((a, r) => a + num(r[k]), 0);
    const feeCols = C.map((c, i) => (c.group ? i : -1)).filter((i) => i >= 0);
    const fees = rowsAll.reduce((a, r) => a + feeCols.reduce((b, i) => b + num(r[i]), 0), 0);
    const bad = rowsAll.filter(isBad), done = rowsAll.filter((r) => String(r[K.status] || '').toUpperCase() === 'ĐÃ ĐỐI SOÁT').length;
    const diff = sum(K.paid) - sum(K.actual), total = sum(K.total);
    $('#rTiles').innerHTML = [
      ['Tổng đơn', nf(rowsAll.length), `${nf(done)} đã đối soát · ${nf(rowsAll.length - done)} chưa`, ''],
      ['Tổng giá trị', vnd(total), F.live ? T('Tiền hàng của các đơn') : 'Theo cột "Tổng giá trị"', ''],
      ['Phí và thuế', vnd(fees), total ? `${pct(Math.abs(fees) / total)} tổng giá trị` : '', ''],
      ['Doanh thu thực tế', vnd(sum(K.actual)), K.est >= 0 ? `Ước tính ${vnd(sum(K.est))}` : '', ''],
      ['Sàn trả', vnd(sum(K.paid)), F.live ? `${T('Đã về ví')} · ${T('còn chờ')} ${vnd(rowsAll.filter((r) => String(r[K.status]).toUpperCase() !== 'ĐÃ ĐỐI SOÁT').reduce((a, r) => a + num(r[K.actual]), 0))}` : 'Tiền Shopee đã trả', ''],
      F.live ? (() => { const dd = bad.reduce((a, r) => a + num(r[K.paid]) - num(r[K.actual]), 0); return ['Chênh lệch', vnd(dd), T('Sàn trả − Doanh thu thực tế (đơn đã về ví)'), dd ? 'bad' : 'good']; })() : ['Chênh lệch', vnd(diff), 'Sàn trả − Doanh thu thực tế', diff ? 'bad' : 'good'],
      ['Đơn lệch', nf(bad.length), bad.length ? 'Bấm để xem các đơn lệch' : 'Khớp hết 🎉', bad.length ? 'bad click' : 'good'],
    ].map(([t, v, d, cls]) => `<div class="ptile ${cls}" ${cls.includes('click') ? 'data-goto="bad"' : ''}><div class="t">${t}</div><div class="v num">${v}</div><div class="d">${d}</div></div>`).join('');
    const tile = $('#rTiles [data-goto]'); if (tile) tile.onclick = () => { st.tab = 'bad'; draw(); $('#rTbl').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    draw();
  }
  function filtered() {
    let r = rowsAll.map((row, i) => ({ row, i, bad: isBad(row) }));
    const pending = (x) => String(x.row[K.status] || '').toUpperCase() !== 'ĐÃ ĐỐI SOÁT';
    if (st.tab === 'bad') r = r.filter((x) => x.bad); else if (st.tab === 'pending') r = r.filter(pending); else if (st.tab === 'done') r = r.filter((x) => !pending(x));
    if (st.carrier) r = r.filter((x) => x.row[K.carrier] === st.carrier);
    if (st.q) r = r.filter((x) => [K.order, K.track, K.tx].some((k) => k >= 0 && String(x.row[k] ?? '').toLowerCase().includes(st.q)));
    return r.sort((a, b) => (b.bad - a.bad) || a.i - b.i);
  }
  function draw() {
    const all = rowsAll.length, nb = rowsAll.filter(isBad).length;
    const np = rowsAll.filter((r) => String(r[K.status] || '').toUpperCase() !== 'ĐÃ ĐỐI SOÁT').length;
    $('#rTabs').innerHTML = [['all', 'Tất cả', all], ['bad', 'Lệch', nb], ['pending', 'Chưa đối soát', np], ['done', 'Đã đối soát', all - np]]
      .map(([k, l, n]) => `<button data-t="${k}" class="${st.tab === k ? 'on' : ''} ${k === 'bad' && n ? 'warn' : ''}">${l}<span class="c">${nf(n)}</span></button>`).join('');
    const R = filtered();
    // ẩn cột phí toàn 0 (trừ khi bật)
    const show = C.map((c, i) => st.zero || !c.group || rowsAll.some((r) => num(r[i]) !== 0));
    const vis0 = C.map((c, i) => ({ ...c, i })).filter((c) => show[c.i]);
    // 2 cột cần soi (Doanh thu thực tế, Sàn trả) + cột Lệch ghim ở mép phải
    const vis = [...vis0.filter((c) => c.i !== K.actual && c.i !== K.paid), vis0.find((c) => c.i === K.actual), vis0.find((c) => c.i === K.paid)].filter(Boolean);
    const moneyCol = (c) => c.i >= K.total && c.i !== K.tx && c.name !== 'Ghi chú';
    const head1 = [], head2 = [];
    for (let j = 0; j < vis.length; j++) {
      const c = vis[j];
      if (c.group) { if (j === 0 || vis[j - 1].group !== c.group) { const span = vis.filter((x) => x.group === c.group).length; head1.push(`<th colspan="${span}" class="grp">${esc(c.group)}</th>`); } head2.push(`<th class="r sub">${esc(c.name)}</th>`); }
      else head1.push(`<th rowspan="2" class="${c.i === K.order ? 'sticky' : ''} ${moneyCol(c) ? 'r' : ''} ${c.i === K.actual ? 'key sr1' : c.i === K.paid ? 'key sr2' : ''}">${esc(c.name)}</th>`);
      if (c.i === K.paid) head1.push('<th rowspan="2" class="r key sr3">Lệch<br><small>(Sàn trả − Thực tế)</small></th>');
    }
    const cell = (c, v, bad) => {
      if (c.i === K.status) { const ok = String(v || '').toUpperCase() === 'ĐÃ ĐỐI SOÁT'; return `<td><span class="tag ${ok ? 'g' : 'y'}">${esc(v ?? '')}</span></td>`; }
      if (c.i === K.order) return `<td class="sticky"><b>${bad ? '⚠️ ' : ''}${esc(v ?? '')}</b></td>`;
      if (c.i === K.tx) return `<td class="num muted">${v == null ? '–' : esc(String(v))}</td>`;
      if (moneyCol(c) && (typeof v === 'number' || v == null)) { const n = num(v); const pin = c.i === K.actual ? 'sr1' : c.i === K.paid ? 'sr2' : ''; const cls = pin && bad ? 'hot' : ''; return `<td class="r num ${pin} ${cls} ${n < 0 ? 'neg' : ''}">${n === 0 && c.group ? '–' : vnd(n)}</td>`; }
      return `<td>${v == null ? '–' : esc(String(v))}</td>`;
    };
    $('#rTbl').innerHTML = R.length ? `<table class="pnl rec"><thead><tr>${head1.join('')}</tr><tr>${head2.join('')}</tr></thead><tbody>
      ${R.map(({ row, bad }) => `<tr class="${bad ? 'bad' : ''}">${vis.map((c) => cell(c, row[c.i], bad) + (c.i === K.paid ? (() => { const zero = !num(row[K.paid]) && num(row[K.actual]) !== 0; return `<td class="r num sr3 ${bad ? 'hot' : zero ? 'x0' : 'ok0'}">${bad ? `<span class="xr">✗</span> ${vnd(num(row[K.paid]) - num(row[K.actual]))}` : zero ? `<span class="xr">✗</span> <small>${T('sàn chưa trả')}</small>` : '✓'}</td>`; })() : '')).join('')}</tr>`).join('')}
      </tbody></table>` : '<div class="empty">Không có đơn nào khớp bộ lọc 🐾</div>';
    const tr1 = $('#rTbl thead tr'); if (tr1) document.querySelectorAll('#rTbl thead tr:nth-child(2) th').forEach((th) => { th.style.top = tr1.offsetHeight + 'px'; });
  }
  $('#rExport').onclick = () => {
    if (!F) return;
    const bad = rowsAll.filter(isBad);
    if (!bad.length) { toast('✅ Không có đơn lệch để xuất'); return; }
    const head = [...C.map((c) => (c.group ? `${c.group} - ${c.name}` : c.name)), 'Lệch (Sàn trả − Thực tế)'];
    const aoa = [head, ...bad.map((r) => [...r.map((v, i) => (i === K.tx && v != null ? String(v) : v)), num(r[K.paid]) - num(r[K.actual])])];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Don lech');
    XLSX.writeFile(wb, 'Don_lech_' + (F.live ? `Shopee_${F.from}_${F.to}` : F.name.replace(/\.xlsx?$/i, '')) + '.xlsx');
  };
  render();
}

// ================= KẾT NỐI SHOPEE =================
function sampleNote() { return S.me && !S.me.sample ? '<div class="banner">🧪 Trang này vẫn dùng <b>dữ liệu mẫu</b> (Shopee chưa có API cho phần này hoặc chưa được nối). Các trang đơn hàng, quảng cáo, kho, lợi nhuận đã dùng số thật.</div>' : ''; }
// ---------- 📨 CSKH qua Telegram ----------
async function tgCard(box) {
  if (!box) return;
  clearTimeout(box._t);
  let d; try { d = await api('/api/telegram'); } catch (e) { d = { error: e.message }; }
  if (!document.body.contains(box)) return;
  const head = '<h2>📨 CSKH qua Telegram</h2><p class="hint">Khách nhắn tin hoặc đánh giá trên Shopee → bot báo vào <b>nhóm Telegram</b> kèm câu trả lời AI soạn sẵn. Người trong nhóm chỉ cần bấm <b>✅ Gửi</b>, hoặc <b>✏️ Sửa</b> rồi gửi. Chủ nhóm thêm ai vào nhóm là người đó cùng xử lý được.</p>';
  if (d.error) { box.innerHTML = head + `<div class="banner">⚠️ ${esc(d.error)}</div>`; return; }
  const bot = d.bot ? '@' + d.bot.username : '';
  if (!d.configured) {
    box.innerHTML = head + `<ol class="steps">
      <li>Mở Telegram, tìm <b>@BotFather</b> → gõ <code>/newbot</code> → đặt tên (VD <i>PWH CSKH</i>) và username kết thúc bằng <code>bot</code>.</li>
      <li>BotFather gửi lại một <b>token</b> dạng <code>123456:ABC…</code>. Giữ kín token này.</li>
      <li>Render → service <b>pwh-phong-tmdt</b> → <b>Environment</b> → thêm <code>TELEGRAM_BOT_TOKEN</code> = token vừa nhận → <b>Save, rebuild and deploy</b>.</li>
      <li>Quay lại trang này để lấy mã kết nối nhóm.</li></ol>`;
    return;
  }
  if (!d.linked) {
    const cmd = d.code ? `/ketnoi@${d.bot ? d.bot.username : 'bot'} ${d.code}` : '';
    box.innerHTML = head + `${d.mode ? '' : `<div class="banner">⚠️ Bot chưa chạy: ${esc(d.error || 'token sai hoặc không gọi được Telegram')}</div>`}
      <ol class="steps">
        <li>Tạo một <b>nhóm Telegram</b> (VD <i>CSKH Pet's Warehouse</i>), thêm bot <b>${esc(bot || 'của bạn')}</b> vào nhóm.</li>
        <li>Bấm <b>Lấy mã kết nối</b> rồi dán lệnh dưới đây vào nhóm (mã dùng trong 30 phút).</li>
        <li>Bot trả lời <i>“Đã kết nối nhóm”</i> là xong. Sau đó chủ nhóm thêm người khác vào nhóm như bình thường.</li></ol>
      <div class="row" style="gap:10px;align-items:center">${cmd ? `<code style="font-size:16px;padding:8px 12px">${esc(cmd)}</code><button class="btn y sm" data-copy="${esc(cmd)}">Chép lệnh</button><span class="hint" style="margin:0">còn ${Math.ceil(d.codeLeft / 60e3)} phút</span>` : ''}
        <button class="btn ${cmd ? 'ghost' : 'y'} sm" id="tgCode">${cmd ? 'Lấy mã mới' : '🔑 Lấy mã kết nối'}</button></div>`;
    box.querySelectorAll('[data-copy]').forEach((b) => { b.onclick = () => { navigator.clipboard?.writeText(b.dataset.copy); toast('📋 Đã chép lệnh, dán vào nhóm Telegram'); }; });
    $('#tgCode').onclick = async () => { await post('/api/telegram/code', {}); tgCard(box); };
    if (cmd) box._t = setTimeout(() => tgCard(box), 4000); // chờ nhóm gõ lệnh
    return;
  }
  const L = d.linked; const st = d.settings;
  box.innerHTML = head + `
    ${!d.live ? '<div class="banner">🧪 Chưa nối Shopee nên chưa có tin thật để báo.</div>' : ''}
    ${d.live && !d.chatAllowed ? '<div class="banner">⚠️ App chưa có quyền Seller Chat: chỉ báo được đánh giá, chưa báo được tin nhắn.</div>' : ''}
    ${d.error ? `<div class="banner">⚠️ ${esc(d.error)}</div>` : ''}
    <div class="row" style="gap:16px;flex-wrap:wrap;align-items:center">
      <span class="tag g">Đã kết nối</span><span>Nhóm <b data-no-i18n>${esc(L.title || '—')}</b> · bot <b>${esc(bot)}</b>${L.by ? ` · kết nối bởi <span data-no-i18n>${esc(L.by)}</span>` : ''}</span>
      <span class="hint" style="margin:0">Đang chờ xử lý: <b>${nf(d.open)}</b> · đã gửi 24 giờ: <b>${nf(d.sent24)}</b></span>
    </div>
    <div class="row" style="gap:18px;flex-wrap:wrap;align-items:center;margin-top:12px">
      <label class="chk" style="color:var(--ink)"><input type="checkbox" id="tgChats" ${st.chats ? 'checked' : ''}> Báo tin nhắn mới</label>
      <label class="chk" style="color:var(--ink)">Báo đánh giá mới <select id="tgRv"><option value="all">Tất cả</option><option value="bad">Chỉ 1–3 sao</option><option value="off">Không báo</option></select></label>
      <button class="btn ghost sm" id="tgTest">📨 Gửi thử vào nhóm</button>
      <button class="btn ghost sm" id="tgOff">Ngắt kết nối</button>
    </div>
    <div class="row" style="gap:18px;flex-wrap:wrap;align-items:center;margin-top:12px">
      <label class="chk" style="color:var(--ink)">⏰ Nhắc lại sau <input type="number" id="tgRemind" min="0" max="1440" value="${st.remindMin}" style="width:64px"> phút chưa ai trả lời</label>
      <label class="chk" style="color:var(--ink)"><input type="checkbox" id="tgAuto" ${st.autoSend ? 'checked' : ''}> 🤖 Tự gửi câu soạn sẵn sau <input type="number" id="tgAutoMin" min="5" max="1440" value="${st.autoMin}" style="width:64px"> phút</label>
      <label class="chk" style="color:var(--ink)"><input type="checkbox" id="tgAutoRv" ${st.autoReviews ? 'checked' : ''}> Tự trả lời cả đánh giá</label>
      <label class="chk" style="color:var(--ink)"><input type="checkbox" id="tgSoe" ${st.sendOnEdit ? 'checked' : ''}> ✏️ Sửa xong tự gửi luôn</label>
    </div>
    <p class="hint" style="margin:12px 0 0">Trong nhóm: <code>/trangthai</code> xem số tin đang chờ · <code>/danhgia</code> đưa 10 đánh giá chưa trả lời cũ vào nhóm · <code>/huongdan</code>. Máy chủ Render gói Free ngủ khi không ai mở app, lúc đó bot chưa báo được tin mới.</p>`;
  $('#tgRv').value = st.reviews;
  $('#tgChats').onchange = async (e) => { await post('/api/telegram/settings', { chats: e.target.checked }); toast('✅ Đã lưu'); };
  $('#tgRv').onchange = async (e) => { await post('/api/telegram/settings', { reviews: e.target.value }); toast('✅ Đã lưu'); };
  const saveT = async (patch) => { await post('/api/telegram/settings', patch); toast('✅ Đã lưu'); };
  $('#tgRemind').onchange = (e) => saveT({ remindMin: Number(e.target.value) });
  $('#tgAutoMin').onchange = (e) => saveT({ autoMin: Number(e.target.value) });
  $('#tgAuto').onchange = (e) => saveT({ autoSend: e.target.checked });
  $('#tgAutoRv').onchange = (e) => saveT({ autoReviews: e.target.checked });
  $('#tgSoe').onchange = (e) => saveT({ sendOnEdit: e.target.checked });
  $('#tgTest').onclick = async () => { const r = await post('/api/telegram/test', {}); toast(r.error ? '⚠️ ' + r.error : '📨 Đã gửi tin thử vào nhóm'); };
  $('#tgOff').onclick = async () => { if (!confirm('Ngắt kết nối nhóm Telegram? Bot sẽ ngừng báo tin.')) return; await post('/api/telegram/unlink', {}); tgCard(box); };
}
async function pageConnect(el) {
  const qs = new URLSearchParams((location.hash.split('?')[1]) || '');
  if (qs.get('ok')) toast('✅ Đã kết nối shop ' + qs.get('ok') + '. Đang tải đơn từ đầu năm…');
  if (qs.get('e') === 'noconfig') toast('⚠️ Chưa có SHOPEE_PARTNER_ID / SHOPEE_PARTNER_KEY trên Render.');
  else if (qs.get('e')) toast('⚠️ ' + qs.get('e'));
  if (qs.toString()) history.replaceState(null, '', '#/connect');
  el.innerHTML = '<div class="loading">Đang tải…</div>';
  let timer = null;
  const fmt = (t) => (t ? new Date(t).toLocaleString(LOC, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '–');
  async function load() {
    const d = await api('/api/shopee/status');
    if (!document.body.contains(el) || !location.hash.startsWith('#/connect')) { clearInterval(timer); return; }
    const cb = `${location.origin}/shopee/callback`;
    const steps = `
      <ol class="steps">
        <li>Vào <b>open.shopee.com</b> → đăng ký tài khoản nhà phát triển (loại <b>Seller</b>).</li>
        <li><b>App List → Create App</b>, loại <b>Seller In House System</b>, API <b>v2</b>.</li>
        <li>Điền <b>Redirect URL Domain</b>: <code>${esc(location.origin)}</code> <button class="btn ghost sm" data-copy="${esc(location.origin)}">Chép</button></li>
        <li><b>IP Whitelist</b> (nếu Shopee yêu cầu): lấy IP ở Render → service <b>pwh-phong-tmdt</b> → <b>Connect</b> → <b>Outbound</b>.</li>
        <li>Shopee duyệt xong → lấy <b>Partner ID</b> và <b>Partner Key</b> trong trang App.</li>
        <li>Render → <b>Environment</b>: thêm <code>SHOPEE_PARTNER_ID</code>, <code>SHOPEE_PARTNER_KEY</code> (dùng key sandbox thì thêm <code>SHOPEE_ENV</code> = <code>test</code>) → <b>Save, rebuild and deploy</b>.</li>
        <li>Quay lại trang này, bấm <b>➕ Kết nối shop Shopee</b>, đăng nhập tài khoản từng shop và đồng ý.</li>
      </ol>`;
    el.innerHTML = `
      <section class="card pnl-head">
        <div class="grow"><h2>🔗 Kết nối Shopee Open Platform</h2>
          <p class="hint" style="margin:0">${d.configured ? `Partner ID <b>${esc(d.partnerId)}</b> · môi trường <span class="tag ${d.env === 'live' ? 'g' : 'y'}">${d.env === 'live' ? 'LIVE (thật)' : 'SANDBOX (thử)'}</span> · máy chủ <code>${esc((d.host || '').replace('https://', ''))}</code>${d.keyInfo ? ` · Partner Key ${d.keyInfo.length} ký tự` : ''}${d.keyInfo?.masked ? ' <span class="tag r">⚠️ Key đang là dấu *, hãy bấm biểu tượng con mắt trên Shopee rồi chép lại</span>' : ''}` : 'Chưa có Partner ID / Partner Key trên Render'}
          · lưu trữ: ${d.storage === 'postgres' ? '<span class="tag g">Postgres (bền)</span>' : '<span class="tag y">file tạm</span>'}</p></div>
        <div class="row">
          <a class="btn y ${d.configured ? '' : 'disabled'}" href="${d.configured ? '/shopee/connect' : '#/connect'}" id="cGo">➕ Kết nối shop Shopee</a>
          <button class="btn ghost sm" id="cSync" ${d.shops.length ? '' : 'disabled'}>${d.busy ? '⏳ Đang đồng bộ…' : '🔄 Đồng bộ ngay'}</button>
        </div>
      </section>
      ${d.storage !== 'postgres' && d.shops.length ? '<div class="banner">⚠️ Đang lưu token và đơn hàng vào <b>file tạm</b>. Trên Render gói Free, dữ liệu này mất khi app khởi động lại và phải bấm kết nối lại. Nên tạo <b>Render Postgres</b> rồi thêm biến <code>DATABASE_URL</code>.</div>' : ''}
      ${!d.configured ? `<section class="card"><h2>📝 Các bước để kết nối</h2><p class="hint">Làm một lần. Sau đó app tự đồng bộ đơn mỗi 10 phút, tồn kho, quảng cáo và tiền về mỗi giờ.</p>${steps}</section>` : ''}
      <section class="card">
        <h2>🛍️ Shop đã kết nối</h2>
        ${d.shops.length ? `<div class="tbl-wrap"><table class="t"><thead><tr><th>Shop</th><th>Trạng thái</th><th class="r">Đơn đã tải</th><th class="r">Mã SKU</th><th class="r">Ngày có ads</th><th class="r">Đơn có tiền về</th><th>Đồng bộ lần cuối</th><th>Token hết hạn</th><th></th></tr></thead><tbody>
          ${d.shops.map((x) => `<tr><td><span class="badge-sp">Shopee</span> <b>${esc(x.name || x.shop_id)}</b><div class="sku">shop_id ${esc(x.shop_id)}${x.region ? ' · ' + esc(x.region) : ''}</div></td>
            <td>${x.needReauth ? '<span class="tag r">Cần kết nối lại</span>' : x.error ? `<span class="tag r" title="${esc(x.error)}">Lỗi: ${esc(x.error.slice(0, 40))}</span>` : x.backfill && !x.backfill.done ? `<span class="tag y">⏳ Đang tải đơn cũ (${nf(x.backfill.loaded || 0)})</span>` : d.current === x.shop_id ? '<span class="tag p">⏳ Đang đồng bộ</span>' : '<span class="tag g">✓ Đang chạy</span>'}</td>
            <td class="r num">${nf(x.orders)}</td><td class="r num">${nf(x.skus)}</td><td class="r num">${nf(x.adsDays)}</td><td class="r num">${nf(x.escrow)}</td>
            <td class="num">${fmt(x.last_sync)}</td><td class="num">${fmt(x.token_expire_at)}</td>
            <td style="white-space:nowrap"><button class="btn ghost sm" data-sync="${esc(x.shop_id)}">🔄</button> <button class="btn ghost sm" data-off="${esc(x.shop_id)}" title="Ngắt kết nối và xóa dữ liệu đã tải của shop này">Ngắt</button></td></tr>`).join('')}
        </tbody></table></div>` : `<div class="empty">Chưa có shop nào. ${d.configured ? 'Bấm <b>➕ Kết nối shop Shopee</b> ở trên.' : 'Làm theo các bước ở trên để lấy Partner ID / Key.'}</div>`}
      </section>
      <section class="card" id="tgCard"><h2>📨 CSKH qua Telegram</h2><div class="loading">Đang tải…</div></section>
      <section class="card">
        <h2>💰 Giá vốn</h2>
        <p class="hint">Shopee không có giá vốn. Lãi gộp và lãi ròng được tính bằng tỉ lệ giá vốn mặc định dưới đây, cho tới khi có giá vốn từng mã.</p>
        <div class="row"><label class="chk" style="color:var(--ink)">Giá vốn mặc định = <input type="number" id="cRatio" min="0" max="99" step="1" value="${Math.round((d.settings.costRatio ?? 0.65) * 100)}" style="width:70px" /> % giá bán</label><button class="btn sm" id="cSave">Lưu</button>
        <span class="hint" style="margin:0">${Object.keys(d.settings.costs || {}).length} mã đã có giá vốn riêng</span></div>
      </section>
      ${d.configured ? `<section class="card"><h2>📝 Các bước (để tham khảo)</h2>${steps}</section>` : ''}
      <section class="card"><h2>📜 Nhật ký đồng bộ</h2>
        ${d.log.length ? `<div class="tbl-wrap" style="max-height:320px"><table class="t"><tbody>${d.log.map((l) => `<tr><td class="num" style="width:120px">${fmt(l.ts)}</td><td style="width:110px" class="sku">${esc(l.shop || '')}</td><td>${l.level === 'error' ? '❌ ' : l.level === 'warn' ? '⚠️ ' : ''}${esc(l.msg)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Chưa có hoạt động 🐾</div>'}
      </section>`;
    el.querySelectorAll('[data-copy]').forEach((b) => { b.onclick = () => { navigator.clipboard?.writeText(b.dataset.copy); toast('📋 Đã chép ' + b.dataset.copy); }; });
    tgCard($('#tgCard'));
    $('#cSync').onclick = async () => { await post('/api/shopee/sync', {}); toast('🔄 Đang đồng bộ…'); setTimeout(load, 1500); };
    el.querySelectorAll('[data-sync]').forEach((b) => { b.onclick = async () => { await post('/api/shopee/sync', { shopId: b.dataset.sync }); toast('🔄 Đang đồng bộ shop ' + b.dataset.sync); setTimeout(load, 1500); }; });
    el.querySelectorAll('[data-off]').forEach((b) => { b.onclick = async () => { if (!confirm('Ngắt kết nối và xóa dữ liệu đã tải của shop này?')) return; await post('/api/shopee/disconnect', { shopId: b.dataset.off }); S.me = { ...S.me, ...(await api('/api/me')) }; load(); }; });
    $('#cSave').onclick = async () => { const v = Number($('#cRatio').value); if (!(v >= 0 && v < 100)) { toast('⚠️ Nhập từ 0 đến 99'); return; } await post('/api/shopee/settings', { costRatio: v / 100 }); toast('✅ Đã lưu giá vốn mặc định ' + v + '%'); };
    const busy = d.busy || d.shops.some((x) => x.backfill && !x.backfill.done);
    clearInterval(timer); if (busy) timer = setInterval(load, 5000);
  }
  load();
}

// ================= TOAST =================
// ---------- 🌐 Dịch thuật ----------
const TR_KEY = 'pwh-dich-history', TR_LIMIT = 50000, TR_CHUNK = 2500;
const TR_LBL = { auto: ['Văn bản gốc', 'Bản dịch'], vi: ['Mọi ngôn ngữ', 'Tiếng Việt'], en: ['Tiếng Việt', 'Tiếng Anh'], zh: ['Tiếng Việt', 'Tiếng Trung'] };
const TR_SPEECH = [['vi-VN', '🇻🇳 Tiếng Việt'], ['en-US', '🇬🇧 English'], ['zh-CN', '🇨🇳 中文'], ['ja-JP', '🇯🇵 日本語'], ['ko-KR', '🇰🇷 한국어'], ['th-TH', '🇹🇭 ไทย'], ['hi-IN', '🇮🇳 हिन्दी (Hindi)'], ['en-IN', '🇮🇳 English (India)']];
function trSplit(text) {
  const parts = []; let cur = '';
  const push = (s) => { if (cur && cur.length + s.length + 1 > TR_CHUNK) { parts.push(cur); cur = ''; } cur = cur ? cur + '\n' + s : s; };
  for (const para of text.split('\n')) {
    if (para.length <= TR_CHUNK) { push(para); continue; }
    let buf = '';
    for (const sen of para.split(/(?<=[.!?。！？…])\s+/)) {
      if (sen.length > TR_CHUNK) { if (buf) { push(buf); buf = ''; } for (let i = 0; i < sen.length; i += TR_CHUNK) push(sen.slice(i, i + TR_CHUNK)); continue; }
      if ((buf + ' ' + sen).length > TR_CHUNK) { push(buf); buf = sen; } else buf = buf ? buf + ' ' + sen : sen;
    }
    if (buf) push(buf);
  }
  if (cur) parts.push(cur);
  return parts;
}
function trImage(file) {
  // thu nhỏ ảnh (tối đa 1600px) rồi gửi dạng base64 để tiết kiệm dung lượng
  return new Promise((ok, fail) => {
    const url = URL.createObjectURL(file); const im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1600 / Math.max(im.width, im.height)); const c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok({ type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.88).split(',')[1], preview: c.toDataURL('image/jpeg', 0.6) });
    };
    im.onerror = () => { URL.revokeObjectURL(url); fail(new Error('Ảnh quá lớn hoặc không đọc được.')); };
    im.src = url;
  });
}
async function pageTranslate(el) {
  const speechLang = localStorage.getItem('pwh_tr_speech') || 'vi-VN';
  el.innerHTML = `
  <div class="tr-top" role="tablist"><button type="button" data-v="text" class="on">📝 Dịch văn bản</button><button type="button" data-v="conv">💬 Hội thoại song ngữ</button></div>
  <div class="card tr-conv" id="trConv" hidden>
    <div class="cv-rooms"><span class="cv-rl">🔗 ${T('Phòng')}</span><div id="cvRooms" class="cv-rlist"></div><button class="btn ghost sm" id="cvNewRoom" type="button">➕ ${T('Tạo phòng')}</button><button class="btn ghost sm" id="cvPwBtn" type="button" title="${T('Đặt / đổi / bỏ mật khẩu cho phòng đang mở')}">🔑 ${T('Mật khẩu phòng')}</button></div>
    <div class="cv-room"><span>📱 ${T('Máy này của')}</span><select id="cvRole" class="tr-sel"><option value="both">${T('Cả hai (1 máy)')}</option><option value="a"></option><option value="b"></option></select><span class="cv-sync" id="cvSync"></span></div>
    <div class="cv-set">
      <div class="cv-p a"><span class="cv-dot"></span><input id="cvNameA" maxlength="20" aria-label="Tên người 1" data-no-i18n><select id="cvLangA" class="tr-sel" aria-label="Ngôn ngữ người 1">${TR_SPEECH.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>
      <button class="tr-ic" id="cvSwapP" type="button" title="Đổi ngôn ngữ 2 bên" aria-label="Đổi ngôn ngữ 2 bên">⇄</button>
      <div class="cv-p b"><span class="cv-dot"></span><input id="cvNameB" maxlength="20" aria-label="Tên người 2" data-no-i18n><select id="cvLangB" class="tr-sel" aria-label="Ngôn ngữ người 2">${TR_SPEECH.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>
    </div>
    <div class="cv-log" id="cvLog" aria-live="polite"></div>
    <div class="tr-msg" id="cvMsg" role="status"></div>
    <div class="cv-mics"><button class="cv-mic a" id="cvMicA" type="button" aria-pressed="false">🎙️ <b id="cvMicAName" data-no-i18n></b><small id="cvMicALang"></small></button><button class="cv-mic b" id="cvMicB" type="button" aria-pressed="false">🎙️ <b id="cvMicBName" data-no-i18n></b><small id="cvMicBLang"></small></button></div>
    <div class="cv-in"><input id="cvTxt" data-no-i18n placeholder="${T('Hoặc gõ câu (tiếng nào trong 2 tiếng cũng được), Enter để dịch…')}" aria-label="Gõ câu cần dịch"><button class="btn" id="cvSend" type="button">Dịch</button></div>
    <div class="cv-tools"><label><input type="checkbox" id="cvSpeak"> 🔊 <span>Tự đọc to bản dịch</span></label><button class="tr-ic" id="cvBig" type="button">🔍 <span>Chữ to</span></button><button class="tr-ic" id="cvCopy" type="button">📋 <span id="cvCopyTxt">Chép hội thoại</span></button><button class="tr-ic" id="cvClear" type="button">🗑 <span>Xóa</span></button></div>
    <p class="tr-hint" style="margin:8px 16px 14px">Bấm nút của người đang nói, nói 1 câu, ngừng là tự dịch sang tiếng của người kia (và đọc to nếu bật 🔊). Gõ chữ thì app tự nhận ra là tiếng nào. <b>2 máy</b> (VD: bạn cầm điện thoại, sếp dùng laptop): mở trang này trên cả 2 máy, bấm vào <b>cùng một phòng</b> (hoặc ➕ Tạo phòng mới), mỗi máy chọn "Máy này của" người cầm máy, câu ai nói cũng hiện trên cả 2 máy và máy chỉ đọc to câu của người kia.</p>
  </div>
  <div class="card tr-box">
    <div class="tr-modes" role="radiogroup" aria-label="Chiều dịch">
      ${[['auto', 'Tự nhận diện'], ['vi', 'Mọi tiếng → Tiếng Việt'], ['en', 'Tiếng Việt → Tiếng Anh'], ['zh', 'Tiếng Việt → Tiếng Trung']].map(([v, t], i) => `<label><input type="radio" name="trmode" value="${v}" ${i ? '' : 'checked'}><span>${t}</span></label>`).join('')}
    </div>
    <div class="tr-panes">
      <div class="tr-pane">
        <div class="tr-ph"><span id="trFrom">Văn bản gốc</span><button class="tr-ic" id="trClear" type="button" title="Xoá nội dung" aria-label="Xoá nội dung">✕</button></div>
        <textarea id="trSrc" data-no-i18n placeholder="${T('Nhập hoặc dán chữ cần dịch… (dán được cả ảnh)')}" aria-label="Văn bản gốc"></textarea>
        <div class="tr-chip" id="trChip"><img id="trThumb" alt=""><span>Ảnh</span><button class="tr-ic" id="trRmImg" type="button" title="Bỏ ảnh" aria-label="Bỏ ảnh">✕</button></div>
        <div class="tr-bar">
          <label class="tr-ic" title="Dịch chữ trong ảnh">🖼️ <span>Ảnh</span><input type="file" id="trFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label>
          <button class="tr-ic tr-mic" id="trMic" type="button" aria-pressed="false">🎙️ <span id="trMicTxt">Nói</span></button>
          <select id="trSpeech" class="tr-sel" title="Ngôn ngữ nói" aria-label="Ngôn ngữ nói">${TR_SPEECH.map(([v, t]) => `<option value="${v}" ${v === speechLang ? 'selected' : ''}>${t}</option>`).join('')}</select>
          <span class="tr-count" id="trCount"></span>
          <button class="btn tr-go" id="trGo" type="button">Dịch</button>
        </div>
      </div>
      <div class="tr-pane tr-out-pane">
        <div class="tr-ph"><span id="trTo">Bản dịch</span><span class="tr-lang" id="trDet" data-no-i18n hidden></span></div>
        <div class="tr-msg" id="trMsg" role="status"></div>
        <div id="trOut" data-no-i18n aria-live="polite"></div>
        <div class="tr-bar">
          <button class="tr-ic" id="trCopy" type="button">📋 <span id="trCopyTxt">Sao chép</span></button>
          <button class="tr-ic" id="trSwap" type="button" title="Dịch ngược">⇄ <span>Dịch ngược</span></button>
        </div>
      </div>
    </div>
  </div>
  <p class="tr-hint">Mẹo: bấm "Nói" rồi nói, ngừng khoảng 1 giây là bản dịch tự hiện (máy tính: micro vẫn nghe tiếp, bấm lần nữa để tắt; điện thoại: mỗi lần bấm nói 1 câu). Nói không được thì bấm vào ô chữ và dùng nút 🎤 trên bàn phím điện thoại. Ctrl + Enter để dịch nhanh. Văn bản dài (tối đa 50.000 ký tự) được chia nhỏ và dịch lần lượt. Tên thương hiệu, số liệu và đơn vị được giữ nguyên.</p>
  <div class="card">
    <div class="card-head"><div class="grow"><h2>🕘 <span>Dịch gần đây</span></h2></div><button class="tbtn" id="trClrHist" type="button" hidden>Xoá lịch sử</button></div>
    <ul class="tr-hist" id="trHist"></ul>
    <p class="hint" id="trHistEmpty">Chưa có lượt dịch nào. Lịch sử chỉ lưu trên trình duyệt này.</p>
  </div>`;
  const $$ = (id) => el.querySelector('#' + id);
  const src = $$('trSrc'), out = $$('trOut'), go = $$('trGo'), msg = $$('trMsg'), det = $$('trDet');
  let img = null, busy = null, resume = null, lastSrc = '';
  const mode = () => el.querySelector('input[name=trmode]:checked').value;
  const labels = () => { const [a, b] = TR_LBL[mode()]; $$('trFrom').textContent = a; $$('trTo').textContent = b; };
  el.querySelectorAll('input[name=trmode]').forEach((r) => r.addEventListener('change', labels));
  const count = () => { const n = src.value.length; $$('trCount').textContent = `${n.toLocaleString(LOC)} / ${TR_LIMIT.toLocaleString(LOC)} ` + T('ký tự'); };
  src.addEventListener('input', () => { if (src.value.length > TR_LIMIT) src.value = src.value.slice(0, TR_LIMIT); count(); });
  const note = (t) => { msg.textContent = t ? T(t) : ''; msg.classList.toggle('on', !!t); };
  const showLang = (l) => { if (l && l.from) { det.textContent = `${l.from} → ${l.to}`; det.hidden = false; } };
  const reset = () => { go.disabled = false; go.textContent = T(resume ? 'Dịch tiếp' : 'Dịch'); };

  async function translate() {
    const text = src.value.trim();
    if (!text && !img) { src.focus(); return; }
    const my = busy = {}; lastSrc = text;
    note(''); go.disabled = true; go.textContent = T('Đang dịch…');
    const m = mode(); const chunks = text ? trSplit(text) : [''];
    let i = 0, done = '', lang = {};
    if (resume && resume.text === text && resume.mode === m && !img) ({ i, done, lang } = resume);
    else { det.hidden = true; out.textContent = ''; }
    resume = null;
    try {
      for (; i < chunks.length; i++) {
        if (busy !== my) return;
        if (chunks.length > 1) go.textContent = `${T('Đang dịch…')} ${i + 1}/${chunks.length}`;
        const body = { text: chunks[i], mode: m, ui: LOC === 'en-US' ? 'en' : 'vi' };
        if (img && i === 0) body.image = { type: img.type, data: img.data };
        if (i > 0 && lang.to) { body.target = lang.to; body.source = lang.from; }
        const r = await fetch('/api/translate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => ({ error: 'Mất kết nối tới máy chủ, thử lại nhé.' }));
        if (busy !== my) return;
        if (r.error) throw new Error(r.error);
        if (r.from && !lang.from) lang = { from: r.from, to: r.to };
        done = done ? done + '\n' + r.text : r.text;
        out.textContent = done; showLang(lang);
        if (r.truncated) note('Một phần bản dịch bị cắt bớt, hãy kiểm tra lại đoạn cuối.');
      }
      if (done) trSave({ src: (text || T('(ảnh)')).slice(0, 20000), out: done.slice(0, 20000), from: lang.from || '', to: lang.to || '', t: Date.now() });
      if (chunks.length > 1) note(LOC === 'en-US' ? `Finished translating ${chunks.length} parts.` : `Đã dịch xong ${chunks.length} phần.`);
    } catch (e) {
      if (text && !img) resume = { text, mode: m, i, done, lang };
      note(e.message + (chunks.length > 1 ? (LOC === 'en-US' ? ` Translated ${i}/${chunks.length} parts, click "Continue" to finish.` : ` Đã dịch ${i}/${chunks.length} phần, bấm "Dịch tiếp" để làm nốt.`) : ''));
    } finally { if (busy === my) { busy = null; reset(); } }
  }
  go.onclick = translate;
  src.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); translate(); } });
  $$('trClear').onclick = () => { src.value = ''; count(); clearImg(); out.textContent = ''; det.hidden = true; note(''); resume = null; reset(); src.focus(); };
  $$('trCopy').onclick = () => {
    const t = out.textContent; if (!t) return;
    navigator.clipboard.writeText(t).then(() => { $$('trCopyTxt').textContent = T('Đã chép'); setTimeout(() => { $$('trCopyTxt').textContent = T('Sao chép'); }, 1500); }).catch(() => {
      const r = document.createRange(); r.selectNodeContents(out); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    });
  };
  $$('trSwap').onclick = () => { const t = out.textContent.trim(); if (!t) return; src.value = t; count(); clearImg(); el.querySelector('input[value=auto]').checked = true; labels(); translate(); };

  // ảnh
  async function setImg(f) {
    if (!f || !f.type.startsWith('image/')) return;
    try { img = await trImage(f); $$('trThumb').src = img.preview; $$('trChip').classList.add('on'); note(''); } catch (e) { note(e.message); }
  }
  function clearImg() { img = null; $$('trChip').classList.remove('on'); $$('trFile').value = ''; }
  $$('trFile').onchange = (e) => setImg(e.target.files[0]);
  $$('trRmImg').onclick = clearImg;
  src.addEventListener('paste', (e) => { const it = [...(e.clipboardData?.items || [])].find((x) => x.type.startsWith('image/')); if (it) { e.preventDefault(); setImg(it.getAsFile()); } });
  el.querySelector('.tr-pane').addEventListener('dragover', (e) => e.preventDefault());
  el.querySelector('.tr-pane').addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f && f.type.startsWith('image/')) { e.preventDefault(); setImg(f); } });

  // micro: dùng nhận giọng nói có sẵn của trình duyệt (Chrome / Edge / Safari)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = $$('trMic'); let rec = null, listening = false, base = '', micTimer = null, gotText = false;
  const UA = navigator.userAgent || '';
  const IOS = /iPhone|iPad|iPod/i.test(UA) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(UA));
  const MOBILE = IOS || /Android|Mobile/i.test(UA);
  const BROWSER = /Zalo/i.test(UA) ? 'Zalo' : /FBAN|FBAV|FB_IAB|Messenger/i.test(UA) ? 'Facebook' : /Instagram/i.test(UA) ? 'Instagram' : /TikTok|musical_ly|BytedanceWebview/i.test(UA) ? 'TikTok' : /coc_coc|CocCoc/i.test(UA) ? 'Cốc Cốc' : /SamsungBrowser/i.test(UA) ? 'Samsung Internet' : /CriOS/i.test(UA) ? 'Chrome trên iPhone' : /FxiOS|Firefox/i.test(UA) ? 'Firefox' : /EdgiOS|EdgA|Edg\//i.test(UA) ? 'Edge' : /OPR|Opera/i.test(UA) ? 'Opera' : IOS && /Safari/i.test(UA) ? 'Safari' : /Chrome/i.test(UA) ? 'Chrome' : 'trình duyệt này';
  const GOOD = IOS ? 'Safari' : 'Chrome';
  const KB_TIP = MOBILE ? ' Cách nhanh nhất: bấm vào ô chữ, rồi bấm nút 🎤 trên bàn phím điện thoại để đọc.' : '';
  const micLog = (error, gum) => fetch('/api/mic-log', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ error, gum, browser: BROWSER }) }).catch(() => {});
  $$('trSpeech').onchange = (e) => localStorage.setItem('pwh_tr_speech', e.target.value);
  const noSR = () => `${BROWSER === 'trình duyệt này' ? 'Trình duyệt này' : BROWSER} không hỗ trợ nhận giọng nói. Mở trang bằng ${GOOD} để nói.${KB_TIP}`;
  if (!SR) mic.title = noSR();
  // lỗi "not-allowed": thử mở micro thật để biết là bị chặn quyền hay trình duyệt không có dịch vụ nhận giọng nói
  async function why(code) {
    let gum = 'chưa thử';
    try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach((t) => t.stop()); gum = 'ok'; } catch (e) { gum = e.name || 'lỗi'; }
    micLog(code, gum);
    if (gum === 'ok') {
      return IOS && BROWSER === 'Safari'
        ? 'Micro đã được cho phép nhưng iPhone đang tắt nhận giọng nói. Vào Cài đặt → Siri (hoặc Siri & Tìm kiếm) → bật Siri, và Cài đặt → Cài đặt chung → Bàn phím → bật Đọc chính tả, rồi thử lại.' + KB_TIP
        : BROWSER === 'Chrome' && !IOS ? 'Micro đã được cho phép, nhưng điện thoại đang tắt dịch vụ nhận giọng nói của Google. Vào Cài đặt → Ứng dụng → Google (ứng dụng Google) → bật lại và cho phép Micro; hoặc cập nhật "Dịch vụ giọng nói của Google" trên CH Play, rồi thử lại.' + KB_TIP
        : `Micro đã được cho phép, nhưng ${BROWSER} không có dịch vụ nhận giọng nói. Mở trang này bằng ${GOOD}${['Zalo', 'Facebook', 'Instagram', 'TikTok'].includes(BROWSER) ? ` (bấm ⋯ → Mở bằng trình duyệt)` : ''} để nói.` + KB_TIP;
    }
    return MOBILE
      ? `Điện thoại đang chặn micro cho ${BROWSER}. Bấm 🔒 cạnh địa chỉ trang → Quyền → Micro → Cho phép; nếu vẫn không được: Cài đặt điện thoại → Ứng dụng → ${BROWSER === 'trình duyệt này' ? GOOD : BROWSER} → Quyền → Micro → Cho phép.` + KB_TIP
      : 'Bạn đã chặn micro cho trang này. Bấm biểu tượng ổ khoá trên thanh địa chỉ để cho phép lại.';
  }
  mic.onclick = () => {
    if (!SR) { note(noSR()); micLog('no-sr', ''); return; }
    if (listening && rec) { rec.stop(); return; }
    clearImg(); note(''); gotText = false;
    base = src.value.trim() ? src.value.trim() + ' ' : '';
    const stages = ['click']; let logged = false; const stage = (x) => { if (stages[stages.length - 1] !== x && stages.length < 20) stages.push(x); };
    const flush = (err) => { if (logged) return; logged = true; micLog(err || 'phiên: ' + stages.join('>'), stages.join('>')); };
    rec = new SR(); rec.lang = $$('trSpeech').value; rec.interimResults = true;
    ['audiostart', 'soundstart', 'speechstart', 'speechend', 'audioend', 'nomatch'].forEach((ev) => rec.addEventListener(ev, () => stage(ev)));
    // một số điện thoại bấm Nói xong im lặng (không báo lỗi, không bắt đầu nghe): sau 4 giây coi như máy không có nhận giọng nói
    const wd = setTimeout(() => { if (!listening) { stage('timeout'); flush('không bắt đầu nghe'); note(`Điện thoại không mở được nhận giọng nói (${BROWSER}). ${IOS ? 'Dùng Safari và bật Siri trong Cài đặt.' : 'Kiểm tra ứng dụng Google đã bật và được cho phép Micro (Cài đặt → Ứng dụng → Google → Quyền → Micro).'}` + KB_TIP); try { rec.abort(); } catch (e) { /* bỏ qua */ } } }, 4000);
    // trên điện thoại nghe từng câu (chế độ nghe liên tục hay bị lặp chữ / ngắt trên Android, iPhone): nói xong tự dịch, muốn nói tiếp thì bấm lại
    rec.continuous = !MOBILE; rec.maxAlternatives = 1;
    let finals = ''; // điện thoại hay trả lại cả câu nhiều lần: lấy bản đầy đủ nhất của lượt này
    rec.onresult = (e) => {
      gotText = true; stage('result');
      let fin = '', tmp = '';
      if (MOBILE) {
        for (let k = 0; k < e.results.length; k++) { const r = e.results[k]; if (r.isFinal) fin += r[0].transcript + ' '; else tmp += r[0].transcript; }
        finals = fin.trim(); src.value = (base + (finals ? finals + ' ' : '') + tmp).trim().slice(0, TR_LIMIT); count(); return;
      }
      for (let k = e.resultIndex; k < e.results.length; k++) { const r = e.results[k]; if (r.isFinal) fin += r[0].transcript; else tmp += r[0].transcript; }
      if (fin) base = (base + fin).trim() + ' ';
      src.value = (base + tmp).slice(0, TR_LIMIT); count();
      // ngừng nói ~1 giây là tự dịch, micro vẫn nghe tiếp câu sau
      clearTimeout(micTimer);
      if (!tmp) micTimer = setTimeout(() => { if (src.value.trim() && src.value.trim() !== lastSrc) translate(); }, 900);
    };
    rec.onerror = async (e) => {
      const c = e.error; stage('error:' + c); logged = true; clearTimeout(wd);
      if (c === 'not-allowed' || c === 'service-not-allowed') note(await why(c));
      else if (c === 'no-speech') { note(MOBILE ? 'Chưa nghe thấy gì. Bấm Nói rồi nói ngay, giữ điện thoại gần miệng.' : ''); micLog(c, stages.join('>')); }
      else if (c === 'audio-capture') { note('Không tìm thấy micro, hoặc ứng dụng khác (gọi điện, Zalo, ghi âm) đang dùng micro. Tắt ứng dụng đó rồi thử lại.'); micLog(c, stages.join('>')); }
      else if (c === 'network') { note(`Nhận giọng nói cần mạng ổn định${BROWSER !== 'Chrome' && BROWSER !== 'Safari' ? `, và ${BROWSER} có thể không hỗ trợ. Thử mở bằng ${GOOD}` : '. Kiểm tra mạng rồi thử lại'}.${KB_TIP}`); micLog(c, stages.join('>')); }
      else if (c === 'language-not-supported') { note('Điện thoại chưa hỗ trợ nhận giọng nói ngôn ngữ này. Chọn ngôn ngữ khác ở ô bên cạnh nút Nói.' + KB_TIP); micLog(c, stages.join('>')); }
      else if (c !== 'aborted') { note('Không mở được micro: ' + c + '.' + KB_TIP); micLog(c, stages.join('>')); }
    };
    rec.onstart = () => { stage('start'); clearTimeout(wd); listening = true; mic.setAttribute('aria-pressed', 'true'); $$('trMicTxt').textContent = T(MOBILE ? 'Đang nghe… nói đi' : 'Đang nghe… bấm để dừng'); };
    rec.onend = () => {
      stage('end'); clearTimeout(wd);
      if (!gotText && !logged) { flush(); if (MOBILE && !$$('trMsg').classList.contains('on')) note('Chưa nhận được chữ nào. Bấm Nói rồi nói ngay, giữ điện thoại gần miệng.' + KB_TIP); }
      else if (!logged) flush('ok');
      listening = false; mic.setAttribute('aria-pressed', 'false'); $$('trMicTxt').textContent = T('Nói'); clearTimeout(micTimer);
      if (src.value.trim() && src.value.trim() !== lastSrc && !busy) translate();
    };
    try { rec.start(); stage('start()'); } catch (e) { clearTimeout(wd); note('Không mở được micro: ' + e.message + KB_TIP); micLog('start:' + (e.name || ''), ''); }
  };

  // lịch sử
  const load = () => { try { return JSON.parse(localStorage.getItem(TR_KEY)) || []; } catch (e) { return []; } };
  function trSave(item) { const h = [item, ...load().filter((x) => x.src !== item.src)].slice(0, 12); try { localStorage.setItem(TR_KEY, JSON.stringify(h)); } catch (e) { /* đầy bộ nhớ */ } render(); }
  function render() {
    const h = load();
    $$('trHist').innerHTML = h.map((x, i) => `<li><button type="button" data-i="${i}"><small data-no-i18n>${esc(x.from && x.to ? x.from + ' → ' + x.to : T('Bản dịch'))}</small><span class="s" data-no-i18n>${esc(x.src)}</span><span class="t" data-no-i18n>${esc(x.out)}</span></button></li>`).join('');
    $$('trHistEmpty').hidden = h.length > 0; $$('trClrHist').hidden = !h.length;
  }
  $$('trHist').onclick = (e) => {
    const b = e.target.closest('button[data-i]'); if (!b) return;
    const x = load()[+b.dataset.i]; if (!x) return;
    src.value = x.src === '(ảnh)' || x.src === '(image)' ? '' : x.src; count(); out.textContent = x.out; showLang(x); note('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  $$('trClrHist').onclick = () => { try { localStorage.removeItem(TR_KEY); } catch (e) { /* bỏ qua */ } render(); };

  // ---------- 💬 hội thoại song ngữ (dùng chung nhiều máy qua máy chủ) ----------
  const CV_EN = { 'vi-VN': 'Vietnamese', 'en-US': 'English', 'zh-CN': 'Chinese (Simplified)', 'ja-JP': 'Japanese', 'ko-KR': 'Korean', 'th-TH': 'Thai', 'hi-IN': 'Hindi', 'en-IN': 'English' };
  const CV_SHORT = Object.fromEntries(TR_SPEECH.map(([v, t]) => [v, t.replace(/^\S+\s/, '')]));
  const cvGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const cvSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* đầy bộ nhớ */ } };
  const CV = { nameA: 'Tôi', nameB: 'Sếp', langA: 'vi-VN', langB: 'en-US', speak: true, big: false, ...cvGet('pwh_cv_set', {}) };
  const DEV = cvGet('pwh_cv_dev', null) || (() => { const d = Math.random().toString(36).slice(2, 10); cvSet('pwh_cv_dev', d); return d; })();
  let room = cvGet('pwh_cv_room', ''), role = cvGet('pwh_cv_role', 'both'); let roomList = [], roomsAt = 0, locked = false; const keys = cvGet('pwh_cv_keys', {});
  const key = () => keys[room] || ''; const saveKeys = () => cvSet('pwh_cv_keys', keys);
  let turns = [], cvRec = null, cvWho = null, ver = 0, since = 0, first = true; const spoken = new Set(); const pending = [];
  const cvMsg = (t) => { const m = $$('cvMsg'); m.textContent = t ? T(t) : ''; m.classList.toggle('on', !!t); };
  const P = (w) => ({ name: (w === 'b' ? CV.nameB : CV.nameA) || (w === 'b' ? 'B' : 'A'), lang: w === 'b' ? CV.langB : CV.langA });
  const mine = (w) => (role === 'both' ? w !== 'b' : w === role); // câu hiện bên phải
  function cvSettings(push) {
    $$('cvNameA').value = CV.nameA; $$('cvNameB').value = CV.nameB; $$('cvLangA').value = CV.langA; $$('cvLangB').value = CV.langB; $$('cvSpeak').checked = CV.speak !== false;
    const ro = $$('cvRole'); ro.options[1].textContent = P('a').name; ro.options[2].textContent = P('b').name; ro.value = role;
    $$('cvMicAName').textContent = P('a').name + ' ' + T('nói'); $$('cvMicBName').textContent = P('b').name + ' ' + T('nói');
    $$('cvMicALang').textContent = CV_SHORT[CV.langA]; $$('cvMicBLang').textContent = CV_SHORT[CV.langB];
    // máy của 1 người: nút micro của người đó đứng trước
    $$('cvMicA').style.order = role === 'b' ? 2 : 1; $$('cvMicB').style.order = role === 'b' ? 1 : 2;
    $$('trConv').classList.toggle('big', !!CV.big); cvSet('pwh_cv_set', { speak: CV.speak, big: CV.big, nameA: CV.nameA, nameB: CV.nameB, langA: CV.langA, langB: CV.langB });
    if (push && room && !locked && roomList.some((x) => x.id === room)) post('/api/conv/settings', { room, key: key(), nameA: CV.nameA, nameB: CV.nameB, langA: CV.langA, langB: CV.langB }).catch(() => {});
  }
  const hm = (t) => new Date(t).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' });
  function cvRender() {
    if (locked) return;
    const box = $$('cvLog'); const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    const L = [...turns, ...pending];
    box.innerHTML = L.length ? L.map((x) => `<div class="cv-b ${mine(x.who) ? 'a' : 'b'} ${x.who === 'b' ? 'pb' : 'pa'}"><small><b data-no-i18n>${esc(P(x.who).name)}</b> · ${hm(x.t)}${x.dev && x.dev !== DEV ? ' · 📱' : ''}</small><div class="cv-o" data-no-i18n>${esc(x.src)}</div><div class="cv-t" data-no-i18n>${x.err ? `<span class="cv-err">⚠️ ${esc(x.err)}</span>` : x.out ? esc(x.out) : '<span class="cv-wait">…</span>'}</div>${x.out ? `<button class="cv-say" type="button" data-id="${x.id}" title="${T('Đọc to')}" aria-label="${T('Đọc to')}">🔊</button>` : x.err && x.id ? `<button class="cv-say" type="button" data-retry="${x.id}">↻</button>` : ''}</div>`).join('')
      : `<div class="empty">${T('Chưa có câu nào. Bấm nút micro của người đang nói, hoặc gõ câu bên dưới.')}</div>`;
    if (atEnd || first) box.scrollTop = box.scrollHeight;
  }
  function say(text, lang) {
    if (!window.speechSynthesis || !text) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = lang; const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.replace('_', '-').toLowerCase().startsWith(lang.slice(0, 2).toLowerCase())); if (v) u.voice = v; u.rate = 0.95; speechSynthesis.speak(u); } catch (e) { /* bỏ qua */ }
  }
  // đọc to: máy "cả hai" đọc mọi câu; máy của 1 người chỉ đọc câu của người kia (đã dịch sang tiếng của mình)
  const shouldSpeak = (x) => CV.speak !== false && x.out && (role === 'both' || x.who !== role);
  async function poll() {
    if (!el.isConnected || !$$('trConv')) { clearInterval(timer); return; } // đã rời trang Dịch
    if ($$('trConv').hidden || document.hidden) return;
    if (Date.now() - roomsAt > 8000) await loadRooms();
    if (!room) { $$('cvSync').textContent = ''; turns = []; cvRender(); return; }
    const r = await api(`/api/conv?room=${encodeURIComponent(room)}&since=${since}`, { headers: { 'x-room-key': encodeURIComponent(key()) } }).catch(() => null);
    if (r && r.locked) { if (!locked) { locked = true; showLock(r.name, !!key()); } return; }
    if (locked) { locked = false; drawRooms(); }
    if (r && r.exists === false) { toast('⚠️ ' + T('Phòng này đã bị xóa')); await loadRooms(); pickRoom(roomList[0]?.id || ''); return; }
    if (!r || r.error) { $$('cvSync').textContent = '⚠️ ' + T('mất kết nối'); return; }
    $$('cvSync').textContent = '🟢 ' + T('đồng bộ');
    if (r.set && JSON.stringify(r.set) !== JSON.stringify({ nameA: CV.nameA, nameB: CV.nameB, langA: CV.langA, langB: CV.langB }) && document.activeElement?.id?.slice(0, 4) !== 'cvNa') { Object.assign(CV, r.set); cvSettings(false); }
    if (first) { turns = r.turns; turns.forEach((x) => { if (x.out) spoken.add(x.id); }); }
    else if (r.turns.length) { r.turns.forEach((x) => { const i = turns.findIndex((y) => y.id === x.id); if (i >= 0) turns[i] = x; else turns.push(x); }); }
    if (!first && r.total < turns.length) turns = turns.slice(-r.total); // phòng vừa bị xóa
    if (r.total === 0) turns = [];
    r.turns.forEach((x) => { if (x.out && !spoken.has(x.id)) { spoken.add(x.id); if (!first && shouldSpeak(x)) say(x.out, P(x.who === 'b' ? 'a' : 'b').lang); } });
    since = Math.max(since, ...turns.map((x) => x.u || x.t), 0); ver = r.v;
    cvRender(); first = false;
  }
  const timer = setInterval(poll, 2500);
  // ---- danh sách phòng: bấm để vào, × để xóa, ➕ để tạo ----
  async function loadRooms() {
    const r = await api('/api/conv/rooms').catch(() => null); if (!r || !r.list) return; roomList = r.list; roomsAt = Date.now();
    if (room && !roomList.some((x) => x.id === room)) room = '';
    if (!room && roomList.length) { room = roomList[0].id; cvSet('pwh_cv_room', room); first = true; since = 0; }
    drawRooms();
  }
  function drawRooms() {
    const now = Date.now();
    $$('cvRooms').innerHTML = roomList.length ? roomList.map((x) => `<span class="cv-rchip ${x.id === room ? 'on' : ''}" data-room="${esc(x.id)}" title="${T('Bấm để vào phòng')}">${now - x.last < 15 * 60e3 ? '🟢' : '⚪'} ${x.locked ? '🔒 ' : ''}<b data-no-i18n>${esc(x.name)}</b><small>${x.n} ${T('câu')}${x.last ? ' · ' + hm(x.last) : ''}</small><button type="button" class="cv-rdel" data-del="${esc(x.id)}" title="${T('Xóa phòng')}" aria-label="${T('Xóa phòng')}">×</button></span>`).join('')
      : `<span class="hint" style="margin:0">${T('Chưa có phòng nào, bấm ➕ Tạo phòng để bắt đầu.')}</span>`;
    const off = !room || locked; ['cvMicA', 'cvMicB', 'cvSend'].forEach((id) => { $$(id).disabled = off; });
  }
  function showLock(name, wrong) {
    drawRooms(); $$('cvSync').textContent = '🔒';
    $$('cvLog').innerHTML = `<div class="cv-lock"><div style="font-size:30px">🔒</div><b>${T('Phòng')} "<span data-no-i18n>${esc(name || room)}</span>" ${T('có mật khẩu')}</b><div class="row" style="gap:8px;justify-content:center"><input type="password" id="cvPwIn" placeholder="${T('Nhập mật khẩu phòng')}" autocomplete="off"><button class="btn y sm" id="cvPwGo" type="button">${T('Vào phòng')}</button></div><small class="bad" id="cvPwMsg">${wrong ? T('Sai mật khẩu, nhập lại nhé.') : ''}</small></div>`;
    const go = () => { const v = $$('cvPwIn').value; if (!v) return; keys[room] = v; saveKeys(); first = true; since = 0; poll(); setTimeout(() => { if (locked) { const m2 = $$('cvPwMsg'); if (m2) m2.textContent = T('Sai mật khẩu, nhập lại nhé.'); } }, 900); };
    $$('cvPwGo').onclick = go; $$('cvPwIn').onkeydown = (e) => { if (e.key === 'Enter') go(); }; setTimeout(() => $$('cvPwIn')?.focus(), 50);
  }
  // hỏi mật khẩu bằng hộp thoại (xóa phòng có khóa mà máy này chưa nhập mật khẩu)
  const askPw = (title) => new Promise((ok) => { const m = openModal({ title, body: `<label class="fld"><span>${T('Mật khẩu phòng')}</span><input type="password" id="cvAskPw" autocomplete="off"></label>`, actions: [{ label: T('Hủy'), cls: 'ghost', onClick: (e2, close) => { close(); ok(null); } }, { label: T('Xác nhận'), cls: 'y', onClick: (e2, close) => { const v = e2.querySelector('#cvAskPw').value; close(); ok(v); } }] }); setTimeout(() => m.el.querySelector('#cvAskPw').focus(), 50); });
  function pickRoom(id) { room = id; locked = false; cvSet('pwh_cv_room', room); turns = []; since = 0; first = true; drawRooms(); if (room) poll(); else cvRender(); }
  $$('cvRooms').onclick = async (e) => {
    const d = e.target.closest('[data-del]');
    if (d) { e.stopPropagation(); const x = roomList.find((y) => y.id === d.dataset.del); if (!confirm(`${T('Xóa phòng')} "${x ? x.name : d.dataset.del}" ${T('và toàn bộ hội thoại trong phòng (trên mọi máy)?')}`)) return; let k2 = keys[d.dataset.del] || ''; if (x && x.locked && !k2) { k2 = await askPw('🔒 ' + T('Nhập mật khẩu để xóa phòng')); if (k2 == null) return; }
      const r = await post('/api/conv/rooms/delete', { room: d.dataset.del, key: k2 }); if (r.locked) { toast('⚠️ ' + T('Sai mật khẩu, chưa xóa phòng')); return; } delete keys[d.dataset.del]; saveKeys(); roomList = r.list || []; if (d.dataset.del === room) pickRoom(roomList[0]?.id || ''); else drawRooms(); toast('🗑 ' + T('Đã xóa phòng')); return; }
    const c = e.target.closest('[data-room]'); if (c && c.dataset.room !== room) pickRoom(c.dataset.room);
  };
  $$('cvPwBtn').onclick = () => {
    if (!room || locked) return toast(T('Vào phòng trước (nhập đúng mật khẩu nếu phòng có khóa)'));
    const x = roomList.find((y) => y.id === room);
    openModal({ title: '🔑 ' + T('Mật khẩu phòng') + ' ' + (x ? x.name : room), body: `<p>${x && x.locked ? T('Phòng đang có mật khẩu. Nhập mật khẩu mới để đổi, hoặc để trống rồi bấm Lưu để bỏ mật khẩu.') : T('Phòng chưa có mật khẩu. Nhập mật khẩu (tối thiểu 4 ký tự) để khóa phòng.')}</p><label class="fld"><span>${T('Mật khẩu mới')}</span><input type="password" id="cvSetPw" autocomplete="new-password"></label>`,
      actions: [{ label: T('Hủy'), cls: 'ghost', onClick: (e2, close) => close() }, { label: T('Lưu'), cls: 'y', onClick: async (e2, close) => {
        const pw = e2.querySelector('#cvSetPw').value;
        const r = await post('/api/conv/rooms/password', { room, key: key(), password: pw });
        if (r.error) return toast('⚠️ ' + r.error); if (pw) keys[room] = pw; else delete keys[room]; saveKeys(); roomList = r.list || roomList; drawRooms(); close();
        toast(pw ? '🔒 ' + T('Đã đặt mật khẩu, máy khác cần nhập mật khẩu này để vào') : '🔓 ' + T('Đã bỏ mật khẩu phòng'));
      } }] });
  };
  $$('cvNewRoom').onclick = () => {
    const m = openModal({ title: '➕ ' + T('Tạo phòng hội thoại'), body: `<label class="fld"><span>${T('Tên phòng')}</span><input id="cvNewName" maxlength="40" placeholder="${T('VD: Họp với sếp, Khách Ấn Độ…')}"></label><label class="fld"><span>🔒 ${T('Mật khẩu (không bắt buộc, tối thiểu 4 ký tự)')}</span><input type="password" id="cvNewPw" autocomplete="new-password" placeholder="${T('Để trống nếu không cần')}"></label><p class="hint">${T('Người nói và ngôn ngữ lấy theo cài đặt hiện tại, đổi được sau. Có mật khẩu thì máy khác phải nhập đúng mới vào được phòng.')}</p>`,
      actions: [{ label: T('Hủy'), cls: 'ghost', onClick: (el2, close) => close() }, { label: T('Tạo mới'), cls: 'y', onClick: async (el2, close) => {
        const name = el2.querySelector('#cvNewName').value.trim(); if (!name) { el2.querySelector('#cvNewName').focus(); return; }
        const pw = el2.querySelector('#cvNewPw').value;
        const r = await post('/api/conv/rooms/create', { name, password: pw, nameA: CV.nameA, nameB: CV.nameB, langA: CV.langA, langB: CV.langB });
        if (r.error) return toast('⚠️ ' + r.error); if (pw) { keys[r.room] = pw; saveKeys(); } roomList = r.list; close(); pickRoom(r.room); toast('✅ ' + T('Đã tạo phòng') + ' ' + name);
      } }] });
    const ni = m.el.querySelector('#cvNewName'); ni.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); m.el.querySelector('footer [data-i="1"]').click(); } }; setTimeout(() => ni.focus(), 50);
  };
  async function cvSend(who, text) {
    text = String(text || '').trim(); if (!text) return;
    if (!room) { cvMsg('Chưa có phòng, bấm ➕ Tạo phòng trước.'); return; }
    const tmp = { who: who || 'a', src: text, out: '', t: Date.now(), dev: DEV }; pending.push(tmp); cvRender(); cvMsg('');
    const r = await post('/api/conv/say', { room, key: key(), who: who || '', text, device: DEV }).catch(() => ({ error: T('Mất kết nối tới máy chủ, thử lại nhé.') }));
    pending.splice(pending.indexOf(tmp), 1);
    if (r.error) { cvMsg(r.error); cvRender(); return; }
    const x = r.turn; spoken.add(x.id); const i = turns.findIndex((y) => y.id === x.id); if (i >= 0) turns[i] = x; else turns.push(x);
    since = Math.max(since, x.u || x.t); cvRender();
    if (shouldSpeak(x)) say(x.out, P(x.who === 'b' ? 'a' : 'b').lang);
  }
  function cvListen(who) {
    if (cvRec) { const same = cvWho === who; try { cvRec.stop(); } catch (e) { /* bỏ qua */ } if (same) return; }
    if (!SR) { cvMsg(noSR()); micLog('no-sr', 'conv'); return; }
    if (window.speechSynthesis) speechSynthesis.cancel();
    const btn = $$(who === 'b' ? 'cvMicB' : 'cvMicA'); let heard = '', started = false;
    const r = cvRec = new SR(); cvWho = who; r.lang = P(who).lang; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    const live = { who, src: '…', out: '', t: Date.now(), dev: DEV }; pending.push(live); cvRender(); cvMsg('');
    const wd = setTimeout(() => { if (!started) { micLog('không bắt đầu nghe', 'conv'); cvMsg(`Điện thoại không mở được nhận giọng nói (${BROWSER}).` + KB_TIP); try { r.abort(); } catch (e) { /* bỏ qua */ } } }, 4000);
    r.onstart = () => { started = true; clearTimeout(wd); btn.setAttribute('aria-pressed', 'true'); btn.classList.add('on'); };
    r.onresult = (e) => { let t = ''; for (let k = 0; k < e.results.length; k++) t += e.results[k][0].transcript; heard = t.trim(); live.src = heard || '…'; cvRender(); };
    r.onerror = async (e) => { clearTimeout(wd); const c = e.error; if (c === 'not-allowed' || c === 'service-not-allowed') cvMsg(await why(c)); else if (c === 'no-speech') cvMsg('Chưa nghe thấy gì, bấm lại rồi nói ngay nhé.'); else if (c !== 'aborted') { cvMsg('Không mở được micro: ' + c + '.' + KB_TIP); micLog(c, 'conv'); } };
    r.onend = () => {
      clearTimeout(wd); btn.setAttribute('aria-pressed', 'false'); btn.classList.remove('on'); if (cvRec === r) { cvRec = null; cvWho = null; }
      const i = pending.indexOf(live); if (i >= 0) pending.splice(i, 1);
      if (heard) cvSend(who, heard); else cvRender();
    };
    try { r.start(); } catch (e) { clearTimeout(wd); cvMsg('Không mở được micro: ' + e.message + KB_TIP); }
  }
  $$('cvMicA').onclick = () => cvListen('a'); $$('cvMicB').onclick = () => cvListen('b');
  // gõ chữ: máy của 1 người thì câu gõ là của người đó; máy "cả hai" thì để máy chủ tự nhận theo ngôn ngữ
  const typed = () => { const v = $$('cvTxt').value; $$('cvTxt').value = ''; cvSend(role === 'both' ? '' : role, v); };
  $$('cvSend').onclick = typed; $$('cvTxt').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); typed(); } };
  $$('cvLog').onclick = async (e) => {
    const b = e.target.closest('[data-id]'); if (b) { const x = turns.find((y) => y.id === b.dataset.id); if (x) say(x.out, P(x.who === 'b' ? 'a' : 'b').lang); }
    const rb = e.target.closest('[data-retry]'); if (rb) { const r = await post('/api/conv/retry', { room, key: key(), id: rb.dataset.retry }); if (r.error) cvMsg(r.error); poll(); }
  };
  let nameT = null;
  ['cvNameA', 'cvNameB'].forEach((id) => { $$(id).oninput = (e) => { CV[id === 'cvNameA' ? 'nameA' : 'nameB'] = e.target.value.trim(); clearTimeout(nameT); nameT = setTimeout(() => cvSettings(true), 600); cvRender(); }; });
  $$('cvLangA').onchange = (e) => { CV.langA = e.target.value; cvSettings(true); }; $$('cvLangB').onchange = (e) => { CV.langB = e.target.value; cvSettings(true); };
  $$('cvSwapP').onclick = () => { [CV.langA, CV.langB] = [CV.langB, CV.langA]; cvSettings(true); };
  $$('cvRole').onchange = (e) => { role = e.target.value; cvSet('pwh_cv_role', role); cvSettings(false); cvRender(); };
  $$('cvSpeak').onchange = (e) => { CV.speak = e.target.checked; cvSettings(false); if (!e.target.checked && window.speechSynthesis) speechSynthesis.cancel(); };
  $$('cvBig').onclick = () => { CV.big = !CV.big; cvSettings(false); cvRender(); };
  $$('cvCopy').onclick = async () => { const t = turns.filter((x) => x.out).map((x) => `[${hm(x.t)}] ${P(x.who).name}: ${x.src}\n   → ${x.out}`).join('\n\n'); try { await navigator.clipboard.writeText(t); $$('cvCopyTxt').textContent = T('Đã chép'); setTimeout(() => { $$('cvCopyTxt').textContent = T('Chép hội thoại'); }, 1500); } catch (e) { cvMsg('Không chép được, hãy bôi đen rồi chép tay.'); } };
  $$('cvClear').onclick = async () => { if (turns.length && !confirm(T('Xóa toàn bộ cuộc hội thoại trong phòng này (xóa trên mọi máy)?'))) return; await post('/api/conv/clear', { room, key: key() }); turns = []; since = 0; cvRender(); };
  // chuyển giữa dịch văn bản và hội thoại
  const trView = (v) => { el.querySelectorAll('.tr-top button').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); $$('trConv').hidden = v !== 'conv'; el.querySelectorAll('.tr-box, .tr-box ~ .tr-hint, .tr-box ~ .card').forEach((x) => { x.hidden = v === 'conv'; }); try { localStorage.setItem('pwh_tr_view', v); } catch (e) { /* bỏ qua */ } if (v === 'conv') { first = true; since = 0; roomsAt = 0; poll(); } };
  el.querySelector('.tr-top').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) trView(b.dataset.v); };
  if (window.speechSynthesis) speechSynthesis.getVoices();
  cvSettings(false); trView(localStorage.getItem('pwh_tr_view') === 'conv' ? 'conv' : 'text');
  labels(); count(); render(); reset();
}

function toast(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('on');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3800);
}

// ================= 🐱 THÔNG BÁO ĐƠN MỚI / TIN NHẮN MỚI (mèo kêu meow) =================
const DUCK = { ctx: null, timer: null, badge: 0, baseTitle: document.title };
const duckOn = () => { try { return localStorage.getItem('pwh_duck') !== 'off'; } catch (e) { return true; } };
const lsGet = (k) => { try { return Number(localStorage.getItem(k)) || 0; } catch (e) { return 0; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) { /* bỏ qua */ } };
function duckCtx() {
  if (!DUCK.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; DUCK.ctx = new AC(); }
  if (DUCK.ctx.state === 'suspended') DUCK.ctx.resume().catch(() => {});
  return DUCK.ctx;
}
// Tiếng mèo "meow" tổng hợp bằng Web Audio: giọng cao lên rồi xuống, cộng hưởng chuyển "m-i-a-o" + rung nhẹ
function meowAt(ctx, t, pitch = 1, dur = 0.55) {
  const f0 = 560 * pitch;
  const out = ctx.createGain(); out.gain.value = 1.7;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200; lp.connect(out); out.connect(ctx.destination);
  const env = ctx.createGain(); env.connect(lp);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.5, t + 0.05);   // "m" mở dần
  env.gain.exponentialRampToValueAtTime(1, t + dur * 0.25);
  env.gain.setValueAtTime(1, t + dur * 0.55);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const osc = ctx.createOscillator(); osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(f0 * 0.85, t);
  osc.frequency.exponentialRampToValueAtTime(f0 * 1.3, t + dur * 0.3);
  osc.frequency.exponentialRampToValueAtTime(f0 * 0.75, t + dur);
  const vib = ctx.createOscillator(); vib.frequency.value = 6.5; const vibAmt = ctx.createGain(); vibAmt.gain.value = f0 * 0.02;
  vib.connect(vibAmt); vibAmt.connect(osc.frequency);
  // cộng hưởng: "i" (F1 thấp, F2 cao) → "a" (F1 cao) → "o" (cả hai thấp)
  const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 5;
  f1.frequency.setValueAtTime(500 * pitch, t); f1.frequency.linearRampToValueAtTime(1100 * pitch, t + dur * 0.35); f1.frequency.linearRampToValueAtTime(650 * pitch, t + dur);
  const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 7;
  f2.frequency.setValueAtTime(2600 * pitch, t); f2.frequency.linearRampToValueAtTime(1700 * pitch, t + dur * 0.4); f2.frequency.linearRampToValueAtTime(1000 * pitch, t + dur);
  const g1 = ctx.createGain(); g1.gain.value = 1; const g2 = ctx.createGain(); g2.gain.value = 0.55;
  osc.connect(f1); f1.connect(g1); g1.connect(env);
  osc.connect(f2); f2.connect(g2); g2.connect(env);
  [osc, vib].forEach((o) => { o.start(t); o.stop(t + dur + 0.05); });
}
// Tiếng mèo thật (public/sounds/meow.mp3). Tải 1 lần; lỗi thì dùng tiếng tổng hợp ở trên.
DUCK.buf = null; DUCK.loading = null;
function meowBuf(ctx) {
  if (DUCK.buf || DUCK.loading) return DUCK.loading;
  DUCK.loading = fetch('/sounds/meow.mp3').then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then((a) => new Promise((ok, no) => ctx.decodeAudioData(a, ok, no)))
    .then((b) => { DUCK.buf = b; return b; })
    .catch(() => { DUCK.loading = null; return null; });
  return DUCK.loading;
}
function playMeow(ctx, t, rate = 1, vol = 1) {
  const src = ctx.createBufferSource(); src.buffer = DUCK.buf; src.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = vol; src.connect(g); g.connect(ctx.destination);
  src.start(t);
  return DUCK.buf.duration / rate;
}
// đơn mới: tiếng mèo thật · tin nhắn mới: cùng tiếng đó, cao giọng hơn một chút
async function quack(kind = 'order') {
  const ctx = duckCtx(); if (!ctx) return;
  if (!DUCK.buf) await meowBuf(ctx);
  const t = ctx.currentTime + 0.03;
  if (DUCK.buf) { if (kind === 'order') playMeow(ctx, t, 1); else playMeow(ctx, t, 1.18, 0.9); return; }
  if (kind === 'order') { meowAt(ctx, t, 1, 0.5); meowAt(ctx, t + 0.62, 0.92, 0.6); }
  else meowAt(ctx, t, 1.25, 0.42);
}
// trình duyệt chỉ cho phát âm thanh sau khi người dùng bấm vào trang ít nhất 1 lần
['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, () => { if (duckOn()) { const c = duckCtx(); if (c) meowBuf(c); } }, { once: true, capture: true }));
function setBadge(n) {
  DUCK.badge = n;
  document.title = (n ? `(${n}) 🐱 ` : '') + DUCK.baseTitle;
  const b = $('#duckBtn'); if (b) b.dataset.n = n || '';
}
window.addEventListener('focus', () => setBadge(0));
function duckCard(html, href) {
  let box = $('#ntf'); if (!box) { box = document.createElement('div'); box.id = 'ntf'; document.body.appendChild(box); }
  const c = document.createElement('a'); c.className = 'ntf-card'; c.href = href; c.innerHTML = html;
  c.onclick = () => { c.remove(); setBadge(0); };
  box.prepend(c);
  while (box.children.length > 4) box.lastChild.remove();
  setTimeout(() => { c.classList.add('out'); setTimeout(() => c.remove(), 400); }, 12e3);
}
function renderDuckBtn() {
  let b = $('#duckBtn');
  if (!b) { b = document.createElement('button'); b.id = 'duckBtn'; b.type = 'button'; b.className = 'pill duck'; $('#aiPill').after(b); }
  const on = duckOn();
  b.classList.toggle('off', !on);
  b.innerHTML = `🐱 <span>${on ? T('Âm báo: bật') : T('Âm báo: tắt')}</span>`;
  b.title = on ? T('Mèo kêu meow meow khi có đơn mới hoặc tin nhắn mới của khách. Bấm để tắt.') : T('Bấm để bật tiếng mèo kêu khi có đơn mới hoặc tin nhắn mới.');
  b.onclick = () => { lsSet('pwh_duck', on ? 'off' : 'on'); renderDuckBtn(); if (!on) { quack('order'); toast(T('🐱 Đã bật âm báo đơn mới và tin nhắn mới')); } else toast(T('Đã tắt âm báo')); };
}
async function duckPoll() {
  let d; try { d = await api('/api/notify?' + new URLSearchParams({ o: lsGet('pwh_nt_o'), c: lsGet('pwh_nt_c') })); } catch (e) { return; }
  if (!d.live) return;
  const first = !lsGet('pwh_nt_o');
  // các tab cùng dùng chung mốc, tab nào thấy trước thì báo, tab khác không kêu lặp lại
  const newO = !first && d.orders.cursor > lsGet('pwh_nt_o') ? d.orders.total : 0;
  const newC = lsGet('pwh_nt_c') && d.chats.cursor > lsGet('pwh_nt_c') ? d.chats.items.length : 0;
  if (d.orders.cursor > lsGet('pwh_nt_o')) lsSet('pwh_nt_o', d.orders.cursor);
  if (d.chats.cursor > lsGet('pwh_nt_c') || !lsGet('pwh_nt_c')) lsSet('pwh_nt_c', d.chats.cursor || 1);
  if (!newO && !newC) return;
  if (newO) {
    const it = d.orders.items;
    duckCard(`<b>🐱 ${nf(newO)} ${T('đơn mới')}</b><span data-no-i18n>${it.slice(0, 3).map((x) => `${esc(x.id)} · ${nf(x.revenue)}đ · ${nf(x.qty)} SP`).join('<br>')}${newO > 3 ? '<br>…' : ''}</span>`, '#/orders');
  }
  if (newC) {
    d.chats.items.slice(0, 3).forEach((x) => duckCard(`<b>🐱 ${T('Tin nhắn mới')} · <span data-no-i18n>${esc(x.name)}</span></b><span data-no-i18n>${esc(x.last || '…')}</span>`, '#/cskh'));
  }
  if (!document.hasFocus()) setBadge(DUCK.badge + newO + newC);
  if (duckOn()) { quack(newO ? 'order' : 'chat'); if (newO && newC) setTimeout(() => quack('chat'), 1350); }
  if (newO && location.hash.startsWith('#/orders')) window.dispatchEvent(new Event('pwh:neworders'));
}
function startDuck() {
  renderDuckBtn();
  duckPoll();
  clearInterval(DUCK.timer); DUCK.timer = setInterval(duckPoll, 30e3);
}

// ================= BẢO VỆ (nhật ký ra vào) =================
async function openSecurity() {
  S.drawer = 'guard';
  $('#drawer').classList.add('on'); $('#drawerBg').classList.add('on');
  const d = await api('/api/security');
  const fmt = (ts) => new Date(ts).toLocaleString(LOC, { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
  $('#drawer').innerHTML = `
    <div class="dr-head">
      <div class="ava st-ok" style="background:#7d8aa322">🐺<span class="st"></span></div>
      <div><div class="nm">Security Guard</div><div class="rl">Canh cổng văn phòng · ghi lại mọi lượt đăng nhập</div></div>
      <button class="x" id="drClose" aria-label="Đóng">×</button>
    </div>
    <div class="dr-body">
      <div class="tasks-box"><b>Tình hình an ninh</b><ul>
        <li>Đăng nhập: ${d.authRequired ? '<b style="color:var(--green)">đang bật</b> 🔒' : '<b style="color:var(--red)">CHƯA BẬT</b> – ai có link cũng vào được'}</li>
        <li>Đăng nhập sai trong 24 giờ: <b>${d.failed24h}</b>${d.failed24h >= 5 ? ' ⚠️ nhiều bất thường, nên đổi mật khẩu' : ''}</li>
        <li>Sai 10 lần liên tiếp sẽ bị khóa 15 phút</li>
        <li>Ca trực bắt đầu: ${fmt(d.upSince)} (nhật ký lưu tạm, mất khi app khởi động lại)</li>
      </ul></div>
      ${d.events.length ? `<table class="t"><thead><tr><th>Thời gian</th><th>Tài khoản</th><th>IP</th><th>Kết quả</th></tr></thead><tbody>
        ${d.events.map((e) => `<tr><td class="num">${fmt(e.ts)}</td><td>${esc(e.user)}</td><td class="sku">${esc(e.ip)}</td><td><span class="tag ${e.ok ? 'g' : 'r'}">${e.ok ? '✓ ' : '✗ '}${esc(e.note)}</span></td></tr>`).join('')}
      </tbody></table>` : '<div class="empty">Chưa có lượt ra vào nào trong ca trực này 🐺</div>'}
    </div>`;
  $('#drClose').onclick = closeDrawer;
}

// ================= CSKH =================
// ================= CSKH: trả lời khách ngay trên web =================
const QUICK = ['Dạ Pet\'s Warehouse chào bạn ạ 🐾 Shop có thể hỗ trợ gì cho bạn ạ?', 'Dạ sản phẩm này shop còn hàng ạ, bạn đặt hàng là shop đóng gói gửi đi trong ngày nhé 🐶', 'Dạ đơn của bạn shop đã giao cho đơn vị vận chuyển rồi ạ, bạn theo dõi hành trình trong mục Đơn mua giúp shop nhé 🚚', 'Dạ shop rất tiếc về sự cố này 🙏 Bạn gửi giúp shop ảnh/video sản phẩm để shop xử lý đổi trả nhanh nhất nhé.', 'Dạ shop cảm ơn bạn nhiều ạ 🥰 Chúc Boss nhà mình luôn khỏe mạnh!'];
const fmtTs = (ts) => { if (!ts) return ''; const d = new Date(ts); const iso = d.toISOString(); const today = S.me.today; return iso.slice(0, 10) === today ? iso.slice(11, 16) : `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${iso.slice(11, 16)}`; };
async function pageCskh(el) {
  const C = S.cskh = S.cskh || { tab: 'chat', shop: 'all', conv: null, rvFilter: 'todo' };
  const AI_TAG = { replied: '🤖 AI Shopee đã trả lời · không cần phản hồi', cant: '⚠️ AI không trả lời được · kiểm tra Chờ phản hồi', handover: '🙋 Chat với Người bán · cần phản hồi', offwork: '🌙 Tin tự động ngoài giờ · cần phản hồi' };
  el.innerHTML = `<div class="stats" id="cStats"></div>
    <section class="card cs-card"><div class="card-head"><div class="tabs" id="csTabs"><button data-t="chat">💬 Tin nhắn</button><button data-t="review">⭐ Đánh giá</button><button data-t="kb">📚 Hỏi đáp mẫu</button></div>
      <div class="row" style="gap:8px"><select id="csShop"><option value="all">Tất cả shop</option>${S.me.shops.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select><button class="btn y sm" id="cAsk">🐶 Nhờ CSKH xử lý hết</button><a class="btn ghost sm" id="csTg" href="#/connect" title="Báo tin nhắn và đánh giá mới vào nhóm Telegram">📨 Telegram</a></div></div>
      <div id="csBody"></div></section>`;
  $('#csShop').value = C.shop;
  $('#csShop').onchange = (e) => { C.shop = e.target.value; C.conv = null; render(); };
  api('/api/telegram').then((t) => { const b = $('#csTg'); if (!b) return; b.innerHTML = t.linked ? `📨 Telegram: <span data-no-i18n>${esc(t.linked.title || 'đã nối')}</span>${t.open ? ` · ${nf(t.open)} chờ` : ''}` : t.configured ? '📨 Nối nhóm Telegram' : '📨 Bật thông báo Telegram'; }).catch(() => {});
  $('#cAsk').onclick = () => openDrawer('cskh', 'Soạn câu trả lời cho tất cả tin nhắn chưa trả lời và đánh giá 1–2 sao.');
  $('#csTabs').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) { C.tab = b.dataset.t; render(); } };
  const cc = await api('/api/cskh');
  const st = cc.stats;
  $('#cStats').innerHTML = [['⭐', 'Đánh giá TB (7 ngày)', (st.avgStars || 0).toFixed(2).replace('.', DEC), 'var(--yellow-l)'], ['🆘', 'Đánh giá 1–2 sao chưa trả lời', st.badReviews, st.badReviews ? 'var(--red-l)' : 'var(--green-l)'], ['💬', 'Đánh giá chưa trả lời', st.unansweredReviews, 'var(--purple-l)'], ['📝', 'Đánh giá 7 ngày', st.reviews7, 'var(--pink-l)']]
    .map(([i, t, v, bg]) => `<div class="stat"><div class="ic" style="background:${bg}">${i}</div><div><div class="t">${t}</div><div class="v num">${v}</div></div></div>`).join('');
  let timer = null;
  const stop = () => { clearInterval(timer); timer = null; };
  function render() {
    stop();
    document.querySelectorAll('#csTabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === C.tab));
    if (C.tab === 'chat') renderChat(); else if (C.tab === 'kb') renderKb(); else renderReviews();
  }
  // ---------- tin nhắn ----------
  function renderChat() {
    const body = $('#csBody');
    body.innerHTML = `${S.me.sample ? `<div class="banner">🧪 ${T('Đang dùng tin nhắn mẫu: tin bạn gửi chỉ hiện ở đây, không gửi cho khách thật.')}</div>` : ''}
      <details class="cs-rule"><summary>📋 ${T('Cách xử lý theo trường hợp')} <small>(${T('bot Telegram và danh sách bên dưới tự phân loại theo bảng này')})</small></summary>
        <table><thead><tr><th>${T('Trường hợp')}</th><th>${T('Cách xử lý')}</th><th>${T('App làm gì')}</th></tr></thead><tbody>
        <tr><td>🤖 ${T('AI Shopee tự động gửi câu trả lời')}</td><td><b class="ok">${T('Không cần phản hồi riêng')}</b></td><td>${T('Không báo Telegram, không tính vào Chưa trả lời')}</td></tr>
        <tr><td>⚠️ ${T('AI báo không thể trả lời, khách chưa nhắn tiếp')}</td><td><b class="w">${T('Kiểm tra trạng thái Chờ phản hồi')}</b></td><td>${T('Báo Telegram ⚠️, nhắc sau 30 phút, không tự gửi')}</td></tr>
        <tr><td>🙋 ${T('Khách nhấn "Chat với Người bán" và gửi yêu cầu')}</td><td><b class="bad">${T('Cần phản hồi')}</b></td><td>${T('Báo Telegram 🙋 kèm các câu khách đã hỏi AI')}</td></tr>
        <tr><td>💬 ${T('Khách gửi tin nhắn hoặc sticker trực tiếp')}</td><td><b class="bad">${T('Cần phản hồi')}</b></td><td>${T('Báo Telegram 💬, AI soạn sẵn câu trả lời')}</td></tr>
        <tr><td>🌙 ${T('Chỉ có tin tự động (chào khách, ngoài giờ)')}</td><td>${T('Không tính là đã trả lời')}</td><td>${T('Vẫn hiện trong Chưa trả lời nếu khách đang chờ')}</td></tr>
        </tbody></table></details>
      <div class="ch"><div class="ch-list"><div class="ch-tools"><input type="search" id="chQ" placeholder="Tìm khách…"><div class="tabs sm" id="chF"><button data-f="all" class="on">Tất cả</button><button data-f="todo">Chưa trả lời</button></div><select id="chTagF" title="${T('Lọc theo thẻ')}"><option value="">🏷 ${T('Tất cả thẻ')}</option></select></div><div id="chConvs" class="ch-convs"><div class="loading">Đang tải…</div></div></div>
      <div class="ch-main" id="chMain"><div class="empty">👈 ${T('Chọn một cuộc trò chuyện để xem và trả lời')}</div></div></div>`;
    let convs = [], f = 'all', q = '', tf = '';
    let TG = { defs: [], conv: {}, colors: [] };
    const tagKey = (c) => `${c.shop || ''}|${c.id}`;
    const tagsOf = (c) => (TG.conv[tagKey(c)] || []).map((id) => TG.defs.find((d) => d.id === id)).filter(Boolean);
    const chip = (d, on, extra = '') => `<button type="button" class="tg-chip ${on ? 'on' : ''}" style="--tg:${esc(d.color)}" data-tg="${esc(d.id)}" ${extra} data-no-i18n>${esc(d.name)}</button>`;
    const fillTagF = () => { const sel = $('#chTagF'); if (!sel) return; sel.innerHTML = `<option value="">🏷 ${T('Tất cả thẻ')}</option><option value="__none">${T('Chưa gắn thẻ')}</option>` + TG.defs.map((d) => { const n = Object.values(TG.conv).filter((a) => a.includes(d.id)).length; return `<option value="${esc(d.id)}">${esc(d.name)}${n ? ` (${n})` : ''}</option>`; }).join(''); sel.value = tf; };
    let onTags = null; const loadTags = async () => { TG = await api('/api/cskh/tags').catch(() => TG); fillTagF(); if (onTags) onTags(); };
    $('#chTagF').onchange = (e) => { tf = e.target.value; drawList(); };
    $('#chF').onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; f = b.dataset.f; $('#chF').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); drawList(); };
    $('#chQ').oninput = (e) => { q = e.target.value.toLowerCase(); drawList(); };
    $('#chConvs').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) openConv(convs.find((c) => c.id === b.dataset.c)); };
    function drawList() {
      const L = convs.filter((c) => (f === 'all' || !c.lastFromShop) && (!q || String(c.name).toLowerCase().includes(q)) && (!tf || (tf === '__none' ? !tagsOf(c).length : (TG.conv[tagKey(c)] || []).includes(tf))));
      $('#chConvs').innerHTML = L.length ? L.map((c) => `<button class="ch-conv ${C.conv?.id === c.id ? 'on' : ''}" data-c="${esc(c.id)}"><span class="ch-ava">${c.avatar ? `<img src="${esc(c.avatar)}" alt="">` : esc(String(c.name || '?').slice(0, 1).toUpperCase())}</span><span class="ch-mid"><b data-no-i18n>${esc(c.name)}</b>${c.ai === 'replied' || c.ai === 'cant' ? '' : `<span class="ch-last" data-no-i18n>${c.lastFromShop && !c.ai ? `<i>${T('Bạn')}:</i> ` : ''}${esc(c.last || '')}</span>`}${AI_TAG[c.ai] ? `<span class="ch-ai ${c.ai}">${AI_TAG[c.ai]}</span>` : ''}${tagsOf(c).length ? `<span class="ch-tgs">${tagsOf(c).map((d) => `<i class="tg-mini" style="--tg:${esc(d.color)}" data-no-i18n>${esc(d.name)}</i>`).join('')}</span>` : ''}</span><span class="ch-r"><small>${fmtTs(c.ts)}</small>${c.unread ? `<em>${c.unread}</em>` : !c.lastFromShop ? '<em class="w">!</em>' : ''}</span></button>`).join('') : `<div class="empty">${f === 'todo' ? T('Đã trả lời hết khách rồi 🎉') : T('Chưa có cuộc trò chuyện nào')}</div>`;
    }
    async function loadList(silent) {
      const r = await api('/api/cskh/chats?' + new URLSearchParams({ shop: C.shop })).catch((e) => ({ error: e.message, conversations: [] }));
      if (r.error && !r.conversations.length) {
        $('#chConvs').innerHTML = '';
        const perm = /permission|not_allow|forbidden|access|api_not|invalid_api|not_found/i.test(r.error);
        body.querySelector('.ch').classList.add('noperm');
        if (!perm) { $('#chMain').innerHTML = `<div class="ch-perm"><h3>⚠️ ${T('Chưa tải được tin nhắn')}</h3><p>${T('Shopee báo')}: <code>${esc(r.error)}</code></p><p class="hint">${T('Thử tải lại trang sau ít phút. Nếu vẫn lỗi, vào trang Kết nối xem shop có cần đăng nhập lại không.')}</p></div>`; stop(); return; }
        $('#chMain').innerHTML = `<div class="ch-perm"><h3>🔒 ${T('App chưa đọc được tin nhắn Shopee')}</h3><p>${T('Shopee báo')}: <code>${esc(r.error)}</code></p>
          <p>${T('Tin nhắn dùng nhóm API "Seller Chat" mà Shopee chỉ mở cho một số app. Cách xin quyền:')}</p>
          <ol><li>${T('Vào open.shopee.com → App List → app của bạn.')}</li><li>${T('Bấm "Need an API this App can\'t call?" cạnh mục Available APIs.')}</li><li>${T('Chọn nhóm Seller Chat (sellerchat), lý do: "Trả lời tin nhắn khách hàng của shop Pet\'s Warehouse từ hệ thống nội bộ".')}</li><li>${T('Khi Shopee duyệt, quay lại trang này là dùng được, không cần sửa gì thêm.')}</li></ol>
          <p class="hint">${T('Trong lúc chờ, tab ⭐ Đánh giá vẫn trả lời khách được.')}</p></div>`;
        stop(); return;
      }
      convs = r.conversations; drawList();
      if (!silent && C.conv) { const c = convs.find((x) => x.id === C.conv.id); if (c) openConv(c); }
    }
    async function openConv(c) {
      if (!c) return; C.conv = c; drawList();
      const main = $('#chMain');
      main.innerHTML = `<div class="ch-head"><b data-no-i18n>${esc(c.name)}</b><small>${esc(S.me.shops.find((s) => s.id === c.shop)?.name || '')}</small><span class="ch-htags" id="chHTags"></span><button type="button" class="btn ghost sm ch-tgbtn" id="chTgBtn">🏷 ${T('Gắn thẻ')} <span id="chTgArr">▾</span></button></div><div class="ch-msgs" id="chMsgs"><div class="loading">Đang tải…</div></div>
        <div class="ch-tagbox" id="chTagBox" hidden></div>
        <div class="ch-quick" id="chQuick">${QUICK.map((t, i) => `<button data-q="${i}" title="${esc(t)}" data-no-i18n>${esc(t.slice(0, 34))}…</button>`).join('')}</div>
        <div class="ch-compose"><textarea id="chTxt" rows="2" data-no-i18n placeholder="${T('Nhập tin nhắn… (Enter để gửi, Shift + Enter xuống dòng)')}"></textarea><div class="ch-btns"><button class="btn ghost sm" id="chAi" type="button">🐶 ${T('Gợi ý trả lời')}</button><button class="btn" id="chSend" type="button">${T('Gửi')} ➤</button></div></div>`;
      // 🏷 gắn thẻ: nút mở/ẩn, nhớ trạng thái
      let tagOpen = false; try { tagOpen = localStorage.getItem('pwh_cs_tagopen') === '1'; } catch (e) { /* bỏ qua */ }
      let tq = '';
      const drawHead = () => { const h = $('#chHTags'); if (h) h.innerHTML = tagsOf(c).map((d) => chip(d, true, `title="${T('Bấm để gỡ thẻ')}"`)).join(''); };
      const drawTagBox = () => {
        const box = $('#chTagBox'); if (!box) return; box.hidden = !tagOpen; $('#chTgArr').textContent = tagOpen ? '▴' : '▾'; $('#chTgBtn').classList.toggle('on', tagOpen);
        if (!tagOpen) return;
        const mine = new Set(TG.conv[tagKey(c)] || []);
        const ql = tq.toLowerCase(); const L = TG.defs.filter((d) => !ql || d.name.toLowerCase().includes(ql));
        box.innerHTML = `<div class="row" style="gap:6px;margin-bottom:8px"><input type="search" id="chTgQ" placeholder="${T('Tìm thẻ cần gắn')}" value="${esc(tq)}" style="flex:1" /><button type="button" class="btn ghost sm" id="chTgNew">＋ ${T('Thẻ mới')}</button><button type="button" class="btn ghost sm" id="chTgMng" title="${T('Sửa tên, màu, xóa thẻ')}">⚙</button><button type="button" class="btn ghost sm" id="chTgClose" title="${T('Ẩn')}">✕</button></div>
          <div class="tg-list" id="chTgList">${L.map((d) => chip(d, mine.has(d.id))).join('') || `<span class="hint">${T('Không có thẻ nào khớp')}${tq.trim() ? ` · <a href="#" id="chTgMake">＋ ${T('Tạo thẻ')} "${esc(tq.trim())}"</a>` : ''}</span>`}</div>`;
        const qi = $('#chTgQ'); qi.oninput = (e) => { tq = e.target.value; const pos = e.target.selectionStart; drawTagBox(); const n = $('#chTgQ'); n.focus(); n.setSelectionRange(pos, pos); };
        $('#chTgClose').onclick = () => setOpen(false);
        $('#chTgNew').onclick = () => editTag({ name: $('#chTgQ').value.trim() });
        $('#chTgMng').onclick = manageTags;
        const mk = $('#chTgMake'); if (mk) mk.onclick = (e) => { e.preventDefault(); editTag({ name: $('#chTgQ').value.trim() }, true); };
      };
      const setOpen = (v) => { tagOpen = v; try { localStorage.setItem('pwh_cs_tagopen', v ? '1' : '0'); } catch (e) { /* bỏ qua */ } drawTagBox(); };
      const toggleTag = async (id) => {
        const cur = new Set(TG.conv[tagKey(c)] || []); if (cur.has(id)) cur.delete(id); else cur.add(id);
        const r = await post('/api/cskh/tags/set', { shop: c.shop, id: c.id, tags: [...cur] }); if (r.error) return toast('⚠️ ' + r.error);
        if (r.tags.length) TG.conv[r.key] = r.tags; else delete TG.conv[r.key];
        drawHead(); drawTagBox(); drawList(); fillTagF();
      };
      const editTag = (d = {}, attach) => {
        let color = d.color || TG.colors[TG.defs.length % TG.colors.length] || '#a855f7';
        const m = openModal({ title: d.id ? '✏️ ' + T('Sửa thẻ') : '🏷 ' + T('Thẻ mới'), body: `<label class="fld"><span>${T('Tên thẻ')}</span><input id="tgN" maxlength="40" value="${esc(d.name || '')}" placeholder="${T('VD: ĐỔI SP, KHÁCH SỈ…')}"></label>
          <div class="fld"><span>${T('Màu')}</span><div class="tg-colors" id="tgC">${TG.colors.map((x) => `<button type="button" data-c="${x}" style="background:${x}" class="${x === color ? 'on' : ''}"></button>`).join('')}</div></div>
          <div class="fld"><span>${T('Xem trước')}</span><div id="tgP"></div></div>`,
          actions: [{ label: T('Hủy'), cls: 'ghost', onClick: (el, close) => close() }, { label: T('Lưu'), cls: 'y', onClick: async (el, close) => {
            const name = el.querySelector('#tgN').value.trim(); const r = await post('/api/cskh/tags/def', { id: d.id, name, color }); if (r.error) return toast('⚠️ ' + r.error);
            TG = r; fillTagF(); close();
            if (attach || !d.id) { const nd = TG.defs.find((x) => x.name.toLowerCase() === name.toLowerCase()); tq = ''; if (nd && attach !== false) await toggleTag(nd.id); else { drawTagBox(); } } else { drawHead(); drawTagBox(); drawList(); }
          } }] });
        const pv = () => { m.el.querySelector('#tgP').innerHTML = chip({ id: '', name: m.el.querySelector('#tgN').value || T('Tên thẻ'), color }, false) + ' ' + chip({ id: '', name: m.el.querySelector('#tgN').value || T('Tên thẻ'), color }, true); };
        m.el.querySelector('#tgC').onclick = (e) => { const b = e.target.closest('[data-c]'); if (!b) return; color = b.dataset.c; m.el.querySelectorAll('#tgC button').forEach((x) => x.classList.toggle('on', x === b)); pv(); };
        m.el.querySelector('#tgN').oninput = pv; pv(); setTimeout(() => m.el.querySelector('#tgN').focus(), 50);
      };
      const manageTags = () => {
        const m = openModal({ title: '⚙ ' + T('Quản lý thẻ'), wide: true, body: `<p class="hint" style="margin:0 0 8px">${T('Xóa thẻ sẽ gỡ thẻ đó khỏi mọi cuộc trò chuyện.')}</p><div id="tgM"></div>`, actions: [{ label: T('Xong'), cls: 'y', onClick: (el, close) => close() }] });
        const draw = () => { m.el.querySelector('#tgM').innerHTML = `<table class="t"><tbody>${TG.defs.map((d, i) => { const n = Object.values(TG.conv).filter((a) => a.includes(d.id)).length; return `<tr data-id="${esc(d.id)}"><td>${chip(d, true)}</td><td class="r muted">${nf(n)} ${T('cuộc trò chuyện')}</td><td class="r" style="white-space:nowrap"><button class="btn ghost sm" data-up ${i ? '' : 'disabled'}>↑</button> <button class="btn ghost sm" data-ed>${T('Sửa')}</button> <button class="btn ghost sm" data-del>${T('Xóa')}</button></td></tr>`; }).join('')}</tbody></table>`; };
        m.el.querySelector('#tgM').onclick = async (e) => {
          const tr = e.target.closest('tr[data-id]'); if (!tr) return; const d = TG.defs.find((x) => x.id === tr.dataset.id); if (!d) return;
          if (e.target.closest('[data-ed]')) { m.close(); editTag(d, false); return; }
          if (e.target.closest('[data-del]')) { if (!confirm(`${T('Xóa thẻ')} "${d.name}"?`)) return; TG = await post('/api/cskh/tags/def-delete', { id: d.id }); }
          if (e.target.closest('[data-up]')) { const ids = TG.defs.map((x) => x.id); const i = ids.indexOf(d.id); if (i > 0) { [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]]; TG = await post('/api/cskh/tags/reorder', { ids }); } }
          draw(); fillTagF(); drawHead(); drawTagBox(); drawList();
        };
        draw();
      };
      $('#chTgBtn').onclick = () => setOpen(!tagOpen);
      main.onclick = (e) => { const b = e.target.closest('.tg-chip[data-tg]'); if (!b || !b.dataset.tg || b.closest('.md')) return; if (b.closest('#chTagBox') || b.closest('#chHTags')) toggleTag(b.dataset.tg); };
      drawHead(); drawTagBox(); onTags = () => { if (C.conv === c) { drawHead(); drawTagBox(); } };
      let msgs = [];
      const drawMsgs = () => {
        const box = $('#chMsgs'); if (!box) return;
        box.innerHTML = msgs.length ? msgs.map((m) => `<div class="ch-msg ${m.fromShop ? 'me' : ''} ${m.auto ? 'auto' : ''}">${m.auto ? `<small class="ch-tag">🤖 ${T('Tin tự động')}</small>` : m.bundle ? `<small class="ch-tag">🙋 ${T('Khách bấm Chat với Người bán')}</small>` : ''}<div class="ch-bub" data-no-i18n>${m.image ? `<img src="${esc(m.image)}" alt="" loading="lazy">` : ''}${esc(m.text || (m.products?.length ? '' : m.sticker ? '[sticker]' : m.item ? `🛍️ ${m.item.name || '#' + m.item.id}` : m.order ? `📦 ${m.order}` : m.type && m.type !== 'text' ? `[${m.type}]` : ''))}${m.products?.length ? `<div class="ch-prods">${m.products.map((p) => `<a class="ch-prod" href="${esc(p.url)}" target="_blank" rel="noopener">${p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy">` : '<span>🛍️</span>'}<div><b>${esc(p.name)}</b><small>${vnd(p.price)}${p.priceMax && p.priceMax !== p.price ? ' – ' + vnd(p.priceMax) : ''} · ${T('tồn')} ${nf(p.stock)}${p.models ? ` · ${p.models} ${T('phân loại')}` : ''}</small></div></a>`).join('')}</div>` : ''}</div><small>${fmtTs(m.ts)}</small></div>`).join('') : `<div class="empty">${T('Chưa có tin nhắn')}</div>`;
        box.scrollTop = box.scrollHeight;
      };
      const r = await api('/api/cskh/messages?' + new URLSearchParams({ shop: c.shop, id: c.id, to_id: c.to_id })).catch((e) => ({ error: e.message }));
      if (r.error) { $('#chMsgs').innerHTML = `<div class="empty">⚠️ ${esc(r.error)}</div>`; return; }
      msgs = r.messages || []; c.unread = 0; { const real = msgs.filter((m) => !m.auto && !m.sys); if (c.ai !== 'replied' && c.ai !== 'cant' && real.length) c.lastFromShop = real[real.length - 1].fromShop; } drawList(); drawMsgs();
      const txt = $('#chTxt');
      $('#chQuick').onclick = (e) => { const b = e.target.closest('[data-q]'); if (b) { txt.value = QUICK[+b.dataset.q]; txt.focus(); } };
      $('#chAi').onclick = async () => {
        const btn = $('#chAi'); btn.disabled = true; btn.textContent = T('Đang soạn…');
        const lastBuyer = [...msgs].reverse().find((m) => !m.fromShop);
        const d = await api('/api/cskh/draft', { method: 'POST', body: JSON.stringify({ kind: 'chat', text: lastBuyer ? (lastBuyer.text || '') : (c.last || ''), history: msgs.map((m) => ({ fromShop: m.fromShop, text: m.text, items: m.items, type: m.type })), products: [...new Map(msgs.slice(-8).flatMap((m) => m.products || []).map((p) => [p.id, p])).values()].slice(0, 4) }) }).catch((e) => ({ error: e.message }));
        btn.disabled = false; btn.textContent = '🐶 ' + T('Gợi ý trả lời');
        if (d.text) { txt.value = d.text; txt.focus(); } else toast(d.error || T('Chưa soạn được'));
      };
      const sendNow = async () => {
        const t = txt.value.trim(); if (!t) return;
        const btn = $('#chSend'); btn.disabled = true;
        const res = await api('/api/cskh/send', { method: 'POST', body: JSON.stringify({ shop: c.shop, id: c.id, to_id: c.to_id, text: t }) }).catch((e) => ({ error: e.message }));
        btn.disabled = false;
        if (res.error) { toast('⚠️ ' + res.error); return; }
        msgs.push({ id: 'tmp' + Date.now(), fromShop: true, type: 'text', text: t, ts: Date.now() + 7 * 3600e3 });
        c.last = t; c.lastFromShop = true; c.ts = Date.now() + 7 * 3600e3; txt.value = ''; drawMsgs(); drawList();
        toast(res.demo ? T('Đã gửi (tin mẫu, không gửi cho khách thật)') : T('Đã gửi cho khách ✓'));
      };
      $('#chSend').onclick = sendNow;
      txt.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendNow(); } };
    }
    loadTags().then(() => drawList()); loadList();
    timer = setInterval(() => { if (!document.getElementById('chConvs')) { stop(); return; } loadList(true); }, 25000);
  }
  // ---------- đánh giá ----------
  // ---------- 📚 hỏi đáp mẫu (shop tự điền, AI học theo) ----------
  function renderKb() {
    const body = $('#csBody');
    let data = { list: [] }; let f = 'on'; let q = '';
    body.innerHTML = `<p class="hint" style="margin:0 0 12px">Điền những câu khách hay hỏi và câu trả lời chuẩn của shop (giao hàng, đổi trả, cách dùng sản phẩm, khuyến mãi…). <b>AI soạn trả lời trên web và Telegram sẽ dựa theo đây.</b> Câu nhân viên sửa tay rồi gửi trên Telegram được đưa vào <b>Đề xuất</b> để duyệt.</p>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center">
        <button class="btn y sm" id="kbAdd">➕ Thêm câu hỏi</button>
        <label class="btn ghost sm" style="cursor:pointer">⬆ Nhập Excel<input type="file" id="kbFile" accept=".xlsx,.xls,.csv" hidden></label>
        <button class="btn ghost sm" id="kbExp">⬇ Xuất Excel</button>
        <input type="search" id="kbQ" placeholder="Tìm câu hỏi…" style="flex:1;min-width:180px">
      </div>
      <div style="background:var(--purple-ll,#f6f4ff);border-radius:12px;padding:12px 14px;margin-bottom:12px"><b>🧪 Thử hỏi:</b>
        <div class="row" style="gap:8px;margin-top:8px"><input id="kbTry" placeholder="Gõ thử một câu khách hay hỏi…" style="flex:1"><button class="btn ghost sm" id="kbTryBtn">Tìm câu mẫu khớp</button></div><div id="kbTryOut" class="hint" style="margin:8px 0 0"></div></div>
      <div class="tabs sm" id="kbF" style="margin-bottom:10px"></div>
      <div id="kbList"><div class="loading">Đang tải…</div></div>`;
    const draw = () => {
      const on = data.list.filter((x) => x.status !== 'suggest'), sg = data.list.filter((x) => x.status === 'suggest');
      $('#kbF').innerHTML = `<button data-f="on" class="${f === 'on' ? 'on' : ''}">Đang dùng (${on.length})</button><button data-f="suggest" class="${f === 'suggest' ? 'on' : ''}">Đề xuất chờ duyệt (${sg.length})</button>`;
      const L = (f === 'on' ? on : sg).filter((x) => !q || (x.q + ' ' + x.a + ' ' + (x.tags || '')).toLowerCase().includes(q));
      $('#kbList').innerHTML = L.length ? L.map((x) => `<div class="kb-it" data-id="${esc(x.id)}">
          <div class="kb-q">❓ <span data-no-i18n>${esc(x.q)}</span>${x.tags ? ` <span class="tag n" data-no-i18n>${esc(x.tags)}</span>` : ''}</div>
          <div class="kb-a" data-no-i18n>${esc(x.a)}</div>
          <div class="kb-m"><span class="hint" style="margin:0">${x.by ? esc(x.by) + ' · ' : ''}${new Date(x.at).toLocaleDateString(LOC)}${x.uses ? ` · AI đã dùng ${nf(x.uses)} lần` : ''}</span>
            <span class="row" style="gap:6px">${x.status === 'suggest' ? '<button class="btn y sm" data-ok>✓ Duyệt</button>' : ''}<button class="btn ghost sm" data-ed>Sửa</button><button class="btn ghost sm" data-del>Xóa</button></span></div></div>`).join('')
        : `<div class="empty">${f === 'on' ? 'Chưa có câu hỏi mẫu nào. Bấm <b>➕ Thêm câu hỏi</b> hoặc nhập từ Excel (cột A: câu hỏi, cột B: câu trả lời, cột C: nhóm).' : 'Chưa có đề xuất. Khi nhân viên sửa câu trả lời rồi gửi trên Telegram, câu đó hiện ở đây để duyệt.'}</div>`;
    };
    const load = async () => { data = await api('/api/cskh/kb'); draw(); };
    const edit = (x = {}) => {
      const m = openModal({ title: x.id ? '✏️ Sửa câu hỏi mẫu' : '➕ Thêm câu hỏi mẫu', wide: true, body: `
        <label class="fld"><span>Khách hỏi (có thể ghi nhiều cách hỏi, cách nhau dấu /)</span><textarea id="kq" rows="2" placeholder="VD: Shop có giao hỏa tốc không? / ship nhanh trong ngày được không">${esc(x.q || '')}</textarea></label>
        <label class="fld"><span>Shop trả lời</span><textarea id="ka" rows="5" placeholder="Câu trả lời chuẩn của shop…">${esc(x.a || '')}</textarea></label>
        <label class="fld"><span>Nhóm (không bắt buộc)</span><input id="kt" value="${esc(x.tags || '')}" placeholder="VD: giao hàng, đổi trả, cát vệ sinh"></label>`,
        actions: [{ label: 'Hủy', cls: 'ghost', onClick: (el, close) => close() }, { label: x.status === 'suggest' ? '✓ Lưu và duyệt' : 'Lưu', cls: 'y', onClick: async (el, close) => {
          const r = await post('/api/cskh/kb/save', { id: x.id, q: el.querySelector('#kq').value, a: el.querySelector('#ka').value, tags: el.querySelector('#kt').value, status: 'on' });
          if (r.error) { toast('⚠️ ' + r.error); return; } data = r; close(); draw(); toast('✅ Đã lưu'); } }] });
      setTimeout(() => m.el.querySelector('#kq')?.focus(), 50);
    };
    $('#kbAdd').onclick = () => edit();
    $('#kbQ').oninput = (e) => { q = e.target.value.toLowerCase(); draw(); };
    $('#kbF').onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) { f = b.dataset.f; draw(); } };
    $('#kbList').onclick = async (e) => {
      const it = e.target.closest('.kb-it'); if (!it) return; const x = data.list.find((y) => y.id === it.dataset.id); if (!x) return;
      if (e.target.closest('[data-ed]')) edit(x);
      if (e.target.closest('[data-ok]')) { data = await post('/api/cskh/kb/save', { ...x, status: 'on' }); draw(); toast('✅ Đã duyệt, AI sẽ dùng câu này'); }
      if (e.target.closest('[data-del]')) { if (!confirm('Xóa câu hỏi mẫu này?')) return; data = await post('/api/cskh/kb/delete', { id: x.id }); draw(); }
    };
    const tryIt = async () => {
      const t = $('#kbTry').value.trim(); if (!t) return;
      const r = await post('/api/cskh/kb/test', { text: t });
      $('#kbTryOut').innerHTML = r.matches?.length ? r.matches.map((m) => `<div style="margin-top:4px"><b>${m.score}%</b> · <span data-no-i18n>${esc(m.q)}</span> → <i data-no-i18n>${esc(m.a.slice(0, 120))}${m.a.length > 120 ? '…' : ''}</i></div>`).join('') + '<div style="margin-top:6px">Từ 40% trở lên là AI dùng câu mẫu đó khi soạn trả lời.</div>' : 'Chưa có câu mẫu nào khớp. Nên thêm câu này vào Hỏi đáp mẫu.';
    };
    $('#kbTryBtn').onclick = tryIt; $('#kbTry').onkeydown = (e) => { if (e.key === 'Enter') tryIt(); };
    $('#kbExp').onclick = async () => {
      const XLSX = await loadSheetJS();
      const aoa = [['Câu hỏi', 'Câu trả lời', 'Nhóm', 'Trạng thái', 'Số lần AI dùng']].concat(data.list.map((x) => [x.q, x.a, x.tags || '', x.status === 'suggest' ? 'Đề xuất' : 'Đang dùng', x.uses || 0]));
      const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [50, 80, 18, 12, 14].map((w) => ({ wch: w }));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Hoi dap CSKH'); XLSX.writeFile(wb, 'hoi-dap-cskh.xlsx');
    };
    $('#kbFile').onchange = async (e) => {
      const file = e.target.files[0]; e.target.value = ''; if (!file) return;
      const XLSX = await loadSheetJS();
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const A = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '', blankrows: false });
      const nh = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
      let ci = { q: 0, a: 1, t: 2 }, start = 0;
      const h = (A[0] || []).map(nh);
      const fq = h.findIndex((x) => /hoi|question|cau khach/.test(x) && !/tra loi|dap/.test(x)), fa = h.findIndex((x) => /tra loi|dap|answer/.test(x)), ft = h.findIndex((x) => /nhom|tag|chu de/.test(x));
      if (fq >= 0 && fa >= 0) { ci = { q: fq, a: fa, t: ft }; start = 1; }
      const rows = A.slice(start).map((r) => ({ q: r[ci.q], a: r[ci.a], tags: ci.t >= 0 ? r[ci.t] : '' })).filter((r) => String(r.q || '').trim() && String(r.a || '').trim());
      if (!rows.length) { toast('⚠️ Không thấy dòng nào có cả câu hỏi và câu trả lời'); return; }
      const r = await post('/api/cskh/kb/import', { rows });
      if (r.error) { toast('⚠️ ' + r.error); return; }
      data = r; f = 'on'; draw(); toast(`✅ Đã nhập ${nf(r.added)} câu${r.dup ? `, bỏ ${nf(r.dup)} câu trùng` : ''}`);
    };
    load();
  }
  function renderReviews() {
    const body = $('#csBody');
    const L0 = () => cc.reviews.filter((r) => C.shop === 'all' || r.shop === C.shop);
    const FL = { todo: ['Chưa trả lời', (r) => !r.answered], bad: ['1–2 sao', (r) => r.stars <= 2], mid: ['3 sao', (r) => r.stars === 3], good: ['4–5 sao', (r) => r.stars >= 4], all: ['Tất cả', () => true] };
    body.innerHTML = `${S.me.sample ? `<div class="banner">🧪 ${T('Đang dùng đánh giá mẫu: câu trả lời không gửi lên Shopee.')}</div>` : ''}
      <div class="row" style="margin-bottom:12px;gap:8px"><div class="tabs" id="rvF">${Object.entries(FL).map(([k, [l, fn]]) => `<button data-f="${k}" class="${C.rvFilter === k ? 'on' : ''}">${l}<span class="c">${nf(L0().filter(fn).length)}</span></button>`).join('')}</div><span style="flex:1"></span>${S.me.sample ? '' : `<button class="btn ghost sm" id="rvRefresh">↻ ${T('Tải đánh giá mới')}</button>`}</div>
      <div id="rvList" class="rv-list"></div><div class="pager" id="rvPager"></div>`;
    let page = 1; const SIZE = 30;
    $('#rvF').onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; C.rvFilter = b.dataset.f; page = 1; $('#rvF').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); draw(); };
    if ($('#rvRefresh')) $('#rvRefresh').onclick = async () => { const b = $('#rvRefresh'); b.disabled = true; const r = await api('/api/cskh/review-refresh', { method: 'POST', body: '{}' }).catch((e) => ({ error: e.message })); b.disabled = false; if (r.error) toast('⚠️ ' + r.error); else { toast(T('Đã tải đánh giá mới')); const n = await api('/api/cskh'); cc.reviews = n.reviews; renderReviews(); } };
    $('#rvPager').onclick = (e) => { const b = e.target.closest('[data-pg]'); if (b) { page = +b.dataset.pg; draw(); } };
    function draw() {
      const L = L0().filter(FL[C.rvFilter][1]).sort((a, b) => (a.answered - b.answered) || (C.rvFilter === 'todo' ? a.stars - b.stars : 0) || String(b.time || b.date).localeCompare(String(a.time || a.date)));
      const pages = Math.max(1, Math.ceil(L.length / SIZE)); if (page > pages) page = pages;
      $('#rvList').innerHTML = L.length ? L.slice((page - 1) * SIZE, page * SIZE).map((r) => `<div class="rv ${r.stars <= 2 ? 'bad' : ''}" data-id="${esc(r.id)}">
          <div class="rv-top"><span class="rv-stars">${'★'.repeat(r.stars)}<i>${'★'.repeat(5 - r.stars)}</i></span><b data-no-i18n>${esc(r.product)}</b><span class="muted">· <span data-no-i18n>${esc(r.buyer || '')}</span> · ${esc(r.time || r.date)}${r.orderId ? ` · ${esc(r.orderId)}` : ''}</span><span style="flex:1"></span>${r.answered ? `<span class="tag g">${T('Đã trả lời')}</span>` : r.stars <= 2 ? `<span class="tag r">${T('Cần xử lý gấp')}</span>` : `<span class="tag n">${T('Chưa trả lời')}</span>`}</div>
          <div class="rv-text" data-no-i18n>${esc(r.text) || `<span class="muted">${T('(Khách không viết nội dung)')}</span>`}</div>
          ${r.media?.length ? `<div class="rv-media">${r.media.map((u) => `<img src="${esc(u)}" alt="" loading="lazy">`).join('')}</div>` : ''}
          ${r.answered ? `<div class="rv-reply"><b>${T('Shop trả lời')}:</b> <span data-no-i18n>${esc(r.reply || '')}</span></div>` : `<div class="rv-box"><textarea rows="2" data-no-i18n placeholder="${T('Viết câu trả lời cho khách…')}"></textarea><div class="ch-btns"><button class="btn ghost sm" data-ai>🐶 ${T('Gợi ý trả lời')}</button><button class="btn sm" data-send>${T('Gửi trả lời')}</button></div></div>`}
        </div>`).join('') : `<div class="empty">${T('Không có đánh giá nào')} 🎉</div>`;
      $('#rvPager').innerHTML = `${nf(L.length)} ${T('đánh giá')} · ${T('trang')} ${page}/${pages} ${page > 1 ? `<button class="btn ghost sm" data-pg="${page - 1}">←</button>` : ''}${page < pages ? `<button class="btn ghost sm" data-pg="${page + 1}">→</button>` : ''}`;
    }
    $('#rvList').onclick = async (e) => {
      const card = e.target.closest('.rv'); if (!card) return;
      const r = cc.reviews.find((x) => String(x.id) === card.dataset.id); if (!r) return;
      const ta = card.querySelector('textarea');
      if (e.target.closest('[data-ai]')) {
        const b = e.target.closest('[data-ai]'); b.disabled = true; b.textContent = T('Đang soạn…');
        const d = await api('/api/cskh/draft', { method: 'POST', body: JSON.stringify({ kind: 'review', text: r.text, stars: r.stars, product: r.product }) }).catch((er) => ({ error: er.message }));
        b.disabled = false; b.textContent = '🐶 ' + T('Gợi ý trả lời');
        if (d.text) { ta.value = d.text; ta.focus(); } else toast(d.error || T('Chưa soạn được'));
      }
      if (e.target.closest('[data-send]')) {
        const t = ta.value.trim(); if (!t) { ta.focus(); return; }
        const b = e.target.closest('[data-send]'); b.disabled = true;
        const res = await api('/api/cskh/review-reply', { method: 'POST', body: JSON.stringify({ shop: r.shop, id: r.id, text: t }) }).catch((er) => ({ error: er.message }));
        b.disabled = false;
        if (res.error) { toast('⚠️ ' + res.error); return; }
        r.answered = true; r.reply = t; draw();
        toast(res.demo ? T('Đã lưu (đánh giá mẫu, không gửi lên Shopee)') : T('Đã trả lời đánh giá trên Shopee ✓'));
      }
    };
    draw();
  }
  render();
}


boot();
