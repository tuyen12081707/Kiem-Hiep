import { addTu, type Hero } from '../src/core/hero';
import { CAVES, type CaveId } from '../src/core/cave';
import { GEAR, MAT_IDS, type Item, type MatId, type Mats } from '../src/core/items';
import { BEAST, beastLv, beastName } from '../src/core/war';
import { tuSpan } from '../src/core/level';
import { cleanName } from '../src/core/build';
import { isHeroId, isSectId, MASTER, MATE, ROLES, SECT, teachBlock, tieDay, type Ask, type AskKind, type Folk, type Line, type Member, type Role, type SectCard, type Social } from '../src/core/ties';
import { cleanChat } from '../src/net/town';
import { landsOf, warDrop, warNow } from './war';
import type { Account, Answer, Store } from './realm';

/** Tông môn, đạo lữ, sư đồ. Chạy trong hàng một người của Realm nên không có hai việc cùng lúc. */
export interface Sect { id: string; name: string; lv: number; fund: number; open: boolean; note: string; members: Member[]; asks: { id: string; name: string; realm: number }[]; log: string[]; chat: Line[]; next: number; /** Người bị mời ra không tự vào lại được, phải có người mời. */ barred?: string[]; /** Tổng công nuôi Trấn Tông Thần Thú. */ beast?: number }
/** Thân mật giữa hai người. pend: một bên đã khai cùng dẹp bí cảnh, chờ bên kia khai khớp. */
interface Pair { n: number; day: number; d: number; pend: { who: string; c: string; at: number } | null; room: string; /** Ai đang chờ trong Song Tu Cảnh, từ lúc nào. */ wait?: { who: string; at: number } | null }
/** Quà chờ chủ sổ nhận ở lần gửi tới. Không bao giờ gọi act() trên sổ người khác, vì như vậy họ mất tu vi bế quan. */
export interface Gift { stones?: number; /** Phần của một cảnh giới. */ tu?: number; merit?: number; mats?: Partial<Mats>; item?: Item; say: string; /** Của cải thật, hộp đầy cũng không được bỏ. */ keep?: boolean; /** Đã báo là túi đầy. */ told?: boolean }
/** Bỏ quà vào hộp. Hộp đầy thì bỏ quà cũ nhất, trừ những món là tài sản của người nhận. */
export function post(a: Account, g: Gift): void { const l = [...(a.gifts ?? []), g]; while (l.length > 20) { const i = l.findIndex((x) => !x.keep); if (i < 0) break; l.splice(i, 1); } a.gifts = l; }
const DAY = 86400_000, ASK_LIFE = 7 * DAY, MATCH = 5 * 60_000, MAX_ASKS = 12, PALS = 12;
const err = (why: string, status = 409): Answer => ({ status, body: { why } });
const hex = (n: number): string => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
const text = (v: unknown, max: number): string => (typeof v === 'string' && v.length <= max ? v : '');
const nameKey = (s: string): string => `sn:${s.toLowerCase().replace(/ /g, '')}`;
const pairKey = (a: string, b: string): string => `p:${[a, b].sort().join('|')}`;
const card = (s: Sect): SectCard => ({ id: s.id, name: s.name, lv: s.lv, n: s.members.length, open: s.open });

/** Một lượt gọi: mỗi sổ chỉ đọc một lần, sửa trên cùng một bản, cuối lượt mới ghi. */
export class Bonds {
  private readonly accs = new Map<string, Account>();
  private readonly dirty = new Map<string, unknown>();
  private index: SectCard[] | null = null;
  private readonly sects = new Map<string, Sect | null>();
  constructor(private readonly store: Store, private readonly load: (id: string) => Promise<Account | undefined>, private readonly id: string, private readonly me: Account, private readonly now: number) { this.accs.set(id, me); tieDay(me.hero.ties, now); }
  private get h(): Hero { return this.me.hero; }
  async done(): Promise<void> { for (const [k, v] of this.dirty) await (v === undefined ? this.store.delete(k) : this.store.put(k, v)); this.dirty.clear(); }

  // ───────────── Đọc và đánh dấu cần ghi ─────────────
  private async acc(id: string): Promise<Account | null> { if (!isHeroId(id)) return null; const had = this.accs.get(id) ?? (await this.load(id)); if (had) this.accs.set(id, had); return had ?? null; }
  /** Sổ của chính mình do Realm ghi. */
  private keep(id: string): void { const a = this.accs.get(id); if (a && id !== this.id) this.dirty.set(`u:${id}`, a); }
  private async sect(id: string | undefined): Promise<Sect | null> { if (!id || !isSectId(id)) return null; if (!this.sects.has(id)) this.sects.set(id, (await this.store.get<Sect>(`s:${id}`)) ?? null); return this.sects.get(id) ?? null; }
  private async list(): Promise<SectCard[]> { return (this.index ??= (await this.store.get<SectCard[]>('sects')) ?? []); }
  private async save(s: Sect, listed = false): Promise<void> {
    this.dirty.set(`s:${s.id}`, s);
    if (!listed) return;
    const l = await this.list(), i = l.findIndex((c) => c.id === s.id);
    if (i < 0) l.push(card(s)); else l[i] = card(s);
    this.dirty.set('sects', l);
  }
  private async pair(other: string): Promise<Pair> { const k = pairKey(this.id, other); return (this.dirty.get(k) as Pair | undefined) ?? (await this.store.get<Pair>(k)) ?? { n: 0, day: 0, d: 0, pend: null, room: '' }; }
  private tell(a: Account, say: string): void { a.news = [...a.news, say].slice(-12); }
  private give(id: string, a: Account, g: Gift): void { post(a, g); this.keep(id); }
  private folk(id: string, a: Account | null, name: string): Folk { return { id, name: a?.hero.name || name || 'Vô Danh', realm: a?.hero.realm ?? 0, last: a?.last ?? 0 }; }
  private bond(id: string, a: Account): { id: string; name: string } { return { id, name: a.hero.name || 'Vô Danh' }; }

  // ───────────── Mỗi lần đồng bộ ─────────────
  /** Quà chờ sẵn, bản chép quan hệ còn đúng không, cống hiến mới. was: cảnh giới trước lượt này. */
  async settle(was: number, clears: { c: CaveId; w: string[] }[]): Promise<void> {
    for (const c of clears) await this.together(c.c, c.w);
    await this.refresh();
    if (this.h.realm > was) await this.rose(was);
    const t = this.h.ties;
    const later: Gift[] = [];
    for (const g of this.me.gifts ?? []) {
      // Túi đầy thì món đồ nằm lại trong hộp, dọn túi xong là nhận được
      if (g.item && this.h.bag.length >= GEAR.bag) { if (!g.told) this.tell(this.me, 'Có món đồ chờ bạn, dọn bớt túi để nhận'); later.push({ ...g, told: true }); continue; }
      if (g.item) this.h.bag.push({ ...g.item, id: this.h.nextId++ });
      this.h.stones = Math.min(1e7, this.h.stones + (g.stones ?? 0));
      if (g.tu) addTu(this.h, tuSpan(this.h.realm) * g.tu);
      if (g.merit && t.sect) t.merit += g.merit;
      for (const k of MAT_IDS) this.h.mats[k] = Math.min(9999, this.h.mats[k] + (g.mats?.[k] ?? 0));
      this.tell(this.me, g.say);
    }
    this.me.gifts = later;
  }
  /** Đối chiếu bản chép trong sổ với sổ chung: bị mời ra, tông môn giải tán, đổi chức đều thấy ở đây. */
  private async refresh(): Promise<void> {
    const t = this.h.ties;
    if (!t.sect) { t.fresh = 0; return; }
    const s = await this.sect(t.sect.id), m = s?.members.find((x) => x.id === this.id);
    if (!s || !m) { this.tell(this.me, `Bạn không còn ở ${t.sect.name}`); t.sect = null; t.fresh = 0; return; }
    let dirty = this.succeed(s);
    if (t.fresh > 0) { m.give += t.fresh; s.fund += t.fresh * SECT.fund; t.fresh = 0; dirty = true; }
    if (this.now - m.last > 3600_000 || m.realm !== this.h.realm || (this.h.name && m.name !== this.h.name)) { m.last = this.now; m.realm = this.h.realm; m.name = this.h.name || m.name; dirty = true; }
    const beast = beastLv(s.beast ?? 0), lands = landsOf(await warNow(this.store, this.now), s.id);
    t.sect = { id: s.id, name: s.name, role: m.role, lv: s.lv, ...(beast ? { beast } : {}), ...(lands.length ? { lands } : {}) };
    if (dirty) await this.save(s);
  }
  /** Tông chủ vắng quá lâu: trưởng lão, rồi tới người góp nhiều nhất còn lui tới, lên thay. */
  private succeed(s: Sect): boolean {
    const boss = s.members.find((m) => m.role === 'chu');
    if (boss && (boss.id === this.id || this.now - boss.last < SECT.idle)) return false;
    const live = s.members.filter((m) => m !== boss && (m.id === this.id || this.now - m.last < SECT.idle)), next = Bonds.heir(live);
    if (!next) return false;
    if (boss) boss.role = 'de';
    next.role = 'chu';
    this.note(s, `${next.name} lên làm Tông chủ`);
    return true;
  }
  private static heir(l: Member[]): Member | undefined { return [...l].sort((a, b) => Number(b.role === 'lao') - Number(a.role === 'lao') || b.give - a.give)[0]; }
  private note(s: Sect, line: string): void { s.log = [line, ...s.log].slice(0, 20); }

  // ───────────── Cùng đi bí cảnh ─────────────
  /** Chỉ tính khi cả hai máy cùng khai một bí cảnh trong vài phút. */
  private async together(c: CaveId, w: string[]): Promise<void> {
    const day = Math.floor(this.now / DAY), t = this.h.ties;
    for (const id of [...new Set(w)].slice(0, 2)) {
      const them = id === this.id ? null : await this.acc(id);
      if (!them) continue;
      const p = await this.pair(id), k = pairKey(this.id, id);
      if (!p.pend || p.pend.who === this.id || p.pend.c !== c || this.now - p.pend.at > MATCH) { p.pend = { who: this.id, c, at: this.now }; this.dirty.set(k, p); continue; }
      p.pend = null;
      if (p.day !== day) { p.day = day; p.d = 0; }
      const first = p.d === 0, mates = t.mate?.id === id && them.hero.ties.mate?.id === this.id, duo = CAVES[c].duo === true && mates;
      tieDay(them.hero.ties, this.now);
      if (p.d < MATE.clearsDay) { p.d++; p.n = Math.min(MATE.max, p.n + MATE.clear); }
      if (duo && t.duo < MATE.duoDay && them.hero.ties.duo < MATE.duoDay) {
        t.duo++; them.hero.ties.duo++; p.n = Math.min(MATE.max, p.n + MATE.duoFond);
        const say = `Song tu viên mãn, thân mật ${p.n}`;
        this.give(this.id, this.me, { tu: MATE.duoTu, say }); this.give(id, them, { tu: MATE.duoTu, say });
      }
      // Lần đầu trong ngày sư đồ cùng dẹp bí cảnh
      if (first) for (const [a, b, bid, aid] of [[this.me, them, id, this.id], [them, this.me, this.id, id]] as const) if (a.hero.ties.master?.id === bid && b.hero.ties.pupils.some((q) => q.id === aid)) {
        this.give(aid, a, { tu: MASTER.lessonTu, say: `Theo sư phụ ${b.hero.name || 'Vô Danh'} học được nhiều điều` });
        this.give(bid, b, { stones: MASTER.lessonStones, say: `Dạy bảo ${a.hero.name || 'Vô Danh'}, nhận ${MASTER.lessonStones} Linh Thạch` });
      }
      for (const [a, b, bid] of [[this.me, them, id], [them, this.me, this.id]] as const) { a.pals = [{ id: bid, name: b.hero.name || 'Vô Danh' }, ...(a.pals ?? []).filter((q) => q.id !== bid)].slice(0, PALS); if (a.hero.ties.mate?.id === bid) a.hero.ties.mate = { ...a.hero.ties.mate, n: p.n }; }
      this.dirty.set(k, p); this.keep(id);
    }
  }
  /** Vừa đột phá: báo tông môn, thưởng sư phụ, đủ cảnh giới thì xuất sư. */
  private async rose(was: number): Promise<void> {
    const t = this.h.ties, name = this.h.name || 'Vô Danh', s = await this.sect(t.sect?.id);
    if (s) { this.note(s, `${name} vừa đột phá`); await this.save(s); }
    if (!t.master) return;
    const mid = t.master.id, them = await this.acc(mid);
    if (!them || !them.hero.ties.pupils.some((q) => q.id === this.id)) { t.master = null; return; }
    const mt = them.hero.ties;
    tieDay(mt, this.now);
    for (let r = was + 1; r <= Math.min(this.h.realm, MASTER.grad); r++) if (mt.paid < MASTER.risesDay) { mt.paid++; this.give(mid, them, { stones: MASTER.rise * r, say: `Đồ đệ ${name} đột phá, nhận ${MASTER.rise * r} Linh Thạch` }); }
    if (this.h.realm >= MASTER.grad) {
      t.master = null; mt.pupils = mt.pupils.filter((q) => q.id !== this.id); mt.raised++;
      this.give(this.id, this.me, { stones: MASTER.gradPupil, say: `Xuất sư! Nhận ${MASTER.gradPupil} Linh Thạch` });
      this.give(mid, them, { stones: MASTER.gradMaster, merit: MASTER.gradMerit, say: `${name} đã xuất sư, nhận ${MASTER.gradMaster} Linh Thạch` });
    }
    this.keep(mid);
  }

  // ───────────── Việc trong bảng quan hệ ─────────────
  asks(): Ask[] { return (this.me.asks = (this.me.asks ?? []).filter((a) => this.now - a.at < ASK_LIFE)); }
  private async view(q = ''): Promise<Social> {
    const t = this.h.ties, s = await this.sect(t.sect?.id), mine = s?.members.find((m) => m.id === this.id), like = q.toLowerCase();
    const list = s ? [] : (await this.list()).filter((c) => !like || c.name.toLowerCase().includes(like)).sort((a, b) => b.lv - a.lv || b.n - a.n).slice(0, SECT.list), mate = t.mate ? await this.acc(t.mate.id) : null, p = t.mate ? await this.pair(t.mate.id) : null;
    if (p && !p.room) { p.room = `bc${hex(5)}`; if (t.mate) this.dirty.set(pairKey(this.id, t.mate.id), p); }
    const fond: Social['fond'] = [];
    for (const f of this.me.pals ?? []) if (f.id !== t.mate?.id) fond.push({ ...f, n: (await this.pair(f.id)).n });
    const master = t.master ? await this.acc(t.master.id) : null, pupils: Folk[] = [];
    for (const f of t.pupils) pupils.push(this.folk(f.id, await this.acc(f.id), f.name));
    const asked = new Set(this.me.applied ?? []);
    return {
      sect: s && mine ? { id: s.id, name: s.name, lv: s.lv, fund: s.fund, open: s.open, note: s.note, members: s.members, asks: mine.role === 'de' ? [] : s.asks, log: s.log, chat: s.chat, beast: s.beast ?? 0, fedToday: t.fed } : null,
      list: list.map((c) => ({ ...c, ...(asked.has(c.id) ? { asked: true } : {}) })), asks: this.asks(),
      mate: t.mate ? { ...this.folk(t.mate.id, mate, t.mate.name), n: p?.n ?? 0, room: p?.room ?? '', wait: p?.wait?.who === t.mate.id && this.now - p.wait.at < MATE.callLife } : null, fond,
      master: t.master ? this.folk(t.master.id, master, t.master.name) : null, pupils,
    };
  }
  /** Trả null nếu làm được, hoặc lý do. */
  async run(d: Record<string, unknown>, fresh: () => Promise<boolean>): Promise<Answer> {
    await this.refresh();
    const op = text(d.op, 12), why = op === 'view' || op === 'chat' || op === 'find' ? null : await this.act(op, d, fresh);
    if (why !== null) return err(why);
    // Hỏi tin mới thì chỉ trả tin, không trả cả bảng
    if (op === 'chat' || op === 'say' || op === 'wipe') { const s = await this.sect(this.h.ties.sect?.id); return { status: 200, body: { chat: s?.chat ?? [] } }; }
    return { status: 200, body: { soc: await this.view(op === 'find' ? text(d.q, 30).trim() : ''), hero: this.h } };
  }
  private async enter(s: Sect, id: string, a: Account, role: Role): Promise<void> {
    s.members.push({ id, name: a.hero.name || 'Vô Danh', realm: a.hero.realm, role, give: 0, last: a.last });
    s.asks = s.asks.filter((x) => x.id !== id); s.barred = (s.barred ?? []).filter((x) => x !== id);
    a.hero.ties.sect = { id: s.id, name: s.name, role, lv: s.lv }; a.hero.ties.fresh = 0; a.applied = [];
    this.note(s, `${a.hero.name || 'Vô Danh'} gia nhập`);
    this.keep(id);
    await this.save(s, true);
  }
  private async act(op: string, d: Record<string, unknown>, fresh: () => Promise<boolean>): Promise<string | null> {
    const h = this.h, t = h.ties, now = this.now, who = text(d.who, 40), s = await this.sect(t.sect?.id), mine = s?.members.find((m) => m.id === this.id), it = s?.members.find((m) => m.id === who), rank = mine?.role === 'chu' ? 2 : mine?.role === 'lao' ? 1 : 0;
    const wait = t.left && now - t.left < SECT.wait ? `Vừa rời tông môn, chờ ${Math.ceil((SECT.wait - now + t.left) / 3600_000)} giờ nữa` : null;
    switch (op) {
      case 'make': {
        const name = cleanName(text(d.name, 40)).slice(0, SECT.nameMax).trim();
        if (s) return 'Bạn đang ở trong một tông môn';
        if (wait) return wait;
        if (h.realm < SECT.realm) return 'Cần Trúc Cơ mới lập được tông môn';
        if ([...name].length < SECT.nameMin) return `Tên cần ít nhất ${SECT.nameMin} chữ`;
        if (cleanChat(name) !== name) return 'Tên này không dùng được';
        if (h.stones < SECT.cost) return `Cần ${SECT.cost} Linh Thạch`;
        if (await this.store.get(nameKey(name))) return 'Tên này đã có tông môn dùng';
        if ((await this.list()).length >= SECT.max) return 'Thiên hạ đã quá nhiều tông môn, hãy xin vào một nơi';
        if (!(await fresh())) return 'Hôm nay mạng này đã lập quá nhiều tông môn';
        const n: Sect = { id: `s${hex(6)}`, name, lv: 1, fund: 0, open: true, note: '', members: [], asks: [], log: [], chat: [], next: 1 };
        h.stones -= SECT.cost; this.sects.set(n.id, n); this.dirty.set(nameKey(name), n.id);
        await this.enter(n, this.id, this.me, 'chu');
        return null;
      }
      case 'join': {
        const n = await this.sect(text(d.sect, 40));
        if (s) return 'Bạn đang ở trong một tông môn';
        if (!n) return 'Tông môn này không còn';
        if (wait) return wait;
        if (n.members.length >= SECT.seats(n.lv)) return 'Tông môn đã đủ người';
        if (n.barred?.includes(this.id)) return 'Bạn từng bị mời ra, cần có người trong tông môn mời lại';
        if (n.open) { await this.enter(n, this.id, this.me, 'de'); return null; }
        if (n.asks.some((x) => x.id === this.id)) return 'Đã xin rồi, chờ duyệt';
        if (n.asks.length >= SECT.asks) return 'Đang có quá nhiều người xin vào';
        n.asks.push({ id: this.id, name: h.name || 'Vô Danh', realm: h.realm }); this.me.applied = [...(this.me.applied ?? []), n.id].slice(-5);
        await this.save(n);
        return null;
      }
      case 'leave': {
        if (!s || !mine) return 'Bạn chưa vào tông môn nào';
        s.members = s.members.filter((m) => m !== mine); t.sect = null; t.fresh = 0; t.left = now;
        if (!s.members.length) { this.sects.set(s.id, null); this.dirty.set(`s:${s.id}`, undefined); this.dirty.set(nameKey(s.name), undefined); const l = (await this.list()).filter((c) => c.id !== s.id); this.index = l; this.dirty.set('sects', l); await warDrop(this.store, now, s.id); return null; }
        this.note(s, `${mine.name} rời tông môn`);
        if (mine.role === 'chu') { const next = Bonds.heir(s.members); if (next) { next.role = 'chu'; this.note(s, `${next.name} lên làm Tông chủ`); } }
        await this.save(s, true);
        return null;
      }
      case 'give': {
        const n = Number(d.n);
        if (!s || !mine) return 'Bạn chưa vào tông môn nào';
        if (!Number.isInteger(n) || n < SECT.giveStep || n % SECT.giveStep) return `Mỗi lần góp từ ${SECT.giveStep} Linh Thạch`;
        if (t.gave + n > SECT.giveDay) return `Mỗi ngày góp nhiều nhất ${SECT.giveDay} Linh Thạch`;
        if (h.stones < n) return 'Chưa đủ Linh Thạch';
        h.stones -= n; t.gave += n; t.merit += n / SECT.rate; mine.give += n / SECT.rate; s.fund += n;
        await this.save(s);
        return null;
      }
      case 'feed': {
        const k = MAT_IDS.find((m) => m === d.k) as MatId | undefined, was = beastLv(s?.beast ?? 0);
        if (!s || !mine) return 'Bạn chưa vào tông môn nào';
        if (!k || !Number.isInteger(d.n) || (d.n as number) < 1) return 'Chọn nguyên liệu trước';
        if (was >= BEAST.max) return 'Thần Thú đã trưởng thành';
        if (t.fed >= BEAST.perDay) return 'Hôm nay Thần Thú đã no phần bạn, mai cho ăn tiếp';
        const n = Math.min(d.n as number, h.mats[k], Math.ceil((BEAST.perDay - t.fed) / BEAST.feed[k]));
        if (n < 1) return 'Chưa đủ nguyên liệu';
        const pts = n * BEAST.feed[k], gain = Math.floor((t.fed + pts) / BEAST.merit) - Math.floor(t.fed / BEAST.merit);
        h.mats[k] -= n; t.fed += pts; t.merit += gain; mine.give += gain; s.beast = (s.beast ?? 0) + pts;
        const lv = beastLv(s.beast);
        if (lv > was) this.note(s, `Thần Thú lên cấp ${lv}: ${beastName(lv)}`);
        if (t.sect && lv) t.sect = { ...t.sect, beast: lv };
        await this.save(s);
        return null;
      }
      case 'say': {
        const m = cleanChat(d.text);
        if (!s || !mine) return 'Bạn chưa vào tông môn nào';
        if (!m) return 'Chưa có lời nào';
        if (now - (this.me.said ?? 0) < SECT.chatEvery) return 'Nói chậm lại một chút, đạo hữu';
        this.me.said = now; s.chat = [...s.chat, { n: s.next++, id: this.id, name: mine.name, m, t: now }].slice(-SECT.chat);
        await this.save(s);
        return null;
      }
      case 'duo': {
        if (!t.mate) return 'Bạn chưa có đạo lữ';
        const p = await this.pair(t.mate.id), them = await this.acc(t.mate.id);
        // Gọi lại liên tục thì chỉ báo tin một lần
        if (them && !(p.wait?.who === this.id && now - p.wait.at < MATE.callLife / 2)) { this.tell(them, `${h.name || 'Đạo lữ'} đang chờ bạn ở Song Tu Cảnh`); this.keep(t.mate.id); p.wait = { who: this.id, at: now }; this.dirty.set(pairKey(this.id, t.mate.id), p); }
        return null;
      }
      case 'wipe': {
        const line = s?.chat.find((l) => l.n === d.n);
        if (!s || !line) return 'Lời này không còn';
        if (rank < 1 && line.id !== this.id) return 'Chức vụ của bạn chưa làm được việc này';
        s.chat = s.chat.filter((l) => l !== line); await this.save(s);
        return null;
      }
      case 'open': case 'note': case 'lift': case 'let': case 'bar': case 'kick': case 'role': case 'hand': {
        if (!s || !mine) return 'Bạn chưa vào tông môn nào';
        if (rank < (op === 'let' || op === 'bar' || op === 'kick' ? 1 : 2)) return 'Chức vụ của bạn chưa làm được việc này';
        if (op === 'open') s.open = d.on === true;
        else if (op === 'note') s.note = cleanChat(text(d.text, 400));
        else if (op === 'lift') { const need = SECT.lift[s.lv - 1]; if (need === undefined) return 'Tông môn đã tới cấp cao nhất'; if (s.fund < need) return `Quỹ cần ${need} Linh Thạch`; s.fund -= need; s.lv++; if (t.sect) t.sect = { ...t.sect, lv: s.lv }; this.note(s, `Tông môn lên cấp ${s.lv}`); }
        else if (op === 'let' || op === 'bar') {
          if (!s.asks.some((x) => x.id === who)) return 'Người này không còn xin vào';
          if (op === 'let' && s.members.length >= SECT.seats(s.lv)) return 'Tông môn đã đủ người';
          s.asks = s.asks.filter((x) => x.id !== who);
          if (op === 'bar') { const a = await this.acc(who); if (a) { a.applied = (a.applied ?? []).filter((x) => x !== s.id); this.tell(a, `${s.name} chưa nhận bạn lần này`); this.keep(who); } }
          if (op === 'let') {
            const a = await this.acc(who);
            if (!a || a.hero.ties.sect) { await this.save(s); return 'Người này đã vào tông môn khác'; }
            this.tell(a, `${s.name} đã nhận bạn`); await this.enter(s, who, a, 'de');
          }
        } else {
          if (!it || it === mine) return 'Không có người này trong tông môn';
          if (op === 'kick') {
            if (it.role === 'chu' || (it.role === 'lao' && rank < 2)) return 'Chức vụ của bạn chưa làm được việc này';
            // Người bị mời ra thấy ở lần đồng bộ tới, xem refresh
            s.members = s.members.filter((m) => m !== it); s.barred = [...(s.barred ?? []), it.id].slice(-50); this.note(s, `${it.name} bị mời ra`);
          } else if (op === 'role') {
            const role = d.role === 'lao' ? 'lao' : 'de';
            if (role === 'lao' && s.members.filter((m) => m.role === 'lao').length >= SECT.elders) return `Nhiều nhất ${SECT.elders} trưởng lão`;
            it.role = role; this.note(s, `${it.name} làm ${ROLES[role]}`);
          } else { it.role = 'chu'; mine.role = 'lao'; if (s.members.filter((m) => m.role === 'lao').length > SECT.elders) mine.role = 'de'; if (t.sect) t.sect = { ...t.sect, role: mine.role }; this.note(s, `${it.name} lên làm Tông chủ`); }
        }
        await this.save(s, true);
        return null;
      }
      case 'ask': return this.ask(text(d.k, 8) as AskKind, who, s, rank);
      case 'yes': case 'no': return this.answer(op === 'yes', text(d.k, 8) as AskKind, text(d.from, 40), d.mute === true);
      case 'part': return this.part(text(d.k, 8), who);
      default: return 'Không có việc này';
    }
  }
  /** Hai người có thành đôi được không. Hỏi cả lúc ngỏ lời lẫn lúc nhận lời. */
  private async match(k: AskKind, them: Account, id: string, sect: Sect | null): Promise<string | null> {
    const h = this.h, o = them.hero;
    if (k === 'sect') return !sect ? 'Tông môn này không còn' : sect.members.length >= SECT.seats(sect.lv) ? 'Tông môn đã đủ người' : null;
    if (k === 'mate') {
      if (h.ties.mate || o.ties.mate) return h.ties.mate ? 'Bạn đã có đạo lữ' : 'Người này đã có đạo lữ';
      if (h.realm < MATE.realm || o.realm < MATE.realm) return 'Cả hai cần từ Trúc Cơ';
      if (this.now - h.ties.apart < MATE.wait || this.now - o.ties.apart < MATE.wait) return 'Vừa chia tay, để lòng lắng lại một ngày';
      const n = (await this.pair(id)).n;
      return n < MATE.need ? `Cần thân mật ${MATE.need}, hiện ${n}. Cùng nhau dẹp bí cảnh để tăng` : null;
    }
    const [m, mid, p, pid] = k === 'pupil' ? [h, this.id, o, id] : [o, id, h, this.id];
    if (p.ties.master) return p === h ? 'Bạn đã có sư phụ' : 'Người này đã có sư phụ';
    if (m.ties.pupils.length >= MASTER.pupils) return `Mỗi sư phụ nhận nhiều nhất ${MASTER.pupils} đồ đệ`;
    if (m.ties.master?.id === pid || p.ties.pupils.some((q) => q.id === mid)) return 'Hai người đang là sư đồ';
    return teachBlock(m.realm, p.realm);
  }
  private async ask(k: AskKind, who: string, sect: Sect | null, rank: number): Promise<string | null> {
    if (!['sect', 'mate', 'pupil', 'master'].includes(k)) return 'Không có việc này';
    if (who === this.id) return 'Không thể tự ngỏ lời với mình';
    const them = await this.acc(who);
    if (!them) return 'Người này chưa có Sổ Tu Sĩ';
    if (them.muted?.includes(this.id)) return 'Người này không nhận lời ngỏ của bạn';
    if (k === 'sect') { if (!sect) return 'Bạn chưa vào tông môn nào'; if (rank < 1) return 'Chỉ Tông chủ và Trưởng lão mời được'; if (them.hero.ties.sect) return 'Người này đã có tông môn'; }
    // Lời ngỏ ghi theo cách nhìn của người nhận: tôi xin làm đồ đệ thì họ thấy "pupil"
    const seen: AskKind = k, mirror: AskKind = k === 'pupil' ? 'master' : k === 'master' ? 'pupil' : k, why = await this.match(mirror, them, who, sect);
    if (why) return why;
    const l = (them.asks ?? []).filter((a) => this.now - a.at < ASK_LIFE);
    if (l.some((a) => a.k === seen && a.from === this.id)) return 'Đã ngỏ lời rồi, chờ họ trả lời';
    if (l.length >= MAX_ASKS) return 'Người này đang có quá nhiều lời ngỏ';
    const name = this.h.name || 'Vô Danh';
    them.asks = [...l, { k: seen, from: this.id, name, realm: this.h.realm, at: this.now, ...(k === 'sect' && sect ? { sect: { id: sect.id, name: sect.name } } : {}) }];
    this.tell(them, k === 'sect' ? `${name} mời bạn vào ${sect?.name ?? 'tông môn'}` : k === 'mate' ? `${name} ngỏ lời kết đạo lữ` : k === 'pupil' ? `${name} muốn bái bạn làm sư phụ` : `${name} muốn nhận bạn làm đồ đệ`);
    this.keep(who);
    return null;
  }
  private async answer(yes: boolean, k: AskKind, from: string, mute = false): Promise<string | null> {
    const a = this.asks().find((x) => x.k === k && x.from === from), t = this.h.ties;
    if (!a) return 'Lời ngỏ này không còn';
    const drop = (): void => { this.me.asks = this.asks().filter((x) => x !== a); }, them = await this.acc(from), name = this.h.name || 'Vô Danh';
    if (!them) { drop(); return 'Người này không còn'; }
    if (!yes && mute) { this.me.muted = [...(this.me.muted ?? []).filter((x) => x !== from), from].slice(-50); this.me.asks = this.asks().filter((x) => x.from !== from); return null; }
    if (!yes) { drop(); this.tell(them, `${name} hẹn khi khác`); this.keep(from); return null; }
    const sect = k === 'sect' ? await this.sect(a.sect?.id) : null;
    if (k === 'sect' && t.sect) return 'Bạn đang ở trong một tông môn';
    if (k === 'sect' && this.now - t.left < SECT.wait) return `Vừa rời tông môn, chờ ${Math.ceil((SECT.wait - this.now + t.left) / 3600_000)} giờ nữa`;
    const why = await this.match(k, them, from, sect);
    if (why) return why;
    drop();
    if (k === 'sect' && sect) { await this.enter(sect, this.id, this.me, 'de'); }
    else if (k === 'mate') { const n = (await this.pair(from)).n; t.mate = { ...this.bond(from, them), n }; them.hero.ties.mate = { ...this.bond(this.id, this.me), n }; }
    else { const [m, mid, p, pid] = k === 'pupil' ? [this.me, this.id, them, from] : [them, from, this.me, this.id]; m.hero.ties.pupils = [...m.hero.ties.pupils, this.bond(pid, p)]; p.hero.ties.master = this.bond(mid, m); }
    this.tell(them, k === 'mate' ? `${name} đã nhận lời, từ nay là đạo lữ` : k === 'sect' ? `${name} đã vào tông môn` : `${name} đã nhận lời, từ nay là sư đồ`);
    this.keep(from);
    return null;
  }
  private async part(k: string, who: string): Promise<string | null> {
    const t = this.h.ties, name = this.h.name || 'Vô Danh', them = await this.acc(who);
    if (k === 'mate') {
      if (t.mate?.id !== who) return 'Người này không phải đạo lữ của bạn';
      t.mate = null; t.apart = this.now;
      const p = await this.pair(who); p.n = Math.floor(p.n / 2); p.room = ''; this.dirty.set(pairKey(this.id, who), p);
      if (them?.hero.ties.mate?.id === this.id) { them.hero.ties.mate = null; this.tell(them, `${name} đã chia tay bạn`); this.keep(who); }
      return null;
    }
    if (k === 'master') { if (t.master?.id !== who) return 'Người này không phải sư phụ của bạn'; t.master = null; if (them) { them.hero.ties.pupils = them.hero.ties.pupils.filter((q) => q.id !== this.id); this.tell(them, `${name} rời sư môn`); this.keep(who); } return null; }
    if (k === 'pupil') { if (!t.pupils.some((q) => q.id === who)) return 'Người này không phải đồ đệ của bạn'; t.pupils = t.pupils.filter((q) => q.id !== who); if (them?.hero.ties.master?.id === this.id) { them.hero.ties.master = null; this.tell(them, `${name} không còn là sư phụ của bạn`); this.keep(who); } return null; }
    return 'Không có việc này';
  }
}
