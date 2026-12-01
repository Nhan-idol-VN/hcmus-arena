# HCMUS-DoiTuongThuy rửa hận

Metallic Edition dùng Supabase Authentication và kho bài Codeforces cho Nhân, Hiếu, Đức. Tiến độ đối chiếu lời giải theo năm được cập nhật trong [tài liệu bổ sung dữ liệu](docs/CODEFORCES-2017-2019.md).

Đăng nhập được ghi nhớ trên cùng trình duyệt qua localStorage, tự làm mới token khi cần. Đóng tab/mở lại không phải nhập mật khẩu lần nữa. Đăng xuất xóa phiên đã lưu và đồng bộ các tab đang mở; mật khẩu không được lưu.

Menu nằm trên cùng. Sau khi đăng nhập, trang random hiển thị giữa màn hình với nút chọn bài và phần constraint đóng/mở. Phiên giải bắt đầu khi bài được chọn, đồng hồ được lưu trên Supabase và khôi phục sau reload. Nút Check AC và bộ kiểm tra mỗi 30 giây gọi API server để đối chiếu submission Codeforces. AC hiển thị hiệu ứng xanh và cố định thời gian ở thời điểm nộp bài được chấp nhận.

Nút Cancel problem kết thúc phiên Random đang làm và dừng đồng hồ, kể cả sau reload. Bài chưa giải vẫn có thể được chọn lại với một phiên mới. Các AC trực tiếp trên Codeforces tiếp tục được theo dõi khi không có phiên Random.

Endpoint cần SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY trong môi trường server Vercel. Script deploy cấu hình các biến này dạng encrypted. Handle Codeforces phải được chủ đội xác nhận trước khi kiểm tra AC hoạt động. Các lần kiểm tra được giới hạn ở server để tránh gọi API liên tục. Khi nguồn tạm lỗi, timer tiếp tục và lần kiểm tra sau sẽ thử lại.

Recent AC dùng nền theo theme sáng/tối. Khi bật pop-up, mọi thông báo chưa đọc được xếp hàng và hiện lần lượt đủ 7 giây ở tab đang mở. Rời tab sẽ dừng thời gian hiển thị; quay lại tiếp tục hàng đợi và tải các thông báo mới. Hàng đợi cùng thời gian còn lại được giữ qua reload trong cùng phiên trình duyệt.

Dữ liệu minh họa nằm riêng trong tests/fixtures để kiểm tra tương thích. Seed vận hành chỉ tạo roster, catalog thật nhập qua export-cf2025-sql.mjs.

Bộ ZIP giao đồng đội thu thập các năm khác, định dạng một file JSON mỗi năm và quy trình nhận dữ liệu được mô tả trong [DATA-HANDOFF.md](docs/DATA-HANDOFF.md).

## Chạy và kiểm thử

Dùng Node.js 22.9+ hoặc 24. Mở terminal trong thư mục chứa `package.json`. Ứng dụng và build dùng thư viện chuẩn của Node. Hai dev dependency phục vụ kiểm thử.

```sh
npm ci
npm test
npm run dev
```

Mở http://127.0.0.1:3000. `.env` trống chạy demo. Sau khi sửa `.env`, khởi động lại server. Để kiểm thử giao diện, giữ server demo đang chạy và mở terminal thứ hai:

```sh
npx playwright-core install chromium
npm run test:browser
```

Có thể đặt `CHROMIUM_PATH` trỏ đến Chrome/Chromium có sẵn. `npm run build` tạo `dist/`, `npm run preview` phục vụ thư mục đó. Biến `PORT` đổi cổng, `ARENA_TEST_URL` đổi địa chỉ kiểm thử. `test:browser` chạy demo qua HTTP và dùng REST/Auth giả lập cho luồng live. `test:preview` kiểm tra một URL đã deploy, ở chế độ live sẽ đọc catalog thực với publishable key.

## Điền thông tin môi trường

File `.env` nằm cạnh `package.json`, ngoài thư mục public. Bản mẫu để tạo lại là `.env.example`. Git và Vercel CLI đều bỏ qua file chứa giá trị thật.

| Biến | Nơi dùng |
|---|---|
| `ARENA_MODE` | `live` cho tài khoản đội, `demo` cho bản trình diễn |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Project URL và key `sb_publishable_…` của cùng project. Hai giá trị được đưa vào config trình duyệt |
| `SUPABASE_PROJECT_REF`, `SUPABASE_ACCESS_TOKEN` | ID project và personal access token để quản trị qua Supabase Management API/CLI |
| `SUPABASE_DB_PASSWORD` | Mật khẩu Postgres của project để chạy migration bằng CLI |
| `SUPABASE_SECRET_KEY` | Key `sb_secret_…` dành cho lệnh đồng bộ chạy trên máy quản trị |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | API token, ID team và ID project Vercel đích |

Chỉ điền giá trị bí mật trực tiếp vào file trên máy vận hành. Khi import Git trên Vercel, build chỉ cần `ARENA_MODE`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`. Thay đổi giá trị công khai cần build lại.

## Chuẩn bị Supabase staging

1. Điền `uername_1`, `pass_1` đến `uername_3`, `pass_3` trong `.env`, cùng token Supabase và Vercel. Username được chuẩn hóa bằng trim và chữ thường. Mật khẩu được gửi đến Supabase Auth để xác thực.
2. Chạy `node --env-file=.env scripts/cloud-live.mjs --apply` để áp dụng migrations, nhập catalog và tạo hoặc cập nhật ba tài khoản. Script liên kết lần lượt với Nhân, Hiếu, Đức và từ chối ghi đè slot đã thuộc tài khoản khác.
3. Bật `ARENA_MODE=live` khi build/deploy. Ba thành viên nhập username và mật khẩu cố định đã được chủ đội cung cấp. Timestamp tracking được ghi khi mở workspace lần đầu.
4. Dùng `ARENA_TEST_URL` với `node --env-file=.env tests/cloud-live.mjs` để kiểm tra ba tài khoản trên URL thật. Test đổi bookmark rồi khôi phục, mở và kết thúc phiên luyện tập khi chưa có phiên đang chạy.

```powershell
supabase link --project-ref $env:SUPABASE_PROJECT_REF
supabase db push --dry-run --include-seed
supabase db push --include-seed
```

```sql
update public.team_members
set auth_user_id = '<UUID của tài khoản Auth>'::uuid
where team_id = '00000000-0000-4000-8000-000000000001'
  and member_order = 1 and auth_user_id is null
returning member_order, display_name, auth_user_id;
```

Quản trị viên xác minh quyền sở hữu handle trực tiếp với thành viên trước khi ghi `cf_handle` và `cf_handle_verified_at`. Giữ handle trống nếu chưa xác minh. Chạy `npm run sync:cf` để nhập dữ liệu chính thức sau mốc tracking cho các bài trong catalog thật 2025 và catalog mẫu. Đổi handle đã xác minh cần đối chiếu lịch sử trước. Sync được kích hoạt thủ công. Nút Refresh trong ứng dụng đọc trạng thái mới từ Supabase.

## Deploy Vercel

**Qua API từ máy vận hành.** Điền ID project/team có sẵn và token trong `.env`. Lệnh dưới đây build từ cấu hình local, gửi các file tĩnh và quy tắc header, rồi chờ Vercel báo READY. Mặc định tạo Preview.

```powershell
npm run deploy:vercel
$env:ARENA_TEST_URL = 'https://<preview-url>'
npm run test:preview
```

Khi phát hành production, chọn đúng project và Supabase production trong môi trường vận hành, sau đó chạy `npm run deploy:vercel -- --production`. Quá trình deploy frontend độc lập với migration database.

**Qua Git.** Chọn Root Directory là thư mục chứa `vercel.json`, preset **Other**, Node 22 hoặc 24. Cấu hình trong repository đặt build command `node scripts/build.mjs`, output `dist` và bỏ qua cài dependency ở build. Cấu hình riêng môi trường Preview và Production.

Nhật ký và kết quả từng phase nằm trong [docs/MVP.md](docs/MVP.md). Chi tiết schema, nghiệp vụ và phạm vi worker nằm trong [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md). Hướng dẫn dịch vụ gốc: [Supabase Password Auth](https://supabase.com/docs/guides/auth/passwords), [Supabase migrations](https://supabase.com/docs/guides/deployment/database-migrations), [Vercel Deployments API](https://vercel.com/docs/rest-api/deployments/create-a-new-deployment).


## Kho Codeforces 2025

Kho hiện có 123 contest, 837 mã bài và 902 lượt bài xuất hiện trong contest. Bài dùng chung giữa hai division được liên kết qua `contest_problems`. Dữ liệu được lấy theo năm bắt đầu contest ở UTC.

Trong 837 bài, 562 bài đã được đọc lời giải hoặc code tham khảo để ghi tag có lý do và nguồn. 275 bài còn cần kiểm chứng. Bộ lọc Training chỉ sử dụng các tag có phương thức `solution_review`. Các tín hiệu nhận diện thao tác trong code được lưu để rà soát tiếp.

Theo yêu cầu cập nhật, dữ liệu đã thu thập được giữ lại. Việc bổ sung bài mới yêu cầu lời giải đã được đọc trực tiếp trên Codeforces. Bài chỉ có file đính kèm, liên kết ngoài hoặc phần hướng dẫn chưa tải được sẽ được bỏ qua khi bổ sung.

- `public/catalog-2025.json` lưu metadata tương thích cấu trúc catalog.
- `data/reviews-2025.json` lưu kết quả đọc lời giải, lý do, vai trò và nguồn của từng tag.
- `public/training-tags-2025.json` là dữ liệu tạo từ kết quả review và `../dictionary.json`.
- `data/editorials-2025.json` lưu liên kết giữa contest và bài editorial.

Chạy các lệnh sau từ thư mục `hcmus-arena`.

```powershell
node scripts/build-training-tags.mjs
npm.cmd test
npm.cmd run build
node scripts/export-cf2025-sql.mjs catalog-2025.sql
```

File SQL dùng trong Supabase SQL Editor hoặc qua kết nối PostgreSQL có quyền quản trị. Export chỉ tạo file local, và yêu cầu đường dẫn chưa tồn tại. Việc nhập chạy trong transaction, có khóa chống chạy chồng và có thể chạy lại. Quan hệ bài dùng chung được giữ trong `contests.source_payload.contest_problems`.

Problemset và Random đọc kho tĩnh ngay trong bản build, có bộ lọc chủ đề và tag theo dictionary, nguồn lời giải trong phần Training tags. Mỗi lần hiện tối đa 50 bài và có nút tải thêm. Bộ lọc Any rating bao gồm bài chưa có rating. Trong chế độ live, bookmark và phiên luyện tập lưu vào Supabase cho kho 2025. Worker nhận các bài trong kho thật khi đồng bộ handle đã xác minh.

Xem thêm [báo cáo dữ liệu](docs/CODEFORCES-2025.md).

Ba handle Codeforces của đội là Nhân (`NhaVanVietCode`), Hiếu (`HTTi`) và Đức (`_minhduccp`). Kiểm tra liên kết bằng `node --env-file=.env tests/linked-handles.mjs`. Khi cần liên kết lại, chạy `node --env-file=.env scripts/link-handles.mjs NhaVanVietCode HTTi _minhduccp`.

Lịch sử Recent AC hiển thị cả ba thành viên. View all mở lịch sử AC kể từ mốc tracking của từng người, có phân trang, mỗi lần nộp AC là một dòng. Dùng `node --env-file=.env scripts/import-accepted-history.mjs` để cập nhật toàn bộ lịch sử từ Codeforces, gồm các bài ngoài catalog, tính từ mốc tracking. AC từ phiên giải trên web được bổ sung qua bảng submissions hiện tại.


Đồng bộ hoạt động Codeforces chạy khi web đang mở và lúc đăng nhập. Mỗi 30 giây, server chọn một thành viên trong đội để quét toàn bộ cửa sổ submission sau mốc tracking; ba thành viên được xử lý luân phiên. AC làm ngoài Random và ngoài catalog vẫn vào thống kê, Recent AC và thông báo. Mỗi bài chỉ tính một lần trong tổng bài đã giải. Nút Check AC ưu tiên kiểm tra tài khoản đang đăng nhập. Có thể chạy đồng bộ cả đội từ máy vận hành bằng `npm run sync:cf`.
