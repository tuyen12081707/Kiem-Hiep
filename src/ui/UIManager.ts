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
import { ART_IDS, COUNTERS, ELEMENTS, ELEMENT_INFO, MOVES, MOVE_IDS, REALMS, SKILLS, SKILL_IDS, UPGRADES, UPGRADE_IDS, upgradeCost } from '../core/balance';
import type { ArtId, MoveId, SkillId, UpgradeId } from '../core/types';
import type { SkillSystem } from '../combat/SkillSystem';
import type { Progress, Settings } from '../engine/SaveStore';
import type { Avatar } from '../entities/Avatar';
import { ODD_ROOTS, PATHS, rootName, TALENTS, talentOffer, TRIAL, trialRate, type TalentId } from '../core/build';
import type { Rank } from '../game/Duel';
import { pkReady } from '../net/link';
import { DuelPanel, renderRanks } from './DuelPanel';
import { AvatarPanel, type AvatarCallbacks } from './AvatarPanel';
import type { Actor } from '../entities/Actor';
import type { Enemy } from '../entities/EnemyFactory';
import type { Player } from '../entities/Player';
import type { GameEvents } from '../game/context';
import { goFullscreen, inputName, keyName, TOUCH } from '../engine/device';
import type { Action } from '../engine/InputManager';
import { TouchPad, type TouchPort } from './TouchPad';
import { BRUSH, ICON_DEFS, TOUCH_ICONS, SKILL_ICONS, type IconId, STONE_ICON } from './icons';

export interface UICallbacks {
  touch: TouchPort; cheat(code: string): { ok: boolean; text: string }; duel(room: string, name: string): Promise<string | null>;
  start(): void; editAvatar(): void; avatar: AvatarCallbacks; resume(): void; continueGame(): void; toTitle(): void; respawn(): void; closeCultivate(): void; newJourney(): void;
  buy(id: UpgradeId): void; learn(id: SkillId): void; breakthrough(): void; talent(id: TalentId): void; pill(): void; settings(s: Settings): void; click(): void;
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
  ['Q', SKILLS.wave.name], ['E', SKILLS.dash.name], ['R', SKILLS.swords.name], ['Tab / Chuột giữa', 'Khóa mục tiêu, lăn chuột để đổi'], ...ART_IDS.map((id): [string, string] => [SKILLS[id].key, `<b>${SKILLS[id].name}</b> ${SKILLS[id].desc}`]), ['1 – 5', 'Đổi hệ kiếm ý: Kim, Mộc, Thủy, Hỏa, Thổ'], ['G', 'Uống linh tửu hồi máu'], ['T', 'Thiền: bay lơ lửng, hồi máu và nội lực. Di chuyển hoặc ra chiêu để dừng'], ['F', 'Tương tác'], ['C', 'Tu luyện'], ['K', 'Nhập mật lệnh'], ['Esc / P', 'Tạm dừng'],
];

const TOUCH_KEYS: [string, string][] = [
  ['Nửa trái', 'Chạm rồi kéo để chạy, kéo ra ngoài vòng để chạy nhanh'], ['Nửa phải', 'Vuốt để xoay camera, kéo từ nút chiêu cũng xoay được'], ['Chém', 'Giữ để đánh liên hoàn, và Phá Thế khi địch gãy thế'], ['Đỡ', 'Giữ để đỡ, chạm đúng nhịp để gạt'], ['Né', 'Né theo hướng cần gạt'], ['Nhảy', 'Khinh công, chạm hai lần để nhảy tiếp'],
  ['Khóa', 'Khóa hoặc bỏ khóa mục tiêu, vào trận sẽ tự khóa. Vẩy ngang thật nhanh ở nửa phải để đổi mục tiêu'], ['Ngũ hành', 'Chạm Kim, Mộc, Thủy, Hỏa, Thổ để đổi hệ kiếm ý'], ['Thiền', 'Bay lơ lửng, hồi máu và nội lực'], ['Ngự kiếm', 'Khi bay: giữ Nhảy để lên cao, giữ Đỡ để hạ thấp'],
  ...ART_IDS.map((id): [string, string] => [keyName(SKILLS[id].key), `<b>${SKILLS[id].name}</b> ${SKILLS[id].desc}`]),
];
/** Biến chiêu theo hướng, vẽ thành mũi tên quanh ô chiêu gốc. */
const DIRS: Partial<Record<SkillId, [string, MoveId][]>> = {
  wave: [['up', 'waveFwd'], ['down', 'waveBack'], ['left', 'waveSide'], ['right', 'waveSide']], dash: [['down', 'dashBack']], swords: [['down', 'swordShield'], ['left', 'swordLance'], ['right', 'swordLance']],
};
interface Slot { box: HTMLElement; sweep: HTMLElement; wrap: HTMLElement; n: HTMLElement; was: number; cd: string; dirs: [HTMLElement, MoveId][] }
/** Quá thời gian này không trúng thêm đòn thì đứt chuỗi. */
const STREAK_TIME = 2.4;
interface Floater { el: HTMLElement; pos: THREE.Vector3; t: number; dur: number; rise: number; actor: Actor | null }

/** Toàn bộ giao diện DOM: title, HUD, tu luyện, tạm dừng, kết thúc. Không chứa luật chơi. */
export class UIManager {
  private readonly title = h('section', 'screen title');
  private readonly hud = h('div', 'hud hidden');
  private readonly cult = h('section', 'screen veil hidden');
  private readonly pause = h('section', 'screen veil hidden');
  private readonly duel = new DuelPanel((room, name) => this.cb.duel(room, name));
  private readonly rankBox = h('ol', 'ranks hidden');
  private readonly cheatBox = h('section', 'screen veil hidden');
  private readonly dead = h('section', 'screen dead hidden');
  private readonly win = h('section', 'screen win hidden');
  private readonly fade = h('div', 'fade');
  private readonly avatar: AvatarPanel;
  private streak = 0;
  private streakDamage = 0;
  private streakT = 0;
  private readonly els: Record<string, HTMLElement> = {};
  private readonly slots = {} as Record<SkillId, Slot>;
  private readonly foes: { root: HTMLElement; hp: HTMLElement; po: HTMLElement; em: HTMLElement; tag: HTMLElement }[] = [];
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
  private pad: TouchPad | null = null;

  constructor(root: HTMLElement, private readonly cb: UICallbacks, settings: Settings) {
    this.settings = { ...settings };
    this.avatar = new AvatarPanel(cb.avatar);
    this.buildHud();
    if (TOUCH) { root.classList.add('touch'); this.buildTouch(); }
    this.buildPause();
    this.buildCheat();
    root.insertAdjacentHTML('beforeend', ICON_DEFS);
    root.append(this.hud, this.title, this.avatar.root, this.cult, this.pause, this.cheatBox, this.duel.root, this.dead, this.win, this.fade);
    this.hud.append(this.rankBox);
    if (TOUCH) {
      const turn = h('section', 'screen turn', '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="21" y="8" width="22" height="40" rx="4"/><path d="M50 40a22 22 0 0 1-22 16m0 0 5-5m-5 5 5 4"/></svg><h2>Xoay ngang điện thoại</h2><p>Game chơi ở màn hình ngang. Nếu xoay mà không đổi, hãy tắt khóa xoay màn hình.</p>');
      // Android cho phép tự xoay ngang khi có cú chạm
      turn.addEventListener('click', () => goFullscreen());
      root.append(turn);
    }
    this.title.classList.add('hidden');
    root.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) this.cb.click(); });
  }

  // ───────────── Màn hình ─────────────
  hideScreens(): void { for (const s of [this.title, this.cult, this.pause, this.cheatBox, this.dead, this.win]) s.classList.add('hidden'); this.avatar.close(); this.duel.hide(); }
  /** why: lý do vừa phải rời võ đài. */
  openDuel(why = ''): void { this.duel.open(this.saveName, why); }
  ranks(list: Rank[] | null): void { renderRanks(this.rankBox, list); }
  openAvatar(a: Avatar, done: string, choose: boolean, fresh: boolean): void { this.hideScreens(); this.avatar.open(a, done, choose, fresh); }
  showHud(on: boolean): void { this.hud.classList.toggle('hidden', !on); }
  setFade(on: boolean, text = ''): void { this.fade.textContent = text; this.fade.classList.toggle('on', on); }
  private button(label: string, fn: () => void, cls = ''): HTMLButtonElement {
    const b = h('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }
  private saveName = '';
  private invited = false;
  showTitle(save: Progress | null, areaName: string): void {
    this.saveName = save?.name ?? '';
    this.hideScreens();
    this.showHud(false);
    this.title.innerHTML = '<h1><span>Thần Kiếm</span><span>Lục</span></h1><p class="en">Legend of the Divine Blade</p>';
    const menu = h('nav', 'menu');
    let armed = false;
    const start = this.button('Bắt Đầu Hành Tẩu', () => {
      if (save && !armed) { armed = true; start.innerHTML = 'Xóa hành trình cũ, bắt đầu lại?<small>Nhấn lần nữa để xác nhận</small>'; return; }
      this.cb.start();
    });
    const cont = this.button(save ? `Tiếp Tục<small>${save.name ? `${save.name}, ` : ''}${areaName}, cảnh giới ${REALMS[save.realm].name}, ${time(save.playTime)}</small>` : 'Tiếp Tục', () => this.cb.continueGame());
    cont.disabled = !save;
    menu.append(...(save ? [cont, start] : [start, cont]), ...(save ? [this.button('Đổi Dung Mạo', () => this.cb.editAvatar())] : []), ...(pkReady() ? [this.button('Tỷ Thí Võ Đài<small>Đấu với người chơi khác</small>', () => this.openDuel())] : []), this.button('Khẩu Quyết & Thiết Lập', () => this.showPause('title')));
    if (pkReady() && new URLSearchParams(location.search).has('phong') && !this.invited) { this.invited = true; this.openDuel(); }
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
  private buildCheat(): void {
    const form = h('form', 'panel cheat', '<h2>Mật Lệnh</h2>'), input = h('input'), msg = h('p');
    input.type = 'text'; input.maxLength = 32; input.autocomplete = 'off'; input.spellcheck = false;
    input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocorrect', 'off'); input.setAttribute('aria-label', 'Mật lệnh'); input.placeholder = 'Nhập mật lệnh';
    msg.setAttribute('role', 'status');
    const ok = this.button('Xác nhận', () => {}, 'btn'), row = h('div', 'actions');
    ok.type = 'submit';
    row.append(ok, this.button('Đóng', () => this.closeCheat(), 'btn'));
    form.append(input, msg, row);
    form.addEventListener('submit', (e) => { e.preventDefault(); const r = this.cb.cheat(input.value); msg.textContent = r.text; msg.className = r.ok ? 'ok' : 'bad'; if (r.ok) { input.value = ''; input.blur(); } });
    this.els.cheatInput = input; this.els.cheatMsg = msg;
    this.cheatBox.append(form);
  }
  openCheat(): void {
    (this.els.cheatInput as HTMLInputElement).value = '';
    this.els.cheatMsg.textContent = '';
    this.cheatBox.classList.remove('hidden');
    this.els.cheatInput.focus({ preventScroll: true });
  }
  /** Trả về true nếu hộp đang mở và vừa được đóng. */
  closeCheat(): boolean {
    if (this.cheatBox.classList.contains('hidden')) return false;
    this.cheatBox.classList.add('hidden');
    return true;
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
    slider('Âm lượng', 'master', 0, 1); slider('Nhạc nền', 'music', 0, 1); slider('Hiệu ứng', 'sfx', 0, 1); slider(TOUCH ? 'Độ nhạy xoay' : 'Độ nhạy chuột', 'sensitivity', 0.2, 3);
    const q = h('div', 'opt', '<span>Đồ họa</span>'), seg = h('div', 'seg');
    for (const [id, label] of [['low', 'Thấp'], ['medium', 'Vừa'], ['high', 'Cao']] as const) {
      const b = this.button(label, () => { this.settings.quality = id; this.settings.picked = true; for (const c of seg.children) c.classList.toggle('on', c === b); this.cb.settings({ ...this.settings }); }, this.settings.quality === id ? 'on' : '');
      seg.append(b);
    }
    q.append(seg);
    sets.append(q);
    this.els.pauseBack = this.button('', () => { if (this.helpFrom === 'title') this.hidePause(); else this.cb.resume(); });
    this.els.pauseQuit = this.button('Lưu và về màn hình chính', () => this.cb.toTitle());
    menu.append(this.els.pauseBack, this.button(TOUCH ? 'Nhập mật lệnh' : 'Nhập mật lệnh (K)', () => this.openCheat()), this.els.pauseQuit);
    left.append(sets, menu);
    const list = (rows: [string, string][]): string => rows.map(([k, t]) => `<div><kbd>${inputName(k)}</kbd></div><span>${t}</span>`).join('');
    const book = h('div', 'book');
    book.append(h('h3', '', 'Biến chiêu'), h('div', 'keys moves', list(MOVE_IDS.map((id) => [MOVES[id].input, `<b>${MOVES[id].name}</b> ${MOVES[id].desc}`]))), h('h3', '', 'Điều khiển'), h('div', 'keys', list(TOUCH ? TOUCH_KEYS : KEYS)));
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
    const goal = h('div', 'goal');
    const head = h('header', '', `<h2>Đả Tọa Tu Luyện</h2><span class="purse">${STONE_ICON}${p.stones}</span>`);
    const realm = h('div', 'realm');
    realm.append(h('ol', '', REALMS.map((r, i) => `<li class="${i < p.realm ? 'done' : i === p.realm ? 'now' : ''}" title="${r.desc}">${r.name}<small>${r.power}</small></li>`).join('')));
    realm.append(h('dl', '', [['Sinh Lực', p.maxHp], ['Nội Lực', p.maxMp], ['Công lực kiếm', p.attackPower.toFixed(1)], ['Uy lực tuyệt kỹ', `${Math.round(p.skillPower * 100)}%`], ['Hồi nội lực', `${p.mpRegen.toFixed(1)}/giây`], ['Thanh Thế', p.maxPosture]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')));
    if (next) {
      const ready = p.totalUpgrades >= next.upgrades;
      const b = this.button(ready ? `Đột phá ${next.name} (${next.cost} linh thạch)` : `Cần ${next.upgrades - p.totalUpgrades} tầng tu luyện nữa`, () => this.cb.breakthrough(), 'btn');
      b.disabled = !p.canBreakthrough();
      goal.append(b, h('p', 'power', `<b>${next.power}</b> ${next.desc}${next.tribulation ? ` Phải vượt ${next.tribulation} đạo thiên lôi: tỉ lệ khởi đầu ${Math.round(trialRate(next.tribulation, 0, 0, p.build.pills) * 100)}%, tránh được hết thì chắc chắn thành. Thất bại mất nửa số linh thạch đột phá.` : ''}`));
    } else goal.append(h('p', 'power', 'Đã thành tiên, đứng trên đỉnh kiếm đạo.'));
    if (p.talentsOwed > 0) {
      const pick = h('section', 'enlighten', `<h3>Ngộ đạo</h3><p>Chọn một thiên phú${p.talentsOwed > 1 ? `, còn ${p.talentsOwed} lần chọn` : ''}. Hai thẻ còn lại sẽ mất.</p>`), cards = h('div', 'cards');
      for (const id of talentOffer(p.build.seed, p.build.talents)) {
        const t = TALENTS[id], b = this.button(`<em>${t.rank}</em><b>${t.name}</b><span>${t.desc}</span>`, () => this.cb.talent(id), 'card');
        b.dataset.rank = t.rank;
        cards.append(b);
      }
      pick.append(cards);
      goal.prepend(pick);
    }
    const { path, roots, talents, pills } = p.build;
    if (path || talents.length) goal.append(h('p', 'dao', `${path ? `<b>${PATHS[path].name}</b> ${PATHS[path].power}<br>` : ''}${roots.els.length ? `<b>${rootName(roots)}</b> ${roots.els.map((e) => ELEMENT_INFO[e].name).join(', ')}. ${roots.odd ? ODD_ROOTS[roots.odd].desc : ''}<br>` : ''}${talents.length ? `<b>Thiên phú</b> ${talents.map((t) => TALENTS[t].name).join(', ')}` : ''}`));
    realm.prepend(goal);
    const rows = h('div', 'rows', '<h3>Căn cơ</h3>');
    for (const id of UPGRADE_IDS) {
      const u = UPGRADES[id], lv = p.upgrades[id], max = lv >= u.max, cost = upgradeCost(id, lv);
      const row = h('div', 'row', `<div><b>${u.name}</b><p>${u.desc}</p></div><div class="pips">${Array.from({ length: u.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div>`);
      const b = this.button(max ? 'Viên mãn' : `Nâng (${cost})`, () => this.cb.buy(id), 'btn');
      b.disabled = max || p.stones < cost;
      row.append(b);
      rows.append(row);
    }
    const pill = h('div', 'row', `<div><b>Độ Kiếp Đan</b><p>Mỗi viên thêm ${TRIAL.pill * 100}% tỉ lệ vượt thiên kiếp, tan hết khi độ kiếp.</p></div><div class="pips">${Array.from({ length: TRIAL.maxPills }, (_, i) => `<i class="${i < pills ? 'on' : ''}"></i>`).join('')}</div>`), brew = this.button(pills >= TRIAL.maxPills ? 'Đủ dùng' : `Luyện (${TRIAL.pillCost})`, () => this.cb.pill(), 'btn');
    brew.disabled = pills >= TRIAL.maxPills || p.stones < TRIAL.pillCost;
    pill.append(brew);
    rows.append(h('h3', '', 'Luyện đan'), pill, h('h3', '', 'Tuyệt kỹ'));
    for (const id of SKILL_IDS) {
      const s = SKILLS[id], own = p.skills.has(id);
      const row = h('div', `row skill ${own ? '' : 'locked'}`, `<div class="slot small s-${id}">${SKILL_ICONS[id]}</div><div><b>${s.name}</b> <kbd>${keyName(id === 'combo' ? 'Chuột trái' : s.key)}</kbd><p>${s.desc}${s.mp ? ` Tốn ${s.mp} nội lực.` : ''}</p></div>`);
      if (own) row.append(h('div', 'own', 'Đã lĩnh ngộ'));
      else {
        const needRealm = p.realm < s.realm;
        const b = this.button(needRealm ? `Cần ${REALMS[s.realm].name}` : s.cost === 0 ? 'Tự lĩnh ngộ' : `Lĩnh ngộ (${s.cost})`, () => this.cb.learn(id), 'btn');
        b.disabled = !p.canLearn(id);
        row.append(b);
      }
      rows.append(row);
    }
    rows.append(h('h3', '', 'Biến chiêu'));
    for (const id of MOVE_IDS) {
      const m = MOVES[id], own = p.skills.has(m.skill);
      rows.append(h('div', `row move ${own ? '' : 'locked'}`, `<div><b>${m.name}</b> <kbd>${inputName(m.input)}</kbd><p>${m.desc}${m.mp ? ` Tốn ${m.mp} nội lực.` : ''}</p></div><div class="own">${own ? 'Dùng được' : `Cần ${SKILLS[m.skill].name}`}</div>`));
    }
    panel.append(head, realm, rows, this.button(TOUCH ? 'Đóng' : 'Đóng (C)', () => this.cb.closeCultivate(), 'close'));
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
      <div class="vitals"><div class="seal" data-e="realm"></div><div class="bars"><div class="bar hp"><i class="lag" data-e="hpLag"></i><i class="fill" data-e="hp"></i><i class="ward" data-e="ward"></i><span data-e="hpT"></span></div><div class="bar mp"><i class="fill" data-e="mp"></i><span data-e="mpT"></span></div></div></div>
      <div class="right"><div class="purse" data-e="purse">${STONE_ICON}<span data-e="stones">0</span></div><div class="objective" data-e="objective"></div></div>
      <div class="boss hidden" data-e="boss"><h2 data-e="bossName"></h2><div class="bar hpb"><i class="lag" data-e="bossLag"></i><i class="fill" data-e="bossHp"></i><b class="half" data-e="bossHalf"></b></div><div class="post"><i data-e="bossPost"></i></div></div>
      <div class="posture" data-e="posture"><i data-e="postureFill"></i></div>
      <div class="slots arts" data-e="arts"></div><div class="slots" data-e="slots"></div><div class="elems" data-e="elems"></div>
      <div class="prompt hidden" data-e="prompt"></div><div class="hint hidden" data-e="hint"></div><div class="notice hidden" data-e="notice"></div>
      <div class="streak hidden" data-e="streak"></div><div class="callout hidden" data-e="callout"></div><div class="area hidden" data-e="area"></div><div class="world lock hidden" data-e="lock"></div>`;
    for (const x of this.hud.querySelectorAll<HTMLElement>('[data-e]')) e[x.dataset.e as string] = x;
    const slot = (id: IconId, key: string, to: HTMLElement): { wrap: HTMLElement; box: HTMLElement } => {
      const wrap = h('div', 'slotw'), box = h('div', `slot s-${id}`, `${SKILL_ICONS[id]}<div class="cd"></div><div class="n"></div>`);
      wrap.append(box, h('kbd', '', key));
      to.append(wrap);
      return { wrap, box };
    };
    for (const id of SKILL_IDS) {
      const { wrap, box } = slot(id, id === 'combo' ? 'Chuột trái' : SKILLS[id].key, ART_IDS.includes(id as ArtId) ? e.arts : e.slots);
      const dirs = (DIRS[id] ?? []).map(([d, m]): [HTMLElement, MoveId] => { const t = h('i', `dir ${d}`); wrap.append(t); return [t, m]; });
      this.slots[id] = { box, wrap, sweep: box.querySelector('.cd') as HTMLElement, n: box.querySelector('.n') as HTMLElement, was: 0, cd: '', dirs };
    }
    const pb = slot('potion', 'G', e.slots), mb = slot('meditate', 'T', e.slots);
    pb.wrap.classList.add('gap');
    pb.box.insertAdjacentHTML('beforeend', '<div class="count" data-p></div>');
    e.meditate = mb.box;
    e.potion = pb.box.querySelector('[data-p]') as HTMLElement;
    ELEMENTS.forEach((id, i) => { const d = h('div', 'elem', `${ELEMENT_INFO[id].name}<small>${i + 1}</small>`); d.style.setProperty('--c', ELEMENT_INFO[id].css); e.elems.append(d); });
    for (let i = 0; i < 9; i++) {
      const root = h('div', 'world foe hidden', '<em></em><div class="h"><i></i></div><div class="p"><i></i></div>');
      this.hud.append(root);
      const [em, hp, po] = [root.querySelector('em'), root.querySelector('.h i'), root.querySelector('.p i')] as HTMLElement[];
      const tag = h('span', 'tag');
      root.prepend(tag);
      this.foes.push({ root, em, hp, po, tag });
    }
  }
  /** Xếp lại ô chiêu thành cụm nút ngón cái phải và thêm các nút chỉ có trên màn cảm ứng. */
  private buildTouch(): void {
    const e = this.els, port = this.cb.touch, pad = this.pad = new TouchPad(port), act = (a: Action) => () => port.press(a);
    this.hud.prepend(pad.zone);
    pad.pad.append(e.arts);
    this.hud.append(pad.pad);
    const extra = (id: keyof typeof TOUCH_ICONS, label: string): HTMLElement => h('div', `slotw t-${id}`, `<div class="slot">${TOUCH_ICONS[id]}</div><kbd>${label}</kbd>`);
    const jump = extra('jump', 'Nhảy'), dodge = extra('dodge', 'Né'), guard = extra('guard', 'Đỡ'), lock = extra('lock', 'Khóa');
    const s = this.slots, potion = e.potion.closest('.slotw') as HTMLElement, zen = e.meditate.closest('.slotw') as HTMLElement;
    // Khoảng cách từ góc phải dưới tới tâm nút. Vòng trong: né, nhảy, đỡ. Vòng ngoài: ba tuyệt kỹ và rượu
    const at: [HTMLElement, number, number][] = [[s.combo.wrap, 62, 60], [dodge, 146, 40], [jump, 126, 104], [guard, 60, 144], [s.wave.wrap, 212, 44], [s.dash.wrap, 196, 110], [s.swords.wrap, 154, 166], [potion, 90, 206], [lock, 32, 206]];
    for (const [el, x, y] of at) pad.place(el, x, y);
    pad.bind(s.combo.wrap, () => { port.press('attack'); port.setTouch('attack', true); }, () => port.setTouch('attack', false));
    pad.bind(jump, () => { port.press('jump'); port.setTouch('up', true); }, () => port.setTouch('up', false));
    pad.bind(guard, () => { port.press('guard'); port.setTouch('guard', true); }, () => port.setTouch('guard', false));
    pad.bind(dodge, act('dodge')); pad.bind(lock, act('lock')); pad.bind(potion, act('potion')); pad.bind(zen, act('meditate'));
    for (const id of SKILL_IDS) if (id !== 'combo') pad.bind(s[id].wrap, act(id));
    const top = h('div', 'topbtns'), book = extra('cultivate', 'Tu luyện'), stop = extra('pause', 'Dừng');
    top.append(zen, book, stop);
    this.hud.append(top);
    pad.bind(book, () => port.ui('cultivate')); pad.bind(stop, () => port.ui('pause'));
    for (const el of this.hud.querySelectorAll<HTMLElement>('.slotw > kbd')) el.textContent = keyName(el.textContent ?? '');
    [...e.elems.children].forEach((d, i) => pad.bind(d as HTMLElement, act(`el${i + 1}` as 'el1')));
    pad.bind(e.prompt, act('interact'));
    this.lockBtn = lock.firstElementChild as HTMLElement;
  }
  private lockBtn: HTMLElement | null = null;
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

  /** Buông mọi nút ảo khi mở bảng. */
  releaseTouch(): void { this.pad?.reset(); }
  update(dt: number, p: Player, skills: SkillSystem, enemies: readonly Enemy[], lock: Enemy | null, boss: Enemy | null, cam: THREE.Camera): void {
    const e = this.els, hp = p.hp / p.maxHp;
    this.text('realm', REALMS[p.realm].name);
    this.hpLag = Math.max(hp, this.hpLag - dt * 0.35);
    this.scale(e.hp, hp); this.scale(e.hpLag, this.hpLag); this.scale(e.mp, p.mp / p.maxMp);
    this.text('hpT', `${Math.ceil(p.hp)} / ${p.maxHp}`);
    this.text('mpT', `${Math.floor(p.mp)} / ${p.maxMp}`);
    this.text('stones', String(p.stones));
    this.text('potion', String(p.potions));
    this.scale(e.ward, p.shield / p.maxHp);
    e.meditate.classList.toggle('active', p.state === 'levitate');
    const po = p.posture / p.maxPosture;
    e.posture.classList.toggle('on', po > 0.01 || p.guarding);
    e.posture.classList.toggle('high', po > 0.7);
    this.scale(e.postureFill, po);
    for (const id of SKILL_IDS) {
      const s = this.slots[id], cd = skills.cooldowns[id], own = p.skills.has(id), max = SKILLS[id].cooldown * p.cooldownMul, art = ART_IDS.includes(id as ArtId);
      if (art) s.wrap.classList.toggle('hidden', !own);
      s.box.classList.toggle('locked', !own);
      s.box.classList.toggle('nomp', own && p.mp < SKILLS[id].mp * p.costMul);
      s.box.classList.toggle('active', (id === 'fly' && p.state === 'fly') || (id === 'dharma' && skills.arts.dharmaLeft > 0));
      const deg = max ? String(Math.ceil(Math.min(1, cd / max) * 60) * 6) : '0';
      if (s.cd !== deg) { s.cd = deg; s.sweep.style.setProperty('--cd', `${deg}deg`); }
      for (const [el, m] of s.dirs) { el.classList.toggle('hidden', !own); el.classList.toggle('wait', skills.moves.cooldowns[m] > 0 || p.mp < MOVES[m].mp * p.costMul); }
      const n = cd > 0.05 ? (cd > 1 ? String(Math.ceil(cd)) : cd.toFixed(1)) : '';
      if (s.n.textContent !== n) s.n.textContent = n;
      if (s.was > 0 && cd <= 0) { s.box.classList.remove('ready'); void s.box.offsetWidth; s.box.classList.add('ready'); }
      s.was = cd;
    }
    this.hud.classList.toggle('has-arts', ART_IDS.some((id) => p.skills.has(id)));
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
      const n = ELEMENT_INFO[f.element], tag = f.remote ? f.def.name : '';
      if (u.tag.textContent !== tag) u.tag.textContent = tag;
      if (u.em.textContent !== n.name) { u.em.textContent = n.name; u.em.style.color = n.css; }
    }
    for (; i < this.foes.length; i++) this.foes[i].root.classList.add('hidden');

    this.lockBtn?.classList.toggle('active', !!lock);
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
    if (d.toPlayer && d.amount <= 0) return this.float('dmg word', 'Hộ thể', p, 0.7, 0.7);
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
