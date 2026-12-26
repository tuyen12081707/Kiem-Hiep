import type { ClipName } from '../core/types';

/**
 * Hoạt họa theo khung khóa. Hệ trục: nhân vật nhìn về +Z, tay phải ở -X.
 * Vai [x,y,z]: x âm = giơ tay ra trước/lên cao, y dương = đưa sang trái, y âm = sang phải.
 * Khuỷu x âm = gập, bàn tay x≈1.4 = kiếm thẳng theo cánh tay. Đùi x âm = đá ra trước, gối x dương = gập.
 * Trục thời gian u: 0→1 chuẩn bị, 1→2 khung sát thương, 2→3 thu chiêu. Nhờ vậy một clip dùng được cho mọi tốc độ đòn.
 */
export const JOINTS = ['body', 'hips', 'spine', 'chest', 'head', 'shR', 'elR', 'haR', 'shL', 'elL', 'haL', 'thR', 'knR', 'ftR', 'thL', 'knL', 'ftL'] as const;
export type JointName = (typeof JOINTS)[number];
export type PoseKey = Partial<Record<JointName, [number, number, number]>> & { hy?: number; by?: number };
export interface ClipKey { u: number; pose: PoseKey; ease?: 'in' | 'out' | 'io' }
export const POSE_SIZE = JOINTS.length * 3 + 2;

export const STAND: PoseKey = {
  shR: [0.12, 0, -0.33], elR: [-0.28, 0, 0], haR: [0.62, 0, 0], shL: [0.1, 0, 0.33], elL: [-0.3, 0, 0],
  thR: [-0.06, 0, 0.02], knR: [0.1, 0, 0], thL: [0.05, 0, -0.02], knL: [0.08, 0, 0],
};
const LUNGE_R: PoseKey = { thR: [-0.85, 0, -0.08], knR: [0.8, 0, 0], thL: [0.62, 0, 0.1], knL: [0.25, 0, 0], ftL: [0.5, 0, 0], hy: -0.17 };
const LUNGE_L: PoseKey = { thL: [-0.8, 0, 0.1], knL: [0.75, 0, 0], thR: [0.6, 0, -0.1], knR: [0.25, 0, 0], ftR: [0.5, 0, 0], hy: -0.15 };
const WIDE: PoseKey = { thR: [-0.35, 0, -0.32], knR: [0.55, 0, 0], thL: [-0.25, 0, 0.36], knL: [0.5, 0, 0], hy: -0.12 };
const OFF_L: PoseKey = { shL: [0.5, 0, 0.75], elL: [-0.7, 0, 0] };

export const GUARD: PoseKey = {
  ...STAND, ...WIDE, chest: [0.12, -0.25, 0], head: [0, 0.2, 0],
  shR: [-1.05, 0.55, 0], elR: [-1.25, 0, 0], haR: [0.15, 0, 0.9], shL: [-0.95, -0.35, 0.1], elL: [-1.35, 0, 0], hy: -0.12,
};

const KNEEL: PoseKey = { hy: -0.47, thR: [-1.5, 0, -0.1], knR: [1.5, 0, 0], thL: [0.05, 0, 0.1], knL: [1.62, 0, 0], ftL: [0.7, 0, 0], spine: [0.35, 0, 0], chest: [0.35, 0, 0], head: [0.45, 0, 0], shR: [-0.4, 0, -0.15], elR: [-0.2, 0, 0], haR: [1.2, 0, 0], shL: [-0.3, 0, 0.3], elL: [-0.5, 0, 0] };

const LOTUS: PoseKey = {
  hy: -0.77, thR: [-2.79, -0.84, -1.38], knR: [2.55, 0, 0], ftR: [0.8, 0, 0], thL: [-2.95, 0.85, 1.5], knL: [2.24, 0, 0], ftL: [0.8, 0, 0],
  shR: [-0.5, 0, -0.25], elR: [-0.75, 0, 0], haR: [0.6, -1.3, 0], shL: [-0.5, 0, 0.25], elL: [-0.75, 0, 0], head: [0.08, 0, 0],
};
const RIDE: PoseKey = {
  hips: [0, -0.75, 0], spine: [0.1, 0.25, 0], chest: [0.06, 0.3, 0], head: [0, 0.2, 0], thR: [-0.2, 0, -0.16], knR: [0.36, 0, 0], thL: [-0.3, 0, 0.2], knL: [0.48, 0, 0], hy: -0.07,
  shR: [0.75, 0, -0.42], elR: [-0.35, 0, 0], haR: [1.4, 0, 0], shL: [0.55, 0, 0.35], elL: [-1.3, 0, 0],
};
const SLASH1: ClipKey[] = [
  { u: 0, pose: STAND },
  { u: 1, ease: 'out', pose: { ...LUNGE_L, ...OFF_L, spine: [0, -0.4, 0], chest: [0.02, -0.75, 0], head: [0, 0.75, 0], shR: [-1.4, -0.95, 0], elR: [-0.85, 0, 0], haR: [0.75, 0, 0] } },
  { u: 2, ease: 'io', pose: { ...LUNGE_R, ...OFF_L, spine: [0.08, 0.4, 0], chest: [0.12, 0.7, 0], head: [0, -0.6, 0], shR: [-1.3, 0.85, 0], elR: [-0.12, 0, 0], haR: [1.35, 0, 0] } },
  { u: 2.45, ease: 'out', pose: { ...LUNGE_R, ...OFF_L, spine: [0.06, 0.45, 0], chest: [0.1, 0.75, 0], head: [0, -0.6, 0], shR: [-1.15, 1.05, 0], elR: [-0.4, 0, 0], haR: [1.2, 0, 0] } },
  { u: 3, ease: 'io', pose: STAND },
];
const SLASH2: ClipKey[] = [
  { u: 0, pose: STAND },
  { u: 1, ease: 'out', pose: { ...LUNGE_R, shL: [0.3, 0, 0.6], elL: [-0.6, 0, 0], spine: [0.12, 0.4, 0], chest: [0.15, 0.65, 0], head: [0, -0.6, 0], shR: [-0.75, 1.05, 0], elR: [-0.75, 0, 0], haR: [1.2, 0, 0] } },
  { u: 2, ease: 'io', pose: { ...LUNGE_L, ...OFF_L, spine: [-0.08, -0.45, 0], chest: [-0.1, -0.65, 0], head: [0, 0.7, 0], shR: [-1.95, -0.85, 0], elR: [-0.08, 0, 0], haR: [1.35, 0, 0] } },
  { u: 2.45, ease: 'out', pose: { ...LUNGE_L, ...OFF_L, spine: [-0.08, -0.45, 0], chest: [-0.1, -0.7, 0], head: [0, 0.7, 0], shR: [-2.1, -0.95, 0], elR: [-0.4, 0, 0], haR: [1.1, 0, 0] } },
  { u: 3, ease: 'io', pose: STAND },
];
const SLASH3: ClipKey[] = [
  { u: 0, pose: STAND },
  { u: 1, ease: 'out', pose: { ...LUNGE_L, spine: [-0.2, -0.1, 0], chest: [-0.35, -0.15, 0], head: [0.3, 0, 0], shR: [-2.95, -0.1, 0], elR: [-1.0, 0, 0], haR: [0.8, 0, 0], shL: [-2.5, 0.1, 0.2], elL: [-1.1, 0, 0], hy: 0.02, by: 0.12 } },
  { u: 2, ease: 'in', pose: { ...LUNGE_R, spine: [0.3, 0.1, 0], chest: [0.42, 0.1, 0], head: [-0.4, 0, 0], shR: [-0.95, 0.12, 0], elR: [-0.06, 0, 0], haR: [1.25, 0, 0], shL: [0.6, 0, 0.6], elL: [-0.4, 0, 0], hy: -0.27 } },
  { u: 2.5, ease: 'out', pose: { ...LUNGE_R, spine: [0.3, 0.1, 0], chest: [0.42, 0.1, 0], head: [-0.4, 0, 0], shR: [-0.8, 0.12, 0], elR: [-0.1, 0, 0], haR: [1.2, 0, 0], shL: [0.6, 0, 0.6], elL: [-0.4, 0, 0], hy: -0.27 } },
  { u: 3, ease: 'io', pose: STAND },
];
const THRUST: ClipKey[] = [
  { u: 0, pose: STAND },
  { u: 0.75, ease: 'out', pose: { ...LUNGE_L, spine: [0.05, -0.45, 0], chest: [0.1, -0.6, 0], head: [0, 0.95, 0], shR: [-0.55, -0.75, 0], elR: [-1.9, 0, 0], haR: [1.0, 0.3, 0], shL: [-1.45, 0.45, 0], elL: [-0.15, 0, 0] } },
  { u: 1, ease: 'io', pose: { ...LUNGE_L, spine: [0.05, -0.5, 0], chest: [0.1, -0.65, 0], head: [0, 1, 0], shR: [-0.5, -0.8, 0], elR: [-2.0, 0, 0], haR: [1.0, 0.3, 0], shL: [-1.4, 0.5, 0], elL: [-0.2, 0, 0] } },
  { u: 1.45, ease: 'in', pose: { ...LUNGE_R, spine: [0.25, 0.25, 0], chest: [0.2, 0.35, 0], head: [-0.3, -0.5, 0], shR: [-1.55, -0.5, 0], elR: [0, 0, 0], haR: [1.55, 0, 0], shL: [0.9, 0, 0.5], elL: [-0.3, 0, 0], hy: -0.24 } },
  { u: 2.4, ease: 'io', pose: { ...LUNGE_R, spine: [0.25, 0.25, 0], chest: [0.2, 0.35, 0], head: [-0.3, -0.5, 0], shR: [-1.5, -0.5, 0], elR: [-0.05, 0, 0], haR: [1.55, 0, 0], shL: [0.9, 0, 0.5], elL: [-0.3, 0, 0], hy: -0.24 } },
  { u: 3, ease: 'io', pose: STAND },
];
const SLAM_UP: PoseKey = { ...WIDE, spine: [-0.25, 0, 0], chest: [-0.4, 0, 0], head: [0.2, 0, 0], shR: [-2.95, 0.12, 0], elR: [-0.6, 0, 0], haR: [0.7, 0, 0], shL: [-2.95, -0.12, 0], elL: [-0.6, 0, 0], hy: 0 };
const SLAM_DOWN: PoseKey = { ...WIDE, spine: [0.6, 0, 0], chest: [0.65, 0, 0], head: [-0.8, 0, 0], shR: [-0.95, 0.1, 0], elR: [-0.05, 0, 0], haR: [1.3, 0, 0], shL: [-0.95, -0.1, 0], elL: [-0.05, 0, 0], hy: -0.42, thR: [-1.05, 0, -0.35], knR: [1.45, 0, 0], thL: [-0.95, 0, 0.4], knL: [1.4, 0, 0] };

export const CLIPS: Record<ClipName, ClipKey[]> = {
  slash1: SLASH1, slash2: SLASH2, slash3: SLASH3, chop: SLASH3, sweep: SLASH1, thrust: THRUST, execute: THRUST,
  waveCast: [
    { u: 0, pose: STAND },
    { u: 1, ease: 'out', pose: { ...WIDE, spine: [0.15, 0.6, 0], chest: [0.15, 0.9, 0], head: [0, -1.1, 0], shR: [-0.7, 1.2, 0], elR: [-0.9, 0, 0], haR: [1.4, 0, 0], shL: [-1.0, -0.6, 0], elL: [-1.2, 0, 0], hy: -0.25 } },
    { u: 2, ease: 'io', pose: { ...LUNGE_L, spine: [-0.05, -0.55, 0], chest: [-0.1, -0.8, 0], head: [0, 0.9, 0], shR: [-1.75, -0.95, 0], elR: [0, 0, 0], haR: [1.4, 0, 0], shL: [0.4, 0, 0.9], elL: [-0.3, 0, 0] } },
    { u: 2.5, ease: 'out', pose: { ...LUNGE_L, spine: [-0.05, -0.55, 0], chest: [-0.1, -0.8, 0], head: [0, 0.9, 0], shR: [-1.75, -1.0, 0], elR: [-0.1, 0, 0], haR: [1.4, 0, 0], shL: [0.4, 0, 0.9], elL: [-0.3, 0, 0] } },
    { u: 3, ease: 'io', pose: STAND },
  ],
  summon: [
    { u: 0, pose: STAND },
    { u: 1, ease: 'out', pose: { ...WIDE, chest: [-0.2, 0, 0], head: [-0.25, 0, 0], shR: [-3.05, 0, -0.1], elR: [-0.05, 0, 0], haR: [1.5, 0, 0], shL: [-1.25, -0.55, 0], elL: [-1.7, 0, 0], by: 0.25, hy: 0 } },
    { u: 2, ease: 'io', pose: { ...WIDE, chest: [-0.22, 0, 0], head: [-0.25, 0, 0], shR: [-3.1, 0, -0.1], elR: [0, 0, 0], haR: [1.5, 0, 0], shL: [-1.25, -0.55, 0], elL: [-1.7, 0, 0], by: 0.4, hy: 0 } },
    { u: 2.5, ease: 'in', pose: { ...LUNGE_R, chest: [0.25, 0.1, 0], shR: [-1.5, 0, 0], elR: [0, 0, 0], haR: [1.5, 0, 0], shL: [0.5, 0, 0.7], elL: [-0.4, 0, 0] } },
    { u: 3, ease: 'io', pose: STAND },
  ],
  dash: [
    { u: 0, pose: { ...LUNGE_R, spine: [0.45, 0, 0], chest: [0.4, 0, 0], head: [-0.6, 0, 0], shR: [1.05, 0, -0.35], elR: [-0.1, 0, 0], haR: [1.2, 0, 0], shL: [1.05, 0, 0.35], elL: [-0.1, 0, 0], hy: -0.28 } },
    { u: 2, ease: 'io', pose: { ...LUNGE_L, spine: [0.45, 0, 0], chest: [0.4, 0, 0], head: [-0.6, 0, 0], shR: [1.1, 0, -0.35], elR: [-0.1, 0, 0], haR: [1.2, 0, 0], shL: [1.1, 0, 0.35], elL: [-0.1, 0, 0], hy: -0.28 } },
    { u: 3, ease: 'io', pose: STAND },
  ],
  dodge: [
    { u: 0, pose: { ...WIDE, spine: [0.3, 0, 0], chest: [0.3, 0, 0], shR: [0.4, 0, -0.5], elR: [-0.8, 0, 0], haR: [0.8, 0, 0], shL: [0.4, 0, 0.5], elL: [-0.8, 0, 0], hy: -0.35 } },
    { u: 1.5, ease: 'out', pose: { ...LUNGE_L, spine: [0.25, 0.25, 0], chest: [0.35, 0.2, 0], head: [-0.4, 0, 0], shR: [0.75, 0, -0.55], elR: [-0.4, 0, 0], haR: [1, 0, 0], shL: [0.6, 0, 0.65], elL: [-0.5, 0, 0], hy: -0.38, by: 0.08 } },
    { u: 3, ease: 'io', pose: STAND },
  ],
  parry: [
    { u: 0, pose: { ...GUARD, chest: [-0.12, -0.45, 0], shR: [-1.35, 0.75, 0], elR: [-1.1, 0, 0], haR: [0.1, 0, 1.2] } },
    { u: 1.2, ease: 'out', pose: { ...GUARD, chest: [-0.05, 0.2, 0], shR: [-1.5, -0.25, 0], elR: [-0.9, 0, 0], haR: [0.2, 0, 0.3] } },
    { u: 3, ease: 'io', pose: GUARD },
  ],
  hurt: [
    { u: 0, pose: STAND },
    { u: 0.7, ease: 'out', pose: { ...LUNGE_L, spine: [-0.25, 0.3, 0], chest: [-0.4, 0.35, 0], head: [-0.3, -0.3, 0], shR: [0.3, 0, -0.7], elR: [-0.5, 0, 0], shL: [0.2, 0, 0.8], elL: [-0.6, 0, 0] } },
    { u: 3, ease: 'io', pose: STAND },
  ],
  broken: [{ u: 0, pose: STAND }, { u: 0.45, ease: 'out', pose: KNEEL }, { u: 2.7, ease: 'io', pose: { ...KNEEL, spine: [0.42, 0, 0] } }, { u: 3, ease: 'io', pose: STAND }],
  death: [
    { u: 0, pose: STAND }, { u: 0.8, ease: 'out', pose: KNEEL },
    { u: 1.9, ease: 'in', pose: { ...STAND, body: [-1.5, 0, 0], by: 0.17, shR: [-0.2, 0, -1.2], shL: [-0.2, 0, 1.1], thR: [-0.2, 0, -0.2], knR: [0.4, 0, 0], thL: [0, 0, 0.2], head: [0.1, 0.5, 0], haR: [1.3, 0, 0] } },
    { u: 3, pose: { ...STAND, body: [-1.52, 0, 0], by: 0.16, shR: [-0.2, 0, -1.25], shL: [-0.2, 0, 1.15], thR: [-0.2, 0, -0.2], knR: [0.4, 0, 0], thL: [0, 0, 0.2], head: [0.1, 0.5, 0], haR: [1.3, 0, 0] } },
  ],
  drink: [
    { u: 0, pose: STAND },
    { u: 0.9, ease: 'out', pose: { ...STAND, chest: [-0.15, 0, 0], head: [-0.35, 0, 0], shL: [-1.55, -0.4, 0], elL: [-2.15, 0, 0] } },
    { u: 2.2, ease: 'io', pose: { ...STAND, chest: [-0.2, 0, 0], head: [-0.5, 0, 0], shL: [-1.7, -0.4, 0], elL: [-2.2, 0, 0] } },
    { u: 3, ease: 'io', pose: STAND },
  ],
  meditate: [{ u: 0, pose: STAND }, { u: 1.2, ease: 'io', pose: LOTUS }, { u: 3, pose: LOTUS }],
  // Ngồi thiền lơ lửng: nhịp bay lên xuống do CharacterRig cộng thêm
  levitate: [
    { u: 0, pose: STAND },
    { u: 1.4, ease: 'io', pose: { ...LOTUS, by: 0.95 } },
    { u: 3, ease: 'io', pose: { ...LOTUS, by: 1 } },
  ],
  // Kết kiếm chỉ trước ngực, kiếm thu sau lưng rồi vung tay dẫn
  seal: [
    { u: 0, pose: STAND },
    { u: 1, ease: 'out', pose: { ...WIDE, spine: [0.05, 0.2, 0], chest: [0.05, 0.25, 0], head: [0.05, -0.35, 0], shL: [-1.25, -0.55, 0], elL: [-1.75, 0, 0], shR: [0.55, 0, -0.55], elR: [-0.35, 0, 0], haR: [1.35, 0, 0], hy: -0.12 } },
    { u: 1.6, ease: 'io', pose: { ...LUNGE_L, spine: [0.1, -0.25, 0], chest: [0.12, -0.35, 0], head: [-0.05, 0.5, 0], shL: [-1.6, 0.35, 0], elL: [-0.05, 0, 0], shR: [0.6, 0, -0.65], elR: [-0.3, 0, 0], haR: [1.35, 0, 0], hy: -0.14 } },
    { u: 2.3, pose: { ...LUNGE_L, spine: [0.1, -0.25, 0], chest: [0.12, -0.35, 0], head: [-0.05, 0.5, 0], shL: [-1.6, 0.35, 0], elL: [-0.05, 0, 0], shR: [0.6, 0, -0.65], elR: [-0.3, 0, 0], haR: [1.35, 0, 0], hy: -0.14 } },
    { u: 3, ease: 'io', pose: STAND },
  ],
  // Đứng nghiêng trên thân kiếm; độ cao do CharacterRig.lift cộng thêm
  ride: [
    { u: 0, pose: STAND },
    { u: 1, ease: 'io', pose: { ...RIDE, spine: [0.16, 0, 0] } },
    { u: 3, pose: RIDE },
  ],
  skyPalm: [
    { u: 0, pose: STAND },
    { u: 1, ease: 'out', pose: { ...WIDE, spine: [-0.15, 0.1, 0], chest: [-0.3, 0.1, 0], head: [-0.25, 0, 0], shL: [-3.0, -0.1, 0.1], elL: [-0.15, 0, 0], haL: [-1.2, 0, 0], shR: [0.35, 0, -0.7], elR: [-0.4, 0, 0], haR: [1.3, 0, 0], by: 0.3 } },
    { u: 1.8, ease: 'in', pose: { ...LUNGE_L, spine: [0.3, 0, 0], chest: [0.35, -0.1, 0], head: [-0.4, 0, 0], shL: [-1.15, 0, 0.1], elL: [-0.05, 0, 0], haL: [-1.2, 0, 0], shR: [0.6, 0, -0.7], elR: [-0.4, 0, 0], haR: [1.3, 0, 0], hy: -0.25 } },
    { u: 3, ease: 'io', pose: STAND },
  ],
  roar: [
    { u: 0, pose: STAND },
    { u: 0.8, ease: 'io', pose: { ...WIDE, spine: [0.4, 0, 0], chest: [0.5, 0, 0], head: [0.3, 0, 0], shR: [-0.6, 0.5, 0], elR: [-1.4, 0, 0], shL: [-0.6, -0.5, 0], elL: [-1.4, 0, 0], hy: -0.3 } },
    { u: 1.15, ease: 'in', pose: { ...WIDE, spine: [-0.25, 0, 0], chest: [-0.45, 0, 0], head: [-0.5, 0, 0], shR: [-0.5, -0.4, -1.35], elR: [-0.4, 0, 0], haR: [1.1, 0, 0], shL: [-0.5, 0.4, 1.35], elL: [-0.4, 0, 0], by: 0.35 } },
    { u: 2.5, pose: { ...WIDE, spine: [-0.25, 0, 0], chest: [-0.5, 0, 0], head: [-0.55, 0, 0], shR: [-0.5, -0.4, -1.4], elR: [-0.35, 0, 0], haR: [1.1, 0, 0], shL: [-0.5, 0.4, 1.4], elL: [-0.35, 0, 0], by: 0.5 } },
    { u: 3, ease: 'io', pose: STAND },
  ],
  bowShot: [
    { u: 0, pose: STAND },
    { u: 0.4, ease: 'out', pose: { ...LUNGE_L, spine: [0, -0.4, 0], chest: [0, -0.6, 0], head: [0, 0.95, 0], shL: [-1.52, 0.95, 0], elL: [0, 0, 0], shR: [-1.4, 0.35, 0], elR: [-1.3, 0, 0], hy: -0.08 } },
    { u: 1, ease: 'io', pose: { ...LUNGE_L, spine: [0, -0.45, 0], chest: [0, -0.65, 0], head: [0, 1.05, 0], shL: [-1.52, 1.05, 0], elL: [0, 0, 0], shR: [-1.45, -0.55, 0], elR: [-2.25, 0, 0], hy: -0.1 } },
    { u: 1.5, ease: 'out', pose: { ...LUNGE_L, spine: [0, -0.45, 0], chest: [0, -0.7, 0], head: [0, 1.1, 0], shL: [-1.52, 1.1, 0], elL: [0, 0, 0], shR: [-1.1, -1.2, 0], elR: [-0.9, 0, 0], hy: -0.1 } },
    { u: 3, ease: 'io', pose: STAND },
  ],
  stab: THRUST,
  doubleStab: [
    { u: 0, pose: STAND },
    { u: 1, ease: 'out', pose: { ...LUNGE_L, spine: [0.3, 0, 0], chest: [0.2, 0, 0], head: [-0.4, 0, 0], shR: [-1.2, -1.25, 0], elR: [-0.9, 0, 0], haR: [1.0, 0, 0], shL: [-1.2, 1.25, 0], elL: [-0.9, 0, 0], haL: [1.0, 0, 0], hy: -0.25 } },
    { u: 1.55, ease: 'in', pose: { ...LUNGE_R, spine: [0.3, 0.2, 0], chest: [0.25, 0.3, 0], head: [-0.4, -0.3, 0], shR: [-1.45, 0.75, 0], elR: [-0.1, 0, 0], haR: [1.4, 0, 0], shL: [-1.2, 0.9, 0], elL: [-0.9, 0, 0], haL: [1.1, 0, 0], hy: -0.25 } },
    { u: 2, ease: 'in', pose: { ...LUNGE_L, spine: [0.3, -0.2, 0], chest: [0.25, -0.35, 0], head: [-0.4, 0.3, 0], shR: [-0.8, 1.0, 0], elR: [-0.5, 0, 0], haR: [1.4, 0, 0], shL: [-1.45, -0.75, 0], elL: [-0.1, 0, 0], haL: [1.4, 0, 0], hy: -0.25 } },
    { u: 3, ease: 'io', pose: STAND },
  ],
  palmLeft: [
    { u: 0, pose: STAND },
    { u: 1, ease: 'out', pose: { ...WIDE, spine: [0, 0.4, 0], chest: [0, 0.65, 0], head: [0, -0.8, 0], shL: [0.35, 0.3, 0.35], elL: [-2.1, 0, 0], haL: [-0.9, 0, 0], shR: [-1.3, -0.4, 0], elR: [-0.9, 0, 0], hy: -0.25 } },
    { u: 1.5, ease: 'in', pose: { ...LUNGE_L, spine: [0.15, -0.3, 0], chest: [0.15, -0.5, 0], head: [0, 0.7, 0], shL: [-1.5, 0.7, 0], elL: [0, 0, 0], haL: [-1.1, 0, 0], shR: [0.4, 0, -0.5], elR: [-1.3, 0, 0], hy: -0.28 } },
    { u: 2.3, pose: { ...LUNGE_L, spine: [0.15, -0.3, 0], chest: [0.15, -0.5, 0], head: [0, 0.7, 0], shL: [-1.5, 0.7, 0], elL: [0, 0, 0], haL: [-1.1, 0, 0], shR: [0.4, 0, -0.5], elR: [-1.3, 0, 0], hy: -0.28 } },
    { u: 3, ease: 'io', pose: STAND },
  ],
  palmRight: [
    { u: 0, pose: STAND },
    { u: 1, ease: 'out', pose: { ...WIDE, spine: [-0.05, -0.5, 0], chest: [-0.05, -0.75, 0], head: [0, 0.95, 0], shR: [0.55, -0.3, -0.4], elR: [-2.2, 0, 0], haR: [-0.9, 0, 0], shL: [-1.4, 0.5, 0], elL: [-0.5, 0, 0], hy: -0.3 } },
    { u: 1.5, ease: 'in', pose: { ...LUNGE_R, spine: [0.2, 0.35, 0], chest: [0.2, 0.55, 0], head: [0, -0.8, 0], shR: [-1.5, -0.75, 0], elR: [0, 0, 0], haR: [-1.1, 0, 0], shL: [0.6, 0, 0.6], elL: [-1.2, 0, 0], hy: -0.32 } },
    { u: 2.4, pose: { ...LUNGE_R, spine: [0.2, 0.35, 0], chest: [0.2, 0.55, 0], head: [0, -0.8, 0], shR: [-1.5, -0.75, 0], elR: [0, 0, 0], haR: [-1.1, 0, 0], shL: [0.6, 0, 0.6], elL: [-1.2, 0, 0], hy: -0.32 } },
    { u: 3, ease: 'io', pose: STAND },
  ],
  slam: [{ u: 0, pose: STAND }, { u: 0.8, ease: 'out', pose: SLAM_UP }, { u: 1, pose: { ...SLAM_UP, by: 0.2 } }, { u: 1.6, ease: 'in', pose: SLAM_DOWN }, { u: 2.5, pose: SLAM_DOWN }, { u: 3, ease: 'io', pose: STAND }],
  leapSlam: [
    { u: 0, pose: STAND }, { u: 0.42, ease: 'io', pose: { ...SLAM_DOWN, shR: [0.6, 0, -0.4], shL: [0.6, 0, 0.4], hy: -0.4 } },
    { u: 0.8, ease: 'out', pose: { ...SLAM_UP, by: 2.7, thR: [-1.3, 0, 0], knR: [1.6, 0, 0], thL: [-0.4, 0, 0], knL: [1.4, 0, 0] } },
    { u: 1, ease: 'in', pose: { ...SLAM_UP, by: 1.9 } }, { u: 1.5, ease: 'in', pose: { ...SLAM_DOWN, by: 0 } }, { u: 2.5, pose: SLAM_DOWN }, { u: 3, ease: 'io', pose: STAND },
  ],
  backflip: [
    { u: 0, pose: { ...WIDE, spine: [0.3, 0, 0], chest: [0.25, 0, 0], shR: [0.5, 0, -0.5], elR: [-0.5, 0, 0], haR: [1, 0, 0], shL: [0.5, 0, 0.5], elL: [-0.5, 0, 0], hy: -0.3 } },
    { u: 1.1, ease: 'in', pose: { hips: [-2.5, 0, 0], spine: [0.35, -0.3, 0], chest: [0.3, -0.4, 0], thR: [-1.5, 0, -0.1], knR: [1.7, 0, 0], thL: [-1.2, 0, 0.1], knL: [1.5, 0, 0], shR: [-1.6, 0.8, 0], elR: [-0.8, 0, 0], haR: [1.3, 0, 0], shL: [-0.6, 0, 0.9], elL: [-0.5, 0, 0] } },
    { u: 2.1, ease: 'out', pose: { hips: [-5.7, 0, 0], spine: [0.1, 0.3, 0], chest: [0.1, 0.5, 0], thR: [-1.0, 0, -0.15], knR: [1.1, 0, 0], thL: [-0.5, 0, 0.15], knL: [0.9, 0, 0], shR: [-1.4, -1.0, 0], elR: [-0.05, 0, 0], haR: [1.4, 0, 0], shL: [0.3, 0, 1.1], elL: [-0.3, 0, 0] } },
    { u: 3, ease: 'io', pose: { ...STAND, ...WIDE, hips: [-Math.PI * 2, 0, 0], hy: -0.2 } },
  ],
  plunge: [
    { u: 0, pose: { ...STAND, thR: [-0.9, 0, 0], knR: [1.2, 0, 0], thL: [-0.3, 0, 0], knL: [0.9, 0, 0] } },
    { u: 1, ease: 'out', pose: { spine: [-0.15, 0, 0], chest: [-0.2, 0, 0], head: [0.3, 0, 0], shR: [-2.7, 0.25, 0], elR: [-0.9, 0, 0], haR: [2.2, 0, 0], shL: [-2.7, -0.25, 0], elL: [-0.9, 0, 0], thR: [-1.2, 0, 0], knR: [1.7, 0, 0], thL: [-0.2, 0, 0], knL: [1.3, 0, 0] } },
    { u: 1.35, ease: 'in', pose: { spine: [0.3, 0, 0], chest: [0.35, 0, 0], head: [-0.2, 0, 0], shR: [-1.1, 0.35, 0], elR: [-0.35, 0, 0], haR: [2.5, 0, 0], shL: [-1.1, -0.35, 0], elL: [-0.45, 0, 0], thR: [-1.1, 0, 0], knR: [1.5, 0, 0], thL: [0.2, 0, 0], knL: [1.0, 0, 0] } },
    { u: 2, pose: { spine: [0.3, 0, 0], chest: [0.35, 0, 0], head: [-0.2, 0, 0], shR: [-1.1, 0.35, 0], elR: [-0.35, 0, 0], haR: [2.5, 0, 0], shL: [-1.1, -0.35, 0], elL: [-0.45, 0, 0], thR: [-1.1, 0, 0], knR: [1.5, 0, 0], thL: [0.2, 0, 0], knL: [1.0, 0, 0] } },
    { u: 2.15, ease: 'out', pose: { ...SLAM_DOWN, shR: [-0.75, 0.2, 0], haR: [2.2, 0, 0], shL: [0.4, 0, 0.9] } },
    { u: 3, ease: 'io', pose: STAND },
  ],
  retreat: [
    { u: 0, pose: { ...LUNGE_R, spine: [-0.1, 0, 0], chest: [0.1, -0.4, 0], shR: [-1.2, 0.6, 0], elR: [-1.2, 0, 0], haR: [0.4, 0, 0.8], shL: [-0.6, 0, 0.4], elL: [-1.2, 0, 0], hy: -0.3 } },
    { u: 2, ease: 'out', pose: { ...LUNGE_L, spine: [0.25, 0, 0], chest: [0.2, -0.3, 0], head: [-0.2, 0.3, 0], shR: [0.5, 0, -0.9], elR: [-0.2, 0, 0], haR: [1.3, 0, 0], shL: [-0.9, 0, 0.5], elL: [-0.8, 0, 0], hy: -0.34 } },
    { u: 3, ease: 'io', pose: STAND },
  ],
  spin: [
    { u: 0, pose: STAND },
    { u: 1, ease: 'out', pose: { ...WIDE, spine: [0.1, -0.4, 0], chest: [0.1, -0.6, 0], head: [0, 0.7, 0], shR: [-1.45, -0.9, 0], elR: [-0.4, 0, 0], haR: [1.2, 0, 0], shL: [0.2, 0, 1.1], hy: -0.28 } },
    { u: 2, ease: 'io', pose: { ...WIDE, body: [0, Math.PI * 2, 0], spine: [0.1, 0, 0], chest: [0.1, 0.1, 0], shR: [-1.45, -0.4, 0], elR: [0, 0, 0], haR: [1.45, 0, 0], shL: [0.2, 0, 1.25], hy: -0.28 } },
    { u: 2.5, ease: 'out', pose: { ...WIDE, body: [0, Math.PI * 2, 0], spine: [0.1, 0.2, 0], chest: [0.1, 0.4, 0], shR: [-1.3, 0.5, 0], elR: [-0.2, 0, 0], haR: [1.45, 0, 0], shL: [0.2, 0, 1.1], hy: -0.25 } },
    { u: 3, ease: 'io', pose: { ...STAND, body: [0, Math.PI * 2, 0] } },
  ],
};
