'use strict';
/* global $, esc, nf, api, post, toast, T */
// ⚡ Hỏa tốc: bật / tắt kênh vận chuyển Hỏa tốc của shop, tự động theo khung giờ
const EX_DAYS = [[1, 'T2'], [2, 'T3'], [3, 'T4'], [4, 'T5'], [5, 'T6'], [6, 'T7'], [7, 'CN']];
const exWhen = (t) => { if (!t) return ''; const d = new Date(t); const today = new Date(); const tm = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); if (d.toDateString() === today.toDateString()) return `${tm} ${T('hôm nay')}`; const tmr = new Date(today.getTime() + 864e5); if (d.toDateString() === tmr.toDateString()) return `${tm} ${T('ngày mai')}`; return `${tm} ${['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][d.getDay()]} ${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}`; };
const exSw = (on, attrs = '') => `<button type="button" class="ex-sw ${on ? 'on' : ''}" ${attrs}><i></i></button>`;

async function pageExpress(el) {
  let V = null, showAll = false, dirty = false;
  let SL = [], SEL = {};
  el.innerHTML = `<div class="loading">${T('Đang lấy kênh vận chuyển từ Shopee…')}</div>`;
  async function load(refresh) {
    V = await api('/api/express' + (refresh ? '?refresh=1' : ''));
    SL = JSON.parse(JSON.stringify(V.cfg.slots || []));
    SEL = {}; V.shops.forEach((s) => { SEL[s.id] = s.channels.filter((c) => c.sel).map((c) => c.id); });
    dirty = false; draw();
  }
  const inWin = (slots, t) => { // giống máy chủ: giờ VN
    const d = new Date(t + 7 * 3600e3); const m = d.getUTCHours() * 60 + d.getUTCMinutes(); const day = d.getUTCDay() || 7; const prev = day === 1 ? 7 : day - 1;
    const mm = (s) => { const [h, x] = s.split(':').map(Number); return h * 60 + x; };
    return slots.some((s) => { const a = mm(s.from), b = mm(s.to); const ds = s.days?.length ? s.days : [1, 2, 3, 4, 5, 6, 7]; if (a === b) return ds.includes(day); if (a < b) return ds.includes(day) && m >= a && m < b; return (ds.includes(day) && m >= a) || (ds.includes(prev) && m < b); });
  };
  function timeline() {
    // 7 hàng × 24 giờ, mỗi ô 30 phút
    const now = new Date(Date.now() + 7 * 3600e3); const nowDay = now.getUTCDay() || 7; const nowM = now.getUTCHours() * 60 + now.getUTCMinutes();
    const monday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (nowDay - 1) * 864e5 - 7 * 3600e3;
    return `<div class="ex-tl"><div class="ex-tl-h"><span></span>${[0, 3, 6, 9, 12, 15, 18, 21].map((h) => `<b style="left:${h / 24 * 100}%">${h}h</b>`).join('')}</div>${EX_DAYS.map(([d, l]) => `<div class="ex-tl-r"><span>${l}</span><div class="ex-tl-bar">${Array.from({ length: 48 }, (_, i) => `<i class="${inWin(SL, monday + (d - 1) * 864e5 + i * 30 * 60e3 + 60e3) ? 'on' : ''}"></i>`).join('')}${d === nowDay ? `<em style="left:${nowM / 1440 * 100}%" title="${T('Bây giờ')}"></em>` : ''}</div></div>`).join('')}</div>`;
  }
  function draw() {
    const C = V.cfg; const now = V.now; const anySel = Object.values(SEL).some((a) => a.length);
    const next = now.next ? `${now.next.on ? '⚡ ' + T('Tự BẬT lúc') : '⏸ ' + T('Tự TẮT lúc')} <b>${exWhen(now.next.at)}</b>` : '';
    el.innerHTML = `
      <section class="card ex-head">
        <div class="card-head"><div class="grow"><h2>⚡ ${T('Hỏa tốc')}</h2><p class="hint" style="margin:0">${T('Bật / tắt kênh giao Hỏa tốc của shop trên Shopee, bấm tay hoặc tự động theo khung giờ (giờ Việt Nam). Ngoài khung giờ kênh tự tắt để tránh nhận đơn hỏa tốc khi kho không kịp xử lý.')}</p></div>
          <button class="btn ghost sm" id="exRef" type="button">↻ ${T('Lấy lại từ Shopee')}</button></div>
        ${(() => { const E = V.shops.flatMap((s) => s.channels.filter((c) => c.express && !(c.blocked && !c.enabled))); const on = E.filter((c) => c.enabled).length; const all = E.length && on === E.length;
          return `<div class="ex-auto ex-master" style="margin-bottom:10px"><div class="row" style="gap:10px;align-items:center">${exSw(all, `id="exMaster" ${E.length ? '' : 'disabled'}`)}<div><b>${T('Hỏa tốc toàn shop')}</b> ${all ? `<span class="tag g">${T('ĐANG BẬT')}</span>` : on ? `<span class="tag y">${T('Bật một phần')}</span>` : `<span class="tag k">${T('ĐANG TẮT')}</span>`}<div class="hint" style="margin:0">${T('Bật = bật hết tất cả kênh Hỏa tốc · Tắt = tắt hết tất cả kênh Hỏa tốc')} · ${nf(on)}/${nf(E.length)} ${T('kênh đang bật')}</div></div></div>
            <div class="row" style="gap:6px"><button class="btn sm" id="exAllOn" type="button" ${E.length && !all ? '' : 'disabled'}>⚡ ${T('Bật tất cả')}</button><button class="btn ghost sm" id="exAllOff" type="button" ${on ? '' : 'disabled'}>⏸ ${T('Tắt tất cả')}</button></div></div>`; })()}
        <div class="ex-auto">
          <div class="row" style="gap:10px;align-items:center">${exSw(C.auto, 'id="exAuto"')}<div><b>${T('Tự động bật/tắt theo khung giờ')}</b><div class="hint" style="margin:0">${C.auto ? (SL.length ? (anySel ? `${now.inWindow ? `🟢 ${T('Đang trong khung giờ → Hỏa tốc BẬT')}` : `⚪ ${T('Ngoài khung giờ → Hỏa tốc TẮT')}`}${next ? ' · ' + next : ''}` : `⚠️ ${T('Chưa chọn kênh nào để chạy theo khung giờ (tick ô "Theo khung giờ" bên dưới)')}`) : `⚠️ ${T('Chưa có khung giờ nào')}`) : T('Đang tắt: kênh chỉ đổi khi bạn bấm tay')}${C.holdUntil && C.holdUntil > Date.now() ? ` · ✋ ${T('Bạn vừa bấm tay, tự động chạy lại từ')} ${exWhen(C.holdUntil)}` : ''}</div></div></div>
          ${V.live ? '' : `<span class="tag y">${T('Dữ liệu mẫu: chưa nối Shopee')}</span>`}
        </div>
      </section>
      <section class="card"><div class="card-head"><div class="grow"><h3 style="margin:0">🚚 ${T('Kênh vận chuyển')}</h3></div><label class="row" style="gap:6px;font-size:13px"><input type="checkbox" id="exAll" ${showAll ? 'checked' : ''}/> ${T('Hiện cả kênh thường')}</label></div>
        ${V.shops.map((s) => { const L = s.channels.filter((c) => showAll || c.express || c.sameday); return `<div class="ex-shop"><div class="ex-shop-h"><b data-no-i18n>${esc(s.name)}</b>${s.at ? `<span class="hint">${T('cập nhật')} ${exWhen(s.at)}</span>` : ''}${s.error ? `<span class="tag k">⚠️ ${esc(s.error)}</span>` : ''}</div>
          ${L.length ? `<table class="t ex-t"><thead><tr><th>${T('Kênh')}</th><th>${T('Trạng thái')}</th><th>${T('Bật / tắt ngay')}</th><th>${T('Theo khung giờ')}</th></tr></thead><tbody>${L.map((c) => `<tr><td><b data-no-i18n>${esc(c.name)}</b>${c.express ? ` <span class="tag o">⚡ ${T('Hỏa tốc')}</span>` : c.sameday ? ` <span class="tag b">🕑 ${T('Trong ngày')}</span>` : ''}<div class="sku">ID ${c.id}${c.cod ? ' · COD' : ''}${c.force ? ' · ' + T('Shopee bắt buộc bật') : ''}</div>${c.blocked ? `<div class="sku down">⛔ ${T('Shopee không cho')} ${c.blocked.want ? T('bật') : T('tắt')} ${c.blocked.want ? T('kênh này cho shop (shop chưa đăng ký / chưa đủ điều kiện). Cần bật trong Kênh người bán → Cài đặt vận chuyển.') : T('kênh này qua API. Cần tắt thẳng trong Kênh người bán → Cài đặt vận chuyển.')}</div>` : ''}</td><td>${c.enabled ? `<span class="tag g">${T('Đang bật')}</span>` : `<span class="tag">${T('Đang tắt')}</span>`}</td><td>${exSw(c.enabled, `data-tg="${c.id}" data-shop="${esc(s.id)}" ${c.force ? 'disabled' : ''}`)}</td><td><label class="row" style="gap:6px"><input type="checkbox" class="ex-sel" data-shop="${esc(s.id)}" data-id="${c.id}" ${(SEL[s.id] || []).includes(c.id) ? 'checked' : ''}/> ${T('chạy theo khung giờ')}</label></td></tr>`).join('')}</tbody></table>` : `<div class="empty">${s.channels.length ? T('Không thấy kênh Hỏa tốc. Tick "Hiện cả kênh thường" để chọn kênh khác.') : T('Chưa lấy được danh sách kênh.')}</div>`}</div>`; }).join('')}
      </section>
      <section class="card"><div class="card-head"><div class="grow"><h3 style="margin:0">🕒 ${T('Khung giờ bật Hỏa tốc')}</h3><p class="hint" style="margin:0">${T('Trong khung giờ: kênh đã chọn tự BẬT. Ngoài khung giờ: tự TẮT. Khung qua đêm (VD 22:00 → 02:00) vẫn được. Giờ bắt đầu = giờ kết thúc nghĩa là cả ngày.')}</p></div>
          <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn ghost sm" data-preset="office" type="button">${T('Mẫu: T2–T7 8:00–17:00')}</button><button class="btn ghost sm" data-preset="week" type="button">${T('Mẫu: cả tuần 8:00–20:00')}</button><button class="btn ghost sm" data-preset="split" type="button">${T('Mẫu: 2 ca 8–11h, 13–17h')}</button></div></div>
        <div id="exSlots">${SL.length ? SL.map((s, i) => `<div class="ex-slot" data-i="${i}"><div class="ex-days">${EX_DAYS.map(([d, l]) => `<button type="button" class="${(s.days || []).includes(d) ? 'on' : ''}" data-d="${d}">${l}</button>`).join('')}</div>
            <label>${T('Từ')} <input type="time" data-f="from" value="${esc(s.from)}" step="300"></label><label>${T('đến')} <input type="time" data-f="to" value="${esc(s.to)}" step="300"></label>
            <input type="text" data-f="note" value="${esc(s.note || '')}" placeholder="${T('Ghi chú (VD: ca sáng)')}" maxlength="40" style="width:150px">
            <button class="btn ghost sm" data-del type="button" title="${T('Xóa khung giờ')}">🗑</button></div>`).join('') : `<div class="empty">${T('Chưa có khung giờ. Bấm "+ Thêm khung giờ" hoặc chọn mẫu.')}</div>`}</div>
        <div class="row" style="gap:8px;margin:8px 0 12px"><button class="btn ghost sm" id="exAdd" type="button">＋ ${T('Thêm khung giờ')}</button><span class="grow"></span>${dirty ? `<span class="hint">${T('Có thay đổi chưa lưu')}</span>` : ''}<button class="btn" id="exSave" type="button" ${dirty ? '' : 'disabled'}>💾 ${T('Lưu khung giờ & kênh')}</button></div>
        <div class="ex-legend"><span><i class="on"></i> ${T('Hỏa tốc bật')}</span><span><i></i> ${T('Hỏa tốc tắt')}</span><span><em></em> ${T('Bây giờ')}</span></div>
        ${timeline()}
      </section>
      <section class="card"><div class="card-head"><h3 style="margin:0">📜 ${T('Nhật ký bật / tắt')}</h3></div>
        ${V.log.length ? `<div class="tbl-wrap" style="max-height:320px;overflow:auto"><table class="t"><thead><tr><th>${T('Lúc')}</th><th>${T('Kênh')}</th><th>${T('Thao tác')}</th><th>${T('Bởi')}</th><th>${T('Kết quả')}</th></tr></thead><tbody>${V.log.map((l) => `<tr><td>${new Date(l.at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</td><td data-no-i18n>${esc(l.name)}</td><td>${l.enabled ? `<span class="tag g">${T('BẬT')}</span>` : `<span class="tag">${T('TẮT')}</span>`}</td><td data-no-i18n>${esc(l.by || '')}</td><td>${l.ok ? '✅' : `<span class="down">⚠️ ${esc(l.msg || '')}</span>`}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${T('Chưa có lần bật / tắt nào')}</div>`}
      </section>`;
    bind();
  }
  const mark = () => { dirty = true; draw(); };
  function bind() {
    $('#exRef').onclick = () => load(true).catch((e) => toast('⚠️ ' + e.message));
    $('#exAll').onchange = (e) => { showAll = e.target.checked; draw(); };
    const master = async (on) => {
      const n = V.shops.reduce((a, s) => a + s.channels.filter((c) => c.express && c.enabled !== on && !(on && c.blocked)).length, 0); if (!n) return;
      if (!confirm(`${on ? T('BẬT TẤT CẢ') : T('TẮT TẤT CẢ')} ${nf(n)} ${T('kênh Hỏa tốc trên Shopee ngay bây giờ?')}${V.cfg.auto ? '\n' + T('Tự động theo khung giờ sẽ giữ nguyên trạng thái này tới mốc giờ kế tiếp.') : ''}`)) return;
      ['#exMaster', '#exAllOn', '#exAllOff'].forEach((q) => { const b = $(q); if (b) b.disabled = true; });
      toast(T('Đang cập nhật Shopee…'));
      const r = await post('/api/express/all', { enabled: on }); if (r.error) { toast('⚠️ ' + r.error); return load(); }
      toast(`${on ? '⚡ ' + T('Đã BẬT') : '⏸ ' + T('Đã TẮT')} ${nf(r.changed)} ${T('kênh')}${r.failed ? ` · ⚠️ ${nf(r.failed)} ${T('kênh lỗi')}` : ''}${r.skipped ? ` · ${nf(r.skipped)} ${T('kênh Shopee không cho bật')}` : ''}`); load();
    };
    { const m = $('#exMaster'); if (m) m.onclick = () => master(!m.classList.contains('on')); }
    { const a = $('#exAllOn'), b = $('#exAllOff'); if (a) a.onclick = () => master(true); if (b) b.onclick = () => master(false); }
    $('#exAuto').onclick = async () => {
      const on = !V.cfg.auto;
      if (on && !SL.length) return toast('⚠️ ' + T('Thêm ít nhất 1 khung giờ trước'));
      if (on && !Object.values(SEL).some((a) => a.length)) return toast('⚠️ ' + T('Tick ít nhất 1 kênh "chạy theo khung giờ"'));
      if (on && !confirm(T('Bật tự động? Từ giờ app sẽ tự BẬT / TẮT các kênh đã chọn trên Shopee theo khung giờ.') + (dirty ? '\n' + T('Khung giờ / kênh đang sửa sẽ được lưu luôn.') : ''))) return;
      const r = await post('/api/express/cfg', { auto: on, ...(dirty || on ? { slots: SL, sel: SEL } : {}) }); if (r.error) return toast('⚠️ ' + r.error);
      toast(on ? '⚡ ' + T('Đã bật tự động theo khung giờ') : T('Đã tắt tự động')); setTimeout(() => load(), on ? 2500 : 0);
    };
    el.querySelectorAll('[data-tg]').forEach((b) => { b.onclick = async () => {
      const shop = b.dataset.shop, id = +b.dataset.tg; const sh = V.shops.find((x) => x.id === shop); const c = sh.channels.find((x) => x.id === id); const on = !c.enabled;
      if (!confirm(`${on ? T('BẬT') : T('TẮT')} ${T('kênh')} "${c.name}" ${T('trên Shopee ngay bây giờ?')}${V.cfg.auto && (SEL[shop] || []).includes(id) ? '\n' + T('Tự động sẽ giữ nguyên trạng thái này tới mốc giờ kế tiếp.') : ''}`)) return;
      b.disabled = true; const r = await post('/api/express/toggle', { shop, id, enabled: on }); if (r.error) { toast('⚠️ ' + r.error); b.disabled = false; return; }
      toast(`${on ? '⚡ ' + T('Đã BẬT') : '⏸ ' + T('Đã TẮT')} ${c.name}`); load();
    }; });
    el.querySelectorAll('.ex-sel').forEach((x) => { x.onchange = () => { const s = x.dataset.shop, id = +x.dataset.id; const a = new Set(SEL[s] || []); if (x.checked) a.add(id); else a.delete(id); SEL[s] = [...a]; mark(); }; });
    $('#exSlots').onclick = (e) => {
      const row = e.target.closest('.ex-slot'); if (!row) return; const s = SL[+row.dataset.i];
      const d = e.target.closest('[data-d]'); if (d) { const n = +d.dataset.d; s.days = (s.days || []).includes(n) ? s.days.filter((x) => x !== n) : [...(s.days || []), n].sort(); mark(); return; }
      if (e.target.closest('[data-del]')) { SL.splice(+row.dataset.i, 1); mark(); }
    };
    $('#exSlots').onchange = (e) => { const row = e.target.closest('.ex-slot'); const f = e.target.dataset.f; if (!row || !f) return; SL[+row.dataset.i][f] = e.target.value; mark(); };
    $('#exAdd').onclick = () => { SL.push({ days: [1, 2, 3, 4, 5, 6], from: '08:00', to: '17:00' }); mark(); };
    el.querySelectorAll('[data-preset]').forEach((b) => { b.onclick = () => {
      const P = { office: [{ days: [1, 2, 3, 4, 5, 6], from: '08:00', to: '17:00' }], week: [{ days: [1, 2, 3, 4, 5, 6, 7], from: '08:00', to: '20:00' }], split: [{ days: [1, 2, 3, 4, 5, 6], from: '08:00', to: '11:00', note: 'ca sáng' }, { days: [1, 2, 3, 4, 5, 6], from: '13:00', to: '17:00', note: 'ca chiều' }] }[b.dataset.preset];
      if (SL.length && !confirm(T('Thay các khung giờ hiện tại bằng mẫu này?'))) return; SL = JSON.parse(JSON.stringify(P)); mark();
    }; });
    $('#exSave').onclick = async () => {
      const bad = SL.find((s) => !(s.days || []).length); if (bad) return toast('⚠️ ' + T('Mỗi khung giờ cần chọn ít nhất 1 ngày'));
      const r = await post('/api/express/cfg', { slots: SL, sel: SEL }); if (r.error) return toast('⚠️ ' + r.error);
      toast('💾 ' + T('Đã lưu khung giờ') + (V.cfg.auto ? ' · ' + T('tự động áp dụng ngay') : '')); setTimeout(() => load(), V.cfg.auto ? 2500 : 0);
    };
  }
  await load();
}
