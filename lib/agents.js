'use strict';
const BRAND = require('../config/brand');
// ============================================================
//  6 NHÂN VIÊN AI của Phòng TMĐT – Pet's Warehouse
//  - Có ANTHROPIC_API_KEY  -> gọi Claude thật (model ANTHROPIC_MODEL)
//  - Chưa có key           -> chạy CHẾ ĐỘ DEMO: trả lời bằng quy tắc
//    tính sẵn từ dữ liệu, để giao diện vẫn dùng được.
// ============================================================
const D = require('./data');

const money = (n) => Math.round(n).toLocaleString('vi-VN') + 'đ';
const pct = (x) => (x * 100).toFixed(1) + '%';
const chg = (a, b) => (b ? ((a - b) / b) * 100 : 0);
const arrow = (a, b) => { const c = chg(a, b); return `${c >= 0 ? '▲' : '▼'} ${Math.abs(c).toFixed(1)}%`; };

const AGENTS = [
  {
    id: 'tong-hop', name: 'Trợ lý Tổng hợp', avatar: '🐕', lead: true, color: '#F5B82E',
    role: 'Quản lý Phòng TMĐT, tổng hợp báo cáo cho chủ shop mỗi ngày',
    tasks: [
      'Mỗi sáng tổng hợp doanh số, đơn, quảng cáo của hôm qua và hôm nay so với kỳ trước.',
      'Gom cảnh báo từ các nhân viên khác: hàng sắp hết, giá đối thủ rẻ hơn, quảng cáo lỗ, tiền về bị lệch, khách chờ trả lời.',
      'Đề xuất 3 việc ưu tiên nhất cho chủ shop trong ngày.',
      'Nhận việc chủ shop giao và chuyển cho đúng nhân viên.',
    ],
    context() {
      const t = D.perf({ range: 'today' });
      const y = D.perf({ range: 'yesterday' });
      const inv = D.inventory().filter((x) => x.status !== 'ok').slice(0, 5);
      const mk = D.market().filter((x) => x.gap > 0.03).slice(0, 5);
      const ads = D.adsView({});
      const loss = ads.campaigns.filter((c) => c.spend > 0 && c.roas < 5).slice(0, 4);
      const fin = D.finance({ range: '30d' });
      const cs = D.customerCare().stats;
      return { cskh: cs, homNay: t.kpi, cungGioHomQua: t.prevKpi, homQua: y.kpi, top: D.topProducts({ range: 'today', limit: 5 }).rows, hangSapHet: inv, giaCaoHonDoiThu: mk, quangCaoRoasThap: loss, doiSoat: fin.map((f) => ({ shop: f.name, chuaVe: f.pending, lech: f.mismatches.length })) };
    },
    demo(c) {
      const k = c.homNay, p = c.cungGioHomQua;
      return [
        `**Báo cáo nhanh hôm nay** (tới giờ hiện tại)`,
        `- Doanh số: **${money(k.revenue)}** (${arrow(k.revenue, p.revenue)} so với cùng giờ hôm qua) · ${k.orders} đơn · AOV ${money(k.aov)}`,
        `- Đơn hủy: ${k.cancelled} đơn (${money(k.cancelRevenue)}) · Chi phí quảng cáo: ${money(k.ads)}`,
        `- Hôm qua cả ngày: ${money(c.homQua.revenue)} · ${c.homQua.orders} đơn`,
        c.top[0] ? `- Bán chạy nhất: ${c.top[0].name} (${money(c.top[0].revenue)})` : '',
        ``,
        `**Cảnh báo từ các phòng**`,
        c.hangSapHet.length ? `- 🐹 Kho: ${c.hangSapHet.length} mã sắp hết, gấp nhất **${c.hangSapHet[0].sku}** còn ~${c.hangSapHet[0].daysCover} ngày bán` : '- 🐹 Kho: tồn ổn',
        c.giaCaoHonDoiThu.length ? `- 🦉 Thị trường: ${c.giaCaoHonDoiThu.length} mã đang đắt hơn đối thủ >3%, ví dụ ${c.giaCaoHonDoiThu[0].sku} đắt hơn ${pct(c.giaCaoHonDoiThu[0].gap)}` : '- 🦉 Thị trường: giá đang cạnh tranh',
        c.quangCaoRoasThap.length ? `- 🦜 Ads: ${c.quangCaoRoasThap.length} chiến dịch ROAS < 5, xem lại "${c.quangCaoRoasThap[0].name}" (${c.quangCaoRoasThap[0].shopName})` : '- 🦜 Ads: các chiến dịch đều đạt ROAS',
        `- 🐰 Kế toán: còn ${money(c.doiSoat.reduce((a, x) => a + x.chuaVe, 0))} chưa về, ${c.doiSoat.reduce((a, x) => a + x.lech, 0)} đơn lệch tiền`,
        `- 🐶 CSKH: ${c.cskh.unreplied != null ? `${c.cskh.unreplied} tin chưa trả lời, ` : ''}${c.cskh.badReviews} đánh giá 1–2⭐ chưa xử lý (TB ${(c.cskh.avgStars || 0).toFixed(2)}⭐)`,
        ``,
        `**3 việc ưu tiên hôm nay**`,
        `1. Nhập thêm hàng cho các mã sắp hết trước khi hết tồn.`,
        `2. Xem lại giá/voucher các mã đắt hơn đối thủ.`,
        `3. Tạm giảm ngân sách chiến dịch ROAS thấp, dồn sang chiến dịch tốt.`,
      ].filter((x) => x !== '').join('\n');
    },
  },
  {
    id: 'admin-san', name: 'Sales Admin', avatar: '🐈', color: '#6E61EF',
    role: 'Tổng hợp đơn sàn, lập danh sách đóng gói, xử lý đơn hoàn, đề xuất đăng ký khuyến mãi',
    tasks: [
      'Tổng hợp đơn theo trạng thái: chờ xác nhận, chờ lấy hàng, đang giao, đã giao, hủy, hoàn.',
      'Lập danh sách đóng gói (chờ lấy hàng) theo SKU gửi Kho, chỉ ra đơn sắp quá hạn giao.',
      'Theo dõi đơn hoàn/trả hàng: lý do, trạng thái.',
      'Đề xuất đăng ký chương trình khuyến mãi (kèm sản phẩm + giá).',
    ],
    context() {
      const o = D.ordersList({ size: 400 });
      const pick = D.ordersList({ status: 'moi|dong_goi|cho_lay_hang', size: 500 }).rows;
      const bySku = {};
      pick.forEach((r) => r.items.forEach((i) => { bySku[i.sku] = (bySku[i.sku] || 0) + i.qty; }));
      const late = pick.filter((r) => Date.now() + 7 * 3600e3 - r.ts > 20 * 3600e3).map((r) => r.id);
      const returns = D.ordersList({ status: 'tra_hang', size: 10 }).rows.map((r) => ({ id: r.id, shop: r.shopName, sp: r.itemsText, tien: r.revenue }));
      return { dem30Ngay: o.counts, danhSachDongGoi: Object.entries(bySku).sort((a, b) => b[1] - a[1]).map(([sku, qty]) => ({ sku, ten: D.PRODUCTS.find((p) => p.sku === sku).name, qty })), donSapQuaHan: late.slice(0, 15), donHoanGanDay: returns };
    },
    demo(c) {
      const L = c.dem30Ngay;
      return [
        `**Tình hình đơn 30 ngày gần nhất**`,
        `- Chờ xác nhận: ${L.cho_xac_nhan} · Chờ lấy hàng: **${L.cho_lay_hang}** · Đang giao: ${L.dang_giao}`,
        `- Đã giao: ${L.da_giao} · Hủy: ${L.da_huy} · Hoàn: ${L.tra_hang}`,
        ``,
        `**Danh sách đóng gói gửi Kho** (${c.danhSachDongGoi.reduce((a, x) => a + x.qty, 0)} sản phẩm)`,
        ...c.danhSachDongGoi.slice(0, 8).map((x) => `- ${x.sku} · ${x.ten}: **${x.qty}**`),
        c.danhSachDongGoi.length > 8 ? `- … và ${c.danhSachDongGoi.length - 8} mã khác` : '',
        ``,
        c.donSapQuaHan.length ? `⚠️ **${c.donSapQuaHan.length} đơn chờ lấy hàng quá 20 tiếng**, cần đóng gấp: ${c.donSapQuaHan.slice(0, 5).join(', ')}` : '✅ Không có đơn sắp quá hạn giao.',
        c.donHoanGanDay.length ? `\n**Đơn hoàn gần đây:** ${c.donHoanGanDay.slice(0, 3).map((r) => r.id).join(', ')}, cần kiểm hàng hoàn về kho.` : '',
      ].filter((x) => x !== '').join('\n');
    },
  },
  {
    id: 'ads', name: 'Tối ưu quảng cáo', avatar: '🦜', color: '#E85E9C',
    role: 'Chạy và tối ưu Shopee Ads theo giờ, theo dõi ROAS từng chiến dịch',
    tasks: [
      'Theo dõi chi phí và doanh thu quảng cáo theo giờ của từng shop.',
      'Cảnh báo chiến dịch có ROAS dưới mục tiêu, đề xuất giảm/tăng ngân sách.',
      'Gợi ý khung giờ nên đẩy ngân sách dựa trên giờ ra đơn.',
    ],
    context() {
      const a = D.adsView({});
      const spend = a.shops.map((s) => ({ shop: s.name, chiPhi: s.spend.reduce((x, y) => x + y, 0), doanhThuAds: s.revenue.reduce((x, y) => x + y, 0) }));
      const hourTot = a.hours.map((h, i) => ({ gio: h, chiPhi: a.shops.reduce((x, s) => x + s.spend[i], 0), doanhThu: a.shops.reduce((x, s) => x + s.revenue[i], 0) }));
      const h = D.adsHourly({ days: 14 });
      const cps14 = { tu: h.from, den: h.to, tong: h.summary, cpsTrungBinh: h.avgCpsEx, ngayDotBien: h.spikes, theoGio: h.hours.map((r) => ({ gio: r.hour, don: r.orders, chiPhi: r.spend, cps: r.cps, danhGia: r.rating, itDon: r.few })) };
      return { ngay: a.date, theoShop: spend, theoGio: hourTot, cps14Ngay: cps14, chienDich: a.campaigns.map((c) => ({ shop: c.shopName, ten: c.name, chiPhi: c.spend, doanhThu: c.revenue, roas: +c.roas.toFixed(2), mucTieu: c.roasTarget, cpc: c.cpc })) };
    },
    demo(c) {
      const bad = c.chienDich.filter((x) => x.chiPhi > 0 && x.roas < x.mucTieu).sort((a, b) => a.roas - b.roas);
      const good = c.chienDich.filter((x) => x.roas >= x.mucTieu * 1.3).sort((a, b) => b.roas - a.roas);
      const best = [...c.theoGio].filter((h) => h.chiPhi > 0).sort((a, b) => b.doanhThu / b.chiPhi - a.doanhThu / a.chiPhi).slice(0, 3);
      const tot = c.theoShop.reduce((a, s) => a + s.chiPhi, 0), rev = c.theoShop.reduce((a, s) => a + s.doanhThuAds, 0);
      return [
        `**Quảng cáo hôm nay:** chi ${money(tot)} → doanh thu ads ${money(rev)} (ROAS ${(tot ? rev / tot : 0).toFixed(1)})`,
        ...c.theoShop.map((s) => `- ${s.shop}: chi ${money(s.chiPhi)}, ROAS ${(s.chiPhi ? s.doanhThuAds / s.chiPhi : 0).toFixed(1)}`),
        ``,
        bad.length ? `**⚠️ Chiến dịch dưới mục tiêu ROAS**` : '✅ Tất cả chiến dịch đạt mục tiêu ROAS.',
        ...bad.slice(0, 5).map((x) => `- ${x.shop} · ${x.ten}: ROAS ${x.roas} / mục tiêu ${x.mucTieu} → đề xuất **giảm 20% ngân sách**`),
        good.length ? `\n**Nên tăng ngân sách:** ${good.slice(0, 3).map((x) => `${x.shop} · ${x.ten} (ROAS ${x.roas})`).join('; ')}` : '',
        best.length ? `\n**Khung giờ hiệu quả nhất:** ${best.map((h) => h.gio).join(', ')}` : '',
      ].filter((x) => x !== '').join('\n');
    },
  },
  {
    id: 'thi-truong', name: 'Nghiên cứu thị trường', avatar: '🦉', color: '#3BB273',
    role: `Theo dõi giá, khuyến mãi của đối thủ (${BRAND.competitors.join(', ')}) trên Shopee`,
    tasks: [
      `So giá từng mã của ${BRAND.short} với đối thủ mỗi ngày.`,
      'Phát hiện đối thủ chạy khuyến mãi mới (flash sale, mua 2 tặng 1, voucher).',
      'Đề xuất điều chỉnh giá hoặc combo để cạnh tranh nhưng vẫn giữ lãi.',
    ],
    context() {
      const inv = Object.fromEntries(D.inventory().map((x) => [x.sku, x.cost]));
      return { soSanhGia: D.market().map((m) => ({ sku: m.sku, ten: m.name, giaPWH: m.our, giaVon: inv[m.sku], doiThu: m.competitors, reNhat: m.cheapest, chenhLech: +(m.gap * 100).toFixed(1) })) };
    },
    demo(c) {
      const hi = c.soSanhGia.filter((x) => x.chenhLech > 3);
      const lo = c.soSanhGia.filter((x) => x.chenhLech < -3);
      const promos = c.soSanhGia.flatMap((x) => x.doiThu.filter((d) => d.promo).map((d) => `${d.name} – ${x.sku}: ${d.promo}`));
      return [
        `**So giá hôm nay với ${BRAND.competitors.join(', ')}** (${c.soSanhGia.length} mã)`,
        `- ${BRAND.short} đắt hơn đối thủ rẻ nhất >3%: **${hi.length} mã**`,
        ...hi.slice(0, 5).map((x) => { const floor = Math.ceil((x.giaVon * 1.18) / 1000) * 1000; return `  • ${x.sku} ${x.ten}: ${money(x.giaPWH)} vs ${money(x.reNhat)} (+${x.chenhLech}%) → gợi ý ${money(Math.max(floor, x.reNhat))}${floor > x.reNhat ? ' (chạm sàn lãi 18%, nên làm combo thay vì giảm giá)' : ''}`; }),
        `- ${BRAND.short} đang rẻ hơn >3%: ${lo.length} mã (có thể tăng nhẹ giá để tăng lãi)`,
        ``,
        `**Khuyến mãi đối thủ đang chạy** (${promos.length})`,
        ...promos.slice(0, 6).map((p) => `- ${p}`),
      ].join('\n');
    },
  },
  {
    id: 'kho', name: 'Kho', avatar: '🐹', color: '#FF8A3D',
    role: 'Theo dõi tồn kho, cảnh báo sắp hết, đối soát tồn kho với tồn trên Shopee',
    tasks: [
      'Tính số ngày bán còn lại của từng mã dựa trên tốc độ bán 14 ngày.',
      'Cảnh báo mã sắp hết (< 7 ngày) và đề xuất số lượng nhập.',
      'Đối soát tồn kho thực tế với tồn đang hiển thị trên Shopee, chỉ ra mã lệch.',
    ],
    context() { return { tonKho: D.inventory() }; },
    demo(c) {
      const urgent = c.tonKho.filter((x) => x.status === 'het');
      const soon = c.tonKho.filter((x) => x.status === 'sap_het');
      const diff = c.tonKho.filter((x) => x.shopeeStock !== x.stock);
      const sugg = (x) => Math.max(0, Math.ceil(x.avgDaily * 21 - (x.stock - x.pending) - x.incoming));
      return [
        `**Tồn kho hôm nay** (${c.tonKho.length} mã)`,
        urgent.length ? `🔴 **Gần hết (< 3 ngày): ${urgent.length} mã**` : '✅ Không có mã nào sắp cạn trong 3 ngày.',
        ...urgent.map((x) => `- ${x.sku} ${x.name}: còn ${x.stock} (giữ cho đơn ${x.pending}), bán ${x.avgDaily}/ngày → nhập **${sugg(x)}**`),
        soon.length ? `🟡 **Sắp hết (3–7 ngày): ${soon.length} mã**` : '',
        ...soon.map((x) => `- ${x.sku}: còn ~${x.daysCover} ngày → ${sugg(x) ? 'nhập ' + sugg(x) : 'đã có ' + x.incoming + ' đang về, đủ hàng'}`),
        ``,
        diff.length ? `⚠️ **Lệch tồn Shopee và kho: ${diff.length} mã**: ${diff.map((x) => `${x.sku} (Shopee ${x.shopeeStock} / kho ${x.stock})`).join('; ')}. Cần cập nhật tồn trên sàn để tránh bán âm.` : '✅ Tồn trên Shopee khớp với kho.',
      ].filter((x) => x !== '').join('\n');
    },
  },
  {
    id: 'ke-toan', name: 'Kế toán', avatar: '🐰', color: '#2FA4E7',
    role: 'Đối soát tiền về từ Shopee, tính phí sàn và lợi nhuận',
    tasks: [
      'Đối soát đơn đã giao thành công với số tiền Shopee chuyển về.',
      'Chỉ ra đơn bị trừ tiền bất thường (phí trả hàng, voucher, phí cố định).',
      'Báo cáo lợi nhuận tháng: doanh thu, giá vốn, phí sàn, quảng cáo.',
    ],
    context() { return { doiSoat30Ngay: D.finance({ range: '30d' }), loiNhuanThangNay: D.profit({ range: 'thisMonth' }) }; },
    demo(c) {
      const f = c.doiSoat30Ngay, p = c.loiNhuanThangNay.total;
      const mm = f.flatMap((s) => s.mismatches.map((m) => ({ ...m, shop: s.name })));
      return [
        `**Đối soát 30 ngày**`,
        ...f.map((s) => `- ${s.name}: dự kiến về ${money(s.expected)}, đã về ${money(s.received)}, còn chờ **${money(s.pending)}**`),
        mm.length ? `\n⚠️ **${mm.length} đơn về thiếu tiền:**` : '\n✅ Không có đơn lệch tiền.',
        ...mm.map((m) => `- ${m.shop} · ${m.id}: thiếu ${money(m.expected - m.received)} (${m.reason})`),
        ``,
        `**Lợi nhuận tháng này (ước tính)**`,
        `- Doanh thu ${money(p.revenue)} − giá vốn ${money(p.cogs)} − phí sàn ${money(p.fees)} − quảng cáo ${money(p.ads)} − đóng gói ${money(p.packaging)}`,
        `- **Lợi nhuận: ${money(p.profit)}** (biên ${pct(p.margin)})`,
      ].join('\n');
    },
  },
  {
    id: 'cskh', name: 'CSKH', avatar: '🐶', color: '#14B8A6',
    role: 'Trả lời tin nhắn khách trên Shopee chat, theo dõi đánh giá xấu, xử lý yêu cầu đổi trả',
    tasks: [
      'Soạn câu trả lời cho tin nhắn chưa trả lời, ưu tiên khách chờ lâu nhất.',
      'Tra tồn kho và trạng thái đơn để trả lời đúng (còn hàng, bao giờ giao).',
      'Gắn cờ đánh giá 1–2 sao, soạn lời xin lỗi và hướng xử lý.',
      'Chuyển yêu cầu đổi trả cho Sales Admin, báo Trợ lý Tổng hợp tình hình trong ngày.',
    ],
    context() {
      const c = D.customerCare();
      const inv = Object.fromEntries(D.inventory().map((x) => [x.sku, x]));
      const orders = Object.fromEntries(D.ordersList({ size: 5000 }).rows.map((o) => [o.id, o]));
      const pending = c.chats.filter((x) => !x.replied).sort((a, b) => b.waitMin - a.waitMin).slice(0, 12).map((x) => ({ ...x, tonKho: inv[x.sku]?.stock, sanPham: D.PRODUCTS.find((p) => p.sku === x.sku)?.name, trangThaiDon: orders[x.orderId]?.statusLabel }));
      return { chiSo: c.stats, tinChuaTraLoi: pending, danhGiaXau: c.reviews.filter((r) => r.stars <= 2), danhGiaChuaPhanHoi: c.reviews.filter((r) => !r.answered).length };
    },
    demo(c) {
      const s = c.chiSo;
      const reply = (m) => {
        switch (m.type) {
          case 'ton_kho': return m.tonKho > 0 ? `Dạ ${m.sanPham} bên em còn hàng ạ, Sen đặt là shop gửi đi ngay trong ngày nha 🐾` : `Dạ mã này đang tạm hết, shop báo Sen ngay khi về hàng nhé 🙏`;
          case 'giao_hang':
            if (m.trangThaiDon === 'Đã giao') return `Dạ đơn ${m.orderId} đã giao thành công rồi ạ, Sen kiểm tra giúp shop với người nhà/bảo vệ nha. Nếu chưa nhận được, shop khiếu nại vận chuyển ngay cho Sen 🙏`;
            return m.trangThaiDon ? `Dạ đơn ${m.orderId} đang "${m.trangThaiDon}", dự kiến 1–3 ngày tới tay Sen ạ 🚚` : 'Dạ Sen gửi giúp shop mã đơn, shop kiểm tra ngay ạ 🚚';
          case 'hoa_toc': return 'Dạ shop có giao hỏa tốc nội thành HCM trong 2 giờ, Sen chọn "Hỏa tốc" lúc thanh toán giúp shop nha 🚀';
          case 'tu_van': return 'Dạ với bé dưới 4 tháng, Sen nên chọn dòng dành cho bé con (Kitten/Puppy), hạt nhỏ dễ nhai. Shop gợi ý thêm mã phù hợp nếu Sen cho shop biết giống và cân nặng bé nha 🐶🐱';
          case 'freeship': return 'Dạ đơn từ 199k được dùng mã Freeship Xtra của Shopee, Sen lưu mã ở mục Voucher giúp shop nha 💜';
          case 'doi_tra': return `Dạ shop xin lỗi Sen vì sự bất tiện 🙏 Sen gửi giúp shop ảnh/video lúc mở hộp, shop đổi mới miễn phí cho đơn ${m.orderId} ngay ạ.`;
          case 'si': return 'Dạ đơn sỉ từ 20 sản phẩm shop có giá riêng, Sen để lại SĐT/Zalo để bộ phận sỉ báo giá trong 30 phút nha 📞';
          default: return 'Dạ shop đã nhận tin, trả lời Sen ngay ạ 🐾';
        }
      };
      return [
        s.total != null ? `**Hộp thư Shopee chat (2 ngày)**: ${s.total} tin · đã trả lời ${pct(s.replyRate)} · thời gian phản hồi TB **${s.avgReplyMin} phút**` : '**Tin nhắn Shopee**: xem và trả lời trực tiếp ở trang 💬 CSKH → Tin nhắn.',
        s.total == null ? '' : s.unreplied ? `⚠️ **${s.unreplied} tin chưa trả lời**, lâu nhất chờ ${c.tinChuaTraLoi[0]?.waitMin || 0} phút` : '✅ Đã trả lời hết tin nhắn.',
        '',
        c.tinChuaTraLoi.length ? '**Câu trả lời soạn sẵn (ưu tiên khách chờ lâu):**' : '',
        ...c.tinChuaTraLoi.slice(0, 4).map((m) => `- **${m.shopName} · ${m.buyer}** (${m.waitMin} phút): "${m.text}"\n  • ↳ ${reply(m)}`),
        '',
        `**Đánh giá 7 ngày:** TB **${(s.avgStars || 0).toFixed(2)}⭐** · ${c.danhGiaChuaPhanHoi} đánh giá chưa phản hồi`,
        ...c.danhGiaXau.slice(0, 3).map((r) => `- ${'⭐'.repeat(r.stars)} ${r.shopName} · ${r.sku}: "${r.text}" → xin lỗi + đề nghị đổi hàng, báo Sales Admin kiểm tra đóng gói`),
        s.returnRequests ? `\n📦 ${s.returnRequests} yêu cầu đổi trả đã chuyển Sales Admin.` : '',
      ].filter((x) => x !== '').join('\n');
    },
  },
];

const EN = require('./agents_en');

const STATE = Object.fromEntries(AGENTS.map((a) => [a.id, { status: 'idle', lastRun: null, lastError: null, history: [] }]));

const aiMode = () => (process.env.ANTHROPIC_API_KEY ? 'claude' : 'demo');
const AI_HEALTH = { ok: true, kind: null, at: null, message: null }; // lần gọi Claude gần nhất
const model = () => process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5';

async function callClaude(agent, ctx, history, message, lang = 'vi') {
  const en = lang === 'en' ? EN[agent.id] : null;
  const system = [
    `Bạn là "${agent.name}" trong Phòng Thương mại điện tử của ${BRAND.name} (${BRAND.website}) – ${BRAND.industry}, bán trên Shopee.`,
    `Vai trò: ${agent.role}.`,
    `Nhiệm vụ hằng ngày:\n- ${agent.tasks.join('\n- ')}`,
    en ? `Your English job title is "${en.name}". ALWAYS answer in English (translate Vietnamese product names). Be concise, use bullet points and **bold** key numbers, and end with concrete next actions.` : `Trả lời bằng tiếng Việt, ngắn gọn, rõ số liệu, dùng gạch đầu dòng và **in đậm** cho con số quan trọng. Kết thúc bằng đề xuất hành động cụ thể.`,
    `Chỉ dùng số liệu trong dữ liệu dưới đây, không bịa thêm. Đơn vị tiền: VND.`,
    `Dữ liệu hiện tại (JSON):\n${JSON.stringify(ctx).slice(0, 60000)}`,
  ].join('\n\n');
  const messages = [...history.slice(-10).map((h) => ({ role: h.role, content: h.content })), { role: 'user', content: message }];
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: model(), max_tokens: 4096, system, messages }),
  });
  const j = await res.json();
  if (!res.ok) {
    const err = new Error(j.error?.message || `Claude API lỗi ${res.status}`);
    const msg = String(j.error?.message || '');
    err.kind = /credit balance|billing|purchase credits|plans & billing/i.test(msg) ? 'no_credit'
      : res.status === 401 || j.error?.type === 'authentication_error' ? 'bad_key'
      : res.status === 403 || j.error?.type === 'permission_error' ? 'no_permission' : 'other';
    throw err;
  }
  let text = j.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  if (j.stop_reason === 'max_tokens') text += lang === 'en' ? '\n\n_(Report trimmed because it was too long — ask a follow-up for the rest.)_' : '\n\n_(Báo cáo dài nên bị cắt bớt — nhắn tiếp để xem phần còn lại.)_';
  return text;
}

async function ask(id, message, { isRun = false, lang = 'vi' } = {}) {
  const agent = AGENTS.find((a) => a.id === id);
  if (!agent) throw new Error('Không có nhân viên này');
  const st = STATE[id];
  st.status = 'running';
  const en = lang === 'en';
  const userMsg = message || (en ? 'Run the daily tasks and report the results.' : 'Chạy nhiệm vụ hằng ngày và báo cáo kết quả.');
  try {
    const ctx = agent.context();
    let reply;
    const demoFn = en ? EN[id].demo : agent.demo;
    let fallback = null;
    if (aiMode() === 'claude') {
      try { reply = await callClaude(agent, ctx, st.history, userMsg, lang); AI_HEALTH.ok = true; AI_HEALTH.kind = null; AI_HEALTH.at = Date.now(); }
      catch (e) {
        if (!['no_credit', 'bad_key', 'no_permission'].includes(e.kind)) throw e;
        AI_HEALTH.ok = false; AI_HEALTH.kind = e.kind; AI_HEALTH.at = Date.now(); AI_HEALTH.message = e.message;
        fallback = e.kind;
      }
    }
    if (fallback) {
      const why = {
        no_credit: en ? 'the Claude API account has no credit yet. Buy credits at platform.claude.com/settings/billing and I will switch to Claude automatically' : 'tài khoản API Claude chưa có tiền. Nạp tiền tại platform.claude.com/settings/billing là mình tự chuyển sang Claude, không cần làm gì thêm',
        bad_key: en ? 'the ANTHROPIC_API_KEY on Render is invalid or was deleted. Create a new key and update it on Render' : 'API key trên Render không đúng hoặc đã bị xóa. Tạo key mới rồi dán lại vào ANTHROPIC_API_KEY trên Render',
        no_permission: en ? 'this API key does not have permission to use the model' : 'API key này chưa có quyền dùng model',
      }[fallback];
      reply = `${demoFn(ctx)}\n\n_(⚠️ ${en ? 'Running the pre-computed report because' : 'Đang dùng báo cáo tính sẵn vì'} ${why}.)_`;
    } else if (aiMode() === 'claude') { /* đã có reply từ Claude */ }
    else reply = (isRun || /báo cáo|chạy|tổng hợp|hôm nay|tình hình|report|run|summary|today/i.test(userMsg) || !message)
      ? demoFn(ctx)
      : en ? `${demoFn(ctx)}\n\n_(Demo mode: no Claude API key yet, so this is the pre-computed report. Add ANTHROPIC_API_KEY on Render and I will answer your exact question: "${userMsg.slice(0, 120)}")_`
        : `${demoFn(ctx)}\n\n_(Chế độ demo: chưa có API key Claude nên mình chỉ trả báo cáo tính sẵn. Thêm ANTHROPIC_API_KEY trên Render để mình đọc và trả lời đúng câu hỏi: "${userMsg.slice(0, 120)}")_`;
    st.history.push({ role: 'user', content: userMsg, ts: Date.now(), lang }, { role: 'assistant', content: reply, ts: Date.now(), lang });
    st.history = st.history.slice(-40);
    st.status = 'ok'; st.lastRun = Date.now(); st.lastError = null;
    return { reply, mode: aiMode() };
  } catch (e) {
    st.status = 'error'; st.lastRun = Date.now(); st.lastError = e.message;
    const em = `⚠️ ${en ? 'Error' : 'Lỗi'}: ${e.message}`;
    st.history.push({ role: 'user', content: userMsg, ts: Date.now(), lang }, { role: 'assistant', content: em, ts: Date.now(), error: true, lang });
    return { reply: em, error: true, mode: aiMode() };
  }
}

const tr = (a, lang) => (lang === 'en' && EN[a.id] ? { name: EN[a.id].name, role: EN[a.id].role, tasks: EN[a.id].tasks } : { name: a.name, role: a.role, tasks: a.tasks });
function list(lang) {
  return AGENTS.map((a) => ({ id: a.id, avatar: a.avatar, lead: !!a.lead, color: a.color, ...tr(a, lang), ...STATE[a.id], history: undefined, messages: STATE[a.id].history.length }));
}
function get(id, lang) {
  const a = AGENTS.find((x) => x.id === id);
  if (!a) return null;
  return { id: a.id, avatar: a.avatar, lead: !!a.lead, color: a.color, ...tr(a, lang), ...STATE[id] };
}
function clear(id) { if (STATE[id]) STATE[id].history = []; }

module.exports = { AGENTS, list, get, ask, clear, aiMode, model, aiHealth: () => ({ ...AI_HEALTH }) };
