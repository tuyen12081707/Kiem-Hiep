import type { ArmsDef } from '../core/arms';
import { armsOf } from '../core/heroArts';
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
import { MapPanel } from './MapPanel';
import { aideTab, bagTab, craftTab, daoBox, fireGame, homeTab, insightRow, pathBox, questTab, rankMark, riseList, TABS, trainBtn, tuBar, washRow, type TabId } from './HeroTabs';
import { fits, type Act } from '../core/hero';
import { nextStory } from '../core/cave';
import type { Npc } from '../core/npcs';
import { FolkPanel } from './FolkPanel';
import { AtlasPanel, stageName, type StageId } from './AtlasPanel';
import { questsOf } from '../core/quests';
import { stepOf, toNext } from '../core/level';
import { AccountPanel, type AccountPort } from './AccountPanel';
import { HomePanel } from './HomePanel';
import { CavePanel, renderParty, type CaveTrip, type MateRow } from './CavePanel';
import { BOONS, type BoonId } from '../core/tower';
import { RELICS, type PillId } from '../core/items';
import { artText, moveText, ART_IDS, CARRY, type Loadout, type SlotArt, COUNTERS, ELEMENTS, ELEMENT_INFO, MOVES, MOVE_IDS, REALMS, SKILLS, SKILL_IDS, UPGRADES, UPGRADE_IDS, upgradeCost } from '../core/balance';
import type { ArtId, MoveId, SkillId, UpgradeId } from '../core/types';
import type { SkillSystem } from '../combat/SkillSystem';
import { REACH, type Progress, type Settings } from '../engine/SaveStore';
import { SLOTS } from '../engine/InputManager';
import type { Avatar } from '../entities/Avatar';
import { ODD_ROOTS, PATHS, rootName, TALENTS, talentOffer, TRIAL, trialRate, type TalentId } from '../core/build';
import { startFloor, towerOpen } from '../core/tower';
import type { Rank } from '../game/Duel';
import { pkReady } from '../net/link';
import { DUEL_GATE, DuelPanel, TOWN_GATE, renderRanks } from './DuelPanel';
import { BoutClock, BoutPanel } from './BoutPanel';
import { FighterPanel } from './FighterPanel';
import type { Rule } from '../core/bout';
import { TownUI, type TownCallbacks } from './TownUI';
import { AvatarPanel, type AvatarCallbacks } from './AvatarPanel';
import type { Actor } from '../entities/Actor';
import type { Enemy } from '../entities/EnemyFactory';
import type { Player } from '../entities/Player';
import type { GameEvents } from '../game/context';
import { goFullscreen, inputName, keyName, nameArts, TOUCH } from '../engine/device';
import type { Action } from '../engine/InputManager';
import { RankPanel } from './RankPanel';
import { MarketPanel } from './MarketPanel';
import { SocialPanel } from './SocialPanel';
import { TouchPad, type TouchPort } from './TouchPad';
import { BRUSH, ICON_DEFS, TOUCH_ICONS, RELIC_ICONS, iconFor, slotClass, type IconId, STONE_ICON } from './icons';

export interface UICallbacks {
  touch: TouchPort; cheat(code: string): { ok: boolean; text: string }; duel(room: string, name: string, law: Rule): Promise<string | null>; /** Nhân vật chính trong bản lưu. */ mainHero(): number; fighterPicked(): void; town(room: string, name: string): Promise<string | null>; people: TownCallbacks;
  mapClose(): void; walkTo(x: number, z: number, label: string): void; travel(id: StageId): void;
  start(): void; editAvatar(): void; avatar: AvatarCallbacks; resume(): void; continueGame(): void; /** Nhận việc hoặc báo việc, trả lý do nếu không được. */ errand(a: Act): string | null; talk(on: boolean): void; elderCard(n: Npc): (() => void) | null; /** Đi một màn của Thiên Hạ Đồ. */ stage(id: StageId): void; toTitle(): void; respawn(): void; closeCultivate(): void; newJourney(): void; tower(): void;
  buy(id: UpgradeId): void; learn(id: SkillId): void; visit(who: string): Promise<string | null>; homeId(): string; cave(t: CaveTrip, name: string): Promise<string | null>; caveAgain(): void; /** Ghi một việc vào sổ tu sĩ. */ act(a: Act): void; home(): (() => void) | null; breakthrough(): void; talent(id: TalentId): void; pill(): void; settings(s: Settings): void; click(): void;
}
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};
const time = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Nhãn ngắn dưới nút bí kỹ trên màn cảm ứng. */
const TAGS: Partial<Record<SkillId, string>> = { talisman: 'Linh phù', thunder: 'Dẫn lôi', array: 'Kiếm trận', dharma: 'Pháp tướng', palm: 'Đại chưởng', domain: 'Kiếm vực', rain: 'Kiếm vũ', crane: 'Tiên hạc', claw: 'Huyết trảo', souls: 'Hồn phiên', shadowcut: 'Vô ảnh', severance: 'Đoạn thủy', swordtomb: 'Kiếm trủng', starfall: 'Thiên hà', bloodblade: 'Ẩm huyết', tigerfist: 'Bá quyền', quake: 'Địa liệt', goldbell: 'Kim chung', elephant: 'Long tượng', bloodburst: 'Huyết bạo', firelotus: 'Hỏa liên', icelance: 'Băng thứ', stormcage: 'Lôi ngục', fiveseal: 'Phong ấn', hellfire: 'Minh hỏa', foxswarm: 'Linh hồ', revival: 'Hồi xuân', azuredragon: 'Thanh long', phoenix: 'Phượng', corpsebomb: 'Thi khôi', skywheel: 'Thiên luân', flashcut: 'Nhất thiểm', swordtide: 'Kiếm triều', lionroar: 'Sư hống', skyfall: 'Thiên trụy', fistrain: 'Loạn quyền', chainbolt: 'Lôi xà', tornado: 'Phong quyển', meteors: 'Lưu hỏa', thornbind: 'Thanh đằng', moonwell: 'Nguyệt hoa', beasttide: 'Thú triều' };
const KEYS: [string, string][] = [
  ['W A S D', 'Di chuyển (giữ Shift để chạy nhanh)'], ['Chuột trái', 'Đánh liên hoàn, và Phá Thế khi địch gãy thế. Người cầm cung giữ nút để giương cung'], ['Chuột phải / V', 'Giữ để đỡ, nhấn đúng nhịp để gạt'], ['Shift', 'Né tránh'], ['Space', 'Khinh công, nhấn hai lần để nhảy tiếp. Nhảy hoặc né cắt được động tác chém đang dở'],
  ['Q / E / R', 'Ba tuyệt kỹ của binh khí đang cầm, mỗi binh khí một bộ khác nhau'], ['Tab / Chuột giữa', 'Khóa mục tiêu. Quanh đây không có ai thì camera về sau lưng'], ['`', 'Đổi mục tiêu đang khóa'], ['Lăn chuột', 'Kéo camera gần, xa'], ['M', 'Bản đồ: xem khu đang đứng, bấm một chỗ để tự chạy tới'], ['1 2 3 4', 'Bốn ô chiêu. Chiêu nào vào ô nào do bạn đặt ở bảng tu luyện (C), mục Tu Luyện'], ['G', 'Đổi hệ kiếm ý. Đang đánh thì nhảy thẳng tới hệ khắc kẻ địch'], ['5', 'Uống linh tửu hồi máu'], ['6 7', 'Hai pháp bảo đang mang'], ['Z', '<b>Tự động</b> đánh, đi đường và lặp lại phó bản. Bấm phím chạy là cầm lái lại'], ['H', `<b>${SKILLS.fly.name}</b> ${SKILLS.fly.desc}`], ['T', 'Thiền: bay lơ lửng, hồi máu và nội lực. Di chuyển hoặc ra chiêu để dừng'], ['F', 'Tương tác'], ['C', 'Tu luyện'], ['K', 'Nhập mật lệnh'], ['Esc / P', 'Tạm dừng'],
];

const TOUCH_KEYS: [string, string][] = [
  ['Nửa trái', 'Chạm rồi kéo để chạy, kéo ra ngoài vòng để chạy nhanh'], ['Nửa phải', 'Vuốt để xoay camera, kéo từ nút chiêu cũng xoay được. Chạm hai lần vào chỗ trống thì camera về sau lưng'], ['Chém', 'Giữ để đánh liên hoàn, và Phá Thế khi địch gãy thế. Người cầm cung thì giữ là giương cung'], ['Đỡ', 'Giữ để đỡ, chạm đúng nhịp để gạt'], ['Né', 'Né theo hướng cần gạt'], ['Nhảy', 'Khinh công, chạm hai lần để nhảy tiếp'],
  ['Bản đồ', 'Xem khu đang đứng, chạm một chỗ để tự chạy tới'], ['Khóa', 'Khóa hoặc bỏ khóa mục tiêu, vào trận sẽ tự khóa. Vẩy ngang thật nhanh ở nửa phải để đổi mục tiêu'], ['Hệ', 'Đổi hệ kiếm ý. Đang đánh thì nhảy thẳng tới hệ khắc kẻ địch, nút sáng lên là nên bấm'], ['Tự động', 'Tự đánh, tự đi đường và lặp lại phó bản. Đẩy cần gạt là cầm lái lại'], ['Thiền', 'Bay lơ lửng, hồi máu và nội lực'], ['Ngự kiếm', 'Khi bay: giữ Nhảy để lên cao, giữ Đỡ để hạ thấp'],
  ['Bốn ô chiêu', 'Hàng nút phía trên. Chiêu nào vào ô nào do bạn đặt ở bảng tu luyện'],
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
  readonly fighter = new FighterPanel(() => this.cb.mainHero(), () => this.cb.fighterPicked());
  readonly bout = new BoutPanel();
  readonly dial = new BoutClock();
  private readonly duel = new DuelPanel((room, name, law) => this.cb.duel(room, name, law), DUEL_GATE, () => this.fighter.card());
  private readonly gate = new DuelPanel((room, name) => this.cb.town(room, name), TOWN_GATE);
  readonly town: TownUI;
  private readonly rankBox = h('ol', 'ranks hidden');
  private readonly cheatBox = h('section', 'screen veil hidden');
  private readonly dead = h('section', 'screen dead hidden');
  private readonly win = h('section', 'screen win hidden');
  private readonly fade = h('div', 'fade');
  readonly avatar: AvatarPanel;
  private streak = 0;
  private streakDamage = 0;
  private streakT = 0;
  private readonly els: Record<string, HTMLElement> = {};
  private readonly slots = {} as Record<SkillId, Slot>;
  private readonly relics: { wrap: HTMLElement; box: HTMLElement; n: HTMLElement; id: string }[] = [];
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
    this.town = new TownUI(cb.people);
    this.buildHud();
    if (TOUCH) { root.classList.add('touch'); this.buildTouch(); }
    this.buildPause();
    this.buildCheat();
    root.insertAdjacentHTML('beforeend', ICON_DEFS);
    root.append(this.hud, this.title, this.avatar.root, this.cult, this.pause, this.cheatBox, this.duel.root, this.gate.root, this.cavern.root, this.atlas.root, this.map.root, this.estate.root, this.social.root, this.rank.root, this.market.root, this.town.root, this.folk.root, this.dead, this.win, this.bout.root, this.fighter.root, this.fade);
    this.rank.fighter = () => this.fighter.card();
    this.hud.append(this.dial.root, this.rankBox, this.dial.count, this.partyBox, this.mateLayer, this.folkLayer, this.town.hud);
    this.folkLayer.append(this.folk.tag);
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
  hideScreens(): void { this.map.hide(); for (const s of [this.title, this.cult, this.pause, this.cheatBox, this.dead, this.win]) s.classList.add('hidden'); this.avatar.close(); this.duel.hide(); this.gate.hide(); this.cavern.hide(); this.estate.hide(); this.social.hide(); this.rank.hide(); this.market.hide(); this.atlas.hide(); this.bout.hide(); this.fighter.hide(); this.folk.drop(); this.hud.classList.remove('viewing'); }
  /** why: lý do vừa phải rời võ đài. */
  openDuel(why = ''): void { this.duel.open(this.saveName, why); }
  private readonly cavern = new CavePanel((t, name) => this.cb.cave(t, name));
  private readonly estate = new HomePanel((who) => this.cb.visit(who));
  readonly social = new SocialPanel();
  readonly rank = new RankPanel();
  readonly market = new MarketPanel();
  private asks = 0;
  private readonly askMarks: HTMLElement[] = [];
  /** Số lời ngỏ đang chờ, hiện ở menu chính và bảng tạm dừng. */
  setAsks(n: number): void { this.asks = n; for (const m of this.askMarks) { m.textContent = String(n); m.classList.toggle('hidden', !n); } }
  private askMark(b: HTMLButtonElement): HTMLButtonElement { const m = document.createElement('sup'); m.dataset.asks = ''; b.insertBefore(m, b.querySelector('small')); this.askMarks.push(m); this.setAsks(this.asks); return b; }
  openAccount(): void { this.account?.open(); }
  openHome(why = ''): void { this.estate.open(this.cb.homeId(), why); }
  private readonly partyBox = h('ul', 'party hidden');
  private readonly mateLayer = h('div', 'tags');
  private readonly folkLayer = h('div', 'tags');
  /** Nói chuyện với người giao việc. */ readonly folk = new FolkPanel({ act: (a) => this.cb.errand(a), opened: () => { this.hud.classList.add('viewing'); this.cb.talk(true); }, closed: () => { this.hud.classList.remove('viewing'); this.cb.talk(false); }, card: (n) => this.cb.elderCard(n) });
  private readonly mateTags = new Map<string, HTMLElement>();
  /** Tên đồng đội treo trên đầu trong bí cảnh. */
  mates(list: { id: string; name: string; at: THREE.Vector3; down: boolean }[], cam: THREE.Camera): void {
    for (const [id, t] of this.mateTags) if (!list.some((m) => m.id === id && m.name === t.dataset.n)) { t.remove(); this.mateTags.delete(id); }
    for (const m of list) {
      let t = this.mateTags.get(m.id);
      if (!t) { t = h('div', 'world soul live mate'); t.dataset.n = m.name; const b = document.createElement('b'); b.textContent = m.name; t.append(b, h('small')); this.mateLayer.append(t); this.mateTags.set(m.id, t); }
      const v = this.mateV.copy(m.at).project(cam), on = v.z < 1 && v.z > -1, note = m.down ? 'Đứng cạnh để đỡ dậy' : '';
      t.classList.toggle('hidden', !on); t.classList.toggle('down', m.down);
      if ((t.lastElementChild as HTMLElement).textContent !== note) (t.lastElementChild as HTMLElement).textContent = note;
      if (on) t.style.transform = `translate(${((v.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px)`;
    }
  }
  private readonly mateV = new THREE.Vector3();
  party(list: MateRow[] | null): void { renderParty(this.partyBox, list); }
  readonly atlas = new AtlasPanel((id) => this.cb.stage(id));
  readonly map = new MapPanel({ close: () => this.cb.mapClose(), walk: (x, z, t) => this.cb.walkTo(x, z, t), travel: (id) => this.cb.travel(id) });
  openAtlas(save: Progress, why = '', at: StageId | null = null): void { this.atlas.open(save, why, at); }
  openCave(save: Progress, why = ''): void { this.cavern.open(save, pkReady(), why); }
  openTown(why = ''): void { this.gate.open(this.saveName, why); }
  /** Trong Tiên Thành không đánh nhau nên cất hết ô chiêu, chỉ chừa thiền và ngự kiếm. */
  inTown(on: boolean): void { this.hud.classList.toggle('in-town', on); this.town.show(on); }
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
    this.askMarks.length = 1; // dấu ở bảng tạm dừng dựng một lần, dấu ở menu dựng lại mỗi lần về đây
    let armed = false;
    const start = this.button('Bắt Đầu Hành Tẩu', () => {
      if (save && !armed) { armed = true; start.innerHTML = 'Xóa hành trình cũ, bắt đầu lại?<small>Nhấn lần nữa để xác nhận</small>'; return; }
      this.cb.start();
    });
    const goal = save?.loops ? nextStory(save.trips) : null, cont = this.button(save ? `Tiếp Tục<small>${save.name ? `${save.name}, ` : ''}${goal ? stageName(goal) : areaName}, cảnh giới ${REALMS[save.realm].name}, ${time(save.playTime)}</small>` : 'Tiếp Tục', () => this.cb.continueGame());
    cont.disabled = !save;
    // Cột trái là nhân vật và thiết lập, cột phải là các nơi để đi
    if (save) this.arms = armsOf(save.avatar?.hero);
    const self = [...(save ? [cont, start, this.button('Đổi Dung Mạo', () => this.cb.editAvatar())] : [start, cont]), ...(this.account ? [this.button(`Sổ Tu Sĩ<small>${this.account.on ? 'Nhân vật được giữ trên máy chủ' : 'Đổi máy vẫn còn nhân vật'}</small>`, () => this.account?.open())] : []), this.button('Khẩu Quyết & Thiết Lập', () => this.showPause('title'))];
    const places = [
      ...(save ? [this.button('Thiên Hạ Đồ<small>Mười ba màn của hành trình</small>', () => this.openAtlas(save)), this.button('Bí Cảnh<small>Đi một mình hoặc rủ hai người bạn</small>', () => this.openCave(save)), this.button('Động Phủ<small>Vườn thuốc, linh tuyền, nhà bằng hữu</small>', () => this.openHome()), ...(this.social.ready ? [this.askMark(this.button('Đạo Hữu<small>Tông môn, đạo lữ, sư đồ</small>', () => this.social.open(this.asks ? 'asks' : undefined)))] : [])] : []),
      ...(save && this.rank.ready ? [this.button(`Tranh Hạng<small>${this.rank.hot ? 'Thiên Yêu đang giáng thế' : 'Đấu trường, Thiên Yêu, mùa giải'}</small>`, () => this.rank.open())] : []),
      ...(save && this.market.ready ? [this.button('Vạn Bảo Lâu<small>Rao bán, đấu giá với người khác</small>', () => this.market.open())] : []),
      ...(save && towerOpen(save) ? [this.button(`Vạn Ma Tháp<small>${save.tower ? `Kỷ lục tầng ${save.tower}, vào từ tầng ${startFloor(save.tower)}` : 'Vượt tầng, luyện kiếm, kiếm Linh Thạch'}</small>`, () => this.cb.tower())] : []),
      ...(pkReady() && save ? [this.button('Tiên Thành<small>Gặp tu sĩ khác, trò chuyện, xem thẻ</small>', () => this.openTown())] : []), ...(pkReady() ? [this.button('Tỷ Thí Võ Đài<small>Đấu với người chơi khác</small>', () => this.openDuel())] : []),
    ];
    menu.classList.toggle('two', places.length > 1);
    const left = h('div', 'col'), right = h('div', 'col'); left.append(...self); right.append(...places);
    menu.append(left, ...(places.length ? [right] : []));
    menu.classList.toggle('many', menu.children.length > 5);
    if (pkReady() && new URLSearchParams(location.search).has('phong') && !this.invited) { this.invited = true; this.openDuel(); }
    if (save && new URLSearchParams(location.search).has('nha') && !this.invited) { this.invited = true; this.openHome(); }
    if (save && new URLSearchParams(location.search).has('bicanh') && !this.invited) { this.invited = true; this.openCave(save); }
    if (pkReady() && save && new URLSearchParams(location.search).has('thanh') && !this.invited) { this.invited = true; this.openTown(); }
    this.title.append(menu);
    this.title.classList.remove('hidden');
  }
  showPause(from: 'title' | 'pause', quit = 'Lưu và về màn hình chính', swap = false): void {
    this.els.pauseQuit.textContent = quit;
    this.els.pauseSwap.classList.toggle('hidden', !swap);
    this.helpFrom = from;
    // Khẩu quyết theo đúng binh khí đang cầm, để tên chiêu trong sách khớp với nút trên màn hình
    this.nameKeys(this.arms);
    const a = this.arms, art = (['combo', 'wave', 'dash', 'swords'] as const).map((id) => `<div class="slot small ${slotClass(id, a.id)}">${iconFor(id, a)}</div><span><kbd>${keyName(id === 'combo' ? 'Chuột trái' : SKILLS[id].key)}</kbd> <b>${artText(a, id).name}</b> ${artText(a, id).desc}</span>`).join('');
    this.els.arms.innerHTML = `<h3>${a.name}</h3><p class="traitline"><b>${a.trait.name}</b> ${a.trait.desc}</p><div class="kitlist">${art}</div>`;
    this.els.moves.innerHTML = MOVE_IDS.map((id) => `<div><kbd>${inputName(MOVES[id].input)}</kbd></div><span><b>${moveText(a, id).name}</b> ${moveText(a, id).desc}</span>`).join('');
    this.els.pauseTitle.textContent = from === 'title' ? 'Khẩu Quyết' : 'Tạm Dừng';
    this.els.pauseQuit.classList.toggle('hidden', from === 'title');
    this.els.social.classList.toggle('hidden', from === 'title' || !this.social.ready);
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
  /** null khi bản này không có máy chủ. */
  private account: AccountPanel | null = null;
  setAccount(port: AccountPort): void { this.account = new AccountPanel(port); (this.cult.parentElement ?? document.body).append(this.account.root); }
  closeAccount(): boolean { return this.account?.close() ?? false; }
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
  hidePause(): void { this.pause.classList.add('hidden'); this.social.hide(); this.fighter.hide(); }
  get helpOpen(): boolean { return !this.pause.classList.contains('hidden') && this.helpFrom === 'title'; }

  private showReach: (v: number) => void = () => {};
  /** Lăn chuột hoặc chụm ngón đã đổi tầm nhìn: chép vào bảng, nếu không lần sau kéo thanh khác lại ghi đè số cũ. */
  setReach(v: number): void { this.showReach(v); }

  private buildPause(): void {
    const p = h('div', 'panel pause'), head = h('header'), left = h('div'), sets = h('div', 'sets'), menu = h('nav', 'menu');
    this.els.pauseTitle = h('h2');
    head.append(this.els.pauseTitle);
    const slider = (label: string, key: 'master' | 'music' | 'sfx' | 'sensitivity' | 'reach', min: number, max: number): void => {
      const l = h('label', '', `<span>${label}</span>`), i = h('input'), o = h('output');
      i.type = 'range'; i.min = String(min); i.max = String(max); i.step = '0.05'; i.value = String(this.settings[key]);
      const show = (): void => { o.textContent = `${Math.round(Number(i.value) * 100)}%`; };
      i.addEventListener('input', () => { this.settings[key] = Number(i.value); show(); this.cb.settings({ ...this.settings }); });
      show();
      l.append(i, o);
      sets.append(l);
      if (key === 'reach') this.showReach = (v) => { i.value = String(this.settings.reach = v); show(); };
    };
    slider('Âm lượng', 'master', 0, 1); slider('Nhạc nền', 'music', 0, 1); slider('Hiệu ứng', 'sfx', 0, 1); slider(TOUCH ? 'Độ nhạy xoay' : 'Độ nhạy chuột', 'sensitivity', 0.2, 3); slider('Tầm nhìn xa', 'reach', REACH[0], REACH[1]);
    const q = h('div', 'opt', '<span>Đồ họa</span>'), seg = h('div', 'seg');
    for (const [id, label] of [['low', 'Thấp'], ['medium', 'Vừa'], ['high', 'Cao']] as const) {
      const b = this.button(label, () => { this.settings.quality = id; this.settings.picked = true; for (const c of seg.children) c.classList.toggle('on', c === b); this.cb.settings({ ...this.settings }); }, this.settings.quality === id ? 'on' : '');
      seg.append(b);
    }
    q.append(seg);
    sets.append(q);
    const pick = <T,>(label: string, list: readonly (readonly [T, string])[], now: T, set: (v: T) => void): void => {
      const row = h('div', 'opt', `<span>${label}</span>`), box = h('div', 'seg');
      for (const [v, name] of list) { const b = this.button(name, () => { set(v); for (const c of box.children) c.classList.toggle('on', c === b); this.cb.settings({ ...this.settings }); }, now === v ? 'on' : ''); box.append(b); }
      row.append(box); sets.append(row);
    };
    pick('Camera tự theo', [[0, 'Tắt'], [1, 'Vừa'], [2, 'Nhanh']] as const, this.settings.follow ?? 1, (v) => { this.settings.follow = v; });
    pick('Nhìn lên xuống', [[false, 'Thuận'], [true, 'Đảo']] as const, this.settings.flip ?? false, (v) => { this.settings.flip = v; });
    this.els.pauseBack = this.button('', () => { if (this.helpFrom === 'title') this.hidePause(); else this.cb.resume(); });
    this.els.pauseQuit = this.button('Lưu và về màn hình chính', () => this.cb.toTitle());
    menu.append(this.els.pauseBack, this.els.pauseSwap = this.button('Đổi nhân vật', () => this.fighter.open(), 'hidden'), this.button(TOUCH ? 'Nhập mật lệnh' : 'Nhập mật lệnh (K)', () => this.openCheat()), this.els.social = this.askMark(this.button('Đạo Hữu', () => this.social.open())), this.els.pauseQuit);
    left.append(sets, menu);
    const list = (rows: [string, string][]): string => rows.map(([k, t]) => `<div><kbd>${inputName(k)}</kbd></div><span>${t}</span>`).join('');
    const book = h('div', 'book');
    book.append(this.els.arms = h('div', 'armsbook'), h('h3', '', 'Biến chiêu'), this.els.moves = h('div', 'keys moves'), h('h3', '', 'Điều khiển'), h('div', 'keys', list(TOUCH ? TOUCH_KEYS : KEYS)));
    p.append(head, left, book);
    this.pause.append(p);
  }

  private tab: TabId = 'tu';
  private fire: HTMLElement | null = null;
  openCultivate(p: Player, tab: TabId = 'tu'): void {
    this.tab = tab;
    this.cult.classList.remove('hidden');
    this.renderCultivate(p);
  }
  closeCultivate(): void { this.fire?.remove(); this.fire = null; this.cult.classList.add('hidden'); }
  /** Chỗ canh lửa, đè lên bảng tu luyện. */
  private openFire(id: PillId, p: Player): void {
    this.fire?.remove();
    const shut = (): void => { this.fire?.remove(); this.fire = null; };
    this.fire = fireGame(id, (q) => { shut(); this.cb.act({ t: 'brew', id, q }); }, () => { shut(); this.renderCultivate(p); });
    (this.cult.parentElement ?? document.body).append(this.fire);
    this.fire.querySelector('button')?.focus({ preventScroll: true });
  }
  renderCultivate(p: Player): void {
    const panel = h('div', `panel cult t-${this.tab}`), next = REALMS[p.realm + 1], nav = h('nav', 'tabs');
    for (const t of Object.keys(TABS) as TabId[]) { const b = this.button(TABS[t], () => { if (this.tab === t) return; this.tab = t; this.renderCultivate(p); this.cult.firstElementChild?.scrollTo(0, 0); }, t === this.tab ? 'on' : ''); b.setAttribute('aria-pressed', String(t === this.tab)); if (t === 'nv' && p.due) b.append(h('sup', '', String(p.due))); nav.append(b); }
    const goal = h('div', 'goal');
    const head = h('header', '', `<h2>Đả Tọa Tu Luyện</h2><span class="purse">${STONE_ICON}${p.stones}</span>`);
    if (this.tab !== 'tu') {
      const act = (a: Act): void => this.cb.act(a), body = this.tab === 'nv' ? questTab(p, act) : this.tab === 'do' ? bagTab(p, act, () => this.renderCultivate(p)) : this.tab === 'che' ? craftTab(p, act, (id) => this.openFire(id, p)) : this.tab === 'phu' ? homeTab(p, act, this.cb.home()) : aideTab(p, act);
      this.showCult(panel, [head, nav, body]);
      return;
    }
    const realm = h('div', 'realm');
    realm.append(h('ol', '', REALMS.map((r, i) => `<li class="${i < p.realm ? 'done' : i === p.realm ? 'now' : ''}" title="${r.desc}">${r.name}<small>${r.power}</small></li>`).join('')));
    realm.append(h('dl', '', [['Sinh Lực', p.maxHp], ['Nội Lực', p.maxMp], ['Công lực kiếm', p.attackPower.toFixed(1)], ['Uy lực tuyệt kỹ', `${Math.round(p.skillPower * 100)}%`], ['Hồi nội lực', `${p.mpRegen.toFixed(1)}/giây`], ['Thanh Thế', p.maxPosture]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')));
    if (next) {
      const b = this.button(`Đột phá ${next.name}`, () => this.cb.breakthrough(), 'btn'), list = riseList(p);
      if (list) goal.append(list);
      b.disabled = !p.canBreakthrough();
      goal.append(b, h('p', 'power', `<b>${next.power}</b> ${next.desc}${next.tribulation ? ` Phải vượt ${next.tribulation} đạo thiên lôi: tỉ lệ khởi đầu ${Math.round(trialRate(next.tribulation, 0, 0, p.build.pills) * 100)}%, tránh được hết thì chắc chắn thành. Thất bại mất nửa số linh thạch đột phá.` : ''}`));
    } else goal.append(h('p', 'power', 'Đã thành tiên, đứng trên đỉnh kiếm đạo.'));
    goal.prepend(tuBar(p));
    const way = pathBox(p, (a) => this.cb.act(a));
    if (way) goal.append(way);
    const dao = daoBox(p, (a) => this.cb.act(a));
    if (dao) goal.append(dao);
    if (p.talentsOwed > 0) {
      const pick = h('section', 'enlighten', `<h3>Ngộ đạo</h3><p>Chọn một thiên phú${p.talentsOwed > 1 ? `, còn ${p.talentsOwed} lần chọn` : ''}. Hai thẻ còn lại sẽ mất.</p>`), cards = h('div', 'cards');
      for (const id of talentOffer(p.build.seed, p.build.talents)) {
        const t = TALENTS[id], b = this.button(`<em>${t.rank}</em><b>${t.name}</b><span>${t.desc}</span>`, () => this.cb.talent(id), 'card');
        b.dataset.rank = t.rank;
        cards.append(b);
      }
      pick.append(cards);
      goal.firstElementChild?.after(pick);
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
    rows.append(h('h3', '', 'Độ kiếp, linh căn'), pill, washRow(p, (a) => this.cb.act(a)), h('h3', '', `Bốn ô chiêu<small>${TOUCH ? 'Hàng nút phía trên' : 'Phím 1 đến 4'}</small>`), this.loadout(p), h('h3', '', 'Luyện chiêu'), insightRow(p, (a) => this.cb.act(a)));
    const who = { path: p.build.path, dao: p.hold.dao }, mine = SKILL_IDS.filter((id) => !SKILLS[id].path && !SKILLS[id].dao);
    const skillRow = (id: SkillId): HTMLElement => {
      const s = SKILLS[id], own = p.skills.has(id), wait = !fits(who, id), acts = h('div', 'acts');
      const row = h('div', `row skill ${own && !wait ? '' : 'locked'}`, `<div class="slot small ${slotClass(id, p.arms.id, s)}">${iconFor(id, p.arms)}</div><div><b>${artText(p.arms, id).name}</b> ${id === 'combo' || s.key ? `<kbd>${keyName(id === 'combo' ? 'Chuột trái' : s.key)}</kbd>` : ''}${own ? rankMark(p, id) : ''}<p>${artText(p.arms, id).desc}${s.mp ? ` Tốn ${s.mp} nội lực.` : ''}</p></div>`);
      if (own && !wait) {
        if (ART_IDS.includes(id as ArtId) && id !== 'fly') {
          const put = h('div', 'put');
          for (let i = 0; i < CARRY; i++) { const on = p.carried[i] === id, b = this.button(String(i + 1), () => this.cb.act({ t: 'slot', id: id as SlotArt, i }), `btn${on ? ' on' : ''}`); b.title = on ? `Cất khỏi ô ${i + 1}` : `Đặt vào ô ${i + 1}`; b.setAttribute('aria-label', b.title); put.append(b); }
          acts.append(put);
        }
        const t = trainBtn(p, id, (a) => this.cb.act(a));
        if (t) acts.append(t);
        if (!acts.children.length) acts.append(h('div', 'own', 'Đã lĩnh ngộ'));
      } else {
        const b = this.button(wait ? `Cần nhập ${s.dao === 'ma' ? 'Ma đạo' : 'Tiên đạo'}` : p.realm < s.realm ? `Cần ${REALMS[s.realm].name}` : s.cost === 0 ? 'Tự lĩnh ngộ' : `Lĩnh ngộ (${s.cost})`, () => this.cb.learn(id), 'btn');
        b.disabled = !p.canLearn(id);
        acts.append(b);
      }
      row.append(acts);
      return row;
    };
    // Bí kỹ của đường tu lên đầu. Chưa chọn đạo thì vẫn cho xem trước cả hai tuyệt học
    if (who.path) rows.append(h('h3', '', `Bí kỹ ${PATHS[who.path].name}`), ...SKILL_IDS.filter((id) => SKILLS[id].path === who.path && (!SKILLS[id].dao || !who.dao || SKILLS[id].dao === who.dao)).map(skillRow));
    if (who.dao) rows.append(h('h3', '', `Chiêu ${who.dao === 'ma' ? 'Ma đạo' : 'Tiên đạo'}`), ...SKILL_IDS.filter((id) => !SKILLS[id].path && SKILLS[id].dao === who.dao).map(skillRow));
    const blade = (['combo', 'wave', 'dash', 'swords'] as const).filter((id) => mine.includes(id));
    rows.append(h('h3', '', `Tuyệt kỹ ${p.arms.name}`), h('div', 'row trait-row', `<div><b>${p.arms.trait.name}</b><p>${p.arms.trait.desc}</p></div><div class="own">Luôn có hiệu lực</div>`), ...blade.map(skillRow));
    rows.append(h('h3', '', 'Thần thông chung'), ...mine.filter((id) => !(blade as readonly SkillId[]).includes(id)).map(skillRow));
    rows.append(h('h3', '', 'Biến chiêu'));
    for (const id of MOVE_IDS) {
      const m = MOVES[id], own = p.skills.has(m.skill);
      rows.append(h('div', `row move ${own ? '' : 'locked'}`, `<div><b>${moveText(p.arms, id).name}</b> <kbd>${inputName(m.input)}</kbd><p>${moveText(p.arms, id).desc}${m.mp ? ` Tốn ${m.mp} nội lực.` : ''}</p></div><div class="own">${own ? 'Dùng được' : `Cần ${artText(p.arms, m.skill).name}`}</div>`));
    }
    this.showCult(panel, [head, nav, realm, rows]);
  }
  /** Đổi hình bốn nút đầu khi đổi binh khí, và vẽ thanh của cơ chế riêng. Chỉ chạm vào trang khi có thay đổi. */
  private showArms(p: Player, skills: SkillSystem): void {
    const id = p.arms.id, who = p.arms.hero ?? id, t = this.els.trait;
    if (this.shown.arms !== who) {
      this.shown.arms = who; this.traitKey = ''; this.arms = p.arms; this.nameKeys(p.arms);
      for (const k of ['combo', 'wave', 'dash', 'swords'] as const) {
        const { box } = this.slots[k];
        box.classList.remove(...[...box.classList].filter((c) => c.startsWith('a-')));
        box.classList.add(`a-${id}`);
        box.querySelector('svg')?.remove();
        box.insertAdjacentHTML('afterbegin', iconFor(k, p.arms));
        box.title = artText(p.arms, k).name;
      }
      t.className = `trait a-${id}${id === 'thuong' || id === 'trong' ? ' hidden' : ''}`;
      t.title = `${p.arms.trait.name}: ${p.arms.trait.desc}`;
      t.replaceChildren(...Array.from({ length: skills.arms.trait()?.max ?? 0 }, () => h('i')));
      if (id === 'cung') t.append(h('u'));
    }
    const s = skills.arms.trait();
    if (!s) return;
    if (id === 'cung') { t.classList.toggle('full', s.k >= 1); this.scale(t.firstElementChild as HTMLElement, s.k); return; }
    const key = String(s.n);
    if (this.traitKey === key) return;
    this.traitKey = key;
    [...t.children].forEach((c, i) => c.classList.toggle('on', i < s.n));
    t.classList.toggle('full', s.max > 0 && s.n >= s.max);
  }
  private traitKey = '';
  /** Màn cảm ứng: nhãn dưới ba nút Q E R theo tên chiêu của nhân vật. */
  private nameKeys(a: ArmsDef): void {
    nameArts({ Q: artText(a, 'wave').name, E: artText(a, 'dash').name, R: artText(a, 'swords').name });
    if (TOUCH) for (const k of ['wave', 'dash', 'swords'] as const) { const tag = this.slots[k]?.wrap.querySelector('kbd'); if (tag) tag.textContent = keyName(SKILLS[k].key); }
  }
  /** Binh khí của nhân vật đang chơi, hoặc của bản lưu khi còn ở màn hình chính. */
  private arms: ArmsDef = armsOf(0);
  /** Bốn ô chiêu đang đặt, chạm vào ô để cất chiêu ra. */
  private loadout(p: Player): HTMLElement {
    const row = h('div', 'row loadout');
    p.carried.forEach((id, i) => {
      const b = this.button('', () => { if (id) this.cb.act({ t: 'slot', id, i }); }, 'hold');
      b.innerHTML = `<kbd>${i + 1}</kbd><div class="slot small ${id ? slotClass(id, p.arms.id, SKILLS[id]) : 'void'}">${id ? iconFor(id, p.arms) : ''}</div><span>${id ? SKILLS[id].name : 'Ô trống'}</span>`;
      b.disabled = !id; if (id) b.title = `Cất ${SKILLS[id].name}`;
      row.append(b);
    });
    return row;
  }
  private showCult(panel: HTMLElement, parts: HTMLElement[]): void {
    panel.append(...parts, this.button(TOUCH ? 'Đóng' : 'Đóng (C)', () => this.cb.closeCultivate(), 'close'));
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
  /** Chọn một trong ba chúc phúc, bấm chuột hoặc phím 1 2 3. */
  showBoons(offer: readonly BoonId[], taken: readonly BoonId[], pick: (id: BoonId) => void): void {
    const box = h('div', 'boons'), row = h('div', 'cards'), onKey = (e: KeyboardEvent): void => { const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code); if (i >= 0 && offer[i]) { e.preventDefault(); e.stopPropagation(); take(offer[i]); } }, take = (id: BoonId): void => { window.removeEventListener('keydown', onKey, true); box.remove(); pick(id); };
    box.append(h('h2', '', 'Thiên Địa Chúc Phúc'), h('p', '', 'Chọn một thẻ, giữ tới hết lượt leo tháp.'));
    offer.forEach((id, i) => { const b = BOONS[id], n = taken.filter((t) => t === id).length, c = this.button(`<em>${b.rank}</em><b>${b.name}</b><span>${b.desc}</span>${n ? `<small>Đang có ${n}/3</small>` : ''}${TOUCH ? '' : `<kbd>${i + 1}</kbd>`}`, () => take(id), 'card'); c.dataset.rank = b.rank; row.append(c); });
    box.append(row);
    (this.cult.parentElement ?? document.body).append(box);
    window.addEventListener('keydown', onKey, true);
  }
  /** Ngã xuống ở Vạn Ma Tháp: báo thành tích thay cho lời an ủi. */
  showTowerEnd(t: { fell: number; best: number; earned: number; next: number }): void {
    this.dead.replaceChildren(h('h2', '', `Dừng Ở Tầng ${t.fell}`), h('p', '', `${t.best ? `Kỷ lục tầng ${t.best}. ` : ''}Lượt này thu được ${t.earned} Linh Thạch.`));
    const a = h('div', 'actions'), b = this.button(`Vượt lại từ tầng ${t.next}`, () => this.cb.respawn(), 'btn');
    a.append(b, this.button('Về màn hình chính', () => this.cb.toTitle(), 'btn'));
    this.dead.append(a);
    this.dead.classList.remove('hidden');
    b.focus({ preventScroll: true });
  }
  /** Xong một lượt bí cảnh. loot rỗng là thua. */
  showCaveEnd(e: { won: boolean; title: string; line: string; loot: string[]; again: string | null }): void {
    this.showSpoils({ ...e, acts: [[e.again ?? 'Ở lại chờ đội', () => { if (e.again) this.cb.caveAgain(); else { this.dead.classList.add('hidden'); this.cb.resume(); } }], ['Rời bí cảnh', () => this.cb.toTitle()]] });
  }
  /** Bảng kết quả một trận: tên người khác nằm trong line nên line đặt bằng textContent. */
  showSpoils(e: { won: boolean; title: string; line: string; loot: string[]; acts: [string, () => void][] }): void {
    const line = h('p'); line.textContent = e.line; line.setAttribute('role', 'status');
    this.dead.replaceChildren(h('h2', e.won ? 'won' : '', e.title), line, ...(e.loot.length ? [h('ul', 'spoils', e.loot.map((l) => `<li>${l}</li>`).join(''))] : []));
    const a = h('div', 'actions'), all = e.acts.map(([t, run]) => this.button(t, run, 'btn')), b = all[0];
    a.append(...all);
    this.dead.append(a);
    this.dead.classList.remove('hidden');
    b.focus({ preventScroll: true });
  }
  showVictory(p: Progress, next: [string, () => void] | null = null): void {
    this.win.replaceChildren(h('h2', '', 'Thiên Hạ Vô Song'), h('p', 'poem', 'Huyết nguyệt đã tàn, biển mây lặng sóng.<br>Một người một kiếm, đứng giữa Hoa Sơn.'),
      h('dl', '', [['Thời gian', time(p.playTime)], ['Kẻ địch hạ gục', p.kills], ['Lần gạt hoàn hảo', p.parries], ['Lần tử trận', p.deaths], ['Cảnh giới', REALMS[p.realm].name]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')));
    const a = h('div', 'actions'), b = this.button('Về màn hình chính', () => this.cb.toTitle(), 'btn');
    a.append(...(next ? [this.button(next[0], next[1], 'btn')] : []), b, this.button('Hành tẩu lại, giữ nguyên tu vi', () => this.cb.newJourney(), 'btn'), this.button('Lên Vạn Ma Tháp', () => this.cb.tower(), 'btn'));
    this.win.append(a);
    this.win.classList.remove('hidden');
    (a.firstElementChild as HTMLElement).focus({ preventScroll: true });
  }

  // ───────────── HUD ─────────────
  private buildHud(): void {
    const e = this.els;
    this.hud.innerHTML = `
      <div class="vitals"><div class="seal" data-e="realm"></div><div class="bars"><div class="bar hp"><i class="lag" data-e="hpLag"></i><i class="fill" data-e="hp"></i><i class="ward" data-e="ward"></i><span data-e="hpT"></span></div><div class="bar mp"><i class="fill" data-e="mp"></i><span data-e="mpT"></span></div><div class="lv"><b data-e="lvT"></b><i><u data-e="xp"></u></i></div></div></div>
      <div class="right"><div class="purse" data-e="purse">${STONE_ICON}<span data-e="stones">0</span></div><div class="objective" data-e="objective"></div><div class="quest hidden" data-e="quest"></div></div>
      <div class="boss hidden" data-e="boss"><h2 data-e="bossName"></h2><div class="bar hpb"><i class="lag" data-e="bossLag"></i><i class="fill" data-e="bossHp"></i><b class="half" data-e="bossHalf"></b></div><div class="post"><i data-e="bossPost"></i></div></div>
      <div class="posture" data-e="posture"><i data-e="postureFill"></i></div>
      <div class="slots main" data-e="slots"></div><div class="slots side" data-e="side"></div>
      <div class="prompt hidden" data-e="prompt"></div><div class="hint hidden" data-e="hint"></div><div class="notice hidden" data-e="notice"></div>
      <div class="streak hidden" data-e="streak"></div><div class="callout hidden" data-e="callout"></div><div class="area hidden" data-e="area"></div><div class="world lock hidden" data-e="lock"></div>`;
    for (const x of this.hud.querySelectorAll<HTMLElement>('[data-e]')) e[x.dataset.e as string] = x;
    e.arts = h('div', 'slots arts');
    const slot = (id: IconId, key: string, to: HTMLElement): { wrap: HTMLElement; box: HTMLElement } => {
      const wrap = h('div', 'slotw'), box = h('div', `slot ${slotClass(id, 'kiem', id in SKILLS ? SKILLS[id as SkillId] : undefined)}`, `${iconFor(id, 'kiem')}<div class="cd"></div><div class="n"></div>`);
      wrap.append(box, h('kbd', '', key));
      to.append(wrap);
      return { wrap, box };
    };
    for (const id of SKILL_IDS) {
      const { wrap, box } = slot(id, id === 'combo' ? 'Chuột trái' : SKILLS[id].key, id === 'fly' ? e.side : ART_IDS.includes(id as ArtId) ? e.arts : e.slots);
      const dirs = (DIRS[id] ?? []).map(([d, m]): [HTMLElement, MoveId] => { const t = h('i', `dir ${d}`); wrap.append(t); return [t, m]; });
      this.slots[id] = { box, wrap, sweep: box.querySelector('.cd') as HTMLElement, n: box.querySelector('.n') as HTMLElement, was: 0, cd: '', dirs };
    }
    this.slots.combo.wrap.append(e.trait = h('div', 'trait hidden'));
    // Tám ô chính ở giữa; rượu và thiền là nút phụ, để riêng góc phải
    e.slots.append(e.arts);
    for (let i = 0; i < CARRY; i++) { const w = h('div', 'slotw void', `<div class="slot"></div><kbd>${i + 1}</kbd>`); w.style.order = String(i); e.arts.append(w); this.voids.push(w); }
    const pb = slot('potion', '5', e.side), mb = slot('meditate', 'T', e.side);
    for (const i of [0, 1] as const) { const wrap = h('div', 'slotw relic hidden'), box = h('div', 'slot', '<span></span><div class="cd"></div><div class="n"></div>'); wrap.append(box, h('kbd', '', i ? '7' : '6')); e.side.append(wrap); this.relics.push({ wrap, box, n: box.querySelector('.n') as HTMLElement, id: '' }); }
    pb.box.insertAdjacentHTML('beforeend', '<div class="count" data-p></div>');
    e.meditate = mb.box;
    e.potion = pb.box.querySelector('[data-p]') as HTMLElement;
    const mk = (cls: string, key: string, html: string): HTMLElement => { const w = h('div', `slotw ${cls}`, `<div class="slot">${html}</div><kbd>${key}</kbd>`); e.side.append(w); return w; };
    e.elem = mk('elem', 'G', '<b></b>'); e.auto = mk('auto', 'Z', '<b>Tự động</b>');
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
    const at: [HTMLElement, number, number][] = [[s.combo.wrap, 62, 60], [dodge, 146, 40], [jump, 126, 104], [guard, 60, 144], [s.wave.wrap, 212, 44], [s.dash.wrap, 196, 110], [s.swords.wrap, 154, 166], [potion, 90, 206], [lock, 32, 206], [e.elem, 268, 74], [this.relics[0].wrap, 262, 128], [this.relics[1].wrap, 236, 176]];
    pad.bind(this.relics[0].wrap, act('relic1')); pad.bind(this.relics[1].wrap, act('relic2'));
    for (const [el, x, y] of at) pad.place(el, x, y);
    pad.bind(s.combo.wrap, () => { port.press('attack'); port.setTouch('attack', true); }, () => port.setTouch('attack', false));
    pad.bind(jump, () => { port.press('jump'); port.setTouch('up', true); }, () => port.setTouch('up', false));
    pad.bind(guard, () => { port.press('guard'); port.setTouch('guard', true); }, () => port.setTouch('guard', false));
    pad.bind(dodge, act('dodge')); pad.bind(lock, act('lock')); pad.bind(potion, act('potion')); pad.bind(zen, act('meditate'));
    for (const id of ['wave', 'dash', 'swords', 'fly'] as const) pad.bind(s[id].wrap, act(id));
    for (const id of ART_IDS) if (id !== 'fly') pad.bind(s[id].wrap, () => port.press(SLOTS[Math.max(0, this.held.indexOf(id))]));
    this.voids.forEach((w, i) => pad.bind(w, act(SLOTS[i]))); pad.bind(e.elem, act('element')); pad.bind(e.auto, act('auto'));
    const top = h('div', 'topbtns'), book = extra('cultivate', 'Tu luyện'), stop = extra('pause', 'Dừng');
    top.append(zen, book, stop);
    const left = h('div', 'leftbtns'), chart = extra('map', 'Bản đồ'); left.append(e.auto, s.fly.wrap, chart); pad.bind(chart, () => port.ui('map'));
    this.hud.append(top, left);
    pad.bind(book, () => port.ui('cultivate')); pad.bind(stop, () => port.ui('pause'));
    for (const el of this.hud.querySelectorAll<HTMLElement>('.slotw > kbd')) el.textContent = keyName(el.textContent ?? '');
    for (const id of SKILL_IDS) if (TAGS[id]) (s[id].wrap.querySelector('kbd') as HTMLElement).textContent = TAGS[id];
    pad.bind(e.quest, () => port.ui('cultivate'));
    pad.bind(e.prompt, act('interact'));
    this.lockBtn = lock.firstElementChild as HTMLElement;
  }
  /** Ô chiêu còn trống trên màn hình, và bốn chiêu đang đặt. */
  private readonly voids: HTMLElement[] = [];
  private held: Loadout = [];
  /** Nút Tự động sáng lên khi đang chạy. */
  /** Treo máy: đếm lùi trên nút đầu của bảng đang mở, 0 là bấm luôn, null là bỏ đếm. */
  countdown(left: number | null): void {
    document.querySelectorAll<HTMLElement>('[data-left]').forEach((b) => { if (left !== null && b.dataset.left === String(left)) return; delete b.dataset.left; });
    if (left === null) return;
    const b = this.dead.parentElement?.querySelector<HTMLButtonElement>('.boons .card, .dead:not(.hidden) .actions .btn');
    if (!b) return;
    if (left > 0) b.dataset.left = String(left); else b.click();
  }
  setAuto(on: boolean): void { this.els.auto.firstElementChild?.classList.toggle('active', on); }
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

  private slowT = 0;
  /** Cấp tu luyện, và nhiệm vụ chính đang làm. */
  private journey(p: Player): void {
    const { from, to } = toNext({ realm: p.realm, tu: p.hold.tu }), quiet = p.roaming || this.hud.classList.contains('in-duel');
    this.text('lvT', `Cấp ${p.level}`);
    this.scale(this.els.xp, to ? (p.hold.tu - from) / (to - from) : 1);
    this.els.lvT.classList.toggle('full', stepOf(p.realm, p.hold.tu) === 10);
    const all = quiet ? [] : questsOf(p.hero(), p.clock()), v = all.find((q) => q.slot === 'main'), w = all.find((q) => typeof q.slot === 'string' && q.slot.startsWith('n:') && !q.done), n = v?.quest.goal.n ?? 1;
    const line = p.due && !quiet ? `Có ${p.due} phần thưởng chờ nhận` : [v && `${v.quest.name} ${Math.min(n, Math.floor(v.have))}/${n}`, w && `${w.quest.name} ${Math.floor(w.have)}/${w.quest.goal.n}`].filter(Boolean).join(', ');
    this.els.quest.classList.toggle('hidden', !line);
    this.els.quest.classList.toggle('ready', p.due > 0);
    this.text('quest', line);
  }
  /** Bảng nhỏ khi lên cấp. */
  levelUp(level: number, phase: string): void { const n = this.els.area; n.className = 'area level'; n.innerHTML = `<h2>Cấp ${level}</h2><p>${phase}, thêm một điểm ngộ tính</p>`; this.areaT = 2.2; }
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
    this.scale(e.ward, Math.min(1, (p.shield + p.bell) / p.maxHp));
    if ((this.slowT -= dt) <= 0) { this.slowT = 0.4; this.journey(p); }
    e.meditate.classList.toggle('active', p.state === 'levitate');
    const po = p.posture / p.maxPosture;
    e.posture.classList.toggle('on', po > 0.01 || p.guarding);
    e.posture.classList.toggle('high', po > 0.7);
    this.scale(e.postureFill, po);
    this.showArms(p, skills);
    for (const id of SKILL_IDS) {
      const s = this.slots[id], cd = skills.cooldowns[id], own = p.ready(id), max = SKILLS[id].cooldown * p.hasteOf(id), art = ART_IDS.includes(id as ArtId);
      if (id === 'fly') s.wrap.classList.toggle('hidden', !own);
      else if (art) { const i = p.carried.indexOf(id as SlotArt); s.wrap.classList.toggle('hidden', !own || i < 0); if (i < 0) continue; if (s.wrap.style.order !== String(i)) { s.wrap.style.order = String(i); if (!TOUCH) (s.wrap.lastElementChild as HTMLElement).textContent = String(i + 1); } }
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
    this.relics.forEach((s, i) => {
      const id = p.roaming ? undefined : p.hold.held[i];
      if (s.id !== (id ?? '')) { s.id = id ?? ''; s.wrap.classList.toggle('hidden', !id); if (id) { (s.box.firstElementChild as HTMLElement).innerHTML = RELIC_ICONS[id]; s.box.title = RELICS[id].name; } }
      if (!id) return;
      const cd = skills.aides.cooldowns[id], n = cd > 0.05 ? String(Math.ceil(cd)) : '', deg = `${Math.ceil(Math.min(1, cd / (RELICS[id].cooldown * p.cooldownMul)) * 60) * 6}deg`, sweep = s.box.children[1] as HTMLElement;
      if (s.n.textContent !== n) s.n.textContent = n;
      if (sweep.style.getPropertyValue('--cd') !== deg) sweep.style.setProperty('--cd', deg);
      s.box.classList.toggle('nomp', p.mp < RELICS[id].mp * p.costMul);
    });
    this.held = p.carried;
    // Ô trống chỉ hiện khi đã có chiêu để đặt, người mới chưa cần thấy
    const any = p.carried.some((id) => id);
    this.voids.forEach((w, i) => w.classList.toggle('hidden', !any || p.carried[i] !== null));
    this.hud.classList.toggle('has-arts', any);
    const edge = p.edge, el = e.elem.firstElementChild as HTMLElement;
    if (this.shown.elem !== p.element) { this.shown.elem = p.element; (el.firstElementChild as HTMLElement).textContent = ELEMENT_INFO[p.element].name; el.style.setProperty('--c', ELEMENT_INFO[p.element].css); }
    el.classList.toggle('active', edge !== null && edge !== p.element);

    e.boss.classList.toggle('hidden', !boss);
    if (boss) {
      const b = boss.hp / boss.maxHp, key = boss.def.name + boss.element;
      if (this.shown.boss !== key) {
        this.shown.boss = key;
        this.bossLag = 1;
        e.bossName.innerHTML = `${boss.def.name}<small style="color:${ELEMENT_INFO[boss.element].css}">hệ ${ELEMENT_INFO[boss.element].name}</small>`;
        e.bossHalf.classList.toggle('hidden', boss.kind !== 'bloodSwordLord' && !boss.def.rage);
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
  /** who: tên người khác, đặt bằng textContent vì chữ này không do game viết ra. */
  prompt(html: string | null, who = ''): void {
    const key = `${html ?? ''}|${who}`;
    if (this.shown.prompt === key) return;
    this.shown.prompt = key;
    this.els.prompt.classList.toggle('hidden', !html);
    if (!html) return;
    this.els.prompt.innerHTML = html;
    const s = this.els.prompt.querySelector('span');
    if (s) s.textContent = who;
  }
  objective(t: string): void { this.text('objective', t); }
  areaBanner(name: string, sub: string, boss = false, long = false): void { this.els.area.className = `area${boss ? ' duel' : ''}${long ? ' long' : ''}`; this.els.area.innerHTML = `<h2>${name}</h2><p>${sub}</p>`; this.areaT = boss ? 2.6 : 4; }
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
