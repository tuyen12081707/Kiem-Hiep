/**
 * Tranh hạng: đấu trường, Thiên Yêu giáng thế, mùa giải và ngoại trang. Chỉ gồm số liệu và hàm thuần.
 * Điểm hạng và điểm săn chỉ máy chủ sửa; sổ của mỗi người mang một bản chép để hiện và để mở mốc thưởng.
 */
const MIN = 60_000, HOUR = 3600_000, VN = 7 * HOUR;

// ───────────── Mùa giải ─────────────
/** Mỗi mùa một tháng theo giờ Việt Nam. Mùa đầu kéo từ lúc mở tới hết tháng 1/2027. */
export const seasonOf = (now: number): number => { const d = new Date(now + VN); return Math.max(1, (d.getUTCFullYear() - 2027) * 12 + d.getUTCMonth() + 1); };
export const seasonEnd = (n: number): number => Date.UTC(2027, n, 1) - VN;

// ───────────── Đấu trường ─────────────
export const DUEL = {
  /** Cảnh giới tối thiểu. */ realm: 1, start: 1000, floor: 100, /** Hệ số điểm: người mới lên xuống nhanh hơn để sớm về đúng hạng. */ k: 32, freshK: 48, fresh: 8,
  /** Hạ trước chừng này lần thì thắng, hết giờ thì so số lần hạ. */ goal: 3, limit: 300,
  /** Đá cho mấy trận đầu trong ngày. */ paid: 5, win: 30, draw: 18, lose: 12,
  /** Hai người chỉ gặp nhau tính điểm mấy trận mỗi ngày, để không ai nhường điểm cho nhau. */ samePair: 3,
  /** Hỏi lại máy chủ mỗi chừng này; quá lâu không hỏi thì coi như đã bỏ hàng chờ. */ poll: 3500, gone: 12_000, giveUp: 90_000,
  /** Chênh điểm chấp nhận được, nới dần theo giây chờ. */ gap: 150, widen: 12,
  /** Trận ngắn hơn chừng này mà đối thủ bỏ đi thì không tính. */ short: 20_000, /** Chờ người kia khai kết quả. */ wait: 45_000, /** Trận không ai khai thì bỏ. */ life: 10 * MIN, /** Đối thủ không tới. */ noShow: 25,
  board: 50, shown: 20,
} as const;
export const GRADES = [{ at: 0, name: 'Nhập Môn', css: '#b9b1a2' }, { at: 1050, name: 'Kiếm Khách', css: '#9fd8b0' }, { at: 1150, name: 'Kiếm Hào', css: '#8fc4ff' }, { at: 1300, name: 'Kiếm Thánh', css: '#cf9bff' }, { at: 1500, name: 'Kiếm Tiên', css: '#ffc65a' }] as const;
export const gradeOf = (elo: number): (typeof GRADES)[number] => [...GRADES].reverse().find((g) => elo >= g.at) ?? GRADES[0];
/** score: 1 thắng, 0.5 hòa, 0 thua. */
export const eloShift = (mine: number, theirs: number, score: number, games: number): number => Math.round((games < DUEL.fresh ? DUEL.freshK : DUEL.k) * (score - 1 / (1 + 10 ** ((theirs - mine) / 400))));
/** w thắng, l thua, d hòa, left đối thủ bỏ đi, broke mình rớt mạng hoặc tự rời, none đối thủ không tới. */
export type Verdict = 'w' | 'l' | 'd' | 'left' | 'broke' | 'none';
export const VERDICTS: readonly Verdict[] = ['w', 'l', 'd', 'left', 'broke', 'none'];
/**
 * Kết quả từ lời khai của hai máy: điểm của người thứ nhất, 'void' là hủy, null là phải chờ thêm.
 * Nhận thua thì tin ngay. Cùng nhận thắng thì không biết tin ai nên hủy. late: đã chờ người kia đủ lâu. ms: trận kéo dài bao lâu.
 */
export function judge(a: Verdict | null, b: Verdict | null, ms: number, late: boolean): 0 | 0.5 | 1 | 'void' | null {
  const yields = (v: Verdict | null): boolean => v === 'l' || v === 'broke', takes = (v: Verdict | null): boolean => v === 'w' || v === 'left';
  if (a === 'none' || b === 'none') return 'void';
  if (yields(a) && yields(b)) return a === 'l' && b === 'l' ? 0.5 : 'void';
  // Trận quá ngắn chỉ tính khi hai bên cùng công nhận thắng thua, không tính vì rớt mạng ngay lúc đầu
  if ((yields(a) || yields(b)) && ms < DUEL.short && !((a === 'l' && b === 'w') || (a === 'w' && b === 'l'))) return !late && (a === 'l' || b === 'l') && !(a && b) ? null : 'void';
  if (yields(a)) return 0;
  if (yields(b)) return 1;
  if (a === 'd' && b === 'd') return 0.5;
  if (a && b) return 'void';
  if (!late) return null;
  return ms < DUEL.short ? 'void' : takes(a) ? 1 : takes(b) ? 0 : 'void';
}

// ───────────── Thiên Yêu giáng thế ─────────────
export const RAID = {
  realm: 0, /** Cứ ba giờ hiện một lần, ở lại nửa giờ: 1, 4, 7, 10, 13, 16, 19, 22 giờ Việt Nam. */ every: 3 * HOUR, open: 30 * MIN, /** Thêm chút giờ cho lượt đang đánh dở kịp báo. */ grace: 4 * MIN,
  /** Mỗi lượt dài mấy giây, mỗi lần hiện được đánh mấy lượt, mỗi ngày tham gia mấy lần. */ limit: 180, runs: 3, perDay: 3,
  /** Một lượt đánh cạn máu Boss trong phòng mình là 100 điểm. Máy chủ chặn khai quá mức này. */ max: 170, perSec: 1.7,
  /** Báo điểm giữa lượt, giây. */ beat: 25, /** Máu chung ít nhất, và tự chỉnh theo lần trước. */ hp: 250, up: 1.2, down: 0.85, top: 1e6, folk: 300,
} as const;
export const raidWindow = (now: number): number => Math.floor(now / RAID.every);
export const raidOpen = (now: number): boolean => now % RAID.every < RAID.open;
/** Lúc hiện kế tiếp, hoặc lúc rút đi nếu đang mở. */
export const raidTurn = (now: number): number => raidWindow(now) * RAID.every + (raidOpen(now) ? RAID.open : RAID.every);
/** Số điểm tối đa tin được sau chừng này mili giây. */
export const raidCap = (ms: number): number => Math.min(RAID.max, Math.max(0, (ms / 1000) * RAID.perSec));
export const nextRaidHp = (total: number, slain: boolean): number => Math.round(Math.min(RAID.top, Math.max(RAID.hp, total * (slain ? RAID.up : RAID.down))));
export const raidPrize = (p: number, slain: boolean): { stones: number; ngoc: number; tu: number } => ({ stones: Math.round(30 + Math.min(120, p * 0.4) + (slain ? 50 : 0)), ngoc: slain ? 2 : 0, tu: slain ? 0.03 : 0.015 });

// ───────────── Ngoại trang ─────────────
/** Đang vào trận quá chừng này giây thì người mới tự mở phòng khác. */
export const RAID_LATE = 45;
export type LookId = 'hao' | 'thanh' | 'tien' | 'thap' | 'vanma' | 'tram' | 'phuc' | 'than' | 'ngan' | 'xich' | 'kim';
type Goal = { by: 'peak' | 'floor' | 'hunt' | 'top'; n: number };
/** robe: số thứ tự trong OUTFITS (Avatar.ts). Không có robe thì là danh hiệu. */
export const LOOKS: Record<LookId, { name: string; how: string; goal: Goal; css: string; robe?: number }> = {
  hao: { name: 'Kiếm Hào', how: 'Đạt 1150 điểm đấu trường', goal: { by: 'peak', n: 1150 }, css: '#8fc4ff' },
  thanh: { name: 'Kiếm Thánh', how: 'Đạt 1300 điểm đấu trường', goal: { by: 'peak', n: 1300 }, css: '#cf9bff' },
  tien: { name: 'Kiếm Tiên', how: 'Đạt 1500 điểm đấu trường', goal: { by: 'peak', n: 1500 }, css: '#ffc65a' },
  thap: { name: 'Đăng Tháp Khách', how: 'Vượt tầng 20 Vạn Ma Tháp trong mùa', goal: { by: 'floor', n: 20 }, css: '#9fd8b0' },
  vanma: { name: 'Vạn Ma Khắc Tinh', how: 'Vượt tầng 50 Vạn Ma Tháp trong mùa', goal: { by: 'floor', n: 50 }, css: '#ff9a6a' },
  tram: { name: 'Trảm Yêu Nhân', how: '300 điểm săn Thiên Yêu trong mùa', goal: { by: 'hunt', n: 300 }, css: '#ff8a8a' },
  phuc: { name: 'Phục Yêu Đại Sư', how: '2000 điểm săn Thiên Yêu trong mùa', goal: { by: 'hunt', n: 2000 }, css: '#ffc65a' },
  than: { name: 'Phong Thần', how: 'Kết thúc mùa trong mười hạng đầu của một bảng', goal: { by: 'top', n: 10 }, css: '#ffe9a8' },
  ngan: { name: 'Ngân Long Bào', how: 'Đạt 1200 điểm đấu trường', goal: { by: 'peak', n: 1200 }, css: '#dfe8f2', robe: 7 },
  xich: { name: 'Xích Viêm Bào', how: 'Vượt tầng 30 Vạn Ma Tháp trong mùa', goal: { by: 'floor', n: 30 }, css: '#ff7a4a', robe: 8 },
  kim: { name: 'Kim Ô Bào', how: '800 điểm săn Thiên Yêu trong mùa', goal: { by: 'hunt', n: 800 }, css: '#f0c860', robe: 9 },
};
export const LOOK_IDS = Object.keys(LOOKS) as LookId[];
export const isLook = (v: unknown): v is LookId => typeof v === 'string' && Object.hasOwn(LOOKS, v);
/** Y phục này cần ngoại trang nào, null là ai cũng mặc được. */
export const robeLook = (outfit: number): LookId | null => LOOK_IDS.find((id) => LOOKS[id].robe === outfit) ?? null;

// ───────────── Sổ hạng của một người ─────────────
export interface Standing {
  season: number; elo: number; peak: number; games: number; win: number; /** Tầng tháp cao nhất trong mùa. */ floor: number; /** Điểm săn Thiên Yêu trong mùa. */ hunt: number;
  /** Đếm trong ngày: trận có thưởng, số lần Thiên Yêu hiện mà mình tham gia. */ day: number; paid: number; raids: number;
  looks: LookId[]; title: LookId | null;
}
export const newStanding = (now = 0): Standing => ({ season: now ? seasonOf(now) : 0, elo: DUEL.start, peak: DUEL.start, games: 0, win: 0, floor: 0, hunt: 0, day: 0, paid: 0, raids: 0, looks: [], title: null });
/** Sang mùa mới thì điểm co về mức xuất phát một nửa, thành tích trong mùa về không, ngoại trang giữ mãi. */
export function turnSeason(r: Standing, now: number): boolean {
  const s = seasonOf(now), d = Math.floor(now / 86400_000);
  if (r.day !== d) Object.assign(r, { day: d, paid: 0, raids: 0 });
  if (r.season >= s) return false;
  if (r.season) { r.elo = Math.round((r.elo + DUEL.start) / 2); r.peak = r.elo; r.games = r.win = r.floor = r.hunt = 0; }
  r.season = s;
  return true;
}
/** Mở những ngoại trang vừa đủ mốc, trả về các món mới. */
export function honours(r: Standing): LookId[] {
  const fresh = LOOK_IDS.filter((id) => { const g = LOOKS[id].goal; return g.by !== 'top' && !r.looks.includes(id) && (g.by === 'peak' ? r.peak : r[g.by]) >= g.n; });
  if (fresh.length) r.looks = [...r.looks, ...fresh];
  return fresh;
}
const int = (v: unknown, hi: number, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.floor(v))) : d);
export function parseStanding(raw: unknown): Standing {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, r = newStanding();
  r.season = int(d.season, 9999); r.elo = int(d.elo, 9999, DUEL.start); r.peak = Math.max(r.elo, int(d.peak, 9999, DUEL.start));
  for (const k of ['games', 'win', 'floor', 'hunt', 'day', 'paid', 'raids'] as const) r[k] = int(d[k], 1e6);
  r.looks = LOOK_IDS.filter((id) => Array.isArray(d.looks) && d.looks.includes(id));
  r.title = isLook(d.title) && r.looks.includes(d.title) ? d.title : null;
  return r;
}

// ───────────── Gói với máy chủ ─────────────
export type BoardId = 'elo' | 'floor' | 'hunt';
export const BOARDS: Record<BoardId, { name: string; unit: string }> = { elo: { name: 'Đấu trường', unit: 'điểm' }, floor: { name: 'Vạn Ma Tháp', unit: 'tầng' }, hunt: { name: 'Săn Thiên Yêu', unit: 'điểm' } };
export const BOARD_IDS = Object.keys(BOARDS) as BoardId[];
export interface Row { id: string; name: string; realm: number; v: number }
export interface Match { m: string; room: string; foe: { name: string; elo: number } }
export interface Outcome { res: 'w' | 'l' | 'd' | 'void'; delta: number; elo: number }
export interface Boss { /** Mã bí cảnh dùng để dựng trận. */ c: string; hp: number; max: number; open: boolean; turn: number; mine: number; left: number; folk: Row[]; /** Đã bị diệt trong lần này. */ slain: boolean }
export interface RankView { me: Standing; boards: Record<BoardId, Row[]>; boss: Boss }
export type RankOp = { op: 'view' } | { op: 'find' } | { op: 'quit' } | { op: 'done'; m: string; r: Verdict } | { op: 'raid' } | { op: 'hit'; p: number };
