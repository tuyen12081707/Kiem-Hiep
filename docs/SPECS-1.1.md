# Specs bản 1.1: Phase 10 đến 15

Ngày 26/12/2026. Chín phase đầu đã lên mạng, xem [BAO-CAO.md](BAO-CAO.md). Tài liệu này ghi phần còn thiếu và cách làm. **Chưa viết dòng mã nào.**

## 1. Đang thiếu gì

Rà từ mã nguồn, xếp theo mức người chơi dễ nhận ra.

| Thiếu | Hiện trạng | Phase |
|---|---|---|
| **Quái và trùm trông giống nhau** | 27 loại địch dùng chung 6 mẫu người, chỉ khác màu, vũ khí, cỡ. Không có con thú nào. Thiên Yêu tên "Cửu Vĩ", "Địa Yêu" vẫn là hình người | 10 |
| **Không có cốt truyện** | 13 màn chỉ có tên và một câu tả. Trùm không nói gì, không có cảnh vào trận, qua màn 13 không có kết | 11 |
| **Tiên đạo và Ma đạo chưa khác nhiều** | Chỉ khác chỉ số và một chiêu ở phím 9. Thanh Đạo Tâm, Ma Khí trong kế hoạch cũ chưa làm. Yêu đạo chưa có | 12 |
| **Pháp bảo, linh thú còn ít** | 3 trên 8 pháp bảo, 2 trên 6 linh thú | 12 |
| **Hết việc khi tới Chân Tiên** | Nhiệm vụ chính dừng ở bước 40, sau đó chỉ còn việc hằng ngày | 13 |
| **Ít lý do quay lại mỗi ngày** | Chưa có hộp thư, điểm danh, thành tựu, sự kiện | 13 |
| **Khó chơi cùng nhau** | Sổ bằng hữu chỉ lưu trên một máy. Đi bí cảnh phải tự đưa mã, chưa tự tìm được đồng đội | 14 |
| **Báo xấu không ai xử lý** | Đơn báo xấu lưu lên Firebase nhưng chưa có chỗ xem. Người chơi chưa tự xóa được sổ của mình | 14 |
| **Người mới dễ ngợp** | Chỉ có lời nhắc rời rạc, chưa có màn tập. Chưa chọn được độ khó | 15 |
| **Nhạc còn máy móc** | Tiếng đánh là tiếng thu thật, nhạc nền vẫn sinh bằng mã, mọi màn chung một điệu | 15 |
| **Không biết khi nào game lỗi** | Người chơi gặp lỗi thì mình không nhận được gì | 15 |

## 2. Thứ tự đề xuất

| Phase | Tên | Người chơi thấy gì |
|---|---|---|
| **P10** | Yêu thú và trùm riêng | Sói, hổ, xà yêu, thạch nhân; mười trùm hành trình và năm Thiên Yêu có hình riêng |
| **P11** | Cốt truyện | Lời thoại, cảnh trùm ra mặt, kết thúc |
| **P12** | Đạo, pháp bảo, linh thú | Ba đạo chơi khác hẳn nhau, đủ 8 pháp bảo và 6 linh thú |
| **P13** | Quay lại mỗi ngày | Hộp thư, điểm danh, thành tựu, sự kiện tuần, đường tu sau Chân Tiên |
| **P14** | Chơi cùng nhau | Bằng hữu, tìm đội tự động, xử lý báo xấu, xóa sổ |
| **P15** | Người mới, âm thanh, vận hành | Màn tập, ba mức độ khó, nhạc thật, tự báo lỗi |

Làm P10 trước vì đó là chỗ thiếu dễ thấy nhất và P11 cần trùm có hình riêng. **Nếu bạn sắp mời người lạ vào chơi thì đưa P14 và P15 lên trước.**

## 3. Chi tiết

### P9.5 Đại tu bản đồ, camera và nhân vật (làm trước P10)

**Trạng thái: xong và đã đưa lên trang thật ngày 26/12/2026.** Chưa thử trên điện thoại thật. Đã duyệt và làm ở P9.6: tải thêm 20 mẫu nhân vật.

Người dùng chốt 26/12/2026: "map trước", "làm cao cao nhìn đồ họa cho đẹp", "map dài ra nữa, đa dạng mọi thứ", "mỗi người chọn một nhân vật khác nhau", làm trọn rồi kiểm tra buổi chiều.

#### Bản đồ
- Cảnh mẫu để học bố cục, màu và không khí: Tru Tiên Thế Giới, Tiên Kiếm 7, Cổ Kiếm Kỳ Đàm 3, Tiên Kiếm Thế Giới. Không chép y nguyên bản đồ của họ, không đưa ảnh của họ vào kho mã.
- Bộ cảnh dựng bằng `tools/map/build_kit.py` (Blender), nướng sẵn bóng khuất, nén vào `src/assets/scene`. Game gắn vật liệu theo tên mảng.
- Mỗi màn dài gấp đôi trở lên, có cao độ thật (bậc thang, cầu), ít nhất năm bãi đánh, và ít nhất một điểm ngắm cảnh.
- Mười ba màn, mười ba phong cảnh:

| Màn | Phong cảnh | Điểm nhấn |
|---|---|---|
| Rừng Trúc Thanh Phong | Rừng trúc sớm mai | Suối, cầu đá, thác, trà đình |
| Cổ Tự Hoang Phế | Phong đỏ trên vách, chiều tà | Bảo tháp, chính điện đổ nát |
| Đỉnh Hoa Sơn | Tiên môn trên biển mây | Núi trụ, bậc trời, đảo nổi |
| Hắc Phong Trại | Hẻm núi mùa thu | Chòi canh, lều, cổng trại |
| Vong Xuyên Độ | Sông sen đêm trăng | Thuyền, đèn hoa đăng, cầu vòm |
| Tuyết Vực Cô Thành | Thành tuyết | Mái phủ tuyết, tùng trắng, băng |
| Vạn Cốt Quật | Hang xương | Sườn thú khổng lồ, nấm sáng |
| Lạc Nhật Sa Hải | Sa mạc hoàng hôn | Tháp chìm trong cát, ốc đảo |
| Thiên Hỏa Lô | Lòng núi lửa | Sông dung nham, lò lớn |
| Tử Điện Lôi Trì | Đảo treo trong bão | Cột thu lôi, cầu xích |
| Thiên Ma Cung | Cung điện đen đỏ | Dãy điện, cổng lớn |
| Cửu U Hoàng Tuyền | Đầm đêm phát sáng | Bỉ ngạn, đèn hồn |
| Trụy Tiên Đài | Đảo nổi vàng nắng | Thác giữa trời, đào, cổng trời gãy |

- Tiên Thành thành quảng trường tông môn, động phủ thành đảo đào giữa hồ. Bí cảnh dùng lại ba khu mới.
- Nhịp khung hình: máy tính từ 55 trở lên ở 1080p, điện thoại có bản rút gọn.
- Luật giữ nguyên: số hiệu trận cũ không đổi (bản lưu ghi theo số hiệu), trận mới mang số mới; máy chủ đọc bố cục từ `core/sites.ts`.

#### Camera
Đặt cao và xa hơn, thấy cảnh nhiều hơn. Lăn chuột hoặc chụm hai ngón để chỉnh, nhớ cho lần sau.

#### Nhân vật
Mỗi người chọn một nhân vật riêng ở màn tạo nhân vật; người khác nhìn thấy đúng nhân vật đó. Trùm và người giao việc có hình riêng. Mẫu lấy từ mint.gg (CC0), chỉ tải khi người dùng đồng ý.

Đã làm (26/12/2026), chưa tải thêm mẫu nào: mười bốn nhân vật dựng từ sáu mẫu có sẵn, mỗi người có màu áo, màu tóc, vũ khí và món riêng.

| Nam | Nữ |
|---|---|
| Lục Thanh Phong, kiếm khách áo xanh | Tô Nguyệt Hoa, đệ tử Thanh Vân |
| Bạch Dạ Hàn, tóc bạc | Hồ Cửu Nhi, tai và năm đuôi hồ ly |
| Ngao Kình, sừng rồng, đại kiếm | Tuyết Linh Lung, đôi cánh tuyết |
| Xích Luyện, tóc đỏ, chín kiếm sau lưng | Hồng Liên, mão phượng, song nhận |
| Cô Hành, nón tre, đao | Tử Vi, vầng trăng và sao |
| Ảnh Vô Tung, áo đen, song nhận | Vũ Thanh Ca, trường cung |
| Thiết Chiến, giáp và bốn cờ lệnh | |
| Vân Trung Tử, râu trắng dài | |

- Người mới được gợi ý ngẫu nhiên một nhân vật. Vũ khí to nhỏ khác nhau nhưng tầm đánh như nhau, nên chọn ai cũng không lợi hơn.
- Hai người vẫn có thể chọn trùng nhân vật; khi đó phân biệt bằng y phục và pháp y.
- Khi có mẫu mới: gắn xương, thêm một dòng vào `core/heroes.ts` và `HERO_LOOKS`, chụp lại chân dung.

### P9.6 Lối chơi đa dạng (chen thêm ngày 26/12/2026)

**Trạng thái: xong và đã đưa lên trang thật ngày 26/12/2026.** Chưa thử trên điện thoại thật.

| Yêu cầu | Đã làm |
|---|---|
| Thêm 20 mẫu | 16 nhân vật mới (tổng 30), 6 trùm và 2 người giao việc đổi mẫu. Chỉ tải mẫu khi cần |
| Mỗi đường tu chiêu khác nhau | Thêm 12 bí kỹ, mỗi đường 3 chiêu |
| Ngũ hành về một nút | Phím G |
| 1-2-3-4 là chiêu, tự đặt ô | Bốn ô chiêu, đặt ở bảng tu luyện |
| Treo máy | Phím Z: tự đi, đánh, uống thuốc, đánh lại. Chuyển tab vẫn chạy |
| Đánh xa | Cung, trượng, ám khí; mỗi kiểu ít nhất 3 nhân vật |
| Phó bản khó | Thua thì tích khổ luyện tới 10 tầng, qua được thì hết |
| Nét và đẹp hơn | Mặt đất, vải, bóng khe, làm sắc nét, bớt ám màu |
| Bản đồ phím M | Ảnh khu từ trên cao, bấm là tự chạy tới; bức họa 13 màn |

### P10. Yêu thú và trùm riêng

Kho Mint đang dùng có sẵn các mẫu CC0 cùng phong cách, mỗi mẫu khoảng 20.000 tam giác. Đây là ảnh xem trước, chưa tải mẫu nào về:

![Mẫu xem trước từ kho Mint](mau-yeu-thu.jpg)

**Mẫu và việc dùng**

| Nhóm | Mẫu | Dùng cho | Độ khó |
|---|---|---|---|
| Dáng người | `japanese-oni-demon` | Hắc Phong Trại Chủ | Thấp, dùng lại bộ xương đang có |
| | `ghost-woman-in-white-dress` | Câu Hồn Sứ, Vong Xuyên Đò Chủ | Thấp |
| | `armored-skeleton-knight` | Thi Khôi, Cốt Ma Lão Tổ | Thấp |
| | `chinese-woman-in-hanfu` | Sa Hải Yêu Cơ | Thấp |
| | `anime-demon-lord-character` | Thiên Ma Tế Tư, Huyết Hải Yêu Vương | Vừa, tay đang khoanh |
| | `chinese-emperor` | Cửu U Minh Vương, Trụy Tiên Đế Quân | Vừa, tay áo rộng |
| | `stone-golem` | Hỏa Lô Tà Quân (nhuộm lửa), Thôn Thiên Địa Yêu | Vừa, tỉ lệ khác người |
| Bốn chân | `dire-wolf`, `white-tiger` | Quái thường mới: Hắc Lang, Tuyết Hổ | Cao, cần xương và dáng mới |
| | `kitsune-nine-tailed-fox` | Cửu Vĩ Yêu Hậu | Cao, mẫu đang ngồi trên bệ |
| Thân dài | `basilisk-serpent` | Quái thường mới: Bích Xà | Cao, đứng tại chỗ mà đánh |
| | `chinese-dragon` | Giai đoạn hai của Trụy Tiên Đế Quân | Cao, chỉ bay vòng và phun, không cận chiến |

Trùm chưa có mẫu hợp (Tuyết Vực Thương Thần, Tử Điện Lôi Quân, Vô Ảnh Yêu Tôn, Xạ Nhật Yêu Thánh) giữ mẫu người, đổi mũ giáp và vũ khí.

**Cách làm**

1. `build_foes.py` gắn xương cho nhóm dáng người. Viết `build_beasts.py` với hai bộ xương mới: `quad` (16 xương) và `coil` (8 đốt).
2. `clips.ts` thêm dáng cho `quad`: đứng, đi, chạy, vồ, cắn, gầm, trúng đòn, ngã. Cho `coil`: đung đưa, mổ, phun, ngã.
3. `rigStyles.ts` thêm `skeleton: 'man' | 'quad' | 'coil'`. Hitbox của thú lấy từ xương hàm và chân trước thay cho lưỡi kiếm.
4. Mẫu mới chỉ tải khi vào màn cần tới nó. Hiện mọi mẫu nằm trong lượt tải đầu.
5. Loại địch mới thêm vào **cuối** `EnemyKind`.

**Làm thử trước:** gắn xương một con sói, cho chạy và vồ trong Trúc Lâm, gửi bạn xem. Nhìn không ổn thì bỏ nhóm bốn chân, chỉ làm nhóm dáng người.

**Xong khi:** mười trùm hành trình và năm Thiên Yêu nhìn bóng đen cũng phân biệt được; mỗi màn vẫn đạt 55 hình/giây ở 1080p; lượt tải đầu không nặng thêm.

### P11. Cốt truyện

**Mạch truyện (đề xuất):** Huyết Ma Kiếm Tôn chỉ là kẻ giữ cửa. Phía sau hắn, chín thế lực đang gom linh khí để vá lại một mảnh trời vỡ. Kẻ ngồi trên Trụy Tiên Đài không muốn diệt thế, mà muốn về nhà. Mỗi màn lộ ra một mảnh, màn 13 cho người chơi chọn **vá trời** hoặc **để trời khép**.

- **Thoại:** dữ liệu ở `core/story.ts`, mỗi màn ba đoạn: vào màn, gặp trùm, hạ trùm. Mỗi đoạn hai tới bốn câu.
- **Trùm ra mặt:** máy quay lia tới trùm 2,5 giây, hiện tên và danh xưng, trùm nói một câu. Bấm phím bất kỳ để bỏ qua. Lần sau tự bỏ qua.
- **Trong trận:** trùm nói một câu khi nổi cuồng, đã có sẵn trường `rage.cry`.
- **Kết:** hai kết, mỗi kết một danh hiệu và một dòng trên thẻ tu sĩ. Không kết nào mạnh hơn.
- **Truyện ký:** đọc lại các đoạn đã qua trong Thiên Hạ Đồ.
- **NPC:** mười người giao việc có câu nói đổi theo màn đã qua.

Không làm lồng tiếng. Không hiện thoại khi đi bí cảnh nhiều người.

**Xong khi:** chơi 13 màn hiểu được câu chuyện mà không cần đọc gì ngoài game; bỏ qua được mọi đoạn; bản lưu ghi đúng đoạn đã xem và kết đã chọn.

### P12. Đạo, pháp bảo, linh thú

**Thanh đạo.** Mỗi đạo một thanh, đầy thì có trạng thái riêng.

| | Tiên đạo | Ma đạo | Yêu đạo (mới) |
|---|---|---|---|
| Thanh | Đạo Tâm | Ma Khí | Yêu Huyết |
| Đầy khi | Gạt, né chuẩn | Chém trúng, hạ địch | Mình và linh thú cùng đánh một địch |
| Lúc đầy | Thần thông kế tiếp miễn nội lực, mạnh thêm 40% | Nhập Ma 10 giây: công +30%, hút 4% máu | Hóa Yêu 10 giây: tốc độ +20%, đòn thường thành vuốt |
| Cái giá | Trúng đòn mất một phần thanh | Nhập Ma nhận thêm 15% sát thương, không thiền được | Hết Hóa Yêu hồi nội lực chậm 8 giây |

Yêu đạo cần thêm bốn bí kỹ phím 9, mỗi đường tu một chiêu.

**Pháp bảo:** thêm Tử Kim Hồ Lô (hút ám khí rồi trả lại), Phong Hỏa Phiến (quạt lửa), Nhiếp Hồn Linh (làm khựng quanh thân), Huyền Thiên Đỉnh (vòng hồi máu), Lưu Quang Kính (quay về 3 giây trước). Chọn một món làm **bản mệnh**: bay quanh người và mạnh theo cảnh giới.

**Linh thú:** thêm Huyền Quy, Lôi Báo, Thạch Kỳ Lân, Ấu Long. Dùng lại bộ xương `quad` của P10. Cấp 5 đổi hình.

**Giới hạn:** ở cùng cảnh giới, đạo, pháp bảo, linh thú cộng lại không vượt 35% sức mạnh. Vẫn tắt pháp bảo và linh thú khi tỷ thí và ở đấu trường.

**Xong khi:** ba đạo cho ba cách đánh khác nhau, không đạo nào nhanh hơn đạo khác quá 15% khi bot đánh cùng một trùm; bản lưu cũ mở được.

### P13. Quay lại mỗi ngày

- **Hộp thư:** quà hiện tự vào túi, chỉ báo một dòng rồi mất. Đưa vào hộp thư có người gửi, lý do, nút nhận. Giữ 30 ngày, hết hạn tự nhận chứ không mất.
- **Điểm danh:** bảy ô xoay vòng. Bỏ một ngày thì tiếp tục từ ô đang dở, **không bắt đầu lại từ đầu**.
- **Thành tựu:** khoảng 40 cái, chia năm nhóm: chiến đấu, bí cảnh, chế tạo, xã hội, khám phá. Thưởng danh hiệu và Linh Ngọc, không thưởng chỉ số.
- **Sự kiện tuần:** bốn sự kiện xoay vòng theo số tuần, máy chủ tự tính, không cần ai bật: rơi nguyên liệu gấp đôi, tháp có luật lạ, Thiên Yêu xuất hiện dày hơn, thi thu hoạch của tông môn.
- **Sau Chân Tiên, Ý Cảnh:** tu vi dư đổi thành điểm. Chọn một trong ba nhánh: **Khô Vinh** (máu càng thấp càng mạnh), **Báo Ứng** (trả lại một phần sát thương vừa nhận), **Huyễn Ảnh** (né để lại phân thân đánh lừa địch). Mỗi nhánh mười bậc, càng lên càng tốn. Đổi nhánh được.
- **Nhiệm vụ:** thêm 15 bước sau bước 40, gắn với mười màn mới và Ý Cảnh.

**Xong khi:** `tests/pace.test.ts` vẫn trong 2 tới 10 giờ để đến Chân Tiên; sau đó mô phỏng còn việc cho ít nhất 20 giờ nữa; không lĩnh được quà nào hai lần kể cả khi mất mạng giữa chừng.

### P14. Chơi cùng nhau

- **Bằng hữu:** danh sách ở máy chủ, tối đa 50 người, có lời mời, đang ở đâu, lần cuối lên mạng. Chuyển sổ cũ trên máy lên một lần.
- **Tìm đội:** nút "Tìm đội" trong Bí Cảnh, ghép người cùng nơi, cùng bậc. Chờ 30 giây không đủ thì đi với người đang có hoặc đi một mình.
- **Lời nhắn:** gửi cho bằng hữu đang vắng, tối đa 80 chữ, mỗi người một ngày năm lời. Chặn người nào thì không nhận của người đó.
- **Trang quản trị:** chỉ tài khoản Google của bạn mở được, máy chủ kiểm tra quyền. Xem đơn báo xấu, cấm chat theo thời hạn, xem sổ một người. Không sửa được tài sản của ai.
- **Xóa sổ:** người chơi tự xóa nhân vật, chờ bảy ngày mới xóa thật, trong lúc đó hủy được.
- **Sao lưu:** mỗi ngày một bản sổ, giữ bảy bản.

**Cần bạn:** danh sách từ cấm nếu muốn siết chat hơn bộ lọc hiện tại.

**Xong khi:** hai tài khoản kết bạn, thấy nhau và vào chung bí cảnh mà không phải đưa mã; tài khoản khác gọi thẳng vào đường quản trị thì bị từ chối.

### P15. Người mới, âm thanh, vận hành

- **Màn tập:** ba phút trước Trúc Lâm, dạy từng việc một: chém, né, gạt, tuyệt kỹ. Bỏ qua được.
- **Độ khó:** Nhàn, Thường, Hiểm. Nhàn: địch đánh yếu hơn 35%, khung gạt rộng hơn. Hiểm: địch mạnh hơn 25%, rơi nhiều hơn 15%. Chỉ áp dụng khi chơi một mình. Tháp, đấu trường, Thiên Yêu, linh địa dùng một mức chung để công bằng.
- **Nhạc:** thay nhạc sinh bằng mã ở màn hình chính, khám phá, trận thường và trận trùm. Có sẵn một gói CC0 gồm đàn tranh, sáo, trống với một bài êm và một bài giao chiến; cần tìm thêm hai tới bốn bài. Nhạc cũ giữ làm dự phòng. Tải sau khi vào game.
- **Tự báo lỗi:** lỗi trong trình duyệt gửi về Worker, gom theo loại, chỉ gửi phiên bản, loại máy và dòng lỗi. Không gửi tên, không gửi chat. Mỗi máy tối đa năm lỗi mỗi ngày.
- **Số liệu độ khó:** đếm số lần thua và qua ở từng màn, không gắn với người nào. Dùng để chỉnh thay cho đoán.
- **Tải nhẹ hơn:** chỉ tải mẫu cần cho màn đầu, phần còn lại tải dần.

**Xong khi:** một người chưa chơi bao giờ tự qua được Trúc Lâm; lượt tải đầu nhẹ hơn hiện nay ít nhất 30%; tạo một lỗi giả trên trang thật thì thấy trong trang quản trị.

## 4. Ràng buộc chung

- **Hạn mức máy chủ:** 100.000 lượt gọi mỗi ngày, chung với ReadBook. Một người đang chơi tốn khoảng 60 tới 180 lượt mỗi giờ, tức là đủ khoảng 550 tới 1.600 giờ chơi mỗi ngày nếu ReadBook không dùng. Tính năng mới phải đi nhờ lượt đồng bộ sẵn có, không tự hỏi máy chủ theo nhịp riêng.
- **Mỗi khung tối đa 5 người**, như bạn đã chốt.
- **Tài sản chỉ đổi qua `act()`** và máy chủ chạy lại. Trường mới trong sổ phải có giá trị mặc định cho sổ cũ.
- **Không nạp tiền, không quay thưởng.** Mẫu và nhạc chỉ lấy loại CC0, ghi nguồn từng tệp.
- **Mỗi phase:** kiểm thử, chạy lại toàn bộ bài kiểm tra cũ, đưa lên mạng, thử trên trang thật, rồi báo cáo.

## 5. Khối lượng

Phase 9 mất khoảng 20 phút từ lúc bắt đầu viết tới lúc lên mạng. Dựa vào đó, mỗi phase P11 tới P15 ước chừng 30 tới 60 phút mình làm liền. P10 ước 1 tới 2 giờ và khó đoán nhất, vì phải thử nhiều lần để thú cử động cho tự nhiên. Chưa tính thời gian bạn chơi thử giữa các phase.

## 6. Không làm trong bản 1.1

Khung hơn 5 người, lồng tiếng, Quỷ đạo, Phật đạo, Cổ đạo, vẽ phù, bày trận, ứng dụng trên kho điện thoại, chơi trên nhiều máy chủ.

## 7. Cần bạn chốt

1. **Thứ tự:** đề xuất P10 trước. Sắp mời người lạ thì làm P14, P15 trước.
2. **Tải mẫu:** 12 mẫu trong bảng P10, mỗi mẫu 1,5 tới 2,5 MB từ kho Mint, miễn phí. Cho phép tải là bắt đầu được.
3. **Cốt truyện:** giữ mạch truyện "vá trời" ở P11 hay bạn có ý khác?

## 8. Nguồn

- Mẫu 3D, CC0: [cáo chín đuôi](https://mint.gg/free-3d-models/kitsune-nine-tailed-fox), [rồng](https://mint.gg/free-3d-models/chinese-dragon), [sói](https://mint.gg/free-3d-models/dire-wolf), [thạch nhân](https://mint.gg/free-3d-models/stone-golem). Trang của từng mẫu trong bảng P10 đều ghi CC0 (xem ngày 26/12/2026).
- Nhạc CC0: [Chinese Game Music của BiteMe Games](https://bitemegames.itch.io/chinese-game-music), giấy phép đọc qua kết quả tìm kiếm, cần xem lại trên trang trước khi tải.
