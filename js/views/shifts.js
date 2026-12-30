import { html } from '../dom.js';
import { num } from '../format.js';
import { shiftRows, LUNCH, SHIFTS } from '../shifts.js';

const clock = (s) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
const span = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}g${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}` : `${Math.round(s / 60)}p`);
const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const dayLabel = (d) => `${WEEKDAY[new Date(`${d}T00:00:00`).getDay()]} ${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;
const monthLabel = (m) => `Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}`;

/** Trang "Khung giờ gọi": mỗi hàng là một ngày của một người (xem một người) hoặc một người trong ngày đã chọn (quản lý xem cả nhóm). */
export function shiftsView(data, ui, { manager, code, names }) {
  const everyone = [...new Map(data.calls.map((c) => [c.code, names.get(c.code) ?? c.name])).entries()].filter(([, name]) => name).sort((a, b) => a[0].localeCompare(b[0]));
  const person = manager ? (ui.person === 'all' || !ui.person ? null : ui.person) : code;
  if (!manager && !person) return html`<p class="notice">Tài khoản của bạn chưa có đầu số nên chưa xem được khung giờ gọi.</p>`;
  const v = shiftRows(data.calls, { code: person, month: ui.month, date: ui.date });
  const open = Math.min(SHIFTS[0].start, ...v.rows.map((r) => r.first));
  const close = Math.max(SHIFTS.at(-1).end, ...v.rows.map((r) => r.last));
  const from = Math.floor(open / 3600) * 3600, to = Math.ceil(close / 3600) * 3600;
  const x = (s) => ((Math.min(Math.max(s, from), to) - from) / (to - from)) * 100;
  const box = (cls, a, b, title) => html`<i class="${cls}" style="left:${x(a).toFixed(3)}%;width:${(x(b) - x(a)).toFixed(3)}%" title="${title}"></i>`;
  const ticks = [];
  for (let s = from; s <= to; s += 7200) ticks.push(s);
  const nameOf = (r) => names.get(r.code) ?? r.name;
  return html`
    <div class="toolbar"><h2 class="section-title">Khung giờ gọi và giờ trống</h2>
      <p class="muted">Cuộc gọi 3CX và hotline theo giờ trong ngày. Ca làm ${SHIFTS.map((s) => s.label).join(', ')} được nhận theo cuộc gọi đầu tiên; nghỉ trưa 12:00–13:30.</p></div>
    <div class="filters" aria-label="Bộ lọc khung giờ gọi">
      ${manager ? html`<label class="filter"><span>Nhân sự</span><select id="slots-person" class="select"><option value="all">Cả nhóm (theo ngày)</option>${everyone.map(([id, name]) => html`<option value="${id}" ${id === person ? 'selected' : ''}>${id} - ${name}</option>`)}</select></label>` : ''}
      ${person
        ? html`<label class="filter"><span>Tháng</span><select id="slots-month" class="select">${v.months.map((m) => html`<option value="${m}" ${m === v.month ? 'selected' : ''}>${monthLabel(m)}</option>`)}</select></label>`
        : html`<label class="filter"><span>Ngày</span><select id="slots-date" class="select">${v.dates.map((d) => html`<option value="${d}" ${d === v.date ? 'selected' : ''}>${dayLabel(d)}/${d.slice(0, 4)}</option>`)}</select></label>`}
    </div>
    ${data.hotlineError ? html`<p class="notice" role="alert">Chưa đọc được hotline nên biểu đồ chỉ có 3CX: ${data.hotlineError}</p>` : ''}
    ${v.rows.length ? html`<section class="card slots">
      <ul class="legend"><li><i class="swatch slots__call"></i>Cuộc gọi 3CX</li><li><i class="swatch slots__hot"></i>Hotline</li><li><i class="swatch slots__gap"></i>Trống từ 15 phút</li><li><i class="swatch slots__lunch"></i>Nghỉ trưa</li></ul>
      <div class="slots__scroll"><div class="slots__grid">
        <div class="slots__row slots__row--head"><span>${person ? 'Ngày' : 'Nhân sự'}</span>
          <div class="slots__axis">${ticks.map((s) => html`<span style="left:${x(s).toFixed(3)}%">${s / 3600}h</span>`)}</div>
          <span>Ca</span><span>Cuộc</span><span>Đàm thoại</span><span>Trống</span></div>
        ${v.rows.map((r) => html`<div class="slots__row">
          <span class="slots__who" title="${person ? dayLabel(r.date) : nameOf(r)}">${person ? dayLabel(r.date) : html`<strong>${r.code}</strong> ${nameOf(r)}`}</span>
          <div class="slots__track">
            ${r.gaps.map((g) => box('slots__gap', g.from, g.to, `Trống ${clock(g.from)}–${clock(g.to)} (${span(g.net)}, đã trừ giờ trưa)`))}
            ${box('slots__lunch', ...LUNCH, 'Nghỉ trưa 12:00–13:30')}
            ${r.list.map((c) => box(c.hot ? 'slots__hot' : 'slots__call', c.s, c.s + c.ring + c.talk, `${c.hot ? 'Hotline' : '3CX'} ${clock(c.s)} · đàm thoại ${span(c.talk)}`))}
          </div>
          <span class="num">${r.shift ? r.shift.label.split('–')[0] : '—'}</span><span class="num">${num(r.calls)}</span><span class="num">${span(r.talk)}</span><span class="num slots__idle">${r.shift ? span(r.idle) : '—'}</span></div>`)}
      </div></div>
      <p class="muted">Trống không có nghĩa là không làm việc: chat Zalo, họp, xử lý ticket, đào tạo không nằm trong dữ liệu gọi. Ngày không có cuộc gọi nào không hiện; ngày nghỉ nửa buổi vẫn tính trống cả ca.${v.until != null && (person ? v.rows.some((r) => r.date === v.latest) : v.date === v.latest) ? ` Ngày ${dayLabel(v.latest)} mới có số liệu đến ${clock(v.until)}.` : ''}</p>
    </section>` : html`<p class="notice">Chưa có cuộc gọi nào cho lựa chọn này.</p>`}`;
}
