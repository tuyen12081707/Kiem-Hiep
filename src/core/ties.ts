import type { Mods } from './build';
import { BEAST, isLand, LANDS, type LandId } from './war';

/**
 * Tông môn, đạo lữ, sư đồ. Máy chủ giữ mọi quan hệ; sổ của mỗi người chỉ mang một bản chép (Ties) để tính chỉ số.
 * Trình duyệt sửa bản chép này cũng vô ích: lần gửi sau máy chủ trả lại bản thật.
 */
export type Role = 'chu' | 'lao' | 'de';
export const ROLES: Record<Role, string> = { chu: 'Tông chủ', lao: 'Trưởng lão', de: 'Đệ tử' };
export interface Bond { id: string; name: string }
export type SectArtId = 'kiem' | 'son' | 'phap' | 'linh';
export interface Ties {
  sect: (Bond & { role: Role; lv: number; /** Cấp Trấn Tông Thần Thú. */ beast?: number; /** Linh địa tông môn đang giữ. */ lands?: LandId[] }) | null;
  /** Cống hiến còn dư để đổi kỹ năng. */ merit: number;
  /** Cống hiến vừa kiếm, chờ máy chủ ghi vào tông môn. */ fresh: number;
  /** Tầng kỹ năng tông môn, rời tông môn thì ngủ yên. */ arts: Partial<Record<SectArtId, number>>;
  /** n: thân mật. */ mate: (Bond & { n: number }) | null;
  master: Bond | null; pupils: Bond[]; /** Số đồ đệ đã xuất sư. */ raised: number;
  /** Đếm trong ngày: đá đã góp, lượt thưởng dạy đồ đệ, lượt song tu. */ day: number; gave: number; paid: number; duo: number; /** Điểm nuôi Thần Thú trong ngày. */ fed: number;
  /** Mốc rời tông môn, chia tay đạo lữ. */ left: number; apart: number;
}
export const newTies = (): Ties => ({ sect: null, merit: 0, fresh: 0, arts: {}, mate: null, master: null, pupils: [], raised: 0, day: 0, gave: 0, paid: 0, duo: 0, fed: 0, left: 0, apart: 0 });

const HOUR = 3600_000;
export const SECT = {
  realm: 1, cost: 300, nameMin: 2, nameMax: 16, noteMax: 120,
  /** Quỹ cần để lên cấp kế. */ lift: [1500, 4000, 9000, 18000] as readonly number[], maxLv: 5,
  seats: (lv: number): number => 10 + 5 * (lv - 1), elders: 3, asks: 20,
  /** Mỗi ngày góp nhiều nhất chừng này đá. Mười đá đổi một cống hiến. */ giveDay: 500, giveStep: 100, rate: 10,
  /** Cống hiến từ việc làm trong ngày; mỗi điểm thêm chừng này vào quỹ. */ clear: 6, clearPoor: 1, daily: 2, chest: 5, fund: 5,
  /** Rời tông môn thì chờ mới vào nơi khác. */ wait: 12 * HOUR,
  /** Tông chủ vắng quá lâu thì người góp nhiều nhất lên thay. */ idle: 14 * 24 * HOUR,
  chat: 50, chatEvery: 2000, poll: 10_000, list: 30, max: 400,
} as const;
/** Giá một tầng kỹ năng, tính bằng cống hiến. Tầng không vượt được cấp tông môn. */
export const artCost = (rank: number): number => 20 + 30 * rank;
export const SECT_ARTS: Record<SectArtId, { name: string; desc: string; mods: Partial<Mods>; /** Thêm tu vi khi thiền và bế quan. */ tu?: number }> = {
  kiem: { name: 'Trấn Phái Kiếm Quyết', desc: 'Mỗi tầng: công lực +2%.', mods: { attack: 0.02 } },
  son: { name: 'Hộ Sơn Công', desc: 'Mỗi tầng: sinh lực +3%.', mods: { hp: 0.03 } },
  phap: { name: 'Tông Môn Tâm Pháp', desc: 'Mỗi tầng: uy lực tuyệt kỹ +2%.', mods: { skill: 0.02 } },
  linh: { name: 'Tụ Linh Trận', desc: 'Mỗi tầng: tu vi từ thiền và bế quan +4%.', mods: {}, tu: 0.04 },
};
export const SECT_ART_IDS = Object.keys(SECT_ARTS) as SectArtId[];

export const MATE = {
  realm: 1, need: 60, /** Mỗi lần cùng dẹp bí cảnh. */ clear: 10, clearsDay: 4, max: 999,
  /** Chia tay thì chờ mới kết đạo lữ lại. */ wait: 24 * HOUR,
  /** Song tu: mỗi ngày mấy lượt, mỗi lượt bao nhiêu phần tu vi cảnh giới, thêm bao nhiêu thân mật. */ duoDay: 2, duoTu: 0.05, duoFond: 10, /** Lời gọi vào Song Tu Cảnh còn hiệu lực bao lâu. */ callLife: 10 * 60_000,
  /** Trong Song Tu Cảnh, đứng gần nhau chừng này mét thì mạnh hơn. */ near: 8, power: 0.25,
} as const;
/** Bậc thân mật của đạo lữ và phần tu vi thêm khi thiền, bế quan. */
export const FOND: readonly { at: number; name: string; tu: number }[] = [{ at: 0, name: 'Sơ giao', tu: 0.05 }, { at: 120, name: 'Tri kỷ', tu: 0.07 }, { at: 260, name: 'Đồng tâm', tu: 0.09 }, { at: 500, name: 'Thần tiên quyến lữ', tu: 0.12 }];
export const fondOf = (n: number): (typeof FOND)[number] => [...FOND].reverse().find((f) => n >= f.at) ?? FOND[0];

export const MASTER = {
  /** Cảnh giới tối thiểu của sư phụ, và phải hơn đồ đệ mấy cảnh giới. */ realm: 2, above: 2, pupils: 3,
  /** Đồ đệ tới cảnh giới này thì xuất sư. */ grad: 4,
  tu: 0.1, /** Lần đầu trong ngày sư đồ cùng dẹp bí cảnh. */ lessonTu: 0.04, lessonStones: 25,
  /** Đồ đệ đột phá: sư phụ được đá theo cảnh giới, mỗi ngày nhiều nhất mấy lần. */ rise: 40, risesDay: 3, gradMaster: 150, gradPupil: 100, gradMerit: 30,
} as const;

/** Chỉ số cộng thêm từ tông môn. */
export function tieMods(t: Ties): Partial<Mods>[] { const times = (m: Partial<Mods>, n: number): Partial<Mods> => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v * n])); return t.sect ? [...(t.sect.beast ? [times(BEAST.mods, t.sect.beast)] : []), ...(t.sect.lands ?? []).map((l) => LANDS[l].mods), ...SECT_ART_IDS.flatMap((id) => { const n = t.arts[id] ?? 0; return n ? [times(SECT_ARTS[id].mods, n)] : []; })] : []; }
/** Phần tu vi thêm khi thiền và bế quan. */
export const tieTu = (t: Ties): number => (t.sect ? (t.arts.linh ?? 0) * (SECT_ARTS.linh.tu ?? 0) + (t.sect.lands ?? []).reduce((s, l) => s + (LANDS[l].tu ?? 0), 0) : 0) + (t.mate ? fondOf(t.mate.n).tu : 0) + (t.master ? MASTER.tu : 0);
/** Sang ngày mới thì các số đếm trong ngày về không. */
export const tieDay = (t: Ties, now: number): void => { const d = Math.floor(now / 86400_000); if (t.day !== d) Object.assign(t, { day: d, gave: 0, paid: 0, duo: 0, fed: 0 }); };
/** Vì sao chưa thành sư đồ được, null là được. */
export const teachBlock = (master: number, pupil: number): string | null => (pupil >= MASTER.grad ? 'Đã đủ sức tự lập, không cần bái sư nữa' : master < MASTER.realm || master < pupil + MASTER.above ? `Sư phụ phải từ Kết Đan và hơn đồ đệ ${MASTER.above} cảnh giới` : null);

export const isHeroId = (s: unknown): s is string => typeof s === 'string' && /^t[0-9a-f]{16}$/.test(s);
export const isSectId = (s: unknown): s is string => typeof s === 'string' && /^s[0-9a-f]{12}$/.test(s);

// ───────────── Đọc an toàn ─────────────
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const int = (v: unknown, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : lo);
const clean = (v: unknown): string => (typeof v === 'string' ? v.replace(/[^\p{L}\p{N} ]/gu, '').slice(0, 18) : '');
const bond = (v: unknown, ok: (s: unknown) => s is string = isHeroId): Bond | null => { const d = rec(v); return ok(d.id) ? { id: d.id, name: clean(d.name) } : null; };
export function parseTies(raw: unknown): Ties {
  const d = rec(raw), t = newTies(), s = bond(d.sect, isSectId), sr = rec(d.sect), m = bond(d.mate), arts = rec(d.arts);
  if (s) t.sect = { ...s, role: sr.role === 'chu' || sr.role === 'lao' ? sr.role : 'de', lv: int(sr.lv, 1, SECT.maxLv), ...(int(sr.beast, 0, BEAST.max) ? { beast: int(sr.beast, 0, BEAST.max) } : {}), ...(Array.isArray(sr.lands) && sr.lands.some(isLand) ? { lands: [...new Set(sr.lands.filter(isLand))] } : {}) };
  if (m) t.mate = { ...m, n: int(rec(d.mate).n, 0, MATE.max) };
  t.master = bond(d.master);
  t.pupils = (Array.isArray(d.pupils) ? d.pupils : []).flatMap((p) => bond(p) ?? []).slice(0, MASTER.pupils);
  for (const id of SECT_ART_IDS) { const n = int(arts[id], 0, SECT.maxLv); if (n) t.arts[id] = n; }
  t.merit = int(d.merit, 0, 1e6); t.fresh = int(d.fresh, 0, 1e6); t.raised = int(d.raised, 0, 9999); t.day = int(d.day, 0, 1e6); t.gave = int(d.gave, 0, 1e6); t.paid = int(d.paid, 0, 99); t.duo = int(d.duo, 0, 99); t.fed = int(d.fed, 0, 1e4); t.left = int(d.left, 0, 1e14); t.apart = int(d.apart, 0, 1e14);
  return t;
}

// ───────────── Những gì máy chủ trả về cho bảng quan hệ ─────────────
export type AskKind = 'sect' | 'mate' | 'pupil' | 'master';
/** Lời ngỏ đang chờ mình trả lời. pupil: họ muốn làm đồ đệ của mình. master: họ muốn nhận mình làm đồ đệ. */
export interface Ask { k: AskKind; from: string; name: string; realm: number; at: number; sect?: Bond }
export interface Member { id: string; name: string; realm: number; role: Role; give: number; last: number }
export interface Line { n: number; id: string; name: string; m: string; t: number }
export interface SectView { id: string; name: string; lv: number; fund: number; open: boolean; note: string; members: Member[]; asks: { id: string; name: string; realm: number }[]; log: string[]; chat: Line[]; /** Tổng công nuôi Thần Thú, và phần mình đã góp hôm nay. */ beast: number; fedToday: number }
export interface SectCard { id: string; name: string; lv: number; n: number; open: boolean; /** Mình đang xin vào. */ asked?: boolean }
export interface Folk { id: string; name: string; realm: number; last: number }
export interface Social { sect: SectView | null; list: SectCard[]; asks: Ask[]; mate: (Folk & { n: number; room: string; /** Người ấy đang đứng chờ trong Song Tu Cảnh. */ wait: boolean }) | null; /** Thân mật với những người từng đi chung. */ fond: { id: string; name: string; n: number }[]; master: Folk | null; pupils: Folk[] }
/** Mọi việc gửi lên /soc. */
export type SocOp =
  | { op: 'view' } | { op: 'chat' } | { op: 'say'; text: string } | { op: 'make'; name: string } | { op: 'find'; q: string } | { op: 'join'; sect: string } | { op: 'leave' } | { op: 'open'; on: boolean } | { op: 'note'; text: string }
  | { op: 'let' | 'bar' | 'kick' | 'hand'; who: string } | { op: 'role'; who: string; role: Role } | { op: 'lift' } | { op: 'feed'; k: string; n: number } | { op: 'give'; n: number } | { op: 'wipe'; n: number } | { op: 'duo' }
  | { op: 'ask'; k: AskKind; who: string } | { op: 'yes' | 'no'; k: AskKind; from: string; /** Từ chối và không nhận lời của người này nữa. */ mute?: boolean } | { op: 'part'; k: 'mate' | 'master' | 'pupil'; who: string };
