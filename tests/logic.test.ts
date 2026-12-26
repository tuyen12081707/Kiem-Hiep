import { describe, expect, it } from 'vitest';
import { COMBAT, ENEMIES, LORD_PHASE2, REALMS, SKILLS, SKILL_IDS, UPGRADE_IDS, upgradeCost } from '../src/core/balance';
import type { SkillId, UpgradeId } from '../src/core/types';
import { classifyHit, computeDamage, elementMultiplier, nextParryWindow, sweptBladeHits } from '../src/combat/formulas';
import { newProgress, parseProgress, SaveStore } from '../src/engine/SaveStore';

const guard = { invulnerable: false, guarding: true, sincePress: 5, parryWindow: COMBAT.parryWindow, angle: 0, canGuard: true, kind: 'normal' as const };
describe('phân loại cú đánh', () => {
  it('gạt đúng trong 0.22s, quá hạn thì thành đỡ', () => {
    expect(classifyHit({ ...guard, sincePress: 0.219 })).toBe('parry');
    expect(classifyHit({ ...guard, sincePress: 0.221 })).toBe('block');
    expect(classifyHit({ ...guard, sincePress: 0.1, guarding: false })).toBe('parry');
  });
  it('NGUY không đỡ hay gạt được, chỉ né', () => {
    expect(classifyHit({ ...guard, sincePress: 0, kind: 'danger' })).toBe('hit');
    expect(classifyHit({ ...guard, kind: 'danger', invulnerable: true })).toBe('evade');
  });
  it('không đỡ được đòn từ sau lưng', () => expect(classifyHit({ ...guard, sincePress: 0, angle: Math.PI })).toBe('hit'));
  it('nhấn dồn dập làm hẹp khung gạt, đúng nhịp thì đủ', () => {
    const w = nextParryWindow(COMBAT.parryWindow, 0.1, false);
    expect(w).toBeLessThan(COMBAT.parryWindow);
    expect(nextParryWindow(w, 0.1, false)).toBeLessThan(w);
    expect(nextParryWindow(w, 0.1, true)).toBe(COMBAT.parryWindow);
    expect(nextParryWindow(w, 1, false)).toBe(COMBAT.parryWindow);
  });
});
describe('sát thương', () => {
  it('ngũ hành tương khắc hai chiều', () => {
    expect(elementMultiplier('kim', 'moc')).toBe(COMBAT.counterMul);
    expect(elementMultiplier('moc', 'kim')).toBe(COMBAT.weakMul);
    expect(elementMultiplier('thuy', 'hoa')).toBe(COMBAT.counterMul);
    expect(elementMultiplier('kim', 'kim')).toBe(1);
  });
  it('gãy thế nhận thêm sát thương', () => {
    const b = { attack: 20, multiplier: 1, attackerElement: 'kim' as const, defenderElement: 'kim' as const };
    expect(computeDamage({ ...b, defenderBroken: true })).toBe(Math.round(20 * COMBAT.brokenMul));
  });
});
describe('hitbox quét', () => {
  const v = (x: number, y: number, z: number) => ({ x, y, z });
  it('không lọt mục tiêu nằm giữa hai tick', () => {
    expect(sweptBladeHits(v(-2, 1, 1), v(-2, 1, 2), v(2, 1, 1), v(2, 1, 2), 0.3, 0, 1.5, 0, 1.8, 0.4)).toBe(true);
  });
  it('không trúng mục tiêu ngoài tầm', () => {
    expect(sweptBladeHits(v(-1, 1, 0), v(-1, 1, 1), v(1, 1, 0), v(1, 1, 1), 0.3, 0, 4, 0, 1.8, 0.4)).toBe(false);
    expect(sweptBladeHits(v(-1, 4, 0), v(-1, 4, 1), v(1, 4, 0), v(1, 4, 1), 0.3, 0, 0.5, 0, 1.8, 0.4)).toBe(false);
  });
});
describe('bản lưu', () => {
  it('khứ hồi nguyên vẹn', () => {
    const m = new Map<string, string>(), s = new SaveStore({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) });
    const p = { ...newProgress(), area: 'temple' as const, stones: 77, skills: ['combo' as const, 'wave' as const], cleared: ['bamboo:0'] };
    s.save(p);
    expect(s.load()).toEqual(p);
  });
  it('dữ liệu hỏng bị từ chối hoặc kẹp về hợp lệ', () => {
    for (const bad of ['', '{', 'null', '[]', '{"version":9}', '{"version":1,"area":"x"}', '{"version":1,"area":"bamboo","stones":"a","realm":0}']) expect(parseProgress(bad)).toBeNull();
    const p = parseProgress(JSON.stringify({ ...newProgress(), realm: 99, upgrades: { congLuc: 1e9 } }));
    expect(p?.realm).toBe(REALMS.length - 1);
    expect(p?.upgrades.congLuc).toBe(8);
  });
  it('localStorage ném lỗi thì game vẫn chạy', () => {
    const boom = () => { throw new Error('denied'); };
    const s = new SaveStore({ getItem: boom, setItem: boom, removeItem: boom });
    expect(s.load()).toBeNull();
    expect(s.save(newProgress())).toBe(false);
  });
});
describe('dữ liệu đòn đánh', () => {
  it('mọi đòn nối tiếp đều tồn tại và đòn địch đủ thời gian phản ứng', () => {
    for (const e of Object.values(ENEMIES)) for (const a of e.attacks) {
      if (a.next) expect(e.attacks.some((x) => x.id === a.next), a.next).toBe(true);
      if (a.weight > 0) expect(a.windup, a.id).toBeGreaterThanOrEqual(0.4);
    }
    for (const a of [...LORD_PHASE2, ...Object.values(ENEMIES).flatMap((e) => e.attacks)]) if (a.kind === 'danger') expect(a.windup, a.id).toBeGreaterThanOrEqual(0.7);
  });
});
/** Giá rẻ nhất để học hết chiêu một kiếm tu theo Tiên đạo học được tới Kết Đan (bốn đường và hai đạo giá bằng nhau), gồm cả đột phá và số tầng tu luyện mà cảnh giới đòi hỏi. */
const within = (id: SkillId): boolean => SKILLS[id].realm <= 2 && SKILLS[id].dao !== 'ma' && (!SKILLS[id].path || SKILLS[id].path === 'kiem');
export const minimumCostAllSkills = (): number => {
  const realm = 2, lv = Object.fromEntries(UPGRADE_IDS.map((id) => [id, 0])) as Record<UpgradeId, number>;
  let sum = SKILL_IDS.filter(within).reduce((s, id) => s + SKILLS[id].cost, 0) + REALMS.slice(0, realm + 1).reduce((s, r) => s + r.cost, 0);
  for (let i = 0; i < REALMS[realm].upgrades; i++) { const id = UPGRADE_IDS.reduce((a, b) => (upgradeCost(b, lv[b]) < upgradeCost(a, lv[a]) ? b : a)); sum += upgradeCost(id, lv[id]++); }
  return sum;
};
