import { describe, expect, it } from 'vitest';
import { REALMS, UPGRADE_IDS, UPGRADES, upgradeCost, SKILL_IDS } from '../src/core/balance';
import { CAVE_IDS, CAVES, caveFights, topGrade } from '../src/core/cave';
import { act, riseBlock, type Act, type Hero } from '../src/core/hero';
import { CHAPTERS, questsOf } from '../src/core/quests';
import { floorOf } from '../src/core/tower';
import type { EnemyKind } from '../src/core/types';
import { trainable, tuSpan } from '../src/core/level';
import { NPC_IDS } from '../src/core/npcs';
import { SECT, SECT_ART_IDS, type Ties } from '../src/core/ties';
import { newHero } from '../server/realm';

/** Mô phỏng một người chơi liền tay từ phàm nhân tới Chân Tiên, đi qua đúng các luật của máy chủ. trip: phút mỗi chuyến, lose: tỉ lệ thua. */
const T0 = 1_800_000_000_000;
/** Đi đường nào: bí cảnh, lặp quái đường chính bằng đả tọa, hành tẩu lại nhiều vòng, hay leo tháp. */
export type Route = 'cave' | 'camp' | 'road' | 'tower';
const CAMP: EnemyKind[] = ['bandit', 'bandit', 'bandit', 'bandit', 'archer', 'bandit', 'bandit', 'archer', 'assassin', 'assassin'], ROAD: EnemyKind[] = [...CAMP, 'bandit', 'bandit', 'archer', 'archer', 'assassin', 'assassin', 'bandit', 'archer', 'ironPalm', 'assassin', 'assassin', 'bloodSwordLord'];
export function journey(trip: number, lose: number, route: Route = 'cave', ties: Partial<Ties> = {}): { step: number; next: string; end: number; marks: number[]; quests: number; stuck: string; by: Record<string, number> } {
  const h = newHero({ version: 2, realm: 0, stones: 0, seed: 5 } as never, T0) as Hero, marks: number[] = [];
  Object.assign(h.ties, ties);
  const by: Record<string, number> = {}, need = (): number => tuSpan(h.realm);
  let seed = 3, now = T0, quests = 0;
  const r = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647, go = (a: Act): ReturnType<typeof act> => { const span = need(), was = h.tu, x = act(h, a, now, true); if (x.ok && a.t !== 'rise') by[a.t] = +((by[a.t] ?? 0) + Math.max(0, h.tu - was) / span).toFixed(3); return x; };
  go({ t: 'path', id: 'kiem' });
  for (let m = 0; m <= 900; m += trip) {
    now = T0 + m * 60000;
    const win = r() >= lose, g = topGrade(h.realm);
    // Ưu tiên nơi nhiệm vụ đang chỉ, rồi tới nơi chưa dẹp
    const want = questsOf(h, now).find((v) => v.slot === 'main')?.quest.goal, open = CAVE_IDS.filter((id) => CAVES[id].realm <= h.realm), c = want?.is === 'cave' && open.includes(want.id) ? want.id : open.find((id) => !h.trips[id]) ?? open[Math.floor(r() * open.length)];
    if (route === 'camp' || route === 'road') { for (const k of route === 'camp' ? CAMP : ROAD) { h.vig = 45; const x = go({ t: 'kill', k }); go({ t: 'got', n: x.stones ?? 0 }); } if (route === 'road') go({ t: 'loop' }); }
    else if (route === 'tower' || want?.is === 'tower') { const n = h.tower + 1; for (const k of floorOf(n).foes) { h.vig = 45; const x = go({ t: 'kill', k, f: n }); go({ t: 'got', n: x.stones ?? 0 }); } go({ t: 'floor', n }); }
    else for (const k of caveFights(c).flatMap((f) => f.spawns.map((s) => s.kind))) { if (!win && k === 'ironPalm') break; h.vig = 45; const x = go({ t: 'kill', k, c: g }); go({ t: 'got', n: x.stones ?? 0 }); }
    if (win && route === 'cave') go({ t: 'clear', g, c });
    go({ t: 'sit', s: 30 });
    if (route === 'cave') for (const id of NPC_IDS) go({ t: 'meet', w: id });
    for (let i = 0; i < 80; i++) {
      if (!riseBlock(h) && go({ t: 'rise' }).ok) { marks[h.realm] = m; continue; }
      if (!h.dao && go({ t: 'dao', id: 'tien' }).ok) continue;
      const q = questsOf(h, now).find((v) => v.done && !v.taken);
      if (q && go({ t: 'claim', q: q.slot }).ok) { quests++; continue; }
      if (h.bag.length && !h.worn[h.bag[0].slot] && go({ t: 'wear', id: h.bag[0].id }).ok) continue;
      const train = h.skills.find((id) => trainable(id) && go({ t: 'train', id }).ok);
      if (train) continue;
      if (want && want.is === 'pets' && go({ t: 'pet', id: 'ho' }).ok) continue;
      if (want && want.is === 'relics' && go({ t: 'relic', id: 'kinh' }).ok) continue;
      if (want?.is === 'count' && want.what === 'brew' && go({ t: 'brew', id: 'tuKhi', q: 1 }).ok) break;
      if (want?.is === 'count' && want.what === 'temper' && h.bag[0] && go({ t: 'temper', id: h.bag[0].id }).ok) break;
      if (want?.is === 'count' && want.what === 'reap') { if (h.plots[0] ? go({ t: 'reap', i: 0 }).ok : go({ t: 'sow', i: 0, c: 'thao' }).ok) break; }
      if (SKILL_IDS.some((id) => go({ t: 'learn', id }).ok)) continue;
      const up = UPGRADE_IDS.filter((k) => h.upgrades[k] < UPGRADES[k].max).sort((a, b) => upgradeCost(a, h.upgrades[a]) - upgradeCost(b, h.upgrades[b]))[0];
      if (!up || !go({ t: 'up', id: up }).ok) break;
    }
    if (h.realm === REALMS.length - 1) return { end: m, marks, quests, stuck: '', by, step: h.quest.step, next: CHAPTERS[h.quest.step]?.name ?? '' };
  }
  return { end: 999, step: h.quest.step, next: CHAPTERS[h.quest.step]?.name ?? '', marks, by, quests, stuck: `${riseBlock(h)} / ${questsOf(h, now)[0].quest.name}` };
}
describe('nhịp lên cấp', () => {
  it('Trúc Cơ trong nửa giờ đầu, Chân Tiên không dưới hai giờ và không quá mười giờ', () => {
    const fast = journey(4, 0), mid = journey(6, 0.25), slow = journey(8, 0.4), camp = journey(2.5, 0, 'camp'), road = journey(8, 0, 'road'), tower = journey(1.2, 0, 'tower');
    // PACE
    // Đủ tông môn, đạo lữ, sư phụ cũng không được rút ngắn chặng đường xuống dưới hai giờ
    const kin = journey(4, 0, 'cave', { sect: { id: 's000000000000', name: 'x', role: 'de', lv: SECT.maxLv }, arts: Object.fromEntries(SECT_ART_IDS.map((k) => [k, SECT.maxLv])), mate: { id: 't0', name: 'x', n: 999 }, master: { id: 't1', name: 'x' } });
    expect(kin.end).toBeGreaterThanOrEqual(120); expect(kin.end).toBeGreaterThan(fast.end * 0.75);
    // Không đường nào được nhanh hơn hẳn đi bí cảnh
    for (const [n, r] of Object.entries({ camp, road, tower })) expect(r.end, n).toBeGreaterThanOrEqual(120);
    // Treo máy đánh nhanh gấp mấy lần tay người vẫn không phá nhịp, dù giả sử thắng mọi trận
    expect(journey(0.3, 0, 'tower').end).toBeGreaterThanOrEqual(80); expect(journey(1.7, 0.3).end).toBeGreaterThanOrEqual(90);
    // Chuỗi nhiệm vụ đi hết được bằng những việc một mình làm được, không cần mạng
    for (const r of [fast, mid, slow]) expect(r.step, r.next).toBe(CHAPTERS.length);
    expect(mid.marks[1]).toBeLessThanOrEqual(30);
    expect(fast.end).toBeGreaterThanOrEqual(120);
    expect(mid.end).toBeLessThanOrEqual(480);
    expect(slow.end).toBeLessThanOrEqual(600);
  });
});
