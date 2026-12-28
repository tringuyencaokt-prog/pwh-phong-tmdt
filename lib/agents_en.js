'use strict';
const BRAND = require('../config/brand');
// Bản tiếng Anh của 7 nhân viên AI (tên, vai trò, nhiệm vụ, báo cáo chế độ demo)
const { enStr } = require('./i18n');
const usd = (n) => Math.round(n).toLocaleString('en-US') + ' ₫';
const pct = (x) => (x * 100).toFixed(1) + '%';
const chg = (a, b) => (b ? ((a - b) / b) * 100 : 0);
const arrowEn = (a, b) => { const c = chg(a, b); return `${c >= 0 ? '▲' : '▼'} ${Math.abs(c).toFixed(1)}%`; };

module.exports = {
  'tong-hop': {
    name: 'Chief Assistant', role: 'Runs the e-commerce team and reports to the shop owner every day',
    tasks: ['Every morning, summarise revenue, orders and ads for yesterday and today vs the previous period.', 'Collect alerts from the team: low stock, cheaper competitors, losing ads, payout mismatches, customers waiting.', 'Suggest the 3 most important tasks of the day for the owner.', 'Take tasks from the owner and route them to the right colleague.'],
    demo(c) {
      const k = c.homNay, p = c.cungGioHomQua;
      return [
        `**Today so far**`,
        `- Revenue: **${usd(k.revenue)}** (${arrowEn(k.revenue, p.revenue)} vs same hour yesterday) · ${k.orders} orders · AOV ${usd(k.aov)}`,
        `- Cancelled: ${k.cancelled} orders (${usd(k.cancelRevenue)}) · Ad spend: ${usd(k.ads)}`,
        `- Yesterday (full day): ${usd(c.homQua.revenue)} · ${c.homQua.orders} orders`,
        c.top[0] ? `- Best seller: ${enStr(c.top[0].name)} (${usd(c.top[0].revenue)})` : '',
        ``, `**Alerts from the team**`,
        c.hangSapHet.length ? `- 🐹 Warehouse: ${c.hangSapHet.length} SKUs running low, most urgent **${c.hangSapHet[0].sku}** ~${c.hangSapHet[0].daysCover} days left` : '- 🐹 Warehouse: stock is fine',
        c.giaCaoHonDoiThu.length ? `- 🦉 Market: ${c.giaCaoHonDoiThu.length} SKUs priced >3% above competitors, e.g. ${c.giaCaoHonDoiThu[0].sku} is ${pct(c.giaCaoHonDoiThu[0].gap)} higher` : '- 🦉 Market: prices are competitive',
        c.quangCaoRoasThap.length ? `- 🦜 Ads: ${c.quangCaoRoasThap.length} campaigns with ROAS < 5, review "${enStr(c.quangCaoRoasThap[0].name)}" (${c.quangCaoRoasThap[0].shopName})` : '- 🦜 Ads: all campaigns on target',
        `- 🐰 Accounting: ${usd(c.doiSoat.reduce((a, x) => a + x.chuaVe, 0))} still to be paid out, ${c.doiSoat.reduce((a, x) => a + x.lech, 0)} orders with payout mismatch`,
        `- 🐶 Customer care: ${c.cskh.unreplied != null ? `${c.cskh.unreplied} unanswered chats, ` : ''}${c.cskh.badReviews} unhandled 1–2⭐ reviews (avg ${(c.cskh.avgStars || 0).toFixed(2)}⭐)`,
        ``, `**Top 3 priorities today**`,
        `1. Restock the SKUs that are running low before they sell out.`,
        `2. Review prices/vouchers on SKUs priced above competitors.`,
        `3. Cut budget on low-ROAS campaigns and move it to the winners.`,
      ].filter((x) => x !== '').join('\n');
    },
  },
  'admin-san': {
    name: 'Sales Admin', role: 'Order overview, packing lists, returns, promotion sign-ups',
    tasks: ['Summarise orders by status: unconfirmed, ready to ship, shipping, delivered, cancelled, returned.', 'Build the packing list by SKU for the warehouse and flag orders close to the shipping deadline.', 'Track returns: reason and status.', 'Suggest promotions to join (products + prices).'],
    demo(c) {
      const L = c.dem30Ngay;
      return [
        `**Orders in the last 30 days**`,
        `- Unconfirmed: ${L.cho_xac_nhan} · Ready to ship: **${L.cho_lay_hang}** · Shipping: ${L.dang_giao}`,
        `- Delivered: ${L.da_giao} · Cancelled: ${L.da_huy} · Returned: ${L.tra_hang}`,
        ``, `**Packing list for the warehouse** (${c.danhSachDongGoi.reduce((a, x) => a + x.qty, 0)} items)`,
        ...c.danhSachDongGoi.slice(0, 8).map((x) => `- ${x.sku} · ${enStr(x.ten)}: **${x.qty}**`),
        c.danhSachDongGoi.length > 8 ? `- … and ${c.danhSachDongGoi.length - 8} more SKUs` : '',
        ``,
        c.donSapQuaHan.length ? `⚠️ **${c.donSapQuaHan.length} orders waiting to ship for over 20 hours**, pack them now: ${c.donSapQuaHan.slice(0, 5).join(', ')}` : '✅ No orders close to the shipping deadline.',
        c.donHoanGanDay.length ? `\n**Recent returns:** ${c.donHoanGanDay.slice(0, 3).map((r) => r.id).join(', ')}, inspect the goods when they arrive.` : '',
      ].filter((x) => x !== '').join('\n');
    },
  },
  'ads': {
    name: 'Ads Optimization', role: 'Runs and optimises Shopee Ads by the hour, tracks ROAS per campaign',
    tasks: ['Track hourly ad spend and revenue for each shop.', 'Flag campaigns below target ROAS and suggest budget changes.', 'Suggest the best hours to push budget based on order times.'],
    demo(c) {
      const bad = c.chienDich.filter((x) => x.chiPhi > 0 && x.roas < x.mucTieu).sort((a, b) => a.roas - b.roas);
      const good = c.chienDich.filter((x) => x.roas >= x.mucTieu * 1.3).sort((a, b) => b.roas - a.roas);
      const best = [...c.theoGio].filter((h) => h.chiPhi > 0).sort((a, b) => b.doanhThu / b.chiPhi - a.doanhThu / a.chiPhi).slice(0, 3);
      const tot = c.theoShop.reduce((a, s) => a + s.chiPhi, 0), rev = c.theoShop.reduce((a, s) => a + s.doanhThuAds, 0);
      return [
        `**Ads today:** spent ${usd(tot)} → ad revenue ${usd(rev)} (ROAS ${(tot ? rev / tot : 0).toFixed(1)})`,
        ...c.theoShop.map((s) => `- ${s.shop}: spent ${usd(s.chiPhi)}, ROAS ${(s.chiPhi ? s.doanhThuAds / s.chiPhi : 0).toFixed(1)}`),
        ``,
        bad.length ? `**⚠️ Campaigns below target ROAS**` : '✅ All campaigns are on target.',
        ...bad.slice(0, 5).map((x) => `- ${x.shop} · ${enStr(x.ten)}: ROAS ${x.roas} / target ${x.mucTieu} → suggest **cutting budget by 20%**`),
        good.length ? `\n**Increase budget on:** ${good.slice(0, 3).map((x) => `${x.shop} · ${enStr(x.ten)} (ROAS ${x.roas})`).join('; ')}` : '',
        best.length ? `\n**Best performing hours:** ${best.map((h) => h.gio).join(', ')}` : '',
      ].filter((x) => x !== '').join('\n');
    },
  },
  'thi-truong': {
    name: 'Market Research', role: `Tracks competitor prices and promotions (${BRAND.competitors.join(', ')}) on Shopee`,
    tasks: [`Compare every ${BRAND.short} SKU price with competitors daily.`, 'Spot new competitor promotions (flash sales, buy 2 get 1, vouchers).', 'Suggest price changes or bundles that stay competitive and keep margin.'],
    demo(c) {
      const hi = c.soSanhGia.filter((x) => x.chenhLech > 3), lo = c.soSanhGia.filter((x) => x.chenhLech < -3);
      const promos = c.soSanhGia.flatMap((x) => x.doiThu.filter((d) => d.promo).map((d) => `${d.name} – ${x.sku}: ${enStr(d.promo)}`));
      return [
        `**Price check today vs ${BRAND.competitors.join(', ')}** (${c.soSanhGia.length} SKUs)`,
        `- ${BRAND.short} is >3% above the cheapest competitor on **${hi.length} SKUs**`,
        ...hi.slice(0, 5).map((x) => { const floor = Math.ceil((x.giaVon * 1.18) / 1000) * 1000; return `  • ${x.sku} ${enStr(x.ten)}: ${usd(x.giaPWH)} vs ${usd(x.reNhat)} (+${x.chenhLech}%) → suggest ${usd(Math.max(floor, x.reNhat))}${floor > x.reNhat ? ' (hits the 18% margin floor, use a bundle instead of a discount)' : ''}`; }),
        `- ${BRAND.short} is >3% cheaper on ${lo.length} SKUs (room to raise prices slightly)`,
        ``, `**Competitor promotions running** (${promos.length})`,
        ...promos.slice(0, 6).map((p) => `- ${p}`),
      ].join('\n');
    },
  },
  'kho': {
    name: 'Warehouse', role: 'Tracks stock, warns before items run out, reconciles stock with Shopee',
    tasks: ['Compute days of stock left per SKU from the last 14 days of sales.', 'Warn about SKUs with < 7 days left and suggest reorder quantities.', 'Reconcile physical stock with the stock shown on Shopee and flag mismatches.'],
    demo(c) {
      const urgent = c.tonKho.filter((x) => x.status === 'het'), soon = c.tonKho.filter((x) => x.status === 'sap_het'), diff = c.tonKho.filter((x) => x.shopeeStock !== x.stock);
      const sugg = (x) => Math.max(0, Math.ceil(x.avgDaily * 21 - (x.stock - x.pending) - x.incoming));
      return [
        `**Stock today** (${c.tonKho.length} SKUs)`,
        urgent.length ? `🔴 **Almost out (< 3 days): ${urgent.length} SKUs**` : '✅ No SKU will run out within 3 days.',
        ...urgent.map((x) => `- ${x.sku} ${enStr(x.name)}: ${x.stock} left (${x.pending} reserved for orders), selling ${x.avgDaily}/day → reorder **${sugg(x)}**`),
        soon.length ? `🟡 **Running low (3–7 days): ${soon.length} SKUs**` : '',
        ...soon.map((x) => `- ${x.sku}: ~${x.daysCover} days left → ${sugg(x) ? 'reorder ' + sugg(x) : x.incoming + ' already incoming, enough stock'}`),
        ``,
        diff.length ? `⚠️ **Shopee vs warehouse stock mismatch: ${diff.length} SKUs**: ${diff.map((x) => `${x.sku} (Shopee ${x.shopeeStock} / warehouse ${x.stock})`).join('; ')}. Update Shopee stock to avoid overselling.` : '✅ Shopee stock matches the warehouse.',
      ].filter((x) => x !== '').join('\n');
    },
  },
  'ke-toan': {
    name: 'Accounting', role: 'Reconciles Shopee payouts, platform fees and profit',
    tasks: ['Match delivered orders against the money Shopee pays out.', 'Flag orders with unusual deductions (return fees, vouchers, fixed fees).', 'Monthly profit report: revenue, cost of goods, platform fees, ads.'],
    demo(c) {
      const f = c.doiSoat30Ngay, p = c.loiNhuanThangNay.total;
      const mm = f.flatMap((s) => s.mismatches.map((m) => ({ ...m, shop: s.name })));
      return [
        `**Payout reconciliation (30 days)**`,
        ...f.map((s) => `- ${s.name}: expected ${usd(s.expected)}, received ${usd(s.received)}, still pending **${usd(s.pending)}**`),
        mm.length ? `\n⚠️ **${mm.length} orders paid short:**` : '\n✅ No payout mismatches.',
        ...mm.map((m) => `- ${m.shop} · ${m.id}: short ${usd(m.expected - m.received)} (${enStr(m.reason)})`),
        ``, `**Profit this month (estimate)**`,
        `- Revenue ${usd(p.revenue)} − COGS ${usd(p.cogs)} − platform fees ${usd(p.fees)} − ads ${usd(p.ads)} − packaging ${usd(p.packaging)}`,
        `- **Profit: ${usd(p.profit)}** (margin ${pct(p.margin)})`,
      ].join('\n');
    },
  },
  'cskh': {
    name: 'Customer Care', role: 'Answers Shopee chat, watches bad reviews, handles exchange requests',
    tasks: ['Draft replies to unanswered chats, longest-waiting customers first.', 'Check stock and order status so answers are accurate.', 'Flag 1–2 star reviews and draft an apology and a fix.', 'Pass exchange requests to Sales Admin and report the day to the Chief Assistant.'],
    demo(c) {
      const s = c.chiSo;
      const reply = (m) => {
        switch (m.type) {
          case 'ton_kho': return m.tonKho > 0 ? `Hi! ${enStr(m.sanPham)} is in stock, order now and we ship today 🐾` : 'This item is temporarily out of stock, we will message you as soon as it is back 🙏';
          case 'giao_hang':
            if (m.trangThaiDon === 'Đã giao') return `Order ${m.orderId} has been delivered. Please check with family or building security; if you still can't find it we'll file a claim with the courier right away 🙏`;
            return m.trangThaiDon ? `Order ${m.orderId} is "${enStr(m.trangThaiDon)}", expected to arrive in 1–3 days 🚚` : 'Please send us your order number and we will check right away 🚚';
          case 'hoa_toc': return 'Yes! We deliver within 2 hours in HCMC, just pick "Instant" at checkout 🚀';
          case 'tu_van': return 'For pets under 4 months, choose a Kitten/Puppy formula with small kibble. Tell us the breed and weight and we will suggest the best match 🐶🐱';
          case 'freeship': return 'Orders from 199k can use Shopee’s Free Shipping Xtra voucher, just save it in the Voucher section 💜';
          case 'doi_tra': return `We're so sorry 🙏 Please send a photo/video of the unboxing and we'll replace order ${m.orderId} free of charge.`;
          case 'si': return 'For 20+ units we have wholesale pricing, leave your phone/Zalo and our wholesale team will quote within 30 minutes 📞';
          default: return 'Thanks for your message, we will reply right away 🐾';
        }
      };
      return [
        s.total != null ? `**Shopee chat inbox (2 days)**: ${s.total} chats · ${pct(s.replyRate)} answered · avg response **${s.avgReplyMin} min**` : '**Shopee chats**: read and reply directly on the 💬 Customer Care → Chats page.',
        s.total == null ? '' : s.unreplied ? `⚠️ **${s.unreplied} unanswered chats**, longest wait ${c.tinChuaTraLoi[0]?.waitMin || 0} min` : '✅ All chats answered.',
        '',
        c.tinChuaTraLoi.length ? '**Drafted replies (longest wait first):**' : '',
        ...c.tinChuaTraLoi.slice(0, 4).map((m) => `- **${m.shopName} · ${m.buyer}** (${m.waitMin} min): "${enStr(m.text)}"\n  • ↳ ${reply(m)}`),
        '',
        `**Reviews, last 7 days:** avg **${(s.avgStars || 0).toFixed(2)}⭐** · ${c.danhGiaChuaPhanHoi} reviews without a reply`,
        ...c.danhGiaXau.slice(0, 3).map((r) => `- ${'⭐'.repeat(r.stars)} ${r.shopName} · ${r.sku}: "${enStr(r.text)}" → apologise + offer an exchange, ask Sales Admin to check packing`),
        s.returnRequests ? `\n📦 ${s.returnRequests} exchange requests passed to Sales Admin.` : '',
      ].filter((x) => x !== '').join('\n');
    },
  },
};
