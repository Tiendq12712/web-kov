import { html } from '../dom.js';
import { num, pct } from '../format.js';
import { analyzeZalo, hotlineStats, pickMonth, zaloMonths } from '../zalo.js';
import { chartCard, donutChart, groupedColumns } from './charts.js';

const stat = (title, value, sub, tone = '') => html`<div class="card sla-stat ${tone ? `sla-stat--${tone}` : ''}"><h3 class="card__title">${title}</h3><p class="big num">${value}</p><p class="muted">${sub}</p></div>`;
const TARGET = 0.5;   // mục tiêu % impact của khách liên hệ qua Zalo: trên 50%
const monthName = (m) => (m === 'all' ? 'Tất cả tháng' : m === 'none' ? 'Chưa ghi ngày' : `Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}`);
const tag = (ok, yesText, noText) => html`<span class="badge badge--${ok ? 'good' : 'warn'}">${ok ? yesText : noText}</span>`;

/** Các dòng của bảng "Từng retailer" (vẽ riêng để ô tìm kiếm chỉ vẽ lại thân bảng, giữ con trỏ gõ). */
const zaloRows = (shown, names) => {
  const jobName = (x) => (x.job ? (names.get(x.code) ?? /^\d+\s*-\s*([^-]+)/.exec(x.job.handler)?.[1]?.trim() ?? x.job.handler) : '—');
  return html`${shown.map((x) => html`<tr><td class="num">${x.retailer}</td><td data-sort="${x.name}">${x.name}</td><td data-sort="${x.day.replaceAll('-', '')}">${x.date || '—'}</td><td data-sort="${x.lastDay.replaceAll('-', '')}">${x.last || '—'}</td><td>${tag(x.accepted, 'Đồng ý', 'Chưa đồng ý')}</td><td>${tag(x.replied, 'Có phản hồi', 'Không phản hồi')}</td>
        <td>${jobName(x)}</td><td>${x.job ? (x.product || '—') : '—'}</td><td>${x.job ? x.source : html`<span class="muted">Không có trong data</span>`}</td><td>${x.job?.status ?? '—'}</td><td>${x.job?.contact || '—'}</td>
        <td>${x.job ? (x.job.impact ? html`<span class="badge badge--good">Có</span>` : html`<span class="badge badge--bad">Không</span>`) : '—'}</td><td>${x.note}</td></tr>`)}`;
};
export function zaloRowsView(data, { names = new Map(), filters = {}, month = '' } = {}) {
  const a = analyzeZalo(data.zalo, data.detail?.rows ?? [], { ...filters, month: pickMonth(data.zalo, month) });
  return { rows: zaloRows(a.shown, names), count: Object.values(filters).some((v) => v && v !== 'all') ? `Đang lọc: ${num(a.shown.length)} / ${num(a.total)} retailer` : `${num(a.total)} retailer` };
}

/** Tab "Zalo": tình trạng kết nối Zalo với khách và kết quả impact, đối chiếu retailer ID với data nhân sự. */
/** Thời gian đàm thoại: 1 giờ 02 phút 03 giây → "1:02:03"; dưới một giờ → "5:07". */
const dur = (s) => {
  if (s == null) return '—';
  const t = Math.round(s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`;
};
const dmyShort = (iso) => iso.split('-').reverse().slice(0, 2).join('/');

const SHOW_TOTAL = false;   // tạm ẩn Tổng cuộc gọi và Tỉ lệ kết nối (chưa thống kê được tổng cuộc gọi); đổi thành true để hiện lại

/** Báo cáo cuộc gọi hotline theo tháng đang xem; chọn "Tất cả tháng" thì biểu đồ theo ngày hiện tháng gọi mới nhất.
 *  Bảng tổng cuộc gọi của Sheet không ghi tháng nên chỉ dùng được khi data nằm trong một tháng. */
function hotlineView(hotline, picked) {
  if (!hotline?.calls.length) return '';
  const months = [...new Set(hotline.calls.map((c) => c.day.slice(0, 7)))].sort().reverse();
  if (picked !== 'all' && !months.includes(picked)) return html`<div class="toolbar"><h2 class="section-title">Cuộc gọi hotline</h2><p class="muted">${monthName(picked)}: chưa có cuộc gọi nào.</p></div>`;
  const calls = picked === 'all' ? hotline.calls : hotline.calls.filter((c) => c.day.startsWith(picked));
  const h = hotlineStats({ calls, totals: months.length === 1 ? hotline.totals : {} }), a = h.all;
  const month = picked === 'all' ? months[0] : picked;
  const [y, m] = month.split('-').map(Number);
  const days = Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => h.byDay.find((d) => d.day.startsWith(month) && Number(d.day.slice(8)) === i + 1) ?? { conn: 0, talk: 0 });
  const daily = (name, cls, values) => groupedColumns({ categories: days.map((_, i) => String(i + 1)), series: [{ name, cls, values }], ratio: false, values: true, format: (v) => String(Math.round(v)) });
  const tone = a.rate == null ? '' : a.rate >= 0.9 ? 'good' : a.rate >= 0.8 ? 'warn' : 'bad';
  const row = (label, b, strong = false) => html`<tr class="static ${strong ? 'avg-row' : ''}"><td class="sticky-col"><strong>${label}</strong></td>${SHOW_TOTAL ? html`<td class="right num">${b.total == null ? '—' : num(b.total)}</td>` : ''}<td class="right num">${num(b.conn)}</td>${SHOW_TOTAL ? html`<td class="right num">${pct(b.rate, 1)}</td>` : ''}<td class="right num">${dur(b.talk)}</td><td class="right num">${dur(b.avg)}</td></tr>`;
  return html`
    <div class="toolbar"><h2 class="section-title">Cuộc gọi hotline</h2>
      <p class="muted">Từ ${dmyShort(h.byDay[0].day)} đến ${dmyShort(h.byDay.at(-1).day)}. Kết nối thành công là các cuộc có đàm thoại. Thời gian trung bình tính trên cuộc kết nối thành công.</p></div>
    ${SHOW_TOTAL && h.inconsistent.length ? html`<p class="notice">Tổng cuộc gọi của ${h.inconsistent.join(', ')} nhỏ hơn số cuộc kết nối trong danh sách; hãy kiểm tra lại bảng tổng.</p>` : ''}
    <div class="grid grid--stats">
      ${SHOW_TOTAL ? stat('Tổng cuộc gọi', a.total == null ? '—' : num(a.total), a.total == null ? 'Chưa đủ tổng cuộc gọi của các khu vực' : h.byRegion.map((r) => `${r.region} ${num(r.total)}`).join(' · ')) : ''}
      ${stat('Kết nối thành công', num(a.conn), h.nets.map((x) => `${x.net} ${num(x.n)}`).join(' · '))}
      ${SHOW_TOTAL ? stat('Tỉ lệ kết nối', pct(a.rate, 1), a.total == null ? '—' : `${num(a.conn)} / ${num(a.total)} cuộc gọi`, tone) : ''}
      ${stat('Tổng thời gian đàm thoại', dur(a.talk), 'giờ:phút:giây')}
      ${stat('Trung bình đàm thoại', dur(a.avg), 'phút:giây mỗi cuộc kết nối')}
    </div>
    <div class="table-wrap" data-no-export><table class="connect-table">
      <thead><tr><th scope="col" class="sticky-col">Khu vực</th>${SHOW_TOTAL ? html`<th scope="col" class="right">Tổng cuộc gọi</th>` : ''}<th scope="col" class="right">Kết nối thành công</th>${SHOW_TOTAL ? html`<th scope="col" class="right">Tỉ lệ kết nối</th>` : ''}<th scope="col" class="right">Tổng đàm thoại</th><th scope="col" class="right">Trung bình</th></tr></thead>
      <tbody>${h.byRegion.map((r) => row(r.region, r))}</tbody><tfoot>${row('Tất cả', a, true)}</tfoot>
    </table></div>
    <div class="charts">
      ${chartCard('Số cuộc gọi kết nối theo ngày', daily('Cuộc kết nối', 's2', days.map((d) => d.conn)), monthName(month))}
      ${chartCard('Talktime theo ngày (phút)', daily('Phút đàm thoại', 's1', days.map((d) => d.talk / 60)), monthName(month))}
    </div>
    <details class="card"><summary><strong>Xem bảng chi tiết theo ngày</strong></summary>
    <div class="table-wrap" data-no-export><table class="connect-table">
      <thead><tr><th scope="col" class="sticky-col">Ngày</th><th scope="col" class="right">Kết nối thành công</th><th scope="col" class="right">Tổng đàm thoại</th><th scope="col" class="right">Trung bình</th></tr></thead>
      <tbody>${[...h.byDay].reverse().map((d) => html`<tr class="static"><td class="sticky-col"><strong>${dmyShort(d.day)}</strong></td><td class="right num">${num(d.conn)}</td><td class="right num">${dur(d.talk)}</td><td class="right num">${dur(d.avg)}</td></tr>`)}</tbody>
    </table></div></details>`;
}

/** Số liệu theo tháng kết bạn, và khối lượng theo ngày của một tháng (mặc định tháng mới nhất). */
function periodView(months, picked) {
  const dated = months.filter((m) => m.month !== 'none');
  if (!dated.length) return '';
  const cur = dated.find((m) => m.month === picked) ?? dated[0];
  const asc = [...dated].reverse();
  const count = (v) => String(Math.round(v));
  const peak = cur.days.reduce((a, d) => (d.n > a.n ? d : a), cur.days[0]);
  return html`
    <h3 class="section-title">Theo tháng kết bạn</h3>
    <p class="muted">Mỗi retailer tính vào tháng của cột Ngày kết bạn; đồng ý, phản hồi, impact là tình trạng hiện tại của các retailer đó.</p>
    ${chartCard('Số lượng theo tháng', groupedColumns({ categories: asc.map((m) => `${Number(m.month.slice(5))}/${m.month.slice(0, 4)}`), series: [{ name: 'Kết bạn', cls: 's1', values: asc.map((m) => m.n) }, { name: 'Đồng ý', cls: 's2', values: asc.map((m) => m.accepted) }, { name: 'Có phản hồi', cls: 's3', values: asc.map((m) => m.replied) }, { name: 'Có impact (đã làm)', cls: 's6', values: asc.map((m) => m.impactDone) }], ratio: false, values: true, format: count }))}
    <div class="table-wrap" data-no-export><table class="data-table sortable"><thead><tr><th>Tháng</th><th class="right">Kết bạn</th><th class="right">Đồng ý</th><th class="right">Có phản hồi</th><th class="right">% Phản hồi</th><th class="right">Đã làm</th><th class="right">Có impact</th><th class="right">% Impact</th><th class="right">Số ngày có kết bạn</th><th class="right">Trung bình / ngày</th></tr></thead>
      <tbody>${months.map((m) => html`<tr class="static"><td data-sort="${m.month === 'none' ? '' : m.month.replace('-', '')}"><strong>${monthName(m.month)}</strong></td><td class="right num">${num(m.n)}</td><td class="right num">${num(m.accepted)}</td><td class="right num">${num(m.replied)}</td><td class="right num">${pct(m.n ? m.replied / m.n : null)}</td><td class="right num">${num(m.done)}</td><td class="right num">${num(m.impactDone)}</td><td class="right num">${m.done ? pct(m.impactRate) : '—'}</td><td class="right num">${m.month === 'none' ? '—' : num(m.active)}</td><td class="right num">${m.perDay == null ? '—' : num(Math.round(m.perDay * 10) / 10)}</td></tr>`)}</tbody></table></div>
    ${chartCard(`Số retailer kết bạn theo ngày · ${monthName(cur.month)}`, groupedColumns({ categories: cur.days.map((d) => String(d.day)), series: [{ name: 'Kết bạn', cls: 's2', values: cur.days.map((d) => d.n) }], ratio: false, values: true, format: count }), `${num(cur.n)} retailer trong ${num(cur.active)} ngày, trung bình ${num(Math.round(cur.perDay * 10) / 10)} retailer mỗi ngày có kết bạn; cao nhất ${num(peak.n)} vào ngày ${peak.day}/${Number(cur.month.slice(5))}.`)}`;
}

/** Chênh lệch so với tháng trước: `unit` rỗng là số, 'điểm' là điểm phần trăm. */
const delta = (cur, prev, unit = '') => {
  if (cur == null || prev == null) return '';
  const d = unit ? Math.round(cur * 100) - Math.round(prev * 100) : Math.round((cur - prev) * 10) / 10;
  return html`<br><small class="trend-delta ${d > 0 ? 'is-good' : d < 0 ? 'is-bad' : ''}">${d > 0 ? '▲ +' : d < 0 ? '▼ −' : '= '}${num(Math.abs(d))}${unit ? ` ${unit}` : ''}</small>`;
};

/** Bảng theo nhân sự của tháng đang xem, kèm so sánh với tháng liền trước. */
function staffTable(a, month, nm) {
  const compare = a.people.some((p) => p.prev);
  const rateCell = (p, key, count, of) => html`<td class="right num" data-sort="${p[key] ?? ''}">${p[key] == null ? '—' : pct(p[key])} <small class="muted">(${num(count)}/${num(of)})</small>${delta(p[key], p.prev?.[key], 'điểm')}</td>`;
  const unknown = a.items.filter((x) => !x.code).length;
  const one = (v) => num(Math.round(v * 10) / 10);
  const t = a.avg;
  return html`<h3 class="section-title">Theo nhân sự · ${monthName(month)}</h3>
    <p class="muted">Tính theo người làm ca mới nhất của retailer. TB kết bạn / ngày = số retailer kết bạn chia cho số ngày người đó có kết bạn.${compare ? ' Dòng nhỏ có mũi tên là chênh lệch so với tháng liền trước (tỷ lệ tính bằng điểm phần trăm).' : ''} Hàng Trung bình: số lượng chia đều theo người, tỷ lệ tính trên tổng cả nhóm.${unknown ? ` ${num(unknown)} retailer chưa có trong data nhân sự nên không tính cho ai.` : ''}</p>
    <div class="table-wrap" data-no-export><table class="data-table sortable"><thead><tr><th>Nhân sự</th><th class="right">Kết bạn</th><th class="right">TB kết bạn / ngày</th><th class="right">% Đồng ý</th><th class="right">% Phản hồi</th><th class="right">Đã làm</th><th class="right">Có impact</th><th class="right">% Impact</th></tr></thead>
      <tbody>${a.people.map((p) => html`<tr class="static"><td data-sort="${nm(p)}">${nm(p)} <small class="muted">${p.code}</small></td><td class="right num">${num(p.n)}</td><td class="right num" data-sort="${p.perDay ?? ''}">${p.perDay == null ? '—' : num(Math.round(p.perDay * 10) / 10)}${delta(p.perDay, p.prev?.perDay)}</td>${rateCell(p, 'acceptRate', p.accepted, p.n)}${rateCell(p, 'replyRate', p.replied, p.n)}<td class="right num">${num(p.done)}</td><td class="right num">${num(p.impactDone)}</td>${rateCell(p, 'impactRate', p.impactDone, p.done)}</tr>`)}</tbody>
      ${t ? html`<tfoot><tr class="static avg-row"><td><strong>Trung bình</strong></td><td class="right num">${one(t.n)}</td><td class="right num">${t.perDay == null ? '—' : one(t.perDay)}${delta(t.perDay, t.prev?.perDay)}</td>${rateCell(t, 'acceptRate', t.total.accepted, t.total.n)}${rateCell(t, 'replyRate', t.total.replied, t.total.n)}<td class="right num">${one(t.done)}</td><td class="right num">${one(t.impactDone)}</td>${rateCell(t, 'impactRate', t.total.impactDone, t.total.done)}</tr></tfoot>` : ''}</table></div>`;
}

export function zaloView({ zalo, detail }, { names = new Map(), manager = true, filters = {}, month: picked = '' } = {}) {
  const month = pickMonth(zalo, picked);
  const monthBar = html`<div class="filters" role="search" aria-label="Chọn tháng"><label class="filter"><span>Tháng</span><select class="select" id="zalo-month">${['all', ...zaloMonths(zalo)].map((m) => html`<option value="${m}" ${m === month ? 'selected' : ''}>${monthName(m)}</option>`)}</select></label>
    <p class="muted">Áp dụng cho cả tab; riêng biểu đồ và bảng "Theo tháng kết bạn" luôn hiện đủ các tháng.</p></div>`;
  const hot = html`${monthBar}${hotlineView(zalo.hotline, month)}`;
  if (!zalo.length) return html`${hot}<p class="notice">Sheet "Zalo và hotline" chưa có retailer nào (cần cột Retailer ID và Tình trạng kết nối).</p>`;
  const a = analyzeZalo(zalo, detail?.rows ?? [], { ...filters, month });
  const g = Object.fromEntries(a.groups.map((x) => [x.key, x]));
  const all = g.all, acc = g.acc, noacc = g.noacc, leaves = [g.acc_rep, g.acc_norep, g.noacc_rep, g.noacc_norep];
  const repN = g.acc_rep.n + g.noacc_rep.n;
  const short = ['Đồng ý · có phản hồi', 'Đồng ý · không phản hồi', 'Chưa đồng ý · có phản hồi', 'Chưa đồng ý · không phản hồi'];
  const opt = (v, label, cur) => html`<option value="${v}" ${v === (cur ?? 'all') ? 'selected' : ''}>${label}</option>`;
  const sel = (key, label, options) => html`<label class="filter"><span>${label}</span><select class="select" data-zf="${key}">${options.map(([v, l]) => opt(v, l, filters[key]))}</select></label>`;
  const active = Object.values(filters).some((v) => v && v !== 'all');   // gồm cả ô tìm kiếm (q)
  const filterBar = html`<div class="filters" role="search" aria-label="Lọc danh sách retailer">
      <label class="filter cs-search"><span>Tìm</span><input id="zalo-q" class="select" type="search" placeholder="Tên gian hàng hoặc Retailer ID…" value="${filters.q ?? ''}" autocomplete="off"></label>
      ${sel('accept', 'Kết nối Zalo', [['all', 'Tất cả'], ['yes', 'Đồng ý kết bạn'], ['no', 'Chưa đồng ý']])}
      ${sel('reply', 'Phản hồi', [['all', 'Tất cả'], ['yes', 'Có phản hồi'], ['no', 'Không phản hồi']])}
      ${manager ? sel('person', 'Nhân sự', [['all', 'Tất cả nhân sự'], ...a.options.persons.map((p) => [p.code, `${names.get(p.code) ?? p.name} (${p.code})`])]) : ''}
      ${sel('product', 'Product', [['all', 'Tất cả product'], ...a.options.products.map((x) => [x, x])])}
      ${sel('source', 'Nguồn data', [['all', 'Tất cả nguồn'], ...a.options.sources.map((x) => [x, x])])}
      ${sel('impact', 'Impact', [['all', 'Tất cả'], ['yes', 'Có impact'], ['no', 'Không impact']])}
      ${active ? html`<button class="link-btn filters__clear" type="button" data-zf-clear>Xóa lọc</button>` : ''}
      <p class="muted" id="zalo-count">${active ? `Đang lọc: ${num(a.shown.length)} / ${num(a.total)} retailer` : `${num(a.total)} retailer`}</p>
    </div>`;
  const nm = (p) => names.get(p.code) ?? p.name;
  const tone = (r) => (r == null ? '' : r > TARGET ? 'good' : r >= TARGET * 0.8 ? 'warn' : 'bad');
  const dmy = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');
  return html`${hot}
    <div class="toolbar"><h2 class="section-title">Kết nối Zalo với khách</h2>
      <p class="muted">Các retailer nhân sự đã kết bạn Zalo (Sheet "Zalo và hotline"), đối chiếu theo Retailer ID với data nhân sự: ca mới nhất của retailer đó trong data.</p></div>
    <details class="card" open><summary><strong>Impact là gì?</strong></summary>
      <p>Impact là cột <strong>KH SC tác động</strong> trong data nhân sự: sau cuộc liên hệ, khách có chuyển biến mà SC ghi nhận được (dùng thêm tính năng, kích hoạt dịch vụ…). Ca <strong>có impact</strong> nghĩa là liên hệ tạo ra tác động; ca <strong>không impact</strong> là liên hệ được nhưng chưa tạo thay đổi.</p>
      <p class="muted">% Impact ở đây = số ca có impact / số ca đã làm. Mục tiêu của khách liên hệ qua Zalo là trên 50% (xanh khi trên 50%, cam từ 40%, đỏ thấp hơn).</p></details>
    <div class="grid grid--stats">
      ${stat('Retailer kết bạn Zalo', num(all.n), `${num(all.found)} có trong data nhân sự${a.missing.length ? ` · ${num(a.missing.length)} không thấy` : ''}`)}
      ${stat('Đồng ý kết bạn', pct(all.n ? acc.n / all.n : null), `${num(acc.n)} / ${num(all.n)} retailer`, 'good')}
      ${stat('Có phản hồi', pct(all.n ? repN / all.n : null), `${num(repN)} / ${num(all.n)} retailer (cả đồng ý và chưa đồng ý)`, 'good')}
      ${stat('Có impact', num(all.impactDone), `${pct(all.impactRate)} trên ${num(all.done)} ca đã làm`, tone(all.impactRate))}
    </div>
    <div class="charts">
      ${chartCard('1. Khách đã đồng ý kết bạn chưa?', donutChart({ segments: [{ label: 'Đồng ý kết bạn', value: acc.n, cls: 's2' }, { label: 'Chưa đồng ý', value: noacc.n, cls: 's4' }], center: { value: num(all.n), label: 'retailer' } }), 'Hai tình trạng cộng lại là 100% số retailer.')}
      ${chartCard('2. Trong mỗi tình trạng, khách có phản hồi không?', groupedColumns({ categories: ['Đồng ý kết bạn', 'Chưa đồng ý kết bạn'], series: [{ name: 'Có phản hồi', cls: 's2', values: [g.acc_rep.n, g.noacc_rep.n] }, { name: 'Không phản hồi', cls: 's3', values: [g.acc_norep.n, g.noacc_norep.n] }], ratio: false, values: true, format: (v) => String(Math.round(v)) }), 'Số retailer. Cột có phản hồi + không phản hồi = số retailer của tình trạng đó.')}
      ${chartCard('3. Số ca đã làm: có impact và không impact', groupedColumns({ categories: short, series: [{ name: 'Có impact', cls: 's2', values: leaves.map((x) => x.impactDone) }, { name: 'Đã làm nhưng không impact', cls: 's3', values: leaves.map((x) => x.done - x.impactDone) }], ratio: false, values: true, format: (v) => String(Math.round(v)) }), 'Số ca đã làm của bốn nhóm, tách ca có và không có impact.')}
      ${chartCard('4. % Impact của từng nhóm', groupedColumns({ categories: short, series: [{ name: '% Impact = ca có impact / ca đã làm của chính nhóm đó', cls: 's2', values: leaves.map((x) => x.impactRate ?? 0) }], values: true, valueFormat: (v) => pct(v), line: TARGET, lineLabel: 'Mục tiêu trên 50%' }), 'Mỗi cột là tỷ lệ impact bên trong nhóm đó (không phải tỷ trọng của nhóm), nên các cột không cộng lại thành 100%. Vạch ngang là mục tiêu trên 50%.')}
    </div>
    ${periodView(a.months, month)}
    <h3 class="section-title">Zalo có giúp tăng impact không?</h3>
    <div class="table-wrap" data-no-export><table class="data-table zalo-tree"><thead><tr><th>Nhóm</th><th class="right">Retailer</th><th class="right">Đã làm</th><th class="right">Kết nối thành công</th><th class="right">Có impact (trong ca đã làm)</th><th class="right">% Impact (có impact / đã làm)</th></tr></thead>
      <tbody>${a.groups.map((x) => html`<tr class="${x.key === 'all' ? 'z-all' : x.key.startsWith('acc') ? (x.leaf ? 'z-acc-leaf z-leaf' : 'z-acc') : (x.leaf ? 'z-noacc-leaf z-leaf' : 'z-noacc')}"><td style="padding-left:${12 + x.level * 22}px">${x.level === 2 ? '↳ ' : ''}${x.level === 1 ? html`<span class="badge badge--${x.key === 'acc' ? 'good' : 'warn'}">${x.label}</span>` : html`<strong>${x.label}</strong>`}</td><td class="right num">${num(x.n)}</td><td class="right num">${num(x.done)}</td><td class="right num">${num(x.conn)}</td><td class="right num">${num(x.impactDone)}</td><td class="right num">${x.done ? html`<span class="badge badge--${tone(x.impactRate) || 'warn'}">${pct(x.impactRate)}</span> <small class="muted">(${num(x.impactDone)}/${num(x.done)})</small>` : '—'}</td></tr>`)}</tbody></table></div>
    <p class="muted">Cách đọc: nhóm xanh là khách đồng ý kết bạn, nhóm cam là khách chưa đồng ý; nhãn % xanh khi đạt mục tiêu trên 50%, cam từ 40%, đỏ thấp hơn. Khách <strong>đồng ý kết bạn</strong> có ${pct(acc.impactRate)} ca đã làm có impact, khách <strong>chưa đồng ý</strong> là ${pct(noacc.impactRate)}. Hai nhóm phản hồi bên trong mỗi tình trạng cộng lại bằng đúng nhóm cha của nó. Số retailer còn ít (${num(all.n)}), cần thêm dữ liệu trước khi kết luận.</p>
    <h3 class="section-title">Theo nguồn data</h3>
    <p class="muted">Mỗi dòng là một nguồn data của ca mới nhất của retailer (ca chưa gán nguồn thuộc loại công việc T15 tính là T15). "Không có trong data" là retailer chưa thấy trong data nhân sự nên chưa có tình trạng xử lý và impact.</p>
    <div class="table-wrap" data-no-export><table class="data-table"><thead><tr><th>Nguồn data</th><th class="right">Khách kết nối Zalo</th><th class="right">Đồng ý kết bạn</th><th class="right">Chưa đồng ý</th><th class="right">Có phản hồi</th><th class="right">Không phản hồi</th><th class="right">Đã làm</th><th class="right">Kết nối thành công</th><th class="right">Có impact</th><th class="right">% Impact</th></tr></thead>
      <tbody>${a.sources.map((x) => html`<tr><td><strong>${x.source}</strong></td><td class="right num">${num(x.n)}</td><td class="right num">${num(x.accepted)}</td><td class="right num">${num(x.n - x.accepted)}</td><td class="right num">${num(x.replied)}</td><td class="right num">${num(x.n - x.replied)}</td><td class="right num">${num(x.done)}</td><td class="right num">${num(x.conn)}</td><td class="right num">${num(x.impactDone)}</td><td class="right num">${x.done ? html`<span class="badge badge--${tone(x.impactRate) || 'warn'}">${pct(x.impactRate)}</span>` : '—'}</td></tr>`)}</tbody>
      <tfoot><tr class="static avg-row"><td><strong>Tất cả</strong></td><td class="right num">${num(all.n)}</td><td class="right num">${num(acc.n)}</td><td class="right num">${num(noacc.n)}</td><td class="right num">${num(repN)}</td><td class="right num">${num(all.n - repN)}</td><td class="right num">${num(all.done)}</td><td class="right num">${num(all.conn)}</td><td class="right num">${num(all.impactDone)}</td><td class="right num">${all.done ? pct(all.impactRate) : '—'}</td></tr></tfoot></table></div>
    ${manager ? staffTable(a, month, nm) : ''}
    <h3 class="section-title">Từng retailer</h3>
    <p class="muted">Bấm tiêu đề cột để sắp xếp A→Z / Z→A (số và ngày: lớn → nhỏ hoặc ngược lại).</p>
    ${filterBar}
    <div class="table-wrap" data-no-export><table class="data-table sortable"><thead><tr><th>Retailer ID</th><th>Gian hàng</th><th>Ngày kết bạn</th><th>Nhắn gần nhất</th><th>Kết nối Zalo</th><th>Phản hồi</th><th>Nhân sự</th><th>Product</th><th>Nguồn data</th><th>Xử lý</th><th>Liên hệ</th><th>Impact</th><th>Ghi chú</th></tr></thead>
      <tbody id="zalo-rows">${zaloRows(a.shown, names)}</tbody></table></div>`;
}
