import { describe, expect, it } from 'vitest';
import { act, FLOW, parseHoldings, type Hero } from '../src/core/hero';
import { GRIT } from '../src/core/cave';
import { routeOn, SITES, siteAt, siteFrame, type SiteId } from '../src/core/sites';
import { tuSpan } from '../src/core/level';
import { newHero } from '../server/realm';

const T = 1_800_000_000_000, hero = (): Hero => { const h = newHero({ version: 2, realm: 0, stones: 0, seed: 5 } as never, T) as Hero; act(h, { t: 'path', id: 'kiem' }, T, true); return h; };
describe('ô chiêu, khổ luyện, linh khí', () => {
  it('chiêu nào vào ô nào cũng được, trùng thì đổi chỗ, chưa học thì từ chối', () => {
    const h = hero(); h.skills.push('talisman'); expect(act(h, { t: 'slot', id: 'talisman', i: 3 }, T, true).ok).toBe(true); expect(h.carried[3]).toBe('talisman');
    expect(act(h, { t: 'slot', id: 'shadowcut', i: 3 }, T, true).ok).toBe(true); expect(h.carried[3]).toBe('shadowcut'); expect(h.carried.filter((k) => k === 'shadowcut')).toHaveLength(1);
    expect(act(h, { t: 'slot', id: 'domain', i: 0 }, T, true).ok).toBe(false); expect(act(h, { t: 'slot', id: 'talisman', i: 9 }, T, true).ok).toBe(false);
  });
  it('thua thì tích khổ luyện tới trần, khai dồn dập bị chặn, qua được thì hết', () => {
    const h = hero(); let now = T; expect(act(h, { t: 'fail', c: 'truc', p: 0.5 }, now, true).ok).toBe(true); expect(h.grit.truc).toBe(1); expect(act(h, { t: 'fail', c: 'truc', p: 0.5 }, now + 100, true).ok).toBe(false);
    for (let i = 0; i < 14; i++) act(h, { t: 'fail', c: 'truc', p: 0.5 }, (now += GRIT.gap + 1000), true);
    expect(h.grit.truc).toBe(GRIT.max); expect(parseHoldings(JSON.parse(JSON.stringify(h)), h.realm, 5).grit.truc).toBe(GRIT.max);
    expect(act(h, { t: 'clear', c: 'truc', g: 1 }, (now += 600_000), true).ok).toBe(true); expect(h.grit.truc ?? 0).toBe(0);
  });
  it('linh khí cạn thì tu vi từ đánh quái giảm, nghỉ là hồi', () => {
    const h = hero(), kill = (now: number): number => { h.vig = 45; const was = h.tu; act(h, { t: 'kill', k: 'bandit' }, now, true); return h.tu - was; };
    const full = kill(T); h.flow = 0; const thin = kill(T); expect(thin).toBeLessThan(full * 0.2); expect(kill(T + FLOW.minutes[0] * 60_000)).toBeCloseTo(full, 0); expect(h.flow).toBeLessThanOrEqual(FLOW.max); expect(tuSpan(0)).toBeGreaterThan(0);
  });
});
describe('bản đồ', () => {
  it('mọi cặp nút đều có đường đi, chỉ bước giữa các nút nối nhau', () => {
    for (const id of Object.keys(SITES) as SiteId[]) {
      const { main, sides } = SITES[id], all = [...main, ...sides.flatMap((s) => s.nodes)], links = new Set<string>(), k = (a: { x: number; z: number }, b: { x: number; z: number }): string => `${a.x},${a.z}|${b.x},${b.z}`, join = (a: (typeof all)[number], b: (typeof all)[number]): void => { links.add(k(a, b)); links.add(k(b, a)); };
      main.forEach((n, i) => i && join(main[i - 1], n)); for (const s of sides) [main[s.from], ...s.nodes].forEach((n, i, l) => i && join(l[i - 1], n));
      for (const a of all) for (const b of all) { const w = routeOn(id, a.x, a.z, b.x, b.z); expect(w.at(-1)).toMatchObject({ x: b.x, z: b.z }); for (let i = 1; i < w.length - 1; i++) expect(links.has(k(w[i - 1], w[i])), `${id} ${k(w[i - 1], w[i])}`).toBe(true); }
      const f = siteFrame(id); for (const n of all) expect(n.x > f.x0 && n.x < f.x1 && n.z > f.z0 && n.z < f.z1).toBe(true);
    }
    expect(siteAt('town', null)).toBe('thanh'); expect(siteAt('home', null)).toBeNull();
  });
});
