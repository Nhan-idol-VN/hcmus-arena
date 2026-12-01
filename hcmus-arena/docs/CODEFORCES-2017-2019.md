# Bổ sung dữ liệu Codeforces các năm 2013–2014 và 2017–2024

| Năm UTC | Contest đã kết thúc trong contest.list | Bài trong problemset.problems | Bài đã rà và nhập |
|---|---:|---:|---:|
| 2013 | 118 | 508¹ | 202 |
| 2014 | 114 | 490¹ | 200 |
| 2017 | 151 | 686 | 8 |
| 2018 | 167 | 872 | 433 |
| 2019 | 176 | 950 | 9 |
| 2020 | 175 | 936 | 983 |
| 2021 | 145 | 828 | 877 |
| 2022 | 139 | 867 | 860 |
| 2023 | 137 | 862 | 862 |
| 2024 | 128 | 887¹ | 851 |

¹ File bàn giao năm 2013, 2014 và 2024 bổ sung danh sách bài từ trang contest khi kho problemset thiếu dữ liệu. Các file kết quả nhập lên web ghi lý do cho từng bài bỏ qua hoặc chờ rà soát.

- Bản bổ sung năm 2013 thêm 120 bài. [Kết quả năm 2013](../data/codeforces-2013.json) có 202 bài từ 54 contest, với 253 vị trí, 51 ánh xạ bài dùng chung và 306 mục `skipped`. Hai tag bổ sung ban đầu có bằng chứng trong lời giải [Linear Programming cho 375E](https://codeforces.com/blog/entry/10084) và [Geometric Inversion cho 372E](https://codeforces.com/blog/entry/9944).
- Bản bổ sung năm 2014 thêm 142 bài. [Kết quả năm 2014](../data/codeforces-2014.json) có 200 bài từ 53 contest, với 251 vị trí, 51 ánh xạ bài dùng chung và 290 mục `skipped`.
- 2017 dùng lời giải trên [Good Bye 2017 Editorial](https://codeforces.com/blog/entry/56713).
- 2018 đã đối chiếu lời giải hoặc mã hiển thị trực tiếp trên Codeforces cho 433 bài từ 99 contest. Các lời giải đọc được trong phần bình luận có đường dẫn đến bình luận cụ thể. [Danh mục khảo sát](../data/cf-2018-inventory.json) ghi nhận danh sách bài từ 163 trong 167 trang contest. [Kết quả năm 2018](../data/codeforces-2018.json) lưu 1.054 mã bài theo contest, trong đó 621 mã chờ xác minh lời giải. Một bài chung giữa các division có thể xuất hiện dưới nhiều mã. Nguồn chỉ hiện “Tutorial is loading…” hoặc chỉ trỏ tới link hay tệp được giữ ngoài đợt nhập.
- 2019 đối chiếu từng phần mã lời giải hiển thị trong [Codeforces Round 595 Editorial](https://codeforces.com/blog/entry/70779).
- Năm 2020 có 983 mã bài từ 163 contest và 1.943 lượt gắn tag luyện tập. Trong đó 973 mã có tag Codeforces, 867 mã có thống kê số người giải và 46 mã có liên kết blog. [Dữ liệu năm 2020](../data/codeforces-2020.json)
- Năm 2021 có 877 mã bài từ 136 contest và 1.733 lượt gắn tag luyện tập. Trong đó 874 mã có tag Codeforces, 775 mã có thống kê số người giải và 47 mã có liên kết blog. [Dữ liệu năm 2021](../data/codeforces-2021.json)

Cả hai bộ 2020 và 2021 giữ từng mã theo contest, kể cả khi hai division dùng chung bài. Mọi mã được nhập đều có văn bản editorial trong gói thu thập. Các nguồn còn lại dẫn đến trang contest. Theo file bàn giao, 19 editorial của năm 2020 và 13 editorial của năm 2021 được gắn tag dựa trên phần đầu của lời giải.

- Năm 2022 có 860 mã bài từ 132 contest, với 1.844 lượt gắn tag luyện tập. Cả 860 mã đều có văn bản editorial trong gói thu thập và có tag chính thức của Codeforces. Có 810 mã có thống kê số người giải theo đúng mã bài. Phần nguồn dẫn đến blog cho 17 mã và đến trang contest cho 843 mã. Trong 923 mã đã khảo sát, 53 mã thiếu editorial và 10 mã thiếu bằng chứng để phân loại. [Dữ liệu năm 2022](../data/codeforces-2022.json)
- Năm 2023 có 862 bài, 955 vị trí trong 137 contest và 93 ánh xạ bài dùng chung. File bàn giao có 1.099 lượt gắn tag, gồm hai tag bổ sung Base Conversion và Minimum-Cost Arborescence. Có 832 bài dẫn tới blog hoặc thảo luận và 30 bài dẫn tới mã bài nộp trên Codeforces. [Dữ liệu năm 2023](../data/codeforces-2023.json)
- 2024 nhập [851 bài từ 123 contest](../data/codeforces-2024.json), với 902 vị trí và 51 ánh xạ bài dùng chung. File nhập ghi riêng 36 bài có nguồn thuộc diện PDF (13), editorial ngoài Codeforces (12) hoặc phân tích từ đề (11). Ba tag bổ sung đi cùng các review đã nhập gồm Triangle Inequality, Interactive Query Design và Cartesian Tree.

Mỗi bài có tag theo dictionary và lý do gắn tag. Không lưu toàn văn hoặc mã lời giải. File gốc theo năm nằm tại `data/codeforces-YYYY.json`. File tĩnh `public/archive-2017-2019.json` tập hợp metadata và tag để web hiển thị cùng kho 2025. Loader lấy năm theo contest và phân trang khi đọc catalog Supabase. SQL tái nhập theo năm và chỉ cập nhật các assignment thuộc năm đó của các bài được nhập.

Chạy `python scripts/build_historical_archive.py` để tạo lại file tĩnh sau khi cập nhật dữ liệu theo năm. Kiểm thử PostgreSQL nhập lại các bộ dữ liệu, đối chiếu số bài hiển thị, kiểm tra tag và kiểm tra ánh xạ vị trí dùng chung.
