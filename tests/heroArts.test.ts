import { describe, expect, it } from 'vitest';
import { ARMS, ARMS_IDS, isRanged } from '../src/core/arms';
import { artText, ENEMIES, MOVE_IDS, moveText, SKILL_IDS, SKILLS } from '../src/core/balance';
import { armsOf, HERO_ARTS, Q_LEVEL, total, worth, type HeroArt, type HeroArtId } from '../src/core/heroArts';
import { HEROES } from '../src/core/heroes';
import { nameArts, nameKeys } from '../src/engine/device';
import { ARMS_DEFS, ARMS_ICONS } from '../src/ui/armsIcons';
import { HERO_ICONS } from '../src/ui/heroIcons';
import { ICON_DEFS, iconFor, SKILL_ICONS } from '../src/ui/icons';

const list = HEROES.map((h, i) => ({ h, i, arms: armsOf(i), art: HERO_ARTS[h.id as HeroArtId] as HeroArt }));
const flat = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd');
describe('chiêu Q của từng nhân vật', () => {
  it('đủ mặt, không thừa ai, ai cũng một chiêu', () => {
    expect(Object.keys(HERO_ARTS).sort()).toEqual(HEROES.map((h) => h.id).sort());
    for (const { h, arms, art } of list) { expect(arms.hero, h.id).toBe(h.id); expect(arms.id, h.id).toBe(h.arms); expect(artText(arms, 'wave')).toMatchObject({ name: art.name, desc: art.desc }); expect(art.desc.length, h.id).toBeGreaterThan(20); }
    // Bản lưu cũ hoặc hỏng ghi số lạ thì về nhân vật đầu tiên
    expect(armsOf(undefined).hero).toBe('phong'); expect(armsOf(999).hero).toBe('phong');
  });
  it('không trùng hay gần trùng tên với chiêu nào khác', () => {
    const mine = list.map((x) => x.art.name); expect(new Set(mine.map(flat)).size).toBe(HEROES.length);
    const kept = new Set(list.filter((x) => x.art.old).map((x) => flat(x.art.name)));
    const rest = [...SKILL_IDS.map((id) => SKILLS[id].name), ...ARMS_IDS.flatMap((a) => [...(['combo', 'dash', 'swords'] as const).map((id) => artText(ARMS[a], id).name), ...MOVE_IDS.map((id) => moveText(ARMS[a], id).name)]), ...Object.values(ENEMIES).map((e) => e.name)].map(flat).filter((n) => !kept.has(n));
    for (const n of mine) for (const o of [...rest, ...mine.filter((m) => m !== n).map(flat)]) { const a = flat(n).split(' '), b = o.split(' '); expect(a.filter((w) => b.includes(w)).length, `${n} / ${o}`).toBeLessThan(3); }
  });
  it('nút Q mỗi người một hình, không giống nút nào khác', () => {
    const icons = list.map((x) => iconFor('wave', x.arms)); expect(new Set(icons).size).toBe(HEROES.length);
    const others = new Set([...Object.entries(SKILL_ICONS).filter(([k]) => k !== 'wave').map(([, v]) => v), ...Object.values(ARMS_ICONS).flatMap((a) => [a.combo, a.dash, a.swords])]);
    for (const s of icons) expect(others.has(s)).toBe(false);
    // Nút khác vẫn theo binh khí
    for (const x of list) for (const id of ['combo', 'dash', 'swords'] as const) expect(iconFor(id, x.arms)).toBe(iconFor(id, x.arms.id));
    const ids = new Set([...`${ICON_DEFS}${ARMS_DEFS}`.matchAll(/id="(ic-[a-z]+)"/g)].map((m) => m[1]));
    for (const s of Object.values(HERO_ICONS)) for (const m of s.matchAll(/#(ic-[a-z]+)/g)) expect([...ids], m[1]).toContain(m[1]);
    for (const x of list) expect(x.h.id in HERO_ICONS, x.h.id).toBe(!x.art.old);
  });
  it('nhãn nút trên điện thoại: hai chữ đầu của tên chiêu, mỗi người một nhãn', () => {
    const tags = list.map(({ arms }) => { nameArts({ Q: artText(arms, 'wave').name, E: artText(arms, 'dash').name, R: artText(arms, 'swords').name }); return nameKeys('Q'); });
    expect(new Set(tags).size).toBe(HEROES.length); for (const t of tags) expect(t.length, t).toBeLessThan(13);
    nameArts({ Q: 'Kiếm Khí Tung Hoành', E: 'Lăng Ba Vi Bộ', R: 'Vạn Kiếm Quy Tông' }); expect(nameKeys('S + Q')).toBe('Kéo cần lùi + Kiếm khí');
  });
  it('sức chiêu không lệch quá 20% so với mức chung của nhóm', () => {
    for (const { h, arms, art } of list) {
      const one = total(art), level = (isRanged(arms.id) ? Q_LEVEL.far : Q_LEVEL.near) * (art.aid ? Q_LEVEL.aid : 1), k = worth(one, one * art.foes) / level;
      expect(k, `${h.id} ${k.toFixed(2)}`).toBeGreaterThan(0.8); expect(k, `${h.id} ${k.toFixed(2)}`).toBeLessThan(1.2);
      expect(art.foes, h.id).toBeLessThanOrEqual(3); expect(art.reach, h.id).toBeGreaterThan(2);
      if (art.hits.length > 1) expect(art.hits.at(-1), `${h.id} nhát cuối`).toBeGreaterThan(0);
    }
  });
});
