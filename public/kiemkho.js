'use strict';
/* global $, esc, vnd, nf, api, post, toast, T, loadSheetJS */
// 🧮 Kiểm kho: phiếu kiểm kho, so tồn thực tế với tồn Shopee + hàng giữ cho đơn chưa giao.
// File mẫu giống phần mềm kho: Mã sản phẩm | Tên sản phẩm | Giá nhập | Tồn kho trên phần mềm | Giữ hàng | Tồn kho thực tế
const KK_HEAD = ['Mã sản phẩm', 'Tên sản phẩm', 'Giá nhập', 'Tồn kho trên phần mềm', 'Giữ hàng', 'Tồn kho thực tế'];
const kkWhen = (t) => (t ? new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
const kkDiff = (n) => (n > 0 ? `<span class="up">+ ${nf(n)}</span>` : n < 0 ? `<span class="down">− ${nf(-n)}</span>` : '<span class="muted">0</span>');
async function kkBook(aoa, name, sheet = 'KHO_HANG') { const XLSX = await loadSheetJS(); const wb = XLSX.utils.book_new(); const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = aoa[0].map((h, i) => ({ wch: i === 1 ? 50 : Math.max(14, String(h).length + 2) })); XLSX.utils.book_append_sheet(wb, ws, sheet); XLSX.writeFile(wb, name); }
// tiêu đề cột sắp xếp: bấm lần 1 = số to → nhỏ (↓), lần 2 = nhỏ → to (↑), lần 3 = bỏ sắp xếp
const kkTh = (F, k, label) => `<th class="r"><button type="button" class="kk-sort ${F.sk === k ? 'on' : ''}" data-sk="${k}" title="${F.sk === k ? (F.sd < 0 ? T('Đang: số to → số nhỏ. Bấm để đảo') : T('Đang: số nhỏ → số to. Bấm để bỏ sắp xếp')) : T('Bấm để xếp số to → số nhỏ')}">${label} <i>${F.sk === k ? (F.sd < 0 ? '↓' : '↑') : '⇅'}</i></button></th>`;
const kkSortClick = (F, k) => { if (F.sk !== k) { F.sk = k; F.sd = -1; } else if (F.sd < 0) F.sd = 1; else { F.sk = ''; F.sd = -1; } };
const kkSortBar = (F, keys) => `<div class="kk-sortbar"><span class="hint">${T('Xếp theo')}:</span>${keys.map(([k, l]) => `<button type="button" class="kk-sortchip ${F.sk === k ? 'on' : ''}" data-sk="${k}">${l}${F.sk === k ? (F.sd < 0 ? ' ↓ ' + T('to → nhỏ') : ' ↑ ' + T('nhỏ → to')) : ''}</button>`).join('')}${F.sk ? `<button type="button" class="kk-sortchip x" data-sk="__reset">✕ ${T('Bỏ sắp xếp')}</button>` : ''}</div>`;
const kkToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10).split('-').reverse().join('_');

async function pageStockCheck(el) {
  const S = { tab: 'done', q: '' };
  async function list() {
    const L = await api('/api/kho/stk');
    const nDone = L.filter((x) => x.status === 'done').length, nDraft = L.length - nDone;
    el.innerHTML = `<section class="card"><div class="card-head"><div class="grow"><h2>🧮 ${T('Kiểm kho')}</h2>
        <p class="hint" style="margin:0">${T('Đếm hàng thật trên kệ rồi so với')} <b>${T('Tồn sổ sách = Tồn Shopee + Giữ hàng')}</b> ${T('(hàng của đơn chưa giao vẫn nằm trong kho). Chỉ kiểm SKU lẻ: đơn combo đang chờ được quy ra SKU lẻ bên trong. Tồn thực tế không được dưới 0.')}</p></div>
        <button class="btn" id="kkNew" type="button">＋ ${T('Tạo phiếu kiểm kho')}</button></div>
      <div class="row" style="gap:8px;margin-bottom:10px"><div class="seg" id="kkTab"><button type="button" data-t="done">${T('Phiếu hoàn thành')} (${nDone})</button><button type="button" data-t="draft">${T('Phiếu nháp')} (${nDraft})</button></div>
        <input type="search" id="kkQ" placeholder="${T('Tìm mã phiếu, ghi chú…')}" style="min-width:260px" value="${esc(S.q)}" /></div>
      <div class="tbl-wrap" id="kkList"></div></section>`;
    const draw = () => {
      [...$('#kkTab').children].forEach((b) => b.classList.toggle('on', b.dataset.t === S.tab));
      const R = L.filter((x) => x.status === S.tab).filter((x) => !S.q || (x.code + ' ' + x.note + ' ' + x.by).toLowerCase().includes(S.q.toLowerCase()));
      $('#kkList').innerHTML = R.length ? `<table class="t"><thead><tr><th>${T('Mã phiếu')}</th><th class="r">${T('SP đã kiểm')}</th><th class="r">${T('SL thực tế')}</th><th class="r">${T('SL lệch tăng')}</th><th class="r">${T('SL lệch giảm')}</th><th class="r">${T('Giá trị lệch (giá nhập)')}</th><th>${T('Ngày kiểm')}</th><th>${T('Ghi chú')}</th></tr></thead><tbody>${R.map((x) => `<tr><td><a href="#" class="kk-open" data-id="${x.id}"><b>${esc(x.code)}</b></a>${x.kho ? ` <span class="tag g" title="${T('Đã ghi tồn thực tế vào Kho tổng')}">${T('Kho tổng')}</span>` : ''}<div class="sku">${esc(x.by)}</div></td><td class="r num">${nf(x.n)}</td><td class="r num">${nf(x.real)}</td><td class="r num">${x.upQty ? `<span class="up">+ ${nf(x.upQty)}</span> <span class="muted">(${nf(x.up)} ${T('mã')})</span>` : '0'}</td><td class="r num">${x.downQty ? `<span class="down">− ${nf(x.downQty)}</span> <span class="muted">(${nf(x.down)} ${T('mã')})</span>` : '0'}</td><td class="r num">${x.value ? `<span class="${x.value < 0 ? 'down' : 'up'}">${vnd(x.value)}</span>` : '0'}</td><td>${kkWhen(x.doneAt || x.at)}</td><td data-no-i18n>${esc(x.note)}</td></tr>`).join('')}</tbody></table>` : `<div class="empty">${S.tab === 'done' ? T('Chưa có phiếu kiểm kho nào. Bấm "Tạo phiếu kiểm kho".') : T('Không có phiếu nháp.')} 🐾</div>`;
    };
    draw();
    $('#kkTab').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) { S.tab = b.dataset.t; draw(); } };
    let tq; $('#kkQ').oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { S.q = e.target.value.trim(); draw(); }, 200); };
    $('#kkList').onclick = (e) => { const a = e.target.closest('.kk-open'); if (!a) return; e.preventDefault(); detail(a.dataset.id); };
    $('#kkNew').onclick = () => edit(null);
  }

  // ---------- tạo / sửa phiếu ----------
  async function edit(draft) {
    el.innerHTML = `<div class="loading">${T('Đang lấy danh sách SKU lẻ và tồn Shopee…')}</div>`;
    const sheet = await api('/api/kho/stk/sheet');
    const BY = Object.fromEntries(sheet.map((x) => [x.sku, x]));
    const V = {}; // sku → tồn thực tế (chuỗi người dùng nhập)
    const extra = {}; // mã có trong file nhưng không có trong danh sách SKU lẻ
    if (draft) draft.items.forEach((x) => { V[x.sku] = String(x.real); if (!BY[x.sku]) extra[x.sku] = { sku: x.sku, name: x.name, cost: x.cost, shopee: null, hold: 0 }; });
    const F = { q: '', only: draft ? 'entered' : 'all', page: 1, errs: [], sk: '', sd: -1 };
    el.innerHTML = `<section class="card"><div class="card-head"><div class="grow"><h2>🧮 ${draft ? `${T('Phiếu nháp')} ${esc(draft.code)}` : T('Tạo phiếu kiểm kho')}</h2><p class="hint" style="margin:0">${T('Có')} ${nf(sheet.length)} ${T('SKU lẻ (Shopee + Kho tổng). Mã để trống = chưa kiểm, không tính vào phiếu.')}</p></div><button class="btn ghost sm" id="kkBack" type="button">← ${T('Danh sách phiếu')}</button></div>
      <div class="kk-steps">
        <div class="kk-step"><b>${T('Bước 1')}</b><p class="hint">${T('Tải file danh sách sản phẩm để đếm. Không thêm/xóa cột để tránh lỗi.')}</p>
          <select id="kkScope"><option value="all">${T('Tất cả SKU lẻ')}</option><option value="stock">${T('SKU lẻ đang có tồn Shopee hoặc đang giữ hàng')}</option><option value="combo">${T('SKU lẻ nằm trong combo')}</option><option value="view">${T('Các mã đang hiện ở bảng dưới (theo tìm kiếm)')}</option></select>
          <button class="btn ghost sm" id="kkDl" type="button">⬇ ${T('Tải file kiểm kho')}</button></div>
        <div class="kk-step"><b>${T('Bước 2')}</b><p class="hint">${T('Tải lên file đã điền cột "Tồn kho thực tế" (nhận cả file xuất từ phần mềm kho cùng mẫu).')}</p>
          <button class="btn sm" id="kkUp" type="button">⬆ ${T('Chọn file kiểm kho')}</button><input type="file" id="kkFile" accept=".xlsx,.xls,.csv" hidden /> <span class="hint" id="kkFileName"></span></div>
        <div class="kk-step"><b>${T('Bước 3')}</b><p class="hint">${T('Xem lệch ở bảng dưới, sửa trực tiếp nếu cần, rồi Lưu nháp hoặc Hoàn thành.')}</p></div>
      </div>
      <div id="kkErr"></div>
      <div class="stats" id="kkStats"></div>
      <div class="row" style="gap:8px;margin:8px 0;flex-wrap:wrap"><input type="search" id="kkS" placeholder="${T('Tìm mã, tên…')}" style="min-width:260px" />
        <div class="seg" id="kkOnly"><button type="button" data-o="all">${T('Tất cả')}</button><button type="button" data-o="entered">${T('Đã nhập')}</button><button type="button" data-o="diff">${T('Có lệch')}</button><button type="button" data-o="empty">${T('Chưa nhập')}</button></div>
        <button class="btn ghost sm" id="kkFillBook" type="button" title="${T('Điền tồn thực tế = tồn sổ sách cho các mã đang hiện mà chưa nhập')}">${T('Điền = sổ sách cho mã chưa nhập')}</button></div>
      <div class="tbl-wrap" id="kkTbl"></div><div class="pager" id="kkPager"></div>
      <div class="kk-foot"><textarea id="kkNote" rows="2" placeholder="${T('Ghi chú (VD: Kiểm kê cuối tháng 12)')}">${esc(draft?.note || '')}</textarea>
        <label class="row" style="gap:6px;font-size:13px"><input type="checkbox" id="kkKho" checked /> ${T('Khi hoàn thành: lấy tồn thực tế làm tồn gốc trong Kho tổng (đơn bán sau đó tự trừ tiếp)')}</label>
        <div class="row" style="gap:8px;justify-content:flex-end"><button class="btn ghost" id="kkDraft" type="button">💾 ${T('Lưu nháp')}</button><button class="btn" id="kkDone" type="button">✅ ${T('Hoàn thành kiểm kho')}</button></div></div></section>`;
    const rowsAll = () => sheet.concat(Object.values(extra));
    const book = (x) => (x.shopee || 0) + (x.hold || 0);
    const val = (sku) => { const v = V[sku]; if (v == null || String(v).trim() === '') return null; const n = Number(String(v).replace(/[^\d.-]/g, '')); return Number.isFinite(n) ? n : NaN; };
    const bad = (n) => n != null && (!Number.isFinite(n) || n < 0 || !Number.isInteger(n));
    function filtered() {
      let L = rowsAll();
      if (F.q) { const s = F.q.toLowerCase(); L = L.filter((x) => x.sku.toLowerCase().includes(s) || String(x.name).toLowerCase().includes(s)); }
      if (F.only === 'entered') L = L.filter((x) => val(x.sku) != null);
      else if (F.only === 'empty') L = L.filter((x) => val(x.sku) == null);
      else if (F.only === 'diff') L = L.filter((x) => { const n = val(x.sku); return n != null && (bad(n) || n !== book(x)); });
      if (F.sk) {
        const nv = (x) => { const v = val(x.sku); return v == null || bad(v) ? null : v; };
        const SV = { cost: (x) => x.cost ?? null, shopee: (x) => x.shopee ?? null, hold: (x) => x.hold || 0, book: (x) => book(x), real: nv, diff: (x) => { const v = nv(x); return v == null ? null : v - book(x); }, value: (x) => { const v = nv(x); return v == null ? null : (v - book(x)) * (x.cost || 0); } };
        L = [...L].sort((a, b) => { const A = SV[F.sk](a), B = SV[F.sk](b); if (A == null && B == null) return a.sku.localeCompare(b.sku); if (A == null) return 1; if (B == null) return -1; return F.sd * (A - B) || a.sku.localeCompare(b.sku); });
      }
      return L;
    }
    function stats() {
      let n = 0, real = 0, up = 0, down = 0, upQ = 0, downQ = 0, value = 0, nb = 0;
      rowsAll().forEach((x) => { const v = val(x.sku); if (v == null) return; if (bad(v)) { nb++; return; } n++; real += v; const d = v - book(x); if (d > 0) { up++; upQ += d; } else if (d < 0) { down++; downQ += -d; } value += d * (x.cost || 0); });
      $('#kkStats').innerHTML = [['📋', 'SP đã kiểm', `${nf(n)} / ${nf(rowsAll().length)}`], ['📦', 'SL thực tế', nf(real)], ['⬆️', 'SL lệch tăng', `+ ${nf(upQ)} (${nf(up)} ${T('mã')})`], ['⬇️', 'SL lệch giảm', `− ${nf(downQ)} (${nf(down)} ${T('mã')})`], ['💰', 'Giá trị lệch (giá nhập)', vnd(value)], ...(nb ? [['⛔', 'Dòng lỗi (âm / không phải số)', nf(nb)]] : [])]
        .map(([i, t, v]) => `<div class="stat"><div class="ic">${i}</div><div><div class="t">${T(t)}</div><div class="v num">${v}</div></div></div>`).join('');
      [...$('#kkOnly').children].forEach((b) => b.classList.toggle('on', b.dataset.o === F.only));
    }
    function draw() {
      const L = filtered(), PER = 100, pages = Math.max(1, Math.ceil(L.length / PER)); if (F.page > pages) F.page = pages;
      const rows = L.slice((F.page - 1) * PER, F.page * PER);
      $('#kkTbl').innerHTML = L.length ? `${kkSortBar(F, [['diff', T('Lệch')], ['value', T('Giá trị lệch')], ['real', T('Tồn thực tế')], ['book', T('Tồn sổ sách')]])}<table class="t kk-t"><thead><tr><th>${T('Sản phẩm')}</th>${kkTh(F, 'cost', T('Giá nhập'))}${kkTh(F, 'shopee', T('Tồn Shopee'))}${kkTh(F, 'hold', T('Giữ hàng'))}${kkTh(F, 'book', T('Tồn sổ sách'))}${kkTh(F, 'real', T('Tồn thực tế'))}${kkTh(F, 'diff', T('Lệch'))}</tr></thead><tbody>${rows.map((x) => { const v = val(x.sku); const b = book(x); return `<tr class="${bad(v) ? 'kk-bad' : ''}"><td class="pn"><span data-no-i18n>${esc(x.name || '')}</span><div class="sku"><span class="kcode">${esc(x.sku)}</span>${extra[x.sku] ? ` <span class="tag k">${T('không có trong danh sách SKU lẻ')}</span>` : ''}</div></td><td class="r num">${x.cost != null ? vnd(x.cost) : '–'}</td><td class="r num">${x.shopee == null ? '–' : nf(x.shopee)}</td><td class="r num">${x.hold ? nf(x.hold) : '0'}</td><td class="r num"><b>${nf(b)}</b></td><td class="r"><input class="kk-in" type="number" min="0" step="1" inputmode="numeric" data-sku="${esc(x.sku)}" value="${esc(V[x.sku] ?? '')}" placeholder="–" /></td><td class="r num kk-d">${v == null ? '' : bad(v) ? `<span class="down">${T('không hợp lệ')}</span>` : kkDiff(v - b)}</td></tr>`; }).join('')}</tbody></table>` : `<div class="empty">${T('Không có mã nào')} 🐾</div>`;
      $('#kkPager').innerHTML = `${nf(L.length)} ${T('mã')}${pages > 1 ? ` · ${T('trang')} ${F.page}/${pages} ${F.page > 1 ? `<button class="btn ghost sm" data-pg="${F.page - 1}">←</button>` : ''}${F.page < pages ? `<button class="btn ghost sm" data-pg="${F.page + 1}">→</button>` : ''}` : ''}`;
      stats();
    }
    function showErr(list) {
      F.errs = list || [];
      $('#kkErr').innerHTML = F.errs.length ? `<div class="kk-errbox">⛔ <b>${nf(F.errs.length)} ${T('dòng lỗi')}</b> — ${T('Tồn kho thực tế phải là số nguyên, không được dưới 0. Sửa trong file rồi tải lại, hoặc sửa trực tiếp ở bảng (lọc "Có lệch").')}<ul>${F.errs.slice(0, 15).map((e) => `<li>${T('Dòng')} ${e.row}: <b>${esc(e.sku)}</b> — ${T(e.msg)}${e.val != null ? ` (<span data-no-i18n>${esc(String(e.val))}</span>)` : ''}</li>`).join('')}${F.errs.length > 15 ? `<li>… ${T('và')} ${nf(F.errs.length - 15)} ${T('dòng khác')}</li>` : ''}</ul></div>` : '';
    }
    $('#kkTbl').addEventListener('input', (e) => {
      const i = e.target.closest('.kk-in'); if (!i) return;
      if (String(i.value).trim().startsWith('-')) { i.value = ''; toast('⚠️ ' + T('Tồn kho thực tế không được dưới 0')); }
      V[i.dataset.sku] = i.value; const x = BY[i.dataset.sku] || extra[i.dataset.sku]; const v = val(i.dataset.sku);
      i.closest('tr').classList.toggle('kk-bad', bad(v)); i.closest('tr').querySelector('.kk-d').innerHTML = v == null ? '' : bad(v) ? `<span class="down">${T('không hợp lệ')}</span>` : kkDiff(v - book(x)); stats();
    });
    $('#kkOnly').onclick = (e) => { const b = e.target.closest('[data-o]'); if (b) { F.only = b.dataset.o; F.page = 1; draw(); } };
    $('#kkTbl').addEventListener('click', (e) => { const b = e.target.closest('[data-sk]'); if (!b) return; if (b.dataset.sk === '__reset') { F.sk = ''; F.sd = -1; } else kkSortClick(F, b.dataset.sk); F.page = 1; draw(); });
    let tq; $('#kkS').oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { F.q = e.target.value.trim(); F.page = 1; draw(); }, 200); };
    $('#kkPager').onclick = (e) => { const b = e.target.closest('[data-pg]'); if (b) { F.page = +b.dataset.pg; draw(); } };
    $('#kkBack').onclick = () => { if (Object.keys(V).length && !confirm(T('Rời trang? Số liệu chưa lưu sẽ mất.'))) return; list(); };
    $('#kkFillBook').onclick = () => { const L = filtered().filter((x) => val(x.sku) == null); if (!L.length) return toast(T('Không có mã nào chưa nhập trong danh sách đang hiện')); if (!confirm(`${T('Điền tồn thực tế = tồn sổ sách cho')} ${nf(L.length)} ${T('mã chưa nhập đang hiện?')}`)) return; L.forEach((x) => { V[x.sku] = String(Math.max(0, book(x))); }); draw(); };
    $('#kkDl').onclick = async () => {
      const sc = $('#kkScope').value;
      let L = sc === 'view' ? filtered() : sheet;
      if (sc === 'stock') L = L.filter((x) => (x.shopee || 0) > 0 || x.hold > 0); else if (sc === 'combo') L = L.filter((x) => x.inCombos > 0);
      const A = [KK_HEAD, ...L.map((x) => [x.sku, x.name || '', x.cost ?? 0, Math.max(0, x.shopee || 0), x.hold || 0, V[x.sku] != null && String(V[x.sku]).trim() !== '' ? Number(V[x.sku]) : null])];
      await kkBook(A, `Kho_hang_${kkToday()}.xlsx`).catch((er) => toast('⚠️ ' + er.message));
    };
    $('#kkUp').onclick = () => $('#kkFile').click();
    $('#kkFile').onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try {
        const XLSX = await loadSheetJS(); const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
        let got = null;
        for (const n of wb.SheetNames) {
          const A = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null, blankrows: false });
          for (let h = 0; h < Math.min(10, A.length) && !got; h++) {
            const H = (A[h] || []).map((x) => String(x ?? '').toLowerCase().trim());
            const cs = H.findIndex((x) => /^mã sản phẩm|^ma san pham|^sku/.test(x)), cr = H.findIndex((x) => /thực tế|thuc te/.test(x)), cn = H.findIndex((x) => /^tên sản phẩm/.test(x));
            if (cs >= 0 && cr >= 0) got = { A, h, cs, cr, cn };
          }
          if (got) break;
        }
        if (!got) return toast('⚠️ ' + T('Không thấy cột "Mã sản phẩm" và "Tồn kho thực tế" trong file.'));
        const errs = []; let n = 0; const seen = new Set();
        got.A.slice(got.h + 1).forEach((r, k) => {
          const sku = String(r[got.cs] ?? '').trim(); if (!sku) return; const raw = r[got.cr]; const row = got.h + k + 2;
          if (raw == null || String(raw).trim() === '') return;
          const num = Number(String(raw).replace(/[^\d.-]/g, ''));
          if (seen.has(sku)) { errs.push({ row, sku, msg: 'Mã bị trùng trong file', val: raw }); return; } seen.add(sku);
          if (!Number.isFinite(num)) errs.push({ row, sku, msg: 'Tồn thực tế không phải số', val: raw });
          else if (num < 0) errs.push({ row, sku, msg: 'Tồn thực tế không được dưới 0', val: raw });
          else if (!Number.isInteger(num)) errs.push({ row, sku, msg: 'Tồn thực tế phải là số nguyên', val: raw });
          V[sku] = String(raw); n++;
          if (!BY[sku] && !extra[sku]) extra[sku] = { sku, name: got.cn >= 0 ? String(r[got.cn] ?? '') : '', cost: null, shopee: null, hold: 0 };
        });
        $('#kkFileName').textContent = `${f.name} · ${nf(n)} ${T('mã có tồn thực tế')}`;
        showErr(errs); F.only = errs.length ? 'diff' : 'entered'; F.page = 1; draw();
        toast(errs.length ? `⚠️ ${nf(errs.length)} ${T('dòng lỗi, xem khung đỏ')}` : `✅ ${T('Đã đọc')} ${nf(n)} ${T('mã')}`);
      } catch (er) { toast('⚠️ ' + er.message); }
    };
    async function save(status) {
      const items = Object.entries(V).filter(([, v]) => String(v ?? '').trim() !== '').map(([sku, real]) => ({ sku, real, name: (BY[sku] || extra[sku] || {}).name }));
      const nb = items.filter((x) => bad(val(x.sku))).length;
      if (nb) { toast(`⛔ ${nf(nb)} ${T('dòng lỗi: tồn thực tế phải là số nguyên, không dưới 0')}`); F.only = 'diff'; draw(); return; }
      if (!items.length) return toast('⚠️ ' + T('Chưa nhập tồn thực tế cho mã nào'));
      if (status === 'done' && !confirm(`${T('Hoàn thành phiếu kiểm kho với')} ${nf(items.length)} ${T('mã')}?${$('#kkKho').checked ? '\n' + T('Tồn thực tế sẽ thành tồn gốc trong Kho tổng.') : ''}\n${T('Phiếu hoàn thành không sửa/xóa được.')}`)) return;
      const r = await post('/api/kho/stk/save', { id: draft?.id, items, note: $('#kkNote').value, status, kho: $('#kkKho').checked });
      if (r.error) { showErr(r.errors || []); return toast('⚠️ ' + r.error); }
      toast(status === 'done' ? `✅ ${T('Đã hoàn thành phiếu')} ${r.code}` : `💾 ${T('Đã lưu nháp')} ${r.code}`);
      if (status === 'done') detail(r.id); else { draft = { id: r.id, code: r.code, items: [], note: $('#kkNote').value }; }
    }
    $('#kkDraft').onclick = () => save('draft').catch((er) => toast('⚠️ ' + er.message));
    $('#kkDone').onclick = () => save('done').catch((er) => toast('⚠️ ' + er.message));
    draw();
  }

  // ---------- xem phiếu ----------
  async function detail(id) {
    el.innerHTML = `<div class="loading">${T('Đang tải…')}</div>`;
    const s = await api('/api/kho/stk/get?id=' + encodeURIComponent(id));
    if (s.error) { toast('⚠️ ' + s.error); return list(); }
    const F = { q: '', only: 'diff', sk: '', sd: -1 };
    el.innerHTML = `<section class="card"><div class="card-head"><div class="grow"><h2>🧮 ${T('Phiếu kiểm kho')} ${esc(s.code)} ${s.status === 'done' ? `<span class="tag g">${T('Hoàn thành')}</span>` : `<span class="tag y">${T('Nháp')}</span>`}</h2>
        <p class="hint" style="margin:0">${T('Tạo')}: ${kkWhen(s.at)}${s.doneAt ? ` · ${T('Hoàn thành')}: ${kkWhen(s.doneAt)}` : ''}${s.by ? ` · ${esc(s.by)}` : ''}${s.kho ? ` · ${T('đã ghi tồn thực tế vào Kho tổng')}` : ''}${s.note ? ` · <span data-no-i18n>${esc(s.note)}</span>` : ''}</p>${s.push ? `<p class="hint" style="margin:2px 0 0">⬆ ${T('Đã cập nhật tồn lên Shopee lúc')} ${kkWhen(s.push.at)}${s.push.by ? ` (${esc(s.push.by)})` : ''}: <b class="up">${nf(s.push.ok)}</b> ${T('mã thành công')}${s.push.fail ? `, <b class="down">${nf(s.push.fail)}</b> ${T('lỗi')}` : ''}${s.push.combo ? ` · ${T('có cả combo')}` : ''}</p>` : ''}</div>
        <div class="row" style="gap:6px"><button class="btn ghost sm" id="kkBack" type="button">← ${T('Danh sách phiếu')}</button><button class="btn ghost sm" id="kkExp" type="button">⬇ ${T('Xuất Excel')}</button>${s.status === 'done' ? `<button class="btn sm" id="kkPush" type="button">⬆ ${T('Cập nhật tồn thực tế lên Shopee')}</button>` : ''}${s.status === 'draft' ? `<button class="btn ghost sm" id="kkDel" type="button">🗑 ${T('Xóa nháp')}</button><button class="btn sm" id="kkEdit" type="button">✏️ ${T('Tiếp tục kiểm')}</button>` : ''}</div></div>
      <div class="stats">${[['📋', 'SP đã kiểm', nf(s.items.length)], ['📦', 'SL thực tế', nf(s.sum.real)], ['⬆️', 'SL lệch tăng', `+ ${nf(s.sum.upQty)} (${nf(s.sum.up)} ${T('mã')})`], ['⬇️', 'SL lệch giảm', `− ${nf(s.sum.downQty)} (${nf(s.sum.down)} ${T('mã')})`], ['💰', 'Giá trị lệch (giá nhập)', vnd(s.sum.value)]].map(([i, t, v]) => `<div class="stat"><div class="ic">${i}</div><div><div class="t">${T(t)}</div><div class="v num">${v}</div></div></div>`).join('')}</div>
      <div id="kkPushBox"></div>
      <div class="row" style="gap:8px;margin:8px 0"><input type="search" id="kkS" placeholder="${T('Tìm mã, tên…')}" style="min-width:260px" /><div class="seg" id="kkOnly"><button type="button" data-o="diff">${T('Có lệch')}</button><button type="button" data-o="up">${T('Lệch tăng')}</button><button type="button" data-o="down">${T('Lệch giảm')}</button><button type="button" data-o="all">${T('Tất cả')}</button></div></div>
      <div class="tbl-wrap" id="kkTbl"></div></section>`;
    const draw = () => {
      [...$('#kkOnly').children].forEach((b) => b.classList.toggle('on', b.dataset.o === F.only));
      let L = s.items;
      if (F.only === 'diff') L = L.filter((x) => x.diff); else if (F.only === 'up') L = L.filter((x) => x.diff > 0); else if (F.only === 'down') L = L.filter((x) => x.diff < 0);
      if (F.q) { const q = F.q.toLowerCase(); L = L.filter((x) => x.sku.toLowerCase().includes(q) || String(x.name).toLowerCase().includes(q)); }
      const SV = { cost: (x) => x.cost || 0, shopee: (x) => x.shopee ?? -1, hold: (x) => x.hold || 0, book: (x) => x.book, real: (x) => x.real, diff: (x) => x.diff, value: (x) => x.diff * (x.cost || 0) };
      L = F.sk ? [...L].sort((a, b) => F.sd * (SV[F.sk](a) - SV[F.sk](b)) || a.sku.localeCompare(b.sku)) : [...L].sort((a, b) => Math.abs(b.diff * (b.cost || 1)) - Math.abs(a.diff * (a.cost || 1)));
      $('#kkTbl').innerHTML = (L.length ? kkSortBar(F, [['diff', T('Lệch')], ['value', T('Giá trị lệch')], ['real', T('Tồn thực tế')], ['cost', T('Giá nhập')]]) : '') + (L.length ? `<table class="t"><thead><tr><th>${T('Sản phẩm')}</th>${kkTh(F, 'cost', T('Giá nhập'))}${kkTh(F, 'shopee', T('Tồn Shopee'))}${kkTh(F, 'hold', T('Giữ hàng'))}${kkTh(F, 'book', T('Tồn sổ sách'))}${kkTh(F, 'real', T('Tồn thực tế'))}${kkTh(F, 'diff', T('Lệch'))}${kkTh(F, 'value', T('Giá trị lệch'))}</tr></thead><tbody>${L.slice(0, 500).map((x) => `<tr><td class="pn"><span data-no-i18n>${esc(x.name)}</span><div class="sku"><span class="kcode">${esc(x.sku)}</span></div></td><td class="r num">${x.cost != null ? vnd(x.cost) : '–'}</td><td class="r num">${x.shopee == null ? '–' : nf(x.shopee)}</td><td class="r num">${nf(x.hold)}</td><td class="r num">${nf(x.book)}</td><td class="r num"><b>${nf(x.real)}</b></td><td class="r num">${kkDiff(x.diff)}</td><td class="r num">${x.cost ? `<span class="${x.diff < 0 ? 'down' : x.diff > 0 ? 'up' : ''}">${vnd(x.diff * x.cost)}</span>` : '–'}</td></tr>`).join('')}</tbody></table>${L.length > 500 ? `<p class="hint">${T('Đang hiện 500 dòng đầu, xuất Excel để xem hết.')}</p>` : ''}` : `<div class="empty">${F.only === 'diff' ? T('Không có mã nào lệch') + ' 🎉' : T('Không có mã nào')}</div>`);
    };
    draw();
    $('#kkOnly').onclick = (e) => { const b = e.target.closest('[data-o]'); if (b) { F.only = b.dataset.o; draw(); } };
    $('#kkTbl').onclick = (e) => { const b = e.target.closest('[data-sk]'); if (!b) return; if (b.dataset.sk === '__reset') { F.sk = ''; F.sd = -1; } else kkSortClick(F, b.dataset.sk); draw(); };
    let tq; $('#kkS').oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { F.q = e.target.value.trim(); draw(); }, 200); };
    $('#kkBack').onclick = () => list();
    $('#kkExp').onclick = () => kkBook([[...KK_HEAD, 'Tồn sổ sách (Shopee + giữ hàng)', 'Lệch', 'Giá trị lệch'], ...s.items.map((x) => [x.sku, x.name, x.cost ?? 0, Math.max(0, x.shopee || 0), x.hold, x.real, x.book, x.diff, (x.cost || 0) * x.diff])], `Kiem_kho_${s.code}.xlsx`).catch((er) => toast('⚠️ ' + er.message));
    if ($('#kkDel')) $('#kkDel').onclick = async () => { if (!confirm(T('Xóa phiếu nháp này?'))) return; const r = await post('/api/kho/stk/delete', { id: s.id }); if (r.error) return toast('⚠️ ' + r.error); toast(T('Đã xóa phiếu nháp')); S.tab = 'draft'; list(); };
    if ($('#kkEdit')) $('#kkEdit').onclick = () => edit(s);
    if ($('#kkPush')) $('#kkPush').onclick = () => pushPanel(s, $('#kkPushBox'));
  }
  // ---------- cập nhật tồn thực tế lên Shopee ----------
  async function pushPanel(s, box) {
    const P = { combo: false, all: false, data: null };
    const load = async () => { box.innerHTML = `<div class="loading">${T('Đang tính tồn mới…')}</div>`; P.data = await api(`/api/kho/stk/plan?id=${encodeURIComponent(s.id)}&combo=${P.combo ? 1 : 0}`); draw(); };
    const draw = () => {
      const d = P.data; if (d.error) { box.innerHTML = `<div class="kk-errbox">⚠️ ${esc(d.error)}</div>`; return; }
      const L = d.rows.filter((x) => P.all || (x.onShopee && x.next !== x.cur));
      box.innerHTML = `<div class="kk-push"><div class="row" style="justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap"><div><h3 style="margin:0 0 4px">⬆ ${T('Cập nhật tồn thực tế lên Shopee')}</h3>
          <p class="hint" style="margin:0">${T('Tồn Shopee mới')} = <b>${T('Thực tế')} − ${T('Giữ hàng lúc kiểm')} − ${T('SL đã bán từ lúc kiểm')}</b> (${T('không dưới 0')}). ${T('Mã không có trên Shopee được bỏ qua.')}</p></div>
          <button class="btn ghost sm" id="kpClose" type="button">✕ ${T('Đóng')}</button></div>
        <div class="row" style="gap:14px;margin:8px 0;flex-wrap:wrap;font-size:13px"><label class="row" style="gap:5px"><input type="checkbox" id="kpCombo" ${P.combo ? 'checked' : ''}/> ${T('Cập nhật luôn tồn các combo chứa các SKU này (= số combo làm được từ SKU lẻ)')}</label><label class="row" style="gap:5px"><input type="checkbox" id="kpAll" ${P.all ? 'checked' : ''}/> ${T('Hiện cả mã không đổi / không có trên Shopee')}</label></div>
        <p style="margin:4px 0 8px"><b>${nf(d.change)}</b> ${T('mã sẽ đổi tồn trên Shopee')} · ${nf(d.same)} ${T('mã đã khớp')} · ${nf(d.notOnShopee)} ${T('mã không có trên Shopee')}</p>
        <div class="tbl-wrap" style="max-height:420px;overflow:auto"><table class="t"><thead><tr><th>${T('Mã')}</th><th class="r">${T('Thực tế')}</th><th class="r">${T('Giữ hàng')}</th><th class="r">${T('Bán từ lúc kiểm')}</th><th class="r">${T('Tồn Shopee hiện tại')}</th><th class="r">${T('Tồn Shopee mới')}</th><th class="r">${T('Thay đổi')}</th></tr></thead><tbody>${L.slice(0, 800).map((x) => `<tr><td class="pn"><span data-no-i18n>${esc(x.name || '')}</span><div class="sku">${x.kind === 'combo' ? `<span class="kbadge">${T('Combo')}</span> ` : ''}<span class="kcode">${esc(x.sku)}</span>${x.parts ? ` · <span class="muted">${esc(x.parts)}</span>` : ''}</div></td><td class="r num">${x.kind === 'le' ? nf(x.real) : '–'}</td><td class="r num">${x.kind === 'le' ? nf(x.hold) : '–'}</td><td class="r num">${x.kind === 'le' ? nf(x.sold) : '–'}</td><td class="r num">${x.cur == null ? `<span class="muted">${T('không có')}</span>` : nf(x.cur)}</td><td class="r num"><b>${x.onShopee ? nf(x.next) : '–'}</b></td><td class="r num">${x.onShopee ? kkDiff(x.next - x.cur) : `<span class="muted">${T('bỏ qua')}</span>`}</td></tr>`).join('')}</tbody></table></div>
        <div class="row" style="justify-content:flex-end;gap:8px;margin-top:10px"><span class="hint" id="kpState"></span><button class="btn" id="kpGo" type="button" ${d.change ? '' : 'disabled'}>⬆ ${T('Cập nhật')} ${nf(d.change)} ${T('mã lên Shopee')}</button></div></div>`;
      $('#kpClose').onclick = () => { box.innerHTML = ''; };
      $('#kpCombo').onchange = (e) => { P.combo = e.target.checked; load(); };
      $('#kpAll').onchange = (e) => { P.all = e.target.checked; draw(); };
      $('#kpGo').onclick = go;
    };
    async function go() {
      const d = P.data;
      if (!confirm(`${T('Sửa tồn kho THẬT trên Shopee cho')} ${nf(d.change)} ${T('mã')}${P.combo ? ' ' + T('(gồm cả combo)') : ''}?\n${T('Khách sẽ thấy và mua theo số tồn mới ngay.')}`)) return;
      const r = await post('/api/kho/stk/push', { id: s.id, combo: P.combo });
      if (r.error) return toast('⚠️ ' + r.error);
      $('#kpGo').disabled = true;
      const tick = async () => {
        const x = await api('/api/kho/stk/push').catch(() => ({ busy: true }));
        if (!document.body.contains(box)) return;
        if (x.busy) { $('#kpState').textContent = `⏳ ${T('Đang cập nhật')} ${nf(x.done || 0)}/${nf(x.total || d.change)}…`; setTimeout(tick, 2000); return; }
        toast(x.fail.length ? `⚠️ ${nf(x.ok)} ${T('mã thành công')}, ${nf(x.fail.length)} ${T('lỗi')}` : `✅ ${T('Đã cập nhật')} ${nf(x.ok)} ${T('mã lên Shopee')}`);
        box.innerHTML = `<div class="kk-push"><h3 style="margin:0 0 6px">${x.fail.length ? '⚠️' : '✅'} ${T('Kết quả cập nhật tồn lên Shopee')}</h3><p style="margin:0"><b class="up">${nf(x.ok)}</b> ${T('mã thành công')}${x.fail.length ? `, <b class="down">${nf(x.fail.length)}</b> ${T('mã lỗi')}` : ''}.</p>${x.fail.length ? `<ul class="hint" style="margin:6px 0 0 18px">${x.fail.slice(0, 30).map((f) => `<li><b>${esc(f.sku)}</b>: <span data-no-i18n>${esc(f.msg)}</span></li>`).join('')}</ul>` : ''}<div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn ghost sm" id="kpClose" type="button">${T('Đóng')}</button></div></div>`;
        $('#kpClose').onclick = () => detail(s.id);
      };
      setTimeout(tick, 1500);
    }
    await load();
  }
  await list();
}
