/** Mặt bằng mười ba màn: chuỗi bãi đất nối nhau, có cao độ, cầu và nhánh ngắm cảnh; bãi cuối là võ đài ở độ cao 0. Chỉ gồm số nên máy chủ và bài kiểm tra đọc được mà không cần dựng cảnh. */
export type SiteId = 'truc' | 'tu' | 'hoa' | 'trai' | 'song' | 'tuyet' | 'cot' | 'sa' | 'lo' | 'loi' | 'cung' | 'hoang' | 'tien' | 'thanh';
export interface Node { x: number; z: number; r: number; y: number; /** Bãi có trận đánh. */ fight?: boolean; /** Đoạn từ nút trước tới đây là cầu, bên dưới không có đất. */ span?: boolean }
/** Nhánh rẽ khỏi đường chính, chỉ để ngắm cảnh. */
export interface Side { from: number; nodes: readonly Node[] }
export interface Site { main: readonly Node[]; sides: readonly Side[] }
const at = (x: number, z: number, r: number, y = 0): Node => ({ x, z, r, y }), pit = (x: number, z: number, r: number, y = 0): Node => ({ x, z, r, y, fight: true }), span = (x: number, z: number, r: number, y = 0): Node => ({ x, z, r, y, span: true });
const side = (from: number, ...nodes: Node[]): Side => ({ from, nodes });
/** Hai nút sát võ đài luôn thẳng theo trục z để kết giới chắn vừa cổng. */
export const SITES: Record<SiteId, Site> = {
  truc: {
    main: [at(0, -112, 6, 3), at(-10, -98, 3.6, 3), pit(-12, -84, 9, 3), at(0, -70, 3.4, 2), at(6, -61, 2.2, 1.5), span(14, -46, 2.2, 1.5), pit(18, -34, 9.5, 1.5), at(8, -20, 3.4, 1), pit(-6, -10, 9.5, 1), at(-15, 4, 3.4, 0.6), at(-17, 15, 2.2, 0.5), span(-11, 31, 2.2, 0.5), pit(-5, 43, 9.5, 0.5), at(3, 57, 3.6), at(0, 65, 3.8), at(0, 71, 3.8), pit(0, 89, 15)],
    sides: [side(6, at(34, -30, 3, 2.6), at(47, -26, 7, 4)), side(8, at(-24, -17, 3, 2), at(-37, -20, 7, 3.4))],
  },
  tu: {
    main: [at(0, -116, 6, -10), at(0, -104, 4.2, -10), pit(0, -90, 10, -10), at(0, -76, 4.6, -10), at(0, -63, 4.6, -5), pit(0, -50, 10.5, -5), at(13, -38, 3.4, -4.6), pit(23, -24, 9.5, -4), at(14, -10, 3.4, -3), pit(0, 0, 10, -2.5), at(0, 14, 4.6, -2.5), at(0, 26, 4.6, 0), pit(0, 40, 10), at(0, 54, 4.6), at(0, 61, 4.6), pit(0, 82, 18)],
    sides: [side(5, at(-18, -47, 3, -4.6), at(-32, -43, 7.5, -4)), side(9, at(-17, 2, 3, -2.5), at(-30, 4, 7, -2))],
  },
  hoa: {
    main: [at(-6, -116, 6, -26), at(-6, -104, 3.4, -26), pit(-2, -91, 9, -25), at(7, -78, 3.2, -22), at(13, -66, 3.2, -16), pit(16, -53, 9, -15), at(8, -41, 2.2, -15), span(-6, -29, 2.2, -15), pit(-14, -18, 9, -15), at(-11, -4, 3.2, -13), at(-5, 9, 3.2, -7), pit(0, 21, 9, -6), at(0, 33, 4.2, -6), at(0, 47, 4.2, 0), at(0, 54, 4.2), pit(0, 76, 19)],
    sides: [side(5, at(28, -51, 2.2, -15), span(43, -48, 2.2, -15), at(51, -46, 7, -15)), side(8, at(-27, -15, 2.2, -15), span(-43, -11, 2.2, -15), at(-52, -9, 8, -15))],
  },
  trai: {
    main: [at(0, -112, 6), at(14, -98, 4), pit(18, -83, 10), at(5, -70, 4, 0.8), pit(-10, -58, 10, 1.5), at(-22, -44, 3.8, 2.4), pit(-18, -28, 10, 3), at(-2, -18, 4, 3), pit(14, -6, 10.5, 3), at(14, 11, 4, 2), at(6, 24, 4, 1), pit(-3, 37, 9.5, 0.5), at(0, 51, 4.2), at(0, 58, 4.4), pit(0, 78, 17)],
    sides: [side(8, at(31, -10, 3.2, 4), at(44, -13, 7, 5.4))],
  },
  song: {
    main: [at(0, -114, 6), at(4, -106, 2.2), span(10, -90, 2.2), pit(14, -78, 9), at(4, -67, 2.2), span(-10, -57, 2.2), pit(-20, -46, 9.5), at(-14, -32, 3.2), pit(-2, -22, 9), at(8, -12, 2.2), span(17, 3, 2.2), pit(19, 15, 9.5), at(6, 25, 3.2), pit(-9, 34, 9.5), at(-3, 48, 2.2), span(0, 65, 2.2), at(0, 72, 3.6), pit(0, 91, 16)],
    sides: [side(6, at(-33, -50, 2.2), span(-48, -54, 2.2), at(-57, -56, 7.5)), side(11, at(32, 13, 2.2), span(47, 11, 2.2), at(56, 10, 7))],
  },
  tuyet: {
    main: [at(0, -114, 6, -8), at(0, -101, 4.8, -8), pit(0, -86, 10.5, -8), at(14, -74, 3.6, -7), pit(24, -60, 9.5, -6), at(14, -46, 3.6, -5.5), pit(0, -36, 10, -5), at(-14, -24, 3.6, -4.5), pit(-22, -10, 9.5, -4), at(-12, 4, 3.6, -4), pit(1, 14, 10, -4), at(0, 28, 4.6, -4), at(0, 42, 4.6, 0), at(0, 50, 4.6), pit(0, 72, 18)],
    sides: [side(4, at(40, -59, 3, -5), at(53, -57, 7, -4))],
  },
  cot: {
    main: [at(-10, -110, 5.5, 12), at(-4, -97, 3.4, 11), pit(6, -84, 9.5, 9), at(18, -70, 3.4, 7.6), pit(20, -54, 9.5, 6), at(8, -42, 3, 6), at(1, -34, 2.2, 6), span(-12, -23, 2.2, 6), pit(-21, -12, 9.5, 6), at(-16, 4, 3.4, 4), pit(-4, 15, 10, 3), at(9, 28, 3.4, 2), pit(12, 43, 9, 1), at(2, 56, 3.6), at(0, 63, 3.6), pit(0, 81, 16)],
    sides: [side(8, at(-37, -16, 3, 5.6), at(-49, -18, 6.5, 5))],
  },
  sa: {
    main: [at(0, -116, 7, 4), at(-8, -101, 5, 4), pit(-14, -84, 11, 3), at(1, -71, 4.6, 3), pit(16, -58, 11, 3), at(9, -42, 4.6, 2.4), pit(-8, -31, 11, 2), at(-22, -17, 4.4, 1.5), pit(-20, -1, 10.5, 1), at(-4, 10, 4.6, 1), pit(13, 20, 10.5, 1), at(6, 36, 4.6, 0.4), at(0, 45, 4.6), at(0, 52, 4.6), pit(0, 74, 19)],
    sides: [side(4, at(34, -61, 4, 2), at(49, -63, 8.5, 1.4))],
  },
  lo: {
    main: [at(-8, -110, 5.5), at(-12, -98, 3), pit(-8, -84, 9), at(3, -73, 2.2), span(15, -62, 2.2), pit(23, -52, 9), at(16, -38, 3), pit(4, -28, 9), at(-8, -19, 2.2), span(-20, -8, 2.2), pit(-25, 4, 9), at(-14, 17, 3), pit(1, 25, 9), at(2, 39, 3), at(0, 47, 3.6), at(0, 53, 3.6), pit(0, 72, 17)],
    sides: [side(7, at(18, -21, 2.8), at(31, -16, 6.5))],
  },
  loi: {
    main: [at(0, -112, 5.5, -16), at(1, -104, 2.2, -16), span(5, -88, 2.2, -16), pit(9, -77, 9, -16), at(19, -66, 2.2, -15), span(28, -52, 2.2, -15), pit(27, -40, 9, -15), at(14, -33, 2.2, -14), span(-2, -25, 2.2, -14), pit(-13, -18, 9, -14), at(-18, -4, 3.2, -10), pit(-14, 10, 9, -8), at(-4, 20, 2.2, -7), span(8, 32, 2.2, -7), pit(12, 43, 9, -7), at(3, 56, 3.4, -4), at(0, 66, 3.8, 0), at(0, 72, 3.8), pit(0, 91, 17)],
    sides: [side(9, at(-26, -21, 2.2, -14), span(-41, -25, 2.2, -14), at(-49, -27, 6.5, -14))],
  },
  cung: {
    main: [at(0, -116, 7, -14), at(0, -102, 5, -14), pit(0, -86, 12, -14), at(0, -70, 5, -14), at(0, -57, 5, -9), pit(0, -42, 12, -9), at(-16, -33, 3.6, -8.6), pit(-27, -22, 9.5, -8), at(-18, -8, 3.6, -7), pit(0, -1, 12, -6), at(17, 8, 3.6, -5.6), pit(27, 20, 9.5, -5), at(14, 32, 3.8, -4.4), at(0, 40, 5, -4), at(0, 53, 5, 0), at(0, 59, 5), pit(0, 80, 18)],
    sides: [side(2, at(18, -84, 3.4, -14), at(32, -82, 8, -14))],
  },
  hoang: {
    main: [at(12, -112, 5.5, 1.4), pit(6, -96, 9.5, 1.4), at(-8, -86, 3.2, 1.2), pit(-20, -74, 9.5, 1), at(-18, -59, 2.2, 1), span(-8, -45, 2.2, 1), pit(2, -34, 10, 1), at(16, -23, 3.2, 0.8), pit(23, -8, 9.5, 0.6), at(12, 6, 3.2, 0.5), pit(-4, 14, 10, 0.4), at(-10, 29, 2.2, 0.2), span(-4, 44, 2.2, 0.2), at(0, 52, 3.6), at(0, 58, 3.6), pit(0, 77, 17.5)],
    sides: [side(6, at(-14, -31, 3, 0.8), at(-27, -29, 7, 0.6)), side(8, at(38, -10, 2.8, 0.6), at(50, -12, 7, 0.6))],
  },
  tien: {
    main: [at(0, -116, 6, -22), at(-1, -107, 2.2, -22), span(-6, -90, 2.2, -22), pit(-10, -78, 10, -22), at(1, -66, 2.2, -21), span(14, -54, 2.2, -21), pit(23, -45, 10, -21), at(20, -31, 3.2, -17), at(12, -20, 3.2, -13), pit(0, -10, 11, -12), at(-13, -4, 2.2, -12), span(-27, 5, 2.2, -12), pit(-36, 14, 9.5, -12), at(-28, 28, 3.2, -9), at(-17, 36, 3.2, -6), pit(-4, 42, 9.5, -5), at(0, 56, 4.2, -2), at(0, 65, 4.2, 0), pit(0, 87, 20)],
    sides: [side(6, at(36, -42, 2.2, -21), span(51, -38, 2.2, -21), at(60, -36, 7.5, -21)), side(9, at(13, -3, 2.2, -12), span(27, 5, 2.2, -12), at(36, 11, 7, -12))],
  },
  /** Tiên Thành: đường lên quảng trường, hai nhánh ra đình và tháp. */
  thanh: {
    main: [at(0, -52, 7, -7), at(0, -38, 4.6, -7), at(0, -22, 5, 0), pit(0, 14, 21, 0)],
    sides: [side(3, at(27, 20, 2.4), span(43, 24, 2.4), at(53, 26, 8)), side(3, at(-27, 20, 2.4), span(-43, 24, 2.4), at(-53, 26, 8))],
  },
};
export interface Spot { x: number; z: number; r: number; bossR: number; boss: [number, number]; at: [number, number][]; /** Lối vào bãi, chỗ đội đứng khi bí cảnh bắt đầu từ bãi này. */ door: { x: number; z: number; yaw: number } }
/** Chỗ đứng trong từng bãi đánh. Vật trang trí chỉ đặt sát mép nên vòng trong luôn trống. */
export const siteSpots = (id: SiteId): Spot[] => SITES[id].main.flatMap((n, i, all) => (n.fight ? [{
  x: n.x, z: n.z, r: n.r - 0.6, bossR: n.r - 2.4, boss: [n.x, n.z + n.r * 0.38] as [number, number],
  at: [[0, 0.5], [-0.42, 0.24], [0.42, 0.24], [-0.24, 0.52], [0.24, 0.52], [0, 0.1]].map(([a, b]): [number, number] => [n.x + a * n.r, n.z + b * n.r]),
  door: { x: all[i - 1].x, z: all[i - 1].z, yaw: Math.atan2(n.x - all[i - 1].x, n.z - all[i - 1].z) },
}] : []));
/** Kết giới chắn lối vào võ đài. */
export function siteGate(id: SiteId): { x: number; z: number; hx: number; hz: number } { const l = SITES[id].main, b = l[l.length - 1], neck = l[l.length - 2]; return { x: b.x, z: b.z - Math.sqrt(b.r ** 2 - neck.r ** 2) + 0.4, hx: neck.r + 0.7, hz: 0.35 }; }

/** Ba khu của cốt truyện chính cũng là một mặt bằng, chỉ khác tên. */
export const HOME_SITE = { bamboo: 'truc', temple: 'tu', huashan: 'hoa' } as const;
type Main = keyof typeof HOME_SITE;
/** Những bãi mà bí cảnh mượn, bãi cuối là võ đài. */
const LENT: Record<Main, readonly number[]> = { bamboo: [2, 3, 4], temple: [2, 4, 5], huashan: [2, 4] };
/** site: mặt bằng khác thay cho khu gốc, khi đó mượn các bãi cuối. */
export const lentSpots = (area: Main, site?: SiteId): Spot[] => { const all = siteSpots(site ?? HOME_SITE[area]); return site ? all.slice(-LENT[area].length) : LENT[area].map((i) => all[i]); };
/** Trận của ba màn đầu. Số hiệu ghi trong bản lưu nên không đổi: trận thêm sau mang số mới dù đứng trước. */
export const MAIN_FIGHTS: Record<Main, readonly { id: number; at: number; foes?: string; boss?: 'ironPalm' | 'bloodSwordLord' }[]> = {
  bamboo: [{ id: 0, at: 0, foes: 'bb' }, { id: 3, at: 1, foes: 'ba' }, { id: 1, at: 2, foes: 'bba' }, { id: 4, at: 3, foes: 'bab' }, { id: 2, at: 4, foes: 'bbas' }],
  temple: [{ id: 0, at: 0, foes: 'bbaa' }, { id: 3, at: 1, foes: 'bbb' }, { id: 1, at: 2, foes: 'ssba' }, { id: 4, at: 3, foes: 'sbb' }, { id: 5, at: 4, foes: 'saa' }, { id: 2, at: 5, boss: 'ironPalm' }],
  huashan: [{ id: 0, at: 0, foes: 'ss' }, { id: 2, at: 1, foes: 'sa' }, { id: 3, at: 2, foes: 'sss' }, { id: 4, at: 3, foes: 'ssa' }, { id: 1, at: 4, boss: 'bloodSwordLord' }],
};
export const isMain = (v: string): v is Main => Object.hasOwn(HOME_SITE, v);
/** Mặt bằng của nơi đang đứng, null là nơi không có mặt bằng (động phủ, màn hình chính). */
export const siteAt = (areaId: string, caveSite: SiteId | null): SiteId | null => caveSite ?? (isMain(areaId) ? HOME_SITE[areaId] : areaId === 'town' ? 'thanh' : null);
/** Đường đi trên mặt bằng từ chỗ đứng tới đích, qua đúng các nút nối nhau: nhánh rẽ phải quay về đường chính trước. Điểm cuối là đích. */
export function routeOn(id: SiteId, fx: number, fz: number, tx: number, tz: number): { x: number; z: number; r: number }[] {
  const { main, sides } = SITES[id], all = [...main.map((n, i) => ({ n, s: -1, i })), ...sides.flatMap((q, s) => q.nodes.map((n, i) => ({ n, s, i })))];
  const near = (x: number, z: number): (typeof all)[number] => all.reduce((b, q) => (Math.hypot(q.n.x - x, q.n.z - z) - q.n.r < Math.hypot(b.n.x - x, b.n.z - z) - b.n.r ? q : b));
  const a = near(fx, fz), b = near(tx, tz), end = { x: tx, z: tz, r: 1 };
  if (a === b) return [end];
  if (a.s >= 0 && a.s === b.s) { const l = sides[a.s].nodes, k = Math.sign(b.i - a.i), out = []; for (let i = a.i; i !== b.i + k; i += k) out.push(l[i]); return [...out, end]; }
  const out: { x: number; z: number; r: number }[] = [], i0 = a.s < 0 ? a.i : sides[a.s].from, i1 = b.s < 0 ? b.i : sides[b.s].from;
  if (a.s >= 0) for (let i = a.i; i >= 0; i--) out.push(sides[a.s].nodes[i]);
  for (let i = i0; ; i += Math.sign(i1 - i0)) { out.push(main[i]); if (i === i1) break; }
  if (b.s >= 0) for (let i = 0; i <= b.i; i++) out.push(sides[b.s].nodes[i]);
  return [...out, end];
}
/** Khung chữ nhật ôm trọn mặt bằng, chừa lề. */
export function siteFrame(id: SiteId, pad = 9): { x0: number; x1: number; z0: number; z1: number } {
  const l = [...SITES[id].main, ...SITES[id].sides.flatMap((s) => s.nodes)];
  return { x0: Math.min(...l.map((n) => n.x - n.r)) - pad, x1: Math.max(...l.map((n) => n.x + n.r)) + pad, z0: Math.min(...l.map((n) => n.z - n.r)) - pad, z1: Math.max(...l.map((n) => n.z + n.r)) + pad };
}
