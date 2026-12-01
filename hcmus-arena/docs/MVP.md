# Kế hoạch và nhật ký MVP Metallic Edition

| Phase | Phạm vi | Kiểm thử nghiệm thu |
|---|---|---|
| 01 | Baseline, bảo toàn 7 màn hình, trạng thái demo | Model, trình duyệt HTTP, theme, mobile, reload |
| 02 | Migration tiến tới, seed nhỏ, RLS | PostgreSQL cách ly, seed hai lần, anon, ba thành viên, người ngoài, backend |
| 03 | Auth cho roster có sẵn, lần đăng nhập đầu tiên | Phiên hợp lệ/hết hạn, người ngoài, mốc tracking bất biến |
| 04 | Dashboard và dữ liệu đội, bookmark, thông báo, virtual không tính rating | Giao dịch, retry, dữ liệu thật và demo tách biệt |
| 05 | Cấu hình môi trường, build Vercel, nghiệm thu | Kiểm tra artifact, bộ test, smoke qua URL preview khi có project |

Mốc bàn giao ban đầu là demo tĩnh. Cấu trúc HTML/CSS/ES modules và bộ dữ liệu catalog minh họa được giữ lại. Crawler, AI classification, EDA, tính virtual rating và replay standings nằm ngoài đợt triển khai này.

### Phase 01

5/5 test model đạt. Chromium qua HTTP localhost đạt 7 trang, bookmark, timer, thông báo, theme, lưu qua reload và chiều rộng 390 px. Sửa phục hồi trạng thái demo cũ và giữ offline qua reload. CSS Metallic giữ nguyên.

### Phase 02

6/6 test đạt (model + PostgreSQL nhúng PGlite). Đã chạy toàn bộ migrations, seed hai lần, đọc public views, kiểm tra anonymous, từng thành viên, người ngoài, thành viên đội khác và service role. Test kiểm tra chống sửa rating/submission, đọc chéo bookmark/thông báo, retry start/end và ràng buộc một phiên active. Vai trò và auth.uid() được dựng trong DB test.

### Phase 03

8/8 test đạt. Test Auth dùng phản hồi GoTrue giả lập, kiểm tra OTP chỉ cho tài khoản có sẵn, hai request đồng thời chỉ refresh một lần, logout xóa phiên và cấu hình live thiếu key bị từ chối. Test DB ở Phase 02 xác nhận auth.uid() chỉ mở được slot đã liên kết, tracking không đổi khi đăng nhập lại. Email thật cần staging.

### Phase 04

9/9 test Node đạt. Chromium qua HTTP đã chạy demo 7 trang và live UI với Auth/REST giả lập, gồm từ chối tài khoản ngoài roster, bookmark qua reload, start/end, thông báo và logout. SQL đã kiểm tra sync trùng, xung đột checkpoint, rejudge, snapshot, unrated problem và không tính PRACTICE vào rating. Sync vận hành thủ công qua official user.status chỉ quét cửa sổ sau tracking của handle đã xác minh, giới hạn catalog mẫu.

### Phase 05

12/12 test Node đạt. Build có đúng 11 file tĩnh và test kiểm tra credential vận hành không lọt vào artifact. Đã chạy lại bộ Chromium desktop/mobile và smoke preview trên HTTP phục vụ chính thư mục dist. Đăng nhập live cũng đã chạy qua dev server nạp cấu hình từ môi trường, với GoTrue/PostgREST giả lập. Test Vercel API mô phỏng việc chọn project, đóng gói file và đợi READY. File .env trống khớp .env.example.

**Nghiệm thu cloud còn mở.** Cần project và thông tin truy cập của chủ dự án để áp migration lên Supabase staging, liên kết ba tài khoản, nhận email OTP thật, đồng bộ handle đã xác minh và kiểm tra URL Vercel Preview. Chưa có deployment hoặc thay đổi dữ liệu cloud trong đợt này.


## Phát hành dữ liệu thật và ba tài khoản cố định

Ngày 2026-11-29, đã áp dụng migrations 0001–0005 lên Supabase, nhập 123 contest và 837 bài. Tài khoản Auth được tạo từ uername_1/pass_1 đến uername_3/pass_3 trong .env và liên kết với Nhân, Hiếu, Đức theo member_order. Username được chuẩn hóa bằng trim và chữ thường, ánh xạ sang email Auth nội bộ bằng SHA-256. Giao diện đăng nhập dùng username và mật khẩu.

Bản live được phát hành qua Vercel API trên project hcmus-arena-staging, tên miền https://hcmus-arena-staging.vercel.app. URL riêng của deployment có bảo vệ đăng nhập Vercel, tên miền project phục vụ website công khai.

Đã chạy 14 test Node, migrations và RLS trên PostgreSQL nhúng, kiểm tra không có key/token/password vận hành trong build. Cả ba tài khoản đã vượt kiểm thử với Supabase thật qua localhost, gồm lưu bookmark qua reload, tạo/kết thúc phiên luyện tập và logout. Kiểm thử tạo các phiên luyện tập không xếp hạng và sự kiện tương ứng để xác nhận luồng hoạt động. Bộ kiểm thử live UI dùng phản hồi giả lập cũng chạy qua.

Handle Codeforces cần chủ đội xác minh trước khi sync. Các mốc tracking được ghi ở lần kiểm thử đăng nhập thật đầu tiên.

Kiểm thử trên https://hcmus-arena-staging.vercel.app đã vượt qua với cả ba tài khoản thật, gồm đăng nhập, đủ 837 bài, bookmark tồn tại sau reload, bộ lọc Misra-Gries, phiên luyện tập, logout và chiều rộng mobile.


## Trang random và phiên giải bài

Đã chuyển điều hướng sang thanh trên, đặt random làm trang mặc định, đưa constraint vào vùng đóng/mở. Migration 0006 tạo training_attempts có RLS theo người dùng, chỉ một phiên active mỗi thành viên, RPC bắt đầu idempotent và server RPC xác nhận AC.

API /api/check-ac sử dụng JWT của người dùng để lấy phiên và handle đã xác minh. Server tải user.status theo trang, chỉ nhận OK cho đúng thành viên, bài hoặc alias và sau lúc bắt đầu phiên. Server ghi submission, solve, event và dừng timer trong một transaction. Tín hiệu từ browser không có quyền tự đánh dấu accepted. Timer hoạt động qua reload. Khi AC có dấu kiểm và hiệu ứng xanh, tôn trọng tùy chọn giảm chuyển động.

Đã xóa 21 bài và 14 contest demo khỏi Supabase, cùng sáu phiên do kiểm thử lần phát hành trước tạo ra và các thông báo phụ thuộc. Bản sao dữ liệu trước dọn nằm trong .local-backups được bỏ qua khi commit/deploy. Seed vận hành chỉ còn roster. Dữ liệu giả phục vụ kiểm thử nằm ở tests/fixtures.

Kiểm chứng bản phát hành mới gồm 15 test Node, RLS/transaction PostgreSQL, luồng browser khôi phục timer sau reload, Check AC thủ công và polling 30 giây với API giả lập, timer đóng băng khi accepted và hiệu ứng AC. Trên Vercel, cả ba tài khoản đã qua kiểm tra điều hướng mới, catalog, bookmark và mobile. Endpoint /api/check-ac đã xác nhận JWT và phản hồi hợp lệ với trạng thái phiên hiện tại. Cần handle do chủ đội xác nhận để kiểm chứng đường đi AC thật từ Codeforces.


## Verified Codeforces identities

The owner provided and confirmed the mapping Nh?n = NhaVanVietCode, Hi?u = HTTi, ??c = _minhduccp. The operator verified all three through official user.info, linked canonical handles and current ratings to their roster slots, and completed post-tracking submission sync for all three. Hosted account checks confirmed the profile mapping and successful API responses. A transient 503 during the first check recovered on subsequent checks. Real attempts for Nh?n at 2102A and 2082A reached accepted with submission IDs 400247438 and 400247598. Both submissions were independently checked against official user.status and returned OK. The confirmation transaction stores the official submission time as the timer end.


## Card appearance and draw timing

Metallic backgrounds, brushed texture and reflection sweep now apply only to the team-name hero. Other cards use the standard panel surface. Random draw duration is 1.5 seconds. Reduced-motion behavior and server-persisted timers remain supported.


## Filter modes

Problemset and random constraints now expose three filter modes: Topic for dictionary groups, Training for reviewed techniques, and CF for official tags. Changing mode resets the selected tag. Other constraints remain in effect. Browser checks cover distinct option lists and resetting a selected tag when switching modes.


## Recent AC on the random page

Reduced the challenge card height and placed the timer beside problem information on desktop. Added Recent AC below the random picker, using existing RLS-filtered workspace events. It excludes the current member and contest events and shows the latest ten teammate acceptances. Browser validation covers card height, member filtering, problem links, timestamps and mobile overflow.


## All-member AC submission history

Corrected Recent AC to include the signed-in member. The feed now reads submission records instead of deduplicated first-solve events. View all provides cursor pagination with 50 submissions per page and Previous/Next controls. Historical OK submissions from the three verified Codeforces handles are stored separately and combined with current submissions. Repeated ACs are retained. Tests cover own ACs, repeats, cursor pagination, historical problems outside the catalog, deduplication and team isolation.

Lần nhập lịch sử đầu tiên lấy 437 lượt AC cho Nhân, 620 cho Hiếu và 281 cho Đức, tổng 1.338 submission. Kiểm tra RPC trên Supabase đã duyệt hết các trang, xác nhận đủ 1.338 khóa member/submission khác nhau và có cả ba thành viên. Lịch sử trước mốc tracking chỉ phục vụ danh sách AC. Để cập nhật lịch sử cũ hoặc kết quả ngoài phiên luyện trên web, chạy lại tác vụ import-accepted-history.


## AC duration and automatic notification reading

Recent AC and View all show Solve time using the exact timed attempt for each accepted submission. Earlier submissions without start times show a dash. Opening the notification panel automatically saves read status for the currently loaded recipient events. Manual read buttons have been removed. PostgreSQL tests validate known and missing durations and team isolation. Browser tests verify duration rendering, automatic reading and persistence after reload.

Hosted verification confirmed seven timed accepted submissions in the latest history page. Opening notifications for a real member changed seven unread notifications to read, and the zero unread count persisted after reload. Recent AC duration rendering and the 390px mobile layout passed.


## All post-tracking Codeforces activity

Recent AC and View all now exclude submissions preceding each member tracking cutoff. Automatic activity sync runs without an active random attempt and rotates across the three verified members. Out-of-catalog accepted problems contribute to tracked unique solves, difficulty, daily charts, Recent AC and team notifications through their official metadata. Backend tests cover an external problem, duplicate ACs, pre-cutoff exclusion, idempotent notifications, rejudges and shared-division aliases. Random timer confirmation preserves official participant type.

Hosted verification confirmed post-cutoff history for all three linked members and unique member/problem solves. The trusted operator sync completed for all three members using the shared scan/commit implementation. The Vercel endpoint completed an official Codeforces scan and commit after respecting the team cooldown. All 15 Node tests passed, including external-problem stats, notifications, rejudge cleanup and alias-based timer completion.
