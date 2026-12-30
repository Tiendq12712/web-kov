/**
 * Khung giờ gọi và giờ trống theo ca, tính từ từng cuộc gọi 3CX (Sheet "Dữ liệu call") và hotline (Sheet "Zalo và hotline").
 * Mọi mốc giờ là số giây tính từ 0h. "Trống" = quãng từ 15 phút trở lên trong ca không có cuộc gọi nào, đã trừ nghỉ trưa.
 */
const at = (h, m = 0) => h * 3600 + m * 60;
export const SHIFTS = [
  { label: '8:00–17:30', start: at(8), end: at(17, 30) },
  { label: '8:30–18:00', start: at(8, 30), end: at(18) },
  { label: '9:00–18:30', start: at(9), end: at(18, 30) },
];
export const LUNCH = [at(12), at(13, 30)];
export const MIN_GAP = 15 * 60;
export const MIN_GAP_OPTIONS = [15, 30, 45, 60, 90].map((m) => m * 60);
/** Các khung giờ của bảng thống kê: từng giờ từ 8:00, khung cuối 18:00–18:30. */
export const SLOTS = Array.from({ length: 11 }, (_, i) => [at(8 + i), Math.min(at(9 + i), SHIFTS.at(-1).end)]);

/** Đi làm linh hoạt: ca được nhận theo cuộc gọi đầu tiên trong ngày (trước 8:30 → ca 8:00, trước 9:00 → ca 8:30, còn lại ca 9:00). */
export const shiftOf = (first) => SHIFTS[first < SHIFTS[1].start ? 0 : first < SHIFTS[2].start ? 1 : 2];

/** Gộp cuộc gọi hai nguồn thành danh sách { code, name, date: 'yyyy-mm-dd', s, ring, talk, hot }. */
export function mergeCalls(calls = [], hotline = []) {
  const out = [];
  for (const c of calls) if (c.ym && c.day && Number.isFinite(c.t)) out.push({ code: c.code, name: c.name, date: `${c.ym}-${String(c.day).padStart(2, '0')}`, s: c.t, ring: c.ring, talk: c.talk, hot: false });
  for (const c of hotline) if (c.code && c.t != null) out.push({ code: c.code, name: '', date: c.day, s: c.t, ring: 0, talk: c.talk, hot: true });
  return out;
}

const overlap = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));

/** Một người trong một ngày. `until`: số liệu mới có đến giờ này (ngày mới nhất còn dở), không tính trống sau đó. Chủ nhật không có ca. */
export function dayStats(list, date, until = null, minGap = MIN_GAP) {
  const sorted = [...list].sort((a, b) => a.s - b.s);
  const first = sorted[0].s, last = Math.max(...sorted.map((c) => c.s + c.ring + c.talk));
  const shift = new Date(`${date}T00:00:00`).getDay() === 0 ? null : shiftOf(first);
  const gaps = [];
  const end = !shift ? null : until == null ? shift.end : Math.max(shift.start, Math.min(shift.end, until));   // giờ kết thúc tính trống
  if (shift) {
    let free = shift.start;
    const push = (from, to) => {
      const net = to - from - overlap(from, to, ...LUNCH);
      if (to > from && net >= minGap) gaps.push({ from, to, net });
    };
    for (const c of sorted) {
      push(free, Math.min(c.s, end));
      free = Math.max(free, c.s + c.ring + c.talk);
    }
    push(free, end);
  }
  return { date, list: sorted, first, last, shift, end, gaps, idle: gaps.reduce((a, g) => a + g.net, 0), calls: sorted.length, talk: sorted.reduce((a, c) => a + c.talk, 0) };
}

/** Các hàng của biểu đồ: một người theo từng ngày trong tháng, hoặc cả nhóm trong một ngày. */
export function shiftRows(all, { code = null, month = '', date = '', minGap = MIN_GAP } = {}) {
  const months = [...new Set(all.filter((c) => !code || c.code === code).map((c) => c.date.slice(0, 7)))].sort().reverse();
  const dates = [...new Set(all.map((c) => c.date))].sort().reverse();
  const latest = dates[0];
  const until = latest ? Math.max(...all.filter((c) => c.date === latest).map((c) => c.s + c.ring + c.talk)) : null;
  const pickedMonth = months.includes(month) ? month : months[0] ?? '';
  const pickedDate = dates.includes(date) ? date : latest ?? '';
  const scope = all.filter((c) => (code ? c.code === code && c.date.startsWith(pickedMonth) : c.date === pickedDate));
  const groups = new Map();
  for (const c of scope) {
    const key = code ? c.date : c.code;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(c);
  }
  const rows = [...groups].map(([key, list]) => ({
    key, code: list[0].code, name: list.find((c) => c.name)?.name ?? '',
    ...dayStats(list, list[0].date, list[0].date === latest ? until : null, minGap),
  }));
  rows.sort(code ? (a, b) => b.date.localeCompare(a.date) : (a, b) => b.idle - a.idle);
  return { rows, months, dates, month: pickedMonth, date: pickedDate, latest, until };
}

/** Thời gian trống và thời gian trong ca (đã trừ nghỉ trưa) của một ngày trong một khung giờ. */
function slotTime(day, [a, b]) {
  const from = Math.max(a, day.shift.start), to = Math.min(b, day.end);
  if (to <= from) return [0, 0];
  const work = to - from - overlap(from, to, ...LUNCH);
  const idle = day.gaps.reduce((sum, g) => sum + overlap(from, to, g.from, g.to) - overlap(Math.max(from, g.from), Math.min(to, g.to), ...LUNCH), 0);
  return [idle, work];
}

const mean = (list) => (list.length ? list.reduce((a, v) => a + v, 0) / list.length : null);

function summary(key, days) {
  const cells = SLOTS.map((slot) => {
    const [idle, work] = days.reduce((sum, d) => { const [i, w] = slotTime(d, slot); return [sum[0] + i, sum[1] + w]; }, [0, 0]);
    return work ? idle / work : null;
  });
  return { key, days: days.length, cells, idle: mean(days.map((d) => d.idle)), first: mean(days.map((d) => d.first)), last: mean(days.map((d) => d.last)) };
}

/** Gom cuộc gọi thành từng ngày công của từng người (bỏ Chủ nhật), có giờ trống theo ca. */
function workDays(all, { from = '', to = '9999', code = null, minGap = MIN_GAP }) {
  if (!all.length) return [];
  const latest = all.reduce((a, c) => (c.date > a ? c.date : a), '');
  const until = Math.max(...all.filter((c) => c.date === latest).map((c) => c.s + c.ring + c.talk));
  const groups = new Map();
  for (const c of all) {
    if (c.date < from || c.date > to || (code && c.code !== code)) continue;
    const key = `${c.code}|${c.date}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(c);
  }
  return [...groups.values()]
    .map((list) => ({ code: list[0].code, ...dayStats(list, list[0].date, list[0].date === latest ? until : null, minGap) }))
    .filter((d) => d.shift);
}

/** Tỉ lệ trống của từng ngày (cả nhóm hoặc một người) để tô màu trên lịch: thời gian trống / thời gian trong ca đã trừ nghỉ trưa. */
export function dayShares(all, { code = null, minGap = MIN_GAP } = {}) {
  const sums = new Map();
  for (const d of workDays(all, { code, minGap })) {
    const [a, b] = [d.shift.start, d.end];
    const [idle, work] = sums.get(d.date) ?? [0, 0];
    sums.set(d.date, [idle + d.idle, work + b - a - overlap(a, b, ...LUNCH)]);
  }
  return new Map([...sums].filter(([, [, work]]) => work > 0).map(([date, [idle, work]]) => [date, idle / work]));
}

/** Thứ Hai của tuần chứa ngày 'yyyy-mm-dd', và ngày cách đó `add` ngày. */
export const shiftDate = (date, add) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
};
export const weekOf = (date) => shiftDate(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));

/**
 * Khung giờ hay trống trong một khoảng ngày: tỉ lệ thời gian trống của từng khung giờ, theo từng nhân sự (cả nhóm) hoặc theo thứ (một người).
 * `top`: các khung trống nhiều nhất (khung chỉ có vài phút trong ca, ví dụ đầu nghỉ trưa, không xếp hạng).
 */
export function slotStats(all, { from, to, code = null, minGap = MIN_GAP }) {
  const days = workDays(all, { from, to, code, minGap });
  const by = new Map();
  for (const d of days) {
    const key = code ? new Date(`${d.date}T00:00:00`).getDay() : d.code;
    if (!by.has(key)) by.set(key, []);
    by.get(key).push(d);
  }
  const rows = [...by].map(([key, list]) => summary(key, list)).sort(code ? (a, b) => a.key - b.key : (a, b) => b.idle - a.idle);
  const total = days.length ? summary('total', days) : null;
  const top = (total?.cells ?? []).map((share, i) => ({ slot: SLOTS[i], share })).filter((x) => x.share && x.slot[0] !== at(12)).sort((a, b) => b.share - a.share).slice(0, 3);
  return { rows, total, top };
}
