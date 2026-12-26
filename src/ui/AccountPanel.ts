import { googleWhy, prepareGoogle, type SignIn } from '../net/google';

/** Bảng tài khoản: lập sổ trên máy chủ, lấy mã chuyển máy, nhập mã, hoặc chơi ngoại tuyến. */
export interface AccountPort { state(): { on: boolean; offline: boolean; live: 'none' | 'live' | 'waiting' | 'lost'; pending: number; save: boolean }; create(): Promise<string | null>; code(): Promise<string | null>; claim(code: string, /** code là vé đăng nhập Google. */ google?: boolean): Promise<string | null>; google(): boolean; bind(token: string | null): Promise<string | null>; refresh(): Promise<void>; offline(on: boolean): void; closed(): void }
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
export class AccountPanel {
  readonly root = el('section', 'screen veil hidden account');
  constructor(private readonly port: AccountPort) {}
  get on(): boolean { return this.port.state().on; }
  private signIn: SignIn | null = null;
  open(): void {
    this.root.classList.remove('hidden'); this.draw();
    const again = (): void => { if (!this.root.classList.contains('hidden') && !this.root.querySelector<HTMLInputElement>('#acc-code')?.value) this.draw(this.root.querySelector('.note')?.textContent ?? ''); };
    if (!this.signIn) void prepareGoogle().then((f) => { this.signIn = f; if (f) again(); }, () => {});
    if (this.on) { const was = this.port.google(); void this.port.refresh().then(() => { if (this.port.google() !== was) again(); }); }
  }
  close(): boolean { if (this.root.classList.contains('hidden')) return false; this.root.classList.add('hidden'); this.port.closed(); return true; }
  private draw(note = ''): void {
    const s = this.port.state(), p = el('div', 'panel duel'), msg = el('p', 'note', note), say = (t: string): void => { msg.textContent = t; };
    const btn = (t: string, run: (b: HTMLButtonElement) => void, cls = 'btn'): HTMLButtonElement => { const b = el('button', cls, t); b.type = 'button'; b.addEventListener('click', () => run(b)); return b; };
    p.append(el('h2', '', 'Sổ Tu Sĩ'));
    if (s.on) {
      p.append(el('p', 'lead', s.live === 'lost' ? 'Máy chủ không nhận ra sổ này nữa. Bạn vẫn chơi được ngoại tuyến, hoặc nhập mã để mở lại.' : `Nhân vật được giữ trên máy chủ${s.live === 'live' ? ', mọi thứ đã lưu.' : `, đang chờ mạng${s.pending ? ` (${s.pending} việc chưa gửi)` : ''}.`}`));
      const out = el('p', 'code'), b = btn('Lấy mã chuyển máy', async (x) => { x.disabled = true; say('Đang lấy mã…'); const c = await this.port.code(); x.disabled = false; if (!c) { say('Chưa nối được máy chủ, thử lại sau.'); return; } out.textContent = `${c.slice(0, 4)} ${c.slice(4)}`; say('Nhập mã này ở máy kia trong 10 phút. Ai có mã đều mở được nhân vật, đừng gửi cho người lạ.'); });
      p.append(b, out);
    } else if (!s.offline) {
      p.append(el('p', 'lead', s.save ? 'Đưa nhân vật lên máy chủ để đổi máy vẫn còn và tu luyện cả khi thoát game. Cảnh giới, tu luyện và chiêu thức được giữ nguyên; Linh Thạch giữ tối đa 5000; trang bị, nguyên liệu, linh thú, pháp bảo, động phủ, tiên ma đạo, trọng chiêu và nhiệm vụ bắt đầu lại từ đầu.' : 'Bắt đầu hành trình mới là có sổ ngay, không cần đăng ký.'));
      if (s.save) p.append(btn('Lập sổ từ nhân vật này', async (x) => { x.disabled = true; say('Đang lập sổ…'); const e = await this.port.create(); if (e) { x.disabled = false; say(e); } else this.draw('Đã lập sổ trên máy chủ.'); }));
    } else p.append(el('p', 'lead', 'Đang chơi ngoại tuyến: nhân vật chỉ nằm trong trình duyệt này.'));
    const field = el('div', 'field', '<label for="acc-code">Mã chuyển</label>'), input = el('input');
    input.id = 'acc-code'; input.maxLength = 12; input.autocomplete = 'off'; input.placeholder = 'ví dụ: K7QM 2XPA';
    let armed = false;
    const go = btn('Mở nhân vật', async (x) => {
      if (!input.value.trim()) { input.focus(); return; }
      if (s.save && !armed) { armed = true; x.textContent = 'Thay nhân vật trên máy này?'; return; }
      x.disabled = true; say('Đang mở sổ…'); const e = await this.port.claim(input.value); x.disabled = false; if (e) { armed = false; x.textContent = 'Mở nhân vật'; say(e); } else this.draw('Đã mở nhân vật từ máy chủ.');
    });
    field.append(input, go);
    if (this.signIn) p.append(this.google(this.signIn, s, say, btn));
    p.append(field, msg, btn(s.offline ? 'Dùng sổ trên máy chủ' : 'Chơi ngoại tuyến', () => { this.port.offline(!s.offline); this.draw(); }, 'btn quiet'), btn('Quay lại', () => this.close()));
    this.root.replaceChildren(p);
  }
  /** Gắn Google để không bao giờ mất nhân vật, hoặc mở nhân vật đã gắn. */
  private google(signIn: SignIn, s: ReturnType<AccountPort['state']>, say: (t: string) => void, btn: (t: string, run: (b: HTMLButtonElement) => void, cls?: string) => HTMLButtonElement): HTMLElement {
    const box = el('div', 'google'), ticket = async (x: HTMLButtonElement, use: (t: string) => Promise<string | null>, done: string): Promise<void> => {
      x.disabled = true; say('Đang chờ Google…');
      let t = ''; try { t = await signIn(); } catch (e) { x.disabled = false; say(googleWhy(e)); return; }
      const why = await use(t); x.disabled = false;
      if (why) say(why); else this.draw(done);
    };
    let armed = '';
    /** Nhấn hai lần mới làm. */
    const sure = (key: string, x: HTMLButtonElement, text: string): boolean => { if (armed === key) return true; armed = key; x.textContent = text; return false; };
    if (s.on && this.port.google()) { box.append(el('p', '', 'Đã gắn tài khoản Google. Máy nào đăng nhập tài khoản đó cũng mở lại được nhân vật này.'), btn('Gỡ Google', async (x) => { if (!sure('off', x, 'Gỡ thật?')) return; x.disabled = true; const e = await this.port.bind(null); if (e) { x.disabled = false; say(e); } else this.draw('Đã gỡ tài khoản Google.'); }, 'btn quiet')); return box; }
    if (s.on) box.append(btn('Gắn tài khoản Google', (x) => void ticket(x, (t) => this.port.bind(t), 'Đã gắn tài khoản Google.')));
    box.append(btn('Mở nhân vật bằng Google', (x) => { if (s.save && !sure('open', x, 'Thay nhân vật trên máy này?')) return; void ticket(x, (t) => this.port.claim(t, true), 'Đã mở nhân vật từ máy chủ.'); }), el('small', '', 'Máy chủ chỉ giữ một dấu nhận dạng, không giữ email hay tên của bạn.'));
    return box;
  }
}
