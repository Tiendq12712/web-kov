import { html } from '../dom.js';
import { num, pct, hm, monthLabel } from '../format.js';
import { ROWS, compareInsights } from '../compare.js';
import { groupedColumns, chartCard } from './charts.js';
import { SHORT } from './addonDetail.js';

const ms = (v) => { const t = Math.round(v); return t >= 60 ? `${Math.floor(t / 60)}p${String(t % 60).padStart(2, '0')}s` : `${t}s`; };   // giây → "1p35s"
const fmt = (kind, v) => (v == null ? '—' : kind === 'sec' ? ms(v) : kind === 'pct' ? pct(v, 1).replace('.', ',') : kind === 'time' ? hm(v) : num(Math.round(v * 10) / 10));

/** Chênh lệch (B → A) kèm màu: xanh nếu thay đổi theo hướng tốt, đỏ nếu xấu. `good`: true = tăng là tốt, false = giảm là tốt, null = trung tính. */
function delta(kind, a, b, good) {
  if (a == null || b == null) return { text: '—', tone: '', rel: '—' };
  const d = a - b;
  const up = d > 0, tone = d === 0 || good == null ? '' : (up === good ? 'is-good' : 'is-bad');
  const arrow = d > 0 ? '▲' : d < 0 ? '▼' : '•';
  const abs = kind === 'pct' ? `${(Math.abs(d) * 100).toFixed(1).replace('.', ',')} đ.%` : kind === 'time' ? hm(Math.abs(d)) : kind === 'sec' ? ms(Math.abs(d)) : num(Math.round(Math.abs(d) * 10) / 10);
  return { text: `${arrow} ${d === 0 ? '0' : abs}`, tone, rel: b ? `${d >= 0 ? '+' : '−'}${(Math.abs(d / b) * 100).toFixed(1).replace('.', ',')}%` : '—' };
}

const tlabel = (ym) => monthLabel(ym).replace('Tháng ', 'T');

/** Chọn các tháng để so sánh (bật / tắt từng tháng, cần ít nhất 2 tháng). */
const monthChips = (months, sel) => html`<div class="filters"><div class="filter"><span>Chọn tháng so sánh (bấm để bật / tắt)</span>
  <div class="chips" role="group" aria-label="Chọn tháng so sánh">${[...months].sort((x, y) => x.month.localeCompare(y.month)).map((m) => html`<button class="chip" type="button" data-cmp-month="${m.month}" aria-pressed="${sel.includes(m.month)}">${tlabel(m.month)}</button>`)}
  <button class="link-btn" type="button" data-cmp-all>Chọn tất cả</button></div></div></div>`;

/** KPI và số add-on của từng nhân sự qua các tháng đã chọn; cột cuối là thay đổi giữa tháng đầu và tháng cuối. */
function personTable(sums) {
  const first = sums[0], last = sums.at(-1);
  const people = new Map();
  for (const s of sums) for (const p of s.people.values()) people.set(p.code, p.name);
  const rows = [...people].map(([code, name]) => ({ code, name, kpi: sums.map((s) => s.people.get(code)?.kpi ?? null), add: sums.map((s) => s.addonBy?.get(code) ?? null) })).sort((x, y) => x.name.localeCompare(y.name, 'vi'));
  const hasAdd = sums.some((s) => s.addonBy);
  return html`
    <div class="toolbar"><h2 class="section-title">Theo nhân sự</h2><p class="muted">KPI từng tháng${hasAdd ? ' và số add-on (số nhỏ bên dưới)' : ''}; cột cuối là chênh lệch KPI từ ${monthLabel(first.month)} sang ${monthLabel(last.month)}.</p></div>
    <div class="table-wrap"><table class="compare-table sortable">
      <thead><tr><th class="sticky-col">Nhân sự</th>${sums.map((s) => html`<th>${tlabel(s.month)}</th>`)}<th>Chênh lệch KPI</th></tr></thead>
      <tbody>${rows.map((r) => { const d = delta('pct', r.kpi.at(-1), r.kpi[0], true); return html`<tr class="static">
        <td class="sticky-col"><span class="person"><strong>${r.name}</strong><small>${r.code}</small></span></td>
        ${r.kpi.map((v, i) => html`<td class="num" data-sort="${v ?? ''}">${fmt('pct', v)}${hasAdd && r.add[i] != null ? html`<br><small class="muted">${num(r.add[i])} add-on</small>` : ''}</td>`)}
        <td class="num" data-sort="${r.kpi.at(-1) != null && r.kpi[0] != null ? r.kpi.at(-1) - r.kpi[0] : ''}"><span class="trend-delta ${d.tone}">${d.text}</span></td></tr>`; })}</tbody>
    </table></div>`;
}

const CARD_ROWS = ['KPI tổng (trung bình)', 'Tỉ lệ trễ trên tổng chia', 'Tổng add-on', 'Tỉ lệ kết nối (dữ liệu call)', 'Cuộc gọi / người / ngày', 'Talktime TB / ngày'];
const short = (name) => name.split(' ').slice(-2).join(' ');

/** Thẻ chỉ số nổi bật: tháng mới nhất trong các tháng đã chọn so với tháng liền trước nó. */
function highlightCards(sa, sb) {
  const cards = CARD_ROWS.map((label) => ROWS.find((r) => r.label === label)).filter(Boolean).map((r) => {
    const va = r.get(sa), vb = r.get(sb);
    if (va == null && vb == null) return '';
    const d = delta(r.kind, va, vb, r.good);
    return html`<div class="card cmp-card"><h3 class="card__title">${r.label} · ${tlabel(sa.month)}</h3><p class="big num">${fmt(r.kind, va)}</p>
      <p class="cmp-card__row"><span class="trend-delta ${d.tone}">${d.text}</span> <span class="trend-delta ${d.tone}">${d.rel}</span></p>
      <p class="muted">${monthLabel(sb.month)}: ${fmt(r.kind, vb)}</p></div>`;
  });
  return html`<div class="grid">${cards}</div>`;
}

/** Cột nhóm KPI từng nhân sự: tối đa 4 tháng gần nhất trong các tháng đã chọn. */
function personChart(sums) {
  const show = sums.slice(-4), last = show.at(-1);
  const people = [...last.people.values()].filter((p) => show.some((s) => s.people.get(p.code)?.kpi != null)).sort((x, y) => (y.kpi ?? 0) - (x.kpi ?? 0));
  if (people.length < 2) return '';
  return chartCard(`KPI từng nhân sự qua ${show.length} tháng`, groupedColumns({
    categories: people.map((p) => short(p.name)),
    series: show.map((s, i) => ({ name: monthLabel(s.month), cls: `s${i + 1}`, values: people.map((p) => s.people.get(p.code)?.kpi ?? 0) })),
    values: people.length <= 8 && show.length <= 2,
  }), `${sums.length > 4 ? 'Biểu đồ chỉ vẽ 4 tháng gần nhất đã chọn. ' : ''}Nhân sự chưa có KPI ở một tháng hiển thị 0.`);
}

/**
 * So sánh nhiều tháng. sums: tóm tắt từng tháng đã chọn (xếp cũ → mới), mỗi tháng có thể kèm addon (số add-on) và calls (dữ liệu call).
 * status: { addon: 'loading' | 'error: …' | '', calls: … } để báo phần đang tải.
 */
export function compareView({ months, sel, sums, status = {}, ak = 'acts' }) {
  const controls = monthChips(months, sel);
  const title = html`<div class="toolbar"><h2 class="section-title">So sánh các tháng</h2>${sums?.length ? html`<p class="muted">${sums.map((s) => tlabel(s.month)).join(' → ')}</p>` : ''}</div>`;
  if (sel.length < 2) return html`${title}${controls}<p class="notice">Hãy chọn ít nhất hai tháng để so sánh.</p>`;
  if (!sums) return html`${title}${controls}<p class="muted" role="status">Đang tải dữ liệu ${sel.length} tháng…</p>`;
  const last = sums.at(-1), prev = sums.at(-2);
  const note = (key, label) => (status[key] === 'loading' ? html`<p class="muted" role="status">Đang tải ${label}… lần đầu có thể mất một lúc.</p>` : status[key] ? html`<p class="notice">Chưa đọc được ${label}: ${status[key]}</p>` : '');
  let group = '';
  return html`
    ${title}${controls}
    ${highlightCards(last, prev)}
    <section class="card insights" aria-label="Nhận định"><h2 class="section-title">Nhận định (${tlabel(last.month)} so với ${tlabel(prev.month)})</h2><ul class="insights__list">${compareInsights(last, prev).map((i) => html`<li class="insights__item ${i.tone ? `insights__item--${i.tone}` : ''}">${i.text}</li>`)}</ul></section>
    ${personChart(sums)}
    <div class="toolbar"><h2 class="section-title">Chi tiết từng chỉ số</h2><p class="muted">Mũi tên so với tháng liền trước trong các tháng đã chọn.</p></div>
    ${note('addon', 'số liệu add-on')}${note('calls', 'dữ liệu cuộc gọi')}
    <div class="table-wrap"><table class="compare-table">
      <thead><tr><th class="sticky-col">Chỉ số</th>${sums.map((s) => html`<th>${monthLabel(s.month)}</th>`)}<th>${tlabel(sums[0].month)} → ${tlabel(last.month)}</th></tr></thead>
      <tbody>${ROWS.filter((r) => sums.some((s) => r.get(s) != null)).map((r) => {
        const vals = sums.map((s) => r.get(s));
        const head = r.group !== group ? html`<tr class="compare-group"><td colspan="${sums.length + 2}">${(group = r.group)}</td></tr>` : '';
        const total = delta(r.kind, vals.at(-1), vals[0], r.good);
        return html`${head}<tr class="static"><td class="sticky-col">${r.label}</td>${vals.map((v, i) => { const d = i ? delta(r.kind, v, vals[i - 1], r.good) : null; return html`<td class="num ${i === vals.length - 1 ? 'strong' : ''}">${fmt(r.kind, v)}${d && d.text !== '—' ? html`<br><small class="trend-delta ${d.tone}">${d.text}</small>` : ''}</td>`; })}
          <td class="num"><span class="trend-delta ${total.tone}">${total.text}</span> <small class="trend-delta ${total.tone}">${total.rel}</small></td></tr>`;
      })}</tbody>
    </table></div>
    ${addonKinds(sums, ak)}
    <p class="muted">Xanh là thay đổi theo hướng tốt (KPI, năng suất, add-on tăng; data trễ giảm), đỏ là theo hướng xấu. Số liệu SLA mỗi tháng tính tại ngày cập nhật cuối của tháng đó. Mục trống (—) nghĩa là tháng đó không có dữ liệu mục này. Tháng đang chạy chưa đủ ngày nên số lượng (add-on, cuộc gọi) thấp hơn; nên so các tỉ lệ.</p>
    ${personTable(sums)}`;
}

const AK_VIEWS = [['acts', 'Số add-on'], ['share', 'Tỉ trọng'], ['rate', 'Tỉ lệ điểm đạt']];
const thisMonth = () => new Date().toISOString().slice(0, 7);

/** Add-on từng loại qua các tháng. Mỗi ô một con số (chọn xem số lượng, tỉ trọng hoặc tỉ lệ đạt), thanh nền cho thấy độ lớn, mũi tên so với tháng trước. */
export function addonKinds(sums, view = 'acts') {
  const kinds = [...new Set(sums.flatMap((s) => s.addonKinds?.map((k) => k.kind) ?? []))];
  if (!kinds.length) return '';
  const get = (s, kind) => s.addonKinds?.find((k) => k.kind === kind);
  const total = (kind) => sums.reduce((t, s) => t + (get(s, kind)?.acts ?? 0), 0);
  let list = [...kinds].sort((a, b) => total(b) - total(a));
  if (view === 'rate') list = list.filter((k) => sums.some((s) => get(s, k)?.scored));
  const val = (s, kind) => { const x = get(s, kind); if (!s.addonKinds) return null; return view === 'acts' ? (x?.acts ?? 0) : view === 'share' ? (x?.share ?? 0) : (x?.rate ?? null); };
  const kindOf = view === 'acts' ? 'num' : 'pct';
  const max = view === 'rate' ? 1 : Math.max(...list.flatMap((k) => sums.map((s) => val(s, k) ?? 0)), 0) || 1;
  const now = thisMonth();
  const cell = (v, prev, i, strong) => {
    if (v == null) return html`<td class="num muted">—</td>`;
    const d = i && prev != null && sums[i].month !== now ? delta(kindOf, v, prev, true) : null;
    const low = view === 'rate' && v < 0.5;
    return html`<td class="ak-cell${strong ? ' strong' : ''}"><span class="ak-val ${low ? 'addon-lost' : ''}">${fmt(kindOf, v)}</span>${d && d.text !== '—' && d.tone ? html`<small class="trend-delta ${d.tone}">${d.text.split(' ')[0]}${view === 'acts' ? d.text.split(' ')[1] : ''}</small>` : ''}
      <span class="ak-bar"><i class="${low ? 'is-bad' : ''}" style="width:${Math.max(2, Math.round((v / max) * 100))}%"></i></span></td>`;
  };
  const totals = view === 'share' ? null : sums.map((s) => (!s.addon ? null : view === 'acts' ? s.addon.acts : s.addon.scoredRate));
  const note = { acts: 'Số add-on nhân sự chọn trong tháng. Xếp theo tổng số add-on các tháng, nhiều nhất trên cùng.', share: 'Phần trăm của từng loại trong tổng add-on của tháng (cộng dọc mỗi cột = 100%).', rate: 'Điểm thực đạt / điểm tối đa. Chỉ Payment, Kship, HDDT/CKS được soát; dưới 50% tô đỏ.' }[view];
  return html`
    <div class="toolbar"><h2 class="section-title">Add-on từng loại</h2>
      <p class="muted">${note} ▲▼ so với tháng liền trước (tháng đang chạy chưa đủ ngày nên không so).</p></div>
    <div class="chips ak-views" role="group" aria-label="Chọn số liệu">${AK_VIEWS.map(([k, label]) => html`<button class="chip" type="button" data-cmp-ak="${k}" aria-pressed="${k === view}">${label}</button>`)}</div>
    <div class="table-wrap"><table class="compare-table ak-table">
      <thead><tr><th class="sticky-col">Loại add-on</th>${sums.map((s) => html`<th>${tlabel(s.month)}${s.month === now ? html`<br><small class="muted">đang chạy</small>` : ''}</th>`)}</tr></thead>
      <tbody>${list.map((kind) => html`<tr class="static"><td class="sticky-col" title="${kind}">${SHORT[kind] ?? kind}</td>${sums.map((s, i) => cell(val(s, kind), i ? val(sums[i - 1], kind) : null, i, false))}</tr>`)}
      ${totals ? html`<tr class="static ak-total"><td class="sticky-col"><strong>${view === 'acts' ? 'Tổng' : 'Chung 3 loại'}</strong></td>${sums.map((s, i) => cell(totals[i], i ? totals[i - 1] : null, i, true))}</tr>` : ''}</tbody>
    </table></div>`;
}
