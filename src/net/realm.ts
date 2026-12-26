import { act, type Act, type Hero } from '../core/hero';
import type { Boss, Match, Outcome, RankOp, RankView } from '../core/rank';
import type { MarketOp, MarketView } from '../core/market';
import type { Line, Social, SocOp } from '../core/ties';
import type { WarOp, WarView } from '../core/war';

/** Sổ tu sĩ ở máy chủ. Chơi vẫn chạy ngay trên máy, các việc xếp hàng rồi gửi lên theo lô; mất mạng thì gửi sau. */
/** Địa chỉ máy chủ thật, điền sau khi đưa server/ lên Cloudflare. Để trống thì bản build chơi ngoại tuyến như trước. */
const LIVE = 'https://than-kiem-luc-so-tu-si.truyen-dem-library.workers.dev';
export const REALM_URL: string = import.meta.env.DEV ? '/so' : LIVE;
const KEY = 'than-kiem-luc.so', ALONE = 'than-kiem-luc.mot-minh';
/** Gói miễn phí tính theo số lần gọi mỗi ngày của cả tài khoản, nên gom việc 20 giây một lần, không có việc thì mỗi phút hỏi một lần. */
const EVERY = 20_000, IDLE = 60_000, MAX_QUEUE = 4000, LOT = 200;
interface Entry { n: number; at: number; a: Act }
interface Book { id: string; key: string; n: number; queue: Entry[]; /** Việc cuối đã từng gửi đi, từ đó về trước không được gộp thêm. */ sent?: number }
export interface Home { id: string; name: string; realm: number; rooms: Hero['rooms']; plots: Hero['plots']; pet: Hero['pet']; pets: Hero['pets']; extra: string }
export type State = 'none' | 'live' | 'waiting' | 'lost';

export class Ledger {
  private book: Book | null;
  private timer = 0;
  private busy = false;
  private skew = 0;
  /** Việc làm trong lúc đang mở sổ mới, gửi ngay khi có sổ. */
  private early: { at: number; a: Act }[] | null = null;
  private wait = EVERY;
  state: State = 'none';
  /** Sổ máy chủ khác sổ trên máy: nhận theo máy chủ. */
  onHero: (h: Hero, news: string[]) => void = () => {};
  onState: () => void = () => {};
  extra: () => { extra: string; name: string; path: string | null } = () => ({ extra: '', name: '', path: null });

  constructor(private readonly store: Storage | null, private readonly url = REALM_URL) {
    this.book = null;
    try { const b = JSON.parse(store?.getItem(KEY) ?? 'null') as Book | null; if (b && typeof b.id === 'string' && typeof b.key === 'string' && Array.isArray(b.queue)) this.book = b; } catch { /* sổ hỏng coi như chưa có */ }
    if (this.book && url) this.state = 'waiting';
  }
  /** Người chơi chọn chơi ngoại tuyến. */
  get offline(): boolean { try { return this.store?.getItem(ALONE) === '1'; } catch { return false; } }
  set offline(v: boolean) { try { if (v) this.store?.setItem(ALONE, '1'); else this.store?.removeItem(ALONE); } catch { /* bị chặn */ } this.onState(); }
  get on(): boolean { return this.url !== '' && this.book !== null && !this.offline; }
  get available(): boolean { return this.url !== ''; }
  get id(): string { return this.book?.id ?? ''; }
  get pending(): number { return this.book?.queue.length ?? 0; }
  readonly now = (): number => Date.now() + this.skew;
  keep(): void { try { if (this.book) this.store?.setItem(KEY, JSON.stringify(this.book)); } catch { /* bộ nhớ đầy */ } }
  private set(s: State): void { if (this.state !== s) { this.state = s; this.onState(); } }

  private async call(path: string, body: Record<string, unknown>): Promise<{ status: number; body: Record<string, unknown> }> {
    const r = await fetch(this.url + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(12_000) });
    const d = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (typeof d.now === 'number') this.skew = d.now - Date.now();
    return { status: r.status, body: d };
  }
  private open(d: Record<string, unknown>): Hero { this.google = d.google === true; this.book = { id: String(d.id), key: String(d.key), n: Number(d.n) || 0, queue: [] }; this.keep(); this.set('live'); return d.hero as Hero; }
  /** Mở sổ mới từ bản lưu đang có. Trả null nếu chưa nối được. */
  async create(save: unknown): Promise<Hero | null> {
    this.early = [];
    try {
      const r = await this.call('/new', { save, extra: this.extra().extra });
      if (r.status !== 200) return null;
      const h = this.open(r.body), early = this.early;
      this.early = null;
      for (const e of early) { act(h, e.a, e.at); this.push(e.a, e.at); }
      return h;
    } catch { return null; } finally { this.early = null; }
  }
  async code(): Promise<string | null> { if (!this.book) return null; await this.flush(); try { const r = await this.call('/code', this.who()); return r.status === 200 ? String(r.body.code) : null; } catch { return null; } }
  async claim(code: string): Promise<{ hero: Hero; extra: string } | string> { try { const r = await this.call('/claim', { code }); return r.status === 200 ? { hero: this.open(r.body), extra: String(r.body.extra ?? '') } : String(r.body.why ?? 'Không nối được'); } catch { return 'Không nối được máy chủ'; } }
  /** Nhân vật này đã gắn tài khoản Google chưa. */
  google = false;
  /** token null: gỡ. Trả null nếu xong, hoặc lý do. */
  async bind(token: string | null): Promise<string | null> { if (!this.book) return 'Chưa có Sổ Tu Sĩ'; try { const r = await this.call('/google', { ...this.who(), ...(token ? { token } : { off: true }) }); if (r.status === 200) { this.google = r.body.google === true; return null; } return String(r.body.why ?? 'Không nối được'); } catch { return 'Không nối được máy chủ'; } }
  async enter(token: string): Promise<{ hero: Hero; extra: string } | string> { try { const r = await this.call('/enter', { token }); if (r.status !== 200) return String(r.body.why ?? 'Không nối được'); this.google = true; return { hero: this.open(r.body), extra: String(r.body.extra ?? '') }; } catch { return 'Không nối được máy chủ'; } }
  async visit(who: string): Promise<Home | string> { try { const r = await this.call('/visit', { ...this.who(), who }); return r.status === 200 ? (r.body.home as Home) : String(r.body.why ?? ''); } catch { return 'Không nối được máy chủ'; } }
  async steal(who: string, i: number): Promise<{ caught: boolean; home?: Home } | string> {
    await this.flush();
    try { const r = await this.call('/steal', { ...this.who(), who, i }); if (r.status !== 200) return String(r.body.why ?? ''); if (!this.pending) this.onHero(r.body.hero as Hero, []); return { caught: r.body.caught === true, home: r.body.home as Home | undefined }; } catch { return 'Không nối được máy chủ'; }
  }
  /** Số lời ngỏ đang chờ mình trả lời. */
  asks = 0;
  onAsks: () => void = () => {};
  private count(n: unknown): void { const k = typeof n === 'number' ? n : 0; if (k !== this.asks) { this.asks = k; this.onAsks(); } }
  /** Tông môn, đạo lữ, sư đồ. */
  async social(op: SocOp): Promise<{ soc?: Social; chat?: Line[] } | string> {
    const r = await this.ask('/soc', { ...op }, op.op === 'chat' || op.op === 'say' || op.op === 'wipe');
    if (typeof r === 'string') return r;
    const soc = r.soc as Social | undefined;
    if (soc) this.count(soc.asks.length);
    return { soc, chat: r.chat as Line[] | undefined };
  }
  /** Đấu trường, Thiên Yêu, bảng xếp hạng. */
  rank(op: RankOp): Promise<{ rank?: RankView; match?: Match; wait?: number; out?: Outcome; boss?: Boss } | string> { return this.ask('/rank', { ...op }, op.op !== 'view' && op.op !== 'raid'); }
  /** Vạn Bảo Lâu. */
  market(op: MarketOp): Promise<{ market?: MarketView } | string> { return this.ask('/market', { ...op }, false); }
  /** Bang chiến. */
  war(op: WarOp): Promise<{ war?: WarView } | string> { return this.ask('/war', { ...op }, op.op === 'hit'); }
  /** Việc phải có mạng, làm xong ngay chứ không xếp hàng. Trả về chữ là lý do không làm được. quick: không cần đẩy hàng chờ lên trước. */
  private async ask(path: string, op: Record<string, unknown>, quick: boolean): Promise<Record<string, unknown> | string> {
    if (!this.on || this.state === 'lost') return 'Cần Sổ Tu Sĩ, mở ở màn hình chính';
    // Nhiều việc cùng chờ: ai thấy rảnh thì giữ chỗ ngay, giữa lúc thấy và lúc giữ không được có khoảng chờ nào
    const t0 = performance.now(), late = (): boolean => performance.now() - t0 > 14_000, nap = (): Promise<void> => new Promise((ok) => setTimeout(ok, 50));
    while (this.busy && !late()) await nap();
    // Cống hiến và đá vừa kiếm phải lên máy chủ trước thì mới tiêu được
    if (!quick && this.pending) { await this.flush(); while (this.busy && !late()) await nap(); }
    if (this.busy) return 'Máy chủ đang bận, thử lại sau';
    this.busy = true;
    try {
      const r = await this.call(path, { ...this.who(), ...op });
      if (r.status === 401) { this.set('lost'); return 'Máy chủ không nhận ra sổ này nữa'; }
      if (r.status !== 200) return String(r.body.why ?? 'Không nối được máy chủ');
      const h = r.body.hero as Hero | undefined;
      if (h) { for (const e of this.book?.queue ?? []) act(h, e.a, e.at); this.onHero(h, []); }
      return r.body;
    } catch { return 'Không nối được máy chủ'; } finally { this.busy = false; }
  }
  private who(): { id: string; key: string } { return { id: this.book?.id ?? '', key: this.book?.key ?? '' }; }

  push(a: Act, at: number): void {
    const b = this.book;
    if (this.early) { this.early.push({ at, a }); return; }
    if (!b || !this.on) return;
    const last = b.queue[b.queue.length - 1];
    // Gộp các lần nhặt đá liền nhau để hàng chờ không phình
    if (a.t === 'got' && last?.a.t === 'got' && last.n > (b.sent ?? 0)) { last.a = { t: 'got', n: last.a.n + a.n }; last.at = at; }
    else b.queue.push({ n: ++b.n, at, a });
    if (b.queue.length > MAX_QUEUE) b.queue.splice(0, b.queue.length - MAX_QUEUE);
  }
  /** Gọi mỗi khung hình. */
  /** Treo máy thì gửi thưa ba lần, để người treo cả ngày không ăn hết hạn mức chung. */ calm = false;
  tick(dt: number): void { if (!this.on || this.state === 'lost' || (this.timer += dt * 1000) < (this.calm ? 3 : 1) * (this.state === 'live' && !this.pending ? IDLE : this.wait)) return; this.timer = 0; void this.flush(); }
  async flush(): Promise<void> {
    const b = this.book;
    if (!b || !this.on || this.busy || this.state === 'lost') return;
    this.busy = true;
    try {
      const lot = b.queue.slice(0, LOT);
      if (lot.length) b.sent = lot[lot.length - 1].n;
      const r = await this.call('/sync', { ...this.who(), acts: lot, ...this.extra() });
      if (r.status === 401) { this.set('lost'); return; }
      if (r.status !== 200) throw new Error(String(r.status));
      const done = Number(r.body.n);
      b.queue = b.queue.filter((e) => e.n > done);
      this.wait = EVERY; this.keep(); this.set('live');
      // Còn việc chưa gửi thì áp nốt lên sổ máy chủ rồi mới nhận
      const h = r.body.hero as Hero;
      for (const e of b.queue) act(h, e.a, e.at);
      this.count(r.body.asks); this.google = r.body.google === true;
      this.onHero(h, (r.body.news as string[] | undefined) ?? []);
    } catch { this.wait = Math.min(60_000, this.wait * 2); this.keep(); this.set('waiting'); }
    finally { this.busy = false; }
  }
  /** Bỏ sổ trên máy này, quay về chơi ngoại tuyến. Sổ ở máy chủ vẫn còn. */
  forget(): void { this.book = null; try { const old = this.store?.getItem(KEY); if (old) this.store?.setItem(`${KEY}.cu`, old); this.store?.removeItem(KEY); } catch { /* bị chặn */ } this.set('none'); }
}
