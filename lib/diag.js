'use strict';
// Kiểm tra dữ liệu tiền (chỉ đọc, chỉ gom theo loại; không trả về thông tin khách)
const SP = require('./shopee');
const store = require('./store');
async function money(shopId) {
  const out = { wallet: {}, walletErr: '', returns: {}, returnsErr: '', orderStatus: {}, keys: {} };
  const now = Math.floor(Date.now() / 1000);
  try {
    for (let page = 0; page < 10; page++) {
      const r = await SP.callShop(shopId, 'GET', '/api/v2/payment/get_wallet_transaction_list', { page_no: page, page_size: 100, create_time_from: now - 14 * 86400, create_time_to: now });
      const L = r.response?.transaction_list || [];
      if (!out.keys.wallet && L[0]) out.keys.wallet = Object.keys(L[0]);
      L.forEach((t) => { const k = `${t.transaction_type || '?'}|${t.wallet_type || ''}|${t.money_flow || (Number(t.amount) < 0 ? 'OUT' : 'IN')}`; const x = out.wallet[k] || (out.wallet[k] = { n: 0, sum: 0, desc: {} }); x.n++; x.sum += Number(t.amount || 0); const d = String(t.description || t.reason || '').replace(/\d{6,}/g, '#').slice(0, 60); if (Object.keys(x.desc).length < 4) x.desc[d] = (x.desc[d] || 0) + 1; });
      if (!r.response?.more) break;
    }
  } catch (e) { out.walletErr = e.message || String(e.code); }
  try {
    const r = await SP.callShop(shopId, 'GET', '/api/v2/returns/get_return_list', { page_no: 0, page_size: 100, create_time_from: now - 14 * 86400, create_time_to: now });
    const L = r.response?.return || r.response?.return_list || [];
    if (L[0]) out.keys.returns = Object.keys(L[0]);
    L.forEach((x) => { const k = `${x.status}|${x.reason || ''}`; out.returns[k] = (out.returns[k] || 0) + 1; });
    out.returnsMore = !!r.response?.more;
  } catch (e) { out.returnsErr = e.message || String(e.code); }
  const snap = SP.snapshot ? SP.snapshot() : null;
  (snap?.orders || []).forEach((o) => { if (String(o.shop) !== String(shopId)) return; out.orderStatus[o.status] = (out.orderStatus[o.status] || 0) + 1; });
  return out;
}
module.exports = { money };
