import { CAVES, topGrade } from '../core/cave';
import { REALMS } from '../core/balance';
import type { Hero } from '../core/hero';
import { artCost, fondOf, FOND, isHeroId, MASTER, MATE, ROLES, SECT, SECT_ARTS, SECT_ART_IDS, type Ask, type AskKind, type Folk, type Line, type Member, type SectArtId, type Social, type SocOp } from '../core/ties';
import { MATS, MAT_IDS, type MatId } from '../core/items';
import { BEAST, beastLv, beastName, beastNeed, LANDS, WAR, type LandId, type WarOp, type WarView } from '../core/war';
import { blocked } from '../game/Town';
import { cleanChat, REASONS, TOWN } from '../net/town';
import { friends } from './HomePanel';
import { span } from './RankPanel';

export interface SocialPort {
  on(): boolean; id(): string; me(): Hero | null; soc(op: SocOp): Promise<{ soc?: Social; chat?: Line[] } | string>; learn(id: SectArtId): string | null; war(op: WarOp): Promise<{ war?: WarView } | string>; march(l: LandId): Promise<string | null>;
  duo(room: string, g: number): Promise<string | null>; report(who: string, why: number, name: string, say: string): Promise<boolean>; account(): void;
}
type Tab = 'sect' | 'war' | 'mate' | 'teach' | 'asks';
type Side = 'arts' | 'folk' | 'rule';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
/** Lâu không bấm gì thì thôi hỏi tin mới, vì mỗi lần hỏi đều tính vào hạn mức miễn phí của máy chủ. */
const RESTING = 5 * 60_000;
const ago = (t: number): string => { const m = Math.max(0, Math.floor((Date.now() - t) / 60_000)); return m < 5 ? 'vừa ở đây' : m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.floor(m / 60)} giờ trước` : `${Math.floor(m / 1440)} ngày trước`; };
const ASKS: Record<AskKind, (a: Ask) => string> = { sect: (a) => `mời bạn vào ${a.sect?.name ?? 'tông môn'}`, mate: () => 'ngỏ lời kết đạo lữ', pupil: () => 'muốn bái bạn làm sư phụ', master: () => 'muốn nhận bạn làm đồ đệ' };

/** Tông môn, đạo lữ, sư đồ và các lời ngỏ. Mọi chữ của người khác đều đặt bằng textContent. */
export class SocialPanel {
  readonly root = el('section', 'screen veil hidden social');
  private port: SocialPort | null = null;
  private data: Social | null = null;
  private lands: WarView | null = null;
  private tab: Tab = 'sect';
  private side: Side = 'arts';
  private busy = false;
  private timer = 0;
  private touched = 0;
  private grade = 0;
  /** Nút phải nhấn hai lần, nhớ nút đang chờ nhấn lại. */
  private armed = '';
  private readonly note = el('p', 'note');
  private readonly chat = el('ol', 'sectchat');
  private readonly say = el('input');
  constructor() {
    this.note.setAttribute('role', 'status'); this.chat.setAttribute('aria-live', 'polite');
    this.say.maxLength = TOWN.chatMax; this.say.autocomplete = 'off'; this.say.placeholder = 'Nói với đồng môn'; this.say.setAttribute('aria-label', 'Lời nói với đồng môn');
    for (const k of ['pointerdown', 'keydown'] as const) this.root.addEventListener(k, () => { this.touched = performance.now(); });
  }
  use(port: SocialPort): void { this.port = port; }
  get ready(): boolean { return this.port !== null; }
  get shown(): boolean { return !this.root.classList.contains('hidden'); }
  open(tab: Tab = this.tab, why = ''): void {
    if (!this.port) return;
    this.tab = tab; this.armed = ''; this.touched = performance.now(); this.tell(why, true);
    this.root.classList.remove('hidden');
    this.draw();
    if (this.port.on()) void this.run({ op: 'view' }).then(() => { if (this.tab === 'war') void this.scout(); });
    clearInterval(this.timer);
    this.timer = window.setInterval(() => void this.poll(), SECT.poll);
  }
  hide(): void { clearInterval(this.timer); this.say.blur(); this.root.classList.add('hidden'); }

  private tell(text: string, bad = false): void { this.note.textContent = text; this.note.classList.toggle('bad', bad); }
  private async poll(): Promise<void> {
    if (!this.shown || this.busy || document.hidden || this.tab !== 'sect' || !this.data?.sect || performance.now() - this.touched > RESTING) return;
    const r = await this.port?.soc({ op: 'chat' });
    if (r && typeof r !== 'string' && r.chat && this.data?.sect) { this.data.sect.chat = r.chat; this.drawChat(); }
  }
  /** Gửi một việc lên máy chủ. Trả về true nếu làm được. */
  private async run(op: SocOp, done = ''): Promise<boolean> {
    if (!this.port || this.busy) return false;
    this.busy = true; this.root.classList.add('busy');
    if (op.op !== 'view') this.tell('Đang gửi…');
    const r = await this.port.soc(op);
    this.busy = false; this.root.classList.remove('busy');
    if (typeof r === 'string') { this.tell(r, true); if (op.op === 'view') this.draw(); return false; }
    if (r.soc) this.data = r.soc;
    if (r.chat && this.data?.sect) this.data.sect.chat = r.chat;
    if (op.op !== 'view') this.tell(done);
    if (r.soc) this.draw(); else this.drawChat();
    return true;
  }
  private btn(text: string, run: () => void, cls = 'btn'): HTMLButtonElement { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', run); return b; }
  /** Việc không lấy lại được: nhấn lần đầu chỉ đổi chữ. */
  private sure(key: string, text: string, again: string, run: () => void): HTMLButtonElement { const b = this.btn(this.armed === key ? again : text, () => { if (this.armed !== key) { this.armed = key; b.textContent = again; return; } this.armed = ''; run(); }, 'btn quiet'); return b; }

  // ───────────── Vẽ ─────────────
  private draw(): void {
    const port = this.port, me = port?.me() ?? null, p = el('div', 'panel duel ties'), head = el('header'), tabs = el('nav', 'tabs'), d = this.data, body = el('div', 'body');
    if (!port) return;
    const shut = this.btn('Đóng', () => this.hide(), 'btn quiet');
    head.append(el('h2', '', 'Đạo Hữu'), shut);
    if (!port.on() || !me) {
      body.append(el('p', 'lead', 'Tông môn, đạo lữ và sư đồ cần Sổ Tu Sĩ, vì mọi quan hệ được giữ trên máy chủ.'), this.btn('Mở Sổ Tu Sĩ', () => { this.hide(); port.account(); }, 'btn go'));
      p.append(head, body, this.note); this.root.replaceChildren(p); return;
    }
    const names: [Tab, string][] = [['sect', 'Tông môn'], ['war', 'Linh địa'], ['mate', 'Đạo lữ'], ['teach', 'Sư đồ'], ['asks', 'Lời ngỏ']];
    for (const [id, name] of names) { const b = this.btn(name, () => { this.tab = id; this.armed = ''; this.tell(''); this.draw(); if (id === 'war') void this.scout(); }, ''); b.setAttribute('aria-pressed', String(this.tab === id)); const n = id === 'asks' ? d?.asks.length ?? 0 : 0; if (n) b.append(el('sup', '', String(n))); tabs.append(b); }
    if (!d) body.append(el('p', 'lead', this.note.classList.contains('bad') && this.note.textContent ? 'Chưa đọc được sổ quan hệ.' : 'Đang đọc sổ quan hệ…'), this.btn('Thử lại', () => void this.run({ op: 'view' })));
    else if (this.tab === 'sect') { if (d.sect) this.drawSect(body, d.sect, me); else this.drawFind(body, d, me); }
    else if (this.tab === 'war') this.drawWar(body, d, me);
    else if (this.tab === 'mate') this.drawMate(body, d, me);
    else if (this.tab === 'teach') this.drawTeach(body, d, me);
    else this.drawAsks(body, d);
    p.append(head, tabs, body, this.note);
    this.root.replaceChildren(p);
    if (d?.sect && this.tab === 'sect') this.drawChat(true);
  }
  private folk(f: { name: string }, sub: string, ...acts: HTMLElement[]): HTMLElement { const li = el('li'), t = el('div'), a = el('div', 'acts'); t.append(el('b', '', f.name), el('small', '', sub)); a.append(...acts); li.append(t, a); return li; }
  private readonly line = (f: Folk): string => `${REALMS[f.realm]?.name ?? ''}, ${ago(f.last)}`;

  // Chưa có tông môn: tìm hoặc lập
  private drawFind(body: HTMLElement, d: Social, me: Hero): void {
    const left = el('div', 'half'), right = el('div', 'half'), form = el('form', 'field'), q = el('input'), ul = el('ul', 'folk');
    q.maxLength = SECT.nameMax; q.placeholder = 'tên tông môn'; q.autocomplete = 'off'; q.setAttribute('aria-label', 'Tìm tông môn');
    const go = this.btn('Tìm', () => {}); go.type = 'submit'; form.append(q, go);
    form.addEventListener('submit', (e) => { e.preventDefault(); void this.run({ op: 'find', q: q.value.trim() }); });
    for (const s of d.list) { const full = s.n >= SECT.seats(s.lv), b = this.btn(s.asked ? 'Đã xin' : s.open ? 'Vào' : 'Xin vào', () => void this.run({ op: 'join', sect: s.id }, s.open ? `Đã vào ${s.name}` : `Đã xin vào ${s.name}, chờ duyệt`)); b.disabled = full || s.asked === true; ul.append(this.folk(s, `Cấp ${s.lv}, ${s.n}/${SECT.seats(s.lv)} người${full ? ', đã đủ' : ''}`, b)); }
    left.append(el('h3', '', 'Tìm tông môn'), form, d.list.length ? ul : el('p', 'lead', 'Chưa thấy tông môn nào.'));
    const make = el('form', 'field'), name = el('input'), ok = this.btn('Lập', () => {}, 'btn go'); ok.type = 'submit';
    name.maxLength = SECT.nameMax; name.placeholder = 'đặt tên tông môn'; name.autocomplete = 'off'; name.id = 'sect-name'; name.setAttribute('aria-label', 'Tên tông môn mới'); make.append(name, ok);
    make.addEventListener('submit', (e) => { e.preventDefault(); void this.run({ op: 'make', name: name.value.trim() }, 'Khai tông lập phái!'); });
    const able = me.realm >= SECT.realm; ok.disabled = !able || me.stones < SECT.cost;
    right.append(el('h3', '', 'Khai tông lập phái'), el('p', 'lead', able ? `Tốn ${SECT.cost} Linh Thạch, bạn đang có ${me.stones}. Bạn sẽ là Tông chủ.` : `Cần cảnh giới ${REALMS[SECT.realm].name}.`), make,
      el('p', 'lead dim', 'Vào tông môn thì có chat riêng và học được bốn kỹ năng. Cống hiến có từ bí cảnh, việc hằng ngày và góp đá.'));
    body.classList.add('two'); body.append(left, right);
  }
  private drawSect(body: HTMLElement, s: NonNullable<Social['sect']>, me: Hero): void {
    const mine = s.members.find((m) => m.id === this.port?.id()), rank = mine?.role === 'chu' ? 2 : mine?.role === 'lao' ? 1 : 0, left = el('div', 'half'), right = el('div', 'half talk'), need = SECT.lift[s.lv - 1], bar = el('i', 'fund'), fill = el('u'), t = me.ties;
    fill.style.transform = `scaleX(${need ? Math.min(1, s.fund / need).toFixed(3) : 1})`; bar.append(fill);
    left.append(el('h3', '', s.name), el('p', 'lead', `Cấp ${s.lv}, ${s.members.length}/${SECT.seats(s.lv)} người. Bạn là ${ROLES[mine?.role ?? 'de']}.`), bar, el('small', 'dim', need ? `Quỹ ${s.fund}/${need} để lên cấp ${s.lv + 1}` : 'Đã tới cấp cao nhất'));
    if (s.note) left.append(el('p', 'say', s.note));
    const seg = el('nav', 'seg'); for (const [id, name] of [['arts', 'Kỹ năng'], ['folk', 'Thành viên'], ['rule', 'Việc chung']] as [Side, string][]) { const b = this.btn(name, () => { this.side = id; this.armed = ''; this.draw(); }, ''); b.setAttribute('aria-pressed', String(this.side === id)); if (id === 'folk' && s.asks.length) b.append(el('sup', '', String(s.asks.length))); seg.append(b); }
    left.append(seg);
    const ul = el('ul', 'folk');
    if (this.side === 'arts') {
      left.append(el('p', 'lead', `Cống hiến của bạn: ${t.merit}`));
      for (const id of SECT_ART_IDS) { const a = SECT_ARTS[id], n = t.arts[id] ?? 0, max = n >= SECT.maxLv, b = this.btn(max ? 'Viên mãn' : n >= s.lv ? `Cần cấp ${n + 1}` : `Học, ${artCost(n)}`, () => { const why = this.port?.learn(id); this.tell(why ?? `${a.name} lên tầng ${n + 1}`, !!why); this.draw(); }); b.disabled = max || n >= s.lv || t.merit < artCost(n); ul.append(this.folk({ name: `${a.name} ${n}/${SECT.maxLv}` }, a.desc, b)); }
      left.append(ul);
    } else if (this.side === 'folk') {
      for (const a of s.asks) ul.append(this.folk(a, `${REALMS[a.realm]?.name ?? ''}, xin vào`, this.btn('Nhận', () => void this.run({ op: 'let', who: a.id }, `Đã nhận ${a.name}`)), this.btn('Từ chối', () => void this.run({ op: 'bar', who: a.id }, 'Đã từ chối'), 'btn quiet')));
      const order = { chu: 0, lao: 1, de: 2 };
      for (const m of [...s.members].sort((a, b) => order[a.role] - order[b.role] || b.give - a.give)) ul.append(this.folk(m, `${ROLES[m.role]}, ${REALMS[m.realm]?.name ?? ''}, góp ${m.give}, ${ago(m.last)}`, ...(blocked.has(m.id) ? [this.btn('Bỏ chặn', () => { blocked.set(m.id, m.name, false); this.draw(); }, 'btn quiet')] : []), ...this.power(m, rank)));
      left.append(ul);
    } else {
      const give = el('div', 'acts'); for (const n of [100, 200, 500]) { const b = this.btn(`Góp ${n}`, () => void this.run({ op: 'give', n }, `Đã góp ${n} Linh Thạch, thêm ${n / SECT.rate} cống hiến`)); b.disabled = me.stones < n || t.gave + n > SECT.giveDay; give.append(b); }
      left.append(el('p', 'lead', `Góp Linh Thạch vào quỹ. Hôm nay đã góp ${t.gave}/${SECT.giveDay}, bạn đang có ${me.stones}.`), give);
      if (rank === 2) {
        const lift = this.btn(need ? `Lên cấp ${s.lv + 1}` : 'Cấp cao nhất', () => void this.run({ op: 'lift' }, 'Tông môn lên cấp!'), 'btn go'); lift.disabled = !need || s.fund < need;
        const form = el('form', 'field'), text = el('input'), ok = this.btn('Ghi', () => {}); ok.type = 'submit'; text.maxLength = TOWN.chatMax; text.value = s.note; text.placeholder = 'lời dặn đồng môn'; text.setAttribute('aria-label', 'Lời dặn đồng môn'); form.append(text, ok); form.addEventListener('submit', (e) => { e.preventDefault(); void this.run({ op: 'note', text: text.value }, 'Đã ghi lời dặn'); });
        left.append(lift, this.btn(s.open ? 'Đang mở cửa, đổi sang phải duyệt' : 'Đang phải duyệt, đổi sang mở cửa', () => void this.run({ op: 'open', on: !s.open }, 'Đã đổi')), form);
      }
      const last = s.members.length === 1;
      left.append(this.sure('leave', last ? 'Giải tán tông môn' : 'Rời tông môn', last ? 'Giải tán hẳn, mất cả quỹ?' : `Rời thật? Chờ ${SECT.wait / 3600_000} giờ mới vào nơi khác`, () => void this.run({ op: 'leave' }, 'Đã rời tông môn')));
      const log = el('ul', 'sectlog'); log.append(...s.log.slice(0, 8).map((l) => el('li', '', l))); left.append(log);
    }
    const form = el('form', 'field'), send = this.btn('Gửi', () => {}); send.type = 'submit'; form.append(this.say, send);
    form.addEventListener('submit', (e) => { e.preventDefault(); const text = this.say.value.trim(); if (!cleanChat(text)) return; void this.run({ op: 'say', text }).then((ok) => { if (ok) this.say.value = ''; }); });
    right.append(this.chat, form);
    body.classList.add('two'); body.append(left, right);
  }
  // ───────────── Linh địa và Thần Thú ─────────────
  private async scout(): Promise<void> { const r = await this.port?.war({ op: 'view' }); if (!r || !this.shown) return; if (typeof r === 'string') this.tell(r, true); else if (r.war) { this.lands = r.war; if (this.tab === 'war') this.draw(); } }
  private async march(l: LandId): Promise<void> {
    if (!this.port || this.busy) return;
    this.busy = true; this.tell('Đang ra trận…');
    const why = await this.port.march(l);
    this.busy = false;
    if (why) this.open('war', why);
  }
  private drawWar(body: HTMLElement, d: Social, me: Hero): void {
    const left = el('div', 'half'), right = el('div', 'half'), w = this.lands, s = d.sect, ul = el('ul', 'folk lands');
    left.append(el('h3', '', 'Năm linh địa'));
    if (!w) left.append(el('p', 'lead', 'Đang dò chiến sự…'));
    else {
      left.append(el('p', 'lead', `Kỳ này khép sau ${span(w.end - Date.now())}. Tông môn nhiều điểm nhất ở một nơi thì giữ nơi đó ${WAR.days} ngày, cả tông môn cùng được ích.`));
      for (const l of w.lands) {
        const f = LANDS[l.id], best = l.top[0], li = this.folk({ name: f.name }, `${f.gift}. ${l.holder ? `${l.holder} đang giữ` : 'Vô chủ'}. ${best ? `Dẫn đầu: ${best.name}, ${best.p} điểm` : 'Chưa ai đánh'}${s && l.mine && !best?.me ? `, mình ${l.mine}` : ''}`, ...(s ? [this.btn('Công phá', () => void this.march(l.id))] : [])), b = li.querySelector('button');
        (li.querySelector('b') as HTMLElement).style.color = f.css; if (b) b.disabled = w.left <= 0 || me.realm < WAR.realm; if (best?.me) li.classList.add('me'); ul.append(li);
      }
      left.append(ul, el('p', 'lead dim', s ? `Hôm nay còn ${w.left}/${WAR.runs} lượt. Mỗi lượt ba phút, một mình giữ ấn. Thắng đấu trường trước người tông môn khác cũng thêm ${WAR.duel} điểm cho nơi bạn vừa đánh. Mỗi tông môn giữ nhiều nhất ${WAR.hold} nơi.` : 'Vào một tông môn để cùng tranh linh địa.'));
    }
    if (!s) right.append(el('h3', '', 'Trấn Tông Thần Thú'), el('p', 'lead', 'Mỗi tông môn nuôi một con kỳ lân. Nó lớn thì ai trong tông môn cũng mạnh lên.'), this.btn('Tìm tông môn', () => { this.tab = 'sect'; this.draw(); }, 'btn go'));
    else {
      const lv = beastLv(s.beast), top = lv >= BEAST.max, a = beastNeed(lv), z = beastNeed(lv + 1), bar = el('i', 'fund'), fill = el('u'), left2 = Math.max(0, BEAST.perDay - s.fedToday), acts = el('div', 'acts feeds'); fill.style.transform = `scaleX(${top ? 1 : ((s.beast - a) / (z - a)).toFixed(3)})`; bar.append(fill);
      right.append(el('h3', '', beastName(lv)), el('p', 'lead', lv ? `Cấp ${lv}. Cả tông môn: sinh lực +${(lv * (BEAST.mods.hp ?? 0) * 100).toFixed(1)}%, công lực +${(lv * (BEAST.mods.attack ?? 0) * 100).toFixed(1)}%.` : 'Còn trong trứng. Cho ăn để ấp nở.'), bar, el('small', 'dim', top ? 'Đã trưởng thành' : `${s.beast}/${z} để lên cấp ${lv + 1}`));
      for (const k of MAT_IDS) { const n = Math.min(10, me.mats[k as MatId]), b = this.btn(`${n || 10} ${MATS[k].name}, +${(n || 10) * BEAST.feed[k]}`, () => void this.run({ op: 'feed', k, n }, 'Thần Thú ăn ngon lành')); b.disabled = !n || top || left2 <= 0; acts.append(b); }
      right.append(acts, el('p', 'lead dim', `Hôm nay bạn còn cho ăn được ${left2} điểm. Cứ ${BEAST.merit} điểm được một cống hiến.`));
    }
    body.classList.add('two'); body.append(left, right);
  }
  /** Việc Tông chủ và Trưởng lão làm được với một người. */
  private power(m: Member, rank: number): HTMLElement[] {
    if (m.id === this.port?.id() || m.role === 'chu' || rank < 1 || (rank < 2 && m.role === 'lao')) return [];
    const out = [this.sure(`kick${m.id}`, 'Mời ra', 'Mời ra thật?', () => void this.run({ op: 'kick', who: m.id }, `${m.name} đã rời tông môn`))];
    if (rank === 2) out.unshift(this.btn(m.role === 'lao' ? 'Hạ chức' : 'Trưởng lão', () => void this.run({ op: 'role', who: m.id, role: m.role === 'lao' ? 'de' : 'lao' }, 'Đã đổi chức vụ'), 'btn quiet'), this.sure(`hand${m.id}`, 'Nhường chức', 'Nhường Tông chủ?', () => void this.run({ op: 'hand', who: m.id }, `${m.name} lên làm Tông chủ`)));
    return out;
  }
  private drawChat(force = false): void {
    const s = this.data?.sect;
    if (!s) return;
    const mine = this.port?.id() ?? '', low = force || this.chat.scrollHeight - this.chat.scrollTop - this.chat.clientHeight < 40, elder = s.members.some((m) => m.id === mine && m.role !== 'de'), l = s.chat.filter((c) => !blocked.has(c.id));
    this.chat.replaceChildren(...(l.length ? l.map((c) => {
      const li = el('li', c.id === mine ? 'me' : ''), who = this.btn(c.name, () => { li.querySelector('.acts')?.remove() ?? li.append(this.chatActs(c, li, mine, elder)); }, 'who');
      li.append(who, el('span', '', c.m)); return li;
    }) : [el('li', 'none', 'Chưa ai nói gì. Chào đồng môn một tiếng đi.')]));
    if (low) this.chat.scrollTop = this.chat.scrollHeight;
  }
  private chatActs(c: Line, li: HTMLElement, mine: string, elder: boolean): HTMLElement {
    const a = el('div', 'acts');
    if (elder || c.id === mine) a.append(this.btn('Xóa lời này', () => void this.run({ op: 'wipe', n: c.n }, 'Đã xóa'), 'btn quiet'));
    if (c.id !== mine) a.append(this.sure(`block${c.id}`, 'Chặn', 'Chặn thật?', () => { blocked.set(c.id, c.name, true); this.drawChat(); this.tell(`Không thấy lời của ${c.name} nữa. Bỏ chặn ở mục Thành viên`); }), this.btn('Báo xấu', () => { a.replaceChildren(...REASONS.map((r, i) => this.btn(r, () => { li.querySelector('.acts')?.remove(); this.tell('Đang gửi…'); void this.port?.report(c.id, i, c.name, c.m).then((ok) => this.tell(ok ? 'Đã ghi nhận.' : 'Chưa gửi được, hoặc bạn đã báo người này rồi.', !ok)); }, 'btn quiet'))); }, 'btn quiet'));
    return a;
  }

  /** Người quen để ngỏ lời: từng đi chung, bằng hữu, hoặc gõ mã nhà. */
  private known(d: Social, k: AskKind, label: string): HTMLElement {
    const box = el('div', 'half'), ul = el('ul', 'folk'), seen = new Set([d.mate?.id, ...d.pupils.map((p) => p.id), d.master?.id, this.port?.id()]), l = [...d.fond, ...friends.list().filter((f) => !d.fond.some((q) => q.id === f.id)).map((f) => ({ ...f, n: 0 }))].filter((f) => !seen.has(f.id));
    const ask = (who: string, name: string): void => void this.run({ op: 'ask', k, who }, `Đã ngỏ lời với ${name}`);
    for (const f of l) ul.append(this.folk(f, `Thân mật ${f.n}`, this.btn(label, () => ask(f.id, f.name))));
    const form = el('form', 'field'), who = el('input'), ok = this.btn(label, () => {}); ok.type = 'submit'; who.maxLength = 20; who.placeholder = 'hoặc gõ mã nhà của họ'; who.autocomplete = 'off'; who.setAttribute('aria-label', 'Mã nhà'); form.append(who, ok);
    form.addEventListener('submit', (e) => { e.preventDefault(); const id = who.value.trim().toLowerCase(); if (isHeroId(id)) ask(id, 'người ấy'); else this.tell('Mã nhà gồm chữ t và 16 ký tự, xem ở mục Động Phủ', true); });
    box.append(el('h3', '', 'Người quen'), l.length ? ul : el('p', 'lead dim', 'Chưa có ai. Gặp người mới ở Tiên Thành, hoặc lập đội đi bí cảnh.'), form);
    return box;
  }
  private drawMate(body: HTMLElement, d: Social, me: Hero): void {
    const left = el('div', 'half'), m = d.mate;
    if (!m) {
      left.append(el('h3', '', 'Kết đạo lữ'), el('p', 'lead', `Cả hai từ ${REALMS[MATE.realm].name} và có ${MATE.need} thân mật. Mỗi lần cùng dẹp một bí cảnh thêm ${MATE.clear}, mỗi ngày nhiều nhất ${MATE.clearsDay} lần.`), el('p', 'lead dim', `Đạo lữ tu luyện nhanh hơn từ ${FOND[0].tu * 100}% tới ${FOND[FOND.length - 1].tu * 100}%, và cùng vào được Song Tu Cảnh.`));
      body.classList.add('two'); body.append(left, this.known(d, 'mate', 'Ngỏ lời')); return;
    }
    const f = fondOf(m.n), next = FOND.find((x) => x.at > m.n), bar = el('i', 'fund love'), fill = el('u'), top = Math.max(1, Math.min(topGrade(me.realm), topGrade(m.realm))), c = CAVES.tinh, right = el('div', 'half');
    fill.style.transform = `scaleX(${next ? ((m.n - f.at) / (next.at - f.at)).toFixed(3) : 1})`; bar.append(fill);
    left.append(el('h3', '', m.name), el('p', 'lead', this.line(m)), bar, el('small', 'dim', next ? `${f.name}, thân mật ${m.n}/${next.at}` : `${f.name}, thân mật ${m.n}`), el('p', 'lead', `Tu vi khi thiền và bế quan +${Math.round(f.tu * 100)}%.`),
      this.sure('part', 'Chia tay', 'Chia tay thật? Thân mật còn một nửa', () => void this.run({ op: 'part', k: 'mate', who: m.id }, 'Đã chia tay')));
    this.grade = Math.min(top, this.grade || top);
    const g = el('div', 'grade'), slide = el('input'), out = el('b', '', `Bậc ${this.grade}`); slide.type = 'range'; slide.min = '1'; slide.max = String(top); slide.value = String(this.grade); slide.setAttribute('aria-label', 'Bậc của Song Tu Cảnh'); slide.addEventListener('input', () => { this.grade = Number(slide.value); out.textContent = `Bậc ${slide.value}`; }); g.append(out, slide);
    const left2 = MATE.duoDay - me.ties.duo * Number(me.ties.day === Math.floor(Date.now() / 86400_000));
    right.append(el('h3', '', c.name), el('p', 'lead', c.desc), el('p', 'twist', c.twist), g,
      this.btn(m.wait ? 'Vào ngay, người ấy đang chờ' : 'Vào và gọi người ấy', () => void this.duo(m.room), 'btn go'),
      el('p', 'lead dim', `Cùng dẹp xong thì mỗi người thêm ${MATE.duoTu * 100}% tu vi cảnh giới và ${MATE.duoFond} thân mật. Hôm nay còn ${Math.max(0, left2)} lượt có thưởng.`));
    body.classList.add('two'); body.append(left, right);
  }
  private async duo(room: string): Promise<void> {
    if (!this.port || this.busy || !(await this.run({ op: 'duo' }, 'Đang mở Song Tu Cảnh…'))) return;
    this.busy = true;
    const why = await this.port.duo(room, this.grade);
    this.busy = false;
    if (why) this.open('mate', why);
  }
  private drawTeach(body: HTMLElement, d: Social, me: Hero): void {
    const left = el('div', 'half'), grown = me.realm >= MASTER.grad, able = me.realm >= MASTER.realm, ul = el('ul', 'folk');
    if (d.master) { const m = d.master; left.append(el('h3', '', `Sư phụ: ${m.name}`), el('p', 'lead', `${this.line(m)}. Tu vi khi thiền và bế quan +${MASTER.tu * 100}%.`), this.sure('master', 'Rời sư môn', 'Rời sư môn thật?', () => void this.run({ op: 'part', k: 'master', who: m.id }, 'Đã rời sư môn'))); }
    else if (!grown) left.append(el('h3', '', 'Bái sư'), el('p', 'lead', `Sư phụ phải từ ${REALMS[MASTER.realm].name} và hơn bạn ${MASTER.above} cảnh giới. Có sư phụ thì tu luyện nhanh hơn ${MASTER.tu * 100}%, tới ${REALMS[MASTER.grad].name} thì xuất sư.`));
    if (able) {
      for (const p of d.pupils) ul.append(this.folk(p, this.line(p), this.sure(`pupil${p.id}`, 'Cho rời', 'Cho rời thật?', () => void this.run({ op: 'part', k: 'pupil', who: p.id }, `${p.name} đã rời sư môn`))));
      left.append(el('h3', '', `Đồ đệ ${d.pupils.length}/${MASTER.pupils}`), ...(d.pupils.length ? [ul] : []), el('p', 'lead dim', `Đồ đệ đột phá thì bạn được Linh Thạch theo cảnh giới, xuất sư được thêm ${MASTER.gradMaster}.${me.ties.raised ? ` Đã có ${me.ties.raised} người xuất sư.` : ''}`));
    }
    left.append(el('p', 'lead dim', `Mỗi ngày lần đầu sư đồ cùng dẹp bí cảnh: đồ đệ thêm ${MASTER.lessonTu * 100}% tu vi cảnh giới, sư phụ được ${MASTER.lessonStones} Linh Thạch.`));
    body.classList.add('two'); body.append(left);
    // Người vừa có thể bái sư vừa có thể thu đồ thì ưu tiên bái sư trước
    if (!grown && !d.master) body.append(this.known(d, 'pupil', 'Bái sư')); else if (able && d.pupils.length < MASTER.pupils) body.append(this.known(d, 'master', 'Thu làm đồ đệ'));
  }
  private drawAsks(body: HTMLElement, d: Social): void {
    const ul = el('ul', 'folk');
    for (const a of d.asks) ul.append(this.folk(a, `${REALMS[a.realm]?.name ?? ''}, ${ASKS[a.k](a)}`, this.btn('Nhận lời', () => void this.run({ op: 'yes', k: a.k, from: a.from }, 'Đã nhận lời'), 'btn go'), this.btn('Để khi khác', () => void this.run({ op: 'no', k: a.k, from: a.from }, 'Đã trả lời'), 'btn quiet'), this.sure(`mute${a.k}${a.from}`, 'Chặn', 'Chặn hẳn người này?', () => { blocked.set(a.from, a.name, true); void this.run({ op: 'no', k: a.k, from: a.from, mute: true }, `Không nhận lời ngỏ của ${a.name} nữa`); })));
    body.append(d.asks.length ? ul : el('p', 'lead', 'Chưa có lời ngỏ nào. Lời mời vào tông môn, bái sư và kết đạo lữ sẽ hiện ở đây, giữ trong bảy ngày.'));
  }
}
