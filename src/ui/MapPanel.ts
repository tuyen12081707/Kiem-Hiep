import { TOUCH } from '../engine/device';
import type { MapFrame } from '../world/mapShot';
import type { StageId } from './AtlasPanel';

export type MarkKind = 'fight' | 'boss' | 'portal' | 'shrine' | 'folk' | 'view' | 'place';
export interface MapMark { kind: MarkKind; x: number; z: number; label: string; /** Trận đã dọn. */ done?: boolean; /** Nơi cần tới tiếp theo. */ next?: boolean }
export interface MapView { title: string; sub: string; frame: MapFrame; picture: HTMLCanvasElement; /** Đường chính và các nhánh. */ trails: { x: number; z: number }[][]; marks: MapMark[] }
export interface MapStage { id: StageId; no: number; name: string; desc: string; lock: string; done: boolean; boss: string; css: string; here: boolean }
export interface MapDot { x: number; z: number; name?: string }

const SVG = 'http://www.w3.org/2000/svg';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const sv = (tag: string, a: Record<string, string | number>): SVGElement => { const e = document.createElementNS(SVG, tag); for (const k in a) e.setAttribute(k, String(a[k])); return e; };
const ICON: Record<MarkKind, string> = {
  fight: '<path d="M5 5l9 9M19 5l-9 9M8 16l-3 3M16 16l3 3M6 14l4 4M18 14l-4 4"/>', boss: '<path d="M12 3c-5 0-8 3.4-8 7.6 0 2.7 1.3 4.6 3 5.7V20h10v-3.7c1.7-1.1 3-3 3-5.7C20 6.4 17 3 12 3zM9 10.5v1.5M15 10.5v1.5M10.5 20v-2.5M13.5 20v-2.5"/>',
  portal: '<circle cx="12" cy="12" r="8"/><path d="M12 7c3 0 5 2 5 5s-3 4-5 3-1-4 1-3"/>', shrine: '<path d="M4 19h16M6 19c0-4 3-5 6-5s6 1 6 5M12 14V9M12 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"/>',
  folk: '<path d="M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20c0-4 3-6.5 7-6.5s7 2.5 7 6.5"/>', view: '<path d="M4 11l8-6 8 6M6 11v8M18 11v8M4 19h16M10 19v-5h4v5"/>', place: '<path d="M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',
};
/** Chỗ mười ba màn trên bức họa thiên hạ, khung 1200 x 560. */
const SPOTS: readonly [number, number][] = [[110, 440], [235, 345], [345, 215], [470, 300], [420, 440], [570, 470], [690, 390], [615, 250], [735, 150], [870, 215], [850, 370], [985, 440], [1090, 260]];

/** Bản đồ mở bằng phím M: khu đang đứng chụp từ trên cao, và bức họa mười ba màn. */
export class MapPanel {
  readonly root = el('section', 'screen veil mapscreen hidden');
  private readonly board = el('div', 'mapboard');
  private view: MapView | null = null;
  private stages: MapStage[] = [];
  private tab: 'here' | 'world' = 'here';
  private pick: StageId | null = null;
  private me: HTMLElement | null = null;
  private crowd: HTMLElement[] = [];
  constructor(private readonly cb: { close(): void; walk(x: number, z: number, label: string): void; travel(id: StageId): void }) {
    this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', 'Bản đồ');
    this.root.addEventListener('pointerdown', (e) => { if (e.target === this.root) this.cb.close(); });
  }
  get shown(): boolean { return !this.root.classList.contains('hidden'); }
  open(view: MapView | null, stages: MapStage[]): void { this.view = view; this.stages = stages; this.tab = view ? 'here' : 'world'; this.pick = stages.find((s) => s.here)?.id ?? stages.find((s) => !s.done && !s.lock)?.id ?? null; this.root.classList.remove('hidden'); this.draw(); }
  hide(): void { this.root.classList.add('hidden'); this.view = null; this.me = null; this.crowd = []; this.board.replaceChildren(); }
  private btn(t: string, run: () => void, cls = 'btn'): HTMLButtonElement { const b = el('button', cls, t); b.type = 'button'; b.addEventListener('click', run); return b; }
  private draw(): void {
    const p = el('div', 'mapsheet'), head = el('header'), tabs = el('div', 'maptabs'), tab = (id: 'here' | 'world', t: string): HTMLButtonElement => { const b = this.btn(t, () => { this.tab = id; this.draw(); }, `btn${this.tab === id ? ' on' : ''}`); b.setAttribute('aria-pressed', String(this.tab === id)); return b; };
    if (this.view) tabs.append(tab('here', 'Khu này'));
    if (this.stages.length) tabs.append(tab('world', 'Thiên hạ'));
    const here = this.tab === 'here' && this.view, title = el('div'); title.append(el('h2', '', here ? here.title : 'Thiên Hạ Đồ'), el('p', '', here ? here.sub : `Đã qua ${this.stages.filter((s) => s.done).length}/${this.stages.length} màn`));
    head.append(title, tabs, this.btn(TOUCH ? 'Đóng' : 'Đóng (M)', () => this.cb.close(), 'btn mapshut'));
    this.me = null; this.crowd = []; this.board.replaceChildren(); this.board.className = 'mapboard';
    p.append(head, this.board);
    if (here) { this.drawHere(here); p.append(this.legend(here)); } else this.drawWorld(p);
    this.root.replaceChildren(p);
  }
  // ───────────── Khu đang đứng ─────────────
  private at(x: number, z: number): [number, number] { const f = (this.view as MapView).frame; return [((z - f.z0) / (f.z1 - f.z0)) * 100, ((f.x1 - x) / (f.x1 - f.x0)) * 100]; }
  private pin(e: HTMLElement, x: number, z: number): void { const [l, t] = this.at(x, z); e.style.left = `${l.toFixed(2)}%`; e.style.top = `${t.toFixed(2)}%`; }
  private drawHere(v: MapView): void {
    const { frame: f } = v, w = f.z1 - f.z0, h = f.x1 - f.x0, land = el('div', 'mapland'), svg = sv('svg', { viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    land.style.setProperty('--ratio', String(w / h));
    for (const t of v.trails) { const d = t.map((n, i) => `${i ? 'L' : 'M'}${(n.z - f.z0).toFixed(1)} ${(f.x1 - n.x).toFixed(1)}`).join(''); svg.append(sv('path', { d, class: 'under' }), sv('path', { d, class: 'trail' })); }
    land.append(v.picture, svg);
    land.addEventListener('click', (e) => { if (e.target !== land && !(e.target instanceof HTMLCanvasElement) && !(e.target instanceof SVGElement)) return; const r = land.getBoundingClientRect(); this.cb.walk(f.x1 - ((e.clientY - r.top) / r.height) * h, f.z0 + ((e.clientX - r.left) / r.width) * w, ''); });
    for (const m of v.marks) {
      const b = this.btn('', () => this.cb.walk(m.x, m.z, m.label), `mark ${m.kind}${m.done ? ' done' : ''}${m.next ? ' next' : ''}`);
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${m.done ? '<path d="M5 13l5 5 9-11"/>' : ICON[m.kind]}</svg>`; b.append(el('span', '', m.label)); b.setAttribute('aria-label', `Tới ${m.label}`);
      this.pin(b, m.x, m.z); land.append(b);
    }
    this.me = el('i', 'mapme'); this.me.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l7 19-7-5-7 5z"/></svg>'; land.append(this.me);
    this.board.append(land);
  }
  private legend(v: MapView): HTMLElement {
    const l = el('footer'), names: Record<MarkKind, string> = { fight: 'Trận đánh', boss: 'Boss', portal: 'Cổng', shrine: 'Bồ đoàn', folk: 'Người giao việc', view: 'Đài ngắm cảnh', place: 'Nơi chốn' };
    for (const k of new Set(v.marks.map((m) => m.kind))) { const s = el('span'); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`; s.append(names[k]); l.append(s); }
    l.append(el('em', '', `${TOUCH ? 'Chạm' : 'Bấm'} một chỗ trên bản đồ để tự chạy tới`));
    return l;
  }
  /** Mỗi khung hình: mũi tên của mình và chấm của người khác. */
  track(x: number, z: number, yaw: number, others: readonly MapDot[]): void {
    if (!this.me || !this.view) return;
    this.pin(this.me, x, z); this.me.style.transform = `translate(-50%, -50%) rotate(${(90 - (yaw * 180) / Math.PI).toFixed(1)}deg)`;
    while (this.crowd.length < others.length) { const d = el('i', 'mate'); d.append(el('span')); this.crowd.push(d); this.me.parentElement?.append(d); }
    this.crowd.forEach((d, i) => { const o = others[i]; d.classList.toggle('hidden', !o); if (!o) return; this.pin(d, o.x, o.z); const s = d.firstElementChild as HTMLElement; if (s.textContent !== (o.name ?? '')) s.textContent = o.name ?? ''; });
  }
  // ───────────── Bức họa thiên hạ ─────────────
  private drawWorld(sheet: HTMLElement): void {
    const box = el('div', 'mapworld'), svg = sv('svg', { viewBox: '0 0 1200 560', 'aria-hidden': 'true', preserveAspectRatio: 'none' });
    let seed = 11; const r = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const wash = (d: string, o: number, cls = 'ink'): void => { svg.append(sv('path', { d, class: cls, opacity: o })); };
    // Ba lớp núi từ xa tới gần, chừa chỗ quanh từng màn
    for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 15; i++) {
      const x = r() * 1200, y = 90 + layer * 165 + r() * 90, w = 60 + r() * 80, h = 45 + r() * 75;
      if (SPOTS.some(([a, b]) => Math.hypot(a - x, (b - y + h * 0.4) * 1.2) < 74)) continue;
      const k = (r() - 0.5) * w * 0.4, d = `M${x - w} ${y}Q${x - w * 0.45} ${y - h * 0.55} ${x + k} ${y - h}Q${x + w * 0.4} ${y - h * 0.45} ${x + w} ${y}Q${x} ${y - h * 0.12} ${x - w} ${y}Z`;
      wash(d, 0.16 + layer * 0.09); wash(`M${x + k} ${y - h}l${w * 0.16} ${h * 0.4}l${-w * 0.1} ${h * 0.16}M${x + k} ${y - h}l${-w * 0.2} ${h * 0.46}`, 0.35, 'line');
    }
    wash('M0 520C180 470 250 540 400 505S640 545 800 480S1040 520 1200 455', 0.55, 'river'); wash('M300 0C320 90 250 130 180 190S90 300 0 320', 0.4, 'river');
    for (let i = 0; i < 11; i++) { const x = r() * 1200, y = r() * 540; wash(`M${x} ${y}q22 -20 46 -6q26 -22 52 0q30 -8 40 12h-150q-8 -8 12 -6z`, 0.34, 'cloud'); }
    const road = SPOTS.map(([x, y], i) => { if (!i) return `M${x} ${y}`; const [a, b] = SPOTS[i - 1]; return `Q${(a + x) / 2 + (y - b) * 0.22} ${(b + y) / 2 - (x - a) * 0.22} ${x} ${y}`; });
    this.stages.forEach((s, i) => { if (i) { const [a, b] = SPOTS[i - 1]; svg.append(sv('path', { d: `M${a} ${b}${road[i]}`, class: `road${s.lock ? ' shut' : ''}` })); } });
    box.append(svg);
    for (const [i, s] of this.stages.entries()) {
      const b = this.btn('', () => { this.pick = s.id; this.draw(); }, `mapstop${s.done ? ' done' : ''}${s.lock ? ' shut' : ''}${s.here ? ' now' : ''}${s.id === this.pick ? ' on' : ''}`);
      b.append(el('b', '', String(s.no)), el('span', '', s.name)); b.style.left = `${(SPOTS[i][0] / 1200) * 100}%`; b.style.top = `${(SPOTS[i][1] / 560) * 100}%`; b.style.setProperty('--c', s.css); b.setAttribute('aria-pressed', String(s.id === this.pick));
      box.append(b);
    }
    this.board.append(box);
    const s = this.stages.find((q) => q.id === this.pick), foot = el('footer', 'fact');
    if (s) { const say = el('div'); say.append(el('b', '', `${s.no}. ${s.name}`), el('p', '', `${s.desc}${s.boss ? ` Boss: ${s.boss}.` : ''}`)); const go = this.btn(s.here ? 'Đang ở đây' : s.lock || (s.done ? 'Đi lại màn này' : 'Đi tới'), () => this.cb.travel(s.id), 'btn go'); go.disabled = s.here || !!s.lock; foot.append(say, go); }
    sheet.append(foot);
  }
}
