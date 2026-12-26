import { describe, expect, it } from 'vitest';
import { act, awayGain, heroMods, tuSpeed, type Act, type Hero } from '../src/core/hero';
import { artCost, MASTER, MATE, newTies, parseTies, SECT, SECT_ART_IDS, tieTu, type Social } from '../src/core/ties';
import { newProgress } from '../src/engine/SaveStore';
import { packCard, parseCard, TOWN } from '../src/net/town';
import { Realm, type Store } from '../server/realm';

const MIN = 60_000, H = 60 * MIN;
interface Me { id: string; key: string; n: number; hero: Hero }
function make() {
  const data = new Map<string, unknown>(), time = { t: 1_800_000_000_000 };
  const store: Store = { get: async <T>(k: string) => structuredClone(data.get(k)) as T | undefined, put: async (k, v) => { data.set(k, structuredClone(v)); }, delete: async (k) => data.delete(k) };
  const room = new Realm(store, () => time.t), call = (p: string, b: unknown) => room.handle(p, JSON.stringify(b), 'mang');
  const open = async (name: string, realm = 1, stones = 2000): Promise<Me> => { const r = await call('/new', { save: { ...newProgress(), name, realm, stones } }); return { id: String(r.body.id), key: String(r.body.key), n: 0, hero: r.body.hero as Hero }; };
  const sync = async (m: Me, acts: Act[] = []) => { const r = await call('/sync', { id: m.id, key: m.key, name: m.hero.name, acts: acts.map((a) => ({ n: ++m.n, at: time.t, a })) }); m.hero = r.body.hero as Hero; return r.body as { news: string[]; bad: unknown[]; asks: number; hero: Hero }; };
  const soc = async (m: Me, op: string, d: object = {}) => { const r = await call('/soc', { id: m.id, key: m.key, op, ...d }); if (r.body.hero) m.hero = r.body.hero as Hero; return { ok: r.status === 200, why: String(r.body.why ?? ''), soc: r.body.soc as Social, body: r.body }; };
  /** Hai người cùng dẹp một bí cảnh, mỗi máy tự khai. */
  const duo = async (a: Me, b: Me, c: 'truc' | 'tinh' = 'truc') => { time.t += 2 * MIN; await sync(a, [{ t: 'clear', g: 1, c, w: [b.id] }]); time.t += 20_000; return sync(b, [{ t: 'clear', g: 1, c, w: [a.id] }]); };
  const acc = (m: Me) => data.get(`u:${m.id}`) as { hero: Hero };
  return { data, time, call, open, sync, soc, duo, acc };
}
/** Hai người đủ thân để kết đạo lữ. */
const close = async (w: ReturnType<typeof make>, a: Me, b: Me) => { for (let i = 0; i < 6; i++) { await w.duo(a, b); if (i === 3) w.time.t += 24 * H; } };

describe('tông môn', () => {
  it('lập, tên không trùng, cần Trúc Cơ và đủ đá', async () => {
    const w = make(), a = await w.open('Lục Vô Trần'), b = await w.open('Tố Nguyệt'), low = await w.open('Tân Thủ', 0), poor = await w.open('Nghèo', 1, 10);
    expect((await w.soc(low, 'make', { name: 'Thanh Vân' })).why).toContain('Trúc Cơ'); expect((await w.soc(poor, 'make', { name: 'Thanh Vân' })).why).toContain('Linh Thạch');
    const r = await w.soc(a, 'make', { name: 'Thanh Vân' }); expect(r.ok).toBe(true); expect(a.hero.stones).toBe(2000 - SECT.cost); expect(a.hero.ties.sect).toMatchObject({ name: 'Thanh Vân', role: 'chu', lv: 1 });
    expect((await w.soc(b, 'make', { name: 'thanh vân' })).why).toContain('đã có'); expect((await w.soc(b, 'make', { name: '<b>' })).ok).toBe(false); expect((await w.soc(b, 'make', { name: 'địt' })).ok).toBe(false);
  });
  it('xin vào, duyệt, chức vụ, mời ra; đệ tử không làm được việc của trưởng lão', async () => {
    const w = make(), a = await w.open('Chủ'), b = await w.open('Bê'), c = await w.open('Xê'); await w.soc(a, 'make', { name: 'Thanh Vân' }); const sect = a.hero.ties.sect?.id; await w.soc(a, 'open', { on: false });
    const j = await w.soc(b, 'join', { sect }); expect(j.ok).toBe(true); expect(j.soc.sect).toBeNull(); expect(j.soc.list[0].asked).toBe(true); expect((await w.soc(b, 'let', { who: b.id })).ok).toBe(false);
    expect((await w.soc(a, 'let', { who: b.id })).soc.sect?.members).toHaveLength(2); expect((await w.sync(b)).hero.ties.sect).toMatchObject({ role: 'de' });
    await w.soc(a, 'open', { on: true }); expect((await w.soc(c, 'join', { sect })).soc.sect?.members).toHaveLength(3);
    for (const [op, d] of [['kick', { who: c.id }], ['role', { who: c.id, role: 'lao' }], ['open', { on: false }], ['lift', {}], ['note', { text: 'x' }], ['hand', { who: b.id }], ['ask', { k: 'sect', who: a.id }]] as const) expect((await w.soc(b, op, d)).ok, op).toBe(false);
    await w.soc(a, 'role', { who: b.id, role: 'lao' }); expect((await w.soc(b, 'kick', { who: a.id })).ok).toBe(false); expect((await w.soc(b, 'kick', { who: c.id })).ok).toBe(true);
    const out = await w.sync(c); expect(out.hero.ties.sect).toBeNull(); expect(out.news.join()).toContain('không còn ở'); expect((await w.sync(c)).news).toEqual([]);
  });
  it('bị từ chối thì được báo và xin lại được', async () => {
    const w = make(), a = await w.open('Chủ'), b = await w.open('Bê'); await w.soc(a, 'make', { name: 'Thanh Vân' }); const sect = a.hero.ties.sect?.id; await w.soc(a, 'open', { on: false }); await w.soc(b, 'join', { sect }); await w.soc(a, 'bar', { who: b.id });
    expect((await w.sync(b)).news.join()).toContain('chưa nhận'); expect((await w.soc(b, 'view')).soc.list[0].asked).toBeUndefined(); expect((await w.soc(b, 'join', { sect })).soc.list[0].asked).toBe(true); expect((await w.soc(a, 'view')).soc.sect?.asks).toHaveLength(1);
  });
  it('góp đá có hạn mức, lên cấp bằng quỹ, kỹ năng không vượt cấp tông môn', async () => {
    const w = make(), a = await w.open('Chủ', 3, 5000); await w.soc(a, 'make', { name: 'Thanh Vân' });
    for (const n of [-100, 0, 50, 1e9, 1.5, 'x', null]) expect((await w.soc(a, 'give', { n })).ok, String(n)).toBe(false);
    expect((await w.soc(a, 'give', { n: SECT.giveDay })).ok).toBe(true); expect((await w.soc(a, 'give', { n: 100 })).why).toContain('Mỗi ngày'); expect(a.hero.ties.merit).toBe(SECT.giveDay / SECT.rate); expect((await w.soc(a, 'lift')).ok).toBe(false);
    await w.sync(a, [{ t: 'sart', id: 'kiem' }]); expect(a.hero.ties.arts.kiem).toBe(1); expect(a.hero.ties.merit).toBe(50 - artCost(0)); const r = await w.sync(a, [{ t: 'sart', id: 'kiem' }]); expect(r.bad).toHaveLength(1);
    for (let i = 0; i < 2; i++) { w.time.t += 24 * H; await w.soc(a, 'give', { n: SECT.giveDay }); } expect((await w.soc(a, 'lift')).soc.sect).toMatchObject({ lv: 2, fund: 0 }); await w.sync(a, [{ t: 'sart', id: 'kiem' }]); expect(a.hero.ties.arts.kiem).toBe(2);
  });
  it('cống hiến từ bí cảnh và việc hằng ngày chuyển vào quỹ đúng một lần', async () => {
    const w = make(), a = await w.open('Chủ'); await w.sync(a, [{ t: 'clear', g: 1, c: 'truc' }]); expect(a.hero.ties.merit).toBe(0); await w.soc(a, 'make', { name: 'Thanh Vân' }); w.time.t += 2 * MIN;
    await w.sync(a, [{ t: 'clear', g: 1, c: 'truc' }]); await w.sync(a); const v = await w.soc(a, 'view'); expect(a.hero.ties).toMatchObject({ merit: SECT.clear, fresh: 0 }); expect(v.soc.sect).toMatchObject({ fund: SECT.clear * SECT.fund }); expect(v.soc.sect?.members[0].give).toBe(SECT.clear);
  });
  it('tông chủ rời hoặc bỏ lâu thì có người lên thay, người cuối rời thì giải tán và tên dùng lại được', async () => {
    const w = make(), a = await w.open('Chủ'), b = await w.open('Bê'), c = await w.open('Xê'); await w.soc(a, 'make', { name: 'Thanh Vân' }); const sect = a.hero.ties.sect?.id; await w.soc(b, 'join', { sect }); await w.soc(c, 'join', { sect }); await w.soc(b, 'give', { n: 100 });
    w.time.t += SECT.idle - H; await w.sync(c); w.time.t += 2 * H; const v = await w.soc(c, 'view'); expect(v.soc.sect?.members.filter((m) => m.role === 'chu').map((m) => m.name)).toEqual(['Xê']);
    expect((await w.sync(a)).hero.ties.sect?.role).toBe('de'); await w.soc(c, 'leave'); expect((await w.soc(b, 'view')).soc.sect?.members.find((m) => m.name === 'Bê')?.role).toBe('chu'); expect((await w.soc(c, 'join', { sect })).why).toContain('chờ');
    await w.soc(a, 'leave'); await w.soc(b, 'leave'); expect((await w.soc(await w.open('Dê'), 'make', { name: 'Thanh Vân' })).ok).toBe(true); expect([...w.data.keys()].filter((k) => k.startsWith('s:'))).toHaveLength(1);
  });
  it('chat: lọc, giới hạn nhịp, chỉ người trong tông môn', async () => {
    const w = make(), a = await w.open('Chủ'), b = await w.open('Ngoài'); await w.soc(a, 'make', { name: 'Thanh Vân' }); w.time.t += 5000; const r = await w.soc(a, 'say', { text: 'xem http://x.vn <img>' }); expect((r.body.chat as { m: string }[])[0].m).toContain('[liên kết]');
    expect((await w.soc(a, 'say', { text: 'nữa' })).ok).toBe(false); expect((await w.soc(b, 'say', { text: 'chào' })).ok).toBe(false); expect((await w.soc(b, 'chat')).body.chat).toEqual([]);
    for (let i = 0; i < SECT.chat + 5; i++) { w.time.t += 3000; await w.soc(a, 'say', { text: `câu ${i}` }); } expect((await w.soc(a, 'chat')).body.chat).toHaveLength(SECT.chat);
  });
});

describe('đạo lữ', () => {
  it('thân mật chỉ tăng khi cả hai máy cùng khai, có hạn mỗi ngày', async () => {
    const w = make(), a = await w.open('A'), b = await w.open('B'), fond = async () => (await w.soc(a, 'view')).soc.fond[0]?.n ?? 0;
    for (let i = 0; i < 3; i++) { w.time.t += 2 * MIN; await w.sync(a, [{ t: 'clear', g: 1, c: 'truc', w: [b.id, a.id, b.id] }]); } expect(await fond()).toBe(0);
    await w.sync(b, [{ t: 'clear', g: 1, c: 'van', w: [a.id] }]); expect(await fond()).toBe(0); for (let i = 0; i < 7; i++) await w.duo(a, b); expect(await fond()).toBe(MATE.clear * MATE.clearsDay);
  });
  it('đủ thân mới ngỏ lời được, nhận lời thì cả hai cùng có, chia tay thì chờ một ngày', async () => {
    const w = make(), a = await w.open('A'), b = await w.open('B'), c = await w.open('C'); expect((await w.soc(a, 'ask', { k: 'mate', who: b.id })).why).toContain('thân mật'); await close(w, a, b);
    expect((await w.soc(a, 'ask', { k: 'mate', who: a.id })).ok).toBe(false); expect((await w.soc(a, 'ask', { k: 'mate', who: b.id })).ok).toBe(true); expect((await w.soc(a, 'ask', { k: 'mate', who: b.id })).ok).toBe(false);
    const got = await w.sync(b); expect(got.asks).toBe(1); expect(got.news.join()).toContain('kết đạo lữ'); expect((await w.soc(c, 'yes', { k: 'mate', from: a.id })).ok).toBe(false);
    const y = await w.soc(b, 'yes', { k: 'mate', from: a.id }); expect(y.soc.mate).toMatchObject({ id: a.id, n: 60 }); await w.sync(a); expect(a.hero.ties.mate?.id).toBe(b.id); expect((await w.soc(a, 'view')).soc.mate?.room).toBe(y.soc.mate?.room); expect(y.soc.mate?.room).toMatch(/^bc[0-9a-f]{10}$/);
    await w.soc(a, 'part', { k: 'mate', who: b.id }); await w.sync(b); expect(b.hero.ties.mate).toBeNull(); expect((await w.soc(b, 'ask', { k: 'mate', who: a.id })).why).toContain('chia tay');
  });
  it('song tu: chỉ đạo lữ, mỗi ngày hai lượt có thưởng, không tính vào hai mươi bí cảnh', async () => {
    const w = make(), a = await w.open('A'), b = await w.open('B'); expect((await w.sync(a, [{ t: 'clear', g: 1, c: 'tinh', w: [b.id] }])).bad).toHaveLength(1); await close(w, a, b); await w.soc(a, 'ask', { k: 'mate', who: b.id }); await w.soc(b, 'yes', { k: 'mate', from: a.id }); w.time.t += 24 * H;
    const says: string[] = []; for (let i = 0; i < 3; i++) { await w.duo(a, b, 'tinh'); says.push(...(await w.sync(a)).news); } expect(says.filter((s) => s.includes('Song tu'))).toHaveLength(MATE.duoDay); expect(a.hero.trips.tinh).toBeUndefined(); expect(a.hero.ties.mate?.n).toBe(60 + 3 * MATE.clear + 2 * MATE.duoFond);
  });
});

describe('sư đồ', () => {
  const bind = async (w: ReturnType<typeof make>, m: Me, p: Me) => { expect((await w.soc(p, 'ask', { k: 'pupil', who: m.id })).why).toBe(''); expect((await w.soc(m, 'yes', { k: 'pupil', from: p.id })).why).toBe(''); await w.sync(p); };
  it('bái sư hoặc thu đồ, chênh cảnh giới, nhiều nhất ba đồ đệ', async () => {
    const w = make(), m = await w.open('Thầy', 5), p = await w.open('Trò', 0), peer = await w.open('Ngang', 4); expect((await w.soc(peer, 'ask', { k: 'pupil', who: m.id })).ok).toBe(false); await bind(w, m, p); expect(p.hero.ties.master?.id).toBe(m.id); expect(m.hero.ties.pupils).toHaveLength(1);
    const q = await w.open('Hai', 1); await w.soc(m, 'ask', { k: 'master', who: q.id }); expect((await w.soc(q, 'yes', { k: 'master', from: m.id })).soc.master?.name).toBe('Thầy'); await bind(w, m, await w.open('Ba', 1)); expect((await w.soc(await w.open('Bốn', 1), 'ask', { k: 'pupil', who: m.id })).why).toContain('nhiều nhất');
    await w.soc(p, 'part', { k: 'master', who: m.id }); await w.sync(m); expect(m.hero.ties.pupils).toHaveLength(2);
  });
  it('đồ đệ đột phá thì sư phụ được thưởng một lần, tới Hóa Thần thì xuất sư', async () => {
    const w = make(), m = await w.open('Thầy', 6, 0), p = await w.open('Trò', 0, 5000); await bind(w, m, p);
    const rise = async () => { const acc = structuredClone(w.data.get(`u:${p.id}`)) as { hero: Hero }; acc.hero.stones = 5000; acc.hero.tu = 1e5; acc.hero.upgrades = { congLuc: 8, noiLuc: 8, hoiKhi: 8, thePhach: 8 }; w.data.set(`u:${p.id}`, acc); return w.sync(p, [{ t: 'rise' }]); };
    await rise(); expect(p.hero.realm).toBe(1); await w.sync(m); expect(m.hero.stones).toBe(MASTER.rise); await w.sync(m); expect(m.hero.stones).toBe(MASTER.rise); await rise(); await rise(); w.time.t += 24 * H; await rise();
    await w.sync(m); expect(p.hero.ties.master).toBeNull(); expect(m.hero.ties).toMatchObject({ pupils: [], raised: 1 }); expect(m.hero.stones).toBe(MASTER.rise * (1 + 2 + 3 + 4) + MASTER.gradMaster);
  });
  it('sư đồ đi chung: thưởng lần đầu trong ngày, đồ đệ vào bậc cao vẫn được phần của bậc mình', async () => {
    const w = make(), m = await w.open('Thầy', 6, 0), p = await w.open('Trò', 0, 0); await bind(w, m, p); w.time.t += 2 * MIN; await w.sync(m, [{ t: 'clear', g: 8, c: 'song', w: [p.id] }]); const s0 = m.hero.stones;
    const r = await w.sync(p, [{ t: 'clear', g: 8, c: 'song', w: [m.id] }]); expect(r.bad).toEqual([]); expect(r.news.join()).toContain('sư phụ'); expect(p.hero.trips.song).toBeUndefined(); expect(p.hero.stones).toBe(40 + 30 * 2); await w.sync(m); expect(m.hero.stones).toBe(s0 + MASTER.lessonStones); await w.duo(m, p); await w.sync(m); expect(m.hero.stones).toBeLessThan(s0 + MASTER.lessonStones * 2 + 100);
  });
});

describe('an toàn', () => {
  it('người khác động vào sổ thì mình không mất tu vi bế quan', async () => {
    const w = make(), m = await w.open('Thầy', 5), p = await w.open('Trò', 0), before = w.acc(m).hero.seen; w.time.t += 6 * H; const want = awayGain(w.acc(m).hero, w.time.t).tu; expect(want).toBeGreaterThan(0);
    await w.soc(p, 'ask', { k: 'pupil', who: m.id }); expect(w.acc(m).hero.seen).toBe(before); const h = w.acc(m).hero; h.plots = [{ crop: 'thao', at: 1, wet: 0, lost: 0 }]; act(h, { t: 'robbed', i: 0, n: 1 }, w.time.t); expect(h.seen).toBe(before); expect(h.plots[0]?.lost).toBe(1); expect(awayGain(h, w.time.t).tu).toBe(want);
  });
  it('sổ mở từ bản cũ, thiếu phần quan hệ, vẫn chạy cả khi là mình lẫn khi là người khác', async () => {
    const w = make(), a = await w.open('Mới', 5), b = await w.open('Cũ', 0); const old = structuredClone(w.data.get(`u:${b.id}`)) as { hero: Partial<Hero> }; delete old.hero.ties; w.data.set(`u:${b.id}`, old);
    expect((await w.soc(a, 'ask', { k: 'master', who: b.id })).why).toBe(''); expect((await w.sync(b)).hero.ties).toBeTruthy(); expect((await w.soc(b, 'yes', { k: 'master', from: a.id })).ok).toBe(true);
  });
  it('khai khống việc của máy chủ hoặc gửi rác thì không được gì', async () => {
    const w = make(), a = await w.open('A'); await w.sync(a, [{ t: 'loot', c: 'lien' }, { t: 'robbed', i: 0, n: 1 }, { t: 'sart', id: '__proto__' as never }, { t: 'sart', id: 'kiem' }, { t: 'clear', g: 1, c: 'truc', w: 'x' as never }]); expect(a.hero.ties).toMatchObject({ arts: {}, merit: 0 });
    for (const d of [{}, { op: 5 }, { op: 'ask' }, { op: 'ask', k: 'mate', who: 'x' }, { op: 'yes', k: 'toString', from: a.id }, { op: 'part' }, { op: 'join', sect: 's:' }, { op: 'constructor' }]) { const r = await w.call('/soc', { id: a.id, key: a.key, ...d }); expect([400, 409]).toContain(r.status); }
    for (const raw of [null, 5, 'x', [], { sect: { id: 'x' }, pupils: 'x', arts: { kiem: 99 } }]) { const t = parseTies(raw); expect(t.sect).toBeNull(); expect(t.pupils).toEqual([]); expect(t.arts.kiem ?? 0).toBeLessThanOrEqual(SECT.maxLv); }
  });
  it('buff quan hệ vừa phải, và rời tông môn thì kỹ năng ngủ yên', () => {
    const h = { ...newProgress(), roots: { els: ['kim' as const], odd: null } } as unknown as Hero, base = tuSpeed(h); h.ties = { ...newTies(), sect: { id: 's0', name: 'x', role: 'de', lv: 5 }, arts: Object.fromEntries(SECT_ART_IDS.map((k) => [k, 5])), mate: { id: 't', name: 'x', n: 999 }, master: { id: 't', name: 'x' } };
    expect(tieTu(h.ties)).toBeCloseTo(0.42); expect(tuSpeed(h) / base).toBeLessThan(1.5); const on = heroMods(newProgress(), h, 0); expect(on.attack).toBeCloseTo(0.1); h.ties.sect = null; expect(heroMods(newProgress(), h, 0).attack).toBe(0);
  });
  it('trưởng lão xóa được lời trong chat, người thường chỉ xóa lời mình; gọi đạo lữ không làm phiền dồn dập', async () => {
    const w = make(), a = await w.open('Chủ'), b = await w.open('Bê'); await w.soc(a, 'make', { name: 'Thanh Vân' }); await w.soc(b, 'join', { sect: a.hero.ties.sect?.id }); w.time.t += 5000; await w.soc(a, 'say', { text: 'một' }); await w.soc(b, 'say', { text: 'hai' });
    expect((await w.soc(b, 'wipe', { n: 1 })).ok).toBe(false); expect((await w.soc(b, 'wipe', { n: 2 })).ok).toBe(true); expect((await w.soc(a, 'wipe', { n: 1 })).body.chat).toEqual([]);
    expect((await w.soc(a, 'duo')).ok).toBe(false); await close(w, a, b); await w.soc(a, 'ask', { k: 'mate', who: b.id }); await w.soc(b, 'yes', { k: 'mate', from: a.id }); await w.sync(b);
    await w.soc(a, 'duo'); await w.soc(a, 'duo'); expect((await w.sync(b)).news.filter((n) => n.includes('Song Tu'))).toHaveLength(1); expect((await w.soc(b, 'view')).soc.mate?.wait).toBe(true); expect((await w.soc(a, 'view')).soc.mate?.wait).toBe(false); w.time.t += MATE.callLife; expect((await w.soc(b, 'view')).soc.mate?.wait).toBe(false);
  });
  it('người bị mời ra không tự vào lại được; chặn thì không ngỏ lời lại được', async () => {
    const w = make(), a = await w.open('Chủ', 5), b = await w.open('Bê'); await w.soc(a, 'make', { name: 'Thanh Vân' }); const sect = a.hero.ties.sect?.id; await w.soc(b, 'join', { sect }); await w.soc(a, 'kick', { who: b.id });
    expect((await w.soc(b, 'join', { sect })).why).toContain('mời ra'); await w.soc(a, 'ask', { k: 'sect', who: b.id }); expect((await w.soc(b, 'yes', { k: 'sect', from: a.id })).soc.sect?.members).toHaveLength(2);
    await w.soc(b, 'ask', { k: 'pupil', who: a.id }); expect((await w.soc(a, 'no', { k: 'pupil', from: b.id, mute: true })).soc.asks).toEqual([]); expect((await w.soc(b, 'ask', { k: 'pupil', who: a.id })).why).toContain('không nhận');
  });
  it('thẻ tu sĩ dài nhất vẫn lọt giới hạn', () => {
    const c = { ...parseCard(''), realm: 9, kills: 1e9, tower: 9999, path: 'kiem' as const, roots: { els: ['kim', 'moc', 'thuy', 'hoa', 'tho'] as never, odd: 'phong' as const }, talents: parseCard(JSON.stringify({ r: 9, talents: [] })).talents, home: `t${'a'.repeat(16)}`, sect: 'Ư'.repeat(SECT.nameMax), mate: 'Ư'.repeat(18), master: 'Ư'.repeat(18) };
    expect(packCard(c).length).toBeLessThanOrEqual(TOWN.card - 100); expect(parseCard(packCard(c))).toMatchObject({ sect: c.sect, mate: c.mate, master: c.master }); expect(parseCard('{"s":"<img src=x>"}').sect).toBe('img srcx');
  });
});
