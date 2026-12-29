/**
 * Điểm Add-on thực đạt của Payment, Kship và HDDT/CKS (Sheet "Addon", mỗi loại một tab).
 * KPI trong Sheet tính đủ 5đ cho mỗi act; cột "Điểm ghi nhận" cho biết điểm thực tế (Payment mẫu mới: cột "success?"; Kship mẫu mới: cột "sc_points",
 * mô tả ở cột "reason"), phần thiếu được trừ khỏi Add-on.
 * Tháng của một act theo tháng của data (tab Data Txx) chứa retailer đó; chưa có data chi tiết thì tạm theo ngày chỉnh sửa / tương tác cuối.
 * Chỉ trừ điểm ở tháng có dữ liệu từ ít nhất 2 loại.
 */
export const FULL = 5;
const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();

export const TYPES = {
  payment: { label: 'Kích hoạt Payment', short: 'Payment', mark: 'sc impact thanh cong payment?', date: 'ngay chinh sua', key: 'activityid' },
  kship: { label: 'Giới thiệu Kship', short: 'Kship', mark: 'kship_status', date: 'last_interaction_time', key: 'ticket_no' },
  hddt: { label: 'Hướng dẫn HDDT/CKS', short: 'HDDT/CKS', mark: 'impact_hddt', date: 'modifiedtime', key: 'activityid' },
};

function monthOf(v) {
  const t = String(v ?? '').trim();
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t);
  if (m) return { ym: `${m[3]}-${m[2].padStart(2, '0')}`, iso: `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` };
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return m ? { ym: `${m[1]}-${m[2]}`, iso: t.slice(0, 10) } : { ym: '', iso: '' };
}

const STATUS_COL = { payment: 'sc impact thanh cong payment?', kship: 'kship_status', hddt: 'impact_hddt' };

/** Các tab của Sheet Addon (mỗi tab: mảng dòng) → danh sách act, mỗi act kèm điểm thực và điểm bị trừ. */
export function parseAddonScores(sets) {
  const out = [];
  const seen = new Map();   // khóa act -> vị trí trong out
  for (const rows of sets) {
    const head = (rows[0] ?? []).map(plain);
    // Tab Payment mẫu mới không còn cột "SC impact thành công payment?" và "Điểm ghi nhận": nhận ra bằng cột "success?".

    // Tab Kship mẫu mới không còn "kship_status": nhận ra bằng cột "sc_points" cùng cột add_on ghi Kship.
    const newKship = head.includes('sc_points') && head.includes('activityid') && rows.slice(1).some((r) => /kship/.test(plain(r[head.indexOf('add_on')])));
    const type = Object.keys(TYPES).find((t) => head.includes(TYPES[t].mark)) ?? (head.includes('success?') && head.includes('activityid') ? 'payment' : newKship ? 'kship' : undefined);
    if (!type) continue;
    const at = (n) => head.indexOf(plain(n));
    const byPoints = type === 'kship' && at('sc_points') >= 0;
    const col = { id: at(byPoints ? 'activityid' : TYPES[type].key), reason: byPoints ? at('reason') : -1, retailer: at('retailer_id'), who: at('last_name'), pts: at(byPoints ? 'sc_points' : 'Điểm ghi nhận'), date: at(TYPES[type].date), status: at(STATUS_COL[type]), success: at('success?'), cause: at('kship_nn_that_bai'), detail: at('kship_chitiet_that_bai'), digi: at('Số ngày có digi invoice trong 30D') >= 0 ? at('Số ngày có digi invoice trong 30D') : at('Số ngày active T30'), reg: at('Ngày đăng ký lần đầu') >= 0 ? at('Ngày đăng ký lần đầu') : at('min_merchant_regist_date'), einv: at('total_einvoice') };
    const bySuccess = col.pts < 0 && type === 'payment' && col.success >= 0;   // không có cột điểm: success = đủ 5đ, còn lại 0đ
    if (col.who < 0 || (col.pts < 0 && !bySuccess)) continue;
    for (const r of rows.slice(1)) {
      const who = String(r[col.who] ?? '').trim();
      const code = /^(\d+)\s*-/.exec(who)?.[1];
      if (!code) continue;
      const id = String(r[col.id] ?? '').trim();
      const k = `${type}:${id || `${code}:${r[col.retailer]}`}`;
      const raw = bySuccess ? (plain(r[col.success]) === 'success' ? FULL : 0) : Number(String(r[col.pts] ?? '').replace(',', '.'));
      const points = Number.isFinite(raw) ? Math.max(0, Math.min(FULL, raw)) : 0;
      const d = monthOf(r[col.date]);
      const act = {
        type, id, code, name: (who.split(' - ')[1] ?? who).trim(), retailer: String(r[col.retailer] ?? '').trim(),
        month: d.ym, date: d.iso, points, lost: FULL - points,
        ...(col.reason >= 0 ? { reason: String(r[col.reason] ?? '').trim() } : {}),
        status: String(r[col.status >= 0 ? col.status : col.success] ?? '').trim(), cause: String((col.cause >= 0 ? r[col.cause] : '') || (col.detail >= 0 ? r[col.detail] : '') || '').trim(),
        digi: col.digi >= 0 ? String(r[col.digi] ?? '').trim() : '', registered: col.reg >= 0 ? String(r[col.reg] ?? '').trim() : '', einvoice: col.einv >= 0 ? String(r[col.einv] ?? '').trim() : '',
      };
      // Một act chỉ tính một lần. Mẫu sc_points có thể có nhiều dòng cho một act (nhiều ticket): lấy dòng điểm cao nhất.
      const at0 = seen.get(k);
      if (at0 === undefined) { seen.set(k, out.length); out.push(act); }
      else if (byPoints && act.points > out[at0].points) out[at0] = act;
    }
  }
  return { rows: out };
}

const FLAGS = { payment: 'Kích hoạt payment thành công', kship: 'Giới thiệu Kship', hddt: 'Hướng dẫn KH HDDT/CKS thành công' };

/**
 * Act trong data chi tiết (tab Data Txx) được ghi Payment/Kship/HDDT nhưng retailer không có trong tab tương ứng của Sheet Addon
 * (báo cáo PBI thiếu): mặc định không đạt điểm, trừ đủ 5đ.
 */
export function findMissing(detailRows, data, ym) {
  const have = new Set((data?.rows ?? []).map((x) => `${x.type}|${x.code}|${x.retailer}`));
  const out = [];
  for (const r of detailRows ?? []) {
    if (r.month !== ym) continue;
    const m = /^(\d+)\s*-\s*([^-]+)/.exec(r.handler ?? '');
    if (!m) continue;
    const retailer = String(r.retailer ?? '').trim();
    for (const [type, flag] of Object.entries(FLAGS)) {
      if (!r.add?.includes(flag) || have.has(`${type}|${m[1]}|${retailer}`)) continue;
      out.push({ type, id: '', code: m[1], name: m[2].trim(), retailer, month: ym, date: r.created ?? '', points: 0, lost: FULL, missing: true, status: '', cause: '', digi: '', registered: '', einvoice: '' });
    }
  }
  return out;
}

const BY_DATA = ['payment', 'kship', 'hddt'];   // loại ghi nhận theo tháng của data, không theo ngày của ticket / act

/**
 * Payment, Kship, HDDT ghi nhận theo tháng của data: retailer thuộc data tháng 10 mà ticket/act tạo hoặc sửa ở tháng 11 thì vẫn tính KPI tháng 10.
 * Mỗi act có đánh dấu add-on trong data tháng đó lấy dòng Sheet Addon cùng loại, nhân sự và retailer (ưu tiên dòng sớm nhất từ ngày tạo data);
 * dòng của tháng này mà data tháng không có act tương ứng thì bỏ ra, để không trừ nhầm. Act không có dòng nào do findMissing xử lý.
 * Data tháng chưa tải thì giữ nguyên cách tính theo ngày.
 */
export function alignByData(detailRows, data, ym) {
  const own = (detailRows ?? []).filter((r) => r.month === ym);
  const raw = data?.rows ?? [];
  if (!own.length || new Set(raw.filter((x) => x.month === ym).map((x) => x.type)).size < 2) return data;
  const types = BY_DATA.filter((t) => own.some((r) => r.add?.includes(FLAGS[t])));   // data không có cột/đánh dấu thì không đủ cơ sở để chuyển tháng
  const used = new Set();
  const moved = [];
  for (const type of types) {
    const pool = new Map();
    for (const x of raw) if (x.type === type) {
      const k = `${x.code}|${x.retailer}`;
      if (!pool.has(k)) pool.set(k, []);
      pool.get(k).push(x);
    }
    for (const list of pool.values()) list.sort((a, b) => a.date.localeCompare(b.date));
    for (const r of [...own].sort((a, b) => String(a.created).localeCompare(String(b.created)))) {
      const code = /^(\d+)\s*-/.exec(r.handler ?? '')?.[1];
      if (!code || !r.add?.includes(FLAGS[type])) continue;
      const free = (pool.get(`${code}|${String(r.retailer ?? '').trim()}`) ?? []).filter((x) => !used.has(x));
      const hit = free.find((x) => x.date >= (r.created ?? '')) ?? free.at(-1);
      if (!hit) continue;
      used.add(hit);
      moved.push({ ...hit, month: ym });
    }
  }
  return { ...data, rows: [...raw.filter((x) => !(types.includes(x.type) && (x.month === ym || used.has(x)))), ...moved] };
}

const empty = () => ({ acts: 0, earned: 0, lost: 0, full: 0 });

/** Điểm theo nhân sự trong một tháng: { [mã]: { acts, earned, lost, byType, rows } } và các act không thuộc nhân sự nào. */
export function scoresForMonth(data, ym, knownCodes = null) {
  const people = new Map();
  const orphans = [];
  for (const x of data?.rows ?? []) {
    if (x.month !== ym) continue;
    if (knownCodes && !knownCodes.has(x.code)) { orphans.push(x); continue; }
    const p = people.get(x.code) ?? { code: x.code, name: x.name, ...empty(), byType: Object.fromEntries(Object.keys(TYPES).map((t) => [t, empty()])), rows: [] };
    for (const s of [p, p.byType[x.type]]) { s.acts += 1; s.earned += x.points; s.lost += x.lost; if (x.lost === 0) s.full += 1; }
    p.rows.push(x);
    people.set(x.code, p);
  }
  return { people, orphans };
}

/**
 * Trừ điểm không đạt khỏi Add-on, Điểm tổng (mỗi act add-on cũng được cộng 5đ vào đó) và KPI của từng nhân sự.
 * KPI = 70% tỉ lệ Điểm tổng + 30% tỉ lệ Add-on. Số gốc của Sheet giữ ở addonScore.sheetDone / sheetMain / sheetKpi.
 */
export function applyAddonScores(teams, data, ym, extra = []) {
  // Tháng chỉ có dữ liệu của một loại (ví dụ vài act HDDT cũ lọt sang tháng trước) là chưa đủ để trừ điểm.
  if (new Set((data?.rows ?? []).filter((x) => x.month === ym).map((x) => x.type)).size < 2) return { orphans: [] };
  const codes = new Set(teams.flatMap((t) => t.members.map((m) => m.code)));
  const { people, orphans } = scoresForMonth({ rows: [...data.rows, ...extra] }, ym, codes);
  for (const t of teams) for (const m of t.members) {
    const p = people.get(m.code);
    m.addonBase ??= { addon: m.addon, main: m.main, kpi: m.kpi };   // số gốc của Sheet KPI, để tính lại được nhiều lần (khi data chi tiết tải xong thì bổ sung act thiếu)
    const base = m.addonBase;
    if (!p || !base.addon) { m.addonScore = null; m.addon = base.addon; m.main = base.main; m.kpi = base.kpi; continue; }
    const before = base.addon.rate;
    const done = Math.max(0, (base.addon.done ?? 0) - p.lost);
    m.addonScore = { acts: p.acts, earned: p.earned, lost: p.lost, full: p.full, byType: p.byType, rows: p.rows, sheetDone: base.addon.done, sheetRate: before, sheetMain: base.main?.done, sheetKpi: base.kpi, missing: p.rows.filter((x) => x.missing).length };
    m.addon = { ...base.addon, done, missing: Math.max((base.addon.target ?? 0) - done, 0), rate: base.addon.target ? done / base.addon.target : 0 };
    const main = base.main;
    let mainDrop = 0;
    if (main?.target && typeof main.done === 'number') {
      const left = Math.max(0, main.done - p.lost);
      m.main = { ...main, done: left, missing: Math.max(main.target - left, 0), rate: left / main.target };
      mainDrop = (main.done - left) / main.target;
    } else m.main = main;
    m.kpi = typeof base.kpi === 'number' && typeof before === 'number' ? Math.max(0, base.kpi - 0.3 * (before - m.addon.rate) - 0.7 * mainDrop) : base.kpi;
  }
  return { orphans };
}
