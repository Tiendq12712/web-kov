/**
 * Nhãn "Mới" trên menu. Admin chọn trong Thiết lập → Nhãn mới (tab "Nhãn mới" của Sheet cấu hình: Mục, Ngày, Ghi chú);
 * CONFIG.newTabs là giá trị ban đầu, dòng trong Sheet cùng mã mục sẽ thay thế (ngày trống = đã tắt).
 * Nhãn hiện 7 ngày; ai đã mở mục đó thì nhãn mất với riêng người đó (nhớ trên trình duyệt), đổi sang ngày mới thì hiện lại.
 */
import { CONFIG } from './config.js';
import { readTable, writeTable } from './sheetTable.js';

export const NEW_DAYS = 7;
const SEEN = 'kpi.newSeen';
const target = () => ({ url: CONFIG.configSheet, tab: CONFIG.tabs.newTags, columns: ['Mục', 'Ngày', 'Ghi chú'] });
let rows = [];   // các dòng đọc từ Sheet

export const applyRows = (list) => { rows = list.map(([id, date, note]) => ({ id: String(id ?? '').trim(), date: String(date ?? '').trim(), note: String(note ?? '').trim() })).filter((r) => r.id); };

/** { date, note } đang áp dụng cho một mục; chưa có thì null. */
export const tagOf = (id) => rows.find((r) => r.id === id) ?? CONFIG.newTabs?.[id] ?? null;

/** Còn trong hạn: từ ngày cập nhật đến hết ngày thứ 7. */
export function isNew(id, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tagOf(id)?.date ?? '');
  if (!m) return false;
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(+m[1], m[2] - 1, +m[3])) / 86400000);
  return days >= 0 && days < NEW_DAYS;
}

const seen = () => { try { return JSON.parse(localStorage.getItem(SEEN)) ?? {}; } catch { return {}; } };
/** Có cần hiện nhãn trên menu cho người này không. */
export const isFresh = (id, now = new Date()) => isNew(id, now) && seen()[id] !== tagOf(id).date;
export function markSeen(id, now = new Date()) {
  if (!isFresh(id, now)) return;
  try { localStorage.setItem(SEEN, JSON.stringify({ ...seen(), [id]: tagOf(id).date })); } catch { /* chế độ riêng tư: nhãn cứ hiện */ }
}

export async function loadTags() {
  applyRows(await readTable(target()));
  return rows;
}

export async function saveTags(list) {
  const previousLength = (await readTable(target())).length;
  await writeTable({ ...target(), rows: list.map((t) => [t.id, t.date, t.note]), previousLength });
  applyRows(list.map((t) => [t.id, t.date, t.note]));
}
