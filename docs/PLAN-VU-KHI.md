# Plan: mỗi vũ khí một lối đánh

Lập và làm xong ngày 26/12/2026. Hai tên chiêu thương đổi so với bản đầu vì gần trùng bí kỹ có sẵn: Q là Thất Thám Bàn Xà, E là Độc Long Xuyên Tâm.

## 1. Hiện nay giống và khác nhau ở đâu

| Phần | Hiện nay |
|---|---|
| Chuỗi chém chuột trái | Đã khác theo vũ khí |
| Chiêu Q | Đã khác một phần: khác tên, số tia, tầm; cách ra chiêu vẫn như nhau |
| Chiêu E, chiêu R | **Ai cũng như ai** |
| 13 biến chiêu (W + Q, S + Q, né rồi chém...) | **Gần như ai cũng như ai**, cung thủ vẫn ra chiêu kiếm |
| Bốn ô 1 2 3 4 | Khác theo đường tu, không theo vũ khí |
| Thương | **Chưa có**. Mô hình cây thương và động tác đâm thì đã có sẵn trong mã |

30 nhân vật đang chia: kiếm 9, pháp trượng 6, trọng khí 5, song nhận 4, cung 3, phi đao 3.

## 2. Hướng làm

Phím giữ nguyên, chỉ đổi thứ xảy ra khi bấm. Mỗi vũ khí có **một cơ chế riêng** và **bộ chiêu Q, E, R riêng**. Bốn ô 1 2 3 4 vẫn theo đường tu, nên cùng cầm cung mà một người tu pháp, một người tu thể vẫn khác nhau.

Vũ khí gắn với nhân vật như bây giờ, muốn đổi lối đánh thì đổi nhân vật.

## 3. Bảy lối đánh

| Vũ khí | Cách chơi | Cơ chế riêng |
|---|---|---|
| **Thương** (mới) | Giữ địch ở đầu mũi thương, đâm thẳng xuyên cả hàng | **Mũi thương**: trúng ở nửa ngoài của tầm đánh thì mạnh hơn 30%, bị áp sát thì yếu đi |
| **Kiếm** | Đỡ, gạt rồi phản đòn | **Kiếm ý**: mỗi lần gạt hoặc nối đủ ba nhát được một tầng, đủ ba tầng thì chiêu Q kế tiếp mạnh gấp rưỡi |
| **Cung** | Chạy vòng, bắn từ xa | **Giương cung**: giữ chuột trái càng lâu tên càng mạnh, đầy thì xuyên qua cả hàng. Bấm nhanh vẫn bắn liên tiếp |
| **Pháp trượng** | Đứng tầm trung, đặt trận | **Linh ấn**: linh cầu trúng thì đóng ấn lên địch, đủ ba ấn thì nổ lan |
| **Trọng khí** | Chậm, lì đòn, phá thế | **Bá thể**: đang vung thì không bị khựng, chịu đòn nhẹ hơn 20% |
| **Song nhận** | Áp sát, ra sau lưng | **Liên kích**: đánh liên tục không dừng thì tốc độ tăng dần, tối đa 25%. Đâm sau lưng mạnh hơn |
| **Phi đao** | Tầm gần tới trung, đánh rồi thu đao | **Thu đao**: đao ghim trên đất, chạy ngang qua thì nhặt lại và được giảm hồi chiêu Q |

### Bộ chiêu

| Vũ khí | Q | E | R |
|---|---|---|---|
| Thương | **Thất Thám Bàn Xà**: đâm liên hoàn bảy nhát thành hình quạt | **Độc Long Xuyên Tâm**: lao thẳng, xiên và đẩy địch theo | **Long Đảm Phá Trận**: cắm thương xuống đất, sóng xung kích hất tung cả đám |
| Kiếm | Kiếm Khí Tung Hoành (giữ) | Lăng Ba Vi Bộ (giữ) | Vạn Kiếm Quy Tông (giữ) |
| Cung | Xuyên Vân Tiễn (giữ) | **Phản Bộ Liên Xạ**: nhảy lùi, vừa lùi vừa bắn ba tên | **Lạc Tinh Tiễn Vũ**: mưa tên phủ một vùng, địch trong vùng đi chậm |
| Pháp trượng | Ngũ Linh Châu (giữ) | **Súc Địa Thành Thốn**: dịch chuyển, để lại trận nổ ở chỗ cũ | **Thái Cực Đồ**: trận hút địch vào giữa rồi nổ |
| Trọng khí | Liệt Địa Trảm (giữ) | **Man Ngưu Chàng**: húc thẳng, chặn được đòn thường | **Khai Sơn Kích**: nhảy lên bổ xuống, càng gần tâm càng nặng |
| Song nhận | Song Nguyệt Trảm (giữ) | **Ảnh Bộ**: hiện ra sau lưng địch đang khóa | **Vô Ảnh Loạn Vũ**: chém tám nhát quanh nhiều địch, không trúng đòn lúc múa |
| Phi đao | Thiên Nữ Tán Hoa (giữ) | **Phi Yến Hồi Toàn**: lướt ngang, ném đao vòng rồi quay về | **Vạn Nhận Quy Lưu**: gọi mọi đao trên đất bay về, xuyên qua địch trên đường |

Ba biến chiêu hay dùng nhất, W + Q, S + Q, A / D + Q, cũng đổi theo vũ khí. Ví dụ với cung: tên nặng đẩy lùi, lộn ngược bắn ba tên, lướt ngang bắn quạt. Các biến chiêu còn lại chia làm hai bản: cận chiến và đánh xa.

Số liệu trong plan là điểm khởi đầu, sẽ chỉnh theo kết quả đo ở bước 4.

## 4. Ai cầm thương

Đề xuất chuyển ba nhân vật đang có, không cần mẫu mới:

| Nhân vật | Đang cầm | Lý do |
|---|---|---|
| Thiết Chiến, Tướng quân giải giáp | Trọng khí | Lưng giắt cờ lệnh, đúng dáng võ tướng cầm thương |
| Ngao Kình, Thiếu chủ Long tộc | Trọng khí | Long tộc hợp với trường thương |
| Yến Bắc Thần, Lãng tử áo choàng trắng | Kiếm | Áo trắng thương bạc, và bớt được một người cầm kiếm |

Sau khi chuyển: kiếm 8, pháp trượng 6, song nhận 4, thương 3, trọng khí 3, cung 3, phi đao 3. Người đang chơi ba nhân vật này sẽ thấy vũ khí đổi, còn cảnh giới, đồ và chiêu trong ô giữ nguyên.

## 5. Các bước

| Bước | Làm gì | Xong khi |
|---|---|---|
| **1. Thương** | Vũ khí thứ bảy, ba nhát đâm và quét, cơ chế mũi thương, Q E R, ba nhân vật | Chơi trọn Trúc Lâm bằng thương, hình cây thương không xuyên người |
| **2. Đánh xa** | Cơ chế và Q E R của cung, pháp trượng, phi đao | Ba nhân vật đánh xa qua bí cảnh bằng ba cách khác nhau |
| **3. Cận chiến** | Cơ chế và Q E R của kiếm, trọng khí, song nhận | Như trên với ba loại cận chiến |
| **4. Biến chiêu, treo máy, cân bằng** | Biến chiêu theo vũ khí, treo máy biết dùng từng bộ chiêu, đo và chỉnh số | Bot đánh cùng một trùm: không vũ khí nào nhanh hơn mức giữa quá 15% |
| **5. Hiển thị và đưa lên** | Màn chọn nhân vật ghi rõ lối đánh và ba chiêu, bảng phím đổi tên chiêu theo vũ khí, nút trên điện thoại | Toàn bộ bài thử cũ và mới đều qua, thử lại trên trang thật |

Mỗi bước chạy được riêng nên có thể đưa lên từng phần. Phase 9 trước đây mất khoảng 20 phút, dựa vào đó tôi ước cả năm bước khoảng 1,5 tới 2,5 giờ tôi làm liền, tính cả chạy thử. Bước 4 khó đoán nhất vì phải đo rồi chỉnh nhiều lần.

## 6. Ràng buộc

- **Bản lưu cũ mở được**: vũ khí suy ra từ nhân vật, không lưu thêm gì. Chiêu E, R đã học vẫn là đã học, chỉ đổi cách ra chiêu.
- **Tỷ thí công bằng**: người bị đánh tự phân xử, nên hiệu ứng hút, đẩy, làm chậm phải do máy người bị đánh tự áp và có giới hạn. Chưa làm kịp thì tắt riêng hiệu ứng đó khi tỷ thí.
- **Điện thoại**: giương cung là giữ nút Chém. Không thêm nút mới.
- **Không giật**: hiệu ứng mới dựng sẵn từ lúc nạp, số đèn giữ nguyên, đo lại nhịp khung hình sau bước 3.

## 7. Không làm trong plan này

Đổi vũ khí giữa trận, vũ khí thứ tám, và thêm nhân vật mới. Làm được sau nếu bạn muốn.

## 8. Biểu tượng chiêu

Bạn dặn mỗi môn phái một kiểu để khỏi nhầm, nên:

- Bốn nút binh khí hình tròn, mỗi binh khí một bộ hình vẽ và một màu: kiếm ngọc, thương đỏ, trọng khí đồng, song nhận tím, cung lục, trượng lam, phi đao thép.
- Bí kỹ mang khung của đường tu: kiếm hình lá kiếm, thể vuông như khiên, pháp tròn viền kép, linh hình lá. Viền đỏ là Ma đạo, viền trắng ngọc là Tiên đạo.
- `tests/arms.test.ts` báo lỗi nếu có hai nút trùng hình hoặc trùng tên.

## 9. Kết quả đo

Bot đánh hai bí cảnh ở Kết Đan, mỗi binh khí hai nhân vật. Lượt qua ải của cận chiến mất 39 đến 67 giây, đánh xa 55 đến 118 giây nhưng ít thua hơn. Bot không biết gạt đòn, đâm lưng hay giương cung, nên kiếm, song nhận và cung trong tay người chơi mạnh hơn số này.
