import { atk } from './attack';
import type { AttackDef, EnemyDef, EnemyKind } from './types';

/** Phản diện của mười màn sau Hoa Sơn: năm loại quân và mười Boss. Lấy đà tối thiểu 0.4 giây, đòn NGUY tối thiểu 0.7 giây. */
export type VillainKind = Extract<EnemyKind, 'spearman' | 'brute' | 'witch' | 'wraith' | 'puppet' | 'windKing' | 'ferryman' | 'snowGeneral' | 'boneLord' | 'sandQueen' | 'flameLord' | 'thunderSage' | 'demonPriest' | 'netherKing' | 'fallenGod'>;
type Shot = NonNullable<AttackDef['projectile']>;
const dart = (count: number, spread: number, speed = 21, radius = 0.28): Shot => ({ type: 'dart', speed, life: 1.3, count, spread, radius });
const wave = (count: number, spread: number, speed = 16, radius = 1.05): Shot => ({ type: 'crescent', speed, life: 1.4, count, spread, radius });
const storm = (id: string, count: number, radius: number, spread: number, damage: number, cooldown = 7): AttackDef => atk({ id, clip: 'summon', windup: 0.95, active: 0.1, recovery: 0.8, damage: 0, posture: 0, lunge: 0, range: 26, weight: 2, cooldown, storm: { count, radius, spread, delay: 0.95, damage } });
const nova = (id: string, radius: number, damage = 1.5): AttackDef => atk({ id, clip: 'slam', kind: 'danger', windup: 1.05, active: 0.12, recovery: 1.1, damage, posture: 36, lunge: 0, range: radius, weight: 3, knockback: 8, hitStop: 0.12, cooldown: 4.2, aoe: { radius, forward: 0 } });
const ring = (id: string, count: number): AttackDef => atk({ id, clip: 'spin', windup: 0.85, active: 0.1, recovery: 0.7, damage: 0.6, posture: 9, lunge: 0, range: 16, weight: 3, cooldown: 4, projectile: { type: 'dart', speed: 13, life: 1.6, count, spread: (Math.PI * 2 * (count - 1)) / count, radius: 0.27 } });
const boss = { boss: true, flinch: 0, aggro: 40, stones: 280, postureRegen: 10 } as const, foe = { boss: false, aggro: 16, postureRegen: 9 } as const;

export const VILLAINS: Record<VillainKind, EnemyDef> = {
  spearman: {
    ...foe, kind: 'spearman', name: 'Trường Thương Vệ', element: 'kim', hp: 165, posture: 72, attack: 23, walk: 2, run: 4.4, radius: 0.42, height: 1.9, scale: 1.02, preferred: 3.1, stones: 42, flinch: 0.8,
    attacks: [
      atk({ id: 'spear_jab', clip: 'thrust', windup: 0.52, active: 0.16, recovery: 0.3, damage: 0.85, lunge: 1.6, range: 4, weight: 3, next: 'spear_jab2' }),
      atk({ id: 'spear_jab2', clip: 'thrust', windup: 0.4, active: 0.16, recovery: 0.8, damage: 0.95, lunge: 1.8, range: 0, weight: 0 }),
      atk({ id: 'spear_sweep', clip: 'sweep', kind: 'heavy', windup: 0.72, active: 0.2, recovery: 0.8, damage: 1.2, posture: 28, lunge: 0.8, range: 3.6, weight: 2, knockback: 6, cooldown: 2.2 }),
      atk({ id: 'spear_charge', clip: 'thrust', kind: 'danger', windup: 0.82, active: 0.2, recovery: 0.95, damage: 1.6, posture: 32, lunge: 6.5, minRange: 3.5, range: 9, weight: 1, knockback: 6, cooldown: 4.5 }),
    ],
  },
  brute: {
    ...foe, kind: 'brute', name: 'Cuồng Đao Khách', element: 'tho', hp: 260, posture: 110, attack: 27, walk: 1.8, run: 4, radius: 0.56, height: 2.1, scale: 1.18, preferred: 2.6, stones: 52, flinch: 0.3,
    attacks: [
      atk({ id: 'brute_chop', clip: 'chop', kind: 'heavy', windup: 0.78, active: 0.15, recovery: 0.75, damage: 1.25, posture: 30, lunge: 1.5, range: 3.4, weight: 3, knockback: 5 }),
      atk({ id: 'brute_spin', clip: 'spin', windup: 0.62, active: 0.34, recovery: 0.8, damage: 1, posture: 24, lunge: 1.8, range: 3.4, weight: 2, cooldown: 2 }),
      atk({ id: 'brute_leap', clip: 'leapSlam', kind: 'heavy', windup: 0.95, active: 0.12, recovery: 1, damage: 1.3, posture: 32, lunge: 6, minRange: 4, range: 10, weight: 2, knockback: 6, cooldown: 4, aoe: { radius: 2.9, forward: 0 } }),
    ],
  },
  witch: {
    ...foe, kind: 'witch', name: 'Ma Cơ', element: 'hoa', hp: 130, posture: 52, attack: 21, walk: 2.1, run: 4.4, radius: 0.4, height: 1.85, scale: 1, aggro: 19, preferred: 9, stones: 48, flinch: 1,
    attacks: [
      atk({ id: 'witch_wave', clip: 'waveCast', windup: 0.85, active: 0.08, recovery: 0.6, damage: 0.8, posture: 14, lunge: 0, minRange: 3, range: 17, weight: 3, cooldown: 2, projectile: wave(1, 0, 14, 0.9) }),
      atk({ id: 'witch_fan', clip: 'seal', windup: 0.95, active: 0.08, recovery: 0.7, damage: 0.65, posture: 9, lunge: 0, minRange: 3, range: 14, weight: 2, cooldown: 2.8, projectile: dart(4, 0.7, 17) }),
      { ...storm('witch_storm', 4, 1.6, 3.6, 0.7, 6), weight: 1 },
      atk({ id: 'witch_push', clip: 'palmLeft', windup: 0.45, active: 0.14, recovery: 0.6, damage: 0.6, lunge: 0.6, range: 2.4, weight: 3, knockback: 8, cooldown: 2 }),
    ],
  },
  wraith: {
    ...foe, kind: 'wraith', name: 'Câu Hồn Sứ', element: 'thuy', hp: 145, posture: 58, attack: 25, walk: 2.4, run: 5.2, radius: 0.4, height: 1.9, scale: 1.04, preferred: 2.6, stones: 50, flinch: 0.9,
    attacks: [
      atk({ id: 'wraith_reap', clip: 'sweep', windup: 0.62, active: 0.2, recovery: 0.65, damage: 1.05, posture: 20, lunge: 1.9, range: 3.6, weight: 3 }),
      atk({ id: 'wraith_hook', clip: 'chop', kind: 'heavy', windup: 0.78, active: 0.15, recovery: 0.8, damage: 1.2, posture: 26, lunge: 1.6, range: 3.4, weight: 2, cooldown: 2 }),
      atk({ id: 'wraith_soul', clip: 'spin', kind: 'danger', windup: 0.85, active: 0.3, recovery: 0.95, damage: 1.5, posture: 30, lunge: 4.5, minRange: 2, range: 7, weight: 1, cooldown: 4.2 }),
    ],
  },
  puppet: {
    ...foe, kind: 'puppet', name: 'Thi Khôi', element: 'moc', hp: 300, posture: 130, attack: 24, walk: 1.3, run: 2.8, radius: 0.5, height: 1.95, scale: 1.08, preferred: 2.2, stones: 46, flinch: 0.2,
    attacks: [
      atk({ id: 'puppet_claw', clip: 'palmLeft', windup: 0.7, active: 0.16, recovery: 0.3, damage: 0.95, posture: 20, lunge: 1.3, range: 2.8, weight: 3, bladeRadius: 0.5, next: 'puppet_claw2' }),
      atk({ id: 'puppet_claw2', clip: 'palmRight', windup: 0.5, active: 0.16, recovery: 0.9, damage: 1.05, posture: 22, lunge: 1.3, range: 0, weight: 0, bladeRadius: 0.5 }),
      atk({ id: 'puppet_slam', clip: 'slam', kind: 'danger', windup: 1.15, active: 0.12, recovery: 1.2, damage: 1.4, posture: 30, lunge: 0, range: 3, weight: 1, knockback: 6, cooldown: 5, aoe: { radius: 3.2, forward: 0.5 } }),
    ],
  },
  windKing: {
    ...boss, kind: 'windKing', name: 'Hắc Phong Trại Chủ', title: 'Một Đao Chẻ Núi', element: 'tho', hp: 2900, posture: 250, attack: 32, walk: 2, run: 4.6, radius: 0.62, height: 2.3, scale: 1.3, preferred: 2.8,
    attacks: [
      atk({ id: 'wind_chop', clip: 'chop', kind: 'heavy', windup: 0.7, active: 0.15, recovery: 0.3, damage: 1, posture: 28, lunge: 2, range: 4, weight: 3, knockback: 5, next: 'wind_sweep' }),
      atk({ id: 'wind_sweep', clip: 'sweep', windup: 0.46, active: 0.2, recovery: 0.8, damage: 1.05, posture: 24, lunge: 1.6, range: 0, weight: 0 }),
      atk({ id: 'wind_spin', clip: 'spin', windup: 0.66, active: 0.36, recovery: 0.75, damage: 1.05, posture: 26, lunge: 3.4, range: 5, weight: 2, cooldown: 2 }),
      atk({ id: 'wind_leap', clip: 'leapSlam', kind: 'danger', windup: 1, active: 0.12, recovery: 1.1, damage: 1.6, posture: 38, lunge: 8, minRange: 4.5, range: 13, weight: 3, knockback: 8, hitStop: 0.12, cooldown: 3.6, aoe: { radius: 4, forward: 0 } }),
    ],
    rage: { cry: 'Hắc Phong Cuồng Nộ', speed: 1.16, call: ['brute'], attacks: [atk({ id: 'wind_gale', clip: 'sweep', windup: 0.78, active: 0.08, recovery: 0.7, damage: 0.9, posture: 20, lunge: 0, minRange: 3.5, range: 20, weight: 4, cooldown: 2, projectile: wave(3, 0.95) })] },
  },
  ferryman: {
    ...boss, kind: 'ferryman', name: 'Vong Xuyên Đò Chủ', title: 'Người Chèo Đò Không Khách Về', element: 'thuy', hp: 2700, posture: 230, attack: 33, walk: 2.4, run: 5.4, radius: 0.5, height: 2.2, scale: 1.24, preferred: 3,
    attacks: [
      atk({ id: 'ferry_reap', clip: 'sweep', windup: 0.56, active: 0.2, recovery: 0.24, damage: 0.95, posture: 22, lunge: 2.4, range: 4.4, weight: 4, next: 'ferry_reap2' }),
      atk({ id: 'ferry_reap2', clip: 'chop', kind: 'heavy', windup: 0.56, active: 0.16, recovery: 0.85, damage: 1.15, posture: 28, lunge: 2, range: 0, weight: 0, knockback: 5 }),
      atk({ id: 'ferry_soul', clip: 'thrust', kind: 'danger', windup: 0.85, active: 0.2, recovery: 0.95, damage: 1.6, posture: 34, lunge: 8, minRange: 3.5, range: 11, weight: 3, knockback: 6, cooldown: 3 }),
      atk({ id: 'ferry_tide', clip: 'waveCast', windup: 0.74, active: 0.08, recovery: 0.6, damage: 0.8, posture: 16, lunge: 0, minRange: 4, range: 20, weight: 3, cooldown: 2, projectile: wave(2, 0.5, 14, 1.15) }),
    ],
    rage: { cry: 'Vạn Hồn Qua Sông', speed: 1.18, call: ['wraith', 'wraith'], attacks: [storm('ferry_flood', 9, 1.8, 6, 0.8), ring('ferry_lost', 14)] },
  },
  snowGeneral: {
    ...boss, kind: 'snowGeneral', name: 'Tuyết Vực Thương Thần', title: 'Kẻ Giữ Thành Không', element: 'thuy', hp: 3000, posture: 240, attack: 34, walk: 2.3, run: 5.4, radius: 0.48, height: 2.1, scale: 1.18, preferred: 3.6,
    attacks: [
      atk({ id: 'snow_jab', clip: 'thrust', windup: 0.48, active: 0.15, recovery: 0.16, damage: 0.75, lunge: 2, range: 4.8, weight: 4, next: 'snow_jab2' }),
      atk({ id: 'snow_jab2', clip: 'thrust', windup: 0.4, active: 0.15, recovery: 0.16, damage: 0.75, lunge: 1.8, range: 0, weight: 0, next: 'snow_jab3' }),
      atk({ id: 'snow_jab3', clip: 'sweep', kind: 'heavy', windup: 0.55, active: 0.2, recovery: 0.85, damage: 1.2, posture: 30, lunge: 1.4, range: 0, weight: 0, knockback: 7 }),
      atk({ id: 'snow_line', clip: 'thrust', kind: 'danger', windup: 0.88, active: 0.2, recovery: 1, damage: 1.7, posture: 38, lunge: 9, minRange: 4, range: 12, weight: 3, knockback: 8, cooldown: 3 }),
      atk({ id: 'snow_fan', clip: 'waveCast', windup: 0.72, active: 0.08, recovery: 0.6, damage: 0.7, posture: 12, lunge: 0, minRange: 4, range: 20, weight: 2, cooldown: 2.4, projectile: dart(6, 0.95, 22) }),
    ],
    rage: { cry: 'Băng Phong Thiên Lý', speed: 1.15, attacks: [storm('snow_ice', 10, 1.8, 6, 0.85), nova('snow_nova', 5.2)] },
  },
  boneLord: {
    ...boss, kind: 'boneLord', name: 'Cốt Ma Lão Tổ', title: 'Vạn Cốt Quy Nhất', element: 'moc', hp: 3600, posture: 290, attack: 34, walk: 1.7, run: 3.9, radius: 0.76, height: 2.6, scale: 1.46, preferred: 2.8,
    attacks: [
      atk({ id: 'bone_left', clip: 'palmLeft', kind: 'heavy', windup: 0.66, active: 0.16, recovery: 0.3, damage: 1, posture: 26, lunge: 1.8, range: 3.8, weight: 3, bladeRadius: 0.72, knockback: 5, next: 'bone_right' }),
      atk({ id: 'bone_right', clip: 'palmRight', kind: 'heavy', windup: 0.55, active: 0.16, recovery: 0.85, damage: 1.2, posture: 32, lunge: 1.8, range: 0, weight: 0, bladeRadius: 0.72, knockback: 7 }),
      atk({ id: 'bone_spike', clip: 'slam', windup: 0.92, active: 0.1, recovery: 0.8, damage: 0, posture: 0, lunge: 0, range: 24, weight: 3, cooldown: 5.5, storm: { count: 8, radius: 1.9, spread: 5.5, delay: 0.95, damage: 0.85 } }),
      nova('bone_slam', 4.8),
    ],
    rage: { cry: 'Bạch Cốt Sinh Binh', speed: 1.14, call: ['puppet', 'puppet'], attacks: [atk({ id: 'bone_leap', clip: 'leapSlam', kind: 'danger', windup: 1, active: 0.12, recovery: 1.1, damage: 1.7, posture: 40, lunge: 8.5, minRange: 4, range: 14, weight: 4, knockback: 9, cooldown: 3.6, aoe: { radius: 4.4, forward: 0 } })] },
  },
  sandQueen: {
    ...boss, kind: 'sandQueen', name: 'Sa Hải Yêu Cơ', title: 'Mỹ Nhân Dưới Cồn Cát', element: 'kim', hp: 3900, posture: 230, attack: 34, walk: 2.6, run: 6, radius: 0.44, height: 2, scale: 1.14, preferred: 2.4,
    attacks: [
      atk({ id: 'sand_double', clip: 'doubleStab', windup: 0.46, active: 0.22, recovery: 0.2, damage: 0.85, lunge: 2.2, range: 3.4, weight: 4, next: 'sand_spin' }),
      atk({ id: 'sand_spin', clip: 'spin', windup: 0.4, active: 0.32, recovery: 0.75, damage: 0.95, posture: 22, lunge: 2.2, range: 0, weight: 0 }),
      atk({ id: 'sand_fan', clip: 'stab', windup: 0.62, active: 0.08, recovery: 0.55, damage: 0.6, posture: 9, lunge: 0, minRange: 4, range: 18, weight: 3, cooldown: 1.9, projectile: dart(7, 1.1, 22) }),
      atk({ id: 'sand_fang', clip: 'thrust', kind: 'danger', windup: 0.78, active: 0.2, recovery: 0.9, damage: 1.6, posture: 34, lunge: 8, minRange: 3, range: 11, weight: 3, cooldown: 2.8 }),
    ],
    rage: { cry: 'Hoàng Sa Phệ Cốt', speed: 1.2, call: ['assassin', 'assassin'], attacks: [ring('sand_ring', 16), storm('sand_pit', 9, 1.9, 5.5, 0.85)] },
  },
  flameLord: {
    ...boss, kind: 'flameLord', name: 'Hỏa Lô Tà Quân', title: 'Người Luyện Thân Trong Lửa', element: 'hoa', hp: 3300, posture: 250, attack: 36, walk: 2.3, run: 5.6, radius: 0.48, height: 2.1, scale: 1.18, preferred: 2.8,
    attacks: [
      atk({ id: 'flame_s1', clip: 'slash1', windup: 0.44, active: 0.13, recovery: 0.14, damage: 0.85, lunge: 2, range: 3.8, weight: 4, next: 'flame_s2' }),
      atk({ id: 'flame_s2', clip: 'slash2', windup: 0.4, active: 0.13, recovery: 0.16, damage: 0.85, lunge: 1.8, range: 0, weight: 0, next: 'flame_s3' }),
      atk({ id: 'flame_s3', clip: 'slash3', kind: 'heavy', windup: 0.5, active: 0.14, recovery: 0.85, damage: 1.3, posture: 30, lunge: 2.6, range: 0, weight: 0, knockback: 6 }),
      atk({ id: 'flame_wave', clip: 'waveCast', windup: 0.66, active: 0.08, recovery: 0.55, damage: 0.85, posture: 18, lunge: 0, minRange: 4, range: 22, weight: 3, cooldown: 1.8, projectile: wave(3, 0.8, 17) }),
      nova('flame_burst', 5),
    ],
    rage: { cry: 'Lô Hỏa Thuần Thanh', speed: 1.17, attacks: [storm('flame_rain', 13, 1.8, 6.5, 0.85, 6), atk({ id: 'flame_leap', clip: 'leapSlam', kind: 'danger', windup: 0.98, active: 0.12, recovery: 1.05, damage: 1.7, posture: 40, lunge: 9, minRange: 4, range: 14, weight: 3, knockback: 9, cooldown: 3.6, aoe: { radius: 4.4, forward: 0 } })] },
  },
  thunderSage: {
    ...boss, kind: 'thunderSage', name: 'Tử Điện Lôi Quân', title: 'Một Thương Dẫn Chín Tầng Sét', element: 'kim', hp: 3300, posture: 240, attack: 37, walk: 2.5, run: 6.2, radius: 0.48, height: 2.1, scale: 1.18, preferred: 3.4,
    attacks: [
      atk({ id: 'bolt_jab', clip: 'thrust', windup: 0.44, active: 0.15, recovery: 0.14, damage: 0.8, lunge: 2.4, range: 5, weight: 4, next: 'bolt_spin' }),
      atk({ id: 'bolt_spin', clip: 'spin', windup: 0.44, active: 0.34, recovery: 0.8, damage: 1.05, posture: 26, lunge: 2.4, range: 0, weight: 0 }),
      atk({ id: 'bolt_dash', clip: 'thrust', kind: 'danger', windup: 0.76, active: 0.2, recovery: 0.4, damage: 1.45, posture: 34, lunge: 10, minRange: 4, range: 13, weight: 4, cooldown: 2.8, next: 'bolt_dash2' }),
      atk({ id: 'bolt_dash2', clip: 'thrust', kind: 'danger', windup: 0.72, active: 0.2, recovery: 0.95, damage: 1.45, posture: 34, lunge: 8, range: 0, weight: 0 }),
      storm('bolt_call', 8, 1.7, 5.5, 0.85, 6),
    ],
    rage: { cry: 'Cửu Tiêu Lôi Kiếp', speed: 1.2, attacks: [storm('bolt_sea', 14, 1.7, 7, 0.85, 6), ring('bolt_ring', 16)] },
  },
  demonPriest: {
    ...boss, kind: 'demonPriest', name: 'Thiên Ma Tế Tư', title: 'Tiếng Tụng Dưới Điện Đen', element: 'hoa', hp: 3300, posture: 220, attack: 37, walk: 2.4, run: 5.4, radius: 0.46, height: 2.1, scale: 1.18, preferred: 8,
    attacks: [
      atk({ id: 'priest_wave', clip: 'waveCast', windup: 0.62, active: 0.08, recovery: 0.24, damage: 0.8, posture: 16, lunge: 0, minRange: 3, range: 24, weight: 4, cooldown: 1.4, next: 'priest_wave2', projectile: wave(3, 0.7, 16, 0.95) }),
      atk({ id: 'priest_wave2', clip: 'waveCast', windup: 0.46, active: 0.08, recovery: 0.6, damage: 0.8, posture: 16, lunge: 0, range: 0, weight: 0, projectile: wave(2, 0.4, 19, 0.95) }),
      atk({ id: 'priest_seal', clip: 'seal', windup: 0.8, active: 0.08, recovery: 0.6, damage: 0.65, posture: 9, lunge: 0, minRange: 3, range: 18, weight: 3, cooldown: 2, projectile: dart(8, 1.3, 19) }),
      atk({ id: 'priest_push', clip: 'skyPalm', kind: 'heavy', windup: 0.6, active: 0.16, recovery: 0.6, damage: 0.9, posture: 26, lunge: 1, range: 3.2, weight: 5, knockback: 12, cooldown: 2, bladeRadius: 0.8 }),
      storm('priest_rain', 10, 1.7, 6, 0.85, 6),
    ],
    rage: { cry: 'Vạn Ma Triều Bái', speed: 1.16, call: ['witch', 'spearman'], attacks: [nova('priest_nova', 5.6, 1.6), ring('priest_ring', 18)] },
  },
  netherKing: {
    ...boss, kind: 'netherKing', name: 'Cửu U Minh Vương', title: 'Vua Của Kẻ Đã Khuất', element: 'thuy', hp: 4400, posture: 300, attack: 39, walk: 2.2, run: 5.2, radius: 0.58, height: 2.5, scale: 1.4, preferred: 3.2,
    attacks: [
      atk({ id: 'nether_reap', clip: 'sweep', kind: 'heavy', windup: 0.62, active: 0.2, recovery: 0.2, damage: 1.05, posture: 28, lunge: 2.4, range: 5, weight: 4, knockback: 4, next: 'nether_reap2' }),
      atk({ id: 'nether_reap2', clip: 'spin', windup: 0.46, active: 0.34, recovery: 0.22, damage: 1, posture: 24, lunge: 2, range: 0, weight: 0, next: 'nether_chop' }),
      atk({ id: 'nether_chop', clip: 'chop', kind: 'danger', windup: 0.74, active: 0.16, recovery: 1, damage: 1.7, posture: 40, lunge: 2.6, range: 0, weight: 0, knockback: 8 }),
      atk({ id: 'nether_tide', clip: 'waveCast', windup: 0.7, active: 0.08, recovery: 0.6, damage: 0.9, posture: 18, lunge: 0, minRange: 4, range: 22, weight: 3, cooldown: 1.8, projectile: wave(3, 0.75, 17, 1.2) }),
      atk({ id: 'nether_leap', clip: 'leapSlam', kind: 'danger', windup: 0.98, active: 0.12, recovery: 1.05, damage: 1.7, posture: 40, lunge: 9, minRange: 5, range: 14, weight: 3, knockback: 9, cooldown: 3.6, aoe: { radius: 4.6, forward: 0 } }),
    ],
    rage: { cry: 'Bách Quỷ Dạ Hành', speed: 1.16, call: ['wraith', 'wraith', 'puppet'], attacks: [storm('nether_grave', 13, 1.9, 6.5, 0.9, 6), ring('nether_ring', 18)] },
  },
  fallenGod: {
    ...boss, kind: 'fallenGod', name: 'Trụy Tiên Đế Quân', title: 'Kẻ Từng Ngồi Trên Chín Tầng Trời', element: 'kim', hp: 5600, posture: 330, attack: 42, walk: 2.6, run: 6.4, radius: 0.5, height: 2.2, scale: 1.24, preferred: 2.8, stones: 600,
    attacks: [
      atk({ id: 'god_s1', clip: 'slash1', windup: 0.42, active: 0.13, recovery: 0.12, damage: 0.8, lunge: 2.2, range: 4, weight: 4, next: 'god_s2' }),
      atk({ id: 'god_s2', clip: 'slash2', windup: 0.4, active: 0.13, recovery: 0.12, damage: 0.8, lunge: 2, range: 0, weight: 0, next: 'god_s3' }),
      atk({ id: 'god_s3', clip: 'spin', windup: 0.42, active: 0.32, recovery: 0.16, damage: 0.95, posture: 24, lunge: 2.4, range: 0, weight: 0, next: 'god_s4' }),
      atk({ id: 'god_s4', clip: 'slash3', kind: 'danger', windup: 0.72, active: 0.14, recovery: 1, damage: 1.7, posture: 40, lunge: 3.4, range: 0, weight: 0, knockback: 8, hitStop: 0.12 }),
      atk({ id: 'god_wave', clip: 'waveCast', windup: 0.56, active: 0.08, recovery: 0.5, damage: 0.85, posture: 18, lunge: 0, minRange: 4, range: 24, weight: 3, cooldown: 1.5, projectile: wave(3, 0.7, 20) }),
      atk({ id: 'god_pierce', clip: 'thrust', kind: 'danger', windup: 0.78, active: 0.2, recovery: 0.95, damage: 1.7, posture: 40, lunge: 11, minRange: 4, range: 14, weight: 3, knockback: 7, cooldown: 2.8 }),
      storm('god_swords', 10, 1.8, 6, 0.9, 6),
    ],
    rage: { cry: 'Tiên Giới Sụp Đổ', speed: 1.2, call: ['swordsman', 'spearman'], attacks: [storm('god_fall', 16, 1.8, 7.5, 0.9, 6), nova('god_nova', 6, 1.7), ring('god_ring', 20)] },
  },
};
