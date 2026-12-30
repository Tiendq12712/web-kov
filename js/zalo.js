/**
 * Kết nối Zalo với khách: Sheet "Zalo và hotline" (mỗi dòng một retailer nhân sự đã kết bạn Zalo) đối chiếu với data nhân sự (tab Data Txx).
 * Impact = cột "KH SC tác động" của data nhân sự: sau cuộc liên hệ khách có chuyển biến SC ghi nhận được (dùng thêm tính năng, kích hoạt dịch vụ…).
 */
import { CONFIG } from './config.js';

const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();

/** Các tab của Sheet Zalo (mỗi tab: mảng dòng) → danh sách retailer đã được liên hệ qua Zalo. */
export function parseZalo(sets) {
  const out = [], seen = new Set();
  for (const rows of sets) {
    const head = (rows[0] ?? []).map(plain);
    const at = (...names) => head.findIndex((h) => names.some((n) => h.startsWith(n)));
    const col = { retailer: at('retailer'), name: at('ten gh', 'ten gian'), phone: at('sdt'), connect: at('tinh trang ket noi'), reply: at('tinh trang phan hoi'), date: at('ngay ket ban'), last: at('lan nhan gan nhat', 'ngay nhan gan nhat', 'nhan gan nhat'), note: at('ghi chu') };
    if (col.retailer < 0 || col.connect < 0) continue;
    const get = (r, i) => (i >= 0 ? String(r[i] ?? '').trim() : '');
    for (const r of rows.slice(1)) {
      const retailer = get(r, col.retailer);
      if (!/^\d+$/.test(retailer) || seen.has(retailer)) continue;
      seen.add(retailer);
      const connect = get(r, col.connect), reply = get(r, col.reply);
      out.push({ retailer, name: get(r, col.name), phone: get(r, col.phone), connect, reply, date: get(r, col.date), last: get(r, col.last), note: get(r, col.note), accepted: plain(connect).startsWith('dong y'), replied: plain(reply) === 'co phan hoi' });
    }
  }
  return out;
}

const secOf = (v) => { const m = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(String(v ?? '').trim()); return m ? (+m[1] * 3600 + +m[2] * 60 + +(m[3] ?? 0)) : null; };

const kpiCode = (code) => CONFIG.codeAlias[code] ?? code;

/** Giờ gọi "9:05" hoặc "09:05:30" → giây tính từ 0h; không đọc được → null. */
const clockOf = (v) => { const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(v ?? '').trim()); return m ? +m[1] * 3600 + +m[2] * 60 + +(m[3] ?? 0) : null; };

/** Tab hotline của Sheet Zalo: mỗi dòng một cuộc gọi đã kết nối (Ngày gọi, Giờ gọi, Thời gian đàm thoại, Khu vực, Loại mạng, Nhân sự);
 *  bảng nhỏ bên cạnh (Khu vực / Tổng cuộc gọi) là tổng số cuộc gọi vào, gồm cả cuộc không kết nối. Không đọc số điện thoại khách. */
export function parseHotline(sets) {
  const calls = [], totals = {};
  for (const rows of sets) {
    const head = (rows[0] ?? []).map(plain);
    const at = (name) => head.findIndex((h) => h.startsWith(name));
    const col = { date: at('ngay goi'), time: at('gio goi'), talk: at('thoi gian dam thoai'), region: at('khu vuc'), net: at('loai mang'), staff: at('nhan su'), total: at('tong cuoc goi') };
    if (col.date < 0 || col.talk < 0) continue;
    const sideRegion = head.findIndex((h, i) => h.startsWith('khu vuc') && i > col.region);   // cột Khu vực thứ hai: bảng tổng
    for (const r of rows.slice(1)) {
      const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(r[col.date] ?? '').trim()), talk = secOf(r[col.talk]);
      if (m && talk != null) calls.push({ day: `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, t: clockOf(r[col.time]), talk, region: String(r[col.region] ?? '').trim(), net: String(r[col.net] ?? '').trim(), code: kpiCode(/\((\d+)\)/.exec(String(r[col.staff] ?? ''))?.[1] ?? '') });
      const reg = sideRegion >= 0 ? String(r[sideRegion] ?? '').trim() : '', tot = Number(String(r[col.total] ?? '').replace(/[^\d]/g, ''));
      if (reg && col.total >= 0 && tot > 0) totals[reg] = tot;
    }
  }
  return { calls, totals };
}

/** Báo cáo hotline: tổng cuộc gọi (từ bảng tổng), kết nối thành công (các dòng có đàm thoại), tỉ lệ, tổng và trung bình đàm thoại; theo khu vực và theo ngày. */
export function hotlineStats({ calls, totals }) {
  const sum = (l) => l.reduce((a, c) => a + c.talk, 0);
  const block = (list, total) => ({ conn: list.length, total: total ?? null, rate: total ? list.length / total : null, talk: sum(list), avg: list.length ? sum(list) / list.length : null });
  const regions = [...new Set([...calls.map((c) => c.region).filter(Boolean), ...Object.keys(totals)])].sort();
  const byRegion = regions.map((region) => ({ region, ...block(calls.filter((c) => c.region === region), totals[region]) }));
  const known = regions.every((r) => totals[r] != null), allTotal = known && regions.length ? regions.reduce((a, r) => a + totals[r], 0) : null;
  const days = [...new Set(calls.map((c) => c.day))].sort();
  return {
    all: block(calls, allTotal), byRegion, byDay: days.map((day) => ({ day, ...block(calls.filter((c) => c.day === day), null) })),
    nets: [...new Set(calls.map((c) => c.net).filter(Boolean))].map((net) => ({ net, n: calls.filter((c) => c.net === net).length })),
    inconsistent: byRegion.filter((r) => r.total != null && r.total < r.conn).map((r) => r.region),
  };
}

/** Ngày dạng "d/m" hoặc "d/m/yyyy" → "yyyy-mm-dd"; thiếu năm thì lấy năm gần nhất mà ngày đó chưa vượt quá hôm nay. Không đọc được → ''. */
export function isoDay(value, today = new Date()) {
  const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?$/.exec(String(value ?? '').trim());
  if (!m) return '';
  const d = +m[1], mo = +m[2];
  let y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : today.getFullYear();
  if (!m[3] && new Date(y, mo - 1, d) > today) y -= 1;
  const date = new Date(y, mo - 1, d);
  return date.getMonth() === mo - 1 && date.getDate() === d ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '';
}

/** Các tháng có data (kết bạn hoặc cuộc gọi), mới nhất trước; 'none' (chưa ghi ngày kết bạn) xếp cuối. */
export function zaloMonths(zalo, today = new Date()) {
  const set = new Set([...zalo.map((z) => isoDay(z.date, today).slice(0, 7) || 'none'), ...(zalo.hotline?.calls ?? []).map((c) => c.day.slice(0, 7))]);
  return [...set].sort((a, b) => (a === 'none') - (b === 'none') || b.localeCompare(a));
}

/** Tháng đang xem: tháng đã chọn nếu còn trong data (hoặc 'all'), không thì tháng mới nhất. */
export const pickMonth = (zalo, picked, today = new Date()) => { const all = zaloMonths(zalo, today); return picked === 'all' || all.includes(picked) ? picked : all[0] ?? 'all'; };

const prevMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };

/** Chỉ số của từng nhân sự (theo người làm ca mới nhất của retailer): tỷ lệ đồng ý, phản hồi, impact, số kết bạn trung bình mỗi ngày có kết bạn. */
function staff(items) {
  return [...new Set(items.map((x) => x.code).filter(Boolean))].map((code) => {
    const mine = items.filter((x) => x.code === code);
    const accepted = mine.filter((x) => x.accepted).length, replied = mine.filter((x) => x.replied).length;
    const active = new Set(mine.map((x) => x.day).filter(Boolean)).size, dated = mine.filter((x) => x.day).length;
    return { code, name: /^\d+\s*-\s*([^-]+)/.exec(mine[0].job.handler)?.[1]?.trim() ?? code, accepted, replied, acceptRate: rate(accepted, mine.length), replyRate: rate(replied, mine.length), perDay: rate(dated, active), ...group(mine) };
  }).sort((a, b) => b.n - a.n);
}

/** Hàng "Trung bình" của bảng nhân sự: số lượng chia đều theo người; tỷ lệ tính trên tổng của cả nhóm. */
function average(people) {
  if (!people.length) return null;
  const sum = (key) => people.reduce((a, p) => a + p[key], 0);
  const n = sum('n'), done = sum('done'), accepted = sum('accepted'), replied = sum('replied'), impactDone = sum('impactDone');
  const days = people.map((p) => p.perDay).filter((v) => v != null);
  return {
    total: { n, done, accepted, replied, impactDone },
    n: n / people.length, done: done / people.length, impactDone: impactDone / people.length,
    perDay: rate(days.reduce((a, v) => a + v, 0), days.length),
    acceptRate: rate(accepted, n), replyRate: rate(replied, n), impactRate: rate(impactDone, done),
  };
}

/** Gom theo tháng kết bạn (mới nhất trước; retailer chưa ghi ngày gom cuối). `days`: số retailer kết bạn từng ngày, đủ mọi ngày trong tháng. */
function monthly(items) {
  const keys = [...new Set(items.map((x) => x.month))].sort((a, b) => (a === 'none') - (b === 'none') || b.localeCompare(a));
  return keys.map((month) => {
    const mine = items.filter((x) => x.month === month);
    const [y, m] = month.split('-').map(Number);
    const days = month === 'none' ? [] : Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => {
      const list = mine.filter((x) => Number(x.day.slice(8)) === i + 1);
      return { day: i + 1, n: list.length, replied: list.filter((x) => x.replied).length };
    });
    const active = days.filter((d) => d.n).length;
    return { month, accepted: mine.filter((x) => x.accepted).length, replied: mine.filter((x) => x.replied).length, days, active, perDay: active ? mine.length / active : null, ...group(mine) };
  });
}

const codeOf = (h) => /^(\d+)\s*-/.exec(h ?? '')?.[1] ?? '';
const rate = (a, b) => (b ? a / b : null);

/** Chỉ số của một nhóm retailer đã ghép với data nhân sự. */
function group(items) {
  const found = items.filter((x) => x.job), done = found.filter((x) => x.job.status === 'Đã làm');
  const conn = found.filter((x) => x.job.contact === 'Kết nối thành công');
  const impact = found.filter((x) => x.job.impact), impactDone = done.filter((x) => x.job.impact);
  return { n: items.length, found: found.length, done: done.length, conn: conn.length, impact: impact.length, impactDone: impactDone.length, impactRate: rate(impactDone.length, done.length), impactAll: rate(impact.length, found.length) };
}

/** Nguồn data của ca: ca chưa gán nguồn mà thuộc loại công việc T15 thì nguồn là T15. */
export const sourceOf = (job) => {
  if (!job) return '';
  const unset = !job.source || /^\(Chưa gán nguồn\)$/i.test(job.source);
  return unset && /\bT15\b/i.test(job.jobType ?? '') ? 'T15' : job.source;
};

/** Đối chiếu từng retailer của Zalo với data nhân sự: lấy ca mới nhất của retailer đó. */
export function analyzeZalo(zalo, detail, f = {}, today = new Date()) {
  const latest = new Map();
  const wanted = new Set(zalo.map((z) => z.retailer));
  for (const r of detail ?? []) {
    const id = String(r.retailer ?? '').trim();
    if (!wanted.has(id)) continue;
    const cur = latest.get(id);
    if (!cur || (r.createdTs ?? 0) > (cur.createdTs ?? 0)) latest.set(id, r);
  }
  const every = zalo.map((z) => ({ ...z, day: isoDay(z.date, today), month: isoDay(z.date, today).slice(0, 7) || 'none', lastDay: isoDay(z.last, today), job: latest.get(z.retailer) ?? null, source: sourceOf(latest.get(z.retailer)), product: latest.get(z.retailer)?.product ?? '', code: codeOf(latest.get(z.retailer)?.handler) }));
  const options = { persons: [...new Map(every.filter((x) => x.code).map((x) => [x.code, /^\d+\s*-\s*([^-]+)/.exec(x.job.handler)?.[1]?.trim() ?? x.code])).entries()].map(([code, name]) => ({ code, name })), products: [...new Set(every.map((x) => x.product).filter(Boolean))].sort(), sources: [...new Set(every.map((x) => x.source).filter(Boolean))].sort(), months: [...new Set(every.map((x) => x.month))].sort((a, b) => (a === 'none') - (b === 'none') || b.localeCompare(a)) };
  const q = plain(f.q ?? '');
  const keep = (x) => (!q || plain(x.name).includes(q) || x.retailer.includes(q)) && (!f.accept || f.accept === 'all' || (f.accept === 'yes') === x.accepted) && (!f.reply || f.reply === 'all' || (f.reply === 'yes') === x.replied)
    && (!f.person || f.person === 'all' || x.code === f.person) && (!f.product || f.product === 'all' || x.product === f.product) && (!f.source || f.source === 'all' || x.source === f.source)
    && (!f.impact || f.impact === 'all' || (f.impact === 'yes' ? Boolean(x.job?.impact) : Boolean(x.job) && !x.job.impact));
  const inMonth = (m) => every.filter((x) => m === 'all' || x.month === m);
  const month = f.month || 'all';
  const items = inMonth(month), shown = items.filter(keep);   // tháng áp cho mọi số liệu; các bộ lọc còn lại chỉ áp cho bảng từng retailer
  const by = (pred) => group(items.filter(pred));
  // Hai tình trạng kết bạn, mỗi tình trạng lại chia thành có / không phản hồi: bốn nhóm lá không giao nhau, cộng lại bằng tổng.
  const groups = [
    { key: 'all', level: 0, label: 'Tất cả retailer Zalo', ...by(() => true) },
    { key: 'acc', level: 1, label: 'Đồng ý kết bạn', ...by((x) => x.accepted) },
    { key: 'acc_rep', level: 2, leaf: true, label: 'Có phản hồi', ...by((x) => x.accepted && x.replied) },
    { key: 'acc_norep', level: 2, leaf: true, label: 'Không phản hồi', ...by((x) => x.accepted && !x.replied) },
    { key: 'noacc', level: 1, label: 'Chưa đồng ý kết bạn', ...by((x) => !x.accepted) },
    { key: 'noacc_rep', level: 2, leaf: true, label: 'Có phản hồi', ...by((x) => !x.accepted && x.replied) },
    { key: 'noacc_norep', level: 2, leaf: true, label: 'Không phản hồi', ...by((x) => !x.accepted && !x.replied) },
  ];
  const before = /^\d/.test(month) ? new Map(staff(inMonth(prevMonth(month))).map((p) => [p.code, p])) : new Map();
  const people = staff(items).map((p) => ({ ...p, prev: before.get(p.code) ?? null }));
  const avg = average(people), prevAvg = average([...before.values()]);
  const srcName = (x) => (x.job ? x.source || '(Chưa gán nguồn)' : 'Không có trong data');
  const sources = [...new Set(items.map(srcName))].map((source) => {
    const mine = items.filter((x) => srcName(x) === source);
    return { source, accepted: mine.filter((x) => x.accepted).length, replied: mine.filter((x) => x.replied).length, ...group(mine) };
  }).sort((a, b) => b.n - a.n);
  return { items, shown, groups, people, avg: avg && { ...avg, prev: prevAvg }, sources, months: monthly(every), options, total: items.length, missing: items.filter((x) => !x.job) };
}
