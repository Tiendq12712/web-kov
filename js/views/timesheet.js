import { html } from '../dom.js';
import { num, hm } from '../format.js';

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const MARKS = { X: 'Làm cả ngày', 'X/2': 'Làm nửa ngày' };

/** Số ngày công tự cộng từ các dòng (X = 1, X/2 = 0,5) để đối chiếu với tổng ghi trong Sheet. */
const sumWeights = (rows) => rows.reduce((a, r) => a + r.weight, 0);

/**
 * Bảng công của một nhân sự (bảng đầu tiên bên trái trong file năng suất), để nhân sự đối chiếu ngày công.
 * Chỉ hiện các ngày tới ngày có dữ liệu gần nhất; ngày trống trước đó nghĩa là chưa được chấm công.
 */
export function timesheetView(report, code, talkTarget = 0) {
  const sheet = report?.timesheets?.[code];
  if (!sheet?.rows.length) return '';
  const [y, mo] = (report.month ?? '').split('-').map(Number);
  const lastIdx = sheet.rows.findLastIndex((r) => r.mark || r.note || r.calls);
  const rows = sheet.rows.slice(0, lastIdx + 1);
  if (!rows.length) return '';
  const counted = sumWeights(rows);
  const total = sheet.total ?? counted;
  const weekday = (day) => (y && mo ? WEEKDAYS[new Date(y, mo - 1, day).getDay()] : '');
  // Talktime của ngày đạt khi ≥ chỉ tiêu/ngày (X = đủ chỉ tiêu, X/2 = nửa chỉ tiêu). Ngày không chấm công không có chỉ tiêu: talktime chạy được tính hết vào phần thừa.
  const talkClass = (r) => (talkTarget > 0 && r.weight > 0 ? ((r.talk ?? 0) >= talkTarget * Math.min(r.weight, 1) ? 'talk-ok' : 'talk-bad') : '');
  const need = (r) => (talkTarget > 0 && r.weight > 0 ? talkTarget * Math.min(r.weight, 1) : 0);
  const diffOf = (r) => (talkTarget > 0 && (need(r) || r.talk) ? (r.talk ?? 0) - need(r) : null);
  const diffs = rows.map(diffOf).filter((d) => d != null);
  const diffTotal = diffs.reduce((a, b) => a + b, 0);
  const signed = (sec) => (Math.round(Math.abs(sec) / 60) === 0 ? '0p' : `${sec > 0 ? '+' : '−'}${hm(Math.abs(sec))}`);
  const diffClass = (d) => (d == null ? '' : d >= 0 ? 'talk-ok' : 'talk-bad');
  const callTotal = rows.reduce((a, r) => a + (r.calls ?? 0), 0), talkTotal = rows.reduce((a, r) => a + (r.talk ?? 0), 0);
  // Dư/thiếu chỉ là tạm tính trên các ngày đã chấm công, những ngày còn lại của tháng chưa tính.
  const lastWork = rows.findLast((r) => r.weight > 0);
  const asOf = lastWork ? `${lastWork.day}${mo ? `/${mo}` : ''}` : '';
  const off = (day) => ['CN'].includes(weekday(day));
  return html`
    <details class="card timesheet">
      <summary><strong>Chi tiết ngày công</strong> <span class="badge badge--good">${num(total)} ngày</span></summary>
      <p class="muted">Đối chiếu ngày công của bạn: <strong>X</strong> = 1 ngày, <strong>X/2</strong> = nửa ngày, để trống = không tính công.${talkTarget > 0 ? html` Talktime: <strong class="talk-ok">xanh</strong> = đạt chỉ tiêu ngày (X/2 tính nửa chỉ tiêu), <strong class="talk-bad">đỏ</strong> = chưa đạt. Talktime ngày không chấm công vẫn được cộng vào phần thừa.` : ''}</p>
      <div class="table-wrap"><table class="timesheet__table sortable">
        <thead><tr><th>Ngày</th><th>Thứ</th><th class="right">Công</th><th>Ghi chú</th><th class="right">Call</th><th class="right">Talktime</th>${talkTarget > 0 ? html`<th class="right" title="Talktime trừ chỉ tiêu của ngày (X/2 tính nửa chỉ tiêu)">Thừa/thiếu</th>` : ''}</tr></thead>
        <tbody>${rows.map((r) => html`
          <tr class="static ${r.weight ? 'is-work' : 'is-off'} ${off(r.day) ? 'is-weekend' : ''}">
            <td class="num">${r.day}${y && mo ? `/${mo}` : ''}</td>
            <td>${weekday(r.day)}</td>
            <td class="right"><strong class="timesheet__mark" title="${MARKS[r.mark] ?? ''}">${r.mark || '—'}</strong>${r.weight ? html` <span class="muted">(${num(r.weight)})</span>` : ''}</td>
            <td class="timesheet__note" title="${r.note || ''}">${r.note || ''}</td>
            <td class="right num">${r.calls ? num(r.calls) : '—'}</td>
            <td class="right num ${talkClass(r)}" ${talkTarget > 0 && r.weight > 0 ? html`title="Chỉ tiêu ${hm(talkTarget * Math.min(r.weight, 1))}"` : ''}>${r.talk ? hm(r.talk) : '—'}</td>
            ${talkTarget > 0 ? html`<td class="right num ${diffClass(diffOf(r))}">${diffOf(r) == null ? '' : signed(diffOf(r))}</td>` : ''}
          </tr>`)}</tbody>
        <tfoot><tr><td colspan="2"><strong>Tổng</strong></td><td class="right"><strong>${num(total)}</strong></td><td></td>
          <td class="right num"><strong>${num(callTotal)}</strong></td><td class="right num"><strong>${talkTotal ? hm(talkTotal) : '—'}</strong></td>
          ${talkTarget > 0 ? html`<td class="right num ${diffClass(diffTotal)}"><strong>${signed(diffTotal)}</strong></td>` : ''}</tr></tfoot>
      </table></div>
      ${talkTarget > 0 && lastWork ? html`<p class="timesheet__sum ${diffClass(diffTotal)}">Tạm tính đến ${asOf}: đang ${diffTotal < 0 ? 'thiếu' : 'dư'} <strong>${hm(Math.abs(diffTotal))}</strong> talktime so với chỉ tiêu ${num(counted)} ngày công đã chấm. Các ngày công tiếp theo vẫn cần ${hm(talkTarget)}/ngày.</p>
      <div class="timesheet__hotline" data-hotline="${code}" data-month="${report.month ?? ''}" data-diff="${diffTotal}" data-asof="${asOf}"></div>` : ''}
      <p class="muted">${Math.abs(counted - total) > 0.01 ? `Tổng công tự cộng từ bảng: ${num(counted)} (khác tổng trong Sheet).` : 'Tổng công khớp với tổng trong Sheet.'}</p>
    </details>`;
}

/**
 * Hotline dưới bảng ngày công: đang dư/thiếu theo 3CX, hotline của nhân sự trong tháng, và dư/thiếu khi cộng cả hai.
 * Tất cả là tạm tính trên các ngày đã chấm công. Số liệu 3CX trong bảng giữ nguyên. Tháng chưa có cuộc hotline nào thì không hiện.
 */
export function hotlineBlock(calls, { hotline: code, month, diff, asof }) {
  const inMonth = (calls ?? []).filter((c) => month && c.day.startsWith(month));
  if (!inMonth.length) return '';
  const mine = inMonth.filter((c) => c.code === code);
  const talk = mine.reduce((a, c) => a + c.talk, 0), base = Number(diff) || 0;
  const [, mo, day] = inMonth.map((c) => c.day).sort().at(-1).split('-').map(Number);
  const cell = (label, value, klass, sub) => html`<div><span class="muted">${label}</span><strong class="num ${klass}">${value}</strong><span class="muted">${sub}</span></div>`;
  const balance = (label, sec) => cell(`${label} đang ${sec < 0 ? 'thiếu' : 'dư'}`, hm(Math.abs(sec)), sec < 0 ? 'talk-bad' : 'talk-ok', `tạm tính đến ${asof}`);
  return html`
    <div class="timesheet__hot">
      ${balance('3CX', base)}
      ${cell('Hotline đang có', hm(talk), '', `${num(mine.length)} cuộc, số liệu đến ${day}/${mo}`)}
      ${balance('Cộng hotline', base + talk)}
    </div>`;
}
