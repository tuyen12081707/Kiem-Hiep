import { makeRng } from './math';
import type { Element, SkillId } from './types';
import { ELEMENTS } from './balance';

/** Hướng phát triển nhân vật: đường tu, linh căn, thiên phú. Thuần dữ liệu và hàm thuần, có test trong tests/build.test.ts. */

/** Mọi trị số là phần cộng thêm, 0 nghĩa là không đổi. Ví dụ attack 0.1 là công +10%. */
export interface Mods {
  hp: number; mp: number; regen: number; attack: number; haste: number; move: number; skill: number;
  /** Bớt thời gian hồi chiêu. */ cooldown: number;
  crit: number; critDmg: number; leech: number; reflect: number; reduce: number;
  /** Cơ hội dẫn sét khi chém trúng. */ thunder: number;
  /** Số linh kiếm tự bay theo đánh địch. */ spirits: number;
  /** Thêm vào phần thưởng dùng đúng linh căn. */ root: number;
  /** Sát thương thêm khi máu dưới 30%. */ desperate: number;
  potions: number;
  /** Hồi máu và nội lực khi hạ địch. */ feast: number;
  /** Trên 0: đang ra đòn thì đòn thường không làm khựng. */ steady: number;
  /** Trên 0: chí mạng gọi thêm một linh kiếm. */ swordHeart: number;
}
const ZERO: Mods = { hp: 0, mp: 0, regen: 0, attack: 0, haste: 0, move: 0, skill: 0, cooldown: 0, crit: 0, critDmg: 0, leech: 0, reflect: 0, reduce: 0, thunder: 0, spirits: 0, root: 0, desperate: 0, potions: 0, feast: 0, steady: 0, swordHeart: 0 };
export const CRIT_BASE = 0.6;
export const ROOT_BONUS = [0.25, 0.18, 0.13, 0.1, 0.08] as const;
export const CHILL = { time: 1.6, slow: 0.6 } as const;
export const SPIRIT = { every: 2.4, damage: 0.32, range: 13 } as const;

export type PathId = 'kiem' | 'the' | 'phap' | 'linh';
export interface PathDef { name: string; seal: string; motto: [string, string]; desc: string; power: string; mods: Partial<Mods>; gift?: SkillId; outfit: number; regalia: number }
export const PATHS: Record<PathId, PathDef> = {
  kiem: { name: 'Kiếm Tu', seal: 'Kiếm', motto: ['Nhất kiếm phá vạn pháp', 'Vô trần tuyệt ảnh'], desc: 'Ra đòn nhanh, dễ chí mạng.', power: 'Kiếm Tâm: nhát chí mạng gọi một linh kiếm truy sát.', mods: { haste: 0.1, crit: 0.12, move: 0.04, hp: -0.05, swordHeart: 1 }, outfit: 6, regalia: 1 },
  the: { name: 'Thể Tu', seal: 'Thể', motto: ['Thân như kim cương', 'Vạn kiếp bất hoại'], desc: 'Máu dày, dội ngược sát thương.', power: 'Bất Động: đang ra đòn thì đòn thường không làm khựng.', mods: { hp: 0.18, reduce: 0.05, reflect: 0.2, attack: -0.08, steady: 1 }, outfit: 1, regalia: 2 },
  phap: { name: 'Pháp Tu', seal: 'Pháp', motto: ['Tâm động pháp tùy', 'Thiên địa nghe lệnh'], desc: 'Thần thông mạnh, hồi chiêu nhanh.', power: 'Biết sẵn Ngũ Hành Linh Phù.', mods: { skill: 0.22, mp: 0.25, cooldown: 0.12, attack: -0.08, hp: -0.07 }, gift: 'talisman', outfit: 5, regalia: 3 },
  linh: { name: 'Linh Tu', seal: 'Linh', motto: ['Vạn vật hữu linh', 'Kiếm linh hộ chủ'], desc: 'Linh kiếm tự bay theo đánh địch.', power: 'Kiếm Linh: một linh kiếm luôn theo sau.', mods: { spirits: 1, regen: 0.25, mp: 0.1, attack: -0.04 }, outfit: 2, regalia: 4 },
};
export const PATH_IDS = Object.keys(PATHS) as PathId[];

export type OddRoot = 'loi' | 'bang' | 'phong';
export interface Roots { els: Element[]; odd: OddRoot | null }
export const ODD_ROOTS: Record<OddRoot, { name: string; desc: string; css: string; mods: Partial<Mods> }> = {
  loi: { name: 'Lôi', desc: 'Chém trúng có 10% dẫn sét.', css: '#a9c4ff', mods: { thunder: 0.1 } },
  bang: { name: 'Băng', desc: 'Chém trúng làm địch chậm lại.', css: '#a8f0ff', mods: {} },
  phong: { name: 'Phong', desc: 'Chạy và ra đòn nhanh hơn.', css: '#c8ffd8', mods: { move: 0.08, haste: 0.05 } },
};
export const ODD_IDS = Object.keys(ODD_ROOTS) as OddRoot[];
const ROOT_NAMES = ['Thiên linh căn', 'Song linh căn', 'Tam linh căn', 'Tứ linh căn', 'Ngũ hành tạp căn'];
export const rootName = (r: Roots): string => (r.odd ? `Dị linh căn hệ ${ODD_ROOTS[r.odd].name}` : ROOT_NAMES[r.els.length - 1] ?? 'Phàm thể');
export function rollRoots(r: () => number): Roots {
  const pool = [...ELEMENTS], els: Element[] = [], x = r(), n = x < 0.18 ? 1 : x < 0.46 ? 2 : x < 0.74 ? 3 : x < 0.9 ? 4 : 5;
  const odd = r() < 0.15 ? ODD_IDS[Math.floor(r() * 3) % 3] : null;
  // Dị linh căn đi kèm đúng một hệ
  for (let i = 0; i < (odd ? 1 : n); i++) els.push(pool.splice(Math.floor(r() * pool.length) % pool.length, 1)[0]);
  return { els: ELEMENTS.filter((e) => els.includes(e)), odd };
}
/** Càng ít hệ thì càng tinh thuần: đánh đúng hệ mạnh hơn, đổi lại ít hệ được thưởng. Dị linh căn nhường bớt vì đã có năng lực riêng. */
export const rootBonus = (r: Roots, e: Element, extra = 0): number => (r.els.includes(e) ? ROOT_BONUS[r.odd ? 2 : r.els.length - 1] + extra : 0);

export type Rank = 'phàm' | 'linh' | 'tiên';
export interface TalentDef { name: string; desc: string; rank: Rank; mods: Partial<Mods> }
export const TALENTS = {
  kiemTam: { name: 'Kiếm Tâm Thông Minh', desc: 'Công lực +10%.', rank: 'phàm', mods: { attack: 0.1 } },
  thietCot: { name: 'Đồng Bì Thiết Cốt', desc: 'Sinh lực +14%.', rank: 'phàm', mods: { hp: 0.14 } },
  linhHai: { name: 'Linh Hải Vô Nhai', desc: 'Nội lực +20%, hồi nội lực +12%.', rank: 'phàm', mods: { mp: 0.2, regen: 0.12 } },
  tatPhong: { name: 'Tật Phong Bộ', desc: 'Chạy nhanh hơn 8%, ra đòn nhanh hơn 4%.', rank: 'phàm', mods: { move: 0.08, haste: 0.04 } },
  hoThe: { name: 'Cương Khí Hộ Thân', desc: 'Giảm 7% sát thương nhận vào.', rank: 'phàm', mods: { reduce: 0.07 } },
  danDao: { name: 'Tửu Trung Tiên', desc: 'Mang thêm một bình linh tửu.', rank: 'phàm', mods: { potions: 1 } },
  daoPhap: { name: 'Vạn Pháp Quy Tông', desc: 'Uy lực tuyệt kỹ +12%.', rank: 'phàm', mods: { skill: 0.12 } },
  satY: { name: 'Sát Ý Ngưng Hình', desc: 'Tỉ lệ chí mạng +10%.', rank: 'linh', mods: { crit: 0.1 } },
  phaQuan: { name: 'Phá Quân', desc: 'Chí mạng +5%, sát thương chí mạng +40%.', rank: 'linh', mods: { crit: 0.05, critDmg: 0.4 } },
  huyetAm: { name: 'Huyết Ẩm', desc: 'Chém trúng hồi máu bằng 3% sát thương.', rank: 'linh', mods: { leech: 0.03 } },
  phanChan: { name: 'Phản Chấn', desc: 'Dội lại 20% sát thương phải nhận.', rank: 'linh', mods: { reflect: 0.2 } },
  ketAn: { name: 'Thần Tốc Kết Ấn', desc: 'Chiêu hồi nhanh hơn 9%.', rank: 'linh', mods: { cooldown: 0.09 } },
  cuongChien: { name: 'Lấy Chiến Dưỡng Chiến', desc: 'Hạ địch hồi 6% máu và nội lực.', rank: 'linh', mods: { feast: 0.06 } },
  nguHanh: { name: 'Ngũ Hành Đồng Tâm', desc: 'Đánh đúng linh căn mạnh thêm 8%.', rank: 'linh', mods: { root: 0.08 } },
  hoChu: { name: 'Kiếm Linh Hộ Chủ', desc: 'Thêm một linh kiếm tự đánh địch.', rank: 'tiên', mods: { spirits: 1 } },
  loiThe: { name: 'Dẫn Lôi Nhập Thể', desc: 'Chém trúng có thêm 10% dẫn sét.', rank: 'tiên', mods: { thunder: 0.1 } },
  nghichThien: { name: 'Nghịch Thiên Cải Mệnh', desc: 'Máu dưới 30% thì sát thương +35%.', rank: 'tiên', mods: { desperate: 0.35 } },
  batDong: { name: 'Bất Động Như Sơn', desc: 'Sinh lực +8%, đang ra đòn không bị đòn thường làm khựng.', rank: 'tiên', mods: { hp: 0.08, steady: 1 } },
} satisfies Record<string, TalentDef>;
export type TalentId = keyof typeof TALENTS;
export const TALENT_IDS = Object.keys(TALENTS) as TalentId[];
/** Ba thẻ của lần ngộ đạo thứ taken.length. Suy ra từ seed nên tải lại trang không đổi được thẻ. */
export function talentOffer(seed: number, taken: readonly TalentId[]): TalentId[] {
  const r = makeRng(seed + taken.length * 7919 + 1), pool = TALENT_IDS.filter((t) => !taken.includes(t)), out: TalentId[] = [];
  const weight = (t: TalentId): number => ({ 'phàm': 5, linh: 3, 'tiên': 1 + taken.length * 0.3 })[TALENTS[t].rank as Rank];
  while (out.length < 3 && pool.length) {
    let x = r() * pool.reduce((s, t) => s + weight(t), 0), i = 0;
    while (i < pool.length - 1 && (x -= weight(pool[i])) > 0) i++;
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

export interface Build { path: PathId | null; roots: Roots; talents: TalentId[]; seed: number; /** Độ Kiếp Đan đang mang. */ pills: number; name: string }
export const newBuild = (): Build => ({ path: null, roots: { els: [], odd: null }, talents: [], seed: 1, pills: 0, name: '' });
export function buildMods(b: Pick<Build, 'path' | 'roots' | 'talents'>): Mods {
  const m = { ...ZERO }, add = (p: Partial<Mods>): void => { for (const k of Object.keys(p) as (keyof Mods)[]) m[k] += p[k] ?? 0; };
  if (b.path) add(PATHS[b.path].mods);
  if (b.roots.odd) add(ODD_ROOTS[b.roots.odd].mods);
  for (const t of b.talents) add(TALENTS[t].mods);
  m.reduce = Math.min(0.4, m.reduce); m.cooldown = Math.min(0.4, m.cooldown);
  return m;
}
/** Sáu trục của biểu đồ, 0..1, tính từ chính các chỉ số trên. */
export const RADAR = ['Công kích', 'Tốc độ', 'Bạo kích', 'Thần thông', 'Linh lực', 'Phòng thủ'] as const;
export function radar(m: Mods): number[] {
  const k = (v: number): number => Math.max(0.12, Math.min(1, v));
  return [k(0.55 + m.attack * 2.2 + m.crit * 0.9 + m.spirits * 0.12), k(0.45 + m.haste * 3 + m.move * 2.5), k(0.25 + m.crit * 4.5 + m.critDmg * 0.3), k(0.45 + m.skill * 1.6 + m.cooldown * 1.3), k(0.4 + m.mp * 0.7 + m.regen * 0.9 + m.spirits * 0.22), k(0.48 + m.hp * 1.4 + m.reduce * 2 + m.reflect * 0.5)];
}

/** Độ kiếp: tỉ lệ thành công bắt đầu từ base, tránh hết lôi thì lên 100%. */
export const TRIAL = { base: 0.5, pill: 0.1, maxPills: 3, hit: 0.1, lose: 0.5, pillCost: 60 } as const;
export const trialRate = (total: number, dodged: number, hits: number, pills: number): number => Math.max(0.05, Math.min(1, TRIAL.base + pills * TRIAL.pill + (dodged / total) * (1 - TRIAL.base) - hits * TRIAL.hit));

const SURNAMES = ['Lục', 'Mộ', 'Tiêu', 'Bạch', 'Diệp', 'Cố', 'Tạ', 'Lâm', 'Thẩm', 'Tần', 'Vân', 'Ôn'];
const GIVEN = { m: ['Trường Phong', 'Vô Trần', 'Thanh Huyền', 'Kinh Vũ', 'Hàn Sơn', 'Dạ Lan', 'Tử Mặc', 'Vân Chu'], f: ['Nhược Tuyết', 'Thanh Ca', 'Linh Yên', 'Vãn Nguyệt', 'Tố Tâm', 'Hồng Lăng', 'Tĩnh Hương', 'Sơ Ảnh'] };
export const randomName = (sex: 'm' | 'f', r: () => number = Math.random): string => `${SURNAMES[Math.floor(r() * SURNAMES.length)]} ${GIVEN[sex][Math.floor(r() * GIVEN[sex].length)]}`;
/** Tên chỉ gồm chữ, số, khoảng trắng nên chèn vào giao diện luôn an toàn. */
export const cleanName = (s: unknown): string => (typeof s === 'string' ? s.normalize('NFC').replace(/[^\p{L}\p{N} ]/gu, '').replace(/ +/g, ' ').trim().slice(0, 18) : '');

/** Đọc từ bản lưu: hỏng phần nào thì bỏ phần đó. Bản lưu cũ chưa chọn đường tu thì mọi chỉ số giữ nguyên như trước. */
export function parseBuild(d: Record<string, unknown>, realm: number): Build {
  const b = newBuild(), r = (d.roots ?? {}) as Record<string, unknown>;
  if (PATH_IDS.includes(d.path as PathId)) b.path = d.path as PathId;
  if (Array.isArray(r.els)) b.roots.els = ELEMENTS.filter((e) => (r.els as unknown[]).includes(e));
  if (b.roots.els.length && ODD_IDS.includes(r.odd as OddRoot)) { b.roots.odd = r.odd as OddRoot; b.roots.els.length = 1; }
  if (Array.isArray(d.talents)) b.talents = [...new Set(d.talents as unknown[])].filter((t): t is TalentId => TALENT_IDS.includes(t as TalentId)).slice(0, realm);
  if (typeof d.seed === 'number' && Number.isFinite(d.seed)) b.seed = Math.floor(Math.abs(d.seed)) % 1e6 || 1;
  if (typeof d.pills === 'number' && Number.isFinite(d.pills)) b.pills = Math.max(0, Math.min(TRIAL.maxPills, Math.floor(d.pills)));
  b.name = cleanName(d.name);
  return b;
}
