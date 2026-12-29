import { LOOKS } from '../core/rank';
import * as THREE from 'three';
import { ELEMENT_INFO, REALMS, UPGRADE_IDS } from '../core/balance';
import { buildMods, ODD_ROOTS, PATHS, rootName, TALENTS } from '../core/build';
import { TOUCH } from '../engine/device';
import { blocked, Town, type Soul } from '../game/Town';
import { forCave, QUICK, REASONS, TOWN } from '../net/town';
import type { Hero } from '../core/hero';
import { MATE, teachBlock, type AskKind } from '../core/ties';
import { friends } from './HomePanel';
import { HEROES } from '../core/heroes';
import { CALL_RULES, ruleOfRoom, ruleText, type Rule } from '../core/bout';
import { readFighter } from '../entities/fighter';
import { portrait } from './portraits';
import { radarSvg } from './radar';

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
/** Lên võ đài bằng ai: tên lấy từ danh sách nhân vật, không phải chữ người khác gõ. */
const lineup = (): string => { const i = readFighter(); return `Bạn ra sân bằng ${i === null ? 'nhân vật chính' : HEROES[i].name}`; };
export interface TownCallbacks { say(text: string): Promise<string | null>; invite(s: Soul, cave?: boolean, law?: Rule): void; visit(who: string): void; answer(s: Soul, yes: boolean, room: string): void; report(s: Soul, why: number): Promise<boolean>; /** Dấu việc trên đầu trưởng lão. */ mark(name: string): string; /** Nhân vật của mình, null nếu chưa có sổ tu sĩ. */ me(): Hero | null; ask(who: string, k: AskKind): Promise<string | null>; opened(): void; closed(): void; notice(text: string, tone: 'info' | 'warn' | 'gold'): void }
interface Tag { root: HTMLElement; bubble: HTMLElement; until: number }

/** Lớp giao diện của Tiên Thành: tên trên đầu, lời nói, khung chat, thẻ tu sĩ, lời mời. Chữ của người khác luôn đặt bằng textContent. */
export class TownUI {
  readonly hud = h('div', 'town hidden');
  readonly root = h('section', 'cardwrap hidden');
  /** Người đang được xem thẻ. */
  viewing: Soul | null = null;
  private readonly tags = new Map<string, Tag>();
  private readonly world = h('div', 'tags');
  private readonly log = h('ol', 'log');
  private readonly bar = h('div', 'chatbar hidden');
  private readonly input = h('input');
  private readonly toast = h('div', 'invite hidden');
  private readonly me = h('div', 'world soul me hidden');
  private meUntil = 0;
  private toastT = 0;
  private readonly heard = new Map<string, string[]>();
  private readonly v = new THREE.Vector3();
  constructor(private readonly cb: TownCallbacks) {
    this.input.type = 'text'; this.input.maxLength = TOWN.chatMax; this.input.autocomplete = 'off'; this.input.placeholder = 'Nói với mọi người trong thành'; this.input.setAttribute('aria-label', 'Lời nói');
    const form = h('form'), send = this.button('Gửi', () => {}, 'btn'), quick = h('div', 'quick');
    send.type = 'submit';
    form.append(this.input, send);
    form.addEventListener('submit', (e) => { e.preventDefault(); const t = this.input.value; this.input.value = ''; this.close(); void this.speak(t); });
    for (const q of QUICK) quick.append(this.button(q, () => { this.close(); void this.speak(q); }));
    this.bar.append(quick, form);
    this.log.setAttribute('aria-live', 'polite');
    this.hud.append(this.world, this.log, this.bar, this.toast);
    this.world.append(this.me);
    // Nhấn Enter hơi lâu: phím lặp rơi vào ô vừa mở, gửi câu rỗng và đóng khung ngay
    this.input.addEventListener('keydown', (e) => { if (e.repeat && e.key === 'Enter') e.preventDefault(); });
    if (TOUCH) this.hud.append(this.button('Nói', () => this.openChat(), 'btn talk'));
    else { const key = this.button('', () => this.openChat(), 'chatkey'); key.append(h('kbd', '', 'Enter'), h('span', '', 'Nhấn để trò chuyện')); this.hud.append(key); }
    this.root.addEventListener('click', (e) => { if (e.target === this.root) this.close(); });
  }
  private button(text: string, run: () => void, cls = ''): HTMLButtonElement { const b = h('button', cls, text); b.type = 'button'; b.addEventListener('click', run); return b; }
  private async speak(t: string): Promise<void> { const err = await this.cb.say(t); if (err) this.cb.notice(err, 'warn'); }
  show(on: boolean): void {
    this.hud.classList.toggle('hidden', !on);
    if (on) return;
    this.viewing = null;
    this.hud.parentElement?.classList.remove('viewing');
    for (const t of this.tags.values()) t.root.remove();
    this.tags.clear(); this.heard.clear(); this.log.replaceChildren(); this.me.classList.add('hidden');
    this.root.classList.add('hidden'); this.bar.classList.add('hidden'); this.toast.classList.add('hidden');
  }
  get open(): boolean { return !this.root.classList.contains('hidden') || !this.bar.classList.contains('hidden'); }
  openChat(): void { this.bar.classList.remove('hidden'); this.cb.opened(); this.input.focus({ preventScroll: true }); }
  close(): void {
    if (!this.open) return;
    this.input.blur();
    this.viewing = null;
    this.hud.parentElement?.classList.remove('viewing');
    this.bar.classList.add('hidden'); this.root.classList.add('hidden');
    this.cb.closed();
  }

  say(s: Soul | null, name: string, text: string): void {
    const li = h('li', s ? '' : 'me'); li.append(h('b', '', name), h('span', '', text));
    this.log.append(li);
    while (this.log.children.length > TOWN.log) this.log.firstElementChild?.remove();
    this.log.scrollTop = this.log.scrollHeight;
    if (s) { const l = this.heard.get(s.id) ?? []; l.push(text); this.heard.set(s.id, l.slice(-4)); const t = this.tag(s); t.bubble.textContent = text; t.until = performance.now() + TOWN.bubble * 1000; }
    else { this.me.replaceChildren(h('p', 'bubble', text)); this.meUntil = performance.now() + TOWN.bubble * 1000; }
  }
  /** Mấy câu gần nhất của người bị báo, gửi kèm để người xét có căn cứ. */
  said(s: Soul): string { return (this.heard.get(s.id) ?? []).join(' / '); }
  invited(s: Soul, room: string): void {
    const done = (yes: boolean): void => { this.toast.classList.add('hidden'); this.cb.answer(s, yes, room); };
    const row = h('div', 'actions'); row.append(this.button('Nhận lời', () => done(true), 'btn'), this.button('Để khi khác', () => done(false), 'btn'));
    this.toast.replaceChildren(h('p', '', `${s.name} ${forCave(room) ? 'rủ bạn vào bí cảnh' : 'mời bạn tỷ thí'}`), ...(forCave(room) ? [] : [h('small', 'law', `${ruleText(ruleOfRoom(room))}. ${lineup()}`)]), row, ...(TOUCH ? [] : [h('small', '', 'Nhấn F để nhận lời khi đang đi lại')]));
    this.toast.classList.remove('hidden');
    this.accept = () => done(true);
    this.toastT = performance.now() + TOWN.inviteLife;
  }
  private accept: () => void = () => {};
  /** Đang chuột khóa thì không bấm nút được, nên phím tương tác nhận lời mời. */
  takeInvite(): boolean { if (this.toast.classList.contains('hidden')) return false; this.accept(); return true; }

  private tag(s: Soul): Tag {
    let t = this.tags.get(s.id);
    if (!t) {
      const root = h('div', `world soul ${s.kind}`), bubble = h('p', 'bubble'), b = this.button('', () => this.openCard(s));
      if (s.card.title && s.kind !== 'elder') { const m = h('em', 'honour', LOOKS[s.card.title].name); m.style.color = LOOKS[s.card.title].css; b.append(m); }
      b.append(h('b', '', s.name), h('small', '', `${REALMS[s.card.realm].name}${s.kind === 'elder' ? `, ${s.title}` : s.card.sect ? `, ${s.card.sect}` : ''}`));
      b.setAttribute('aria-label', `Xem thẻ của ${s.name}`);
      root.append(bubble, b);
      this.world.append(root);
      this.tags.set(s.id, t = { root, bubble, until: 0 });
    }
    return t;
  }
  update(town: Town, cam: THREE.Camera, mine: THREE.Vector3): void {
    const now = performance.now(), put = (el: HTMLElement, p: THREE.Vector3, far: number): void => {
      const d = p.distanceTo(cam.position), v = this.v.copy(p).project(cam), on = v.z < 1 && v.z > -1 && d < far;
      el.classList.toggle('hidden', !on);
      if (on) { el.style.transform = `translate(${((v.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px)`; el.style.opacity = String(Math.max(0.25, Math.min(1, (far - d) / 10))); }
    };
    for (const [id, t] of this.tags) if (!town.souls.has(id) || town.souls.get(id)?.name !== t.root.querySelector('b')?.textContent) { t.root.remove(); this.tags.delete(id); }
    if (this.viewing && town.souls.get(this.viewing.id) !== this.viewing) this.close();
    for (const s of town.souls.values()) {
      const t = this.tag(s);
      t.bubble.classList.toggle('hidden', now > t.until);
      t.root.classList.toggle('shut', blocked.has(s.uid));
      t.root.classList.toggle('far', s.foe.renderPos.distanceTo(mine) > 9);
      if (s.kind === 'elder') { const m = this.cb.mark(s.name); if (t.root.dataset.mark !== m) t.root.dataset.mark = m; }
      put(t.root, Town.head(s), 42);
      if (!s.foe.rig.root.visible || this.viewing) t.root.classList.add('hidden');
    }
    if (now > this.meUntil || this.viewing) this.me.classList.add('hidden'); else put(this.me, this.v.copy(mine).setY(mine.y + 2.1).clone(), 60);
    if (now > this.toastT) this.toast.classList.add('hidden');
  }

  openCard(s: Soul): void {
    this.viewing = s;
    this.bar.classList.add('hidden');
    this.renderCard(s);
    this.root.classList.remove('hidden');
    this.hud.parentElement?.classList.add('viewing');
    this.cb.opened();
  }
  /** Thể lệ mời tỷ thí, nhớ tới lúc rời thành. */
  private law: Rule = CALL_RULES[0];
  private renderCard(s: Soul): void {
    const c = s.card, panel = h('div', 'panel tucard'), path = c.path ? PATHS[c.path] : null, mods = buildMods({ path: c.path, roots: c.roots, talents: c.talents });
    const head = h('header'); head.append(h('h2', '', s.name), h('p', `state ${s.kind}`, s.kind === 'elder' ? `${s.title}, nhân vật của game` : s.title));
    if (s.hero !== null) { const i = h('img', 'bust'); i.src = portrait(s.hero); i.alt = HEROES[s.hero].name; head.prepend(i); }
    const seal = h('div', 'title-seal'); seal.append(h('h3', '', REALMS[c.realm].name), h('em', '', path ? path.name : 'Chưa chọn đạo'));
    const chart = h('div', 'radar'); chart.innerHTML = radarSvg(mods);
    if (c.title && s.kind !== 'elder') { const m = h('em', 'honour', LOOKS[c.title].name); m.style.color = LOOKS[c.title].css; seal.append(m); }
    const dots = h('div', 'dots');
    for (const e of c.roots.els) { const d = h('span', '', ELEMENT_INFO[e].name); d.style.setProperty('--c', ELEMENT_INFO[e].css); dots.append(d); }
    if (c.roots.odd) { const d = h('span', 'odd', ODD_ROOTS[c.roots.odd].name); d.style.setProperty('--c', ODD_ROOTS[c.roots.odd].css); dots.append(d); }
    const roots = h('div', 'rootline'); roots.append(h('b', '', c.roots.els.length ? rootName(c.roots) : 'Linh căn chưa rõ'), dots);
    const rows: [string, string][] = [['Tầng tu luyện', String(UPGRADE_IDS.reduce((n, k) => n + c.upgrades[k], 0))], ...(s.kind === 'elder' ? [] : [['Hạ gục', String(c.kills)], ['Vạn Ma Tháp', c.tower ? `tầng ${c.tower}` : 'chưa lên']] as [string, string][])];
    const dl = h('dl'); for (const [a, b] of rows) { const d = h('div'); d.append(h('dt', '', a), h('dd', '', b)); dl.append(d); }
    const ties = [c.sect && `Tông môn ${c.sect}`, c.mate && `đạo lữ ${c.mate}`, c.master && `sư phụ ${c.master}`].filter(Boolean).join(', ');
    const tal = h('p', 'talents', c.talents.length ? `Thiên phú: ${c.talents.map((t) => TALENTS[t].name).join(', ')}` : 'Chưa khai mở thiên phú');
    const acts = h('div', 'actions'), note = h('p', 'note');
    note.setAttribute('role', 'status');
    const law = h('div', 'chips law');
    if (s.kind === 'live') {
      const pick = (r: Rule): void => { this.law = r; law.replaceChildren(h('span', '', lineup()), ...CALL_RULES.map((c) => { const b = this.button(`${c.secs / 60} phút, hạ ${c.goal}`, () => pick(c), ''); b.setAttribute('aria-pressed', String(c === r)); return b; })); };
      pick(this.law);
    }
    if (s.kind === 'live') acts.append(this.button('Mời tỷ thí', () => { this.cb.invite(s, false, this.law); this.close(); this.cb.notice(`Đã gửi lời mời tới ${s.name}`, 'info'); }, 'btn'), this.button('Rủ vào bí cảnh', () => { this.cb.invite(s, true); this.close(); this.cb.notice(`Đã rủ ${s.name} vào bí cảnh`, 'info'); }, 'btn'));
    const home = c.home;
    if (home) { const known = friends.has(home); acts.append(this.button('Thăm động phủ', () => { this.close(); this.cb.visit(home); }, 'btn'), this.button(known ? 'Bỏ kết bạn' : 'Kết bạn', () => { friends.set(home, s.name, !known); this.renderCard(s); }, 'btn')); }
    const me = home ? this.cb.me() : null;
    if (home && me) {
      const can: [AskKind, string][] = [];
      if (me.ties.sect && me.ties.sect.role !== 'de' && !c.sect) can.push(['sect', `Mời vào ${me.ties.sect.name}`]);
      if (!me.ties.mate && !c.mate && me.realm >= MATE.realm && c.realm >= MATE.realm) can.push(['mate', 'Kết đạo lữ']);
      if (!me.ties.master && !teachBlock(c.realm, me.realm)) can.push(['pupil', 'Bái làm sư phụ']);
      if (!c.master && !teachBlock(me.realm, c.realm)) can.push(['master', 'Thu làm đồ đệ']);
      if (can.length) acts.append(this.button('Ngỏ lời', () => {
        const why = h('div', 'why'); why.append(...can.map(([k, t]) => this.button(t, () => { why.remove(); note.textContent = 'Đang gửi...'; void this.cb.ask(home, k).then((e) => { note.textContent = e ?? `Đã ngỏ lời với ${s.name}`; }); }, 'btn')));
        panel.querySelector('.why')?.remove(); acts.after(why); why.scrollIntoView({ block: 'nearest' });
      }, 'btn'));
    }
    if (s.uid) {
      const off = blocked.has(s.uid);
      acts.append(this.button(off ? 'Bỏ chặn' : 'Chặn', () => { blocked.set(s.uid, s.name, !off); this.renderCard(s); }, 'btn'), this.button('Báo xấu', () => {
        const why = h('div', 'why'); why.append(h('p', '', 'Lý do báo xấu:'), ...REASONS.map((r, i) => this.button(r, () => { note.textContent = 'Đang gửi...'; void this.cb.report(s, i).then((ok) => { note.textContent = ok ? 'Đã ghi nhận. Bạn cũng có thể chặn người này.' : 'Chưa gửi được, hoặc bạn đã báo người này rồi.'; }); why.remove(); }, 'btn')));
        panel.querySelector('.why')?.remove(); acts.after(why); why.scrollIntoView({ block: 'nearest' });
      }, 'btn'));
    }
    acts.append(this.button('Đóng', () => this.close(), 'btn'));
    panel.append(head, seal, chart, roots, dl, ...(ties ? [h('p', 'talents bonds', ties)] : []), tal, ...(s.line ? [h('p', 'motto', `“${s.line}”`)] : []), ...(s.kind === 'live' ? [law] : []), acts, note);
    this.root.replaceChildren(panel);
  }
}
