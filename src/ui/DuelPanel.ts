import { parseRule, type Rule } from '../core/bout';
import { cleanName, randomName } from '../core/build';
import type { Rank } from '../game/Duel';
import { cleanRoom } from '../net/wire';
import { ruleChips } from './BoutPanel';
import { TOUCH_ICONS } from './icons';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const LAST = 'than-kiem-luc.vodai', LAW = 'than-kiem-luc.thele';

export interface Gate { title: string; lead: string; open: string; join: string; wait: string; privacy: string; invite: string; stay?: string }
export const DUEL_GATE: Gate = { title: 'Tỷ Thí Võ Đài', lead: 'Đấu với người thật, tối đa 6 người một phòng. Mọi người ngang cảnh giới, thắng thua do tay nghề.', open: 'Vào võ đài chung', join: 'Vào phòng bạn bè', wait: 'Đang tìm đối thủ...', invite: 'phong', privacy: 'Người cùng phòng sẽ thấy tên hiệu và dung mạo nhân vật của bạn, kể cả khuôn mặt nặn theo ảnh. Ảnh gốc không bao giờ được gửi đi.' };
export const TOWN_GATE: Gate = { title: 'Tiên Thành', lead: 'Gặp tu sĩ khác, xem thẻ của nhau, trò chuyện và rủ tỷ thí. Mỗi khu tối đa 5 người.', open: 'Vào thành', join: 'Vào khu của bạn bè', wait: 'Đang mở cổng thành...', invite: 'thanh', stay: 'Khi tôi vắng mặt, để nhân vật ngồi thiền trong thành', privacy: 'Người trong thành thấy tên hiệu, dung mạo, cảnh giới, đường tu, linh căn, thiên phú, số lần hạ gục và lời bạn nói. Đừng dùng tên thật hay chia sẻ thông tin riêng.' };
const STAY = 'than-kiem-luc.ngoi';
export const staying = (): boolean => { try { return localStorage.getItem(STAY) !== '0'; } catch { return true; } };

/** Cửa vào võ đài hoặc Tiên Thành: đặt tên, vào phòng chung hoặc phòng riêng theo mã. */
export class DuelPanel {
  readonly root = el('section', 'screen veil hidden');
  private readonly name = el('input');
  private readonly room = el('input');
  private readonly note = el('p', 'note');
  private readonly buttons: HTMLButtonElement[] = [];
  private busy = false;
  /** Thể lệ mình chọn, chỉ có hiệu lực khi mình là người mở phòng. */
  private law: Rule = parseRule(null);
  /** fighter: thẻ Xuất chiến, chỉ có ở cửa võ đài. */
  constructor(private readonly go: (room: string, name: string, law: Rule) => Promise<string | null>, private readonly gate: Gate = DUEL_GATE, private readonly fighter: (() => HTMLElement) | null = null) {
    const form = el('form', 'panel duel'), pick = (text: string, cls: string, run: () => void): HTMLButtonElement => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', run); this.buttons.push(b); return b; };
    for (const [i, max, label] of [[this.name, 18, 'Tên hiệu'], [this.room, 12, 'Mã phòng']] as const) { i.type = 'text'; i.maxLength = max; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('aria-label', label); }
    this.room.placeholder = 'ví dụ: hoason'; this.room.autocapitalize = 'none';
    this.note.setAttribute('role', 'status');
    const field = (label: string, ...x: HTMLElement[]): HTMLElement => { const d = el('div', 'field'); d.append(el('label', '', label), ...x); return d; };
    const dice = pick('', 'dice', () => { this.name.value = randomName(Math.random() < 0.5 ? 'm' : 'f'); }); dice.innerHTML = TOUCH_ICONS.dice; dice.setAttribute('aria-label', 'Tên ngẫu nhiên');
    form.append(
      el('h2', '', gate.title), el('p', 'lead', gate.lead),
      field('Tên hiệu', this.name, dice), pick(gate.open, 'btn go', () => void this.enter('')),
      field('Mã phòng', this.room, pick(gate.join, 'btn', () => { const r = cleanRoom(this.room.value); if (r.length < 3) this.say('Mã phòng cần ít nhất 3 chữ hoặc số.', true); else void this.enter(r); })),
      ...(gate.stay ? [this.stay(gate.stay)] : []), this.note, el('p', 'privacy', gate.privacy), pick('Quay lại', 'btn', () => this.close()),
    );
    if (fighter) { form.querySelector('.lead')?.after(this.sideBox); this.root.classList.add('arena'); }
    form.addEventListener('submit', (e) => { e.preventDefault(); this.buttons[1].click(); });
    this.root.append(form);
  }
  private readonly sideBox = el('div', 'flank');
  /** Dựng lại mỗi lần mở, vì nhân vật chính có thể vừa đổi. */
  private side(card: HTMLElement): void {
    try { this.law = parseRule(localStorage.getItem(LAW)); } catch { /* trình duyệt chặn bộ nhớ */ }
    this.sideBox.replaceChildren(card, el('h3', '', 'Thể lệ'), ruleChips(this.law, (r) => { this.law = r; try { localStorage.setItem(LAW, JSON.stringify(r)); } catch { /* không lưu được thì dùng cho lần này */ } }), el('p', 'tip', 'Người mở phòng chọn, ai vào sau theo thể lệ của phòng. Hòa ở đầu bảng thì đấu thêm hiệp Nhất Kiếm.'));
  }
  private stay(label: string): HTMLElement {
    const l = el('label', 'stay'), box = el('input'); box.type = 'checkbox'; box.checked = staying();
    box.addEventListener('change', () => { try { localStorage.setItem(STAY, box.checked ? '1' : '0'); } catch { /* không lưu được thì dùng mặc định */ } });
    l.append(box, el('span', '', label));
    return l;
  }
  open(name: string, why = ''): void {
    let last = '';
    try { last = localStorage.getItem(LAST) ?? ''; } catch { /* trình duyệt chặn bộ nhớ */ }
    this.name.value = name || cleanName(last) || randomName('m');
    const invited = cleanRoom(new URLSearchParams(location.search).get(this.gate.invite) ?? '');
    if (invited) this.room.value = invited;
    this.say(why, true);
    if (this.fighter) this.side(this.fighter());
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
    this.say(this.gate.wait);
    const err = await this.go(room, name, this.law);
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
