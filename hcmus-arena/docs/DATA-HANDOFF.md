# Bàn giao dữ liệu Codeforces theo năm

Bản rút gọn: [codeforces-year-kit.zip](../deliverables/codeforces-year-kit.zip). ZIP gồm đúng bốn file:

- [PROMPT.md](../handoff/codeforces-year-kit/PROMPT.md): chỗ điền danh sách năm, mục tiêu và quy tắc cốt lõi cho Agent.
- OUTPUT.md: yêu cầu cấu trúc kết quả, không bắt buộc công cụ hoặc quy trình.
- dictionary.json: dictionary gốc đầy đủ để phân loại nhất quán.
- codeforces-2025.example.json: mẫu một bài từ kho 2025, được đánh dấu example.

Nhận lại một file codeforces-YYYY.json cho mỗi năm được giao. Hợp đồng rút gọn arena.cf-year.v2 gồm catalog, reviews có nguồn và lý do, dictionary_additions, alias_evidence, skipped, provenance và report. Không bắt buộc hash, nhật ký đọc, scripts hay file trung gian. Bộ này thay thế hợp đồng v1 trước đó; bản cũ lưu riêng trong .local-backups và không gửi cho đồng đội.

Chỉ nhận bài có lời giải dạng nội dung trực tiếp trên Codeforces. Agent tự chọn cách thực hiện, nhưng phải giữ metadata, tag và bằng chứng đúng, báo trung thực complete/partial. Đề xuất bổ sung dictionary nằm ngay trong file kết quả để bên duy trì hợp nhất.

Bên duy trì sẽ rà dữ liệu, hợp nhất taxonomy, cập nhật importer/loader nhiều năm và kiểm thử trước khi phát hành. Không reset tiến trình giải để bổ sung catalog.

Tạo lại ZIP bằng `python scripts/package-cf-year-kit.py`. Script dùng allowlist bốn file; checksum nằm riêng tại deliverables/codeforces-year-kit.zip.sha256. Đã kiểm tra nội dung ZIP, JSON mẫu và dictionary. Website/database không thay đổi trong lần rút gọn này.
