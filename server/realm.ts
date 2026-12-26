import { act, fits, gifted, HOLD_KEYS, newHoldings, SERVER_ACTS, parseHoldings, tuCap, type Act, type Hero, type Reply } from '../src/core/hero';
import { carryList, REALMS, SKILLS, SKILL_IDS, UPGRADES, UPGRADE_IDS } from '../src/core/balance';
import { cleanName, parseBuild, rollRoots } from '../src/core/build';
import type { CaveId } from '../src/core/cave';
import { isHeroId, type Ask, type Bond } from '../src/core/ties';
import type { Teller } from './google';
import { Market } from './market';
import { Ranks } from './rank';
import { Bonds, type Gift } from './social';
import { warNow, Wars } from './war';
import { CROPS, FARM, PET, stealable, type Plot } from '../src/core/items';

/**
 * Sổ tu sĩ trên máy chủ. Trình duyệt gửi các việc đã làm, máy chủ tự tính lại bằng cùng hàm act() ở chế độ chặt.
 * Sửa số trong trình duyệt không có tác dụng: máy chủ không nhận con số nào ngoài việc đã làm.
 * Chạy được ở hai nơi: Cloudflare (worker.ts) và ngay trong máy chủ dev của Vite (vite.config.ts).
 */
export interface Store { get<T>(k: string): Promise<T | undefined>; put(k: string, v: unknown): Promise<void>; delete(k: string): Promise<unknown> }
/** Mỗi máy có khóa riêng và số thứ tự việc riêng, nên hai máy cùng một sổ không nuốt việc của nhau. */
interface Device { h: string; n: number }
export interface Account { v: 1; keys: Device[]; hero: Hero; /** Dung mạo, khu vực, trận đã dọn: không có giá trị đổi chác nên giữ nguyên văn. */ extra: string; born: number; last: number; /** Lượt gọi còn lại trong phút. */ calls: number; since: number; news: string[]; /** Phần quan hệ, sổ cũ chưa có. */ asks?: Ask[]; gifts?: Gift[]; /** Mua bán trong ngày. */ trade?: { day: number; sold: number; spent: number }; pals?: Bond[]; applied?: string[]; said?: number; /** Người mình không nhận lời ngỏ nữa. */ muted?: string[]; /** Dấu băm của tài khoản Google đã gắn. */ google?: string }
export interface Answer { status: number; body: Record<string, unknown> }
export const LIMIT = { body: 60_000, extra: 8_000, acts: 240, callsPerMin: 40, newPerDay: 30, sectPerDay: 3, codeLife: 600_000, stones: 5000, tower: 60, devices: 5 } as const;
const err = (status: number, why: string): Answer => ({ status, body: { why } }), ok = (body: Record<string, unknown>): Answer => ({ status: 200, body });
const hex = (n: number): string => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
const digest = async (s: string): Promise<string> => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
const code = (): string => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => ALPHABET[b % ALPHABET.length]).join('');
const seed = (): number => crypto.getRandomValues(new Uint32Array(1))[0];

/** Dựng sổ mới. Bản lưu cũ chuyển lên một lần: giữ cảnh giới, tu luyện và chiêu, đá bị giới hạn, đồ và nguyên liệu bắt đầu từ đầu. */
export function newHero(raw: unknown, now: number): Hero {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, int = (v: unknown, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.floor(v))) : 0);
  const realm = int(d.realm, REALMS.length - 1), b = parseBuild(d, realm), ups = (d.upgrades ?? {}) as Record<string, unknown>;
  const upgrades = Object.fromEntries(UPGRADE_IDS.map((k) => [k, int(ups[k], UPGRADES[k].max)])) as Hero['upgrades'];
  const skills = SKILL_IDS.filter((s) => s === 'combo' || gifted({ path: b.path, dao: null, realm }, s) || (SKILLS[s].realm <= realm && fits({ path: b.path, dao: null }, s) && Array.isArray(d.skills) && d.skills.includes(s)));
  const h: Hero = { ...b, ...parseHoldings({}, realm, b.seed), stones: int(d.stones, LIMIT.stones), realm, upgrades, skills, carried: carryList(skills, d.carried), tower: int(d.tower, LIMIT.tower), cycle: int(d.cycle, 20) };
  h.pills = 0; h.rng = seed(); h.seen = now; h.tu = Math.min(typeof d.tu === 'number' && d.tu > 0 ? d.tu : 0, tuCap(realm));
  if (!h.roots.els.length) h.roots = rollRoots(() => seed() / 4294967296);
  return h;
}
const text = (v: unknown, max: number): string => (typeof v === 'string' && v.length <= max ? v : '');

export class Realm {
  /** Gọi lần lượt từng người một nên hai việc cùng lúc không giẫm lên nhau. */
  private line: Promise<unknown> = Promise.resolve();
  constructor(private readonly store: Store, private readonly clock: () => number = Date.now, private readonly teller: Teller | null = null) {}
  handle(path: string, raw: string, who = ''): Promise<Answer> {
    const run = this.line.then(() => this.route(path, raw, who)).catch((e: unknown) => { console.error(e); return err(500, 'Máy chủ gặp lỗi'); });
    this.line = run;
    return run;
  }
  private async route(path: string, raw: string, who: string): Promise<Answer> {
    if (raw.length > LIMIT.body) return err(413, 'Gói quá lớn');
    let d: Record<string, unknown>;
    try { const v: unknown = JSON.parse(raw || '{}'); if (!v || typeof v !== 'object' || Array.isArray(v)) return err(400, 'Gói hỏng'); d = v as Record<string, unknown>; } catch { return err(400, 'Gói hỏng'); }
    if (path === '/new') return this.create(d, who);
    if (path === '/claim') return this.claim(d, who);
    if (path === '/enter') return this.enter(d, who);
    const id = text(d.id, 40), key = text(d.key, 80), acc = id ? await this.load(id) : undefined, hash = key ? await digest(key) : '', dev = acc?.keys.find((k) => k.h === hash);
    if (!acc || !dev) return err(401, 'Không nhận ra tu sĩ này');
    const now = this.clock();
    if (now - acc.since > 60_000) { acc.since = now; acc.calls = 0; }
    if (++acc.calls > LIMIT.callsPerMin) return err(429, 'Gọi quá nhiều, chờ một lát');
    const out = path === '/sync' ? await this.sync(id, acc, dev, d, now) : path === '/soc' ? await this.social(id, acc, dev, d, now, who) : path === '/rank' ? await this.rank(id, acc, dev, d, now) : path === '/market' ? await this.trade(id, acc, dev, d, now) : path === '/war' ? await this.war(id, acc, dev, d, now) : path === '/google' ? await this.google(id, acc, d, now) : path === '/code' ? await this.makeCode(id, now) : path === '/visit' ? await this.visit(d, now) : path === '/steal' ? await this.steal(id, acc, dev, d, now) : err(404, 'Không có đường này');
    acc.last = now;
    await this.store.put(`u:${id}`, acc);
    return out;
  }
  /** Mọi lần đọc sổ đều qua đây: sổ mở từ bản cũ thiếu các mục mới. */
  private async load(id: string): Promise<Account | undefined> { const a = await this.store.get<Account>(`u:${id}`); if (a) { const n = newHoldings(); a.hero = { ...n, ...a.hero, quest: { ...n.quest, ...a.hero.quest } }; } return a; }
  private async social(id: string, acc: Account, dev: Device, d: Record<string, unknown>, now: number, who: string): Promise<Answer> {
    const b = new Bonds(this.store, (k) => this.load(k), id, acc, now), out = await b.run(d, async () => !(await this.spam('sect', who, LIMIT.sectPerDay)));
    // Bonds chỉ sửa sổ sau khi đã xét đủ điều kiện, nên lần nào cũng ghi được: cống hiến vừa chuyển vào quỹ không bị rơi mất
    await b.done();
    return { status: out.status, body: { ...out.body, n: dev.n, now } };
  }
  private async rank(id: string, acc: Account, dev: Device, d: Record<string, unknown>, now: number): Promise<Answer> { const out = await new Ranks(this.store, (k) => this.load(k), id, acc, now).run(d); return { status: out.status, body: { ...out.body, n: dev.n, now } }; }
  private async trade(id: string, acc: Account, dev: Device, d: Record<string, unknown>, now: number): Promise<Answer> { const out = await new Market(this.store, (k) => this.load(k), id, acc, now).run(d); return { status: out.status, body: { ...out.body, n: dev.n, now } }; }
  private async war(id: string, acc: Account, dev: Device, d: Record<string, unknown>, now: number): Promise<Answer> { const out = await new Wars(this.store, id, acc, now).run(d); return { status: out.status, body: { ...out.body, n: dev.n, now } }; }
  /** Mỗi địa chỉ mạng chỉ mở được một số sổ mỗi ngày. */
  private async spam(kind: string, who: string, max: number): Promise<boolean> {
    if (!who) return false;
    const k = `q:${kind}:${await digest(who)}`, day = Math.floor(this.clock() / 86400_000), q = await this.store.get<{ day: number; n: number }>(k), n = q?.day === day ? q.n + 1 : 1;
    await this.store.put(k, { day, n });
    return n > max;
  }
  private async create(d: Record<string, unknown>, who: string): Promise<Answer> {
    if (await this.spam('new', who, LIMIT.newPerDay)) return err(429, 'Hôm nay đã mở quá nhiều sổ từ mạng này');
    const now = this.clock(), id = `t${hex(8)}`, key = hex(24), hero = newHero(d.save, now);
    await this.store.put(`u:${id}`, { v: 1, keys: [{ h: await digest(key), n: 0 }], hero, extra: text(d.extra, LIMIT.extra), born: now, last: now, calls: 0, since: now, news: [] } satisfies Account);
    return ok({ id, key, hero, n: 0, now });
  }
  private async sync(id: string, acc: Account, dev: Device, d: Record<string, unknown>, now: number): Promise<Answer> {
    const list = Array.isArray(d.acts) ? d.acts.slice(0, LIMIT.acts) : [], bad: [number, string][] = [], was = acc.hero.realm, clears: { c: CaveId; w: string[] }[] = [], ranks = new Ranks(this.store, (k) => this.load(k), id, acc, now), floor = await ranks.before();
    for (const x of list as { n?: unknown; at?: unknown; a?: unknown }[]) {
      if (!x || typeof x !== 'object' || typeof x.n !== 'number' || !Number.isInteger(x.n) || x.n <= dev.n || x.n > dev.n + 1e6 || !x.a || typeof x.a !== 'object') continue;
      dev.n = x.n;
      // Giờ khai trong gói không được lùi trước việc trước đó, không được vượt giờ máy chủ
      const at = Math.min(now, Math.max(acc.hero.seen, typeof x.at === 'number' && Number.isFinite(x.at) ? x.at : now));
      const a = x.a as Act;
      // Những việc chỉ máy chủ mới được làm thay người khác
      let r: Reply = { ok: false, why: 'Việc của máy chủ' };
      if (!SERVER_ACTS.has(a.t)) try { r = act(acc.hero, a, at, true); if (r.ok && a.t === 'clear' && a.c && Array.isArray(a.w)) clears.push({ c: a.c, w: a.w.filter(isHeroId).slice(0, 2) }); } catch { r = { ok: false, why: 'Gói hỏng' }; }
      if (!r.ok) bad.push([x.n, r.why ?? '']);
    }
    if (typeof d.name === 'string' && cleanName(d.name)) acc.hero.name = cleanName(d.name);
    if (typeof d.path === 'string' && !acc.hero.path) {
      const path = parseBuild({ path: d.path }, 0).path;
      if (path) act(acc.hero, { t: 'path', id: path }, Math.max(now, acc.hero.seen), true);
    }
    const extra = text(d.extra, LIMIT.extra);
    if (extra) acc.extra = extra;
    // Chợ và bang chiến tới hạn thì chia trước, để quà kịp nhận ngay lượt này
    await warNow(this.store, now); await new Market(this.store, (k) => this.load(k), id, acc, now).sweep();
    const b = new Bonds(this.store, (k) => this.load(k), id, acc, now);
    await b.settle(was, clears);
    await b.done();
    await ranks.after(floor);
    const news = acc.news;
    acc.news = [];
    return ok({ hero: acc.hero, n: dev.n, now, bad, news, asks: b.asks().length, google: acc.google !== undefined });
  }
  private async makeCode(id: string, now: number): Promise<Answer> { const c = code(); await this.store.put(`c:${c}`, { id, until: now + LIMIT.codeLife }); return ok({ code: c, until: now + LIMIT.codeLife }); }
  /** Máy mới nhập mã để mở cùng một sổ. Mã dùng một lần. */
  private async claim(d: Record<string, unknown>, who: string): Promise<Answer> {
    if (await this.spam('claim', who, 60)) return err(429, 'Thử quá nhiều lần, mai hãy quay lại');
    const c = text(d.code, 20).toUpperCase().replace(/[^A-Z0-9]/g, ''), hit = c ? await this.store.get<{ id: string; until: number }>(`c:${c}`) : undefined;
    if (!hit || hit.until < this.clock()) return err(404, 'Mã không đúng hoặc đã hết hạn');
    const out = await this.unlock(hit.id);
    if (out.status === 200) await this.store.delete(`c:${c}`);
    return out;
  }
  /** Thêm một máy vào sổ. */
  private async unlock(id: string): Promise<Answer> {
    const acc = await this.load(id), key = hex(24);
    if (!acc) return err(404, 'Sổ không còn');
    acc.keys = [...acc.keys, { h: await digest(key), n: 0 }].slice(-LIMIT.devices);
    await this.store.put(`u:${id}`, acc);
    return ok({ id, key, hero: acc.hero, n: 0, extra: acc.extra, google: acc.google !== undefined, now: this.clock() });
  }
  // ───────────── Tài khoản Google ─────────────
  /** Chỉ giữ dấu băm của mã tài khoản, đủ để nhận ra người cũ mà không lộ họ là ai. */
  private async owner(d: Record<string, unknown>): Promise<string | null> { const t = text(d.token, 6000), sub = t && this.teller ? await this.teller(t, this.clock()) : null; return sub ? digest(`google:${sub}`) : null; }
  /** Máy mới đăng nhập Google để mở lại nhân vật đã gắn. */
  private async enter(d: Record<string, unknown>, who: string): Promise<Answer> {
    if (await this.spam('claim', who, 60)) return err(429, 'Thử quá nhiều lần, mai hãy quay lại');
    const g = await this.owner(d), id = g ? await this.store.get<string>(`g:${g}`) : undefined;
    return !g ? err(401, 'Google chưa xác nhận được tài khoản này') : !id ? err(404, 'Tài khoản Google này chưa gắn với nhân vật nào') : this.unlock(id);
  }
  /** Gắn hoặc gỡ. Mỗi tài khoản Google giữ đúng một nhân vật, mỗi nhân vật gắn đúng một tài khoản. */
  private async google(id: string, acc: Account, d: Record<string, unknown>, now: number): Promise<Answer> {
    if (d.off === true) { if (acc.google) await this.store.delete(`g:${acc.google}`); delete acc.google; return ok({ google: false, now }); }
    const g = await this.owner(d);
    if (!g) return err(401, 'Google chưa xác nhận được tài khoản này');
    const had = await this.store.get<string>(`g:${g}`);
    if (had && had !== id) return err(409, `Tài khoản Google này đang giữ nhân vật ${(await this.load(had))?.hero.name || 'khác'}. Dùng "Mở nhân vật bằng Google" để về nhân vật đó`);
    if (acc.google && acc.google !== g) return err(409, 'Nhân vật này đã gắn một tài khoản Google khác, gỡ trước đã');
    acc.google = g; await this.store.put(`g:${g}`, id);
    return ok({ google: true, now });
  }
  /** Phần động phủ người ngoài được thấy. */
  private static face(id: string, a: Account): Record<string, unknown> { const h = a.hero; return { id, name: h.name, realm: h.realm, rooms: h.rooms, plots: h.plots, pet: h.pet, pets: h.pets, extra: a.extra }; }
  private async visit(d: Record<string, unknown>, now: number): Promise<Answer> { const id = text(d.who, 40), a = await this.load(id); return a ? ok({ home: Realm.face(id, a), now }) : err(404, 'Không tìm thấy động phủ này'); }
  private async steal(id: string, me: Account, dev: Device, d: Record<string, unknown>, now: number): Promise<Answer> {
    const who = text(d.who, 40), i = Number(d.i);
    if (who === id) return err(400, 'Vườn của chính mình');
    const it = await this.load(who), p: Plot | null = Number.isInteger(i) ? it?.hero.plots[i] ?? null : null;
    if (!it || !p) return err(404, 'Ô này trống');
    if (now < p.at + CROPS[p.crop].time * 1000 * (1 - FARM.water * p.wet)) return err(409, 'Chưa chín');
    if (stealable(p) < 1) return err(409, 'Ô này đã bị hái, phải để phần cho chủ');
    const day = Math.floor(now / 86400_000);
    if (me.hero.thefts.day === day && me.hero.thefts.n >= FARM.stealsPerDay) return err(409, 'Hôm nay đã hái trộm đủ rồi');
    if (it.hero.pet && seed() / 4294967296 < PET.guard) {
      me.hero.thefts = { day, n: (me.hero.thefts.day === day ? me.hero.thefts.n : 0) + 1 };
      it.news = [...it.news, `Linh thú của bạn vừa đuổi ${me.hero.name || 'một kẻ lạ'} khỏi linh điền`].slice(-12);
      await this.store.put(`u:${who}`, it);
      return ok({ caught: true, hero: me.hero, n: dev.n, now });
    }
    act(it.hero, { t: 'robbed', i, n: 1 }, Math.max(now, it.hero.seen)); const r = act(me.hero, { t: 'loot', c: p.crop }, now, true);
    it.news = [...it.news, `${me.hero.name || 'Một kẻ lạ'} đã hái trộm ở linh điền của bạn`].slice(-12);
    await this.store.put(`u:${who}`, it);
    return ok({ got: r.mats, hero: me.hero, n: dev.n, home: Realm.face(who, it), now });
  }
}
export { HOLD_KEYS };
