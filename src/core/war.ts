import type { Mods } from './build';
import type { MatId } from './items';

/** Bang chiến giành linh địa và Trấn Tông Thần Thú. Chỉ gồm số liệu và hàm thuần, máy chủ giữ kết quả. */
const HOUR = 3600_000, VN = 7 * HOUR;
export type LandId = 'kim' | 'moc' | 'thuy' | 'hoa' | 'tho';
/** cave: bí cảnh dùng để dựng trận công phá. */
export const LANDS: Record<LandId, { name: string; css: string; cave: string; gift: string; mods: Partial<Mods>; tu?: number }> = {
  kim: { name: 'Kim Linh Khoáng', css: '#ffe08a', cave: 'dkim', gift: 'Công lực +5%', mods: { attack: 0.05 } },
  moc: { name: 'Mộc Linh Lâm', css: '#8fe07a', cave: 'dmoc', gift: 'Sinh lực +7%', mods: { hp: 0.07 } },
  thuy: { name: 'Thủy Linh Trạch', css: '#8fd8ff', cave: 'dthuy', gift: 'Tu vi thiền và bế quan +8%', mods: {}, tu: 0.08 },
  hoa: { name: 'Hỏa Linh Uyên', css: '#ff8a5c', cave: 'dhoa', gift: 'Uy lực tuyệt kỹ +5%', mods: { skill: 0.05 } },
  tho: { name: 'Thổ Linh Nguyên', css: '#d8a45c', cave: 'dtho', gift: 'Giảm sát thương 2%', mods: { reduce: 0.02 } },
};
export const LAND_IDS = Object.keys(LANDS) as LandId[];
export const isLand = (v: unknown): v is LandId => typeof v === 'string' && Object.hasOwn(LANDS, v);
export const WAR = {
  /** Mỗi kỳ ba ngày, đổi kỳ lúc nửa đêm giờ Việt Nam. */ days: 3, /** Mỗi người mỗi ngày công phá mấy lượt. */ runs: 2, realm: 1,
  /** Một tông môn giữ nhiều nhất mấy linh địa. */ hold: 2, /** Bên đang giữ được cộng thêm phần này. */ guard: 0.1,
  /** Thắng đấu trường trước người của tông môn khác thì thêm điểm cho linh địa mình đang đánh. */ duel: 15,
  /** Cống hiến mỗi lượt có điểm, và quỹ thưởng khi giành được. */ merit: 4, fund: 400, shown: 5,
} as const;
const SPAN = WAR.days * 24 * HOUR;
export const warTurn = (now: number): number => Math.floor((now + VN) / SPAN);
export const warEnd = (turn: number): number => (turn + 1) * SPAN - VN;
/** pts: điểm từng tông môn ở từng linh địa. held: ai đang giữ. Trả về ai giữ kỳ tới; không ai đánh thì giữ nguyên. */
export function warWinners(pts: Partial<Record<LandId, Record<string, number>>>, held: Partial<Record<LandId, string>>): Partial<Record<LandId, string>> {
  const out: Partial<Record<LandId, string>> = {}, n: Record<string, number> = {}, bids: { l: LandId; s: string; p: number }[] = [];
  for (const l of LAND_IDS) for (const [s, p] of Object.entries(pts[l] ?? {})) if (p > 0) bids.push({ l, s, p: p * (held[l] === s ? 1 + WAR.guard : 1) });
  // Điểm cao xét trước. Đủ số linh địa rồi thì nhường cho người đứng sau
  for (const b of bids.sort((x, y) => y.p - x.p || x.s.localeCompare(y.s))) if (!out[b.l] && (n[b.s] ?? 0) < WAR.hold) { out[b.l] = b.s; n[b.s] = (n[b.s] ?? 0) + 1; }
  for (const l of LAND_IDS) { const s = held[l]; if (!out[l] && s && !Object.values(pts[l] ?? {}).some((p) => p > 0) && (n[s] ?? 0) < WAR.hold) { out[l] = s; n[s] = (n[s] ?? 0) + 1; } }
  return out;
}

// ───────────── Trấn Tông Thần Thú ─────────────
export const BEAST = {
  max: 10, /** Mỗi cấp cộng cho cả tông môn. */ mods: { hp: 0.012, attack: 0.008 } as Partial<Mods>,
  /** Mỗi nguyên liệu đáng mấy điểm. */ feed: { thiet: 1, thao: 1, yeu: 1, sam: 3, lien: 5, ngoc: 6 } as Record<MatId, number>,
  /** Mỗi người mỗi ngày góp nhiều nhất chừng này điểm; cứ chừng này điểm được một cống hiến. */ perDay: 60, merit: 5,
} as const;
/** Tổng điểm cần để tới một cấp. */
export const beastNeed = (lv: number): number => 60 * lv + 30 * lv * (lv - 1);
export const beastLv = (exp: number): number => { let l = 0; while (l < BEAST.max && exp >= beastNeed(l + 1)) l++; return l; };
export const BEAST_NAMES = ['Linh Noãn', 'Ấu Lân', 'Thanh Lân', 'Kim Lân', 'Trấn Tông Kỳ Lân'] as const;
export const beastName = (lv: number): string => BEAST_NAMES[lv <= 0 ? 0 : lv < 3 ? 1 : lv < 6 ? 2 : lv < 10 ? 3 : 4];

// ───────────── Gói với máy chủ ─────────────
export interface LandView { id: LandId; holder: string; mine: number; top: { name: string; p: number; me: boolean }[] }
export interface WarView { turn: number; end: number; lands: LandView[]; /** Lượt công phá còn lại hôm nay. */ left: number; sect: string | null }
export type WarOp = { op: 'view' } | { op: 'march'; l: LandId } | { op: 'hit'; p: number };
