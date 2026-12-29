import { ARMS } from '../core/arms';
import { artText } from '../core/balance';
import { HEROES } from '../core/heroes';
import { readFighter, saveFighter } from '../entities/fighter';
import { AvatarPanel } from './AvatarPanel';
import { iconFor, slotClass } from './icons';
import { portrait } from './portraits';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const KIT = ['combo', 'wave', 'dash', 'swords'] as const;

/** Chọn nhân vật ra võ đài. Chỉ đăng ký cho tỷ thí, nhân vật chính trong hành trình không đổi. */
export class FighterPanel {
  readonly root = el('section', 'screen veil hidden fighterwrap');
  private at = 0;
  private after: (() => void) | null = null;
  private cards: { box: HTMLElement; draw: () => void }[] = [];
  constructor(private readonly main: () => number, private readonly picked: () => void) {}
  get shown(): boolean { return !this.root.classList.contains('hidden'); }
  get hero(): number { return readFighter() ?? this.main(); }
  hide(): void { this.root.classList.add('hidden'); this.after = null; }
  /** after: việc làm ngay sau khi đăng ký xong. */
  open(after: (() => void) | null = null): void { this.after = after; this.at = this.hero; this.root.classList.remove('hidden'); this.draw(); this.root.querySelector<HTMLElement>('.face[aria-pressed=true]')?.scrollIntoView({ block: 'center' }); }
  /** Thẻ Xuất chiến đặt trong bảng khác, bấm vào thì mở lưới chọn. */
  card(): HTMLElement {
    const box = el('button', 'fcard'), draw = (): void => {
      const i = this.hero, x = HEROES[i], a = ARMS[x.arms], img = el('img'), t = el('span', 'who'), kit = el('span', 'fkit');
      img.src = portrait(i); img.alt = '';
      t.append(el('small', '', readFighter() === null || i === this.main() ? 'Xuất chiến: nhân vật chính' : 'Xuất chiến: đã đăng ký'), el('b', '', x.name), el('small', 'arms', `${a.name}, ${a.trait.name}`));
      kit.innerHTML = KIT.map((id) => `<span class="slot small ${slotClass(id, x.arms)}" title="${artText(a, id).name}">${iconFor(id, x.arms)}</span>`).join('');
      box.replaceChildren(img, t, kit, el('i', 'swap', 'Đổi')); box.setAttribute('aria-label', `Xuất chiến bằng ${x.name}, bấm để đổi nhân vật`);
    };
    box.type = 'button'; box.addEventListener('click', () => this.open()); draw();
    this.cards = this.cards.filter((c) => c.box.isConnected); this.cards.push({ box, draw });
    return box;
  }
  private take(hero: number | null): void {
    saveFighter(hero === this.main() ? null : hero);
    const go = this.after;
    this.hide(); for (const c of this.cards) c.draw();
    this.picked(); go?.();
  }
  private draw(): void {
    const p = el('div', 'panel fighter'), grid = el('div', 'cast'), side = el('div', 'flank'), row = el('div', 'actions'), btn = (text: string, cls: string, run: () => void): HTMLButtonElement => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', run); return b; };
    HEROES.forEach((x, i) => { const b = btn('', 'face', () => { this.at = i; const top = grid.scrollTop; this.draw(); (this.root.querySelector('.cast') as HTMLElement).scrollTop = top; }), img = el('img'); img.src = portrait(i); img.alt = ''; img.draggable = false; b.append(img); b.title = x.name; b.dataset.hero = x.id; b.setAttribute('aria-label', `${x.name}, ${x.title}`); b.setAttribute('aria-pressed', String(i === this.at)); if (i === this.main()) b.append(el('em', '', 'Chính')); grid.append(b); });
    row.append(btn(`Đăng ký ${HEROES[this.at].name}`, 'btn go', () => this.take(this.at)), btn('Dùng nhân vật chính', 'btn', () => this.take(null)), btn('Quay lại', 'btn', () => this.hide()));
    side.append(AvatarPanel.bio(HEROES[this.at]), el('p', 'lead', 'Chỉ dùng trên võ đài, nhân vật chính trong hành trình không đổi. Lần sau vào vẫn nhớ.'), row);
    p.append(el('h2', '', 'Chọn Người Xuất Chiến'), grid, side); this.root.replaceChildren(p);
  }
}
