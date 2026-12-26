import { ENEMIES, TOWER } from './balance';
import type { Mods, Rank } from './build';
import { TAU } from './math';
import type { EnemyKind } from './types';

/** Luật Vạn Ma Tháp, chỉ gồm hàm thuần: tầng nào gặp ai, mạnh bao nhiêu, rơi bao nhiêu. Tầng đếm từ 1. */
export interface Floor { n: number; boss: boolean; foes: EnemyKind[] }

/** Đội hình mở đầu của bốn tầng thường trong mỗi chặng. */
const SQUADS: EnemyKind[][] = [
  ['bandit', 'bandit', 'bandit'], ['bandit', 'bandit', 'archer'], ['assassin', 'assassin', 'bandit'], ['archer', 'archer', 'assassin', 'bandit'],
];
/** Quân thêm vào theo từng chặng, lần lượt từ trái sang. */
const EXTRAS: EnemyKind[] = ['bandit', 'archer', 'assassin'];

export function floorOf(n: number): Floor {
  const stage = Math.floor((n - 1) / TOWER.bossEvery), step = (n - 1) % TOWER.bossEvery, boss = step === TOWER.bossEvery - 1;
  // Hai Boss thay phiên; từ chặng thứ ba Boss có thêm thuộc hạ
  const foes: EnemyKind[] = boss ? [stage % 2 === 0 ? 'ironPalm' : 'bloodSwordLord'] : [...SQUADS[step % SQUADS.length]];
  const extra = boss ? Math.min(TOWER.maxGuards, Math.max(0, stage - 1)) : stage;
  for (let i = 0; i < extra && foes.length < TOWER.maxFoes; i++) foes.push(EXTRAS[(i + step) % EXTRAS.length]);
  return { n, boss, foes };
}
/** Độ mạnh của địch, cùng thang với số lần hành tẩu lại (xem CYCLE). */
export const floorPower = (n: number): number => TOWER.power * (n - 1) + TOWER.surge * (n - 1) ** 2;
/** Boss vừa hạ gần nhất là mốc: lần sau vào thẳng tầng ngay trên mốc đó. */
export const startFloor = (best: number): number => Math.floor(best / TOWER.bossEvery) * TOWER.bossEvery + 1;
export const towerOpen = (p: { cleared: readonly string[]; cycle: number; tower: number }): boolean => p.tower > 0 || p.cycle > 0 || p.cleared.includes(TOWER.gateKeeper);
/** Chỗ địch thứ i hiện ra: dàn vòng cung phía đối diện người chơi, toward là hướng từ tâm võ đài tới người chơi. */
export function spawnSpot(i: number, count: number, toward: number): { x: number; z: number } {
  const a = toward + Math.PI + (count > 1 ? (i / (count - 1) - 0.5) * TAU * TOWER.arc : 0);
  return { x: TOWER.arena.x + Math.sin(a) * TOWER.arena.spawn, z: TOWER.arena.z + Math.cos(a) * TOWER.arena.spawn };
}
export const towerStones = (reward: number): number => Math.max(1, Math.round(reward * TOWER.stones));
/** Mọi loại địch có thể gặp, dùng để dựng sẵn shader. */
export const TOWER_KINDS = Object.keys(ENEMIES) as EnemyKind[];

/** Chúc phúc: qua mỗi tầng được chọn một trong ba thẻ, giữ tới hết lượt leo. Cùng thẻ cộng dồn tối đa ba lần. */
export interface Boon { name: string; desc: string; rank: Rank; mods: Partial<Mods> }
export const BOONS = {
  kiem: { name: 'Kiếm Ý Tăng Trưởng', desc: 'Công lực +10%.', rank: 'phàm', mods: { attack: 0.1 } },
  than: { name: 'Thân Như Bàn Thạch', desc: 'Sinh lực +14%.', rank: 'phàm', mods: { hp: 0.14 } },
  phap: { name: 'Pháp Lực Vô Biên', desc: 'Uy lực chiêu +12%.', rank: 'phàm', mods: { skill: 0.12 } },
  tuyen: { name: 'Linh Tuyền Bất Tận', desc: 'Hồi nội lực +25%, nội lực +10%.', rank: 'phàm', mods: { regen: 0.25, mp: 0.1 } },
  phong: { name: 'Thuận Phong', desc: 'Chạy +7%, ra đòn +5%.', rank: 'phàm', mods: { move: 0.07, haste: 0.05 } },
  giap: { name: 'Huyền Giáp', desc: 'Giảm 6% sát thương nhận vào.', rank: 'phàm', mods: { reduce: 0.06 } },
  sat: { name: 'Sát Cơ', desc: 'Chí mạng +8%.', rank: 'linh', mods: { crit: 0.08 } },
  huyet: { name: 'Huyết Chiến', desc: 'Hút 2% máu mỗi đòn trúng.', rank: 'linh', mods: { leech: 0.02 } },
  tien: { name: 'Tốc Chú', desc: 'Hồi chiêu nhanh hơn 10%.', rank: 'linh', mods: { cooldown: 0.1 } },
  loi: { name: 'Thiên Lôi Trợ Chiến', desc: 'Chém trúng có thêm 12% dẫn sét.', rank: 'linh', mods: { thunder: 0.12 } },
  kiemlinh: { name: 'Kiếm Linh Hiện Thế', desc: 'Thêm một linh kiếm tự bay theo đánh địch.', rank: 'tiên', mods: { spirits: 1 } },
  tuyet: { name: 'Tuyệt Xứ Phùng Sinh', desc: 'Máu dưới 30%: sát thương +40%. Hạ địch hồi 3% máu.', rank: 'tiên', mods: { desperate: 0.4, feast: 0.03 } },
} satisfies Record<string, Boon>;
export type BoonId = keyof typeof BOONS;
export const BOON_IDS = Object.keys(BOONS) as BoonId[];
export function boonOffer(taken: readonly BoonId[], r: () => number, boss = false): BoonId[] {
  const pool = BOON_IDS.filter((b) => taken.filter((t) => t === b).length < 3), out: BoonId[] = [], weight = (b: BoonId): number => ({ phàm: 6, linh: boss ? 6 : 3, tiên: boss ? 4 : 1 })[BOONS[b].rank];
  while (out.length < 3 && pool.length) { let x = r() * pool.reduce((s, b) => s + weight(b), 0), i = 0; while (i < pool.length - 1 && (x -= weight(pool[i])) >= 0) i++; out.push(pool.splice(i, 1)[0]); }
  return out;
}
