import type { CaveId } from './cave';
import type { MatId } from './items';
import type { Goal, Prize } from './quests';
import type { AreaId, EnemyKind } from './types';

/** Người trong giang hồ nhờ việc. Mỗi người một chuỗi việc, gặp một lần là nhận được cả chuỗi, làm xong báo tin ở đâu cũng được. */
export type NpcId = 'tieu' | 'tang' | 'khach' | 'tung' | 'lam' | 'manh' | 'han' | 'cat' | 'nguyet' | 'tan';
export interface Errand { name: string; /** Lời nhờ. */ ask: string; /** Mục tiêu viết gọn. */ text: string; /** Lời cảm ơn khi xong. */ thanks: string; goal: Goal; prize: Prize }
export interface Npc {
  id: NpcId; name: string; title: string; sex: 'm' | 'f'; outfit: number; attire: number;
  /** Khu vực chính, màn hành trình, hoặc Tiên Thành. */ place: Exclude<AreaId, 'wild'> | CaveId | 'town'; where: string;
  /** Chỗ đứng, chỉ ở khu vực chính. Ở màn hành trình thì tự đứng cạnh lối vào. */ at?: [number, number];
  /** Cảnh giới dùng để tính tu vi thưởng. */ realm: number; hello: string; bye: string; errands: Errand[];
}
const M = (o: Partial<Record<MatId, number>>): Partial<Record<MatId, number>> => o;
const e = (name: string, ask: string, text: string, thanks: string, goal: Goal, tu: number, stones: number, mats: Partial<Record<MatId, number>> = {}): Errand => ({ name, ask, text, thanks, goal, prize: { tu, stones, mats } });
const kill = (foe: EnemyKind, n: number): Goal => ({ is: 'count', what: 'kill', foe, n });

export const NPCS: Record<NpcId, Npc> = {
  tieu: { id: 'tieu', name: 'Trần Lão Tiều', title: 'Tiều phu Trúc Lâm', sex: 'm', outfit: 7, attire: 3, place: 'bamboo', where: 'Trúc Lâm', at: [3.2, -108.6], realm: 0, hello: 'Rừng này ta đốn củi bốn mươi năm, chưa bao giờ nghe tiếng kiếm nhiều như mấy hôm nay.', bye: 'Củi nhà ta lại chất đầy hiên rồi. Có dịp ghé uống chén trà.', errands: [
    e('Củi ướt máu', 'Bọn sơn tặc chiếm lối lên núi, ta mất ba gánh củi với một cái chân đau. Cậu trừ bớt giúp ta.', 'Hạ 5 Sơn Tặc.', 'Tốt quá! Đá này ta nhặt được dưới gốc trúc, cậu cầm lấy.', kill('bandit', 5), 0.06, 12, M({ thao: 2 })),
    e('Mũi tên lạc', 'Đêm qua có mũi tên ghim vào cửa nhà ta. Kẻ bắn tên còn quanh đây, cậu tìm chúng giúp.', 'Hạ 3 Cung Thủ Ám Khí.', 'Từ nay ta ngủ khỏi phải chèn cửa.', kill('archer', 3), 0.06, 15, M({ thiet: 3 })),
    e('Tiếng chuông chùa cổ', 'Chùa trên kia bỏ hoang mà đêm nào chuông cũng kêu. Ai canh cửa ở đó, chắc không phải sư.', 'Hạ một Boss.', 'Ra là hắn đánh chuông. Đa tạ, đa tạ.', { is: 'count', what: 'boss', n: 1 }, 0.06, 20, M({ yeu: 2 })),
  ] },
  tang: { id: 'tang', name: 'Tịnh Không', title: 'Khổ hạnh tăng', sex: 'm', outfit: 9, attire: 2, place: 'temple', where: 'Cổ Tự Hoang Phế', at: [3.4, -113], realm: 0, hello: 'Chùa đổ rồi thì ngồi dưới trời mà tụng. Thí chủ đi ngang, có thể giúp bần tăng đôi việc chăng?', bye: 'Tâm thí chủ đã tĩnh hơn hôm mới tới.', errands: [
    e('Một nén hương', 'Kiếm nhanh mà lòng loạn thì cũng như không. Thí chủ thử ngồi yên hết một nén hương.', 'Ngồi thiền 40 giây.', 'Thấy chưa, gió vẫn thổi mà lá không động.', { is: 'count', what: 'sit', n: 40 }, 0.06, 15, M({ thao: 3 })),
    e('Bóng trên mái chùa', 'Có kẻ đi lại trên mái mỗi khi bần tăng tụng kinh. Chúng không tới để nghe kinh.', 'Hạ 4 Sát Thủ Ảnh Vệ.', 'Mái chùa yên rồi. Mong họ cũng được yên.', kill('assassin', 4), 0.06, 18, M({ yeu: 2 })),
    e('Tháp ma', 'Dưới chùa trấn một tòa tháp. Mỗi tầng có người lên thì ma khí vơi một phần.', 'Vượt tầng 3 Vạn Ma Tháp.', 'Tiếng khóc dưới đất đã nhỏ đi. Thiện tai.', { is: 'tower', n: 3 }, 0.06, 25, M({ ngoc: 1 })),
  ] },
  khach: { id: 'khach', name: 'Vân Du Tử', title: 'Kiếm khách vô danh', sex: 'm', outfit: 4, attire: 1, place: 'huashan', where: 'Hoa Sơn', at: [-9.4, -113], realm: 1, hello: 'Ta đi khắp thiên hạ tìm một người dùng kiếm đáng để nhớ tên. Ngươi muốn thử chăng?', bye: 'Ta nhớ tên ngươi rồi. Đi đi, phía trước còn rộng lắm.', errands: [
    e('Kiếm phải có vỏ', 'Người giỏi mà áo giáp rách nát thì chỉ sống được một trận. Mặc cho tử tế rồi nói tiếp.', 'Mặc 2 món trang bị.', 'Ra dáng rồi đấy.', { is: 'worn', n: 2 }, 0.05, 20, M({ thiet: 6 })),
    e('Lửa trong thép', 'Kiếm tốt là kiếm đã qua lửa. Đem đồ của ngươi vào lò hai lần cho ta xem.', 'Cường hóa trang bị 2 lần.', 'Nghe tiếng thép là biết, không cần nhìn.', { is: 'count', what: 'temper', n: 2 }, 0.05, 20, M({ thiet: 6 })),
    e('Con đường phía sau', 'Kiếm Tôn chỉ là kẻ giữ cửa. Sau Hoa Sơn còn mười vùng đất, vùng đầu là trại cướp Hắc Phong.', 'Qua màn Hắc Phong Trại.', 'Vậy là ngươi đã bước qua cửa. Chỗ này của ta, tặng ngươi.', { is: 'cave', id: 'mtrai', n: 1 }, 0.08, 40, M({ ngoc: 2 })),
  ] },
  tung: { id: 'tung', name: 'Huyền Tùng', title: 'Thủ thành trưởng lão', sex: 'm', outfit: 2, attire: 2, place: 'town', where: 'Tiên Thành', realm: 1, hello: 'Thành này yên được là nhờ người như ngươi ra ngoài đánh. Lão phu có mấy việc cần tay kiếm.', bye: 'Thành này có phần của ngươi.', errands: [
    e('Tuần thành', 'Bí cảnh quanh thành rò yêu khí. Đi dẹp vài nơi rồi về báo.', 'Hoàn thành 3 bí cảnh.', 'Đêm nay lính gác được ngủ một giấc.', { is: 'count', what: 'clear', n: 3 }, 0.06, 30, M({ ngoc: 1 })),
    e('Luyện cho thuần', 'Mười chiêu biết sơ không bằng một chiêu đã thuần. Dồn điểm ngộ tính cho chắc.', 'Luyện chiêu thêm tổng cộng 5 trọng.', 'Căn cơ vững rồi, đi xa được.', { is: 'ranks', n: 5 }, 0.06, 30),
    e('Đại họa', 'Trinh sát báo về năm con trùm đang tụ lại. Đừng để chúng gặp nhau.', 'Hạ 5 Boss.', 'Lão phu sống tới giờ mới thấy người trẻ như vậy.', { is: 'count', what: 'boss', n: 5 }, 0.08, 50, M({ ngoc: 2 })),
  ] },
  lam: { id: 'lam', name: 'Bạch Lam', title: 'Dược các chưởng sự', sex: 'f', outfit: 1, attire: 1, place: 'town', where: 'Tiên Thành', realm: 1, hello: 'Dược các đang thiếu người có kiên nhẫn. Đánh nhau thì ai cũng giỏi, chờ cây lớn mới khó.', bye: 'Vườn của đạo hữu chắc xanh lắm. Hôm nào cho ta ghé xem.', errands: [
    e('Chờ sương tan', 'Gieo một luống ở động phủ, chờ chín rồi thu. Đừng nóng ruột nhổ lên xem rễ.', 'Thu hoạch linh điền 1 lần.', 'Lá còn đọng sương, đúng lúc lắm.', { is: 'count', what: 'reap', n: 1 }, 0.06, 20, M({ sam: 2 })),
    e('Lửa vừa tay', 'Thuốc tốt hỏng vì lửa quá tay. Khai hai lò xem tay nghề của đạo hữu.', 'Luyện đan 2 lò.', 'Khói xanh thế này là được lò.', { is: 'count', what: 'brew', n: 2 }, 0.06, 25, M({ thao: 5, sam: 1 })),
    e('Bạn nhỏ', 'Linh thú biết tìm thuốc giỏi hơn người. Nuôi lấy một con đi.', 'Thu phục 1 linh thú.', 'Nó nhìn ta kìa. Cho nó ăn sâm nhé.', { is: 'pets', n: 1 }, 0.06, 30, M({ yeu: 3 })),
  ] },
  manh: { id: 'manh', name: 'Mạnh Thất Nương', title: 'Người bán nước bên đò', sex: 'f', outfit: 5, attire: 2, place: 'msong', where: 'Vong Xuyên Độ', realm: 1, hello: 'Uống bát nước đi khách quan. Yên tâm, bát này chưa làm ai quên gì cả.', bye: 'Lần sau tới, ta mời bát nước thật ngon. Nhớ nhé, đừng quên.', errands: [
    e('Những bóng không về', 'Câu Hồn Sứ bắt cả người chưa tới số. Khách quan đuổi bớt đi cho bến đò sạch sẽ.', 'Hạ 4 Câu Hồn Sứ.', 'Đêm nay có mấy người tìm được đường về nhà.', kill('wraith', 4), 0.06, 30, M({ yeu: 3 })),
    e('Thư gửi người trong tuyết', 'Có người lính gửi thư về cho mẹ, mà thành của anh ta đã đóng băng. Khách quan lên đó xem giúp.', 'Qua màn Tuyết Vực Cô Thành.', 'Ta sẽ đọc thư cho bà ấy nghe. Cảm ơn khách quan.', { is: 'cave', id: 'mtuyet', n: 1 }, 0.07, 45, M({ ngoc: 1 })),
    e('Đi cho biết', 'Người bán nước chỉ nghe chuyện. Khách quan đi thêm vài nơi rồi về kể cho ta.', 'Dẹp yên 6 bí cảnh khác nhau.', 'Kể chậm thôi, ta còn cả đêm.', { is: 'caves', n: 6 }, 0.07, 45, M({ ngoc: 1, lien: 1 })),
  ] },
  han: { id: 'han', name: 'Hàn Thủ', title: 'Lính gác cuối cùng', sex: 'm', outfit: 6, attire: 2, place: 'mtuyet', where: 'Tuyết Vực Cô Thành', realm: 1, hello: 'Đứng lại! À, người sống. Lâu lắm rồi ta mới thấy hơi thở bốc khói.', bye: 'Ca gác của ta hết rồi. Cảm ơn ngươi đã tới thay.', errands: [
    e('Đồng đội cũ', 'Bọn cầm thương ngoài kia từng là đồng đội ta. Giờ chúng không nhận ra ai nữa. Cho họ nghỉ đi.', 'Hạ 5 Trường Thương Vệ.', 'Ta sẽ khắc tên họ lên tường thành.', kill('spearman', 5), 0.06, 30, M({ thiet: 6 })),
    e('Thép không gãy vì lạnh', 'Trời này thép giòn như băng. Tôi lại đồ của ngươi ba lần nữa rồi hãy đi tiếp.', 'Cường hóa trang bị 3 lần.', 'Được rồi, giờ thì gió cũng không cắt nổi.', { is: 'count', what: 'temper', n: 3 }, 0.06, 35, M({ thiet: 10 })),
    e('Mùi xương', 'Gió nam thổi tới mùi xương mục. Có kẻ đang ghép xác ở Vạn Cốt Quật, đừng để hắn ghép tới lượt chúng ta.', 'Qua màn Vạn Cốt Quật.', 'Gió hết mùi rồi. Ngươi khá lắm.', { is: 'cave', id: 'mcot', n: 1 }, 0.07, 50, M({ ngoc: 2 })),
  ] },
  cat: { id: 'cat', name: 'Lữ Khách A Cát', title: 'Dẫn đường sa mạc', sex: 'f', outfit: 9, attire: 3, place: 'msa', where: 'Lạc Nhật Sa Hải', realm: 2, hello: 'Suỵt, nhỏ tiếng. Dưới cát có người đang đàn, nghe hết khúc là không về được đâu.', bye: 'Hết nhạc rồi! Đi thôi, ta dẫn đường, lần này không lấy tiền.', errands: [
    e('Lũ to xác', 'Đám Cuồng Đao Khách cướp nước của đoàn buôn. Chúng to nhưng chậm, đánh sau lưng ấy.', 'Hạ 5 Cuồng Đao Khách.', 'Nước còn nguyên! Ngươi là ân nhân của cả đoàn.', kill('brute', 5), 0.06, 40, M({ thiet: 6 })),
    e('Bảo vật biết thở', 'Đi sa mạc phải có một món pháp bảo phòng thân. Không có thì tìm lấy một món.', 'Có 1 pháp bảo.', 'Nó sáng lên kìa! Chắc nó ưng ngươi.', { is: 'relics', n: 1 }, 0.06, 40, M({ ngoc: 1 })),
    e('Khói phía chân trời', 'Bên kia đồi cát có ngọn núi nhả khói đỏ suốt ngày. Đoàn buôn không dám qua.', 'Qua màn Thiên Hỏa Lô.', 'Đường thông rồi! Ta đặt tên đường theo tên ngươi nhé.', { is: 'cave', id: 'mlo', n: 1 }, 0.07, 60, M({ ngoc: 2 })),
  ] },
  nguyet: { id: 'nguyet', name: 'Ẩn Nguyệt', title: 'Thị nữ trốn khỏi Ma Cung', sex: 'f', outfit: 3, attire: 1, place: 'mcung', where: 'Thiên Ma Cung', realm: 4, hello: 'Đừng rút kiếm, ta không theo họ nữa. Ta biết đường trong cung, ngươi biết đánh, ta giúp nhau.', bye: 'Trăng ngoài kia sáng thật. Trong cung ta chưa từng thấy.', errands: [
    e('Chị em cũ', 'Đám Ma Cơ là những người từng dạy ta vẽ bùa. Họ đã quên mình là ai rồi.', 'Hạ 5 Ma Cơ.', 'Bùa của họ cháy hết cả rồi. Cảm ơn ngươi đã không để họ đau lâu.', kill('witch', 5), 0.06, 60, M({ yeu: 5 })),
    e('Mười hai tầng khóa', 'Tế Tư giấu chìa khóa địa lao trong Vạn Ma Tháp, quãng tầng mười hai.', 'Vượt tầng 12 Vạn Ma Tháp.', 'Đúng chiếc chìa này! Người trong địa lao được ra rồi.', { is: 'tower', n: 12 }, 0.07, 70, M({ ngoc: 2 })),
    e('Dưới chín tầng đất', 'Ma Cung lấy sức từ Hoàng Tuyền. Chặt gốc ở đó thì cung này tự sụp.', 'Qua màn Cửu U Hoàng Tuyền.', 'Nghe không? Tường cung đang nứt.', { is: 'cave', id: 'mhoang', n: 1 }, 0.08, 90, M({ ngoc: 3, lien: 1 })),
  ] },
  tan: { id: 'tan', name: 'Tàn Tiên Vô Danh', title: 'Kẻ còn sót lại', sex: 'm', outfit: 6, attire: 3, place: 'mtien', where: 'Trụy Tiên Đài', realm: 6, hello: 'Ngươi leo tới tận đây sao. Ta ngồi đếm mây đã ba nghìn năm, ngươi là người đầu tiên lên từ phía dưới.', bye: 'Tên ta là gì ta cũng quên rồi. Tên ngươi thì ta sẽ nhớ.', errands: [
    e('Đánh thức', 'Đám tiên binh rơi xuống đây vẫn tưởng mình đang giữ cổng trời. Đánh thức họ đi, bằng kiếm.', 'Hạ 30 kẻ địch.', 'Họ đi rồi. Lần này là đi thật.', { is: 'count', what: 'kill', n: 30 }, 0.06, 80, M({ ngoc: 2 })),
    e('Kẻ rơi sau cùng', 'Hắn là bạn ta. Trước khi rơi, hắn nhờ ta một việc mà ta không làm nổi.', 'Qua màn Trụy Tiên Đài.', 'Vậy là xong. Ba nghìn năm, cuối cùng cũng xong.', { is: 'cave', id: 'mtien', n: 1 }, 0.1, 150, M({ ngoc: 4, lien: 2 })),
    e('Lên tiếp đi', 'Trời vỡ thì vá. Người vá được trời phải vượt qua cảnh giới Đại Thừa.', 'Đột phá lên Đại Thừa.', 'Ta nhìn thấy trời liền lại rồi.', { is: 'realm', n: 7 }, 0.08, 120, M({ ngoc: 3, lien: 2 })),
  ] },
};
export const NPC_IDS = Object.keys(NPCS) as NpcId[];
export const npcAt = (place: string): Npc | null => NPC_IDS.map((id) => NPCS[id]).find((n) => n.place === place && place !== 'town') ?? null;
export const npcNamed = (name: string): Npc | null => NPC_IDS.map((id) => NPCS[id]).find((n) => n.place === 'town' && n.name === name) ?? null;
/** Chuyện giữa mình và một người. s: đã xong mấy việc, on: đang làm việc thứ s, n: số đếm của việc đó. */
export interface Bond { s: number; on: boolean; n: number }
export type Folk = Partial<Record<NpcId, Bond>>;
