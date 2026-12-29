import { TOUCH } from '../engine/device';
import { cleanName, ODD_ROOTS, PATHS, PATH_IDS, buildMods, randomName, rollRoots, ROOT_BONUS, rootName, type PathId, type Roots } from '../core/build';
import { ELEMENT_INFO } from '../core/balance';
import { radarSvg } from './radar';
import { artText } from '../core/balance';
import { iconFor, PATH_ICONS, slotClass, TOUCH_ICONS } from './icons';
import { BEARDS, BROWS, defaultAvatar, FACE_LABELS, HAIR_NAMES, HAIR_STYLES, MARKS, FREE_OUTFITS, OUTFITS, PALETTES, PRESETS, randomAvatar, REGALIA_NAMES, type Avatar } from '../entities/Avatar';
import { LOOKS, robeLook, type LookId } from '../core/rank';

import { armsOf } from '../core/heroArts';
import { HEROES, heroOf } from '../core/heroes';
import { READY_MADE } from '../entities/rigStyles';
import { portrait } from './portraits';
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
  /** Ngoại trang đã mở, Game đặt trước khi mở màn này. */ looks: readonly LookId[] = [];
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
  /** Vừa mở màn: cuộn tới người đang chọn, sau đó giữ chỗ người chơi đã cuộn. */
  private opened = false;
  open(a: Avatar, doneLabel: string, choose: boolean, fresh: boolean): void {
    this.opened = true;
    this.avatar = copy(a);
    // Người mới được gợi ý ngẫu nhiên một nhân vật, để ai không đổi cũng không giống nhau
    if (READY_MADE && fresh) this.takeHero(Math.floor(Math.random() * HEROES.length));
    // Mẫu làm sẵn: chọn nhân vật trước, chọn đường tu sau
    this.choosing = choose && !READY_MADE;
    this.setup = choose ? { path: 'kiem', roots: rollRoots(Math.random), name: randomName(this.avatar.sex) } : null;
    // Người chơi cũ lần đầu chọn đường tu: giữ y phục đang mặc cho tới khi tự bấm chọn
    if (fresh) this.wear('kiem');
    this.dropPhoto();
    delete this.memory.m; delete this.memory.f;
    this.doneLabel = doneLabel;
    this.tab = 0;
    this.root.classList.remove('hidden');
    this.render();
    this.preview(false);
    this.cb.view({ close: !choose && !READY_MADE, hero: this.choosing });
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
  /** Y phục thành tích chưa mở thì hiện cách mở thay vì cho mặc. */
  private robes(at: number): HTMLElement {
    const g = this.choices('Y phục', OUTFITS.map((o, i) => (READY_MADE && !i ? 'Nguyên bản' : o.name)), at, (i) => { const id = robeLook(i); if (id && !this.looks.includes(id)) { tip.textContent = `${LOOKS[id].name}: ${LOOKS[id].how.toLowerCase()}, xem ở Tranh Hạng.`; return; } this.set({ outfit: i }); }), tip = h('p', 'tip');
    tip.setAttribute('role', 'status');
    g.querySelectorAll('button').forEach((b, i) => { const id = i >= FREE_OUTFITS ? robeLook(i) : null; if (id && !this.looks.includes(id)) { b.classList.add('shut'); b.setAttribute('aria-label', `${OUTFITS[i].name}, chưa mở`); } });
    g.append(tip);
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
  private takeHero(i: number): void { Object.assign(this.avatar, { hero: i, sex: HEROES[i].sex, outfit: 0 }); }
  private wear(p: PathId): void { if (READY_MADE) { this.avatar.regalia = PATHS[p].regalia; return; } Object.assign(this.avatar, { outfit: PATHS[p].outfit, regalia: PATHS[p].regalia, hat: false, cape: true }); }
  private pickSex(sex: 'm' | 'f'): void {
    const a = this.avatar;
    if (sex === a.sex) return;
    this.memory[a.sex] = copy(a);
    const seen = this.memory[sex];
    this.avatar = { ...(seen ?? defaultAvatar(sex)), hero: heroOf(sex), outfit: a.outfit, hat: a.hat, cape: a.cape, regalia: a.regalia };
    if (!seen) this.photo?.apply(this.avatar);
    this.set({});
  }
  /** Lưới chân dung các nhân vật. */
  private cast(at: number): HTMLElement {
    const grid = h('div', 'cast');
    HEROES.forEach((x, i) => {
      const b = this.button('', () => { if (i !== this.avatar.hero) { this.takeHero(i); if (this.setup) this.setup.name = randomName(x.sex); this.set({}); } }, 'face', i === at), p = h('img');
      p.src = portrait(i); p.alt = ''; p.draggable = false; b.append(p); b.setAttribute('aria-label', `${x.name}, ${x.title}`); b.title = x.name; b.dataset.hero = x.id; grid.append(b);
    });
    return grid;
  }
  static bio(d: (typeof HEROES)[number]): HTMLElement {
    const bio = h('div', 'bio'); bio.setAttribute('role', 'status'); bio.append(h('b', '', d.name), h('small', '', d.title), h('p', '', d.line));
    const arms = armsOf(HEROES.indexOf(d)), p = h('p', 'arms'); p.append(h('i', '', arms.name), ` ${arms.desc}`);
    const t = h('p', 'arms trait-text'); t.append(h('i', '', arms.trait.name), ` ${arms.trait.desc}`);
    const kit = h('div', 'kit'); kit.innerHTML = (['combo', 'wave', 'dash', 'swords'] as const).map((id) => `<div title="${artText(arms, id).desc}"><div class="slot small ${slotClass(id, d.arms)}">${iconFor(id, arms)}</div><span>${artText(arms, id).name}</span></div>`).join('');
    bio.append(p, t, kit);
    return bio;
  }
  private toLook(): void { this.choosing = false; this.preview(false); this.cb.view({ close: !READY_MADE, hero: false }); this.render(); }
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
    if (READY_MADE) {
      const b = this.button('', () => this.toLook(), 'look who'), i = h('img'), t = h('span'); i.src = portrait(this.avatar.hero); i.alt = '';
      t.append(h('b', '', HEROES[this.avatar.hero].name), h('small', '', 'Đổi nhân vật')); b.append(i, t); sex.append(b);
    } else {
      (['m', 'f'] as const).forEach((x) => sex.append(this.button(x === 'm' ? 'Nam' : 'Nữ', () => this.pickSex(x), '', x === this.avatar.sex)));
      sex.append(this.button('Sửa dung mạo', () => this.toLook(), 'look'));
    }
    left.append(sex);
    const chart = h('div', 'radar'); chart.innerHTML = radarSvg(mods);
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
    this.root.replaceChildren(this.button('Quay lại', () => (READY_MADE ? this.toLook() : this.cb.cancel()), 'back'), left, right, foot, this.button(this.doneLabel, () => this.finish(), 'btn go begin'));
  }
  private render(): void {
    this.root.classList.toggle('choose', this.choosing);
    if (this.choosing && this.setup) { this.renderPaths(this.setup); return; }
    const a = this.avatar, body = h('div', 'body'), panel = h('div', 'panel dungmao');
    if (READY_MADE) {
      body.append(this.cast(a.hero), HEROES[a.hero].dyes ? this.robes(a.outfit) : h('p', 'keep', 'Nhân vật này giữ y phục riêng, không nhuộm màu được.'), this.choices('Pháp y', REGALIA_NAMES, a.regalia, (i) => this.set({ regalia: i })));
    }
    else if (this.tab === 0) {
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
        this.robes(a.outfit),
        this.choices('Pháp y', REGALIA_NAMES, a.regalia, (i) => this.set({ regalia: i })),
        this.choices('Nón lá', ['Không', 'Đội'], a.hat ? 1 : 0, (i) => this.set({ hat: i === 1 })), this.choices('Kính', ['Không', 'Đeo'], a.glasses ? 1 : 0, (i) => this.set({ glasses: i === 1 })), this.choices('Áo choàng', ['Không', 'Khoác'], a.cape ? 1 : 0, (i) => this.set({ cape: i === 1 })));
    }
    const tabs = h('div', 'tabs');
    ['Khuôn mặt', 'Trang điểm', 'Tóc và y phục'].forEach((n, i) => tabs.append(this.button(n, () => { this.tab = i; this.render(); this.cb.view({ close: i < 2 }); if (a.hat) this.preview(false); }, '', i === this.tab)));
    const foot = h('footer', READY_MADE ? 'two' : '');
    if (!READY_MADE) foot.append(this.button('Ngẫu nhiên', () => { this.avatar = { ...randomAvatar(a.sex), regalia: a.regalia, outfit: a.outfit }; this.set({}); }, 'btn'), this.button('Mặc định', () => { this.avatar = { ...defaultAvatar(a.sex), regalia: a.regalia, outfit: a.outfit, hat: false }; this.set({}); }, 'btn'));
    foot.append(this.button('Quay lại', () => (this.setup && !READY_MADE ? this.toPaths() : this.cb.cancel()), 'btn'), READY_MADE && this.setup ? this.button('Chọn đường tu', () => this.toPaths(), 'btn go') : this.button(this.doneLabel, () => this.finish(), 'btn go'));
    panel.append(h('h2', '', READY_MADE ? 'Chọn Nhân Vật' : 'Dung Mạo'), READY_MADE ? AvatarPanel.bio(HEROES[a.hero]) : tabs, body, foot);
    const scroll = this.root.querySelector('.body')?.scrollTop ?? 0, same = this.root.dataset.tab === String(this.tab);
    this.root.dataset.tab = String(this.tab);
    this.root.replaceChildren(panel, h('p', 'tip', TOUCH ? 'Vuốt trên nhân vật để xoay' : 'Kéo chuột trên nhân vật để xoay'));
    if (same && !this.opened) body.scrollTop = scroll;
    else { const at = body.querySelector('.face[aria-pressed=true]'); if (at) body.scrollTop = at.getBoundingClientRect().top - body.getBoundingClientRect().top - 30; }
    this.opened = false;
  }
}
