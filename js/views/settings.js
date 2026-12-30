import { stampNow } from '../audit.js';
import { html } from '../dom.js';
import { badge } from './components.js';
import { lineChart, chartCard } from './charts.js';
import { visitStats } from '../visits.js';
import { ROLES, GENDERS, canManage } from '../directory.js';
import { monthLabel } from '../format.js';
import { DATE_MODES, modeOf, resolveRange } from '../crm.js';

const SECTIONS = [['accounts', 'Tài khoản'], ['links', 'Cấu hình'], ['crm', 'Đồng bộ CRM'], ['call', 'Xuất Call'], ['atc', 'Hủy ATC'], ['assign', 'Chuyển người xử lý'], ['lookup', 'Tra Retailer ID'], ['audit', 'Nhật ký'], ['visits', 'Truy cập'], ['news', 'Nhãn mới']];
const SERVER_COMMAND = '~/Downloads/Tool_KiotViet_CRM_MacOS/venv/bin/python3 server.py 8080';
const short = (text, n = 40) => (text.length > n ? `${text.slice(0, n)}…` : text);
const ROLE_TONE = { admin: 'good', manager: 'warn', member: 'neutral' };

const notice = (ui) => (ui.error ? html`<p class="notice" role="alert">${ui.error}</p>` : '');
const link = (act, key, label, danger = false) =>
  html`<button class="link-btn ${danger ? 'link-btn--danger' : ''}" type="button" data-act="${act}" data-key="${key}">${label}</button>`;

/* ---------- Tài khoản ---------- */
const roleOptions = (actor, selected) => Object.entries(ROLES)
  .filter(([role]) => canManage(actor, role))
  .map(([role, r]) => html`<option value="${role}" ${role === selected ? 'selected' : ''}>${r.label}</option>`);

const accountForm = (ui, account) => html`
  <form class="task-form" data-sform="account" data-key="${account?.email ?? ''}">
    <input name="email" type="email" required placeholder="ten@kiotviet.com" value="${account?.email ?? ''}" aria-label="Email" autocomplete="off">
    <input name="name" maxlength="80" placeholder="Tên / biệt danh nhân sự" value="${account?.name ?? ''}" aria-label="Tên hoặc biệt danh" autocomplete="off">
    <input name="code" inputmode="numeric" pattern="[0-9]*" maxlength="10" placeholder="Đầu số (vd 8407)" value="${account?.code ?? ''}" aria-label="Đầu số" autocomplete="off">
    <select name="gender" class="select" aria-label="Giới tính"><option value="">Giới tính</option>${GENDERS.map((g) => html`<option value="${g}" ${g === account?.gender ? 'selected' : ''}>${g}</option>`)}</select>
    <select name="role" class="select" aria-label="Phân quyền">${roleOptions(ui.me.role, account?.role ?? 'member')}</select>
    <button class="btn" type="submit" ${ui.busy ? 'disabled' : ''}>${account ? 'Lưu' : 'Thêm'}</button>
    ${account ? html`<button class="btn btn--ghost" type="button" data-act="cancel">Hủy</button>` : ''}
  </form>`;

const accountRow = (a, i, ui) => {
  if (ui.editing?.kind === 'account' && ui.editing.key === a.email) {
    return html`<tr><td colspan="8">${accountForm(ui, a)}</td></tr>`;
  }
  const editable = canManage(ui.me.role, a.role);
  return html`<tr class="static">
    <td class="num">${i + 1}</td><td>${a.email}</td><td>${a.name || html`<span class="muted">—</span>`}</td><td>${a.gender || html`<span class="muted">—</span>`}</td><td class="num">${a.code || html`<span class="muted">—</span>`}</td>
    <td>${badge(ROLE_TONE[a.role], ROLES[a.role].label)}</td>
    <td>${a.note || ROLES[a.role].note}</td>
    <td class="right">${editable
      ? html`${link('account-edit', a.email, 'Sửa')}${link('account-delete', a.email, 'Xóa', true)}`
      : html`<span class="muted" title="${a.role === 'admin' ? 'Admin cố định, không thay đổi được' : 'Bạn không có quyền sửa tài khoản này'}">🔒 Cố định</span>`}</td></tr>`;
};

const ACCESS_CELL = {
  ok: html`<span class="badge badge--good">Có quyền</span>`, low: html`<span class="badge badge--warn">Cần quyền Chỉnh sửa</span>`,
  group: html`<span class="badge badge--neutral" title="Có nhóm được chia sẻ, không biết email có trong nhóm không">Qua nhóm?</span>`,
  missing: html`<span class="badge badge--bad">Chưa chia sẻ</span>`, unknown: html`<span class="muted">Không kiểm tra được</span>`,
};

/** Admin: nút kiểm tra quyền Sheet và kết quả (email nào thiếu quyền ở Sheet nào). */
const accessCard = (ui) => {
  const a = ui.access;
  const r = a.result;
  const needFix = r ? r.problems.map((p) => p.email) : [];
  return html`
    <section class="card">
      <div class="card__head"><h3 class="card__title">Kiểm tra quyền Sheet</h3>
        <button class="btn" type="button" data-act="access-check" ${a.loading ? 'disabled' : ''}>${a.loading ? 'Đang kiểm tra…' : 'Kiểm tra ngay'}</button></div>
      <p class="muted">Xem email nào trong danh sách tài khoản <strong>chưa được chia sẻ</strong> các Google Sheet báo cáo (KPI, Năng suất, PBI, Sheet cấu hình, Sheet chat). Cần là người có quyền Chỉnh sửa các Sheet đó; lần đầu Google sẽ hỏi quyền xem thông tin chia sẻ.</p>
      ${a.error ? html`<p class="notice" role="alert">${a.error}</p>` : ''}
      ${r ? html`
        ${r.sheets.filter((s) => s.error).map((s) => html`<p class="notice" role="alert">${s.label}: ${s.error}</p>`)}
        ${needFix.length ? html`<p class="notice" role="status"><strong>${needFix.length}</strong> tài khoản đang thiếu quyền.
          <button class="link-btn" type="button" data-act="access-copy" data-key="${needFix.join(',')}">Sao chép danh sách email</button>${a.copied ? ' ✓ Đã sao chép' : ''}</p>`
          : html`<p class="notice notice--good">Tất cả tài khoản đều có quyền với các Sheet đã kiểm tra.</p>`}
        <div class="table-wrap"><table class="sortable access-table">
          <thead><tr><th class="sticky-col">Tài khoản</th>${r.sheets.map((s) => html`<th title="${s.need === 'writer' ? 'Cần quyền Chỉnh sửa' : 'Cần quyền Xem'}">${s.label}</th>`)}</tr></thead>
          <tbody>${[...r.rows].sort((x, y) => Number(r.problems.includes(y)) - Number(r.problems.includes(x))).map((row) => html`<tr class="static">
            <td class="sticky-col"><span class="person"><strong>${row.name || row.email.split('@')[0]}</strong><small>${row.email}</small></span></td>
            ${r.sheets.map((s) => html`<td>${ACCESS_CELL[row.cells[s.key]]}</td>`)}</tr>`)}</tbody>
        </table></div>` : ''}
    </section>`;
};

const accountsSection = (ui) => html`
  <section class="card">
    <div class="card__head"><h3 class="card__title">Danh sách tài khoản (${ui.accounts.length})</h3></div>
    <p class="muted">Admin cố định, không sửa hoặc xóa được. Quản trị chỉ quản lý được Thành viên.</p>
    ${notice(ui)}
    ${accountForm(ui)}
    <div class="table-wrap"><table>
      <thead><tr><th>STT</th><th>Email</th><th>Tên/Biệt danh</th><th>Giới tính</th><th>Đầu số</th><th>Phân quyền</th><th>Mô tả quyền</th><th class="right">Thao tác</th></tr></thead>
      <tbody>${ui.accounts.map((a, i) => accountRow(a, i, ui))}</tbody></table></div>
  </section>
  ${ui.me.role === 'admin' ? accessCard(ui) : ''}`;

/* ---------- Cấu hình link báo cáo ---------- */
const linkForm = (ui, item, index) => html`
  <form class="task-form" data-sform="link" data-key="${index ?? ''}">
    <input name="info" required list="link-info" placeholder="Loại: KPI hoặc Năng suất" value="${item?.info ?? ''}" aria-label="Thông tin">
    <input name="id" required placeholder="Link hoặc ID Google Sheet" value="${item?.id ?? ''}" aria-label="ID link">
    <input name="tab" placeholder="Ghi chú tab (không bắt buộc)" value="${item?.tab ?? ''}" aria-label="Sheet">
    <button class="btn" type="submit" ${ui.busy ? 'disabled' : ''}>${item ? 'Lưu' : 'Thêm'}</button>
    ${item ? html`<button class="btn btn--ghost" type="button" data-act="cancel">Hủy</button>` : ''}
  </form>`;

const linkRow = (l, i, ui) => (ui.editing?.kind === 'link' && ui.editing.key === i
  ? html`<tr><td colspan="4">${linkForm(ui, l, i)}</td></tr>`
  : html`<tr class="static">
      <td><strong>${l.info}</strong></td>
      <td title="${l.id}">${short(l.id, 30)}</td><td>${l.tab || html`<span class="muted">—</span>`}</td>
      <td class="right">${link('link-edit', i, 'Sửa')}${link('link-delete', i, 'Xóa', true)}</td></tr>`);

const tabCell = (t) => (t ? t.tab : html`<span class="muted">—</span>`);
const monthsTable = (months = []) => html`
  <h4 class="subtitle">Các tháng web nhận được (${months.length})</h4>
  ${months.length ? html`<div class="table-wrap"><table>
    <thead><tr><th>Tháng</th><th>Tab KPI</th><th>Tab năng suất</th></tr></thead>
    <tbody>${months.map((m) => html`<tr class="static"><td><strong>${monthLabel(m.month)}</strong></td><td>${tabCell(m.kpi)}</td><td>${tabCell(m.productivity)}</td></tr>`)}</tbody>
  </table></div>` : html`<p class="muted">Chưa nhận được tháng nào. Kiểm tra link có tab tên dạng T10 và bạn có quyền xem Sheet.</p>`}`;

const linksSection = (ui) => html`
  <section class="card">
    <div class="card__head"><h3 class="card__title">Link báo cáo (${ui.links.length})</h3></div>
    <p class="muted">Mỗi dòng là một Google Sheet có <strong>tab theo từng tháng</strong> (ví dụ T9, T10). Ghi “Thông tin” là <strong>KPI</strong> hoặc <strong>Năng suất</strong>; web tự nhận các tab tháng và ghép tab cùng tên giữa hai Sheet.</p>
    ${notice(ui)}
    <datalist id="link-info"><option value="KPI "></option><option value="Năng suất "></option></datalist>
    ${linkForm(ui)}
    ${monthsTable(ui.months)}
    ${ui.links.length ? html`<div class="table-wrap"><table>
      <thead><tr><th>Thông tin</th><th>ID link</th><th>Sheet</th><th class="right">Thao tác</th></tr></thead>
      <tbody>${ui.links.map((l, i) => linkRow(l, i, ui))}</tbody></table></div>` : html`<p class="muted">Chưa có link nào.</p>`}
  </section>`;

/* ---------- Đồng bộ CRM ---------- */
const serverCard = (status, error) => (status
  ? html`
    <section class="card">
      <div class="card__head"><h3 class="card__title">Máy chủ tool CRM</h3>${status.ready ? badge('good', 'Sẵn sàng') : badge('bad', 'Chưa sẵn sàng')}</div>
      ${status.ready ? '' : html`<p class="notice">Chưa nạp được tool: ${status.error}</p>`}
      <dl class="kv"><dt>Tài khoản Google ghi Sheet</dt><dd>${status.serviceAccount ?? 'không tìm thấy credentials.json'}</dd></dl>
      <p class="muted">Mỗi Google Sheet đích cần được <strong>chia sẻ quyền chỉnh sửa</strong> cho tài khoản trên.</p>
    </section>`
  : html`
    <section class="card">
      <div class="card__head"><h3 class="card__title">Máy chủ tool CRM</h3>${badge('bad', 'Chưa kết nối')}</div>
      <p class="muted">Web cần máy chủ cục bộ để chạy tool CRM. Mở Terminal tại thư mục web-kov và chạy:</p>
      <pre class="code">${SERVER_COMMAND}</pre>
      <p class="muted">Rồi mở web bằng <strong>http://localhost:8080</strong>. ${error ? html`<br>Chi tiết: ${error}` : ''}</p>
    </section>`);

/** Ô nhập cookie dùng chung cho CRM và call-report; cookie chỉ nằm trong bộ nhớ máy chủ cục bộ. */
/** "Nhập lúc 09:15 (3 giờ trước)" từ mốc epoch giây do máy chủ cục bộ trả về; quá 8 giờ thì nhắc cookie đã cũ. */
const COOKIE_OLD_H = 8;
const cookieAge = (at) => {
  if (!at) return null;
  const hours = (Date.now() / 1000 - at) / 3600, clock = new Date(at * 1000).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const ago = hours < 1 ? `${Math.max(1, Math.round(hours * 60))} phút trước` : `${Math.round(hours * 10) / 10} giờ trước`;
  return { text: `Nhập lúc ${clock} (${ago})`, old: hours >= COOKIE_OLD_H };
};

/** Thông báo kết quả/lỗi của lượt chạy gần nhất (cookie hết hạn, thất bại, đã dừng, mất kết nối). */
const alertBox = (ui, scope) => {
  const a = ui.alert;
  if (!a || a.scope !== scope) return '';
  return html`<div class="alert alert--${a.tone}" role="alert"><div class="alert__body"><strong>${a.tone === 'good' ? '✅' : a.tone === 'warn' ? '⚠️' : '⛔'} ${a.title}</strong>
    ${a.text ? html`<p>${a.text}</p>` : ''}${a.hint ? html`<p class="alert__hint">${a.hint}</p>` : ''}</div>
    <div class="alert__actions">${a.cookie ? html`<button class="btn" type="button" data-act="focus-cookie">Nhập cookie mới</button>` : ''}<button class="btn btn--ghost" type="button" data-act="alert-close">Đóng</button></div></div>`;
};

const cookieCard = (status, { title, formName, clearAct, isSet, at, placeholder, help }) => html`
  <section class="card">
    <div class="card__head"><h3 class="card__title">${title}</h3>${isSet ? (cookieAge(at)?.old ? badge('warn', 'Đã cũ, nên nhập lại') : badge('good', 'Đã nhập')) : badge('warn', 'Chưa nhập')}</div>
    ${isSet && cookieAge(at) ? html`<p class="${cookieAge(at).old ? 'is-warn' : 'muted'}" role="status">${cookieAge(at).text}${cookieAge(at).old ? ` — cookie nhập hơn ${COOKIE_OLD_H} giờ có thể đã hết hiệu lực, nếu đồng bộ báo lỗi hãy lấy cookie mới.` : ''}</p>` : ''}
    <form class="inline-form" data-sform="${formName}">
      <input name="cookie" type="password" autocomplete="off" placeholder="${placeholder}" aria-label="${title}" ${status?.ready ? '' : 'disabled'}>
      <button class="btn" type="submit" ${status?.ready ? '' : 'disabled'}>Lưu</button>
      ${isSet ? html`<button class="btn btn--ghost" type="button" data-act="${clearAct}">Xóa</button>` : ''}
    </form>
    <p class="muted">${help} Cookie chỉ giữ trong bộ nhớ của máy chủ cục bộ, tắt máy chủ là mất.</p>
  </section>`;

const CRM_COOKIE = {
  title: 'Cookie đăng nhập CRM', formName: 'cookie', clearAct: 'cookie-clear', placeholder: 'Dán cookie CRM (KVCRM_PHPSESSID…)',
  help: 'Lấy bằng tiện ích Chrome “KV CRM Cookie Grabber” rồi dán vào đây.',
};
const CALL_COOKIE = {
  title: 'Cookie call-report', formName: 'call-cookie', clearAct: 'call-cookie-clear', placeholder: 'Dán giá trị cookie __Host-kv_sid của call-report.kiotviet.com',
  help: 'DevTools → Application → Cookies → call-report.kiotviet.com → __Host-kv_sid (hoặc dòng Cookie ở tab Network).',
};

const taskFields = (t = {}) => html`
  <input name="crm_url" required placeholder="Link bộ lọc CRM (https://kvcrm.kiotviet.vn/…)" value="${t.crm_url ?? ''}" aria-label="Link CRM">
  <input name="gsheet_url" required placeholder="Link Google Sheet đích" value="${t.gsheet_url ?? ''}" aria-label="Link Google Sheet">
  <input name="tab_name" placeholder="Tên tab đích (bỏ trống = tự động)" value="${t.tab_name ?? ''}" aria-label="Tab đích">
  <input name="description" maxlength="200" placeholder="Mô tả (ghi chú link này đồng bộ gì)" value="${t.description ?? ''}" aria-label="Mô tả">`;

const taskRow = (t, i, ui) => (ui.editing?.kind === 'task' && ui.editing.key === i
  ? html`<tr><td colspan="6"><form class="task-form" data-sform="task" data-key="${i}">${taskFields(t)}
      <button class="btn" type="submit">Lưu</button><button class="btn btn--ghost" type="button" data-act="cancel">Hủy</button></form></td></tr>`
  : html`<tr class="static">
      <td><input type="checkbox" data-task-toggle="${i}" ${t.enabled ? 'checked' : ''} aria-label="Bật tác vụ ${t.tab_name}"></td>
      <td><strong>${t.tab_name || 'tự động'}</strong></td>
      <td class="task-note" title="${t.description}">${t.description || html`<span class="muted">—</span>`}</td>
      <td title="${t.crm_url}">${short(t.crm_url)}</td><td title="${t.gsheet_url}">${short(t.gsheet_url)}</td>
      <td class="right">${link('task-edit', i, 'Sửa')}${link('task-delete', i, 'Xóa', true)}</td></tr>`);

const taskTable = (ui) => html`
  <section class="card">
    <div class="card__head"><h3 class="card__title">Tác vụ đồng bộ (${ui.tasks.length})</h3></div>
    ${notice(ui)}
    <form class="task-form" data-sform="task" data-key="">${taskFields()}<button class="btn" type="submit" ${ui.busy ? 'disabled' : ''}>Thêm</button></form>
    ${ui.tasks.length ? html`<div class="table-wrap"><table>
      <thead><tr><th>Bật</th><th>Tab đích</th><th>Mô tả</th><th>Link CRM</th><th>Link Google Sheet</th><th class="right">Thao tác</th></tr></thead>
      <tbody>${ui.tasks.map((t, i) => taskRow(t, i, ui))}</tbody></table></div>` : html`<p class="muted">Chưa có tác vụ nào.</p>`}
  </section>`;

/** Khung chạy + nhật ký dùng chung; `run` mô tả nút bấm của từng mục. */
const runCard = (ui, run) => {
  const { status, job } = ui;
  const running = Boolean(job && !job.finished);
  const can = Boolean(status?.ready && run.cookieSet && run.ready && !running);
  const progress = job?.total ? job.done / job.total : 0;
  return html`
    <section class="card">
      <div class="card__head"><h3 class="card__title">Chạy đồng bộ</h3>
        ${running ? badge('warn', 'Đang chạy') : job ? badge(job.ok === job.total ? 'good' : 'bad', `${job.ok}/${job.total} thành công`) : ''}</div>
      <div class="inline-form">
        <button class="btn" type="button" data-act="${run.act}" ${can ? '' : 'disabled'}>${run.label}</button>
        ${run.dryAct ? html`<button class="btn btn--ghost" type="button" data-act="${run.dryAct}" ${can || (status?.ready && run.cookieSet && !running && run.dryReady) ? '' : 'disabled'} title="Lấy dữ liệu để kiểm tra nhưng không ghi vào Google Sheet">Chạy thử (không ghi Sheet)</button>` : ''}
        ${running ? html`<button class="btn btn--ghost" type="button" data-act="crm-stop">Dừng</button>` : ''}
      </div>
      ${status?.ready && !run.cookieSet ? html`<p class="muted">${run.needCookie}</p>` : ''}
      ${running ? html`<p class="muted ${job.stalled ? 'is-stalled' : ''}" id="crm-elapsed" role="status">Đang chạy… bước lấy dữ liệu từ CRM thường mất 1–2 phút, vui lòng chờ và đừng bấm Dừng.</p>` : ''}
      <div class="bar" role="progressbar" aria-valuenow="${Math.round(progress * 100)}"><div class="bar__fill" id="crm-progress" style="width:${progress * 100}%"></div></div>
      <pre class="code log" id="crm-log" aria-live="polite">${job ? job.lines.join('\n') : 'Nhật ký sẽ hiện ở đây khi chạy.'}</pre>
    </section>`;
};

const crmSection = (ui) => html`${alertBox(ui, 'crm')}${serverCard(ui.status, ui.serverError)}${cookieCard(ui.status, { ...CRM_COOKIE, isSet: ui.status?.cookieSet, at: ui.status?.cookieAt })}${taskTable(ui)}${runCard(ui, {
  act: 'crm-run', label: `Chạy ${ui.tasks.filter((t) => t.enabled).length} tác vụ đã bật`, ready: ui.tasks.some((t) => t.enabled),
  cookieSet: ui.status?.cookieSet, needCookie: 'Cần nhập cookie CRM trước khi chạy.',
})}`;

/* ---------- Xuất Call (call-report.kiotviet.com) ---------- */
const fmtDate = (isoDate) => isoDate.split('-').reverse().join('/');

const callConfigCard = (ui) => {
  const mode = modeOf(ui.call);
  const range = resolveRange(ui.call);
  return html`
  <section class="card">
    <div class="card__head"><h3 class="card__title">Cấu hình xuất call</h3></div>
    ${notice(ui)}
    <form class="call-form" data-sform="call-config">
      <label class="field"><span>Danh sách agent (mỗi dòng một mã agent)</span>
        <textarea name="agents" rows="6" placeholder="Mỗi dòng một mã agent, ví dụ:&#10;8407&#10;8427" aria-label="Danh sách agent">${ui.call.agents}</textarea></label>
      <label class="field"><span>Tài khoản đăng nhập call-report (email) — bỏ trống để tự nhận</span>
        <input name="cuser" type="email" placeholder="ten@kiotviet.com" value="${ui.call.cuser}" autocomplete="off"></label>
      <label class="field"><span>Google Sheet đích (link)</span>
        <input name="gsheet_url" required placeholder="https://docs.google.com/spreadsheets/d/…" value="${ui.call.gsheet_url}"></label>
      <label class="field"><span>Tab đích (bỏ trống = tự động)</span>
        <input name="tab_name" placeholder="Tên tab sẽ dán dữ liệu vào" value="${ui.call.tab_name}"></label>
      <div class="field"><span>Thời gian xuất</span>
        <div class="date-row">
          <select name="date_mode" class="select" aria-label="Chế độ thời gian">${DATE_MODES.map((m) =>
            html`<option value="${m.id}" ${m.id === mode.id ? 'selected' : ''}>${m.label}</option>`)}</select>
          <input name="date_from" type="date" aria-label="Từ ngày" value="${ui.call.date_from}" ${mode.id === 'custom' ? '' : 'disabled'}>
          <input name="date_to" type="date" aria-label="Đến ngày" value="${ui.call.date_to}" ${mode.id === 'custom' ? '' : 'disabled'}>
        </div>
        <small class="muted">${range.error ? range.error : html`Sẽ xuất: <strong>${fmtDate(range.from)} → ${fmtDate(range.to)}</strong> (tính theo ngày bấm chạy).`}</small>
      </div>
      <button class="btn" type="submit" ${ui.busy ? 'disabled' : ''}>Lưu cấu hình</button>
    </form>
    <p class="muted">Cấu hình lưu trong tab “Cấu hình call” của Sheet cấu hình. Chia sẻ Google Sheet đích (quyền chỉnh sửa) cho tài khoản dịch vụ ở mục Đồng bộ CRM.</p>
  </section>`;
};

const callSection = (ui) => html`${alertBox(ui, 'call')}${serverCard(ui.status, ui.serverError)}${cookieCard(ui.status, { ...CALL_COOKIE, isSet: ui.status?.callCookieSet, at: ui.status?.callCookieAt })}${callConfigCard(ui)}${runCard(ui, {
  act: 'call-run', dryAct: 'call-dry-run', dryReady: Boolean(ui.call.agents && !resolveRange(ui.call).error), label: 'Xuất dữ liệu call', ready: Boolean(ui.call.agents && ui.call.gsheet_url && !resolveRange(ui.call).error),
  cookieSet: ui.status?.callCookieSet, needCookie: 'Cần nhập cookie call-report trước khi chạy.',
})}`;

/* ---------- Hủy ATC (KiotViet CRM, module CSKHSC) ---------- */
const atcCard = (ui) => {
  const a = ui.atc, ready = ui.status?.ready && ui.status?.atcReady, hasCookie = ui.status?.cookieSet;
  return html`
  <section class="card">
    <div class="card__head"><h3 class="card__title">Hủy ATC</h3></div>
    ${notice(ui)}
    ${ui.status?.ready && !ui.status?.atcReady ? html`<p class="notice" role="alert">Máy chủ chưa nạp được huy_atc.py: chép file vào thư mục tool CRM (~/Downloads/Tool_KiotViet_CRM_MacOS) rồi chạy lại máy chủ.</p>` : ''}
    <form class="call-form" data-sform="atc">
      <label class="field"><span>Mã ATC (mỗi dòng một mã, hoặc dán link CRM; tối đa 50)</span>
        <textarea name="ids" rows="5" placeholder="Mã ATC là số sau record= trên link ATC, ví dụ:&#10;88875043" aria-label="Mã ATC">${a.ids}</textarea></label>
      <label class="field"><span>Lý do hủy (ghi vào Mô tả và bình luận của ATC)</span>
        <input name="reason" value="${a.reason}" autocomplete="off" aria-label="Lý do hủy"></label>
      <div class="inline-form">
        <button class="btn" type="submit" ${ready && hasCookie && !ui.busy ? '' : 'disabled'} title="Đọc ATC và báo sẽ ghi gì, không thay đổi gì trên CRM">Chạy thử (không hủy)</button>
        <button class="btn btn--ghost" type="button" data-act="atc-cancel" ${ready && hasCookie && !ui.busy && a.checkedKey ? '' : 'disabled'} title="Chỉ bấm được sau khi chạy thử đúng danh sách và lý do này">Hủy thật</button>
      </div>
      ${ready && !hasCookie ? html`<p class="muted">Cần nhập cookie CRM ở trên trước.</p>` : ''}
    </form>
    <p class="muted">Luôn chạy thử trước: web kiểm tra từng ATC (chặn ATC đã “Đã làm”), hủy thật xong sẽ tải lại ATC để xác nhận trạng thái đã là Hủy. Mã ATC khác Retailer ID.</p>
    ${a.results.length ? html`
      <h4 class="section-title">${a.dry ? 'Kết quả chạy thử (chưa hủy gì)' : 'Kết quả hủy'}</h4>
      <div class="table-wrap"><table>
        <thead><tr><th>ATC</th><th>Kết quả</th><th>Chi tiết</th></tr></thead>
        <tbody>${a.results.map((r) => html`<tr><td class="num">${r.atc}</td><td>${r.ok ? badge('good', a.dry ? 'Hủy được' : 'Đã hủy') : badge('bad', 'Không được')}</td><td style="white-space:pre-wrap">${r.msg}</td></tr>`)}</tbody>
      </table></div>` : ''}
  </section>`;
};

/* ---------- Chuyển người xử lý của ATC theo Retailer ID ---------- */
const assignCard = (ui) => {
  const a = ui.assign, ready = ui.status?.ready && ui.status?.assignReady, hasCookie = ui.status?.cookieSet;
  return html`
  <section class="card">
    <div class="card__head"><h3 class="card__title">Chuyển người xử lý</h3></div>
    ${notice(ui)}
    ${ui.status?.ready && !ui.status?.assignReady ? html`<p class="notice" role="alert">Máy chủ chưa nạp được atc_assign.py: chép file vào thư mục tool CRM (~/Downloads/Tool_KiotViet_CRM_MacOS) rồi chạy lại máy chủ.</p>` : ''}
    <form class="call-form" data-sform="assign">
      <label class="field"><span>Danh sách Retailer ID (mỗi dòng một ID hoặc cách nhau bằng dấu phẩy; tối đa 30)</span>
        <textarea name="retailers" rows="6" placeholder="501232008&#10;500647939" aria-label="Danh sách Retailer ID">${a.retailers}</textarea></label>
      <label class="field"><span>Chuyển cho: ID CRM của người nhận kèm tiền tố, ví dụ id:12147 (ID này dùng được cho cả nhóm). Có thể nhập mã đầu số (8201) hoặc tên nhóm khi tool đọc được danh bạ đầy đủ của CRM (bấm Kiểm tra tìm kiếm để biết)</span>
        <input name="to" value="${a.to}" autocomplete="off" aria-label="Người nhận"></label>
      <label class="check"><input type="checkbox" name="include_done" ${a.includeDone ? 'checked' : ''}> Chuyển cả ATC đã “Đã làm” hoặc “Hủy” (mặc định chỉ chuyển ATC chưa hoàn tất)</label>
      <div class="inline-form">
        <button class="btn" type="submit" ${ready && hasCookie && !ui.busy ? '' : 'disabled'} title="Tìm ATC của từng Retailer ID và báo sẽ chuyển từ ai sang ai, không thay đổi gì trên CRM">Chạy thử (không chuyển)</button>
        <button class="btn btn--ghost" type="button" data-act="assign-diag" ${ready && hasCookie && !ui.busy ? '' : 'disabled'} title="Chỉ thử tìm ATC của Retailer ID đầu tiên và cho biết CRM trả về gì, không sửa gì">Kiểm tra tìm kiếm</button>
        <button class="btn btn--ghost" type="button" data-act="assign-run" ${ready && hasCookie && !ui.busy && a.checkedKey ? '' : 'disabled'} title="Chỉ bấm được sau khi chạy thử đúng danh sách và người nhận này">Chuyển thật</button>
      </div>
      ${ready && !hasCookie ? html`<p class="muted">Cần nhập cookie CRM ở trên trước.</p>` : ''}
    </form>
    <p class="muted">Luôn chạy thử trước. Tool tìm ATC theo Retailer ID (view 18161), rồi gọi API ChangeOwnerAction một lần cho tất cả ATC hợp lệ và đọc lại trang chi tiết từng ATC để xác nhận. Mỗi lần xử lý vài chục Retailer ID có thể mất 1–2 phút.</p>
    ${a.diag.length ? html`
      <h4 class="section-title">Kiểm tra tìm ATC của Retailer ID ${a.diagRetailer}</h4>
      <p class="muted">Mỗi dòng là một cách tìm ATC. "Dòng" là số ATC tìm thấy; các cột còn lại cho biết trang CRM trả về có bảng danh sách hay không.</p>
      <div class="table-wrap"><table>
        <thead><tr><th>Cách tìm</th><th>Kết quả</th><th>Dòng</th><th>Thẻ tr</th><th>listViewEntries</th><th>data-id</th><th>Tiêu đề trang</th><th>Đường dẫn</th></tr></thead>
        <tbody>${a.diag.map((d) => html`<tr><td>${d.cach}</td><td>${d.dong ? badge('good', d.ket_qua) : badge('bad', d.ket_qua)}</td><td class="num">${d.dong ?? '—'}</td><td class="num">${d.the_tr ?? '—'}</td><td class="num">${d.listViewEntries ?? '—'}</td><td class="num">${d.data_id ?? '—'}</td><td>${d.tieu_de ?? ''}</td><td style="word-break:break-all"><small>${d.url}</small></td></tr>`)}</tbody>
      </table></div>
      ${a.directory ? html`
        <h4 class="section-title">Danh bạ người dùng đầy đủ (để nhập mã đầu số như 8201)</h4>
        <p class="${a.directory.nguon_dung ? 'muted' : 'notice'}" role="status">${a.directory.nguon_dung ? html`Đọc được danh bạ từ: ${a.directory.nguon_dung}. Có thể nhập mã đầu số hoặc tên người/nhóm ở ô "Chuyển cho".` : 'Chưa đọc được danh bạ đầy đủ từ các nguồn dưới đây. Khi đó chỉ nhập được ID CRM (id:12147). Cần đường dẫn của hộp Change Owner (xem hướng dẫn bắt request trong cuộc trò chuyện).'}</p>
        <div class="table-wrap"><table>
          <thead><tr><th>Nguồn đã thử</th><th>Số lựa chọn</th><th>Số nhân sự (mã - tên)</th><th>Ghi chú</th><th>Đường dẫn</th></tr></thead>
          <tbody>${a.directory.thu.map((d) => html`<tr><td>${d.nguon}</td><td class="num">${d.so_lua_chon ?? '—'}</td><td class="num">${d.so_nhan_vien}</td><td>${d.ghi_chu}</td><td style="word-break:break-all"><small>${d.url}</small></td></tr>`)}</tbody>
        </table></div>` : ''}
      ${a.owners ? html`
        <h4 class="section-title">Danh sách người xử lý trong form ATC ${a.owners.atc}</h4>
        ${a.owners.loi ? html`<p class="notice" role="alert">${a.owners.loi}</p>` : html`
        <p class="muted">${a.owners.so_lua_chon} lựa chọn. Ô chọn liên quan: ${a.owners.cac_o_chon.join(', ') || 'không có'}. ${a.owners.co_nhom_cham_soc.length ? html`Có lựa chọn "chăm sóc": ${a.owners.co_nhom_cham_soc.join('; ')}.` : 'Không có lựa chọn nào chứa chữ "chăm sóc".'}</p>
        <div class="table-wrap"><table>
          <thead><tr><th>Nhóm trong danh sách</th><th>Số lựa chọn</th><th>Ví dụ</th></tr></thead>
          <tbody>${a.owners.nhom.map((g) => html`<tr><td>${g.ten}</td><td class="num">${g.so}</td><td>${g.mau.join('; ')}</td></tr>`)}</tbody>
        </table></div>`}` : ''}` : ''}
    ${a.results.length ? html`
      <h4 class="section-title">${a.dry ? 'Kết quả chạy thử (chưa chuyển gì)' : 'Kết quả chuyển'}</h4>
      <div class="table-wrap"><table>
        <thead><tr><th>Retailer ID</th><th>ATC</th><th>Kết quả</th><th>Chi tiết</th></tr></thead>
        <tbody>${a.results.map((r) => html`<tr><td class="num">${r.retailer}</td><td class="num">${r.atc || '—'}</td><td>${r.unverified ? badge('warn', 'Đã gửi, chưa xác nhận') : r.ok ? badge('good', a.dry ? 'Chuyển được' : 'Đã chuyển') : r.skip ? badge('warn', 'Bỏ qua') : badge('bad', 'Không được')}</td><td style="white-space:pre-wrap">${r.msg}</td></tr>`)}</tbody>
      </table></div>` : ''}
  </section>`;
};

const assignSection = (ui) => html`${serverCard(ui.status, ui.serverError)}${cookieCard(ui.status, { ...CRM_COOKIE, isSet: ui.status?.cookieSet, at: ui.status?.cookieAt })}${assignCard(ui)}`;

/* ---------- Tra Retailer ID từ tên gian hàng ---------- */
const lookupCard = (ui) => {
  const l = ui.lookup, ready = ui.status?.ready && ui.status?.lookupReady, hasCookie = ui.status?.cookieSet;
  const tone = { ok: 'good', multi: 'warn', none: 'bad', error: 'bad' };
  const label = { ok: 'Đã tìm thấy', multi: 'Nhiều kết quả', none: 'Không thấy', error: 'Lỗi' };
  return html`
  <section class="card">
    <div class="card__head"><h3 class="card__title">Tra Retailer ID từ tên gian hàng</h3></div>
    ${notice(ui)}
    ${ui.status?.ready && !ui.status?.lookupReady ? html`<p class="notice" role="alert">Máy chủ chưa nạp được retailer_lookup.py: chép file vào thư mục tool CRM (~/Downloads/Tool_KiotViet_CRM_MacOS) rồi chạy lại máy chủ.</p>` : ''}
    <form class="call-form" data-sform="lookup">
      <label class="field"><span>Tên gian hàng (mỗi dòng một tên, dán thẳng cột “Tên GH” từ Google Sheet; tối đa 60)</span>
        <textarea name="names" rows="8" placeholder="cuahangnuri&#10;thucpt" aria-label="Danh sách tên gian hàng">${l.names}</textarea></label>
      <div class="inline-form">
        <button class="btn" type="submit" ${ready && hasCookie && !ui.busy ? '' : 'disabled'} title="Tra từng tên trên CRM, chỉ đọc, không sửa gì">Tra Retailer ID</button>
        <button class="btn btn--ghost" type="button" data-act="lookup-diag" ${ready && hasCookie && !ui.busy ? '' : 'disabled'} title="Chỉ tra tên đầu tiên và cho biết CRM trả về gì">Kiểm tra tìm kiếm</button>
        <button class="btn btn--ghost" type="button" data-act="lookup-copy" ${l.results.length ? '' : 'disabled'} title="Chép cột Retailer ID theo đúng thứ tự tên, dán vào cột A của Google Sheet">Chép cột Retailer ID</button>
      </div>
      ${ready && !hasCookie ? html`<p class="muted">Cần nhập cookie CRM ở trên trước.</p>` : ''}
    </form>
    <p class="muted">Tra bằng tìm kiếm chung của CRM, chỉ đọc. Dòng nào không tìm thấy hoặc có nhiều kết quả thì cột Retailer ID để trống khi chép, để bạn kiểm tra tay.</p>
    ${l.results.length ? html`
      <div class="table-wrap"><table>
        <thead><tr><th>Tên gian hàng</th><th>Retailer ID</th><th>Kết quả</th><th>Ghi chú</th></tr></thead>
        <tbody>${l.results.map((r) => html`<tr><td>${r.name}</td><td class="num">${r.retailer || (r.candidates.length ? r.candidates.join(' / ') : '—')}</td><td>${badge(tone[r.status] ?? 'warn', label[r.status] ?? r.status)}</td><td>${r.note}</td></tr>`)}</tbody>
      </table></div>` : ''}
    ${l.diag ? html`
      <h4 class="section-title">Kiểm tra tìm kiếm: ${l.diag.info.name}</h4>
      <p class="muted">Kết quả: ${l.diag.result.note}. Đường dẫn: <small style="word-break:break-all">${l.diag.info.url}</small></p>
      <div class="table-wrap"><table>
        <thead><tr><th>Module</th><th>ID bản ghi</th><th>Tên khớp</th><th>Nội dung dòng</th></tr></thead>
        <tbody>${l.diag.info.rows.length ? l.diag.info.rows.map((r) => html`<tr><td>${r.module || '—'}</td><td class="num">${r.crmid || '—'}</td><td>${r.ten_khop ? badge('good', 'Khớp') : badge('warn', 'Không')}</td><td>${r.text}</td></tr>`) : html`<tr><td colspan="4">CRM không trả dòng kết quả nào</td></tr>`}</tbody>
      </table></div>
      ${l.diag.info.details.length ? html`<p class="muted">Đã mở chi tiết hợp đồng: ${l.diag.info.details.map((d) => `${d.crmid} → ${Object.entries(d.fields).map(([k, v]) => `${k}=${v}`).join(', ') || 'không có ô Retailer ID/tên gian hàng'}`).join(' · ')}</p>` : ''}` : ''}
  </section>`;
};
const lookupSection = (ui) => html`${serverCard(ui.status, ui.serverError)}${cookieCard(ui.status, { ...CRM_COOKIE, isSet: ui.status?.cookieSet, at: ui.status?.cookieAt })}${lookupCard(ui)}`;

const atcSection = (ui) => html`${serverCard(ui.status, ui.serverError)}${cookieCard(ui.status, { ...CRM_COOKIE, isSet: ui.status?.cookieSet, at: ui.status?.cookieAt })}${atcCard(ui)}`;

/** Chỉ Admin được vào Cấu hình, Đồng bộ CRM và Xuất Call; Quản trị chỉ thấy Tài khoản. */
export const ADMIN_ONLY = ['links', 'crm', 'call', 'atc', 'assign', 'lookup', 'audit', 'visits', 'news'];

/* ---------- Nhật ký thao tác (Admin) ---------- */
const ACTION_TONE = (a) => (/^Xóa|^Tắt|^Hủy/.test(a) ? 'bad' : /^Chuyển/.test(a) ? 'warn' : /^Thêm|^Bật|^Chạy|^Đồng bộ|^Xuất/.test(a) ? 'good' : /cookie/i.test(a) ? 'warn' : 'neutral');
const auditSection = (ui) => {
  const a = ui.audit, opt = (v, label, cur) => html`<option value="${v}" ${v === cur ? 'selected' : ''}>${label}</option>`;
  const actions = [...new Set(a.rows.map((r) => r.action))].sort(), people = [...new Set(a.rows.map((r) => r.by))].sort();
  const q = a.q.trim().toLowerCase();
  const rows = a.rows.filter((r) => (a.action === 'all' || r.action === a.action) && (a.who === 'all' || r.by === a.who) && (!q || `${r.object} ${r.detail} ${r.action}`.toLowerCase().includes(q)));
  const today = stampNow().slice(0, 10), day = (r) => r.at.slice(0, 10);
  return html`
    <div class="toolbar"><h2 class="section-title">Nhật ký thao tác</h2>
      <p class="muted">Ghi lại việc nhạy cảm: đồng bộ CRM, xuất call, thêm/sửa/xóa tài khoản và link, đặt/xóa cookie, tác vụ CRM. Không lưu nội dung cookie. Chỉ Admin xem được; dữ liệu nằm ở tab "Nhật ký thao tác" của Sheet cấu hình.</p></div>
    ${notice({ error: a.error })}
    <div class="grid">
      <div class="card"><h3 class="card__title">Tổng số dòng</h3><p class="big num">${a.rows.length}</p><p class="muted">${a.loaded ? 'Đã tải từ Sheet' : 'Chưa tải'}</p></div>
      <div class="card"><h3 class="card__title">Hôm nay</h3><p class="big num">${a.rows.filter((r) => day(r) === today).length}</p><p class="muted">Thao tác trong ngày</p></div>
      <div class="card"><h3 class="card__title">Người thao tác</h3><p class="big num">${people.length}</p><p class="muted">Tài khoản khác nhau</p></div>
    </div>
    <div class="filters" aria-label="Lọc nhật ký">
      <label class="filter"><span>Hành động</span><select class="select" data-audit="action">${opt('all', 'Tất cả', a.action)}${actions.map((x) => opt(x, x, a.action))}</select></label>
      <label class="filter"><span>Người thực hiện</span><select class="select" data-audit="who">${opt('all', 'Tất cả', a.who)}${people.map((x) => opt(x, x, a.who))}</select></label>
      <label class="filter filter--grow"><span>Tìm</span><input class="search" type="search" data-audit="q" placeholder="Đối tượng, chi tiết…" value="${a.q}"></label>
      <button class="btn btn--ghost" type="button" data-act="audit-reload" ${a.loading ? 'disabled' : ''}>${a.loading ? 'Đang tải…' : 'Tải lại'}</button>
    </div>
    <p class="muted">${rows.length} dòng${rows.length > 300 ? ' (hiển thị 300 dòng mới nhất)' : ''}.</p>
    <div class="table-wrap"><table class="connect-table">
      <thead><tr><th scope="col">Thời điểm</th><th scope="col">Người thực hiện</th><th scope="col">Hành động</th><th scope="col">Đối tượng</th><th scope="col">Chi tiết</th></tr></thead>
      <tbody>${rows.slice(0, 300).map((r) => html`<tr class="static"><td class="num">${r.at}</td><td>${r.by}</td><td>${badge(ACTION_TONE(r.action), r.action)}</td><td>${r.object || html`<span class="muted">—</span>`}</td><td class="muted">${r.detail}</td></tr>`)}</tbody>
    </table></div>`;
};

/* ---------- Lượt truy cập (Admin) ---------- */
const visitsSection = (ui) => {
  const v = ui.visits, dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  if (!v.enabled) return html`
    <div class="toolbar"><h2 class="section-title">Lượt truy cập</h2></div>
    <p class="notice">Chưa có link Sheet phản hồi. Thêm dòng <strong>Lịch sử truy cập</strong> (ID Sheet phản hồi của Google Form) vào tab "Danh sách link" của Sheet cấu hình.</p>`;
  const stats = visitStats(v.rows, ui.accounts, stampNow().slice(0, 10));
  const fmtLast = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)} ${s.slice(11)}`;
  return html`
    <div class="toolbar"><h2 class="section-title">Lượt truy cập</h2>
      <p class="muted">Mỗi lần mở web ghi một lượt (mở lại trong 30 phút tính cùng một lượt). Chỉ Admin xem được; dữ liệu nằm ở Sheet phản hồi của Google Form.</p></div>
    ${notice({ error: v.error })}
    ${v.writing ? '' : html`<p class="notice">Web chưa ghi lượt vào: cần điền ID Form và mã các ô (<code>entry.…</code>) vào <code>visits</code> trong <code>js/config.js</code>.</p>`}
    <div class="grid">
      <div class="card"><h3 class="card__title">Hôm nay</h3><p class="big num">${stats.todayPeople}</p><p class="muted">người · ${stats.todayVisits} lượt</p></div>
      <div class="card"><h3 class="card__title">7 ngày</h3><p class="big num">${stats.week.people}</p><p class="muted">người · ${stats.week.visits} lượt</p></div>
      <div class="card"><h3 class="card__title">30 ngày</h3><p class="big num">${stats.month.people}</p><p class="muted">người · ${stats.month.visits} lượt</p></div>
      <div class="card"><h3 class="card__title">Chưa vào 7 ngày</h3><p class="big num">${stats.inactive.length}</p><p class="muted">trên ${ui.accounts.length} tài khoản</p></div>
    </div>
    ${stats.total ? chartCard('Lượt truy cập 30 ngày gần nhất', lineChart({ labels: stats.days.map((d) => dm(d.day)), format: (x) => String(Math.round(x)), values: false, series: [{ name: 'Lượt', cls: 's1', values: stats.days.map((d) => d.visits) }, { name: 'Người', cls: 's3', values: stats.days.map((d) => d.people) }] })) : html`<p class="muted">${v.loading ? 'Đang tải…' : 'Chưa có lượt truy cập nào.'}</p>`}
    <div class="filters"><button class="btn btn--ghost" type="button" data-act="visits-reload" ${v.loading ? 'disabled' : ''}>${v.loading ? 'Đang tải…' : 'Tải lại'}</button></div>
    <div class="toolbar"><h2 class="section-title">Theo tài khoản</h2></div>
    <div class="table-wrap"><table class="connect-table">
      <thead><tr><th scope="col">Tài khoản</th><th scope="col">Lần vào gần nhất</th><th scope="col" class="right">7 ngày</th><th scope="col" class="right">30 ngày</th><th scope="col" class="right">Tổng</th><th scope="col">Thiết bị</th></tr></thead>
      <tbody>${stats.people.map((p) => html`<tr class="static"><td><span class="person"><strong>${p.name || p.email}</strong><small>${p.email}</small></span></td><td class="num">${fmtLast(p.last)}</td><td class="right num">${p.d7}</td><td class="right num">${p.d30}</td><td class="right num">${p.total}</td><td>${p.device || '—'}</td></tr>`)}</tbody>
    </table></div>
    ${stats.inactive.length ? html`<div class="toolbar"><h2 class="section-title">Chưa vào trong 7 ngày</h2></div>
      <p class="muted">${stats.inactive.map((a) => a.name || a.email).join(' · ')}</p>` : ''}`;
};

/* ---------- Nhãn "Mới" ---------- */
const newsSection = (ui) => html`
  <section class="card">
    <div class="card__head"><h3 class="card__title">Gắn nhãn "Mới" trên menu</h3></div>
    <p class="muted">Tích mục muốn gắn rồi bấm Lưu. Nhãn hiện 7 ngày tính từ ngày ghi (để trống = hôm nay); người đã mở mục đó thì không thấy nữa. Đổi sang ngày mới để nhắc lại mọi người. Dòng "có gì mới" hiện ở đầu trang của mục.</p>
    ${notice(ui)}
    ${ui.news.saved ? html`<p class="notice notice--good" role="status">Đã lưu. Người khác thấy thay đổi khi mở lại web.</p>` : ''}
    <form data-sform="newtags">
      <div class="table-wrap"><table class="news-table">
        <thead><tr><th>Gắn</th><th>Mục</th><th>Ngày cập nhật</th><th>Có gì mới</th></tr></thead>
        <tbody>${ui.news.items.map((t) => html`<tr class="static">
          <td><input type="checkbox" name="on:${t.id}" ${t.date ? 'checked' : ''} aria-label="Gắn nhãn Mới cho ${t.name}"></td>
          <td><strong>${t.name}</strong></td>
          <td><input type="date" class="select" name="date:${t.id}" value="${t.date}" aria-label="Ngày cập nhật ${t.name}"></td>
          <td><input name="note:${t.id}" maxlength="300" value="${t.note}" placeholder="Tóm tắt một dòng (không bắt buộc)" aria-label="Có gì mới ở ${t.name}"></td></tr>`)}</tbody>
      </table></div>
      <p><button class="btn" type="submit" ${ui.busy ? 'disabled' : ''}>Lưu</button></p>
    </form>
  </section>`;

const BODY = { news: newsSection, accounts: accountsSection, links: linksSection, crm: crmSection, call: callSection, atc: atcSection, assign: assignSection, lookup: lookupSection, audit: auditSection, visits: visitsSection };

export const settingsView = (ui) => html`
  <div class="toolbar">
    <h2 class="section-title"><button class="link-btn" type="button" data-tab="overview" aria-label="Về màn hình chính">← Tổng quan</button> <span class="muted">/</span> Thiết lập</h2>
    <div class="chips" role="group" aria-label="Mục thiết lập">
      ${SECTIONS.filter(([id]) => ui.me?.role === 'admin' || !ADMIN_ONLY.includes(id)).map(([id, label]) => html`<button class="chip" type="button" data-act="section" data-key="${id}" aria-pressed="${id === ui.section}">${label}</button>`)}
    </div>
  </div>
  ${BODY[ui.me?.role === 'admin' || !ADMIN_ONLY.includes(ui.section) ? ui.section : 'accounts'](ui)}`;
