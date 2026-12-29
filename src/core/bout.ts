import { cleanName } from './build';
import { HEROES } from './heroes';
import { clamp, clamp01 } from './math';

/**
 * Thể lệ một trận tỷ thí có giờ. Không máy chủ nào chạy luật chơi: chủ phòng ghi một thẻ ở pk/<phòng>/meta,
 * mọi máy tự suy ra cùng một giai đoạn từ thẻ đó và giờ máy chủ. Toàn hàm thuần, thẻ lạ phải chịu được.
 */
export const BOUT = {
  minutes: [3, 5, 10], goals: [5, 10, 20],
  /** Đếm ngược trước trận và trước hiệp Nhất Kiếm, giây. */ ready: 4, hush: 4,
  /** Hiệp Nhất Kiếm dài tối đa, và kết giới co hết cỡ sau chừng này giây. */ sudden: 60, squeeze: 45,
  /** Đợi đòn còn trên đường truyền rồi mới chốt điểm. */ grace: 1.3,
  /** Chủ phòng im quá lâu thì máy mình tự chấm để không ai kẹt ở bảng trống. */ late: 4.5,
  /** Nghỉ giữa hai trận, và còn một mình bao lâu thì quay về khởi động. */ rest: 15, alone: 3,
  /** Từ giây này đồng hồ đổi màu, và từ giây này kêu từng tiếng. */ hot: 30, tick: 5,
  /** Bán kính kết giới. Sân rộng 19 nhưng từ 17.2 trở ra, mép đông nam và tây nam sụp dần xuống vực. */ ring: 17, ringEnd: 7,
} as const;
export interface Rule { secs: number; goal: number }
/** Mốc hạ đi theo thời lượng, chọn xong thời lượng vẫn đổi riêng được. */
export const goalFor = (minutes: number): number => BOUT.goals[Math.max(0, (BOUT.minutes as readonly number[]).indexOf(minutes))];
export const RULE: Rule = { secs: 300, goal: 10 };
/** Thể lệ khi mời nhau trong Tiên Thành. */
export const CALL_RULES: readonly Rule[] = [{ secs: 180, goal: 3 }, { secs: 300, goal: 5 }, { secs: 600, goal: 10 }];
const whole = (v: unknown, lo: number, hi: number, or: number): number => { const n = Number(v); return Number.isFinite(n) ? Math.round(clamp(n, lo, hi)) : or; };
export function parseRule(raw: string | null): Rule {
  try { const v = JSON.parse(raw ?? '') as Partial<Rule> | null; if (v && typeof v === 'object') return { secs: whole(v.secs, 60, 900, RULE.secs), goal: whole(v.goal, 1, 50, RULE.goal) }; } catch { /* chưa từng chọn, hoặc dữ liệu hỏng */ }
  return { ...RULE };
}
export const ruleText = (r: Rule): string => `${r.secs % 60 ? `${r.secs} giây` : `${r.secs / 60} phút`}, hạ ${r.goal} lần là thắng`;

// Lời mời trong thành chỉ chở được mã phòng, nên thể lệ nằm ở hai chữ cuối của mã: bản cũ vẫn vào được phòng
export const callRoom = (id: string, r: Rule): string => `h${id.slice(0, 8)}${Math.round(r.secs / 60).toString(36)}${r.goal.toString(36)}`;
export function ruleOfRoom(room: string): Rule {
  const m = /^h[a-z0-9]{8}([1-9a-f])([1-9a-z])$/.exec(room);
  return m ? { secs: parseInt(m[1], 36) * 60, goal: parseInt(m[2], 36) } : CALL_RULES[0];
}

export interface BoutMeta {
  /** Chỗ của chủ phòng, người duy nhất được ghi thẻ này. */ h: string;
  /** Số thứ tự trận: đổi số là mọi máy xóa điểm. */ n: number;
  /** Thể lệ: số giây và mốc hạ. */ s: number; g: number;
  /** Giờ máy chủ lúc khai chiến, 0 là còn đang khởi động. */ at: number;
  /** Hiệp Nhất Kiếm: giờ bắt đầu, những chỗ được đánh, số lần hạ đang bằng nhau. */ sd: number; c: string; k: number;
  /** Kết quả đã chốt (rỗng là chưa) và giờ chốt. */ r: string; e: number;
}
const SEAT = /^[0-5]$/;
export function parseBout(v: unknown): BoutMeta | null {
  if (!v || typeof v !== 'object') return null;
  const m = v as Record<string, unknown>, h = m.h;
  if (typeof h !== 'string' || !SEAT.test(h) || !Number.isFinite(m.n) || !Number.isFinite(m.at)) return null;
  const at = whole(m.at, 0, 4e12, 0), sd = whole(m.sd, 0, 4e12, 0);
  return { h, n: whole(m.n, 1, 1e6, 1), s: whole(m.s, 10, 900, RULE.secs), g: whole(m.g, 1, 50, RULE.goal), at, sd: at && sd >= at ? sd : 0, c: typeof m.c === 'string' ? [...new Set(m.c.replace(/[^0-5]/g, ''))].join('') : '', k: whole(m.k, 0, 9999, 0), r: typeof m.r === 'string' && m.r.length < 900 ? m.r : '', e: whole(m.e, 0, 4e12, 0) };
}

/** free: không có giờ (máy chủ chưa có luật mới). wait: khởi động, chờ người. ready: đếm ngược. settle: đã ngừng tay, đợi chốt điểm. */
export type Phase = 'free' | 'wait' | 'ready' | 'play' | 'settle' | 'sudden' | 'over';
/** top: số lần hạ cao nhất trong những người đang được tính điểm. */
export function phaseOf(m: BoutMeta, now: number, top: number): Phase {
  if (m.r) return 'over';
  if (!m.at) return 'wait';
  if (now < m.at) return 'ready';
  if (m.sd) return now < m.sd ? 'ready' : top > m.k || now >= m.sd + BOUT.sudden * 1000 ? 'settle' : 'sudden';
  return top >= m.g || now >= m.at + m.s * 1000 ? 'settle' : 'play';
}
/** Chỉ lúc này đòn đánh mới tính. */
export const fighting = (p: Phase): boolean => p === 'free' || p === 'play' || p === 'sudden';
/** Số giây trên đồng hồ: tới lúc khai chiến khi đếm ngược, còn lại của hiệp khi đang đánh. */
export function secondsLeft(m: BoutMeta, now: number): number {
  const to = now < m.at ? m.at : m.sd ? (now < m.sd ? m.sd : m.sd + BOUT.sudden * 1000) : m.at + m.s * 1000;
  return m.at ? Math.max(0, Math.ceil((to - now) / 1000)) : 0;
}
export const ringAt = (m: BoutMeta | null, now: number): number => (m?.sd && !m.r && now > m.sd ? BOUT.ring + (BOUT.ringEnd - BOUT.ring) * clamp01((now - m.sd) / (BOUT.squeeze * 1000)) : BOUT.ring);

/** hp là phần máu còn lại, 0 tới 1. */
export interface Score { slot: string; name: string; hero: number; kills: number; deaths: number; hp: number }
/** Thắng nhờ: hạ nhiều hơn, thắng hiệp Nhất Kiếm, còn nhiều máu hơn, đối thủ bỏ đài, hoặc hòa. */
export const WHYS = ['kills', 'blade', 'hp', 'last', 'draw'] as const;
export type Why = (typeof WHYS)[number];
export type Ruling = { win: string; why: Why } | { tie: string[]; k: number };
/** Phân định sau khi đã đợi đủ hồi âm. Trả về tie nghĩa là phải đánh (tiếp) hiệp Nhất Kiếm giữa những chỗ đó. */
export function judge(m: BoutMeta, rows: readonly Score[], now: number): Ruling {
  const pool = m.sd ? rows.filter((r) => m.c.includes(r.slot)) : [...rows], k = Math.max(0, ...pool.map((r) => r.kills)), top = pool.filter((r) => r.kills === k);
  if (!pool.length) return { win: '', why: 'draw' };
  if (pool.length === 1) return { win: pool[0].slot, why: 'last' };
  if (top.length === 1) return { win: top[0].slot, why: m.sd ? 'blade' : 'kills' };
  if (m.sd && now >= m.sd + BOUT.sudden * 1000) {
    const hp = (r: Score): number => Math.round(r.hp * 100), h = Math.max(...top.map(hp)), left = top.filter((r) => hp(r) === h);
    return left.length === 1 ? { win: left[0].slot, why: 'hp' } : { win: '', why: 'draw' };
  }
  return { tie: top.map((r) => r.slot).sort(), k };
}

export type Row = Omit<Score, 'hp'>;
export interface Result { win: string; why: Why; rows: Row[] }
/** Người thắng đứng đầu, rồi tới hạ nhiều, ngã ít. */
export const rankRows = (win: string, rows: readonly Row[]): Row[] => [...rows].sort((a, b) => Number(b.slot === win) - Number(a.slot === win) || b.kills - a.kills || a.deaths - b.deaths || a.slot.localeCompare(b.slot));
export const packResult = (r: Result): string => JSON.stringify([r.win, WHYS.indexOf(r.why), rankRows(r.win, r.rows).map((q) => [q.slot, q.name, q.hero, q.kills, q.deaths])]);
export function parseResult(raw: string): Result | null {
  let a: unknown;
  try { a = raw.length < 900 ? JSON.parse(raw) : null; } catch { return null; }
  if (!Array.isArray(a) || !Array.isArray(a[2])) return null;
  const seen = new Set<string>(), rows: Row[] = [];
  for (const q of a[2].slice(0, 6) as unknown[]) {
    if (!Array.isArray(q) || typeof q[0] !== 'string' || !SEAT.test(q[0]) || seen.has(q[0])) continue;
    seen.add(q[0]);
    rows.push({ slot: q[0], name: cleanName(String(q[1] ?? '')) || 'Vô Danh', hero: whole(q[2], 0, HEROES.length - 1, 0), kills: whole(q[3], 0, 9999, 0), deaths: whole(q[4], 0, 9999, 0) });
  }
  if (!rows.length) return null;
  const win = typeof a[0] === 'string' && seen.has(a[0]) ? a[0] : '';
  return { win, why: win ? WHYS[whole(a[1], 0, WHYS.length - 1, 0)] : 'draw', rows: rankRows(win, rows) };
}
/** Danh xưng vui cho người đứng đầu. Chỉ dựa vào kết quả đã chốt nên máy nào cũng gọi giống nhau. */
export function honour(r: Result): string {
  const [a, b] = r.rows;
  if (!r.win || !a) return '';
  if (r.why === 'last') return 'Bất Chiến Tự Nhiên Thành';
  if (r.why === 'blade') return 'Nhất Kiếm Định Càn Khôn';
  if (r.why === 'hp') return 'Còn Một Hơi Vẫn Đứng';
  if (!a.deaths && a.kills > 1) return 'Áo Trắng Không Vết Bụi';
  if (a.kills >= 2 * Math.max(1, b?.kills ?? 0)) return 'Độc Cô Cầu Bại';
  if (a.deaths >= a.kills) return 'Ngã Bảy Lần Dậy Tám Lần';
  if (b && a.kills - b.kills === 1) return 'Hơn Nhau Nửa Chiêu';
  return 'Hoa Sơn Đệ Nhất Kiếm';
}

/** Nhãn trận gửi kèm mỗi gói trạng thái, để điểm của trận trước không lọt sang trận sau. 0 là bản cũ, không có nhãn. */
export const tagOf = (n: number): number => 1 + (n % 62);
/** Số lần hạ được tính của một người khác: đúng nhãn thì lấy nguyên, bản cũ thì trừ đi số lúc trận bắt đầu, nhãn lạ thì chưa có gì. */
export const tally = (tag: number, n: number, value: number, base: number): number => (tag === tagOf(n) ? value : tag === 0 ? Math.max(0, value - base) : 0);
