// ⚡ Flash Sale của shop (Shopee Shop Flash Sale) — nằm trong menu Ads.
// Lịch tháng các khung đã đăng ký / còn trống, danh sách theo trạng thái, tạo hàng loạt nhiều khung + nhiều sản phẩm, mẫu đã lưu, phân tích khung giờ.
/* global S, T, esc, api, post, vnd, nf, openModal, toast, LOC */
async function pageFlash(el) {
  const F = (() => { try { return { shop: 'all', tab: 'plan', ...JSON.parse(localStorage.getItem('pwh_fs') || '{}') }; } catch (e) { return { shop: 'all', tab: 'plan' }; } })();
  const shops = S.me.shops || [];
  if (F.shop !== 'all' && !shops.some((s) => s.id === F.shop)) F.shop = 'all';
  const saveF = () => { try { localStorage.setItem('pwh_fs', JSON.stringify({ shop: F.shop, tab: F.tab, set: F.set })); } catch (e) { /* bỏ qua */ } };
  const todayStr = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  let month = todayStr().slice(0, 7), sel = null, cal = null, tpls = [], lastList = [];
  const fmtD = (d) => d.split('-').reverse().join('/');
  const addD = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
  const one = () => (F.shop !== 'all' ? F.shop : shops.length === 1 ? shops[0].id : '');
  const shopName = (id) => shops.find((s) => s.id === id)?.short || shops.find((s) => s.id === id)?.name || id;

  el.innerHTML = `<section class="card fs-card">
    <div class="fs-head"><h2>⚡ Shopee Flash Sale</h2>
      <div class="row" style="gap:8px;flex-wrap:wrap">
        <select id="fsShop">${shops.length > 1 ? '<option value="all">Tất cả shop</option>' : ''}${shops.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>
        <button class="btn ghost sm" id="fsReload" title="Tải lại" type="button">↻</button>
        <label class="btn ghost sm" style="cursor:pointer" title="${T('File Excel theo mẫu Shopee: Mã sản phẩm | Mã phân loại hàng | Giá đã giảm')}">⬆ ${T('Nhập file')}<input type="file" id="fsFile" accept=".xlsx,.xls,.csv" hidden></label>
        <button class="btn sm fs-new" id="fsNew" type="button">⚡ Tạo Flash Sale hàng loạt</button>
      </div></div>
    <div class="fs-mon"><button class="btn ghost sm" id="fsPrev" type="button">‹</button><b id="fsMonth"></b><button class="btn ghost sm" id="fsNext" type="button">›</button>
      <span class="hint" id="fsSum" style="margin:0"></span><span class="grow"></span>
      <span class="fs-leg"><i class="ok"></i>Đã ĐK <i class="no"></i>Chưa ĐK (Shopee đang mở khung)</span></div>
    <div class="fs-cal" id="fsCal"><div class="loading">Đang tải lịch Flash Sale…</div></div>
    <div class="tabs sm fs-tabs" id="fsTabs"></div>
    <div id="fsBody"></div>
  </section>
  <section class="card fs-create" id="fsCreate" hidden></section>`;
  const $f = (id) => el.querySelector('#' + id);
  $f('fsShop').value = shops.length > 1 ? F.shop : (shops[0]?.id || '');
  if (shops.length === 1) F.shop = shops[0].id;
  $f('fsShop').onchange = (e) => { F.shop = e.target.value; saveF(); loadCal(); };
  $f('fsReload').onclick = () => loadCal();
  $f('fsPrev').onclick = () => { const [y, m] = month.split('-').map(Number); month = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7); sel = null; loadCal(); };
  $f('fsNext').onclick = () => { const [y, m] = month.split('-').map(Number); month = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); sel = null; loadCal(); };
  $f('fsNew').onclick = () => openCreate({});
  $f('fsFile').onchange = (e) => { const file = e.target.files[0]; e.target.value = ''; if (file) openCreate({ file }); };

  async function loadCal() {
    $f('fsMonth').textContent = `${T('Tháng')} ${month.slice(5)}/${month.slice(0, 4)}`;
    $f('fsCal').innerHTML = '<div class="loading">Đang tải lịch Flash Sale…</div>';
    cal = await api(`/api/fs/calendar?shop=${encodeURIComponent(F.shop)}&month=${month}`).catch((e) => ({ error: e.message }));
    if (cal.error) { $f('fsCal').innerHTML = `<div class="empty">⚠️ ${esc(cal.error)}</div>`; $f('fsSum').textContent = ''; drawTabs(); drawBody(); return; }
    if (!sel || sel.slice(0, 7) !== month) {
      const t = todayStr(); const firstOpen = Object.keys(cal.days).filter((d) => d >= t && cal.days[d].open).sort()[0];
      sel = month === t.slice(0, 7) ? (firstOpen || t) : month + '-01';
    }
    drawCal(); drawTabs(); drawBody();
    if (cal.errors?.length) toast('⚠️ ' + cal.errors[0]);
  }
  function drawCal() {
    const [y, m] = month.split('-').map(Number); const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; const t = todayStr();
    let html = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((x) => `<div class="fs-dow">${T(x)}</div>`).join('') + '<div class="fs-day empty"></div>'.repeat(first);
    let regN = 0, regDays = 0, openDays = 0;
    for (let i = 1; i <= n; i++) {
      const d = `${month}-${String(i).padStart(2, '0')}`; const x = cal.days[d] || {};
      if (x.reg) { regN += x.reg; regDays++; }
      const open = d >= t && x.open > 0; if (open) openDays++;
      const cls = x.reg ? 'ok' : open ? 'no' : '';
      html += `<button type="button" class="fs-day ${cls} ${d === sel ? 'sel' : ''} ${d === t ? 'today' : ''} ${d < t ? 'past' : ''}" data-d="${d}"><b>${i}</b>${x.reg ? `<span class="g">${x.reg} ${T('slot')}</span>` : open ? `<span class="r">${T('Chưa ĐK')}</span>` : ''}${open ? `<small>${x.open} ${T('khung mở')}</small>` : x.reg ? `<small>${x.items} ${T('SP')}</small>` : ''}</button>`;
    }
    $f('fsCal').innerHTML = html;
    $f('fsSum').innerHTML = `${T('Đã đăng ký')} <b>${regN}</b> ${T('khung')} / <b>${regDays}</b> ${T('ngày')}${openDays ? ` · <span class="bad">${openDays} ${T('ngày tới còn khung chưa đăng ký')}</span>` : ''}`;
    $f('fsCal').onclick = (e) => { const b = e.target.closest('[data-d]'); if (!b) return; sel = b.dataset.d; F.tab = 'plan'; drawCal(); drawTabs(); drawBody(); };
  }
  function drawTabs() {
    const c = cal?.counts || {};
    const tabs = [['plan', '🗓 ' + T('Lên lịch')], ['upcoming', `${T('Sắp diễn ra')} (${c.upcoming || 0})`], ['ongoing', `${T('Đang diễn ra')} (${c.ongoing || 0})`], ['expired', `${T('Đã kết thúc')} (${c.expired || 0})`], ['tpl', '💾 ' + T('Đã lưu')], ['ana', '📊 ' + T('Phân tích khung giờ')]];
    $f('fsTabs').innerHTML = tabs.map(([k, l]) => `<button type="button" data-t="${k}" class="${F.tab === k ? 'on' : ''}">${l}</button>`).join('');
    $f('fsTabs').onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; F.tab = b.dataset.t; saveF(); drawTabs(); drawBody(); };
  }
  const saleRow = (f) => `<div class="fs-row" data-fs="${f.id}" data-shop="${f.shop}">
      <div class="grow"><b>${T('Khung giờ')} ${fmtD(f.day)} · ${f.label}</b>${F.shop === 'all' && shops.length > 1 ? ` <span class="tag n">${esc(shopName(f.shop))}</span>` : ''}
      <div class="hint" style="margin:2px 0 0">${f.status === 2 ? `⏸ ${T('Đang tắt')}` : f.status === 3 ? `⛔ ${T('Shopee từ chối')}` : f.type === 2 ? `🔥 ${T('Đang diễn ra')}` : f.type === 3 ? T('Đã kết thúc') : `✅ ${T('Đã đăng ký')}`} · ${f.enabled}/${f.items} ${T('sản phẩm bật')}${f.type !== 1 || f.clicks ? ` · 👆 ${nf(f.clicks)} ${T('lượt bấm')} · 🔔 ${nf(f.reminders)} ${T('lượt nhắc')}` : ''}</div></div>
      <div class="row" style="gap:6px"><button class="btn ghost sm" data-a="view" type="button">👁 ${T('Xem SP')}</button>${f.items ? `<button class="btn ghost sm" data-a="copy" type="button" title="${T('Tạo Flash Sale mới với cùng sản phẩm, giá, số lượng')}">📋 ${T('Sao chép')}</button>` : ''}${f.type === 1 && f.status !== 3 ? `<button class="btn ghost sm" data-a="toggle" type="button">${f.status === 2 ? '▶ ' + T('Bật') : '⏸ ' + T('Tắt')}</button><button class="btn ghost sm" data-a="add" type="button">➕ ${T('Thêm SP')}</button><button class="btn ghost sm" data-a="del" type="button">🗑</button>` : ''}</div></div>`;
  async function drawBody() {
    const box = $f('fsBody');
    if (!cal || cal.error) { box.innerHTML = ''; return; }
    if (F.tab === 'plan') {
      const regs = cal.sales.filter((f) => f.day === sel);
      const open = cal.open.filter((s) => s.day === sel && !s.registered);
      const past = sel < todayStr();
      const openRow = (s) => `<label class="fs-row"><input type="checkbox" class="fs-ck" value="${s.id}" data-shop="${s.shop}"><div class="grow"><b>${T('Khung giờ')} ${fmtD(s.day)} · ${s.label}</b>${F.shop === 'all' && shops.length > 1 ? ` <span class="tag n">${esc(shopName(s.shop))}</span>` : ''}<div class="hint" style="margin:2px 0 0">${T('Còn trống — có thể đăng ký')}</div></div><button class="btn ghost sm" data-one="${s.id}" data-shop="${s.shop}" type="button">⚡ ${T('Tạo FS khung này')}</button></label>`;
      const rows = [...regs.map((f) => ({ t: f.start, h: saleRow(f) })), ...open.map((x) => ({ t: x.start, h: openRow(x) }))].sort((a, b) => a.t - b.t);
      const copyDay = regs.filter((f) => f.items).length > 1 ? `<button class="btn ghost sm" id="fsCopyDay" type="button">📋 ${T('Sao chép cả ngày này')} (${regs.filter((f) => f.items).length} ${T('khung')})</button>` : '';
      box.innerHTML = `<div class="row" style="justify-content:space-between;align-items:center"><h3 class="fs-h3">${T('Ngày')} ${fmtD(sel)}</h3>${copyDay}</div>${rows.map((x) => x.h).join('')}
        ${!regs.length && !open.length ? `<div class="empty">${past ? T('Ngày này không có Flash Sale.') : sel > addD(todayStr(), 6) ? T('Shopee thường chỉ mở khung giờ cho vài ngày tới. Chọn ngày gần hơn.') : T('Shopee chưa mở khung giờ nào cho ngày này.')}</div>` : ''}
        ${open.length ? `<div class="row" style="gap:10px;margin-top:10px"><label class="row" style="gap:6px"><input type="checkbox" id="fsAll"> ${T('Chọn tất cả')}</label><button class="btn ghost sm" id="fsPick" type="button">⚡ ${T('Tạo Flash Sale cho khung đã chọn')}</button></div>` : ''}`;
      box.querySelector('#fsAll')?.addEventListener('change', (e) => box.querySelectorAll('.fs-ck').forEach((c) => { c.checked = e.target.checked; }));
      box.querySelector('#fsPick')?.addEventListener('click', () => { const ck = [...box.querySelectorAll('.fs-ck:checked')]; if (!ck.length) return toast(T('Chưa chọn khung giờ nào')); openCreate({ slots: ck.map((c) => Number(c.value)), shop: ck[0].dataset.shop, from: sel, to: sel }); });
      box.querySelectorAll('[data-one]').forEach((b) => { b.onclick = (e) => { e.preventDefault(); openCreate({ slots: [Number(b.dataset.one)], shop: b.dataset.shop, from: sel, to: sel }); }; });
      box.querySelector('#fsCopyDay')?.addEventListener('click', () => copyFrom(regs.filter((f) => f.items)));
      bindRows(box); return;
    }
    if (['upcoming', 'ongoing', 'expired'].includes(F.tab)) {
      box.innerHTML = '<div class="loading">Đang tải…</div>';
      const r = await api(`/api/fs/list?shop=${encodeURIComponent(F.shop)}&type=${{ upcoming: 1, ongoing: 2, expired: 3 }[F.tab]}`);
      if (r.error) { box.innerHTML = `<div class="empty">⚠️ ${esc(r.error)}</div>`; return; }
      const L = F.tab === 'expired' ? r.list.slice().reverse() : r.list; lastList = r.list;
      box.innerHTML = L.length ? L.slice(0, 100).map(saleRow).join('') : `<div class="empty">${T('Không có Flash Sale nào.')}</div>`;
      bindRows(box); return;
    }
    if (F.tab === 'tpl') {
      const r = await api('/api/fs/tpl'); tpls = r.list || [];
      box.innerHTML = tpls.length ? tpls.map((t) => `<div class="fs-row" data-tpl="${t.id}"><div class="grow"><b data-no-i18n>💾 ${esc(t.name)}</b><div class="hint" style="margin:2px 0 0">${t.items.length} ${T('phân loại')} · ${T('giảm')} ${t.settings?.pct ?? '—'}% · ${new Date(t.at).toLocaleDateString(LOC)}${t.by ? ' · ' + esc(t.by) : ''}</div></div><div class="row" style="gap:6px"><button class="btn y sm" data-a="use" type="button">${T('Dùng mẫu')}</button><button class="btn ghost sm" data-a="deltpl" type="button">🗑</button></div></div>`).join('')
        : `<div class="empty">${T('Chưa có mẫu nào. Trong bảng tạo Flash Sale, đặt tên mẫu rồi bấm 💾 Lưu thành mẫu để lần sau dùng lại.')}</div>`;
      box.onclick = async (e) => {
        const row = e.target.closest('[data-tpl]'); if (!row) return; const t = tpls.find((x) => x.id === row.dataset.tpl);
        if (e.target.closest('[data-a=use]')) openCreate({ tpl: t, shop: t.shop });
        if (e.target.closest('[data-a=deltpl]')) { if (!confirm(T('Xóa mẫu này?'))) return; tpls = (await post('/api/fs/tpl/delete', { id: t.id })).list; drawBody(); }
      };
      return;
    }
    if (F.tab === 'ana') {
      box.innerHTML = '<div class="loading">Đang phân tích…</div>';
      const a = await api(`/api/fs/analysis?shop=${encodeURIComponent(F.shop)}&days=30`);
      if (a.error) { box.innerHTML = `<div class="empty">⚠️ ${esc(a.error)}</div>`; return; }
      const mx = Math.max(...a.bands.map((b) => b.perHour), 0.0001);
      box.innerHTML = `<p class="hint">${T('Đơn hàng Shopee')} ${fmtD(a.from)} – ${fmtD(a.to)} (${a.days} ${T('ngày')}) ${T('chia theo các khung giờ Flash Sale, kèm hiệu quả các Flash Sale đã chạy')} (${a.pastCount}).${a.live ? '' : ' ' + T('(dữ liệu mẫu)')}</p>
        <div class="tbl-wrap"><table class="tbl fs-ana"><thead><tr><th>${T('Khung giờ')}</th><th>${T('Đơn / giờ')}</th><th class="num">${T('Đơn TB/ngày')}</th><th class="num">${T('Doanh thu')} (${a.days}d)</th><th class="num">${T('FS đã chạy')}</th><th class="num">${T('Lượt bấm TB')}</th><th class="num">${T('Lượt nhắc TB')}</th><th class="num">${T('Đơn TB khi có FS')}</th></tr></thead><tbody>
        ${a.bands.map((b) => `<tr class="${a.best.includes(b.label) ? 'best' : ''}"><td><b>${b.label}</b>${a.best[0] === b.label ? ' ⭐' : ''}</td><td><div class="fs-bar"><i style="width:${Math.round((b.perHour / mx) * 100)}%"></i><span>${b.perHour.toFixed(2)}</span></div></td><td class="num">${b.perDay.toFixed(1)}</td><td class="num">${vnd(b.revenue)}</td><td class="num">${b.fs ? b.fs.runs : '—'}</td><td class="num">${b.fs ? nf(b.fs.clicks / b.fs.runs) : '—'}</td><td class="num">${b.fs ? nf(b.fs.reminders / b.fs.runs) : '—'}</td><td class="num">${b.fs ? (b.fs.orders / b.fs.runs).toFixed(1) : '—'}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="fs-tip">💡 ${T('Khung giờ khách mua nhiều nhất')}: <b>${a.best.join(', ')}</b>. ${T('Nên đăng ký Flash Sale vào các khung này trước, và so cột "Đơn TB khi có FS" với "Đơn TB/ngày" để xem Flash Sale có kéo thêm đơn không.')}</div>`;
    }
  }
  function bindRows(box) {
    box.querySelectorAll('.fs-row[data-fs]').forEach((row) => {
      const id = row.dataset.fs, shop = row.dataset.shop;
      row.querySelector('[data-a=view]')?.addEventListener('click', () => viewItems(shop, id, row.querySelector('b').textContent));
      row.querySelector('[data-a=copy]')?.addEventListener('click', () => { const f = (cal.sales || []).find((x) => String(x.id) === id) || lastList.find((x) => String(x.id) === id); if (f) copyFrom([f]); });
      row.querySelector('[data-a=toggle]')?.addEventListener('click', async (e) => {
        const on = e.target.textContent.includes(T('Bật')); const r = await post('/api/fs/status', { shop, id, status: on ? 1 : 2 });
        if (r.error) return toast('⚠️ ' + r.error); toast(on ? '▶ ' + T('Đã bật Flash Sale') : '⏸ ' + T('Đã tắt Flash Sale')); loadCal();
      });
      row.querySelector('[data-a=add]')?.addEventListener('click', () => { const f = cal.sales.find((x) => String(x.id) === id); openCreate({ shop, fsSlot: f ? f.slot : null, from: f?.day, to: f?.day }); });
      row.querySelector('[data-a=del]')?.addEventListener('click', async () => {
        if (!confirm(T('Xóa Flash Sale này trên Shopee? Chỉ xóa được Flash Sale chưa diễn ra.'))) return;
        const r = await post('/api/fs/delete', { shop, id }); if (r.error) return toast('⚠️ ' + r.error); toast('🗑 ' + T('Đã xóa')); loadCal();
      });
    });
  }
  // 📋 sao chép Flash Sale cũ: lấy sản phẩm, giá, số lượng, giới hạn của 1 hoặc nhiều khung → mở bảng tạo với các khung giờ giống vậy
  async function copyFrom(list) {
    if (!list.length) return; const shop = list[0].shop;
    toast('📋 ' + T('Đang lấy sản phẩm của Flash Sale cũ…'));
    const rows = {}; let n = 0;
    for (const f of list) {
      const r = await api(`/api/fs/items?shop=${shop}&id=${f.id}`); if (r.error) { toast('⚠️ ' + r.error); continue; }
      r.list.forEach((it) => { (it.models.length ? it.models.map((m) => [`${it.id}:${m.id}`, m]) : [[`${it.id}:0`, it]]).forEach(([k, m]) => { if (!m.price) return; rows[k] = { on: true, pct: null, price: m.price, qty: m.stock || 1, limit: it.limit || m.limit || 0 }; n++; }); });
    }
    if (!Object.keys(rows).length) return toast(T('Flash Sale này không có sản phẩm để sao chép'));
    const t = todayStr(); const labels = [...new Set(list.map((f) => f.label))];
    // ngày gần nhất còn trống đủ các khung giờ giống Flash Sale cũ (không đủ thì lấy ngày trùng nhiều khung nhất)
    const byDay = {}; (cal?.open || []).filter((x) => !x.registered && x.shop === shop && x.day >= t).forEach((x) => { if (labels.includes(x.label)) (byDay[x.day] = byDay[x.day] || new Set()).add(x.label); });
    const days = Object.keys(byDay).sort(); const full = days.find((d) => byDay[d].size === labels.length);
    const nextOpen = full || days.sort((a, b) => byDay[b].size - byDay[a].size || a.localeCompare(b))[0] || addD(t, 1);
    openCreate({ shop, from: nextOpen, to: nextOpen, copy: { rows, labels, src: list.length > 1 ? `${fmtD(list[0].day)} (${list.length} ${T('khung')})` : `${fmtD(list[0].day)} ${list[0].label}` } });
  }
  async function viewItems(shop, id, title) {
    const m = openModal({ title: '⚡ ' + title, wide: true, body: '<div class="loading">Đang tải…</div>' });
    const r = await api(`/api/fs/items?shop=${shop}&id=${id}`);
    const st = (s) => ({ 0: '⏸ ' + T('tắt'), 1: '✅ ' + T('bật'), 2: '🗑', 4: '⛔ ' + T('Shopee từ chối'), 5: '⛔ ' + T('bị từ chối') }[s] ?? s);
    m.el.querySelector('.md-body').innerHTML = r.error ? `<div class="empty">⚠️ ${esc(r.error)}</div>` : r.list.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T('Sản phẩm')}</th><th>${T('Phân loại')}</th><th class="num">${T('Giá F.Sale')}</th><th class="num">${T('SL')}</th><th class="num">${T('GH/khách')}</th><th>${T('Trạng thái')}</th></tr></thead><tbody>
      ${r.list.flatMap((it) => (it.models.length ? it.models : [{ name: '—', price: it.price, stock: it.stock, status: it.status }]).map((md, k) => `<tr><td data-no-i18n>${k ? '' : esc(it.name)}</td><td data-no-i18n>${esc(md.name)}</td><td class="num">${vnd(md.price)}</td><td class="num">${nf(md.stock)}</td><td class="num">${k ? '' : it.limit || '∞'}</td><td>${st(md.status)}</td></tr>`)).join('')}</tbody></table></div>` : `<div class="empty">${T('Flash Sale này chưa có sản phẩm.')}</div>`;
  }

  // ---------- bảng tạo Flash Sale hàng loạt ----------
  const R = {}; const SEL = new Set(); let ONLY = new Set(); let pendingFile = null; let prods = [], shown = 30, slotList = [], pickSlots = new Set(), createShop = '';
  const set = { pct: 10, qty: 10, limit: 0, on: true, minPct: 5, base: 'orig', ...(F.set || {}) };
  const baseOf = (src) => (set.base === 'cur' ? src.price : src.orig) || src.price || src.orig;
  const baseLbl = () => (set.base === 'cur' ? T('so với giá đang bán') : T('so với giá gốc'));
  const key = (p, m) => `${p.id}:${m ? m.id : 0}`;
  let ADV = null; let advShop = '';
  const nice = (x) => { const st = x >= 100000 ? 1000 : x >= 10000 ? 500 : 100; return Math.max(st, Math.floor(x / st) * st); };
  const costOf = (p, m) => { const src = m || p; const c = ADV && (ADV.costs[src.sku] || ADV.costs[p.sku]); return c ? { cost: c[0], est: c[1] !== 'file' } : { cost: Math.round(src.price * ((ADV && ADV.costRatio) || 0.65)), est: true }; };
  const feeR = () => (ADV && ADV.fee) || 0.25;
  const profitAt = (p, m, price) => { const c = costOf(p, m); const pr = price * (1 - feeR()) - c.cost; return { pr, mg: price ? pr / price : 0, est: c.est }; };
  function suggest(p, m) {
    if (!ADV) return null; const src = m || p; const cur = src.price; if (!cur) return null;
    const { cost, est } = costOf(p, m); const fee = feeR();
    const safe = (cost / (1 - fee)) * 1.05; // hòa vốn sau phí sàn + lãi tối thiểu 5%
    const cm = ADV.criteria && isFinite(ADV.criteria.minDiscount) && ADV.criteria.minDiscount > 0 ? ADV.criteria.minDiscount : 0;
    const minD = Math.max(set.minPct, cm); const cap = cur * (1 - minD / 100);
    const h = ADV.hist ? ADV.hist[key(p, m)] : null; let t, why;
    if (h && h.last <= cap && h.last >= safe) { t = h.last; why = `${T('giữ giá FS gần nhất')} (${fmtD(h.lastDay)})`; }
    else { t = Math.min(cap, Math.max(safe, cur * 0.85)); why = t >= cap - 1 ? `${T('giảm tối thiểu')} ${minD}% ${T('so với giá đang bán')}` : t <= safe + 1 ? T('giữ lãi tối thiểu 5% sau phí sàn') : T('giảm ~15% so với giá đang bán'); }
    const loss = safe > cap; const price = Math.min(nice(t), Math.floor(cap));
    const pf = profitAt(p, m, price);
    return { price, why, loss, est, cost, pf, hist: h, sold: ADV.sold[src.sku] || 0 };
  }
  const rowOf = (p, m) => {
    const k = key(p, m); if (R[k]) return R[k];
    const src = m || p; const pct = set.pct;
    return (R[k] = { on: false, pct, price: Math.round(baseOf(src) * (1 - pct / 100)), qty: Math.max(0, Math.min(set.qty, src.stock)), limit: set.limit });
  };
  async function openCreate(o) {
    const box = $f('fsCreate'); createShop = o.shop || one();
    if (!createShop) { box.hidden = false; box.innerHTML = `<div class="fs-chead"><h2>⚡ ${T('Tạo Flash Sale hàng loạt')}</h2><button class="btn ghost sm" id="fsClose" type="button">${T('Đóng')}</button></div><p>${T('Chọn shop muốn tạo Flash Sale')}:</p><div class="row" style="gap:8px">${shops.map((s) => `<button class="btn ghost" data-pick="${s.id}" type="button">${esc(s.name)}</button>`).join('')}</div>`; box.querySelector('#fsClose').onclick = () => { box.hidden = true; }; box.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => openCreate({ ...o, shop: b.dataset.pick }); }); box.scrollIntoView({ behavior: 'smooth' }); return; }
    pickSlots = new Set(o.slots || []); const from = o.from || sel || todayStr(); const to = o.to || from;
    if (o.file) pendingFile = o.file;
    SEL.clear(); ONLY = new Set();
    if (o.copy) { Object.keys(R).forEach((k) => delete R[k]); Object.entries(o.copy.rows).forEach(([k, r]) => { R[k] = { ...r }; }); }
    if (o.tpl) { Object.assign(set, o.tpl.settings || {}); Object.keys(R).forEach((k) => delete R[k]); (o.tpl.items || []).forEach((x) => { R[x.key] = { on: true, pct: x.pct, price: x.price, qty: x.qty, limit: x.limit }; }); }
    if (o.copy || o.tpl) Object.keys(R).forEach((k) => { if (R[k].on) SEL.add(k); });
    box.hidden = false;
    box.innerHTML = `<div class="fs-chead"><h2>⚡ ${T('Tạo Flash Sale hàng loạt')} <span class="tag n">${esc(shopName(createShop))}</span>${o.tpl ? ` <span class="tag">💾 ${esc(o.tpl.name)}</span>` : ''}</h2><button class="btn ghost sm" id="fsClose" type="button">${T('Đóng')}</button></div>
      ${o.copy ? `<div class="fs-note">📋 ${T('Sao chép từ Flash Sale')} <b>${esc(o.copy.src)}</b>: ${Object.keys(o.copy.rows).length} ${T('phân loại')}, ${T('giữ nguyên giá, số lượng, giới hạn mua')}. ${T('Đã tự chọn các khung giờ giống vậy ở ngày bên dưới, đổi ngày nếu cần. Kiểm tra cột 💡 Gợi ý và dòng Lãi/SP trước khi tạo.')}</div>` : ''}
      <h3 class="fs-h3">1. ${T('Chọn khung giờ')}</h3>
      <div class="row fs-wrap"><label>${T('Từ ngày')} <input type="date" id="fcFrom" value="${from}"></label><label>${T('Đến ngày')} <input type="date" id="fcTo" value="${to}"></label><button class="btn ghost sm" id="fcLoad" type="button">${T('Tải khung giờ Shopee mở')}</button><label class="row" style="gap:6px"><input type="checkbox" id="fcAllSlots"> ${T('Chọn tất cả khung trống')}</label></div>
      <div id="fcSlots" class="fs-slots"></div>
      <h3 class="fs-h3">2. ${T('Chọn sản phẩm, giá Flash Sale và số lượng')}</h3>
      <div class="fs-bulk">
        <div class="fs-bulk-h"><label class="row" style="gap:6px"><input type="checkbox" id="fcSelAll" title="${T('Chọn / bỏ chọn tất cả phân loại đang hiện')}"> <b>${T('Chỉnh sửa hàng loạt')}</b></label><small id="fcSelN"></small></div>
        <label>${T('Giảm giá')} <select id="fcBase" class="fs-base"><option value="orig">${T('so với giá gốc')}</option><option value="cur">${T('so với giá đang bán')}</option></select><span class="fs-in"><input type="number" id="fcPct" min="0" max="99" step="0.1" placeholder="${T('giữ nguyên')}"><em>%</em></span></label>
        <label>${T('SL sản phẩm / khung giờ')}<span class="fs-in"><input type="number" id="fcQty" min="1" placeholder="${T('giữ nguyên')}"></span></label>
        <label>${T('Giới hạn mua / khách')}<span class="fs-in"><input type="number" id="fcLim" min="0" placeholder="${T('giữ nguyên')}"></span></label>
        <div class="row" style="gap:6px;align-self:end"><button class="btn y sm" id="fcApply" type="button">${T('Cập nhật mục đã chọn')}</button><button class="btn ghost sm" id="fcSplit" type="button" title="${T('SL mỗi khung = tồn khả dụng ÷ số khung đã chọn (chỉ giảm, không tăng)')}">⚖ ${T('Chia tồn theo số khung')}</button></div>
      </div>
      <div class="fs-note">${T('Giảm tối thiểu')} <span class="fs-in sm"><input type="number" id="fcMin" min="0" max="90" value="${set.minPct}"><em>%</em></span> ${T('so với giá đang bán (Shopee yêu cầu giá Flash Sale rẻ hơn giá đang bán)')} · <b>${T('Cảnh báo đỏ khi giảm hơn 50% so với giá gốc')}</b>. ${T('Ô tick đầu dòng và ô Kích hoạt cuối dòng là một: tick là chọn và kích hoạt. Chỉnh sửa hàng loạt áp cho các dòng đang tick; ô nào để trống thì giữ nguyên. SL tối đa = tồn kho. Giới hạn mua 0 = không giới hạn.')}</div>
      <div class="row fs-wrap"><input type="search" id="fcQ" placeholder="${T('Tìm tên / SKU…')}" style="flex:1;min-width:200px"><label class="row" style="gap:6px"><input type="checkbox" id="fcOnly"> ${T('Chỉ hiện phân loại đã kích hoạt')}</label><span class="grow"></span><input id="fcTplName" placeholder="${T('Tên mẫu, vd: FS cát 10%')}" style="width:200px"><button class="btn ghost sm" id="fcSaveTpl" type="button">💾 ${T('Lưu thành mẫu')}</button><button class="btn ghost sm" id="fcReloadP" type="button" title="${T('Tải lại sản phẩm từ Shopee')}">↻ ${T('Sản phẩm')}</button></div>
      <div class="row fs-wrap fs-io"><b>📄 ${T('File Excel')}:</b><label class="btn ghost sm" style="cursor:pointer">⬆ ${T('Nhập file')}<input type="file" id="fcFile" accept=".xlsx,.xls,.csv" hidden></label><button class="btn ghost sm" id="fcExpOn" type="button">⬇ ${T('Xuất các dòng đã kích hoạt')}</button><button class="btn ghost sm" id="fcExpAll" type="button">⬇ ${T('Xuất tất cả sản phẩm còn hàng')}</button><button class="btn ghost sm" id="fcExpTpl" type="button">⬇ ${T('File mẫu trống')}</button><span class="hint" style="margin:0">${T('Theo mẫu Shopee')}: <b>${T('Mã sản phẩm | Mã phân loại hàng | Giá đã giảm')}</b>. ${T('Thêm cột "Số lượng" / "Giới hạn mua" nếu muốn, không có thì giữ như bình thường.')}</span></div>
      <div class="fs-note" id="fcImpMsg" hidden></div>
      <div class="row fs-wrap"><button class="btn ghost sm" id="fcUseAdv" type="button">💡 ${T('Dùng giá gợi ý (mục đã chọn, chưa chọn thì các dòng đang hiện)')}</button><span class="hint" id="fcAdvInfo" style="margin:0">${T('Đang tính gợi ý giá…')}</span></div>
      <div id="fcProds" class="fs-prods"><div class="loading">Đang tải sản phẩm…</div></div>
      <div class="fs-foot"><span id="fcSum"></span><span class="grow"></span><button class="btn fs-new" id="fcGo" type="button">⚡ ${T('Tạo Flash Sale')}</button></div>`;
    const $c = (id) => box.querySelector('#' + id);
    $c('fsClose').onclick = () => { box.hidden = true; };
    const loadSlots = async () => {
      $c('fcSlots').innerHTML = '<div class="loading">Đang tải khung giờ…</div>';
      const a = $c('fcFrom').value, b = $c('fcTo').value < a ? a : $c('fcTo').value;
      if ((Date.parse(b) - Date.parse(a)) / 864e5 > 14) { $c('fcSlots').innerHTML = `<div class="empty">${T('Chọn tối đa 15 ngày mỗi lần.')}</div>`; return; }
      const [s, L] = await Promise.all([api(`/api/fs/slots?shop=${createShop}&from=${a}&to=${b}`), api(`/api/fs/list?shop=${createShop}&type=1`)]);
      if (s.error) { $c('fcSlots').innerHTML = `<div class="empty">⚠️ ${esc(s.error)}</div>`; return; }
      const reg = new Map((L.list || []).map((f) => [f.slot || f.start, f]));
      slotList = s.list.map((x) => ({ ...x, reg: reg.get(x.id) || (L.list || []).find((f) => f.start === x.start) || null }));
      if (o.fsSlot) { pickSlots.add(o.fsSlot); o.fsSlot = null; }
      if (o.copy && o.copy.labels) { pickSlots.clear(); slotList.filter((x) => !x.reg && o.copy.labels.includes(x.label)).forEach((x) => pickSlots.add(x.id)); }
      drawSlots();
    };
    const drawSlots = () => {
      const byDay = {}; slotList.forEach((x) => { (byDay[x.day] = byDay[x.day] || []).push(x); });
      $c('fcSlots').innerHTML = Object.keys(byDay).length ? Object.entries(byDay).map(([d, L]) => `<div class="fs-sday"><b>${fmtD(d)}</b>${L.map((x) => `<label class="fs-chip ${x.reg ? 'reg' : ''}" title="${x.reg ? T('Đã có Flash Sale — sản phẩm sẽ được thêm vào Flash Sale này') : ''}"><input type="checkbox" value="${x.id}" ${pickSlots.has(x.id) ? 'checked' : ''}> ${x.label}${x.reg ? ` · ${T('đã ĐK')} ${x.reg.items} SP` : ''}</label>`).join('')}</div>`).join('') : `<div class="empty">${T('Shopee chưa mở khung giờ nào trong khoảng ngày này.')}</div>`;
      $c('fcSlots').querySelectorAll('input').forEach((c) => { c.onchange = () => { const v = Number(c.value); if (c.checked) pickSlots.add(v); else pickSlots.delete(v); sum(); }; });
      sum();
    };
    $c('fcLoad').onclick = loadSlots; $c('fcFrom').onchange = () => { if ($c('fcTo').value < $c('fcFrom').value) $c('fcTo').value = $c('fcFrom').value; loadSlots(); }; $c('fcTo').onchange = loadSlots;
    $c('fcAllSlots').onchange = (e) => { slotList.filter((x) => !x.reg).forEach((x) => { if (e.target.checked) pickSlots.add(x.id); else pickSlots.delete(x.id); }); drawSlots(); };
    $c('fcBase').value = set.base;
    $c('fcBase').onchange = () => { set.base = $c('fcBase').value; F.set = { ...set }; saveF(); Object.entries(R).forEach(([k, r]) => { const { p, m } = findPM(k); if (p) r.price = Math.round(baseOf(m || p) * (1 - r.pct / 100)); }); drawProds(); };
    const readSet = () => { set.minPct = Number($c('fcMin').value) || 0; F.set = { ...set }; saveF(); };
    $c('fcMin').oninput = () => { readSet(); drawProds(); };
    const selList = () => [...SEL].map((k) => ({ k, ...findPM(k) })).filter((x) => x.p && (x.k.split(':')[1] === '0' || x.m));
    $c('fcApply').onclick = () => {
      const sel = selList(); if (!sel.length) return toast(T('Tick chọn phân loại cần sửa trước (ô bên trái mỗi dòng hoặc "Chọn cả sản phẩm")'));
      const pct = $c('fcPct').value.trim(), qty = $c('fcQty').value.trim(), lim = $c('fcLim').value.trim();
      if (pct === '' && qty === '' && lim === '') return toast(T('Nhập % giảm, số lượng hoặc giới hạn mua cần đổi'));
      let n = 0;
      sel.forEach(({ p, m }) => { const src = m || p; const r = rowOf(p, m);
        if (pct !== '') { r.pct = Number(pct) || 0; r.price = Math.round(baseOf(src) * (1 - r.pct / 100)); }
        if (qty !== '') r.qty = Math.max(0, Math.min(Number(qty) || 0, src.stock));
        if (lim !== '') r.limit = Math.max(0, Number(lim) || 0);
        if (src.stock > 0) r.on = true; n++; });
      if (pct !== '') set.pct = Number(pct) || 0; if (qty !== '') set.qty = Math.max(1, Number(qty) || 1); if (lim !== '') set.limit = Math.max(0, Number(lim) || 0); readSet();
      drawProds(); toast(`✅ ${T('Đã cập nhật')} ${n} ${T('phân loại đã chọn')}${qty !== '' ? ` · ${T('SL vượt tồn được giảm bằng tồn')}` : ''}`);
    };
    const onOff = (on) => { const sel = selList(); if (!sel.length) return toast(T('Tick chọn phân loại trước')); let n = 0; sel.forEach(({ p, m }) => { const src = m || p; if (on && src.stock <= 0) return; rowOf(p, m).on = on; n++; }); drawProds(); toast(`${on ? '▶ ' + T('Đã bật') : '⏸ ' + T('Đã tắt')} ${n} ${T('phân loại')}`); };
    $c('fcSplit').onclick = () => {
      const sel = selList(); if (!sel.length) return toast(T('Tick chọn phân loại trước')); const n = nSlots(); let k = 0;
      sel.forEach(({ p, m }) => { const src = m || p; const r = rowOf(p, m); const cap = Math.floor(src.stock / n); if (r.qty > cap) { r.qty = cap; if (cap < 1) r.on = false; k++; } });
      drawProds(); toast(`⚖ ${T('Đã chia tồn cho')} ${k} ${T('phân loại')} (${n} ${T('khung')})`);
    };

    $c('fcSelAll').onchange = (e) => { visible().forEach(({ p, m }) => { const src = m || p; const r = rowOf(p, m); r.on = e.target.checked && src.stock > 0; }); drawProds(); };
    $c('fcQ').oninput = () => { shown = 30; drawProds(); }; $c('fcOnly').onchange = () => { ONLY = new Set(Object.keys(R).filter((k) => R[k].on)); shown = 30; drawProds(); };
    $c('fcReloadP').onclick = () => loadProds(true);
    // ---------- 📄 nhập / xuất file Excel theo mẫu Shopee ----------
    const HEAD = ['Mã sản phẩm', 'Mã phân loại hàng', 'Giá đã giảm', 'Số lượng', 'Giới hạn mua', 'Tên sản phẩm', 'Phân loại', 'SKU', 'Giá gốc', 'Giá đang bán', 'Tồn kho'];
    async function exportRows(mode) {
      if (!prods.length) return toast(T('Đang tải sản phẩm, thử lại sau vài giây'));
      const XLSX = await loadSheetJS(); const aoa = [];
      if (mode === 'tpl') aoa.push(HEAD.slice(0, 3));
      else {
        aoa.push(HEAD);
        prods.forEach((p) => (p.models && p.models.length ? p.models : [null]).forEach((m) => {
          const src = m || p; const r = R[key(p, m)];
          if (mode === 'on' && !(r && r.on)) return; if (mode === 'all' && src.stock <= 0) return;
          const g = !r && ADV ? suggest(p, m) : null; const price = r ? r.price : g && !g.loss ? g.price : Math.round(baseOf(src) * (1 - set.pct / 100));
          aoa.push([String(p.id), m ? String(m.id) : '', price, r ? r.qty : Math.min(set.qty, src.stock), r ? r.limit : set.limit, p.name, m ? m.name : '', (m ? m.sku : p.sku) || '', src.orig, src.price, src.stock]);
        }));
        if (aoa.length === 1) return toast(T('Chưa có dòng nào để xuất'));
      }
      const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [21, 27, 21, 12, 14, 50, 24, 20, 12, 13, 10].map((w) => ({ wch: w }));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Sheet 1');
      XLSX.writeFile(wb, mode === 'tpl' ? 'flash-sale-mau.xlsx' : `flash-sale-${mode === 'on' ? 'da-chon' : 'san-pham'}-${todayStr()}.xlsx`);
    }
    $c('fcExpOn').onclick = () => exportRows('on'); $c('fcExpAll').onclick = () => exportRows('all'); $c('fcExpTpl').onclick = () => exportRows('tpl');
    async function importFile(file) {
      if (!prods.length) { pendingFile = file; return; }
      const XLSX = await loadSheetJS();
      let A; try { const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }); A = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '', blankrows: false }); } catch (e) { return toast('⚠️ ' + T('Không đọc được file Excel')); }
      const nh = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
      const h = (A[0] || []).map(nh); const col = (re) => h.findIndex((x) => re.test(x));
      const ci = { item: col(/^ma san pham|item.?id|product.?id/), model: col(/ma phan loai|model.?id|variation.?id/), price: col(/gia da giam|gia (flash ?sale|f\.?sale|km)|promo|discount.?price/), qty: col(/^so luong|^sl\b|stock|campaign/), limit: col(/gioi han|purchase.?limit|limit/), sku: col(/^sku/) };
      let start = 1; if (ci.item < 0 || ci.price < 0) { ci.item = 0; ci.model = 1; ci.price = 2; start = /\d{5,}/.test(String((A[0] || [])[0])) ? 0 : 1; }
      const num = (v) => Number(String(v ?? '').replace(/[^\d.-]/g, '')) || 0;
      const byItem = new Map(prods.map((p) => [String(p.id), p])); const bySku = new Map();
      prods.forEach((p) => { if (p.sku) bySku.set(String(p.sku).trim(), [p, null]); (p.models || []).forEach((m) => { if (m.sku) bySku.set(String(m.sku).trim(), [p, m]); }); });
      const done = new Set(); let ok = 0; const miss = []; const bad = [];
      A.slice(start).forEach((row, i) => {
        const itemRaw = String(row[ci.item] ?? '').trim(); const modelRaw = ci.model >= 0 ? String(row[ci.model] ?? '').trim() : ''; const price = Math.round(num(row[ci.price]));
        if (!itemRaw && !(ci.sku >= 0 && row[ci.sku])) return;
        let p = byItem.get(itemRaw.replace(/\.0+$/, '')); let m = null;
        if (p && p.models && p.models.length) m = p.models.find((x) => String(x.id) === modelRaw.replace(/\.0+$/, '') || (x.sku && x.sku === modelRaw)) || null;
        if (!p && ci.sku >= 0 && row[ci.sku]) { const f = bySku.get(String(row[ci.sku]).trim()); if (f) [p, m] = f; }
        if (!p && bySku.has(itemRaw)) [p, m] = bySku.get(itemRaw);
        if (!p) { miss.push(`${T('dòng')} ${i + start + 1}: ${itemRaw}`); return; }
        if (p.models && p.models.length && !m) { if (!modelRaw) { p.models.forEach((x) => apply(p, x, price, row)); return; } miss.push(`${T('dòng')} ${i + start + 1}: ${T('phân loại')} ${modelRaw}`); return; }
        apply(p, m, price, row);
      });
      function apply(p, m, price, row) {
        const src = m || p; const k = key(p, m); if (!price) { bad.push((m ? m.name : p.name).slice(0, 40)); return; }
        const old = R[k]; const qty = ci.qty >= 0 && num(row[ci.qty]) > 0 ? num(row[ci.qty]) : old && old.qty ? old.qty : set.qty;
        const limit = ci.limit >= 0 && String(row[ci.limit]).trim() !== '' ? num(row[ci.limit]) : old ? old.limit : set.limit;
        R[k] = { on: src.stock > 0, price, pct: baseOf(src) ? Math.round((1 - price / baseOf(src)) * 1000) / 10 : 0, qty: Math.max(0, Math.min(qty, src.stock)), limit };
        done.add(k); ok++;
      }
      // file quyết định danh sách: tắt các dòng đang bật mà không có trong file
      let off = 0; Object.entries(R).forEach(([k, r]) => { if (r.on && !done.has(k)) { r.on = false; off++; } });
      SEL.clear(); done.forEach((k) => SEL.add(k)); ONLY = new Set(done); $c('fcOnly').checked = true; $c('fcQ').value = ''; shown = 30; drawProds();
      const msgs = [`✅ ${T('Đã nhập')} ${ok} ${T('phân loại từ file')} ${esc(file.name)}`];
      if (off) msgs.push(`${off} ${T('dòng đang bật nhưng không có trong file đã được tắt')}`);
      if (miss.length) msgs.push(`⚠️ ${miss.length} ${T('dòng không tìm thấy sản phẩm/phân loại trên shop')}: ${esc(miss.slice(0, 5).join('; '))}${miss.length > 5 ? '…' : ''}`);
      if (bad.length) msgs.push(`⚠️ ${bad.length} ${T('dòng thiếu giá')}`);
      const zero = [...done].filter((k) => !R[k].on).length; if (zero) msgs.push(`⚠️ ${zero} ${T('phân loại hết hàng nên chưa kích hoạt')}`);
      $c('fcImpMsg').innerHTML = msgs.join('<br>'); $c('fcImpMsg').hidden = false;
    }
    $c('fcFile').onchange = (e) => { const file = e.target.files[0]; e.target.value = ''; if (file) importFile(file); };
    function advInfo() { if (!ADV) return ''; const c = ADV.criteria; return `💡 ${T('Gợi ý dựa trên')}: ${T('phí sàn')} <b>${(ADV.fee * 100).toFixed(1)}%</b> ${ADV.feeReal ? `(${T('thực tế')} ${nf(ADV.feeN)} ${T('đơn')})` : `(${T('ước tính')})`} · ${T('giá vốn')}: ${ADV.costFile ? `${nf(ADV.costFile)} SKU ${T('từ file Kho')}` : T('ước tính') + ' ' + Math.round(ADV.costRatio * 100) + '% ' + T('giá bán')} · ${T('lãi tối thiểu 5%')} · ${T('giá FS cũ')} ${nf(Object.keys(ADV.hist || {}).length)} ${T('phân loại')}${c && isFinite(c.minDiscount) && c.minDiscount > 0 ? ` · Shopee ${T('yêu cầu giảm ít nhất')} ${c.minDiscount}%` : ''}`; }
    $c('fcUseAdv').onclick = () => {
      if (!ADV) return toast(T('Đang tính gợi ý, thử lại sau vài giây'));
      let n = 0, skip = 0;
      (SEL.size ? selList() : visible()).forEach(({ p, m }) => { const src = m || p; const g = suggest(p, m); if (!g || src.stock <= 0) return; if (g.loss) { skip++; return; } const r = rowOf(p, m); r.price = g.price; r.pct = baseOf(src) ? Math.round((1 - g.price / baseOf(src)) * 1000) / 10 : 0; if (!r.on) { r.on = true; r.qty = Math.min(r.qty || set.qty, src.stock); } n++; });
      drawProds(); toast(`💡 ${T('Đã dùng giá gợi ý cho')} ${n} ${T('phân loại')}${skip ? ` · ${T('bỏ qua')} ${skip} ${T('phân loại bị lỗ nếu Flash Sale')}` : ''}`);
    };
    $c('fcSaveTpl').onclick = async () => {
      const name = $c('fcTplName').value.trim(); if (!name) { $c('fcTplName').focus(); return toast(T('Đặt tên mẫu trước')); }
      readSet(); const items = Object.entries(R).filter(([, r]) => r.on).map(([k, r]) => ({ key: k, ...r }));
      if (!items.length) return toast(T('Chưa kích hoạt phân loại nào'));
      const r = await post('/api/fs/tpl/save', { name, shop: createShop, settings: { ...set }, items }); if (r.error) return toast('⚠️ ' + r.error);
      toast('💾 ' + T('Đã lưu mẫu')); $c('fcTplName').value = '';
    };
    $c('fcGo').onclick = go;
    loadSlots(); loadProds(false);
    if (advShop !== createShop || !ADV) { ADV = null; advShop = createShop; api(`/api/fs/advice?shop=${createShop}`).then((r) => { if (!r.error) { ADV = r; drawProds(); $c('fcAdvInfo').innerHTML = advInfo(); } }).catch(() => {}); }
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });

    async function loadProds(refresh) {
      $c('fcProds').innerHTML = '<div class="loading">Đang tải sản phẩm…</div>';
      for (let i = 0; i < 300; i++) {
        const r = await api(`/api/fs/products?shop=${createShop}${refresh && i === 0 ? '&refresh=1' : ''}`);
        if (r.error) { $c('fcProds').innerHTML = `<div class="empty">⚠️ ${esc(r.error)}</div>`; return; }
        if (r.list.length && (!r.loading || !refresh)) { prods = r.list; fixRows(); drawProds(); if (pendingFile) { const f = pendingFile; pendingFile = null; importFile(f); } if (!r.loading) return; }
        if (!r.loading && !r.list.length) { $c('fcProds').innerHTML = `<div class="empty">⚠️ ${esc(r.error || T('Không lấy được sản phẩm nào từ Shopee.'))}</div>`; return; }
        if (r.loading && !prods.length) $c('fcProds').innerHTML = `<div class="loading">${T('Đang tải sản phẩm từ Shopee…')} ${r.total ? `${r.done}/${r.total}` : ''}</div>`;
        await new Promise((s) => setTimeout(s, 1500));
      }
    }
    function fixRows() {
      let gone = 0;
      Object.entries(R).forEach(([k, r]) => { const { p, m } = findPM(k); if (!p || (k.split(':')[1] !== '0' && !m)) { if (r.on && r.pct == null) gone++; return; } const src = m || p; if (r.pct == null) r.pct = baseOf(src) ? Math.round((1 - r.price / baseOf(src)) * 1000) / 10 : 0; if (r.qty > src.stock) r.qty = Math.max(0, src.stock); if (src.stock <= 0) r.on = false; });
      if (gone) toast(`⚠️ ${gone} ${T('phân loại của Flash Sale cũ không còn bán, đã bỏ qua')}`);
    }
    function visible() {
      const q = $c('fcQ').value.trim().toLowerCase(); const only = $c('fcOnly').checked; const out = [];
      prods.forEach((p) => {
        const ms = p.models && p.models.length ? p.models : [null];
        const hitP = !q || p.name.toLowerCase().includes(q) || String(p.sku).toLowerCase().includes(q) || String(p.id) === q;
        ms.forEach((m) => { if (!hitP && !(m && String(m.sku + ' ' + m.name).toLowerCase().includes(q))) return; if (only && !ONLY.has(key(p, m))) return; out.push({ p, m }); });
      });
      return out;
    }
    function warn(src, r) {
      if (!r.on) return '';
      if (src.stock <= 0) return `<span class="bad">${T('Hết hàng')}</span>`;
      if (r.price >= src.price) return `<span class="bad">${T('Phải rẻ hơn giá đang bán')}</span>`;
      const vsCur = (1 - r.price / src.price) * 100;
      if (vsCur < set.minPct) return `<span class="w">${T('Giảm')} ${vsCur.toFixed(1)}% < ${set.minPct}%</span>`;
      if (src.orig && (1 - r.price / src.orig) > 0.5) return `<span class="bad">⚠️ ${T('Giảm hơn 50% giá gốc')}</span>`;
      if (r.qty > src.stock) return `<span class="bad">${T('Vượt tồn')}</span>`;
      if (r.qty * nSlots() > src.stock) return `<span class="bad">${T('Tồn cần thiết vượt tồn khả dụng')}</span>`;
      return '';
    }
    const nSlots = () => Math.max(1, pickSlots.size);
    function needCell(src, r) { const n = nSlots(); const need = (Number(r.qty) || 0) * n; const over = r.on && need > src.stock; return `<b class="${over ? 'bad' : ''}" title="${nf(r.qty)} × ${n} ${T('khung')}">${nf(need)}</b><small class="fs-vs">${nf(r.qty)} × ${n} ${T('khung')}</small>${over ? `<small class="bad">${T('thiếu')} ${nf(need - src.stock)}</small>` : ''}`; }
    function pfTxt(p, m, price) { if (!ADV || !price) return ''; const x = profitAt(p, m, price); return `<span class="${x.pr < 0 ? 'bad' : x.mg < 0.05 ? 'w' : 'ok'}">${T('Lãi/SP')} ${x.pr >= 0 ? '+' : ''}${nf(x.pr)} (${(x.mg * 100).toFixed(0)}%)</span>${x.est ? ` <i title="${T('Giá vốn ước tính, tải file giá vốn ở menu Kho để chính xác hơn')}">~</i>` : ''}`; }
    function advCell(p, m) {
      const g = suggest(p, m); if (!g) return ADV ? '' : '<small class="hint">…</small>';
      return `<button type="button" class="fs-adv ${g.loss ? 'loss' : ''}" data-adv="${g.price}" title="${esc(g.why)}${g.hist ? ` · ${T('FS cũ')}: ${T('gần nhất')} ${nf(g.hist.last)}, ${T('thấp nhất')} ${nf(g.hist.min)} (${g.hist.n} ${T('lần')})` : ''}${g.sold ? ` · ${T('bán 30 ngày')}: ${nf(g.sold)}` : ''}">${nf(g.price)}</button><small class="fs-why">${g.loss ? `⚠️ ${T('lỗ nếu FS')}` : esc(g.why)}${g.sold ? ` · ${T('bán')} ${nf(g.sold)}/30n` : ''}</small>`;
    }
    function syncSel() { SEL.clear(); Object.entries(R).forEach(([k, r]) => { if (r.on) SEL.add(k); }); }
    function drawProds() { syncSel();
      const vis = visible(); const groups = []; const gi = new Map();
      vis.forEach(({ p, m }) => { if (!gi.has(p.id)) { gi.set(p.id, groups.length); groups.push({ p, ms: [] }); } groups[gi.get(p.id)].ms.push(m); });
      if (!prods.length) return;
      $c('fcProds').innerHTML = groups.length ? groups.slice(0, shown).map(({ p, ms }, gi2) => `<div class="fs-prod" data-p="${p.id}">
        <div class="fs-ph"><span class="fs-n">${gi2 + 1}</span>${p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy">` : ''}<div class="grow"><b data-no-i18n>${esc(p.name)}</b><small>${p.models && p.models.length ? `${p.models.length} ${T('phân loại')}` : T('Không có phân loại')}${p.err ? ' · ⚠️ ' + esc(p.err) : ''}</small></div><label class="row" style="gap:6px;font-size:13px"><input type="checkbox" data-allp ${ms.every((m) => R[key(p, m)]?.on || (m || p).stock <= 0) && ms.some((m) => R[key(p, m)]?.on) ? 'checked' : ''}> ${T('Chọn cả sản phẩm')}</label></div>
        <div class="tbl-wrap"><table class="tbl fs-tbl"><thead><tr><th class="fs-sel"></th><th>${T('Phân loại')}</th><th class="num" title="${T('Tồn kho khả dụng trên Shopee')}">${T('Tồn khả dụng')}</th><th class="num">${T('Giá gốc')}</th><th class="num">${T('Giá đang bán')}</th><th>${T('Giảm %')} <small>(${baseLbl()})</small></th><th>${T('Giá F.Sale')}</th><th>💡 ${T('Gợi ý')}</th><th>${T('SL / khung')}</th><th class="num" title="${T('SL mỗi khung × số khung giờ đã chọn')}">${T('Tồn cần thiết')}</th><th>${T('GH mua / khách')}</th><th>${T('Kích hoạt')}</th></tr></thead><tbody>
        ${ms.map((m) => { const src = m || p; const r = rowOf(p, m); const k = key(p, m); const vsCur = src.price ? (1 - r.price / src.price) * 100 : 0; return `<tr data-k="${k}" class="${r.on ? 'on sel' : ''}">
          <td class="fs-sel"><input type="checkbox" data-sel ${r.on ? 'checked' : ''} ${src.stock <= 0 ? 'disabled' : ''} aria-label="${T('Chọn / kích hoạt')}"></td>
          <td data-no-i18n>${m ? esc(m.name) : '—'}<small class="sku">${esc((m ? m.sku : p.sku) || '')}</small></td>
          <td class="num ${src.stock <= 0 ? 'bad' : ''}">${nf(src.stock)}</td><td class="num">${nf(src.orig)}</td><td class="num">${nf(src.price)}</td>
          <td><span class="fs-in sm"><input type="number" data-f="pct" step="0.1" min="0" max="99" value="${r.pct}"><em>%</em></span><small class="fs-vs">${T('so với giá đang bán')}: ${vsCur >= 0 ? '-' : '+'}${Math.abs(vsCur).toFixed(0)}%</small></td>
          <td><input type="number" class="fs-num" data-f="price" min="0" value="${r.price}"><small class="fs-pf">${pfTxt(p, m, r.price)}</small></td>
          <td>${advCell(p, m)}</td>
          <td><span class="fs-in sm"><input type="number" data-f="qty" min="1" max="${src.stock}" value="${r.qty}"><em>Max ${nf(src.stock)}</em></span></td>
          <td class="num fs-need">${needCell(src, r)}</td>
          <td><input type="number" class="fs-num sm" data-f="limit" min="0" value="${r.limit}"></td>
          <td><label class="row" style="gap:6px"><input type="checkbox" data-f="on" ${r.on ? 'checked' : ''} ${src.stock <= 0 ? 'disabled' : ''}></label><div class="fs-warn">${warn(src, r)}</div></td></tr>`; }).join('')}</tbody></table></div></div>`).join('')
        + (groups.length > shown ? `<button class="btn ghost" id="fcMore" type="button" style="width:100%">${T('Xem thêm')} (${groups.length - shown} ${T('sản phẩm')})</button>` : '')
        : `<div class="empty">${T('Không có sản phẩm khớp.')}</div>`;
      $c('fcMore')?.addEventListener('click', () => { shown += 30; drawProds(); });
      sum();
    }
    const findPM = (k) => { const [pid, mid] = k.split(':').map(Number); const p = prods.find((x) => x.id === pid); return { p, m: p && mid ? (p.models || []).find((x) => x.id === mid) || null : null }; };
    $c('fcProds').oninput = (e) => {
      const tr = e.target.closest('tr[data-k]'); const f = e.target.dataset.f; if (!tr || !f || f === 'on') return;
      const { p, m } = findPM(tr.dataset.k); const src = m || p; const r = rowOf(p, m); const v = Number(e.target.value) || 0;
      if (f === 'pct') { r.pct = v; r.price = Math.round(baseOf(src) * (1 - v / 100)); tr.querySelector('[data-f=price]').value = r.price; }
      if (f === 'price') { r.price = v; r.pct = baseOf(src) ? Math.round((1 - v / baseOf(src)) * 1000) / 10 : 0; tr.querySelector('[data-f=pct]').value = r.pct; }
      if (f === 'qty') r.qty = v; if (f === 'limit') r.limit = v;
      if (!r.on && src.stock > 0) { r.on = true; tr.querySelector('[data-f=on]').checked = true; tr.classList.add('on'); }
      const vsCur = src.price ? (1 - r.price / src.price) * 100 : 0; tr.querySelector('.fs-vs').textContent = `${T('so với giá đang bán')}: ${vsCur >= 0 ? '-' : '+'}${Math.abs(vsCur).toFixed(0)}%`;
      tr.querySelector('.fs-warn').innerHTML = warn(src, r); tr.querySelector('.fs-pf').innerHTML = pfTxt(p, m, r.price); sum();
    };
    $c('fcProds').addEventListener('click', (e) => {
      const b = e.target.closest('[data-adv]'); if (!b) return; const tr = b.closest('tr[data-k]'); const inp = tr.querySelector('[data-f=price]');
      inp.value = b.dataset.adv; inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
    $c('fcProds').onchange = (e) => {
      // tick chọn → tự bật Kích hoạt (phân loại còn hàng); bỏ chọn chỉ bỏ chọn, không tắt
      // ô tick đầu dòng = ô Kích hoạt cuối dòng (tick/bỏ tick bên nào thì bên kia đổi theo)
      const selRow = (tr, on) => { const k = tr.dataset.k; const { p, m } = findPM(k); const src = m || p; const r = rowOf(p, m);
        const v = on && src.stock > 0; r.on = v; if (v && !r.qty) r.qty = Math.min(set.qty, src.stock);
        if (v) SEL.add(k); else SEL.delete(k);
        tr.querySelector('[data-sel]').checked = v; tr.querySelector('[data-f=on]').checked = v; tr.classList.toggle('sel', v); tr.classList.toggle('on', v); tr.querySelector('.fs-warn').innerHTML = warn(src, r); };
      if (e.target.dataset.allp !== undefined) { const box2 = e.target.closest('[data-p]'); box2.querySelectorAll('tr[data-k]').forEach((tr) => selRow(tr, e.target.checked)); sum(); return; }
      if (e.target.dataset.sel !== undefined) { const tr = e.target.closest('tr[data-k]'); selRow(tr, e.target.checked); const box2 = e.target.closest('[data-p]'); box2.querySelector('[data-allp]').checked = [...box2.querySelectorAll('[data-sel]')].every((c) => c.checked || c.disabled); sum(); return; }
      const tr = e.target.closest('tr[data-k]'); if (!tr || e.target.dataset.f !== 'on') return;
      selRow(tr, e.target.checked); const box2 = tr.closest('[data-p]'); box2.querySelector('[data-allp]').checked = [...box2.querySelectorAll('[data-sel]')].every((c) => c.checked || c.disabled); sum();
    };
    function chosen() {
      const items = new Map(); let bad = 0, models = 0;
      Object.entries(R).forEach(([k, r]) => {
        if (!r.on) return; const { p, m } = findPM(k); if (!p || (k.split(':')[1] !== '0' && !m)) return; const src = m || p;
        if (src.stock <= 0 || r.price >= src.price || r.qty < 1 || r.qty > src.stock) { bad++; return; }
        const it = items.get(p.id) || { item_id: p.id, purchase_limit: 0, models: [] };
        it.purchase_limit = Math.max(it.purchase_limit, Number(r.limit) || 0);
        if (m) it.models.push({ model_id: m.id, price: r.price, stock: r.qty }); else { it.price = r.price; it.stock = r.qty; delete it.models; }
        items.set(p.id, it); models++;
      });
      return { items: [...items.values()], bad, models };
    }
    function sum() {
      if (!$c('fcSum')) return; syncSel(); const c = chosen(); $c('fcSelN').textContent = `${T('đã chọn')} ${SEL.size} ${T('phân loại')}`;
      // cập nhật tồn cần thiết theo số khung đã chọn
      let over = 0; Object.entries(R).forEach(([k, r]) => { if (!r.on) return; const { p, m } = findPM(k); if (p && (m || p).stock < r.qty * nSlots()) over++; });
      $c('fcProds').querySelectorAll('tr[data-k]').forEach((tr) => { const { p, m } = findPM(tr.dataset.k); if (!p) return; const r = rowOf(p, m); const src = m || p; tr.querySelector('.fs-need').innerHTML = needCell(src, r); tr.querySelector('.fs-warn').innerHTML = warn(src, r); tr.classList.toggle('over', r.on && r.qty * nSlots() > src.stock); });
      $c('fcSum').innerHTML = `${T('Đã chọn')} <b>${pickSlots.size}</b> ${T('khung giờ')} · <b>${c.items.length}</b> ${T('sản phẩm')} (${c.models} ${T('phân loại')})${c.items.length > 50 ? ` · <span class="bad">${T('Tối đa 50 sản phẩm / Flash Sale')}</span>` : ''}${c.bad ? ` · <span class="bad">${c.bad} ${T('phân loại lỗi giá/SL sẽ bị bỏ qua')}</span>` : ''}${over ? ` · <span class="bad">⚠️ ${over} ${T('phân loại tồn cần thiết vượt tồn khả dụng')} (${nSlots()} ${T('khung')})</span>` : ''}`;
      $c('fcGo').disabled = !pickSlots.size || !c.items.length || c.items.length > 50;
    }
    async function go() {
      readSet(); const c = chosen(); const sl = slotList.filter((x) => pickSlots.has(x.id));
      const lines = sl.map((x) => `${fmtD(x.day)} ${x.label}${x.reg ? ' (' + T('thêm vào FS đã có') + ')' : ''}`);
      openModal({ title: '⚡ ' + T('Xác nhận tạo Flash Sale'), body: `<p>${T('Shop')}: <b>${esc(shopName(createShop))}</b></p><p><b>${sl.length}</b> ${T('khung giờ')}: ${lines.map(esc).join(', ')}</p><p><b>${c.items.length}</b> ${T('sản phẩm')} (${c.models} ${T('phân loại')})${c.bad ? ` · ${c.bad} ${T('phân loại lỗi sẽ bỏ qua')}` : ''}</p><p class="fs-note">${T('Flash Sale sẽ được tạo thật trên Shopee: khách thấy giá Flash Sale đúng khung giờ đã chọn. Flash Sale chưa diễn ra vẫn tắt hoặc xóa được.')}</p>`,
        actions: [{ label: T('Hủy'), cls: 'ghost', onClick: (e2, close) => close() }, { label: '⚡ ' + T('Tạo ngay'), cls: 'y', onClick: async (mel, close, btn) => {
          btn.disabled = true; btn.textContent = T('Đang tạo…');
          const r = await post('/api/fs/create', { shop: createShop, slots: [...pickSlots], items: c.items }).catch((e) => ({ error: e.message }));
          close(); showResult(r, sl);
        } }] });
    }
    function showResult(r, sl) {
      const nm = (id) => { const p = prods.find((x) => x.id === id); return p ? p.name : String(id); };
      const mn = (id, mid) => { const p = prods.find((x) => x.id === id); return p?.models?.find((x) => x.id === mid)?.name || ''; };
      openModal({ title: r.error ? '⚠️ ' + T('Chưa tạo được') : '⚡ ' + T('Kết quả tạo Flash Sale'), wide: true, body: r.error ? `<p>${esc(r.error)}</p>` : r.results.map((x) => { const s = sl.find((y) => y.id === x.slot); return `<div class="fs-res ${x.ok ? 'ok' : 'bad'}"><b>${s ? `${fmtD(s.day)} ${s.label}` : x.slot}</b> · ${x.ok ? `✅ ${x.reused ? T('thêm vào Flash Sale đã có') : T('đã tạo')} · ${x.added} ${T('sản phẩm')}` : '❌ ' + esc(x.error || '')}${(x.failed || []).length ? `<ul>${x.failed.map((f) => `<li data-no-i18n>${esc(nm(f.item))}${f.model ? ' · ' + esc(mn(f.item, f.model)) : ''}: ${esc(f.reason)}</li>`).join('')}</ul>` : ''}</div>`; }).join(''), actions: [{ label: T('Xong'), cls: 'y', onClick: (e2, close) => close() }] });
      if (!r.error) { pickSlots.clear(); loadSlots(); loadCal(); }
    }
  }
  loadCal();
}
