import { REALMS } from '../core/balance';
import type { Hero } from '../core/hero';
import { itemMods, itemName, MATS, MAT_IDS, modLines, SLOTS, SLOT_IDS, TIERS, type Item, type MatId } from '../core/items';
import { goodsName, MARKET, minBid, payout, priceRange, type Goods, type MarketOp, type MarketView, type Mode, type Offer, type Shelf } from '../core/market';
import { SLOT_ICONS } from './icons';
import { span } from './RankPanel';

export interface MarketPort { on(): boolean; now(): number; me(): Hero | null; market(op: MarketOp): Promise<{ market?: MarketView } | string>; account(): void; coin(): void }
type Tab = 'buy' | 'sell' | 'mine';
const TABS: [Tab, string][] = [['buy', 'Đang rao'], ['sell', 'Rao hàng'], ['mine', 'Sạp của tôi']];
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const name = (g: Goods): string => goodsName(g, itemName), css = (g: Goods): string => (g.kind === 'mat' ? MATS[g.mat].css : TIERS[g.item.tier].css);

/** Vạn Bảo Lâu. Tên người bán luôn đặt bằng textContent. */
export class MarketPanel {
  readonly root = el('section', 'screen veil hidden ranked market');
  private port: MarketPort | null = null;
  private data: MarketView | null = null;
  private tab: Tab = 'buy';
  private shelf: Shelf = 'all';
  private busy = false;
  private picked: number | MatId | null = null;
  private open1 = -1;
  private count = 20;
  private price = 0;
  private mode: Mode = 'fix';
  private readonly note = el('p', 'note');
  constructor() { this.note.setAttribute('role', 'status'); }
  use(port: MarketPort): void { this.port = port; }
  get ready(): boolean { return this.port !== null; }
  open(): void { if (!this.port) return; this.tell(''); this.picked = null; this.open1 = -1; this.root.classList.remove('hidden'); this.draw(); if (this.port.on()) void this.run({ op: 'view', shelf: this.at() }); }
  hide(): void { this.root.classList.add('hidden'); }
  private at(): Shelf { return this.tab === 'mine' ? 'mine' : this.shelf; }

  private tell(text: string, bad = false): void { this.note.textContent = text; this.note.classList.toggle('bad', bad && text !== ''); }
  private btn(text: string, run: () => void, cls = 'btn'): HTMLButtonElement { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', run); return b; }
  private async run(op: MarketOp, done = ''): Promise<boolean> {
    if (!this.port || this.busy) return false;
    this.busy = true; this.root.classList.add('busy'); if (op.op !== 'view') this.tell('Đang gửi…');
    const r = await this.port.market({ ...op, shelf: this.at() } as MarketOp);
    this.busy = false; this.root.classList.remove('busy');
    const bad = typeof r === 'string';
    if (bad) this.tell(r, true); else { if (r.market) this.data = r.market; if (op.op !== 'view') { this.tell(done); this.port.coin(); this.picked = null; } }
    // Món vừa bị mua mất thì kệ đang xem đã cũ
    if (bad && op.op !== 'view') { const v = await this.port.market({ op: 'view', shelf: this.at() }); if (typeof v !== 'string' && v.market) this.data = v.market; }
    if (!this.root.classList.contains('hidden')) this.draw();
    return !bad;
  }
  private draw(): void {
    const port = this.port, me = port?.me() ?? null, p = el('div', 'panel duel ties'), head = el('header'), tabs = el('nav', 'tabs'), body = el('div', 'body'), d = this.data;
    if (!port) return;
    head.append(el('h2', '', 'Vạn Bảo Lâu'), this.btn('Đóng', () => this.hide(), 'btn quiet'));
    for (const [id, text] of TABS) { const b = this.btn(text, () => { this.tab = id; this.open1 = -1; this.tell(''); this.draw(); if (id !== 'sell') void this.run({ op: 'view', shelf: this.at() }); }, ''); b.setAttribute('aria-pressed', String(this.tab === id)); tabs.append(b); }
    if (!me || !port.on()) body.append(el('p', 'lead', me ? 'Buôn bán cần Sổ Tu Sĩ, vì hàng và đá do máy chủ giữ. Mở sổ miễn phí, không cần đăng ký.' : 'Hãy lập nhân vật trước.'), ...(me ? [this.btn('Mở Sổ Tu Sĩ', () => port.account(), 'btn go')] : []));
    else if (this.tab === 'sell') this.drawSell(body, me);
    else if (!d) body.append(el('p', 'lead', this.busy ? 'Đang mở cửa lâu…' : 'Chưa đọc được sạp hàng.'), ...(this.busy ? [] : [this.btn('Thử lại', () => void this.run({ op: 'view', shelf: this.at() }))]));
    else this.drawList(body, d, me);
    p.append(head, tabs, body, this.note);
    this.root.replaceChildren(p);
  }
  private icon(g: Goods): HTMLElement { const i = el('span', 'gem'); i.style.setProperty('--t', css(g)); if (g.kind === 'item') i.innerHTML = `${SLOT_ICONS[g.item.slot]}${g.item.plus ? `<sup>+${g.item.plus}</sup>` : ''}`; else i.append(el('b', '', String(g.n))); return i; }
  private drawList(body: HTMLElement, d: MarketView, me: Hero): void {
    if (this.tab === 'buy') {
      const f = el('nav', 'seg'), all: [Shelf, string][] = [['all', 'Tất cả'], ...SLOT_IDS.map((s): [Shelf, string] => [s, SLOTS[s].name]), ['mat', 'Nguyên liệu']];
      for (const [id, text] of all) { const b = this.btn(text, () => { this.shelf = id; this.open1 = -1; this.draw(); void this.run({ op: 'view', shelf: id }); }, ''); b.setAttribute('aria-pressed', String(this.shelf === id)); f.append(b); }
      body.append(f, el('p', 'lead dim', `Bạn có ${me.stones} Linh Thạch. Hôm nay đã mua ${d.spent}/${MARKET.day}.`));
    } else body.append(el('p', 'lead', `Đang rao ${d.stalls}/${MARKET.stalls} món. Hôm nay đã bán ${d.sold}/${MARKET.day}. Bán được thì mất ${MARKET.fee * 100}% phí, đá về ở lần đồng bộ kế tiếp.`));
    const ul = el('ul', 'folk stalls');
    for (const o of d.list) ul.append(this.stall(o, me));
    body.append(d.list.length ? ul : el('p', 'lead', this.tab === 'mine' ? 'Bạn chưa rao hay đặt giá món nào.' : 'Kệ này đang trống. Rao thử một món xem sao.'));
  }
  private stall(o: Offer, me: Hero): HTMLElement {
    const li = el('li', o.lead ? 'lead1' : ''), t = el('div', 'what'), n = el('b', '', name(o.goods)), now = this.port?.now() ?? Date.now(), show = this.open1 === o.id, g = o.goods, high = g.kind === 'item' && g.item.lv > me.realm, acts = el('div', 'acts');
    n.style.color = css(g);
    t.append(n, el('small', '', `${g.kind === 'item' ? `${TIERS[g.item.tier].name}, ${REALMS[g.item.lv].name} kỳ. ` : ''}${o.mine ? 'Hàng của bạn' : o.by}, còn ${span(o.end - now)}`));
    if (g.kind === 'item') { const look = this.btn(show ? 'Gấp lại' : 'Xem kỹ', () => { this.open1 = show ? -1 : o.id; this.draw(); }, 'btn quiet'); acts.append(look); }
    if (o.mine) { const b = this.btn('Rút về', () => void this.run({ op: 'pull', no: o.id }, `Đã rút ${name(g)}`)); b.disabled = o.top !== null; acts.append(b); }
    else if (o.mode === 'fix') { const b = this.btn(high ? `Cần ${REALMS[(g as { item: Item }).item.lv].name}` : `Mua, ${o.price}`, () => void this.run({ op: 'buy', no: o.id, price: o.price }, `Đã mua ${name(g)}`), 'btn go'); b.disabled = high || me.stones < o.price; acts.append(b); }
    else { const need = Math.min(minBid(o.price, o.top), priceRange(g)[1]), b = this.btn(high ? `Cần ${REALMS[(g as { item: Item }).item.lv].name}` : o.lead ? 'Đang dẫn đầu' : `Đặt ${need}`, () => void this.run({ op: 'bid', no: o.id, n: need }, `Đã đặt ${need} Linh Thạch`), 'btn go'); b.disabled = high || o.lead || me.stones < need; acts.append(b); }
    li.append(this.icon(g), t, el('span', 'score', o.mode === 'bid' ? o.top === null ? `Khởi điểm ${o.price}` : `Đang ${o.top}` : `${o.price}`), acts);
    if (show && g.kind === 'item') { const w = me.worn[g.item.slot], two = el('div', 'versus'), side = (h: string, i: Item): HTMLElement => { const x = el('div'), l = el('ul'); x.append(el('small', '', h)); for (const line of modLines(itemMods(i))) l.append(el('li', '', line)); x.append(l); return x; }; two.append(side('Món này', g.item)); if (w) two.append(side(`Đang mặc: ${itemName(w)}`, w)); li.append(two); }
    return li;
  }
  private drawSell(body: HTMLElement, me: Hero): void {
    const left = el('div', 'half'), right = el('div', 'half'), grid = el('div', 'grid'), mats = el('div', 'grid');
    for (const i of me.bag) { const b = this.btn('', () => { this.picked = i.id; this.price = 0; this.tell(''); this.draw(); }, `cell${this.picked === i.id ? ' sel' : ''}`); b.append(this.icon({ kind: 'item', item: i })); b.setAttribute('aria-label', itemName(i)); b.title = itemName(i); grid.append(b); }
    for (const k of MAT_IDS) { const b = this.btn('', () => { this.picked = k; this.price = 0; this.tell(''); this.draw(); }, `cell${this.picked === k ? ' sel' : ''}`); b.append(this.icon({ kind: 'mat', mat: k, n: me.mats[k] })); b.setAttribute('aria-label', MATS[k].name); b.title = MATS[k].name; b.disabled = me.mats[k] < MARKET.matMin; mats.append(b); }
    left.append(el('h3', '', 'Trong túi'), me.bag.length ? grid : el('p', 'lead dim', 'Túi đang trống. Đồ đang mặc phải tháo ra mới rao được.'), el('h3', '', 'Nguyên liệu'), mats);
    const it = me.bag.find((i) => i.id === this.picked), mat = MAT_IDS.find((m) => m === this.picked), most = mat ? Math.min(MARKET.matMax, me.mats[mat]) : 0, n = Math.max(MARKET.matMin, Math.min(most, this.count)), g: Goods | null = it ? { kind: 'item', item: it } : mat ? { kind: 'mat', mat, n } : null;
    if (!g) right.append(el('p', 'lead', 'Chọn một món ở bên trái để rao.'), el('p', 'lead dim', `Rao giá cố định trong ${MARKET.fixed / 3600_000} giờ, hoặc đấu giá trong ${MARKET.auction / 3600_000} giờ. Mỗi người ${MARKET.stalls} sạp.`));
    else {
      const [lo, hi] = priceRange(g), h = el('h3', '', name(g)); h.style.color = css(g);
      if (!this.price || this.price < lo || this.price > hi) this.price = Math.round(lo + (hi - lo) * 0.3);
      right.append(h);
      const back = el('p', 'twist'), say = (): void => { back.textContent = `Bán được thì nhận ${payout(this.price)} Linh Thạch sau phí.`; };
      const slide = (text: string, min: number, max: number, v: number, set: (v: number) => void): HTMLElement => { const l = el('label', 'slide'), i = el('input'), o = el('output', '', String(v)); i.type = 'range'; i.min = String(min); i.max = String(max); i.value = String(v); i.setAttribute('aria-label', text); i.addEventListener('input', () => { o.textContent = i.value; set(Number(i.value)); }); l.append(el('span', '', text), i, o); return l; };
      if (g.kind === 'item') { const ul = el('ul', 'lines'); for (const l of modLines(itemMods(g.item))) ul.append(el('li', '', l)); right.append(ul); }
      else { const s = slide('Số lượng', MARKET.matMin, Math.max(MARKET.matMin, most), n, (v) => { this.count = v; }); s.querySelector('input')?.addEventListener('change', () => { this.price = 0; this.draw(); }); right.append(s); }
      const modes = el('nav', 'seg'); for (const [id, text] of [['fix', 'Giá cố định'], ['bid', 'Đấu giá']] as [Mode, string][]) { const b = this.btn(text, () => { this.mode = id; this.draw(); }, ''); b.setAttribute('aria-pressed', String(this.mode === id)); modes.append(b); }
      say();
      right.append(modes, slide(this.mode === 'fix' ? 'Giá bán' : 'Giá khởi điểm', lo, hi, this.price, (v) => { this.price = v; say(); }), back,
        this.btn('Rao lên sạp', () => void this.run({ op: 'sell', price: this.price, mode: this.mode, ...(g.kind === 'item' ? { item: g.item.id } : { mat: g.mat, n: g.n }) }, `Đã rao ${name(g)}`), 'btn go'));
    }
    body.classList.add('two'); body.append(left, right);
  }
}
