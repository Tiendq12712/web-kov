/** Hướng dẫn sử dụng đầy đủ: cửa sổ có mục lục + tìm kiếm; nội dung theo quyền của người xem. */
const MANAGER = ['admin', 'manager'];

/** Mỗi mục: id, icon, tiêu đề, (roles: chỉ hiện cho các quyền này), nội dung là danh sách khối. */
const SECTIONS = [
  { id: 'start', icon: '🚀', title: 'Bắt đầu', body: [
    ['p', 'Report SC ONLINE là trang báo cáo tiến độ KPI hằng tháng của team ONLINE CS. Dữ liệu đọc trực tiếp từ Google Sheet của công ty bằng chính tài khoản Google của bạn.'],
    ['h', 'Đăng nhập'],
    ['ul', ['Bấm “Đăng nhập bằng Google” và chọn tài khoản @kiotviet.com. Tài khoản khác sẽ bị từ chối.', 'Đăng nhập một lần là dùng được trong ngày; sang ngày mới cần đăng nhập lại.', 'Mở lại web trong ngày, trang hiện ngay số liệu đã lưu kèm thanh “làm mới”. Bấm lần đầu vào bất kỳ đâu hoặc nút làm mới để lấy dữ liệu mới nhất; Google có thể hiện cửa sổ xác nhận ngắn.', 'Chưa có quyền? Liên hệ quản trị để được thêm vào mục Tài khoản.']],
    ['h', 'Làm mới dữ liệu'],
    ['ul', ['Trên điện thoại: kéo từ đầu trang xuống để làm mới.', 'Trên máy tính: dùng nút làm mới ở thanh thông báo hoặc tải lại trang.', 'Dòng “Cập nhật” cho biết lần đồng bộ CRM gần nhất; số liệu chỉ mới bằng thời điểm đó.']],
    ['h', 'Kiểm soát data'],
    ['p', 'Mục Vận hành → Kiểm soát kiểm tra data "Đã làm" theo Quy trình ONLINE (71QTKIOTVIET v1.9, hiệu lực 01/12/2026): số cuộc gọi tối thiểu (gồm Tổng đài + Hotline với Không nghe máy và Số chặn quảng cáo/tổng đài), mô tả và thông tin ghi nhận, ticket, nhóm tính năng khi tư vấn tính năng, cảnh báo tham khảo (Zalo, nguyên nhân), cùng tiến độ SLA và mức trừ thưởng theo quy định. Quản lý xem cả team và danh sách data cần rà; nhân sự chỉ xem phần của mình. Đây là cảnh báo tự động, không thay cho việc quản lý rà soát.'],
    ['h', 'Xuất bảng ra Excel hoặc PDF'],
    ['ul', ['Phía trên mỗi bảng có hai nút “⬇ Excel” và “⬇ PDF” (ở góc phải).', 'Excel: tải về file .xlsx của đúng bảng đang xem (số được giữ dạng số để tính toán).', 'PDF: mở hộp thoại in, chọn “Lưu dưới dạng PDF”; khổ A4 ngang, chỉ gồm bảng đó.', 'Bảng được xuất đúng như đang hiển thị (theo bộ lọc, khu vực, tháng bạn chọn).']],
    ['h', 'Cài như ứng dụng'],
    ['p', 'Trên điện thoại chọn “Thêm vào Màn hình chính” (iPhone: nút Chia sẻ của Safari). Trên Chrome máy tính dùng biểu tượng cài đặt ở thanh địa chỉ.'],
  ] },
  { id: 'nav', icon: '🧭', title: 'Điều hướng và chọn tháng', body: [
    ['ul', ['Menu bên trái (máy tính, bấm « để thu gọn) hoặc thanh dưới cùng (điện thoại) gồm: Tổng quan, Team, Vận hành, Phân tích, Thư viện (Phép năm nằm trong nhóm Team).', 'Nhóm “Đang điều chỉnh lại” (chữ xám, cuối menu) chứa các mục tạm khóa để chỉnh sửa; trong thời gian này chỉ Admin mở được.', 'Menu bên trái liệt kê sẵn các mục theo nhóm. Khi menu thu gọn hoặc trên điện thoại, bấm vào nhóm (Team, Vận hành, Phân tích) để mở danh sách; rê chuột vào biểu tượng để xem tên.', 'Ô chọn tháng nằm trong các mục theo tháng (Tổng quan, Team, Công việc, SLA, Năng suất). Trang nhớ tháng bạn chọn và đường dẫn có thể gửi cho đồng nghiệp.', 'Bộ lọc dùng chung: tháng và nhân sự bạn chọn ở một báo cáo sẽ áp dụng cho các báo cáo phân tích khác (Kiểm soát, Kiểm soát call, Nghe lại call, Xu hướng, Chuyển data, Theo loại công việc…).', 'Khi có phiên bản mới, dải “Có phiên bản mới” hiện ở cuối màn hình; bấm “Cập nhật ngay” khi bạn sẵn sàng (web không tự tải lại để không mất thao tác đang làm).', 'Nút tròn tài khoản (góc phải) mở menu: Thiết lập (quản trị), Hướng dẫn sử dụng, Giao diện sáng/tối và Đăng xuất.']],
  ] },
  { id: 'today', icon: '🌅', title: 'Hôm nay của tôi', body: [
    ['p', 'Trang riêng cho người có tên trong báo cáo KPI (nhân sự vào web là thấy trang này trước). Mọi thứ cần xem mỗi ngày trên một màn hình.'],
    ['ul', ['KPI tháng của bạn: so với thời gian đã qua, dự kiến cuối tháng, điểm, add-on, act và % Impact.', 'Việc cần làm hôm nay: data trễ hoặc sắp trễ SLA, công còn trống, Customer Info, tin nhắn chưa đọc.', 'Data cần xử lý trước: danh sách data của bạn chưa xong, xếp từ trễ nhiều nhất, kèm hạn SLA.', 'Chấm call gần đây và Kiểm soát của bạn: số call cần chấn chỉnh, chưa tốt, tốt; lỗi quy trình hay gặp. Bấm “Xem chi tiết” để sang tab tương ứng.', 'KPI vài ngày gần nhất dạng đường xu hướng nhỏ. Các phần tải dần nên có thể hiện “Đang tải…” vài giây.', 'Chọn tháng ở ô tháng phía trên; quản lý có tên trong báo cáo KPI cũng dùng được trang này.']],
  ] },
  { id: 'overview', icon: '📊', title: 'Tổng quan', body: [
    ['p', 'Màn hình chính. Thành viên thấy tiến độ của mình; quản lý thấy toàn bộ team.'],
    ['ul', ['Thẻ đầu trang: KPI đạt được, tỉ lệ hoàn thành và mức theo kịp thời gian đã qua của tháng.', 'Nhãn trạng thái: “Đạt tiến độ” = KPI theo kịp thời gian; “Cần đẩy” = từ 70% trở lên nhưng chưa kịp; “Chậm” = dưới 70%.', 'Bảng nhân sự: bấm vào một người để xem chi tiết từng chỉ tiêu; có nút xem chi tiết công và chi tiết SLA.', 'Biểu tượng bảng màu đổi kiểu tô màu: thanh màu, ít màu hoặc nhiều màu.', 'Các bảng thống kê bấm vào tiêu đề cột để sắp xếp, bấm lần nữa để đổi chiều.', 'Bấm vào một biểu đồ để xem phóng to (Esc hoặc bấm ra ngoài để đóng).', 'Mỗi nhân sự có đầu số kèm tên để phân biệt người trùng tên.', 'Biểu đồ “Công việc hỗ trợ” (quản lý) cho biết nhân sự đã làm gì cho data trong tháng, tỉ lệ data đã làm chưa ghi công việc hỗ trợ và impact của từng công việc. Thẻ “Việc cần làm hôm nay” ở Tổng quan (chỉ Admin thấy, thu gọn sẵn, bấm để mở) gợi ý việc ưu tiên (data sắp trễ SLA, lỗi Kiểm soát, talktime thấp hơn tiến độ, ngày chưa chấm công…). Số lỗi Kiểm soát và các cảnh báo theo ngưỡng (nhân sự có tỉ lệ không nghe máy cao, kết nối nhưng không impact nhiều, SLA dưới 95%, lỗi quy trình cao, call chấm cần chấn chỉnh ngay; ngưỡng chỉnh trong js/config.js) hiện sau vài giây khi data chi tiết tải xong.', 'Cột % Impact (lấy từ file KPI) tô xanh khi đạt mục tiêu, cam từ 80% mục tiêu, đỏ thấp hơn. Quản lý: nút “Báo cáo gửi quản lý” (Tuần / Tháng, Excel hoặc PDF) xuất báo cáo theo khuôn cố định: Tổng quan, KPI theo nhân sự, SLA, Kiểm soát. Tuần = 7 ngày gần nhất tính theo ngày tạo data. Báo cáo có biểu đồ xu hướng KPI và data trễ theo ngày, phần Công việc hỗ trợ (số lần, % data đã làm, kết nối, impact), phần Kiểm soát call và Nghe lại call (khi có dữ liệu); Excel tô màu xanh/cam/đỏ như PDF.']],
    ['p', 'Nhân vật robot ở góc màn hình nhắc nhở khi tiến độ chậm và chúc mừng khi vượt tiến độ; bấm vào lời thoại để đi thẳng tới phần cần xem, bấm X để thu gọn.'],
  ] },
  { id: 'team', icon: '👥', title: 'Team', body: [
    ['ul', ['Chọn một team trong nhóm “Team” để xem KPI và nhân sự của team đó.', 'Bảng nhân sự có cột cố định bên trái để cuộn ngang vẫn thấy tên; bấm tiêu đề cột để sắp xếp.', 'Chọn tháng ngay trong tab; có thể so sánh với tháng khác ở mục So sánh (quản lý).']],
  ] },
  { id: 'work', icon: '🗂️', title: 'Vận hành: Theo dõi công việc', body: [
    ['ul', ['Thống kê tiến độ xử lý data theo nhân sự: đã xử lý, còn tồn, theo loại công việc.', 'Bảng chia data theo ngày cho cả tháng; cột nhân sự và cột tổng cuối được ghim nên luôn nhìn thấy khi cuộn.', 'Có thể lọc theo khu vực (Miền Nam, Miền Bắc, T15…) khi dữ liệu có.', 'Chọn tháng trong tab; số liệu lấy theo file KPI của tháng đó.']],
  ] },
  { id: 'sla', icon: '⏱️', title: 'Vận hành: SLA', body: [
    ['p', 'Data ONL có hạn xử lý 7 ngày. Mục này thống kê data đã trễ và sắp trễ SLA. Ngày được gia hạn (ví dụ cộng thêm 3 ngày) do Admin khai trong tab “Gia hạn SLA” của Sheet cấu hình: cột Ngày tạo data, Số ngày cộng thêm, Ghi chú (số 0 là bỏ gia hạn của ngày đó).'],
    ['ul', ['Quản lý: bảng tổng theo nhân sự gồm SL trễ, SL sắp trễ và tỉ lệ trễ tính trên tổng data được giao.', 'Bảng chi tiết trễ/sắp trễ theo ngày để biết đợt data nào cần xử lý trước.', 'Nhân sự: chỉ thấy data của mình, kèm nút xem chi tiết từ màn hình Tổng quan.', 'Tiêu đề cột căn giữa, bấm để sắp xếp.']],
  ] },
  { id: 'callctl', icon: '🎧', title: 'Vận hành: Kiểm soát call', body: [
    ['p', 'Kết quả chấm chất lượng cuộc gọi lấy từ Sheet “Chấm call” (link thêm trong Thiết lập → Danh sách link, dòng tên “Chấm call”). Mỗi dòng là một call được chấm; các lỗi ghi dạng “Tên lỗi (-5%)”, ô trống là không lỗi.'],
    ['ul', ['Thẻ đầu trang: số call đã chấm, số call có lỗi, điểm trừ trung bình mỗi call và số call có điểm cộng.', 'Quản lý: bảng theo nhân sự (số call chấm, tỉ lệ lỗi, tổng và trung bình điểm trừ), lọc theo tháng và theo nhân sự. Tháng được tính theo cột “Thời gian tạo Activity” của call (không phải ngày chấm).', 'Lỗi theo giai đoạn của cuộc gọi và danh sách lỗi hay gặp giúp biết cần huấn luyện khâu nào.', 'Chi tiết từng call kèm nhận xét và góp ý của người chấm; mỗi call có nhãn Cần chấn chỉnh ngay / Chưa tốt / Tốt, và call chưa tốt có nút “Data cần nghe lại” để sang danh sách nghe lại của nhân sự đó.', 'Nhân sự chỉ thấy các call của mình.']],
  ] },
  { id: 'zalo', icon: '💬', title: 'Vận hành: Zalo & Hotline', body: [
    ['p', 'Theo dõi kết nối Zalo và cuộc gọi Hotline khu vực, đối chiếu theo Retailer ID với data nhân sự.'],
    ['p', 'Mục Theo tháng kết bạn tổng hợp số kết bạn, đồng ý, phản hồi, impact từng tháng và biểu đồ kết bạn theo ngày. Ô Tháng ở đầu trang áp dụng cho cả tab; bảng Theo nhân sự so được với tháng liền trước; bấm tiêu đề cột để sắp xếp.'],
    ['ul', ['Quy trình 71QTKIOTVIET v1.9 (hiệu lực 01/12/2026) áp dụng cho tất cả tệp KH: khi Không nghe máy (2 cuộc Tổng đài) hoặc Số chặn quảng cáo/tổng đài (1 cuộc Tổng đài) chưa liên hệ được, gọi tối thiểu 1 cuộc Hotline di động (cách tối thiểu 60 phút), vẫn chưa nghe máy thì kết nối Zalo và theo dõi tối đa 3 ngày làm việc.', 'Chỉ dùng tài khoản Zalo đăng ký bằng hotline di động của khu vực (không dùng Zalo cá nhân) và ghi Mô tả trên Act đúng cú pháp Hotline di động / Zalo.', 'Bảng Zalo đối chiếu tình trạng kết bạn, phản hồi và tỉ lệ impact theo nguồn data, nhân sự và từng retailer.']],
  ] },
  { id: 'cinfo', icon: 'ℹ️', title: 'Vận hành: Customer Info', body: [
    ['ul', ['Chỉ hiện khi quản trị đã thêm link Power BI vào cấu hình.', 'Thống kê tỉ lệ SC dùng Customer Info, tư vấn tính năng và Act TVTN theo RCM (kèm tỉ lệ %).', 'Quản lý xem cả team, nhân sự xem phần của mình.']],
  ] },
  { id: 'report', icon: '📞', title: 'Vận hành: Năng suất', body: [
    ['ul', ['Cuộc gọi, talktime và ngày công theo nhân sự, theo tháng.', 'Ô công để trống ở những ngày đã qua (trừ Chủ nhật) được tính là “chưa chấm công”.', 'Mã nhân sự giữa file KPI và file năng suất được tự khớp theo tên, nên lệch mã vẫn ra đúng người.']],
  ] },
  { id: 'hr', icon: '🌴', title: 'Team: Phép năm', body: [
    ['p', 'Danh sách nhân sự và phép năm 2026, lấy từ Sheet “Danh sách nhân sự SC” trong mục Danh sách link của cấu hình.'],
    ['ul', ['Thành viên: vòng tròn đã dùng / còn lại kèm lời nhắn theo tình trạng, các thẻ (còn lại, đã dùng, được thêm, tồn từ 2025), biểu đồ phép dùng và số dư theo tháng, bảng từng tháng.', 'Quản lý: các thẻ tổng (nhân sự, đã dùng, còn lại, nợ phép, sắp hết phép, còn nhiều phép), khối Nhận định bằng lời (ai nợ phép, ai sắp hết, ai còn nhiều nên khuyến khích nghỉ), biểu đồ phép dùng theo tháng, số dư từng người và theo khu vực.', 'Bảng cả team: tìm kiếm, lọc khu vực và lọc nhanh theo tình trạng (Nợ phép, Sắp hết, Bình thường, Còn nhiều); mỗi người có thanh phần trăm phép đã dùng và đường số dư 12 tháng. Cuối trang có bảng phép dùng theo tháng, ô càng đậm càng nghỉ nhiều.', 'Quy định công ty: phép năm được dùng đến hết tháng 3 năm sau, hết hạn không dùng thì mất. Web dùng phép tồn năm trước trước (ngày nghỉ tháng 1–3 trừ vào tồn trước); hết 31/3 phần tồn còn dư là mất (Sheet đã tự trừ phần này từ tháng 4 nên số “Còn lại” lấy đúng theo Sheet, web không trừ thêm). Trước hạn, cột Tồn năm trước ghi “còn X, hạn 31/3” để nhắc nhân sự dùng kịp; bảng phép dùng theo tháng có cột Tồn năm trước, và giữa T3 và T4 là mốc hết 31/3 gồm ba cột: Còn lại hết T3, Tồn năm trước mất, Phép năm nay còn sau T3 (mỗi tháng được cộng thêm phép, nên mốc này cho biết cuối tháng 3 mỗi người còn bao nhiêu ngày phép).', 'Quy ước: nợ phép là số dư âm, sắp hết là dưới 1 ngày, còn nhiều là từ 6 ngày.']],
  ] },
  { id: 'analysis', icon: '📈', title: 'Phân tích (quản lý)', roles: MANAGER, body: [
    ['ul', ['Xu hướng: thẻ từng chỉ số (giá trị mới nhất, thay đổi so với hôm trước, đường xu hướng nhỏ), lọc 7/14/30 ngày, nhận định bằng lời, nhân sự cải thiện nhiều nhất và cần chú ý, bảng nhân sự theo ngày tô xanh/đỏ; dựa trên bản chụp lưu mỗi ngày trong tab Lịch sử.', 'So sánh tháng: đặt hai tháng cạnh nhau với thẻ chỉ số nổi bật, nhận định bằng lời, biểu đồ KPI từng nhân sự và bảng chênh lệch từng chỉ tiêu, từng người.', 'Chất lượng kết nối: phân tích từng cuộc gọi (Sheet Dữ liệu call): tỉ lệ kết nối, cuộc ngắn, khách ngắt máy, khung giờ, lý do không kết nối, so sánh qua các tháng.', 'Chuyển Offline → Online: thống kê data có mô tả "Chuyển đổi từ Offline sang Online" theo tháng, nguồn data, tỉnh/thành phố, ngành hàng, loại công việc, tình trạng xử lý; kèm kết nối thành công và tỉ lệ impact (so với data thường cùng kỳ) ở từng bảng, và bảng công việc hỗ trợ của data chuyển (số lần, % data đã làm, tỉ lệ kết nối, impact). Có bảng “Theo team SC Offline”: Miền Bắc (từ Đà Nẵng trở ra bắc) và Miền Nam (phía nam Đà Nẵng) theo tỉnh/thành, và khung tỉnh/thành, nguồn data nhiều nhất của từng team cạnh biểu đồ Top tỉnh/thành.', 'Phân tích tệp data: chọn một nguồn data (ví dụ Fnb kitchen print fail) để xem công việc hỗ trợ, tỉ lệ kết nối, impact, add-on, tồn đọng và so với toàn data; có gợi ý hành động.', 'Theo loại công việc: so sánh CSKH T15, OI, NA về tỉ lệ kết nối, không nghe máy, impact, add-on; lọc theo tháng và ngành hàng; có bảng “Không nghe máy theo ngành hàng” và chi tiết theo công việc hỗ trợ, theo nhân sự.', 'Chọn call nghe lại: gợi ý data “Kết nối thành công” nhưng không impact nên nghe lại, xếp mức ưu tiên theo dấu hiệu (ghi chú như chưa nghe máy hoặc KH tắt máy nhưng chọn kết nối thành công, KH hài lòng ≤ 3 điểm, KH phản ứng tiêu cực, ghi chú sơ sài). Cột “Sau khi nghe” cho chọn kết quả (Ổn, Cần nhắc nhở, Sai trạng thái kết nối); kết quả lưu vào tab “Đã nghe lại” của Sheet cấu hình để cả nhóm quản lý cùng thấy, có lọc Chưa nghe / Đã nghe và nút xuất Excel. Đây là gợi ý chọn mẫu, không kết luận nhân sự làm sai.', 'Thành viên không thấy nhóm Phân tích.']],
  ] },
  { id: 'library', icon: '📚', title: 'Thư viện', body: [
    ['ul', ['Kho tài liệu của team (quy trình, biểu mẫu, hướng dẫn), mỗi mục có biểu tượng theo loại tệp.', 'Bấm vào tài liệu để mở trong tab mới. Chỉ hiện khi đã có link thư viện trong cấu hình.']],
  ] },
  { id: 'settings', icon: '⚙️', title: 'Thiết lập (Admin / Quản trị)', roles: MANAGER, body: [
    ['p', 'Mở từ menu tài khoản. Quyền vào từng mục:'],
    ['ul', ['Tài khoản (Admin và Quản trị): thêm, sửa, xóa người dùng với Email, Phân quyền, Tên/Biệt danh, Giới tính và Đầu số. Admin quản lý được mọi người trừ Admin khác; Quản trị chỉ quản lý Thành viên.', 'Cấu hình (chỉ Admin): danh sách link Sheet (KPI, Năng suất, PBI, Thư viện, Danh sách nhân sự SC), cấu hình đồng bộ và kiểm tra quyền Sheet.', 'Đồng bộ CRM (chỉ Admin): chạy đồng bộ từ CRM về Sheet qua server cục bộ 127.0.0.1:8080; xem tiến độ và nhật ký, có nút Dừng.', 'Xuất Call (chỉ Admin): xuất dữ liệu cuộc gọi theo khoảng ngày vào Sheet.']],
    ['ul', ['Nhật ký (chỉ Admin): ghi lại ai làm gì và lúc nào cho các việc nhạy cảm (đồng bộ CRM, xuất call, thêm/sửa/xóa tài khoản, link, tác vụ CRM, đặt/xóa cookie, lưu lịch sử thủ công). Có lọc theo hành động, người thực hiện và từ khóa; dữ liệu nằm ở tab “Nhật ký thao tác” của Sheet cấu hình. Web không lưu nội dung cookie.']],
    ['ul', ['Khi đồng bộ CRM hoặc xuất call gặp lỗi cookie (hết hạn, không hợp lệ), web dừng ngay và hiện khung đỏ nêu rõ nguyên nhân kèm nút “Nhập cookie mới”; các tác vụ còn lại không chạy tiếp vì chắc chắn cũng lỗi. Nếu cookie vẫn dùng được (đã có tác vụ thành công trước đó) mà một tác vụ lỗi, web chỉ báo tác vụ đó thất bại.', 'Cuối mỗi lượt chạy có thông báo kết quả: hoàn tất, bị dừng, hoặc N tác vụ thất bại. Khi bạn đang ở tab khác, tiêu đề trang đổi và (nếu cho phép thông báo của trình duyệt) hiện thông báo khi chạy xong.', 'Ô cookie ghi rõ giờ nhập; cookie nhập hơn 8 giờ báo “Đã cũ, nên nhập lại”. Quá 3 phút không có tiến triển thì web cảnh báo có thể bị treo và gợi ý bấm Dừng. Mất kết nối máy chủ cục bộ cũng có thông báo riêng.']],
    ['p', 'Đồng bộ CRM và Xuất Call cần bật server cục bộ trên máy Admin (python server.py 8080) và nhập cookie hợp lệ khi được yêu cầu.'],
  ] },
  { id: 'roles', icon: '🔐', title: 'Phân quyền', body: [
    ['table', ['Quyền', 'Xem báo cáo', 'Phân tích', 'Tài khoản', 'Cấu hình / CRM / Call'], [
      ['Thành viên', 'Phần của mình', '—', '—', '—'],
      ['Quản trị', 'Toàn team', '✓', 'Quản lý Thành viên', '—'],
      ['Admin', 'Toàn team', '✓', 'Mọi người trừ Admin', '✓'],
    ]],
  ] },
  { id: 'faq', icon: '🛟', title: 'Xử lý sự cố', body: [
    ['ul', ['“Không có quyền truy cập Sheet”: tài khoản của bạn chưa được chia sẻ Sheet; nhờ Admin dùng “Kiểm tra quyền Sheet” trong Cấu hình rồi chia sẻ lại.', 'Gửi tin vẫn hỏi đăng nhập: cho phép cửa sổ bật lên (pop-up) của trang và đồng ý quyền ghi một lần.', 'Số liệu chưa mới: kiểm tra dòng “Cập nhật”; nếu cũ, nhờ Admin chạy Đồng bộ CRM, rồi làm mới trang.', 'Không thấy một tab: tab chỉ hiện khi dữ liệu và quyền phù hợp (ví dụ Phép năm cần link nhân sự, Phân tích chỉ cho quản lý).', 'Giao diện lỗi sau khi cập nhật: tải lại trang hai lần để nhận bản mới nhất.']],
  ] },
];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const block = ([kind, a, b]) => kind === 'p' ? `<p>${esc(a)}</p>` : kind === 'h' ? `<h4>${esc(a)}</h4>`
  : kind === 'ul' ? `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`
  : `<div class="guide__table"><table><thead><tr>${a.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${b.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const text = (s) => s.title + ' ' + s.body.map(([, a, b]) => (Array.isArray(a) ? a.join(' ') + ' ' + (b ?? []).flat().join(' ') : a)).join(' ');
const plain = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();

let root = null;
export function openGuide(role, { onTour } = {}) {
  if (root) return;
  const list = SECTIONS.filter((s) => !s.roles || s.roles.includes(role));
  root = document.createElement('div');
  root.className = 'guide';
  root.innerHTML = `<div class="guide__panel" role="dialog" aria-modal="true" aria-labelledby="guide-title">
    <header class="guide__head"><h2 id="guide-title">Hướng dẫn sử dụng</h2>
      <input class="search guide__search" type="search" placeholder="Tìm trong hướng dẫn…" aria-label="Tìm trong hướng dẫn">
      <button class="btn btn--ghost" type="button" data-guide="tour">Xem tour nhanh</button>
      <button class="guide__close" type="button" data-guide="close" aria-label="Đóng">✕</button></header>
    <div class="guide__main"><nav class="guide__toc" aria-label="Mục lục">${list.map((s) => `<a href="#g-${s.id}" data-guide-go="${s.id}"><span>${s.icon}</span>${esc(s.title)}</a>`).join('')}</nav>
    <div class="guide__body">${list.map((s) => `<section id="g-${s.id}" data-text="${esc(plain(text(s)))}"><h3><span>${s.icon}</span>${esc(s.title)}</h3>${s.body.map(block).join('')}</section>`).join('')}<p class="guide__empty" hidden>Không có mục nào khớp từ khóa.</p></div></div></div>`;
  document.body.append(root);
  document.documentElement.style.overflow = 'hidden';
  const body = root.querySelector('.guide__body');
  const close = () => { root.remove(); root = null; document.documentElement.style.overflow = ''; document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  root.addEventListener('click', (e) => {
    if (e.target === root) return close();
    const go = e.target.closest('[data-guide-go]');
    if (go) { e.preventDefault(); root.querySelector(`#g-${go.dataset.guideGo}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
    const act = e.target.closest('[data-guide]')?.dataset.guide;
    if (act === 'close') close(); else if (act === 'tour') { close(); onTour?.(); }
  });
  root.querySelector('.guide__search').addEventListener('input', (e) => {
    const q = plain(e.target.value.trim());
    let shown = 0;
    for (const sec of body.querySelectorAll('section')) { const ok = !q || sec.dataset.text.includes(q); sec.hidden = !ok; shown += ok; }
    root.querySelectorAll('[data-guide-go]').forEach((a) => { a.hidden = body.querySelector(`#g-${a.dataset.guideGo}`).hidden; });
    body.querySelector('.guide__empty').hidden = shown > 0;
  });
  root.querySelector('.guide__search').focus();
}
