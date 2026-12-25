import { cleanName, randomName } from '../core/build';
import type { Rank } from '../game/Duel';
import { cleanRoom } from '../net/wire';
import { TOUCH_ICONS } from './icons';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const LAST = 'than-kiem-luc.vodai';

/** Cửa vào võ đài: đặt tên, vào phòng chung hoặc phòng riêng theo mã. */
export class DuelPanel {
  readonly root = el('section', 'screen veil hidden');
  private readonly name = el('input');
  private readonly room = el('input');
  private readonly note = el('p', 'note');
  private readonly buttons: HTMLButtonElement[] = [];
  private busy = false;
  constructor(private readonly go: (room: string, name: string) => Promise<string | null>) {
    const form = el('form', 'panel duel'), pick = (text: string, cls: string, run: () => void): HTMLButtonElement => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', run); this.buttons.push(b); return b; };
    for (const [i, max, label] of [[this.name, 18, 'Tên hiệu'], [this.room, 12, 'Mã phòng']] as const) { i.type = 'text'; i.maxLength = max; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('aria-label', label); }
    this.room.placeholder = 'ví dụ: hoason'; this.room.autocapitalize = 'none';
    this.note.setAttribute('role', 'status');
    const field = (label: string, ...x: HTMLElement[]): HTMLElement => { const d = el('div', 'field'); d.append(el('label', '', label), ...x); return d; };
    const dice = pick('', 'dice', () => { this.name.value = randomName(Math.random() < 0.5 ? 'm' : 'f'); }); dice.innerHTML = TOUCH_ICONS.dice; dice.setAttribute('aria-label', 'Tên ngẫu nhiên');
    form.append(
      el('h2', '', 'Tỷ Thí Võ Đài'), el('p', 'lead', 'Đấu với người thật, tối đa 6 người một phòng. Mọi người ngang cảnh giới, thắng thua do tay nghề.'),
      field('Tên hiệu', this.name, dice), pick('Vào võ đài chung', 'btn go', () => void this.enter('')),
      field('Mã phòng', this.room, pick('Vào phòng bạn bè', 'btn', () => { const r = cleanRoom(this.room.value); if (r.length < 3) this.say('Mã phòng cần ít nhất 3 chữ hoặc số.', true); else void this.enter(r); })),
      this.note, el('p', 'privacy', 'Người cùng phòng sẽ thấy tên hiệu và dung mạo nhân vật của bạn, kể cả khuôn mặt nặn theo ảnh. Ảnh gốc không bao giờ được gửi đi.'), pick('Quay lại', 'btn', () => this.close()),
    );
    form.addEventListener('submit', (e) => { e.preventDefault(); this.buttons[1].click(); });
    this.root.append(form);
  }
  open(name: string, why = ''): void {
    let last = '';
    try { last = localStorage.getItem(LAST) ?? ''; } catch { /* trình duyệt chặn bộ nhớ */ }
    this.name.value = name || cleanName(last) || randomName('m');
    const invited = cleanRoom(new URLSearchParams(location.search).get('phong') ?? '');
    if (invited) this.room.value = invited;
    this.say(why, true);
    this.root.classList.remove('hidden');
  }
  close(): void { if (!this.busy) this.root.classList.add('hidden'); }
  hide(): void { this.busy = false; this.root.classList.add('hidden'); }
  get isOpen(): boolean { return !this.root.classList.contains('hidden'); }
  private say(text: string, bad = false): void { this.note.textContent = text; this.note.classList.toggle('bad', bad); }
  private async enter(room: string): Promise<void> {
    if (this.busy) return;
    const name = cleanName(this.name.value);
    if (!name) { this.say('Hãy đặt tên hiệu trước đã.', true); return; }
    try { localStorage.setItem(LAST, name); } catch { /* không lưu được tên thì thôi */ }
    this.busy = true;
    for (const b of this.buttons) b.disabled = true;
    this.say('Đang tìm đối thủ...');
    const err = await this.go(room, name);
    this.busy = false;
    for (const b of this.buttons) b.disabled = false;
    this.say(err ?? '', true);
  }
}

/** Bảng xếp hạng trong trận. */
export function renderRanks(box: HTMLElement, list: Rank[] | null): void {
  box.classList.toggle('hidden', !list);
  if (!list) return;
  const key = JSON.stringify(list);
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.replaceChildren(...list.map((r) => { const li = el('li', r.me ? 'me' : ''); li.append(el('span', '', r.name), el('b', '', String(r.kills)), el('i', '', String(r.deaths))); return li; }));
}
