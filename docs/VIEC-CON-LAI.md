# Việc còn lại

## Tỷ thí: bài thử cầm thương lúc đạt lúc hỏng

- **Dấu hiệu:** `node tools/harness/pkarms.mjs thuong` thỉnh thoảng dừng ở `waitForFunction: Timeout 20000ms`, tức là máy A chờ mãi không thấy đối thủ đứng đúng chỗ với hơn 95% máu.
- **Khi nào:** gặp vài lần khi chạy cùng các bài khác (29/12/2026). Chạy riêng thì đạt. Các lượt chạy song song mà mỗi lượt một phòng riêng: hỏng 1 trong 3 ở lượt đầu, sau đó 7 lượt liền đạt.
- **Đã loại trừ:** trùng mã phòng giữa các lượt chạy gần nhau (đã sửa cách đặt tên phòng).
- **Chưa biết:** lỗi của bài thử hay của game. Nghi một đòn tới trễ trúng đối thủ ngay sau khi bài thử hồi máu, nên máu không bao giờ lên lại trên 95%. Chưa kiểm chứng.
- **Bước tiếp:** khi bài hỏng, in vị trí, máu, giai đoạn trận của cả hai máy và các đòn vừa nhận (`Duel.strike`) để xem kẹt ở điều kiện nào.
