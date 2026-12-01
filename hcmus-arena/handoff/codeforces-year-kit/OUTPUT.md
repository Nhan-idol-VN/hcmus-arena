# Yêu cầu file kết quả

Mỗi năm một file UTF-8 JSON tên `codeforces-YYYY.json`. Xem codeforces-2025.example.json để biết cấu trúc; mẫu chỉ minh họa một bài từ dữ liệu 2025, không phải dữ liệu đầy đủ hoặc kết quả mới.

## Các phần trong file

| Phần | Yêu cầu |
|---|---|
| schema_version | `arena.cf-year.v2` |
| year | Năm được giao, số nguyên |
| dictionary_base_version | Version của dictionary gốc đi kèm |
| catalog | Ba array `contests`, `problems`, `contest_problems` |
| reviews | Object có key là ID bài; mỗi bài được nhận có một review |
| dictionary_additions | `groups:[]`, `tags:[]`, `sources:{}`; để rỗng nếu không bổ sung |
| alias_evidence | Array giải thích các ánh xạ bài dùng chung; rỗng nếu không có |
| skipped | Array bài bỏ qua hoặc chưa xử lý, có ID và lý do cụ thể |
| provenance | `year_basis:"UTC"`, `sources:[URL metadata]`, ghi chú nguồn nếu cần |
| report | `status:"complete"` hoặc `"partial"`, `notes:[]` nêu phạm vi thiếu/lỗi nếu có |

`report.status:"example"` chỉ dùng cho file mẫu. Có thể thêm thông tin nguồn/thời điểm thu thập hữu ích, nhưng không bắt buộc hash nội dung, log thao tác hoặc công cụ cụ thể.

## Catalog

- **Contest:** `id:"cf:1234"`, `source:"cf"`, `cf_contest_id` số nguyên, `name`, `kind` theo API (CF/ICPC/IOI), `start_time` ISO có múi giờ, `contest_year`, `duration_seconds`, `phase:"FINISHED"`, `is_demo:false`.
- **Bài:** `id:"cf:1234:A"`, `contest_id:"cf:1234"`, `problem_index:"A"`, `name`, `rating` số nguyên hoặc null, `official_tags:[]`, `solved_count` số nguyên hoặc null, `is_demo:false`.
- **Slot:** `{ "contest_id":"cf:1234", "problem_index":"A", "problem_id":"cf:1234:A" }`. Không trùng contest/index; mọi tham chiếu phải tồn tại. Khi gộp bài dùng chung, problem_id trỏ đến bài canonical và alias_evidence ghi slot, ID đích, URL cùng lý do xác minh.

Chỉ bài đã đọc lời giải và phân loại có bằng chứng mới vào catalog. Không đưa bài chờ review vào danh sách được nhận.

## Review và tag mới

Mỗi review có `status:"reviewed"`, `sources:[URL lời giải trực tiếp trên Codeforces]`, `assignments:[]`. Mỗi assignment gồm:

- `tag_id`: ID tag selectable trong dictionary hoặc trong phần đề xuất mới.
- `role`: `primary` (ý tưởng chính), `supporting` (kỹ thuật phụ thực sự dùng), hoặc `alternative` (cách khác được nguồn trình bày rõ).
- `method:"solution_review"`, `source_url` nằm trong sources của review.
- `reason`: diễn giải ngắn, riêng cho bài, chỉ ra vì sao tag phù hợp. Có thể thêm `evidence_locator` để chỉ mục/đoạn trong editorial.

Không gán lặp tag_id; không tự áp các tag cha chỉ để điều hướng. Không có giới hạn cứng số tag, nhưng mỗi tag phải giúp người học chọn đúng phần kiến thức cần luyện.

Đề xuất **group** mới có `id`, `name`, `name_vi`. Đề xuất **tag** mới dùng cấu trúc tag trong dictionary.json, tối thiểu có `id`, `name`, `group_ids`, `definition`, `selectable:true`, `status:"active"`, và giải thích/nguồn giúp phân biệt với tag gần nghĩa. ID mới dùng snake_case và không ghi đè ID cũ. Tag mới phải được dùng trong bài có bằng chứng; nếu dùng reference_keys thì khai báo nguồn tương ứng trong sources. Bên duy trì sẽ hợp nhất các đề xuất giữa các năm.

## Bỏ qua và báo cáo

Mỗi phần tử skipped có `problem_id`, `reason`; nên thêm `source_url` và `detail` khi hữu ích. Lý do cần phân biệt không có lời giải trực tiếp, chỉ có file/link ngoài, bằng chứng chưa đủ, bị chặn truy cập và chưa xử lý. Ghi rõ contest chưa kiểm tra được trong report.notes nếu chưa biết đủ danh sách bài.

`complete` nghĩa là đã xử lý phạm vi của năm, kể cả các bài có lý do bỏ qua hợp lệ. Còn bài chưa xử lý hoặc nguồn bị chặn chưa giải quyết thì dùng `partial`. Dữ liệu không được trùng ID, sai năm, thiếu review hoặc mất bài âm thầm; thống kê nếu có phải khớp nội dung.

**Gửi lại chỉ các file `codeforces-YYYY.json` cho các năm được giao.** Không cần gửi scripts, cache, dictionary đã sửa riêng hoặc repository website. Bên duy trì sẽ rà soát và tích hợp dữ liệu vào web.
