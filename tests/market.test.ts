import { describe, expect, it } from 'vitest';
import { act, heroMods, parseHoldings, type Act, type Hero } from '../src/core/hero';
import { GEAR, GEM, GEM_IDS, itemMods, makeItem, plusMul, sockets, type Item } from '../src/core/items';
import { MARKET, minBid, payout, priceRange, type MarketView } from '../src/core/market';
import { BEAST, beastLv, beastNeed, LAND_IDS, WAR, warEnd, warTurn, warWinners, type WarView } from '../src/core/war';
import type { Social } from '../src/core/ties';
import { newProgress } from '../src/engine/SaveStore';
import { Realm, type Account, type Store } from '../server/realm';

const S = 1000, MIN = 60 * S, H = 60 * MIN, T0 = Date.UTC(2027, 1, 10, 1);
interface Me { id: string; key: string; n: number; hero: Hero }
const blade = (tier = 2, lv = 1): Item => { let k = 3; return makeItem(50, 'vu', tier, lv, () => (k = (k * 16807) % 2147483647) / 2147483647); };
function make() {
  const data = new Map<string, unknown>(), time = { t: T0 };
  const store: Store = { get: async <T>(k: string) => structuredClone(data.get(k)) as T | undefined, put: async (k, v) => { data.set(k, structuredClone(v)); }, delete: async (k) => data.delete(k) };
  const room = new Realm(store, () => time.t), call = (p: string, b: unknown) => room.handle(p, JSON.stringify(b), '');
  /** Sửa thẳng sổ ở máy chủ, chỉ dùng để dựng tình huống. */
  const fix = (m: Me, f: (h: Hero, a: Account) => void): void => { const a = data.get(`u:${m.id}`) as Account; f(a.hero, a); };
  const open = async (name: string, f: (h: Hero) => void = () => {}, realm = 3): Promise<Me> => { const r = await call('/new', { save: { ...newProgress(), name, realm, stones: 3000 } }), m = { id: String(r.body.id), key: String(r.body.key), n: 0, hero: r.body.hero as Hero }; fix(m, (h, a) => { a.born = T0 - 48 * H; f(h); }); return m; };
  const go = async <T>(path: string, m: Me, op: string, d: object = {}): Promise<T & { why: string }> => { const r = await call(path, { id: m.id, key: m.key, op, ...d }); if (r.body.hero) m.hero = r.body.hero as Hero; time.t += 2 * S; return { why: '', ...r.body } as unknown as T & { why: string }; };
  const market = (m: Me, op: string, d: object = {}) => go<{ market: MarketView }>('/market', m, op, d), war = (m: Me, op: string, d: object = {}) => go<{ war: WarView }>('/war', m, op, d), soc = (m: Me, op: string, d: object = {}) => go<{ soc: Social }>('/soc', m, op, d);
  const sync = async (m: Me, acts: Act[] = []) => { const r = await call('/sync', { id: m.id, key: m.key, name: m.hero.name, acts: acts.map((a) => ({ n: ++m.n, at: time.t, a })) }); m.hero = r.body.hero as Hero; return r.body as { news: string[]; bad: [number, string][] }; };
  /** Tổng đá và số món đang có trong trời đất, để bắt lỗi nhân đôi. */
  const wealth = (): { stones: number; items: number } => { let stones = 0, items = 0; for (const [k, v] of data) { if (k.startsWith('u:')) { const a = v as Account; stones += a.hero.stones + (a.gifts ?? []).reduce((s, g) => s + (g.stones ?? 0), 0); items += a.hero.bag.length + (a.gifts ?? []).filter((g) => g.item).length; } if (k === 'market') for (const s of (v as { l: { top: { n: number } | null; goods: { kind: string } }[] }).l) { stones += s.top?.n ?? 0; items += s.goods.kind === 'item' ? 1 : 0; } } return { stones, items }; };
  return { data, time, call, fix, open, market, war, soc, sync, wealth };
}

describe('cường hóa +15 và khảm ngọc', () => {
  const rich = (): Hero => ({ ...newProgress(), seen: T0, stones: 1e6, realm: 5, bag: [blade()], mats: { thiet: 9999, ngoc: 9999, yeu: 99, thao: 99, sam: 99, lien: 99 } });
  it('càng cao càng mạnh, từ +6 tăng chậm lại, bảng tỉ lệ đủ mười lăm bậc', () => { expect(GEAR.rate).toHaveLength(GEAR.maxPlus); for (let i = 1; i <= 15; i++) expect(plusMul(i)).toBeGreaterThan(plusMul(i - 1)); expect(plusMul(6) - plusMul(5)).toBeLessThan(plusMul(5) - plusMul(4)); expect(plusMul(15)).toBeLessThan(2.4); });
  it('mài, gộp, khảm, tháo: không mất cũng không sinh thêm viên nào', () => {
    const h = rich(), id = h.bag[0].id; expect(act(h, { t: 'inlay', id, g: 'hong', l: 1 }, T0).ok).toBe(false);
    for (let i = 0; i < 9; i++) expect(act(h, { t: 'cut', g: 'hong' }, T0).ok).toBe(true); expect(h.gems).toEqual({ hong1: 9 }); expect(h.mats.ngoc).toBe(9999 - 9 * GEM.cut.ngoc);
    for (let i = 0; i < 3; i++) act(h, { t: 'fuse', g: 'hong', l: 1 }, T0); expect(h.gems).toEqual({ hong2: 3 }); act(h, { t: 'fuse', g: 'hong', l: 2 }, T0); expect(h.gems).toEqual({ hong3: 1 }); expect(act(h, { t: 'fuse', g: 'hong', l: 3 }, T0).ok).toBe(false);
    expect(act(h, { t: 'inlay', id, g: 'hong', l: 3 }, T0).why).toContain('+5'); h.bag[0].plus = 10; const was = itemMods(h.bag[0]).attack as number; expect(act(h, { t: 'inlay', id, g: 'hong', l: 3 }, T0).ok).toBe(true); expect(itemMods(h.bag[0]).attack).toBeGreaterThan(was); expect(h.gems).toEqual({});
    act(h, { t: 'cut', g: 'hong' }, T0); act(h, { t: 'cut', g: 'luc' }, T0); act(h, { t: 'cut', g: 'lam' }, T0); expect(act(h, { t: 'inlay', id, g: 'hong', l: 1 }, T0).why).toContain('đã có'); act(h, { t: 'inlay', id, g: 'luc', l: 1 }, T0); expect(act(h, { t: 'inlay', id, g: 'lam', l: 1 }, T0).ok).toBe(false);
    expect(act(h, { t: 'pry', id, i: 0 }, T0).ok).toBe(true); expect(h.gems).toEqual({ hong1: 1, lam1: 1, hong3: 1 }); act(h, { t: 'melt', ids: [id] }, T0); expect(h.gems.luc1).toBe(1);
    for (const x of [{ t: 'cut', g: 'constructor' }, { t: 'fuse', g: 'hong', l: 9 }, { t: 'fuse', g: 'hong', l: -1 }, { t: 'inlay', id: 1, g: 'zz', l: 1 }, { t: 'pry', id, i: 7 }]) expect(act(h, x as Act, T0).ok).toBe(false);
  });
  it('đồ mạnh nhất cũng không vượt trần, bản lưu rác được kẹp', () => {
    const h = rich(); for (const s of ['vu', 'bao', 'quan', 'hai', 'ngoc', 'gioi'] as const) h.worn[s] = { ...makeItem(1, s, 4, 9, () => 0.99), plus: 15, gems: [['hong', 5], ['lam', 5], ['tu', 5]] };
    const m = heroMods(h, h, T0); expect(m.reduce).toBeLessThanOrEqual(0.5); expect(m.attack).toBeLessThan(2); expect(m.skill).toBeLessThan(2);
    const p = parseHoldings({ gems: { hong1: 1e9, zz3: 5, lam9: 2 }, bag: [{ id: 1, slot: 'vu', tier: 2, lv: 2, plus: 6, aff: [], gems: [['hong', 99], ['hong', 1], ['lam', 1]] }] }, 2, 5); expect(p.gems).toEqual({ hong1: 999 }); expect(p.bag[0].gems).toEqual([['hong', 5]]); expect(sockets({ plus: 6 })).toBe(1); expect(GEM_IDS).toHaveLength(5);
  });
});

describe('Vạn Bảo Lâu', () => {
  const give = (h: Hero): void => { h.bag = [blade()]; h.mats.yeu = 50; };
  it('bán giá cố định: hàng và đá đổi tay đúng một lần, phí mất đi', async () => {
    const w = make(), a = await w.open('Bán', give), b = await w.open('Mua'), was = w.wealth(); let r = await w.market(a, 'sell', { item: 50, price: 200, mode: 'fix' }); expect(r.why).toBe(''); expect(a.hero.bag).toHaveLength(0); expect((await w.market(a, 'sell', { item: 50, price: 200, mode: 'fix' })).why).toContain('túi'); expect(w.wealth()).toEqual(was);
    const o = (await w.market(b, 'view', { shelf: 'vu' })).market.list[0]; expect(o).toMatchObject({ by: 'Bán', price: 200, mine: false }); expect((await w.market(b, 'buy', { no: o.id, price: 5 })).why).toContain('Giá'); expect((await w.market(a, 'buy', { no: o.id, price: 200 })).why).toContain('của bạn');
    r = await w.market(b, 'buy', { no: o.id, price: 200 }); expect(b.hero.bag).toHaveLength(1); expect(b.hero.stones).toBe(2800); expect((await w.market(b, 'buy', { no: o.id, price: 200 })).why).toContain('không còn');
    expect((await w.sync(a)).news.join()).toContain('Bán được'); expect(a.hero.stones).toBe(3000 + payout(200)); expect(w.wealth()).toEqual({ stones: was.stones - 20, items: was.items });
  });
  it('đấu giá: người bị vượt được hoàn đá, hết giờ thì giao hàng và trả tiền', async () => {
    const w = make(), a = await w.open('Bán', give), b = await w.open('B'), c = await w.open('C'), was = w.wealth(); await w.market(a, 'sell', { item: 50, price: 100, mode: 'bid' }); const id = (await w.market(b, 'view', { shelf: 'all' })).market.list[0].id;
    expect((await w.market(b, 'bid', { no: id, n: 50 })).why).toContain('ít nhất'); await w.market(b, 'bid', { no: id, n: 100 }); expect(b.hero.stones).toBe(2900); expect((await w.market(c, 'bid', { no: id, n: 101 })).why).toContain(String(minBid(100, 100))); await w.market(c, 'bid', { no: id, n: 150 }); expect((await w.market(a, 'pull', { no: id })).why).toContain('đặt giá');
    await w.sync(b); expect(b.hero.stones).toBe(3000); await w.market(c, 'bid', { no: id, n: 200 }); expect(c.hero.stones).toBe(2800); expect(w.wealth()).toEqual(was);
    w.time.t += MARKET.auction; await w.sync(c); expect(c.hero.bag).toHaveLength(1); await w.sync(a); expect(a.hero.stones).toBe(3000 + payout(200)); expect(w.wealth()).toEqual({ stones: was.stones - 20, items: was.items });
  });
  it('không ai mua thì hàng về, túi đầy thì nằm chờ chứ không mất', async () => {
    const w = make(), a = await w.open('Bán', give); await w.market(a, 'sell', { item: 50, price: 100, mode: 'bid' }); w.fix(a, (h) => { h.bag = Array.from({ length: GEAR.bag }, (_, i) => ({ ...blade(0), id: 100 + i })); }); w.time.t += MARKET.auction + S;
    expect((await w.sync(a)).news.join()).toContain('dọn bớt túi'); expect((await w.sync(a)).news).toEqual([]); expect(a.hero.bag).toHaveLength(GEAR.bag); await w.sync(a, [{ t: 'melt', ids: [100, 101] }]); expect(a.hero.bag.some((i) => i.tier === 2)).toBe(true);
  });
  it('chặn bơm đá: sổ mới, giá quá khung, quá hạn mức ngày, hàng vượt cảnh giới', async () => {
    const w = make(), a = await w.open('A', give), b = await w.open('B'), low = await w.open('Thấp', () => {}, 1), fresh = await w.open('Mới', give); w.fix(fresh, (_, x) => { x.born = w.time.t; }); expect((await w.market(fresh, 'sell', { item: 50, price: 100, mode: 'fix' })).why).toContain('một ngày');
    const hi = priceRange({ kind: 'item', item: blade() })[1]; expect((await w.market(a, 'sell', { item: 50, price: hi + 1, mode: 'fix' })).why).toContain('Giá'); for (const price of [NaN, -5, 1.5, 0]) expect((await w.market(a, 'sell', { item: 50, price, mode: 'fix' })).why).not.toBe('');
    expect((await w.market(a, 'sell', { mat: 'yeu', n: 9999, price: 100, mode: 'fix' })).why).not.toBe(''); await w.market(a, 'sell', { mat: 'yeu', n: 20, price: 100, mode: 'fix' }); expect(a.hero.mats.yeu).toBe(30);
    w.fix(a, (h) => { h.bag = [blade(2, 3)]; }); await w.market(a, 'sell', { item: 50, price: 100, mode: 'fix' }); const l = (await w.market(low, 'view', { shelf: 'vu' })).market.list; expect((await w.market(low, 'buy', { no: l[0].id, price: 100 })).why).toContain('cảnh giới');
    w.fix(b, (_, x) => { x.trade = { day: Math.floor(w.time.t / 864e5), sold: 0, spent: MARKET.day - 50 }; }); expect((await w.market(b, 'buy', { no: l[0].id, price: 100 })).why).toContain('Mỗi ngày'); w.fix(b, (_, x) => { x.trade = undefined; }); w.fix(a, (_, x) => { x.trade = { day: Math.floor(w.time.t / 864e5), sold: MARKET.day - 50, spent: 0 }; }); expect((await w.market(b, 'buy', { no: l[0].id, price: 100 })).why).toContain('hạn mức');
  });
  it('hộp quà đầy vẫn giữ tài sản, chỉ bỏ quà thường', async () => { const w = make(), a = await w.open('A', give), b = await w.open('B'); await w.market(a, 'sell', { item: 50, price: 100, mode: 'fix' }); const id = (await w.market(b, 'view')).market.list[0].id; await w.market(b, 'buy', { no: id, price: 100 }); w.fix(a, (_, x) => { x.gifts = [...(x.gifts ?? []), ...Array.from({ length: 30 }, () => ({ stones: 0, say: 'x' }))]; }); await w.sync(a); expect(a.hero.stones).toBe(3000 + payout(100)); });
});

describe('bang chiến và Thần Thú', () => {
  it('chia linh địa: nhiều điểm thắng, bên giữ được cộng một phần, mỗi tông môn hai nơi, không ai đánh thì giữ nguyên', () => {
    expect(warWinners({ kim: { a: 100, b: 105 } }, { kim: 'a' })).toEqual({ kim: 'a' }); expect(warWinners({ kim: { a: 100, b: 120 } }, { kim: 'a' })).toEqual({ kim: 'b' }); expect(warWinners({}, { hoa: 'c' })).toEqual({ hoa: 'c' });
    const all = Object.fromEntries(LAND_IDS.map((l, i) => [l, { a: 100 + i, b: 50 }])), r = warWinners(all, {}); expect(Object.values(r).filter((s) => s === 'a')).toHaveLength(WAR.hold); expect(Object.values(r).filter((s) => s === 'b')).toHaveLength(WAR.hold);
    expect(warTurn(warEnd(9) - 1)).toBe(9); expect(warTurn(warEnd(9))).toBe(10); expect(new Date(warEnd(9)).getUTCHours()).toBe(17);
  });
  const sects = async () => { const w = make(), a = await w.open('Chu'), b = await w.open('Dich'), solo = await w.open('Lang'); await w.soc(a, 'make', { name: 'Thanh Vân' }); await w.soc(b, 'make', { name: 'Huyền Nguyệt' }); return { w, a, b, solo }; };
  it('công phá có lượt, điểm bị chặn theo giờ, sang kỳ thì cả tông môn được ích', async () => {
    const { w, a, b, solo } = await sects(); expect((await w.war(solo, 'march', { l: 'kim' })).why).toContain('tông môn'); expect((await w.war(a, 'march', { l: 'zz' })).why).not.toBe(''); expect((await w.war(a, 'march', { l: 'kim' })).war.left).toBe(WAR.runs - 1);
    await w.war(a, 'hit', { p: 9999 }); w.time.t += 60 * S; const m = a.hero.ties.merit, v = (await w.war(a, 'hit', { p: 90 })).war; expect(v.lands[0].mine).toBe(90); expect(a.hero.ties.merit).toBe(m); await w.war(a, 'hit', { p: 90 }); await w.war(b, 'march', { l: 'kim' }); w.time.t += 30 * S; await w.war(b, 'hit', { p: 40 });
    await w.war(a, 'march', { l: 'kim' }); expect((await w.war(a, 'march', { l: 'kim' })).why).toContain('Mỗi ngày'); const before = a.hero.ties.sect; expect(before?.lands).toBeUndefined();
    w.time.t = warEnd(v.turn) + S; await w.sync(b); await w.sync(a); expect(a.hero.ties.sect?.lands).toEqual(['kim']); expect(b.hero.ties.sect?.lands).toBeUndefined(); expect(heroMods(a.hero, a.hero, w.time.t).attack).toBeGreaterThan(heroMods(b.hero, b.hero, w.time.t).attack); expect((await w.soc(a, 'view')).soc.sect?.fund).toBeGreaterThanOrEqual(WAR.fund);
    const view = (await w.war(b, 'view')).war; expect(view.lands[0]).toMatchObject({ holder: 'Thanh Vân', mine: 0, top: [] }); await w.soc(a, 'leave'); expect((await w.war(b, 'view')).war.lands[0].holder).toBe('');
  });
  it('cho Thần Thú ăn: có hạn mức ngày, lên cấp thì cả tông môn mạnh lên', async () => {
    const { w, a, solo } = await sects(); w.fix(a, (h) => { h.mats.ngoc = 50; h.mats.thiet = 500; }); expect((await w.soc(solo, 'feed', { k: 'thiet', n: 5 })).why).toContain('tông môn'); for (const n of [0, -5, 1.5, 'x']) expect((await w.soc(a, 'feed', { k: 'thiet', n })).why).not.toBe(''); expect((await w.soc(a, 'feed', { k: 'constructor', n: 5 })).why).not.toBe('');
    const r = await w.soc(a, 'feed', { k: 'ngoc', n: 99 }); expect(r.soc.sect?.beast).toBe(BEAST.perDay); expect(a.hero.mats.ngoc).toBe(40); expect(a.hero.ties.sect?.beast).toBe(1); expect(a.hero.ties.merit).toBe(BEAST.perDay / BEAST.merit); expect((await w.soc(a, 'feed', { k: 'thiet', n: 5 })).why).toContain('no'); await w.sync(a); expect(a.hero.ties.sect?.beast).toBe(1);
    expect(beastLv(beastNeed(10))).toBe(10); expect(beastLv(1e9)).toBe(BEAST.max); expect(beastLv(beastNeed(4) - 1)).toBe(3);
  });
});
