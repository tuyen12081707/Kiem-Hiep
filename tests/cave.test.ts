import { describe, expect, it } from 'vitest';
import { CAVE, cavePower, packFoes, packHits, parseFoes, parseHits, parseMeta, topGrade, type Pack } from '../src/core/cave';
import { act, type Act, type Hero, type Reply } from '../src/core/hero';
import { makeRng } from '../src/core/math';
import { pickMove } from '../src/combat/formulas';
import { newHero } from '../server/realm';
import { packCard, parseCard } from '../src/net/town';

const mob = { id: 3, kind: 1, x: 1.5, z: -2.25, yaw: 0.5, hp: 100, max: 125, posture: 0.5, flags: 1, aim: 2 };
const pack = (o: Partial<Pack> = {}): Pack => ({ t: 1200, run: 2, end: 0, fights: [2, 1, 0], idle: [7, 8], mobs: [mob], events: [[5, 3, 'a', 'bandit_chop', 0]], ...o });

describe('gói tin bí cảnh', () => {
  it('đi rồi về vẫn nguyên', () => { expect(parseFoes(packFoes(pack()))).toEqual(pack()); expect(parseHits(packHits([[3, 120, 14, 1]]))).toEqual([[3, 120, 14, 1]]); });
  it('đông quái, nhiều sự kiện vẫn vừa giới hạn và không bỏ quái nào', () => {
    const big = pack({ mobs: Array.from({ length: 12 }, (_, i) => ({ ...mob, id: i, x: i * 11.11 })), events: Array.from({ length: 300 }, (_, i) => [i, 3, 'a', 'lord_whatever', 1]) }), raw = packFoes(big);
    expect(raw.length).toBeLessThanOrEqual(CAVE.packet);
    expect(parseFoes(raw)?.mobs).toHaveLength(12);
  });
  it('rác và số quá lố thì bỏ hoặc kẹp, không ném lỗi', () => {
    const r = makeRng(9), junk = [null, 1, '', '[]', '{}', '[1,2,3]', '[1,1,1,[],[],[],[]]', '[1,1,1,[],[],[[1,2]],[[1]]]', '[1,1,9,["x"],[null],[[1,1,1e9,1,1,-5,1e99,9,99,9]],[[1,1,"z","a",1]]]', 'x'.repeat(9000)];
    for (let i = 0; i < 400; i++) junk.push(Array.from({ length: Math.floor(r() * 60) }, () => '[]{},"1e9-anull:.'[Math.floor(r() * 17)]).join(''));
    for (const j of junk) for (const f of [parseFoes, parseHits, parseMeta]) expect(() => f(j)).not.toThrow();
    const p = parseFoes(JSON.stringify([1, 1, 9, [5], [1], [[1, 1, 1e9, 1, 1, -5, 1e9, 9, 99, 9]], []]));
    expect(p).toMatchObject({ end: 2, fights: [2] });
    expect(p?.mobs[0]).toMatchObject({ x: 200, hp: 0, max: 1e7, posture: 1, flags: 7, aim: 2 });
    expect(parseHits('[[1,1e9,1e9,99]]')).toEqual([[1, 60000, 400, 7]]);
    expect(parseMeta({ h: '5', c: 'truc', g: 1, n: 1 })).toBeNull(); expect(parseMeta({ h: '0', c: 'toString', g: 1, n: 1 })).toBeNull();
  });
});

describe('phần thưởng bí cảnh', () => {
  const T0 = 1_800_000_000_000, hero = (): Hero => newHero({ version: 2, realm: 2, stones: 0, seed: 5 }, T0), go = (h: Hero, a: Act, at: number): Reply => act(h, a, at, true);
  it('khai bậc chưa mở chỉ được thưởng bằng bậc cao nhất của mình; mở rương dồn dập thì bị từ chối; ba rương đầy mỗi ngày', () => {
    const h = hero(), top = topGrade(2);
    const { item: _a, ...over } = go(hero(), { t: 'clear', g: CAVE.maxGrade }, T0 + 1e6), { item: _b, ...cap } = go(hero(), { t: 'clear', g: top }, T0 + 1e6); expect(top).toBeLessThan(CAVE.maxGrade); expect(over).toEqual(cap);
    const got = Array.from({ length: 5 }, (_, i) => go(h, { t: 'clear', g: top }, T0 + 1e6 + i * 200_000));
    expect(got.every((r) => r.ok)).toBe(true);
    expect(got.slice(0, 3).every((r) => r.item)).toBe(true);
    expect(go(h, { t: 'clear', g: 1 }, T0 + 1e6 + 4 * 200_000 + 1000).ok).toBe(false);
    expect(got[4].stones ?? 0).toBeLessThan(got[0].stones ?? 0);
    expect(h.bag.length).toBeGreaterThanOrEqual(3);
  });
  it('bậc càng cao càng mạnh', () => { for (let g = 1; g < CAVE.maxGrade; g++) expect(cavePower(g + 1)).toBeGreaterThan(cavePower(g)); expect(cavePower(1)).toBe(0); });
});

describe('phản kích và thẻ', () => {
  const q = { key: 'attack' as const, forward: 0, side: 0, airborne: false, dodging: false, comboHits: 0 };
  it('chỉ vừa đỡ xong mới ra Phản Kiếm, đang trên không vẫn là Lạc Nhạn Kích', () => { expect(pickMove(q)).toBeNull(); expect(pickMove({ ...q, riposte: true })).toBe('counter'); expect(pickMove({ ...q, riposte: true, airborne: true })).toBe('airStrike'); });
  it('mã động phủ trên thẻ chỉ nhận đúng dạng', () => {
    const c = parseCard(packCard({ realm: 1, upgrades: { congLuc: 1, noiLuc: 0, hoiKhi: 0, thePhach: 0 }, kills: 2, tower: 0, path: null, roots: { els: [], odd: null }, talents: [], home: 't0123456789abcdef' }));
    expect(c.home).toBe('t0123456789abcdef');
    expect(parseCard('{"h":"<img src=x>"}').home).toBeUndefined();
  });
});
