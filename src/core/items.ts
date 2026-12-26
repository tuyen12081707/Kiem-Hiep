import type { Mods } from './build';
import type { Element } from './types';

/** Trang bị, nguyên liệu, đan phương, linh thú, pháp bảo. Chỉ gồm bảng số và hàm thuần, luật dùng chúng nằm ở hero.ts. */

// ───────────── Trang bị ─────────────
export type Slot = 'vu' | 'bao' | 'quan' | 'hai' | 'ngoc' | 'gioi';
type Stat = Exclude<keyof Mods, 'potions' | 'steady' | 'swordHeart' | 'spirits'>;
export const SLOTS: Record<Slot, { name: string; stat: Stat; base: number; names: [string, string, string, string, string] }> = {
  vu: { name: 'Vũ khí', stat: 'attack', base: 0.04, names: ['Thanh Cương Kiếm', 'Lưu Vân Kiếm', 'Huyền Băng Kiếm', 'Tử Điện Kiếm', 'Thái Hư Kiếm'] },
  bao: { name: 'Đạo bào', stat: 'hp', base: 0.05, names: ['Vải Thô Bào', 'Vân Văn Bào', 'Huyền Giao Bào', 'Tử Tiêu Bào', 'Cửu Thiên Tiên Bào'] },
  quan: { name: 'Phát quan', stat: 'skill', base: 0.04, names: ['Mộc Trâm', 'Bạch Ngọc Quan', 'Huyền Quang Quan', 'Thất Tinh Quan', 'Thái Cực Quan'] },
  hai: { name: 'Vân hài', stat: 'move', base: 0.012, names: ['Thảo Hài', 'Khinh Vân Hài', 'Truy Phong Hài', 'Lăng Không Hài', 'Súc Địa Hài'] },
  ngoc: { name: 'Ngọc bội', stat: 'regen', base: 0.06, names: ['Thanh Ngọc Bội', 'Tụ Linh Bội', 'Huyền Nguyệt Bội', 'Long Văn Bội', 'Hỗn Nguyên Bội'] },
  gioi: { name: 'Linh giới', stat: 'crit', base: 0.015, names: ['Đồng Giới', 'Ngân Tinh Giới', 'Huyền Sát Giới', 'Phá Quân Giới', 'Vạn Tượng Giới'] },
};
export const SLOT_IDS = Object.keys(SLOTS) as Slot[];
export const TIERS = [
  { name: 'Phàm phẩm', mul: 1, css: '#cfc8b8' }, { name: 'Linh phẩm', mul: 1.25, css: '#7fe0a0' }, { name: 'Huyền phẩm', mul: 1.55, css: '#7db8ff' },
  { name: 'Địa phẩm', mul: 1.9, css: '#cf9bff' }, { name: 'Thiên phẩm', mul: 2.3, css: '#ffc65a' },
] as const;
/** aff: chỉ số phụ, số dòng bằng bậc phẩm. */
export interface Item { id: number; slot: Slot; tier: number; lv: number; plus: number; aff: [Stat, number][]; /** Ngọc đã khảm: loại và cấp. */ gems?: [GemId, number][] }
const AFFIXES: [Stat, number][] = [['attack', 0.015], ['hp', 0.02], ['skill', 0.015], ['mp', 0.03], ['regen', 0.03], ['crit', 0.008], ['critDmg', 0.04], ['haste', 0.008], ['reduce', 0.008], ['cooldown', 0.01], ['leech', 0.002], ['move', 0.006]];
export const GEAR = { bag: 30, maxPlus: 15, lvGrow: 0.16, /** Năm bậc đầu tăng nhanh, từ +6 mỗi bậc tăng một nửa. */ plusGrow: 0.12, soft: 5, softGrow: 0.06, rate: [1, 0.9, 0.75, 0.6, 0.45, 0.5, 0.45, 0.4, 0.36, 0.32, 0.3, 0.27, 0.24, 0.21, 0.18] } as const;
export const plusMul = (plus: number): number => 1 + GEAR.plusGrow * Math.min(plus, GEAR.soft) + GEAR.softGrow * Math.max(0, plus - GEAR.soft);

// ───────────── Ngọc khảm ─────────────
export type GemId = 'hong' | 'lam' | 'luc' | 'hoang' | 'tu';
/** Mỗi cấp ngọc cộng chừng này. Một món không khảm được hai viên cùng loại. */
export const GEMS: Record<GemId, { name: string; stat: Stat; per: number; css: string }> = {
  hong: { name: 'Hồng Ngọc', stat: 'attack', per: 0.012, css: '#ff6a6a' }, lam: { name: 'Lam Ngọc', stat: 'skill', per: 0.012, css: '#6ab4ff' }, luc: { name: 'Lục Ngọc', stat: 'hp', per: 0.018, css: '#6fe08a' },
  hoang: { name: 'Hoàng Ngọc', stat: 'critDmg', per: 0.03, css: '#ffd36a' }, tu: { name: 'Tử Ngọc', stat: 'reduce', per: 0.004, css: '#c08aff' },
};
export const GEM_IDS = Object.keys(GEMS) as GemId[];
/** step: cứ chừng này bậc cường hóa mở một lỗ. cut: giá mài một viên cấp 1. fuse: mấy viên cùng cấp gộp thành một viên cấp trên. */
export const GEM = { max: 5, step: 5, cut: { ngoc: 3, stones: 60 }, fuse: 3, fuseStones: 50, pry: 25 } as const;
export const sockets = (i: Pick<Item, 'plus'>): number => Math.floor(i.plus / GEM.step);
export const gemKey = (g: GemId, lv: number): string => `${g}${lv}`;
export const GEM_KEYS = GEM_IDS.flatMap((g) => Array.from({ length: GEM.max }, (_, i) => gemKey(g, i + 1)));

const grow = (i: Pick<Item, 'lv' | 'tier'>): number => (1 + GEAR.lvGrow * i.lv) * TIERS[i.tier].mul;
export const itemName = (i: Item): string => `${SLOTS[i.slot].names[i.tier]}${i.plus ? ` +${i.plus}` : ''}`;
export function itemMods(i: Item): Partial<Mods> {
  const s = SLOTS[i.slot], m: Partial<Mods> = { [s.stat]: s.base * grow(i) * plusMul(i.plus) };
  for (const [k, v] of i.aff) m[k] = (m[k] ?? 0) + v;
  for (const [g, lv] of i.gems ?? []) m[GEMS[g].stat] = (m[GEMS[g].stat] ?? 0) + GEMS[g].per * lv;
  return m;
}
/** Điểm để so hai món cùng ô. */
export const itemScore = (i: Item): number => Math.round(100 * grow(i) * plusMul(i.plus) + i.aff.length * 14 * (1 + GEAR.lvGrow * i.lv) + (i.gems ?? []).reduce((s, [, lv]) => s + 12 * lv, 0));
export function makeItem(id: number, slot: Slot, tier: number, lv: number, r: () => number): Item {
  const pool = AFFIXES.filter(([k]) => k !== SLOTS[slot].stat), aff: [Stat, number][] = [];
  for (let i = 0; i < tier; i++) { const [k, v] = pool.splice(Math.floor(r() * pool.length), 1)[0]; aff.push([k, Math.round(v * (1 + GEAR.lvGrow * lv) * (0.8 + r() * 0.4) * 1e4) / 1e4]); }
  return { id, slot, tier, lv, plus: 0, aff };
}
/** luck: 0 là quái thường, 1 là Boss, 2 là Boss cuối. */
export function rollTier(luck: number, r: () => number): number { const x = r() * (1 - luck * 0.28); return x < 0.02 ? 4 : x < 0.08 ? 3 : x < 0.24 ? 2 : x < 0.55 ? 1 : 0; }
export const STAT_NAMES: Record<Stat, string> = { hp: 'Sinh lực', mp: 'Nội lực', regen: 'Hồi nội lực', attack: 'Công lực', haste: 'Tốc độ ra đòn', move: 'Tốc độ chạy', skill: 'Uy lực chiêu', cooldown: 'Giảm hồi chiêu', crit: 'Chí mạng', critDmg: 'Sát thương chí mạng', leech: 'Hút máu', reflect: 'Phản đòn', reduce: 'Giảm sát thương', thunder: 'Dẫn sét', root: 'Uy lực linh căn', desperate: 'Lúc nguy kịch', feast: 'Hồi khi hạ địch' };
const pct = (v: number): string => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1).replace(/\.0$/, '')}%`;
export const modLines = (m: Partial<Mods>): string[] => (Object.keys(m) as (keyof Mods)[]).filter((k) => m[k] && k in STAT_NAMES).map((k) => `${STAT_NAMES[k as Stat]} ${pct(m[k] as number)}`);
export const forgeCost = (lv: number): { thiet: number; stones: number } => ({ thiet: 6, stones: 30 + 20 * lv });
export const temperCost = (i: Item): { thiet: number; stones: number; ngoc: number } => ({ thiet: 2 * (i.plus + 1), stones: Math.round(15 * (i.plus + 1) * (1 + i.tier * 0.4) * (1 + i.lv * 0.2)), ngoc: i.plus >= 3 ? i.plus - 2 : 0 });
export const salvage = (i: Item): { thiet: number; ngoc: number } => ({ thiet: 1 + i.tier + i.plus, ngoc: i.tier >= 3 ? 1 : 0 });

// ───────────── Nguyên liệu và đan ─────────────
export type MatId = 'thiet' | 'ngoc' | 'yeu' | 'thao' | 'sam' | 'lien';
export const MATS: Record<MatId, { name: string; desc: string; css: string }> = {
  thiet: { name: 'Huyền Thiết', desc: 'Rèn và cường hóa trang bị', css: '#a9b8c8' }, ngoc: { name: 'Linh Ngọc', desc: 'Cường hóa bậc cao, rơi từ Boss', css: '#7fe8d2' },
  yeu: { name: 'Yêu Đan', desc: 'Luyện đan, rơi từ địch', css: '#ff8f6a' }, thao: { name: 'Thanh Linh Thảo', desc: 'Rơi từ địch hoặc trồng', css: '#8fe07a' },
  sam: { name: 'Huyết Tinh Sâm', desc: 'Trồng ở linh điền, rơi từ Boss', css: '#ff9ab0' }, lien: { name: 'Băng Tâm Liên', desc: 'Trồng ở linh điền', css: '#bfe6ff' },
};
export const MAT_IDS = Object.keys(MATS) as MatId[];
export type Mats = Record<MatId, number>;
export type PillId = 'tuKhi' | 'cuongThe' | 'kimCang' | 'doKiep' | 'tayTuy';
export interface PillDef { name: string; desc: string; need: Partial<Mats>; realm: number; /** Còn tác dụng bao nhiêu giây. */ time?: number; mods?: Partial<Mods> }
export const PILLS: Record<PillId, PillDef> = {
  tuKhi: { name: 'Tụ Khí Đan', desc: 'Tăng ngay 15% tu vi của cảnh giới đang tu.', need: { thao: 3, yeu: 1 }, realm: 0 },
  cuongThe: { name: 'Cuồng Huyết Đan', desc: 'Công lực +12% trong 20 phút.', need: { thao: 2, yeu: 3 }, realm: 1, time: 1200, mods: { attack: 0.12 } },
  kimCang: { name: 'Kim Cang Đan', desc: 'Sinh lực +15%, giảm 5% sát thương trong 20 phút.', need: { thao: 2, sam: 1 }, realm: 1, time: 1200, mods: { hp: 0.15, reduce: 0.05 } },
  doKiep: { name: 'Độ Kiếp Đan', desc: 'Mỗi viên thêm 10% tỉ lệ vượt thiên kiếp, mang tối đa 3 viên.', need: { sam: 2, lien: 1 }, realm: 2 },
  tayTuy: { name: 'Tẩy Tủy Đan', desc: 'Tẩy linh căn một lần, không tốn Linh Thạch.', need: { lien: 2, ngoc: 1 }, realm: 1 },
};
export const PILL_IDS = Object.keys(PILLS) as PillId[];
/** Chất lượng canh lửa 0..1 ra bao nhiêu viên. Dưới mức đầu là hỏng lò. */
export const BREW = { waste: 0.25, fine: 0.6, best: 0.88, rounds: 3, max: 99 } as const;
export const brewYield = (q: number): number => (q < BREW.waste ? 0 : q < BREW.fine ? 1 : q < BREW.best ? 2 : 3);

// ───────────── Linh điền ─────────────
export type CropId = 'thao' | 'sam' | 'lien';
export const CROPS: Record<CropId, { cost: number; time: number; yield: number; realm: number }> = { thao: { cost: 4, time: 600, yield: 5, realm: 0 }, sam: { cost: 14, time: 3600, yield: 3, realm: 1 }, lien: { cost: 40, time: 14400, yield: 2, realm: 2 } };
export const CROP_IDS = Object.keys(CROPS) as CropId[];
/** at: lúc gieo. wet: số lần đã tưới. lost: phần bị trộm. */
export interface Plot { crop: CropId; at: number; wet: number; lost: number }
export const FARM = { start: 4, max: 8, /** Mỗi lần tưới bớt chừng này thời gian. */ water: 0.12, waters: 3, /** Phải đợi chừng này phần thời gian mới tưới tiếp. */ dry: 0.2, keep: 0.6, stealsPerDay: 3 } as const;
export const ripeAt = (p: Plot): number => p.at + CROPS[p.crop].time * 1000 * (1 - FARM.water * p.wet);
export const canWater = (p: Plot, now: number): boolean => p.wet < FARM.waters && now < ripeAt(p) && now >= p.at + CROPS[p.crop].time * 1000 * FARM.dry * p.wet;
/** Số cây trộm được nhiều nhất của một ô: chủ vườn luôn giữ ít nhất 60%. */
export const stealable = (p: Plot): number => Math.max(0, Math.floor(CROPS[p.crop].yield * (1 - FARM.keep)) - p.lost);

// ───────────── Động phủ ─────────────
export type RoomId = 'spring' | 'vein' | 'field';
export const ROOMS: Record<RoomId, { name: string; desc: string; max: number; cost: (lv: number) => number }> = {
  spring: { name: 'Linh Tuyền', desc: 'Mỗi tầng tu vi khi thiền và bế quan +15%.', max: 5, cost: (l) => 60 + 60 * l },
  vein: { name: 'Linh Mạch', desc: 'Mỗi tầng tự sinh 3 Linh Thạch mỗi giờ, chứa tối đa 12 giờ.', max: 5, cost: (l) => 80 + 70 * l },
  field: { name: 'Khai Khẩn', desc: 'Mỗi tầng thêm một ô linh điền.', max: 4, cost: (l) => 50 + 50 * l },
};
export const ROOM_IDS = Object.keys(ROOMS) as RoomId[];
export const VEIN = { perHour: 3, hours: 12 } as const;

// ───────────── Linh thú, pháp bảo ─────────────
export type PetId = 'ho' | 'loan';
export const PETS: Record<PetId, { name: string; element: Element; cost: number; realm: number; desc: string; css: string; every: number }> = {
  ho: { name: 'Linh Hồ', element: 'hoa', cost: 80, realm: 1, desc: 'Phun hồ hỏa vào địch gần nhất. Trông vườn: đuổi được một nửa số kẻ trộm.', css: '#ff9a5a', every: 3.2 },
  loan: { name: 'Thanh Loan', element: 'moc', cost: 120, realm: 2, desc: 'Bay vòng quanh chủ, cứ một lúc lại hồi máu. Mổ kẻ trộm: đuổi được một nửa.', css: '#6fe3c0', every: 7 },
};
export const PET_IDS = Object.keys(PETS) as PetId[];
export const PET = { maxLv: 10, damage: 0.4, grow: 0.12, heal: 0.03, healGrow: 0.004, guard: 0.5, feed: (lv: number): number => 15 + 12 * lv } as const;
export type RelicId = 'kinh' | 'tac' | 'an';
export const RELICS: Record<RelicId, { name: string; cost: number; realm: number; cooldown: number; mp: number; desc: string; css: string }> = {
  kinh: { name: 'Hộ Tâm Kính', cost: 40, realm: 0, cooldown: 24, mp: 8, desc: 'Dựng gương trong 6 giây, chặn trọn đòn kế tiếp.', css: '#ffe08a' },
  tac: { name: 'Phược Tiên Tác', cost: 60, realm: 1, cooldown: 18, mp: 14, desc: 'Trói mục tiêu 2 giây. Boss chỉ bị chậm lại.', css: '#ffb45c' },
  an: { name: 'Trấn Sơn Ấn', cost: 260, realm: 2, cooldown: 26, mp: 30, desc: 'Ấn khổng lồ rơi xuống, tổn thế rất mạnh.', css: '#c9a4ff' },
};
export const RELIC_IDS = Object.keys(RELICS) as RelicId[];
export const RELIC = { carry: 2, mirror: 6, bind: 2, bossSlow: 0.4, bossTime: 4, seal: { radius: 4, damage: 3, posture: 95, delay: 0.85, knockback: 5 } } as const;
