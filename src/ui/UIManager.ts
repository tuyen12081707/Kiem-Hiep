import '@fontsource/protest-revolution/latin-400.css';
import '@fontsource/protest-revolution/latin-ext-400.css';
import '@fontsource/protest-revolution/vietnamese-400.css';
import '@fontsource/charm/latin-400.css';
import '@fontsource/charm/latin-700.css';
import '@fontsource/charm/vietnamese-400.css';
import '@fontsource/charm/vietnamese-700.css';
import '@fontsource/philosopher/latin-400.css';
import '@fontsource/philosopher/latin-700.css';
import '@fontsource/philosopher/vietnamese-400.css';
import '@fontsource/philosopher/vietnamese-700.css';
import './style.css';
import * as THREE from 'three';
import { COUNTERS, ELEMENTS, ELEMENT_INFO, MOVES, MOVE_IDS, REALMS, SKILLS, SKILL_IDS, UPGRADES, UPGRADE_IDS, upgradeCost } from '../core/balance';
import type { SkillId, UpgradeId } from '../core/types';
import type { SkillSystem } from '../combat/SkillSystem';
import type { Progress, Settings } from '../engine/SaveStore';
import type { Avatar } from '../entities/Avatar';
import { AvatarPanel, type AvatarCallbacks } from './AvatarPanel';
import type { Actor } from '../entities/Actor';
import type { Enemy } from '../entities/EnemyFactory';
import type { Player } from '../entities/Player';
import type { GameEvents } from '../game/context';
import { BRUSH, SKILL_ICONS, STONE_ICON } from './icons';

export interface UICallbacks {
  start(): void; editAvatar(): void; avatar: AvatarCallbacks; resume(): void; continueGame(): void; toTitle(): void; respawn(): void; closeCultivate(): void; newJourney(): void;
  buy(id: UpgradeId): void; learn(id: SkillId): void; breakthrough(): void; settings(s: Settings): void; click(): void;
}
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};
const time = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const KEYS: [string, string][] = [
  ['W A S D', 'Di chuyển (giữ Shift để chạy nhanh)'], ['Chuột trái', 'Liên Hoàn Tam Kiếm, và Phá Thế khi địch gãy thế'], ['Chuột phải / V', 'Giữ để đỡ, nhấn đúng nhịp để gạt'], ['Shift', 'Né tránh'], ['Space', 'Khinh công, nhấn hai lần để nhảy tiếp. Nhảy hoặc né cắt được động tác chém đang dở'],
  ['Q', SKILLS.wave.name], ['E', SKILLS.dash.name], ['R', SKILLS.swords.name], ['Tab / Chuột giữa', 'Khóa mục tiêu, lăn chuột hoặc X để đổi'], ['1 – 5', 'Đổi hệ kiếm ý: Kim, Mộc, Thủy, Hỏa, Thổ'], ['G', 'Uống linh tửu hồi máu'], ['F', 'Tương tác'], ['C', 'Tu luyện'], ['Esc / P', 'Tạm dừng'],
];

/** Quá thời gian này không trúng thêm đòn thì đứt chuỗi. */
const STREAK_TIME = 2.4;
interface Floater { el: HTMLElement; pos: THREE.Vector3; t: number; dur: number; rise: number; actor: Actor | null }

/** Toàn bộ giao diện DOM: title, HUD, tu luyện, tạm dừng, kết thúc. Không chứa luật chơi. */
export class UIManager {
  private readonly title = h('section', 'screen title');
  private readonly hud = h('div', 'hud hidden');
  private readonly cult = h('section', 'screen veil hidden');
  private readonly pause = h('section', 'screen veil hidden');
  private readonly dead = h('section', 'screen dead hidden');
  private readonly win = h('section', 'screen win hidden');
  private readonly fade = h('div', 'fade');
  private readonly avatar: AvatarPanel;
  private streak = 0;
  private streakDamage = 0;
  private streakT = 0;
  private readonly els: Record<string, HTMLElement> = {};
  private readonly slots = {} as Record<SkillId, { box: HTMLElement; cd: HTMLElement; n: HTMLElement; was: number }>;
  private readonly foes: { root: HTMLElement; hp: HTMLElement; po: HTMLElement; em: HTMLElement }[] = [];
  private readonly floaters: Floater[] = [];
  private readonly v = new THREE.Vector3();
  private hpLag = 1;
  private bossLag = 1;
  private calloutT = 0;
  private noticeT = 0;
  private hintT = 0;
  private areaT = 0;
  private pendingHint: { html: string; dur: number } | null = null;
  private shown: Record<string, string> = {};
  private settings: Settings;
  private helpFrom: 'title' | 'pause' = 'title';

  constructor(root: HTMLElement, private readonly cb: UICallbacks, settings: Settings) {
    this.settings = { ...settings };
    this.avatar = new AvatarPanel(cb.avatar);
    this.buildHud();
    this.buildPause();
    root.append(this.hud, this.title, this.avatar.root, this.cult, this.pause, this.dead, this.win, this.fade);
    this.title.classList.add('hidden');
    root.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) this.cb.click(); });
  }

  // ───────────── Màn hình ─────────────
  hideScreens(): void { for (const s of [this.title, this.cult, this.pause, this.dead, this.win]) s.classList.add('hidden'); this.avatar.close(); }
  openAvatar(a: Avatar, done: string): void { this.hideScreens(); this.avatar.open(a, done); }
  showHud(on: boolean): void { this.hud.classList.toggle('hidden', !on); }
  setFade(on: boolean, text = ''): void { this.fade.textContent = text; this.fade.classList.toggle('on', on); }
  private button(label: string, fn: () => void, cls = ''): HTMLButtonElement {
    const b = h('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }
  showTitle(save: Progress | null, areaName: string): void {
    this.hideScreens();
    this.showHud(false);
    this.title.innerHTML = '<h1><span>Thần Kiếm</span><span>Lục</span></h1><p class="en">Legend of the Divine Blade</p>';
    const menu = h('nav', 'menu');
    let armed = false;
    const start = this.button('Bắt Đầu Hành Tẩu', () => {
      if (save && !armed) { armed = true; start.innerHTML = 'Xóa hành trình cũ, bắt đầu lại?<small>Nhấn lần nữa để xác nhận</small>'; return; }
      this.cb.start();
    });
    const cont = this.button(save ? `Tiếp Tục<small>${areaName}, cảnh giới ${REALMS[save.realm].name}, ${time(save.playTime)}</small>` : 'Tiếp Tục', () => this.cb.continueGame());
    cont.disabled = !save;
    menu.append(...(save ? [cont, start] : [start, cont]), ...(save ? [this.button('Đổi Dung Mạo', () => this.cb.editAvatar())] : []), this.button('Khẩu Quyết & Thiết Lập', () => this.showPause('title')));
    this.title.append(menu);
    this.title.classList.remove('hidden');
  }
  showPause(from: 'title' | 'pause'): void {
    this.helpFrom = from;
    this.els.pauseTitle.textContent = from === 'title' ? 'Khẩu Quyết' : 'Tạm Dừng';
    this.els.pauseQuit.classList.toggle('hidden', from === 'title');
    this.els.pauseBack.textContent = from === 'title' ? 'Quay lại' : 'Tiếp tục hành tẩu';
    this.pause.classList.remove('hidden');
    this.els.pauseBack.focus({ preventScroll: true });
  }
  hidePause(): void { this.pause.classList.add('hidden'); }
  get helpOpen(): boolean { return !this.pause.classList.contains('hidden') && this.helpFrom === 'title'; }

  private buildPause(): void {
    const p = h('div', 'panel pause'), head = h('header'), left = h('div'), sets = h('div', 'sets'), menu = h('nav', 'menu');
    this.els.pauseTitle = h('h2');
    head.append(this.els.pauseTitle);
    const slider = (label: string, key: 'master' | 'music' | 'sfx' | 'sensitivity', min: number, max: number): void => {
      const l = h('label', '', `<span>${label}</span>`), i = h('input'), o = h('output');
      i.type = 'range'; i.min = String(min); i.max = String(max); i.step = '0.05'; i.value = String(this.settings[key]);
      const show = (): void => { o.textContent = `${Math.round(Number(i.value) * 100)}%`; };
      i.addEventListener('input', () => { this.settings[key] = Number(i.value); show(); this.cb.settings({ ...this.settings }); });
      show();
      l.append(i, o);
      sets.append(l);
    };
    slider('Âm lượng', 'master', 0, 1); slider('Nhạc nền', 'music', 0, 1); slider('Hiệu ứng', 'sfx', 0, 1); slider('Độ nhạy chuột', 'sensitivity', 0.2, 3);
    const q = h('div', 'opt', '<span>Đồ họa</span>'), seg = h('div', 'seg');
    for (const [id, label] of [['low', 'Thấp'], ['medium', 'Vừa'], ['high', 'Cao']] as const) {
      const b = this.button(label, () => { this.settings.quality = id; for (const c of seg.children) c.classList.toggle('on', c === b); this.cb.settings({ ...this.settings }); }, this.settings.quality === id ? 'on' : '');
      seg.append(b);
    }
    q.append(seg);
    sets.append(q);
    this.els.pauseBack = this.button('', () => { if (this.helpFrom === 'title') this.hidePause(); else this.cb.resume(); });
    this.els.pauseQuit = this.button('Lưu và về màn hình chính', () => this.cb.toTitle());
    menu.append(this.els.pauseBack, this.els.pauseQuit);
    left.append(sets, menu);
    const list = (rows: [string, string][]): string => rows.map(([k, t]) => `<div><kbd>${k}</kbd></div><span>${t}</span>`).join('');
    const book = h('div', 'book');
    book.append(h('h3', '', 'Biến chiêu'), h('div', 'keys moves', list(MOVE_IDS.map((id) => [MOVES[id].input, `<b>${MOVES[id].name}</b> ${MOVES[id].desc}`]))), h('h3', '', 'Điều khiển'), h('div', 'keys', list(KEYS)));
    p.append(head, left, book);
    this.pause.append(p);
  }

  openCultivate(p: Player): void {
    this.cult.classList.remove('hidden');
    this.renderCultivate(p);
  }
  closeCultivate(): void { this.cult.classList.add('hidden'); }
  renderCultivate(p: Player): void {
    const panel = h('div', 'panel cult'), next = REALMS[p.realm + 1];
    const head = h('header', '', `<h2>Đả Tọa Tu Luyện</h2><span class="purse">${STONE_ICON}${p.stones}</span>`);
    const realm = h('div', 'realm');
    realm.append(h('ol', '', REALMS.map((r, i) => `<li class="${i < p.realm ? 'done' : i === p.realm ? 'now' : ''}">${r.name}</li>`).join('')));
    realm.append(h('dl', '', [['Sinh Lực', p.maxHp], ['Nội Lực', p.maxMp], ['Công lực kiếm', p.attackPower.toFixed(1)], ['Uy lực tuyệt kỹ', `${Math.round(p.skillPower * 100)}%`], ['Hồi nội lực', `${p.mpRegen.toFixed(1)}/giây`], ['Thanh Thế', p.maxPosture]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')));
    if (next) {
      const ready = p.totalUpgrades >= next.upgrades;
      const b = this.button(ready ? `Đột phá ${next.name} (${next.cost} linh thạch)` : `Cần ${next.upgrades - p.totalUpgrades} tầng tu luyện nữa`, () => this.cb.breakthrough(), 'btn');
      b.disabled = !p.canBreakthrough();
      realm.append(b);
    } else realm.append(h('p', '', 'Đã chạm tới đỉnh kiếm đạo.'));
    const rows = h('div', 'rows', '<h3>Căn cơ</h3>');
    for (const id of UPGRADE_IDS) {
      const u = UPGRADES[id], lv = p.upgrades[id], max = lv >= u.max, cost = upgradeCost(id, lv);
      const row = h('div', 'row', `<div><b>${u.name}</b><p>${u.desc}</p></div><div class="pips">${Array.from({ length: u.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div>`);
      const b = this.button(max ? 'Viên mãn' : `Nâng (${cost})`, () => this.cb.buy(id), 'btn');
      b.disabled = max || p.stones < cost;
      row.append(b);
      rows.append(row);
    }
    rows.append(h('h3', '', 'Tuyệt kỹ'));
    for (const id of SKILL_IDS) {
      const s = SKILLS[id], own = p.skills.has(id);
      const row = h('div', `row skill ${own ? '' : 'locked'}`, `<div class="icon">${SKILL_ICONS[id]}</div><div><b>${s.name}</b> <kbd>${s.key}</kbd><p>${s.desc}${s.mp ? ` Tốn ${s.mp} nội lực.` : ''}</p></div>`);
      if (own) row.append(h('div', 'own', 'Đã lĩnh ngộ'));
      else {
        const needRealm = p.realm < s.realm;
        const b = this.button(needRealm ? `Cần ${REALMS[s.realm].name}` : `Lĩnh ngộ (${s.cost})`, () => this.cb.learn(id), 'btn');
        b.disabled = !p.canLearn(id);
        row.append(b);
      }
      rows.append(row);
    }
    rows.append(h('h3', '', 'Biến chiêu'));
    for (const id of MOVE_IDS) {
      const m = MOVES[id], own = p.skills.has(m.skill);
      rows.append(h('div', `row move ${own ? '' : 'locked'}`, `<div><b>${m.name}</b> <kbd>${m.input}</kbd><p>${m.desc}${m.mp ? ` Tốn ${m.mp} nội lực.` : ''}</p></div><div class="own">${own ? 'Dùng được' : `Cần ${SKILLS[m.skill].name}`}</div>`));
    }
    panel.append(head, realm, rows, this.button('Đóng (C)', () => this.cb.closeCultivate(), 'close'));
    const scroll = this.cult.firstElementChild?.scrollTop ?? 0;
    this.cult.replaceChildren(panel);
    panel.scrollTop = scroll;
  }
  showDeath(): void {
    this.dead.replaceChildren(h('h2', '', 'Tử Trận'), h('p', '', 'Kiếm gãy, chí chưa sờn. Linh Thạch và tu vi vẫn còn nguyên.'));
    const a = h('div', 'actions');
    const b = this.button('Đứng dậy lần nữa', () => this.cb.respawn(), 'btn');
    a.append(b, this.button('Về màn hình chính', () => this.cb.toTitle(), 'btn'));
    this.dead.append(a);
    this.dead.classList.remove('hidden');
    b.focus({ preventScroll: true });
  }
  showVictory(p: Progress): void {
    this.win.replaceChildren(h('h2', '', 'Thiên Hạ Vô Song'), h('p', 'poem', 'Huyết nguyệt đã tàn, biển mây lặng sóng.<br>Một người một kiếm, đứng giữa Hoa Sơn.'),
      h('dl', '', [['Thời gian', time(p.playTime)], ['Kẻ địch hạ gục', p.kills], ['Lần gạt hoàn hảo', p.parries], ['Lần tử trận', p.deaths], ['Cảnh giới', REALMS[p.realm].name]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')));
    const a = h('div', 'actions'), b = this.button('Về màn hình chính', () => this.cb.toTitle(), 'btn');
    a.append(b, this.button('Hành tẩu lại, giữ nguyên tu vi', () => this.cb.newJourney(), 'btn'));
    this.win.append(a);
    this.win.classList.remove('hidden');
    b.focus({ preventScroll: true });
  }

  // ───────────── HUD ─────────────
  private buildHud(): void {
    const e = this.els;
    this.hud.innerHTML = `
      <div class="vitals"><div class="seal" data-e="realm"></div><div class="bars"><div class="bar hp"><i class="lag" data-e="hpLag"></i><i class="fill" data-e="hp"></i><span data-e="hpT"></span></div><div class="bar mp"><i class="fill" data-e="mp"></i><span data-e="mpT"></span></div></div></div>
      <div class="right"><div class="purse" data-e="purse">${STONE_ICON}<span data-e="stones">0</span></div><div class="objective" data-e="objective"></div></div>
      <div class="boss hidden" data-e="boss"><h2 data-e="bossName"></h2><div class="bar hpb"><i class="lag" data-e="bossLag"></i><i class="fill" data-e="bossHp"></i><b class="half" data-e="bossHalf"></b></div><div class="post"><i data-e="bossPost"></i></div></div>
      <div class="posture" data-e="posture"><i data-e="postureFill"></i></div>
      <div class="slots" data-e="slots"></div><div class="elems" data-e="elems"></div>
      <div class="prompt hidden" data-e="prompt"></div><div class="hint hidden" data-e="hint"></div><div class="notice hidden" data-e="notice"></div>
      <div class="streak hidden" data-e="streak"></div><div class="callout hidden" data-e="callout"></div><div class="area hidden" data-e="area"></div><div class="world lock hidden" data-e="lock"></div>`;
    for (const x of this.hud.querySelectorAll<HTMLElement>('[data-e]')) e[x.dataset.e as string] = x;
    for (const id of SKILL_IDS) {
      const w = h('div', 'slotw'), box = h('div', 'slot', SKILL_ICONS[id]), cd = h('div', 'cd'), n = h('div', 'n');
      box.append(cd, n);
      w.append(box, h('kbd', '', id === 'combo' ? 'Chuột trái' : SKILLS[id].key));
      e.slots.append(w);
      this.slots[id] = { box, cd, n, was: 0 };
    }
    const pw = h('div', 'slotw'), pb = h('div', 'slot pot', `${SKILL_ICONS.potion}<div class="count" data-p></div>`);
    pw.append(pb, h('kbd', '', 'G'));
    e.slots.append(pw);
    e.potion = pb.querySelector('[data-p]') as HTMLElement;
    ELEMENTS.forEach((id, i) => { const d = h('div', 'elem', `${ELEMENT_INFO[id].name}<small>${i + 1}</small>`); d.style.setProperty('--c', ELEMENT_INFO[id].css); e.elems.append(d); });
    for (let i = 0; i < 9; i++) {
      const root = h('div', 'world foe hidden', '<em></em><div class="h"><i></i></div><div class="p"><i></i></div>');
      this.hud.append(root);
      const [em, hp, po] = [root.querySelector('em'), root.querySelector('.h i'), root.querySelector('.p i')] as HTMLElement[];
      this.foes.push({ root, em, hp, po });
    }
  }
  private text(k: string, v: string): void { if (this.shown[k] !== v) { this.shown[k] = v; this.els[k].textContent = v; } }
  private scale(el: HTMLElement, v: number): void { el.style.transform = `scaleX(${Math.max(0, Math.min(1, v)).toFixed(4)})`; }
  private project(p: THREE.Vector3, cam: THREE.Camera): { x: number; y: number } | null {
    this.v.copy(p).project(cam);
    if (this.v.z > 1 || this.v.z < -1) return null;
    return { x: (this.v.x * 0.5 + 0.5) * window.innerWidth, y: (-this.v.y * 0.5 + 0.5) * window.innerHeight };
  }
  private placeAt(el: HTMLElement, p: THREE.Vector3, cam: THREE.Camera): boolean {
    const s = this.project(p, cam);
    el.classList.toggle('hidden', !s);
    if (s) el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
    return !!s;
  }

  update(dt: number, p: Player, skills: SkillSystem, enemies: readonly Enemy[], lock: Enemy | null, boss: Enemy | null, cam: THREE.Camera): void {
    const e = this.els, hp = p.hp / p.maxHp;
    this.text('realm', REALMS[p.realm].name);
    this.hpLag = Math.max(hp, this.hpLag - dt * 0.35);
    this.scale(e.hp, hp); this.scale(e.hpLag, this.hpLag); this.scale(e.mp, p.mp / p.maxMp);
    this.text('hpT', `${Math.ceil(p.hp)} / ${p.maxHp}`);
    this.text('mpT', `${Math.floor(p.mp)} / ${p.maxMp}`);
    this.text('stones', String(p.stones));
    this.text('potion', String(p.potions));
    const po = p.posture / p.maxPosture;
    e.posture.classList.toggle('on', po > 0.01 || p.guarding);
    e.posture.classList.toggle('high', po > 0.7);
    this.scale(e.postureFill, po);
    for (const id of SKILL_IDS) {
      const s = this.slots[id], cd = skills.cooldowns[id], own = p.skills.has(id);
      s.box.classList.toggle('locked', !own);
      s.box.classList.toggle('nomp', own && p.mp < SKILLS[id].mp);
      s.cd.style.transform = `scaleY(${SKILLS[id].cooldown ? cd / SKILLS[id].cooldown : 0})`;
      const n = cd > 0.05 ? (cd > 1 ? String(Math.ceil(cd)) : cd.toFixed(1)) : '';
      if (s.n.textContent !== n) s.n.textContent = n;
      if (s.was > 0 && cd <= 0) { s.box.classList.remove('ready'); void s.box.offsetWidth; s.box.classList.add('ready'); }
      s.was = cd;
    }
    ELEMENTS.forEach((id, i) => e.elems.children[i].classList.toggle('on', p.element === id));

    e.boss.classList.toggle('hidden', !boss);
    if (boss) {
      const b = boss.hp / boss.maxHp, key = boss.def.name + boss.element;
      if (this.shown.boss !== key) {
        this.shown.boss = key;
        this.bossLag = 1;
        e.bossName.innerHTML = `${boss.def.name}<small style="color:${ELEMENT_INFO[boss.element].css}">hệ ${ELEMENT_INFO[boss.element].name}</small>`;
        e.bossHalf.classList.toggle('hidden', boss.kind !== 'bloodSwordLord');
      }
      this.bossLag = Math.max(b, this.bossLag - dt * 0.2);
      this.scale(e.bossHp, b); this.scale(e.bossLag, this.bossLag); this.scale(e.bossPost, boss.posture / boss.maxPosture);
    } else this.shown.boss = '';

    let i = 0;
    for (const f of enemies) {
      if (i >= this.foes.length) break;
      if (!f.alive || !f.alerted || f.def.boss || f.stealth > 0.4) continue;
      const u = this.foes[i], q = f.renderPos.clone();
      q.y += f.height + 0.35;
      if (!this.placeAt(u.root, q, cam)) continue;
      i++;
      this.scale(u.hp, f.hp / f.maxHp);
      this.scale(u.po, f.posture / f.maxPosture);
      const n = ELEMENT_INFO[f.element];
      if (u.em.textContent !== n.name) { u.em.textContent = n.name; u.em.style.color = n.css; }
    }
    for (; i < this.foes.length; i++) this.foes[i].root.classList.add('hidden');

    if (lock) {
      this.placeAt(e.lock, lock.renderPos.clone().setY(lock.renderPos.y + lock.height * 0.62 + lock.liftY), cam);
      e.lock.classList.toggle('exec', lock.brokenT > 0);
    } else e.lock.classList.add('hidden');

    for (let k = this.floaters.length - 1; k >= 0; k--) {
      const f = this.floaters[k];
      f.t += dt;
      if (f.t >= f.dur) { f.el.remove(); this.floaters.splice(k, 1); continue; }
      if (f.actor) f.pos.set(f.actor.renderPos.x, f.actor.renderPos.y + f.actor.height + 0.5, f.actor.renderPos.z);
      this.v.copy(f.pos);
      this.v.y += f.rise * (1 - (1 - f.t / f.dur) ** 2);
      this.placeAt(f.el, this.v.clone(), cam);
      if (!f.actor) f.el.style.opacity = String(Math.min(1, (1 - f.t / f.dur) * 2.5));
    }
    if (this.streakT > 0) { this.streakT -= dt; e.streak.style.setProperty('--t', String(Math.max(0, this.streakT / STREAK_TIME))); if (this.streakT <= 0) this.endStreak(); }
    this.fadeOut('calloutT', e.callout, dt, 0.35);
    this.fadeOut('areaT', e.area, dt, 0.9);
    if (this.pendingHint && this.areaT <= 0) { const q = this.pendingHint; this.pendingHint = null; this.hint(q.html, q.dur); }
    if (this.noticeT > 0 && (this.noticeT -= dt) <= 0) e.notice.classList.add('hidden');
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) e.hint.classList.add('hidden');
  }
  private fadeOut(k: 'calloutT' | 'areaT', el: HTMLElement, dt: number, tail: number): void {
    if (this[k] <= 0) return;
    this[k] -= dt;
    el.classList.toggle('out', this[k] < tail);
    if (this[k] <= 0) el.classList.add('hidden');
  }
  private float(cls: string, html: string, pos: THREE.Vector3, dur: number, rise: number, actor: Actor | null = null): void {
    if (this.floaters.length > 30) this.floaters.shift()?.el.remove();
    const el = h('div', `world ${cls}`, `<b>${html}</b>`);
    this.hud.append(el);
    this.floaters.push({ el, pos, t: 0, dur, rise, actor });
  }
  damage(d: GameEvents['damage']): void {
    if (d.toPlayer && (d.outcome === 'hit' || d.outcome === 'guardBreak')) this.endStreak();
    else if (!d.toPlayer && d.outcome === 'hit') this.addStreak(d.amount);
    const p = d.pos.clone();
    p.x += (Math.random() - 0.5) * 0.5; p.y += 0.35;
    if (d.outcome === 'parry') return this.float('dmg word', 'Gạt!', p, 0.8, 0.7);
    if (d.outcome === 'evade' && !d.toPlayer) return;
    if (d.outcome === 'evade') return this.float('dmg word', 'Né hoàn hảo', p, 0.8, 0.8);
    this.float(`dmg ${d.toPlayer ? 'me' : d.critical ? 'crit' : d.multiplier > 1 ? 'strong' : d.multiplier < 1 ? 'weak' : ''}`, String(d.amount), p, d.critical ? 1.1 : 0.75, 0.9);
  }
  private addStreak(amount: number): void {
    this.streak++;
    this.streakDamage += amount;
    this.streakT = STREAK_TIME;
    if (this.streak < 2) return;
    const s = this.els.streak, rank = this.streak >= 30 ? 'Xuất Thần Nhập Hóa' : this.streak >= 18 ? 'Hành Vân Lưu Thủy' : this.streak >= 9 ? 'Kiếm Ý Liên Miên' : 'Liên kích';
    s.innerHTML = `<b>${this.streak}</b><span>${rank}<small>${this.streakDamage} sát thương</small></span><i></i>`;
    s.classList.remove('hidden', 'pop');
    void s.offsetWidth;
    s.classList.add('pop');
  }
  private endStreak(): void { this.streak = this.streakDamage = this.streakT = 0; this.els.streak.classList.add('hidden'); }
  /** Chữ NGUY đỏ rực bám trên đầu kẻ địch sắp tung đòn không thể đỡ. */
  danger(actor: Actor): void { this.float('nguy', 'NGUY', new THREE.Vector3(), 0.95, 0, actor); }
  callout(name: string, boss: boolean): void {
    const c = this.els.callout;
    c.className = `callout${boss ? ' foe-skill' : ''}`;
    c.innerHTML = `${BRUSH}<b>${name}</b>`;
    this.calloutT = 1.5;
  }
  notice(text: string, tone: GameEvents['notice']['tone']): void { const n = this.els.notice; n.className = `notice ${tone}`; n.textContent = text; this.noticeT = 2.4; }
  /** Gợi ý chờ tới khi bảng tên khu vực tan hẳn để không đè chữ lên nhau. */
  hint(html: string, dur = 9): void {
    if (this.areaT > 0) { this.pendingHint = { html, dur }; return; }
    this.els.hint.innerHTML = html; this.els.hint.classList.remove('hidden'); this.hintT = dur; }
  prompt(html: string | null): void {
    const v = html ?? '';
    if (this.shown.prompt === v) return;
    this.shown.prompt = v;
    this.els.prompt.innerHTML = v;
    this.els.prompt.classList.toggle('hidden', !html);
  }
  objective(t: string): void { this.text('objective', t); }
  areaBanner(name: string, sub: string, boss = false): void { this.els.area.className = `area${boss ? ' duel' : ''}`; this.els.area.innerHTML = `<h2>${name}</h2><p>${sub}</p>`; this.areaT = boss ? 2.6 : 4; }
  bumpStones(): void { const p = this.els.purse; p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); }
  clearTransient(): void {
    this.endStreak();
    for (const f of this.floaters) f.el.remove();
    this.floaters.length = 0;
    this.pendingHint = null;
    this.calloutT = this.noticeT = this.hintT = this.areaT = 0;
    for (const k of ['callout', 'notice', 'hint', 'area']) this.els[k].classList.add('hidden');
    this.prompt(null);
    this.hpLag = 1;
  }
  static counterOf(e: Enemy): string { const k = ELEMENTS.find((x) => COUNTERS[x] === e.element); return k ? ELEMENT_INFO[k].name : ''; }
}
