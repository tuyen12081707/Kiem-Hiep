import { BOUT, goalFor, honour, packResult, ruleText, type Result, type Rule, type Why } from '../core/bout';
import { HEROES } from '../core/heroes';
import type { Dial } from '../game/Duel';
import { portrait } from './portraits';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const button = (text: string, run: () => void, cls = ''): HTMLButtonElement => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', run); return b; };

/** Hai hàng nút chọn thời lượng và mốc hạ. Đổi thời lượng thì mốc hạ đi theo, vẫn chỉnh riêng được. */
export function ruleChips(rule: Rule, change: (r: Rule) => void): HTMLElement {
  const box = el('div', 'rulechips');
  let r = rule;
  const draw = (): void => {
    const row = (label: string, list: readonly number[], unit: string, at: number, next: (v: number) => Rule): HTMLElement => { const d = el('div', 'chips'); d.append(el('span', '', label), ...list.map((v) => { const b = button(`${v} ${unit}`, () => { r = next(v); draw(); change(r); }); b.setAttribute('aria-pressed', String(v === at)); return b; })); return d; };
    box.replaceChildren(row('Thời gian', BOUT.minutes, 'phút', r.secs / 60, (v) => ({ secs: v * 60, goal: goalFor(v) })), row('Mốc hạ', [...new Set([...BOUT.goals, r.goal])].sort((a, b) => a - b), 'lần', r.goal, (v) => ({ ...r, goal: v })));
  };
  draw();
  return box;
}

/** Đồng hồ và mốc hạ nằm trên bảng xếp hạng, kèm số đếm ngược giữa màn hình. Chữ chỉ được ghi lại khi thật sự đổi. */
export class BoutClock {
  readonly root = el('div', 'dial hidden');
  readonly count = el('div', 'beat hidden');
  private readonly time = el('b');
  private readonly note = el('span');
  private key = '';
  constructor() { this.root.setAttribute('role', 'timer'); this.count.setAttribute('aria-hidden', 'true'); this.root.append(this.time, this.note); }
  show(d: Dial | null): void {
    const key = d ? `${d.time}|${d.note}|${d.hot}|${d.count}` : '';
    if (key === this.key) return;
    this.key = key;
    this.root.classList.toggle('hidden', !d); this.root.classList.toggle('hot', !!d?.hot);
    this.time.textContent = d?.time ?? ''; this.note.textContent = d?.note ?? '';
    this.count.classList.toggle('hidden', !d?.count);
    if (d?.count) this.count.replaceChildren(el('b', '', String(d.count)));
  }
}

const WHY: Record<Why, string> = { kills: 'Hạ nhiều hơn', blade: 'Thắng hiệp Nhất Kiếm', hp: 'Còn nhiều máu hơn sau hiệp Nhất Kiếm', last: 'Không còn ai đứng lại', draw: 'Ngang tài ngang sức' };
export interface BoutEnd { res: Result; me: string; home: string; again: () => void; swap: () => void; law: (r: Rule) => void; quit: () => void }
export interface BoutTick { /** Kết quả đã chốt, có thể khác bản máy mình tự chấm lúc đầu. */ res: Result | null; rest: number; votes: [number, number]; keeper: boolean; rule: Rule; ready: boolean }

/** Bảng kết quả một trận có giờ. Tên người khác luôn đặt bằng textContent. */
export class BoutPanel {
  readonly root = el('section', 'screen veil hidden boutwrap');
  private readonly next = el('p', 'next');
  private rematch = button('', () => {});
  private rules = button('', () => {});
  private end: BoutEnd | null = null;
  private rule: Rule | null = null;
  private key = '';
  private awake = false;
  private wake = 0;
  get shown(): boolean { return !this.root.classList.contains('hidden'); }
  hide(): void { this.root.classList.add('hidden'); this.end = null; }
  show(e: BoutEnd): void {
    const { res, me } = e, top = res.win ? res.rows[0] : null, won = res.win === me, p = el('div', 'panel boutend'), head = el('div', 'head'), foot = el('div', 'actions'), chips = el('div', 'pickrule hidden');
    this.end = e; this.key = ''; this.awake = false; this.next.textContent = '\u00a0'; // chữ của bảng trước còn nằm đó
    if (top) { const i = el('img'); i.src = portrait(top.hero); i.alt = HEROES[top.hero].name; head.append(i); }
    const t = el('div', 'say'); t.append(el('h2', won ? 'won' : '', !top ? 'Bất Phân Thắng Bại' : won ? 'Bạn Thắng' : `${top.name} thắng`), ...(top ? [el('em', '', honour(res))] : []), el('p', '', WHY[res.why])); head.append(t);
    const list = el('ol', 'boutrows'), cap = el('li', 'cap'); cap.append(el('i'), el('i'), el('span'), el('b', '', 'Hạ'), el('b', '', 'Ngã')); list.append(cap);
    res.rows.forEach((r, i) => { const li = el('li', r.slot === me ? 'me' : ''), img = el('img'), who = el('span'); img.src = portrait(r.hero); img.alt = ''; who.append(el('strong', '', r.name), el('small', '', HEROES[r.hero].name)); li.append(el('i', '', res.win || i ? String(i + 1) : '1'), img, who, el('b', 'k', String(r.kills)), el('b', 'd', String(r.deaths))); list.append(li); });
    this.rematch = button('Đấu lại', () => e.again(), 'btn go');
    this.rules = button('Đổi thể lệ', () => { if (chips.classList.toggle('hidden')) return; chips.replaceChildren(ruleChips(this.rule ?? { secs: 300, goal: 10 }, (r) => e.law(r))); chips.scrollIntoView({ block: 'nearest' }); }, 'btn hidden');
    foot.append(this.rematch, button('Đổi nhân vật', () => e.swap(), 'btn'), this.rules, button(e.home, () => e.quit(), 'btn'));
    this.next.setAttribute('role', 'status');
    p.append(head, list, chips, this.next, foot); this.root.replaceChildren(p); this.root.classList.remove('hidden');
    // Bảng bật lên ngay dưới ngón tay đang bấm né, bấm chiêu: nút đợi một nhịp mới ăn, kẻo lỡ tay rời đài hay bỏ qua bảng
    const all = [...foot.querySelectorAll('button')]; for (const b of all) b.disabled = true;
    clearTimeout(this.wake); this.wake = window.setTimeout(() => { this.awake = true; this.key = ''; for (const b of all) b.disabled = false; this.rematch.focus({ preventScroll: true }); }, 900);
  }
  tick(t: BoutTick): void {
    if (!this.end) return;
    if (t.res && t.res !== this.end.res) { if (packResult(t.res) !== packResult(this.end.res)) this.show({ ...this.end, res: t.res }); else this.end.res = t.res; }
    const key = JSON.stringify({ ...t, res: null });
    if (key === this.key) return;
    this.key = key; this.rule = t.rule;
    const [n, all] = t.votes;
    this.next.textContent = all < 2 ? 'Mọi người đã rời đài. Trận mới sẽ mở khi có người tới.' : `Trận sau: ${ruleText(t.rule)}. ${t.rest > 0 ? `Bắt đầu sau ${t.rest} giây` : t.rest < 0 ? 'Đang chờ chủ phòng' : 'Sắp bắt đầu'}${n ? `, ${n}/${all} người đã sẵn sàng` : ''}.`;
    this.rematch.textContent = t.ready ? 'Đang chờ' : 'Đấu lại'; this.rematch.disabled = t.ready || !this.awake;
    this.rules.classList.toggle('hidden', !t.keeper);
  }
}
