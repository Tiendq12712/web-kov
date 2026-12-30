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
export function dayStats(list, date, until = null) {
  const sorted = [...list].sort((a, b) => a.s - b.s);
  const first = sorted[0].s, last = Math.max(...sorted.map((c) => c.s + c.ring + c.talk));
  const shift = new Date(`${date}T00:00:00`).getDay() === 0 ? null : shiftOf(first);
  const gaps = [];
  if (shift) {
    const end = until == null ? shift.end : Math.max(shift.start, Math.min(shift.end, until));
    let free = shift.start;
    const push = (from, to) => {
      const net = to - from - overlap(from, to, ...LUNCH);
      if (to > from && net >= MIN_GAP) gaps.push({ from, to, net });
    };
    for (const c of sorted) {
      push(free, Math.min(c.s, end));
      free = Math.max(free, c.s + c.ring + c.talk);
    }
    push(free, end);
  }
  return { date, list: sorted, first, last, shift, gaps, idle: gaps.reduce((a, g) => a + g.net, 0), calls: sorted.length, talk: sorted.reduce((a, c) => a + c.talk, 0) };
}

/** Các hàng của biểu đồ: một người theo từng ngày trong tháng, hoặc cả nhóm trong một ngày. */
export function shiftRows(all, { code = null, month = '', date = '' } = {}) {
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
    ...dayStats(list, list[0].date, list[0].date === latest ? until : null),
  }));
  rows.sort(code ? (a, b) => b.date.localeCompare(a.date) : (a, b) => b.idle - a.idle);
  return { rows, months, dates, month: pickedMonth, date: pickedDate, latest, until };
}
