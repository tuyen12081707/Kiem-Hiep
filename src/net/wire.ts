import { clamp } from '../core/math';

/** Gói tin tỷ thí. Mọi thứ nhận từ máy khác đều phải qua các hàm parse ở đây. */
export const PK = {
  slots: 6, publicRooms: 16,
  /** Nhịp gửi và độ trễ dựng hình, ms. Trễ hơn một nhịp gửi rưỡi thì chuyển động không giật. */
  sendEvery: 100, idleEvery: 500, delay: 160, stale: 4000, hiddenKick: 8000,
  /** Im lặng quá chừng này thì coi như đã rời trận dù máy chủ chưa hay (điện thoại khóa màn hình). Dài hơn hiddenKick để liếc sang tab khác không bị xử thua. */ away: 10000,
  /** Mọi người vào võ đài cùng cảnh giới và cùng số tầng tu luyện để không ai hơn ai nhờ cày. */
  realm: 2, upgrades: 4, damage: 0.32, execute: 1.9, maxHit: 0.45, maxReflect: 0.1,
  /** Một người không thể lấy quá chừng này máu của mình trong một loạt đòn; hồi lại theo giây. */
  /** Vừa trúng một đòn thì đòn kế tiếp vẫn trúng, chỉ nhẹ còn chừng này. Đòn sau nặng hơn đòn trước thì ăn phần chênh. */ graze: 0.15,
  /** Đang khóa mục tiêu mà đuổi theo thì chạy nhanh hơn chừng này, không thì hai người cùng tốc độ, chẳng ai đuổi kịp ai. */ hunt: 1.15,
  /** Nhát chém bám theo người đang chạy: tốc độ lướt theo, quãng thêm tối đa mỗi nhát, và xa hơn within thì thôi. grip: nới thân người ta ra để bù độ trễ của đường truyền. */ cling: { speed: 9, far: 1.9, within: 3.6 }, grip: 0.2,
  burst: 0.85, burstRegen: 0.5, respawn: 3, guard: 2.2, hitsPerSecond: 30, reach: 22,
  /** Giữ chỗ: làm mới dấu giờ mỗi seatBeat ms, quá seatLost ms không làm mới thì người khác được dọn (luật máy chủ: 60 giây). */
  seatBeat: 20000, seatLost: 70000,
  /** Trần một gói trạng thái, trùng với database.rules.json. */
  packet: 4000,
} as const;
export type Num = number;
export type NetEvent = [seq: number, t: number, kind: string, ...args: (number | string)[]];
export interface NetState { t: number; x: number; y: number; z: number; yaw: number; speed: number; dirX: number; dirZ: number; vy: number; flags: number; hp: number; maxHp: number; posture: number; maxPosture: number; element: number; kills: number; deaths: number; events: NetEvent[] }
export const FLAG = { grounded: 1, guard: 2, alive: 4, broken: 8, combat: 16, zen: 32, sit: 64, fly: 128, /** Đứng ngoài xem hiệp Nhất Kiếm. */ out: 256, /** Đã bấm Đấu lại. */ ready: 512 } as const;
/** Từ bit này trở lên của flags là nhãn trận (tagOf). Nhét vào đây vì bản cũ đòi gói đúng số trường, thêm trường là bị bỏ cả gói. */
export const TAG_BIT = 10;
const KEYS = ['t', 'x', 'y', 'z', 'yaw', 'speed', 'dirX', 'dirZ', 'vy', 'flags', 'hp', 'maxHp', 'posture', 'maxPosture', 'element', 'kills', 'deaths'] as const;
const r2 = (v: number): number => Math.round(v * 100) / 100;
export function packState(s: NetState, max: number = PK.packet): string {
  const head = KEYS.map((k) => r2(s[k])), ev = s.events.map((e) => e.map((v) => (typeof v === 'number' ? r2(v) : v)));
  for (;;) {
    const out = JSON.stringify([...head, ev]);
    // Quá trần thì bỏ bớt việc cũ nhất, còn hơn cả gói bị máy chủ từ chối
    if (out.length <= max || !ev.length) return out;
    ev.splice(0, Math.ceil(ev.length / 4));
  }
}
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e10;
export function parseState(raw: unknown): NetState | null {
  let a: unknown;
  try { a = typeof raw === 'string' && raw.length <= PK.packet ? JSON.parse(raw) : null; } catch { return null; }
  if (!Array.isArray(a) || a.length !== KEYS.length + 1 || !a.slice(0, KEYS.length).every(finite)) return null;
  const s = Object.fromEntries(KEYS.map((k, i) => [k, (a as number[])[i]])) as unknown as NetState;
  s.x = clamp(s.x, -200, 200); s.y = clamp(s.y, -60, 120); s.z = clamp(s.z, -200, 200);
  s.speed = clamp(s.speed, 0, 30); s.maxHp = clamp(s.maxHp, 1, 9999); s.hp = clamp(s.hp, 0, s.maxHp); s.maxPosture = clamp(s.maxPosture, 1, 999); s.posture = clamp(s.posture, 0, s.maxPosture);
  s.element = clamp(Math.floor(s.element), 0, 4); s.kills = clamp(Math.floor(s.kills), 0, 9999); s.deaths = clamp(Math.floor(s.deaths), 0, 9999);
  const ev = a[KEYS.length];
  s.events = Array.isArray(ev) ? ev.slice(0, 90).filter((e): e is NetEvent => Array.isArray(e) && e.length >= 3 && e.length < 16 && finite(e[0]) && finite(e[1]) && typeof e[2] === 'string' && e.slice(3).every((v) => finite(v) || (typeof v === 'string' && v.length < 24))) : [];
  return s;
}

/** Đòn gửi sang máy người bị đánh để tự phân xử né, gạt, đỡ. */
export interface NetHit { k: 'h'; t: number; kind: number; attack: number; mul: number; posture: number; knock: number; ranged: number; element: number; crit: number; chill: number }
/** Sát thương thẳng: x là Phá Thế, r là dội ngược. */
export interface NetRaw { k: 'x' | 'r'; t: number; amount: number }
/** Kết quả trả về cho người ra đòn. */
export interface NetResult { k: 'o'; t: number; outcome: number; damage: number; crit: number; dead: number }
export type NetMail = NetHit | NetRaw | NetResult;
export const OUTCOMES = ['hit', 'block', 'parry', 'evade', 'immune', 'guardBreak'] as const;
export const KINDS = ['normal', 'heavy', 'danger'] as const;
const FIELDS: Record<NetMail['k'], [string, number, number][]> = {
  h: [['t', 0, 1e10], ['kind', 0, 2], ['attack', 0, 120], ['mul', 0, 14], ['posture', 0, 90], ['knock', 0, 12], ['ranged', 0, 1], ['element', 0, 4], ['crit', 0, 1], ['chill', 0, 1]],
  x: [['t', 0, 1e10], ['amount', 0, 999]], r: [['t', 0, 1e10], ['amount', 0, 999]],
  o: [['t', 0, 1e10], ['outcome', 0, 5], ['damage', 0, 999], ['crit', 0, 1], ['dead', 0, 1]],
};
export const packMail = (m: NetMail): string => JSON.stringify([m.k, ...FIELDS[m.k].map(([f]) => r2((m as unknown as Record<string, number>)[f]))]);
export function parseMail(raw: unknown): NetMail | null {
  let a: unknown;
  try { a = typeof raw === 'string' && raw.length < 200 ? JSON.parse(raw) : null; } catch { return null; }
  if (!Array.isArray(a) || typeof a[0] !== 'string' || !Object.hasOwn(FIELDS, a[0])) return null;
  const f = FIELDS[a[0] as NetMail['k']];
  if (a.length !== f.length + 1 || !a.slice(1).every(finite)) return null;
  const whole = new Set(['kind', 'element', 'outcome', 'ranged', 'crit', 'chill', 'dead']);
  return { k: a[0], ...Object.fromEntries(f.map(([n, lo, hi], i) => { const v = clamp((a as number[])[i + 1], lo, hi); return [n, whole.has(n) ? Math.round(v) : v]; })) } as unknown as NetMail;
}
/** Mã phòng: chữ thường và số, bỏ dấu, tối đa 12 ký tự. */
export const cleanRoom = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').replace(/[^a-z0-9]/g, '').slice(0, 12);
