import type { AttackDef } from './types';

/** Khai báo một đòn, điền sẵn các số thường gặp. */
export const atk = (a: Partial<AttackDef> & Pick<AttackDef, 'id' | 'clip' | 'windup' | 'active' | 'recovery'>): AttackDef => ({
  kind: 'normal', damage: 1, posture: 18, knockback: 2.5, hitStop: 0.05, bladeRadius: 0.32,
  lunge: 0.8, minRange: 0, range: 2.6, weight: 1, cooldown: 1.2, ...a,
});
