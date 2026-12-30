/** Cấu hình cố định của ứng dụng. Mọi thứ còn lại (tài khoản, link báo cáo, tác vụ CRM) nằm trong Sheet cấu hình. */
export const CONFIG = {
  // OAuth Client ID (loại "Web application") tạo trong Google Cloud Console.
  clientId: '383426194032-ic78e89vmaqt81bc022uisvqrbhj8njf.apps.googleusercontent.com',
  // Chỉ email thuộc tên miền này được đăng nhập.
  allowedDomain: 'kiotviet.com',
  // Địa chỉ ứng dụng web Apps Script làm cầu nối đọc dữ liệu (xem scripts/apps-script/README.md). Có địa chỉ này thì nhân viên chỉ cần đăng nhập Google,
  // không cần được chia sẻ các Google Sheet của báo cáo. Để trống = mỗi người tự đọc Sheet bằng quyền của mình (như trước).
  proxyUrl: globalThis.__noProxy ? '' : '',
  // Sheet cấu hình dùng chung và tên các tab trong đó.
  configSheet: '1z2zQNUtjH71qWJz0NZ6ofN95ZdAmBwCSxd-KWNnMsnM',
  // Bật/tắt nhân vật Coach KPI nổi ở góc màn hình (true = bật, false = tắt).
  coachEnabled: true,
  // Ngưỡng cảnh báo tự động ở Tổng quan (để trống = dùng mặc định trong js/alerts.js): noAnswerRate, noAnswerMin, noImpactRate, noImpactMin, slaRate, errRate, errMin.
  alerts: {},
  // Mục tiêu % Impact của nhân sự (cột % Impact ở Tổng quan): xanh khi đạt mục tiêu, cam khi đạt từ 80% mục tiêu, đỏ khi thấp hơn.
  impactTarget: 0.4,
  // Đầu số tổng đài (3CX, hotline) khác đầu số trên báo cáo KPI: 'đầu số tổng đài': 'đầu số KPI'.
  codeAlias: { 8450: '8656', 8452: '8618' },
  hiddenMonths: [],   // tháng tạm ẩn khỏi danh sách (dữ liệu chưa sẵn sàng); xóa khỏi mảng để hiện lại
  addonReport: false,   // báo cáo Add-on (tab "Chi tiết addon" của Sheet PBI): tạm ẩn vì dữ liệu PBI chưa chuẩn; đổi thành true để hiện lại
  // Mục đang điều chỉnh lại: gom vào nhóm "Đang điều chỉnh lại" ở cuối menu, chữ xám, chỉ Admin bấm được. Muốn mở lại mục nào thì xóa khỏi mảng; muốn tạm khóa thì thêm mã mục vào (ví dụ 'callctl', 'control', 'trend', 'listen').
  pausedTabs: [],
  // Nhãn "Mới" ban đầu trên menu (Admin chỉnh tiếp trong Thiết lập → Nhãn mới): 'mã mục': { date: 'yyyy-mm-dd', note: 'có gì mới' }.
  newTabs: { slots: { date: '2026-12-30', note: 'Xem giờ có cuộc gọi và giờ trống theo ca: hai kiểu biểu đồ, lịch tháng tô màu, thống kê theo tháng, tuần hoặc khoảng ngày.' } },
  // Ghi lượt truy cập qua Google Form của chủ web. form = phần ID giữa /d/e/ và /viewform trong link Form;
  // fields = mã ô (entry.xxxxxxxx) của từng câu hỏi. Để trống = không ghi lượt truy cập. Sheet phản hồi đọc từ dòng "Lịch sử truy cập" trong tab Danh sách link.
  visits: { form: '1FAIpQLSeWfxw7qKnYLJPLtY79C5v3I50sGiQj9cJnpMDkowqMNYyMVA', fields: { email: 'entry.719797848', name: 'entry.2141170959', role: 'entry.1112981075', device: 'entry.864412324', at: 'entry.174835214' } },
  // Diện mạo nhân vật robot (nhân vật riêng): armor = màu giáp, accent = màu khiên/ánh sáng.
  mascot: { armor: '#2f63e0', accent: '#38bdf8' },
  // Sheet lưu tin nhắn chia sẻ (mặc định cùng Sheet cấu hình; nên dùng Sheet riêng để nhân sự không sửa được tab Tài khoản).
  tabs: { history: 'Lịch sử', updated: 'Cập nhật', accounts: 'Tài khoản', links: 'Danh sách link', sync: 'Cấu hình đồng bộ', call: 'Cấu hình call', slaExtra: 'Gia hạn SLA', heard: 'Đã nghe lại', mismatch: 'Đánh giá không khớp', audit: 'Nhật ký thao tác', newTags: 'Nhãn mới' },
};
