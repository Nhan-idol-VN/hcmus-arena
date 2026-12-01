# Thu thập dữ liệu Codeforces cho HCMUS Arena

**Các năm cần thu thập: [2021].**

bạn hãy đọc OUTPUT.md, dictionary.json và file JSON mẫu. Thu thập, đọc lời giải và phân loại các bài tập thuộc các năm được giao, phục vụ luyện tập theo kiến thức. Bạn tự chọn công cụ và cách làm; không bắt buộc quy trình, ngôn ngữ lập trình hoặc script cụ thể.

## Quy tắc cốt lõi

- Lấy contest công khai ngoài Gym, đã kết thúc, bắt đầu trong từng năm theo UTC. Metadata phải từ Codeforces; giữ ID, độ khó và official tags chính xác. Thiếu rating thì để null.
- Chỉ nhận bài có lời giải đọc được trực tiếp trên Codeforces. Bỏ qua bài không có lời giải, chỉ có file tải xuống hoặc chỉ dẫn sang lời giải bên ngoài. Blog chỉ chứa link/file cũng không đủ điều kiện.
- Đọc đúng phần lời giải của bài trước khi gắn tag. Không suy đoán từ tên bài, official tags hay từ khóa đơn lẻ. Mỗi tag phải có URL nguồn và lý do ngắn giải thích cách kỹ thuật đó được dùng trong bài.
- Dùng tag chi tiết từ dictionary.json. Topic được suy ra từ group_ids của tag. Giữ official tags riêng với tag phân loại của dự án.
- Có thể đề xuất tag/topic còn thiếu trong dictionary_additions của kết quả. Giữ nguyên dictionary gốc và ID hiện có; đề xuất mới cần định nghĩa, nhóm và căn cứ rõ ràng để hợp nhất giữa các năm.
- Không gộp hai bài chỉ vì trùng tên. Nếu xác minh là bài dùng chung giữa division, giữ đầy đủ ánh xạ contest/index và giải thích việc gộp.
- Không bịa dữ liệu, nguồn hoặc kết quả đã đọc. Nếu bị chặn hoặc chưa làm xong, báo rõ phần thiếu; không coi lỗi truy cập là bằng chứng không có lời giải. Tôn trọng giới hạn truy cập của nguồn.
- Kết quả chỉ chứa metadata, phân loại, bằng chứng ngắn và báo cáo. Không chứa toàn văn lời giải, tài khoản, key/token hoặc dữ liệu người dùng. Không cần truy cập hay triển khai website.

## Bàn giao

**Mỗi năm đúng một file `codeforces-YYYY.json`**, theo OUTPUT.md. File phải tự đủ thông tin để bên duy trì tích hợp; tag mới và danh sách bài bỏ qua nằm ngay trong file đó.

Kiểm tra tính nhất quán và chất lượng kết quả bằng cách phù hợp trước khi gửi. Báo ngắn gọn số contest/bài đã nhận, phần bỏ qua, đề xuất mới và trạng thái hoàn thành của từng năm. Không tuyên bố hoàn thành nếu vẫn còn công việc chưa xử lý.
