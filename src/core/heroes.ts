import type { ArmsId } from './arms';
/** Các nhân vật để chọn: thuần dữ liệu, ngoại hình ở HERO_LOOKS (entities/rigStyles.ts). Bản lưu ghi số thứ tự nên chỉ thêm vào CUỐI danh sách. */
export interface HeroDef { id: string; name: string; title: string; sex: 'm' | 'f'; line: string; /** Mẫu có vải nhuộm được, nên đổi được y phục. */ dyes: boolean; /** Binh khí, quyết định cách đánh thường. */ arms: ArmsId }
export const HEROES: readonly HeroDef[] = [
  { id: 'phong', name: 'Lục Thanh Phong', title: 'Kiếm khách áo xanh', sex: 'm', dyes: true, arms: 'kiem', line: 'Một người một kiếm, xuống núi năm mười bảy tuổi.' },
  { id: 'nguyet', name: 'Tô Nguyệt Hoa', title: 'Đệ tử Thanh Vân', sex: 'f', dyes: true, arms: 'kiem', line: 'Lớn lên trong mây, chưa từng thấy phố chợ.' },
  { id: 'han', name: 'Bạch Dạ Hàn', title: 'Hàn băng công tử', sex: 'm', dyes: true, arms: 'kiem', line: 'Tóc bạc sau một đêm giữ cửa băng ngục.' },
  { id: 'long', name: 'Ngao Kình', title: 'Thiếu chủ Long tộc', sex: 'm', dyes: true, arms: 'thuong', line: 'Bỏ long cung lên bờ, tìm người đánh thắng mình.' },
  { id: 'xich', name: 'Xích Luyện', title: 'Ma đạo tán nhân', sex: 'm', dyes: true, arms: 'trong', line: 'Chính phái gọi là ma, dân làng gọi là ân nhân.' },
  { id: 'ho', name: 'Hồ Cửu Nhi', title: 'Hồ ly Thanh Khâu', sex: 'f', dyes: true, arms: 'truong', line: 'Mới mọc năm đuôi, còn thiếu bốn đuôi nữa.' },
  { id: 'tuyet', name: 'Tuyết Linh Lung', title: 'Cung chủ Tuyết Vực', sex: 'f', dyes: true, arms: 'truong', line: 'Nơi nàng đi qua, sương đọng thành hoa.' },
  { id: 'lien', name: 'Hồng Liên', title: 'Vũ cơ song nhận', sex: 'f', dyes: true, arms: 'song', line: 'Điệu múa cuối cùng luôn có máu.' },
  { id: 'vi', name: 'Tử Vi', title: 'Người giữ sao trời', sex: 'f', dyes: true, arms: 'truong', line: 'Đọc sao cho thiên hạ, trừ ngôi sao của mình.' },
  { id: 'hanh', name: 'Cô Hành', title: 'Lãng khách nón tre', sex: 'm', dyes: false, arms: 'kiem', line: 'Không nhà, không tên thật, chỉ có thanh đao.' },
  { id: 'tung', name: 'Ảnh Vô Tung', title: 'Sát thủ hoàn lương', sex: 'm', dyes: false, arms: 'song', line: 'Nợ chín mươi chín mạng, định trả bằng một đời.' },
  { id: 'chien', name: 'Thiết Chiến', title: 'Tướng quân giải giáp', sex: 'm', dyes: false, arms: 'thuong', line: 'Nước mất rồi, giờ giữ lấy người.' },
  { id: 'ca', name: 'Vũ Thanh Ca', title: 'Nữ hiệp trường cung', sex: 'f', dyes: false, arms: 'cung', line: 'Cung để săn thú, kiếm để nói chuyện với người.' },
  { id: 'van', name: 'Vân Trung Tử', title: 'Lão đạo hồ lô', sex: 'm', dyes: true, arms: 'kiem', line: 'Bảy trăm tuổi mới chịu bắt đầu tu.' },
  // Thêm ngày 26/12/2026
  { id: 'dong', name: 'Yến Bắc Thần', title: 'Lãng tử áo choàng trắng', sex: 'm', dyes: false, arms: 'thuong', line: 'Áo chưa từng dính bụi, vì chưa ai chạm được tới.' },
  { id: 'thiet', name: 'Thiết Sơn Hà', title: 'Đô úy trấn biên', sex: 'm', dyes: false, arms: 'trong', line: 'Giữ ải mười hai năm, giặc nghe tên là vòng đường khác.' },
  { id: 'quyen', name: 'Đỗ Tiểu Hổ', title: 'Võ sinh quyền quán', sex: 'm', dyes: false, arms: 'song', line: 'Sư phụ bảo chưa đủ giỏi để xuống núi, nên trốn đi ban đêm.' },
  { id: 'thu', name: 'Giản Thanh Thư', title: 'Thư sinh Tàng Kinh Các', sex: 'm', dyes: false, arms: 'truong', line: 'Đọc hết sách trong các rồi mới nhớ ra mình biết bay.' },
  { id: 'mu', name: 'Cố Vô Minh', title: 'Kiếm khách bịt mắt', sex: 'm', dyes: false, arms: 'kiem', line: 'Nghe tiếng lá rơi là biết kiếm đang ở đâu.' },
  { id: 'vuky', name: 'Liễu Tố Vân', title: 'Kiếm vũ Giang Nam', sex: 'f', dyes: false, arms: 'kiem', line: 'Người xem nhớ điệu múa, người chết nhớ đường kiếm.' },
  { id: 'xa', name: 'Triệu Hồng Tụ', title: 'Nữ tướng Thần Cung doanh', sex: 'f', dyes: false, arms: 'cung', line: 'Ba mũi tên một trận, chưa bao giờ phải rút mũi thứ tư.' },
  { id: 'ly', name: 'Ly Tiểu Quất', title: 'Linh hồ giữ miếu', sex: 'f', dyes: false, arms: 'phi', line: 'Ăn vụng đồ cúng trăm năm, giờ đi trả nợ.' },
  { id: 'giao', name: 'Giao Tiểu Thanh', title: 'Giao long tập làm người', sex: 'f', dyes: false, arms: 'song', line: 'Đã quen đi bằng hai chân, chỉ chưa quen giấu đuôi.' },
  { id: 'duoc', name: 'Ninh An Nhiên', title: 'Y tiên áo trắng', sex: 'f', dyes: false, arms: 'truong', line: 'Cứu người trước, hỏi tội sau.' },
  { id: 'quat', name: 'Đào Yên Chi', title: 'Vũ cơ quạt sắt', sex: 'f', dyes: false, arms: 'phi', line: 'Quạt mở ra là đẹp, khép lại là có người ngã.' },
  { id: 'moc', name: 'Diệp Thanh Lâm', title: 'Linh tộc rừng sâu', sex: 'f', dyes: false, arms: 'truong', line: 'Cây trong rừng kể cho nàng nghe chuyện nghìn năm trước.' },
  { id: 'hon', name: 'U Dạ', title: 'Người gác Vong Xuyên', sex: 'f', dyes: false, arms: 'trong', line: 'Lưỡi hái chỉ gặt người tới số, và người thích gây chuyện.' },
  { id: 'thao', name: 'A Cổ Liệt', title: 'Thợ săn thảo nguyên', sex: 'm', dyes: false, arms: 'cung', line: 'Gió đổi chiều lúc nào, tên của hắn biết trước.' },
  { id: 'yen', name: 'Xích Yên Nhi', title: 'Tiểu ma nữ', sex: 'f', dyes: false, arms: 'phi', line: 'Chỉ trêu người thôi, ai ngờ họ rút kiếm thật.' },
  { id: 'lang', name: 'Tiêu Độc Hành', title: 'Lãng khách đội nón', sex: 'm', dyes: false, arms: 'kiem', line: 'Không hỏi đường, chỉ hỏi quán rượu gần nhất.' },
];
/** Nhân vật cho bản lưu cũ chưa có mục này. */
export const heroOf = (sex: 'm' | 'f'): number => (sex === 'f' ? 1 : 0);
