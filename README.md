# HCMUS-DoiTuongThuy rửa hận

Web luyện Codeforces cho một đội ICPC ba người (Nhân, Hiếu, Đức): bốc bài theo đúng phần kiến thức đang yếu, bấm giờ, tự xác nhận AC từ Codeforces và cùng theo dõi tiến độ.

*A training arena for a three-person ICPC team: topic-targeted problem picking, server-verified accepted submissions and shared progress, built on static JavaScript, Supabase and Vercel.*

**[▶ Xem demo, không cần tài khoản](https://hcmus-arena-staging.vercel.app/?demo)** · [Trang đăng nhập của đội](https://hcmus-arena-staging.vercel.app)

![Bốc bài ngẫu nhiên với tag chính thức và nhãn kỹ thuật](hcmus-arena/docs/screenshots/random.png)

## Bài toán

Tag của Codeforces khá rộng: biết một bài thuộc `dp` hay `math` chưa đủ để chọn bài luyện đúng kỹ thuật. Tiến độ của từng người trong đội cũng nằm rải rác trên các tài khoản riêng. Dự án giải quyết hai việc đó bằng một kho bài được gắn nhãn kỹ thuật từ lời giải và một không gian luyện tập chung.

## Tính năng chính

- **Random Problem**: lọc theo rating, năm, trạng thái và tag rồi bốc bài. Đồng hồ lưu trên server nên tải lại trang không mất.
- **Check AC**: server đối chiếu submission trên Codeforces. AC làm trực tiếp trên Codeforces, kể cả bài ngoài kho, vẫn được ghi nhận khi có thành viên đang mở web.
- **Problemset**: tìm kiếm và lọc theo ba chế độ: nhóm kiến thức (**Topic**), kỹ thuật cụ thể (**Training**), tag chính thức (**CF**).
- **Hoạt động đội**: Recent AC, thông báo khi đồng đội giải được bài, bookmark cá nhân, thống kê theo ngày.
- **Demo công khai**: khách xem được cả bảy trang. Dữ liệu demo nằm riêng trong trình duyệt và có ghi nhãn, không đọc hay ghi dữ liệu của đội.

![Problemset với bộ lọc và hai lớp tag](hcmus-arena/docs/screenshots/problemset.png)

## Con số

| | |
|---|---|
| Bài trong kho | **6.122** bài, 1.022 contest (2013–2014 và 2017–2025) |
| Bài đã có nhãn kỹ thuật | **5.847** bài (khoảng 95%), 9.800 lượt gắn nhãn |
| Từ điển chủ đề | 402 tag chia 14 nhóm, mỗi tag có định nghĩa và điểm cần phân biệt |
| Database | 12 migration PostgreSQL |
| Kiểm thử | 23 test Node và các bộ test trình duyệt bằng Playwright |

## Thu thập và phân loại dữ liệu

```mermaid
flowchart LR
  API["Codeforces API<br/>contest, bài, rating, tag"] --> M["Metadata theo năm"]
  E["Lời giải / editorial"] --> R["Đọc lời giải,<br/>chọn tag trong từ điển"]
  D["dictionary.json"] --> R
  M --> R
  R --> V["Kiểm tra tag, lý do, nguồn"]
  R -- "chưa đủ bằng chứng" --> P["Không gắn nhãn,<br/>ghi lại để rà tiếp"]
  V --> J["JSON tĩnh cho web<br/>và Postgres"]
```

**1. Metadata.** Danh sách contest, bài, rating và tag chính thức lấy từ Codeforces API. Script giãn cách và thử lại khi lỗi, gộp bài dùng chung giữa hai division (cùng tên, cùng giờ bắt đầu), và không xóa dữ liệu đã có chỉ vì một lần tải lỗi. → [collect_cf2025.py](hcmus-arena/scripts/collect_cf2025.py)

**2. Từ điển.** Nhãn chỉ được chọn từ [dictionary.json](dictionary.json). Tag mới phải kèm định nghĩa, nhóm và căn cứ, rồi mới được hợp nhất.

**3. Phân loại theo lời giải.** Nhãn dựa trên cách lời giải thực sự dùng kỹ thuật, không suy từ tên bài, tag chính thức hay từ khóa đơn lẻ. Công việc được chia theo năm thành các gói giao cho AI agent, dùng chung một [bộ quy tắc](hcmus-arena/handoff/codeforces-year-kit/PROMPT.md) và [định dạng kết quả](hcmus-arena/handoff/codeforces-year-kit/OUTPUT.md). Mỗi nhãn có vai trò (`primary`, `supporting`, `alternative`), một lý do ngắn và đường dẫn nguồn.

**4. Kiểm tra và nhập.** Script và test đối chiếu tag với từ điển, kiểm tra nguồn và lý do, ánh xạ bài dùng chung, và việc nhập vào PostgreSQL hai lần liên tiếp. Kho không lưu toàn văn lời giải.

Ví dụ với bài [2065G, Skibidus and Capping](https://codeforces.com/contest/2065/problem/G):

| | |
|---|---|
| Tag của Codeforces | `combinatorics`, `math`, `number theory` |
| Nhãn của dự án | **Prime Factorization** (chính), **Least Common Multiple** (phụ) |
| Lý do | Phân loại hai số theo số lượng thừa số nguyên tố để đếm các cặp có bội chung nhỏ nhất là tích của hai số nguyên tố. |
| Nguồn | [Editorial](https://codeforces.com/blog/entry/139178) |

Đường dẫn nguồn không phải lúc nào cũng trỏ thẳng tới editorial. Hơn một nửa số nhãn dẫn tới trang contest vì dữ liệu thu thập không kèm link blog. Chi tiết theo từng năm: [độ phủ dữ liệu](hcmus-arena/docs/CODEFORCES-2017-2019.md).

## Điểm kỹ thuật đáng chú ý

**Phân quyền nằm ở database.** Row Level Security giới hạn mỗi thành viên trong dữ liệu đội mình, thông báo và bookmark chỉ chủ nhân đọc được. Các thao tác ghi quan trọng đi qua hàm `SECURITY DEFINER` lấy danh tính từ JWT, không tin ID do trình duyệt gửi lên. Khách ẩn danh chỉ đọc được kho bài. → [migrations](hcmus-arena/supabase/migrations/)

**Xác nhận AC không tin client.** Một serverless function tự gọi API Codeforces theo handle đã xác minh. Cả đội dùng chung một lease có cooldown 20 giây để không gọi dồn. Lần quét lỗi hoặc thiếu trang thì giữ nguyên trạng thái cũ, quét lại không tạo AC hay thông báo trùng. → [check-ac.mjs](hcmus-arena/api/check-ac.mjs)

**Không framework, không thư viện chạy ở frontend.** Giao diện viết bằng ES module thuần. Phần phiên đăng nhập tự cài đặt: làm mới token, khóa giữa các tab bằng Web Locks, đăng xuất đồng bộ, giữ phiên khi mạng lỗi tạm thời. → [auth.js](hcmus-arena/public/auth.js)

**Test chạy trên PostgreSQL thật, không mock database.** PGlite chạy migrations ngay trong test để kiểm tra RLS, tranh chấp khi bắt đầu, hủy, chấp nhận phiên giải và việc nhập lại kho bài nhiều lần. → [tests](hcmus-arena/tests/)

**Tải trang theo từng phần.** Menu hiện ngay sau khi đăng nhập, kho bài, Recent AC và dữ liệu đội tải độc lập. Một lần đo trên bản 2.540 bài: đăng nhập giảm từ 5,18 xuống 2,28 giây, mở lại từ 3,25 xuống 1,11 giây. → [ghi chép](hcmus-arena/docs/IMPLEMENTATION.md#live-page-startup)

## Kiến trúc

```mermaid
flowchart LR
  B["Trình duyệt<br/>ES modules, JSON kho bài"]
  subgraph Vercel
    S["File tĩnh"]
    F["/api/check-ac"]
  end
  subgraph Supabase
    A["Auth"]
    D[("Postgres<br/>RLS + RPC")]
  end
  CF["Codeforces API"]
  S --> B
  B -- đăng nhập --> A
  B -- "JWT + publishable key" --> D
  B -- yêu cầu kiểm tra AC --> F
  F -- "secret key chỉ ở server" --> D
  F --> CF
```

## Giới hạn hiện tại

- Web phục vụ đúng một đội ba người. Tài khoản do người vận hành tạo, chưa có đăng ký tự phục vụ.
- Virtual Contest mới là bấm giờ luyện tập, chưa tính virtual rating từ bảng điểm chính thức.
- Đồng bộ Codeforces chạy khi có người đang mở web, chưa có cron nền.
- 275 bài (thuộc năm 2025) đang chờ đọc lời giải để gắn nhãn.
- Độ chính xác của nhãn chưa được đo trên một tập gán tay độc lập.

## Chạy trên máy

Cần Node.js 22.9 trở lên.

```sh
cd hcmus-arena
npm ci
npm run dev        # http://127.0.0.1:3000
npm test
```

Bản clone mới chạy ở chế độ demo, không cần cấu hình gì. Để chạy với Supabase, sao chép `.env.example` thành `.env` rồi đặt `ARENA_MODE=live`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (thêm `SUPABASE_SECRET_KEY` cho tác vụ phía server). `npm run build` tạo `dist/`. [Hướng dẫn cấu hình và vận hành](hcmus-arena/README.md)

## Cấu trúc thư mục

| Vị trí | Nội dung |
|---|---|
| `hcmus-arena/public/` | Giao diện và danh mục bài dùng trên trình duyệt |
| `hcmus-arena/api/` | API kiểm tra AC |
| `hcmus-arena/supabase/` | Schema, migrations, chính sách RLS, seed |
| `hcmus-arena/data/`, `dictionary.json` | Dữ liệu theo năm và từ điển chủ đề, kỹ thuật |
| `hcmus-arena/scripts/`, `hcmus-arena/tests/` | Build, đồng bộ, nhập dữ liệu, kiểm thử |

Tài liệu thêm: [kiến trúc và nghiệp vụ](hcmus-arena/docs/IMPLEMENTATION.md) · [độ phủ dữ liệu theo năm](hcmus-arena/docs/CODEFORCES-2017-2019.md) · [báo cáo dữ liệu 2025](hcmus-arena/docs/CODEFORCES-2025.md)
