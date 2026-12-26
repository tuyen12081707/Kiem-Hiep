import { COMBAT, COUNTERS, MOVE } from '../core/balance';
import { clamp, clamp01, wrapAngle } from '../core/math';
import type { AttackKind, Element, HitOutcome, MoveId } from '../core/types';

/** Logic chiến đấu thuần: không đụng Three.js hay DOM, có unit test trong tests/. */

export function elementMultiplier(attacker: Element, defender: Element): number {
  if (COUNTERS[attacker] === defender) return COMBAT.counterMul;
  if (COUNTERS[defender] === attacker) return COMBAT.weakMul;
  return 1;
}

export interface DamageInput {
  attack: number; multiplier: number; attackerElement: Element; defenderElement: Element; defenderBroken: boolean;
}
export function computeDamage(i: DamageInput): number {
  const m = elementMultiplier(i.attackerElement, i.defenderElement) * (i.defenderBroken ? COMBAT.brokenMul : 1);
  return Math.max(1, Math.round(i.attack * i.multiplier * m));
}

export interface GuardInput {
  invulnerable: boolean; guarding: boolean; sincePress: number; parryWindow: number;
  /** Góc giữa hướng nhìn của người thủ và hướng tới kẻ tấn công. */
  angle: number; kind: AttackKind; canGuard: boolean;
}
export function classifyHit(g: GuardInput): HitOutcome {
  if (g.invulnerable) return 'evade';
  if (!g.canGuard || g.kind === 'danger' || Math.abs(wrapAngle(g.angle)) > COMBAT.blockArc) return 'hit';
  if (g.sincePress <= g.parryWindow) return 'parry';
  return g.guarding ? 'block' : 'hit';
}

/** Khung gạt của lần nhấn mới: nhấn dồn dập thì hẹp dần, nhấn đúng nhịp thì đủ 0.22s. */
export function nextParryWindow(previousWindow: number, sinceLastPress: number, lastSucceeded: boolean): number {
  if (lastSucceeded || sinceLastPress > COMBAT.parrySpamTime) return COMBAT.parryWindow;
  return Math.max(0.04, previousWindow * COMBAT.parrySpamFactor);
}

/** Thế hồi chậm dần khi máu cạn, như Sekiro. */
export const postureRegenRate = (base: number, hpFraction: number): number => base * (0.25 + 0.75 * clamp01(hpFraction));

type V3 = { x: number; y: number; z: number };

/** Khoảng cách ngắn nhất giữa đoạn kiếm AB và trục đứng của hurtbox (capsule đứng tại x,z từ y0 tới y1). */
export function bladeToCapsule(a: V3, b: V3, x: number, z: number, y0: number, y1: number): number {
  let best = Infinity;
  // Khoảng cách tới trục đứng là hàm lồi theo t nên tìm tam phân là đủ chính xác.
  let lo = 0, hi = 1;
  const f = (t: number): number => {
    const px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t, pz = a.z + (b.z - a.z) * t;
    const dy = py - clamp(py, y0, y1);
    return Math.hypot(px - x, dy, pz - z);
  };
  for (let i = 0; i < 14; i++) {
    const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    if (f(m1) < f(m2)) hi = m2; else lo = m1;
  }
  best = Math.min(f((lo + hi) / 2), f(0), f(1));
  return best;
}

/** Quét lưỡi kiếm từ tick trước (a0,b0) tới tick này (a1,b1) để đòn nhanh không lọt qua mục tiêu. */
export function sweptBladeHits(a0: V3, b0: V3, a1: V3, b1: V3, bladeRadius: number, x: number, z: number, y0: number, y1: number, bodyRadius: number): boolean {
  const steps = 5;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = { x: a0.x + (a1.x - a0.x) * t, y: a0.y + (a1.y - a0.y) * t, z: a0.z + (a1.z - a0.z) * t };
    const b = { x: b0.x + (b1.x - b0.x) * t, y: b0.y + (b1.y - b0.y) * t, z: b0.z + (b1.z - b0.z) * t };
    if (bladeToCapsule(a, b, x, z, y0, y1) <= bladeRadius + bodyRadius) return true;
  }
  return false;
}

export interface MoveInput { key: 'wave' | 'dash' | 'attack' | 'swords' | 'thunder'; forward: number; side: number; airborne: boolean; dodging: boolean; comboHits: number; /** Vừa đỡ được đòn. */ riposte?: boolean }
/** Chọn biến chiêu theo hướng đang giữ và trạng thái. null = dùng chiêu gốc. */
export function pickMove(input: MoveInput): MoveId | null {
  // Cần gạt ảo cho hướng lẻ: chỉ lấy trục mạnh hơn, hai trục bằng nhau thì ưu tiên tiến lùi
  const main = Math.abs(input.forward) >= Math.abs(input.side), i = { ...input, forward: main ? input.forward : 0, side: main ? 0 : input.side };
  if (i.key === 'attack') return i.airborne ? 'airStrike' : i.riposte ? 'counter' : i.dodging ? 'dodgeStrike' : null;
  if (i.key === 'dash') return i.forward < 0 ? 'dashBack' : null;
  if (i.key === 'thunder') return i.comboHits >= MOVE.comboNeed ? 'comboThunder' : null;
  if (i.key === 'swords') return i.forward < 0 ? 'swordShield' : i.forward === 0 && i.side !== 0 ? 'swordLance' : null;
  // Lùi luôn ưu tiên để thoát hiểm được cả khi đang giữa liên hoàn
  if (i.forward < 0) return 'waveBack';
  if (i.airborne) return 'airWave';
  if (i.dodging) return 'dodgeWave';
  if (i.comboHits >= MOVE.comboNeed) return 'comboWave';
  return i.forward > 0 ? 'waveFwd' : i.side !== 0 ? 'waveSide' : null;
}
/** Được cắt đòn đang ra chưa: luôn được ở pha chuẩn bị và thu chiêu, pha vung chỉ khi đã trúng. */
export const canCancelAttack = (phase: 'windup' | 'active' | 'recovery' | null, landed: boolean): boolean => phase !== 'active' || landed;
