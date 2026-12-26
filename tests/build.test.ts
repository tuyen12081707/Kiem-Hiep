import { describe, expect, it } from 'vitest';
import { buildMods, cleanName, newBuild, parseBuild, PATH_IDS, PATHS, radar, randomName, rollRoots, ROOT_BONUS, rootBonus, TALENT_IDS, talentOffer, TALENTS, TRIAL, trialRate, type TalentId } from '../src/core/build';
import { makeRng } from '../src/core/math';
import { newProgress, parseProgress } from '../src/engine/SaveStore';

const zero = buildMods(newBuild());
describe('đường tu', () => {
  it('chưa chọn đường tu thì không đổi chỉ số nào', () => expect(Object.values(zero).every((v) => v === 0)).toBe(true));
  it('bốn đường không quá lệch nhau về đánh thường nhân sức chịu đòn', () => {
    for (const p of PATH_IDS) {
      const m = buildMods({ path: p, roots: { els: [], odd: null }, talents: [] });
      // Nửa sát thương từ kiếm, nửa từ tuyệt kỹ. Linh kiếm: 0.32 công mỗi 2.4 giây so với khoảng 2 công mỗi giây.
      const crit = 1 + m.crit * (0.6 + m.critDmg), hit = (1 + m.attack) * crit * (0.5 * (1 + m.haste) + 0.5 * (1 + m.skill) / (1 - m.cooldown)) + (m.spirits * 0.32) / 2.4 / 2, tough = (1 + m.hp) / (1 - m.reduce) + m.reflect * 0.15;
      expect(hit * tough, `${p}: đánh ${hit.toFixed(2)}, chịu ${tough.toFixed(2)}`).toBeGreaterThan(0.97);
      expect(hit * tough, p).toBeLessThan(1.3);
      expect(radar(m).every((v) => v >= 0 && v <= 1)).toBe(true);
    }
  });
  it('mỗi đường có trang phục riêng', () => { expect(new Set(PATH_IDS.map((p) => PATHS[p].outfit)).size).toBe(4); expect(new Set(PATH_IDS.map((p) => PATHS[p].regalia)).size).toBe(4); });
});
describe('linh căn', () => {
  it('luôn hợp lệ, dị linh căn chỉ có một hệ', () => { const r = makeRng(3); for (let i = 0; i < 500; i++) { const k = rollRoots(r); expect(k.els.length).toBeGreaterThan(0); expect(new Set(k.els).size).toBe(k.els.length); if (k.odd) expect(k.els.length).toBe(1); } });
  it('đánh đúng hệ mới được thưởng', () => { expect(rootBonus({ els: ['kim'], odd: null }, 'kim')).toBe(ROOT_BONUS[0]); expect(rootBonus({ els: ['kim'], odd: null }, 'hoa', 0.08)).toBe(0); });
});
describe('thiên phú', () => {
  it('mỗi thiên phú đều có tác dụng', () => { for (const t of TALENT_IDS) expect(buildMods({ path: null, roots: { els: [], odd: null }, talents: [t] }), TALENTS[t].name).not.toEqual(zero); });
  it('ba thẻ khác nhau, không lặp thẻ đã có, tải lại không đổi', () => {
    for (let seed = 1; seed < 60; seed++) { const got: TalentId[] = []; for (let i = 0; i < 9; i++) { const o = talentOffer(seed, got); expect(o).toEqual(talentOffer(seed, got)); expect(new Set(o).size).toBe(3); expect(o.some((t) => got.includes(t))).toBe(false); got.push(o[seed % 3]); } }
  });
});
describe('độ kiếp', () => {
  it('tránh hết thì chắc chắn thành, trúng hết thì rất thấp, đan dược có ích', () => {
    for (const n of [3, 5, 9, 12]) { expect(trialRate(n, n, 0, 0)).toBe(1); expect(trialRate(n, 0, n, 0)).toBeLessThan(0.25); expect(trialRate(n, 0, 1, 2)).toBeGreaterThan(trialRate(n, 0, 1, 0)); }
    expect(trialRate(12, 0, 0, TRIAL.maxPills)).toBeCloseTo(0.8);
  });
});
describe('bản lưu', () => {
  it('bản lưu cũ đọc được, chưa có đường tu', () => { const { path, roots, talents, seed, pills, name, ...old } = newProgress(); void [path, roots, talents, seed, pills, name]; const p = parseProgress(JSON.stringify({ ...old, realm: 3 })); expect(p?.path).toBeNull(); expect(p?.realm).toBe(3); expect(p?.talents).toEqual([]); });
  it('ghi rồi đọc lại giữ nguyên', () => { const p = { ...newProgress(), realm: 2, path: 'phap' as const, roots: { els: ['moc' as const], odd: 'loi' as const }, talents: ['satY' as const, 'hoThe' as const], seed: 77, pills: 2, name: 'Lục Vô Trần' }; expect(parseProgress(JSON.stringify(p))).toEqual({ ...p, skills: expect.arrayContaining(['combo', 'fly', 'firelotus', 'talisman']), carried: expect.arrayContaining(['firelotus', 'talisman']) }); });
  it('dữ liệu hỏng bị bỏ, không nhận quá số thiên phú theo cảnh giới', () => { const b = parseBuild({ path: 'x', roots: { els: ['kim', 'bậy', 'kim'], odd: 3 }, talents: ['satY', 'satY', 'x', 'hoThe'], seed: NaN, pills: 99, name: '<b onclick=1>A' }, 1); expect(b).toEqual({ path: null, roots: { els: ['kim'], odd: null }, talents: ['satY'], seed: 1, pills: 3, name: 'b onclick1A' }); });
  it('tên giữ dấu tiếng Việt, bỏ ký tự lạ', () => { expect(cleanName('  Lục   Vô  Trần<img> ')).toBe('Lục Vô Trầnimg'); expect(cleanName(5)).toBe(''); expect(cleanName(randomName('f'))).toMatch(/^\p{L}+( \p{L}+)+$/u); });
});
