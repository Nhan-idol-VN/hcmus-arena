# Dữ liệu Codeforces 2025

## Phạm vi và trạng thái

Kho đã lưu 123 contest công khai ngoài Gym bắt đầu trong năm 2025 theo UTC. API problemset trả 816 mã bài. Đối chiếu danh sách bài của toàn bộ contest bổ sung thành 837 mã bài và 902 lượt xuất hiện. Có các bài dùng chung giữa division với chỉ số khác nhau.

562 bài đã được gắn tag sau khi đọc lời giải hoặc code tham khảo. 275 bài đang chờ kiểm chứng, gồm 40 bài có tín hiệu kỹ thuật trong code và 54 bài chưa có nguồn phù hợp. Các bài đã review có thể cần bổ sung kỹ thuật khi đọc thêm lời giải. Trạng thái reviewed thể hiện có bằng chứng cho tag hiện có.

Quy tắc bổ sung mới theo yêu cầu của chủ dự án chỉ nhận lời giải đọc trực tiếp trên Codeforces. Các dữ liệu trước yêu cầu này, bao gồm nguồn PDF của ban tổ chức và code từ GitHub, được giữ lại. Các lần thu thập sau chỉ thêm bài khi có assignment solution_review dẫn tới bài blog trực tiếp trên codeforces.com.

## Nguồn

Metadata sử dụng contest.list, problemset.problems và danh sách problems trong contest.standings. Collector đọc phần đầu danh sách để hạn chế tải dữ liệu người thi.

- https://codeforces.com/apiHelp/methods
- https://codeforces.com/api/contest.list?gym=false
- https://codeforces.com/api/problemset.problems

Nguồn tag của từng bài nằm trong data/reviews-2025.json. Code tham khảo trên GitHub dùng URL có commit cố định. Lời giải dạng file của ICPC đã đọc trước khi đổi phạm vi được giữ theo trang tài liệu. Nội dung giải đầy đủ được dùng để đối chiếu trong cache local, dữ liệu phát hành chứa lý do ngắn do người rà soát viết và đường dẫn nguồn.

## Dictionary

Dictionary hiện có 402 tag. Đã bổ sung Misra-Gries Heavy Hitters từ 2149G, Run-Length Encoding từ 2094D và Median Minimizes Absolute Deviations từ 2149D. Mỗi tag có định nghĩa, nhóm, điểm cần phân biệt và nguồn tham chiếu. Các tag official của Codeforces được lưu riêng trong official_tags. Alias chỉ phục vụ tìm ứng viên.

## Kiểm chứng

Đã chạy 14 kiểm thử Node, gồm schema, vai trò database, RLS, nhập catalog hai lần trên PostgreSQL nhúng, độ nhất quán dictionary, nguồn tag và ánh xạ bài dùng chung. Kiểm thử trình duyệt desktop, mobile và live UI với Supabase giả lập đã chạy qua. Đã áp dụng migrations và nhập 123 contest, 837 bài vào Supabase. Bản live đã được phát hành trên project Vercel hcmus-arena-staging. Ba tài khoản cố định được liên kết với Nhân, Hiếu, Đức. Kiểm thử cả ba tài khoản trên https://hcmus-arena-staging.vercel.app đã chạy qua.

## Công việc còn lại

Tiếp tục đọc các lời giải có sẵn trực tiếp trên Codeforces cho 275 bài còn chờ. Chỉ các tag đã đọc và có lý do được dùng làm bộ lọc Training. Worker đã nhận kho 2025. Nhập lịch sử AC yêu cầu handle được chủ đội xác minh và chạy lệnh sync.
