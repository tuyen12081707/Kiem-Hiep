import type { ArtId, AttackDef, Element, EnemyDef, EnemyKind, MoveId, SkillId, UpgradeId } from './types';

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
export const CYCLE = { hp: 0.7, attack: 0.35, stones: 0.6 } as const;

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
  talisman: { id: 'talisman', name: 'Ngũ Hành Linh Phù', key: 'X', mp: 16, cooldown: 5, cost: 30, realm: 0,
    desc: 'Ném bốn lá phù tự tìm địch, nổ theo hệ kiếm ý đang dùng.' },
  thunder: { id: 'thunder', name: 'Cửu Thiên Dẫn Lôi', key: 'Z', mp: 26, cooldown: 8, cost: 55, realm: 1,
    desc: 'Kết ấn gọi năm đạo thiên lôi đánh xuống địch gần nhất.' },
  array: { id: 'array', name: 'Thanh Liên Kiếm Trận', key: 'B', mp: 38, cooldown: 16, cost: 90, realm: 2,
    desc: 'Dựng kiếm trận giam địch, linh kiếm xoáy liên tục rồi khép lại.' },
  fly: { id: 'fly', name: 'Ngự Kiếm Phi Hành', key: 'H', mp: 5, cooldown: 0.6, cost: 0, realm: 2,
    desc: 'Đạp kiếm bay. Giữ Space lên cao, giữ chuột phải hạ thấp, H hoặc ra kiếm để đáp. Hao nội lực dần.' },
  dharma: { id: 'dharma', name: 'Kim Thân Pháp Tướng', key: 'N', mp: 45, cooldown: 40, cost: 0, realm: 3,
    desc: 'Triệu pháp tướng khổng lồ sau lưng, mỗi nhát kiếm kèm một nhát chém trời giáng.' },
  palm: { id: 'palm', name: 'Phiên Thiên Chưởng', key: 'Y', mp: 55, cooldown: 22, cost: 0, realm: 4,
    desc: 'Bàn tay khổng lồ từ tầng mây ép xuống.' },
  domain: { id: 'domain', name: 'Hư Không Kiếm Vực', key: 'U', mp: 65, cooldown: 38, cost: 0, realm: 5,
    desc: 'Mở kiếm vực: địch bên trong chậm hẳn, kiếm từ hư không không ngừng đâm tới.' },
};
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
} as const;
export const ART_IDS: ArtId[] = ['talisman', 'thunder', 'array', 'fly', 'dharma', 'palm', 'domain'];

const atk = (a: Partial<AttackDef> & Pick<AttackDef, 'id' | 'clip' | 'windup' | 'active' | 'recovery'>): AttackDef => ({
  kind: 'normal', damage: 1, posture: 18, knockback: 2.5, hitStop: 0.05, bladeRadius: 0.32,
  lunge: 0.8, minRange: 0, range: 2.6, weight: 1, cooldown: 1.2, ...a,
});

export const PLAYER_COMBO: AttackDef[] = [
  atk({ id: 'combo1', clip: 'slash1', windup: 0.12, active: 0.13, recovery: 0.24, damage: 1, posture: 9, lunge: 1.1, hitStop: 0.045, bladeRadius: 0.42 }),
  atk({ id: 'combo2', clip: 'slash2', windup: 0.11, active: 0.13, recovery: 0.26, damage: 1.1, posture: 10, lunge: 1.1, hitStop: 0.05, bladeRadius: 0.42 }),
  atk({ id: 'combo3', clip: 'slash3', windup: 0.2, active: 0.12, recovery: 0.36, damage: 1.9, posture: 20, lunge: 1.9, hitStop: 0.1, knockback: 5, bladeRadius: 0.48 }),
];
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
  dodgeStrike: { id: 'dodgeStrike', name: 'Hồi Mã Thương', input: 'Né, Chuột trái', skill: 'combo', mp: 0, cooldown: 0.8, desc: 'Vừa né xong lập tức đâm trả.' },
  swordShield: { id: 'swordShield', name: 'Kiếm Liên Hộ Thân', input: 'Lùi + R', skill: 'swords', mp: 26, cooldown: 13, desc: 'Mười linh kiếm xoay quanh thân, chém địch áp sát và chặn ám khí.' },
  swordLance: { id: 'swordLance', name: 'Nhất Kiếm Khai Sơn', input: 'Trái / Phải + R', skill: 'swords', mp: 32, cooldown: 10, desc: 'Hợp vạn kiếm làm một, cự kiếm từ trời bổ xuống mục tiêu.' },
  airWave: { id: 'airWave', name: 'Thiên Ngoại Phi Tiên', input: 'Nhảy, Q', skill: 'wave', mp: 18, cooldown: 5, desc: 'Từ trên không phóng sáu linh kiếm nối nhau xuống địch.' },
  dodgeWave: { id: 'dodgeWave', name: 'Ảnh Kiếm Truy Hồn', input: 'Né, Q', skill: 'wave', mp: 16, cooldown: 4, desc: 'Vừa né vừa để lại ba bóng kiếm tự đuổi theo địch.' },
  comboThunder: { id: 'comboThunder', name: 'Lôi Đình Trảm', input: 'Chuột trái, Chuột trái, Z', skill: 'thunder', mp: 22, cooldown: 6, desc: 'Kiếm dẫn thiên lôi, sét chạy thẳng một đường trước mặt.' },
};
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
} satisfies Partial<Record<MoveId, AttackDef>>;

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
