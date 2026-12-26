import { itemName, MAT_IDS, SLOT_IDS, GEAR, type Item, type MatId } from '../src/core/items';
import { goodsName, MARKET, minBid, payout, priceRange, type Goods, type MarketView, type Mode, type Shelf } from '../src/core/market';
import type { Hero } from '../src/core/hero';
import { post, type Gift } from './social';
import type { Account, Answer, Store } from './realm';

/** Vạn Bảo Lâu. Hàng rao rời túi ngay, đá đặt giá rời ví ngay, nên không ai bán hay tiêu hai lần. */
interface Stall { id: number; by: string; name: string; goods: Goods; mode: Mode; price: number; top: { id: string; name: string; n: number } | null; end: number }
interface Book { next: number; l: Stall[] }
const DAY = 86400_000, err = (why: string, status = 409): Answer => ({ status, body: { why } });
const said = (g: Goods): string => goodsName(g, itemName);
/** Phần quà mang hàng về cho người nhận. */
const parcel = (g: Goods): Pick<Gift, 'item' | 'mats'> => (g.kind === 'item' ? { item: g.item } : { mats: { [g.mat]: g.n } });

export class Market {
  private readonly accs = new Map<string, Account>();
  private book: Book = { next: 1, l: [] };
  constructor(private readonly store: Store, private readonly load: (id: string) => Promise<Account | undefined>, private readonly id: string, private readonly me: Account, private readonly now: number) { this.accs.set(id, me); }
  private get h(): Hero { return this.me.hero; }
  private async acc(id: string): Promise<Account | null> { const a = this.accs.get(id) ?? (await this.load(id)); if (a) this.accs.set(id, a); return a ?? null; }
  /** Bỏ quà vào hộp của một người. Sổ của chính mình do Realm ghi. */
  private async send(id: string, g: Gift): Promise<void> { const a = await this.acc(id); if (!a) return; post(a, { ...g, keep: true }); if (id !== this.id) await this.store.put(`u:${id}`, a); }
  private trade(a: Account): { day: number; sold: number; spent: number } { const day = Math.floor(this.now / DAY); if (a.trade?.day !== day) a.trade = { day, sold: 0, spent: 0 }; return a.trade; }
  private async save(): Promise<void> { await this.store.put('market', this.book); }

  /** Dọn các món hết hạn: có người đặt giá thì giao, không thì trả về. */
  async sweep(): Promise<void> {
    this.book = (await this.store.get<Book>('market')) ?? this.book;
    const due = this.book.l.filter((s) => s.end <= this.now);
    if (!due.length) return;
    this.book.l = this.book.l.filter((s) => s.end > this.now);
    for (const s of due) {
      if (s.top) {
        await this.send(s.top.id, { ...parcel(s.goods), say: `Đấu giá thắng: ${said(s.goods)} với ${s.top.n} Linh Thạch` });
        await this.paid(s, s.top.n);
      } else await this.send(s.by, { ...parcel(s.goods), say: `Hết hạn rao, trả lại ${said(s.goods)}` });
    }
    await this.save();
  }
  private async paid(s: Stall, price: number): Promise<void> {
    const a = await this.acc(s.by), n = payout(price);
    if (a) this.trade(a).sold += price;
    await this.send(s.by, { stones: n, say: `Bán được ${said(s.goods)}, nhận ${n} Linh Thạch sau phí` });
  }
  private view(shelf: Shelf): MarketView {
    const t = this.trade(this.me), l = this.book.l.filter((s) => (shelf === 'all' ? true : shelf === 'mine' ? s.by === this.id || s.top?.id === this.id : shelf === 'mat' ? s.goods.kind === 'mat' : s.goods.kind === 'item' && s.goods.item.slot === shelf));
    return { sold: t.sold, spent: t.spent, stalls: this.book.l.filter((s) => s.by === this.id).length, list: l.sort((a, b) => a.end - b.end).slice(0, MARKET.shown).map((s) => ({ id: s.id, by: s.name, mine: s.by === this.id, goods: s.goods, mode: s.mode, price: s.price, top: s.top?.n ?? null, lead: s.top?.id === this.id, end: s.end })) };
  }
  async run(d: Record<string, unknown>): Promise<Answer> {
    await this.sweep();
    const shelf = (['all', 'mat', 'mine', ...SLOT_IDS] as Shelf[]).find((s) => s === d.shelf) ?? 'all';
    if (d.op === 'view') return { status: 200, body: { market: this.view(shelf), hero: this.h } };
    const why = await this.act(d);
    if (why) return err(why);
    await this.save();
    return { status: 200, body: { market: this.view(shelf), hero: this.h } };
  }
  /** Trả null nếu làm được. Xét đủ điều kiện rồi mới sửa. */
  private async act(d: Record<string, unknown>): Promise<string | null> {
    const h = this.h, t = this.trade(this.me), now = this.now, s = this.book.l.find((x) => x.id === d.no);
    if (now - this.me.born < MARKET.age) return `Sổ Tu Sĩ mở đủ một ngày mới buôn bán được, còn ${Math.ceil((MARKET.age - now + this.me.born) / 3600_000)} giờ`;
    if (h.realm < MARKET.realm) return 'Cần Trúc Cơ mới vào Vạn Bảo Lâu buôn bán';
    if (d.op === 'sell') {
      const price = Number(d.price), mode: Mode = d.mode === 'bid' ? 'bid' : 'fix', mat = MAT_IDS.find((m) => m === d.mat) as MatId | undefined, n = Number(d.n), at = h.bag.findIndex((i) => i.id === d.item);
      if (this.book.l.filter((x) => x.by === this.id).length >= MARKET.stalls) return `Mỗi người rao nhiều nhất ${MARKET.stalls} món`;
      if (this.book.l.length >= MARKET.max) return 'Vạn Bảo Lâu đã kín sạp, quay lại sau';
      if (mat && (!Number.isInteger(n) || n < MARKET.matMin || n > MARKET.matMax)) return `Mỗi xấp từ ${MARKET.matMin} tới ${MARKET.matMax}`;
      if (mat ? h.mats[mat] < n : at < 0) return mat ? 'Chưa đủ nguyên liệu' : 'Món này không có trong túi, tháo ra trước đã';
      const goods: Goods = mat ? { kind: 'mat', mat, n } : { kind: 'item', item: h.bag[at] as Item }, [lo, hi] = priceRange(goods);
      if (!Number.isInteger(price) || price < lo || price > hi) return `Giá món này từ ${lo} tới ${hi} Linh Thạch`;
      if (mat) h.mats[mat] -= n; else h.bag.splice(at, 1);
      this.book.l.push({ id: this.book.next++, by: this.id, name: h.name || 'Vô Danh', goods, mode, price, top: null, end: now + (mode === 'bid' ? MARKET.auction : MARKET.fixed) });
      return null;
    }
    if (!s) return 'Món này không còn';
    if (d.op === 'pull') {
      if (s.by !== this.id) return 'Đây không phải hàng của bạn';
      if (s.top) return 'Đã có người đặt giá, không rút được nữa';
      if (s.goods.kind === 'item' && h.bag.length >= GEAR.bag) return 'Túi đã đầy';
      this.book.l = this.book.l.filter((x) => x !== s); this.take(s.goods);
      return null;
    }
    if (s.by === this.id) return 'Đây là hàng của bạn';
    if (s.goods.kind === 'item' && s.goods.item.lv > h.realm) return 'Món này cần cảnh giới cao hơn bạn';
    const seller = await this.acc(s.by);
    if (d.op === 'buy') {
      if (s.mode !== 'fix' || d.price !== s.price) return 'Giá đã đổi, xem lại';
      if (h.stones < s.price) return `Cần ${s.price} Linh Thạch`;
      if (t.spent + s.price > MARKET.day) return `Mỗi ngày mua hết nhiều nhất ${MARKET.day} Linh Thạch`;
      if (seller && this.trade(seller).sold + s.price > MARKET.day) return 'Người bán đã đủ hạn mức hôm nay, mai quay lại';
      if (s.goods.kind === 'item' && h.bag.length >= GEAR.bag) return 'Túi đã đầy';
      h.stones -= s.price; t.spent += s.price; this.book.l = this.book.l.filter((x) => x !== s); this.take(s.goods);
      await this.paid(s, s.price);
      return null;
    }
    if (d.op === 'bid') {
      const n = Number(d.n), need = minBid(s.price, s.top?.n ?? null), mine = s.top?.id === this.id ? s.top.n : 0, hi = priceRange(s.goods)[1];
      if (s.mode !== 'bid') return 'Món này bán giá cố định';
      if (!Number.isInteger(n) || n < Math.min(need, hi)) return `Đặt ít nhất ${need} Linh Thạch`;
      if (n > hi || n <= (s.top?.n ?? 0)) return `Món này đặt nhiều nhất ${hi} Linh Thạch`;
      if (!mine && this.book.l.filter((x) => x.top?.id === this.id).length >= MARKET.bids) return `Đang dẫn đầu ${MARKET.bids} món rồi`;
      if (h.stones < n - mine) return `Cần ${n - mine} Linh Thạch`;
      if (t.spent + n - mine > MARKET.day) return `Mỗi ngày mua hết nhiều nhất ${MARKET.day} Linh Thạch`;
      h.stones -= n - mine; t.spent += n - mine;
      if (s.top && !mine) await this.send(s.top.id, { stones: s.top.n, say: `Có người trả giá cao hơn cho ${said(s.goods)}, hoàn ${s.top.n} Linh Thạch` });
      s.top = { id: this.id, name: h.name || 'Vô Danh', n }; s.end = Math.max(s.end, now + MARKET.late);
      return null;
    }
    return 'Không có việc này';
  }
  private take(g: Goods): void { if (g.kind === 'mat') this.h.mats[g.mat] = Math.min(9999, this.h.mats[g.mat] + g.n); else this.h.bag.push({ ...g.item, id: this.h.nextId++ }); }
}
