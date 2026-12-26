import { newTies } from '../src/core/ties';
import { describe, expect, it } from 'vitest';
import { REALMS, SKILLS, SKILL_IDS } from '../src/core/balance';
import { act, awayGain, heroMods, parseHoldings, riseBlock, tuCap, tuNeed, TU, type Act, type Hero } from '../src/core/hero';
import { brewYield, CROPS, GEAR, itemMods, makeItem, rollTier, SLOT_IDS, stealable } from '../src/core/items';
import { makeRng } from '../src/core/math';
import { newProgress, parseProgress } from '../src/engine/SaveStore';

const T0 = 1_800_000_000_000, H = 3600_000;
const hero = (o: Partial<Hero> = {}): Hero => ({ ...newProgress(), seen: T0, ...o });
const rich = (o: Partial<Hero> = {}): Hero => hero({ stones: 99999, realm: 5, mats: { thiet: 999, ngoc: 99, yeu: 99, thao: 99, sam: 99, lien: 99 }, ...o });

describe('sổ tu sĩ', () => {
  it('cùng việc cùng thứ tự thì máy chủ và trình duyệt ra y hệt nhau', () => {
    const list: Act[] = [{ t: 'kill', k: 'bandit' }, { t: 'kill', k: 'ironPalm' }, { t: 'got', n: 20 }, { t: 'forge', s: 'vu' }, { t: 'wash' }, { t: 'root', keep: true }, { t: 'brew', id: 'tuKhi', q: 0.9 }, { t: 'eat', id: 'tuKhi' }, { t: 'temper', id: 1 }];
    const a = rich(), b = rich();
    list.forEach((x, i) => { act(a, x, T0 + i * 5000); act(b, x, T0 + i * 5000, true); });
    expect(a).toEqual(b);
  });
  it('việc không được thì sổ không đổi', () => {
    for (const x of [{ t: 'up', id: 'congLuc' }, { t: 'learn', id: 'swords' }, { t: 'rise' }, { t: 'forge', s: 'vu' }, { t: 'wear', id: 5 }, { t: 'reap', i: 0 }, { t: 'sow', i: 99, c: 'thao' }, { t: 'pet', id: 'ho' }, { t: 'feed', id: 'ho' }, { t: 'relic', id: 'an' }, { t: 'brew', id: 'tuKhi', q: 1 }, { t: 'dao', id: 'ma' }] as Act[]) {
      const h = hero(), was = structuredClone(h); expect(act(h, x, T0).ok, x.t).toBe(false); expect(h).toEqual(was);
    }
  });
  it('gói rác không làm sập, không sinh ra của', () => {
    for (const x of [{ t: 'nope' }, { t: 'kill', k: 'x' }, { t: 'got', n: NaN }, { t: 'got', n: 1e9 }, { t: 'got', n: -50 }, { t: 'melt', ids: 'a' }, { t: 'sow', i: -1, c: 'thao' }, { t: 'sow', i: 0, c: 'zz' }, { t: 'brew', id: 'zz', q: 9 }, { t: 'off', s: 'zz' }, { t: 'floor', n: 1e9 }, { t: 'sit', s: 1e9 }, { t: 'feed', id: 'constructor' }, { t: 'loot', c: 'zz' }, { t: 'cheat' }]) {
      const h = hero(); act(h, x as unknown as Act, T0 + 1000, true); expect(h.stones, JSON.stringify(x)).toBe(0); expect(h.tower).toBe(0); expect(h.tu).toBeLessThan(3);
    }
  });
  it('máy chủ: đá chỉ tới từ địch đã hạ, hạ quá nhanh thì không tính', () => {
    const h = hero(); act(h, { t: 'got', n: 500 }, T0 + 1000, true); expect(h.stones).toBe(0);
    let n = 0; for (let i = 0; i < 500; i++) if (act(h, { t: 'kill', k: 'bandit' }, T0 + 2000 + i, true).ok) n++;
    expect(n).toBeLessThan(50); act(h, { t: 'got', n: 1e6 }, T0 + 3000, true); expect(h.stones).toBeLessThan(50 * 22);
    expect(act(h, { t: 'kill', k: 'bandit', f: 40 }, T0 + 60_000, true).ok).toBe(false);
  });
  it('bế quan: tối đa 12 giờ, ngồi thiền không khai quá thời gian thật', () => {
    const h = hero(), g = awayGain(h, T0 + 40 * H); expect(g.ms).toBe(TU.maxAway); expect(g.tu).toBeGreaterThan(0); expect(awayGain(h, T0 + 60_000).tu).toBe(0);
    expect(act(h, { t: 'wake' }, T0 + 40 * H).tu).toBe(g.tu); expect(act(h, { t: 'wake' }, T0 + 40 * H).tu).toBe(0);
    const s = hero({ realm: 4 }), fast = act(s, { t: 'sit', s: 120 }, T0 + 1000, true); expect(fast.tu).toBeLessThan(((tuNeed(4) * 2) / 60 / TU.sit) * 2);
  });
  it('đột phá cần đủ tầng, tu vi, đá', () => {
    const h = hero({ stones: 500, tu: 0 }); expect(riseBlock(h)).toBe('Cần cấp 10'); h.tu = tuNeed(0) + 5; expect(riseBlock(h)).toMatch(/tầng/); act(h, { t: 'up', id: 'congLuc' }, T0); act(h, { t: 'up', id: 'noiLuc' }, T0); expect(riseBlock(h)).toBeNull();
    expect(act(h, { t: 'rise' }, T0).ok).toBe(true); expect(h.realm).toBe(1); expect(h.tu).toBe(5);
  });
  it('đường chính luôn đủ tu vi: hạ địch đủ đá để đột phá thì cũng đủ tu vi', () => { for (let r = 0; r < REALMS.length - 1; r++) { const next = REALMS[r + 1], ups = next.upgrades - REALMS[r].upgrades; expect((next.cost + ups * 10) * TU.kill, next.name).toBeGreaterThanOrEqual(tuNeed(r) * 0.8); } });
});
describe('trang bị, đan, linh điền', () => {
  it('đồ mạnh dần theo bậc, cường hóa và cảnh giới, không vượt trần', () => {
    const r = makeRng(3), top = Object.fromEntries(SLOT_IDS.map((s, i) => [s, { ...makeItem(i, s, 4, 9, r), plus: 5 }])) as Hero['worn'], m = heroMods(newProgress(), { dao: 'ma', worn: top, buffs: {}, ties: newTies() }, T0);
    expect(m.attack).toBeLessThan(0.75); expect(m.hp).toBeLessThan(0.75); expect(m.move).toBeLessThanOrEqual(0.35); expect(m.crit).toBeLessThanOrEqual(0.75); expect(itemMods(top.vu as never).attack).toBeGreaterThan(itemMods(makeItem(1, 'vu', 0, 0, r)).attack as number);
  });
  it('phẩm cao hiếm hơn phẩm thấp', () => { const r = makeRng(9), n = [0, 0, 0, 0, 0]; for (let i = 0; i < 20000; i++) n[rollTier(0, r)]++; expect(n[0]).toBeGreaterThan(n[1]); expect(n[1]).toBeGreaterThan(n[2]); expect(n[3]).toBeGreaterThan(n[4]); expect(n[4]).toBeGreaterThan(0); });
  it('mặc, tháo, cường hóa, phân giải', () => {
    const h = rich(); act(h, { t: 'forge', s: 'vu' }, T0); act(h, { t: 'forge', s: 'vu' }, T0); const [a, b] = h.bag.map((i) => i.id);
    act(h, { t: 'wear', id: a }, T0); act(h, { t: 'wear', id: b }, T0); expect(h.worn.vu?.id).toBe(b); expect(h.bag.map((i) => i.id)).toEqual([a]);
    for (let i = 0; i < 300; i++) { h.mats.ngoc = h.mats.thiet = 999; act(h, { t: 'temper', id: b }, T0); } expect(h.worn.vu?.plus).toBe(GEAR.maxPlus); expect(act(h, { t: 'melt', ids: [a, b] }, T0).n).toBe(1); expect(h.worn.vu).not.toBeNull();
  });
  it('túi đầy thì đồ rơi tan thành nguyên liệu', () => { const h = rich(); for (let i = 0; i < 40; i++) act(h, { t: 'kill', k: 'ironPalm' }, T0 + i); expect(h.bag.length).toBe(GEAR.bag); });
  it('canh lửa khéo thì nhiều đan hơn', () => { expect([0, 0.3, 0.7, 0.95].map(brewYield)).toEqual([0, 1, 2, 3]); const h = rich(); expect(act(h, { t: 'brew', id: 'tuKhi', q: 99 }, T0).n).toBe(3); });
  it('gieo, tưới, chờ chín mới thu; bị trộm tối đa 40%', () => {
    const h = rich(); act(h, { t: 'sow', i: 0, c: 'thao' }, T0); expect(act(h, { t: 'reap', i: 0 }, T0 + 1000).ok).toBe(false); expect(act(h, { t: 'water', i: 0 }, T0).ok).toBe(true); expect(act(h, { t: 'water', i: 0 }, T0 + 1000).ok).toBe(false);
    act(h, { t: 'robbed', i: 0, n: 99 }, T0 + 2000); expect(h.plots[0]?.lost).toBe(2); expect(stealable(h.plots[0] as never)).toBe(0); const was = h.mats.thao; expect(act(h, { t: 'reap', i: 0 }, T0 + CROPS.thao.time * 880).ok).toBe(true); expect(h.mats.thao - was).toBe(3);
  });
  it('mỗi ngày hái trộm tối đa ba lần', () => { const h = rich(), n = [1, 2, 3, 4, 5].filter(() => act(h, { t: 'loot', c: 'sam' }, T0).ok).length; expect(n).toBe(3); expect(act(h, { t: 'loot', c: 'sam' }, T0 + 25 * H).ok).toBe(true); });
  it('linh mạch kết đá tối đa 12 giờ', () => { const h = rich({ veinAt: 0 }); act(h, { t: 'room', id: 'vein' }, T0); expect(act(h, { t: 'vein' }, T0 + 100 * H).stones).toBe(36); expect(act(h, { t: 'vein' }, T0 + 100 * H).ok).toBe(false); });
});
describe('đạo và chiêu của đạo', () => {
  it('chỉ học được chiêu của đạo mình, đổi đạo thì chiêu cũ rời tay', () => {
    const h = rich(); expect(act(h, { t: 'learn', id: 'claw' }, T0).ok).toBe(false); act(h, { t: 'dao', id: 'ma' }, T0); expect(act(h, { t: 'learn', id: 'claw' }, T0).ok).toBe(true); expect(act(h, { t: 'learn', id: 'rain' }, T0).ok).toBe(false);
    expect(h.carried).toContain('claw'); const was = h.stones; act(h, { t: 'dao', id: 'tien' }, T0); expect(h.stones).toBe(was - 150); expect(h.carried).not.toContain('claw'); expect(h.skills).toContain('claw');
  });
  it('hai đạo giá bằng nhau', () => { const c = (d: string): number => SKILL_IDS.filter((i) => SKILLS[i].dao === d).reduce((s, i) => s + SKILLS[i].cost, 0); expect(c('tien')).toBe(c('ma')); });
});
describe('bản lưu', () => {
  it('ghi rồi đọc giữ nguyên sổ', () => { const h = rich(); for (const x of [{ t: 'kill', k: 'ironPalm' }, { t: 'forge', s: 'ngoc' }, { t: 'wear', id: 1 }, { t: 'pet', id: 'ho' }, { t: 'relic', id: 'kinh' }, { t: 'sow', i: 2, c: 'sam' }, { t: 'wash' }, { t: 'room', id: 'spring' }, { t: 'dao', id: 'ma' }] as Act[]) act(h, x, T0); const { buffs: _, ...back } = parseProgress(JSON.stringify(h)) as Hero, { buffs: __, ...was } = h; for (const k of (Object.keys(was) as (keyof typeof was)[]).filter((x) => x !== 'skills' && x !== 'carried')) expect(back[k], k).toEqual(was[k]); });
  it('rác và số quá trần được kẹp lại', () => { const h = parseHoldings({ tu: 1e12, bag: [{ slot: 'vu', tier: 99, lv: 99, plus: 99, aff: [['attack', 50], ['x', 1]] }, 5, null], mats: { thiet: -5, yeu: 1e9 }, rooms: { spring: 77 }, pet: 'loan', pets: {}, held: ['an'], plots: 'x', rng: 'a', dan: null }, 2, 5); expect(h.tu).toBe(tuCap(2)); expect(h.bag).toHaveLength(1); expect(h.bag[0].plus).toBe(GEAR.maxPlus); expect(h.bag[0].aff[0][1]).toBeLessThanOrEqual(0.12); expect(h.mats.thiet).toBe(0); expect(h.mats.yeu).toBe(9999); expect(h.rooms.spring).toBe(5); expect(h.pet).toBeNull(); expect(h.held).toEqual([]); });
  it('bản lưu cũ chưa có tu vi thì đủ cho một lần đột phá', () => { const old = { version: 1, area: 'bamboo', stones: 90, realm: 1 }; expect(parseProgress(JSON.stringify(old))?.tu).toBe(tuNeed(1)); });
});

describe('nhịp kinh tế', () => {
  it('bí cảnh bậc cao nhất đi liên tục vẫn không quá nửa cảnh giới một chuyến, và không thua bậc thấp', () => {
    const trip = (g: number): { stones: number; tu: number } => {
      const h = hero({ realm: 8 }); let stones = 0, tu = 0;
      for (const k of ['bandit', 'bandit', 'bandit', 'archer', 'assassin', 'ironPalm'] as const) { const r = act(h, { t: 'kill', k, c: g }, T0); stones += r.stones ?? 0; tu += r.tu ?? 0; }
      return { stones, tu };
    };
    expect(trip(10).stones).toBeGreaterThan(trip(1).stones);
    expect(trip(10).stones).toBeLessThan(400);
    expect(trip(10).tu).toBeLessThan(tuNeed(8) / 2);
  });
});
