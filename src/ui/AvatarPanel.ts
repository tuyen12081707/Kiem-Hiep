import { BEARDS, BROWS, defaultAvatar, FACE_LABELS, HAIR_NAMES, HAIR_STYLES, MARKS, OUTFITS, PALETTES, randomAvatar, type Avatar } from '../entities/Avatar';

export interface AvatarCallbacks {
  /** Chỉ đổi thanh trượt khuôn mặt (nhẹ) hoặc đổi cả diện mạo. */
  change(a: Avatar, faceOnly: boolean): void;
  done(a: Avatar): void;
  cancel(): void;
  view(v: { yaw?: number; close?: boolean }): void;
}
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const css = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
const copy = (a: Avatar): Avatar => ({ ...a, face: { ...a.face } });

/** Màn "Dung Mạo": tạo khuôn mặt, tóc, y phục. Chỉ hiển thị và báo thay đổi, việc dựng hình do Game lo. */
export class AvatarPanel {
  readonly root = h('section', 'screen avatar hidden');
  private avatar: Avatar = defaultAvatar();
  /** Nhớ diện mạo từng giới tính để đổi qua lại không mất công chỉnh. */
  private readonly memory: Partial<Record<'m' | 'f', Avatar>> = {};
  private tab = 0;
  private doneLabel = '';
  constructor(private readonly cb: AvatarCallbacks) {
    let drag: number | null = null;
    this.root.addEventListener('pointerdown', (e) => { if (e.target === this.root) { drag = e.clientX; this.root.setPointerCapture(e.pointerId); } });
    this.root.addEventListener('pointermove', (e) => { if (drag !== null) { this.cb.view({ yaw: (e.clientX - drag) * 0.009 }); drag = e.clientX; } });
    for (const k of ['pointerup', 'pointercancel'] as const) this.root.addEventListener(k, () => { drag = null; });
  }
  open(a: Avatar, doneLabel: string): void {
    this.avatar = copy(a);
    delete this.memory.m; delete this.memory.f;
    this.doneLabel = doneLabel;
    this.tab = 0;
    this.root.classList.remove('hidden');
    this.render();
    this.preview(false);
    this.cb.view({ close: true });
  }
  close(): void { this.root.classList.add('hidden'); }
  get isOpen(): boolean { return !this.root.classList.contains('hidden'); }

  private set(patch: Partial<Avatar>): void { Object.assign(this.avatar, patch); this.preview(false); this.render(); }
  /** Lúc nặn mặt thì tạm cất nón cho khỏi che mặt và tóc. */
  private preview(faceOnly: boolean): void { const a = copy(this.avatar); if (this.tab < 2) a.hat = false; this.cb.change(a, faceOnly); }
  private button(label: string, fn: () => void, cls = '', pressed?: boolean): HTMLButtonElement {
    const b = h('button', cls, label);
    b.type = 'button';
    if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
    b.addEventListener('click', fn);
    return b;
  }
  private choices(title: string, names: readonly string[], at: number, pick: (i: number) => void): HTMLElement {
    const g = h('div', 'field'), row = h('div', 'chips');
    names.forEach((n, i) => row.append(this.button(n, () => pick(i), '', i === at)));
    g.append(h('h3', '', title), row);
    return g;
  }
  private swatches(title: string, colors: readonly number[], at: number, pick: (i: number) => void): HTMLElement {
    const g = h('div', 'field'), row = h('div', 'swatches');
    colors.forEach((c, i) => {
      const b = this.button('', () => pick(i), 'swatch', i === at);
      b.style.setProperty('--c', css(c));
      b.setAttribute('aria-label', `${title} ${i + 1}`);
      row.append(b);
    });
    g.append(h('h3', '', title), row);
    return g;
  }
  private render(): void {
    const a = this.avatar, body = h('div', 'body'), panel = h('div', 'panel dungmao');
    if (this.tab === 0) {
      body.append(this.choices('Hiệp khách', ['Nam', 'Nữ'], a.sex === 'm' ? 0 : 1, (i) => {
        const sex = i === 0 ? 'm' : 'f';
        if (sex === a.sex) return;
        this.memory[a.sex] = copy(a);
        this.avatar = this.memory[sex] ?? { ...defaultAvatar(sex), outfit: a.outfit, hat: a.hat, cape: a.cape };
        this.set({});
      }));
      for (const { group, keys } of FACE_LABELS) {
        const g = h('div', 'field');
        g.append(h('h3', '', group));
        for (const [k, label] of keys) {
          const l = h('label', 'slide'), i = h('input');
          i.type = 'range'; i.min = '-1'; i.max = '1'; i.step = '0.02'; i.value = String(a.face[k]); i.dataset.key = k;
          i.addEventListener('input', () => { a.face[k] = Number(i.value); this.preview(true); });
          l.append(h('span', '', label), i);
          g.append(l);
        }
        body.append(g);
      }
    } else if (this.tab === 1) {
      body.append(
        this.swatches('Màu da', PALETTES.skin, a.skin, (i) => this.set({ skin: i })), this.swatches('Màu mắt', PALETTES.eye, a.eyeColor, (i) => this.set({ eyeColor: i })), this.swatches('Màu môi', PALETTES.lip, a.lip, (i) => this.set({ lip: i })),
        this.choices('Lông mày', BROWS, a.brow, (i) => this.set({ brow: i })), this.choices('Dấu ấn', MARKS, a.mark, (i) => this.set({ mark: i })));
      if (a.sex === 'm') body.append(this.choices('Râu', BEARDS, a.beard, (i) => this.set({ beard: i })));
    } else {
      body.append(
        this.choices('Kiểu tóc', HAIR_STYLES.map((k) => HAIR_NAMES[k]), HAIR_STYLES.indexOf(a.hair), (i) => this.set({ hair: HAIR_STYLES[i] })), this.swatches('Màu tóc', PALETTES.hair, a.hairColor, (i) => this.set({ hairColor: i })),
        this.choices('Y phục', OUTFITS.map((o) => o.name), a.outfit, (i) => this.set({ outfit: i })),
        this.choices('Nón lá', ['Không', 'Đội'], a.hat ? 1 : 0, (i) => this.set({ hat: i === 1 })), this.choices('Áo choàng', ['Không', 'Khoác'], a.cape ? 1 : 0, (i) => this.set({ cape: i === 1 })));
    }
    const tabs = h('div', 'tabs');
    ['Khuôn mặt', 'Trang điểm', 'Tóc và y phục'].forEach((n, i) => tabs.append(this.button(n, () => { this.tab = i; this.render(); this.cb.view({ close: i < 2 }); if (a.hat) this.preview(false); }, '', i === this.tab)));
    const foot = h('footer');
    foot.append(this.button('Ngẫu nhiên', () => { this.avatar = randomAvatar(a.sex); this.set({}); }, 'btn'), this.button('Mặc định', () => { this.avatar = defaultAvatar(a.sex); this.set({}); }, 'btn'),
      this.button('Quay lại', () => this.cb.cancel(), 'btn'), this.button(this.doneLabel, () => this.cb.done(copy(this.avatar)), 'btn go'));
    panel.append(h('h2', '', 'Dung Mạo'), tabs, body, foot);
    const scroll = this.root.querySelector('.body')?.scrollTop ?? 0, same = this.root.dataset.tab === String(this.tab);
    this.root.dataset.tab = String(this.tab);
    this.root.replaceChildren(panel, h('p', 'tip', 'Kéo chuột trên nhân vật để xoay'));
    if (same) body.scrollTop = scroll;
  }
}
