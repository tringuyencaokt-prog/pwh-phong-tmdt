'use strict';
/* global $, esc, vnd, nf, api, post, toast, T, loadSheetJS */
// 📦 Kho tổng: danh mục SKU lẻ (có tồn) + SKU combo (thành phần SKU con). Nhập/xuất đúng 2 mẫu file kho.
const KHO_HEAD_LE = ['MÃ SẢN PHẨM', 'TÊN SẢN PHẨM', 'ĐƠN VỊ TÍNH', 'THUẾ GTGT', 'GIÁ NHẬP', 'GIÁ BÁN BUÔN', 'GIÁ BÁN LẺ', 'BARCODE', 'TỒN KHO', 'LINK ẢNH', 'MÔ TẢ', 'TÊN XUẤT HĐĐT'];
const KHO_HEAD_CB = ['MÃ COMBO', 'TÊN COMBO', 'MÃ SP CON TRONG COMBO', 'GIÁ BÁN BUÔN', 'GIÁ BÁN LẺ', 'SỐ LƯỢNG SP CON TRONG COMBO', 'Giá nhập'];

// File giá công ty (cột SHOPEE SKU + "Individual SKUs of the combo" + "SL Sku lẻ") → đổi sang mẫu combo. Lấy sheet có nhiều combo nhất.
function khoFromPriceFile(XLSX, wb) {
  const nz = (v) => String(v ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  const bad = (v) => !v || /^(n\/a|na|none|-|#n\/a|#ref!)$/i.test(String(v).trim());
  let best = null;
  for (const name of wb.SheetNames) {
    const A = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: false });
    for (let h = 0; h < Math.min(15, A.length); h++) {
      const H = (A[h] || []).map(nz);
      const cs = H.findIndex((x) => /^shopee sku/.test(x)), cc = H.findIndex((x) => /individual sku|sku lẻ của combo/.test(x)), cq = H.findIndex((x) => /^sl sku lẻ|số lượng sku lẻ/.test(x));
      if (cs < 0 || cc < 0) continue;
      const out = [KHO_HEAD_CB]; let cur = null, n = 0;
      for (const r of A.slice(h + 1)) {
        const code = String(r[cs] ?? '').trim(), child = String(r[cc] ?? '').trim();
        if (code) cur = bad(code) ? null : code;
        if (!cur || bad(child) || child === cur) continue;
        const q = Number(r[cq]); out.push([cur, null, child, null, null, Number.isFinite(q) && q > 0 ? q : 1, null]); n++;
      }
      if (n && (!best || n > best.n)) best = { n, out };
      break;
    }
  }
  return best ? best.out : null;
}

// bấm 1 lần vào mã SKU = chọn trọn mã + copy luôn (mã có dấu "-" nên nhấp đúp chỉ chọn được 1 đoạn)
if (!window.__kcode) {
  window.__kcode = true;
  document.addEventListener('click', (e) => {
    const k = e.target.closest('.kcode'); if (!k || String(getSelection()).length > k.textContent.length) return;
    const t = k.textContent.trim(); const r = document.createRange(); r.selectNodeContents(k); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('📋 ' + T('Đã copy') + ' ' + t)).catch(() => { try { document.execCommand('copy'); toast('📋 ' + T('Đã copy') + ' ' + t); } catch (er) { /* bỏ qua */ } });
  });
}

async function khoTong(box) {
  const S = { tab: localStorage.getItem('pwh_kho_tab') || 'combo', q: '', page: 1, open: {}, over: false };
  box.innerHTML = `<div class="card-head"><div class="grow"><h2>📦 ${T('Kho tổng · SKU lẻ & SKU combo')}</h2>
      <p class="hint" style="margin:0">${T('Tồn SKU lẻ lấy thẳng từ Shopee. SKU combo không có tồn riêng: số combo bán được = SKU lẻ ít hàng nhất ÷ số lượng trong combo. Bán 1 combo thì trừ đúng các SKU lẻ bên trong.')}</p>
      <p class="hint" id="khSync" style="margin:4px 0 0"></p></div>
      <div class="row" style="gap:6px;flex-wrap:wrap;justify-content:flex-end">
        <button class="btn sm" id="khSyncBtn" type="button">↻ ${T('Lấy tồn Shopee mới')}</button>
        <button class="btn ghost sm" id="khImpCb" type="button">⬆ ${T('Nhập file combo')}</button>
        <button class="btn ghost sm" id="khImpLe" type="button">⬆ ${T('Nhập file SKU lẻ')}</button>
        <button class="btn ghost sm" id="khExpCb" type="button">⬇ ${T('Xuất combo')}</button>
        <button class="btn ghost sm" id="khExpLe" type="button">⬇ ${T('Xuất SKU lẻ')}</button>
        <button class="btn ghost sm" id="khTpl" type="button">⬇ ${T('File mẫu')}</button>
        <input type="file" id="khFile" accept=".xlsx,.xls,.csv" hidden />
      </div></div>
    <div class="stats" id="khStats"></div>
    <div class="row" style="margin:6px 0 10px;gap:8px;flex-wrap:wrap">
      <div class="seg" id="khTab" role="group"><button type="button" data-t="combo">${T('SKU combo')}</button><button type="button" data-t="le">${T('SKU lẻ')}</button><button type="button" data-t="np">${T('Combo chưa có thành phần')}</button><button type="button" data-t="unk">${T('Mã bán chưa có trong kho')}</button></div>
      <input type="search" id="khQ" placeholder="${T('Tìm mã combo, SKU lẻ, tên…')}" style="min-width:260px" />
      <label class="row" style="gap:4px;font-size:13px" id="khOverL"><input type="checkbox" id="khOver" /> ${T('Chỉ combo để tồn Shopee cao hơn SKU lẻ cho phép')}</label>
    </div>
    <p class="hint" id="khMeta" style="margin:0 0 8px"></p>
    <div class="tbl-wrap" id="khTbl"><div class="loading">${T('Đang tải…')}</div></div><div class="pager" id="khPager"></div>`;
  let D = null, imp = 'le', poll = null;
  const when = (t) => (t ? new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '');
  const load = async () => { D = await api('/api/kho'); stats(); draw(); syncInfo(D.stockSync || {}); };
  function syncInfo(r) {
    if (!$('#khSync')) return;
    $('#khSync').innerHTML = r.busy ? `⏳ ${T('Đang lấy tồn kho từ Shopee… (khoảng 1–3 phút, cứ làm việc khác)')}` : [r.last ? `🔄 ${T('Tồn Shopee cập nhật lúc')} <b>${when(r.last)}</b> · ${T('tự cập nhật mỗi giờ')}` : (D && !D.live ? T('Đang xem dữ liệu mẫu (chưa nối Shopee).') : `🔄 ${T('Tồn Shopee tự cập nhật mỗi giờ')}`), r.err ? `<span class="down">⚠️ ${esc(r.err)}</span>` : ''].filter(Boolean).join(' · ');
    $('#khSyncBtn').disabled = !!r.busy;
    if (r.busy && !poll) poll = setInterval(async () => { if (!document.body.contains(box)) { clearInterval(poll); poll = null; return; } const x = await api('/api/kho/sync-shopee').catch(() => ({})); if (!x.busy) { clearInterval(poll); poll = null; toast(x.err ? '⚠️ ' + x.err : '✅ ' + T('Đã cập nhật tồn kho từ Shopee')); await load(); } else syncInfo(x); }, 8000);
  }
  function stats() {
    const low = D.le.filter((x) => x.cur <= 0).length, over = D.combo.filter((x) => x.over).length, miss = D.combo.filter((x) => x.missing).length;
    $('#khStats').innerHTML = [['🧩', 'SKU combo có thành phần', nf(D.combo.length), 'var(--purple-ll)', 'combo'], ['🏷️', 'SKU lẻ (Shopee + file kho)', nf(D.le.length), '#e6f0ff', 'le'], ['🔴', 'SKU lẻ hết hàng', nf(low), 'var(--red-l)', 'le'], ['⚠️', 'Combo để tồn Shopee cao hơn SKU lẻ cho phép', nf(over), 'var(--yellow-l)', 'over'], ['📝', 'Combo chưa có thành phần', nf(D.noParts.length), 'var(--pink-l)', 'np'], ['❓', 'Combo có SKU lẻ không tìm thấy', nf(miss), '#f1f1f4', 'combo']]
      .map(([i, t, v, bg, go]) => `<div class="stat" data-go="${go}" style="cursor:pointer"><div class="ic" style="background:${bg}">${i}</div><div><div class="t">${T(t)}</div><div class="v num">${v}</div></div></div>`).join('');
    const m = D.meta || {};
    $('#khMeta').innerHTML = [m.combosAt ? `${T('File combo')}: <b data-no-i18n>${esc(m.combosFile || '')}</b> (${when(m.combosAt)})` : T('Chưa có file combo: bấm "Nhập file combo" (dùng mẫu combo hoặc file giá công ty có cột "Individual SKUs of the combo").'), m.itemsAt ? `${T('File SKU lẻ')}: <b data-no-i18n>${esc(m.itemsFile || '')}</b> (${when(m.itemsAt)}) · ${T('mã có trong file lấy tồn file trừ đơn bán, còn lại lấy tồn Shopee')}` : ''].filter(Boolean).join(' · ');
    [...$('#khTab').children].forEach((b) => b.classList.toggle('on', b.dataset.t === S.tab));
    $('#khOverL').style.display = S.tab === 'combo' ? '' : 'none'; $('#khOver').checked = S.over;
  }
  const match = (x) => { if (!S.q) return true; const s = S.q.toLowerCase(); return String(x.sku).toLowerCase().includes(s) || String(x.name || '').toLowerCase().includes(s) || (x.parts || []).some((p) => p.sku.toLowerCase().includes(s)); };
  const short = (t, n = 60) => (t && t.length > n ? t.slice(0, n - 1) + '…' : t || '');
  const srcTag = (src) => (src === 'file' ? `<span class="tag">${T('file kho')}</span>` : src === 'shopee' ? `<span class="tag g">Shopee</span>` : '');
  function draw() {
    const PER = 40; let L, html;
    if (S.tab === 'combo') {
      L = D.combo.filter(match).filter((c) => !S.over || c.over).sort((a, b) => (b.over - a.over) || ((a.canSell ?? -1) - (b.canSell ?? -1)));
      const rows = L.slice((S.page - 1) * PER, S.page * PER);
      html = L.length ? `<table class="t"><thead><tr><th>${T('SKU combo')}</th><th>${T('SKU lẻ bên trong')}</th><th class="r">${T('Giá nhập')}</th><th class="r">${T('Tồn Shopee (combo)')}</th><th class="r">${T('Bán được theo SKU lẻ')}</th></tr></thead><tbody>${rows.map((c) => {
        const op = S.open[c.sku];
        const pl = c.parts.map((p) => `<div class="kp-line"><b class="kcode">${esc(p.sku)}</b> ×${nf(p.qty)} · ${p.cur == null ? `<span class="tag k">${T('không tìm thấy')}</span>` : `${T('tồn')} <b class="${p.cur < p.qty ? 'down' : ''}">${nf(p.cur)}</b>`}</div>`).join('');
        const sub = op ? `<tr class="kh-sub"><td colspan="5"><table class="t kh-parts"><thead><tr><th>${T('SKU lẻ')}</th><th class="r">${T('SL / combo')}</th><th class="r">${T('Tồn SKU lẻ')}</th><th class="r">${T('Đủ cho')}</th></tr></thead><tbody>${c.parts.map((p) => `<tr><td><b class="kcode">${esc(p.sku)}</b> <span class="muted" data-no-i18n>${esc(short(p.name, 70))}</span> ${p.cur == null ? `<span class="tag k">${T('không có trên Shopee / file kho')}</span>` : srcTag(p.src)}</td><td class="r num">×${nf(p.qty)}</td><td class="r num">${p.cur == null ? '–' : `<span class="${p.cur <= 0 ? 'down' : ''}">${nf(p.cur)}</span>`}</td><td class="r num">${p.cur == null ? '–' : `${nf(Math.max(0, Math.floor(p.cur / p.qty)))} ${T('combo')}`}</td></tr>`).join('')}</tbody></table></td></tr>` : '';
        return `<tr class="kh-row" data-sku="${esc(c.sku)}"><td class="pn"><span data-no-i18n>${esc(short(c.name || c.sku, 80))}</span><div class="sku"><span class="kbadge">${T('Combo')}</span> <span class="kcode">${esc(c.sku)}</span>${c.retail ? ' · ' + vnd(c.retail) : ''} <button class="kh-tg" type="button" data-sku="${esc(c.sku)}">${op ? '▴ ' + T('ẩn') : '▾ ' + T('chi tiết')}</button></div></td><td class="kparts-cell">${pl}</td><td class="r num">${c.cost != null ? vnd(c.cost) : '–'}</td><td class="r num">${c.shopee == null ? `<span class="muted">${T('không bán')}</span>` : c.over ? `<span class="tag k" title="${T('Shopee đang để tồn cao hơn số combo làm được từ SKU lẻ, dễ bán lố')}">${nf(c.shopee)} ⚠️</span>` : nf(c.shopee)}</td><td class="r num"><b class="${c.canSell === 0 ? 'down' : ''}">${c.canSell == null ? '–' : nf(c.canSell)}</b></td></tr>${sub}`;
      }).join('')}</tbody></table>` : `<div class="empty">${D.combo.length ? T('Không có combo nào khớp') : T('Chưa có combo. Nhập file combo theo mẫu.')} 🐾</div>`;
    } else if (S.tab === 'le') {
      L = D.le.filter(match).sort((a, b) => (b.inCombos - a.inCombos) || (a.cur - b.cur));
      const rows = L.slice((S.page - 1) * PER, S.page * PER);
      html = L.length ? `<table class="t"><thead><tr><th>${T('SKU lẻ')}</th><th>${T('Nguồn tồn')}</th><th class="r">${T('Giá nhập')}</th><th class="r">${T('Giá bán')}</th><th class="r">${T('Tồn Shopee')}</th><th class="r">${T('Tồn file kho (đã trừ đơn)')}</th><th class="r">${T('Nằm trong')}</th></tr></thead><tbody>${rows.map((x) => `<tr><td class="pn"><span data-no-i18n>${esc(short(x.name || x.sku, 80))}</span><div class="sku"><span class="kcode">${esc(x.sku)}</span>${x.unit ? ` · <span data-no-i18n>${esc(x.unit)}</span>` : ''}</div></td><td>${srcTag(x.src)}</td><td class="r num">${x.cost != null ? vnd(x.cost) : '–'}</td><td class="r num">${x.retail ? vnd(x.retail) : '–'}</td><td class="r num"><b class="${x.src === 'shopee' && x.cur <= 0 ? 'down' : ''}">${x.shopee == null ? '–' : nf(x.shopee)}</b></td><td class="r num">${x.src === 'file' ? `<b class="${x.cur <= 0 ? 'down' : ''}">${nf(x.cur)}</b>${x.soldDirect || x.soldCombo ? `<div class="sku">${T('nhập')} ${nf(x.stock)} − ${T('lẻ')} ${nf(x.soldDirect)} − ${T('combo')} ${nf(x.soldCombo)}</div>` : ''}` : '–'}</td><td class="r num">${x.inCombos ? `${nf(x.inCombos)} ${T('combo')}` : '–'}</td></tr>`).join('')}</tbody></table>` : `<div class="empty">${T('Không có mã nào khớp')} 🐾</div>`;
    } else if (S.tab === 'np') {
      L = D.noParts.filter(match).sort((a, b) => b.sold14 - a.sold14);
      html = L.length ? `<p class="hint">${T('Các combo đang bán trên Shopee nhưng chưa biết SKU lẻ bên trong (file giá công ty bị trống hoặc #REF!). Bấm "Xuất để điền", điền cột MÃ SP CON rồi nhập lại bằng "Nhập file combo" (bấm Hủy để chỉ thêm).')}</p><div class="row" style="margin-bottom:8px"><button class="btn sm" id="khExpNp" type="button">⬇ ${T('Xuất')} ${nf(D.noParts.length)} ${T('combo để điền')}</button></div><table class="t"><thead><tr><th>${T('SKU combo')}</th><th class="r">${T('Số lượng đoán theo tên')}</th><th class="r">${T('Tồn Shopee')}</th><th class="r">${T('Bán 14 ngày')}</th></tr></thead><tbody>${L.slice((S.page - 1) * PER, S.page * PER).map((u) => `<tr><td class="pn"><span data-no-i18n>${esc(short(u.name, 90))}</span><div class="sku"><span class="kcode">${esc(u.sku)}</span></div></td><td class="r num">${u.pack ? '×' + nf(u.pack) : '–'}</td><td class="r num">${u.shopee == null ? '–' : nf(u.shopee)}</td><td class="r num">${nf(u.sold14)}</td></tr>`).join('')}</tbody></table>` : `<div class="empty">${T('Mọi combo trên Shopee đều đã có thành phần')} 🎉</div>`;
    } else {
      L = D.unknown.filter(match);
      html = L.length ? `<p class="hint">${T('Các mã đã bán nhưng không có trên Shopee hiện tại và chưa có trong file kho, nên chưa trừ tồn được')} (${nf(D.unknownN)} ${T('mã')}).</p><table class="t"><thead><tr><th>${T('SKU')}</th><th class="r">${T('Đã bán')}</th></tr></thead><tbody>${L.slice((S.page - 1) * PER, S.page * PER).map((u) => `<tr><td class="pn"><span data-no-i18n>${esc(u.name)}</span><div class="sku"><span class="kcode">${esc(u.sku)}</span></div></td><td class="r num">${nf(u.qty)}</td></tr>`).join('')}</tbody></table>` : `<div class="empty">${T('Không có mã nào thiếu')} 🐾</div>`;
    }
    $('#khTbl').innerHTML = html;
    const pages = Math.max(1, Math.ceil(L.length / PER));
    $('#khPager').innerHTML = L.length > PER ? `${nf(L.length)} ${T('mã')} · ${T('trang')} ${S.page}/${pages} ${S.page > 1 ? `<button class="btn ghost sm" data-pg="${S.page - 1}">←</button>` : ''}${S.page < pages ? `<button class="btn ghost sm" data-pg="${S.page + 1}">→</button>` : ''}` : (L.length ? `${nf(L.length)} ${T('mã')}` : '');
  }
  const setTab = (t) => { S.tab = t; S.page = 1; try { localStorage.setItem('pwh_kho_tab', S.tab); } catch (er) { /* bỏ qua */ } stats(); draw(); };
  $('#khTab').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) { S.over = false; setTab(b.dataset.t); } };
  $('#khStats').onclick = (e) => { const b = e.target.closest('[data-go]'); if (!b) return; const g = b.dataset.go; S.over = g === 'over'; setTab(g === 'over' ? 'combo' : g); };
  $('#khOver').onchange = (e) => { S.over = e.target.checked; S.page = 1; draw(); };
  let tq; $('#khQ').oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { S.q = e.target.value.trim(); S.page = 1; draw(); }, 200); };
  $('#khPager').onclick = (e) => { const b = e.target.closest('[data-pg]'); if (b) { S.page = +b.dataset.pg; draw(); } };
  $('#khTbl').onclick = (e) => {
    if (e.target.closest('#khExpNp')) { const A = [KHO_HEAD_CB]; D.noParts.forEach((u) => A.push([u.sku, u.name, '', '', '', u.pack || '', ''])); book([[A, 'KHO_HANG']], `combo-chua-co-thanh-phan-${today()}.xlsx`).catch((er) => toast('⚠️ ' + er.message)); return; }
    // chỉ mở/đóng khi bấm nút "chi tiết" — bấm/quét chữ trong dòng để copy không làm vẽ lại bảng
    const r = e.target.closest('.kh-tg'); if (!r) return; S.open[r.dataset.sku] = !S.open[r.dataset.sku]; draw();
  };
  $('#khSyncBtn').onclick = async () => { const r = await post('/api/kho/sync-shopee'); if (r.error) return toast('⚠️ ' + r.error); syncInfo(r); };
  $('#khImpLe').onclick = () => { imp = 'le'; $('#khFile').click(); };
  $('#khImpCb').onclick = () => { imp = 'combo'; $('#khFile').click(); };
  $('#khFile').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const XLSX = await loadSheetJS();
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames.find((n) => /kho/i.test(n)) || wb.SheetNames[0]];
      let rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false });
      let hd = (rows[0] || []).map((x) => String(x || '').toUpperCase());
      if (!hd.some((x) => x.includes('MÃ COMBO') || x.includes('MÃ SẢN PHẨM'))) { const pr = khoFromPriceFile(XLSX, wb); if (pr) { rows = pr; hd = KHO_HEAD_CB.map((x) => x.toUpperCase()); imp = 'combo'; } }
      const isCb = hd.some((x) => x.includes('MÃ COMBO')), isLe = hd.some((x) => x.includes('MÃ SẢN PHẨM'));
      if (imp === 'combo' && !isCb && isLe) imp = 'le'; else if (imp === 'le' && !isLe && isCb) imp = 'combo';
      let replace = false;
      if (imp === 'combo') replace = confirm(T('Thay toàn bộ danh sách combo bằng file này?\nOK = thay hết · Hủy = chỉ thêm/cập nhật các combo có trong file'));
      const r = await post('/api/kho/import', { type: imp, rows, file: f.name, replace });
      if (r.error) return toast('⚠️ ' + r.error);
      toast(imp === 'combo' ? `✅ ${T('Đã nhập')} ${nf(r.add + r.upd)} combo (${nf(r.parts)} ${T('dòng SKU con')})` : `✅ ${T('Đã nhập')} ${nf(r.add + r.upd)} SKU ${T('lẻ')} · ${nf(r.stockSet)} ${T('mã có tồn kho')}`);
      S.tab = imp; S.page = 1; await load();
    } catch (err) { toast('⚠️ ' + err.message); }
  };
  const book = async (sheets, name) => { const XLSX = await loadSheetJS(); const wb = XLSX.utils.book_new(); sheets.forEach(([aoa, sn]) => { const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = aoa[0].map((h) => ({ wch: Math.max(12, String(h).length + 2) })); XLSX.utils.book_append_sheet(wb, ws, sn); }); XLSX.writeFile(wb, name); };
  const today = () => new Date().toISOString().slice(0, 10);
  $('#khExpLe').onclick = () => book([[[KHO_HEAD_LE, ...D.le.map((x) => [x.sku, x.name || '', x.unit || '', x.vat ?? '', x.cost ?? '', x.wholesale ?? '', x.retail ?? '', x.barcode || '', x.cur, x.image || '', x.desc || '', x.invoiceName || ''])], 'KHO_HANG']], `SKU-le-${today()}.xlsx`).catch((e) => toast('⚠️ ' + e.message));
  $('#khExpCb').onclick = () => { const A = [KHO_HEAD_CB]; D.combo.forEach((c) => c.parts.forEach((p, i) => A.push(i ? [null, null, p.sku, null, null, p.qty, null] : [c.sku, c.name || '', p.sku, c.wholesale ?? '', c.retail ?? '', p.qty, c.costOwn ?? '']))); book([[A, 'KHO_HANG']], `SKU-combo-${today()}.xlsx`).catch((e) => toast('⚠️ ' + e.message)); };
  $('#khTpl').onclick = async () => {
    await book([[[KHO_HEAD_LE, ['V1', 'Váy dạ hội', 'Chiếc', 0, 20000, 250000, 300000, 123456, 10, '', '', 'OKE']], 'KHO_HANG']], 'mau-SKU-le.xlsx');
    await book([[[KHO_HEAD_CB, ['CBQUANAO', 'Combo quần áo', 'AOKHOAC', 150000, 200000, 1, ''], [null, null, 'AOPHONG', null, null, 1, null], [null, null, 'QUANJEAN', null, null, 2, null]], 'KHO_HANG']], 'mau-SKU-combo.xlsx');
  };
  await load();
}
