import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../src/core/balance';
import { CAVE_IDS, CAVES, caveBosses, caveFights, cavePower, nextStory, STORY_IDS, storyGrade, storyShut, topGrade } from '../src/core/cave';
import { act, parseHoldings, type Act, type Hero } from '../src/core/hero';
import { NPC_IDS, NPCS } from '../src/core/npcs';
import { questsOf } from '../src/core/quests';
import { VILLAINS } from '../src/core/villains';
import { newHero } from '../server/realm';
import { CollisionWorld } from '../src/world/Collision';
import { buildAncientTemple, buildBambooForest, buildHuaShan, buildWild } from '../src/world/areas/WildLands';
import { CAVE_LOOKS } from '../src/world/caveLooks';

const T = 1_800_000_000_000;
const make = (realm = 0, o: Partial<Hero> = {}): Hero => Object.assign(newHero({ version: 2, realm, stones: 0, seed: 5 } as never, T) as Hero, o);
const clock = (h: Hero): ((a: Act, wait?: number) => ReturnType<typeof act>) => { let t = T; return (a, wait = 90_000) => act(h, a, (t += wait), true); };

describe('mười màn của hành trình mới', () => {
  it('mười màn, mười vùng đất, mười trùm khác nhau, màn sau không yếu hơn màn trước', () => {
    expect(STORY_IDS.length).toBe(10);
    expect(new Set(STORY_IDS.map((id) => CAVES[id].site)).size).toBe(10);
    expect(new Set(STORY_IDS.map((id) => caveBosses(id).at(-1))).size).toBe(10);
    const might = STORY_IDS.map((id) => { const k = caveBosses(id).at(-1) as keyof typeof ENEMIES; return ENEMIES[k].hp * (1 + cavePower(storyGrade(id))); });
    for (let i = 1; i < 10; i++) expect(might[i], STORY_IDS[i]).toBeGreaterThan(might[i - 1]);
    for (const id of STORY_IDS) { expect(storyGrade(id)).toBeLessThanOrEqual(topGrade(CAVES[id].realm)); expect(caveFights(id).at(-1)?.gate, id).toBeTruthy(); expect(CAVE_IDS).not.toContain(id); }
  });
  it('phản diện mới: vung tay đủ lâu để kịp né, trùm nào cũng nổi cuồng, chiêu gọi quân gọi đúng người có thật', () => {
    for (const v of Object.values(VILLAINS)) {
      for (const a of [...v.attacks, ...(v.rage?.attacks ?? [])]) expect(a.windup, a.id).toBeGreaterThanOrEqual(a.kind === 'danger' ? 0.7 : 0.4);
      if (v.boss) expect(v.rage, v.name).toBeTruthy();
      for (const k of v.rage?.call ?? []) expect(ENEMIES[k].boss).toBe(false);
    }
  });
  it('phải phá đảo trước, đi lần lượt, và đủ cảnh giới', () => {
    const h = make();
    expect(storyShut('mtrai', h)).toBe('main'); h.loops = 1; expect(storyShut('mtrai', h)).toBe(''); expect(storyShut('msong', h)).toBe('prev');
    const go = clock(h);
    expect(go({ t: 'clear', g: 1, c: 'msong' }).ok).toBe(false);
    for (const id of ['mtrai', 'msong', 'mtuyet'] as const) { expect(nextStory(h.trips)).toBe(id); expect(go({ t: 'clear', g: storyGrade(id), c: id })).toMatchObject({ ok: true, first: true }); }
    expect(storyShut('mcot', h)).toBe('realm'); expect(go({ t: 'clear', g: 3, c: 'mcot' }).ok).toBe(false);
    h.realm = 1; expect(go({ t: 'clear', g: 3, c: 'mcot' }).ok).toBe(true);
  });
  it('lần đầu qua màn luôn có rương đầy và không ăn vào ba lượt trong ngày, đi lại thì như bí cảnh thường', () => {
    const h = make(3, { loops: 1 }), go = clock(h);
    for (let i = 0; i < 3; i++) go({ t: 'clear', g: 1, c: 'truc' });
    const n = h.caves.n, a = go({ t: 'clear', g: 1, c: 'mtrai' });
    expect(a.item ?? a.mats?.ngoc).toBeTruthy(); expect(h.caves.n).toBe(n);
    const b = go({ t: 'clear', g: 1, c: 'mtrai' }); expect(b.first).toBeFalsy(); expect(b.stones as number).toBeLessThan(a.stones as number); expect(h.caves.n).toBe(n + 1);
    expect(go({ t: 'clear', g: 2, c: 'msong' }, 5000).ok).toBe(false);
  });
  it('bản lưu giữ được các màn đã qua và việc đang làm dở', () => {
    const h = make(2, { loops: 1 }), go = clock(h); go({ t: 'clear', g: 1, c: 'mtrai' }); go({ t: 'meet', w: 'tieu' }); go({ t: 'kill', k: 'bandit' });
    const back = parseHoldings(JSON.parse(JSON.stringify(h)), 2, 5);
    expect(back.trips.mtrai).toBe(1); expect(back.quest.folk.tieu).toEqual({ s: 0, on: true, n: 1 });
    expect(parseHoldings({ quest: { folk: { tieu: { s: 99, on: true, n: -4 }, la: { s: 1 } } } }, 0, 1).quest.folk).toEqual({ tieu: { s: 3, on: false, n: 0 } });
    expect(parseHoldings({}, 0, 1).quest.folk).toEqual({});
  });
});

describe('người trong giang hồ', () => {
  it('mười người, mỗi người ba việc, việc hạ địch thì địch ấy có thật', () => {
    expect(NPC_IDS.length).toBe(10); expect(new Set(NPC_IDS.map((i) => NPCS[i].name)).size).toBe(10);
    for (const id of NPC_IDS) { expect(NPCS[id].errands.length).toBe(3); for (const e of NPCS[id].errands) { if (e.goal.is === 'count' && e.goal.foe) { expect(ENEMIES[e.goal.foe]).toBeTruthy(); expect(e.text).toContain(ENEMIES[e.goal.foe].name); } expect(e.prize.tu).toBeLessThanOrEqual(0.1); } }
  });
  it('nhận việc rồi mới đếm, xong thì lĩnh một lần, rồi tới việc kế', () => {
    const h = make(3), go = clock(h), v = (): ReturnType<typeof questsOf>[number] | undefined => questsOf(h, T).find((q) => q.slot === 'n:tieu');
    go({ t: 'kill', k: 'bandit' }); expect(v()).toBeUndefined();
    expect(go({ t: 'claim', q: 'n:tieu' }).ok).toBe(false);
    expect(go({ t: 'meet', w: 'tieu' }).ok).toBe(true); expect(go({ t: 'meet', w: 'tieu' }).ok).toBe(false);
    for (let i = 0; i < 4; i++) go({ t: 'kill', k: 'bandit' }); go({ t: 'kill', k: 'archer' });
    expect(v()).toMatchObject({ have: 4, done: false }); expect(go({ t: 'claim', q: 'n:tieu' }).ok).toBe(false);
    go({ t: 'kill', k: 'bandit' }); const s = h.stones, r = go({ t: 'claim', q: 'n:tieu' });
    expect(r).toMatchObject({ ok: true, stones: 12, quest: 'Củi ướt máu' }); expect(h.stones).toBe(s + 12); expect(h.quest.folk.tieu).toEqual({ s: 1, on: false, n: 0 });
    expect(go({ t: 'claim', q: 'n:tieu' }).ok).toBe(false);
  });
  it('người ở màn chưa mở thì chưa gặp được, tên lạ thì bị từ chối', () => {
    const h = make(), go = clock(h);
    expect(go({ t: 'meet', w: 'manh' }).ok).toBe(false); expect(go({ t: 'meet', w: '__proto__' as never }).ok).toBe(false); expect(go({ t: 'claim', q: 'n:la' as never }).ok).toBe(false);
    h.loops = 1; go({ t: 'clear', g: 1, c: 'mtrai' }); expect(go({ t: 'meet', w: 'manh' }).ok).toBe(true);
  });
  it('đứng ở chỗ trống, không vướng vật cản, không ra ngoài biên', () => {
    const areas = { bamboo: buildBambooForest(), temple: buildAncientTemple(), huashan: buildHuaShan() } as Record<string, ReturnType<typeof buildHuaShan>>;
    for (const id of NPC_IDS) {
      const n = NPCS[id]; if (n.place === 'town') continue;
      const a = areas[n.place] ?? buildWild(CAVE_LOOKS[n.place as keyof typeof CAVE_LOOKS]), s = a.spawn;
      const [x, z] = n.at ?? [s.x + Math.sin(s.yaw) * 2.2 - Math.cos(s.yaw) * 2.9, s.z + Math.cos(s.yaw) * 2.2 + Math.sin(s.yaw) * 2.9];
      expect(a.collision.boundaryDistance(x, z) + 0.4, `${n.name} trong biên`).toBeLessThan(0);
      for (const o of a.collision.near(x, z)) expect(CollisionWorld.penetration(o, x, z, 0.4), n.name).toBeLessThanOrEqual(0);
      expect(Math.hypot(x - s.x, z - s.z), n.name).toBeGreaterThan(2.6);
    }
  }, 40_000);
});
