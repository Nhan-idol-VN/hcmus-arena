# HCMUS-DoiTuongThuy rửa hận

Web luyện Codeforces của đội Nhân, Hiếu và Đức. Thành viên bốc bài theo phần kiến thức muốn cải thiện, theo dõi thời gian giải và xem lượt AC gần đây của cả đội. [Mở web](https://hcmus-arena-staging.vercel.app)

## Luyện tập

- **Random Problem** cho phép bốc bài ngay hoặc mở **Constraints** để chọn năm, khoảng rating, trạng thái và tag. Đồng hồ bắt đầu khi chọn bài. Trong phiên, bạn có thể hiện tag, hủy bài hoặc bấm **Check AC**.
- **Problemset** có 6.122 mã bài trong bản phát hành gồm các năm 2013–2014 và 2017–2025. **Topic** lọc theo nhóm kiến thức, **Training** theo kỹ thuật đã gắn nhãn từ lời giải, **CF** theo tag chính thức của Codeforces.
- **Recent AC** ghi nhận lượt nộp thành công kể từ khi web bắt đầu theo dõi từng thành viên, kể cả bài làm trực tiếp trên Codeforces. Với bài làm trong phiên Random, web hiển thị được thời gian từ lúc bốc bài đến khi AC.

## Chạy trên máy

Dùng Node.js 22.9 trở lên và npm. Từ thư mục vừa clone, chạy

```sh
cd hcmus-arena
npm ci
npm run dev
```

Mở [localhost:3000](http://127.0.0.1:3000). Bản clone mới chạy ở chế độ demo. Để chạy với Supabase, sao chép `.env.example` thành `.env` trong thư mục `hcmus-arena`, đặt `ARENA_MODE=live` và điền `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`. Các tác vụ phía máy chủ như kiểm tra AC cần thêm `SUPABASE_SECRET_KEY`. [Hướng dẫn cấu hình và vận hành](hcmus-arena/README.md)

## Kiểm thử và build

Chạy trong thư mục `hcmus-arena`. Bộ test dùng PostgreSQL cục bộ qua PGlite để kiểm tra migrations, phân quyền và khả năng nhập lại kho bài.

```sh
npm test
npm run build
npm run preview
```

`npm run preview` phục vụ thư mục `dist/` trên cổng 3000. Dừng dev server trước nếu đang dùng cổng đó. Khi triển khai từ Git lên Vercel, chọn **Root Directory** là `hcmus-arena`; lệnh build và thư mục đầu ra đã có trong `vercel.json`.

## Cùng phát triển

| Vị trí | Nội dung |
|---|---|
| `hcmus-arena/public/` | Giao diện Metallic Edition và danh mục bài dùng trên trình duyệt |
| `hcmus-arena/api/`, `hcmus-arena/supabase/` | API kiểm tra AC, schema, migrations, chính sách RLS và seed |
| `hcmus-arena/data/`, `dictionary.json` | Dữ liệu đã nhập theo năm và từ điển chủ đề, kỹ thuật |
| `hcmus-arena/scripts/`, `hcmus-arena/tests/` | Công cụ build, đồng bộ, nhập dữ liệu và kiểm thử |

Khi bổ sung một năm, giao cho người rà soát bộ mẫu trong `handoff/codeforces-year-kit/` của ứng dụng. Kết quả bàn giao là một file `codeforces-YYYY.json` gồm danh mục bài, nhãn luyện tập, nguồn editorial và lý do gắn nhãn. [Quy ước dữ liệu](hcmus-arena/docs/DATA-HANDOFF.md) · [Độ phủ theo năm](hcmus-arena/docs/CODEFORCES-2017-2019.md) · [Kiến trúc và nghiệp vụ](hcmus-arena/docs/IMPLEMENTATION.md)
