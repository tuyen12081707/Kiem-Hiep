import { describe, expect, it } from 'vitest';
import { ARMS, ARMS_IDS, isRanged } from '../src/core/arms';
import { ARMS_ART, ARMS_COMBO, ARMS_STRIKES, artText, MOVE_ATTACKS, MOVE_IDS, moveText, MOVES, SKILL_IDS, SKILLS } from '../src/core/balance';
import { CLIPS } from '../src/entities/clips';
import { ATTACKS } from '../src/entities/RemoteFoe';
import { ARMS_DEFS, ARMS_ICONS } from '../src/ui/armsIcons';
import { ICON_DEFS, iconFor, SKILL_ICONS, slotClass } from '../src/ui/icons';

const OWN = ['combo', 'wave', 'dash', 'swords'] as const;
describe('binh khí', () => {
  it('bốn chiêu của mỗi binh khí đều có tên và lời tả riêng', () => {
    const names = ARMS_IDS.flatMap((a) => OWN.map((id) => artText(ARMS[a], id).name));
    expect(new Set(names).size).toBe(ARMS_IDS.length * OWN.length);
    const flat = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), arts = SKILL_IDS.filter((id) => !(OWN as readonly string[]).includes(id)).map((id) => flat(SKILLS[id].name));
    for (const n of names) expect(arts, n).not.toContain(flat(n));
    expect(new Set(ARMS_IDS.map((a) => ARMS[a].trait.name)).size).toBe(ARMS_IDS.length);
    for (const a of ARMS_IDS) for (const id of OWN) expect(artText(ARMS[a], id).desc.length, `${a} ${id}`).toBeGreaterThan(20);
  });
  it('trong một binh khí không có hai chiêu trùng tên', () => {
    for (const a of ARMS_IDS) { const n = [...OWN.map((id) => artText(ARMS[a], id).name), ...MOVE_IDS.map((id) => moveText(ARMS[a], id).name)]; expect(new Set(n).size, a).toBe(n.length); }
    expect(MOVES.dodgeStrike.name).not.toBe(moveText(ARMS.thuong, 'dodgeStrike').name);
  });
  it('biến chiêu của Q ở mỗi binh khí một kiểu', () => {
    for (const id of ['waveFwd', 'waveBack', 'waveSide', 'comboWave'] as const) expect(new Set(ARMS_IDS.map((a) => moveText(ARMS[a], id).name)).size, id).toBe(ARMS_IDS.length);
    for (const a of ARMS_IDS) if (isRanged(a)) expect(ARMS[a].back && ARMS[a].heaven, a).toBeTruthy();
  });
  it('đòn cận chiến riêng có dáng, mã đúng kiểu và máy đối thủ nhận ra', () => {
    for (const [a, s] of Object.entries(ARMS_STRIKES)) for (const [k, d] of Object.entries(s)) { expect(d.id).toBe(`${k}_${a}`); expect(CLIPS[d.clip]).toBeDefined(); expect(ATTACKS[d.id], d.id).toBe(d); expect(MOVE_ATTACKS).toHaveProperty(k); }
    for (const a of ARMS_IDS) expect(ARMS_COMBO[a]).toHaveLength(3);
  });
  it('thương thưởng cho giữ khoảng cách, phạt khi bị áp sát', () => {
    const t = ARMS_ART.thuong;
    expect(t.tip).toBeGreaterThan(1); expect(t.hug).toBeLessThan(1); expect(t.near).toBeLessThan(t.far);
    // Lao tới phải dừng ở tầm mũi thương, không tự đưa mình vào chỗ yếu
    expect(ARMS.thuong.gap).toBeGreaterThan(t.near);
  });
});
describe('biểu tượng chiêu', () => {
  const all = [...ARMS_IDS.flatMap((a) => OWN.map((id) => iconFor(id, a)))];
  it('không hai nút nào cùng hình, giữa các binh khí và cả với bí kỹ', () => {
    expect(new Set(all).size).toBe(all.length);
    const every = new Set([...all, ...Object.values(SKILL_ICONS)]); expect(every.size).toBe(all.length + Object.keys(SKILL_ICONS).length - OWN.length);
  });
  it('mọi hình dùng chung đều đã khai báo', () => {
    const ids = new Set([...`${ICON_DEFS}${ARMS_DEFS}`.matchAll(/id="(ic-[a-z]+)"/g)].map((m) => m[1]));
    for (const s of [...all, ...Object.values(SKILL_ICONS), ICON_DEFS]) for (const m of s.matchAll(/#(ic-[a-z]+)/g)) expect([...ids], m[1]).toContain(m[1]);
    expect(Object.keys(ARMS_ICONS).sort()).toEqual(ARMS_IDS.filter((a) => a !== 'kiem').sort());
  });
  it('khung theo binh khí, đường tu và đạo', () => {
    expect(slotClass('wave', 'cung')).toBe('s-wave a-cung');
    expect(slotClass('quake', 'cung', { path: 'the', dao: 'ma' })).toBe('s-quake p-the d-ma');
    expect(slotClass('potion', 'cung')).toBe('s-potion');
  });
});
