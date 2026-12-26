import { cleanName, randomName } from '../core/build';
import { CAVE, GRIT, gritText, caveBosses, caveFoe, CAVES, CAVE_IDS, topGrade, type CaveId } from '../core/cave';
import { ENEMIES, REALMS } from '../core/balance';
import { cleanRoom } from '../net/wire';
import type { Progress } from '../engine/SaveStore';

export interface CaveTrip { how: 'solo' | 'make' | 'join' | /** Công phá linh địa, đi một mình. */ 'war' | /** Hai đạo lữ, ai tới trước thì dẫn đội. */ 'pair' | /** Thiên Yêu: tự ghép với người cùng tầm, không ai thì đi một mình. */ 'raid'; c: CaveId; g: number; room: string }
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const KEY = 'than-kiem-luc.bicanh';
/** Bí cảnh và bậc chọn lần trước, cũng là nơi rủ người khác tới từ Tiên Thành. */
export function lastTrip(realm: number): { c: CaveId; g: number } {
  let c: CaveId = 'truc', g = 1;
  try { const d = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { c?: string; g?: number }; if (d.c && Object.hasOwn(CAVES, d.c)) c = d.c as CaveId; if (Number.isInteger(d.g)) g = d.g as number; } catch { /* chưa chọn lần nào */ }
  if (CAVES[c].realm > realm || !CAVE_IDS.includes(c)) c = 'truc';
  return { c, g: Math.max(1, Math.min(topGrade(realm), g)) };
}
/** Chọn bí cảnh, chọn bậc, đi một mình hoặc lập đội. */
export class CavePanel {
  readonly root = el('section', 'screen veil hidden');
  private busy = false;
  /** Chỗ đang cuộn tới trong danh sách, giữ lại khi vẽ lại. */
  private keep = 0;
  private pick = { c: 'truc' as CaveId, g: 1 };
  constructor(private readonly go: (t: CaveTrip, name: string) => Promise<string | null>) {}
  open(save: Progress, online: boolean, why = ''): void {
    this.pick = lastTrip(save.realm);
    this.draw(save, online, why);
    this.root.classList.remove('hidden');
  }
  hide(): void { this.busy = false; this.root.classList.add('hidden'); }
  private draw(save: Progress, online: boolean, why: string): void {
    const p = el('div', 'panel duel cave'), row = el('div', 'caves'), note = el('p', 'note bad', why), top = topGrade(save.realm), day = Math.floor(Date.now() / 86400_000), left = CAVE.richPerDay - (save.caves.day === day ? Math.min(CAVE.richPerDay, save.caves.n) : 0);
    note.setAttribute('role', 'status');
    const btn = (t: string, run: () => void, cls = 'btn'): HTMLButtonElement => { const b = el('button', cls, t); b.type = 'button'; b.addEventListener('click', run); return b; };
    for (const id of CAVE_IDS) {
      const d = CAVES[id], shut = d.realm > save.realm, best = save.trips[id] ?? 0, b = btn('', () => { this.pick.c = id; this.keep = row.scrollTop; this.draw(save, online, ''); }, `cavecard${this.pick.c === id ? ' on' : ''}${best ? ' done' : ''}`);
      b.style.setProperty('--c', d.css); b.disabled = shut; b.setAttribute('aria-pressed', String(this.pick.c === id));
      b.append(el('b', '', d.name), el('span', '', shut ? `Cần ${REALMS[d.realm].name}` : best ? `Đã dẹp bậc ${best}` : save.grit[id] ? `Khổ luyện ${save.grit[id]}/${GRIT.max}` : 'Chưa dẹp lần nào'));
      row.append(b);
    }
    const now = CAVES[this.pick.c], fact = el('div', 'cavefact'), say = el('div');
    fact.style.setProperty('--c', now.css);
    say.append(el('b', '', now.name), el('p', '', now.desc), el('p', 'twist', now.twist), el('p', 'grit', save.grit[this.pick.c] ? `Khổ luyện ${save.grit[this.pick.c]}/${GRIT.max}: ${gritText(save.grit[this.pick.c] ?? 0)}.` : 'Nơi này khó, ít ai qua ngay lần đầu. Mỗi lần ngã xuống được một tầng khổ luyện, vào lại sẽ mạnh hơn.'));
    fact.append(say, el('small', '', `Boss: ${[...new Set(caveBosses(this.pick.c).map((k) => caveFoe(this.pick.c, ENEMIES[k]).name))].join(', ')}.${save.trips[this.pick.c] ? '' : ` Lần đầu dẹp được thêm ${CAVE.first * 100}% tu vi cảnh giới và một Linh Ngọc.`}`));
    const side = el('div', 'caveside'), grade = el('div', 'grade'), slide = el('input'), out = el('b', '', `Bậc ${this.pick.g}`);
    slide.type = 'range'; slide.min = '1'; slide.max = String(top); slide.value = String(this.pick.g); slide.setAttribute('aria-label', 'Bậc của bí cảnh');
    slide.addEventListener('input', () => { this.pick.g = Number(slide.value); out.textContent = `Bậc ${slide.value}`; });
    grade.append(out, slide, el('small', '', `Bậc cao thì địch mạnh, rương đầy hơn. Đang mở tới bậc ${top}, đột phá để mở thêm.`));
    const name = save.name || randomName('m'), run = async (t: Omit<CaveTrip, 'c' | 'g'>): Promise<void> => {
      if (this.busy) return;
      this.busy = true;
      try { localStorage.setItem(KEY, JSON.stringify(this.pick)); } catch { /* không nhớ được thì thôi */ }
      note.classList.remove('bad'); note.textContent = t.how === 'solo' ? 'Đang mở bí cảnh…' : 'Đang tìm đội…';
      const e = await this.go({ ...t, ...this.pick }, cleanName(name) || 'Vô Danh');
      this.busy = false;
      note.classList.add('bad'); note.textContent = e ?? '';
    };
    const acts = el('div', 'two'); acts.append(btn('Đi một mình', () => void run({ how: 'solo', room: '' }), 'btn go'), ...(online ? [btn('Lập đội ba người', () => void run({ how: 'make', room: '' }), 'btn go')] : []));
    const field = el('div', 'field'), code = el('input'); code.maxLength = 12; code.autocomplete = 'off'; code.placeholder = 'mã đội bạn gửi'; code.id = 'cave-code';
    code.value = cleanRoom(new URLSearchParams(location.search).get('bicanh') ?? '');
    const lab = el('label', '', 'Mã đội'); lab.htmlFor = 'cave-code';
    field.append(lab, code, btn('Vào đội', () => { const r = cleanRoom(code.value); if (r.length < 3) note.textContent = 'Mã đội cần ít nhất 3 chữ hoặc số.'; else void run({ how: 'join', room: r }); }));
    p.append(el('h2', '', `Bí Cảnh ${CAVE_IDS.filter((id) => save.trips[id]).length}/${CAVE_IDS.length}`), el('p', 'lead', left ? `Rương đầy hôm nay còn ${left} lượt. Sau đó vẫn đi được, phần thưởng ít hơn.` : 'Hôm nay đã mở hết rương đầy, đi tiếp vẫn được phần thưởng nhỏ.'), row, side);
    side.append(fact, grade, acts, ...(online ? [field] : []), note, btn('Quay lại', () => { if (!this.busy) this.hide(); }));
    this.root.replaceChildren(p);
    row.scrollTop = this.keep;
    if (!this.keep) (row.querySelector('.on') as HTMLElement | null)?.scrollIntoView({ block: 'nearest' });
  }
}
/** Một dòng trong khung đội. */
export interface MateRow { name: string; realm: number; hp: number; alive: boolean; lead: boolean; me: boolean; /** Giây còn lại trước khi đứng dậy. */ down: number; note?: string }
export function renderParty(box: HTMLElement, list: MateRow[] | null): void {
  box.classList.toggle('hidden', !list?.length);
  if (!list) return;
  const key = JSON.stringify(list.map((r) => [r.name, Math.round(r.hp * 50), r.alive, r.lead, Math.ceil(r.down), r.note]));
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.replaceChildren(...list.map((r) => {
    const li = el('li', `${r.me ? 'me' : ''}${r.alive ? '' : ' down'}`), bar = el('i'), u = el('u');
    u.style.transform = `scaleX(${Math.max(0, Math.min(1, r.hp)).toFixed(3)})`; bar.append(u);
    li.append(el('span', '', r.name), el('small', '', r.alive ? r.note ? r.note : r.lead ? 'Trưởng đội' : REALMS[r.realm]?.name ?? '' : r.down > 0 ? `Ngã xuống, dậy sau ${Math.ceil(r.down)}` : 'Ngã xuống'), bar);
    return li;
  }));
}
