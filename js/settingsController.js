import { logAction, loadAudit, stampNow } from './audit.js';
import { loadTags, saveTags, tagOf, isNew } from './newTags.js';
import { loadVisits, visitsEnabled } from './visits.js';
import { hasVisits, visitsSheet } from './data.js';
import { CONFIG } from './config.js';
import { html } from './dom.js';
import { sheetId } from './sheet.js';
import { getWriteToken } from './auth.js';
import { checkAccess } from './access.js';
import { recordSyncTime } from './syncTime.js';
import { crmServer, callServer, atcServer, loadTasks, mutateTasks, loadCallConfig, saveCallConfig, splitAgents, resolveRange } from './crm.js';
import { loadAccounts, addAccount, updateAccount, removeAccount, loadLinks, addLink, updateLink, removeLink } from './directory.js';
import { settingsView } from './views/settings.js';

const POLL_MS = 1000;
const STALL_MS = 180_000;       // quá 3 phút không có dòng nhật ký hay tiến độ mới thì cảnh báo có thể bị treo
const MAX_POLL_FAILS = 3;       // mất kết nối máy chủ cục bộ liên tiếp bấy nhiêu lần mới báo lỗi
const CRM_LINK = /^https:\/\/kvcrm\.kiotviet\.vn\//;
const SHEET_LINK = /^(https:\/\/docs\.google\.com\/spreadsheets\/d\/|[\w-]{20,}$)/;
const byId = (id) => document.getElementById(id);

/**
 * Trang Thiết lập (Tài khoản, Cấu hình link, Đồng bộ CRM): trạng thái, thao tác và sự kiện.
 * `getMe()` trả về { email, role }; các callback giúp ứng dụng chính phản ứng khi dữ liệu đổi.
 */
export function createSettings({ getMe, getMonths, getMenuItems = () => [], rerender, onAuthExpired, onLinksChanged, onSynced, onHistory }) {
  const initial = () => ({
    section: 'accounts', accounts: [], links: [], tasks: [], status: null, serverError: '',
    access: { loading: false, error: '', result: null },
    audit: { rows: [], loaded: false, loading: false, error: '', action: 'all', who: 'all', q: '' },
    visits: { rows: [], loaded: false, loading: false, error: '', enabled: false, writing: visitsEnabled(), who: 'all' },
    news: { items: [], saved: false },
    alert: null, job: null, editing: null, error: '', busy: false, loaded: false, loading: false, me: null, months: [],
    call: { gsheet_url: '', tab_name: '', agents: '', cuser: '', date_mode: 'month_to_yesterday', date_from: '', date_to: '' },
    atc: { ids: '', reason: 'khu vực không có SC', results: [], dry: true, checkedKey: '' },
    lookup: { names: '', results: [], diag: null },
    assign: { retailers: '', to: '', includeDone: false, results: [], dry: true, checkedKey: '', diag: [], diagRetailer: '', owners: null, directory: null },
  });
  const ui = initial();
  let timer = null;

  /* ---------- Máy chủ cục bộ & công việc đồng bộ ---------- */
  async function refreshStatus() {
    try { ui.status = await crmServer.status(); ui.serverError = ''; } catch (err) { ui.status = null; ui.serverError = err.message; }
  }

  /** Thông báo kết quả một lượt chạy: cookie hết hạn (đã dừng), bị dừng, có tác vụ thất bại hoặc hoàn tất. */
  const scopeOf = (job) => (job.kind === 'crm' ? 'crm' : 'call');
  const runName = (scope) => (scope === 'crm' ? 'đồng bộ CRM' : 'xuất call');
  function buildAlert(job, data) {
    const scope = scopeOf(job), failed = data.failed ?? [];
    if (data.error?.code === 'cookie_expired') {
      return { scope, tone: 'bad', cookie: true, title: `Cookie ${scope === 'crm' ? 'CRM' : 'call-report'} có thể đã hết hạn: đã dừng ${runName(scope)}`, text: data.error.message, hint: data.error.hint };
    }
    if (data.stopped) return { scope, tone: 'warn', title: `Đã dừng ${runName(scope)} theo yêu cầu`, text: `${data.ok}/${data.total} tác vụ đã chạy xong trước khi dừng.` };
    if (failed.length) {
      return { scope, tone: 'bad', title: `${failed.length} tác vụ thất bại (${data.ok}/${data.total} thành công)`, text: failed.map((f) => `${f.label}: ${f.message}`).join(' · '), hint: 'Xem chi tiết trong nhật ký bên dưới.' };
    }
    return { scope, tone: 'good', title: `Hoàn tất ${runName(scope)}: ${data.ok}/${data.total} tác vụ thành công`, text: '' };
  }
  /** Báo cho người đang ở tab khác: đổi tiêu đề trang và (nếu đã cho phép) hiện thông báo của trình duyệt. */
  function notifyDone(alert) {
    if (!document.hidden) return;
    try { document.title = `${alert.tone === 'good' ? '✅' : '⚠️'} ${alert.title}`; } catch { /* bỏ qua */ }
    try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification(alert.title, { body: alert.text || alert.hint || '' }); } catch { /* bỏ qua */ }
  }
  const askNotify = () => { try { if (typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission(); } catch { /* bỏ qua */ } };

  /** Hỏi tiến độ tuần tự (xong lượt này mới hỏi lượt sau) và ghi log theo chỉ số tuyệt đối nên không bị lặp dòng. */
  let pollGen = 0;   // mỗi lần bắt đầu hỏi tiến độ là một "thế hệ" mới; vòng hỏi cũ tự dừng để không chạy chồng và lặp dòng
  const elapsedText = () => {
    const sec = Math.max(0, Math.round((Date.now() - (ui.job?.startedAt ?? Date.now())) / 1000));
    return `Đang chạy ${Math.floor(sec / 60)}p${String(sec % 60).padStart(2, '0')}s… bước lấy dữ liệu từ CRM thường mất 1–2 phút, vui lòng chờ và đừng bấm Dừng.`;
  };
  function startPolling(jobId) {
    clearTimeout(timer);
    const gen = ++pollGen;
    const tick = async () => {
      if (gen !== pollGen || !ui.job || ui.job.id !== jobId) return;
      const since = ui.job.next;
      try {
        const data = await crmServer.job(jobId, since);
        if (gen !== pollGen || !ui.job || ui.job.id !== jobId) return;
        ui.job.pollFails = 0;
        data.logs.forEach((line, i) => { ui.job.lines[since + i] = line; });
        if (data.logs.length || data.done !== ui.job.done) ui.job.lastProgressAt = Date.now();
        Object.assign(ui.job, { next: Math.max(ui.job.next, data.next), done: data.done, total: data.total, ok: data.ok, finished: data.finished, error: data.error ?? null, failed: data.failed ?? [] });
        const idle = Date.now() - ui.job.lastProgressAt, stalled = !data.finished && idle > STALL_MS;
        ui.job.stalled = stalled;
        const clock = byId('crm-elapsed');
        if (clock && !data.finished) {
          clock.textContent = stalled ? `⚠ Chưa có tiến triển trong ${Math.floor(idle / 60_000)} phút. Có thể cookie hết hạn hoặc CRM đang treo: bạn nên bấm Dừng rồi kiểm tra cookie.` : elapsedText();
          clock.classList.toggle('is-stalled', stalled);
        }
        const log = byId('crm-log');
        if (log) { log.textContent = ui.job.lines.join('\n'); log.scrollTop = log.scrollHeight; }
        const bar = byId('crm-progress');
        if (bar) bar.style.width = `${(data.total ? data.done / data.total : 0) * 100}%`;
        if (data.finished) {
          ui.alert = buildAlert(ui.job, data); notifyDone(ui.alert);
          if (!ui.job.logged) { ui.job.logged = true; note(ui.job.kind === 'crm' ? 'Đồng bộ CRM xong' : 'Xuất call xong', ui.job.kind === 'crm' ? 'CRM' : 'Xuất call', `${data.ok}/${data.total} tác vụ thành công`); }
          await refreshStatus();
          if (ui.job.kind === 'crm' && data.ok > 0) await stampSync();
          return rerender({ keep: true });
        }
      } catch (err) {
        ui.job.pollFails = (ui.job.pollFails ?? 0) + 1;
        if (ui.job.pollFails < MAX_POLL_FAILS) { timer = setTimeout(tick, POLL_MS * 2); return; }   // chập chờn thoáng qua thì thử lại
        ui.job.lines.push(`Mất kết nối máy chủ cục bộ: ${err.message}`);
        ui.job.finished = true;
        ui.alert = { scope: scopeOf(ui.job), tone: 'bad', title: 'Mất kết nối với máy chủ cục bộ', text: err.message, hint: 'Kiểm tra cửa sổ chạy server.py còn mở không. Lượt chạy có thể vẫn đang tiếp tục trên máy chủ: mở lại trang này để xem kết quả, hoặc chạy lại.' };
        notifyDone(ui.alert);
        return rerender({ keep: true });
      }
      timer = setTimeout(tick, POLL_MS);
    };
    tick();
  }

  /** Ghi lại thời điểm đồng bộ xong để báo cáo hiển thị "cập nhật lúc" theo đó. */
  async function stampSync() {
    try { await recordSyncTime(); await onSynced(); ui.job.lines.push('Đã ghi thời gian cập nhật báo cáo.'); }
    catch (err) { ui.job.lines.push(`Không ghi được thời gian cập nhật: ${err.message}`); }
    try { const n = await onHistory(); ui.job.lines.push(`Đã lưu ảnh chụp số liệu hôm nay vào lịch sử (${n} nhân sự).`); }
    catch (err) { ui.job.lines.push(`Không lưu được lịch sử số liệu: ${err.message}`); }
  }

  function resumeJob(jobId, kind = '') {
    ui.alert = null;
    ui.job = { kind, id: jobId, lines: [], next: 0, done: 0, total: 0, ok: 0, finished: false, startedAt: Date.now(), lastProgressAt: Date.now() };
    startPolling(jobId);
  }

  /* ---------- Tải dữ liệu ---------- */
  async function loadAll() {
    ui.loading = true;
    const results = await Promise.allSettled([loadAccounts(), loadLinks(), loadTasks(), refreshStatus(), loadCallConfig(), loadTags()]);
    const [accounts, links, tasks, , call] = results;
    if (call.status === 'fulfilled') ui.call = call.value;
    if (accounts.status === 'fulfilled') ui.accounts = accounts.value;
    if (links.status === 'fulfilled') ui.links = links.value;
    if (tasks.status === 'fulfilled') ui.tasks = tasks.value;
    const failure = results.find((r) => r.status === 'rejected');
    if (failure?.reason.code === 'auth') { ui.loading = false; return onAuthExpired(failure.reason.message); }   // hết phiên: bỏ trạng thái "đang tải" để lần mở sau (khi đã làm mới đăng nhập) tải lại được
    ui.error = failure ? failure.reason.message : '';
    ui.loading = false;
    ui.loaded = true;
    if (ui.status?.running && ui.status.jobId && !ui.job) resumeJob(ui.status.jobId);
    rerender();
  }

  /** Chạy một thao tác ghi: hiện trạng thái bận, bắt lỗi và vẽ lại. */
  async function run(action) {
    Object.assign(ui, { busy: true, error: '' });
    try { await action(); ui.editing = null; } catch (err) {
      if (err.code === 'auth') return onAuthExpired(err.message);
      ui.error = err.message;
    }
    ui.busy = false;
    rerender();
  }

  async function reloadAudit() {
    Object.assign(ui.audit, { loading: true, error: '' }); rerender({ keep: true });
    try { ui.audit.rows = await loadAudit(); ui.audit.loaded = true; }
    catch (err) { if (err.code === 'auth') return onAuthExpired(err.message); ui.audit.error = err.message; }
    ui.audit.loading = false; rerender({ keep: true });
  }
  async function reloadVisits() {
    Object.assign(ui.visits, { loading: true, error: '' }); rerender({ keep: true });
    try { ui.visits.rows = await loadVisits(visitsSheet()); ui.visits.loaded = true; }
    catch (err) { if (err.code === 'auth') return onAuthExpired(err.message); ui.visits.error = err.message; }
    ui.visits.loading = false; rerender({ keep: true });
  }
  const fail = (message) => { ui.error = message; rerender(); };
  /** Ghi nhật ký thao tác (không chờ, không làm hỏng thao tác chính). */
  const note = (action, object = '', detail = '') => { logAction(getMe()?.email, action, object, detail).catch(() => {}); };

  /* ---------- Biểu mẫu ---------- */
  const emailOk = (email) => new RegExp(`^[^\\s@]+@${CONFIG.allowedDomain.replace('.', '\\.')}$`, 'i').test(email);

  /** Cấu hình xuất call đang hiện trên màn hình (kể cả phần chưa bấm "Lưu cấu hình"). */
  const callConfigOf = (form) => ({
    gsheet_url: form.elements.gsheet_url.value.trim(), tab_name: form.elements.tab_name.value.trim(), cuser: form.elements.cuser.value.trim(),
    agents: splitAgents(form.elements.agents.value).join('\n'),
    date_mode: form.elements.date_mode.value, date_from: form.elements.date_from.value, date_to: form.elements.date_to.value,
  });

  /** Hủy ATC: chạy thử (dry) hoặc hủy thật; hủy thật chỉ chạy khi đã chạy thử đúng danh sách và lý do. */
  function atcRun(form, dry) {
    if (!form) return;
    const ids = form.elements.ids.value.split(/[\s,;]+/).filter(Boolean), reason = form.elements.reason.value.trim();
    Object.assign(ui.atc, { ids: form.elements.ids.value, reason });
    if (!ids.length) return fail('Hãy nhập mã ATC');
    if (reason.length < 3) return fail('Hãy nhập lý do hủy (ít nhất 3 ký tự)');
    const key = `${ids.join(',')}|${reason}`;
    if (!dry) {
      if (ui.atc.checkedKey !== key) return fail('Hãy bấm "Chạy thử" với đúng danh sách và lý do này trước khi hủy thật.');
      if (!window.confirm(`Hủy thật ${ids.length} ATC trên CRM?\nLý do: ${reason}\nThao tác này ghi lên CRM.`)) return;
    }
    return run(async () => {
      const out = await atcServer.cancel({ ids, reason, dry_run: dry, confirm: !dry });
      Object.assign(ui.atc, { results: out.results, dry: out.dryRun, checkedKey: dry && out.results.some((r) => r.ok) ? key : '' });
      const okN = out.results.filter((r) => r.ok).length;
      note(dry ? 'Chạy thử hủy ATC' : 'Hủy ATC', 'CRM', `${okN}/${out.results.length} ATC · lý do: ${reason}`);
    });
  }

  /** Chuyển người xử lý: chạy thử hoặc chuyển thật; chuyển thật chỉ chạy khi đã chạy thử đúng danh sách, người nhận và tùy chọn. */
  function assignRun(form, dry) {
    if (!form) return;
    const retailers = form.elements.retailers.value.split(/[\s,;]+/).filter(Boolean), to = form.elements.to.value.trim(), includeDone = form.elements.include_done.checked;
    Object.assign(ui.assign, { retailers: form.elements.retailers.value, to, includeDone });
    if (!retailers.length) return fail('Hãy nhập danh sách Retailer ID');
    if (to.length < 2) return fail('Hãy nhập người nhận (ID CRM kèm tiền tố, ví dụ id:12147)');
    const key = `${retailers.join(',')}|${to}|${includeDone}`;
    if (!dry) {
      if (ui.assign.checkedKey !== key) return fail('Hãy bấm "Chạy thử" với đúng danh sách, người nhận và tùy chọn này trước khi chuyển thật.');
      if (!window.confirm(`Chuyển người xử lý của ${retailers.length} Retailer ID sang "${to}" trên CRM?\nThao tác này ghi lên CRM.`)) return;
    }
    return run(async () => {
      const out = await atcServer.assign({ retailers, to, include_done: includeDone, dry_run: dry, confirm: !dry });
      Object.assign(ui.assign, { results: out.results, dry: out.dryRun, checkedKey: dry && out.results.some((r) => r.ok && !r.skip) ? key : '' });
      const okN = out.results.filter((r) => r.ok).length;
      note(dry ? 'Chạy thử chuyển người xử lý' : 'Chuyển người xử lý', 'CRM', `${okN}/${out.results.length} ATC · sang ${to}`);
    });
  }

  /** Tra Retailer ID từ tên gian hàng. */
  function lookupRun(form) {
    if (!form) return;
    const names = form.elements.names.value.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
    ui.lookup.names = form.elements.names.value;
    if (!names.length) return fail('Hãy nhập tên gian hàng');
    return run(async () => {
      const out = await atcServer.lookup({ names });
      Object.assign(ui.lookup, { results: out.results, diag: null });
      note('Tra Retailer ID từ tên gian hàng', 'CRM', `${out.results.filter((r) => r.status === 'ok').length}/${out.results.length} tên tìm thấy`);
    });
  }

  const FORMS = {
    cookie: (form) => run(async () => { await crmServer.setCookie(form.elements.cookie.value); await refreshStatus(); note('Đặt cookie CRM', 'CRM'); }),

    atc: (form) => atcRun(form, true),
    assign: (form) => assignRun(form, true),
    lookup: (form) => lookupRun(form),

    'call-cookie': (form) => run(async () => { await callServer.setCookie(form.elements.cookie.value); await refreshStatus(); note('Đặt cookie xuất call', 'Xuất call'); }),

    'call-config'(form) {
      const config = callConfigOf(form);
      if (!SHEET_LINK.test(config.gsheet_url)) return fail('Link Google Sheet đích không hợp lệ');
      if (!config.agents) return fail('Hãy nhập ít nhất một agent');
      const range = resolveRange(config);
      if (range.error) return fail(range.error);
      return run(async () => { ui.call = await saveCallConfig(config); note('Lưu cấu hình xuất call', config.tab_name, `${splitAgents(config.agents).length} agent · chế độ ngày ${config.date_mode}`); });
    },

    account(form) {
      const email = form.elements.email.value.trim();
      const { role } = form.elements;
      const name = form.elements.name.value.trim();
      const gender = form.elements.gender.value;
      const code = form.elements.code.value.trim();
      if (code && !/^\d{3,10}$/.test(code)) return fail('Đầu số chỉ gồm chữ số (ví dụ 8407)');
      if (!emailOk(email)) return fail(`Chỉ nhận email @${CONFIG.allowedDomain}`);
      const original = form.dataset.key;
      const actor = getMe().role;
      return run(async () => {
        ui.accounts = original ? await updateAccount(actor, original, email, role.value, name, gender, code) : await addAccount(actor, email, role.value, name, gender, code);
        note(original ? 'Sửa tài khoản' : 'Thêm tài khoản', email, `quyền ${role.value} · đầu số ${code || '—'}${original && original !== email ? ` · đổi từ ${original}` : ''}`);
      });
    },

    link(form) {
      const link = { info: form.elements.info.value.trim(), id: sheetId(form.elements.id.value.trim()), tab: form.elements.tab.value.trim() };
      if (!SHEET_LINK.test(link.id)) return fail('Link hoặc ID Google Sheet không hợp lệ');
      const index = form.dataset.key;
      return run(async () => {
        ui.links = index === '' ? await addLink(link) : await updateLink(Number(index), link);
        note(index === '' ? 'Thêm link' : 'Sửa link', link.info, link.tab ? `tab ${link.tab}` : '');
        await onLinksChanged();
      });
    },

    task(form) {
      const fields = Object.fromEntries(['crm_url', 'gsheet_url', 'tab_name', 'description'].map((k) => [k, form.elements[k].value.trim()]));
      if (!CRM_LINK.test(fields.crm_url)) return fail('Link CRM phải bắt đầu bằng https://kvcrm.kiotviet.vn/');
      if (!SHEET_LINK.test(fields.gsheet_url)) return fail('Link Google Sheet không hợp lệ');
      const index = form.dataset.key;
      return run(async () => {
        ui.tasks = await mutateTasks((list) => (index === ''
          ? [...list, { enabled: true, ...fields }]
          : list.map((t, i) => (i === Number(index) ? { ...t, ...fields } : t))));
        note(index === '' ? 'Thêm tác vụ CRM' : 'Sửa tác vụ CRM', fields.tab_name, fields.description);
      });
    },
  };

  /** Xuất call; `dryRun` chỉ lấy dữ liệu để kiểm tra, không ghi lên Google Sheet. */
  const runCall = (dryRun) => run(async () => {
    const form = document.querySelector('[data-sform="call-config"]');
    const config = form ? callConfigOf(form) : ui.call;   // chạy đúng những gì đang chọn trên màn hình, không bắt buộc phải bấm "Lưu cấu hình" trước
    const { gsheet_url, tab_name, agents, cuser } = config;
    const range = resolveRange(config);   // tính theo ngày chạy, nên chế độ "đến hôm qua" luôn mới
    if (range.error) throw new Error(range.error);
    const { jobId } = await callServer.run({ gsheet_url, tab_name, agents: splitAgents(agents), cuser, date_from: range.from, date_to: range.to, dry_run: dryRun });
    resumeJob(jobId);
    note(dryRun ? 'Chạy thử xuất call' : 'Chạy xuất call', tab_name, `${splitAgents(agents).length} agent · ${range.from} → ${range.to}`);
    await refreshStatus();
  });

  /* ---------- Nút bấm ---------- */
  const edit = (kind) => (key) => { ui.editing = { kind, key: kind === 'account' ? key : Number(key) }; ui.error = ''; rerender(); };
  const remove = (message, action) => (key) => { if (confirm(message(key))) run(action(key)); };

  const ACTIONS = {
    section: (key) => { if (['links', 'crm', 'call', 'atc', 'assign', 'lookup', 'audit', 'visits'].includes(key) && getMe()?.role !== 'admin') return; Object.assign(ui, { section: key, editing: null, error: '' }); if (key === 'audit' && !ui.audit.loaded) reloadAudit(); if (key === 'visits') { ui.visits.enabled = hasVisits(); ui.visits.writing = visitsEnabled(); if (ui.visits.enabled && !ui.visits.loaded) reloadVisits(); } rerender(); },
    'audit-reload': () => reloadAudit(),
    'visits-reload': () => reloadVisits(),
    'alert-close': () => { ui.alert = null; rerender({ keep: true }); },
    'focus-cookie': () => { rerender({ keep: true }); setTimeout(() => { const f = document.querySelector(`form[data-sform="${ui.section === 'call' ? 'call-cookie' : 'cookie'}"] input`); f?.scrollIntoView({ block: 'center' }); f?.focus(); }, 60); },
    cancel: () => { ui.editing = null; ui.error = ''; rerender(); },
    'account-edit': edit('account'),
    'account-delete': remove((e) => `Xóa tài khoản ${e}?`, (e) => async () => { ui.accounts = await removeAccount(getMe().role, e); note('Xóa tài khoản', e); }),
    'link-edit': edit('link'),
    'link-delete': remove((i) => `Xóa link "${ui.links[i]?.info}"?`, (i) => async () => { const gone = ui.links[i]?.info; ui.links = await removeLink(Number(i)); note('Xóa link', gone); await onLinksChanged(); }),
    /** Admin: kiểm tra email nào chưa được chia sẻ các Google Sheet báo cáo (dùng Drive API, cần cho phép một lần). */
    'access-check': async () => {
      ui.access = { loading: true, error: '', result: null };
      rerender();
      try {
        const wanted = [
          ...ui.links.map((l, i) => ({ key: `l${i}`, label: l.info || `Link ${i + 1}`, id: l.id, need: 'reader' })),
          { key: 'cfg', label: 'Sheet cấu hình', id: CONFIG.configSheet, need: 'reader' },
        ];
        const byId = new Map();   // cùng một Sheet xuất hiện nhiều lần thì gộp, lấy mức quyền cao nhất cần có
        for (const s of wanted) {
          const prev = byId.get(s.id);
          byId.set(s.id, prev ? { ...prev, label: `${prev.label} / ${s.label}`, need: prev.need === 'writer' || s.need === 'writer' ? 'writer' : 'reader' } : s);
        }
        ui.access.result = await checkAccess({ accounts: ui.accounts, sheets: [...byId.values()] });
      } catch (err) {
        if (err.code === 'auth') return onAuthExpired(err.message);
        ui.access.error = err.message;
      }
      ui.access.loading = false;
      rerender();
    },
    'access-copy': async (emails) => {
      try { await navigator.clipboard.writeText(emails.split(',').join('\n')); ui.access.copied = true; } catch { ui.access.error = 'Không sao chép được, hãy chọn và chép thủ công'; }
      rerender();
    },
    'task-edit': edit('task'),
    'task-delete': remove((i) => `Xóa tác vụ "${ui.tasks[i]?.tab_name || 'này'}"?`, (i) => async () => {
      const gone = ui.tasks[i]?.tab_name;
      ui.tasks = await mutateTasks((list) => list.filter((_, k) => k !== Number(i)));
      note('Xóa tác vụ CRM', gone);
    }),
    'call-cookie-clear': () => run(async () => { await callServer.clearCookie(); await refreshStatus(); note('Xóa cookie xuất call', 'Xuất call'); }),
    'call-run': () => { askNotify(); return runCall(false); },
    'call-dry-run': () => runCall(true),
    'cookie-clear': () => run(async () => { await crmServer.clearCookie(); await refreshStatus(); note('Xóa cookie CRM', 'CRM'); }),
    'crm-run': () => run(async () => {
      askNotify();   // xin quyền thông báo của trình duyệt (cần thao tác bấm) để báo khi chạy xong lúc đang ở tab khác
      await getWriteToken();   // xin quyền ghi ngay khi bấm, để cuối job ghi được thời gian cập nhật
      const { jobId } = await crmServer.run(ui.tasks.filter((t) => t.enabled));
      note('Chạy đồng bộ CRM', 'CRM', `${ui.tasks.filter((t) => t.enabled).length} tác vụ`);
      resumeJob(jobId, 'crm');
      await refreshStatus();
    }),
    'assign-diag': () => {
      const form = document.querySelector('form[data-sform="assign"]');
      const first = form?.elements.retailers.value.split(/[\s,;]+/).filter(Boolean)[0];
      Object.assign(ui.assign, { retailers: form?.elements.retailers.value ?? '', to: form?.elements.to.value.trim() ?? '', includeDone: Boolean(form?.elements.include_done.checked) });
      if (!first) return fail('Hãy nhập ít nhất một Retailer ID để kiểm tra');
      return run(async () => {
        const out = await atcServer.assign({ retailers: [first], diagnose: true });
        Object.assign(ui.assign, { diag: out.diagnose, diagRetailer: out.retailer, owners: out.owners, directory: out.directory });
        note('Kiểm tra tìm ATC theo Retailer ID', 'CRM', `${out.diagnose.filter((d) => d.dong).length}/${out.diagnose.length} cách tìm ra kết quả`);
      });
    },
    'lookup-diag': () => {
      const form = document.querySelector('form[data-sform="lookup"]');
      const first = form?.elements.names.value.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean)[0];
      ui.lookup.names = form?.elements.names.value ?? '';
      if (!first) return fail('Hãy nhập ít nhất một tên gian hàng để kiểm tra');
      return run(async () => { const out = await atcServer.lookup({ names: [first], diagnose: true }); ui.lookup.diag = out.diagnose; note('Kiểm tra tra Retailer ID theo tên', 'CRM', first); });
    },
    'lookup-copy': async () => {
      const text = ui.lookup.results.map((r) => r.retailer || '').join('\n');
      try { await navigator.clipboard.writeText(text); note('Chép cột Retailer ID', 'CRM', `${ui.lookup.results.length} dòng`); } catch { fail('Không chép được vào bộ nhớ tạm; hãy bôi đen cột Retailer ID trong bảng rồi chép.'); }
    },
    'assign-run': () => assignRun(document.querySelector('form[data-sform="assign"]'), false),
    'atc-cancel': () => atcRun(document.querySelector('form[data-sform="atc"]'), false),
    'crm-stop': () => { if (ui.job) crmServer.stop(ui.job.id).catch((err) => fail(err.message)); },
  };

  // Quay lại tab sau khi trình duyệt làm chậm bộ đếm: hỏi tiến độ ngay thay vì chờ.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ui.job && !ui.job.finished) startPolling(ui.job.id); });

  // Cookie có thể vừa được tiện ích Chrome gửi vào: quay lại trang thì đọc lại trạng thái.
  window.addEventListener('focus', async () => {
    if (!ui.loaded || ui.busy || !['crm', 'call', 'atc', 'assign', 'lookup'].includes(ui.section)) return;
    await refreshStatus();
    rerender({ keep: true });   // đừng xóa chữ đang gõ dở khi cửa sổ lấy lại tiêu điểm
  });

  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-act]');
    if (button) ACTIONS[button.dataset.act]?.(button.dataset.key);
  });

  /* ---------- Nhãn "Mới" ---------- */
  function saveNews(form) {
    if (ui.me?.role !== 'admin') return fail('Chỉ Admin được gắn nhãn "Mới".');
    const today = stampNow().slice(0, 10), field = (name) => form.elements[name];
    const list = getMenuItems().map(({ id, name }) => {
      const on = field(`on:${id}`)?.checked, picked = field(`date:${id}`)?.value;
      return { id, name, date: on ? picked || today : '', note: field(`note:${id}`)?.value.trim().slice(0, 300) ?? '' };
    });
    return run(async () => {
      await saveTags(list);
      ui.news.saved = true;
      note('Cập nhật nhãn Mới', 'Menu', list.filter((t) => t.date).map((t) => `${t.name} (${t.date})`).join(', ') || 'tắt hết');
    });
  }

  document.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-sform]');
    if (!form) return;
    e.preventDefault();
    if (form.dataset.sform === 'newtags') return saveNews(form);
    FORMS[form.dataset.sform]?.(form);
  });

  document.addEventListener('change', (e) => {
    if (e.target.name === 'date_mode') {   // chỉ cho nhập ngày khi chọn "Tùy chọn"
      const { form } = e.target;
      const custom = e.target.value === 'custom';
      form.elements.date_from.disabled = !custom;
      form.elements.date_to.disabled = !custom;
      return;
    }
    if (e.target.matches?.('[data-audit]')) { ui.audit[e.target.dataset.audit] = e.target.value; rerender({ keep: true }); return; }
    const box = e.target.closest('[data-task-toggle]');
    if (!box) return;
    const index = Number(box.dataset.taskToggle);
    run(async () => { ui.tasks = await mutateTasks((list) => list.map((t, k) => (k === index ? { ...t, enabled: box.checked } : t))); note(box.checked ? 'Bật tác vụ CRM' : 'Tắt tác vụ CRM', ui.tasks[index]?.tab_name); });
  });

  return {
    view() {
      ui.me = getMe();
      ui.months = getMonths();
      ui.news.items = getMenuItems().map((item) => ({ ...item, date: isNew(item.id) ? tagOf(item.id).date : '', note: tagOf(item.id)?.note ?? '' }));
      if (!ui.loaded && !ui.loading) {
        loadAll();
        return html`<p class="muted" role="status">Đang tải thiết lập…</p>`;
      }
      return ui.loading ? html`<p class="muted" role="status">Đang tải thiết lập…</p>` : settingsView(ui);
    },
    /** Đọc lại toàn bộ khi người dùng đăng xuất/đăng nhập. */
    reset() { clearTimeout(timer); Object.assign(ui, initial()); },   // đăng xuất: xóa sạch dữ liệu của người trước (tài khoản, nhật ký, lượt truy cập…)
  };
}
