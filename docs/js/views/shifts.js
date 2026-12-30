import { html } from '../dom.js';
import { num } from '../format.js';
import { shiftRows, slotStats, dayShares, weekOf, shiftDate, LUNCH, SHIFTS, SLOTS, MIN_GAP, MIN_GAP_OPTIONS } from '../shifts.js';

const clock = (s) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
const span = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}g${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}` : `${Math.round(s / 60)}p`);
const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const dayLabel = (d) => `${WEEKDAY[new Date(`${d}T00:00:00`).getDay()]} ${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;
const monthLabel = (m) => `Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}`;

const slotLabel = ([a, b]) => `${clock(a >= LUNCH[0] && a < LUNCH[1] ? LUNCH[1] : a)}–${clock(b)}`;   // khung dính giờ nghỉ trưa chỉ ghi phần làm việc

const shortDate = (d) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;

/** Kỳ của bảng thống kê: cả tháng đang xem, một tuần (thứ Hai – Chủ nhật) hoặc khoảng ngày tự chọn. */
function periodOf(ui, dates, month, anchor) {
  const min = dates.at(-1), max = dates[0];
  if (ui.period === 'week') {
    const weeks = [...new Set(dates.map(weekOf))];
    const from = weeks.includes(ui.week) ? ui.week : weekOf(anchor);
    return { mode: 'week', weeks, from, to: shiftDate(from, 6), title: `tuần ${shortDate(from)} – ${shortDate(shiftDate(from, 6))}` };
  }
  if (ui.period === 'range') {
    const a = ui.from || (`${month}-01` > min ? `${month}-01` : min), b = ui.to || anchor;
    const [from, to] = a <= b ? [a, b] : [b, a];   // chọn ngược thì đảo lại
    return { mode: 'range', from, to, min, max, title: `${shortDate(from)} – ${shortDate(to)}` };
  }
  return { mode: 'month', from: `${month}-01`, to: `${month}-31`, title: monthLabel(month).toLowerCase() };
}

/** Bảng khung giờ hay trống: ô càng đỏ thì khung đó càng thường không có cuộc gọi. */
function statsView(stats, { person, period, minGap, nameOf }) {
  const cell = (share) => (share == null ? html`<td class="right num">—</td>` : html`<td class="right num" style="background:rgba(239,68,68,${(share * 0.55).toFixed(2)})">${Math.round(share * 100)}%</td>`);
  const row = (r, label) => html`<tr class="static"><td class="sticky-col">${label}</td><td class="right num">${r.days}</td>${r.cells.map(cell)}
    <td class="right num">${span(r.idle)}</td><td class="right num">${clock(r.first)}</td><td class="right num">${clock(r.last)}</td></tr>`;
  return html`
    <div class="toolbar"><h2 class="section-title">Khung giờ hay trống · ${period.title}</h2>
      <p class="muted">Phần trăm thời gian trong ca không có cuộc gọi (chỉ tính quãng trống từ ${minGap / 60} phút), gộp các ngày trong kỳ.</p></div>
    <div class="filters" aria-label="Kỳ thống kê">
      <div class="filter"><span>Xem theo</span><div class="chips" role="group">${[['month', 'Cả tháng'], ['week', 'Tuần'], ['range', 'Khoảng ngày']].map(([id, label]) => html`
        <button class="chip" type="button" data-slots-period="${id}" aria-pressed="${id === period.mode}">${label}</button>`)}</div></div>
      ${period.mode === 'week' ? html`<label class="filter"><span>Tuần</span><select id="slots-week" class="select">${period.weeks.map((w) => html`<option value="${w}" ${w === period.from ? 'selected' : ''}>${shortDate(w)} – ${shortDate(shiftDate(w, 6))}</option>`)}</select></label>` : ''}
      ${period.mode === 'range' ? [['from', 'Từ ngày'], ['to', 'Đến ngày']].map(([key, label]) => html`<label class="filter"><span>${label}</span>
        <input type="date" id="slots-${key}" class="select" value="${period[key]}" min="${period.min}" max="${period.max}"></label>`) : ''}
    </div>
    ${!stats.total ? html`<p class="notice">Không có ngày làm việc nào có cuộc gọi trong kỳ này.</p>` : html`
    ${stats.top.length ? html`<p class="slots__top">Trống nhiều nhất: ${stats.top.map((t, i) => html`${i ? ' · ' : ''}<strong>${slotLabel(t.slot)}</strong> (${Math.round(t.share * 100)}%)`)}</p>` : ''}
    <div class="table-wrap"><table class="connect-table slots__stats">
      <thead><tr><th scope="col" class="sticky-col">${person ? 'Thứ' : 'Nhân sự'}</th><th scope="col" class="right">Ngày</th>${SLOTS.map(([a]) => html`<th scope="col" class="right">${a / 3600}h</th>`)}
        <th scope="col" class="right">Trống TB/ngày</th><th scope="col" class="right">Gọi đầu TB</th><th scope="col" class="right">Gọi cuối TB</th></tr></thead>
      <tbody>${stats.rows.map((r) => row(r, person ? html`<strong>${WEEKDAY[r.key]}</strong>` : html`<span class="person"><strong>${nameOf(r.key)}</strong><small>${r.key}</small></span>`))}
        ${row(stats.total, html`<strong>${person ? 'Cả kỳ' : 'Cả nhóm'}</strong>`)}</tbody>
    </table></div>`}`;
}

/** Mức tô màu 1–4 của một ngày, so với ngày ít trống nhất và nhiều trống nhất của tháng đang mở (để thấy chênh lệch). */
const level = (share, low, high) => (high > low ? 1 + Math.min(3, Math.floor(((share - low) / (high - low)) * 4)) : 1);

/** Lịch tháng để chọn ngày: tuần bắt đầu từ thứ Hai, chỉ ngày có cuộc gọi mới bấm được. */
function calendarView(dates, picked, ui, shares) {
  const has = new Set(dates), months = [...new Set(dates.map((d) => d.slice(0, 7)))].sort();
  const month = months.includes(ui.calMonth) ? ui.calMonth : picked.slice(0, 7), at = months.indexOf(month);
  const [y, m] = month.split('-').map(Number);
  const inMonth = [...shares].filter(([date]) => date.startsWith(month)).map(([, share]) => share);
  const low = Math.min(...inMonth), high = Math.max(...inMonth);
  const blank = (new Date(y, m - 1, 1).getDay() + 6) % 7, size = new Date(y, m, 0).getDate();
  const nav = (step, label, sign) => html`<button type="button" class="slotcal__nav" data-slots-calmonth="${months[at + step] ?? ''}" aria-label="${label}" ${months[at + step] ? '' : 'disabled'}>${sign}</button>`;
  return html`<div class="filter slotcal"><span>Ngày</span>
    <button type="button" class="select slotcal__btn" data-slots-cal aria-expanded="${Boolean(ui.calOpen)}">${dayLabel(picked)}/${picked.slice(0, 4)}</button>
    ${ui.calOpen ? html`<div class="slotcal__pop" role="dialog" aria-label="Chọn ngày">
      <div class="slotcal__head">${nav(-1, 'Tháng trước', '‹')}<strong>${monthLabel(month)}</strong>${nav(1, 'Tháng sau', '›')}</div>
      <div class="slotcal__grid">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => html`<small>${d}</small>`)}
        ${Array.from({ length: blank }, () => html`<i></i>`)}
        ${Array.from({ length: size }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`;
          const share = shares.get(date);
          return html`<button type="button" data-slots-day="${date}" aria-pressed="${date === picked}" ${has.has(date) ? '' : 'disabled'}
            ${share == null ? '' : html`data-level="${level(share, low, high)}" title="Trống ${Math.round(share * 100)}% thời gian trong ca"`}>${i + 1}</button>`;
        })}</div>
      <p class="slotcal__key">Ít trống ${[1, 2, 3, 4].map((n) => html`<i data-level="${n}"></i>`)} Trống nhiều (so trong tháng)</p></div>` : ''}</div>`;
}

/** Gộp các cuộc cách nhau dưới `minGap` thành một khối liền. */
export function callBlocks(list, minGap) {
  const blocks = [];
  for (const c of list) {
    const end = c.s + c.ring + c.talk, last = blocks.at(-1);
    if (last && c.s - last.to < minGap) Object.assign(last, { to: Math.max(last.to, end), calls: last.calls + 1, talk: last.talk + c.talk });
    else blocks.push({ from: c.s, to: end, calls: 1, talk: c.talk });
  }
  return blocks;
}

/** Kiểu "Khối gộp": khối gọi liền nhau, quãng trống ghi thẳng thời lượng ở phần làm việc dài hơn (trước hoặc sau giờ trưa). */
function blocksTrack(r, { minGap, box, place, grid }) {
  const label = (g) => {
    const parts = [[g.from, Math.min(g.to, LUNCH[0])], [Math.max(g.from, LUNCH[1]), g.to]].filter(([a, b]) => b > a);
    const [a, b] = parts.sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0] ?? [g.from, g.to];
    return html`<span class="slots__label" style="${place(a, b)}" title="Trống ${clock(g.from)}–${clock(g.to)} (${span(g.net)}, đã trừ giờ trưa)">${b - a >= 1800 ? html`<b>${span(g.net)}</b>` : ''}</span>`;
  };
  return html`<div class="slots__track slots__track--blocks">${grid}
    ${box('slots__lunch', ...LUNCH, 'Nghỉ trưa 12:00–13:30')}
    ${callBlocks(r.list, minGap).map((k) => box('slots__call', k.from, k.to, `${clock(k.from)}–${clock(k.to)} · ${k.calls} cuộc · đàm thoại ${span(k.talk)}`))}
    ${r.list.filter((c) => c.hot).map((c) => box('slots__hot', c.s, c.s + c.talk, `Hotline ${clock(c.s)} · đàm thoại ${span(c.talk)}`))}
    ${r.gaps.map(label)}</div>`;
}

/** Kiểu "Ô 30 phút": độ đậm theo số phút có cuộc gọi trong nửa giờ; hồng = nửa giờ trong ca không có cuộc nào. */
function cellsTrack(r, { from, to, box }) {
  const cells = [];
  for (let a = from; a < to; a += 1800) {
    if (a >= LUNCH[0] && a < LUNCH[1]) continue;
    const b = a + 1800, inside = r.list.filter((c) => c.s < b && c.s + c.ring + c.talk > a);
    const busy = Math.min(1800, inside.reduce((sum, c) => sum + Math.max(0, Math.min(b, c.s + c.ring + c.talk) - Math.max(a, c.s)), 0));
    const work = r.shift && a >= r.shift.start && b <= r.end;
    const cls = inside.length ? `slots__cell slots__cell--${1 + Math.min(3, Math.floor(busy / 450))}` : work ? 'slots__cell slots__gap' : 'slots__cell';
    cells.push(box(cls, a, b, `${clock(a)}–${clock(b)} · ${inside.length ? `${inside.length} cuộc, ${span(busy)} trên máy` : work ? 'không có cuộc gọi' : 'ngoài ca'}`));
  }
  return html`<div class="slots__track slots__track--cells">${cells}${box('slots__lunch', ...LUNCH, 'Nghỉ trưa 12:00–13:30')}</div>`;
}

/** Trang "Khung giờ gọi": mỗi hàng là một ngày của một người (xem một người) hoặc một người trong ngày đã chọn (quản lý xem cả nhóm). */
export function shiftsView(data, ui, { manager, code, names }) {
  const everyone = [...new Map(data.calls.map((c) => [c.code, names.get(c.code) ?? c.name])).entries()].filter(([, name]) => name).sort((a, b) => a[0].localeCompare(b[0]));
  const person = manager ? (ui.person === 'all' || !ui.person ? null : ui.person) : code;
  if (!manager && !person) return html`<p class="notice">Tài khoản của bạn chưa có đầu số nên chưa xem được khung giờ gọi.</p>`;
  const minGap = MIN_GAP_OPTIONS.includes(Number(ui.min)) ? Number(ui.min) : MIN_GAP;
  const v = shiftRows(data.calls, { code: person, month: ui.month, date: ui.date, minGap });
  const month = person ? v.month : v.date.slice(0, 7);
  const mine = person ? [...new Set(data.calls.filter((c) => c.code === person).map((c) => c.date))].sort().reverse() : v.dates;
  const period = mine.length ? periodOf(ui, mine, month, person ? mine.find((d) => d.startsWith(month)) ?? mine[0] : v.date) : null;
  const stats = period ? slotStats(data.calls, { from: period.from, to: period.to, code: person, minGap }) : null;
  const open = Math.min(SHIFTS[0].start, ...v.rows.map((r) => r.first));
  const close = Math.max(SHIFTS.at(-1).end, ...v.rows.map((r) => r.last));
  const from = Math.floor(open / 3600) * 3600, to = Math.ceil(close / 3600) * 3600;
  // Giờ nghỉ trưa thu còn 1/3 bề rộng để phần làm việc rộng ra.
  const squeeze = (t) => t - Math.max(0, Math.min(t, LUNCH[1]) - LUNCH[0]) * (2 / 3);
  const x = (t) => ((squeeze(Math.min(Math.max(t, from), to)) - squeeze(from)) / (squeeze(to) - squeeze(from))) * 100;
  const place = (a, b) => `left:${x(a).toFixed(3)}%;width:${(x(b) - x(a)).toFixed(3)}%`;
  const box = (cls, a, b, title) => html`<i class="${cls}" style="${place(a, b)}" title="${title}"></i>`;
  const mode = ui.chart === 'cells' ? 'cells' : 'blocks';
  const ticks = [];
  for (let s = from; s <= to; s += 3600) if (s <= LUNCH[0] || s >= LUNCH[1]) ticks.push(s);
  const grid = ticks.map((s) => html`<u style="left:${x(s).toFixed(3)}%"></u>`);
  const track = (r) => (mode === 'cells' ? cellsTrack(r, { from, to, box }) : blocksTrack(r, { minGap, box, place, grid }));
  const nameOf = (r) => names.get(r.code) ?? r.name;
  return html`
    <div class="toolbar"><h2 class="section-title">Khung giờ gọi và giờ trống</h2>
      <p class="muted">Cuộc gọi 3CX và hotline theo giờ trong ngày. Ca làm ${SHIFTS.map((s) => s.label).join(', ')} được nhận theo cuộc gọi đầu tiên; nghỉ trưa 12:00–13:30.</p></div>
    <div class="filters" aria-label="Bộ lọc khung giờ gọi">
      ${manager ? html`<label class="filter"><span>Nhân sự</span><select id="slots-person" class="select"><option value="all">Cả nhóm (theo ngày)</option>${everyone.map(([id, name]) => html`<option value="${id}" ${id === person ? 'selected' : ''}>${id} - ${name}</option>`)}</select></label>` : ''}
      ${person
        ? html`<label class="filter"><span>Tháng</span><select id="slots-month" class="select">${v.months.map((m) => html`<option value="${m}" ${m === v.month ? 'selected' : ''}>${monthLabel(m)}</option>`)}</select></label>`
        : v.date ? calendarView(v.dates, v.date, ui, dayShares(data.calls, { minGap })) : ''}
      <label class="filter"><span>Trống từ</span><select id="slots-min" class="select">${MIN_GAP_OPTIONS.map((s) => html`<option value="${s}" ${s === minGap ? 'selected' : ''}>${s / 60} phút</option>`)}</select></label>
    </div>
    ${data.hotlineError ? html`<p class="notice" role="alert">Chưa đọc được hotline nên biểu đồ chỉ có 3CX: ${data.hotlineError}</p>` : ''}
    ${v.rows.length ? html`<section class="card slots">
      <div class="slots__bar">
        <ul class="legend">${mode === 'cells'
          ? html`<li><i class="swatch slots__call"></i>Có gọi (càng đậm, gọi càng nhiều)</li><li><i class="swatch slots__gap"></i>Nửa giờ không có cuộc nào</li>`
          : html`<li><i class="swatch slots__call"></i>Đang gọi (các cuộc cách nhau dưới ${minGap / 60} phút gộp một khối)</li><li><i class="swatch slots__hot"></i>Hotline</li><li><i class="swatch slots__gap"></i>Trống từ ${minGap / 60} phút</li>`}<li><i class="swatch slots__lunch"></i>Nghỉ trưa</li></ul>
        <div class="chips" role="group" aria-label="Kiểu biểu đồ">${[['blocks', 'Khối gộp'], ['cells', 'Ô 30 phút']].map(([id, label]) => html`
          <button class="chip" type="button" data-slots-chart="${id}" aria-pressed="${id === mode}">${label}</button>`)}</div>
      </div>
      <div class="slots__scroll"><div class="slots__grid">
        <div class="slots__row slots__row--head"><span>${person ? 'Ngày' : 'Nhân sự'}</span>
          <div class="slots__axis">${ticks.map((s) => html`<span style="left:${x(s).toFixed(3)}%">${s / 3600}h</span>`)}</div>
          <span>Ca</span><span>Cuộc</span><span>Đàm thoại</span><span>Trống</span></div>
        ${v.rows.map((r) => html`<div class="slots__row">
          <span class="slots__who" title="${person ? dayLabel(r.date) : nameOf(r)}">${person ? dayLabel(r.date) : html`<strong>${r.code}</strong> ${nameOf(r)}`}</span>
          ${track(r)}
          <span class="num">${r.shift ? r.shift.label.split('–')[0] : '—'}</span><span class="num">${num(r.calls)}</span><span class="num">${span(r.talk)}</span><span class="num slots__idle">${r.shift ? span(r.idle) : '—'}</span></div>`)}
      </div></div>
      <p class="muted">Trống không có nghĩa là không làm việc: chat Zalo, họp, xử lý ticket, đào tạo không nằm trong dữ liệu gọi. Ngày không có cuộc gọi nào không hiện; ngày nghỉ nửa buổi vẫn tính trống cả ca.${v.until != null && (person ? v.rows.some((r) => r.date === v.latest) : v.date === v.latest) ? ` Ngày ${dayLabel(v.latest)} mới có số liệu đến ${clock(v.until)}.` : ''}</p>
    </section>
    ${statsView(stats, { person, period, minGap, nameOf: (id) => names.get(id) ?? data.calls.find((c) => c.code === id && c.name)?.name ?? id })}` : html`<p class="notice">Chưa có cuộc gọi nào cho lựa chọn này.</p>`}`;
}
