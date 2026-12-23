/**
 * Kết quả chấm call (Google Form → Sheet "Chấm call"): mỗi dòng là một cuộc gọi được chấm.
 * Các cột lỗi (Giai đoạn 1–4, Tương tác tổng thể, Các vấn đề khác) ghi lỗi dạng "Tên lỗi (-5%)", ô trống là không lỗi;
 * "Điểm cộng (+)" ghi dạng "… (+2%)". Điểm trừ của một call = tổng các mức trừ ghi trong call đó.
 * Ô ghi nhận xét mức đạt không kèm % (ví dụ "Đạt", "Tốt - Rất bám sát nhu cầu") là đánh giá tốt, không phải lỗi.
 * Cột "Đánh giá" là điểm người chấm cho call (0 = chưa đánh giá); "Số liên hệ" là số điện thoại khách (chỉ hiện dạng che bớt).
 */
import { tsOf } from './segment.js';

const sum = (list) => list.reduce((a, b) => a + b, 0);
const ratio = (a, b) => (b ? a / b : null);
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
/** Lỗi = mục có mức trừ âm. */
const isError = (e) => e.pct != null && e.pct < 0;
const isoOf = (ts) => (ts == null ? '' : new Date(ts).toISOString().slice(0, 10));

/** Tách các mục trong một ô: "Tên lỗi (-5%), Tên khác (-2%)" -> [{ text, pct }]; mục không kèm % (nhận xét mức đạt) có pct = null. */
export function parseItems(cell) {
  const text = String(cell ?? '').trim();
  if (!text) return [];
  // Kiểu ghi "-1%: Tên lỗi" (mức trừ đứng trước, mỗi lỗi một dòng)
  const lead = [...text.matchAll(/(?:^|\n)\s*([+-])\s*(\d+(?:[.,]\d+)?)\s*%\s*[:：]\s*([^\n]+)/g)].map((m) => ({ text: m[3].trim(), pct: Number(`${m[1]}${m[2].replace(',', '.')}`) }));
  if (lead.length) return lead;
  const found = [...text.matchAll(/([^,;\n]+?)\s*\(\s*([+-]?\d+(?:[.,]\d+)?)\s*%\s*\)/g)].map((m) => ({ text: m[1].trim(), pct: Number(m[2].replace(',', '.')) }));
  return found.length ? found : [{ text, pct: null }];
}

/** "8618 - Mai Thị Hương - Customer Sucess" -> { code, name }. */
export function parsePerson(cell) {
  const t = String(cell ?? '').trim();
  const m = /^(\d+)\s*-\s*([^-]+?)(?:\s*-.*)?$/.exec(t);
  return m ? { code: m[1], name: m[2].trim() } : { code: '', name: t };
}

/** Chuyển bảng giá trị thô của một tab thành các dòng chấm call; tab không có cột "Nhân sự" và "Activity ID" thì bỏ qua (trả về []). */
export function parseCallScores(rows) {
  const head = (rows[0] ?? []).map(norm);
  const at = (test) => head.findIndex(test);
  const col = {
    ts: at((h) => h === 'timestamp' || h.startsWith('dau thoi gian')), person: at((h) => h === 'nhan su'), retailer: at((h) => h === 'retailer id'),
    act: at((h) => h.startsWith('thoi gian tao activity')), activityId: at((h) => h === 'activity id'), bonus: at((h) => h.startsWith('diem cong')),
    note: at((h) => h.startsWith('nhan xet')), feedback: at((h) => h === 'gop y'), type: at((h) => h === 'loai danh gia'),
  };
  col.score = at((h) => h === 'danh gia'); col.phone = at((h) => h === 'so lien he');
  if (col.person < 0 || (col.act < 0 && col.ts < 0)) return [];   // không phải bảng chấm call
  // Cột lỗi: Giai đoạn…, Tương tác tổng thể, Các vấn đề khác…
  const cats = head.map((h, i) => ({ i, label: String(rows[0][i]).trim() })).filter(({ i }) => /^giai doan|^tuong tac tong the|^cac van de khac/.test(head[i]));
  return rows.slice(1).filter((r) => String(r[col.person] ?? '').trim()).map((r) => {
    const who = parsePerson(r[col.person]), scoredTs = tsOf(r[col.ts]), actTs = tsOf(r[col.act]);
    const ts = actTs ?? scoredTs;   // mốc thời gian của call = "Thời gian tạo Activity" (thiếu thì dùng thời điểm chấm)
    const items = cats.flatMap(({ i, label }) => parseItems(r[i]).map((x) => ({ ...x, cat: label })));
    const errors = items.filter(isError), ratings = items.filter((x) => !isError(x));   // lỗi = có mức trừ âm; còn lại là đánh giá mức đạt
    const bonus = parseItems(r[col.bonus]);
    const rec = {
      ts, month: isoOf(ts).slice(0, 7), date: isoOf(ts), scoredDate: isoOf(scoredTs), code: who.code, name: who.name, retailer: String(r[col.retailer] ?? '').trim(), activityId: String(r[col.activityId] ?? '').trim(),
      errors, ratings, penalty: sum(errors.map((e) => Math.abs(e.pct))), bonus, bonusPct: sum(bonus.map((b) => Math.max(b.pct ?? 0, 0))),
      score: Number(r[col.score]) > 0 ? Number(r[col.score]) : 0, phone: String(r[col.phone] ?? '').trim(),
      note: String(r[col.note] ?? '').trim(), feedback: String(r[col.feedback] ?? '').trim(), type: String(r[col.type] ?? '').trim(),
    };
    rec.quality = assess(rec);
    return rec;
  });
}


export function analyzeCallScores(rows, { month = 'all', code = null } = {}) {
  const scoped = rows.filter((r) => (month === 'all' || r.month === month) && (!code || r.code === code));
  const flagged = scoped.filter((r) => r.errors.length);
  const people = new Map();
  for (const r of scoped) {
    const p = people.get(r.code || r.name) ?? people.set(r.code || r.name, { code: r.code, name: r.name, calls: 0, withErr: 0, penalty: 0, bonus: 0, scored: 0, scoreSum: 0, urgent: 0, weak: 0 }).get(r.code || r.name);
    p.urgent += r.quality.level === 'urgent' ? 1 : 0; p.weak += r.quality.level === 'weak' ? 1 : 0;
    p.calls += 1; p.penalty += r.penalty; p.bonus += r.bonus.length ? 1 : 0;
    if (r.errors.length) p.withErr += 1;
    if (r.score) { p.scored += 1; p.scoreSum += r.score; }
  }
  const byPerson = [...people.values()].map((p) => ({ ...p, errRate: ratio(p.withErr, p.calls), avgPenalty: ratio(p.penalty, p.calls), avgScore: ratio(p.scoreSum, p.scored) })).sort((a, b) => (b.avgPenalty ?? 0) - (a.avgPenalty ?? 0) || b.calls - a.calls);
  const items = new Map(), cats = new Map();
  for (const r of scoped) for (const e of r.errors) {
    const k = `${e.cat}|${e.text}`, it = items.get(k) ?? items.set(k, { cat: e.cat, text: e.text, pct: e.pct, count: 0, penalty: 0, who: new Map() }).get(k);
    it.count += 1; it.penalty += Math.abs(e.pct);
    const w = it.who.get(r.code || r.name) ?? it.who.set(r.code || r.name, { code: r.code, name: r.name, n: 0 }).get(r.code || r.name); w.n += 1;
    const c = cats.get(e.cat) ?? cats.set(e.cat, { cat: e.cat, count: 0, penalty: 0, calls: new Set() }).get(e.cat);
    c.count += 1; c.penalty += Math.abs(e.pct); c.calls.add(r);
  }
  const byMonth = [...new Set(rows.filter((r) => !code || r.code === code).map((r) => r.month).filter(Boolean))].sort().map((m) => {
    const list = rows.filter((r) => r.month === m && (!code || r.code === code)), bad = list.filter((r) => r.errors.length), sc = list.filter((r) => r.score);
    return { month: m, calls: list.length, withErr: bad.length, errRate: ratio(bad.length, list.length), avgPenalty: ratio(sum(list.map((r) => r.penalty)), list.length), avgScore: ratio(sum(sc.map((r) => r.score)), sc.length), scored: sc.length };
  });
  return {
    total: scoped.length, withErr: flagged.length, errRate: ratio(flagged.length, scoped.length), perfect: scoped.length - flagged.length, scored: scoped.filter((r) => r.score).length, avgScore: ratio(sum(scoped.map((r) => r.score)), scoped.filter((r) => r.score).length), scoreDist: [1, 2, 3, 4, 5].map((v) => ({ score: v, count: scoped.filter((r) => r.score === v).length })),
    penalty: sum(scoped.map((r) => r.penalty)), avgPenalty: ratio(sum(scoped.map((r) => r.penalty)), scoped.length), bonusCalls: scoped.filter((r) => r.bonus.length).length,
    quality: Object.fromEntries(Object.keys(QUALITY).map((k) => [k, scoped.filter((r) => r.quality.level === k).length])),
    people: byPerson, cats: [...cats.values()].map((c) => ({ cat: c.cat, count: c.count, penalty: c.penalty, calls: c.calls.size })).sort((a, b) => b.count - a.count),
    items: [...items.values()].map((i) => ({ ...i, rate: ratio(i.count, scoped.length), who: [...i.who.values()].sort((x, y) => y.n - x.n) })).sort((a, b) => b.count - a.count || b.penalty - a.penalty), byMonth,
    list: [...scoped].sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0)), months: [...new Set(rows.map((r) => r.month).filter(Boolean))].sort(),
  };
}

/* ---------- Trình bày nhận xét dài ---------- */
const plain = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
const NEG = /thieu|vi pham|bao bien|can (thay doi|luu y|rut kinh nghiem)|diem can|chua |khong (ghi|luu|nhay)|sai|nen |lap lai|anh huong/;
const POS = /\btot\b|chuan|dat\b|day du|kheo|thanh cong|dung |ghi nhan tot|lien ket boi canh tot/;

/** Làm sạch ký tự thừa trong nhận xét (số trích dẫn [5], dấu ** của markdown, "&;"). */
export const cleanNote = (text) => String(text ?? '').replace(/\[\d+\]/g, '').replace(/\*+/g, '').replace(/&;/g, '&').replace(/[ \t]{2,}/g, ' ').trim();

/**
 * Tách nhận xét thành các ý để dễ đọc: dòng đầu không gạch đầu dòng là phần mở đầu; mỗi dòng "- Nhãn: nội dung" là một ý có nhãn.
 * Trả về [{ label, text, tone: 'pos' | 'neg' | '' , intro }].
 */
export function noteBlocks(text) {
  return cleanNote(text).split(/\n+/).map((l) => l.trim()).filter(Boolean).map((line) => {
    const bullet = /^[-•]\s*/.test(line), body = line.replace(/^[-•]\s*/, '');
    const m = /^([^:：]{3,70}?):\s+(.+)$/s.exec(body);
    const label = m && bullet ? m[1].trim() : '', rest = label ? m[2].trim() : body;
    const raw = (label || rest.slice(0, 80)).toLowerCase(), key = plain(raw);
    return { intro: !bullet, label, text: rest, tone: NEG.test(key) || /lỗi/.test(raw) ? 'neg' : POS.test(key) ? 'pos' : '' };   // "lỗi" xét trên chữ có dấu để không nhầm với "lời"
  });
}

/* ---------- Xếp loại chất lượng từng call ---------- */
export const QUALITY = {
  urgent: { label: 'Cần chấn chỉnh ngay', tone: 'bad', order: 0 },
  weak: { label: 'Chưa tốt', tone: 'warn', order: 1 },
  none: { label: 'Chưa đánh giá', tone: '', order: 2 },
  good: { label: 'Tốt', tone: 'good', order: 3 },
};
// Từ khóa trong nhận xét/góp ý của người chấm (chữ không dấu).
const SEVERE = /\b(vi pham|bao bien|loi ung xu|ung xu|thieu ton trong|thieu thau hieu|that thoat|rut kinh nghiem sau sac|tu van sai|cam ket sai|gia dien|khong chap nhan|anh huong rat xau|can thay doi)\b/;
const IMPROVE = /\bnen\b|can luu y|diem can|chua |thieu |khong ghi|luyen tap|rut kinh nghiem|sai\b|chua ro|chua muot/;

/**
 * Xếp loại một call:
 *  - Cần chấn chỉnh ngay: điểm đánh giá 1-2, hoặc tổng điểm trừ từ 5% trở lên, hoặc nhận xét/góp ý nêu lỗi nghiêm trọng (vi phạm ứng xử, bao biện, tư vấn sai…).
 *  - Chưa tốt: điểm đánh giá 3, hoặc có lỗi bị trừ điểm, hoặc nhận xét/góp ý có điểm cần cải thiện.
 *  - Tốt: điểm đánh giá từ 4, hoặc không lỗi và không có điểm cần cải thiện.
 *  - Chưa đánh giá: không điểm, không lỗi, không nhận xét/góp ý.
 * Trả về { level, reasons: [lý do ngắn] }.
 */
export function assess(r) {
  const text = plain(`${r.note} ${r.feedback}`), reasons = [];
  const severeText = SEVERE.test(text), improveText = IMPROVE.test(text);
  const negBlocks = noteBlocks(r.note).filter((b) => b.tone === 'neg').length;
  if (r.score && r.score <= 2) reasons.push(`Điểm đánh giá ${r.score}/5`);
  else if (r.score === 3) reasons.push('Điểm đánh giá 3/5');
  if (r.penalty >= 5) reasons.push(`Bị trừ ${r.penalty}%`);
  else if (r.penalty > 0) reasons.push(`Bị trừ ${r.penalty}%`);
  if (severeText) reasons.push('Nhận xét nêu lỗi nghiêm trọng');
  else if (improveText || negBlocks) reasons.push('Có điểm cần cải thiện');
  let level;
  if ((r.score && r.score <= 2) || r.penalty >= 5 || severeText) level = 'urgent';
  else if (r.score >= 4 && r.penalty === 0) level = 'good';   // điểm cao, không bị trừ: ghi chú "cần lưu ý" chỉ là góp ý thêm
  else if (r.score === 3 || r.penalty > 0 || improveText || negBlocks) level = 'weak';
  else if (r.score >= 4 || r.note || r.feedback || r.ratings.length || r.bonus.length) level = 'good';
  else level = 'none';
  if (level === 'good' && r.score >= 4) reasons.push(`Điểm đánh giá ${r.score}/5`);
  return { level, reasons };
}

/* ---------- Vấn đề team hay gặp (nhóm theo nội dung nhận xét, góp ý và lỗi bị trừ điểm) ---------- */
/** Mỗi nhóm: nhận ra bằng từ khóa trên chữ không dấu, kèm hướng xử lý gợi ý cho quản lý/coach. */
export const PROBLEMS = [
  { id: 'intro', label: 'Chưa giới thiệu tên bản thân, chưa gọi tên KH, lời chào chưa rõ', test: /(chua|thieu|nen|nho)[^.\n]{0,40}(gioi thieu (ten|thong tin ban than)|goi ten kh|bao ten)|bao ten ban than hoi nho|loi chao[^.\n]{0,40}chua|chua (thuc su )?ro rang|chuan hoa cau chao|xac thuc ten kh|cuoc (2|hai)[^.\n]{0,30}gioi thieu/, advice: 'Chuẩn hóa câu chào đầu cuộc gọi, kể cả cuộc gọi lần 2, và nhắc gọi tên KH ngay đầu cuộc. Luyện chào theo kịch bản trong buổi họp đầu tuần.' },
  { id: 'verify', label: 'Xác thực / cập nhật thông tin KH thiếu hoặc sai (địa chỉ, họ tên đại diện, phần cứng)', test: /chua (xac thuc|sua|cap nhat)[^.\n]{0,50}(dia chi|ten|ho ten|phuong|ndd|kh)|xac thuc sai|sua lai thong tin|chua xac thuc|xem truoc ten va (gh|dia chi)|thong tin (phuong|dia chi)|sua lai slg|ghi nhan sai/, advice: 'Cho SC xem trước hợp đồng trước khi gọi, xác thực lần lượt họ tên người đại diện, địa chỉ, phần cứng rồi cập nhật ngay vào act. Quản lý rà ngẫu nhiên 5 act/người/tuần.' },
  { id: 'note', label: 'Ghi note, mô tả, số lượng cuộc gọi trong act thiếu hoặc sơ sài', test: /(chua|khong|thieu|sua)[^.\n]{0,40}(note|ghi chu|mo ta|ticket|slg cuoc goi|ghi nhan)|note[^.\n]{0,30}(chua chinh xac|so dien thoai)|so sai\/thieu|so dien thoai kh cho vao mo ta/, advice: 'Dùng mẫu note cố định: kết quả cuộc gọi, số ticket, số liên hệ phụ, lịch hẹn. Nhắc ghi note ngay sau cuộc gọi, không để dồn cuối ngày.' },
  { id: 'recall', label: 'Liên hệ lại sai giờ, sai ngày hẹn hoặc chưa gọi lại số chính / chưa báo sales', test: /goi (lai )?(dung|vao) (ngay|gio)|goi gio (nghi )?trua|gio nghi trua|khung gio (nay|trua)|knm[^.\n]{0,20}(ko|khong) bao sale|khong bao sale|ko chuyen sales|chua goi lai cho so chinh|goi lai 1 cuoc|chua goi lai|khong chuyen sale/, advice: 'Đặt nhắc hẹn theo đúng giờ KH đã chọn, ghi khung giờ không nghe máy vào note. Cuộc gọi KNM phải ghi rõ đã báo sales hay chưa.' },
  { id: 'dump', label: 'Giới thiệu tính năng dồn dập, máy móc, không bám nhu cầu KH', test: /don dap|may moc|liet ke|ke khai|bi khop|chua biet khai thac|tu van (qua nhieu|toi \d tinh nang)|chi mang tinh chat gioi thieu|ngat nghi de lang nghe|chua mang tinh chat huong dan|thieu nhay ben/, advice: 'Mỗi cuộc chỉ giới thiệu 1-2 tính năng sát ngành của KH. Hỏi vấn đề đang gặp trước, ngắt nghỉ để nghe phản hồi. Khi KH đang vướng việc, xử lý xong rồi mới tư vấn thêm.' },
  { id: 'missed', label: 'Bỏ lỡ cơ hội: chấp nhận từ chối ngay, chưa đề xuất hỗ trợ hoặc xin liên hệ người dùng', test: /chua (ki|kip|chu dong)[^.\n]{0,60}(gioi thieu|de xuat|xin|goi y|huong dan|khai thac)|chap nhan ngay|chi dung lai o muc|bo lo|(khong|chua) (xin|chu dong xin)[^.\n]{0,40}(so|zalo|thong tin)|chua tu van|chua chu dong|chua tao them duoc|nen chu dong|nen goi mo|nen khoi goi|chu dong huong dan/, advice: 'Khi KH từ chối, hỏi thêm lý do và nêu lợi ích hoặc rủi ro cụ thể trước khi dừng. Khi KH nhờ người khác, xin số hoặc Zalo của người đó và hẹn lịch hỗ trợ. Coach/SM nên mô phỏng lại các tình huống từ chối.' },
  { id: 'fluent', label: 'Giao tiếp lúng túng, ngập ngừng, lặp lại câu hỏi hoặc diễn đạt chưa mượt', test: /lung tung|ngap ngung|chua (muot|troi chay)|dien dat chua|lap lai (cau|may moc)|bi lap lai|con (hoi )?lung tung|chua biet cach phan hoi|ngai trao doi/, advice: 'Đọc lại kịch bản và luyện câu hỏi gợi mở, tham khảo cách xử lý từ chối với coach/SM. Cho nghe lại call tốt của đồng đội làm mẫu. Chuẩn bị tên và địa chỉ KH trước khi gọi để không ngập ngừng.' },
  { id: 'attitude', label: 'Ứng xử: bao biện, thiếu đồng cảm, chưa xin lỗi hoặc xoa dịu KH', test: /bao bien|thieu (thau hieu|dong cam|ton trong)|dong cam|phan tran|xoa diu|xin loi chan thanh|vi pham quy dinh ung xu|loi ung xu/, advice: 'Gặp KH phàn nàn: xin lỗi, đồng cảm trước rồi mới nêu giải pháp, không giải thích nội bộ hay bao biện. Với call vi phạm ứng xử, quản lý trao đổi riêng và nghe lại cùng nhân sự.' },
  { id: 'tech', label: 'Hướng dẫn kỹ thuật còn máy móc, chưa chi tiết với KH lớn tuổi / không rành máy', test: /anydesk[^.\n]{0,60}(lung tung|may moc)|khach lon tuoi|chua chi tiet|can chu dong huong dan|chu dong ultraviewer|mo ta chi tiet de hieu|huong dan (tim|khach)[^.\n]{0,40}(may moc|lung tung)/, advice: 'Mô tả thao tác bằng hình ảnh dễ nhận (ví dụ dãy số màu đỏ trong AnyDesk), chủ động kết nối từ xa kiểm tra giúp KH, và gửi hướng dẫn qua Zalo sau cuộc gọi.' },
];

/**
 * Thống kê vấn đề team hay gặp. Mỗi call tính một lần cho mỗi nhóm; nhận ra theo từ khóa trong cột Nhận xét, Góp ý và tên lỗi bị trừ điểm.
 * Trả về [{ id, label, advice, count, share, people: [{ code, name, n }], examples: [{ date, name, text }] }] xếp theo số call giảm dần (bỏ nhóm không có call).
 */
export function analyzeProblems(list) {
  const total = list.length;
  const hit = new Map(PROBLEMS.map((p) => [p.id, []]));
  for (const r of list) {
    const text = plain(`${r.note}\n${r.feedback}\n${r.errors.map((e) => e.text).join('\n')}`);
    if (!text.trim()) continue;
    for (const p of PROBLEMS) if (p.test.test(text)) hit.get(p.id).push(r);
  }
  return PROBLEMS.map((p) => {
    const calls = hit.get(p.id), who = new Map();
    for (const r of calls) { const w = who.get(r.code || r.name) ?? who.set(r.code || r.name, { code: r.code, name: r.name, n: 0 }).get(r.code || r.name); w.n += 1; }
    const examples = [...calls].sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0)).slice(0, 2).map((r) => ({ date: r.date, name: r.name, text: cleanNote(r.feedback || r.note).slice(0, 160) }));
    return { id: p.id, label: p.label, advice: p.advice, count: calls.length, share: ratio(calls.length, total), people: [...who.values()].sort((a, b) => b.n - a.n), examples };
  }).filter((p) => p.count).sort((a, b) => b.count - a.count);
}
