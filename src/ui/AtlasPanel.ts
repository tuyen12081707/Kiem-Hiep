import { ENEMIES, REALMS } from '../core/balance';
import { GRIT, gritText, caveBosses, caveFoe, CAVES, STORY_IDS, storyShut, type CaveId } from '../core/cave';
import type { EnemyKind } from '../core/types';
import type { Progress } from '../engine/SaveStore';

/** Ba màn chính đi trước mười màn của hành trình mới. */
export const MAIN = [
  { id: 'bamboo', name: 'Trúc Lâm', desc: 'Rừng trúc đầy sơn tặc, bước chân đầu tiên của người cầm kiếm.', css: '#9fd08a', boss: null },
  { id: 'temple', name: 'Cổ Tự Hoang Phế', desc: 'Ba tầng sân rêu phong, Hộ Pháp canh cửa cuối.', css: '#d8c28a', boss: 'ironPalm' },
  { id: 'huashan', name: 'Hoa Sơn Chi Đỉnh', desc: 'Đài đá giữa biển mây, Kiếm Tôn đợi dưới huyết nguyệt.', css: '#ff9a7d', boss: 'bloodSwordLord' },
] as const satisfies readonly { id: string; name: string; desc: string; css: string; boss: EnemyKind | null }[];
export type MainId = (typeof MAIN)[number]['id'];
export type StageId = MainId | CaveId;
/** Số thứ tự của một màn trong cả hành trình, tính từ 1. */
export const stageNo = (id: CaveId): number => MAIN.length + (CAVES[id].story ?? 0);
export const stageName = (id: CaveId): string => `Màn ${stageNo(id)}: ${CAVES[id].name}`;
/** Đã phá đảo ba màn chính lần nào chưa. */
export const beaten = (p: Progress): boolean => p.loops > 0 || p.cycle > 0 || STORY_IDS.some((id) => p.trips[id]);
/** Đã đi tới màn chính thứ mấy, tính từ 0. */
const reached = (p: Progress): number => (beaten(p) || p.finished ? MAIN.length - 1 : MAIN.reduce((n, m, i) => (p.area === m.id || p.cleared.some((c) => c.startsWith(`${m.id}:`)) ? Math.max(n, i) : n), 0));
/** Vì sao màn này chưa vào được. Rỗng là vào được. */
export function stageLock(id: CaveId, p: Progress): string {
  const why = storyShut(id, p), i = STORY_IDS.indexOf(id);
  return why === 'main' ? 'Hạ Huyết Ma Kiếm Tôn trước' : why === 'prev' ? `Qua ${CAVES[STORY_IDS[i - 1]].name} trước` : why === 'realm' ? `Cần ${REALMS[CAVES[id].realm].name}` : '';
}

interface Stage { id: StageId; no: number; name: string; desc: string; twist: string; css: string; lock: string; done: boolean; boss: string; prize: string; /** Tầng khổ luyện đang có. */ grit?: number }
export function stagesOf(p: Progress): Stage[] {
  const far = reached(p), won = beaten(p);
  return [
    ...MAIN.map((m, i): Stage => ({ id: m.id, no: i + 1, name: m.name, desc: m.desc, twist: '', css: m.css, lock: i > far ? `Qua ${MAIN[i - 1].name} trước` : '', done: won || i < far, boss: m.boss ? ENEMIES[m.boss].name : '', prize: 'Địch hồi sinh, đánh lại vẫn rơi Linh Thạch.' })),
    ...STORY_IDS.map((id): Stage => ({ id, no: stageNo(id), name: CAVES[id].name, desc: CAVES[id].desc, twist: CAVES[id].twist, css: CAVES[id].css, lock: stageLock(id, p), done: !!p.trips[id], grit: p.grit[id] ?? 0, boss: [...new Set(caveBosses(id).map((k) => caveFoe(id, ENEMIES[k]).name))].join(', '), prize: p.trips[id] ? 'Đã qua một lần, đi lại được thưởng như bí cảnh.' : `Lần đầu qua màn: rương đầy, món đồ tốt, 3 Linh Ngọc và thêm ${30 * (CAVES[id].story ?? 0)} Linh Thạch.` })),
  ];
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
/** Thiên Hạ Đồ: mười ba màn của hành trình, chọn màn nào đã mở để đi. */
export class AtlasPanel {
  readonly root = el('section', 'screen veil hidden');
  private pick: StageId = 'bamboo';
  constructor(private readonly go: (id: StageId) => void) {}
  /** at: màn đang muốn xem. Không có thì chọn màn mới nhất đi được. */
  open(p: Progress, why = '', at: StageId | null = null): void {
    const l = stagesOf(p);
    this.pick = at ?? (l.find((s) => !s.done && !s.lock) ?? l.filter((s) => !s.lock).at(-1) ?? l[0]).id;
    this.draw(l, why);
    this.root.classList.remove('hidden');
    (this.root.querySelector('.cavecard.on') as HTMLElement | null)?.scrollIntoView({ block: 'nearest' });
  }
  hide(): void { this.root.classList.add('hidden'); }
  private draw(l: Stage[], why: string): void {
    const p = el('div', 'panel duel cave atlas'), row = el('div', 'caves'), side = el('div', 'caveside'), fact = el('div', 'cavefact'), say = el('div'), note = el('p', 'note bad', why), old = this.root.querySelector('.caves')?.scrollTop ?? 0;
    const btn = (t: string, run: () => void, cls = 'btn'): HTMLButtonElement => { const b = el('button', cls, t); b.type = 'button'; b.addEventListener('click', run); return b; };
    note.setAttribute('role', 'status');
    for (const s of l) {
      const on = s.id === this.pick, b = btn('', () => { this.pick = s.id; this.draw(l, ''); }, `cavecard${on ? ' on' : ''}${s.done ? ' done' : ''}${s.lock ? ' shut' : ''}`);
      b.style.setProperty('--c', s.css); b.setAttribute('aria-pressed', String(on));
      b.append(el('b', '', `${s.no}. ${s.name}`), el('span', '', s.lock || (s.grit ? `Khổ luyện ${s.grit}/${GRIT.max}` : s.done ? 'Đã qua' : 'Đang chờ bạn')));
      row.append(b);
    }
    const s = l.find((x) => x.id === this.pick) ?? l[0], go = btn(s.done ? 'Đi lại màn này' : 'Vào màn', () => this.go(s.id), 'btn go');
    fact.style.setProperty('--c', s.css);
    say.append(el('b', '', s.name), el('p', '', s.desc), ...(s.twist ? [el('p', 'twist', s.twist)] : []), ...(s.grit ? [el('p', 'grit', `Khổ luyện: ${gritText(s.grit)}.`)] : []));
    fact.append(say, el('small', '', `${s.boss ? `Boss: ${s.boss}. ` : ''}${s.prize}`));
    go.disabled = !!s.lock;
    side.append(fact, go, ...(why || s.lock ? [why ? note : el('p', 'note bad', `${s.lock}.`)] : []), btn('Quay lại', () => this.hide()));
    p.append(el('h2', '', `Thiên Hạ Đồ ${l.filter((x) => x.done).length}/${l.length}`), el('p', 'lead', 'Mỗi màn một vùng đất, một kẻ trấn giữ. Màn sau mạnh hơn màn trước.'), row, side);
    this.root.replaceChildren(p);
    row.scrollTop = old;
  }
}
