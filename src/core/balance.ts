import { ARMS, armsArt, ARMS_IDS, type ArmsDef, type ArmsId } from './arms';
import type { ArtId, AttackDef, Element, EnemyDef, EnemyKind, MoveId, PathArtId, SkillId, UpgradeId } from './types';
import { atk } from './attack';
import { VILLAINS } from './villains';

/** TOÀN BỘ thông số cân bằng của game nằm ở đây. Xem CLAUDE.md để biết cách chỉnh. */

export const SIM = { step: 1 / 60, maxSteps: 5, maxFrame: 0.1 } as const;

export const COMBAT = {
  parryWindow: 0.22,
  /** Nhấn đỡ lại trong khoảng này mà chưa gạt trúng thì khung gạt giảm một nửa (chống spam). */
  parrySpamTime: 0.45,
  parrySpamFactor: 0.5,
  parryPosture: 26,
  parryRangedPosture: 10,
  parryMpGain: 8,
  blockArc: Math.PI * 0.62,
  blockChip: 0.12,
  heavyBlockChip: 0.45,
  heavyBlockPosture: 2,
  counterMul: 1.5,
  weakMul: 0.75,
  brokenMul: 1.6,
  postureDelay: 1.1,
  brokenTime: 2.8,
  playerBrokenTime: 1.15,
  executeRange: 3.4,
  executeDamage: 7,
  executeBossFraction: 0.08,
  hurtTime: 0.34,
  hurtInvuln: 0.45,
} as const;

/** Khắc: Kim > Mộc > Thổ > Thủy > Hỏa > Kim. */
export const COUNTERS: Record<Element, Element> = {
  kim: 'moc', moc: 'tho', tho: 'thuy', thuy: 'hoa', hoa: 'kim',
};
export const ELEMENTS: Element[] = ['kim', 'moc', 'thuy', 'hoa', 'tho'];
export const ELEMENT_INFO: Record<Element, { name: string; color: number; css: string }> = {
  kim: { name: 'Kim', color: 0xffe6a0, css: '#ffe6a0' },
  moc: { name: 'Mộc', color: 0x3dffb0, css: '#4dffb8' },
  thuy: { name: 'Thủy', color: 0x4db8ff, css: '#62c0ff' },
  hoa: { name: 'Hỏa', color: 0xff6a30, css: '#ff7a45' },
  tho: { name: 'Thổ', color: 0xd9a04a, css: '#dca652' },
};

export const PLAYER = {
  hp: 120, mp: 60, posture: 100, attack: 20,
  mpRegen: 2.2, postureRegen: 20,
  radius: 0.38, height: 1.8,
  walk: 3.1, run: 5.8, sprint: 8.4, accel: 18, airAccel: 7, turn: 18,
  jump: 7.2, gravity: 20, airJumps: 1,
  dodge: { time: 0.4, iframes: 0.3, distance: 3.8, cooldown: 0.12 },
  potions: 3, potionHeal: 0.5, potionTime: 0.95,
  mpOnHit: 3,
} as const;

/** Thiền (T): hồi theo phần trăm tối đa mỗi giây, chậm hơn khi có địch đang đánh. Trúng đòn, di chuyển hay ra chiêu là thoát thiền. */
export const MEDITATE = { warmup: 0.8, hp: 0.09, mp: 0.16, combat: 0.35 } as const;

export interface RealmDef {
  name: string; cost: number; upgrades: number; mul: number; aura: number;
  /** Năng lực tự có khi đột phá tới cảnh giới này. */
  power: string; desc: string;
  /** Số đạo thiên lôi phải vượt khi đột phá. */
  tribulation?: number;
}
/** upgrades = tổng cấp tu luyện cần có để đột phá lên cảnh giới này. */
export const REALMS: RealmDef[] = [
  { name: 'Luyện Khí', cost: 0, upgrades: 0, mul: 1, aura: 0x9fe8d0, power: 'Dẫn Khí Nhập Thể', desc: 'Thiền để hồi phục, dùng được phù lục.' },
  { name: 'Trúc Cơ', cost: 40, upgrades: 2, mul: 1.18, aura: 0x4dffb8, power: 'Linh Quang Hộ Thể', desc: 'Màn linh lực chặn sát thương, tự hồi khi không trúng đòn.' },
  { name: 'Kết Đan', cost: 90, upgrades: 5, mul: 1.4, aura: 0xffd166, power: 'Ngự Kiếm Phi Hành', desc: 'Đạp kiếm bay, chưởng lực xuyên trời đất.' },
  { name: 'Nguyên Anh', cost: 150, upgrades: 8, mul: 1.65, aura: 0xc7e6ff, power: 'Nguyên Anh Tái Sinh', desc: 'Mở Pháp Tướng. Mỗi lần nghỉ được thoát chết một lần.' },
  { name: 'Hóa Thần', cost: 240, upgrades: 12, mul: 1.95, aura: 0xd9a8ff, power: 'Thần Thức Ngoại Phóng', desc: 'Địch sắp tung đòn NGUY thì thời gian chậm lại. Mở Phiên Thiên Chưởng.', tribulation: 5 },
  { name: 'Luyện Hư', cost: 340, upgrades: 16, mul: 2.3, aura: 0x8fb4ff, power: 'Lĩnh Ngộ Hư Không', desc: 'Mở Hư Không Kiếm Vực, trong vực địch chậm hẳn.' },
  { name: 'Hợp Thể', cost: 460, upgrades: 20, mul: 2.7, aura: 0xff9ecb, power: 'Thân Kiếm Hợp Nhất', desc: 'Thức kiếm thứ ba gọi thêm ba linh kiếm truy sát.' },
  { name: 'Đại Thừa', cost: 600, upgrades: 24, mul: 3.15, aura: 0xffc46b, power: 'Đại Đạo Viên Mãn', desc: 'Mọi chiêu hồi nhanh hơn 30%.' },
  { name: 'Độ Kiếp', cost: 800, upgrades: 27, mul: 3.7, aura: 0x9fc4ff, power: 'Lôi Kiếp Chi Thân', desc: 'Nhát chém trúng có thể dẫn thiên lôi giáng xuống.', tribulation: 9 },
  { name: 'Chân Tiên', cost: 1000, upgrades: 30, mul: 4.4, aura: 0xfff0c0, power: 'Tiên Lực Bản Nguyên', desc: 'Nội lực tiêu hao giảm một nửa, uy lực chiêu thức tăng 30%.', tribulation: 12 },
];
/** Chỉ số cảnh giới mở từng năng lực bị động. */
export const REALM = { shield: 1, fly: 2, rebirth: 3, sense: 4, homing: 6, haste: 7, thunderBody: 8, immortal: 9 } as const;
export const POWER = {
  shield: { fraction: 0.22, delay: 6, regen: 0.35 }, rebirthHp: 0.5, sense: { time: 0.32, scale: 0.42 }, haste: 0.7,
  homing: { count: 3, damage: 0.45, posture: 5 }, thunderBody: { chance: 0.25, damage: 0.5, posture: 5 }, immortalCost: 0.5, immortalPower: 1.3,
  tribulation: { first: 1.1, interval: 0.75, warn: 0.85, radius: 1.5, damage: 0.14 },
} as const;
/** Mỗi lần hành tẩu lại, địch mạnh hơn và rơi nhiều Linh Thạch hơn. */
export const CYCLE = { hp: 0.7, attack: 0.35, stones: 0.25 } as const;
/** Bí cảnh và tháp đi lại được mãi nên thưởng chỉ tăng nhẹ theo độ khó, nếu không một giờ là hết game. */
export const REPLAY = 0.15;

/** Vạn Ma Tháp. power và surge cùng thang với CYCLE; stones: phần Linh Thạch rơi ra so với ngoài cốt truyện. */
export const TOWER = {
  gateKeeper: 'temple:2', bossEvery: 5, power: 0.08, surge: 0.002, stones: 0.25, /** Phần tu vi mỗi con so với ngoài đường chính. */ tu: 0.1,
  /** Số thanh máu trên HUD có hạn nên không được vượt quá 9 địch thường, kể cả 2 phân thân của Boss. */
  maxFoes: 7, maxGuards: 3,
  firstRest: 3, rest: 7, stagger: 0.35, heal: 0.25,
  arena: { x: 0, z: 14, spawn: 10 }, arc: 0.42,
} as const;

export const UPGRADES: Record<UpgradeId, { name: string; desc: string; max: number; base: number; growth: number; per: number }> = {
  congLuc: { name: 'Công Lực', desc: '+12% sát thương mỗi tầng', max: 8, base: 12, growth: 7, per: 0.12 },
  noiLuc: { name: 'Nội Lực', desc: '+14 Nội Lực, +8% uy lực tuyệt kỹ', max: 8, base: 10, growth: 6, per: 14 },
  hoiKhi: { name: 'Tốc Độ Hồi Khí', desc: '+25% hồi Nội Lực và hồi Thế', max: 6, base: 10, growth: 6, per: 0.25 },
  thePhach: { name: 'Thể Phách', desc: '+18 Sinh Lực, +8 Thanh Thế', max: 8, base: 10, growth: 6, per: 18 },
};
export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];
export const upgradeCost = (id: UpgradeId, level: number): number => UPGRADES[id].base + UPGRADES[id].growth * level;

export interface SkillDef {
  id: SkillId; name: string; key: string; mp: number; cooldown: number; cost: number; realm: number; desc: string;
  /** Chiêu riêng của một đạo. */ dao?: 'tien' | 'ma';
  /** Bí kỹ riêng của một đường tu. */ path?: 'kiem' | 'the' | 'phap' | 'linh';
}
export const SKILLS: Record<SkillId, SkillDef> = {
  combo: { id: 'combo', name: 'Liên Hoàn Tam Kiếm', key: 'Chuột Trái', mp: 0, cooldown: 0, cost: 0, realm: 0,
    desc: 'Ba thức kiếm nối liền, thức cuối bổ mạnh phá thế.' },
  wave: { id: 'wave', name: 'Kiếm Khí Tung Hoành', key: 'Q', mp: 16, cooldown: 2.2, cost: 24, realm: 0,
    desc: 'Phóng kiếm khí bán nguyệt chém xuyên mọi mục tiêu trên đường.' },
  dash: { id: 'dash', name: 'Lăng Ba Vi Bộ', key: 'E', mp: 12, cooldown: 1.6, cost: 40, realm: 0,
    desc: 'Lướt xuyên qua kẻ địch, bất khả xâm phạm, để lại tàn ảnh.' },
  swords: { id: 'swords', name: 'Vạn Kiếm Quy Tông', key: 'R', mp: 50, cooldown: 14, cost: 70, realm: 1,
    desc: 'Linh kiếm kết thành đóa sen quanh thân rồi giáng xuống như mưa.' },
  talisman: { id: 'talisman', name: 'Ngũ Hành Linh Phù', key: '', mp: 16, cooldown: 5, cost: 30, realm: 0,
    desc: 'Ném bốn lá phù tự tìm địch, nổ theo hệ kiếm ý đang dùng.' },
  thunder: { id: 'thunder', name: 'Cửu Thiên Dẫn Lôi', key: '', mp: 26, cooldown: 8, cost: 55, realm: 1,
    desc: 'Kết ấn gọi năm đạo thiên lôi đánh xuống địch gần nhất.' },
  array: { id: 'array', name: 'Thanh Liên Kiếm Trận', key: '', mp: 38, cooldown: 16, cost: 90, realm: 2,
    desc: 'Dựng kiếm trận giam địch, linh kiếm xoáy liên tục rồi khép lại.' },
  fly: { id: 'fly', name: 'Ngự Kiếm Phi Hành', key: 'H', mp: 5, cooldown: 0.6, cost: 0, realm: 2,
    desc: 'Đạp kiếm bay. Giữ Space lên cao, giữ chuột phải hạ thấp, H hoặc ra kiếm để đáp. Hao nội lực dần.' },
  dharma: { id: 'dharma', name: 'Kim Thân Pháp Tướng', key: '', mp: 45, cooldown: 40, cost: 0, realm: 3,
    desc: 'Triệu pháp tướng khổng lồ sau lưng, mỗi nhát kiếm kèm một nhát chém trời giáng.' },
  palm: { id: 'palm', name: 'Phiên Thiên Chưởng', key: '', mp: 55, cooldown: 22, cost: 0, realm: 4,
    desc: 'Bàn tay khổng lồ từ tầng mây ép xuống.' },
  domain: { id: 'domain', name: 'Hư Không Kiếm Vực', key: '', mp: 65, cooldown: 38, cost: 0, realm: 5,
    desc: 'Mở kiếm vực: địch bên trong chậm hẳn, kiếm từ hư không không ngừng đâm tới.' },
  rain: { id: 'rain', name: 'Thanh Tâm Kiếm Vũ', key: '', mp: 28, cooldown: 11, cost: 60, realm: 1, dao: 'tien',
    desc: 'Mưa kiếm bám theo mục tiêu trong ba giây.' },
  crane: { id: 'crane', name: 'Tiên Hạc Hộ Pháp', key: '', mp: 34, cooldown: 20, cost: 140, realm: 2, dao: 'tien',
    desc: 'Ba hạc linh bay quanh thân, mỗi con chặn một đòn rồi lao vào kẻ vừa đánh.' },
  claw: { id: 'claw', name: 'Huyết Trảo', key: '', mp: 20, cooldown: 7, cost: 60, realm: 1, dao: 'ma',
    desc: 'Vươn trảo kéo địch lại gần, xé rách rồi hút máu.' },
  souls: { id: 'souls', name: 'Vạn Hồn Phiên', key: '', mp: 40, cooldown: 18, cost: 140, realm: 2, dao: 'ma',
    desc: 'Phất cờ gọi mười hai oan hồn đuổi theo địch.' },
  // ── Kiếm Tu ──
  shadowcut: { id: 'shadowcut', name: 'Vô Ảnh Liên Trảm', key: '', mp: 15, cooldown: 6, cost: 0, realm: 0, path: 'kiem',
    desc: 'Hóa thành tàn ảnh chém dồn năm nhát vào một mục tiêu.' },
  severance: { id: 'severance', name: 'Đoạn Thủy Kiếm Khí', key: '', mp: 24, cooldown: 9, cost: 60, realm: 1, path: 'kiem',
    desc: 'Ba đạo kiếm khí nối nhau, đạo sau lớn hơn đạo trước.' },
  swordtomb: { id: 'swordtomb', name: 'Vạn Kiếm Trủng', key: '', mp: 40, cooldown: 17, cost: 160, realm: 3, path: 'kiem',
    desc: 'Kiếm từ lòng đất mọc lên thành ba vòng, lan dần ra xa.' },
  starfall: { id: 'starfall', name: 'Thiên Hà Lạc Kiếm', key: '', mp: 44, cooldown: 20, cost: 140, realm: 2, path: 'kiem', dao: 'tien',
    desc: 'Tuyệt học Tiên đạo: ba cự kiếm theo sao trời rơi xuống ba mục tiêu.' },
  bloodblade: { id: 'bloodblade', name: 'Ẩm Huyết Cuồng Trảm', key: '', mp: 24, cooldown: 14, cost: 140, realm: 2, path: 'kiem', dao: 'ma',
    desc: 'Tuyệt học Ma đạo: hiến 8% máu, tung năm đạo huyết khí, trúng thì hút lại.' },
  // ── Thể Tu ──
  tigerfist: { id: 'tigerfist', name: 'Bá Vương Quyền', key: '', mp: 14, cooldown: 6, cost: 0, realm: 0, path: 'the',
    desc: 'Đấm một quyền chấn nát khoảng đất trước mặt, phá thế rất mạnh.' },
  quake: { id: 'quake', name: 'Địa Liệt Cước', key: '', mp: 24, cooldown: 10, cost: 60, realm: 1, path: 'the',
    desc: 'Giậm chân, ba vòng địa chấn lan từ thân ra ngoài.' },
  goldbell: { id: 'goldbell', name: 'Kim Chung Hộ Thể', key: '', mp: 36, cooldown: 24, cost: 160, realm: 3, path: 'the',
    desc: 'Chuông vàng che thân: thêm hộ thể bằng 40% máu, mỗi hồi chuông đẩy lùi địch.' },
  elephant: { id: 'elephant', name: 'Long Tượng Trấn Ngục', key: '', mp: 44, cooldown: 21, cost: 140, realm: 2, path: 'the', dao: 'tien',
    desc: 'Tuyệt học Tiên đạo: ba lần long tượng giẫm xuống, lần sau nặng hơn lần trước.' },
  bloodburst: { id: 'bloodburst', name: 'Huyết Bạo Giải Thể', key: '', mp: 20, cooldown: 15, cost: 140, realm: 2, path: 'the', dao: 'ma',
    desc: 'Tuyệt học Ma đạo: hiến 15% máu nổ tung quanh thân. Máu càng ít nổ càng mạnh.' },
  // ── Pháp Tu ──
  firelotus: { id: 'firelotus', name: 'Hỏa Liên Phần Thiên', key: '', mp: 18, cooldown: 7, cost: 0, realm: 0, path: 'phap',
    desc: 'Đóa sen lửa nở dưới chân địch, cánh sen nổ lần lượt. Luôn mang hệ Hỏa.' },
  icelance: { id: 'icelance', name: 'Huyền Băng Thứ', key: '', mp: 24, cooldown: 9, cost: 60, realm: 1, path: 'phap',
    desc: 'Hàng băng thứ trồi lên theo đường thẳng, làm chậm kẻ trúng. Luôn mang hệ Thủy.' },
  stormcage: { id: 'stormcage', name: 'Lôi Ngục', key: '', mp: 46, cooldown: 18, cost: 160, realm: 3, path: 'phap',
    desc: 'Lồng sét vây quanh mục tiêu, sét giáng liên tiếp trong ba giây.' },
  fiveseal: { id: 'fiveseal', name: 'Ngũ Hành Phong Ấn', key: '', mp: 44, cooldown: 20, cost: 140, realm: 2, path: 'phap', dao: 'tien',
    desc: 'Tuyệt học Tiên đạo: năm hệ thay nhau giáng xuống, luôn có một hệ khắc địch.' },
  hellfire: { id: 'hellfire', name: 'Minh Hỏa Luyện Ngục', key: '', mp: 38, cooldown: 18, cost: 140, realm: 2, path: 'phap', dao: 'ma',
    desc: 'Tuyệt học Ma đạo: biển lửa ma cháy năm giây, thiêu mọi kẻ đứng trong.' },
  // ── Linh Tu ──
  foxswarm: { id: 'foxswarm', name: 'Linh Hồ Quần Vũ', key: '', mp: 16, cooldown: 7, cost: 0, realm: 0, path: 'linh',
    desc: 'Sáu hồ linh nhỏ tản ra rồi tự đuổi theo địch.' },
  revival: { id: 'revival', name: 'Vạn Mộc Hồi Xuân', key: '', mp: 30, cooldown: 20, cost: 60, realm: 1, path: 'linh',
    desc: 'Rừng linh mộc mọc quanh thân: hồi 24% máu trong bốn giây, gai rễ đâm địch ở gần.' },
  azuredragon: { id: 'azuredragon', name: 'Thanh Long Xuất Hải', key: '', mp: 44, cooldown: 18, cost: 160, realm: 3, path: 'linh',
    desc: 'Rồng xanh uốn lượn lao thẳng về trước, cuốn theo mọi kẻ trên đường.' },
  phoenix: { id: 'phoenix', name: 'Bách Điểu Triều Phụng', key: '', mp: 46, cooldown: 21, cost: 140, realm: 2, path: 'linh', dao: 'tien',
    desc: 'Tuyệt học Tiên đạo: hai đàn linh điểu dọn đường, phượng hoàng lao xuống sau cùng.' },
  corpsebomb: { id: 'corpsebomb', name: 'Thi Khôi Bạo Liệt', key: '', mp: 34, cooldown: 16, cost: 140, realm: 2, path: 'linh', dao: 'ma',
    desc: 'Tuyệt học Ma đạo: bốn thi khôi chui lên cạnh địch rồi nổ tung.' },
  // ── Chiêu thêm, mỗi đường ba chiêu ──
  skywheel: { id: 'skywheel', name: 'Thiên Luân Kiếm', key: '', mp: 20, cooldown: 8, cost: 70, realm: 1, path: 'kiem',
    desc: 'Vòng kiếm xoay bay ra xa rồi quay về tay, chém kẻ địch cả lượt đi lẫn lượt về.' },
  flashcut: { id: 'flashcut', name: 'Nhất Thiểm Vô Ngân', key: '', mp: 26, cooldown: 11, cost: 110, realm: 2, path: 'kiem',
    desc: 'Lướt xuyên hàng địch, thu kiếm rồi vết chém mới hiện. Không thể bị đánh trúng khi lướt.' },
  swordtide: { id: 'swordtide', name: 'Kiếm Triều', key: '', mp: 42, cooldown: 18, cost: 180, realm: 4, path: 'kiem',
    desc: 'Ba đợt sóng phi kiếm quét hình quạt trước mặt.' },
  lionroar: { id: 'lionroar', name: 'Sư Tử Hống', key: '', mp: 20, cooldown: 10, cost: 70, realm: 1, path: 'the',
    desc: 'Gầm vang trước mặt: phá thế, đẩy lùi và làm chậm mọi kẻ nghe thấy.' },
  skyfall: { id: 'skyfall', name: 'Thiên Cân Trụy', key: '', mp: 26, cooldown: 11, cost: 110, realm: 2, path: 'the',
    desc: 'Nhảy bổ tới mục tiêu, nện cả thân xuống. Miễn đòn lúc trên không.' },
  fistrain: { id: 'fistrain', name: 'Kim Cang Loạn Quyền', key: '', mp: 38, cooldown: 17, cost: 180, realm: 4, path: 'the',
    desc: 'Mười quyền liên tiếp vào khoảng đất trước mặt, quyền cuối nặng gấp ba.' },
  chainbolt: { id: 'chainbolt', name: 'Lôi Xà Cửu Chuyển', key: '', mp: 20, cooldown: 7, cost: 70, realm: 1, path: 'phap',
    desc: 'Tia sét nhảy từ kẻ này sang kẻ khác. Còn một kẻ thì giật đi giật lại.' },
  tornado: { id: 'tornado', name: 'Phong Quyển Tàn Vân', key: '', mp: 28, cooldown: 13, cost: 110, realm: 2, path: 'phap',
    desc: 'Lốc xoáy đi thẳng về trước, hút địch vào giữa rồi nghiền dần.' },
  meteors: { id: 'meteors', name: 'Lưu Hỏa Thiên Trụy', key: '', mp: 46, cooldown: 19, cost: 180, realm: 4, path: 'phap',
    desc: 'Mười khối lửa trời rơi rải quanh mục tiêu. Luôn mang hệ Hỏa.' },
  thornbind: { id: 'thornbind', name: 'Thanh Đằng Phược', key: '', mp: 18, cooldown: 9, cost: 70, realm: 1, path: 'linh',
    desc: 'Dây leo trồi lên trói chân tối đa năm kẻ, siết ba lần và làm chậm.' },
  moonwell: { id: 'moonwell', name: 'Nguyệt Hoa Tỉnh', key: '', mp: 30, cooldown: 19, cost: 110, realm: 2, path: 'linh',
    desc: 'Mở giếng trăng dưới chân: đứng trong được hồi máu và nội lực, địch bước vào thì bị thiêu.' },
  beasttide: { id: 'beasttide', name: 'Bách Thú Triều', key: '', mp: 42, cooldown: 18, cost: 180, realm: 4, path: 'linh',
    desc: 'Ba hàng linh thú xông thẳng về trước, giẫm qua mọi kẻ cản đường.' },
};
/** Bí kỹ theo đường tu. Từ trọng 3 và trọng 5, count tăng thêm một. */
export const PATH_ART = {
  shadowcut: { count: 5, damage: 0.62, posture: 9, knockback: 0.4, range: 9, interval: 0.085 },
  severance: { count: 3, damage: 1.15, posture: 14, knockback: 3, speed: 22, life: 0.9, radius: 1, grow: 0.45, interval: 0.17 },
  swordtomb: { count: 3, damage: 1.7, posture: 18, knockback: 2, step: 2.3, interval: 0.24, blades: 7 },
  starfall: { count: 3, damage: 2, posture: 26, knockback: 5, radius: 2.4, range: 17, interval: 0.24 },
  bloodblade: { count: 5, damage: 1.2, posture: 10, knockback: 2, speed: 20, life: 0.8, radius: 1.1, spread: 1.1, pay: 0.08, leech: 0.2 },
  tigerfist: { count: 1, damage: 3.2, posture: 42, knockback: 8, radius: 2.3, reach: 2.2, delay: 0.24 },
  quake: { count: 3, damage: 1.4, posture: 22, knockback: 4, radius: 3, step: 1.6, interval: 0.26 },
  goldbell: { count: 4, damage: 0.55, posture: 14, knockback: 6, radius: 3.2, shield: 0.4, interval: 1.4 },
  elephant: { count: 3, damage: 1.7, posture: 34, knockback: 5, radius: 3.4, range: 14, interval: 0.55 },
  bloodburst: { count: 1, damage: 4.2, posture: 40, knockback: 8, radius: 5.2, pay: 0.15, rage: 1.2, delay: 0.42 },
  firelotus: { count: 5, damage: 0.5, posture: 9, knockback: 1, radius: 1.7, range: 15, petal: 1.05, interval: 0.1 },
  icelance: { count: 6, damage: 0.95, posture: 12, knockback: 1, radius: 1.5, step: 1.6, interval: 0.07 },
  stormcage: { count: 11, damage: 0.52, posture: 7, knockback: 0.6, radius: 1.8, range: 16, spread: 2.6, interval: 0.26 },
  fiveseal: { count: 5, damage: 0.82, posture: 14, knockback: 1.5, radius: 2.5, range: 15, interval: 0.3 },
  hellfire: { count: 12, damage: 0.32, posture: 4, knockback: 0.1, radius: 4, range: 14, interval: 0.42 },
  foxswarm: { count: 6, damage: 0.72, posture: 7, knockback: 0.8, range: 18, speed: 13, life: 2.8 },
  revival: { count: 8, damage: 0.36, posture: 6, knockback: 1, radius: 3.4, heal: 0.03, interval: 0.5 },
  azuredragon: { count: 9, damage: 0.95, posture: 12, knockback: 4, radius: 2, step: 1.5, interval: 0.08 },
  phoenix: { count: 8, damage: 0.5, posture: 6, knockback: 0.8, range: 18, speed: 14, life: 2.6, finale: 2.8, radius: 3.4 },
  corpsebomb: { count: 4, damage: 1.55, posture: 20, knockback: 5, radius: 2.4, range: 15, fuse: 0.75 },
  skywheel: { count: 5, damage: 0.62, posture: 8, knockback: 0.6, radius: 1.9, reach: 9, time: 0.5 },
  flashcut: { count: 3, damage: 1.1, posture: 12, knockback: 1.5, reach: 8.5, width: 1.7, delay: 0.3, interval: 0.07 },
  swordtide: { count: 3, damage: 1.65, posture: 13, knockback: 3, reach: 9, cone: 1.05, interval: 0.32, blades: 9 },
  lionroar: { count: 1, damage: 1.6, posture: 46, knockback: 9, reach: 8, cone: 0.95, delay: 0.26 },
  skyfall: { count: 1, damage: 3.4, posture: 36, knockback: 6, radius: 3.2, range: 13, delay: 0.42 },
  fistrain: { count: 10, damage: 0.48, posture: 7, knockback: 0.4, radius: 2, reach: 1.9, interval: 0.075, last: 3 },
  chainbolt: { count: 7, damage: 0.62, posture: 7, knockback: 0.5, range: 14, hop: 8, interval: 0.09 },
  tornado: { count: 9, damage: 0.42, posture: 5, knockback: 0, radius: 2.6, step: 1.05, interval: 0.24, pull: 5 },
  meteors: { count: 10, damage: 0.55, posture: 8, knockback: 3, radius: 2.1, range: 16, spread: 3.6, interval: 0.16 },
  thornbind: { count: 3, damage: 0.75, posture: 9, knockback: 0, range: 14, targets: 5, interval: 0.4 },
  moonwell: { count: 9, damage: 0.36, posture: 5, knockback: 0.4, radius: 3.6, heal: 0.022, mp: 0.03, interval: 0.55 },
  beasttide: { count: 3, damage: 1.7, posture: 15, knockback: 4, reach: 12, width: 2.6, interval: 0.34 },
} as const satisfies Record<PathArtId, { count: number; damage: number; posture: number; knockback: number; [k: string]: number }>;
/** Nhát thứ ba của liên hoàn mang dấu ấn đường tu, mở ở cấp này. */
export const FINISH = { level: 5, damage: 0.55, posture: 10 } as const;
/** Luyện chiêu: mỗi cấp tu luyện được một điểm ngộ tính. Từ trọng n lên n+1 tốn n điểm. */
export const MASTERY = { max: 5, power: 0.1, haste: 0.04, forget: 100 } as const;
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

export const WAVE = { damage: 2.3, posture: 22, speed: 21, life: 0.95, radius: 1.5, knockback: 4 } as const;
export const DASH = { distance: 7.2, time: 0.2, damage: 1.1, posture: 12, iframes: 0.32, width: 1.25 } as const;
export const SWORDS = {
  count: 12, show: 36, orbitTime: 1.25, fallTime: 0.24, interval: 0.085, impactRadius: 2.1,
  damage: 0.85, posture: 7, searchRadius: 15, scatter: 1.5,
} as const;

/** Thần thông. slow: hệ số tốc độ của địch nằm trong vùng. */
export const ART = {
  talisman: { count: 4, speed: 15, life: 2.2, radius: 1.7, damage: 0.8, posture: 9, knockback: 2, turn: 7, range: 18 },
  thunder: { count: 5, delay: 0.32, interval: 0.13, radius: 1.8, damage: 0.8, posture: 12, knockback: 1, range: 16 },
  array: { radius: 4.2, time: 3.4, tick: 0.4, damage: 0.3, posture: 5, slow: 0.45, burst: 1.9, burstPosture: 30, swords: 18, range: 14 },
  fly: { speed: 11.5, boost: 15, height: 2.1, min: 1, max: 6, climb: 5, drain: 2.4, combatDrain: 8 },
  dharma: { time: 11, scale: 3, back: 1.4, damage: 0.95, posture: 12, radius: 2.7, reach: 2.6, knockback: 4 },
  palm: { delay: 0.95, radius: 4.8, damage: 5.4, posture: 70, knockback: 7, range: 15 },
  domain: { time: 7, radius: 11, slow: 0.32, interval: 0.22, damage: 0.5, posture: 5 },
  rain: { time: 3, interval: 0.17, radius: 1.7, damage: 0.28, posture: 5, knockback: 0.4, range: 16, spread: 1.5 },
  crane: { count: 3, time: 14, damage: 1.5, posture: 18, knockback: 2, speed: 17 },
  claw: { range: 10, reach: 1.7, delay: 0.26, pull: 0.22, radius: 2.4, damage: 2.2, posture: 22, knockback: 0.2, drain: 0.35 },
  souls: { count: 12, damage: 0.5, posture: 5, knockback: 0.5, range: 18, speed: 11, life: 3.4, leech: 0.12 },
} as const;
export const ART_IDS: ArtId[] = ['talisman', 'thunder', 'array', 'fly', 'dharma', 'palm', 'domain', 'rain', 'crane', 'claw', 'souls', ...(Object.keys(PATH_ART) as PathArtId[])];
/** Bốn ô chiêu, phím 1 đến 4. Ngự kiếm có phím riêng nên không chiếm ô. */
export const CARRY = 4;
export type SlotArt = Exclude<ArtId, 'fly'>;
/** Chiêu trong từng ô, ô trống là null. */
export type Loadout = (SlotArt | null)[];
/** Đọc bốn ô chiêu. Chưa từng chọn thì xếp những chiêu học trước; phần dư sau ô thứ tư lấp vào ô trống. */
export function carryList(skills: readonly SkillId[], raw?: unknown): Loadout {
  const own = ART_IDS.filter((id): id is SlotArt => id !== 'fly' && skills.includes(id)), list: unknown[] = Array.isArray(raw) ? raw : own, out: Loadout = [], seen = new Set<unknown>();
  const take = (v: unknown): SlotArt | null => { if (!own.includes(v as SlotArt) || seen.has(v)) return null; seen.add(v); return v as SlotArt; };
  for (let i = 0; i < CARRY; i++) out.push(take(list[i]));
  for (const v of list.slice(CARRY)) { const i = out.indexOf(null); if (i < 0) break; out[i] = take(v); }
  return out;
}

export const PLAYER_COMBO: AttackDef[] = [
  atk({ id: 'combo1', clip: 'slash1', windup: 0.12, active: 0.13, recovery: 0.24, damage: 1, posture: 9, lunge: 1.1, hitStop: 0.045, bladeRadius: 0.42 }),
  atk({ id: 'combo2', clip: 'slash2', windup: 0.11, active: 0.13, recovery: 0.26, damage: 1.1, posture: 10, lunge: 1.1, hitStop: 0.05, bladeRadius: 0.42 }),
  atk({ id: 'combo3', clip: 'slash3', windup: 0.2, active: 0.12, recovery: 0.36, damage: 1.9, posture: 20, lunge: 1.9, hitStop: 0.1, knockback: 5, bladeRadius: 0.48 }),
];
/** Liên hoàn theo binh khí. Nhát đầu mang mã combo1, combo1_cung... nên chỗ khác chỉ cần xét phần đầu của mã. */
export const ARMS_COMBO = Object.fromEntries(ARMS_IDS.map((id) => { const a = ARMS[id]; return [id, id === 'kiem' ? PLAYER_COMBO : PLAYER_COMBO.map((d, i): AttackDef => ({ ...d, id: `${d.id}_${id}`, clip: a.clips[i], damage: d.damage * a.damage, posture: d.posture * a.posture, lunge: Math.max(0, d.lunge + a.lunge), bladeRadius: d.bladeRadius + a.width, ...(a.shots ? { projectile: a.shots[i] } : {}) }))]; })) as Record<ArmsId, AttackDef[]>;
/** Mật lệnh nhập ở Thiết Lập (phím K): đầy Linh Thạch. */
export const CHEAT = { code: 'begamob1', stones: 999999 };
export interface MoveDef { id: MoveId; name: string; input: string; skill: SkillId; mp: number; cooldown: number; desc: string }
/** Biến chiêu. Mở khóa theo tuyệt kỹ gốc; hồi chiêu riêng nên có thể nối liền nhau. */
export const MOVES: Record<MoveId, MoveDef> = {
  waveFwd: { id: 'waveFwd', name: 'Phá Sơn Kiếm', input: 'Tiến + Q', skill: 'wave', mp: 14, cooldown: 3, desc: 'Lao vút tới, một kiếm đâm phá thế rất mạnh.' },
  waveBack: { id: 'waveBack', name: 'Hồi Long Trảm', input: 'Lùi + Q', skill: 'wave', mp: 18, cooldown: 3.5, desc: 'Lộn ngược né đòn, giữa không trung tung ba đạo kiếm khí.' },
  waveSide: { id: 'waveSide', name: 'Toàn Phong Trảm', input: 'Trái / Phải + Q', skill: 'wave', mp: 14, cooldown: 3, desc: 'Lướt ngang, xoay kiếm quét trọn vòng quanh thân.' },
  dashBack: { id: 'dashBack', name: 'Kim Thiền Thoát Xác', input: 'Lùi + E', skill: 'dash', mp: 14, cooldown: 4, desc: 'Rút lui để lại tàn ảnh, tàn ảnh nổ tung sau nửa giây.' },
  comboWave: { id: 'comboWave', name: 'Khai Thiên Trảm', input: 'Chuột trái, Chuột trái, Q', skill: 'wave', mp: 22, cooldown: 5, desc: 'Kết liên hoàn bằng một đạo kiếm khí khổng lồ.' },
  airStrike: { id: 'airStrike', name: 'Lạc Nhạn Kích', input: 'Nhảy, Chuột trái', skill: 'combo', mp: 0, cooldown: 1, desc: 'Từ trên không cắm kiếm xuống, chấn động quanh điểm rơi.' },
  dodgeStrike: { id: 'dodgeStrike', name: 'Hồi Thân Kiếm', input: 'Né, Chuột trái', skill: 'combo', mp: 0, cooldown: 0.8, desc: 'Vừa né xong lập tức đâm trả.' },
  counter: { id: 'counter', name: 'Phản Kiếm', input: 'Đỡ trúng, Chuột trái', skill: 'combo', mp: 0, cooldown: 0.5, desc: 'Vừa đỡ hoặc gạt được đòn, chém trả một nhát rất nặng.' },
  swordShield: { id: 'swordShield', name: 'Kiếm Liên Hộ Thân', input: 'Lùi + R', skill: 'swords', mp: 26, cooldown: 13, desc: 'Mười linh kiếm xoay quanh thân, chém địch áp sát và chặn ám khí.' },
  swordLance: { id: 'swordLance', name: 'Nhất Kiếm Khai Sơn', input: 'Trái / Phải + R', skill: 'swords', mp: 32, cooldown: 10, desc: 'Hợp vạn kiếm làm một, cự kiếm từ trời bổ xuống mục tiêu.' },
  airWave: { id: 'airWave', name: 'Thiên Ngoại Phi Tiên', input: 'Nhảy, Q', skill: 'wave', mp: 18, cooldown: 5, desc: 'Từ trên không phóng sáu linh kiếm nối nhau xuống địch.' },
  dodgeWave: { id: 'dodgeWave', name: 'Ảnh Kiếm Truy Hồn', input: 'Né, Q', skill: 'wave', mp: 16, cooldown: 4, desc: 'Vừa né vừa để lại ba bóng kiếm tự đuổi theo địch.' },
  comboThunder: { id: 'comboThunder', name: 'Lôi Đình Trảm', input: 'Chuột trái, Chuột trái, Cửu Thiên Dẫn Lôi', skill: 'thunder', mp: 22, cooldown: 6, desc: 'Kiếm dẫn thiên lôi, sét chạy thẳng một đường trước mặt.' },
};
/** Phản kích: cửa sổ mở sau khi đỡ hoặc gạt trúng, giây. */
export const COUNTER = { block: 0.6, parry: 0.9, /** Chém rơi ám khí: tầm trước mũi kiếm. */ cut: 1.25 };
export const MOVE_IDS = Object.keys(MOVES) as MoveId[];
export const MOVE = {
  backflip: { time: 0.46, distance: 4.4, iframes: 0.34, release: 0.2, hop: 5.2 },
  crescents: { count: 3, spread: 0.6, damage: 1.15, posture: 12, speed: 20, life: 0.85, radius: 1.15, knockback: 3 },
  retreat: { time: 0.26, distance: 5.4, iframes: 0.3, fuse: 0.5, radius: 3, damage: 2.1, posture: 26, knockback: 6 },
  sideStep: { time: 0.24, distance: 2.1 },
  heaven: { cast: 0.62, release: 0.3, damage: 3.5, posture: 42, speed: 24, life: 1, radius: 2.4, knockback: 8 },
  plunge: { minHeight: 0.55, rise: 3.2, gravity: 3.4, radius: 2.7, damage: 1.7, posture: 24, knockback: 5 },
  swordShield: { time: 5.5, swords: 10, radius: 1.9, tick: 0.45, damage: 0.4, posture: 5, knockback: 1.5 },
  swordLance: { cast: 0.62, release: 0.36, fall: 0.26, radius: 3, damage: 3.3, posture: 46, knockback: 7, range: 14 },
  airWave: { count: 6, first: 0.1, interval: 0.07, damage: 0.55, posture: 6, range: 15, cast: 0.5 },
  dodgeWave: { count: 3, damage: 0.75, posture: 8, range: 14 },
  comboThunder: { count: 5, step: 1.7, interval: 0.07, first: 0.22, radius: 1.5, damage: 0.95, posture: 12, knockback: 3, cast: 0.6 },
  /** Số nhát thường cần nối trước khi Q hóa Khai Thiên Trảm. */
  comboNeed: 2,
} as const;
/** Hủy chiêu: nhảy, né, đỡ, tuyệt kỹ cắt được phần chuẩn bị và phần thu chiêu; đang vung thì chỉ cắt được khi đã trúng. */
export const CANCEL = { moveAfter: 0.3, comboHold: 1.15, attackDrift: 0.34 } as const;

export const PLAYER_EXECUTE: AttackDef = atk({
  id: 'execute', clip: 'execute', windup: 0.3, active: 0.12, recovery: 0.45, damage: COMBAT.executeDamage, posture: 0, lunge: 0.6, hitStop: 0.2, knockback: 7, bladeRadius: 0.6,
});

export const MOVE_ATTACKS = {
  waveFwd: atk({ id: 'waveFwd', clip: 'thrust', windup: 0.17, active: 0.2, recovery: 0.3, damage: 2.7, posture: 38, lunge: 5.6, hitStop: 0.1, knockback: 6, bladeRadius: 0.6 }),
  waveSide: atk({ id: 'waveSide', clip: 'spin', windup: 0.13, active: 0.3, recovery: 0.26, damage: 1.9, posture: 24, lunge: 0, hitStop: 0.06, knockback: 5, bladeRadius: 1.15 }),
  airStrike: atk({ id: 'airStrike', clip: 'plunge', windup: 0.12, active: 0.6, recovery: 0.26, damage: 1, posture: 10, lunge: 1.6, hitStop: 0.03, knockback: 1, bladeRadius: 0.5 }),
  dodgeStrike: atk({ id: 'dodgeStrike', clip: 'thrust', windup: 0.1, active: 0.14, recovery: 0.26, damage: 1.5, posture: 18, lunge: 4.2, hitStop: 0.07, knockback: 3, bladeRadius: 0.5 }),
  counter: atk({ id: 'counter', clip: 'slash3', windup: 0.09, active: 0.16, recovery: 0.28, damage: 2.1, posture: 32, lunge: 2.6, hitStop: 0.1, knockback: 4.5, bladeRadius: 0.75 }),
} satisfies Partial<Record<MoveId, AttackDef>>;
/** Tiến + Q và Ngang + Q của ba binh khí cận chiến còn lại, đuôi mã là tên binh khí. */
export const ARMS_STRIKES: Partial<Record<ArmsId, Record<'waveFwd' | 'waveSide', AttackDef>>> = {
  thuong: {
    waveFwd: atk({ id: 'waveFwd_thuong', clip: 'thrust', windup: 0.2, active: 0.22, recovery: 0.32, damage: 2.6, posture: 32, lunge: 4.4, hitStop: 0.09, knockback: 7, bladeRadius: 0.7 }),
    waveSide: atk({ id: 'waveSide_thuong', clip: 'spin', windup: 0.16, active: 0.36, recovery: 0.28, damage: 1.9, posture: 24, lunge: 0, hitStop: 0.05, knockback: 7, bladeRadius: 1.35 }),
  },
  trong: {
    waveFwd: atk({ id: 'waveFwd_trong', clip: 'chop', windup: 0.32, active: 0.16, recovery: 0.4, damage: 3.5, posture: 58, lunge: 3.4, hitStop: 0.14, knockback: 8, bladeRadius: 0.85 }),
    waveSide: atk({ id: 'waveSide_trong', clip: 'spin', windup: 0.22, active: 0.42, recovery: 0.34, damage: 2.5, posture: 38, lunge: 0, hitStop: 0.08, knockback: 7, bladeRadius: 1.5 }),
  },
  song: {
    waveFwd: atk({ id: 'waveFwd_song', clip: 'doubleStab', windup: 0.1, active: 0.2, recovery: 0.2, damage: 2.3, posture: 22, lunge: 6, hitStop: 0.06, knockback: 3, bladeRadius: 0.6 }),
    waveSide: atk({ id: 'waveSide_song', clip: 'spin', windup: 0.08, active: 0.24, recovery: 0.18, damage: 1.6, posture: 16, lunge: 0, hitStop: 0.04, knockback: 3, bladeRadius: 1.05 }),
  },
};
/** Cơ chế và ba chiêu Q E R riêng của từng binh khí, xử lý ở combat/ArmsArts.ts. Trường kiếm dùng WAVE, DASH, SWORDS. */
export const ARMS_ART = {
  kiem: { stacks: 3, boost: 1.5 },
  thuong: {
    tip: 1.3, hug: 0.85, /** Khoảng hở tới mép địch: ngoài mốc này là mũi thương, trong mốc kia là bị áp sát. */ far: 1.15, near: 0.75,
    flurry: { count: 7, first: 0.14, interval: 0.062, reach: 5.2, width: 0.5, fan: 0.62, damage: 0.19, posture: 4, knockback: 1 },
    charge: { distance: 8.4, time: 0.3, iframes: 0.3, width: 1.5, damage: 1.35, posture: 18, knockback: 5 },
    plant: { delay: 0.42, rings: 3, step: 1.75, interval: 0.14, damage: 2.9, posture: 24, knockback: 6 },
    lance: { reach: 8, width: 0.8, damage: 2.3, posture: 24, knockback: 5 }, heaven: { reach: 12, width: 1.5, damage: 3.5, posture: 42, knockback: 8 },
  },
  trong: {
    reduce: 0.2, charge: { distance: 7, time: 0.42, width: 1.7, damage: 1.5, posture: 34, knockback: 7, reduce: 0.7 },
    leap: { delay: 0.5, range: 12, outer: 5, inner: 2.4, damage: 3, core: 3.6, posture: 40, knockback: 8 }, quake: { radius: 3.4, damage: 2.3, posture: 34, knockback: 7 },
  },
  song: {
    stack: 0.05, max: 5, hold: 1.8, back: 1.25, blink: { range: 11, delay: 0.08, damage: 1.3, posture: 12, knockback: 1, iframes: 0.32 },
    dance: { hits: 8, first: 0.12, interval: 0.105, range: 7.5, damage: 0.85, last: 2.4, posture: 7, knockback: 0.5 }, side: 3.4,
  },
  cung: {
    draw: { time: 0.75, gain: 1.6, from: 0.18, speed: 41, radius: 0.62 },
    hop: { distance: 5.4, time: 0.42, rise: 4.4, iframes: 0.26, first: 0.09, interval: 0.09, count: 3, damage: 0.68, posture: 7 },
    rain: { range: 15, radius: 4.2, first: 0.5, interval: 0.17, count: 17, damage: 0.36, posture: 4 },
    chain: { count: 5, first: 0.12, interval: 0.065, damage: 0.6, posture: 7 }, side: { count: 3, damage: 0.78, posture: 8 },
  },
  truong: {
    marks: 3, hold: 5, burst: { radius: 2.3, damage: 0.55, posture: 10, knockback: 2 },
    blink: { distance: 7.4, iframes: 0.3, fuse: 0.5, radius: 2.9, damage: 1.8, posture: 18, knockback: 6 },
    taiji: { range: 14, radius: 4.6, first: 0.4, interval: 0.19, count: 8, pull: 6, tick: 0.28, damage: 4, posture: 44, knockback: 6 },
    pillars: { count: 5, first: 0.16, interval: 0.07, step: 1.7, radius: 1.45, damage: 0.95, posture: 11, knockback: 2 }, side: { count: 4, damage: 0.55, posture: 6 },
  },
  phi: {
    keep: 8, life: 11, pick: 1.35, refund: 0.55, mp: 2.5,
    dash: { distance: 4.8, time: 0.24, iframes: 0.26, damage: 1, posture: 9, radius: 0.75, speed: 18, life: 0.48 },
    recall: { count: 12, first: 0.34, interval: 0.028, speed: 25, damage: 0.6, posture: 5, radius: 0.55 },
    needle: { count: 3, gap: 0.55, damage: 1.05, posture: 11 }, ring: { count: 13, damage: 0.55, posture: 6 },
  },
} as const;
/** Tên chiêu theo binh khí đang cầm. */
export const artText = (a: ArmsDef, id: SkillId): { name: string; desc: string } => armsArt(a, id) ?? SKILLS[id];
export const moveText = (a: ArmsDef, id: MoveId): { name: string; desc: string } => a.moves[id] ?? MOVES[id];

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  bandit: {
    kind: 'bandit', name: 'Sơn Tặc', element: 'tho', hp: 125, posture: 66, postureRegen: 8, attack: 18,
    walk: 1.6, run: 3.9, radius: 0.42, height: 1.8, scale: 1, aggro: 13, preferred: 2.1, stones: 21, boss: false, flinch: 1,
    attacks: [
      atk({ id: 'bandit_chop', clip: 'chop', windup: 0.62, active: 0.14, recovery: 0.6, damage: 1, lunge: 1.2, range: 2.6, weight: 3 }),
      atk({ id: 'bandit_sweep', clip: 'sweep', windup: 0.55, active: 0.18, recovery: 0.55, damage: 0.9, lunge: 0.9, range: 2.5, weight: 2, next: 'bandit_chop2' }),
      atk({ id: 'bandit_chop2', clip: 'chop', windup: 0.4, active: 0.14, recovery: 0.75, damage: 1.1, lunge: 1.2, range: 0, weight: 0 }),
    ],
  },
  archer: {
    kind: 'archer', name: 'Cung Thủ Ám Khí', element: 'moc', hp: 80, posture: 42, postureRegen: 8, attack: 15,
    walk: 1.8, run: 3.6, radius: 0.4, height: 1.8, scale: 0.98, aggro: 19, preferred: 10, stones: 25, boss: false, flinch: 1,
    attacks: [
      atk({ id: 'archer_shot', clip: 'bowShot', windup: 0.95, active: 0.06, recovery: 0.6, posture: 12, lunge: 0, minRange: 3.2, range: 18, weight: 3, cooldown: 1.9,
        projectile: { type: 'dart', speed: 24, life: 1.2, count: 1, spread: 0, radius: 0.28 } }),
      atk({ id: 'archer_fan', clip: 'bowShot', windup: 1.1, active: 0.06, recovery: 0.8, damage: 0.8, posture: 10, lunge: 0, minRange: 3.2, range: 13, weight: 2, cooldown: 2.6,
        projectile: { type: 'dart', speed: 20, life: 1.2, count: 3, spread: 0.5, radius: 0.28 } }),
      atk({ id: 'archer_kick', clip: 'stab', windup: 0.45, active: 0.12, recovery: 0.6, damage: 0.7, lunge: 0.8, range: 2.4, weight: 2, knockback: 5, cooldown: 2 }),
    ],
  },
  assassin: {
    kind: 'assassin', name: 'Sát Thủ Ảnh Vệ', element: 'thuy', hp: 105, posture: 52, postureRegen: 9, attack: 21,
    walk: 2.6, run: 5.4, radius: 0.38, height: 1.75, scale: 0.97, aggro: 16, preferred: 2, stones: 35, boss: false, flinch: 1,
    attacks: [
      atk({ id: 'assassin_double', clip: 'doubleStab', windup: 0.5, active: 0.22, recovery: 0.6, damage: 1, lunge: 1.6, range: 2.7, weight: 3 }),
      atk({ id: 'assassin_ambush', clip: 'thrust', kind: 'danger', windup: 0.72, active: 0.18, recovery: 0.9, damage: 1.7, lunge: 3.6, minRange: 2, range: 5, weight: 1, cooldown: 3.5 }),
    ],
  },
  ironPalm: {
    kind: 'ironPalm', name: 'Thiết Chưởng Hộ Pháp', title: 'Kẻ Trấn Giữ Cổ Tự', element: 'kim', hp: 2100, posture: 230, postureRegen: 9, attack: 31,
    walk: 1.9, run: 4, radius: 0.72, height: 2.4, scale: 1.34, aggro: 17, preferred: 2.6, stones: 230, boss: true, flinch: 0,
    attacks: [
      atk({ id: 'palm_left', clip: 'palmLeft', windup: 0.6, active: 0.16, recovery: 0.4, damage: 0.85, posture: 24, lunge: 1.5, range: 3.4, weight: 3, bladeRadius: 0.62, next: 'palm_right' }),
      atk({ id: 'palm_right', clip: 'palmRight', kind: 'heavy', windup: 0.55, active: 0.16, recovery: 0.8, damage: 1.2, posture: 32, lunge: 1.8, range: 0, weight: 0, bladeRadius: 0.62, knockback: 6, hitStop: 0.09 }),
      atk({ id: 'palm_break', clip: 'palmRight', kind: 'heavy', windup: 0.95, active: 0.18, recovery: 1, damage: 1.5, posture: 42, lunge: 3.4, minRange: 2, range: 5.5, weight: 2, bladeRadius: 0.7, knockback: 9, hitStop: 0.12, cooldown: 2 }),
      atk({ id: 'palm_slam', clip: 'slam', kind: 'danger', windup: 1.05, active: 0.12, recovery: 1.15, damage: 1.6, posture: 40, lunge: 0, range: 4, weight: 2, knockback: 8, hitStop: 0.12, cooldown: 4, aoe: { radius: 4.6, forward: 0.8 } }),
      atk({ id: 'palm_leap', clip: 'leapSlam', kind: 'heavy', windup: 0.95, active: 0.12, recovery: 1, damage: 1.3, posture: 36, lunge: 7, minRange: 5, range: 11, weight: 3, knockback: 7, hitStop: 0.1, cooldown: 4, aoe: { radius: 3.4, forward: 0 } }),
    ],
  },
  bloodSwordLord: {
    kind: 'bloodSwordLord', name: 'Huyết Ma Kiếm Tôn', title: 'Ma Đầu Đỉnh Hoa Sơn', element: 'hoa', hp: 6400, posture: 300, postureRegen: 11, attack: 33,
    walk: 2.4, run: 5.8, radius: 0.46, height: 2.05, scale: 1.12, aggro: 60, preferred: 2.6, stones: 500, boss: true, flinch: 0,
    attacks: [
      atk({ id: 'lord_s1', clip: 'slash1', windup: 0.42, active: 0.13, recovery: 0.14, damage: 0.8, lunge: 1.9, range: 3.4, weight: 4, next: 'lord_s2', cooldown: 1.1 }),
      atk({ id: 'lord_s2', clip: 'slash2', windup: 0.26, active: 0.13, recovery: 0.16, damage: 0.8, lunge: 1.7, range: 0, weight: 0, next: 'lord_s3' }),
      atk({ id: 'lord_s3', clip: 'slash3', windup: 0.44, active: 0.13, recovery: 0.8, damage: 1.25, posture: 26, lunge: 2.4, range: 0, weight: 0, knockback: 5, hitStop: 0.09 }),
      atk({ id: 'lord_spin', clip: 'spin', windup: 0.55, active: 0.34, recovery: 0.7, damage: 1, posture: 24, lunge: 2.2, range: 3.8, weight: 2, cooldown: 1.5 }),
      atk({ id: 'lord_wave', clip: 'waveCast', windup: 0.6, active: 0.08, recovery: 0.55, damage: 0.95, posture: 20, lunge: 0, minRange: 5, range: 20, weight: 4, cooldown: 1.7,
        projectile: { type: 'crescent', speed: 17, life: 1.4, count: 1, spread: 0, radius: 1.15 } }),
      atk({ id: 'lord_thrust', clip: 'thrust', kind: 'danger', windup: 0.85, active: 0.2, recovery: 0.95, damage: 1.7, posture: 40, lunge: 8, minRange: 3.5, range: 10, weight: 3, knockback: 7, hitStop: 0.12, cooldown: 3.2 }),
    ],
  },
  bloodClone: {
    kind: 'bloodClone', name: 'Huyết Ảnh Phân Thân', element: 'hoa', hp: 110, posture: 30, postureRegen: 4, attack: 18,
    walk: 2.2, run: 4.6, radius: 0.42, height: 2, scale: 1.08, aggro: 60, preferred: 2.6, stones: 3, boss: false, flinch: 1,
    attacks: [
      atk({ id: 'clone_slash', clip: 'slash1', windup: 0.7, active: 0.14, recovery: 0.9, damage: 0.9, lunge: 1.6, range: 3.1, weight: 3, cooldown: 2.4 }),
      atk({ id: 'clone_chop', clip: 'slash3', windup: 0.8, active: 0.14, recovery: 1, damage: 1, lunge: 2.2, range: 3.6, weight: 2, cooldown: 2.6 }),
    ],
  },
  // ── Chỉ có ở bí cảnh. Thứ tự là số hiệu trong gói tin, đừng chèn vào giữa ──
  swordsman: {
    kind: 'swordsman', name: 'Tà Kiếm Tu', element: 'hoa', hp: 130, posture: 60, postureRegen: 9, attack: 20,
    walk: 2.2, run: 4.8, radius: 0.42, height: 1.9, scale: 1, aggro: 16, preferred: 2.4, stones: 32, boss: false, flinch: 1,
    attacks: [
      atk({ id: 'sm_s1', clip: 'slash1', windup: 0.5, active: 0.13, recovery: 0.2, damage: 0.8, lunge: 1.5, range: 3, weight: 3, next: 'sm_s2' }),
      atk({ id: 'sm_s2', clip: 'slash2', windup: 0.4, active: 0.13, recovery: 0.75, damage: 0.95, lunge: 1.4, range: 0, weight: 0 }),
      atk({ id: 'sm_wave', clip: 'waveCast', windup: 0.8, active: 0.08, recovery: 0.7, damage: 0.85, posture: 14, lunge: 0, minRange: 4.5, range: 14, weight: 2, cooldown: 3,
        projectile: { type: 'crescent', speed: 14, life: 1.1, count: 1, spread: 0, radius: 0.9 } }),
    ],
  },
  monk: {
    kind: 'monk', name: 'Đồng Giáp Vệ', element: 'kim', hp: 210, posture: 96, postureRegen: 8, attack: 22,
    walk: 1.6, run: 3.4, radius: 0.55, height: 1.95, scale: 1.02, aggro: 14, preferred: 2.3, stones: 40, boss: false, flinch: 0.45,
    attacks: [
      atk({ id: 'monk_palm', clip: 'palmLeft', windup: 0.6, active: 0.16, recovery: 0.65, damage: 0.95, posture: 20, lunge: 1.4, range: 2.9, weight: 3, bladeRadius: 0.5 }),
      atk({ id: 'monk_break', clip: 'palmRight', kind: 'heavy', windup: 0.9, active: 0.16, recovery: 0.95, damage: 1.35, posture: 34, lunge: 2.4, range: 4, weight: 2, bladeRadius: 0.55, knockback: 6, cooldown: 2.6 }),
      atk({ id: 'monk_slam', clip: 'slam', kind: 'danger', windup: 1.05, active: 0.12, recovery: 1.1, damage: 1.4, posture: 30, lunge: 0, range: 3, weight: 1, knockback: 6, cooldown: 5, aoe: { radius: 3, forward: 0.6 } }),
    ],
  },
  iceQueen: {
    kind: 'iceQueen', name: 'Huyền Băng Tiên Cơ', title: 'Chủ Nhân Hàn Động', element: 'thuy', hp: 2300, posture: 210, postureRegen: 10, attack: 29,
    walk: 2.2, run: 5, radius: 0.46, height: 2, scale: 1.12, aggro: 40, preferred: 5.5, stones: 240, boss: true, flinch: 0,
    attacks: [
      atk({ id: 'ice_s1', clip: 'slash1', windup: 0.46, active: 0.13, recovery: 0.18, damage: 0.75, lunge: 1.8, range: 3.4, weight: 3, next: 'ice_s2' }),
      atk({ id: 'ice_s2', clip: 'spin', windup: 0.42, active: 0.3, recovery: 0.8, damage: 0.95, posture: 22, lunge: 1.6, range: 0, weight: 0 }),
      atk({ id: 'ice_fan', clip: 'waveCast', windup: 0.72, active: 0.08, recovery: 0.6, damage: 0.8, posture: 16, lunge: 0, minRange: 4, range: 20, weight: 4, cooldown: 1.8, projectile: { type: 'crescent', speed: 15, life: 1.4, count: 3, spread: 0.7, radius: 0.95 } }),
      atk({ id: 'ice_storm', clip: 'summon', windup: 0.95, active: 0.1, recovery: 0.8, damage: 0, posture: 0, lunge: 0, range: 24, weight: 2, cooldown: 7, storm: { count: 6, radius: 1.8, spread: 4.5, delay: 0.95, damage: 0.8 } }),
    ],
    rage: { cry: 'Vạn Lý Băng Phong', speed: 1.12, attacks: [
      atk({ id: 'ice_nova', clip: 'slam', kind: 'danger', windup: 1.05, active: 0.12, recovery: 1.05, damage: 1.5, posture: 36, lunge: 0, range: 5, weight: 4, knockback: 7, cooldown: 4, aoe: { radius: 5, forward: 0 } }),
      atk({ id: 'ice_storm2', clip: 'summon', windup: 0.95, active: 0.1, recovery: 0.7, damage: 0, posture: 0, lunge: 0, range: 26, weight: 3, cooldown: 7, storm: { count: 11, radius: 1.8, spread: 6.5, delay: 0.95, damage: 0.8 } }),
    ] },
  },
  shadowKing: {
    kind: 'shadowKing', name: 'Vô Ảnh Quỷ Vương', title: 'Lâu Chủ Ám Ảnh Lâu', element: 'thuy', hp: 1900, posture: 190, postureRegen: 11, attack: 30,
    walk: 2.8, run: 6.2, radius: 0.46, height: 2.1, scale: 1.2, aggro: 40, preferred: 2.2, stones: 240, boss: true, flinch: 0,
    attacks: [
      atk({ id: 'shade_double', clip: 'doubleStab', windup: 0.46, active: 0.22, recovery: 0.42, damage: 0.85, lunge: 2.2, range: 3.2, weight: 4, next: 'shade_spin' }),
      atk({ id: 'shade_spin', clip: 'spin', windup: 0.42, active: 0.3, recovery: 0.75, damage: 0.9, posture: 20, lunge: 1.8, range: 0, weight: 0 }),
      atk({ id: 'shade_ambush', clip: 'thrust', kind: 'danger', windup: 0.78, active: 0.2, recovery: 0.9, damage: 1.6, posture: 34, lunge: 7.5, minRange: 3, range: 10, weight: 4, knockback: 5, cooldown: 2.8 }),
      atk({ id: 'shade_darts', clip: 'stab', windup: 0.62, active: 0.08, recovery: 0.6, damage: 0.6, posture: 9, lunge: 0, minRange: 4, range: 16, weight: 3, cooldown: 2.2, projectile: { type: 'dart', speed: 21, life: 1.1, count: 5, spread: 0.9, radius: 0.26 } }),
    ],
    rage: { cry: 'Vạn Ảnh Phân Thân', speed: 1.2, attacks: [
      atk({ id: 'shade_ring', clip: 'spin', windup: 0.85, active: 0.1, recovery: 0.7, damage: 0.6, posture: 9, lunge: 0, range: 14, weight: 3, cooldown: 4, projectile: { type: 'dart', speed: 13, life: 1.5, count: 14, spread: 5.83, radius: 0.26 } }),
    ] },
  },
  arrowSage: {
    kind: 'arrowSage', name: 'Xạ Nhật Tiên Cô', title: 'Nhất Tiễn Định Sơn Hà', element: 'moc', hp: 1700, posture: 170, postureRegen: 9, attack: 27,
    walk: 2.2, run: 4.8, radius: 0.46, height: 2.1, scale: 1.18, aggro: 40, preferred: 9, stones: 230, boss: true, flinch: 0,
    attacks: [
      atk({ id: 'sage_shot', clip: 'bowShot', windup: 0.72, active: 0.06, recovery: 0.42, damage: 1.1, posture: 16, lunge: 0, minRange: 3, range: 24, weight: 4, cooldown: 0.9, projectile: { type: 'dart', speed: 28, life: 1.2, count: 1, spread: 0, radius: 0.34 } }),
      atk({ id: 'sage_fan', clip: 'bowShot', windup: 0.9, active: 0.06, recovery: 0.6, damage: 0.7, posture: 10, lunge: 0, minRange: 3, range: 18, weight: 3, cooldown: 1.8, projectile: { type: 'dart', speed: 21, life: 1.2, count: 7, spread: 1.15, radius: 0.28 } }),
      atk({ id: 'sage_kick', clip: 'stab', windup: 0.45, active: 0.12, recovery: 0.5, damage: 0.8, posture: 18, lunge: 1.2, range: 2.8, weight: 4, knockback: 9, cooldown: 1.6 }),
      atk({ id: 'sage_rain', clip: 'summon', windup: 0.9, active: 0.1, recovery: 0.7, damage: 0, posture: 0, lunge: 0, range: 26, weight: 2, cooldown: 7, storm: { count: 9, radius: 1.5, spread: 5, delay: 0.9, damage: 0.7 } }),
    ],
    rage: { cry: 'Cửu Dương Tề Lạc', speed: 1.15, attacks: [
      atk({ id: 'sage_volley', clip: 'bowShot', windup: 0.66, active: 0.06, recovery: 0.16, damage: 0.8, posture: 12, lunge: 0, minRange: 3, range: 24, weight: 5, cooldown: 1.6, next: 'sage_volley2', projectile: { type: 'dart', speed: 26, life: 1.2, count: 3, spread: 0.32, radius: 0.3 } }),
      atk({ id: 'sage_volley2', clip: 'bowShot', windup: 0.42, active: 0.06, recovery: 0.6, damage: 0.8, posture: 12, lunge: 0, range: 0, weight: 0, projectile: { type: 'dart', speed: 26, life: 1.2, count: 3, spread: 0.32, radius: 0.3 } }),
    ] },
  },
  earthSage: {
    kind: 'earthSage', name: 'Địa Long Tôn Giả', title: 'Kẻ Ngủ Dưới Lòng Núi', element: 'tho', hp: 2700, posture: 260, postureRegen: 8, attack: 32,
    walk: 1.7, run: 3.6, radius: 0.76, height: 2.6, scale: 1.44, aggro: 40, preferred: 2.8, stones: 260, boss: true, flinch: 0,
    attacks: [
      atk({ id: 'earth_left', clip: 'palmLeft', kind: 'heavy', windup: 0.7, active: 0.16, recovery: 0.5, damage: 1, posture: 28, lunge: 1.6, range: 3.6, weight: 3, bladeRadius: 0.7, knockback: 5, next: 'earth_slam' }),
      atk({ id: 'earth_slam', clip: 'slam', kind: 'danger', windup: 0.95, active: 0.12, recovery: 1.1, damage: 1.5, posture: 38, lunge: 0, range: 4.4, weight: 2, knockback: 8, hitStop: 0.12, cooldown: 3.6, aoe: { radius: 4.8, forward: 0.6 } }),
      atk({ id: 'earth_leap', clip: 'leapSlam', kind: 'heavy', windup: 0.95, active: 0.12, recovery: 1, damage: 1.3, posture: 34, lunge: 8, minRange: 5, range: 13, weight: 4, knockback: 7, cooldown: 3.4, aoe: { radius: 3.6, forward: 0 } }),
      atk({ id: 'earth_quake', clip: 'slam', windup: 0.9, active: 0.1, recovery: 0.8, damage: 0, posture: 0, lunge: 0, range: 22, weight: 2, cooldown: 7, storm: { count: 7, radius: 2.1, spread: 5.5, delay: 1, damage: 0.8 } }),
    ],
    rage: { cry: 'Long Mạch Thức Tỉnh', speed: 1.15, attacks: [
      atk({ id: 'earth_wave', clip: 'sweep', windup: 0.72, active: 0.08, recovery: 0.7, damage: 0.95, posture: 22, lunge: 0, minRange: 3.5, range: 18, weight: 4, cooldown: 2, projectile: { type: 'crescent', speed: 15, life: 1.3, count: 3, spread: 0.9, radius: 1.2 } }),
    ] },
  },
  // Phản diện của mười màn sau Hoa Sơn, nối vào cuối vì gói tin đánh số theo thứ tự
  ...VILLAINS,
};

/** Đòn chỉ dùng ở Phase 2 của Huyết Ma Kiếm Tôn. */
export const LORD_PHASE2: AttackDef[] = [
  atk({ id: 'lord_waves', clip: 'waveCast', windup: 0.66, active: 0.08, recovery: 0.55, damage: 0.85, posture: 18, lunge: 0, minRange: 4, range: 22, weight: 4, cooldown: 1.6,
    projectile: { type: 'crescent', speed: 18, life: 1.4, count: 3, spread: 0.85, radius: 1.1 } }),
  atk({ id: 'lord_leap', clip: 'leapSlam', kind: 'danger', windup: 1, active: 0.12, recovery: 1.05, damage: 1.8, posture: 40, lunge: 8.5, minRange: 3, range: 13, weight: 3, knockback: 9, hitStop: 0.14, cooldown: 3.4, aoe: { radius: 4.4, forward: 0 } }),
  atk({ id: 'lord_rain', clip: 'summon', windup: 1, active: 0.1, recovery: 0.9, damage: 0, posture: 0, lunge: 0, minRange: 0, range: 24, weight: 2, cooldown: 9 }),
];
export const LORD = {
  phase2At: 0.5, transitionTime: 3.4, speedMul: 1.14, cloneCount: 2, cloneCooldown: 19,
  rainCount: 9, rainDelay: 1, rainRadius: 1.9, rainDamage: 0.8,
} as const;

export const STONES = { magnet: 5.5, pickup: 0.9, life: 90 } as const;
