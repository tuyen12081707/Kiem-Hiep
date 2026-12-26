import { describe, expect, it } from 'vitest';
import { ART_IDS, ENEMIES, MASTERY, PATH_ART, SKILL_IDS, SKILLS } from '../src/core/balance';
import { CAVE_IDS, caveBosses, caveFoe, CAVES } from '../src/core/cave';
import { act, fits, type Act, type Hero } from '../src/core/hero';
import { insight, levelOf, phaseName, spentOn, stepOf, toNext, tuCap, tuNeed, tuSpan } from '../src/core/level';
import { CHAPTERS, questsOf, questsReady } from '../src/core/quests';
import { newHero } from '../server/realm';
import { parseProgress } from '../src/engine/SaveStore';

const T0 = 1_800_000_000_000, hero = (o: object = {}): Hero => Object.assign(newHero({ version: 2, realm: 0, stones: 0, seed: 9 } as never, T0) as Hero, o);
const PATHS = ['kiem', 'the', 'phap', 'linh'] as const;
describe('cấp tu luyện', () => {
  it('mỗi cảnh giới mười cấp, đầy cấp mười đúng lúc đủ tu vi đột phá', () => {
    for (let r = 0; r < 9; r++) { expect(levelOf({ realm: r, tu: 0 })).toBe(r * 10 + 1); expect(stepOf(r, tuNeed(r))).toBe(10); expect(stepOf(r, tuNeed(r) - 1)).toBe(9); }
    expect(levelOf({ realm: 9, tu: tuCap(9) })).toBe(100); expect(phaseName({ realm: 1, tu: 0 })).toBe('Trúc Cơ sơ kỳ');
  });
  it('mốc lên cấp nối nhau không hở', () => { for (let r = 0; r < 10; r++) for (let k = 0, tu = 0; k < 9; k++) { const { from, to } = toNext({ realm: r, tu }); expect(from).toBeCloseTo(tu); expect(stepOf(r, to)).toBe(k + 2); tu = to; } expect(toNext({ realm: 3, tu: tuSpan(3) }).to).toBe(0); });
  it('luyện chiêu tốn điểm, có trần, thu lại được', () => {
    const h = hero({ realm: 5, stones: 500, path: 'kiem', skills: ['combo', 'wave', 'shadowcut'] }), was = insight(h);
    expect(act(h, { t: 'train', id: 'combo' }, T0).ok).toBe(false); expect(act(h, { t: 'train', id: 'quake' }, T0).ok).toBe(false);
    for (let i = 0; i < 9; i++) act(h, { t: 'train', id: 'wave' }, T0); expect(h.arts.wave).toBe(MASTERY.max); expect(insight(h)).toBe(was - spentOn(MASTERY.max));
    expect(act(h, { t: 'forget' }, T0).ok).toBe(true); expect(insight(h)).toBe(was); expect(h.stones).toBe(500 - MASTERY.forget);
  });
});
describe('chiêu riêng từng đường', () => {
  it('mỗi đường bảy chiêu dùng được, một tuyệt học riêng của tiên hoặc ma, chiêu đầu miễn phí', () => {
    for (const path of PATHS) for (const dao of ['tien', 'ma'] as const) { const l = SKILL_IDS.filter((id) => SKILLS[id].path && fits({ path, dao }, id)); expect(l).toHaveLength(7); expect(l.filter((id) => SKILLS[id].dao)).toHaveLength(1); expect(l.filter((id) => SKILLS[id].cost === 0)).toHaveLength(1); }
    expect(Object.keys(PATH_ART)).toHaveLength(32); for (const id of Object.keys(PATH_ART)) expect(ART_IDS).toContain(id);
  });
  it('không học được chiêu đường khác, chọn đường rồi không đổi được', () => {
    const h = hero({ realm: 5, stones: 9999 }); expect(act(h, { t: 'path', id: 'phap' }, T0).ok).toBe(true); expect(h.skills).toContain('firelotus'); expect(act(h, { t: 'path', id: 'the' }, T0).ok).toBe(false);
    expect(act(h, { t: 'learn', id: 'quake' }, T0).ok).toBe(false); expect(act(h, { t: 'learn', id: 'icelance' }, T0).ok).toBe(true);
  });
});
describe('nhiệm vụ', () => {
  it('đếm, nhận thưởng một lần, xong thì sang bước kế', () => {
    const h = hero(); expect(act(h, { t: 'claim', q: 'main' }, T0).ok).toBe(false);
    for (let i = 0; i < 3; i++) act(h, { t: 'kill', k: 'bandit' }, T0 + i); expect(questsReady(h, T0)).toBe(1);
    const tu = h.tu, r = act(h, { t: 'claim', q: 'main' }, T0); expect(r.ok).toBe(true); expect(h.tu).toBeGreaterThan(tu); expect(h.quest.step).toBe(1); expect(act(h, { t: 'claim', q: 'main' }, T0).ok).toBe(false);
  });
  it('sang ngày mới thì việc hằng ngày về không, bước chính giữ nguyên', () => { const h = hero(); for (let i = 0; i < 20; i++) act(h, { t: 'kill', k: 'bandit' }, T0 + i); const daily = (now: number): number => questsOf(h, now).find((q) => q.slot === 0)?.have ?? -1; expect(daily(T0)).toBe(20); expect(daily(T0 + 86400_000)).toBe(0); expect(questsOf(h, T0 + 86400_000)[0].done).toBe(true); });
  it('tu vi đầy thì không cho nhận, để khỏi mất thưởng', () => { const h = hero({ tu: tuCap(0) }); for (let i = 0; i < 3; i++) act(h, { t: 'kill', k: 'bandit' }, T0 + i); expect(act(h, { t: 'claim', q: 'main' }, T0).ok).toBe(false); expect(h.quest.step).toBe(0); });
  it('dữ liệu rác không làm hỏng sổ', () => { const h = hero(); for (const q of [null, -1, 99, 'x', {}, NaN]) expect(act(h, { t: 'claim', q } as unknown as Act, T0, true).ok).toBe(false); });
  it('người đã mạnh không nhảy cảnh giới bằng chuỗi nhiệm vụ đầu', () => { for (const c of CHAPTERS) expect(c.prize.tu).toBeLessThanOrEqual(0.2); });
});
describe('bí cảnh', () => {
  it('nơi nào cũng có luật ghi rõ, có Boss, mở dần theo cảnh giới', () => {
    expect(CAVE_IDS).toHaveLength(20); for (const id of CAVE_IDS) { expect(CAVES[id].twist.length).toBeGreaterThan(8); expect(caveBosses(id).length).toBeGreaterThan(0); expect(id).toMatch(/^[a-z]{1,8}$/); for (const k of caveBosses(id)) expect(caveFoe(id, ENEMIES[k]).hp).toBeGreaterThan(0); }
    for (let r = 0; r < 9; r++) expect(CAVE_IDS.some((id) => CAVES[id].realm === r), `cảnh giới ${r}`).toBe(true);
  });
  it('thưởng lần đầu chỉ có một lần', () => { const h = hero(); expect(act(h, { t: 'clear', g: 1, c: 'truc' }, T0).first).toBe(true); expect(act(h, { t: 'clear', g: 1, c: 'truc' }, T0 + 90_000).first).toBe(false); const r = act(h, { t: 'clear', g: 1, c: 'tien' }, T0 + 180_000, true); expect(r.ok).toBe(true); expect(r.first, 'nơi quá sức mình thì không được ghi là đã dẹp').toBe(false); expect(h.trips.tien).toBeUndefined(); });
});
describe('bản lưu cũ', () => {
  it('giữ nguyên cảnh giới, chiêu, đá; thêm được đường tu mà không mất gì', () => {
    const old = { version: 1, area: 'temple', stones: 321, realm: 3, upgrades: { congLuc: 3, noiLuc: 2, hoiKhi: 2, thePhach: 2 }, skills: ['combo', 'wave', 'dash', 'swords', 'talisman', 'thunder'], cleared: ['bamboo:0'], finished: false, kills: 40, parries: 2, deaths: 1, playTime: 900 };
    const p = parseProgress(JSON.stringify(old)) as Hero & { area: string }; expect(p.realm).toBe(3); expect(p.stones).toBe(321); for (const s of old.skills) expect(p.skills).toContain(s); expect(p.quest.step).toBe(0);
    act(p, { t: 'path', id: 'linh' }, T0); expect(p.skills).toContain('foxswarm'); expect(p.carried).toHaveLength(4); expect(p.stones).toBe(321);
  });
});
