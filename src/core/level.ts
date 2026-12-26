import { MASTERY, REALMS } from './balance';
import type { SkillId } from './types';

/**
 * Cấp tu luyện: mỗi cảnh giới mười cấp, tính thẳng từ tu vi nên không có số nào phải lưu thêm.
 * Đầy cấp 10, 20, 30… cũng chính là đủ tu vi để đột phá.
 */
export const LEVEL = { perRealm: 10, max: 100, /** Mỗi cấp trong cảnh giới thêm chừng này công lực và sinh lực. */ stat: 0.01, /** Chân Tiên không còn cảnh giới kế, vẫn cần một mốc để lên cấp. */ last: 1500, over: 1.5 } as const;
/** Tu vi cần để bước lên cảnh giới kế. */
export const tuNeed = (realm: number): number => Math.round((REALMS[realm + 1]?.cost ?? 0) * 1.5);
/** Tu vi của một cảnh giới, kể cả cảnh giới cuối. */
export const tuSpan = (realm: number): number => tuNeed(realm) || LEVEL.last;
export const tuCap = (realm: number): number => Math.round(tuSpan(realm) * LEVEL.over);
/** Cấp trong cảnh giới, 1 tới 10. */
export const stepOf = (realm: number, tu: number): number => 1 + Math.max(0, Math.min(LEVEL.perRealm - 1, Math.floor(((LEVEL.perRealm - 1) * tu) / tuSpan(realm) + 1e-9)));
export const levelOf = (h: { realm: number; tu: number }): number => h.realm * LEVEL.perRealm + stepOf(h.realm, h.tu);
/** Còn bao nhiêu tu vi nữa thì lên cấp kế, 0 là đã đầy cảnh giới. */
export function toNext(h: { realm: number; tu: number }): { from: number; to: number } {
  const s = stepOf(h.realm, h.tu), span = tuSpan(h.realm), k = LEVEL.perRealm - 1;
  return { from: ((s - 1) * span) / k, to: s > k ? 0 : (s * span) / k };
}
const PHASES = ['sơ kỳ', 'trung kỳ', 'hậu kỳ', 'viên mãn'];
/** Ví dụ "Trúc Cơ trung kỳ". */
export const phaseName = (h: { realm: number; tu: number }): string => `${REALMS[h.realm].name} ${PHASES[Math.floor((stepOf(h.realm, h.tu) - 1) / 3)]}`;

// ───────────── Luyện chiêu ─────────────
export type Mastery = Partial<Record<SkillId, number>>;
/** Kiếm thường và ngự kiếm không có gì để luyện. */
export const trainable = (id: SkillId): boolean => id !== 'combo' && id !== 'fly';
export const rankOf = (m: Mastery, id: SkillId): number => m[id] ?? 1;
/** Điểm đã dồn vào một chiêu ở trọng n: 1 + 2 + … + (n − 1). */
export const spentOn = (rank: number): number => (rank * (rank - 1)) / 2;
export const insight = (h: { realm: number; tu: number; arts: Mastery }): number => levelOf(h) - 1 - (Object.values(h.arts) as number[]).reduce((s, r) => s + spentOn(r), 0);
export const masteryPower = (rank: number): number => 1 + MASTERY.power * (rank - 1);
export const masteryHaste = (rank: number): number => 1 - MASTERY.haste * (rank - 1);
/** Số nhát, số vòng, số quả thêm ở trọng 3 và trọng 5. */
export const masteryExtra = (rank: number): number => (rank >= 3 ? 1 : 0) + (rank >= 5 ? 1 : 0);
