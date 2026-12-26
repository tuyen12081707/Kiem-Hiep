# Plan: nhân vật, đạo tu, chiêu thức, pháp bảo, linh thú

Trạng thái: **đang làm bản thử Đợt 0** (25/12/2026). Phần đạo, chiêu thức, pháp bảo, linh thú chưa viết code. Các con số là đề xuất ban đầu, sẽ chỉnh sau khi chơi thử.

## 1. Truyện tu tiên có gì, game đang thiếu gì

| Thành phần | Game hiện nay | Hướng làm |
|---|---|---|
| Cảnh giới | 10 bậc, có độ kiếp | Giữ nguyên |
| Cách đánh | 4 đường: Kiếm, Thể, Pháp, Linh | Giữ nguyên |
| **Đạo**: Tiên, Ma, Yêu, Quỷ, Phật, Cổ | Chưa có | **Thêm** (mục 3) |
| Linh căn, thiên phú | Có | Giữ nguyên |
| **Ý cảnh** ngộ đạo ở cảnh giới cao | Chưa có | Thêm ở đợt cuối |
| Chiêu thức | 11 chiêu, 12 biến chiêu, mỗi chiêu cố định một phím | **Làm lại bảng, cho chọn chiêu mang theo** (mục 4) |
| **Pháp bảo** | Chưa có | **Thêm** (mục 5) |
| **Linh thú** | Chưa có | **Thêm** (mục 6) |
| Luyện đan, phù, trận | Có Độ Kiếp Đan, một chiêu phù, một chiêu trận | Để sau, coi là nghề phụ |

Bài học từ Tiên Nghịch: nhân vật chính tu song song tiên và cổ tộc. Cổ tộc chia ba nhánh: cổ thần mạnh thân thể, cổ yêu mạnh thần thông, cổ ma thiên về ma đạo. Mỗi nhánh tính sức mạnh bằng 1 đến 9 sao, sao hiện ở trán, mắt trái hoặc mắt phải. Điểm đáng học là **mỗi đạo có nguồn sức mạnh, dấu hiệu trên người và cái giá riêng**, không chỉ khác vài phần trăm chỉ số.

Game đang công khai trên mạng nên chỉ học ý tưởng chung. Không dùng tên nhân vật, tên bảo vật riêng hay tạo hình của Tiên Nghịch.

## 2. Làm nhân vật đẹp

> **Đổi hướng 25/12/2026:** bỏ việc tự nặn, dùng mẫu làm sẵn giấy phép CC0 từ kho Mint (nguồn ở `tools/blender/ready/NGUON.md`). `tools/blender/build_ready.py` gắn xương của game vào mẫu. Công tắc `READY_MADE` ở `rigStyles.ts`; tắt đi thì về bản tự dựng.
>
> Người dùng đã chốt. 4 đường tu có màu áo và phụ kiện riêng, 7 màu y phục chọn được. Đổi lại: không nặn mặt, đổi tóc được. Kẻ địch đã thay bằng 4 mẫu cùng kho; Ma Tôn và phân thân dựng từ mẫu nam. Phần bên dưới là hướng cũ, giữ để tham khảo.

### Vì sao hiện nay xấu

Xem từ ảnh chụp trong game:

- **Mặt**: tả thực nửa vời. Mắt nhỏ, mũi đổ bóng gắt, môi viền cứng, nét mặt nữ bị cứng khi nhìn nghiêng.
- **Tóc**: bết sát đầu, chân tóc thẳng như đội mũ, lọn bên má bị răng cưa.
- **Dáng**: bắp tay và vai phồng như bơm hơi, cổ lún vào áo, đứng đơ.
- **Trang phục**: áo trơn, tà như hình nón. Mũ miện và vai giáp quá to, trông như nhựa.

### Hướng tạo hình

Kiểu hoạt hình 3D tiên hiệp Trung Quốc: da mịn, mắt to và có hồn, bóng đổ mềm, tóc dài bay, áo nhiều lớp. Không tả thực, cũng không hẳn anime phẳng.

| Phần | Nam | Nữ |
|---|---|---|
| Mặt | Cằm gọn, mày kiếm, mắt phượng, mũi cao thanh | Mặt trái xoan, mắt to đuôi hơi xếch, môi nhỏ |
| Dáng | Cao khoảng 7,5 đến 8 đầu, vai vừa, eo gọn | Khoảng 7,5 đầu, vai nhỏ, cổ dài |
| Tóc | Dài nửa búi, mái rủ hai bên | Dài ngang lưng, búi cài trâm |

Việc cụ thể:

1. Nặn lại mặt và dáng gốc, thêm đốt cổ. Các thanh trượt giữ nguyên nhưng giới hạn trong khoảng còn đẹp.
2. Vẽ lại mắt: tròng nhiều lớp, đốm sáng, mi trên đậm. Thêm chớp mắt và vài biểu cảm.
3. Bóng trên mặt đi theo hình vẽ sẵn (kỹ thuật SDF của Genshin) để mũi và má không bị loang bóng xấu.
4. Tóc thành khối lọn lớn có vệt sáng, mái và đuôi tóc đung đưa.
5. Y phục nhiều lớp, có hoa văn, tay áo rủ. Thu nhỏ mũ miện và vai giáp.
6. Mỗi bộ có ba bậc theo cảnh giới. Mỗi đạo có dấu hiệu riêng (mục 3).
7. Tư thế đứng, chạy và rút kiếm mềm hơn. Ánh sáng riêng cho màn chọn nhân vật.

### Ba cách làm

| | A. Nặn lại bằng Blender | B. VRoid Studio | C. AI tạo mô hình trả phí (Tripo) |
|---|---|---|---|
| Tiền | Miễn phí | Miễn phí | Khoảng 16 đến 20 USD mỗi tháng, các nguồn báo giá lệch nhau |
| Độ đẹp | Chưa chắc, phải xem bản thử | Đẹp ổn định, ngả anime | Dáng đẹp, mặt và tóc thường phải sửa |
| Màn Dung Mạo, nặn mặt theo ảnh | **Giữ được** | **Phải bỏ**: điều khoản cấm ứng dụng cho ghép hoặc nặn nhân vật từ lưới VRoid | Phải làm lại |
| Động tác đang có | Dùng tiếp | Phải khớp lại xương | Phải khớp lại xương |

**Đề xuất: A, nhưng làm bản thử trước.** Tôi dựng một nam và một nữ, chụp cận mặt, nửa người, toàn thân và lúc đang đánh, đặt cạnh ảnh cũ. Bạn thấy đẹp mới làm tiếp. Nếu sau hai vòng sửa vẫn chưa đẹp thì chuyển sang B với các nhân vật dựng sẵn.

Cách A cần tải Blender (miễn phí, máy chưa có) và tệp thân người CC0 của Blender Studio. Tôi sẽ hỏi bạn trước khi tải, kèm dung lượng.

Đổi khuôn mặt thì phần nặn mặt theo ảnh phải đo lại. Việc đó cần một bộ ảnh mẫu, nên tính năng này có thể tạm tắt trong lúc làm.

## 3. Đạo: chọn ở Trúc Cơ

Nhân vật gồm hai lựa chọn: **cách đánh** (Kiếm, Thể, Pháp, Linh, chọn lúc tạo) và **đạo** (chọn khi lên Trúc Cơ). Ví dụ Kiếm Tu theo Ma đạo, Pháp Tu theo Tiên đạo. Bản lưu cũ đã qua Trúc Cơ thì được chọn ở bồ đoàn. Đổi đạo tốn Linh Thạch và giữ nguyên cảnh giới.

### Đợt đầu: ba đạo

| | Tiên đạo | Ma đạo | Yêu đạo |
|---|---|---|---|
| Lối chơi | Chuẩn xác, giữ khoảng cách | Càng đánh càng mạnh, mạo hiểm | Nhanh, phối hợp với linh thú |
| Thanh riêng | **Đạo Tâm**: đầy khi gạt, né chuẩn | **Ma Khí**: đầy khi chém trúng, hạ địch | **Yêu Huyết**: đầy khi mình và linh thú cùng đánh |
| Khi đầy | Thần thông kế tiếp miễn nội lực, mạnh thêm 40% | Nhập Ma 10 giây: công +30%, hút 4% máu | Hóa Yêu 10 giây: tốc độ +20%, đòn thường thành vuốt |
| Cái giá | Trúng đòn mất một phần thanh | Nhập Ma thì nhận thêm 15% sát thương, không thiền được. Độ kiếp thêm một đạo lôi | Hết Hóa Yêu thì hồi nội lực chậm 8 giây |
| Dấu hiệu | Vòng sáng, áo trắng, dải lụa bay | Vân đỏ trên mặt, mắt đỏ, khói đen, áo đen đỏ | Tai hoặc sừng, đồng tử dọc, đuôi linh khí |
| Chiêu 1 (Trúc Cơ, 60) | Thanh Tâm Kiếm Vũ: mưa kiếm theo mục tiêu | Huyết Trảo: vồ và kéo địch lại | Liệt Phong Trảo: ba vuốt liên tiếp |
| Chiêu 2 (Kết Đan, 140) | Tiên Hạc Hộ Pháp: hạc linh chặn đòn rồi phản kích | Vạn Hồn Phiên: phất cờ gọi hồn đuổi địch | Yêu Ảnh Phân Thân: hai bóng thú cùng đánh |
| Chiêu 3 (Hóa Thần, 260) | Thiên Môn Khai: cổng trời giáng cột sáng | Ma Thần Giáng Thế: ma ảnh khổng lồ đập đất | Yêu Hoàng Chân Thân: hóa thú lớn trong chốc lát |

### Đợt sau

- **Quỷ đạo**: thu hồn địch đã hạ, gọi tối đa năm hồn đánh cùng.
- **Phật đạo**: đỡ đòn tích kim thân, đầy thì phản lại.
- **Cổ đạo**: không dùng nội lực, đổi máu lấy sức mạnh, tăng theo sao.
- **Ý cảnh** từ Hóa Thần, chọn một: *Sinh Tử* (cận tử thì bùng nổ), *Nhân Quả* (trả lại sát thương vừa nhận), *Chân Giả* (để lại phân thân đánh lừa địch).

## 4. Bảng chiêu thức

Vấn đề hiện nay: 11 chiêu chiếm 11 phím, danh sách dài phải cuộn, không thể thêm chiêu nữa. Phím `C` vẫn mở bảng nhưng chia thẻ:

**Tu Luyện · Chiêu Thức · Pháp Bảo · Linh Thú · Phường Thị**

Thẻ Chiêu Thức:

- Bên trái là các chiêu dạng ô hình, lọc theo Kiếm chiêu, Thần thông, Đạo pháp.
- Bên phải là chi tiết: sát thương, nội lực, hồi chiêu, biến chiêu đi kèm, đoạn diễn chiêu bằng chính nhân vật.
- Dưới cùng là các ô trang bị. Kéo thả hoặc chạm để đổi, chỉ đổi được ngoài trận.
- Mỗi chiêu nâng được 5 tầng. Tầng 3 và tầng 5 đổi cách hoạt động, ví dụ kiếm khí tách đôi.

| Phím | Ô |
|---|---|
| Chuột trái | Liên hoàn, cố định |
| Q E R X Z B | Sáu ô chiêu tự chọn |
| N | Một ô tuyệt học (Pháp Tướng, Phiên Thiên Chưởng, Kiếm Vực, chiêu 3 của đạo) |
| Y, U | Hai pháp bảo |
| L | Lệnh linh thú |
| H | Ngự kiếm |

Mặc định vẫn như bây giờ. Thay đổi đáng chú ý: ba tuyệt học đang ở N, Y, U sẽ chỉ mang được một trong một trận. Biến chiêu đi theo chiêu, không theo phím. Điện thoại dùng cùng số ô nên màn hình không chật thêm.

## 5. Pháp bảo

Năm bậc: **Pháp khí** (Luyện Khí), **Linh khí** (Trúc Cơ), **Pháp bảo** (Kết Đan), **Linh bảo** (Hóa Thần), **Tiên khí** (Hợp Thể). Mang hai món. Một món được chọn làm **bản mệnh**: tăng cấp cùng cảnh giới và bay quanh người.

| Tên | Bậc | Giá | Tác dụng khi dùng |
|---|---|---|---|
| Hộ Tâm Kính | Pháp khí | 40 | Chặn trọn một đòn |
| Phược Tiên Tác | Pháp khí | 60 | Trói một địch 2 giây, Boss chỉ bị chậm |
| Tử Kim Hồ Lô | Linh khí | 120 | Hút ám khí rồi phun trả |
| Phong Hỏa Phiến | Linh khí | 150 | Quạt lửa hình nón, thổi lùi |
| Trấn Sơn Ấn | Pháp bảo | 260 | Ấn khổng lồ rơi xuống, tổn thế mạnh |
| Nhiếp Hồn Linh | Pháp bảo | 300 | Rung chuông, địch quanh thân khựng lại |
| Huyền Thiên Đỉnh | Linh bảo | 480 | Vòng đỉnh hồi máu và giảm sát thương |
| Lưu Quang Kính | Tiên khí | 600 | Quay về vị trí và máu của 3 giây trước |

## 6. Linh thú

Mang theo một con. Linh thú đi theo, tự đánh nhẹ, có một chiêu theo lệnh phím `L`. Linh thú không chết và không chặn đường. Nuôi bằng Linh Thạch từ cấp 1 đến 10, cấp 5 đổi hình.

| Tên | Hệ | Giá | Chiêu theo lệnh |
|---|---|---|---|
| Linh Hồ | Hỏa | 80 | Hồ hỏa mê hoặc địch |
| Thanh Loan | Mộc | 120 | Bay vòng hồi máu |
| Huyền Quy | Thủy | 200 | Mai rùa chắn phía trước |
| Lôi Báo | Kim | 320 | Vồ mục tiêu, tổn thế |
| Thạch Kỳ Lân | Thổ | 450 | Dậm đất hất tung |
| Ấu Long | Tùy linh căn | 600 | Phun hơi rồng, từ cấp 5 cưỡi được thay ngự kiếm |

## 7. Phường thị và kinh tế

- Mua bằng Linh Thạch kiếm trong game. **Không nạp tiền thật.**
- Mỗi món cho xem thử hình 3D và ghi rõ điều kiện cảnh giới. Không quay thưởng ngẫu nhiên.
- Mua hết pháp bảo là 2010, hết linh thú là 1770, ba chiêu của một đạo là 460. Đường chính chỉ cho khoảng 720, nên **cần Vạn Ma Tháp** làm chỗ kiếm thêm (tầng 1 đến 20 cho khoảng 3075).
- Ở cùng cảnh giới, pháp bảo, linh thú và đạo cộng lại không làm nhân vật mạnh hơn quá 35%.
- Tỷ thí qua mạng: lúc đầu tắt pháp bảo, linh thú và chiêu của đạo. Chỉ hiện ngoại hình mới sau khi kiểm tra hai máy.

## 8. Thứ tự làm

> Thứ tự và phạm vi mới: xem [ROADMAP.md](ROADMAP.md) (đang chờ duyệt).

| Đợt | Nội dung | Xong khi |
|---|---|---|
| 0 | Bản thử tạo hình một nam, một nữ | Bạn xem ảnh và chọn |
| 1 | Hoàn thiện nhân vật, tóc, y phục, màn chọn nhân vật | Đẹp ở cả cận mặt và lúc đánh, vẫn 60 fps, điện thoại chạy được |
| 2 | Bảng chiêu thức và ô trang bị | Đổi chiêu được trên máy tính và điện thoại, bản lưu cũ mở được |
| 3 | Tiên, Ma, Yêu: thanh riêng, 9 chiêu, ngoại hình | Mỗi đạo chơi khác hẳn, bot qua được cả game |
| 4 | Vạn Ma Tháp, pháp bảo, phường thị | 8 pháp bảo dùng được, test kinh tế đạt |
| 5 | Linh thú | 6 con, không kẹt đường, không tụt khung hình |
| 6 | Quỷ, Phật, Cổ, ý cảnh | Như đợt 3 |

Xong đợt nào dừng cho bạn chơi thử đợt đó. Mục cảm giác chiến đấu và âm thanh trong `SPECS.md` lùi lại sau.

Giới hạn kỹ thuật: hiệu ứng dựng sẵn trước để không giật, không thêm đèn, mô hình linh thú và pháp bảo chỉ tải khi cần, bản lưu thêm trường mới mà không hỏng bản cũ.

## 9. Cần bạn chốt

1. **Cách làm nhân vật:** đề xuất A, bắt đầu bằng bản thử. Cần bạn đồng ý cho tải Blender và tệp thân người.
2. **Ba đạo đầu tiên:** đề xuất Tiên, Ma, Yêu.
3. **Ô chiêu:** đề xuất chỉ mang một tuyệt học mỗi trận.

## 10. Nguồn tham khảo

Phần Tiên Nghịch lấy từ bài tổng hợp của người đọc, không phải nguyên tác, nên có thể sai chi tiết. Tôi chưa mở được trang bách khoa chính về truyện.

- Cổ thần, cổ yêu, cổ ma: [Sohu](https://www.sohu.com/a/815022150_121458245), [Qidian](https://m.qidian.com/ask/qmifowzforh)
- Thần thông và ý cảnh trong Tiên Nghịch: [Sohu](https://www.sohu.com/a/817596046_122038113), [Baidu Baike](https://baike.baidu.com/item/%E7%8E%8B%E6%9E%97/5175358)
- Các đường tu Pháp, Kiếm, Ma, Thể: [Pháp Tu](https://game.xiaomi.com/viewpoint/1408334072_1680509021906_13), [Ma Tu](https://game.xiaomi.com/viewpoint/1408334072_1680835526003_13), [Moegirl](https://mzh.moegirl.org.cn/%E4%BF%AE%E7%9C%9F)
- Pháp khí, pháp bảo, bản mệnh: [Bilibili](https://www.bilibili.com/opus/1108712521514090497)
- Bóng mặt SDF: [URPSimpleGenshinShaders](https://github.com/NoiRC256/URPSimpleGenshinShaders), [phân tích của Adrian Mendez](https://adrianmendez.artstation.com/projects/wJZ4Gg)
- Điều khoản VRoid: [hướng dẫn](https://vroid.com/en/studio/guidelines), [dùng thương mại](https://vroid.pixiv.help/hc/en-us/articles/4405813333657-Can-I-use-the-models-created-with-VRoid-Studio-Stable-Ver-for-commercial-purposes). Tôi đọc qua kết quả tìm kiếm, cần đọc bản đầy đủ nếu chọn cách B.
- Giá Tripo: [Toolradar](https://toolradar.com/tools/tripo-ai/pricing), [CostBench](https://www.costbench.com/software/ai-3d-generation/tripo-ai/)
