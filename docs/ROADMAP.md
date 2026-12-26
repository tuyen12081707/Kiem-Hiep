# Lộ trình Thần Kiếm Lục

Trạng thái: **P1 đến P9 đã phát hành** (26/12/2026). Đợt tiếp theo, P10 đến P15: [SPECS-1.1.md](SPECS-1.1.md). Sổ tu sĩ chạy trên Cloudflare, chi tiết ở [BAO-CAO.md](BAO-CAO.md). Mỗi khung giới hạn 5 người theo yêu cầu, thay cho 25. Đổi hướng: từ game hành động chơi một mình sang **game tu tiên nhiều người cùng một thế giới**. Bản lộ trình này thay cho các bản trước. Chi tiết thiết kế đạo, chiêu, pháp bảo, linh thú vẫn ở [PLAN-NHAN-VAT.md](PLAN-NHAN-VAT.md).

## 1. Game sẽ thành gì

Đăng nhập là vào **Tiên Thành**: khoảng 25 người trong cùng một cảnh, thấy nhau chạy, thiền, bay. Chạm vào ai thì mở **thẻ tu sĩ** của người đó, rồi từ thẻ làm tiếp: kết bạn, nhắn tin, tỷ thí, mời vào tổ đội, xin vào tông môn, bái sư, kết đạo lữ.

Vòng chơi: thiền lấy tu vi → đột phá → vào bí cảnh, leo tháp lấy đồ và nguyên liệu → luyện đan, rèn đồ → mạnh hơn → tranh hạng, đánh Boss chung, xây tông môn.

Điểm riêng so với game tu tiên treo máy: **đánh thật bằng tay**, có gạt, né, biến chiêu. Phần này đã có và được giữ.

**Thẻ tu sĩ gồm:** nhân vật 3D, tên, cảnh giới, đạo tu, linh căn, biểu đồ sáu trục (đã có), trang bị, pháp bảo, linh thú, tông môn, đạo lữ, sư phụ, hạng đấu trường, tầng tháp cao nhất. Người chơi được ẩn phần trang bị.

## 2. Toàn bộ tính năng

| Nhóm | Tính năng | Nền đã có | Bản đầu | Bản đầy đủ |
|---|---|---|---|---|
| **Thế giới chung** | Tiên Thành, thẻ tu sĩ | Dựng nhân vật người khác (tỷ thí) | P1 | P5 |
| | Chat, bạn bè, tổ đội | Link mời phòng | P1, P3 | P5 |
| **Tu luyện** | Thiền lấy tu vi, cả khi thoát game | Thiền hồi máu, 10 cảnh giới | P2 | P4 |
| | Đột phá, lôi kiếp | Có đủ | Có | P2 |
| | Tẩy tủy linh căn | Linh căn, thiên phú | P2 | P2 |
| | Bảng chiêu thức, Tiên đạo, Ma đạo | 11 chiêu, 12 biến chiêu | P2 | P4 |
| **Vượt ải** | Bí Cảnh | 3 khu, 3 loại địch, 2 Boss | P3 | P7 |
| | Tháp Vô Hạn, chọn thẻ chúc phúc | Bản nháp tháp, màn chọn thẻ thiên phú | P3 | P6 (mùa giải) |
| | Đấu Trường, điểm ELO | Tỷ thí thời gian thực | P6 | P6 |
| | World Boss | 2 Boss | P6 | P7 |
| **Tiên nghề** | Luyện Đan, chỉnh lửa | Độ Kiếp Đan | P3 | P4 |
| | Luyện Khí, cường hóa, khảm ngọc | Chưa có | P3 (tới +5) | P7 (tới +15) |
| | Linh Điền, sủng thú canh vườn | Chưa có | P4 | P5 |
| | Động Phủ | Chưa có | P4 | P5 |
| | Pháp bảo, linh thú | Chưa có | P4 | P7 |
| **Xã hội** | Tông Môn | Chưa có | P5 | P7 (bang chiến, Trấn Tông Thần Thú) |
| | Đạo Lữ, phó bản song tu | Chưa có | P5 | P5 |
| | Sư Đồ | Chưa có | P5 | P5 |
| | Vạn Bảo Lâu | Chưa có | P7 | P7 |

## 3. Nền kỹ thuật: cần máy chủ riêng

Hiện mọi thứ nằm trong trình duyệt, máy ai người đó tự khai chỉ số. Chơi một mình thì được. Có chợ, xếp hạng và tông môn thì người gian lận sẽ phá hỏng, nên **đá, đồ, tu vi, điểm hạng phải do máy chủ giữ**.

| | Firebase đang dùng | Cloudflare Durable Objects |
|---|---|---|
| Miễn phí | 100 kết nối cùng lúc, tải về 10 GB mỗi tháng | 100.000 lượt gọi và 13.000 GB-giây mỗi ngày |
| Tiên Thành 25 người | Khoảng 2 đến 3 giờ là hết 10 GB | Khoảng 28 giờ-phòng mỗi ngày, tổng khoảng 110 giờ-người mỗi ngày |
| Chạy luật chơi trên máy chủ | Gói miễn phí không có | Có, viết bằng TypeScript nên dùng lại được `src/core` |
| Khi đông | Trả theo dung lượng tải | Từ 5 USD mỗi tháng |

Các con số trong hàng Tiên Thành là ước tính: gói tin khoảng 200 byte, Firebase gửi 10 lần mỗi giây, Cloudflare gửi 5 lần mỗi giây.

**Đề xuất: Cloudflare Durable Objects.** Bắt đầu bằng gói miễn phí. Vượt hạn mức miễn phí thì máy chủ ngừng nhận tới ngày hôm sau chứ không tự trừ tiền. Tỷ thí giữ ở Firebase tới P6. Độ trễ từ Việt Nam phải đo ở Tuần 1 trước khi đi tiếp.

**Máy chủ phân xử tới đâu:**

- Giữ và tính: tu vi, đá, đồ, đột phá, luyện đan, cường hóa, chợ, tông môn, điểm hạng.
- Kiểm tra hợp lý: kết quả bí cảnh và tháp (thời gian, số địch, trần phần thưởng), sát thương lên World Boss.
- Không mô phỏng: từng nhát kiếm. Làm vậy quá nặng, nên đấu hạng vẫn có thể bị gian lận tinh vi. Kết quả hai bên khai lệch nhau thì hủy trận.

## 4. Cắt thành phase

| Phase | Tuần | Kết quả | Bản |
|---|---|---|---|
| **P1. Nhiều người một khung** | 1, 2 | Vào Tiên Thành, thấy nhau, xem thẻ tu sĩ, chat, rủ tỷ thí | 0.2 |
| **P2. Tu sĩ trên máy chủ** | 3 đến 5 | Tài khoản, tu vi khi thoát game, túi đồ, bảng chiêu, Tiên và Ma | 0.3 |
| **P3. Vượt ải, chế tạo** | 6 đến 8 | Bí Cảnh tổ đội, Tháp Vô Hạn, luyện đan, rèn đồ | **0.4, phát hành lần đầu** |
| **P4. Động phủ** | 9 đến 11 | Nhà riêng, linh điền, linh thú, pháp bảo | 0.5 |
| **P5. Xã hội** | 12 đến 14 | Tông môn, đạo lữ, sư đồ | 0.6 |
| **P6. Tranh hạng** | 15 đến 17 | Đấu Trường ELO, World Boss, mùa giải | 0.7 |
| **P7. Kinh tế lớn** | 18 đến 20 | Vạn Bảo Lâu, bang chiến, +15 | **1.0** |

Mỗi tuần kết thúc bằng một bản chơi được, bạn chơi thử rồi mới sang tuần sau. Từ P4 trở đi số tuần là ước lượng thô, chốt lại sau khi phát hành bản 0.4.

### P1. Nhiều người một khung

**Tuần 1: thử nền**
- Máy chủ phòng 25 người, đo độ trễ và chi phí thật.
- Tiên Thành bản đầu: dựng lại từ sân Cổ Tự, chưa dựng khu mới.
- Thấy người khác chạy, thiền, bay, có tên và cảnh giới trên đầu.
- Sửa chân lún đất.

**Tuần 2: chạm vào nhau**
- Thẻ tu sĩ, chat phòng, câu nói nhanh, chặn và báo xấu.
- Rủ tỷ thí ngay từ thẻ.
- Màn hình còn 8 ô, camera xa hơn trong Tiên Thành.

**Xong khi:** 25 nhân vật giả lập cùng cảnh vẫn đạt 60 khung hình/giây trên máy tính và 30 trên điện thoại; hai người thật ở hai mạng khác nhau gặp được nhau, xem thẻ và tỷ thí.

### P2. Tu sĩ trên máy chủ

- **Tuần 3:** tài khoản (chơi ngay bằng khách, gắn Google sau), chuyển bản lưu cũ lên một lần, máy chủ giữ đá và cảnh giới.
- **Tuần 4:** thiền lấy tu vi, tính cả lúc thoát game tối đa 12 giờ. Tẩy tủy linh căn. Túi đồ và sáu ô trang bị.
- **Tuần 5:** bảng chiêu thức, chọn chiêu mang theo. Tiên đạo và Ma đạo, mỗi đạo hai chiêu.

**Xong khi:** đổi máy vẫn còn nhân vật, sửa số trong trình duyệt không làm mình giàu lên.

### P3. Vượt ải, chế tạo

- **Tuần 6:** Bí Cảnh một đến ba người, dùng lại ba khu đang có, rơi đồ và nguyên liệu.
- **Tuần 7:** Tháp Vô Hạn, hết mỗi tầng chọn một trong ba thẻ chúc phúc.
- **Tuần 8:** luyện đan có canh lửa, rèn đồ, cường hóa tới +5. Chỉnh màu, tiếng đánh thật, phản kích, vùng báo đòn. Phát hành.

**Xong khi:** ba người đi hết một bí cảnh không lệch nhau, một người mới chơi được hai giờ mà không hết việc.

### P4. Động phủ

- **Tuần 9:** động phủ riêng, linh tuyền và linh mạch tăng tốc tu luyện, bạn bè vào thăm.
- **Tuần 10:** linh điền: gieo, tưới, thu. Trộm vườn có giới hạn, sủng thú canh vườn.
- **Tuần 11:** Linh Hồ, Thanh Loan và ba pháp bảo đầu.

### P5. Xã hội

- **Tuần 12:** tông môn: lập, gia nhập, chức vụ, cống hiến, kỹ năng tông môn, chat riêng.
- **Tuần 13:** đạo lữ: thân mật, cầu hôn, phó bản hai người.
- **Tuần 14:** sư đồ: bái sư, nhiệm vụ chung, thưởng khi đồ đệ đột phá.

### P6. Tranh hạng

- **Tuần 15:** Đấu Trường ELO, Phong Thần Bảng.
- **Tuần 16:** World Boss theo giờ, chia phòng 25 người, máu chung do máy chủ giữ.
- **Tuần 17:** mùa giải cho tháp và đấu trường, phần thưởng là ngoại trang.

### P7. Kinh tế lớn

- **Tuần 18:** Vạn Bảo Lâu: rao bán, đấu giá, phí giao dịch để đá không mất giá.
- **Tuần 19:** bang chiến giành linh địa, Trấn Tông Thần Thú.
- **Tuần 20:** cường hóa tới +15, khảm ngọc, cân bằng, phát hành 1.0.

### P8. Hành trình 13 màn

- Mười màn mới sau Hoa Sơn, mỗi màn một vùng đất, một trùm và một luật riêng, mạnh dần, mở theo cảnh giới.
- Năm loại phản diện thường và mười trùm mới, trùm nào cũng nổi cuồng khi còn nửa máu.
- Qua mỗi màn hiện bảng: đi tiếp, đi lại, hoặc về màn hình chính. Thiên Hạ Đồ để chọn màn.

### P9. Người giao việc

- Mười nhân vật ở ba khu chính, Tiên Thành và năm màn mới, mỗi người ba việc nối nhau.
- Nhận việc bằng cách nói chuyện, báo việc tại chỗ hoặc trong bảng Nhiệm Vụ.

## 5. Sau bản 1.0

P10 yêu thú và trùm riêng, P11 cốt truyện, P12 đạo, pháp bảo, linh thú, P13 việc mỗi ngày và đường tu sau Chân Tiên, P14 chơi cùng nhau, P15 người mới, âm thanh, vận hành. Chi tiết ở [SPECS-1.1.md](SPECS-1.1.md).

Để sau nữa: Quỷ, Phật, Cổ đạo, vẽ phù, bày trận.

## 6. Nếu phải cắt bớt

| Mức | Gồm | Được gì |
|---|---|---|
| Thử nhanh | P1 | Biết chắc "nhiều người một khung" có chạy và có vui không |
| **Đề xuất** | P1 đến P3 | Game online chơi được lâu, phát hành lần đầu |
| Đầy đủ | P1 đến P7 | Đủ danh sách tính năng |

## 7. Rủi ro và nguyên tắc

- **Vắng người.** Game nhiều người mà vào không thấy ai thì hỏng. Dồn người vào cùng một Tiên Thành trước khi mở phòng mới; mọi thứ ở P2 đến P4 đều chơi một mình được.
- **Điện thoại yếu.** 25 nhân vật cùng lúc rất nặng. Người ở xa dùng bản giảm chi tiết, tắt áo choàng và tay áo bay.
- **Gian lận và lạm phát.** Vạn Bảo Lâu để cuối, sau khi số đá trong game đã ổn định.
- **Chat.** Phải có chặn, báo xấu, lọc từ và giới hạn tốc độ ngay từ ngày đầu.
- **Không nạp tiền thật, không quay thưởng, không đổi đồ ra tiền.** Cường hóa thất bại không làm mất đồ.
- **Pháp lý.** Game online có tương tác giữa người chơi có thể cần giấy phép khi phát hành tại Việt Nam. Nên hỏi người rành luật trước khi phát hành rộng ở bản 0.4.
- **Bản một người đang chạy** không bị bỏ: máy chủ hỏng thì vẫn chơi được phần nhập môn.

## 8. Học gì từ game mẫu 雾锁山门

Nguồn: [bản chơi thử](https://op7418.github.io/guizang-game-skill/) và tài liệu của skill. Mới xem ảnh, đoạn quay và một đoạn giao chiến, chưa chơi tới Boss.

| | Game mẫu | Game mình | Làm gì |
|---|---|---|---|
| Ô trên màn hình | 8 | 18 khi đã mở hết (13 chiêu và vật phẩm, 5 hệ) | **Gọn còn 8 ô** |
| Góc nhìn | Cao và xa (cao 9,6 m, lùi 8,4 m), thấy cả đám địch | Sau vai, cách khoảng 5 m, địch hay che nhau | **Thử camera lùi xa và cao hơn khi vào trận**, có nút đổi lại |
| Báo đòn | Hình sáng trên đất, có vạch chạy cho biết sắp ra đòn | Có vệt báo, còn đơn giản | **Vẽ lại vùng báo đòn** |
| Màu sắc | Một tông lạnh, địch sẫm, chiêu sáng, dưới chân có vòng sáng | Nhiều màu, nhân vật dễ chìm vào nền | **Mỗi khu một tông, thêm vòng dưới chân** |
| Chữ | Một dòng mục tiêu | Khung hướng dẫn to, nhiều chữ | **Rút ngắn, hiện từng lúc** |
| Khựng khi trúng đòn | Chỉ hai người đang đánh | Dừng cả trận | **Sửa theo** |
| Đỡ xong phản kích | Có | Chưa có | **Thêm** |
| Chém rơi đạn | Có | Chưa có | **Thêm** |
| Âm thanh | Tiếng thu, có lồng tiếng | Sinh bằng code | **Thay bằng tiếng CC0**, chưa làm lồng tiếng |
| Tự hướng về địch, nhấn sớm vẫn nhận, né cắt chiêu, giới hạn số địch cùng đánh | Có | Đã có | Giữ nguyên |

Không học theo: chuyển hẳn sang góc nhìn từ trên xuống (phải làm lại điều khiển, bay và khu vực), gói thành một tệp HTML, công cụ tạo mẫu trả phí. Hình, mẫu và nhạc của game mẫu giữ toàn quyền, mã của skill là AGPL, nên chỉ học cách làm, không chép.

Trong bảng trên, camera và 8 ô vào P1; phản kích, chém rơi đạn, vùng báo đòn, màu và tiếng vào P3.

## 9. Nguồn

- Giới hạn Cloudflare: [giá Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/), [giới hạn](https://developers.cloudflare.com/durable-objects/platform/limits/)
- Giới hạn Firebase: [bảng giá](https://firebase.google.com/pricing)
