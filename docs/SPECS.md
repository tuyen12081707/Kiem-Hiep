# Thần Kiếm Lục: hướng làm tiếp

> Bản cũ, các giai đoạn dưới đây đã làm xong. Kế hoạch đang dùng: [SPECS-1.1.md](SPECS-1.1.md).

Trạng thái: **đã gộp vào [ROADMAP.md](ROADMAP.md)**, đang chờ duyệt (25/12/2026). Hướng ưu tiên mới là nhân vật và tu luyện, xem [PLAN-NHAN-VAT.md](PLAN-NHAN-VAT.md). Vạn Ma Tháp chuyển thành một phần của đợt 4 trong plan đó.

## 1. Hiện trạng

- Bản trên GitHub chạy tốt: 70/70 test qua, build được.
- Cốt truyện có 3 khu vực. Đường chính cho khoảng 720 Linh Thạch trước Boss cuối, trong khi riêng tiền đột phá đủ mười cảnh giới là 3720. Sau Boss cuối chỉ còn cách đánh lại từ đầu hoặc đả tọa cho quái hiện lại.
- `guizang-game-skill` đã nằm ở `.claude/skills/`. Skill viết cho game góc nhìn từ trên xuống và làm từ số không, nên ở đây chỉ dùng phần chiến đấu, hiệu ứng, âm thanh và cách kiểm tra.

Đối chiếu code với checklist của skill:

| Mục | Game hiện nay | Kết luận |
|---|---|---|
| Khựng khi trúng đòn | Dừng cả trận (`engine.hitStop`) | Nên sửa: chỉ người đánh và người bị đánh khựng |
| Phản kích sau khi đỡ | Chưa có. Gạt chỉ làm địch mất thế | Nên thêm |
| Chém rơi ám khí | Chưa. Chỉ gạt để dội lại, hoặc dùng Kiếm Liên Hộ Thân | Nên thêm |
| Phím bị kẹt | Đã xóa phím khi mất cửa sổ, chưa xử lý hai hướng ngược nhau | Sửa nhỏ |
| Số địch ra đòn cùng lúc | Tối đa 2 | Giữ nguyên |
| Né cắt được mọi động tác | Đã có, cắt cả lúc khựng | Giữ nguyên |
| Âm thanh | Toàn bộ sinh bằng code | Nên thay dần bằng tiếng thu thật |

## 2. Các giai đoạn

Làm xong giai đoạn nào thì dừng cho bạn chơi thử giai đoạn đó.

### Giai đoạn 1: Vạn Ma Tháp

Chế độ vượt tầng một người chơi, không có tầng cuối, dùng lại võ đài Hoa Sơn và các loại địch đang có. Không cần dựng thêm mô hình.

**Luật chơi**

- Mở ở màn hình chính sau khi hạ Thiết Chưởng Hộ Pháp, hoặc khi đã hành tẩu lại. Màn chiến thắng cũng có nút vào.
- Dọn sạch tầng thì nghỉ 7 giây, hồi 25% máu và nội lực. Có thể lên tầng ngay, hoặc mở bảng tu luyện (giờ nghỉ dừng lại).
- Cứ 5 tầng gặp một Boss, Thiết Chưởng và Huyết Ma thay phiên. Từ tầng 15 Boss có thuộc hạ. Hạ Boss thì hồi đầy và nạp lại linh tửu.
- Lần sau vào thẳng tầng ngay sau Boss gần nhất đã hạ.
- Tử trận thì hết lượt, vẫn giữ Linh Thạch và kỷ lục tầng.
- Tháp không đổi khu vực hay các trận đã dọn của cốt truyện. Hạ Huyết Ma trong tháp không chạy cảnh kết.

**Số liệu đề xuất** (Linh Thạch mỗi địch bằng một nửa ngoài cốt truyện)

| Tầng | Đội hình | Máu | Công | Linh Thạch | Cộng dồn |
|---|---|---|---|---|---|
| 1 | 3 Sơn Tặc | x1.00 | x1.00 | 33 | 33 |
| 5 | Thiết Chưởng | x1.25 | x1.12 | 140 | 322 |
| 10 | Huyết Ma | x1.62 | x1.31 | 383 | 1009 |
| 15 | Thiết Chưởng, Cung Thủ | x2.06 | x1.53 | 244 | 1719 |
| 20 | Huyết Ma, Cung Thủ, Sát Thủ | x2.57 | x1.78 | 658 | 3075 |
| 30 | Huyết Ma, Cung Thủ, Sát Thủ, Sơn Tặc | x3.80 | x2.40 | 990 | 6612 |

**Xong khi**

- Bản lưu cũ vẫn đọc được, và sau khi rời tháp nút Tiếp Tục vào đúng chỗ cũ của cốt truyện.
- Có unit test cho luật tầng và một bài chạy trên trình duyệt: qua tầng, tầng Boss, tử trận, rời tháp.
- Menu và HUD không tràn màn hình điện thoại nằm ngang.
- Toàn bộ harness vẫn đạt.

**Tình trạng:** bản nháp đã viết xong phần luật, luồng game và giao diện, mới qua kiểm tra kiểu dữ liệu. Chưa chạy thử, chưa có test, chưa chỉnh cho điện thoại, chưa cập nhật `CLAUDE.md`.

### Giai đoạn 2: Cảm giác chiến đấu

1. **Khựng riêng từng người**: người đánh và người bị đánh khựng, địch khác vẫn di chuyển. Phá Thế giữ kiểu dừng cả trận.
2. **Phản kích**: đỡ thành công mở cửa sổ 0.6 giây, gạt mở 0.9 giây. Chém trong lúc đó ra một nhát mạnh, có dấu hiệu sáng dưới chân.
3. **Chém rơi ám khí**: nhát kiếm chạm mũi tên thì mũi tên vỡ. Gạt vẫn lợi hơn vì dội lại được.
4. **Phím hướng ngược nhau**: nhấn hướng mới thì bỏ hướng đối diện đang kẹt.

Rủi ro: tỷ thí qua mạng dùng chung hệ chiến đấu. Phản kích và chém ám khí tắt trong võ đài ở lần làm đầu, và phải chạy lại bài hai người đấu nhau.

**Xong khi** có bài kiểm tra cho từng mục, bot vẫn chơi được tới cuối game, và bạn chơi thử thấy ổn.

### Giai đoạn 3: Âm thanh

- Thay tiếng kiếm, đỡ, gạt, trúng đòn bằng tiếng thu thật có giấy phép CC0, mỗi loại ít nhất 3 biến thể. Ghi nguồn từng tệp. Không tốn tiền.
- Nhạc nền giữ bản sinh bằng code. Nếu bạn có nhạc (ví dụ làm bằng Suno) thì tôi chừa sẵn chỗ cho ba bài: khám phá, giao chiến, Boss.
- Tệp âm thanh tải sau màn hình chính, tổng dưới 2 MB.

### Không làm trong đợt này

Đổi sang góc nhìn từ trên xuống, làm lại nhân vật bằng công cụ trả phí, đóng gói thành một tệp HTML, khu vực cốt truyện thứ tư, bảng xếp hạng tháp qua mạng.

## 3. Nguyên tắc

- Không commit, push hay deploy khi bạn chưa yêu cầu.
- Mỗi giai đoạn báo rõ phần đã kiểm tra và phần cần bạn chơi thử.
- Skill dùng giấy phép AGPL-3.0. Chỉ tham khảo cách làm, không chép script của skill vào mã game. Repo đang công khai nên giữ nguyên tệp `LICENSE` đi kèm.

## 4. Cần bạn chốt

1. **Thứ tự:** đề xuất 1, 2, 3. Nếu bạn thấy đánh chưa đã tay thì đưa giai đoạn 2 lên trước.
2. **Linh Thạch trong tháp:** đề xuất một nửa. Vượt tầng 1 đến 10 được 1009, tầng 1 đến 20 được 3075.
3. **Âm thanh:** đề xuất dùng tiếng CC0. Cách khác là giữ nguyên tiếng sinh bằng code.
