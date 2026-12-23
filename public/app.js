/* Phòng TMĐT · Pet's Warehouse – giao diện */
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
  office: ['Văn phòng', 'Tổng quan · 7 nhân viên AI làm việc cho Pet\'s Warehouse', pageOffice],
  orders: ['Đơn hàng', '30 ngày gần nhất · tất cả shop Shopee', pageOrders],
  ads: ['Quảng cáo theo giờ', 'Shopee Ads · chi phí, doanh thu và ROAS', pageAds],
  market: ['Nghiên cứu thị trường', 'So giá với Paddy, Petmart, Pet Choice', pageMarket],
  stock: ['Kho', 'Tồn kho, số ngày bán còn lại, lệch tồn với Shopee', pageStock],
  profit: ['Lợi nhuận & đối soát', 'Doanh thu − giá vốn − phí sàn − quảng cáo', pageProfit],
  connect: ['Kết nối Shopee', 'Lấy dữ liệu thật từ Shopee Open Platform', pageConnect],
  recon: ['Đối soát Shopee', 'Đối chiếu doanh thu thực tế với tiền sàn trả · đơn lệch được bôi đỏ', pageRecon],
  cskh: ['Chăm sóc khách hàng', 'Shopee chat & đánh giá · CSKH 🐶 soạn sẵn câu trả lời', pageCskh],
  translate: ['Dịch thuật', 'Dịch nhanh cho Sen: gõ, nói hoặc dán ảnh nhãn sản phẩm · dùng API của app, không cần tài khoản Claude', pageTranslate],
};
function route() {
  const p = (location.hash.match(/#\/(\w+)/) || [])[1] || 'office';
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
const STATUS_TAG = { cho_xac_nhan: 'y', cho_lay_hang: 'o', dang_giao: 'p', da_giao: 'g', da_huy: 'r', tra_hang: 'k' };
async function pageOrders(el) {
  el.innerHTML = `<section class="card">
    <div class="row" style="margin-bottom:12px"><div class="tabs" id="oTabs"></div></div>
    <div class="row" style="margin-bottom:12px">
      <select id="oShop"><option value="all">Tất cả shop</option>${S.me.shops.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>
      <input type="search" id="oQ" placeholder="Tìm mã đơn, SKU, tên sản phẩm…" style="min-width:280px" />
      <span class="spacer" style="flex:1"></span>
      <button class="btn y sm" id="oPack">📦 Nhờ Sales Admin lập danh sách đóng gói</button>
    </div>
    <div class="tbl-wrap" id="oTbl"><div class="loading">Đang tải…</div></div>
    <div class="pager" id="oPager"></div></section>`;
  const O = S.orders;
  $('#oShop').value = O.shop; $('#oQ').value = O.q;
  $('#oShop').onchange = (e) => { O.shop = e.target.value; O.page = 1; load(); };
  let t; $('#oQ').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { O.q = e.target.value; O.page = 1; load(); }, 300); };
  $('#oPack').onclick = () => openDrawer('admin-san', 'Lập danh sách đóng gói các đơn chờ lấy hàng theo SKU và chỉ ra đơn sắp quá hạn.');
  $('#oTabs').onclick = (e) => { const b = e.target.closest('[data-s]'); if (b) { O.status = b.dataset.s; O.page = 1; load(); } };
  $('#oPager').onclick = (e) => { const b = e.target.closest('[data-pg]'); if (b) { O.page = +b.dataset.pg; load(); } };
  async function load() {
    const d = await api('/api/orders?' + new URLSearchParams({ status: O.status, shop: O.shop, q: O.q, page: O.page }));
    const all = Object.values(d.counts).reduce((a, b) => a + b, 0);
    $('#oTabs').innerHTML = `<button data-s="all" class="${O.status === 'all' ? 'on' : ''}">Tất cả<span class="c">${nf(all)}</span></button>` + Object.entries(d.statusLabels).map(([k, l]) => `<button data-s="${k}" class="${O.status === k ? 'on' : ''}">${l}<span class="c">${nf(d.counts[k])}</span></button>`).join('');
    $('#oTbl').innerHTML = d.rows.length ? `<table class="t"><thead><tr><th>Mã đơn</th><th>Thời gian</th><th>Shop</th><th>Sản phẩm</th><th class="r">Tiền hàng</th><th>Trạng thái</th></tr></thead><tbody>
      ${d.rows.map((o) => `<tr><td><b>${o.id}</b><div class="sku">${o.buyer}</div></td><td class="num">${o.time}</td><td>${esc(o.shopName)}</td><td class="pn" style="font-weight:400">${esc(o.itemsText)}</td><td class="r num"><b>${vnd(o.revenue)}</b></td><td><span class="tag ${STATUS_TAG[o.status]}">${o.statusLabel}</span></td></tr>`).join('')}
      </tbody></table>` : '<div class="empty">Không có đơn nào 🐾</div>';
    const pages = Math.ceil(d.total / d.size);
    $('#oPager').innerHTML = `${nf(d.total)} đơn · trang ${d.page}/${Math.max(1, pages)} ${d.page > 1 ? `<button class="btn ghost sm" data-pg="${d.page - 1}">←</button>` : ''}${d.page < pages ? `<button class="btn ghost sm" data-pg="${d.page + 1}">→</button>` : ''}`;
  }
  load();
}

// ================= QUẢNG CÁO =================
async function pageAds(el) {
  el.innerHTML = `<div class="stats" id="aStats"></div>
    <section class="card"><div class="card-head"><div class="grow"><h2>📣 Chi phí và doanh thu ads theo giờ</h2><p class="hint" style="margin:0">Cột là chi phí từng shop, đường là doanh thu từ quảng cáo</p></div>
      <div class="row"><input type="date" id="aDate" /><button class="btn y sm" id="aAsk">🦜 Hỏi Tối ưu quảng cáo</button></div></div>
      <div class="chart-box"><canvas id="cAds"></canvas></div></section>
    <section class="card"><h2>Chiến dịch</h2><p class="hint">ROAS = doanh thu ads ÷ chi phí. Đỏ là dưới mục tiêu.</p><div class="tbl-wrap" id="aTbl"></div></section>`;
  $('#aDate').value = S.me.today; $('#aDate').max = S.me.today;
  $('#aDate').onchange = load;
  $('#aAsk').onclick = () => openDrawer('ads', 'Phân tích quảng cáo hôm nay: chiến dịch nào lỗ, nên tăng/giảm ngân sách ra sao, khung giờ nào hiệu quả?');
  async function load() {
    const d = await api('/api/ads?date=' + $('#aDate').value);
    const spend = d.campaigns.reduce((a, c) => a + c.spend, 0), rev = d.campaigns.reduce((a, c) => a + c.revenue, 0), clicks = d.campaigns.reduce((a, c) => a + c.clicks, 0);
    $('#aStats').innerHTML = [
      ['💸', 'Chi phí quảng cáo', vnd(spend), 'var(--pink-l)'], ['💜', 'Doanh thu từ ads', vnd(rev), 'var(--purple-l)'],
      ['🎯', 'ROAS', (spend ? rev / spend : 0).toFixed(2).replace('.', DEC), 'var(--yellow-l)'], ['🖱️', 'Lượt click · CPC TB', `${nf(clicks)} · ${vnd(clicks ? spend / clicks : 0)}`, 'var(--green-l)'],
    ].map(([i, t, v, bg]) => `<div class="stat"><div class="ic" style="background:${bg}">${i}</div><div><div class="t">${t}</div><div class="v num">${v}</div></div></div>`).join('');
    chart('cAds', {
      data: { labels: d.hours, datasets: [
        ...d.shops.map((s) => ({ type: 'bar', label: T('Chi phí · ') + s.name, data: s.spend, backgroundColor: s.color, stack: 's', borderRadius: 4, yAxisID: 'y' })),
        { type: 'line', label: T('Doanh thu ads'), data: d.hours.map((_, i) => d.shops.reduce((a, s) => a + s.revenue[i], 0)), borderColor: '#1f1b3a', backgroundColor: '#1f1b3a', tension: .35, pointRadius: 2, yAxisID: 'y1' },
      ] },
      options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } }, tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${vnd(c.raw)}` } } },
        scales: { x: { stacked: true, grid: { display: false } }, y: { ...gridOpts, stacked: true, title: { display: true, text: T('Chi phí') }, ticks: { callback: (v) => short(v) } }, y1: { position: 'right', grid: { display: false }, title: { display: true, text: T('Doanh thu') }, ticks: { callback: (v) => short(v) } } } },
    });
    $('#aTbl').innerHTML = `<table class="t"><thead><tr><th>Shop</th><th>Chiến dịch</th><th class="r">Chi phí</th><th class="r">Doanh thu</th><th class="r">ROAS / mục tiêu</th><th class="r">Click</th><th class="r">CPC</th><th>Nhận xét</th></tr></thead><tbody>
      ${d.campaigns.sort((a, b) => a.roas - b.roas).map((c) => { const ok = c.roas >= c.roasTarget; return `<tr><td>${esc(c.shopName)}</td><td class="pn">${esc(c.name)}</td><td class="r num">${vnd(c.spend)}</td><td class="r num">${vnd(c.revenue)}</td><td class="r num"><b class="${ok ? 'up' : 'down'}">${c.roas.toFixed(2)}</b> / ${c.roasTarget}</td><td class="r num">${nf(c.clicks)}</td><td class="r num">${vnd(c.cpc)}</td><td>${c.spend === 0 ? '<span class="tag n">Chưa chạy</span>' : ok ? (c.roas > c.roasTarget * 1.3 ? '<span class="tag g">Nên tăng ngân sách</span>' : '<span class="tag p">Đạt</span>') : '<span class="tag r">Dưới mục tiêu</span>'}</td></tr>`; }).join('')}
      </tbody></table>`;
  }
  load();
}

// ================= THỊ TRƯỜNG =================
async function pageMarket(el) {
  el.innerHTML = sampleNote() + `<div class="stats" id="kStats"></div><section class="card"><div class="card-head"><div class="grow"><h2>🔎 So giá với đối thủ hôm nay</h2><p class="hint" style="margin:0">Chênh lệch tính với giá rẻ nhất trong 3 đối thủ</p></div><button class="btn y sm" id="kAsk">🦉 Nhờ Nghiên cứu thị trường đề xuất giá</button></div><div class="tbl-wrap" id="kTbl"><div class="loading">Đang tải…</div></div></section>`;
  $('#kAsk').onclick = () => openDrawer('thi-truong', 'Đề xuất điều chỉnh giá cho các mã đang đắt hơn đối thủ, nhưng vẫn giữ lãi tối thiểu 18%.');
  const d = await api('/api/market');
  const hi = d.filter((x) => x.gap > 0.03).length, lo = d.filter((x) => x.gap < -0.03).length, promos = d.reduce((a, x) => a + x.competitors.filter((c) => c.promo).length, 0);
  $('#kStats').innerHTML = [['📊', 'Mã đang theo dõi', d.length, 'var(--purple-l)'], ['🔺', 'Đắt hơn đối thủ >3%', hi, 'var(--red-l)'], ['🔻', 'Rẻ hơn đối thủ >3%', lo, 'var(--green-l)'], ['🏷️', 'Khuyến mãi đối thủ', promos, 'var(--yellow-l)']]
    .map(([i, t, v, bg]) => `<div class="stat"><div class="ic" style="background:${bg}">${i}</div><div><div class="t">${t}</div><div class="v num">${v}</div></div></div>`).join('');
  const names = d[0].competitors.map((c) => c.name);
  $('#kTbl').innerHTML = `<table class="t"><thead><tr><th>Sản phẩm</th><th class="r">Giá PWH</th>${names.map((n) => `<th class="r">${n}</th>`).join('')}<th class="r">Chênh lệch</th></tr></thead><tbody>
    ${d.map((x) => `<tr><td class="pn">${esc(x.name)}<div class="sku">${x.sku}</div></td><td class="r num"><b>${vnd(x.our)}</b></td>${x.competitors.map((c) => `<td class="r num" ${c.price === x.cheapest ? 'style="background:#f3fbf6"' : ''}>${vnd(c.price)}${c.promo ? `<div><span class="tag y">${esc(c.promo)}</span></div>` : ''}</td>`).join('')}<td class="r"><span class="tag ${x.gap > 0.03 ? 'r' : x.gap < -0.03 ? 'g' : 'n'}">${x.gap > 0 ? '+' : ''}${pct(x.gap)}</span></td></tr>`).join('')}
    </tbody></table>`;
}

// ================= KHO =================
async function pageStock(el) {
  el.innerHTML = `<div class="stats" id="sStats"></div><section class="card"><div class="card-head"><div class="grow"><h2>🏷️ Tồn kho & số ngày bán còn lại</h2><p class="hint" style="margin:0">Tốc độ bán tính theo 14 ngày gần nhất. "Giữ cho đơn" là hàng của đơn chờ lấy/chờ xác nhận.</p></div><button class="btn y sm" id="sAsk">🐹 Nhờ Kho lập đơn nhập</button></div><div class="tbl-wrap" id="sTbl"><div class="loading">Đang tải…</div></div></section>`;
  $('#sAsk').onclick = () => openDrawer('kho', 'Lập đề xuất nhập hàng cho các mã sắp hết, đủ bán 21 ngày, và liệt kê mã lệch tồn với Shopee.');
  const d = await api('/api/inventory');
  const het = d.filter((x) => x.status === 'het').length, sap = d.filter((x) => x.status === 'sap_het').length, lech = d.filter((x) => x.shopeeStock !== x.stock).length;
  const value = d.reduce((a, x) => a + (x.stock || 0) * x.cost, 0);
  $('#sStats').innerHTML = [['🔴', 'Gần hết (< 3 ngày)', het, 'var(--red-l)'], ['🟡', 'Sắp hết (3–7 ngày)', sap, 'var(--yellow-l)'], ['⚖️', 'Lệch tồn với Shopee', lech, 'var(--pink-l)'], ['💼', 'Giá trị tồn (giá vốn)', short(value), 'var(--purple-l)']]
    .map(([i, t, v, bg]) => `<div class="stat"><div class="ic" style="background:${bg}">${i}</div><div><div class="t">${t}</div><div class="v num">${v}</div></div></div>`).join('');
  $('#sTbl').innerHTML = `<table class="t"><thead><tr><th>Sản phẩm</th><th class="r">Tồn kho</th><th class="r">Tồn Shopee</th><th class="r">Giữ cho đơn</th><th class="r">Đang về</th><th class="r">Bán/ngày</th><th>Còn bán được</th><th>Trạng thái</th></tr></thead><tbody>
    ${d.map((x) => { const c = Math.min(x.daysCover ?? 0, 30); const col = x.status === 'het' ? 'var(--red)' : x.status === 'sap_het' ? 'var(--yellow-d)' : 'var(--green)'; return `<tr><td class="pn">${esc(x.name)}<div class="sku">${x.sku}</div></td><td class="r num"><b>${x.stock == null ? '–' : nf(x.stock)}</b></td><td class="r num">${x.shopeeStock == null ? '–' : x.shopeeStock !== x.stock ? `<span class="tag k">${nf(x.shopeeStock)}</span>` : nf(x.shopeeStock)}</td><td class="r num">${nf(x.pending)}</td><td class="r num">${x.incoming ? nf(x.incoming) : '–'}</td><td class="r num">${String(x.avgDaily).replace('.', DEC)}</td><td><div class="row" style="gap:8px;flex-wrap:nowrap"><div class="bar" style="flex:1"><i style="width:${(c / 30) * 100}%;background:${col}"></i></div><span class="num" style="min-width:58px">${x.daysCover == null ? '–' : x.daysCover >= 999 ? '∞' : String(x.daysCover).replace('.', DEC) + ' ngày'}</span></div></td><td>${x.status === 'het' ? '<span class="tag r">Nhập gấp</span>' : x.status === 'sap_het' ? '<span class="tag y">Sắp hết</span>' : x.status === 'unknown' ? '<span class="tag n">Chưa có tồn</span>' : '<span class="tag g">Ổn</span>'}</td></tr>`; }).join('')}
    </tbody></table>`;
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
    ['Đơn thành công', 'success', 'n', 1],
    ['Đơn hoàn/trả hàng', 'returned', 'n', 1],
    ['Giá trị TB/đơn (AOV)', 'aov', 'm', 1],
  ]],
  ['DOANH THU', [
    ['Doanh thu trước hủy', 'gross', 'm'],
    ['− Đơn hủy', 'cancelRev', 'neg', 1],
    ['− Hàng hoàn về kho', 'returnRev', 'neg', 1],
    ['+ Bán lẻ', 'retail', 'm', 1],
    ['Doanh thu thuần', 'net', 'm', 0, null, 'strong'],
  ]],
  ['GIÁ VỐN', [
    ['Giá vốn hàng bán', 'cogs', 'neg'],
    ['Lãi gộp', 'grossProfit', 'm', 0, null, 'strong'],
    ['Biên lãi gộp', 'grossMargin', 'pct', 1],
  ]],
  ['PHÍ SÀN', [
    ['Phí cố định (4%)', 'feeFixed', 'neg', 1],
    ['Phí dịch vụ (3%)', 'feeService', 'neg', 1],
    ['Phí thanh toán (4,9%)', 'feePayment', 'neg', 1],
    ['Tổng phí sàn', 'fees', 'negpct', 0, 'feePct', 'strong'],
  ]],
  ['QUẢNG CÁO', [
    ['Shopee Ads', 'ads', 'negpct', 0, 'adsPct'],
    ['ROAS ước tính', 'roas', 'x', 1],
  ]],
  ['CHI PHÍ VẬN HÀNH', [
    ['Đóng gói (3.500đ/đơn)', 'packaging', 'neg', 1],
    ['Phiếu chi khác', 'otherOpex', 'neg', 1],
    ['Tổng chi phí vận hành', 'opex', 'neg', 0, null, 'strong'],
  ]],
  ['LÃI RÒNG', [
    ['Lãi ròng ước tính', 'netProfit', 'profit', 0, null, 'total'],
    ['Biên lãi ròng', 'netMargin', 'pct', 1],
  ]],
  ['DÒNG TIỀN', [
    ['Tiền sàn đã chuyển', 'received', 'm'],
    ['Tiền còn chờ về', 'pending', 'm', 1],
  ]],
];
function pnlCell(v, kind, extra) {
  if (kind === 'n') return v ? nf(v) : '–';
  if (kind === 'npct') return v ? `${nf(v)} <span class="muted">(${pct(extra)})</span>` : '–';
  if (kind === 'm') return v ? vnd(v) : '–';
  if (kind === 'neg') return v ? `<span class="neg">-${vnd(v)}</span>` : '–';
  if (kind === 'negpct') return v ? `<span class="neg">-${vnd(v)}</span> <span class="muted">(${pct(extra)})</span>` : '–';
  if (kind === 'pct') return pct(v);
  if (kind === 'x') return v ? v.toFixed(2).replace('.', DEC) + '×' : '–';
  if (kind === 'profit') return `<b class="${v >= 0 ? 'up' : 'down'}">${vnd(v)}</b>`;
  return v;
}

async function pageProfit(el) {
  let saved = []; try { saved = JSON.parse(localStorage.getItem('pwh_pnl_shops') || '[]'); } catch { /* trình duyệt chặn lưu */ }
  const st = { shops: saved, year: null };
  el.innerHTML = `
    <section class="card pnl-head">
      <div class="grow"><h2>Lợi nhuận <span class="h-sub">(đơn sàn + giá vốn + phiếu thu chi)</span></h2><p class="hint" style="margin:0" id="pAt"></p></div>
      <div class="row"><div id="pShops"></div><select id="pYear"></select><button class="btn y sm" id="pAsk">🐰 Hỏi Kế toán</button></div>
    </section>
    <section class="card">
      <h2>Lãi lỗ theo tháng</h2>
      <div class="ptiles" id="pTiles"><div class="loading">Đang tải…</div></div>
      <div class="chart-box sm" style="height:220px;margin:6px 0 14px"><canvas id="cPnl"></canvas></div>
      <div class="pnl-wrap" id="pTbl"></div>
      <p class="hint" style="margin:10px 0 0">* Tháng hiện tại chưa trọn tháng. Phí sàn giả định: cố định 4%, dịch vụ 3%, thanh toán 4,9%. Đóng gói 3.500đ/đơn thành công.</p>
    </section>
    <section class="card"><h2>🧾 Đối soát tiền về (30 ngày)</h2><p class="hint">Đơn đã giao thành công so với tiền Shopee chuyển về (sau 7 ngày). Phí sàn giả định: cố định 4%, dịch vụ 3%, thanh toán 4,9%.</p><div class="tbl-wrap" id="fFin"></div></section>`;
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
  async function load() {
    const d = await api('/api/pnl?' + new URLSearchParams({ shops: st.shops.join(','), year: st.year || '' }));
    if (!$('#pTbl')) return;
    if (!$('#pYear').options.length) { $('#pYear').innerHTML = d.years.map((y) => `<option value="${y}">${y}</option>`).join(''); $('#pYear').onchange = (e) => { st.year = e.target.value; load(); }; }
    if (!$('#pShops').firstChild) shopPicker($('#pShops'), d.allShops, st.shops, (ids) => { st.shops = ids.length === d.allShops.length ? [] : ids; try { localStorage.setItem('pwh_pnl_shops', JSON.stringify(st.shops)); } catch { /* bỏ qua */ } load(); if (finData) drawFin(); });
    $('#pAt').textContent = '✓ Tính lúc ' + new Date(d.computedAt).toLocaleString(LOC, { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
    const TT = d.total;
    const tiles = [
      [`Doanh thu thuần ${d.year}`, vnd(TT.net), `${nf(TT.success)} đơn · AOV ${vnd(TT.aov)}`, ''],
      ['Lãi gộp', vnd(TT.grossProfit), `Biên lãi gộp ${pct(TT.grossMargin)}`, ''],
      ['Phí sàn', vnd(TT.fees), `${pct(TT.feePct)} doanh thu thuần`, ''],
      ['Quảng cáo', vnd(TT.ads), `${pct(TT.adsPct)} doanh thu · ROAS ${TT.roas.toFixed(1).replace('.', DEC)}`, ''],
      ['Chi phí vận hành', vnd(TT.opex), `Đóng gói ${vnd(TT.packaging)} + phiếu chi ${vnd(TT.otherOpex)}`, ''],
      ['Lãi ròng ước tính', vnd(TT.netProfit), `Biên lãi ròng ${pct(TT.netMargin)}`, TT.netProfit >= 0 ? 'good' : 'bad'],
      ['Tiền sàn đã chuyển', vnd(TT.received), `Còn chờ về ${vnd(TT.pending)}`, ''],
    ];
    $('#pTiles').innerHTML = tiles.map(([t, v, sub, cls]) => `<div class="ptile ${cls}"><div class="t">${t}</div><div class="v num">${v}</div><div class="d">${sub}</div></div>`).join('');
    const cols = [...d.months, { ...TT, label: TT.label, isTotal: true }];
    $('#pTbl').innerHTML = `<table class="pnl"><thead><tr><th class="sticky">Chỉ số</th>${cols.map((c) => `<th class="r ${c.isTotal ? 'tot' : ''}">${c.label}${c.partial ? '*' : ''}</th>`).join('')}</tr></thead><tbody>
      ${PNL_ROWS.map(([sec, rows]) => `<tr class="sec"><td class="sticky">${sec}</td><td colspan="${cols.length}"></td></tr>` + rows.map(([name, k, kind, indent, extraKey, cls]) => `<tr class="${cls || ''}"><td class="sticky ${indent ? 'ind' : ''}">${name}</td>${cols.map((c) => `<td class="r num ${c.isTotal ? 'tot' : ''}">${pnlCell(c[k], kind, extraKey ? c[extraKey] : null)}</td>`).join('')}</tr>`).join('')).join('')}
      </tbody></table>`;
    chart('cPnl', {
      data: { labels: d.months.map((m) => m.label.slice(0, 3)), datasets: [
        { type: 'bar', label: T('Doanh thu thuần'), data: d.months.map((m) => m.net), backgroundColor: '#c9c4f5', borderRadius: 6, yAxisID: 'y', order: 2 },
        { type: 'bar', label: T('Lãi ròng ước tính'), data: d.months.map((m) => m.netProfit), backgroundColor: '#22A565', borderRadius: 6, yAxisID: 'y', order: 1 },
        { type: 'line', label: T('Biên lãi ròng'), data: d.months.map((m) => +(m.netMargin * 100).toFixed(1)), borderColor: '#F5B82E', backgroundColor: '#F5B82E', tension: 0.35, pointRadius: 3, yAxisID: 'y1', order: 0 },
      ] },
      options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } }, tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${c.dataset.yAxisID === 'y1' ? c.raw + '%' : vnd(c.raw)}` } } },
        scales: { x: { grid: { display: false } }, y: { ...gridOpts, ticks: { callback: (v) => short(v) } }, y1: { position: 'right', grid: { display: false }, ticks: { callback: (v) => v + '%' } } } },
    });
  }
  load();
  finData = await api('/api/finance?range=30d');
  if ($('#fFin')) drawFin();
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
      <div class="grow"><h2>🧾 Đối soát Shopee</h2><p class="hint" style="margin:0" id="rInfo">Đang mở file…</p></div>
      <div class="row">
        <select id="rFile" style="max-width:340px"></select>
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
  const st = { files: reconStore.list(), cur: 0, tab: 'all', carrier: '', q: '', zero: false };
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
  $('#rFile').onchange = (e) => { st.cur = +e.target.value; st.tab = 'all'; st.carrier = ''; render(); };
  $('#rDel').onclick = () => { if (!st.files.length) return; st.files.splice(st.cur, 1); st.cur = 0; reconStore.save(st.files); render(); };
  $('#rTabs').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) { st.tab = b.dataset.t; draw(); } };
  $('#rCarrier').onchange = (e) => { st.carrier = e.target.value; draw(); };
  let tq; $('#rQ').oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { st.q = e.target.value.trim().toLowerCase(); draw(); }, 200); };
  $('#rZero').onchange = (e) => { st.zero = e.target.checked; draw(); };

  let F, C, K, rowsAll;
  const num = (v) => (typeof v === 'number' ? v : v == null || v === '' ? 0 : Number(String(v).replace(/[^\d.-]/g, '')) || 0);
  const isBad = (r) => num(r[K.actual]) !== num(r[K.paid]);
  function render() {
    $('#rFile').innerHTML = st.files.length ? st.files.map((f, i) => `<option value="${i}">${esc(f.name)}</option>`).join('') : '<option>Chưa có file</option>';
    $('#rFile').value = String(st.cur);
    if (!st.files.length) { $('#rInfo').textContent = 'Chưa có file đối soát. Tải file Excel xuất từ Shopee lên để bắt đầu.'; $('#rTiles').innerHTML = ''; $('#rTbl').innerHTML = '<div class="empty">Chưa có dữ liệu 🐾</div>'; return; }
    F = st.files[st.cur]; C = F.columns;
    const ix = (n) => C.findIndex((c) => c.name === n);
    K = { order: ix('Mã đơn hàng'), status: ix('Trạng thái'), carrier: ix('Đơn vị vận chuyển'), track: ix('Mã vận đơn'), total: ix('Tổng giá trị'), est: ix('Doanh thu ước tính'), actual: ix('Doanh thu thực tế'), paid: ix('Sàn trả'), tx: ix('Mã giao dịch') };
    rowsAll = F.rows;
    const created = K.order >= 0 ? [...new Set(rowsAll.map((r) => r[ix('Ngày tạo')]).filter(Boolean))] : [];
    $('#rInfo').innerHTML = `${rowsAll.length} đơn · ${created.length ? 'ngày tạo ' + esc(created.slice(0, 3).join(', ')) + (created.length > 3 ? '…' : '') + ' · ' : ''}nhập lúc ${new Date(F.importedAt).toLocaleString(LOC, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}`;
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
      ['Tổng giá trị', vnd(total), 'Theo cột "Tổng giá trị"', ''],
      ['Phí và thuế', vnd(fees), total ? `${pct(Math.abs(fees) / total)} tổng giá trị` : '', ''],
      ['Doanh thu thực tế', vnd(sum(K.actual)), K.est >= 0 ? `Ước tính ${vnd(sum(K.est))}` : '', ''],
      ['Sàn trả', vnd(sum(K.paid)), 'Tiền Shopee đã trả', ''],
      ['Chênh lệch', vnd(diff), 'Sàn trả − Doanh thu thực tế', diff ? 'bad' : 'good'],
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
      ${R.map(({ row, bad }) => `<tr class="${bad ? 'bad' : ''}">${vis.map((c) => cell(c, row[c.i], bad) + (c.i === K.paid ? `<td class="r num sr3 ${bad ? 'hot' : 'ok0'}">${bad ? vnd(num(row[K.paid]) - num(row[K.actual])) : '✓'}</td>` : '')).join('')}</tr>`).join('')}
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
    XLSX.writeFile(wb, 'Don_lech_' + F.name.replace(/\.xlsx?$/i, '') + '.xlsx');
  };
  render();
}

// ================= KẾT NỐI SHOPEE =================
function sampleNote() { return S.me && !S.me.sample ? '<div class="banner">🧪 Trang này vẫn dùng <b>dữ liệu mẫu</b> (Shopee chưa có API cho phần này hoặc chưa được nối). Các trang đơn hàng, quảng cáo, kho, lợi nhuận đã dùng số thật.</div>' : ''; }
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
const TR_SPEECH = [['vi-VN', '🇻🇳 Tiếng Việt'], ['en-US', '🇬🇧 English'], ['zh-CN', '🇨🇳 中文'], ['ja-JP', '🇯🇵 日本語'], ['ko-KR', '🇰🇷 한국어'], ['th-TH', '🇹🇭 ไทย']];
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
  <p class="tr-hint">Mẹo: bấm "Nói" rồi nói, ngừng khoảng 1 giây là bản dịch tự hiện (micro vẫn nghe tiếp, bấm lần nữa để tắt). Ctrl + Enter để dịch nhanh. Văn bản dài (tối đa 50.000 ký tự) được chia nhỏ và dịch lần lượt. Tên thương hiệu, số liệu và đơn vị được giữ nguyên.</p>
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

  // micro: dùng nhận giọng nói có sẵn của Chrome / Edge
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = $$('trMic'); let rec = null, listening = false, base = '', micTimer = null;
  $$('trSpeech').onchange = (e) => localStorage.setItem('pwh_tr_speech', e.target.value);
  if (!SR) { mic.disabled = true; mic.title = T('Trình duyệt này không hỗ trợ nhận giọng nói. Dùng Chrome hoặc Edge để nói, hoặc gõ chữ.'); }
  mic.onclick = () => {
    if (!SR) { note('Trình duyệt này không hỗ trợ nhận giọng nói. Dùng Chrome hoặc Edge để nói, hoặc gõ chữ.'); return; }
    if (listening && rec) { rec.stop(); return; }
    clearImg(); note('');
    base = src.value.trim() ? src.value.trim() + ' ' : '';
    rec = new SR(); rec.lang = $$('trSpeech').value; rec.interimResults = true; rec.continuous = true;
    rec.onresult = (e) => {
      let fin = '', tmp = '';
      for (let k = e.resultIndex; k < e.results.length; k++) { const r = e.results[k]; if (r.isFinal) fin += r[0].transcript; else tmp += r[0].transcript; }
      if (fin) base = (base + fin).trim() + ' ';
      src.value = (base + tmp).slice(0, TR_LIMIT); count();
      // ngừng nói ~1 giây là tự dịch, micro vẫn nghe tiếp câu sau
      clearTimeout(micTimer);
      if (!tmp) micTimer = setTimeout(() => { if (src.value.trim() && src.value.trim() !== lastSrc) translate(); }, 900);
    };
    rec.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') note('Bạn đã chặn micro cho trang này. Bấm biểu tượng ổ khoá trên thanh địa chỉ để cho phép lại.'); else if (e.error !== 'no-speech' && e.error !== 'aborted') note('Không mở được micro: ' + e.error); };
    rec.onstart = () => { listening = true; mic.setAttribute('aria-pressed', 'true'); $$('trMicTxt').textContent = T('Đang nghe… bấm để dừng'); };
    rec.onend = () => {
      listening = false; mic.setAttribute('aria-pressed', 'false'); $$('trMicTxt').textContent = T('Nói'); clearTimeout(micTimer);
      if (src.value.trim() && src.value.trim() !== lastSrc && !busy) translate();
    };
    try { rec.start(); } catch (e) { note('Không mở được micro: ' + e.message); }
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
  labels(); count(); render(); reset();
}

function toast(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('on');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3800);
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
async function pageCskh(el) {
  el.innerHTML = sampleNote() + `<div class="stats" id="cStats"></div>
    <section class="card"><div class="card-head"><div class="grow"><h2>💬 Tin nhắn Shopee chat (2 ngày)</h2><p class="hint" style="margin:0">Bấm "Soạn trả lời" để CSKH 🐶 viết câu trả lời theo tồn kho và trạng thái đơn</p></div>
      <div class="row"><div class="tabs" id="cTabs"><button data-f="pending" class="on">Chưa trả lời</button><button data-f="all">Tất cả</button></div><button class="btn y sm" id="cAsk">🐶 Nhờ CSKH xử lý hết</button></div></div>
      <div class="tbl-wrap" id="cTbl"><div class="loading">Đang tải…</div></div></section>
    <section class="card"><h2>⭐ Đánh giá 7 ngày</h2><p class="hint">Đánh giá 1–2 sao cần phản hồi trong ngày để giữ điểm shop</p><div class="tbl-wrap" id="rTbl"></div></section>`;
  const d = await api('/api/cskh');
  const s = d.stats;
  $('#cStats').innerHTML = [['💬', 'Tin chưa trả lời', s.unreplied, s.unreplied ? 'var(--red-l)' : 'var(--green-l)'], ['⚡', 'Tỉ lệ trả lời · phản hồi TB', `${pct(s.replyRate, 0)} · ${s.avgReplyMin} phút`, 'var(--purple-l)'], ['⭐', 'Đánh giá TB (7 ngày)', s.avgStars.toFixed(2).replace('.', DEC), 'var(--yellow-l)'], ['📦', 'Yêu cầu đổi trả', s.returnRequests, 'var(--pink-l)']]
    .map(([i, t, v, bg]) => `<div class="stat"><div class="ic" style="background:${bg}">${i}</div><div><div class="t">${t}</div><div class="v num">${v}</div></div></div>`).join('');
  const TYPE = { ton_kho: ['Hỏi tồn kho', 'p'], giao_hang: ['Hỏi giao hàng', 'o'], hoa_toc: ['Hỏa tốc', 'o'], tu_van: ['Tư vấn', 'g'], freeship: ['Freeship', 'y'], doi_tra: ['Đổi trả', 'r'], si: ['Mua sỉ', 'k'] };
  let filter = 'pending';
  const draw = () => {
    document.querySelectorAll('#cTabs button').forEach((b) => b.classList.toggle('on', b.dataset.f === filter));
    const rows = filter === 'pending' ? d.chats.filter((c) => !c.replied).sort((a, b) => b.waitMin - a.waitMin) : d.chats;
    $('#cTbl').innerHTML = rows.length ? `<table class="t"><thead><tr><th>Thời gian</th><th>Shop · Khách</th><th>Tin nhắn</th><th>Loại</th><th class="r">Chờ</th><th></th></tr></thead><tbody>
      ${rows.map((c, i) => `<tr><td class="num">${c.time}</td><td>${esc(c.shopName)}<div class="sku">${c.buyer}</div></td><td class="pn" style="font-weight:400">${esc(c.text)}</td><td><span class="tag ${TYPE[c.type]?.[1] || 'n'}">${TYPE[c.type]?.[0] || c.type}</span></td>
        <td class="r num">${c.replied ? `<span class="tag g">Đã trả lời · ${c.waitMin}′</span>` : `<b class="${c.waitMin > 60 ? 'down' : ''}">${c.waitMin} phút</b>`}</td>
        <td>${c.replied ? '' : `<button class="btn ghost sm" data-i="${d.chats.indexOf(c)}">🐶 Soạn trả lời</button>`}</td></tr>`).join('')}
      </tbody></table>` : '<div class="empty">Đã trả lời hết khách rồi 🎉</div>';
  };
  draw();
  $('#cTabs').onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) { filter = b.dataset.f; draw(); } };
  $('#cTbl').onclick = (e) => { const b = e.target.closest('[data-i]'); if (!b) return; const c = d.chats[+b.dataset.i]; openDrawer('cskh', `Soạn câu trả lời cho khách ${c.buyer} (${c.shopName}, chờ ${c.waitMin} phút): "${c.text}" (SKU ${c.sku}, đơn ${c.orderId})`); };
  $('#cAsk').onclick = () => openDrawer('cskh', 'Soạn câu trả lời cho tất cả tin nhắn chưa trả lời và đánh giá 1–2 sao.');
  $('#rTbl').innerHTML = `<table class="t"><thead><tr><th>Ngày</th><th>Shop</th><th>Sản phẩm</th><th>Sao</th><th>Nội dung</th><th>Phản hồi</th></tr></thead><tbody>
    ${[...d.reviews].sort((a, b) => a.stars - b.stars || b.date.localeCompare(a.date)).map((r) => `<tr><td class="num">${r.date.slice(5).split('-').reverse().join('/')}</td><td>${esc(r.shopName)}</td><td class="pn" style="font-weight:400">${esc(r.product)}<div class="sku">${r.sku}</div></td><td style="white-space:nowrap">${'⭐'.repeat(r.stars)}</td><td>${esc(r.text)}</td><td>${r.answered ? '<span class="tag g">Đã phản hồi</span>' : r.stars <= 2 ? '<span class="tag r">Cần xử lý gấp</span>' : '<span class="tag n">Chưa</span>'}</td></tr>`).join('')}
    </tbody></table>`;
}

boot();
