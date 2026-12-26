import type { Encounter } from '../world/Area';
import type { AreaId, Element, EnemyDef, EnemyKind } from './types';
import { clamp } from './math';
import { RAID } from './rank';
import { HOME_SITE, isMain, lentSpots, MAIN_FIGHTS, siteGate, siteSpots, type SiteId, type Spot } from './sites';
import { MATE } from './ties';

/** Luật Bí Cảnh, chỉ gồm hàm thuần: hai mươi bí cảnh dựng trên ba khu, mỗi nơi một luật riêng, độ khó theo bậc, gói tin quái của trưởng đội. */
export const CAVE = {
  /** Lần đầu dẹp một bí cảnh: thêm chừng này phần tu vi của cảnh giới. */ first: 0.06,
  slots: 3, packet: 4000,
  /** Nhịp gửi quái, ms: đang đánh và đang yên. */
  foesEvery: 100, foesIdle: 1000, sendEvery: 120, idleEvery: 1000, delay: 190, stale: 6000,
  /** Thêm mỗi người thì quái dày máu thêm chừng này. */
  hpPerMate: 0.6, stones: 0.22, /** Phần tu vi của mỗi con quái so với ngoài đường chính. */ tu: 0.18,
  /** Ngã xuống: tự đứng dậy sau chừng này giây nếu còn đồng đội, có người đứng cạnh thì nhanh gấp ba. */
  down: 12, help: 3, helpRange: 2.4, reviveHp: 0.5,
  richPerDay: 3, maxGrade: 10, silent: 12000,
} as const;
/** Bí cảnh dựng để lần đầu khó qua. Nơi càng sâu càng khó, ngay từ chỗ nhập môn đã hơn đường chính. */
export const HARD = { hp: 1.3, attack: 0.9, bossHp: 2.6, bossAttack: 0.95, /** Phần độ khó ở nơi nhập môn, và thêm mỗi cảnh giới. */ start: 1, grow: 0.42, most: 3.4, /** Màn hành trình dài gấp đôi và đã ở bậc cao nhất; nơi nhiều Boss thì mỗi Boss nhẹ bớt. */ story: 0.62, crowd: 0.55 } as const;
/** Boss vốn mạnh yếu khác nhau: Kiếm Tôn có hai giai đoạn và máu gấp ba, bốn Boss đứng xa thì dễ né hơn Hộ Pháp. */
const BOSS_EDGE: Partial<Record<EnemyKind, number>> = { bloodSwordLord: 0.36, iceQueen: 1.35, shadowKing: 1.3, arrowSage: 1.55, earthSage: 1.45 };
/** Khổ luyện: mỗi lần bại ở một bí cảnh thì lần sau vào chính nơi đó mạnh hơn, dẹp xong thì hết. */
export const GRIT = { max: 10, /** Sát thương thêm mỗi tầng. */ power: 0.08, /** Bớt sát thương phải chịu mỗi tầng. */ guard: 0.04, /** Phần tu vi của cảnh giới nếu gần dẹp xong mới ngã. */ tu: 0.02, /** Hai lần khai cách nhau ít nhất, ms. */ gap: 15_000 } as const;
export const gritText = (n: number): string => `sát thương +${Math.round(n * GRIT.power * 100)}%, chịu đòn −${Math.round(n * GRIT.guard * 100)}%`;
export type CaveId = 'truc' | 'van' | 'mieu' | 'tu' | 'bang' | 'doc' | 'nguyet' | 'son' | 'am' | 'loi' | 'dia' | 'hoa' | 'huyet' | 'song' | 'kiem' | 'thien' | 'tuyet' | 'luan' | 'vuc' | 'tien' | 'tinh' | 'yvuong' | 'yhau' | 'yanh' | 'ycung' | 'ydia' | 'dkim' | 'dmoc' | 'dthuy' | 'dhoa' | 'dtho'
  | 'mtrai' | 'msong' | 'mtuyet' | 'mcot' | 'msa' | 'mlo' | 'mloi' | 'mcung' | 'mhoang' | 'mtien';
/** Luật riêng của một bí cảnh. Chỉ gồm số cố định nên mọi máy trong đội tính ra như nhau. */
export interface CaveRule {
  hp?: number; attack?: number; speed?: number; posture?: number;
  /** Cả bí cảnh mang chung một hệ. */ element?: Element;
  /** Hệ số hồi nội lực của người chơi. */ regen?: number;
  /** Thiên tai rơi quanh người chơi. */ hazard?: { every: number; count: number; radius: number; damage: number; css: string };
  /** Quái chết thì nổ sau một nhịp. */ burst?: boolean;
  /** Hai người đứng gần nhau thì đánh mạnh hơn, xa nhau thì nội lực ngừng hồi. */ bond?: { near: number; power: number };
  /** Hết chừng này giây thì lượt đánh khép lại. */ limit?: number;
}
/** Quái viết bằng chữ cái: b sơn tặc, a cung thủ, s sát thủ, k kiếm tu, m tăng nhân, t thương vệ, g cuồng đao, w ma cơ, h câu hồn sứ, p thi khôi. */
interface Fight { /** Chỗ thứ mấy của khu. */ at: number; foes?: string; boss?: EnemyKind[] }
export interface CaveDef { area: AreaId; /** Mặt bằng riêng, chỉ khi area là wild. */ site?: SiteId; /** Màn thứ mấy của chặng sau Hoa Sơn, từ 1. */ story?: number; name: string; desc: string; /** Luật riêng, một câu. */ twist: string; realm: number; css: string; fights: Fight[]; rule?: CaveRule; /** Phó bản riêng của đạo lữ, không nằm trong hai mươi bí cảnh chung. */ duo?: boolean; /** Thiên Yêu giáng thế, chỉ vào được khi máy chủ mở. */ raid?: boolean; /** Linh địa tông môn tranh nhau, vào bằng lệnh công phá. */ war?: boolean; names?: Partial<Record<EnemyKind, string>> }
export const CAVES: Record<CaveId, CaveDef> = {
  truc: { area: 'bamboo', name: 'Trúc Lâm Bí Cảnh', desc: 'Ba toán sơn tặc, cuối rừng là Thiết Chưởng Hộ Pháp.', twist: 'Nhập môn, không có luật lạ.', realm: 0, css: '#8fe07a', fights: [{ at: 0, foes: 'bb' }, { at: 1, foes: 'bba' }, { at: 2, foes: 'bbas' }, { at: 2, boss: ['ironPalm'] }] },
  van: { area: 'bamboo', site: 'song', name: 'Vân Vụ Trúc Hải', desc: 'Sương dày, tên bay ra từ chỗ không nhìn thấy.', twist: 'Sương che mắt, cung thủ đông.', realm: 0, css: '#c8d8d4', fights: [{ at: 0, foes: 'ab' }, { at: 1, foes: 'aab' }, { at: 2, foes: 'aabb' }, { at: 2, boss: ['arrowSage'] }], rule: { hp: 0.85 } },
  mieu: { area: 'temple', name: 'Hoang Miếu Dạ Tập', desc: 'Miếu bỏ hoang ban đêm, sơn tặc kéo tới từng đợt.', twist: 'Địch đông gấp đôi nhưng yếu máu.', realm: 0, css: '#8a9ad8', fights: [{ at: 0, foes: 'bbb' }, { at: 0, foes: 'bbba' }, { at: 1, foes: 'bbbb' }, { at: 1, foes: 'bbab' }, { at: 2, boss: ['ironPalm'] }], rule: { hp: 0.6 } },
  tu: { area: 'temple', name: 'Cổ Tự Bí Cảnh', desc: 'Sát thủ và cung thủ quanh chùa cổ, Hộ Pháp trấn đại điện cùng hai cung thủ.', twist: 'Boss có cung thủ yểm trợ.', realm: 1, css: '#ffb45c', fights: [{ at: 0, foes: 'bbaa' }, { at: 1, foes: 'ssba' }, { at: 2, foes: 'aa', boss: ['ironPalm'] }] },
  bang: { area: 'huashan', site: 'tuyet', name: 'Hàn Băng Động', desc: 'Gió tuyết cắt da, Tiên Cơ ngủ trên võ đài băng.', twist: 'Hàn khí: nội lực hồi chậm một nửa.', realm: 1, css: '#9fe4ff', fights: [{ at: 0, foes: 'ss' }, { at: 1, foes: 'ksk' }, { at: 1, boss: ['iceQueen'] }], rule: { element: 'thuy', regen: 0.5 }, names: { assassin: 'Tuyết Ảnh', swordsman: 'Hàn Kiếm Tu' } },
  doc: { area: 'bamboo', site: 'hoang', name: 'Vạn Độc Cốc', desc: 'Trúc hóa đen, xác nào ngã xuống cũng trương phình.', twist: 'Quái chết thì nổ, mau tránh xa.', realm: 1, css: '#b8e04a', fights: [{ at: 0, foes: 'bbb' }, { at: 1, foes: 'bbas' }, { at: 2, foes: 'bbba' }, { at: 2, boss: ['arrowSage'] }], rule: { element: 'moc', burst: true }, names: { bandit: 'Độc Nhân', archer: 'Độc Tiễn', arrowSage: 'Độc Cốc Yêu Cơ' } },
  nguyet: { area: 'bamboo', name: 'Nguyệt Hạ Sát Trường', desc: 'Dưới trăng chỉ toàn bóng áo đen.', twist: 'Toàn sát thủ, ra đòn nhanh hơn 15%.', realm: 1, css: '#a8b4f0', fights: [{ at: 0, foes: 'ss' }, { at: 1, foes: 'sss' }, { at: 2, foes: 'sss' }, { at: 2, boss: ['shadowKing'] }], rule: { hp: 0.8, speed: 1.15 } },
  son: { area: 'huashan', name: 'Hoa Sơn Bí Cảnh', desc: 'Đường sống núi có phục binh, trên võ đài là Huyết Ma Kiếm Tôn.', twist: 'Boss hai giai đoạn, có phân thân.', realm: 2, css: '#ff6a6a', fights: [{ at: 0, foes: 'ssa' }, { at: 1, boss: ['bloodSwordLord'] }] },
  am: { area: 'temple', site: 'cot', name: 'Ám Ảnh Lâu', desc: 'Đèn tắt hết, chỉ còn tiếng bước chân.', twist: 'Tối đen, mọi kẻ địch đều ẩn thân.', realm: 2, css: '#7a6ab8', fights: [{ at: 0, foes: 'sss' }, { at: 1, foes: 'ssss' }, { at: 2, boss: ['shadowKing'] }], rule: { attack: 1.15 } },
  loi: { area: 'huashan', site: 'loi', name: 'Lôi Vân Đài', desc: 'Đài cao giữa mây giông, sét không chừa một ai.', twist: 'Sét đánh quanh bạn mỗi bốn giây.', realm: 2, css: '#8fb0ff', fights: [{ at: 0, foes: 'kk' }, { at: 1, foes: 'kka' }, { at: 1, boss: ['ironPalm'] }], rule: { hazard: { every: 4, count: 2, radius: 1.8, damage: 0.13, css: '#7f9dff' } }, names: { ironPalm: 'Lôi Chấn Tử', swordsman: 'Lôi Kiếm Tu' } },
  dia: { area: 'temple', site: 'sa', name: 'Địa Long Quật', desc: 'Đồng giáp vệ canh giấc ngủ của địa long.', twist: 'Địch dày máu, khó vỡ thế.', realm: 3, css: '#d8a45c', fights: [{ at: 0, foes: 'mm' }, { at: 1, foes: 'mmb' }, { at: 2, boss: ['earthSage'] }], rule: { hp: 1.35, posture: 1.4, attack: 0.9 } },
  hoa: { area: 'bamboo', site: 'lo', name: 'Phần Thiên Cốc', desc: 'Cả thung lũng cháy đỏ, tro bay như tuyết.', twist: 'Lửa rơi từ trời, quái chết thì nổ.', realm: 3, css: '#ff8a3c', fights: [{ at: 0, foes: 'kb' }, { at: 1, foes: 'kkb' }, { at: 2, foes: 'kmb' }, { at: 2, boss: ['earthSage'] }], rule: { element: 'hoa', burst: true, hazard: { every: 5, count: 3, radius: 1.7, damage: 0.12, css: '#ff6a2a' } }, names: { earthSage: 'Viêm Ma Tôn Giả', bandit: 'Hỏa Nô', swordsman: 'Viêm Kiếm Tu', monk: 'Hỏa Tăng' } },
  huyet: { area: 'temple', site: 'cung', name: 'Huyết Trì', desc: 'Ao máu sôi trào, kẻ nào tắm qua cũng hóa điên.', twist: 'Địch đánh đau hơn 30%, máu mỏng hơn 25%.', realm: 4, css: '#ff4a55', fights: [{ at: 0, foes: 'kks' }, { at: 1, foes: 'kkss' }, { at: 1, foes: 'kkk' }, { at: 2, boss: ['shadowKing'] }], rule: { element: 'hoa', attack: 1.3, hp: 0.75 }, names: { shadowKing: 'Huyết Trì Quỷ Vương', assassin: 'Huyết Ảnh', swordsman: 'Huyết Kiếm Tu' } },
  song: { area: 'huashan', site: 'tien', name: 'Song Ma Đài', desc: 'Một cương một nhu, cùng xuống tay một lúc.', twist: 'Hai Boss cùng ra trận.', realm: 4, css: '#e09aff', fights: [{ at: 0, foes: 'ks' }, { at: 1, boss: ['iceQueen', 'ironPalm'] }], rule: { hp: 0.8 } },
  kiem: { area: 'huashan', site: 'trai', name: 'Kiếm Mộ', desc: 'Nơi chôn kiếm của trăm vị kiếm tu, oán khí chưa tan.', twist: 'Toàn kiếm tu, cuối mộ là Kiếm Tôn.', realm: 5, css: '#bfe8e0', fights: [{ at: 0, foes: 'kkk' }, { at: 1, foes: 'kkkk' }, { at: 1, boss: ['bloodSwordLord'] }], rule: { element: 'kim', speed: 1.08 }, names: { swordsman: 'Kiếm Hồn', bloodSwordLord: 'Vô Danh Kiếm Tôn', bloodClone: 'Kiếm Ảnh' } },
  thien: { area: 'temple', site: 'tien', name: 'Thiên Cơ Trận', desc: 'Trận đồ tự chuyển, dẹp xong lớp này lớp khác hiện ra.', twist: 'Bảy đợt liên tiếp, không có lúc nghỉ.', realm: 5, css: '#ffe08a', fights: [{ at: 0, foes: 'bba' }, { at: 0, foes: 'ssa' }, { at: 0, foes: 'mk' }, { at: 1, foes: 'kka' }, { at: 1, foes: 'sss' }, { at: 1, foes: 'mmk' }, { at: 2, boss: ['arrowSage'] }], rule: { hp: 0.8 }, names: { arrowSage: 'Thiên Cơ Thánh Nữ' } },
  tuyet: { area: 'bamboo', site: 'tuyet', name: 'Tuyết Lĩnh Trúc Hải', desc: 'Tuyết trắng xóa rừng trúc, băng rơi thành mưa.', twist: 'Băng rơi và nội lực hồi chậm.', realm: 6, css: '#d8f2ff', fights: [{ at: 0, foes: 'kka' }, { at: 1, foes: 'mks' }, { at: 2, foes: 'mmk' }, { at: 2, boss: ['iceQueen'] }], rule: { element: 'thuy', regen: 0.6, hazard: { every: 4.5, count: 3, radius: 1.7, damage: 0.13, css: '#9fdcff' } }, names: { iceQueen: 'Tuyết Sơn Thánh Nữ', monk: 'Tuyết Tăng', swordsman: 'Hàn Kiếm Tu', assassin: 'Tuyết Ảnh' } },
  luan: { area: 'bamboo', site: 'loi', name: 'Luân Hồi Cảnh', desc: 'Ba đời ba kẻ thù, gặp lại hết trong một đêm.', twist: 'Chỉ có Boss: ba trận liền nhau.', realm: 6, css: '#c79bff', fights: [{ at: 0, boss: ['shadowKing'] }, { at: 1, boss: ['arrowSage'] }, { at: 2, boss: ['earthSage'] }], rule: { hp: 0.85 } },
  vuc: { area: 'huashan', site: 'cung', name: 'Vô Tận Vực', desc: 'Dưới đáy vực, thứ gì cũng muốn kéo bạn xuống.', twist: 'Bốn Boss, hư không nứt dưới chân.', realm: 7, css: '#8a5cff', fights: [{ at: 0, foes: 'kss' }, { at: 1, boss: ['ironPalm'] }, { at: 1, boss: ['iceQueen'] }, { at: 1, boss: ['shadowKing'] }, { at: 1, boss: ['bloodSwordLord'] }], rule: { hp: 0.75, hazard: { every: 5, count: 3, radius: 1.8, damage: 0.12, css: '#8a4cff' } } },
  tien: { area: 'huashan', site: 'tien', name: 'Tiên Ma Chiến Trường', desc: 'Trận chiến ngàn năm trước vẫn chưa ngã ngũ.', twist: 'Kiếm Tôn và Địa Long cùng ra, sét không ngừng.', realm: 8, css: '#ffd0a0', fights: [{ at: 0, foes: 'mks' }, { at: 1, foes: 'mmkk' }, { at: 1, boss: ['bloodSwordLord', 'earthSage'] }], rule: { hp: 0.85, attack: 1.1, hazard: { every: 4.5, count: 2, radius: 1.9, damage: 0.12, css: '#ffcf8a' } } },
  yvuong: { area: 'huashan', site: 'cung', name: 'Huyết Hải Yêu Vương', desc: 'Biển máu dâng lên tận đỉnh Hoa Sơn.', twist: 'Hai giai đoạn, có phân thân.', realm: 0, css: '#ff5a5a', raid: true, fights: [{ at: 1, boss: ['bloodSwordLord'] }], rule: { limit: RAID.limit, hp: 1.1 }, names: { bloodSwordLord: 'Huyết Hải Yêu Vương' } },
  yhau: { area: 'huashan', site: 'tuyet', name: 'Cửu Vĩ Yêu Hậu', desc: 'Chín đuôi quét tuyết, trăng cũng đóng băng.', twist: 'Hàn khí: nội lực hồi chậm một nửa.', realm: 0, css: '#9fe4ff', raid: true, fights: [{ at: 1, boss: ['iceQueen'] }], rule: { limit: RAID.limit, hp: 2.4, element: 'thuy', regen: 0.5 }, names: { iceQueen: 'Cửu Vĩ Yêu Hậu' } },
  yanh: { area: 'huashan', site: 'cot', name: 'Vô Ảnh Yêu Tôn', desc: 'Không thấy hình, chỉ thấy bóng.', twist: 'Ra đòn nhanh hơn 12%.', realm: 0, css: '#a890ff', raid: true, fights: [{ at: 1, boss: ['shadowKing'] }], rule: { limit: RAID.limit, hp: 2.4, speed: 1.12 }, names: { shadowKing: 'Vô Ảnh Yêu Tôn' } },
  ycung: { area: 'huashan', site: 'lo', name: 'Xạ Nhật Yêu Thánh', desc: 'Mỗi mũi tên là một mặt trời rụng.', twist: 'Lửa rơi quanh bạn mỗi sáu giây.', realm: 0, css: '#ffb04a', raid: true, fights: [{ at: 1, boss: ['arrowSage'] }], rule: { limit: RAID.limit, hp: 2.4, element: 'hoa', hazard: { every: 6, count: 2, radius: 1.7, damage: 0.11, css: '#ff8a3c' } }, names: { arrowSage: 'Xạ Nhật Yêu Thánh' } },
  ydia: { area: 'huashan', site: 'sa', name: 'Thôn Thiên Địa Yêu', desc: 'Núi đứng dậy thành yêu.', twist: 'Khó vỡ thế, đánh đau hơn 10%.', realm: 0, css: '#d8a45c', raid: true, fights: [{ at: 1, boss: ['earthSage'] }], rule: { limit: RAID.limit, hp: 2.2, posture: 1.4, attack: 1.1 }, names: { earthSage: 'Thôn Thiên Địa Yêu' } },
  dkim: { area: 'temple', name: 'Kim Linh Khoáng', desc: 'Mạch vàng lộ thiên, thủ vệ mình đồng.', twist: 'Một mình giữ ấn, ba phút.', realm: 1, css: '#ffe08a', war: true, fights: [{ at: 2, boss: ['ironPalm'] }], rule: { limit: RAID.limit, hp: 2.2, element: 'kim' }, names: { ironPalm: 'Kim Giáp Thủ Vệ' } },
  dmoc: { area: 'bamboo', name: 'Mộc Linh Lâm', desc: 'Rừng cổ thụ rót nhựa thành linh dịch.', twist: 'Một mình giữ ấn, ba phút.', realm: 1, css: '#8fe07a', war: true, fights: [{ at: 2, boss: ['arrowSage'] }], rule: { limit: RAID.limit, hp: 2.4, element: 'moc' }, names: { arrowSage: 'Mộc Linh Xạ Thần' } },
  dthuy: { area: 'huashan', site: 'song', name: 'Thủy Linh Trạch', desc: 'Đầm băng ngàn năm, linh khí đóng thành sương.', twist: 'Một mình giữ ấn, ba phút.', realm: 1, css: '#8fd8ff', war: true, fights: [{ at: 1, boss: ['iceQueen'] }], rule: { limit: RAID.limit, hp: 2.4, element: 'thuy' }, names: { iceQueen: 'Thủy Linh Tiên Cơ' } },
  dhoa: { area: 'huashan', site: 'lo', name: 'Hỏa Linh Uyên', desc: 'Vực lửa, bóng người lẫn trong tro.', twist: 'Một mình giữ ấn, ba phút.', realm: 1, css: '#ff8a5c', war: true, fights: [{ at: 1, boss: ['shadowKing'] }], rule: { limit: RAID.limit, hp: 2.4, element: 'hoa' }, names: { shadowKing: 'Hỏa Uyên Quỷ Ảnh' } },
  dtho: { area: 'temple', site: 'sa', name: 'Thổ Linh Nguyên', desc: 'Cao nguyên đất đỏ, địa long ngủ bên dưới.', twist: 'Một mình giữ ấn, ba phút.', realm: 1, css: '#d8a45c', war: true, fights: [{ at: 2, boss: ['earthSage'] }], rule: { limit: RAID.limit, hp: 2.2, element: 'tho' }, names: { earthSage: 'Thổ Linh Địa Tướng' } },
  mtrai: { area: 'wild', site: 'trai', story: 1, name: 'Hắc Phong Trại', desc: 'Tàn quân sơn tặc gom về một trại, thề trả thù cho Hộ Pháp.', twist: 'Trại Chủ nổi giận thì gọi thêm Cuồng Đao Khách.', realm: 0, css: '#d8a870', fights: [{ at: 0, foes: 'bbg' }, { at: 1, foes: 'bba' }, { at: 2, foes: 'bga' }, { at: 3, foes: 'ggb' }, { at: 4, foes: 'bbgg' }, { at: 5, boss: ['windKing'] }], rule: { hp: 1.05 }, names: { bandit: 'Hắc Phong Tặc', archer: 'Hắc Phong Xạ Thủ' } },
  msong: { area: 'wild', site: 'song', story: 2, name: 'Vong Xuyên Độ', desc: 'Bến đò bên con sông không ai nhớ tên, khách lên đò đều không về.', twist: 'Câu Hồn Sứ ẩn thân, chỉ hiện ra lúc xuống tay.', realm: 0, css: '#7fd8c8', fights: [{ at: 0, foes: 'hh' }, { at: 1, foes: 'hs' }, { at: 2, foes: 'hsh' }, { at: 3, foes: 'hw' }, { at: 4, foes: 'hhw' }, { at: 5, boss: ['ferryman'] }], rule: { hp: 1.05 } },
  mtuyet: { area: 'wild', site: 'tuyet', story: 3, name: 'Tuyết Vực Cô Thành', desc: 'Thành trống giữa bão tuyết, lính canh đã đóng băng mà vẫn đứng gác.', twist: 'Hàn khí: nội lực hồi chậm hơn 30%.', realm: 0, css: '#bfe6ff', fights: [{ at: 0, foes: 'tta' }, { at: 1, foes: 'ta' }, { at: 2, foes: 'ttk' }, { at: 3, foes: 'mt' }, { at: 4, foes: 'tmt' }, { at: 5, boss: ['snowGeneral'] }], rule: { regen: 0.7, element: 'thuy' }, names: { spearman: 'Băng Thương Vệ', swordsman: 'Hàn Kiếm Tu', archer: 'Tuyết Tiễn', monk: 'Băng Giáp Vệ' } },
  mcot: { area: 'wild', site: 'cot', story: 4, name: 'Vạn Cốt Quật', desc: 'Hang chôn vạn xác, có kẻ đang ghép chúng lại với nhau.', twist: 'Thi Khôi ngã xuống thì nổ, mau tránh xa.', realm: 1, css: '#c8d8a0', fights: [{ at: 0, foes: 'pph' }, { at: 1, foes: 'pp' }, { at: 2, foes: 'pwp' }, { at: 3, foes: 'phw' }, { at: 4, foes: 'pphh' }, { at: 5, boss: ['boneLord'] }], rule: { burst: true } },
  msa: { area: 'wild', site: 'sa', story: 5, name: 'Lạc Nhật Sa Hải', desc: 'Mặt trời không bao giờ lặn hẳn, dưới cát có tiếng nhạc.', twist: 'Địch nhanh hơn 10%, cát lún rơi quanh chân.', realm: 1, css: '#ffcf7a', fights: [{ at: 0, foes: 'ssg' }, { at: 1, foes: 'ta' }, { at: 2, foes: 'tsa' }, { at: 3, foes: 'gs' }, { at: 4, foes: 'gsst' }, { at: 5, boss: ['sandQueen'] }], rule: { speed: 1.1, hazard: { every: 6, count: 2, radius: 1.8, damage: 0.1, css: '#e8b860' } }, names: { assassin: 'Sa Hạt', brute: 'Sa Đạo', archer: 'Sa Mạc Xạ Thủ', spearman: 'Hoàng Sa Thương' } },
  mlo: { area: 'wild', site: 'lo', story: 6, name: 'Thiên Hỏa Lô', desc: 'Lòng núi là lò luyện khí của tà tu, lửa chưa từng tắt.', twist: 'Lửa phun quanh bạn, mọi kẻ địch hệ Hỏa.', realm: 2, css: '#ff9050', fights: [{ at: 0, foes: 'kgw' }, { at: 1, foes: 'gw' }, { at: 2, foes: 'ggk' }, { at: 3, foes: 'kk' }, { at: 4, foes: 'wwgk' }, { at: 5, boss: ['flameLord'] }], rule: { element: 'hoa', hazard: { every: 5, count: 3, radius: 1.7, damage: 0.11, css: '#ff6a2a' } }, names: { brute: 'Hỏa Lực Sĩ', witch: 'Diễm Cơ', swordsman: 'Hỏa Kiếm Tu' } },
  mloi: { area: 'wild', site: 'loi', story: 7, name: 'Tử Điện Lôi Trì', desc: 'Ao sét treo giữa trời, mỗi bậc đá là một lần thử gan.', twist: 'Sét đánh quanh bạn mỗi bốn giây.', realm: 3, css: '#b0a0ff', fights: [{ at: 0, foes: 'ttk' }, { at: 1, foes: 'tw' }, { at: 2, foes: 'twk' }, { at: 3, foes: 'kk' }, { at: 4, foes: 'tthk' }, { at: 5, boss: ['thunderSage'] }], rule: { element: 'kim', hazard: { every: 4, count: 2, radius: 1.8, damage: 0.12, css: '#9f8dff' } }, names: { spearman: 'Lôi Thương Vệ', witch: 'Điện Cơ', swordsman: 'Lôi Kiếm Tu', wraith: 'Lôi Linh' } },
  mcung: { area: 'wild', site: 'cung', story: 8, name: 'Thiên Ma Cung', desc: 'Cung điện đen không có người quét dọn, chỉ có người quỳ.', twist: 'Địch đánh đau hơn 15%, đi theo đội hình.', realm: 4, css: '#ff7a9a', fights: [{ at: 0, foes: 'ttww' }, { at: 1, foes: 'kkgw' }, { at: 2, foes: 'gt' }, { at: 3, foes: 'ggtw' }, { at: 4, foes: 'kkhh' }, { at: 5, boss: ['demonPriest'] }], rule: { attack: 1.15 }, names: { spearman: 'Ma Cung Cấm Vệ', brute: 'Ma Cung Lực Sĩ' } },
  mhoang: { area: 'wild', site: 'hoang', story: 9, name: 'Cửu U Hoàng Tuyền', desc: 'Chín tầng dưới đất, nơi kẻ thù cũ xếp hàng chờ bạn.', twist: 'Địch dày máu hơn 20%, nội lực hồi chậm.', realm: 5, css: '#8fe0b8', fights: [{ at: 0, foes: 'pphh' }, { at: 1, foes: 'hw' }, { at: 2, foes: 'hhww' }, { at: 3, boss: ['ferryman'] }, { at: 4, foes: 'pphw' }, { at: 5, boss: ['netherKing'] }], rule: { hp: 1.2, regen: 0.75 }, names: { ferryman: 'Đò Chủ Tàn Hồn' } },
  mtien: { area: 'wild', site: 'tien', story: 10, name: 'Trụy Tiên Đài', desc: 'Mảnh trời vỡ còn trôi giữa mây. Kẻ rơi từ trên đó xuống đang đợi.', twist: 'Boss cuối của chặng, sét và kiếm rơi không ngừng.', realm: 6, css: '#ffe6a0', fights: [{ at: 0, foes: 'kktt' }, { at: 1, foes: 'mmww' }, { at: 2, boss: ['thunderSage'] }, { at: 3, foes: 'kt' }, { at: 4, foes: 'ggtk' }, { at: 5, boss: ['fallenGod'] }], rule: { attack: 1.1, hazard: { every: 5, count: 2, radius: 1.8, damage: 0.11, css: '#ffe08a' } }, names: { spearman: 'Trụy Tiên Vệ', swordsman: 'Trụy Tiên Kiếm Thị', monk: 'Kim Giáp Thần', witch: 'Trụy Tiên Nữ', brute: 'Khai Thiên Lực Sĩ', thunderSage: 'Lôi Bộ Tàn Tướng' } },
  tinh: { area: 'huashan', name: 'Song Tu Cảnh', desc: 'Đài trăng giữa mây, một đôi oán lữ không cho ai được bên nhau.', twist: 'Đứng gần nhau thì mạnh thêm 25%, xa nhau nội lực ngừng hồi.', realm: 1, css: '#ff9ec4', duo: true, fights: [{ at: 0, foes: 'ks' }, { at: 1, foes: 'ssk' }, { at: 1, boss: ['shadowKing', 'iceQueen'] }], rule: { hp: 0.7, bond: { near: MATE.near, power: MATE.power } }, names: { shadowKing: 'Vô Tình Đạo Quân', iceQueen: 'Tuyệt Tình Tiên Cơ' } },
};
export const ALL_CAVE_IDS = Object.keys(CAVES) as CaveId[];
/** Hai mươi bí cảnh ai cũng vào được. */
export const CAVE_IDS = ALL_CAVE_IDS.filter((id) => !CAVES[id].duo && !CAVES[id].raid && !CAVES[id].war && !CAVES[id].story);
/** Mười màn nối tiếp Hoa Sơn, theo thứ tự. */
export const STORY_IDS = ALL_CAVE_IDS.filter((id) => CAVES[id].story).sort((a, b) => (CAVES[a].story ?? 0) - (CAVES[b].story ?? 0));
/** Mỗi màn có bậc cố định: bậc cao nhất của cảnh giới mở ra nó, nên màn sau mạnh hơn màn trước. */
export const storyGrade = (id: CaveId): number => (CAVES[id].story === 1 ? 1 : topGrade(CAVES[id].realm));
type Trips = Partial<Record<CaveId, number>>;
/** Màn kế tiếp chưa qua. Qua hết thì trả null. */
export const nextStory = (trips: Trips): CaveId | null => STORY_IDS.find((id) => !trips[id]) ?? null;
export const storyDone = (trips: Trips): number => STORY_IDS.filter((id) => trips[id]).length;
/** Vì sao chưa vào được màn này. Rỗng là vào được. */
export function storyShut(id: CaveId, h: { trips: Trips; realm: number; loops?: number; cycle: number }): 'main' | 'prev' | 'realm' | '' {
  const n = STORY_IDS.indexOf(id);
  return !h.loops && !h.cycle && !storyDone(h.trips) ? 'main' : n > 0 && !h.trips[STORY_IDS[n - 1]] ? 'prev' : h.realm < CAVES[id].realm ? 'realm' : '';
}
export const isCave = (v: unknown): v is CaveId => typeof v === 'string' && Object.hasOwn(CAVES, v);
/** Năm Thiên Yêu thay phiên nhau hiện. */
export const RAID_IDS = ALL_CAVE_IDS.filter((id) => CAVES[id].raid);
const KIND: Record<string, EnemyKind> = { b: 'bandit', a: 'archer', s: 'assassin', k: 'swordsman', m: 'monk', t: 'spearman', g: 'brute', w: 'witch', h: 'wraith', p: 'puppet' };
/** Độ mạnh của địch theo bậc, cùng thang với số lần hành tẩu lại (xem CYCLE). */
export const cavePower = (grade: number): number => 0.45 * (grade - 1) + 0.075 * (grade - 1) ** 2;
export const topGrade = (realm: number): number => Math.min(CAVE.maxGrade, realm + 2);
/** Các trận của bí cảnh. Trận sau ở cùng một chỗ chỉ hiện quân khi trận trước đã dọn. base: trận có sẵn của khu, lấy kết giới võ đài. */
export const siteOf = (id: CaveId): SiteId => { const d = CAVES[id]; return d.site ?? (isMain(d.area) ? HOME_SITE[d.area] : 'trai'); };
const spotsOf = (id: CaveId): Spot[] => { const { area } = CAVES[id]; return isMain(area) ? lentSpots(area, CAVES[id].site) : siteSpots(siteOf(id)); };
/** Bí cảnh mượn khu chính thì vào thẳng trước bãi đầu tiên có trận, khỏi đi lại đoạn đường trống. */
export const caveDoor = (id: CaveId): { x: number; z: number; yaw: number } | null => (isMain(CAVES[id].area) ? spotsOf(id)[Math.min(...CAVES[id].fights.map((f) => f.at))].door : null);
/** Trận của ba màn đầu, dựng từ mặt bằng. */
export function mainFights(area: keyof typeof HOME_SITE): Encounter[] {
  const spots = siteSpots(HOME_SITE[area]);
  return MAIN_FIGHTS[area].map((f): Encounter => {
    const s = spots[f.at], free = [...s.at], far = (): [number, number] => free.splice(free.reduce((b, p, k) => (p[1] > free[b][1] ? k : b), 0), 1)[0];
    const spawns = f.boss ? [{ kind: f.boss as EnemyKind, x: s.boss[0], z: s.boss[1] }] : [...(f.foes ?? '')].map((c) => { const kind = KIND[c], [x, z] = kind === 'archer' ? far() : free.shift() ?? s.boss; return { kind, x, z }; });
    return { id: `${area}:${f.id}`, x: s.x, z: s.z, r: f.boss ? s.bossR : s.r, spawns, ...(f.boss ? { boss: true, gate: siteGate(HOME_SITE[area]) } : {}) };
  });
}
export function caveFights(id: CaveId): Encounter[] {
  const d = CAVES[id], spots = spotsOf(id), gate = siteGate(siteOf(id)), seen = new Map<number, string>();
  return d.fights.map((f, i): Encounter => {
    const s = spots[f.at], free = [...s.at], name = `${id}:${i}`, after = seen.get(f.at), last = f.at === spots.length - 1, final = i === d.fights.length - 1;
    seen.set(f.at, name);
    // Cung thủ đứng xa nhất, còn lại lấy chỗ theo thứ tự
    const far = (): [number, number] => free.splice(free.reduce((b, p, k) => (p[1] > free[b][1] ? k : b), 0), 1)[0];
    const spawns: Encounter['spawns'] = (f.boss ?? []).map((kind, k, all) => ({ kind, x: s.boss[0] + (all.length > 1 ? (k ? 2.6 : -2.6) : 0), z: s.boss[1] }));
    for (const ch of f.foes ?? '') { const kind = KIND[ch], [x, z] = kind === 'archer' || kind === 'witch' ? far() : free.shift() ?? s.boss; spawns.push({ kind, x, z }); }
    return { id: name, x: s.x, z: s.z, r: f.boss ? s.bossR : s.r, spawns, ...(f.boss ? { boss: true } : {}), ...(after ? { after } : {}), ...(final && last && gate ? { gate } : {}) };
  });
}
/** Chỉ số quái đã qua luật của bí cảnh. Mọi máy trong đội gọi cùng hàm này. */
export function caveFoe(id: CaveId, d: EnemyDef): EnemyDef {
  const c = CAVES[id], { rule = {}, names } = c, v = rule.speed ?? 1, k = c.raid || c.war || c.duo ? 0 : Math.min(HARD.most, HARD.start + HARD.grow * c.realm) * (BOSS_EDGE[d.kind] ?? 1) * (c.story ? HARD.story : 1) * (c.fights.reduce((n, f) => n + (f.boss?.length ?? 0), 0) > 1 ? HARD.crowd : 1), hp = 1 + k * (d.boss ? HARD.bossHp : HARD.hp), hit = 1 + k * (d.boss ? HARD.bossAttack : HARD.attack);
  return { ...d, name: names?.[d.kind] ?? d.name, element: rule.element ?? d.element, hp: Math.round(d.hp * (rule.hp ?? 1) * hp), attack: d.attack * (rule.attack ?? 1) * hit, posture: d.posture * (rule.posture ?? 1), walk: d.walk * v, run: d.run * v };
}
/** Boss của bí cảnh, để ghi trên thẻ. */
export const caveBosses = (id: CaveId): EnemyKind[] => CAVES[id].fights.flatMap((f) => f.boss ?? []);

// ───────────── Gói tin ─────────────
export interface CaveMeta { /** Chỗ của trưởng đội, người giữ quái. */ h: string; c: CaveId; g: number; /** Lượt thứ mấy: đổi số là cả đội đi lại từ đầu. */ n: number }
export function parseMeta(v: unknown): CaveMeta | null {
  const d = v as Partial<Record<keyof CaveMeta, unknown>> | null;
  return d && typeof d === 'object' && typeof d.h === 'string' && /^[0-2]$/.test(d.h) && typeof d.c === 'string' && Object.hasOwn(CAVES, d.c) && Number.isInteger(d.g) && Number.isInteger(d.n) ? { h: d.h, c: d.c as CaveId, g: clamp(d.g as number, 1, CAVE.maxGrade), n: d.n as number } : null;
}
export const MOB = { alert: 1, broken: 2, stealth: 4 } as const;
export interface Mob { id: number; kind: number; x: number; z: number; yaw: number; hp: number; max: number; posture: number; flags: number; aim: number }
/** a: ra đòn. h: khựng. */
export type MobEvent = [seq: number, id: number, kind: 'a' | 'h', arg: string | number, aim: number];
export interface Pack { t: number; run: number; /** 0 đang đi, 1 thắng, 2 thua. */ end: number; /** Từng trận: 0 chưa đánh, 1 đang đánh, 2 đã dọn. */ fights: number[]; idle: number[]; mobs: Mob[]; events: MobEvent[] }
const r2 = (v: number): number => Math.round(v * 100) / 100, MOB_KEYS = ['id', 'kind', 'x', 'z', 'yaw', 'hp', 'max', 'posture', 'flags', 'aim'] as const;
export function packFoes(p: Pack, max: number = CAVE.packet): string {
  const ev = [...p.events];
  for (;;) {
    const out = JSON.stringify([Math.round(p.t), p.run, p.end, p.fights, p.idle, p.mobs.map((m) => MOB_KEYS.map((k) => r2(m[k]))), ev]);
    if (out.length <= max || !ev.length) return out;
    ev.splice(0, Math.ceil(ev.length / 4));
  }
}
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e10, int = (v: unknown, hi: number): number => (finite(v) ? clamp(Math.floor(v), 0, hi) : 0);
export function parseFoes(raw: unknown): Pack | null {
  let a: unknown;
  try { a = typeof raw === 'string' && raw.length <= CAVE.packet ? JSON.parse(raw) : null; } catch { return null; }
  if (!Array.isArray(a) || a.length !== 7 || !finite(a[0]) || !a.slice(3).every(Array.isArray)) return null;
  const [t, run, end, fights, idle, mobs, events] = a as [number, unknown, unknown, unknown[], unknown[], unknown[], unknown[]];
  return {
    t, run: int(run, 1e6), end: int(end, 2), fights: fights.slice(0, 12).map((v) => int(v, 2)), idle: idle.slice(0, 40).map((v) => int(v, 1e6)),
    mobs: mobs.slice(0, 24).filter((m): m is number[] => Array.isArray(m) && m.length === MOB_KEYS.length && m.every(finite)).map(([id, kind, x, z, yaw, hp, hpMax, posture, flags, aim]) => {
      const max = clamp(hpMax, 1, 1e7);
      return { id: int(id, 1e6), kind: int(kind, 60), x: clamp(x, -200, 200), z: clamp(z, -200, 200), yaw, hp: clamp(hp, 0, max), max, posture: clamp(posture, 0, 1), flags: int(flags, 7), aim: int(aim, 2) };
    }),
    events: events.slice(0, 60).filter((e): e is MobEvent => Array.isArray(e) && e.length === 5 && finite(e[0]) && finite(e[1]) && (e[2] === 'a' || e[2] === 'h') && (finite(e[3]) || (typeof e[3] === 'string' && e[3].length < 24)) && finite(e[4])),
  };
}
/** Thành viên báo cho trưởng đội: đã đánh trúng con nào bao nhiêu. */
export const HIT = { heavy: 1, exec: 2, parry: 4 } as const;
export type MobHit = [id: number, damage: number, posture: number, flags: number];
export const packHits = (l: readonly MobHit[]): string => JSON.stringify(l.map((h) => h.map((v) => Math.round(v))));
export function parseHits(raw: unknown): MobHit[] {
  let a: unknown;
  try { a = typeof raw === 'string' && raw.length < 200 ? JSON.parse(raw) : null; } catch { return []; }
  return Array.isArray(a) ? a.slice(0, 12).filter((h): h is MobHit => Array.isArray(h) && h.length === 4 && h.every(finite)).map(([id, d, p, f]) => [int(id, 1e6), clamp(d, 0, 60000), clamp(p, 0, 400), int(f, 7)]) : [];
}
