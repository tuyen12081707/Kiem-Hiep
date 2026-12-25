import { TOUCH } from '../engine/device';
import { cleanName, ODD_ROOTS, PATHS, PATH_IDS, RADAR, buildMods, radar, randomName, rollRoots, ROOT_BONUS, rootName, type PathId, type Roots } from '../core/build';
import { ELEMENT_INFO } from '../core/balance';
import { PATH_ICONS, TOUCH_ICONS } from './icons';
import { BEARDS, BROWS, defaultAvatar, FACE_LABELS, HAIR_NAMES, HAIR_STYLES, MARKS, OUTFITS, PALETTES, PRESETS, randomAvatar, REGALIA_NAMES, type Avatar } from '../entities/Avatar';

import { FaceError, readPortrait, type Portrait } from './faceImport';

/** Lựa chọn đường tu. null nghĩa là chỉ sửa dung mạo. */
export interface Setup { path: PathId; roots: Roots; name: string }
export interface AvatarCallbacks {
  /** Chỉ đổi thanh trượt khuôn mặt (nhẹ) hoặc đổi cả diện mạo. */
  change(a: Avatar, faceOnly: boolean): void;
  done(a: Avatar, setup: Setup | null): void;
  cancel(): void;
  view(v: { yaw?: number; close?: boolean; hero?: boolean }): void;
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
  private setup: Setup | null = null;
  /** Đang ở màn chọn đường tu, chưa vào phần nặn mặt. */
  private choosing = false;
  private doneLabel = '';
  /** Ảnh đang so, chỉ nằm trong bộ nhớ và bỏ khi đóng màn này. */
  private photo: Portrait | null = null;
  private note = '';
  private busy = false;
  /** Tăng mỗi lần mở, đóng hoặc bỏ ảnh, để kết quả đến muộn không ghi đè. */
  private ticket = 0;
  private readonly picker = h('input');
  constructor(private readonly cb: AvatarCallbacks) {
    this.picker.type = 'file'; this.picker.accept = 'image/*';
    this.picker.addEventListener('change', () => { const f = this.picker.files?.[0]; this.picker.value = ''; if (f) void this.read(f); });
    let drag: number | null = null;
    this.root.addEventListener('pointerdown', (e) => { if (e.target === this.root) { drag = e.clientX; this.root.setPointerCapture(e.pointerId); } });
    this.root.addEventListener('pointermove', (e) => { if (drag !== null) { this.cb.view({ yaw: (e.clientX - drag) * 0.009 }); drag = e.clientX; } });
    for (const k of ['pointerup', 'pointercancel'] as const) this.root.addEventListener(k, () => { drag = null; });
  }
  open(a: Avatar, doneLabel: string, choose: boolean, fresh: boolean): void {
    this.avatar = copy(a);
    this.choosing = choose;
    this.setup = choose ? { path: 'kiem', roots: rollRoots(Math.random), name: randomName(a.sex) } : null;
    // Người chơi cũ lần đầu chọn đường tu: giữ y phục đang mặc cho tới khi tự bấm chọn
    if (fresh) this.wear('kiem');
    this.dropPhoto();
    delete this.memory.m; delete this.memory.f;
    this.doneLabel = doneLabel;
    this.tab = 0;
    this.root.classList.remove('hidden');
    this.render();
    this.preview(false);
    this.cb.view({ close: !choose, hero: choose });
  }
  close(): void { this.root.classList.add('hidden'); this.dropPhoto(); }
  private dropPhoto(): void { this.ticket++; this.photo = null; this.note = ''; this.busy = false; }
  private async read(file: File): Promise<void> {
    this.dropPhoto();
    const t = this.ticket;
    this.busy = true;
    this.render();
    try {
      const p = await readPortrait(file);
      if (t !== this.ticket) return;
      this.photo = p;
      p.apply(this.avatar);
      this.note = 'Đã nặn theo ảnh. Râu, lông mày, kiểu tóc và kính thì chọn thêm ở hai mục bên cạnh.';
    } catch (e) {
      if (t !== this.ticket) return;
      this.note = e instanceof FaceError ? e.message : 'Không đọc được ảnh này. Hãy thử ảnh khác.';
    }
    this.busy = false;
    this.set({});
  }
  private photoField(): HTMLElement {
    const g = h('div', 'field photo'), side = h('div'), row = h('div', 'chips'), b = this.button(this.busy ? 'Đang xem ảnh…' : this.photo ? 'Ảnh khác' : 'Chọn ảnh', () => this.picker.click());
    b.disabled = this.busy;
    row.append(b);
    if (this.photo) { g.append(this.photo.thumb); row.append(this.button('Bỏ ảnh', () => { this.dropPhoto(); this.render(); })); }
    const p = h('p', '', this.note || 'Ảnh nhìn thẳng, rõ mặt. Ảnh chỉ được xem ngay trên máy này, không gửi đi và không lưu lại. Chỉ dùng ảnh của mình hoặc của người đã đồng ý.');
    p.setAttribute('role', 'status');
    side.append(h('h3', '', 'Nặn theo ảnh'), row, p);
    g.append(side);
    return g;
  }
  get isOpen(): boolean { return !this.root.classList.contains('hidden'); }

  private set(patch: Partial<Avatar>): void { Object.assign(this.avatar, patch); this.preview(false); this.render(); }
  /** Lúc nặn mặt thì tạm cất nón cho khỏi che mặt và tóc. */
  private preview(faceOnly: boolean): void { const a = copy(this.avatar); if (this.tab < 2 && !this.choosing) a.hat = false; this.cb.change(a, faceOnly); }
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
  private wear(p: PathId): void { Object.assign(this.avatar, { outfit: PATHS[p].outfit, regalia: PATHS[p].regalia, hat: false, cape: true }); }
  private pickSex(sex: 'm' | 'f'): void {
    const a = this.avatar;
    if (sex === a.sex) return;
    this.memory[a.sex] = copy(a);
    const seen = this.memory[sex];
    this.avatar = { ...(seen ?? defaultAvatar(sex)), outfit: a.outfit, hat: a.hat, cape: a.cape, regalia: a.regalia };
    if (!seen) this.photo?.apply(this.avatar);
    this.set({});
  }
  private toLook(): void { this.choosing = false; this.preview(false); this.cb.view({ close: true, hero: false }); this.render(); }
  private toPaths(): void { this.choosing = true; this.tab = 0; this.preview(false); this.cb.view({ close: false, hero: true }); this.render(); }
  private finish(): void { this.cb.done(copy(this.avatar), this.setup && { ...this.setup, name: cleanName(this.setup.name) || randomName(this.avatar.sex) }); }
  private renderPaths(s: Setup): void {
    const p = PATHS[s.path], left = h('nav', 'paths'), right = h('aside', 'fate'), foot = h('footer', 'enter'), mods = buildMods({ path: s.path, roots: s.roots, talents: [] });
    PATH_IDS.forEach((id) => {
      const b = this.button('', () => { s.path = id; this.wear(id); this.set({}); }, 'path', id === s.path), t = h('span');
      const i = h('i'); i.innerHTML = PATH_ICONS[id];
      t.append(h('b', '', PATHS[id].name), h('small', '', PATHS[id].desc));
      b.append(i, t); left.append(b);
    });
    const sex = h('div', 'chips');
    (['m', 'f'] as const).forEach((x) => sex.append(this.button(x === 'm' ? 'Nam' : 'Nữ', () => this.pickSex(x), '', x === this.avatar.sex)));
    sex.append(this.button('Sửa dung mạo', () => this.toLook(), 'look'));
    left.append(sex);
    // Biểu đồ sáu trục vẽ từ chỉ số thật của đường tu và linh căn
    const at = (k: number, r: number): string => { const a = (k / 6) * Math.PI * 2 - Math.PI / 2; return `${(110 + Math.cos(a) * r).toFixed(1)},${(84 + Math.sin(a) * r).toFixed(1)}`; };
    const chart = h('div', 'radar'), v = radar(mods), hexagon = (r: number): string => [0, 1, 2, 3, 4, 5].map((k) => at(k, r)).join(' ');
    chart.innerHTML = `<svg viewBox="0 0 220 168" role="img" aria-label="${RADAR.map((n, i) => `${n} ${Math.round(v[i] * 100)}`).join(', ')}"><polygon class="web" points="${hexagon(56)}"/><polygon class="web" points="${hexagon(37)}"/><polygon class="web" points="${hexagon(18)}"/><polygon class="area" points="${v.map((x, k) => at(k, x * 56)).join(' ')}"/>${RADAR.map((n, k) => { const [x, y] = at(k, 71).split(','); return `<text x="${x}" y="${Number(y) + 4}">${n}</text>`; }).join('')}</svg>`;
    const title = h('div', 'title-seal'); title.append(h('h2', '', p.name), h('em', '', p.seal));
    const roots = h('div', 'roots'), dots = h('div', 'dots');
    for (const e of s.roots.els) { const d = h('span', '', ELEMENT_INFO[e].name); d.style.setProperty('--c', ELEMENT_INFO[e].css); dots.append(d); }
    const odd = s.roots.odd;
    if (odd) { const d = h('span', 'odd', ODD_ROOTS[odd].name); d.style.setProperty('--c', ODD_ROOTS[odd].css); dots.append(d); }
    const again = this.button('', () => { s.roots = rollRoots(Math.random); this.render(); }, 'dice'); again.innerHTML = TOUCH_ICONS.dice; again.setAttribute('aria-label', 'Thử lại linh căn');
    const line = h('div', 'line'); line.append(h('b', '', rootName(s.roots)), dots, again);
    roots.append(line, h('p', '', `${odd ? `${ODD_ROOTS[odd].desc} ` : ''}Đánh đúng hệ mạnh thêm ${Math.round(ROOT_BONUS[odd ? 2 : s.roots.els.length - 1] * 100)}%.`));
    right.append(chart, title, h('p', 'motto', p.motto.join(', ')), h('p', 'gift', p.power), roots);
    const field = h('div', 'name'), input = h('input'), dice = this.button('', () => { s.name = randomName(this.avatar.sex); input.value = s.name; }, 'dice');
    input.type = 'text'; input.maxLength = 18; input.value = s.name; input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('aria-label', 'Tên nhân vật'); input.enterKeyHint = 'done';
    input.addEventListener('input', () => { s.name = input.value; });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
    dice.innerHTML = TOUCH_ICONS.dice; dice.setAttribute('aria-label', 'Tên ngẫu nhiên');
    field.append(h('label', '', 'Đặt tên'), input, dice);
    foot.append(field);
    this.root.dataset.tab = 'path';
    this.root.replaceChildren(this.button('Quay lại', () => this.cb.cancel(), 'back'), left, right, foot, this.button(this.doneLabel, () => this.finish(), 'btn go begin'));
  }
  private render(): void {
    this.root.classList.toggle('choose', this.choosing);
    if (this.choosing && this.setup) { this.renderPaths(this.setup); return; }
    const a = this.avatar, body = h('div', 'body'), panel = h('div', 'panel dungmao');
    if (this.tab === 0) {
      body.append(this.photoField());
      body.append(this.choices('Mẫu có sẵn', PRESETS.map((p) => p.name), PRESETS.findIndex((p) => JSON.stringify(p.avatar) === JSON.stringify(a)), (i) => { this.avatar = copy(PRESETS[i].avatar); this.set({}); }));
      body.append(this.choices('Hiệp khách', ['Nam', 'Nữ'], a.sex === 'm' ? 0 : 1, (i) => {
        this.pickSex(i === 0 ? 'm' : 'f');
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
        this.choices('Pháp y', REGALIA_NAMES, a.regalia, (i) => this.set({ regalia: i })),
        this.choices('Nón lá', ['Không', 'Đội'], a.hat ? 1 : 0, (i) => this.set({ hat: i === 1 })), this.choices('Kính', ['Không', 'Đeo'], a.glasses ? 1 : 0, (i) => this.set({ glasses: i === 1 })), this.choices('Áo choàng', ['Không', 'Khoác'], a.cape ? 1 : 0, (i) => this.set({ cape: i === 1 })));
    }
    const tabs = h('div', 'tabs');
    ['Khuôn mặt', 'Trang điểm', 'Tóc và y phục'].forEach((n, i) => tabs.append(this.button(n, () => { this.tab = i; this.render(); this.cb.view({ close: i < 2 }); if (a.hat) this.preview(false); }, '', i === this.tab)));
    const foot = h('footer');
    foot.append(this.button('Ngẫu nhiên', () => { this.avatar = { ...randomAvatar(a.sex), regalia: a.regalia, outfit: a.outfit }; this.set({}); }, 'btn'), this.button('Mặc định', () => { this.avatar = { ...defaultAvatar(a.sex), regalia: a.regalia, outfit: a.outfit, hat: false }; this.set({}); }, 'btn'),
      this.button('Quay lại', () => (this.setup ? this.toPaths() : this.cb.cancel()), 'btn'), this.button(this.doneLabel, () => this.finish(), 'btn go'));
    panel.append(h('h2', '', 'Dung Mạo'), tabs, body, foot);
    const scroll = this.root.querySelector('.body')?.scrollTop ?? 0, same = this.root.dataset.tab === String(this.tab);
    this.root.dataset.tab = String(this.tab);
    this.root.replaceChildren(panel, h('p', 'tip', TOUCH ? 'Vuốt trên nhân vật để xoay' : 'Kéo chuột trên nhân vật để xoay'));
    if (same) body.scrollTop = scroll;
  }
}
