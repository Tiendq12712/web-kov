import { loadMonths, reloadMonths, loadMonth, loadReport, hasReport, clearCache, snapshotData, restoreData, hasPbi, loadPbi, hasLibrary, loadLibrary, hasHr, loadHr, hasCalls, loadCalls, hasDetail, loadDetail, loadDetailFor, hasScores, loadScores, hasAddons, loadAddons, hasZalo, loadZalo } from './data.js';
import { CONFIG } from './config.js';
import { tabIcon, buildNav, isLocked } from './app/nav.js';
import { hooks } from './app/hooks.js';
import { taskStats } from './tasks.js';
import { shareMonth, sharePerson } from './app/filters.js';
import { ensureHeard, markHeard } from './app/heard.js';
import { prepareReport } from './app/reportExport.js';
import { todoControl, todoAlerts, preloadDetail, currentSla } from './app/background.js';
import { renderToday } from './app/today.js';
import { readHash, readLast, writeHash } from './app/route.js';
import { state, resetUserData, saveCoachPref, latestAsOf, myCode, team, kpiNames, kpiPeople } from './app/state.js';
import { getSession, getRemembered, signIn, signOut, loadGis, requireConsentNext, needsConsent, hasFreshToken } from './auth.js';
import { saveSnapshot, loadSnapshot, clearSnapshot } from './snapshot.js';
import { loadAccounts, findAccount, canOpenSettings } from './directory.js';
import { html, mount } from './dom.js';
import { monthLabel } from './format.js';
import { overviewView, memberRowsView } from './views/overview.js';
import { qualityWarnings, acceptQuality } from './quality.js';
import { callScoreView } from './views/callScores.js';
import { listenView } from './views/listen.js';
import { logAction } from './audit.js';
import { logVisit } from './visits.js';
import { jobTypeView } from './views/jobType.js';
import { teamView, rowsView } from './views/team.js';
import { detailView } from './views/detail.js';
import { hotlineBlock } from './views/timesheet.js';
import { zaloView, zaloRowsView } from './views/zalo.js';
import { workView, workRowsView, divideOutView } from './views/work.js';
import { reportView, reportRowsView, reportDetailView } from './views/report.js';
import { connectView } from './views/connect.js';
import { connectCallsView } from './views/connectCalls.js';
import { shiftsView } from './views/shifts.js';
import { isNew, isFresh, markSeen, tagOf, loadTags } from './newTags.js';
import { mergeCalls } from './shifts.js';
import { segmentView } from './views/segment.js';
import { addonView } from './views/addons.js';
import { addonDetailView } from './views/addonDetail.js';
import { slaDetailView } from './views/slaDetail.js';
import { controlView } from './views/control.js';
import { transferView } from './views/transfer.js';
import { workdaysByCode } from './report.js';
import { createSettings } from './settingsController.js';
import { slaView } from './views/sla.js';
import { cinfoView, DEFAULT_FILTERS } from './views/cinfo.js';
import { ensureEvals, setEval } from './app/mismatchEval.js';
import { trendView } from './views/trend.js';
import { loadHistory, recordHistory, buildSnapshot } from './history.js';
import { buildTodo } from './todo.js';
import { coachFor } from './coach.js';
import { coachFloat } from './views/coach.js';
import { libraryView, libraryListView, CHECK_ICON } from './views/library.js';
import { hrView, hrRowsView } from './views/hr.js';
import { summarizeMonth, callMonths } from './compare.js';
import { compareAddonMonths } from './addonDetail.js';
import { ADDONS } from './segment.js';
import { compareView } from './views/compare.js';
import { findMember, showWelcome, hideWelcome } from './welcome.js';
import { playIntro, resetIntro } from './motion.js';
import { rememberTodoOpen } from './views/todo.js';
import { startTour, tourSeen } from './tour.js';
import { openGuide } from './guide.js';
import { decorateTables, handleExportClick } from './export.js';
import { initTips } from './tip.js';
import { startNoel } from './noel.js';
import { startTet, inSeason as tetSeason } from './tet.js';
import { initZoom } from './zoom.js';
import './mobileShell.js';
import { applyTableSorts } from './tableSort.js';

const $ = (id) => document.getElementById(id);
const els = { view: $('view'), tabs: $('tabs'), detail: $('detail'), bottomNav: $('bottom-nav'), logout: $('logout'), welcome: $('welcome') };

/* ---------- Render ---------- */
let navModel = [];

/** Cùng một danh sách: thanh ngang trên desktop, thanh dưới cùng trên mobile. */
function renderTabs() {
  navModel = buildNav(monthList);
  const active = (n) => (n.items ? n.items.some((i) => i.id === state.tab) : n.id === state.tab);
  const label = (n, short) => {
    const cur = n.items?.find((i) => i.id === state.tab);
    return cur ? `${n.name}: ${cur.short}` : (short ? n.short : n.name);
  };
  const attrs = (n) => (n.items ? html`data-nav-group="${n.id}" aria-haspopup="menu" aria-expanded="false"` : html`data-tab="${n.id}"`);
  const cur = (n) => (active(n) ? html`aria-current="page"` : '');
  const gray = (n) => (n.paused ? 'is-paused' : '');
  const dot = (n) => ((n.items ? n.items.some((i) => isFresh(i.id)) : isFresh(n.id)) ? 'has-new' : '');   // nhóm có mục mới thì nút nhóm có chấm
  const tag = (id) => (isFresh(id) ? html`<span class="tag-new">Mới</span>` : '');
  mount(els.tabs, html`${navModel.map((n) => html`
    <button class="tab ${n.items ? 'tab--group' : ''} ${gray(n)} ${dot(n)}" type="button" title="${label(n)}" ${attrs(n)} ${cur(n)}>${tabIcon(n.icon ?? n.id)}<span class="tab__label">${label(n)}</span>${n.items ? '' : tag(n.id)}${n.items ? html`<span class="tab__caret" aria-hidden="true">▾</span>` : ''}</button>${n.items ? html`
    <div class="tab-sub" role="group" aria-label="${n.name}"><p class="tab-title" aria-hidden="true">${n.name}</p>${n.items.map((i) => html`
      <button class="tab tab--sub ${gray(i)} ${dot(i)}" type="button" title="${i.locked ? `${i.name} (đang điều chỉnh lại)` : i.name}" ${i.locked ? 'disabled' : ''} data-tab="${i.id}" ${i.id === state.tab ? html`aria-current="page"` : ''}>${tabIcon(i.id)}<span class="tab__label">${i.name}</span>${tag(i.id)}</button>`)}</div>` : ''}`)}`);
  mount(els.bottomNav, html`${navModel.map((n) => html`
    <button class="bottom-nav__item ${gray(n)} ${dot(n)}" type="button" ${attrs(n)} ${cur(n)}>
      <span class="bottom-nav__icon">${tabIcon(n.icon ?? n.id)}</span><span>${n.items ? (n.items.find((i) => i.id === state.tab)?.short ?? n.short) : n.short}</span>
    </button>`)}`);
}

/** Nút trong trang dẫn tới mục đang điều chỉnh lại (Xem chi tiết, Coach…): người không phải Admin thấy xám, không bấm được. */
function lockPaused(root) {
  root.querySelectorAll('[data-tab], [data-goto-listen], [data-goto-callctl]').forEach((el) => {
    const tab = el.dataset.tab ?? (el.hasAttribute('data-goto-listen') ? 'listen' : 'callctl');
    if (isLocked(tab)) Object.assign(el, { disabled: true, title: 'Mục đang điều chỉnh lại' }).classList.add('is-paused');
  });
}

/* ---------- Menu thả xuống (nhóm điều hướng, tài khoản) ---------- */
const popmenu = $('popmenu'), accountMenu = $('account-menu'), accountBtn = $('user');
const sideMenu = matchMedia('(min-width: 901px)');   // trùng mốc trong css/layout-side.css
function closeMenus() {
  popmenu.hidden = true; accountMenu.hidden = true;
  accountBtn.setAttribute('aria-expanded', 'false');
  document.querySelectorAll('[data-nav-group][aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
}
function placeMenu(menu, anchor, { align = 'left' } = {}) {
  const r = anchor.getBoundingClientRect(), w = menu.offsetWidth, margin = 8;
  const fromBottom = Boolean(anchor.closest('#bottom-nav'));
  if (sideMenu.matches && anchor.closest('.topbar')) {   // menu cột trái: mở sang bên phải nút bấm, không tràn đáy màn hình
    menu.style.left = `${r.right + 12}px`;
    menu.style.bottom = 'auto';
    menu.style.top = `${Math.max(margin, Math.min(r.top, innerHeight - menu.offsetHeight - margin))}px`;
    return;
  }
  const left = align === 'right' ? r.right - w : r.left + r.width / 2 - (fromBottom ? w / 2 : r.width / 2);
  menu.style.left = `${Math.max(margin, Math.min(left, innerWidth - w - margin))}px`;
  if (fromBottom) { menu.style.top = 'auto'; menu.style.bottom = `${innerHeight - r.top + 6}px`; }
  else { menu.style.bottom = 'auto'; menu.style.top = `${r.bottom + 4}px`; }
}
function openNavMenu(btn) {
  const was = btn.getAttribute('aria-expanded') === 'true';
  closeMenus();
  if (was) return;
  const g = navModel.find((n) => n.id === btn.dataset.navGroup);
  popmenu.innerHTML = html`${g.items.map((i) => html`<button class="menu__item menu__item--rich ${i.paused ? 'is-paused' : ''}" type="button" role="menuitem" ${i.locked ? 'disabled' : ''} data-tab="${i.id}" ${i.id === state.tab ? html`aria-current="page"` : ''}><span class="menu__icon">${tabIcon(i.id)}</span><span class="menu__text"><strong>${i.name}${isFresh(i.id) ? html` <span class="tag-new">Mới</span>` : ''}</strong>${i.desc ? html`<small>${i.desc}</small>` : ''}</span></button>`)}`.toString();
  popmenu.hidden = false;
  placeMenu(popmenu, btn);
  btn.setAttribute('aria-expanded', 'true');
}
function toggleAccountMenu() {
  const was = !accountMenu.hidden;
  closeMenus();
  if (was) return;
  accountMenu.hidden = false;
  placeMenu(accountMenu, accountBtn, { align: 'right' });
  accountBtn.setAttribute('aria-expanded', 'true');
}
document.addEventListener('click', (e) => {
  const gl = e.target.closest('[data-goto-listen]'), gc = e.target.closest('[data-goto-callctl]');
  if (gl) { sharePerson(gl.dataset.gotoListen); return setTab('listen'); }
  if (gc) { sharePerson(gc.dataset.gotoCallctl); return setTab('callctl'); }
  if (e.target.closest('[data-refresh-login]')) { refreshSession({ interactive: true }); return; }
  const prep = e.target.closest('[data-prep]');
  if (prep) { prepareReport(prep); return; }
  const csq = e.target.closest('[data-cs-q]');
  if (csq) { state.callctl.q = csq.dataset.csQ; return renderView(); }
  if (e.target.closest('[data-dq-accept]')) { const dq = state.segmentM.data ?? state.segment.data; if (dq) acceptQuality(dq); return renderView(); }
  if (e.target.closest('[data-nav-group]')) return openNavMenu(e.target.closest('[data-nav-group]'));
  if (e.target.closest('#user')) return toggleAccountMenu();
  closeMenus();   // bấm ra ngoài hoặc chọn một mục: đóng menu (mục vẫn được các xử lý khác thực hiện)
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });
window.addEventListener('resize', closeMenus);

/** Dải cảnh báo chất lượng dữ liệu chi tiết (chỉ quản lý thấy) đặt trên đầu báo cáo dùng Data Txx. */
function withQuality(tab, detail, view) {
  if (state.me?.role === 'member') return view;
  const warns = qualityWarnings(detail, { tab });
  if (!warns.length) return view;
  return html`<div class="notice dq" role="alert">${warns.map((w) => html`<p><strong>⚠️ Chất lượng dữ liệu:</strong> ${w.text}</p>`)}<button class="btn btn--ghost" type="button" data-dq-accept>Bỏ qua, dùng số hiện tại làm mốc</button></div>${view}`;
}

/** Tải một tab theo yêu cầu rồi nhớ lại; dùng chung cho Công việc và Năng suất. */
function lazyTab(slice, tab, loader, render) {
  if (slice.data) return render(slice.data);
  if (slice.error) return html`<p class="notice" role="alert">${slice.error}</p>`;
  if (!slice.loading) {
    slice.loading = true;
    const month = state.month;
    let lost = false;   // hết phiên: dừng ở đây, vẽ lại sẽ gọi Google tiếp bằng token hỏng (401 lặp lại → 429); làm mới phiên xong mới tải lại
    loader(month)
      .then((data) => { if (month === state.month) slice.data = data; })
      .catch((err) => { if (err.code === 'auth') { lost = true; authLost(err.message); } else slice.error = err.message; })
      .finally(() => { slice.loading = false; if (!lost && state.tab === tab && state.month === month) renderView(); });
  }
  return html`<div class="loading" role="status"><p class="muted">Đang tải dữ liệu… lần đầu có thể mất vài giây, các lần sau sẽ nhanh hơn.</p><div class="loading__bar"><i></i></div></div>`;
}

/**
 * Vẽ lại mà giữ nguyên chữ đang nhập dở trong các ô (form Thiết lập…): dùng cho các lần vẽ lại tự động
 * (lấy lại tiêu điểm cửa sổ, làm mới token, job xong) — không dùng sau khi người dùng bấm Lưu/Thêm.
 */
function withKeptInputs(render) {
  const key = (el) => `${el.form?.dataset.sform ?? ''}|${el.form?.dataset.key ?? ''}|${el.name || el.id}`;
  const saved = [...els.view.querySelectorAll('input, textarea, select')].filter((el) => el.name || el.id)
    .map((el) => ({ key: key(el), value: el.value, checked: el.checked, focused: el === document.activeElement, caret: el.selectionStart }));
  render();
  const fresh = new Map([...els.view.querySelectorAll('input, textarea, select')].filter((el) => el.name || el.id).map((el) => [key(el), el]));
  for (const s of saved) {
    const el = fresh.get(s.key);
    if (!el || el.type === 'password' && !s.value) continue;
    if (el.type === 'checkbox' || el.type === 'radio') continue;   // trạng thái bật/tắt lấy từ dữ liệu mới
    if (el.value !== s.value) el.value = s.value;
    if (s.focused) { el.focus(); try { el.setSelectionRange(s.caret, s.caret); } catch { /* ô không hỗ trợ con trỏ */ } }
  }
}

let baseTitle = document.title;
const applyTitle = () => { document.title = baseTitle; };

const renderWork = () => {
  // Ngành hàng lấy từ data chi tiết (cột Product); đang tải thì báo "đang tải", chưa có link thì để trống.
  const loaded = hasDetail() ? lazyTab(state.segmentM, 'work', (m) => loadDetailFor([m]), (d) => d) : null;
  const industry = hasDetail() && !state.segmentM.error ? (loaded?.rows ? { rows: loaded.rows, month: state.month } : { loading: true }) : undefined;
  return workView(state.data.work, state.work, kpiPeople(), state.data.teams.map(({ id, name }) => ({ id, name })), industry, state.me.role !== 'member');
};

/** Tổng quan cũng cần dữ liệu năng suất: tải nền (không chặn trang), có rồi thì vẽ lại. Không có hoặc lỗi thì bỏ qua phần đó. */
function preloadReport() {
  const r = state.report;
  if (r.data) return r.data;
  if (hasReport(state.month) && !r.loading && !r.error) {
    r.loading = true;
    const month = state.month;
    loadReport(month)
      .then((data) => { if (month === state.month) r.data = data; })
      .catch((err) => { r.error = err.message; })
      .finally(() => { r.loading = false; if (state.tab === 'overview' && state.month === month) renderView(); });
  }
  return null;
}

/** Báo cáo năng suất tải theo yêu cầu (lần đầu mở tab) rồi được nhớ lại. */
const renderReport = () => lazyTab(state.report, 'report', loadReport, (data) => reportView(data, state.report, kpiNames()));

const canSettings = () => canOpenSettings(state.me?.role);

/** Thống kê công việc hỗ trợ của tháng cho Tổng quan (quản lý): null = đang tải, undefined = không có dữ liệu chi tiết. */
let tasksMemo = { data: null, month: null, value: null };
function overviewTasks() {
  if (!hasDetail() || state.me.role === 'member' || state.segmentM.error) return undefined;
  const d = state.segmentM.data;
  if (!d) return null;
  if (tasksMemo.data !== d || tasksMemo.month !== state.month) tasksMemo = { data: d, month: state.month, value: taskStats(d.rows.filter((r) => r.month === state.month && r.status !== 'Hủy')) };
  return tasksMemo.value;
}

/** Cuộc gọi 3CX và hotline cho trang Khung giờ gọi; hotline lỗi (trừ hết phiên) thì vẫn vẽ phần 3CX. */
const loadSlots = () => Promise.all([
  loadCalls(),
  hasZalo() ? loadZalo().catch((err) => { if (err.code === 'auth') throw err; return { error: err.message }; }) : null,
]).then(([calls, zalo]) => ({ calls: mergeCalls(calls.calls, zalo?.hotline?.calls), hotlineError: zalo?.error ?? '' }));

/** Trang đang mở -> { view, title }. */
function currentPage() {
  const t = team();
  if (state.tab === 'overview') {
    state.todo = buildTodo({ me: state.me, found: findMember(state.me.email, state.data.teams, state.me.name, state.me.code), data: state.data, report: state.report.data, pbi: state.cinfo.data, control: todoControl(), alerts: todoAlerts(), sla: state.data.work?.backlogAll ? currentSla() : null });
  }
  const report = preloadReport();   // ngày công và năng suất lấy từ file năng suất, nên luôn tải nền
  if (state.tab === 'me') return { view: renderToday(report), title: 'Hôm nay của tôi' };
  if (state.tab === 'settings') return { view: settings.view(), title: 'Thiết lập' };
  if (state.tab === 'report') return { view: renderReport(), title: 'Năng suất' };
  if (state.tab === 'xfer' && state.me.role !== 'member' && hasDetail()) return { view: lazyTab(state.segment, 'xfer', loadDetail, (d) => withQuality('xfer', d, transferView({ rows: d.rows, months: d.months }, state.xfer))), title: 'Chuyển Offline → Online' };
  if (state.tab === 'jobs' && state.me.role !== 'member' && hasDetail()) return { view: lazyTab(state.segment, 'jobs', loadDetail, (d) => withQuality('jobs', d, jobTypeView(d, state.jobs, { names: kpiNames() }))), title: 'Theo loại công việc' };
  if (state.tab === 'listen' && state.me.role !== 'member' && hasDetail()) { ensureHeard(); state.listen.hasScores = hasScores(); }
  if (state.tab === 'listen' && state.me.role !== 'member' && hasDetail()) return { view: lazyTab(state.segment, 'listen', loadDetail, (d) => withQuality('listen', d, listenView(d, state.listen, { names: kpiNames() }))), title: 'Chọn call nghe lại' };
  if (state.tab === 'callctl' && hasScores()) return { view: lazyTab(state.callctl, 'callctl', loadScores, (d) => callScoreView(d, state.callctl, { manager: state.me.role !== 'member', code: myCode(), names: kpiNames() })), title: 'Kiểm soát call' };
  if (state.tab === 'control' && hasDetail()) return { view: lazyTab(state.segmentM, 'control', (m) => loadDetailFor([m]), (d) => withQuality('control', d, controlView(d, state.control, { manager: state.me.role !== 'member', code: myCode(), names: kpiNames(), month: state.month }))), title: 'Kiểm soát' };
  if (state.tab === 'addondetail' && hasDetail()) return { view: lazyTab(state.segmentM, 'addondetail', (m) => loadDetailFor([m]), (d) => addonDetailView(d, state.addonD, { manager: state.me.role !== 'member', code: myCode(), names: kpiNames(), month: state.month, members: state.data.teams.flatMap((t) => t.members) })), title: 'Chi tiết Add-on' };
  if (state.tab === 'zalo' && hasZalo() && hasDetail()) return { view: lazyTab(state.zalo, 'zalo', () => Promise.all([loadZalo(), loadDetail()]).then(([zalo, detail]) => ({ zalo, detail })), (d) => zaloView(d, { names: kpiNames(), manager: state.me.role !== 'member', filters: state.zalo.f, month: state.zalo.month })), title: 'Zalo & Hotline' };
  if (state.tab === 'addon' && hasAddons()) return { view: lazyTab(state.addons, 'addon', loadAddons, (d) => addonView(d, state.addons, { manager: state.me.role !== 'member', code: myCode(), names: kpiNames() })), title: 'Add-on' };
  if (state.tab === 'segment' && state.me.role !== 'member' && hasDetail()) return { view: lazyTab(state.segment, 'segment', loadDetail, (data) => withQuality('segment', data, segmentView(data, state.segment))), title: 'Phân tích tệp data' };
  if (state.tab === 'connect' && state.me.role !== 'member') {
    const view = hasCalls()
      ? lazyTab(state.calls, 'connect', loadCalls, (data) => connectCallsView(data, state.connect, state.month, kpiNames()))
      : lazyTab(state.report, 'connect', loadReport, (data) => connectView(data, state.connect, kpiNames()));
    return { view, title: 'Chất lượng kết nối' };
  }
  if (state.tab === 'slots' && hasCalls()) return { view: lazyTab(state.slots, 'slots', loadSlots, (d) => shiftsView(d, state.slots, { manager: state.me.role !== 'member', code: myCode(), names: kpiNames() })), title: 'Khung giờ gọi' };
  if (state.tab === 'hr' && hasHr()) return { view: lazyTab(state.hr, 'hr', loadHr, (d) => hrView(d, state.hr, { manager: state.me.role !== 'member', code: myCode() })), title: 'Phép năm' };
  if (state.tab === 'library' && hasLibrary()) return { view: lazyTab(state.library, 'library', loadLibrary, (d) => libraryView(d, state.library)), title: 'Thư viện' };
  if (state.tab === 'compare' && state.me.role !== 'member' && monthList.length > 1) return { view: renderCompare(), title: 'So sánh tháng' };
  if (state.tab === 'trend' && state.me.role !== 'member') { preloadPbi(); return { view: lazyTab(state.trend, 'trend', loadHistory, (h) => trendView(h, state.trend, { manager: state.me.role !== 'member', code: myCode(), pbi: state.cinfo.data })), title: 'Xu hướng' }; }
  if (state.tab === 'cinfo' && state.me.role !== 'member') ensureEvals();
  if (state.tab === 'cinfo') return { view: lazyTab(state.cinfo, 'cinfo', loadPbi, (d) => cinfoView(d, state.cinfo.f, { evals: state.cinfo.evals, evalNotice: state.cinfo.evalNotice, evalOpen: state.cinfo.evalOpen, manager: state.me.role !== 'member', code: state.me.code ?? findMember(state.me.email, state.data.teams, state.me.name)?.member.code })), title: 'Customer Info' };
  if (state.tab === 'sla') {
    const manager = state.me.role !== 'member';
    const detail = hasDetail() ? lazyTab(state.segmentM, 'sla', (m) => loadDetailFor([m]), (d) => withQuality('sla', d, slaDetailView(d, { month: state.month, manager, code: myCode(), names: kpiNames() }))) : '';
    return { view: html`${detail}${slaView(currentSla(), { manager, code: state.me.code ?? findMember(state.me.email, state.data.teams, state.me.name)?.member.code })}`, title: 'SLA' };
  }
  if (state.tab === 'work') return { view: renderWork(), title: 'Theo dõi công việc' };
  if (t) return { view: teamView(t, state), title: t.name };
  state.tasks = overviewTasks();
  state.slaNow = state.data.work?.backlogAll ? currentSla() : null;
  return { view: overviewView(state.data, state, report), title: 'Tổng quan' };
}

/** Tab phụ thuộc vào tháng đang xem (Tổng quan, các team, Công việc, SLA, Năng suất) mới có ô chọn tháng; các tab khác (Customer Info, Xu hướng, So sánh, Chia sẻ, Thiết lập) thì không. */
const isMonthly = (tab) => ['overview', 'me', 'work', 'sla', 'report', 'control', 'addondetail'].includes(tab) || (tab === 'connect' && !hasCalls()) || Boolean(state.data?.teams.some((t) => t.id === tab));

/** Ô chọn tháng nằm trong nội dung của tab (không đặt ở thanh trên cùng). */
function monthBar() {
  if (!monthList.length) return '';
  const prep = state.tab === 'overview' && state.me?.role !== 'member';   // quản lý: xuất báo cáo tuần/tháng gửi cấp trên
  return html`<div class="monthbar"><label for="month">Tháng báo cáo</label>
    <select id="month" class="select">${monthList.map((m) => html`<option value="${m.month}" ${m.month === state.month ? 'selected' : ''}>${monthLabel(m.month)}</option>`)}</select>
    ${prep ? html`<span class="monthbar__reports" role="group" aria-label="Xuất báo cáo gửi quản lý"><span class="muted">Báo cáo gửi quản lý:</span>
      ${[['week', 'Tuần'], ['month', 'Tháng']].map(([per, name]) => html`<span class="reportbtn">${name}
        <button class="export-btn" type="button" data-prep="${per}:xlsx" title="Xuất báo cáo ${name.toLowerCase()} ra Excel">Excel</button><button class="export-btn" type="button" data-prep="${per}:pdf" title="Xuất báo cáo ${name.toLowerCase()} ra PDF">PDF</button></span>`)}</span>` : ''}</div>`;
}

/** Nhân vật nổi ở góc: hiện ở các tab xem số liệu; ẩn ở Chia sẻ/Thiết lập (tránh che ô soạn tin). */
function renderCoach() {
  const el = $('coach');
  const show = CONFIG.coachEnabled && state.me && state.data && state.tab !== 'settings';
  state.coach = show ? coachFor({ me: state.me, found: findMember(state.me.email, state.data.teams, state.me.name, state.me.code), data: state.data, bump: state.coachBump }) : null;
  mount(el, state.coach ? coachFloat(state.coach, state.coachPref) : html``);
  lockPaused(el);
}

function renderView() {
  if (!state.me) return;   // đang ở màn hình đăng nhập: tải xong muộn không được vẽ đè lên
  if (!state.data) {   // chưa có báo cáo nào: chỉ còn trang Thiết lập (dành cho Admin / Quản trị)
    els.tabs.replaceChildren();
    els.bottomNav.replaceChildren();
    mount(els.view, settings.view());
    baseTitle = 'Thiết lập · Report SC ONLINE'; applyTitle();
    return;
  }
  if (isLocked(state.tab)) state.tab = 'overview';   // mở bằng đường dẫn hay tab nhớ lần trước cũng không vào được mục đang điều chỉnh lại
  const page = currentPage();
  const monthly = isMonthly(state.tab);
  const news = isNew(state.tab) ? tagOf(state.tab).note : '';
  mount(els.view, html`${monthly ? monthBar() : ''}${news ? html`<p class="notice whatsnew"><span class="tag-new">Mới</span> ${news}</p>` : ''}${page.view}`);
  markSeen(state.tab);   // đã mở mục này thì nhãn trên menu mất với người đang xem
  renderTabs();
  ensureTags();
  lockPaused(els.view);
  applyTableSorts(els.view);
  renderCoach();
  baseTitle = monthly ? `${page.title} · ${monthLabel(state.month)} · Report SC ONLINE` : `${page.title} · Report SC ONLINE`;
  applyTitle();
  writeHash();
  playIntro(els.view, introKey());
}

/** Đọc danh sách nhãn "Mới" một lần mỗi phiên; đọc không được thì dùng nhãn ban đầu trong cấu hình. */
let tagsAsked = false;
function ensureTags() {
  if (tagsAsked || !state.me) return;
  tagsAsked = true;
  loadTags().then((list) => { if (list.length) renderView(); }).catch(() => {});
}

/** Chạy lại hiệu ứng mở trang (giao diện Nổi khối): sau màn hình chờ hoặc thẻ chào mừng. */
function replayIntro() { resetIntro(); playIntro(els.view, introKey()); }

/** Khi khóa này đổi thì hiệu ứng mở trang chạy lại. Chất lượng kết nối có bộ lọc riêng (kiểu xem, tháng, ngưỡng) nên tính cả vào. */
function introKey() {
  const c = state.connect;
  return `${state.tab}|${state.month}${state.tab === 'connect' ? `|${[c.view, c.month, c.shortSec, c.longSec, c.region, c.rhythmPerson].join('|')}` : ''}`;
}

async function setMonth(ym, { boot = false } = {}) {
  state.month = ym;
  shareMonth(ym);   // các báo cáo phân tích theo tháng cũng chuyển sang tháng vừa chọn
  if (!boot) mount(els.view, html`${isMonthly(state.tab) ? monthBar() : ''}<p class="muted" role="status">Đang tải dữ liệu từ Google Sheet…</p>`);
  let report = null;
  try {
    // Lúc khởi động: tải song song KPI + năng suất để hiện đủ một lần, không nhảy số.
    const [data, rep] = await Promise.all([
      loadMonth(ym),
      boot && hasReport(ym) ? (setBoot('Đang tải báo cáo năng suất…', 3), loadReport(ym).catch(() => null)) : null,
    ]);
    state.data = data;
    report = rep;
  } catch (err) {
    return err.code === 'auth' ? authLost(err.message) : showError(err.message);
  }
  Object.assign(state.report, { data: report, error: '', query: '' });
  Object.assign(state.segmentM, { data: null, error: '', loading: false });   // chi tiết data theo tháng: tải lại cho tháng mới
  state.work.query = '';
  const validTab = (state.tab === 'me' && findMember(state.me.email, state.data.teams, state.me.name, state.me.code)) || (state.tab === 'work' && state.data.work) || (state.tab === 'settings' && canSettings()) || (state.tab === 'sla' && state.data.work?.backlogAll) || (state.tab === 'cinfo' && hasPbi()) || (state.tab === 'library' && hasLibrary()) || (state.tab === 'hr' && hasHr()) || (state.tab === 'trend' && state.me.role !== 'member') || (state.tab === 'compare' && state.me.role !== 'member' && monthList.length > 1) || (state.tab === 'report' && hasReport(ym)) || (state.tab === 'connect' && state.me.role !== 'member' && (hasCalls() || hasReport(ym))) || (state.tab === 'segment' && state.me.role !== 'member' && hasDetail()) || (state.tab === 'addon' && hasAddons()) || (state.tab === 'slots' && hasCalls()) || (state.tab === 'zalo' && hasZalo() && hasDetail()) || (state.tab === 'addondetail' && hasDetail()) || (state.tab === 'control' && hasDetail()) || (state.tab === 'callctl' && hasScores()) || (state.tab === 'listen' && state.me.role !== 'member' && hasDetail()) || (state.tab === 'jobs' && state.me.role !== 'member' && hasDetail()) || (state.tab === 'xfer' && state.me.role !== 'member' && hasDetail()) || team();
  if (state.tab !== 'overview' && !validTab) state.tab = 'overview';
  renderView();
}

Object.assign(hooks, { renderView, authLost, setTab });   // để các module trong js/app gọi lại được

function setTab(tab) {
  state.tab = tab;
  if (tab === 'trend') state.trend.error = '';
  state.query = '';
  renderView();
  window.scrollTo({ top: 0 });
  els.view.scrollTo({ top: 0 });   // điện thoại: nội dung cuộn trong khung #view
}

/* ---------- Chi tiết nhân sự ---------- */
/** Sao chép link tài liệu vào bộ nhớ tạm; nút đổi chữ báo kết quả trong 1,5 giây. */
async function copyLink(btn) {
  const url = btn.dataset.copyLink;
  let ok = false;
  try { await navigator.clipboard.writeText(url); ok = true; } catch {
    const box = Object.assign(document.createElement('textarea'), { value: url });   // trình duyệt chặn Clipboard API: dùng cách cũ
    box.style.cssText = 'position:fixed;opacity:0'; document.body.append(box); box.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    box.remove();
  }
  const old = btn.dataset.html ?? btn.innerHTML;
  btn.dataset.html = old;
  btn.innerHTML = ok ? CHECK_ICON : '✕';
  btn.title = ok ? 'Đã sao chép' : 'Không chép được';
  btn.classList.toggle('is-copied', ok);
  clearTimeout(btn._t);
  btn._t = setTimeout(() => { btn.innerHTML = old; btn.title = 'Sao chép link'; btn.classList.remove('is-copied'); }, 1500);
}

/** Số liệu hotline dưới bảng ngày công: nạp sau khi mở ngăn chi tiết để ngăn hiện ngay. */
function fillHotline() {
  const box = els.detail.querySelector('[data-hotline]');
  if (!box || !hasZalo()) return;
  loadZalo()
    .then((zalo) => { if (box.isConnected) mount(box, hotlineBlock(zalo.hotline?.calls, box.dataset)); })
    .catch((err) => { if (err.code === 'auth') authLost(err.message); else box.textContent = `Chưa đọc được số liệu hotline: ${err.message}`; });
}

function openMember(ref, { timesheet = false } = {}) {
  const [teamId, code] = ref.split(':');
  const t = state.data?.teams.find((x) => x.id === teamId);
  const member = t?.members.find((m) => m.code === code);
  if (!member) return;   // dữ liệu vừa được làm mới trong lúc bấm
  const workdays = state.report.data ? workdaysByCode(state.report.data).get(member.code) : undefined;
  mount(els.detail, detailView(t, member, workdays, state.report.data));
  els.detail.showModal();
  fillHotline();
  if (timesheet) {   // mở sẵn bảng công và cuộn tới đó
    const sheet = els.detail.querySelector('details.timesheet');
    if (sheet) { sheet.open = true; sheet.scrollIntoView({ block: 'start' }); }
  }
}

function openReportMember(code, { timesheet = false } = {}) {
  mount(els.detail, reportDetailView(state.report.data, code, kpiNames()));
  els.detail.showModal();
  fillHotline();
  if (timesheet) {   // mở sẵn bảng công của nhân sự
    const sheet = els.detail.querySelector('details.timesheet');
    if (sheet) { sheet.open = true; sheet.scrollIntoView({ block: 'start' }); }
  }
}

/* ---------- Nút xuất Excel/PDF cho mọi bảng (gắn lại mỗi khi nội dung đổi) ---------- */
let exportQueued = false;
const exportObserver = new MutationObserver(() => {
  if (exportQueued) return;
  exportQueued = true;
  setTimeout(() => { exportQueued = false; decorateTables(els.view); decorateTables(els.detail); }, 60);
});
initTips();
if (!tetSeason(new Date())) startNoel();   // đang mùa Tết thì không trang trí Noel
startTet();
initZoom();
exportObserver.observe(els.view, { childList: true, subtree: true });
exportObserver.observe(els.detail, { childList: true, subtree: true });

/* ---------- Sự kiện (ủy quyền, không gắn từng phần tử) ---------- */
document.addEventListener('click', (e) => {
  const hit = (sel) => e.target.closest(sel);
  if (handleExportClick(e)) return;
  if (hit('[data-close]') || e.target === els.detail) return els.detail.close();
  if (hit('[data-tab]')) { e.preventDefault(); els.detail.close(); return setTab(hit('[data-tab]').dataset.tab); }
  if (hit('[data-timesheet]')) return openMember(hit('[data-timesheet]').dataset.timesheet, { timesheet: true });
  if (hit('[data-slots-period]')) { state.slots.period = hit('[data-slots-period]').dataset.slotsPeriod; return renderView(); }
  if (hit('[data-slots-chart]')) { state.slots.chart = hit('[data-slots-chart]').dataset.slotsChart; return renderView(); }
  if (hit('[data-slots-cal]')) { Object.assign(state.slots, { calOpen: !state.slots.calOpen, calMonth: '' }); return renderView(); }
  if (hit('[data-slots-calmonth]')) { state.slots.calMonth = hit('[data-slots-calmonth]').dataset.slotsCalmonth; return renderView(); }
  if (hit('[data-slots-day]')) { Object.assign(state.slots, { date: hit('[data-slots-day]').dataset.slotsDay, calOpen: false }); return renderView(); }
  if (state.slots.calOpen && state.tab === 'slots' && !hit('.slotcal')) { state.slots.calOpen = false; renderView(); }   // bấm ra ngoài thì đóng lịch
  if (hit('[data-zf-clear]')) { state.zalo.f = {}; return renderView(); }
  if (hit('[data-cmp-month]')) { const ym = hit('[data-cmp-month]').dataset.cmpMonth, c = state.compare; c.sel = c.sel.includes(ym) ? c.sel.filter((m) => m !== ym) : [...c.sel, ym]; return renderView(); }
  if (hit('[data-cmp-ak]')) { state.compare.ak = hit('[data-cmp-ak]').dataset.cmpAk; return renderView(); }
  if (hit('[data-cmp-all]')) { state.compare.sel = monthList.map((m) => m.month); return renderView(); }
  if (hit('[data-ad-clear]')) { sharePerson('all'); state.addonD.type = 'all'; return renderView(); }
  if (hit('[data-addon-person]')) { sharePerson(hit('[data-addon-person]').dataset.addonPerson); return renderView(); }
  if (hit('[data-member]')) return openMember(hit('[data-member]').dataset.member);
  if (hit('[data-heat]')) {
    state.heat = hit('[data-heat]').dataset.heat;
    try { localStorage.setItem('kpi.heat2', state.heat); } catch {}
    return renderView();
  }
  if (hit('[data-osort]')) {
    const key = hit('[data-osort]').dataset.osort;
    state.osort = { key, dir: state.osort.key === key && state.osort.dir === 'desc' ? 'asc' : 'desc' };
    return renderView();
  }
  if (hit('[data-coach-slow]')) {   // quản lý: về Tổng quan, lọc "Chậm" và cuộn tới bảng nhân sự
    Object.assign(state, { filter: 'all', mstatus: 'bad', mquery: '' });
    if (state.tab !== 'overview') setTab('overview'); else renderView();
    $('member-rows')?.closest('section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  if (hit('[data-coach-next]')) { state.coachBump += 1; return renderCoach(); }
  if (hit('[data-coach-toggle]')) { state.coachPref.open = !state.coachPref.open; saveCoachPref(); return renderCoach(); }
  if (hit('[data-coach-side]')) { state.coachPref.side = state.coachPref.side === 'right' ? 'left' : 'right'; saveCoachPref(); return renderCoach(); }
  if (hit('[data-copy-link]')) { copyLink(hit('[data-copy-link]')); return; }
  if (hit('[data-lib-cat]')) { state.library.cat = hit('[data-lib-cat]').dataset.libCat; return renderView(); }
  if (hit('[data-hr-status]')) { state.hr.status = hit('[data-hr-status]').dataset.hrStatus; return renderView(); }
  if (hit('[data-trend-range]')) { state.trend.range = hit('[data-trend-range]').dataset.trendRange; return renderView(); }
  if (hit('[data-trend-metric]')) { state.trend.metric = hit('[data-trend-metric]').dataset.trendMetric; return renderView(); }
  if (hit('[data-record-history]')) return recordHistoryNow();
  if (hit('[data-cinfo-clear]')) { state.cinfo.f = { ...DEFAULT_FILTERS }; return renderView(); }
  if (hit('[data-clear-filters]')) { Object.assign(state, { filter: 'all', mstatus: 'all', mquery: '' }); return renderView(); }
  if (hit('[data-tview]')) {
    state.tview = hit('[data-tview]').dataset.tview;
    try { localStorage.setItem('kpi.tview', state.tview); } catch {}
    return renderView();
  }
  if (hit('[data-mstatus]')) { state.mstatus = hit('[data-mstatus]').dataset.mstatus; return renderView(); }
  if (hit('[data-filter]')) { state.filter = hit('[data-filter]').dataset.filter; return renderView(); }
  if (hit('[data-sort]')) {
    const key = hit('[data-sort]').dataset.sort;
    state.sort = { key, dir: state.sort.key === key && state.sort.dir === 'desc' ? 'asc' : 'desc' };
    return renderView();
  }
});

document.addEventListener('keydown', (e) => {
  const row = e.target.closest?.('tr[data-member], tr[data-rmember]');
  if (!row || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault();
  if (row.dataset.rmember) openReportMember(row.dataset.rmember, { timesheet: Boolean(row.closest('.work-table')) }); else openMember(row.dataset.member);
});

// Tìm kiếm chỉ vẽ lại phần thân bảng để giữ focus và tránh render thừa.
document.addEventListener('input', (e) => {
  if (e.target.id === 'zalo-q' && state.zalo.data) {   // chỉ vẽ lại thân bảng để giữ con trỏ gõ
    state.zalo.f = { ...state.zalo.f, q: e.target.value };
    const part = zaloRowsView(state.zalo.data, { names: kpiNames(), filters: state.zalo.f, month: state.zalo.month });
    mount($('zalo-rows'), part.rows);
    applyTableSorts($('view'));   // giữ cách sắp xếp đang chọn sau khi vẽ lại thân bảng
    $('zalo-count').textContent = part.count;
    return;
  }
  if (e.target.id === 'report-search') {
    state.report.query = e.target.value;
    return mount($('report-rows'), reportRowsView(state.report.data, state.report, kpiNames()));
  }
  if (e.target.id === 'member-search') {   // chỉ vẽ lại thân bảng để giữ con trỏ gõ
    state.mquery = e.target.value;
    mount($('member-rows'), memberRowsView(state.data, state, state.report.data));
    $('member-count').textContent = `Hiển thị ${$('member-rows').querySelectorAll('tr.clickable').length}/${state.data.teams.reduce((n, t) => n + (state.filter === 'all' || t.id === state.filter ? t.members.length : 0), 0)} nhân sự`;
    return;
  }
  if (e.target.id?.startsWith('dv-') && $('divide-out')) {   // gợi ý chia data: chỉ vẽ lại bảng kết quả để giữ con trỏ gõ
    state.work.divide[e.target.id.slice(3)] = e.target.value;
    return mount($('divide-out'), divideOutView(state.data.work, state.work));
  }
  if (e.target.id === 'work-search') {
    state.work.query = e.target.value;
    return mount($('work-rows'), workRowsView(state.data.work, state.work, kpiPeople()));
  }
  if (e.target.id === 'addon-search') { state.addons.q = e.target.value; return withKeptInputs(renderView); }
  if (e.target.id === 'hr-search') {   // chỉ vẽ lại phần thân bảng để giữ con trỏ khi gõ
    state.hr.q = e.target.value;
    return mount($('hr-rows'), hrRowsView(state.hr.data, state.hr));
  }
  if (e.target.id === 'lib-search') {   // chỉ vẽ lại danh sách để giữ con trỏ khi gõ
    state.library.q = e.target.value;
    return mount($('lib-list'), libraryListView(state.library.data, state.library));
  }
  if (e.target.id !== 'search') return;
  state.query = e.target.value;
  mount($('rows'), rowsView(team(), state.query, state.sort));
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'xfer-month') { shareMonth(e.target.value); return renderView(); }
  if (e.target.id === 'jt-month') { shareMonth(e.target.value); return renderView(); }
  if (e.target.id === 'jt-product') { state.jobs.product = e.target.value; return renderView(); }
  if (e.target.id === 'jt-tmetric') { state.jobs.metric = e.target.value; return renderView(); }
  if (e.target.id === 'jt-tperson') { state.jobs.person = e.target.value; return renderView(); }
  if (e.target.id === 'jt-job') { state.jobs.job = e.target.value; return renderView(); }
  if (e.target.id === 'ls-heard') { state.listen.heardFilter = e.target.value; return renderView(); }
  if (e.target.matches?.('[data-heard-select]')) return markHeard(e.target);
  if (e.target.id === 'ls-month') { shareMonth(e.target.value); return renderView(); }
  if (e.target.id === 'ls-job') { state.listen.job = e.target.value; return renderView(); }
  if (e.target.id === 'ls-person') { sharePerson(e.target.value); return renderView(); }
  if (e.target.id === 'ls-level') { state.listen.level = e.target.value; return renderView(); }
  if (e.target.id === 'cs-stars') { state.callctl.stars = e.target.value; return renderView(); }
  if (e.target.id === 'cs-has') { state.callctl.has = e.target.value; return renderView(); }
  if (e.target.id === 'cs-err') { state.callctl.err = e.target.value; return renderView(); }
  if (e.target.id === 'cs-sort') { state.callctl.sort = e.target.value; return renderView(); }
  if (e.target.id === 'cs-text') { state.callctl.text = e.target.value; return renderView(); }
  if (e.target.id === 'cs-month') { shareMonth(e.target.value); return renderView(); }
  if (e.target.id === 'cs-person') { sharePerson(e.target.value); return renderView(); }
  if (e.target.dataset?.dv && $('divide-out')) {   // tích Nghỉ / Booking / FnB lỗi
    const d = state.work.divide, list = { off: d.off, booking: d.bookingTo, fnb: d.fnbTo }[e.target.dataset.dv], code = e.target.dataset.code;
    const next = e.target.checked ? [...new Set([...list, code])] : list.filter((c) => c !== code);
    if (e.target.dataset.dv === 'off') d.off = next; else if (e.target.dataset.dv === 'booking') d.bookingTo = next; else d.fnbTo = next;
    return mount($('divide-out'), divideOutView(state.data.work, state.work));
  }
  if (e.target.id === 'ctl-rule') { state.control.rule = e.target.value; return renderView(); }
  if (e.target.id === 'ad-person' || e.target.id === 'ad-person2') { sharePerson(e.target.value); return renderView(); }
  for (const key of ['person', 'month', 'min', 'week', 'from', 'to']) if (e.target.id === `slots-${key}`) { state.slots[key] = e.target.value; return renderView(); }
  if (e.target.id === 'zalo-month') { state.zalo.month = e.target.value; return renderView(); }
  if (e.target.dataset?.zf) { state.zalo.f = { ...state.zalo.f, [e.target.dataset.zf]: e.target.value }; return renderView(); }
  if (e.target.id === 'ad-type' || e.target.id === 'ad-type2') { state.addonD.type = e.target.value; return renderView(); }
  if (e.target.id === 'ctl-person') { sharePerson(e.target.value); return renderView(); }
  if (e.target.id === 'addon-month') { state.addons.month = e.target.value; state.addons.person = 'all'; state.addons.type = 'all'; return renderView(); }
  if (e.target.id === 'addon-type') { state.addons.type = e.target.value; return renderView(); }
  if (e.target.id === 'addon-person') { state.addons.person = e.target.value; return renderView(); }
  if (e.target.id === 'addon-status') { state.addons.status = e.target.value; return renderView(); }
  if (e.target.id === 'seg-source') { state.segment.key = e.target.value; return renderView(); }
  if (e.target.id === 'seg-month') { shareMonth(e.target.value); return renderView(); }
  if (e.target.id === 'connect-month') { state.connect.month = e.target.value; return renderView(); }
  if (e.target.id === 'connect-rperson') { state.connect.rhythmPerson = e.target.value; return renderView(); }
  if (e.target.id === 'connect-short' || e.target.id === 'connect-long') { state.connect[e.target.id === 'connect-short' ? 'shortSec' : 'longSec'] = Number(e.target.value); return renderView(); }
  if (e.target.id === 'hr-region') { state.hr.region = e.target.value; return renderView(); }
  if (e.target.id === 'trend-who') { sharePerson(e.target.value); return renderView(); }
  if (e.target.id === 'month') return setMonth(e.target.value);
  if (e.target.matches?.('[data-mm-check]')) { const box = e.target.closest('[data-mm-multi]'); return setEval(box, { results: [...box.querySelectorAll('[data-mm-check]:checked')].map((c) => c.value) }); }
  if (e.target.matches?.('[data-mm-note]')) return setEval(e.target, { note: e.target.value.trim() });
  const cinfoField = e.target.dataset?.cinfo;
  if (cinfoField) { state.cinfo.f[cinfoField] = e.target.value || (e.target.type === 'date' ? '' : 'all'); return renderView(); }
  const id = e.target.id;
  if (id === 'member-team') { state.filter = e.target.value; return renderView(); }
  if (id === 'member-status') { state.mstatus = e.target.value; return renderView(); }
  if (id === 'member-heat') {
    state.heat = e.target.value;
    try { localStorage.setItem('kpi.heat2', state.heat); } catch {}
    return renderView();
  }
  if (id !== 'week-metric') return;
  state.report.weekMetric = e.target.value;
  renderView();
});

document.addEventListener('click', (e) => {
  const hit = (sel) => e.target.closest(sel);
  if (hit('[data-region]')) { state.report.region = hit('[data-region]').dataset.region; return renderView(); }
  if (hit('[data-wteam]')) { state.work.team = hit('[data-wteam]').dataset.wteam; return renderView(); }
  if (hit('[data-wmatrix]')) { state.work.matrix = hit('[data-wmatrix]').dataset.wmatrix; return renderView(); }
  if (hit('[data-wsort]')) {
    const key = hit('[data-wsort]').dataset.wsort;
    const { sort } = state.work;
    state.work.sort = { key, dir: sort.key === key && sort.dir === 'desc' ? 'asc' : 'desc' };
    return renderView();
  }
  if (hit('[data-addon-clear]')) { Object.assign(state.addons, { type: 'all', person: 'all', status: 'all', q: '' }); return renderView(); }
  if (hit('[data-cview]')) { state.connect.view = hit('[data-cview]').dataset.cview; return renderView(); }
  if (hit('[data-cregion]')) { state.connect.region = hit('[data-cregion]').dataset.cregion; return renderView(); }
  if (hit('[data-daymetric]')) { state.report.dayMetric = hit('[data-daymetric]').dataset.daymetric; return renderView(); }
  if (hit('[data-rsort]')) {
    const key = hit('[data-rsort]').dataset.rsort;
    const { sort } = state.report;
    state.report.sort = { key, dir: sort.key === key && sort.dir === 'desc' ? 'asc' : 'desc' };
    return renderView();
  }
  if (hit('[data-rmember]')) openReportMember(hit('[data-rmember]').dataset.rmember, { timesheet: Boolean(hit('[data-rmember]').closest('.work-table')) });
});

document.addEventListener('toggle', (e) => { if (e.target?.matches?.('[data-todo]')) rememberTodoOpen(e.target.open); }, true);   // nhớ thẻ Việc cần làm đang mở hay thu gọn
document.addEventListener('toggle', (e) => { const box = e.target?.closest?.('[data-mm-multi]'); if (box && state.cinfo) { if (e.target.open) state.cinfo.evalOpen = box.dataset.id; else if (state.cinfo.evalOpen === box.dataset.id) state.cinfo.evalOpen = null; } }, true);   // nhớ ô đánh giá nào đang mở để vẽ lại không làm đóng
els.welcome.addEventListener('click', (e) => {
  const act = e.target.closest('[data-welcome]')?.dataset.welcome;
  if (!act) return;
  hideWelcome(els.welcome);
  if (act === 'sla') setTab('sla'); else replayIntro();
});
$('help').addEventListener('click', () => openGuide(state.me?.role, { onTour: () => startTour({ email: state.me?.email }) }));


/* ---------- Tông màu: nâu kem (mặc định) hoặc hồng, nhớ cho lần sau ---------- */
function setTone(pink) {
  if (pink) document.documentElement.dataset.tone = 'pink'; else delete document.documentElement.dataset.tone;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', pink ? '#9e406a' : '#2f231d');
  $('pink-tone').setAttribute('aria-checked', String(pink));
  // Mùa Tết hai tông mang tên hoa; ngoài mùa là tên màu.
  const [toPink, toDefault] = tetSeason(new Date()) ? ['🌸 Giao diện Hoa đào', '🌼 Về giao diện Hoa mai'] : ['🌸 Giao diện tông hồng', '🤎 Về giao diện nâu kem'];
  $('pink-tone').textContent = pink ? toDefault : toPink;
}
setTone(document.documentElement.dataset.tone === 'pink');
$('pink-tone').addEventListener('click', () => {
  const pink = document.documentElement.dataset.tone !== 'pink';
  closeMenus();
  setTone(pink);
  try { pink ? localStorage.setItem('tone', 'pink') : localStorage.removeItem('tone'); } catch {}
});

/* ---------- Thu gọn menu bên trái (chỉ còn biểu tượng), nhớ cho lần sau ---------- */
function setNavMini(mini) {
  if (mini) document.documentElement.dataset.nav = 'mini'; else delete document.documentElement.dataset.nav;
  const btn = $('nav-toggle');
  btn.setAttribute('aria-pressed', String(mini));
  btn.title = mini ? 'Mở rộng menu' : 'Thu gọn menu';
  btn.setAttribute('aria-label', btn.title);
}
setNavMini(document.documentElement.dataset.nav === 'mini');
$('nav-toggle').addEventListener('click', () => {
  const mini = document.documentElement.dataset.nav !== 'mini';
  closeMenus();
  setNavMini(mini);
  try { mini ? localStorage.setItem('nav', 'mini') : localStorage.removeItem('nav'); } catch {}
});

/* ---------- Thiết lập (Tài khoản, Cấu hình, Đồng bộ CRM) ---------- */
let monthList = [];   // các tháng nhận được từ danh sách link (để trang Thiết lập hiển thị)
function fillMonths(months) {
  monthList = months;
}

/** Link báo cáo vừa đổi: dựng lại danh sách tháng, giữ tháng đang xem nếu còn. */
async function refreshMonths() {
  reloadMonths();
  const months = await loadMonths();
  fillMonths(months);
  if (!months.length) { state.data = null; return; }
  if (months.some((m) => m.month === state.month)) return;
  state.month = months[0].month;
  state.data = await loadMonth(state.month);
}

/** Tóm tắt một tháng để so sánh (KPI, năng suất, SLA); dùng lại bộ nhớ đệm của từng tháng. */
async function summaryOf(ym) {
  const data = await loadMonth(ym);
  const report = hasReport(ym) ? await loadReport(ym).catch(() => null) : null;
  return summarizeMonth(ym, data, report);
}

/** Add-on của các tháng có data chi tiết: tải số KPI của tháng trước (để trừ điểm đúng tháng) rồi tới data chi tiết. */
async function loadAddonMonths(wanted) {
  const list = monthList.filter((m) => m.detail && wanted.includes(m.month)).map((m) => m.month);
  const sets = await Promise.all(list.map(async (ym) => {
    const data = await loadMonth(ym);
    const d = await loadDetailFor([ym]);
    return { month: ym, rows: d.rows, members: data.teams.flatMap((t) => t.members) };
  }));
  const c = compareAddonMonths(sets);
  const byMonth = new Map(c.months.map((m, i) => [m.month, { ...m, kinds: c.rows.map((r) => ({ kind: r.kind, scored: r.scored, ...r.cells[i] })) }]));
  for (const set of sets) {   // số add-on của từng nhân sự trong tháng
    const by = new Map();
    for (const m of set.members) by.set(m.code, compareAddonMonths([set], { code: m.code }).months[0]?.acts ?? 0);
    byMonth.get(set.month).by = by;
  }
  return byMonth;
}

/** So sánh nhiều tháng: số KPI hiện trước, add-on và dữ liệu cuộc gọi tải thêm (nặng hơn) rồi bổ sung vào bảng. */
function renderCompare() {
  const c = state.compare, all = monthList.map((m) => m.month);
  c.sel = (c.sel ?? all.slice(0, 3)).filter((m) => all.includes(m));
  const sel = [...c.sel].sort();
  const key = sel.join('|');
  if (c.key !== key) Object.assign(c, { key, data: null, error: '', loading: false });
  if (sel.length >= 2 && !c.data && !c.loading && !c.error) {
    c.loading = true;
    const d = (c.data = { sums: null, addon: null, calls: null, addonStatus: hasDetail() ? 'loading' : '', callsStatus: hasCalls() ? 'loading' : '' });
    const redraw = () => { if (state.tab === 'compare' && c.key === key) renderView(); };
    let lost = false;
    Promise.all(sel.map(summaryOf))
      .then((list) => { d.sums = list; })
      .catch((err) => { if (err.code === 'auth') { lost = true; authLost(err.message); } else c.error = err.message; })
      .finally(() => { c.loading = false; if (!lost) redraw(); });
    if (hasDetail()) loadAddonMonths(sel).then((x) => { d.addon = x; d.addonStatus = ''; }).catch((err) => { d.addonStatus = err.message || 'lỗi tải'; }).finally(redraw);
    if (hasCalls()) loadCalls().then((x) => { d.calls = callMonths(x.calls); d.callsStatus = ''; }).catch((err) => { d.callsStatus = err.message || 'lỗi tải'; }).finally(redraw);
  }
  if (c.error) return html`<p class="notice" role="alert">${c.error}</p>`;
  const d = c.data;
  const sums = d?.sums?.map((s) => {
    const a = d.addon?.get(s.month);
    return { ...s, addon: a ?? null, addonKinds: a?.kinds ?? null, addonOrder: ADDONS, addonBy: a?.by ?? null, calls: d.calls?.get(s.month) ?? null };
  }) ?? null;
  return compareView({ months: monthList, sel, sums, status: { addon: d?.addonStatus ?? '', calls: d?.callsStatus ?? '' }, ak: c.ak });
}

/** Lưu ảnh chụp số liệu của ngày số liệu hiện tại vào tab Lịch sử (sau mỗi lần đồng bộ CRM hoặc khi quản lý bấm nút). */
async function saveHistory() {
  const pbi = hasPbi() ? await loadPbi().catch(() => null) : null;
  const n = await recordHistory(buildSnapshot({ data: state.data, month: state.month, date: latestAsOf(state.data), pbi }));
  Object.assign(state.trend, { data: null, error: '' });
  return n;
}
async function recordHistoryNow() {
  try { const n = await saveHistory(); logAction(state.me?.email, 'Lưu lịch sử số liệu', latestAsOf(state.data), `${n} nhân sự (thủ công)`).catch(() => {}); } catch (err) { state.trend.error = `Không lưu được lịch sử: ${err.message}`; }
  renderView();
}

/** Tải sẵn dữ liệu Customer Info (nếu có) để "Việc cần làm" biết số act chưa dùng; vẽ lại Tổng quan khi có. */
function preloadPbi() {
  if (!hasPbi() || state.cinfo.data) return;
  loadPbi().then((d) => { state.cinfo.data = d; if (state.tab === 'overview' || state.tab === 'trend') renderView(); }).catch(() => {});
}

const settings = createSettings({
  getMe: () => state.me,
  getMonths: () => monthList,
  getMenuItems: () => (state.data ? buildNav(monthList).flatMap((n) => n.items ?? [n]).map(({ id, name }) => ({ id, name })) : []),
  rerender: ({ keep = false } = {}) => { if (state.tab === 'settings' || !state.data) (keep ? withKeptInputs(renderView) : renderView()); },
  onAuthExpired: (message) => authLost(message),
  onLinksChanged: refreshMonths,
  onHistory: saveHistory,
  onSynced: async () => {
    clearCache();
    for (const slice of [state.segment, state.segmentM, state.callctl, state.zalo, state.slots]) Object.assign(slice, { data: null, error: '', loading: false });   // đồng bộ xong thì dữ liệu chi tiết cũ không còn đúng
    state.data = await loadMonth(state.month);
  },
});

/* ---------- Đăng nhập ---------- */
/** Nút đăng xuất luôn hiện khi còn phiên đăng nhập, kể cả lúc đang báo lỗi. */
function syncLogout() {
  const email = getSession()?.email ?? (staleSession ? state.me?.email : null);   // đang dùng dữ liệu đã lưu vẫn coi là đã đăng nhập
  els.logout.hidden = !email;
  $('reload-data').hidden = !email;
  $('settings-btn').hidden = !(email && canSettings());
  setAccount(email);
}

/** Nút tài khoản ở góc phải: chữ cái đầu + email khi đã đăng nhập, "Menu" khi chưa (vẫn mở được Hướng dẫn và Giao diện). */
function setAccount(email) {
  $('user').classList.toggle('is-out', !email);
  $('user-avatar').textContent = email ? email[0].toUpperCase() : '☰';
  $('user-email').textContent = email ?? 'Menu';
  $('menu-who').textContent = email ?? 'Chưa đăng nhập';
  els.logout.title = email ? `Đăng xuất (${email}) để đăng nhập bằng tài khoản khác` : '';
}

const showError = (message) => {
  syncLogout();
  mount(els.view, html`<p class="notice" role="alert">${message}</p>`);
};

function showLogin(message = '') {
  setBoot();
  resetUserData(); state.me = null; disarmRefresh();   // về màn hình đăng nhập: bỏ dữ liệu của phiên trước và mọi thao tác tải còn dang dở
  loadGis().catch(() => {});   // nạp sẵn thư viện đăng nhập Google: bấm nút là mở cửa sổ ngay, không chờ tải (trình duyệt chặn cửa sổ mở chậm sau lúc bấm)
  const remembered = getRemembered();   // đã đăng nhập hôm nay nhưng token hết hạn: chỉ cần bấm Tiếp tục
  els.logout.hidden = true;
  setAccount(null);
  $('settings-btn').hidden = true;
  els.tabs.replaceChildren();
  els.bottomNav.replaceChildren();
  mount(els.view, html`
    <section class="card login">
      <h2 class="big">Đăng nhập để xem báo cáo</h2>
      <p class="muted">Chỉ tài khoản <strong>@${CONFIG.allowedDomain}</strong> đã được cấp quyền mới truy cập được. Chưa có quyền? Hãy liên hệ Tiến (<a href="mailto:tien.dq@kiotviet.com">tien.dq@kiotviet.com</a>).</p>
      ${message ? html`<p class="notice" role="alert">${message}</p>` : ''}
      ${remembered
        ? html`<button class="btn" id="login" data-resume type="button">${needsConsent() ? 'Cấp quyền Google Trang tính cho' : 'Tiếp tục với'} ${remembered.email}</button>
               <p class="muted login__legal"><button class="link-btn" id="login-other" type="button">Dùng tài khoản khác</button></p>`
        : html`<button class="btn" id="login" type="button">${needsConsent() ? 'Cấp quyền Google Trang tính và đăng nhập' : 'Đăng nhập bằng Google'}</button>`}
      <p class="muted login__legal"><a href="privacy.html">Chính sách quyền riêng tư</a> · <a href="terms.html">Điều khoản dịch vụ</a></p>
    </section>`);
}

async function handleLogin(button, { resume = false } = {}) {
  button.disabled = true;
  try {
    await signIn({ resume });
    clearCache();
    await start();
  } catch (err) {
    showLogin(err.message);
  }
}

document.addEventListener('click', (e) => {
  if (e.target.id === 'login') handleLogin(e.target, { resume: e.target.hasAttribute('data-resume') });
  if (e.target.id === 'login-other') { clearSnapshot(); signOut(); showLogin(); }
});
els.logout.addEventListener('click', () => { hideWelcome(els.welcome); clearSnapshot(); disarmRefresh(); signOut(); clearCache(); settings.reset(); startApp.retried = false; showLogin(); });

/* ---------- Khởi động ---------- */
/** Email phải có trong tab "Tài khoản" của Sheet cấu hình; quyền lấy từ cột "Phân quyền". */
async function authorize() {
  const email = getSession().email;
  const accounts = await loadAccounts();
  state.accounts = accounts;
  const account = findAccount(accounts, email);
  if (!account) {
    signOut();
    showLogin('Email của bạn chưa được cấp quyền. Hãy liên hệ Admin để được thêm vào danh sách tài khoản.');
    return false;
  }
  state.me = { email, role: account.role, name: account.name, gender: account.gender, code: account.code };
  return true;
}

/** Màn hình chờ toàn trang: che giao diện cho tới khi dữ liệu chính sẵn sàng. */
const boot = $('boot');
function setBoot(text, step) {
  if (step === undefined) {   // tắt
    document.body.classList.remove('is-booting');
    boot.hidden = true;
    return;
  }
  document.body.classList.add('is-booting');
  boot.hidden = false;
  $('boot-text').textContent = text;
  boot.querySelectorAll('.boot__step').forEach((li, i) => {
    li.classList.toggle('is-done', i + 1 < step);
    li.classList.toggle('is-active', i + 1 === step);
  });
}

async function start() {
  setBoot('Đang xác thực tài khoản…', 1);
  try { await startApp(); } finally { setBoot(); }
  greet();
  if (state.me && state.data) replayIntro();
  if (state.me && state.data) { logVisit({ email: state.me.email, name: state.me.name, role: state.me.role }); persistSnapshot(); preloadPbi(); preloadDetail(); }   // thăm dò tin mới + lưu bản dữ liệu hôm nay
}

/** Thẻ chào mừng theo tiến độ của chính người đăng nhập; chỉ hiện một lần cho mỗi lần đăng nhập. */
function greet() {
  if (!state.data || !state.me || state.tab === 'settings') return;
  const welcome = () => showWelcome(els.welcome, { me: state.me, found: findMember(state.me.email, state.data.teams, state.me.name, state.me.code), data: state.data });
  // Tài khoản vào lần đầu: xem tour nhanh trước, xong mới tới thẻ chào.
  if (tourSeen(state.me.email)) return welcome();
  requestAnimationFrame(() => startTour({ email: state.me.email, onClose: welcome }));
}

/** Lỗi bất ngờ (không do mạng/quyền): kèm file:dòng đầu tiên trong mã web để dễ tìm nguyên nhân. */
const where = (err) => { const m = /\/(js\/[^\s):]+:\d+)/.exec(String(err?.stack ?? '')); return m ? ` (${m[1]})` : ''; };

async function startApp() {
  try {
    if (!(await authorize())) return;
    syncLogout();
    setBoot('Đang tải danh sách báo cáo…', 2);
    const months = await loadMonths();
    fillMonths(months);
    if (!months.length) {
      state.data = null;
      if (canSettings()) { state.tab = 'settings'; return renderView(); }
      return showError('Chưa có link báo cáo nào. Hãy nhờ Admin hoặc Quản trị thêm link trong mục Thiết lập.');
    }
    // Ưu tiên đường dẫn được gửi (#/tháng/tab), rồi tới nơi đã xem lần trước, cuối cùng là Tổng quan. Tab không hợp lệ sẽ tự về Tổng quan.
    const hash = readHash(), last = readLast(state.me.email);
    const month = hash.month || last.month;
    state.tab = hash.tab || last.tab || (state.me.role === 'member' ? 'me' : 'overview');   // nhân sự vào trang riêng của mình (nếu không hợp lệ thì tự về Tổng quan)
    await setMonth(months.some((m) => m.month === month) ? month : months[0].month, { boot: true });
    startApp.retried = false;   // vào được rồi: lần sau nếu mất quyền lại được tự thử đăng nhập lại một lần
  } catch (err) {
    if (err.code === 'auth') showLogin(err.message);
    else if (err.code === 'forbidden' && !startApp.retried) {
      // Vừa đăng nhập mà bị từ chối đọc Sheet (thường do bỏ tích quyền xem Google Sheets ở màn hình Google): quay về màn hình đăng nhập và lần sau hiện lại màn hình cấp quyền.
      startApp.retried = true; requireConsentNext(); signOut(); clearCache();
      showLogin('Google chưa cho web đọc báo cáo bằng tài khoản này. Bấm nút bên dưới và TÍCH CHỌN quyền Google Trang tính ở màn hình Google. Nếu vẫn bị từ chối, tài khoản chưa được chia sẻ báo cáo: hãy liên hệ Tiến.');
    } else { console.error(err); showError(`${err.message}${where(err)}`); }   // startApp.retried: chỉ tự quay về đăng nhập một lần, tránh lặp vô hạn nếu tài khoản thật sự không có quyền
  }
}

/* ---------- Đăng nhập một lần trong ngày ---------- */
let staleSession = false;   // token Google đã hết hạn: đang dùng dữ liệu đã lưu, chờ lần chạm đầu tiên để làm mới
const refreshBar = $('refresh-bar');
const clock = (t) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Lưu dữ liệu đã tải để lần mở sau trong ngày vào thẳng trang chủ, không qua màn hình đăng nhập. */
function persistSnapshot() {
  if (!state.me || !state.data || staleSession) return;
  saveSnapshot({ email: state.me.email, month: state.month, me: state.me, accounts: state.accounts, data: snapshotData() });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) persistSnapshot(); });

function disarmRefresh() {
  staleSession = false;
  refreshBar.hidden = true;
  document.removeEventListener('click', onTouch, true);
  document.removeEventListener('keydown', onTouch, true);
}
function onTouch(e) { if (e?.target?.closest?.('[data-refresh-login]')) return; document.removeEventListener('click', onTouch, true); document.removeEventListener('keydown', onTouch, true); refreshSession(); }

/** Token hết hạn nhưng vẫn trong ngày: giữ nguyên giao diện, làm mới ngay ở lần chạm kế tiếp (cần thao tác người dùng để Google cấp lại). */
function armRefresh(text, { button = false } = {}) {
  staleSession = true;
  const msg = text ?? `Đang hiển thị dữ liệu đã lưu lúc ${clock(loadSnapshot(state.me?.email)?.savedAt ?? Date.now())}. Chạm bất kỳ đâu để cập nhật.`;
  const label = Object.assign(document.createElement('span'), { textContent: msg });
  const nodes = [label];
  if (button) nodes.push(Object.assign(document.createElement('button'), { type: 'button', className: 'refresh-bar__btn', textContent: 'Đăng nhập lại', title: 'Mở cửa sổ đăng nhập Google để làm mới dữ liệu' }));
  nodes[1]?.setAttribute('data-refresh-login', '');
  refreshBar.replaceChildren(...nodes);
  refreshBar.hidden = false;
  loadGis().catch(() => {});   // nạp sẵn để cửa sổ cấp quyền mở kịp trong lần chạm
  document.addEventListener('click', onTouch, true);
  document.addEventListener('keydown', onTouch, true);
}

function authLost(message) {
  if (getRemembered() && state.data && state.me) return armRefresh('Phiên làm việc vừa hết hạn. Chạm bất kỳ đâu để làm mới dữ liệu.');
  showLogin(message);
}

/** Lỗi đăng nhập thân thiện: popup bị chặn thì nói rõ cách khắc phục. */
const authHint = (err) => (/popup_failed_to_open|popup/i.test(String(err?.message ?? err))
  ? 'Trình duyệt đang chặn cửa sổ đăng nhập Google. Hãy cho phép cửa sổ bật lên (popup) cho trang này rồi bấm nút bên cạnh.'
  : `Chưa làm mới được (${err?.message ?? err}). Bấm nút bên cạnh hoặc chạm bất kỳ đâu để thử lại.`);

async function refreshSession({ interactive = false, notify = false } = {}) {
  refreshBar.replaceChildren(Object.assign(document.createElement('span'), { textContent: 'Đang làm mới dữ liệu…' }));
  refreshBar.hidden = false;
  try {
    // Bấm nút "Đăng nhập lại": mở cửa sổ ngay trong lần bấm (không qua bước chờ nên trình duyệt không chặn).
    // Chạm bình thường: thử cấp lại âm thầm trước (cửa sổ Google tự đóng ngay); không được mới hiện cửa sổ thường.
    if (hasFreshToken()) { /* token còn hạn (bấm nút Làm mới dữ liệu): đọc lại luôn, không mở cửa sổ đăng nhập */ }
    else if (interactive) await signIn({ resume: true });
    else { try { await signIn({ resume: true, silent: true }); } catch { await signIn({ resume: true }); } }
    reloadMonths();   // đọc lại danh sách link (có thể vừa thêm link mới, ví dụ PBI) và xóa dữ liệu cũ
    const months = await loadMonths();
    fillMonths(months);
    if (!months.some((m) => m.month === state.month)) state.month = months[0]?.month ?? state.month;
    if (!(await authorize())) return;
    Object.assign(state.report, { data: null, error: '' });
    Object.assign(state.cinfo, { data: null, error: '' });
    Object.assign(state.library, { data: null, error: '' });
    Object.assign(state.hr, { data: null, error: '' });
    Object.assign(state.calls, { data: null, error: '' });
    Object.assign(state.slots, { data: null, error: '' });
    Object.assign(state.segment, { data: null, error: '' });
    Object.assign(state.segmentM, { data: null, error: '', loading: false });
    Object.assign(state.callctl, { data: null, error: '' });
    Object.assign(state.zalo, { data: null, error: '', loading: false });
    Object.assign(state.addons, { data: null, error: '' });
    Object.assign(state.compare, { data: null, error: '', key: '' });
    Object.assign(state.trend, { data: null, error: '' });
    preloadPbi();
    state.data = await loadMonth(state.month);
    staleSession = false;
    syncLogout();
    withKeptInputs(renderView);
    if (notify) {
      refreshBar.replaceChildren(Object.assign(document.createElement('span'), { textContent: `Đã làm mới dữ liệu lúc ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}.` }));
      setTimeout(() => { if (!staleSession) refreshBar.hidden = true; }, 3500);
    } else refreshBar.hidden = true;
    persistSnapshot();
  } catch (err) {
    armRefresh(authHint(err), { button: true });
  }
}

/** Menu tài khoản, mục Làm mới dữ liệu: xóa bản đã lưu (bộ nhớ trang và IndexedDB) rồi đọc lại tháng đang xem từ Google Sheet. */
let reloadingData = false;
$('reload-data').addEventListener('click', async () => {
  if (reloadingData || !state.me) return;
  reloadingData = true;
  try { await refreshSession({ interactive: true, notify: true }); } finally { reloadingData = false; }
});

/** Mở lại trong ngày khi token đã hết: dựng trang chủ từ bản đã lưu (sau màn hình loading), rồi làm mới ở lần chạm đầu. */
async function startFromSnapshot(snap) {
  setBoot('Đang mở báo cáo…', 2);
  try {
    state.me = snap.me; state.accounts = snap.accounts;
    restoreData(snap.data);
    staleSession = true;
    const months = await loadMonths();
    fillMonths(months);
    const last = readLast(snap.me.email);
    state.tab = last.tab || 'overview';
    const want = snap.month;   // bản lưu chỉ có dữ liệu của tháng này
    if (!months.some((m) => m.month === want)) { staleSession = false; clearSnapshot(); return showLogin(); }   // tháng đã bị ẩn/gỡ: bản lưu không dùng được, đăng nhập lại để tải tháng hiện có
    await Promise.all([setMonth(want, { boot: true }), sleep(700)]);
    if (!state.data) { staleSession = false; return showLogin(); }
    syncLogout();
  } catch {
    staleSession = false; state.data = null; clearSnapshot(); return showLogin();   // bất kỳ lỗi nào khi dựng từ bản lưu: về màn hình đăng nhập thay vì để trang trắng
  } finally { setBoot(); }
  greet();
  armRefresh();
  preloadPbi();
}

/** Mở lại web: còn token thì vào luôn; hết token mà vẫn trong ngày thì vào bằng dữ liệu đã lưu, không hiện màn hình đăng nhập. */
async function open() {
  if (getSession()) return start();
  const remembered = getRemembered();
  if (remembered) {
    const snap = loadSnapshot(remembered.email);
    if (snap) return startFromSnapshot(snap);
    try { await signIn({ resume: true, silent: true }); return start(); } catch { /* chưa có bản lưu: cần một lần bấm */ }
  }
  showLogin();
}
open().catch(() => showLogin());

if ('serviceWorker' in navigator) {
  // Có bản mới được kích hoạt thì báo cho người dùng cập nhật (không tự tải lại).
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    // Không tự tải lại (tránh mất thao tác đang làm): hiện dải báo, người dùng bấm khi sẵn sàng.
    const bar = Object.assign(document.createElement('div'), { className: 'update-bar', role: 'status' });
    const btn = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Cập nhật ngay' });
    btn.addEventListener('click', () => location.reload());
    bar.append(Object.assign(document.createElement('span'), { textContent: 'Có phiên bản mới của Report SC ONLINE.' }), btn);
    document.body.append(bar);
  });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
