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

async function khoTong(box) {
  const S = { tab: localStorage.getItem('pwh_kho_tab') || 'combo', q: '', page: 1, open: {} };
  box.innerHTML = `<div class="card-head"><div class="grow"><h2>📦 ${T('Kho tổng · SKU lẻ & SKU combo')}</h2>
      <p class="hint" style="margin:0">${T('Nhập/xuất theo mẫu phần mềm kho. SKU combo không có tồn riêng: khi bán 1 combo, hệ thống trừ tồn đúng các SKU con bên trong theo số lượng.')}</p></div>
      <div class="row" style="gap:6px;flex-wrap:wrap">
        <button class="btn sm" id="khImpLe" type="button">⬆ ${T('Nhập file SKU lẻ')}</button>
        <button class="btn sm" id="khImpCb" type="button">⬆ ${T('Nhập file combo')}</button>
        <button class="btn ghost sm" id="khExpLe" type="button">⬇ ${T('Xuất SKU lẻ')}</button>
        <button class="btn ghost sm" id="khExpCb" type="button">⬇ ${T('Xuất combo')}</button>
        <button class="btn ghost sm" id="khTpl" type="button">⬇ ${T('File mẫu')}</button>
        <input type="file" id="khFile" accept=".xlsx,.xls,.csv" hidden />
      </div></div>
    <div class="stats" id="khStats"></div>
    <div class="row" style="margin:6px 0 10px;gap:8px">
      <div class="seg" id="khTab" role="group"><button type="button" data-t="combo">${T('SKU combo')}</button><button type="button" data-t="le">${T('SKU lẻ')}</button><button type="button" data-t="unk">${T('Mã bán chưa có trong kho')}</button></div>
      <input type="search" id="khQ" placeholder="${T('Tìm mã, tên…')}" style="min-width:240px" />
    </div>
    <p class="hint" id="khMeta" style="margin:0 0 8px"></p>
    <div class="tbl-wrap" id="khTbl"><div class="loading">${T('Đang tải…')}</div></div><div class="pager" id="khPager"></div>`;
  let D = null, imp = 'le';
  const load = async () => { D = await api('/api/kho'); stats(); draw(); };
  const when = (t) => (t ? new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '');
  function stats() {
    const low = D.le.filter((x) => x.cur <= 0).length, cbZero = D.combo.filter((x) => x.canSell === 0).length, miss = D.combo.filter((x) => x.missing).length;
    $('#khStats').innerHTML = [['🧩', 'SKU combo', nf(D.combo.length), 'var(--purple-l, #eee9ff)'], ['🏷️', 'SKU lẻ', nf(D.le.length), 'var(--blue-l, #e6f0ff)'], ['🔴', 'SKU lẻ hết hàng', nf(low), 'var(--red-l)'], ['⛔', 'Combo không bán được (thiếu SKU con)', nf(cbZero), 'var(--yellow-l)'], ['❓', 'Combo có SKU con không tìm thấy', nf(miss), 'var(--pink-l)']]
      .map(([i, t, v, bg]) => `<div class="stat"><div class="ic" style="background:${bg}">${i}</div><div><div class="t">${T(t)}</div><div class="v num">${v}</div></div></div>`).join('');
    const m = D.meta || {};
    $('#khMeta').innerHTML = [m.itemsAt ? `${T('File SKU lẻ')}: <b data-no-i18n>${esc(m.itemsFile || '')}</b> (${when(m.itemsAt)})` : '', m.combosAt ? `${T('File combo')}: <b data-no-i18n>${esc(m.combosFile || '')}</b> (${when(m.combosAt)})` : '', D.orders ? `${T('Đã trừ tồn theo')} <b>${nf(D.orders)}</b> ${T('đơn từ lúc nhập tồn')}` : ''].filter(Boolean).join(' · ') || T('Chưa nhập file nào. Bấm "File mẫu" để tải 2 mẫu, điền rồi nhập lên.');
    [...$('#khTab').children].forEach((b) => b.classList.toggle('on', b.dataset.t === S.tab));
  }
  const match = (x) => { if (!S.q) return true; const s = S.q.toLowerCase(); return String(x.sku).toLowerCase().includes(s) || String(x.name || '').toLowerCase().includes(s) || (x.parts || []).some((p) => p.sku.toLowerCase().includes(s)); };
  function draw() {
    const PER = 40; let L, html;
    if (S.tab === 'combo') {
      L = D.combo.filter(match).sort((a, b) => (a.canSell ?? -1) - (b.canSell ?? -1));
      const rows = L.slice((S.page - 1) * PER, S.page * PER);
      html = L.length ? `<table class="t"><thead><tr><th>${T('SKU combo')}</th><th class="r">${T('Thành phần')}</th><th class="r">${T('Giá bán lẻ')}</th><th class="r">${T('Giá nhập (tổng SKU con)')}</th><th class="r">${T('Bán được')}</th></tr></thead><tbody>${rows.map((c) => {
        const op = S.open[c.sku];
        const sub = op ? `<tr class="kh-sub"><td colspan="5"><table class="t kh-parts"><thead><tr><th>${T('SKU con')}</th><th class="r">${T('SL / combo')}</th><th class="r">${T('Tồn SKU con')}</th><th class="r">${T('Đủ cho')}</th></tr></thead><tbody>${c.parts.map((p) => `<tr><td><b>${esc(p.sku)}</b> <span class="muted" data-no-i18n>${esc(p.name || '')}</span>${p.cur == null ? ` <span class="tag k">${T('chưa có trong kho')}</span>` : p.src === 'shopee' ? ` <span class="muted">(${T('tồn Shopee')})</span>` : ''}</td><td class="r num">×${nf(p.qty)}</td><td class="r num">${p.cur == null ? '–' : `<span class="${p.cur <= 0 ? 'down' : ''}">${nf(p.cur)}</span>`}</td><td class="r num">${p.cur == null ? '–' : `${nf(Math.max(0, Math.floor(p.cur / p.qty)))} ${T('combo')}`}</td></tr>`).join('')}</tbody></table></td></tr>` : '';
        return `<tr class="kh-row" data-sku="${esc(c.sku)}" style="cursor:pointer"><td class="pn"><span data-no-i18n>${esc(c.name || c.sku)}</span><div class="sku"><span class="kbadge">${T('Combo')}</span> ${esc(c.sku)}</div></td><td class="r"><span class="tag">${c.parts.length} ${T('thành phần')}</span> ${op ? '▴' : '▾'}</td><td class="r num">${c.retail != null ? vnd(c.retail) : '–'}</td><td class="r num">${c.cost != null ? vnd(c.cost) : '–'}</td><td class="r num"><b class="${c.canSell === 0 ? 'down' : ''}">${c.canSell == null ? '–' : nf(c.canSell)}</b></td></tr>${sub}`;
      }).join('')}</tbody></table>` : `<div class="empty">${D.combo.length ? T('Không có mã nào khớp') : T('Chưa có combo. Nhập file combo theo mẫu.')} 🐾</div>`;
    } else if (S.tab === 'le') {
      L = D.le.filter(match).sort((a, b) => a.cur - b.cur);
      const rows = L.slice((S.page - 1) * PER, S.page * PER);
      html = L.length ? `<table class="t"><thead><tr><th>${T('SKU lẻ')}</th><th class="r">${T('Giá nhập')}</th><th class="r">${T('Giá bán lẻ')}</th><th class="r">${T('Tồn đã nhập')}</th><th class="r">${T('Đã bán lẻ')}</th><th class="r">${T('Đã bán qua combo')}</th><th class="r">${T('Tồn hiện tại')}</th></tr></thead><tbody>${rows.map((x) => `<tr><td class="pn"><span data-no-i18n>${esc(x.name || x.sku)}</span><div class="sku">${esc(x.sku)}${x.unit ? ` · <span data-no-i18n>${esc(x.unit)}</span>` : ''}${x.inCombos ? ` · ${T('nằm trong')} ${x.inCombos} ${T('combo')}` : ''}</div></td><td class="r num">${x.cost != null ? vnd(x.cost) : '–'}</td><td class="r num">${x.retail != null ? vnd(x.retail) : '–'}</td><td class="r num">${nf(x.stock)}</td><td class="r num">${x.soldDirect ? '−' + nf(x.soldDirect) : '0'}</td><td class="r num">${x.soldCombo ? '−' + nf(x.soldCombo) : '0'}</td><td class="r num"><b class="${x.cur <= 0 ? 'down' : ''}">${nf(x.cur)}</b></td></tr>`).join('')}</tbody></table>` : `<div class="empty">${D.le.length ? T('Không có mã nào khớp') : T('Chưa có SKU lẻ. Nhập file SKU lẻ theo mẫu.')} 🐾</div>`;
    } else {
      L = D.unknown.filter(match);
      html = L.length ? `<p class="hint">${T('Các mã đã bán trên Shopee nhưng chưa có trong file SKU lẻ hoặc combo, nên chưa trừ tồn được')} (${nf(D.unknownN)} ${T('mã')}).</p><table class="t"><thead><tr><th>${T('SKU')}</th><th class="r">${T('Đã bán')}</th></tr></thead><tbody>${L.slice((S.page - 1) * PER, S.page * PER).map((u) => `<tr><td class="pn"><span data-no-i18n>${esc(u.name)}</span><div class="sku">${esc(u.sku)}</div></td><td class="r num">${nf(u.qty)}</td></tr>`).join('')}</tbody></table>` : `<div class="empty">${D.le.length || D.combo.length ? T('Mọi mã đã bán đều có trong kho') : T('Nhập file kho trước để so khớp')} 🐾</div>`;
    }
    $('#khTbl').innerHTML = html;
    const pages = Math.max(1, Math.ceil(L.length / PER));
    $('#khPager').innerHTML = L.length > PER ? `${nf(L.length)} ${T('mã')} · ${T('trang')} ${S.page}/${pages} ${S.page > 1 ? `<button class="btn ghost sm" data-pg="${S.page - 1}">←</button>` : ''}${S.page < pages ? `<button class="btn ghost sm" data-pg="${S.page + 1}">→</button>` : ''}` : '';
  }
  $('#khTab').onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; S.tab = b.dataset.t; S.page = 1; try { localStorage.setItem('pwh_kho_tab', S.tab); } catch (er) { /* bỏ qua */ } stats(); draw(); };
  let tq; $('#khQ').oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { S.q = e.target.value.trim(); S.page = 1; draw(); }, 200); };
  $('#khPager').onclick = (e) => { const b = e.target.closest('[data-pg]'); if (b) { S.page = +b.dataset.pg; draw(); } };
  $('#khTbl').onclick = (e) => { const r = e.target.closest('.kh-row'); if (!r) return; S.open[r.dataset.sku] = !S.open[r.dataset.sku]; draw(); };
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
