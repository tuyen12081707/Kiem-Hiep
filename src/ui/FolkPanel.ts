import * as THREE from 'three';
import { NPCS, type Bond, type Npc, type NpcId } from '../core/npcs';
import { questsOf } from '../core/quests';
import type { Act, Hero } from '../core/hero';
import type { Player } from '../entities/Player';
import { prizeLine } from './HeroTabs';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
/** Dấu trên đầu: ! là có việc mới, ? là việc đã xong chờ báo, … là đang làm. */
export function markOf(h: Hero, id: NpcId, now: number): '' | '!' | '?' | '…' {
  const f = h.quest.folk[id];
  if (!f || (!f.on && NPCS[id].errands[f.s])) return '!';
  if (!f.on) return '';
  return questsOf(h, now).find((q) => q.slot === `n:${id}`)?.done ? '?' : '…';
}
export interface FolkPort { /** Trả lý do nếu không làm được. */ act(a: Act): string | null; opened(): void; closed(): void; /** Xem thẻ của trưởng lão trong thành. */ card(npc: Npc): (() => void) | null }

/** Nói chuyện với người trong giang hồ: nhận việc, báo việc, lĩnh thưởng. */
export class FolkPanel {
  readonly root = el('section', 'cardwrap talkwrap hidden');
  readonly tag = el('div', 'world soul npc hidden');
  private readonly v = new THREE.Vector3();
  constructor(private readonly port: FolkPort) {
    this.tag.append(el('i'), el('b'), el('small'));
    this.root.addEventListener('click', (e) => { if (e.target === this.root) this.close(); });
  }
  get shown(): boolean { return !this.root.classList.contains('hidden'); }
  /** Bỏ bảng mà không báo, dùng khi đổi màn. */
  drop(): void { this.root.classList.add('hidden'); }
  close(): void { if (!this.shown) return; this.drop(); this.port.closed(); }
  open(npc: Npc, p: Player): void { this.draw(npc, p, ''); this.root.classList.remove('hidden'); this.port.opened(); (this.root.querySelector('.btn') as HTMLElement | null)?.focus({ preventScroll: true }); }
  private draw(npc: Npc, p: Player, thanks: string): void {
    const h = p.hero(), f: Bond = h.quest.folk[npc.id] ?? { s: 0, on: false, n: 0 }, e = npc.errands[f.s], v = questsOf(h, p.clock()).find((q) => q.slot === `n:${npc.id}`);
    const box = el('div', 'panel tucard folkcard'), head = el('header'), acts = el('div', 'actions'), note = el('p', 'note');
    note.setAttribute('role', 'status');
    head.append(el('h2', '', npc.name), el('p', 'state', npc.title));
    const btn = (t: string, run: () => void, off = false): void => { const b = el('button', 'btn', t); b.type = 'button'; b.disabled = off; b.addEventListener('click', run); acts.append(b); };
    const say = thanks || (!e ? npc.bye : f.on ? (v?.done ? 'Xong rồi sao? Nhanh hơn ta tưởng.' : e.ask) : f.s ? e.ask : npc.hello);
    box.append(head, el('p', 'motto', `“${say}”`));
    if (e && !thanks) {
      const card = el('div', `errand${v?.done ? ' ready' : ''}`), gain = el('p', 'cost');
      gain.innerHTML = prizeLine(p, { slot: `n:${npc.id}`, quest: e, have: 0, done: false, taken: false, at: npc.realm });
      card.append(el('h3', '', `${e.name}`), ...(!f.on && !f.s ? [el('p', '', e.ask)] : []), el('p', 'goal', v ? `${e.text} ${Math.floor(v.have)}/${e.goal.n}` : e.text), gain);
      box.append(card);
      if (!f.on) btn('Nhận lời', () => { const why = this.port.act({ t: 'meet', w: npc.id }); if (why) note.textContent = why; else this.draw(npc, p, ''); });
      else if (v?.done) btn('Báo tin, nhận thưởng', () => { const why = this.port.act({ t: 'claim', q: `n:${npc.id}` }); if (why) note.textContent = why; else this.draw(npc, p, e.thanks); });
    } else if (thanks && e) btn('Còn việc gì nữa không?', () => this.draw(npc, p, ''));
    const card = this.port.card(npc);
    if (card) btn('Xem thẻ', () => { this.drop(); card(); });
    btn(e && !f.on && !thanks ? 'Để khi khác' : 'Cáo từ', () => this.close());
    box.append(el('p', 'talents', `Đã giúp ${f.s}/${npc.errands.length} việc`), acts, note);
    this.root.replaceChildren(box);
  }
  /** Tên và dấu việc trên đầu người trong khu. */
  float(npc: Npc | null, at: THREE.Vector3 | null, mark: string, cam: THREE.Camera): void {
    const t = this.tag;
    if (!npc || !at || this.shown) { t.classList.add('hidden'); return; }
    const d = at.distanceTo(cam.position), v = this.v.copy(at).project(cam), on = v.z < 1 && v.z > -1 && d < 34;
    t.classList.toggle('hidden', !on);
    if (!on) return;
    const [i, b, s] = [...t.children] as HTMLElement[];
    if (b.textContent !== npc.name) { b.textContent = npc.name; s.textContent = npc.title; }
    if (i.textContent !== mark) { i.textContent = mark; t.dataset.mark = mark; }
    t.classList.toggle('far', d > 13);
    t.style.transform = `translate(${((v.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px)`;
  }
}
