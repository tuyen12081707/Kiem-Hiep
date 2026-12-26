import { describe, expect, it } from 'vitest';
import { act, type Act, type Hero } from '../src/core/hero';
import { DUEL, eloShift, honours, judge, newStanding, nextRaidHp, parseStanding, RAID, raidCap, raidOpen, raidWindow, seasonEnd, seasonOf, turnSeason, type Boss, type Match, type Outcome, type RankView } from '../src/core/rank';
import { newProgress } from '../src/engine/SaveStore';
import { googleTeller } from '../server/google';
import { Realm, type Store } from '../server/realm';

const S = 1000, MIN = 60 * S, H = 60 * MIN, T0 = Date.UTC(2027, 1, 10, 0, 5);
interface Me { id: string; key: string; n: number; hero: Hero }
function make() {
  const data = new Map<string, unknown>(), time = { t: T0 };
  const store: Store = { get: async <T>(k: string) => structuredClone(data.get(k)) as T | undefined, put: async (k, v) => { data.set(k, structuredClone(v)); }, delete: async (k) => data.delete(k) };
  const room = new Realm(store, () => time.t, async (t) => (t.startsWith('ve-') ? t.slice(3) : null)), call = (p: string, b: unknown) => room.handle(p, JSON.stringify(b), '');
  const open = async (name: string, realm = 2): Promise<Me> => { const r = await call('/new', { save: { ...newProgress(), name, realm, stones: 100 } }); return { id: String(r.body.id), key: String(r.body.key), n: 0, hero: r.body.hero as Hero }; };
  const sync = async (m: Me, acts: Act[] = []) => { const r = await call('/sync', { id: m.id, key: m.key, name: m.hero.name, acts: acts.map((a) => ({ n: ++m.n, at: time.t, a })) }); m.hero = r.body.hero as Hero; return r.body as { news: string[]; bad: [number, string][]; google: boolean }; };
  const rank = async (m: Me, op: string, d: object = {}) => { const r = await call('/rank', { id: m.id, key: m.key, op, ...d }); return { ok: r.status === 200, why: String(r.body.why ?? ''), ...(r.body as { match?: Match; wait?: number; out?: Outcome; boss?: Boss; rank?: RankView }) }; };
  /** Ghép hai người rồi đánh xong sau ms. */
  const fight = async (a: Me, b: Me, ra: string, rb: string | null, ms = 90 * S) => { await rank(a, 'find'); time.t += S; const mb = (await rank(b, 'find')).match, ma = (await rank(a, 'find')).match; expect(ma?.m).toBe(mb?.m); time.t += ms; const x = await rank(a, 'done', { m: ma?.m, r: ra }), y = rb ? await rank(b, 'done', { m: mb?.m, r: rb }) : null; return { m: ma?.m, x, y }; };
  return { data, time, call, open, sync, rank, fight };
}

describe('điểm hạng', () => {
  it('thắng người mạnh được nhiều, thắng người yếu được ít, tổng gần như không đổi', () => {
    expect(eloShift(1000, 1000, 1, 20)).toBe(16); expect(eloShift(1000, 1400, 1, 20)).toBeGreaterThan(26); expect(eloShift(1400, 1000, 1, 20)).toBeLessThan(6); expect(eloShift(1000, 1000, 1, 0)).toBe(24); expect(eloShift(1200, 1000, 0.5, 20)).toBeLessThan(0);
  });
  it('phân xử hai lời khai', () => {
    const L = 60 * S;
    expect(judge('w', 'l', L, false)).toBe(1); expect(judge('l', 'w', L, false)).toBe(0); expect(judge('l', null, L, false)).toBe(0); expect(judge('w', 'w', L, false)).toBe('void'); expect(judge('l', 'l', L, false)).toBe(0.5); expect(judge('d', 'd', L, false)).toBe(0.5);
    expect(judge('w', null, L, false)).toBeNull(); expect(judge('w', null, L, true)).toBe(1); expect(judge('left', null, L, true)).toBe(1); expect(judge('left', 'broke', L, false)).toBe(1); expect(judge('left', 'left', L, false)).toBe('void');
    expect(judge('w', 'l', 9 * S, false)).toBe(1); expect(judge('l', null, 9 * S, false)).toBeNull(); expect(judge('l', null, 9 * S, true)).toBe('void'); expect(judge('broke', 'left', 9 * S, false)).toBe('void');
    expect(judge('left', null, 5 * S, true)).toBe('void'); expect(judge('none', null, L, false)).toBe('void'); expect(judge('w', 'd', L, false)).toBe('void'); expect(judge('broke', 'broke', L, false)).toBe('void');
  });
  it('mùa theo tháng giờ Việt Nam, sang mùa điểm co lại, ngoại trang còn nguyên', () => {
    expect(seasonOf(Date.UTC(2026, 11, 26))).toBe(1); expect(seasonOf(Date.UTC(2027, 0, 31, 16, 59))).toBe(1); expect(seasonOf(Date.UTC(2027, 0, 31, 17, 0))).toBe(2); expect(seasonEnd(1)).toBe(Date.UTC(2027, 0, 31, 17)); expect(seasonOf(seasonEnd(5))).toBe(6);
    const r = { ...newStanding(T0), elo: 1400, peak: 1420, floor: 33, games: 9 }; expect(honours(r)).toEqual(expect.arrayContaining(['hao', 'thanh', 'ngan', 'thap', 'xich'])); expect(honours(r)).toEqual([]);
    expect(turnSeason(r, T0)).toBe(false); expect(turnSeason(r, T0 + 40 * 24 * H)).toBe(true); expect(r).toMatchObject({ elo: 1200, peak: 1200, floor: 0, games: 0 }); expect(r.looks).toContain('thanh');
  });
  it('bản lưu rác vẫn đọc được, danh hiệu phải có mới đeo', () => {
    for (const x of [null, 3, 'a', { elo: NaN, looks: ['than', 'x', 'than'], title: 'tien' }, { elo: 1e9, title: '__proto__' }]) { const r = parseStanding(x); expect(r.elo).toBeLessThanOrEqual(9999); expect(r.title).toBeNull(); }
    expect(parseStanding({ looks: ['than'], title: 'than' }).title).toBe('than');
  });
});

describe('đấu trường trên máy chủ', () => {
  it('ghép hai người cùng phòng, cộng trừ điểm một lần, thưởng đá, lên bảng', async () => {
    const w = make(), a = await w.open('A'), b = await w.open('B'), { m, x, y } = await w.fight(a, b, 'w', 'l');
    expect(x.wait).toBeGreaterThan(0); expect(y?.out).toMatchObject({ res: 'l', delta: -24, elo: 976 }); expect((await w.rank(a, 'done', { m, r: 'w' })).out).toMatchObject({ res: 'w', delta: 24, elo: 1024 });
    await w.sync(a); await w.sync(b); expect(a.hero.stones).toBe(100 + DUEL.win); expect(b.hero.stones).toBe(100 + DUEL.lose); expect(a.hero.rank).toMatchObject({ elo: 1024, win: 1, games: 1 });
    expect((await w.rank(b, 'view')).rank?.boards.elo.map((r) => r.name)).toEqual(['A', 'B']);
  });
  it('cùng nhận thắng thì hủy, đối thủ im lặng thì chờ rồi mới tính, người lạ không khai hộ được', async () => {
    const w = make(), a = await w.open('A'), b = await w.open('B'), c = await w.open('C'); expect((await w.fight(a, b, 'w', 'w')).y?.out?.res).toBe('void');
    const { m, x } = await w.fight(a, b, 'left', null); expect(x.out).toBeUndefined(); expect((await w.rank(c, 'done', { m, r: 'l' })).ok).toBe(false); w.time.t += DUEL.wait + S; expect((await w.rank(a, 'done', { m, r: 'left' })).out).toMatchObject({ res: 'w' }); expect((await w.rank(b, 'done', { m, r: 'w' })).out).toMatchObject({ res: 'l' });
  });
  it('hai người chỉ tính điểm vài trận mỗi ngày, bỏ hàng chờ thì không bị ghép, chưa Trúc Cơ thì chưa vào', async () => {
    const w = make(), a = await w.open('A'), b = await w.open('B'), low = await w.open('Lùn', 0); expect((await w.rank(low, 'find')).why).toContain('Trúc Cơ');
    for (let i = 0; i < DUEL.samePair; i++) await w.fight(a, b, 'w', 'l'); await w.rank(a, 'find'); expect((await w.rank(b, 'find')).match).toBeUndefined();
    const c = await w.open('C'); await w.rank(a, 'quit'); await w.rank(b, 'quit'); expect((await w.rank(c, 'find')).match).toBeUndefined(); w.time.t += DUEL.gone + S; expect((await w.rank(b, 'find')).match).toBeUndefined();
  });
  it('sửa điểm trong gói không ăn thua', async () => { const w = make(), a = await w.open('A'); a.hero.rank.elo = 3000; expect((await w.sync(a, [{ t: 'title', id: 'tien' }])).bad).toHaveLength(1); expect(a.hero.rank.elo).toBe(DUEL.start); });
  it('hết mùa: mười hạng đầu được Phong Thần', async () => { const w = make(), a = await w.open('A'), b = await w.open('B'); await w.fight(a, b, 'w', 'l'); await w.sync(a); w.time.t += 30 * 24 * H; expect((await w.sync(a)).news.join()).toContain('Phong Thần'); expect(a.hero.rank.looks).toContain('than'); expect(a.hero.rank.elo).toBe(1012); expect((await w.sync(a, [{ t: 'title', id: 'than' }])).bad).toEqual([]); expect(a.hero.rank.title).toBe('than'); });
  it('tháp ghi thành tích mùa và lên bảng', async () => { const w = make(), a = await w.open('A'); for (let i = 1; i <= 3; i++) { w.time.t += 6 * S; await w.sync(a, [{ t: 'floor', n: i }]); } expect(a.hero.rank.floor).toBe(3); expect((await w.rank(a, 'view')).rank?.boards.floor[0]).toMatchObject({ name: 'A', v: 3 }); });
});

describe('Thiên Yêu', () => {
  it('mở nửa giờ mỗi ba giờ, máu chung giảm theo mọi người, chết thì ai cũng có thưởng', async () => {
    const w = make(), a = await w.open('A'), b = await w.open('B'); w.time.t = raidWindow(T0) * RAID.every + MIN; expect(raidOpen(w.time.t)).toBe(true);
    const day = async (m: Me, p: number) => { const r = await w.rank(m, 'raid'); expect(r.ok, r.why).toBe(true); w.time.t += 100 * S; return (await w.rank(m, 'hit', { p })).boss; };
    expect(await day(a, 80)).toMatchObject({ hp: RAID.hp - 80, mine: 80, left: 2 }); expect((await w.rank(a, 'hit', { p: 80 })).boss?.mine).toBe(80); await day(b, 90); const end = await day(a, 100); expect(end).toMatchObject({ hp: 0, slain: true, open: false }); expect((await w.rank(b, 'raid')).why).toContain('đã bị diệt');
    expect((await w.sync(b)).news.join()).toContain('bị diệt'); expect(b.hero.mats.ngoc).toBe(2); expect(b.hero.stones).toBe(100 + 30 + 36 + 50); expect((await w.sync(b)).news).toEqual([]);
    w.time.t += RAID.every; expect((await w.rank(b, 'view')).rank?.boss).toMatchObject({ slain: false, mine: 0, max: nextRaidHp(270, true) }); expect((await w.rank(b, 'view')).rank?.boards.hunt[0]).toMatchObject({ name: 'A', v: 180 });
  });
  it('khai khống bị chặn theo thời gian thật, hết lượt, hết giờ, quá số lần mỗi ngày thì thôi', async () => {
    const w = make(), a = await w.open('A'); w.time.t = raidWindow(T0) * RAID.every; expect((await w.rank(a, 'hit', { p: 100 })).boss?.mine).toBe(0); await w.rank(a, 'raid'); w.time.t += 10 * S; expect((await w.rank(a, 'hit', { p: 9999 })).boss?.mine).toBe(raidCap(10 * S)); for (const p of [NaN, -5, 'x', null]) expect((await w.rank(a, 'hit', { p })).ok).toBe(true);
    await w.rank(a, 'raid'); await w.rank(a, 'raid'); expect((await w.rank(a, 'raid')).why).toContain('lượt'); w.time.t += RAID.open; expect((await w.rank(a, 'raid')).why).toContain('chưa giáng thế');
    const d = make(), q = await d.open('Q'); d.time.t = Math.ceil(T0 / (24 * H)) * 24 * H + MIN; for (let i = 0; i < RAID.perDay; i++) { expect((await d.rank(q, 'raid')).ok).toBe(true); d.time.t += RAID.every; } expect((await d.rank(q, 'raid')).why).toContain('Mỗi ngày');
  });
  it('không lấy thưởng Thiên Yêu qua cửa bí cảnh', () => { const h = { ...newProgress(), realm: 3 } as unknown as Hero; expect(act(h, { t: 'clear', g: 1, c: 'yvuong' }, T0, true).ok).toBe(false); });
});

describe('đăng nhập Google', () => {
  it('gắn, đổi máy mở lại, mỗi tài khoản một nhân vật, gỡ ra', async () => {
    const w = make(), a = await w.open('A'), b = await w.open('B'), bind = (m: Me, d: object) => w.call('/google', { id: m.id, key: m.key, ...d });
    expect((await w.call('/enter', { token: 've-1' })).status).toBe(404); expect((await bind(a, { token: 'giả' })).status).toBe(401); expect((await bind(a, { token: 've-1' })).body.google).toBe(true); expect(JSON.stringify([...w.data])).not.toContain('ve-1');
    const r = await w.call('/enter', { token: 've-1' }); expect(r.body).toMatchObject({ id: a.id, google: true }); expect(r.body.key).not.toBe(a.key); expect((await w.sync(a)).google).toBe(true);
    expect((await bind(b, { token: 've-1' })).body.why).toContain('A'); expect((await bind(a, { token: 've-2' })).status).toBe(409); await bind(a, { off: true }); expect((await w.call('/enter', { token: 've-1' })).status).toBe(404); expect((await bind(b, { token: 've-1' })).status).toBe(200);
  });
  it('vé thật: đúng chữ ký, đúng dự án, còn hạn, phải là Google', async () => {
    const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']), jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
    const b64 = (v: string | ArrayBuffer): string => btoa(String.fromCharCode(...(typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), good = { aud: 'du-an', iss: 'https://securetoken.google.com/du-an', exp: T0 / S + 3600, iat: T0 / S, sub: 'u1', firebase: { sign_in_provider: 'google.com', identities: { 'google.com': ['g-77'] } } };
    const ticket = async (c: object, h: object = { alg: 'RS256', kid: 'k1' }): Promise<string> => { const s = `${b64(JSON.stringify(h))}.${b64(JSON.stringify(c))}`; return `${s}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(s)))}`; };
    let asked = 0; const tell = googleTeller('du-an', (async () => { asked++; return Response.json({ keys: [jwk] }); }) as unknown as typeof fetch);
    expect(await tell(await ticket(good), T0)).toBe('g-77'); for (const bad of [{ aud: 'khac' }, { exp: T0 / S - 1 }, { iss: 'x' }, { sub: '' }, { firebase: { sign_in_provider: 'anonymous', identities: {} } }]) expect(await tell(await ticket({ ...good, ...bad }), T0)).toBeNull();
    const t = await ticket(good), [h, , s] = t.split('.'); expect(await tell(`${h}.${b64(JSON.stringify({ ...good, sub: 'u2' }))}.${s}`, T0)).toBeNull(); expect(await tell(await ticket(good, { alg: 'none', kid: 'k1' }), T0)).toBeNull(); expect(await tell(await ticket(good, { alg: 'RS256', kid: 'la' }), T0)).toBeNull(); expect(await tell('a.b', T0)).toBeNull(); expect(asked).toBe(1);
  });
});
