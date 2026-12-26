import type { ClipName, ProjectileSpec } from './types';
/** Binh khí của nhân vật quyết định cách đánh thường: cận chiến hay đánh xa, nhanh hay nặng. Thuần dữ liệu. */
export type ArmsId = 'kiem' | 'trong' | 'song' | 'cung' | 'truong' | 'phi';
export interface ArmsDef {
  id: ArmsId; name: string; desc: string;
  /** Nhân lên thông số của liên hoàn gốc. */ damage: number; posture: number; speed: number; /** Bề rộng nhát chém cộng thêm. */ width: number; /** Cộng vào quãng lao tới. */ lunge: number;
  /** Dáng của ba nhát. */ clips: readonly [ClipName, ClipName, ClipName];
  /** Đánh xa: ba nhát của liên hoàn. */ shots?: readonly [ProjectileSpec, ProjectileSpec, ProjectileSpec];
  /** Chiêu Q ra theo binh khí. `share` là phần sát thương của mỗi tia so với chiêu gốc. */ wave: { name: string; share: number; shot: ProjectileSpec };
  /** Tầm đứng đánh hợp nhất, để tự động đánh và ngắm. */ range: number;
}
const v = (type: ProjectileSpec['type'], count: number, spread: number, speed: number, life: number, radius: number, turn = 0, pierce = false): ProjectileSpec => ({ type, count, spread, speed, life, radius, turn, pierce });
/** Đánh xa an toàn hơn nên mỗi nhát nhẹ hơn cận chiến khoảng một phần ba, và phá thế kém hơn. */
export const ARMS: Record<ArmsId, ArmsDef> = {
  kiem: { id: 'kiem', name: 'Trường kiếm', desc: 'Cận chiến cân bằng, ba nhát nối liền.', damage: 1, posture: 1, speed: 1, width: 0, lunge: 0, range: 2.1, clips: ['slash1', 'slash2', 'slash3'], wave: { name: 'Kiếm Khí Tung Hoành', share: 1, shot: v('crescent', 1, 0, 21, 0.95, 1.5) } },
  trong: { id: 'trong', name: 'Trọng khí', desc: 'Cận chiến chậm mà nặng, quét rộng, phá thế rất mạnh.', damage: 1.42, posture: 1.6, speed: 0.76, width: 0.22, lunge: 0.2, range: 2.4, clips: ['sweep', 'slash2', 'chop'], wave: { name: 'Liệt Địa Trảm', share: 1.2, shot: v('crescent', 1, 0, 17, 1, 2.1) } },
  song: { id: 'song', name: 'Song nhận', desc: 'Cận chiến rất nhanh, mỗi nhát nhẹ, hồi nội lực mau.', damage: 0.76, posture: 0.75, speed: 1.42, width: 0, lunge: 0.25, range: 1.9, clips: ['slash1', 'slash2', 'doubleStab'], wave: { name: 'Song Nguyệt Trảm', share: 0.6, shot: v('crescent', 2, 0.24, 25, 0.8, 1.15) } },
  cung: { id: 'cung', name: 'Trường cung', desc: 'Đánh xa nhất. Nhát thứ ba xuyên qua cả hàng địch.', damage: 0.72, posture: 0.6, speed: 0.95, width: 0, lunge: -9, range: 12, clips: ['bowShot', 'bowShot', 'bowShot'], shots: [v('arrow', 1, 0, 30, 0.7, 0.3, 1.2), v('arrow', 2, 0.1, 30, 0.7, 0.3, 1.2), v('arrow', 1, 0, 36, 0.6, 0.6, 0, true)], wave: { name: 'Xuyên Vân Tiễn', share: 1.15, shot: v('arrow', 1, 0, 38, 0.58, 0.95, 0, true) } },
  truong: { id: 'truong', name: 'Pháp trượng', desc: 'Đánh tầm trung. Linh cầu tự bay theo địch, nhát thứ ba nở ba quả.', damage: 0.7, posture: 0.6, speed: 0.92, width: 0, lunge: -9, range: 9, clips: ['waveCast', 'seal', 'waveCast'], shots: [v('orb', 1, 0, 15, 1.1, 0.42, 5), v('orb', 1, 0, 15, 1.1, 0.42, 5), v('orb', 3, 0.7, 14, 1.2, 0.45, 5.5)], wave: { name: 'Ngũ Linh Châu', share: 0.3, shot: v('orb', 5, 1.5, 13, 1.5, 0.5, 6) } },
  phi: { id: 'phi', name: 'Phi đao', desc: 'Đánh tầm gần tới trung. Ném xòe quạt, càng sát càng trúng nhiều.', damage: 0.62, posture: 0.7, speed: 1.18, width: 0, lunge: -9, range: 6, clips: ['slash1', 'slash2', 'spin'], shots: [v('knife', 2, 0.16, 23, 0.42, 0.28), v('knife', 3, 0.3, 23, 0.42, 0.28), v('knife', 5, 0.62, 23, 0.45, 0.3)], wave: { name: 'Thiên Nữ Tán Hoa', share: 0.42, shot: v('knife', 11, 2.2, 22, 0.5, 0.32) } },
};
export const ARMS_IDS = Object.keys(ARMS) as ArmsId[];
export const isRanged = (id: ArmsId): boolean => ARMS[id].shots !== undefined;
/** Mỗi tia mang bao nhiêu phần sát thương của nhát đánh: bắn chùm trúng hết thì lời hơn, trúng một thì lỗ. */
export const shotShare = (count: number): number => 1 / count ** 0.75;
