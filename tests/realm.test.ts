import { describe, expect, it } from 'vitest';
import { act, type Act, type Hero } from '../src/core/hero';
import { newProgress } from '../src/engine/SaveStore';
import { LIMIT, Realm, type Store } from '../server/realm';

const H = 3600_000;
function make(): { room: Realm; time: { t: number }; data: Map<string, unknown>; call(p: string, b: unknown): Promise<{ status: number; body: Record<string, unknown> }> } {
  const data = new Map<string, unknown>(), time = { t: 1_800_000_000_000 };
  const store: Store = { get: async <T>(k: string) => structuredClone(data.get(k)) as T | undefined, put: async (k, v) => { data.set(k, structuredClone(v)); }, delete: async (k) => data.delete(k) };
  const room = new Realm(store, () => time.t);
  return { room, time, data, call: (p, b) => room.handle(p, typeof b === 'string' ? b : JSON.stringify(b), 'mang-a') };
}
type Me = { id: string; key: string; hero: Hero };
const open = async (m: ReturnType<typeof make>, save: unknown = newProgress()): Promise<Me> => { const r = await m.call('/new', { save }); expect(r.status).toBe(200); return r.body as unknown as Me; };
const acts = (list: Act[], at: number, from = 1): unknown[] => list.map((a, i) => ({ n: from + i, at: at + i * 2000, a }));

describe('sổ tu sĩ trên máy chủ', () => {
  it('trình duyệt tính trước, máy chủ tính lại, hai bên khớp nhau', async () => {
    const m = make(), me = await open(m), mine = structuredClone(me.hero), t = m.time.t, list: Act[] = [{ t: 'kill', k: 'bandit' }, { t: 'got', n: 20 }, { t: 'kill', k: 'archer' }, { t: 'got', n: 20 }, { t: 'up', id: 'congLuc' }];
    const sent = acts(list, t + 1000) as { n: number; at: number; a: Act }[]; for (const e of sent) act(mine, e.a, e.at);
    m.time.t += 60_000; const r = await m.call('/sync', { id: me.id, key: me.key, acts: sent }), h = r.body.hero as Hero;
    expect(r.body.bad).toEqual([]); for (const k of ['stones', 'tu', 'upgrades', 'mats', 'bag', 'rng'] as const) expect(h[k], k).toEqual(mine[k]);
  });
  it('sửa số trong trình duyệt không làm giàu lên', async () => {
    const m = make(), me = await open(m); m.time.t += 5000;
    const r = await m.call('/sync', { id: me.id, key: me.key, hero: { stones: 1e6 }, stones: 1e6, acts: acts([{ t: 'got', n: 1e6 }, { t: 'cheat' }, { t: 'loot', c: 'lien' }, { t: 'rise' }, { t: 'floor', n: 50 }], m.time.t) }), h = r.body.hero as Hero;
    expect(h.stones).toBe(0); expect(h.realm).toBe(0); expect(h.tower).toBe(0); expect(h.mats.lien).toBe(0); expect((r.body.bad as unknown[]).length).toBeGreaterThanOrEqual(4);
  });
  it('gửi lại cùng một lô không được tính hai lần', async () => {
    const m = make(), me = await open(m), lot = acts([{ t: 'kill', k: 'bandit' }, { t: 'got', n: 15 }], m.time.t); m.time.t += 30_000;
    const a = await m.call('/sync', { id: me.id, key: me.key, acts: lot }), b = await m.call('/sync', { id: me.id, key: me.key, acts: lot }); expect((a.body.hero as Hero).stones).toBe(15); expect((b.body.hero as Hero).stones).toBe(15); expect(b.body.n).toBe(2);
  });
  it('mã chuyển máy: mở đúng nhân vật, dùng một lần, hết hạn sau mười phút, hai máy không nuốt việc của nhau', async () => {
    const m = make(), me = await open(m, { ...newProgress(), stones: 300, name: 'Lục Vô Trần' }), c = await m.call('/code', { id: me.id, key: me.key }), two = await m.call('/claim', { code: String(c.body.code).toLowerCase() });
    expect((two.body.hero as Hero).stones).toBe(300); expect((two.body.hero as Hero).name).toBe('Lục Vô Trần'); expect((await m.call('/claim', { code: c.body.code })).status).toBe(404);
    m.time.t += 30_000; await m.call('/sync', { id: me.id, key: me.key, acts: acts([{ t: 'up', id: 'congLuc' }], m.time.t) }); const r = await m.call('/sync', { id: two.body.id, key: two.body.key, acts: acts([{ t: 'up', id: 'noiLuc' }], m.time.t) }), h = r.body.hero as Hero; expect(h.upgrades.congLuc).toBe(1); expect(h.upgrades.noiLuc).toBe(1);
    const late = await m.call('/code', { id: me.id, key: me.key }); m.time.t += LIMIT.codeLife + 1; expect((await m.call('/claim', { code: late.body.code })).status).toBe(404);
  });
  it('bế quan khi thoát game tính theo giờ máy chủ, tối đa 12 giờ', async () => {
    const m = make(), me = await open(m, { ...newProgress(), realm: 3, roots: { els: ['kim'], odd: null } }), one = make(), you = await open(one, { ...newProgress(), realm: 3, roots: { els: ['kim'], odd: null } }); m.time.t += 12 * H; one.time.t += 500 * H;
    const gain = async (x: typeof m, w: Me): Promise<number> => ((await x.call('/sync', { id: w.id, key: w.key, acts: [{ n: 1, at: 9e15, a: { t: 'wake' } }] })).body.hero as Hero).tu; const a = await gain(m, me); expect(a).toBeGreaterThan(0); expect(await gain(one, you)).toBeCloseTo(a, 5);
  });
  it('sai khóa thì không đọc được, gọi dồn dập thì bị chặn', async () => {
    const m = make(), me = await open(m); expect((await m.call('/sync', { id: me.id, key: 'x' })).status).toBe(401); expect((await m.call('/sync', { id: 'khong-co', key: me.key })).status).toBe(401); expect(JSON.stringify([...m.data])).not.toContain(me.key);
    let last = 200; for (let i = 0; i < LIMIT.callsPerMin + 2; i++) last = (await m.call('/sync', { id: me.id, key: me.key })).status; expect(last).toBe(429); m.time.t += 61_000; expect((await m.call('/sync', { id: me.id, key: me.key })).status).toBe(200);
  });
  it('gói rác không làm sập', async () => { const m = make(), me = await open(m, 'rác'); for (const b of ['', '{', '[]', 'null', '"a"', 'x'.repeat(LIMIT.body + 1)]) expect((await m.call('/sync', b)).status).toBeGreaterThanOrEqual(400); for (const list of ['x', [null, 5, {}, { n: 'a' }, { n: 1 }, { n: 1, a: { t: 'kill', k: '__proto__' } }, { n: 2, at: NaN, a: { t: 'melt', ids: { length: 9 } } }, { n: 3, a: { t: 'sow', i: 'a' } }]]) { const r = await m.call('/sync', { id: me.id, key: me.key, acts: list }); expect(r.status).toBe(200); expect(Number.isFinite((r.body.hero as Hero).stones)).toBe(true); } });
  it('hái trộm: chỉ khi chín, để phần cho chủ, chủ thấy tin, không trộm vườn mình', async () => {
    const m = make(), a = await open(m, { ...newProgress(), stones: 500 }), b = await open(m, { ...newProgress(), name: 'Kẻ Trộm' }); await m.call('/sync', { id: a.id, key: a.key, acts: acts([{ t: 'sow', i: 0, c: 'thao' }], m.time.t) });
    const rob = (who = a.id, i = 0): ReturnType<typeof m.call> => m.call('/steal', { id: b.id, key: b.key, who, i }); expect((await rob()).status).toBe(409); m.time.t += 5 * H; expect((await rob(b.id)).status).toBe(400); expect((await rob(a.id, 3)).status).toBe(404);
    expect((await rob()).status).toBe(200); expect((await rob()).status).toBe(200); expect((await rob()).status).toBe(409); const r = await m.call('/sync', { id: a.id, key: a.key }); expect((r.body.news as string[]).join()).toContain('Kẻ Trộm'); expect((r.body.hero as Hero).plots[0]?.lost).toBe(2); expect(((await m.call('/sync', { id: b.id, key: b.key })).body.hero as Hero).mats.thao).toBe(2);
  });
  it('bản lưu chuyển lên bị kẹp: đá tối đa 5000, không mang theo đồ, chiêu phải đúng cảnh giới', async () => { const m = make(), h = (await open(m, { ...newProgress(), stones: 1e9, realm: 0, skills: ['combo', 'swords', 'domain', 'rain'], mats: { lien: 999 }, tower: 9999, dan: { tayTuy: 99 } })).hero; expect(h.stones).toBe(LIMIT.stones); expect(h.skills).toEqual(['combo']); expect(h.mats.lien).toBe(0); expect(h.dan.tayTuy).toBe(0); expect(h.tower).toBe(LIMIT.tower); });
});
