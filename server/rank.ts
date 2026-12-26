import { BOARD_IDS, DUEL, eloShift, honours, judge, nextRaidHp, RAID, raidCap, raidOpen, raidPrize, raidTurn, raidWindow, turnSeason, VERDICTS, type BoardId, type Boss, type Match, type Outcome, type RankView, type Row, type Verdict } from '../src/core/rank';
import { RAID_IDS } from '../src/core/cave';
import type { Hero } from '../src/core/hero';
import { post, type Gift } from './social';
import { warDuel } from './war';
import type { Account, Answer, Store } from './realm';

/** Đấu trường, Thiên Yêu và bảng xếp hạng. Chạy trong hàng một người của Realm nên không có hai việc cùng lúc. */
interface Waiting { id: string; elo: number; since: number; at: number }
interface Side { id: string; name: string; elo: number; say: Verdict | null; at: number; seen: boolean; delta: number }
interface Bout { a: Side; b: Side; room: string; at: number; /** Điểm của bên a, null là chưa xong. */ out: 0 | 0.5 | 1 | 'void' | null; end: number }
interface Arena { q: Waiting[]; m: Record<string, Bout>; /** Hai người đã gặp nhau mấy trận hôm nay. */ day: number; met: Record<string, number> }
interface Raider { p: number; name: string; realm: number; n: number; /** Lượt đang đánh: bắt đầu lúc nào, đã báo bao nhiêu điểm. */ at: number; run: number }
interface Raid { w: number; c: string; hp: number; max: number; who: Record<string, Raider>; paid: boolean; slain: boolean }
type Load = (id: string) => Promise<Account | undefined>;
const DAY = 86400_000, NAME = 'Vô Danh';
const err = (why: string, status = 409): Answer => ({ status, body: { why } });
const hex = (n: number): string => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
const boardKey = (b: BoardId, season: number): string => `top:${b}:${season}`;
const pairOf = (a: string, b: string): string => [a, b].sort().join('|');

export class Ranks {
  private readonly accs = new Map<string, Account>();
  constructor(private readonly store: Store, private readonly load: Load, private readonly id: string, private readonly me: Account, private readonly now: number) { this.accs.set(id, me); }
  private get h(): Hero { return this.me.hero; }
  private async acc(id: string): Promise<Account | null> { const a = this.accs.get(id) ?? (await this.load(id)); if (a) this.accs.set(id, a); return a ?? null; }
  /** Sổ của chính mình do Realm ghi. */
  private async keep(id: string): Promise<void> { const a = this.accs.get(id); if (a && id !== this.id) await this.store.put(`u:${id}`, a); }
  private give(a: Account, g: Gift): void { post(a, g); }

  // ───────────── Bảng xếp hạng và mùa ─────────────
  private async post(b: BoardId, id: string, h: Hero, v: number): Promise<void> {
    if (v <= 0) return;
    const k = boardKey(b, h.rank.season), l = (await this.store.get<Row[]>(k)) ?? [], was = l.find((r) => r.id === id), name = h.name || NAME;
    if (was && was.v === v && was.name === name && was.realm === h.realm) return;
    if (!was && l.length >= DUEL.board && l[l.length - 1].v >= v) return;
    await this.store.put(k, [...l.filter((r) => r.id !== id), { id, name, realm: h.realm, v }].sort((x, y) => y.v - x.v).slice(0, DUEL.board));
  }
  /** Sang mùa: ai đứng trong mười hạng đầu mùa cũ thì được danh hiệu, rồi mới tính lại điểm. Phải gọi trước mọi việc khác trong lượt. */
  private async season(id: string, a: Account): Promise<void> {
    const r = a.hero.rank, old = r.season;
    if (!turnSeason(r, this.now) || !old) return;
    for (const b of BOARD_IDS) { const i = ((await this.store.get<Row[]>(boardKey(b, old))) ?? []).findIndex((q) => q.id === id); if (i >= 0 && i < 10) { if (!r.looks.includes('than')) r.looks = [...r.looks, 'than']; this.give(a, { stones: 300 - 20 * i, say: `Mùa ${old}: hạng ${i + 1}, nhận danh hiệu Phong Thần và ${300 - 20 * i} Linh Thạch` }); } }
  }
  /** Gọi đầu và cuối mỗi lần đồng bộ. */
  async before(): Promise<number> { await this.season(this.id, this.me); await this.payRaid(); return this.h.rank.floor; }
  async after(floor: number): Promise<void> { if (this.h.rank.floor > floor) await this.post('floor', this.id, this.h, this.h.rank.floor); }

  // ───────────── Đấu trường ─────────────
  private async arena(): Promise<Arena> {
    const a = (await this.store.get<Arena>('arena')) ?? { q: [], m: {}, day: 0, met: {} }, day = Math.floor(this.now / DAY);
    if (a.day !== day) { a.day = day; a.met = {}; }
    for (const [k, m] of Object.entries(a.m)) if (m.out === null) await this.settle(a, m); else if (this.now - m.end > DUEL.life) delete a.m[k];
    return a;
  }
  private async settle(ar: Arena, m: Bout): Promise<void> {
    const { a, b } = m, last = Math.max(a.at, b.at), first = Math.min(a.at || Infinity, b.at || Infinity), out = !a.say && !b.say ? (this.now - m.at > DUEL.life ? 'void' : null) : judge(a.say, b.say, first - m.at, this.now - last > DUEL.wait);
    if (out === null) return;
    m.out = out; m.end = this.now;
    const A = await this.acc(a.id), B = await this.acc(b.id);
    if (out === 'void' || !A || !B) { m.out = 'void'; return; }
    ar.met[pairOf(a.id, b.id)] = (ar.met[pairOf(a.id, b.id)] ?? 0) + 1;
    for (const [me, foe, acc, score] of [[a, b, A, out], [b, a, B, 1 - out]] as const) {
      await this.season(me.id, acc);
      const r = acc.hero.rank, was = r.elo;
      r.elo = Math.max(DUEL.floor, r.elo + eloShift(me.elo, foe.elo, score, r.games)); r.peak = Math.max(r.peak, r.elo); r.games++; if (score === 1) r.win++;
      me.delta = r.elo - was;
      if (r.paid < DUEL.paid) { r.paid++; const n = score === 1 ? DUEL.win : score ? DUEL.draw : DUEL.lose; this.give(acc, { stones: n, say: `Đấu trường: nhận ${n} Linh Thạch` }); }
      honours(r);
      if (score === 1) await warDuel(this.store, this.now, me.id, acc.hero, (acc === A ? B : A).hero);
      await this.post('elo', me.id, acc.hero, r.elo); await this.keep(me.id);
    }
  }
  private async find(): Promise<{ match?: Match; wait?: number } | string> {
    if (this.h.realm < DUEL.realm) return 'Cần Trúc Cơ mới vào đấu trường';
    const ar = await this.arena(), mine = Object.entries(ar.m).find(([, m]) => m.out === null && [m.a, m.b].some((s) => s.id === this.id && !s.say));
    if (mine) {
      const [k, m] = mine, me = m.a.id === this.id ? m.a : m.b, foe = me === m.a ? m.b : m.a;
      // Lỡ trận vừa ghép vì đóng trang: hủy để cả hai ghép lại
      if (me.seen || this.now - m.at > DUEL.gone) { me.say = m.at + DUEL.short > this.now || !me.seen ? 'none' : 'broke'; me.at = this.now; await this.settle(ar, m); }
      else { me.seen = true; await this.store.put('arena', ar); return { match: { m: k, room: m.room, foe: { name: foe.name, elo: foe.elo } } }; }
    }
    const old = ar.q.find((q) => q.id === this.id), me: Waiting = { id: this.id, elo: this.h.rank.elo, since: old && this.now - old.at < DUEL.gone ? old.since : this.now, at: this.now };
    ar.q = ar.q.filter((q) => q.id !== this.id && this.now - q.at < DUEL.gone);
    const reach = (q: Waiting): number => DUEL.gap + (DUEL.widen * (this.now - q.since)) / 1000;
    const foe = ar.q.filter((q) => Math.abs(q.elo - me.elo) <= Math.max(reach(q), reach(me)) && (ar.met[pairOf(q.id, this.id)] ?? 0) < DUEL.samePair).sort((x, y) => Math.abs(x.elo - me.elo) - Math.abs(y.elo - me.elo))[0], them = foe && (await this.acc(foe.id));
    if (!foe || !them) { ar.q.push(me); await this.store.put('arena', ar); return { wait: Math.floor((this.now - me.since) / 1000) }; }
    const side = (id: string, h: Hero, seen: boolean): Side => ({ id, name: h.name || NAME, elo: h.rank.elo, say: null, at: 0, seen, delta: 0 }), k = hex(6), room = `dh${hex(5)}`;
    ar.q = ar.q.filter((q) => q !== foe);
    ar.m[k] = { a: side(this.id, this.h, true), b: side(foe.id, them.hero, false), room, at: this.now, out: null, end: 0 };
    await this.store.put('arena', ar);
    return { match: { m: k, room, foe: { name: ar.m[k].b.name, elo: ar.m[k].b.elo } } };
  }
  private async done(k: string, say: Verdict): Promise<{ out?: Outcome; wait?: number } | string> {
    const ar = await this.arena(), m = Object.hasOwn(ar.m, k) ? ar.m[k] : null, me = m && [m.a, m.b].find((s) => s.id === this.id);
    if (!m || !me) return 'Không có trận này';
    if (m.out === null && !me.say) { me.say = say; me.at = this.now; await this.settle(ar, m); }
    await this.store.put('arena', ar);
    if (m.out === null) return { wait: Math.max(1, Math.ceil((DUEL.wait - this.now + me.at) / 1000)) };
    const score = m.out === 'void' ? null : me === m.a ? m.out : 1 - m.out;
    return { out: { res: score === null ? 'void' : score === 1 ? 'w' : score ? 'd' : 'l', delta: me.delta, elo: this.h.rank.elo } };
  }

  // ───────────── Thiên Yêu ─────────────
  /** Hết giờ thì chia thưởng rồi gọi con kế tiếp. Ai tới trước sau giờ đó thì làm hộ, không cần đồng hồ riêng. */
  private async payRaid(): Promise<Raid | null> {
    const r = (await this.store.get<Raid>('raid')) ?? null;
    if (!r || r.paid || (!r.slain && this.now < r.w * RAID.every + RAID.open + RAID.grace)) return r;
    r.paid = true;
    for (const [id, q] of Object.entries(r.who)) {
      const a = q.p > 0 ? await this.acc(id) : null;
      if (!a) continue;
      const g = raidPrize(q.p, r.slain);
      this.give(a, { stones: g.stones, tu: g.tu, ...(g.ngoc ? { mats: { ngoc: g.ngoc } } : {}), say: `${r.slain ? 'Thiên Yêu đã bị diệt' : 'Thiên Yêu rút đi'}: ${Math.round(q.p)} điểm, nhận ${g.stones} Linh Thạch${g.ngoc ? ` và ${g.ngoc} Linh Ngọc` : ''}` });
      await this.keep(id);
    }
    await this.store.put('raid', r);
    return r;
  }
  private async raid(): Promise<Raid> {
    const had = await this.payRaid(), w = raidWindow(this.now);
    if (had?.w === w) return had;
    const total = had ? Object.values(had.who).reduce((s, q) => s + q.p, 0) : 0, hp = nextRaidHp(total, had?.slain ?? false);
    return { w, c: RAID_IDS[w % RAID_IDS.length], hp, max: hp, who: {}, paid: false, slain: false };
  }
  private boss(r: Raid): Boss {
    const me = r.who[this.id];
    return { c: r.c, hp: Math.max(0, Math.round(r.hp * 10) / 10), max: r.max, open: raidOpen(this.now) && !r.slain, turn: raidTurn(this.now), mine: Math.round(me?.p ?? 0), left: RAID.runs - (me?.n ?? 0), slain: r.slain, folk: Object.entries(r.who).filter(([, q]) => q.p > 0).map(([id, q]) => ({ id, name: q.name, realm: q.realm, v: Math.round(q.p) })).sort((a, b) => b.v - a.v).slice(0, 10) };
  }
  private async charge(): Promise<Boss | string> {
    const r = await this.raid(), had = r.who[this.id], st = this.h.rank;
    if (r.slain) return 'Thiên Yêu lần này đã bị diệt';
    if (!raidOpen(this.now)) return 'Thiên Yêu chưa giáng thế';
    if (!had && st.raids >= RAID.perDay) return `Mỗi ngày săn nhiều nhất ${RAID.perDay} lần`;
    if (!had && Object.keys(r.who).length >= RAID.folk) return 'Lần này đã quá đông người săn';
    if ((had?.n ?? 0) >= RAID.runs) return `Mỗi lần giáng thế đánh nhiều nhất ${RAID.runs} lượt`;
    if (!had) st.raids++;
    r.who[this.id] = { p: had?.p ?? 0, name: this.h.name || NAME, realm: this.h.realm, n: (had?.n ?? 0) + 1, at: this.now, run: 0 };
    await this.store.put('raid', r);
    return this.boss(r);
  }
  /** p: tổng điểm của lượt đang đánh, tính từ đầu lượt. */
  private async hit(p: number): Promise<Boss | string> {
    const r = await this.raid(), q = r.who[this.id];
    if (!q?.at || r.paid) return this.boss(r);
    const add = Math.min(Number.isFinite(p) ? p : 0, raidCap(this.now - q.at), RAID.max) - q.run;
    if (add <= 0) return this.boss(r);
    q.run += add; q.p += add; r.hp -= add;
    if (r.hp <= 0) { r.hp = 0; r.slain = true; }
    this.h.rank.hunt += Math.round(q.p) - Math.round(q.p - add); honours(this.h.rank);
    await this.store.put('raid', r); await this.post('hunt', this.id, this.h, this.h.rank.hunt);
    if (r.slain) await this.payRaid();
    return this.boss(r);
  }

  // ───────────── Cửa vào ─────────────
  private async view(): Promise<RankView> {
    const boards = {} as RankView['boards'];
    for (const b of BOARD_IDS) { const l = (await this.store.get<Row[]>(boardKey(b, this.h.rank.season))) ?? []; boards[b] = l.slice(0, DUEL.shown); const i = l.findIndex((r) => r.id === this.id); if (i >= DUEL.shown) boards[b].push(l[i]); }
    return { me: this.h.rank, boards, boss: this.boss(await this.raid()) };
  }
  async run(d: Record<string, unknown>): Promise<Answer> {
    await this.season(this.id, this.me);
    const op = d.op, say = VERDICTS.find((v) => v === d.r), wrap = (r: object | string): Answer => (typeof r === 'string' ? err(r) : { status: 200, body: r as Record<string, unknown> });
    if (op === 'view') return wrap({ rank: await this.view(), hero: this.h });
    if (op === 'find') return wrap(await this.find());
    if (op === 'quit') { const ar = await this.arena(); ar.q = ar.q.filter((q) => q.id !== this.id); await this.store.put('arena', ar); return wrap({}); }
    if (op === 'done') return wrap(say && typeof d.m === 'string' ? await this.done(d.m, say) : 'Gói hỏng');
    if (op === 'raid') { const r = await this.charge(); return wrap(typeof r === 'string' ? r : { boss: r }); }
    if (op === 'hit') { const r = await this.hit(Number(d.p)); return wrap(typeof r === 'string' ? r : { boss: r }); }
    return err('Không có việc này', 404);
  }
}
